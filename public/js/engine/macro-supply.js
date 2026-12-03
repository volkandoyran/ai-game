'use strict';
// engine/macro-supply.js — v19 makroekonomi (enflasyon, kur, petrol, faiz, econTick) ve v20 tedarik zinciri.

// ============================ v19: MAKROEKONOMİ ============================
// Birbirine bağlı göstergeler: iş döngüsü (büyüme/durgunluk), petrol, döviz kuru, enflasyon, alım gücü ve merkez bankası faizi.
// Zincir: petrol ↑ → lojistik ve hammadde maliyeti ↑ → fiyatlar ve enflasyon ↑ → politika faizi ↑ → kredi faizi ↑, talep ↓.
// Kur ↑ → ithal girdili sektörlerin (galeri, teknoloji, butik, kafe) maliyeti ↑. Gürültü hashNoise ile gelir, oyun RNG'sini tüketmez.
const ECON = { target: 0.08, neutral: 0.11, r0: 0.15, spread: 0.25, mpk: 30, fx0: 34, oil0: 75, year: 360, passPrice: 0.6 };
const OIL_SHARE = { bufe: 0.08, kafe: 0.06, market: 0.12, restoran: 0.08, butik: 0.05, galeri: 0.04, lojistik: 0.35, tekno: 0.02, enerji: 0.3, tekstil: 0.08, gidauretim: 0.12, saglik: 0.02, turizm: 0.1, insaat: 0.15, medya: 0.02, telekom: 0.03 };
const FX_SHARE = { bufe: 0.05, kafe: 0.25, market: 0.1, restoran: 0.1, butik: 0.3, galeri: 0.6, lojistik: 0.15, tekno: 0.5, enerji: 0.2, tekstil: 0.35, gidauretim: 0.1, saglik: 0.35, turizm: 0.1, insaat: 0.25, medya: 0.1, telekom: 0.4 };
const ECON_INC_SECS = ['tekno', 'enerji']; // Ar-Ge ve yenilenebilir enerji teşviki: bu sektörlerin kârına kurumlar vergisi %30 indirimli
const INCOME_BRACKETS = [[110e3, 0.15], [230e3, 0.2], [870e3, 0.27], [3e6, 0.35], [Infinity, 0.4]]; // aylık maaşa gelir vergisi
const TAX_DEBT_INT = 0.025 / 30, TAX_DEBT_DAYS = 60, TAX_WARN_DAYS = 5; // vergi borcu: aylık %2,5 gecikme zammı; 60 gün ödenmezse haciz (❤)
const defEcon = () => ({ inf: ECON.target, infW: ECON.target, rate: ECON.r0, cyc: 0, lo: 0, lfx: 0, nextMpk: ECON.mpk, taxAdj: 1, taxUntil: 0, nextTaxRule: 180, h: [] });
const econOf = (st) => st.econ || defEcon();
const _ex = { lo: 0, o: 1, lfx: 0, f: 1 }; // tek girişli önbellek: exp() sıcak yolda her çağrıda hesaplanmaz
const econOil = (st) => { const v = econOf(st).lo; if (v !== _ex.lo) { _ex.lo = v; _ex.o = Math.exp(v); } return _ex.o; };
const econFx = (st) => { const v = econOf(st).lfx; if (v !== _ex.lfx) { _ex.lfx = v; _ex.f = Math.exp(v); } return _ex.f; };
const realFx = (st) => econFx(st) / (st.priceMul || 1); // fiyat endeksine göre kur (ithal ürün göreli pahalılığı)
const rateIdx = (st) => (econOf(st).rate + ECON.spread) / (ECON.r0 + ECON.spread); // kredi faizleri politika faiziyle oynar
const purchasingPower = (st) => (st.wageMul || 1) / (st.priceMul || 1);
const econCycle = (st) => { const ph = st.crisis && st.crisis.ph; return econOf(st).cyc + (ph === 'panic' ? -0.06 : ph === 'rec' ? -0.04 : ph === 'recov' ? 0.02 : 0); };
const econDemand = (st) => (1 + econOf(st).cyc) * Math.pow(Math.min(1.2, Math.max(0.7, purchasingPower(st))), 0.8);
function costIdx(st, sec) { // petrol ve kurun sektör birim maliyetine etkisi
  return Math.max(0.6, 1 + OIL_SHARE[sec] * (econOil(st) - 1) + FX_SHARE[sec] * (realFx(st) - 1));
}
const priceIdx = (st, sec) => (1 + ECON.passPrice * (costIdx(st, sec) - 1)) * (sec === 'enerji' ? 1 + 0.5 * (econOil(st) - 1) : 1) * (sec === 'tekstil' ? 1 + 0.5 * (realFx(st) - 1) : 1); // tekstil ihracatçı
function bracketOf(v, B) { let t = 0, lo = 0; for (const [hi, r] of B) { if (v <= lo) break; t += (Math.min(v, hi) - lo) * r; lo = hi; } return t; }
const pctTxt = (x, d = 1) => '%' + (x * 100).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
function econTick(st) {
  if (!st.econ) st.econ = defEcon();
  const E = st.econ, d = st.day, n = (k) => hashNoise(st.seed, d, 9100 + k), p = (k) => (hashNoise(st.seed, d, 9200 + k) + 1) / 2;
  // iş döngüsü: yavaş dalgalanan büyüme açığı (±%6); büyük kriz ayrıca talebi düşürür
  E.cyc = Math.max(-0.06, Math.min(0.06, E.cyc * 0.992 + 0.0035 * n(1)));
  // petrol: ortalamaya dönen fiyat + nadir şoklar
  E.lo = E.lo * 0.995 + 0.012 * n(2);
  if (p(3) < 1 / 420) { E.lo += 0.3; log(st, '🛢️ Petrol şoku: Brent fırladı. Lojistik ve hammadde maliyetleri artacak, enflasyon hızlanabilir.', 'bad'); pushNews(st, '🛢️ Brent petrol sert yükseldi: navlun ve üretim maliyetleri artıyor'); }
  else if (p(4) < 1 / 480) { E.lo -= 0.25; log(st, '🛢️ Petrol fiyatları çöktü: taşıma ve üretim maliyetleri düşüyor.', 'good'); pushNews(st, '🛢️ Petrol fiyatlarında sert düşüş: maliyetler geriliyor'); }
  E.lo = Math.max(Math.log(0.5), Math.min(Math.log(2.2), E.lo));
  // enflasyon: hedef + talep baskısı + petrol + kur − sıkı para politikası
  const og = econCycle(st);
  const star = ECON.target + 0.5 * og + 0.2 * (econOil(st) - 1) + 0.5 * (realFx(st) - 1) - 0.6 * (E.rate - (ECON.neutral + ECON.target - 0.08));
  E.inf = Math.max(0, Math.min(0.6, E.inf + 0.012 * (star - E.inf) + 0.0015 * n(5)));
  E.infW += 0.03 * (E.inf - (og < -0.02 ? 0.02 : 0) - E.infW); // ücretler fiyatları gecikmeyle izler: enflasyon hızlanınca alım gücü düşer
  // kur: uzun vadede fiyat endeksini izler (reel kur 1'e döner), faiz yüksekse güçlenir; nadir kur şokları
  E.lfx += 0.01 * (Math.log(st.priceMul || 1) - E.lfx) - 0.4 * (E.rate - E.inf - 0.03) / ECON.year + 0.004 * n(6); // satın alma gücü paritesine döner
  if (p(7) < 1 / 600) { E.lfx += 0.14; log(st, '💱 Kur şoku: dolar bir günde %15 değer kazandı. İthal girdili sektörlerde maliyet artacak.', 'bad'); pushNews(st, '💱 Döviz kurunda sert yükseliş: ithalatçılar zorda'); }
  st.priceMul *= 1 + E.inf / ECON.year;
  st.wageMul *= 1 + E.infW / ECON.year;
  for (const b of st.branches) b.price *= 1 + E.inf / ECON.year; // raf fiyatları enflasyonla güncellenir (elle fiyatlanan şube de geride kalmaz)
  // Merkez Bankası: 30 günde bir Para Politikası Kurulu; Taylor kuralına göre faizi hedefe yarı yarıya yaklaştırır
  if (d >= E.nextMpk) {
    E.nextMpk = d + ECON.mpk;
    const tgt = Math.max(0.03, Math.min(0.6, ECON.neutral + 1.5 * (E.inf - ECON.target) + 0.5 * og));
    const nr = Math.round((E.rate + 0.5 * (tgt - E.rate)) / 0.0025) * 0.0025, dr = nr - E.rate;
    E.rate = nr;
    if (Math.abs(dr) >= 0.005) {
      log(st, '🏛️ Merkez Bankası politika faizini ' + pctTxt(Math.abs(dr), 2) + (dr > 0 ? ' artırdı' : ' indirdi') + ': yeni faiz ' + pctTxt(nr, 2) + '. ' + (dr > 0 ? 'Kredi maliyeti artıyor.' : 'Kredi ucuzluyor.') + (st.loans.some(l => l.v) ? ' Değişken faizli kredilerin taksitleri güncellendi.' : ''), dr > 0 ? 'bad' : 'good');
      pushNews(st, '🏛️ PPK: politika faizi ' + pctTxt(nr, 2) + (dr > 0 ? ' (artırım)' : ' (indirim)'));
    }
    for (const l of st.loans) if (l.v) repriceLoan(st, l);
  }
  // vergi politikası: ~6 ayda bir hükümet kurumlar vergisini geçici olarak değiştirebilir
  if (E.taxAdj !== 1 && d >= E.taxUntil) { E.taxAdj = 1; log(st, '🧾 Geçici vergi düzenlemesi sona erdi, kurumlar vergisi normale döndü.', ''); }
  if (d >= E.nextTaxRule) {
    E.nextTaxRule = d + 180;
    const q = p(8);
    if (q < 0.25) { E.taxAdj = 1.15; E.taxUntil = d + 360; log(st, '🧾 Yeni vergi kuralı: bütçe açığı için kurumlar vergisi 1 yıl boyunca %15 artırıldı.', 'bad'); pushNews(st, '🧾 Hükümet kurumlar vergisini geçici olarak artırdı'); }
    else if (q < 0.4) { E.taxAdj = 0.9; E.taxUntil = d + 360; log(st, '🧾 Vergi teşviki: yatırımları artırmak için kurumlar vergisi 1 yıl boyunca %10 indirildi.', 'good'); pushNews(st, '🧾 Yatırımcıya vergi indirimi açıklandı'); }
  }
  newsAhead(st); // v23: PPK beklentisi ve vergi tasarısı önceden duyurulur
  if (d % 7 === 0) { E.h.push({ day: d, inf: E.inf, rate: E.rate, fx: econFx(st) * ECON.fx0, oil: econOil(st) * ECON.oil0, cyc: og }); if (E.h.length > 520) E.h.shift(); }
}
// değişken faizli kredi: kalan anaparaya, kalan süre için yeni faizle yeniden taksitlendirilir
function repriceLoan(st, l) {
  const rem = Math.max(1, Math.ceil(l.left / Math.max(1e-9, l.daily))), pr = loanPrin(l);
  const r = l.r0 * rateIdx(st) * crisisMul(st, 'rate') * rem / l.days;
  l.p = pr; l.r = r; l.left = pr * (1 + r); l.daily = l.left / rem;
}


