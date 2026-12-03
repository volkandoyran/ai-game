'use strict';
// data/events-cards.js — Kariyer merdiveni (RANKS), pasif olaylar (EVENTS), karar kartları (CARDS) ve holding sinerjileri.

// ---- kariyer merdiveni: her rütbe yeni sektörlerin ve özelliklerin kilidini açar ----
const RANKS = [[0, 'Mahalle Esnafı'], [500e3, 'Semt Tüccarı'], [5e6, 'Zincir Patronu'], [50e6, 'Sanayici'], [1e9, 'Holding Başkanı'], [10e9, 'Dünya Devi'], [100e9, 'Küresel İmparator']];
const RANK_INFO = [
  { icon: '🧺', unlock: 'Büfe, Kafe ve Market' },
  { icon: '🏬', unlock: 'Restoran, Butik, Tekstil ve Gıda Üretimi sektörleri · Banka & Kredi' },
  { icon: '🔗', unlock: 'Oto Galeri, Lojistik, Sağlık, Turizm ve İnşaat sektörleri · Rakip Satın Alma · Merkez Ofis (C-Level)' },
  { icon: '🏭', unlock: 'Teknoloji, Enerji, Medya ve Telekom sektörleri · 1,5 kat kredi limiti · Mega Projeler' },
  { icon: '👑', unlock: 'Global Holding Kur (Prestij)' },
  { icon: '🌍', unlock: 'Global Holding kurarken +%25 Kurucu Vizyonu' },
  { icon: '🪐', unlock: 'Global Holding kurarken +%50 Kurucu Vizyonu' },
];
const SECTOR_RANK = { bufe: 0, kafe: 0, market: 0, restoran: 1, butik: 1, galeri: 2, lojistik: 2, tekno: 3, enerji: 3, tekstil: 1, gidauretim: 1, saglik: 2, turizm: 2, insaat: 2, medya: 3, telekom: 3 };
const BANK_RANK = 1, MA_RANK = 2, CSUITE_RANK = 2, MEGA_RANK = 3;

// ---- pasif haber olayları (karar istemez) ----
const EVENTS = [
  { name: 'Ekonomik durgunluk', text: 'Ekonomide durgunluk var: tüm sektörlerde talep %20 düştü.', secs: null, demand: 0.8, days: 25, bad: true },
  { name: 'Turizm sezonu', text: 'Turizm sezonu açıldı: kafe, restoran ve butiklerde talep %35 arttı.', secs: ['kafe', 'restoran', 'butik'], demand: 1.35, days: 20 },
  { name: 'Kahve fiyatları', text: 'Dünyada kahve fiyatları fırladı: kafelerin ürün maliyeti %30 arttı.', secs: ['kafe'], unit: 1.3, days: 20, bad: true },
  { name: 'Akaryakıt zammı', text: 'Akaryakıta zam geldi: lojistik maliyetleri %25 arttı.', secs: ['lojistik'], unit: 1.25, days: 25, bad: true },
  { name: 'Teknoloji fuarı', text: 'Büyük teknoloji fuarı: abonelik talebi %40 arttı.', secs: ['tekno'], demand: 1.4, days: 15 },
  { name: 'Soğuk kış', text: 'Sert bir kış geldi: enerji talebi %50 arttı, büfelere gelen azaldı.', secs: ['enerji'], demand: 1.5, days: 20, extra: { secs: ['bufe'], demand: 0.85 } },
  { name: 'Kredi kampanyası', text: 'Bankalar taşıt kredisi faizini indirdi: oto galerilerde talep %40 arttı.', secs: ['galeri'], demand: 1.4, days: 20 },
  { name: 'Okullar açıldı', text: 'Okullar açıldı: büfe ve marketlerde talep %25 arttı.', secs: ['bufe', 'market'], demand: 1.25, days: 20 },
  { name: 'Enflasyon', text: 'Enflasyon verisi beklentinin üstünde geldi: fiyatlar ve maaşlar bir anda %3 arttı, yıllık enflasyon 4 puan hızlandı. Merkez Bankası faiz artırabilir.', inflation: true },
  // sektöre özgü olaylar
  { name: 'Moda haftası', text: 'Şehirde moda haftası başladı: butik ve tekstilde talep %30 arttı.', secs: ['butik', 'tekstil'], demand: 1.3, days: 12 },
  { name: 'Pamuk fiyatları', text: 'Pamuk rekoltesi düştü: tekstilin hammadde maliyeti %20 arttı.', secs: ['tekstil'], unit: 1.2, days: 25, bad: true },
  { name: 'Kuraklık', text: 'Kuraklık tarımı vurdu: gıda üretiminde hammadde maliyeti %18 arttı.', secs: ['gidauretim'], unit: 1.18, days: 25, bad: true },
  { name: 'Grip sezonu', text: 'Grip sezonu erken başladı: hastanelerde muayene talebi %30 arttı.', secs: ['saglik'], demand: 1.3, days: 20 },
  { name: 'Bayram tatili', text: 'Uzun bayram tatili: otellerde doluluk %40, restoranlarda talep %20 arttı.', secs: ['turizm'], demand: 1.4, days: 10, extra: { secs: ['restoran'], demand: 1.2 } },
  { name: 'Konut kampanyası', text: 'Kamu bankaları konut kredisi faizini indirdi: inşaatta talep %30 arttı.', secs: ['insaat'], demand: 1.3, days: 25 },
  { name: 'Seçim dönemi', text: 'Seçim kampanyaları başladı: televizyon reklam talebi %35 arttı.', secs: ['medya'], demand: 1.35, days: 20 },
  { name: 'Yeni telefon modeli', text: 'Popüler bir telefonun yeni modeli çıktı: hat ve abonelik talebi %20 arttı.', secs: ['telekom', 'tekno'], demand: 1.2, days: 15 },
  { name: 'Sıcak hava dalgası', text: 'Sıcak hava dalgası: klimalar yüzünden elektrik talebi %30, büfelerde soğuk içecek satışı %15 arttı.', secs: ['enerji'], demand: 1.3, days: 12, extra: { secs: ['bufe'], demand: 1.15 } },
  { name: 'Liman tıkanıklığı', text: 'Limanda konteyner tıkanıklığı: lojistik talebi %25 arttı, butiklere mal geç geliyor.', secs: ['lojistik'], demand: 1.25, days: 15, extra: { secs: ['butik'], demand: 0.9 } },
  { name: 'Gıda denetimi', text: 'Gıda denetimi yapıldı: müdürü olmayan büfe, kafe, market ve restoranların itibarı zedelendi.', inspection: ['bufe', 'kafe', 'market', 'restoran'], bad: true },
];

