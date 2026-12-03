'use strict';
// ui/format-audio.js — Para/sayı biçimlendirme ve prosedürel ses.

// ============================ BİÇİMLENDİRME ============================
function money(n) {
  const neg = n < 0, a = Math.abs(n);
  let s;
  if (a >= 1e9) s = (a / 1e9).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' Mr';
  else if (a >= 1e6) s = (a / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' Mn';
  else if (a >= 1e4) s = (a / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' Bin';
  else s = a.toLocaleString('tr-TR', { maximumFractionDigits: a < 100 ? 1 : 0 });
  return (neg ? '−' : '') + '₺' + s;
}
// dar ekranlarda (≤380px) üst paneldeki kasa 3 anlamlı basamakla gösterilir: ₺888,88 Mn → ₺889 Mn
const narrowMQ = window.matchMedia ? window.matchMedia('(max-width:380px)') : null;
function moneyTop(n) {
  if (!narrowMQ || !narrowMQ.matches) return money(n);
  const a = Math.abs(n), u = a >= 1e9 ? [1e9, ' Mr'] : a >= 1e6 ? [1e6, ' Mn'] : a >= 1e4 ? [1e3, ' Bin'] : null;
  if (!u) return money(n);
  const v = a / u[0];
  return (n < 0 ? '−' : '') + '₺' + v.toLocaleString('tr-TR', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 }) + u[1];
}
function qty(n) { return n >= 100 ? Math.round(n).toLocaleString('tr-TR') : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }); }
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ============================ SES ============================
// Tüm sesler Web Audio API ile anında sentezlenir; harici ses dosyası yok. 🔊 butonu hepsini susturur.
const params = new URLSearchParams(location.search);
let muted = params.has('mute');
try { if (!params.has('mute') && localStorage.getItem('holding-mute') === '1') muted = true; } catch (e) { /* yok */ }
let actx = null, noiseBuf = null;
function audio() {
  if (muted) return null;
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(f, dur, type, vol, when, f2) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
// filtrelenmiş beyaz gürültü: kasa çekmecesi, kağıt hışırtısı, "vuuş" efektleri için
function noise(dur, vol, when, f1, f2) {
  const a = audio(); if (!a) return;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + (when || 0), src = a.createBufferSource(), flt = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; flt.type = 'bandpass'; flt.Q.value = 1.2;
  flt.frequency.setValueAtTime(f1 || 3000, t); if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt).connect(g).connect(a.destination); src.start(t); src.stop(t + dur + 0.02);
}
const SFX = {
  coin: () => { noise(0.05, 0.05, 0, 5000); tone(1568, 0.07, 'square', 0.04, 0.02); tone(2093, 0.22, 'square', 0.04, 0.08); }, // ka-çing
  cash: () => { tone(1760, 0.05, 'sine', 0.025); tone(2349, 0.08, 'sine', 0.02, 0.04); },               // günlük gelir pıtırtısı
  click: () => tone(600, 0.05, 'triangle', 0.06),
  error: () => tone(160, 0.18, 'sawtooth', 0.06),
  good: () => [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.08)),
  bad: () => [330, 262].forEach((f, i) => tone(f, 0.22, 'sine', 0.08, i * 0.12)),
  hire: () => [660, 880, 1175].forEach((f, i) => tone(f, 0.09, 'triangle', 0.05, i * 0.05)),
  build: () => { noise(0.18, 0.05, 0, 300, 1200); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.035, 0.05 + i * 0.06)); },
  alert: () => { for (let i = 0; i < 2; i++) { tone(880, 0.12, 'square', 0.045, i * 0.26); tone(622, 0.12, 'square', 0.045, i * 0.26 + 0.13); } },
  card: () => { noise(0.3, 0.06, 0, 400, 2600); tone(440, 0.2, 'triangle', 0.05, 0.12); tone(587, 0.25, 'triangle', 0.05, 0.22); },
  heart: () => { tone(110, 0.25, 'sine', 0.14, 0, 55); tone(98, 0.3, 'sine', 0.12, 0.18, 45); },
  levelup: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.04, i * 0.09)); [1047, 1319, 1568].forEach(f => tone(f, 0.7, 'triangle', 0.04, 0.4)); noise(0.6, 0.02, 0.4, 6000, 9000); },
  synergy: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'sine', 0.05, i * 0.07)),
  deal: () => { SFX.coin(); [392, 494, 587, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.05, 0.15 + i * 0.08)); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.08, i * 0.12)),
};

