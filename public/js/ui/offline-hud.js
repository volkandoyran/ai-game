'use strict';
// ui/offline-hud.js — Çevrimdışı brifing, yeni oyun, doAction, akan sayılar, sekme kilitleri, özet/rehber kartları.

// ---- çevrimdışı kazanç penceresi ----
let offlineOpen = false, offlineSum = null;
function checkOffline() {
  if (!st || st.over || !st.settings.offline || !st.lastSeen) return;
  const ms = Date.now() - st.lastSeen;
  if (ms < OFFLINE_MIN_MS) return;
  offlineSum = simulateOffline(st, ms);
  // v17: çevrimdışı günler işlendi; brifing açıkken sayfa yenilenir ya da gizlenirse aynı süre ikinci kez sayılmasın
  st.lastSeen = Date.now(); save();
  offlineOpen = true;
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
  const capped = ms > OFFLINE_MAX_MS, O = offlineSum;
  const bs = Object.entries(O.bySec).sort((a, b) => b[1] - a[1])[0];
  const sg = (v) => `<span class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : '−'}${money(Math.abs(v))}</span>`;
  $('offlineBody').innerHTML = `<div style="font-size:42px">☕</div><h1 style="font-size:22px">SABAH BRİFİNGİ</h1>
    <p>Günaydın Başkan, yokluğunun özeti:</p>
    <ul class="brief">
      <li><span>📅</span><span><b>${O.ran} oyun günü</b> geçti (${h ? h + ' sa ' : ''}${m} dk${capped ? ', en fazla 8 saat sayılır' : ''}). ${O.branches}/${O.total} şube müdürle çalıştı${O.total > O.branches ? ', diğerleri kepenk kapattı' : ''}.</span></li>
      <li><span>🏆</span><span>${bs && bs[1] > 0 ? `En kârlı sektör <b>${SEC[bs[0]].icon} ${SEC[bs[0]].name}</b>: ${money(bs[1])}` : 'Kâr eden şube olmadı.'}</span></li>
      <li><span>📰</span><span>${O.events.length ? esc(O.events[0]) : 'Kayda değer bir olay yaşanmadı.'}${O.hearts0 > st.hearts ? ' · <span class="neg">❤ ' + (O.hearts0 - st.hearts) + ' güven kaybı</span>' : ''}</span></li>
    </ul>
    <div class="kv"><span>Şube kârı (maaş, kira, stok sonrası)</span>${sg(Object.values(O.bySec).reduce((a, x) => a + x, 0))}</div>
    <div class="kv"><span>Ödenen maaş / şube kirası</span><span class="neg">${money(O.wages)} / ${money(O.brRent)}</span></div>
    <div class="kv"><span>Emlak (net) · temettü · sözleşme</span><span>${money(O.rent)} · ${money(O.dividends)} · ${money(O.contracts)}</span></div>
    <div class="kv"><span>Kredi taksiti (faiz) · vergi</span><span class="neg">${money(O.loans)} (${money(O.loanInt)}) · ${money(O.tax)}</span></div>
    ${O.xtra ? `<div class="kv"><span>Tek seferlik kalemler (kart, ceza, prim)</span>${sg(O.xtra)}</div>` : ''}
    <div class="kv"><span>Net değer değişimi</span>${sg(O.nw)}</div>
    <div class="bigNum">${O.sum >= 0 ? '+' : '−'}${money(Math.abs(O.sum))}</div>
    <p class="sub">Yokluğun normal oyunla aynı ekonomiyle işlendi (1 saat ≈ 10 gün): müdürlü şubeler sattı, maaş, kira, kredi ve vergi ödendi, kartlar güvenli seçenekle çözüldü. Müdürsüz şubeler satış yapmadı ama kira ödedi.</p>
    <button class="btn gold" id="btnClaim">👍 Devam</button>`;
  $('offlineModal').classList.remove('hidden');
  SFX.card();
}
$('offlineModal').addEventListener('click', (e) => {
  if (!e.target.closest('#btnClaim') || !st || !offlineSum) return;
  audio();
  applyOffline(st, offlineSum);
  offlineSum = null; offlineOpen = false;
  $('offlineModal').classList.add('hidden');
  SFX.coin(); floatProfit(1); dirty = true; renderAll(true); save();
});
let startProfile = 'esnaf';
function newGame(seed, profile) {
  const sd = seed != null ? seed : (params.has('seed') ? parseInt(params.get('seed'), 10) : Math.floor(Math.random() * 1e9));
  const s = applyProfile(createState(sd, meta), profile || 'esnaf');
  if (params.has('nocards')) s.nextCard = 1e9; // testler için: karar kartı çıkmasın
  startGame(s);
  log(st, (st.gen > 1 ? '🌍 Global Holding #' + st.gen + ' kuruldu! ' : 'Hoş geldin! ') + money(st.cash) + ' sermayen var. İlk adım: Büfe sektörüne gir.', '');
}

