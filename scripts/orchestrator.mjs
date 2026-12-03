// Gemini (tasarımcı + QA) ile Claude'u (geliştirici) konuşturan köprü script.
// Harici paket gerektirmez; Node 20'nin yerleşik fetch'ini kullanır.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const GEMINI_KEY = process.env.GEMINI_API_KEY;
const CLAUDE_KEY = process.env.ANTHROPIC_API_KEY;
// Sırayla denenir: ilki kota/erişim hatası verirse sonrakine geçilir.
// Ücretsiz Gemini katmanında Pro modellerin kotası 0 olabilir; Flash genelde açıktır.
const GEMINI_MODELS = [...new Set([process.env.GEMINI_MODEL, 'gemini-4-argon', 'gemini-3.8-flash'].filter(Boolean))];
let geminiModel = null; // çalıştığı görülen model
let geminiDown = !process.env.GEMINI_API_KEY; // hiçbiri çalışmazsa Gemini adımları atlanır
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const CLAUDE_MAX_TOKENS = 32000;

const issueTitle = process.env.ISSUE_TITLE || '';
const issueBody = process.env.ISSUE_BODY || '';
const commentBody = process.env.COMMENT_BODY || '';

// Yeni issue ise başlık + açıklama; yorum ise orijinal görev bağlam olarak, yorum asıl istek olarak gider.
const task = commentBody
  ? `Orijinal görev: ${issueTitle}\n${issueBody}\n\nYeni değişiklik isteği:\n${commentBody}`.trim()
  : `${issueTitle}\n${issueBody}`.trim();

const gamePath = path.join('public', 'index.html');
const PLACEHOLDER_MARK = 'AI-GAME-STUDIO-PLACEHOLDER';
const existing = fs.existsSync(gamePath) ? fs.readFileSync(gamePath, 'utf8') : '';
const hasGame = existing && !existing.includes(PLACEHOLDER_MARK);
const currentCode = hasGame
  ? existing
  : 'Henüz kod yok. Sıfırdan mobil ve masaüstü uyumlu tek dosya HTML5 Canvas oyunu oluşturulacak.';

// Oyun public/js ve public/css altındaki dosyalara bölündü; bu sürüm yalnızca tek dosyalık HTML üretebildiği için
// index.html'in üzerine yazıp oyunu silmek yerine durur. Dosya bazlı düzenleme orkestratörün sonraki sürümünde gelir.
if (/<script\s+src="js\//.test(existing)) {
  writeSummaryEarly('⏸️ Oyun modüler yapıya taşındı (public/js, public/css). Bu orkestratör sürümü tek dosyalık HTML ürettiği için çalıştırılmadı; oyun değiştirilmedi. Dosya bazlı düzenleme desteği bir sonraki güncellemede gelir.');
  throw new Error('Modüler oyun yapısı: tek dosya üreten orkestratör çalıştırılmadı.');
}
if (!CLAUDE_KEY) { writeSummaryEarly('❌ ANTHROPIC_API_KEY secret tanımlı değil; oyun güncellenmedi.'); throw new Error('ANTHROPIC_API_KEY secret tanımlı değil.'); }
function writeSummaryEarly(text) { if (process.env.SUMMARY_FILE) fs.writeFileSync(process.env.SUMMARY_FILE, text, 'utf8'); }
if (!GEMINI_KEY) console.warn('GEMINI_API_KEY yok; Gemini adımları atlanacak, Claude tek başına çalışacak.');

// ---------- GEMINI ----------
// Gemini isteğe bağlı bir yardımcı: kullanılamazsa null döner, boru hattı Claude ile devam eder.
async function askGemini(prompt) {
  if (geminiDown) return null;
  const candidates = geminiModel ? [geminiModel] : GEMINI_MODELS;
  for (const model of candidates) {
    try {
      const text = await callGemini(model, prompt);
      geminiModel = model;
      return text;
    } catch (err) {
      console.warn(`Gemini (${model}) kullanılamadı: ${String(err.message).slice(0, 300)}`);
    }
  }
  geminiDown = true;
  console.warn('Hiçbir Gemini modeli çalışmadı; bu çalıştırmada Gemini adımları atlanıyor.');
  return null;
}

async function callGemini(model, prompt) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': GEMINI_KEY, // anahtar URL'de değil, hata loglarına sızmaz
      },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`Gemini Hatası (${res.status}): ${JSON.stringify(data.error || data)}`);
  const parts = data.candidates?.[0]?.content?.parts || [];
  // "Düşünme" parçalarını atla, sadece cevap metnini birleştir
  const text = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('');
  if (!text) throw new Error(`Gemini boş yanıt döndü: ${JSON.stringify(data).slice(0, 500)}`);
  return text;
}

