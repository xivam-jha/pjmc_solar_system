import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightPreferences, normalize, arrange, profiles } from '../src/explorer/FlightPreferences.js';
import { FlightCamera, cameraRange } from '../src/explorer/FlightCamera.js';
import { FlightTrail } from '../src/explorer/FlightTrail.js';
import { FlightControls } from '../src/explorer/FlightControls.js';
import { advanceHeat, heatLevel, solarExposure } from '../src/explorer/SolarHeat.js';
import { ExplorerGame } from '../src/explorer/ExplorerGame.js';

test('settings migrate locally and isolate pilots, guest, custom profile and progress', () => {
  const map = new Map([
    ['pjmc_flight_settings_v2', '{"layout":"southpaw","sensitivity":1.4}'],
    ['progress', 'safe'],
  ]);
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  const profile = (id) => new FlightPreferences(id ? { id } : null, storage);
  const a = profile(1);
  assert.equal(a.current.horizontal, 70);
  assert.equal(a.current.layout, 'southpaw');
  a.save({ ...a.current, horizontal: 5, layouts: { portrait: { camera: { hidden: true, x: 0.25 } } } });
  a.save(profiles.cinematic, 'cinematic');
  assert.equal(profile(1).profile, 'cinematic');
  assert.equal(profile(1).custom.horizontal, 5);
  assert.equal(profile(1).custom.layouts.portrait.camera.x, 0.25);
  assert.equal(profile(2).custom.horizontal, 70);
  assert.equal(profile().current.camera, 'chase');
  assert.equal(map.get('progress'), 'safe');
  assert.equal(new FlightPreferences(null, {}).save(profiles.beginner), false);
});

test('a malformed save cannot hide core controls or change physics', () => {
  const prefs = normalize({
    input: 'broken',
    master: 102,
    opacity: -10,
    zoomSpeed: NaN,
    maxCruiseSpeed: 400,
    layouts: { portrait: { stick: { x: -2, y: 2, scale: 20, hidden: true } } },
  });
  assert.equal(prefs.input, 'buttons');
  assert.equal(prefs.opacity, 30);
  assert.equal(prefs.master, 100);
  assert.equal(prefs.zoomSpeed, 50);
  assert.equal(prefs.maxCruiseSpeed, undefined);
  assert.deepEqual(prefs.layouts.portrait.stick, { x: 0, y: 1, scale: 1.4 });
});

test('layouts stay separated, inside safe edges and usable after rotation', () => {
  const custom = { stick: { x: 0.42, y: 0.6 }, camera: { x: 0.42, y: 0.6 }, brake: { x: 0.42, y: 0.6 } };
  for (const layout of ['standard', 'southpaw'])
    for (const input of ['buttons', 'lever', 'pitchLever'])
      for (const [w, h] of [
        [320, 568],
        [360, 640],
        [393, 852],
        [568, 320],
        [844, 390],
        [1366, 768],
      ])
        for (const scale of [75, 100, 135]) {
          const prefs = normalize({
            layout,
            input,
            stickSize: scale,
            pedalSize: scale,
            layouts: { portrait: custom, landscape: custom },
          });
          const boxes = arrange(prefs, w, h, 18);
          const shown = Object.values(boxes).filter((b) => !b.hidden);
          for (const id of input === 'buttons' ? ['stick', 'speed', 'brake'] : ['stick', 'lever'])
            assert.equal(boxes[id].hidden, false);
          for (const a of shown) {
            assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h - 18);
            assert.ok(a.w >= 44 && a.h >= 44);
            for (const b of shown)
              if (a !== b)
                assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
          }
        }
  assert.doesNotThrow(() => arrange(normalize(), 80, 80));
});

test('sensitivity adjusts response, respects pitch inversion and never boosts travel speed', () => {
  const c = {
    keys: new Set(),
    input: { yaw: 0.5, pitch: 1, thrust: 0.7 },
    settings: normalize({ horizontal: 5, invertPitch: true }),
  };
  const read = () => FlightControls.prototype.getInput.call(c);
  assert.ok(read().yaw < 0.5);
  assert.equal(read().pitch, -1);
  c.settings.horizontal = 90;
  assert.ok(read().yaw > 0.5);
  c.input.yaw = 1;
  assert.equal(read().yaw, 1);
  assert.equal(read().boost, false);
  c.keys.add('Space');
  assert.equal(read().thrust, -1);
});