function doAction(name, ...args) {
  if (!st) return;
  audio();
  inAction = true;
  let r;
  try { r = act(st, name, ...args); } finally { inAction = false; }
  if (r === true) {
    if (name === 'enter' || name === 'open') { SFX.build(); markNewBranches(); }
    else if (name === 'buyRival') { SFX.deal(); markNewBranches(); }
    else if (name === 'stockBuy' || name === 'stockSell' || name === 'sellProp') SFX.coin();
    else if (name === 'buyProp') SFX.build();
    else if (name === 'buyLux') { /* kutlama onLog'da */ }
    else if (['upgrade', 'stock', 'stockAll', 'campaign', 'loan', 'repay', 'dividend', 'inject'].includes(name)) SFX.coin();
    else if (name === 'upgradeAll' || name === 'buildMega') { SFX.build(); SFX.levelup(); }
    else if (name === 'fillStaff' || name === 'hireC' || name === 'transferC') SFX.hire();
    else if (name === 'bidTender') SFX.coin();
    else if (name === 'negoAccept' || (name === 'negoOffer' && !st.nego)) SFX.deal();
    else if (name === 'buyTurn') { SFX.deal(); markNewBranches(); }
    else if (name === 'toggle') { const b = st.branches.find(x => x.id === args[0]); if (b && b[args[1]]) { SFX.hire(); flashToggles.add(args[0] + ':' + args[1]); } else SFX.click(); }
    else if (name === 'director') { if (st.sectors[args[0]].director) SFX.hire(); else SFX.click(); }
    else if (name === 'decide') SFX.click();
    else SFX.click();
    if (name === 'enter') view = args[0];
  } else { SFX.error(); toast(r, 'bad'); }
  dirty = true; renderAll(true);
  save();
}
let knownIds = new Set();
function markNewBranches() { for (const b of st.branches) if (!knownIds.has(b.id)) freshCards.add(b.id); }

// ---- akan sayılar ----
const disp = { cash: 0, nw: 0, init: false };
function animNumbers(dt) {
  if (!st) return;
  const target = { cash: st.cash, nw: netWorth(st) };
  for (const k of ['cash', 'nw']) {
    const d = target[k] - disp[k];
    if (!disp.init || Math.abs(d) <= Math.max(1, Math.abs(target[k]) * 0.0004)) disp[k] = target[k];
    else disp[k] += d * Math.min(1, dt * 7);
  }
  disp.init = true;
  const c = moneyTop(disp.cash);
  if ($('cash').textContent !== c) $('cash').textContent = c;

}
let lastFloat = 0;
// v7: günün en kârlı 2 binası (yeşil) ve stoğu biten binalar (kırmızı) şehrin üstünde baloncuk çıkarır
let lastPops = 0;
function spawnPops() {
  const now = performance.now(), box = $('pops');
  if (!st || !box || now - lastPops < 450 || document.hidden) return;
  lastPops = now;
  if (!layout.length) return;
  const at = (b) => layout.find(l => l.b === b);
  const top = st.branches.filter(b => b.last.profit > 0).sort((a, b) => b.last.profit - a.last.profit).slice(0, 2);
  const out = st.branches.filter(b => b.last.stockout).slice(0, 2);
  const add = (b, text, cls) => {
    const L = at(b); if (!L) return;
    const el = document.createElement('div');
    el.className = 'float-pop ' + cls; el.textContent = text;
    el.style.left = (L.x + L.w / 2) + 'px'; el.style.top = Math.max(2, (L.top || 60) - 18) + 'px';
    box.appendChild(el); setTimeout(() => el.remove(), 1450);
  };
  for (const b of top) add(b, '+' + money(b.last.profit), 'pos');
  for (const b of out) add(b, '! STOK', 'neg');
  while (box.children.length > 12) box.firstChild.remove();
}
function floatProfit(p) {
  const now = performance.now();
  if (now - lastFloat < 700 || !p) return;
  lastFloat = now;
  const el = document.createElement('div');
  el.className = 'floatTxt ' + (p >= 0 ? 'pos' : 'neg');
  el.textContent = (p >= 0 ? '+' : '') + money(p);
  $('top').appendChild(el);
  setTimeout(() => el.remove(), 1150);
  const c = $('cash'); c.classList.remove('bump', 'drop'); void c.offsetWidth; c.classList.add(p >= 0 ? 'bump' : 'drop');
  if (p > 0) SFX.cash();
}

