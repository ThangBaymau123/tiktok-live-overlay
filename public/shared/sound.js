// ──────────────────────────────────────────────────────────────────
// Web Audio synthesizer — gentle stream sounds, no file deps, no CORS.
// Each sound is a short envelope-shaped oscillator. Polyphonic.
//
// Usage:
//   import { sound } from "/shared/sound.js";
//   sound.enable();              // call once after a user gesture or page load
//   sound.gift({ big: true });   // play sounds
//   sound.follow();
//   sound.defeat();
//
// Sounds are off by default. Activate with ?sound=1 in the URL.
// ──────────────────────────────────────────────────────────────────

class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.lastPlay = new Map();   // key -> ts, anti-spam (don't play same sound 30x/sec)
  }

  enable() {
    if (this.enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;  // overall volume — keep gentle
      this.master.connect(this.ctx.destination);
      this.enabled = true;
    } catch { /* silent */ }
  }

  _gate(key, minIntervalMs = 80) {
    const now = performance.now();
    const last = this.lastPlay.get(key) || 0;
    if (now - last < minIntervalMs) return false;
    this.lastPlay.set(key, now);
    return true;
  }

  // Core primitive: tone with envelope.
  _tone({ freq, type = "sine", duration = 0.18, attack = 0.005, release = 0.08, gain = 1 }) {
    if (!this.enabled) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + attack);
    env.gain.linearRampToValueAtTime(gain * 0.6, t0 + attack + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + duration + release);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + attack + duration + release + 0.05);
  }

  _chord(freqs, opts = {}) {
    for (const f of freqs) this._tone({ ...opts, freq: f });
  }

  // ── Sound library ───────────────────────────────────────────
  click()  { if (this._gate("click", 60))  this._tone({ freq: 880, type: "triangle", duration: 0.04, gain: 0.4 }); }
  like()   { if (this._gate("like", 200))  this._tone({ freq: 660, type: "sine",     duration: 0.06, gain: 0.3 }); }
  comment(){ if (this._gate("cm",   140))  this._tone({ freq: 520, type: "triangle", duration: 0.05, gain: 0.3 }); }
  follow() { if (this._gate("fl",   400))  this._chord([523.25, 659.25, 783.99], { type: "sine", duration: 0.16, gain: 0.4 }); }
  share()  { if (this._gate("sh",   300))  this._chord([440, 554.37], { type: "triangle", duration: 0.18, gain: 0.4 }); }

  gift({ big = false } = {}) {
    if (!this._gate("gift", 250)) return;
    if (big) {
      // Major arpeggio for big gifts (≥ 100 diamonds).
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((f, i) => setTimeout(() => this._tone({ freq: f, type: "sine", duration: 0.18, gain: 0.5 }), i * 70));
    } else {
      this._chord([659.25, 880], { type: "sine", duration: 0.14, gain: 0.4 });
    }
  }

  defeat() {
    if (!this._gate("defeat", 1000)) return;
    // Victory flourish: rising fifth then octave.
    const notes = [261.63, 392, 523.25, 783.99, 1046.5];
    notes.forEach((f, i) => setTimeout(() => this._tone({ freq: f, type: "triangle", duration: 0.22, gain: 0.5 }), i * 90));
  }

  bossHit() {
    if (!this._gate("bh", 100)) return;
    this._tone({ freq: 180, type: "sawtooth", duration: 0.06, gain: 0.4 });
  }
}

export const sound = new Sound();

// Auto-enable when ?sound=1 in URL. Need user interaction in some browsers,
// so also resume on first click anywhere.
if (typeof window !== "undefined") {
  if (new URLSearchParams(location.search).has("sound")) {
    sound.enable();
    // Most browsers require user gesture before audio plays — listen for one.
    const resume = () => {
      if (sound.ctx && sound.ctx.state === "suspended") sound.ctx.resume();
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
    window.addEventListener("pointerdown", resume, { once: true });
    window.addEventListener("keydown", resume, { once: true });
  }
}
