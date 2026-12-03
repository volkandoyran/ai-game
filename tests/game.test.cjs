// Holding Başkanı tarayıcı testleri.
// Çalıştırma: node tests/game.test.cjs   (playwright ve Chromium kurulu olmalı)
// Ekran görüntüleri: SHOT_DIR ortam değişkeni verilirse oraya yazılır.
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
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
    if (process.env.ONLY && !name.includes(process.env.ONLY)) return; // ONLY=v14 node tests/game.test.cjs
    try { await fn(); results.push(['✓', name]); }
    catch (e) { results.push(['✗', name + '\n    ' + (e && e.message || e)]); }
  }
  // nocards: karar kartı çıkmasın (kartlarla ilgisi olmayan testler için); kart testleri cards() kullanır
  const fresh = async (q = '') => { await page.goto(FILE + '?fresh&mute&nocards&seed=42' + q); await page.waitForFunction(() => window.G); };
  const cards = async (q = '') => { await page.goto(FILE + '?fresh&mute&seed=42' + q); await page.waitForFunction(() => window.G); };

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
    // v24 Aşama C: yerel doygunluk. Direktör, yeni şube tek şubenin %30'undan az talep getirecekse açmaz (Mahalle'de 6 şube).
    assert.equal(r.n, 6, 'direktör doygunluk sınırına kadar açmalı');
    assert.ok(r.lvls.some(l => l > 1), 'en az bir şube yükseltilmeli');
    assert.ok(r.cash > 0, 'direktör nakdi eksiye düşürmemeli');
  });

  await test('10 gün borçta kalmak kalp götürür; kalpler bitince 30 günlük kayyum, toparlanamazsa iflas', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.st.cash = -5e6; G.days(10); });
    assert.equal(await page.evaluate(() => G.st.hearts), 2);
    await page.evaluate(() => G.days(20));
    const k = await page.evaluate(() => ({ h: G.st.hearts, rd: G.st.restructuringDays, over: G.st.over, open: G.act(G.st, 'open', 'bufe') }));
    assert.equal(k.h, 0); assert.equal(k.rd, 30, 'kayyum 30 gün olmalı'); assert.equal(k.over, false, 'kalpler bitince oyun hemen bitmemeli');
    assert.match(k.open, /Kayyum/, 'kayyumda yatırım yapılamamalı');
    assert.ok(await page.isVisible('.restr'), 'kayyum paneli görünmeli');
    assert.match(await page.textContent('#hearts'), /⚖️ 30 gün/);
    await page.evaluate(() => G.days(31));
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

  await test('karar kartı gelince oyun duraklar, seçim uygulanır', async () => {
    await cards('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.act(G.st, 'toggle', G.st.branches[0].id, 'autoStock'); });
    const day = await page.evaluate(() => { for (let i = 0; i < 40 && !G.st.pending; i++) G.days(1); return G.st.day; });
    assert.ok(await page.evaluate(() => !!G.st.pending), 'kart çıkmalı');
    assert.ok(await page.isVisible('#cardModal'), 'kart ekranı görünmeli');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'card.png') });
    await page.evaluate(() => G.setSpeed(10));
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => G.st.day), day, 'kart açıkken gün ilerlememeli');
    const n = await page.evaluate(() => G.st.stats.cards);
    await page.click('#cardModal [data-a="decide"][data-i="0"]');
    assert.ok(await page.evaluate(() => !G.st.pending));
    assert.equal(await page.evaluate(() => G.st.stats.cards), n + 1);
    assert.ok(await page.isHidden('#cardModal'));
    await page.waitForTimeout(700);
    assert.ok(await page.evaluate(() => G.st.day) > day, 'karar sonrası oyun devam etmeli');
    await page.evaluate(() => G.setSpeed(0));
  });

  await test('güvenli seçenek asla kalp götürmez; riskli seçenek bazen götürür', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      let safeLoss = 0, riskyLoss = 0, riskyTries = 0;
      for (const c of G.CARDS) for (let seed = 1; seed <= 40; seed++) {
        const mk = () => { const st = G.createState(seed); st.cash = 1e6; G.act(st, 'enter', 'bufe'); G.act(st, 'enter', 'kafe'); st.day = 100;
          st.pending = { id: c.id, day: 100, deadline: 106, secs: ['bufe'], scale: 2e4 }; return st; };
        const a = mk(); G.act(a, 'decide', c.def); if (a.hearts < 3) safeLoss++;
        c.opts.forEach((o, i) => { if (!o.risky) return; const b = mk(); riskyTries++; G.act(b, 'decide', i); if (b.hearts < 3) riskyLoss++; });
      }
      return { safeLoss, riskyLoss, riskyTries };
    });
    assert.equal(r.safeLoss, 0, 'güvenli seçenek kalp götürdü');
    assert.ok(r.riskyLoss > 0 && r.riskyLoss < r.riskyTries, 'riskli seçenek bazen kalp götürmeli: ' + r.riskyLoss + '/' + r.riskyTries);
  });

  await test('duraklatma kapalıyken kart sayfada bekler, süre dolunca güvenli seçenek uygulanır; danışman anında seçer', async () => {
    await cards('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.act(G.st, 'setDefault', 'pauseOnCard', false); for (let i = 0; i < 40 && !G.st.pending; i++) G.days(1); });
    assert.ok(await page.isHidden('#cardModal'), 'duraklatma kapalıyken tam ekran kart çıkmamalı');
    assert.ok(await page.isVisible('#panel .decision'), 'kart panelin üstünde görünmeli');
    await page.evaluate(() => G.days(6));
    assert.ok(await page.evaluate(() => !G.st.pending || G.st.pending.day > G.st.day - 6), 'süre dolunca kart kapanmalı');
    const auto = await page.evaluate(() => { const st = G.createState(77); st.settings.autoDecide = true; G.act(st, 'enter', 'bufe');
      for (let i = 0; i < 80; i++) { G.simDay(st); if (st.pending) return 'bekleyen kart'; } return st.stats.cards; });
    assert.ok(typeof auto === 'number' && auto >= 2, 'danışman kartları karara bağlamalı: ' + auto);
  });

  await test('sinerji: Büfe + Kafe talebi artırır, Lojistik + Market maliyeti düşürür, rozet yanar', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 1e6; G.act(st, 'enter', 'bufe');
      const b = st.branches[0], d0 = G.demandAt(st, b, b.price);
      G.act(st, 'enter', 'kafe');
      const d1 = G.demandAt(st, b, b.price);
      const s2 = G.createState(3); s2.rankIdx = 2; s2.cash = 1e9; G.act(s2, 'enter', 'market');
      const u0 = G.unitCost(s2, 'market'); G.act(s2, 'enter', 'lojistik'); const u1 = G.unitCost(s2, 'market');
      return { ratio: d1 / d0, syn: st.synergy.slice(), cost: u1 / u0, syn2: s2.synergy.slice() };
    });
    assert.ok(Math.abs(r.ratio - 1.12) < 1e-9, 'talep oranı ' + r.ratio);
    assert.ok(r.syn.includes('sokak'));
    assert.ok(Math.abs(r.cost - 0.8) < 1e-9, 'maliyet oranı ' + r.cost);
    assert.ok(r.syn2.includes('tedarik'));
    await page.evaluate(() => G.days(0));
    await page.click('[data-tab="holding"]'); await page.click('[data-a="holdtab"][data-t="growth"]'); // v16: sinerjiler Büyüme konusunda
    assert.equal(await page.locator('.badge.on').count(), 1);
  });

  await test('rütbe: sektör kilitleri ve terfi bildirimi', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => { const st = G.st; G.setSpeed(0); st.cash = 3e6; G.act(st, 'enter', 'bufe'); return G.act(G.createState(1), 'enter', 'restoran'); });
    assert.equal(typeof r, 'string', 'Mahalle Esnafı restorana girememeli');
    await page.evaluate(() => G.days(1));
    assert.equal(await page.evaluate(() => G.st.rankIdx), 1);
    assert.ok(await page.isVisible('#rankUp .ru'), 'terfi bildirimi görünmeli');
    assert.equal(await page.evaluate(() => G.act(G.st, 'enter', 'restoran')), true);
  });

  await test('yeni şube sektördeki şubenin açık otomasyonlarını devralır', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(7); st.cash = 1e6; st.nextCard = 1e9; G.act(st, 'enter', 'bufe');
      const a = st.branches[0]; ['autoStock', 'autoPrice', 'autoStaff'].forEach(k => G.act(st, 'toggle', a.id, k));
      G.act(st, 'open', 'bufe'); const b = st.branches[1], b0 = [b.autoStock, b.autoPrice, b.autoStaff];
      G.act(st, 'enter', 'kafe'); const k = st.branches.find(x => x.sec === 'kafe'); // başka sektör etkilenmez
      G.act(st, 'toggle', b.id, 'autoPrice'); G.act(st, 'open', 'bufe'); const c = st.branches[st.branches.length - 1];
      return { b: b0, k: [k.autoStock, k.autoPrice, k.autoStaff], c: [c.autoStock, c.autoPrice, c.autoStaff], mode: st.sectors.bufe.mode };
    });
    assert.deepEqual(r.b, [true, true, true], 'ikinci şube ilk şubenin otomasyonunu almalı');
    assert.deepEqual(r.k, [false, false, false], 'yeni sektörün ilk şubesi Ayarlar varsayılanıyla açılır');
    assert.deepEqual(r.c, [true, false, true], 'en son açılan şubeyi örnek almalı');
    assert.ok(r.mode == null, 'sektör seviyesi elle seçilmedikçe değişmemeli');
  });

  await test('esnaf kredisi: banka açılmadan önce tek küçük kredi çekilebilir, arayüzden de', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const a = G.createState(8); a.cash = 801;
      const lim = G.starterLoan(a), big = G.act(a, 'loan', 100e3, 2, true), ok = G.act(a, 'loan', 50e3, 2, true);
      const l = a.loans[0], again = G.act(a, 'loan', 50e3, 1);
      return { lim, big, ok, cash: a.cash, days: l.days, v: l.v, again, after: G.starterLoan(a) };
    });
    assert.equal(r.lim, 50e3); assert.equal(typeof r.big, 'string'); assert.equal(r.ok, true);
    assert.equal(r.cash, 50801); assert.equal(r.days, 90, 'esnaf kredisi 90 gün'); assert.equal(r.v, false, 'sabit faizli');
    assert.equal(typeof r.again, 'string', 'aynı anda ikinci esnaf kredisi yok'); assert.equal(r.after, 0);
    // arayüz: Finans açılınca kilitli bankada çekilebilir düğme ve hedef görünür
    await page.click('#btnNew');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.st.cash = 801; G.st.unlockedTabs.finance = true; G.days(0); });
    await page.click('[data-tab="finance"]');
    const btn = page.locator('[data-a="starterLoan"]');
    assert.ok(await btn.isEnabled(), 'esnaf kredisi düğmesi açık olmalı');
    assert.match(await page.locator('#panel').innerText(), /Semt Tüccarı/);
    await btn.click();
    const u = await page.evaluate(() => ({ cash: G.st.cash, n: G.st.loans.length }));
    assert.equal(u.n, 1); assert.equal(u.cash, 50801);
    assert.ok(await page.locator('[data-a="starterLoan"]').isDisabled(), 'ikinci kredi düğmesi kapalı');
    assert.ok(await page.locator('[data-a="repay"]').count() === 1, 'aktif kredi tablosu görünür');
  });

  await test('kredi: rütbe kilidi, çekme, ödenmeyen taksit kalp götürür, erken kapatma', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const a = G.createState(5);
      const locked = G.act(a, 'loan', 100e3, 0);
      a.rankIdx = 1;
      const ok = G.act(a, 'loan', 100e3, 0);
      const cashAfter = a.cash, debt = a.loans[0].left;
      a.cash = 0; // şube yok: kasaya para girmez, eksiye de düşmez
      for (let i = 0; i < 5; i++) G.simDay(a);
      const b = G.createState(6); b.rankIdx = 1; G.act(b, 'loan', 50e3, 1); G.simDay(b);
      const paid = b.loans[0].left < 50e3 * 1.15;
      const repay = G.act(b, 'repay', b.loans[0].id);
      return { locked, ok, cashAfter, debt, hearts: a.hearts, paid, repay, left: b.loans.length };
    });
    assert.equal(typeof r.locked, 'string');
    assert.equal(r.ok, true);
    assert.equal(r.cashAfter, 250e3);
    // v24 Aşama C: 150 Bin kasaya 100 Bin kredi = borç oranı %40 → kaldıraç primi 1 + 2 × (0,40 − 0,25) = 1,3; faiz %6 × 1,3
    assert.ok(Math.abs(r.debt - 100e3 * (1 + 0.06 * 1.3)) < 1, 'faizli borç ' + r.debt);
    assert.equal(r.hearts, 2, '5 gün ödenmeyen taksit bir kalp götürmeli');
    assert.ok(r.paid); assert.equal(r.repay, true); assert.equal(r.left, 0);
  });

  await test('vergi 30 günde bir kademeli dilimle alınır, zarar devreder', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const a = G.createState(5); a.day = 29; a.taxAcc = 1e6; const c0 = a.cash; G.simDay(a);
      const b = G.createState(5); b.day = 29; b.taxAcc = -5e5; const c1 = b.cash; G.simDay(b);
      return { paid: c0 - a.cash, total: a.taxPaid, none: c1 - b.cash, carry: b.taxAcc };
    });
    assert.ok(Math.abs(r.paid - 1.5e5) < 1, 'ilk 1 Mn %15: ' + r.paid); assert.ok(Math.abs(r.total - 1.5e5) < 1);
    const t = await page.evaluate(() => ({ big: G.bracketTax(20e6), huge: G.bracketTax(200e6) }));
    assert.ok(Math.abs(t.big - (1.5e5 + 9e6 * 0.2 + 10e6 * 0.25)) < 1, 'dilimler: ' + t.big);
    assert.ok(t.huge / 200e6 > 0.25 && t.huge / 200e6 < 0.3, 'efektif oran kademeli artmalı');
    assert.equal(r.none, 0); assert.ok(r.carry < 0);
  });

  await test('M&A: Zincir Patronu rütbesinde rakipler çıkar, satın alınan şubeler bünyeye katılır', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 30e6; G.act(st, 'enter', 'bufe');
      const early = G.act(G.createState(2), 'buyRival', 1);
      for (let i = 0; i < 60 && !st.rivals.length; i++) G.days(1);
      const rv = st.rivals[0]; if (!rv) return { none: true };
      st.cash = rv.price + 1e6;
      const before = st.branches.filter(b => b.sec === rv.sec).length;
      const ok = G.act(st, 'buyRival', rv.id);
      return { early, ok, gained: st.branches.filter(b => b.sec === rv.sec).length - before, n: rv.n, lvl: st.branches[st.branches.length - 1].lvl, want: rv.lvl, gone: !st.rivals.some(x => x.id === rv.id), entered: st.sectors[rv.sec].entered };
    });
    assert.ok(!r.none, 'rakip çıkmalı');
    assert.equal(typeof r.early, 'string');
    assert.equal(r.ok, true); assert.equal(r.gained, r.n); assert.equal(r.lvl, r.want); assert.ok(r.gone); assert.ok(r.entered);
    await page.evaluate(() => G.days(0));
    await page.click('[data-tab="finance"]');
    assert.ok(await page.isVisible('text=Banka & Kredi'));
  });

  await test('prestij: Global Holding kurulur, vizyon perkleri yeni oyuna taşınır ve kalıcıdır', async () => {
    await page.goto(FILE + '?mute&nocards&seed=11');
    await page.evaluate(() => localStorage.clear());
    await page.goto(FILE + '?mute&nocards&seed=11&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.st.cash = 1.5e9; G.days(1); });
    assert.ok(await page.isVisible('#btnPrestige'));
    await page.click('#btnPrestige');
    await page.click('[data-p="confirm"]');
    const v = await page.evaluate(() => G.meta.vision);
    assert.ok(v >= 10, 'vizyon ' + v);
    await page.click('[data-p="perk"][data-k="capital"]');
    await page.click('[data-p="perk"][data-k="heart"]');
    await page.click('[data-p="start"]');
    const s = await page.evaluate(() => ({ cash: G.st.cash, hearts: G.st.hearts, max: G.st.maxHearts, gen: G.st.gen, day: G.st.day, won: G.st.won }));
    assert.deepEqual(s, { cash: 300e3, hearts: 4, max: 4, gen: 2, day: 0, won: false });
    await page.reload();
    const m = await page.evaluate(() => G.meta);
    assert.equal(m.perks.capital, 1); assert.equal(m.prestiges, 1);
    await page.evaluate(() => localStorage.clear());
  });

  await test('eski (v1) kayıt güvenle yüklenir ve oynanmaya devam eder', async () => {
    await page.goto(FILE + '?mute&seed=9');
    await page.evaluate(() => {
      localStorage.clear();
      // v1 biçimi: yeni alanlar yok
      const old = { v: 1, seed: 9, r: 9, day: 200, cash: 2e6, hearts: 2, debtDays: 0, over: false, won: false, wonAck: false, peak: 3e6, nextId: 3,
        wageMul: 1.08, priceMul: 1.06, sectors: {}, branches: [], mods: [{ name: 'Turizm sezonu', secs: ['kafe'], demand: 1.35, days: 5 }], log: [], hist: [], nextEvent: 210,
        settings: { autoStock: true, autoPrice: false, autoStaff: true } };
      for (const s of G.SECTORS) old.sectors[s.id] = { entered: s.id === 'bufe' || s.id === 'kafe', director: s.id === 'bufe', campaign: 0 };
      const br = (id, sec) => ({ id, sec, lvl: 2, pop: 1.1, cashiers: 2, price: G.SEC[sec].P, stock: 50, invested: G.SEC[sec].C, autoStock: true, autoPrice: false, autoStaff: true, avgSales: 20,
        last: { demand: 0, sold: 0, rev: 0, profit: 0, stockout: false, restocked: 0 } });
      old.branches = [br(1, 'bufe'), br(2, 'kafe')];
      localStorage.setItem('holding-save-v1', JSON.stringify(old));
    });
    await page.reload();
    assert.ok(await page.isVisible('#btnContinue'));
    await page.click('#btnContinue');
    const r = await page.evaluate(() => { G.setSpeed(0); G.days(60); const st = G.st;
      return { pw: st.personalWealth, cs: st.cSuite, pol: st.autoPolicies.crisis, rd: st.restructuringDays, v: st.v, day: st.day, hearts: st.hearts, max: st.maxHearts, rank: st.rankIdx, syn: st.synergy, nan: /NaN|Infinity/.test(JSON.stringify(st)), branches: st.branches.length, loans: Array.isArray(st.loans), pause: st.settings.pauseOnCard }; });
    assert.equal(r.v, 20); assert.equal(r.day, 260); assert.equal(r.max, 3); assert.ok(r.rank >= 1);
    assert.equal(r.pw, 0); assert.deepEqual(r.cs, { cfo: 0, cmo: 0, coo: 0 }); assert.equal(r.pol, 'manual'); assert.equal(r.rd, 0);
    assert.ok(r.syn.includes('sokak')); assert.ok(!r.nan); assert.ok(r.branches >= 2); assert.ok(r.loans); assert.equal(r.pause, true);
    await page.evaluate(() => localStorage.clear());
  });

  await test('borsa: alım-satım, dalgalanma, temettü, net değere ekleme; olaylar hisseyi etkiler', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(21); st.cash = 1e6;
      const p0 = st.mkt.p.TKNO;
      const ok = G.act(st, 'stockBuy', 'TKNO', 500e3);
      const nw0 = G.netWorth(st);
      const held = st.port.TKNO.q;
      for (let i = 0; i < 40; i++) G.simDay(st);
      const moved = st.mkt.p.TKNO !== p0;
      const hist = st.mkt.h.TKNO.length;
      const divLog = st.log.some(l => l.text.includes('temettü'));
      const pv = G.portfolioValue(st);
      const sell = G.act(st, 'stockSell', 'TKNO', 1);
      // olay etkisi: soğuk kış (enerji talebi +%50) aktifken ENRJ ortalamada yükselmeli
      let up = 0, n = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const a = G.createState(seed), b = G.createState(seed);
        a.mods.push({ name: 'Soğuk kış', secs: ['enerji'], demand: 1.5, days: 20 });
        for (let i = 0; i < 20; i++) { G.simDay(a); G.simDay(b); }
        up += a.mkt.p.ENRJ / b.mkt.p.ENRJ; n++;
      }
      const news = st.news.length;
      return { ok, nwDrop: 1e6 - nw0, held, moved, hist, divLog, pv, sell, port: Object.keys(st.port).length, eventEffect: up / n, news,
        nan: /NaN|Infinity/.test(JSON.stringify(st.mkt)) };
    });
    assert.equal(r.ok, true); assert.ok(r.held > 0);
    assert.ok(r.nwDrop > 0 && r.nwDrop < 2000, 'yalnızca komisyon kadar düşmeli: ' + r.nwDrop);
    assert.ok(r.moved); assert.equal(r.hist, 41); assert.ok(r.divLog, 'temettü ödenmeli'); assert.ok(r.pv > 0);
    assert.equal(r.sell, true); assert.equal(r.port, 0);
    assert.ok(r.eventEffect > 1.05, 'soğuk kış enerji hissesini yükseltmeli: ×' + r.eventEffect);
    assert.ok(r.news > 0, 'haber bandına haber düşmeli'); assert.ok(!r.nan);
    await page.goto(FILE + '?fresh&mute&nocards&seed=42&auto');
    await page.evaluate(() => { G.setSpeed(0); G.st.cash = 2e6; G.days(3); });
    await page.click('[data-tab="finance"]'); await page.click('[data-a="fintab"][data-t="stocks"]');
    assert.equal(await page.locator('.stk').count(), 8);
    await page.click('[data-a="sbuy"][data-id="GIDA"][data-f="0.1"]');
    assert.ok(await page.evaluate(() => G.st.port.GIDA && G.st.port.GIDA.q > 0));
  });

  await test('gayrimenkul: rütbe kilidi, günlük kira, değer artışı, satış', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(4); st.cash = 3e6;
      const locked = G.act(st, 'buyProp', 'plaza');
      const ok = G.act(st, 'buyProp', 'dukkan');
      const c0 = st.cash, v0 = st.props[0].v, expRent = G.propNet(st, st.props[0]);
      G.simDay(st);
      const rent = st.cash - c0;
      const nwHas = G.netWorth(st) > st.cash + st.props[0].v * 0.99;
      const sell = G.act(st, 'sellProp', st.props[0].id);
      return { locked, ok, rent, expRent, grew: st.props.length === 0, v0, nwHas, sell, cash: st.cash };
    });
    assert.equal(typeof r.locked, 'string'); assert.equal(r.ok, true);
    assert.ok(r.expRent > 0 && Math.abs(r.rent - r.expRent) < 5, 'net kira ' + r.rent + ' / ' + r.expRent);
    assert.ok(r.nwHas); assert.equal(r.sell, true);
  });

  await test('Başkanlık Koleksiyonu: itibar, unvan rozeti ve prestij çarpanı', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 60e6;
      const company = G.act(st, 'buyLux', 'yali'); // şirket kasası koleksiyona harcanamaz
      st.personalWealth = 60e6;
      const rep0 = st.rep;
      const ok = G.act(st, 'buyLux', 'yali');
      const twice = G.act(st, 'buyLux', 'yali');
      const v = G.createState(1); v.won = true; v.wonDay = 600; v.peak = 1e9; const base = G.visionFor(v);
      v.lux = [{ id: 'kulup' }]; const boosted = G.visionFor(v);
      return { company, pw: st.personalWealth, cash: st.cash, ok, twice, dRep: st.rep - rep0, base, boosted };
    });
    assert.match(r.company, /Kişisel servet/i); assert.equal(r.cash, 60e6, 'şirket kasası değişmemeli'); assert.equal(r.pw, 20e6);
    assert.equal(r.ok, true); assert.equal(typeof r.twice, 'string'); assert.equal(r.dRep, 8);
    assert.ok(r.boosted > r.base, r.base + ' → ' + r.boosted);
    await page.evaluate(() => G.days(0));
    await page.evaluate(() => { G.st.unlockedTabs.holding = true; G.days(0); });
    await page.click('#cashBox');
    assert.ok(await page.isVisible('#sumCard'));
    assert.match(await page.textContent('#sumCard'), /Boğaz Beyi/);
    await page.click('#cashBox');
    await page.click('[data-tab="holding"]'); await page.click('[data-a="holdtab"][data-t="personal"]'); // v16: koleksiyon Kişisel konuda
    assert.equal(await page.locator('.lux .badge.on').count(), 1);
  });

  await test('haber bandı akar, hisse ve haber içerir, oyun duraklayınca durur', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(1); G.days(20); G.rebuildTicker(); });
    const txt = await page.textContent('#tickTrack');
    assert.ok(txt.includes('TKNO') && txt.includes('ENRJ'), 'hisse fiyatları bantta olmalı');
    assert.ok(!(await page.evaluate(() => document.getElementById('tickTrack').classList.contains('paused'))));
    await page.evaluate(() => G.setSpeed(0)); await page.waitForTimeout(100);
    assert.ok(await page.evaluate(() => document.getElementById('tickTrack').classList.contains('paused')));
    const anim = await page.evaluate(() => getComputedStyle(document.getElementById('tickTrack')).animationName);
    assert.equal(anim, 'tick');
  });

  await test('çevrimdışı: 2 saat sonra dönünce gerçek simülasyonla özet çıkar; müdürsüz şube kepenk kapatır', async () => {
    await page.goto(FILE + '?mute&nocards&seed=8');
    await page.evaluate(() => localStorage.clear());
    await page.goto(FILE + '?mute&nocards&seed=8&auto');
    const exp = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 3e6;
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe'); G.act(st, 'buyProp', 'dukkan');
      const a = st.branches[0]; ['autoStock', 'autoPrice', 'autoStaff'].forEach(k => G.act(st, 'toggle', a.id, k));
      G.act(st, 'staff', st.branches[1].id, 1);
      G.days(15); G.save();
      const clone = G.migrate(JSON.parse(JSON.stringify(st)));
      const b1 = clone.branches[1], st1 = b1.stock;
      const sum = G.simulateOffline(clone, 2 * 3600e3);
      return { sum, cash: st.cash, closedStock: [st1, b1.stock], cloneCash: clone.cash };
    });
    // başlık ekranındaki sayfada (oyun yüklü değil, kayıt üzerine yazılmaz) son görülme zamanını 2 saat geriye al
    const back = async (ms) => { await page.goto(FILE + '?mute&nocards&seed=8');
      await page.evaluate((ms) => { const raw = JSON.parse(localStorage.getItem('holding-save-v1')); raw.lastSeen = Date.now() - ms; localStorage.setItem('holding-save-v1', JSON.stringify(raw)); }, ms); };
    await back(2 * 3600e3);
    assert.equal(exp.sum.branches, 1, 'yalnızca müdürlü şube çalışmalı'); assert.equal(exp.sum.ran, 20, '2 saat = 20 gün');
    assert.equal(exp.closedStock[0], exp.closedStock[1], 'müdürsüz şube satış yapmaz');
    assert.ok(exp.sum.rent > 0 && exp.sum.wages > 0 && exp.sum.brRent > 0, 'maaş, kira ve emlak gerçek simülasyonda');
    await page.reload(); await page.click('#btnContinue');
    assert.ok(await page.isVisible('#offlineModal'), 'özet penceresi çıkmalı');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'offline.png') });
    const d0 = await page.evaluate(() => G.st.day);
    await page.evaluate(() => G.setSpeed(10)); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => G.st.day), d0, 'özet açıkken oyun ilerlememeli');
    const brief = await page.textContent('#offlineBody');
    assert.match(brief, /SABAH BRİFİNGİ/); assert.equal(await page.locator('#offlineBody .brief li').count(), 3, 'brifing 3 madde');
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#offlineModal'), 'Escape brifingi kapatır (kazancı alır)');
    const gained = await page.evaluate((c) => G.st.cash - c, exp.cash);
    assert.ok(Math.abs(gained - exp.sum.sum) <= Math.max(1, Math.abs(exp.sum.sum) * 0.001), 'çevrimdışı sonuç normal simülasyonla aynı: ' + gained + ' / ' + exp.sum.sum);
    // ayar kapalıysa ya da 5 dakikadan kısa ise pencere çıkmaz
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'setDefault', 'offline', false); G.save(); });
    await back(3600e3);
    await page.reload(); await page.click('#btnContinue');
    assert.ok(await page.isHidden('#offlineModal'), 'ayar kapalıyken çıkmamalı');
    await page.evaluate(() => { G.act(G.st, 'setDefault', 'offline', true); G.save(); });
    await back(2 * 60e3);
    await page.reload(); await page.click('#btnContinue');
    assert.ok(await page.isHidden('#offlineModal'), '5 dakikadan kısa yoklukta çıkmamalı');
    await page.evaluate(() => localStorage.clear());
  });

  await test('PWA: manifest ve ikonlar geçerli, service worker kurulur, oyun çevrimdışı açılır', async () => {
    const pub = path.resolve(__dirname, '..', 'public');
    const man = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.json'), 'utf8'));
    assert.equal(man.display, 'standalone');
    for (const ic of man.icons) {
      const buf = fs.readFileSync(path.join(pub, ic.src));
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
      assert.equal(w + 'x' + h, ic.sizes, ic.src + ' boyutu');
    }
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/manifest+json', '.png': 'image/png' };
    const server = http.createServer((req, res) => {
      let f = decodeURIComponent(req.url.split('?')[0]); if (f === '/') f = '/index.html';
      const fp = path.join(pub, f);
      if (!fp.startsWith(pub) || !fs.existsSync(fp)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(fp)] || 'application/octet-stream' }); res.end(fs.readFileSync(fp));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    const c = await browser.newContext();
    try {
      const p = await c.newPage();
      // aynı origin'de başka bir uygulamanın önbelleği ve oyunun eski bir önbelleği
      await p.goto(url + 'manifest.json');
      await p.evaluate(async () => { await (await caches.open('baska-uygulama-v1')).put('/x', new Response('x')); await (await caches.open('holding-v1')).put('/y', new Response('y')); });
      await p.goto(url + '?mute');
      await p.evaluate(() => navigator.serviceWorker.ready);
      await p.waitForFunction(async () => !(await caches.keys()).includes('holding-v1'), null, { timeout: 5000 }).catch(() => {});
      const keys = await p.evaluate(() => caches.keys());
      assert.ok(keys.includes('baska-uygulama-v1'), 'başka uygulamanın önbelleği silinmemeli: ' + keys);
      assert.ok(!keys.includes('holding-v1'), 'oyunun eski önbelleği silinmeli: ' + keys);
      await p.reload(); await p.evaluate(() => navigator.serviceWorker.ready);
      await c.setOffline(true);
      await p.reload();
      assert.ok(await p.evaluate(() => !!window.G && !!document.getElementById('btnNew')), 'çevrimdışı açılmalı');
      const link = await p.evaluate(() => document.querySelector('link[rel=manifest]').href);
      assert.ok(link.endsWith('manifest.json'));
    } finally { await c.close(); server.close(); }
  });

  // ======================= v4: kurumsal yönetim =======================
  await test('toplu işlem: tüm şubeleri +1 yükselt ve eksik kadroları doldur (maliyet net, bakiye yetmezse pasif)', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 20e6;
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe'); G.act(st, 'open', 'bufe');
      st.branches[2].lvl = 5;
      const plan = G.upgradeAllPlan(st, 'bufe'); const c0 = st.cash;
      const ok = G.act(st, 'upgradeAll', 'bufe');
      const sp = G.staffPlan(st, 'bufe'); const c1 = st.cash;
      const ok2 = G.act(st, 'fillStaff', 'bufe');
      const again = G.act(st, 'fillStaff', 'bufe');
      return { plan, spent: c0 - c1, lv: st.branches.map(b => b.lvl), ok, ok2, again, fee: c1 - st.cash, sp,
        autos: st.branches.every(b => b.autoStock && b.autoPrice && b.autoStaff), dir: st.sectors.bufe.director };
    });
    assert.equal(r.ok, true); assert.equal(r.plan.n, 2); assert.ok(Math.abs(r.spent - r.plan.cost) < 1, 'toplam maliyet planla aynı olmalı');
    assert.deepEqual(r.lv, [2, 2, 5]);
    assert.equal(r.ok2, true); assert.ok(r.autos); assert.ok(r.dir, '2+ şubede direktör de atanmalı');
    assert.equal(r.sp.n, 7); assert.ok(Math.abs(r.fee - r.sp.wage * 3) < 1, 'işe alım bedeli 3 günlük maaş');
    assert.equal(typeof r.again, 'string');
    await page.evaluate(() => { G.st.cash = 1000; G.days(0); });
    await page.click('[data-tab="sectors"]');
    if (await page.isVisible('[data-a="back"]')) await page.click('[data-a="back"]');
    assert.ok(await page.isDisabled('[data-a="upgradeAll"][data-sec="bufe"]'), 'bakiye yetmezse buton pasif');
    await page.evaluate(() => { G.st.cash = 50e6; G.days(0); });
    const before = await page.evaluate(() => G.st.branches.map(b => b.lvl).join());
    await page.click('[data-a="upgradeAll"][data-sec="bufe"]');
    assert.notEqual(await page.evaluate(() => G.st.branches.map(b => b.lvl).join()), before);
  });

  await test('borsa otomatik emirleri: hedef kârda ve zarar durdurda kendiliğinden satar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(3);
      G.act(st, 'stockBuy', 'TKNO', 50e3); G.act(st, 'stockBuy', 'BANK', 50e3);
      const bad = G.act(st, 'setOrder', 'TKNO', 'tp', 0.33);
      G.act(st, 'setOrder', 'TKNO', 'tp', 0.1); G.act(st, 'setOrder', 'BANK', 'sl', 0.1);
      st.mkt.p.TKNO *= 1.3; st.mkt.f.TKNO *= 1.3; st.mkt.p.BANK *= 0.7; st.mkt.f.BANK *= 0.7;
      const c0 = st.cash; G.simDay(st);
      return { bad, tk: !!st.port.TKNO, bk: !!st.port.BANK, gain: st.cash - c0, keep: st.autoPolicies.orders.TKNO.tp };
    });
    assert.equal(typeof r.bad, 'string');
    assert.equal(r.tk, false, 'hedef kâr emri satmalı'); assert.equal(r.bk, false, 'zarar durdur emri satmalı');
    assert.ok(r.gain > 90e3, 'satış nakde dönmeli: ' + r.gain); assert.equal(r.keep, 0.1, 'emir sonraki alımlar için kalır');
    await page.evaluate(() => { G.newGame(4); G.setSpeed(0); G.act(G.st, 'stockBuy', 'ENRJ', 20e3); G.st.unlockedTabs.finance = true; G.days(0); });
    await page.click('[data-tab="finance"]'); await page.click('[data-a="fintab"][data-t="stocks"]');
    await page.click('[data-a="order"][data-id="ENRJ"][data-k="sl"]');
    assert.equal(await page.evaluate(() => G.st.autoPolicies.orders.ENRJ.sl), 0.1);
  });

  await test('yönetim politikası: itibarı koru / nakdi koru doğru seçeneği seçer, riskliyi asla', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const out = {};
      for (const pol of ['rep', 'cash', 'safe']) {
        out[pol] = {};
        for (const c of G.CARDS) {
          const st = G.createState(8); G.act(st, 'enter', 'bufe'); G.act(st, 'enter', 'kafe'); G.act(st, 'open', 'bufe');
          st.pending = { id: c.id, day: 0, deadline: 6, secs: ['bufe'], scale: 1e5 };
          out[pol][c.id] = G.policyPick(st, c, st.pending, pol);
        }
      }
      const risky = G.CARDS.some(c => ['rep', 'cash'].some(pol => c.opts[out[pol][c.id]].risky));
      const st = G.createState(1); G.act(st, 'setPolicy', 'cash');
      const sync = [st.settings.autoDecide, G.crisisPolicy(st)];
      G.act(st, 'setDefault', 'autoDecide', true);
      sync.push(G.crisisPolicy(st));
      // politika kartı oyunu durdurmadan çözer
      const g = G.createState(4); G.act(g, 'enter', 'bufe'); G.act(g, 'setPolicy', 'rep'); G.spawnCard(g);
      return { out, risky, sync, pending: g.pending, cards: g.stats.cards };
    });
    assert.equal(r.risky, false);
    assert.equal(r.out.rep.inspect, 0, 'itibar: eksikleri gider'); assert.equal(r.out.rep.taxaudit, 0, 'itibar: defterleri aç');
    assert.equal(r.out.cash.taxaudit, 1, 'nakit: mali müşavir (beklenen maliyet en düşük)');
    assert.equal(r.out.rep.food, 1); assert.equal(r.out.cash.strike, 1, 'nakit: kalıcı zam yerine tek seferlik prim'); assert.equal(r.out.rep.strike, 0);
    assert.equal(r.out.safe.supply, 0);
    assert.deepEqual(r.sync, [false, 'cash', 'safe']);
    assert.equal(r.pending, null); assert.equal(r.cards, 1);
  });

  await test('Şirket Kasası / Kişisel Servet: maaş, stopajlı temettü, aşırı temettü cezası, sermaye artırımı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(2); st.cash = 50e6;
      for (let i = 0; i < 30; i++) st.hist.push({ day: i, profit: 1e6, nw: 0 });
      G.act(st, 'setSalary', 2);
      const sal = st.board.salary, p0 = st.personalWealth;
      G.simDay(st);
      const paidDay = st.personalWealth - p0;
      const rep0 = st.rep;
      G.act(st, 'dividend', 0.4);
      const pw1 = st.personalWealth, rep1 = st.rep;
      G.act(st, 'dividend', 1);
      const rep2 = st.rep, greedy = st.mods.some(m => m.name === 'Yatırımcı kaygısı');
      const inj0 = st.cash; G.act(st, 'inject', 1);
      return { sal, paidDay, pw1, rep0, rep1, rep2, greedy, injected: st.cash - inj0, pwLeft: st.personalWealth, itax: G.bracketOf(3e6, G.INCOME_BRACKETS) };
    });
    assert.ok(Math.abs(r.sal - 3e6) < 1, 'cömert maaş 30 günlük kârın %10\'u'); assert.ok(Math.abs(r.paidDay - (3e6 - r.itax) / 30) < 1, 'günlük maaş = aylık/30, v19: gelir vergisi kesilmiş net: ' + r.paidDay);
    assert.ok(Math.abs(r.pw1 - r.paidDay - 0.4 * (30e6 - 1e6) * 0.9) < 2e5, 'temettü %10 stopajla kişisel servete geçer: ' + r.pw1);
    assert.ok(Math.abs(r.rep1 - r.rep0) < 0.2, '%40 dağıtım güvenli');
    assert.ok(r.rep2 < r.rep1 - 5, 'aşırı temettü itibarı düşürür'); assert.ok(r.greedy, 'aşırı temettü büyümeyi yavaşlatır');
    assert.ok(r.injected > 0); assert.equal(r.pwLeft, 0);
    // arayüz: holding sekmesinde temettü butonu kişisel servete aktarır
    await fresh('&auto');
    await page.evaluate(() => { const st = G.st; G.setSpeed(0); st.cash = 10e6; st.unlockedTabs.holding = true; for (let i = 0; i < 30; i++) st.hist.push({ day: i, profit: 2e5, nw: 0 }); G.days(0); });
    await page.click('[data-tab="holding"]');
    await page.click('[data-a="dividend"][data-f="0.5"]');
    assert.ok(await page.evaluate(() => G.st.personalWealth > 0));
    assert.notEqual(await page.textContent('#walletPill'), '👛 ₺0');
  });

  await test('C-Level: rütbe kilidi, CFO vergi, CMO talep, COO maliyet; transfer ve görevden alma', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(5);
      const locked = G.act(st, 'hireC', 'cfo');
      st.cash = 100e6; st.rankIdx = 2; G.act(st, 'enter', 'bufe'); G.act(st, 'enter', 'kafe');
      const b = st.branches[0];
      const d0 = G.demandAt(st, b, b.price), oc0 = G.openCost(st, 'bufe'), tax0 = G.periodTax(st, 5e6);
      const c0 = st.cash; const ok = G.act(st, 'hireC', 'cfo'); const cost = c0 - st.cash;
      G.act(st, 'hireC', 'cfo');
      const rep0 = st.rep; G.act(st, 'transferC', 'cmo'); G.act(st, 'hireC', 'coo'); st.rep = rep0;
      const out = { locked, ok, cost, cfo: st.cSuite.cfo, cmo: st.cSuite.cmo, coo: st.cSuite.coo,
        tax: G.periodTax(st, 5e6) / tax0, dem: G.demandAt(st, b, b.price) / d0, oc: G.openCost(st, 'bufe') / oc0 };
      out.fire = G.act(st, 'fireC', 'cmo'); out.cmoAfter = st.cSuite.cmo;
      return out;
    });
    assert.equal(typeof r.locked, 'string');
    assert.equal(r.ok, true); assert.equal(r.cost, 1.5e6);
    assert.equal(r.cfo, 2); assert.equal(r.cmo, 3); assert.equal(r.coo, 1);
    assert.ok(Math.abs(r.tax - 0.92) < 1e-9, 'CFO 2. seviye vergi −%8');
    assert.ok(Math.abs(r.dem - 1.12) < 1e-6, 'CMO 3. seviye talep +%12');
    assert.ok(Math.abs(r.oc - 0.95) < 1e-9, 'COO 1. seviye açılış −%5');
    assert.equal(r.fire, true); assert.equal(r.cmoAfter, 0);
  });

  await test('Rekabet Kurumu: pazar payı %80\'i aşınca soruşturma kartı, uzlaşma şube devreder', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(6); st.cash = 50e6;
      G.act(st, 'enter', 'bufe');
      for (let i = 0; i < 7; i++) G.act(st, 'open', 'bufe');
      const low = G.marketShare(st, 'bufe');
      for (const b of st.branches) b.lvl = 5;
      const high = G.marketShare(st, 'bufe');
      st.day = 100; st.nextAudit = 0; st.nextCard = 1e9;
      let seen = false;
      for (let i = 0; i < 400 && !seen; i++) { G.simDay(st); if (st.pending && st.pending.id === 'antitrust') seen = true; }
      const n0 = st.branches.length;
      G.act(st, 'decide', 0);
      return { low, high, seen, n0, n1: st.branches.length };
    });
    assert.ok(r.low < 0.8 && r.high > 0.8, r.low + ' / ' + r.high);
    assert.ok(r.seen, 'soruşturma kartı açılmalı');
    assert.equal(r.n1, r.n0 - 1, 'uzlaşma bir şube devreder');
  });

  await test('Mega Projeler: rütbe kilidi, inşaat, bitince değer çarpanı ve kalıcı etki', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(7);
      const locked = G.act(st, 'buildMega', 'teknokent');
      st.cash = 300e6; st.rankIdx = 3; G.act(st, 'enter', 'bufe');
      const b = st.branches[0], d0 = G.demandAt(st, b, b.price), cv0 = G.companyValue(st);
      const ok = G.act(st, 'buildMega', 'teknokent'); const twice = G.act(st, 'buildMega', 'teknokent');
      const cvBuild = G.companyValue(st);
      for (let i = 0; i < 30; i++) G.simDay(st);
      const dDone = G.demandAt(st, b, b.price); st.megaProjects.teknokent.left = 1; const dNot = G.demandAt(st, b, b.price); st.megaProjects.teknokent.left = 0;
      return { locked, ok, twice, drop: cv0 - cvBuild, left: st.megaProjects.teknokent.left, mv: G.megaValue(st), dem: dDone / dNot };
    });
    assert.equal(typeof r.locked, 'string'); assert.equal(r.ok, true); assert.equal(typeof r.twice, 'string');
    assert.ok(Math.abs(r.drop - 20e6) < 1, 'inşaatta %80 sayılır: ' + r.drop);
    assert.equal(r.left, 0); assert.ok(Math.abs(r.mv - 140e6) < 1, 'bitince 1,4 kat');
    assert.ok(Math.abs(r.dem - 1.06) < 1e-9, 'teknokent talebi %6 artırır: ' + r.dem);
  });

  await test('kayyum: kasa artıda ve 5 gün kârlı kalırsa holding 1 kalple kurtulur', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(9); st.cash = 5e6; st.nextCard = 1e9;
      G.act(st, 'enter', 'market'); G.act(st, 'setAll', 'autoStock', true); G.act(st, 'setAll', 'autoPrice', true); G.act(st, 'setAll', 'autoStaff', true);
      for (let i = 0; i < 10; i++) G.simDay(st);
      for (let i = 0; i < 3; i++) G.loseHeart(st, 'test');
      const s0 = { h: st.hearts, rd: st.restructuringDays, over: st.over, buy: G.act(st, 'stockBuy', 'BANK', 1e4), ops: G.act(st, 'setAll', 'autoStock', true) };
      G.loseHeart(st, 'tekrar'); const extra = st.hearts;
      let days = 0; while (st.restructuringDays > 0 && days < 40) { G.simDay(st); days++; }
      return { s0, extra, days, h: st.hearts, over: st.over, rd: st.restructuringDays };
    });
    assert.equal(r.s0.h, 0); assert.equal(r.s0.rd, 30); assert.equal(r.s0.over, false);
    assert.match(r.s0.buy, /Kayyum/); assert.equal(r.s0.ops, true, 'operasyon ayarları serbest'); assert.equal(r.extra, 0);
    assert.ok(r.days >= 5 && r.days <= 8, 'kurtuluş ' + r.days + ' gün');
    assert.equal(r.h, 1); assert.equal(r.over, false); assert.equal(r.rd, 0);
  });

  await test('v3 kaydı v4\'e taşınır: bakiye şirket kasası olur, danışman ayarı politikaya dönüşür', async () => {
    await page.goto(FILE + '?mute&nocards&seed=12');
    await page.waitForFunction(() => window.G);
    await page.evaluate(() => {
      localStorage.clear();
      const st = G.createState(12); st.cash = 7e6; st.day = 90; st.settings.autoDecide = true; st.nextCard = 1e9;
      for (const k of ['personalWealth', 'board', 'cSuite', 'autoPolicies', 'megaProjects', 'restructuringDays', 'restrOk', 'nextAudit']) delete st[k];
      st.v = 3; localStorage.setItem('holding-save-v1', JSON.stringify(st));
    });
    await page.reload();
    await page.click('#btnContinue');
    const r = await page.evaluate(() => { const st = G.st; G.setSpeed(0); const c = st.cash; G.days(5);
      return { v: st.v, c, pw: st.personalWealth, pol: st.autoPolicies.crisis, cs: st.cSuite, mp: st.megaProjects, rd: st.restructuringDays, nan: /NaN|Infinity/.test(JSON.stringify(st)), day: st.day }; });
    assert.equal(r.v, 20); assert.equal(r.c, 7e6); assert.equal(r.pw, 0); assert.equal(r.pol, 'safe');
    assert.deepEqual(r.cs, { cfo: 0, cmo: 0, coo: 0 }); assert.deepEqual(r.mp, {}); assert.equal(r.rd, 0); assert.ok(!r.nan); assert.equal(r.day, 95);
    await page.click('[data-tab="holding"]');
    assert.ok(await page.isVisible('text=Yönetim Kurulu'));
    assert.match(await page.textContent('#walletPill'), /👛/);
    await page.evaluate(() => localStorage.clear());
  });

  await test('v5 üst panel: kasa/servet/hız tek satırda, gün/unvan/⭐/❤ altındaki şirket kartında; özet kartı ve GÜNDEM', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const y = (id) => Math.round(document.getElementById(id).getBoundingClientRect().top);
      const lbl = document.querySelector('#ticker .lbl'), cs = getComputedStyle(lbl);
      return { nw: !!document.getElementById('nw'), daily: !!document.getElementById('daily'), cash: y('cashBox'), speed: y('speed'), mute: y('mute'), day: y('day'), rank: y('rank'), rep: y('repPill'), border: cs.borderRightWidth };
    });
    assert.ok(!r.nw && !r.daily, 'Net Değer ve Günlük Kâr üst panelden kalktı');
    assert.ok(Math.abs(r.speed - r.cash) < 40 && Math.abs(r.mute - r.cash) < 40, 'hız ve ses kasa satırında');
    assert.ok(r.day > r.speed + 20 && r.rank > r.speed + 20 && r.rep === r.day, 'gün/unvan/itibar kasa satırının altında, şirket kartında (v24)');
    assert.notEqual(r.border, '0px', 'GÜNDEM etiketinden sonra dikey ayraç');
    await page.click('#cashBox');
    assert.ok(await page.isVisible('#sumCard'));
    const txt = await page.textContent('#sumCard');
    assert.match(txt, /Net değer/i); assert.match(txt, /kâr/i);
    await page.click('#cashBox');
    assert.ok(!(await page.isVisible('#sumCard')));
    // bant hızı oyun hızından bağımsız: süre yalnızca metin genişliğine bağlı
    const d = await page.evaluate(() => { G.setSpeed(1); G.rebuildTicker(); const t = document.getElementById('tickTrack'); const a = parseFloat(t.style.animationDuration) / t.scrollWidth;
      G.setSpeed(10); G.rebuildTicker(); const b = parseFloat(t.style.animationDuration) / t.scrollWidth; return { a, b }; });
    assert.ok(Math.abs(d.a - d.b) < 0.002, 'sabit px/sn: ' + d.a + ' / ' + d.b);
    await page.click('[data-tab="report"]');
    assert.match(await page.textContent('#panel'), /Net değer/);
  });

  await test('kademeli açılım: Finans 250 bin ₺, Holding 1 Mn ₺ ya da 2. sektörde açılır; eski kayıt açık gelir', async () => {
    await fresh('&auto');
    const r0 = await page.evaluate(() => ({ f: G.tabLock('finance'), h: G.tabLock('holding'), u: Object.assign({}, G.st.unlockedTabs) }));
    assert.ok(r0.f && r0.h, 'yeni oyunda kilitli'); assert.deepEqual(r0.u, { finance: false, holding: false });
    assert.match(await page.textContent('[data-tab="finance"]'), /🔒/);
    await page.click('[data-tab="finance"]');
    assert.equal(await page.evaluate(() => document.querySelector('[data-tab="finance"]').classList.contains('on')), false, 'kilitli sekmeye geçilmez');
    assert.match(await page.textContent('#panel'), /İlk hedef|hedef/i);
    await page.evaluate(() => { G.setSpeed(0); G.st.cash = 300e3; G.days(1); });
    assert.deepEqual(await page.evaluate(() => G.st.unlockedTabs), { finance: true, holding: false });
    assert.ok(await page.evaluate(() => document.querySelector('[data-tab="finance"]').classList.contains('unlockAnim')), 'açılış animasyonu');
    await page.click('[data-tab="finance"]');
    assert.ok(await page.isVisible('[data-a="fintab"][data-t="tenders"]'));
    // ikinci sektör Holding'i hemen açar
    const h = await page.evaluate(() => { const st = G.st; st.cash = 600e3; st.rankIdx = 1; G.act(st, 'enter', 'bufe'); const a = st.unlockedTabs.holding; G.act(st, 'enter', 'kafe'); return [a, st.unlockedTabs.holding]; });
    assert.deepEqual(h, [false, true]);
    const old = await page.evaluate(() => { const a = G.createState(4); a.peak = 2e6; a.unlockedTabs = null; const b = G.createState(4); b.unlockedTabs = null;
      return [G.migrate(a).unlockedTabs, G.migrate(b).unlockedTabs]; });
    assert.deepEqual(old[0], { finance: true, holding: true }); assert.deepEqual(old[1], { finance: false, holding: false });
  });

  await test('Pazarlar: bölge kilitleri, bölgeye göre maliyet, Pazar Lideri rozeti ve kalıcı +%15 ciro', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(5); st.cash = 1e8;
      const lockedIlce = G.regionOpen(st, 'ilce'), lockedAbroad = G.regionOpen(st, 'almanya');
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe'); G.act(st, 'open', 'bufe');
      const allMah = st.branches.every(b => b.reg === 'mahalle');
      for (const b of st.branches) b.last.rev = 20e3;
      G.leaderTick(st);
      const leader = !!st.regions.leaders.mahalle, ilce = G.regionOpen(st, 'ilce');
      const z = G.createState(5), cMah = G.openCost(z, 'bufe', 'mahalle'), cIlce = G.openCost(z, 'bufe', 'ilce'); // aynı şube sayısında
      const setOk = G.act(st, 'setRegion', 'ilce'); G.act(st, 'open', 'bufe');
      const newReg = st.branches[st.branches.length - 1].reg;
      // aynı tohum: lider bonusu olan ve olmayan iki kopya
      const a = G.createState(8); a.cash = 1e7; G.act(a, 'enter', 'bufe');
      const b = G.migrate(JSON.parse(JSON.stringify(a))); b.regions.leaders.mahalle = 1;
      G.simDay(a); G.simDay(b);
      return { lockedIlce, lockedAbroad, allMah, leader, ilce, cMah, cIlce, setOk, newReg, ratio: b.branches[0].last.rev / a.branches[0].last.rev };
    });
    assert.equal(typeof r.lockedIlce, 'string'); assert.equal(typeof r.lockedAbroad, 'string');
    assert.ok(r.allMah); assert.ok(r.leader, 'Pazar Lideri olmalı'); assert.equal(r.ilce, true);
    assert.ok(r.cIlce > r.cMah, 'ilçe daha pahalı'); assert.equal(r.setOk, true); assert.equal(r.newReg, 'ilce');
    assert.ok(Math.abs(r.ratio - 1.15) < 1e-6, 'ciro oranı ' + r.ratio);
    await page.evaluate(() => { G.newGame(5); G.setSpeed(0); const st = G.st; st.cash = 5e6; st.unlockedTabs.holding = st.unlockedTabs.finance = true; G.act(st, 'enter', 'bufe'); G.days(0); });
    await page.click('[data-tab="holding"]'); await page.click('[data-a="holdtab"][data-t="markets"]');
    assert.ok(await page.isVisible('.regs'));
    assert.match(await page.textContent('#panel'), /Almanya/);
  });

  await test('İhale Masası: kaydırıcıyla marj, yüksek teklif zor kazanır, zararlı iş ⭐ götürür', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(7); st.cash = 1e7; st.unlockedTabs.finance = true; G.act(st, 'enter', 'bufe');
      st.nextTender = st.day; G.tenderTick(st);
      const n = st.activeTenders.length, t = st.activeTenders[0]; t.need = 1;
      const bad = G.act(st, 'bidTender', t.id, 0.9), c0 = st.cash;
      const ok = G.act(st, 'bidTender', t.id, 0.12), paid = c0 - st.cash, twice = G.act(st, 'bidTender', t.id, 0.1);
      const pLow = G.tenderWinP(st, t, 0), pHigh = G.tenderWinP(st, t, 0.35);
      // çok sayıda ihale: düşük marj daha çok kazanır
      let wLo = 0, wHi = 0;
      for (let i = 0; i < 60; i++) for (const m of [0, 0.35]) {
        const s = G.createState(100 + i); s.cash = 1e7; G.act(s, 'enter', 'bufe');
        s.activeTenders.push({ id: 1, name: 'X', gov: true, sec: 'bufe', need: 1, budget: 1e6, days: 20, deposit: 3e4, until: s.day, bid: m });
        G.tenderTick(s); if (s.contracts.length) { if (m) wHi++; else wLo++; }
      }
      // sözleşme sonuçları
      const k = G.createState(9); G.act(k, 'enter', 'bufe'); k.rep = 50;
      k.contracts.push({ id: 1, name: 'Zararlı', sec: 'bufe', need: 1, daily: 1000, cost: 1500, left: 1, deposit: 5000, net: 0 });
      const kc = k.cash; G.contractsTick(k); const lossRep = k.rep - 50, refund = k.cash - kc;
      k.rep = 50; k.contracts.push({ id: 2, name: 'Kârlı', sec: 'bufe', need: 1, daily: 2000, cost: 1500, left: 1, deposit: 0, net: 0 }); G.contractsTick(k);
      const winRep = k.rep - 50;
      k.rep = 50; k.contracts.push({ id: 3, name: 'Büyük', sec: 'bufe', need: 5, daily: 2000, cost: 1500, left: 9, deposit: 0, net: 0 }); G.contractsTick(k);
      return { n, bad, ok, paid, dep: t.deposit, twice, pLow, pHigh, wLo, wHi, lossRep, refund, winRep, cancelRep: k.rep - 50, left: k.contracts.length };
    });
    assert.equal(r.n, 3, '3 ihale açılır'); assert.equal(typeof r.bad, 'string'); assert.equal(r.ok, true); assert.equal(r.paid, r.dep); assert.equal(typeof r.twice, 'string');
    assert.ok(r.pLow > r.pHigh + 0.3, r.pLow + ' > ' + r.pHigh);
    assert.ok(r.wLo > r.wHi + 15, 'düşük marj ' + r.wLo + ' / yüksek ' + r.wHi);
    assert.ok(r.lossRep <= -5, 'zarar ⭐ götürür: ' + r.lossRep); assert.equal(r.refund, 1000 - 1500 + 5000);
    assert.ok(r.winRep > 0); assert.ok(r.cancelRep <= -7, 'şart bozulunca fesih'); assert.equal(r.left, 0);
    // arayüz: kaydırıcı canlı günceller, teklif o marjla verilir
    await page.evaluate(() => { G.newGame(7); G.setSpeed(0); const st = G.st; st.cash = 2e6; st.unlockedTabs.finance = true; G.act(st, 'enter', 'bufe'); st.nextTender = st.day; G.tenderTick(st); for (const t of st.activeTenders) t.need = 1; G.days(0); });
    await page.click('[data-tab="finance"]'); await page.click('[data-a="fintab"][data-t="tenders"]');
    const id = await page.evaluate(() => G.st.activeTenders[0].id);
    const q0 = await page.textContent('#tq-' + id);
    await page.fill('#tm-' + id, '0.3');
    assert.match(await page.textContent('#tmv-' + id), /30/);
    assert.notEqual(await page.textContent('#tq-' + id), q0, 'teklif ve şans canlı değişir');
    await page.click('[data-a="bid"][data-id="' + id + '"]');
    assert.equal(await page.evaluate((i) => G.st.activeTenders.find(t => t.id === i).bid, id), 0.3);
  });

  await test('Pazarlık: 3 tur, sabır biterse satıcı 10 gün kalkar; anlaşma indirimli satın alır; oyun duraklar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(9); st.cash = 1e8;
      const ask = G.PROPS[0].price * st.priceMul;
      G.act(st, 'negoStart', 'prop', 'dukkan'); const p0 = st.nego.ask; st.nego.floor = 0.2;
      const c0 = st.cash; G.act(st, 'negoOffer', 0.15); const deal = { closed: !st.nego, props: st.props.length, paid: c0 - st.cash };
      // karşı teklifi kabul
      G.act(st, 'negoStart', 'prop', 'dukkan'); st.nego.floor = 0.2; G.act(st, 'negoOffer', 0.25);
      const counter = st.nego.counter, pat = st.nego.patience, c1 = st.cash; G.act(st, 'negoAccept');
      const acc = { paid: c1 - st.cash, counter, pat, props: st.props.length };
      // tur sınırı
      G.act(st, 'negoStart', 'prop', 'dukkan'); st.nego.floor = 0.1; st.nego.patience = 1e9;
      G.act(st, 'negoOffer', 0.15); G.act(st, 'negoOffer', 0.15); G.act(st, 'negoOffer', 0.15); const fourth = G.act(st, 'negoOffer', 0.15); G.act(st, 'negoLeave');
      // sabır biter
      G.act(st, 'negoStart', 'prop', 'dukkan'); st.nego.floor = 0.1;
      G.act(st, 'negoOffer', 0.25); const mid = !!st.nego; G.act(st, 'negoOffer', 0.25);
      const gone = !st.nego, block = G.act(st, 'negoStart', 'prop', 'dukkan');
      st.day += 10; const again = G.act(st, 'negoStart', 'prop', 'dukkan');
      return { ask, p0, deal, acc, fourth, mid, gone, block, again };
    });
    assert.ok(Math.abs(r.p0 - r.ask) < 1);
    assert.ok(r.deal.closed); assert.equal(r.deal.props, 1); assert.ok(Math.abs(r.deal.paid - r.ask * 0.85) < 2, 'indirimli ödeme ' + r.deal.paid);
    assert.ok(r.acc.pat > 0 && r.acc.pat < 100); assert.equal(r.acc.props, 2); assert.equal(r.acc.paid, r.acc.counter); assert.ok(r.acc.counter < r.ask);
    assert.equal(typeof r.fourth, 'string', '3 turdan fazlası yok');
    assert.ok(r.mid && r.gone, 'iki sert teklifte satıcı kalkar'); assert.match(r.block, /10 gün/); assert.equal(r.again, true);
    // arayüz: pencere açılır, oyun duraklar, masadan kalkılır
    await page.evaluate(() => { G.newGame(9); const st = G.st; st.cash = 5e6; st.unlockedTabs.finance = true; G.days(0); G.setSpeed(1); });
    await page.click('[data-tab="finance"]'); await page.click('[data-a="fintab"][data-t="estate"]');
    await page.click('[data-a="negoStart"][data-ref="dukkan"]');
    assert.ok(await page.isVisible('#negoModal .patSeg'));
    const d0 = await page.evaluate(() => G.st.day); await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => G.st.day), d0, 'pazarlıkta oyun duraklar');
    await page.click('#negoModal [data-a="negoOffer"][data-d="0.05"]');
    assert.ok(await page.evaluate(() => !G.st.nego || G.st.nego.round === 1));
    if (await page.isVisible('#negoModal [data-a="negoLeave"]')) await page.click('#negoModal [data-a="negoLeave"]');
    assert.ok(!(await page.isVisible('#negoModal .patSeg')));
    await page.evaluate(() => G.setSpeed(0));
  });

  await test('Batık şirket: ucuza devral; v12: müdür, kâr, taksiti karşılayan nakit akışı ve toparlanan itibarla 10 gün; başaramazsan ⭐ kaybı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(11); st.cash = 50e6; st.rankIdx = 2;
      st.turnaroundDeals.push({ id: 900, sec: 'bufe', n: 2, lvl: 1, fair: 400e3, name: 'Test Büfe (konkordato)', price: 120e3, debt: 60e3, until: st.day + 20 });
      st.turnaroundDeals.push({ id: 901, sec: 'kafe', n: 2, lvl: 1, fair: 900e3, name: 'Test Kafe (konkordato)', price: 300e3, debt: 0, until: st.day + 20 });
      const c0 = st.cash, ok = G.act(st, 'buyTurn', 900);
      const paid = c0 - st.cash, nb = st.branches.length, loan = st.loans.some(l => l.inherited && l.amount === 60e3), auto = st.branches.some(b => b.autoPrice);
      const t = st.turnarounds[0], mine = st.branches.filter(b => t.ids.includes(b.id));
      const inv0 = mine.reduce((a, b) => a + b.invested, 0);
      const due = st.loans.find(l => l.inherited).daily;
      for (const b of mine) { b.last.profit = 5000; b.pop = 1; }
      G.turnTick(st); const notManaged = st.turnarounds[0].ok;
      for (const b of mine) b.autoPrice = true;
      for (const b of mine) b.last.profit = due / 4; G.turnTick(st); const noCover = st.turnarounds[0].ok; // kâr var ama taksiti karşılamıyor
      for (const b of mine) { b.last.profit = 5000; b.pop = 0.5; } G.turnTick(st); const lowPop = st.turnarounds[0].ok; // itibar toparlanmadı
      for (const b of mine) b.pop = 1;
      st.rep = 50;
      for (let i = 0; i < 9; i++) G.turnTick(st); const nine = st.turnarounds.some(x => x.id === 900);
      G.turnTick(st);
      const done = !st.turnarounds.some(x => x.id === 900), dRep = st.rep - 50, inv1 = mine.reduce((a, b) => a + b.invested, 0);
      G.act(st, 'buyTurn', 901); const t2 = st.turnarounds.find(x => x.id === 901);
      st.rep = 50; st.day = t2.until; G.turnTick(st);
      return { ok, paid, nb, loan, auto, notManaged, noCover, lowPop, nine, done, dRep, gain: inv1 - inv0, failed: !st.turnarounds.length, failRep: st.rep - 50 };
    });
    assert.equal(r.ok, true); assert.equal(r.paid, 120e3); assert.equal(r.nb, 2); assert.ok(r.loan, 'borç krediye dönüşür'); assert.ok(!r.auto, 'devralınan şubelerde otomasyon kapalı');
    assert.equal(r.notManaged, 0, 'müdürsüz kâr sayılmaz'); assert.equal(r.noCover, 0, 'taksiti karşılamayan kâr yetmez'); assert.equal(r.lowPop, 0, 'itibar toparlanmalı');
    assert.ok(r.nine, '9 gün yetmez'); assert.ok(r.done, 'kurtarma başarılı'); assert.equal(r.dRep, 5); assert.ok(r.gain >= 400e3 * 1.5 - 1);
    assert.ok(r.failed); assert.equal(r.failRep, -5);
  });

  await test('v4 kaydı v5\'e taşınır: şubeler Mahalle\'de, yeni alanlar güvenli, 1 Mn üstü kayıtta sekmeler açık', async () => {
    await page.goto(FILE + '?mute&nocards&seed=13');
    await page.waitForFunction(() => window.G);
    await page.evaluate(() => {
      localStorage.clear();
      const st = G.createState(13); st.cash = 3e6; st.day = 120; st.nextCard = 1e9; G.act(st, 'enter', 'bufe');
      for (const k of ['regions', 'activeTenders', 'contracts', 'nextTender', 'tenderSeq', 'turnaroundDeals', 'turnarounds', 'nextTurn', 'nego', 'negoBlock', 'unlockedTabs']) delete st[k];
      for (const b of st.branches) delete b.reg;
      st.v = 4; localStorage.setItem('holding-save-v1', JSON.stringify(st));
    });
    await page.reload();
    await page.click('#btnContinue');
    const r = await page.evaluate(() => { const st = G.st; G.setSpeed(0); G.days(20);
      return { v: st.v, u: st.unlockedTabs, reg: st.branches.map(b => b.reg), ex: st.regions.expand, ten: Array.isArray(st.activeTenders), td: Array.isArray(st.turnaroundDeals), nego: st.nego, nan: /NaN|Infinity/.test(JSON.stringify(st)), day: st.day, tenders: st.activeTenders.length }; });
    assert.equal(r.v, 20); assert.deepEqual(r.u, { finance: true, holding: true }); assert.ok(r.reg.every(x => x === 'mahalle'));
    assert.equal(r.ex, 'mahalle'); assert.ok(r.ten && r.td); assert.equal(r.nego, null); assert.ok(!r.nan); assert.equal(r.day, 140);
    assert.ok(r.tenders >= 3, 'eski kayıtta da ihaleler açılır');
    await page.click('[data-tab="holding"]');
    assert.ok(await page.isVisible('text=Yönetim Kurulu'));
    await page.evaluate(() => localStorage.clear());
  });

  await test('inceleme: bozuk kayıt (geçersiz sektör, eksik alanlar) çökmeden yüklenir', async () => {
    await page.goto(FILE + '?mute&nocards&seed=21');
    await page.waitForFunction(() => window.G);
    await page.evaluate(() => {
      localStorage.clear();
      const st = G.createState(21); st.cash = 2e6; G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe');
      delete st.branches[0].last; st.branches[1].price = null; st.branches[1].lvl = 99;
      st.branches.push({ id: 77, sec: 'uzay' }, null);
      delete st.sectors.kafe.campaign; delete st.sectors.market;
      localStorage.setItem('holding-save-v1', JSON.stringify(st));
    });
    await page.reload();
    await page.click('#btnContinue');
    const r = await page.evaluate(() => { const st = G.st; G.setSpeed(0); G.days(5);
      return { n: st.branches.length, lvl: st.branches[1].lvl, price: st.branches[1].price, camp: st.sectors.kafe.campaign, mk: !!st.sectors.market, nan: /NaN|Infinity/.test(JSON.stringify(st)), day: st.day }; });
    assert.equal(r.n, 2, 'geçersiz şubeler atılır'); assert.equal(r.lvl, 5); assert.ok(r.price > 0);
    assert.equal(r.camp, 0); assert.ok(r.mk); assert.ok(!r.nan); assert.ok(r.day >= 5);
    await page.evaluate(() => localStorage.clear());
  });

  await test('inceleme: direktörün şubeleri otomasyonla açılır, bölge dolunca aynı/alt kademedeki açık bölgeye taşar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(22); st.cash = 1e9; st.nextCard = 1e9;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 7; i++) G.act(st, 'open', 'bufe');
      const full = G.act(st, 'open', 'bufe');
      st.regions.leaders.mahalle = 1;
      const before = G.directorRegion(st, 'bufe'); // İlçe açık ama üst kademe: direktör kendiliğinden çıkmaz
      G.act(st, 'setRegion', 'ilce'); G.act(st, 'enter', 'kafe'); for (let i = 0; i < 7; i++) G.act(st, 'open', 'kafe');
      const after = G.directorRegion(st, 'kafe'); // İlçe dolu, Mahalle'de kafe yok → Mahalle'ye taşar
      st.sectors.bufe.director = false;
      st.sectors.kafe.director = true; const n0 = st.branches.length;
      G.simDay(st);
      const nb = st.branches.slice(n0);
      return { full, before, after, opened: nb.length, reg: nb.map(b => b.reg), auto: nb.every(b => b.autoStock && b.autoPrice && b.autoStaff), manualOld: !st.branches[0].autoStock };
    });
    assert.equal(typeof r.full, 'string', 'Mahalle 8 şubede dolu'); assert.equal(r.before, null); assert.equal(r.after, 'mahalle');
    assert.ok(r.opened >= 1); assert.ok(r.reg.every(x => x === 'mahalle')); assert.ok(r.auto, 'direktör şubesi stokçu ve müdürle açılır'); assert.ok(r.manualOld, 'oyuncunun elle yönettiği şubelere dokunulmaz');
  });

  await test('inceleme: müdür Pazar Lideri cirosunu hesaba katar; enflasyon maaş ve fiyatı aynı oranda artırır', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(23); st.cash = 1e7; G.act(st, 'enter', 'bufe');
      const b = st.branches[0]; b.autoPrice = b.autoStaff = true;
      const p0 = G.managerPlan(st, b); st.regions.leaders.mahalle = 1; const p1 = G.managerPlan(st, b);
      const w0 = st.wageMul, q0 = st.priceMul;
      G.triggerEvent(st, G.EVENTS.find(e => e.inflation));
      return { v0: p0.v, v1: p1.v, wr: st.wageMul / w0, pr: st.priceMul / q0 };
    });
    assert.ok(r.v1 > r.v0 * 1.05, 'lider bonusu planlanan kâra girer: ' + r.v0 + ' → ' + r.v1);
    assert.ok(Math.abs(r.wr - r.pr) < 1e-9, 'maaş ' + r.wr + ' fiyat ' + r.pr);
  });

  await test('inceleme: pazarlıkta −%10 garanti değil, nakit kontrolü var; çevrimdışı kazanç ortalama kârla; borsa beklenen getirisi drift kadar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      let low = 0, min = 1, u5 = 0;
      for (let i = 0; i < 200; i++) { const st = G.createState(300 + i); st.cash = 1e8; G.act(st, 'negoStart', 'prop', 'dukkan'); const f = st.nego.floor; if (f < 0.1) low++; if (f < 0.05) u5++; if (f < min) min = f; }
      const poor = G.createState(5); poor.cash = 1000; const noCash = G.act(poor, 'negoStart', 'prop', 'dukkan');
      const o = G.createState(6); o.cash = 1e6; G.act(o, 'enter', 'bufe'); const b = o.branches[0]; b.autoPrice = true; b.last.profit = 0; b.avgProfit = 2000;
      const off = G.offlineSummary(o, 3600e3);
      let sum = 0; const N = 150, D = 300;
      for (let i = 0; i < N; i++) { const s = G.createState(500 + i); s.mods = []; for (let d = 0; d < D; d++) { s.day++; G.marketTick(s); } sum += s.mkt.p.GLBX / 900; }
      return { low, min, u5, noCash, offProfit: off.profit, mean: sum / N, exp: Math.exp(0.0011 * D) };
    });
    assert.ok(r.low > 20 && r.min >= 0.02, 'taban %2-%30: ' + r.low + ' / ' + r.min); assert.ok(r.u5 > 0, 'v7: −%5 bile garanti değil'); assert.equal(typeof r.noCash, 'string');
    assert.ok(r.offProfit > 0, 'son gün kârı 0 olsa da ortalama kârla kazanılır');
    assert.ok(Math.abs(r.mean / r.exp - 1) < 0.2, 'ortalama ' + r.mean + ' beklenen ' + r.exp);
  });

  await test('v6 bölge kuralları: İstanbul turizmi, Ankara ihale, Japonya kalite, Orta Doğu tedarik, Avrupa denetimi, ABD fiyat savaşı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(31); st.cash = 1e9; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); G.act(st, 'enter', 'bufe');
      const k = st.branches[0], bf = st.branches[1];
      const d = (b, reg) => { const o = b.reg; b.reg = reg; const v = G.demandAt(st, b, b.price) / G.REGIONS.find(x => x.id === reg).dm; b.reg = o; return v; };
      const base = d(k, 'mahalle'), ist = d(k, 'istanbul'), istB = d(bf, 'istanbul') / d(bf, 'mahalle');
      k.pop = 1.4; const jpHi = d(k, 'japonya') / d(k, 'mahalle'); k.pop = 0.6; const jpLo = d(k, 'japonya') / d(k, 'mahalle'); k.pop = 1;
      // Ankara: devlet ihalesi şansı
      const t = { gov: true, sec: 'kafe', budget: 1e6 }; const p0 = G.tenderWinP(st, t, 0.2); bf.reg = 'ankara'; const p1 = G.tenderWinP(st, t, 0.2); bf.reg = 'mahalle';
      // Orta Doğu tedarik dalgası
      k.reg = 'ortadogu'; const seen = new Set(); for (let i = 0; i < 5; i++) { G.simDay(st); seen.add(Math.round(st.supplyDay.ortadogu * 100)); }
      const inRange = [...seen].every(v => v >= 80 && v <= 135);
      // Avrupa denetimi
      k.reg = 'almanya'; k.pop = 0.6; st.day = 29; const c0 = st.cash; G.simDay(st); const fined = st.log.some(l => /Avrupa denetimi/.test(l.text));
      // ABD fiyat savaşı
      k.reg = 'kamerika'; k.pop = 1; st.priceWar.next = st.day + 1; G.simDay(st);
      const war = st.priceWar.until > st.day; const pr = k.price; k.price = G.refPrice(st, 'kafe') * 1.2; const dw = G.demandAt(st, k, k.price); st.priceWar.until = 0; const dn = G.demandAt(st, k, k.price);
      return { ist: ist / base, istB, jpHi, jpLo, p0, p1, seen: seen.size, inRange, fined, war, warRatio: dw / dn };
    });
    assert.ok(Math.abs(r.ist - 1.15) < 1e-9, 'İstanbul kafe ' + r.ist); assert.ok(Math.abs(r.istB - 1) < 1e-9, 'büfeye turizm bonusu yok');
    assert.ok(r.jpHi > 1.3 && r.jpLo < 0.7, 'Japonya kalite: ' + r.jpHi + ' / ' + r.jpLo);
    assert.ok(r.p1 > r.p0 * 1.1 || r.p1 >= 0.97, 'Ankara ihale ' + r.p0 + ' → ' + r.p1);
    assert.ok(r.seen >= 3 && r.inRange, 'tedarik dalgası');
    assert.ok(r.fined, 'Avrupa denetim cezası'); assert.ok(r.war); assert.ok(Math.abs(r.warRatio - 0.7) < 1e-9);
  });

  await test('v6 Yönetim Kurulu hedefleri: 3 teklif, kabul, ödül; kredi çekilirse büyüme hedefi düşer; arayüz', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(32); st.cash = 5e6; st.nextCard = 1e9; st.unlockedTabs = { finance: true, holding: true }; G.act(st, 'enter', 'bufe');
      st.goals.next = st.day; G.goalsTick(st);
      const offers = st.goals.offers.length;
      const o = st.goals.offers.find(x => x.k === 'branches') || st.goals.offers[0];
      st.goals.offers = [Object.assign({}, o, { k: 'branches' })];
      const ok = G.act(st, 'acceptGoal', st.goals.offers[0].id), twice = G.act(st, 'acceptGoal', 1);
      const a = st.goals.active, c0 = st.cash, pw0 = st.personalWealth, rep0 = st.rep;
      for (let i = 0; i < a.need; i++) G.act(st, 'open', 'bufe');
      const c1 = st.cash; G.goalsTick(st);
      const done = st.goals.done, gain = st.cash - c1, pw = st.personalWealth - pw0, dRep = st.rep - rep0;
      // büyüme hedefi: kredi çekince başarısız
      st.goals.offers = [{ id: 99, k: 'growth', until: st.day + 5, reward: 1 }]; G.act(st, 'acceptGoal', 99);
      st.stats.loans++; const rep1 = st.rep; G.goalsTick(st);
      return { offers, ok, twice, done, gain, reward: a.reward, pw, dRep, failed: st.goals.failed, failRep: st.rep - rep1, active: st.goals.active };
    });
    assert.equal(r.offers, 3); assert.equal(r.ok, true); assert.equal(typeof r.twice, 'string');
    assert.equal(r.done, 1); assert.equal(r.gain, r.reward); assert.ok(r.pw > 0); assert.equal(r.dRep, 4);
    assert.equal(r.failed, 1); assert.equal(r.failRep, -3); assert.equal(r.active, null);
    await page.evaluate(() => { G.newGame(33); G.setSpeed(0); const st = G.st; st.cash = 5e6; st.unlockedTabs = { finance: true, holding: true }; G.act(st, 'enter', 'bufe'); st.goals.next = st.day; G.goalsTick(st); G.days(0); });
    await page.click('[data-tab="holding"]');
    assert.ok(await page.isVisible('text=Yönetim Kurulu Hedefleri'));
    await page.click('[data-a="acceptGoal"] >> nth=0');
    assert.ok(await page.evaluate(() => !!G.st.goals.active));
  });

  await test('v6 uzmanlaşma: 3. seviyede açılır; Butik fiyat, Zincir kapasite/maliyet; değişim bedelli', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(34); st.cash = 1e8; G.act(st, 'enter', 'kafe'); const b = st.branches[0];
      const early = G.act(st, 'setSpec', 'kafe', 'premium');
      G.act(st, 'upgrade', b.id); G.act(st, 'upgrade', b.id);
      const p = b.price * 1.25, d0 = G.demandAt(st, b, p), cap0 = G.capacity(b), u0 = G.unitCost(st, 'kafe');
      const ok = G.act(st, 'setSpec', 'kafe', 'premium'); const dP = G.demandAt(st, b, p), capP = G.capacity(b);
      const c0 = st.cash; const sw = G.act(st, 'setSpec', 'kafe', 'chain'); const paid = c0 - st.cash;
      const capC = G.capacity(b), uC = G.unitCost(st, 'kafe');
      G.act(st, 'open', 'kafe'); const nb = st.branches[st.branches.length - 1];
      const m = G.migrate(JSON.parse(JSON.stringify(st)));
      return { early, ok, dRatio: dP / d0, capP: capP / cap0, sw, paid, capC: capC / cap0, uC: uC / u0, newCap: G.capacity(nb) / (nb.cashiers * G.SEC.kafe.K), migCap: m.branches[0].capMul, spec: m.sectors.kafe.spec };
    });
    assert.equal(typeof r.early, 'string', '3. seviyeden önce seçilemez'); assert.equal(r.ok, true);
    assert.ok(Math.abs(r.dRatio - Math.pow(1.3, 1.4)) < 0.01, 'Butik talep oranı ' + r.dRatio); assert.ok(Math.abs(r.capP - 0.8) < 1e-9);
    assert.equal(r.sw, true); assert.ok(r.paid > 0, 'değişim bedelli');
    assert.ok(Math.abs(r.capC - 1.35) < 1e-9); assert.ok(Math.abs(r.uC - 0.88) < 1e-9); assert.ok(Math.abs(r.newCap - 1.35) < 1e-9, 'yeni şube stratejiyi alır');
    assert.equal(r.migCap, 1.35); assert.equal(r.spec, 'chain');
    await page.evaluate(() => { G.newGame(35); G.setSpeed(0); const st = G.st; st.cash = 5e7; G.act(st, 'enter', 'kafe'); const b = st.branches[0]; G.act(st, 'upgrade', b.id); G.act(st, 'upgrade', b.id); G.days(0); });
    await page.click('[data-open="kafe"]');
    await page.click('[data-a="setSpec"][data-k="chain"]');
    assert.equal(await page.evaluate(() => G.st.sectors.kafe.spec), 'chain');
  });

  await test('arayüz: başlangıç profilleri, gün döngüsü göğü, rütbe şeridi', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const a = G.createState(5), b = G.createState(5), c = G.createState(5);
      G.applyProfile(a, 'esnaf'); G.applyProfile(b, 'girisimci'); G.applyProfile(c, 'bankaci');
      const sky = [0, 0.25, 0.5, 0.75, 0.95].map(p => G.skyAt(p).night);
      return { a: [a.cash, a.rep, a.hearts, a.profile], b: [b.cash, b.rep, b.hearts], c: [c.cash, c.rep, c.hearts], n: G.PROFILES.length, sky };
    });
    assert.equal(r.n, 3); assert.equal(r.a[3], 'esnaf');
    assert.ok(Math.abs(r.b[0] - r.a[0] * 0.9) < 1 && r.b[1] > r.a[1], 'Genç Girişimci: −%10 nakit, +itibar');
    assert.equal(r.c[0], r.a[0] + 50e3); assert.equal(r.c[2], r.a[2] - 1, 'Eski Bankacı: +nakit, −1 kalp');
    assert.ok(r.sky.every(v => v >= 0 && v <= 1)); assert.ok(Math.max(...r.sky) > 0.6 && Math.min(...r.sky) < 0.1, 'gece ve gündüz var: ' + r.sky);
    // başlık ekranında profil seçimi yeni oyuna uygulanır
    await page.goto(FILE + '?fresh&mute&nocards&seed=42'); await page.waitForFunction(() => window.G);
    if (await page.isVisible('[data-prof="bankaci"]')) {
      await page.click('[data-prof="bankaci"]');
      assert.equal(await page.getAttribute('[data-prof="bankaci"]', 'aria-checked'), 'true');
      await page.click('#btnNew');
      assert.equal(await page.evaluate(() => G.st.profile), 'bankaci');
    }
  });

  await test('arayüz: şube listesinde bölge filtresi ve kompakt/detaylı görünüm (8+ şubede kompakt)', async () => {
    await fresh();
    await page.evaluate(() => { G.newGame(61); G.setSpeed(0); const st = G.st; st.cash = 5e7;
      G.act(st, 'enter', 'kafe'); for (let i = 0; i < 4; i++) G.act(st, 'open', 'kafe');
      st.branches.forEach((b, i) => { if (i >= 3) b.reg = 'ilce'; }); G.days(0); });
    await page.click('[data-open="kafe"]');
    assert.equal(await page.locator('.branch-list.compact').count(), 0, '5 şubede detaylı');
    assert.equal(await page.locator('[data-a="brf"]').count(), 3, 'Tümü + 2 bölge');
    await page.click('[data-a="brf"][data-k="ilce"]');
    assert.equal(await page.locator('.branch-list [data-branch]').count(), 2, 'yalnızca İlçe şubeleri');
    await page.click('[data-a="brf"][data-k="all"]');
    assert.equal(await page.locator('.branch-list [data-branch]').count(), 5);
    await page.click('[data-a="brv"][data-k="compact"]');
    assert.equal(await page.locator('.branch-list.compact').count(), 1);
    await page.click('.branch-list [data-a="brx"] >> nth=0');
    assert.equal(await page.locator('.branch-list .expanded').count(), 1, '⋯ şubeyi açar');
    // 8+ şubede varsayılan kompakt; başka sektöre geçince sıfırlanır
    await page.evaluate(() => { const st = G.st; for (let i = 0; i < 4; i++) G.act(st, 'open', 'kafe'); st.branches.forEach((b, i) => { if (i >= 3 && i < 8) b.reg = 'ilce'; }); });
    await page.click('[data-tab="sectors"]'); await page.evaluate(() => { G.act(G.st, 'enter', 'bufe'); G.days(0); });
    await page.click('[data-open="bufe"]'); await page.click('[data-tab="sectors"]');
    await page.click('[data-open="kafe"]');
    assert.ok(await page.evaluate(() => G.st.branches.filter(b => b.sec === 'kafe').length) >= 8);
    assert.equal(await page.locator('.branch-list.compact').count(), 1, '8+ şubede kompakt varsayılan');
    await page.click('[data-a="brv"][data-k="detail"]');
    assert.equal(await page.locator('.branch-list.compact').count(), 0);
    // stoksuz şube uyarı alır
    await page.evaluate(() => { const b = G.st.branches.find(x => x.sec === 'kafe'); b.stock = 0; b.autoStock = false; G.days(0); });
    assert.ok(await page.locator('.branchCard.alert-stockout').count() >= 1);
  });

  await test('arayüz: telefonda kompakt şube listesi taşmaz; Escape pazarlığı kapatır', async () => {
    const m = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    const p = await m.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&nocards&seed=4&auto');
    await p.evaluate(() => { G.setSpeed(0); const st = G.st; st.cash = 5e7; G.act(st, 'enter', 'kafe'); for (let i = 0; i < 7; i++) G.act(st, 'open', 'kafe'); st.branches.forEach((b, i) => { if (i >= 3) b.reg = 'ilce'; }); G.days(1); });
    await p.tap('[data-tab="sectors"]'); await p.tap('[data-open="kafe"]', { position: { x: 30, y: 20 } });
    assert.equal(await p.locator('.branch-list.compact').count(), 1);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 1, 'kompakt listede ' + over + 'px taşma');
    const small = await p.evaluate(() => [...document.querySelectorAll('.branch-list button, .brTools button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height).filter(h => h < 44).length);
    assert.equal(small, 0, '44px altı dokunma alanı');
    const cashOk = await p.evaluate(() => { const c = document.querySelector('#cashBox .cash'); return c.scrollWidth <= c.clientWidth + 1; });
    assert.ok(cashOk, '360px genişlikte kasa tutarı kesilmemeli');
    if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, 'mobile-compact.png'), fullPage: true });
    await p.evaluate(() => { G.st.unlockedTabs.finance = true; G.days(0); });
    await p.tap('[data-tab="finance"]'); await p.tap('[data-a="fintab"][data-t="estate"]');
    await p.tap('[data-a="negoStart"][data-ref="dukkan"]');
    assert.ok(await p.isVisible('#negoModal .patSeg'));
    assert.equal(await p.locator('#negoModal .risk').count() >= 3, true, 'tekliflerde risk etiketi');
    await p.keyboard.press('Escape');
    assert.ok(!(await p.isVisible('#negoModal .patSeg')), 'Escape masadan kalkar');
    await m.close();
  });

  await test('v7 pazarlık: satıcı karakteri, aciliyet, itibar, sert pazarlık ünü ve piyasa tabanı değiştirir; yeniden oturmak zar atmaz', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(71); st.cash = 1e9; st.rankIdx = 2;
      const f = (mut) => { const s = JSON.parse(JSON.stringify(st)); G.migrate(s); s.negoMem['prop:dukkan'] = { base: 0.1, type: 'dengeli', until: 1e9 }; mut(s); return G.negoSeller(s, 'prop', 'dukkan').floor; };
      const base = f(() => {});
      const fast = f(s => { s.negoMem['prop:dukkan'].type = 'aceleci'; }), hard = f(s => { s.negoMem['prop:dukkan'].type = 'inatci'; });
      const repHi = f(s => { s.rep = 100; }), repLo = f(s => { s.rep = 0; });
      const walked = f(s => { s.negoWalks = [s.day, s.day, s.day]; });
      const hot = f(s => { for (const id in s.mkt.p) s.mkt.p[id] = s.mkt.f[id] * 1.3; });
      // aynı ilan için taban hafızada: kalkıp yeniden oturunca değişmez
      G.act(st, 'negoStart', 'prop', 'dukkan'); const f1 = st.nego.floor; G.act(st, 'negoLeave'); G.act(st, 'negoStart', 'prop', 'dukkan'); const f2 = st.nego.floor;
      // aciliyet: ilanın süresi dolmak üzere olan rakip daha fazla indirim verir
      const s2 = G.createState(72); s2.rankIdx = 2; s2.rivals = [{ id: 900, sec: 'bufe', n: 1, lvl: 1, pop: 1, name: 'X', price: 1e6, fair: 1e6, until: s2.day + 25 }];
      s2.negoMem['rival:900'] = { base: 0.1, type: 'dengeli', until: 1e9 };
      const early = G.negoSeller(s2, 'rival', 900).floor; s2.rivals[0].until = s2.day + 1; const late = G.negoSeller(s2, 'rival', 900).floor;
      // inatçı satıcıda sabır daha hızlı biter
      const pat = (type) => { const s = G.createState(73); s.cash = 1e9; s.rankIdx = 2; s.negoMem['prop:dukkan'] = { base: 0.02, type, until: 1e9 }; G.act(s, 'negoStart', 'prop', 'dukkan'); s.nego.floor = 0.02; G.act(s, 'negoOffer', 0.1); return s.nego ? s.nego.patience : 0; };
      const old = JSON.parse(JSON.stringify(Object.assign({}, st, { v: 6, negoMem: undefined, negoWalks: undefined }))); delete old.nego.seller; delete old.nego.pm; const m = G.migrate(old);
      return { base, fast, hard, repHi, repLo, walked, hot, f1, f2, early, late, pA: pat('aceleci'), pI: pat('inatci'), mig: [m.v, typeof m.negoMem, Array.isArray(m.negoWalks), m.nego && m.nego.seller] };
    });
    assert.ok(r.fast > r.base && r.hard < r.base, 'karakter: ' + [r.fast, r.base, r.hard]);
    assert.ok(r.repHi > r.repLo, 'itibar'); assert.ok(r.walked < r.base, 'sert pazarlık ünü'); assert.ok(r.hot < r.base, 'sıcak piyasa');
    assert.equal(r.f1, r.f2, 'yeniden oturmak yeni taban üretmez');
    assert.ok(r.late > r.early, 'aciliyet: ' + r.early + ' → ' + r.late);
    assert.ok(r.pA > r.pI, 'inatçının sabrı daha hızlı biter');
    assert.deepEqual(r.mig, [20, 'object', true, 'dengeli']);
  });

  await test('v7 finans: kişisel servet kredi limitini büyütmez; devralınan borç limite tabi ve faizli; tedarikçi vadesi kârlı şubeyi stoksuz bırakmaz', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(81); st.cash = 2e6; st.rankIdx = 1;
      const l0 = G.loanLimit(st); st.personalWealth = 5e8; st.lux = []; const l1 = G.loanLimit(st);
      // kredi limitini aşan borçlu batık şirket devralınamaz
      const t = G.createState(82); t.cash = 1e6; t.rankIdx = 2;
      t.turnaroundDeals = [{ id: 1, sec: 'bufe', n: 2, lvl: 1, fair: 3e5, name: 'Borçlu Büfe', price: 1e5, debt: 5e7, until: t.day + 20 }];
      const big = G.act(t, 'buyTurn', 1);
      t.turnaroundDeals[0].debt = 1e5; const okT = G.act(t, 'buyTurn', 1); const ln = t.loans[t.loans.length - 1];
      // tedarikçi vadesi: kasa eksideyken kârlı, otomatik stoklu şube satmaya devam eder
      const s = G.createState(83); s.cash = 1e6; G.act(s, 'enter', 'bufe'); const b = s.branches[0];
      b.autoStock = b.autoPrice = b.autoStaff = true;
      for (let i = 0; i < 20; i++) G.simDay(s);
      s.cash = -20e3; b.stock = 0; G.simDay(s);
      const restocked = b.stock > 0, floorCash = s.cash, line = G.supplierLine(s);
      for (let i = 0; i < 5; i++) G.simDay(s);
      const p = G.createState(84); p.cash = -5e3; G.act(p, 'enter', 'bufe');
      return { l0, l1, big, okT, debt: ln && [ln.amount, ln.left, ln.inherited], restocked, floorCash, line, sold: b.last.sold, stockout: b.last.stockout };
    });
    assert.equal(r.l0, r.l1, 'kişisel servet şirket kredisini artırmamalı');
    assert.match(r.big, /kredi kapasiten/); assert.equal(r.okT, true);
    assert.equal(r.debt[0], 1e5); assert.ok(r.debt[1] > 1e5, 'yapılandırma faizi'); assert.equal(r.debt[2], true);
    assert.ok(r.restocked, 'eksi kasada da kârlı şube stok alır'); assert.ok(r.sold > 0 && !r.stockout);
    assert.ok(r.floorCash >= -20e3 - r.line - 5e3, 'vade tavanı aşılmaz');
  });

  await test('v8 sektör profilleri: geri dönüş, risk, bozulma ve açılış rampası sektöre göre farklı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const pay = (sec) => { const st = G.createState(5); st.cash = 1e10; st.rankIdx = 4; st.nextCard = 1e9; G.act(st, 'enter', sec); const b = st.branches[0]; b.autoStock = b.autoPrice = b.autoStaff = true; let cum = 0; for (let d = 1; d <= 300; d++) { G.simDay(st); cum += b.last.profit; if (cum >= b.invested) return d; } return 999; };
      const P = {}; for (const s of G.SECTORS) P[s.id] = pay(s.id);
      const st = G.createState(6); st.cash = 1e9; st.rankIdx = 4; G.act(st, 'enter', 'tekno'); const b = st.branches[0];
      const r0 = G.rampMul(st, b); st.day += 45; const r1 = G.rampMul(st, b);
      // bozulma: kafede stok günden güne azalır, butikte azalmaz
      const sp = (sec) => { const s = G.createState(7); s.cash = 1e9; s.rankIdx = 4; s.nextCard = 1e9; G.act(s, 'enter', sec); const x = s.branches[0]; x.cashiers = 0; x.stock = 1000; G.simDay(s); return x.stock; };
      const noise = [1, 2, 3, 4].map(d => G.hashNoise(9, d, 1));
      const old = G.migrate(JSON.parse(JSON.stringify(Object.assign(G.createState(8), { v: 7 }))));
      return { P, r0, r1, kafe: sp('kafe'), butik: sp('butik'), noise, oldBorn: old.branches.length ? old.branches[0].born : 'none', vol: G.SECTORS.map(s => s.vol) };
    });
    assert.ok(r.P.bufe < r.P.market && r.P.market < r.P.tekno && r.P.tekno <= r.P.enerji + 30, 'geri dönüş sırası: ' + JSON.stringify(r.P));
    assert.ok(r.P.bufe <= 40, 'büfe hızlı nakit: ' + r.P.bufe); assert.ok(r.P.enerji >= 70, 'enerji uzun vadeli: ' + r.P.enerji);
    assert.ok(Math.abs(r.r0 - 0.5) < 1e-9 && r.r1 === 1, 'teknoloji açılış rampası');
    assert.ok(r.kafe < 1000 && r.butik === 1000, 'taze ürün bozulur: ' + r.kafe + ' / ' + r.butik);
    assert.ok(r.noise.every(n => n >= -1 && n <= 1) && new Set(r.noise).size === 4);
    assert.ok(Math.max(...r.vol) / Math.min(...r.vol) >= 5, 'risk seviyeleri farklı');
  });

  await test('v8 gayrimenkul: bölgesel kira, bakım+vergi, kiracı kaybı, durgunlukta değer kaybı, piyasaya bağlı satış', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(91); st.cash = 1e9; st.rankIdx = 4; st.mods = [];
      G.act(st, 'buyProp', 'dukkan'); const a = st.props[0];
      st.regions.expand = 'istanbul'; G.act(st, 'buyProp', 'dukkan'); const b = st.props[1];
      const reg = [G.propNet(st, a), G.propNet(st, b) / b.v * a.v];
      a.vacant = 5; const vacNet = G.propNet(st, a), vacSell = G.propSellMul(st, a); a.vacant = 0; const okSell = G.propSellMul(st, a);
      // 2000 günde kiracı kaybı yaşanır
      let lost = 0; const s2 = G.createState(92); s2.cash = 1e9; G.act(s2, 'buyProp', 'dukkan'); s2.mods = [];
      for (let d = 0; d < 2000; d++) { s2.day++; const was = s2.props[0].vacant; G.propTick(s2); if (!was && s2.props[0].vacant) lost++; }
      // durgunlukta değer düşer
      const s3 = G.createState(93); s3.cash = 1e9; G.act(s3, 'buyProp', 'dukkan'); const v0 = s3.props[0].v;
      s3.mods = [{ name: 'Durgunluk', secs: null, demand: 0.8, days: 30 }]; for (let d = 0; d < 30; d++) { s3.day++; G.propTick(s3); }
      const recSell = G.propSellMul(s3, s3.props[0]);
      const m = G.migrate(JSON.parse(JSON.stringify(Object.assign({}, st, { v: 7, props: [{ id: 1, type: 'dukkan', v: 1e6, paid: 1e6, day: 0 }] }))));
      return { reg, vacNet, vacSell, okSell, lost, v0, v1: s3.props[0].v, recSell, mig: [m.props[0].reg, m.props[0].vacant] };
    });
    assert.ok(r.reg[1] > r.reg[0], 'İstanbul kirası Mahalle\'den yüksek');
    assert.ok(r.vacNet < 0, 'boş mülk gider yazar'); assert.ok(r.vacSell < r.okSell, 'boş mülk ucuza satılır');
    assert.ok(r.lost >= 3, 'kiracı kaybı yaşanır: ' + r.lost);
    assert.ok(r.v1 < r.v0, 'durgunlukta değer düşer'); assert.ok(r.recSell < r.okSell);
    assert.deepEqual(r.mig, ['mahalle', 0]);
  });

  await test('v9 zaman ve stok: 1x gün 4 sn, stok uyarısı bir kez, toplu sipariş gün seçimli ve nakit kadar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(101); st.cash = 1e8; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'kafe');
      for (const b of st.branches) { b.autoStock = false; b.avgSales = 100; b.stock = 1000; }
      const b0 = st.branches[0]; b0.stock = 100; b0.cashiers = 0; // satış yok, stok 1 gün
      const r1 = G.simDay(st), r2 = G.simDay(st);
      const plan = G.stockAllPlan(st, 'kafe', 7);
      const ok = G.act(st, 'stockAll', 'kafe', 7);
      const days = st.branches.map(b => b.stock / Math.max(b.avgSales, G.SEC.kafe.D * 0.5));
      // nakit yetmezse oranlı alır, kasa eksiye düşmez
      const p2 = G.createState(102); p2.cash = 1e8; G.act(p2, 'enter', 'market'); G.act(p2, 'open', 'market'); for (const b of p2.branches) { b.autoStock = false; b.stock = 0; }
      const need = G.stockAllPlan(p2, 'market', 14).cost; p2.cash = need / 2; G.act(p2, 'stockAll', 'market', 14);
      const single = G.act(p2, 'stock', p2.branches[0].id, 3);
      return { day: G.DAY_SEC, low1: r1.lowStock, low2: r2.lowStock, n: plan.items.length, ok, days, cashLeft: p2.cash, single, stockDays: G.STOCK_DAYS };
    });
    assert.equal(r.day, 4);
    assert.equal(r.low1.length, 1, 'stok azalınca uyarı'); assert.equal(r.low2.length, 0, 'aynı şube için tekrar uyarmaz');
    assert.ok(r.n >= 1); assert.equal(r.ok, true); assert.ok(r.days.every(d => d >= 6.9), 'hepsi 7 güne tamamlandı: ' + r.days);
    assert.ok(r.cashLeft >= -1, 'toplu sipariş kasayı eksiye düşürmez');
    assert.deepEqual(r.stockDays, [3, 5, 7, 14]);
    // arayüz: toplu stok çubuğu ve stok azalınca duraklatma ayarı
    await page.evaluate(() => { G.newGame(103); G.setSpeed(0); const st = G.st; st.cash = 5e6; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); G.act(st, 'open', 'kafe'); for (const b of st.branches) { b.autoStock = false; b.stock = 1; } st.settings.lowStockPause = true; G.days(0); });
    await page.click('[data-open="kafe"]', { position: { x: 30, y: 20 } });
    await page.click('[data-a="stockDays"][data-k="14"]');
    assert.match(await page.textContent('[data-a="stockAll"]'), /14 güne/);
    await page.click('[data-a="stockAll"]');
    assert.ok(await page.evaluate(() => G.st.branches.every(b => b.stock > 10)), 'toplu sipariş arayüzden çalışır');
    await page.evaluate(() => { for (const b of G.st.branches) { b.stock = 0.5; b.lowWarn = false; b.avgSales = 50; } G.setSpeed(10); });
    await page.waitForFunction(() => G.st && document.querySelector('#speed button.on') && document.querySelector('#speed button.on').dataset.speed === '0', null, { timeout: 5000 });
  });

  await test('v10 yönetim: 4 seviye, Yardımcı öneri, müdür kademesi; otomasyon dikkatli elle oyuna yakın kalır', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(111); st.cash = 1e9; st.rankIdx = 4; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); G.act(st, 'open', 'kafe');
      const sw = (m) => { G.act(st, 'setMode', 'kafe', m); return st.branches.map(b => [b.autoStock, b.autoPrice, b.autoStaff].map(Number).join('')); };
      const modes = { manual: sw('manual'), semi: sw('semi'), full: sw('full') };
      G.act(st, 'open', 'kafe'); const follows = [st.branches[2].autoStock, st.branches[2].autoStaff];
      const det = G.secMode(st, 'kafe');
      const b = st.branches[0]; const w1 = G.wagesOf(st, b);
      const c0 = st.cash; G.act(st, 'setMgrTier', 'kafe', 2); const fee = c0 - st.cash; const w2 = G.wagesOf(st, b);
      const c1 = st.cash; G.act(st, 'setMgrTier', 'kafe', 0); const downFee = c1 - st.cash;
      G.act(st, 'setMode', 'kafe', 'assist'); b.price *= 2; b.cashiers = 1; G.act(st, 'applyTip', b.id); const tp = G.tipPlan(st, b);
      // adalet: tam otomatik, her 3 günde öneri uygulayan elle oyuncuya yakın (%75-105), hiç ilgilenmeyen elle oyuncudan çok iyi
      const run = (mode) => { const s = G.createState(5); s.cash = 1e10; s.rankIdx = 4; s.nextCard = 1e9; G.act(s, 'enter', 'kafe'); G.act(s, 'open', 'kafe'); G.act(s, 'setMode', 'kafe', mode === 'naive' ? 'manual' : mode);
        let t = 0; for (let d = 0; d < 150; d++) { if (mode === 'assist' && d % 3 === 0) for (const x of s.branches) G.act(s, 'applyTip', x.id); if (mode !== 'full') for (const x of s.branches) if (x.stock < x.avgSales * 1.5) G.act(s, 'stock', x.id, 5); G.simDay(s); if (d >= 30) for (const x of s.branches) t += x.last.profit; } return t; };
      const fair = { full: run('full'), assist: run('assist'), naive: run('naive') };
      const old = G.migrate(JSON.parse(JSON.stringify(Object.assign(G.createState(9), { v: 8 }))));
      return { modes, follows, det, w1, w2, fee, downFee, bp: b.price, bn: b.cashiers, tp, fair, oldMgr: old.sectors.kafe.mgr, tiers: G.MGR_TIERS.length, nModes: G.MODES.length };
    });
    assert.ok(r.modes.manual.every(x => x === '000') && r.modes.semi.every(x => x === '110') && r.modes.full.every(x => x === '111'));
    assert.deepEqual(r.follows, [true, true], 'yeni şube sektör seviyesine uyar'); assert.equal(r.det, 'full');
    assert.ok(r.w2 > r.w1, 'Uzman maaşı yüksek'); assert.ok(r.fee > 0, 'üst kademe işe alım bedelli'); assert.equal(r.downFee, 0);
    assert.equal(r.bp, r.tp.p); assert.equal(r.bn, r.tp.n);
    const ratio = r.fair.full / r.fair.assist;
    assert.ok(ratio > 0.75 && ratio < 1.05, 'otomasyon / dikkatli elle: ' + ratio);
    assert.ok(r.fair.full > r.fair.naive * 1.5, 'otomasyon ilgisiz elle oyundan çok iyi');
    assert.equal(r.oldMgr, 1); assert.equal(r.tiers, 3); assert.equal(r.nModes, 4);
    // arayüz: seviye ve kademe düğmeleri
    await page.evaluate(() => { G.newGame(112); G.setSpeed(0); const st = G.st; st.cash = 5e6; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); G.days(0); });
    await page.click('[data-open="kafe"]', { position: { x: 30, y: 20 } });
    await page.click('[data-a="setMode"][data-k="assist"]');
    assert.equal(await page.evaluate(() => G.st.sectors.kafe.mode), 'assist');
    assert.ok(await page.isVisible('[data-a="applyTip"]'), 'Yardımcı modda öneri görünür');
    await page.click('[data-a="setMode"][data-k="full"]');
    assert.ok(await page.evaluate(() => G.st.branches.every(b => b.autoStock && b.autoPrice && b.autoStaff)));
  });

  await test('v11 çevrimdışı: normal simülasyonla birebir aynı; kredi, vergi, kart ve olaylar işler; geç oyunda hızlı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(121); st.cash = 5e7; st.rankIdx = 3; st.nextCard = 1; st.autoPolicies.crisis = 'manual';
      G.act(st, 'enter', 'kafe'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'kafe'); G.act(st, 'setMode', 'kafe', 'full'); G.act(st, 'loan', 1e6, 1);
      for (let i = 0; i < 10; i++) G.simDay(st);
      const a = G.migrate(JSON.parse(JSON.stringify(st))), b = G.migrate(JSON.parse(JSON.stringify(st)));
      const sum = G.simulateOffline(a, 8 * 3600e3);
      b.offlineSim = true; b.autoPolicies.crisis = 'safe'; for (let i = 0; i < 80; i++) { G.simDay(b); if (b.pending) G.act(b, 'decide', 0); }
      const big = G.createState(122); big.cash = 5e9; big.rankIdx = 4; big.nextCard = 1e9;
      for (const s of G.SECTORS) { G.act(big, 'enter', s.id); for (let i = 0; i < 4; i++) G.act(big, 'open', s.id); G.act(big, 'setMode', s.id, 'full'); }
      const t0 = performance.now(); G.simulateOffline(big, 8 * 3600e3); const ms = performance.now() - t0;
      return { ran: sum.ran, loans: sum.loans, tax: sum.tax, policy: a.autoPolicies.crisis, pending: a.pending, off: a.offlineSim, dayA: a.day, dayB: b.day, cashA: a.cash, cashB: b.cash, ms, days: [G.offlineDays(3 * 60e3), G.offlineDays(3600e3), G.offlineDays(20 * 3600e3)] };
    });
    assert.equal(r.ran, 80); assert.ok(r.loans > 0, 'kredi taksiti işler'); assert.ok(r.tax > 0, 'vergi işler');
    assert.equal(r.policy, 'manual', 'politika geri yüklenir'); assert.equal(r.pending, null, 'kart güvenli seçenekle çözülür'); assert.equal(r.off, false);
    assert.equal(r.dayA, r.dayB);
    assert.ok(Math.abs(r.cashA - r.cashB) / Math.max(1, Math.abs(r.cashB)) < 0.02, 'çevrimdışı ≈ normal simülasyon: ' + r.cashA + ' / ' + r.cashB);
    assert.ok(r.ms < 3000, '8 saatlik geç oyun çevrimdışı hesabı ' + Math.round(r.ms) + ' ms');
    assert.deepEqual(r.days, [0, 10, 80]);
  });

  await test('v12 ihale: rakip teklifleri, yeterlilik (kapasite, kadro, stok, finans), hızlı teslim, kapasite bağlama ve gecikme cezası', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(131); st.cash = 1e8; st.rankIdx = 3; st.nextCard = 1e9; st.unlockedTabs.finance = true;
      G.act(st, 'enter', 'lojistik'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'lojistik');
      const t = { id: 1, name: 'Test', gov: false, sec: 'lojistik', need: 2, budget: 5e7, days: 30, deposit: 1.5e6, until: st.day + 8, bid: null, rivals: 3 };
      const beat = [G.tenderBeat(t, 0.05), G.tenderBeat(t, 0.2), G.tenderBeat(Object.assign({}, t, { rivals: 1 }), 0.2)];
      for (const b of st.branches) { b.cashiers = 1; b.autoStock = false; b.stock = 0; }
      const qLow = G.tenderQual(st, t, false);
      for (const b of st.branches) { b.cashiers = 2 + 2 * b.lvl; b.autoStock = true; }
      const qHigh = G.tenderQual(st, t, false), qFast = G.tenderQual(st, t, true);
      // sözleşmeyi doğrudan ekleyerek kapasite etkisini ölç
      const c = { id: 99, name: 'Yük', sec: 'lojistik', need: 2, daily: 1e6, left: 30, deposit: 0, cost: 5e5, net: 0, load: 0.5, have0: st.branches.length, late: 0 };
      const capBefore = G.secLoad(st, 'lojistik'); st.contracts.push(c); const capAfter = G.secLoad(st, 'lojistik');
      G.simDay(st); const okNet = c.net;
      st.contracts.push(Object.assign({}, c, { id: 100, load: 0.6 })); G.simDay(st); const late = st.contracts[0].late;
      const m = G.migrate(JSON.parse(JSON.stringify(Object.assign({}, st, { v: 9, activeTenders: [{ id: 5, name: 'Eski', gov: false, sec: 'lojistik', need: 1, budget: 1e6, days: 20, deposit: 3e4, until: st.day + 5, bid: null }] }))));
      return { beat, qLow, qHigh, qFast, capBefore, capAfter, okNet, late, rivals: m.activeTenders[0].rivals };
    });
    assert.ok(r.beat[0] > r.beat[1] && r.beat[2] > r.beat[1], 'düşük marj ve az rakip kazanma şansını artırır: ' + r.beat);
    assert.ok(r.qHigh > r.qLow * 1.2, 'kadro ve stok yeterliliği: ' + r.qLow + ' → ' + r.qHigh); assert.ok(r.qFast > r.qHigh || r.qFast === 1, 'hızlı teslim avantajı');
    assert.equal(r.capBefore, 0); assert.ok(Math.abs(r.capAfter - 0.5) < 1e-9, 'sözleşme kapasite bağlar');
    assert.ok(r.okNet > 0); assert.ok(r.late >= 1, 'kapasite aşılınca gecikme');
    assert.equal(r.rivals, 2);
  });

  await test('v13 Başlangıç Rehberi: adımlar sırayla, ödüllü, gizlenebilir; eski kayıtta kapalı; erken ekran sade', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.st.nextCard = 1e9; G.days(0); });
    assert.equal(await page.evaluate(() => G.tutStep(G.st).id), 'open');
    await page.click('.goal [data-a="enter"][data-sec="bufe"]');
    await page.click('[data-a="back"]');
    assert.match(await page.textContent('.card.goal'), /Gelir ve giderini incele/);
    const c0 = await page.evaluate(() => G.st.cash);
    await page.click('.card.goal [data-open="bufe"]');
    const r1 = await page.evaluate((c0) => ({ step: G.tutStep(G.st).id, gain: G.st.cash - c0 }), c0);
    assert.equal(r1.step, 'stock'); assert.equal(r1.gain, 5e3, 'adım ödülü');
    // erken sektör sayfası sade: bölge seçimi, direktör anahtarı ve uzmanlaşma yok
    assert.equal(await page.locator('select.regSel').count(), 0); assert.equal(await page.locator('[data-a="director"]').count(), 0);
    assert.equal(await page.locator('[data-a="setSpec"]').count(), 0);
    const r2 = await page.evaluate(() => { const st = G.st, b = st.branches[0];
      b.stock = 0; G.act(st, 'stock', b.id, 5); const a = G.tutStep(st).id; G.act(st, 'price', b.id, 1); const p = G.tutStep(st).id;
      G.act(st, 'staff', b.id, 1); const s = G.tutStep(st).id; st.cash = 1e6; G.act(st, 'open', 'bufe'); const g = G.tutStep(st).id;
      return { a, p, s, g }; });
    assert.deepEqual([r2.a, r2.p, r2.s, r2.g], ['price', 'staff', 'grow', 'auto']);
    await page.evaluate(() => G.days(0)); await page.click('[data-tab="sectors"]'); if (await page.evaluate(() => G.view)) await page.click('[data-a="back"]');
    await page.click('.card.goal [data-a="tutOff"]');
    const r3 = await page.evaluate(() => { const st = G.st; const off = st.tut.off, step = G.tutStep(st);
      const c = st.cash; G.act(st, 'setMode', 'bufe', 'full'); const noReward = st.cash === c;
      const vet = G.migrate(JSON.parse(JSON.stringify(Object.assign(G.createState(3), { v: 10, day: 200, tut: undefined }))));
      const nw = G.migrate(JSON.parse(JSON.stringify(Object.assign(G.createState(3), { v: 10, day: 2, tut: undefined }))));
      return { off, step, noReward, vet: [vet.tut.off, vet.tut.done], nw: [nw.tut.off, nw.tut.done], n: G.TUT.length }; });
    assert.equal(r3.off, true); assert.equal(r3.step, null, 'gizlenen rehber kart göstermez'); assert.ok(r3.noReward, 'gizliyken ödül yok');
    assert.deepEqual(r3.vet, [true, true], 'ilerlemiş eski kayıtta rehber kapalı'); assert.deepEqual(r3.nw, [false, false]); assert.ok(r3.n >= 10);
  });

  await test('v14 geç oyun: rakip holdingler, büyük kriz döngüsü, çöküşte devralma, başarımlar, milyar sonrası rütbeler', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const o = {};
      // rakip holdingler RNG tüketmeden büyür; 600 günde en büyüğü yaklaşık milyar düzeyinde, tavanı aşmaz
      const a = G.createState(5); o.n = a.holdings.length; const r0 = a.r;
      for (let i = 0; i < 600; i++) { a.day++; G.holdTick(a); }
      o.rngSame = a.r === r0; o.top = Math.max(...a.holdings.map(h => h.nw)); o.capOk = a.holdings.every(h => h.nw < h.cap);
      // kriz: kulis → panik (talep, borsa, kredi, faiz, mülk) → durgunluk → toparlanma → bitiş
      const st = G.createState(9); st.cash = 50e6; st.rankIdx = 2; st.nextCard = 1e9; st.nextEvent = 1e9;
      G.act(st, 'enter', 'bufe');
      const credit0 = G.creditRoom(st), rate0 = G.loanRate(st, 1), prop0 = G.propPrice(st, G.PROPS[0].id), mk0 = st.mkt.p[G.STOCKS[0].id];
      st.crisis.next = st.day + 1; G.simDay(st); o.warn = st.crisis.ph;
      o.ausEarly = G.act(st, 'austerity');
      for (let i = 0; i < 10 && st.crisis.ph === 'warn'; i++) G.simDay(st);
      o.panic = st.crisis.ph; o.mod = st.mods.some(m => m.crisis === 'panic' && m.demand < 1);
      o.credit = G.creditRoom(st) < credit0 * 0.7; o.rate = G.loanRate(st, 1) > rate0 * 1.2; o.prop = G.propPrice(st, G.PROPS[0].id) < prop0;
      o.mk = st.mkt.p[G.STOCKS[0].id] < mk0 * 0.9;
      const w0 = G.wagesOf(st, st.branches[0]);
      o.aus = G.act(st, 'austerity'); o.aus2 = G.act(st, 'austerity'); o.wage = G.wagesOf(st, st.branches[0]) < w0;
      // krizde zayıf rakip konkordato ilan eder: devralınca rakip küçülür, başarım sayacı artar
      const h = st.holdings[0]; h.nw = 1e6; const hn = h.nw; G.holdCollapse(st, h);
      const d = st.turnaroundDeals.find(x => x.hold === h.id); o.deal = !!d; o.fall = h.nw < hn;
      st.cash = 1e9; o.buy = G.act(st, 'buyTurn', d.id); o.absorbs = st.stats.absorbs;
      const phases = [st.crisis.ph];
      for (let i = 0; i < 80 && st.crisis.ph; i++) { G.simDay(st); if (phases[phases.length - 1] !== st.crisis.ph) phases.push(st.crisis.ph); }
      o.phases = phases; o.next = st.crisis.next > st.day + 250; o.survived = st.crisis.survived;
      // başarımlar: ödüllü, bir kez; vizyona eklenir
      const rep0 = st.rep; G.achTick(st, G.netWorth(st)); o.ach = Object.keys(st.ach); o.rep = st.rep > rep0;
      const n1 = Object.keys(st.ach).length; G.achTick(st, G.netWorth(st)); o.once = Object.keys(st.ach).length === n1;
      st.won = true; st.peak = 1e9; const v1 = G.visionFor(st); st.ach = {}; o.vis = v1 > G.visionFor(st);
      o.ranks = G.RANKS.length; o.board = G.holdBoard(st).length;
      // eski kayıt göçü
      const old = JSON.parse(JSON.stringify(G.createState(3))); delete old.holdings; delete old.crisis; delete old.ach; old.v = 11;
      const m = G.migrate(old); o.mig = [m.v, m.holdings.length, m.crisis.ph, typeof m.ach];
      return o;
    });
    assert.equal(r.n, 3); assert.ok(r.rngSame, 'rakip büyümesi RNG tüketmemeli'); assert.ok(r.capOk);
    assert.ok(r.top > 3e8 && r.top < 5e9, 'en büyük rakip 600. günde ' + r.top);
    assert.equal(r.warn, 'warn'); assert.equal(typeof r.ausEarly, 'string', 'kulis sırasında tasarruf planı yok');
    assert.equal(r.panic, 'panic'); assert.ok(r.mod && r.credit && r.rate && r.prop && r.mk, JSON.stringify(r));
    assert.equal(r.aus, true); assert.equal(typeof r.aus2, 'string'); assert.ok(r.wage, 'tasarruf planı maaşı düşürür');
    assert.ok(r.deal && r.fall); assert.equal(r.buy, true); assert.equal(r.absorbs, 1);
    assert.deepEqual(r.phases, ['panic', 'rec', 'recov', null]); assert.ok(r.next); assert.equal(r.survived, 1);
    assert.ok(r.ach.includes('first') && r.ach.includes('crisis') && r.ach.includes('absorb'), r.ach.join(',')); assert.ok(r.rep && r.once && r.vis);
    assert.equal(r.ranks, 7); assert.equal(r.board, 4);
    assert.deepEqual(r.mig, [20, 3, null, 'object']);
  });

  await test('v15 servet ayrımı: kişisel mülk ve konut kredisi şirket kredisini değiştirmez; servet tablosu tutarlı; haciz yalnızca kişiseli etkiler', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const o = {};
      const st = G.createState(4); st.cash = 20e6; st.rankIdx = 2; st.nextCard = 1e9; st.nextEvent = 1e9; G.act(st, 'enter', 'bufe');
      const cr0 = G.creditRoom(st), cv0 = G.companyValue(st), sup0 = G.supplierLine(st);
      const cc = st.cash; o.noCash = G.act(st, 'buyHome', 'villa', false); // kişisel servet yok: şirket kasası kullanılamaz
      o.cash0 = st.cash === cc;
      st.personalWealth = 50e6;
      o.buy = G.act(st, 'buyHome', 'villa', false); o.mort = G.act(st, 'buyHome', 'rezidans', true);
      o.twice = G.act(st, 'buyHome', 'villa', false);
      o.credit = G.creditRoom(st) === cr0 && G.companyValue(st) === cv0 && G.supplierLine(st) === sup0;
      const w = G.wealthSheet(st);
      o.sheet = Math.abs(w.total - (w.holdingNet + w.personal)) < 1 && Math.abs(w.personal - (w.pCash + w.pHomes - w.pDebt + w.luxCounted)) < 1 && w.pDebt > 0 && w.pHomes > 0;
      o.nw = Math.abs(G.netWorth(st) - w.total) < 1;
      // kira ve taksit kişisel servetten; şirket kasası etkilenmez
      const pw0 = st.personalWealth, debt0 = G.personalDebt(st), c0 = st.cash; G.homeTick(st);
      o.paid = G.personalDebt(st) < debt0; o.cashSame = st.cash === c0;
      // ödenemeyen taksit 30 günde haciz: ev gider, şirket değişmez
      st.personalWealth = 0; const before = st.homes.length; st.homes.find(h => h.id === 'rezidans').debt.daily = 1e9; // kira taksiti karşılayamaz
      for (let i = 0; i < 30; i++) G.homeTick(st);
      o.fore = st.homes.length === before - 1 && !st.homes.some(h => h.id === 'rezidans'); o.cashSame2 = st.cash === c0;
      // satış kişisel servete
      const p1 = st.personalWealth; o.sell = G.act(st, 'sellHome', 'villa'); o.sellUp = st.personalWealth > p1 && st.homes.length === 0;
      // eski kayıt
      const old = JSON.parse(JSON.stringify(G.createState(3))); delete old.homes; old.v = 12;
      const m = G.migrate(old); o.mig = [m.v, Array.isArray(m.homes), m.homes.length];
      return o;
    });
    assert.equal(typeof r.noCash, 'string'); assert.ok(r.cash0);
    assert.equal(r.buy, true); assert.equal(r.mort, true); assert.equal(typeof r.twice, 'string');
    assert.ok(r.credit, 'kişisel mülk ve borç şirket kredisini, şirket değerini ve tedarikçi vadesini değiştirmemeli');
    assert.ok(r.sheet && r.nw, 'servet tablosu toplamları tutarlı');
    assert.ok(r.paid && r.cashSame); assert.ok(r.fore && r.cashSame2, 'haciz yalnızca kişisel mülkü etkiler');
    assert.equal(r.sell, true); assert.ok(r.sellUp);
    assert.deepEqual(r.mig, [20, true, 0]);
  });

  await test('karma otomasyonlu 3+ şubeli sektör detayı hatasız açılır', async () => {
    await fresh();
    const errs = []; const on = (e) => errs.push(e.message); page.on('pageerror', on);
    await page.evaluate(() => { G.newGame(17); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 5e6;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 2; i++) G.act(st, 'open', 'bufe');
      st.branches[0].autoStock = true; delete st.sectors.bufe.mode; G.days(1); }); // bir şube otomatik, diğerleri elle: secMode 'custom'
    await page.click('[data-tab="sectors"]');
    await page.click('[data-open="bufe"]', { position: { x: 30, y: 20 } });
    page.off('pageerror', on);
    assert.deepEqual(errs, [], 'sayfa hatası olmamalı');
    assert.ok(await page.isVisible('[data-a="seccfg"]'), 'katlı yönetim başlığı görünmeli');
    assert.match(await page.textContent('[data-a="seccfg"]'), /Karma/);
  });

  await test('v16 arayüz: Holding 5 konuya ayrıldı, sektör listesi sade, sektör ayarları 3+ şubede katlanır', async () => {
    await fresh();
    await page.evaluate(() => { G.newGame(16); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 30e6; st.rankIdx = 2; st.unlockedTabs.holding = st.unlockedTabs.finance = true;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'bufe'); G.act(st, 'enter', 'kafe'); G.days(1); });
    await page.click('[data-tab="holding"]');
    assert.equal(await page.locator('[data-a="holdtab"]').count(), 5);
    const want = { board: 'Yönetim Kurulu', career: 'Rakip Holdingler', growth: 'Sinerji Ağacı', personal: 'Servet Tablosu', markets: 'Pazar' };
    const heights = {};
    for (const k in want) {
      await page.click(`[data-a="holdtab"][data-t="${k}"]`);
      assert.ok((await page.textContent('#panel')).includes(want[k]), k + ' konusunda ' + want[k] + ' yok');
      heights[k] = await page.evaluate(() => document.documentElement.scrollHeight);
    }
    // sektör listesi: sinerji rozetleri tek yerde, toplu işlerden yalnızca yapılabilir olan görünür
    await page.click('[data-tab="sectors"]');
    const r = await page.evaluate(() => ({ chips: document.querySelectorAll('.secCard .chip').length, synInCards: [...document.querySelectorAll('.secCard .chip')].some(c => /Sokak Lezzetleri|Konglomera/.test(c.textContent)),
      disabledBulk: document.querySelectorAll('.secCard .bulk button:disabled').length }));
    assert.equal(r.synInCards, false, 'sektör kartında sinerji rozeti tekrar etmemeli');
    // sektör ayarları: 4 şubeli Büfe'de katlı, tıklanınca açılır; 1 şubeli Kafe'de açık
    await page.click('[data-open="bufe"]', { position: { x: 30, y: 20 } });
    assert.equal(await page.locator('[data-a="setMode"]:visible').count(), 0, 'katlıyken yönetim düğmeleri görünmez');
    await page.click('[data-a="seccfg"]');
    assert.ok(await page.locator('[data-a="setMode"]:visible').count() >= 4);
    await page.click('[data-a="back"]');
    await page.click('[data-open="kafe"]', { position: { x: 30, y: 20 } });
    assert.equal(await page.locator('[data-a="seccfg"]').count(), 0); assert.ok(await page.locator('[data-a="setMode"]:visible').count() >= 4);
  });

  await test('v17 hata düzeltmeleri: çevrimdışı kazanç bir kez, tek seferlik kalemler ve kredi faizi kârda, rehber düğmesi', async () => {
    // K1: brifing açıkken sayfa yenilenirse çevrimdışı günler ikinci kez sayılmaz
    await fresh();
    await page.evaluate(() => { G.newGame(21); const st = G.st; st.tut.off = st.tut.done = true; G.act(st, 'enter', 'bufe'); G.act(st, 'toggle', st.branches[0].id, 'autoPrice'); G.days(30); G.setSpeed(0); G.save(); });
    await page.goto(FILE + '?mute&nocards');
    await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('holding-save-v1')); raw.lastSeen = Date.now() - 3 * 3600e3; localStorage.setItem('holding-save-v1', JSON.stringify(raw)); });
    await page.reload(); await page.click('#btnContinue');
    assert.ok(await page.isVisible('#offlineModal'));
    const d1 = await page.evaluate(() => G.st.day);
    assert.equal(d1, 60, '3 saat = 30 gün');
    await page.reload(); await page.click('#btnContinue');
    assert.equal(await page.evaluate(() => G.st.day), d1, 'yenileme sonrası çevrimdışı süre tekrar işlenmemeli');
    // O2: olay günlüğü doluyken de brifing yeni olayları bulur
    const ev = await page.evaluate(() => { const st = G.createState(5); st.settings.autoDecide = true; G.act(st, 'enter', 'bufe'); G.act(st, 'toggle', st.branches[0].id, 'autoPrice');
      for (let i = 0; i < 70; i++) st.log.push({ day: 0, text: 'eski', kind: 'good' }); st.log.length = 60;
      st.nextEvent = st.day + 2; const s = G.simulateOffline(st, 3 * 3600e3); return { n: s.events.length, old: s.events.includes('eski') }; });
    assert.ok(ev.n > 0, 'dolu günlükte yeni olay görünmeli'); assert.equal(ev.old, false);
    // Y1: kart ödemesi o günün kârına yazılır
    const y1 = await page.evaluate(() => { const st = G.createState(9); G.act(st, 'enter', 'bufe'); G.simDay(st); G.spawnCard(st, 'antitrust', ['bufe']);
      const card = G.CARDS.find(c => c.id === st.pending.id); const i = card.opts.findIndex(o => o.fx && o.fx.cash < 0);
      const c0 = st.cash; G.act(st, 'decide', i); const paid = c0 - st.cash; const r = G.simDay(st); return { paid, x: r.xtra, h: st.hist[st.hist.length - 1].x }; });
    assert.ok(y1.paid > 0, 'kart nakit ödemesi'); assert.ok(Math.abs(y1.x + y1.paid) < 1, 'kart ödemesi gün kârına gider olarak yazılmalı: ' + JSON.stringify(y1)); assert.equal(y1.h, y1.x);
    // Y2: kredi faizi peşin borç değil, ödendikçe gider; erken kapatma anapara + %1
    const y2 = await page.evaluate(() => { const st = G.createState(11); st.cash = 50e6; st.rankIdx = 3; G.act(st, 'enter', 'bufe');
      const cv0 = G.companyValue(st); G.act(st, 'loan', 10e6, 1); const cv1 = G.companyValue(st); const l = st.loans[0];
      let int = 0; for (let i = 0; i < 10; i++) int += G.simDay(st).loanInt;
      const prin = l.p, c0 = st.cash; const ok = G.act(st, 'repay', l.id); return { dcv: cv1 - cv0, int, daily: l.daily, prin, pay: c0 - st.cash, ok, left: st.loans.length }; });
    assert.ok(Math.abs(y2.dcv) < 1, 'kredi çekmek şirket değerini düşürmemeli: ' + y2.dcv);
    assert.ok(y2.int > 0 && y2.int < y2.daily * 10, 'taksitin yalnız faiz kısmı gider');
    assert.equal(y2.ok, true); assert.equal(y2.left, 0); assert.ok(Math.abs(y2.pay - Math.round(y2.prin * 1.01)) <= 1, 'erken kapatma = anapara + %1');
    // eski kayıt: v13 kredisi anapara ve oranla taşınır, şirket değeri peşin faizi artık saymaz
    const mg = await page.evaluate(() => { const st = G.createState(12); const o = JSON.parse(JSON.stringify(st)); o.v = 13; delete o.xtra;
      o.loans = [{ id: 1, amount: 1e6, left: 1.1e6, daily: 1.1e6 / 100, days: 100, missed: 0, day: 0 }]; const m = G.migrate(o);
      return { v: m.v, r: m.loans[0].r, p: m.loans[0].p, x: m.xtra && m.xtra.sum }; });
    assert.equal(mg.v, 20); assert.ok(Math.abs(mg.r - 0.1) < 1e-9); assert.ok(Math.abs(mg.p - 1e6) < 1); assert.equal(mg.x, 0);
    // O1: rehber düğmesi hata vermez
    await fresh();
    await page.evaluate(() => { G.newGame(3); G.setSpeed(0); });
    await page.click('[data-tab="settings"]'); await page.click('[data-a="tutToggle"]');
    assert.equal(await page.locator('.toast', { hasText: 'Bilinmeyen' }).count(), 0, 'rehber düğmesi bilinmeyen eylem uyarısı vermemeli');
  });

  await test('v18 holding terminali: göstergeler, 6 grafik, uzun dönem geçmiş, ipucu, pahalı işlemde onay', async () => {
    await fresh();
    await page.evaluate(() => { G.newGame(18); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 30e6; st.rankIdx = 3; st.unlockedTabs.holding = st.unlockedTabs.finance = true;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'bufe'); G.act(st, 'enter', 'kafe'); G.act(st, 'setAll', 'autoStock', true); G.act(st, 'setAll', 'autoPrice', true); G.days(30); });
    const h = await page.evaluate(() => { const x = G.st.hist[G.st.hist.length - 1]; return { keys: ['r', 'inc', 'e', 'c', 'd'].every(k => typeof x[k] === 'number'), bal: Math.abs(x.inc - x.e - x.profit), w: G.st.hist2.length }; });
    assert.ok(h.keys, 'günlük geçmiş ciro, gelir, gider, kasa ve borç tutmalı'); assert.ok(h.bal < 1, 'gelir − gider = kâr'); assert.ok(h.w >= 4, 'haftalık uzun dönem geçmiş');
    await page.click('[data-tab="report"]');
    const t = await page.textContent('#panel');
    for (const k of ['HOLDİNG TERMİNALİ', 'Toplam şirket değeri', 'Kişisel servet', 'Şirket kasası', 'Günlük net kâr', 'Günlük ciro', 'Toplam borç', 'İtibar', 'Hisse değeri', 'Büyüme oranı', 'Son gelişmeler']) assert.ok(t.includes(k), k + ' göstergesi yok');
    assert.equal(await page.locator('.chCard svg.ch').count(), 6, '6 grafik (nakit akışı tahmini dahil)');
    const bar = page.locator('.chCard svg.ch rect[data-tip]').first(); await bar.scrollIntoViewIfNeeded(); await bar.hover();
    assert.ok(await page.isVisible('#chartTip'), 'grafik ipucu görünmeli'); assert.match(await page.textContent('#chartTip'), /Gün \d+/);
    // eski kayıt: hist2 son 120 günden kurulur
    const m = await page.evaluate(() => { const o = JSON.parse(JSON.stringify(G.st)); o.v = 14; delete o.hist2; const r = G.migrate(o); return { v: r.v, n: r.hist2.length }; });
    assert.equal(m.v, 20); assert.ok(m.n >= 4);
    // kredi düğmesi ikinci dokunuşta çekilir
    await page.click('[data-tab="finance"]'); await page.click('[data-a="fintab"][data-t="bank"]');
    const n0 = await page.evaluate(() => G.st.loans.length);
    const lb = page.locator('[data-a="loan"]:not([disabled])').first();
    await lb.click(); assert.equal(await page.evaluate(() => G.st.loans.length), n0, 'ilk dokunuş onay ister');
    assert.match(await lb.textContent(), /Emin misin/); await lb.click();
    assert.equal(await page.evaluate(() => G.st.loans.length), n0 + 1, 'ikinci dokunuş krediyi çeker');
    // holding açık kayıt yüklenince ana ekran terminal
    await page.evaluate(() => G.save()); await page.goto(FILE + '?mute&nocards'); await page.click('#btnContinue');
    assert.equal(await page.getAttribute('#tabs .on', 'data-tab'), 'report');
  });

  await test('v19 ekonomi: petrol ve kur maliyete, enflasyon fiyata, PPK faize, değişken kredi, vergi borcu, teşvik, gelir vergisi', async () => {
    await fresh();
    const r = await page.evaluate(() => { const st = G.createState(19); st.cash = 50e6; st.rankIdx = 3; G.act(st, 'enter', 'market'); G.act(st, 'enter', 'galeri');
      const u0 = { m: G.unitCost(st, 'market'), g: G.unitCost(st, 'galeri') }, p0 = G.basePrice(st, 'market');
      st.econ.lo = Math.log(1.5); // petrol %50 pahalı: market (lojistik payı yüksek) galeriden fazla etkilenir
      const oil = { m: G.unitCost(st, 'market') / u0.m - 1, g: G.unitCost(st, 'galeri') / u0.g - 1, p: G.basePrice(st, 'market') / p0 - 1 };
      st.econ.lo = 0; st.econ.lfx = Math.log(1.3); // kur %30: galeri (ithal) marketten fazla etkilenir
      const fx = { m: G.unitCost(st, 'market') / u0.m - 1, g: G.unitCost(st, 'galeri') / u0.g - 1 }; st.econ.lfx = 0;
      // enflasyon yükselince PPK faizi artırır, kredi faizi ve değişken kredi taksiti büyür
      const L0 = G.loanRate(st, 1); G.act(st, 'loan', 1e6, 1, true); const lv = st.loans[0], d0 = lv.daily;
      st.econ.inf = 0.3; st.econ.nextMpk = st.day + 1; const r0 = st.econ.rate; G.simDay(st);
      const pr0 = G.loanRate(st, 1);
      // vergi borcu: kasa yetmezse borç, gecikme zammı, şirket değerinden düşer
      const t = G.createState(20); G.act(t, 'enter', 'bufe'); t.taxAcc = 5e6; t.cash = 1e5; t.day = 29; const cv0 = G.companyValue(t); G.simDay(t);
      // teşvik: aynı kârın teknoloji payı vergiyi düşürür
      const a = G.createState(21), b = G.createState(21); a.taxAcc = b.taxAcc = 10e6; a.cash = b.cash = 50e6; b.taxIncAcc = 10e6; a.day = b.day = 29; G.simDay(a); G.simDay(b);
      // gelir vergisi
      const s = G.createState(22); G.act(s, 'enter', 'bufe'); s.board.salary = 300e3; s.cash = 1e6; const pw0 = s.personalWealth; G.simDay(s);
      return { oil, fx, r0, r1: st.econ.rate, L0, pr0, d0, d1: lv.daily, v: lv.v, debt: t.taxDebt, cvDrop: cv0 - G.companyValue(t), taxA: a.taxPaid, taxB: b.taxPaid,
        net: s.personalWealth - pw0, gross: 300e3 / 30, itax: s.incomeTaxPaid, dem: G.econDemand(st) > 0 };
    });
    assert.ok(r.oil.m > r.oil.g && r.oil.m > 0.04, 'petrol: market maliyeti daha çok artar ' + JSON.stringify(r.oil));
    assert.ok(r.oil.p > 0 && r.oil.p < r.oil.m, 'maliyet artışının bir kısmı fiyata yansır');
    assert.ok(r.fx.g > r.fx.m && r.fx.g > 0.15, 'kur: ithal girdili galeri daha çok etkilenir');
    assert.ok(r.r1 > r.r0, 'enflasyon yükselince PPK faizi artırır'); assert.ok(r.pr0 > r.L0, 'kredi faizi politika faizini izler');
    assert.equal(r.v, true); assert.ok(r.d1 > r.d0, 'değişken kredinin taksiti PPK sonrası artar');
    assert.ok(r.debt > 0, 'kasa yetmeyen vergi borca yazılır'); assert.ok(r.cvDrop > 0);
    assert.ok(r.taxB < r.taxA * 0.75, 'teknoloji/enerji teşviki vergiyi düşürür');
    assert.ok(r.itax > 0 && Math.abs(r.net + r.itax - r.gross) < 1, 'maaştan gelir vergisi kesilir');
    // Panel'de ekonomi kartı
    await page.evaluate(() => { G.newGame(19); G.setSpeed(0); G.st.unlockedTabs.holding = true; G.days(20); });
    await page.click('[data-tab="report"]');
    const txt = await page.textContent('#panel');
    for (const k of ['Ekonomi', 'Politika faizi', 'Yıllık enflasyon', 'Dolar/TL', 'Brent petrol', 'Alım gücü']) assert.ok(txt.includes(k), k);
    // eski kayıt: ekonomi varsayılanla gelir
    const m = await page.evaluate(() => { const o = JSON.parse(JSON.stringify(G.st)); o.v = 15; delete o.econ; delete o.taxDebt; const x = G.migrate(o); return { v: x.v, e: typeof x.econ.inf, td: x.taxDebt }; });
    assert.deepEqual(m, { v: 20, e: 'number', td: 0 });
  });

  await test('v20: yeni sektörler, tedarik zinciri ve sektör özellikleri', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const ids = ['tekstil', 'gidauretim', 'saglik', 'turizm', 'insaat', 'medya', 'telekom'];
      const all = ids.every(id => G.SEC[id] && G.SECTOR_RANK[id] >= 1);
      // rütbe kilidi
      const lk = G.createState(30); lk.cash = 4e6; const msg = G.act(lk, 'enter', 'saglik'); const locked = !lk.sectors.saglik.entered && /rütbesinde/.test(msg);
      // tedarik: kendi gıda üretimin marketin birim maliyetini düşürür
      const st = G.createState(31); st.cash = 5e9; st.rankIdx = 4; st.nextCard = 1e9;
      G.act(st, 'enter', 'market'); G.act(st, 'open', 'market'); for (let i = 0; i < 3; i++) G.simDay(st);
      const u0 = G.unitCost(st, 'market'), base0 = G.unitCostBase(st, 'market');
      G.act(st, 'enter', 'gidauretim'); for (let i = 0; i < 3; i++) G.simDay(st);
      const disc = G.supplyDisc(st, 'market'), u1 = G.unitCost(st, 'market'), base1 = G.unitCostBase(st, 'market');
      const fl = st.supply.flows.find(f => f.sup === 'gidauretim');
      // kapasite sınırı: alıcının ihtiyacı çok büyükse kapsam %100'ün altına düşer
      for (const b of st.branches) if (b.sec === 'market') b.last.sold = 1e9;
      G.supplyTick(st); const capped = st.supply.flows.find(f => f.sup === 'gidauretim').cov;
      // inşaat: şube açma maliyeti düşer; medya: reklam ucuzlar
      const c = G.createState(32); c.cash = 5e9; c.rankIdx = 4; G.act(c, 'enter', 'bufe');
      const oc0 = G.openCost(c, 'bufe'), cc0 = G.campaignCost(c, 'bufe');
      G.act(c, 'enter', 'insaat'); for (let i = 0; i < 3; i++) G.act(c, 'open', 'insaat');
      const oc1 = G.openCost(c, 'bufe');
      G.act(c, 'enter', 'medya'); const cc1 = G.campaignCost(c, 'bufe'), ccm = G.campaignCost(c, 'medya');
      // turizm mevsimsel, sağlık genel talep şokuna dayanıklı
      const z = G.createState(33); z.day = 180; const hi = G.secDemandMul(z, 'turizm'); z.day = 0; const lo = G.secDemandMul(z, 'turizm');
      z.mods.push({ demand: 0.5, days: 5 }); const ds = G.secModDemand(z, 'saglik'), dm = G.secModDemand(z, 'market');
      return { all, n: G.SECTORS.length, locked, u0, base0, disc, u1, base1, cov: fl && fl.cov, internal: fl && fl.internal, capped, oc0, oc1, cc0, cc1, ccm, medC: G.SEC.medya.C, hi, lo, ds, dm, cap: G.capexMul(c) };
    });
    assert.ok(r.all && r.n === 16, 'yedi yeni sektör tanımlı ve rütbe kilitli');
    assert.ok(r.locked, 'sağlık başlangıç rütbesinde açılamaz');
    assert.ok(Math.abs(r.u0 - r.base0) < 1e-9, 'tedarikçi yokken indirim yok');
    assert.ok(r.disc > 0 && r.disc <= 0.4 * 0.25 + 1e-9, 'gıda üretimi market maliyetini düşürür: ' + r.disc);
    assert.ok(r.u1 < r.base1, 'birim maliyet indirimli');
    assert.ok(r.cov > 0 && r.cov <= 1 && r.internal > 0, 'iç satış akışı kaydedilir');
    assert.ok(r.capped < 0.01, 'tedarikçi kapasitesi kapsamı sınırlar: ' + r.capped);
    assert.ok(r.oc1 < r.oc0 && Math.abs(r.oc1 / r.oc0 - r.cap) < 1e-9 && r.cap < 1, 'inşaat şube açmayı ucuzlatır');
    assert.ok(Math.abs(r.cc1 / r.cc0 - 0.6) < 1e-9, 'medya diğer sektörlerde reklamı %40 ucuzlatır');
    assert.ok(Math.abs(r.ccm - r.medC * 0.1) < 1e-6, 'medyanın kendi reklamı indirimsiz');
    assert.ok(r.hi > r.lo * 1.8, 'turizm yazın kışa göre çok daha yoğun');
    assert.ok(Math.abs(r.dm - 0.5) < 1e-9 && Math.abs(r.ds - 0.825) < 1e-9, 'sağlık genel talep şokunun yalnızca %35ini hisseder');
    // arayüz: sektör kartında tedarik bağı, Panel'de zincir kartı
    await page.evaluate(() => { G.newGame(34); G.setSpeed(0); const s = G.st; s.cash = 5e9; s.rankIdx = 4; s.unlockedTabs.holding = true; G.act(s, 'enter', 'market'); G.act(s, 'enter', 'gidauretim'); G.days(3); });
    await page.evaluate(() => document.querySelector('[data-tab="report"]').click());
    const txt = await page.textContent('#panel');
    assert.ok(txt.includes('Tedarik zinciri') && txt.includes('Kapsam') && txt.includes('Tasarruf'), 'Panel tedarik kartı');
    await page.evaluate(() => document.querySelector('[data-tab="sectors"]').click());
    const sx = await page.textContent('#panel');
    assert.ok(sx.includes('Girdi:') && sx.includes('Tedarik eder:'), 'sektör kartında tedarik bağları');
    // eski kayıt: yeni sektörler kapalı gelir, akış ilk günde hesaplanır
    const m = await page.evaluate(() => { const o = JSON.parse(JSON.stringify(G.st)); o.v = 16; delete o.supply; for (const k of ['tekstil', 'telekom']) delete o.sectors[k]; const x = G.migrate(o); G.simDay(x); return { v: x.v, t: x.sectors.tekstil.entered, f: Array.isArray(x.supply.flows) }; });
    assert.deepEqual(m, { v: 20, t: false, f: true });
  });

  await test('v21: kâra dayalı değerleme, rakip CEO kararları, hisse, ortaklık ve devralma', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      // O3: kâr eden şube defter değerinin üstünde, zarar eden altında değerlenir
      const v = G.createState(40); v.cash = 1e7; G.act(v, 'enter', 'bufe'); G.act(v, 'open', 'bufe');
      const [b1, b2] = v.branches; b1.avgProfit = 1e5; b2.avgProfit = -2e4;
      const mv1 = G.branchMV(v, b1), mv2 = G.branchMV(v, b2), bk = b1.invested * 0.7, bk2 = b2.invested * 0.7;
      const mvOk = Math.abs(G.marketValue(v) - (G.companyValue(v) + mv1 - bk + mv2 - bk2)) < 1;
      // satılık rakip işletmenin fiyatı kârlılığı içerir
      const q = G.createState(41); q.cash = 2e7; q.rankIdx = 2; G.act(q, 'enter', 'bufe'); q.day = 10; q.nextRival = 10; G.rivalTick(q); const rv = q.rivals[0];
      // CEO kararları oyun RNG'sini tüketmez
      const a = G.createState(42); a.day = 60; a.holdings.forEach(h => h.aiNext = 1); const r0 = a.r; G.holdAI(a); const rngSame = a.r === r0, moved = a.holdings.every(h => h.aiNext > 60);
      // hisse, prim, zehir hapı, ortaklık, temettü
      const st = G.createState(43); st.cash = 5e9; st.rankIdx = 3; st.nextCard = 1e9;
      const ag = st.holdings[0], tk = st.holdings[1];
      const cv0 = G.companyValue(st), c1 = G.stakePrice(tk, 0.1); G.act(st, 'holdBuy', 'h2');
      const cvDrop = cv0 - G.companyValue(st), prem = c1 - 0.1 * G.holdVal(tk);
      G.act(st, 'holdBuy', 'h2'); const pactT = G.act(st, 'holdPact', 'h2'); const mulT = G.holdSecMul(st, tk.secs[0]);
      tk.p = 1e6; const div = G.stakeDiv(st);
      G.act(st, 'holdBuy', 'h1'); G.act(st, 'holdBuy', 'h1'); const pr20 = G.holdPrem(ag); const pactA = G.act(st, 'holdPact', 'h1');
      G.act(st, 'holdBuy', 'h1'); const pr30 = G.holdPrem(ag);
      G.act(st, 'holdBuy', 'h1'); const fifth = (G.act(st, 'holdBuy', 'h1'), G.act(st, 'holdBuy', 'h1'));
      // devralma: temkinli holding (%30 pay) → şubeler, nakit, borç; yerine yeni rakip gelir
      G.act(st, 'holdBuy', 'h2'); const nb0 = st.branches.length, nl0 = st.loans.length, debt = tk.debt, name0 = tk.name;
      const tr = G.act(st, 'holdTake', 'h2');
      const took = { tr, gone: tk.gone, nb: st.branches.length - nb0, loan: st.loans.length - nl0, lp: st.loans.length ? st.loans[st.loans.length - 1].p : 0, onBoard: G.holdBoard(st).some(x => x.id === 'h2') };
      st.day = tk.back; G.holdTick(st);
      return { mv1, mv2, bk, bk2, mvOk, est: rv && rv.est, fair: rv && rv.fair, book: rv && G.SEC[rv.sec].C * (1 + 0.3 * rv.lvl * (rv.lvl - 1)) * rv.n,
        rngSame, moved, cvDrop, prem, pactT, mulT, div, pr20, pr30, pactA, stakeA: ag.stake, fifth, took, debt, name0, newName: tk.name, back: !tk.gone };
    });
    assert.ok(r.mv1 > r.bk && r.mv2 < r.bk2 && r.mv2 >= r.bk2 * 0.5 - 1e-6 && r.mvOk, 'kârlı şube primli, zararlı iskontolu ' + JSON.stringify([r.mv1, r.bk, r.mv2, r.bk2]));
    assert.ok(r.est > 0 && r.fair > r.book, 'satılık işletme fiyatı kârlılığı içerir');
    assert.ok(r.rngSame && r.moved, 'CEO kararları RNG tüketmez ve bir sonraki karar gününü kurar');
    assert.ok(Math.abs(r.cvDrop - r.prem) < 1, 'hisse alımı: şirket değeri yalnızca ödenen prim kadar düşer');
    assert.equal(r.pactT, true); assert.ok(Math.abs(r.mulT - 1.06) < 1e-9, 'ortak holdingin sektöründe talep +%6');
    assert.ok(Math.abs(r.div - 0.2 * 1e6 * 0.5) < 1e-6, 'temettü payı');
    assert.ok(typeof r.pactA === 'string' && /%35/.test(r.pactA), 'agresif CEO %35 altında ortaklığı reddeder');
    assert.ok(r.pr30 - r.pr20 > 0.25 + 0.05 - 1e-9, 'zehir hapı primi artırır');
    assert.ok(Math.abs(r.stakeA - 0.4) < 1e-9 && typeof r.fifth === 'string', 'borsadan en fazla %49');
    assert.equal(r.took.tr, true); assert.ok(r.took.gone && !r.took.onBoard, 'devralınan holding sıralamadan çıkar');
    assert.ok(r.took.nb >= 3 && r.took.loan === 1 && Math.abs(r.took.lp - r.debt) < 1, 'şubeler ve borç devralınır');
    assert.ok(r.back && r.newName !== r.name0, 'yerine yeni rakip gelir');
    // arayüz: mali rapor ve Panel değerleme
    await page.evaluate(() => { G.newGame(44); G.setSpeed(0); const s = G.st; s.cash = 5e8; s.rankIdx = 3; s.unlockedTabs.holding = true; G.act(s, 'enter', 'bufe'); G.days(30); });
    await page.evaluate(() => document.querySelector('[data-tab="report"]').click());
    assert.ok((await page.textContent('#panel')).includes('Piyasa değerlemesi'), 'Panel değerleme kutusu');
    await page.evaluate(() => document.querySelector('[data-tab="holding"]').click());
    await page.evaluate(() => { const b = document.querySelector('[data-a="holdtab"][data-t="career"]'); if (b) b.click(); });
    await page.evaluate(() => document.querySelector('[data-a="holdOpen"][data-k="h1"]').click());
    const tx = await page.textContent('#panel');
    for (const k of ['Mali rapor', 'CEO Kemal Kartal', 'Agresif', 'hisse al', 'Devral']) assert.ok(tx.includes(k), k);
    // eski kayıt: holdinglere CEO ve strateji eklenir
    const m = await page.evaluate(() => { const o = JSON.parse(JSON.stringify(G.st)); o.v = 17; o.holdings = o.holdings.map(h => ({ id: h.id, name: h.name, icon: h.icon, nw: h.nw, cap: h.cap, sec: h.sec, fall: 0 })); const x = G.migrate(o); return { v: x.v, ceo: x.holdings[1].ceo, style: x.holdings[2].style, stake: x.holdings[0].stake, secs: x.holdings[0].secs.length }; });
    assert.deepEqual(m, { v: 20, ceo: 'Selin Demirtaş', style: 'firsatci', stake: 0, secs: 1 });
  });

  await test('v22: yöneticiler kişi bazında, yeni koltuklar, halka arz, hisseyle birleşme, temele bağlı borsa', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const out = {};
      // yeni koltuklar ve etkileri
      const a = G.createState(50); a.cash = 5e9; a.rankIdx = 3; a.nextCard = 1e9; G.act(a, 'enter', 'market'); G.act(a, 'director', 'market');
      const u0 = G.unitCostBase(a, 'market'), w0 = G.wagesOf(a, a.branches[0]);
      G.act(a, 'hireC', 'prod'); G.act(a, 'hireC', 'hr');
      out.seats = G.CSUITE.map(c => c.id).join(',');
      out.unit = G.unitCostBase(a, 'market') / u0; out.wage = G.wagesOf(a, a.branches[0]) < w0;
      // kişi: isim, prim, terfi indirimi, tazminat, RNG tüketmez
      const e = G.execOf(a, 'prod'); out.name = !!(e && e.name && e.name.includes(' '));
      e.loy = 50; const c0 = a.cash; G.act(a, 'bonusC', 'prod'); out.bonus = [e.loy, c0 - a.cash > 0];
      a.day = 210; e.since = 0; const r0 = a.r; G.execTick(a); out.rng = a.r === r0; out.promo = e.promo;
      const c1 = a.cash; G.act(a, 'hireC', 'prod'); out.promoCost = (c1 - a.cash) / G.csCost(1);
      const c2 = a.cash; G.act(a, 'fireC', 'hr'); out.sev = [c2 - a.cash, G.csWage(1) * 30, a.xtra.by.tazminat < 0, !G.execOf(a, 'hr')];
      // istifa: sadakat sıfırlanınca birkaç ay içinde koltuk boşalır
      G.act(a, 'hireC', 'cfo'); let quit = false;
      for (let m = 1; m <= 24 && !quit; m++) { const x = G.execOf(a, 'cfo'); if (!x) { quit = true; break; } x.loy = 0; a.day = 210 + m * 30; G.execTick(a); quit = !G.csCost || !a.cSuite.cfo; }
      out.quit = quit;
      // halka arz
      const st = G.createState(51); st.cash = 3e8; st.rankIdx = 3; st.nextCard = 1e9;
      for (const k of ['bufe', 'kafe', 'market']) { G.act(st, 'enter', k); for (let i = 0; i < 4; i++) G.act(st, 'open', k); G.act(st, 'fillStaff', k); }
      for (const k of ['autoStock', 'autoPrice', 'autoStaff']) G.act(st, 'setAll', k, true);
      out.early = G.act(st, 'ipo', 0.2);
      for (let d = 0; d < 185; d++) G.simDay(st);
      const cash0 = st.cash, mv = G.marketValue(st);
      out.ipo = G.act(st, 'ipo', 0.2);
      const I = st.ipo; out.own = G.ownShare(st); out.raised = (st.cash - cash0) / (I.pub * I.price * 0.95);
      out.nw = Math.abs(G.netWorth(st) - (G.companyValue(st) * 0.8 + (st.personalWealth || 0))) < 1;
      const pw0 = st.personalWealth; st.board.divRecent = 0; const amt = Math.floor(G.divPool ? G.divPool(st) * 0.1 : 0); G.act(st, 'dividend', 0.1); out.div = [st.personalWealth - pw0, amt * 0.8 * 0.9];
      const p0 = I.price; for (let d = 0; d < 10; d++) G.simDay(st); out.moved = I.price !== p0 && I.h.length >= 10;
      const pub0 = I.pub; G.act(st, 'ipoBuyback'); out.bb = I.pub < pub0;
      let iss = 0, last; for (let k = 0; k < 6; k++) { last = G.act(st, 'ipoIssue'); if (last === true) iss++; else break; }
      out.issue = [iss, typeof last === 'string', G.ownShare(st) >= 0.51 - 1e-9];
      // hisseyle birleşme
      st.cash += 5e9; for (let k = 0; k < 3; k++) G.act(st, 'holdBuy', 'h2');
      // v24 Aşama C: yerel doygunlukla hisse fiyatı düştü; birleşme payı %51'in altına indirmesin diye önce geri alım (oyunun önerdiği yol)
      for (let k = 0; k < 8; k++) G.act(st, 'ipoBuyback');
      const cashB = st.cash, pubB = I.pub; out.merge = G.act(st, 'holdMerge', 'h2');
      out.merged = [st.holdings[1].gone, I.pub > pubB, st.cash >= cashB];
      // temele bağlı borsa
      const z = G.createState(52); z.econ.cyc = 0.03; const T = G.STOCKS.find(x => x.id === 'TKNO'), B = G.STOCKS.find(x => x.id === 'BANK');
      out.fund = G.stockFund(z, T) > 0; z.econ.cyc = 0; z.econ.rate = 0.3; out.bank = G.stockFund(z, B) > 0 && G.stockFund(z, T) < 0;
      // eski kayıt
      const o = JSON.parse(JSON.stringify(st)); o.v = 18; delete o.execs; o.ipo = { total: -1 }; const m = G.migrate(o);
      out.mig = [m.v, typeof m.execs, m.ipo];
      return out;
    });
    assert.equal(r.seats, 'cfo,cmo,coo,ceo,cto,hr,prod,logi');
    assert.ok(Math.abs(r.unit - 0.98) < 1e-9 && r.wage, 'Üretim maliyeti, İK maaşı düşürür');
    assert.ok(r.name, 'yöneticinin adı var');
    assert.ok(r.bonus[0] === 70 && r.bonus[1], 'prim sadakati artırır');
    assert.ok(r.rng && r.promo, 'kıdem dolunca terfi hazır, RNG tüketilmez');
    assert.ok(Math.abs(r.promoCost - 0.75) < 1e-9, 'terfi %25 indirimli');
    assert.ok(Math.abs(r.sev[0] - r.sev[1]) < 1 && r.sev[2] && r.sev[3], 'işten çıkarmada 30 günlük tazminat');
    assert.ok(r.quit, 'sadakati sıfırlanan yönetici istifa eder');
    assert.ok(typeof r.early === 'string', 'şartlar sağlanmadan halka arz olmaz');
    assert.equal(r.ipo, true); assert.ok(Math.abs(r.own - 0.8) < 1e-9);
    assert.ok(Math.abs(r.raised - 1) < 1e-6, 'halka arz geliri = satılan hisse × fiyat × (1 − aracı payı)');
    assert.ok(r.nw, 'net değere yalnızca senin payın sayılır');
    assert.ok(Math.abs(r.div[0] - r.div[1]) < 1, 'temettünün ortaklara düşen kısmı sana gelmez');
    assert.ok(r.moved && r.bb, 'hisse fiyatı hareket eder, geri alım halka açık payı azaltır');
    assert.ok(r.issue[0] >= 1 && r.issue[1] && r.issue[2], 'ikincil arz kontrol payının altına indirmez ' + JSON.stringify(r.issue));
    assert.equal(r.merge, true); assert.deepEqual(r.merged, [true, true, true], 'hisseyle birleşme nakit ödemeden yapılır');
    assert.ok(r.fund && r.bank, 'borsa döngü ve faizle hareket eder');
    assert.deepEqual(r.mig, [20, 'object', null]);
    // arayüz: halka arz kartı ve yönetici bilgisi
    await page.evaluate(() => { G.newGame(53); G.setSpeed(0); const s = G.st; s.cash = 5e8; s.rankIdx = 3; s.unlockedTabs.holding = true; s.unlockedTabs.finance = true; G.act(s, 'enter', 'bufe'); G.act(s, 'hireC', 'ceo'); G.days(2); });
    await page.evaluate(() => document.querySelector('[data-tab="finance"]').click());
    await page.evaluate(() => document.querySelector('[data-a="fintab"][data-t="stocks"]').click());
    const fx = await page.textContent('#panel');
    assert.ok(fx.includes('Halka Arz') && fx.includes('Son 30 günde kâr'), 'halka arz kartı');
    await page.evaluate(() => document.querySelector('[data-tab="holding"]').click());
    const hx = await page.textContent('#panel');
    assert.ok(hx.includes('CEO') && hx.includes('sadakat') && hx.includes('Prim'), 'yönetici kişi bilgisi');
  });

  await test('v23: haber ve kriz merkezi (akış, gündem, vergi tasarısı, rakip iflası, büyük ihale, Kriz Masası)', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const out = {};
      // haber akışı: kategori ve kategori başına üst sınır
      const a = G.createState(60);
      G.pushNews(a, '🏛️ PPK: politika faizi %15,00'); G.pushNews(a, '🧾 vergi'); G.pushNews(a, '📜 ihale'); G.pushNews(a, '🏢 bir şey', 'sirket', 'bad');
      out.cats = a.feed.slice(0, 4).map(f => f.c).join(','); out.tone = a.feed[0].k;
      for (let i = 0; i < 60; i++) G.pushNews(a, '📈 hisse ' + i);
      out.cap = [a.feed.filter(f => f.c === 'borsa').length, a.feed.some(f => f.c === 'ekonomi')];
      // PPK beklentisi 5 gün önce, vergi tasarısı karar gününün sonucuyla aynı
      const b = G.createState(61); b.nextCard = 1e9; b.cash = 1e8; G.act(b, 'enter', 'bufe'); for (const k of ['autoStock', 'autoPrice', 'autoStaff']) G.act(b, 'setAll', k, true);
      let exp = 0, ok = 0, n = 0;
      for (let d = 0; d < 1500; d++) {
        const E = b.econ;
        if (b.day + 1 === E.nextMpk - 5) { G.simDay(b); exp += b.feed.some(f => f.d === b.day && f.t.includes('PPK toplantısından')) ? 1 : 0; continue; }
        const tp = G.taxPreview(b);
        if (tp && tp.left === 1) { G.simDay(b); n++; if (Math.abs(b.econ.taxAdj - tp.adj) < 1e-9 || (tp.adj === 1)) ok++; continue; }
        G.simDay(b);
      }
      out.exp = exp; out.tax = [ok, n];
      // deterministik: haber, iflas ve kriz kontrolleri oyun RNG'sini tüketmez
      const c = G.createState(62); c.nextCard = 1e9; c.cash = 5e8; c.rankIdx = 3;
      for (const k of ['bufe', 'kafe', 'market']) { G.act(c, 'enter', k); for (let i = 0; i < 3; i++) G.act(c, 'open', k); }
      c.day = 200; const r0 = c.r;
      G.newsAhead(c); G.pressTick(c); c.econ.rate = 0.6; c.econ.cyc = -0.05; for (const h of c.holdings) h.lev = 0.6; for (let d = 225; d < 3000 && !c.turnaroundDeals.length; d += 30) { c.day = d; G.holdDistress(c); }
      out.rng = c.r === r0;
      out.bk = [c.turnaroundDeals.length > 0, c.holdings.some(h => h.bk === c.day), c.feed.some(f => f.c === 'rakip' && f.t.includes('konkordato'))];
      // büyük ihale
      let big = null;
      for (let d = 1; d < 400 && !big; d++) { c.day = d; c.activeTenders = [{ id: 1, name: 'Test', sec: 'market', need: 1, budget: 1e6, deposit: 3e4, days: 20, until: d + 8, bid: null, rivals: 2 }]; G.bigTender(c); if (c.activeTenders[0].big) big = c.activeTenders[0]; }
      out.big = big && [big.budget, big.need, big.name.startsWith('⭐'), big.deposit];
      // Kriz Masası: açılış etkisi, oyuncu yanıtı
      const s = G.createState(63); s.nextCard = 1e9; s.cash = 5e7; s.rep = 50;
      for (const k of ['bufe', 'kafe']) { G.act(s, 'enter', k); for (let i = 0; i < 3; i++) G.act(s, 'open', k); }
      G.simDay(s);
      G.pressOpen(s, 'isci');
      out.open = [!!s.press.open, s.mods.some(m => m.press === s.press.open.id && m.demand === 0.95)];
      s.cash = 0; out.broke = G.act(s, 'pressAct', 0); s.cash = 5e7;
      const rep0 = s.rep, c0 = s.cash; out.act = G.act(s, 'pressAct', 0);
      out.after = [s.press.open, s.mods.some(m => m.press), c0 - s.cash > 0, s.xtra.by['kriz yönetimi'] < 0, s.rep - rep0, s.press.hist[0].k];
      // yanıt verilmezse: manuel ayarda "görmezden gel", otomatikte danışman
      s.press.cd = {}; s.autoPolicies.crisis = 'manual'; s.settings.autoDecide = false; G.pressOpen(s, 'kalite');
      const rep1 = s.rep; for (let d = 0; d < 7; d++) G.simDay(s);
      out.late = [s.press.open, s.press.hist[0].how, s.press.hist[0].k, s.rep < rep1, s.mods.some(m => m.name.includes('yankı'))];
      s.press.cd = {}; s.autoPolicies.crisis = 'safe'; G.pressOpen(s, 'isci'); for (let d = 0; d < 7; d++) G.simDay(s);
      out.auto = [s.press.hist[0].how, s.press.hist[0].opt];
      // vergi borcu kişisel servetten kapanır
      s.press.cd = {}; s.taxDebt = 1e5; s.personalWealth = 2e5; G.pressOpen(s, 'vergi'); out.tax2 = [G.act(s, 'pressAct', 0), s.taxDebt, s.personalWealth];
      // kayıt: v19 → v20
      const old = JSON.parse(JSON.stringify(s)); delete old.feed; delete old.press; old.v = 19; old.news = [{ day: 3, text: '🏛️ PPK: faiz' }];
      const m = G.migrate(old); out.mig = [m.v, m.feed.length, m.feed[0].c, m.press.open, typeof m.press.cd];
      return out;
    });
    assert.equal(r.cats, 'sirket,ihale,vergi,ekonomi'); assert.equal(r.tone, 'bad');
    assert.deepEqual(r.cap, [40, true], 'hisse haberleri diğer kategorileri silmez');
    assert.ok(r.exp >= 40, 'PPK beklentisi kararlardan 5 gün önce duyurulur ' + r.exp);
    assert.ok(r.tax[1] >= 5 && r.tax[0] === r.tax[1], 'vergi tasarısı gerçek kararla aynı ' + JSON.stringify(r.tax));
    assert.equal(r.rng, true, 'yeni sistemler oyun RNG\'sini tüketmez');
    assert.deepEqual(r.bk, [true, true, true], 'yüksek faizde borçlu rakip konkordato ilan eder');
    assert.ok(r.big && r.big[0] === 4e6 && r.big[1] === 3 && r.big[2] && r.big[3] === 120000, 'büyük ihale ' + JSON.stringify(r.big));
    assert.deepEqual(r.open, [true, true]);
    assert.match(String(r.broke), /Kasada/);
    assert.equal(r.act, true); assert.deepEqual(r.after, [null, false, true, true, 3, 'isci']);
    assert.deepEqual(r.late, [null, 'late', 'kalite', true, true]);
    assert.equal(r.auto[0], 'auto'); assert.equal(r.auto[1], 'Tazminat ve iyileştirme');
    assert.deepEqual(r.tax2, [true, 0, 1e5]);
    assert.deepEqual(r.mig, [20, 1, 'ekonomi', null, 'object']);
    // arayüz: Haber sekmesi, Kriz Masası düğmeleri, sekme noktası
    await page.evaluate(() => { G.newGame(64); G.setSpeed(0); const s = G.st; s.cash = 5e7; s.nextCard = 1e9; for (const k of ['bufe', 'kafe']) { G.act(s, 'enter', k); for (let i = 0; i < 3; i++) G.act(s, 'open', k); } G.days(2); G.pressOpen(s, 'isci'); G.days(1); });
    assert.ok(await page.evaluate(() => !!document.querySelector('[data-tab="news"] .dot')), 'açık kriz sekmede işaretlenir');
    await page.evaluate(() => document.querySelector('[data-tab="news"]').click());
    const tx = await page.textContent('#panel');
    assert.ok(tx.includes('Kriz Masası') && tx.includes('Gündem') && tx.includes('Haber akışı') && tx.includes('PPK faiz kararı'), 'haber merkezi bölümleri');
    assert.equal(await page.locator('[data-a="pressAct"]').count(), 3);
    await page.evaluate(() => document.querySelector('[data-a="feedtab"][data-t="sirket"]').click());
    assert.ok((await page.textContent('.feed')).includes('çalışma koşullarını'), 'kategori filtresi');
    await page.evaluate(() => document.querySelector('[data-a="pressAct"][data-k="0"]').click());
    assert.equal(await page.evaluate(() => G.st.press.open), null, 'düğme krizi kapatır');
    assert.ok((await page.textContent('#panel')).includes('Geçmiş krizler'));
  });

  await test('10x hız: geç oyunda (40+ şube, C-Level, emirler) gün hesabı hızlı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(21); st.cash = 5e9; st.rankIdx = 4; st.nextCard = 1e9;
      for (const s of G.SECTORS) { G.act(st, 'enter', s.id); for (let i = 0; i < 4; i++) G.act(st, 'open', s.id); G.act(st, 'fillStaff', s.id); }
      for (const c of G.CSUITE) G.act(st, 'transferC', c.id);
      for (const x of G.STOCKS) { G.act(st, 'stockBuy', x.id, 1e6); G.act(st, 'setOrder', x.id, 'tp', 0.5); G.act(st, 'setOrder', x.id, 'sl', 0.3); }
      const t0 = performance.now(); for (let i = 0; i < 1000; i++) G.simDay(st); return { ms: performance.now() - t0, n: st.branches.length };
    });
    assert.ok(r.n >= 40, r.n + ' şube');
    assert.ok(r.ms / 1000 < 2, 'gün başına ' + (r.ms / 1000).toFixed(3) + ' ms');
  });

  await test('v24 arayüz: masaüstünde yan menü ve çoklu panel, şirket kartı, nakit akışı tahmini ve gider dağılımı', async () => {
    const m = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await m.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&nocards&seed=5&auto'); await p.waitForFunction(() => window.G && G.st);
    await p.evaluate(() => { G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 3e6; G.act(st, 'enter', 'bufe'); G.act(st, 'enter', 'kafe'); G.act(st, 'setAll', 'autoStock', true); G.act(st, 'setAll', 'autoPrice', true); G.act(st, 'setAll', 'autoStaff', true); G.days(40); });
    const L = await p.evaluate(() => { const t = document.getElementById('tabs').getBoundingClientRect(), pn = document.getElementById('panel').getBoundingClientRect();
      return { tabsW: Math.round(t.width), tabsLeft: Math.round(t.left), vertical: [...document.querySelectorAll('#tabs button')].map(b => b.getBoundingClientRect().top).every((y, i, a) => !i || y > a[i - 1]), panelLeft: Math.round(pn.left), panelW: Math.round(pn.width) }; });
    assert.ok(L.vertical && L.tabsLeft < 40 && L.tabsW < 260, 'sekmeler solda dikey menü olmalı ' + JSON.stringify(L));
    assert.ok(L.panelLeft >= 230 && L.panelW > 1000, 'içerik geniş alanı kullanmalı ' + JSON.stringify(L));
    assert.ok(await p.isVisible('#side .brand') && await p.isVisible('#pageHead') && await p.isVisible('#sideGoal'));
    // şirket kartı: rütbe, net değer ve sıradaki rütbeye ilerleme
    const co = await p.evaluate(() => ({ rank: document.getElementById('rank').textContent, lvl: document.getElementById('coLvl').textContent, next: document.getElementById('coNext').textContent, w: parseFloat(document.getElementById('coBar').style.width) }));
    assert.ok(co.rank.length > 2 && /^\d$/.test(co.lvl) && /Sıradaki rütbe/.test(co.next) && co.w >= 0 && co.w <= 100, JSON.stringify(co));
    await p.click('[data-tab="report"]');
    assert.equal(await p.textContent('#pageTitle'), 'Panel');
    const D = await p.evaluate(() => { const c = ['.dash > .fc', '.dash > .prio'].map(q => document.querySelector(q).getBoundingClientRect()); return { sameRow: Math.abs(c[0].top - c[1].top) < 2, wide: c[0].width > c[1].width, right: c[1].left > c[0].left, spk: document.querySelectorAll('.kpiHero .spk').length, donut: document.querySelectorAll('.donut circle[data-tip]').length }; });
    assert.ok(D.sameRow && D.wide && D.right, 'tahmin grafiği ve öncelikli konular yan yana, öncelikler sağda olmalı ' + JSON.stringify(D));
    assert.ok(D.spk >= 3, 'KPI mini grafikleri'); assert.ok(D.donut >= 2, 'gider dağılımı dilimleri');
    const txt = await p.textContent('#panel');
    assert.ok(txt.includes('Nakit akışı tahmini') && /kasa için risk görünmüyor|eksiye/.test(txt), 'tahmin ve risk notu');
    const F = await p.evaluate(() => { G.st.cash = 1000; const h = G.st.hist; for (let i = 1; i <= 14; i++) h[h.length - 1 - i + 1].c = 1000 + i * 500; G.days(0); return document.querySelector('.fcRisk').className; });
    assert.match(F, /neg/, 'kasa düşüşte risk uyarısı kırmızı olmalı');
    assert.ok(await p.isHidden('#cityWrap'), 'masaüstü Panel sekmesinde şehir gizli');
    await p.click('[data-tab="sectors"]');
    assert.ok(await p.isVisible('#cityWrap'));
    assert.match(await p.textContent('#panel'), /İşletmelerim[\s\S]*Yeni sektörler/);
    const cols = await p.evaluate(() => getComputedStyle(document.querySelector('.secGrid')).gridTemplateColumns.split(' ').length);
    assert.ok(cols >= 2, 'sektör kartları ızgarada ' + cols + ' sütun');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 1, 'masaüstünde yatay taşma ' + over);
    await m.close();
  });

  await test('telefon: sekmeler altta, dokunma alanları en az 44px', async () => {
    const m = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const p = await m.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&nocards&seed=3&auto');
    const r = await p.evaluate(() => {
      const tabs = document.getElementById('tabs').getBoundingClientRect();
      const sizes = [...document.querySelectorAll('#tabs button, #speed button, #mute')].map(b => { const q = b.getBoundingClientRect(); return Math.min(q.width, q.height); });
      return { bottom: Math.round(innerHeight - tabs.bottom), pos: getComputedStyle(document.getElementById('tabs')).position, min: Math.min(...sizes) };
    });
    assert.equal(r.pos, 'fixed'); assert.ok(r.bottom <= 1, 'sekmeler ekranın altında olmalı');
    assert.ok(r.min >= 44, 'en küçük dokunma alanı ' + r.min + 'px');
    await p.evaluate(() => { G.setSpeed(0); G.st.cash = 60e6; G.act(G.st, 'enter', 'bufe'); G.days(2); });
    await p.tap('[data-tab="finance"]');
    await p.evaluate(() => { const st = G.st; st.nextTender = st.day; G.tenderTick(st); G.days(0); });
    for (const t of ['bank', 'tenders', 'stocks', 'estate']) {
      await p.tap('[data-a="fintab"][data-t="' + t + '"]');
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 1, t + ' alt sekmesinde ' + over + 'px taşma');
      if (SHOT_DIR) await p.screenshot({ path: path.join(SHOT_DIR, 'mobile-fin-' + t + '.png'), fullPage: true });
    }
    const small = await p.evaluate(() => Math.min(...[...document.querySelectorAll('#panel .btn')].map(b => b.getBoundingClientRect().height)));
    assert.ok(small >= 44, 'panel butonları ' + small + 'px');
    await m.close();
  });

  await test('telefon ekranında yatay taşma yok', async () => {
    const m = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const p = await m.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&seed=3&auto');
    await p.evaluate(() => { G.setSpeed(0); G.st.cash = 3e6; G.act(G.st, 'enter', 'bufe'); G.act(G.st, 'enter', 'kafe'); G.days(6); });
    await p.evaluate(() => { G.st.cash = 60e6; G.st.loans.length; G.days(1); });
    for (const t of ['sectors', 'holding', 'finance', 'report', 'settings']) {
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

  // ======================= QA: kayıt güvenilirliği =======================
  await test('QA kayıt: yazma hatası kullanıcıya gösterilir, Kaydet yalan söylemez, düzelince uyarı kalkar', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); });
    assert.ok(await page.isHidden('#saveWarn'));
    await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('dolu', 'QuotaExceededError'); }; });
    assert.equal(await page.evaluate(() => G.save()), false, 'save() başarısızlığı bildirmeli');
    await page.evaluate(() => G.days(2));
    assert.ok(await page.isVisible('#saveWarn'), 'kalıcı uyarı görünmeli');
    assert.match(await page.textContent('#saveWarn'), /kaydedilemedi/i);
    await page.click('[data-tab="settings"]');
    await page.click('[data-a="save"]');
    const t = await page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(x => x.textContent).join(' | '));
    assert.ok(!/Kaydedildi\./.test(t) && /Kaydedilemedi/.test(t), 'Kaydet butonu başarısızken "Kaydedildi" dememeli: ' + t);
    assert.match(await page.textContent('#saveStatus'), /başarısız/);
    await page.evaluate(() => { Storage.prototype.setItem = window.__set; G.days(1); });
    assert.ok(await page.isHidden('#saveWarn'), 'kayıt düzelince uyarı kalkmalı');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('holding-save-v1')).day), await page.evaluate(() => G.st.day));
  });

  await test('QA kayıt: JSON yedeği indirilir ve geri yüklenir; geçersiz dosya oyunu bozmaz', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.days(7); G.st.cash = 123456; G.days(0); });
    await page.click('[data-tab="settings"]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="exportSave"]')]);
    assert.match(dl.suggestedFilename(), /^holding-baskani-gun-7\.json$/);
    const json = fs.readFileSync(await dl.path(), 'utf8');
    assert.equal(JSON.parse(json).cash, 123456);
    await page.evaluate(() => { G.st.cash = 1; G.days(3); });
    await page.setInputFiles('#importFile', { name: 'bozuk.json', mimeType: 'application/json', buffer: Buffer.from('{"v":5,"bran') });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => G.st.day), 10, 'geçersiz yedek mevcut oyunu değiştirmemeli');
    await page.setInputFiles('#importFile', { name: 'yedek.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await page.waitForFunction(() => G.st.day === 7);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('holding-save-v1')).day), 7, 'yüklenen yedek kaydedilmeli');
    // başlık ekranından da yüklenebilir
    await page.goto(FILE + '?mute&nocards&seed=42'); await page.waitForFunction(() => window.G);
    assert.ok(await page.isVisible('#btnImport'));
  });

  await test('QA kayıt: iki sekmede açılınca eski sekme durur, yeni sekmenin kaydını ezmez', async () => {
    const c = await browser.newContext();
    try {
      const a = await c.newPage(); a.on('pageerror', (e) => errors.push(e.message));
      await a.goto(FILE + '?fresh&mute&nocards&seed=42&auto'); await a.waitForFunction(() => window.G);
      await a.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.days(1); });
      const b = await c.newPage(); b.on('pageerror', (e) => errors.push(e.message));
      await b.goto(FILE + '?mute&nocards&seed=42'); await b.waitForFunction(() => window.G);
      await b.click('#btnContinue');
      await b.evaluate(() => { G.setSpeed(0); G.days(20); });
      await a.waitForSelector('#saveWarn:not(.hidden)');
      assert.match(await a.textContent('#saveWarn'), /başka bir sekmede/);
      await a.evaluate(() => G.days(1)); // eski sekme ilerlese de kaydetmez
      assert.equal(await b.evaluate(() => JSON.parse(localStorage.getItem('holding-save-v1')).day), 21, 'yeni sekmenin ilerlemesi korunmalı');
      assert.ok(await b.isHidden('#saveWarn'));
      assert.ok(await a.isVisible('[data-sw="reload"]'));
      await a.goto(FILE + '?mute&nocards&seed=42'); await a.waitForFunction(() => window.G); // yenileme (test adresi ?fresh içerdiği için doğrudan)
      await a.click('#btnContinue');
      assert.equal(await a.evaluate(() => G.st.day), 21, 'yenilenen sekme güncel kayıttan devam etmeli');
    } finally { await c.close(); }
  });

  await test('QA kayıt: metin/NaN çekirdek sayılar migrate ile temizlenir, NaN yayılmaz', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.days(2);
      const s = JSON.parse(JSON.stringify(G.st)); s.cash = 'NaN'; s.hearts = 'x'; s.day = -5; s.peak = null; s.rep = Infinity;
      const m = G.migrate(s);
      for (let i = 0; i < 20; i++) G.simDay(m);
      const bad = []; (function w(o, p) { if (o && typeof o === 'object') { for (const k in o) w(o[k], p + '.' + k); } else if (typeof o === 'number' && !isFinite(o)) bad.push(p); })(m, 'st');
      return { cash: m.cash, hearts: m.hearts, day: m.day, rep: m.rep, bad: bad.slice(0, 5) };
    });
    assert.deepEqual(r.bad, []);
    assert.ok(Number.isFinite(r.cash) && r.hearts === 3 && r.day === 20 && r.rep <= 100, JSON.stringify(r));
  });

  // ---- v24 Aşama A: otomasyon önceliği, şubeden kopyalama, uyarı merkezi ----
  await test('A otomasyon: aynı sektörde farklı ayarlı üç şube; bir şubedeki değişiklik diğerlerine dokunmaz', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; st.cash = 5e6;
      G.act(st, 'enter', 'bufe'); G.act(st, 'setMode', 'bufe', 'full');
      G.act(st, 'open', 'bufe'); G.act(st, 'open', 'bufe');
      const [a, b, c] = st.branches; const flags = (x) => G.AUTO_KEYS.map(k => x[k]);
      const before = [flags(a), flags(b), flags(c)];
      G.act(st, 'toggle', b.id, 'autoStock'); G.act(st, 'toggle', c.id, 'autoPrice'); G.act(st, 'toggle', c.id, 'autoStaff');
      const after = [flags(a), flags(b), flags(c)];
      const mode = st.sectors.bufe.mode, tpl = st.sectors.bufe.tpl, sm = G.secMode(st, 'bufe');
      G.act(st, 'open', 'bufe'); const d = st.branches[3];
      G.days(5);
      return { before, after, mode, tpl, sm, d: flags(d), log: st.log.slice(0, 3).map(l => l.text || l.t || String(l)).join(' | ') };
    });
    assert.deepEqual(r.before, [[true, true, true], [true, true, true], [true, true, true]]);
    assert.deepEqual(r.after, [[true, true, true], [false, true, true], [true, false, false]], 'yalnızca dokunulan şube değişmeli');
    assert.equal(r.mode, null, 'şube seviyeden ayrılınca sektör seviyesi Karma olmalı');
    assert.equal(r.sm, 'custom');
    assert.deepEqual(r.tpl, [true, true, true], 'yeni şube kuralı eski seviyenin ayarı olarak korunmalı');
    assert.deepEqual(r.d, [true, true, true], 'dördüncü şube sektörün yeni şube ayarıyla açılmalı');
    await page.evaluate(() => { G.st.unlockedTabs.finance = true; });
    await page.click('[data-tab="sectors"]'); await page.click('[data-open="bufe"]');
    assert.match(await page.textContent('#panel'), /Karma/);
    assert.match(await page.textContent('#panel'), /Yeni şubeler: otomatik stok, fiyat, kadro · sektörün yeni şube ayarı/);
  });

  await test('A otomasyon: yeni şubeye holding varsayılanı, sektör ayarı ve seçilen şubeden kopya uygulanır', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; st.cash = 5e6; const flags = (x) => G.AUTO_KEYS.map(k => x[k]);
      G.act(st, 'setDefault', 'autoStock', true);
      G.act(st, 'enter', 'bufe'); const a = st.branches[0];
      const first = flags(a), why1 = G.newBranchAuto(st, 'kafe').why;
      G.act(st, 'toggle', a.id, 'autoPrice');            // #1: stok + fiyat
      G.act(st, 'open', 'bufe'); const b = st.branches[1];  // PR 31: son şubede açık olanlar eklenir
      G.act(st, 'toggle', b.id, 'autoStock'); G.act(st, 'toggle', b.id, 'autoPrice'); G.act(st, 'toggle', b.id, 'autoStaff'); // #2: yalnızca kadro
      G.act(st, 'setTpl', 'bufe', b.id);
      G.act(st, 'open', 'bufe'); const c = st.branches[2];  // sektör ayarı: yalnızca kadro
      G.act(st, 'open', 'bufe', a.id); const d = st.branches[3]; // #1'den kopya
      const bad = G.act(st, 'open', 'bufe', 999);
      G.act(st, 'setTpl', 'bufe', null);
      return { first, why1, b0: [true, true, false], c: flags(c), d: flags(d), bad, tplAfter: st.sectors.bufe.tpl, log: st.log.slice(0, 6).map(l => l.text).join(' | ') };
    });
    assert.deepEqual(r.first, [true, false, false], 'holding varsayılanı (yalnızca stok) uygulanmalı');
    assert.match(r.why1, /holding varsayılanı/);
    assert.deepEqual(r.c, [false, false, true], 'sektörün yeni şube ayarı holding varsayılanını ezmeli');
    assert.deepEqual(r.d, [true, true, false], 'seçilen şubeden kopya her şeyi ezmeli');
    assert.match(r.bad, /bulunamadı/);
    assert.equal(r.tplAfter, null);
    assert.match(r.log, /#1 şubesinden kopyalandı/);
    // arayüz: kopya kaynağı seçilip şube açılır, ne uygulandığı hemen görünür
    await page.click('[data-tab="sectors"]'); await page.click('[data-open="bufe"]');
    await page.selectOption('[data-sel="copyFrom"]', String(await page.evaluate(() => G.st.branches[1].id)));
    assert.match(await page.textContent('[data-newauto]'), /otomatik kadro · Büfe #\d+ şubesinden kopyalandı/);
    const n0 = await page.evaluate(() => G.st.branches.length);
    await page.click('[data-a="open"][data-sec="bufe"]');
    const nb = await page.evaluate(() => { const b = G.st.branches.at(-1); return [b.autoStock, b.autoPrice, b.autoStaff, G.st.branches.length]; });
    assert.deepEqual(nb, [false, false, true, n0 + 1]);
  });

  await test('A uyarı: stok bitince uyarı çıkar, susturulur, başka şubeye yayılınca yeniden çıkar, çözülünce kaybolur', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; st.cash = 1e6;
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe');
      const [a, b] = st.branches; b.stock = 1e6; // #2 bol stoklu
      let d = 0; while (!a.last.stockout && d < 30) { G.simDay(st); d++; }
      const al1 = G.alertsOf(st).map(x => x.key);
      const key = G.alertsOf(st).find(x => x.k === 'out').key;
      G.act(st, 'muteAlert', key);
      const al2 = G.alertsOf(st).filter(x => x.k === 'out').length, al2all = G.alertsOf(st, true).find(x => x.k === 'out').muted;
      b.stock = 0; G.simDay(st); // ikinci şube de bitti → küme değişti, uyarı geri gelir
      const al3 = G.alertsOf(st).find(x => x.k === 'out');
      G.act(st, 'stockAll', 'bufe', 5); G.simDay(st);
      const al4 = G.alertsOf(st).filter(x => x.k === 'out' || x.k === 'low').length;
      return { d, al1, al2, al2all, al3: al3 && al3.text, al3n: al3 && al3.ids.length, al4 };
    });
    assert.ok(r.d < 30, 'elle stoklanan şubede stok bitmeli');
    assert.ok(r.al1.some(k => k.startsWith('out:')), JSON.stringify(r.al1));
    assert.equal(r.al2, 0, 'susturulan uyarı görünmemeli'); assert.equal(r.al2all, true);
    assert.equal(r.al3n, 2); assert.match(r.al3, /2 şubede stok bitti/);
    assert.equal(r.al4, 0, 'stok gelince uyarı kaybolmalı');
  });

  await test('A uyarı: otomatik stok nakit bulamayınca ayrı uyarı ve arayüzde Sustur düğmesi', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); const b = st.branches[0]; G.act(st, 'toggle', b.id, 'autoStock'); b.avgProfit = -1; b.stock = 0; st.cash = 0; G.days(1); });
    const al = await page.evaluate(() => G.alertsOf(G.st).map(x => x.k));
    assert.ok(al.includes('autoOut'), JSON.stringify(al));
    assert.ok(await page.isVisible('#tip [data-a="muteAlert"]'));
    assert.match(await page.textContent('#tip'), /otomatik stok için kasada nakit yok/);
    await page.click('#tip [data-a="muteAlert"]');
    assert.ok(!(await page.textContent('#tip')).includes('otomatik stok için kasada nakit yok'));
  });

  await test('A kayıt: eski kayıtta bozuk şube şablonu, susturma listesi ve silinmiş kart güvenle aktarılır', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); G.days(2);
      const s = JSON.parse(JSON.stringify(G.st));
      delete s.alertMute; s.sectors.bufe.tpl = 'bozuk'; s.sectors.kafe.tpl = [1, 0, 1]; s.pending = { id: 'yok-artik', day: 1, deadline: 3, secs: ['bufe'], scale: 1e4 };
      const m = G.migrate(s);
      const live = G.createState(5); G.act(live, 'enter', 'bufe'); live.pending = { id: 'yok-artik', day: 0, deadline: 1, secs: ['bufe'], scale: 1e4 };
      let err = null; try { G.simDay(live); G.simDay(live); } catch (e) { err = e.message; }
      return { mute: m.alertMute, tb: m.sectors.bufe.tpl, tk: m.sectors.kafe.tpl, p: m.pending, v: m.v, err, lp: live.pending };
    });
    assert.deepEqual(r.mute, {}); assert.equal(r.tb, null); assert.deepEqual(r.tk, [true, false, true]);
    assert.equal(r.p, null); assert.equal(r.err, null); assert.equal(r.lp, null); assert.equal(r.v, 20);
  });

  // ---- v24 Aşama B: finans ekranı ----
  await test('B finans: kredi kullanılamıyorsa nedeni gösterilir (esnaf kredisi sürüyor, 3 kredi, kayyum, düşük limit)', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); G.days(3);
      const open0 = G.creditBlockers(st).length;
      const ok = G.act(st, 'loan', G.starterLoan(st), 1, false);
      const b1 = G.creditBlockers(st).join(' ');
      st.rankIdx = 1; st.peak = 1e6; st.cash = 5e6; // banka açık
      const lim = () => G.loanLimit(st);
      G.act(st, 'loan', 20e3, 0); G.act(st, 'loan', 20e3, 0);
      const b2 = G.creditBlockers(st).join(' ');
      st.loans = []; st.cash = -1e9; const b3 = G.creditBlockers(st).join(' ');
      st.cash = 1e5; st.restructuringDays = 10; const b4 = G.creditBlockers(st).join(' '); st.restructuringDays = 0;
      return { open0, ok, b1, b2, b3, b4, curRank: G.curRank(st) };
    });
    assert.equal(r.open0, 0, 'başta esnaf kredisi çekilebilmeli'); assert.equal(r.ok, true);
    assert.match(r.b1, /Esnaf kredin sürüyor/);
    assert.match(r.b2, /en fazla 3 kredi/);
    assert.match(r.b3, /Kredi limitin .*eksi kasa/);
    assert.match(r.b4, /Kayyum/);
    // arayüz: esnaf kredisi sürerken Finans açılınca neden görünür ve düğme kapalı
    await page.evaluate(() => { const st = G.st; st.rankIdx = 0; st.peak = 300e3; st.cash = 40e3; st.loans = [{ id: 99, amount: 50e3, left: 57e3, daily: 633, days: 90, missed: 0, day: 0, p: 50e3, r: 0.14 }]; st.unlockedTabs.finance = true; G.days(0); });
    assert.equal(await page.evaluate(() => G.curRank(G.st)), 0, 'banka kapalı olmalı');
    await page.click('[data-tab="finance"]');
    assert.match(await page.textContent('[data-blockers]'), /Esnaf kredin sürüyor/);
    assert.ok(await page.isDisabled('[data-a="starterLoan"]'));
    assert.ok(await page.isVisible('#cashCard'));
  });

  await test('B finans: borç, faiz ve geri ödeme hesapları teklif, kredi, takvim ve erken kapatmada tutarlı', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); G.days(10);
      st.rankIdx = 1; st.peak = 1e6; st.cash = 2e6;
      const Q = G.loanQuote(st, 100e3, 1, false);
      const r1 = G.act(st, 'loan', 100e3, 1, false); const l = st.loans[0];
      const cal = G.payCalendar(st, 30), loanRow = cal.find(x => x.kind === 'loan'), taxRow = cal.find(x => x.kind === 'tax');
      const day0 = st.day, left0 = l.left; G.days(5);
      const paid = left0 - l.left, prin = l.p;
      const payoff = Math.round(prin * 1.01), c0 = st.cash; G.act(st, 'repay', l.id);
      return { Q, r1, lAmount: l.amount, lLeft0: left0, lDaily: l.daily, lr: l.r, loanRow, taxDay: taxRow && taxRow.day, day0, paid, prin, payoff, spent: c0 - st.cash, loans: st.loans.length };
    });
    assert.equal(r.r1, true);
    assert.ok(Math.abs(r.Q.total - 100e3 * (1 + r.Q.rate)) < 1e-6); assert.ok(Math.abs(r.Q.daily - r.Q.total / 90) < 1e-6);
    assert.ok(Math.abs(r.Q.interest - (r.Q.total - 100e3)) < 1e-6);
    assert.ok(Math.abs(r.lLeft0 - r.Q.total) < 1e-6 && Math.abs(r.lr - r.Q.rate) < 1e-12, 'çekilen kredi teklifle aynı olmalı');
    assert.ok(['low', 'mid', 'high'].includes(r.Q.risk));
    assert.ok(Math.abs(r.loanRow.amt - r.lDaily * 30) < 1, 'takvim 30 günlük taksiti göstermeli');
    assert.equal(r.taxDay, Math.ceil((r.day0 + 1) / 30) * 30);
    assert.ok(Math.abs(r.paid - r.lDaily * 5) < 1, '5 günde 5 taksit ödenmeli');
    assert.ok(r.prin < 100e3 && r.prin > 90e3, 'anapara taksitlerle azalmalı: ' + r.prin);
    assert.equal(r.spent, r.payoff); assert.equal(r.loans, 0);
  });

  await test('B finans: nakit durumu, dayanma süresi ve borçsuz seçenekler (sermaye artırımı arayüzden)', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); G.days(12); st.personalWealth = 80e3; st.unlockedTabs.finance = true; G.days(0); });
    const F = await page.evaluate(() => G.cashStatus(G.st));
    assert.equal(F.days, 12); assert.ok(Number.isFinite(F.profitDay) && Number.isFinite(F.flowDay));
    await page.click('[data-tab="finance"]');
    assert.ok(await page.isVisible('#altFin [data-alt="inject"]'));
    assert.match(await page.textContent('[data-advice]'), /Büfe|zarar|Kasa/);
    const c0 = await page.evaluate(() => G.st.cash);
    await page.click('#altFin [data-a="inject"][data-f="1"]');
    const r = await page.evaluate(() => ({ c: G.st.cash, pw: G.st.personalWealth }));
    assert.equal(r.pw, 0); assert.ok(Math.abs(r.c - c0 - 80e3) < 1);
    // zarar eden ve kasası eriyen şirkette dayanma süresi sınırlı görünür
    const run = await page.evaluate(() => { const st = G.st; st.hist = Array.from({ length: 30 }, (_, i) => ({ day: i, profit: -1000, c: 50e3 - 1000 * i, i: 0 })); st.cash = 20e3; return G.cashStatus(st); });
    assert.ok(run.flowDay < 0 && run.runway > 0 && run.runway < 40, JSON.stringify(run));
  });

  // ---- v24 Aşama D: sektöre özgü kararlar ----
  await test('D sektör kolları: seçim ücretli, etkisi şubelere işler, varsayılan eski davranışla aynı, eski kayıt temizlenir', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; st.cash = 10e6; st.rankIdx = 1; st.peak = 1e6;
      const base = { d: G.demandAt(st, { sec: 'bufe', lvl: 1, pop: 1, reg: 'mahalle', cashiers: 1, born: -100 }, G.SEC.bufe.P) };
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe'); const b = st.branches[0];
      const free0 = G.leverFee(st, 'bufe'), c0 = st.cash, d0 = G.demandAt(st, b, b.price), rent0 = G.lvMul(st, 'bufe', 'rent');
      const ok = G.act(st, 'setLever', 'bufe', 'konum', 1);
      const paid = c0 - st.cash, d1 = G.demandAt(st, b, b.price), rent1 = G.lvMul(st, 'bufe', 'rent');
      G.act(st, 'setLever', 'bufe', 'konum', 2); const cap = b.lvCap;
      G.act(st, 'open', 'bufe'); const capNew = st.branches.at(-1).lvCap;
      const bad = G.act(st, 'setLever', 'bufe', 'yok', 0);
      // restoran: fine dining kapasiteyi düşürür, fiyat duyarlılığını azaltır
      G.act(st, 'enter', 'restoran'); const r0 = st.branches.at(-1); const capR0 = G.capacity(r0); G.act(st, 'setLever', 'restoran', 'servis', 2); const capR1 = G.capacity(r0);
      const s = JSON.parse(JSON.stringify(st)); s.sectors.bufe.lv = { konum: 9, yok: 1 }; s.sectors.kafe.lv = 'bozuk'; const m = G.migrate(s);
      return { free0, ok, paid, up: d1 / d0, rent0, rent1, cap, capNew, bad, capRatio: capR1 / capR0, mb: m.sectors.bufe.lv, mk: m.sectors.kafe.lv, mcap: m.branches[0].lvCap };
    });
    assert.equal(r.ok, true);
    assert.ok(Math.abs(r.paid - r.free0) < 1 && r.paid > 0, 'geçiş bedeli alınmalı');
    assert.ok(Math.abs(r.up - 1.28) < 0.01, 'cadde talebi +%28: ' + r.up);
    assert.equal(r.rent0, 1); assert.equal(r.rent1, 3.5);
    assert.equal(r.cap, 1.2); assert.equal(r.capNew, 1.2, 'yeni şube kolun kapasitesiyle açılmalı');
    assert.match(r.bad, /Geçersiz/);
    assert.ok(Math.abs(r.capRatio - 0.6) < 1e-9);
    assert.deepEqual(r.mb, {}); assert.deepEqual(r.mk, {}); assert.equal(r.mcap, undefined, 'geçersiz kol temizlenince kapasite çarpanı kalkmalı');
    // arayüz: 2+ şubede kart görünür, dokununca seçilir
    await page.click('[data-tab="sectors"]'); await page.click('[data-open="bufe"]');
    assert.ok(await page.isVisible('#levers'));
    await page.click('[data-a="setLever"][data-k="konum"][data-i="0"]');
    assert.equal(await page.evaluate(() => G.st.sectors.bufe.lv.konum), 0);
  });

  await test('D sektör kolları: her seçenek bir oyun tarzında öne çıkar, hiçbiri tam otomatikte %30\'dan fazla baskın değil', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const out = {};
      for (const sec of Object.keys(G.SEC_LEVERS)) for (const L of G.SEC_LEVERS[sec]) {
        const ps = L.opts.map((o, i) => { let sum = 0; for (const seed of [3, 11]) {
          const st = G.createState(seed); st.cash = G.SEC[sec].C * 5; st.rankIdx = 6; st.nextCard = 1e9; st.nextEvent = 1e9;
          st.settings.autoStock = st.settings.autoPrice = st.settings.autoStaff = true;
          G.act(st, 'enter', sec); G.act(st, 'setLever', sec, L.id, i); const b = st.branches[0];
          for (let d = 1; d <= 120; d++) { G.simDay(st); if (d > 60) sum += b.last.profit; } } return sum / 120; });
        const def = ps[L.def || 0]; out[sec + '.' + L.id] = ps.map(p => +(p / def).toFixed(2));
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) for (const x of v) assert.ok(x > 0.7 && x < 1.3, k + ' ' + JSON.stringify(v));
  });

  await test('Sektör farkı: 16 sektörün hepsinde strateji kararı, sektör kartı ve sektör olayı var; kartlar yalnızca o sektöre sahipken gelir', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const ids = G.SECTORS.map(s => s.id), out = { noLever: [], noCard: [], noEvent: [], badKey: [], unsafeDef: [], leak: [] };
      const keys = new Set(['demand', 'unit', 'rent', 'wage', 'spoil', 'vol', 'cap', 'E', 'popT']);
      for (const id of ids) {
        if (!G.SEC_LEVERS[id]) out.noLever.push(id);
        else for (const L of G.SEC_LEVERS[id]) for (const o of L.opts) for (const k in o.fx) if (!keys.has(k)) out.badKey.push(id + '.' + o.id + '.' + k);
        if (!G.CARDS.some(c => c.sector === id)) out.noCard.push(id);
        if (!G.EVENTS.some(e => e.secs && e.secs.includes(id))) out.noEvent.push(id);
      }
      for (const c of G.CARDS) { const d = c.opts[c.def]; if (d.risky || (d.fx && d.fx.hearts) || (d.risk && d.risk.bad.hearts)) out.unsafeDef.push(c.id); }
      // yalnızca büfesi olan oyuncuya başka sektörün kartı gelmez; büfe kartının etkisi büfeye uygulanır
      const st = G.createState(5); G.act(st, 'enter', 'bufe'); st.day = 40;
      const pool = G.CARDS.filter(c => c.sector && c.when(st)).map(c => c.id);
      const sectorOf = (id) => (G.CARDS.find(c => c.id === id) || {}).sector;
      for (let i = 0; i < 60; i++) { st.pending = null; st.lastCard = null; G.spawnCard(st, null); if (sectorOf(st.lastCard) && sectorOf(st.lastCard) !== 'bufe') out.leak.push(st.lastCard); }
      st.pending = null; st.autoPolicies.crisis = 'manual'; G.spawnCard(st, 'bufe_mac'); const secs = st.pending && st.pending.secs;
      return Object.assign(out, { pool, secs });
    });
    for (const k of ['noLever', 'noCard', 'noEvent', 'badKey', 'unsafeDef', 'leak']) assert.deepEqual(r[k], [], k + ': ' + JSON.stringify(r[k]));
    assert.deepEqual(r.pool, ['bufe_mac']); assert.deepEqual(r.secs, ['bufe']);
  });

  await test('Sektör mekanikleri: müdavim fiyata, raf tazeliği stok fazlasına, araç yaşı bekletmeye, filo yıpranması kullanıma tepki verir; eylemler ve tedarik kesintisi', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const mk = (sec) => { const st = G.createState(9); st.cash = G.SEC[sec].C * 20; st.rankIdx = 6; st.nextCard = 1e9; st.nextEvent = 1e9; G.act(st, 'enter', sec); const b = st.branches[0]; b.cashiers = 3; return { st, b }; };
      const out = {};
      // kafe: ucuz fiyat müdavim kazandırır, pahalı fiyat kaybettirir
      { const a = mk('kafe'), c = mk('kafe'); a.b.price = G.SEC.kafe.P * 0.95; c.b.price = G.SEC.kafe.P * 1.4;
        for (let d = 0; d < 60; d++) { for (const x of [a, c]) { x.b.stock = 1e6; G.simDay(x.st); } }
        out.kafe = [a.b.mx.l, c.b.mx.l]; const l0 = c.b.mx.l, cash0 = c.st.cash; out.kafeAct = G.act(c.st, 'mech', c.b.id); out.kafeUp = c.b.mx.l - l0; out.kafePaid = cash0 - c.st.cash; }
      // market: 20 günlük stok rafı bayatlatır ve fireyi artırır; reyon tazeleme düzeltir
      { const m = mk('market'); for (let d = 0; d < 10; d++) G.simDay(m.st); m.b.stock = m.b.avgSales * 20;
        for (let d = 0; d < 6; d++) G.simDay(m.st); out.fresh = m.b.mx.f; out.need = G.mechNeed(m.st, m.b); out.mAct = G.act(m.st, 'mech', m.b.id); out.fresh2 = m.b.mx.f; }
      // galeri: bekleyen araç yaşlanır ve satışı düşürür; toptancıya verince yaş yarıya iner, nakit girer
      { const g = mk('galeri'); g.b.stock = G.SEC.galeri.D * 200; for (let d = 0; d < 90; d++) G.simDay(g.st); out.age = g.b.mx.a; out.gDem = G.mechDemand(g.b);
        const c0 = g.st.cash, s0 = g.b.stock; out.gAct = G.act(g.st, 'mech', g.b.id); out.age2 = g.b.mx.a; out.gCash = g.st.cash - c0; out.gVal = (s0 - g.b.stock) * G.unitCost(g.st, 'galeri'); }
      // lojistik: elle yönetilen yoğun şubede yıpranma birikir, kapasite düşer; bakım sıfırlar. Kadro otomasyonu açıksa müdür kendisi yapar
      { const l = mk('lojistik'); l.b.cashiers = 1; for (let d = 0; d < 120; d++) { l.b.stock = 1e9; G.simDay(l.st); } out.wear = l.b.mx.w; out.capM = G.mechCap(l.b);
        out.lAct = G.act(l.st, 'mech', l.b.id); out.wear2 = l.b.mx.w;
        const a = mk('lojistik'); a.b.cashiers = 1; a.b.autoStaff = true; let mx = 0; for (let d = 0; d < 200; d++) { a.b.stock = 1e9; G.simDay(a.st); mx = Math.max(mx, a.b.mx.w); } out.autoMax = mx; out.autoDid = a.b.mxAuto > 0; }
      // tedarik: gıda üretimi stoksuz kalınca market iç tedariki kesilir ve haber verilir
      { const st = G.createState(4); st.cash = 50e6; st.rankIdx = 6; st.nextCard = 1e9; st.nextEvent = 1e9; G.act(st, 'enter', 'market'); G.act(st, 'enter', 'gidauretim');
        for (const b of st.branches) b.stock = 1e7; for (let d = 0; d < 5; d++) G.simDay(st); const cov1 = G.supplyFlow(st, 'gidauretim').cov;
        const f = st.branches.find(b => b.sec === 'gidauretim'); f.stock = 0; G.simDay(st); G.simDay(st); const fl = G.supplyFlow(st, 'gidauretim');
        out.sup = { cov1, cov2: fl.cov, dry: fl.dry, logged: st.log.some(x => /stoksuz kaldı/.test(x.text || x.t || x)) }; }
      return out;
    });
    assert.ok(r.kafe[0] > 0.6 && r.kafe[1] < 0.2, 'müdavim ' + JSON.stringify(r.kafe));
    assert.equal(r.kafeAct, true); assert.ok(Math.abs(r.kafeUp - 0.15) < 1e-9 && r.kafePaid > 0);
    assert.ok(r.fresh < 0.8 && r.need, 'raf tazeliği ' + r.fresh); assert.equal(r.mAct, true); assert.equal(r.fresh2, 1);
    assert.ok(r.age > 60 && r.gDem < 0.9, 'araç yaşı ' + r.age + ' ' + r.gDem); assert.equal(r.gAct, true);
    assert.ok(Math.abs(r.age2 - r.age / 2) < 1e-6); assert.ok(Math.abs(r.gCash - r.gVal * 0.85) / r.gVal < 1e-6);
    assert.ok(r.wear > 0.5 && r.capM < 0.85, 'yıpranma ' + r.wear); assert.equal(r.lAct, true); assert.equal(r.wear2, 0);
    assert.ok(r.autoDid && r.autoMax < 0.56, 'müdür bakımı ' + r.autoMax);
    assert.ok(r.sup.cov1 > 0.9 && r.sup.cov2 < 0.1 && r.sup.dry === 1 && r.sup.logged, JSON.stringify(r.sup));
    // arayüz: şube kartında gösterge ve düğme
    await page.evaluate(() => { const st = G.st; st.cash = 5e6; G.act(st, 'enter', 'kafe'); G.days(2); });
    await page.click('[data-tab="sectors"]'); await page.click('[data-open="kafe"]');
    assert.ok(await page.isVisible('#mechCard')); assert.ok(await page.isVisible('[data-mx]'));
    const l0 = await page.evaluate(() => G.st.branches[0].mx.l);
    await page.click('[data-a="mech"]');
    assert.ok(await page.evaluate((l0) => G.st.branches[0].mx.l > l0, l0));
  });

  await test('Sektör mekanikleri: 16 sektörün hepsinde canlı gösterge; kötü koşulda eylem gerekir, eylem göstergeyi düzeltir, motor çarpanları sınırlı', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const out = { missing: [], noNeed: [], badAct: [], noFix: [], range: [], info: [] };
      const worst = { d: 150, cap: 100, sold: 50, load: 1.5, util: 1, out: 0.5, q: 0.33, pr: 1.6 };
      for (const s of G.SECTORS) {
        const M = G.MECH[s.id]; if (!M) { out.missing.push(s.id); continue; }
        const st = G.createState(21); st.cash = s.C * 10; st.rankIdx = 6; st.nextCard = 1e9; st.nextEvent = 1e9; G.act(st, 'enter', s.id);
        const b = st.branches[0]; b.mx = M.init(); b.stock = 10 * (b.avgSales || 1); b.avgSales = b.avgSales || 1;
        for (let d = 0; d < 300 && !M.need(b.mx); d++) { st.day++; if (s.id === 'market') b.stock = b.avgSales * 12; M.tick(st, b, b.mx, worst); }
        if (s.id === 'galeri') b.mx.a = 100; // stok yaşı yalnızca bekleyen stokla artar
        if (!M.need(b.mx)) { out.noNeed.push(s.id); continue; }
        const g0 = M.good(b.mx), k0 = b.mx.k || 0;
        const res = G.act(st, 'mech', b.id); if (res !== true) { out.badAct.push(s.id + ': ' + res); continue; }
        if (!(M.good(b.mx) > g0 || (b.mx.k || 0) > k0)) out.noFix.push(s.id);
        for (let i = 0; i < 2; i++) { const mm = i ? M.def : b.mx; const dm = M.dem ? M.dem(mm) : 1, cp = M.cap ? M.cap(mm) : 1, un = M.unit ? M.unit(mm) : 1;
          if (!(dm >= 0.75 && dm <= 1.2 && cp >= 0.2 && cp <= 1.6 && un >= 1 && un <= 1.35)) out.range.push(s.id + ' ' + [dm, cp, un].join('/')); }
        const inf = G.mechInfo(st, b); if (!inf || !(inf.v >= 0 && inf.v <= 1) || !inf.val || !inf.fx) out.info.push(s.id);
      }
      return out;
    });
    for (const k in r) assert.deepEqual(r[k], [], k + ': ' + JSON.stringify(r[k]));
  });

  // ---- v24 Aşama E: ilk 200 gün, sonuçların görünmesi, bildirimler ----
  await test('E kadro: kuyruktaki şubede kaçan kâr gösterilir, rehber adımı ancak kuyruk çözülünce geçer', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); const b = st.branches[0]; st.tut.got = { open: 1, look: 1, stock: 1, price: 1 };
      G.days(6); for (let i = 0; i < 4; i++) G.act(st, 'stock', b.id, 5);
      const lp = G.lostProfit(st, b), step1 = G.tutStep(st).id, al = G.alertsOf(st).find(x => x.k === 'queue');
      G.act(st, 'staff', b.id, -1); G.act(st, 'staff', b.id, 1); const stepAfterNoop = G.tutStep(st).id; // ekip − / + ile adım geçilmez
      while (b.cashiers < 4 && G.lostProfit(st, b) > 0) { G.act(st, 'staff', b.id, 1); G.days(1); }
      return { lp, step1, al: al && al.text, stepAfterNoop, step2: G.tutStep(st) && G.tutStep(st).id, lp2: G.lostProfit(st, b) };
    });
    assert.ok(r.lp > 0, 'tek ekipli büfede kuyruk olmalı');
    assert.equal(r.step1, 'staff'); assert.match(r.al, /kâr kaçıyor/);
    assert.equal(r.stepAfterNoop, 'staff', 'ekip sayısı değişmeden adım geçmemeli');
    assert.notEqual(r.step2, 'staff');
    await page.click('[data-tab="sectors"]'); await page.click('[data-open="bufe"]');
    if (r.lp2 > 0) assert.ok(await page.isVisible('[data-lost]'));
  });

  await test('E kart sonucu: karar sonrası nakit, itibar ve etkiler tek satırda; eksik kart verisi hata vermez', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); G.days(3);
      const res = [];
      for (const c of G.CARDS.slice(0, 12)) for (let i = 0; i < c.opts.length; i++) {
        st.pending = { id: c.id, day: st.day, deadline: st.day + 6, secs: ['bufe'], scale: 1e4 };
        const ok = G.act(st, 'decide', i); res.push({ ok, out: st.lastOutcome, log: st.log[0].text });
        if (st.over) break;
      }
      st.pending = { id: 'olmayan', day: st.day, deadline: st.day + 6, secs: ['bufe'], scale: 1e4 };
      const bad = G.act(st, 'decide', 0);
      return { res: res.slice(0, 20), bad };
    });
    for (const x of r.res) { assert.equal(x.ok, true); assert.match(x.log, /^↳ Sonuç: /); assert.ok(Array.isArray(x.out.parts)); }
    assert.ok(r.res.some(x => x.out.parts.length > 0), 'en az bir kartın görünür sonucu olmalı');
    assert.equal(typeof r.bad, 'string');
  });

  await test('E hedef ve bildirim: sekmeler açıldıktan sonra sıradaki rütbe hedefi görünür; arka plan kayıtları bildirim yağdırmaz', async () => {
    await fresh('&auto');
    await page.evaluate(() => { G.setSpeed(0); const st = G.st; G.act(st, 'enter', 'bufe'); st.tut.off = true; st.unlockedTabs.finance = st.unlockedTabs.holding = true; st.cash = 2e6; G.days(1); });
    await page.click('[data-tab="sectors"]');
    assert.match(await page.textContent('.card.goal'), /Sıradaki hedef: .* ol \(/);
    const t = await page.evaluate(() => {
      const box = document.getElementById('toasts'); box.innerHTML = '';
      G.onLog('🧾 Kurumlar vergisi tahakkuk etti', ''); const neutral = box.children.length;
      G.onLog('📦 Büfe #1 stoğu azaldı', 'bad'); G.onLog('📦 Büfe #1 stoğu azaldı', 'bad'); const dup = box.children.length;
      return { neutral, dup };
    });
    assert.equal(t.neutral, 0, 'nötr arka plan kaydı bildirim olmamalı');
    assert.equal(t.dup, 1, 'aynı uyarı üst üste iki kez çıkmamalı');
  });

  // ---- v24 Aşama C: yerel doygunluk ve borç riski ----
  await test('C: aynı bölgedeki şubeler talebi paylaşır, başka bölgedeki şube etkilemez', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(9); st.cash = 1e8; st.nextCard = 1e9;
      G.act(st, 'enter', 'bufe'); const b = st.branches[0];
      const d1 = G.demandAt(st, b, b.price);
      for (let i = 0; i < 3; i++) G.act(st, 'open', 'bufe');
      const d4 = G.demandAt(st, b, b.price), n4 = G.satCount(st, 'bufe', b.reg);
      st.regions.leaders.mahalle = 1; st.rankIdx = 2; G.act(st, 'setRegion', 'ilce'); G.act(st, 'open', 'bufe');
      const dOther = G.demandAt(st, b, b.price), nb = st.branches[st.branches.length - 1];
      return { d1, d4, n4, dOther, regNew: nb.reg, satNew: G.satMul(st, nb), gainMah: G.satGain(st, 'bufe', 'mahalle'), m4: G.satMulN('mahalle', 4), i4: G.satMulN('istanbul', 4) };
    });
    assert.equal(r.n4, 4);
    assert.ok(Math.abs(r.d4 / r.d1 - r.m4) < 1e-9, 'dört şubede ilk şubenin talebi doygunluk katsayısı kadar düşer: ' + r.d4 / r.d1);
    assert.ok(r.m4 < 0.75 && r.m4 > 0.6, 'Mahalle 4 şube: ' + r.m4);
    assert.ok(r.i4 > r.m4, 'büyük bölgede doygunluk daha yavaş');
    assert.equal(r.regNew, 'ilce'); assert.equal(r.satNew, 1, 'yeni bölgedeki ilk şube doygun değil');
    assert.ok(Math.abs(r.dOther - r.d4) < 1e-9, 'başka bölgedeki şube Mahalle talebini değiştirmez');
    assert.ok(r.gainMah > 0 && r.gainMah < 1, 'ek şube tek şubeden az talep getirir');
  });

  await test('C: doygunluk sektör ekranında ve şube kartında görünür, direktör doymuş bölgeye açmaz', async () => {
    await fresh();
    await page.click('#btnNew');
    const r = await page.evaluate(() => {
      const st = G.st; st.cash = 1e8; st.nextCard = 1e9;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 3; i++) G.act(st, 'open', 'bufe');
      G.days(1);
      const s2 = G.createState(3); s2.cash = 1e9; s2.nextCard = 1e9; G.act(s2, 'enter', 'kafe');
      const reg1 = G.directorRegion(s2, 'kafe');
      for (let i = 0; i < 5; i++) G.act(s2, 'open', 'kafe');
      return { reg1, reg6: G.directorRegion(s2, 'kafe'), gain6: G.satGain(s2, 'kafe', 'mahalle') };
    });
    await page.click('[data-open="bufe"]');
    await page.waitForSelector('[data-sat]');
    const t = await page.textContent('[data-sat]');
    assert.ok(/4 Büfe şuben var/.test(t) && /%\d+/.test(t), t);
    assert.ok(await page.locator('[data-satb]').count() >= 1, 'şube kartı doygunluğu gösterir');
    assert.equal(r.reg1, 'mahalle');
    assert.ok(r.gain6 < 0.3); assert.equal(r.reg6, null, 'tek açık bölge doyunca direktör şube açmaz');
  });

  await test('C: borç oranı yükseldikçe kredi faizi artar ve teklifte görünür', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(4); st.cash = 3e6; st.nextCard = 1e9; st.rankIdx = 1;
      G.act(st, 'enter', 'bufe');
      const q0 = G.loanQuote(st, 100e3, 1), lim = G.loanLimit(st), q1 = G.loanQuote(st, Math.floor(lim), 1);
      return { p0: q0.prem, r0: q0.rate, p1: q1.prem, r1: q1.rate, lev1: q1.lev, lim };
    });
    assert.equal(r.p0, 1, 'düşük borçta prim yok');
    assert.ok(r.lev1 > 0.25 && r.p1 > 1.1, 'limitin tamamında prim: ' + JSON.stringify(r));
    assert.ok(Math.abs(r.r1 / r.r0 - r.p1) < 1e-9, 'faiz primle çarpılır');
  });

  await test('C: kâr taksitleri karşılamazsa banka uyarır, kredi kapanır, sürerse ❤ gider, düzelince sıfırlanır', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(6); st.cash = 5e5; st.nextCard = 1e9; st.rankIdx = 1;
      G.act(st, 'enter', 'bufe'); st.cash = 5e5; // kasa 60 günlük taksitten (1,2 Mn) az
      st.loans.push({ id: 99, amount: 1e6, left: 1.2e6, daily: 20e3, days: 60, missed: 0, day: 0, p: 1e6, r: 0.2 });
      st.hist = Array.from({ length: 30 }, (_, i) => ({ day: i, profit: 5e3, i: 0, nw: 0, c: 5e6 }));
      const cov = G.coverage(st), h0 = st.hearts;
      for (let i = 0; i < G.COV_WARN; i++) G.covTick(st);
      const warn = st.cov, blk = G.creditBlockers(st).some(x => /izlemeye/.test(x)), refused = G.act(st, 'loan', 20e3, 0);
      for (let i = G.COV_WARN; i < G.COV_HEART; i++) G.covTick(st);
      const hLost = h0 - st.hearts, after = st.cov;
      st.hist = st.hist.map(x => Object.assign({}, x, { profit: 50e3 })); G.covTick(st);
      const reset = st.cov; st.cov = 15; st.hist = st.hist.map(x => Object.assign({}, x, { profit: 5e3 })); st.cash = 2e6; G.covTick(st);
      return { cashReset: st.cov, cov, warn, blk, refused, hLost, after, reset, blk2: G.creditBlockers(st).some(x => /izlemeye/.test(x)) };
    });
    assert.ok(Math.abs(r.cov - 0.25) < 1e-9, 'karşılama = 5 bin / 20 bin');
    assert.equal(r.warn, 10); assert.ok(r.blk, 'engel listesinde neden yazar');
    assert.equal(typeof r.refused, 'string', 'uyarı sürerken kredi verilmez');
    assert.equal(r.hLost, 1, '30 günde bir ❤ gider'); assert.equal(r.after, 10, 'sayaç uyarı seviyesine döner');
    assert.equal(r.reset, 0); assert.ok(!r.blk2, 'kâr düzelince engel kalkar');
    assert.equal(r.cashReset, 0, 'kasa 60 günlük taksiti karşılıyorsa banka uyarmaz');
  });

  await test('C: nakit kartı borç karşılama oranını gösterir, eski kayıtta cov alanı yoksa 0 olur', async () => {
    await fresh();
    await page.click('#btnNew');
    await page.evaluate(() => { const st = G.st; st.unlockedTabs.finance = true; st.rankIdx = 1; st.cash = 2e6; G.act(st, 'enter', 'bufe'); G.days(3); G.act(st, 'loan', 100e3, 1); G.days(2); });
    await page.click('[data-tab="finance"]');
    await page.waitForSelector('[data-cov]');
    assert.ok(/x/.test(await page.textContent('[data-cov]')));
    const m = await page.evaluate(() => { const s = JSON.parse(JSON.stringify(G.st)); delete s.cov; s.cov = undefined; const o = G.migrate(s); return (o || s).cov; });
    assert.equal(m, 0);
  });

  await test('v25 vergi sonrası: elle stoklanan kârlı şube de tedarikçi vadesiyle stok alır, zarar eden alamaz; vergi öncesi uyarı', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const o = {};
      const s = G.createState(301); s.cash = 5e6; s.nextCard = 1e9; s.nextEvent = 1e9; G.act(s, 'enter', 'kafe'); G.act(s, 'open', 'kafe');
      for (const b of s.branches) { b.autoStock = b.autoPrice = b.autoStaff = false; }
      for (let i = 0; i < 20; i++) { for (const b of s.branches) if (b.stock < b.avgSales * 2) G.act(s, 'stock', b.id); G.simDay(s); }
      const [a, z] = s.branches; z.avgProfit = -500; // ikinci şube zarar ediyor
      s.cash = -50e3; a.stock = 0; z.stock = 0;
      const line = G.supplierLine(s), floor = G.supplierFloor(s);
      o.line = line > 0; o.single = G.act(s, 'stock', a.id, 3); o.aStock = a.stock > 0; o.cashAfter = s.cash;
      o.floorOk = s.cash >= floor - 1;
      o.loser = G.act(s, 'stock', z.id, 3); o.zStock = z.stock;
      // aynı gün tekrar tekrar sipariş vadeyi büyütmez
      a.stock = 0; G.act(s, 'stock', a.id, 14); a.stock = 0; G.act(s, 'stock', a.id, 14); o.dayFloor = s.cash >= floor - 1;
      // toplu sipariş de vadeyi kullanır
      const t = G.createState(302); t.cash = 5e6; t.nextCard = 1e9; t.nextEvent = 1e9; G.act(t, 'enter', 'kafe'); G.act(t, 'open', 'kafe');
      for (const b of t.branches) { b.autoStock = b.autoPrice = b.autoStaff = false; }
      for (let i = 0; i < 20; i++) { G.act(t, 'stockAll', 'kafe', 5); G.simDay(t); }
      t.cash = 0; for (const b of t.branches) b.stock = 0;
      o.all = G.act(t, 'stockAll', 'kafe', 5); o.allStock = t.branches.every(b => b.stock > 0); o.allFloor = t.cash >= G.supplierFloor(t) - 1;
      // vergi öncesi uyarı: tahmini vergi kasayı aşıyorsa 5 gün önce
      const v = G.createState(303); v.cash = 1e3; v.taxAcc = 5e6; v.day = 24; v.nextCard = 1e9; v.nextEvent = 1e9; G.simDay(v);
      o.warn = v.log.some(x => /5 gün sonra kurumlar vergisi/.test(x.t || x.text || ''));
      return o;
    });
    assert.ok(r.line, 'kârlı elle stoklu şube vade hattına girer');
    assert.equal(r.single, true); assert.ok(r.aStock, 'eksi kasada elle stok alındı'); assert.ok(r.cashAfter < -50e3);
    assert.ok(r.floorOk && r.dayFloor, 'günlük vade tavanı aşılmaz');
    assert.equal(typeof r.loser, 'string'); assert.equal(r.zStock, 0, 'zarar eden şube vadeyle alamaz');
    assert.equal(r.all, true); assert.ok(r.allStock && r.allFloor, 'toplu sipariş vadeyle tüm kârlı şubeleri besler');
    assert.ok(r.warn, 'vergi öncesi uyarı');
  });

  // v25: müdür stratejisi. Otomasyon oyuncunun seçtiği stratejiyi uygular; fiyat ve hizmet itibarı zamanla değiştirir.
  const stratRun = () => page.evaluate(() => {
    const out = {};
    for (const S of G.STRATS) {
      const st = G.createState(7); st.cash = 1e9; st.nextEvent = 1e9; st.sectors.bufe.entered = true; st.sectors.bufe.strat = S.id;
      const b = { id: st.nextId++, sec: 'bufe', reg: 'mahalle', lvl: 2, pop: 1, cashiers: 1, price: G.basePrice(st, 'bufe'), stock: G.SEC.bufe.D * 5, invested: 1,
        autoStock: true, autoPrice: true, autoStaff: true, avgSales: G.SEC.bufe.D * 0.5, avgProfit: 0, last: { demand: 0, sold: 0, rev: 0, profit: 0 }, born: -99 };
      st.branches.push(b);
      let early = 0, late = 0, sold = 0, minDay = Infinity, outs = 0;
      for (let d = 0; d < 365; d++) {
        G.simDay(st); const L = st.branches[0].last;
        if (d < 30) early += L.profit; else if (d >= 180) { late += L.profit; sold += L.sold; }
        if (d >= 10) minDay = Math.min(minDay, L.profit); if (d >= 10 && L.stockout) outs++;
      }
      const x = st.branches[0];
      out[S.id] = { early: early / 30, late: late / 185, sold: sold / 185, pop: x.pop, pr: x.price / G.refPrice(st, 'bufe'), minDay, outs };
    }
    return out;
  });
  await test('v25 strateji: kısa vadeli kâr ilk ay önde, dengeli uzun vadede önde; pazar payı en çok müşteriyi kazanır', async () => {
    await fresh();
    const r = await stratRun();
    assert.ok(r.kar.early > r.dengeli.early && r.kar.early > r.pay.early && r.kar.early > r.sadakat.early, 'ilk 30 gün: kâr stratejisi önde ' + JSON.stringify(r));
    assert.ok(r.dengeli.late > r.kar.late * 1.03, 'gün 180–365: dengeli kısa vadeli kârı geçer');
    assert.ok(r.sadakat.late > r.kar.late, 'sadakat uzun vadede kısa vadeli kârı geçer');
    assert.ok(r.pay.sold > r.kar.sold * 2 && r.pay.sold > r.dengeli.sold * 1.5, 'pazar payı en çok satışı yapar');
    assert.ok(r.pay.pr <= 1.0001 && r.pay.early > 0 && r.pay.late > 0, 'pazar payı fiyatı piyasanın altında tutar, şube zarara düşmez');
    assert.ok(r.sadakat.pr >= 0.85 - 1e-6 && r.sadakat.pr <= 1.2 + 1e-6 && r.sadakat.outs === 0, 'sadakat fiyat bandında kalır, stok bitmez');
    assert.ok(r.pay.pop > r.dengeli.pop && r.sadakat.pop > r.kar.pop && r.dengeli.pop > r.kar.pop, 'itibar: pazar payı > dengeli > kısa vadeli kâr');
  });

  await test('v25 strateji: fiyat itibarı değiştirir, eylem doğrular, eski kayıtta dengeli başlar, Yardımcı öneri stratejiye uyar', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const st = G.createState(9); st.cash = 1e8; G.act(st, 'enter', 'bufe');
      const fx = [G.popPriceFx(0.8), G.popPriceFx(1), G.popPriceFx(1.4)];
      const bad = G.act(st, 'setStrat', 'bufe', 'yok'), ok = G.act(st, 'setStrat', 'bufe', 'pay');
      const b = st.branches[0], tPay = G.tipPlan(st, b), tKar = G.tipPlan(st, b, 'kar');
      const old = JSON.parse(JSON.stringify(st)); delete old.sectors.bufe.strat; old.sectors.kafe.strat = 'bozuk';
      const m = G.migrate(old) || old;
      const keep = G.migrate(JSON.parse(JSON.stringify(st))) || st;
      return { fx, bad, ok, s: G.stratOf(st, 'bufe'), payP: tPay.p / G.refPrice(st, 'bufe'), karP: tKar.p / G.refPrice(st, 'bufe'), tipS: tPay.s,
        oldS: G.stratOf(m, 'bufe'), oldK: m.sectors.kafe.strat, keepS: keep.sectors.bufe.strat, band: G.stockBand(st, b), def: G.stratOf(G.createState(1), 'kafe') };
    });
    assert.ok(r.fx[0] > 0 && r.fx[1] === 0 && r.fx[2] < 0, 'ucuz fiyat itibarı yükseltir, pahalı düşürür');
    assert.equal(typeof r.bad, 'string'); assert.equal(r.ok, true); assert.equal(r.s, 'pay');
    assert.equal(r.tipS, 'pay'); assert.ok(r.payP <= 1.0001 && r.karP > r.payP, 'öneri stratejinin fiyat bandında');
    assert.equal(r.def, 'dengeli'); assert.equal(r.oldS, 'dengeli'); assert.equal(r.oldK, null); assert.equal(r.keepS, 'pay');
    assert.deepEqual(r.band, [2, 5]);
  });

  await test('v25 strateji: kafe müdürü müdavimleri hesaba katar; kısa vadeli kâr onları eritir, dengeli korur', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const out = {};
      for (const S of ['kar', 'dengeli']) {
        const st = G.createState(7); st.cash = 1e9; st.nextEvent = 1e9; st.sectors.kafe.entered = true; st.sectors.kafe.strat = S;
        st.branches.push({ id: st.nextId++, sec: 'kafe', reg: 'mahalle', lvl: 2, pop: 1, cashiers: 1, price: G.basePrice(st, 'kafe'), stock: G.SEC.kafe.D * 5, invested: 1,
          autoStock: true, autoPrice: true, autoStaff: true, avgSales: G.SEC.kafe.D * 0.5, avgProfit: 0, last: { demand: 0, sold: 0, rev: 0, profit: 0 }, born: -99 });
        let late = 0; for (let d = 0; d < 300; d++) { G.simDay(st); if (d >= 150) late += st.branches[0].last.profit; }
        out[S] = { l: st.branches[0].mx.l, late: late / 150 };
      }
      return out;
    });
    assert.ok(r.dengeli.l > r.kar.l + 0.15, 'dengeli müdür müdavimleri korur ' + JSON.stringify(r));
    assert.ok(r.dengeli.late > r.kar.late, 'uzun vadede dengeli kafe daha kârlı');
  });

  await test('v25 strateji arayüzü: sektör sayfasında seçilir, karşılaştırma ve şube kartında müdür planı görünür', async () => {
    await fresh();
    await page.evaluate(() => { G.newGame(113); G.setSpeed(0); const st = G.st; st.cash = 5e6; st.nextCard = 1e9; G.act(st, 'enter', 'kafe'); G.act(st, 'setMode', 'kafe', 'full'); G.days(3); });
    await page.click('[data-open="kafe"]', { position: { x: 30, y: 20 } });
    assert.ok(await page.isVisible('[data-strat]'));
    assert.equal(await page.locator('[data-a="setStrat"]').count(), 4);
    assert.ok(/uzun vade/.test(await page.textContent('[data-strat]')), 'stratejiler bugün / uzun vade kârıyla karşılaştırılır');
    await page.click('[data-a="setStrat"][data-k="sadakat"]');
    assert.equal(await page.evaluate(() => G.st.sectors.kafe.strat), 'sadakat');
    assert.ok(/Sadakat ve kalite/.test(await page.textContent('[data-mplan]')), 'şube kartı müdürün stratejisini söyler');
    assert.equal(await page.evaluate(() => G.stockBand(G.st, G.st.branches[0])[1]), 7);
  });

  await test('v26 tasarım: dokunulabilir KPI, öncelikli konular şubeye götürür, sektör portföyü ve kategori filtresi', async () => {
    await fresh();
    await page.evaluate(() => { G.newGame(126); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 80e6; st.rankIdx = 3; st.nextCard = 1e9; st.unlockedTabs.holding = st.unlockedTabs.finance = true;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 2; i++) G.act(st, 'open', 'bufe'); G.act(st, 'enter', 'lojistik'); G.act(st, 'setAll', 'autoStock', true); G.days(20);
      const b = st.branches.filter(x => x.sec === 'bufe')[1]; b.autoStock = false; b.stock = 0; G.days(1); });
    await page.click('[data-tab="report"]');
    // dört ana gösterge; Şube ve Toplam borç ana sırada
    const hero = await page.$$eval('.kpiHero .kpi .kl', l => l.map(x => x.textContent));
    assert.deepEqual(hero, ['Toplam şirket değeri', 'Günlük net kâr', 'Şube', 'Toplam borç']);
    assert.equal(await page.locator('.kpiHero button.kpiGo').count(), 4, 'ana göstergeler dokunulabilir');
    assert.ok(await page.isHidden('#tip'), 'Panel\'de uyarılar ayrı şeritte tekrar edilmez');
    // öncelikli konu: stok bitti → ilgili sektöre ve şube kartına gider
    const row = page.locator('.prioRow', { hasText: /stoğu bitti|stok bitti/ }).first();
    assert.ok(await row.isVisible(), 'stok uyarısı öncelikli konularda');
    const bid = await row.locator('.prioGo').getAttribute('data-br');
    await row.locator('.prioGo').click();
    assert.equal(await page.evaluate(() => document.body.dataset.page), 'sectors');
    assert.ok(await page.isVisible('.branchCard[data-branch="' + bid + '"]'), 'ilgili şube kartı görünür');
    assert.match(await page.textContent('#panel'), /Tüm sektörler/);
    // borç göstergesi Finans > Banka'yı açar
    await page.click('[data-tab="report"]'); await page.click('.kpiHero button.kpiGo:nth-child(4)');
    assert.equal(await page.evaluate(() => document.body.dataset.page), 'finance');
    // sektör portföyü: sağlık göstergeleri, canlı gösterge, şube açma; kategori filtresi
    await page.click('[data-tab="sectors"]');
    const pf = await page.evaluate(() => { const c = document.querySelector('.pfCard[data-open="bufe"]'); return { hc: c.querySelectorAll('.hc').length, stok: c.querySelector('.hc:nth-child(2)').className, mech: !!c.querySelector('.pfMech'), open: !!c.querySelector('[data-a="open"][data-sec="bufe"]') }; });
    assert.equal(pf.hc, 4); assert.match(pf.stok, /bad/, 'stok sorunu kırmızı'); assert.ok(pf.mech && pf.open);
    const n0 = await page.evaluate(() => G.st.branches.length);
    await page.click('.pfCard[data-open="bufe"] [data-a="open"]');
    assert.equal(await page.evaluate(() => G.st.branches.length), n0 + 1, 'karttan yeni şube açılır');
    await page.evaluate(() => { const v = document.querySelector('[data-a="back"]'); if (v) v.click(); });
    await page.click('.catChip[data-k="altyapi"]');
    const f = await page.evaluate(() => ({ mine: [...document.querySelectorAll('.pfCard')].map(c => c.dataset.open), anyBufe: !!document.querySelector('.secGrid [data-sec="bufe"], .secGrid [data-open="bufe"]'), tek: !!document.querySelector('[data-a="enter"][data-sec="tekno"]') }));
    assert.deepEqual(f.mine, ['lojistik']); assert.ok(!f.anyBufe && f.tek, 'filtre sahip olunan ve yeni sektörleri süzer ' + JSON.stringify(f));
    await page.click('.catChip[data-k="all"]');
  });

  await test('v26 tasarım: 390 px telefonda Panel ve Sektörler yatay taşmaz, dokunma hedefleri 44 px', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await m.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&nocards&seed=42'); await p.waitForFunction(() => window.G);
    await p.evaluate(() => { G.newGame(7); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 60e6; st.rankIdx = 3; st.unlockedTabs.holding = st.unlockedTabs.finance = true;
      G.act(st, 'enter', 'bufe'); for (let i = 0; i < 4; i++) G.act(st, 'open', 'bufe'); G.act(st, 'enter', 'kafe'); G.act(st, 'enter', 'lojistik'); G.days(20); });
    for (const t of ['report', 'sectors']) {
      await p.click('[data-tab="' + t + '"]');
      const r = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth,
        small: [...document.querySelectorAll('.kpiGo,.prioGo,.catChip,.pfAct .btn')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).length }));
      assert.ok(r.ov <= 0, t + ' yatay taşma ' + r.ov); assert.equal(r.small, 0, t + ': 44 px altında dokunma hedefi');
    }
    await p.click('[data-tab="report"]');
    const o = await p.evaluate(() => ({ term: document.querySelector('.term').getBoundingClientRect().top, prio: document.querySelector('.prio').getBoundingClientRect().top, fc: document.querySelector('.fc').getBoundingClientRect().top, city: getComputedStyle(document.getElementById('cityWrap')).display }));
    assert.ok(o.term < o.prio && o.prio < o.fc, 'telefonda göstergeler, sonra öncelikler, sonra grafikler'); assert.equal(o.city, 'none');
    await m.close();
  });

  await test('v26 tasarım 2: karar penceresinde odak içeride kalır, kapanınca geri döner; Boşluk seçenek seçmez', async () => {
    await cards('&auto');
    await page.evaluate(() => { G.setSpeed(0); G.act(G.st, 'enter', 'bufe'); });
    await page.focus('[data-tab="report"]');
    await page.evaluate(() => { for (let i = 0; i < 40 && !G.st.pending; i++) G.days(1); });
    assert.ok(await page.isVisible('#cardModal'));
    await page.waitForFunction(() => document.getElementById('cardModal').contains(document.activeElement));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'cardModal', 'odak düğmeye değil pencereye');
    await page.keyboard.press('Space');
    assert.ok(await page.evaluate(() => !!G.st.pending), 'Boşluk kartı seçmemeli');
    for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.getElementById('cardModal').contains(document.activeElement)), 'Tab pencere dışına çıkmamalı ' + i + ' ' + await page.evaluate(() => document.activeElement.outerHTML.slice(0, 120))); }
    await page.keyboard.press('Shift+Tab');
    assert.ok(await page.evaluate(() => document.getElementById('cardModal').contains(document.activeElement)));
    assert.equal(await page.getAttribute('#cardModal', 'aria-label'), 'Karar kartı');
    await page.click('#cardModal [data-a="decide"][data-i="0"]');
    await page.waitForFunction(() => document.activeElement && document.activeElement.dataset.tab === 'report');
  });

  await test('v26 tasarım 2: azaltılmış harekette haber bandı durur; Finans göstergeleri; altın yalnızca birincil eylemde', async () => {
    const m = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const p = await m.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(FILE + '?fresh&mute&nocards&seed=42'); await p.waitForFunction(() => window.G);
    await p.evaluate(() => { G.newGame(7); G.setSpeed(1); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 60e6; st.rankIdx = 3; st.unlockedTabs.holding = st.unlockedTabs.finance = true; G.act(st, 'enter', 'bufe'); G.days(10); });
    const tk = await p.evaluate(() => { const t = getComputedStyle(document.getElementById('tickTrack')); return { a: t.animationName, ox: getComputedStyle(document.querySelector('#ticker .tview')).overflowX }; });
    assert.equal(tk.a, 'none', 'bant kaymamalı'); assert.equal(tk.ox, 'auto', 'bant elle kaydırılabilmeli');
    await p.click('[data-tab="finance"]');
    const fk = await p.$$eval('#cashCard .finKpis .kpi .kl', l => l.map(x => x.textContent));
    assert.ok(fk.length === 4 && fk[0] === 'Şirket kasası' && fk[2] === 'Dayanma süresi', JSON.stringify(fk));
    assert.ok(await p.isVisible('#cashCard [data-runway]'));
    assert.equal(await p.locator('[data-a="loan"].gold').count(), 0, 'kredi tutarları altın değil ikincil vurgulu');
    await p.click('[data-tab="holding"]'); await p.click('[data-a="holdtab"][data-t="board"]');
    assert.equal(await p.locator('[data-a="hireC"].gold, [data-a="acceptGoal"].gold, [data-a="div"].gold').count(), 0, 'listelerde tekrar eden eylemler altın değil');
    assert.ok(await p.locator('[data-a="hireC"].act').count() >= 1);
    await m.close();
  });

  await test('v26 tasarım 2: 320 ve 1920 px genişlikte bütün sekme ve alt sekmelerde yatay taşma yok', async () => {
    for (const w of [320, 1920]) {
      const m = await browser.newContext({ viewport: { width: w, height: 900 } }); const p = await m.newPage();
      p.on('pageerror', e => errors.push(e.message));
      await p.goto(FILE + '?fresh&mute&nocards&seed=42'); await p.waitForFunction(() => window.G);
      await p.evaluate(() => { G.newGame(7); G.setSpeed(0); const st = G.st; st.tut.off = st.tut.done = true; st.cash = 60e6; st.rankIdx = 3; st.unlockedTabs.holding = st.unlockedTabs.finance = true;
        G.act(st, 'enter', 'bufe'); for (let i = 0; i < 4; i++) G.act(st, 'open', 'bufe'); G.act(st, 'enter', 'kafe'); G.act(st, 'enter', 'lojistik'); G.days(40); });
      const pages = [['report'], ['sectors'], ['holding', 'board'], ['holding', 'career'], ['holding', 'growth'], ['holding', 'personal'], ['holding', 'markets'], ['finance', 'bank'], ['finance', 'tenders'], ['finance', 'stocks'], ['finance', 'estate'], ['news'], ['settings']];
      for (const [t, sub] of pages) {
        await p.click('[data-tab="' + t + '"]');
        if (sub) await p.click('[data-a="' + (t === 'holding' ? 'holdtab' : 'fintab') + '"][data-t="' + sub + '"]');
        const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(ov <= 0, w + ' px ' + t + (sub ? '/' + sub : '') + ' yatay taşma ' + ov);
      }
      await m.close();
    }
  });

  await test('konsolda hata yok', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  for (const [s, n] of results) console.log(s + ' ' + n);
  const failed = results.filter(r => r[0] === '✗').length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' test geçti');
  // GitHub Actions: okunabilir özet tablosu
  if (process.env.GITHUB_STEP_SUMMARY) {
    const md = ['### Holding Başkanı testleri: ' + (results.length - failed) + '/' + results.length + ' geçti' + (failed ? ' ❌' : ' ✅'), '', '| | Test |', '|---|---|',
      ...results.map(([s, n]) => '| ' + s + ' | ' + n.replace(/\|/g, '\\|').replace(/\n\s*/g, '<br>') + ' |')].join('\n');
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  }
  // hiç test çalışmadıysa (ör. ONLY yanlış yazıldı) başarı sayılmaz
  if (!results.length) { console.error('Hiç test çalışmadı.'); process.exit(1); }
  process.exit(failed ? 1 : 0);
}
run().catch((e) => { console.error(e); process.exit(1); });
