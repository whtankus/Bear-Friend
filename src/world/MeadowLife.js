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
    const vertices=[],indices=[],shoreVertices=[],shoreIndices=[];
    for(let i=0;i<path.length;i++){
      const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
      const width=2.15+Math.sin(i*.19)*.22+Math.sin(i*.071)*.2;
      const y=this.terrain.height(p[0],p[1])+.2;
      for(const side of [-1,1]) {
        const x=p[0]+nx*width*side,z=p[1]+nz*width*side;
        vertices.push(x,y,z);
        const sx=p[0]+nx*(width+1.05)*side,sz=p[1]+nz*(width+1.05)*side;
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
    const bridge=new THREE.Group();bridge.name='river-wooden-bridge';
    const wood=new THREE.MeshStandardMaterial({color:0x9b704d,roughness:.94});
    const deck=new THREE.Mesh(new THREE.BoxGeometry(7.5,.3,3.1),wood);deck.position.set(2,this.terrain.height(2,-22)+.72,-22);deck.rotation.y=.36;deck.castShadow=deck.receiveShadow=true;bridge.add(deck);
    for(const side of [-1,1]) {
      for(let i=0;i<6;i++){const post=new THREE.Mesh(new THREE.BoxGeometry(.14,.78,.14),wood);post.position.set(2+Math.cos(.36)*side*1.35,.98+this.terrain.height(2,-22),-22+Math.sin(.36)*side*1.35+(i-2.5)*1.25);post.castShadow=true;bridge.add(post);}
      const rail=new THREE.Mesh(new THREE.BoxGeometry(7.5,.13,.13),wood);rail.position.set(2,.98+this.terrain.height(2,-22),-22+side*1.35);rail.rotation.y=.36;bridge.add(rail);
    }
    this.add(bridge);
  }
  _animal(kind,x,z,color) {
    const group=new THREE.Group();group.name='meadow-npc-'+kind;
    const fur=new THREE.MeshStandardMaterial({color,roughness:.96}),dark=new THREE.MeshStandardMaterial({color:0x49372f,roughness:.9}),sphere=new THREE.SphereGeometry(1,12,9);
    const part=(material,pos,scale)=>{const mesh=new THREE.Mesh(sphere,material);mesh.position.set(...pos);mesh.scale.set(...scale);mesh.castShadow=true;group.add(mesh);return mesh;};
    part(fur,[0,.5,0],kind==='deer'?[.4,.48,.68]:kind==='duck'?[.34,.28,.45]:[.38,.34,.56]);
    const head=part(fur,[0,.95,.34],kind==='deer'?[.29,.31,.3]:[.25,.24,.28]);
    part(dark,[0,.91,.59],[.09,.06,.06]);
    for(const sx of [-1,1])for(const sz of [-1,1])part(fur,[sx*.2,.18,sz*.25],[.085,.22,.085]);
    if(kind==='deer')for(const sx of [-1,1]){part(dark,[sx*.17,1.38,.32],[.045,.28,.045]);part(dark,[sx*.28,1.58,.32],[.11,.045,.045]);}
    if(kind==='fox')part(fur,[0,.48,-.62],[.15,.16,.48]);
    group.position.set(x,this.terrain.height(x,z),z);this.add(group);
    group.userData={kind,baseX:x,baseZ:z,phase:this.random()*Math.PI*2,head};this.animals.push(group);
  }
  _animals() {
    this._animal('deer',-35,18,0xb77b4e);this._animal('fox',48,28,0xc96f3d);this._animal('deer',68,-47,0xc18b5a);
    for(let i=0;i<3;i++)this._animal('duck',-12+i*2.8,-26+i*.8,0xf0d18a);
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
    this.riverGlints.forEach((glint,i)=>{const p=glint.userData.phase;glint.position.x=glint.userData.baseX+Math.sin(time*.35+p)*.16;glint.material.opacity=.12+.2*(.5+.5*Math.sin(time*1.4+p));});
    this.animals.forEach(group=>{const u=group.userData,p=u.phase;group.position.x=u.baseX+Math.sin(time*.2+p)*.5;group.position.z=u.baseZ+Math.cos(time*.17+p)*.38;group.position.y=this.terrain.height(group.position.x,group.position.z);group.rotation.y=Math.sin(time*.18+p)*.25;u.head.rotation.x=Math.sin(time*1.2+p)*.07;});
    this.insects.forEach(group=>{const u=group.userData,p=u.phase;group.position.set(u.x+Math.sin(time*.8+p)*.75,this.terrain.height(u.x,u.z)+1.2+Math.sin(time*2+p)*.42,u.z+Math.cos(time*.6+p)*.65);const flap=Math.sin(time*22+p)*.75;u.left.rotation.z=flap;u.right.rotation.z=-flap;});
  }
}
