'use strict';
// data/sectors.js — Sektör tanımları (SECTORS), ekonomik profiller, sektör kaldıraçları (SEC_LEVERS) ve temel sabitler.

// ============================ VERİ ============================
const SECTORS = [
  { id: 'bufe',     name: 'Büfe',       icon: '🍬', unit: 'atıştırmalık', color: '#ff8a65', C: 100e3, P: 25,    U: 12,    E: 1.6 },
  { id: 'kafe',     name: 'Kafe',       icon: '☕', unit: 'kahve',        color: '#bcaaa4', C: 300e3, P: 90,    U: 30,    E: 1.4 },
  { id: 'market',   name: 'Market',     icon: '🛒', unit: 'sepet',        color: '#81c784', C: 800e3, P: 350,   U: 240,   E: 2.0 },
  { id: 'restoran', name: 'Restoran',   icon: '🍽️', unit: 'menü',         color: '#e57373', C: 2e6,   P: 450,   U: 180,   E: 1.5 },
  { id: 'butik',    name: 'Butik',      icon: '👗', unit: 'ürün',         color: '#f06292', C: 5e6,   P: 1500,  U: 600,   E: 1.5 },
  { id: 'galeri',   name: 'Oto Galeri', icon: '🚗', unit: 'araç',         color: '#64b5f6', C: 15e6,  P: 1.4e6, U: 1.2e6, E: 2.2 },
  { id: 'lojistik', name: 'Lojistik',   icon: '🚚', unit: 'teslimat',     color: '#ffb74d', C: 40e6,  P: 900,   U: 450,   E: 1.6 },
  { id: 'tekno',    name: 'Teknoloji',  icon: '💻', unit: 'abonelik',     color: '#4dd0e1', C: 120e6, P: 500,   U: 60,    E: 1.3 },
  { id: 'enerji',   name: 'Enerji',     icon: '⚡', unit: 'MWh',          color: '#fff176', C: 300e6, P: 4000,  U: 2200,  E: 1.7 },
  // v20 (Aşama 5): yeni sektörler
  { id: 'tekstil',    name: 'Tekstil',      icon: '🧵', unit: 'top kumaş',      color: '#ce93d8', C: 1.2e6, P: 2200,  U: 1400,  E: 1.6 },
  { id: 'gidauretim', name: 'Gıda Üretimi', icon: '🏭', unit: 'koli',           color: '#aed581', C: 3e6,   P: 600,   U: 380,   E: 1.8 },
  { id: 'saglik',     name: 'Sağlık',       icon: '🏥', unit: 'muayene',        color: '#80cbc4', C: 10e6,  P: 1800,  U: 500,   E: 1.1 },
  { id: 'turizm',     name: 'Turizm',       icon: '🏨', unit: 'gece konaklama', color: '#4fc3f7', C: 25e6,  P: 4500,  U: 1500,  E: 1.5 },
  { id: 'insaat',     name: 'İnşaat',       icon: '🏗️', unit: 'm²',             color: '#bcaaa4', C: 60e6,  P: 18000, U: 12500, E: 1.9 },
  { id: 'medya',      name: 'Medya',        icon: '📺', unit: 'reklam saati',   color: '#f48fb1', C: 90e6,  P: 9000,  U: 2500,  E: 1.4 },
  { id: 'telekom',    name: 'Telekom',      icon: '📶', unit: 'hat',            color: '#9fa8da', C: 250e6, P: 300,   U: 60,    E: 1.2 },
];
// v8: sektör ekonomik profilleri. Her sektör aynı iskelet formülle ölçeklenir ama hacim, personel yoğunluğu, kira,
// büyüme, risk, bozulma ve açılış rampası sektöre özeldir; böylece her sektörde aynı strateji işlemez.
//  gm: brüt kâr hacmi · wc: personel maliyeti · rr: kira · G: seviye başına büyüme üssü · vol: günlük talep oynaklığı
//  spoil: günlük stok bozulması (taze ürün) · ramp: yeni şubenin tam talebe ulaşma süresi (gün)
const SECTOR_PROFILE = {
  bufe:     { gm: 1.25, wc: 0.7, rr: 0.8, G: 0.8,  vol: 0.04, spoil: 0.02,  ramp: 3,  tag: 'Hızlı nakit · düşük risk · sınırlı büyüme' },
  kafe:     { gm: 1.3,  wc: 1.1, rr: 1.2, G: 0.95, vol: 0.08, spoil: 0.03,  ramp: 7,  tag: 'Sadık müşteri · personel yoğun · taze ürün' },
  market:   { gm: 0.8,  wc: 0.9, rr: 1.0, G: 1.0,  vol: 0.03, spoil: 0.015, ramp: 10, tag: 'İnce marj · yüksek hacim · çok istikrarlı' },
  restoran: { gm: 1.35, wc: 1.4, rr: 1.2, G: 1.0,  vol: 0.1,  spoil: 0.04,  ramp: 10, tag: 'Yüksek marj · kalabalık kadro · çabuk bozulan stok' },
  butik:    { gm: 1.05, wc: 0.8, rr: 1.5, G: 1.05, vol: 0.15, spoil: 0,     ramp: 14, tag: 'Moda riski · pahalı cadde kirası · stok bozulmaz' },
  galeri:   { gm: 0.42, wc: 0.7, rr: 1.0, G: 1.0,  vol: 0.25, spoil: 0,     ramp: 14, tag: 'Az ama büyük satış · çok dalgalı ciro' },
  lojistik: { gm: 1.05, wc: 1.3, rr: 0.7, G: 1.05, vol: 0.05, spoil: 0,     ramp: 20, tag: 'Sözleşmeli istikrar · personel yoğun' },
  tekno:    { gm: 0.95, wc: 1.2, rr: 0.5, G: 1.3,  vol: 0.12, spoil: 0,     ramp: 45, tag: 'Yavaş açılış · seviyeyle katlanan büyüme' },
  enerji:   { gm: 0.5,  wc: 0.5, rr: 0.5, G: 1.0,  vol: 0.02, spoil: 0,     ramp: 60, tag: 'Uzun geri dönüş · neredeyse risksiz nakit' },
  tekstil:    { gm: 0.9,  wc: 1.25, rr: 0.6, G: 1.0,  vol: 0.07, spoil: 0,     ramp: 12, tag: 'Emek yoğun · ihracatçı: kur yükselince fiyatı artar · butiklere kumaş' },
  gidauretim: { gm: 0.9,  wc: 0.9,  rr: 0.7, G: 1.0,  vol: 0.04, spoil: 0.01,  ramp: 15, tag: 'Fabrika · istikrarlı talep · büfe, kafe, market ve restorana tedarik' },
  saglik:     { gm: 1.02, wc: 1.5,  rr: 1.0, G: 1.1,  vol: 0.03, spoil: 0,     ramp: 30, tag: 'Fiyata duyarsız · pahalı uzman kadro · krizlere dayanıklı' },
  turizm:     { gm: 1.12, wc: 1.3,  rr: 1.3, G: 1.05, vol: 0.12, spoil: 0,     ramp: 20, tag: 'Mevsimsel · döviz kazandırır: kur yükselince turist artar' },
  insaat:     { gm: 0.73, wc: 1.1,  rr: 0.3, G: 1.1,  vol: 0.15, spoil: 0,     ramp: 25, tag: 'Büyük projeler · faize ve döngüye çok duyarlı · kendi şube ve mülk maliyetini düşürür' },
  medya:      { gm: 0.88, wc: 1.2,  rr: 0.6, G: 1.2,  vol: 0.08, spoil: 0,     ramp: 30, tag: 'Reklam gelirine bağlı · döngüye duyarlı · kendi reklamın ucuzlar' },
  telekom:    { gm: 0.6,  wc: 0.6,  rr: 0.4, G: 1.15, vol: 0.02, spoil: 0,     ramp: 60, tag: 'Altyapı ağır · abonelikle istikrarlı nakit · teknolojiye hat sağlar' },
};
for (const s of SECTORS) {
  const pf = SECTOR_PROFILE[s.id];
  Object.assign(s, { G: pf.G, vol: pf.vol, spoil: pf.spoil, ramp: pf.ramp, tag: pf.tag });
  s.D  = s.C / 25 * pf.gm / (s.P - s.U); // 1. seviye şubenin taban fiyattaki günlük talebi
  s.K  = s.D / 2;                  // bir satış ekibinin günlük kapasitesi
  s.Wc = s.C / 200 * pf.wc;        // satış ekibi günlük maaşı
  s.Wd = s.Wc * 0.5;               // stok sorumlusu (v10: 0,8 → 0,5; otomasyon gerçek avantaj sağlasın)
  s.Wm = s.Wc * 1.0;               // şube müdürü (v10: 1,8 → 1,0)
  s.R  = s.C / 300 * pf.rr;        // günlük kira
  s.Wdir = s.C / 120;              // sektör direktörü
}
// v8: RNG akışını bozmadan deterministik günlük gürültü (tohum, gün, anahtar) → [-1, 1]
function hashNoise(seed, day, key) {
  let h = (seed | 0) ^ Math.imul(day | 0, 0x9E3779B1) ^ Math.imul(key | 0, 0x85EBCA77);
  h = Math.imul(h ^ (h >>> 16), 0x7FEB352D); h = Math.imul(h ^ (h >>> 15), 0x846CA68B); h ^= h >>> 16;
  return (h >>> 0) / 2147483647.5 - 1;
}
// v24 (Aşama D): sektöre özgü stratejik kollar. Her kol aynı formül iskeletinde farklı bir ödünleşim yaratır:
// demand talep · unit birim maliyet · rent kira · wage satış ekibi maaşı · spoil bozulma · vol günlük oynaklık
// cap ekip kapasitesi · E fiyat duyarlılığı (düşükse müdür fiyatı yükseltebilir) · popT şube itibarının yerleştiği seviye (sadakat)
// İlk seçim (varsayılan) ücretsizdir; değiştirmek şube başına açılış maliyetinin %8'i (tadilat, yeni sözleşmeler) tutar.
const LEVER_FEE = 0.08;
const SEC_LEVERS = {
  bufe: [
    { id: 'konum', icon: '📍', name: 'Konum', txt: 'Büfe yerini seçer: cadde kalabalık ama pahalı ve dalgalı, okul önü fiyata hassas.',
      opts: [
        { id: 'sokak', name: 'Ara sokak', txt: 'Ucuz kira, sakin ve istikrarlı satış.', fx: {} },
        { id: 'cadde', name: 'Ana cadde', txt: 'Talep +%28, kira ×3,5, satış daha dalgalı; kalabalığa yetişmek için ekip gerekir.', fx: { demand: 1.28, rent: 3.5, vol: 2 } },
        { id: 'okul', name: 'Okul / durak önü', txt: 'Talep +%18 ve hızlı satış (ekip kapasitesi +%20), ama müşteri fiyata çok hassas.', fx: { demand: 1.18, cap: 1.2, E: 1.35, rent: 1.2 } },
      ] },
  ],
  kafe: [
    { id: 'kalite', icon: '☕', name: 'Kahve kalitesi', txt: 'Kalite müşteri sadakatini ve fiyat esnekliğini belirler.',
      opts: [
        { id: 'standart', name: 'Standart', txt: 'Dengeli maliyet ve sadakat.', fx: {} },
        { id: 'nitelikli', name: 'Nitelikli çekirdek', txt: 'Birim maliyet +%50; müşteri fiyata az duyarlı, sadakat yüksek (itibar daha yukarıda yerleşir). Fiyatı yükseltmezsen zarar.', fx: { unit: 1.5, E: 0.8, popT: 0.15 } },
        { id: 'ekonomik', name: 'Ekonomik', txt: 'Birim maliyet −%20; müşteri fiyata duyarlı, sadakat düşük.', fx: { unit: 0.8, E: 1.2, popT: -0.15 } },
      ] },
    { id: 'menu', icon: '🥐', name: 'Menü', txt: 'Geniş menü daha çok müşteri çeker ama daha çok bozulur ve emek ister.',
      opts: [
        { id: 'dar', name: 'Sade menü', txt: 'Talep −%8, bozulma −%40.', fx: { demand: 0.92, spoil: 0.6 } },
        { id: 'orta', name: 'Klasik menü', txt: 'Dengeli.', fx: {} },
        { id: 'genis', name: 'Geniş menü', txt: 'Talep +%12, bozulma ×2, ekip maaşı +%15.', fx: { demand: 1.12, spoil: 2, wage: 1.15 } },
      ], def: 1 },
  ],
  market: [
    { id: 'tedarik', icon: '🚛', name: 'Tedarikçi', txt: 'Tek büyük tedarikçi ucuzdur ama aksadığında raflar boşalır; yerel üretici pahalı ama tazedir.',
      opts: [
        { id: 'toptanci', name: 'Toptancılar', txt: 'Dengeli maliyet ve güvenilirlik.', fx: {} },
        { id: 'tek', name: 'Tek büyük tedarikçi', txt: 'Birim maliyet −%6, ama satış ve tedarik çok daha dalgalı.', fx: { unit: 0.94, vol: 5 } },
        { id: 'yerel', name: 'Yerel üretici', txt: 'Birim maliyet +%6; ürün taze (bozulma −%40), sadakat yüksek.', fx: { unit: 1.06, spoil: 0.6, popT: 0.1 } },
      ] },
    { id: 'cesit', icon: '🧺', name: 'Ürün çeşitliliği', txt: 'Çeşit sepeti büyütür ama fire artar.',
      opts: [
        { id: 'dar', name: 'Temel ürünler', txt: 'Talep −%10, fire −%40.', fx: { demand: 0.9, spoil: 0.6 } },
        { id: 'orta', name: 'Standart raf', txt: 'Dengeli.', fx: {} },
        { id: 'genis', name: 'Geniş çeşit', txt: 'Talep +%15, fire ×1,8, kira +%10 (daha büyük alan).', fx: { demand: 1.15, spoil: 1.8, rent: 1.1 } },
      ], def: 1 },
  ],
  galeri: [
    { id: 'stok', icon: '🚗', name: 'Araç portföyü', txt: 'Hangi araçları alıp sattığın marjı ve stok riskini belirler.',
      opts: [
        { id: 'sifir', name: 'Sıfır km bayi', txt: 'Dengeli marj, öngörülebilir satış.', fx: {} },
        { id: 'ikinci', name: 'İkinci el', txt: 'Araç alış maliyeti −%6; müşteri pazarlıkçı (fiyata daha duyarlı), satış daha dalgalı.', fx: { unit: 0.94, E: 1.08, vol: 1.4 } },
        { id: 'luks', name: 'Lüks segment', txt: 'Talep −%30, müşteri fiyata az duyarlı; satışlar çok dalgalı, kira ×1,4.', fx: { demand: 0.7, E: 0.65, vol: 1.6, rent: 1.4 } },
      ] },
    { id: 'pazarlik', icon: '🤝', name: 'Satış politikası', txt: 'Pazarlıklı satış daha çok araç satar ama fiyat kırar.',
      opts: [
        { id: 'sabit', name: 'Sabit fiyat', txt: 'Dengeli.', fx: {} },
        { id: 'pazarlik', name: 'Pazarlığa açık', txt: 'Talep +%25, müşteri fiyata daha duyarlı, ekip maaşı +%10 (prim).', fx: { demand: 1.25, E: 1.1, wage: 1.1 } },
      ] },
  ],
  lojistik: [
    { id: 'filo', icon: '🚚', name: 'Filo', txt: 'Filonun sahipliği maliyet ve esnekliği belirler.',
      opts: [
        { id: 'kendi', name: 'Kendi filon', txt: 'Dengeli maliyet.', fx: {} },
        { id: 'kira', name: 'Kiralık filo', txt: 'Kira ×1,6, ama yoğun dönemde kapasite +%20 ve daha az bakım (oynaklık −%30).', fx: { rent: 1.6, cap: 1.2, vol: 0.7 } },
        { id: 'yesil', name: 'Elektrikli filo', txt: 'Yakıt payı düşük (birim maliyet −%10), kira ×1,8; çevreci müşteriler sadık.', fx: { unit: 0.9, rent: 1.8, popT: 0.1 } },
      ] },
    { id: 'guzergah', icon: '🗺️', name: 'Güzergâh', txt: 'Şehir içi sık ve kısa, şehirlerarası uzun ve yakıt yoğun.',
      opts: [
        { id: 'sehir', name: 'Şehir içi', txt: 'Dengeli.', fx: {} },
        { id: 'uzun', name: 'Şehirlerarası', txt: 'Teslimat başı kapasite +%25, yakıt ve köprü maliyeti +%8, talep dalgalı.', fx: { cap: 1.25, unit: 1.08, vol: 1.5 } },
      ] },
  ],
  tekno: [
    { id: 'model', icon: '💳', name: 'Gelir modeli', txt: 'Abonelik istikrarlı, lisans satışı dalgalı ama yüksek, Ar-Ge yoğun model geleceğe yatırım.',
      opts: [
        { id: 'abonelik', name: 'Abonelik', txt: 'Dengeli ve istikrarlı (oynaklık −%50), müşteri sadık.', fx: { vol: 0.5, popT: 0.05 } },
        { id: 'lisans', name: 'Lisans satışı', txt: 'Talep +%15, ama satışlar çok dalgalı ve müşteri fiyata duyarlı.', fx: { demand: 1.15, vol: 1.8, E: 1.15 } },
        { id: 'arge', name: 'Ar-Ge yoğun', txt: 'Mühendis maaşı +%35; ürün üstün (talep +%20, fiyata az duyarlı).', fx: { wage: 1.35, demand: 1.2, E: 0.85 } },
      ] },
  ],
  insaat: [
    { id: 'sozlesme', icon: '📑', name: 'Sözleşme tipi', txt: 'Maliyet aşımı riskini kimin taşıdığını belirler.',
      opts: [
        { id: 'goturu', name: 'Götürü bedel', txt: 'Dengeli marj; maliyet aşımı riski sende (satış dalgalı).', fx: {} },
        { id: 'maliyet', name: 'Maliyet + kâr', txt: 'Risk işverende: oynaklık −%60, ama marj düşük (birim maliyet +%5).', fx: { vol: 0.4, unit: 1.05 } },
        { id: 'kamu', name: 'Kamu projeleri', txt: 'Talep +%22 ve istikrarlı, ama fiyat tavanı (müşteri fiyata çok duyarlı) ve itibar riski.', fx: { demand: 1.22, E: 1.25, vol: 0.7, popT: -0.05 } },
      ] },
  ],
  restoran: [
    { id: 'servis', icon: '🍽️', name: 'Servis modeli', txt: 'Kapasite ile servis kalitesi arasında seçim.',
      opts: [
        { id: 'masa', name: 'Masa servisi', txt: 'Dengeli kapasite ve kalite.', fx: {} },
        { id: 'hizli', name: 'Hızlı servis', txt: 'Ekip kapasitesi +%35, fiyata daha duyarlı müşteri, sadakat düşük.', fx: { cap: 1.35, E: 1.15, popT: -0.1 } },
        { id: 'fine', name: 'Fine dining', txt: 'Kapasite −%40, birim maliyet +%40; müşteri fiyata az duyarlı, sadakat yüksek. Fiyatı yükseltmeden kâr etmez.', fx: { cap: 0.6, unit: 1.4, E: 0.75, popT: 0.2 } },
      ] },
  ],
  // ---- sektör kararları, 2. bölüm: kalan sekiz sektör ----
  butik: [
    { id: 'koleksiyon', icon: '👗', name: 'Koleksiyon', txt: 'Ne sıklıkla ve hangi kalitede ürün getirdiğin moda riskini belirler.',
      opts: [
        { id: 'sezon', name: 'Sezonluk', txt: 'Yılda iki koleksiyon: dengeli.', fx: {} },
        { id: 'hizli', name: 'Hızlı moda', txt: 'Her ay yeni ürün: talep +%18, birim maliyet −%10; ama trend kaçarsa satış çok dalgalı ve sadakat düşük.', fx: { demand: 1.18, unit: 0.9, vol: 1.6, popT: -0.1 } },
        { id: 'tasarim', name: 'Tasarımcı işbirliği', txt: 'Talep −%25, birim maliyet +%20; müşteri fiyata az duyarlı ve sadık. Fiyatı yükseltmezsen zarar.', fx: { demand: 0.75, unit: 1.2, E: 0.7, popT: 0.15 } },
      ] },
    { id: 'kanal', icon: '🛍️', name: 'Satış kanalı', txt: 'Online satış vitrini büyütür ama iade ve kargo ekibi ister.',
      opts: [
        { id: 'magaza', name: 'Yalnız mağaza', txt: 'Dengeli.', fx: {} },
        { id: 'online', name: 'Mağaza + online', txt: 'Talep +%14, mağaza küçülür (kira −%20), ama kargo ve iade ekibiyle maaş +%20, satış daha dalgalı.', fx: { demand: 1.14, rent: 0.8, wage: 1.2, vol: 1.3 } },
      ] },
  ],
  tekstil: [
    { id: 'uretim', icon: '🧵', name: 'Üretim modeli', txt: 'Fason üretim güvenli, kendi markan riskli ama kârlı.',
      opts: [
        { id: 'fason', name: 'Fason üretim', txt: 'Markalar için dikersin: dengeli.', fx: {} },
        { id: 'marka', name: 'Kendi markan', txt: 'Talep −%12, tasarım maliyeti +%8; müşteri fiyata az duyarlı, sadakat yüksek.', fx: { demand: 0.88, unit: 1.08, E: 0.8, popT: 0.1 } },
        { id: 'ihracat', name: 'İhracata yönel', txt: 'Talep +%20, ama yabancı alıcı pazarlıkçı (fiyata duyarlı) ve siparişler dalgalı.', fx: { demand: 1.2, E: 1.15, vol: 1.6 } },
      ] },
    { id: 'makine', icon: '⚙️', name: 'Atölye', txt: 'Makineleşme işçilik maliyetini düşürür ama büyük tesis ister.',
      opts: [
        { id: 'emek', name: 'Emek yoğun', txt: 'Dengeli.', fx: {} },
        { id: 'makine', name: 'Makineleşmiş hat', txt: 'İşçilik −%30, ekip kapasitesi +%10; tesis kirası ×1,8.', fx: { wage: 0.7, cap: 1.1, rent: 1.8 } },
      ] },
  ],
  gidauretim: [
    { id: 'urun', icon: '🥫', name: 'Ürün hattı', txt: 'Hangi ürünü ürettiğin marjı ve kime satabildiğini belirler.',
      opts: [
        { id: 'temel', name: 'Temel gıda', txt: 'Un, makarna, konserve: dengeli.', fx: {} },
        { id: 'organik', name: 'Organik', txt: 'Hammadde +%22, talep −%10; müşteri fiyata az duyarlı ve sadık.', fx: { unit: 1.22, demand: 0.9, E: 0.75, popT: 0.1 } },
        { id: 'ozel', name: 'Market özel markası', txt: 'Zincir marketler için üretirsin: talep +%18 ve istikrarlı, ama alıcı fiyat kırar (fiyata çok duyarlı).', fx: { demand: 1.18, E: 1.3, vol: 0.6 } },
      ] },
    { id: 'paket', icon: '📦', name: 'Paketleme', txt: 'Uzun raf ömrü fireyi azaltır ama ambalaj pahalıdır.',
      opts: [
        { id: 'standart', name: 'Standart', txt: 'Dengeli.', fx: {} },
        { id: 'uzun', name: 'Uzun raf ömrü', txt: 'Bozulma −%80, ambalaj maliyeti +%4.', fx: { spoil: 0.2, unit: 1.04 } },
      ] },
  ],
  saglik: [
    { id: 'kurum', icon: '🏥', name: 'Kurum tipi', txt: 'Kimden para aldığın hasta sayısını ve fiyat serbestliğini belirler.',
      opts: [
        { id: 'ozel', name: 'Özel hastane', txt: 'Dengeli.', fx: {} },
        { id: 'sgk', name: 'SGK anlaşmalı', txt: 'Hasta +%30 ve çok istikrarlı, ama fiyatı devlet belirler (fiyata çok duyarlı), itibar biraz düşer.', fx: { demand: 1.3, E: 1.35, vol: 0.5, popT: -0.05 } },
        { id: 'butik', name: 'Butik klinik', txt: 'Hasta −%20, uzman maaşı +%10; hasta fiyata çok az duyarlı, sadakat yüksek.', fx: { demand: 0.8, wage: 1.1, E: 0.6, popT: 0.15 } },
      ] },
    { id: 'kadro', icon: '🩺', name: 'Hekim kadrosu', txt: 'Kadrolu hekim ucuzdur; ünlü uzmanlar hasta çeker ama pahalıdır.',
      opts: [
        { id: 'kadrolu', name: 'Kadrolu hekimler', txt: 'Dengeli.', fx: {} },
        { id: 'unlu', name: 'Ünlü uzmanlar', txt: 'Talep +%12 ve sadakat yüksek, maaş +%45.', fx: { demand: 1.12, wage: 1.45, popT: 0.1 } },
      ] },
  ],
  turizm: [
    { id: 'konsept', icon: '🏨', name: 'Otel konsepti', txt: 'Konsept doluluğu, maliyeti ve mevsim etkisini değiştirir.',
      opts: [
        { id: 'sehir', name: 'Şehir oteli', txt: 'Dengeli.', fx: {} },
        { id: 'hepsi', name: 'Her şey dahil', txt: 'Doluluk +%25, yiyecek-içecek maliyeti +%22; müşteri fiyata duyarlı, sezon dalgalanması büyük.', fx: { demand: 1.25, unit: 1.22, E: 1.15, vol: 1.4 } },
        { id: 'butik', name: 'Butik otel', txt: 'Oda −%35 (kapasite), müşteri fiyata az duyarlı ve sadık; kira +%40.', fx: { cap: 0.65, E: 0.8, popT: 0.15, rent: 1.4 } },
      ] },
    { id: 'kanal', icon: '🧳', name: 'Satış kanalı', txt: 'Acenteler oda doldurur ama komisyon alır.',
      opts: [
        { id: 'acente', name: 'Tur acenteleri', txt: 'Dengeli.', fx: {} },
        { id: 'direkt', name: 'Kendi siten', txt: 'Komisyon yok (birim maliyet −%12), ama doluluk −%10 ve satış daha dalgalı.', fx: { unit: 0.88, demand: 0.9, vol: 1.3 } },
      ] },
  ],
  enerji: [
    { id: 'kaynak', icon: '⚡', name: 'Üretim kaynağı', txt: 'Santralin yakıtı maliyeti, istikrarı ve itibarı belirler.',
      opts: [
        { id: 'gaz', name: 'Doğalgaz', txt: 'Dengeli.', fx: {} },
        { id: 'yenilenebilir', name: 'Güneş ve rüzgâr', txt: 'Yakıt yok (birim maliyet −%12), ama tesis kirası ×1,8 ve üretim hava durumuna göre dalgalı; itibar yükselir.', fx: { unit: 0.88, rent: 1.8, vol: 3, popT: 0.1 } },
        { id: 'komur', name: 'Kömür', txt: 'Birim maliyet −%6, ama çevre tepkisi: itibar düşük, müşteri fiyata daha duyarlı.', fx: { unit: 0.94, popT: -0.15, E: 1.1 } },
      ] },
    { id: 'satis', icon: '📈', name: 'Satış', txt: 'Uzun vadeli anlaşma istikrar verir; spot piyasa fırsatları yakalar.',
      opts: [
        { id: 'spot', name: 'Spot piyasa', txt: 'Dengeli.', fx: {} },
        { id: 'anlasma', name: 'Uzun vadeli anlaşma', txt: 'Satış çok istikrarlı (oynaklık −%70) ve alıcı fiyata az duyarlı, ama talep −%6.', fx: { vol: 0.3, E: 0.85, demand: 0.94 } },
      ] },
  ],
  medya: [
    { id: 'yayin', icon: '📺', name: 'Yayın çizgisi', txt: 'İçerik reklamverenin kim olacağını ve izleyici sadakatini belirler.',
      opts: [
        { id: 'genel', name: 'Genel eğlence', txt: 'Dengeli.', fx: {} },
        { id: 'haber', name: 'Haber kanalı', txt: 'İzleyici sadık ve istikrarlı (oynaklık −%50), ama reklam talebi −%10.', fx: { vol: 0.5, popT: 0.1, demand: 0.9 } },
        { id: 'dijital', name: 'Dijital platform', txt: 'Reklam talebi +%18, içerik üretimi maaşı +%20; izleyici kolay kaçar (dalgalı).', fx: { demand: 1.18, wage: 1.2, vol: 1.6, popT: -0.05 } },
      ] },
    { id: 'icerik', icon: '🎬', name: 'İçerik', txt: 'Kendi yapımın pahalı ama izleyiciyi bağlar.',
      opts: [
        { id: 'satin', name: 'Satın alınan içerik', txt: 'Dengeli.', fx: {} },
        { id: 'yapim', name: 'Kendi yapımların', txt: 'Yapım maliyeti +%40; reklamveren fiyata az duyarlı, talep +%5, sadakat yüksek.', fx: { unit: 1.4, E: 0.9, demand: 1.05, popT: 0.1 } },
      ] },
  ],
  telekom: [
    { id: 'ag', icon: '📡', name: 'Şebeke', txt: 'Kendi şebeken pahalı ama hızlı; kiralık altyapı ucuz ama sınırlı.',
      opts: [
        { id: 'kendi', name: 'Kendi şebeken', txt: 'Dengeli.', fx: {} },
        { id: 'kiralik', name: 'Kiralık altyapı', txt: 'Tesis kirası −%40, ama hat başı ücret +%15 ve kapasite −%10.', fx: { rent: 0.6, unit: 1.15, cap: 0.9 } },
        { id: 'fiber', name: 'Fiber yatırımı', txt: 'Talep +%8, abone fiyata az duyarlı ve sadık; teknik ekip maaşı +%40.', fx: { demand: 1.08, E: 0.9, popT: 0.1, wage: 1.4 } },
      ] },
    { id: 'tarife', icon: '💳', name: 'Tarife', txt: 'Faturalı abone sadık, faturasız abone çok ama kararsız.',
      opts: [
        { id: 'faturali', name: 'Faturalı', txt: 'Dengeli.', fx: {} },
        { id: 'faturasiz', name: 'Faturasız kampanyalar', txt: 'Abone +%22, ama fiyata çok duyarlı, sadakat düşük, satış dalgalı.', fx: { demand: 1.22, E: 1.2, popT: -0.1, vol: 2 } },
      ] },
  ],
};
const leverOf = (st, sec, L) => { const sc = st.sectors[sec], i = sc && sc.lv && sc.lv[L.id]; return L.opts[i != null && L.opts[i] ? i : (L.def || 0)]; };
// sıcak yol: çarpanlar sektör başına önbelleğe alınır; kol değişince (setLever/migrate) lvVer artar
let lvVer = 0;
const LV_KEYS = ['demand', 'unit', 'rent', 'wage', 'spoil', 'vol', 'cap', 'E', 'popT'];
const LV_ONE = Object.freeze({ demand: 1, unit: 1, rent: 1, wage: 1, spoil: 1, vol: 1, cap: 1, E: 1, popT: 0 });
function lvMul(st, sec, k) { return lvAll(st, sec)[k]; }
function lvAll(st, sec) { // sektörün bütün kol çarpanları (sıcak yolda tek çağrı)
  const Ls = SEC_LEVERS[sec]; if (!Ls) return LV_ONE;
  const sc = st.sectors[sec]; let c = sc.__lv; // kayda yazılmayan (sayılamaz) önbellek alanı
  if (!c || c.v !== lvVer) { // sektörün bütün çarpanları bir kerede hesaplanır
    c = { v: lvVer }; for (const key of LV_KEYS) c[key] = key === 'popT' ? 0 : 1;
    for (const L of Ls) { const fx = leverOf(st, sec, L).fx; for (const key in fx) c[key] = key === 'popT' ? c[key] + fx[key] : c[key] * fx[key]; }
    Object.defineProperty(sc, '__lv', { value: c, writable: true, configurable: true, enumerable: false });
  }
  return c;
}
function syncLvCap(st, sec) { const c = lvMul(st, sec, 'cap'); for (const b of st.branches) if (!sec || b.sec === sec) { const cc = sec ? c : lvMul(st, b.sec, 'cap'); if (cc !== 1) b.lvCap = cc; else delete b.lvCap; } }
const leverFee = (st, sec) => SEC[sec].C * LEVER_FEE * st.branches.filter(b => b.sec === sec).length * capexMul(st);
const secE = (st, sec) => SEC[sec].E * lvMul(st, sec, 'E');
const rampMul = (st, b) => { const r = SEC[b.sec].ramp; if (!r || b.born == null) return 1; return Math.min(1, 0.5 + 0.5 * Math.max(0, st.day - b.born) / r); };
const SEC = Object.fromEntries(SECTORS.map(s => [s.id, s]));

const MAX_BRANCHES = 8, MAX_LEVEL = 5, START_CASH = 150e3, WIN_NW = 1e9, START_HEARTS = 3, DEBT_DAYS_PER_HEART = 10;
const SAVE_VERSION = 20;

