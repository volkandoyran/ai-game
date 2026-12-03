'use strict';
// ui/holding.js — Holding sekmesi: uzmanlaşma, rütbe, pazarlar, kurul hedefleri, kriz, rakipler, başarımlar.

// ---- v6: sektör uzmanlaşması ----
function specCard(sid, mine) {
  const sc = st.sectors[sid], top = mine.reduce((m, b) => Math.max(m, b.lvl), 0);
  if (top < SPEC_LVL && !sc.spec) return `<div class="card sub">⚙️ Uzmanlaşma: bu sektörde bir şube ${SPEC_LVL}. seviyeye ulaşınca Butik ya da Hızlı Zincir stratejisi seçebilirsin.</div>`;
  const cost = sc.spec ? specSwitchCost(st, sid) : 0, fz = st.restructuringDays > 0;
  const opts = Object.entries(SPECS).map(([k, S]) => {
    const on = sc.spec === k;
    return `<button class="toggle" data-a="setSpec" data-sec="${sid}" data-k="${k}" role="radio" aria-checked="${on}" ${on || st.cash < cost ? 'disabled' : ''}><span><b>${S.icon} ${esc(S.name)}</b>${on ? ' <span class="chip gold">SEÇİLİ</span>' : ''}<br><span class="sub">${esc(S.txt)}</span></span><span class="sw ${on ? 'on' : ''}"></span></button>`;
  }).join('');
  return `<div class="card"><h3>⚙️ Sektör Stratejisi</h3>
    <p class="sub" style="margin:4px 0 6px">İsteğe bağlı. Tüm ${SEC[sid].name} şubeleri seçtiğin yolda çalışır; müdürler fiyatı yeni stratejiye göre ayarlar. ${sc.spec ? 'Değiştirmek ' + money(cost) + ' dönüşüm bedeli tutar.' : 'İlk seçim ücretsiz.'}</p>
    <div style="display:grid;gap:6px">${opts}</div>
    ${sc.spec ? `<button class="btn small" style="margin-top:6px" data-a="setSpec" data-sec="${sid}" data-k="none" ${st.cash < cost ? 'disabled' : ''}>Standart stratejiye dön · ${money(cost)}</button>` : ''}</div>`;
}

