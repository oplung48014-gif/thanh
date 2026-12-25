'use strict';

// Cache chỉ dành riêng cho scope của app, tránh xóa cache của site GitHub Pages khác.
const ROOT = new URL('./', self.registration.scope);
const CACHE_PREFIX = 'scan-pdf:' + ROOT.pathname + ':';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const localURL = path => new URL(path, ROOT).href;
const LOCAL_JSPDF = localURL('./vendor/jspdf.umd.min.js');
const APP_SHELL = [
  localURL('./'),
  localURL('./index.html'),
  localURL('./scan-geometry.js'),
  localURL('./manifest.webmanifest'),
  localURL('./icons/icon-192.png'),
  localURL('./icons/icon-512.png'),
  localURL('./icons/apple-touch-icon.png'),
  LOCAL_JSPDF
];
const STATIC_URLS = new Set(APP_SHELL);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Các file thiết yếu phải tải thành công trước khi bật offline.
    await cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'reload' })));
    // Cache đúng bản CDN gốc. Nếu CDN mất kết nối, dùng bản trùng khớp được
    // đóng gói sẵn; gián đoạn CDN không làm hỏng quá trình cài đặt PWA.
    // URL CDN là khóa cache bổ sung của chính nội dung jsPDF 2.5.1 đã tải từ CDN.
    // Dùng bản cục bộ đã xác thực để tránh phát sinh request bên thứ ba từ thiết bị.
    const copy = await cache.match(LOCAL_JSPDF);
    if (!copy) throw new Error('Thiếu jsPDF cục bộ');
    await cache.put(CDN, copy.clone());
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  // Không chặn/ghi cache blob ảnh, PDF, dữ liệu POST hoặc request lạ.
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const normalized = new URL(url.href);
  normalized.search = '';
  normalized.hash = '';
  const href = normalized.href;
  const isAppPage = request.mode === 'navigate' &&
    (href === localURL('./') || href === localURL('./index.html'));
  if (isAppPage) {
    // App shell đồng bộ với phiên bản SW đang chạy; không trộn index mới
    // với vendor/manifest cũ. Phiên bản mới được tải trong install.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(localURL('./index.html'))) || fetch(request);
    })());
    return;
  }
  if (!STATIC_URLS.has(href) && href !== CDN) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(href);
    if (hit) return hit;
    // Phục hồi cache CDN bằng bản cục bộ (cùng dữ liệu) thay vì gửi thông tin ra ngoài.
    if (href === CDN) {
      const local = await cache.match(LOCAL_JSPDF) || await fetch(LOCAL_JSPDF);
      if (local.ok) await cache.put(CDN, local.clone());
      return local;
    }
    const response = await fetch(request);
    if (response.ok) await cache.put(href, response.clone());
    return response;
  })());
});
