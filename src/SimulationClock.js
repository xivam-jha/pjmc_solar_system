import { DEFAULT_SPEED_INDEX, J2000_MS, SPEED_PRESETS } from './data/celestialBodies.js';

// Leave room for time-zone conversion inside JavaScript's Date range.
export const MAX_SIMULATION_MS = 8.6e15;
const REAL_TIME_INDEX = SPEED_PRESETS.findIndex(preset => preset.mult === 1);

// One instance per dashboard load. Never persist a student's simulated date.
export class SimulationClock {
  constructor(nowMs = Date.now()) {
    this.reset(nowMs);
  }

  reset(nowMs = Date.now()) {
    this.timeMs = nowMs;
    this.speedIndex = DEFAULT_SPEED_INDEX;
    this.playing = true;
    this.live = false;
  }

  get daysSinceJ2000() {
    return (this.timeMs - J2000_MS) / 86_400_000;
  }

  togglePlay() {
    this.playing = !this.playing;
    // Resume from the paused instant. Only Go Live should jump to the present.
    this.live = false;
  }

  setSpeed(index) {
    if (index !== this.speedIndex) this.live = false;
    this.speedIndex = index;
  }

  goLive(nowMs = Date.now()) {
    this.timeMs = nowMs;
    this.speedIndex = REAL_TIME_INDEX;
    this.playing = true;
    this.live = true;
  }

  // Returns true when the date limit also resets the speed controls.
  advance(elapsedSeconds, nowMs = Date.now()) {
    if (!this.playing) return false;
    this.timeMs = this.live
      ? nowMs
      : this.timeMs + elapsedSeconds * 1000 * SPEED_PRESETS[this.speedIndex].mult;
    if (this.timeMs < MAX_SIMULATION_MS) return false;
    this.reset(nowMs);
    return true;
  }
}
