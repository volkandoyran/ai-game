'use strict';
// ui/wealth-board.js — Servet tablosu, kişisel gayrimenkul ve Yönetim Kurulu paneli.

// ---- v15: servet tablosu ve kişisel gayrimenkul ----
function renderWealth() {
  const w = wealthSheet(st);
  const row = (k, v, cls, sub) => `<div class="kv" style="padding:3px 0"><span>${k}${sub ? ' <span class="sub">' + sub + '</span>' : ''}</span><span class="${cls || ''}">${money(v)}</span></div>`;
  return `<div class="card"><h3>💼 Servet Tablosu</h3>
    <div class="split" style="margin-top:6px"><div><span class="sub">🏢 Holding net değeri</span><b style="color:var(--gold)">${money(w.holdingNet)}</b></div><div><span class="sub">👛 Kişisel servet</span><b style="color:#c5e1a5">${money(w.personal)}</b></div></div>
    <div class="sub" style="margin-top:8px"><b>🏢 Şirket</b></div>
    ${row('Şirketlerin toplam değeri', w.companies, '', 'şube, stok, mülk, hisse, mega proje')}
    ${row('Şirket kasası', w.cash, w.cash < 0 ? 'neg' : '')}
    ${row('Şirket borçları', -w.companyDebt, w.companyDebt > 0 ? 'neg' : '', 'kredi + eksi kasa')}
    ${w.minority > 0 ? row('Halka açık ortakların payı', -w.minority, 'neg', 'senin payın %' + Math.round(w.own * 100) + ' · net değere yalnızca senin payın sayılır') : ''}
    <div class="sub" style="margin-top:8px"><b>👛 Kişisel</b></div>
    ${row('Kişisel nakit', w.pCash)}
    ${row('Kişisel gayrimenkul', w.pHomes)}
    ${row('Koleksiyon', w.luxCounted, '', 'alış değeri ' + money(w.lux) + ', %' + LUX_NW * 100 + '\'i sayılır')}
    ${row('Kişisel borçlar', -w.pDebt, w.pDebt > 0 ? 'neg' : '', 'konut kredisi')}
    <div class="kv" style="margin-top:8px;font-weight:700"><span>Toplam net değer</span><span>${money(w.total)}</span></div>
    <p class="sub" style="margin:6px 0 0">Banka kredi limiti, tedarikçi vadesi, satın almalar ve kurul ödülleri yalnızca holding net değerine bakar. Kişisel varlıklar şirket kredisini büyütmez, kişisel borçlar da şirketi batırmaz. Rütbe ve rakip sıralaması toplam net değere göredir.</p></div>`;
}
function renderHomes() {
  return `<div class="card"><h3>🏡 Kişisel Gayrimenkul</h3>
    <p class="sub" style="margin:4px 0 0">Yalnızca 👛 Kişisel Servetle alınır (şu an ${money(st.personalWealth)}). Kira kişisel servete akar, değeri yavaşça artar, krizde düşer. İstersen %${MORT_DOWN * 100} peşinat + kişisel konut kredisiyle al (%${MORT_RATE * 100} faiz, ${MORT_DAYS} gün, taksit kişisel servetten).</p>
    <div class="lux">${HOMES.map(H => { const h = st.homes.find(x => x.id === H.id), price = H.price * st.priceMul;
      if (h) return `<div class="badge on"><div class="row between"><span class="bi">${H.icon}</span><span class="sub"><b style="color:var(--gold)">${money(h.v)}</b></span></div><b>${esc(H.name)}</b>
        <div class="sub">Kira ~${money(h.v * H.yield * 30)}/ay${h.debt ? ' · kredi ' + money(h.debt.left) + (h.debt.missed ? ' · <span class="neg">' + h.debt.missed + ' gün ödenmedi</span>' : '') : ''}</div>
        <div class="row wrap" style="margin-top:6px">${h.debt ? `<button class="btn small" data-a="payHome" data-k="${H.id}" ${st.personalWealth >= h.debt.left ? '' : 'disabled'}>Krediyi kapat</button>` : ''}<button class="btn small" data-a="sellHome" data-k="${H.id}">Sat · ${money(h.v * HOME_SELL - (h.debt ? h.debt.left : 0))}</button></div></div>`;
      return `<div class="badge"><div class="row between"><span class="bi">${H.icon}</span><span class="sub">${money(price)}</span></div><b>${esc(H.name)}</b>
        <div class="sub">Kira ~%${(H.yield * 365 * 100).toFixed(1)}/yıl · değer artışı ~%${(H.app * 365 * 100).toFixed(1)}/yıl</div>
        <div class="row wrap" style="margin-top:6px"><button class="btn small ${st.personalWealth >= price ? 'gold' : ''}" data-a="buyHome" data-k="${H.id}" ${st.personalWealth >= price ? '' : 'disabled'}>👛 Peşin al</button>
        <button class="btn small" data-a="buyHome" data-k="${H.id}" data-m="1" ${st.personalWealth >= price * MORT_DOWN ? '' : 'disabled'}>🏦 Krediyle · ${money(price * MORT_DOWN)}</button></div></div>`; }).join('')}</div></div>`;
}
function renderHoldingMain() {
  const ri = curRank(st), nw = netWorth(st);
  const next = RANKS[ri + 1];
  let prog = 100;
  if (next) { const lo = Math.log(Math.max(RANKS[ri][0], 1e5)), hi = Math.log(next[0]); prog = Math.max(0, Math.min(100, (Math.log(Math.max(nw, 1)) - lo) / (hi - lo) * 100)); }
  const ladder = RANKS.map(([t, n], i) => `<div class="${i <= ri ? 'done' : ''} ${i === ri ? 'cur' : ''}"><span class="li">${RANK_INFO[i].icon}</span>${esc(n)}</div>`).join('');
  const unlocks = RANKS.map(([t, n], i) => `<div class="kv" style="padding:3px 0"><span>${i <= ri ? '✅' : '🔒'} ${esc(n)} <span class="sub">${money(t)}</span></span><span class="sub" style="text-align:right">${esc(RANK_INFO[i].unlock)}</span></div>`).join('');
  const rep = st.rep;
  const repColor = rep >= 60 ? 'var(--green)' : rep >= 35 ? 'var(--gold)' : 'var(--red)';
  const syn = SYNERGIES.map(sy => {
    const pr = synergyProgress(st, sy), on = st.synergy.includes(sy.id);
    const req = (sy.need || []).map(x => `<span class="${pr.owned.has(x) ? '' : 'off'}" title="${SEC[x].name}">${SEC[x].icon}</span>`).join('');
    const anyTxt = sy.anyN ? ` + ${sy.anyN} ${sy.any ? '(' + sy.any.map(x => SEC[x].icon).join('') + ')' : 'sektör'}` : '';
    return `<div class="badge ${on ? 'on' : ''}"><div class="row between"><span class="bi">${sy.icon}</span><span class="sub">${on ? '<b class="pos">AKTİF</b>' : pr.have + '/' + pr.total}</span></div>
      <b>${esc(sy.name)}</b><div class="req">${req}<span class="sub" style="letter-spacing:0">${anyTxt}</span></div><div class="sub">${esc(sy.desc)}</div></div>`;
  }).join('');
  const perks = PERKS.map(p => {
    const l = meta.perks[p.id] || 0, active = pk(st, p.id);
    const cost = l < p.max ? p.cost(l) : 0;
    return `<div class="perk"><span class="pi">${p.icon}</span><span class="pl"><b>${esc(p.name)}</b> <span class="pips">${'●'.repeat(l)}${'○'.repeat(p.max - l)}</span><br><span class="sub">${esc(p.desc)}${active ? ' · bu holdingde ' + active + '. seviye etkin' : ''}</span></span>
      <button class="btn small ${l < p.max && meta.vision >= cost ? 'gold' : ''}" data-a="perk" data-k="${p.id}" ${l >= p.max || meta.vision < cost ? 'disabled' : ''}>${l >= p.max ? 'Tamam' : cost + ' 🔮'}</button></div>`;
  }).join('');
  const careerCard = `<div class="card"><h3>🎖️ Kariyer: ${RANK_INFO[ri].icon} ${esc(RANKS[ri][1])}</h3>
    <div class="ladder">${ladder}</div>
    ${next ? `<div class="kv" style="margin-top:10px"><span>Sonraki rütbe: ${esc(next[1])}</span><span>${money(nw)} / ${money(next[0])}</span></div><div class="bar"><i style="width:${prog}%;background:var(--gold)"></i></div>` : '<p class="sub">Zirvedesin. Global Holding kurarak yeniden yüksel!</p>'}
    ${st.won ? `<div class="lock" style="margin-top:8px">👑 Milyarder oldun, oyun sürüyor. Sıradaki hedefler: ${next ? esc(next[1]) + ' (' + money(next[0]) + ')' : 'zirvede kalmak'} · rakip sıralamasında ${holdPlace(st, nw) === 1 ? '1. kalmak' : '1. olmak (şu an ' + holdPlace(st, nw) + '.)'} · ${ACH.length - achCount(st)} başarım · istediğin an 🌍 Global Holding kurmak.</div>` : ''}
    <div style="margin-top:8px">${unlocks}</div></div>`;
  const repCard = `<div class="card"><h3>⭐ İtibar ve Güven</h3>
    <div class="kv" style="margin-top:6px"><span>Holding itibarı</span><span>${Math.round(rep)}/100 · müşteri akışı ×${repMul(st).toFixed(2)}</span></div>
    <div class="bar"><i style="width:${rep}%;background:${repColor}"></i></div>
    <div class="kv" style="margin-top:8px"><span>Güven</span><span class="hearts">${'❤'.repeat(Math.max(0, st.hearts))}${'♡'.repeat(Math.max(0, st.maxHearts - st.hearts))}</span></div>
    <p class="sub" style="margin:6px 0 0">Riskli kararlar, 10 gün eksi bakiye, ${LOAN_MISS_DAYS} gün ödenmeyen kredi taksiti ve çöken itibar kalp götürür. Kalpler biterse ${RESTRUCT_DAYS} günlük kayyum süreci başlar. ${st.hearts < st.maxHearts ? 'Sorunsuz geçen her ' + CALM_DAYS_PER_HEART + ' gün bir kalbi geri getirir (' + st.calm + '/' + CALM_DAYS_PER_HEART + ').' : 'Tüm kalpler yerinde.'} İtibar, kredi faizini de etkiler.</p></div>`;
  const synCard = `<div class="card"><h3>🔗 Holding Sinerji Ağacı</h3><p class="sub" style="margin:4px 0 0">Doğru sektör kombinasyonları kalıcı pasif bonus verir.</p><div class="syn">${syn}</div></div>`;
  const luxCard = `<div class="card"><h3>👑 Başkanlık Koleksiyonu</h3>
    <p class="sub" style="margin:4px 0 0">Statü varlıkları kalıcı ⭐ itibar, unvan ve Global Holding kurarken ek Kurucu Vizyonu kazandırır. Değerlerinin %${LUX_NW * 100}'i net değere sayılır. Koleksiyon itibar tabanı: ${Math.round(repTarget(st))}.<br><b style="color:#c5e1a5">Yalnızca 👛 Kişisel Servet ile alınır</b> (şu an ${money(st.personalWealth)}). Şirket kasası koleksiyona harcanamaz.</p>
    <div class="lux">${LUX.map(L => { const on = st.lux.some(x => x.id === L.id);
      return `<div class="badge ${on ? 'on' : ''}"><div class="row between"><span class="bi">${L.icon}</span><span class="sub">${on ? '<b style="color:var(--gold)">SENİN</b>' : money(L.price)}</span></div>
        <b>${esc(L.name)}</b><div class="sub">🏷️ ${esc(L.title)} · ⭐ +${L.rep} · 🔮 +%${Math.round(L.vision * 100)}</div>
        ${on ? '' : `<button class="btn small ${st.personalWealth >= L.price ? 'gold' : ''}" data-a="buyLux" data-k="${L.id}" ${st.personalWealth >= L.price && !st.restructuringDays ? '' : 'disabled'}>👛 Satın al</button>`}</div>`; }).join('')}</div></div>`;
  const visionCard = `<div class="card"><h3>🔮 Kurucu Vizyonu</h3>
    <p class="sub" style="margin:4px 0 6px">Kuruluş #${st.gen} · Harcanabilir vizyon: <b style="color:var(--gold)">${meta.vision} 🔮</b> · Toplam kazanılan: ${meta.total}. Burada aldığın perkler bir sonraki Global Holding kuruluşunda etkin olur.</p>
    ${perks}
    <div style="margin-top:10px">${st.won
      ? `<button class="btn gold" data-a="prestige" style="width:100%">🌍 Global Holding Kur (+${visionFor(st)} 🔮)</button>`
      : `<div class="lock">🔒 1 milyar ₺ net değere ulaşınca Global Holding kurup Kurucu Vizyonu kazanabilirsin.</div>`}</div></div>`;
  // v16 (Faz 10): Holding sekmesi tek uzun liste yerine konulara ayrıldı
  if (holdTab === 'career') return careerCard + renderCrisis() + renderRivals() + renderAch();
  if (holdTab === 'growth') return renderMega() + synCard;
  if (holdTab === 'personal') return renderWealth() + renderHomes() + luxCard + visionCard;
  return (crisisFx(st) ? crisisBanner() : '') + renderGoals() + renderBoard() + renderPolicy() + renderCSuite() + repCard;
}

