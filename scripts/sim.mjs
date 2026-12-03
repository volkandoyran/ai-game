// Çok tohumlu ekonomi simülasyonu: oyun motorunu gerçek Chromium'da (oyunun kendi kodu) açar,
// farklı stratejilerle yüzlerce oyunu hızla oynatır ve denge raporu yazar. Arayüz çizilmez; yalnızca motor çalışır.
//   npm run sim                                  → 100 tohum × 4 strateji × 365 gün
//   npm run sim -- --seeds 20 --days 720 --out rapor.md
//   npm run sim -- --strategies oto,oto-kar,oto-pay,oto-sadakat   → müdür stratejilerini karşılaştırır
// Rapor: iflas oranı, net değer dağılımı, rütbe süreleri, sektörlerin geri dönüş süresi ve 128 şubede performans.
// Denge eşikleri testi düşürmez; yalnızca sayısal tutarsızlık (NaN/sonsuz) ya da sayfa hatası çıkış kodunu 1 yapar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = +arg('seeds', 100), DAYS = +arg('days', 365), OUT = arg('out', path.join(ROOT, 'sim-rapor.md'));
const ONLY = arg('strategies', 'oto,elle-ozenli,elle-ihmalkar,borclu').split(',');

// Sayfa içinde çalışan stratejiler. Hepsi oyunun kendi eylemlerini (act) kullanır; kartlar danışmanla çözülür.
const IN_PAGE = () => {
  const { createState, simDay, act, netWorth, curRank, RANKS, SECTORS, SECTOR_RANK, openCost, upgradeCost, tipPlan, creditRoom, mechNeed, mechCost } = G;
  // dikkatli oyuncu sektör göstergesini de izler: eylem gerekince ve kasa rahatsa düğmeye basar
  const care = (st, b) => { if (mechNeed(st, b) && st.cash > mechCost(st, b) * 3) act(st, 'mech', b.id); };
  const setAll = (st) => { for (const k of ['autoStock', 'autoPrice', 'autoStaff']) act(st, 'setAll', k, true); };
  const entered = (st) => SECTORS.filter(s => st.sectors[s.id].entered).map(s => s.id);
  const nextSector = (st) => SECTORS.find(s => !st.sectors[s.id].entered && curRank(st) >= SECTOR_RANK[s.id]);
  function grow(st, reserve) { // yeni sektör > şube > yükseltme
    const nx = nextSector(st);
    if (nx && st.cash > nx.C * reserve) { act(st, 'enter', nx.id); return; }
    for (const sec of entered(st)) {
      const mine = st.branches.filter(b => b.sec === sec);
      if (mine.length < 6 && st.cash > openCost(st, sec) * reserve) { act(st, 'open', sec); return; }
    }
    const low = st.branches.filter(b => b.lvl < 3).sort((a, b) => upgradeCost(st, a) - upgradeCost(st, b))[0];
    if (low && st.cash > upgradeCost(st, low) * reserve * 1.5) act(st, 'upgrade', low.id);
  }
  const S = {
    // tam otomasyon: stok, fiyat, kadro yöneticide; büyüme direktör ve oyuncu
    'oto': (st, d) => {
      if (d === 0) { st.settings.autoStock = st.settings.autoPrice = st.settings.autoStaff = true; setAll(st); }
      if (d % 3 === 0) { for (const b of st.branches) for (const k of ['autoStock', 'autoPrice', 'autoStaff']) if (!b[k]) act(st, 'toggle', b.id, k); grow(st, 1.4); }
    },
    // otomasyonsuz, dikkatli oyuncu: her 3 günde stok, fiyat ve kadroyu öneriye göre ayarlar
    'elle-ozenli': (st, d) => {
      for (const b of st.branches) if (b.stock < (b.avgSales || 1) * 2) act(st, 'stock', b.id);
      if (d % 3 === 0) {
        for (const b of st.branches) {
          const t = tipPlan(st, b);
          if (b.cashiers < t.n) act(st, 'staff', b.id, 1); else if (b.cashiers > t.n) act(st, 'staff', b.id, -1);
          if (b.price < t.p * 0.97) act(st, 'price', b.id, 1); else if (b.price > t.p * 1.03) act(st, 'price', b.id, -1);
          care(st, b);
        }
        grow(st, 1.4);
      }
    },
    // otomasyonsuz, ilgisiz oyuncu: yalnızca stok alır, haftada bir büyür
    'elle-ihmalkar': (st, d) => {
      for (const b of st.branches) if (b.stock < (b.avgSales || 1) * 1.5) act(st, 'stock', b.id);
      if (d % 7 === 0) grow(st, 1.6);
    },
    // tam otomasyon + elden geldiğince kredi çeker ve hemen büyümeye harcar
    'borclu': (st, d) => {
      S.oto(st, d);
      if (d % 10 === 5 && st.loans.length < 3) { const room = Math.floor(creditRoom(st) * 0.95); if (room >= 10e3) act(st, 'loan', room, 2, false); }
      if (d % 3 === 0) grow(st, 1.05);
    },
  };
  // v25: tam otomasyon, bütün sektörlerde belirli bir müdür stratejisiyle (oto-kar, oto-pay, oto-sadakat; oto = varsayılan dengeli)
  for (const k of ['kar', 'pay', 'sadakat']) S['oto-' + k] = (st, d) => { if (d === 0) for (const s of SECTORS) st.sectors[s.id].strat = k; S.oto(st, d); };
  // trace: N verilirse her N günde bir kasa, net değer ve sektör kârı örneği döner (dengesizlik ayıklamak için)
  window.__sim = (name, seed, days, trace) => {
    const st = createState(seed); st.settings.autoDecide = true;
    act(st, 'enter', 'bufe');
    const ms = {}, samples = []; let minHearts = st.hearts, bad = null, peakDebt = 0;
    for (let d = 0; d < days && !st.over; d++) {
      S[name](st, d);
      simDay(st);
      const nw = netWorth(st);
      if (!Number.isFinite(nw) || !Number.isFinite(st.cash)) { bad = 'gün ' + st.day + ': net değer/kasa sayı değil'; break; }
      for (const [t, n] of RANKS) if (nw >= t && !(n in ms)) ms[n] = st.day;
      minHearts = Math.min(minHearts, st.hearts);
      peakDebt = Math.max(peakDebt, st.loans.reduce((a, l) => a + l.left, 0));
      if (trace && st.day % trace === 0) {
        const bySec = {}; for (const b of st.branches) bySec[b.sec] = Math.round((bySec[b.sec] || 0) + (b.last ? b.last.profit : 0));
        samples.push({ day: st.day, cash: Math.round(st.cash), nw: Math.round(nw), hearts: st.hearts, taxDebt: Math.round(st.taxDebt || 0), bySec });
      }
    }
    return { seed, day: st.day, over: !!st.over, won: !!st.won, nw: netWorth(st), cash: st.cash, branches: st.branches.length, sectors: entered(st).length,
      hearts: st.hearts, minHearts, ms, bad, peakDebt, samples, auto: st.branches.filter(b => b.autoStock || b.autoPrice || b.autoStaff).length };
  };
  // Her sektör için tek şubelik başlangıç: yeterli sermayeyle girilir, dikkatli elle yönetilir; geri dönüş süresi ölçülür.
  window.__sector = (sec, seed, days) => {
    const st = createState(seed); st.settings.autoDecide = true;
    st.rankIdx = 4; st.cash = SECTORS.find(s => s.id === sec).C * 1.5; // rütbe kilidi ve sermaye sorunu olmasın
    const r = act(st, 'enter', sec); if (r !== true) return { sec, err: String(r) };
    const b = st.branches[0], c0 = st.cash; let profits = [];
    for (let d = 0; d < days && !st.over; d++) {
      if (b.stock < (b.avgSales || 1) * 2) act(st, 'stock', b.id);
      if (d % 3 === 0) { const t = tipPlan(st, b); if (b.cashiers < t.n) act(st, 'staff', b.id, 1); else if (b.cashiers > t.n) act(st, 'staff', b.id, -1); if (b.price < t.p * 0.97) act(st, 'price', b.id, 1); else if (b.price > t.p * 1.03) act(st, 'price', b.id, -1); care(st, b); }
      simDay(st);
      if (b.last) profits.push(b.last.profit ?? 0);
    }
    const tail = profits.slice(-60), avg = tail.reduce((a, x) => a + x, 0) / Math.max(1, tail.length);
    const C = SECTORS.find(s => s.id === sec).C;
    return { sec, C, avg, payback: avg > 0 ? C / avg : Infinity, cashGain: st.cash - c0, vol: Math.sqrt(tail.reduce((a, x) => a + (x - avg) ** 2, 0) / Math.max(1, tail.length)) / Math.max(1, Math.abs(avg)) };
  };
  // 128 şube: motor günü ve arayüz çizimi kaç ms sürüyor?
  window.__perf = () => {
    G.newGame(5); const st = G.st; G.setSpeed(0);
    st.rankIdx = 4; st.cash = 1e13;
    const regions = G.REGIONS.map(r => r.id).filter(id => G.regionOpen(st, id) === true);
    outer: for (const rg of regions) {
      act(st, 'setRegion', rg);
      for (const s of SECTORS) {
        if (!st.sectors[s.id].entered) act(st, 'enter', s.id);
        for (let i = 0; i < 8; i++) { if (st.branches.length >= 128) break outer; if (act(st, 'open', s.id) !== true) break; }
      }
    }
    setAll(st);
    const n = st.branches.length;
    let t = performance.now(); for (let i = 0; i < 30; i++) simDay(st); const sim = (performance.now() - t) / 30;
    t = performance.now(); G.days(10); const withUi = (performance.now() - t) / 10;
    return { branches: n, simMs: sim, uiDayMs: withUi };
  };
};

