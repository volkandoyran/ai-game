'use strict';
// ui/loop.js — Haber bandı, oyun döngüsü ve başlangıç.

// ---- haber bandı ----
const NEWS_ATMOS = [
  'Borsa İstanbul günü yükselişle kapattı', 'Perakende sektöründe dijitalleşme hızlanıyor', 'Merkez Bankası faiz kararını açıkladı: politika faizi sabit',
  'Kahve zincirleri yeni şube yarışında', 'E-ticaret hacmi geçen yılın iki katına çıktı', 'Lojistikte son kilometre teslimat dönemi',
  'Yatırımcılar yenilenebilir enerjiye yöneliyor', 'İkinci el otomobil fiyatları dengeleniyor', 'Gıda enflasyonu gündemin ilk sırasında',
  'Yabancı yatırımcı girişi bu hafta hızlandı', 'Teknoloji girişimleri rekor yatırım aldı', 'Butik markalar sosyal medyada büyüyor',
  'Tüketici güven endeksi açıklandı', 'Restoranlarda paket servis payı artıyor', 'Altın ons fiyatı yatay seyrediyor',
  'Ticaret odası: esnafın yüzü gülüyor', 'Avrupa borsaları karışık seyretti', 'Kira artışlarında yeni dönem başlıyor',
];
const tickPxPerSec = () => 55; // oyun hızından bağımsız, rahat okunur sabit hız
function rebuildTicker() {
  const tr = $('tickTrack'); if (!tr) return;
  const parts = [];
  if (st) {
    const m = st.mkt;
    parts.push('📊 ' + STOCKS.map(x => { const h = m.h[x.id], p = m.p[x.id], prev = h.length > 1 ? h[h.length - 2] : p, ch = p / prev - 1;
      return `<b>${x.id}</b> ${esc(money(p))} <span class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'}${esc(pct(Math.abs(ch)).slice(1))}</span>`; }).join(' &nbsp; '));
    for (const n of st.news.slice(0, 6)) parts.push(esc(n.text));
  }
  for (let i = 0; i < 3; i++) parts.push('🌐 ' + esc(NEWS_ATMOS[Math.floor(Math.random() * NEWS_ATMOS.length)]));
  tr.innerHTML = parts.join('<span class="sep">◆</span>');
  // süreyi metin uzunluğuna ve oyun hızına göre ayarla: hız ne olursa olsun akıcı kalır
  const w = tr.scrollWidth || 1200;
  tr.style.animationDuration = Math.max(12, w / tickPxPerSec()) + 's';
}
$('tickTrack').addEventListener('animationiteration', rebuildTicker);
let tickerState = '';
function tickerPlay(paused) {
  const want = paused ? 'p' : 'r';
  if (want === tickerState) return;
  tickerState = want;
  $('tickTrack').classList.toggle('paused', paused);
}

// ---- döngü ----
// ui=true: gerçek zamanlı akış; karar kartı gelince (duraklatma açıksa) gün ilerlemesi durur.
function tickDays(n, ui) {
  let rep = null;
  for (let i = 0; i < n && st && !st.over; i++) {
    if (ui && st.pending && st.settings.pauseOnCard) break;
    rep = simDay(st);
    if (ui && st.press && st.press.open && st.press.open.day === st.day && st.settings.pauseOnCard && crisisPolicy(st) === 'manual') { speed = 0; toast('🗞️ Kriz Masası: şirketin hakkında olumsuz haber çıktı. 📰 Haber sekmesinden yanıt ver.', 'bad'); renderTop(); break; } // v23
    if (rep) {
      for (const id of rep.restocks.slice(0, 2)) trucks.push({ x: -30, id });
      if (ui && rep.lowStock.length) { // v9: stok uyarısı
        const b = st.branches.find(x => x.id === rep.lowStock[0]);
        toast('📦 ' + (b ? SEC[b.sec].icon + ' ' + SEC[b.sec].name + ' #' + b.id : 'Şube') + ' stoğu azaldı' + (rep.lowStock.length > 1 ? ' (+' + (rep.lowStock.length - 1) + ' şube)' : '') + '. Toplu sipariş için sektör sayfasına bak.', 'bad');
        if (st.settings.lowStockPause) { speed = 0; renderTop(); break; }
      }
      const autoOut = rep.stockOut.map(id => st.branches.find(x => x.id === id)).filter(b => b && b.autoStock);
      if (ui && autoOut.length) toast('💸 ' + SEC[autoOut[0].sec].icon + ' ' + SEC[autoOut[0].sec].name + ' #' + autoOut[0].id + (autoOut.length > 1 ? ' ve ' + (autoOut.length - 1) + ' şube' : '') + ': otomatik stok için kasada nakit yok, stok bitti.', 'bad'); // v24

    }
  }
  if (ui && rep) { floatProfit(rep.profit); spawnPops(); }
  dirty = true;
  if (st) save();
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const blocked = !st || st.over || offlineOpen || !$('endScreen').classList.contains('hidden') || !$('prestigeScreen').classList.contains('hidden') || (st.pending && st.settings.pauseOnCard) || !!st.nego;
  tickerPlay(blocked || speed === 0);
  if (st && speed > 0 && !blocked) {
    acc += dt * speed;
    let n = 0;
    while (acc >= DAY_SEC && n < 20) { acc -= DAY_SEC; n++; }
    if (n) tickDays(n, true);
  }
  if (dirty) renderAll(false);
  animNumbers(dt);
  drawCity(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
addEventListener('resize', () => { dirty = true; coKey = ''; }); // v24: masaüstü/mobil düzeni değişince grafikler yeni genişlikle çizilir

// ---- başlangıç ----
(function init() {
  const s = loadSave();
  $('btnContinue').classList.toggle('hidden', !s);
  $('bestLine').textContent = best ? 'En yüksek net değer: ' + money(best) : '';
  $('visionLine').textContent = meta.total ? '🔮 Kurucu Vizyonu: ' + meta.vision + ' harcanabilir · ' + meta.prestiges + ' Global Holding kuruldu' : '';
  rebuildTicker();
  renderTitle();
  if (params.has('auto')) newGame();
  // PWA: service worker yalnızca http(s) üzerinde (çevrimdışı açılış ve ana ekrana ekleme)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

