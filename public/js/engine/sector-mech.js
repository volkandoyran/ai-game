'use strict';
// engine/sector-mech.js — Sektöre özgü canlı mekanikler: kafe sadakati, market raf tazeliği, galeri araç yaşı, lojistik filo yıpranması.

// Strateji kolları (SEC_LEVERS) bir kez seçilen sabit çarpanlardır. Bu dosyadaki mekanikler ise her gün değişen,
// oyuncunun davranışına tepki veren birer şube göstergesidir. Her gösterge talebi, kapasiteyi, birim maliyeti ya da
// fireyi etkiler ve şube kartında bir eylem düğmesiyle yönetilir. Eylemi otomatik yapan çalışan, o işten sorumlu
// otomasyon açıksa devreye girer (otomasyon her zaman isteğe bağlı kalır).
// Durum şubede b.mx alanında tutulur; eski kayıtlarda yoksa ilk gün varsayılanla başlar (kayıt sürümü değişmez).
const MECH = {
  kafe: {
    icon: '💛', name: 'Müdavimler', key: 'l', init: () => ({ l: 0.4 }),
    txt: 'Uygun fiyat ve aksamayan servis müdavim kazandırır; müdavimler talebi %25\'e kadar artırır. Pahalılık, stoksuzluk ve kuyruk onları kaçırır. Fiyatı kısa vadeli kâr için yükseltmek müdavimleri yavaş yavaş eritir.',
    act: { id: 'mudavim', label: '🎟️ Müdavim günü', desc: 'Yarım günlük ciro · müdavim +%15', auto: 'autoPrice', autoWhy: 'müdür müdavim günü düzenledi' },
  },
  market: {
    icon: '🥬', name: 'Raf tazeliği', key: 'f', init: () => ({ f: 1 }),
    txt: 'Rafta 4 günden fazla stok bekletmek ürünleri bayatlatır: fire 3 katına kadar çıkar, müşteri azalır. Sık ve az stok almak rafı taze tutar.',
    act: { id: 'reyon', label: '🧹 Reyonu tazele', desc: 'Yarım günlük mesai · bayat ürünler atılır · raf tazeliği %100', auto: 'autoStock', autoWhy: 'stok sorumlusu reyonu tazeledi' },
  },
  galeri: {
    icon: '📅', name: 'Araç stoğu yaşı', key: 'a', init: () => ({ a: 0 }),
    txt: 'Galeride bekleyen araç değer kaybeder ve vitrin eskir: 30 günü geçen stok yaşı satışları %30\'a kadar düşürür. Fazla araç alıp bekletmek yerine satış hızına göre al.',
    act: { id: 'takas', label: '🔁 Eski araçları toptancıya ver', desc: 'Stoğun %40\'ı maliyetin %85\'ine satılır · stok yaşı yarıya iner', auto: 'autoStock', autoWhy: 'stok sorumlusu eski araçları toptancıya verdi' },
  },
  lojistik: {
    icon: '🔧', name: 'Filo yıpranması', key: 'w', init: () => ({ w: 0 }),
    txt: 'Yoğun çalışan araçlar yıpranır: yıpranma kapasiteyi %35\'e kadar düşürür, yakıt ve onarım maliyetini %25\'e kadar artırır. Bakım parayla yapılır ama filoyu yeniler.',
    act: { id: 'bakim', label: '🛠️ Filo bakımı', desc: 'Yıpranma sıfırlanır', auto: 'autoStaff', autoWhy: 'müdür filoyu bakıma aldı' },
  },
};
const MX_KAFE_GAIN = 0.03, MX_MARKET_DAYS = 4, MX_GALERI_FREE = 30, MX_LOJ_WEAR = 0.006;
const mxOf = (b) => (b.mx || (MECH[b.sec] ? (b.mx = MECH[b.sec].init()) : null));
const mxVal = (b, k, d) => (b.mx && b.mx[k] != null ? b.mx[k] : d);
// motorun çarpanları (sahte şube nesnelerinde b.mx yoksa varsayılan, yani etkisiz değer kullanılır)
function mechDemand(b) {
  switch (b.sec) {
    case 'kafe': return 0.9 + 0.25 * mxVal(b, 'l', 0.4);
    case 'market': return 0.9 + 0.1 * mxVal(b, 'f', 1);
    case 'galeri': return 1 - Math.min(0.3, Math.max(0, mxVal(b, 'a', 0) - MX_GALERI_FREE) / 200);
    default: return 1;
  }
}
const mechCap = (b) => (b.sec === 'lojistik' ? 1 - 0.35 * mxVal(b, 'w', 0) : 1);
const mechUnit = (b) => (b.sec === 'lojistik' ? 1 + 0.25 * mxVal(b, 'w', 0) : 1);
function mechSpoil(b) { // fire çarpanı (market) ve galeride değer kaybı (günlük stok payı, toplamaya eklenir)
  if (b.sec === 'market') return { mul: 1 + 2 * (1 - mxVal(b, 'f', 1)), add: 0 };
  if (b.sec === 'galeri') return { mul: 1, add: Math.max(0, mxVal(b, 'a', 0) - MX_GALERI_FREE) * 0.00004 };
  return null;
}
function mechBuy(b, q) { // galeri: yeni araçlar stok yaşını düşürür (ağırlıklı ortalama)
  if (b.sec !== 'galeri' || !(q > 0)) return;
  const m = mxOf(b); m.a = b.stock + q > 0 ? m.a * Math.max(0, b.stock) / (b.stock + q) : 0;
}
// günlük gösterge güncellemesi (simDay şube döngüsünde satıştan sonra)
// v25: göstergenin fiyat ve kuyrukla uzun vadede yerleşeceği talep çarpanı (müdür stratejisi bunu hesaba katar).
// Kafe: mechTick'teki müdavim denkleminin denge noktası. Fiyata bağlı olmayan göstergeler bugünkü değerinde kalır.
const mxKafeTarget = (pr) => Math.max(0, Math.min(1, 0.5 + 1.5 * (1.1 - pr)));
function mechDemandSS(b, pr, q) {
  if (b.sec === 'kafe') return 0.9 + 0.25 * Math.max(0, mxKafeTarget(pr) - q);
  return mechDemand(b);
}
function mechTick(st, b, d, cap, sold) {
  const M = MECH[b.sec]; if (!M) return;
  const m = mxOf(b);
  if (b.sec === 'kafe') {
    const pr = b.price / refPrice(st, b.sec), served = Math.min(d, cap);
    const target = mxKafeTarget(pr);
    const out = d > 0 ? Math.max(0, served - sold) / d : 0, q = d > 0 ? Math.max(0, d - cap) / d : 0;
    m.l = Math.max(0, Math.min(1, m.l + MX_KAFE_GAIN * (target - m.l) - 0.1 * out - 0.03 * q));
  } else if (b.sec === 'market') {
    const ds = b.avgSales > 0 ? b.stock / b.avgSales : 0;
    m.f = Math.max(0, Math.min(1, ds > MX_MARKET_DAYS ? m.f - Math.min(0.08, 0.02 * (ds - MX_MARKET_DAYS)) : m.f + 0.05));
  } else if (b.sec === 'galeri') {
    m.a = b.stock > 0.01 ? m.a + 1 : 0;
  } else if (b.sec === 'lojistik') {
    const util = cap > 0 ? Math.min(1, sold / cap) : 0;
    m.w = Math.min(1, m.w + MX_LOJ_WEAR * util);
  }
  // sorumlu otomasyon açıksa eylemi çalışan yapar (eşikte, parası varsa)
  const A = M.act;
  if (b[A.auto] && mechNeed(st, b) && st.cash > mechCost(st, b) * 3) { const r = mechDo(st, b); if (r === true) { b.mxAuto = st.day; log(st, M.icon + ' #' + b.id + ': ' + A.autoWhy + '.', 'good'); } }
}
// eylem ne zaman gerekli (otomasyonun eşiği ve arayüzdeki uyarı)
function mechNeed(st, b) {
  switch (b.sec) {
    case 'kafe': return mxVal(b, 'l', 0.4) < 0.25;
    case 'market': return mxVal(b, 'f', 1) < 0.6;
    case 'galeri': return mxVal(b, 'a', 0) > 75;
    case 'lojistik': return mxVal(b, 'w', 0) > 0.5;
    default: return false;
  }
}
function mechCost(st, b) {
  const s = SEC[b.sec];
  switch (b.sec) {
    case 'kafe': return Math.max(0, (b.last ? b.last.rev : 0) * 0.5);
    case 'market': return s.Wc * wageMulOf(st, b.sec) * 0.5; // yarım günlük ekip mesaisi (atılan bayat ürün ayrıca zarar yazılır)
    case 'galeri': return 0;
    case 'lojistik': return s.C * 0.015 * (1 + 0.5 * (b.lvl - 1)) * capexMul(st);
    default: return 0;
  }
}
function mechDo(st, b) { // eylemi uygular; true ya da hata metni döner
  const M = MECH[b.sec]; if (!M) return 'Bu sektörde özel eylem yok.';
  const m = mxOf(b), cost = mechCost(st, b);
  if (cost > 0 && st.cash < cost) return 'Nakit yetmiyor (' + money(cost) + ').';
  switch (b.sec) {
    case 'kafe': if (m.l >= 0.95) return 'Müdavimler zaten tam.'; xItem(st, -cost, 'mech'); m.l = Math.min(1, m.l + 0.15); break;
    case 'market': { if (m.f >= 0.99) return 'Raflar zaten taze.'; const lost = Math.max(0, b.stock) * 0.25 * (1 - m.f); b.stock -= lost; xItem(st, -cost, 'mech'); xBook(st, -lost * branchUnit(st, b), 'mech'); m.f = 1; break; }
    case 'galeri': { if (b.stock < 0.05 || m.a < 5) return 'Eski araç yok.'; const q = b.stock * 0.4, v = q * branchUnit(st, b); b.stock -= q; st.cash += v * 0.85; xBook(st, -v * 0.15, 'mech'); m.a *= 0.5; break; } // stok varlıktır: nakde döner, yalnızca %15 iskonto zarar yazılır
    case 'lojistik': if (m.w < 0.05) return 'Filo zaten bakımlı.'; xItem(st, -cost, 'mech'); m.w = 0; break;
  }
  return true;
}
// arayüz için gösterge özeti: değer (0–1, yüksek iyi), metin ve etkisi
function mechInfo(st, b) {
  const M = MECH[b.sec]; if (!M) return null;
  switch (b.sec) {
    case 'kafe': { const l = mxVal(b, 'l', 0.4); return { v: l, val: '%' + Math.round(l * 100), fx: 'talep ' + pctSign(mechDemand(b) - 1) }; }
    case 'market': { const f = mxVal(b, 'f', 1); return { v: f, val: '%' + Math.round(f * 100), fx: f < 0.99 ? 'fire ×' + (1 + 2 * (1 - f)).toFixed(1) + ' · talep ' + pctSign(mechDemand(b) - 1) : 'fire normal' }; }
    case 'galeri': { const a = mxVal(b, 'a', 0); return { v: 1 - Math.min(1, a / 120), val: Math.round(a) + ' gün', fx: a > MX_GALERI_FREE ? 'satış ' + pctSign(mechDemand(b) - 1) : 'vitrin yeni' }; }
    case 'lojistik': { const w = mxVal(b, 'w', 0); return { v: 1 - w, val: '%' + Math.round(w * 100), fx: w > 0.01 ? 'kapasite ' + pctSign(mechCap(b) - 1) + ' · maliyet ' + pctSign(mechUnit(b) - 1) : 'filo yeni' }; }
  }
  return null;
}
const pctSign = (x) => (x >= 0 ? '+' : '−') + '%' + Math.round(Math.abs(x) * 100);
