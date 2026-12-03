'use strict';
// engine/credit.js — Kredi limiti, esnaf kredisi, kaldıraç, borç karşılama, kredi teklifi ve nakit takvimi.

// ---- kredi ----
// v7: limit yalnızca şirketin brüt varlıklarına bakar; Başkanın kişisel serveti ve koleksiyonu şirket kredisini büyütmez.
// Mevcut kredi borcu ve eksi kasa (tedarikçi vadesi dahil) limitten düşer.
function creditRoom(st) {
  const gross = Math.max(0, companyValue(st) + loanDebt(st) - Math.min(0, st.cash));
  const lim = Math.max(250e3, gross * 0.6) * (rankIdxOf(companyValue(st)) >= 3 ? 1.5 : 1) * (megaDone(st, 'banka') ? 2 : 1);
  return Math.max(0, lim * crisisMul(st, 'credit') - loanDebt(st) - Math.max(0, -st.cash)); // v14: krizde banka limiti daraltır
}
function loanLimit(st) { return bankOpen(st) ? creditRoom(st) : 0; }
// Esnaf kredisi: Banka açılmadan önce, aktif kredin yokken tek seferde küçük bir başlangıç kredisi (90 gün, sabit faiz).
const STARTER_LOAN = 50e3, STARTER_TERM = 1;
const starterLoan = (st) => (bankOpen(st) || st.loans.length ? 0 : Math.min(STARTER_LOAN, Math.floor(creditRoom(st) / 1000) * 1000));
// v7: tedarikçi vadesi. Kasa geçici olarak eksiye düşse de kârlı şubeler günde en çok 3 günlük satış kadar stok alabilir;
// toplam eksi bakiye şirket varlıklarının %60'ını (kredi borcu düşülmüş) aşamaz: kredi limitini delmenin yolu değildir.
// Eksi bakiyenin güven (❤) cezası aynen sürer; vade yalnızca kârlı şubelerin stoksuz kalıp batma sarmalını keser.
// v25: vade elle stoklanan şubelere de açık (📦 Stok al ve Toplu Stok Siparişi). Otomasyon bir kolaylıktır, finansman ayrıcalığı değil:
// büyük bir vergi ya da kart gideri kasayı eksiye düşürünce elle oynayan oyuncu da şubelerini besleyip toparlanabilir.
const SUPPLIER_DAYS = 3;
const branchProfitable = (b) => (b.avgProfit == null ? b.last.profit : b.avgProfit) > 0;
function supplierLine(st) {
  let need = 0;
  for (const b of st.branches) if (branchProfitable(b)) need += b.avgSales * branchUnit(st, b) * SUPPLIER_DAYS;
  const gross = Math.max(0, companyValue(st) + loanDebt(st) - Math.min(0, st.cash));
  return Math.min(need, Math.max(0, gross * 0.6 - loanDebt(st) - Math.max(0, -st.cash)));
}
// Bugün tedarikçi vadesiyle inilebilecek en düşük kasa. Aynı gün otomatik ve elle alımlar toplamda bir günlük vadeyi
// (3 günlük satış) aşamaz: buyStockQty kasayı eksiye ne kadar ittiğini günün sayacına yazar. Sayaç kayda yazılmaz.
const SUP_USED = new WeakMap();
const supUsedToday = (st) => { const u = SUP_USED.get(st); return u && u.d === st.day ? u.v : 0; };
function supplierFloor(st) { return Math.min(0, st.cash) - Math.max(0, supplierLine(st) - supUsedToday(st)); }
function supplierDrew(st, cashBefore) {
  const v = Math.max(0, -st.cash) - Math.max(0, -cashBefore); if (v > 0) SUP_USED.set(st, { d: st.day, v: supUsedToday(st) + v });
}
const stockFloor = (st, b) => (branchProfitable(b) ? supplierFloor(st) : 0);
const propPrice = (st, type) => PROP[type].price * st.priceMul * capexMul(st) * (1 + 0.1 * st.props.filter(x => x.type === type).length) * crisisMul(st, 'prop');
const periodTax = (st, profit) => bracketTax(profit) * (1 - 0.04 * csl(st, 'cfo'));
const loanRate = (st, t) => LOAN_TERMS[t].rate * (1 + (50 - st.rep) / 100) * (1 - 0.2 * pk(st, 'bank')) * (1 - 0.08 * csl(st, 'cfo')) * (megaDone(st, 'banka') ? 0.6 : 1) * crisisMul(st, 'rate') * rateIdx(st);

