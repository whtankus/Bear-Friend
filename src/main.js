import './style.css';
import { Game } from './game/Game.js';

const status = document.querySelector('#status');
const errorBox = document.querySelector('#error');

try {
  const game = new Game(document.querySelector('#game-root'), {
    onReady: () => { status.textContent = 'Meadow ready · Explore freely'; },
  });
  await game.start();
  window.addEventListener('beforeunload', () => game.destroy(), { once: true });
} catch (error) {
  console.error(error);
  status.textContent = 'The meadow could not start';
  errorBox.textContent = error?.message || 'Unknown startup error';
  errorBox.classList.add('visible');
}
