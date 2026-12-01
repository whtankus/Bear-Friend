import * as THREE from 'three';

// Hemisphere fill light plus the shadow-casting sun. DayNightCycle drives both.
export function createLighting(scene) {
  const hemi = new THREE.HemisphereLight(0xfff1f4, 0x9fc08a, .85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff8f0, .8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0006;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -30;
  sc.right = sc.top = 30;
  sc.near = 1;
  sc.far = 140;
  scene.add(sun, sun.target);
  return { hemi, sun };
}
