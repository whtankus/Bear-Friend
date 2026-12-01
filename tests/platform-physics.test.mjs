import assert from 'node:assert/strict';
import { PlayerPhysics } from '../src/player/PlayerPhysics.js';

const terrain = {
  mode: 'garden',
  height: () => 0,
  get boundX() { return 100; },
  get boundZ() { return 100; },
};
const neutral = { mx: 0, mz: 0, run: false };

// A grounded player can step onto a low stone without falling through it.
const stonePhysics = new PlayerPhysics(terrain);
stonePhysics.resetTo(0,0);
stonePhysics.step(1 / 60, neutral, 0, [], [
  { minX: -1, maxX: 1, minZ: -1, maxZ: 1, topY: 0.45 },
]);
assert.equal(stonePhysics.ground, true);
assert.equal(stonePhysics.y, 0.45, 'low stepping stone supports the player');

// A player falling from above lands on the bridge deck rather than the pond floor.
const bridgePhysics = new PlayerPhysics(terrain);
bridgePhysics.resetTo(0,0);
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

// Sloped bridge approaches use their height gradient, keeping the player grounded.
const rampPhysics = new PlayerPhysics(terrain);
rampPhysics.resetTo(0,0);
rampPhysics.vx = 2;
for (let i = 0; i < 8; i++) {
  rampPhysics.step(1 / 60, neutral, 0, [], [
    { minX: 0, maxX: 3, minZ: -1, maxZ: 1, topY: 0, slopeX: 0.25 },
  ]);
}
assert.equal(rampPhysics.ground, true, 'the bridge ramp remains walkable');
assert.ok(rampPhysics.y > 0, 'the ramp raises the player along its slope');

console.log('Bridge, ramp and stepping-platform physics tests passed');
