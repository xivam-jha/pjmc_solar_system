import '../../src/styles.css';
import '../../src/appearance.css';
import '../../src/explorer/MissionTheme.css';
import '../../src/explorer/FlightCentre.css';
import * as THREE from 'three';
import { ExplorerGame } from '../../src/explorer/ExplorerGame.js';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

try {
  const mesh = new THREE.Object3D();
  const sun = {
    data: { id: 'sun', diameterKm: 1392700 },
    radiusWorld: 18, surfaceMesh: mesh, bodyGroup: mesh,
    getWorldPosition: v => mesh.getWorldPosition(v),
  };
  const game = new ExplorerGame(
    new THREE.Scene(), new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .01, 1000),
    { domElement: document.createElement('canvas') }, [], sun, { target: new THREE.Vector3() },
  );
  game.openMenu();
  game.startLaunchForMission('free_flight');
  const { controls, rocket, flightView: view, meteors: hull } = game;
  controls.openSettingsModal();
  const select = selector => controls.settingsModal.querySelector(selector);
  select('[data-action="safety"]').click();
  check(!select('[data-setting="escape"]'), 'Unexpected automatic escape switch');
  select('[data-setting="showHeat"]').click();
  select('[data-setting="alarms"]').click();
  select('[data-action="save"]').click();
  game.resumeFlight();
  check(!controls.settings.showHeat && !controls.settings.alarms, 'Safety settings not saved');

  // Face the Sun and stay on course through the warning bands.
  rocket.teleport(new THREE.Vector3(18.4, 0, 0), new THREE.Vector3());
  const heading = rocket.quaternion.clone();
  controls.input.accelerate = true;
  const step = 1 / 30;
  const levels = new Set();
  for (let i = 0; i < 100; i++) {
    game.update(step);
    if (game.solarHeat < 100) check(hull.health === 100, 'Early heat damage');
    if (!view.level || levels.has(view.level)) continue;
    levels.add(view.level);
    check(view.head.offsetWidth && view.arrow.offsetWidth, 'Missing warning or direction arrow');
    for (const [lang, away] of [['en', 'away'], ['hi', 'दूर'], ['mai', 'दूर']]) {
      document.documentElement.lang = lang;
      view.solar(0, game.getSolarExposure());
      check(view.head.textContent.includes(away), lang + ' warning ' + view.level);
      check(view.alert.scrollWidth <= view.alert.clientWidth + 1, lang + ' solar alert overflow');
    }
  }
  check(levels.size === 4 && hull.health < 100, 'Missing warning level or hull damage');
  check(heading.angleTo(rocket.quaternion) < 1e-6, 'Jet turned by itself');
  check(controls.enabled && game.requestedThrottle === 1, 'Lost pilot control');

  controls.input.yaw = 1;
  for (let i = 0; i < 10; i++) game.update(step);
  check(heading.angleTo(rocket.quaternion) > .1, 'Pilot steering ignored');
  controls.releaseInputs();
  rocket.position.set(30, 0, 0);
  const damaged = hull.health;
  game.update(step);
  check(hull.health === damaged && game.solarHeat < 100 && view.alert.hidden, 'Retreat failed');

  rocket.position.set(18.4, 0, 0);
  for (let i = 0; i < 400 && game.state === 'FLYING'; i++) game.update(step);
  check(hull.health === 0 && game.state === 'WRECKED', 'Heat damage did not end flight');
  game.retryMeteorChallenge();
  check(game.state === 'FLYING' && game.solarHeat === 0 && hull.health === 100, 'Retry failed');
  document.body.dataset.check = 'passed';
} catch (error) {
  document.body.textContent = String(error) + ' ' + error.stack?.slice(0, 250);
}
