import * as THREE from 'three';

const POOL_SIZE = 54;

// Bounded particle pool for small gameplay feedback effects. Particles reuse
// meshes and materials so repeated jumps and pickups do not allocate objects.
export class ParticleSystem {
  constructor(scene) {
    this.geometry = new THREE.SphereGeometry(.09, 6, 5);
    this.particles = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: .85, depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({ mesh, material, vx: 0, vy: 0, vz: 0, gravity: 8, age: 0, life: 0, scale: 1 });
    }
    this.cursor = 0;
  }

  spawn(x, y, z, { color = 0xffffff, vx = 0, vy = 2, vz = 0, gravity = 8, life = .6, scale = 1 } = {}) {
    const p = this.particles[this.cursor++ % POOL_SIZE];
    p.mesh.position.set(x, y, z);
    p.material.color.setHex(color);
    p.material.opacity = .9;
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.gravity = gravity; p.age = 0; p.life = Math.max(.05, life); p.scale = scale;
  }

  burst(x, y, z, color, count = 8, speed = 2.6, gravity = 7, scale = 1) {
    const total = Math.max(0, Math.min(POOL_SIZE, Math.floor(count)));
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2 + (i % 2) * .3;
      const velocity = speed * (.55 + (i % 3) * .25);
      this.spawn(x, y, z, {
        color,
        vx: Math.cos(angle) * velocity,
        vy: speed * (.75 + (i % 3) * .2),
        vz: Math.sin(angle) * velocity,
        gravity,
        life: .45 + (i % 3) * .12,
        scale,
      });
    }
  }

  update(dt) {
    const step = Math.max(0, dt);
    for (const p of this.particles) {
      if (!p.mesh.visible) continue;
      p.age += step;
      if (p.age >= p.life) {
        p.mesh.visible = false;
        continue;
      }
      const progress = p.age / p.life;
      p.vy -= p.gravity * step;
      p.mesh.position.x += p.vx * step;
      p.mesh.position.y += p.vy * step;
      p.mesh.position.z += p.vz * step;
      p.mesh.scale.setScalar(p.scale * (1 - progress * .75));
      p.material.opacity = .9 * (1 - progress);
    }
  }
}
