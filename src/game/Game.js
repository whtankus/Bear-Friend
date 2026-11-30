import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createWorld } from './World.js';
import { Player } from '../player/Player.js';
import { Input } from '../player/Input.js';

export class Game {
  constructor(root, { onReady = () => {} } = {}) {
    this.root = root;
    this.onReady = onReady;
    this.clock = new THREE.Clock();
    this.running = false;
    this.resize = this.resize.bind(this);
    this.frame = this.frame.bind(this);
  }

  async start() {
    await RAPIER.init();
    this.physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.physics.timestep = 1 / 60;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#b9d9df');
    this.scene.fog = new THREE.Fog('#c8e2df', 28, 105);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 180);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.root.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = 'game-canvas';

    createWorld(this.scene, this.physics);
    this.input = new Input(this.renderer.domElement);
    this.player = new Player(this.scene, this.physics, this.input, this.camera);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.root);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.running = true;
    this.onReady();
    this.frame();
  }

  resize() {
    if (!this.renderer) return;
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  frame() {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.player.update(dt);
    this.physics.step();
    this.player.syncVisual();
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.running = false;
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.resize);
    this.input?.destroy();
    this.renderer?.dispose();
  }
}
