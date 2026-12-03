'use strict';
// engine/regions-tutorial-goals.js — Bölgeler, Başlangıç Rehberi (TUT), bölge kuralları ve Yönetim Kurulu hedefleri.

// ---- v5: bölgeler ----
function regionOpen(st, id) {
  const R = REG[id]; if (!R) return 'Bilinmeyen bölge.';
  if (R.tier === 4) return (st.gen > 1 || st.won) ? true : 'Uluslararası pazarlar Global Holding kurunca ya da 1 milyar ₺\'ye ulaşınca açılır.';
  if (curRank(st) < TIER_RANK[R.tier]) return R.name + ' ' + RANKS[TIER_RANK[R.tier]][1] + ' rütbesinde açılır.';
  if (R.tier > 0 && !REGIONS.some(x => x.tier === R.tier - 1 && st.regions.leaders[x.id])) return R.name + ' için önce bir ' + TIER_NAMES[R.tier - 1] + ' pazarında Pazar Lideri ol.';
  return true;
}
function regionStats(st) {
  const out = {};
  for (const R of REGIONS) out[R.id] = { n: 0, rev: 0, profit: 0 };
  for (const b of st.branches) { const o = out[b.reg] || out.mahalle; o.n++; o.rev += b.last.rev; o.profit += b.last.profit; }
  return out;
}
function leaderTick(st) {
  const rs = regionStats(st);
  for (const R of REGIONS) {
    if (st.regions.leaders[R.id]) continue;
    const o = rs[R.id];
    if (o.n >= R.n && o.rev >= R.rev) {
      st.regions.leaders[R.id] = Math.max(1, st.day); addRep(st, 3);
      log(st, '🏅 ' + R.icon + ' ' + R.name + ' Pazar Lideri oldun! Bu bölgedeki ciron kalıcı +%15.', 'lux');
      pushNews(st, '🏅 ' + R.name + ' pazarında yeni lider: holdingin bölgeye hakim');
    }
  }
  checkUnlocks(st);
}
// ---- v13: Başlangıç Rehberi (ilk 10 dakika ve ilk saat). Adımlar sırayla açılır; her biri kısa açıklama ve küçük ödül verir.
// f: eylem bayrakları (act() ve arayüz işaretler). Rehber isteğe bağlıdır; Ayarlar'dan ya da kartından gizlenir.
const TUT = [
  { id: 'open', icon: '🍬', t: 'İlk tezgâhını aç', x: 'Büfe sektörüne gir; ilk şuben hemen açılır ve satış başlar.', ok: (st) => st.branches.length > 0, cta: { a: 'enter', sec: 'bufe', l: 'Büfe aç' }, r: 0 },
  { id: 'look', icon: '🔎', t: 'Gelir ve giderini incele', x: 'Sektör kartına dokun. Şube kartında günlük ciro, maaş ve kira yazar; kâr = ciro − ürün maliyeti − maaş − kira.', ok: (st, f) => f.view, cta: { open: 'bufe', l: 'Büfeye git' }, r: 5e3 },
  { id: 'stock', icon: '📦', t: 'Stok al', x: 'Stok biterse satış durur. Stok azalınca şube kartında 📦 Stok al ya da sektör sayfasında Toplu Stok Siparişi kullan.', ok: (st, f) => f.stock || st.branches.some(b => b.autoStock), r: 5e3 },
  { id: 'price', icon: '🏷️', t: 'Fiyatı ayarla', x: 'Ucuz fiyat çok müşteri, pahalı fiyat yüksek marj getirir. Fiyat ± ile dene ya da Yardımcı modda öneriyi uygula.', ok: (st, f) => f.price || st.branches.some(b => b.autoPrice), r: 5e3 },
  { id: 'staff', icon: '👥', t: 'Satış ekibini büyüt', x: 'Kuyruk varsa müşteri kaçar. Ekip + ile kapasiteyi artır; maaşı kârı geçmesin.',
    xf: (st) => { const b = st.branches.find(x => lostProfit(st, x) >= 1); return b ? SEC[b.sec].name + ' #' + b.id + ' günde ' + qty(b.last.demand) + ' müşteri görüyor ama ekibi ' + qty(capacity(b)) + ' kişiye yetişiyor: günde ~' + money(lostProfit(st, b)) + ' kâr kaçıyor. Şube kartında Ekip + ile bir satış ekibi ekle.' : null; },
    ok: (st) => st.branches.some(b => b.cashiers >= 2 || b.autoStaff) && !st.branches.some(b => !b.autoStaff && b.cashiers < maxCashiers(b) && lostProfit(st, b) > SEC[b.sec].Wc * wageMulOf(st, b.sec)), r: 10e3 },
  { id: 'grow', icon: '📈', t: 'İlk büyüme kararı', x: 'İkinci şubeyi aç ya da mevcut şubeyi yükselt. Yükseltme talebi, yeni şube toplam kapasiteyi artırır.', ok: (st) => st.branches.length >= 2 || st.branches.some(b => b.lvl >= 2), r: 20e3 },
  { id: 'auto', icon: '🤖', t: 'Otomasyonu dene (isteğe bağlı)', x: 'Sektör sayfasında Yönetim seviyesini Yarı ya da Tam otomatik yap. Yöneticiler maaş alır ama sen yokken de çalışırlar.', ok: (st, f) => f.auto || st.branches.some(b => b.autoStock || b.autoPrice || b.autoStaff), r: 10e3 },
  { id: 'fin', icon: '🏦', t: 'Finans sekmesini aç', x: '250 Bin ₺ net değerde banka, borsa, gayrimenkul ve ihaleler açılır.', ok: (st) => st.unlockedTabs.finance, r: 25e3 },
  { id: 'sec2', icon: '☕', t: 'İkinci sektöre gir', x: 'Kafe gibi yeni bir sektör riski dağıtır ve Holding sekmesini açar. Her sektörün karakteri farklıdır.', ok: (st) => ownedSecs(st).length >= 2, r: 40e3 },
  { id: 'board', icon: '🎯', t: 'Yönetim Kurulu hedefi üstlen', x: 'Holding › Yönetim\'de kurulun önerdiği hedeflerden birini kabul et; başarırsan prim ve itibar kazanırsın.', ok: (st) => !!(st.goals && (st.goals.active || st.goals.done)), r: 50e3 },
  { id: 'rank', icon: '🏪', t: 'Zincir Patronu ol', x: '5 Mn ₺ net değer: C-Level, rakip satın alma ve batık şirketler açılır. Bundan sonrası senin stratejin.', ok: (st) => curRank(st) >= 2, r: 100e3 },
];
const TUTM = Object.fromEntries(TUT.map(x => [x.id, x]));
function tutStep(st) { const T = st.tut; if (!T || T.off || T.done) return null; return TUT.find(x => !(x.id in T.got)) || null; }
function tutTick(st) { // sıradaki adımlar tamamlandıysa ödül verir (birden fazla adım aynı anda geçilebilir)
  const T = st.tut; if (!T || T.done) return;
  for (let i = 0; i < TUT.length; i++) {
    const x = TUT[i]; if (x.id in T.got) continue;
    if (!x.ok(st, T.f)) break;
    T.got[x.id] = st.day;
    if (!T.off && x.r) { xItem(st, x.r, 'reward'); log(st, '🎓 Rehber: "' + x.t + '" tamamlandı, +' + money(x.r) + ' ödül.', 'good'); }
  }
  if (TUT.every(x => x.id in T.got)) { T.done = true; if (!T.off) log(st, '🎓 Başlangıç Rehberi bitti. Artık holding senin: Pazarlar, ihaleler, mega projeler seni bekliyor.', 'unlock'); }
}
const TUT_FLAG = { stock: 'stock', stockAll: 'stock', price: 'price', applyTip: 'price', staff: 'staff', setMode: 'auto', toggle: 'auto', setAll: 'auto', setTpl: 'auto' };
function checkUnlocks(st) {
  const nw = netWorth(st), u = st.unlockedTabs;
  if (!u.finance && (nw >= UNLOCK_FIN_NW || st.peak >= UNLOCK_FIN_NW)) { u.finance = true; log(st, '🔓 Finans sekmesi açıldı: banka, borsa, gayrimenkul ve İhale Masası.', 'unlock'); if (typeof onUnlock === 'function') onUnlock('finance'); }
  if (!u.holding && (nw >= UNLOCK_HOLD_NW || ownedSecs(st).length >= 2)) { u.holding = true; u.finance = true; log(st, '🔓 Holding sekmesi açıldı: Yönetim Kurulu, C-Level, Pazarlar ve sinerjiler.', 'unlock'); if (typeof onUnlock === 'function') onUnlock('holding'); }
}
// ---- v6: bölge kuralları: Avrupa denetimi ve Kuzey Amerika fiyat savaşı ----
function regionRulesTick(st) {
  if (st.day % 10 === 0) {
    let fine = 0, n = 0;
    for (const b of st.branches) {
      const r = regRule(b.reg); if (!r || !r.strict) continue;
      if (b.pop < 0.85 || b.price > basePrice(st, b.sec) * (specOf(st, b.sec) ? specOf(st, b.sec).ref : 1) * 1.3) { const f = rentOf(st, b) * 5; fine += f; n++; }
    }
    if (n) { xItem(st, -fine, 'fine'); log(st, '🔍 Avrupa denetimi: ' + n + ' şubeye toplam ' + money(fine) + ' ceza (düşük memnuniyet ya da aşırı fiyat).', 'bad'); }
  }
  const pw = st.priceWar;
  if (pw && st.day >= pw.next && st.branches.some(b => regRule(b.reg) && regRule(b.reg).priceWar)) {
    pw.until = st.day + 12; pw.next = st.day + 35 + Math.floor(rnd(st) * 25);
    log(st, '⚔️ Kuzey Amerika\'da fiyat savaşı başladı: 12 gün boyunca tabanın %90\'ından pahalı şubelerin talebi −%30.', 'bad');
    pushNews(st, '⚔️ Kuzey Amerika pazarında rakipler fiyat kırdı');
  }
}
// ---- v6: Yönetim Kurulu hedefleri ----
// her tür: başlangıçta ölçülen değerden (base) hedef (need) üretir; prog ilerlemeyi 0..need verir
const GOAL_KINDS = [
  { k: 'leader', icon: '🏅', ok: (st) => Object.keys(st.regions.leaders).length < REGIONS.length,
    make: (st) => ({ base: Object.keys(st.regions.leaders).length, need: 1 }), text: (g) => 'Yeni bir bölgede Pazar Lideri ol',
    prog: (st, g) => Object.keys(st.regions.leaders).length - g.base },
  { k: 'tender', icon: '📜', ok: (st) => st.unlockedTabs.finance && st.branches.length > 0,
    make: (st) => ({ base: st.stats.tenders || 0, need: 2 }), text: () => '2 ihale kazan', prog: (st, g) => (st.stats.tenders || 0) - g.base },
  { k: 'sector', icon: '🧭', ok: (st) => SECTORS.some(x => !st.sectors[x.id].entered && SECTOR_RANK[x.id] <= curRank(st)),
    make: (st) => ({ base: ownedSecs(st).length, need: 1 }), text: () => 'Yeni bir sektöre gir', prog: (st, g) => ownedSecs(st).length - g.base },
  { k: 'rep', icon: '⭐', ok: (st) => st.rep < 85, make: (st) => ({ base: 0, need: Math.round(Math.min(90, Math.max(70, st.rep + 10))) }),
    text: (g) => 'Holding itibarını ⭐ ' + g.need + '\'e çıkar', prog: (st, g) => Math.min(g.need, Math.round(st.rep)) },
  { k: 'growth', icon: '📈', ok: () => true, make: (st) => ({ base: Math.max(1, companyValue(st)), need: 30, loans: st.stats.loans || 0 }),
    text: () => 'Kredi çekmeden holding net değerini %30 büyüt', prog: (st, g) => (st.stats.loans || 0) > g.loans ? -1 : Math.max(0, Math.round((companyValue(st) / g.base - 1) * 100)) },
  { k: 'branches', icon: '🏪', ok: () => true, make: (st) => ({ base: st.branches.length, need: Math.max(3, Math.round(st.branches.length * 0.3)) }),
    text: (g) => g.need + ' yeni şube aç', prog: (st, g) => st.branches.length - g.base },
];
const GOALK = Object.fromEntries(GOAL_KINDS.map(g => [g.k, g]));
const goalReward = (st) => Math.max(50e3, Math.round(companyValue(st) * 0.03 / 1000) * 1000); // v15: şirket ödülü kişisel servetle şişmez
function goalsTick(st) {
  const G = st.goals; if (!G) return;
  G.offers = G.offers.filter(o => o.until > st.day);
  const a = G.active;
  if (a) {
    const K = GOALK[a.k], p = K.prog(st, a);
    if (p >= a.need) {
      xItem(st, a.reward, 'reward'); st.personalWealth += Math.round(a.reward * 0.2); addRep(st, GOAL_REP); G.done++; G.active = null;
      log(st, '🎯 Kurul hedefi tamamlandı: ' + K.text(a) + '! Kasaya ' + money(a.reward) + ' prim, sana ' + money(a.reward * 0.2) + ', ⭐ +' + GOAL_REP + '.', 'lux');
      pushNews(st, '🎯 Holding yönetim kurulu hedefini erken tutturdu');
    } else if (p < 0 || st.day >= a.until) {
      addRep(st, GOAL_FAIL_REP); G.failed++; G.active = null;
      log(st, '🎯 Kurul hedefi kaçtı: ' + K.text(a) + (p < 0 ? ' (kredi çekildi)' : '') + '. ⭐ ' + GOAL_FAIL_REP + '.', 'bad');
    }
  }
  if (!st.unlockedTabs.holding || G.active || st.day < G.next) return;
  G.next = st.day + GOAL_PERIOD;
  const pool = GOAL_KINDS.filter(K => K.ok(st));
  const pick = [];
  while (pick.length < 3 && pool.length) pick.push(pool.splice(Math.floor(rnd(st) * pool.length), 1)[0]);
  const rw = goalReward(st);
  G.offers = pick.map(K => Object.assign({ id: G.seq++, k: K.k, until: st.day + GOAL_OFFER_DAYS, reward: rw }, K.make(st)));
  if (G.offers.length) log(st, '🎯 Yönetim Kurulu ' + G.offers.length + ' yeni hedef önerdi. Holding › Yönetim\'den birini seçebilirsin (isteğe bağlı).', 'deal');
}
