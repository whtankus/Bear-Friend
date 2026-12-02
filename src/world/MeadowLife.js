import * as THREE from 'three';

// Ambient meadow life: a winding river, timber bridge, woodland animals and insects.
export class MeadowLife {
  constructor(scene, terrain) {
    this.scene = scene; this.terrain = terrain; this.objects = [];
    this.animals = []; this.insects = []; this.seed = 0x1a2b3c4d;
    this._river(); this._animals(); this._insects();
  }
  random() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  add(object) { this.scene.add(object); this.objects.push(object); return object; }
  _river() {
    const anchors = [[-88,-35],[-64,-27],[-42,-31],[-19,-21],[4,-24],[27,-14],[51,-18],[76,-7],[96,1]];
    const catmull = (p0,p1,p2,p3,t) => .5 * (2*p1 + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t*t + (-p0+3*p1-3*p2+p3)*t*t*t);
    const path = [];
    for (let i=0;i<anchors.length-1;i++) {
      const p0=anchors[Math.max(0,i-1)],p1=anchors[i],p2=anchors[i+1],p3=anchors[Math.min(anchors.length-1,i+2)];
      for(let j=0;j<8;j++){const t=j/8;path.push([catmull(p0[0],p1[0],p2[0],p3[0],t),catmull(p0[1],p1[1],p2[1],p3[1],t)]);}
    }
    path.push(anchors[anchors.length-1]);
    const widthAt = (i) => 2.15+Math.sin(i*.19)*.22+Math.sin(i*.071)*.2;
    this.riverPath = path; this.riverWidthAt = widthAt;
    const vertices=[],uvs=[],indices=[],shoreVertices=[],shoreIndices=[];
    let run = 0;
    for(let i=0;i<path.length;i++){
      const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
      if(i>0) run += Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]);
      const width=widthAt(i);
      const y=this.terrain.height(p[0],p[1])+.2;
      for(const side of [-1,1]) {
        const x=p[0]+nx*width*side,z=p[1]+nz*width*side;
        vertices.push(x,y,z); uvs.push(side<0?0:1, run/4);
        const sx=p[0]+nx*(width+1.05)*side,sz=p[1]+nz*(width+1.05)*side;
        shoreVertices.push(sx,this.terrain.height(sx,sz)+.11,sz);
      }
      if(i<path.length-1){const q=i*2;indices.push(q,q+1,q+2,q+1,q+3,q+2);shoreIndices.push(q,q+2,q+1,q+1,q+2,q+3);}
    }
    // Flowing water: a streaky texture whose offset slides along the river every frame.
    let flowMap = null;
    if (typeof document !== 'undefined') {
      const c=document.createElement('canvas');c.width=64;c.height=128;
      const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,64,128);
      for(let i=0;i<46;i++){
        const px=this.random()*64,py=this.random()*128,l=8+this.random()*22;
        x.strokeStyle=i%3?'rgba(150,205,230,.55)':'rgba(255,255,255,.95)';x.lineWidth=1+this.random()*1.6;
        x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+(this.random()-.5)*5,py+l*.5,px+(this.random()-.5)*3,py+l);x.stroke();
      }
      flowMap=new THREE.CanvasTexture(c);flowMap.wrapS=flowMap.wrapT=THREE.RepeatWrapping;
    }
    this.flowTexture = flowMap;
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertices),3));
    geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));geo.setIndex(indices);geo.computeVertexNormals();
    const river=this.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x6fb9d6,map:flowMap,transparent:true,opacity:.9,roughness:.12,metalness:.08,side:THREE.DoubleSide})));
    river.name='meadow-river';river.receiveShadow=true;
    const bankGeo=new THREE.BufferGeometry();bankGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(shoreVertices),3));bankGeo.setIndex(shoreIndices);bankGeo.computeVertexNormals();
    const banks=this.add(new THREE.Mesh(bankGeo,new THREE.MeshStandardMaterial({color:0x8e9870,roughness:1,side:THREE.DoubleSide})));
    banks.name='meadow-river-natural-banks';banks.receiveShadow=true;
    this.riverGlints=[];
    for(let i=0;i<18;i++){
      const point=path[Math.floor(i/(18-1)*(path.length-1))],next=path[Math.min(path.length-1,Math.floor(i/(18-1)*(path.length-1))+1)];
      const glint=new THREE.Mesh(new THREE.PlaneGeometry(.9+(i%3)*.35,.055),
        new THREE.MeshBasicMaterial({color:0xe9fbff,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false}));
      glint.rotation.x=-Math.PI/2;glint.rotation.z=-Math.atan2(next[1]-point[1],next[0]-point[0]);
      glint.position.set(point[0],this.terrain.height(point[0],point[1])+.23,point[1]);
      glint.userData={baseX:point[0],baseZ:point[1],phase:i*.7};
      this.add(glint);this.riverGlints.push(glint);
    }
    this.surfaces = []; this.colliders = [];
    this._bridge(path, widthAt);
    this._steppingStones(path, widthAt);
    this._riverBanksDressing(path, widthAt);
  }
  // Nearest river index to a point, with the distance from that point to the water's edge.
  riverQuery(x, z) {
    const p = this.riverPath; let best = Infinity, bi = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], az = p[i][1], dx = p[i+1][0] - ax, dz = p[i+1][1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < best) { best = d; bi = t > .5 ? i + 1 : i; }
    }
    return { edge: best - this.riverWidthAt(bi), index: bi };
  }
  inRiver(x, z) { return this.riverQuery(x, z).edge < 0; }
  _nearestRiverIndex(x, z) {
    let best = Infinity, bi = 0;
    this.riverPath.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < best) { best = d; bi = i; } });
    return bi;
  }
  _dirAt(path, i) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dz: dz / len };
  }
  // A real, walkable arched timber bridge: planks follow an arch profile, the player's
  // ground height follows it through terrain.platforms, and the rails are solid.
  _bridge(path, widthAt) {
    const idx = this._nearestRiverIndex(3, -23), c = path[idx], d = this._dirAt(path, idx);
    const nx = -d.dz, nz = d.dx;                                // bridge axis crosses the river
    const half = widthAt(idx) + 3.6, base = this.terrain.height(c[0], c[1]) + .2, hw = 1.5;
    const top = (s) => base + .45 + .95 * (1 - (s / half) * (s / half));
    this.bridgeInfo = { x: c[0], z: c[1], nx, nz, dx: d.dx, dz: d.dz, half, base, top };
    this.surfaces.push({ kind: 'wood', fn: (x, z) => {
      const rx = x - c[0], rz = z - c[1], s = rx * nx + rz * nz, l = rx * d.dx + rz * d.dz;
      if (Math.abs(s) > half || Math.abs(l) > hw + .25) return null;
      return top(s);
    } });
    const bridge = new THREE.Group(); bridge.name = 'river-wooden-bridge';
    bridge.position.set(c[0], 0, c[1]); bridge.rotation.y = Math.atan2(nx, nz);
    const woods = [0x9b704d, 0xa77c56, 0x8d6644].map(color => new THREE.MeshStandardMaterial({ color, roughness: .94 }));
    const dark = new THREE.MeshStandardMaterial({ color: 0x6e4e36, roughness: 1 });
    const plankGeo = new THREE.BoxGeometry(hw * 2, .3, .5), beamGeo = new THREE.BoxGeometry(.24, .26, .7);
    const postGeo = new THREE.BoxGeometry(.13, .95, .13), railGeo = new THREE.BoxGeometry(.11, .11, .8);
    const pierGeo = new THREE.CylinderGeometry(.17, .2, 1, 8);
    const put = (geo, mat, x, y, z, rx = 0, cast = true) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx;
      m.castShadow = cast; m.receiveShadow = true; bridge.add(m); return m;
    };
    const slope = (s) => Math.atan(-1.9 * s / (half * half));
    const steps = Math.ceil(half * 2 / .55);
    for (let i = 0; i < steps; i++) {
      const s = -half + (i + .5) * (half * 2 / steps), t = top(s);
      put(plankGeo, woods[i % 3], 0, t - .15, s, -slope(s));
      for (const side of [-1, 1]) put(beamGeo, dark, side * 1.15, t - .38, s, -slope(s), false);
    }
    for (let s = -half + .5; s <= half - .45; s += .95) {
      for (const side of [-1, 1]) {
        put(postGeo, woods[1], side * (hw + .02), top(s) + .47, s);
        this.colliders.push({ x: c[0] + d.dx * side * (hw + .02) + nx * s, z: c[1] + d.dz * side * (hw + .02) + nz * s, r: .1 });
      }
    }
    for (const side of [-1, 1]) {
      for (let s = -half + .5; s < half - .9; s += .95) {
        const mid = s + .475, len = Math.hypot(.95, top(s + .95) - top(s));
        const rail = put(railGeo, woods[2], side * (hw + .02), (top(s) + top(s + .95)) / 2 + .93, mid, -Math.atan2(top(s + .95) - top(s), .95), false);
        rail.scale.z = len / .8;
        // solid rail between posts so the bear cannot slip through at an angle
        this.colliders.push({ x: c[0] + d.dx * side * (hw + .02) + nx * mid, z: c[1] + d.dz * side * (hw + .02) + nz * mid, r: .1 });
      }
    }
    for (const s of [-half * .5, 0, half * .5]) for (const side of [-1, 1]) {
      const bottom = base - .9, topY = top(s) - .45, h = topY - bottom;
      const pier = put(pierGeo, dark, side * 1.15, bottom + h / 2, s); pier.scale.y = h;
    }
    this.add(bridge);
    this.bridge = bridge;
    // warm lanterns on the end posts, brightened at night by WorldExtras
    this.lanternMaterial = new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffb84d, emissiveIntensity: .35 });
    for (const end of [-1, 1]) for (const side of [-1, 1]) {
      const s = end * (half - .55), lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), this.lanternMaterial);
      lamp.position.set(side * (hw + .02), top(s) + 1.05, s); bridge.add(lamp);
    }
  }
  _steppingStones(path, widthAt) {
    const idx = this._nearestRiverIndex(-46, -30), c = path[idx], d = this._dirAt(path, idx);
    const nx = -d.dz, nz = d.dx, w = widthAt(idx), base = this.terrain.height(c[0], c[1]) + .2;
    const geo = new THREE.CylinderGeometry(1, 1.12, .5, 10);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9c9a8c, roughness: 1, flatShading: true });
    const n = 6, span = (w + 1.4) * 2;
    this.stones = [];
    for (let i = 0; i < n; i++) {
      const s = -span / 2 + i * span / (n - 1), jitter = Math.sin(i * 2.3) * .55;
      const x = c[0] + nx * s + d.dx * jitter, z = c[1] + nz * s + d.dz * jitter, r = .62 + (i % 2) * .12, y = base + .26;
      const m = new THREE.Mesh(geo, mat); m.scale.set(r, 1, r); m.position.set(x, y - .02, z); m.castShadow = m.receiveShadow = true;
      this.add(m); this.stones.push({ x, z, r });
      this.surfaces.push({ kind: 'stone', fn: (px, pz) => (Math.hypot(px - x, pz - z) < r + .1 ? y + .25 : null) });
    }
  }
  _riverBanksDressing(path, widthAt) {
    // reeds with cattail heads, bank rocks and floating lily pads along the river
    const reedCount = 170, dummy = new THREE.Object3D(), color = new THREE.Color();
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .03, 1.2, 5), new THREE.MeshStandardMaterial({ color: 0x6f9b57, roughness: 1 }), reedCount);
    const heads = new THREE.InstancedMesh(new THREE.CylinderGeometry(.055, .055, .3, 7), new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 1 }), reedCount);
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 64);
    const pads = new THREE.InstancedMesh(new THREE.CircleGeometry(.5, 10), new THREE.MeshStandardMaterial({ color: 0x78a96b, roughness: .9, side: THREE.DoubleSide }), 22);
    const bridgeIdx = this._nearestRiverIndex(this.bridgeInfo.x, this.bridgeInfo.z);
    let r = 0, k = 0, p = 0;
    for (let i = 1; i < path.length - 1 && r < reedCount; i++) {
      if (Math.abs(i - bridgeIdx) < 3) continue;
      const dir = this._dirAt(path, i), nx = -dir.dz, nz = dir.dx, w = widthAt(i);
      for (const side of [-1, 1]) {
        if (this.random() < .45) continue;
        for (let j = 0; j < 3 && r < reedCount; j++) {
          const off = w + .25 + this.random() * 1.1, along = (this.random() - .5) * 1.8;
          const x = path[i][0] + nx * off * side + dir.dx * along, z = path[i][1] + nz * off * side + dir.dz * along;
          const g = this.terrain.height(x, z), sc = .75 + this.random() * .7, tilt = (this.random() - .5) * .22;
          dummy.position.set(x, g + .6 * sc, z); dummy.rotation.set(tilt, 0, tilt); dummy.scale.set(1, sc, 1); dummy.updateMatrix(); stems.setMatrixAt(r, dummy.matrix);
          dummy.position.set(x + tilt * .6 * sc, g + 1.22 * sc, z - tilt * .6 * sc); dummy.updateMatrix(); heads.setMatrixAt(r, dummy.matrix);
          r++;
        }
        if (k < 64 && this.random() < .5) {
          const off = w + .1 + this.random() * .7, x = path[i][0] + nx * off * side, z = path[i][1] + nz * off * side;
          const sc = .22 + this.random() * .38;
          dummy.position.set(x, this.terrain.height(x, z) + sc * .25, z); dummy.rotation.set(this.random(), this.random() * 6, 0); dummy.scale.set(sc * 1.3, sc * .8, sc); dummy.updateMatrix();
          rocks.setMatrixAt(k, dummy.matrix); rocks.setColorAt(k, color.setHSL(.1, .07 + this.random() * .06, .4 + this.random() * .15)); k++;
        }
      }
      if (p < 22 && i % 3 === 0 && this.random() < .8) {
        const lat = (this.random() - .5) * w * 1.2, x = path[i][0] + nx * lat, z = path[i][1] + nz * lat;
        dummy.position.set(x, this.terrain.height(x, z) + .235, z); dummy.rotation.set(-Math.PI / 2, 0, this.random() * 6);
        const sc = .7 + this.random() * .6; dummy.scale.set(sc, sc, 1); dummy.updateMatrix(); pads.setMatrixAt(p++, dummy.matrix);
      }
    }
    dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
    for (let i = r; i < reedCount; i++) { stems.setMatrixAt(i, dummy.matrix); heads.setMatrixAt(i, dummy.matrix); }
    for (let i = k; i < 64; i++) { rocks.setMatrixAt(i, dummy.matrix); rocks.setColorAt(i, color.setHex(0x888888)); }
    for (let i = p; i < 22; i++) pads.setMatrixAt(i, dummy.matrix);
    [[stems, 'river-reed-stems'], [heads, 'river-cattail-heads'], [rocks, 'river-bank-rocks'], [pads, 'river-lily-pads']].forEach(([m, name]) => {
      m.name = name; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = name === 'river-bank-rocks'; this.add(m);
    });
  }
  _animal(kind,x,z,color,variant=0) {
    const root=new THREE.Group();root.name='meadow-npc-'+kind;
    const fur=new THREE.MeshStandardMaterial({color,roughness:.94});
    const furLight=new THREE.MeshStandardMaterial({color:kind==='deer'?0xe5bd8c:kind==='fox'?0xe8a06a:0xf7e9c9,roughness:.96});
    const dark=new THREE.MeshStandardMaterial({color:kind==='duck'?0x493b30:0x342720,roughness:.92});
    const eyeMat=new THREE.MeshStandardMaterial({color:0x171411,roughness:.24});
    const shine=new THREE.MeshBasicMaterial({color:0xffffff});
    const noseMat=new THREE.MeshStandardMaterial({color:kind==='duck'?0xd98b36:0x30231d,roughness:.55});
    const bodyRig=new THREE.Group();root.add(bodyRig);
    const sphere=new THREE.SphereGeometry(1,20,14);
    const part=(parent,material,pos,scale,geometry=sphere)=>{
      const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...pos);mesh.scale.set(...scale);
      mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    const limb=(parent,material,x,y,z,upper,lower,hoofMaterial=dark)=>{
      const pivot=new THREE.Group();pivot.position.set(x,y,z);parent.add(pivot);
      part(pivot,material,[0,-upper*.48,0],[.105,upper*.62,.115]);
      const knee=new THREE.Group();knee.position.y=-upper*.88;pivot.add(knee);
      part(knee,material,[0,-lower*.42,0],[.075,lower*.58,.085]);
      part(knee,hoofMaterial,[0,-lower*.86,.025],[.095,.075,.12]);
      return {pivot,knee};
    };
    let head,tail,wings=[],ears=[],legs=[],eyes=[];
    if(kind==='deer'){
      part(bodyRig,fur,[0,1.02,-.04],[.48,.5,.82]);
      part(bodyRig,furLight,[0,.83,.39],[.34,.22,.38]);
      const neck=new THREE.Group();neck.position.set(0,1.18,.48);neck.rotation.x=-.34;bodyRig.add(neck);
      part(neck,fur,[0,.38,.04],[.25,.55,.27]);
      head=new THREE.Group();head.position.set(0,.83,.11);neck.add(head);
      part(head,fur,[0,.02,.13],[.29,.3,.32]);
      part(head,furLight,[0,-.12,.39],[.2,.15,.27]);
      part(head,noseMat,[0,-.11,.61],[.085,.065,.08]);
      for(const side of [-1,1]){
        eyes.push(part(head,eyeMat,[side*.235,.09,.29],[.045,.055,.035]));
        part(head,shine,[side*.245,.112,.32],[.014,.016,.012]);
        const ear=part(head,fur,[side*.34,.27,.02],[.12,.075,.24]);ear.rotation.z=side*.42;ears.push(ear);
        part(head,furLight,[side*.35,.28,.04],[.065,.035,.16]).rotation.z=side*.42;
        if(variant!==2){
          const antlerBase=new THREE.Group();antlerBase.position.set(side*.13,.28,-.01);head.add(antlerBase);
          const branch=(a,b,r=.045)=>{
            const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz);
            const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r*.65,r,length,7),furLight);
            mesh.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
            mesh.rotation.z=Math.atan2(dx,dy);mesh.rotation.x=Math.atan2(-dz,Math.hypot(dx,dy));mesh.castShadow=true;antlerBase.add(mesh);
          };
          branch([0,0,0],[side*.06,.38,0],.055);
          branch([side*.04,.2,0],[side*.19,.34,.015],.035);
          branch([side*.05,.28,0],[-side*.1,.4,.015],.03);
        }
      }
      tail=part(bodyRig,fur,[0,1.08,-.86],[.12,.14,.22]);
      for(const side of [-1,1])for(const z of [-.52,.5])legs.push(limb(bodyRig,fur,side*.29,.78,z,.42,.43));
    } else if(kind==='fox'){
      part(bodyRig,fur,[0,.73,-.04],[.42,.39,.78]);
      part(bodyRig,furLight,[0,.52,.35],[.29,.17,.43]);
      const chest=new THREE.Group();chest.position.set(0,.78,.47);chest.rotation.x=-.18;bodyRig.add(chest);
      part(chest,fur,[0,.22,0],[.22,.38,.23]);
      head=new THREE.Group();head.position.set(0,.55,.18);chest.add(head);
      part(head,fur,[0,0,.05],[.3,.27,.31]);
      part(head,furLight,[0,-.13,.34],[.19,.13,.32]);
      part(head,noseMat,[0,-.09,.62],[.07,.06,.08]);
      for(const side of [-1,1]){
        const ear=part(head,fur,[side*.19,.32,.02],[.105,.24,.1],new THREE.ConeGeometry(1,1,9));ears.push(ear);
        part(head,dark,[side*.205,.31,.085],[.05,.14,.035]);
        eyes.push(part(head,eyeMat,[side*.22,.075,.24],[.04,.05,.03]));
        part(head,shine,[side*.23,.092,.265],[.012,.014,.01]);
      }
      tail=new THREE.Group();tail.position.set(0,.8,-.67);bodyRig.add(tail);
      const tailBase=part(tail,fur,[0,.02,-.35],[.22,.22,.52]);tailBase.rotation.x=-.62;
      const tailTip=part(tail,furLight,[0,.19,-.69],[.18,.18,.23]);tailTip.rotation.x=-.62;
      for(const side of [-1,1])for(const z of [-.48,.43])legs.push(limb(bodyRig,fur,side*.25,.51,z,.29,.31));
    } else {
      part(bodyRig,fur,[0,.53,-.02],[.39,.43,.62]);
      part(bodyRig,furLight,[0,.44,.34],[.28,.24,.34]);
      const neck=new THREE.Group();neck.position.set(0,.7,.35);neck.rotation.x=-.22;bodyRig.add(neck);
      part(neck,fur,[0,.21,.02],[.17,.34,.18]);
      head=new THREE.Group();head.position.set(0,.48,.1);neck.add(head);
      part(head,fur,[0,0,.04],[.22,.2,.23]);
      part(head,noseMat,[0,-.045,.28],[.19,.075,.23],new THREE.ConeGeometry(1,1,8));
      for(const side of [-1,1])part(head,dark,[side*.065,-.015,.45],[.018,.012,.012]);
      for(const side of [-1,1]){
        eyes.push(part(head,eyeMat,[side*.17,.075,.17],[.027,.035,.025]));
        part(head,shine,[side*.177,.088,.19],[.009,.01,.008]);
        const wing=part(bodyRig,fur,[side*.34,.61,-.05],[.12,.25,.4]);wing.rotation.z=side*.18;wings.push(wing);
      }
      for(const side of [-1,1]){
        const foot=part(bodyRig,noseMat,[side*.2,.16,.08],[.07,.12,.2]);foot.rotation.x=-.25;
      }
      tail=part(bodyRig,fur,[0,.65,-.59],[.12,.12,.22]);
      for(const side of [-1,1])legs.push(limb(bodyRig,fur,side*.2,.28,-.12,.12,.13,noseMat));
    }
    root.position.set(x,this.terrain.height(x,z),z);this.add(root);
    root.userData={kind,variant,baseX:x,baseZ:z,phase:this.random()*Math.PI*2,head,bodyRig,tail,legs,wings,ears,eyes,
      speed:0,roamRadius:kind==='deer'?5.5:kind==='fox'?4.2:2.6,seed:this.random()*100,friendlyT:0,hopT:0};
    this.animals.push(root);
    return root;
  }
  _animals() {
    this._animal('deer',-35,18,0xb77b4e,0);
    this._animal('fox',48,28,0xc96f3d,0);
    this._animal('deer',68,-47,0xc18b5a,2);
    for(let i=0;i<3;i++)this._animal('duck',-12+i*2.8,-26+i*.8,0xd9b879,i);
  }
  _insects() {
    const colors=[0xffdf82,0xffa8c8,0xb6e6ff];
    for(let i=0;i<38;i++){
      const group=new THREE.Group(),body=new THREE.Mesh(new THREE.SphereGeometry(.035,6,5),new THREE.MeshBasicMaterial({color:colors[i%3]}));
      const wingGeo=new THREE.SphereGeometry(.075,6,5),material=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.72,side:THREE.DoubleSide});
      const left=new THREE.Mesh(wingGeo,material),right=new THREE.Mesh(wingGeo,material);left.position.x=-.07;right.position.x=.07;left.scale.y=right.scale.y=.22;group.add(body,left,right);
      const x=(this.random()-.5)*94,z=(this.random()-.5)*94;group.position.set(x,this.terrain.height(x,z)+1.4,z);
      group.userData={x,z,phase:this.random()*Math.PI*2,left,right};this.add(group);this.insects.push(group);
    }
  }
  befriend(animal) {
    if (!animal || !animal.userData) return;
    animal.userData.friendlyT = 30;
    animal.userData.hopT = .65;
    animal.userData.speed = 0;
  }
  update(dt,time,ix,iz,mode,sprinting=false) {
    const visible=mode==='garden';this.objects.forEach(object=>object.visible=visible);if(!visible)return;if(this.flowTexture){this.flowTexture.offset.y-=dt*.32;}this.riverGlints.forEach((glint)=>{const p=glint.userData.phase;glint.position.x=glint.userData.baseX+Math.sin(time*.35+p)*.16;glint.material.opacity=.12+.2*(.5+.5*Math.sin(time*1.4+p));});
    this.animals.forEach(group=>{
      const u=group.userData,p=u.phase,kind=u.kind;
      u.friendlyT=Math.max(0,u.friendlyT-dt);
      u.hopT=Math.max(0,u.hopT-dt);
      const dx=ix-group.position.x,dz=iz-group.position.z,playerDistance=Math.hypot(dx,dz);
      const startleDist=sprinting?(kind==='duck'?3.2:4.8):(kind==='duck'?2.2:2.6);
      const startled=u.friendlyT<=0&&playerDistance<startleDist;
      const curious=!startled&&playerDistance<5.5;
      const fleeAngle=Math.atan2(-dx,-dz);
      const lookAngle=Math.atan2(dx,dz);
      const wanderAngle=u.seed+Math.sin(time*.13+p)*.9+Math.cos(time*.071+p)*.55;
      const desiredAngle=startled?fleeAngle:(curious?lookAngle:wanderAngle);
      const targetSpeed=startled?(kind==='deer'?4.2:kind==='fox'?3.4:1.7):(curious?.08:(kind==='duck'?.22:.55+Math.sin(time*.3+p)*.16));
      const turn= Math.atan2(Math.sin(desiredAngle-group.rotation.y),Math.cos(desiredAngle-group.rotation.y));
      group.rotation.y+=turn*Math.min(1,dt*(startled?5:curious?3:1.4));
      u.speed+=(targetSpeed-u.speed)*(1-Math.exp(-dt*(startled?5:2.5)));
      const roam=Math.hypot(group.position.x-u.baseX,group.position.z-u.baseZ);
      if(!startled&&roam>u.roamRadius){u.seed=Math.atan2(u.baseX-group.position.x,u.baseZ-group.position.z);}
      const stride=u.speed*dt;
      group.position.x+=Math.sin(group.rotation.y)*stride;
      group.position.z+=Math.cos(group.rotation.y)*stride;
      group.position.x=Math.max(-98,Math.min(98,group.position.x));
      group.position.z=Math.max(-98,Math.min(98,group.position.z));
      const ground=this.terrain.height(group.position.x,group.position.z);
      const gait=Math.sin(time*(kind==='duck'?5: u.speed>1.2?9:3)+p);
      const walking=u.speed>.65;
      const happyHop=u.hopT>0?Math.sin((1-u.hopT/.65)*Math.PI)*.42:0;
      group.position.y=ground+happyHop+(kind==='duck'?.045+Math.sin(time*2.3+p)*.045:Math.abs(gait)*.035*(walking?1:.3));
      u.bodyRig.rotation.z=walking?Math.sin(time*(startled?8:4)+p)*.035:Math.sin(time*.7+p)*.018;
      u.bodyRig.rotation.x=walking?Math.sin(time*(startled?9:4.5)+p)*.045:Math.sin(time*.8+p)*.025;
      u.bodyRig.scale.y=1+Math.sin(time*2.1+p)*.012;
      const blink=Math.pow(Math.max(0,Math.cos(time*.83+p*2)),34);
      u.eyes.forEach(eye=>{eye.scale.y=(kind==='duck'?.035:kind==='deer'?.055:.05)*(1-.88*blink);});
      if(u.head){
        const grazing=!startled&&kind!=='duck'&&Math.sin(time*.22+p)>.76;
        const alert=startled?-.12:0;
        const nod=kind==='duck'?Math.sin(time*2.1+p)*.055:Math.sin(time*1.1+p)*.035;
        u.head.rotation.x+=( (grazing?.42:alert+nod)-u.head.rotation.x )*Math.min(1,dt*2.2);
        u.head.rotation.z=Math.sin(time*.8+p)*.025;
      }
      u.legs.forEach((leg,index)=>{
        const phase=p+(index===0||index===3?0:Math.PI);
        const swing=walking?Math.sin(time*(startled?10:6)+phase)*.48:Math.sin(time*1.3+phase)*.025;
        leg.pivot.rotation.x=swing;
        leg.knee.rotation.x=walking?Math.max(0,-swing)*.8:0;
      });
      if(u.tail)u.tail.rotation.x=Math.sin(time*(startled?8:1.8)+p)*(startled?.28:.09);
      if(kind==='duck')u.wings.forEach((wing,index)=>{wing.rotation.z=(index===0?-1:1)*(.18+Math.sin(time*3+p)*.035+(startled?Math.abs(Math.sin(time*11+p))*.2:0));});
      if(kind==='deer')u.ears.forEach((ear,index)=>{ear.rotation.z=(index===0?-1:1)*(.42+Math.sin(time*2.2+p+index)*.06);});
    });
    this.insects.forEach(group=>{const u=group.userData,p=u.phase;group.position.set(u.x+Math.sin(time*.8+p)*.75,this.terrain.height(u.x,u.z)+1.2+Math.sin(time*2+p)*.42,u.z+Math.cos(time*.6+p)*.65);const flap=Math.sin(time*22+p)*.75;u.left.rotation.z=flap;u.right.rotation.z=-flap;});
  }
}
