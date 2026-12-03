'use strict';
// ui/news-prestige.js — Haber ve Kriz Merkezi ekranı ve prestij akışı.

// ---- v23: Haber ve Kriz Merkezi ----
let feedTab = 'all';
function renderNews() {
  const P = pressOf(st), o = P.open, E = econOf(st);
  let h = `<div class="card"><h3>📰 Haber ve Kriz Merkezi</h3><p class="sub" style="margin:4px 0 0">Ekonomi kararları, vergi düzenlemeleri, rakiplerin hamleleri, ihaleler ve şirketin hakkındaki haberler tek yerde. Gündem kartı yaklaşan kararları önceden gösterir; Kriz Masası şirketin hakkındaki olumsuz haberlere yanıt verdiğin yerdir.</p></div>`;
  // Kriz Masası
  if (o) {
    const D = PRESS[o.k], left = Math.max(0, o.until - st.day);
    const btns = D.opts.map((O, i) => {
      const av = pressAvail(st, o, i), c = pressCost(st, o, O), pc = O.pcost ? O.pcost(st) : 0;
      return `<button class="btn pressOpt" data-a="pressAct" data-k="${i}" ${av === true ? '' : 'disabled'} style="text-align:left;display:block;width:100%;margin-top:6px">
        <b>${esc(O.label)}</b>${c > 0 ? ' · ' + esc(money(c)) : pc > 0 ? ' · 👛 ' + esc(money(pc)) : ''}${O.p ? ' · şans %' + Math.round(Math.min(0.95, O.p(st)) * 100) : ''}<br><span class="sub">${esc(O.desc)}${av === true ? '' : ' · ' + esc(av)}</span></button>`;
    }).join('');
    h += `<div class="card pressCard" id="pressDesk"><h3>🚨 Kriz Masası</h3>
      <div style="margin-top:6px;font-size:15px"><b>${D.icon} ${esc(D.head)}</b></div>
      <div class="kv" style="margin-top:6px"><span>Yanıt için kalan süre</span><span class="${left <= 2 ? 'neg' : 'warn'}">${left} gün</span></div>
      <div class="bar"><i style="width:${left / PRESS_DAYS * 100}%;background:var(--red)"></i></div>
      <p class="sub" style="margin:6px 0 0">Yanıt verene kadar itibar her gün ${PRESS_DECAY.toLocaleString('tr-TR')} puan eriyor, ${o.secs ? esc(o.secs.map(s => SEC[s].icon + ' ' + SEC[s].name).join(', ')) + ' sektöründe' : 'tüm sektörlerde'} talep %${Math.round((1 - PRESS_DEMAND) * 100)} düşük${st.ipo ? ' ve hisse güveni baskı altında' : ''}. Süre dolarsa ${crisisPolicy(st) === 'manual' ? '"Görmezden gel" uygulanır (otomatik karar Ayarlar\'da açılabilir)' : 'danışman güvenli seçeneği uygular'}.</p>${btns}</div>`;
  } else {
    const hs = hotSecs(st), lev = pressLev(st), nm = noMgrFrac(st);
    const risks = [
      hs.length ? `💸 Pazara hâkim olduğun ${hs.map(s => SEC[s].name).join(', ')} sektöründe fiyatlar referansın %${Math.round(PRESS_OVER * 100)}'ünün üstünde` : '',
      lev > PRESS_LEV ? `🏚️ Kredi borcu şirket değerinin %${Math.round(lev * 100)}'i` : '',
      st.loans.some(x => x.missed > 0) ? '🏚️ Ödenmeyen kredi taksiti var' : '',
      st.taxDebt > 0.5 ? '🧾 Vergi borcu var' : '',
      st.branches.length >= 5 && nm > 0.3 ? `👷 Şubelerin %${Math.round(nm * 100)}'i müdürsüz` : '',
    ].filter(Boolean);
    const quiet = st.day < P.next ? ` Basın son krizden sonra ${P.next - st.day} gün sakin kalacak.` : '';
    h += `<div class="card" id="pressDesk"><h3>🚨 Kriz Masası</h3><p class="sub" style="margin:4px 0 0">Şu an açık bir kriz yok.${quiet} Fahiş fiyat, yüksek borç, vergi borcu, müdürsüz şubeler ve ürün sorunları şirketin hakkında olumsuz haber çıkma ihtimalini artırır (${PRESS_MIN_BR}+ şube ve ${PRESS_MIN_DAY}. günden sonra). CMO, CFO, İK ve Üretim direktörü yanıtların başarı şansını artırır.</p>
      <div style="margin-top:6px">${risks.length ? risks.map(r => `<div class="kv"><span class="warn">${esc(r)}</span></div>`).join('') : '<div class="sub">✅ Bilinen bir risk işareti yok.</div>'}</div></div>`;
  }
  if (P.hist.length) h += `<div class="card"><h3>🗂️ Geçmiş krizler</h3><div class="sub">Toplam ${P.n} kriz, ${P.ok} tanesi başarıyla kapandı.</div><div class="log" style="margin-top:6px">${P.hist.slice(0, 6).map(x => `<div><span class="sub">Gün ${x.d}</span> · ${PRESS[x.k] ? PRESS[x.k].icon + ' ' + esc(PRESS[x.k].name) : ''} · ${esc(x.how === 'late' ? 'yanıtsız kaldı' : (x.how === 'auto' ? 'danışman: ' : '') + x.opt)} <span class="${x.ok && x.rep >= 0 ? 'pos' : 'neg'}">${x.rep ? '⭐ ' + (x.rep > 0 ? '+' : '') + x.rep : ''}</span></div>`).join('')}</div></div>`;
  // Gündem: yaklaşan kararlar
  const x = mpkExpect(st), mL = Math.max(0, E.nextMpk - st.day), tp = taxPreview(st), cf = crisisFx(st);
  const ag = [];
  ag.push(['🏛️ PPK faiz kararı', mL + ' gün sonra · beklenti: <b class="' + (x >= 0.005 ? 'neg' : x <= -0.005 ? 'pos' : '') + '">' + mpkWord(x) + (Math.abs(x) >= 0.005 ? ' (' + pctTxt(Math.abs(x), 2) + ')' : '') + '</b> · şu an ' + pctTxt(E.rate, 2)]);
  ag.push(['🧾 Vergi', tp && tp.adj !== 1 ? '<b class="' + (tp.adj > 1 ? 'neg' : 'pos') + '">' + tp.left + ' gün sonra kurumlar vergisi ' + (tp.adj > 1 ? '%15 artıyor' : '%10 iniyor') + '</b>' : (E.taxAdj !== 1 ? 'Geçici düzenleme ' + Math.max(0, E.taxUntil - st.day) + ' gün daha (KV ×' + E.taxAdj.toLocaleString('tr-TR') + ')' : 'Normal oran') + ' · sıradaki değerlendirme ' + Math.max(0, E.nextTaxRule - st.day) + ' gün sonra']);
  if (cf) ag.push(['🌦️ Ekonomik kriz', cf.icon + ' ' + esc(cf.name) + ' · ' + st.crisis.left + ' gün']);
  if (st.upcoming != null && st.upcoming >= 0 && EVENTS[st.upcoming]) ag.push(['🗞️ Kulis', esc(EVENT_HINTS[EVENTS[st.upcoming].name] || EVENTS[st.upcoming].name) + ' · ' + Math.max(0, st.nextEvent - st.day) + ' gün içinde']);
  const ot = st.activeTenders.filter(t => t.bid == null);
  if (st.unlockedTabs.finance && ot.length) { const nb = ot.reduce((a, t) => Math.min(a, t.until - st.day), 1e9), big = ot.find(t => t.big); ag.push(['📜 İhaleler', ot.length + ' açık ihale · ilk teklif ' + nb + ' gün içinde kapanıyor' + (big ? ' · <b class="warn">büyük ihale: ' + esc(money(big.budget)) + '</b>' : '') + ` <button class="btn small" data-tabgo="finance" data-ft="tenders">Teklif ver</button>`]); }
  if (st.turnaroundDeals.length) ag.push(['🦈 Konkordato', st.turnaroundDeals.length + ' batık şirket satışta' + ` <button class="btn small" data-tabgo="finance" data-ft="bank">Bak</button>`]);
  const wars = st.mods.filter(m => m.hold);
  if (wars.length) ag.push(['⚔️ Fiyat savaşı', wars.map(m => esc(m.name) + ' (' + m.days + ' gün)').join(', ')]);
  const mods = st.mods.filter(m => !m.hold && !m.press);
  h += `<div class="card agendaCard"><h3>📅 Gündem</h3>${ag.map(([a, b]) => `<div class="kv agenda"><span>${a}</span><span style="text-align:right">${b}</span></div>`).join('')}
    <div class="sub" style="margin-top:8px">Etkin piyasa olayları</div><div class="log">${mods.map(m => `<div>📰 ${esc(m.name)} <span class="sub">(${m.days} gün kaldı)</span></div>`).join('') || '<div class="sub">Şu an etkin bir piyasa olayı yok.</div>'}</div></div>`;
  // Haber akışı
  const cats = [['all', '🗞️ Tümü']].concat(Object.entries(FEED_CATS).map(([k, v]) => [k, v[0] + ' ' + v[1]]));
  const list = st.feed.filter(f => feedTab === 'all' || f.c === feedTab).slice(0, 60);
  h += `<div class="card"><h3>🗞️ Haber akışı</h3><div class="seg feedSeg">${cats.map(([k, l]) => `<button class="${feedTab === k ? 'on' : ''}" data-a="feedtab" data-t="${k}">${l}</button>`).join('')}</div>
    <div class="log feed">${list.map(f => `<div class="${f.k}"><span class="sub">Gün ${f.d} · ${FEED_CATS[f.c] ? FEED_CATS[f.c][1] : ''}</span><br>${esc(f.t)}</div>`).join('') || '<div class="sub">Bu kategoride henüz haber yok.</div>'}</div></div>`;
  return h;
}
function renderSettings() {
  const sw = (on) => `<span class="sw ${on ? 'on' : ''}"></span>`;
  const def = (key, label, desc) => `<button class="toggle" data-a="setDefault" data-k="${key}" role="switch" aria-checked="${!!st.settings[key]}"><span><b>${label}</b><br><span class="sub">${desc}</span></span>${sw(st.settings[key])}</button>`;
  const all = (key, label) => {
    const n = st.branches.filter(b => b[key]).length;
    return `<div class="row between" style="padding:6px 0"><span>${label} <span class="sub">${n}/${st.branches.length} şubede açık</span></span>
      <span class="row"><button class="btn small" data-a="setAll" data-k="${key}" data-on="1">Hepsinde aç</button><button class="btn small" data-a="setAll" data-k="${key}" data-on="0">Hepsinde kapat</button></span></div>`;
  };
  return `<div class="card"><h3>Otomasyon</h3>
    <p class="sub">Otomasyon zorunlu değil. Her şubede stok, fiyat ve kadroyu elle de yönetebilirsin; açtığın her otomasyonun günlük bir maaşı vardır.</p>
    <p class="sub">Yeni şube şu sırayla ayarlanır: şube açarken seçtiğin <b>kopya kaynağı</b> › sektörün <b>yönetim seviyesi</b> › sektörün <b>yeni şube ayarı</b> (şube kartında ⭐) › buradaki <b>holding varsayılanları</b> (sektördeki son şubede açık olanlar da eklenir). Sonradan bir şubede yaptığın değişiklik diğer şubelere dokunmaz.</p>
    <div style="display:grid;gap:6px">
      ${def('autoStock', '📦 Yeni şubelerde otomatik stok', 'Yeni açılan şubeler stok sorumlusuyla başlasın')}
      ${def('autoPrice', '🏷️ Yeni şubelerde otomatik fiyat', 'Yeni açılan şubelerde müdür fiyatı ayarlasın')}
      ${def('autoStaff', '👥 Yeni şubelerde otomatik kadro', 'Yeni açılan şubelerde müdür satış ekibini ayarlasın')}
    </div></div>
  <div class="card"><h3>Karar kartları</h3>
    <div style="display:grid;gap:6px;margin-top:6px">
      ${def('pauseOnCard', '⏸️ Kart gelince oyunu duraklat', 'Kapalıysa kart sayfanın üstünde bekler, oyun akar; 6 gün içinde seçmezsen güvenli seçenek uygulanır')}
      <button class="toggle" data-a="tutToggle" role="switch" aria-checked="${!st.tut.off && !st.tut.done}" ${st.tut.done && !st.tut.off ? 'disabled' : ''}><span><b>🎓 Başlangıç Rehberi</b><br><span class="sub">${st.tut.done && !st.tut.off ? 'Tamamlandı.' : 'İlk adımlarda yol gösterir, her adımda küçük ödül verir'}</span></span>${sw(!st.tut.off && !st.tut.done)}</button>
      ${def('lowStockPause', '📦 Stok azalınca oyunu duraklat', 'Elle stokladığın bir şubede stok 1,5 günün altına inince oyun durur; kapalıyken yalnızca bildirim gelir')}
      ${def('autoDecide', '🤵 Danışman otomatik karar versin', 'Kartlarda her zaman güvenli seçeneği seçer. İtibarı ya da nakdi koruyan politikalar Holding › Yönetim Politikası\'nda')}
    </div></div>
  <div class="card"><h3>Çevrimdışı kazanç</h3>
    <div style="display:grid;gap:6px;margin-top:6px">
      ${def('offline', '🌙 Yokken otomatik şubeler çalışsın', 'En az 5 dakika sonra dönersen müdürü/direktörü olan şubelerin kârı ve kira gelirin kasana aktarılır (en fazla 8 saat)')}
    </div></div>
  <div class="card"><h3>Mevcut şubeler</h3>${all('autoStock', '📦 Otomatik stok')}${all('autoPrice', '🏷️ Otomatik fiyat')}${all('autoStaff', '👥 Otomatik kadro')}
    <div class="row between" style="padding:6px 0"><span>🧑‍💼 Sektör direktörleri <span class="sub">Sektör sayfasından açılır/kapanır</span></span></div></div>
  <div class="card"><h3>Oyun</h3><div class="row wrap">
    <button class="btn" data-a="save">💾 Kaydet</button>
    <button class="btn" data-a="exportSave">⬇ Yedeği indir</button>
    <button class="btn" data-a="importSave">📂 Yedekten yükle</button>
    <button class="btn red" data-a="reset">Yeni oyun başlat</button></div>
    <p class="sub" id="saveStatus">${saveState.otherTab ? '<span class="neg">⚠️ Oyun başka sekmede açık; bu sekme kaydetmiyor.</span>' : saveState.ok ? (saveState.at ? '✅ Son kayıt: gün ' + saveState.day + ', ' + new Date(saveState.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Henüz kaydedilmedi.') : '<span class="neg">⚠️ Son kayıt denemesi başarısız (' + esc(saveState.err) + '). Yedeği indir.</span>'}</p>
    <p class="sub">Oyun her gün otomatik kaydedilir. En yüksek net değer: ${money(Math.max(best, st.peak))}. Kurucu Vizyonu ve perkler yeni oyunda da korunur.</p></div>
  <div class="card"><h3>Nasıl oynanır?</h3><p class="sub" style="margin:0">Sektöre girince ilk şuben açılır. Satış için satış ekibi gerekir; talep kapasiteyi aşarsa kuyruk oluşur ve itibar düşer. Stok biterse müşteri kaçar. Fiyatı artırınca kâr marjı büyür ama talep düşer. Para kazandıkça yeni şubeler aç, şubeleri yükselt, yeni sektörlere gir; doğru sektör kombinasyonları sinerji bonusu verir. Net değerin arttıkça rütben yükselir ve banka, satın alma gibi yeni araçlar açılır. Karar kartlarında riskli seçenekler büyük kazandırabilir ama güveni (❤) ve itibarı yakabilir. Güvenin üçü de giderse iflas edersin. 1 milyar ₺'de Global Holding kurup Kurucu Vizyonu kazan, kalıcı perklerle yeniden başla.</p></div>`;
}

