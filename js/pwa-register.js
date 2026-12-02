// Register the root-scoped service worker without blocking game startup.
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(e => console.warn('[Pixel Blade] SW registration failed:', e)), {once:true});
