import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

function material(color, roughness = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

export function createWorld(scene, physics) {
  scene.add(new THREE.HemisphereLight('#f2fbff', '#78936b', 2.1));
  const sun = new THREE.DirectionalLight('#fff0d2', 3.1);
  sun.position.set(-18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -35;
  sun.shadow.camera.right = 35;
  sun.shadow.camera.top = 35;
  sun.shadow.camera.bottom = -35;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), material('#8fbd83'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const groundBody = physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  physics.createCollider(RAPIER.ColliderDesc.cuboid(90, 0.1, 90).setTranslation(0, -0.1, 0), groundBody);

  const hillMat = material('#a6ca8d');
  for (let i = 0; i < 9; i++) {
    const x = Math.sin(i * 2.4) * 34;
    const z = -28 - i * 5;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), hillMat);
    hill.position.set(x, 1.2, z);
    hill.scale.set(12 + (i % 3) * 3, 5 + (i % 2) * 2, 9);
    hill.receiveShadow = true;
    scene.add(hill);
  }

  const trunkMat = material('#87634c');
  const leafMats = ['#5f9b72', '#75ad7a', '#8cbd83'].map(c => material(c));
  for (let i = 0; i < 46; i++) {
    const angle = i * 2.399;
    const radius = 12 + (i % 8) * 3.1;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 7;
    if (Math.abs(x) < 5 && z > -20 && z < 8) continue;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.5, 8), trunkMat);
    trunk.position.set(x, 1.25, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 + (i % 3) * 0.3, 1), leafMats[i % leafMats.length]);
    crown.position.set(x, 3.3, z);
    crown.scale.set(1, 1.05, 1);
    crown.castShadow = true;
    crown.receiveShadow = true;
    scene.add(crown);
  }

  const flowerMats = ['#f4a9c4', '#f6d77e', '#c4b2ec', '#f4f0df'].map(c => material(c));
  const centerMat = material('#f6d77e');
  for (let i = 0; i < 180; i++) {
    const x = (Math.random() - 0.5) * 45;
    const z = (Math.random() - 0.5) * 48;
    if (Math.abs(x) < 2.5 && Math.abs(z) < 3) continue;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.42, 5), material('#4f9563'));
    stem.position.set(x, 0.21, z);
    scene.add(stem);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), flowerMats[i % flowerMats.length]);
    flower.position.set(x, 0.45, z);
    flower.scale.set(1, 0.65, 1);
    scene.add(flower);
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), centerMat);
    center.position.set(x, 0.49, z);
    scene.add(center);
  }

  const path = new THREE.Mesh(new THREE.PlaneGeometry(5, 52), material('#d6c49b'));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.015, -13);
  scene.add(path);

  // Soft distant cloud forms add depth without expensive volumetric effects.
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 1, transparent: true, opacity: 0.82 });
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cloudMat);
    cloud.position.set((i - 6) * 12, 17 + (i % 3) * 2, -48 - (i % 4) * 8);
    cloud.scale.set(5, 1.5, 2);
    scene.add(cloud);
  }
}
