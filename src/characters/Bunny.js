import * as THREE from 'three';
import { clamp } from '../core/util.js';

// The white bunny hops around the player while respecting the meadow's solid
// obstacles. It remains a lightweight companion rather than a second player.
export class Bunny {
  constructor(scene, factory, terrain, rng) {
    this.terrain = terrain;
    this.rng = rng;
    this.t = 0;
    this.colliders = [];
    this.nextTarget = 0;
    this.tx = 4;
    this.tz = 9;
    this.colliders = [];
    const body = factory.mat(0xfff7f2);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.position.set(3, terrain.height(3, 9), 9);

    const outline = new THREE.MeshBasicMaterial({ color: 0xdcc9b4, side: THREE.BackSide });
    const blob = factory.blob.bind(factory), g = this.group;
    blob(g, body, .3, 0, .28, 0, 1, .85, 1.25, outline);
    blob(g, body, .2, 0, .5, .3, 1, 1, 1, outline);
    blob(g, body, .06, -.09, .88, .3, 1, 3.2, .8, outline);
    blob(g, body, .06, .09, .88, .3, 1, 3.2, .8, outline);
    blob(g, body, .1, 0, .3, -.35, 1, 1, 1, outline);
    blob(g, factory.eye, .035, -.08, .55, .47);
    blob(g, factory.eye, .035, .08, .55, .47);
    blob(g, factory.cheek, .05, 0, .46, .5, 1, .7, .5);
  }

  setColliders(colliders) {
    this.colliders = Array.isArray(colliders) ? colliders : [];
  }

  setColliders(colliders) {
    this.colliders = Array.isArray(colliders) ? colliders : [];
  }

  reset() {
    this.group.position.set(3, this.terrain.height(3, 8), 8);
    this.tx = 3;
    this.tz = 8;
  }

  update(dt, ix, iz, boundX, boundZ) {
    const rng = this.rng, g = this.group;
    this.t += dt;
    if (this.t > this.nextTarget) {
      this.nextTarget = this.t + 4;
      const angle = rng() * Math.PI * 2, radius = 2 + rng() * 5;
      this.tx = ix + Math.cos(angle) * radius;
      this.tz = iz + Math.sin(angle) * radius;
    }
    const u = (this.t % 1.1) / .45, hopping = u < 1;
    const dx = this.tx - g.position.x, dz = this.tz - g.position.z;
    const distance = Math.hypot(dx, dz);
    if (hopping && distance > .3) {
      const step = Math.min(distance, 3 * dt);
      const nextX = clamp(g.position.x + dx / distance * step, -boundX, boundX);
      const nextZ = clamp(g.position.z + dz / distance * step, -boundZ, boundZ);
      // Try the full move, then each axis independently to slide along a tree
      // or rock without moving through it.
      const blocked = (x, z) => this.colliders.some((o) => {
        const minimum = (Number(o.r) || 0) + .22;
        return Math.hypot(x - o.x, z - o.z) < minimum;
      });
      if (!blocked(nextX, nextZ)) {
        g.position.x = nextX; g.position.z = nextZ;
      } else if (!blocked(nextX, g.position.z)) g.position.x = nextX;
      else if (!blocked(g.position.x, nextZ)) g.position.z = nextZ;
      g.rotation.y = Math.atan2(dx, dz);
    }
    g.position.y = this.terrain.height(g.position.x, g.position.z) + (hopping ? Math.sin(Math.PI * u) * .4 : 0);
  }
}
