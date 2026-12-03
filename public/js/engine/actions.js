'use strict';
// engine/actions.js — Oyuncu eylemleri (ACTIONS). Arayüz ve testler bunları act() ile çağırır.

// Oyuncu eylemleri. Her biri başarılıysa true, değilse hata metni döndürür.
const ACTIONS = {
  enter(st, sec) {
    const s = SEC[sec], sc = st.sectors[sec];
    if (sc.entered) return 'Bu sektördesin zaten.';
    if (curRank(st) < SECTOR_RANK[sec]) return s.name + ' sektörü ' + RANKS[SECTOR_RANK[sec]][1] + ' rütbesinde açılır.';
    if (st.cash < s.C) return 'Yeterli nakit yok.';
    sc.entered = true;
    const b = newBranch(st, sec, s.C);
    log(st, s.icon + ' ' + s.name + ' sektörüne girdin! İlk şuben açıldı (' + autoTxt(AUTO_KEYS.map(k => b[k])) + ' · ' + newBranch.why + ').', 'open');
    refreshSynergy(st);
    return true;
  },
  open(st, sec, copyFrom) {
    const s = SEC[sec];
    if (!st.sectors[sec].entered) return 'Önce sektöre gir.';
    if (copyFrom != null && !st.branches.some(x => x.id === copyFrom)) return 'Ayarları kopyalanacak şube bulunamadı.';
    const ro = regionOpen(st, st.regions.expand); if (ro !== true) return ro;
    if (secRegCount(st, sec) >= MAX_BRANCHES) return REG[st.regions.expand].name + ' bölgesinde bu sektörden en fazla ' + MAX_BRANCHES + ' şube olabilir. Pazarlar\'dan yeni bir bölge seç.';
    const c = openCost(st, sec);
    if (st.cash < c) return 'Yeterli nakit yok.';
    const b = newBranch(st, sec, c, null, copyFrom);
    log(st, s.icon + ' Yeni ' + s.name + ' şubesi açıldı: #' + b.id + ' · ' + autoTxt(AUTO_KEYS.map(k => b[k])) + ' (' + newBranch.why + ').', 'open');
    return true;
  },
  upgrade(st, id) {
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    if (b.lvl >= MAX_LEVEL) return 'Şube en üst seviyede.';
    const c = upgradeCost(st, b); if (st.cash < c) return 'Yeterli nakit yok.';
    st.cash -= c; b.invested += c; b.lvl++;
    return true;
  },
  stock(st, id, days) {
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    days = STOCK_DAYS.includes(days) ? days : 5;
    const want = Math.max(0, stockDaily(b) * days - b.stock);
    if (want < 1e-6) return 'Stok zaten ' + days + ' günlük.';
    const q = buyStockQty(st, b, want, stockFloor(st, b)); // v25: kârlı şubede tedarikçi vadesi
    if (q > 0) b.lowWarn = false;
    return q > 0 ? true : 'Stok alacak nakit yok' + (branchProfitable(b) ? ' ve tedarikçi vadesi dolu.' : '. Şube zarar ettiği için tedarikçi vade vermiyor.');
  },
  // v9: toplu stok siparişi. Sektördeki (sec yoksa tüm) elle stoklanan şubeleri hedef güne tamamlar; nakit yetmezse eşit oranda dağıtır.
  stockAll(st, sec, days) {
    days = STOCK_DAYS.includes(days) ? days : 5;
    const plan = stockAllPlan(st, sec, days);
    if (!plan.items.length) return 'Elle stoklanan ve eksiği olan şube yok.';
    // v25: kârlı şubeler tedarikçi vadesiyle (kasa eksiye düşse de) alır; zarar edenler yalnızca nakitle
    const floor = plan.items.some(it => branchProfitable(it.b)) ? supplierFloor(st) : 0;
    if (st.cash - floor <= 0) return 'Stok alacak nakit yok' + (floor < 0 ? ' ve tedarikçi vadesi dolu.' : '.');
    const c0 = st.cash, f = Math.min(1, (st.cash - floor) / plan.cost);
    for (const it of plan.items) { buyStockQty(st, it.b, it.q * f, branchProfitable(it.b) ? floor : 0); it.b.lowWarn = false; }
    const spent = c0 - st.cash; if (spent <= 0) return 'Stok alacak nakit yok.';
    log(st, '📦 Toplu stok siparişi: ' + plan.items.length + ' şube, ' + days + ' günlük, ' + money(spent) + (f < 1 ? ' (nakit ve vade yettiği kadar %' + Math.round(f * 100) + ')' : '') + (st.cash < 0 ? '. Bir kısmı tedarikçi vadesiyle: kasa eksiye düştü, 10 günde artıya dönmeli' : '') + '.', st.cash < 0 ? 'bad' : '');
    return true;
  },
  price(st, id, dir) {
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    if (b.autoPrice) return 'Fiyatı müdür ayarlıyor. Önce otomatik fiyatı kapat.';
    const P0 = basePrice(st, b.sec);
    b.price = Math.max(P0 * 0.4, Math.min(P0 * 3, b.price * (dir > 0 ? 1.05 : 1 / 1.05)));
    return true;
  },
  staff(st, id, dir) {
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    if (b.autoStaff) return 'Ekibi müdür ayarlıyor. Önce otomatik kadroyu kapat.';
    if (dir > 0 && b.cashiers >= maxCashiers(b)) return 'Bu seviyede en fazla ' + maxCashiers(b) + ' satış ekibi olur. Şubeyi yükselt.';
    if (dir < 0 && b.cashiers <= 0) return 'Ekip zaten yok.';
    b.cashiers += dir > 0 ? 1 : -1;
    return true;
  },
  toggle(st, id, key) {
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    if (!['autoStock', 'autoPrice', 'autoStaff'].includes(key)) return 'Geçersiz ayar.';
    b[key] = !b[key];
    if (key === 'autoStaff' && b[key] && b.cashiers < 1) b.cashiers = 1;
    modeCheck(st, b.sec); // v24: bu şube sektör seviyesinden ayrıldıysa etiket "Karma" olur; diğer şubeler değişmez
    return true;
  },
  setTpl(st, sec, fromId) { // v24: sektörün yeni şube ayarı (null: kaldır, holding varsayılanına döner)
    const sc = st.sectors[sec]; if (!sc) return 'Geçersiz sektör.';
    if (fromId == null) { sc.tpl = null; return true; }
    const b = st.branches.find(x => x.id === fromId); if (!b || b.sec !== sec) return 'Şube bulunamadı.';
    sc.tpl = AUTO_KEYS.map(k => !!b[k]); sc.mode = null;
    log(st, SEC[sec].icon + ' ' + SEC[sec].name + ' sektöründe yeni şubeler #' + b.id + ' gibi açılacak: ' + autoTxt(sc.tpl) + '.');
    return true;
  },
  mech(st, id) { // sektöre özgü canlı göstergenin eylemi (müdavim günü, reyon tazeleme, araç takası, filo bakımı)
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    const r = mechDo(st, b); if (r === true) log(st, MECH[b.sec].act.label + ' (#' + b.id + ').', 'good');
    return r;
  },
  setLever(st, sec, id, i) { // v24 (Aşama D): sektöre özgü strateji kolu
    const L = (SEC_LEVERS[sec] || []).find(x => x.id === id); if (!L || !L.opts[i]) return 'Geçersiz seçim.';
    const sc = st.sectors[sec]; if (!sc.lv) sc.lv = {};
    if (leverOf(st, sec, L) === L.opts[i]) return true;
    const fee = leverFee(st, sec); if (st.cash < fee) return 'Geçiş için nakit yok (' + money(fee) + ').';
    if (fee > 0) xItem(st, -fee, 'lever');
    sc.lv[id] = i; lvVer++; syncLvCap(st, sec);
    log(st, SEC[sec].icon + ' ' + SEC[sec].name + ' · ' + L.name + ': ' + L.opts[i].name + '. ' + L.opts[i].txt + (fee > 0 ? ' (geçiş ' + money(fee) + ')' : ''), '');
    return true;
  },
  muteAlert(st, key) { // v24: uyarıyı 10 gün sustur; aynı şubelerde sorun sürerse 10 gün sonra yeniden görünür
    if (typeof key !== 'string' || !key) return 'Geçersiz uyarı.';
    const m = st.alertMute || (st.alertMute = {});
    for (const k in m) if (m[k] <= st.day) delete m[k];
    m[key] = st.day + ALERT_MUTE_DAYS;
    return true;
  },
  setMode(st, sec, mode) { // v10: sektörün yönetim seviyesi
    const M = MODE[mode]; if (!M || !SEC[sec]) return 'Geçersiz seviye.';
    st.sectors[sec].mode = mode; st.sectors[sec].tpl = null;
    for (const b of st.branches) if (b.sec === sec) { [b.autoStock, b.autoPrice, b.autoStaff] = M.set; if (b.autoStaff && b.cashiers < 1) b.cashiers = 1; }
    return true;
  },
  setStrat(st, sec, id) { // v25: müdür stratejisi (sektördeki bütün müdürler ve Yardımcı öneri uygular)
    if (!SEC[sec] || !STRAT[id]) return 'Geçersiz strateji.';
    if (stratOf(st, sec) === id) return true;
    st.sectors[sec].strat = id;
    log(st, STRAT[id].icon + ' ' + SEC[sec].name + ' müdürleri artık "' + STRAT[id].name + '" stratejisini uyguluyor.', '');
    return true;
  },
  setMgrTier(st, sec, t) {
    if (!SEC[sec] || !MGR_TIERS[t]) return 'Geçersiz kademe.';
    if (st.sectors[sec].mgr === t) return true;
    const fee = mgrHireFee(st, sec, t); if (st.cash < fee) return 'İşe alım bedeli için nakit yok (' + money(fee) + ').';
    xItem(st, -fee, 'hire'); st.sectors[sec].mgr = t;
    log(st, MGR_TIERS[t].icon + ' ' + SEC[sec].name + ' müdürleri artık ' + MGR_TIERS[t].name + ' kademesinde' + (fee ? ' (işe alım ' + money(fee) + ')' : '') + '.', '');
    return true;
  },
  applyTip(st, id) { // v10: Yardımcı mod önerisi
    const b = st.branches.find(x => x.id === id); if (!b) return 'Şube yok.';
    const plan = tipPlan(st, b); b.price = plan.p; b.cashiers = plan.n;
    return true;
  },
  setAll(st, key, on, sec) { // tüm şubelerde (ya da bir sektörde) bir otomasyonu aç/kapat
    if (!['autoStock', 'autoPrice', 'autoStaff'].includes(key)) return 'Geçersiz ayar.';
    for (const b of st.branches) if (!sec || b.sec === sec) { b[key] = !!on; if (key === 'autoStaff' && on && b.cashiers < 1) b.cashiers = 1; }
    for (const s of SECTORS) if (!sec || s.id === sec) modeCheck(st, s.id);
    return true;
  },
  setDefault(st, key, on) {
    if (!(key in st.settings)) return 'Geçersiz ayar.';
    st.settings[key] = !!on;
    if (key === 'autoDecide') st.autoPolicies.crisis = on ? 'safe' : 'manual';
    return true;
  },
  director(st, sec) {
    const sc = st.sectors[sec];
    if (!sc.entered) return 'Önce sektöre gir.';
    sc.director = !sc.director;
    log(st, SEC[sec].icon + ' ' + SEC[sec].name + ' direktörü ' + (sc.director ? 'göreve başladı.' : 'görevden alındı.'));
    return true;
  },
  campaign(st, sec) {
    const sc = st.sectors[sec];
    if (!sc.entered) return 'Önce sektöre gir.';
    if (sc.campaign > 0) return 'Kampanya zaten sürüyor.';
    const c = campaignCost(st, sec); if (st.cash < c) return 'Yeterli nakit yok.';
    xItem(st, -c, 'ads'); sc.campaign = 10;
    log(st, SEC[sec].icon + ' ' + SEC[sec].name + ' reklam kampanyası başladı: 10 gün boyunca talep %35 fazla.');
    return true;
  },
  sell(st, id) {
    const i = st.branches.findIndex(x => x.id === id); if (i < 0) return 'Şube yok.';
    const b = st.branches[i];
    st.cash += b.invested * 0.5 + b.stock * unitCost(st, b.sec) * 0.5;
    st.branches.splice(i, 1);
    if (!st.branches.some(x => x.sec === b.sec)) { st.sectors[b.sec].entered = false; st.sectors[b.sec].director = false; }
    log(st, SEC[b.sec].icon + ' #' + b.id + ' şubesi satıldı.', 'bad');
    refreshSynergy(st);
    return true;
  },
  decide(st, idx) { return resolveCard(st, idx, ''); },
  loan(st, amount, term, variable) {
    const starter = !bankOpen(st);
    if (starter) {
      if (st.loans.length) return 'Esnaf kredisini kapatmadan yenisini çekemezsin. Banka & Kredi ' + RANKS[BANK_RANK][1] + ' rütbesinde açılır.';
      if (Math.floor(amount) > starterLoan(st)) return 'Esnaf kredisi en fazla ' + money(STARTER_LOAN) + '. Daha büyük krediler ' + RANKS[BANK_RANK][1] + ' rütbesinde açılır.';
      term = STARTER_TERM; variable = false;
    }
    const t = LOAN_TERMS[term]; if (!t) return 'Geçersiz vade.';
    if (st.loans.length >= 3) return 'Aynı anda en fazla 3 kredi kullanabilirsin.';
    amount = Math.floor(amount);
    if (!(amount >= 10e3)) return 'Kredi tutarı çok düşük.';
    if (!starter && amount > loanLimit(st) + 1) return 'Kredi limitini aşıyor.';
    if (!starter && st.cov >= COV_WARN) return '🏦 Banka yeni kredi vermiyor: kârın mevcut taksitleri karşılamıyor.';
    const Q = loanQuote(st, amount, term, variable), rate = Q.rate, total = Q.total;
    st.loans.push({ id: st.loanSeq++, amount, left: total, daily: total / t.days, days: t.days, missed: 0, day: st.day, p: amount, r: rate,
      v: !!variable, r0: variable ? rate / (rateIdx(st) * crisisMul(st, 'rate')) : undefined });
    st.cash += amount; st.stats.loans++;
    log(st, '🏦 ' + money(amount) + ' kredi çektin. ' + t.days + ' gün boyunca günlük ' + money(total / t.days) + ' taksit; toplam geri ödeme ' + money(total) + ' (faiz ' + money(total - amount) + ')' + (isFinite(Q.share) ? ', taksit günlük kârının %' + Math.round(Q.share * 100) + '\'i' : '') + '.', 'loan');
    return true;
  },
  repay(st, id) {
    const l = st.loans.find(x => x.id === id); if (!l) return 'Kredi yok.';
    const pay = loanPayoff(l), fee = pay - loanPrin(l);
    if (st.cash < pay) return 'Kalan anaparayı kapatacak nakit yok (' + money(pay) + ').';
    st.cash -= pay; st.loans = st.loans.filter(x => x !== l);
    xBook(st, -fee, 'loanFee'); // komisyon gider yazılır (anapara bilançodan düştü)
    log(st, '🏦 Kredi erken kapatıldı: kalan anapara ve %' + Math.round(LOAN_EARLY_FEE * 100) + ' komisyon ödendi (' + money(pay) + '), kalan faizden kurtuldun.', 'good');
    return true;
  },
  stockBuy(st, id, amount) {
    const x = STK[id]; if (!x) return 'Bilinmeyen hisse.';
    amount = Math.min(amount, st.cash);
    if (!(amount >= 1000)) return 'Hisse almak için en az ₺1.000 gerekir.';
    const q = amount * (1 - STOCK_FEE) / st.mkt.p[id];
    const h = st.port[id] || (st.port[id] = { q: 0, cost: 0 });
    h.q += q; h.cost += amount; st.cash -= amount;
    return true;
  },
  stockSell(st, id, frac) {
    const h = st.port[id]; if (!h || h.q <= 0) return 'Bu hisseden yok.';
    frac = Math.max(0, Math.min(1, frac || 1));
    const q = frac >= 0.999 ? h.q : h.q * frac;
    const get = q * st.mkt.p[id] * (1 - STOCK_FEE);
    h.cost *= 1 - q / h.q; h.q -= q; st.cash += get;
    if (h.q < 1e-9) delete st.port[id];
    return true;
  },
  buyProp(st, type, price) {
    const P = PROP[type]; if (!P) return 'Bilinmeyen mülk.';
    if (curRank(st) < P.rank) return P.name + ' ' + RANKS[P.rank][1] + ' rütbesinde açılır.';
    if (st.props.filter(x => x.type === type).length >= PROP_MAX) return 'Bu türden en fazla ' + PROP_MAX + ' mülk alabilirsin.';
    const c = price || propPrice(st, type); if (st.cash < c) return 'Yeterli nakit yok.';
    const x = { id: st.loanSeq++, type, v: c, paid: c, day: st.day, reg: st.regions.expand || 'mahalle', vacant: 0 };
    st.cash -= c; st.props.push(x);
    log(st, P.icon + ' ' + P.name + ' satın alındı (' + (REG[x.reg] || REG.mahalle).name + '). Günlük net kira ' + money(propNet(st, x)) + '.', 'deal');
    return true;
  },
  sellProp(st, id) {
    const x = st.props.find(p => p.id === id); if (!x) return 'Mülk yok.';
    const got = x.v * propSellMul(st, x);
    st.cash += got; st.props = st.props.filter(p => p !== x);
    log(st, PROP[x.type].icon + ' ' + PROP[x.type].name + ' satıldı: ' + money(got), '');
    return true;
  },
  // ---- v15: kişisel gayrimenkul (yalnızca kişisel servetle; şirket kasası kullanılamaz) ----
  buyHome(st, id, mort) {
    const H = HOMEM[id]; if (!H) return 'Bilinmeyen mülk.';
    if (st.homes.some(x => x.id === id)) return 'Bu mülk zaten senin.';
    const price = H.price * st.priceMul, down = mort ? price * MORT_DOWN : price;
    if (st.personalWealth < down) return 'Kişisel servetin yetmiyor (' + money(down) + ' gerekli). Şirket kasası kişisel mülke harcanamaz; Yönetim Kurulundan maaş ya da temettü al.';
    st.personalWealth -= down;
    const debt = mort ? { left: (price - down) * (1 + MORT_RATE), daily: (price - down) * (1 + MORT_RATE) / MORT_DAYS, missed: 0 } : null;
    st.homes.push({ id, v: price, day: st.day, debt });
    log(st, H.icon + ' ' + H.name + ' kişisel servetine katıldı' + (mort ? ' (konut kredisi: ' + MORT_DAYS + ' gün boyunca günde ' + money(debt.daily) + ', kişisel servetten).' : '.'), 'lux');
    return true;
  },
  sellHome(st, id) {
    const h = st.homes.find(x => x.id === id); if (!h) return 'Bu mülk senin değil.';
    const get = h.v * HOME_SELL - (h.debt ? h.debt.left : 0);
    st.personalWealth += get; st.homes = st.homes.filter(x => x !== h);
    log(st, HOMEM[id].icon + ' ' + HOMEM[id].name + ' satıldı' + (h.debt ? ', kalan konut kredisi kapatıldı' : '') + ': kişisel servete ' + money(get) + '.', '');
    return true;
  },
  payHome(st, id) {
    const h = st.homes.find(x => x.id === id); if (!h || !h.debt) return 'Bu mülkte kredi yok.';
    if (st.personalWealth < h.debt.left) return 'Kişisel servetin krediyi kapatmaya yetmiyor (' + money(h.debt.left) + ').';
    st.personalWealth -= h.debt.left; h.debt = null;
    log(st, '🏦 ' + HOMEM[id].name + ' konut kredisi erken kapatıldı.', 'good');
    return true;
  },
  buyLux(st, id) { // Başkanlık Koleksiyonu yalnızca Kişisel Servetle alınır
    const L = LUXM[id]; if (!L) return 'Bilinmeyen varlık.';
    if (st.lux.some(x => x.id === id)) return 'Bu varlık zaten koleksiyonunda.';
    if (st.personalWealth < L.price) return 'Kişisel servetin yetmiyor. Koleksiyon şirket kasasıyla alınamaz; Yönetim Kurulundan maaş ya da temettü al.';
    st.personalWealth -= L.price; st.lux.push({ id, day: st.day }); addRep(st, L.rep);
    log(st, L.icon + ' ' + L.name + ' koleksiyonuna katıldı! Yeni unvan: ' + L.title + ' (⭐ +' + L.rep + ')', 'lux');
    return true;
  },
  buyRival(st, id, price) {
    if (curRank(st) < MA_RANK) return 'Rakip satın alma ' + RANKS[MA_RANK][1] + ' rütbesinde açılır.';
    const r = st.rivals.find(x => x.id === id); if (!r) return 'Bu işletme artık satılık değil.';
    if (price) r.price = price;
    if (st.cash < r.price) return 'Yeterli nakit yok.';
    const have = secRegCount(st, r.sec);
    if (have + r.n > MAX_BRANCHES) return REG[st.regions.expand].name + ' bölgesinde bu sektörde ' + (MAX_BRANCHES - have) + ' boş şube yeri var, işletmenin ' + r.n + ' şubesi var.';
    st.sectors[r.sec].entered = true;
    for (let i = 0; i < r.n; i++) {
      const b = newBranch(st, r.sec, r.price / r.n);
      b.born = null; b.lvl = r.lvl; b.pop = r.pop; b.cashiers = Math.min(maxCashiers(b), 1 + r.lvl); b.stock = SEC[r.sec].D * lvlMul(r.lvl) * 4;
    }
    st.rivals = st.rivals.filter(x => x !== r);
    addRep(st, 3); st.stats.deals++;
    log(st, '🤝 ' + r.name + ' satın alındı ve bünyeye katıldı: +' + r.n + ' ' + SEC[r.sec].name + ' şubesi.', 'deal');
    refreshSynergy(st);
    return true;
  },
  // ---- v21: rakip holdinglerde hisse, ortaklık ve devralma ----
  holdBuy(st, id) {
    if (curRank(st) < MA_RANK) return 'Holding hissesi ' + RANKS[MA_RANK][1] + ' rütbesinde alınabilir.';
    const h = st.holdings.find(x => x.id === id && !x.gone); if (!h) return 'Bu holding artık yok.';
    if (h.stake + HOLD_STEP > HOLD_STAKE_MAX + 1e-9) return 'Borsadan en fazla %' + Math.round(HOLD_STAKE_MAX * 100) + ' toplanabilir. Kontrol için devralma teklifi ver.';
    const c = stakePrice(h, HOLD_STEP); if (st.cash < c) return 'Yeterli nakit yok: %' + HOLD_STEP * 100 + ' hisse ' + money(c) + '.';
    const pill = h.style === 'agresif' && h.stake < 0.25 && h.stake + HOLD_STEP >= 0.25;
    st.cash -= c; h.cost += c; h.stake = Math.round((h.stake + HOLD_STEP) * 100) / 100;
    log(st, '📈 ' + h.icon + ' ' + h.name + ' hissesinin %' + HOLD_STEP * 100 + '\'unu aldın (' + money(c) + '). Payın %' + Math.round(h.stake * 100) + '.' + (pill ? ' CEO ' + h.ceo + ' zehir hapı uyguladı: yeni hisseler %25 daha pahalı.' : h.style === 'temkinli' && h.stake >= HOLD_PACT_MIN ? ' ' + h.ceo + ' ortaklığa sıcak bakıyor.' : ''), 'deal');
    if (pill) pushNews(st, '🧪 ' + h.name + ' düşmanca hisse toplamaya karşı zehir hapı uyguladı');
    st.stats.stakes = (st.stats.stakes || 0) + 1;
    return true;
  },
  holdSell(st, id) {
    const h = st.holdings.find(x => x.id === id && !x.gone); if (!h || h.stake < HOLD_STEP - 1e-9) return 'Satılacak hisse yok.';
    const f = HOLD_STEP, get = f * holdVal(h) * 0.95, part = f / h.stake;
    st.cash += get; h.cost *= 1 - part; h.stake = Math.round((h.stake - f) * 100) / 100;
    if (h.pact && h.stake < HOLD_PACT_MIN - 1e-9) { h.pact = false; log(st, '🤝 Payın %' + HOLD_PACT_MIN * 100 + '\'nin altına indi: ' + h.name + ' ortaklığı sona erdi.', 'bad'); }
    log(st, '📉 ' + h.icon + ' ' + h.name + ' hissesinin %' + f * 100 + '\'unu sattın (+' + money(get) + ').', '');
    return true;
  },
  holdPact(st, id) {
    const h = st.holdings.find(x => x.id === id && !x.gone); if (!h) return 'Bu holding artık yok.';
    if (h.pact) { h.pact = false; log(st, '🤝 ' + h.name + ' ile ortaklığı bitirdin.', ''); return true; }
    if (h.stake < HOLD_PACT_MIN - 1e-9) return 'Ortaklık için en az %' + HOLD_PACT_MIN * 100 + ' hisse gerekir.';
    const ok = h.style === 'temkinli' || (h.style === 'firsatci' && companyValue(st) >= h.nw * 0.5) || (h.style === 'agresif' && h.stake >= 0.35 - 1e-9);
    if (!ok) return h.style === 'agresif' ? h.ceo + ' ortaklığı reddetti: en az %35 hisse olmadan masaya oturmaz.' : h.ceo + ' ortaklığı reddetti: şirket değerin onun yarısına ulaşmadan ilgilenmiyor.';
    h.pact = true;
    st.mods = st.mods.filter(m => m.hold !== h.id); // süren fiyat savaşı biter
    log(st, '🤝 ' + h.icon + ' ' + h.name + ' ile stratejik ortaklık kuruldu: fiyat savaşı yok, ortak sektörlerde (' + h.secs.map(k => SEC[k].icon).join(' ') + ') talebin %6 artar, hisse primi düşer.', 'good');
    pushNews(st, '🤝 ' + h.name + ' ile stratejik ortaklık');
    return true;
  },
  holdTake(st, id) { return holdAbsorb(st, id, 'cash'); },
  // v22: hisse takasıyla birleşme (halka açık şirket yeni hisse basar, nakit çıkmaz)
  holdMerge(st, id) { return holdAbsorb(st, id, 'shares'); },
  // ---- v22: yöneticiler, halka arz ----
  bonusC(st, id) {
    const C = CSU[id], e = execOf(st, id), l = csl(st, id); if (!C || !l || !e) return 'Koltuk boş.';
    const c = csWage(l) * EXEC_BONUS_DAYS; if (st.cash < c) return 'Prim için ' + money(c) + ' gerekir.';
    xItem(st, -c, 'prim'); e.loy = Math.min(100, e.loy + 20); e.warned = false;
    log(st, '🎁 ' + C.name + ' ' + e.name + '\'e ' + money(c) + ' prim verildi: sadakat ' + e.loy + '.', 'good');
    return true;
  },
  // ---- v23: Kriz Masası ----
  pressAct(st, i) {
    const o = st.press && st.press.open; if (!o) return 'Açık bir kriz yok.';
    i = +i; const ok = pressAvail(st, o, i); if (ok !== true) return ok;
    return pressResolve(st, i, '');
  },
  ipo(st, f) {
    const ok = ipoCheck(st); if (ok !== true) return ok;
    if (!IPO_FLOATS.includes(f)) return 'Geçersiz halka arz oranı.';
    const val = marketValue(st), price = val / IPO_SHARES * IPO_DISC, total = IPO_SHARES / (1 - f), pub = total * f, get = pub * price * (1 - IPO_FEE);
    st.cash += get;
    st.ipo = { day: st.day, total, pub, price, sent: IPO_DISC, conf: 55, h: [Math.round(price * 100) / 100], raised: get, div: 0 };
    addRep(st, 5); st.stats.ipo = st.day;
    log(st, '🔔 Gong çaldı! Holdingin %' + f * 100 + '\'i halka arz edildi: hisse ' + money(price) + ', piyasa değeri ' + money(price * total) + '. Kasaya ' + money(get) + ' girdi (%' + IPO_FEE * 100 + ' aracı kurum payı düşüldü). Kârın artık %' + Math.round(f * 100) + ' oranında halka açık ortaklarına ait.', 'lux');
    pushNews(st, '🔔 Senin holdingin borsada işlem görmeye başladı');
    return true;
  },
  ipoIssue(st) { // ikincil arz: %10 yeni hisse
    const I = st.ipo; if (!I) return 'Önce halka arz et.';
    const q = I.total * 0.1; if (1 - (I.pub + q) / (I.total + q) < IPO_CONTROL) return 'Kontrolü kaybetmemek için payın %' + IPO_CONTROL * 100 + '\'in altına inemez.';
    const get = q * I.price * 0.95 * (1 - IPO_FEE);
    I.pub += q; I.total += q; I.conf = Math.max(0, I.conf - 5); st.cash += get;
    log(st, '📄 İkincil arz: yeni hisselerle kasaya ' + money(get) + ' girdi. Payın %' + Math.round(ownShare(st) * 100) + '\'e indi, yatırımcı güveni −5.', '');
    return true;
  },
  ipoBuyback(st) { // geri alım: %1 hisse geri alınıp iptal edilir
    const I = st.ipo; if (!I) return 'Şirketin halka açık değil.';
    const q = Math.min(I.pub, I.total * 0.01); if (q < 1) return 'Geri alınacak halka açık hisse yok.';
    const c = q * I.price * 1.02; if (st.cash < c) return 'Geri alım için ' + money(c) + ' gerekir.';
    st.cash -= c; I.pub -= q; I.total -= q; I.conf = Math.min(100, I.conf + 3);
    log(st, '🔁 Hisse geri alımı: ' + money(c) + ' ile hisselerin %1\'i geri alınıp iptal edildi. Payın %' + Math.round(ownShare(st) * 100) + ', yatırımcı güveni +3.', 'good');
    return true;
  },
  // ---- v4: toplu işlemler ----
  upgradeAll(st, sec) {
    if (!st.sectors[sec] || !st.sectors[sec].entered) return 'Önce sektöre gir.';
    const pl = upgradeAllPlan(st, sec);
    if (!pl.n) return 'Yükseltilecek şube yok, hepsi en üst seviyede.';
    if (st.cash < pl.cost) return 'Toplu yükseltme için ' + money(pl.cost) + ' gerekir.';
    for (const b of st.branches) if (b.sec === sec && b.lvl < MAX_LEVEL) { const c = upgradeCost(st, b); st.cash -= c; b.invested += c; b.lvl++; }
    log(st, SEC[sec].icon + ' ' + pl.n + ' ' + SEC[sec].name + ' şubesi tek seferde yükseltildi (' + money(pl.cost) + ').', 'good');
    return true;
  },
  fillStaff(st, sec) {
    if (!st.sectors[sec] || !st.sectors[sec].entered) return 'Önce sektöre gir.';
    const pl = staffPlan(st, sec);
    if (!pl.n) return 'Bu sektörde eksik kadro yok.';
    if (st.cash < pl.fee) return 'İşe alım bedeli için ' + money(pl.fee) + ' gerekir.';
    xItem(st, -pl.fee, 'hire');
    for (const b of st.branches) if (b.sec === sec) { b.autoStock = b.autoPrice = b.autoStaff = true; if (b.cashiers < 1) b.cashiers = 1; }
    if (pl.dir) st.sectors[sec].director = true;
    log(st, SEC[sec].icon + ' ' + SEC[sec].name + ': ' + [pl.stock && pl.stock + ' stok sorumlusu', pl.mgr && pl.mgr + ' müdür', pl.dir && '1 sektör direktörü'].filter(Boolean).join(', ') + ' işe alındı (+' + money(pl.wage) + '/gün).', 'good');
    return true;
  },
  setOrder(st, id, kind, val) {
    if (!STK[id] || !['tp', 'sl'].includes(kind)) return 'Geçersiz emir.';
    const steps = kind === 'tp' ? TP_STEPS : SL_STEPS;
    if (!steps.includes(val)) return 'Geçersiz oran.';
    const o = st.autoPolicies.orders[id] || (st.autoPolicies.orders[id] = { tp: 0, sl: 0 });
    o[kind] = val;
    if (!o.tp && !o.sl) delete st.autoPolicies.orders[id];
    return true;
  },
  setPolicy(st, id) {
    if (!POLICIES.some(x => x.id === id)) return 'Geçersiz politika.';
    st.autoPolicies.crisis = id; st.settings.autoDecide = id === 'safe';
    return true;
  },
  // ---- v4: Yönetim Kurulu ----
  setSalary(st, tier) {
    if (!(tier >= 0 && tier < SALARY_TIERS.length)) return 'Geçersiz maaş.';
    if (tier > 0 && st.restructuringDays > 0) return '⚖️ Kayyum sürecinde Başkan maaşı bağlanamaz.';
    st.board.tier = tier;
    st.board.salary = tier ? Math.max(30e3, SALARY_TIERS[tier] * Math.max(0, profit30(st))) : 0;
    log(st, tier ? '👔 Aylık Başkan maaşı ' + money(st.board.salary) + ' olarak bağlandı.' : '👔 Başkan maaşı kesildi.', '');
    return true;
  },
  dividend(st, frac) {
    const pool = divPool(st);
    const amt = Math.floor(pool * Math.max(0, Math.min(1, frac)));
    if (amt < 1000) return 'Dağıtılabilir kâr yok. Temettü son 30 günün kârından dağıtılır.';
    const p30 = Math.max(1, profit30(st));
    const own = ownShare(st); // v22: halka açıksa temettünün bir kısmı ortaklara gider
    st.cash -= amt; st.personalWealth += amt * own * (1 - DIV_WITHHOLD); if (st.ipo) st.ipo.div += amt / Math.max(1, companyValue(st)) * 100;
    st.board.divRecent += amt; st.board.divPaid += amt;
    const ratio = st.board.divRecent / p30;
    let warn = '';
    if (ratio > DIV_SAFE) { addRep(st, -Math.min(12, (ratio - DIV_SAFE) * 24)); warn = ' Yatırımcılar şirketin kanını çektiğini düşünüyor (⭐ düştü).'; }
    if (ratio > DIV_GREEDY && !st.mods.some(m => m.name === 'Yatırımcı kaygısı')) { st.mods.push({ name: 'Yatırımcı kaygısı', secs: null, demand: 0.9, days: 20 }); warn += ' Büyüme yavaşladı: talep −%10 (20 gün).'; }
    log(st, '💸 ' + money(amt) + ' temettü dağıtıldı' + (own < 1 ? ' (%' + Math.round(own * 100) + '\'i senin payın, kalanı halka açık ortaklara)' : '') + ', %' + DIV_WITHHOLD * 100 + ' stopaj sonrası ' + money(amt * own * (1 - DIV_WITHHOLD)) + ' kişisel servetine geçti.' + warn, warn ? 'bad' : 'good');
    return true;
  },
  inject(st, frac) { // sermaye artırımı: kişisel servetten şirket kasasına
    const amt = Math.floor(st.personalWealth * Math.max(0, Math.min(1, frac)));
    if (amt < 1000) return 'Aktaracak kişisel servet yok.';
    st.personalWealth -= amt; st.cash += amt;
    log(st, '🏦 Sermaye artırımı: kişisel servetinden ' + money(amt) + ' şirket kasasına aktarıldı.', 'good');
    return true;
  },
  // ---- v4: Merkez Ofis (C-Level) ----
  hireC(st, id) {
    const C = CSU[id]; if (!C) return 'Bilinmeyen koltuk.';
    if (curRank(st) < CSUITE_RANK) return 'Merkez Ofis ' + RANKS[CSUITE_RANK][1] + ' rütbesinde açılır.';
    const l = csl(st, id); if (l >= CS_MAX) return C.name + ' en üst seviyede.';
    const e = execOf(st, id), c = csCost(l) * (e && e.promo ? EXEC_PROMO_DISC : 1); if (st.cash < c) return 'Yeterli nakit yok.';
    st.cash -= c; st.cSuite[id] = l + 1;
    if (!st.execs) st.execs = {};
    if (!e) st.execs[id] = execNew(st, id); else Object.assign(e, { promo: false, since: st.day, loy: Math.min(100, e.loy + 5) });
    log(st, C.icon + ' ' + C.name + ' ' + (l ? (l + 1) + '. seviyeye terfi etti.' : 'koltuğuna atama yapıldı.') + ' ' + C.desc(l + 1) + '.', 'good');
    return true;
  },
  transferC(st, id) {
    const C = CSU[id]; if (!C) return 'Bilinmeyen koltuk.';
    if (curRank(st) < CSUITE_RANK) return 'Merkez Ofis ' + RANKS[CSUITE_RANK][1] + ' rütbesinde açılır.';
    if (csl(st, id) >= CS_TRANSFER_LVL) return 'Koltukta zaten deneyimli biri var.';
    const c = csTransferCost(st, id); if (st.cash < c) return 'Transfer bedeli için ' + money(c) + ' gerekir.';
    st.cash -= c; st.cSuite[id] = CS_TRANSFER_LVL; addRep(st, 2);
    if (!st.execs) st.execs = {}; st.execs[id] = execNew(st, id, 60); // yıldız: deneyimli ama sadakati düşük başlar
    log(st, '🔁 Rakip holdingden yıldız ' + C.title + ' transfer edildi (' + CS_TRANSFER_LVL + '. seviye).', 'deal');
    return true;
  },
  fireC(st, id) {
    const C = CSU[id]; if (!C || !csl(st, id)) return 'Koltuk zaten boş.';
    const sev = csWage(csl(st, id)) * EXEC_SEV_DAYS; // v22: tazminat
    xItem(st, -sev, 'tazminat'); st.cSuite[id] = 0; if (st.execs) delete st.execs[id];
    log(st, C.icon + ' ' + C.name + ' görevden alındı (' + EXEC_SEV_DAYS + ' günlük maaş tazminat: ' + money(sev) + ').', '');
    return true;
  },
  // ---- v5: bölge ve ihale ----
  setRegion(st, id) {
    const ro = regionOpen(st, id); if (ro !== true) return ro;
    st.regions.expand = id;
    log(st, REG[id].icon + ' Yeni şubeler artık ' + REG[id].name + ' pazarında açılacak.', '');
    return true;
  },
  bidTender(st, id, margin, fast) {
    const t = st.activeTenders.find(x => x.id === id); if (!t) return 'Bu ihale kapandı.';
    margin = Math.round(+margin * 100) / 100;
    if (!(margin >= BID_MIN && margin <= BID_MAX)) return 'Kâr marjı %' + BID_MIN * 100 + ' ile %' + BID_MAX * 100 + ' arasında olmalı.';
    if (t.bid != null) return 'Bu ihaleye zaten teklif verdin.';
    if (st.branches.filter(b => b.sec === t.sec).length < t.need) return 'Bu ihale için en az ' + t.need + ' ' + SEC[t.sec].name + ' şuben olmalı.';
    if (st.cash < t.deposit) return 'Teminat için ' + money(t.deposit) + ' gerekir.';
    st.cash -= t.deposit; t.bid = margin; t.fast = !!fast;
    log(st, '📜 ' + t.name + ' ihalesine ' + money(t.budget * (1 + margin)) + ' teklif verdin (marj ' + pct(margin) + (fast ? ', hızlı teslim' : '') + ', teminat ' + money(t.deposit) + ').', '');
    return true;
  },
  // ---- v6: kurul hedefi ve uzmanlaşma ----
  acceptGoal(st, id) {
    const G = st.goals; if (G.active) return 'Zaten aktif bir kurul hedefin var.';
    const o = G.offers.find(x => x.id === id); if (!o) return 'Bu teklifin süresi doldu.';
    const K = GOALK[o.k];
    G.active = Object.assign({}, o, K.make(st), { reward: goalReward(st), until: st.day + GOAL_DAYS }); G.offers = [];
    log(st, '🎯 Kurul hedefini kabul ettin: ' + K.text(G.active) + ' (' + GOAL_DAYS + ' gün).', '');
    return true;
  },
  dropGoal(st) {
    if (!st.goals.active) return 'Aktif hedef yok.';
    st.goals.active = null; st.goals.failed++; addRep(st, GOAL_FAIL_REP);
    log(st, '🎯 Kurul hedefinden vazgeçtin. ⭐ ' + GOAL_FAIL_REP + '.', 'bad');
    return true;
  },
  setSpec(st, sec, id) {
    const sc = st.sectors[sec]; if (!sc || !sc.entered) return 'Önce sektöre gir.';
    if (id !== null && !SPECS[id]) return 'Bilinmeyen strateji.';
    if (sc.spec === id) return 'Zaten bu stratejidesin.';
    const mine = st.branches.filter(b => b.sec === sec);
    if (!mine.some(b => b.lvl >= SPEC_LVL)) return 'Uzmanlaşma için bu sektörde en az bir ' + SPEC_LVL + '. seviye şube gerekir.';
    const cost = sc.spec ? specSwitchCost(st, sec) : 0;
    if (st.cash < cost) return 'Strateji değişimi ' + money(cost) + ' tutuyor.';
    st.cash -= cost; sc.spec = id;
    const cap = id ? SPECS[id].cap : 1;
    for (const b of mine) { b.capMul = cap; if (!(b.autoPrice)) b.price = refPrice(st, sec); }
    log(st, (id ? SPECS[id].icon + ' ' + SEC[sec].name + ' sektörü ' + SPECS[id].name + ' stratejisine geçti' : SEC[sec].name + ' standart stratejiye döndü') + (cost ? ' (' + money(cost) + ' dönüşüm).' : '.'), 'good');
    return true;
  },
  // ---- v5: pazarlık masası ----
  negoStart(st, kind, ref) {
    if (st.nego) return 'Zaten bir pazarlık sürüyor.';
    const key = kind + ':' + ref;
    if ((st.negoBlock[key] || 0) > st.day) return 'Satıcı masadan kalktı; ' + (st.negoBlock[key] - st.day) + ' gün teklif veremezsin.';
    let ask, name;
    if (kind === 'prop') {
      const P = PROP[ref]; if (!P) return 'Bilinmeyen mülk.';
      if (curRank(st) < P.rank) return P.name + ' ' + RANKS[P.rank][1] + ' rütbesinde açılır.';
      if (st.props.filter(x => x.type === ref).length >= PROP_MAX) return 'Bu türden en fazla ' + PROP_MAX + ' mülk alabilirsin.';
      ask = propPrice(st, ref); name = P.icon + ' ' + P.name;
    } else if (kind === 'rival') {
      const r = st.rivals.find(x => x.id === ref); if (!r) return 'Bu işletme artık satılık değil.';
      if (curRank(st) < MA_RANK) return 'Rakip satın alma ' + RANKS[MA_RANK][1] + ' rütbesinde açılır.';
      ask = r.price; name = SEC[r.sec].icon + ' ' + r.name;
    } else return 'Geçersiz pazarlık.';
    if (st.cash < ask * (1 - NEGO_FLOOR_MAX)) return 'En yüksek indirimde bile nakdin yetmiyor (' + money(ask * (1 - NEGO_FLOOR_MAX)) + ').';
    // v7: satıcının gizli taban indirimi karakterine, aciliyetine, itibarına, pazarlık geçmişine ve piyasaya bağlı.
    // Aynı ilan için taban hafızada tutulur: masadan kalkıp yeniden oturmak yeni zar atmaz.
    const sp = negoSeller(st, kind, ref);
    st.nego = { kind, ref, name, ask, floor: sp.floor, seller: sp.type, pm: SELLERS[sp.type].pm, urgency: sp.urgency, patience: 100, round: 0, counter: null,
      msg: SELLERS[sp.type].icon + ' ' + SELLERS[sp.type].name + ' satıcı masada. Fiyat ' + money(ask) + '. Karşı teklifini ver.' };
    return true;
  },
  negoOffer(st, disc) {
    const n = st.nego; if (!n) return 'Pazarlık yok.';
    if (!NEGO_OFFERS.includes(disc)) return 'Geçersiz teklif.';
    if (n.round >= NEGO_ROUNDS) return 'Tur hakkın bitti. Son teklifi kabul et ya da masadan kalk.';
    n.round++;
    const price = Math.round(n.ask * (1 - disc));
    if (disc <= n.floor + 1e-9) return negoClose(st, price, '🤝 Anlaştınız! ' + money(n.ask - price) + ' indirim kopardın.');
    n.patience -= (22 + (disc - n.floor) * 320) * (n.pm || 1);
    if (n.patience <= 0) {
      st.negoBlock[n.kind + ':' + n.ref] = st.day + NEGO_BLOCK_DAYS;
      st.negoWalks.push(st.day); if (st.negoWalks.length > 10) st.negoWalks.shift(); // sert pazarlıkçı ünü yayılır
      log(st, '😤 ' + n.name + ' satıcısı sabrını yitirip masadan kalktı. ' + NEGO_BLOCK_DAYS + ' gün teklif veremezsin.', 'bad');
      st.nego = null; return true;
    }
    const cd = Math.max(0.02, n.floor * (0.35 + 0.2 * n.round)); // satıcı her turda biraz daha yaklaşır, tabanını asla aşmaz
    n.counter = Math.round(n.ask * (1 - Math.min(cd, n.floor)));
    n.msg = n.round >= NEGO_ROUNDS ? 'Son sözüm: ' + money(n.counter) + '. Ya kabul et ya kalk.' : '"Olmaz, bu fiyata veremem." Satıcının karşı teklifi: ' + money(n.counter) + '.';
    return true;
  },
  negoAccept(st) {
    const n = st.nego; if (!n || !n.counter) return 'Kabul edilecek bir karşı teklif yok.';
    return negoClose(st, n.counter, '🤝 Satıcının teklifini kabul ettin: ' + money(n.counter) + '.');
  },
  negoLeave(st) { st.nego = null; return true; },
  // ---- v5: batık şirket kurtarma ----
  buyTurn(st, id) {
    if (curRank(st) < MA_RANK) return 'Batık şirket devri ' + RANKS[MA_RANK][1] + ' rütbesinde açılır.';
    const d = st.turnaroundDeals.find(x => x.id === id); if (!d) return 'Bu fırsat kaçtı.';
    const ro = regionOpen(st, st.regions.expand); if (ro !== true) return ro;
    if (secRegCount(st, d.sec) + d.n > MAX_BRANCHES) return REG[st.regions.expand].name + ' bölgesinde bu sektörde yeterli şube yeri yok.';
    if (st.cash < d.price) return 'Yeterli nakit yok.';
    if (d.debt > creditRoom(st) + 1) return 'Banka ' + money(d.debt) + ' borcun devrine onay vermiyor: kalan kredi kapasiten ' + money(creditRoom(st)) + '.';
    st.sectors[d.sec].entered = true;
    const ids = [];
    for (let i = 0; i < d.n; i++) {
      const b = newBranch(st, d.sec, d.price / d.n);
      // batık şirket: kötü yönetim, fazla kadro, dibe vurmuş fiyat ve itibar
      b.born = null; b.lvl = d.lvl; b.pop = 0.45; b.cashiers = maxCashiers(b); b.price = basePrice(st, d.sec) * 0.7; b.stock = SEC[d.sec].D * 2;
      b.autoStock = b.autoPrice = b.autoStaff = false; ids.push(b.id);
    }
    let loanId = null;
    if (d.debt > 0) { const days = 90, left = turnDebtTotal(st, d); loanId = st.loanSeq++; st.loans.push({ id: loanId, amount: d.debt, left, daily: left / days, days, missed: 0, day: st.day, inherited: true, p: d.debt, r: left / Math.max(1, d.debt) - 1 }); }
    st.turnaroundDeals = st.turnaroundDeals.filter(x => x !== d);
    st.turnarounds.push({ id: d.id, name: d.name, sec: d.sec, ids, fair: d.fair, until: st.day + TURN_DAYS, ok: 0, loanId });
    st.stats.deals++;
    if (d.hold) { const h = st.holdings.find(x => x.id === d.hold); if (h) h.nw *= 0.7; st.stats.absorbs = (st.stats.absorbs || 0) + 1; }
    log(st, '🩹 ' + d.name + ' devralındı (' + money(d.price) + ' + ' + money(d.debt) + ' borç). ' + TURN_DAYS + ' gün içinde müdür atayıp kâra geçir!', 'deal');
    refreshSynergy(st);
    return true;
  },
  // ---- v14: krizde isteğe bağlı tasarruf planı: krizin kalanında maaşlar −%15, hizmet düşer (talep −%4), ⭐ −3 ----
  austerity(st) {
    const c = st.crisis;
    if (!c || (c.ph !== 'panic' && c.ph !== 'rec')) return 'Tasarruf planı yalnızca kriz (panik ya da durgunluk) sırasında uygulanabilir.';
    if (c.aus) return 'Bu krizde tasarruf planı zaten uygulandı.';
    const days = c.left + (c.ph === 'panic' ? CRISIS_PH.rec.days : 0) + 1;
    st.mods.push({ name: '🛡️ Tasarruf planı', secs: SECTORS.map(x => x.id), wage: AUSTERITY.wage, demand: AUSTERITY.demand, days });
    c.aus = true; addRep(st, AUSTERITY.rep);
    log(st, '🛡️ Tasarruf planı: ' + (days - 1) + ' gün boyunca maaşlar −%' + Math.round((1 - AUSTERITY.wage) * 100) + ', hizmet zayıfladı (talep −%' + Math.round((1 - AUSTERITY.demand) * 100) + '), ⭐ ' + AUSTERITY.rep + '.', 'bad');
    return true;
  },
  // ---- v4: Mega Projeler ----
  buildMega(st, id) {
    const M = MEGAM[id]; if (!M) return 'Bilinmeyen proje.';
    if (curRank(st) < MEGA_RANK) return 'Mega Projeler ' + RANKS[MEGA_RANK][1] + ' rütbesinde açılır.';
    if (st.megaProjects[id]) return 'Bu proje zaten başladı.';
    const c = M.price * st.priceMul; if (st.cash < c) return 'Yeterli nakit yok.';
    st.cash -= c; st.megaProjects[id] = { left: M.days, day: st.day, paid: c };
    log(st, M.icon + ' ' + M.name + ' inşaatı başladı (' + M.days + ' gün).', 'deal');
    return true;
  },
};
