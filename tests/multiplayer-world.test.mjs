import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Disposer } from '../src/core/Disposer.js';
import { Terrain } from '../src/world/Terrain.js';
import { DayNightCycle } from '../src/world/DayNightCycle.js';
import { LANDMARKS } from '../src/systems/QuestManager.js';
import { BearFactory } from '../src/characters/Bear.js';
import { poseBear } from '../src/characters/CharacterAnimation.js';
import { MultiplayerManager } from '../src/systems/MultiplayerManager.js';

// 1. Expanded terrain & landmarks
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x000000, 0.01);
const terrain = new Terrain(scene);
assert.equal(terrain.boundX, 148, 'expanded garden X bound is 148');
assert.equal(terrain.boundZ, 148, 'expanded garden Z bound is 148');

for (const [x, z, label] of [
  [72, -58, 'Starlight Glade'],
  [-74, -52, 'Mushroom Hollow'],
  [64, 54, 'Blossom Overlook'],
  [-82, 18, 'Lantern Shrine'],
]) {
  const h = terrain.height(x, z);
  assert.ok(Number.isFinite(h), `${label} terrain height is finite`);
}

assert.ok(LANDMARKS.length >= 11, 'all original and expanded landmarks are registered');
assert.ok(LANDMARKS.some((l) => l.id === 'glade'), 'Starlight Glade landmark registered');
assert.ok(LANDMARKS.some((l) => l.id === 'hollow'), 'Mushroom Hollow landmark registered');
assert.ok(LANDMARKS.some((l) => l.id === 'overlook'), 'Blossom Overlook landmark registered');
assert.ok(LANDMARKS.some((l) => l.id === 'shrine'), 'Lantern Shrine landmark registered');

const cycle = new DayNightCycle({
  scene,
  hemi: new THREE.HemisphereLight(),
  sun: new THREE.DirectionalLight(),
  cloudMaterial: new THREE.MeshStandardMaterial(),
});
cycle.apply(0.85);
assert.ok(cycle.night > 0.9, 'nighttime atmosphere reaches full night');

// 2. Two-player multiplayer & Hold Hands simulation
function makeMockGame(name) {
  const s = new THREE.Scene();
  const t = new Terrain(s);
  const shared = {
    sphere: new THREE.SphereGeometry(1, 12, 8),
    mat: (color) => new THREE.MeshStandardMaterial({ color }),
  };
  return {
    scene: s,
    terrain: t,
    disposer: new Disposer(),
    bearFactory: new BearFactory(s, shared),
    save: { data: { name, fur: 1, acc: 0 } },
    player: {
      physics: { x: 0, y: 0, z: 5, vx: 0, vy: 0, vz: 0, face: 0, ground: true },
      _axes: { run: false },
    },
    interaction: { sitting: null },
    hud: { toast() {} },
    audio: { notes() {} },
    _disposed: false,
  };
}

// Wire an in-memory BroadcastChannel pair for deterministic two-player testing
const channels = new Map();
globalThis.BroadcastChannel = class MockBC {
  constructor(name) {
    this.name = name;
    this.onmessage = null;
    if (!channels.has(name)) channels.set(name, new Set());
    channels.get(name).add(this);
  }
  postMessage(data) {
    for (const peer of channels.get(this.name) || []) {
      if (peer !== this && peer.onmessage) peer.onmessage({ data });
    }
  }
  close() {
    const set = channels.get(this.name);
    if (set) set.delete(this);
  }
};

const gA = makeMockGame('Mochi');
const gB = makeMockGame('Pip');
const mpA = new MultiplayerManager(gA);
const mpB = new MultiplayerManager(gB);

mpA.joinRoom('A1B2C3D4', 'Test Meadow');
mpB.joinRoom('A1B2C3D4', 'Test Meadow');

assert.equal(mpA.peers.size, 1, 'Player A sees Player B in the room');
assert.equal(mpB.peers.size, 1, 'Player B sees Player A in the room');

// Movement & interpolation sync
gA.player.physics.x = 12;
gA.player.physics.z = -8;
gA.player.physics.vx = 2.5;
mpA._lastSendAt = 0;
mpA.update(1 / 60, 1);
mpB.update(1 / 60, 1);
const remoteAonB = mpB.peers.get(mpA.peerId);
assert.ok(remoteAonB, 'Player B has RemoteBear for Player A');
assert.equal(remoteAonB.state.x, 12, 'Player B receives Player A updated X');

// Chat sync
mpA.sendChat('Hello from Mochi!');
assert.equal(mpB.messages.length, 1, 'Player B receives chat message');
assert.equal(mpB.messages[0].text, 'Hello from Mochi!');

// Mutual-consent Hold Hands
assert.equal(mpA.requestHoldHands(mpB.peerId), true, 'Player A sends Hold Hands request');
assert.equal(mpA.handPartnerId, null, 'Not holding hands before Player B accepts');
assert.ok(mpB.incomingHandRequest, 'Player B receives incoming Hold Hands request');

assert.equal(mpB.acceptHandRequest(), true, 'Player B accepts Hold Hands');
assert.equal(mpA.handPartnerId, mpB.peerId, 'Player A is now holding hands with B');
assert.equal(mpB.handPartnerId, mpA.peerId, 'Player B is now holding hands with A');
assert.equal(mpA.handSide + mpB.handSide, 0, 'Partners hold opposite inner hands (-1 and +1)');

// Pose check for hand-holding animation
const testBear = gA.bearFactory.makeBear(0xa1704a, 0xdcb78f, false, 0, 0x7e5236);
poseBear(testBear, 1 / 60, 3.0, false, 0, 0, 2.0, { grounded: true, handSide: -1 });
assert.ok(Number.isFinite(testBear.armL.rotation.x), 'Hand-holding arm pose is finite');

// Follower sync (start within natural hand-holding range, then leader walks)
gB.player.physics.x = 13.5;
gB.player.physics.z = -6;
remoteAonB.curX = 15;
remoteAonB.curZ = -6;
remoteAonB.curFace = 0;
mpB.syncHandHoldingPhysics(0.1);
assert.ok(mpB.handPartnerId === mpA.peerId, 'Hold hands stays active within natural range');
assert.ok(Math.hypot(gB.player.physics.x - 15, gB.player.physics.z - (-6)) < 2.5, 'Follower moves beside leader');

// Release & disconnect
mpA.releaseHands(true);
assert.equal(mpA.handPartnerId, null, 'Player A released hands');
assert.equal(mpB.handPartnerId, null, 'Player B also released hands');

mpB.leaveRoom();
assert.equal(mpA.peers.size, 0, 'Player A removes disconnected Player B cleanly');

mpA.dispose();
mpB.dispose();
delete globalThis.BroadcastChannel;

console.log('Multiplayer & expanded world tests passed');
