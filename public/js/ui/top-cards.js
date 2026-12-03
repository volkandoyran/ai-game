'use strict';
// ui/top-cards.js — Üst panel, şirket kartı, uyarılar, karar kartı ve pazarlık pencereleri.

// ---- çizimler ----
let rankTier = -1;
// v24: şirket kartı (rütbe rozeti, net değer, sıradaki rütbeye ilerleme) ve masaüstü sayfa başlığı
const PAGE_SUB = { report: 'Holding paneli: değer, nakit, tahmin ve riskler', sectors: 'İşletmelerin ve girebileceğin yeni sektörler', holding: 'Yönetim, kariyer, büyüme ve rakipler', finance: 'Banka, ihaleler, borsa ve gayrimenkul', news: 'Kriz masası, gündem ve haber akışı', settings: 'Otomasyon, kayıt ve oyun ayarları' };
function rankProg(ri) {
  const nw = netWorth(st), nx = RANKS[ri + 1];
  if (!nx) return { nw, pct: 100, next: null };
  const lo = RANKS[ri][0], hi = nx[0];
  // rütbe eşikleri 10 kat arttığı için ilerleme logaritmik ölçülür (ilk rütbede doğrusal): çubuk düzenli dolar
  const pct = lo > 0 ? Math.log(Math.max(lo, nw) / lo) / Math.log(hi / lo) * 100 : Math.max(0, nw) / hi * 100;
  return { nw, pct: Math.max(0, Math.min(100, pct)), next: ri + 1, left: Math.max(0, hi - nw) };
}
let coKey = '';
function renderCo(ri) {
  const P = rankProg(ri), T = TAB_LABEL[tab] || ['', ''];
  const key = [ri, Math.round(P.pct), money(P.nw), P.left == null ? '' : money(P.left), tab, st.day, st.gen, st.ipo ? 1 : 0].join('|');
  if (key === coKey) return; coKey = key;
  $('coIcon').textContent = RANK_INFO[ri].icon;
  $('coLvl').textContent = ri + 1;
  $('coTag').textContent = st.ipo ? IPO_TICKER + ' · halka açık' : st.gen > 1 ? 'Global Holding #' + st.gen : ownedSecs(st).length + ' sektör · ' + st.branches.length + ' şube';
  $('coVal').textContent = money(P.nw);
  $('coBar').style.width = P.pct.toFixed(1) + '%';
  $('coBarWrap').setAttribute('aria-valuenow', Math.round(P.pct));
  $('coNext').textContent = P.next == null ? 'En yüksek rütbedesin' : 'Sıradaki rütbe: ' + RANK_INFO[P.next].icon + ' ' + RANKS[P.next][1] + ' · ' + money(P.left) + ' kaldı';
  $('pageTitle').textContent = T[1];
  $('pageSub').textContent = PAGE_SUB[tab] || '';
  const wp = Math.max(0, Math.min(100, P.nw / WIN_NW * 100));
  $('sideGoal').innerHTML = `<span class="sub">🎯 Holding Başkanlığı hedefi</span><b>${esc(money(WIN_NW))}</b><div class="coBar"><i style="width:${wp.toFixed(1)}%"></i></div><span class="sub">%${wp < 1 ? wp.toFixed(2) : Math.round(wp)} tamamlandı</span>`;
}
function renderTop() {
  const ti = Math.min(3, curRank(st)); // rütbe atmosferi: rank-tier-1/2/3
  if (ti !== rankTier) { document.body.classList.remove('rank-tier-1', 'rank-tier-2', 'rank-tier-3'); if (ti) document.body.classList.add('rank-tier-' + ti); rankTier = ti; }
  $('cash').style.color = st.cash < 0 ? 'var(--red)' : '';
  $('day').textContent = 'Gün ' + st.day + (st.gen > 1 ? ' · 🌍#' + st.gen : '');
  const ri = curRank(st);
  $('rank').textContent = RANKS[ri][1];
  renderCo(ri);
  const p = st.hist.length ? st.hist[st.hist.length - 1].profit : 0;
  void p;
  const rep = Math.round(st.rep);
  $('repPill').innerHTML = '⭐ <span class="' + (rep >= 50 ? 'pos' : rep < 30 ? 'neg' : '') + '">' + rep + '</span>';
  $('hearts').textContent = st.restructuringDays > 0 ? '⚖️ ' + st.restructuringDays + ' gün' : '❤'.repeat(Math.max(0, st.hearts)) + '♡'.repeat(Math.max(0, st.maxHearts - st.hearts));
  $('hearts').setAttribute('aria-label', st.restructuringDays > 0 ? 'Kayyum: ' + st.restructuringDays + ' gün kaldı' : 'Güven: ' + st.maxHearts + ' üzerinden ' + Math.max(0, st.hearts));
  $('walletPill').textContent = '👛 ' + money(st.personalWealth);
  const lt = st.lux.length ? LUXM[st.lux[st.lux.length - 1].id] : null;
  $('rank').title = 'Unvan' + (lt ? ' · Koleksiyon unvanı: ' + lt.title : '');
  if (sumOpen) renderSum();
  for (const b of document.querySelectorAll('#speed button')) b.classList.toggle('on', +b.dataset.speed === speed);
  $('mute').textContent = muted ? '🔇' : '🔊';
  const dots = tabLock('finance') || tabLock('holding') ? {} : {};
  if (!tabLock('finance')) dots.finance = (curRank(st) >= MA_RANK && st.rivals.length > 0) || st.loans.some(l => l.missed > 0) || st.activeTenders.some(t => !t.bid && tenderOk(t));
  dots.news = !!(st.press && st.press.open); // v23: Kriz Masası yanıt bekliyor
  if (!tabLock('holding')) dots.holding = st.won || st.restructuringDays > 0 || (st.goals.offers.length > 0 && !st.goals.active);
  for (const b of document.querySelectorAll('#tabs button')) {
    const lk = tabLock(b.dataset.tab);
    if ((b.dataset.lk || '') !== (lk || '')) {
      const was = b.dataset.lk;
      b.dataset.lk = lk || '';
      const T = TAB_LABEL[b.dataset.tab];
      b.innerHTML = lk ? `<span class="ti">🔒</span>${T[1]}<small>${lk}</small>` : `<span class="ti">${T[0]}</span>${T[1]}`;
      b.classList.toggle('locked', !!lk);
      if (was && !lk) { b.classList.remove('unlockAnim'); void b.offsetWidth; b.classList.add('unlockAnim'); }
    }
    b.classList.toggle('on', b.dataset.tab === tab);
    const want = !!dots[b.dataset.tab], has = !!b.querySelector('.dot');
    if (want && !has) b.insertAdjacentHTML('beforeend', '<i class="dot"></i>'); else if (!want && has) b.querySelector('.dot').remove();
  }
}

