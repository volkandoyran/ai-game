'use strict';
// systems/execs-ipo.js — v22 kişi bazlı yöneticiler, halka arz ve başarımlar.

// ============================ v22: YÖNETİCİLER (KİŞİ BAZINDA), HALKA ARZ VE TEMELE BAĞLI BORSA ============================
// Her dolu koltukta bir kişi var: kıdem, sadakat ve aylık performans. Kıdem dolunca terfi %25 indirimli; sadakat 30'un
// altına düşerse rakip holdinge geçebilir. Kararlar hashNoise ile verilir (RNG akışı değişmez).
const EXEC_FIRST = ['Elif', 'Burak', 'Zeynep', 'Emre', 'Deniz', 'Cem', 'Ece', 'Mert', 'Selin', 'Kaan', 'Derya', 'Onur', 'Nazlı', 'Barış', 'İpek', 'Tolga'];
const EXEC_LAST = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Koç', 'Kılıç', 'Polat', 'Erdem', 'Aksoy', 'Tekin', 'Uçar'];
const EXEC_PROMO_DAYS = 180, EXEC_SEV_DAYS = 30, EXEC_BONUS_DAYS = 30, EXEC_PROMO_DISC = 0.75;
const pickOf = (arr, n) => arr[Math.floor((n + 1) / 2 * arr.length) % arr.length];
function execNew(st, id, loy) {
  const i = CSUITE.findIndex(c => c.id === id);
  return { name: pickOf(EXEC_FIRST, hashNoise(st.seed, st.day, 9301 + i)) + ' ' + pickOf(EXEC_LAST, hashNoise(st.seed, st.day, 9401 + i)), since: st.day, loy: loy || 70, perf: 50, promo: false, warned: false };
}
const execOf = (st, id) => (st.execs && st.execs[id]) || null;
// koltuğa özgü ölçüt: CFO kâr ve borç, CMO ciro büyümesi, COO stok kesintisi; diğerleri genel büyümeyle ölçülür
function execKpi(st, id) {
  const h = st.hist, n = h.length;
  if (id === 'cfo') { const cv = companyValue(st); return (profit30(st) > 0 ? 8 : -15) - (cv > 0 && loanDebt(st) / cv > 0.5 ? 10 : 0); }
  if (id === 'cmo' && n > 60) { let a = 0, b = 0; for (let i = n - 30; i < n; i++) a += h[i].r || 0; for (let i = n - 60; i < n - 30; i++) b += h[i].r || 0; return b > 0 ? Math.max(-15, Math.min(15, 60 * (a / b - 1))) : 0; }
  if (id === 'coo' && st.branches.length) return 8 - 30 * st.branches.filter(b => b.last.stockout).length / st.branches.length;
  return 0;
}
function execTick(st) {
  if (!st.execs) st.execs = {};
  for (const C of CSUITE) { const l = csl(st, C.id); if (l && !st.execs[C.id]) st.execs[C.id] = execNew(st, C.id); if (!l && st.execs[C.id]) delete st.execs[C.id]; }
  if (st.day % 30 !== 0) return;
  const h = st.hist, n = h.length, g = n > 30 && h[n - 31].nw > 0 ? h[n - 1].nw / h[n - 31].nw - 1 : 0;
  const ph = st.crisis && st.crisis.ph, ceo = csl(st, 'ceo'), hr = csl(st, 'hr');
  CSUITE.forEach((C, i) => {
    const e = st.execs[C.id]; if (!e) return;
    const l = csl(st, C.id), nz = hashNoise(st.seed, st.day, 9501 + i);
    e.perf = Math.round(Math.max(0, Math.min(100, 45 + Math.max(-25, Math.min(25, 100 * g)) + (C.id !== 'ceo' ? 4 * ceo : 0) + execKpi(st, C.id) + 12 * nz)));
    e.loy = Math.max(0, Math.min(100, e.loy + (e.perf >= 65 ? 2 : e.perf < 40 ? -6 : 0) + 2 * hr - (ph === 'panic' || ph === 'rec' ? 5 : 0) - 2));
    if (!e.promo && l < CS_MAX && st.day - e.since >= EXEC_PROMO_DAYS * l) { e.promo = true; log(st, C.icon + ' ' + C.name + ' ' + e.name + ' terfiye hazır: bir sonraki seviye %' + Math.round((1 - EXEC_PROMO_DISC) * 100) + ' indirimli.', 'good'); }
    if (e.loy < 30 && nz > 0.2) {
      st.cSuite[C.id] = 0; delete st.execs[C.id];
      const rv = st.holdings.find(x => !x.gone);
      log(st, '🚪 ' + C.name + ' ' + e.name + ' sadakati düştüğü için istifa etti' + (rv ? ' ve ' + rv.name + '\'e geçti' : '') + '. Koltuk boş.', 'bad');
      if (rv) pushNews(st, rv.icon + ' ' + rv.name + ', ' + C.name + ' ' + e.name + '\'i transfer etti');
    } else if (e.loy < 40 && !e.warned) { e.warned = true; log(st, '⚠️ ' + C.name + ' ' + e.name + ' huzursuz (sadakat ' + e.loy + '). Prim vermezsen istifa edebilir.', 'bad'); }
    else if (e.loy >= 40) e.warned = false;
  });
}
// Halka arz: holdingin bir kısmı borsada satılır. Hisse fiyatı = hisse başı piyasa değerlemesi × duyarlılık;
// duyarlılık yatırımcı güvenine (büyüme, kâr, borç, itibar, temettü, kriz) doğru yavaşça kayar.
const IPO_RANK = 3, IPO_MIN_CV = 100e6, IPO_MIN_DAY = 180, IPO_SHARES = 100e6, IPO_FEE = 0.05, IPO_DISC = 0.9, IPO_FLOATS = [0.1, 0.2, 0.3], IPO_CONTROL = 0.51, IPO_TICKER = 'HLDG';
const ownShare = (st) => st.ipo ? 1 - st.ipo.pub / st.ipo.total : 1;
function ipoReqs(st) {
  return [
    [RANK_INFO[IPO_RANK].icon + ' ' + RANKS[IPO_RANK][1] + ' rütbesi', curRank(st) >= IPO_RANK],
    ['Şirket değeri en az ' + money(IPO_MIN_CV), companyValue(st) >= IPO_MIN_CV],
    ['Son 30 günde kâr', profit30(st) > 0],
    [IPO_MIN_DAY + '. günden sonra (denetlenmiş mali geçmiş)', st.day >= IPO_MIN_DAY],
    ['Vergi borcu ve kayyum yok', !(st.taxDebt > 0.5) && !(st.restructuringDays > 0)],
  ];
}
function ipoCheck(st) { if (st.ipo) return 'Şirketin zaten halka açık.'; const r = ipoReqs(st).find(x => !x[1]); return r ? 'Halka arz şartı: ' + r[0] + '.' : true; }
function ipoConfTarget(st) {
  const h = st.hist, n = h.length, g = n > 30 && h[n - 31].nw > 0 ? h[n - 1].nw / h[n - 31].nw - 1 : 0, cv = companyValue(st);
  const lev = cv > 0 ? loanDebt(st) / cv : 2, ph = st.crisis && st.crisis.ph;
  return Math.max(0, Math.min(100, 50 + 3 * csl(st, 'ceo') + Math.max(-20, Math.min(20, 200 * g)) + (profit30(st) > 0 ? 8 : -15) - 25 * Math.max(0, lev - 0.5) + ((st.rep == null ? 50 : st.rep) - 50) / 5 + (st.ipo && st.ipo.div > 0 ? 5 : 0) - (ph === 'panic' ? 15 : ph === 'rec' ? 6 : 0) - (st.press && st.press.open ? 12 : 0)));
}
function ipoTick(st) {
  const I = st.ipo; if (!I) return;
  I.conf += (ipoConfTarget(st) - I.conf) * 0.1;
  const tgt = 0.7 + 0.6 * I.conf / 100;
  I.sent = Math.max(0.4, I.sent + (tgt - I.sent) * 0.08 + 0.015 * hashNoise(st.seed, st.day, 9601));
  I.price = Math.max(0.01, marketValue(st) / I.total * I.sent);
  I.div = Math.max(0, I.div * 0.97 - 0.01);
  I.h.push(Math.round(I.price * 100) / 100); if (I.h.length > 120) I.h.shift();
}
// temele bağlı borsa: hisselerin uzun vadeli eğilimi büyüme döngüsü, faiz ve sektör maliyetleriyle oynar (RNG kullanmaz)
function stockFund(st, x) {
  const E = econOf(st), rd = E.rate - ECON.r0;
  let ci = 0; if (x.secs) { for (const k of x.secs) ci += costIdx(st, k) - 1; ci /= x.secs.length; }
  return (0.3 * x.beta * econCycle(st) + (x.id === 'BANK' ? 0.2 : -0.08 * x.beta) * rd - 0.1 * ci) / 30;
}

