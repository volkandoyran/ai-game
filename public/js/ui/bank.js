'use strict';
// ui/bank.js — Banka: kredi, vergi, rakip satın alma.

// ---- Banka: kredi, vergi, rakip satın alma ----
// v24 (Aşama B): kredi teklifinin tek satırlık özeti: toplam geri ödeme, faiz, taksit ve taksitin kâra oranı
function quoteLine(Q) {
  const R = RISK_TXT[Q.risk];
  return `<div class="sub qLine" data-quote="${Q.amount}">${money(Q.amount)} → ${Q.days} günde toplam <b>${money(Q.total)}</b> (faiz ${money(Q.interest)}) · günlük ${money(Q.daily)} · ${isFinite(Q.share) ? 'taksit günlük kârının %' + Math.round(Q.share * 100) + '\'i' : 'şu an kâr yok, taksit kasadan çıkar'} · ${R[0]} ${R[1]}${Q.prem > 1.005 ? ' · <span class="warn" data-prem>borç oranı %' + Math.round(Q.lev * 100) + ', faiz ×' + Q.prem.toFixed(2).replace('.', ',') + '</span>' : ''}</div>`;
}
function renderCashCard() {
  const F = cashStatus(st), cal = payCalendar(st, 30);
  // rehber: kredi mantıklı mı? Son açılan şubenin sektöründe yeni bir şubenin geri dönüşünü kredi vadesiyle karşılaştırır
  let advice;
  if (st.cash < 0) advice = '⚠️ Kasa eksi (' + st.debtDays + '/' + DEBT_DAYS_PER_HEART + ' gün). ' + DEBT_DAYS_PER_HEART + ' gün üst üste eksi kalırsan ❤ gider. Önce kasayı artıya çevir: aşağıdaki borçsuz seçeneklere bak ya da kısa vadeli kredi çek.';
  else if (!F.days) advice = '📒 Henüz geçmiş yok. Birkaç gün sonra nakit akışın burada görünecek.';
  else if (F.profitDay <= 0) advice = '📉 Son ' + F.days + ' günde şirket ortalama günde ' + money(F.profitDay) + ' zarar etti. Borçla büyümeden önce zarar eden şubeyi düzelt; kredi yalnızca zararı büyütür.';
  else {
    const last = st.branches[st.branches.length - 1];
    if (last) {
      const sec = last.sec, mine = st.branches.filter(b => b.sec === sec); let per = mine.reduce((x, b) => x + Math.max(0, b.avgProfit || 0), 0) / mine.length; const oc = openCost(st, sec);
      const g = satGain(st, sec, st.regions.expand) / Math.max(0.2, satMulN(st.regions.expand, Math.max(1, secRegCount(st, sec)))); per *= Math.min(1, g); // yerel doygunluk: yeni şubenin getireceği ek kâr
      const pb = per > 0 ? Math.ceil(oc / per) : Infinity, term = LOAN_TERMS[STARTER_TERM].days;
      advice = '🧭 Yeni bir ' + SEC[sec].name + ' şubesi (' + money(oc) + ') bölgedeki doygunluk hesaba katılınca getireceği ek kârla (' + money(per) + '/gün) ' + (isFinite(pb) ? '~' + pb + ' günde kendini öder. ' : 'kendini ödemiyor. ') +
        (pb <= term * 0.6 ? 'Bu, ' + term + ' günlük kredi vadesinden kısa: kredi büyümeyi hızlandırabilir, taksitin kâra oranına dikkat et.' : 'Bu, kredi vadesine yakın ya da uzun: borçlanmak yerine nakit biriktirmek daha güvenli.');
    } else advice = '🧭 Henüz şuben yok.';
  }
  const rows = cal.slice(0, 8).map(it => `<tr><td>${it.until ? 'Gün ' + it.day + '–' + it.until : 'Gün ' + it.day}</td><td>${esc(it.text)}${it.daily ? '<div class="sub">günde ' + money(it.daily) + '</div>' : ''}</td><td>${it.amt ? money(it.amt) : ''}</td></tr>`).join('');
  const due30 = cal.reduce((x, it) => x + (it.kind === 'taxDebt' ? 0 : it.amt), 0);
  // v26 (tasarım rehberi): dört temel nakit göstergesi kart başında; ayrıntılar altta
  const fk = (l, v, c, sub, attr) => `<div class="kpi"><span class="kl">${l}</span><b class="kv2 ${c || ''}"${attr || ''}>${v}</b>${sub ? `<span class="ks">${sub}</span>` : ''}</div>`;
  return `<div class="card" id="cashCard"><h3>💼 Nakit durumu</h3>
    <div class="kpis finKpis">
      ${fk('Şirket kasası', money(st.cash), st.cash < 0 ? 'neg' : '', 'nakit')}
      ${fk('Ortalama günlük kâr' + (F.days ? ' (' + F.days + ' gün)' : ''), money(F.profitDay), F.profitDay >= 0 ? 'pos' : 'neg', 'vergi ve faiz dahil')}
      ${fk('Dayanma süresi', isFinite(F.runway) ? Math.floor(F.runway) + ' gün' : 'Kasa artıyor', F.runway < 30 ? 'neg' : 'pos', 'kasa bu hızla erirse', ' data-runway')}
      ${fk('Kredi borcu (anapara)', money(F.loanDebt), F.loanDebt > 0 ? 'neg' : '', st.loans.length ? st.loans.length + ' kredi' : 'kredi yok')}
    </div>
    <div class="grid2" style="margin-top:8px">
      <div class="kv"><span>Kasa değişimi / gün</span><span class="${F.flowDay >= 0 ? 'pos' : 'neg'}">${money(F.flowDay)}</span></div>
      <div class="kv"><span>Günlük taksit</span><span>${money(F.inst)}</span></div>
      ${st.loans.length ? `<div class="kv"><span title="Son 30 günün faiz öncesi kârı / günlük taksit. ${COV_MIN} altında ${COV_WARN} gün kalırsa banka yeni kredi vermez, ${COV_HEART} günde ❤ gider.">Borç karşılama</span><span class="${coverage(st) < COV_MIN ? 'neg' : coverage(st) < COV_OK ? 'warn' : 'pos'}" data-cov>${isFinite(coverage(st)) ? coverage(st).toFixed(1).replace('.', ',') + 'x' : '∞'}${st.cov ? ' · ' + st.cov + '/' + COV_HEART + ' gün' : ''}</span></div>` : ''}
      <div class="kv"><span>Faiz gideri (${F.days || 0} gün)</span><span>${money(F.interest)}</span></div>
      ${F.taxDebt > 0.5 ? `<div class="kv"><span>Vergi borcu</span><span class="neg">${money(F.taxDebt)}</span></div>` : `<div class="kv"><span>30 günlük ödemeler</span><span>${money(due30)}</span></div>`}
    </div>
    <p class="sub" style="margin:8px 0 0" data-advice>${advice}</p>
    <h4 style="margin:10px 0 4px">📅 Önümüzdeki 30 gün</h4>
    ${rows ? `<table class="payCal"><tr><th>Ne zaman</th><th>Kalem</th><th>Tutar</th></tr>${rows}</table>` : '<div class="sub">Önümüzdeki 30 günde bilinen ödeme yok.</div>'}
  </div>`;
}
function renderAltFinance() {
  const alt = altFinance(st); if (!alt.length) return '';
  const btn = (x) => x.k === 'inject' ? `<button class="btn small" data-a="inject" data-f="0.5">%50 aktar</button><button class="btn small" data-a="inject" data-f="1">Tümünü aktar</button>`
    : x.k === 'sell' ? `<button class="btn small red" data-a="sell" data-id="${x.id}">Şubeyi sat</button>`
    : x.k === 'stocks' ? `<button class="btn small" data-a="fintab" data-t="stocks">Borsaya git</button>` : '';
  return `<div class="card" id="altFin"><h3>🧩 Borçsuz seçenekler</h3><p class="sub" style="margin:4px 0">Kredi çekmeden önce bunlara bak: faiz ödemezsin, güven (❤) riski almazsın.</p>
    ${alt.map(x => `<div class="row between alertRow" data-alt="${x.k}"><span class="sub" style="flex:1">${esc(x.text)}</span><span class="row">${btn(x)}</span></div>`).join('')}</div>`;
}
function renderBank() {
  const ri = curRank(st);
  let bank;
  const blk = creditBlockers(st), blkHTML = blk.length ? `<div class="lock" data-blockers>${blk.map(esc).join('<br>')}</div>` : '';
  if (!bankOpen(st)) {
    const sl = starterLoan(st), sd = LOAN_TERMS[STARTER_TERM].days, nw = netWorth(st), goal = RANKS[BANK_RANK][0];
    const Q = loanQuote(st, sl >= LOAN_MIN ? sl : STARTER_LOAN, STARTER_TERM, false);
    bank = `<div class="lock">🔒 Büyük krediler ${RANK_INFO[BANK_RANK].icon} ${RANKS[BANK_RANK][1]} rütbesinde açılır (${money(goal)} net değer, şu an ${money(nw)}, %${Math.min(99, Math.floor(nw / goal * 100))}).</div>
      <div class="kv" style="margin-top:8px"><span>🤝 Esnaf kredisi</span><span>${money(STARTER_LOAN)} · ${sd} gün · %${(Q.rate * 100).toFixed(1)} faiz</span></div>
      <div class="sub">Banka açılana kadar kullanabileceğin küçük başlangıç kredisi: sabit faiz, aynı anda tek kredi. Stok, yeni şube ya da zor bir ay için.</div>
      ${quoteLine(Q)}${blkHTML}
      <div class="row wrap"><button class="btn small ${sl >= LOAN_MIN ? 'gold' : ''}" data-a="starterLoan" data-amt="${sl}" ${sl < LOAN_MIN || blk.length ? 'disabled' : ''}>${money(sl >= LOAN_MIN ? sl : STARTER_LOAN)} çek</button></div>`;
    const rows0 = st.loans.map(l => `<tr><td>${money(l.amount)}</td><td>${money(l.left)}<div class="sub">anapara ${money(loanPrin(l))}</div></td><td>${money(l.daily)}</td><td>${Math.ceil(l.left / l.daily)} gün${l.missed ? ' <span class="warn">⚠️' + l.missed + '</span>' : ''}</td><td><button class="btn small" data-a="repay" data-id="${l.id}" ${st.cash < loanPayoff(l) ? 'disabled' : ''}>Kapat<br><span class="sub">${money(loanPayoff(l))}</span></button></td></tr>`).join('');
    if (rows0) bank += `<table><tr><th>Çekilen</th><th>Kalan</th><th>Taksit</th><th>Süre</th><th></th></tr>${rows0}</table>`;
  }
  else {
    const lim = loanLimit(st);
    const terms = LOAN_TERMS.map((t, i) => `<button class="${i === loanTerm ? 'on' : ''}" data-a="term" data-t="${i}">${t.days} gün<br><span class="sub">%${(loanRate(st, i) * 100).toFixed(1)} faiz</span></button>`).join('');
    const opts = [0.25, 0.5, 1].map(f => Math.floor(lim * f / 1000) * 1000);
    const amts = opts.map(a => `<button class="btn small ${a >= LOAN_MIN ? 'act' : ''}" data-a="loan" data-amt="${a}" ${a < LOAN_MIN || blk.length ? 'disabled' : ''}>${money(a)} çek</button>`).join('');
    const quotes = opts.filter(a => a >= LOAN_MIN).map(a => quoteLine(loanQuote(st, a, loanTerm, loanVar))).join('');
    const rows = st.loans.map(l => `<tr><td>${money(l.amount)}${l.v ? '<div class="sub">📉 değişken</div>' : ''}</td><td>${money(l.left)}<div class="sub">anapara ${money(loanPrin(l))}</div></td><td>${money(l.daily)}</td><td>${Math.ceil(l.left / l.daily)} gün${l.missed ? ' <span class="warn">⚠️' + l.missed + '</span>' : ''}</td><td><button class="btn small" data-a="repay" data-id="${l.id}" ${st.cash < loanPayoff(l) ? 'disabled' : ''} title="Kalan anapara + %${Math.round(LOAN_EARLY_FEE * 100)} komisyon">Kapat<br><span class="sub">${money(loanPayoff(l))}</span></button></td></tr>`).join('');
    bank = `<div class="kv"><span>Kullanılabilir limit</span><span>${money(lim)}</span></div>
      <div class="sub">Limit şirket varlıklarının %60'ıdır; kredi borcu ve eksi kasa düşülür. Kişisel servetin ve koleksiyonun sayılmaz.</div>
      <div class="kv"><span>Politika faizi</span><span>${pctTxt(econOf(st).rate, 2)} <span class="sub">· PPK ${Math.max(0, econOf(st).nextMpk - st.day)} gün sonra</span></span></div>
      ${blkHTML}
      <div class="seg">${terms}</div>
      <div class="seg" style="margin-top:6px"><button class="${!loanVar ? 'on' : ''}" data-a="loanVar" data-k="0">🔒 Sabit faiz<br><span class="sub">taksit değişmez</span></button><button class="${loanVar ? 'on' : ''}" data-a="loanVar" data-k="1">📉 Değişken faiz<br><span class="sub">bugün %${Math.round((1 - LOAN_VAR_DISC) * 100)} ucuz, PPK ile değişir</span></button></div>
      <div class="row wrap">${amts}</div>${quotes}
      <p class="sub" style="margin:6px 0">Taksitler her gün kasadan otomatik düşer. Nakit yetmezse gecikme faizi eklenir; ${LOAN_MISS_DAYS} gün üst üste ödenmezse ❤ kaybedersin. Faiz itibarına göre değişir. En fazla ${LOAN_MAX_N} kredi. Risk etiketi: taksit günlük kârının %25'inden azsa düşük, %60'ından fazlaysa yüksek.</p>
      ${rows ? `<table><tr><th>Çekilen</th><th>Kalan</th><th>Taksit</th><th>Süre</th><th></th></tr>${rows}</table>` : '<div class="sub">Aktif kredin yok.</div>'}`;
  }
  const nextTax = (Math.floor(st.day / TAX_PERIOD) + 1) * TAX_PERIOD;
  let ma;
  if (ri < MA_RANK) ma = `<div class="lock">🔒 Rakip satın alma ${RANK_INFO[MA_RANK].icon} ${RANKS[MA_RANK][1]} rütbesinde açılır (${money(RANKS[MA_RANK][0])} net değer).</div>`;
  else if (!st.rivals.length) ma = '<div class="sub">Şu an satılık işletme yok. Yeni fırsatlar birkaç haftada bir çıkar.</div>';
  else ma = st.rivals.map(r => {
    const s = SEC[r.sec], have = secRegCount(st, r.sec);
    const deal = Math.round((1 - r.price / r.fair) * 100);
    const fits = have + r.n <= MAX_BRANCHES;
    const stars = Math.round(r.pop / 1.5 * 5);
    return `<div class="card" style="background:var(--panel2);margin:8px 0 0"><div class="row">
      <div class="sec-icon" style="background:${s.color}33">${s.icon}</div>
      <div style="flex:1"><b>${esc(r.name)}</b><div class="sub">${r.n} şube · seviye ${r.lvl} · ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} · ${r.until - st.day} gün kaldı</div>
        <div class="sub">${r.est ? 'Tahmini kâr ' + money(r.est) + '/gün · ' : ''}Değer ${money(r.fair)} · <span class="${deal >= 0 ? 'pos' : 'neg'}">${deal >= 0 ? '%' + deal + ' ucuz' : '%' + (-deal) + ' pahalı'}</span>${have ? ' · senin ' + s.name + ' talebini %4 düşürüyor' : ''}</div></div></div>
      <div class="buyRow"><button class="btn ${fits && st.cash >= r.price ? 'gold' : ''}" data-a="buyRival" data-id="${r.id}" ${fits && st.cash >= r.price ? '' : 'disabled'}>Satın Al · ${money(r.price)}${fits ? '' : ' (yer yok)'}</button>
      ${negoBtn('rival', r.id, !fits || st.cash < r.price * (1 - NEGO_FLOOR_MAX))}</div></div>`;
  }).join('');
  return `${renderCashCard()}<div class="card"><h3>🏦 Banka & Kredi</h3><div style="margin-top:8px">${bank}</div></div>${renderAltFinance()}
  <div class="card"><h3>🧾 Vergi</h3>
    <div class="kv" style="margin-top:6px"><span>Kurumlar vergisi</span><span>Kademeli dilim, ${TAX_PERIOD} günde bir</span></div>
    <div class="kv"><span>Dilimler (dönem kârı)</span><span style="text-align:right">${TAX_BRACKETS.map(([hi, r], i) => (i ? money(TAX_BRACKETS[i - 1][0]) : '₺0') + (isFinite(hi) ? '–' + money(hi) : '+') + ' %' + r * 100).join(' · ')}</span></div>
    ${csl(st, 'cfo') ? `<div class="kv"><span>💼 CFO vergi optimizasyonu</span><span class="pos">−%${4 * csl(st, 'cfo')}</span></div>` : ''}
    <div class="kv"><span>Sonraki ödeme</span><span>Gün ${nextTax}</span></div>
    <div class="kv"><span>Bu dönemin kârı</span><span class="${st.taxAcc >= 0 ? 'pos' : 'neg'}">${money(st.taxAcc)}</span></div>
    <div class="kv"><span>Tahmini vergi</span><span>${money(periodTax(st, Math.max(0, st.taxAcc)))}</span></div>
    <div class="kv"><span>Bugüne kadar ödenen</span><span>${money(st.taxPaid)}</span></div>
    <p class="sub" style="margin:6px 0 0">Zarar eden dönemlerde vergi çıkmaz; zarar sonraki döneme devreder.</p></div>
  <div class="card"><h3>🤝 Satın Alma (M&A)</h3>
    <p class="sub" style="margin:4px 0 0">Satılık rakipler sektörlerindeki talebi düşürür. Satın aldığın işletmenin şubeleri, seviyesi ve itibarıyla birlikte sana geçer. 🤝 Pazarlık Yap ile 3 turda %10-25 indirim koparabilirsin.</p>${ma}</div>${renderTurnarounds()}`;
}

