'use strict';
// engine/state.js — Yeni oyun durumu (createState) ve kayıt göçü (migrate).

// ============================ MANTIK ============================
function createState(seed, meta) {
  const perks = Object.assign({}, (meta && meta.perks) || {});
  const maxHearts = START_HEARTS + (perks.heart || 0);
  const st = {
    v: SAVE_VERSION, seed, r: seed | 0, day: 0, cash: START_CASH + 150e3 * (perks.capital || 0), hearts: maxHearts, maxHearts, debtDays: 0, cov: 0,
    over: false, won: false, wonAck: false, wonDay: 0, peak: START_CASH, nextId: 1,
    wageMul: 1, priceMul: 1, econ: defEcon(), taxDebt: 0, taxDebtDays: 0, taxIncAcc: 0, incomeTaxPaid: 0,
    sectors: {}, branches: [], mods: [], log: [], hist: [], hist2: [],
    nextEvent: 25,
    settings: { autoStock: false, autoPrice: false, autoStaff: false, pauseOnCard: true, autoDecide: false, lowStockPause: false },
    tut: { got: {}, f: {}, off: false, done: false }, // v13: Başlangıç Rehberi
    // v2 alanları
    rep: 50, rankIdx: 0, synergy: [], pending: null, lastCard: '', nextCard: 14,
    loans: [], loanSeq: 1, taxAcc: 0, taxPaid: 0, rivals: [], nextRival: 0, calm: 0, xtra: { sum: 0, by: {} },
    perks, gen: ((meta && meta.prestiges) || 0) + 1, stats: { cards: 0, deals: 0, loans: 0, tenders: 0, rescues: 0, absorbs: 0 },
    holdings: defHoldings(), holdNext: 0, crisis: defCrisis(), ach: {}, // v14: rakip holdingler, büyük kriz, başarımlar
    execs: {}, ipo: null, // v22: yönetici kişileri, halka arz
    homes: [], // v15: kişisel gayrimenkul
    // v3 alanları: borsa, gayrimenkul, koleksiyon, haber bandı, çevrimdışı kazanç
    mkt: null, port: {}, props: [], lux: [], news: [], upcoming: null, lastSeen: 0,
    // v4 alanları: kişisel servet, yönetim kurulu, C-Level, otomasyon politikaları, mega projeler, kayyum
    personalWealth: 0, board: defBoard(), cSuite: { cfo: 0, cmo: 0, coo: 0 }, autoPolicies: defPolicies(),
    megaProjects: {}, restructuringDays: 0, restrOk: 0, restrDay: 0, nextAudit: 0,
    // v5 alanları: bölgeler, Pazar Lideri rozetleri, ihaleler, sekme kilitleri
    regions: { expand: 'mahalle', leaders: {} }, activeTenders: [], contracts: [], nextTender: TENDER_PERIOD, tenderSeq: 1,
    turnaroundDeals: [], turnarounds: [], nextTurn: 0, nego: null, negoBlock: {}, negoMem: {}, negoWalks: [],
    unlockedTabs: { finance: false, holding: false },
    goals: { offers: [], active: null, next: GOAL_PERIOD, seq: 1, done: 0, failed: 0 }, priceWar: { until: 0, next: 40 }, supplyDay: {},
    feed: [], press: defPress(), // v23: Haber Merkezi akışı, Kriz Masası
    alertMute: {}, // v24: susturulan uyarılar (anahtar → bitiş günü)
  };
  st.settings.offline = true;
  if (st.gen > 1) st.unlockedTabs = { finance: true, holding: true }; // Global Holding kuran oyuncu her şeyi zaten bilir
  for (const s of SECTORS) st.sectors[s.id] = { entered: false, director: false, campaign: 0, spec: null, lv: {} };
  initMarket(st);
  return st;
}

function defBoard() { return { salary: 0, tier: 0, salaryPaid: 0, divPaid: 0, divRecent: 0 }; }
function defPolicies() { return { crisis: 'manual', orders: {} }; }