function tipText() {
  if (st.restructuringDays > 0) return '';
  if (!st.branches.length) return '';
  const head = st.cash < 0 ? '⚠️ Borçtasın (' + st.debtDays + '/' + DEBT_DAYS_PER_HEART + ' gün)! ' + DEBT_DAYS_PER_HEART + ' gün üst üste borçta kalırsan güven (❤) gider. Finans\'tan kredi ya da şube satışı düşün.'
    : st.loans.some(l => l.missed > 0) ? '🏦 Kredi taksidi ödenemiyor! ' + LOAN_MISS_DAYS + ' gün üst üste ödenmezse ❤ gider. Nakit yarat ya da krediyi kapat.' : '';
  const al = alertsOf(st); // v24: uyarı merkezi (birleşik, susturulabilir, çözülünce kaybolur)
  if (head || al.length) return (head ? '<div class="alertHead">' + head + '</div>' : '') + alertHTML(al);
  if (st.day > 20 && st.branches.length === 1) return '🏪 İkinci şubeni açmayı ya da yeni bir sektöre girmeyi düşün. Büfe + Kafe birlikte <b>Sokak Lezzetleri</b> sinerjisini açar.';
  if (st.day > 40 && !Object.values(st.sectors).some(s => s.director) && st.branches.length >= 3)
    return '🧑‍💼 Bir sektöre <b>direktör</b> atarsan şube açma ve yükseltme işini o üstlenir (Ayarlar\'dan her şeyi elle de yönetebilirsin).';
  return '';
}

