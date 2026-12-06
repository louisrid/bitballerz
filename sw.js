const VERSION = '119';
const CACHE = 'bitballerz-v' + VERSION;
const versioned = paths => paths.map(path => './' + path + '?v=' + VERSION);
const shell = [
  ...versioned([
    'manifest.webmanifest', 'assets/brand/mark.png', 'assets/fonts/Utendo-Regular.ttf', 'assets/fonts/Utendo-Bold.ttf',
    ...['viewport.css', 'typography.css', 'style.css', 'game.js', 'labels.mjs', 'badges.mjs'].map(name => 'src/' + name),
    ...['arrow-left', 'arrow-right', 'chevron-left', 'chevron-right', 'search', 'dice', 'check', 'settings',
      'users', 'menu', 'close', 'refresh'].map(name => 'assets/ui/' + name + '-icon.svg'),
  ]),
  ...versioned(['assets/icons/icon-180.png','assets/icons/icon-192.png','assets/icons/icon-512.png','assets/icons/icon-maskable-512.png','assets/brand/cover.png']),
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
  // Never replay a cached document or obsolete application code.
  if (request.mode === 'navigate' || /\.(?:html|mjs|js|css)$/.test(url.pathname) || url.searchParams.has('refresh')) {
    event.respondWith(fetch(request, {cache: 'no-store'}).catch(() => request.mode === 'navigate'
      ? new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#000000"><style>@font-face{font-family:Utendo;src:url(/assets/fonts/Utendo-Bold.ttf?v=119);font-weight:700}html{font-weight:700;background:#000;color:#fff;font-family:Utendo}body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center}button{padding:12px;border:0;border-radius:7px;font:inherit}</style><p>Unable to connect.</p><button onclick="location.reload()">Retry</button>', {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
      : Response.error()));
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const navigation = request.mode === 'navigate';
    if (!navigation && url.searchParams.has('v') && !['reload', 'no-store'].includes(request.cache) && !/\.(?:mjs|js|css)$/.test(url.pathname)) {
      const cached = await cache.match(request);
      if (cached) return cached;
    }
    try {
      const response = await fetch(request, {cache: 'no-cache'});
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return await cache.match(request) || Response.error();
    }
  })());
});
