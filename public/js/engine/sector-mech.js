'use strict';
// engine/sector-mech.js — Sektöre özgü canlı göstergeler: her sektörün her gün değişen, oyuncunun davranışına tepki veren bir şube göstergesi var.

// Strateji kolları (SEC_LEVERS) bir kez seçilen sabit çarpanlardır. Buradaki göstergeler ise her gün değişir: talebi,
// kapasiteyi, birim maliyeti ya da fireyi etkiler ve şube kartında bir eylem düğmesiyle yönetilir. Eylemi otomatik yapan
// çalışan, o işten sorumlu otomasyon açıksa devreye girer (otomasyon her zaman isteğe bağlı kalır).
// Durum şubede b.mx alanında tutulur; eski kayıtlarda yoksa ilk gün varsayılanla başlar (kayıt sürümü değişmez).
// Her sektör tanımı: init (başlangıç durumu), good (0–1, yüksek iyi), val (gösterilen değer), tick (günlük güncelleme),
// dem / cap / unit / spoil (motor çarpanları), need (eylem gerekli mi), cost, run (eylem), fx (etkinin kısa metni).
// tick bağlamı c: d talep · cap kapasite · sold satış · load = d/cap · util = sold/cap · out stoksuz kalan pay · q kuyruk payı · pr fiyat/referans
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const pctSign = (x) => (x >= 0 ? '+' : '−') + '%' + Math.round(Math.abs(x) * 100);
const pct0 = (x) => '%' + Math.round(x * 100);
const mxWages = (st, b, days) => wagesOf(st, b) * days; // eylem maliyeti: ekip maaşı cinsinden
const mxCapex = (st, b, k) => SEC[b.sec].C * k * (1 + 0.5 * (b.lvl - 1)) * capexMul(st); // eylem maliyeti: açılış maliyeti cinsinden
const mxKafeTarget = (pr) => clamp01(0.5 + 1.5 * (1.1 - pr)); // müdavimlerin fiyata göre yerleştiği seviye
const mxTurTarget = (m, load, out, pr) => clamp01(0.9 - 0.6 * Math.max(0, load - 0.9) - 0.5 * out - 0.2 * Math.max(0, pr - 1.3) - Math.min(0.3, (m.age || 0) / 1200));
const MX_KAFE_GAIN = 0.03, MX_MARKET_DAYS = 4, MX_GALERI_FREE = 30, MX_LOJ_WEAR = 0.006, MX_TEL_STEP = 0.15, MX_TEL_MAX = 4;
const MECH = {
  // ---- perakende ----
  bufe: {
    icon: '🧊', name: 'Soğutucu', init: () => ({ c: 1 }), good: m => m.c, val: m => pct0(m.c),
    txt: 'İçecek dolabı ve dondurucu zamanla eskir: verim düştükçe ürünler daha çabuk bozulur (fire 3 katına kadar), soğuk içecek satışı azalır. Bakım dolabı yeniler.',
    tick: (st, b, m) => { m.c = clamp01(m.c - 1 / 150); },
    dem: m => 0.92 + 0.08 * m.c, spoil: m => ({ mul: 1 + 2 * (1 - m.c), add: 0 }),
    need: m => m.c < 0.45, cost: (st, b) => mxCapex(st, b, 0.04), run: (st, b, m) => { if (m.c > 0.95) return 'Soğutucu zaten yeni.'; m.c = 1; },
    fx: m => 'fire ×' + (1 + 2 * (1 - m.c)).toFixed(1),
    act: { label: '🔧 Soğutucu bakımı', desc: 'Dolap yenilenir', auto: 'autoStock', autoWhy: 'stok sorumlusu soğutucuyu bakıma aldı' },
  },
  kafe: {
    icon: '💛', name: 'Müdavimler', init: () => ({ l: 0.4 }), good: m => m.l, val: m => pct0(m.l),
    txt: 'Uygun fiyat ve aksamayan servis müdavim kazandırır; müdavimler talebi %15\'e kadar artırır. Pahalılık, stoksuzluk ve kuyruk onları kaçırır. Fiyatı kısa vadeli kâr için yükseltmek müdavimleri yavaş yavaş eritir.',
    tick: (st, b, m, c) => { const target = mxKafeTarget(c.pr); m.l = clamp01(m.l + MX_KAFE_GAIN * (target - m.l) - 0.1 * c.out - 0.03 * c.q); },
    dem: m => 0.9 + 0.25 * m.l, ss: (m, pr, q) => 0.9 + 0.25 * clamp01(mxKafeTarget(pr) - q),
    need: m => m.l < 0.25, cost: (st, b) => Math.max(0, (b.last ? b.last.rev : 0) * 0.5), run: (st, b, m) => { if (m.l >= 0.95) return 'Müdavimler zaten tam.'; m.l = Math.min(1, m.l + 0.15); },
    act: { label: '🎟️ Müdavim günü', desc: 'Yarım günlük ciro · müdavim +%15', auto: 'autoPrice', autoWhy: 'müdür müdavim günü düzenledi' },
  },
  market: {
    icon: '🥬', name: 'Raf tazeliği', init: () => ({ f: 1 }), good: m => m.f, val: m => pct0(m.f),
    txt: 'Rafta 4 günden fazla stok bekletmek ürünleri bayatlatır: fire 3 katına kadar çıkar, müşteri azalır. Sık ve az stok almak rafı taze tutar.',
    tick: (st, b, m) => { const ds = b.avgSales > 0 ? b.stock / b.avgSales : 0; m.f = clamp01(ds > MX_MARKET_DAYS ? m.f - Math.min(0.08, 0.02 * (ds - MX_MARKET_DAYS)) : m.f + 0.05); },
    dem: m => 0.9 + 0.1 * m.f, spoil: m => ({ mul: 1 + 2 * (1 - m.f), add: 0 }),
    need: m => m.f < 0.6, cost: (st, b) => SEC[b.sec].Wc * wageMulOf(st, b.sec) * 0.5,
    run: (st, b, m) => { if (m.f >= 0.99) return 'Raflar zaten taze.'; const lost = Math.max(0, b.stock) * 0.25 * (1 - m.f); b.stock -= lost; xBook(st, -lost * branchUnit(st, b), 'mech'); m.f = 1; },
    fx: m => m.f < 0.99 ? 'fire ×' + (1 + 2 * (1 - m.f)).toFixed(1) : 'fire normal',
    act: { label: '🧹 Reyonu tazele', desc: 'Yarım günlük mesai · bayat ürünler atılır · raf tazeliği %100', auto: 'autoStock', autoWhy: 'stok sorumlusu reyonu tazeledi' },
  },
  restoran: {
    icon: '👨‍🍳', name: 'Mutfak kondisyonu', init: () => ({ k: 1 }), good: m => m.k, val: m => pct0(m.k),
    txt: 'Mutfak sürekli kapasitenin %85\'inden fazla çalışırsa aşçılar yorulur: yemek kalitesi düşer, talep %15\'e kadar azalır. Sakin günlerde toparlanır; ek vardiya hemen dinlendirir.',
    tick: (st, b, m, c) => { m.k = clamp01(c.load > 0.85 ? m.k - Math.min(0.04, 0.2 * (c.load - 0.85)) : m.k + 0.02); },
    dem: m => 0.85 + 0.15 * m.k, ss: (m, pr, q) => 0.85 + 0.15 * clamp01(1 - 5 * q), // kuyruk varsa mutfak yorulmaya devam eder
    need: m => m.k < 0.5, cost: (st, b) => mxWages(st, b, 2), run: (st, b, m) => { if (m.k > 0.95) return 'Mutfak zaten dinlenmiş.'; m.k = 1; },
    act: { label: '🍳 Ek vardiya', desc: 'İki günlük ekip maaşı · mutfak dinlenir', auto: 'autoStaff', autoWhy: 'müdür mutfağa ek vardiya getirdi' },
  },
  butik: {
    icon: '👗', name: 'Koleksiyon tazeliği', init: () => ({ t: 0.8 }), good: m => m.t, val: m => pct0(m.t),
    txt: 'Moda eskir: koleksiyon her gün biraz modası geçmiş hâle gelir, talep %20\'ye kadar düşer. Yeni koleksiyon vitrini yeniler ve talebi %5 artırır.',
    tick: (st, b, m) => { m.t = clamp01(m.t - 1 / 120); },
    dem: m => 0.8 + 0.25 * m.t,
    need: m => m.t < 0.35, cost: (st, b) => mxCapex(st, b, 0.03), run: (st, b, m) => { if (m.t > 0.95) return 'Koleksiyon zaten yeni.'; m.t = 1; },
    act: { label: '✨ Yeni koleksiyon', desc: 'Vitrin yenilenir', auto: 'autoStock', autoWhy: 'stok sorumlusu yeni koleksiyonu getirdi' },
  },
  galeri: {
    icon: '📅', name: 'Araç stoğu yaşı', init: () => ({ a: 0 }), good: m => 1 - Math.min(1, m.a / 120), val: m => Math.round(m.a) + ' gün',
    txt: 'Galeride bekleyen araç değer kaybeder ve vitrin eskir: 30 günü geçen stok yaşı satışları %30\'a kadar düşürür. Fazla araç alıp bekletmek yerine satış hızına göre al.',
    tick: (st, b, m) => { m.a = b.stock > 0.01 ? m.a + 1 : 0; },
    dem: m => 1 - Math.min(0.3, Math.max(0, m.a - MX_GALERI_FREE) / 200), spoil: m => ({ mul: 1, add: Math.max(0, m.a - MX_GALERI_FREE) * 0.00004 }),
    need: m => m.a > 75, cost: () => 0,
    run: (st, b, m) => { if (b.stock < 0.05 || m.a < 5) return 'Eski araç yok.'; const q = b.stock * 0.4, v = q * branchUnit(st, b); b.stock -= q; st.cash += v * 0.85; xBook(st, -v * 0.15, 'mech'); m.a *= 0.5; }, // stok varlıktır: nakde döner, yalnızca %15 iskonto zarar yazılır
    fx: m => m.a > MX_GALERI_FREE ? 'satış ' + pctSign(-Math.min(0.3, (m.a - MX_GALERI_FREE) / 200)) : 'vitrin yeni',
    act: { label: '🔁 Eski araçları toptancıya ver', desc: 'Stoğun %40\'ı maliyetin %85\'ine satılır · stok yaşı yarıya iner', auto: 'autoStock', autoWhy: 'stok sorumlusu eski araçları toptancıya verdi' },
  },
  // ---- hizmet ----
  lojistik: {
    icon: '🔧', name: 'Filo yıpranması', init: () => ({ w: 0 }), good: m => 1 - m.w, val: m => pct0(m.w),
    txt: 'Yoğun çalışan araçlar yıpranır: yıpranma kapasiteyi %35\'e kadar düşürür, yakıt ve onarım maliyetini %25\'e kadar artırır. Bakım parayla yapılır ama filoyu yeniler.',
    tick: (st, b, m, c) => { m.w = Math.min(1, m.w + MX_LOJ_WEAR * c.util); },
    cap: m => 1 - 0.35 * m.w, unit: m => 1 + 0.25 * m.w,
    need: m => m.w > 0.35, cost: (st, b) => mxCapex(st, b, 0.008), run: (st, b, m) => { if (m.w < 0.05) return 'Filo zaten bakımlı.'; m.w = 0; },
    fx: m => m.w > 0.01 ? 'kapasite ' + pctSign(-0.35 * m.w) + ' · maliyet ' + pctSign(0.25 * m.w) : 'filo yeni',
    act: { label: '🛠️ Filo bakımı', desc: 'Yıpranma sıfırlanır', auto: 'autoStaff', autoWhy: 'müdür filoyu bakıma aldı' },
  },
  saglik: {
    icon: '🧑‍⚕️', name: 'Hekim enerjisi', init: () => ({ e: 1 }), good: m => m.e, val: m => pct0(m.e),
    txt: 'Kuyruk büyüdükçe hekimler tükenir: raporlar ve izinler kapasiteyi %30\'a kadar düşürür. Yeterli kadroyla toparlanırlar; takviye hekim hemen rahatlatır.',
    tick: (st, b, m, c) => { m.e = clamp01(c.q > 0.01 || c.load > 0.95 ? m.e - 0.01 - 0.1 * c.q : m.e + 0.02); },
    cap: m => 0.7 + 0.3 * m.e,
    need: m => m.e < 0.5, cost: (st, b) => mxWages(st, b, 3), run: (st, b, m) => { if (m.e > 0.95) return 'Hekimler zaten dinç.'; m.e = 1; },
    fx: m => 'kapasite ' + pctSign(-0.3 * (1 - m.e)),
    act: { label: '🩺 Takviye hekim', desc: 'Üç günlük ekip maaşı · hekimler dinlenir', auto: 'autoStaff', autoWhy: 'müdür takviye hekim getirdi' },
  },
  turizm: {
    icon: '⭐', name: 'Konuk puanı', init: () => ({ r: 0.7 }), good: m => m.r, val: m => (m.r * 10).toFixed(1) + '/10',
    txt: 'Konuk yorumları yavaş değişir ama talebi güçlü etkiler (−%15 … +%10). Aşırı doluluk, eksik hizmet ve pahalılık puanı düşürür; odalar da zamanla eskir. Oda yenileme puanı hızla yükseltir.',
    tick: (st, b, m, c) => { m.age = (m.age || 0) + 1; const target = mxTurTarget(m, c.load, c.out, c.pr); m.r = clamp01(m.r + 0.01 * (target - m.r)); },
    dem: m => 0.85 + 0.25 * m.r, ss: (m, pr, q) => 0.85 + 0.25 * mxTurTarget(m, 1 + q, 0, pr),
    need: m => m.r < 0.55, cost: (st, b) => mxCapex(st, b, 0.03), run: (st, b, m) => { if (m.r > 0.9 && !(m.age > 120)) return 'Odalar zaten yeni.'; m.r = Math.min(1, m.r + 0.2); m.age = 0; },
    act: { label: '🛏️ Oda yenileme', desc: 'Puan +2 · odaların yaşı sıfırlanır', auto: 'autoStaff', autoWhy: 'müdür odaları yeniletti' },
  },
  // ---- üretim ----
  tekstil: {
    icon: '📋', name: 'Sipariş defteri', init: () => ({ o: 0.5 }), good: m => m.o, val: m => pct0(m.o),
    txt: 'Zamanında teslim eden atölyenin sipariş defteri dolar (talep %10\'a kadar artar); stoksuz kalıp teslimatı kaçırmak siparişleri iptal ettirir. Fuar yeni alıcı getirir.',
    tick: (st, b, m, c) => { m.o = clamp01(c.out > 0.01 ? m.o - 0.15 * c.out - 0.02 : m.o + 0.004); },
    dem: m => 0.85 + 0.25 * m.o,
    need: m => m.o < 0.3, cost: (st, b) => mxCapex(st, b, 0.02), run: (st, b, m) => { if (m.o > 0.95) return 'Sipariş defteri dolu.'; m.o = Math.min(1, m.o + 0.3); },
    act: { label: '🎪 Fuara katıl', desc: 'Sipariş defteri +%30', auto: 'autoPrice', autoWhy: 'müdür fuardan yeni sipariş topladı' },
  },
  gidauretim: {
    icon: '🧪', name: 'Hijyen skoru', init: () => ({ h: 1 }), good: m => m.h, val: m => pct0(m.h),
    txt: 'Fabrikada hijyen her gün ve yoğun üretimde daha hızlı düşer. %30\'un altında ürün geri çağırma riski doğar: şube itibarı ve talebi sert düşer. Denetim skoru yeniler.',
    tick: (st, b, m, c) => {
      m.h = clamp01(m.h - 0.003 - 0.004 * c.util);
      if (m.h < 0.3 && hashNoise(st.seed, st.day, 7700 + b.id) > 0.85) { b.pop = Math.max(0.3, b.pop - 0.25); m.h = Math.min(1, m.h + 0.2); log(st, '🧪 Gıda Üretimi #' + b.id + ': hijyen eksiği yüzünden bir parti geri çağrıldı, itibar düştü.', 'bad'); }
    },
    dem: m => 0.95 + 0.05 * m.h,
    need: m => m.h < 0.4, cost: (st, b) => mxCapex(st, b, 0.008), run: (st, b, m) => { if (m.h > 0.95) return 'Hijyen zaten tam.'; m.h = 1; },
    fx: m => m.h < 0.3 ? 'geri çağırma riski!' : 'talep ' + pctSign(-0.05 * (1 - m.h)),
    act: { label: '🧽 Hijyen denetimi', desc: 'Skor %100', auto: 'autoStaff', autoWhy: 'müdür hijyen denetimi yaptırdı' },
  },
  insaat: {
    icon: '⏱️', name: 'Proje takvimi', init: () => ({ g: 0 }), good: m => 1 - m.g, val: m => m.g < 0.02 ? 'zamanında' : pct0(m.g) + ' gecikme',
    txt: 'Malzeme bitince ya da ekip yetmeyince şantiye gecikir: gecikme cezası birim maliyeti %20\'ye kadar artırır, işveren güveni azalır (talep −%15). Takvime dönünce gecikme yavaşça erir; gece vardiyası hızla kapatır.',
    tick: (st, b, m, c) => { m.g = clamp01(c.out > 0.01 || c.q > 0.01 ? m.g + 0.06 * c.out + 0.03 * c.q : m.g - 0.01); },
    dem: m => 1 - 0.15 * m.g, unit: m => 1 + 0.2 * m.g, ss: (m, pr, q) => 1 - 0.15 * clamp01(3 * q),
    need: m => m.g > 0.4, cost: (st, b) => mxWages(st, b, 3), run: (st, b, m) => { if (m.g < 0.05) return 'Proje zaten takviminde.'; m.g = Math.max(0, m.g - 0.5); },
    fx: m => m.g > 0.01 ? 'maliyet ' + pctSign(0.2 * m.g) + ' · talep ' + pctSign(-0.15 * m.g) : 'takvimde',
    act: { label: '🌙 Gece vardiyası', desc: 'Üç günlük ekip maaşı · gecikme −%50', auto: 'autoStaff', autoWhy: 'müdür şantiyeye gece vardiyası koydu' },
  },
  // ---- altyapı ----
  tekno: {
    icon: '🐞', name: 'Teknik borç', init: () => ({ t: 0 }), good: m => 1 - m.t, val: m => pct0(m.t),
    txt: 'Ürün büyüdükçe aceleyle yazılan kod birikir: teknik borç destek yükünü artırır, kapasiteyi %15\'e, talebi %5\'e kadar düşürür. Yeniden yapılandırma sprinti borcu kapatır.',
    tick: (st, b, m, c) => { m.t = clamp01(m.t + 0.0005 + 0.003 * c.util); },
    dem: m => 1 - 0.05 * m.t, cap: m => 1 - 0.15 * m.t,
    need: m => m.t > 0.45, cost: (st, b) => mxWages(st, b, 1), run: (st, b, m) => { if (m.t < 0.05) return 'Kod zaten temiz.'; m.t = 0; },
    fx: m => 'kapasite ' + pctSign(-0.15 * m.t) + ' · talep ' + pctSign(-0.05 * m.t),
    act: { label: '🧹 Yeniden yapılandırma', desc: 'Bir günlük ekip maaşı · teknik borç sıfırlanır', auto: 'autoStaff', autoWhy: 'müdür yeniden yapılandırma sprinti başlattı' },
  },
  enerji: {
    icon: '⚙️', name: 'Santral verimi', init: () => ({ e: 1, down: 0 }), good: m => m.e, val: m => m.down > 0 ? 'revizyonda (' + m.down + ' gün)' : pct0(m.e),
    txt: 'Santral ürettikçe verimi düşer: aynı MWh için daha çok yakıt yakar (birim maliyet %30\'a kadar artar). Revizyon verimi yeniler ama santrali 3 gün neredeyse durdurur (kapasite −%80); zamanlaması senin kararın.',
    tick: (st, b, m, c) => { if (m.down > 0) { m.down--; return; } m.e = clamp01(m.e - 0.004 * c.util); },
    unit: m => 1 + 0.3 * (1 - m.e), cap: m => (m.down > 0 ? 0.2 : 1),
    need: m => m.e < 0.5 && !(m.down > 0), cost: (st, b) => mxCapex(st, b, 0.005), run: (st, b, m) => { if (m.down > 0) return 'Santral zaten revizyonda.'; if (m.e > 0.95) return 'Verim zaten tam.'; m.e = 1; m.down = 3; },
    fx: m => m.down > 0 ? 'kapasite −%80' : 'maliyet ' + pctSign(0.3 * (1 - m.e)),
    act: { label: '🔩 Revizyon', desc: 'Verim %100 · 3 gün düşük üretim', auto: 'autoStaff', autoWhy: 'müdür santrali revizyona aldı' },
  },
  medya: {
    icon: '📺', name: 'Reyting', init: () => ({ r: 0.5 }), good: m => m.r, val: m => pct0(m.r),
    txt: 'Reyting her gün dalgalanır ve programlar eskidikçe yavaş yavaş düşer. Reklam talebi reytingle −%20 … +%20 değişir. Yeni sezon reytingi sıçratır ama pahalıdır; ne zaman yatırım yapacağın senin kararın.',
    tick: (st, b, m) => { m.r = clamp01(m.r - 0.003 + 0.02 * hashNoise(st.seed, st.day, 8800 + b.id)); },
    dem: m => 0.8 + 0.4 * m.r,
    need: m => m.r < 0.3, cost: (st, b) => mxCapex(st, b, 0.02), run: (st, b, m) => { if (m.r > 0.9) return 'Reyting zaten zirvede.'; m.r = Math.min(1, m.r + 0.3); },
    act: { label: '🎬 Yeni sezon', desc: 'Reyting +%30', auto: 'autoPrice', autoWhy: 'müdür yeni sezonu yayına aldı' },
  },
  telekom: {
    icon: '📶', name: 'Şebeke yükü', init: () => ({ c: 0, k: 0 }), good: m => 1 - m.c, val: m => pct0(m.c) + (m.k ? ' · ' + m.k + ' ek istasyon' : ''),
    txt: 'Şebeke kapasitesinin %85\'inden fazla kullanılırsa hatlar tıkanır ve aboneler kaçar (talep %25\'e kadar düşer). Baz istasyonu kalıcı olarak kapasiteyi %15 artırır (en çok 4).',
    tick: (st, b, m, c) => { m.c = clamp01(m.c + 0.05 * (c.load - 0.85)); },
    dem: m => 1 - 0.25 * m.c, ss: (m, pr, q) => 1 - 0.25 * clamp01(4 * q), cap: m => 1 + MX_TEL_STEP * (m.k || 0),
    need: m => m.c > 0.4 && (m.k || 0) < MX_TEL_MAX, cost: (st, b) => mxCapex(st, b, 0.06),
    run: (st, b, m) => { if ((m.k || 0) >= MX_TEL_MAX) return 'Bütün baz istasyonları kurulu.'; m.k = (m.k || 0) + 1; },
    fx: m => 'talep ' + pctSign(-0.25 * m.c) + (m.k ? ' · kapasite ' + pctSign(MX_TEL_STEP * m.k) : ''),
    act: { label: '🗼 Baz istasyonu kur', desc: 'Kalıcı kapasite +%15', auto: 'autoStaff', autoWhy: 'müdür yeni baz istasyonu kurdu' },
  },
};
// Motor çarpanları sıcak yolda (talep, kapasite, birim maliyet her gün defalarca çağrılır) hesaplanmaz: gösterge her
// değiştiğinde (mechTick, eylem, galeri alımı) bir kez hesaplanıp göstergenin kayda yazılmayan _c alanında tutulur.
function mxCalc(M, m) {
  const c = { d: M.dem ? M.dem(m) : 1, c: M.cap ? M.cap(m) : 1, u: M.unit ? M.unit(m) : 1, s: M.spoil ? M.spoil(m) : null };
  if (Object.isFrozen(m)) return c;
  Object.defineProperty(m, '_c', { value: c, writable: true, configurable: true, enumerable: false });
  return c;
}
const mxDirty = (m) => { if (m && m._c) m._c = null; };
const MX_ONE = Object.freeze({ d: 1, c: 1, u: 1, s: null });
for (const k in MECH) { const M = MECH[k]; M.def = Object.freeze(M.init()); M.defC = mxCalc(M, M.def); } // b.mx olmayan (sahte ya da eski) şubeler için varsayılan
const mxOf = (b) => (b.mx || (MECH[b.sec] ? (b.mx = MECH[b.sec].init()) : null));
const mxRead = (b) => b.mx || MECH[b.sec].def;
const mxC = (b) => { const M = MECH[b.sec]; if (!M) return MX_ONE; const m = b.mx; return !m ? M.defC : (m._c || mxCalc(M, m)); };
function mechDemand(b) { return mxC(b).d; }
function mechCap(b) { return mxC(b).c; }
function mechUnit(b) { return mxC(b).u; }
// v25: göstergenin fiyat oranı (pr) ve kuyruk payında (q) uzun vadede yerleşeceği talep çarpanı; müdür stratejisi (managerPlan) bunu hesaba katar.
// ss tanımı olan sektörler fiyata ya da kuyruğa bağlıdır (kafe, restoran, turizm, inşaat, telekom); ötekiler bugünkü değerinde kalır.
function mechDemandSS(b, pr, q) { const M = MECH[b.sec]; return M && M.ss ? M.ss(mxRead(b), pr, q) : mxC(b).d; } // ss doğrudan talep çarpanını verir
// müdürün fiyat/ekip taramasında (sıcak yol) döngü dışında bir kez alınır: fiyata ya da kuyruğa bağlı değilse null
const mechSS = (b) => { const M = MECH[b.sec]; return M && M.ss ? M.ss : null; };
function mechSpoil(b) { return mxC(b).s; }
function mechBuy(b, q) { // galeri: yeni araçlar stok yaşını düşürür (ağırlıklı ortalama)
  if (b.sec !== 'galeri' || !(q > 0)) return;
  const m = mxOf(b); m.a = b.stock + q > 0 ? m.a * Math.max(0, b.stock) / (b.stock + q) : 0; mxDirty(m);
}
// günlük gösterge güncellemesi (simDay şube döngüsünde satıştan sonra)
function mechTick(st, b, d, cap, sold) {
  const M = MECH[b.sec]; if (!M) return;
  const m = mxOf(b), served = Math.min(d, cap);
  const c = { d, cap, sold, load: cap > 0 ? d / cap : 0, util: cap > 0 ? Math.min(1, sold / cap) : 0, out: d > 0 ? Math.max(0, served - sold) / d : 0, q: d > 0 ? Math.max(0, d - cap) / d : 0, pr: b.price / refPrice(st, b.sec) };
  M.tick(st, b, m, c); mxDirty(m);
  // sorumlu otomasyon açıksa eylemi çalışan yapar (eşikte, parası varsa)
  const A = M.act;
  if (b[A.auto] && M.need(m) && st.cash > mechCost(st, b) * 3) { const r = mechDo(st, b); if (r === true) { b.mxAuto = st.day; log(st, M.icon + ' #' + b.id + ': ' + A.autoWhy + '.', 'good'); } }
}
const mechNeed = (st, b) => { const M = MECH[b.sec]; return !!(M && M.need(mxRead(b))); };
const mechCost = (st, b) => { const M = MECH[b.sec]; return M ? Math.max(0, M.cost(st, b)) : 0; };
function mechDo(st, b) { // eylemi uygular; true ya da hata metni döner
  const M = MECH[b.sec]; if (!M) return 'Bu sektörde özel eylem yok.';
  const m = mxOf(b), cost = mechCost(st, b);
  if (cost > 0 && st.cash < cost) return 'Nakit yetmiyor (' + money(cost) + ').';
  const r = M.run(st, b, m); if (typeof r === 'string') return r;
  mxDirty(m);
  if (cost > 0) xItem(st, -cost, 'mech');
  return true;
}
// arayüz için gösterge özeti: v (0–1, yüksek iyi), gösterilen değer ve etkisi
function mechInfo(st, b) {
  const M = MECH[b.sec]; if (!M) return null;
  const m = mxRead(b), parts = [];
  if (M.fx) parts.push(M.fx(m));
  else { const dm = mechDemand(b) - 1, cp = mechCap(b) - 1; if (M.dem) parts.push('talep ' + pctSign(dm)); if (M.cap && Math.abs(cp) > 0.005) parts.push('kapasite ' + pctSign(cp)); }
  return { v: clamp01(M.good(m)), val: M.val(m), fx: parts.join(' · ') };
}
