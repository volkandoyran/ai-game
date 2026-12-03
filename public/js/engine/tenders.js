'use strict';
// engine/tenders.js — İhale masası, sözleşmeler, pazar payı, toplu yükseltme ve kadro planı.

// ---- v5: İhale Masası ----
function tenderTick(st) {
  // süresi dolan ihaleler sonuçlanır
  for (const t of st.activeTenders) {
    if (st.day < t.until) continue;
    if (t.bid != null) {
      // v12: rakipler teklif verir; en düşük marjı geçmek gerekir, sonra şirketin yeterliliği (itibar, kapasite, kadro, stok, finans) değerlendirilir
      let low = Infinity; for (let i = 0; i < (t.rivals || 2); i++) low = Math.min(low, RIVAL_LO + rnd(st) * (RIVAL_HI - RIVAL_LO));
      const qual = rnd(st) < tenderQual(st, t, t.fast);
      if (t.bid < low && qual) {
        const over = OVERRUN_MIN + rnd(st) * (OVERRUN_MAX - OVERRUN_MIN); // gerçek maliyet ancak iş başlayınca belli olur
        const total = t.budget * (1 + t.bid), cost = t.budget * (1 + over), days = Math.max(5, Math.round(t.days * (t.fast ? FAST_DAYS : 1)));
        const have = st.branches.filter(b => b.sec === t.sec).length;
        st.contracts.push({ id: t.id, name: t.name, sec: t.sec, need: t.need, daily: total / days, left: days, deposit: t.deposit, cost: cost / days, net: 0, margin: t.bid, over, gov: t.gov,
          load: tenderLoad(st, t, t.fast), have0: have, late: 0 });
        st.stats.tenders = (st.stats.tenders || 0) + 1; addRep(st, TENDER_REP_WIN);
        log(st, '🏆 İhaleyi kazandın: ' + t.name + ' (marj ' + pct(t.bid) + ')! ' + t.days + ' gün boyunca hakediş, ⭐ +' + TENDER_REP_WIN + (over > t.bid ? '. Dikkat: maliyetler teklifini aşıyor, bu iş zarar ettirecek.' : '.'), over > t.bid ? 'bad' : 'deal');
        pushNews(st, '🏆 ' + t.name + ' ihalesini holdingin kazandı');
      } else {
        st.cash += t.deposit;
        log(st, '📜 ' + t.name + ' ihalesini ' + (t.bid >= low ? 'rakip %' + Math.round(low * 100) + ' marjla kazandı' : 'kaybettin: idare yeterliliğini (kapasite, kadro, stok, finans) zayıf buldu') + '. Teminatın (' + money(t.deposit) + ') iade edildi.', '');
      }
    }
  }
  st.activeTenders = st.activeTenders.filter(t => st.day < t.until);
  if (st.day < st.nextTender) return;
  st.nextTender = st.day + TENDER_PERIOD;
  const owned = ownedSecs(st);
  if (!owned.length || !st.unlockedTabs.finance) return;
  let rev = 0; for (const b of st.branches) rev += b.last.rev;
  const pool = TENDER_KINDS.filter(k => k.secs.some(x => owned.includes(x)));
  const others = TENDER_KINDS.filter(k => !pool.includes(k) && k.secs.some(x => SECTOR_RANK[x] <= curRank(st)));
  for (let i = 0; i < 3; i++) {
    const src = (pool.length && (rnd(st) < 0.8 || !others.length)) ? pool : others;
    if (!src.length) break;
    const k = src[Math.floor(rnd(st) * src.length)];
    const secs = k.secs.filter(x => owned.includes(x)), sec = (secs.length ? secs : k.secs)[0];
    const S = SEC[sec];
    const budget = Math.round(Math.max(S.C * 2, rev * (25 + rnd(st) * 30)) / 1000) * 1000;
    const days = 20 + Math.floor(rnd(st) * 21);
    st.activeTenders.push({ id: st.tenderSeq++, name: k.name, gov: !!k.gov, sec, need: 1 + Math.floor(rnd(st) * 4), budget, days,
      deposit: Math.round(budget * TENDER_DEPOSIT), until: st.day + TENDER_BID_DAYS, bid: null, rivals: 1 + Math.floor(rnd(st) * 4) });
  }
  bigTender(st); // v23
  log(st, '📜 İhale Masası: 3 yeni ihale açıldı. Teklifler ' + TENDER_BID_DAYS + ' gün içinde kapanıyor.', 'deal');
  pushNews(st, '📜 Devlet ve özel sektör ' + st.activeTenders.length + ' yeni ihaleye çıktı');
}
// kazanma şansı: teklif seviyesi × itibar × sektördeki pazar payı (devlet ihalelerinde itibar daha önemli)
// v12: kazanma = rakiplerin hepsinden düşük marj × yeterlilik. Yeterlilik: itibar, pazar payı, boş kapasite, kadro, stok, finans, teslim süresi.
function tenderBeat(t, margin) { const k = t.rivals || 2; return Math.max(0, Math.min(1, Math.pow((RIVAL_HI - margin) / (RIVAL_HI - RIVAL_LO), k))); }
function secLoad(st, sec) { let l = 0; for (const c of st.contracts) if (c.sec === sec && c.load) { const have = st.branches.filter(b => b.sec === sec).length; l += c.load * (c.have0 || have) / Math.max(1, have); } return l; }
function tenderLoad(st, t, fast) { const have = st.branches.filter(b => b.sec === t.sec).length; return Math.min(LOAD_MAX, LOAD_BASE * t.need / Math.max(1, have)) * (fast ? FAST_LOAD : 1); }
function tenderReady(st, t, fast) {
  const mine = st.branches.filter(b => b.sec === t.sec);
  const free = 1 - secLoad(st, t.sec), need = tenderLoad(st, t, fast);
  const staff = mine.length ? mine.reduce((a, b) => a + b.cashiers / maxCashiers(b), 0) / mine.length : 0;
  const stock = mine.length ? mine.reduce((a, b) => a + (b.autoStock ? 5 : Math.min(10, stockDaysLeft(b))), 0) / mine.length : 0;
  const fin = st.cash + creditRoom(st) >= t.budget * 0.2;
  return {
    cap: free >= need ? 1 : 0.5, staff: 0.8 + 0.4 * staff, stock: stock >= 3 ? 1.05 : stock >= 1.5 ? 1 : 0.85, fin: fin ? 1.05 : 0.8, fast: fast ? FAST_WIN : 1,
    free, need, staffR: staff, stockD: stock, finOk: fin,
  };
}
function tenderQual(st, t, fast) {
  const repF = (t.gov ? 0.55 : 0.75) + (t.gov ? 0.9 : 0.5) * st.rep / 100;
  const shF = 0.85 + 0.6 * marketShare(st, t.sec);
  const capF = t.gov && st.branches.some(b => regRule(b.reg) && regRule(b.reg).govTender) ? REG_RULES.ankara.govTender : 1; // v6: Başkent
  const R = tenderReady(st, t, fast);
  return Math.max(0.05, Math.min(1, repF * shF * capF * R.cap * R.staff * R.stock * R.fin * R.fast));
}
function tenderWinP(st, t, margin, fast) {
  return Math.max(0.01, Math.min(0.97, tenderBeat(t, margin) * tenderQual(st, t, fast != null ? fast : t.fast)));
}
function contractsTick(st) {
  let p = 0;
  for (const c of st.contracts) {
    const have = st.branches.filter(b => b.sec === c.sec).length;
    if (have < c.need) { // kapasite kaybı: sözleşme feshedilir, teminat yanar
      c.left = 0; c.failed = true; addRep(st, -8);
      log(st, '⚠️ ' + c.name + ' sözleşmesi feshedildi: ' + SEC[c.sec].name + ' şube sayın ' + c.need + '\'nin altına düştü. Teminat yandı, ⭐ −8.', 'bad');
      continue;
    }
    let net = c.daily - c.cost; // hakediş − işin gerçek maliyeti
    // v12: sektör kapasitesi aşılırsa teslimat gecikir: gecikme cezası hakedişin %30'u, her 10 gecikme gününde ⭐ −1
    if (secLoad(st, c.sec) > LOAD_MAX + 1e-9) { net -= c.daily * 0.3; c.late = (c.late || 0) + 1; if (c.late % 10 === 0) { addRep(st, -1); log(st, '⏰ ' + c.name + ': kapasite yetmiyor, teslimat gecikiyor (' + c.late + ' gün). Gecikme cezası ve ⭐ −1.', 'bad'); } }
    st.cash += net; p += net; c.net = (c.net || 0) + net;
    if (--c.left <= 0) {
      st.cash += c.deposit;
      if (c.net < 0) { addRep(st, TENDER_REP_LOSS); log(st, '📉 ' + c.name + ' zararla tamamlandı (' + money(c.net) + '). Düşük teklif maliyeti karşılamadı, ⭐ ' + TENDER_REP_LOSS + '.', 'bad'); }
      else { addRep(st, 2); log(st, '✅ ' + c.name + ' tamamlandı: toplam kâr ' + money(c.net) + ', teminat iade edildi.', 'good'); }
    }
  }
  st.contracts = st.contracts.filter(c => c.left > 0);
  return p;
}

