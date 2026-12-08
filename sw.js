const VERSION = '199';
// V1.9.9 revision 2 (dot reveal + shared edge width): a changed worker re-installs and reloads the shell cache.
const CACHE = 'bitballerz-v' + VERSION;
const versioned = paths => paths.map(path => './' + path + '?v=' + VERSION);
const shell = [
  ...versioned([
    'manifest.webmanifest', 'assets/brand/mark.png', 'assets/fonts/Utendo-Bold.ttf',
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
      ? new Response('<!doctype html><html lang="en-GB"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#000000"><title>bitballerz</title><style>@font-face{font-family:Utendo;src:url(/assets/fonts/Utendo-Bold.ttf?v=199);font-weight:700}html{background:#000;color:#fff;font-family:Utendo,Arial,sans-serif;font-weight:700;--text-subheader:18px}body{box-sizing:border-box;margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center}button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-width:96px;min-height:96px;padding:12px;background:transparent;color:#fff;border:0;font:inherit;font-size:var(--text-subheader);text-transform:lowercase}button svg{display:block;width:64px;height:64px}button[aria-busy=true] svg{animation:retry-spin .65s linear infinite;transform-origin:center}@keyframes retry-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){button[aria-busy=true] svg{animation:none;opacity:.55}}button:focus-visible{outline:2px solid #fff;outline-offset:4px}</style><body><button id="retry" aria-label="Retry loading game" onclick="if(this.disabled)return;this.disabled=true;this.setAttribute(&quot;aria-busy&quot;,&quot;true&quot;);const u=new URL(location.href);u.searchParams.set(&quot;refresh&quot;,Date.now());setTimeout(()=>location.replace(u.href),450);setTimeout(()=>{this.disabled=false;this.removeAttribute(&quot;aria-busy&quot;)},3000)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10a8 8 0 1 0-2 8.2M20 4v6h-6"/></svg><span>retry</span></button></body></html>', {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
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
