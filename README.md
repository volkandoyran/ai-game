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

- 150 Bin ₺ ile başla; Büfe, Kafe, Market, Restoran, Butik, Oto Galeri, Lojistik, Teknoloji ve Enerji sektörlerine **istediğin sırayla** gir.
- Her sektörde 8 şubeye kadar aç, şubeleri 5 seviyeye kadar yükselt, reklam kampanyası yap.
- **Otomasyon isteğe bağlı:** her şubede *Otomatik stok* (stok sorumlusu), *Otomatik fiyat* ve *Otomatik kadro* (müdür) anahtarları var; sektör direktörü açılırsa şube açma/yükseltmeyi o yapar. Hepsi kapalıyken her şeyi elle yönetirsin. Ayarlar sekmesinden yeni şubeler için varsayılanlar ve toplu aç/kapat var.
- 10 gün üst üste borçta kalırsan banka güveni (❤) gider; üçü giderse iflas. 1 milyar ₺ net değerde Holding Başkanı olursun.
- Oyun tarayıcıda otomatik kaydedilir. Hız: duraklat / 1x / 3x / 10x (klavye: Boşluk, 1, 2, 3; M ses).

## Testler

Tarayıcı testleri Playwright ile çalışır (oyunun kendisi hiçbir paket kullanmaz):

```bash
npm i -g playwright && npx playwright install chromium   # bir kez
node tests/game.test.cjs
```

Testler oyunu gerçek Chromium'da açar; stok, fiyat ve kadro otomasyonunu, direktörü, iflas ve kazanma ekranlarını, kaydı, telefon ekranında taşmayı ve bot simülasyonuyla ekonomi dengesini kontrol eder.

## Dosyalar

- `.github/workflows/build-game.yml` — tetikleyici ve commit/yorum adımları
- `scripts/orchestrator.mjs` — Gemini ↔ Claude köprüsü (harici paket yok, Node 20)
- `public/index.html` — yayınlanan oyun
- `tests/game.test.cjs` — oyunun tarayıcı testleri