function fixture() {
  const rocket = new THREE.Object3D();
  rocket.getUpVector = (v) => v.set(0, 1, 0).applyQuaternion(rocket.quaternion);
  rocket.getForwardVector = (v) => v.set(0, 0, 1).applyQuaternion(rocket.quaternion);
  rocket.position.set(30, 0, 0);
  const game = Object.assign(Object.create(ExplorerGame.prototype), {
    state: 'FLYING',
    camera: new THREE.PerspectiveCamera(50, 0.5, 0.12, 50000),
    controls: { settings: normalize(), releaseInputs() {} },
    renderer: { domElement: new EventTarget() },
    rocket,
    sun: new THREE.Object3D(),
    maxTurnRate: 1.85,
    planetRegistry: new Map(),
    tempV2: new THREE.Vector3(),
    tempV3: new THREE.Vector3(),
    camTargetPos: new THREE.Vector3(),
    camCurrentPos: new THREE.Vector3(31, 3, -5),
    camLookTarget: new THREE.Vector3(),
    camUp: new THREE.Vector3(0, 1, 0),
    freeLookYaw: 0,
    freeLookPitch: 0,
    enginePower: 0,
    departureTime: 0,
  });
  game.sun.radiusWorld = 18;
  game.flightCamera = new FlightCamera(game);
  return game;
}

test('pinch moves the actual chase camera to a finite system view without moving the ship or heating it', () => {
  const game = fixture(),
    camera = game.flightCamera;
  const initial = game.rocket.position.clone();
  const send = (type, id, x) =>
    game.renderer.domElement.dispatchEvent(
      Object.assign(new Event(type), { button: 0, pointerId: id, clientX: x, clientY: 100 }),
    );
  const step = () => {
    for (let i = 0; i < 180; i++) game.updateCamera(1 / 60);
  };
  step();
  assert.ok(game.camera.quaternion.toArray().every(Number.isFinite));
  send('pointerdown', 1, 15);
  send('pointerdown', 2, 320);
  send('pointermove', 2, 65);
  assert.ok(camera.target > camera.normal * 5);
  send('pointercancel', 2, 65);
  send('pointerup', 1, 15);
  camera.zoom(20);
  step();
  assert.equal(camera.target, camera.limit);
  assert.ok(game.camera.position.length() > 1000);
  assert.ok(game.camera.quaternion.toArray().every(Number.isFinite));
  assert.ok(game.rocket.position.equals(initial));
  assert.equal(game.getSolarExposure(), 0);
  for (let i = 0; i < 2; i++) {
    send('pointerdown', 1, 80);
    send('pointerup', 1, 80);
  }
  assert.equal(camera.target, camera.normal);
  step();
  assert.ok(game.camera.position.distanceTo(initial) < 10);
  game.state = 'PAUSED';
  send('pointerdown', 1, 20);
  assert.equal(camera.points.size, 0);
  camera.destroy();
  assert.equal(cameraRange(5), '100 m');
  assert.equal(cameraRange(60), '1.20 km');
});

test('solar warning bands and manual flight respect the damage threshold', () => {
  assert.deepEqual([0, 24, 25, 49, 50, 79, 80, 99, 100].map(heatLevel), [0, 0, 1, 1, 2, 2, 3, 3, 4]);
  assert.equal(solarExposure(27 - 17.86, 17.86), 0);
  assert.equal(advanceHeat(80, 1, 0.1).damage, 0);
  assert.ok(advanceHeat(100, 1, 0.1).damage > 0);
});

test('old automatic escape preferences are ignored for both active and custom controls', () => {
  const old = { escape: true, horizontal: 73 };
  const storage = { getItem: () => JSON.stringify({ current: old, custom: old }) };
  const prefs = new FlightPreferences(null, storage);
  for (const saved of [prefs.current, prefs.custom]) {
    assert.equal('escape' in saved, false);
    assert.equal(saved.horizontal, 73);
  }
});

