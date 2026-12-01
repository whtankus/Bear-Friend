import { clamp } from '../core/util.js';
import { poseBear } from './CharacterAnimation.js';

// A companion that eases into a back-right follow position, catches up without
// teleporting, and naturally faces the player while idle.
export class CompanionController {
  constructor(bear, terrain) {
    this.bear = bear;
    this.terrain = terrain;
    this.speed = 0;
    this._walkBlend = 0;
  }

  reset() {
    const root = this.bear.root;
    root.position.set(-2.5, this.terrain.height(-2.5, 8), 8);
    this.speed = 0;
    this._walkBlend = 0;
  }

  // ix/iz: interpolated player position; face: player facing angle.
  update(dt, tm, ix, iz, face, boundX, boundZ, emotes) {
    const root = this.bear.root;
    const tx = ix - Math.sin(face) * 2.2 + Math.cos(face) * 1.7;
    const tz = iz - Math.cos(face) * 2.2 - Math.sin(face) * 1.7;
    const dx = tx - root.position.x;
    const dz = tz - root.position.z;
    const distance = Math.hypot(dx, dz);

    // A small dead zone prevents jitter; acceleration is softened near target.
    let targetSpeed = 0;
    if (distance > 1.65) {
      const catchUp = clamp((distance - 1.45) * 1.7, 0, 1);
      targetSpeed = Math.min(9.5, (3.2 + distance * 1.15) * catchUp);
      const travel = Math.min(distance, targetSpeed * dt);
      root.position.x += (dx / distance) * travel;
      root.position.z += (dz / distance) * travel;
    }
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-7 * dt));
    this._walkBlend += (clamp(this.speed / 4.5, 0, 1) - this._walkBlend) * (1 - Math.exp(-8 * dt));

    const faceX = this.speed > 0.35 ? dx : ix - root.position.x;
    const faceZ = this.speed > 0.35 ? dz : iz - root.position.z;
    if (Math.hypot(faceX, faceZ) > 0.04) {
      const desired = Math.atan2(faceX, faceZ);
      let delta = desired - root.rotation.y;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      root.rotation.y += delta * (1 - Math.exp(-6.5 * dt));
    }

    root.position.x = clamp(root.position.x, -boundX, boundX);
    root.position.z = clamp(root.position.z, -boundZ, boundZ);
    root.position.y = this.terrain.height(root.position.x, root.position.z);

    const companionSpeed = this._walkBlend * 4.5;
    poseBear(this.bear, dt, companionSpeed, false, 0, 0, tm, {
      grounded: true,
      run: this.speed > 6.2,
    });
    if (this._walkBlend < 0.12) emotes.applyDelayed(this.bear);
  }
}