// Eski (v1/v2/v3) kayıtları güvenle güncel sürüme taşır: eksik alanlar varsayılanla doldurulur, mevcut ilerleme korunur.
function migrate(s) {
  // QA: bozuk kayıtta metin/NaN olan çekirdek sayılar tüm hesaplara NaN yaymasın
  for (const [k, d] of [['cash', 0], ['day', 0], ['hearts', 3], ['peak', 0], ['rep', 50], ['personalWealth', 0], ['cov', 0]]) if (k in s && (typeof s[k] !== 'number' || !isFinite(s[k]))) s[k] = d;
  if (s.day < 0) s.day = 0;
  if (!s.sectors || typeof s.sectors !== 'object') s.sectors = {};
  for (const sec of SECTORS) { s.sectors[sec.id] = Object.assign({ entered: false, director: false, campaign: 0, spec: null, mgr: 1, mode: null, tpl: null, lv: {}, strat: null }, s.sectors[sec.id]); { const sc = s.sectors[sec.id]; if (!sc.lv || typeof sc.lv !== 'object') sc.lv = {}; for (const k in sc.lv) { const L = (SEC_LEVERS[sec.id] || []).find(x => x.id === k); if (!L || !L.opts[sc.lv[k]]) delete sc.lv[k]; } } { const t = s.sectors[sec.id].tpl; s.sectors[sec.id].tpl = Array.isArray(t) && t.length === 3 ? t.map(Boolean) : null; } if (!MGR_TIERS[s.sectors[sec.id].mgr]) s.sectors[sec.id].mgr = 1; if (!MODE[s.sectors[sec.id].mode]) s.sectors[sec.id].mode = null; if (!STRAT[s.sectors[sec.id].strat]) s.sectors[sec.id].strat = null; if (!SPECS[s.sectors[sec.id].spec]) s.sectors[sec.id].spec = null; }
  // bozuk ya da eksik şube kayıtları: geçersiz sektör atılır, eksik alanlar güvenli varsayılanla dolar
  s.branches = (Array.isArray(s.branches) ? s.branches : []).filter(b => b && SEC[b.sec]).map(b => {
    const S = SEC[b.sec], x = Object.assign({ lvl: 1, pop: 1, cashiers: 1, price: S.P, stock: 0, invested: S.C, autoStock: false, autoPrice: false, autoStaff: false, avgSales: S.D * 0.5 }, b);
    for (const k of ['lvl', 'pop', 'cashiers', 'price', 'stock', 'invested', 'avgSales']) if (typeof x[k] !== 'number' || !isFinite(x[k])) x[k] = k === 'price' ? S.P : k === 'invested' ? S.C : k === 'avgSales' ? S.D * 0.5 : k === 'stock' ? 0 : 1;
    x.lvl = Math.max(1, Math.min(MAX_LEVEL, Math.round(x.lvl)));
    x.last = Object.assign({ demand: 0, sold: 0, rev: 0, profit: 0, stockout: false, restocked: 0 }, x.last);
    if (typeof x.avgProfit !== 'number' || !isFinite(x.avgProfit)) x.avgProfit = x.last.profit || 0;
    const sp = SPECS[s.sectors[x.sec] && s.sectors[x.sec].spec]; x.capMul = sp ? sp.cap : 1;
    return x;
  });
  if (typeof s.nextId !== 'number') s.nextId = s.branches.reduce((m, b) => Math.max(m, (b.id | 0) + 1), 1);
  s.settings = Object.assign({ autoStock: false, autoPrice: false, autoStaff: false, pauseOnCard: true, autoDecide: false, offline: true, lowStockPause: false }, s.settings || {});
  const def = {
    port: {}, props: [], lux: [], news: [], upcoming: null, lastSeen: 0,
    rep: 50, synergy: [], pending: null, lastCard: '', nextCard: (s.day || 0) + 10,
    loans: [], loanSeq: 1, taxAcc: 0, taxPaid: 0, rivals: [], nextRival: 0, calm: 0, perks: {}, gen: 1,
    stats: { cards: 0, deals: 0, loans: 0, tenders: 0 }, wonDay: s.won ? s.day : 0, mods: [], log: [], hist: [],
    // v4: eski tek kasa doğrudan Şirket Kasası olur; kişisel servet sıfırdan başlar
    personalWealth: 0, board: defBoard(), cSuite: { cfo: 0, cmo: 0, coo: 0 },
    autoPolicies: { crisis: s.settings.autoDecide ? 'safe' : 'manual', orders: {} },
    megaProjects: {}, restructuringDays: 0, restrOk: 0, restrDay: 0, nextAudit: 0,
    // v5: mevcut şubeler Mahalle'de sayılır; eski kayıtlarda sekmeler açık gelir
    regions: { expand: 'mahalle', leaders: {} }, activeTenders: [], contracts: [], nextTender: (s.day || 0) + TENDER_PERIOD, tenderSeq: 1,
    turnaroundDeals: [], turnarounds: [], nextTurn: 0, nego: null, negoBlock: {}, negoMem: {}, negoWalks: [], unlockedTabs: null,
    // v6: kurul hedefleri, fiyat savaşı, tedarik dalgası
    goals: { offers: [], active: null, next: (s.day || 0) + GOAL_PERIOD, seq: 1, done: 0, failed: 0 }, priceWar: { until: 0, next: (s.day || 0) + 40 }, supplyDay: {},
    holdings: defHoldings(), holdNext: 0, crisis: defCrisis(), ach: {}, homes: [],
  };
  for (const k in def) if (s[k] === undefined || s[k] === null && k !== 'pending') s[k] = def[k];
  if (typeof s.maxHearts !== 'number') s.maxHearts = START_HEARTS;
  if (typeof s.rankIdx !== 'number') s.rankIdx = rankIdxOf(Math.max(s.peak || 0, netWorth(s)));
  if (s.pending && !CARD[s.pending.id]) s.pending = null;
  if (!s.mkt || !s.mkt.p) initMarket(s);
  for (const x of STOCKS) if (!(x.id in s.mkt.p)) { s.mkt.p[x.id] = s.mkt.f[x.id] = x.p * (s.priceMul || 1); s.mkt.h[x.id] = [s.mkt.p[x.id]]; }
  if (typeof s.personalWealth !== 'number' || !isFinite(s.personalWealth)) s.personalWealth = 0;
  s.board = Object.assign(defBoard(), s.board);
  for (const c of CSUITE) if (c.id in s.cSuite || c.id === 'cfo' || c.id === 'cmo' || c.id === 'coo') s.cSuite[c.id] = Math.max(0, Math.min(CS_MAX, s.cSuite[c.id] | 0)); // v22 koltukları yalnızca doluysa yazılır
  s.autoPolicies = Object.assign(defPolicies(), s.autoPolicies);
  if (!POLICIES.some(x => x.id === s.autoPolicies.crisis)) s.autoPolicies.crisis = 'manual';
  for (const id in s.megaProjects) if (!MEGAM[id]) delete s.megaProjects[id];
  if (s.over) s.restructuringDays = 0;
  s.regions = Object.assign({ expand: 'mahalle', leaders: {} }, s.regions);
  for (const b of s.branches) if (!REG[b.reg]) b.reg = 'mahalle';
  s.turnarounds = s.turnarounds.filter(t => SEC[t.sec]); s.turnaroundDeals = s.turnaroundDeals.filter(t => SEC[t.sec]);
  if (s.nego && !(s.nego.kind === 'prop' ? PROP[s.nego.ref] : s.rivals.some(r => r.id === s.nego.ref))) s.nego = null;
  if (!REG[s.regions.expand]) s.regions.expand = 'mahalle';
  for (const id in s.regions.leaders) if (!REG[id]) delete s.regions.leaders[id];
  s.activeTenders = s.activeTenders.filter(t => SEC[t.sec] && typeof t.bid !== 'string'); s.contracts = s.contracts.filter(c => SEC[c.sec]);
  for (const t of s.activeTenders) if (!(t.rivals >= 1)) t.rivals = 2; // v12
  for (const t of s.turnarounds) if (t.loanId === undefined) t.loanId = null;
  // v17: krediler anapara ve faiz oranını ayrı tutar; tek seferlik kalemler biriktiricisi
  for (const l of s.loans) { if (l.r == null) l.r = loanRateOf(l); if (l.p == null) l.p = l.left / (1 + l.r); }
  if (!s.xtra || typeof s.xtra.sum !== 'number') s.xtra = { sum: 0, by: {} };
  if (!s.unlockedTabs) { // eski kayıt: ulaşılmış eşiklerin sekmeleri doğrudan açık gelir (1 Mn ₺ üstü her şey açık)
    const ever = Math.max(s.peak || 0, netWorth(s));
    const hold = ever >= UNLOCK_HOLD_NW || ownedSecs(s).length >= 2;
    s.unlockedTabs = { finance: hold || ever >= UNLOCK_FIN_NW, holding: hold };
  }
  s.goals = Object.assign({ offers: [], active: null, next: (s.day || 0) + GOAL_PERIOD, seq: 1, done: 0, failed: 0 }, s.goals);
  s.goals.offers = (s.goals.offers || []).filter(g => GOALK[g.k]); if (s.goals.active && !GOALK[s.goals.active.k]) s.goals.active = null;
  s.priceWar = Object.assign({ until: 0, next: (s.day || 0) + 40 }, s.priceWar);
  // v14: eksik ya da bozuk rakip holding kaydı yeniden kurulur; kriz ve başarım alanları tamamlanır
  if (!Array.isArray(s.holdings) || s.holdings.length !== HOLD_DEFS.length || s.holdings.some(h => !h || !(h.nw > 0) || !SEC[h.sec])) s.holdings = defHoldings();
  s.holdings = s.holdings.map((h, i) => holdExtra(h, HOLD_DEFS[i])); // v21: CEO, strateji, borç, hisse payı
  // v22: yönetici kişileri ve halka arz kaydı
  if (!s.execs || typeof s.execs !== 'object') s.execs = {};
  for (const k in s.execs) { const e = s.execs[k]; if (!CSU[k] || !e || typeof e !== 'object') { delete s.execs[k]; continue; } for (const f of ['loy', 'perf', 'since']) if (typeof e[f] !== 'number' || !isFinite(e[f])) e[f] = f === 'loy' ? 70 : f === 'perf' ? 50 : (s.day || 0); if (typeof e.name !== 'string') e.name = 'Yönetici'; }
  if (s.ipo && !(s.ipo.total > 0 && s.ipo.pub >= 0 && s.ipo.pub < s.ipo.total && s.ipo.price > 0)) s.ipo = null;
  if (s.ipo) { s.ipo = Object.assign({ day: 0, sent: IPO_DISC, conf: 50, h: [], raised: 0, div: 0 }, s.ipo); for (const f of ['sent', 'conf', 'div']) if (typeof s.ipo[f] !== 'number' || !isFinite(s.ipo[f])) s.ipo[f] = f === 'sent' ? IPO_DISC : f === 'conf' ? 50 : 0; if (!Array.isArray(s.ipo.h)) s.ipo.h = []; }
  else s.ipo = null;
  s.crisis = Object.assign(defCrisis(), s.crisis); if (s.crisis.ph && !CRISIS_PH[s.crisis.ph]) { s.crisis.ph = null; s.crisis.left = 0; }
  s.homes = (Array.isArray(s.homes) ? s.homes : []).filter(h => h && HOMEM[h.id] && h.v > 0); // v15
  for (const h of s.homes) if (h.debt && !(h.debt.left > 0)) h.debt = null;
  if (!s.ach || typeof s.ach !== 'object') s.ach = {}; for (const id in s.ach) if (!ACH.some(A => A.id === id)) delete s.ach[id];
  if (!s.tut || typeof s.tut !== 'object') { // v13: eski kayıtta rehber, oyuncu zaten ilerlemişse kapalı gelir
    const vet = (s.day || 0) > 30 || (s.branches || []).length > 2 || (s.rankIdx || 0) >= 1;
    s.tut = { got: {}, f: {}, off: vet, done: vet };
  }
  s.tut.got = s.tut.got || {}; s.tut.f = s.tut.f || {};
  if (!s.supplyDay || typeof s.supplyDay !== 'object') s.supplyDay = {};
  // v7: pazarlık hafızası; süren pazarlıkta karakter yoksa dengeli sayılır
  if (!s.negoMem || typeof s.negoMem !== 'object') s.negoMem = {};
  if (!Array.isArray(s.negoWalks)) s.negoWalks = [];
  if (s.nego) { if (!SELLERS[s.nego.seller]) s.nego.seller = 'dengeli'; if (typeof s.nego.pm !== 'number') s.nego.pm = 1; }
  s.props = s.props.filter(x => PROP[x.type]); for (const x of s.props) { if (!REG[x.reg]) x.reg = 'mahalle'; if (!(x.vacant >= 0)) x.vacant = 0; } // v8 s.lux = s.lux.filter(x => LUXM[x.id]);
  for (const id in s.port) if (!STK[id]) delete s.port[id];
  refreshSynergy(s, true);
  // v19: makroekonomi, vergi borcu ve teşvik birikimi
  if (!s.econ || typeof s.econ.inf !== 'number') s.econ = defEcon();
  s.econ = Object.assign(defEcon(), s.econ); if (s.econ.nextMpk <= (s.day || 0)) s.econ.nextMpk = (s.day || 0) + ECON.mpk; if (s.econ.nextTaxRule <= (s.day || 0)) s.econ.nextTaxRule = (s.day || 0) + 180;
  for (const k of ['taxDebt', 'taxDebtDays', 'taxIncAcc', 'incomeTaxPaid']) if (typeof s[k] !== 'number') s[k] = 0;
  // v18: uzun dönem değer geçmişi; eski kayıtta son 120 günden haftalık noktalarla başlar
  if (!Array.isArray(s.hist2)) s.hist2 = (s.hist || []).filter(h => h.day % 7 === 0).map(h => ({ day: h.day, nw: h.nw, cv: null, c: h.c != null ? h.c : null, d: h.d != null ? h.d : null }));
  // v20 kayıt: Haber Merkezi akışı ve Kriz Masası; eski kayıtta akış haber bandından başlar
  if (!Array.isArray(s.feed)) s.feed = (Array.isArray(s.news) ? s.news : []).map(n => ({ d: n.day || 0, t: String(n.text || ''), c: newsCat(s, String(n.text || '')), k: '' }));
  s.feed = s.feed.filter(f => f && typeof f.t === 'string').slice(0, FEED_MAX); for (const f of s.feed) if (!FEED_CATS[f.c]) f.c = 'sirket';
  if (!s.press || typeof s.press !== 'object') s.press = defPress();
  s.press = Object.assign(defPress(), s.press); if (!s.press.cd || typeof s.press.cd !== 'object') s.press.cd = {}; if (!Array.isArray(s.press.hist)) s.press.hist = [];
  if (!s.alertMute || typeof s.alertMute !== 'object' || Array.isArray(s.alertMute)) s.alertMute = {}; // v24
  lvVer++; syncLvCap(s);
  for (const k in s.alertMute) if (typeof s.alertMute[k] !== 'number') delete s.alertMute[k];
  if (s.press.open && !PRESS[s.press.open.k]) { s.mods = (s.mods || []).filter(m => m.press !== s.press.open.id); s.press.open = null; }
  s.v = SAVE_VERSION;
  return s;
}

