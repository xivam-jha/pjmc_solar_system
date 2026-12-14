import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationClock, MAX_SIMULATION_MS } from '../src/SimulationClock.js';
import { J2000_MS, SPEED_PRESETS } from '../src/data/celestialBodies.js';

const now = Date.UTC(2026, 11, 14, 4, 30);
const hour = 3_600_000;

test('Every fresh dashboard starts at the present and advances one hour per second', () => {
  const clock = new SimulationClock(now);
  assert.equal(clock.timeMs, now);
  assert.equal(SPEED_PRESETS[clock.speedIndex].label, '1 HR/S');
  assert.equal(clock.live, false);
  clock.advance(0.25);
  clock.advance(0.75);
  assert.equal(clock.timeMs, now + hour);
  assert.equal(clock.daysSinceJ2000, (now + hour - J2000_MS) / 86_400_000);
  clock.setSpeed(4);
  clock.togglePlay();
  const reopened = new SimulationClock(now + 5_000);
  reopened.advance(1);
  assert.equal(reopened.timeMs, now + 5_000 + hour);
});

test('Speed changes, pause and resume retain the simulated instant', () => {
  const clock = new SimulationClock(now);
  clock.advance(2);
  clock.togglePlay();
  clock.setSpeed(2);
  clock.advance(30, now + 30_000);
  assert.equal(clock.timeMs, now + 2 * hour);
  clock.togglePlay();
  clock.advance(1);
  assert.equal(clock.timeMs, now + 26 * hour);
  clock.setSpeed(0);
  clock.advance(1);
  assert.equal(clock.timeMs, now + 26 * hour + 1000);
});

test('Go Live resumes and follows wall time across gaps, until paused or accelerated', () => {
  const clock = new SimulationClock(now);
  clock.advance(12);
  clock.togglePlay();
  clock.goLive(now + 1_000);
  assert.equal(clock.timeMs, now + 1_000);
  assert.equal(SPEED_PRESETS[clock.speedIndex].mult, 1);
  assert.ok(clock.playing && clock.live);
  clock.advance(0, now + 60_000);
  assert.equal(clock.timeMs, now + 60_000);
  clock.togglePlay();
  clock.advance(1, now + 61_000);
  assert.equal(clock.timeMs, now + 60_000);
  assert.equal(clock.live, false);
  clock.goLive(now + 62_000);
  clock.setSpeed(1);
  clock.advance(1, now + 63_000);
  assert.equal(clock.timeMs, now + 62_000 + hour);
  assert.equal(clock.live, false);
});

test('Reaching or crossing the date limit restarts at now and keeps planets moving', () => {
  for (const extra of [0, 1]) {
    const clock = new SimulationClock(MAX_SIMULATION_MS - 31_557_600_000);
    clock.setSpeed(4);
    assert.equal(clock.advance(1 + extra, now), true);
    assert.equal(clock.timeMs, now);
    const days = clock.daysSinceJ2000;
    clock.advance(1, now + 1_000);
    assert.equal(clock.timeMs, now + hour);
    assert.ok(clock.daysSinceJ2000 > days);
  }
});
