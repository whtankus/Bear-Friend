import * as THREE from 'three';
import { Disposer } from './Disposer.js';
import { GameLoop } from './GameLoop.js';
import { createRng, requireElement } from './util.js';
import { createShared } from './shared.js';
import { Terrain } from '../world/Terrain.js';
import { createLighting } from '../world/Lighting.js';
import { Environment } from '../world/Environment.js';
import { MeadowLife } from '../world/MeadowLife.js';
import { Petals } from '../world/Petals.js';
import { LivingRoom } from '../world/LivingRoom.js';
import { DayNightCycle } from '../world/DayNightCycle.js';
import { BearFactory, applyBearColor } from '../characters/Bear.js';
import { Bunny } from '../characters/Bunny.js';
import { MemorySpark } from '../characters/MemorySpark.js';
import { Player } from '../player/Player.js';
import { PlayerInput } from '../player/PlayerInput.js';
import { CameraController } from '../camera/CameraController.js';
import { AudioManager } from '../systems/AudioManager.js';
import { SaveManager } from '../systems/SaveManager.js';
import { MultiplayerManager } from '../systems/MultiplayerManager.js';
import { QuestManager } from '../systems/QuestManager.js';
import { CollectibleManager } from '../systems/CollectibleManager.js';
import { ParticleSystem } from '../systems/ParticleSystem.js';
import { Emotes } from '../interactions/Emotes.js';
import { Chant } from '../interactions/Chant.js';
import { Menus } from '../ui/Menus.js';
import { HUD } from '../ui/HUD.js';
import { applySettings } from '../ui/Settings.js';

const SKY = 0xfde2e4;
const FIXED_STEP = 1 / 60;
const WORLD_SEED = 7;

// Composition root. Builds every system, wires them together and owns the
// lifecycle (start / dispose). Systems receive the Game and read their
// collaborators from it lazily, so construction order only matters where it
// feeds the seeded RNG (see the notes below).
export class Game {
  constructor({ onFatalError, account } = {}) {
    this.onFatalError = onFatalError;
    this.account = account || null;
    this.disposer = new Disposer();
    this._disposed = false;
    try {
      this._init();
    } catch (err) {
      this.dispose();   // release whatever was set up before the failure
      throw err;
    }
  }