// ---- v5: sekme kilitleri, mini özet kartı ----
const TAB_LABEL = { sectors: ['🏪', 'Sektörler'], holding: ['🏛️', 'Holding'], finance: ['🏦', 'Finans'], report: ['📈', 'Panel'], news: ['📰', 'Haber'], settings: ['⚙️', 'Ayarlar'] };
function tabLock(t) {
  if (!st || !st.unlockedTabs) return '';
  if (t === 'finance' && !st.unlockedTabs.finance) return money(UNLOCK_FIN_NW);
  if (t === 'holding' && !st.unlockedTabs.holding) return money(UNLOCK_HOLD_NW);
  return '';
}
function tabLockText(t) {
  return t === 'finance' ? '🔒 Finans ' + money(UNLOCK_FIN_NW) + ' net değerde açılır (şu an ' + money(netWorth(st)) + ').'
    : '🔒 Holding ' + money(UNLOCK_HOLD_NW) + ' net değerde ya da 2. sektöre girince açılır (şu an ' + money(netWorth(st)) + ', ' + ownedSecs(st).length + ' sektör).';
}
function onUnlock(t) { if (!botRunning) { SFX.levelup(); confetti(); } dirty = true; }
let sumOpen = false;
function renderSum() {
  const nw = netWorth(st), p = st.hist.length ? st.hist[st.hist.length - 1].profit : 0, p30 = profit30(st);
  const lt = st.lux.length ? LUXM[st.lux[st.lux.length - 1].id] : null;
  const prog = Math.max(0, Math.min(100, nw / WIN_NW * 100));
  const leaders = Object.keys(st.regions.leaders).length;
  $('sumCard').innerHTML = `<div class="row between"><b>📈 Özet</b><button class="btn small" data-sum="close" aria-label="Kapat">✕</button></div>
    <div class="sub" style="margin-top:6px">Net değer</div><div class="big">${money(nw)}</div>
    <div class="kv"><span>Hedef ${money(WIN_NW)}</span><span>%${prog < 1 ? prog.toFixed(2) : Math.round(prog)}</span></div><div class="bar"><i style="width:${prog}%;background:var(--gold)"></i></div>
    <div class="kv" style="margin-top:8px"><span>Dünkü kâr</span><span class="${p >= 0 ? 'pos' : 'neg'}">${money(p)}</span></div>
    <div class="kv"><span>Son 30 gün kâr</span><span class="${p30 >= 0 ? 'pos' : 'neg'}">${money(p30)}</span></div>
    <div class="kv"><span>🏢 Şirket değeri</span><span>${money(companyValue(st))}</span></div>
    <div class="kv"><span>👛 Kişisel servet</span><span>${money(st.personalWealth)}</span></div>
    ${leaders ? `<div class="kv"><span>🏅 Pazar Liderliği</span><span>${leaders} bölge</span></div>` : ''}
    ${lt ? `<div class="kv"><span>Koleksiyon unvanı</span><span class="titlechip">${lt.icon} ${esc(lt.title)}</span></div>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn small" data-sum="report" style="flex:1">📈 Panel</button>${tabLock('holding') ? '' : '<button class="btn small" data-sum="board" style="flex:1">🏛️ Yönetim Kurulu</button>'}</div>`;
}
function toggleSum(on) {
  sumOpen = on == null ? !sumOpen : on;
  $('sumCard').classList.toggle('hidden', !sumOpen);
  if (sumOpen) renderSum();
}
// tek adımlık başlangıç hedefi ve sıradaki kilit hedefi
function goalCard() {
  if (view) return '';
  const tc = tutCard(); if (tc) return tc;
  if (!st.branches.length) return `<div class="card goal"><h3>🎯 İlk hedef: ilk tezgâhını aç</h3>
    <p class="sub" style="margin:4px 0 8px">${money(st.cash)} sermayen var. Büfe sektörüne gir, ilk şuben hemen açılsın ve satış başlasın.</p>
    <button class="btn gold" style="width:100%" data-a="enter" data-sec="bufe" ${st.cash >= SEC.bufe.C ? '' : 'disabled'}>🍬 Büfe aç · ${money(SEC.bufe.C)}</button></div>`;
  const nw = netWorth(st);
  let t, g, pr;
  if (!st.unlockedTabs.finance) { t = 'Net değerini ' + money(UNLOCK_FIN_NW) + '\'ye çıkar'; g = '🏦 Finans sekmesi açılır: banka, borsa, gayrimenkul, ihaleler'; pr = nw / UNLOCK_FIN_NW; }
  else if (!st.unlockedTabs.holding) { t = money(UNLOCK_HOLD_NW) + ' net değer ya da 2. sektör'; g = '🏛️ Holding sekmesi açılır: Yönetim Kurulu, C-Level, 🗺️ Pazarlar'; pr = Math.max(nw / UNLOCK_HOLD_NW, ownedSecs(st).length >= 2 ? 1 : 0); }
  else {
    const ri = curRank(st), nx = RANKS[ri + 1];
    if (!nx || st.crisis && st.crisis.ph) return crisisBanner();
    t = RANKS[ri + 1][1] + ' ol (' + money(nx[0]) + ' net değer)'; g = RANK_INFO[ri + 1].icon + ' Açılanlar: ' + RANK_INFO[ri + 1].unlock + ' · şu an ' + money(nw);
    pr = Math.max(0, Math.log(Math.max(1, nw) / Math.max(1, RANKS[ri][0] || 1)) / Math.log(nx[0] / Math.max(1, RANKS[ri][0] || 1)));
  }
  return `<div class="card goal"><h3>🎯 Sıradaki hedef: ${t}</h3><div class="sub" style="margin:4px 0">${g}</div>
    <div class="bar"><i style="width:${Math.min(100, pr * 100)}%;background:var(--gold)"></i></div></div>`;
}

// v13: Başlangıç Rehberi kartı
function tutCard() {
  const x = tutStep(st); if (!x || x.id === 'open') return '';
  const i = TUT.indexOf(x), n = TUT.length, phase = i < 7 ? 'İlk adımlar' : 'İlk saat';
  const cta = x.cta ? (x.cta.open ? `<button class="btn gold" style="width:100%;margin-top:6px" data-open="${x.cta.open}">${x.cta.l}</button>` : '') : '';
  return `<div class="card goal" aria-live="polite"><div class="row between"><h3>🎓 ${phase} · ${i + 1}/${n}</h3><button class="btn small" data-a="tutOff" aria-label="Rehberi gizle">Gizle</button></div>
    <div style="margin-top:4px"><b>${x.icon} ${esc(x.t)}</b>${x.r ? ` <span class="chip gold">+${money(x.r)}</span>` : ''}</div>
    <div class="sub" style="margin:4px 0">${esc((x.xf && x.xf(st)) || x.x)}</div>
    <div class="bar"><i style="width:${i / n * 100}%;background:var(--gold)"></i></div>${cta}</div>`;
}
