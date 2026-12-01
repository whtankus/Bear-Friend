import './style.css';
import { Game } from './core/Game.js';
import { AccountManager } from './systems/AccountManager.js';

// Entry point: create the game, start it, and tear it down on hot reload.
// All game logic lives in the modules under src/ (see README.md).

function showFatalError(err, message) {
  console.error(err);
  const loading = document.getElementById('loading-screen');
  if (loading) loading.classList.add('is-ready');
  const el = document.getElementById('err');
  if (!el) return;
  el.textContent = message || 'Bear-Friend could not start. Your browser may not support WebGL; try another browser or reload.';
  el.style.display = 'flex';
}

let game = null;
const account = new AccountManager({
  onAuthenticated: (session) => {
    try {
      game = new Game({ onFatalError: showFatalError, account: session });
      game.start();
      // The loader remains visible until the first frame has rendered.
      requestAnimationFrame(() => {
        const loading = document.getElementById('loading-screen');
        if (loading) loading.classList.add('is-ready');
      });
    } catch (err) {
      showFatalError(err);
    }
  },
  onSignedOut: () => window.location.reload(),
});

account.initialize().catch((err) => {
  console.error('Account initialization failed:', err);
  account.showLogin(err?.message || 'Could not connect to Cute Bunny. Check your connection and retry.');
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    account.dispose();
    if (game) game.dispose();
  });
}
