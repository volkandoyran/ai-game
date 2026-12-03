// AI boru hattı (scripts/orchestrator.mjs) QA kapısı testleri.
// Ağ çağrıları sahte fetch ile taklit edilir; gerçek API anahtarı gerekmez.
// Çalıştırma: node tests/orchestrator.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORCH = path.join(ROOT, 'scripts', 'orchestrator.mjs');
const OLD = '<!DOCTYPE html><html><body><script>window.OLD=1</script></body></html>';
const GOOD = '<!DOCTYPE html><html><head></head><body><canvas></canvas><script>const a = 1; window.G = { a };</script></body></html>';
const BROKEN_JS = '<!DOCTYPE html><html><body><script>function x( { return 1 </script></body></html>';

// sahte fetch: Claude akışı MOCK_HTML döndürür; Gemini MOCK_QA sırasını (|| ile ayrılmış) tüketir, "down" = 503
const MOCK = `
const qa = (process.env.MOCK_QA || '').split('||'); let qi = 0;
const cl = process.env.MOCK_CLAUDE ? JSON.parse(process.env.MOCK_CLAUDE) : []; let ci = 0;
globalThis.fetch = async (url, opts) => {
  url = String(url);
  if (url.includes('anthropic.com')) {
    const ev = (o) => 'event: x\\ndata: ' + JSON.stringify(o) + '\\n\\n';
    if (process.env.MOCK_LOG) (await import('node:fs')).appendFileSync(process.env.MOCK_LOG, JSON.parse(opts.body).messages[0].content + '\\n@@@@\\n');
    const text = process.env.MOCK_CLAUDE ? cl[Math.min(ci++, cl.length - 1)] : process.env.MOCK_HTML;
    const body = ev({ type: 'content_block_delta', delta: { type: 'text_delta', text } }) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } });
    return new Response(body, { status: 200 });
  }
  // tasarım çağrısı (QA istemi değil) kuyruğu tüketmez
  const isQa = String(opts && opts.body).includes('ONAYLANDI');
  const v = isQa ? qa[Math.min(qi++, qa.length - 1)] : (qa[0] === 'down' ? 'down' : 'Teknik plan');
  if (v === 'down') return new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 503 });
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: v }] } }] }), { status: 200 });
};`;

const results = [];
function run(name, { html, qa, gemini = true }, check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-'));
  fs.mkdirSync(path.join(dir, 'public'));
  fs.writeFileSync(path.join(dir, 'public', 'index.html'), OLD);
  fs.writeFileSync(path.join(dir, 'mock.mjs'), MOCK);
  const summary = path.join(dir, 'summary.md');
  const r = spawnSync(process.execPath, ['--import', path.join(dir, 'mock.mjs'), ORCH], {
    cwd: dir, encoding: 'utf8',
    env: { PATH: process.env.PATH, ANTHROPIC_API_KEY: 'test', ...(gemini ? { GEMINI_API_KEY: 'test' } : {}), MOCK_HTML: html, MOCK_QA: qa || '', ISSUE_TITLE: 't', SUMMARY_FILE: summary },
  });
  const out = { code: r.status, game: fs.readFileSync(path.join(dir, 'public', 'index.html'), 'utf8'), summary: fs.existsSync(summary) ? fs.readFileSync(summary, 'utf8') : '', log: r.stdout + r.stderr,
    tmpLeft: fs.existsSync(path.join(dir, 'public', 'index.html.tmp')) };
  try { check(out); results.push(['✓', name]); } catch (e) { results.push(['✗', name + '\n    ' + e.message + '\n    ' + out.log.slice(-400)]); }
  fs.rmSync(dir, { recursive: true, force: true });
}

