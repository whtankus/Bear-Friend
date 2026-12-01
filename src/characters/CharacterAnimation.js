import { clamp } from '../core/util.js';

// Procedural locomotion pose for a bear rig. `tm` is game time (idle breathing).
export function poseBear(b, dt, sp, air, sq, vy, tm) {
  b.ph += dt * (2.5 + sp * 1.15);
  const k = clamp(sp / 5, 0, 1), sw = Math.sin(b.ph) * k * .9;
  const idle = Math.sin(tm * 2 + b.ph0) * .012 * (1 - clamp(sp / 2, 0, 1));
  b.legL.rotation.x = air ? -.5 : sw;
  b.legR.rotation.x = air ? .4 : -sw;
  b.armL.rotation.x = air ? -2.4 : -sw * .9;
  b.armR.rotation.x = air ? -2.4 : sw * .9;
  b.body.position.y = air ? 0 : Math.abs(Math.sin(b.ph)) * .09 * k;
  b.body.scale.set(1 + sq * .5 + idle, 1 - sq + (air && vy > 0 ? .06 : 0) - idle, 1 + sq * .5 + idle);
  b.head.rotation.x = air ? -.15 : Math.sin(b.ph * 2) * .03 * k;
}

// Layer an emote on top of the locomotion pose (called after poseBear).
export function applyEmote(b, id, t) {
  const s = Math.sin;
  if (id === 'wave') { b.armR.rotation.x = -2.7; b.armR.rotation.z = .4 + s(t * 11) * .45; }
  else if (id === 'hug') { b.armL.rotation.x = b.armR.rotation.x = -1.4; b.armL.rotation.z = .55; b.armR.rotation.z = -.55; b.body.scale.y *= 1 - .04 * s(t * 6); }
  else if (id === 'dance') { b.body.position.y = Math.abs(s(t * 8)) * .3; b.body.rotation.z = s(t * 4) * .22; b.armL.rotation.x = -2.4 + s(t * 8) * .6; b.armR.rotation.x = -2.4 - s(t * 8) * .6; b.legL.rotation.x = s(t * 8) * .7; b.legR.rotation.x = -s(t * 8) * .7; }
  else if (id === 'clap') { b.armL.rotation.x = b.armR.rotation.x = -1.35; b.armL.rotation.z = .35 + s(t * 16) * .2; b.armR.rotation.z = -.35 - s(t * 16) * .2; }
  else if (id === 'sleep') { b.head.rotation.x = .5; b.body.scale.y *= 1 + .03 * s(t * 2); b.body.rotation.x = .08 * s(t * 1.5); }
  else if (id === 'peekaboo') { const o = t < 1.4; b.armL.rotation.x = b.armR.rotation.x = o ? -2.6 : -1; b.armL.rotation.z = o ? .75 : .3; b.armR.rotation.z = o ? -.75 : -.3; }
  else if (id === 'kiss' || id === 'flykiss') { b.head.rotation.x = -.2; b.armR.rotation.x = -2.2 + (id === 'flykiss' ? s(t * 6) * .3 : 0); b.armR.rotation.z = -.2; }
  else if (id === 'feed') { b.armR.rotation.x = -2 + s(t * 6) * .2; b.armR.rotation.z = -.3; }
  else if (id === 'hands') { b.armL.rotation.z = -.9; b.armR.rotation.z = .9; b.armL.rotation.x = b.armR.rotation.x = -.4; }
}
