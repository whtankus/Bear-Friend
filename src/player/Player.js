import { PlayerPhysics } from './PlayerPhysics.js';
import { poseBear } from '../characters/CharacterAnimation.js';

// Ties the physics state to the bear mesh: fixed-step update, per-frame
// interpolation, locomotion pose, emote layering, footstep / jump / landing
// sounds and quest tracking. After update(), `ix/iy/iz` hold the interpolated
// position the rest of the frame (camera, companions, particles) uses.
export class Player {
  constructor(game, bear) {
    this.game = game;
    this.bear = bear;
    this.physics = new PlayerPhysics(game.terrain);
    this.ix = 0; this.iy = 0; this.iz = 0;
    this._axes = { mx: 0, mz: 0, run: false };
  }

  fixedUpdate(dt) {
    const g = this.game;
    this.physics.snapshot();
    g.input.read(this._axes);
    this.physics.step(dt, this._axes, g.cameraRig.yaw, g.room.colliders);
  }

  update(dt, alpha, tm) {
    const g = this.game, P = this.physics, bear = this.bear;
    const ix = P.px + (P.x - P.px) * alpha, iy = P.py + (P.y - P.py) * alpha, iz = P.pz + (P.z - P.pz) * alpha;
    this.ix = ix; this.iy = iy; this.iz = iz;
    const sp = Math.hypot(P.vx, P.vz), air = !P.ground;
    bear.root.position.set(ix, iy, iz);
    bear.root.rotation.y = P.pf + Math.atan2(Math.sin(P.face - P.pf), Math.cos(P.face - P.pf)) * alpha;
    P.sq = Math.max(0, P.sq - dt * 1.6);
    poseBear(bear, dt, sp, air, P.sq, P.vy, tm);
    g.emotes.updatePlayer(dt, bear, sp, air);
    {
      const sg = Math.sin(bear.ph) > 0;
      if (sg !== bear.sg) {
        bear.sg = sg;
        if (P.ground && sp > 1.5) g.audio.tone(150 + g.rng() * 40, .05, .02, 'triangle');
      }
    }
    if (P.ev) {
      if (P.ev === 'j') { g.audio.tone(420, .18, .05, 'sine', 0, 1.7); g.quests.track('jump'); }
      else g.audio.tone(170, .09, .04, 'triangle', 0, .6);
      P.ev = null;
    }
  }
}
