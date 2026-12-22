// Offline cache. Bump VERSION when files change.
const VERSION = 'fits-v2';
const ASSETS = ["./", "index.html", "styles.css", "app.js", "stylist.js", "items.js", "manifest.json", "icons/icon-180.png", "icons/icon-192.png", "img/1452.webp", "img/1453.webp", "img/1454.webp", "img/1455.webp", "img/1456.webp", "img/1457.webp", "img/1458.webp", "img/1459.webp", "img/1460.webp", "img/1461.webp", "img/1462.webp", "img/1463.webp", "img/1464.webp", "img/1465.webp", "img/1466.webp", "img/1467.webp", "img/1468.webp", "img/1469.webp", "img/1470.webp", "img/1471.webp", "img/1472.webp", "img/1473.webp", "img/1474.webp", "img/1475.webp", "img/1476.webp", "img/1477.webp", "img/1478.webp", "img/1479.webp", "img/1480.webp", "img/1481.webp", "img/1482.webp", "img/1502.webp"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // weather API goes straight to network
  // Stale-while-revalidate so updates on GitHub Pages show up on the next launch.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
