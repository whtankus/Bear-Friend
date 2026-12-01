import assert from 'node:assert/strict';
import { PlayerPhysics } from '../src/player/PlayerPhysics.js';

const terrain = {
  mode: 'garden',
  height: () => 0,
  get boundX() { return 100; },
  get boundZ() { return 100; },
};
const neutral = { mx: 0, mz: 0, run: false };
const moveRight = { mx: 1, mz: 0, run: false };

// Walking from the ground onto a low stone is supported.
const stepPhysics = new PlayerPhysics(terrain);
stepPhysics.resetTo(0, 0);
stepPhysics.step(1 / 60, neutral, 0, [], [
  { minX: -1, maxX: 1, minZ: -1, maxZ: 1, topY: .45 },
]);
assert.equal(stepPhysics.ground, true);
assert.equal(stepPhysics.y, .45, 'low stepping stone supports the player');

// A jump from the ground reaches a taller block and lands on its top.
const jumpPhysics = new PlayerPhysics(terrain);
jumpPhysics.resetTo(0, 0);
jumpPhysics.bufferJump();
let sawAirborne = false;
for (let i = 0; i < 90; i++) {
  jumpPhysics.step(1 / 60, neutral, 0, [], [
    { minX: -.8, maxX: .8, minZ: -.8, maxZ: .8, topY: 1.05 },
  ]);
  sawAirborne ||= !jumpPhysics.ground;
  if (i > 5 && sawAirborne && jumpPhysics.ground) break;
}
assert.equal(sawAirborne, true, 'jump leaves the ground');
assert.equal(jumpPhysics.ground, true, 'jump lands on the raised block');
assert.equal(jumpPhysics.y, 1.05, 'jump lands on the platform top');

// A falling player lands on the bridge deck rather than the pond floor.
const bridgePhysics = new PlayerPhysics(terrain);
bridgePhysics.resetTo(0, 0);
bridgePhysics.y = 2;
bridgePhysics.vy = -4;
bridgePhysics.ground = false;
for (let i = 0; i < 30 && !bridgePhysics.ground; i++) {
  bridgePhysics.step(1 / 60, neutral, 0, [], [
    { minX: -4, maxX: 4, minZ: -2, maxZ: 2, topY: 1.2 },
  ]);
}
assert.equal(bridgePhysics.ground, true, 'falling player lands on the bridge');
assert.equal(bridgePhysics.y, 1.2, 'bridge collision uses the visible deck top');

// A sloped approach should smoothly raise a grounded player.
const rampPhysics = new PlayerPhysics(terrain);
rampPhysics.resetTo(0, 0);
rampPhysics.vx = 2;
for (let i = 0; i < 8; i++) {
  rampPhysics.step(1 / 60, neutral, 0, [], [
    { minX: 0, maxX: 3, minZ: -1, maxZ: 1, topY: 0, slopeX: .25 },
  ]);
}
assert.equal(rampPhysics.ground, true, 'the bridge ramp remains walkable');
assert.ok(rampPhysics.y > 0, 'the ramp raises the player along its slope');

// A circular obstacle blocks the player without disabling tangential movement.
const obstaclePhysics = new PlayerPhysics(terrain);
obstaclePhysics.resetTo(0, 0);
obstaclePhysics.step(1 / 60, moveRight, 0, [{ x: .3, z: 0, r: .5 }], []);
assert.ok(obstaclePhysics.x < -.5, 'the player is pushed away from an overlapping obstacle');
assert.ok(Math.abs(obstaclePhysics.z) < .01, 'unblocked axis remains stable');

console.log('Movement, jump, bridge, ramp and obstacle physics tests passed');