function holdRespawn(st, h, i) {
  const d = HOLD_SPARE[i % HOLD_SPARE.length], nw = Math.max(5e6, companyValue(st) * 0.3);
  const fresh = holdExtra({ id: h.id, name: d.name, icon: d.icon, nw, cap: Math.max(3e9, nw * 15), sec: d.sec, fall: 0, ceo: d.ceo, style: d.style }, d);
  for (const k in h) delete h[k];
  Object.assign(h, fresh);
  log(st, '🆕 Yeni rakip: ' + d.icon + ' ' + d.name + ' (CEO ' + d.ceo + ', ' + HOLD_STYLE[d.style].name.toLowerCase() + ') ' + SEC[d.sec].name + ' sektöründen piyasaya girdi.', 'deal');
  pushNews(st, '🆕 ' + d.name + ' rakip holding olarak sahnede');
}
// Uzun vadeli başarımlar: her biri ⭐ +2 itibar ve Global Holding kurarken +1 🔮 Kurucu Vizyonu
const ACH_REP = 2;
const ACH = [
  { id: 'first', icon: '🏪', name: 'İlk Dükkân', txt: 'İlk şubeni aç', ok: (st) => st.branches.length >= 1 },
  { id: 'lvl5', icon: '⬆️', name: 'Amiral Gemisi', txt: 'Bir şubeyi 5. seviyeye çıkar', ok: (st) => st.branches.some(b => b.lvl >= MAX_LEVEL) },
  { id: 'br20', icon: '🏙️', name: 'Zincir', txt: '20 şubeye ulaş', ok: (st) => st.branches.length >= 20 },
  { id: 'br50', icon: '🌆', name: 'Ticaret İmparatorluğu', txt: '50 şubeye ulaş', ok: (st) => st.branches.length >= 50 },
  { id: 'allsec', icon: '🧩', name: 'Konglomera', txt: 'Tüm ' + SECTORS.length + ' sektörde şuben olsun', ok: (st) => ownedSecs(st).length >= SECTORS.length },
  { id: 'lead3', icon: '🏅', name: 'Bölge Hâkimi', txt: '3 bölgede Pazar Lideri ol', ok: (st) => Object.keys(st.regions.leaders || {}).length >= 3 },
  { id: 'dom', icon: '👑', name: 'Sektör Hâkimi', txt: 'Bir sektörde %60 pazar payına ulaş', ok: (st) => SECTORS.some(s => st.sectors[s.id].entered && marketShare(st, s.id) >= 0.6) },
  { id: 'tender5', icon: '🏆', name: 'İhale Ustası', txt: '5 ihale kazan', ok: (st) => (st.stats.tenders || 0) >= 5 },
  { id: 'rescue', icon: '🩹', name: 'Kurtarıcı', txt: 'Batık bir şirketi kâra geçir', ok: (st) => (st.stats.rescues || 0) >= 1 },
  { id: 'takeover', icon: '🏰', name: 'Kurumsal Avcı', txt: 'Bir rakip holdingi devral', ok: (st) => (st.stats.takeovers || 0) >= 1 },
  { id: 'crisis', icon: '🛡️', name: 'Fırtınada Kaptan', txt: 'Büyük krizi tek kalp kaybetmeden atlat', ok: (st) => (st.crisis.survived || 0) >= 1 },
  { id: 'absorb', icon: '🦈', name: 'Köpekbalığı', txt: 'Çöken bir rakip holdingin şubelerini devral', ok: (st) => (st.stats.absorbs || 0) >= 1 },
  { id: 'pass', icon: '🏁', name: 'Rakibi Geç', txt: 'Bir rakip holdingi net değerde geç', ok: (st, nw) => st.holdings.some(h => nw > h.nw) },
  { id: 'mega', icon: '🏗️', name: 'Kurucu', txt: 'Bir mega projeyi tamamla', ok: (st) => Object.keys(st.megaProjects || {}).some(id => megaDone(st, id)) },
  { id: 'billion', icon: '💎', name: 'Milyarder', txt: '1 milyar ₺ net değere ulaş', ok: (st) => !!st.won },
  { id: 'top', icon: '🥇', name: 'Bir Numara', txt: 'Rakip holding sıralamasında 1. ol', ok: (st, nw) => st.holdings.every(h => nw > h.nw) },
  { id: 'b10', icon: '🌍', name: 'Dünya Devi', txt: '10 milyar ₺ net değere ulaş', ok: (st, nw) => nw >= 1e10 },
];
const achCount = (st) => Object.keys(st.ach || {}).length;
function achTick(st, nw) {
  for (const A of ACH) {
    if (A.id in st.ach || !A.ok(st, nw)) continue;
    st.ach[A.id] = st.day; addRep(st, ACH_REP);
    log(st, '🏅 Başarım: ' + A.icon + ' ' + A.name + ' (' + A.txt + '). ⭐ +' + ACH_REP + ', Global Holding kurarken +1 🔮', 'rank');
  }
}

