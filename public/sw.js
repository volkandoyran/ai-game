// Holding Başkanı service worker: oyunu çevrimdışı da açar.
// Oyun dosyaları (css/, js/) tests/structure.test.mjs tarafından bu listeyle karşılaştırılır; yeni dosya eklenince buraya da yaz.
// Ağ öncelikli: internet varsa her zaman en güncel sürüm gelir ve önbelleğe yazılır; yoksa önbellekten açılır.
const CACHE = 'holding-v6'; // v5: oyun public/js ve public/css altındaki dosyalara bölündü
const ASSETS = [
  './',
  './index.html',
  './css/game.css',
  './js/data/sectors.js',
  './js/data/events-cards.js',
  './js/data/finance-assets.js',
  './js/engine/macro-supply.js',
  './js/data/holding-defs.js',
  './js/engine/state.js',
  './js/engine/formulas.js',
  './js/engine/sector-mech.js',
  './js/engine/regions-tutorial-goals.js',
  './js/engine/tenders.js',
  './js/engine/automation.js',
  './js/engine/simulation.js',
  './js/engine/director-events.js',
  './js/systems/news-crisis.js',
  './js/systems/market-offline-cards.js',
  './js/systems/rival-holdings.js',
  './js/systems/valuation-ma.js',
  './js/systems/execs-ipo.js',
  './js/engine/credit.js',
  './js/engine/actions.js',
  './js/engine/act.js',
  './js/ui/format-audio.js',
  './js/ui/app-save.js',
  './js/ui/offline-hud.js',
  './js/ui/top-cards.js',
  './js/ui/sectors.js',
  './js/ui/holding.js',
  './js/ui/wealth-board.js',
  './js/ui/finance-tenders.js',
  './js/ui/bank.js',
  './js/ui/news-prestige.js',
  './js/ui/charts.js',
  './js/ui/city.js',
  './js/ui/input.js',
  './js/ui/loop.js',
  './js/ui/debug.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    // Yalnızca bu oyunun eski önbellekleri (holding-*) silinir; aynı origin'deki başka uygulamaların önbelleğine dokunulmaz.
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('holding-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      // sayfa ?seed=…&fresh gibi parametrelerle açılsa da önbellekte tek kopya tutulur
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? './index.html' : req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
      .then((hit) => hit || new Response('', { status: 504 })))
  );
});
