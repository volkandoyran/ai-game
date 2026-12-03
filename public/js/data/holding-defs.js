'use strict';
// data/holding-defs.js — C-Level, kurul, mega projeler, bölgeler, bölge kuralları, profiller, uzmanlaşma, ihale ve pazarlık sabitleri, RNG.

// ---- v4: Merkez Ofis, C-Level yöneticiler (seviye 0 = koltuk boş) ----
const CSUITE = [
  { id: 'cfo', icon: '💼', name: 'CFO', title: 'Finans Direktörü', desc: l => 'Kredi faizi −%' + 8 * l + ' · vergi −%' + 4 * l + ' · hisse temettüsü +%' + 10 * l },
  { id: 'cmo', icon: '📣', name: 'CMO', title: 'Pazarlama Direktörü', desc: l => 'Tüm talep +%' + 4 * l + ' · itibar kayıpları −%' + 10 * l },
  { id: 'coo', icon: '⚙️', name: 'COO', title: 'Operasyon Direktörü', desc: l => 'Şube açma ve yükseltme maliyeti −%' + 5 * l + ' · tedarik krizi hasarı −%' + 10 * l },
  // v22: yeni koltuklar
  { id: 'ceo', icon: '🧭', name: 'CEO', title: 'Genel Müdür', desc: l => 'Yatırımcı güveni +' + 3 * l + ' · yöneticilerin performansı +' + 4 * l + ' · sektör direktörü maaşı −%' + 5 * l },
  { id: 'cto', icon: '🖥️', name: 'CTO', title: 'Teknoloji Direktörü', desc: l => 'Stok sorumlusu ve müdür maaşı −%' + 5 * l + ' (otomasyon) · teknoloji, medya ve telekom talebi +%' + 3 * l },
  { id: 'hr', icon: '🤝', name: 'İK', title: 'İnsan Kaynakları Direktörü', desc: l => 'Satış ekibi maaşı −%' + 3 * l + ' · yönetici sadakati her ay +' + 2 * l },
  { id: 'prod', icon: '🏭', name: 'Üretim', title: 'Üretim Müdürü', desc: l => 'Ürün maliyeti −%' + 2 * l },
  { id: 'logi', icon: '🚚', name: 'Lojistik', title: 'Lojistik Müdürü', desc: l => 'İç tedarik kapasitesi +%' + 20 * l + ' · taze ürün bozulması −%' + 10 * l },
];
const CSU = Object.fromEntries(CSUITE.map(c => [c.id, c]));
const CS_MAX = 5;
const csCost = (l) => 1.5e6 * Math.pow(3, l);             // l → l+1 seviyesine çıkış bedeli
const csWage = (l) => { let w = 0; for (let i = 0; i < l; i++) w += csCost(i) / 150; return w; }; // günlük toplam maaş
const CS_TRANSFER_LVL = 3, CS_TRANSFER_MUL = 1.25;
const csl = (st, id) => (st.cSuite && st.cSuite[id]) || 0;

// ---- v4: Yönetim Kurulu, Başkan maaşı ve temettü ----
const SALARY_TIERS = [0, 0.05, 0.1, 0.2];                 // son 30 günlük kârın oranı (aylık maaş)
const DIV_WITHHOLD = 0.1;                                  // temettü stopajı
const DIV_SAFE = 0.5, DIV_GREEDY = 0.7;                    // 30 günlük kârın bu oranından fazlası itibarı/büyümeyi bozar

// ---- v4: pazar payı ve Rekabet Kurumu ----
const MARKET_BASE = 6;                                     // her sektörde rakiplerin şube eşdeğeri (seviye ağırlıklı)
const ANTITRUST_SHARE = 0.8, ANTITRUST_COOLDOWN = 60;

// ---- v4: Mega Projeler (inşa süresi, bitince değer çarpanı ve kalıcı etki) ----
const MEGA = [
  { id: 'teknokent', icon: '🏙️', name: 'Holding Teknokenti', price: 100e6, days: 30, val: 1.4, desc: 'Tüm sektörlerde talep +%6, Teknoloji talebi +%15' },
  { id: 'enerjiag', icon: '🌞', name: 'Yenilenebilir Enerji Ağı', price: 250e6, days: 45, val: 1.4, desc: 'Tüm şubelerde kira ve ürün maliyeti −%8' },
  { id: 'medya', icon: '📡', name: 'Global Medya Grubu', price: 500e6, days: 50, val: 1.5, desc: 'İtibar tabanı +10, kart ve kriz itibar kayıpları −%25' },
  { id: 'banka', icon: '🏦', name: 'Kendi Yatırım Bankanı Kur', price: 1e9, days: 60, val: 1.6, desc: 'Kredi faizi −%40, kredi limiti 2 kat, mülk kiraları +%20' },
];
const MEGAM = Object.fromEntries(MEGA.map(m => [m.id, m]));
const megaDone = (st, id) => !!(st.megaProjects && st.megaProjects[id] && st.megaProjects[id].left <= 0);

