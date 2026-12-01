// Fixed-step simulation + variable-rate render loop.
//
//   step(dt)               called 0..maxSteps times per frame with a constant dt
//   frame(dt, alpha, time) called once per frame; alpha = leftover / fixedStep
//
// Behaviour matches the original loop (dt clamped to 0.1 s, at most 5 steps per
// frame, accumulator dropped when the cap is hit). Additions: the loop can be
// stopped (cancelAnimationFrame), a negative first-frame dt is clamped to 0, and
// an exception in one frame no longer spams forever: isolated errors are logged
// and the loop carries on, but after `maxConsecutiveErrors` in a row it stops and
// calls onError so the UI can tell the player.
export class GameLoop {
  constructor({ step, frame, onError, fixedStep = 1 / 60, maxSteps = 5, maxDelta = 0.1, maxConsecutiveErrors = 30 }) {
    this.step = step;
    this.frame = frame;
    this.onError = onError;
    this.fixedStep = fixedStep;
    this.maxSteps = maxSteps;
    this.maxDelta = maxDelta;
    this.maxConsecutiveErrors = maxConsecutiveErrors;
    this.time = 0;
    this._acc = 0;
    this._last = 0;
    this._raf = 0;
    this._running = false;
    this._errors = 0;
    this._tick = this._tick.bind(this);
  }

  get running() { return this._running; }

  start() {
    if (this._running) return;
    this._running = true;
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this._running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _tick(now) {
    if (!this._running) return;
    this._raf = requestAnimationFrame(this._tick);
    try {
      this._advance(now);
      this._errors = 0;
    } catch (err) {
      this._errors++;
      console.error('[GameLoop] frame error', err);
      if (this._errors >= this.maxConsecutiveErrors) {
        this.stop();
        if (this.onError) this.onError(err);
      }
    }
  }

  _advance(now) {
    const dt = Math.min(this.maxDelta, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    this._acc += dt;
    this.time += dt;
    let n = 0;
    while (this._acc >= this.fixedStep && n < this.maxSteps) {
      this.step(this.fixedStep);
      this._acc -= this.fixedStep;
      n++;
    }
    if (n === this.maxSteps) this._acc = 0;
    this.frame(dt, this._acc / this.fixedStep, this.time);
  }
}
