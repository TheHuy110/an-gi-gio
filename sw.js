// Mạng trước, bộ nhớ đệm chỉ dùng khi mất mạng: đẩy code mới lên là mọi người có ngay, không cần đổi số phiên bản.
const CACHE = 'an-gi-gio-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Chỉ lưu file của trang và thư viện CDN; dữ liệu Supabase, bản đồ, tìm địa chỉ đi thẳng ra mạng.
  const own = url.origin === self.location.origin;
  if (request.method !== 'GET' || !(own || url.hostname === 'cdn.jsdelivr.net')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // 'no-cache': hỏi lại máy chủ, bỏ qua 10 phút đệm của GitHub Pages.
      const response = await fetch(request, own ? { cache: 'no-cache' } : {});
      if (response.ok || response.type === 'opaque') event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: own });
      if (saved) return saved;
      throw error;
    }
  })());
});
