// Orkestratörün modüler modu için saf yardımcılar: Claude'un "bul / değiştir" bloklarını ayrıştırır,
// bellekteki dosyalara uygular, sonucu doğrular ve service worker listesini eşitler.
// Ağ ya da API çağrısı yoktur; tests/orchestrator.test.mjs doğrudan da sınar.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { scriptList, styleList, topDecls, readModules } from './module-map.mjs';

export const EDIT_FORMAT = `Yanıt biçimi: en başta en fazla 3 satır açıklama, sonra yalnızca aşağıdaki bloklar.

Var olan bir dosyada değişiklik (her değişiklik ayrı blok):
<<<<<<< FIND public/js/klasor/dosya.js
(dosyadaki mevcut metin: birebir, girintisiyle; dosyada TEK bir yere denk gelecek kadar uzun, genelde 3-15 satır)
=======
(yerine gelecek yeni metin)
>>>>>>> REPLACE

Yeni dosya:
<<<<<<< CREATE public/js/klasor/yeni.js
(dosyanın tamamı)
>>>>>>> END

Kurallar:
- FIND metni boş olamaz ve dosyada tam olarak bir kez geçmeli. Silmek için ======= ile >>>>>>> REPLACE arasını boş bırak.
- Aynı dosyadaki bloklar sırayla uygulanır; sonraki blok, önceki bloğun değiştirdiği metne göre yazılır.
- Yalnızca değişen yerleri yaz; bir dosyanın tamamını yeniden yazma.
- Oyun derleme adımı olmadan çalışır: public/index.html dosyaları düz <script src> etiketleriyle sırayla yükler, hepsi aynı global kapsamı paylaşır. import/export kullanma; aynı üst düzey adı iki dosyada tanımlama.
- Bir dosyanın yüklenirken hemen çalışan kodu yalnızca kendinden önce yüklenen dosyalardaki tanımları kullanabilir.
- Yeni JS dosyası "'use strict';" ve "// <klasör>/<ad>.js — açıklama" satırlarıyla başlar (yol public/js/ sonrasıdır) ve public/index.html'deki script listesine doğru sıraya eklenir (index.html için de bir FIND bloğu yaz). Service worker listesi ve modül haritası otomatik güncellenir.
- Bir dosya 64 KB'ı aşacaksa yeni kodu yeni bir dosyaya koy.
- Yalnızca public/ altındaki .js, .css, .html ve .json dosyaları değiştirilebilir.`;

const ALLOWED_EXT = new Set(['.js', '.css', '.html', '.json']);
export const MAX_FILE_BYTES = 64 * 1024;

export function parseEdits(text) {
  const edits = [];
  const re = /^<<<<<<< (FIND|CREATE) ([^\n]+)\n([\s\S]*?)^>>>>>>> (REPLACE|END)[ \t]*$/gm;
  let m;
  while ((m = re.exec(text))) {
    const [, kind, file, body, end] = m;
    const p = file.trim();
    if (kind === 'CREATE') {
      if (end !== 'END') throw new Error(`${p}: CREATE bloğu ">>>>>>> END" ile bitmeli.`);
      edits.push({ kind: 'create', path: p, content: body });
    } else {
      if (end !== 'REPLACE') throw new Error(`${p}: FIND bloğu ">>>>>>> REPLACE" ile bitmeli.`);
      const parts = body.split(/^=======[ \t]*\n/m);
      if (parts.length !== 2) throw new Error(`${p}: FIND bloğunda tek bir "=======" ayırıcı olmalı (${parts.length - 1} bulundu).`);
      // blok sınırlarındaki son satır sonu biçimin parçasıdır; metin satır ortasında da eşleşebilsin
      const trim = (x) => x.replace(/\n$/, '');
      edits.push({ kind: 'replace', path: p, find: trim(parts[0]), replace: trim(parts[1]) });
    }
  }
  return edits;
}

export function safePath(p) {
  const norm = path.posix.normalize(p.replace(/\\/g, '/'));
  if (!norm.startsWith('public/') || norm.includes('..') || path.posix.isAbsolute(norm)) throw new Error(`${p}: yalnızca public/ altındaki dosyalar değiştirilebilir.`);
  if (!ALLOWED_EXT.has(path.posix.extname(norm))) throw new Error(`${p}: bu dosya türü değiştirilemez.`);
  if (norm === 'public/sw.js') throw new Error('public/sw.js elle değiştirilmez; listesi otomatik eşitlenir.');
  return norm;
}

const count = (hay, needle) => { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; };