// ---- v5: coğrafi pazarlar (her şube bir bölgede açılır; sektör başına 8 şube sınırı bölge başınadır) ----
// tier: 0 Mahalle, 1 İlçe, 2 Büyükşehir, 3 Türkiye bölgeleri, 4 Uluslararası (prestij ya da 1 milyar ile açılır)
// dm: talep çarpanı, cm: açılış/kira maliyet çarpanı, n/rev: Pazar Lideri eşiği (şube sayısı, günlük ciro)
const REGIONS = [
  { id: 'mahalle', tier: 0, icon: '🏘️', name: 'Mahalle', dm: 1, cm: 1, n: 3, rev: 30e3 },
  { id: 'ilce', tier: 1, icon: '🏙️', name: 'İlçe', dm: 1.05, cm: 1.1, n: 5, rev: 150e3 },
  { id: 'istanbul', tier: 2, icon: '🌉', name: 'İstanbul', dm: 1.2, cm: 1.3, n: 8, rev: 1.5e6 },
  { id: 'ankara', tier: 2, icon: '🏛️', name: 'Ankara', dm: 1.1, cm: 1.15, n: 8, rev: 1e6 },
  { id: 'izmir', tier: 2, icon: '⛵', name: 'İzmir', dm: 1.12, cm: 1.2, n: 8, rev: 1e6 },
  { id: 'marmara', tier: 3, icon: '🌊', name: 'Marmara', dm: 1.12, cm: 1.15, n: 10, rev: 5e6 },
  { id: 'ege', tier: 3, icon: '🫒', name: 'Ege', dm: 1.08, cm: 1.08, n: 10, rev: 5e6 },
  { id: 'icanadolu', tier: 3, icon: '🌾', name: 'İç Anadolu', dm: 1.05, cm: 1.02, n: 10, rev: 5e6 },
  { id: 'akdeniz', tier: 3, icon: '🏖️', name: 'Akdeniz', dm: 1.1, cm: 1.08, n: 10, rev: 5e6 },
  { id: 'karadeniz', tier: 3, icon: '🌲', name: 'Karadeniz', dm: 1.02, cm: 0.97, n: 10, rev: 5e6 },
  { id: 'dogu', tier: 3, icon: '⛰️', name: 'Doğu Anadolu', dm: 0.97, cm: 0.9, n: 10, rev: 5e6 },
  { id: 'guneydogu', tier: 3, icon: '🏺', name: 'Güneydoğu Anadolu', dm: 1, cm: 0.92, n: 10, rev: 5e6 },
  { id: 'almanya', tier: 4, icon: '🇩🇪', name: 'Avrupa (Almanya)', dm: 1.5, cm: 1.8, n: 12, rev: 30e6 },
  { id: 'ortadogu', tier: 4, icon: '🕌', name: 'Orta Doğu', dm: 1.4, cm: 1.5, n: 12, rev: 30e6 },
  { id: 'japonya', tier: 4, icon: '🗾', name: 'Uzak Doğu (Japonya)', dm: 1.55, cm: 1.9, n: 12, rev: 30e6 },
  { id: 'kamerika', tier: 4, icon: '🗽', name: 'Kuzey Amerika', dm: 1.6, cm: 2, n: 12, rev: 30e6 },
];
const REG = Object.fromEntries(REGIONS.map(r => [r.id, r]));
const TIER_NAMES = ['Yerel', 'İlçe', 'Büyükşehir', 'Türkiye', 'Uluslararası'];
const TIER_RANK = [0, 0, 1, 2, 3];
const LEADER_BONUS = 1.15;
// ---- v6: bölgeye özel kurallar (yalnızca karakteri olan bölgeler) ----
// secs/demand: o sektörlere talep çarpanı · rent: kira çarpanı · govTender: oradaki şube devlet ihalesi şansını artırır
// strict: denetim (düşük memnuniyet / aşırı fiyat cezası) · supply: günlük tedarik maliyeti dalgalanması
// quality: memnuniyet (pop) talebi ek olarak bu üsle etkiler · priceWar: ara sıra fiyat savaşı
const REG_RULES = {
  istanbul: { icon: '🧳', name: 'Turizm', txt: 'Kafe, restoran ve butik talebi +%15; kiralar +%25', secs: ['kafe', 'restoran', 'butik'], demand: 1.15, rent: 1.25 },
  ankara: { icon: '🏛️', name: 'Başkent', txt: 'Burada şuben varsa devlet ihalelerinde kazanma şansı +%15', govTender: 1.15 },
  izmir: { icon: '🍷', name: 'Ege mutfağı', txt: 'Kafe ve restoran talebi +%10', secs: ['kafe', 'restoran'], demand: 1.1 },
  almanya: { icon: '🔍', name: 'Sıkı denetim', txt: 'Her 10 günde denetim: memnuniyeti düşük (%85 altı) ya da fiyatı tabanın 1,3 katını aşan şubeye 5 günlük kira cezası', strict: true },
  ortadogu: { icon: '🛢️', name: 'Dalgalı tedarik', txt: 'Birim maliyet her gün %80 ile %135 arasında dalgalanır', supply: [0.8, 1.35] },
  japonya: { icon: '🎌', name: 'Kalite takıntısı', txt: 'Müşteri memnuniyeti talebi iki kat etkiler: memnun müşteri çok, memnuniyetsiz hiç gelmez', quality: 1 },
  kamerika: { icon: '⚔️', name: 'Fiyat savaşları', txt: 'Ara sıra 12 günlük fiyat savaşı: tabanın %90\'ından pahalı şubelerin talebi −%30', priceWar: true },
};
const regRule = (id) => REG_RULES[id] || null;
// ---- v7: başlangıç profilleri (varsayılan Mahalle Esnafı = eski dengeli başlangıç) ----
const PROFILES = [
  { id: 'esnaf', icon: '🧺', name: 'Mahalle Esnafı', txt: 'Standart sermaye ve itibar' },
  { id: 'girisimci', icon: '🚀', name: 'Genç Girişimci', txt: '⭐ itibar +%10, sermaye −%10' },
  { id: 'bankaci', icon: '🏦', name: 'Eski Bankacı', txt: 'Sermaye +₺50 Bin, güven 1 ❤ eksik başlar' },
];
function applyProfile(st, id) {
  if (id === 'girisimci') { st.rep = Math.min(100, st.rep * 1.1); st.cash = Math.round(st.cash * 0.9); }
  else if (id === 'bankaci') { st.cash += 50e3; st.hearts = Math.max(1, st.hearts - 1); }
  else id = 'esnaf';
  st.profile = id;
  return st;
}
// ---- v6: Yönetim Kurulu hedefleri ----
const GOAL_PERIOD = 60, GOAL_DAYS = 60, GOAL_OFFER_DAYS = 12, GOAL_REP = 4, GOAL_FAIL_REP = -3;
// ---- v6: sektör uzmanlaşması ----
// ref: müşterinin kabul ettiği fiyat çarpanı · cap: kapasite · unit: birim maliyet
const SPECS = {
  premium: { icon: '💎', name: 'Butik / Premium', txt: 'Müşteri %30 daha yüksek fiyatı kabul eder, kapasite −%20', ref: 1.3, cap: 0.8, unit: 1 },
  chain: { icon: '⚡', name: 'Hızlı Zincir', txt: 'Kapasite +%35, birim maliyet −%12, müşteri %10 daha ucuz fiyat bekler', ref: 0.9, cap: 1.35, unit: 0.88 },
};
const SPEC_LVL = 3, SPEC_SWITCH = 0.15; // geçiş bedeli: sektöre yatırılanın %15'i
const specOf = (st, sec) => SPECS[st.sectors[sec] && st.sectors[sec].spec] || null;
const refPrice = (st, sec) => basePrice(st, sec) * (specOf(st, sec) ? specOf(st, sec).ref : 1);

