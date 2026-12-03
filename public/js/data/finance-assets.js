'use strict';
// data/finance-assets.js — Kredi süreleri, prestij perkleri, kulis haberleri, hisseler, gayrimenkul, koleksiyon ve vergi dilimleri.

// ---- finans ----
const LOAN_TERMS = [{ days: 30, rate: 0.06 }, { days: 90, rate: 0.15 }, { days: 180, rate: 0.28 }];
const TAX_PERIOD = 30, LOAN_MISS_DAYS = 5, CALM_DAYS_PER_HEART = 90;
const RIVAL_PREFIX = ['Yıldız', 'Anadolu', 'Kuzey', 'Mavi', 'Altın', 'Doğa', 'Merkez', 'Yeni Nesil', 'Boğaz', 'Ege'];
const RIVAL_SUFFIX = ['Ltd.', 'A.Ş.', 'Grubu', 'Ticaret'];

// ---- prestij: Kurucu Vizyonu perkleri (ayrı kayıtta durur, her yeni kuruluşta uygulanır) ----
const PERKS = [
  { id: 'capital', icon: '💰', name: 'Başlangıç Sermayesi', desc: 'Başlangıç nakdi seviye başına +150 Bin ₺', max: 5, cost: l => 2 + l },
  { id: 'mgr', icon: '🧑‍💼', name: 'Yetenek Ağı', desc: 'Stok sorumlusu, müdür ve direktör maaşı seviye başına −%10', max: 5, cost: l => 2 + l },
  { id: 'heart', icon: '❤', name: 'Sarsılmaz Güven', desc: 'Seviye başına +1 kalp', max: 2, cost: l => 5 + 3 * l },
  { id: 'demand', icon: '📣', name: 'Marka Mirası', desc: 'Tüm talep seviye başına +%5', max: 5, cost: l => 3 + l },
  { id: 'supply', icon: '📦', name: 'Tedarik Ağı', desc: 'Ürün maliyeti seviye başına −%4', max: 5, cost: l => 3 + l },
  { id: 'bank', icon: '🏦', name: 'Banka İlişkileri', desc: 'Kredi faizi seviye başına −%20; banka ilk günden açık', max: 3, cost: l => 2 + 2 * l },
];
const pk = (st, id) => (st.perks && st.perks[id]) || 0;
function emptyMeta() { return { v: 1, vision: 0, total: 0, prestiges: 0, perks: {} }; }
function visionFor(st) {
  if (!st.won) return 0;
  const base = Math.floor(10 * Math.sqrt(st.peak / WIN_NW)) + Math.max(0, Math.floor((1500 - (st.wonDay || st.day)) / 150));
  // v14: her başarım +1 🔮; 10 ve 100 milyar rütbeleri vizyonu %25 / %50 artırır
  return Math.floor((base + achCount(st)) * (1 + luxSum(st, 'vision')) * (1 + 0.25 * Math.max(0, curRank(st) - 4)));
}
function buyPerk(meta, id) {
  const p = PERKS.find(x => x.id === id); if (!p) return 'Bilinmeyen perk.';
  const l = meta.perks[id] || 0;
  if (l >= p.max) return 'En üst seviyede.';
  if (meta.vision < p.cost(l)) return 'Yeterli Kurucu Vizyonu yok.';
  meta.vision -= p.cost(l); meta.perks[id] = l + 1;
  return true;
}

// ---- olay öncesi kulis haberleri (haber bandında birkaç gün önceden görünür) ----
const EVENT_HINTS = {
  'Ekonomik durgunluk': 'Ekonomistler tüketici güveninde sert düşüş bekliyor',
  'Turizm sezonu': 'Otel rezervasyonları rekor seviyede: turizm sezonu kapıda',
  'Kahve fiyatları': 'Brezilya\'da kuraklık: kahve vadeli işlemleri hareketlendi',
  'Akaryakıt zammı': 'Petrol fiyatları tırmanıyor, pompaya zam yolda',
  'Teknoloji fuarı': 'Dev teknoloji fuarının tarihi açıklandı, yazılım hisseleri radarda',
  'Soğuk kış': 'Meteoroloji uyarıyor: sert bir kış geliyor, enerji hisselerine dikkat',
  'Kredi kampanyası': 'Bankaların taşıt kredisi faizlerini indirmesi bekleniyor',
  'Okullar açıldı': 'Okulların açılmasına günler kaldı, perakendede hareketlilik bekleniyor',
  'Enflasyon': 'Analistler: enflasyon verisi beklentinin üstünde gelebilir',
  'Gıda denetimi': 'Bakanlık gıda işletmelerinde kapsamlı denetim hazırlığında',
};

