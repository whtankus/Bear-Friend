import * as THREE from 'three';

// Additional meadow dressing is deliberately isolated from the game's seeded
// world RNG. New visual detail therefore cannot reshuffle existing trees,
// collectibles, petals, bunny destinations or saved-game behaviour.
export class MeadowDetails {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.objects = [];
    this.butterflies = [];
    this.ripples = [];
    this.glints = [];
    this.colliders = [];
    this.seed = 0x43dfe6a1;

    this._buildGroundSurface();
    this._buildPath();
    this._buildRocks();
    this._buildFlowerPatches();
    this._buildPondDetails();
    this._buildForestFloor();
    this._buildCabin();
    this._buildButterflies();
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  _add(object) {
    this.scene.add(object);
    this.objects.push(object);
    return object;
  }

  _buildGroundSurface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f3f3dd';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle, tileable grass flecks break up the large vertex-coloured ground
    // without introducing a large external texture or changing terrain height.
    for (let i = 0; i < 520; i++) {
      const x = this.random() * 256, y = this.random() * 256;
      ctx.strokeStyle = i % 3 ? 'rgba(83,119,67,.12)' : 'rgba(255,255,224,.28)';
      ctx.lineWidth = .5 + this.random() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (this.random() - .5) * 4, y - 1 - this.random() * 5);
      ctx.stroke();
    }

    this.groundTexture = new THREE.CanvasTexture(canvas);
    this.groundTexture.wrapS = this.groundTexture.wrapT = THREE.RepeatWrapping;
    this.groundTexture.repeat.set(12, 12);
    this.groundTexture.anisotropy = 4;
    this.groundTexture.needsUpdate = true;
    this.terrain.mesh.material.map = this.groundTexture;
    this.terrain.mesh.material.roughness = .96;
    this.terrain.mesh.material.needsUpdate = true;
  }

  _pathDistance(x, z) {
    const anchors = this.pathAnchors;
    let best = Infinity;
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i], b = anchors[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length2));
      best = Math.min(best, Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)));
    }
    return best;
  }

  _buildPath() {
    this.pathAnchors = [[-10, 22], [-5, 15], [-1, 8], [2, 1], [7, -5], [14, -11], [19, -14]];
    const centers = [];
    const catmull = (p0, p1, p2, p3, t) => .5 * (
      2 * p1 + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
    );
    for (let i = 0; i < this.pathAnchors.length - 1; i++) {
      const p0 = this.pathAnchors[Math.max(0, i - 1)];
      const p1 = this.pathAnchors[i];
      const p2 = this.pathAnchors[i + 1];
      const p3 = this.pathAnchors[Math.min(this.pathAnchors.length - 1, i + 2)];
      for (let j = 0; j < 8; j++) {
        const t = j / 8;
        centers.push([
          catmull(p0[0], p1[0], p2[0], p3[0], t),
          catmull(p0[1], p1[1], p2[1], p3[1], t),
        ]);
      }
    }
    centers.push(this.pathAnchors[this.pathAnchors.length - 1]);

    const left = [], right = [], halfWidth = 1.35;
    for (let i = 0; i < centers.length; i++) {
      const prev = centers[Math.max(0, i - 1)];
      const next = centers[Math.min(centers.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      const sx = -dz / len, sz = dx / len;
      const x = centers[i][0], z = centers[i][1];
      const lx = x + sx * halfWidth, lz = z + sz * halfWidth;
      const rx = x - sx * halfWidth, rz = z - sz * halfWidth;
      left.push([lx, this.terrain.height(lx, lz) + .075, lz]);
      right.push([rx, this.terrain.height(rx, rz) + .075, rz]);
    }

    const positions = [], normals = [], uvs = [];
    const triangle = (a, b, c) => {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length; ny /= length; nz /= length;
      for (const v of [a, b, c]) {
        positions.push(v[0], v[1], v[2]);
        normals.push(nx, ny, nz);
      }
      uvs.push(0, 0, 1, 0, 0, 1);
    };

    for (let i = 0; i < centers.length - 1; i++) {
      triangle(left[i], left[i + 1], right[i]);
      triangle(right[i], left[i + 1], right[i + 1]);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    this.path = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: 0xb99572, roughness: .98, metalness: 0, side: THREE.DoubleSide,
    }));
    this.path.name = 'meadow-curving-dirt-path';
    this.path.receiveShadow = true;
    this._add(this.path);
  }

  _buildRocks() {
    const count = 112;
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .96, flatShading: true });
    this.rocks = new THREE.InstancedMesh(geometry, material, count);
    this.rocks.name = 'meadow-instanced-rocks';
    this.rocks.castShadow = true;
    this.rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, tries = 0;
      do {
        x = (this.random() - .5) * 176;
        z = (this.random() - .5) * 176;
        tries++;
      } while (tries < 40 && (
        Math.hypot(x, z) < 13 ||
        Math.hypot(x - 24, z + 18) < 13 ||
        this._pathDistance(x, z) < 4.1
      ));
      const scale = .38 + this.random() * .9;
      dummy.position.set(x, this.terrain.height(x, z) + scale * .27, z);
      dummy.rotation.set(this.random() * .4, this.random() * Math.PI * 2, this.random() * .4);
      dummy.scale.set(scale * (1 + this.random() * .35), scale * (.65 + this.random() * .3), scale);
      dummy.updateMatrix();
      this.rocks.setMatrixAt(i, dummy.matrix);
      color.setHSL(.08 + this.random() * .035, .08 + this.random() * .08, .37 + this.random() * .13);
      this.rocks.setColorAt(i, color);
      this.colliders.push({ x, z, r: scale * .72 });
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    if (this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
    this._add(this.rocks);
  }

  _buildFlowerPatches() {
    const count = 168, petalCount = count * 5;
    const palette = [0xffa9c8, 0xffd1a6, 0xd8c8f5, 0xb9dfec, 0xfff4df];
    const petalGeometry = new THREE.SphereGeometry(.1, 8, 6);
    const petalMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 });
    const centerGeometry = new THREE.SphereGeometry(.055, 8, 6);
    const centerMaterial = new THREE.MeshStandardMaterial({ color: 0xf5d16f, roughness: .7 });
    const stemGeometry = new THREE.CylinderGeometry(.018, .028, .24, 5);
    const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x679b5b, roughness: 1 });
    const leafGeometry = new THREE.SphereGeometry(.075, 8, 6);
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x7dae68, roughness: 1 });

    this.flowerPetals = new THREE.InstancedMesh(petalGeometry, petalMaterial, petalCount);
    this.flowerCenters = new THREE.InstancedMesh(centerGeometry, centerMaterial, count);
    this.flowerStems = new THREE.InstancedMesh(stemGeometry, stemMaterial, count);
    this.flowerLeaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, count);
    this.flowerPetals.name = 'meadow-instanced-flower-petals';
    this.flowerCenters.name = 'meadow-instanced-flower-centers';
    this.flowerStems.name = 'meadow-instanced-flower-stems';
    this.flowerLeaves.name = 'meadow-instanced-flower-leaves';

    const dummy = new THREE.Object3D(), color = new THREE.Color();
    let petalIndex = 0;
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0, tries = 0;
      do {
        x = (this.random() - .5) * 150;
        z = (this.random() - .5) * 150;
        tries++;
      } while (tries < 40 && (
        Math.hypot(x, z) < 10 ||
        Math.hypot(x - 24, z + 18) < 12 ||
        this._pathDistance(x, z) < 3.2
      ));

      const ground = this.terrain.height(x, z);
      const flowerY = ground + .27;
      const hue = palette[(this.random() * palette.length) | 0];
      for (let j = 0; j < 5; j++) {
        const angle = j * Math.PI * 2 / 5;
        dummy.position.set(x + Math.cos(angle) * .082, flowerY, z + Math.sin(angle) * .082);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(.105, .035, .068);
        dummy.updateMatrix();
        this.flowerPetals.setMatrixAt(petalIndex, dummy.matrix);
        color.setHex(hue);
        this.flowerPetals.setColorAt(petalIndex, color);
        petalIndex++;
      }

      dummy.position.set(x, ground + .11, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.flowerStems.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, flowerY + .035, z);
      dummy.updateMatrix();
      this.flowerCenters.setMatrixAt(i, dummy.matrix);

      const leafAngle = this.random() * Math.PI * 2;
      dummy.position.set(x + Math.cos(leafAngle) * .055, ground + .13, z + Math.sin(leafAngle) * .055);
      dummy.rotation.set(0, -leafAngle, -.25);
      dummy.scale.set(.11, .035, .055);
      dummy.updateMatrix();
      this.flowerLeaves.setMatrixAt(i, dummy.matrix);
    }

    for (const mesh of [this.flowerPetals, this.flowerCenters, this.flowerStems, this.flowerLeaves]) {
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this._add(mesh);
    }
  }

  _buildPondDetails() {
    const pondX = 24, pondZ = -18;
    const waterY = this.terrain.height(pondX, pondZ) + 1.43;
    const padCount = 11;
    this.lilyPads = new THREE.InstancedMesh(
      new THREE.CircleGeometry(.58, 12),
      new THREE.MeshStandardMaterial({ color: 0x7fab70, roughness: .88, side: THREE.DoubleSide }),
      padCount
    );
    this.lilyPads.name = 'pond-instanced-lily-pads';
    const dummy = new THREE.Object3D();
    for (let i = 0; i < padCount; i++) {
      const angle = this.random() * Math.PI * 2;
      const radius = 1.4 + this.random() * 6.1;
      dummy.position.set(pondX + Math.cos(angle) * radius, waterY + .035, pondZ + Math.sin(angle) * radius);
      dummy.rotation.set(-Math.PI / 2, this.random() * Math.PI * 2, 0);
      const scale = .65 + this.random() * .65;
      dummy.scale.set(scale, scale * (.65 + this.random() * .35), 1);
      dummy.updateMatrix();
      this.lilyPads.setMatrixAt(i, dummy.matrix);
    }
    this.lilyPads.instanceMatrix.needsUpdate = true;
    this._add(this.lilyPads);

    const rippleGeometry = new THREE.RingGeometry(.18, .23, 24);
    for (let i = 0; i < 3; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xf4ffff, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false,
      });
      const ring = new THREE.Mesh(rippleGeometry, material);
      ring.name = 'pond-water-ripple';
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pondX + (i - 1) * 2.2, waterY + .025, pondZ + (i % 2 ? 1.6 : -1.6));
      this.ripples.push(ring);
      this._add(ring);
    }

    this._buildSmallPonds();

    const glintGeometry = new THREE.PlaneGeometry(2.4, .075);
    for (let i = 0; i < 4; i++) {
      const glint = new THREE.Mesh(glintGeometry, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: .15, side: THREE.DoubleSide, depthWrite: false,
      }));
      glint.name = 'pond-sunlight-glint';
      glint.rotation.x = -Math.PI / 2;
      glint.rotation.z = (i - 1.5) * .16;
      glint.position.set(pondX - 4 + i * 2.3, waterY + .045, pondZ - 2 + (i % 2) * 2.8);
      this.glints.push(glint);
      this._add(glint);
    }
  }


  _buildSmallPonds() {
    const sites = [{ x: -39, z: 12, rx: 5.2, rz: 3.8 }, { x: 57, z: 39, rx: 4.1, rz: 3.1 }];
    sites.forEach((site, pondIndex) => {
      const y = this.terrain.height(site.x, site.z) + .42;
      const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
        new THREE.MeshStandardMaterial({ color: pondIndex ? 0x78c9d7 : 0x65b5d0, roughness: .16, metalness: .08, transparent: true, opacity: .88, side: THREE.DoubleSide }));
      water.name = 'woodland-pond-' + pondIndex; water.rotation.x = -Math.PI / 2;
      water.scale.set(site.rx, site.rz, 1); water.position.set(site.x, y, site.z); this._add(water);
      const shore = new THREE.Mesh(new THREE.RingGeometry(.94, 1.12, 48),
        new THREE.MeshStandardMaterial({ color: 0x9b9270, roughness: 1, side: THREE.DoubleSide }));
      shore.rotation.x = -Math.PI / 2; shore.scale.set(site.rx, site.rz, 1);
      shore.position.set(site.x, this.terrain.height(site.x, site.z) + .12, site.z); this._add(shore);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI * 2 / 12 + pondIndex * .3;
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(.28 + (i % 3) * .09, 1),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x858875 : 0xa39b83, roughness: 1 }));
        rock.position.set(site.x + Math.cos(a) * site.rx * 1.02, this.terrain.height(site.x, site.z) + .2, site.z + Math.sin(a) * site.rz * 1.02);
        rock.scale.y = .55; rock.castShadow = true; this._add(rock);
      }
      for (let i = 0; i < 2; i++) {
        const ripple = new THREE.Mesh(new THREE.RingGeometry(.16, .21, 24),
          new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false }));
        ripple.rotation.x = -Math.PI / 2;
        ripple.position.set(site.x + (i ? 1.1 : -1.2), y + .035, site.z + (i ? -.5 : .7));
        ripple.name = 'woodland-pond-ripple'; this.ripples.push(ripple); this._add(ripple);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .055, 1.05, 6),
          new THREE.MeshStandardMaterial({ color: 0x658d55, roughness: 1 }));
        stem.position.set(site.x + Math.cos(a) * site.rx * .9, this.terrain.height(site.x, site.z) + .5, site.z + Math.sin(a) * site.rz * .9);
        stem.rotation.z = Math.cos(a) * .16; stem.rotation.x = Math.sin(a) * .16; this._add(stem);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .32, 8),
          new THREE.MeshStandardMaterial({ color: 0x79583b, roughness: 1 }));
        head.position.copy(stem.position); head.position.y += .58; head.rotation.z = stem.rotation.z; this._add(head);
      }
    });
  }

  _buildForestFloor() {
    const leafGeo = new THREE.SphereGeometry(1, 7, 5);
    const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), 180);
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    const palette = [0x8c9b54, 0xb1a46a, 0x6d8c54, 0xc28c68, 0x8b775d];
    for (let i = 0; i < 180; i++) {
      const x = (this.random() - .5) * 145, z = (this.random() - .5) * 145;
      dummy.position.set(x, this.terrain.height(x, z) + .025, z); dummy.rotation.y = this.random() * Math.PI * 2;
      const s = .12 + this.random() * .22; dummy.scale.set(s * 1.8, .025, s); dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix); leaves.setColorAt(i, color.setHex(palette[i % palette.length]));
    }
    leaves.name = 'woodland-scattered-leaves'; leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true; this._add(leaves);

    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.055, .08, .24, 7),
      new THREE.MeshStandardMaterial({ color: 0xe8ddc7, roughness: 1 }), 42);
    const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 9, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), 42);
    const capColors = [0xc96e65, 0xd8a75f, 0xb7a1d8];
    for (let i = 0; i < 42; i++) {
      const x = (this.random() - .5) * 140, z = (this.random() - .5) * 140, y = this.terrain.height(x, z);
      dummy.position.set(x, y + .12, z); dummy.scale.setScalar(.65 + this.random() * .8); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + .3, z); dummy.scale.set(.8 + this.random() * .6, .55, .8 + this.random() * .6); dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
      caps.setColorAt(i, color.setHex(capColors[i % capColors.length]));
    }
    stems.name = 'woodland-mushroom-stems'; caps.name = 'woodland-mushroom-caps';
    stems.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate = true; this._add(stems); this._add(caps);

    for (let i = 0; i < 16; i++) {
      const x = (this.random() - .5) * 145, z = (this.random() - .5) * 145;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(.22 + this.random() * .16, .28, 1.8 + this.random() * 1.8, 8),
        new THREE.MeshStandardMaterial({ color: i % 3 ? 0x76543b : 0x8d6848, roughness: 1 }));
      log.position.set(x, this.terrain.height(x, z) + .28, z); log.rotation.z = Math.PI / 2 + (this.random() - .5) * .2;
      log.rotation.y = this.random() * Math.PI; log.castShadow = true; this._add(log);
    }
    for (let i = 0; i < 22; i++) {
      const x = (this.random() - .5) * 145, z = (this.random() - .5) * 145, fern = new THREE.Group();
      fern.name = 'woodland-fern';
      for (let j = 0; j < 7; j++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(.12, .95 + this.random() * .45, 5),
          new THREE.MeshStandardMaterial({ color: j % 2 ? 0x56834c : 0x79a45f, roughness: 1 }));
        const a = j * Math.PI * 2 / 7; frond.position.set(Math.cos(a) * .35, .42, Math.sin(a) * .35);
        frond.rotation.z = -Math.cos(a) * .65; frond.rotation.x = Math.sin(a) * .65; frond.castShadow = true; fern.add(frond);
      }
      fern.position.set(x, this.terrain.height(x, z), z); this._add(fern);
    }
  }

  _buildCabin() {
    const cabin = new THREE.Group(); cabin.name = 'bear-friend-forest-cabin';
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5e42, roughness: .96 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xc08a60, roughness: .9 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xf3dfc3, roughness: .9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x59483d, roughness: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x392d28, roughness: .9 });
    const bx = -42, bz = 42, ground = this.terrain.height(bx, bz);
    const addBox = (w, h, d, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = mesh.receiveShadow = true; cabin.add(mesh); return mesh;
    };
    addBox(10, 5.8, .55, wood, 0, 2.9, -4.7);
    addBox(3.2, 5.8, .55, wood, -3.4, 2.9, 4.7); addBox(3.2, 5.8, .55, wood, 3.4, 2.9, 4.7);
    addBox(10, .5, .55, wood, 0, 5.55, 4.7); addBox(.55, 5.8, 9.4, wood, -4.7, 2.9, 0); addBox(.55, 5.8, 9.4, wood, 4.7, 2.9, 0);
    addBox(10.8, .55, 10.8, trim, 0, .05, 0);
    addBox(6.2, .42, 11.6, roofMat, -2.65, 7.15, 0, 0, 0, -.58); addBox(6.2, .42, 11.6, roofMat, 2.65, 7.15, 0, 0, 0, .58);
    addBox(1.1, 2.1, .22, dark, 0, 1.55, 4.98);
    addBox(.18, 2.5, .28, trim, -1.75, 1.3, 4.95); addBox(.18, 2.5, .28, trim, 1.75, 1.3, 4.95);
    addBox(3.7, .18, 1.4, trim, 0, .35, 5.6); addBox(1.2, .14, 1.4, roofMat, 0, 6.15, -1.8);
    addBox(1.1, 2.6, 1.1, roofMat, 3.25, 7.5, -2.8);
    [-3.1, 3.1].forEach((x) => {
      addBox(1.6, 1.8, .16, cream, x, 3.6, 4.98);
      addBox(1.3, 1.5, .08, new THREE.MeshBasicMaterial({ color: 0x9bd1df }), x, 3.6, 5.08);
      addBox(.08, 1.55, .1, trim, x, 3.6, 5.14); addBox(1.35, .08, .1, trim, x, 3.6, 5.14);
    });
    const light = new THREE.PointLight(0xffcf82, 1.1, 12); light.position.set(0, 3.3, 5.3); cabin.add(light);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd68a }));
    glow.position.set(0, 3.25, 5.25); cabin.add(glow);
    cabin.position.set(bx, ground, bz); this._add(cabin); this.cabin = cabin;
    this.colliders.push({ x: bx - 5.3, z: bz, r: 1.2 }, { x: bx + 5.3, z: bz, r: 1.2 },
      { x: bx, z: bz - 5.3, r: 1.2 }, { x: bx, z: bz + 5.3, r: 1.2 });
  }

  _buildButterflies() {
    const bodyGeometry = new THREE.SphereGeometry(.035, 8, 6);
    const wingGeometry = new THREE.SphereGeometry(.12, 8, 6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x453a3b, roughness: .9 });
    const wingPalette = [0xffc6d9, 0xf5d98e, 0xcbb8f2, 0xb5e0e8];
    const wingMaterials = wingPalette.map((color) => new THREE.MeshBasicMaterial({
      color, side: THREE.DoubleSide, transparent: true, opacity: .92,
    }));

    for (let i = 0; i < 9; i++) {
      const group = new THREE.Group();
      group.name = 'meadow-butterfly';
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      const left = new THREE.Mesh(wingGeometry, wingMaterials[i % wingMaterials.length]);
      const right = new THREE.Mesh(wingGeometry, wingMaterials[i % wingMaterials.length]);
      body.scale.set(.75, 1.6, .75);
      left.position.set(-.1, .025, 0);
      right.position.set(.1, .025, 0);
      left.scale.set(1, .18, .8);
      right.scale.set(1, .18, .8);
      group.add(body, left, right);
      const x = (this.random() - .5) * 58;
      const z = (this.random() - .5) * 58;
      const y = this.terrain.height(x, z) + 1.1 + this.random() * 1.4;
      group.position.set(x, y, z);
      group.userData.baseY = y;
      group.userData.phase = this.random() * Math.PI * 2;
      group.userData.baseX = x;
      group.userData.baseZ = z;
      group.userData.leftWing = left;
      group.userData.rightWing = right;
      this.butterflies.push(group);
      this._add(group);
    }
  }

  update(dt, time) {
    this.ripples.forEach((ring, i) => {
      const phase = (time * .14 + i / this.ripples.length) % 1;
      const scale = .8 + phase * 3.2;
      ring.scale.set(scale, scale, scale);
      ring.material.opacity = .22 * (1 - phase);
    });
    this.glints.forEach((glint, i) => {
      glint.material.opacity = .09 + .07 * (.5 + .5 * Math.sin(time * 1.3 + i));
      glint.position.x += Math.sin(time * .4 + i) * dt * .025;
    });
    this.butterflies.forEach((group) => {
      const phase = group.userData.phase;
      group.position.x = group.userData.baseX + Math.sin(time * .45 + phase) * .65;
      group.position.z = group.userData.baseZ + Math.cos(time * .38 + phase) * .5;
      group.position.y = group.userData.baseY + Math.sin(time * 1.6 + phase) * .22;
      group.rotation.y = Math.sin(time * .35 + phase) * .6;
      const flap = Math.sin(time * 18 + phase) * .72;
      group.userData.leftWing.rotation.z = flap;
      group.userData.rightWing.rotation.z = -flap;
    });
  }
}