// ---- karar kartları ----
// fx: cash (ölçek katı, ölçek = holdingin günlük cirosu), rep, hearts, mod {demand|unit, days, all}, price, wage, campaign, pop
// risk: p olasılıkla bad, yoksa good uygulanır. def: süre dolarsa ya da danışman seçerse uygulanan güvenli seçenek (asla kalp götürmez).
const FOOD = ['bufe', 'kafe', 'market', 'restoran'];
const ownedSecs = (st) => SECTORS.filter(s => st.branches.some(b => b.sec === s.id)).map(s => s.id);
const pickOwned = (st) => { const o = ownedSecs(st); return [o[Math.floor(rnd(st) * o.length)]]; };
const secNames = (secs) => (secs || []).map(id => SEC[id].name).join(', ');
const noMgrFrac = (st) => st.branches.length ? st.branches.filter(b => !(b.autoPrice || b.autoStaff)).length / st.branches.length : 0;
const CARDS = [
  { id: 'supply', icon: '🚢', title: 'Tedarik krizi', when: st => ownedSecs(st).some(x => FOOD.includes(x)),
    secs: st => ownedSecs(st).filter(x => FOOD.includes(x)),
    text: p => 'Limanda grev var. ' + secNames(p.secs) + ' şubelerinin ürün maliyeti 20 gün boyunca %35 artacak.', def: 0,
    opts: [
      { label: 'Maliyete katlan, kaliteyi koru', desc: 'Maliyet +%35 (20 gün) · İtibar +4', fx: { mod: { unit: 1.35, days: 20 }, rep: 4 } },
      { label: 'Fiyatları %12 artır', desc: 'Maliyet +%35 (20 gün), fiyatlar +%12 · İtibar −6', fx: { mod: { unit: 1.35, days: 20 }, price: 1.12, rep: -6 } },
      { label: 'Ucuz muadil tedarikçiye geç', desc: 'Maliyet artmaz ama %35 ihtimalle bozuk ürün skandalı: ❤ −1, İtibar −15', risky: true,
        risk: { p: 0.35, bad: { rep: -15, hearts: -1 }, badText: 'Muadil ürünler bozuk çıktı, basın skandalı yazdı!', good: {}, goodText: 'Kimse fark etmedi, maliyetler sabit kaldı.' } },
    ] },
  { id: 'inspect', icon: '🏛️', title: 'Belediye denetimi', when: st => st.branches.length > 0,
    text: p => 'Zabıta ve belediye ekipleri yarın şubelerini denetleyecek. Müdürü olmayan şubelerde eksik bulunma ihtimali daha yüksek.', def: 0,
    opts: [
      { label: 'Eksikleri hemen gider', desc: 'Bir günlük cironun 1,2 katı harcarsın · İtibar +3', fx: { cash: -1.2, rep: 3 } },
      { label: 'Olduğu gibi denetlensin', desc: 'Müdürsüz şube oranına göre ceza riski · cezada İtibar −8',
        risk: { p: st => 0.15 + 0.5 * noMgrFrac(st), bad: { cash: -2.5, rep: -8 }, badText: 'Denetimde eksik bulundu, para cezası kesildi.', good: { rep: 2 }, goodText: 'Denetim temiz geçti.' } },
      { label: 'Risk al, denetimi geçiştir', desc: '%45 ihtimalle ortaya çıkar: ❤ −1, ağır ceza, İtibar −20', risky: true,
        risk: { p: 0.45, bad: { cash: -4, rep: -20, hearts: -1 }, badText: 'Geçiştirme girişimi haber oldu! Ağır ceza ve skandal.', good: {}, goodText: 'Denetim geçiştirildi, kimse bir şey sormadı.' } },
    ] },
  { id: 'viral', icon: '📱', title: 'Viral oldun!', when: st => st.branches.length > 0, secs: pickOwned,
    text: p => 'Bir müşterinin ' + secNames(p.secs) + ' şubende çektiği video milyonlarca kez izlendi. Kapıda kuyruk var!', def: 2,
    opts: [
      { label: 'Fırsatı değerlendir, ek ekip getir', desc: 'Bir günlük ciro harcarsın · Talep +%40 (12 gün) · İtibar +6', fx: { cash: -1, mod: { demand: 1.4, days: 12 }, rep: 6 } },
      { label: 'Fiyatları %15 artır', desc: 'Talep +%25 (12 gün), fiyat +%15 · İtibar −3', fx: { mod: { demand: 1.25, days: 12 }, price: 1.15, rep: -3 } },
      { label: 'Akışına bırak', desc: 'Talep +%15 (8 gün)', fx: { mod: { demand: 1.15, days: 8 } } },
    ] },
  { id: 'fx', icon: '💱', title: 'Ekonomik dalgalanma', when: st => st.day > 30 && st.branches.length > 0,
    text: () => 'Döviz kuru bir gecede %18 sıçradı. Piyasalar tedirgin, tüketici harcamaları belirsiz.', def: 0,
    opts: [
      { label: 'Stok ve dövizle korun', desc: 'İki günlük ciro harcarsın, dalgalanmadan etkilenmezsin', fx: { cash: -2 } },
      { label: 'Bekle ve gör', desc: '%50 ihtimalle talep −%20 (20 gün), yoksa piyasa toparlanır (+%10)',
        risk: { p: 0.5, bad: { mod: { demand: 0.8, days: 20, all: true } }, badText: 'Kriz derinleşti, müşteriler harcamayı kıstı.', good: { mod: { demand: 1.1, days: 15, all: true } }, goodText: 'Piyasa hızla toparlandı.' } },
      { label: 'Agresif yatırım: fırsat bu fırsat', desc: 'Dört günlük ciro harcarsın · %60 talep +%30 (25 gün), %40 talep −%25 ve İtibar −5', risky: true,
        fx: { cash: -4 }, risk: { p: 0.4, bad: { mod: { demand: 0.75, days: 25, all: true }, rep: -5 }, badText: 'Yatırım yanlış zamana denk geldi.', good: { mod: { demand: 1.3, days: 25, all: true }, rep: 5 }, goodText: 'Rakipler geri çekilirken pazarı sen kaptın!' } },
    ] },
  { id: 'pricewar', icon: '⚔️', title: 'Rakip fiyat kırıyor', when: st => st.branches.length > 0, secs: pickOwned,
    text: p => 'Yeni açılan bir rakip zincir ' + secNames(p.secs) + ' sektöründe fiyatları %25 kırdı. Müşterilerin bir kısmı oraya kayıyor.', def: 1,
    opts: [
      { label: 'Fiyat savaşına gir', desc: 'Fiyatlarını %15 indirirsin · Talep −%5 (15 gün) · İtibar +2', fx: { price: 0.85, mod: { demand: 0.95, days: 15 }, rep: 2 } },
      { label: 'Kaliteyi öne çıkar, reklam ver', desc: 'Bir buçuk günlük ciro · 10 günlük reklam kampanyası', fx: { cash: -1.5, campaign: true } },
      { label: 'Görmezden gel', desc: 'Talep −%25 (20 gün)', fx: { mod: { demand: 0.75, days: 20 } } },
    ] },
  { id: 'strike', icon: '✊', title: 'Personel grevi', when: st => st.branches.length >= 3,
    text: () => 'Satış ekipleri düşük maaş gerekçesiyle iş bırakma kararı aldı. Sendika masaya oturmak istiyor.', def: 1,
    opts: [
      { label: 'Kalıcı zam yap', desc: 'Tüm maaşlar kalıcı olarak %5 artar · İtibar +6', fx: { wage: 1.05, rep: 6 } },
      { label: 'Tek seferlik prim ver', desc: 'İki günlük ciro harcarsın · İtibar +2', fx: { cash: -2, rep: 2 } },
      { label: 'Grev kırıcı tut', desc: '%40 ihtimalle olay büyür: ❤ −1, İtibar −18', risky: true,
        risk: { p: 0.4, bad: { rep: -18, hearts: -1 }, badText: 'Grev kırıcılar kavgaya karıştı, olay ana haberlere çıktı!', good: { rep: -3 }, goodText: 'Şubeler açık kaldı ama çalışanlar küskün.' } },
    ] },
  { id: 'taxaudit', icon: '🧾', title: 'Vergi denetimi', when: st => st.day > 60 && st.branches.length >= 2,
    text: () => 'Maliye müfettişleri son dönem defterlerini incelemek istiyor.', def: 0,
    opts: [
      { label: 'Defterleri aç, farkı öde', desc: 'İki günlük ciro · İtibar +2', fx: { cash: -2, rep: 2 } },
      { label: 'Mali müşavir tut', desc: 'Yarım günlük ciro · %25 ihtimalle yine de ceza (3 günlük ciro)', fx: { cash: -0.5 },
        risk: { p: 0.25, bad: { cash: -3 }, badText: 'Müşavire rağmen eksik bulundu, ceza kesildi.', good: {}, goodText: 'Müşavir her şeyi toparladı.' } },
      { label: 'Kayıt dışı göster', desc: '%55 ihtimalle yakalanırsın: ❤ −1, ağır ceza, İtibar −20', risky: true,
        risk: { p: 0.55, bad: { cash: -6, rep: -20, hearts: -1 }, badText: 'Kayıt dışı satışlar ortaya çıktı! Vergi cezası ve skandal.', good: {}, goodText: 'Müfettişler bir şey bulamadı.' } },
    ] },
  { id: 'fair', icon: '🎪', title: 'Fuar daveti', when: st => st.branches.length >= 2,
    text: () => 'Şehrin en büyük ticaret fuarına stand açman için davet geldi.', def: 1,
    opts: [
      { label: 'Büyük stand aç', desc: 'İki günlük ciro · Tüm talep +%20 (20 gün) · İtibar +4', fx: { cash: -2, mod: { demand: 1.2, days: 20, all: true }, rep: 4 } },
      { label: 'Bu yıl katılma', desc: 'Hiçbir şey değişmez', fx: {} },
    ] },
  { id: 'food', icon: '🤢', title: 'Zehirlenme iddiası', when: st => ownedSecs(st).some(x => FOOD.includes(x)) && st.day > 20,
    secs: st => { const o = ownedSecs(st).filter(x => FOOD.includes(x)); return [o[Math.floor(rnd(st) * o.length)]]; },
    text: p => 'Sosyal medyada ' + secNames(p.secs) + ' şubende yemek yiyen birinin zehirlendiği iddia ediliyor.', def: 0,
    opts: [
      { label: 'Özür dile, tazminat öde', desc: 'İki günlük ciro · İtibar −3', fx: { cash: -2, rep: -3 } },
      { label: 'Bağımsız laboratuvar testi', desc: 'Bir günlük ciro · %15 ihtimalle kusur çıkar (İtibar −10), yoksa İtibar +6', fx: { cash: -1 },
        risk: { p: 0.15, bad: { rep: -10 }, badText: 'Test bir hijyen eksiği buldu.', good: { rep: 6 }, goodText: 'Test temiz çıktı, iddia çürütüldü.' } },
      { label: 'İddiayı sert dille reddet', desc: '%40 ihtimalle ters teper: ❤ −1, İtibar −20', risky: true,
        risk: { p: 0.4, bad: { rep: -20, hearts: -1, mod: { demand: 0.8, days: 15 } }, badText: 'Başka mağdurlar çıktı, boykot başladı!', good: { rep: 3 }, goodText: 'İddia sahibi geri adım attı.' } },
    ] },
  { id: 'talent', icon: '🎓', title: 'Yıldız yönetici', when: st => st.branches.length >= 2 && st.day > 40,
    text: () => 'Rakip holdingin en iyi operasyon yöneticisi seninle çalışmak istiyor.', def: 1,
    opts: [
      { label: 'Transfer et', desc: 'Üç günlük ciro · tüm şubelerin itibarı artar', fx: { cash: -3, pop: 0.15, rep: 3 } },
      { label: 'Teşekkür et, reddet', desc: 'Hiçbir şey değişmez', fx: {} },
    ] },
  // yalnızca pazar payı %80'i aşınca simDay tarafından açılır (rastgele havuza girmez)
  { id: 'antitrust', icon: '⚖️', title: 'Rekabet Kurumu soruşturması', when: () => false,
    text: p => 'Rekabet Kurumu, ' + secNames(p.secs) + ' pazarındaki %80\'i aşan payın nedeniyle hakim durumun kötüye kullanılması soruşturması açtı.', def: 1,
    opts: [
      { label: 'Uzlaş: bir şubeyi devret', desc: 'En düşük seviyeli şuben yarı fiyatına satılır · İtibar +3', fx: { divest: 1, rep: 3 } },
      { label: 'İdari para cezasını öde', desc: 'Üç günlük ciro · İtibar −3', fx: { cash: -3, rep: -3 } },
      { label: 'Mahkemede sonuna kadar savaş', desc: '%50 ihtimalle kaybedersin: ❤ −1, ağır ceza, 2 şube devri, İtibar −12', risky: true,
        risk: { p: 0.5, bad: { cash: -6, rep: -12, hearts: -1, divest: 2 }, badText: 'Mahkeme Rekabet Kurumunu haklı buldu!', good: { rep: 3 }, goodText: 'Mahkeme soruşturmayı düşürdü.' } },
    ] },
];
// ---- sektöre özgü karar kartları: yalnızca o sektörde şuben varsa gelir, etkisi o sektörün şubelerine uygulanır ----
const hasSec = (st, sec) => st.branches.some(b => b.sec === sec);
const secCard = (sec, minDay, c) => Object.assign({ sector: sec, when: st => st.day > (minDay || 15) && hasSec(st, sec), secs: () => [sec] }, c);
CARDS.push(
  secCard('bufe', 15, { id: 'bufe_mac', icon: '⚽', title: 'Derbi akşamı',
    text: () => 'Bu akşam büyük derbi var; büfenin önünden geçen kalabalık iki katına çıkacak.', def: 1,
    opts: [
      { label: 'Ekran kur, masa çıkar', desc: 'Yarım günlük ciro · Büfe talebi +%45 (3 gün) · İtibar +2', fx: { cash: -0.5, mod: { demand: 1.45, days: 3 }, rep: 2 } },
      { label: 'Normal çalış', desc: 'Büfe talebi +%15 (2 gün)', fx: { mod: { demand: 1.15, days: 2 } } },
      { label: 'Kaldırıma izinsiz tezgâh aç', desc: 'Talep +%60 (3 gün) · %35 ihtimalle zabıta: ceza ve İtibar −6', risky: true,
        fx: { mod: { demand: 1.6, days: 3 } }, risk: { p: 0.35, bad: { cash: -1.5, rep: -6 }, badText: 'Zabıta tezgâhı topladı, ceza kesti.', good: { rep: 1 }, goodText: 'Kimse ses etmedi, kalabalık bayram etti.' } },
    ] }),
  secCard('kafe', 20, { id: 'kafe_barista', icon: '🏆', title: 'Barista şampiyonası',
    text: () => 'Şehirdeki barista şampiyonasına katılım çağrısı geldi. Kazanan kafeye uzun süre müşteri akar.', def: 1,
    opts: [
      { label: 'En iyi baristanı hazırla', desc: 'Bir günlük ciro · %55 ihtimalle kazanırsın: Kafe talebi +%30 (25 gün), İtibar +6', fx: { cash: -1 },
        risk: { p: 0.45, bad: { rep: 1 }, badText: 'Finale kaldın ama kupa başkasının oldu.', good: { mod: { demand: 1.3, days: 25 }, rep: 6 }, goodText: 'Kupa senin! Kafelerin konuşuluyor.' } },
      { label: 'Katılma', desc: 'Hiçbir şey değişmez', fx: {} },
      { label: 'Ünlü bir baristayı transfer et', desc: 'Üç günlük ciro · Kafe talebi +%20 (40 gün) · İtibar +3', fx: { cash: -3, mod: { demand: 1.2, days: 40 }, rep: 3 } },
    ] }),
  secCard('market', 20, { id: 'market_skt', icon: '🏷️', title: 'Son kullanma tarihi yaklaşan ürünler',
    text: () => 'Depoda son kullanma tarihine bir hafta kalmış büyük bir parti var. Ne yapacaksın?', def: 0,
    opts: [
      { label: 'İndirim reyonu kur', desc: 'Market fiyatları %5 düşer · Talep +%15 (10 gün)', fx: { price: 0.95, mod: { demand: 1.15, days: 10 } } },
      { label: 'Gıda bankasına bağışla', desc: 'Yarım günlük ciro zarar · İtibar +7', fx: { cash: -0.5, rep: 7 } },
      { label: 'Etiketi yenile, rafta tut', desc: '%40 ihtimalle ortaya çıkar: ❤ −1, ceza, İtibar −18', risky: true,
        risk: { p: 0.4, bad: { cash: -3, rep: -18, hearts: -1 }, badText: 'Bir müşteri eski etiketi fark etti, haber oldu!', good: {}, goodText: 'Ürünler satıldı, kimse fark etmedi.' } },
    ] }),
  secCard('restoran', 20, { id: 'restoran_gurme', icon: '🧑‍🍳', title: 'Gurme eleştirmen',
    text: () => 'Tanınmış bir gurme eleştirmenin bu hafta restoranlarından birine gizlice geleceği duyuldu.', def: 0,
    opts: [
      { label: 'Mutfağı en iyi malzemeyle hazırla', desc: 'Bir buçuk günlük ciro · %70 ihtimalle övgü: talep +%25 (30 gün), İtibar +6', fx: { cash: -1.5 },
        risk: { p: 0.3, bad: { rep: -2 }, badText: 'Eleştirmen yazısında servisi yavaş buldu.', good: { mod: { demand: 1.25, days: 30 }, rep: 6 }, goodText: 'Eleştiri övgü doluydu, rezervasyonlar doldu.' } },
      { label: 'Her gün olduğu gibi', desc: '%50 ihtimalle orta karar yazı: talep −%10 (15 gün)',
        risk: { p: 0.5, bad: { mod: { demand: 0.9, days: 15 } }, badText: 'Yazı "vasat" diye bitti.', good: { rep: 2 }, goodText: 'Eleştirmen beğendi.' } },
    ] }),
  secCard('butik', 20, { id: 'butik_sezon', icon: '🧥', title: 'Sezon sonu stoğu',
    text: () => 'Sezon bitti, butiklerinde satılmamış koleksiyon birikti. Yeni sezon ürünleri yolda.', def: 0,
    opts: [
      { label: 'Büyük indirim', desc: 'Butik fiyatları %10 düşer · Talep +%35 (12 gün)', fx: { price: 0.9, mod: { demand: 1.35, days: 12 } } },
      { label: 'Outlet mağazaya devret', desc: 'Bir günlük ciro kadar nakit girer · İtibar −2', fx: { cash: 1, rep: -2 } },
      { label: 'Depoda sakla, gelecek yıl sat', desc: 'Yeni sezon geç gelir: talep −%15 (15 gün)', fx: { mod: { demand: 0.85, days: 15 } } },
    ] }),
  secCard('galeri', 20, { id: 'galeri_filo', icon: '🚙', title: 'Kurumsal filo talebi',
    text: () => 'Büyük bir şirket tek seferde 30 araç almak istiyor ama %12 indirim şart koşuyor.', def: 1,
    opts: [
      { label: 'Kabul et', desc: 'İki günlük ciro kadar nakit girer · Vitrin boşalır: Galeri talebi −%12 (15 gün)', fx: { cash: 2, mod: { demand: 0.88, days: 15 } } },
      { label: 'Pazarlık et (%6 indirim)', desc: '%50 ihtimalle müşteri rakibe gider; yoksa bir günlük ciro ve İtibar +3',
        risk: { p: 0.5, bad: {}, badText: 'Müşteri rakip galeriden aldı.', good: { cash: 1, rep: 3 }, goodText: 'Anlaştınız, filo müşterisi kazandın.' } },
      { label: 'Reddet', desc: 'Hiçbir şey değişmez', fx: {} },
    ] }),
  secCard('lojistik', 20, { id: 'lojistik_yakit', icon: '⛽', title: 'Yakıt fiyatlarında belirsizlik',
    text: () => 'Petrol piyasası gergin. Bir dağıtıcı önümüzdeki ay için sabit fiyatlı yakıt anlaşması öneriyor.', def: 0,
    opts: [
      { label: 'Fiyatı sabitle', desc: 'Bir günlük ciro · Lojistik maliyeti −%8 (30 gün)', fx: { cash: -1, mod: { unit: 0.92, days: 30 } } },
      { label: 'Piyasadan almaya devam', desc: '%50 ihtimalle zam: maliyet +%18 (30 gün); yoksa −%5',
        risk: { p: 0.5, bad: { mod: { unit: 1.18, days: 30 } }, badText: 'Akaryakıta zam geldi.', good: { mod: { unit: 0.95, days: 30 } }, goodText: 'Fiyatlar geriledi.' } },
    ] }),
  secCard('tekno', 30, { id: 'tekno_veri', icon: '🔓', title: 'Veri sızıntısı',
    text: () => 'Güvenlik ekibin abonelerin bir kısmının verisinin sızdığını fark etti.', def: 0,
    opts: [
      { label: 'Kamuoyuna duyur, tazmin et', desc: 'İki günlük ciro · İtibar −3 · Teknoloji talebi −%10 (15 gün)', fx: { cash: -2, rep: -3, mod: { demand: 0.9, days: 15 } } },
      { label: 'Sessizce kapat', desc: '%45 ihtimalle basına sızar: ❤ −1, İtibar −20, talep −%30 (30 gün)', risky: true,
        risk: { p: 0.45, bad: { rep: -20, hearts: -1, mod: { demand: 0.7, days: 30 } }, badText: 'Sızıntıyı bir gazeteci ortaya çıkardı!', good: {}, goodText: 'Açık kapatıldı, kimse duymadı.' } },
    ] }),
  secCard('enerji', 30, { id: 'enerji_ariza', icon: '🔧', title: 'Türbin arızası',
    text: () => 'Santrallerinden birinde türbin arızası var. Tam bakım iki hafta sürer.', def: 0,
    opts: [
      { label: 'Hemen tam bakım', desc: 'İki günlük ciro · Enerji talebi −%10 (10 gün)', fx: { cash: -2, mod: { demand: 0.9, days: 10 } } },
      { label: 'Yarım kapasiteyle çalış', desc: 'Enerji talebi −%25 (25 gün)', fx: { mod: { demand: 0.75, days: 25 } } },
      { label: 'Bakımı ertele', desc: '%35 ihtimalle büyük arıza: ❤ −1, üç günlük ciro, İtibar −10', risky: true,
        risk: { p: 0.35, bad: { cash: -3, rep: -10, hearts: -1 }, badText: 'Türbin patladı, bölge karanlıkta kaldı!', good: {}, goodText: 'Türbin dayandı.' } },
    ] }),
  secCard('tekstil', 20, { id: 'tekstil_siparis', icon: '📦', title: 'Acil ihracat siparişi',
    text: () => 'Avrupalı bir zincir üç hafta içinde teslim şartıyla büyük bir sipariş verdi.', def: 1,
    opts: [
      { label: 'Fazla mesaiyle kabul et', desc: 'Bir günlük ciro (mesai) · Tekstil talebi +%40 (20 gün)', fx: { cash: -1, mod: { demand: 1.4, days: 20 } } },
      { label: 'Yalnız yetişecek kadarını al', desc: 'Tekstil talebi +%15 (20 gün)', fx: { mod: { demand: 1.15, days: 20 } } },
      { label: 'Kayıt dışı atölyeye fason ver', desc: 'Talep +%40 (20 gün) · %40 ihtimalle denetim: ❤ −1, İtibar −15', risky: true,
        fx: { mod: { demand: 1.4, days: 20 } }, risk: { p: 0.4, bad: { rep: -15, hearts: -1 }, badText: 'Kaçak atölye basıldı, marka adın haberlerde!', good: {}, goodText: 'Sipariş zamanında teslim edildi.' } },
    ] }),
  secCard('gidauretim', 20, { id: 'gida_hasat', icon: '🌾', title: 'Kötü hasat haberi',
    text: () => 'Kuraklık nedeniyle buğday rekoltesinin düşeceği konuşuluyor. Tedarikçin şimdiden alım öneriyor.', def: 0,
    opts: [
      { label: 'Şimdi stokla', desc: 'İki günlük ciro · Gıda üretimi maliyeti −%10 (40 gün)', fx: { cash: -2, mod: { unit: 0.9, days: 40 } } },
      { label: 'Bekle', desc: '%60 ihtimalle hammadde +%20 (30 gün)',
        risk: { p: 0.6, bad: { mod: { unit: 1.2, days: 30 } }, badText: 'Hasat gerçekten kötü geçti, un fiyatı fırladı.', good: {}, goodText: 'Yağmurlar geldi, fiyatlar sabit kaldı.' } },
    ] }),
  secCard('saglik', 30, { id: 'saglik_salgin', icon: '🤧', title: 'Grip salgını',
    text: () => 'Şehirde grip salgını başladı; acil servisler dolup taşıyor.', def: 0,
    opts: [
      { label: 'Ek nöbet ve aşı kampanyası', desc: 'Bir günlük ciro · Sağlık talebi +%35 (20 gün) · İtibar +6', fx: { cash: -1, mod: { demand: 1.35, days: 20 }, rep: 6 } },
      { label: 'Normal kapasiteyle çalış', desc: 'Sağlık talebi +%15 (15 gün)', fx: { mod: { demand: 1.15, days: 15 } } },
      { label: 'Muayene ücretlerini %20 artır', desc: 'Fiyat +%20 · İtibar −10 · %30 ihtimalle bakanlık uyarısı: ❤ −1', risky: true,
        fx: { price: 1.2, rep: -10 }, risk: { p: 0.3, bad: { hearts: -1 }, badText: 'Bakanlık fahiş fiyat soruşturması açtı!', good: {}, goodText: 'Tepki büyümeden geçti.' } },
    ] }),
  secCard('turizm', 20, { id: 'turizm_erken', icon: '🏖️', title: 'Erken rezervasyon',
    text: () => 'Acenteler gelecek sezon için erken rezervasyon kampanyası yapmak istiyor.', def: 1,
    opts: [
      { label: '%15 indirimle erken sat', desc: 'İki günlük ciro hemen girer · Turizm fiyatları %8 düşer', fx: { cash: 2, price: 0.92 } },
      { label: 'Kampanyaya katılma', desc: 'Hiçbir şey değişmez', fx: {} },
      { label: 'Kapasiteden fazla sat (overbooking)', desc: 'Üç günlük ciro girer · %40 ihtimalle müşteri skandalı: İtibar −15, talep −%20 (20 gün)', risky: true,
        fx: { cash: 3 }, risk: { p: 0.4, bad: { rep: -15, mod: { demand: 0.8, days: 20 } }, badText: 'Odası olmayan turistler sosyal medyada isyan etti!', good: {}, goodText: 'İptaller boşlukları doldurdu.' } },
    ] }),
  secCard('insaat', 30, { id: 'insaat_zemin', icon: '🪨', title: 'Zemin etüdü sorunu',
    text: () => 'Şantiyelerinden birinde zemin etüdü beklenenden zayıf çıktı.', def: 0,
    opts: [
      { label: 'Projeyi güçlendir', desc: 'Üç günlük ciro · İnşaat maliyeti +%10 (20 gün) · İtibar +4', fx: { cash: -3, mod: { unit: 1.1, days: 20 }, rep: 4 } },
      { label: 'Projeyi küçült', desc: 'İnşaat talebi −%20 (30 gün)', fx: { mod: { demand: 0.8, days: 30 } } },
      { label: 'Raporu görmezden gel', desc: '%35 ihtimalle çökme: ❤ −1, beş günlük ciro, İtibar −25', risky: true,
        risk: { p: 0.35, bad: { cash: -5, rep: -25, hearts: -1 }, badText: 'Binada çatlaklar çıktı, iskân iptal edildi!', good: {}, goodText: 'Bina sorunsuz teslim edildi.' } },
    ] }),
  secCard('medya', 30, { id: 'medya_program', icon: '🎙️', title: 'Tartışmalı program',
    text: () => 'Reytingi yüksek ama tartışmalı bir program kanalına geçmek istiyor.', def: 1,
    opts: [
      { label: 'Programı al', desc: 'Medya talebi +%30 (30 gün) · %35 ihtimalle RTÜK cezası: iki günlük ciro, İtibar −8',
        fx: { mod: { demand: 1.3, days: 30 } }, risk: { p: 0.35, bad: { cash: -2, rep: -8 }, badText: 'RTÜK yayın durdurma cezası verdi.', good: {}, goodText: 'Program rekor reyting aldı.' } },
      { label: 'Reddet', desc: 'İtibar +2', fx: { rep: 2 } },
    ] }),
  secCard('telekom', 30, { id: 'telekom_kesinti', icon: '📵', title: 'Şebeke kesintisi',
    text: () => 'Bir fiber hattın kopması yüzünden şebekende saatlerdir kesinti var.', def: 0,
    opts: [
      { label: 'Abonelere hediye internet', desc: 'Bir günlük ciro · İtibar +3', fx: { cash: -1, rep: 3 } },
      { label: 'Yalnız özür dile', desc: 'İtibar −4 · Telekom talebi −%8 (20 gün)', fx: { rep: -4, mod: { demand: 0.92, days: 20 } } },
    ] }),
);
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