run('QA onaylarsa oyun yazılır, özet ✅', { html: GOOD, qa: 'ONAYLANDI' }, (o) => {
  assert.equal(o.code, 0); assert.equal(o.game, GOOD); assert.match(o.summary, /✅ Yeni sürüm hazır/); assert.match(o.summary, /PR'ı birleştirdiğinde yayınlanır/); assert.ok(!o.tmpLeft);
});
run('QA iki kez hata bulursa işlem başarısız, eski oyun korunur, rapor yazılır', { html: GOOD, qa: 'HATA: döngü kırık||HATA: hâlâ kırık' }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, OLD); assert.match(o.summary, /DEĞİŞTİRİLMEDİ/); assert.match(o.summary, /hâlâ kırık/);
});
run('ilk QA hata, düzeltme sonrası onay: oyun yazılır', { html: GOOD, qa: 'HATA: x||ONAYLANDI' }, (o) => {
  assert.equal(o.code, 0); assert.equal(o.game, GOOD); assert.match(o.summary, /otomatik bir düzeltme turu/);
});
run('ikinci QA sırasında Gemini düşerse onaysız kod yayınlanmaz', { html: GOOD, qa: 'HATA: x||down' }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, OLD);
});
run('Gemini yoksa QA atlandığı açıkça yazılır, başarılı QA gibi gösterilmez', { html: GOOD, gemini: false }, (o) => {
  assert.equal(o.code, 0); assert.equal(o.game, GOOD);
  assert.match(o.summary, /kalite kontrol atlandı/); assert.match(o.summary, /YAPILMADI/); assert.doesNotMatch(o.summary, /ONAYLANDI|✅/);
});
run('JS sözdizimi hatalı HTML, QA onaylasa bile yazılmaz', { html: BROKEN_JS, qa: 'ONAYLANDI' }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, OLD); assert.match(o.summary, /sözdizimi/);
});
run('eksik/kesik HTML yazılmaz', { html: '<!DOCTYPE html><html><body><script>let a = 1;', qa: 'ONAYLANDI' }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, OLD);
});
run('"ONAYLANMADI" onay sayılmaz', { html: GOOD, qa: 'ONAYLANMADI, HATA: x||ONAYLANMADI' }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, OLD);
});

// ---------- modüler mod: yalnızca değişen dosyalar ----------
const M_HTML = '<!DOCTYPE html><html><head><link rel="stylesheet" href="css/game.css"></head><body>\n<script src="js/a/one.js"></script>\n<script src="js/a/two.js"></script>\n</body></html>';
const M_ONE = "'use strict';\n// a/one.js — veri\n\nconst PRICE = 10;\nfunction secretOne() { return 'GIZLI_BIR_GOVDE'; }\n";
const M_TWO = "'use strict';\n// a/two.js — motor\n\nfunction total(n) {\n  return n * PRICE;\n}\n";
const M_SW = "const CACHE = 'holding-v5';\nconst ASSETS = [\n  './',\n  './index.html',\n  './css/game.css',\n  './js/a/one.js',\n  './js/a/two.js',\n  './manifest.json',\n];\n";
const FIND = (file, a, b) => `<<<<<<< FIND ${file}\n${a}\n=======\n${b}\n>>>>>>> REPLACE`;
const PICK = '["public/js/a/two.js"]';
const GOOD_EDIT = 'Fiyatı ikiye katlıyorum.\n' + FIND('public/js/a/two.js', '  return n * PRICE;', '  return n * PRICE * 2;');

function runMod(name, { claude, qa = 'ONAYLANDI', gemini = true }, check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orchm-'));
  const W = (p, t) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), t); };
  W('public/index.html', M_HTML); W('public/js/a/one.js', M_ONE); W('public/js/a/two.js', M_TWO); W('public/css/game.css', 'body{}\n'); W('public/sw.js', M_SW);
  W('mock.mjs', MOCK);
  const summary = path.join(dir, 'summary.md'), log = path.join(dir, 'claude.log');
  const r = spawnSync(process.execPath, ['--import', path.join(dir, 'mock.mjs'), ORCH], {
    cwd: dir, encoding: 'utf8',
    env: { PATH: process.env.PATH, ANTHROPIC_API_KEY: 'test', ...(gemini ? { GEMINI_API_KEY: 'test' } : {}), MOCK_CLAUDE: JSON.stringify(claude), MOCK_QA: qa, MOCK_LOG: log, ISSUE_TITLE: 'fiyatı artır', SUMMARY_FILE: summary },
  });
  const R = (p) => fs.existsSync(path.join(dir, p)) ? fs.readFileSync(path.join(dir, p), 'utf8') : null;
  const tmpLeft = fs.readdirSync(path.join(dir, 'public'), { recursive: true }).some((f) => String(f).endsWith('.tmp'));
  const out = { code: r.status, R, summary: R('summary.md') || '', log: r.stdout + r.stderr, prompts: (R('claude.log') || '').split('\n@@@@\n').filter(Boolean), tmpLeft };
  try { check(out); results.push(['✓', name]); } catch (e) { results.push(['✗', name + '\n    ' + e.message + '\n    ' + out.log.slice(-600)]); }
  fs.rmSync(dir, { recursive: true, force: true });
}
const untouched = (o) => { assert.equal(o.R('public/js/a/two.js'), M_TWO); assert.equal(o.R('public/js/a/one.js'), M_ONE); assert.equal(o.R('public/index.html'), M_HTML); assert.equal(o.R('public/sw.js'), M_SW); };