function renderPanel() {
  const tip = tab === 'report' ? '' : tipText(); // v26: Panel'de uyarılar Öncelikli konular kartında
  $('tip').innerHTML = tip; $('tip').classList.toggle('hidden', !tip);
  let h = '';
  if (st.restructuringDays > 0) h += `<div class="card restr"><h3>⚖️ Kayyum / Yeniden Yapılandırma</h3>
    <div class="kv" style="margin-top:6px"><span>Kalan süre</span><span class="warn">${st.restructuringDays} gün</span></div>
    <div class="bar"><i style="width:${st.restructuringDays / RESTRUCT_DAYS * 100}%;background:var(--red)"></i></div>
    <div class="kv" style="margin-top:6px"><span>🏢 Şirket Kasası</span><span class="${st.cash >= 0 ? 'pos' : 'neg'}">${money(st.cash)}</span></div>
    <div class="kv"><span>Kurtuluş sayacı (kasa ≥ 0 ve kârlı gün)</span><span>${st.restrOk}/${RESTRUCT_OK_DAYS}</span></div>
    <p class="sub" style="margin:6px 0">Yeni yatırımlar donduruldu. Gayrimenkul, hisse ya da zarar eden şubeleri sat; 👛 kişisel servetinden sermaye koyabilirsin. ${RESTRUCT_OK_DAYS} gün üst üste artıda ve kârda kalırsan holding 1 ❤ ile kurtulur. Süre dolarsa iflas.</p>
    <div class="row wrap"><button class="btn small" data-tabgo="finance">🏦 Varlıkları sat</button><button class="btn small" data-tabgo="holding" data-ht="board">🏛️ Sermaye koy</button></div></div>`;
  if (st.pending && !st.settings.pauseOnCard) h += `<div class="card decision">${cardHTML(false)}</div>`;
  h += tab === 'sectors' ? renderSectors() : tab === 'holding' ? renderHolding() : tab === 'finance' ? renderFinance() : tab === 'report' ? renderReport() : tab === 'news' ? renderNews() : renderSettings();
  $('panel').innerHTML = h;
  $('panel').className = 't-' + tab; document.body.dataset.page = tab;
  if (tab === 'report') drawChart();
  // tek seferlik animasyon işaretleri: bir kez çizildikten sonra temizlenir
  freshCards.clear(); flashToggles.clear();
  knownIds = new Set(st.branches.map(b => b.id));
}

