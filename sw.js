const C = 'tveis-v8';
const SHELL = ['./', 'index.html', 'style.css', 'icons.js', 'app.js', 'tools2.js', 'tools3.js', 'tools4.js', 'tools5.js', 'tools6.js', 'tools.js', 'shop.js', 'admin.js', 'icon.svg', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // jaringan dulu supaya selalu versi terbaru, cache untuk offline
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
