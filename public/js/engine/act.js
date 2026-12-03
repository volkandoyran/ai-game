'use strict';
// engine/act.js — Pazarlık satıcısı, batık şirket kurtarma, act() ve botRun.

// v7: satıcı profili. Taban = rastgele temel × karakter + aciliyet + itibar − sert pazarlık ünü − sıcak piyasa
function negoSeller(st, kind, ref) {
  const key = kind + ':' + ref, mem = st.negoMem[key];
  let base, type;
  if (mem && mem.until > st.day) { base = mem.base; type = mem.type; }
  else {
    base = 0.04 + rnd(st) * 0.16;
    type = ['aceleci', 'dengeli', 'dengeli', 'inatci'][Math.floor(rnd(st) * 4)];
    st.negoMem[key] = { base, type, until: st.day + NEGO_MEM_DAYS };
  }
  for (const k in st.negoMem) if (st.negoMem[k].until <= st.day) delete st.negoMem[k];
  let urgency = 0.2;
  if (kind === 'rival') { const r = st.rivals.find(x => x.id === ref); if (r) urgency = Math.max(0, Math.min(1, 1 - (r.until - st.day) / 25)); }
  const walks = st.negoWalks.filter(d => st.day - d <= 120).length;
  let heat = 0; if (st.mkt && st.mkt.p) { let s = 0, c = 0; for (const id in st.mkt.p) { s += st.mkt.p[id] / Math.max(1e-9, st.mkt.f[id]); c++; } if (c) heat = Math.max(-0.3, Math.min(0.3, s / c - 1)); }
  const floor = base * SELLERS[type].floor + urgency * 0.06 + (st.rep - 50) / 1000 - Math.min(0.06, walks * 0.015) - heat * 0.1;
  return { type, urgency, walks, heat, floor: Math.max(NEGO_FLOOR_MIN, Math.min(NEGO_FLOOR_MAX + 0.05, floor)) };
}
function negoClose(st, price, text) {
  const n = st.nego;
  const r = n.kind === 'prop' ? ACTIONS.buyProp(st, n.ref, price) : ACTIONS.buyRival(st, n.ref, price);
  if (r !== true) { n.msg = 'Anlaştınız ama ' + r; n.counter = price; return r; }
  st.nego = null; st.stats.negos = (st.stats.negos || 0) + 1;
  log(st, text, 'deal');
  return true;
}
// batık şirket fırsatları ve kurtarma takibi
// v12: kurtarma ölçütleri: müdürlü, kârlı, nakit akışı devralınan borcun taksitini karşılıyor, itibar (verim) toparlandı
function turnCheck(st, t, mine) {
  let p = 0, pop = 0; for (const b of mine) { p += b.last.profit; pop += b.pop; } pop /= Math.max(1, mine.length);
  const loan = t.loanId != null ? st.loans.find(l => l.id === t.loanId) : null, due = loan ? loan.daily : 0;
  return { p, due, popAvg: pop, profit: p > 0, managed: mine.every(b => b.autoPrice || b.autoStaff || st.sectors[b.sec].director), cover: p >= due, pop: pop >= TURN_POP };
}
function turnTick(st) {
  st.turnaroundDeals = st.turnaroundDeals.filter(d => d.until > st.day);
  for (const t of st.turnarounds) {
    const mine = st.branches.filter(b => t.ids.includes(b.id));
    if (!mine.length) { t.failed = true; log(st, '🩹 ' + t.name + ' şubeleri elden çıktı, kurtarma projesi sona erdi.', 'bad'); continue; }
    const chk = turnCheck(st, t, mine);
    t.ok = chk.profit && chk.managed && chk.cover && chk.pop ? t.ok + 1 : 0;
    if (t.ok >= TURN_OK_DAYS) { // başarı: piyasa şirketi yeniden değerler
      t.done = true; st.stats.rescues = (st.stats.rescues || 0) + 1;
      const per = t.fair * 1.5 / mine.length;
      for (const b of mine) { b.invested += per; b.pop = Math.max(b.pop, 1); }
      addRep(st, 5); st.stats.turns = (st.stats.turns || 0) + 1;
      log(st, '🚀 ' + t.name + ' kâra geçti! Şirket yeniden değerlendi: şirket değerine +' + money(t.fair * 1.05) + ', ⭐ +5.', 'lux');
      pushNews(st, '🚀 Batık ' + t.name + ' holdingin elinde kâra geçti');
    } else if (st.day >= t.until) {
      t.failed = true; addRep(st, -5);
      log(st, '🩹 ' + t.name + ' ' + TURN_DAYS + ' günde kâra geçirilemedi. Kurtarma başarısız, ⭐ −5.', 'bad');
    }
  }
  st.turnarounds = st.turnarounds.filter(t => !t.done && !t.failed);
  if (curRank(st) < MA_RANK || st.turnaroundDeals.length >= 2) return;
  if (!st.nextTurn) st.nextTurn = st.day + 10;
  if (st.day < st.nextTurn) return;
  st.nextTurn = st.day + 35 + Math.floor(rnd(st) * 30);
  const rank = curRank(st);
  const open = SECTORS.filter(x => SECTOR_RANK[x.id] <= rank && x.C <= Math.max(1e6, companyValue(st) * 0.5));
  if (!open.length) return;
  const S = open[Math.floor(rnd(st) * open.length)];
  const n = 2 + Math.floor(rnd(st) * 3), lvl = 1 + Math.floor(rnd(st) * 3);
  const fair = branchValue(S.id, lvl) * n;
  st.turnaroundDeals.push({ id: st.loanSeq++, sec: S.id, n, lvl, fair, name: RIVAL_PREFIX[Math.floor(rnd(st) * RIVAL_PREFIX.length)] + ' ' + S.name + ' (konkordato)',
    price: Math.round(fair * (0.25 + rnd(st) * 0.15) / 1000) * 1000, debt: Math.round(fair * (0.15 + rnd(st) * 0.2) / 1000) * 1000, until: st.day + 20 });
  log(st, '🩹 Batık şirket fırsatı: ' + st.turnaroundDeals[st.turnaroundDeals.length - 1].name + '. Finans › Banka\'ya bak.', 'deal');
}
// v7: devralınan borç 90 günlük yapılandırılmış krediye döner; yapılandırma faizi 90 günlük kredinin yarısıdır
const turnDebtTotal = (st, d) => Math.round(d.debt * (1 + loanRate(st, 1) * 0.5));
// v10: daha üst kademeye geçişte, şube başına 10 günlük yeni müdür maaşı kadar işe alım bedeli; alta inmek bedelsiz
const mgrHireFee = (st, sec, t) => { const cur = mgrTier(st, sec); if (t <= cur.id) return 0; const n = st.branches.filter(b => b.sec === sec && hasMgr(b)).length; return Math.round(n * 10 * SEC[sec].Wm * MGR_TIERS[t].wage * wageMulOf(st, sec) / 1000) * 1000; };
const specSwitchCost = (st, sec) => { let v = 0; for (const b of st.branches) if (b.sec === sec) v += b.invested; return Math.round(v * SPEC_SWITCH / 1000) * 1000; };
const csTransferCost = (st, id) => { let c = 0; for (let i = csl(st, id); i < CS_TRANSFER_LVL; i++) c += csCost(i); return c * CS_TRANSFER_MUL; };
const divPool = (st) => Math.max(0, Math.min(st.cash, profit30(st) - st.board.divRecent));
// Kayyum sürecinde büyüme ve yatırım eylemleri kapalıdır; satış, fiyat/kadro ve sermaye koyma serbesttir.
const FROZEN = new Set(['bidTender', 'negoStart', 'buyTurn', 'enter', 'open', 'upgrade', 'upgradeAll', 'fillStaff', 'campaign', 'loan', 'stockBuy', 'buyProp', 'buyLux', 'buyRival', 'dividend', 'hireC', 'transferC', 'buildMega', 'holdBuy', 'holdTake', 'holdMerge', 'ipo', 'ipoBuyback']);
function act(st, name, ...args) {
  if (st.over) return 'Oyun bitti.';
  const f = ACTIONS[name]; if (!f) return 'Bilinmeyen eylem.';
  if (st.restructuringDays > 0 && FROZEN.has(name)) return '⚖️ Kayyum sürecinde yeni yatırım yapılamaz. Varlık satarak kasayı artıya çevir.';
  if (st.restructuringDays > 0 && name === 'director' && st.sectors[args[0]] && !st.sectors[args[0]].director) return '⚖️ Kayyum sürecinde direktör atanamaz.';
  const r = f(st, ...args);
  if (r === true) { checkUnlocks(st); if (st.tut && !st.tut.done) { if (TUT_FLAG[name]) st.tut.f[TUT_FLAG[name]] = true; tutTick(st); } }
  return r;
}

