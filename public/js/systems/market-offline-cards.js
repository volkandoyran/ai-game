'use strict';
// systems/market-offline-cards.js — Borsa, çevrimdışı simülasyon, karar kartı akışı ve satılık rakip işletmeler.

// ---- borsa ----
function initMarket(st) {
  const m = { p: {}, f: {}, h: {}, tr: [], rumor: null, nextRumor: 12 };
  for (const x of STOCKS) { m.p[x.id] = m.f[x.id] = x.p * (st.priceMul || 1); m.h[x.id] = [m.p[x.id]]; }
  st.mkt = m;
}
function gauss(st) { const u = Math.max(1e-9, rnd(st)), v = rnd(st); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const pct = (x) => (x >= 0 ? '+' : '−') + '%' + Math.abs(x * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
// Bir günlük fiyat hareketi; ödenen temettüyü döndürür.
function marketTick(st) {
  const m = st.mkt;
  let best = null;
  for (const x of STOCKS) {
    let bias = 0;
    for (const t of m.tr) if (t.id === x.id) bias += t.bias;
    // aktif piyasa olayları ve kartların talep/maliyet etkileri hisseye yansır
    for (const md of st.mods) {
      if (!md.secs) { if (md.demand) bias += (md.demand - 1) * 0.02 * x.beta; }
      else if (x.secs && md.secs.some(s => x.secs.includes(s))) { if (md.demand) bias += (md.demand - 1) * 0.03; if (md.unit) bias -= (md.unit - 1) * 0.03; }
    }
    m.f[x.id] *= Math.exp(x.drift + stockFund(st, x)); // v22: temellere bağlı eğilim
    const p = m.p[x.id];
    const r = -0.5 * x.vol * x.vol + bias + x.vol * gauss(st) - 0.03 * Math.log(p / m.f[x.id]); // trend m.f'te; Ito düzeltmesiyle beklenen getiri drift'e eşit
    const np = Math.max(0.5, p * Math.exp(r));
    m.p[x.id] = np;
    const h = m.h[x.id]; h.push(Math.round(np * 100) / 100); if (h.length > 60) h.shift();
    const ch = np / p - 1;
    if (!best || Math.abs(ch) > Math.abs(best.ch)) best = { x, ch };
  }
  m.tr = m.tr.filter(t => --t.days > 0);
  if (best && Math.abs(best.ch) > 0.045) pushNews(st, best.x.icon + ' ' + best.x.id + ' günü ' + pct(best.ch) + (best.ch > 0 ? ' yükselişle' : ' düşüşle') + ' kapattı');
  // analist söylentisi: birkaç gün önceden duyulur, %75 doğru çıkar
  if (m.rumor && st.day >= m.rumor.start) { m.tr.push({ id: m.rumor.id, bias: m.rumor.dir * 0.012, days: m.rumor.days }); m.rumor = null; }
  else if (!m.rumor && st.day >= m.nextRumor) {
    const x = STOCKS[Math.floor(rnd(st) * STOCKS.length)];
    const said = rnd(st) < 0.5 ? 1 : -1, real = rnd(st) < 0.75 ? said : -said;
    m.rumor = { id: x.id, dir: real, start: st.day + 4 + Math.floor(rnd(st) * 4), days: 10 + Math.floor(rnd(st) * 6) };
    pushNews(st, '📈 Analistler ' + x.name + ' (' + x.id + ') hisselerinde ' + (said > 0 ? 'sert yükseliş' : 'sert düşüş') + ' bekliyor');
    m.nextRumor = st.day + 15 + Math.floor(rnd(st) * 15);
  }
  // otomatik emirler: hedef kâr / zarar durdur (maliyete göre, komisyon sonrası)
  const ord = st.autoPolicies && st.autoPolicies.orders;
  if (ord) for (const id of Object.keys(st.port)) {
    const o = ord[id], h = st.port[id];
    if (!o || !(o.tp || o.sl) || !h.cost) continue;
    const r = h.q * m.p[id] * (1 - STOCK_FEE) / h.cost - 1;
    const hit = o.tp && r >= o.tp ? '🎯 Hedef kâr' : o.sl && r <= -o.sl ? '🛑 Zarar durdur' : '';
    if (hit) { const get = h.q * m.p[id] * (1 - STOCK_FEE); ACTIONS.stockSell(st, id, 1); log(st, hit + ' emri çalıştı: ' + id + ' satıldı (' + money(get) + ', ' + pct(r) + ').', r >= 0 ? 'good' : 'bad'); }
  }
  // temettü
  let div = 0;
  if (st.day % DIV_PERIOD === 15) {
    for (const id in st.port) div += st.port[id].q * m.p[id] * STK[id].div * (1 + 0.1 * csl(st, 'cfo'));
    if (div > 0) log(st, '💸 Hisse temettüsü hesabına yattı: ' + money(div), 'good');
  }
  return div;
}

// ---- çevrimdışı kazanç: yalnızca müdürü ya da direktörü olan şubeler ve kira geliri çalışır ----
// v11: çevrimdışı süre gerçek simülasyonla işlenir (normal oyunla aynı simDay): maaş, kira, stok, kredi, vergi,
// sözleşmeler, olaylar ve kartlar. Müdürsüz şubeler kepenk kapatır. Kartlar güvenli seçenekle çözülür.
// offlineSummary yalnızca önizleme tahminidir; simulateOffline gerçek sonucu üretir.
function offlineDays(ms) { return Math.floor(Math.min(Math.max(0, ms), OFFLINE_MAX_MS) / 3600e3 * OFFLINE_DAYS_PER_HOUR); }
function offlineSummary(st, ms) {
  ms = Math.min(Math.max(0, ms), OFFLINE_MAX_MS);
  const days = ms / 3600e3 * OFFLINE_DAYS_PER_HOUR;
  let profit = 0, n = 0, rent = 0; const bySec = {};
  for (const b of st.branches) {
    const managed = b.autoPrice || b.autoStaff || st.sectors[b.sec].director;
    if (!managed) continue;
    const bp = (b.avgProfit != null ? b.avgProfit : b.last.profit) * (b.autoStock ? 1 : 0.3);
    n++; profit += bp; bySec[b.sec] = (bySec[b.sec] || 0) + bp;
  }
  for (const x of st.props) rent += propNet(st, x);
  profit = Math.max(0, profit) * days; rent *= days;
  for (const k in bySec) bySec[k] = Math.max(0, bySec[k]) * days;
  return { ms, days, branches: n, total: st.branches.length, profit, rent, sum: profit + rent, bySec };
}
function simulateOffline(st, ms) {
  const days = offlineDays(ms);
  const sum = { ms, days, ran: 0, branches: st.branches.filter(b => b.autoPrice || b.autoStaff || st.sectors[b.sec].director).length, total: st.branches.length,
    cash0: st.cash, nw0: netWorth(st), profit: 0, xtra: 0, loanInt: 0, wages: 0, brRent: 0, rent: 0, loans: 0, tax: 0, contracts: 0, dividends: 0, bySec: {}, events: [], hearts0: st.hearts };
  if (!days || st.over) { sum.sum = 0; return sum; }
  const pol = st.autoPolicies.crisis, logBefore = new Set(st.log); // v17: günlük 60 kayıtta dolu olsa da yeni olaylar bulunur
  if (pol === 'manual') st.autoPolicies.crisis = 'safe'; // yokken kartlar güvenli seçenekle çözülür
  if (st.pending) resolveCard(st, policyPick(st, CARD[st.pending.id], st.pending, 'safe'), POLICY_WHO.safe);
  st.offlineSim = true;
  try {
    for (let i = 0; i < days && !st.over; i++) {
      const r = simDay(st); if (!r) break;
      if (st.pending) resolveCard(st, policyPick(st, CARD[st.pending.id], st.pending, 'safe'), POLICY_WHO.safe);
      sum.ran++; sum.wages += r.wages; sum.brRent += r.brRent; sum.rent += r.rent || 0; sum.loans += r.loanPaid; sum.tax += r.tax; sum.xtra += r.xtra || 0; sum.loanInt += r.loanInt || 0;
      sum.contracts += r.contracts || 0; sum.dividends += r.dividends || 0;
      for (const k in r.bySec) sum.bySec[k] = (sum.bySec[k] || 0) + r.bySec[k];
    }
  } finally { st.offlineSim = false; st.autoPolicies.crisis = pol; }
  sum.events = st.log.filter(l => !logBefore.has(l)).filter(l => l.kind === 'bad' || l.kind === 'good' || l.kind === 'card' || l.kind === 'deal').slice(0, 5).map(l => l.text);
  sum.sum = st.cash - sum.cash0; sum.nw = netWorth(st) - sum.nw0;
  log(st, '🌙 Yokluğunda ' + sum.ran + ' gün geçti: kasa ' + (sum.sum >= 0 ? '+' : '') + money(sum.sum) + ', net değer ' + (sum.nw >= 0 ? '+' : '') + money(sum.nw) + '.', sum.sum >= 0 ? 'good' : 'bad');
  return sum;
}
function applyOffline(st, sum) { /* v11: sonuç simulateOffline ile zaten uygulanır; eski çağrılarla uyum için boş */ }

// ---- karar kartı akışı ----
function spawnCard(st, forced, fsecs) {
  const pool = forced ? [CARD[forced]] : CARDS.filter(c => c.id !== st.lastCard && c.when(st));
  if (!pool.length) return;
  const c = pool.length === 1 ? pool[0] : pool[Math.floor(rnd(st) * pool.length)];
  let rev = 0; for (const b of st.branches) rev += b.last.rev;
  const secs = (fsecs || (c.secs ? c.secs(st) : ownedSecs(st))).filter(Boolean);
  st.pending = { id: c.id, day: st.day, deadline: st.day + 6, secs, scale: Math.max(10e3, rev) };
  st.lastCard = c.id;
  const pol = crisisPolicy(st);
  if (pol !== 'manual') resolveCard(st, policyPick(st, c, st.pending, pol), POLICY_WHO[pol]);
  else if (typeof onCard === 'function') onCard();
}
function applyFx(st, fx, p, title) {
  if (!fx) return;
  if (fx.cash) xItem(st, fx.cash * p.scale, 'card');
  if (fx.rep) addRep(st, fx.rep);
  if (fx.mod) st.mods.push({ name: title, secs: fx.mod.all ? null : p.secs.slice(), demand: fx.mod.demand, unit: fx.mod.unit, days: fx.mod.days });
  if (fx.price) for (const b of st.branches) if (p.secs.includes(b.sec)) b.price *= fx.price;
  if (fx.wage) st.wageMul *= fx.wage;
  if (fx.campaign) for (const sec of p.secs) if (st.sectors[sec] && st.sectors[sec].campaign <= 0) st.sectors[sec].campaign = 10;
  if (fx.pop) for (const b of st.branches) b.pop = Math.min(1.5, b.pop + fx.pop);
  if (fx.divest) for (let i = 0; i < fx.divest; i++) { // en düşük seviyeli şubeyi devret (son şube kalır)
    const mine = st.branches.filter(b => p.secs.includes(b.sec)).sort((a, b) => a.lvl - b.lvl);
    if (mine.length <= 1) break;
    ACTIONS.sell(st, mine[0].id);
  }
  if (fx.hearts) for (let i = 0; i < -fx.hearts; i++) loseHeart(st, '💥 ' + title + ' kararı pahalıya patladı.');
}
function resolveCard(st, idx, who) {
  const p = st.pending; if (!p) return 'Bekleyen karar yok.';
  const c = CARD[p.id], o = c && c.opts[idx]; if (!o) return 'Geçersiz seçenek.';
  st.pending = null; st.stats.cards++;
  const before = { cash: st.cash, rep: st.rep, hearts: st.hearts, n: st.branches.length, mods: st.mods.length, wage: st.wageMul };
  log(st, c.icon + ' ' + c.title + ': "' + o.label + '"' + (who ? ' (' + who + ')' : ''), 'card');
  applyFx(st, o.fx, p, c.title);
  if (o.risk) {
    const prob = typeof o.risk.p === 'function' ? o.risk.p(st, p) : o.risk.p;
    if (rnd(st) < prob) { log(st, '⚠️ ' + o.risk.badText, 'bad'); applyFx(st, o.risk.bad, p, c.title); }
    else { log(st, '✅ ' + o.risk.goodText, 'good'); applyFx(st, o.risk.good, p, c.title); }
  }
  // v24 (Aşama E): kararın sonucu tek satırda, rakamla
  const parts = [], dc = st.cash - before.cash, dr = st.rep - before.rep;
  if (Math.abs(dc) >= 1) parts.push((dc > 0 ? '💰 +' : '💸 ') + money(dc));
  if (Math.abs(dr) >= 0.5) parts.push('⭐ ' + (dr > 0 ? '+' : '') + Math.round(dr));
  if (st.hearts < before.hearts) parts.push('❤ −' + (before.hearts - st.hearts));
  if (st.branches.length < before.n) parts.push('🏪 ' + (before.n - st.branches.length) + ' şube devredildi');
  if (Math.abs(st.wageMul / before.wage - 1) > 1e-6) parts.push('👥 maaşlar ' + (st.wageMul > before.wage ? '+' : '') + Math.round((st.wageMul / before.wage - 1) * 100) + '% (kalıcı)');
  for (const m of st.mods.slice(before.mods)) { const bits = []; if (m.demand) bits.push('talep ' + (m.demand > 1 ? '+' : '') + Math.round((m.demand - 1) * 100) + '%'); if (m.unit) bits.push('maliyet ' + (m.unit > 1 ? '+' : '') + Math.round((m.unit - 1) * 100) + '%'); if (bits.length) parts.push('📊 ' + bits.join(', ') + ' · ' + m.days + ' gün'); }
  if (o.fx && o.fx.price) parts.push('🏷️ fiyatlar ' + (o.fx.price > 1 ? '+' : '') + Math.round((o.fx.price - 1) * 100) + '%');
  if (o.fx && o.fx.campaign) parts.push('📣 10 günlük kampanya');
  st.lastOutcome = { day: st.day, title: c.title, parts };
  log(st, '↳ Sonuç: ' + (parts.length ? parts.join(' · ') : 'görünür bir değişiklik yok'), dc < 0 || dr < 0 || st.hearts < before.hearts ? 'bad' : 'good');
  return true;
}

// ---- rakip işletmeler ----
const branchValue = (sec, lvl) => SEC[sec].C * (1 + 0.3 * lvl * (lvl - 1));
function rivalTick(st) {
  const before = st.rivals.length;
  st.rivals = st.rivals.filter(r => r.until > st.day);
  if (st.rivals.length < before) log(st, '🤝 Bir rakip işletme başka bir yatırımcıya satıldı.', '');
  if (curRank(st) < MA_RANK) return;
  if (!st.nextRival) st.nextRival = st.day + 3;
  if (st.day < st.nextRival || st.rivals.length >= 3) return;
  const rank = curRank(st);
  const open = SECTORS.filter(s => SECTOR_RANK[s.id] <= rank && s.C <= Math.max(1e6, companyValue(st) * 0.6));
  if (!open.length) return;
  const owned = open.filter(s => st.branches.some(b => b.sec === s.id));
  const pool = owned.length && rnd(st) < 0.7 ? owned : open;
  const s = pool[Math.floor(rnd(st) * pool.length)];
  const n = 1 + Math.floor(rnd(st) * 3), lvl = 1 + Math.floor(rnd(st) * 3);
  const factor = 0.7 + rnd(st) * 0.6, pop = 0.8 + rnd(st) * 0.5; // RNG sırası öncekiyle aynı
  const est = rivalEstProfit(st, s.id, lvl, pop) * n; // v21 (O3): fiyat = defter değeri + kârlılık
  const fair = branchValue(s.id, lvl) * n + est * RIVAL_VAL_DAYS;
  st.rivals.push({
    id: st.loanSeq++, sec: s.id, n, lvl, pop, est,
    name: RIVAL_PREFIX[Math.floor(rnd(st) * RIVAL_PREFIX.length)] + ' ' + s.name + ' ' + RIVAL_SUFFIX[Math.floor(rnd(st) * RIVAL_SUFFIX.length)],
    price: Math.round(fair * factor / 1000) * 1000, fair, until: st.day + 25,
  });
  log(st, '🏷️ Satılık rakip: ' + st.rivals[st.rivals.length - 1].name + ' (' + n + ' şube). Finans sekmesine bak.', 'deal');
  st.nextRival = st.day + 18 + Math.floor(rnd(st) * 18);
}

