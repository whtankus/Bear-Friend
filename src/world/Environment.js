import * as THREE from 'three';
import { MeadowDetails } from './MeadowDetails.js';
import { WeatherSystem } from './WeatherSystem.js';

// Wind sway injected into an instanced material's vertex shader. `timeUniform`
// is shared so one assignment per frame animates every swaying mesh.
function addSway(material, timeUniform, amp, freq, offset) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uT = timeUniform;
    shader.vertexShader = 'uniform float uT;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=uT*' + freq +
      '+instanceMatrix[3].x*.45+instanceMatrix[3].z*.35;\ntransformed.x+=sin(ph)*' + amp +
      '*(position.y+' + offset + ');\ntransformed.z+=cos(ph*.8)*' + (amp * .6) +
      '*(position.y+' + offset + ');\n#endif');
  };
}

const FIREFLIES = 70;

// The meadow: trees, flowers, clouds, grass, pond, stars and fireflies.
// IMPORTANT: pieces are built in original order and draw from a shared seeded RNG.
export class Environment {
  constructor(scene, rng, terrain) {
    this.scene = scene;
    this.rng = rng;
    this.terrain = terrain;
    this.timeUniform = { value: 0 };
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this.colliders = [];
    this._buildTrees();
    this._buildTreeDetails();
    this._buildFlowers();
    this._buildClouds();
    this._buildGrass();
    this._buildWater();
    this._buildStars();
    this._buildFireflies();
    this.details = new MeadowDetails(scene, terrain);
    this.weather = new WeatherSystem(scene, terrain);
    this.colliders.push(...this.details.colliders);

    this.gardenObjects = [terrain.mesh, this.trunk, this.branches, this.leaf1, this.leaf2, this.leaf3, this.leafCrown, this.flowers,
      ...this.clouds, this.grass, this.water, this.stars, this.fireflies, ...this.details.objects, this.weather.drops];
  }

