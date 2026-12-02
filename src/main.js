import './style.css';
import { Game } from './core/Game.js';
import { AccountManager } from './systems/AccountManager.js';
import { setupGamePlatform } from './platform.js';

// Entry point: create the game, start it, and tear it down on hot reload.
function showFatalError(err, message) {
  console.error(err);
  disposePlatform();
  const loading = document.getElementById('loading-screen');
  if (loading) loading.classList.add('is-ready');
  const el = document.getElementById('err');
  if (!el) return;
  el.textContent = message || 'Bear-Friend could not start. Your browser may not support WebGL; try another browser or reload.';
  el.style.display = 'flex';
}

let game = null;
let account = null;
let disposePlatform = () => {};
disposePlatform = setupGamePlatform();
function startGame(session = null) {
  try {
    game = new Game({ onFatalError: showFatalError, account: session });
    game.start();
    requestAnimationFrame(() => {
      const loading = document.getElementById('loading-screen');
      if (loading) loading.classList.add('is-ready');
    });
  } catch (err) {
    showFatalError(err);
  }
}

if (document.getElementById('auth-screen')) {
  account = new AccountManager({
    onAuthenticated: (session) => startGame(session),
    onSignedOut: () => window.location.reload(),
  });
  account.initialize().catch((err) => {
    console.error('Account initialization failed:', err);
    account.showLogin(err?.message || 'Could not connect to Cute Bunny. Check your connection and retry.');
  });
} else {
  startGame();
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposePlatform();
    if (account) account.dispose();
    if (game) game.dispose();
  });
}