  _init() {
    // One seeded RNG for the whole game. The meadow layout depends on the exact
    // draw order below (terrain -> trees -> flowers -> clouds -> grass -> water
    // -> stars -> fireflies -> petals -> blossoms), so do not reorder it.
    this.rng = createRng(WORLD_SEED);

    // renderer, scene, camera, lights
    const canvas = requireElement('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.FogExp2(SKY, .009);
    this.camera = new THREE.PerspectiveCamera(55, 1, .1, 400);
    this.lights = createLighting(this.scene);

    // world
    this.terrain = new Terrain(this.scene);
    this.environment = new Environment(this.scene, this.rng, this.terrain);
    this.meadowLife = new MeadowLife(this.scene, this.terrain);
    this.environment.gardenObjects.push(...this.meadowLife.objects);
    this.environment.colliders.push(...this.meadowLife.animals.map((animal) => ({ x: animal.userData.baseX, z: animal.userData.baseZ, r: .68 })) );
    this.environment.details.platforms.push(...this.meadowLife.platforms);

    // characters
    this.shared = createShared();
    this.bearFactory = new BearFactory(this.scene, this.shared);
    this.playerBear = this.bearFactory.makeBear(0xa1704a, 0xdcb78f, false, 0, 0x7e5236);
    // Keep the original white bunny companion; the extra white bear is removed.
    this.bunny = new Bunny(this.scene, this.bearFactory, this.terrain, this.rng);
    this.bunny.reset();

    this.petals = new Petals(this.scene, this.rng, this.terrain);
    this.room = new LivingRoom(this.scene, this.shared);
    this.dayNight = new DayNightCycle({
      scene: this.scene, hemi: this.lights.hemi, sun: this.lights.sun, cloudMaterial: this.environment.cloudMaterial });
    this.spark = new MemorySpark(this.scene);
    this.particles = new ParticleSystem(this.scene);

    // player, camera, input
    this.cameraRig = new CameraController(this.camera, this.terrain);
    this.player = new Player(this, this.playerBear);
    this.input = new PlayerInput({
      disposer: this.disposer,
      canvas,
      stickEl: requireElement('stick'),
      knobEl: requireElement('knob'),
      jumpEl: requireElement('jump'),
      onJump: () => this.player.physics.bufferJump(),
      onLook: (dx, dy) => this.cameraRig.rotate(dx, dy),
      onZoom: (dy) => this.cameraRig.zoom(dy),
    });

    // systems and UI
    this.audio = new AudioManager({ disposer: this.disposer, rng: this.rng });
    this.save = new SaveManager({ account: this.account });
    this.multiplayer = this.account?.client ? new MultiplayerManager(this, this.account) : null;
    this.disposer.on(window, 'pagehide', () => { void this.save.flush(); });
    this.quests = new QuestManager(this);
    this.emotes = new Emotes(this);
    this.menus = new Menus(this);
    this.hud = new HUD(this);
    this.chant = new Chant(this);
    this.collectibles = new CollectibleManager(this);

    // initial state
    const P = this.player.physics;
    this.cameraRig.snapTo(P.x, P.y, P.z);
    this.setMode('room');
    applyBearColor(this.playerBear, this.save.data.fur);
    applySettings(this);
    this.hud.refresh();

    this.disposer.on(window, 'resize', () => this.resize());
    this.resize();

    this.loop = new GameLoop({
      fixedStep: FIXED_STEP,
      step: (dt) => this.player.fixedUpdate(dt),
      frame: (dt, alpha, tm) => this._frame(dt, alpha, tm),
      onError: (err) => { if (this.onFatalError) this.onFatalError(err, 'Something went wrong. Please reload the page.'); },
    });
  }

  start() {
    this.loop.start();
  }

  // Switch between the living room ('room') and the meadow ('garden').
  setMode(mode) {
    const P = this.player.physics;
    this.terrain.mode = mode;
    if (this.chant) this.chant.reset();
    this.environment.setGardenVisible(mode === 'garden');
    this.room.group.visible = mode === 'room';
    this.petals.points.visible = mode === 'garden';
    this.scene.fog.density = mode === 'room' ? 0 : .009;
    P.resetTo(0, 5);
    this.bunny.reset();
    this.bunny.setColliders(mode === 'room' ? this.room.colliders : this.environment.colliders);
    this.cameraRig.snapTo(P.x, P.y, P.z);
    this.hud.setModeLabel(mode);
    this.collectibles.scatterAll();
    if (mode === 'room') this.dayNight.apply(.28);
    this.spark.placeNear(P.x, P.y, P.z);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Per-frame update + render. The order matches the original loop.
  _frame(dt, alpha, tm) {
    const terrain = this.terrain, P = this.player.physics, mode = terrain.mode;
    this.player.update(dt, alpha, tm);
    if (this.multiplayer) this.multiplayer.update(dt, tm);
    const { ix, iy, iz } = this.player;
    const bx = terrain.boundX, bz = terrain.boundZ;
    this.bunny.update(dt, ix, iz, bx, bz);
    this.petals.update(dt, tm, ix, iz);
    if (mode === 'room') this.room.animate(tm);
    this.collectibles.update(tm);
    this.particles.update(dt);
    this.chant.update(dt);
    if (mode === 'garden') this.dayNight.update(dt);
    const night = this.dayNight.night;
    this.environment.animate(dt, tm, night, ix, iz, mode);
    this.meadowLife.update(dt, tm, ix, iz, mode);
    this.environment.updateFireflies(dt, tm, ix, iz, mode, night);
    this.spark.update(dt, tm, ix, iy, iz, P.face, this.collectibles.items, night);
    this.cameraRig.update(dt, ix, iy, iz);
    this.dayNight.followPlayer(ix, iz);
    this.environment.driftClouds(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // Stop the loop, remove every listener/timer, close audio and free GPU memory.
  // Safe to call more than once, and on a partially constructed game.
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this.loop) this.loop.dispose();
    if (this.save) void this.save.flush();
    if (this.multiplayer) this.multiplayer.dispose();
    this.disposer.dispose();
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.geometry) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
    }
    if (this.renderer) this.renderer.dispose();
  }
}