// v24 (Aşama C): borç riski. (1) Kaldıraç primi: kredi sonrası borç / brüt varlık %25'i aşınca faiz artar.
// (2) Borç karşılama: son 30 günün faiz öncesi kârı günlük taksitleri karşılamıyorsa banka önce uyarır ve yeni kredi vermez,
// durum sürerse güven (❤) gider. Kâr taksitleri rahat karşılayınca ya da kasa 60 günlük taksiti karşılayınca sayaç sıfırlanır.
const LEV_FREE = 0.25, LEV_PREM = 2, COV_MIN = 1, COV_OK = 1.2, COV_WARN = 10, COV_HEART = 30, COV_CASH_DAYS = 60;
function leverage(st, extra) {
  extra = extra || 0; const d = loanDebt(st), gross = Math.max(1, companyValue(st) + d - Math.min(0, st.cash));
  return (d + extra) / (gross + extra);
}
const levPrem = (st, extra) => 1 + LEV_PREM * Math.max(0, leverage(st, extra) - LEV_FREE);
function coverage(st) { // son 30 günün faiz öncesi ortalama kârı / bugünkü günlük taksit (taksit yoksa Infinity)
  let inst = 0; for (const l of st.loans) inst += Math.min(l.daily, l.left);
  if (inst <= 0) return Infinity;
  const h = st.hist || [], n = Math.min(30, h.length); if (!n) return Infinity;
  let p = 0; for (let i = h.length - n; i < h.length; i++) p += (h[i].profit || 0) + (h[i].i || 0);
  return p / n / inst;
}
function covTick(st) {
  if (!st.loans.length) { st.cov = 0; return; }
  const c = coverage(st);
  let inst = 0; for (const l of st.loans) inst += Math.min(l.daily, l.left);
  if (c >= COV_OK || st.cash >= inst * COV_CASH_DAYS) { if (st.cov >= COV_WARN) log(st, '🏦 Kârın ya da kasan taksitleri yeniden karşılıyor, banka kredi dosyanı normale aldı.', 'good'); st.cov = 0; return; }
  if (c >= COV_MIN) return; // gri bölge: sayaç ne artar ne sıfırlanır
  st.cov = (st.cov || 0) + 1;
  if (st.cov === COV_WARN) {
    log(st, '🏦 Banka uyarısı: son 30 günün kârı günlük taksitlerin ancak %' + Math.round(c * 100) + '\'ini karşılıyor. Yeni kredi verilmeyecek; ' + (COV_HEART - COV_WARN) + ' gün içinde kâr ya da kasa (' + COV_CASH_DAYS + ' günlük taksit) düzelmezse güven kaybedersin.', 'bad');
    pushNews(st, '🏦 Banka, holdingin kredi dosyasını izlemeye aldı: kâr taksitleri karşılamıyor', 'sirket');
  } else if (st.cov >= COV_HEART) { st.cov = COV_WARN; loseHeart(st, '🏦 Kâr ' + COV_HEART + ' gündür kredi taksitlerini karşılamıyor, banka riskli müşteri sınıfına aldı.'); }
}
// v24 (Aşama B): finans ekranının hesapları. Ekran ve kredi eylemi aynı teklif hesabını kullanır.
const LOAN_MIN = 10e3, LOAN_MAX_N = 3;
function loanQuote(st, amount, term, variable) {
  const t = LOAN_TERMS[term]; if (!t) return null;
  const prem = levPrem(st, amount), rate = loanRate(st, term) * (variable ? LOAN_VAR_DISC : 1) * prem, total = amount * (1 + rate), daily = total / t.days;
  const base = Math.max(0, cashStatus(st).profitDay); // son 30 günün ortalama günlük kârı (faiz gideri düşülmüş)
  const share = base > 0 ? daily / base : Infinity; // taksit, son 30 günün ortalama günlük kârının ne kadarı
  const risk = share <= 0.25 ? 'low' : share <= 0.6 ? 'mid' : 'high';
  return { amount, term, days: t.days, rate, total, interest: total - amount, daily, share, risk, variable: !!variable, prem, lev: leverage(st, amount) };
}
const RISK_TXT = { low: ['🟢', 'Düşük risk'], mid: ['🟡', 'Orta risk'], high: ['🔴', 'Yüksek risk'] };
// Kredi neden çekilemiyor? Boş dizi = çekilebilir. Her madde oyuncunun ne yapabileceğini de söyler.
function creditBlockers(st) {
  const out = [];
  if (st.restructuringDays > 0) out.push('⚖️ Kayyum sürecinde yeni kredi verilmez. Kasayı artıya çevirip kayyumdan çık.');
  if (!bankOpen(st)) {
    if (st.loans.length) out.push('🤝 Esnaf kredin sürüyor. Kapatınca yenisini çekebilirsin; büyük krediler ' + RANKS[BANK_RANK][1] + ' rütbesinde (' + money(RANKS[BANK_RANK][0]) + ' net değer) açılır.');
    else if (starterLoan(st) < LOAN_MIN) out.push('📉 Esnaf kredisi için şirket varlıkların yetmiyor: limit ' + money(creditRoom(st)) + ' (en az ' + money(LOAN_MIN) + ' gerekir). Borcunu azalt ya da şirket değerini artır.');
    return out;
  }
  if (st.cov >= COV_WARN) out.push('🏦 Banka kredi dosyanı izlemeye aldı: son 30 günün kârı günlük taksitleri karşılamıyor (karşılama ' + coverage(st).toFixed(2).replace('.', ',') + 'x, en az ' + String(COV_OK).replace('.', ',') + 'x gerekir). Zarar eden şubeyi düzelt ya da bir krediyi kapat.');
  if (st.loans.length >= LOAN_MAX_N) out.push('🏦 Aynı anda en fazla ' + LOAN_MAX_N + ' kredi kullanılabilir. Birini kapatınca yeni kredi çekebilirsin.');
  const lim = loanLimit(st);
  if (lim < LOAN_MIN) {
    const debt = loanDebt(st), neg = Math.max(0, -st.cash);
    out.push('📉 Kredi limitin ' + money(lim) + ': limit şirket varlıklarının %60\'ı' + (crisisMul(st, 'credit') < 1 ? ', krizde %' + Math.round((1 - crisisMul(st, 'credit')) * 100) + ' daraltılmış' : '') + '; ' + (debt ? money(debt) + ' kredi borcu ' : '') + (neg ? (debt ? 've ' : '') + money(neg) + ' eksi kasa ' : '') + 'düşülüyor.');
  }
  return out;
}
// Son 30 günün nakit tablosu: kâr, kasa değişimi, faiz, borç ve dayanma süresi
function cashStatus(st) {
  const h = st.hist || [], n = Math.min(30, h.length), H = h.slice(h.length - n);
  let profit = 0, interest = 0; for (const x of H) { profit += x.profit || 0; interest += x.i || 0; }
  const c0 = n ? (n < h.length ? h[h.length - n - 1].c : (H[0].c != null ? H[0].c - (H[0].profit || 0) : st.cash)) : st.cash;
  const flowDay = n ? (st.cash - (c0 != null ? c0 : st.cash)) / n : 0, profitDay = n ? profit / n : 0;
  let inst = 0; for (const l of st.loans) inst += Math.min(l.daily, l.left);
  const debt = loanDebt(st) + (st.taxDebt || 0) + Math.max(0, -st.cash);
  const runway = flowDay < 0 ? Math.max(0, st.cash) / -flowDay : Infinity;
  return { days: n, profitDay, flowDay, interest, inst, debt, loanDebt: loanDebt(st), taxDebt: st.taxDebt || 0, runway };
}
// Önümüzdeki günlerin bilinen şirket ödemeleri (kredi taksitleri, kurumlar vergisi, ruhsat harcı)
function payCalendar(st, days) {
  days = days || 30; const items = [];
  for (const l of st.loans) {
    const left = Math.ceil(l.left / Math.max(1e-9, l.daily)), n = Math.min(days, left);
    if (n > 0) items.push({ day: st.day + 1, until: st.day + n, kind: 'loan', text: '🏦 Kredi taksiti (' + money(l.amount) + ', ' + left + ' gün kaldı)', amt: Math.min(l.left, l.daily * n), daily: l.daily });
    if (left <= days) items.push({ day: st.day + left, kind: 'loanEnd', text: '✅ Kredi biter (' + money(l.amount) + ')', amt: 0 });
  }
  for (let d = (Math.floor(st.day / TAX_PERIOD) + 1) * TAX_PERIOD; d <= st.day + days; d += TAX_PERIOD) {
    const est = d === (Math.floor(st.day / TAX_PERIOD) + 1) * TAX_PERIOD ? periodTax(st, Math.max(0, st.taxAcc + Math.max(0, cashStatus(st).profitDay) * (d - st.day))) * econOf(st).taxAdj : periodTax(st, Math.max(0, cashStatus(st).profitDay * TAX_PERIOD)) * econOf(st).taxAdj;
    if (est > 0) items.push({ day: d, kind: 'tax', text: '🧾 Kurumlar vergisi (tahmini)', amt: est });
    let lic = 0; for (const b of st.branches) lic += rentOf(st, b);
    if (lic > 0) items.push({ day: d, kind: 'license', text: '🏛️ Belediye ve ruhsat harçları', amt: lic });
  }
  if (st.taxDebt > 0.5) items.push({ day: st.day + 1, kind: 'taxDebt', text: '🧾 Vergi borcu (kasa artıdayken kendiliğinden ödenir)', amt: st.taxDebt });
  return items.sort((a, b) => a.day - b.day);
}
// Borçsuz finansman seçenekleri: kişisel servetten sermaye, tedarikçi vadesi, atıl ya da zarar eden varlık satışı
function altFinance(st) {
  const out = [];
  if (st.personalWealth >= 1000) out.push({ k: 'inject', text: '👛 Sermaye artırımı: kişisel servetinden (' + money(st.personalWealth) + ') şirkete faizsiz aktar.', amt: st.personalWealth });
  const sl = supplierLine(st); if (sl > 0) out.push({ k: 'supplier', text: '🚚 Tedarikçi vadesi: kârlı şubeler (otomatik ya da elle stoklu) kasa eksiye düşse de ' + money(sl) + ' kadar stok alabilir (eksi kasa günlük faiz ve ❤ riski taşır).', amt: sl });
  const weak = st.branches.filter(b => b.avgProfit < 0 && st.day - (b.born || 0) > (SEC[b.sec].ramp || 0) + LOSS_ALERT_DAYS).sort((a, b) => a.avgProfit - b.avgProfit)[0];
  if (weak && st.branches.length > 1) out.push({ k: 'sell', id: weak.id, text: '📉 Zarar eden ' + SEC[weak.sec].name + ' #' + weak.id + ' (günde ' + money(weak.avgProfit) + '): satarsan ' + money(weak.invested * 0.5) + ' nakit.', amt: weak.invested * 0.5 });
  const pv = portfolioValue(st); if (pv > 0) out.push({ k: 'stocks', text: '📈 Borsadaki hisselerin: ' + money(pv) + ' (Finans › Borsa).', amt: pv });
  return out;
}

