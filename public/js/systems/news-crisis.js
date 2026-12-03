'use strict';
// systems/news-crisis.js — v23 Haber ve Kriz Merkezi motoru (pressTick, gündem, haber akışı).

// ============================ v23: HABER VE KRİZ MERKEZİ ============================
// Beklentiler: PPK kararından 5 gün önce piyasa beklentisi, vergi tasarısı 10 gün önce meclis gündeminde.
// Beklenti, kararla aynı formülden bugünkü verilerle hesaplanır (karar günü veriler biraz değişebilir).
function mpkExpect(st) {
  const E = econOf(st), og = econCycle(st);
  const tgt = Math.max(0.03, Math.min(0.6, ECON.neutral + 1.5 * (E.inf - ECON.target) + 0.5 * og));
  return Math.round((E.rate + 0.5 * (tgt - E.rate)) / 0.0025) * 0.0025 - E.rate;
}
const mpkWord = (x) => x >= 0.005 ? 'faiz artırımı' : x <= -0.005 ? 'faiz indirimi' : 'sabit faiz';
// vergi kuralı karar günündeki aynı hashNoise anahtarıyla önceden bilinir (econTick: p(8) = gün nextTaxRule)
const TAX_PREVIEW = 10;
function taxPreview(st) {
  const E = econOf(st), left = E.nextTaxRule - st.day;
  if (left <= 0 || left > TAX_PREVIEW) return null;
  const q = (hashNoise(st.seed, E.nextTaxRule, 9208) + 1) / 2;
  return { left, adj: q < 0.25 ? 1.15 : q < 0.4 ? 0.9 : 1 };
}
function newsAhead(st) { // econTick'ten günlük çağrılır: duyurular deterministik, oyun RNG'sini tüketmez
  const E = econOf(st), d = st.day;
  if (d === E.nextMpk - 5) { const x = mpkExpect(st); pushNews(st, '🏛️ Piyasalar 5 gün sonraki PPK toplantısından ' + mpkWord(x) + ' bekliyor', 'ekonomi'); }
  const tp = taxPreview(st);
  if (tp && tp.left === TAX_PREVIEW && tp.adj !== 1) {
    const t = tp.adj > 1 ? 'kurumlar vergisini 1 yıl %15 artıracak' : 'kurumlar vergisini 1 yıl %10 indirecek';
    log(st, '🧾 Meclis gündeminde vergi tasarısı: ' + TAX_PREVIEW + ' gün sonra ' + t + ' bir düzenleme bekleniyor.', tp.adj > 1 ? 'bad' : 'good');
    pushNews(st, '🧾 Vergi tasarısı meclis gündeminde: ' + t + ' bir düzenleme konuşuluyor', 'vergi', tp.adj > 1 ? 'bad' : 'good');
  }
}

// Rakip iflası: kriz dışında da yüksek kaldıraçlı rakip holding, faiz yüksekken ya da ekonomi daralırken konkordato ilan edebilir
const BK_GAP = 360;
function holdDistress(st) {
  const E = econOf(st);
  st.holdings.forEach((h, i) => {
    if (h.gone || h.lev < 0.5 || st.day < (h.bk || -1e9) + BK_GAP) return;
    const risk = 0.03 + 0.5 * Math.max(0, E.rate - 0.15) + (E.cyc < -0.02 ? 0.04 : 0);
    if ((hashNoise(st.seed, st.day, 9700 + i) + 1) / 2 < risk) holdBankrupt(st, h, i);
  });
}
function holdBankrupt(st, h, i) {
  h.bk = st.day; h.nw *= 0.5; h.lev = holdStyle(h).lev * 0.5; h.debt = h.lev * h.nw; h.p = Math.min(0, h.p);
  const rank = curRank(st), sec = SECTOR_RANK[h.sec] <= rank ? h.sec : 'market', S = SEC[sec];
  const u = (hashNoise(st.seed, st.day, 9750 + i) + 1) / 2, n = 3 + (u > 0.5 ? 1 : 0), lvl = 3, fair = branchValue(sec, lvl) * n;
  st.turnaroundDeals.push({ id: st.loanSeq++, sec, n, lvl, fair, name: h.name + ' ' + S.name + ' (konkordato)', hold: h.id,
    price: Math.round(fair * (0.3 + 0.1 * u) / 1000) * 1000, debt: Math.round(fair * (0.15 + 0.1 * (1 - u)) / 1000) * 1000, until: st.day + 25 });
  log(st, '🦈 Rakip ' + h.name + ' ağır borç yükü altında konkordato ilan etti (politika faizi ' + pctTxt(econOf(st).rate, 2) + ')! ' + n + ' ' + S.name + ' şubesi ucuza satışta. Finans › Banka\'ya bak.', 'deal');
  pushNews(st, '🦈 ' + h.name + ' borç yükünü taşıyamadı, konkordato ilan etti', 'rakip', 'bad');
}

