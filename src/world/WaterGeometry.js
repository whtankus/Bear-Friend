import * as THREE from 'three';

// Shared contour keeps the pond's visible water and its bank aligned.
function contourRadius(angle) {
  return 1
    + .055 * Math.sin(angle * 3 + .28)
    + .03 * Math.sin(angle * 5 - 1.05)
    + .018 * Math.sin(angle * 7 + .72);
}

export function createOrganicPondGeometry(rx, rz, segments = 72) {
  const positions = [0, 0, 0], indices = [];
  for (let i = 0; i < segments; i++) {
    const angle = i / segments * Math.PI * 2;
    const radius = contourRadius(angle);
    positions.push(Math.cos(angle) * rx * radius, 0, Math.sin(angle) * rz * radius);
  }
  for (let i = 0; i < segments; i++) {
    const current = i + 1, next = (i + 1) % segments + 1;
    indices.push(0, next, current);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createOrganicShoreGeometry(rx, rz, innerScale = .91, outerScale = 1.08, segments = 72) {
  const positions = [], indices = [];
  for (let i = 0; i < segments; i++) {
    const angle = i / segments * Math.PI * 2;
    const contour = contourRadius(angle);
    const x = Math.cos(angle) * rx * contour, z = Math.sin(angle) * rz * contour;
    positions.push(x * innerScale, 0, z * innerScale, x * outerScale, 0, z * outerScale);
    const current = i * 2, next = ((i + 1) % segments) * 2;
    indices.push(current, next, current + 1, current + 1, next, next + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
