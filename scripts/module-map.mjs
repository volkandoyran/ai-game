// Oyunun modül haritası: public/index.html'in yüklediği script dosyalarını sırayla okur,
// her dosyanın açıklamasını (2. satırdaki başlık) ve üst düzey tanımlarını çıkarır.
// Orkestratör bu haritayla hangi dosyaları okuyacağını seçer; docs/MODULLER.md de buradan üretilir.
//   node scripts/module-map.mjs          → docs/MODULLER.md dosyasını yazar
//   node scripts/module-map.mjs --check  → dosya güncel değilse hata verir
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCRIPT_RE = /<script\s+src="(js\/[^"]+\.js)"\s*><\/script>/g;
export const STYLE_RE = /<link\s+rel="stylesheet"\s+href="(css\/[^"]+\.css)"\s*>/g;

// index.html'deki sırayla yüklenen script yolları (public/ altına göre)
export function scriptList(html) { return [...html.matchAll(SCRIPT_RE)].map((m) => m[1]); }
export function styleList(html) { return [...html.matchAll(STYLE_RE)].map((m) => m[1]); }

// Üst düzey (girintisiz) function / const / let / var adları
export function topDecls(src) {
  const out = [];
  for (const line of src.split('\n')) {
    let m = line.match(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/);
    if (m) { out.push(m[1]); continue; }
    m = line.match(/^(?:const|let|var)\s+(.+)/);
    if (!m) continue;
    // "const A = 1, B = 2;" gibi satırlarda her adı al (iç içe parantez/köşeli parantez içindekiler hariç)
    let depth = 0, cur = '', names = [];
    for (const ch of m[1]) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
      if (depth === 0 && ch === ',') { names.push(cur); cur = ''; } else cur += ch;
      if (depth < 0 || (depth === 0 && ch === ';')) break;
    }
    names.push(cur);
    for (const n of names) { const k = n.trim().match(/^([A-Za-z_$][\w$]*)\s*(=|;|$)/); if (k) out.push(k[1]); }
  }
  return out;
}

// read: (public/ altına göre yol) => içerik. Orkestratör henüz diske yazılmamış değişiklikleri de okutabilsin diye.
export function readModules(pubDir, read = (rel) => fs.readFileSync(path.join(pubDir, rel), 'utf8')) {
  const html = read('index.html');
  return scriptList(html).map((rel) => {
    const src = read(rel);
    const head = src.split('\n')[1] || '';
    const desc = head.replace(/^\/\/\s*\S+\s+—\s*/, '').trim();
    return { path: 'public/' + rel, bytes: Buffer.byteLength(src), lines: src.split('\n').length - 1, desc, decls: topDecls(src) };
  });
}

export function renderMap(mods, { withDecls = true } = {}) {
  const kb = (b) => (b / 1024).toFixed(1) + ' KB';
  let s = '# Modül haritası\n\n' +
    '_Bu dosya `node scripts/module-map.mjs` ile üretilir; elle düzenleme._\n\n' +
    'Oyun derleme adımı olmadan çalışır: `public/index.html`, aşağıdaki dosyaları bu sırayla düz `<script src>` olarak yükler. ' +
    'Hepsi aynı global kapsamı paylaşır. Bir dosyanın yüklenirken hemen çalışan kodu yalnızca kendinden önceki dosyalardaki tanımları kullanabilir; ' +
    'fonksiyon gövdeleri ise her dosyadaki tanımı kullanabilir.\n\n' +
    '| # | Dosya | Boyut | İçerik |\n|---|---|---|---|\n';
  mods.forEach((m, i) => { s += `| ${i + 1} | \`${m.path}\` | ${kb(m.bytes)} | ${m.desc} |\n`; });
  if (withDecls) {
    s += '\n## Üst düzey tanımlar\n';
    for (const m of mods) s += `\n### \`${m.path}\`\n\n${m.decls.map((d) => '`' + d + '`').join(', ') || '_yok_'}\n`;
  }
  return s;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(ROOT, 'docs', 'MODULLER.md');
  const md = renderMap(readModules(path.join(ROOT, 'public')));
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
    if (cur !== md) { console.error('docs/MODULLER.md güncel değil. Çalıştır: npm run map'); process.exit(1); }
    console.log('docs/MODULLER.md güncel.');
  } else {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, md);
    console.log('docs/MODULLER.md yazıldı (' + md.length + ' karakter).');
  }
}