runMod('modüler: yalnızca değişen dosya yazılır, seçilmeyen dosyanın içeriği Claude\'a gönderilmez', { claude: [PICK, GOOD_EDIT] }, (o) => {
  assert.equal(o.code, 0);
  assert.equal(o.R('public/js/a/two.js'), M_TWO.replace('n * PRICE;', 'n * PRICE * 2;'));
  assert.equal(o.R('public/js/a/one.js'), M_ONE); assert.equal(o.R('public/index.html'), M_HTML); assert.equal(o.R('public/sw.js'), M_SW);
  assert.match(o.R('docs/MODULLER.md'), /public\/js\/a\/two\.js/);
  assert.match(o.summary, /✅ Yeni sürüm hazır/); assert.match(o.summary, /public\/js\/a\/two\.js/); assert.ok(!o.tmpLeft);
  assert.equal(o.prompts.length, 2);
  assert.match(o.prompts[1], /n \* PRICE;/); assert.doesNotMatch(o.prompts[1], /GIZLI_BIR_GOVDE/);
  assert.match(o.prompts[0], /secretOne/, 'harita üst düzey adları içermeli');
});
runMod('modüler: FIND iki denemede de bulunamazsa hiçbir dosya değişmez', { claude: [PICK, FIND('public/js/a/two.js', 'yok böyle bir satır', 'x')] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /DEĞİŞTİRİLMEDİ/); assert.match(o.summary, /bulunamadı/);
});
runMod('modüler: ilk yanıt uygulanamazsa hata gösterilerek bir kez daha istenir', { claude: [PICK, FIND('public/js/a/two.js', 'yok', 'x'), GOOD_EDIT] }, (o) => {
  assert.equal(o.code, 0); assert.match(o.R('public/js/a/two.js'), /PRICE \* 2/);
  assert.match(o.prompts[2], /uygulanamadı/);
});
runMod('modüler: FIND birden çok yere denk gelirse uygulanmaz', { claude: [PICK, FIND('public/js/a/two.js', 'n', 'm')] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /kez geçiyor/);
});
runMod('modüler: sözdizimi bozan değişiklik QA onaylasa da yazılmaz', { claude: [PICK, FIND('public/js/a/two.js', '  return n * PRICE;\n}', '  return n * PRICE;')] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /sözdizimi/);
});
runMod('modüler: Claude\'a gösterilmeyen dosya FIND ile değiştirilemez', { claude: [PICK, FIND('public/js/a/one.js', 'const PRICE = 10;', 'const PRICE = 99;')] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /gösterilmedi/);
});
runMod('modüler: public dışına ya da sw.js\'e yazılamaz', { claude: [PICK, '<<<<<<< CREATE scripts/x.mjs\nconsole.log(1)\n>>>>>>> END'] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.equal(o.R('scripts/x.mjs'), null);
});
const NEW_FILE = "<<<<<<< CREATE public/js/a/three.js\n'use strict';\n// a/three.js — yeni sistem\n\nfunction bonus() { return total(1) + 1; }\n>>>>>>> END\n" +
  FIND('public/index.html', '<script src="js/a/two.js"></script>', '<script src="js/a/two.js"></script>\n<script src="js/a/three.js"></script>');