// ---- v5: İhale Masası ----
const TENDER_PERIOD = 15, TENDER_BID_DAYS = 8;
const TENDER_KINDS = [
  { name: 'Belediye Lojistik Filosu', secs: ['lojistik', 'galeri'], gov: true },
  { name: 'Teknokent İnşaatı', secs: ['tekno', 'enerji'], gov: true },
  { name: 'Enerji Dağıtım İhalesi', secs: ['enerji'], gov: true },
  { name: 'Gıda Tedarik Zinciri', secs: ['market', 'restoran', 'bufe'] },
  { name: 'Belediye kantin ve büfe işletmesi', secs: ['bufe', 'kafe'], gov: true },
  { name: 'Şehir hastanesi yemek hizmeti', secs: ['restoran', 'market'], gov: true },
  { name: 'Otel zinciri tedarik anlaşması', secs: ['market', 'kafe', 'restoran'] },
  { name: 'AVM mağaza konsepti', secs: ['butik', 'kafe'] },
  { name: 'Kamu araç filosu yenileme', secs: ['galeri'], gov: true },
  { name: 'Liman ve gümrük lojistiği', secs: ['lojistik'], gov: true },
  { name: 'E-ticaret dağıtım ağı', secs: ['lojistik', 'market'] },
  { name: 'E-devlet yazılım altyapısı', secs: ['tekno'], gov: true },
  { name: 'Banka dijital dönüşüm projesi', secs: ['tekno'] },
  { name: 'Organize sanayi enerji tedariki', secs: ['enerji'] },
  { name: 'Belediye güneş enerjisi santrali', secs: ['enerji'], gov: true },
  { name: 'Toplu konut projesi', secs: ['insaat'], gov: true },
  { name: 'Şehir hastanesi inşaatı', secs: ['insaat', 'saglik'], gov: true },
  { name: 'Kamu hastaneleri tetkik hizmeti', secs: ['saglik'], gov: true },
  { name: 'Askeri kumaş tedariki', secs: ['tekstil'], gov: true },
  { name: 'Okul yemeği tedariki', secs: ['gidauretim', 'restoran'], gov: true },
  { name: 'Turizm tanıtım kampanyası', secs: ['medya', 'turizm'], gov: true },
  { name: 'Fiber altyapı ihalesi', secs: ['telekom'], gov: true },
];
// teklif: kâr marjı kaydırıcısı. Yüksek marj ihaleyi rakibe kaptırır; düşük marj maliyet aşımında zarar ve ⭐ kaybı getirir.
const BID_MIN = -0.05, BID_MAX = 0.4, BID_DEF = 0.15;
const OVERRUN_MIN = -0.04, OVERRUN_MAX = 0.14;            // kazanınca ortaya çıkan gerçek maliyet sapması
const TENDER_DEPOSIT = 0.03, TENDER_REP_WIN = 3, TENDER_REP_LOSS = -6;
// v12: rakip teklifleri U(RIVAL_LO, RIVAL_HI) marj; sözleşme sektör kapasitesinin bir kısmını bağlar (load); hızlı teslim
const RIVAL_LO = 0.05, RIVAL_HI = 0.4, LOAD_BASE = 0.3, LOAD_MAX = 0.9, FAST_DAYS = 0.75, FAST_LOAD = 1.4, FAST_WIN = 1.1;