// Botla denge simülasyonu: her şeyi otomatiğe bağlayan, kazandıkça sıradaki sektöre giren bir oyuncu.
// Karar kartlarında danışman güvenli seçeneği seçer; kredi ve satın alma kullanmaz.
function botRun(days, seed, manual, meta) {
  const st = createState(seed || 7, meta);
  st.settings.autoDecide = true;
  if (!manual) { st.settings.autoStock = st.settings.autoPrice = st.settings.autoStaff = true; }
  act(st, 'enter', 'bufe');
  if (!manual) ACTIONS.setAll(st, 'autoStock', true), ACTIONS.setAll(st, 'autoPrice', true), ACTIONS.setAll(st, 'autoStaff', true);
  else act(st, 'staff', st.branches[0].id, 1);
  const milestones = {};
  for (let d = 0; d < days && !st.over; d++) {
    simDay(st);
    if (manual) { for (const b of st.branches) if (b.stock < b.avgSales * 1.5) act(st, 'stock', b.id); }
    else {
      for (const s of SECTORS) {
        const sc = st.sectors[s.id];
        if (!sc.entered && st.cash > s.C * 1.3 && curRank(st) >= SECTOR_RANK[s.id]) { act(st, 'enter', s.id); break; }
        if (sc.entered && !sc.director && st.branches.filter(b => b.sec === s.id).length >= 2 && st.cash > s.Wdir * 60) act(st, 'director', s.id);
      }
      if (!Object.values(st.sectors).some(sc => sc.director)) {
        const b0 = st.branches[0];
        if (b0 && st.cash > openCost(st, b0.sec) * 1.2) act(st, 'open', b0.sec);
      }
    }
    const nw = netWorth(st);
    for (const [t, n] of RANKS) if (nw >= t && !(n in milestones)) milestones[n] = st.day;
  }
  return { day: st.day, nw: netWorth(st), cash: st.cash, over: st.over, won: st.won, branches: st.branches.length, hearts: st.hearts,
    sectors: SECTORS.filter(s => st.sectors[s.id].entered).map(s => s.id), milestones, synergy: st.synergy.slice(), rep: st.rep, taxPaid: st.taxPaid,
    crises: st.crisis.n, ach: Object.keys(st.ach), place: holdPlace(st), holdings: st.holdings.map(h => Math.round(h.nw)) };
}