function renderAll(force) {
  if (!st) return;
  renderTop();
  const now = performance.now();
  const ae = document.activeElement, editing = ae && (ae.tagName === 'SELECT' || ae.type === 'range') && $('panel').contains(ae);
  if (force || (now > holdUntil && !pointerDown && !editing && now - lastRender > 250)) { renderPanel(); lastRender = now; dirty = false; }
  renderCardModal();
  renderNegoModal();
  if (st.won && !st.wonAck) showEnd(true);
  else if (st.over) showEnd(false);
}

function showEnd(won) {
  if (!$('endScreen').classList.contains('hidden') || !$('prestigeScreen').classList.contains('hidden')) return;
  speed = 0;
  $('endIcon').textContent = won ? '🏆' : '💸';
  $('endTitle').textContent = won ? 'HOLDİNG BAŞKANI' : 'İFLAS';
  $('endText').textContent = won
    ? st.day + '. günde net değerin 1 milyar ₺\'yi aştı. ' + st.branches.length + ' şube, ' + SECTORS.filter(s => st.sectors[s.id].entered).length + ' sektör. Tebrikler, Başkan! Şimdi Global Holding kurup ' + visionFor(st) + ' Kurucu Vizyonu kazanabilir ya da büyümeye devam edebilirsin.'
    : RESTRUCT_DAYS + ' günlük kayyum süresinde kasa toparlanamadı, holding iflas etti. ' + st.day + ' gün dayandın, en yüksek net değerin ' + money(st.peak) + ' oldu.';
  $('btnEndA').classList.toggle('hidden', !won);
  $('btnPrestige').classList.toggle('hidden', !won);
  if (won) $('btnPrestige').textContent = '🌍 Global Holding Kur (+' + visionFor(st) + ' 🔮)';
  $('endScreen').classList.remove('hidden');
  if (won) SFX.win(); else SFX.bad();
  save();
}