const sum30 = (st, k) => { let p = 0; const h = st.hist; for (let i = Math.max(0, h.length - 30); i < h.length; i++) p += h[i][k] || 0; return p; };
const profit30 = (st) => { let p = 0; const h = st.hist; for (let i = Math.max(0, h.length - 30); i < h.length; i++) p += h[i].profit; return p; };
const csWages = (st) => { let w = 0; for (const c of CSUITE) w += csWage(csl(st, c.id)); return w; };
// Sektör pazar payı: seviye ağırlıklı şube gücünün, piyasadaki rakip gücüne oranı
function marketShare(st, sec) {
  let w = 0; const regs = new Set();
  for (const b of st.branches) if (b.sec === sec) { w += lvlMul(b.lvl); regs.add(b.reg); }
  let r = MARKET_BASE * Math.max(1, regs.size); // her bölgenin kendi rakipleri var
  for (const x of st.rivals || []) if (x.sec === sec) r += x.n * lvlMul(x.lvl);
  return w / (w + r);
}
// Toplu işlemler için plan: maliyet ve eklenecek günlük maaş (arayüz ve eylem aynı hesabı kullanır)
function upgradeAllPlan(st, sec) {
  let cost = 0, n = 0;
  for (const b of st.branches) if (b.sec === sec && b.lvl < MAX_LEVEL) { cost += upgradeCost(st, b); n++; }
  return { cost, n };
}
const STAFF_FEE_DAYS = 3; // işe alım bedeli: yeni kadronun 3 günlük maaşı
function staffPlan(st, sec) {
  const s = SEC[sec], wm = wageMulOf(st, sec) * mgrMul(st);
  let wage = 0, stock = 0, mgr = 0;
  const mine = st.branches.filter(b => b.sec === sec);
  for (const b of mine) {
    if (!b.autoStock) { wage += s.Wd * wm; stock++; }
    if (!(b.autoPrice && b.autoStaff)) { if (!(b.autoPrice || b.autoStaff)) wage += s.Wm * wm; mgr++; }
  }
  const dir = mine.length >= 2 && !st.sectors[sec].director;
  if (dir) wage += directorWage(st, sec);
  return { wage, fee: wage * STAFF_FEE_DAYS, stock, mgr, dir, n: stock + mgr + (dir ? 1 : 0) };
}
