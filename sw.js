const CACHE = 'bitballerz-v42';
const VERSION = '42';
const versioned = paths => paths.map(path => './' + path + '?v=' + VERSION);
const shell = [
  './', './index.html', './gallery.html',
  ...versioned([
    'manifest.webmanifest',
    ...['typography.css', 'style.css', 'game.js', 'labels.mjs', 'badges.mjs', 'practice.mjs'].map(name => 'src/' + name),
    'assets/fonts/Anton-Regular.woff2',
    'assets/images/guide.webp', 'assets/images/speech-bubble.webp',
    ...['arrow-left', 'arrow-right', 'chevron-left', 'chevron-right', 'search', 'dice', 'check', 'settings',
      'users', 'menu', 'close', 'refresh', 'play', 'profile', 'whistle'].map(name => 'assets/ui/' + name + '-icon.svg'),
  ]),
  ...[180, 192, 512].map(size => './assets/icons/icon-' + size + '.png'),
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(shell.map(path => new Request(new URL(path, self.location.href), {cache: 'reload'})));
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
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/functions/')) return;
  if (url.searchParams.has('refresh')) {
    event.respondWith(fetch(request, {cache: 'no-store'}));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const navigation = request.mode === 'navigate';
    if (!navigation && url.searchParams.has('v') && !['reload', 'no-store'].includes(request.cache)) {
      const cached = await cache.match(request);
      if (cached) return cached;
    }
    try {
      const response = await fetch(request, {cache: 'no-cache'});
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return await cache.match(request, {ignoreSearch: navigation}) ||
        (navigation ? await cache.match('./index.html') : Response.error());
    }
  })());
});
