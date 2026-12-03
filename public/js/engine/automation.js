'use strict';
// engine/automation.js — Kriz politikası, şube otomasyonu (AUTO_KEYS, newBranch), stok, uyarılar ve müdür planı (managerPlan).

// Kriz politikası: kartı kim karara bağlar
function crisisPolicy(st) {
  const p = st.autoPolicies && st.autoPolicies.crisis;
  if (p && p !== 'manual') return p;
  return st.settings.autoDecide ? 'safe' : 'manual';
}
// Seçeneğin beklenen nakit ve itibar etkisi (günlük ciro birimiyle); kalıcı maaş ve talep kaybı da nakit sayılır
function expectFx(st, o, p) {
  const one = (fx) => {
    if (!fx) return { cash: 0, rep: 0, hearts: 0 };
    let cash = fx.cash || 0;
    if (fx.wage) cash -= 30 * (fx.wage - 1) * 20;
    if (fx.mod && fx.mod.demand) cash += (fx.mod.demand - 1) * fx.mod.days * 0.5;
    if (fx.mod && fx.mod.unit) cash -= (fx.mod.unit - 1) * fx.mod.days * 0.3;
    if (fx.divest) cash -= fx.divest * 2;
    return { cash, rep: fx.rep || 0, hearts: fx.hearts || 0 };
  };
  const a = one(o.fx);
  if (o.risk) {
    const q = typeof o.risk.p === 'function' ? o.risk.p(st, p) : o.risk.p, b = one(o.risk.bad), g = one(o.risk.good);
    a.cash += q * b.cash + (1 - q) * g.cash; a.rep += q * b.rep + (1 - q) * g.rep; a.hearts += q * b.hearts;
  }
  return a;
}
function policyPick(st, c, p, pol) {
  if (pol === 'safe') return c.def;
  let best = c.def, bk = null;
  c.opts.forEach((o, i) => {
    if (o.risky) return;
    const e = expectFx(st, o, p);
    if (e.hearts < 0) return;
    const k = pol === 'rep' ? [Math.round(e.rep * 10), e.cash] : [Math.round(e.cash * 100), e.rep];
    if (!bk || k[0] > bk[0] || (k[0] === bk[0] && k[1] > bk[1])) { bk = k; best = i; }
  });
  return best;
}
const POLICY_WHO = { safe: 'danışman güvenli seçeneği seçti', rep: 'politika: itibarı koru', cash: 'politika: nakdi koru' };

