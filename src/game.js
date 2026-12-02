// Keep the splash mounted, and never switch its loading lettering after first paint.
const refreshButton = document.getElementById('refresh-game');
const entryURL = new URL('./', location.href);
const version = document.querySelector('meta[name="bitballerz-version"]').content;
const cacheName = 'bitballerz-v' + version;
const currentURL = new URL(location.href);
if (currentURL.searchParams.has('refresh')) {
  currentURL.searchParams.delete('refresh');
  history.replaceState(null, '', currentURL.href);
}
let registrationPromise = Promise.resolve(null);
if ('serviceWorker' in navigator) {
  registrationPromise = navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => null);
}
const shell = [
  './', './index.html', './src/style.css?v=' + version, './src/game.js?v=' + version,
  './manifest.webmanifest', './assets/images/splash.webp?v=' + version, './assets/images/home.webp?v=' + version, './assets/images/pitch-fallback.svg',
  './assets/icons/icon-180.png', './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/ui/wordmark.svg?v=' + version, './assets/ui/loading.svg?v=' + version, './assets/ui/play.svg?v=' + version, './assets/ui/back.svg?v=' + version, './assets/ui/coming-soon.svg?v=' + version, './assets/ui/refresh-label.svg?v=' + version, './assets/ui/close-label.svg?v=' + version, './assets/ui/menu-icon.svg?v=' + version, './assets/ui/close-icon.svg?v=' + version, './assets/ui/refresh-icon.svg?v=' + version
];
function freshURL(path, token) {
  const url = new URL(path, entryURL);
  url.searchParams.set('refresh', token);
  return url;
}
async function fetchFresh(path, token) {
  const response = await fetch(freshURL(path, token), { cache: 'no-store', credentials: 'same-origin' });
  if (!response.ok) throw new Error('Unable to refresh ' + path);
  return response;
}
refreshButton.addEventListener('click', async () => {
  if (refreshButton.disabled) return;
  refreshButton.disabled = true;
  refreshButton.setAttribute('aria-busy', 'true');
  refreshButton.title = 'Refreshing game';
  const token = Date.now().toString();
  let navigating = false;
  try {
    const response = await fetchFresh('./', token);
    const latestDoc = new DOMParser().parseFromString(await response.clone().text(), 'text/html');
    const latestVersion = latestDoc.querySelector('meta[name="bitballerz-version"]')?.content;
    if (!latestVersion || !latestDoc.querySelector('#game')) throw new Error('Invalid game response');
    const registration = await registrationPromise;
    if (registration) await registration.update().catch(() => {});
    if (latestVersion !== version) {
      // Only navigate for a genuine version change. Warm the new splash first.
      const urls = [...latestDoc.querySelectorAll('link[rel="stylesheet"], link[rel="preload"][as="image"], script[src]')]
        .map(node => node.getAttribute('href') || node.getAttribute('src'))
        .filter(Boolean).filter(path => new URL(path, entryURL).origin === entryURL.origin);
      await Promise.allSettled(urls.map(path => fetch(new URL(path, entryURL), {cache: 'reload'})));
      navigating = true;
      location.replace(freshURL('./', token).href);
      return;
    }
    // Revalidate and refresh the offline shell without deleting the active cache,
    // unregistering the worker, reloading the document or interrupting animation.
    if ('caches' in window) {
      const updates = await Promise.all(shell.map(async path => {
        const fresh = path === './' ? response.clone() : await fetchFresh(path, token);
        return [new URL(path, entryURL).href, fresh];
      }));
      const cache = await caches.open(cacheName);
      await Promise.all(updates.map(([url, fresh]) => cache.put(url, fresh)));
    }
    refreshButton.title = 'Game is up to date';
    refreshButton.setAttribute('aria-label', 'Refresh game to latest version');
  } catch (error) {
    refreshButton.title = 'Refresh unavailable. Check your internet connection.';
    refreshButton.setAttribute('aria-label', refreshButton.title);
    console.warn('Game refresh failed', error);
  } finally {
    if (!navigating) {
      refreshButton.disabled = false;
      refreshButton.removeAttribute('aria-busy');
    }
  }
});

const game = document.getElementById('game');
const loading = document.getElementById('loading-screen');
const home = document.getElementById('home-screen');
const match = document.getElementById('match-screen');
const menuButton = document.getElementById('menu-button');
const menu = document.getElementById('game-menu');
const play = document.getElementById('play-button');
const back = document.getElementById('back-button');
const closeMenu = document.getElementById('close-menu');
let currentScreen = 'loading';
function setMenu(open) {
  menu.hidden = !open;
  menuButton.setAttribute('aria-expanded', String(open));
}
function showScreen(screen) {
  currentScreen = screen;
  document.documentElement.dataset.screen = screen;
  game.setAttribute('aria-label', 'bitballerz ' + screen);
  loading.hidden = screen !== 'loading';
  home.hidden = screen !== 'home';
  match.hidden = screen !== 'match';
  menuButton.hidden = screen === 'loading';
  setMenu(false);
}
menuButton.addEventListener('click', () => setMenu(menu.hidden));
document.addEventListener('pointerdown', event => {
  if (!menu.hidden && !menu.contains(event.target) && !menuButton.contains(event.target)) setMenu(false);
});
closeMenu.addEventListener('click', () => { setMenu(false); menuButton.focus(); });
play.addEventListener('click', () => showScreen('match'));
back.addEventListener('click', () => showScreen('home'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !menu.hidden) { setMenu(false); menuButton.focus(); }
  else if (event.key === 'Escape' && currentScreen === 'match') showScreen('home');
});
showScreen('loading');
setTimeout(() => showScreen('home'), 2000);
