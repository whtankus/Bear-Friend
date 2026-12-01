import * as THREE from 'three';

// The 3D living room: walls, window, framed photos, rug, lamp, plant, cushions,
// cocoa mug and pastel fairy lights. Solid prop collision circles are exposed.
export class LivingRoom {
  constructor(scene, shared) {
    const T = THREE, { sphere: sph, mat } = shared;
    this.colliders = [];
    this.bulbs = [];
    this.group = new T.Group();
    scene.add(this.group);
    const RM = this.group, COL = this.colliders, bulbs = this.bulbs;

    const tex = (w, h, fn, rx, ry) => {
      const k = document.createElement('canvas'); k.width = w; k.height = h; fn(k.getContext('2d'));
      const t = new T.CanvasTexture(k); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
      return t;
    };
    const box = (w, h, d, col, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(col));
      m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; RM.add(m);
      return m;
    };
    const plane = (w, h, m, x, y, z, ry) => {
      const o = new T.Mesh(new T.PlaneGeometry(w, h), m);
      o.position.set(x, y, z); o.rotation.y = ry || 0; o.receiveShadow = true; RM.add(o);
      return o;
    };
    const wallM = (rx) => new T.MeshStandardMaterial({
      map: tex(32, 32, (c) => { c.fillStyle = '#fbe4ea'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#f5d1dc'; c.fillRect(0, 0, 12, 32); }, rx, 1),
      roughness: 1 });

    const floor = plane(28, 22, new T.MeshStandardMaterial({
      map: tex(128, 128, (c) => {
        c.fillStyle = '#ebc9a4'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#d6ad86'; c.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          c.beginPath(); c.moveTo(0, i * 32); c.lineTo(128, i * 32); c.stroke();
          c.beginPath(); c.moveTo(i % 2 ? 32 : 96, i * 32); c.lineTo(i % 2 ? 32 : 96, i * 32 + 32); c.stroke();
        }
      }, 7, 5.5), roughness: .9 }), 0, 0, 0, 0);
    floor.rotation.x = -Math.PI / 2;
    // Back wall is built around a real picture window so the forest view is visible from inside.
    plane(8,7.55,wallM(4),-10,3.775,-11,0); plane(8,7.55,wallM(4),10,3.775,-11,0);
    plane(28,.15,wallM(14),0,7.475,-11,0); plane(28,2,wallM(14),0,1,-11,0);
    // Garden-facing doorway, with the wooden door swung open on its hinge.
    // Front wall is split around two windows that match the exterior facade.
    [[-12.25,3.5],[-4.01,4.58],[4.01,4.58],[12.25,3.5]].forEach(([x,w]) =>
      plane(w,7.55,wallM(Math.max(1,w/2)),x,3.775,11,Math.PI));
    for(const x of [-8.4,8.4]){
      plane(4.2,2.8,wallM(2.1),x,1.4,11,Math.PI);
      plane(4.2,1.65,wallM(2.1),x,6.725,11,Math.PI);
    }
    box(3.6, .35, .35, 0xf1d4ad, 0, 7.15, 10.82);
    box(.28, 5.4, .42, 0xd2a477, -1.72, 2.7, 10.72); box(.28, 5.4, .42, 0xd2a477, 1.72, 2.7, 10.72);
    const exitDoor = new T.Group(); exitDoor.position.set(-1.55, 0, 10.78); exitDoor.rotation.y = -.92; RM.add(exitDoor);
    const doorLeaf = new T.Mesh(new T.BoxGeometry(3.05, 5.25, .22), mat(0x8a5b3e)); doorLeaf.position.set(1.52, 2.65, 0); doorLeaf.castShadow = true; exitDoor.add(doorLeaf);
    for (let i = 0; i < 4; i++) { const plank = new T.Mesh(new T.BoxGeometry(.035, 4.85, .025), mat(0xb7835b)); plank.position.set(.35 + i * .78, 2.65, .13); exitDoor.add(plank); }
    const knob = new T.Mesh(new T.SphereGeometry(.11, 10, 8), mat(0xe7c477)); knob.position.set(2.72, 2.55, .18); exitDoor.add(knob);
    box(4.2, .12, 1.4, 0xd6b38b, 0, .08, 11.6);
    plane(22, 7.55, wallM(11), -14, 3.775, 0, Math.PI / 2); plane(22, 7.55, wallM(11), 14, 3.775, 0, -Math.PI / 2);
    box(28, .5, .25, 0xffffff, 0, .25, -10.9); box(28, .5, .25, 0xffffff, 0, .25, 10.9);
    box(.25, .5, 22, 0xffffff, -13.9, .25, 0); box(.25, .5, 22, 0xffffff, 13.9, .25, 0);

    // Wide forest-facing window: layered sky, hills, trees and flower meadow outside.
    const viewTexture = tex(512,256,(c)=>{
      c.fillStyle='#bfe4ef';c.fillRect(0,0,512,256);
      c.fillStyle='#fff0c7';c.fillRect(0,0,512,70);
      c.fillStyle='#9fc9a0';c.beginPath();c.moveTo(0,142);c.lineTo(80,92);c.lineTo(160,132);c.lineTo(250,82);c.lineTo(350,135);c.lineTo(430,88);c.lineTo(512,130);c.lineTo(512,256);c.lineTo(0,256);c.fill();
      c.fillStyle='#6f9c72';c.fillRect(0,172,512,84);
      for(let i=0;i<17;i++){
        const x=i*32+8,h=34+(i%5)*9;
        c.fillStyle='#79563f';c.fillRect(x+10,150-h*.35,8,h);
        c.fillStyle=i%2?'#527e5b':'#638e62';c.beginPath();c.arc(x+14,142-h*.45,17+(i%3)*3,0,Math.PI*2);c.fill();
      }
      const colors=['#ff9fc2','#d8c5f5','#ffdf83','#b8e5ef'];
      for(let i=0;i<85;i++){const x=(i*67)%512,y=205+(i%7)*6;c.fillStyle=colors[i%4];c.beginPath();c.arc(x,y,2.5+(i%3),0,Math.PI*2);c.fill();}
    },1,1);
    const forestView = plane(11.6,5.8,new T.MeshBasicMaterial({map:viewTexture}),0,4.65,-10.94,0);
    forestView.name = 'forest-picture-window-view';
    plane(11.35,5.55,new T.MeshBasicMaterial({color:0xdff6ff,transparent:true,opacity:.08,side:T.DoubleSide}),0,4.65,-10.88,0);
    box(11.9,.22,.22,0xf4e5ce,0,7.55,-10.72);box(11.9,.22,.22,0xf4e5ce,0,1.75,-10.72);
    box(.22,5.95,.22,0xf4e5ce,-5.95,4.65,-10.72);box(.22,5.95,.22,0xf4e5ce,5.95,4.65,-10.72);
    box(.16,5.55,.18,0xf4e5ce,0,4.65,-10.7);box(11.5,.16,.18,0xf4e5ce,0,4.65,-10.7);
    box(7,.3,.6,0xf3d3df,0,1.55,-10.65);
    box(1.0,5.8,.3,0xf6b8cf,-6.6,4.4,-10.7);box(1.0,5.8,.3,0xf6b8cf,6.6,4.4,-10.7);

    const face = (c, bg, fur, ol, muz) => {
      c.fillStyle = bg; c.fillRect(0, 0, 128, 104);
      const ci = (x, y, r, f, st) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); if (st) { c.strokeStyle = st; c.lineWidth = 3; c.stroke(); } };
      ci(34, 26, 13, fur, ol); ci(94, 26, 13, fur, ol); ci(34, 27, 6, '#f0a3b4'); ci(94, 27, 6, '#f0a3b4');
      ci(64, 58, 40, fur, ol); ci(64, 70, 17, muz); ci(64, 64, 5, '#4a3027'); ci(48, 52, 4.5, '#2e1f19'); ci(80, 52, 4.5, '#2e1f19');
      ci(35, 66, 7, 'rgba(240,163,180,.8)'); ci(93, 66, 7, 'rgba(240,163,180,.8)');
      c.strokeStyle = '#4a3027'; c.lineWidth = 2.5; c.beginPath(); c.arc(64, 70, 7, .15 * Math.PI, .85 * Math.PI); c.stroke();
    };
    // Matching front windows also show the meadow rather than blank wall panels.
    for(const x of [-8.4,8.4]){
      plane(3.75,2.65,new T.MeshBasicMaterial({map:viewTexture}),x,4.35,10.94,Math.PI);
      box(.12,2.65,.12,0xf4e5ce,x-1.85,4.35,10.7);
      box(.12,2.65,.12,0xf4e5ce,x+1.85,4.35,10.7);
      box(3.75,.12,.12,0xf4e5ce,x,4.35,10.7);
      box(.12,2.65,.12,0xf4e5ce,x,4.35,10.7);
      box(3.75,.12,.12,0xf4e5ce,x,5.72,10.7);
      box(3.75,.12,.12,0xf4e5ce,x,2.98,10.7);
    }
    // The previous character portraits are replaced by the real forest view.

    // Rug, lamp, plant, cushions and cocoa mug.
    const rug = new T.Mesh(new T.CircleGeometry(1, 48), mat(0xefb4c8));
    rug.rotation.x = -Math.PI / 2; rug.scale.set(7.5, 5.5, 1); rug.position.y = .02; rug.receiveShadow = true; RM.add(rug);
    const rr = new T.Mesh(new T.RingGeometry(.93, 1, 48), mat(0xfff3f6));
    rr.rotation.x = -Math.PI / 2; rr.scale.set(7.5, 5.5, 1); rr.position.y = .03; RM.add(rr);
    box(.1, 4.2, .1, 0xc9a27a, 11.5, 2.1, -8); box(1, .12, 1, 0xc9a27a, 11.5, .06, -8);
    const shade = new T.Mesh(new T.CylinderGeometry(.55, .95, 1.1, 20, 1, true),
      new T.MeshStandardMaterial({ color: 0xffeec4, emissive: 0xffe3a8, emissiveIntensity: .3, side: T.DoubleSide }));
    shade.position.set(11.5, 4.6, -8); shade.castShadow = true; RM.add(shade);
    const pot = new T.Mesh(new T.CylinderGeometry(.6, .45, .9, 14), mat(0xe9a58c));
    pot.position.set(-11.5, .45, -8); pot.castShadow = true; RM.add(pot);
    [[-.25, 0x6fbf7f, -.35], [.25, 0x7fcf8f, .35], [0, 0x5fb272, 0]].forEach((l) => {
      const m = new T.Mesh(sph, mat(l[1]));
      m.scale.set(.28, 1, .28); m.position.set(-11.5 + l[0], 1.8, -8); m.rotation.z = l[2]; m.castShadow = true; RM.add(m);
    });
    box(2.6, .35, 1.1, 0xf7c6d4, 6, .18, 5);
    [[-.5, .85, 0xffd6e2, .3], [.55, .8, 0xd9c7f5, -.3]].forEach((q) => {
      const m = new T.Mesh(sph, mat(q[2]));
      m.scale.set(.75, .7, .55); m.position.set(6 + q[0], q[1], 5); m.rotation.z = q[3]; m.castShadow = true; RM.add(m);
    });
    const mug = new T.Mesh(new T.CylinderGeometry(.34, .3, .7, 14), mat(0xffffff));
    mug.position.set(-4, .35, 6); mug.castShadow = true; RM.add(mug);
    const cocoa = new T.Mesh(new T.CircleGeometry(.3, 14), mat(0xc9926b));
    cocoa.rotation.x = -Math.PI / 2; cocoa.position.set(-4, .71, 6); RM.add(cocoa);
    const hd = new T.Mesh(new T.TorusGeometry(.2, .05, 6, 12), mat(0xffffff));
    hd.position.set(-3.62, .38, 6); RM.add(hd);
    this.steam = [0, 1, 2].map(() => {
      const m = new T.Mesh(new T.SphereGeometry(.09, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6 }));
      RM.add(m);
      return m;
    });
    // Solid furniture footprints. The bear radius is added by PlayerPhysics.
    COL.push(
      { x: -11.5, z: -8, r: .58 },
      { x: 11.5, z: -8, r: .42 },
      { x: -4, z: 6, r: .28 },
      // Sofa base and cushions.
      { minX: 4.7, maxX: 7.3, minZ: 4.35, maxZ: 5.65 },
      // Room side and back walls.
      { minX: -14, maxX: -13.72, minZ: -11, maxZ: 11 },
      { minX: 13.72, maxX: 14, minZ: -11, maxZ: 11 },
      { minX: -14, maxX: 14, minZ: -11.15, maxZ: -10.85 },
      // Front wall segments preserve the central garden doorway.
      { minX: -14, maxX: -10.5, minZ: 10.85, maxZ: 11.15 },
      { minX: -6.3, maxX: -1.72, minZ: 10.85, maxZ: 11.15 },
      { minX: 1.72, maxX: 6.3, minZ: 10.85, maxZ: 11.15 },
      { minX: 10.5, maxX: 14, minZ: 10.85, maxZ: 11.15 },
      // Window sections are solid at bear height; the visible glass remains decorative.
      { minX: -10.5, maxX: -6.3, minZ: 10.85, maxZ: 11.15 },
      { minX: 6.3, maxX: 10.5, minZ: 10.85, maxZ: 11.15 }
    );

    // Pastel fairy lights.
    const bm = [0xffd36b, 0xff9ec0, 0xc9a6ff, 0x8fd3ff].map((c) => new T.MeshBasicMaterial({ color: c })), bgm = new T.SphereGeometry(.17, 10, 8);
    function garland(ax, az, bx, bz, y0) {
      const n = 12, pts = new Float32Array((n + 1) * 3);
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = y0 - 1.1 * 4 * t * (1 - t);
        pts.set([x, y, z], i * 3);
        if (i > 0 && i < n) { const b = new T.Mesh(bgm, bm[i % 4]); b.position.set(x, y - .1, z); RM.add(b); bulbs.push(b); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pts, 3));
      RM.add(new T.Line(g, new T.LineBasicMaterial({ color: 0xc9a27a })));
    }
    garland(-13.6, -10.8, 13.6, -10.8, 8.4); garland(-13.8, -10.4, -13.8, 10.4, 8.4); garland(13.8, -10.4, 13.8, 10.4, 8.4);

    // Continuous matched gable roof with a clean ridge and equal eaves.
    const roofMaterial = new T.MeshStandardMaterial({color:0x795563,roughness:.96,side:T.DoubleSide});
    const roofPanel = (negative) => {
      const z = negative ? -11.7 : 11.7;
      const v = negative ? [-14.6,7.55,z,14.6,7.55,z,14.6,12.05,0,-14.6,12.05,0]
        : [-14.6,12.05,0,14.6,12.05,0,14.6,7.55,z,-14.6,7.55,z];
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(new Float32Array(v),3));geo.setIndex([0,2,1,0,3,2]);geo.computeVertexNormals();
      const panel = new T.Mesh(geo,roofMaterial);
      panel.castShadow=panel.receiveShadow=true;RM.add(panel);
      box(29.5,.32,.38,0xb78379,0,7.55,z);
    };
    roofPanel(true);roofPanel(false);
    box(29.8,.58,.72,0x754b59,0,12.02,0);
  }

  animate(tm) {
    this.bulbs.forEach((b, i) => b.scale.setScalar(1 + .28 * Math.sin(tm * 2.2 + i * .9)));
    this.steam.forEach((m, i) => {
      const u = (tm * .35 + i / 3) % 1;
      m.position.set(-4 + Math.sin(tm + i) * .1, .95 + u * 1.1, 6);
      m.material.opacity = .6 * (1 - u);
      m.scale.setScalar(.6 + u);
    });
  }
}
