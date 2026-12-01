import * as THREE from 'three';

// A Sky-style call: a musical signal with expanding rings that nearby wildlife can hear.
export class Chant {
  constructor(game) {
    this.game = game;
    this.elapsed = 0;
    this.cooldown = 0;
    this.active = false;
    this.origin = new THREE.Vector3();
    this.duration = 1.65;
    this.rings = Array.from({ length: 3 }, (_, index) => {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(.82, 1, 56),
        new THREE.MeshBasicMaterial({
          color: index === 1 ? 0xbceeff : 0xf5ffff,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mesh.name = 'bear-friend-chant-ring';
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.userData.delay = index * .2;
      game.scene.add(mesh);
      return mesh;
    });
  }

  call() {
    if (this.cooldown > 0) return false;
    const game = this.game, player = game.player.physics;
    this.origin.set(player.x, game.terrain.height(player.x, player.z) + .12, player.z);
    this.elapsed = 0;
    this.cooldown = 2.35;
    this.active = true;
    this.rings.forEach((ring) => {
      ring.visible = true;
      ring.material.opacity = .52;
      ring.scale.setScalar(.2);
    });
    game.audio.notes([523.25, 659.25, 783.99, 1046.5], .16, .055, 'sine');
    game.meadowLife.call(this.origin.x, this.origin.z);
    game.hud.floatUp('♪');
    return true;
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.active) return;
    this.elapsed += dt;
    let visible = false;
    this.rings.forEach((ring) => {
      const progress = (this.elapsed - ring.userData.delay) / this.duration;
      if (progress < 0 || progress >= 1) {
        ring.visible = false;
        return;
      }
      visible = true;
      const eased = 1 - Math.pow(1 - progress, 2);
      ring.position.copy(this.origin);
      ring.position.y += .025 + ring.userData.delay * .02;
      ring.scale.setScalar(.2 + eased * 10.5);
      ring.material.opacity = .48 * (1 - progress);
    });
    if (!visible && this.elapsed > this.duration + .4) this.active = false;
  }

  reset() {
    this.active = false;
    this.rings.forEach((ring) => { ring.visible = false; ring.material.opacity = 0; });
  }
}
