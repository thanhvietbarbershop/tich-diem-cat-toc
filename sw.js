/* =========================================================
   Service worker — Thành Việt Barbershop
   - Precache vỏ app để cài như app + mở nhanh khi mạng yếu
   - Điều hướng: network-first, rơi về cache rồi index.html
   - File tĩnh: stale-while-revalidate
   - Bỏ qua request khác origin (Apps Script) và non-GET
   ========================================================= */
const VERSION = 'toc-v1';
const SHELL = [
  './',
  './index.html',
  './admin.html',
  './lichsu.html',
  './404.html',
  './api.js',
  './qrcode.min.js',
  './html5-qrcode.min.js',
  './favicon.ico',
  './favicon.png',
  './logo.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-180.png',
  './manifest.webmanifest',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.allSettled(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function laDieuHuong(req) {
  return req.mode === 'navigate' || (req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html'));
}

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Apps Script, fonts ngoài… để trình duyệt tự lo

  if (laDieuHuong(req)) {
    ev.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  ev.respondWith(
    caches.match(req).then((hit) => {
      const capNhat = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || capNhat;
    })
  );
});