// Büyük ihale: Zincir Patronu rütbesinden itibaren ara sıra açılan ihalelerden biri dev bütçeli olur
const BIG_TENDER_RANK = 2, BIG_TENDER_P = 0.08, BIG_TENDER_MUL = 4;
function bigTender(st) {
  if (curRank(st) < BIG_TENDER_RANK || (hashNoise(st.seed, st.day, 9310) + 1) / 2 >= BIG_TENDER_P) return;
  const t = st.activeTenders.filter(x => x.bid == null && !x.big && x.until > st.day).sort((a, b) => b.budget - a.budget)[0];
  if (!t) return;
  t.big = true; t.budget = Math.round(t.budget * BIG_TENDER_MUL / 1000) * 1000; t.deposit = Math.round(t.budget * TENDER_DEPOSIT);
  t.need += 2; t.rivals += 1; t.days += 15; t.name = '⭐ ' + t.name;
  log(st, '📜 Büyük ihale: ' + t.name + ' (' + money(t.budget) + ' bütçe, ' + SEC[t.sec].name + ' sektöründe ' + t.need + ' şube şartı). Finans › İhaleler.', 'deal');
  pushNews(st, '📜 Büyük ihale açıldı: ' + t.name + ', bütçe ' + money(t.budget), 'ihale');
}

