// Uzun oyun testi: yalnızca gerçek arayüz tıklamalarıyla, hiçbir otomasyon açmadan 200 gün oynar.
// Oyun durumu (G.st) yalnızca OKUNUR (oyuncunun ekranda gördüğü sayıların yerine); hiçbir eylem G.act ya da G.days ile yapılmaz.
// Gün ilerlemesi de arayüzdeki 10x hız düğmesiyle olur.
// Çalıştırma: node tests/playthrough.test.cjs   (PLAY_DAYS=300 PLAY_SEED=7 ile değiştirilebilir)
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const FILE = 'file://' + path.resolve(__dirname, '..', 'public', 'index.html');
const DAYS = +process.env.PLAY_DAYS || 200;
const SEED = +process.env.PLAY_SEED || 7;
const STEP = 3; // her turda kaç gün ilerlenir

async function run() {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const clicks = {};
  const S = (fn, arg) => page.evaluate(fn, arg); // salt okunur durum sorgusu

  // Tıklanabilir (görünür ve etkin) bir öğeye tıklar; yoksa false döner
  async function click(sel, tag) {
    if (tag !== 'karar kartı') await handleModals();
    const el = page.locator(sel).first();
    if (!(await el.count()) || !(await el.isVisible()) || !(await el.isEnabled())) return false;
    await el.click();
    clicks[tag || sel] = (clicks[tag || sel] || 0) + 1;
    return true;
  }
  async function mustClick(sel, tag) { assert.ok(await click(sel, tag), 'tıklanamadı: ' + sel); }

  // Açık pencereleri oyuncu gibi kapatır: karar kartında riskli olmayan ilk seçenek
  async function handleModals() {
    for (let i = 0; i < 5; i++) {
      if (await S(() => !!(G.st && G.st.pending && G.st.settings.pauseOnCard && !G.st.over))) {
        await page.waitForSelector('#cardModal:not(.hidden) [data-a="decide"]', { timeout: 5000 });
        const safe = page.locator('#cardModal [data-a="decide"]:not(.risky)');
        await mustClick((await safe.count()) ? '#cardModal [data-a="decide"]:not(.risky)' : '#cardModal [data-a="decide"]', 'karar kartı');
        continue;
      }
      break;
    }
  }

  async function advance(n) {
    const target = (await S(() => G.st.day)) + n;
    await mustClick('[data-speed="10"]', 'hız 10x');
    await page.waitForFunction((t) => {
      const s = G.st;
      return s.day >= t || s.over || !document.getElementById('cardModal').classList.contains('hidden') ||
        document.querySelector('[data-speed="0"]').classList.contains('on'); // stok/kriz uyarısı oyunu durdurmuş olabilir
    }, target, { timeout: 60000, polling: 50 });
    await click('[data-speed="0"]', 'duraklat');
    await handleModals();
  }

  async function openSector(sid) {
    if (await S(() => G.view) === sid) return;
    await mustClick('[data-tab="sectors"]', 'sekme');
    if (await S(() => G.view) !== 'list' && await S(() => G.view) !== sid) await click('[data-a="back"]', 'geri');
    if (await S(() => G.view) !== sid) await mustClick(`[data-open="${sid}"]`, 'sektör sayfası');
    await click('[data-a="brv"][data-k="detail"]:not(.on)', 'detaylı görünüm');
  }

  async function manageSector(sid) {
    await openSector(sid);
    const brs = await S((sid) => G.st.branches.filter(b => b.sec === sid).map(b => { const t = G.tipPlan(G.st, b); return { id: b.id, n: b.cashiers, p: b.price, tn: t.n, tp: t.p, lvl: b.lvl, up: G.upgradeCost(G.st, b) }; }), sid);
    for (const b of brs) {
      await click(`[data-a="stock"][data-id="${b.id}"]`, 'stok al');
      if (b.n < b.tn) await click(`[data-a="staff"][data-id="${b.id}"][data-d="1"]`, 'ekip +');
      else if (b.n > b.tn) await click(`[data-a="staff"][data-id="${b.id}"][data-d="-1"]`, 'ekip −');
      if (b.p < b.tp * 0.97) await click(`[data-a="price"][data-id="${b.id}"][data-d="1"]`, 'fiyat +');
      else if (b.p > b.tp * 1.03) await click(`[data-a="price"][data-id="${b.id}"][data-d="-1"]`, 'fiyat −');
    }
    const { cash, oc, n } = await S((sid) => ({ cash: G.st.cash, oc: G.openCost(G.st, sid), n: G.st.branches.filter(b => b.sec === sid).length }), sid);
    if (n < 6 && cash > oc * 1.6) {
      const before = await S(() => G.st.branches.length);
      if (await click(`[data-a="open"][data-sec="${sid}"]`, 'şube aç')) assert.equal(await S(() => G.st.branches.length), before + 1, 'şube açma tıklaması şube eklemeli');
    } else if (n >= 3) {
      const low = brs.filter(b => b.lvl < 3).sort((a, b) => a.up - b.up)[0];
      if (low && cash > low.up * 2.5) await click(`[data-a="upgrade"][data-id="${low.id}"]`, 'yükselt');
    }
  }

  async function tryEnterNext() {
    const next = await S(() => { const s = G.st; return G.SECTORS.map(x => x.id).find(id => !s.sectors[id].entered); });
    if (!next) return;
    const c = await S((id) => G.SEC[id].C, next);
    if ((await S(() => G.st.cash)) < c * 1.15) return;
    await mustClick('[data-tab="sectors"]', 'sekme');
    if (await S(() => G.view) !== 'list') await click('[data-a="back"]', 'geri');
    await click(`[data-a="enter"][data-sec="${next}"]`, 'sektöre gir');
  }

  const log = [];
  try {
    await page.goto(FILE + `?fresh&mute&seed=${SEED}`);
    await page.waitForFunction(() => window.G);
    await mustClick('#btnNew', 'yeni oyun');
    await click('[data-speed="0"]', 'duraklat');
    await mustClick('[data-a="enter"][data-sec="bufe"]', 'sektöre gir');
    const t0 = Date.now();
    while (true) {
      const s = await S(() => ({ day: G.st.day, over: G.st.over }));
      if (s.over || s.day >= DAYS) break;
      await tryEnterNext(); // büyüme önce yeni sektöre; kalan nakit şube ve yükseltmeye
      for (const sid of await S(() => Object.keys(G.st.sectors).filter(k => G.st.sectors[k].entered))) await manageSector(sid);
      await advance(STEP);
      if (s.day % 25 < STEP) log.push(await S(() => ({ gün: G.st.day, kasa: Math.round(G.st.cash), nd: Math.round(G.netWorth(G.st)), şube: G.st.branches.length, sektör: Object.values(G.st.sectors).filter(x => x.entered).length, kalp: G.st.hearts })));
    }
    const end = await S(() => ({
      day: G.st.day, over: G.st.over, hearts: G.st.hearts, cash: G.st.cash, nw: G.netWorth(G.st), branches: G.st.branches.length,
      sectors: Object.keys(G.st.sectors).filter(k => G.st.sectors[k].entered), rank: G.curRank(G.st),
      auto: G.st.branches.filter(b => b.autoStock || b.autoPrice || b.autoStaff).length,
      directors: Object.values(G.st.sectors).filter(x => x.director).length,
      stockouts: G.st.branches.filter(b => b.last && b.last.stockout).length,
    }));
    console.log('Gün özeti:'); for (const l of log) console.log('  ' + JSON.stringify(l));
    console.log('Son durum:', JSON.stringify(end));
    console.log('Tıklamalar:', JSON.stringify(clicks), '· süre', ((Date.now() - t0) / 1000).toFixed(0) + ' sn');

    assert.deepEqual(errors, [], 'sayfa hatası olmamalı');
    assert.ok(!end.over, 'oyun bitmemeli (iflas/kayyum)');
    assert.ok(end.day >= DAYS, DAYS + '. güne ulaşılmalı');
    assert.equal(end.auto, 0, 'hiçbir şubede otomasyon açılmamalı');
    assert.equal(end.directors, 0, 'direktör atanmamalı');
    assert.ok(end.hearts >= 1, 'en az bir kalp kalmalı');
    assert.ok(end.branches >= 4, 'elle oynayan oyuncu 200 günde birkaç şube açabilmeli: ' + end.branches);
    assert.ok(end.sectors.length >= 2, 'elle en az ikinci sektöre geçilebilmeli: ' + end.sectors);
    assert.ok(end.nw > 150000 * 3, 'net değer başlangıcın en az 3 katı olmalı: ' + Math.round(end.nw));
    assert.ok((clicks['karar kartı'] || 0) > 0, 'karar kartları arayüzden cevaplanmalı');
    console.log('✓ yalnızca tıklamayla ' + DAYS + ' gün oynandı');
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Tıklamayla ${DAYS} gün: ✓\n\nNet değer ${Math.round(end.nw).toLocaleString('tr-TR')} ₺, ${end.branches} şube, sektörler: ${end.sectors.join(', ')}\n`);
  } catch (e) {
    console.log('✗ tıklamayla uzun oyun: ' + (e && e.message || e));
    if (errors.length) console.log('Sayfa hataları:', errors.slice(0, 5));
    console.log('Gün özeti:', JSON.stringify(log));
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'playthrough-hata.png'), fullPage: true });
    await browser.close();
    process.exit(1);
  }
  await browser.close();
}
run();
