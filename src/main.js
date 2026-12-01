import './style.css';
import { Game } from './core/Game.js';

// Create the modular game and dispose it cleanly during Vite hot reload.
function showFatalError(err, message) {
  console.error('[Bear-Friend]', err);
  const el = document.getElementById('err');
  if (!el) return;
  el.textContent = message || 'Bear-Friend could not start. Your browser may not support WebGL; try another browser or reload.';
  el.style.display = 'flex';
}

let game = null;
try {
  game = new Game({ onFatalError: showFatalError });
  game.start();
} catch (err) {
  showFatalError(err);
}

if (import.meta.hot) import.meta.hot.dispose(() => game?.dispose());
