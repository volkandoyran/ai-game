'use strict';
// engine/formulas.js — Talep, maliyet, maaş, kira, doygunluk, değerleme, net değer, rütbe, log ve kalp formülleri.

// Önbellek: aynı gün, aynı olay listesi (dizi ve uzunluk) ve aynı sinerji dizisi için çarpan bir kez hesaplanır (geç oyunda simDay'in en sıcak noktası)
const _modCache = new WeakMap();
function modMul(st, sec, field) {
  let c = _modCache.get(st);
  if (!c || c.day !== st.day || c.mods !== st.mods || c.n !== st.mods.length || c.syn !== st.synergy || c.sn !== (st.synergy ? st.synergy.length : 0)) {
    c = { day: st.day, mods: st.mods, n: st.mods.length, syn: st.synergy, sn: st.synergy ? st.synergy.length : 0, v: {} };
    _modCache.set(st, c);
  }
  const f = c.v[field] || (c.v[field] = {}), hit = f[sec]; // iç içe önbellek: sıcak yolda metin birleştirme yok
  if (hit !== undefined) return hit;
  return (f[sec] = modMulRaw(st, sec, field));
}
function modMulRaw(st, sec, field) {
  let m = 1;
  for (const md of st.mods) if (md[field] && (!md.secs || md.secs.includes(sec))) m *= md[field];
  if (st.synergy) for (const id of st.synergy) for (const f of SYN[id].fx) if (f[field] && (!f.secs || f.secs.includes(sec))) m *= f[field];
  return m;
}
const repTarget = (st) => Math.min(90, 50 + 0.5 * luxSum(st, 'rep') + (megaDone(st, 'medya') ? 10 : 0));
const repMul = (st) => 0.85 + 0.3 * (st.rep == null ? 50 : st.rep) / 100;
const mgrMul = (st) => (1 - 0.1 * pk(st, 'mgr')) * (1 - 0.05 * csl(st, 'cto')); // v22: CTO otomasyonu
// v10: müdür kademesi (sektör bazında). wage: maaş çarpanı · speed: fiyatı hedefe yaklaştırma hızı · err: fiyat isabetsizliği
// · eff: işletme verimi (fire, kuyruk, hizmet) sayesinde talep çarpanı. Eski kayıtlar Deneyimli kademeyle başlar.
const MGR_TIERS = [
  { id: 0, icon: '🎓', name: 'Stajyer', wage: 0.6, speed: 0.2, err: 0.08, eff: 0.97, txt: 'Ucuz; fiyatı yavaş ve kabaca ayarlar, hizmet zayıf. Küçük şubelere uygun.' },
  { id: 1, icon: '👔', name: 'Deneyimli', wage: 1, speed: 0.35, err: 0, eff: 1.05, txt: 'Dengeli maaş, isabetli fiyat, talebi %5 artıran düzenli işletme.' },
  { id: 2, icon: '🏆', name: 'Uzman', wage: 1.6, speed: 0.55, err: 0, eff: 1.12, txt: 'Pahalı; hızlı tepki, talebi %12 artırır. Büyük, yükseltilmiş şubelerde kendini öder.' },
];
const mgrTier = (st, sec) => MGR_TIERS[(st.sectors[sec] && st.sectors[sec].mgr) != null ? st.sectors[sec].mgr : 1] || MGR_TIERS[1];
const hasMgr = (b) => b.autoPrice || b.autoStaff;
// v10: yönetim seviyeleri; yalnızca şube anahtarlarını topluca ayarlar (kayıt uyumlu)
const MODES = [
  { id: 'manual', icon: '✋', name: 'Manuel', txt: 'Fiyat, ekip ve stok tamamen sende. Yönetici maaşı yok.', set: [false, false, false] },
  { id: 'assist', icon: '💡', name: 'Yardımcı', txt: 'Her şeyi sen yönetirsin; şube kartında ücretsiz fiyat/ekip önerisi çıkar, tek dokunuşla uygularsın.', set: [false, false, false] },
  { id: 'semi', icon: '⚙️', name: 'Yarı otomatik', txt: 'Stok sorumlusu stoğu, müdür fiyatı yönetir; ekip ve yatırım sende.', set: [true, true, false] },
  { id: 'full', icon: '🤖', name: 'Tam otomatik', txt: 'Stok, fiyat ve ekip yöneticilerde. Büyümeyi de devretmek için direktör ata.', set: [true, true, true] },
];
const MODE = Object.fromEntries(MODES.map(m => [m.id, m]));
function secMode(st, sec) { // kayıtlı mod yoksa şube anahtarlarından çıkarılır
  const sc = st.sectors[sec]; if (sc && MODE[sc.mode]) return sc.mode;
  const mine = st.branches.filter(b => b.sec === sec); if (!mine.length) return 'manual';
  if (mine.every(b => b.autoStock && b.autoPrice && b.autoStaff)) return 'full';
  if (mine.every(b => b.autoStock && b.autoPrice && !b.autoStaff)) return 'semi';
  return mine.some(b => b.autoStock || b.autoPrice || b.autoStaff) ? 'custom' : 'manual';
}
const rivalPressure = (st, sec) => { let m = 1; if (st.rivals) for (const r of st.rivals) if (r.sec === sec) m *= 0.96; return m; };
const lvlMul = (lvl) => 1 + 0.6 * (lvl - 1);
const basePrice = (st, sec) => SEC[sec].P * st.priceMul * priceIdx(st, sec); // v19: maliyet artışının bir kısmı raf fiyatına yansır
// COO tedarik krizlerinin (maliyet artışı) hasarını seviye başına %10 azaltır; enerji ağı maliyeti düşürür
function unitCost(st, sec) { return unitCostBase(st, sec) * (1 - supplyDisc(st, sec)); } // v20: kendi tedarikçinden gelen pay ucuz
function unitCostBase(st, sec) {
  let um = modMul(st, sec, 'unit');
  if (um > 1) um = 1 + (um - 1) * (1 - 0.1 * csl(st, 'coo'));
  return SEC[sec].U * lvMul(st, sec, 'unit') * st.priceMul * costIdx(st, sec) * um * (1 - 0.04 * pk(st, 'supply')) * (megaDone(st, 'enerjiag') ? 0.92 : 1) * (specOf(st, sec) ? specOf(st, sec).unit : 1) * (1 - 0.02 * csl(st, 'prod'));
}
// v6: şubenin bulunduğu bölgedeki günlük tedarik dalgası
const branchUnit = (st, b) => unitCost(st, b.sec) * ((st.supplyDay && st.supplyDay[b.reg]) || 1) * mechUnit(b); // mechUnit: lojistik filo yıpranması