// ---- prestij akışı ----
let prestigeStage = 'confirm';
function openPrestige() {
  if (!st || !st.won) return;
  prestigeStage = 'confirm'; speed = 0;
  $('endScreen').classList.add('hidden');
  renderPrestige();
  $('prestigeScreen').classList.remove('hidden');
}
function renderPrestige() {
  const earned = st ? visionFor(st) : 0;
  let h;
  if (prestigeStage === 'confirm') {
    h = `<div style="font-size:46px">🌍</div><h1 style="font-size:26px">GLOBAL HOLDİNG</h1>
      <p>Mevcut holdingini satıp dünya çapında yeni bir holding kuracaksın. Nakit, şubeler ve sektörler sıfırlanır.</p>
      <p>Kazanacağın Kurucu Vizyonu: <b style="color:var(--gold);font-size:20px">+${earned} 🔮</b></p>
      <p class="sub">Puan, ulaştığın en yüksek net değere ve 1 milyara ne kadar hızlı vardığına göre hesaplanır. Perkler kalıcıdır.</p>
      <button class="btn gold" data-p="confirm">Holdingi sat ve vizyonu al</button>
      <button class="btn" data-p="cancel">Vazgeç</button>`;
  } else {
    const perks = PERKS.map(p => {
      const l = meta.perks[p.id] || 0, cost = l < p.max ? p.cost(l) : 0;
      return `<div class="perk"><span class="pi">${p.icon}</span><span class="pl"><b>${esc(p.name)}</b> <span class="pips">${'●'.repeat(l)}${'○'.repeat(p.max - l)}</span><br><span class="sub">${esc(p.desc)}</span></span>
        <button class="btn small ${l < p.max && meta.vision >= cost ? 'act' : ''}" style="width:auto;margin:0;padding:6px 10px;font-size:13px" data-p="perk" data-k="${p.id}" ${l >= p.max || meta.vision < cost ? 'disabled' : ''}>${l >= p.max ? 'Tamam' : cost + ' 🔮'}</button></div>`;
    }).join('');
    h = `<div style="font-size:40px">🔮</div><h1 style="font-size:24px">KURUCU VİZYONU</h1>
      <p>Harcanabilir: <b style="color:var(--gold);font-size:20px">${meta.vision} 🔮</b></p>${perks}
      <button class="btn gold" data-p="start">🚀 Global Holding #${meta.prestiges + 1}'i kur</button>`;
  }
  $('prestigeBody').innerHTML = h;
}
$('prestigeScreen').addEventListener('click', (e) => {
  const el = e.target.closest('[data-p]'); if (!el) return;
  audio();
  const a = el.dataset.p;
  if (a === 'cancel') { $('prestigeScreen').classList.add('hidden'); st.wonAck = true; speed = 1; SFX.click(); renderAll(true); return; }
  if (a === 'confirm') {
    const earned = visionFor(st);
    meta.vision += earned; meta.total += earned; meta.prestiges++;
    saveMeta();
    try { localStorage.removeItem('holding-save-v1'); } catch (err) { /* yok */ }
    prestigeStage = 'shop'; SFX.levelup(); renderPrestige(); return;
  }
  if (a === 'perk') { const r = buyPerk(meta, el.dataset.k); if (r === true) { saveMeta(); SFX.coin(); } else { SFX.error(); toast(r, 'bad'); } renderPrestige(); return; }
  if (a === 'start') { SFX.good(); newGame(); }
});


