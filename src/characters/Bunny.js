import * as THREE from 'three';
import { clamp } from '../core/util.js';

// The white bunny that hops to random spots near the player.
export class Bunny {
  constructor(scene, factory, terrain, rng) {
    this.terrain = terrain;
    this.rng = rng;
    this.t = 0;
    this.nextTarget = 0;
    this.tx = 4;
    this.tz = 9;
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
      const an = rng() * 6.28, r = 2 + rng() * 5;
      this.tx = ix + Math.cos(an) * r;
      this.tz = iz + Math.sin(an) * r;
    }
    const u = (this.t % 1.1) / .45, hop = u < 1;
    const dx = this.tx - g.position.x, dz = this.tz - g.position.z, d = Math.hypot(dx, dz);
    if (hop && d > .3) {
      g.position.x += dx / d * 3 * dt;
      g.position.z += dz / d * 3 * dt;
      g.rotation.y = Math.atan2(dx, dz);
      g.position.x = clamp(g.position.x, -boundX, boundX);
      g.position.z = clamp(g.position.z, -boundZ, boundZ);
    }
    g.position.y = this.terrain.height(g.position.x, g.position.z ) + (hop ? Math.sin(Math.PI * u) * .4 : 0);
  }
}