// ---- v4: Yönetim Kurulu (Şirket Kasası / Kişisel Servet, maaş, temettü, sermaye) ----
function renderBoard() {
  const bd = st.board, p30 = profit30(st), pool = divPool(st), fz = st.restructuringDays > 0;
  const ratio = p30 > 0 ? bd.divRecent / p30 : 0;
  const tierName = ['Yok', 'Mütevazı', 'Cömert', 'Kraliyet'];
  const tiers = SALARY_TIERS.map((f, i) => {
    const amt = i ? Math.max(30e3, f * Math.max(0, p30)) : 0;
    return `<button class="${bd.tier === i ? 'on' : ''}" data-a="salary" data-t="${i}" ${i && fz ? 'disabled' : ''}>${tierName[i]}<br><span class="sub">${i ? money(amt) + '/ay' : '₺0'}</span></button>`;
  }).join('');
  const divs = [[0.25, '%25'], [0.5, '%50'], [1, 'Tümü']].map(([f, l]) => { const a = Math.floor(pool * f); return `<button class="btn small ${a >= 1000 && !fz ? 'gold' : ''}" data-a="dividend" data-f="${f}" ${a >= 1000 && !fz ? '' : 'disabled'}>💸 ${l}<br><span class="sub">${money(a)}</span></button>`; }).join('');
  const inj = [[0.5, '%50'], [1, 'Tümü']].map(([f, l]) => { const a = Math.floor(st.personalWealth * f); return `<button class="btn small" data-a="inject" data-f="${f}" ${a >= 1000 ? '' : 'disabled'}>🏦 ${l} şirkete<br><span class="sub">${money(a)}</span></button>`; }).join('');
  const rc = ratio > DIV_GREEDY ? 'var(--red)' : ratio > DIV_SAFE ? 'var(--gold)' : 'var(--green)';
  return `<div class="card"><h3>🏛️ Yönetim Kurulu</h3>
    <div class="split"><div><span class="sub">🏢 Şirket Kasası</span><b class="${st.cash < 0 ? 'neg' : ''}" style="color:${st.cash < 0 ? '' : 'var(--gold)'}">${money(st.cash)}</b></div>
      <div><span class="sub">👛 Kişisel Servet</span><b style="color:#c5e1a5">${money(st.personalWealth)}</b></div></div>
    <div class="kv" style="margin-top:8px"><span>Son 30 gün şirket kârı</span><span class="${p30 >= 0 ? 'pos' : 'neg'}">${money(p30)}</span></div>
    <div class="kv"><span>Dağıtılabilir kâr</span><span>${money(pool)}</span></div>
    <div class="sub" style="margin-top:8px">👔 Aylık Başkan maaşı <span class="sub">(şu an ${money(bd.salary)}/ay · toplam ${money(bd.salaryPaid)})</span></div>
    <div class="seg">${tiers}</div>
    <div class="sub">💸 Temettü dağıt <span class="sub">(%${DIV_WITHHOLD * 100} stopaj · toplam ${money(bd.divPaid)})</span></div>
    <div class="bulk" style="grid-template-columns:repeat(3,1fr)">${divs}</div>
    <div class="kv" style="margin-top:8px"><span>30 günlük dağıtım oranı</span><span style="color:${rc}">%${Math.round(ratio * 100)}</span></div>
    <div class="bar"><i style="width:${Math.min(100, ratio * 100)}%;background:${rc}"></i></div>
    <p class="sub" style="margin:6px 0 0">Kârın %${DIV_SAFE * 100}'sine kadarı güvenli. Üstü ⭐ itibarı düşürür, %${DIV_GREEDY * 100}'i aşarsa büyüme 20 gün yavaşlar. Maaş her gün kasadan ödenir ve gider yazılır.</p>
    <div class="sub" style="margin-top:8px">🏦 Sermaye artırımı (kişisel servetten şirkete)</div>
    <div class="bulk">${inj}</div></div>`;
}
function renderPolicy() {
  const cur = crisisPolicy(st), P = POLICIES.find(x => x.id === cur);
  return `<div class="card"><h3>📜 Yönetim Politikası</h3>
    <p class="sub" style="margin:4px 0 0">Karar kartları ve krizler 10x hızda seni durdurmadan bu politikayla çözülür. Otomasyon isteğe bağlıdır; "Manuel" seçersen her kartta sen karar verirsin.</p>
    <div class="seg">${POLICIES.map(x => `<button class="${cur === x.id ? 'on' : ''}" data-a="policy" data-k="${x.id}">${x.icon} ${esc(x.name)}</button>`).join('')}</div>
    <div class="sub">${P.icon} ${esc(P.desc)}. Riskli (🎲) seçenekleri otomatik politika asla seçmez.</div></div>`;
}
function renderCSuite() {
  if (curRank(st) < CSUITE_RANK) return `<div class="card"><h3>🏢 Merkez Ofis · C-Level</h3><div class="lock" style="margin-top:6px">🔒 CFO, CMO, COO, CEO, CTO, İK, Üretim ve Lojistik koltukları ${RANK_INFO[CSUITE_RANK].icon} ${RANKS[CSUITE_RANK][1]} rütbesinde açılır (${money(RANKS[CSUITE_RANK][0])} net değer).</div></div>`;
  const fz = st.restructuringDays > 0;
  const rows = CSUITE.map(C => {
    const l = csl(st, C.id), e = execOf(st, C.id), c = l < CS_MAX ? csCost(l) * (e && e.promo ? EXEC_PROMO_DISC : 1) : 0, tc = csTransferCost(st, C.id);
    const per = e ? `<div class="sub" style="margin-top:2px">👤 <b>${esc(e.name)}</b> · kıdem ${st.day - e.since} gün · performans <span class="${e.perf >= 60 ? 'pos' : e.perf < 35 ? 'neg' : 'gold'}">${e.perf}</span> · sadakat <span class="${e.loy >= 60 ? 'pos' : e.loy < 40 ? 'neg' : 'gold'}">${Math.round(e.loy)}</span>${e.promo ? ' · <span class="chip gold">terfiye hazır −%' + Math.round((1 - EXEC_PROMO_DISC) * 100) + '</span>' : ''}</div>` : '';
    return `<div class="cs"><span class="ci">${C.icon}</span><div class="cb"><b>${C.name}</b> <span class="sub">${esc(C.title)}</span> <span class="pips">${'●'.repeat(l)}${'○'.repeat(CS_MAX - l)}</span>
      <div class="sub">${l ? esc(C.desc(l)) + ' · maaş ' + money(csWage(l)) + '/gün' : 'Koltuk boş · 1. seviye: ' + esc(C.desc(1))}</div>${per}
      <div class="row wrap" style="margin-top:6px">
        ${l < CS_MAX ? `<button class="btn small ${st.cash >= c && !fz ? 'gold' : ''}" data-a="hireC" data-k="${C.id}" ${st.cash >= c && !fz ? '' : 'disabled'}>${l ? '⬆ Seviye atlat' : '➕ İşe al'} ${money(c)}</button>` : '<span class="chip gold">En üst seviye</span>'}
        ${l < CS_TRANSFER_LVL ? `<button class="btn small" data-a="transferC" data-k="${C.id}" ${st.cash >= tc && !fz ? '' : 'disabled'}>🔁 Yıldız transferi (Sv ${CS_TRANSFER_LVL}) ${money(tc)}</button>` : ''}
        ${l && e ? `<button class="btn small" data-a="bonusC" data-k="${C.id}" ${st.cash >= csWage(l) * EXEC_BONUS_DAYS ? '' : 'disabled'}>🎁 Prim ${money(csWage(l) * EXEC_BONUS_DAYS)}</button>` : ''}
        ${l ? `<button class="btn small red" data-a="fireC" data-k="${C.id}">Görevden al · tazminat ${money(csWage(l) * EXEC_SEV_DAYS)}</button>` : ''}</div></div></div>`;
  }).join('');
  return `<div class="card"><h3>🏢 Merkez Ofis · C-Level</h3>
    <p class="sub" style="margin:4px 0 0">Şube müdürlerinin üstünde, tüm holdingi etkileyen stratejik koltuklar. Her koltukta bir yönetici var: performansı şirketin büyümesiyle, sadakati performans, kriz ve İK ile değişir. ${EXEC_PROMO_DAYS} günlük kıdem başına terfi indirimli; sadakat 30'un altına düşerse rakibe geçebilir. Görevden almada ${EXEC_SEV_DAYS} günlük maaş tazminat ödenir. Toplam C-Level maaşı: ${money(csWages(st))}/gün.</p>${rows}</div>`;
}
function renderMega() {
  if (curRank(st) < MEGA_RANK) return `<div class="card"><h3>🏗️ Mega Projeler</h3><div class="lock" style="margin-top:6px">🔒 ${RANK_INFO[MEGA_RANK].icon} ${RANKS[MEGA_RANK][1]} rütbesinde açılır. 100 Milyon ₺ ile 1 Milyar ₺ arası dev yatırımlar şirket değerini katlar.</div></div>`;
  const fz = st.restructuringDays > 0;
  const rows = MEGA.map(M => {
    const pr = st.megaProjects[M.id], price = M.price * st.priceMul;
    let right;
    if (!pr) right = `<button class="btn ${st.cash >= price && !fz ? 'gold' : ''}" style="width:100%;margin-top:6px" data-a="buildMega" data-k="${M.id}" ${st.cash >= price && !fz ? '' : 'disabled'}>🏗️ İnşaata başla · ${money(price)}</button>`;
    else if (pr.left > 0) right = `<div class="kv" style="margin-top:6px"><span>İnşaat sürüyor</span><span>${pr.left} gün kaldı</span></div><div class="bar"><i style="width:${(1 - pr.left / M.days) * 100}%;background:var(--blue)"></i></div>`;
    else right = `<div class="sub pos" style="margin-top:4px">✅ Tamamlandı · şirket değerinde ${money((pr.paid || M.price) * M.val)}</div>`;
    return `<div class="stk"><div class="row between"><span style="font-size:15px">${M.icon} <b>${esc(M.name)}</b></span><span class="sub">${M.days} gün · değer ×${M.val}</span></div>
      <div class="sub" style="margin-top:4px">${esc(M.desc)}</div>${right}</div>`;
  }).join('');
  return `<div class="card"><h3>🏗️ Mega Projeler</h3>
    <p class="sub" style="margin:4px 0 0">Biriken nakdi değere çevir: inşaat süresince harcamanın %80'i, bitince ${MEGA.map(m => '×' + m.val).filter((v, i, a) => a.indexOf(v) === i).join('/')} katı şirket değerine sayılır ve kalıcı bonus verir.</p>${rows}</div>`;
}