// Çalışma alanı: diskteki dosyalar + bellekteki değişiklikler. Diske ancak commit() ile yazılır.
export class Workspace {
  constructor(root = '.') { this.root = root; this.changed = new Map(); this.created = new Set(); }
  exists(p) { return this.changed.has(p) || fs.existsSync(path.join(this.root, p)); }
  read(p) { return this.changed.has(p) ? this.changed.get(p) : fs.readFileSync(path.join(this.root, p), 'utf8'); }
  original(p) { return this.created.has(p) ? '' : fs.readFileSync(path.join(this.root, p), 'utf8'); }
  write(p, txt) { this.changed.set(p, txt); }
  clone() { const w = new Workspace(this.root); w.changed = new Map(this.changed); w.created = new Set(this.created); return w; }

  // Blokları sırayla uygular; herhangi biri tutmazsa hiçbir şey değişmez (hata fırlatır).
  apply(edits) {
    const w = this.clone();
    edits.forEach((e, i) => {
      const p = safePath(e.path), tag = `${i + 1}. blok (${p})`;
      if (e.kind === 'create') {
        if (w.exists(p)) throw new Error(`${tag}: dosya zaten var; CREATE yerine FIND kullan.`);
        w.write(p, e.content); w.created.add(p);
        return;
      }
      if (!w.exists(p)) throw new Error(`${tag}: dosya yok.`);
      if (!e.find.trim()) throw new Error(`${tag}: FIND metni boş.`);
      const cur = w.read(p), n = count(cur, e.find);
      if (n === 0) {
        const hint = count(cur.replace(/[ \t]+$/gm, ''), e.find.replace(/[ \t]+$/gm, '')) ? ' (satır sonu boşlukları farklı)' : '';
        throw new Error(`${tag}: FIND metni dosyada bulunamadı${hint}. Metni dosyadan birebir kopyala. İlk satırı: ${JSON.stringify(e.find.split('\n')[0].slice(0, 120))}`);
      }
      if (n > 1) throw new Error(`${tag}: FIND metni dosyada ${n} kez geçiyor; tek yere denk gelecek kadar uzat.`);
      w.write(p, cur.replace(e.find, () => e.replace));
    });
    return w;
  }

