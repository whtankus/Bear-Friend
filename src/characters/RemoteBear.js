import * as THREE from 'three';
import { applyBearAccessory, applyBearColor } from './Bear.js';
import { applyEmote, poseBear } from './CharacterAnimation.js';
import { clamp } from '../core/util.js';

function createNameplate(name) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.88)';
  ctx.strokeStyle = 'rgba(130, 155, 130, 0.6)';
  ctx.lineWidth = 3;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(16, 10, 224, 44, 22);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(16, 10, 224, 44);
  }
  ctx.fillStyle = '#294c3c';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((name || 'Bear').slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, 2.35, 0);
  sprite.scale.set(2.2, 0.55, 1);
  sprite.name = 'remote-bear-nameplate';
  return { sprite, tex, mat };
}

// Remote connected player bear with smooth state interpolation,
// appearance sync, emote playback, and floating nameplate.
export class RemoteBear {
  constructor(game, id, initialState = {}) {
    this.game = game;
    this.id = id;
    this.bear = game.bearFactory.makeBear(0xa1704a, 0xdcb78f, false, (id.length % 7) * 0.6, 0x7e5236);
    this.bear.root.name = `remote-bear-${id}`;

    this.state = {
      name: 'Friend',
      mode: 'room',
      x: 0, y: 0, z: 5,
      vx: 0, vy: 0, vz: 0,
      face: Math.PI,
      grounded: true,
      run: false,
      sit: false,
      fur: 0,
      acc: 0,
      emote: null,
      emoteT: 0,
      handPartner: null,
      handSide: 0,
      ...initialState,
    };

    this.curX = this.state.x;
    this.curY = this.state.y;
    this.curZ = this.state.z;
    this.curFace = this.state.face;
    this.lastPacketAt = Date.now();
    this._fur = -1;
    this._acc = -1;
    this._labelName = '';
    this._nameplate = null;

    this.applyAppearance(this.state.fur, this.state.acc, this.state.name);
    this.bear.root.position.set(this.curX, this.curY, this.curZ);
    this.bear.root.rotation.y = this.curFace;
  }

  applyAppearance(fur, acc, name) {
    const f = typeof fur === 'number' ? fur : 0;
    const a = typeof acc === 'number' ? acc : 0;
    const label = (name || 'Friend').slice(0, 12);
    if (f !== this._fur) {
      this._fur = f;
      applyBearColor(this.bear, f);
    }
    if (a !== this._acc) {
      this._acc = a;
      applyBearAccessory(this.bear, a);
    }
    if (label !== this._labelName) {
      this._labelName = label;
      if (this._nameplate) {
        this.bear.root.remove(this._nameplate.sprite);
        this._nameplate.tex.dispose();
        this._nameplate.mat.dispose();
        this._nameplate = null;
      }
      const plate = createNameplate(label);
      if (plate) {
        this._nameplate = plate;
        this.bear.root.add(plate.sprite);
      }
    }
  }

  pushState(next) {
    Object.assign(this.state, next);
    this.lastPacketAt = Date.now();
    this.applyAppearance(this.state.fur, this.state.acc, this.state.name);
    if (Math.hypot(this.state.x - this.curX, this.state.z - this.curZ) > 14) {
      this.curX = this.state.x;
      this.curY = this.state.y;
      this.curZ = this.state.z;
      this.curFace = this.state.face;
    }
  }

  update(dt, tm, localMode) {
    const s = this.state;
    const visible = s.mode === localMode;
    this.bear.root.visible = visible;
    if (!visible) return;

    // Dead-reckon slightly within 120ms to hide network interval gaps without overshooting.
    const age = clamp((Date.now() - this.lastPacketAt) / 1000, 0, 0.12);
    const targetX = s.x + s.vx * age;
    const targetY = s.y + (s.grounded ? 0 : s.vy * age);
    const targetZ = s.z + s.vz * age;

    const posAlpha = 1 - Math.exp(-15 * Math.max(0, dt));
    this.curX += (targetX - this.curX) * posAlpha;
    this.curY += (targetY - this.curY) * posAlpha;
    this.curZ += (targetZ - this.curZ) * posAlpha;

    const dFace = Math.atan2(Math.sin(s.face - this.curFace), Math.cos(s.face - this.curFace));
    this.curFace += dFace * (1 - Math.exp(-16 * Math.max(0, dt)));

    this.bear.root.position.set(this.curX, this.curY, this.curZ);
    this.bear.root.rotation.y = this.curFace;

    const speed = Math.hypot(s.vx, s.vz);
    poseBear(this.bear, dt, speed, !s.grounded, 0, s.vy, tm, {
      grounded: s.grounded,
      run: !!s.run,
      sit: !!s.sit,
      handSide: s.handPartner ? s.handSide : 0,
    });
    if (s.emote) {
      s.emoteT = (s.emoteT || 0) + dt;
      if (s.emoteT < 2.6) applyEmote(this.bear, s.emote, s.emoteT);
      else s.emote = null;
    }
  }

  dispose() {
    if (this._nameplate) {
      this.bear.root.remove(this._nameplate.sprite);
      this._nameplate.tex.dispose();
      this._nameplate.mat.dispose();
      this._nameplate = null;
    }
    this.game.scene.remove(this.bear.root);
  }
}
