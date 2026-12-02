// Browser platform integration: PWA install, offline app shell and landscape-first play.
export function setupGamePlatform() {
  const cleanups = [];
  const listen = (target, event, handler, options) => {
    if (typeof target?.addEventListener !== 'function') return;
    target.addEventListener(event, handler, options);
    cleanups.push(() => target.removeEventListener?.(event, handler, options));
  };

  let installPrompt = null;
  const installButton = document.getElementById('install-app');
  const onInstallPrompt = (event) => {
    event.preventDefault();
    installPrompt = event;
    installButton?.classList.add('is-available');
  };
  listen(window, 'beforeinstallprompt', onInstallPrompt);
  listen(window, 'appinstalled', () => {
    installPrompt = null;
    installButton?.classList.remove('is-available');
  });
  listen(installButton, 'click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    installButton?.classList.remove('is-available');
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => console.warn('Service worker registration failed:', error));
  }

  const gate = document.getElementById('landscape-gate');
  const dismiss = document.getElementById('landscape-dismiss');
  let dismissed = false;
  const standalone = () => (typeof window.matchMedia === 'function' && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true;
  const updateOrientation = () => {
    const portraitTouch = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches
      : false;
    gate?.classList.toggle('is-visible', portraitTouch && !dismissed);
  };
  const tryLandscape = async () => {
    dismissed = false;
    try {
      if (screen.orientation?.lock) await screen.orientation.lock('landscape');
    } catch { /* Browser requires a user gesture or does not support orientation lock. */ }
    updateOrientation();
  };
  listen(window, 'resize', updateOrientation);
  listen(window, 'orientationchange', updateOrientation);
  listen(dismiss, 'click', () => { dismissed = true; gate?.classList.remove('is-visible'); });
  listen(window, 'pageshow', () => {
    updateOrientation();
    if (standalone()) tryLandscape();
  });
  listen(document, 'visibilitychange', () => { if (!document.hidden && standalone()) tryLandscape(); });
  if (standalone()) tryLandscape();
  else updateOrientation();

  return () => cleanups.forEach(remove => remove());
}