const megaDemand = (st, sec) => (megaDone(st, 'teknokent') ? (sec === 'tekno' ? 1.06 * 1.15 : 1.06) : 1) * (1 + 0.04 * csl(st, 'cmo')) * (sec === 'tekno' || sec === 'medya' || sec === 'telekom' ? 1 + 0.03 * csl(st, 'cto') : 1);
const maxCashiers = (b) => 2 + 2 * b.lvl;
const rentOf = (st, b) => SEC[b.sec].R * lvMul(st, b.sec, 'rent') * (st.priceMul || 1) * (1 + 0.4 * (b.lvl - 1)) * modMul(st, b.sec, 'rent') * (megaDone(st, 'enerjiag') ? 0.92 : 1) * regOf(b).cm * ((regRule(b.reg) && regRule(b.reg).rent) || 1);
const leaderMul = (st, b) => (st.regions.leaders && st.regions.leaders[b.reg]) ? LEADER_BONUS : 1;
// v8: gayrimenkul. Kira bölgeye göre değişir; boş mülk kira getirmez ama bakım ve emlak vergisi sürer.
// Durgunlukta ve ayı piyasasında kiracı kaybı artar, değer düşer; satış fiyatı piyasaya ve doluluğa bağlıdır.
const propRegMul = (x) => { const R = REG[x.reg] || REG.mahalle; return 0.85 + 0.25 * R.cm; };
const propRent = (st, x) => (x.vacant > 0 ? 0 : x.v * PROP[x.type].yield * propRegMul(x) * (megaDone(st, 'banka') ? 1.2 : 1)); // brüt kira
const propCost = (st, x) => x.v * (PROP[x.type].maint + PROP_TAX);
const propNet = (st, x) => propRent(st, x) - propCost(st, x);
function marketHeat(st) {
  if (!st.mkt || !st.mkt.p) return 0;
  let s = 0, c = 0; for (const id in st.mkt.p) { s += st.mkt.p[id] / Math.max(1e-9, st.mkt.f[id]); c++; }
  return c ? Math.max(-0.3, Math.min(0.3, s / c - 1)) : 0;
}
const recession = (st) => st.mods.some(m => !m.secs && m.demand && m.demand < 1);
const propSellMul = (st, x) => Math.max(0.75, Math.min(0.95, PROP_SELL + marketHeat(st) * 0.2 - (recession(st) ? 0.05 : 0) - (x.vacant > 0 ? 0.08 : 0)));
function propTick(st) { // günlük: kira, giderler, kiracı kaybı, değer değişimi. Net nakit akışını döndürür.
  const heat = marketHeat(st), rec = recession(st);
  let net = 0;
  for (const x of st.props) {
    const P = PROP[x.type];
    if (x.vacant > 0) { x.vacant--; if (!x.vacant) log(st, P.icon + ' ' + P.name + ' için yeni kiracı bulundu.', 'good'); }
    else if ((hashNoise(st.seed, st.day, 7919 + x.id) + 1) / 2 < P.loss * (rec ? 2.5 : 1) * (heat < -0.1 ? 1.5 : 1)) {
      x.vacant = P.relet + (rec ? 10 : 0);
      log(st, '🏚️ ' + P.icon + ' ' + P.name + ' kiracısı çıktı. ~' + x.vacant + ' gün boş kalacak; bakım ve vergi sürüyor.', 'bad');
    }
    net += propNet(st, x);
    const ap = (PROP_APPREC + heat * 0.001) * (1 + 0.15 * ((REG[x.reg] || REG.mahalle).tier || 0)) - (rec ? 0.0006 : 0);
    x.v *= 1 + ap;
  }
  return net;
}
const capacity = (b) => b.cashiers * SEC[b.sec].K * (b.capMul || 1) * (b.lvCap || 1) * mechCap(b); // capMul: sektör uzmanlaşması · lvCap: v24 sektör kolu · mechCap: filo yıpranması
function secModDemand(st, sec) { // v20: savunmacı sektörlerde genel (tüm sektör) talep şokları yumuşar
  const d = DEFENSIVE[sec]; if (!d) return modMul(st, sec, 'demand');
  let g = 1, own = 1; for (const md of st.mods) if (md.demand) { if (!md.secs) g *= md.demand; else if (md.secs.includes(sec)) own *= md.demand; }
  return modMul(st, sec, 'demand') / g * (1 + d * (g - 1));
}
function demandAt(st, b, price) { return demandCore(st, b) * regDemand(st, b, price) * Math.pow(refPrice(st, b.sec) / price, secE(st, b.sec)); }
function demandCore(st, b) { // fiyattan bağımsız kısım (yönetici fiyat taramasında bir kez hesaplanır)
  const s = SEC[b.sec];
  const camp = st.sectors[b.sec].campaign > 0 ? 1.35 : 1;
  return s.D * lvMul(st, b.sec, 'demand') * Math.pow(lvlMul(b.lvl), s.G) * rampMul(st, b) * (hasMgr(b) ? mgrTier(st, b.sec).eff : 1) * b.pop * camp * secModDemand(st, b.sec) * repMul(st) * (1 + 0.05 * pk(st, 'demand')) * rivalPressure(st, b.sec) * megaDemand(st, b.sec) * regOf(b).dm * satMul(st, b) * (DEFENSIVE[b.sec] ? 1 + DEFENSIVE[b.sec] * (econDemand(st) - 1) : econDemand(st)) * secDemandMul(st, b.sec) * holdSecMul(st, b.sec) * mechDemand(b); // mechDemand: sektöre özgü canlı gösterge
}
// v6: bölge kuralının talebe etkisi (sektör bonusu, kalite duyarlılığı, fiyat savaşı)
function regDemand(st, b, price) {
  const r = regRule(b.reg); if (!r) return 1;
  let m = 1;
  if (r.secs && r.secs.includes(b.sec)) m *= r.demand;
  if (r.quality) m *= Math.pow(b.pop, r.quality);
  if (r.priceWar && st.priceWar && st.day < st.priceWar.until && price > basePrice(st, b.sec) * 0.9) m *= 0.7;
  return m;
}
const wageMulOf = (st, sec) => st.wageMul * modMul(st, sec, 'wage');
function wagesOf(st, b) {
  const s = SEC[b.sec];
  return wageMulOf(st, b.sec) * (b.cashiers * s.Wc * lvMul(st, b.sec, 'wage') * (1 - 0.03 * csl(st, 'hr')) + mgrMul(st) * ((b.autoStock ? s.Wd : 0) + (hasMgr(b) ? s.Wm * mgrTier(st, b.sec).wage : 0)));
}
const directorWage = (st, sec) => SEC[sec].Wdir * wageMulOf(st, sec) * mgrMul(st) * (1 - 0.05 * csl(st, 'ceo'));
const regOf = (b) => REG[b.reg] || REGIONS[0];
const secRegCount = (st, sec, reg) => { reg = reg || st.regions.expand; let n = 0; for (const b of st.branches) if (b.sec === sec && b.reg === reg) n++; return n; };
// v24 (Aşama C): yerel doygunluk. Aynı bölgedeki aynı sektör şubeleri aynı müşteriyi paylaşır: her ek şube, bölgedeki
// tüm şubelerin talebini düşürür. Büyük bölgelerde (REG.n) pazar geniştir, doygunluk yavaş gelir.
const SAT_K = 0.45;
const satMulN = (reg, n) => (n <= 1 ? 1 : 1 / (1 + SAT_K / (REG[reg] || REGIONS[0]).n * (n - 1)));
let satC = { st: null, day: -1, len: -1, id: -1, m: null };
function satCount(st, sec, reg) {
  const c = satC;
  if (c.st !== st || c.day !== st.day || c.len !== st.branches.length || c.id !== st.nextId) {
    const m = Object.create(null); for (const b of st.branches) { const k = b.sec + '|' + b.reg; m[k] = (m[k] || 0) + 1; }
    satC = { st, day: st.day, len: st.branches.length, id: st.nextId, m };
  }
  return satC.m[sec + '|' + reg] || 0;
}
const satMul = (st, b) => satMulN(b.reg, satCount(st, b.sec, b.reg));
// bölgeye bir şube daha açılırsa toplam talebin artışı, ilk şubenin talebi cinsinden (1 = doygunluk yok)
function satGain(st, sec, reg) { const n = satCount(st, sec, reg); return (n + 1) * satMulN(reg, n + 1) - n * satMulN(reg, n); }
function satLine(st, sec) {
  const reg = st.regions.expand, n = satCount(st, sec, reg); if (!n) return '';
  const R = REG[reg] || REGIONS[0], g = satGain(st, sec, reg);
  const alt = REGIONS.filter(x => x.id !== reg && regionOpen(st, x.id) === true && secRegCount(st, sec, x.id) < MAX_BRANCHES)
    .map(x => ({ x, g: satGain(st, sec, x.id) * x.dm / x.cm })).sort((a, b) => b.g - a.g)[0];
  return '🏘️ ' + R.name + '\'de ' + n + ' ' + SEC[sec].name + ' şuben var' + (n > 1 ? ', her birinin talebi %' + Math.round((1 - satMulN(reg, n)) * 100) + ' düşük' : '') +
    '. Bir şube daha bölgedeki talebi tek şubenin %' + Math.round(g * 100) + '\'i kadar artırır, mevcut şubelerin müşterisini paylaşır.' +
    (alt && alt.g > g * R.dm / R.cm * 1.15 ? ' ' + alt.x.icon + ' ' + alt.x.name + ' daha az doymuş.' : '');
}
const openCost = (st, sec, reg) => { reg = reg || st.regions.expand; return SEC[sec].C * (1 + 0.2 * secRegCount(st, sec, reg)) * cooMul(st) * (REG[reg] || REGIONS[0]).cm * capexMul(st); };
const cooMul = (st) => 1 - 0.05 * csl(st, 'coo');
const upgradeCost = (st, b) => SEC[b.sec].C * 0.6 * b.lvl * cooMul(st) * capexMul(st);
const campaignCost = (st, sec) => SEC[sec].C * 0.1 * Math.max(1, st.branches.filter(b => b.sec === sec).length) * (ownsSec(st, 'medya') && sec !== 'medya' ? 1 - MEDYA_ADS : 1);
// v17: kredinin kalan anaparası (faiz ödendikçe gider yazılır, borca peşin eklenmez)
const loanRateOf = (l) => (l.r != null ? l.r : Math.max(0, (l.daily * l.days) / Math.max(1, l.amount) - 1));
const loanPrin = (l) => (l.p != null ? Math.max(0, Math.min(l.p, l.left)) : l.left / (1 + loanRateOf(l)));
const loanPayoff = (l) => Math.round(loanPrin(l) * (1 + LOAN_EARLY_FEE));
const loanDebt = (st) => { let d = 0; for (const l of st.loans || []) d += loanPrin(l); return d; };
// v17: tek seferlik gelir/giderler (kart, ceza, reklam, işe alım bedeli, prim) kasaya hemen işler, gün kârına ve rapora o günün kapanışında yazılır
function xItem(st, amt, kind) { st.cash += amt; xBook(st, amt, kind); }
function xBook(st, amt, kind) {
  if (!st.xtra) st.xtra = { sum: 0, by: {} };
  st.xtra.sum += amt; st.xtra.by[kind] = (st.xtra.by[kind] || 0) + amt;
}

