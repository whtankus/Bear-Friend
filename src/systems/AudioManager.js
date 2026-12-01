const PENTATONIC = [523, 587, 659, 784, 880, 1047];

// Small synthesised sound effects plus a soft ambient music loop (Web Audio).
// The AudioContext is created lazily on the first user gesture (browser
// autoplay rules) and closed again on dispose.
export class AudioManager {
  constructor({ disposer, rng }) {
    this.rng = rng;
    this.ctx = null;
    this.sfx = true;
    this.music = true;
    this.volume = .6;
    this._disposed = false;

    disposer.on(window, 'pointerdown', () => this.context(), { once: true });
    disposer.on(window, 'keydown', () => this.context(), { once: true });
    disposer.interval(() => this._musicTick(), 2800);
    disposer.add(() => this._close());
  }

  // Create (or resume) the AudioContext. Returns null if audio is unavailable.
  context() {
    if (this._disposed) return null;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { /* no audio */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(f, d = .15, v = .05, type = 'sine', when = 0, slide = 0) {
    if (!this.sfx) return;
    const a = this.context();
    if (!a) return;
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d);
    g.gain.setValueAtTime(Math.max(.0002, v * this.volume), t);
    g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g);
    g.connect(a.destination);
    o.start(t);
    o.stop(t + d + .03);
  }

  // Play a short arpeggio.
  notes(freqs, d = .12, v = .05, type) {
    freqs.forEach((f, i) => this.tone(f, d * 1.7, v, type, i * d));
  }

  _musicTick() {
    if (this.music && this.sfx && this.ctx && !document.hidden) {
      const rng = this.rng;
      this.tone(PENTATONIC[(rng() * 6) | 0] / 2, 2.2, .02);
      if (rng() < .5) this.tone(PENTATONIC[(rng() * 6) | 0], 1.6, .012, 'sine', .5);
    }
  }

  _close() {
    this._disposed = true;
    const c = this.ctx;
    this.ctx = null;
    if (!c) return;
    try {
      const p = c.close();
      if (p && p.catch) p.catch(() => {});
    } catch (err) { /* already closed */ }
  }
}
