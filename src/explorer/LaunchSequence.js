/** Countdown and continuous departure from the PJMC launch pad. */

import * as THREE from 'three';
import { researchCentre, disposeModel } from '../objects/SpaceModels.js';
import { language, word } from '../science/language.js';
import { getMonogramSvg } from '../config/brand.js';
import { ASCENT, COUNTDOWN, LunarDeparture } from './LunarDeparture.js';

export class LaunchSequence {
  constructor(scene, camera, rocket, sound) {
    this.scene = scene;
    this.camera = camera;
    this.rocket = rocket;
    this.sound = sound;
    this.active = false;
    this.elapsed = 0;
    this.padBasis = new THREE.Matrix4();

    this.#buildPlatform();
    this.#buildDOM();
  }

  #buildPlatform() {
    this.gantryGroup = new THREE.Group();

    // 1. Proportional High-Tech Launch Base (calibrated to planet curvature)
    const baseGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.12, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1f242d,
      metalness: 0.88,
      roughness: 0.28,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.06;
    this.gantryGroup.add(base, researchCentre());
    // One softly feathered cloud layer. No engine flame before ignition.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const fade = ctx.createRadialGradient(32,32,0,32,32,32);
    fade.addColorStop(0,'#f2f4ffbf'); fade.addColorStop(1,'#bbcfe000');
    ctx.fillStyle = fade; ctx.fillRect(0,0,64,64);
    this.vapour = new THREE.Points(new THREE.BufferGeometry(),
      new THREE.PointsMaterial({map:new THREE.CanvasTexture(canvas),size:.54,transparent:true,depthWrite:false}));
    this.vapour.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(72),3));
    this.vapour.frustumCulled = false;
    this.vapour.visible = false;
    this.gantryGroup.add(this.vapour);

    // Launch ring with blue neon perimeter lights
    const ringGeo = new THREE.TorusGeometry(0.58, 0.02, 6, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    this.gantryGroup.add(ring);

    // 2. Launch Tower Support Towers
    const towerGeo = new THREE.BoxGeometry(0.08, 1.4, 0.08);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x2d323b,
      metalness: 0.9,
      roughness: 0.35,
    });

    const tower1 = new THREE.Mesh(towerGeo, towerMat);
    tower1.position.set(-0.35, 0.7, -0.2);
    const tower2 = new THREE.Mesh(towerGeo, towerMat);
    tower2.position.set(-0.35, 0.7, 0.2);
    this.gantryGroup.add(tower1, tower2);

    // Gantry walkbridge
    const bridgeGeo = new THREE.BoxGeometry(0.28, 0.04, 0.1);
    const bridge = new THREE.Mesh(bridgeGeo, towerMat);
    bridge.position.set(-0.18, 1.05, 0);
    this.bridge = bridge;
    this.gantryGroup.add(bridge);

    // 3. Launchpad Floodlights
    const floodlight = new THREE.PointLight(0x00d4ff, 1.8, 8);
    floodlight.position.set(0, 0.4, 0.8);
    this.gantryGroup.add(floodlight);

    // Hidden initially
    this.gantryGroup.visible = false;
    this.scene.add(this.gantryGroup);
  }

  #buildDOM() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'pjmc-launch-overlay hidden';
    this.overlay.style.display = 'none';

    this.countdownEl = document.createElement('div');
    this.countdownEl.className = 'pjmc-countdown-number';
    this.countdownEl.textContent = '5';

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'pjmc-launch-status';
    this.statusEl.textContent = 'SYSTEMS CHECK…';

    this.brandHeaderEl = document.createElement('div');
    this.brandHeaderEl.className = 'pjmc-launch-brand-tag';
    this.brandHeaderEl.innerHTML = `
      ${getMonogramSvg(42)}
      <span class="launch-brand-lead">PJMC SPACE RESEARCH CENTRE</span>
      <span class="launch-brand-sub">SPACECRAFT PJMC-01 • PAWAN JHA MATHEMATICS CLASSES</span>
    `;

    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'pjmc-skip-intro-btn';
    this.skipBtn.innerHTML = 'SKIP INTRO ⏭';
    this.skipBtn.setAttribute('aria-label', 'Skip Launch Sequence');

    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.skip();
    });

    this.overlay.append(this.brandHeaderEl, this.statusEl, this.countdownEl, this.skipBtn);
    document.body.append(this.overlay);
  }

  start({ earth, radius, moon, missions, cruiseSpeed, onFlight, immediate = false }) {
    this.path = new LunarDeparture(earth, radius, moon, missions);
    this.missions = missions;
    this.cruiseSpeed = cruiseSpeed;
    this.onFlight = onFlight;
    this.active = true;
    this.elapsed = 0;
    this.rocket.setVisible(true);
    this.vapour.visible = false;

    if (immediate) {
      this.skip();
      return;
    }

    const t = (...words) => word(language(), ...words);
    this.liftoff = t('Liftoff','प्रक्षेपण','प्रक्षेपण');
    this.ascent = t('Towards the Moon','चाँद की ओर','चान दिस');
    this.skipBtn.textContent = t('Skip intro','आगे बढ़ें','आगाँ बढ़ू') + '  ↗';
    this.skipBtn.ariaLabel = this.skipBtn.textContent;
    this.skipBtn.disabled = false;
    this.countdownSeconds = COUNTDOWN;
    this.countdownEl.textContent = String(COUNTDOWN);
    this.countdownEl.classList.remove('liftoff');
    this.statusEl.textContent = t('Countdown','उलटी गिनती','उलटा गिनती');

    const { pad, normal, right, up } = this.path;
    this.gantryGroup.position.copy(pad);
    // Pad +Y is vertical. Keep the tower beside the belly, clear of the wings.
    this.gantryGroup.quaternion.setFromRotationMatrix(this.padBasis.makeBasis(up,normal,right));
    this.gantryGroup.visible = true;
    this.overlay.classList.remove('hidden');
    this.overlay.classList.add('active');
    this.overlay.style.display = 'flex';
    this.frame(0);
    this.sound.playBeep(880,.18);
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed = Math.min(COUNTDOWN + ASCENT, this.elapsed + dt);
    const remaining = Math.max(0, Math.ceil(COUNTDOWN - this.elapsed));
    if (remaining !== this.countdownSeconds) {
      this.countdownSeconds = remaining;
      this.countdownEl.textContent = remaining ? String(remaining) : this.liftoff;
      if (!remaining) {
        this.countdownEl.classList.add('liftoff');
        this.statusEl.textContent = this.ascent;
      }
      this.sound.playBeep(remaining ? 880 : 1760, remaining ? .18 : .5);
    }
    this.frame(dt);
    if (this.elapsed >= COUNTDOWN + ASCENT) this.finish();
  }

  frame(dt) {
    const time = this.elapsed - COUNTDOWN;
    const path = this.path.sample(time);
    this.rocket.position.copy(path.position);
    this.rocket.quaternion.copy(path.rotation);
    path.frameCamera(this.camera,this.elapsed);

    // Retract the bridge before liftoff. Fade the caption while the pilot's
    // view settles, leaving the same scene and camera beneath it.
    this.bridge.position.x = -.22 - .26*THREE.MathUtils.smoothstep(time,-1.7,-.2);
    this.overlay.style.opacity = String(1-THREE.MathUtils.smoothstep(time,.3,1.75));
    this.skipBtn.disabled = time >= 1.75;
    this.updateVapour(time);
    this.missions.previewDeparture(THREE.MathUtils.smoothstep(time,ASCENT-1,ASCENT-.22),
      this.camera.position);

    const power = time < 0 ? 0 : THREE.MathUtils.lerp(1, Math.min(1,path.speed/this.cruiseSpeed),
      THREE.MathUtils.smoothstep(time,ASCENT-1.25,ASCENT));
    const boost = time < 0 ? 0 : 1-THREE.MathUtils.smoothstep(time,.25,2.15);
    this.rocket.update(dt, power, boost, boost > .05, path.speed/this.cruiseSpeed);
    if (power > 0) this.sound.playEngineThrottle(power, boost > .15);
  }

  updateVapour(time) {
    const age = time + 1.7;
    this.vapour.visible = age > 0 && age < 3.5;
    if (!this.vapour.visible) return;
    const positions = this.vapour.geometry.attributes.position;
    const spread = .52 + .63*THREE.MathUtils.smoothstep(time,0,.4);
    for (let i=0;i<positions.count;i++) {
      const phase = (age*.74+i*.387)%1, angle = i*2.4;
      const r = .18 + phase*spread;
      positions.setXYZ(i,r*Math.cos(angle),.07+phase*phase*.4,r*Math.sin(angle));
    }
    positions.needsUpdate = true;
    this.vapour.material.opacity = Math.min(.68,age*.5,(3.5-age)*.55);
  }

  skip() {
    if (!this.active) return;
    // Explicit skip, replay and reduced motion use the same final pose/route.
    this.elapsed = COUNTDOWN + ASCENT;
    this.frame(0);
    this.finish();
  }

  finish() {
    if (!this.active) return;
    const enterFlight = this.onFlight;
    const departure = this.path;
    this.stop();
    enterFlight(departure);
  }

  stop() {
    this.active = false;
    this.path = null;
    this.onFlight = null;
    this.overlay.style.display = 'none';
    this.overlay.classList.add('hidden');
    this.overlay.classList.remove('active');
    this.gantryGroup.visible = false;
  }

  destroy() {
    this.stop();
    this.overlay.remove();
    disposeModel(this.gantryGroup);
  }

  dispose() {
    this.destroy();
  }
}
