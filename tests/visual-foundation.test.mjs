import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BearFactory, applyBearColor } from '../src/characters/Bear.js';
import { poseBear } from '../src/characters/CharacterAnimation.js';
import { GLBCharacterLoader } from '../src/characters/GLBCharacter.js';
import { MeadowDetails } from '../src/world/MeadowDetails.js';
import { WeatherSystem } from '../src/world/WeatherSystem.js';
import { Terrain } from '../src/world/Terrain.js';
import { Environment } from '../src/world/Environment.js';
import { LivingRoom } from '../src/world/LivingRoom.js';
import { PlayerPhysics } from '../src/player/PlayerPhysics.js';

const previousDocument = globalThis.document;
const context2d = {
  fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {},
  set fillStyle(value) {}, set strokeStyle(value) {}, set lineWidth(value) {},
};
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return { width: 128, height: 128, getContext: () => context2d };
  },
};

const scene = new THREE.Scene();
const shared = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  mat: (color) => new THREE.MeshStandardMaterial({ color, roughness: .85 }),
};
const factory = new BearFactory(scene, shared);
const bear = factory.makeBear(0xa1704a, 0xdcb78f, false, 0, 0x7e5236);

assert.equal(bear.root.parent, scene, 'bear root is attached to the scene');
assert.equal(bear.root.name, 'bear-player-root', 'player root has a stable identifier');
assert.ok(bear.body.children.includes(bear.head), 'head remains attached to the body rig');
assert.ok(bear.root.children.length > 0, 'bear geometry was constructed');

let meshCount = 0;
bear.root.traverse((node) => {
  if (!node.isMesh) return;
  meshCount++;
  assert.ok(Number.isFinite(node.position.x + node.position.y + node.position.z), 'mesh positions are finite');
});
assert.ok(meshCount > 30, 'the bear includes layered body and facial detail');

applyBearColor(bear, 3);
assert.equal(bear.fur.color.getHex(), 0xe9a0a6, 'existing fur palette can still be applied');

const pose = (speed, airborne, verticalVelocity, options = {}) => {
  poseBear(bear, 1 / 60, speed, airborne, 0, verticalVelocity, 3, options);
  assert.ok(Number.isFinite(bear.body.scale.x + bear.body.scale.y + bear.body.scale.z), 'pose transforms remain finite');
};

pose(0, false, 0, { grounded: true });
assert.equal(bear.animationState, 'idle');
pose(3, false, 0, { grounded: true, run: false });
assert.equal(bear.animationState, 'walk');
pose(8, false, 0, { grounded: true, run: true });
assert.equal(bear.animationState, 'run');
pose(0, true, 5, { grounded: false });
assert.equal(bear.animationState, 'jump');
pose(0, true, -2, { grounded: false });
assert.equal(bear.animationState, 'fall');
pose(0, false, 0, { grounded: true, landing: .7 });
assert.equal(bear.animationState, 'land');
pose(0, false, 0, { grounded: true, landing: 0 });
assert.equal(bear.animationState, 'idle');

// Exercise the GLB adapter with a deterministic in-memory GLTF result. No
// external or placeholder model file is loaded by the live game at this stage.
const source = new THREE.Group();
source.name = 'asset-source';
let loadCount = 0;
const clip = new THREE.AnimationClip('idle', 1, []);
const loader = new GLBCharacterLoader({
  loader: {
    async loadAsync() {
      loadCount++;
      return { scene: source, animations: [clip] };
    },
  },
});
const characterParent = new THREE.Group();
const [instanceA, instanceB] = await Promise.all([
  loader.create('/test/hero.glb', { parent: characterParent, name: 'test-a' }),
  loader.create('/test/hero.glb', { parent: characterParent, name: 'test-b' }),
]);
assert.equal(loadCount, 1, 'same GLB URL is fetched once and cached');
assert.notEqual(instanceA.root, instanceB.root, 'each character gets an independent scene clone');
assert.equal(instanceA.root.parent, characterParent, 'loaded character attaches to requested parent');
assert.equal(instanceA.play('idle'), true, 'named GLB animation can be played');
assert.equal(instanceA.play('walk'), false, 'missing animation reports false without crashing');
instanceA.update(1 / 60);
instanceA.dispose();
assert.equal(instanceA.root.parent, null, 'disposing character detaches its clone');
assert.equal(instanceA.play('idle'), false, 'disposed character cannot start animations');
instanceB.dispose();

