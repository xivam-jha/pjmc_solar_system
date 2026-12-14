/**
 * PJMC Space Explorer — AudioSystem.
 * Built entirely with Web Audio API for zero-dependency, 100% offline,
 * lightweight sound effects (engine roar, boost whoosh, countdown beeps,
 * checkpoint chimes, and victory fanfare).
 */

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.prefs = {};
    this.engineGain = null;
    this.engineFilter = null;
    this.engineOsc = null;
    this.engineNoise = null;
    this.engineRunning = false;
  }

  /** Convenience alias for user-gesture audio initialization */
  init() {
    this.ensureContext();
  }

  /** Initialize AudioContext on first user interaction */
  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.channels = {};
        for (const key of ['engine','launch','music','gold','warning','click']) {
          this.channels[key] = this.ctx.createGain();
          this.channels[key].connect(this.master);
        }
        this.configure(this.prefs);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  isMuted() {
    return this.muted;
  }

  configure(prefs) {
    this.prefs = prefs;
    this.muted = prefs.sound === false;
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : (prefs.master ?? 100) / 100;
    for (const [key, bus] of Object.entries(this.channels)) {
      bus.gain.value = (prefs[key] ?? 100) / 100;
    }
    this.setLaunching(this.launching);
  }

  setLaunching(value) {
    this.launching = value;
    if (this.ctx) this.channels.engine.gain.setTargetAtTime(
      (this.prefs[value ? 'launch' : 'engine'] ?? 100) / 100, this.ctx.currentTime, .04);
  }

  setMuted(muted) { this.configure({...this.prefs, sound: !muted}); }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  sample(key, prefs) {
    if (!prefs.sound || performance.now() < this.nextSample) return;
    this.nextSample = performance.now() + 105;
    this.ensureContext();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.frequency.value = {warning:880, engine:110, music:330, gold:659}[key] || 480;
    gain.gain.value = .12 * prefs.master / 100 * (key === 'master' ? 1 : prefs[key] / 100);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + .11);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + .12);
  }

  ambient(active) {
    const play = active && !this.muted && this.prefs.music > 0;
    if (play && !this.pad && this.ctx) {
      this.pad = [146.83,220,293.9,369.99].map(frequency => {
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.frequency.value = frequency;
        gain.gain.value = 0;
        gain.gain.setTargetAtTime(.023, this.ctx.currentTime, .6);
        osc.connect(gain).connect(this.channels.music);
        osc.start();
        return {osc,gain};
      });
    } else if (!play && this.pad) {
      for (const {osc,gain} of this.pad) {
        gain.gain.setTargetAtTime(0, this.ctx.currentTime, .02);
        osc.stop(this.ctx.currentTime + .12);
      }
      this.pad = null;
    }
  }

  /** Countdown beep */
  playBeep(freq = 880, duration = 0.15, channel = 'launch') {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

    gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.channels[channel]);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  /** Start synthesized rocket engine roar */
  startEngine() {
    if (this.engineRunning) return;
    this.ensureContext();
    if (!this.ctx) return;

    this.engineRunning = true;

    // 1. Pink/Brown noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      output[i] = (b0 + b1 + b2) * 0.25;
    }

    this.engineNoise = this.ctx.createBufferSource();
    this.engineNoise.buffer = noiseBuffer;
    this.engineNoise.loop = true;

    // Filter to simulate low-end rumble
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(260, this.ctx.currentTime);

    // Oscillator for mechanical vibration hum
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.setValueAtTime(55, this.ctx.currentTime);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    this.engineOsc.connect(oscGain);

    // Master engine gain — starts completely silent at 0.0
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

    this.engineNoise.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    oscGain.connect(this.engineGain);
    this.engineGain.connect(this.channels.engine);

    this.engineNoise.start();
    this.engineOsc.start();
  }

  /** Modulate rocket engine sound with throttle and boost */
  setEngineThrottle(throttle = 0.0, isBoosting = false) {
    if (!this.engineRunning || !this.ctx) return;

    const now = this.ctx.currentTime;
    const isEngineOff = throttle <= 0.005 && !isBoosting;

    if (isEngineOff || this.muted) {
      // Complete silence when engine is off or muted (no continuous engine roar)
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(140, now, 0.08);
      this.engineOsc.frequency.setTargetAtTime(40, now, 0.08);
      return;
    }

    const targetGain = Math.min(0.025 + throttle * 0.16 + (isBoosting ? 0.09 : 0.0), 0.28);
    const targetFreq = 160 + throttle * 520 + (isBoosting ? 650 : 0);
    const targetOsc = 45 + throttle * 60 + (isBoosting ? 45 : 0);

    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(targetOsc, now, 0.08);
  }

  /** Stop engine sound cleanly */
  stopEngine() {
    if (!this.engineRunning || !this.ctx) return;
    this.engineRunning = false;
    try {
      this.engineGain?.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05);
      const noise = this.engineNoise;
      const osc = this.engineOsc;
      this.engineNoise = null;
      this.engineOsc = null;
      setTimeout(() => {
        try {
          noise?.stop();
          osc?.stop();
          noise?.disconnect();
          osc?.disconnect();
        } catch (_) {}
      }, 100);
    } catch (_) {}
  }

  /** Boost whoosh sound */
  playBoostWhoosh() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.35);

    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(this.channels.engine);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.35);
  }

  /** Checkpoint cleared chime */
  playCheckpointChime() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.06);

      gain.gain.setValueAtTime(0, this.ctx.currentTime + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.18, this.ctx.currentTime + idx * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.06 + 0.45);

      osc.connect(gain);
      gain.connect(this.channels.gold);

      osc.start(this.ctx.currentTime + idx * 0.06);
      osc.stop(this.ctx.currentTime + idx * 0.06 + 0.5);
    });
  }

  /** Mission victory fanfare */
  playVictory() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.09);

      gain.gain.setValueAtTime(0, this.ctx.currentTime + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.2, this.ctx.currentTime + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + idx * 0.09 + 1.2);

      osc.connect(gain);
      gain.connect(this.channels.gold);

      osc.start(this.ctx.currentTime + idx * 0.09);
      osc.stop(this.ctx.currentTime + idx * 0.09 + 1.3);
    });
  }

  /** Alias for victory fanfare */
  playFanfare() {
    this.playVictory();
  }

  /** Throttle helper for gameplay loop */
  playEngineThrottle(throttle = 0.0, isBoosting = false) {
    const isEngineOff = throttle <= 0.005 && !isBoosting;
    if (isEngineOff) {
      if (this.engineRunning) {
        this.setEngineThrottle(0.0, false);
      }
      return;
    }

    if (!this.engineRunning) {
      this.startEngine();
    }
    this.setEngineThrottle(throttle, isBoosting);
  }

  /** Stop boost helper */
  stopBoost() {
    // Boost whoosh stops automatically
  }

  /** Cleanup audio context */
  dispose() {
    this.ambient(false);
    this.stopEngine();
    if (this.ctx && this.ctx.state !== 'closed') {
      try {
        this.ctx.close();
      } catch (_) {}
    }
  }
}

export const audioSystem = new AudioSystem();