function renderReport() {
  let rows = '', tr = 0, tp = 0;
  for (const s of SECTORS) {
    if (!st.sectors[s.id].entered) continue;
    const { mine, rev, profit } = sectorSummary(s.id);
    tr += rev; tp += profit;
    rows += `<tr><td>${s.icon} ${s.name}</td><td>${mine.length}</td><td>${money(rev)}</td><td class="${profit >= 0 ? 'pos' : 'neg'}">${money(profit)}</td></tr>`;
  }
  const mods = st.mods.map(m => `<div>📰 ${esc(m.name)} <span class="sub">(${m.days} gün kaldı)</span></div>`).join('') || '<div class="sub">Şu an etkin bir piyasa olayı yok.</div>';
  const nw = netWorth(st), p1 = st.hist.length ? st.hist[st.hist.length - 1].profit : 0, p30 = profit30(st);
  // v16: tek günlük kâr vergi ve taksit günlerinde yanıltıcı; ana göstergede son 7 günün ortalaması
  const h7 = st.hist.slice(-7), p7 = h7.length ? h7.reduce((t, x) => t + x.profit, 0) / h7.length : 0;
  const sup = renderSupply();
  return `<div class="dash">${renderTerminal()}${renderCharts()}${renderEcon()}${sup ? sup.replace('<div class="card">', '<div class="card s6">') : ''}<div class="card ${sup ? 's6' : ''}"><h3>📊 Kâr özeti</h3>
    <div class="kv" style="margin-top:8px"><span>Dünkü kâr · 7 gün ort.</span><span><span class="${p1 >= 0 ? 'pos' : 'neg'}">${money(p1)}</span> · <span class="${p7 >= 0 ? 'pos' : 'neg'}">${money(p7)}</span></span></div>
    <div class="kv"><span>Son 30 gün kâr</span><span class="${p30 >= 0 ? 'pos' : 'neg'}">${money(p30)}</span></div>
    <div class="kv"><span class="sub">İçinde: tek seferlik kalemler (kart, ceza, reklam, işe alım, prim)</span><span class="${sum30(st, 'x') >= 0 ? 'pos' : 'neg'}">${money(sum30(st, 'x'))}</span></div>
    <div class="kv"><span class="sub">İçinde: kredi faizi</span><span class="neg">${money(-sum30(st, 'i'))}</span></div>
    <div class="kv"><span>Hedef</span><span>${money(WIN_NW)}</span></div><div class="bar"><i style="width:${Math.min(100, nw / WIN_NW * 100)}%;background:var(--gold)"></i></div></div>
  <div class="card s6"><h3>Sektörler</h3>
    <table><tr><th>Sektör</th><th>Şube</th><th>Ciro/gün</th><th>Kâr/gün</th></tr>${rows || '<tr><td colspan="4" class="sub">Henüz sektör yok.</td></tr>'}
    <tr><th>Toplam</th><th>${st.branches.length}</th><th>${money(tr)}</th><th class="${tp >= 0 ? 'pos' : 'neg'}">${money(tp)}</th></tr></table></div>
  <div class="card s6"><h3>Piyasa</h3><div class="log">${mods}</div>
    <div class="sub" style="margin-top:6px">Maaş endeksi ×${st.wageMul.toFixed(2)} · Fiyat endeksi ×${st.priceMul.toFixed(2)} · Verilen karar: ${st.stats.cards} · Satın alma: ${st.stats.deals}</div></div>
  <div class="card"><h3>Haberler</h3><div class="log">${st.log.map(l => `<div><span class="sub">Gün ${l.day}</span> · ${esc(l.text)}</div>`).join('')}</div></div></div>`;
}

