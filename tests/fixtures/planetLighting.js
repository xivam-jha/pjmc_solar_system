import '../../src/styles.css';
import '../../src/appearance.css';
import * as THREE from 'three';
import { createHUD } from '../../src/ui/hud.js';
import { Planet } from '../../src/objects/Planet.js';
import { CELESTIAL_BODIES } from '../../src/data/celestialBodies.js';
import { createNightSideLight } from '../../src/objects/NightSideLight.js';

function check(value, message) {
  if (!value) throw new Error(message);
}

// Use deterministic one-pixel maps with the real Earth, Moon and Saturn
// materials. Compare the same texel when viewed from opposite sides.
function checkPixels(earth, saturn, button) {
  const renderer = new THREE.WebGLRenderer({ logarithmicDepthBuffer: true });
  const target = new THREE.WebGLRenderTarget(17, 17);
  renderer.setRenderTarget(target);
  const scene = new THREE.Scene();
  scene.add(new THREE.PointLight(0xfffaed, 1.35, 0, 0));
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
  const pixel = new Uint8Array(4);
  function sample(fromZ) {
    camera.position.set(0, 0, fromZ);
    camera.lookAt(0, 0, 10);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 8, 8, 1, 1, pixel);
    return pixel[0] + pixel[1] + pixel[2];
  }
  for (const body of [earth, earth.moons[0], saturn]) {
    const mesh = body.surfaceMesh;
    scene.add(mesh);
    mesh.position.set(0, 0, 10);
    const night = sample(14);
    const day = sample(6);
    check(day > night + 30, 'Natural shading: ' + body.data.id + ' ' + [day,night]);
    const version = mesh.material.version;
    button.click();
    check(sample(14) > night + 30, 'Unlit night side: ' + body.data.id);
    check(sample(6) === day, 'Day changed: ' + body.data.id);
    button.click();
    check(sample(14) === night && mesh.material.version === version, 'Restore: ' + body.data.id);
    scene.remove(mesh);
  }
  target.dispose();
  renderer.dispose();
}

try {
  const map = new THREE.DataTexture(new Uint8Array([160,180,200,255]),1,1);
  const black = new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);
  map.needsUpdate = black.needsUpdate = true;
  const textures = {earth:map, earth_clouds:map, earth_night:black, moon:map, saturn:map, saturn_ring_alpha:map};
  const planet = id => new Planet(CELESTIAL_BODIES.find(body => body.id === id), textures);
  const earth = planet('earth'), saturn = planet('saturn');
  const setLight = createNightSideLight([earth, saturn]);
  const changes = [];
  const hud = createHUD({ onNightSideLight: value => { changes.push(value); setLight(value); } }, []);
  const button = document.querySelector('.top-bar .planet-light');
  check(button.getAttribute('aria-pressed') === 'false', 'Must start in natural light');
  const labels = new Set();
  for (let i = 0; i < 3; i++) {
    labels.add(button.textContent.trim());
    for (const theme of ['light','dark']) {
      document.documentElement.dataset.appearance = theme;
      const r = button.getBoundingClientRect();
      check(r.height >= 44 && r.left > 0 && r.right <= innerWidth, 'Header size');
      check(button.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)), 'Covered');
      if (innerWidth <= 760) {
        const menu = document.querySelector('.mobile-menu-btn').getBoundingClientRect();
        const brand = document.querySelector('.pjmc-title-brand-row').getBoundingClientRect();
        check(r.right <= menu.left && r.left >= brand.right, 'Header overlap');
      }
      button.click();
      check(changes.at(-1) && button.getAttribute('aria-pressed') === 'true', 'Enable');
      hud.setVisible(false);
      check(changes.at(-1) === false, 'Flight should stay natural');
      hud.setVisible(true);
      check(changes.at(-1), 'Restore globe view');
      button.click();
      check(!changes.at(-1) && document.documentElement.dataset.appearance === theme, 'Independent toggle');
    }
    document.querySelector('.language-btn').click();
  }
  check(labels.size === 3, 'Missing translations');
  if (innerWidth === 1280) checkPixels(earth, saturn, button);
  document.body.dataset.check = 'passed';
} catch (error) {
  document.body.textContent = String(error) + ' ' + error.stack?.slice(0,250);
}
