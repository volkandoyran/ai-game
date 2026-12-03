'use strict';
// ui/sectors.js — Sektör listesi, sektör sayfası ve şube kartları.

function branchCard(b, compact) {
  const s = SEC[b.sec], u = unitCost(st, b.sec);
  const daysLeft = b.avgSales > 0 ? b.stock / b.avgSales : 99;
  const stockPct = Math.min(100, daysLeft / 5 * 100);
  const cap = capacity(b);
  const load = b.last.demand > 0 ? b.last.demand / Math.max(1e-9, cap) * 100 : 0;
  const busy = Math.min(100, load);
  const wm = wageMulOf(st, b.sec);
  const tg = (key, label, desc, wage) =>
    `<button class="toggle ${flashToggles.has(b.id + ':' + key) ? 'flash' : ''}" data-a="toggle" data-id="${b.id}" data-k="${key}" role="switch" aria-checked="${!!b[key]}"><span><b>${label}</b><br><span class="sub">${desc} · ${money(wage * wm * mgrMul(st))}/gün</span></span><span class="sw ${b[key] ? 'on' : ''}"></span></button>`;
  return `<div class="card branchCard ${compact ? 'expanded' : ''} ${freshCards.has(b.id) ? 'fresh' : ''} ${b.last.stockout || b.stock < 1 ? 'alert-stockout' : ''}" data-branch="${b.id}">${compact ? `<button class="btn small" style="float:right;margin-left:6px" data-a="brx" data-id="${b.id}" aria-label="Küçült">▴</button>` : ''}
    <div class="row between"><h3>${s.icon} Şube #${b.id} <span class="sub">Seviye ${b.lvl}/${MAX_LEVEL} · ${regOf(b).icon} ${esc(regOf(b).name)}${st.regions.leaders[b.reg] ? ' 🏅' : ''}</span></h3>
      <span class="${b.last.profit >= 0 ? 'pos' : 'neg'}" style="font-weight:800">${money(b.last.profit)}/gün</span></div>
    <div class="grid2" style="margin-top:8px">
      <div><div class="kv"><span>Stok</span><span>${qty(b.stock)} ${s.unit} (${daysLeft > 50 ? '50+' : qty(daysLeft)} gün)</span></div>
        <div class="bar"><i style="width:${stockPct}%;background:${daysLeft < 1.5 ? 'var(--red)' : 'var(--blue)'}"></i></div></div>
      <div><div class="kv"><span>Doluluk</span><span>${qty(b.last.demand)} talep / ${qty(cap)} kapasite</span></div>
        <div class="bar"><i style="width:${busy}%;background:${load > 110 ? 'var(--red)' : 'var(--green)'}"></i></div></div>
      <div class="kv"><span>Fiyat</span><span>${money(b.price)} <span class="sub">(maliyet ${money(u)})</span></span></div>
      <div class="kv"><span>İtibar</span><span>${popStars(b.pop)}</span></div>
      <div class="kv"><span>Satış</span><span>${qty(b.last.sold)} ${s.unit}</span></div>
      <div class="kv"><span>Satış ekibi</span><span>${b.cashiers} / ${maxCashiers(b)}</span></div>
    </div>
    ${(() => { const m = satMul(st, b); return m < 0.97 ? `<div class="sub" data-satb style="margin-top:4px">🏘️ Yerel doygunluk: ${esc(regOf(b).name)}'de ${satCount(st, b.sec, b.reg)} ${esc(SEC[b.sec].name)} şuben müşteriyi paylaşıyor, talep −%${Math.round((1 - m) * 100)}.</div>` : ''; })()}
    ${mechRow(b)}
    ${(() => { const lp = lostProfit(st, b); return lp >= 1 ? `<div class="sub neg" data-lost style="margin-top:6px">👥 Kuyruk: günde ~${money(lp)} kâr kaçıyor. ${b.cashiers < maxCashiers(b) ? 'Bir satış ekibi ' + money(SEC[b.sec].Wc * wageMulOf(st, b.sec)) + '/gün; kapasiteyi ' + qty(SEC[b.sec].K * (b.capMul || 1) * (b.lvCap || 1)) + ' artırır.' : 'Ekip sınırındasın: şubeyi yükselt.'}</div>` : ''; })()}
    <div class="row wrap" style="margin-top:10px">
      <button class="btn small" data-a="stock" data-id="${b.id}">📦 Stok al</button>
      <button class="btn small" data-a="price" data-id="${b.id}" data-d="-1" ${b.autoPrice ? 'disabled' : ''}>Fiyat −</button>
      <button class="btn small" data-a="price" data-id="${b.id}" data-d="1" ${b.autoPrice ? 'disabled' : ''}>Fiyat +</button>
      <button class="btn small" data-a="staff" data-id="${b.id}" data-d="-1" ${b.autoStaff ? 'disabled' : ''}>Ekip −</button>
      <button class="btn small" data-a="staff" data-id="${b.id}" data-d="1" ${b.autoStaff ? 'disabled' : ''}>Ekip + <span class="sub">${money(s.Wc * wm)}/gün</span></button>
      <button class="btn small gold" data-a="upgrade" data-id="${b.id}" ${b.lvl >= MAX_LEVEL || st.cash < upgradeCost(st, b) ? 'disabled' : ''}>⬆ Yükselt ${b.lvl >= MAX_LEVEL ? '' : money(upgradeCost(st, b))}</button>
    </div>
    ${secMode(st, b.sec) === 'assist' && !b.autoPrice && !b.autoStaff ? (() => { const pl = tipPlan(st, b), n = pl.n, same = Math.abs(pl.p - b.price) / b.price < 0.02 && n === b.cashiers; return `<div class="row between" style="margin-top:8px"><span class="sub">💡 Öneri (${STRAT[pl.s].icon} ${esc(STRAT[pl.s].short)}): fiyat ${money(pl.p)} · ekip ${n}${same ? ' (zaten uygulanmış)' : ''}</span><button class="btn small" data-a="applyTip" data-id="${b.id}" ${same ? 'disabled' : ''}>Uygula</button></div>`; })() : ''}
    ${hasMgr(b) ? (() => { const pl = managerPlan(st, b), S = STRAT[pl.s]; return `<div class="sub" data-mplan style="margin-top:8px">${S.icon} Müdür stratejisi <b>${esc(S.name)}</b>: hedef ${b.autoPrice ? 'fiyat ' + money(pl.p) : 'fiyat sende'}${b.autoStaff ? ' · ekip ' + pl.n : ''} · itibar ${pl.ps > b.pop + 0.03 ? 'yükselecek ↗' : pl.ps < b.pop - 0.03 ? 'düşecek ↘' : 'yerinde'} (${popStars(pl.ps)}) · uzun vadede ~${money(pl.vl)}/gün</div>`; })() : ''}
    <div style="display:grid;gap:6px;margin-top:10px">
      ${tg('autoStock', '📦 Otomatik stok', 'Stok sorumlusu stoğu yeniler', s.Wd)}
      ${tg('autoPrice', '🏷️ Otomatik fiyat', mgrTier(st, b.sec).icon + ' ' + mgrTier(st, b.sec).name + ' müdür fiyatı ayarlar', s.Wm * mgrTier(st, b.sec).wage)}
      ${tg('autoStaff', '👥 Otomatik kadro', 'Müdür satış ekibini ayarlar (müdür maaşı bir kez ödenir)', s.Wm * mgrTier(st, b.sec).wage)}
      ${(() => { const sc = st.sectors[b.sec], same = Array.isArray(sc.tpl) && AUTO_KEYS.every((k, i) => !!b[k] === sc.tpl[i]); return `<button class="btn small" data-a="setTpl" data-sec="${b.sec}" data-id="${b.id}" ${same ? 'disabled' : ''} title="Bu sektörde açılacak yeni şubeler bu şubenin otomasyon ayarlarıyla başlar">${same ? '⭐ Yeni şubeler bu ayarlarla açılıyor' : '⭐ Yeni şubeler böyle açılsın'}</button>`; })()}
    </div>
    <div class="row between" style="margin-top:8px"><span class="sub">Gider: maaş ${money(wagesOf(st, b))} + kira ${money(rentOf(st, b))} /gün</span>
      <button class="btn small red" data-a="sell" data-id="${b.id}">Sat (${money(b.invested * 0.5)})</button></div>
  </div>`;
}

const popStars = (pop) => { const k = Math.max(0, Math.min(5, Math.round(pop / 1.5 * 5))); return '★'.repeat(k) + '☆'.repeat(5 - k); };
// v25: müdür stratejisi seçimi ve stratejilerin bu sektördeki şubeler için karşılaştırması (bugün / uzun vade)
function stratCompare(sid) {
  const mine = st.branches.filter(b => b.sec === sid).slice(0, 40), out = {};
  for (const S of STRATS) {
    let v = 0, vl = 0, sl = 0, sold = 0;
    for (const b of mine) { const pl = hasMgr(b) ? managerPlan(st, b, S.id) : tipPlan(st, b, S.id); v += pl.v; vl += pl.vl; sl += pl.sl; sold += Math.max(1e-9, b.avgSales); }
    out[S.id] = { v, vl, cust: sl / Math.max(1e-9, sold) };
  }
  return out;
}
function stratCard(sid) {
  const cur = stratOf(st, sid), C = st.branches.some(b => b.sec === sid) ? stratCompare(sid) : null;
  const btns = STRATS.map(S => `<button class="${S.id === cur ? 'on' : ''}" data-a="setStrat" data-sec="${sid}" data-k="${S.id}" role="radio" aria-checked="${S.id === cur}">${S.icon} ${esc(S.short)}${C ? `<br><span class="sub">bugün ${money(C[S.id].v)} · uzun vade ${money(C[S.id].vl)}</span>` : ''}</button>`).join('');
  return `<div data-strat><span class="sub">Müdür stratejisi · müdürler ve 💡 öneriler bunu uygular</span><div class="seg" role="radiogroup" aria-label="Müdür stratejisi" style="margin-top:4px">${btns}</div>
    <div class="sub" style="margin-top:4px">${esc(STRAT[cur].txt)}</div>${C ? `<div class="sub" style="margin-top:2px">Rakamlar bu sektördeki şubelerin günlük kârı: bugün ve itibar yerleştikten sonra (~1–3 ay). Fiyatı piyasanın altında tutmak ve kuyruksuz hizmet itibarı yükseltir.</div>` : ''}</div>`;
}

function sectorSummary(sid) {
  const mine = st.branches.filter(b => b.sec === sid);
  let rev = 0, profit = 0;
  for (const b of mine) { rev += b.last.rev; profit += b.last.profit; }
  return { mine, rev, profit };
}
const synChips = (sid) => st.synergy.filter(id => SYN[id].fx.some(f => !f.secs || f.secs.includes(sid))).map(id => `<span class="chip">${SYN[id].icon} ${esc(SYN[id].name)}</span>`).join('');

// pazar payı çipi: %80 üstü Rekabet Kurumu riski
function shareChip(sid) {
  const sh = marketShare(st, sid);
  return `<span class="chip ${sh > ANTITRUST_SHARE ? 'gold' : ''}" title="Seviye ağırlıklı pazar payı. %${ANTITRUST_SHARE * 100} üstü Rekabet Kurumu soruşturması riski taşır.">📊 Pazar payı %${Math.round(sh * 100)}${sh > ANTITRUST_SHARE ? ' ⚖️' : ''}</span>`;
}
// toplu işlem butonları: toplam maliyet net görünür, bakiye yetmezse pasif
// v16: compact (sektör listesi) yalnızca yapılabilecek toplu işi gösterir; yapılacak iş yoksa satır hiç çizilmez
function bulkRow(sid, compact) {
  const up = upgradeAllPlan(st, sid), sp = staffPlan(st, sid), fz = st.restructuringDays > 0;
  if (compact && !up.n && !sp.n) return '';
  const okUp = up.n && st.cash >= up.cost && !fz, okSt = sp.n && st.cash >= sp.fee && !fz;
  const parts = [sp.stock && sp.stock + ' stokçu', sp.mgr && sp.mgr + ' müdür', sp.dir && 'direktör'].filter(Boolean).join(', ');
  if (compact && (!up.n || !sp.n)) { // tek iş: tam genişlik
    return up.n ? `<div class="bulk one"><button class="btn small ${okUp ? 'gold' : ''}" data-a="upgradeAll" data-sec="${sid}" ${okUp ? '' : 'disabled'}>⬆ Tüm Şubeleri +1 Yükselt · <span class="sub">${up.n} şube · ${money(up.cost)}</span></button></div>`
      : `<div class="bulk one"><button class="btn small ${okSt ? 'green' : ''}" data-a="fillStaff" data-sec="${sid}" ${okSt ? '' : 'disabled'}>🧑‍💼 Eksik Kadroları Doldur · <span class="sub">${parts} · ${money(sp.fee)}</span></button></div>`;
  }
  return `<div class="bulk">
    <button class="btn small ${okUp ? 'gold' : ''}" data-a="upgradeAll" data-sec="${sid}" ${okUp ? '' : 'disabled'}>⬆ Tüm Şubeleri +1 Yükselt<br><span class="sub">${up.n ? up.n + ' şube · ' + money(up.cost) : 'hepsi en üst seviyede'}</span></button>
    <button class="btn small ${okSt ? 'green' : ''}" data-a="fillStaff" data-sec="${sid}" ${okSt ? '' : 'disabled'}>🧑‍💼 Eksik Kadroları Doldur<br><span class="sub">${sp.n ? parts + ' · ' + money(sp.fee) + ' + ' + money(sp.wage) + '/gün' : 'kadro tam'}</span></button></div>`;
}

// v20: sektör kartında tedarik bağları (kimden alır, kime verir, kendi şirketinden kapsam)
function supplyLine(sid, full) {
  const nm = (k) => SEC[k].icon + ' ' + esc(SEC[k].name);
  const from = supplyFrom(sid), to = Object.keys(SUPPLY[sid] || {});
  if (!from.length && !to.length) return '';
  const fromTxt = from.map(k => { const f = supplyFlow(st, k), own = ownsSec(st, k) && f, weak = own && f.cov < 0.95;
    const why = weak ? (f.dry ? ' · ⚠ ' + f.dry + ' üretici şuben stoksuz, iç tedarik kesildi' : ' · ⚠ üretim kapasitesi yetmiyor: ' + esc(SEC[k].name) + ' şubesi aç ya da yükselt') : '';
    return `<span class="chip ${own ? (weak ? 'gold' : 'pos') : ''}" data-tip="${esc(SEC[k].name)} girdi maliyetinin %${Math.round(SUPPLY[k][sid] * 100)}'ini sağlar${own ? ' · kendi şirketinden kapsam %' + Math.round(f.cov * 100) + why : ' · bu sektöre girersen o pay %' + SUPPLY_DISC * 100 + ' ucuzlar'}">${nm(k)} %${Math.round(SUPPLY[k][sid] * 100)}${own ? (weak ? ' ⚠ %' + Math.round(f.cov * 100) : ' ✓') : ''}</span>`; }).join('');
  const toTxt = to.map(k => `<span class="chip ${ownsSec(st, k) ? 'pos' : ''}">${nm(k)}</span>`).join('');
  const mf = full && to.length ? supplyFlow(st, sid) : null; // üretici: kendi alıcılarını ne kadar besliyor
  const own = mf ? `<div class="sub ${mf.cov < 0.95 ? 'neg' : ''}" data-supown style="margin-top:4px">🏭 Kendi alıcıların: günde ${money(mf.internal)} iç satış, ihtiyacın %${Math.round(mf.cov * 100)}'i karşılanıyor${mf.cov < 0.95 ? ' · ' + (mf.dry ? mf.dry + ' şube stoksuz: stoğu doldur' : 'kapasite yetmiyor: şube aç ya da satış ekibi ekle') + ' (kaçan tasarruf ' + money(mf.lost) + '/gün)' : ''}</div>` : '';
  const d = supplyDisc(st, sid);
  return `<div class="sub" style="margin-top:6px">${from.length ? '🔗 Girdi: ' + fromTxt : ''}${from.length && to.length ? ' ' : ''}${to.length ? '📦 Tedarik eder: ' + toTxt : ''}${full && d > 0 ? ` · <span class="pos">birim maliyet −${pctTxt(d)}</span>` : ''}${full && sid === 'insaat' ? ` · <span class="pos">şube açma ve mülk −${pctTxt(1 - capexMul(st))}</span>` : ''}${full && sid === 'medya' ? ` · <span class="pos">diğer sektörlerde reklam −%${MEDYA_ADS * 100}</span>` : ''}</div>${own}`;
}
// v26 (tasarım rehberi): sektör portföyü. Sektörler kategoriye göre süzülür; her sahip olunan sektör kendi
// performansını, sağlık göstergelerini ve sektöre özgü canlı göstergesini özetleyen bir kart olarak görünür.
const SEC_CATS = [['all', 'Tümü'], ['perakende', '🛍️ Perakende'], ['hizmet', '🤝 Hizmet'], ['uretim', '🏭 Üretim'], ['altyapi', '🚚 Lojistik ve altyapı']];
const SEC_CAT = { bufe: 'perakende', market: 'perakende', butik: 'perakende', galeri: 'perakende', kafe: 'hizmet', restoran: 'hizmet', saglik: 'hizmet', turizm: 'hizmet', medya: 'hizmet',
  tekstil: 'uretim', gidauretim: 'uretim', enerji: 'uretim', insaat: 'uretim', lojistik: 'altyapi', tekno: 'altyapi', telekom: 'altyapi' };