let alertsOpen = false;
function alertHTML(al) {
  const row = (a) => `<div class="alertRow" data-alert="${a.k}"><span>${a.icon} <b>${esc(a.text)}</b><br><span class="sub">${esc(a.fix)}</span></span>
    <span class="row"><button class="btn small" data-open="${a.sec}" ${view === a.sec ? 'disabled' : ''}>Git</button><button class="btn small" data-a="muteAlert" data-k="${esc(a.key)}" title="${ALERT_MUTE_DAYS} gün gösterme; sorun başka şubeye yayılırsa yeniden çıkar">Sustur</button></span></div>`;
  const shown = alertsOpen ? al : al.slice(0, 1);
  return shown.map(row).join('') + (al.length > 1 ? `<button class="btn small alertMore" data-a="alertsOpen">${alertsOpen ? 'Daha az göster' : '+' + (al.length - 1) + ' uyarı daha'}</button>` : '');
}
function cardHTML(modal) {
  const p = st.pending, c = CARD[p.id];
  const opts = c.opts.map((o, i) => {
    const cash = (o.fx && o.fx.cash) ? ' · ≈' + money(o.fx.cash * p.scale) : '';
    return `<button class="opt ${o.risky ? 'risky' : ''}" data-a="decide" data-i="${i}"><b>${o.risky ? '🎲 ' : ''}${esc(o.label)}</b><span class="sub">${esc(o.desc)}${cash}</span></button>`;
  }).join('');
  return `<div class="dh"><div class="di">${c.icon}</div><div><div class="sub">Gün ${p.day} · Karar zamanı</div><h2>${esc(c.title)}</h2></div></div>
    <p style="margin:10px 0 4px">${esc(c.text(p))}</p>${opts}
    <div class="sub" style="margin-top:8px">${modal ? 'Oyun sen karar verene kadar duraklatıldı.' : '⏳ ' + Math.max(0, p.deadline - st.day) + ' gün içinde seçmezsen güvenli seçenek uygulanır.'} 🎲 riskli seçenekler güveni (❤) ve itibarı etkileyebilir.</div>`;
}
function renderCardModal() {
  const show = !!(st && st.pending && st.settings.pauseOnCard && !st.over);
  const m = $('cardModal');
  if (show) {
    const key = st.pending.id + ':' + st.pending.day;
    if (m.dataset.key !== key) { $('cardBody').innerHTML = cardHTML(true); m.dataset.key = key; }
    m.classList.remove('hidden');
  } else if (!m.classList.contains('hidden')) { m.classList.add('hidden'); m.dataset.key = ''; }
}

function negoHTML() {
  const n = st.nego, pt = Math.max(0, n.patience);
  const col = pt > 60 ? 'var(--green)' : pt > 30 ? 'var(--gold)' : 'var(--red)';
  const done = n.round >= NEGO_ROUNDS;
  const RISK = [['Temkinli', 'var(--green)'], ['Dengeli', 'var(--blue)'], ['Riskli', 'var(--gold)'], ['Agresif', '#fb923c'], ['Kumar', 'var(--red)']];
  const offers = NEGO_OFFERS.map((d, i) => `<button class="btn" data-a="negoOffer" data-d="${d}" ${done ? 'disabled' : ''}>−%${Math.round(d * 100)}<br><span class="sub">${money(n.ask * (1 - d))}</span><span class="risk" style="color:${RISK[i][1]}">${RISK[i][0]}</span></button>`).join('');
  const segs = [0, 1, 2].map(i => `<i style="background:${pt > i * 100 / 3 + 0.01 ? col : ''}"></i>`).join('');
  return `<div class="dh"><div class="di">🤝</div><div><div class="sub">Pazarlık masası · Tur ${n.round}/${NEGO_ROUNDS}</div><h2>${esc(n.name)}</h2></div></div>
    <div class="kv" style="margin-top:8px"><span>Satıcının istediği</span><b>${money(n.ask)}</b></div>
    <div class="kv"><span>Satıcı</span><span>${SELLERS[n.seller || 'dengeli'].icon} ${SELLERS[n.seller || 'dengeli'].name}${(n.urgency || 0) > 0.6 ? ' · ilan süresi doluyor' : ''}</span></div>
    <div class="sub">${esc(SELLERS[n.seller || 'dengeli'].txt)} İtibarın, son pazarlıkların ve piyasanın havası da indirimi etkiler; hiçbir teklif garanti değil.</div>
    <div class="kv"><span>Satıcının sabrı</span><span>${Math.round(pt)}%</span></div>
    <div class="patSeg" role="meter" aria-label="Satıcının sabrı" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pt)}">${segs}</div>
    ${pt > 0 && pt <= 100 / 3 ? '<div class="patWarn">⚠️ Satıcı masadan kalkmak üzere!</div>' : ''}
    <p style="margin:8px 0">💬 ${esc(n.msg)}</p>
    <div class="sub">İndirim teklif et. Çok yüklenirsen sabır hızla tükenir; biterse satıcı ${NEGO_BLOCK_DAYS} gün masaya dönmez.</div>
    <div class="negoOffers">${offers}</div>
    ${n.counter ? `<button class="btn gold" style="width:100%;margin-top:8px" data-a="negoAccept">✓ Karşı teklifi kabul et · ${money(n.counter)}</button>` : ''}
    <button class="btn" style="width:100%;margin-top:8px" data-a="negoLeave">Masadan kalk</button>
    <div class="sub" style="margin-top:6px">Pazarlık sürerken oyun duraklatıldı.</div>`;
}
function renderNegoModal() {
  const m = $('negoModal'), show = !!(st && st.nego && !st.over);
  if (show) {
    const key = st.nego.round + ':' + st.nego.patience + ':' + st.nego.counter + ':' + st.cash.toFixed(0);
    if (m.dataset.key !== key) { $('negoBody').innerHTML = negoHTML(); m.dataset.key = key; }
    m.classList.remove('hidden');
  } else if (!m.classList.contains('hidden')) { m.classList.add('hidden'); m.dataset.key = ''; }
}
