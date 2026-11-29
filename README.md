# ai-game — Otonom Bulut Oyun Stüdyosu

Telefondan bir **Issue** açarsın → GitHub Actions uyanır → **Gemini** oyunu tasarlar → **Claude** kodlar → Gemini kontrol eder (hata varsa Claude bir kez düzeltir) → `public/index.html` commit'lenir → **Cloudflare Pages** yayınlar → bot issue'ya sonucu ve oyun linkini yazar.

## Kurulum (sadece tarayıcıdan)

1. **Secrets:** Settings → Secrets and variables → Actions → *New repository secret*
   - `GEMINI_API_KEY` — Google AI Studio
   - `ANTHROPIC_API_KEY` — Anthropic Console
2. **Cloudflare Pages:** Workers & Pages → Create → Pages → Connect to Git → bu repo
   - Framework preset: `None`
   - Build command: *(boş)*
   - Build output directory: `public`
   - Repoyu **Workers** olarak bağladıysan (Workers Builds), ayar kökündeki `wrangler.jsonc` dosyasındadır: Worker adı `ai-game`, yayınlanan klasör `public`. Adres `https://ai-game.<hesap-adın>.workers.dev` olur.
   - Kurulum bitince Cloudflare sana bir adres verir: Workers & Pages → proje → *Visit* / *Deployments*. **Oyunun adresi budur.** `ai-game.pages.dev` adı başka bir hesapta kayıtlı olduğu için Cloudflare projeye genellikle `ai-game-xxxx.pages.dev` gibi ekli bir ad verir; `https://ai-game.pages.dev` başkasının sitesidir, bu repoyu göstermez.
3. **(İsteğe bağlı) Variables:** aynı sayfada *Variables* sekmesi
   - `PAGES_URL` — Cloudflare'in verdiği kendi adresin, örn. `https://ai-game-xxxx.pages.dev` (bot issue yorumuna oyun linkini ekler)
   - `GEMINI_MODEL` — önce bu denenir; sonra `gemini-4-argon`, sonra `gemini-3.8-flash`. Hiçbiri çalışmazsa Claude tek başına devam eder (ücretsiz Gemini katmanında Pro kotası 0 olabilir)
   - `CLAUDE_MODEL` — varsayılan `claude-sonnet-5-5`

Workflow kendi yazma iznini dosya içinde tanımlar; *Workflow permissions* ayarını değiştirmen gerekmez.

## Kullanım

- **Yeni oyun:** Issues → New issue. Başlık örneği: *"Neon uzay temalı, aşağıdan yukarı ateş eden, 3 canlı, boss savaşlı ve ses efektli 2D arcade oyunu"*
- **Değişiklik:** Aynı issue'ya yorum yaz: *"Lazerler daha hızlı gitsin, dokunmatik butonlar büyüsün"*
- Sadece repo sahibinin açtığı issue'lar ve yazdığı yorumlar tetikler (başkaları API bütçeni harcayamaz).

## Şu anki oyun: Holding Başkanı

