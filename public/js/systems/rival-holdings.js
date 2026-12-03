'use strict';
// systems/rival-holdings.js — v14 rakip holdingler, büyük ekonomik kriz, kişisel mülk ve holding sıralaması.

// ---- v14 (Faz 8): orta ve geç oyun ----
// Rakip holdingler: oyuncuyla aynı ekonomide büyüyen üç yapay holding. Net değerleri tavanlarına doğru yavaşlayarak büyür
// (ln nw, ln cap'e günde HOLD_K oranında yaklaşır); günlük dalgalanma hashNoise ile gelir, RNG'yi tüketmez.
// Oyuncu bir holdingin odak sektöründe %40'tan fazla pazar payı tutarsa o holding yavaşlar; krizler hepsini sarsar.
const HOLD_K = 0.0015, HOLD_RANK = 1, HOLD_MOVE = [45, 75], HOLD_WAR_DAYS = 20;
const HOLD_DEFS = [
  { id: 'h1', name: 'Kartal Holding', icon: '🦅', nw0: 2e6, cap: 3e9, sec: 'market', ceo: 'Kemal Kartal', style: 'agresif' },
  { id: 'h2', name: 'Demirtaş Grup', icon: '⚙️', nw0: 6e6, cap: 12e9, sec: 'lojistik', ceo: 'Selin Demirtaş', style: 'temkinli' },
  { id: 'h3', name: 'Atlas Global', icon: '🌐', nw0: 15e6, cap: 40e9, sec: 'tekno', ceo: 'Arda Yalın', style: 'firsatci' },
];
const defHoldings = () => HOLD_DEFS.map(d => holdExtra({ id: d.id, name: d.name, icon: d.icon, nw: d.nw0, cap: d.cap, sec: d.sec, fall: 0 }, d));
// Büyük ekonomik kriz: kulis (uyarı) → panik → durgunluk → toparlanma. Sanayici rütbesinden sonra ~300–420 günde bir.
// Panikte talep düşer, borsa çöker, banka kredi limitini daraltır ve faizi artırır; gayrimenkul ucuzlar (fırsat).
const CRISIS_RANK = 2, CRISIS_WARN = 10, CRISIS_FIRST = [150, 250], CRISIS_GAP = [300, 420], CRISIS_CRASH = 0.78, AUSTERITY = { wage: 0.85, demand: 0.96, rep: -3 };
const CRISIS_PH = {
  warn: { icon: '🗞️', name: 'Kriz kulisi', days: CRISIS_WARN, demand: 1, credit: 1, rate: 1, prop: 1, txt: 'Ekonomistler bankacılıkta sorun konuşuyor. Nakit biriktir, borcunu azalt.' },
  panic: { icon: '💥', name: 'Panik', days: 15, demand: 0.8, credit: 0.6, rate: 1.35, prop: 0.85, txt: 'Talep %20 düştü, borsa çöktü, banka limitleri %40 daralttı ve faizler arttı.' },
  rec: { icon: '🌧️', name: 'Durgunluk', days: 30, demand: 0.88, credit: 0.8, rate: 1.15, prop: 0.88, txt: 'Talep %12 düşük; kiracılar zorlanıyor. Ucuz mülk ve batık şirketler için fırsat dönemi.' },
  recov: { icon: '🌤️', name: 'Toparlanma', days: 20, demand: 1.08, credit: 1, rate: 1, prop: 1, txt: 'Talep %8 yukarıda. Krizde güçlü kalanlar pazar payını büyütüyor.' },
};
const CRISIS_NEXT = { warn: 'panic', panic: 'rec', rec: 'recov', recov: null };
const defCrisis = () => ({ ph: null, left: 0, next: 0, n: 0, hit: false, aus: false, survived: 0 });
const crisisFx = (st) => CRISIS_PH[(st.crisis && st.crisis.ph) || ''] || null;
const crisisMul = (st, k) => { const f = crisisFx(st); return f ? f[k] : 1; };
function crisisTick(st) {
  const c = st.crisis;
  if (!c.ph) {
    if (curRank(st) < CRISIS_RANK || st.restructuringDays > 0) return;
    if (!c.next) { c.next = st.day + CRISIS_FIRST[0] + Math.floor(rnd(st) * (CRISIS_FIRST[1] - CRISIS_FIRST[0])); return; }
    if (st.day < c.next || st.offlineSim) return; // çevrimdışıyken yeni kriz başlamaz, sürenler ilerler
    c.ph = 'warn'; c.left = CRISIS_WARN;
    log(st, '🗞️ Kriz kulisi: bankacılık sektöründe sorunlar konuşuluyor. ~' + CRISIS_WARN + ' gün içinde büyük bir ekonomik kriz bekleniyor. Nakit biriktir, borcu azalt!', 'bad');
    pushNews(st, '🗞️ Ekonomistler uyarıyor: büyük kriz kapıda');
    return;
  }
  if (--c.left > 0) return;
  const nx = CRISIS_NEXT[c.ph];
  if (!nx) { // kriz bitti
    if (!c.hit && !st.over) c.survived++;
    log(st, '🌈 Büyük kriz sona erdi.' + (!c.hit ? ' Tek kalp kaybetmeden atlattın!' : ''), 'good');
    pushNews(st, '🌈 Ekonomi normale döndü');
    c.ph = null; c.aus = false; c.next = st.day + CRISIS_GAP[0] + Math.floor(rnd(st) * (CRISIS_GAP[1] - CRISIS_GAP[0]));
    return;
  }
  const P = CRISIS_PH[nx];
  c.ph = nx; c.left = P.days;
  if (nx === 'panic') {
    c.n++; c.hit = false;
    if (st.mkt) for (const id in st.mkt.p) { st.mkt.p[id] *= CRISIS_CRASH; st.mkt.h[id].push(Math.round(st.mkt.p[id] * 100) / 100); }
    for (const h of st.holdings) h.nw *= 0.92;
  }
  st.mods.push({ name: P.icon + ' Büyük kriz: ' + P.name, demand: P.demand, days: P.days + 1, crisis: nx });
  log(st, P.icon + ' Büyük kriz · ' + P.name + ' (' + P.days + ' gün): ' + P.txt, nx === 'recov' ? 'good' : 'bad');
  pushNews(st, P.icon + ' ' + (nx === 'panic' ? 'Borsa çöktü, bankalar kredi musluğunu kıstı' : nx === 'rec' ? 'Ekonomi durgunluğa girdi' : 'Ekonomide toparlanma sinyalleri'), 'ekonomi', nx === 'recov' ? 'good' : 'bad');
}
// v15: kişisel mülkler: değer artışı (krizde düşüş), kira kişisel servete, konut kredisi taksiti kişisel servetten
function homeTick(st) {
  const ph = st.crisis && st.crisis.ph;
  for (const h of st.homes) {
    const H = HOMEM[h.id];
    h.v *= Math.exp(H.app + (ph === 'panic' ? -0.004 : ph === 'rec' ? -0.001 : 0));
    st.personalWealth += h.v * H.yield;
    const d = h.debt; if (!d) continue;
    const pay = Math.min(d.daily, d.left);
    if (st.personalWealth >= pay) { st.personalWealth -= pay; d.left -= pay; d.missed = 0; if (d.left < 1) { h.debt = null; log(st, '🏦 ' + H.name + ' konut kredisi bitti, mülk tamamen senin.', 'good'); } }
    else if (++d.missed >= MORT_MISS) {
      const get = h.v * HOME_FORECLOSE - d.left;
      st.personalWealth += get; st.homes = st.homes.filter(x => x !== h); addRep(st, -3);
      log(st, '🏦 ' + MORT_MISS + ' gün ödenmeyen konut kredisi: banka ' + H.name + '\'ni %' + HOME_FORECLOSE * 100 + ' değerle sattı (kişisel servete ' + money(get) + ', ⭐ −3). Şirket etkilenmedi.', 'bad');
    } else if (d.missed === 1) log(st, '🏦 ' + H.name + ' taksiti kişisel servetten ödenemedi. ' + MORT_MISS + ' gün içinde ödenmezse banka mülkü satar.', 'bad');
  }
}
function holdTick(st) {
  const ph = st.crisis && st.crisis.ph;
  st.holdings.forEach((h, i) => {
    if (h.gone) { if (h.back && st.day >= h.back) holdRespawn(st, h, i); return; }
    let g = HOLD_K * (Math.log(h.cap) - Math.log(h.nw)) + 0.004 * hashNoise(st.seed, st.day, 9001 + i);
    if (st.sectors[h.sec] && st.sectors[h.sec].entered) g -= 0.003 * Math.max(0, marketShare(st, h.sec) - 0.4);
    if (ph === 'panic') g -= 0.006; else if (ph === 'rec') g -= 0.0015; else if (ph === 'recov') g += 0.002;
    // v21: kaldıraç iyi günde büyümeyi hızlandırır, krizde zararı büyütür; ortaklık iki tarafa da yarar
    g += ph === 'panic' || ph === 'rec' ? -0.004 * h.lev : 0.0006 * (h.lev - 0.4);
    if (h.pact) g += 0.0003;
    const nw0 = h.nw;
    h.nw = Math.max(1e6, h.nw * Math.exp(g));
    h.p += ((h.nw - nw0) / (1 - holdStyle(h).pay) - h.p) / 30; // 30 günlük ortalama kâr (dağıtılan temettü dahil)
    h.debt += (h.lev * h.nw - h.debt) * 0.05;
    if (st.day % 7 === 0) { h.hh.push(Math.round(h.nw)); if (h.hh.length > 104) h.hh.shift(); }
  });
  if (curRank(st) < HOLD_RANK || st.restructuringDays > 0) return;
  // krizde zayıf düşen rakip holding konkordato ilan edebilir: şubeleri batık şirket olarak satışa çıkar
  if ((ph === 'panic' || ph === 'rec') && curRank(st) >= MA_RANK) {
    const cv = companyValue(st);
    for (const h of st.holdings) if (!h.gone && h.fall < st.crisis.n && h.nw < cv * 0.8 && rnd(st) < 0.04) { holdCollapse(st, h); break; }
  }
  if (!ph && curRank(st) >= MA_RANK && st.day % 30 === 15) holdDistress(st); // v23: kriz dışında da borçlu rakip batabilir
  holdAI(st); // v21: CEO kararları (deterministik, oyun RNG'sini tüketmez)
  if (!st.holdNext) st.holdNext = st.day + 30;
  if (st.day < st.holdNext) return;
  st.holdNext = st.day + HOLD_MOVE[0] + Math.floor(rnd(st) * (HOLD_MOVE[1] - HOLD_MOVE[0]));
  if (!st.holdings.length) return;
  const h = st.holdings[Math.floor(rnd(st) * st.holdings.length)];
  if (h.gone) return;
  if (h.pact) { h.nw *= 1.02; pushNews(st, h.icon + ' ' + h.name + ' ortağın olarak ' + SEC[h.sec].name + ' alanında yatırım yaptı'); return; } // ortak sana fiyat savaşı açmaz
  if (st.sectors[h.sec] && st.sectors[h.sec].entered) {
    // fiyat savaşı: odak sektöründe 20 gün talep düşer; oyuncu o sektörde pazara hâkimse (%50+) etkisi yarıya iner
    const dom = marketShare(st, h.sec) >= 0.5, dm = dom ? 0.95 : 0.9;
    st.mods.push({ name: h.icon + ' ' + h.name + ' fiyat savaşı', secs: [h.sec], demand: dm, days: HOLD_WAR_DAYS, hold: h.id });
    log(st, '⚔️ ' + h.name + ' ' + SEC[h.sec].name + ' sektöründe fiyat savaşı başlattı: ' + HOLD_WAR_DAYS + ' gün talep −%' + Math.round((1 - dm) * 100) + (dom ? ' (pazar hâkimiyetin etkiyi yarıya indirdi).' : '. %50 pazar payı etkiyi yarıya indirir.'), 'bad');
    pushNews(st, '⚔️ ' + h.name + ' ' + SEC[h.sec].name + ' fiyatlarını kırdı');
  } else {
    h.nw *= 1.04;
    pushNews(st, h.icon + ' ' + h.name + ' ' + SEC[h.sec].name + ' alanında büyük yatırım açıkladı');
  }
}
function holdCollapse(st, h) {
  h.fall = st.crisis.n; h.nw *= 0.45;
  const rank = curRank(st), sec = SECTOR_RANK[h.sec] <= rank ? h.sec : 'market', S = SEC[sec];
  const n = 4 + Math.floor(rnd(st) * 2), lvl = 3;
  const fair = branchValue(sec, lvl) * n;
  st.turnaroundDeals.push({ id: st.loanSeq++, sec, n, lvl, fair, name: h.name + ' ' + S.name + ' (konkordato)', hold: h.id,
    price: Math.round(fair * (0.25 + rnd(st) * 0.1) / 1000) * 1000, debt: Math.round(fair * (0.15 + rnd(st) * 0.15) / 1000) * 1000, until: st.day + 25 });
  log(st, '🦈 Rakip ' + h.name + ' krizde konkordato ilan etti! ' + n + ' ' + S.name + ' şubesi ucuza satışta. Finans › Banka\'ya bak.', 'deal');
  pushNews(st, '🦈 ' + h.name + ' konkordato ilan etti');
}
// Sıralama: oyuncu net değeriyle rakip holdinglerin yanında
function holdBoard(st, nw) {
  const me = { me: true, name: 'Senin holdingin', icon: '⭐', nw: nw == null ? netWorth(st) : nw };
  return st.holdings.filter(h => !h.gone).map(h => ({ id: h.id, name: h.name, icon: h.icon, nw: h.nw, sec: h.sec })).concat([me]).sort((a, b) => b.nw - a.nw);
}
const holdPlace = (st, nw) => holdBoard(st, nw).findIndex(x => x.me) + 1;

