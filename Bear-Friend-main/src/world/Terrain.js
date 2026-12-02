import * as THREE from 'three';

// Ground mesh and the height function used by everything that stands on it.
// `mode` ('garden' | 'room') lives here because height() is flat (0) indoors.
export class Terrain {
  constructor(scene) {
    this.mode = 'garden';
    // Walkable raised surfaces (bridge, dock, stepping stones): { fn(x,z)->y|null, kind }.
    // They are registered after the world is built so height() includes them at runtime.
    this.platforms = [];

    const geo = new THREE.PlaneGeometry(240, 240, 120, 120);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = this.height(x, z);
      pos.setY(i, h);
      c.setHSL(.29 + .03 * Math.sin(x * .3) * Math.cos(z * .27), .38, .55 + h * .025 + .04 * Math.sin(x * .9 + z * .7));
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

  // Terrain height at (x, z). The dip near (24, -18) is the pond basin.
  height(x, z) {
    if (this.mode === 'room') return 0;
    let h = this.baseHeight(x, z);
    for (const p of this.platforms) {
      const y = p.fn(x, z);
      if (y !== null && y > h) h = y;
    }
    return h;
  }

  // Which walkable surface ('wood' | 'stone') the player stands on, or null for open ground.
  platformAt(x, z) {
    if (this.mode === 'room') return null;
    const base = this.baseHeight(x, z);
    let best = base + .08, kind = null;
    for (const p of this.platforms) {
      const y = p.fn(x, z);
      if (y !== null && y > best) { best = y; kind = p.kind; }
    }
    return kind;
  }

  // Natural ground only (no bridge/dock): used to tell wading from walking on a deck.
  baseHeight(x, z) {
    const k = Math.min(1, Math.hypot(x, z) / 18);
    return (Math.sin(x * .045) * Math.cos(z * .05) * 2.2 + Math.sin(x * .12 + z * .1) * .5) * k
      - 2.6 * Math.exp(-((x - 24) * (x - 24) + (z + 18) * (z + 18)) / 70);
  }

  get boundX() { return this.mode === 'room' ? 13 : 100; }
  get boundZ() { return this.mode === 'room' ? 10 : 100; }
}
