import * as THREE from 'three';
import { distanceToPolyline, MEADOW_OUTLET_ANCHORS, MEADOW_RIVER_ANCHORS } from './MeadowLayout.js';

// Ground mesh and the height function used by everything that stands on it.
// `mode` ('garden' | 'room') lives here because height() is flat (0) indoors.
export class Terrain {
  constructor(scene) {
    this.mode = 'garden';

    const geo = new THREE.PlaneGeometry(240, 240, 120, 120);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = this.height(x, z);
      pos.setY(i, h);
      c.setHSL(.29 + .012 * Math.sin(x * .08 + z * .06), .34, .53 + h * .022 + .018 * Math.sin(x * .11 - z * .09));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  // Broad meadow hills, a recessed pond basin and the connected river/channel beds.
  height(x, z) {
    if (this.mode === 'room') return 0;
    const k = Math.min(1, Math.hypot(x, z) / 18);
    const broadHills = Math.sin(x * .031 + z * .015) * 1.35
      + Math.cos(z * .028 - x * .019) * .95
      + Math.sin(x * .072 + z * .054) * .28;
    const pondBasin = 2.6 * Math.exp(-((x - 24) * (x - 24) + (z + 18) * (z + 18)) / 70);
    const riverValley = .7 * Math.exp(-Math.pow(distanceToPolyline(x, z, MEADOW_RIVER_ANCHORS), 2) / 6);
    const outletBed = .8 * Math.exp(-Math.pow(distanceToPolyline(x, z, MEADOW_OUTLET_ANCHORS), 2) / 4);
    return broadHills * k - pondBasin - Math.max(riverValley, outletBed);
  }

  get boundX() { return this.mode === 'room' ? 13 : 100; }
  get boundZ() { return this.mode === 'room' ? 10 : 100; }
}