let secCat = 'all';
// dünkü kârın şubelerin yaklaşık 2 haftalık ortalama kârına göre değişimi (ortalama çok küçükse gösterilmez)
function secTrend(mine) {
  let now = 0, avg = 0; for (const b of mine) { now += b.last.profit; avg += b.avgProfit == null ? b.last.profit : b.avgProfit; }
  const base = Math.abs(avg); if (base < 1 || !mine.length) return null;
  return Math.max(-9.99, Math.min(9.99, (now - avg) / base));
}
// dört sağlık göstergesi: talep karşılama, stok, personel, bölgesel doygunluk (ok / warn / bad)
function secHealth(sid, mine) {
  let dem = 0, sold = 0, out = 0, low = 0, q = 0, qMax = 0, sat = 0;
  for (const b of mine) {
    dem += b.last.demand || 0; sold += b.last.sold || 0; sat += satMul(st, b);
    for (const k of branchIssues(st, b)) { if (k === 'out' || k === 'autoOut') out++; else if (k === 'low') low++; else if (k === 'queue') q++; else if (k === 'queueMax') qMax++; }
  }
  const fill = dem > 0 ? sold / dem : 1, sm = mine.length ? sat / mine.length : 1;
  return [
    ['Talep', fill >= 0.95 ? 'ok' : fill >= 0.8 ? 'warn' : 'bad', 'Dün talebin %' + Math.round(fill * 100) + '\'i karşılandı'],
    ['Stok', out ? 'bad' : low ? 'warn' : 'ok', out ? out + ' şubede stok bitti' : low ? low + ' şubede stok azalıyor' : 'Stok yeterli'],
    ['Personel', q ? 'bad' : qMax ? 'warn' : 'ok', q ? q + ' şubede kuyruk var, ekip yetmiyor' : qMax ? qMax + ' şube kapasite sınırında' : 'Ekip yeterli'],
    ['Bölge', sm >= 0.85 ? 'ok' : sm >= 0.7 ? 'warn' : 'bad', 'Bölgesel doygunluk: talep ortalama %' + Math.round((1 - sm) * 100) + ' düşük'],
  ];
}
function secPortfolioCard(s, sc, mine, profit) {
  const autos = mine.filter(b => b.autoStock && b.autoPrice && b.autoStaff).length;
  const rivals = st.rivals.filter(r => r.sec === s.id).length;
  const tr = secTrend(mine), H = secHealth(s.id, mine);
  const oc = openCost(st, s.id), full = secRegCount(st, s.id) >= MAX_BRANCHES, can = !full && st.cash >= oc && !(st.restructuringDays > 0);
  let mech = '';
  if (MECH[s.id] && mine.length) { const M = MECH[s.id], avg = mine.reduce((a, b) => a + mechInfo(st, b).v, 0) / mine.length, n = mine.filter(b => mechNeed(st, b)).length;
    mech = `<div class="pfMech" data-tip="${esc(M.txt)}"><span>${M.icon} ${esc(M.name)}</span><span class="mBar"><i style="width:${Math.round(avg * 100)}%;background:${avg >= 0.7 ? 'var(--accent-emerald)' : avg >= 0.4 ? 'var(--accent-gold)' : 'var(--accent-crimson)'}"></i></span><b>%${Math.round(avg * 100)}</b>${n ? `<span class="neg">· ${n} şube</span>` : ''}</div>`; }
  return `<div class="card secCard pfCard" data-open="${s.id}" style="cursor:pointer">
    <div class="pfTop"><div class="sec-icon" style="background:${s.color}2a">${s.icon}</div>
      <div class="pfName"><h3>${s.name}</h3><span class="sub">${mine.length} şube${sc.director ? ' · 🧑‍💼 direktör' : ''}${rivals ? ' · ⚔️ ' + rivals + ' rakip' : ''}</span></div>
      <div class="pfVal"><b class="${profit >= 0 ? 'pos' : 'neg'}">${(profit >= 0 ? '' : '−') + money(Math.abs(profit))}<small> / gün</small></b>${tr == null ? '<span class="sub">günlük kâr</span>' : `<span class="pfTr ${tr >= 0 ? 'pos' : 'neg'}" data-tip="Dünkü kâr, şubelerin yaklaşık 2 haftalık ortalamasına göre">${tr >= 0 ? '▲ +' : '▼ −'}${(Math.abs(tr) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}%</span>`}</div></div>
    <div class="pfHealth" role="list" aria-label="Sektör sağlığı">${H.map(([n, c, t]) => `<span role="listitem" class="hc ${c}" data-tip="${esc(t)}"><i aria-hidden="true"></i>${n}<span class="vh"> ${c === 'ok' ? 'iyi' : c === 'warn' ? 'dikkat' : 'sorun'}</span></span>`).join('')}</div>
    ${mech}
    <div class="pfMeta sub">${autos}/${mine.length} şube tam otomatik${sc.campaign > 0 ? ' · 📣 kampanya ' + sc.campaign + ' gün' : ''} · ${shareChip(s.id)}</div>${supplyLine(s.id)}
    <div class="pfAct"><button class="btn small" data-open="${s.id}">Şubeler ›</button><button class="btn small ${can ? 'gold' : ''}" data-a="open" data-sec="${s.id}" ${can ? '' : 'disabled'}>＋ Yeni şube ${full ? '(bölge dolu)' : money(oc)}</button></div>${bulkRow(s.id, true)}</div>`;
}
function renderSectors() {
  if (view) return renderSectorDetail(view);
  let h = goalCard();
  if (st.synergy.length) h += `<div class="card" data-tabgo="holding" data-ht="growth" style="cursor:pointer;padding:8px 12px"><span class="sub">🔗 Aktif sinerjiler: </span>${st.synergy.map(id => `<span class="chip">${SYN[id].icon} ${esc(SYN[id].name)}</span>`).join('')}</div>`;
  const rank = curRank(st);
  if (!SEC_CATS.some(c => c[0] === secCat)) secCat = 'all';
  const inCat = (s) => secCat === 'all' || SEC_CAT[s.id] === secCat;
  let mineH = '', newH = '', nMine = 0, nOpen = 0, nLocked = 0, totP = 0;
  for (const s of SECTORS) {
    const sc = st.sectors[s.id];
    const { mine, profit } = sectorSummary(s.id);
    if (sc.entered) { nMine++; totP += profit; }
    if (!inCat(s)) continue;
    if (!sc.entered) {
      const locked = rank < SECTOR_RANK[s.id];
      const can = !locked && st.cash >= s.C;
      if (!locked) nOpen++; else nLocked++;
      newH += `<div class="card"><div class="row">
        <div class="sec-icon" style="background:${s.color}22;${locked ? 'filter:grayscale(1);opacity:.6' : ''}">${s.icon}</div>
        <div style="flex:1"><h3>${s.name}</h3><div class="sub">${locked ? '🔒 ' + RANK_INFO[SECTOR_RANK[s.id]].icon + ' ' + RANKS[SECTOR_RANK[s.id]][1] + ' rütbesinde açılır' : 'Şube başına ~' + qty(s.D) + ' ' + s.unit + '/gün talep · birim fiyat ' + money(s.P * st.priceMul)}</div><div class="sub sTag">${esc(s.tag)}</div>${supplyLine(s.id)}</div>
        <button class="btn ${can ? 'gold' : ''}" data-a="enter" data-sec="${s.id}" ${can ? '' : 'disabled'}>${locked ? '🔒' : 'Sektöre gir'}<br><span style="font-size:12px">${money(s.C)}</span></button>
      </div></div>`;
    } else mineH += secPortfolioCard(s, sc, mine, profit);
  }
  const cats = `<div class="catBar" role="toolbar" aria-label="Sektör kategorisi">${SEC_CATS.map(([k, l]) => { const n = k === 'all' ? SECTORS.length : SECTORS.filter(x => SEC_CAT[x.id] === k).length;
    return `<button class="catChip ${secCat === k ? 'on' : ''}" data-a="secCat" data-k="${k}" aria-pressed="${secCat === k}">${l} <span class="n">${n}</span></button>`; }).join('')}</div>`;
  h += `<div class="pfHead"><div><h2>Sektör portföyü</h2><span class="sub">${nMine ? nMine + ' sektör · ' + st.branches.length + ' şube · toplam ' : 'Henüz bir sektöre girmedin'}${nMine ? `<b class="${totP >= 0 ? 'pos' : 'neg'}">${money(totP)}</b>/gün` : ''}</span></div></div>${cats}`;
  // v24: önce sahip olunan işletmeler, sonra girilebilecek sektörler (masaüstünde ızgara)
  if (mineH) h += `<div class="secHead"><span>🏢 İşletmelerim</span><span class="sub">${mineH.split('pfCard').length - 1} sektör</span></div><div class="secGrid">${mineH}</div>`;
  else if (nMine) h += `<p class="sub" style="margin:4px 2px 10px">Bu kategoride işletmen yok.</p>`;
  if (newH) h += `<div class="secHead"><span>🧭 Yeni sektörler</span><span class="sub">${nOpen} sektöre girebilirsin · ${nLocked} kilitli</span></div><div class="secGrid">${newH}</div>`;
  return h;
}

function renderSectorDetail(sid) {
  const s = SEC[sid], sc = st.sectors[sid];
  const { mine, rev, profit } = sectorSummary(sid);
  if (!sc.entered) { view = null; return renderSectors(); }
  const oc = openCost(st, sid);
  const rivals = st.rivals.filter(r => r.sec === sid).length;
  const R = REG[st.regions.expand], inReg = secRegCount(st, sid), full = inReg >= MAX_BRANCHES;
  // v16: yönetim ayarları (direktör, yönetim seviyesi, müdür, strateji) 3+ şubede katlanır; şube listesi öne çıkar
  const cfgOpen = mine.length < 3 || secCfgOpen.has(sid), M0 = MODE[secMode(st, sid)] || { icon: '🔧', name: 'Karma (şubeye göre)' }, T0 = mgrTier(st, sid);
  const cfgHead = mine.length < 3 ? '' : `<button class="btn small cfgHead" data-a="seccfg" data-sec="${sid}" aria-expanded="${cfgOpen}" style="width:100%;margin-top:10px;text-align:left">⚙️ Yönetim ve strateji <span class="sub">· ${M0.icon} ${esc(M0.name)} · ${T0.icon} ${esc(T0.name)}${sc.director ? ' · 🧑‍💼 direktör' : ''}${sc.spec ? ' · ' + SPECS[sc.spec].icon + ' ' + esc(SPECS[sc.spec].name) : ''}</span><span style="float:right">${cfgOpen ? '▴' : '▾'}</span></button>`;
  const opts = REGIONS.filter(x => regionOpen(st, x.id) === true).map(x => `<option value="${x.id}" ${x.id === st.regions.expand ? 'selected' : ''}>${x.icon} ${esc(x.name)} (${secRegCount(st, sid, x.id)}/${MAX_BRANCHES})</option>`).join('');
  if (copySel[sid] && !mine.some(b => String(b.id) === String(copySel[sid]))) copySel[sid] = '';
  const A0 = newBranchAuto(st, sid, copySel[sid] ? +copySel[sid] : null);
  const copyRow = `<div class="row wrap" style="margin-top:8px;align-items:center"><span class="sub">⚙️ Yeni şubenin otomasyonu:</span>
      ${mine.length >= 2 ? `<select class="regSel cpSel" data-sel="copyFrom" data-sec="${sid}" aria-label="Yeni şubenin otomasyon ayarları"><option value="">Kurala göre</option>${mine.map(b => `<option value="${b.id}" ${String(copySel[sid]) === String(b.id) ? 'selected' : ''}>#${b.id} şubesinden kopyala</option>`).join('')}</select>` : ''}
      <span class="sub" data-newauto>${esc(autoTxt(A0.set))} · ${esc(A0.why)}</span></div>`;
  let h = `<button class="btn small" data-a="back" style="margin-bottom:10px">‹ Tüm sektörler</button>
  <div class="card"><div class="row">
    <div class="sec-icon" style="background:${s.color}33">${s.icon}</div>
    <div style="flex:1"><h3>${s.name}</h3><div class="sub">${mine.length} şube · ciro ${money(rev)} · kâr <span class="${profit >= 0 ? 'pos' : 'neg'}">${money(profit)}</span> /gün</div>
      <div>${synChips(sid)}${shareChip(sid)}${rivals ? `<span class="chip gold">⚔️ ${rivals} satılık rakip talebi %${Math.round((1 - rivalPressure(st, sid)) * 100)} düşürüyor</span>` : ''}</div>${supplyLine(sid, true)}</div></div>
    <div class="row wrap" style="margin-top:10px">
      <button class="btn gold" data-a="open" data-sec="${sid}" ${full || st.cash < oc ? 'disabled' : ''}>＋ Şube aç ${R.icon} ${full ? '(bölge dolu)' : money(oc)}</button>
      <button class="btn" data-a="campaign" data-sec="${sid}" ${sc.campaign > 0 || st.cash < campaignCost(st, sid) ? 'disabled' : ''}>📣 Reklam ${sc.campaign > 0 ? '(' + sc.campaign + ' gün)' : money(campaignCost(st, sid))}</button>
    </div>${inReg ? `<div class="sub" data-sat style="margin-top:6px">${esc(satLine(st, sid))}</div>` : ''}${copyRow}
    ${REGIONS.filter(x => regionOpen(st, x.id) === true).length < 2 && st.regions.expand === 'mahalle' ? '' : `<div class="row wrap" style="margin-top:8px;align-items:center"><span class="sub">📍 Yeni şube bölgesi:</span>
      <select class="regSel" data-sel="region" aria-label="Genişleme bölgesi">${opts}</select>
      <span class="sub">${inReg}/${MAX_BRANCHES} bu bölgede · talep ×${R.dm} · maliyet ×${R.cm}${st.regions.leaders[R.id] ? ' · 🏅 lider +%15' : ''}</span></div>`}
    ${regRule(R.id) ? `<div class="sub" style="margin-top:4px">${regRule(R.id).icon} <b>${esc(regRule(R.id).name)}:</b> ${esc(regRule(R.id).txt)}</div>` : ''}
    ${st.day < st.priceWar.until && mine.some(b => regRule(b.reg) && regRule(b.reg).priceWar) ? `<div class="chip" style="margin-top:6px;border-color:var(--red)">⚔️ Kuzey Amerika'da fiyat savaşı: ${st.priceWar.until - st.day} gün</div>` : ''}${bulkRow(sid)}
    ${cfgHead}<div style="display:${cfgOpen ? 'grid' : 'none'};gap:6px;margin-top:10px">
      ${mine.length < 2 && !sc.director ? '<div class="sub">🧑‍💼 Sektör direktörü ikinci şubeden sonra atanabilir.</div>' : `<button class="toggle" data-a="director" data-sec="${sid}" role="switch" aria-checked="${!!sc.director}"><span><b>🧑‍💼 Sektör direktörü (otomatik büyüme)</b><br><span class="sub">Yedek nakit bırakarak kendi başına şube açar (stokçu ve müdürüyle; bölge dolunca aynı ya da alt kademedeki açık bölgeye) ve yükseltir · ${money(directorWage(st, sid))}/gün</span></span><span class="sw ${sc.director ? 'on' : ''}"></span></button>`}
      ${modeCard(sid)}
    </div>
  </div>`;
  if (MECH[sid] && mine.length) { const M = MECH[sid], vals = mine.map(b => mechInfo(st, b)), avg = vals.reduce((a, x) => a + x.v, 0) / vals.length, n = mine.filter(b => mechNeed(st, b)).length;
    h += `<div class="card" id="mechCard"><h3>${M.icon} ${esc(M.name)}</h3><p class="sub" style="margin:4px 0">${esc(M.txt)}</p><div class="sub">Şubelerin ortalaması: <b>%${Math.round(avg * 100)}</b> sağlıklı${n ? ` · <span class="neg">${n} şubede ${esc(M.act.label)} gerekli</span>` : ''} · ${esc(M.act.label)} şube kartından yapılır; ${esc(AUTO_LBL[M.act.auto])} otomasyonu açık şubede çalışan kendisi yapar.</div></div>`; }
  if (SEC_LEVERS[sid] && (mine.length >= 2 || st.day >= 30)) h += leverCard(sid); // v24: sektöre özgü kararlar ikinci şubeden ya da 30. günden sonra tanıtılır
  if (cfgOpen && (mine.some(b => b.lvl >= 2) || st.sectors[sid].spec)) h += specCard(sid, mine); // v13: uzmanlaşma ilk yükseltmeden sonra tanıtılır
  // v7: bölge filtresi ve görünüm anahtarı (8+ şubede kompakt varsayılan)
  const regs = REGIONS.filter(x => mine.some(b => b.reg === x.id));
  if (brFilter !== 'all' && !regs.some(x => x.id === brFilter)) brFilter = 'all';
  const compact = brView ? brView === 'compact' : mine.length >= 8;
  const list = mine.filter(b => brFilter === 'all' || b.reg === brFilter);
  h += stockBar(sid, mine);
  if (mine.length > 1) h += `<div class="brTools" role="toolbar" aria-label="Şube listesi">
    <button class="btn small ${brFilter === 'all' ? 'on' : ''}" data-a="brf" data-k="all" aria-pressed="${brFilter === 'all'}">Tümü (${mine.length})</button>
    ${regs.length > 1 ? regs.map(x => `<button class="btn small ${brFilter === x.id ? 'on' : ''}" data-a="brf" data-k="${x.id}" aria-pressed="${brFilter === x.id}">${x.icon} ${esc(x.name)} (${mine.filter(b => b.reg === x.id).length})</button>`).join('') : ''}
    <span style="flex:1"></span>
    <button class="btn small ${!compact ? 'on' : ''}" data-a="brv" data-k="detail" aria-pressed="${!compact}">☰ Detaylı</button>
    <button class="btn small ${compact ? 'on' : ''}" data-a="brv" data-k="compact" aria-pressed="${compact}">▤ Kompakt</button></div>`;
  h += `<div class="branch-list ${compact ? 'compact' : ''}">`;
  for (const b of list) h += compact && !brOpen.has(b.id) ? branchRow(b) : branchCard(b, compact);
  return h + '</div>';
}
// sektöre özgü canlı gösterge (kafe müdavimleri, market raf tazeliği, galeri stok yaşı, lojistik filo yıpranması)
function mechRow(b) {
  const mi = mechInfo(st, b); if (!mi) return '';
  const M = MECH[b.sec], c = mechCost(st, b), need = mechNeed(st, b), col = mi.v < 0.4 ? 'var(--red)' : mi.v < 0.7 ? 'var(--gold)' : 'var(--green)';
  return `<div data-mx style="margin-top:8px"><div class="kv"><span data-tip="${esc(M.txt)}">${M.icon} ${esc(M.name)} ⓘ</span><span class="${need ? 'neg' : ''}"><b>${mi.val}</b> · ${esc(mi.fx)}</span></div>
    <div class="bar"><i style="width:${Math.round(Math.max(0.03, mi.v) * 100)}%;background:${col}"></i></div>
    <div class="row between" style="margin-top:4px"><span class="sub">${b[M.act.auto] ? '🤖 Otomatik ' + esc(AUTO_LBL[M.act.auto]) + ' açık: gerektiğinde çalışan kendisi yapar' : esc(M.act.desc)}</span>
    <button class="btn small ${need ? 'gold' : ''}" data-a="mech" data-id="${b.id}" ${c > st.cash ? 'disabled' : ''}>${M.act.label}${c > 0 ? ' · ' + money(c) : ''}</button></div></div>`;
}
// v24 (Aşama D): sektöre özgü strateji kolları
function leverCard(sid) {
  const fee = leverFee(st, sid);
  return `<div class="card" id="levers"><h3>🎯 ${esc(SEC[sid].name)} stratejisi</h3><p class="sub" style="margin:4px 0">Bu sektöre özgü kararlar. Değiştirmek ${fee > 0 ? money(fee) + ' tadilat ve sözleşme bedeli' : 'ücretsiz'}; etkisi bütün ${esc(SEC[sid].name)} şubelerine uygulanır.</p>
    ${SEC_LEVERS[sid].map(L => { const cur = leverOf(st, sid, L); return `<div style="margin-top:8px"><b>${L.icon} ${esc(L.name)}</b> <span class="sub">${esc(L.txt)}</span>
      <div class="seg lvSeg" role="radiogroup" aria-label="${esc(L.name)}" style="margin-top:4px">${L.opts.map((o, i) => `<button class="${o === cur ? 'on' : ''}" data-a="setLever" data-sec="${sid}" data-k="${L.id}" data-i="${i}" role="radio" aria-checked="${o === cur}" ${o !== cur && st.cash < fee ? 'disabled' : ''}>${esc(o.name)}<br><span class="sub">${esc(o.txt)}</span></button>`).join('')}</div></div>`; }).join('')}</div>`;
}
// v10: yönetim seviyesi ve müdür kademesi seçimi
function modeCard(sid) {
  const cur = secMode(st, sid), T = mgrTier(st, sid), M = MODE[cur];
  const modes = MODES.map(m => `<button class="${m.id === cur ? 'on' : ''}" data-a="setMode" data-sec="${sid}" data-k="${m.id}" role="radio" aria-checked="${m.id === cur}">${m.icon} ${m.name}</button>`).join('');
  const tiers = MGR_TIERS.map(t => { const fee = mgrHireFee(st, sid, t.id); return `<button class="${t.id === T.id ? 'on' : ''}" data-a="setMgr" data-sec="${sid}" data-k="${t.id}" role="radio" aria-checked="${t.id === T.id}" ${t.id !== T.id && st.cash < fee ? 'disabled' : ''}>${t.icon} ${t.name}<br><span class="sub">maaş ×${t.wage}${fee ? ' · ' + money(fee) : ''}</span></button>`; }).join('');
  return `<div><span class="sub">Yönetim seviyesi</span><div class="seg" role="radiogroup" aria-label="Yönetim seviyesi" style="margin-top:4px">${modes}</div>
    <div class="sub" style="margin-top:4px">${M ? esc(M.txt) : 'Karma: şubelerde farklı anahtarlar açık. Bir şubedeki değişiklik yalnızca o şubeyi etkiler.'}</div>
    ${(() => { const A = newBranchAuto(st, sid); return `<div class="row between" style="margin-top:4px"><span class="sub">🆕 Yeni şubeler: <b>${esc(autoTxt(A.set))}</b> · ${esc(A.why)}</span>${A.src === 'tpl' ? `<button class="btn small" data-a="setTpl" data-sec="${sid}">Kaldır</button>` : ''}</div>`; })()}</div>
    ${stratCard(sid)}
    <div><span class="sub">Müdür kademesi · ${esc(T.txt)}</span><div class="seg" role="radiogroup" aria-label="Müdür kademesi" style="margin-top:4px">${tiers}</div></div>`;
}
let brFilter = 'all', brView = null, stockDaysSel = 5; const brOpen = new Set();
// v9: toplu stok siparişi çubuğu (yalnızca elle stoklanan şube varsa)
function stockBar(sid, mine) {
  const man = mine.filter(b => !b.autoStock); if (!man.length) return '';
  const low = man.filter(b => stockDaysLeft(b) < LOW_STOCK_DAYS).length, plan = stockAllPlan(st, sid, stockDaysSel), S = SEC[sid];
  return `<div class="card"><div class="row between"><h3>📦 Toplu Stok Siparişi</h3><span class="sub">${man.length} elle stoklanan şube${low ? ' · <span class="neg">' + low + ' azalıyor</span>' : ''}</span></div>
    <div class="seg" style="margin-top:6px">${STOCK_DAYS.map(d => `<button class="${d === stockDaysSel ? 'on' : ''}" data-a="stockDays" data-k="${d}" aria-pressed="${d === stockDaysSel}">${d} gün</button>`).join('')}</div>
    ${S.spoil ? `<div class="sub" style="margin-top:4px">⚠️ Taze ürün: stok günde %${Math.round(S.spoil * 1000) / 10} bozulur, uzun sipariş israf eder.</div>` : ''}
    <button class="btn ${plan.items.length && st.cash > 0 ? 'gold' : ''}" style="width:100%;margin-top:6px" data-a="stockAll" data-sec="${sid}" ${plan.items.length && st.cash > 0 ? '' : 'disabled'}>Hepsini ${stockDaysSel} güne tamamla · ${money(plan.cost)}${plan.cost > st.cash && st.cash > 0 ? ' (nakit kadar)' : ''}</button></div>`;
}
function branchRow(b) {
  const s = SEC[b.sec], daysLeft = b.avgSales > 0 ? b.stock / b.avgSales : 99, low = daysLeft < 1.5;
  return `<div class="card branchCard ${b.last.stockout || b.stock < 1 ? 'alert-stockout' : ''}" data-branch="${b.id}">
    <div><b>${s.icon} #${b.id}</b> <span class="sub">Sv ${b.lvl} · ${regOf(b).icon}${st.regions.leaders[b.reg] ? '🏅' : ''}${b.autoStock && b.autoPrice && b.autoStaff ? ' · 🤖' : ''}</span></div>
    <div><span class="sub">Stok</span> <span class="${low ? 'neg' : ''}">${daysLeft > 50 ? '50+' : qty(daysLeft)} g</span><div class="bar mini"><i style="width:${Math.min(100, daysLeft / 5 * 100)}%;background:${low ? 'var(--red)' : 'var(--blue)'}"></i></div></div>
    <div class="${b.last.profit >= 0 ? 'pos' : 'neg'}" style="font-weight:800">${money(b.last.profit)}</div>
    <div class="row">${!b.autoStock ? `<button class="btn small" data-a="stock" data-id="${b.id}" aria-label="Stok al">📦</button>` : ''}<button class="btn small" data-a="brx" data-id="${b.id}" aria-label="Şube ayrıntıları">⋯</button></div></div>`;
}
