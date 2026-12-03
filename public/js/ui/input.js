'use strict';
// ui/input.js — Girdi: tıklama, klavye ve form olayları.

// ---- girdi ----
document.addEventListener('pointerdown', () => { pointerDown = true; });
document.addEventListener('pointerup', () => { pointerDown = false; holdUntil = performance.now() + 120; });
document.addEventListener('pointercancel', () => { pointerDown = false; });
const CONFIRM_A = new Set(['buyRival', 'buyTurn', 'buyHome', 'buildMega', 'loan', 'holdBuy', 'holdTake', 'holdMerge', 'ipo', 'ipoIssue']);
// v26: öncelikli konudan gelince ilgili şube kartı ekrana getirilir ve kısa süre vurgulanır
function focusBranch(id) {
  if (id == null || id === '') { window.scrollTo({ top: 0 }); return; }
  const c = document.querySelector('.branchCard[data-branch="' + id + '"]');
  if (!c) { window.scrollTo({ top: 0 }); return; }
  c.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  c.classList.add('focusFlash'); holdUntil = performance.now() + 1500;
  setTimeout(() => c.classList.remove('focusFlash'), 1600);
}
function panelClick(e) {
  const el = e.target.closest('[data-a],[data-open],[data-tabgo]');
  if (!el || !st) return;
  if (el.dataset.tabgo && !el.dataset.a) { if (tabLock(el.dataset.tabgo)) { SFX.error(); toast(tabLockText(el.dataset.tabgo), 'bad'); return; } tab = el.dataset.tabgo; if (el.dataset.ht) holdTab = el.dataset.ht; if (el.dataset.ft) finTab = el.dataset.ft; view = el.dataset.open || null; if (view) { brFilter = 'all'; brView = null; brOpen.clear(); } SFX.click(); renderAll(true); focusBranch(el.dataset.br); return; }
  if (el.dataset.open && !el.dataset.a) { if (st && st.tut && !st.tut.done) { st.tut.f.view = true; tutTick(st); } if (view !== el.dataset.open) { brFilter = 'all'; brView = null; brOpen.clear(); } view = el.dataset.open; SFX.click(); renderAll(true); window.scrollTo({ top: 0 }); return; }
  const a = el.dataset.a, id = el.dataset.id ? +el.dataset.id : null, d = el.dataset.d ? +el.dataset.d : 0;
  // v18: pahalı ve geri dönüşü zor işlemler ikinci dokunuşta onaylanır (3 sn içinde)
  if (CONFIRM_A.has(a) && !el.disabled && el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Emin misin? Tekrar dokun'; holdUntil = performance.now() + 3000; SFX.click(); return; }
  switch (a) {
    case 'back': view = null; SFX.click(); renderAll(true); return;
    case 'muteAlert': doAction('muteAlert', el.dataset.k); return;
    case 'setLever': doAction('setLever', el.dataset.sec, el.dataset.k, +el.dataset.i); return;
    case 'alertsOpen': alertsOpen = !alertsOpen; SFX.click(); renderAll(true); return;
    case 'prioOpen': prioOpen = !prioOpen; SFX.click(); renderAll(true); return;
    case 'secCat': secCat = el.dataset.k; SFX.click(); renderAll(true); return;
    case 'setTpl': doAction('setTpl', el.dataset.sec, el.dataset.id ? +el.dataset.id : null); return;
    case 'tutOff': st.tut.off = true; SFX.click(); renderAll(true); save(); return;
    case 'tutToggle': if (!st.tut.done || st.tut.off) { if (st.tut.off) { st.tut.done = false; tutTick(st); st.tut.off = false; } else st.tut.off = true; } /* açarken geçilmiş adımlar ödülsüz işaretlenir */ SFX.click(); renderAll(true); save(); return;
    case 'open': { const c = copySel[el.dataset.sec]; doAction('open', el.dataset.sec, c ? +c : null); return; }
    case 'enter': case 'campaign': case 'director': doAction(a, el.dataset.sec); return;
    case 'upgrade': doAction(a, id); return;
    case 'mech': doAction(a, id); return; // sektöre özgü gösterge eylemi
    case 'stock': doAction(a, id, stockDaysSel); return;
    case 'stockDays': stockDaysSel = +el.dataset.k; SFX.click(); renderAll(true); return;
    case 'stockAll': doAction('stockAll', el.dataset.sec, stockDaysSel); return;
    case 'price': case 'staff': doAction(a, id, d); return;
    case 'toggle': doAction('toggle', id, el.dataset.k); return;
    case 'decide': doAction('decide', +el.dataset.i); return;
    case 'term': loanTerm = +el.dataset.t; SFX.click(); renderAll(true); return;
    case 'fintab': finTab = el.dataset.t; SFX.click(); renderAll(true); return;
    case 'feedtab': feedTab = el.dataset.t; SFX.click(); renderAll(true); return;
    case 'sbuy': doAction('stockBuy', el.dataset.id, Math.floor(st.cash * +el.dataset.f)); return;
    case 'ssell': doAction('stockSell', el.dataset.id, +el.dataset.f); return;
    case 'buyProp': doAction('buyProp', el.dataset.k); return;
    case 'sellProp': doAction('sellProp', id); return;
    case 'buyLux': doAction('buyLux', el.dataset.k); return;
    case 'upgradeAll': case 'fillStaff': doAction(a, el.dataset.sec); return;
    case 'holdtab': holdTab = el.dataset.t; SFX.click(); renderAll(true); return;
    case 'holdOpen': { const k = el.dataset.k; if (holdOpen.has(k)) holdOpen.delete(k); else holdOpen.add(k); SFX.click(); renderAll(true); return; }
    case 'holdBuy': case 'holdSell': case 'holdPact': case 'holdTake': case 'holdMerge': case 'bonusC': doAction(a, el.dataset.k); return;
    case 'pressAct': doAction('pressAct', +el.dataset.k); return;
    case 'ipo': doAction('ipo', +el.dataset.d); return;
    case 'ipoIssue': case 'ipoBuyback': doAction(a); return;
    case 'seccfg': { const k = el.dataset.sec; if (secCfgOpen.has(k)) secCfgOpen.delete(k); else secCfgOpen.add(k); SFX.click(); renderAll(true); return; }
    case 'region': doAction('setRegion', el.dataset.k); return;
    case 'bid': doAction('bidTender', id, tenderMargin[id] != null ? tenderMargin[id] : BID_DEF, !!tenderFast[id]); return;
    case 'tfast': tenderFast[id] = el.dataset.k === '1'; SFX.click(); renderAll(true); return;
    case 'negoStart': doAction('negoStart', el.dataset.kind, el.dataset.kind === 'rival' ? +el.dataset.ref : el.dataset.ref); return;
    case 'negoOffer': doAction('negoOffer', +el.dataset.d); return;
    case 'negoAccept': case 'negoLeave': doAction(a); return;
    case 'buyTurn': doAction('buyTurn', id); return;
    case 'acceptGoal': doAction('acceptGoal', id); return;
    case 'dropGoal': {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Emin misin? (⭐ ' + GOAL_FAIL_REP + ')'; holdUntil = performance.now() + 3000; return; }
      doAction('dropGoal'); return;
    }
    case 'brf': brFilter = el.dataset.k; SFX.click(); renderAll(true); return;
    case 'brv': brView = el.dataset.k; brOpen.clear(); SFX.click(); renderAll(true); return;
    case 'brx': if (brOpen.has(id)) brOpen.delete(id); else brOpen.add(id); SFX.click(); renderAll(true); return;
    case 'setSpec': doAction('setSpec', el.dataset.sec, el.dataset.k === 'none' ? null : el.dataset.k); return;
    case 'order': doAction('setOrder', el.dataset.id, el.dataset.k, +el.dataset.v); return;
    case 'policy': doAction('setPolicy', el.dataset.k); return;
    case 'austerity': doAction('austerity'); return;
    case 'buyHome': doAction('buyHome', el.dataset.k, el.dataset.m === '1'); return;
    case 'sellHome': case 'payHome': doAction(a, el.dataset.k); return;
    case 'salary': doAction('setSalary', +el.dataset.t); return;
    case 'dividend': case 'inject': doAction(a, +el.dataset.f); return;
    case 'hireC': case 'transferC': case 'buildMega': doAction(a, el.dataset.k); return;
    case 'fireC': {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Emin misin?'; holdUntil = performance.now() + 3000; return; }
      doAction('fireC', el.dataset.k); return;
    }
    case 'loan': doAction('loan', +el.dataset.amt, loanTerm, loanVar); return;
    case 'starterLoan': doAction('loan', +el.dataset.amt, STARTER_TERM, false); return;
    case 'loanVar': loanVar = el.dataset.k === '1'; SFX.click(); renderAll(true); return;
    case 'repay': case 'buyRival': doAction(a, id); return;
    case 'perk': { const r = buyPerk(meta, el.dataset.k); if (r === true) { saveMeta(); SFX.coin(); } else { SFX.error(); toast(r, 'bad'); } renderAll(true); return; }
    case 'prestige': openPrestige(); return;
    case 'setMode': doAction('setMode', el.dataset.sec, el.dataset.k); return;
    case 'setStrat': doAction('setStrat', el.dataset.sec, el.dataset.k); return;
    case 'setMgr': doAction('setMgrTier', el.dataset.sec, +el.dataset.k); return;
    case 'applyTip': doAction('applyTip', id); return;
    case 'setAllSec':
      for (const k of ['autoStock', 'autoPrice', 'autoStaff']) act(st, 'setAll', k, el.dataset.on === '1', el.dataset.sec);
      if (el.dataset.on === '1') SFX.hire(); else SFX.click();
      renderAll(true); save(); return;
    case 'setAll': doAction('setAll', el.dataset.k, el.dataset.on === '1'); return;
    case 'setDefault': doAction('setDefault', el.dataset.k, !st.settings[el.dataset.k]); return;
    case 'sell': {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Emin misin? Tekrar dokun'; holdUntil = performance.now() + 3000; return; }
      doAction('sell', id); return;
    }
    case 'save': if (save()) toast('Kaydedildi.', 'good'); else toast(saveState.otherTab ? 'Oyun başka sekmede açık; bu sekme kaydetmiyor.' : 'Kaydedilemedi: tarayıcı depolaması dolu ya da kapalı. Yedeği indir.', 'bad'); return;
    case 'exportSave': exportSave(); return;
    case 'importSave': $('importFile').click(); return;
    case 'reset': {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Emin misin? Kayıt silinecek'; holdUntil = performance.now() + 3000; return; }
      try { localStorage.removeItem('holding-save-v1'); } catch (err) { /* yok */ }
      newGame(); return;
    }
  }
}
$('panel').addEventListener('click', panelClick);
$('tip').addEventListener('click', panelClick); // v24: uyarı merkezi düğmeleri
// v18: grafik ve gösterge ipuçları: fareyle üzerine gelince ya da dokununca
function showTip(e) {
  const el = e.target.closest && e.target.closest('[data-tip]'); const tip = $('chartTip');
  if (!el || !$('panel').contains(el)) { if (e.type !== 'pointermove' || !tip.classList.contains('hidden')) tip.classList.add('hidden'); return; }
  tip.textContent = el.dataset.tip; tip.classList.remove('hidden');
  const w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
  tip.style.left = Math.max(6, Math.min(vw - w - 6, e.clientX - w / 2)) + 'px';
  tip.style.top = Math.max(6, e.clientY - h - 14) + 'px';
}
$('panel').addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') showTip(e); });
document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') showTip(e); });
$('panel').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') $('chartTip').classList.add('hidden'); });
window.addEventListener('scroll', () => $('chartTip').classList.add('hidden'), { passive: true });
$('panel').addEventListener('change', (e) => {
  const el = e.target.closest('[data-sel="region"]'); if (el && st) doAction('setRegion', el.value);
  const cp = e.target.closest('[data-sel="copyFrom"]'); if (cp && st) { copySel[cp.dataset.sec] = cp.value; renderAll(true); } // v24
});
$('cardModal').addEventListener('click', panelClick);
$('negoModal').addEventListener('click', panelClick);
$('panel').addEventListener('input', (e) => { const el = e.target.closest('[data-tm]'); if (el) tenderSlide(el); });
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (tabLock(b.dataset.tab)) { audio(); SFX.error(); toast(tabLockText(b.dataset.tab), 'bad'); return; }
  tab = b.dataset.tab; if (tab !== 'sectors') view = null; else if (b.classList.contains('on')) view = null;
  SFX.click(); renderAll(true);
  if (window.scrollY > 200) window.scrollTo({ top: 0 });
});
$('cashBox').addEventListener('click', () => { if (!st) return; audio(); SFX.click(); toggleSum(); });
$('sumCard').addEventListener('click', (e) => {
  const el = e.target.closest('[data-sum]'); if (!el || !st) return;
  const a = el.dataset.sum; toggleSum(false); SFX.click();
  if (a === 'report') { tab = 'report'; view = null; renderAll(true); }
  else if (a === 'board' && !tabLock('holding')) { tab = 'holding'; holdTab = 'board'; view = null; renderAll(true); }
});
document.addEventListener('pointerdown', (e) => { if (sumOpen && !e.target.closest('#sumCard,#cashBox')) toggleSum(false); });
$('speed').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  speed = +b.dataset.speed; audio(); SFX.click(); renderTop();
});
$('mute').addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('holding-mute', muted ? '1' : '0'); } catch (e) { /* yok */ }
  if (muted && actx) actx.suspend(); else { audio(); SFX.click(); }
  renderTop();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && st) { // kapatılabilir pencereler: özet kartı, pazarlık, çevrimdışı brifing, prestij
    if (sumOpen) { toggleSum(false); return; }
    if (st.nego) { doAction('negoLeave'); return; }
    if (offlineOpen) { const b = $('btnClaim'); if (b) b.click(); return; }
    if (!$('prestigeScreen').classList.contains('hidden')) { const b = document.querySelector('#prestigeBody [data-p="cancel"]'); if (b) b.click(); return; }
  }
  if (!st || e.target.tagName === 'INPUT') return;
  if (e.key === ' ') { e.preventDefault(); speed = speed ? 0 : 1; renderTop(); }
  else if (e.key === '1') { speed = 1; renderTop(); } else if (e.key === '2') { speed = 3; renderTop(); } else if (e.key === '3') { speed = 10; renderTop(); }
  else if (e.key === 'm' || e.key === 'M') $('mute').click();
});
$('btnNew').addEventListener('click', () => { audio(); SFX.good(); newGame(null, startProfile); });
function renderTitle() {
  $('profiles').innerHTML = PROFILES.map(p => `<button data-prof="${p.id}" role="radio" aria-checked="${p.id === startProfile}"><span class="pi">${p.icon}</span><span><b>${esc(p.name)}</b>${p.id === 'esnaf' ? ' <span class="sub">(varsayılan)</span>' : ''}<br><span class="sub">${esc(p.txt)}</span></span></button>`).join('');
  // kayıtlı oyun ya da rekor varsa hedef ilerlemesi
  let nw = best || 0;
  try { const raw = localStorage.getItem('holding-save-v1'); if (raw && !params.has('fresh')) { const sv = JSON.parse(raw); nw = Math.max(nw, sv.peak || 0); } } catch (e) { /* yok */ }
  $('titleGoal').innerHTML = nw > 0 ? `<div class="kv"><span>Rekor net değer</span><span>${money(nw)} / ${money(WIN_NW)}</span></div><div class="bar"><i style="width:${Math.min(100, Math.max(1, nw / WIN_NW * 100))}%;background:var(--gold)"></i></div>` : '';
}
$('profiles').addEventListener('click', (e) => { const b = e.target.closest('[data-prof]'); if (!b) return; startProfile = b.dataset.prof; audio(); SFX.click(); renderTitle(); });
$('btnContinue').addEventListener('click', () => { const s = loadSave(); if (s) { audio(); SFX.good(); startGame(s); } });
$('btnImport').addEventListener('click', () => $('importFile').click());
$('btnEndA').addEventListener('click', () => { st.wonAck = true; $('endScreen').classList.add('hidden'); speed = 1; renderAll(true); save(); });
$('btnEndB').addEventListener('click', () => { try { localStorage.removeItem('holding-save-v1'); } catch (e) { /* yok */ } newGame(); });
$('btnPrestige').addEventListener('click', () => { audio(); SFX.click(); openPrestige(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  else if (st && !offlineOpen) checkOffline(); // sekmeye uzun süre sonra dönüldüyse
});


// v26 (erişilebilirlik): açılan pencerede odak içeride başlar, Tab pencere dışına çıkmaz, kapanınca önceki öğeye döner
const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])';
const shownEl = (e) => e.getClientRects().length > 0; // offsetParent sabit konumlu katmanda her zaman null
const openModal = () => [...document.querySelectorAll('.overlay')].reverse().find(o => !o.classList.contains('hidden') && shownEl(o));
const modalReturn = new Map();
function syncModalFocus(o) {
  const shown = !o.classList.contains('hidden');
  if (shown && !modalReturn.has(o)) {
    modalReturn.set(o, document.activeElement);
    requestAnimationFrame(() => { if (!o.contains(document.activeElement)) o.focus({ preventScroll: true }); }); // düğmeye değil pencereye: Boşluk tuşu yanlışlıkla seçenek seçmesin
  } else if (!shown && modalReturn.has(o)) {
    const back = modalReturn.get(o); modalReturn.delete(o);
    if (back && document.contains(back) && !openModal()) back.focus({ preventScroll: true });
  }
}
for (const o of document.querySelectorAll('.overlay')) {
  if (!o.hasAttribute('tabindex')) o.tabIndex = -1;
  new MutationObserver(() => syncModalFocus(o)).observe(o, { attributes: true, attributeFilter: ['class'] });
  syncModalFocus(o);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const o = openModal(); if (!o) return;
  const f = [...o.querySelectorAll(FOCUSABLE)].filter(shownEl);
  if (!f.length) { e.preventDefault(); o.focus(); return; }
  const first = f[0], last = f[f.length - 1];
  if (!o.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