test('solar exposure damages the active hull at full heat and stops on retreat', () => {
  for (const challenge of [false, true]) {
    const g = fixture();
    const hull = { health: 100, damageTaken: 0, update() {}, view() {} };
    Object.assign(g, {
      activeMission: challenge ? { kind: 'rescue' } : { id: 'free_flight' },
      solarHeat: 100,
      challenges: challenge ? hull : null,
      meteors: challenge ? null : hull,
      missions: { update() {}, getMissionProgress: () => ({ total: 0 }) },
      hud: { updateMeteorHUD() {}, updateChallengeHUD() {} },
      updateFlightPhysics() {}, updateCamera() {}, updateHUDAndNav() {},
    });
    g.controls.getInput = () => ({});
    g.rocket.position.set(18.4, 0, 0);
    g.update(0.1);
    assert.ok(hull.health < 100);
    assert.ok(Math.abs(hull.damageTaken + hull.health - 100) < 1e-8);
    const damaged = hull.health;
    g.rocket.position.set(30, 0, 0);
    g.update(0.1);
    assert.equal(hull.health, damaged);
    assert.ok(g.solarHeat < 100);
    g.flightCamera.destroy();
  }
});

test('the zoom trail is bounded and breaks at a checkpoint retry', () => {
  const scene = new THREE.Scene(),
    trail = new FlightTrail(scene);
  for (let i = 0; i < 1200; i++) trail.sample(new THREE.Vector3(i, 0, 0), true);
  assert.equal(trail.geometry.drawRange.count, 192);
  trail.sample(new THREE.Vector3(), true);
  assert.equal(trail.count, 1);
  assert.equal(trail.line.visible, false);
  trail.dispose();
  assert.equal(scene.children.length, 0);
});

test('battery saver caps frames and restores the solar dashboard on exit', async () => {
  const { FlightGraphics } = await import('../src/explorer/FlightGraphics.js');
  const oldWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  try {
    const renderer = {
      ratio: 2,
      getPixelRatio() {
        return this.ratio;
      },
      setPixelRatio(v) {
        this.ratio = v;
      },
      capabilities: { getMaxAnisotropy: () => 16 },
    };
    const textures = {
      setAnisotropy(v) {
        this.filter = v;
      },
    };
    const starfield = new THREE.Points(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute(new Float32Array(300), 3),
      ),
    );
    const sun = {
      prominenceMaterial: { uniforms: { uIntensity: { value: 1 } } },
      prominenceMesh: { visible: true },
    };
    const graphics = new FlightGraphics(renderer, null, textures, starfield, sun, {
      getCurrentTier: () => 'high',
    });
    const game = {
      state: 'FLYING',
      controls: { settings: normalize(profiles.battery) },
      rocket: { flameMaterial: { uniforms: { uSimple: { value: false } } } },
    };
    assert.equal(graphics.skipFrame(game, 10), false);
    assert.equal(graphics.skipFrame(game, 26), true);
    assert.equal(graphics.skipFrame(game, 44), false);
    assert.equal(renderer.ratio, 1);
    assert.equal(starfield.geometry.drawRange.count, 40);
    assert.equal(textures.filter, 1);
    assert.equal(sun.prominenceMaterial.uniforms.uIntensity.value, 0.3);
    game.state = 'INACTIVE';
    assert.equal(graphics.skipFrame(game, 47), false);
    assert.equal(renderer.ratio, 2);
    assert.equal(starfield.geometry.drawRange.count, 100);
    assert.equal(textures.filter, 8);
    assert.equal(sun.prominenceMaterial.uniforms.uIntensity.value, 1);
    assert.equal(game.rocket.flameMaterial.uniforms.uSimple.value, false);
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test('manual cockpit, cancelled gestures and the zoom switch preserve camera distance', () => {
  const game = fixture(),
    camera = game.flightCamera,
    canvas = game.renderer.domElement;
  const start = camera.target;
  const send = (type, id, x) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), { button: 0, pointerId: id, clientX: x, clientY: 100 }),
    );
  for (const cockpit of [true, false]) {
    game.isCockpit = cockpit;
    game.controls.settings.pinch = cockpit;
    send('pointerdown', 1, 10);
    send('pointerdown', 2, 250);
    send('pointermove', 2, 30);
    send('pointercancel', 1, 10);
    send('pointermove', 2, 100);
    send('pointerup', 2, 100);
    assert.equal(camera.target, start);
    assert.equal(camera.points.size, 0);
    assert.equal(game.isFreeLooking, false);
  }
  camera.destroy();
  send('pointerdown', 3, 12);
  assert.equal(camera.points.size, 0);
});
