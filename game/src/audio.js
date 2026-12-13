// Synthesized sound effects with WebAudio — no audio files.
// The context is created lazily on the first user gesture so headless
// browsers and autoplay policies never break the game.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = muted;
  }

  ensure() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  select() { this.tone(660, 0.07, 'sine', 0.08); }
  move() { this.tone(220, 0.12, 'triangle', 0.1, 0, 330); }
  hit(crit) {
    this.tone(crit ? 520 : 300, 0.12, 'square', 0.09, 0, 140);
    if (crit) this.tone(780, 0.14, 'square', 0.07, 0.05);
  }
  miss() { this.tone(180, 0.15, 'sine', 0.07, 0, 110); }
  heal() { this.tone(523, 0.15, 'sine', 0.09); this.tone(784, 0.2, 'sine', 0.07, 0.1); }
  skill() { this.tone(440, 0.1, 'triangle', 0.1, 0, 880); this.tone(660, 0.12, 'triangle', 0.07, 0.08, 990); }
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.1, i * 0.13));
  }
  defeat() {
    [330, 262, 196, 131].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.09, i * 0.16));
  }
}
