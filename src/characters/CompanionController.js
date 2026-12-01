import { clamp } from '../core/util.js';
import { poseBear } from './CharacterAnimation.js';

// The cream bear that follows the player (to their back-right) and mirrors the
// player's current emote a moment later when standing still.
export class CompanionController {
  constructor(bear, terrain) {
    this.bear = bear;
    this.terrain = terrain;
  }

  reset() {
    this.bear.root.position.set(-2.5, this.terrain.height(-2.5, 8), 8);
  }

  // ix/iz: interpolated player position; face: player facing angle.
  update(dt, tm, ix, iz, face, boundX, boundZ, emotes) {
    const cb = this.bear.root;
    const tx = ix - Math.sin(face) * 2.2 + Math.cos(face) * 1.7;
    const tz = iz - Math.cos(face) * 2.2 - Math.sin(face) * 1.7;
    const dx = tx - cb.position.x, dz = tz - cb.position.z, d = Math.hypot(dx, dz);
    let cs = 0;
    if (d > 2.2) {
      cs = Math.min(d * 1.8, 9.5);
      cb.position.x += dx / d * cs * dt;
      cb.position.z += dz / d * cs * dt;
    }
    const f = cs > .5 ? Math.atan2(dx, dz) : Math.atan2(ix - cb.position.x, iz - cb.position.z);
    let df = f - cb.rotation.y;
    df = Math.atan2(Math.sin(df), Math.cos(df));
    cb.rotation.y += df * (1 - Math.exp(-8 * dt));
    cb.position.x = clamp(cb.position.x, -boundX, boundX);
    cb.position.z = clamp(cb.position.z, -boundZ, boundZ);
    cb.position.y = this.terrain.height(cb.position.x, cb.position.z);
    poseBear(this.bear, dt, cs, false, 0, 0, tm);
    if (cs < .5) emotes.applyDelayed(this.bear);
  }
}