// v24: yeni şubenin otomasyonu tek, görünür bir kurala bağlıdır. Öncelik sırası:
//  1) şube açarken oyuncunun seçtiği kaynak şube ("#3'ten kopyala")
//  2) sektörün yönetim seviyesi (Manuel / Yardımcı / Yarı / Tam otomatik)
//  3) sektörün yeni şube ayarı (bir şubeden "Yeni şubeler böyle açılsın" ile kaydedilir)
//  4) holding varsayılanı (Ayarlar) ve sektörde en son açılan şubede açık olanlar (PR 31)
// Kural yalnızca açılış anında uygulanır; sonradan bir şubede yapılan değişiklik başka şubeye dokunmaz.
const AUTO_KEYS = ['autoStock', 'autoPrice', 'autoStaff'];
const AUTO_LBL = { autoStock: 'stok', autoPrice: 'fiyat', autoStaff: 'kadro' };
function autoTxt(set) { const on = AUTO_KEYS.filter((k, i) => set[i]).map(k => AUTO_LBL[k]); return on.length ? 'otomatik ' + on.join(', ') : 'otomasyon kapalı'; }
function newBranchAuto(st, sec, copyFrom) {
  const src = copyFrom != null ? st.branches.find(x => x.id === copyFrom) : null;
  if (src) return { set: AUTO_KEYS.map(k => !!src[k]), why: SEC[src.sec].name + ' #' + src.id + ' şubesinden kopyalandı', src: 'copy' };
  const sc = st.sectors[sec] || {}, M = MODE[sc.mode];
  if (M) return { set: M.set.slice(), why: 'sektörün yönetim seviyesi (' + M.name + ')', src: 'mode' };
  if (Array.isArray(sc.tpl)) return { set: AUTO_KEYS.map((k, i) => !!sc.tpl[i]), why: 'sektörün yeni şube ayarı', src: 'tpl' };
  const sib = st.branches.filter(x => x.sec === sec).pop();
  const set = AUTO_KEYS.map(k => !!(st.settings[k] || (sib && sib[k])));
  const fromSib = sib && AUTO_KEYS.some((k, i) => set[i] && !st.settings[k]);
  return { set, why: fromSib ? 'son açılan #' + sib.id + ' şubesinin ayarları' : 'holding varsayılanı (Ayarlar)', src: fromSib ? 'sibling' : 'holding' };
}
// Sektör seviyesi seçiliyken bir şube ondan ayrılırsa seviye "Karma"ya döner; yeni şube kuralı seviyenin ayarı olarak korunur.
function modeCheck(st, sec) {
  const sc = st.sectors[sec], M = sc && MODE[sc.mode]; if (!M) return;
  if (st.branches.some(b => b.sec === sec && AUTO_KEYS.some((k, i) => !!b[k] !== M.set[i]))) { sc.tpl = M.set.slice(); sc.mode = null; }
}
function newBranch(st, sec, cost, reg, copyFrom) {
  const s = SEC[sec];
  const A = newBranchAuto(st, sec, copyFrom);
  const b = {
    id: st.nextId++, sec, reg: reg || st.regions.expand || 'mahalle', lvl: 1, pop: 1, cashiers: 1,
    price: basePrice(st, sec), stock: s.D * 4, invested: cost,
    autoStock: A.set[0], autoPrice: A.set[1], autoStaff: A.set[2],
    avgSales: s.D * 0.5, avgProfit: 0,
    last: { demand: 0, sold: 0, rev: 0, profit: 0, stockout: false, restocked: 0 }, born: st.day,
  };
  const sp = specOf(st, sec); if (sp) b.capMul = sp.cap;
  { const lc = lvMul(st, sec, 'cap'); if (lc !== 1) b.lvCap = lc; } // v24: sektör kolu
  st.branches.push(b);
  st.cash -= cost;
  newBranch.why = A.why; // yalnızca açılış günlüğü için (kayda yazılmaz)
  return b;
}

