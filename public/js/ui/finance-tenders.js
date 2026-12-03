'use strict';
// ui/finance-tenders.js — Finans alt sekmeleri, İhale Masası, pazarlık ve batık şirket kartları.

// ---- Finans sekmesi: Banka · Borsa · Gayrimenkul alt sekmeleri ----
function renderFinance() {
  const tabs = [['bank', '🏦 Banka'], ['tenders', '📜 İhale'], ['stocks', '📈 Borsa'], ['estate', '🏢 Mülk']]
    .map(([k, l]) => `<button class="${finTab === k ? 'on' : ''}" data-a="fintab" data-t="${k}">${l}</button>`).join('');
  return `<div class="seg seg4" style="margin-top:0">${tabs}</div>` + (finTab === 'stocks' ? renderStocks() : finTab === 'estate' ? renderEstate() : finTab === 'tenders' ? renderTenders() : renderBank());
}
const tenderOk = (t) => st.branches.filter(b => b.sec === t.sec).length >= t.need;
// ---- v5: 📜 İhale Masası (kâr marjı kaydırıcısı) ----
const tenderMargin = {}, tenderFast = {}; // ihale id → kaydırıcıdaki marj / hızlı teslim (yalnızca arayüz durumu)
const OVER_AVG = (OVERRUN_MIN + OVERRUN_MAX) / 2;
function tenderQuote(t, m) {
  return { total: t.budget * (1 + m), exp: t.budget * (m - OVER_AVG), worst: t.budget * (m - OVERRUN_MAX), best: t.budget * (m - OVERRUN_MIN), p: tenderWinP(st, t, m, !!tenderFast[t.id]) };
}
function tenderQuoteHTML(t, m) {
  const q = tenderQuote(t, m), pp = Math.round(q.p * 100);
  const risk = q.worst < 0 ? (q.exp < 0 ? '<span class="neg">⚠️ Beklenen sonuç zarar; kazansan da ⭐ kaybedebilirsin</span>' : '<span class="warn">⚠️ Maliyet aşımında zarar riski</span>') : '<span class="pos">✓ Maliyet aşsa bile kârda kalırsın</span>';
  return `<div class="kv"><span>Teklif fiyatı</span><b>${money(q.total)}</b></div>
    <div class="kv"><span>Kazanma şansı</span><b class="${pp >= 60 ? 'pos' : pp >= 30 ? 'warn' : 'neg'}">%${pp}</b></div>
    <div class="bar"><i style="width:${pp}%;background:${pp >= 60 ? 'var(--green)' : pp >= 30 ? 'var(--gold)' : 'var(--red)'}"></i></div>
    <div class="kv"><span>Tahmini kâr</span><span class="${q.exp >= 0 ? 'pos' : 'neg'}">${money(q.exp)} <span class="sub">(${money(q.worst)} … ${money(q.best)})</span></span></div>
    <div class="sub">${risk}</div>${readyHTML(t, !!tenderFast[t.id], m)}`;
}
// v12: rakipler ve şirketin yeterlilik dökümü
function readyHTML(t, fast, m) {
  const R = tenderReady(st, t, fast), ic = (v) => v >= 1 ? '✓' : '✗', cl = (v) => v >= 1 ? 'pos' : 'neg';
  return `<div class="sub" style="margin-top:4px">⚔️ ${t.rivals || 2} rakip teklif veriyor (marjları %${RIVAL_LO * 100}–%${RIVAL_HI * 100}); hepsini geçme şansın %${Math.round(tenderBeat(t, m) * 100)} · yeterlilik puanın %${Math.round(tenderQual(st, t, fast) * 100)}</div>
    <div class="sub"><span class="${cl(R.cap)}">${ic(R.cap)} Kapasite: iş ${pct(R.need)}, boş ${pct(Math.max(0, R.free))}</span> · <span class="${cl(R.staff)}">${ic(R.staff)} Kadro %${Math.round(R.staffR * 100)}</span> · <span class="${cl(R.stock)}">${ic(R.stock)} Stok ${qty(R.stockD)} g</span> · <span class="${cl(R.fin)}">${ic(R.fin)} Finans</span></div>`;
}
function renderTenders() {
  const fz = st.restructuringDays > 0;
  const cons = st.contracts.map(c => {
    const loss = c.daily - c.cost < 0;
    return `<tr><td>${SEC[c.sec].icon} ${esc(c.name)}${loss ? ' <span class="neg">⚠️</span>' : ''}</td><td>${c.left} gün</td><td class="${loss ? 'neg' : 'pos'}">${money(c.daily - c.cost)}</td><td class="${c.net >= 0 ? 'pos' : 'neg'}">${money(c.net)}</td></tr>`;
  }).join('');
  const rows = st.activeTenders.map(t => {
    const S = SEC[t.sec], have = st.branches.filter(b => b.sec === t.sec).length, ok = have >= t.need;
    let act;
    if (t.bid != null) act = `<div class="chip gold" style="margin-top:6px;display:block">✉️ ${money(t.budget * (1 + t.bid))} teklif verildi (marj ${pct(t.bid)}) · kazanma şansı ~%${Math.round(tenderWinP(st, t, t.bid) * 100)} · sonuç Gün ${t.until}</div>`;
    else {
      const m = tenderMargin[t.id] != null ? tenderMargin[t.id] : BID_DEF, can = ok && st.cash >= t.deposit && !fz;
      act = `<label class="tmLbl" for="tm-${t.id}">Kâr marjı: <b id="tmv-${t.id}">${pct(m)}</b></label>
        <input type="range" class="tmRange" id="tm-${t.id}" data-tm="${t.id}" min="${BID_MIN}" max="${BID_MAX}" step="0.01" value="${m}" aria-label="${esc(t.name)} kâr marjı">
        <div class="row between sub"><span>Ucuz teklif: kolay kazanır, zarar riski</span><span>Pahalı: yüksek kâr, zor kazanır</span></div>
        <div class="seg" style="margin-top:6px">${[[0, '🚚 Normal teslim · ' + t.days + ' gün'], [1, '⚡ Hızlı · ' + Math.max(5, Math.round(t.days * FAST_DAYS)) + ' gün, şans +%10, iş yükü ×1,4']].map(([f, l]) => `<button class="${!!tenderFast[t.id] === !!f ? 'on' : ''}" data-a="tfast" data-id="${t.id}" data-k="${f}" aria-pressed="${!!tenderFast[t.id] === !!f}">${l}</button>`).join('')}</div>
        <div class="tq" id="tq-${t.id}">${tenderQuoteHTML(t, m)}</div>
        <button class="btn ${can ? 'gold' : ''}" style="width:100%;margin-top:6px" data-a="bid" data-id="${t.id}" ${can ? '' : 'disabled'}>✉️ Teklif ver · teminat ${money(t.deposit)}</button>`;
    }
    return `<div class="stk"><div class="row between"><span>${S.icon} <b>${esc(t.name)}</b></span><span class="chip ${t.gov ? 'gold' : ''}">${t.gov ? '🏛️ Devlet' : '🏢 Özel'}</span></div>
      <div class="sub" style="margin-top:4px">Tahmini maliyet ${money(t.budget)} · iş süresi ${t.days} gün · teklifler ${Math.max(0, t.until - st.day)} gün içinde kapanır</div>
      <div class="sub ${ok ? 'pos' : 'neg'}">Şart: en az ${t.need} ${S.name} şubesi (sende ${have})</div>${act}</div>`;
  }).join('');
  return `<div class="card"><h3>📜 İhale Masası</h3>
    <p class="sub" style="margin:4px 0 0">Her ${TENDER_PERIOD} günde 3 yeni ihale açılır. Kaydırıcıyla kâr marjını seç: yüksek teklif yapay zekâ rakiplere kaybeder, çok düşük marj maliyet aşımında zarar ettirir ve ⭐ kaybettirir. Gerçek maliyet iş başlayınca belli olur (tahminin %${Math.round(OVERRUN_MIN * -100)} altı ile %${Math.round(OVERRUN_MAX * 100)} üstü arası). Şans itibarına (devlet ihalelerinde daha çok) ve pazar payına bağlıdır. Kaybedersen teminat iade edilir; şube sayın şartın altına düşerse sözleşme feshedilir ve teminat yanar.</p>
    <div class="kv" style="margin-top:6px"><span>Sonraki ihale turu</span><span>Gün ${st.nextTender}</span></div>
    <div class="kv"><span>Kazanılan ihale</span><span>${st.stats.tenders || 0}</span></div>
    ${cons ? `<table style="margin-top:6px"><tr><th>Sözleşme</th><th>Kalan</th><th>Günlük net</th><th>Toplam</th></tr>${cons}</table>` : ''}</div>
    ${rows || '<div class="card sub">Şu an açık ihale yok. ' + (st.branches.length ? 'Sonraki tur Gün ' + st.nextTender + '.' : 'Sektörlere girdikçe sana uygun ihaleler çıkar.') + '</div>'}`;
}
function tenderSlide(el) {
  const id = +el.dataset.tm, t = st && st.activeTenders.find(x => x.id === id); if (!t) return;
  const m = Math.round(+el.value * 100) / 100; tenderMargin[id] = m;
  const v = $('tmv-' + id), q = $('tq-' + id);
  if (v) v.textContent = pct(m);
  if (q) q.innerHTML = tenderQuoteHTML(t, m);
  holdUntil = performance.now() + 1500;
}
function stockSpark(h) { // borsa kartı; v24 KPI spark() ile aynı adı taşıdığı için gölgelenmiş, çizgi görünmüyordu
  if (!h || h.length < 2) return '';
  let lo = Infinity, hi = -Infinity; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1, n = h.length - 1;
  const pts = h.map((v, i) => (i / n * 100).toFixed(1) + ',' + (32 - (v - lo) / span * 30).toFixed(1)).join(' ');
  const up = h[h.length - 1] >= h[0];
  return `<svg class="spark" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${up ? '#35c58a' : '#f06b72'}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${pts}"/></svg>`;
}
const nextStep = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
function renderIPO() {
  const I = st.ipo;
  if (!I) {
    const reqs = ipoReqs(st), ok = reqs.every(x => x[1]), val = marketValue(st);
    return `<div class="card"><h3>🔔 Halka Arz</h3>
      <p class="sub" style="margin:4px 0 6px">Holdinginin bir kısmını borsada satıp büyüme sermayesi topla. Hisse, kâra dayalı piyasa değerlemesinden %${Math.round((1 - IPO_DISC) * 100)} iskontoyla satılır, aracı kurum %${IPO_FEE * 100} alır. Sonra kârın ve temettünün bir kısmı halka açık ortaklara ait olur; net değerine yalnızca senin payın sayılır. Hisse fiyatı yatırımcı güveniyle oynar.</p>
      ${reqs.map(([t, k]) => `<div class="sub">${k ? '✅' : '⬜'} ${esc(t)}</div>`).join('')}
      <div class="row wrap" style="margin-top:8px;gap:6px">${IPO_FLOATS.map(f => { const total = IPO_SHARES / (1 - f), get = total * f * val / IPO_SHARES * IPO_DISC * (1 - IPO_FEE);
        return `<button class="btn ${ok ? 'gold' : ''}" data-a="ipo" data-d="${f}" ${ok ? '' : 'disabled'}>%${f * 100} halka arz<br><span style="font-size:12px">kasaya ~${money(get)}</span></button>`; }).join('')}</div></div>`;
  }
  const h = I.h, prev = h.length > 1 ? h[h.length - 2] : I.price, ch = I.price / prev - 1, own = ownShare(st), mcap = I.price * I.total;
  const ch2 = h.length > 2 ? lineChart([{ name: IPO_TICKER, color: CH_IN, vals: h }], h.map((_, i) => st.day - (h.length - 1 - i)), IPO_TICKER + ' hisse fiyatı') : '';
  const conf = Math.round(I.conf), bb = Math.min(I.pub, I.total * 0.01) * I.price * 1.02, canIssue = 1 - (I.pub + I.total * 0.1) / (I.total * 1.1) >= IPO_CONTROL;
  return `<div class="card"><h3>🔔 ${IPO_TICKER} · Senin hissen</h3>
    <div class="kpis" style="margin-top:8px">
      ${kpiTile('Hisse fiyatı', money(I.price), ch >= 0 ? 'pos' : 'neg', (ch >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(ch)).slice(1) + ' bugün')}
      ${kpiTile('Piyasa değeri', money(mcap), 'gold', I.total.toLocaleString('tr-TR', { maximumFractionDigits: 0 }) + ' hisse')}
      ${kpiTile('Senin payın', '%' + Math.round(own * 100), own >= 0.6 ? 'pos' : 'gold', 'halka açık %' + Math.round((1 - own) * 100))}
      ${kpiTile('Yatırımcı güveni', conf, conf >= 60 ? 'pos' : conf >= 40 ? 'gold' : 'neg', conf >= 60 ? 'iyimser' : conf >= 40 ? 'temkinli' : 'kaygılı', 'Büyüme, kâr, borç oranı, itibar, temettü, CEO ve krizler belirler')}
    </div>
    ${ch2}
    <div class="row wrap" style="margin-top:8px;gap:6px">
      <button class="btn" data-a="ipoBuyback" ${st.cash >= bb && I.pub > 0 ? '' : 'disabled'}>🔁 %1 geri al<br><span style="font-size:12px">${money(bb)} · güven +3</span></button>
      <button class="btn" data-a="ipoIssue" ${canIssue ? '' : 'disabled'}>📄 %10 ikincil arz<br><span style="font-size:12px">~${money(I.total * 0.1 * I.price * 0.95 * (1 - IPO_FEE))} · güven −5</span></button>
    </div>
    <div class="sub" style="margin-top:6px">Halka arzda ${money(I.raised)} toplandı (${I.day}. gün). Payın %${IPO_CONTROL * 100}'in altına inemez. Hisseyle birleşme için rakip holding kartına bak (Holding › Kariyer).</div></div>`;
}
function renderStocks() {
  const m = st.mkt;
  let val = 0, cost = 0;
  for (const id in st.port) { val += st.port[id].q * m.p[id]; cost += st.port[id].cost; }
  const pl = val - cost;
  const nextDiv = st.day % DIV_PERIOD < 15 ? st.day - st.day % DIV_PERIOD + 15 : st.day - st.day % DIV_PERIOD + DIV_PERIOD + 15;
  const volTxt = (v) => v < 0.018 ? 'Düşük risk' : v < 0.03 ? 'Orta risk' : 'Yüksek risk';
  const rows = STOCKS.map(x => {
    const h = m.h[x.id], p = m.p[x.id], prev = h.length > 1 ? h[h.length - 2] : p, ch = p / prev - 1;
    const ch30 = h.length > 1 ? p / h[Math.max(0, h.length - 31)] - 1 : 0;
    const own = st.port[x.id], o = st.autoPolicies.orders[x.id] || { tp: 0, sl: 0 };
    const ownTxt = own ? `Elinde ${qty(own.q)} adet · ${money(own.q * p)} · <span class="${own.q * p >= own.cost ? 'pos' : 'neg'}">${pct(own.q * p / own.cost - 1)}</span>` : 'Elinde yok';
    const buys = [0.1, 0.25, 0.5].map(f => `<button class="btn small" data-a="sbuy" data-id="${x.id}" data-f="${f}" ${st.cash < 1000 ? 'disabled' : ''} title="Nakdinin %${f * 100}'i ile al">Al %${f * 100}</button>`).join('');
    return `<div class="stk"><div class="row between"><span>${x.icon} <b>${x.id}</b> <span class="sub">${esc(x.name)}</span></span>
        <span style="text-align:right;white-space:nowrap"><b>${money(p)}</b> <span class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'}${pct(Math.abs(ch)).slice(1)}</span></span></div>
      ${stockSpark(h)}
      <div class="sub">${volTxt(x.vol)} · temettü %${(x.div * 100).toFixed(1)} / 30 gün · 60 gün: <span class="${ch30 >= 0 ? 'pos' : 'neg'}">${pct(ch30)}</span></div>
      <div class="sub" style="margin-top:2px">${ownTxt}</div>
      <div class="tradeRow">${buys}
        <button class="btn small" data-a="ssell" data-id="${x.id}" data-f="0.5" ${own ? '' : 'disabled'} title="Yarısını sat">Sat ½</button>
        <button class="btn small red" data-a="ssell" data-id="${x.id}" data-f="1" ${own ? '' : 'disabled'} title="Hepsini sat">Sat tümü</button></div>
      <div class="ordRow">
        <button class="btn small ${o.tp ? 'on' : ''}" data-a="order" data-id="${x.id}" data-k="tp" data-v="${nextStep(TP_STEPS, o.tp)}" title="Kâr bu orana ulaşınca hepsini otomatik sat">🎯 Hedef kâr: ${o.tp ? '+%' + o.tp * 100 : 'kapalı'}</button>
        <button class="btn small ${o.sl ? 'on' : ''}" data-a="order" data-id="${x.id}" data-k="sl" data-v="${nextStep(SL_STEPS, o.sl)}" title="Zarar bu orana inince hepsini otomatik sat">🛑 Zarar durdur: ${o.sl ? '−%' + o.sl * 100 : 'kapalı'}</button></div></div>`;
  }).join('');
  return renderIPO() + `<div class="card"><h3>📈 Borsa</h3>
    <div class="kv" style="margin-top:6px"><span>Portföy değeri</span><span>${money(val)}</span></div>
    <div class="kv"><span>Kâr / zarar</span><span class="${pl >= 0 ? 'pos' : 'neg'}">${money(pl)}${cost ? ' (' + pct(pl / cost) + ')' : ''}</span></div>
    <div class="kv"><span>Sonraki temettü</span><span>Gün ${nextDiv}</span></div>
    <p class="sub" style="margin:6px 0 0">Fiyatlar her gün dalgalanır; piyasa olayları ilgili hisseleri etkiler. Haber bandındaki analist ipuçlarını takip et (her zaman doğru çıkmazlar). Alım-satım komisyonu %${STOCK_FEE * 100}. "Al" butonları Şirket Kasasının yüzdesiyle alır. 🎯/🛑 otomatik emirler 10x hızda da her gün kontrol edilir ve hissenin tamamını satar; emir sonraki alımlarda da geçerli kalır.</p></div>${rows}`;
}
function renderEstate() {
  const rank = curRank(st);
  let total = 0, rent = 0;
  for (const x of st.props) { total += x.v; rent += propNet(st, x); }
  const shop = PROPS.map(P => {
    const n = st.props.filter(x => x.type === P.id).length, price = propPrice(st, P.id);
    const locked = rank < P.rank;
    return `<div class="stk"><div class="row between"><span style="font-size:15px">${P.icon} <b>${esc(P.name)}</b></span><span class="sub">${n}/${PROP_MAX}</span></div>
      <div class="sub" style="margin-top:4px">${locked ? '🔒 ' + RANKS[P.rank][1] + ' rütbesinde açılır' : (() => { const t = { v: price, type: P.id, reg: st.regions.expand || 'mahalle', vacant: 0 }; return (REG[t.reg] || REG.mahalle).icon + ' ' + esc((REG[t.reg] || REG.mahalle).name) + ' · günlük net kira ' + money(propNet(st, t)) + ' · net yıllık ~%' + Math.round(propNet(st, t) / price * 365 * 100) + ' · kiracı kaybı riski ' + (P.loss >= 0.005 ? 'yüksek' : P.loss >= 0.003 ? 'orta' : 'düşük'); })()}</div>
      <div class="buyRow"><button class="btn ${!locked && n < PROP_MAX && st.cash >= price ? 'gold' : ''}" data-a="buyProp" data-k="${P.id}" ${locked || n >= PROP_MAX || st.cash < price ? 'disabled' : ''}>Satın al · ${money(price)}</button>
      ${negoBtn('prop', P.id, locked || n >= PROP_MAX || st.cash < price * (1 - NEGO_FLOOR_MAX))}</div></div>`;
  }).join('');
  const owned = st.props.map(x => { const P = PROP[x.type]; return `<tr><td>${P.icon} ${esc(P.name)}</td><td>${money(x.v)}</td><td class="${propNet(st, x) >= 0 ? 'pos' : 'neg'}">${money(propNet(st, x))}${x.vacant > 0 ? ' <span class="sub">(boş · ' + x.vacant + ' g)</span>' : ''}</td><td><button class="btn small" data-a="sellProp" data-id="${x.id}" title="Satış: ${money(x.v * propSellMul(st, x))}">Sat · ${money(x.v * propSellMul(st, x))}</button></td></tr>`; }).join('');
  return `<div class="card"><h3>🏢 Gayrimenkul & Kira Geliri</h3>
    <div class="kv" style="margin-top:6px"><span>Portföy değeri</span><span>${money(total)}</span></div>
    <div class="kv"><span>Günlük net kira</span><span class="pos">${money(rent)}</span></div>
    <p class="sub" style="margin:6px 0 0">Mülk, aldığın andaki genişleme bölgesinde olur; pahalı bölgelerde kira ve değer artışı yüksektir. Her gün bakım ve emlak vergisi ödenir. Kiracı çıkarsa mülk bir süre boş kalır. Durgunlukta kiracı kaybı artar, değer düşer. Satış fiyatı piyasaya ve doluluğa bağlıdır (%75–95). Kira, sen yokken de birikir.</p>
    ${owned ? `<table style="margin-top:6px"><tr><th>Mülk</th><th>Değer</th><th>Kira/gün</th><th></th></tr>${owned}</table>` : ''}</div>${shop}`;
}

