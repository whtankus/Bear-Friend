import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ParticleSystem } from '../src/systems/ParticleSystem.js';

const scene = new THREE.Scene();
const particles = new ParticleSystem(scene);
assert.equal(particles.particles.length, 54);
assert.equal(particles.particles.filter((p) => p.mesh.visible).length, 0);

particles.burst(1, 2, 3, 0xff9ec0, 10, 2, 5, .7);
assert.equal(particles.particles.filter((p) => p.mesh.visible).length, 10);
assert.ok(particles.particles.filter((p) => p.mesh.visible).every((p) => p.mesh.position.distanceTo(new THREE.Vector3(1, 2, 3)) === 0));

particles.update(1);
assert.equal(particles.particles.filter((p) => p.mesh.visible).length, 0);

particles.spawn(0, 0, 0, { life: .1 });
particles.update(.05);
assert.equal(particles.particles.filter((p) => p.mesh.visible).length, 1);
particles.update(.05);
assert.equal(particles.particles.filter((p) => p.mesh.visible).length, 0);

console.log('Particle system tests passed.');
