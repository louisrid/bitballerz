const CACHE = 'bitballerz-v28';
const CORE = ['./', './index.html', './src/style.css?v=28', './src/game.js?v=28', './manifest.webmanifest', './assets/images/pitch-fallback.svg', './assets/images/splash.svg?v=28', './assets/images/guide.webp?v=28', './assets/images/speech-bubble.webp?v=28', './assets/icons/icon-180.png', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/ui/wordmark.svg?v=28', './assets/ui/loading.svg?v=28', './assets/ui/back.svg?v=28', './assets/ui/coming-soon.svg?v=28', './assets/ui/refresh-label.svg?v=28', './assets/ui/close-label.svg?v=28', './assets/ui/menu-icon.svg?v=28', './assets/ui/close-icon.svg?v=28', './assets/ui/refresh-icon.svg?v=28'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE.map(path => new Request(new URL(path, self.location.href), {cache: 'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('bitballerz-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.searchParams.has('refresh')) {
    event.respondWith(fetch(event.request, {cache: 'no-store'}));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const navigation = event.request.mode === 'navigate';
    const asset = !navigation && (url.searchParams.has('v') || url.pathname.includes('/assets/'));
    if (asset && event.request.cache !== 'reload' && event.request.cache !== 'no-store') {
      const cached = await cache.match(event.request);
      if (cached) return cached;
    }
    try {
      const response = await fetch(event.request, {cache: 'no-cache'});
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch {
      return (await cache.match(event.request)) || (navigation ? await cache.match('./index.html') : Response.error());
    }
  })());
});