const portfolioValue = (st) => { let v = 0; if (st.mkt) for (const id in st.port || {}) v += st.port[id].q * st.mkt.p[id]; return v; };
const propsValue = (st) => { let v = 0; for (const x of st.props || []) v += x.v; return v; };
// Mega projeler: inşaatta harcanan tutarın %80'i, bitince maliyet × değer çarpanı şirket değerine sayılır
function megaValue(st) {
  let v = 0;
  for (const id in st.megaProjects || {}) { const M = MEGAM[id], p = st.megaProjects[id]; const base = p.paid || M.price; v += p.left > 0 ? base * 0.8 : base * M.val; }
  return v;
}
// Şirket değeri (kasa + varlıklar − borç); net değer = şirket değeri + Başkanın kişisel serveti ve koleksiyonu
function companyValue(st) {
  let v = st.cash;
  const uc = {}; for (const b of st.branches) v += b.invested * 0.7 + b.stock * (uc[b.sec] !== undefined ? uc[b.sec] : (uc[b.sec] = unitCost(st, b.sec)));
  return v + portfolioValue(st) + propsValue(st) + megaValue(st) + stakesValue(st) - loanDebt(st) - (st.taxDebt || 0);
}
// Kişisel servet = kişisel nakit + kişisel gayrimenkul − kişisel borç + koleksiyonun sayılan kısmı. Net değer = holding net değeri + kişisel servet.
const personalNet = (st) => (st.personalWealth || 0) + homesValue(st) - personalDebt(st) + luxSum(st, 'price') * LUX_NW;
function netWorth(st) { return companyValue(st) * ownShare(st) + personalNet(st); } // v22: halka açık kısım ortakların
// Servet tablosu: her finansal sistem bu ayrımı kullanır (kredi limiti yalnızca holding net değerine bakar)
function wealthSheet(st) {
  let br = 0; for (const b of st.branches) br += b.invested * 0.7 + b.stock * unitCost(st, b.sec);
  const assets = br + portfolioValue(st) + propsValue(st) + megaValue(st) + stakesValue(st);
  return { companies: assets, branches: br, cash: st.cash, companyDebt: loanDebt(st) + Math.max(0, -st.cash) + (st.taxDebt || 0), holdingNet: companyValue(st),
    pCash: st.personalWealth || 0, pHomes: homesValue(st), lux: luxSum(st, 'price'), luxCounted: luxSum(st, 'price') * LUX_NW, pDebt: personalDebt(st),
    personal: personalNet(st), total: netWorth(st), minority: companyValue(st) * (1 - ownShare(st)), own: ownShare(st) };
}
function rankIdxOf(nw) { let r = 0; RANKS.forEach(([t], i) => { if (nw >= t) r = i; }); return r; }
const curRank = (st) => Math.max(st.rankIdx || 0, rankIdxOf(netWorth(st)));
function rankOf(nw) { return RANKS[rankIdxOf(nw)][1]; }
const bankOpen = (st) => curRank(st) >= BANK_RANK || pk(st, 'bank') > 0;

