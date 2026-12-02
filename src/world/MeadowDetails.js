import * as THREE from 'three';
import { createOrganicShoreGeometry } from './WaterGeometry.js';
import { distanceToPolyline, MEADOW_OUTLET_ANCHORS, MEADOW_PATH_ANCHORS, MEADOW_RIVER_ANCHORS } from './MeadowLayout.js';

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
    this.fish = [];
    this.colliders = [];
    this.platforms = [];
    this.seed = 0x43dfe6a1;

    this._buildGroundSurface();
    this._buildPath();
    this._buildRocks();
    this._buildFlowerPatches();
    this._buildPondDetails();
    this._buildPondFish();
    this._buildPondStream();
    this._buildForestFloor();
    this._buildCabin();
    this._buildHouseGarden();
    this._buildBridgeAndPlatforms();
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
    return distanceToPolyline(x, z, this.pathAnchors);
  }

  _riverDistance(x, z) {
    return distanceToPolyline(x, z, MEADOW_RIVER_ANCHORS);
  }

  _clearForestPosition(x, z, margin = 4) {
    return !(
      Math.hypot(x, z) < 13 ||
      (Math.abs(x + 22) < 19 && z > -14 && z < 25) ||
      Math.hypot(x - 24, z + 18) < 14 ||
      Math.hypot(x + 39, z - 12) < 9 ||
      Math.hypot(x - 57, z - 39) < 7 ||
      this._pathDistance(x, z) < margin ||
      this._riverDistance(x, z) < 4.5 ||
      (Math.abs(x - 2) < 7 && Math.abs(z + 22) < 7)
    );
  }

  _randomForestPosition(extent = 145, margin = 4) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 40; tries++) {
      x = (this.random() - .5) * extent;
      z = (this.random() - .5) * extent;
      if (this._clearForestPosition(x, z, margin)) return [x, z];
    }
    return [x, z];
  }

  _buildPath() {
    this.pathAnchors = MEADOW_PATH_ANCHORS;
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
    const count = 72;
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
      } while (tries < 40 && !this._clearForestPosition(x, z, 4.1));
      const scale = .38 + this.random() * .9;
      dummy.position.set(x, this.terrain.height(x, z) + scale * .27, z);
      dummy.rotation.set(this.random() * .4, this.random() * Math.PI * 2, this.random() * .4);
      dummy.scale.set(scale * (1 + this.random() * .35), scale * (.65 + this.random() * .3), scale);
      dummy.updateMatrix();
      this.rocks.setMatrixAt(i, dummy.matrix);
      color.setHSL(.08 + this.random() * .035, .08 + this.random() * .08, .37 + this.random() * .13);
      this.rocks.setColorAt(i, color);
      const groundY = this.terrain.height(x, z);
      const verticalScale = dummy.scale.y;
      const topY = groundY + scale * .27 + verticalScale;
      // Small stones remain simple obstacles; larger rocks can be climbed.
      this.colliders.push({ x, z, r: scale * .72, topY });
      if (scale >= .78) {
        this.platforms.push({ shape: 'circle', x, z, radius: scale * .62, topY });
      }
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
        (Math.abs(x + 22) < 17 && Math.abs(z) < 14) ||
        (Math.abs(x + 22) < 19 && z > 9 && z < 25) ||
        (Math.abs(x - 24) < 12 && Math.abs(z + 18) < 3.5) ||
        !this._clearForestPosition(x, z, 3.2)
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
    const shore = new THREE.Mesh(createOrganicShoreGeometry(10.64,7.79),
      new THREE.MeshStandardMaterial({color:0x9a9279,roughness:.98,side:THREE.DoubleSide}));
    shore.position.set(pondX,waterY-.12,pondZ);
    shore.name='pond-natural-stone-shore';this._add(shore);
    for(let i=0;i<20;i++){
      const a=(i/20+(this.random()-.5)*.32)*Math.PI*2,rx=10.5+this.random()*1.25,rz=7.75+this.random()*1.1;
      const x=pondX+Math.cos(a)*rx,z=pondZ+Math.sin(a)*rz,size=.35+(i%4)*.12;
      const rock=new THREE.Mesh(new THREE.IcosahedronGeometry(size,1),
        new THREE.MeshStandardMaterial({color:i%2?0x9b9a8a:0xb1a58e,roughness:.98,flatShading:true}));
      rock.position.set(x,this.terrain.height(x,z)+size*.25,z);
      rock.scale.y=.58;rock.castShadow=true;rock.name='pond-shore-rock';this._add(rock);
    }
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


  _buildPondStream() {
    // A narrow clear-water outlet leaves the pond and winds west through the meadow.
    const centers=MEADOW_OUTLET_ANCHORS;
    const positions=[],indices=[];
    for(let i=0;i<centers.length;i++){
      const prev=centers[Math.max(0,i-1)],next=centers[Math.min(centers.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1;
      const nx=-dz/len,nz=dx/len,[x,z]=centers[i];
      const y=i===0?this.terrain.height(24,-18)+1.38:this.terrain.height(x,z)+.18;
      const halfWidth=1.05+(i===0?.2:0);
      positions.push(x+nx*halfWidth,y,z+nz*halfWidth,x-nx*halfWidth,y,z-nz*halfWidth);
      if(i<centers.length-1){const a=i*2,b=a+1,c=a+2,d=a+3;indices.push(a,b,c,b,d,c);}
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(positions),3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    this.stream=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      color:0x79cde1,roughness:.16,metalness:.04,transparent:true,opacity:.9,side:THREE.DoubleSide
    }));
    this.stream.name='meadow-pond-outlet-stream';this.stream.receiveShadow=true;this._add(this.stream);
    const fall=new THREE.Mesh(new THREE.PlaneGeometry(2.45,.28),new THREE.MeshBasicMaterial({
      color:0xbceef5,transparent:true,opacity:.62,side:THREE.DoubleSide,depthWrite:false
    }));
    fall.rotation.y=Math.PI/2;
    fall.position.set(14.1,this.terrain.height(24,-18)+1.29,-18);
    fall.name='pond-outlet-waterfall';this._add(fall);
    for(let i=0;i<8;i++){
      const [x,z]=centers[Math.min(centers.length-1,1+Math.floor(i*.42))];
      const side=i%2?1:-1,rock=new THREE.Mesh(new THREE.IcosahedronGeometry(.28+(i%3)*.1,1),
        new THREE.MeshStandardMaterial({color:i%2?0x999785:0xb4a991,roughness:.98,flatShading:true}));
      rock.position.set(x+side*1.28,this.terrain.height(x,z)+.2,z);rock.scale.y=.6;rock.castShadow=true;
      rock.name='stream-bank-rock';this._add(rock);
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
      const [x,z] = this._randomForestPosition();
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
      const [x,z] = this._randomForestPosition(140, 3.4), y = this.terrain.height(x, z);
      dummy.position.set(x, y + .12, z); dummy.scale.setScalar(.65 + this.random() * .8); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + .3, z); dummy.scale.set(.8 + this.random() * .6, .55, .8 + this.random() * .6); dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
      caps.setColorAt(i, color.setHex(capColors[i % capColors.length]));
    }
    stems.name = 'woodland-mushroom-stems'; caps.name = 'woodland-mushroom-caps';
    stems.instanceMatrix.needsUpdate = true; caps.instanceMatrix.needsUpdate = true;
    if (caps.instanceColor) caps.instanceColor.needsUpdate = true; this._add(stems); this._add(caps);

    for (let i = 0; i < 16; i++) {
      const [x,z] = this._randomForestPosition(145, 5.2);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(.22 + this.random() * .16, .28, 1.8 + this.random() * 1.8, 8),
        new THREE.MeshStandardMaterial({ color: i % 3 ? 0x76543b : 0x8d6848, roughness: 1 }));
      log.position.set(x, this.terrain.height(x, z) + .28, z); log.rotation.z = Math.PI / 2 + (this.random() - .5) * .2;
      log.rotation.y = this.random() * Math.PI; log.castShadow = true; this._add(log);
    }
    for (let i = 0; i < 22; i++) {
      const [x,z] = this._randomForestPosition(145, 4.2), fern = new THREE.Group();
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
    const wood = new THREE.MeshStandardMaterial({color:0x986b50,roughness:.94});
    const log = new THREE.MeshStandardMaterial({color:0x80543e,roughness:.98});
    const trim = new THREE.MeshStandardMaterial({color:0xe8c99f,roughness:.88});
    const roofMat = new THREE.MeshStandardMaterial({color:0x795563,roughness:.96,side:THREE.DoubleSide});
    const glass = new THREE.MeshStandardMaterial({color:0xb7e5ec,roughness:.18,metalness:.04,transparent:true,opacity:.28,depthWrite:false});
    const dark = new THREE.MeshStandardMaterial({color:0x49352f,roughness:.9});
    const bx=-22,bz=0,ground=this.terrain.height(bx,bz);
    const box=(w,h,d,material,x,y,z,rx=0,ry=0,rz=0)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
      mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);mesh.castShadow=mesh.receiveShadow=true;cabin.add(mesh);return mesh;
    };
    // Same 28 x 22 footprint as the playable room.
    box(28.8,.65,22.8,dark,0,.05,0);
    // Matching wide rear window aligns with the picture window inside the living room.
    box(8,7,.55,wood,-10,4,-10.8);box(8,7,.55,wood,10,4,-10.8);
    box(28,2,.55,wood,0,1,-10.8);box(28,.15,.55,wood,0,7.475,-10.8);
    const backWindow=box(11.6,5.8,.1,glass,0,4.65,-11.12);backWindow.name='forest-house-back-window';
    box(11.9,.22,.22,trim,0,7.55,-11.18);box(11.9,.22,.22,trim,0,1.75,-11.18);
    box(.22,5.95,.22,trim,-5.95,4.65,-11.18);box(.22,5.95,.22,trim,5.95,4.65,-11.18);
    box(.16,5.55,.18,trim,0,4.65,-11.22);box(11.5,.16,.18,trim,0,4.65,-11.22);
    box(.55,7,22,wood,-13.8,4,0);box(.55,7,22,wood,13.8,4,0);
    box(11.8,7,.55,wood,-8.1,4,10.8);box(11.8,7,.55,wood,8.1,4,10.8);
    box(28,.7,.6,trim,0,7.35,10.8);
    for(const x of [-13.45,13.45]){box(.34,7.2,.72,trim,x,3.9,10.8);box(.34,7.2,.72,trim,x,3.9,-10.8);}
    for(let i=0;i<13;i++){const x=-12.5+i*2.08;box(.075,6.7,.12,log,x,4,10.53);box(.075,6.7,.12,log,x,4,-10.53);}
    // Two joined roof planes meet at one straight ridge; no intersecting panels.
    const roof=(negative)=>{
      const z=negative?-12.1:12.1;
      const v=negative?[-14.8,7.55,z,14.8,7.55,z,14.8,12.15,0,-14.8,12.15,0]:
        [-14.8,12.15,0,14.8,12.15,0,14.8,7.55,z,-14.8,7.55,z];
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(v),3));
      g.setIndex([0,2,1,0,3,2]);g.computeVertexNormals();
      const panel=new THREE.Mesh(g,roofMat);panel.castShadow=panel.receiveShadow=true;cabin.add(panel);
      box(29.8,.34,.42,trim,0,7.5,z);
    };
    roof(true);roof(false);box(29.8,.58,.78,log,0,12.12,0);
    box(29.8,.28,.3,trim,0,7.7,-12.05);box(29.8,.28,.3,trim,0,7.7,12.05);
    // Front entrance, porch and matching glazed windows.
    box(.2,5.5,.28,trim,-1.72,2.75,11.12);box(.2,5.5,.28,trim,1.72,2.75,11.12);
    box(3.6,.2,.3,trim,0,5.42,11.12);box(5.4,.32,3.1,roofMat,0,6.1,12.15);
    box(5.8,.35,3.4,log,0,.22,13.1);
    for(const x of [-2.45,2.45])box(.28,5.7,.28,trim,x,2.9,13.35);
    const door=new THREE.Group();door.position.set(-1.42,.12,11.08);door.rotation.y=-1.25;cabin.add(door);
    const doorLeaf=new THREE.Mesh(new THREE.BoxGeometry(2.82,4.9,.18),log);
    doorLeaf.position.set(1.41,2.45,0);doorLeaf.castShadow=doorLeaf.receiveShadow=true;door.add(doorLeaf);
    for(let i=0;i<4;i++){
      const plank=new THREE.Mesh(new THREE.BoxGeometry(.055,4.55,.035),wood);
      plank.position.set(.38+i*.68,2.45,.11);door.add(plank);
    }
    for(const y of [.72,3.65]){
      const panel=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.05,.045),dark);
      panel.position.set(1.41,y,.12);door.add(panel);
    }
    const knob=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),new THREE.MeshStandardMaterial({color:0xe5c477,metalness:.45,roughness:.36}));
    knob.position.set(2.48,2.35,.15);door.add(knob);
    for(const x of [-8.4,8.4]){
      box(4.2,3.1,.24,trim,x,4.35,11.12);box(3.75,2.65,.1,glass,x,4.35,11.27);
      box(.12,2.65,.12,trim,x,4.35,11.34);box(3.75,.12,.12,trim,x,4.35,11.34);
      box(.12,2.65,.12,trim,x-1.85,4.35,11.34);box(.12,2.65,.12,trim,x+1.85,4.35,11.34);
    }
    const lamp=new THREE.PointLight(0xffd69a,1.15,15);lamp.position.set(0,4.4,12);cabin.add(lamp);
    const glow=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),new THREE.MeshBasicMaterial({color:0xffd68a}));
    glow.position.set(0,4.4,11.92);cabin.add(glow);
    cabin.position.set(bx,ground,bz);this._add(cabin);this.cabin=cabin;
    // Match the visible shell with solid wall segments while preserving the
    // centered entrance and its walkable porch.
    this.colliders.push(
      {minX:bx-13.8,maxX:bx+13.8,minZ:bz-11.05,maxZ:bz-10.55},
      {minX:bx-14.05,maxX:bx-13.55,minZ:bz-10.8,maxZ:bz+10.8},
      {minX:bx+13.55,maxX:bx+14.05,minZ:bz-10.8,maxZ:bz+10.8},
      {minX:bx-13.8,maxX:bx-1.65,minZ:bz+10.55,maxZ:bz+11.1},
      {minX:bx+1.65,maxX:bx+13.8,minZ:bz+10.55,maxZ:bz+11.1}
    );
    this.platforms.push({minX:bx-2.9,maxX:bx+2.9,minZ:bz+11.65,maxZ:bz+14.8,topY:ground+.42});
  }

  _buildHouseGarden() {
    const colors=[0xff9fc2,0xd8c5f5,0xffdf83,0xb8e5ef];
    const flowerStyles=['streak-rose','streak-lavender','streak-sunflower','streak-sky'];
    const petalCounts=[7,5,10,4];
    const beds=[[-29,16.4],[-26.8,21],[-17,21],[-14.8,16.2]];
    const bedMat=new THREE.MeshStandardMaterial({color:0x76553f,roughness:1});
    const rimMat=new THREE.MeshStandardMaterial({color:0xd6b58d,roughness:.96});
    const petals=new THREE.InstancedMesh(new THREE.SphereGeometry(.13,8,6),
      new THREE.MeshStandardMaterial({color:0xffffff,roughness:.76}),beds.reduce((sum,_,type)=>sum+9*petalCounts[type],0));
    const centers=new THREE.InstancedMesh(new THREE.SphereGeometry(.07,8,6),
      new THREE.MeshStandardMaterial({color:0xffe7a2,roughness:.8}),beds.length*9);
    const stems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.026,.38,5),
      new THREE.MeshStandardMaterial({color:0x668f55,roughness:1}),beds.length*9);
    const leaves=new THREE.InstancedMesh(new THREE.SphereGeometry(.09,7,5),
      new THREE.MeshStandardMaterial({color:0x83ad6b,roughness:1}),beds.length*9);
    petals.name='forest-house-four-style-flower-petals';
    centers.name='forest-house-flower-centers';stems.name='forest-house-flower-stems';leaves.name='forest-house-flower-leaves';
    const dummy=new THREE.Object3D(), color=new THREE.Color();
    let flowerIndex=0,petalIndex=0;
    beds.forEach(([cx,cz],type)=>{
      const radius=type%2?1.55:1.8;
      const bed=new THREE.Mesh(new THREE.CylinderGeometry(radius*.92,radius,.15,28),bedMat);
      bed.scale.z=.78;bed.position.set(cx,this.terrain.height(cx,cz)+.075,cz);bed.receiveShadow=true;
      bed.name='streak-garden-bed-'+(type+1);bed.userData.flowerStyle=flowerStyles[type];this._add(bed);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(radius*.91,.075,6,32),rimMat);
      rim.rotation.x=Math.PI/2;rim.scale.set(1,.78,1);rim.position.set(cx,this.terrain.height(cx,cz)+.15,cz);this._add(rim);
      for(let i=0;i<9;i++){
        const a=i*2.399+type*.38,r=.25+(i%3)*.34,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.62;
        const ground=this.terrain.height(x,z),flowerY=ground+.34;
        dummy.position.set(x,ground+.18,z);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();stems.setMatrixAt(flowerIndex,dummy.matrix);
        dummy.position.set(x+.09,ground+.17,z+.03);dummy.rotation.set(0,-a,.3);dummy.scale.set(1,.24,.62);dummy.updateMatrix();leaves.setMatrixAt(flowerIndex,dummy.matrix);
        dummy.position.set(x,flowerY,z);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();centers.setMatrixAt(flowerIndex,dummy.matrix);
        centers.setColorAt(flowerIndex,color.setHex(type===2?0x9a6a3b:0xffe7a2));
        for(let p=0;p<petalCounts[type];p++){
          const angle=p*Math.PI*2/petalCounts[type];
          dummy.position.set(x+Math.cos(angle)*.105,flowerY,z+Math.sin(angle)*.105);
          dummy.rotation.set(0,-angle,0);dummy.scale.set(type===2?.65:.8,type===1?.2:.28,type===3?1.2:1);dummy.updateMatrix();petals.setMatrixAt(petalIndex,dummy.matrix);
          petals.setColorAt(petalIndex,color.setHex(colors[type]));petalIndex++;
        }
        flowerIndex++;
      }
    });
    for(const mesh of [petals,centers,stems,leaves]){
      mesh.castShadow=false;mesh.receiveShadow=true;mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;this._add(mesh);
    }
  }

  _buildBridgeAndPlatforms() {
    const timber=new THREE.MeshStandardMaterial({color:0x80543a,roughness:.96});
    const planks=new THREE.MeshStandardMaterial({color:0xa97850,roughness:.92});
    const edge=new THREE.MeshStandardMaterial({color:0x63422f,roughness:.98});
    const bridge=new THREE.Group();bridge.name='walkable-pond-bridge';
    const px=24,pz=-18,deckY=1.2;
    const add=(w,h,d,mat,x,y,z,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);o.rotation.z=rz;o.castShadow=o.receiveShadow=true;bridge.add(o);return o;};
    add(18,.34,3.25,timber,24,deckY-.37,pz);
    for(let i=0;i<25;i++)add(.68,.2,3.05,planks,15.35+i*.72,deckY-.1,pz);
    for(const z of [pz-1.72,pz+1.72]){
      add(18,.24,.22,edge,24,deckY+.12,z);
      for(let i=0;i<7;i++)add(.22,1.05,.22,timber,16+i*2.65,deckY+.65,z);
    }
    const west=this.terrain.height(12,pz),slope=(deckY-west)/3;
    add(3.25,.2,3.05,planks,13.5,(west+deckY)/2-.1,pz,Math.atan(slope));
    const east=this.terrain.height(36,pz),eastSlope=(east-deckY)/3;
    add(3.25,.2,3.05,planks,34.5,(deckY+east)/2-.1,pz,Math.atan(eastSlope));
    for(const x of [16,32])for(const z of [pz-1.25,pz+1.25])add(.34,1.2,.34,timber,x,.55,z);
    this._add(bridge);this.bridge=bridge;
    this.platforms.push(
      {minX:15,maxX:33,minZ:pz-1.58,maxZ:pz+1.58,topY:deckY},
      {minX:12,maxX:15,minZ:pz-1.5,maxZ:pz+1.5,topY:west,slopeX:slope},
      {minX:33,maxX:36,minZ:pz-1.5,maxZ:pz+1.5,topY:deckY,slopeX:eastSlope}
    );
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

  // Small fish add subtle movement beneath the main pond surface and make
  // occasional short leaps. This is visual-only: it does not alter terrain,
  // collision, water height, or the shared world RNG.
  _buildPondFish() {
    // Larger, brightly coloured fish sit visibly at the pond surface.
    const waterY = this.terrain.height(24, -18) + 1.43;
    const bodyGeometry = new THREE.SphereGeometry(1, 18, 12);
    const tailGeometry = new THREE.ConeGeometry(.34, .68, 7);
    const finGeometry = new THREE.ConeGeometry(.22, .46, 7);
    const eyeWhiteGeometry = new THREE.SphereGeometry(.105, 10, 8);
    const pupilGeometry = new THREE.SphereGeometry(.052, 8, 6);
    const colors = [0xff7938, 0xffcf45, 0xf16f91];

    for (let i = 0; i < 3; i++) {
      const fish = new THREE.Group();
      fish.name = 'pond-fish-' + i;
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: colors[i], emissive: colors[i], emissiveIntensity: .12,
        roughness: .42, metalness: .02,
      });
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.name = 'pond-fish-body';
      body.scale.set(1.22, .48, .58);
      body.castShadow = true;
      fish.add(body);

      const tail = new THREE.Mesh(tailGeometry, bodyMaterial);
      tail.name = 'pond-fish-tail';
      tail.rotation.z = Math.PI / 2;
      tail.position.x = -1.16;
      tail.scale.set(.9, .9, .9);
      fish.add(tail);

      const dorsal = new THREE.Mesh(finGeometry, bodyMaterial);
      dorsal.name = 'pond-fish-dorsal-fin';
      dorsal.position.set(-.05, .43, 0);
      dorsal.rotation.z = Math.PI;
      fish.add(dorsal);

      for (const side of [-1, 1]) {
        const pectoral = new THREE.Mesh(finGeometry, bodyMaterial);
        pectoral.name = 'pond-fish-pectoral-fin';
        pectoral.position.set(-.12, -.04, side * .48);
        pectoral.rotation.set(side * .55, 0, Math.PI * .58);
        pectoral.scale.set(.62, .72, .62);
        fish.add(pectoral);

        const eyeWhite = new THREE.Mesh(eyeWhiteGeometry, new THREE.MeshBasicMaterial({ color: 0xfff7e8 }));
        eyeWhite.position.set(.83, .13, side * .43);
        fish.add(eyeWhite);
        const pupil = new THREE.Mesh(pupilGeometry, new THREE.MeshBasicMaterial({ color: 0x30251e }));
        pupil.position.set(.88, .14, side * .49);
        fish.add(pupil);
      }

      const angle = i * Math.PI * 2 / 3 + .35;
      const radius = 3.2 + (i % 2) * 1.25;
      const baseX = 24 + Math.cos(angle) * radius;
      const baseZ = -18 + Math.sin(angle) * radius * .62;
      fish.userData = { baseX, baseZ, waterY, angle, phase: i * .37, tail };
      fish.position.set(baseX, waterY + .52, baseZ);
      fish.rotation.y = angle + Math.PI / 2;
      fish.renderOrder = 2;
      this._add(fish);
      this.fish.push(fish);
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
    this.fish.forEach((fish) => {
      const u = fish.userData;
      const cycle = (time * .22 + u.phase) % 1;
      const leap = cycle > .72 && cycle < .98
        ? Math.sin(((cycle - .72) / .26) * Math.PI) : 0;
      const swim = time * .42 + u.angle;
      fish.position.x = u.baseX + Math.sin(swim) * .42;
      fish.position.z = u.baseZ + Math.cos(swim * .83) * .28;
      fish.position.y = u.waterY + .12 + leap * 1.35;
      fish.rotation.y = Math.atan2(Math.cos(swim) * .42, -Math.sin(swim * .83) * .23);
      fish.rotation.z = leap * .72;
      u.tail.rotation.x = Math.sin(time * 8 + u.phase * 9) * .34;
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