// Kriz Masası: şirket hakkında olumsuz haber. Açıkken itibar her gün erir ve ilgili sektörlerde talep %5 düşer.
// PRESS_DAYS içinde yanıt verilmezse: otomatik karar politikası açıksa danışman seçer, kapalıysa "görmezden gel" uygulanır.
const PRESS_DAYS = 7, PRESS_GAP = 60, PRESS_CD = 150, PRESS_MIN_DAY = 90, PRESS_MIN_BR = 3, PRESS_DEMAND = 0.95, PRESS_DECAY = 0.25, PRESS_OVER = 1.4, PRESS_SHARE = 0.5, PRESS_LEV = 0.6, PRESS_MAXP = 0.25;
const defPress = () => ({ open: null, next: PRESS_MIN_DAY, cd: {}, seq: 1, n: 0, ok: 0, hist: [] });
const pressRev = (st, sec) => { let r = 0; for (const b of st.branches) if (!sec || b.sec === sec) r += (b.last && b.last.rev) || 0; return Math.max(5000, r); };
// fahiş fiyat: pazarın yarısını tuttuğun sektörde ortalama fiyat referansın %140'ını aşıyorsa
function hotSecs(st) {
  const out = [];
  for (const sec of ownedSecs(st)) {
    let p = 0, n = 0; for (const b of st.branches) if (b.sec === sec) { p += b.price; n++; }
    if (n && p / n > PRESS_OVER * refPrice(st, sec) && marketShare(st, sec) >= PRESS_SHARE) out.push(sec);
  }
  return out;
}
const pressLev = (st) => { const cv = companyValue(st); return cv > 0 ? loanDebt(st) / cv : 0; };
const PRESS = {
  fiyat: { icon: '💸', name: 'Fahiş fiyat haberi', head: 'Tüketici dernekleri holdingini fahiş fiyatla suçluyor',
    w: st => { const n = hotSecs(st).length; return n ? 0.06 + 0.15 * n / Math.max(1, ownedSecs(st).length) : 0; },
    secs: st => hotSecs(st),
    opts: [
      { label: 'İndirim kampanyası yap', desc: 'Bu sektörlerin bir günlük cirosu kadar indirim · ⭐ +3', cost: (st, o) => (o.secs || [null]).reduce((t, s) => t + pressRev(st, s), 0), rep: 3, news: 'Holding indirim kampanyası başlattı, tüketiciler memnun' },
      { label: 'Basın açıklaması yap', desc: 'Yarım günlük ciro · başarı şansı CMO ile artar · başarısızsa ⭐ −5', cost: st => 0.5 * pressRev(st), p: st => 0.55 + 0.08 * csl(st, 'cmo'), rep: 1, badRep: -5, news: 'Holdingin fiyat açıklaması ikna etti', badNews: 'Holdingin fiyat açıklaması tepki çekti' },
      { label: 'Görmezden gel', desc: '⭐ −6 · bu sektörlerde 20 gün talep −%7', ignore: true, rep: -6, mod: 0.93, modDays: 20, news: 'Fahiş fiyat tartışması büyüyor, holding sessiz' },
    ] },
  borc: { icon: '🏚️', name: 'Batık iddiası', head: 'Ekonomi basını holdingin borç yükünü sorguluyor',
    w: st => { const l = pressLev(st), m = st.loans.some(x => x.missed > 0); return (l > PRESS_LEV ? 0.08 + 0.3 * (l - PRESS_LEV) : 0) + (m ? 0.1 : 0); },
    opts: [
      { label: 'Bağımsız denetim raporu yayınla', desc: '1,5 günlük ciro · ⭐ +2', cost: st => 1.5 * pressRev(st), rep: 2, news: 'Bağımsız denetim holdingin bilançosunu temiz buldu' },
      { label: 'CFO basın toplantısı yapsın', desc: 'Ücretsiz · başarı şansı CFO ile artar · başarısızsa ⭐ −4', p: st => 0.35 + 0.12 * csl(st, 'cfo'), rep: 1, badRep: -4, news: 'CFO borç endişelerini giderdi', badNews: 'CFO\'nun sözleri piyasayı ikna etmedi' },
      { label: 'Görmezden gel', desc: '⭐ −6 · halka açıksan hisse güveni düşer', ignore: true, rep: -6, ipoHit: 0.9, news: 'Batık iddialarına holdingden yanıt yok' },
    ] },
  vergi: { icon: '🧾', name: 'Vergi borcu manşette', head: 'Holdingin ödenmemiş vergi borcu gazete manşetinde',
    w: st => st.taxDebt > 0.5 ? 0.25 : 0,
    opts: [
      { label: 'Kişisel servetten öde', desc: 'Vergi borcunun tamamı 👛 kişisel servetten kapanır · ⭐ +3', pcost: st => st.taxDebt, rep: 3, run: st => { st.taxDebt = 0; st.taxDebtDays = 0; }, news: 'Holding vergi borcunu tek seferde kapattı' },
      { label: 'Yapılandırma açıkla', desc: 'Ücretsiz · ⭐ −1', rep: -1, news: 'Holding vergi borcunu yapılandıracağını açıkladı' },
      { label: 'Görmezden gel', desc: '⭐ −7', ignore: true, rep: -7, news: 'Vergi borcu tartışmasında holding sessiz' },
    ] },
  isci: { icon: '👷', name: 'Çalışan şikayeti', head: 'Çalışanlar ağır çalışma koşullarını basına anlattı',
    w: st => st.branches.length >= 5 ? Math.max(0.005, 0.03 + 0.1 * noMgrFrac(st) - 0.01 * csl(st, 'hr')) : 0,
    opts: [
      { label: 'Tazminat ve iyileştirme', desc: 'Bir günlük ciro · ⭐ +3', cost: st => pressRev(st), rep: 3, news: 'Holding çalışanlarıyla uzlaştı, koşullar iyileşiyor' },
      { label: 'İç soruşturma başlat', desc: 'Günlük cironun %20\'si · başarı şansı İK ile artar · başarısızsa ⭐ −5', cost: st => 0.2 * pressRev(st), p: st => 0.5 + 0.1 * csl(st, 'hr'), rep: 1, badRep: -5, news: 'İç soruşturma şikayetleri yanıtladı', badNews: 'İç soruşturma göstermelik bulundu' },
      { label: 'Görmezden gel', desc: '⭐ −8 · tüm sektörlerde 15 gün talep −%5', ignore: true, rep: -8, mod: 0.95, modDays: 15, all: true, news: 'Çalışan şikayetleri sosyal medyada yayılıyor' },
    ] },
  kalite: { icon: '🦠', name: 'Ürün şikayeti viral oldu', head: 'Bir müşterinin ürün şikayeti sosyal medyada viral oldu',
    w: st => Math.max(0.005, 0.03 + 0.06 * noMgrFrac(st) - 0.005 * csl(st, 'prod')),
    secs: st => { const o = ownedSecs(st); return o.length ? [o[Math.floor((hashNoise(st.seed, st.day, 9803) + 1) / 2 * o.length) % o.length]] : null; },
    opts: [
      { label: 'Ürünleri toplat', desc: 'Sektörün 2 günlük cirosu · ⭐ +2', cost: (st, o) => 2 * pressRev(st, o.secs && o.secs[0]), rep: 2, news: 'Holding ürünleri toplattı, güven tazelendi' },
      { label: 'Sosyal medyadan özür dile', desc: 'Ücretsiz · başarı şansı CMO ile artar · başarısızsa ⭐ −6 ve 15 gün talep −%7', p: st => 0.5 + 0.08 * csl(st, 'cmo'), rep: 0, badRep: -6, badMod: 0.93, modDays: 15, news: 'Holdingin özrü kabul gördü', badNews: 'Holdingin özrü yetersiz bulundu' },
      { label: 'Hukuki ihtar gönder', desc: 'Günlük cironun %30\'u · başarısızsa ⭐ −12', cost: st => 0.3 * pressRev(st), p: () => 0.4, rep: 1, badRep: -12, news: 'Şikayet sahibi paylaşımını kaldırdı', badNews: 'Holdingin ihtarı tepkiyi ikiye katladı' },
      { label: 'Görmezden gel', desc: '⭐ −7 · bu sektörde 20 gün talep −%10', ignore: true, rep: -7, mod: 0.9, modDays: 20, news: 'Ürün şikayeti büyüdü, holding sessiz' },
    ] },
};
const pressOf = (st) => st.press || defPress();
function pressCost(st, o, O) { return O.cost ? O.cost(st, o) : 0; }
function pressAvail(st, o, i) { // seçenek uygulanabilir mi: true ya da neden
  const O = PRESS[o.k].opts[i]; if (!O) return 'Geçersiz seçenek.';
  const c = pressCost(st, o, O); if (c > 0 && st.cash < c) return 'Kasada ' + money(c) + ' gerekir.';
  if (O.pcost && st.personalWealth < O.pcost(st)) return 'Kişisel servetin yetmiyor (' + money(O.pcost(st)) + ').';
  return true;
}
function pressAuto(st, o, pol) { // danışman: kesin sonuçlu, karşılanabilir seçenek; "nakdi koru" en ucuzunu seçer
  const opts = PRESS[o.k].opts, ok = opts.map((O, i) => i).filter(i => !opts[i].ignore && !opts[i].p && pressAvail(st, o, i) === true);
  if (!ok.length) return opts.findIndex(O => O.ignore);
  if (pol === 'cash') return ok.reduce((a, b) => (pressCost(st, o, opts[b]) + (opts[b].pcost ? opts[b].pcost(st) : 0)) < (pressCost(st, o, opts[a]) + (opts[a].pcost ? opts[a].pcost(st) : 0)) ? b : a);
  return ok[0];
}
function pressOpen(st, k) {
  const P = st.press, D = PRESS[k], secs = D.secs ? D.secs(st) : null;
  const o = { id: P.seq++, k, day: st.day, until: st.day + PRESS_DAYS, secs: secs && secs.length ? secs : null };
  P.open = o; P.n++; P.cd[k] = st.day + PRESS_CD;
  st.mods.push({ name: D.icon + ' ' + D.name, secs: o.secs, demand: PRESS_DEMAND, days: PRESS_DAYS + 1, press: o.id });
  log(st, D.icon + ' Kriz Masası: ' + D.head + '. ' + PRESS_DAYS + ' gün içinde yanıt ver (📰 Haber › Kriz Masası). Yanıt gelene kadar itibar eriyor' + (o.secs ? ', ' + o.secs.map(s => SEC[s].name).join(', ') + ' talebi −%5.' : ', talep −%5.'), 'bad');
  pushNews(st, D.icon + ' ' + D.head, 'sirket', 'bad');
}
function pressResolve(st, i, how) { // how: '' oyuncu, 'auto' danışman, 'late' süre doldu
  const P = st.press, o = P.open, D = PRESS[o.k], O = D.opts[i];
  const c = pressCost(st, o, O); if (c > 0) xItem(st, -c, 'kriz yönetimi');
  if (O.pcost) st.personalWealth -= O.pcost(st);
  const ok = O.p ? (hashNoise(st.seed, st.day, 9810 + o.id) + 1) / 2 < Math.min(0.95, O.p(st)) : true;
  if (O.run && ok) O.run(st);
  const rep = ok ? O.rep : O.badRep; if (rep) addRep(st, rep);
  const m = ok ? O.mod : O.badMod; if (m) st.mods.push({ name: D.icon + ' ' + D.name + ' (yankı)', secs: O.all ? null : o.secs, demand: m, days: O.modDays || 15 });
  if (O.ipoHit && st.ipo) st.ipo.sent = Math.max(0.4, st.ipo.sent * O.ipoHit);
  st.mods = st.mods.filter(x => x.press !== o.id);
  P.open = null; P.next = st.day + PRESS_GAP; if (ok && !O.ignore) P.ok++;
  P.hist.unshift({ d: st.day, k: o.k, opt: O.label, ok, how: how || '', rep: rep || 0, cost: c + (O.pcost ? 0 : 0) }); if (P.hist.length > 12) P.hist.length = 12;
  const who = how === 'late' ? 'Süre doldu, yanıt verilmedi' : how === 'auto' ? 'Danışman: ' + O.label : O.label;
  log(st, D.icon + ' ' + D.name + ' · ' + who + ': ' + (ok ? O.news : O.badNews) + (rep ? ' (⭐ ' + (rep > 0 ? '+' : '') + rep + ')' : '') + (c > 0 ? ' · ' + money(c) : '') + '.', ok && !O.ignore ? 'good' : 'bad');
  pushNews(st, D.icon + ' ' + (ok ? O.news : O.badNews), 'sirket', ok && !O.ignore ? 'good' : 'bad');
  return true;
}
function pressTick(st) {
  if (!st.press) st.press = defPress();
  const P = st.press, o = P.open;
  if (o) {
    addRep(st, -PRESS_DECAY);
    if (st.day >= o.until) {
      const pol = crisisPolicy(st);
      if (pol !== 'manual') pressResolve(st, pressAuto(st, o, pol), 'auto');
      else pressResolve(st, PRESS[o.k].opts.findIndex(O => O.ignore), 'late');
    }
    return;
  }
  if (st.day < P.next || st.day % 7 !== 4 || st.branches.length < PRESS_MIN_BR || st.restructuringDays > 0 || st.over) return;
  const cand = []; let tot = 0;
  for (const k in PRESS) { if (st.day < (P.cd[k] || 0)) continue; const w = Math.max(0, PRESS[k].w(st)); if (w > 0) { cand.push([k, w]); tot += w; } }
  if (!cand.length || (hashNoise(st.seed, st.day, 9801) + 1) / 2 >= Math.min(PRESS_MAXP, tot)) return;
  let r = (hashNoise(st.seed, st.day, 9802) + 1) / 2 * tot, k = cand[cand.length - 1][0];
  for (const [kk, w] of cand) { if ((r -= w) <= 0) { k = kk; break; } }
  pressOpen(st, k);
}