// v9: stok yönetimi yardımcıları
const STOCK_DAYS = [3, 5, 7, 14], LOW_STOCK_DAYS = 1.5;
const stockDaily = (b) => Math.max(b.avgSales, SEC[b.sec].D * 0.5);
const stockDaysLeft = (b) => (b.avgSales > 0 ? b.stock / b.avgSales : 99);
// v24: uyarı merkezi. Uyarılar her gün şube durumundan yeniden hesaplanır: sorun çözülünce kendiliğinden kaybolur.
// Aynı türdeki uyarılar birleşir; oyuncu bir uyarıyı 10 gün susturabilir. Susturma, uyarının şube kümesine bağlıdır:
// başka bir şubede aynı sorun çıkarsa uyarı yeniden görünür.
const ALERT_MUTE_DAYS = 10, LOSS_ALERT_DAYS = 14, PRICE_HI = 1.6;
const ALERT_DEF = {
  out:      { sev: 4, icon: '📦', one: 'stoğu bitti, müşteri kaçıyor', many: 'şubede stok bitti', fix: 'Stok al ya da otomatik stoğu aç.' },
  autoOut:  { sev: 4, icon: '💸', one: 'otomatik stok için kasada nakit yok', many: 'şubede otomatik stok nakit bulamadı', fix: 'Kasaya nakit gir (Finans) ya da zarar eden şubeyi gözden geçir.' },
  queue:    { sev: 3, icon: '👥', one: 'kuyruk var, satış ekibi yetmiyor', many: 'şubede kuyruk var', fix: 'Satış ekibi ekle ya da otomatik kadroyu aç.' },
  low:      { sev: 2, icon: '📦', one: 'stoğu 1,5 günden az', many: 'şubede stok azalıyor', fix: 'Toplu stok siparişi ver.' },
  priceLo:  { sev: 2, icon: '🏷️', one: 'maliyetinin altında satıyor', many: 'şube maliyetin altında satıyor', fix: 'Fiyatı artır ya da otomatik fiyatı aç.' },
  queueMax: { sev: 1, icon: '⬆️', one: 'en kalabalık ekiple bile yetişemiyor', many: 'şube kapasitesinin sınırında', fix: 'Şubeyi yükselt: kapasite ve ekip sınırı artar.' },
  priceHi:  { sev: 1, icon: '🏷️', one: 'fiyatı çok yüksek, itibarı düşüyor', many: 'şubede fiyat çok yüksek', fix: 'Fiyatı düşür ya da otomatik fiyatı aç.' },
  loss:     { sev: 1, icon: '📉', one: 'iki haftadır zarar ediyor', many: 'şube iki haftadır zarar ediyor', fix: 'Fiyat, ekip ve stoğu gözden geçir; düzelmezse sat.' },
};
// v24 (Aşama E): kuyruk yüzünden kaçan günlük kâr (talep − kapasite) × birim marj. Oyuncuya kadronun değerini rakamla gösterir.
function lostProfit(st, b) { const L = b.last || {}, gap = Math.max(0, (L.demand || 0) - capacity(b)); return gap * Math.max(0, b.price * leaderMul(st, b) - branchUnit(st, b)); }
function branchIssues(st, b) {
  const L = b.last || {}, out = [];
  if (L.stockout) out.push(b.autoStock ? 'autoOut' : 'out');
  else if (!b.autoStock && b.avgSales > 0 && stockDaysLeft(b) < LOW_STOCK_DAYS) out.push('low');
  if (st.day > 2 && L.demand > capacity(b) * 1.15) { if (b.cashiers >= maxCashiers(b)) out.push('queueMax'); else if (!b.autoStaff) out.push('queue'); }
  if (!b.autoPrice) { if (b.price > refPrice(st, b.sec) * PRICE_HI) out.push('priceHi'); else if (b.price < branchUnit(st, b)) out.push('priceLo'); }
  if (!L.stockout && b.avgProfit < 0 && st.day - (b.born || 0) > (SEC[b.sec].ramp || 0) + LOSS_ALERT_DAYS) out.push('loss');
  return out;
}
function alertsOf(st, all) {
  const by = {};
  for (const b of st.branches) for (const k of branchIssues(st, b)) (by[k] = by[k] || []).push(b);
  const mute = st.alertMute || {}, list = [];
  for (const k in by) {
    const D = ALERT_DEF[k], bs = by[k], key = k + ':' + bs.map(b => b.id).sort((x, y) => x - y).join(',');
    const name = (b) => SEC[b.sec].name + ' #' + b.id;
    let text = bs.length === 1 ? name(bs[0]) + ' ' + D.one : bs.length + ' ' + D.many + ' (' + bs.slice(0, 3).map(name).join(', ') + (bs.length > 3 ? '…' : '') + ')';
    if (k === 'queue' || k === 'queueMax') { const lp = bs.reduce((x, b) => x + lostProfit(st, b), 0); if (lp >= 1) text += ' · günde ~' + money(lp) + ' kâr kaçıyor'; }
    const muted = (mute[key] || 0) > st.day;
    if (muted && !all) continue;
    list.push({ k, key, sev: D.sev, icon: D.icon, text, fix: D.fix, ids: bs.map(b => b.id), sec: bs[0].sec, muted });
  }
  return list.sort((a, b) => b.sev - a.sev || b.ids.length - a.ids.length);
}
function stockAllPlan(st, sec, days) {
  const items = []; let cost = 0;
  for (const b of st.branches) {
    if (b.autoStock || (sec && b.sec !== sec)) continue;
    const q = Math.max(0, stockDaily(b) * days - b.stock); if (q < 1e-6) continue;
    const c = q * branchUnit(st, b); items.push({ b, q, c }); cost += c;
  }
  return { items, cost };
}
function buyStockQty(st, b, qty, minCash) {
  const u = branchUnit(st, b);
  qty = Math.max(0, Math.min(qty, Math.max(0, st.cash - Math.min(0, minCash || 0)) / u));
  const c0 = st.cash; st.cash -= qty * u;
  if (minCash < 0) supplierDrew(st, c0); // v25: tedarikçi vadesinin bugünkü kullanımı
  mechBuy(b, qty); // galeri: yeni araç stok yaşını düşürür
  b.stock += qty;
  return qty;
}

