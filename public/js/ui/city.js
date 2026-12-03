'use strict';
// ui/city.js — Şehir görünümü (canvas).

// ---- şehir görünümü (canvas) ----
const city = $('city'), cx = city.getContext('2d');
let walkers = [], trucks = [], floats = [], cityTime = 0, layout = [], cityFresh = true;
const bornAt = new Map();
let layoutKey = '';
function cityLayout(w) {
  const list = st ? st.branches : [];
  const n = list.length, gap = 4;
  const key = w + ':' + n + ':' + (n ? list[0].id + ':' + list[n - 1].id : '');
  if (key === layoutKey && layout.length === n && (!n || (layout[0].b === list[0] && layout[n - 1].b === list[n - 1]))) return; // yalnızca şube listesi ya da genişlik değişince yeniden hesapla
  layoutKey = key;
  const bw = n ? Math.max(14, Math.min(58, (w - 16 - gap * (n - 1)) / n)) : 0;
  const total = n * bw + Math.max(0, n - 1) * gap;
  const x0 = Math.max(8, (w - total) / 2);
  layout = list.map((b, i) => ({ b, x: x0 + i * (bw + gap), w: bw }));
}
// gökyüzü anahtar kareleri: gündüz (0–%45), gün batımı (~%55), gece (%65–%95), şafak
const SKY_KEYS = [
  [0, [96, 165, 250], [191, 219, 254], 0], [0.45, [96, 165, 250], [191, 219, 254], 0],
  [0.55, [124, 58, 237], [249, 115, 22], 0.4], [0.65, [11, 16, 40], [30, 27, 75], 1],
  [0.95, [11, 16, 40], [30, 27, 75], 1], [1, [96, 165, 250], [191, 219, 254], 0],
];
function skyAt(p) {
  let i = 0; while (i < SKY_KEYS.length - 2 && p > SKY_KEYS[i + 1][0]) i++;
  const A = SKY_KEYS[i], B = SKY_KEYS[i + 1], t0 = (p - A[0]) / Math.max(1e-9, B[0] - A[0]), t = t0 * t0 * (3 - 2 * t0);
  const mix = (a, b) => 'rgb(' + a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(',') + ')';
  return { top: mix(A[1], B[1]), bot: mix(A[2], B[2]), night: A[3] + (B[3] - A[3]) * t };
}
const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
function drawCity(dt) {
  const dpr = window.devicePixelRatio || 1, w = city.clientWidth, h = city.clientHeight;
  if (!w || !h) return; // v26: gizliyken (masaüstünde Sektörler dışı, telefonda Panel) çizilmez
  // v26: genişlik, yükseklik ya da piksel yoğunluğu (yakınlaştırma, ekran değişimi) değişince tuval yeniden boyutlanır
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (city.width !== W || city.height !== H) { city.width = W; city.height = H; }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cityTime += dt;
  const fresh = cityFresh && !!st; if (st) cityFresh = false;
  // gökyüzü: 30 oyun günlük gündüz → gün batımı → gece döngüsü (yumuşak geçişli)
  const phase = st ? ((st.day + acc / DAY_SEC) % 30) / 30 : 0.2;
  const { top: skyTop, bot: skyBot, night } = skyAt(phase);
  const sky = cx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBot);
  cx.fillStyle = sky; cx.fillRect(0, 0, w, h);
  if (night > 0.6) { cx.fillStyle = 'rgba(255,255,255,' + (night - 0.6) * 2 + ')'; for (let i = 0; i < 30; i++) cx.fillRect((i * 97) % w, (i * 37) % 60, 1.5, 1.5); }
  cx.fillStyle = 'rgba(10,15,30,0.35)';
  for (let i = 0; i < w; i += 26) { const hh = 30 + ((i * 13) % 40); cx.fillRect(i, h - 40 - hh, 22, hh); }
  const ground = h - 34;
  cx.fillStyle = '#2a3148'; cx.fillRect(0, ground, w, 34);
  cx.fillStyle = '#3a4360'; cx.fillRect(0, ground, w, 8);
  cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.setLineDash([12, 10]); cx.beginPath(); cx.moveTo(0, ground + 22); cx.lineTo(w, ground + 22); cx.stroke(); cx.setLineDash([]);
  if (!st || !st.branches.length) {
    cx.fillStyle = 'rgba(255,255,255,.7)'; cx.font = '600 14px system-ui'; cx.textAlign = 'center';
    cx.fillText('Burada şubelerin yükselecek', w / 2, ground - 40); cx.textAlign = 'left';
    return;
  }
  cityLayout(w);
  for (const L of layout) {
    const b = L.b, s = SEC[b.sec];
    if (!bornAt.has(b.id)) bornAt.set(b.id, fresh ? -10 : cityTime);
    const age = cityTime - bornAt.get(b.id);
    const grow = Math.min(1, age / 0.7);
    const bh = (34 + b.lvl * 13) * Math.max(0.02, easeOutBack(grow));
    const y = ground - bh;
    cx.fillStyle = s.color; cx.fillRect(L.x, y, L.w, bh);
    cx.fillStyle = 'rgba(0,0,0,.18)'; cx.fillRect(L.x + L.w * 0.7, y, L.w * 0.3, bh);
    for (let wy = y + 8; wy < ground - 14; wy += 11) for (let wx = L.x + 4; wx < L.x + L.w - 6; wx += 9) {
      cx.fillStyle = night > 0.45 ? (((wx * 7 + wy * 3) | 0) % 5 ? '#fde047' : '#3a3f55') : 'rgba(255,255,255,.45)';
      cx.fillRect(wx, wy, 5, 6);
    }
    cx.fillStyle = '#1a1f2e'; cx.fillRect(L.x + L.w / 2 - 4, ground - 12, 8, 12);
    if (L.w >= 24) { cx.font = Math.min(18, L.w * 0.5) + 'px system-ui'; cx.textAlign = 'center'; cx.fillText(s.icon, L.x + L.w / 2, y - 4); cx.textAlign = 'left'; }
    // yeni bina: etrafında parıltı
    if (age < 1.4) {
      cx.fillStyle = 'rgba(255,213,79,' + (1 - age / 1.4) + ')';
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + age * 3, r = 10 + age * 30; cx.fillRect(L.x + L.w / 2 + Math.cos(a) * r - 1.5, y + bh / 2 + Math.sin(a) * r - 1.5, 3, 3); }
    }
    if (b.last.stockout && Math.sin(cityTime * 8) > 0) { cx.fillStyle = '#f06b72'; cx.font = '800 16px system-ui'; cx.textAlign = 'center'; cx.fillText('!', L.x + L.w / 2, y + 16); cx.textAlign = 'left'; }
    // Pazar Lideri binası: çatıda yanıp sönen ikaz ışığı
    if (st.regions.leaders[b.reg] && grow >= 1) {
      const on = Math.sin(cityTime * 5 + b.id) > 0;
      cx.fillStyle = '#475569'; cx.fillRect(L.x + L.w / 2 - 0.75, y - 7, 1.5, 7);
      cx.fillStyle = on ? '#ef4444' : 'rgba(239,68,68,.25)'; cx.beginPath(); cx.arc(L.x + L.w / 2, y - 8, on ? 2.6 : 2, 0, Math.PI * 2); cx.fill();
      if (on && night > 0.3) { cx.fillStyle = 'rgba(239,68,68,.18)'; cx.beginPath(); cx.arc(L.x + L.w / 2, y - 8, 7, 0, Math.PI * 2); cx.fill(); }
    }
    const auto = b.autoStock && b.autoPrice && b.autoStaff;
    if (auto) { cx.fillStyle = '#35c58a'; cx.beginPath(); cx.arc(L.x + L.w - 5, y + 5, 3, 0, Math.PI * 2); cx.fill(); }
    L.top = y;
    const rate = speed * Math.min(3, (b.last.sold / Math.max(1e-9, s.D)) * 1.2);
    if (Math.random() < rate * dt && walkers.length < 80) {
      const fromLeft = Math.random() < 0.5;
      walkers.push({ x: fromLeft ? -6 : w + 6, tx: L.x + L.w / 2, y: ground + 3 + Math.random() * 4, c: ['#ffcc80', '#90caf9', '#f48fb1', '#a5d6a7', '#fff59d'][Math.floor(Math.random() * 5)], v: 30 + Math.random() * 25 });
    }
  }
  for (const p of walkers) {
    const dir = Math.sign(p.tx - p.x);
    p.x += dir * p.v * dt * Math.max(1, Math.min(speed, 3));
    if (Math.abs(p.tx - p.x) < 2) p.done = true;
    cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y - 7, 2.6, 0, Math.PI * 2); cx.fill();
    cx.fillRect(p.x - 2, p.y - 4, 4, 6);
  }
  walkers = walkers.filter(p => !p.done);
  for (const t of trucks) {
    t.x += 120 * dt * Math.max(1, Math.min(speed, 3));
    cx.fillStyle = '#eceff1'; cx.fillRect(t.x - 22, ground + 12, 18, 10);
    cx.fillStyle = '#42a5f5'; cx.fillRect(t.x - 4, ground + 15, 8, 7);
    cx.fillStyle = '#111'; cx.beginPath(); cx.arc(t.x - 17, ground + 23, 2.5, 0, 7); cx.arc(t.x + 1, ground + 23, 2.5, 0, 7); cx.fill();
    if (t.x > w + 30) t.done = true;
  }
  trucks = trucks.filter(t => !t.done);
  // binalardan yükselen gelir yazıları
  cx.textAlign = 'center'; cx.font = '700 11px system-ui';
  for (const f of floats) {
    const L = layout.find(l => l.b.id === f.id);
    f.t += dt;
    if (!L || f.t > 1.3) { f.done = true; continue; }
    cx.fillStyle = 'rgba(255,224,102,' + (1 - f.t / 1.3) + ')';
    cx.fillText(f.text, L.x + L.w / 2, (L.top || ground - 40) - 8 - f.t * 22);
  }
  cx.textAlign = 'left';
  floats = floats.filter(f => !f.done);
}

