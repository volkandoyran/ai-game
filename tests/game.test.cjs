// Holding Başkanı tarayıcı testleri.
// Çalıştırma: node tests/game.test.cjs   (playwright ve Chromium kurulu olmalı)
// Ekran görüntüleri: SHOT_DIR ortam değişkeni verilirse oraya yazılır.
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const FILE = 'file://' + path.resolve(__dirname, '..', 'public', 'index.html');
const SHOT_DIR = process.env.SHOT_DIR;
const results = [];

async function run() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 760, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  async function test(name, fn) {
    try { await fn(); results.push(['✓', name]); }
    catch (e) { results.push(['✗', name + '\n    ' + (e && e.message || e)]); }
  }
  const fresh = async (q = '') => { await page.goto(FILE + '?fresh&mute&seed=42' + q); await page.waitForFunction(() => window.G); };

  await test('sayfa hatasız açılır ve başlık ekranı görünür', async () => {
    await fresh();
    assert.ok(await page.isVisible('#title'));
    assert.ok(await page.isVisible('#btnNew'));
    await page.click('#btnNew');
    assert.ok(await page.isHidden('#title'));
    assert.equal(await page.evaluate(() => G.st.cash), 150000);
  });

  await test('sektöre arayüzden girilir, ilk şube açılır', async () => {
    await fresh('&auto');
    await page.evaluate(() => G.setSpeed(0));
    await page.click('[data-a="enter"][data-sec="bufe"]');
    const s = await page.evaluate(() => ({ n: G.st.branches.length, cash: G.st.cash, entered: G.st.sectors.bufe.entered, view: G.view }));
    assert.equal(s.n, 1); assert.equal(s.cash, 50000); assert.ok(s.entered); assert.equal(s.view, 'bufe');
    assert.ok(await page.isVisible('[data-branch]'));
    // pahalı sektörün butonu kapalı
    await page.click('[data-a="back"]');
    assert.ok(await page.isDisabled('[data-a="enter"][data-sec="enerji"]'));
  });

  await test('otomasyon kapalıyken stok biter, elle "Stok al" satışı geri getirir', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); });
    const b0 = await page.evaluate(() => { const b = G.st.branches[0]; return { as: b.autoStock, ap: b.autoPrice, af: b.autoStaff }; });
    assert.deepEqual(b0, { as: false, ap: false, af: false }, 'varsayılan olarak otomasyon kapalı olmalı');
    await page.evaluate(() => G.days(12));
    const out = await page.evaluate(() => G.st.branches[0].last);
    assert.ok(out.stockout, 'stok bitmiş olmalı'); assert.ok(out.sold < 1e-6, 'stoksuz satış olmamalı');
    await page.click('[data-tab="sectors"]');
    await page.click('[data-open="bufe"]');
    await page.click('[data-a="stock"]');
    assert.ok(await page.evaluate(() => G.st.branches[0].stock > 0));
    await page.evaluate(() => G.days(1));
    assert.ok(await page.evaluate(() => G.st.branches[0].last.sold > 0));
  });

  await test('otomatik stok anahtarı açılınca stok bir daha bitmez', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.act(G.st, 'staff', G.st.branches[0].id, 1); G.days(0); });
    await page.click('[data-open="bufe"]');
    await page.click('[data-a="toggle"][data-k="autoStock"]');
    assert.ok(await page.evaluate(() => G.st.branches[0].autoStock));
    const outs = await page.evaluate(() => { let n = 0; for (let i = 0; i < 60; i++) { G.days(1); if (G.st.branches[0].last.stockout) n++; } return n; });
    assert.equal(outs, 0);
    // tekrar kapatılabilir
    await page.click('[data-a="toggle"][data-k="autoStock"]');
    assert.equal(await page.evaluate(() => G.st.branches[0].autoStock), false);
  });

  await test('müdür fiyatı ve kadroyu makul aralıkta ayarlar, elle fiyat butonu kilitlenir', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0);
      const st = G.st; G.act(st, 'enter', 'bufe');
      const b = st.branches[0];
      ['autoStock', 'autoPrice', 'autoStaff'].forEach(k => G.act(st, 'toggle', b.id, k));
      G.days(60);
      const P0 = G.SEC.bufe.P * st.priceMul;
      const locked = G.act(st, 'price', b.id, 1);
      return { ratio: b.price / P0, cashiers: b.cashiers, profit: b.last.profit, locked, cap: b.cashiers * G.SEC.bufe.K, demand: b.last.demand };
    });
    assert.ok(r.ratio >= 0.6 && r.ratio <= 1.61, 'fiyat oranı ' + r.ratio);
    assert.ok(r.cashiers >= 1, 'en az bir satış ekibi');
    assert.ok(r.profit > 0, 'otomatik şube kâr etmeli: ' + r.profit);
    assert.equal(typeof r.locked, 'string', 'otomatik fiyat açıkken elle fiyat reddedilmeli');
    assert.ok(r.demand <= r.cap * 1.25, 'müdür kuyruğu kontrol etmeli');
    await page.click('[data-open="bufe"]');
    assert.ok(await page.isDisabled('[data-a="price"][data-d="1"]'));
  });

  await test('Ayarlar: yeni şube varsayılanları ve toplu aç/kapat çalışır', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.st.cash = 1e6; G.act(G.st, 'enter', 'bufe'); });
    await page.click('[data-tab="settings"]');
    await page.click('[data-a="setDefault"][data-k="autoStock"]');
    await page.click('[data-a="setDefault"][data-k="autoPrice"]');
    assert.ok(await page.evaluate(() => G.st.settings.autoStock && G.st.settings.autoPrice && !G.st.settings.autoStaff));
    await page.evaluate(() => G.act(G.st, 'open', 'bufe'));
    const nb = await page.evaluate(() => { const b = G.st.branches[1]; return [b.autoStock, b.autoPrice, b.autoStaff]; });
    assert.deepEqual(nb, [true, true, false]);
    await page.evaluate(() => G.days(0));
    await page.click('[data-tab="settings"]');
    await page.click('[data-a="setAll"][data-k="autoStaff"][data-on="1"]');
    assert.ok(await page.evaluate(() => G.st.branches.every(b => b.autoStaff)));
    await page.click('[data-a="setAll"][data-k="autoStaff"][data-on="0"]');
    assert.ok(await page.evaluate(() => G.st.branches.every(b => !b.autoStaff)));
  });

  await test('sektör direktörü yedek bırakarak şube açar ve yükseltir', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0);
      const st = G.st; G.act(st, 'enter', 'bufe'); st.cash = 5e6;
      G.act(st, 'director', 'bufe');
      G.days(40);
      const mine = st.branches.filter(b => b.sec === 'bufe');
      return { n: mine.length, lvls: mine.map(b => b.lvl), cash: st.cash };
    });
    assert.equal(r.n, 8, 'direktör 8 şubeye kadar açmalı');
    assert.ok(r.lvls.some(l => l > 1), 'en az bir şube yükseltilmeli');
    assert.ok(r.cash > 0, 'direktör nakdi eksiye düşürmemeli');
  });

  await test('10 gün borçta kalmak kalp götürür, üç kalp gidince iflas ekranı çıkar', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.st.cash = -5e6; G.days(10); });
    assert.equal(await page.evaluate(() => G.st.hearts), 2);
    await page.evaluate(() => G.days(25));
    assert.ok(await page.evaluate(() => G.st.over));
    assert.ok(await page.isVisible('#endScreen'));
    assert.equal(await page.textContent('#endTitle'), 'İFLAS');
    await page.click('#btnEndB');
    assert.ok(await page.evaluate(() => !G.st.over && G.st.day === 0));
  });

  await test('1 milyar ₺ net değerde kazanma ekranı çıkar ve oyun devam edebilir', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.st.cash = 1.2e9; G.days(1); });
    assert.ok(await page.evaluate(() => G.st.won));
    assert.ok(await page.isVisible('#endScreen'));
    assert.equal(await page.textContent('#endTitle'), 'HOLDİNG BAŞKANI');
    await page.click('#btnEndA');
    assert.ok(await page.isHidden('#endScreen'));
    await page.evaluate(() => G.days(3));
    assert.ok(await page.isHidden('#endScreen'), 'kazandıktan sonra ekran tekrar açılmamalı');
  });

  await test('kayıt sayfa yenilense de korunur', async () => {
    await page.goto(FILE + '?mute&seed=9');
    await page.evaluate(() => localStorage.clear());
    await page.goto(FILE + '?mute&seed=9');
    await page.click('#btnNew');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.days(15); G.save(); });
    const before = await page.evaluate(() => ({ day: G.st.day, cash: G.st.cash }));
    await page.reload();
    assert.ok(await page.isVisible('#btnContinue'));
    await page.click('#btnContinue');
    const after = await page.evaluate(() => ({ day: G.st.day, cash: G.st.cash }));
    assert.deepEqual(after, before);
    await page.evaluate(() => localStorage.clear());
  });

  await test('aynı tohum ve aynı kararlar aynı sonucu verir; durumda NaN yok', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const play = () => { const st = G.createState(123); G.act(st, 'enter', 'bufe');
        for (let d = 0; d < 400; d++) { G.simDay(st); if (st.branches.some(b => b.stock < b.avgSales)) G.act(st, 'stock', st.branches[0].id); if (d === 50) G.act(st, 'open', 'bufe'); }
        return st; };
      const a = play(), b = play();
      const json = JSON.stringify(a);
      return { same: json === JSON.stringify(b), nan: /NaN|Infinity|null/.test(JSON.stringify(a.branches)) };
    });
    assert.ok(r.same, 'deterministik olmalı'); assert.ok(!r.nan, 'şube verisinde NaN/Infinity olmamalı');
  });

  await test('denge: tam otomatik bot 200-1500 gün arasında Holding Başkanı olur, elle tek şube 300 günde olamaz', async () => {
    const r = await page.evaluate(() => [1, 2, 3].map(s => G.botRun(2000, s)).concat([G.botRun(300, 4, true)]));
    for (const x of r.slice(0, 3)) {
      const d = x.milestones['Holding Başkanı'];
      assert.ok(d >= 200 && d <= 1500, 'kazanma günü ' + d);
      assert.ok(!x.over);
    }
    assert.ok(!r[3].won && !r[3].over && r[3].nw > 150000, 'elle oynayan bot büyümeli ama kazanmamalı');
  });

  await test('telefon ekranında yatay taşma yok', async () => {
    const m = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const p = await m.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&seed=3&auto');
    await p.evaluate(() => { G.setSpeed(0); G.st.cash = 3e6; G.act(G.st, 'enter', 'bufe'); G.act(G.st, 'enter', 'kafe'); G.days(6); });
    for (const t of ['sectors', 'report', 'settings']) {
      await p.tap('[data-tab="' + t + '"]');
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 1, t + ' sekmesinde ' + over + 'px taşma');
      if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, 'mobile-' + t + '.png'), fullPage: true });
    }
    await p.tap('[data-tab="sectors"]');
    await p.tap('[data-open="bufe"]');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 1, 'şube sayfasında ' + over + 'px taşma');
    if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, 'mobile-branch.png'), fullPage: true });
    await m.close();
  });

  await test('konsolda hata yok', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  for (const [s, n] of results) console.log(s + ' ' + n);
  const failed = results.filter(r => r[0] === '✗').length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' test geçti');
  process.exit(failed ? 1 : 0);
}
run().catch((e) => { console.error(e); process.exit(1); });
