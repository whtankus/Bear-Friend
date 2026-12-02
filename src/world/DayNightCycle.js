import * as THREE from 'three';
import { clamp } from '../core/util.js';

// Sky colour, fog, hemisphere/sun intensity and sun position over the day.
// t runs 0..1 (a full cycle is 240 s while `auto` is on); `night` is 0..1.
export class DayNightCycle {
  constructor({ scene, hemi, sun, cloudMaterial }) {
    this.scene = scene;
    this.hemi = hemi;
    this.sun = sun;
    this.cloudMaterial = cloudMaterial;
    this.t = .28;
    this.auto = true;
    this.night = 0;
    this.sunOffset = new THREE.Vector3(30, 50, 20);
    this._sky = new THREE.Color();
    this._sunWhite = new THREE.Color(0xfffaf2);
    this._warm = new THREE.Color(0xffaa7a);
    this._stops = [[0, 0xffe0cc], [.2, 0xcbe6f7], [.48, 0xd4ebfa], [.64, 0xf0bfa8], [.73, 0xb298d4],
      [.82, 0x2f3564], [.93, 0x2f3564], [1, 0xffe0cc]].map((a) => [a[0], new THREE.Color(a[1])]);
  }

  apply(t) {
    const stops = this._stops, sky = this._sky;
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const a = stops[i - 1], b = stops[i];
        sky.copy(a[1]).lerp(b[1], (t - a[0]) / (b[0] - a[0]));
        break;
      }
    }
    const dl = clamp(.5 + .65 * Math.sin((t - .1) * 6.2832), 0, 1);
    this.night = clamp((.35 - dl) / .35, 0, 1);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.hemi.intensity = .32 + .46 * dl;
    this.sun.intensity = .14 + .64 * dl;
    this.sun.color.copy(this._sunWhite).lerp(this._warm, clamp(1 - dl * 1.6, 0, 1) * .8);
    const an = (t - .1) * 6.2832;
    this.sunOffset.set(Math.cos(an) * 45, Math.max(10, Math.sin(an) * 55 + 10), 20);
    this.cloudMaterial.color.set(0xffffff).lerp(sky, .3 + .5 * this.night);
  }

  update(dt) {
    if (this.auto) this.t = (this.t + dt / 240) % 1;
    this.apply(this.t);
  }

  followPlayer(ix, iz) {
    this.sun.position.set(ix + this.sunOffset.x, this.sunOffset.y, iz + this.sunOffset.z);
    this.sun.target.position.set(ix, 0, iz);
  }
}
