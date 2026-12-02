// The loading screen stays visible until gameplay is added.
const game = document.getElementById('game');
const pitch = new Image();
pitch.onerror = () => game.classList.add('fallback');
pitch.src = './assets/images/splash.webp';
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}
