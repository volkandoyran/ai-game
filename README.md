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
3. **(İsteğe bağlı) Variables:** aynı sayfada *Variables* sekmesi
   - `PAGES_URL` — örn. `https://ai-game.pages.dev` (bot issue yorumuna oyun linkini ekler)
   - `GEMINI_MODEL` — önce bu denenir; sonra `gemini-4-argon`, sonra `gemini-3.8-flash`. Hiçbiri çalışmazsa Claude tek başına devam eder (ücretsiz Gemini katmanında Pro kotası 0 olabilir)
   - `CLAUDE_MODEL` — varsayılan `claude-sonnet-5-5`

Workflow kendi yazma iznini dosya içinde tanımlar; *Workflow permissions* ayarını değiştirmen gerekmez.

## Kullanım

- **Yeni oyun:** Issues → New issue. Başlık örneği: *"Neon uzay temalı, aşağıdan yukarı ateş eden, 3 canlı, boss savaşlı ve ses efektli 2D arcade oyunu"*
- **Değişiklik:** Aynı issue'ya yorum yaz: *"Lazerler daha hızlı gitsin, dokunmatik butonlar büyüsün"*
- Sadece repo sahibinin açtığı issue'lar ve yazdığı yorumlar tetikler (başkaları API bütçeni harcayamaz).

## Dosyalar

- `.github/workflows/build-game.yml` — tetikleyici ve commit/yorum adımları
- `scripts/orchestrator.mjs` — Gemini ↔ Claude köprüsü (harici paket yok, Node 20)
- `public/index.html` — yayınlanan oyun
