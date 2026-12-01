import * as THREE from 'three';

// Fur / outline colour pairs offered in Settings (index stored in the save).
export const BEAR_COLORS = [['#a1704a', '#7e5236'], ['#fff3e4', '#dcc9b4'], ['#d9a05b', '#9c6a2e'], ['#e9a0a6', '#b36c75'], ['#9aa0ab', '#6c727d']];

// Builds the placeholder character meshes from the prototype: a brown bear and a
// cream bear with a pink bow (and, via blob(), the white bunny).
export class BearFactory {
  constructor(scene, shared) {
    this.scene = scene;
    this.sphere = shared.sphere;
    const mat = shared.mat;
    this.mat = mat;
    // Materials shared by every character (created once, reused).
    this.nose = mat(0x4a3027);
    this.eye = mat(0x2e1f19);
    this.inner = mat(0xe7a98f);
    this.cheek = mat(0xf0a3b4);
    this.pad = mat(0xf0a3b4);
    this.white = mat(0xffffff);
  }

  // A scaled sphere parented to `parent`; `outline` (optional) adds a slightly
  // larger back-faced shell for the cartoon outline.
  blob(parent, material, r, x, y, z, sx = 1, sy = 1, sz = 1, outline = null) {
    const o = new THREE.Mesh(this.sphere, material);
    o.scale.set(r * sx, r * sy, r * sz);
    o.position.set(x, y, z);
    o.castShadow = true;
    if (outline) {
      const h = new THREE.Mesh(this.sphere, outline);
      h.scale.setScalar(1.055);
      o.add(h);
    }
    parent.add(o);
    return o;
  }

  // Returns the bear rig: { root, body, head, fur, ol, ph, ph0, sg, armL, armR, legL, legR }.
  makeBear(furColor, muzzleColor, bow, phase0, outlineColor) {
    const { mat, nose, eye, inner, cheek, pad, white } = this;
    const bowMat = bow ? mat(0xf27fa6) : null;
    const blob = this.blob.bind(this);
    const fur = mat(furColor), muz = mat(muzzleColor);
    const ol = new THREE.MeshBasicMaterial({ color: outlineColor, side: THREE.BackSide });
    const root = new THREE.Group(), body = new THREE.Group();
    root.name = bow ? 'bear-companion-root' : 'bear-player-root';
    body.name = 'bear-body-rig';
    root.add(body);
    this.scene.add(root);

    blob(body, fur, .6, 0, .95, 0, 1, 1.1, .95, ol);
    blob(body, muz, .4, 0, .9, .38, 1, 1.05, .5);
    blob(body, fur, .18, 0, .6, -.58, 1, 1, 1, ol);

    const head = new THREE.Group();
    head.position.set(0, 1.85, 0);
    body.add(head);
    blob(head, fur, .62, 0, 0, 0, 1, 1, 1, ol);
    blob(head, fur, .2, -.46, .5, 0, 1, 1, 1, ol);
    blob(head, fur, .2, .46, .5, 0, 1, 1, 1, ol);
    blob(head, inner, .11, -.46, .5, .12);
    blob(head, inner, .11, .46, .5, .12);
    blob(head, muz, .28, 0, -.14, .5, 1, .8, .9);
    blob(head, nose, .09, 0, -.02, .76, 1.2, .85, .8);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.085, .013, 6, 14, Math.PI), nose);
    smile.rotation.z = Math.PI;
    smile.position.set(0, -.13, .74);
    head.add(smile);
    blob(head, eye, .085, -.22, .1, .55);
    blob(head, eye, .085, .22, .1, .55);
    blob(head, white, .03, -.19, .14, .62);
    blob(head, white, .03, .25, .14, .62);
    blob(head, cheek, .12, -.38, -.1, .47, 1.1, .65, .4);
    blob(head, cheek, .12, .38, -.1, .47, 1.1, .65, .4);
    if (bow) {
      blob(head, bowMat, .13, .16, .58, .3, 1.3, .8, .6);
      blob(head, bowMat, .13, .4, .58, .3, 1.3, .8, .6);
      blob(head, bowMat, .07, .28, .58, .33);
    }

    const limb = (x, y, r, len, hand) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      body.add(g);
      blob(g, fur, r, 0, -len, 0, 1, 1.3, 1, ol);
      if (hand) {
        blob(g, fur, .17, 0, -.52, .04, 1, 1, 1, ol);
        blob(g, pad, .075, 0, -.52, .17, 1, .9, .5);
      } else {
        blob(g, fur, .21, 0, -.4, .1, 1, .7, 1.3, ol);
        [-.09, 0, .09].forEach((q) => blob(g, pad, .05, q, -.42, .36));
      }
      return g;
    };
    return {
      root, body, head, fur, ol, ph: 0, ph0: phase0, sg: false,
      armL: limb(-.66, 1.35, .2, .22, 1), armR: limb(.66, 1.35, .2, .22, 1),
      legL: limb(-.3, .55, .26, .2), legR: limb(.3, .55, .26, .2),
    };
  }
}

// Apply one of the BEAR_COLORS pairs to a bear rig.
export function applyBearColor(bear, index) {
  const f = BEAR_COLORS[index] || BEAR_COLORS[0];
  bear.fur.color.set(f[0]);
  bear.ol.color.set(f[1]);
}