// v25: müdür stratejisi. Otomasyon oyunu oyuncunun yerine oynamaz: oyuncu sektör için bir strateji seçer,
// müdür (ve Yardımcı moddaki öneri) o stratejiyi uygular. Fiyat ve hizmet şube itibarını (müşteri sadakati) zamanla
// değiştirir; "Kısa vadeli kâr" dışındaki stratejiler bu uzun vadeli etkiyi hesaba katar.
const STRATS = [
  { id: 'kar', icon: '💰', name: 'Kısa vadeli kâr', short: 'Kâr', txt: 'Müdür yalnızca bugünün kârına bakar: fiyatı tavana yakın, ekibi dar tutar. İtibar ve müşteri zamanla erir.' },
  { id: 'dengeli', icon: '⚖️', name: 'Dengeli', short: 'Dengeli', txt: 'Bugünkü kârla fiyatın ve hizmetin itibara uzun vadeli etkisini birlikte tartar. Varsayılan strateji.' },
  { id: 'pay', icon: '📈', name: 'Pazar payı', short: 'Pazar payı', txt: 'Fiyatı piyasanın altında tutar, kuyruğa izin vermez: bugünden kâr verip müşteri ve itibar kazanır. Dengeli plana göre uzun vadeli kârın en çok %15 kadarından vazgeçer.' },
  { id: 'sadakat', icon: '💎', name: 'Sadakat ve kalite', short: 'Sadakat', txt: 'Fiyatı piyasa bandında (%85–120) tutar, kuyruk ve stoksuzluğa izin vermez (stok 7 günlük tutulur); itibar en yükseğe yerleşir.' },
];
const STRAT = Object.fromEntries(STRATS.map(x => [x.id, x]));
const STRAT_DEF = 'dengeli', PAY_FLOOR = 0.85, PAY_TODAY = 0.5; // pazar payı: dengeli planın uzun vadeli kârının %85'i, bugünkünün yarısı korunur
const stratOf = (st, sec) => { const k = st.sectors[sec] && st.sectors[sec].strat; return STRAT[k] ? k : STRAT_DEF; };
// fiyatın itibara etkisi: piyasanın altında satmak müşteri kazandırır, üstünde satmak kaçırır (itibar hedefine eklenir)
const popPriceFx = (pr) => Math.max(-0.35, Math.min(0.2, 0.6 * (1 - pr)));
// itibarın uzun vadede yerleşeceği seviye (simDay'deki günlük itibar denkleminin denge noktası)
function popSS(st, b, pr, capFrac, popT) {
  const t = 1.25 + (popT != null ? popT : lvAll(st, b.sec).popT) + popPriceFx(pr) - 2.5 * capFrac - (pr > 1.6 ? 5 * (pr - 1.6) : 0);
  return Math.max(0.3, Math.min(1.5, t));
}
// otomatik stokun yenileme eşiği ve hedefi (gün): sadakat stratejisi stoksuz kalmayı göze almaz
const stockBand = (st, b) => {
  const B = stratOf(st, b.sec) === 'sadakat' ? [3, 7] : [2, 5];
  return b.sec === 'market' ? [Math.min(B[0], 2.5), MX_MARKET_DAYS] : B; // market: raf tazeliği için 4 günden fazla stok tutulmaz
};

