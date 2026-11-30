export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pointerLocked = false;
    this.yaw = 0;
    this.pitch = -0.18;
    this.jumpQueued = false;
    this.runHeld = false;
    this.touch = { x: 0, z: 0 };
    this.canvas = canvas;

    this.onKeyDown = (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.jumpQueued = true;
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);
    this.lastTouch = null;
    this.onMouseMove = (e) => {
      if (!this.pointerLocked) return;
      this.yaw -= e.movementX * 0.0025;
      this.pitch = Math.max(-0.85, Math.min(0.25, this.pitch - e.movementY * 0.0018));
    };
    this.onTouchPointerDown = (e) => {
      if (e.pointerType !== 'touch') return;
      this.lastTouch = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    };
    this.onTouchPointerMove = (e) => {
      if (e.pointerType !== 'touch' || !this.lastTouch) return;
      const dx = e.clientX - this.lastTouch.x;
      const dy = e.clientY - this.lastTouch.y;
      this.yaw -= dx * 0.006;
      this.pitch = Math.max(-0.85, Math.min(0.25, this.pitch - dy * 0.004));
      this.lastTouch = { x: e.clientX, y: e.clientY };
    };
    this.onTouchPointerEnd = () => { this.lastTouch = null; };
    this.onPointerLock = () => { this.pointerLocked = document.pointerLockElement === canvas; };
    this.onCanvasClick = () => { if (window.matchMedia('(pointer:fine)').matches) canvas.requestPointerLock?.(); };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLock);
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('pointerdown', this.onTouchPointerDown);
    canvas.addEventListener('pointermove', this.onTouchPointerMove);
    canvas.addEventListener('pointerup', this.onTouchPointerEnd);
    canvas.addEventListener('pointercancel', this.onTouchPointerEnd);

    document.querySelectorAll('[data-move]').forEach(button => {
      const direction = button.dataset.move;
      const set = (active) => {
        if (direction === 'forward') this.touch.z = active ? -1 : 0;
        if (direction === 'back') this.touch.z = active ? 1 : 0;
        if (direction === 'left') this.touch.x = active ? -1 : 0;
        if (direction === 'right') this.touch.x = active ? 1 : 0;
      };
      button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture?.(e.pointerId); set(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => button.addEventListener(type, () => set(false)));
    });
    const jump = document.querySelector('#jump');
    jump?.addEventListener('pointerdown', e => { e.preventDefault(); this.jumpQueued = true; });
    const run = document.querySelector('#run');
    run?.addEventListener('pointerdown', () => { this.runHeld = true; });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => run?.addEventListener(type, () => { this.runHeld = false; }));
    canvas.addEventListener('touchstart', () => {}, { passive: true });
  }

  movement() {
    const x = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0)
      - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touch.x;
    const z = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0)
      - (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) + this.touch.z;
    const length = Math.hypot(x, z) || 1;
    return { x: x / length, z: z / length };
  }

  get jumping() { const value = this.jumpQueued; this.jumpQueued = false; return value; }
  get running() { return this.runHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.canvas.removeEventListener('pointerdown', this.onTouchPointerDown);
    this.canvas.removeEventListener('pointermove', this.onTouchPointerMove);
    this.canvas.removeEventListener('pointerup', this.onTouchPointerEnd);
    this.canvas.removeEventListener('pointercancel', this.onTouchPointerEnd);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }
}