// ---- holding sinerjileri: sektör kombinasyonları pasif bonus verir ----
// need: hepsi gerekli · any + anyN: listeden (yoksa diğer tüm sektörlerden) en az anyN tanesi
const SYNERGIES = [
  { id: 'sokak', icon: '🥐', name: 'Sokak Lezzetleri', need: ['bufe', 'kafe'], desc: 'Büfe ve Kafe talebi +%12', fx: [{ demand: 1.12, secs: ['bufe', 'kafe'] }] },
  { id: 'gida', icon: '🍲', name: 'Gıda Zinciri', need: ['market', 'restoran'], desc: 'Kafe, Market ve Restoran maliyeti −%12', fx: [{ unit: 0.88, secs: ['kafe', 'market', 'restoran'] }] },
  { id: 'yasam', icon: '🛍️', name: 'Yaşam Tarzı', need: ['kafe', 'butik'], desc: 'Kafe ve Butik talebi +%15', fx: [{ demand: 1.15, secs: ['kafe', 'butik'] }] },
  { id: 'tedarik', icon: '🚚', name: 'Tedarik Zinciri', need: ['lojistik'], any: ['bufe', 'market', 'butik'], anyN: 1, desc: 'Lojistik + Perakende: Büfe, Market ve Butik tedarik maliyeti −%20', fx: [{ unit: 0.8, secs: ['bufe', 'market', 'butik'] }] },
  { id: 'filo', icon: '🛻', name: 'Filo Yönetimi', need: ['galeri', 'lojistik'], desc: 'Lojistik maliyeti −%15, Oto Galeri talebi +%10', fx: [{ unit: 0.85, secs: ['lojistik'] }, { demand: 1.1, secs: ['galeri'] }] },
  { id: 'dijital', icon: '📡', name: 'Dijital Vitrin', need: ['tekno'], anyN: 2, desc: 'Teknoloji + 2 sektör: tüm şubelerde müşteri akışı +%15', fx: [{ demand: 1.15 }] },
  { id: 'mobilite', icon: '🔋', name: 'Elektrikli Mobilite', need: ['galeri', 'enerji'], desc: 'Oto Galeri talebi +%30, Enerji talebi +%10', fx: [{ demand: 1.3, secs: ['galeri'] }, { demand: 1.1, secs: ['enerji'] }] },
  { id: 'altyapi', icon: '⚡', name: 'Enerji Altyapısı', need: ['enerji'], anyN: 3, desc: 'Enerji + 3 sektör: tüm şubelerde kira −%20', fx: [{ rent: 0.8 }] },
  { id: 'konglo', icon: '🏛️', name: 'Konglomera', anyN: 6, desc: '6 farklı sektör: tüm maaşlar −%10', fx: [{ wage: 0.9 }] },
  { id: 'saglikturizm', icon: '🩺', name: 'Sağlık Turizmi', need: ['saglik', 'turizm'], desc: 'Sağlık ve Turizm talebi +%15', fx: [{ demand: 1.15, secs: ['saglik', 'turizm'] }] },
  { id: 'iletisim', icon: '📡', name: 'Medya ve İletişim', need: ['medya', 'telekom'], desc: 'Medya, Telekom ve Teknoloji talebi +%12', fx: [{ demand: 1.12, secs: ['medya', 'telekom', 'tekno'] }] },
];
const SYN = Object.fromEntries(SYNERGIES.map(s => [s.id, s]));
function synergyProgress(st, sy) {
  const owned = new Set(ownedSecs(st));
  const need = sy.need || [];
  const haveNeed = need.filter(x => owned.has(x)).length;
  const pool = (sy.any || SECTORS.map(s => s.id)).filter(x => !need.includes(x));
  const haveAny = Math.min(sy.anyN || 0, pool.filter(x => owned.has(x)).length);
  return { have: haveNeed + haveAny, total: need.length + (sy.anyN || 0), owned };
}
function refreshSynergy(st, quiet) {
  const prev = new Set(st.synergy || []);
  st.synergy = SYNERGIES.filter(sy => { const p = synergyProgress(st, sy); return p.have >= p.total; }).map(sy => sy.id);
  if (!quiet) for (const id of st.synergy) if (!prev.has(id)) log(st, '🔗 Holding sinerjisi aktif: ' + SYN[id].icon + ' ' + SYN[id].name + ' (' + SYN[id].desc + ')', 'syn');
}