// Müdürün fiyat ve kadro kararı: talep modeline göre (fiyat, ekip) çiftlerini tarar, sektörün stratejisine göre seçer.
// Dönen v bugünkü günlük kâr, vl itibar yerleştiğinde beklenen günlük kâr, ps itibar hedefi, sl uzun vadeli satış.
// v10: Yardımcı mod için tam arama (şubede müdür olmasa da fiyat ve ekibi birlikte önerir)
function tipPlan(st, b, strat) { const pl = managerPlan(st, Object.assign({}, b, { autoPrice: true, autoStaff: true }), strat); return Object.assign(pl, { n: Math.max(1, Math.min(maxCashiers(b), pl.n)) }); }
function managerPlan(st, b, strat) {
  const s = SEC[b.sec], P0 = refPrice(st, b.sec), u = branchUnit(st, b), wc = s.Wc * wageMulOf(st, b.sec), lm = leaderMul(st, b);
  const S = STRAT[strat] ? strat : stratOf(st, b.sec), pop0 = Math.max(0.3, b.pop), lv = lvAll(st, b.sec), sb = stockBand(st, b);
  const uw = u * (1 + (b.autoStock ? (sb[0] + sb[1]) / 2 : 3) * s.spoil * lv.spoil); // bozulan stok da birim maliyete eklenir
  const nMin = b.autoStaff ? 1 : b.cashiers, nMax = b.autoStaff ? maxCashiers(b) : b.cashiers, core = demandCore(st, b), E = secE(st, b.sec), K = s.K * (b.capMul || 1) * (b.lvCap || 1) * mechCap(b), mx0 = mechDemand(b), ssF = mechSS(b), mxm = ssF && mxRead(b);
  const bLo = S === 'sadakat' ? 0.85 : 0, bHi = S === 'pay' ? 1.0 : S === 'sadakat' ? 1.2 : 9; // stratejinin fiyat bandı (× piyasa fiyatı)
  // (fiyat, ekip) taraması; her aday için bugünkü kâr v, itibar yerleşince kâr vl, itibar hedefi ps, uzun vadeli satış sl
  const scan = (visit) => {
    for (let f = 0.6; f <= 1.6001; f += 0.05) {
      const p = b.autoPrice ? P0 * f : b.price, pr = p / P0, m = p * lm - uw;
      const d = core * regDemand(st, b, p) * Math.pow(P0 / p, E), band = !b.autoPrice || (pr >= bLo - 1e-6 && pr <= bHi + 1e-6);
      const t0 = 1.25 + lv.popT + popPriceFx(pr) - (pr > 1.6 ? 5 * (pr - 1.6) : 0); // popSS ile aynı denklem, döngü dışına alındı
      for (let n = nMin; n <= nMax; n++) {
        const cap = n * K, v = Math.min(d, cap) * m - n * wc; // Pazar Lideri cirosu dahil (v24: kapasite kolu ve uzmanlaşma dahil)
        const qf = d > cap ? (d - cap) / d : 0, ps = Math.max(0.3, Math.min(1.5, t0 - 2.5 * qf));
        const dl = d * ps / pop0 * (ssF ? ssF(mxm, pr, qf) / mx0 : 1), sl = Math.min(dl, cap); // v25: fiyata/kuyruğa bağlı sektör göstergeleri de uzun vadede yerleşir (mechDemandSS)
        visit(p, n, v, sl * m - n * wc, ps, sl, dl > cap * 1.0001, band);
      }
      if (!b.autoPrice) break;
    }
  };
  const pick = (score) => { let best = null, bk = -Infinity, B = null; scan((p, n, v, vl, ps, sl, q, band) => { const k = score(v, vl, sl, q, band); if (k > bk) { bk = k; B = [p, n, v, vl, ps, sl]; } }); if (B) best = { p: B[0], n: B[1], v: B[2], vl: B[3], ps: B[4], sl: B[5] }; return best; };
  const bal = (v, vl) => 0.4 * v + 0.6 * vl, NO = -Infinity;
  let best;
  if (S === 'kar') best = pick(v => v);
  else if (S === 'dengeli') best = pick(bal);
  else {
    // bant içindeki kuyruksuz planlar; ekip yetmiyorsa bant içindeki bütün planlar
    let okN = 0; scan((p, n, v, vl, ps, sl, q, band) => { if (band && !q) okN++; });
    const inPool = (q, band) => band && (!okN || !q);
    if (S === 'pay') { // dengeli planın kârından en fazla %15 (uzun vade) ve %50 (bugün) vazgeçen planlar içinde en çok müşteri
      const top = pick(bal), floor = PAY_FLOOR * Math.max(0, top ? top.vl : 0), vMin = PAY_TODAY * Math.max(0, top ? top.v : 0);
      best = pick((v, vl, sl, q, band) => (inPool(q, band) && vl >= floor && v >= vMin ? sl + 1e-9 * vl : NO));
    } else { best = pick((v, vl, sl, q, band) => (inPool(q, band) ? vl : NO)); if (best && best.vl < 0) best = null; }
    if (!best) best = pick(bal); // maliyet şokunda bant zarar ettiriyorsa müdür dengeli davranır
  }
  return Object.assign({ s: S }, best);
}
