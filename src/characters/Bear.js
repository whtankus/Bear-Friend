import * as THREE from 'three';

// Fur / outline colour pairs offered in Settings (index stored in the save).
export const BEAR_COLORS = [['#a1704a', '#7e5236'], ['#fff3e4', '#dcc9b4'], ['#d9a05b', '#9c6a2e'], ['#e9a0a6', '#b36c75'], ['#9aa0ab', '#6c727d']];

// Builds the current procedural bear rig. The named groups and attachment
// anchors intentionally form a stable interface for a future Blender GLB rig.
export class BearFactory {
  constructor(scene, shared) {
    this.scene = scene;
    this.sphere = shared.sphere;
    this.mat = shared.mat;

    // Shared facial materials: reused by both bears and the bunny.
    this.nose = new THREE.MeshStandardMaterial({ color: 0x4a3027, roughness: .34 });
    this.eye = new THREE.MeshStandardMaterial({ color: 0x2e1f19, roughness: .16 });
    this.eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfff9f2, roughness: .24 });
    this.iris = new THREE.MeshStandardMaterial({ color: 0x6b4637, roughness: .22 });
    this.furTexture = typeof document !== 'undefined' ? this._makeFurTexture() : null;
    this.glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.inner = this.mat(0xe7a98f);
    this.cheek = new THREE.MeshStandardMaterial({ color: 0xf0a3b4, roughness: 1, transparent: true, opacity: .68 });
    this.pad = this.mat(0xeaa0b4);
    this.bowMat = this.mat(0xf27fa6);
  }

  _makeFurTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    let seed = 0x6f3a21;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 720; i++) {
      const x = random() * 128, y = random() * 128;
      ctx.strokeStyle = i % 3 ? 'rgba(72,48,34,.055)' : 'rgba(255,255,255,.18)';
      ctx.lineWidth = .35 + random() * .55;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - .5) * 1.5, y - .8 - random() * 3.2);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2.5, 2.5);
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }

  // A scaled sphere parented to `parent`; the optional back-faced shell gives
  // the soft illustrated silhouette used throughout the current game.
  blob(parent, material, r, x, y, z, sx = 1, sy = 1, sz = 1, outline = null) {
    const o = new THREE.Mesh(this.sphere, material);
    o.scale.set(r * sx, r * sy, r * sz);
    o.position.set(x, y, z);
    o.castShadow = true;
    if (outline) {
      const h = new THREE.Mesh(this.sphere, outline);
      h.scale.setScalar(1.055);
      h.userData.isSilhouetteShell = true;
      o.add(h);
    }
    parent.add(o);
    return o;
  }

  _anchor(parent, name, position) {
    const anchor = new THREE.Group();
    anchor.name = name;
    anchor.position.copy(position);
    anchor.userData.attachmentPoint = true;
    parent.add(anchor);
    return anchor;
  }

  _makeLimb(body, fur, outline, side, kind) {
    const isArm = kind === 'arm';
    const group = new THREE.Group();
    group.name = `${kind}-${side < 0 ? 'left' : 'right'}`;
    group.position.set(side * (isArm ? .64 : .29), isArm ? 1.37 : .55, 0);
    body.add(group);

    if (isArm) {
      this.blob(group, fur, .205, 0, -.24, 0, 1, 1.25, 1, outline);
      this.blob(group, fur, .19, 0, -.52, .045, 1.05, .9, 1.05, outline);
      this.blob(group, this.pad, .075, 0, -.53, .205, 1, .9, .45);
    } else {
      this.blob(group, fur, .235, 0, -.22, 0, 1, 1.2, 1, outline);
      this.blob(group, fur, .235, 0, -.43, .13, 1.12, .72, 1.28, outline);
      // Toe pads and central paw pad sit on the forward-facing sole.
      this.blob(group, this.pad, .105, 0, -.46, .305, 1.15, .8, .5);
      [-.13, -.045, .045, .13].forEach((x) => {
        this.blob(group, this.pad, .046, x, -.39, .345, 1, .9, .55);
      });
    }
    return group;
  }

  // Returns a compatible rig: root/body/head/arms/legs plus attachment anchors.
  // Existing game systems depend on these stable property names.
  makeBear(furColor, muzzleColor, bow, phase0, outlineColor) {
    const { mat, nose, eye, eyeWhite, iris, glint, inner, cheek, pad, bowMat } = this;
    const blob = this.blob.bind(this);
    const fur = mat(furColor);
    if (this.furTexture) {
      fur.map = this.furTexture;
      fur.roughness = .98;
      fur.metalness = 0;
      fur.needsUpdate = true;
    }
    const muz = mat(muzzleColor);
    const belly = mat(muzzleColor);
    const outline = new THREE.MeshBasicMaterial({ color: outlineColor, side: THREE.BackSide });

    const root = new THREE.Group();
    root.name = bow ? 'bear-companion-root' : 'bear-player-root';
    const body = new THREE.Group();
    body.name = 'bear-body-rig';
    root.add(body);
    this.scene.add(root);

    // Pear-shaped torso, chest bib and small tail give the body a more readable
    // bear silhouette without changing its root scale or ground contact.
    blob(body, fur, .62, 0, .91, 0, 1.08, 1.18, .98, outline);
    blob(body, belly, .39, 0, .88, .49, 1, 1.13, .34);
    blob(body, fur, .17, 0, .62, -.59, 1.08, 1, 1, outline);

    const head = new THREE.Group();
    head.name = 'bear-head-rig';
    head.position.set(0, 1.86, .015);
    body.add(head);

    // Head and ears: inner-ear geometry is now inset into the ear rather than
    // floating beside it.
    blob(head, fur, .61, 0, 0, 0, 1.02, 1.02, 1, outline);
    blob(head, fur, .205, -.45, .45, -.005, 1.05, 1.04, .9, outline);
    blob(head, fur, .205, .45, .45, -.005, 1.05, 1.04, .9, outline);
    blob(head, inner, .125, -.45, .455, .145, 1, 1.05, .42);
    blob(head, inner, .125, .45, .455, .145, 1, 1.05, .42);

    // Muzzle, raised nose and curved smile.
    blob(head, muz, .255, 0, -.145, .49, 1.18, .83, .76);
    blob(head, muz, .16, -.105, -.13, .635, 1, .8, .45);
    blob(head, muz, .16, .105, -.13, .635, 1, .8, .45);
    blob(head, nose, .09, 0, -.005, .77, 1.18, .86, .72);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.086, .012, 6, 18, Math.PI), nose);
    smile.name = 'bear-smile';
    smile.rotation.z = Math.PI;
    smile.position.set(0, -.245, .692);
    head.add(smile);

    // Expressive eyes: warm sclera, iris, pupil and small catchlights.
    const makeEye = (side) => {
      const g = new THREE.Group();
      g.name = side < 0 ? 'eye-left' : 'eye-right';
      g.position.set(side * .225, .115, .505);
      head.add(g);
      blob(g, eyeWhite, .105, 0, 0, 0, .9, 1.08, .46);
      blob(g, iris, .071, side * -.009, -.004, .043, .92, 1.02, .55);
      blob(g, eye, .044, side * -.009, -.005, .075, .9, 1.05, .48);
      blob(g, glint, .019, -.021, .031, .099, 1, 1, .55);
      blob(g, glint, .009, .025, -.025, .098, 1, 1, .55);
      return g;
    };
    const eyeL = makeEye(-1), eyeR = makeEye(1);

    // Soft brows and cheek warmth add expression without requiring a texture.
    const browMat = mat(outlineColor);
    const browL = new THREE.Mesh(new THREE.TorusGeometry(.095, .018, 6, 16, Math.PI * .72), browMat);
    const browR = browL.clone();
    browL.name = 'brow-left'; browR.name = 'brow-right';
    browL.position.set(-.225, .285, .525); browR.position.set(.225, .285, .525);
    browL.rotation.z = .16; browR.rotation.z = -.16;
    head.add(browL, browR);
    blob(head, cheek, .105, -.37, -.12, .45, 1.2, .62, .32);
    blob(head, cheek, .105, .37, -.12, .45, 1.2, .62, .32);

    // Tiny forehead tufts make the silhouette less geometrically generic.
    blob(head, fur, .095, -.095, .52, .22, 1, .9, .8, outline);
    blob(head, fur, .095, .015, .56, .22, 1, .9, .8, outline);
    blob(head, fur, .085, .115, .51, .22, 1, .9, .8, outline);

    if (bow) {
      blob(head, bowMat, .13, .16, .55, .28, 1.3, .82, .65);
      blob(head, bowMat, .13, .4, .55, .28, 1.3, .82, .65);
      blob(head, bowMat, .067, .28, .55, .32);
    }

    const armL = this._makeLimb(body, fur, outline, -1, 'arm');
    const armR = this._makeLimb(body, fur, outline, 1, 'arm');
    const legL = this._makeLimb(body, fur, outline, -1, 'leg');
    const legR = this._makeLimb(body, fur, outline, 1, 'leg');

    // Stable future customisation points; accessories remain separate objects
    // and can be attached/detached without editing the base bear geometry.
    const attachments = {
      head: this._anchor(head, 'attachment-headwear', new THREE.Vector3(0, .56, 0)),
      neck: this._anchor(body, 'attachment-neckwear', new THREE.Vector3(0, 1.48, .42)),
      back: this._anchor(body, 'attachment-backpack', new THREE.Vector3(0, 1.12, -.58)),
    };

    // Preserve the existing rig contract while exposing facial nodes for future
    // expression/blink animation.
    return {
      root, body, head, fur, ol: outline, ph: 0, ph0: phase0, sg: false,
      armL, armR, legL, legR, eyeL, eyeR, browL, browR, attachments,
      face: { eyeL, eyeR, browL, browR, smile },
      animationState: 'idle',
    };
  }
}

// Apply one of the BEAR_COLORS pairs to a bear rig.
export function applyBearColor(bear, index) {
  const f = BEAR_COLORS[index] || BEAR_COLORS[0];
  bear.fur.color.set(f[0]);
  bear.ol.color.set(f[1]);
}
