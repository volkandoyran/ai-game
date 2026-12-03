'use strict';
// engine/director-events.js — Sektör direktörü, olay seçimi/tetikleme ve haber bandı kaydı.


// Direktör önce seçili genişleme bölgesine açar; orası doluysa aynı ya da daha alt kademedeki, yeri olan açık bir bölgeye taşar.
// (Daha üst kademeye, ör. İlçe'den İstanbul'a, yalnızca oyuncu genişleme bölgesini değiştirince çıkar.)
function directorRegion(st, sec) {
  const ok = (id) => regionOpen(st, id) === true && secRegCount(st, sec, id) < MAX_BRANCHES;
  // v24 (Aşama C): yerel doygunluk. Seçili bölge çok doyduysa, aynı ya da alt kademede daha az doymuş açık bölgeyi seçer;
  // her yer doyduysa (yeni şube tek şubenin %30'undan az talep getirecekse) şube açmaz.
  const tier = (REG[st.regions.expand] || REGIONS[0]).tier, val = (id) => satGain(st, sec, id) * REG[id].dm / REG[id].cm;
  let best = ok(st.regions.expand) ? st.regions.expand : null, bv = best ? val(best) * 1.15 : -1;
  for (const R of REGIONS) if (R.tier <= tier && R.id !== st.regions.expand && ok(R.id)) { const v = val(R.id); if (v > bv) { best = R.id; bv = v; } }
  return best && satGain(st, sec, best) >= DIR_MIN_GAIN ? best : null;
}
const DIR_MIN_GAIN = 0.3;
function directorAct(st, sec, fix) {
  if (st.restructuringDays > 0) return; // kayyum sürecinde yeni yatırım yok
  const s = SEC[sec];
  const mine = st.branches.filter(b => b.sec === sec);
  // yedek: tüm holdingin 15 günlük sabit gideri + kredi taksitleri
  let fixed = fix && fix.v !== null ? fix.v : null;
  if (fixed === null) { fixed = 0; for (const b of st.branches) fixed += wagesOf(st, b) + rentOf(st, b); for (const l of st.loans) fixed += l.daily; if (fix) fix.v = fixed; }
  const reserve = fixed * 15;
  const reg = directorRegion(st, sec);
  if (reg && st.cash - openCost(st, sec, reg) > reserve) {
    const b = newBranch(st, sec, openCost(st, sec, reg), reg);
    b.autoStock = b.autoPrice = b.autoStaff = true; // direktör açtığı şubeye stokçu ve müdürü kendisi atar
    log(st, s.icon + ' ' + s.name + ' direktörü ' + REG[reg].icon + ' ' + REG[reg].name + ' bölgesinde yeni bir şube açtı (#' + b.id + ').', 'open');
    refreshSynergy(st); if (fix) fix.v = null;
    return;
  }
  const low = mine.filter(b => b.lvl < MAX_LEVEL).sort((a, b) => a.lvl - b.lvl)[0];
  if (low && st.cash - upgradeCost(st, low) > reserve * 1.5) {
    st.cash -= upgradeCost(st, low); low.invested += upgradeCost(st, low); low.lvl++; if (fix) fix.v = null;
    log(st, s.icon + ' ' + s.name + ' direktörü #' + low.id + ' şubesini ' + low.lvl + '. seviyeye yükseltti.', 'good');
  }
}

function pickEvent(st) {
  const owned = new Set(st.branches.map(b => b.sec));
  // sahip olunan sektörleri etkileyen olaylar daha olası
  const pool = EVENTS.filter(e => !e.secs || e.secs.some(x => owned.has(x)) || rnd(st) < 0.25);
  return pool[Math.floor(rnd(st) * pool.length)];
}
function triggerEvent(st, e) {
  if (!e) return;
  if (e.inflation) {
    // v19: enflasyon şoku: anlık %3 sıçrama + enflasyon hızlanır (PPK tepki verir). Maaş ve fiyat aynı oranda: marj kalıcı erimez
    st.wageMul *= 1.03; st.priceMul *= 1.03;
    for (const b of st.branches) b.price *= 1.03;
    if (st.econ) st.econ.inf = Math.min(0.6, st.econ.inf + 0.04);
  } else if (e.inspection) {
    for (const b of st.branches) if (e.inspection.includes(b.sec) && !(b.autoPrice || b.autoStaff)) b.pop = Math.max(0.3, b.pop - 0.2);
  } else {
    st.mods.push({ name: e.name, secs: e.secs, demand: e.demand, unit: e.unit, days: e.days });
    if (e.extra) st.mods.push({ name: e.name, secs: e.extra.secs, demand: e.extra.demand, days: e.days });
  }
  log(st, '📰 ' + e.text, e.bad ? 'bad' : 'good');
  pushNews(st, '📰 ' + e.text);
}

// ---- haber bandı kaydı ----
// v23: her haber ayrıca kategorili, kalıcı Haber Merkezi akışına (st.feed) yazılır
const FEED_MAX = 200, FEED_CAT_MAX = 40;
const FEED_CATS = { ekonomi: ['🌐', 'Ekonomi'], vergi: ['🧾', 'Vergi'], rakip: ['⚔️', 'Rakipler'], ihale: ['📜', 'İhaleler'], sirket: ['🏢', 'Şirketin'], borsa: ['📈', 'Borsa'] };
const FEED_EMOJI = [['🏛️', 'ekonomi'], ['🛢️', 'ekonomi'], ['💱', 'ekonomi'], ['🌈', 'ekonomi'], ['🗞️', 'ekonomi'], ['📰', 'ekonomi'], ['🧾', 'vergi'], ['📜', 'ihale'], ['🏆', 'ihale'],
  ['⚔️', 'rakip'], ['🦈', 'rakip'], ['🆕', 'rakip'], ['🧪', 'rakip'], ['📈', 'borsa'], ['🔔', 'borsa']];
function newsCat(st, text) {
  for (const [e, c] of FEED_EMOJI) if (text.startsWith(e)) return c;
  if (st.holdings && st.holdings.some(h => h.name && text.includes(h.name))) return 'rakip';
  if (STOCKS.some(x => text.includes(' ' + x.id + ' ') || text.includes('(' + x.id + ')'))) return 'borsa';
  return 'sirket';
}
function pushNews(st, text, cat, tone) {
  if (!st.news) st.news = [];
  st.news.unshift({ day: st.day, text });
  if (st.news.length > 14) st.news.length = 14;
  if (!Array.isArray(st.feed)) st.feed = [];
  const c = FEED_CATS[cat] ? cat : newsCat(st, text);
  st.feed.unshift({ d: st.day, t: text, c, k: tone || '' });
  let n = 0; for (let i = 0; i < st.feed.length; i++) if (st.feed[i].c === c && ++n > FEED_CAT_MAX) { st.feed.splice(i, 1); break; } // hisse haberleri diğerlerini itmesin
  if (st.feed.length > FEED_MAX) st.feed.length = FEED_MAX;
}