const pct = (arr, p) => { if (!arr.length) return NaN; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const money = (n) => !Number.isFinite(n) ? '∞' : Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + ' Mr' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + ' Mn' : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(0) + ' Bin' : n.toFixed(0);

async function main() {
  const t0 = Date.now();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.join(ROOT, 'public', 'index.html') + '?fresh&mute');
  await page.waitForFunction(() => window.G);
  await page.evaluate(IN_PAGE);

  const res = {};
  for (const name of ONLY) {
    res[name] = [];
    for (let s = 1; s <= SEEDS; s += 10) { // 10'arlı gruplar: tek evaluate çok uzun sürmesin
      const seeds = Array.from({ length: Math.min(10, SEEDS - s + 1) }, (_, i) => 1000 + s + i);
      res[name].push(...await page.evaluate(({ name, seeds, days }) => seeds.map(sd => window.__sim(name, sd, days)), { name, seeds, days: DAYS }));
    }
    process.stdout.write(`${name}: ${res[name].length} oyun (${((Date.now() - t0) / 1000).toFixed(0)} sn)\n`);
  }
  const sectorIds = await page.evaluate(() => G.SECTORS.map(s => s.id));
  const sectors = [];
  for (const sec of sectorIds) {
    const runs = await page.evaluate(({ sec, days }) => [11, 22, 33, 44, 55].map(sd => window.__sector(sec, sd, days)), { sec, days: 150 });
    sectors.push(runs);
  }
  const perf = await page.evaluate(() => window.__perf());
  await browser.close();

  // ---- rapor ----
  const ranks = ['Semt Tüccarı', 'Zincir Patronu', 'Sanayici', 'Holding Başkanı'];
  let md = `# Ekonomi simülasyonu\n\n${SEEDS} tohum × ${ONLY.length} strateji × ${DAYS} gün · ${new Date().toISOString().slice(0, 10)} · ${((Date.now() - t0) / 1000).toFixed(0)} sn\n\n`;
  md += 'Stratejiler: **oto** (tam otomasyon, dengeli müdür stratejisi), **oto-kar / oto-pay / oto-sadakat** (tam otomasyon, kısa vadeli kâr / pazar payı / sadakat stratejisi), **elle-ozenli** (otomasyonsuz, 3 günde bir fiyat/kadro/stok ayarı ve sektör göstergesi bakımı), **elle-ihmalkar** (yalnızca stok, haftada bir büyüme), **borclu** (tam otomasyon + kredi limitinin %95\'i).\n\n';
  md += '| Strateji | İflas | Kalp kaybeden | Net değer p10 / p50 / p90 | Şube (medyan) | Sektör (medyan) | ' + ranks.map(r => r + ' (medyan gün, ulaşan)').join(' | ') + ' |\n|' + '---|'.repeat(6 + ranks.length) + '\n';
  const issues = [];
  for (const name of ONLY) {
    const R = res[name], n = R.length;
    for (const r of R) if (r.bad) issues.push(`${name} tohum ${r.seed}: ${r.bad}`);
    const over = R.filter(r => r.over).length, lost = R.filter(r => r.minHearts < 3).length;
    const nw = R.map(r => r.nw);
    const rk = ranks.map(k => { const d = R.map(r => r.ms[k]).filter(x => x != null); return d.length ? `${pct(d, 0.5)} (${Math.round(d.length / n * 100)}%)` : '—'; });
    md += `| ${name} | ${over}/${n} | ${lost}/${n} | ${money(pct(nw, 0.1))} / ${money(pct(nw, 0.5))} / ${money(pct(nw, 0.9))} | ${pct(R.map(r => r.branches), 0.5)} | ${pct(R.map(r => r.sectors), 0.5)} | ${rk.join(' | ')} |\n`;
    if (name.startsWith('elle') && R.some(r => r.auto)) issues.push(name + ': otomasyon kapalı olmalıydı');
  }
  md += `\n## Sektörlerin tek şubelik getirisi\n\n150 gün, 5 tohum, otomasyonsuz dikkatli yönetim. Geri dönüş = açılış maliyeti / son 60 günün ortalama günlük şube kârı.\n\n| Sektör | Açılış | Günlük kâr (medyan) | Geri dönüş (gün, medyan) | Oynaklık |\n|---|---|---|---|---|\n`;
  for (const runs of sectors) {
    const ok = runs.filter(r => !r.err);
    if (!ok.length) { md += `| ${runs[0].sec} | — | hata: ${runs[0].err} | | |\n`; issues.push(runs[0].sec + ': ' + runs[0].err); continue; }
    md += `| ${ok[0].sec} | ${money(ok[0].C)} | ${money(pct(ok.map(r => r.avg), 0.5))} | ${Math.round(pct(ok.map(r => r.payback), 0.5)) || '∞'} | ${pct(ok.map(r => r.vol), 0.5).toFixed(2)} |\n`;
  }
  md += `\n## Performans\n\n${perf.branches} şubede motor günü ${perf.simMs.toFixed(1)} ms, arayüzle birlikte ${perf.uiDayMs.toFixed(1)} ms (10x hızda bir gün 400 ms).\n`;
  if (errors.length) issues.push(...errors.map(e => 'sayfa hatası: ' + e));
  md += `\n## Tutarsızlıklar\n\n${issues.length ? issues.map(i => '- ' + i).join('\n') : 'Yok.'}\n`;
  fs.writeFileSync(OUT, md);
  console.log('\n' + md);
  console.log('Rapor: ' + OUT);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  process.exit(issues.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