`public/index.html` tek dosyalık bir holding yönetim oyunu (issue #1):

- Mahalle esnafı olarak 150 Bin ₺ ile başla; Büfe, Kafe, Market, Restoran, Butik, Oto Galeri, Lojistik, Teknoloji ve Enerji sektörlerine gir. Her sektörde 8 şubeye kadar aç, şubeleri 5 seviyeye kadar yükselt, reklam kampanyası yap.
- **Kariyer merdiveni:** Mahalle Esnafı → Semt Tüccarı (500 Bin) → Zincir Patronu (5 Mn) → Sanayici (50 Mn) → Holding Başkanı (1 Mr). Her terfi kutlanır ve yeni sektörlerin, Banka & Kredi'nin, Rakip Satın Alma'nın kilidini açar.
- **Otomasyon isteğe bağlı:** (bkz. Yönetim seviyeleri) her şubede *Otomatik stok* (stok sorumlusu), *Otomatik fiyat* ve *Otomatik kadro* (müdür) anahtarları var; sektör direktörü açılırsa şube açma/yükseltmeyi o yapar. Hepsi kapalıyken her şeyi elle yönetirsin.
- **Karar kartları:** birkaç haftada bir tedarik krizi, belediye denetimi, viral olma, kur şoku, rakip fiyat kırması, grev, vergi denetimi gibi kartlar 2-3 seçenek sunar. Riskli (🎲) seçenekler güveni (❤) ve holding itibarını (⭐) yakabilir. Ayarlar: *Kart gelince duraklat* (varsayılan açık), *Danışman otomatik karar versin* (varsayılan kapalı).
- **Holding sinerjileri:** sektör kombinasyonları pasif bonus verir (ör. Lojistik + Perakende = tedarik maliyeti −%20, Teknoloji + 2 sektör = tüm şubelerde +%15 müşteri). Holding sekmesinde sinerji ağacı olarak görünür.
- **Finans:** faizli kredi (30/90/180 gün), 5 gün üst üste ödenmeyen taksit kalp götürür; 30 günde bir kademeli kurumlar vergisi (%15 / %20 / %25 / %30 dilimleri, zarar devreder); satılık rakip işletmeleri satın alıp bünyeye katma.
- **Güven ve kayyum:** 10 gün eksi bakiye, ödenmeyen kredi, riskli kararlar ve çöken itibar kalp götürür; 90 gün sorunsuz yönetim bir kalbi geri getirir. Kalpler biterse oyun hemen bitmez: 30 günlük kayyum süreci başlar, yatırımlar donar. Varlık satıp kasayı artıya çevirir ve 5 gün üst üste kârda kalırsan holding 1 kalple kurtulur, yoksa iflas.
- **Toplu işlemler (10x hız için):** her sektör kartında *Tüm Şubeleri +1 Yükselt* ve *Eksik Kadroları Doldur* (stokçu, müdür, direktör) butonları; toplam maliyet görünür, bakiye yetmezse pasif. Hisselerde *Hedef Kâr* ve *Zarar Durdur* otomatik emirleri.
- **Şirket Kasası / Kişisel Servet:** üst bardaki bakiye şirket kasasıdır, 👛 kişisel servettir. Yönetim Kurulu panelinden aylık Başkan maaşı bağlanır, temettü dağıtılır (%10 stopaj; aşırı temettü itibarı düşürür, büyümeyi yavaşlatır) ya da kişisel servetten sermaye konur. Başkanlık Koleksiyonu yalnızca kişisel servetle alınır.
- **Merkez Ofis (C-Level):** Zincir Patronu rütbesinde CFO (faiz, vergi, temettü), CMO (talep, itibar kaybı) ve COO (açılış/yükseltme maliyeti, tedarik krizi hasarı); 5 seviye, yıldız transferi ve görevden alma.
- **Yönetim Politikası:** kartlar Manuel, Danışman, İtibarı koru ya da Nakdi koru politikasıyla otomatik çözülebilir (isteğe bağlı; riskli seçenek asla otomatik seçilmez).
- **Geç oyun dengesi:** sektör pazar payı %80'i aşınca Rekabet Kurumu soruşturması; Sanayici rütbesinde 100 Mn–1 Mr ₺'lik Mega Projeler (Teknokent, Yenilenebilir Enerji Ağı, Global Medya Grubu, Yatırım Bankası) şirket değerini katlar ve kalıcı bonus verir.
- **Prestij:** 1 milyar ₺'de *Global Holding Kur* ile sıfırdan başla, Kurucu Vizyonu (🔮) kazan; başlangıç sermayesi, ucuz yönetici, ekstra kalp, talep, tedarik ve kredi perkleri kalıcıdır (`holding-meta-v1` kaydında).
- **Borsa & Gayrimenkul (Finans alt sekmeleri):** 8 hisse (farklı oynaklık ve temettü, olaylara ve analist söylentilerine tepki verir) ve kira getiren 5 mülk türü (Dükkan, Plaza Katı, Rezidans, Lojistik Merkezi, AVM; riskleri farklı).
- **Başkanlık Koleksiyonu (Holding sekmesi):** klasik otomobil, yalı, iş jeti, sanat galerisi, süper yat, Süper Lig kulübü; kalıcı ⭐ itibar, unvan rozeti ve prestij çarpanı.
- **Canlı haber bandı:** üst barın altında sabit, okunaklı hızda (oyun hızından bağımsız) akan GÜNDEM bandı; hisse fiyatları, olaylar ve birkaç gün önceden kulis/analist ipuçları.
- **İki satırlı üst panel:** 1. satırda 🏢 Şirket Kasası, 👛 Kişisel Servet, hız ve ses; 2. satırda Gün, Unvan, ⭐ ve ❤. Kasaya dokununca Net Değer ve Günlük Kâr özet kartı açılır; aynı özet 📊 Rapor'un en üstünde.
- **Kademeli açılım:** oyun tek hedefle başlar (ilk tezgâhı aç). Finans sekmesi 250 Bin ₺ net değerde, Holding sekmesi 1 Mn ₺ net değerde ya da 2. sektöre girince açılır (animasyonlu). Eski kayıtlarda ulaşılmış eşiklerin sekmeleri açık gelir.
- **🎓 Başlangıç Rehberi (v13):** ilk 10 dakika ve ilk saat için 11 adım: tezgâhı aç → gelir/gideri incele → stok al → fiyatı ayarla → ekibi büyüt → ilk büyüme kararı → otomasyonu dene → Finans → 2. sektör → Yönetim Kurulu hedefi → Zincir Patronu. Her adım kısa bir açıklama ve küçük bir nakit ödülü verir (5 Bin–100 Bin ₺). Kartından ya da Ayarlar'dan gizlenebilir; ilerlemiş eski kayıtlarda kapalı gelir. Erken sektör sayfası sadedir: bölge seçimi ikinci bölge açılınca, direktör ikinci şubeden sonra, uzmanlaşma ilk yükseltmeden sonra görünür.
- **🏁 Rakip Holdingler (v14):** Kartal Holding, Demirtaş Grup ve Atlas Global seninle aynı ekonomide büyür (Atlas yaklaşık milyar seviyesinde seninle yarışır, sonra 40 Mr tavanına doğru tırmanır). Holding sekmesinde sıralama; odak sektörlerinde %40'tan fazla pazar payı tutarsan yavaşlarlar. Ara sıra 20 günlük fiyat savaşı açarlar (%50 pazar payı etkiyi yarıya indirir); krizde zayıf düşen rakip konkordato ilan eder ve 4–5 şubesini batık şirket olarak ucuza satar.
- **💥 Büyük Ekonomik Kriz (v14):** Sanayici rütbesinden sonra birkaç yüz günde bir: 10 günlük kulis uyarısı → panik (talep ×0,8, borsa çöküşü, kredi limiti ×0,6, faiz ×1,35, mülk ×0,85) → durgunluk → toparlanma (talep ×1,08). İsteğe bağlı 🛡️ Tasarruf planı: maaşlar −%15, talep −%4, ⭐ −3.
- **🏅 Başarımlar ve milyar sonrası (v14):** 16 uzun vadeli başarım (her biri ⭐ +2 ve Global Holding kurarken +1 🔮). 1 milyardan sonra yeni rütbeler: 🌍 Dünya Devi (10 Mr, vizyon +%25) ve 🪐 Küresel İmparator (100 Mr, vizyon +%50); rakip sıralamasında birinciliği korumak da hedef.
- **💼 Servet ayrımı (v15):** Holding sekmesinde Servet Tablosu: şirketlerin toplam değeri, şirket kasası ve borçları, holding net değeri, kişisel nakit, kişisel gayrimenkul, koleksiyon ve kişisel borçlar ayrı. 🏡 Kişisel gayrimenkul (daire, villa, rezidans, zeytin çiftliği) yalnızca kişisel servetle ya da kişisel konut kredisiyle (%30 peşinat, %12 faiz, 360 gün) alınır; kirası kişisel servete akar, ödenmeyen taksitte banka yalnızca o mülkü satar. Kredi limiti, tedarikçi vadesi, satın almalar ve kurul ödülleri yalnızca holding net değerine bakar.
- **🧭 Arayüz düzeni (v16):** Holding sekmesi tek uzun liste yerine beş konuya ayrıldı: 🏛️ Yönetim (kurul hedefleri, Yönetim Kurulu, politika, C-Level, itibar), 🎖️ Kariyer (rütbe, kriz, rakip holdingler, başarımlar), 🏗️ Büyüme (mega projeler, sinerjiler), 👛 Kişisel (servet tablosu, kişisel mülk, koleksiyon, Kurucu Vizyonu), 🗺️ Pazarlar. Dikkat isteyen konuda kırmızı nokta. Sektör listesinde sinerji rozetleri tek yerde, toplu işlerden yalnızca yapılabilir olan görünür. Sektör sayfasında yönetim ve strateji ayarları 3+ şubede tek satıra katlanır, şube listesi öne çıkar. Renkli düğme yalnızca şu an yapılabilir işi gösterir; Rapor'da günlük kâr 7 günlük ortalama (vergi günü yanıltmasın).
- **🧾 Muhasebe düzeltmeleri (v17):** Çevrimdışı kazanç brifing açıkken sayfa yenilense de yalnızca bir kez işlenir. Kart ödemeleri, cezalar, reklam ve işe alım bedelleri, kurul primleri o günün kâr/zararına ve Rapor'a yazılır. Kredi faizi borca peşin eklenmez, her taksitte faiz kısmı gider yazılır (vergiden düşer); erken kapatma kalan anapara + %1 komisyondur. Ayarlar'daki Rehber düğmesi düzeldi; çevrimdışı brifing olay günlüğü doluyken de yaşanan olayları gösterir.
- **📈 Holding Terminali (v18):** Rapor sekmesi ilk sıradaki **Panel** oldu ve holding açıldıktan sonra oyun bu ekranla açılır. Lacivert-altın terminal kutusunda toplam şirket değeri (30 günlük değişimle), günlük net kâr ve ciro (7 gün ort.), kişisel servet, şirket kasası, toplam borç, itibar, büyüme oranı, hisse değeri (halka arz edilmedi) ve son gelişmeler. Beş grafik: son 7 gün gelir-gider, şirket değeri geçmişi (haftalık, 10 yıl), sektöre göre ciro, şube karşılaştırma (en iyi 5, en zayıf 3), kasa ve borç (120 gün); her çubuk ve noktada dokununca ya da üzerine gelince değer ipucu. Rakip ya da batık şirket alma, konut, mega proje ve kredi ikinci dokunuşta onaylanır.
- **🗺️ Pazarlar (Holding alt sekmesi):** Mahalle → İlçe → İstanbul/Ankara/İzmir → 7 Türkiye bölgesi → Almanya, Orta Doğu, Japonya, Kuzey Amerika (prestij gerekir). Her bölgenin talep ve maliyet çarpanı var; şube ve ciro eşiğini geçince *Pazar Lideri* rozeti ve o bölgede kalıcı +%15 ciro.
- **📜 İhale Masası (Finans alt sekmesi):** 15 günde bir 3 süreli ihale. Kâr marjı kaydırıcısıyla teklif ver: yüksek teklif yapay zekâ rakiplere kaybeder, düşük marj maliyet aşımında zarar ve ⭐ kaybettirir. Kazanılan iş süresince günlük hakediş ve itibar getirir.
- **İhale ve sözleşme (v12):** her ihalede 1–4 rakip %5–40 marjla teklif verir; en düşük marjı geçmen ve idarenin yeterlilik değerlendirmesinden geçmen gerekir (itibar, pazar payı, boş kapasite, kadro doluluğu, stok, finansal güç). *Hızlı teslim* süreyi %25 kısaltır, şansı artırır ama iş yükünü 1,4 katına çıkarır. Kazanılan sözleşme sektördeki şubelerin kapasitesinin bir kısmını bağlar (o kadar az müşteriye hizmet verilir); kapasite aşılırsa teslimat gecikir, hakedişten %30 ceza kesilir ve itibar düşer. Kaybedince sonucu (rakip marjı ya da yeterlilik) görürsün.
- **Batık şirket kurtarma (v12):** 75 gün içinde 10 gün üst üste dört şart birlikte sağlanmalı: müdürlü yönetim, kâr, devralınan borcun günlük taksitini karşılayan nakit akışı ve %75'e toparlanmış müşteri itibarı.
- **🤝 Pazarlık:** mülk ve rakip şirket alırken *Pazarlık Yap*; 3 turda satıcının sabır çubuğu bitmeden indirim koparmaya çalış. Satıcının gizli indirim tabanı karakterine (⏱️ Aceleci, ⚖️ Dengeli, 🪨 İnatçı), ilanın süresi dolmak üzereyse aciliyetine, itibarına, son 120 günde kaç satıcıyı masadan kaldırdığına ve borsanın havasına bağlıdır; −%5 bile garanti değildir. Aynı ilan için taban 30 gün hafızada kalır, kalkıp yeniden oturmak yeni zar atmaz. Sabır biterse satıcı 10 gün masaya dönmez. Pazarlık sürerken oyun duraklar.
- **Şirket ve kişisel servet ayrımı:** kredi limiti yalnızca şirket varlıklarına bakar (%60; kredi borcu ve eksi kasa düşülür). Kişisel servet ve koleksiyon limiti büyütmez. Batık şirketin borcu ancak kredi kapasitesine sığarsa devralınır ve yapılandırma faiziyle 90 günlük krediye döner.
- **Yönetim seviyeleri (v10):** her sektörde *Manuel* (her şey sende, yönetici maaşı yok), *Yardımcı* (şube kartında ücretsiz fiyat/ekip önerisi, tek dokunuşla uygula), *Yarı otomatik* (stok ve fiyat yöneticide, ekip sende) ya da *Tam otomatik* (stok, fiyat, ekip). Yeni şubeler sektörün seviyesine uyar; büyüme için direktör ayrıca atanır. Müdür kademesi: 🎓 Stajyer (maaş ×0,6, yavaş ve kaba fiyat, talep −%3), 👔 Deneyimli (×1, talep +%5), 🏆 Uzman (×1,6, hızlı, talep +%12; yükseltilmiş büyük şubelerde kendini öder). Üst kademeye geçiş işe alım bedellidir. Yönetici maaşları düşürüldü: tam otomasyon, her üç günde öneri uygulayan dikkatli bir oyuncunun kârının ~%85–95'ine ulaşır, ilgisiz elle yönetimin 2 katından fazlasını kazanır.
- **Zaman ve stok (v9):** 1x hızda bir gün 4 saniye sürer (3x ≈ 1,3 sn, 10x 0,4 sn); ekonomi gün bazında hesaplandığı için hız sonucu değiştirmez. Elle stoklanan bir şubede stok 1,5 günün altına inince bildirim gelir; Ayarlar'daki *Stok azalınca oyunu duraklat* açıksa oyun durur. Sektör sayfasındaki *Toplu Stok Siparişi* elle stoklanan bütün şubeleri 3/5/7/14 güne tamamlar (nakit yetmezse oranlı); taze ürünlü sektörlerde bozulma uyarısı gösterir. Otomatik stok isteğe bağlı kalır.
- **Sektör profilleri (v8):** sektörler aynı stratejiyle oynanmaz. Büfe hızlı nakit, düşük risk, sınırlı büyüme (~30 günde geri döner). Kafe ve restoran personel yoğun, taze ürünleri her gün bozulur. Market ince marjlı ve çok istikrarlı. Butik pahalı cadde kirası ve moda riski taşır. Oto galeri az ama büyük satışla çok dalgalıdır. Lojistik personel yoğun ve istikrarlı. Teknoloji 45 günde açılır, seviye atladıkça katlanarak büyür. Enerji ~100 günde geri döner ama neredeyse risksizdir. Her sektörün günlük talep oynaklığı, stok bozulması, açılış rampası, personel ve kira yükü farklıdır; sektör kartında özet etiket görünür.
- **Gayrimenkul (v8):** mülk, alındığı andaki genişleme bölgesinde olur (pahalı bölgede kira ve değer artışı yüksek). Her gün bakım ve emlak vergisi ödenir. Kiracı çıkarsa mülk 10–30 gün boş kalır; durgunlukta ve ayı piyasasında kiracı kaybı artar, değer düşer. Satış fiyatı piyasaya ve doluluğa göre %75–95 arasıdır.
- **Tedarikçi vadesi:** kasa geçici olarak eksiye düşerse otomatik stok, kârlı şubeleri günde en çok 3 günlük satışla beslemeye devam eder (toplam eksi bakiye şirket varlıklarının %60'ını aşamaz). Eksi bakiyenin ❤ cezası sürer.
- **🎯 Yönetim Kurulu Hedefleri (isteğe bağlı):** her 60 günde kurul 3 hedef önerir (yeni bölgede liderlik, 2 ihale, yeni sektör, ⭐ hedefi, kredisiz %30 büyüme, yeni şubeler). Birini üstlenirsen 60 günde tamamlayınca kasaya prim, sana kişisel prim ve ⭐ +4; kaçırırsan ⭐ −3.
- **Bölgeye özel kurallar:** İstanbul turizmi (kafe/restoran/butik +%15, kira +%25), Ankara başkent (devlet ihalelerinde +%15 şans), İzmir Ege mutfağı, Avrupa sıkı denetim cezaları, Orta Doğu dalgalı tedarik maliyeti, Japonya kalite takıntısı, Kuzey Amerika fiyat savaşları.
- **⚙️ Sektör uzmanlaşması (isteğe bağlı):** sektörde bir şube 3. seviyeye ulaşınca *Butik/Premium* (müşteri %30 pahalıyı kabul eder, kapasite −%20) ya da *Hızlı Zincir* (kapasite +%35, birim maliyet −%12, %10 ucuz fiyat beklentisi) seçilir; ilk seçim ücretsiz, değişim bedelli.
- **📈 Borsa Kokpiti arayüzü:** koyu, cam efektli yapışkan üst panel ve altın çerçeveli kasa; dar telefonlarda kasa 3 anlamlı basamakla kısalır. Açılış ekranı bir *Başkanlık Dosyası*: 1 Mr rekor çubuğu ve 3 başlangıç profili (Mahalle Esnafı, Genç Girişimci: +%10 itibar / −%10 nakit, Eski Bankacı: +50 Bin ₺ / −1 ❤). Şehirde 30 günlük gündüz-gün batımı-gece döngüsü, gece sarı pencereler, Pazar Lideri binalarında yanıp sönen işaret ışığı, en kârlı binalarda +₺ ve stoksuzlarda "! STOK" baloncukları. Sektör sayfasında bölge filtresi ve Detaylı/Kompakt görünüm (8+ şubede kompakt), stoksuz şubede kırmızı uyarı. Pazarlıkta 3 parçalı sabır çubuğu, "Satıcı masadan kalkmak üzere!" uyarısı ve tekliflerde risk etiketi (Güvenli → Kumar). Çevrimdışı dönüşte 3 maddelik *Sabah Brifingi*, terfide 2 saniyelik altın *YENİ UNVAN* şeridi. Escape açık pencereyi kapatır.
- **🩹 Batık şirket kurtarma:** ara sıra borçlu ama potansiyelli şirketler ucuza satılır (borç 90 günlük krediye dönüşür). Müdür atayıp 60 gün içinde 5 gün üst üste kâra geçirirsen şirket yeniden değerlenir ve net değerin sıçrar.
- **Çevrimdışı simülasyon (v11):** 5 dk–8 saat yoklukta (1 saat ≈ 10 gün) geçen günler normal oyunla aynı simülasyonla işlenir: müdürlü/direktörlü şubeler satar, stok tükenir ve yenilenir, maaş, kira, kredi taksiti, vergi, sözleşme hakedişi, emlak ve olaylar işler; kartlar güvenli seçenekle çözülür. Müdürsüz şubeler kepenk kapatır (satış ve maaş yok, kira sürer). Dönüşte *Sabah Brifingi* gerçek kasa ve net değer değişimini, ödenen maaş/kira/taksit/vergiyi ve önemli olayı gösterir. Ayarlar'dan kapatılabilir.
- **Mobil uygulama (PWA):** `public/manifest.json`, `public/sw.js` ve ikonlarla "Ana Ekrana Ekle" denince tam ekran açılır, internet yokken de çalışır. Telefonda sekmeler alt gezinme çubuğundadır, dokunma alanları en az 44px.
- Oyun tarayıcıda otomatik kaydedilir (`holding-save-v1`; eski kayıtlar otomatik taşınır). Hız: duraklat / 1x / 3x / 10x (klavye: Boşluk, 1, 2, 3; M ses). Sesler Web Audio ile sentezlenir, dosya yok.

## Testler

Tarayıcı testleri Playwright ile çalışır (oyunun kendisi hiçbir paket kullanmaz):

```bash
npm i -g playwright && npx playwright install chromium   # bir kez
node tests/game.test.cjs
```

Testler oyunu gerçek Chromium'da açar; stok, fiyat ve kadro otomasyonunu, direktörü, karar kartlarını, sinerjileri, krediyi, vergiyi, satın almayı, rütbe kilitlerini, prestiji, eski kayıt taşımayı, iflas ve kazanma ekranlarını, telefon ekranında taşmayı ve bot simülasyonuyla ekonomi dengesini kontrol eder; borsa, gayrimenkul, koleksiyon, haber bandı, çevrimdışı kazanç ve PWA (service worker ile çevrimdışı açılış) testleri de vardır.

## Dosyalar

- `.github/workflows/build-game.yml` — tetikleyici ve commit/yorum adımları
- `scripts/orchestrator.mjs` — Gemini ↔ Claude köprüsü (harici paket yok, Node 20)
- `public/index.html` — yayınlanan oyun (tek dosya)
- `public/manifest.json`, `public/sw.js`, `public/icon-*.png` — PWA dosyaları
- `tests/game.test.cjs` — oyunun tarayıcı testleri
