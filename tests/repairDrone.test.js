import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { RepairDrone } from '../src/explorer/RepairDrone.js';

test('brake to dock, leave with partial repair, return and consume the remaining charge', () => {
  const drone = new RepairDrone(new THREE.Scene());
  const ship = new THREE.Object3D();
  const hull = {health: 58, damageTaken: 42};
  function fly(frames, input = {}, speed = 0, safe = true) {
    for (let i = 0; i < frames; i++) drone.update(1/60, ship, {pitch:0, yaw:0, ...input}, speed, hull, safe);
  }
  fly(90, {brake:true}, 0, false);
  assert.equal(drone.group.visible, false);
  fly(120);
  assert.equal(hull.health, 58);
  assert.equal(drone.group.visible, true);
  fly(90, {brake:true});
  assert.equal(drone.beam.visible, true);
  assert.ok(hull.health > 58 && hull.health < 88);
  const partial = hull.health;
  fly(60, {thrust:1}, 8);
  assert.equal(hull.health, partial);
  assert.equal(drone.beam.visible, false);
  drone.recall();
  assert.ok(Math.abs(drone.charge + hull.health - 88) < 1e-8);
  fly(600, {brake:true});
  assert.ok(Math.abs(hull.health - 88) < 1e-8);
  assert.equal(drone.charge, 0);
  assert.equal(hull.damageTaken, 42);
  assert.equal(drone.group.visible, false);
  drone.reset();
  assert.equal(drone.charge, 30);
  hull.health = 99;
  fly(240, {brake:true});
  assert.equal(hull.health, 100);
  assert.ok(Math.abs(drone.charge - 29) < 1e-8);
  drone.dispose();
});