  _buildTrees() {
    const { rng, terrain, scene, _dummy: dum, _color: c } = this;
    const N = 90;
    this.treeData = [];
    this.trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .32, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: 0xb98a68, roughness: 1 }), N);
    const leafGeo = new THREE.SphereGeometry(1, 10, 8);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true });
    addSway(leafMat, this.timeUniform, .035, '.9', 1.4);
    this.leaf1 = new THREE.InstancedMesh(leafGeo, leafMat, N);
    this.leaf2 = new THREE.InstancedMesh(leafGeo, leafMat, N);
    for (let i = 0; i < N; i++) {
      let x, z;
      do { x = (rng() - .5) * 190; z = (rng() - .5) * 190; }
      while (Math.hypot(x, z) < 10 || Math.hypot(x - 24, z + 18) < 10 || Math.hypot(x + 42, z - 42) < 17 || (Math.abs(x + 22) < 18 && Math.abs(z) < 15) || (Math.abs(x - 24) < 13 && Math.abs(z + 18) < 4));
      const s = .8 + rng() * 1.1, y = terrain.height(x, z), r = rng() * 6;
      dum.rotation.set(0, r, 0);
      dum.scale.setScalar(s);
      dum.position.set(x, y + .8 * s, z); dum.updateMatrix(); this.trunk.setMatrixAt(i, dum.matrix);
      dum.scale.set(s * 1.02, s * 1.18, s * .98);
      dum.position.set(x, y + 2.65 * s, z); dum.updateMatrix(); this.leaf1.setMatrixAt(i, dum.matrix);
      dum.scale.set(s * .76, s * .88, s * .74);
      dum.position.set(x, y + 3.55 * s, z); dum.updateMatrix(); this.leaf2.setMatrixAt(i, dum.matrix);
      if (rng() < .28) c.setHSL(.94 + rng() * .04, .6, .8);
      else c.setHSL(.3 + rng() * .08, .36, .5 + rng() * .1);
      this.leaf1.setColorAt(i, c);
      this.leaf2.setColorAt(i, c);
      // Record the already-generated transform without drawing from the shared
      // RNG; new branches/canopies must not reshuffle later meadow systems.
      this.treeData.push({ x, z, y, scale: s, rotation: r, type: i % 4 });
      this.colliders.push({ x, z, r: .72 * s });
    }
    [this.trunk, this.leaf1, this.leaf2].forEach((m) => { m.castShadow = true; scene.add(m); });
  }

  _buildTreeDetails() {
    const { scene, _dummy: dum } = this;
    const count = this.treeData.length;
    const branchMaterial = this.trunk.material;
    this.branches = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(.045, .14, 1.25, 5), branchMaterial, count * 4
    );
    const canopyGeometry = new THREE.IcosahedronGeometry(.92, 1);
    const canopyMaterial = this.leaf1.material;
    this.leaf3 = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, count * 4);
    this.leafCrown = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, count);
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const tree = this.treeData[i], s = tree.scale;
      this.leaf1.getColorAt(i, color);
      const branchCount = 2 + (tree.type % 3);
      const canopyWidth = [1.18, .88, 1.34, 1.02][tree.type];
      dum.scale.set(s * canopyWidth, s * (1.12 + tree.type * .045), s * (1.02 + (tree.type % 2) * .12));
      dum.position.set(tree.x, tree.y + (2.55 + tree.type * .12) * s, tree.z); dum.updateMatrix(); this.leaf1.setMatrixAt(i, dum.matrix);
      dum.scale.set(s * canopyWidth * .76, s * [1.05, 1.28, .86, 1.16][tree.type], s * canopyWidth * .72);
      dum.position.set(tree.x, tree.y + (3.45 + (tree.type % 2) * .28) * s, tree.z); dum.updateMatrix(); this.leaf2.setMatrixAt(i, dum.matrix);
      for (let j = 0; j < branchCount; j++) {
        const angle = tree.rotation + j * Math.PI * 2 / branchCount;
        dum.position.set(
          tree.x + Math.cos(angle) * .46 * s,
          tree.y + 1.55 * s,
          tree.z + Math.sin(angle) * .46 * s
        );
        dum.rotation.set(Math.cos(angle) * .78, -angle, Math.sin(angle) * .78);
        dum.scale.set(s * .72, s * .76, s * .72);
        dum.updateMatrix();
        this.branches.setMatrixAt(i * 4 + j, dum.matrix);

        dum.position.set(
          tree.x + Math.cos(angle) * .78 * s,
          tree.y + 3.25 * s,
          tree.z + Math.sin(angle) * .78 * s
        );
        dum.rotation.set(0, angle, 0);
        dum.scale.setScalar(s * .62);
        dum.updateMatrix();
        this.leaf3.setMatrixAt(i * 4 + j, dum.matrix);
        this.leaf3.setColorAt(i * 4 + j, color);
      }

      dum.position.set(tree.x + (tree.type - 1.5) * .12 * s, tree.y + (3.95 + tree.type * .08) * s, tree.z);
      dum.rotation.set(0, tree.rotation, 0);
      dum.scale.set(s * [.72, .9, .65, .82][tree.type], s * [.8, .72, .96, .84][tree.type], s * [.78, .86, .7, .92][tree.type]);
      dum.updateMatrix();
      this.leafCrown.setMatrixAt(i, dum.matrix);
      this.leafCrown.setColorAt(i, color);
    }

    [this.branches, this.leaf3, this.leafCrown].forEach((mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
    });
  }

  _buildFlowers() {
    const { rng, terrain, scene, _dummy: dum, _color: c } = this;
    const N = 420, palette = [0xff9ec0, 0xffc9dc, 0xfff2a8, 0xd9c7f5, 0xbfe6ff];
    this.flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.16, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7 }), N);
    for (let i = 0; i < N; i++) {
      let x, z;
      do { x = (rng() - .5) * 180; z = (rng() - .5) * 180; }
      while (Math.hypot(x, z) < 3 || Math.hypot(x - 24, z + 18) < 9 || (Math.abs(x + 22) < 17 && Math.abs(z) < 14) || (Math.abs(x - 24) < 12 && Math.abs(z + 18) < 3.5));
      dum.rotation.set(0, 0, 0);
      dum.scale.setScalar(.7 + rng() * .8);
      dum.position.set(x, terrain.height(x, z) + .2, z);
      dum.updateMatrix();
      this.flowers.setMatrixAt(i, dum.matrix);
      this.flowers.setColorAt(i, c.set(palette[i % 5]));
    }
    scene.add(this.flowers);
  }

  _buildClouds() {
    const { rng, scene } = this;
    this.cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xfff5f7, roughness: 1, flatShading: true, fog: false });
    const geo = new THREE.IcosahedronGeometry(1, 0);
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const m = new THREE.Mesh(geo, this.cloudMaterial);
        m.scale.set(4 + rng() * 3, 2 + rng() * 1.2, 3 + rng() * 2);
        m.position.set(j * 4 - 6, rng() * 1.5, rng() * 3);
        g.add(m);
      }
      g.position.set((rng() - .5) * 220, 38 + rng() * 16, (rng() - .5) * 220);
      this.clouds.push(g);
      scene.add(g);
    }
  }

  _buildGrass() {
    const { rng, terrain, scene, _dummy: dum, _color: c } = this;
    const N = 2600;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
    const blade = new THREE.ConeGeometry(.09, .75, 3);
    blade.translate(0, .375, 0);
    addSway(mat, this.timeUniform, .3, '1.8', 0);
    this.grass = new THREE.InstancedMesh(blade, mat, N);
    for (let i = 0; i < N; i++) {
      let x, z;
      do { x = (rng() - .5) * 190; z = (rng() - .5) * 190; }
      while (Math.hypot(x - 24, z + 18) < 9.5 || (Math.abs(x + 22) < 17 && Math.abs(z) < 14) || (Math.abs(x - 24) < 12 && Math.abs(z + 18) < 3.5));
      dum.rotation.set(0, rng() * 6, 0);
      dum.scale.set(1, .7 + rng() * .9, 1);
      dum.position.set(x, terrain.height(x, z), z);
      dum.updateMatrix();
      this.grass.setMatrixAt(i, dum.matrix);
      this.grass.setColorAt(i, c.setHSL(.27 + rng() * .06, .4, .45 + rng() * .15));
    }
    scene.add(this.grass);
  }

  _buildWater() {
    const { rng, terrain, scene } = this;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    {
      const x = canvas.getContext('2d');
      x.fillStyle = '#5eb5d0';
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = 'rgba(221,250,255,.18)';
      for (let row=0; row<8; row++) x.fillRect(0,row*18,128,2);
      x.strokeStyle = 'rgba(255,255,255,.55)';
      x.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const px = rng() * 128, py = rng() * 128, r = 6 + rng() * 10;
        x.beginPath(); x.arc(px, py, r, .2, 2.3); x.stroke();
      }
    }
    this.waterTexture = new THREE.CanvasTexture(canvas);
    this.waterTexture.wrapS = this.waterTexture.wrapT = THREE.RepeatWrapping;
    this.waterTexture.repeat.set(5, 5);
    this.water = new THREE.Mesh(new THREE.CircleGeometry(9.5, 72),
      new THREE.MeshStandardMaterial({ map: this.waterTexture, color: 0xb4e9f3, transparent: true, opacity: .92, roughness: .12, metalness: .08 }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.scale.set(1.12,.82,1);
    this.water.position.set(24, terrain.height(24, -18) + 1.4, -18);
    this.water.name = 'forest-pond-water';
    scene.add(this.water);
  }

  _buildStars() {
    const { rng, scene } = this;
    const n = 260, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rng() * 6.28, v = .15 + rng() * .85, r = 160;
      a.set([Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);
  }

  _buildFireflies() {
    const { rng, scene } = this;
    this._ffPos = new Float32Array(FIREFLIES * 3);
    this._ffGeo = new THREE.BufferGeometry();
    for (let i = 0; i < FIREFLIES * 3; i++) this._ffPos[i] = (rng() - .5) * 50;
    this._ffGeo.setAttribute('position', new THREE.BufferAttribute(this._ffPos, 3));
    this.fireflies = new THREE.Points(this._ffGeo, new THREE.PointsMaterial({
      color: 0xfff0a0, size: .42, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.fireflies.frustumCulled = false;
    scene.add(this.fireflies);
  }

  setGardenVisible(visible) {
    this.gardenObjects.forEach((o) => { o.visible = visible; });
  }

  animate(dt, tm, night, ix = 0, iz = 0, mode = this.terrain.mode) {
    this.details.update(dt, tm);
    this.weather.update(dt, tm, ix, iz, mode);
    this.timeUniform.value = tm;
    this.waterTexture.offset.x += dt * .02;
    this.waterTexture.offset.y += dt * .012;
    this.stars.material.opacity = night;
  }

  updateFireflies(dt, tm, ix, iz, mode, night) {
    const ff = this.fireflies, a = this._ffPos, rng = this.rng, H = this.terrain;
    const on = mode === 'garden' && night > .03;
    ff.visible = on;
    if (!on) return;
    ff.material.opacity = night * (.65 + .35 * Math.sin(tm * 3));
    for (let i = 0; i < FIREFLIES; i++) {
      let x = a[i * 3] + Math.sin(tm * .7 + i) * dt * .6, z = a[i * 3 + 2] + Math.cos(tm * .5 + i * 1.3) * dt * .6;
      if (Math.abs(x - ix) > 25 || Math.abs(z - iz) > 25) { x = ix + (rng() - .5) * 50; z = iz + (rng() - .5) * 50; }
      a[i * 3] = x;
      a[i * 3 + 1] = H.height(x, z) + 1.1 + .5 * Math.sin(tm * 1.3 + i * 1.7);
      a[i * 3 + 2] = z;
    }
    this._ffGeo.attributes.position.needsUpdate = true;
  }

  driftClouds(dt) {
    this.clouds.forEach((g, i) => {
      g.position.x += dt * (.6 + i * .08);
      if (g.position.x > 130) g.position.x = -130;
    });
  }
}
