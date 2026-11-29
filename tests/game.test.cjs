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
    await page.click('[data-tab="holding"]');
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
    assert.ok(Math.abs(r.debt - 106e3) < 1, 'faizli borç ' + r.debt);
    assert.equal(r.hearts, 2, '5 gün ödenmeyen taksit bir kalp götürmeli');
    assert.ok(r.paid); assert.equal(r.repay, true); assert.equal(r.left, 0);
  });

  await test('vergi 30 günde bir dönem kârının %20\'si, zarar devreder', async () => {
    await fresh();
    const r = await page.evaluate(() => {
      const a = G.createState(5); a.day = 29; a.taxAcc = 1e6; const c0 = a.cash; G.simDay(a);
      const b = G.createState(5); b.day = 29; b.taxAcc = -5e5; const c1 = b.cash; G.simDay(b);
      return { paid: c0 - a.cash, total: a.taxPaid, none: c1 - b.cash, carry: b.taxAcc };
    });
    assert.ok(Math.abs(r.paid - 2e5) < 1); assert.ok(Math.abs(r.total - 2e5) < 1);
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
      return { v: st.v, day: st.day, hearts: st.hearts, max: st.maxHearts, rank: st.rankIdx, syn: st.synergy, nan: /NaN|Infinity/.test(JSON.stringify(st)), branches: st.branches.length, loans: Array.isArray(st.loans), pause: st.settings.pauseOnCard }; });
    assert.equal(r.v, 3); assert.equal(r.day, 260); assert.equal(r.max, 3); assert.ok(r.rank >= 1);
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
      const c0 = st.cash, v0 = st.props[0].v;
      G.simDay(st);
      const rent = st.cash - c0;
      const nwHas = G.netWorth(st) > st.cash + st.props[0].v * 0.99;
      const sell = G.act(st, 'sellProp', st.props[0].id);
      return { locked, ok, rent, grew: st.props.length === 0, v0, nwHas, sell, cash: st.cash };
    });
    assert.equal(typeof r.locked, 'string'); assert.equal(r.ok, true);
    assert.ok(Math.abs(r.rent - 1.2e6 * 0.0035) < 5, 'kira ' + r.rent);
    assert.ok(r.nwHas); assert.equal(r.sell, true);
  });

  await test('Başkanlık Koleksiyonu: itibar, unvan rozeti ve prestij çarpanı', async () => {
    await fresh('&auto');
    const r = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 60e6;
      const rep0 = st.rep;
      const ok = G.act(st, 'buyLux', 'yali');
      const twice = G.act(st, 'buyLux', 'yali');
      const v = G.createState(1); v.won = true; v.wonDay = 600; v.peak = 1e9; const base = G.visionFor(v);
      v.lux = [{ id: 'kulup' }]; const boosted = G.visionFor(v);
      return { ok, twice, dRep: st.rep - rep0, base, boosted };
    });
    assert.equal(r.ok, true); assert.equal(typeof r.twice, 'string'); assert.equal(r.dRep, 8);
    assert.ok(r.boosted > r.base, r.base + ' → ' + r.boosted);
    await page.evaluate(() => G.days(0));
    assert.ok(await page.isVisible('#titlePill'));
    assert.match(await page.textContent('#titlePill'), /Boğaz Beyi/);
    await page.click('[data-tab="holding"]');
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

  await test('çevrimdışı kazanç: 2 saat sonra dönünce özet çıkar, yalnızca otomatik şubeler sayılır', async () => {
    await page.goto(FILE + '?mute&nocards&seed=8');
    await page.evaluate(() => localStorage.clear());
    await page.goto(FILE + '?mute&nocards&seed=8&auto');
    const exp = await page.evaluate(() => {
      const st = G.st; G.setSpeed(0); st.cash = 3e6;
      G.act(st, 'enter', 'bufe'); G.act(st, 'open', 'bufe'); G.act(st, 'buyProp', 'dukkan');
      const a = st.branches[0]; ['autoStock', 'autoPrice', 'autoStaff'].forEach(k => G.act(st, 'toggle', a.id, k));
      G.act(st, 'staff', st.branches[1].id, 1);
      G.days(15); G.save();
      return { sum: G.offlineSummary(st, 2 * 3600e3), cash: st.cash };
    });
    // başlık ekranındaki sayfada (oyun yüklü değil, kayıt üzerine yazılmaz) son görülme zamanını 2 saat geriye al
    const back = async (ms) => { await page.goto(FILE + '?mute&nocards&seed=8');
      await page.evaluate((ms) => { const raw = JSON.parse(localStorage.getItem('holding-save-v1')); raw.lastSeen = Date.now() - ms; localStorage.setItem('holding-save-v1', JSON.stringify(raw)); }, ms); };
    await back(2 * 3600e3);
    assert.equal(exp.sum.branches, 1, 'yalnızca müdürlü şube çalışmalı');
    assert.ok(exp.sum.rent > 0 && exp.sum.sum > 0);
    await page.reload(); await page.click('#btnContinue');
    assert.ok(await page.isVisible('#offlineModal'), 'özet penceresi çıkmalı');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'offline.png') });
    const d0 = await page.evaluate(() => G.st.day);
    await page.evaluate(() => G.setSpeed(10)); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => G.st.day), d0, 'özet açıkken oyun ilerlememeli');
    await page.click('#btnClaim');
    assert.ok(await page.isHidden('#offlineModal'));
    const gained = await page.evaluate((c) => G.st.cash - c, exp.cash);
    assert.ok(Math.abs(gained - exp.sum.sum) / exp.sum.sum < 0.02, 'kasaya aktarılan ' + gained + ' / ' + exp.sum.sum);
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
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/manifest+json', '.png': 'image/png' };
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
      await p.goto(url + '?mute');
      await p.evaluate(() => navigator.serviceWorker.ready);
      await p.reload(); await p.evaluate(() => navigator.serviceWorker.ready);
      await c.setOffline(true);
      await p.reload();
      assert.ok(await p.evaluate(() => !!window.G && !!document.getElementById('btnNew')), 'çevrimdışı açılmalı');
      const link = await p.evaluate(() => document.querySelector('link[rel=manifest]').href);
      assert.ok(link.endsWith('manifest.json'));
    } finally { await c.close(); server.close(); }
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
    for (const t of ['bank', 'stocks', 'estate']) {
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
