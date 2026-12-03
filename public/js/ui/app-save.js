'use strict';
// ui/app-save.js — Arayüz durumu, prestij kaydı, bildirimler, kayıt/yükleme ve startGame.

// ============================ ARAYÜZ ============================
const $ = (id) => document.getElementById(id);
let st = null;
let speed = 1, tab = 'sectors', view = null; // view: açık sektör kimliği
let loanTerm = 1, loanVar = false, finTab = 'bank';
const DAY_SEC = 4;           // v9: 1x hızda bir gün 4 saniye (daha rahat takip); 3x ≈ 1,3 sn, 10x = 0,4 sn
let acc = 0, dirty = true, holdUntil = 0, lastRender = 0, pointerDown = false;
let best = 0, inAction = false, botRunning = false;
const freshCards = new Set(), flashToggles = new Set();
try { best = parseFloat(localStorage.getItem('holding-best') || '0') || 0; } catch (e) { best = 0; }

// ---- Kurucu Vizyonu (prestij) kaydı: oyun kaydından ayrı tutulur, yeni oyun onu silmez ----
const META_KEY = 'holding-meta-v1';
let meta = loadMeta();
function loadMeta() {
  if (params.has('fresh')) return emptyMeta();
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (!m || typeof m.vision !== 'number') return emptyMeta();
    return Object.assign(emptyMeta(), m, { perks: Object.assign({}, m.perks || {}) });
  } catch (e) { return emptyMeta(); }
}
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* yok */ } }

const toastSeen = new Map();
function onLog(text, kind) {
  if (!st || botRunning) return;
  if (kind === 'rank') return;                       // terfi kendi ekranıyla kutlanır
  if (!kind && !inAction) return;                    // v24: arka plandaki nötr kayıtlar yalnızca günlüğe ve habere yazılır
  const now = performance.now(), key = String(text).slice(0, 48);
  if (toastSeen.get(key) > now - 8000) return; toastSeen.set(key, now); if (toastSeen.size > 60) toastSeen.clear(); // v24: aynı bildirim üst üste gelmez
  toast(text, kind === 'syn' || kind === 'deal' || kind === 'open' || kind === 'loan' || kind === 'lux' || kind === 'unlock' ? 'good' : kind);
  if (inAction) return;                              // oyuncu eylemlerinin sesi doAction'da
  if (kind === 'bad') SFX.bad(); else if (kind === 'good') SFX.good();
  else if (kind === 'lux') { SFX.levelup(); confetti(); }
  else if (kind === 'syn') SFX.synergy(); else if (kind === 'open') SFX.build(); else if (kind === 'deal') SFX.coin();
}
function onHeart() {
  const h = $('hearts'); h.classList.remove('hit'); void h.offsetWidth; h.classList.add('hit');
  SFX.heart(); setTimeout(() => SFX.alert(), 250);
}
function onRankUp(ri) { showRankUp(ri); }
function onRestructure() { if (!botRunning) setTimeout(() => SFX.alert(), 500); }
function onCard() { if (!botRunning) SFX.card(); dirty = true; }

function toast(text, kind) {
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = text;
  $('toasts').appendChild(el);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => el.remove(), 3800);
}
function showRankUp(ri) {
  const box = $('rankUp');
  box.innerHTML = `<div class="ru" role="status"><div class="big">${RANK_INFO[ri].icon}</div><div><h2>YENİ UNVAN: ${esc(RANKS[ri][1])}</h2><div class="sub">Kilidi açıldı: ${esc(RANK_INFO[ri].unlock)}</div></div></div>`;
  SFX.levelup();
  confetti();
  clearTimeout(showRankUp.t1); clearTimeout(showRankUp.t2);
  showRankUp.t1 = setTimeout(() => { const r = box.querySelector('.ru'); if (r) r.classList.add('out'); }, 2000);
  showRankUp.t2 = setTimeout(() => { box.innerHTML = ''; }, 2450);
}
function confetti() {
  const colors = ['#ffd54f', '#66bb6a', '#4fc3f7', '#f06292', '#ff8a65'];
  for (let i = 0; i < 36; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = (Math.random() * 100) + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
    c.style.animationDelay = (Math.random() * 0.4) + 's';
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3800);
  }
}

