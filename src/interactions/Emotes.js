import { applyEmote } from '../characters/CharacterAnimation.js';
import { requireElement } from '../core/util.js';

export const EMOTES = [
  ['wave', '👋', 'Wave', [659, 784]], ['hug', '🤗', 'Hug', [392, 523, 659]], ['kiss', '💋', 'Kiss', [880, 1047]],
  ['flykiss', '😘', 'Blow kiss', [1047, 1319, 1568]], ['hands', '🫶', 'Open arms', [523, 659]],
  ['dance', '💃', 'Dance', [523, 659, 784, 659, 880, 784]], ['clap', '👏', 'Clap', [880, 880, 988]],
  ['peekaboo', '🙈', 'Peekaboo', [659, 523, 784]], ['feed', '🍓', 'Snack', [784, 988]], ['sleep', '💤', 'Sleep', [392, 330, 262]],
];
const FLOATERS = {
  hug: ['💗', '💕', '💖'], kiss: ['💋', '💗'], flykiss: ['😘', '💗', '✨'], dance: ['♪', '♫', '✨'], clap: ['👏', '✨'],
  peekaboo: ['🙈', '👀'], feed: ['🍓', '😋'], sleep: ['💤', '💤', '💤'],
};
export class Emotes {
  constructor(game) {
    this.game = game; this.id = null; this.t = 0; this.dur = 2.4;
    this.tray = requireElement('tray');
    this.tray.innerHTML = EMOTES.map((x) => '<button data-e="' + x[0] + '" title="' + x[2] + '">' + x[1] + '<small>' + x[2] + '</small></button>').join('');
    game.disposer.on(this.tray, 'click', (e) => {
      const b = e.target.closest('[data-e]');
      if (b) this.play(b.dataset.e);
    });
  }
  toggleTray() { this.tray.classList.toggle('on'); }
  play(id) {
    const g = this.game, d = EMOTES.find((x) => x[0] === id);
    if (!d) return;
    this.id = id; this.t = 0; this.dur = id === 'sleep' ? 4 : 2.4;
    g.audio.notes(d[3], .12, .05);
    (FLOATERS[id] || [d[1]]).forEach((e, i) => g.disposer.timeout(() => g.hud.floatUp(e, (i - 1) * 26), i * 220));
    g.quests.track(id);
    if (id === 'kiss' || id === 'flykiss') g.quests.track('kiss');
  }
  updatePlayer(dt, bear, speed, air) {
    if (!this.id) return;
    this.t += dt;
    if (this.t > this.dur || speed > 1.5 || air) this.id = null;
    else applyEmote(bear, this.id, this.t);
  }
  applyDelayed(bear) { if (this.id) applyEmote(bear, this.id, this.t + .3); }
}