// ============================ v20: TEDARİK ZİNCİRİ VE SEKTÖR ÖZELLİKLERİ ============================
// Bir sektörün birim maliyetinin bir kısmı başka bir sektörden gelir. O tedarikçi sektörde şuben varsa girdi kendi şirketinden,
// aracı kârı ödenmeden gelir: o payda maliyet SUPPLY_DISC kadar düşer. Tedarikçinin kapasitesi sınırlıdır: tedarikçi şubelerin
// günlük satış kapasitesinin yarısı kadar iç satış yapılabilir. İç satış tutarı tedarikçinin raporunda "iç ciro" olarak görünür
// (konsolide hesapta kâr bir kez sayılır: tasarruf tüketici sektörde maliyet düşüşü olarak gelir).
const SUPPLY_DISC = 0.25, SUPPLY_CAP = 0.5;
const SUPPLY = {
  gidauretim: { bufe: 0.35, kafe: 0.25, market: 0.4, restoran: 0.35, turizm: 0.15, saglik: 0.05 },
  tekstil: { butik: 0.5, turizm: 0.05, saglik: 0.05 },
  lojistik: { gidauretim: 0.1, tekstil: 0.08, insaat: 0.1, saglik: 0.04 },
  enerji: { telekom: 0.2, tekno: 0.15, gidauretim: 0.1, tekstil: 0.1, insaat: 0.05 },
  telekom: { tekno: 0.3, medya: 0.1 },
  tekno: { medya: 0.15, saglik: 0.1, telekom: 0.1 },
  insaat: { turizm: 0.1 },
};
const INSAAT_CAPEX = 0.15, MEDYA_ADS = 0.4; // kendi inşaat şirketin şube açma/yükseltme ve mülk maliyetini, kendi medyan reklam maliyetini düşürür
function supplyTick(st) { // dünkü satışlara göre iç tedarik kapsamını hesaplar (kapasite sınırlı)
  const out = { disc: {}, flows: [] };
  const secOf = {}; for (const b of st.branches) (secOf[b.sec] = secOf[b.sec] || []).push(b);
  for (const sup in SUPPLY) {
    const sb = secOf[sup]; if (!sb) continue;
    let cap = 0, dry = 0; // v26: stoksuz kalan üretici şube fazla mal çıkaramaz, alıcı sektörlerin iç tedariki kesilir
    for (const b of sb) { if (b.last && b.last.stockout) { dry++; continue; } cap += capacity(b) * b.price * SUPPLY_CAP * (1 + 0.2 * csl(st, 'logi')); }
    let need = 0; const parts = [];
    for (const con in SUPPLY[sup]) { const cb = secOf[con]; if (!cb) continue; let v = 0; for (const b of cb) v += (b.last ? b.last.sold : 0) * unitCostBase(st, con) * SUPPLY[sup][con]; need += v; parts.push([con, v]); }
    if (need <= 0) continue;
    const cov = Math.min(1, cap / need);
    for (const [con] of parts) out.disc[con] = (out.disc[con] || 0) + SUPPLY[sup][con] * cov * SUPPLY_DISC;
    if (dry && cov < 0.999) { // üretimdeki stoksuzluk alıcı sektörlere yansır: 10 günde bir haber ver
      if (!st.supWarn) st.supWarn = {};
      if (!(st.supWarn[sup] > st.day - 10)) { st.supWarn[sup] = st.day; log(st, SEC[sup].icon + ' ' + SEC[sup].name + ' şubelerinden ' + dry + ' tanesi stoksuz kaldı: ' + parts.map(([c]) => SEC[c].name).join(', ') + ' için iç tedarik %' + Math.round(cov * 100) + '\'e düştü, bu sektörlerde maliyet arttı.', 'bad'); }
    }
    out.flows.push({ sup, cov, dry, n: sb.length, internal: need * cov, saved: need * cov * SUPPLY_DISC, lost: need * (1 - cov) * SUPPLY_DISC, to: parts.map(([c, v]) => [c, v * cov]) });
  }
  st.supply = out;
}
const supplyDisc = (st, sec) => (st.supply && st.supply.disc[sec]) || 0;
const insaatCov = (st) => Math.min(1, st.branches.filter(b => b.sec === 'insaat').length / 4); // 4 inşaat şubesi tam kapsar
const capexMul = (st) => 1 - INSAAT_CAPEX * insaatCov(st);
const ownsSec = (st, sec) => st.branches.some(b => b.sec === sec);
// sektöre özgü talep: turizm mevsimi ve kur, inşaat faiz ve döngü, medya döngü, sağlık krize dayanıklı
function secDemandMul(st, sec) {
  if (sec === 'turizm') return (1 + 0.35 * Math.sin(2 * Math.PI * ((st.day % 360) - 90) / 360)) * Math.pow(Math.max(0.7, Math.min(1.5, realFx(st))), 0.8);
  if (sec === 'insaat') return Math.max(0.55, Math.min(1.35, 1 - 2 * (econOf(st).rate - ECON.r0))) * Math.max(0.7, 1 + 2 * econOf(st).cyc);
  if (sec === 'medya') return Math.max(0.8, 1 + 1.5 * econOf(st).cyc);
  return 1;
}
const DEFENSIVE = { saglik: 0.35, telekom: 0.6 }; // genel talep şoklarının yalnızca bu kadarı yansır
const supplyFrom = (sec) => Object.keys(SUPPLY).filter(k => SUPPLY[k][sec]); // bu sektöre girdi veren sektörler
const supplyFlow = (st, sup) => st.supply && st.supply.flows.find(f => f.sup === sup);