// ---------- CLAUDE (streaming: uzun oyun kodlarında zaman aşımı olmasın) ----------
async function askClaude(systemPrompt, userPrompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': CLAUDE_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: CLAUDE_MAX_TOKENS,
      stream: true,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });
  if (!res.ok) throw new Error(`Claude Hatası (${res.status}): ${await res.text()}`);

  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let stopReason = null;

  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const dataLine = rawEvent.split('\n').find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const evt = JSON.parse(dataLine.slice(5).trim());
      if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
        text += evt.delta.text;
      } else if (evt.type === 'message_delta' && evt.delta?.stop_reason) {
        stopReason = evt.delta.stop_reason;
      } else if (evt.type === 'error') {
        throw new Error(`Claude stream hatası: ${JSON.stringify(evt.error)}`);
      }
    }
  }

  if (stopReason === 'max_tokens') {
    throw new Error(`Claude çıktısı ${CLAUDE_MAX_TOKENS} token sınırında kesildi; oyun yarım kalırdı, kaydedilmedi.`);
  }
  return text;
}

function extractHtml(raw) {
  let html = raw.trim();
  const fenced = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced && !html.toLowerCase().startsWith('<!doctype')) html = fenced[1].trim();
  const start = html.search(/<!doctype html|<html/i);
  if (start > 0) html = html.slice(start);
  const end = html.toLowerCase().lastIndexOf('</html>');
  if (end !== -1) html = html.slice(0, end + '</html>'.length);
  return html;
}

// Yayından önce deterministik kontrol: belge iskeleti ve satır içi her <script> bloğunun JS sözdizimi.
// Gemini QA'dan bağımsızdır; Gemini yokken de çalışır.
function validateHtml(html) {
  const lower = html.toLowerCase();
  if (!lower.startsWith('<!doctype html') || !lower.includes('<html') || !lower.includes('</html>') || !lower.includes('<body')) {
    throw new Error('Claude geçerli/eksiksiz bir HTML çıktısı üretmedi (doctype, <html>, <body> ya da </html> eksik).');
  }
  const opens = (lower.match(/<script\b/g) || []).length, closes = (lower.match(/<\/script>/g) || []).length;
  if (opens !== closes) throw new Error(`<script> etiketleri dengesiz (${opens} açılış, ${closes} kapanış).`);
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(html))) {
    const attrs = m[1].toLowerCase();
    if (/\bsrc\s*=/.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/) || [])[1];
    if (type && !/^(text|application)\/(javascript|ecmascript)$/.test(type)) continue; // json, module vb. derlenmez
    n++;
    try { new vm.Script(m[2], { filename: `inline-script-${n}.js` }); }
    catch (err) { throw new Error(`${n}. satır içi <script> bloğunda JavaScript sözdizimi hatası: ${err.message}`); }
  }
  return n;
}

const qaPassed = (v) => typeof v === 'string' && /ONAYLANDI/i.test(v) && !/HATA\s*:/i.test(v);

function writeSummary(text) {
  if (process.env.SUMMARY_FILE) fs.writeFileSync(process.env.SUMMARY_FILE, text, 'utf8');
}

const CLAUDE_SYSTEM =
  'Sen uzman bir HTML5 Canvas oyun geliştiricisisin. Yanıt olarak SADECE geçerli, eksiksiz, tek dosya HTML kodu döndür. ' +
  'Markdown kod bloğu (```html) veya açıklama ekleme; doğrudan <!DOCTYPE html> ile başla ve </html> ile bitir. ' +
  'Harici dosya, CDN veya kütüphane kullanma.';

const GAME_RULES = `Kurallar:
- Oyun tek bir self-contained HTML dosyasında çalışmalı (harici resim/ses dosyası yok; tüm grafikler Canvas çizimi, sesler prosedürel Web Audio API).
- Hem dokunmatik ekran (mobil butonlar/sürükleme) hem klavye desteklemeli; ekran boyutuna uyum sağlamalı.
- Skor, can, başlatma ekranı ve Game Over / Yeniden Oyna akışı eksiksiz olmalı.`;

const qaPrompt = (code) => `
Aşağıdaki HTML5 oyun kodunu syntax hatası, eksik kapanış etiketi veya oyunun çalışmasını engelleyecek bariz bir bug açısından kontrol et.
Sorun yoksa sadece "ONAYLANDI" yaz. Kritik bir hata varsa "HATA:" ile başlayıp kısaca açıkla.

${code}
`;