function log(st, text, kind) {
  st.log.unshift({ day: st.day, text, kind: kind || '' });
  if (st.log.length > 60) st.log.length = 60;
  if (typeof onLog === 'function') onLog(text, kind);
}
// CMO ve medya grubu itibar kayıplarını yumuşatır
function addRep(st, d) {
  if (d < 0) d *= (1 - 0.1 * csl(st, 'cmo')) * (megaDone(st, 'medya') ? 0.75 : 1);
  st.rep = Math.max(0, Math.min(100, (st.rep == null ? 50 : st.rep) + d));
}
function loseHeart(st, why) {
  if (st.over) return;
  if (st.restructuringDays > 0) { log(st, why + ' (Kayyum süreci zaten sürüyor.)', 'bad'); return; }
  st.hearts--; st.calm = 0;
  if (st.crisis && st.crisis.ph && st.crisis.ph !== 'warn') st.crisis.hit = true;
  if (typeof onHeart === 'function') onHeart();
  if (st.hearts <= 0) { st.hearts = 0; startRestructuring(st, why); }
  else log(st, why + ' ❤ Kalan güven: ' + st.hearts, 'bad');
}
// Kalpler bitince oyun hemen bitmez: 30 günlük kayyum / yeniden yapılandırma süreci başlar.
function startRestructuring(st, why) {
  st.restructuringDays = RESTRUCT_DAYS; st.restrOk = 0; st.restrDay = st.day; // süre ertesi günden sayılır
  log(st, why + ' Güvenin tükendi! ⚖️ Mahkeme ' + RESTRUCT_DAYS + ' günlük kayyum süreci başlattı: varlık ve zarar eden şube satarak kasayı artıya çevir, ' + RESTRUCT_OK_DAYS + ' gün üst üste kârda kal.', 'bad');
  pushNews(st, '⚖️ Holding için kayyum atandı, alacaklılar masada');
  if (typeof onRestructure === 'function') onRestructure();
}