// ---- v5: pazarlık ve batık şirket kurtarma ----
const NEGO_ROUNDS = 3, NEGO_BLOCK_DAYS = 10, NEGO_FLOOR_MIN = 0.02, NEGO_FLOOR_MAX = 0.25, NEGO_MEM_DAYS = 30;
// v7: satıcı karakteri. floor: gizli indirim tabanı çarpanı, pm: sabır kaybı çarpanı
const SELLERS = {
  aceleci: { icon: '⏱️', name: 'Aceleci', txt: 'Satmak için acelesi var; sabırlı ve indirime açık.', floor: 1.15, pm: 0.8 },
  dengeli: { icon: '⚖️', name: 'Dengeli', txt: 'Makul tekliflere açık.', floor: 1, pm: 1 },
  inatci: { icon: '🪨', name: 'İnatçı', txt: 'Fiyatından zor iner; sert teklifte hemen kalkar.', floor: 0.7, pm: 1.4 },
};
const NEGO_OFFERS = [0.05, 0.1, 0.15, 0.2, 0.25];
const TURN_DAYS = 75, TURN_OK_DAYS = 10, TURN_POP = 0.75; // v12: sürdürülebilir kurtarma (nakit akışı borcu karşılar, itibar toparlanır)

// ---- v5: sekme kilitleri (kademeli özellik açılımı) ----
const UNLOCK_FIN_NW = 250e3, UNLOCK_HOLD_NW = 1e6;

// ---- v4: kayyum / yeniden yapılandırma ----
const RESTRUCT_DAYS = 30, RESTRUCT_OK_DAYS = 5;
const POLICIES = [
  { id: 'manual', icon: '🧠', name: 'Manuel karar ver', desc: 'Her kartta kararı sen verirsin' },
  { id: 'safe', icon: '🤵', name: 'Danışman', desc: 'Her zaman güvenli seçenek' },
  { id: 'rep', icon: '⭐', name: 'İtibarı koru', desc: 'Gerekirse ceza öder, itibarı en yüksek seçeneği seçer' },
  { id: 'cash', icon: '💰', name: 'Nakdi koru', desc: 'En az nakit harcayan seçeneği seçer (riskli olanlar hariç)' },
];
const TP_STEPS = [0, 0.1, 0.25, 0.5], SL_STEPS = [0, 0.1, 0.2, 0.3];

// ============================ RASTGELELİK ============================
function rnd(st) { // mulberry32, durumu kayda yazılabilsin diye st.r içinde
  st.r = (st.r + 0x6D2B79F5) | 0;
  let t = st.r;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

