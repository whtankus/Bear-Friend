import { clamp } from '../core/util.js';

// Small deterministic character controller. Obstacles are circles on XZ;
// walkable surfaces are explicit rectangles or circles with flat/sloped tops.
export class PlayerPhysics {
  constructor(terrain) {
    this.terrain = terrain;
    this.x = 0; this.z = 6; this.y = terrain.height(0, 6);
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.ground = true;
    this.face = Math.PI;
    this.coy = 0; this.buf = 0; this.sq = 0;
    this.px = 0; this.py = 0; this.pz = 0; this.pf = 0;
    this.ev = null;
  }

  bufferJump() { this.buf = .14; }
  snapshot() { this.px = this.x; this.py = this.y; this.pz = this.z; this.pf = this.face; }

  resetTo(x, z) {
    this.x = x; this.z = z; this.y = this.terrain.height(x, z);
    this.vx = this.vz = this.vy = 0;
    this.ground = true; this.coy = 0; this.buf = 0;
    this.snapshot();
  }

  _resolveCircles(x, z, colliders, feetY) {
    // A player whose feet are above an obstacle's top can pass over it.
    // Repeated passes stabilise clusters and preserve movement along a wall.
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (const obstacle of colliders || []) {
        if (!obstacle || !Number.isFinite(obstacle.x) || !Number.isFinite(obstacle.z)) continue;
        if (Number.isFinite(obstacle.topY) && feetY >= obstacle.topY - .12) continue;
        const dx = x - obstacle.x, dz = z - obstacle.z;
        const distance = Math.hypot(dx, dz);
        const minimum = Math.max(0, Number(obstacle.r) || 0) + .48;
        if (distance >= minimum) continue;
        if (distance < 1e-5) {
          x += minimum;
          changed = true;
        } else {
          const push = (minimum - distance) / distance;
          x += dx * push;
          z += dz * push;
          changed = true;
        }
      }
      if (!changed) break;
    }
    return { x, z };
  }

  _resolveRectangles(x, z, colliders, axis, feetY) {
    // Axis-aligned solid bounds are used for room walls and furniture.
    // Expand by the bear's collision radius so its body cannot clip through edges.
    const radius = .48;
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (const obstacle of colliders || []) {
        if (!obstacle || !Number.isFinite(obstacle.minX) || !Number.isFinite(obstacle.maxX)
          || !Number.isFinite(obstacle.minZ) || !Number.isFinite(obstacle.maxZ)) continue;
        if (Number.isFinite(obstacle.topY) && feetY >= obstacle.topY - .12) continue;
        const minX = obstacle.minX - radius, maxX = obstacle.maxX + radius;
        const minZ = obstacle.minZ - radius, maxZ = obstacle.maxZ + radius;
        if (axis === 'x') {
          if (z < minZ || z > maxZ || x <= minX || x >= maxX) continue;
          const left = Math.abs(x - minX), right = Math.abs(maxX - x);
          x = left < right ? minX : maxX;
          changed = true;
        } else {
          if (x < minX || x > maxX || z <= minZ || z >= maxZ) continue;
          const near = Math.abs(z - minZ), far = Math.abs(maxZ - z);
          z = near < far ? minZ : maxZ;
          changed = true;
        }
      }
      if (!changed) break;
    }
    return { x, z };
  }

  _surfaceAt(x, z, platforms, terrainY) {
    let best = { y: terrainY, platform: null };
    for (const platform of platforms || []) {
      if (typeof platform.contains === 'function' && !platform.contains(x, z)) {
        continue;
      } else if (platform.shape === 'circle') {
        if (Math.hypot(x - platform.x, z - platform.z) > platform.radius) continue;
      } else if (x < platform.minX || x > platform.maxX || z < platform.minZ || z > platform.maxZ) {
        continue;
      }
      const y = typeof platform.heightAt === 'function' ? platform.heightAt(x, z) : platform.topY
        + (x - (platform.minX ?? x)) * (platform.slopeX || 0)
        + (z - (platform.minZ ?? z)) * (platform.slopeZ || 0);
      if (Number.isFinite(y) && y > best.y) best = { y, platform };
    }
    return best;
  }

  step(dt, input, yaw, colliders, platforms = []) {
    const mx = input.mx, mz = input.mz, run = input.run;
    const length = Math.hypot(mx, mz), magnitude = Math.min(1, length);
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    let targetX = 0, targetZ = 0;
    if (length > .05) {
      const wx = (cs * mx + sn * mz) / length;
      const wz = (-sn * mx + cs * mz) / length;
      const speed = (run ? 9 : 5.2) * magnitude;
      targetX = wx * speed; targetZ = wz * speed;
    }
    const acceleration = this.ground ? (length > .05 ? 40 : 48) : 14;
    const dx = targetX - this.vx, dz = targetZ - this.vz;
    const difference = Math.hypot(dx, dz), maxChange = acceleration * dt;
    if (difference <= maxChange) { this.vx = targetX; this.vz = targetZ; }
    else if (difference > 0) { this.vx += dx / difference * maxChange; this.vz += dz / difference * maxChange; }

    const wasGrounded = this.ground;
    const previousY = this.y;
    this.buf = Math.max(0, this.buf - dt);
    if (this.buf > 0 && (this.ground || this.coy > 0)) {
      this.vy = 9.2; this.ground = false; this.coy = 0; this.buf = 0; this.ev = 'j';
    }
    this.vy -= 26 * dt;
    this.y += this.vy * dt;

    const terrain = this.terrain;
    const bx = terrain.boundX, bz = terrain.boundZ;
    const oldX = this.x, oldZ = this.z;
    const nextX = clamp(oldX + this.vx * dt, -bx, bx);
    const nextZ = clamp(oldZ + this.vz * dt, -bz, bz);
    const feetY = Math.max(previousY, this.y);
    // Axis-separated collision lets the bear slide around circular and rectangular obstacles.
    const xCircle = this._resolveCircles(nextX, oldZ, colliders, feetY);
    const xResolved = this._resolveRectangles(xCircle.x, oldZ, colliders, 'x', feetY);
    const zCircle = this._resolveCircles(xResolved.x, nextZ, colliders, feetY);
    const zResolved = this._resolveRectangles(zCircle.x, zCircle.z, colliders, 'z', feetY);
    this.x = clamp(zResolved.x, -bx, bx);
    this.z = clamp(zResolved.z, -bz, bz);
    if (Math.abs(this.x - nextX) > .001) this.vx = 0;
    if (Math.abs(this.z - nextZ) > .001) this.vz = 0;

    const terrainY = terrain.height(this.x, this.z);
    const surface = this._surfaceAt(this.x, this.z, platforms, terrainY);
    const raisedSurface = surface.platform !== null;
    const crossedTop = raisedSurface && this.vy <= 0
      && previousY >= surface.y - .22 && this.y <= surface.y + .12;
    const steppedOnto = raisedSurface && wasGrounded && previousY >= terrainY - .12
      && surface.y - terrainY <= .62;
    const canStayOn = raisedSurface && wasGrounded && this.vy <= 0
      && previousY >= surface.y - .24 && this.y >= surface.y - .3;
    const landingY = (crossedTop || steppedOnto || canStayOn) ? surface.y : terrainY;

    if (this.y <= landingY || (this.ground && this.vy <= 0 && this.y - landingY < .3)) {
      if (!this.ground && this.vy < -5) { this.sq = Math.min(.35, -this.vy * .025); this.ev = 'l'; }
      this.y = landingY; this.vy = 0; this.ground = true; this.coy = .1;
    } else {
      this.ground = false;
      this.coy = Math.max(0, this.coy - dt);
    }

    if (Math.hypot(this.vx, this.vz) > .4) {
      const targetFace = Math.atan2(this.vx, this.vz);
      let delta = targetFace - this.face;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.face += delta * (1 - Math.exp(-14 * dt));
    }
  }
}
