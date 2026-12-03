import * as THREE from 'three';

// Hemisphere fill light plus the shadow-casting sun. DayNightCycle drives both.
export function createLighting(scene) {
  const hemi = new THREE.HemisphereLight(0xfff6f0, 0x668b58, .92);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, .95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -.00045;\n  sun.shadow.normalBias = .025;\n  sun.shadow.radius = 3;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -42;
  sc.right = sc.top = 42;
  sc.near = 1;
  sc.far = 150;
  scene.add(sun, sun.target);
  return { hemi, sun };
}
