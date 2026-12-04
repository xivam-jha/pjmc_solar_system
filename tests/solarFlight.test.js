import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { advanceHeat, solarExposure } from '../src/explorer/SolarHeat.js';
import { Rocket } from '../src/explorer/Rocket.js';

test('heat gives warning first, damages only during excess exposure, cools immediately on retreat', () => {
  assert.equal(solarExposure(40, 10), 0);
  assert.ok(solarExposure(1, 10) > solarExposure(6, 10));
  assert.deepEqual(advanceHeat(0, 1, 1), { heat: 63, damage: 0 });
  const full = advanceHeat(95, 1, 1);
  assert.equal(full.heat, 100);
  assert.ok(full.damage > 0 && full.damage < 12);
  const first = advanceHeat(95, 1, .5), second = advanceHeat(first.heat, 1, .5);
  assert.ok(Math.abs(full.damage - first.damage - second.damage) < 1e-8);
  assert.deepEqual(advanceHeat(100, 0, 1), { heat: 73, damage: 0 });
});

test('mirrored wings present one opaque upper surface across each paint boundary', () => {
  const rocket = new Rocket();
  rocket.root.updateMatrixWorld(true);
  for (const side of [-1, 1]) {
    const wing = rocket.model.getObjectByName('Swept pearl wing ' + side);
    assert.ok(wing.material.every(m => !m.transparent && m.depthWrite));
    for (const span of [1.2, 2.4, 2.5, 2.8, 3.1]) {
      const origin = rocket.model.localToWorld(new THREE.Vector3(side * span, 2, -1.55));
      const hits = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0)).intersectObject(wing);
      assert.equal(hits.length, 1, 'solid top surface at span ' + span);
    }
  }
  rocket.dispose();
});
