'use strict';
// systems/valuation-ma.js — v21 piyasa değerlemesi, rakip CEO yapay zekâsı, hisse alımı ve devralma.

// ============================ v21: DEĞERLEME, RAKİP CEO'LAR VE BİRLEŞME-SATIN ALMA ============================
// Piyasa değerlemesi kârı görür: kâr eden şube defter değerine VAL_DAYS günlük kârı (marka/itibar çarpanıyla) ekler,
// zarar eden şube 30 günlük zararı kadar değer kaybeder (en fazla defter değerinin yarısı). Rütbe ve kredi limiti defter
// değerine (companyValue) bakmaya devam eder; değerleme satın alma fiyatlarında ve Panel'de kullanılır.
const VAL_DAYS = 60, RIVAL_VAL_DAYS = 20;
const brandMul = (st) => 0.85 + 0.3 * (st.rep == null ? 50 : st.rep) / 100;
function branchMV(st, b) {
  const book = b.invested * 0.7, p = b.avgProfit || 0;
  return p > 0 ? book + p * VAL_DAYS * brandMul(st) : book * Math.max(0.5, 1 + p * 30 / Math.max(1, book));
}
function marketValue(st) { let g = 0; for (const b of st.branches) g += branchMV(st, b) - b.invested * 0.7; return companyValue(st) + g; }
// satılık rakip işletmenin tahmini günlük kârı: aynı sektör ve seviyede yönetilen bir şubenin en iyi planı (kira ve stok payı düşülür)
function rivalEstProfit(st, sec, lvl, pop) {
  const b = { id: 0, sec, reg: st.regions.expand || 'mahalle', lvl, pop, cashiers: 1, price: basePrice(st, sec), capMul: 1, born: null, autoPrice: true, autoStaff: true };
  return Math.max(0, managerPlan(st, b).v * 0.75);
}
// Rakip holdinglerin CEO'ları ve stratejileri. Kararlar hashNoise ile verilir (RNG akışı değişmez, kayıt-yükle sonrası aynı).
const HOLD_STYLE = {
  agresif: { icon: '🔥', name: 'Agresif', lev: 0.9, pe: 1.2, pay: 0.2, take: 0.5, txt: 'Borçla hızlı büyür. Odak sektöründe güçlenirsen fiyat savaşıyla karşılık verir, %25 üstü hisse toplayana zehir hapı uygular.' },
  temkinli: { icon: '🛡️', name: 'Temkinli', lev: 0.25, pe: 1.0, pay: 0.5, take: 0.3, txt: 'Az borçlu, kârının yarısını temettü dağıtır. Krizde borcunu kapatır, ortaklığa açıktır.' },
  firsatci: { icon: '🦊', name: 'Fırsatçı', lev: 0.55, pe: 1.1, pay: 0.3, take: 0.35, txt: 'İlanda bekleyen satılık işletmeleri senden önce kapar (ilanın son 12 günü), yeni sektörlere hızlı girer.' },
};
const HOLD_SPARE = [
  { name: 'Aslan Grup', icon: '🦁', sec: 'restoran', ceo: 'Murat Aslan', style: 'agresif' },
  { name: 'Deniz Holding', icon: '🌊', sec: 'turizm', ceo: 'Ayşe Deniz', style: 'temkinli' },
  { name: 'Kurt Sermaye', icon: '🐺', sec: 'insaat', ceo: 'Can Kurt', style: 'firsatci' },
];
const HOLD_STEP = 0.1, HOLD_STAKE_MAX = 0.49, HOLD_PACT_MIN = 0.2, HOLD_TAKE_MIN = 0.3, HOLD_TAKE_RANK = 3, HOLD_RESPAWN = 120, HOLD_TAKE_BR = 24;
const holdStyle = (h) => HOLD_STYLE[h.style] || HOLD_STYLE.temkinli;
function holdExtra(h, d) { // v21 alanları; eski kayıtta tanımdan (CEO, strateji) ve varsayılandan tamamlanır
  d = d || {};
  const style = HOLD_STYLE[h.style] ? h.style : HOLD_STYLE[d.style] ? d.style : 'temkinli', S = HOLD_STYLE[style];
  const x = Object.assign({ ceo: d.ceo || 'Yönetim Kurulu', lev: S.lev, debt: S.lev * h.nw, secs: [h.sec], stake: 0, cost: 0, pact: false, gone: false, back: 0, aiNext: 0, p: 0, hh: [] }, h, { style });
  for (const k of ['lev', 'debt', 'stake', 'cost', 'p', 'aiNext', 'back']) if (typeof x[k] !== 'number' || !isFinite(x[k])) x[k] = k === 'lev' ? S.lev : k === 'debt' ? S.lev * x.nw : 0;
  x.stake = Math.max(0, Math.min(HOLD_STAKE_MAX + 1e-9, x.stake));
  x.secs = (Array.isArray(x.secs) ? x.secs : []).filter(k => SEC[k]); if (!x.secs.includes(x.sec)) x.secs.unshift(x.sec);
  if (!Array.isArray(x.hh)) x.hh = [];
  return x;
}
const holdVal = (h) => Math.max(h.nw * 0.6, h.nw + Math.max(0, h.p) * VAL_DAYS * holdStyle(h).pe); // %100 hissenin piyasa değeri
const holdBranches = (h) => Math.max(3, Math.round((h.nw + h.debt) / (h.secs.reduce((a, k) => a + SEC[k].C, 0) / h.secs.length * 3)));
// hisse primi: pay büyüdükçe artar; agresif CEO %25'ten sonra zehir hapı uygular; ortak indirim yapar
const holdPrem = (h) => 0.1 + 0.5 * h.stake + (h.style === 'agresif' && h.stake >= 0.25 ? 0.25 : 0) - (h.pact ? 0.05 : 0);
const stakePrice = (h, f) => f * holdVal(h) * (1 + holdPrem(h));
const takePrice = (h) => (1 - h.stake) * holdVal(h) * (1 + holdStyle(h).take - (h.pact ? 0.1 : 0));
const stakesValue = (st) => { let v = 0; for (const h of st.holdings || []) if (!h.gone) v += h.stake * holdVal(h); return v; };
const stakeDiv = (st) => { let v = 0; for (const h of st.holdings || []) if (!h.gone && h.stake > 0) v += h.stake * Math.max(0, h.p) * holdStyle(h).pay; return v; };
// bir holdingin odak dışı girdiği sektörde rekabet talebi %3 düşürür; ortak holding o sektörlerde dağıtım ağıyla %6 artırır
function holdSecMul(st, sec) {
  let m = 1;
  for (const h of st.holdings || []) if (!h.gone && h.secs.includes(sec)) { if (h.pact) m *= 1.06; else if (h.secs[0] !== sec) m *= 0.97; }
  return m;
}
function holdAI(st) {
  st.holdings.forEach((h, i) => {
    if (h.gone) return;
    if (!h.aiNext) h.aiNext = st.day + 20 + 7 * i;
    if (st.day < h.aiNext) return;
    const S = holdStyle(h), n1 = hashNoise(st.seed, st.day, 9101 + i), n2 = hashNoise(st.seed, st.day, 9201 + i), ph = st.crisis && st.crisis.ph;
    h.aiNext = st.day + 25 + Math.floor(15 * Math.abs(n1));
    const tag = h.icon + ' ' + h.name + ' (CEO ' + h.ceo + ')';
    // krizde: temkinli borcunu kapatır, fırsatçı ucuz varlık toplar
    if (ph === 'panic' || ph === 'rec') {
      if (h.style === 'temkinli' && h.lev > 0.1) { h.lev = 0.1; log(st, '🛡️ ' + tag + ' krizde borcunu kapatıp nakitte bekliyor.', ''); pushNews(st, h.icon + ' ' + h.name + ' borçlarını kapattı'); return; }
      if (h.style === 'firsatci') { h.nw *= 1.03; pushNews(st, h.icon + ' ' + h.name + ' krizde ucuz varlık topluyor'); return; }
    }
    // oyuncuya tepki: odak sektöründe güçlü payın varsa agresif CEO fiyat savaşı açar (ortağa açmaz)
    if (h.style === 'agresif' && !h.pact && st.day >= (h.warNext || 0) && st.sectors[h.sec].entered && marketShare(st, h.sec) > 0.35 && !st.mods.some(m => m.hold === h.id)) {
      h.warNext = st.day + 75;
      st.mods.push({ name: h.icon + ' ' + h.name + ' fiyat savaşı', secs: [h.sec], demand: 0.92, days: HOLD_WAR_DAYS, hold: h.id });
      log(st, '⚔️ ' + tag + ' ' + SEC[h.sec].name + ' sektöründeki büyümene fiyat kırarak karşılık verdi: ' + HOLD_WAR_DAYS + ' gün talep −%8. Ortaklık bu savaşları durdurur.', 'bad');
      pushNews(st, '⚔️ ' + h.name + ': "' + SEC[h.sec].name + ' pazarını kimseye bırakmayız"');
      return;
    }
    // satılık rakip işletmeyi senden önce kapar
    const stale = st.rivals.filter(r => r.until - st.day <= 12); // ilanın ilk 13 günü sana öncelik
    if (h.style !== 'temkinli' && stale.length && n2 > (h.style === 'firsatci' ? -0.3 : 0.4)) {
      const r = stale[Math.min(stale.length - 1, Math.floor((n1 + 1) / 2 * stale.length))];
      st.rivals = st.rivals.filter(x => x !== r);
      if (!h.secs.includes(r.sec) && h.secs.length < 5) h.secs.push(r.sec);
      log(st, '🦈 ' + tag + ' satılık ' + r.name + ' işletmesini (' + r.n + ' şube) senden önce satın aldı.', 'bad');
      pushNews(st, '🦈 ' + h.name + ', ' + r.name + ' işletmesini satın aldı');
      return;
    }
    // yeni sektöre gir: agresif senin en büyük sektörüne, diğerleri kendine yakın bir sektöre
    if (h.secs.length < 4 && n1 > 0.2) {
      const mine = SECTORS.filter(x => st.sectors[x.id].entered && !h.secs.includes(x.id)).sort((a, b) => sectorRev(st, b.id) - sectorRev(st, a.id));
      const pool = SECTORS.filter(x => !h.secs.includes(x.id));
      const pick = h.style === 'agresif' && mine.length ? mine[0] : pool[Math.floor((n2 + 1) / 2 * pool.length) % pool.length];
      if (pick) {
        h.secs.push(pick.id);
        const you = st.sectors[pick.id].entered;
        log(st, '🏢 ' + tag + ' ' + pick.icon + ' ' + pick.name + ' sektörüne girdi.' + (you ? ' Bu sektörde talebin %3 azalacak.' : ''), you ? 'bad' : '');
        pushNews(st, h.icon + ' ' + h.name + ' ' + pick.name + ' sektörüne girdi');
        return;
      }
    }
    // finansman: stratejisine göre kaldıraç değiştirir
    const lev = Math.max(0.05, Math.min(1.3, S.lev + 0.25 * n2));
    if (lev > h.lev + 0.1) pushNews(st, h.icon + ' ' + h.name + ' büyüme için yeni kredi kullandı');
    h.lev = lev;
  });
}
const sectorRev = (st, sec) => { let v = 0; for (const b of st.branches) if (b.sec === sec) v += b.last.rev || 0; return v; };
// devralma (nakitle) ya da birleşme (hisseyle): kalan hisseler primle alınır, varlık ve borç bünyeye geçer
function holdAbsorb(st, id, mode) {
  if (curRank(st) < HOLD_TAKE_RANK) return 'Holding devralma ' + RANKS[HOLD_TAKE_RANK][1] + ' rütbesinde açılır.';
  const h = st.holdings.find(x => x.id === id && !x.gone); if (!h) return 'Bu holding artık yok.';
  if (h.stake < HOLD_TAKE_MIN - 1e-9) return (mode === 'shares' ? 'Birleşme' : 'Devralma') + ' teklifi için önce en az %' + HOLD_TAKE_MIN * 100 + ' hisse topla.';
  const price = takePrice(h), I = st.ipo;
  let q = 0;
  if (mode === 'shares') {
    if (!I) return 'Hisseyle birleşme için önce şirketini halka arz et.';
    q = price / I.price;
    if (1 - (I.pub + q) / (I.total + q) < IPO_CONTROL) return 'Bu birleşme payını %' + IPO_CONTROL * 100 + '\'in altına indirir; önce hisse geri al ya da nakitle devral.';
  } else if (st.cash < price) return 'Kalan hisseler için ' + money(price) + ' nakit gerekir.';
  const debt = h.debt; if (debt > creditRoom(st) + 1) return 'Banka ' + money(debt) + ' borcun devrine onay vermiyor: kalan kredi kapasiten ' + money(creditRoom(st)) + '.';
  // varlıklar: %20 nakit, %80 işletme (şubeler). Sığmayan şubeler %80 değerle satılıp nakde döner.
  const assets = h.nw + debt, op = assets * 0.8, n = Math.min(HOLD_TAKE_BR, holdBranches(h)), per = op / n / 0.7;
  if (mode === 'shares') { I.pub += q; I.total += q; } else st.cash -= price;
  let cashIn = assets * 0.2, placed = 0;
  for (let k = 0; k < n; k++) {
    const sec = h.secs[k % h.secs.length], reg = REGIONS.find(R => regionOpen(st, R.id) === true && secRegCount(st, sec, R.id) < MAX_BRANCHES);
    if (!reg || SECTOR_RANK[sec] > curRank(st)) { cashIn += per * 0.7 * 0.8; continue; }
    st.sectors[sec].entered = true;
    const b = newBranch(st, sec, 0, reg.id); b.invested = per; b.born = null; b.lvl = 4; b.cashiers = maxCashiers(b); b.stock = SEC[sec].D * lvlMul(4) * 3;
    b.autoStock = b.autoPrice = b.autoStaff = true; placed++;
  }
  st.cash += cashIn;
  if (debt > 0) { const days = 180, left = debt * 1.08; st.loans.push({ id: st.loanSeq++, amount: debt, left, daily: left / days, days, missed: 0, day: st.day, inherited: true, p: debt, r: 0.08 }); }
  st.mods = st.mods.filter(m => m.hold !== h.id);
  const paid = mode === 'shares' ? money(price) + ' değerinde yeni hisse verdin (payın %' + Math.round(ownShare(st) * 100) + ')' : money(price) + ' ödedin';
  log(st, (mode === 'shares' ? '🔀 ' + h.icon + ' ' + h.name + ' ile birleşildi! ' : '🏰 ' + h.icon + ' ' + h.name + ' devralındı! ') + paid + ', ' + placed + ' şube, ' + money(cashIn) + ' nakit ve ' + money(debt) + ' borç bünyeye geçti. ' + h.ceo + ' görevden ayrıldı.', 'lux');
  pushNews(st, (mode === 'shares' ? '🔀 ' + h.name + ' senin holdinginle birleşti' : '🏰 ' + h.name + ' el değiştirdi: yeni sahibi senin holdingin'));
  Object.assign(h, { gone: true, back: st.day + HOLD_RESPAWN, stake: 0, cost: 0, pact: false });
  addRep(st, 5); st.stats.takeovers = (st.stats.takeovers || 0) + 1; st.stats.deals++;
  refreshSynergy(st);
  return true;
}

