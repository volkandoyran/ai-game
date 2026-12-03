'use strict';
// ui/charts.js — v18 Holding Terminali ve SVG grafik yardımcıları.

// ============================ v18: HOLDİNG TERMİNALİ VE GRAFİKLER ============================
const CH_IN = '#0284c7', CH_OUT = '#ea580c'; // gelir/nakit ve gider/borç: koyu yüzeyde renk körlüğü denetiminden geçen çift
const avgOf = (a, k) => (a.length ? a.reduce((t, x) => t + (x[k] || 0), 0) / a.length : 0);
function kpiTile(label, val, cls, sub, tip, spk, go) {
  const inner = `<span class="kl">${label}</span><b class="kv2 ${cls || ''}">${val}</b>${sub ? `<span class="ks">${sub}</span>` : ''}${spk || ''}`;
  const t = tip ? ` data-tip="${esc(tip)}"` : '';
  // v26: ana göstergeler dokunulabilir; ilgili ayrıntı ekranını açar (kilitli sekmeye bağlanmaz)
  if (go && !tabLock(go[0])) return `<button class="kpi kpiGo" data-tabgo="${go[0]}"${go[1] ? ` data-${go[0] === 'finance' ? 'ft' : 'ht'}="${go[1]}"` : ''}${t} aria-label="${esc(label)}: ayrıntılar">${inner}<span class="kGo" aria-hidden="true">›</span></button>`;
  return `<div class="kpi"${t}>${inner}</div>`;
}
// v24: KPI kartlarında mini eğilim çizgisi (son 30 gün); eksen yok, son nokta işaretli
function spark(vals, color) {
  const v = vals.filter(x => x != null && isFinite(x));
  if (v.length < 3) return '';
  const W = 120, H = 30, mx = Math.max(...v), mn = Math.min(...v), r = mx - mn || 1;
  const pts = v.map((x, i) => [i / (v.length - 1) * W, H - 3 - (x - mn) / r * (H - 6)]);
  const d = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
  const last = pts[pts.length - 1];
  return `<svg class="spk" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${W} ${H}L0 ${H}Z" fill="${color}" fill-opacity=".12"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.5" fill="${color}"/></svg>`;
}
function growthPct(st) { // son 30 günde net değer değişimi
  const h = st.hist; if (h.length < 2) return null;
  const a = h[Math.max(0, h.length - 31)].nw, b = h[h.length - 1].nw;
  return a > 0 ? b / a - 1 : null;
}
function renderTerminal() {
  const ws = wealthSheet(st), h7 = st.hist.slice(-7), h30 = st.hist.slice(-30);
  const p7 = avgOf(h7, 'profit'), r7 = avgOf(h7, 'r'), g = growthPct(st);
  const debt = loanDebt(st) + (st.taxDebt || 0) + Math.max(0, -st.cash) + personalDebt(st);
  const rep = Math.round(st.rep == null ? 50 : st.rep);
  const sg = (v) => (v >= 0 ? '+' : '−') + money(Math.abs(v));
  const col = (v) => v >= 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)';
  const nSec = ownedSecs(st).length;
  // v26 (tasarım rehberi): üstte dört ana gösterge (şirket değeri, günlük net kâr, şube, toplam borç), altta ikincil göstergeler
  return `<section class="term" aria-label="Holding terminali">
    <div class="termHead"><span>📈 HOLDİNG TERMİNALİ</span><span>Gün ${st.day} · ${RANK_INFO[curRank(st)].icon} ${RANKS[curRank(st)][1]} · Net değer ${money(ws.total)}</span></div>
    <div class="kpiHero">
      ${kpiTile('Toplam şirket değeri', money(ws.holdingNet), 'gold', g == null ? '30 günlük değişim için veri yok' : `<span class="${g >= 0 ? 'pos' : 'neg'}">${g >= 0 ? '▲' : '▼'} ${pct(Math.abs(g)).slice(1)}</span> son 30 gün`, 'Kasa + şubeler + yatırımlar − şirket borcu', spark(h30.map(x => x.nw), 'var(--accent-gold)'), ['holding', 'personal'])}
      ${kpiTile('Günlük net kâr', sg(p7), p7 >= 0 ? 'pos' : 'neg', '7 günlük ortalama', 'Vergi, faiz ve tek seferlik kalemler dahil', spark(h30.map(x => x.profit), col(p7)), ['finance', 'bank'])}
      ${kpiTile('Şube', String(st.branches.length), '', nSec ? nSec + ' sektörde' : 'henüz şube yok', 'Bütün sektörlerdeki şube sayısı', '', ['sectors'])}
      ${kpiTile('Toplam borç', money(debt), debt > 0 ? 'neg' : 'pos', debt > 0 ? 'kredi + vergi + eksi bakiye + konut' : 'borç yok', 'Şirket kredileri, vergi borcu, eksi kasa ve konut kredisi', spark(h30.map(x => x.d), 'var(--accent-crimson)'), ['finance', 'bank'])}
    </div>
    <div class="kpis">
      ${kpiTile('Şirket kasası', money(st.cash), st.cash < 0 ? 'neg' : '', st.cash < 0 ? 'eksi bakiye, günlük %1 faiz' : 'nakit', 'Şirketin elindeki nakit')}
      ${kpiTile('Günlük ciro', money(r7), '', '7 günlük ortalama', 'Şubelerin satış hasılatı')}
      ${kpiTile('Kişisel servet', money(ws.personal), '', 'Başkanın cüzdanı')}
      ${kpiTile('İtibar', '⭐ ' + rep, rep >= 60 ? 'pos' : rep >= 35 ? '' : 'neg', rep >= 60 ? 'güçlü' : rep >= 35 ? 'orta' : 'zayıf')}
      ${kpiTile('Büyüme oranı', g == null ? '—' : (g >= 0 ? '+' : '−') + pct(Math.abs(g)).slice(1), g == null ? '' : g >= 0 ? 'pos' : 'neg', '30 günlük net değer')}
      ${st.ipo ? kpiTile('Hisse değeri', money(st.ipo.price), '', IPO_TICKER + ' · piyasa değeri ' + money(st.ipo.price * st.ipo.total), 'Borsada işlem gören hissenin fiyatı') : kpiTile('Hisse değeri', money(marketValue(st)), '', 'Piyasa değerlemesi · halka arz yok', 'Defter değerine her kârlı şubenin ' + VAL_DAYS + ' günlük kârı (itibarla) eklenir, zarar eden şube değer kaybeder. Satın almalarda bu yöntem kullanılır.')}
    </div>
  </section>`;
}
// v26: öncelikli konular. Şube uyarıları ve yaklaşan finans işleri tek listede, önem sırasıyla; her satır ilgili yere götürür.
const PRIO_SHOW = 4;
function priorityItems(st) {
  const out = [], fin = !tabLock('finance');
  const go = fin ? { tabgo: 'finance', ft: 'bank' } : null;
  if (st.cash < 0) out.push({ sev: 6, icon: '⚠️', text: 'Kasa eksi: ' + money(st.cash), fix: (DEBT_DAYS_PER_HEART - st.debtDays) + ' gün içinde artıya geçmezsen ❤ gider. Kredi ya da varlık satışı düşün.', go });
  const miss = st.loans.filter(l => l.missed > 0).length;
  if (miss) out.push({ sev: 6, icon: '🏦', text: miss + ' kredi taksiti ödenemiyor', fix: LOAN_MISS_DAYS + ' gün üst üste ödenmezse ❤ gider.', go });
  if ((st.taxDebt || 0) > 0.5) out.push({ sev: 4, icon: '🧾', text: 'Vergi borcu ' + money(st.taxDebt), fix: 'Kasa artıdayken kendiliğinden ödenir; gecikme faiz işletir.', go });
  const cs = cashStatus(st);
  if (st.cash > 0 && cs.runway < 14) out.push({ sev: 4, icon: '💧', text: 'Kasa yaklaşık ' + Math.max(1, Math.round(cs.runway)) + ' gün içinde tükenebilir', fix: 'Son 30 günde kasa günde ' + money(-cs.flowDay) + ' eriyor.', go });
  for (const a of alertsOf(st)) out.push({ sev: a.sev, icon: a.icon, text: a.text, fix: a.fix, open: a.sec, br: a.ids[0], mute: a.key });
  const tax = payCalendar(st, 7).find(x => x.kind === 'tax');
  if (tax) { const n = tax.day - st.day; out.push({ sev: 1.5, icon: '🧾', text: 'Vergi ödemesi ' + (n <= 0 ? 'bugün' : n + ' gün sonra') + ' (~' + money(tax.amt) + ')', fix: tax.amt > Math.max(0, st.cash) ? 'Kasa bu ödemeye yetmiyor, nakit ayır.' : 'Kasa ödemeye yetiyor.', go, warn: tax.amt > Math.max(0, st.cash) }); }
  return out.sort((a, b) => b.sev - a.sev);
}
let prioOpen = false;
function renderPriority() {
  const L = priorityItems(st), shown = prioOpen ? L : L.slice(0, PRIO_SHOW);
  const cls = (x) => x.sev >= 4 || x.warn ? 'crit' : x.sev >= 2 ? 'warn' : 'info';
  const row = (x) => {
    const attr = x.open ? `data-tabgo="sectors" data-open="${x.open}" data-br="${x.br}"` : x.go ? `data-tabgo="${x.go.tabgo}" data-ft="${x.go.ft}"` : '';
    return `<li class="prioRow ${cls(x)}">${attr ? `<button class="prioGo" ${attr}>` : '<div class="prioGo">'}<span class="pi" aria-hidden="true">${x.icon}</span><span class="pt"><b>${esc(x.text)}</b><span class="sub">${esc(x.fix)}</span></span>${attr ? '<span class="kGo" aria-hidden="true">›</span></button>' : '</div>'}${x.mute ? `<button class="btn small prioMute" data-a="muteAlert" data-k="${esc(x.mute)}" title="${ALERT_MUTE_DAYS} gün gösterme; sorun başka şubeye yayılırsa yeniden çıkar" aria-label="Sustur">🔕</button>` : ''}</li>`;
  };
  const body = L.length ? `<ul class="prioList">${shown.map(row).join('')}</ul>${L.length > PRIO_SHOW ? `<button class="btn small alertMore" data-a="prioOpen">${prioOpen ? 'Daha az göster' : '+' + (L.length - PRIO_SHOW) + ' konu daha'}</button>` : ''}`
    : '<p class="prioOk">✅ Çözülmesi gereken acil bir konu yok.</p>';
  return `<div class="card s4 prio" id="prioCard"><h3>🎯 Öncelikli konular ${L.length ? `<span class="cnt">${L.length}</span>` : ''}</h3>${body}<h3 class="prioNewsH">📰 Son gelişmeler</h3>${recentNews()}</div>`;
}
function recentNews() {
  const kinds = { bad: 'neg', good: 'pos', lux: 'gold', deal: 'gold', rank: 'gold', unlock: 'gold' };
  const recent = st.log.slice(0, 7).map(l => `<li class="${kinds[l.kind] || ''}"><span class="d">G${l.day}</span><span>${esc(l.text)}</span></li>`).join('') || '<li><span class="sub">Henüz gelişme yok.</span></li>';
  return `<div class="termNews" style="margin-top:0;border-top:0;padding-top:0"><ul>${recent}</ul></div>`;
}
// --- SVG grafik yardımcıları: tek eksen, ince işaretler, ızgara geri planda, her işarette dokun/üzerine gel ipucu ---
let CW = 340, CHh = 170; const PADL = 50, PADB = 22, PADT = 10, PADR = 8;
// v24: masaüstünde geniş kartlardaki grafikler daha geniş bir çizim alanıyla çizilir (yazılar büyümesin diye)
const isDesk = () => typeof innerWidth === 'number' && innerWidth >= 1100;
function wideChart(w, h, fn) { const a = CW, b = CHh; CW = w; CHh = h; try { return fn(); } finally { CW = a; CHh = b; } }
function yScale(min, max) { if (min === max) { max += 1; min -= 1; } return (v) => PADT + (max - v) / (max - min) * (CHh - PADT - PADB); }
function yAxis(min, max, y, fmt = money) {
  const ticks = [max, (max + min) / 2, min];
  if (min < 0 && max > 0) ticks.push(0);
  return ticks.map(t => `<line class="grid" x1="${PADL}" x2="${CW - PADR}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"${t === 0 ? ' style="stroke-opacity:.5"' : ''}/><text class="ax" x="${PADL - 4}" y="${(y(t) + 3).toFixed(1)}" text-anchor="end">${esc(fmt(t))}</text>`).join('');
}
const legend = (items) => `<div class="lg">${items.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;
const svgWrap = (inner, label) => `<svg class="ch" viewBox="0 0 ${CW} ${CHh}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
const noData = (t) => `<div class="sub" style="padding:24px 0;text-align:center">${t}</div>`;
function chartIncExp() {
  const h = st.hist.slice(-7).filter(x => x.inc != null);
  if (!h.length) return noData('Gelir-gider verisi birkaç gün içinde oluşur.');
  const max = Math.max(1, ...h.map(x => Math.max(x.inc, x.e))), min = Math.min(0, ...h.map(x => Math.min(x.inc, x.e))), y = yScale(min, max);
  const slot = (CW - PADL - PADR) / h.length, bw = Math.min(16, slot / 2 - 3);
  let g = yAxis(min, max, y);
  h.forEach((x, i) => {
    const cx = PADL + slot * i + slot / 2;
    for (const [v, c, n, dx] of [[x.inc, CH_IN, 'Gelir', -bw - 1], [x.e, CH_OUT, 'Gider', 1]]) {
      const top = Math.min(y(v), y(0)), ht = Math.max(1, Math.abs(y(v) - y(0)));
      g += `<rect x="${(cx + dx).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${ht.toFixed(1)}" rx="2" fill="${c}" data-tip="Gün ${x.day} · ${n}: ${esc(money(v))} · net ${esc(money(x.profit))}"/>`;
    }
    g += `<text class="ax" x="${cx.toFixed(1)}" y="${CHh - 6}" text-anchor="middle">G${x.day}</text>`;
  });
  return legend([['Gelir', CH_IN], ['Gider', CH_OUT]]) + svgWrap(g, 'Son 7 gün gelir ve gider');
}
function lineChart(series, xs, label, fmt = money) { // series: [{name,color,vals}] aynı birim (₺), tek eksen
  const all = series.flatMap(s => s.vals.filter(v => v != null));
  if (all.length < 2) return noData('Grafik için en az iki veri noktası gerekir.');
  const max = Math.max(...all, 0), min = Math.min(...all, 0), y = yScale(min, max);
  const n = xs.length, x = (i) => PADL + (n < 2 ? 0 : i / (n - 1)) * (CW - PADL - PADR);
  let g = yAxis(min, max, y, fmt);
  for (const s of series) {
    let d = '', pen = false;
    s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const li = s.vals.length - 1; if (s.vals[li] != null) g += `<circle cx="${x(li).toFixed(1)}" cy="${y(s.vals[li]).toFixed(1)}" r="4" fill="${s.color}" stroke="var(--bg-surface)" stroke-width="2"/>`;
  }
  // dokunma şeritleri: her x için tüm serilerin değeri
  const sw = (CW - PADL - PADR) / Math.max(1, n - 1);
  xs.forEach((d, i) => { g += `<rect class="hit" x="${(x(i) - sw / 2).toFixed(1)}" y="${PADT}" width="${sw.toFixed(1)}" height="${CHh - PADT - PADB}" data-tip="Gün ${d} · ${esc(series.map(s => s.name + ': ' + (s.vals[i] == null ? '—' : fmt(s.vals[i]))).join(' · '))}"/>`; });
  g += `<text class="ax" x="${PADL}" y="${CHh - 6}">G${xs[0]}</text><text class="ax" x="${CW - PADR}" y="${CHh - 6}" text-anchor="end">G${xs[n - 1]}</text>`;
  return (series.length > 1 ? legend(series.map(s => [s.name, s.color])) : '') + svgWrap(g, label);
}
function chartValue() {
  const h = (st.hist2 || []).filter(x => x.cv != null).concat([{ day: st.day, cv: companyValue(st) }]);
  if (h.length > 1 && h[h.length - 2].day === st.day) h.splice(h.length - 2, 1);
  return lineChart([{ name: 'Şirket değeri', color: 'var(--gold)', vals: h.map(x => x.cv) }], h.map(x => x.day), 'Şirket değeri geçmişi');
}
function chartCashDebt() {
  const h = st.hist.filter(x => x.c != null).slice(-120);
  return lineChart([{ name: 'Şirket kasası', color: CH_IN, vals: h.map(x => x.c) }, { name: 'Şirket borcu', color: CH_OUT, vals: h.map(x => x.d) }], h.map(x => x.day), 'Kasa ve borç, son 120 gün');
}
function hBars(items, signed, label) { // yatay çubuk: doğrudan etiketli, değer metin renginde
  if (!items.length) return noData('Henüz veri yok.');
  const rowH = 26, H = items.length * rowH + 6, L = 118, R = 70, W = CW;
  const max = Math.max(1, ...items.map(i => Math.abs(i.v))), hasNeg = signed && items.some(i => i.v < 0);
  const zero = hasNeg ? L + (W - L - R) / 2 : L, span = hasNeg ? (W - L - R) / 2 : W - L - R;
  let g = hasNeg ? `<line class="grid" x1="${zero}" x2="${zero}" y1="0" y2="${H}" style="stroke-opacity:.5"/>` : '';
  items.forEach((it, i) => {
    const yy = 4 + i * rowH, w = Math.max(2, Math.abs(it.v) / max * span), x0 = it.v >= 0 ? zero : zero - w;
    g += `<text class="lb" x="${L - 6}" y="${yy + 15}" text-anchor="end">${esc(it.label)}</text>`;
    g += `<rect x="${x0.toFixed(1)}" y="${yy + 4}" width="${w.toFixed(1)}" height="14" rx="3" fill="${it.color}" data-tip="${esc(it.label + ': ' + money(it.v) + (it.tip ? ' · ' + it.tip : ''))}"/>`;
    g += `<text class="lb val" x="${W - 2}" y="${yy + 15}" text-anchor="end">${esc(money(it.v))}</text>`;
  });
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}</svg>`;
}
function chartSectorRev() {
  const by = {};
  for (const b of st.branches) by[b.sec] = (by[b.sec] || 0) + b.last.rev;
  const items = Object.keys(by).map(k => ({ label: SEC[k].icon + ' ' + SEC[k].name, v: by[k], color: SEC[k].color, tip: st.branches.filter(b => b.sec === k).length + ' şube' })).filter(i => i.v > 0).sort((a, b) => b.v - a.v);
  return hBars(items, false, 'Sektöre göre günlük ciro');
}
function chartBranches() {
  const list = st.branches.map(b => ({ b, v: b.avgProfit == null ? b.last.profit : b.avgProfit })).sort((a, b) => b.v - a.v);
  const pick = list.length > 8 ? list.slice(0, 5).concat(list.slice(-3)) : list;
  const items = pick.map(({ b, v }) => ({ label: SEC[b.sec].icon + ' #' + b.id + ' ' + regOf(b).name, v, color: v >= 0 ? 'var(--green)' : 'var(--red)', tip: 'Sv ' + b.lvl + ' · ' + (v >= 0 ? 'kârda' : 'zararda') }));
  return hBars(items, true, 'Şube karşılaştırma: ortalama günlük kâr') + (list.length > 8 ? `<div class="sub" style="font-size:11px">En iyi 5 ve en zayıf 3 şube (toplam ${list.length}).</div>` : '');
}

function renderSupply() {
  const S = st.supply, fl = (S && S.flows) || [];
  const nm = (k) => SEC[k].icon + ' ' + esc(SEC[k].name);
  const saved = fl.reduce((a, f) => a + f.saved, 0), extra = [];
  if (insaatCov(st) > 0) extra.push('🏗️ Kendi inşaat şirketin: şube açma, yükseltme ve mülk −' + pctTxt(1 - capexMul(st)) + (insaatCov(st) < 1 ? ' (4 şubede tam etki)' : ''));
  if (ownsSec(st, 'medya')) extra.push('📺 Kendi medyan: diğer sektörlerde reklam kampanyası −%' + MEDYA_ADS * 100);
  const rows = fl.map(f => `<tr><td>${nm(f.sup)}</td><td>${f.to.map(([c]) => SEC[c].icon).join(' ')}</td><td class="${f.cov >= 0.999 ? 'pos' : 'gold'}">%${Math.round(f.cov * 100)}${f.dry ? ` <span class="neg" title="Stoksuz üretici şube">⚠ ${f.dry}/${f.n} stoksuz</span>` : ''}</td><td>${money(f.internal)}</td><td class="pos">${money(f.saved)}</td></tr>`).join('');
  const hint = Object.keys(SUPPLY).filter(k => !ownsSec(st, k)).flatMap(k => Object.keys(SUPPLY[k]).filter(c => ownsSec(st, c)).map(c => [k, c]));
  const best = hint.sort((a, b) => SUPPLY[b[0]][b[1]] - SUPPLY[a[0]][a[1]])[0];
  if (!rows && !extra.length && !best) return '';
  return `<div class="card"><h3>🔗 Tedarik zinciri</h3>
    ${rows ? `<div class="sub">Kendi şirketlerinden aldığın girdilerde aracı kârı ödenmez: o pay %${SUPPLY_DISC * 100} ucuzlar. Kapsam tedarikçi şubelerin kapasitesiyle sınırlı.</div>
    <table><tr><th>Tedarikçi</th><th>Alıcı</th><th>Kapsam</th><th>İç satış</th><th>Tasarruf</th></tr>${rows}</table>
    <div class="sub" style="margin-top:4px">Günlük toplam tasarruf: <b class="pos">${money(saved)}</b> (alıcı sektörlerin maliyetinde görünür)</div>` : ''}
    ${extra.map(x => `<div class="sub" style="margin-top:4px">${x}</div>`).join('')}
    ${best ? `<div class="sub" style="margin-top:6px">💡 ${nm(best[0])} sektörüne girersen ${nm(best[1])} girdisinin %${Math.round(SUPPLY[best[0]][best[1]] * 100)}'ini kendin üretirsin.</div>` : ''}</div>`;
}
function renderEcon() {
  const E = econOf(st), og = econCycle(st), pp = purchasingPower(st);
  const ph = og <= -0.03 ? ['🌧️', 'Durgunluk', 'neg'] : og < -0.005 ? ['🌥️', 'Yavaşlama', 'gold'] : og > 0.02 ? ['☀️', 'Güçlü büyüme', 'pos'] : ['🌤️', 'Ilımlı büyüme', 'pos'];
  const secs = SECTORS.filter(x => st.sectors[x.id].entered);
  const chain = secs.map(x => { const c = costIdx(st, x.id) - 1, o = OIL_SHARE[x.id] * (econOil(st) - 1), f = FX_SHARE[x.id] * (realFx(st) - 1);
    return `<tr><td>${x.icon} ${x.name}</td><td class="${c > 0.001 ? 'neg' : c < -0.001 ? 'pos' : ''}">${c >= 0 ? '+' : '−'}${pctTxt(Math.abs(c))}</td><td class="sub">petrol ${o >= 0 ? '+' : '−'}${pctTxt(Math.abs(o))} · kur ${f >= 0 ? '+' : '−'}${pctTxt(Math.abs(f))}</td><td>${(priceIdx(st, x.id) - 1) >= 0 ? '+' : '−'}${pctTxt(Math.abs(priceIdx(st, x.id) - 1))}</td></tr>`; }).join('');
  const h = E.h.slice(-104);
  const ch = (isDesk() ? (f) => wideChart(1100, 220, f) : (f) => f())(() => lineChart([{ name: 'Yıllık enflasyon', color: CH_OUT, vals: h.map(x => x.inf) }, { name: 'Politika faizi', color: CH_IN, vals: h.map(x => x.rate) }], h.map(x => x.day), 'Enflasyon ve politika faizi', (v) => pctTxt(v, 0)));
  const inc = E.taxAdj > 1 ? '<span class="neg">geçici vergi artışı</span>' : E.taxAdj < 1 ? '<span class="pos">geçici vergi indirimi</span>' : 'normal';
  return `<div class="card"><h3>🌍 Ekonomi</h3>
    <div class="kpis" style="margin-top:8px">
      ${kpiTile('Politika faizi', pctTxt(E.rate, 2), '', 'PPK ' + Math.max(0, E.nextMpk - st.day) + ' gün sonra', 'Merkez Bankası her 30 günde bir enflasyona ve büyümeye göre karar verir')}
      ${kpiTile('Yıllık enflasyon', pctTxt(E.inf), E.inf > 0.2 ? 'neg' : E.inf > 0.1 ? 'gold' : 'pos', 'hedef ' + pctTxt(ECON.target, 0))}
      ${kpiTile('Döngü', ph[0] + ' ' + (og >= 0 ? '+' : '−') + pctTxt(Math.abs(og)), ph[2], ph[1], 'Büyüme açığı: tüketici talebini doğrudan etkiler')}
      ${kpiTile('Alım gücü', '×' + pp.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }), pp >= 1 ? 'pos' : 'neg', 'ücret ÷ fiyat endeksi', 'Ücretler fiyatları gecikmeyle izler; enflasyon hızlanınca alım gücü ve talep düşer')}
      ${kpiTile('Dolar/TL', (econFx(st) * ECON.fx0).toLocaleString('tr-TR', { maximumFractionDigits: 2 }), '', 'ithal girdi maliyeti')}
      ${kpiTile('Brent petrol', '$' + (econOil(st) * ECON.oil0).toLocaleString('tr-TR', { maximumFractionDigits: 1 }), econOil(st) > 1.2 ? 'neg' : '', 'lojistik ve hammadde')}
      ${kpiTile('Fiyat endeksi', '×' + st.priceMul.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }), '', 'maaş ×' + st.wageMul.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }))}
      ${kpiTile('Vergi', 'KV ×' + E.taxAdj.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), E.taxAdj > 1 ? 'neg' : E.taxAdj < 1 ? 'pos' : '', st.taxDebt > 0.5 ? '<span class="neg">vergi borcu ' + esc(money(st.taxDebt)) + '</span>' : inc)}
    </div>
    ${chain ? `<div class="sub" style="margin-top:10px">Petrol ve kurun sektörlerine etkisi: birim maliyet ve raf fiyatı (maliyet artışının %${ECON.passPrice * 100}'ı fiyata yansır)</div>
    <table><tr><th>Sektör</th><th>Maliyet</th><th>Kaynak</th><th>Fiyat</th></tr>${chain}</table>` : ''}
    <div class="sub" style="margin-top:8px">Zincir: petrol ↑ → lojistik ve hammadde ↑ → fiyatlar ve enflasyon ↑ → PPK faizi ↑ → kredi pahalanır, talep yavaşlar. Teknoloji ve enerji kârına %30 vergi teşviki. Başkan maaşından gelir vergisi kesilir.</div>
    ${h.length > 1 ? ch : ''}</div>`;
}
// v24: nakit akışı tahmini: son 14 günün kasa eğilimi 30 gün ileri taşınır; dalgalanmaya göre olası aralık gölgelenir
const FC_DAYS = 30, FC_BASE = 14;
function cashForecast() {
  const h = st.hist.filter(x => x.c != null);
  if (h.length < 4) return null;
  const k = Math.min(FC_BASE, h.length - 1), tail = h.slice(-(k + 1));
  const deltas = tail.slice(1).map((x, i) => x.c - tail[i].c);
  const slope = deltas.reduce((t, x) => t + x, 0) / deltas.length;
  const sd = Math.sqrt(deltas.reduce((t, x) => t + (x - slope) * (x - slope), 0) / deltas.length);
  const c0 = st.cash, pts = [];
  for (let t = 1; t <= FC_DAYS; t++) { const m = c0 + slope * t, w = sd * Math.sqrt(t); pts.push({ day: st.day + t, m, lo: m - w, hi: m + w }); }
  const neg = pts.find(q => q.m < 0), risk = pts.find(q => q.lo < 0);
  return { h: h.slice(-60), slope, sd, pts, neg, risk };
}
function chartForecast() {
  const F = cashForecast();
  if (!F) return noData('Tahmin için birkaç günlük kasa verisi gerekir.');
  const past = F.h, all = past.map(x => x.c).concat(F.pts.flatMap(q => [q.lo, q.hi]));
  const max = Math.max(0, ...all), min = Math.min(0, ...all), y = yScale(min, max);
  const d0 = past[0].day, d1 = F.pts[F.pts.length - 1].day, x = (d) => PADL + (d - d0) / Math.max(1, d1 - d0) * (CW - PADL - PADR);
  const xn = x(st.day);
  let g = `<rect class="fut" x="${xn.toFixed(1)}" y="${PADT}" width="${(CW - PADR - xn).toFixed(1)}" height="${CHh - PADT - PADB}"/>` + yAxis(min, max, y);
  const band = F.pts.map(q => x(q.day).toFixed(1) + ' ' + y(q.hi).toFixed(1)).concat(F.pts.slice().reverse().map(q => x(q.day).toFixed(1) + ' ' + y(q.lo).toFixed(1)));
  g += `<path d="M${xn.toFixed(1)} ${y(st.cash).toFixed(1)}L${band.join('L')}Z" fill="${CH_IN}" fill-opacity=".14"/>`;
  g += `<path d="${past.map((q, i) => (i ? 'L' : 'M') + x(q.day).toFixed(1) + ' ' + y(q.c).toFixed(1)).join('')}" fill="none" stroke="${CH_IN}" stroke-width="2" stroke-linejoin="round"/>`;
  const fc = F.pts[F.pts.length - 1];
  g += `<path d="M${xn.toFixed(1)} ${y(st.cash).toFixed(1)}${F.pts.map(q => 'L' + x(q.day).toFixed(1) + ' ' + y(q.m).toFixed(1)).join('')}" fill="none" stroke="${F.slope >= 0 ? CH_IN : CH_OUT}" stroke-width="2" stroke-dasharray="5 4"/>`;
  g += `<circle cx="${xn.toFixed(1)}" cy="${y(st.cash).toFixed(1)}" r="4" fill="${CH_IN}" stroke="var(--bg-surface)" stroke-width="2"/>`;
  g += `<circle cx="${x(fc.day).toFixed(1)}" cy="${y(fc.m).toFixed(1)}" r="4" fill="${F.slope >= 0 ? CH_IN : CH_OUT}" stroke="var(--bg-surface)" stroke-width="2"/>`;
  g += `<text class="lb val" x="${(x(fc.day) - 6).toFixed(1)}" y="${(y(fc.m) - 8).toFixed(1)}" text-anchor="end">${esc(money(fc.m))}</text>`;
  g += `<line class="grid" x1="${xn.toFixed(1)}" x2="${xn.toFixed(1)}" y1="${PADT}" y2="${CHh - PADB}" style="stroke-dasharray:3 3;stroke-opacity:.8"/><text class="ax" x="${(xn + 4).toFixed(1)}" y="${PADT + 10}">tahmin →</text>`;
  const sw = (CW - PADL - PADR) / Math.max(1, d1 - d0);
  for (const q of past) g += `<rect class="hit" x="${(x(q.day) - sw / 2).toFixed(1)}" y="${PADT}" width="${sw.toFixed(1)}" height="${CHh - PADT - PADB}" data-tip="Gün ${q.day} · kasa ${esc(money(q.c))}"/>`;
  for (const q of F.pts) g += `<rect class="hit" x="${(x(q.day) - sw / 2).toFixed(1)}" y="${PADT}" width="${sw.toFixed(1)}" height="${CHh - PADT - PADB}" data-tip="Gün ${q.day} (tahmin) · kasa ≈ ${esc(money(q.m))} · olası aralık ${esc(money(q.lo))} – ${esc(money(q.hi))}"/>`;
  g += `<text class="ax" x="${PADL}" y="${CHh - 6}">G${d0}</text><text class="ax" x="${xn.toFixed(1)}" y="${CHh - 6}" text-anchor="middle">bugün</text><text class="ax" x="${CW - PADR}" y="${CHh - 6}" text-anchor="end">G${d1}</text>`;
  return legend([['Kasa', CH_IN], ['Tahmin (kesik çizgi) ve olası aralık', F.slope >= 0 ? CH_IN : CH_OUT]]) + svgWrap(g, 'Kasa geçmişi ve 30 günlük nakit akışı tahmini') + forecastNote(F);
}
function forecastNote(F) {
  const losers = st.branches.filter(b => (b.avgProfit == null ? b.last.profit : b.avgProfit) < 0).length;
  const E = expenseParts(), top = E ? E.parts.slice().sort((a, b) => b.v - a.v)[0] : null;
  const why = [];
  if (losers) why.push(losers + ' şube zararda');
  if (top && E.total > 0) why.push('en büyük gider: ' + top.n + ' (%' + Math.round(top.v / E.total * 100) + ')');
  if (st.loans.length) why.push('kredi taksitleri sürüyor');
  const day = (q) => q.day - st.day;
  if (F.neg) return `<div class="fcRisk neg">⚠️ <b>Bu gidişle kasa ${day(F.neg)} gün sonra eksiye düşer.</b> ${why.length ? 'Neden: ' + esc(why.join(' · ')) + '.' : ''} Zarar eden şubeyi kapat, fiyatı gözden geçir ya da yatırımları ertele.</div>`;
  if (F.risk) return `<div class="fcRisk">🟠 Kasa artıyor ama dalgalı: kötü bir dönemde ${day(F.risk)} gün içinde eksiye inebilir. ${why.length ? esc(why.join(' · ')) + '.' : ''}</div>`;
  return `<div class="fcRisk">🟢 Önümüzdeki ${FC_DAYS} günde kasa için risk görünmüyor: günde ortalama <b class="${F.slope >= 0 ? 'pos' : 'neg'}">${esc((F.slope >= 0 ? '+' : '−') + money(Math.abs(F.slope)))}</b>.</div>`;
}
// v24: gider dağılımı (dünkü): mal maliyeti ve fire, maaş, kira, kredi faizi, vergi ve diğer
const EXP_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b']; // koyu yüzeyde renk körlüğü denetiminden geçen sıra
function expenseParts() {
  const last = st.hist[st.hist.length - 1];
  if (!last || last.e == null || !st.branches.length) return null;
  let wages = 0, rent = 0, goods = 0;
  for (const b of st.branches) { const w = wagesOf(st, b), r = rentOf(st, b); wages += w; rent += r; goods += Math.max(0, b.last.rev - b.last.profit - w - r); }
  const fin = Math.max(0, last.i || 0), total = Math.max(last.e, goods + wages + rent + fin);
  const parts = [{ n: 'Mal maliyeti ve fire', v: goods }, { n: 'Maaşlar', v: wages }, { n: 'Kira', v: rent }, { n: 'Kredi faizi', v: fin }, { n: 'Vergi ve diğer', v: Math.max(0, total - goods - wages - rent - fin) }];
  return { parts: parts.map((p, i) => Object.assign(p, { c: EXP_COLORS[i] })), total };
}
function chartExpense() {
  const E = expenseParts();
  if (!E || E.total <= 0) return noData('Gider dağılımı ilk satış gününden sonra oluşur.');
  const R = 52, C = 2 * Math.PI * R, gap = 2;
  let off = 0, g = '';
  for (const p of E.parts) {
    if (p.v <= 0) continue;
    const len = p.v / E.total * C;
    g += `<circle cx="75" cy="75" r="${R}" fill="none" stroke="${p.c}" stroke-width="20" stroke-dasharray="${Math.max(0.5, len - gap).toFixed(2)} ${(C - Math.max(0.5, len - gap)).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 75 75)" data-tip="${esc(p.n + ': ' + money(p.v) + ' · %' + Math.round(p.v / E.total * 100))}"/>`;
    off += len;
  }
  g += `<text x="75" y="72" text-anchor="middle" style="fill:var(--text-muted);font:11px system-ui,sans-serif">günlük gider</text><text x="75" y="90" text-anchor="middle" style="fill:var(--text-primary);font:700 14px ui-monospace,Menlo,monospace">${esc(money(E.total))}</text>`;
  const rows = E.parts.map(p => `<div><i style="background:${p.c}"></i><span>${p.n}</span><span class="v">${esc(money(p.v))}</span><span class="pc">%${Math.round(p.v / E.total * 100)}</span></div>`).join('');
  return `<div class="donut"><svg viewBox="0 0 150 150" class="dn" role="img" aria-label="Gider dağılımı">${g}</svg><div class="dl">${rows}</div></div>`;
}
function renderCharts() {
  const card = (t, sub, body, cls) => `<div class="card chCard ${cls || ''}"><h3>${t}</h3>${sub ? `<div class="sub" style="font-size:12px">${sub}</div>` : ''}${body}</div>`;
  const D = isDesk(), W = (fn) => D ? wideChart(720, 250, fn) : fn(), W6 = (fn) => D ? wideChart(560, 220, fn) : fn();
  // v26: mobilde öncelikli konular göstergelerin hemen altında; masaüstünde tahmin grafiğinin sağında (CSS order)
  return renderPriority()
    + card('💧 Nakit akışı tahmini', 'Son 60 günün kasası ve sonraki ' + FC_DAYS + ' günün tahmini (son ' + FC_BASE + ' günün eğilimi)', W(chartForecast), 's8 fc')
    + card('Son 7 gün: gelir ve gider', 'Gider: mal maliyeti, maaş, kira, faiz, vergi ve tek seferlik giderler', W(chartIncExp), 's8')
    + card('🧾 Gider dağılımı', 'Dünkü giderlerin kalemlere dağılımı', chartExpense(), 's4')
    + card('Şirket değeri geçmişi', 'Haftalık, en fazla 10 yıl', W6(chartValue), 's6')
    + card('Kasa ve borç', 'Son 120 gün', W6(chartCashDebt), 's6')
    + card('Sektöre göre ciro', 'Dünkü ciro', W6(chartSectorRev), 's6')
    + card('Şube karşılaştırma', 'Ortalama günlük kâr (yaklaşık 2 hafta)', W6(chartBranches), 's6');
}

function drawChart() {
  const c = $('chart'); if (!c) return;
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  const data = st.hist.map(e => e.profit);
  if (!data.length) { x.fillStyle = '#9aa8c7'; x.font = '13px system-ui'; x.fillText('Henüz veri yok', 8, 20); return; }
  const mx = Math.max(1, ...data.map(Math.abs));
  const mid = h / 2, bw = w / 120;
  x.strokeStyle = 'rgba(255,255,255,.15)'; x.beginPath(); x.moveTo(0, mid); x.lineTo(w, mid); x.stroke();
  data.forEach((v, i) => {
    const bh = v / mx * (h / 2 - 6);
    x.fillStyle = v >= 0 ? '#35c58a' : '#f06b72';
    x.fillRect(i * bw, v >= 0 ? mid - bh : mid, Math.max(1, bw - 1), Math.abs(bh));
  });
  x.fillStyle = '#9aa8c7'; x.font = '11px system-ui'; x.fillText(money(mx), 4, 12); x.fillText(money(-mx), 4, h - 4);
}

