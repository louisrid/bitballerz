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
