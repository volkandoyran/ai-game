// Modüler yapı testleri (tarayıcı gerekmez, birkaç saniye sürer).
// Çalıştırma: node tests/structure.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { scriptList, styleList, readModules, renderMap, topDecls } from '../scripts/module-map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const scripts = scriptList(html);
const MAX_BYTES = 64 * 1024; // tek dosya bu sınırı aşarsa bölünmeli (yapay zekâ tek seferde rahat okusun)
const results = [];
const test = (name, fn) => { try { fn(); results.push(['✓', name]); } catch (e) { results.push(['✗', name + '\n    ' + e.message]); } };

function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]); }

test('index.html satır içi script ya da stil içermez, dosyaları yükler', () => {
  assert.ok(scripts.length >= 10, 'script listesi bulunamadı');
  assert.doesNotMatch(html, /<script>(?!<\/script>)/, 'satır içi <script> bloğu olmamalı');
  assert.doesNotMatch(html, /<style[\s>]/, 'satır içi <style> olmamalı');
  assert.deepEqual(styleList(html), ['css/game.css']);
});

test('yüklenen her dosya var; public/js altında yüklenmeyen dosya yok; sıra tekrarsız', () => {
  for (const s of scripts) assert.ok(fs.existsSync(path.join(PUB, s)), s + ' yok');
  assert.equal(new Set(scripts).size, scripts.length, 'aynı dosya iki kez yükleniyor');
  const onDisk = walk(path.join(PUB, 'js')).map((f) => path.relative(PUB, f).split(path.sep).join('/')).sort();
  assert.deepEqual(onDisk, [...scripts].sort(), 'index.html ile public/js içeriği aynı olmalı');
});

test('her dosya "use strict" ve açıklama satırıyla başlar, JS sözdizimi geçerli, boyut sınırında', () => {
  for (const s of scripts) {
    const src = fs.readFileSync(path.join(PUB, s), 'utf8');
    const [l1, l2] = src.split('\n');
    assert.equal(l1, "'use strict';", s + ': ilk satır');
    assert.ok(l2.startsWith('// ' + s.slice(3) + ' — '), s + ': 2. satır "// <yol> — açıklama" olmalı');
    new vm.Script(src, { filename: s });
    assert.ok(Buffer.byteLength(src) <= MAX_BYTES, s + ' ' + Buffer.byteLength(src) + ' bayt; ' + MAX_BYTES + ' sınırını aşıyor, böl');
  }
});

test('üst düzey adlar dosyalar arasında tekrar tanımlanmaz', () => {
  const seen = new Map();
  for (const s of scripts) for (const d of topDecls(fs.readFileSync(path.join(PUB, s), 'utf8'))) {
    assert.ok(!seen.has(d) || seen.get(d) === s, `${d} hem ${seen.get(d)} hem ${s} içinde`);
    seen.set(d, s);
  }
});

test('service worker çevrimdışı için bütün dosyaları önbelleğe alır', () => {
  const sw = fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8');
  const assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const f of [...scripts, 'css/game.css']) assert.ok(assets.includes('./' + f), 'sw.js ASSETS eksik: ./' + f);
});

test('docs/MODULLER.md güncel (npm run map)', () => {
  const cur = fs.readFileSync(path.join(ROOT, 'docs', 'MODULLER.md'), 'utf8');
  assert.equal(cur, renderMap(readModules(PUB)), 'docs/MODULLER.md güncel değil; çalıştır: npm run map');
});

test('yapay zekâ iş akışı main\'e yazmaz, PR açar', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-game.yml'), 'utf8');
  assert.match(wf, /gh pr create/, 'build-game.yml PR açmalı');
  for (const line of wf.split('\n').filter((l) => /\bgit push\b/.test(l) && !l.trim().startsWith('#'))) {
    assert.match(line, /HEAD:refs\/heads\/\$BRANCH/, 'git push yalnızca PR dalına gidebilir: ' + line.trim());
  }
  assert.match(wf, /b="ai\/issue-/, 'PR dalı ai/issue-N olmalı');
});

for (const [s, n] of results) console.log(s + ' ' + n);
const failed = results.filter((r) => r[0] === '✗').length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' yapı testi geçti');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Modüler yapı: ${results.length - failed}/${results.length} geçti\n\n` + results.map(([s, n]) => `- ${s} ${n.split('\n')[0]}`).join('\n') + '\n');
process.exit(failed ? 1 : 0);