// ---- borsa: hisseler (fiyat günlük dalgalanır, olaylara ve analist söylentilerine tepki verir) ----
// vol: günlük oynaklık · drift: uzun vadeli günlük büyüme · div: 30 günde bir fiyatın yüzde kaçı temettü · secs: bağlı sektörler
const STOCKS = [
  { id: 'TKNO', name: 'Anadolu Teknoloji', icon: '💻', p: 120, vol: 0.032, drift: 0.0009, div: 0.002, secs: ['tekno'], beta: 1.3 },
  { id: 'ENRJ', name: 'Boğaz Enerji', icon: '⚡', p: 80, vol: 0.024, drift: 0.0006, div: 0.012, secs: ['enerji'], beta: 0.8 },
  { id: 'BANK', name: 'Kuzey Bankası', icon: '🏦', p: 45, vol: 0.02, drift: 0.0005, div: 0.015, secs: null, beta: 1.2 },
  { id: 'GIDA', name: 'Ege Gıda', icon: '🍞', p: 60, vol: 0.014, drift: 0.0004, div: 0.01, secs: ['bufe', 'kafe', 'market', 'restoran'], beta: 0.5 },
  { id: 'PERK', name: 'Mavi Perakende', icon: '🛒', p: 35, vol: 0.022, drift: 0.0005, div: 0.008, secs: ['market', 'butik'], beta: 1 },
  { id: 'OTOM', name: 'Yıldız Otomotiv', icon: '🚗', p: 150, vol: 0.028, drift: 0.0006, div: 0.006, secs: ['galeri'], beta: 1.1 },
  { id: 'LOJS', name: 'Doğu Lojistik', icon: '🚚', p: 70, vol: 0.024, drift: 0.0006, div: 0.007, secs: ['lojistik'], beta: 1 },
  { id: 'GLBX', name: 'Global Tech Inc.', icon: '🌐', p: 900, vol: 0.042, drift: 0.0011, div: 0, secs: ['tekno'], beta: 1.5 },
];
const STK = Object.fromEntries(STOCKS.map(s => [s.id, s]));
const STOCK_FEE = 0.0025, DIV_PERIOD = 30;
const LOAN_VAR_DISC = 0.85; // v19: değişken faizli kredi bugün %15 ucuz başlar, PPK kararlarıyla taksiti değişir
const LOAN_EARLY_FEE = 0.01; // v17: erken kapatma komisyonu (kalan anaparanın %1'i)

// ---- gayrimenkul: günlük kira getirisi, değeri yavaşça artar ----
// v8: brüt kira getirisi (yield), günlük kiracı kaybı olasılığı (loss), yeni kiracı bulma süresi (relet, gün), bakım oranı (maint)
const PROPS = [
  { id: 'dukkan', icon: '🏪', name: 'Cadde Dükkanı', price: 1.2e6, yield: 0.0038, loss: 0.006, relet: 12, maint: 0.0003, rank: 0 },
  { id: 'plaza', icon: '🏢', name: 'Plaza Katı', price: 9e6, yield: 0.0036, loss: 0.004, relet: 20, maint: 0.00025, rank: 1 },
  { id: 'rezidans', icon: '🏘️', name: 'Rezidans Bloğu', price: 35e6, yield: 0.0033, loss: 0.002, relet: 10, maint: 0.0002, rank: 2 },
  { id: 'lojmerkez', icon: '🏭', name: 'Lojistik Merkezi', price: 90e6, yield: 0.0037, loss: 0.003, relet: 30, maint: 0.0002, rank: 2 },
  { id: 'avm', icon: '🏬', name: 'Alışveriş Merkezi (AVM)', price: 300e6, yield: 0.0036, loss: 0.0025, relet: 25, maint: 0.0004, rank: 3 },
];
const PROP = Object.fromEntries(PROPS.map(p => [p.id, p]));
const PROP_MAX = 5, PROP_APPREC = 0.0003, PROP_SELL = 0.92, PROP_TAX = 0.00008; // emlak vergisi ≈ yıllık %3

