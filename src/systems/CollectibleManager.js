import * as THREE from 'three';

const COUNT = 14;

// The pink blossoms scattered around the player: bobbing meshes that are
// collected on touch (care point + quest progress) and respawn after 15 s.
export class CollectibleManager {
  constructor(game) {
    this.game = game;
    this.items = [];
    for (let i = 0; i < COUNT; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.28, 0),
        new THREE.MeshStandardMaterial({ color: 0xff9ec0, emissive: 0xff6fa3, emissiveIntensity: .5, roughness: .4 }));
      m.castShadow = true;
      game.scene.add(m);
      this.items.push({ m, x: 0, z: 0, t: 0 });
    }
  }

  scatter(o) {
    const g = this.game, rng = g.rng, P = g.player.physics, indoors = g.terrain.mode === 'room';
    let x, z, n = 0;
    do {
      x = indoors ? (rng() - .5) * 24 : (rng() - .5) * 60;
      z = indoors ? (rng() - .5) * 18 : (rng() - .5) * 60;
      n++;
    } while (n < 20 && (Math.hypot(x - P.x, z - P.z) < 3 || (indoors && g.room.colliders.some((c) => Math.hypot(x - c.x, z - c.z) < 1.6))));
    o.x = x; o.z = z; o.t = 0; o.m.visible = true;
  }

  scatterAll() {
    this.items.forEach((o) => this.scatter(o));
  }

  update(tm) {
    const g = this.game, P = g.player.physics, terrain = g.terrain;
    for (const o of this.items) {
      const m = o.m;
      if (m.visible) {
        m.position.set(o.x, terrain.height(o.x, o.z) + .9 + Math.sin(tm * 2 + o.x) * .15, o.z);
        m.rotation.y = tm;
        if (Math.hypot(o.x - P.x, o.z - P.z) < 1.2 && Math.abs(P.y + .9 - m.position.y) < 2) {
          m.visible = false;
          o.t = tm;
          g.spark.flash();
          g.particles?.burst(o.x, m.position.y, o.z, 0xff9ec0, 10, 2.1, 5.5, .72);
          g.audio.notes([784, 988, 1319], .07, .05);
          g.hud.floatUp('🌸');
          g.quests.gain(1);
          g.quests.track('collect');
        }
      } else if (tm - o.t > 15) this.scatter(o);
    }
  }
}
