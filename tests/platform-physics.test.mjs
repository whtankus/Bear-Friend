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

const stepPhysics = new PlayerPhysics(terrain);
stepPhysics.resetTo(0, 0);
stepPhysics.step(1 / 60, neutral, 0, [], [
  { minX: -1, maxX: 1, minZ: -1, maxZ: 1, topY: .45 },
]);
assert.equal(stepPhysics.ground, true);
assert.equal(stepPhysics.y, .45, 'low stepping stone supports the player');

// A buffered jump can clear the side of an elevated rock and land on its top.
const rockPhysics = new PlayerPhysics(terrain);
rockPhysics.resetTo(0, 0);
rockPhysics.bufferJump();
const rockCollider = { x: 1, z: 0, r: .55, topY: .95 };
const rockPlatform = { shape: 'circle', x: 1, z: 0, radius: .58, topY: .95 };
let reachedRockTop = false;
for (let i = 0; i < 90; i++) {
  rockPhysics.step(1 / 60, i < 20 ? moveRight : neutral, 0, [rockCollider], [rockPlatform]);
  if (rockPhysics.ground && Math.abs(rockPhysics.y - .95) < .001) { reachedRockTop = true; break; }
}
assert.equal(reachedRockTop, true, 'jumping clears the obstacle and lands on a circular rock platform');

// A player falling from above lands on the bridge deck rather than the pond floor.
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

// A rotated bridge platform only catches the bear over its deck and follows
// the crown of the physical bridge surface.
const { MeadowLife } = await import('../src/world/MeadowLife.js');
const bridgeLife = new MeadowLife({ add() {} }, terrain);
const riverBridge = bridgeLife.platforms[0];
assert.ok(riverBridge.heightAt(2, -22) > riverBridge.heightAt(2, -26), 'river bridge collision follows the crowned deck');
assert.equal(riverBridge.contains(2, -22), true, 'river bridge center is walkable');
assert.equal(riverBridge.contains(8, -22), false, 'water beside the river bridge remains unsupported');
const riverBridgePhysics = new PlayerPhysics(terrain);
riverBridgePhysics.resetTo(2, -22);
riverBridgePhysics.y = 2;
riverBridgePhysics.vy = -4;
riverBridgePhysics.ground = false;
for (let i = 0; i < 30 && !riverBridgePhysics.ground; i++) {
  riverBridgePhysics.step(1 / 60, neutral, 0, [], bridgeLife.platforms);
}
assert.equal(riverBridgePhysics.ground, true, 'falling onto the rotated river bridge lands on its deck');
assert.ok(Math.abs(riverBridgePhysics.y - riverBridge.heightAt(2, -22)) < .001, 'river bridge landing matches the crowned deck');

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

// Obstacles do not disable movement along an unblocked axis.
const obstaclePhysics = new PlayerPhysics(terrain);
obstaclePhysics.resetTo(0, 0);
obstaclePhysics.step(1 / 60, moveRight, 0, [{ x: .3, z: 0, r: .5 }], []);
assert.ok(obstaclePhysics.x < -.5, 'the player is pushed away from an overlapping obstacle');
assert.ok(Math.abs(obstaclePhysics.z) < .01, 'the unblocked axis remains stable');

// Axis-aligned furniture blocks movement while allowing sliding around its edges.
const furniturePhysics = new PlayerPhysics(terrain);
furniturePhysics.resetTo(0, 0);
furniturePhysics.step(1 / 60, moveRight, 0, [
  { minX: .2, maxX: 1.2, minZ: -1, maxZ: 1 },
], []);
assert.ok(furniturePhysics.x < -.27, 'bear cannot pass through a rectangular furniture footprint');

// A room wall blocks the player, but the doorway remains traversable.
const wall = { minX: -4, maxX: 4, minZ: 2, maxZ: 2.2 };
const wallPhysics = new PlayerPhysics(terrain);
wallPhysics.resetTo(0, 0);
for (let i = 0; i < 60; i++) {
  wallPhysics.step(1 / 60, { mx: 0, mz: 1, run: false }, 0, [wall], []);
}
assert.ok(wallPhysics.z < 1.53, 'room wall blocks the bear before its collision radius crosses');
const doorwayPhysics = new PlayerPhysics(terrain);
doorwayPhysics.resetTo(5, 0);
for (let i = 0; i < 60; i++) {
  doorwayPhysics.step(1 / 60, { mx: 0, mz: 1, run: false }, 0, [wall], []);
}
assert.ok(doorwayPhysics.z > 2, 'open space beside the wall remains traversable');

console.log('Movement, jumping, platforms, rectangular furniture, room walls and obstacle tests passed');