async function run() {
  console.log(`Modeller: Gemini=${GEMINI_MODELS.join(' → ')}, Claude=${CLAUDE_MODEL}`);
  const updateNote = hasGame
    ? 'Bu bir GÜNCELLEME: mevcut oyunu koru, sadece istenen değişiklikleri ve gerekli düzeltmeleri uygula.'
    : '';

  console.log('1/3 Gemini oyun tasarım planını hazırlıyor...');
  const designSpec = await askGemini(`
Sen kıdemli bir 2D oyun tasarımcısı ve teknik mimarsın.
Kullanıcı isteği:
"""
${task}
"""

Mevcut oyun kodu:
\`\`\`html
${currentCode}
\`\`\`

Görevin: Claude'un doğrudan eksiksiz HTML5/Canvas/JS koduna dökebileceği net, hatasız bir teknik spesifikasyon yazmak.
${updateNote}
${GAME_RULES}
Sadece teknik tasarım planını yaz.
`);

  console.log(designSpec ? '2/3 Claude oyunu kodluyor...' : '2/3 Gemini yok; Claude tasarlayıp kodluyor...');
  const claudePrompt = designSpec
    ? `Teknik Tasarım Planı:\n${designSpec}\n\nMevcut Kod:\n${currentCode}`
    : `Kullanıcı isteği:\n"""\n${task}\n"""\n\nÖnce kısaca kafanda tasarla, sonra oyunu yaz.\n${updateNote}\n${GAME_RULES}\n\nMevcut Kod:\n${currentCode}`;
  let html = extractHtml(await askClaude(CLAUDE_SYSTEM, claudePrompt));
  validateHtml(html);

  console.log('3/3 Gemini son kalite kontrolü yapıyor...');
  let qaVerdict = (await askGemini(qaPrompt(html)))?.trim() ?? null;
  console.log('QA Sonucu:', qaVerdict ?? 'atlandı (Gemini yok)');

  let fixed = false;
  if (qaVerdict && !qaPassed(qaVerdict)) {
    console.log('QA hata buldu, Claude düzeltme turu yapıyor...');
    html = extractHtml(
      await askClaude(
        CLAUDE_SYSTEM,
        `Kalite kontrol şu sorunu buldu:\n${qaVerdict}\n\nSorunu düzelt ve kodun tamamını döndür.\n\nKod:\n${html}`
      )
    );
    validateHtml(html);
    // ikinci kontrol yapılamazsa (Gemini düştü) ilk hatalı karar geçerli kalır: onaysız kod yayınlanmaz
    qaVerdict = (await askGemini(qaPrompt(html)))?.trim() ?? qaVerdict;
    console.log('2. QA Sonucu:', qaVerdict);
    fixed = true;
    if (!qaPassed(qaVerdict)) {
      const report = `❌ Kalite kontrol düzeltme turundan sonra da başarısız. Oyun dosyası DEĞİŞTİRİLMEDİ; önceki sağlam sürüm korunuyor.\n\n**QA raporu:**\n${qaVerdict.slice(0, 1500)}`;
      writeSummary(report);
      throw new Error('QA ikinci kontrolde de başarısız; public/index.html yazılmadı.');
    }
  }

  const qaSkipped = !qaVerdict;
  if (qaSkipped) console.warn('UYARI: Gemini QA yapılamadı. Yalnızca HTML/JS sözdizimi kontrolü ve tarayıcı testleri bu sürümü doğruluyor.');

  // geçici dosyaya yaz, sonra tek adımda yerine taşı: yarım yazılmış oyun dosyası oluşmaz
  fs.mkdirSync('public', { recursive: true });
  const tmp = gamePath + '.tmp';
  fs.writeFileSync(tmp, html, 'utf8');
  fs.renameSync(tmp, gamePath);
  console.log('Oyun başarıyla public/index.html olarak kaydedildi!');

  if (process.env.SUMMARY_FILE) {
    const link = process.env.PAGES_URL ? `\n\n🎮 Oyna: ${process.env.PAGES_URL}` : '';
    const team = geminiModel ? `${CLAUDE_MODEL} + ${geminiModel}` : `${CLAUDE_MODEL}, Gemini kullanılamadı`;
    const qaLine = qaSkipped
      ? '⚠️ **YAPILMADI** (Gemini kullanılamadı). Bu sürüm yapay zekâ QA onayı almadı; yalnızca sözdizimi kontrolü ve otomatik tarayıcı testleri çalıştı.'
      : 'ONAYLANDI';
    const summary =
      `${qaSkipped ? '⚠️ Oyun güncellendi, ancak kalite kontrol atlandı' : '✅ Oyun güncellendi'} (${team}).${link}\n\n` +
      `**Kalite kontrol:** ${qaLine}` +
      (fixed ? '\n\n_İlk sürümde hata bulundu, otomatik bir düzeltme turu yapıldı._' : '') +
      `\n\nDeğişiklik istemek için bu issue'ya yorum yazman yeterli.`;
    fs.writeFileSync(process.env.SUMMARY_FILE, summary, 'utf8');
  }
}

run().catch((err) => {
  console.error(err);
  // özel bir rapor yazılmadıysa genel hata raporu; oyun dosyasına dokunulmadı
  if (process.env.SUMMARY_FILE && !fs.existsSync(process.env.SUMMARY_FILE)) {
    writeSummary(`❌ Oyun güncellenemedi; public/index.html değiştirilmedi.\n\n**Hata:** ${String(err && err.message || err).slice(0, 1500)}`);
  }
  process.exit(1);
});