// QA: kayıt durumu. Yazma hatası artık sessizce yutulmaz; başka sekme kaydı devraldıysa bu sekme üstüne yazmaz.
const saveState = { ok: true, at: 0, day: 0, err: '', otherTab: false };
const TAB_ID = Math.random().toString(36).slice(2);
function saveWarn(html) { const w = $('saveWarn'); if (!html) { w.classList.add('hidden'); w.innerHTML = ''; return; } w.innerHTML = html; w.classList.remove('hidden'); }
function save() {
  if (!st) return false;
  if (saveState.otherTab) return false;
  if (!offlineOpen) st.lastSeen = Date.now(); // çevrimdışı kazanç için son aktif zaman
  try {
    localStorage.setItem('holding-save-v1', JSON.stringify(st));
    if (!saveState.ok) { toast('💾 Kayıt yeniden çalışıyor.', 'good'); saveWarn(''); }
    saveState.ok = true; saveState.at = Date.now(); saveState.day = st.day; saveState.err = '';
  } catch (e) {
    if (saveState.ok) saveWarn('<span>⚠️ <b>Oyun kaydedilemedi</b> (' + esc(e && e.name || 'depolama hatası') + '). Tarayıcı depolaması dolu ya da kapalı olabilir. İlerlemeni kaybetmemek için yedeği indir.</span><button class="btn small" data-sw="export">⬇ Yedek</button>');
    saveState.ok = false; saveState.err = String(e && e.name || e);
  }
  if (st.peak > best) { best = st.peak; try { localStorage.setItem('holding-best', String(best)); } catch (e) { /* yok */ } }
  return saveState.ok;
}
function claimTab() { try { localStorage.setItem('holding-tab', TAB_ID + ':' + Date.now()); } catch (e) { /* yok */ } }
// Aynı oyun ikinci bir sekmede açılıp oynanırsa, eski sekme durur ve kaydı ezmez (son açılan sekme kazanır).
window.addEventListener('storage', (e) => {
  if (!st || saveState.otherTab || (e.key !== 'holding-tab' && e.key !== 'holding-save-v1')) return;
  if (e.key === 'holding-tab' && e.newValue && e.newValue.startsWith(TAB_ID)) return;
  saveState.otherTab = true; speed = 0; renderTop();
  saveWarn('<span>⚠️ <b>Oyun başka bir sekmede açıldı.</b> Kayıtlar birbirini ezmesin diye bu sekme durdu ve kaydetmiyor.</span><button class="btn small" data-sw="reload">Burada devam et</button>');
});
function exportSave() {
  if (!st) return;
  const blob = new Blob([JSON.stringify(st)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'holding-baskani-gun-' + st.day + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('⬇ Yedek indirildi.', 'good');
}
// Kayıt metnini doğrular ve güncel sürüme taşır; geçersizse null (loadSave ve içe aktarma aynı kuralı kullanır)
function parseSave(raw) {
  try {
    const s = JSON.parse(raw);
    if (!s || !(s.v >= 1 && s.v <= SAVE_VERSION) || !Array.isArray(s.branches) || !s.sectors) return null;
    return migrate(s);
  } catch (e) { return null; }
}
$('saveWarn').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sw]'); if (!b) return;
  if (b.dataset.sw === 'export') exportSave();
  else if (b.dataset.sw === 'reload') location.reload();
});
$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  const s = parseSave(await f.text());
  if (!s) { toast('Yedek dosyası okunamadı ya da geçersiz.', 'bad'); return; }
  saveState.otherTab = false; saveWarn('');
  startGame(s);
  const ok = save();
  toast(ok ? '📂 Yedek yüklendi ve kaydedildi (gün ' + s.day + ').' : '📂 Yedek yüklendi ama kaydedilemedi.', ok ? 'good' : 'bad');
});
// Kayıt anahtarı v1 ile aynı kalır; eski (v1/v2) kayıtlar migrate() ile güvenle güncel sürüme taşınır.
function loadSave() {
  if (params.has('fresh')) return null;
  try {
    const raw = localStorage.getItem('holding-save-v1');
    return raw ? parseSave(raw) : null;
  } catch (e) { return null; }
}

function startGame(state) {
  st = state;
  view = null; tab = state.unlockedTabs && state.unlockedTabs.holding ? 'report' : 'sectors'; holdTab = 'board'; // v18: holding açıldıysa terminal ana ekran acc = 0; speed = 1; sumOpen = false; $('sumCard').classList.add('hidden');
  for (const b of document.querySelectorAll('#tabs button')) b.dataset.lk = '__';
  $('title').classList.add('hidden');
  $('endScreen').classList.add('hidden');
  $('prestigeScreen').classList.add('hidden');
  disp.cash = st.cash; disp.nw = netWorth(st); disp.init = true;
  cityFresh = true; bornAt.clear(); walkers = []; trucks = []; floats = [];
  $('offlineModal').classList.add('hidden'); offlineOpen = false;
  saveState.otherTab = false; saveWarn(saveState.ok ? '' : $('saveWarn').innerHTML); claimTab();
  dirty = true; renderAll(true);
  rebuildTicker();
  checkOffline();
}

