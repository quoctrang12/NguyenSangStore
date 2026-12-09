/* Service worker: giúp app mở được và xem ảnh sản phẩm khi mất mạng. */
const SHELL = 'nss-shell-v1';
const IMAGES = 'nss-images-v1';
const KEEP = [SHELL, IMAGES];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') cache.put(request, res.clone()).catch(() => {});
  return res;
}

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put('/', res.clone()).catch(() => {});
    return res;
  } catch {
    return (await cache.match('/')) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Trang (SPA): ưu tiên mạng để luôn có bản mới, mất mạng thì dùng bản đã lưu
  if (req.mode === 'navigate') return event.respondWith(networkFirstPage(req));

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    // File build có mã băm trong tên → không bao giờ đổi
    if (url.pathname.startsWith('/assets/')) return event.respondWith(cacheFirst(SHELL, req));
    if (/\.(png|svg|webmanifest)$/.test(url.pathname)) return event.respondWith(cacheFirst(SHELL, req));
    return;
  }

  // Ảnh sản phẩm trên Supabase Storage (tên file không đổi)
  if (url.pathname.includes('/storage/v1/object/public/')) return event.respondWith(cacheFirst(IMAGES, req));
});
