import * as THREE from 'three';
import { requireElement } from '../core/util.js';
import { EMOTES } from '../interactions/Emotes.js';

// Top-bar stats, floating reaction text, the tool buttons, the garden/room
// button and the keyboard shortcuts (Escape, E, 1-9).
export class HUD {
  constructor(game) {
    this.game = game;
    this.cp = requireElement('cp');
    this.lv = requireElement('lv');
    this.pname = requireElement('pname');
    this.qdot = requireElement('qdot');
    this.fdot = requireElement('fdot');
    this.modeButton = requireElement('mode');
    this._proj = new THREE.Vector3();
    this._floaters = new Set();
    const disposer = game.disposer;
    disposer.add(() => { this._floaters.forEach((el) => el.remove()); this._floaters.clear(); });
    disposer.on(requireElement('tools'), 'click', (e) => {
      const b = e.target.closest('[data-p]');
      if (!b) return;
      game.audio.tone(660, .06, .04);
      const k = b.dataset.p;
      if (k === 'emotes') game.emotes.toggleTray();
      else if (k === 'chant') game.chant.call();
      else if (k === 'multiplayer') game.multiplayer?.toggle();
      else game.menus.current === k ? game.menus.close() : game.menus.open(k);
    });
    disposer.on(window, 'keydown', (e) => {
      if (/INPUT/.test(e.target.tagName || '')) return;
      if (e.code === 'Escape') game.menus.close();
      if (e.code === 'KeyE') game.emotes.toggleTray();
      if (e.code === 'KeyC') game.chant.call();
      if (e.code === 'KeyJ') game.menus.current === 'journal' ? game.menus.close() : game.menus.open('journal');
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= EMOTES.length) game.emotes.play(EMOTES[n - 1][0]);
    });
    disposer.on(this.modeButton, 'click', (e) => {
      e.stopPropagation();
      game.audio.tone(660, .06, .04);
      game.setMode(game.terrain.mode === 'room' ? 'garden' : 'room');
      if (game.terrain.mode === 'garden') game.quests.track('visit');
    });
    disposer.on(this.modeButton, 'pointerdown', (e) => e.stopPropagation());
  }

  setModeLabel(mode) {
    this.modeButton.textContent = mode === 'room' ? '🌳' : '🏠';
    this.modeButton.title = mode === 'room' ? 'Go to the garden' : 'Back to the room';
  }

  refresh() {
    const g = this.game, Q = g.save.data, profile = g.account?.profile;
    this.cp.textContent = Q.cp;
    this.lv.textContent = g.quests.level;
    this.pname.textContent = profile?.display_name || profile?.username || Q.name;
    const streak = document.getElementById('streak-count');
    const flowers = document.getElementById('flower-count');
    const hearts = document.getElementById('heart-count');
    if (streak) streak.textContent = String(Math.max(0, Number(profile?.login_streak) || 0));
    if (flowers) flowers.textContent = String(Math.max(0, Number(profile?.garden_flower_count) || 0));
    if (hearts) hearts.textContent = Number(profile?.heart_count || 0).toLocaleString();
    this.qdot.style.display = g.quests.hasClaimable() ? 'block' : 'none';
    this.fdot.style.display = Q.rq.length ? 'block' : 'none';
  }

  floatUp(text, dx = 0) {
    const g = this.game, P = g.player.physics, vp = this._proj;
    vp.set(P.x, P.y + 3.5, P.z).project(g.camera);
    const el = document.createElement('div');
    el.className = 'fl';
    el.textContent = text;
    el.style.left = ((vp.x * .5 + .5) * innerWidth + dx) + 'px';
    el.style.top = ((-vp.y * .5 + .5) * innerHeight) + 'px';
    document.body.appendChild(el);
    this._floaters.add(el);
    g.disposer.timeout(() => { el.remove(); this._floaters.delete(el); }, 1500);
  }
}
