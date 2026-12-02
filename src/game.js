// Game entry point. The splash stays visible until gameplay is added.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}
