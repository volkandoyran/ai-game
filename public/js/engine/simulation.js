'use strict';
// engine/simulation.js — Günlük simülasyon (simDay).

function simDay(st) {
  if (st.over) return null;
  st.day++;
  econTick(st); // v19: makroekonomi günün maliyet, fiyat ve talebini belirler
  supplyTick(st); // v20: iç tedarik zinciri
  let dayProfit = 0;
  const report = { restocks: [], lowStock: [], stockOut: [], sales: {}, loanPaid: 0, loanInt: 0, tax: 0, wages: 0, brRent: 0, bySec: {}, xtra: 0, xtraBy: {}, rev: 0, revBySec: {} };
  // v17: önceki günün kapanışından bu yana işlenen tek seferlik kalemler bugünün kâr/zararına yazılır
  if (st.xtra && st.xtra.sum) { dayProfit += st.xtra.sum; report.xtra = st.xtra.sum; report.xtraBy = st.xtra.by; }
  st.xtra = { sum: 0, by: {} };

  // v6: dalgalı tedarik bölgelerinde günün maliyet çarpanı
  st.supplyDay = {};
  for (const id in REG_RULES) { const sp = REG_RULES[id].supply; if (sp) st.supplyDay[id] = sp[0] + rnd(st) * (sp[1] - sp[0]); }
  const supFloor = supplierFloor(st);
  const loadBySec = {}; for (const c of st.contracts) if (c.load && !loadBySec[c.sec]) loadBySec[c.sec] = secLoad(st, c.sec); // v7: bugün tedarikçi vadesiyle inilebilecek en düşük kasa
  for (const b of st.branches) {
    const s = SEC[b.sec];
    const u = branchUnit(st, b);
    // v11: oyuncu yokken müdürü/direktörü olmayan şube kepenk kapatır: satış ve personel maaşı yok, kira sürer
    const closed = st.offlineSim && !(b.autoPrice || b.autoStaff || st.sectors[b.sec].director);
    const lv = lvAll(st, b.sec); // v24: sektör kolu çarpanları
    const d = closed ? 0 : demandAt(st, b, b.price) * (1 + Math.min(0.9, s.vol * lv.vol) * hashNoise(st.seed, st.day, b.id)); // v8: sektöre özgü günlük dalgalanma
    const cap = capacity(b) * (1 - Math.min(LOAD_MAX, loadBySec[b.sec] || 0)); // v12: sözleşme işi şube kapasitesini bağlar
    const s0 = b.stock, sold = Math.min(d, cap, b.stock);
    const rev = sold * b.price * leaderMul(st, b); // Pazar Lideri bölgelerde ciro +%15
    b.stock -= sold;
    const wages = closed ? 0 : wagesOf(st, b), rent = rentOf(st, b);
    st.cash += rev - wages - rent; report.wages += wages; report.brRent += rent;
    const ms = mechSpoil(b); // sektör mekaniği: market raf tazeliği fireyi, galeride bekleyen araç değer kaybını artırır
    const waste = closed ? 0 : b.stock * (s.spoil * lv.spoil * (1 - 0.1 * csl(st, 'logi')) * (ms ? ms.mul : 1) + (ms ? ms.add : 0)); b.stock -= waste; // v8: taze ürün bozulur; fazla stok tutmak maliyetlidir
    const profit = rev - sold * u - waste * u - wages - rent;
    dayProfit += profit; report.bySec[b.sec] = (report.bySec[b.sec] || 0) + profit;
    report.rev += rev; report.revBySec[b.sec] = (report.revBySec[b.sec] || 0) + rev; // v18: panel grafikleri için ciro
    b.avgSales = b.avgSales * 0.7 + Math.min(d, cap) * 0.3;
    b.avgProfit = (b.avgProfit == null ? profit : b.avgProfit * 0.85 + profit * 0.15); // ~2 haftalık ortalama

    // itibar: iyi hizmet büyütür, stoksuzluk ve kuyruk düşürür, aşırı fiyat kaçırır
    const served = Math.min(d, cap);
    const stockoutFrac = d > 0 ? Math.max(0, served - sold) / d : 0;
    const capFrac = d > 0 ? Math.max(0, d - cap) / d : 0;
    const pr = b.price / refPrice(st, b.sec);
    b.pop += 0.02 * (1.25 + lv.popT + popPriceFx(pr) - b.pop) - 0.25 * stockoutFrac - 0.05 * capFrac - (pr > 1.6 ? 0.1 * (pr - 1.6) : 0);
    b.pop = Math.max(0.3, Math.min(1.5, b.pop));

    b.last = { demand: d, sold, rev, profit, stockout: stockoutFrac > 0.01, restocked: 0 };
    report.sales[b.id] = sold / Math.max(1e-9, s.D);

    // otomatik stok: stok 2 günlük satışın altına inerse 5 günlüğe tamamla
    const sb = b.autoStock ? stockBand(st, b) : null; // v25: sadakat stratejisi daha geniş stok tutar
    if (sb && b.stock < b.avgSales * sb[0]) {
      const q = buyStockQty(st, b, b.avgSales * sb[1] - b.stock, branchProfitable(b) ? supFloor : 0);
      if (q > 0) { b.last.restocked = q; report.restocks.push(b.id); }
    }
    if (!closed) mechTick(st, b, d, cap, sold); // sektöre özgü canlı gösterge
    // v24: stok bittiğinde (otomatik stokta nakit yetmediğinde de) bir kez bildir; stok gelince yeniden kurulur
    if (b.last.stockout && !b.outWarn) { b.outWarn = true; report.stockOut.push(b.id); } else if (!b.last.stockout && b.stock > 0) b.outWarn = false;
    // v9: elle stoklanan şubede stok azalınca bir kez uyar (stok toparlanınca uyarı yeniden kurulur)
    if (!b.autoStock) {
      const left = stockDaysLeft(b);
      if (left < LOW_STOCK_DAYS && !b.lowWarn) { b.lowWarn = true; report.lowStock.push(b.id); }
      else if (left >= LOW_STOCK_DAYS * 2) b.lowWarn = false;
    }
    // müdür: fiyatı yavaşça hedefe çeker, ekibi birer birer ayarlar
    if (b.autoPrice || b.autoStaff) {
      const plan = managerPlan(st, b);
      const T = mgrTier(st, b.sec);
      if (b.autoPrice) b.price += (plan.p * (1 + T.err * hashNoise(st.seed, st.day, 31 + b.id)) - b.price) * T.speed; // v10: müdür kademesi
      if (b.autoStaff && plan.n !== b.cashiers) b.cashiers += plan.n > b.cashiers ? 1 : -1;
    }
  }

  for (const k of ECON_INC_SECS) st.taxIncAcc += report.bySec[k] || 0; // v19: teşvikli sektör kârı
  // sektör direktörleri
  const dirFix = { v: null }; // sabit gider toplamı, bir direktör şube açana ya da yükseltene kadar yeniden hesaplanmaz
  for (const s of SECTORS) {
    const sc = st.sectors[s.id];
    if (!sc.entered || !sc.director) continue;
    const w = directorWage(st, s.id);
    st.cash -= w; dayProfit -= w;
    directorAct(st, s.id, dirFix);
  }

  // Merkez Ofis: C-Level maaşları
  const csw = csWages(st);
  if (csw) { st.cash -= csw; dayProfit -= csw; }
  // Başkan maaşı: Şirket Kasasından kişisel servete (gider yazılır, vergiden düşer); kayyumda ödenmez
  const bd = st.board;
  if (bd.salary > 0 && !st.restructuringDays) {
    const due = bd.salary / 30;
    if (st.cash >= due) { // v19: gelir vergisi kesilir (aylık maaşa kademeli), net maaş kişisel servete
      const itax = bracketOf(bd.salary, INCOME_BRACKETS) / 30;
      st.cash -= due; st.personalWealth += due - itax; dayProfit -= due; bd.salaryPaid += due; st.incomeTaxPaid += itax;
    }
  }
  bd.divRecent *= 1 - 1 / 30;

  // kampanya ve olay süreleri
  for (const s of SECTORS) if (st.sectors[s.id].campaign > 0) st.sectors[s.id].campaign--;
  st.mods = st.mods.filter(m => --m.days > 0);

  // kredi taksitleri: ödenemeyen taksit gecikme faizi ekler; 5 gün üst üste ödenmezse kalp gider
  for (const l of st.loans) {
    const due = Math.min(l.daily, l.left);
    if (st.cash >= due) {
      const pr0 = loanPrin(l), int = Math.max(0, due - pr0) + Math.min(due, pr0) * loanRateOf(l) / (1 + loanRateOf(l)); // taksitin faiz kısmı gider yazılır
      st.cash -= due; l.left -= due; l.p = Math.max(0, pr0 - (due - int)); l.missed = 0; report.loanPaid += due; report.loanInt += int; dayProfit -= int;
    } else {
      const pen = l.daily * 0.05; // v17: gecikme cezası faiz gideri olarak yazılır ve borca eklenir
      l.missed++; l.left += pen; l.p = loanPrin(l) + pen; dayProfit -= pen; report.loanInt += pen;
      if (l.missed === 1) log(st, '🏦 Kredi taksiti ödenemedi! ' + LOAN_MISS_DAYS + ' gün üst üste ödenmezse güven kaybedersin.', 'bad');
      if (l.missed >= LOAN_MISS_DAYS) { l.missed = 0; loseHeart(st, '🏦 Kredi taksitleri ' + LOAN_MISS_DAYS + ' gündür ödenmiyor, banka yasal takip başlattı.'); }
    }
  }
  st.loans = st.loans.filter(l => l.left > 0.5);
  covTick(st);

  // borç: eksi bakiyeye günlük %1 faiz; 10 gün üst üste borçta kalırsan güven (kalp) gider
  if (st.cash < 0) {
    const interest = -st.cash * 0.01 * rateIdx(st); // v19: eksi bakiye faizi politika faiziyle değişir
    st.cash -= interest; dayProfit -= interest;
    st.debtDays++;
    if (st.debtDays >= DEBT_DAYS_PER_HEART) {
      st.debtDays = 0;
      loseHeart(st, 'Banka uyarısı! 10 gündür eksi bakiyedesin.');
      if (st.over) log(st, 'Banka kredi musluklarını kapattı.', 'bad');
    }
  } else st.debtDays = 0;

  // kurumlar vergisi: 30 günde bir, dönem kârının %20'si; zarar sonraki döneme devreder
  st.taxAcc += dayProfit;
  // v25: vergi günü yaklaşırken tahmini tutar kasayı aşıyorsa önceden uyar (büyümeye harcamadan önce kasayı korusun)
  if ((st.day + TAX_WARN_DAYS) % TAX_PERIOD === 0 && st.taxAcc > 0) {
    const est = periodTax(st, st.taxAcc * TAX_PERIOD / (TAX_PERIOD - TAX_WARN_DAYS)) * econOf(st).taxAdj;
    if (est > Math.max(0, st.cash) * 0.8) log(st, '🧾 ' + TAX_WARN_DAYS + ' gün sonra kurumlar vergisi: tahminen ' + money(est) + ', kasada ' + money(Math.max(0, st.cash)) + ' var. Yeni yatırım yapmadan önce vergiyi ayır; kasa yetmezse kalan vergi borcuna yazılır (aylık %2,5 zam).', 'bad');
  }
  if (st.day % TAX_PERIOD === 0) {
    if (st.taxAcc > 0) {
      const inc = Math.max(0, Math.min(1, st.taxIncAcc / st.taxAcc)); // v19: teşvikli sektör payı
      const tax = periodTax(st, st.taxAcc) * econOf(st).taxAdj * (1 - 0.3 * inc);
      const paid = Math.max(0, Math.min(tax, st.cash)), owe = tax - paid; // v19: kasa yetmezse kalan vergi borcuna yazılır
      st.cash -= paid; st.taxDebt += owe; dayProfit -= tax; st.taxPaid += tax; report.tax = tax;
      log(st, '🧾 Kurumlar vergisi tahakkuk etti: ' + money(tax) + ' (efektif %' + (tax / st.taxAcc * 100).toFixed(1) + (inc > 0.01 ? ', teşvik indirimi dahil' : '') + (econOf(st).taxAdj !== 1 ? ', geçici vergi düzenlemesi dahil' : '') + ').' + (owe > 1 ? ' Kasa yetmedi: ' + money(owe) + ' vergi borcu oluştu, aylık %2,5 gecikme zammı işler.' : ''), owe > 1 ? 'bad' : '');
      st.taxAcc = 0;
    } else st.taxAcc = Math.max(st.taxAcc, -1e12);
    st.taxIncAcc = 0;
    // v19: belediye ve ruhsat harçları: her şube için ayda bir günlük kira kadar
    let lic = 0; for (const b of st.branches) lic += rentOf(st, b);
    if (lic > 0) { st.cash -= lic; dayProfit -= lic; report.license = lic; }
  }
  // v19: vergi borcu: gecikme zammı gider yazılır, kasa artıdaysa kendiliğinden ödenir; 60 gün kapanmazsa haciz
  if (st.taxDebt > 0.5) {
    const z = st.taxDebt * TAX_DEBT_INT; st.taxDebt += z; dayProfit -= z;
    const pay = Math.min(st.taxDebt, Math.max(0, st.cash)); st.cash -= pay; st.taxDebt -= pay;
    if (st.taxDebt > 0.5) {
      if (++st.taxDebtDays >= TAX_DEBT_DAYS) { st.taxDebtDays = 0; loseHeart(st, '🧾 Vergi dairesi ' + TAX_DEBT_DAYS + ' gündür ödenmeyen vergi borcu için haciz başlattı.'); }
    } else { st.taxDebt = 0; st.taxDebtDays = 0; log(st, '🧾 Vergi borcu kapandı.', 'good'); }
  }

  // borsa ve gayrimenkul
  report.dividends = marketTick(st) + stakeDiv(st); // v21: rakip holding hisselerinden temettü
  let rent = 0;
  rent = propTick(st); // v8: net kira (bakım, emlak vergisi, boş mülk dahil)
  st.cash += rent + report.dividends; dayProfit += rent + report.dividends; report.rent = rent;

  // mega projelerin inşaatı
  for (const id in st.megaProjects) {
    const mp = st.megaProjects[id];
    if (mp.left > 0 && --mp.left === 0) {
      const M = MEGAM[id]; addRep(st, 4);
      log(st, M.icon + ' ' + M.name + ' tamamlandı! ' + M.desc + '. Şirket değerine ' + money(M.price * M.val) + ' olarak yansıdı.', 'lux');
      pushNews(st, M.icon + ' ' + M.name + ' törenle açıldı');
    }
  }

  // holding itibarı yavaşça hedefe (50 + koleksiyon bonusu) döner; dibe vurursa güven kaybı
  st.rep += (repTarget(st) - st.rep) * 0.01;
  if (st.rep <= 0.5) { loseHeart(st, '📉 Holding itibarı çöktü, yatırımcılar güvenini kaybetti.'); st.rep = 25; }

  // sakin günler güveni geri getirir: 90 gün borçsuz ve taksitler aksamadan geçerse bir kalp geri gelir
  // kayyum: kasa artıda, gün kârlı ve taksitler ödeniyorsa sayaç ilerler; süre biterse iflas
  if (st.restructuringDays > 0) {
    if (st.day <= (st.restrDay || 0)) { /* süreç bugün başladı; sayım ertesi gün */ }
    else if ((st.cash >= 0 && dayProfit >= 0 && !st.loans.some(l => l.missed > 0) ? ++st.restrOk : (st.restrOk = 0)) >= RESTRUCT_OK_DAYS) {
      st.restructuringDays = 0; st.restrOk = 0; st.hearts = 1; st.calm = 0; st.debtDays = 0;
      log(st, '🕊️ Yeniden yapılandırma başarılı! Alacaklılar planı onayladı, holding 1 ❤ ile kurtuldu.', 'good');
      pushNews(st, '🕊️ Holding kayyumdan çıktı, hisseler toparlanıyor');
    } else if (--st.restructuringDays <= 0) {
      st.restructuringDays = 0; st.over = true;
      log(st, '⚖️ ' + RESTRUCT_DAYS + ' günlük kayyum süresi doldu, kasa toparlanamadı. Holding iflas etti!', 'bad');
    }
  } else if (st.cash >= 0 && !st.loans.some(l => l.missed > 0) && st.hearts < st.maxHearts) {
    if (++st.calm >= CALM_DAYS_PER_HEART) { st.calm = 0; st.hearts++; log(st, '💚 Uzun süre sorunsuz yönettin, güven yenilendi! ❤ ' + st.hearts, 'good'); }
  } else if (st.hearts >= st.maxHearts) st.calm = 0;

  // pasif haber olayları: 5 gün önceden seçilir, haber bandında kulis olarak duyulur
  if (st.upcoming == null && st.day >= st.nextEvent - 5) {
    const e = pickEvent(st);
    st.upcoming = e ? EVENTS.indexOf(e) : -1;
    if (e) pushNews(st, '🗞️ Kulis: ' + (EVENT_HINTS[e.name] || e.name));
  }
  if (st.day >= st.nextEvent) {
    if (st.upcoming >= 0) triggerEvent(st, EVENTS[st.upcoming]);
    st.upcoming = null;
    st.nextEvent = st.day + 24 + Math.floor(rnd(st) * 24);
  }
  // karar kartları
  if (st.pending && !CARD[st.pending.id]) st.pending = null; // v24: tanımı kalmamış kart oyunu durdurmasın
  if (st.pending && st.day >= st.pending.deadline) resolveCard(st, CARD[st.pending.id].def, 'süre doldu, güvenli seçenek uygulandı');
  else if (!st.pending && st.day >= st.nextCard && st.branches.length) {
    spawnCard(st);
    st.nextCard = st.day + 16 + Math.floor(rnd(st) * 16);
  }
  // İhale Masası: sözleşme hakedişleri ve yeni ihaleler
  const cp = contractsTick(st); dayProfit += cp; report.contracts = cp;
  tenderTick(st);
  turnTick(st);
  regionRulesTick(st);
  goalsTick(st);
  // Pazar Lideri rozetleri ve sekme kilitleri
  leaderTick(st);

  // Rekabet Kurumu: pazar payı %80'i aşan sektörde ara sıra soruşturma kartı
  if (!st.pending && st.day >= (st.nextAudit || 0) && st.day > 30 && !st.over) {
    let hot = null, hs = ANTITRUST_SHARE;
    for (const s of SECTORS) if (st.sectors[s.id].entered) { const sh = marketShare(st, s.id); if (sh > hs) { hs = sh; hot = s.id; } }
    if (hot && rnd(st) < 0.04) { spawnCard(st, 'antitrust', [hot]); st.nextAudit = st.day + ANTITRUST_COOLDOWN; }
  }
  // rakip işletmeler (satın alma pazarı), v14: büyük kriz döngüsü ve rakip holdingler
  rivalTick(st);
  crisisTick(st);
  holdTick(st);
  execTick(st); // v22: yöneticiler
  ipoTick(st); // v22: kendi hissen
  pressTick(st); // v23: Kriz Masası
  homeTick(st);

  const nw = netWorth(st);
  st.peak = Math.max(st.peak, nw);
  // v18: gelir = şube cirosu + diğer pozitif kalemler; gider = gelir − kâr (mal maliyeti, maaş, kira, faiz, vergi, tek seferlik giderler)
  const inc = report.rev + Math.max(0, report.rent || 0) + (report.dividends || 0) + Math.max(0, report.contracts || 0) + Math.max(0, report.xtra || 0);
  const debt = loanDebt(st) + Math.max(0, -st.cash);
  st.hist.push({ day: st.day, profit: dayProfit, nw, x: report.xtra, i: report.loanInt, r: report.rev, inc, e: inc - dayProfit, c: st.cash, d: debt });
  // v18: uzun dönem geçmiş: haftalık anlık görüntü (10 yıl, 520 nokta)
  if (st.day % 7 === 0) { if (!st.hist2) st.hist2 = []; st.hist2.push({ day: st.day, nw, cv: companyValue(st), c: st.cash, d: debt }); if (st.hist2.length > 520) st.hist2.shift(); }
  if (st.hist.length > 120) st.hist.shift();
  const ri = rankIdxOf(nw);
  if (ri > st.rankIdx) {
    st.rankIdx = ri;
    log(st, '🎖️ Terfi! Yeni rütben: ' + RANKS[ri][1] + '. Açılanlar: ' + RANK_INFO[ri].unlock, 'rank');
    if (typeof onRankUp === 'function') onRankUp(ri);
  }
  if (!st.won && nw >= WIN_NW) { st.won = true; st.wonDay = st.day; log(st, 'Net değerin 1 milyar ₺\'yi aştı. Artık Holding Başkanısın!', 'good'); }
  if (st.day % 5 === 0) achTick(st, nw); // başarımlar 5 günde bir denetlenir (geç oyunda hız)
  if (st.tut && !st.tut.done) tutTick(st);
  report.profit = dayProfit;
  return report;
}
