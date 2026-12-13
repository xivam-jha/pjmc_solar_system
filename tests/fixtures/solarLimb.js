import * as THREE from 'three';
import { Sun } from '../../src/objects/Sun.js';
import { SUN_DATA } from '../../src/data/celestialBodies.js';

function check(value, message) {
  if (!value) throw new Error(message);
}

try {
  const size = 256;
  const renderer = new THREE.WebGLRenderer({ logarithmicDepthBuffer: true });
  const target = new THREE.WebGLRenderTarget(size, size);
  renderer.setRenderTarget(target);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.001, 500);
  const scene = new THREE.Scene();
  // Even the brightest possible surface map should stay below bloom onset.
  const map = new THREE.DataTexture(new Uint8Array([255,255,255,255]), 1, 1);
  map.needsUpdate = true;
  const sun = new Sun(SUN_DATA, { sun: map });
  scene.add(sun.bodyGroup);
  check(!sun.spinGroup.children.some(obj => obj.isSprite), 'Unexpected glow sprites');

  function frame() {
    renderer.render(scene, camera);
    const pixels = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    return pixels;
  }

  for (const [radius, angle] of [[1, 0], [0.05, 1.2]]) {
    const scale = {bodyRadius: () => radius};
    sun.update(0, scale, 0);
    check(sun.radiusWorld === radius, 'Physical solar radius changed');
    camera.position.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(3.5 * radius);
    camera.lookAt(0, 0, 0);
    const focal = size / (2 * Math.tan(Math.PI / 8));
    const projectedRadius = focal / Math.sqrt(3.5 ** 2 - 1);
    sun.prominenceMesh.visible = false;
    const core = frame();
    sun.prominenceMesh.visible = true;
    const before = frame();
    sun.update(0, scale, 1.7);
    const after = frame();
    let lit = 0, moving = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / projectedRadius;
        if (d < 0.98) {
          check(core[i] > 0 && core[i] < 245, 'Missing or overexposed surface');
          check(before[i] === core[i], 'Plasma washed over the solar disk');
        } else if (d > 1.10) {
          check(before[i] === 0 && after[i] === 0, 'Light leaked beyond the solar limb');
        } else if (d > 1.005) {
          if (before[i] > 14) {
            check(before[i] > before[i+1] && before[i+1] >= before[i+2], 'Plasma colour');
            lit++;
          }
          if (Math.abs(before[i] - after[i]) > 6) moving++;
        }
      }
    }
    check(lit > 100 && lit < 3300, 'Missing flames or solid halo: ' + lit);
    check(moving > 70, 'Static limb: ' + moving);
  }
  target.dispose();
  renderer.dispose();
  document.body.dataset.check = 'passed';
} catch (error) {
  document.body.textContent = String(error) + ' ' + error.stack?.slice(0,250);
}