// ---- Başkanlık Koleksiyonu: lüks varlıklar (kalıcı itibar, unvan, prestij çarpanı) ----
const LUX = [
  { id: 'klasik', icon: '🚘', name: 'Klasik Otomobil Koleksiyonu', price: 5e6, rep: 5, title: 'Koleksiyoner', vision: 0.05 },
  { id: 'yali', icon: '🏯', name: 'Boğaz\'da Tarihi Yalı', price: 40e6, rep: 8, title: 'Boğaz Beyi', vision: 0.1 },
  { id: 'jet', icon: '🛩️', name: 'Özel İş Jeti', price: 120e6, rep: 8, title: 'Jet Sosyete', vision: 0.1 },
  { id: 'sanat', icon: '🖼️', name: 'Sanat Galerisi', price: 250e6, rep: 10, title: 'Sanat Hamisi', vision: 0.15 },
  { id: 'yat', icon: '🛥️', name: 'Süper Yat', price: 500e6, rep: 10, title: 'Deniz Kurdu', vision: 0.15 },
  { id: 'kulup', icon: '⚽', name: 'Süper Lig Futbol Kulübü', price: 1.5e9, rep: 15, title: 'Kulüp Başkanı', vision: 0.3 },
];
const LUXM = Object.fromEntries(LUX.map(l => [l.id, l]));
const LUX_NW = 0.5; // lüks varlıkların net değere sayılan oranı
const luxSum = (st, f) => { let v = 0; for (const x of st.lux || []) v += LUXM[x.id][f]; return v; };
// v15 (Faz 9): kişisel gayrimenkul. Yalnızca 👛 Kişisel Servetle (ya da kişisel konut kredisiyle) alınır; kirası kişisel servete
// akar, değeri yavaşça artar (krizde düşer). Şirket varlığı değildir: şirket kredi limitine, vergisine ve şirket değerine girmez.
const HOMES = [
  { id: 'daire', icon: '🏢', name: 'Şehir Dairesi', price: 3e6, yield: 0.00009, app: 0.00012 },
  { id: 'villa', icon: '🏡', name: 'Sahil Villası', price: 20e6, yield: 0.00008, app: 0.00015 },
  { id: 'rezidans', icon: '🌇', name: 'Rezidans Çatı Katı', price: 80e6, yield: 0.0001, app: 0.00012 },
  { id: 'ciftlik', icon: '🫒', name: 'Ege\'de Zeytin Çiftliği', price: 300e6, yield: 0.00007, app: 0.0002 },
];
const HOMEM = Object.fromEntries(HOMES.map(h => [h.id, h]));
// kişisel konut kredisi: %30 peşinat, kalan %70'e %12 faiz, 360 günde günlük taksit kişisel servetten; 30 gün ödenmezse banka evi %80 değerle satar
const MORT_DOWN = 0.3, MORT_RATE = 0.12, MORT_DAYS = 360, MORT_MISS = 30, HOME_SELL = 0.92, HOME_FORECLOSE = 0.8;
const homesValue = (st) => { let v = 0; for (const h of st.homes || []) v += h.v; return v; };
const personalDebt = (st) => { let d = 0; for (const h of st.homes || []) if (h.debt) d += h.debt.left; return d; };

// ---- çevrimdışı kazanç: gerçek zaman oyun günü değildir; 1 saat = 10 otomatik günün kârı ----
const OFFLINE_MIN_MS = 5 * 60e3, OFFLINE_MAX_MS = 8 * 3600e3, OFFLINE_DAYS_PER_HOUR = 10;

// ---- v4: kademeli kurumlar vergisi (dönem kârına göre dilimler) ----
const TAX_BRACKETS = [[1e6, 0.15], [10e6, 0.2], [100e6, 0.25], [Infinity, 0.3]];
function bracketTax(profit) {
  let tax = 0, lo = 0;
  for (const [hi, r] of TAX_BRACKETS) { if (profit <= lo) break; tax += (Math.min(profit, hi) - lo) * r; lo = hi; }
  return tax;
}


