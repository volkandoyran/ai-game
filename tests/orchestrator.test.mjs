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
globalThis.fetch = async (url, opts) => {
  url = String(url);
  if (url.includes('anthropic.com')) {
    const ev = (o) => 'event: x\\ndata: ' + JSON.stringify(o) + '\\n\\n';
    const body = ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: process.env.MOCK_HTML } }) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } });
    return new Response(body, { status: 200 });
  }
  // tasarım çağrısı (QA istemi değil) kuyruğu tüketmez
  const isQa = String(opts && opts.body).includes('ONAYLANDI');
  const v = isQa ? qa[Math.min(qi++, qa.length - 1)] : (qa[0] === 'down' ? 'down' : 'Teknik plan');
  if (v === 'down') return new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 503 });
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: v }] } }] }), { status: 200 });
};`;

const results = [];
function run(name, { html, qa, gemini = true, old = OLD }, check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-'));
  fs.mkdirSync(path.join(dir, 'public'));
  fs.writeFileSync(path.join(dir, 'public', 'index.html'), old);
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
  assert.equal(o.code, 0); assert.equal(o.game, GOOD); assert.match(o.summary, /✅ Oyun güncellendi/); assert.ok(!o.tmpLeft);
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

const MODULAR = '<!DOCTYPE html><html><body><script src="js/a.js"></script></body></html>';
run('modüler oyunda tek dosya üretilmez, index.html korunur', { html: GOOD, qa: 'ONAYLANDI', old: MODULAR }, (o) => {
  assert.notEqual(o.code, 0); assert.equal(o.game, MODULAR); assert.match(o.summary, /modüler/);
});

for (const [s, n] of results) console.log(s + ' ' + n);
const failed = results.filter((r) => r[0] === '✗').length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' orkestratör testi geçti');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Orkestratör QA kapısı: ${results.length - failed}/${results.length} geçti\n\n` + results.map(([s, n]) => `- ${s} ${n.split('\n')[0]}`).join('\n') + '\n');
process.exit(failed || !results.length ? 1 : 0);