// ---- v5: pazarlık butonu ----
function negoBtn(kind, ref, off) {
  const bl = (st.negoBlock[kind + ':' + ref] || 0) - st.day;
  if (bl > 0) return `<button class="btn" disabled title="Satıcı masadan kalktı">😤 ${bl} gün bekle</button>`;
  const fz = st.restructuringDays > 0;
  return `<button class="btn" data-a="negoStart" data-kind="${kind}" data-ref="${ref}" ${off || fz || st.nego ? 'disabled' : ''}>🤝 Pazarlık Yap</button>`;
}
// ---- v5: batık şirket kurtarma kartları ----
function renderTurnarounds() {
  if (curRank(st) < MA_RANK) return '';
  const fz = st.restructuringDays > 0, reg = REG[st.regions.expand];
  const deals = st.turnaroundDeals.map(d => {
    const S = SEC[d.sec], fits = secRegCount(st, d.sec) + d.n <= MAX_BRANCHES, okDebt = d.debt <= creditRoom(st) + 1, can = fits && okDebt && st.cash >= d.price && !fz;
    return `<div class="stk"><div class="row between"><span>${S.icon} <b>${esc(d.name)}</b></span><span class="sub">${d.until - st.day} gün kaldı</span></div>
      <div class="sub" style="margin-top:4px">${d.n} şube · seviye ${d.lvl} · gerçek değer ${money(d.fair)} · devralınan borç <span class="neg">${money(d.debt)}</span> → yapılandırılmış ${money(turnDebtTotal(st, d))} (90 gün taksit)</div>
      ${okDebt ? '' : `<div class="sub neg">Banka bu borcun devrine onay vermez: kalan kredi kapasiten ${money(creditRoom(st))}.</div>`}
      <div class="sub">Kurtarırsan şirket değerine ~${money(d.fair * 1.5)} eklenir, ⭐ +5. ${TURN_DAYS} günde kâra geçiremezsen ⭐ −5.</div>
      <button class="btn ${can ? 'gold' : ''}" style="width:100%;margin-top:6px" data-a="buyTurn" data-id="${d.id}" ${can ? '' : 'disabled'}>🩹 Devral · ${money(d.price)} → ${reg.icon} ${esc(reg.name)}${fits ? '' : ' (bölge dolu)'}</button></div>`;
  }).join('');
  const act = st.turnarounds.map(t => {
    const mine = st.branches.filter(b => t.ids.includes(b.id));
    const C = turnCheck(st, t, mine), p = C.p, managed = C.managed;
    return `<div class="stk"><div class="row between"><span>${SEC[t.sec].icon} <b>${esc(t.name)}</b></span><span class="sub">${t.until - st.day} gün kaldı</span></div>
      <div class="kv"><span>Yönetim</span><span class="${managed ? 'pos' : 'neg'}">${managed ? '✓ Müdür / direktör atandı' : '✗ Müdür ata (şube kartında oto-fiyat veya oto-kadro, ya da sektör direktörü)'}</span></div>
      <div class="kv"><span>Dünkü kâr</span><span class="${p > 0 ? 'pos' : 'neg'}">${money(p)}</span></div>
      <div class="kv"><span>Nakit akışı borç taksitini karşılıyor</span><span class="${C.cover ? 'pos' : 'neg'}">${C.cover ? '✓' : '✗'} ${money(p)} / ${money(C.due)}</span></div>
      <div class="kv"><span>Müşteri itibarı (verim)</span><span class="${C.pop ? 'pos' : 'neg'}">${C.pop ? '✓' : '✗'} ${Math.round(C.popAvg * 100)} / ${Math.round(TURN_POP * 100)}</span></div>
      <div class="kv"><span>Kârlı gün serisi</span><span>${t.ok}/${TURN_OK_DAYS}</span></div>
      <div class="bar"><i style="width:${t.ok / TURN_OK_DAYS * 100}%;background:var(--green)"></i></div>
      <button class="btn small" style="margin-top:6px" data-open="${t.sec}">Şubelere git</button></div>`;
  }).join('');
  return `<div class="card"><h3>🩹 Batık Şirket Fırsatları</h3>
    <p class="sub" style="margin:4px 0 0">Borç batağındaki ama potansiyeli yüksek şirketler ucuza devredilir. Kurtarma için ${TURN_OK_DAYS} gün üst üste dört şartın hepsi sağlanmalı: müdürlü yönetim, kâr, borç taksitini karşılayan nakit akışı ve toparlanmış müşteri itibarı. Devraldığın şubelere müdür ata, fiyat ve kadroyu düzelt; ${TURN_DAYS} gün içinde başarırsan piyasa şirketi yeniden değerler ve net değerin sıçrar.</p>
    ${deals || act ? '' : '<div class="sub" style="margin-top:6px">Şu an batık şirket yok. Fırsatlar 1-2 ayda bir çıkar.</div>'}</div>${act}${deals}`;
}
