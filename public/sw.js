// Holding Başkanı service worker: oyunu çevrimdışı da açar.
// Ağ öncelikli: internet varsa her zaman en güncel sürüm gelir ve önbelleğe yazılır; yoksa önbellekten açılır.
const CACHE = 'holding-v4';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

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
