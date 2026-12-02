// Use the official font when it is available to this device.
if (document.fonts) {
  document.fonts.load('400 26px "Name Smile"', 'loading...').then(faces => {
    if (faces.length && faces.some(face => face.status === 'loaded')) {
      document.documentElement.classList.add('official-font-ready');
    }
  }).catch(() => {});
}
// The loading screen stays visible until gameplay is added.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}

const refreshButton = document.getElementById('refresh-game');
const entryURL = new URL('./', location.href);
const currentURL = new URL(location.href);
// Remove the one-time cache-busting marker from the visible URL after loading.
if (currentURL.searchParams.has('refresh')) {
  currentURL.searchParams.delete('refresh');
  history.replaceState(null, '', currentURL.href);
}
refreshButton.addEventListener('click', async () => {
  if (refreshButton.disabled) return;
  refreshButton.disabled = true;
  refreshButton.setAttribute('aria-busy', 'true');
  try {
    const freshURL = new URL(entryURL);
    freshURL.searchParams.set('refresh', Date.now().toString());
    // Confirm connectivity before removing the offline copy.
    const response = await fetch(freshURL.href, { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) throw new Error('Server unavailable');
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.filter(reg => reg.scope === entryURL.href).map(reg => reg.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith('bitballerz-')).map(key => caches.delete(key)));
    }
    // Keep localStorage, IndexedDB, account sessions and other site data intact.
    location.replace(freshURL.href);
  } catch (error) {
    refreshButton.title = 'Refresh unavailable. Check your internet connection.';
    refreshButton.setAttribute('aria-label', refreshButton.title);
    refreshButton.disabled = false;
    refreshButton.removeAttribute('aria-busy');
    console.warn('Game refresh failed', error);
  }
});