// ---- Holding sekmesi: rütbe merdiveni, itibar, sinerji ağacı, Kurucu Vizyonu ----
let holdTab = 'board';
const copySel = {}; // v24: sektör → yeni şubede ayarları kopyalanacak şube (yalnızca arayüz durumu)
const secCfgOpen = new Set(); // v16: açık bırakılan sektör ayar panelleri (oturum içi)
const HOLD_TABS = [['board', '🏛️', 'Yönetim'], ['career', '🎖️', 'Kariyer'], ['growth', '🏗️', 'Büyüme'], ['personal', '👛', 'Kişisel'], ['markets', '🗺️', 'Pazarlar']];
function renderHolding() {
  // v16: beş konu; dikkat isteyen konuda nokta
  const dot = { board: st.goals.offers.length > 0 && !st.goals.active, career: !!crisisFx(st), personal: st.won, growth: false, markets: false };
  const seg = `<div class="seg seg5" style="margin-top:0">${HOLD_TABS.map(([k, i, l]) => `<button class="${holdTab === k ? 'on' : ''}" data-a="holdtab" data-t="${k}"><span class="si">${i}</span>${l}${dot[k] && holdTab !== k ? '<i class="sdot"></i>' : ''}</button>`).join('')}</div>`;
  return seg + (holdTab === 'markets' ? renderMarkets() : renderHoldingMain());
}
// ---- v5: 🗺️ Pazarlar (bölgesel hakimiyet) ----
function renderMarkets() {
  const rs = regionStats(st), cur = REG[st.regions.expand];
  const leaders = Object.keys(st.regions.leaders).length;
  let h = `<div class="card"><h3>🗺️ Pazarlar</h3>
    <p class="sub" style="margin:4px 0 0">Her şube bir bölgede açılır; sektör başına ${MAX_BRANCHES} şube sınırı her bölge için ayrıdır. Bir bölgede şube ve günlük ciro eşiğini geçince <b>🏅 Pazar Lideri</b> olursun ve o bölgenin cirosu kalıcı +%15 artar. Yeni kademe, bir önceki kademede liderlik ister.</p>
    <div class="kv" style="margin-top:8px"><span>📍 Genişleme bölgesi</span><span>${cur.icon} ${esc(cur.name)}</span></div>
    <div class="kv"><span>🏅 Pazar Liderliği</span><span>${leaders}/${REGIONS.length} bölge</span></div></div>`;
  for (let tier = 0; tier <= 4; tier++) {
    const list = REGIONS.filter(R => R.tier === tier);
    const lock = regionOpen(st, list[0].id);
    h += `<div class="card"><h3>${tier === 4 ? '🌍' : '🇹🇷'} ${TIER_NAMES[tier]} ${tier === 4 ? '(Prestij)' : ''}</h3>${lock === true ? '' : `<div class="lock" style="margin-top:4px">🔒 ${esc(lock)}</div>`}<div class="regs">`;
    for (const R of list) {
      const o = rs[R.id], lead = !!st.regions.leaders[R.id], isCur = R.id === st.regions.expand, open = regionOpen(st, R.id) === true;
      const pn = Math.min(100, o.n / R.n * 100), pr = Math.min(100, o.rev / R.rev * 100);
      h += `<div class="badge ${lead ? 'lead' : ''} ${isCur ? 'cur' : ''} ${open ? '' : 'off'}"><div class="row between"><span class="bi">${R.icon}</span><span class="sub">${lead ? '<b style="color:var(--gold)">🏅 LİDER</b>' : isCur ? '<b style="color:var(--blue)">📍 AKTİF</b>' : ''}</span></div>
        <b>${esc(R.name)}</b><div class="sub">Talep ×${R.dm} · maliyet ×${R.cm}</div>${regRule(R.id) ? `<div class="sub" style="margin-top:2px" title="${esc(regRule(R.id).txt)}">${regRule(R.id).icon} <b>${esc(regRule(R.id).name)}</b>: ${esc(regRule(R.id).txt)}</div>` : ''}
        <div class="sub" style="margin-top:4px">Şube ${o.n}/${R.n}</div><div class="bar"><i style="width:${pn}%;background:var(--blue)"></i></div>
        <div class="sub">Ciro ${money(o.rev)}/${money(R.rev)}</div><div class="bar"><i style="width:${pr}%;background:var(--green)"></i></div>
        ${lead ? '<div class="sub pos" style="margin-top:4px">Ciro +%15 kalıcı</div>' : ''}
        ${isCur ? '' : `<button class="btn small ${open ? '' : ''}" data-a="region" data-k="${R.id}" ${open ? '' : 'disabled'}>Buraya genişle</button>`}</div>`;
    }
    h += '</div></div>';
  }
  return h;
}
// ---- v6: 🎯 Yönetim Kurulu Hedefleri ----
function renderGoals() {
  const G = st.goals, a = G.active;
  let body;
  if (a) {
    const K = GOALK[a.k], p = K.prog(st, a), pc = Math.max(0, Math.min(100, p / a.need * 100));
    body = `<div class="stk"><div class="row between"><span>${K.icon} <b>${esc(K.text(a))}</b></span><span class="sub">${Math.max(0, a.until - st.day)} gün kaldı</span></div>
      <div class="kv"><span>İlerleme</span><span>${p < 0 ? '<span class="neg">kredi çekildi</span>' : Math.max(0, p) + '/' + a.need}</span></div>
      <div class="bar"><i style="width:${pc}%;background:var(--gold)"></i></div>
      <div class="kv"><span>Ödül</span><span class="pos">${money(a.reward)} + kişisel ${money(a.reward * 0.2)} + ⭐ ${GOAL_REP}</span></div>
      <button class="btn small" style="margin-top:6px" data-a="dropGoal">Vazgeç (⭐ ${GOAL_FAIL_REP})</button></div>`;
  } else if (G.offers.length) {
    body = G.offers.map(o => { const K = GOALK[o.k];
      return `<div class="stk"><div class="row between"><span>${K.icon} <b>${esc(K.text(o))}</b></span><span class="sub">teklif ${o.until - st.day} gün</span></div>
        <div class="sub">Süre ${GOAL_DAYS} gün · ödül ${money(o.reward)} + kişisel ${money(o.reward * 0.2)} + ⭐ ${GOAL_REP} · başarısızlık ⭐ ${GOAL_FAIL_REP}</div>
        <button class="btn gold" style="width:100%;margin-top:6px" data-a="acceptGoal" data-id="${o.id}">Hedefi kabul et</button></div>`; }).join('');
  } else body = `<div class="sub" style="margin-top:6px">Kurul yeni hedefleri Gün ${G.next}'de önerecek.</div>`;
  return `<div class="card"><h3>🎯 Yönetim Kurulu Hedefleri</h3>
    <p class="sub" style="margin:4px 0 0">İsteğe bağlı: kurul her ${GOAL_PERIOD} günde 3 hedef önerir, istersen birini üstlenirsin. Tamamlanan: ${G.done} · kaçan: ${G.failed}</p>${body}</div>`;
}
// ---- v14: kriz, rakip holdingler, başarımlar ----
function crisisBanner() {
  const c = st.crisis, P = crisisFx(st); if (!P) return '';
  const can = (c.ph === 'panic' || c.ph === 'rec') && !c.aus;
  return `<div class="card goal crisis"><h3>${P.icon} Büyük kriz · ${esc(P.name)} <span class="sub">${c.left} gün</span></h3>
    <div class="sub" style="margin:4px 0">${esc(P.txt)}</div>
    ${c.ph !== 'warn' ? `<div class="sub">Talep ×${P.demand} · kredi limiti ×${P.credit} · yeni kredi faizi ×${P.rate}${P.prop < 1 ? ' · mülk fiyatları ×' + P.prop : ''}</div>` : ''}
    ${can ? `<button class="btn" style="width:100%;margin-top:6px" data-a="austerity">🛡️ Tasarruf planı: maaşlar −%${Math.round((1 - AUSTERITY.wage) * 100)}, talep −%${Math.round((1 - AUSTERITY.demand) * 100)}, ⭐ ${AUSTERITY.rep}</button>` : c.aus ? '<div class="chip" style="margin-top:6px">🛡️ Tasarruf planı uygulanıyor</div>' : ''}</div>`;
}
function renderCrisis() {
  const c = st.crisis;
  if (crisisFx(st)) return crisisBanner();
  if (curRank(st) < CRISIS_RANK) return '';
  return `<div class="card"><h3>🌦️ Ekonomik Döngü</h3><p class="sub" style="margin:4px 0 0">Büyük krizler birkaç yüz günde bir gelir: kulis (${CRISIS_WARN} gün uyarı) → panik → durgunluk → toparlanma. Panikte talep ve borsa düşer, banka limiti daralır; durgunlukta mülk ve batık şirketler ucuzlar. Nakit ve düşük borç krizi fırsata çevirir.${c.n ? ' Atlatılan kriz: ' + c.n + ' (kalp kaybetmeden: ' + c.survived + ').' : ''}</p></div>`;
}
function renderRivals() {
  const nw = netWorth(st), board = holdBoard(st, nw), place = board.findIndex(x => x.me) + 1;
  const rows = board.map((x, i) => `<div class="kv" style="padding:4px 0;${x.me ? 'color:var(--gold);font-weight:700' : ''}"><span>${i + 1}. ${x.icon} ${esc(x.name)}${x.me ? '' : ' <span class="sub">' + SEC[x.sec].icon + ' ' + esc(SEC[x.sec].name) + (st.sectors[x.sec].entered ? ' · payın %' + Math.round(marketShare(st, x.sec) * 100) : '') + '</span>'}</span><span>${money(x.nw)}</span></div>`).join('');
  const lead = board[0].me ? null : board[place - 2];
  return `<div class="card"><h3>🏁 Rakip Holdingler</h3>
    <p class="sub" style="margin:4px 0 6px">Üç holding seninle aynı ekonomide büyüyor. Her birini kendi stratejisiyle bir CEO yönetir: yeni sektörlere girer, satılık işletmeleri kapar, borçlanır ve büyümene tepki verir. Krizde zayıf düşen konkordato ilan edip şubelerini ucuza bırakabilir.</p>
    ${rows}
    <div class="sub" style="margin-top:6px">${board[0].me ? '🥇 Sıralamada birincisin. Zirvede kalmak için büyümeye devam et.' : 'Sıradaki hedef: ' + lead.icon + ' ' + esc(lead.name) + ' (' + money(lead.nw - nw) + ' fark)'}</div></div>
    ${st.holdings.filter(h => !h.gone).map(holdCard).join('')}`;
}
const holdOpen = new Set(); // açık mali raporlar (oturum içi)
function holdCard(h) {
  const S = holdStyle(h), open = holdOpen.has(h.id), val = holdVal(h), rank = curRank(st);
  const head = `<button class="btn small cfgHead" data-a="holdOpen" data-k="${h.id}" aria-expanded="${open}" style="width:100%;text-align:left;margin-top:8px">
    <b>${h.icon} ${esc(h.name)}</b> <span class="chip">${S.icon} ${S.name}</span>${h.pact ? ' <span class="chip pos">🤝 ortak</span>' : ''}${h.stake > 0 ? ' <span class="chip gold">payın %' + Math.round(h.stake * 100) + '</span>' : ''}
    <br><span class="sub">CEO ${esc(h.ceo)} · değerleme ${money(val)} · günlük kâr ${money(h.p)}</span><span style="float:right">${open ? '▴' : '▾'}</span></button>`;
  if (!open) return `<div class="card" style="padding:6px 12px">${head}</div>`;
  const kv = (k, v, cls) => `<div class="kv" style="padding:3px 0"><span>${k}</span><span class="${cls || ''}">${v}</span></div>`;
  const marg = 0.12, buy = stakePrice(h, HOLD_STEP), take = takePrice(h);
  const canBuy = rank >= MA_RANK && h.stake + HOLD_STEP <= HOLD_STAKE_MAX + 1e-9 && st.cash >= buy;
  const canTake = rank >= HOLD_TAKE_RANK && h.stake >= HOLD_TAKE_MIN - 1e-9 && st.cash >= take;
  const ch = h.hh.length > 2 ? lineChart([{ name: 'Net değer', color: CH_IN, vals: h.hh }], h.hh.map((_, i) => st.day - (h.hh.length - 1 - i) * 7), h.name + ' net değer geçmişi') : '';
  return `<div class="card" style="padding:6px 12px">${head}
    <p class="sub" style="margin:6px 0">${esc(S.txt)}</p>
    <div class="sub"><b>📑 Mali rapor</b></div>
    ${kv('Piyasa değerlemesi (%100)', money(val), 'gold')}
    ${kv('Özsermaye (net değer)', money(h.nw))}
    ${kv('Borç', money(h.debt), h.debt > h.nw ? 'neg' : '')}
    ${kv('Borç / özsermaye', '×' + (h.debt / h.nw).toLocaleString('tr-TR', { maximumFractionDigits: 2 }), h.lev > 1 ? 'neg' : '')}
    ${kv('Günlük kâr (30 gün ort.)', money(h.p), h.p >= 0 ? 'pos' : 'neg')}
    ${kv('Tahmini günlük ciro', money(Math.max(0, h.p) / marg))}
    ${kv('Tahmini şube sayısı', holdBranches(h).toLocaleString('tr-TR'))}
    ${kv('Temettü dağıtımı', '%' + S.pay * 100 + ' kâr')}
    <div class="sub" style="margin-top:4px">Sektörler: ${h.secs.map(k => `<span class="chip">${SEC[k].icon} ${esc(SEC[k].name)}${k === h.sec ? ' · odak' : ''}</span>`).join('')}</div>
    ${h.stake > 0 ? `<div class="sub" style="margin-top:6px"><b>Senin payın %${Math.round(h.stake * 100)}</b> · değeri ${money(h.stake * val)} · maliyet ${money(h.cost)} · temettü ${money(h.stake * Math.max(0, h.p) * S.pay)}/gün</div>` : ''}
    ${ch}
    ${rank < MA_RANK ? `<div class="lock">🔒 Holding hissesi ${RANK_INFO[MA_RANK].icon} ${RANKS[MA_RANK][1]} rütbesinde açılır.</div>` : `<div class="row wrap" style="margin-top:8px;gap:6px">
      <button class="btn ${canBuy ? 'gold' : ''}" data-a="holdBuy" data-k="${h.id}" ${canBuy ? '' : 'disabled'}>📈 %${HOLD_STEP * 100} hisse al<br><span style="font-size:12px">${money(buy)} · prim %${Math.round(holdPrem(h) * 100)}</span></button>
      ${h.stake > 0 ? `<button class="btn" data-a="holdSell" data-k="${h.id}">📉 %${HOLD_STEP * 100} sat<br><span style="font-size:12px">+${money(HOLD_STEP * val * 0.95)}</span></button>` : ''}
      ${h.stake >= HOLD_PACT_MIN - 1e-9 || h.pact ? `<button class="btn" data-a="holdPact" data-k="${h.id}">${h.pact ? '🤝 Ortaklığı bitir' : '🤝 Ortaklık öner'}</button>` : ''}
      <button class="btn ${canTake ? 'gold' : ''}" data-a="holdTake" data-k="${h.id}" ${canTake ? '' : 'disabled'}>🏰 Devral<br><span style="font-size:12px">${money(take)}</span></button>
      ${st.ipo ? `<button class="btn" data-a="holdMerge" data-k="${h.id}" ${rank >= HOLD_TAKE_RANK && h.stake >= HOLD_TAKE_MIN - 1e-9 ? '' : 'disabled'}>🔀 Hisseyle birleş<br><span style="font-size:12px">${(take / st.ipo.price).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} yeni ${IPO_TICKER}</span></button>` : ''}
    </div>
    <div class="sub" style="margin-top:6px">Borsadan en fazla %${Math.round(HOLD_STAKE_MAX * 100)} toplanır. %${HOLD_PACT_MIN * 100} payla ortaklık önerebilirsin. ${RANK_INFO[HOLD_TAKE_RANK].icon} ${RANKS[HOLD_TAKE_RANK][1]} rütbesinde, en az %${HOLD_TAKE_MIN * 100} payla kalan hisseleri primle alıp holdingi devralırsın: ${Math.min(HOLD_TAKE_BR, holdBranches(h))} şube, nakdi ve ${money(h.debt)} borcu sana geçer.</div>`}
  </div>`;
}
function renderAch() {
  const n = achCount(st);
  return `<div class="card"><h3>🏅 Başarımlar <span class="sub">${n}/${ACH.length}</span></h3>
    <p class="sub" style="margin:4px 0 0">Her başarım ⭐ +${ACH_REP} itibar ve Global Holding kurarken +1 🔮 Kurucu Vizyonu verir.</p>
    <div class="lux">${ACH.map(A => { const on = A.id in st.ach;
      return `<div class="badge ${on ? 'on' : ''}"><div class="row between"><span class="bi">${A.icon}</span><span class="sub">${on ? '<b class="pos">Gün ' + st.ach[A.id] + '</b>' : '🔒'}</span></div><b>${esc(A.name)}</b><div class="sub">${esc(A.txt)}</div></div>`; }).join('')}</div></div>`;
}