  // public/sw.js ASSETS listesini index.html'deki css/js listesiyle eşitler
  syncServiceWorker() {
    const swPath = 'public/sw.js';
    if (!this.exists(swPath)) return false;
    const html = this.read('public/index.html'), sw = this.read(swPath);
    const m = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
    if (!m) return false;
    const old = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    const game = [...styleList(html), ...scriptList(html)].map((f) => './' + f);
    const base = old.filter((a) => !/^\.\/(css|js)\//.test(a));
    const head = base.filter((a) => a === './' || a === './index.html'), tail = base.filter((a) => !head.includes(a));
    const list = [...head, ...game, ...tail];
    if (list.join() === old.join()) return false;
    this.write(swPath, sw.replace(m[0], 'const ASSETS = [\n' + list.map((a) => `  '${a}',\n`).join('') + '];'));
    return true;
  }

  // Değişen dosyaların bayt cinsinden yapısal ve sözdizimsel kontrolü. Sorun yoksa hata listesi boş döner.
  validate() {
    const errs = [];
    const html = this.read('public/index.html'), lower = html.toLowerCase();
    if (!lower.startsWith('<!doctype html') || !lower.includes('</html>') || !lower.includes('<body')) errs.push('public/index.html eksik ya da bozuk (doctype, <body> ya da </html> yok).');
    if (/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(html)) errs.push('public/index.html satır içi <script> kodu içermemeli; kodu public/js altına koy.');
    const scripts = scriptList(html);
    if (!scripts.length) errs.push('public/index.html hiçbir js/ dosyası yüklemiyor.');
    if (new Set(scripts).size !== scripts.length) errs.push('Aynı script iki kez yükleniyor.');
    for (const s of [...scripts, ...styleList(html)]) if (!this.exists('public/' + s)) errs.push(`index.html ${s} dosyasını yüklüyor ama dosya yok.`);
    for (const p of this.created) if (p.endsWith('.js') && !scripts.includes(p.slice('public/'.length))) errs.push(`${p} oluşturuldu ama index.html'deki script listesinde yok.`);
    for (const [p, src] of this.changed) {
      if (Buffer.byteLength(src) > MAX_FILE_BYTES && p !== 'public/index.html') errs.push(`${p} ${Buffer.byteLength(src)} bayt; ${MAX_FILE_BYTES} sınırını aşıyor, yeni kodu ayrı dosyaya koy.`);
      if (p.endsWith('.js') && p.startsWith('public/js/')) {
        const rel = p.slice('public/'.length);
        const [l1, l2 = ''] = src.split('\n');
        if (l1 !== "'use strict';" || !l2.startsWith('// ' + rel.slice(3) + ' — ')) errs.push(`${p}: ilk iki satır "'use strict';" ve "// ${rel.slice(3)} — açıklama" olmalı.`);
        try { new vm.Script(src, { filename: p }); } catch (e) { errs.push(`${p}: JavaScript sözdizimi hatası: ${e.message}`); }
      }
      if (p.endsWith('.json')) { try { JSON.parse(src); } catch (e) { errs.push(`${p}: geçersiz JSON: ${e.message}`); } }
    }
    const seen = new Map();
    for (const s of scripts) {
      if (!this.exists('public/' + s)) continue;
      for (const d of topDecls(this.read('public/' + s))) {
        if (seen.has(d) && seen.get(d) !== s) errs.push(`Üst düzey "${d}" hem ${seen.get(d)} hem ${s} içinde tanımlı.`);
        seen.set(d, s);
      }
    }
    return errs;
  }

  // Gemini QA'nın göreceği kısa fark: değişen satır aralıkları, bağlamla birlikte
  diff(context = 3) {
    let out = '';
    for (const [p, now] of this.changed) {
      if (this.created.has(p)) { out += `\n### YENİ DOSYA ${p}\n${now}\n`; continue; }
      const a = this.original(p).split('\n'), b = now.split('\n');
      let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
      let ea = a.length - 1, eb = b.length - 1; while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
      const from = Math.max(0, s - context);
      out += `\n### ${p} (satır ${s + 1} civarı)\n` +
        a.slice(from, s).map((l) => '  ' + l).join('\n') + '\n' +
        a.slice(s, ea + 1).map((l) => '- ' + l).join('\n') + (ea >= s ? '\n' : '') +
        b.slice(s, eb + 1).map((l) => '+ ' + l).join('\n') + (eb >= s ? '\n' : '') +
        a.slice(ea + 1, ea + 1 + context).map((l) => '  ' + l).join('\n') + '\n';
    }
    return out;
  }

  // Önce hepsi .tmp'ye, sonra tek tek yerine: yarım yazılmış dosya kalmaz
  commit() {
    const files = [...this.changed];
    for (const [p, txt] of files) { const fp = path.join(this.root, p); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp + '.tmp', txt, 'utf8'); }
    for (const [p] of files) { const fp = path.join(this.root, p); fs.renameSync(fp + '.tmp', fp); }
    return files.map(([p]) => p);
  }
}

// Claude'a dosya seçtirmek için kısa harita: yol, boyut, açıklama ve üst düzey adlar
export function compactMap(root = '.') {
  const mods = readModules(path.join(root, 'public'));
  const css = fs.existsSync(path.join(root, 'public/css/game.css')) ? fs.statSync(path.join(root, 'public/css/game.css')).size : 0;
  const lines = [`public/index.html — HTML iskeleti, ekran öğeleri ve script yükleme sırası`, `public/css/game.css (${(css / 1024).toFixed(0)} KB) — bütün stiller`];
  for (const m of mods) lines.push(`${m.path} (${(m.bytes / 1024).toFixed(0)} KB) — ${m.desc}\n    tanımlar: ${m.decls.join(', ')}`);
  return lines.join('\n');
}

// Claude'un seçtiği dosya listesini (JSON dizi) ayrıştırır, geçersizleri ayıklar, sınırlara uyar
export function pickFiles(text, ws, { maxFiles = 10, maxBytes = 260 * 1024, always = ['public/index.html'] } = {}) {
  const m = text.match(/\[[\s\S]*?\]/);
  let arr = [];
  if (m) { try { arr = JSON.parse(m[0]); } catch { arr = []; } }
  const out = [...always];
  let bytes = always.reduce((n, p) => n + Buffer.byteLength(ws.read(p)), 0);
  for (const raw of arr) {
    if (typeof raw !== 'string' || out.length >= maxFiles) continue;
    let p; try { p = safePath(raw.trim()); } catch { continue; }
    if (out.includes(p) || !ws.exists(p)) continue;
    const b = Buffer.byteLength(ws.read(p));
    if (bytes + b > maxBytes) continue;
    out.push(p); bytes += b;
  }
  return out;
}

export const filesBlock = (ws, paths) => paths.map((p) => `=== DOSYA: ${p} ===\n${ws.read(p)}\n=== DOSYA SONU: ${p} ===`).join('\n\n');