runMod('modüler: yeni dosya oluşturulur, index.html\'e eklenir, service worker listesi otomatik güncellenir', { claude: [PICK, NEW_FILE] }, (o) => {
  assert.equal(o.code, 0); assert.match(o.R('public/js/a/three.js'), /function bonus/);
  assert.match(o.R('public/index.html'), /js\/a\/three\.js/);
  assert.match(o.R('public/sw.js'), /'\.\/js\/a\/two\.js',\n  '\.\/js\/a\/three\.js',\n  '\.\/manifest\.json'/);
});
runMod('modüler: index.html\'e eklenmeyen yeni dosya reddedilir', { claude: [PICK, NEW_FILE.split('<<<<<<< FIND')[0]] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.equal(o.R('public/js/a/three.js'), null); assert.match(o.summary, /script listesinde yok/);
});
runMod('modüler: aynı üst düzey ad iki dosyada tanımlanamaz', { claude: [PICK, FIND('public/js/a/two.js', 'function total(n) {', 'const PRICE = 3;\nfunction total(n) {')] }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /PRICE/);
});
runMod('modüler: QA hata bulursa düzeltme blokları değişmiş dosyaya uygulanır', { claude: [PICK, GOOD_EDIT, FIND('public/js/a/two.js', '  return n * PRICE * 2;', '  return n * PRICE * 3;')], qa: 'HATA: çarpan yanlış||ONAYLANDI' }, (o) => {
  assert.equal(o.code, 0); assert.match(o.R('public/js/a/two.js'), /PRICE \* 3;/);
  assert.match(o.summary, /otomatik bir düzeltme turu/);
  assert.match(o.prompts[2], /çarpan yanlış/); assert.match(o.prompts[2], /PRICE \* 2/);
});
runMod('modüler: QA iki kez hata bulursa dosyalar değişmez', { claude: [PICK, GOOD_EDIT, GOOD_EDIT.replace('* 2', '* 2 ')], qa: 'HATA: x||HATA: y' }, (o) => {
  assert.notEqual(o.code, 0); untouched(o); assert.match(o.summary, /DEĞİŞTİRİLMEDİ/);
});
runMod('modüler: Gemini yoksa QA atlandığı yazılır, değişiklik yine yapı kontrolünden geçer', { claude: [PICK, GOOD_EDIT], gemini: false }, (o) => {
  assert.equal(o.code, 0); assert.match(o.summary, /YAPILMADI/); assert.doesNotMatch(o.summary, /✅/);
});

// public/js varsa index.html etiketi farklı yazılmış olsa da eski tam dosya modu çalışmaz
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orchg-'));
  fs.mkdirSync(path.join(dir, 'public', 'js'), { recursive: true });
  const OLDM = "<!DOCTYPE html><html><body><script defer src='./js/a.js'></script></body></html>";
  fs.writeFileSync(path.join(dir, 'public', 'index.html'), OLDM);
  fs.writeFileSync(path.join(dir, 'mock.mjs'), MOCK);
  const r = spawnSync(process.execPath, ['--import', path.join(dir, 'mock.mjs'), ORCH], { cwd: dir, encoding: 'utf8',
    env: { PATH: process.env.PATH, ANTHROPIC_API_KEY: 'test', MOCK_HTML: GOOD, ISSUE_TITLE: 't', SUMMARY_FILE: path.join(dir, 's.md') } });
  try { assert.notEqual(r.status, 0); assert.equal(fs.readFileSync(path.join(dir, 'public', 'index.html'), 'utf8'), OLDM); results.push(['✓', 'modüler oyunda eski tam dosya modu index.html\'in üzerine yazmaz']); }
  catch (e) { results.push(['✗', 'modüler oyunda eski tam dosya modu index.html\'in üzerine yazmaz\n    ' + e.message]); }
  fs.rmSync(dir, { recursive: true, force: true });
}

for (const [s, n] of results) console.log(s + ' ' + n);
const failed = results.filter((r) => r[0] === '✗').length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' orkestratör testi geçti');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Orkestratör QA kapısı: ${results.length - failed}/${results.length} geçti\n\n` + results.map(([s, n]) => `- ${s} ${n.split('\n')[0]}`).join('\n') + '\n');
process.exit(failed || !results.length ? 1 : 0);