// The meadow detail system is tested with a lightweight canvas surface and a
// real Three.js scene; its dedicated RNG and terrain sampling are independent
// of the game's main seeded RNG.
try {
  const meadowScene = new THREE.Scene();
  const terrain = {
    height: (x, z) => Math.sin(x * .03) * .2 + Math.cos(z * .04) * .15,
    mesh: new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x8eaa6d })),
  };
  meadowScene.add(terrain.mesh);
  const meadow = new MeadowDetails(meadowScene, terrain);
  assert.equal(meadow.fish.length, 3, 'the pond contains three animated fish');
  assert.ok(meadow.fish.every((fish) => fish.name.startsWith('pond-fish-') && fish.children.length >= 4), 'each pond fish has a complete visible model');
  assert.ok(meadow.fish.every((fish) => fish.children.find((part) => part.name === 'pond-fish-body')?.scale.x >= 1.2), 'pond fish have a camera-visible body size');
  assert.ok(meadow.fish.every((fish) => fish.position.y - fish.userData.waterY >= .5), 'pond fish silhouettes sit above the waterline');
  meadow.update(1 / 60, 20);
  assert.ok(meadow.fish.every((fish) => Number.isFinite(fish.position.x + fish.position.y + fish.position.z)), 'pond fish animation keeps transforms finite');
  assert.equal(terrain.mesh.material.map, meadow.groundTexture, 'meadow surface texture is assigned to terrain');
  assert.ok(meadow.path.geometry.attributes.position.count > 100, 'terrain-following path has a populated mesh');
  assert.equal(meadow.rocks.count, 72, 'a reduced rock count keeps the meadow open');
  assert.equal(meadow.flowerPetals.count, 840, 'flower petals use instancing');
  assert.equal(meadow.flowerCenters.count, 168, 'flower centers match the flower count');
  assert.equal(meadow.lilyPads.count, 11, 'pond lilies are instanced');
  assert.ok(meadow.platforms.length >= 4, 'the house porch, pond bridge and scalable natural rocks expose raised walkable surfaces');
  assert.equal(meadow.bridge.name, 'walkable-pond-bridge', 'pond bridge is built as a solid structure');
  assert.equal(meadow.stream.name, 'meadow-pond-outlet-stream', 'pond outlet stream is part of the forest water system');
  assert.ok(meadow.objects.some((object) => object.name === 'streak-garden-bed-1'), 'four flower beds are built beside the house');
  assert.equal(meadow.objects.filter((object) => object.name.startsWith('streak-garden-bed-')).length, 4, 'garden beds use four distinct flower colors');
  assert.deepEqual(meadow.objects.filter((object) => object.name.startsWith('streak-garden-bed-')).map((object) => object.userData.flowerStyle), ['streak-rose','streak-lavender','streak-sunflower','streak-sky'], 'four flower silhouettes are grouped into separate garden beds');
  assert.equal(meadow.objects.find((object) => object.name === 'forest-house-four-style-flower-petals').count, 234, 'garden batches four distinct petal profiles efficiently');
  assert.equal(meadow.objects.some((object) => object.name === 'jumpable-stepping-stone' || object.name === 'jumpable-wooden-block'), false, 'straight-line garden obstacles are removed');
  assert.ok(meadow.objects.some((object) => object.name === 'forest-house-four-style-flower-petals'), 'house garden flowers are rendered with instancing');
  assert.equal(meadow.cabin.position.x, -22, 'forest house is placed beside the playable starting area');
  assert.ok(meadow.cabin.getObjectByName('forest-house-back-window'), 'exterior house window matches the interior picture window');
  assert.deepEqual(meadow.pathAnchors[0], [-22, 15], 'the main dirt path begins at the house garden entrance');
  const housePhysics = new PlayerPhysics({ mode: 'garden', height: terrain.height, boundX: 100, boundZ: 100 });
  housePhysics.resetTo(-22, 15);
  for (let i = 0; i < 90; i++) housePhysics.step(1 / 60, { mx: 0, mz: -1, run: false }, 0, meadow.colliders, meadow.platforms);
  assert.ok(housePhysics.z < 10.2, 'the centered house entrance stays accessible from the garden');
  const sideWallPhysics = new PlayerPhysics({ mode: 'garden', height: terrain.height, boundX: 100, boundZ: 100 });
  sideWallPhysics.resetTo(-37, 0);
  for (let i = 0; i < 60; i++) sideWallPhysics.step(1 / 60, { mx: 1, mz: 0, run: false }, 0, meadow.colliders, meadow.platforms);
  assert.ok(sideWallPhysics.x < -36.4, 'the cabin side wall blocks normal movement');
  assert.equal(meadow.butterflies.length, 9, 'meadow wildlife groups are created');
  meadow.update(1 / 60, 4.5);
  assert.ok(meadow.ripples.every((ring) => Number.isFinite(ring.scale.x)), 'water ripples animate with finite transforms');

  const indoorScene = new THREE.Scene();
  const livingRoom = new LivingRoom(indoorScene, shared);
  assert.ok(indoorScene.getObjectByName('forest-picture-window-view'), 'the living-room window displays an outdoor forest view');
  assert.ok(livingRoom.group.children.some((object) => object.geometry?.type === 'BufferGeometry'), 'the interior roof uses joined gable geometry');

  const weather = new WeatherSystem(meadowScene, terrain);
  weather.update(1 / 60, 0, 0, 0, 'room');
  assert.equal(weather.state, 'clear', 'weather cycle pauses while inside the living room');
  weather.remaining = 0;
  weather.update(1 / 60, 1 / 60, 0, 0, 'garden');
  assert.notEqual(weather.state, 'clear', 'meadow weather transitions from clear into precipitation');
  assert.equal(weather.drops.visible, true, 'rain is visible only in the meadow');
  weather.update(1 / 60, 2 / 60, 0, 0, 'room');
  assert.equal(weather.drops.visible, false, 'rain disappears when returning indoors');
  // Build the real integrated meadow modules (including trees) with Three.js,
  // without creating a WebGL renderer. This exercises InstancedMesh APIs used by
  // the new rounded canopy/branch layers.
  const integratedScene = new THREE.Scene();
  const integratedTerrain = new Terrain(integratedScene);
  assert.ok(integratedTerrain.height(4, -24) < integratedTerrain.height(4, -19), 'the river follows a shallow natural valley');
  assert.ok(integratedTerrain.height(11, -18.7) < integratedTerrain.height(11, -14), 'the pond outlet sits below its surrounding meadow');
  let randomState = 7;
  const worldRng = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const environment = new Environment(integratedScene, worldRng, integratedTerrain);
  assert.ok(environment.water.geometry.attributes.position.count > 70, 'pond uses a shared irregular water contour');
  assert.equal(environment.treeData.length, 90, 'original tree count stays stable');
  assert.equal(environment.branches.count, 360, 'four branch slots are reserved per existing tree for varied branch layouts');
  assert.equal(environment.leaf3.count, 360, 'additional foliage cluster slots are instanced for varied tree canopies');
  assert.equal(environment.leafCrown.count, 90, 'one rounded crown is built per existing tree');
  assert.ok(environment.gardenObjects.includes(environment.weather.drops), 'weather is included in meadow visibility');
  environment.setGardenVisible(false);
  assert.equal(environment.branches.visible, false, 'tree detail hides when leaving the meadow');
  assert.equal(environment.weather.drops.visible, false, 'rain hides when leaving the meadow');
  environment.setGardenVisible(true);
  environment.animate(1 / 60, 5, .4, 0, 0, 'garden');
  assert.equal(environment.details.butterflies.length, 9, 'butterflies remain part of the integrated meadow');

} finally {
  if (previousDocument === undefined) delete globalThis.document;
  else globalThis.document = previousDocument;
}

console.log('Visual foundation tests passed:', meshCount, 'bear meshes; six animation states; GLB adapter; meadow details; meadow weather');
