import * as THREE from 'three';
import { MEADOW_RIVER_ANCHORS } from './MeadowLayout.js';

// Ambient meadow life: a winding river, timber bridge, woodland animals and insects.
export class MeadowLife {
  constructor(scene, terrain) {
    this.scene = scene; this.terrain = terrain; this.objects = []; this.platforms = [];
    this.animals = []; this.insects = []; this.seed = 0x1a2b3c4d; this.callSignal = null;
    this._river(); this._animals(); this._insects();
  }
  random() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  add(object) { this.scene.add(object); this.objects.push(object); return object; }
  _river() {
    const anchors = MEADOW_RIVER_ANCHORS;
    const catmull = (p0,p1,p2,p3,t) => .5 * (2*p1 + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t*t + (-p0+3*p1-3*p2+p3)*t*t*t);
    const path = [];
    for (let i=0;i<anchors.length-1;i++) {
      const p0=anchors[Math.max(0,i-1)],p1=anchors[i],p2=anchors[i+1],p3=anchors[Math.min(anchors.length-1,i+2)];
      for(let j=0;j<8;j++){const t=j/8;path.push([catmull(p0[0],p1[0],p2[0],p3[0],t),catmull(p0[1],p1[1],p2[1],p3[1],t)]);}
    }
    path.push(anchors[anchors.length-1]);
    const vertices=[],indices=[],shoreVertices=[],shoreIndices=[];
    for(let i=0;i<path.length;i++){
      const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
      const width=2.65+Math.sin(i*.19)*.26+Math.sin(i*.071)*.22;
      const y=this.terrain.height(p[0],p[1])+.2;
      for(const side of [-1,1]) {
        const x=p[0]+nx*width*side,z=p[1]+nz*width*side;
        vertices.push(x,y,z);
        const sx=p[0]+nx*(width+1.35)*side,sz=p[1]+nz*(width+1.35)*side;
        shoreVertices.push(sx,this.terrain.height(sx,sz)+.11,sz);
      }
      if(i<path.length-1){const q=i*2;indices.push(q,q+1,q+2,q+1,q+3,q+2);shoreIndices.push(q,q+2,q+1,q+1,q+2,q+3);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertices),3));geo.setIndex(indices);geo.computeVertexNormals();
    const river=this.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x72bad4,transparent:true,opacity:.9,roughness:.12,metalness:.08,side:THREE.DoubleSide})));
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
    const bridge = new THREE.Group();
    bridge.name = 'river-wooden-bridge';
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b6041, roughness: .9 });
    const edgeWood = new THREE.MeshStandardMaterial({ color: 0x62432f, roughness: .96 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x858b80, roughness: 1 });
    const bridgeGround = this.terrain.height(2, -22);
    bridge.position.set(2, bridgeGround + .72, -22);
    // The long axis now crosses the river instead of running along its bank.
    bridge.rotation.y = 1.48;

    const addBridgePart = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bridge.add(mesh);
      return mesh;
    };

    // A gently crowned deck made from individual, visibly separated timber planks.
    for (let i = 0; i < 15; i++) {
      const x = -4.55 + i * .65;
      const arch = .12 + (1 - Math.pow(x / 4.8, 2)) * .28;
      const plank = addBridgePart(new THREE.BoxGeometry(.61, .2, 4.55),
        i % 3 === 0 ? edgeWood : wood, x, arch, 0);
      plank.name = 'bridge-deck-plank';
    }

    // Deep cross-beams and diagonal braces make the bridge feel supported.
    for (const x of [-3.5, -1.2, 1.2, 3.5]) {
      addBridgePart(new THREE.BoxGeometry(.24, .34, 4.85), edgeWood, x, -.12, 0);
    }
    for (const side of [-1, 1]) {
      for (const x of [-4.15, -2.75, -1.35, .05, 1.45, 2.85, 4.15]) {
        const arch = .12 + (1 - Math.pow(x / 4.8, 2)) * .28;
        const post = addBridgePart(new THREE.BoxGeometry(.19, 1.18, .19),
          edgeWood, x, arch + .62, side * 2.02);
        post.name = 'bridge-railing-post';
        addBridgePart(new THREE.BoxGeometry(.25, .12, .25), wood, x, arch + 1.25, side * 2.02);
      }
      // Two continuous rails on each side, with a darker lower guard rail.
      addBridgePart(new THREE.BoxGeometry(9.35, .17, .2), wood, 0, 1.54, side * 2.02);
      addBridgePart(new THREE.BoxGeometry(9.1, .12, .16), edgeWood, 0, .72, side * 2.02);
    }

    // Stone abutments and end aprons anchor the bridge into both river banks.
    for (const x of [-4.55, 4.55]) {
      addBridgePart(new THREE.BoxGeometry(.82, 1.25, 5.15), stone, x, -.55, 0);
      addBridgePart(new THREE.BoxGeometry(1.15, .22, 4.9), edgeWood, x, .12, 0);
    }
    const lanternMaterial = new THREE.MeshBasicMaterial({ color: 0xffd99b });
    for (const x of [-4.15, 4.15]) {
      for (const side of [-1, 1]) {
        const lantern = addBridgePart(new THREE.BoxGeometry(.16, .2, .16), lanternMaterial, x, 1.48, side * 2.02);
        lantern.name = 'bridge-warm-lantern';
      }
    }
    bridge.traverse((part) => { if (part.isMesh) part.receiveShadow = true; });
    this.add(bridge);
    const cos = Math.cos(bridge.rotation.y), sin = Math.sin(bridge.rotation.y);
    const bridgeX = bridge.position.x, bridgeZ = bridge.position.z, deckBaseY = bridge.position.y;
    this.platforms.push({
      contains: (x, z) => {
        const localX = cos * (x - bridgeX) - sin * (z - bridgeZ);
        const localZ = sin * (x - bridgeX) + cos * (z - bridgeZ);
        return Math.abs(localX) <= 4.78 && Math.abs(localZ) <= 2.25;
      },
      heightAt: (x, z) => {
        const localX = cos * (x - bridgeX) - sin * (z - bridgeZ);
        return deckBaseY + .22 + .28 * (1 - Math.pow(localX / 4.8, 2));
      },
    });
  }
  // Wildlife hears the player's musical call and briefly turns toward its source.
  call(x, z) {
    this.callSignal = { x, z, ttl: 3.4 };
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
      speed:0,roamRadius:kind==='deer'?5.5:kind==='fox'?4.2:2.6,seed:this.random()*100};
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
  update(dt,time,ix,iz,mode) {
    const visible=mode==='garden';this.objects.forEach(object=>object.visible=visible);if(!visible)return;
    if (this.callSignal) { this.callSignal.ttl -= dt; if (this.callSignal.ttl <= 0) this.callSignal = null; }
    this.riverGlints.forEach((glint)=>{const p=glint.userData.phase;glint.position.x=glint.userData.baseX+Math.sin(time*.35+p)*.16;glint.material.opacity=.12+.2*(.5+.5*Math.sin(time*1.4+p));});
    this.animals.forEach(group=>{
      const u=group.userData,p=u.phase,kind=u.kind;
      const dx=ix-group.position.x,dz=iz-group.position.z,playerDistance=Math.hypot(dx,dz);
      const startled=playerDistance<(kind==='duck'?2.8:4.2);
      const fleeAngle=Math.atan2(-dx,-dz);
      const signal=this.callSignal;
      const callDx=signal?signal.x-group.position.x:0, callDz=signal?signal.z-group.position.z:0;
      const callDistance=signal?Math.hypot(callDx,callDz):Infinity;
      const responding=!startled&&!!signal&&callDistance<24;
      const callAngle=responding?Math.atan2(callDx,callDz):0;
      const wanderAngle=u.seed+Math.sin(time*.13+p)*.9+Math.cos(time*.071+p)*.55;
      const desiredAngle=startled?fleeAngle:responding?callAngle:wanderAngle;
      const targetSpeed=startled?(kind==='deer'?4.2:kind==='fox'?3.4:1.7):(responding?(kind==='duck'?.48:1.05):(kind==='duck'?.22:.55+Math.sin(time*.3+p)*.16));
      const turn= Math.atan2(Math.sin(desiredAngle-group.rotation.y),Math.cos(desiredAngle-group.rotation.y));
      group.rotation.y+=turn*Math.min(1,dt*(startled?5:1.4));
      u.speed+=(targetSpeed-u.speed)*(1-Math.exp(-dt*(startled?5:2)));
      const roam=Math.hypot(group.position.x-u.baseX,group.position.z-u.baseZ);
      if(!startled&&!responding&&roam>u.roamRadius){u.seed=Math.atan2(u.baseX-group.position.x,u.baseZ-group.position.z);}
      const stride=u.speed*dt;
      group.position.x+=Math.sin(group.rotation.y)*stride;
      group.position.z+=Math.cos(group.rotation.y)*stride;
      group.position.x=Math.max(-98,Math.min(98,group.position.x));
      group.position.z=Math.max(-98,Math.min(98,group.position.z));
      const ground=this.terrain.height(group.position.x,group.position.z);
      const gait=Math.sin(time*(kind==='duck'?5: u.speed>1.2?9:3)+p);
      const walking=u.speed>.65;
      group.position.y=ground+(kind==='duck'?.045+Math.sin(time*2.3+p)*.045:Math.abs(gait)*.035*(walking?1:.3));
      u.bodyRig.rotation.z=walking?Math.sin(time*(startled?8:4)+p)*.035:Math.sin(time*.7+p)*.018;
      u.bodyRig.rotation.x=walking?Math.sin(time*(startled?9:4.5)+p)*.045:Math.sin(time*.8+p)*.025;
      u.bodyRig.scale.y=1+Math.sin(time*2.1+p)*.012;
      const blink=Math.pow(Math.max(0,Math.cos(time*.83+p*2)),34);
      u.eyes.forEach(eye=>{eye.scale.y=(kind==='duck'?.035:kind==='deer'?.055:.05)*(1-.88*blink);});
      if(u.head){
        const grazing=!startled&&kind!=='duck'&&Math.sin(time*.22+p)>.76;
        const alert=startled?-.12:responding?-.2:0;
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
