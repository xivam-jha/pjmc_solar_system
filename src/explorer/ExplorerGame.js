import { RepairDrone } from './RepairDrone.js';
import { advanceHeat, solarExposure } from './SolarHeat.js';
/**
 * ExplorerGame — Master Coordinator for PJMC Space Explorer.
 *
 * Integrates:
 * - Rocket (PJMC-01 3D model & engine flame shader)
 * - FlightControls (Touch virtual joystick + right-hand buttons + Desktop keyboard)
 * - AudioSystem (Procedural Web Audio API sound effects)
 * - LaunchSequence (Cinematic countdown & Earth ascent)
 * - Missions (4 missions + Free Flight, pulsing 3D waypoint torus rings)
 * - FlightHUD (Telemetry header, Cockpit overlay, screen nav pointer, modals)
 *
 * Implements smooth camera tracking (3rd-person chase cam and 1st-person Cockpit),
 * realistic yet accessible space flight physics, and clean mode transitions
 * that leave the existing Solar System simulation 100% intact.
 */

import * as THREE from 'three';
import { safeAboveSystem, clearOfBodies, recoverOutsideBodies } from './FlightSafety.js';
import { MeteorChallenge } from './MeteorChallenge.js';
import { ChallengeManager } from './ChallengeManager.js';
import { Rocket } from './Rocket.js';
import { FlightControls } from './FlightControls.js';
import { AudioSystem } from './AudioSystem.js';
import { LaunchSequence } from './LaunchSequence.js';
import { MissionManager, MISSIONS } from './Missions.js';
import { StudentProgress } from './StudentProgress.js';
import { FlightHUD } from './FlightHUD.js';
import { announceFlightReady, isTrustedDashboardEvent } from './StudentAuth.js';

export const GAME_STATE = {
  INACTIVE: 'INACTIVE',
  MENU: 'MENU',
  LAUNCHING: 'LAUNCHING',
  FLYING: 'FLYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  WRECKED: 'WRECKED',
};

export class ExplorerGame {
  constructor(scene, camera, renderer, planets, sun, orbitControls) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.planets = planets;
    this.sun = sun;
    this.orbitControls = orbitControls;

    this.state = GAME_STATE.INACTIVE;
    this.isCockpit = false;
    this.pauseBlocks = new Set();
    this.afterTrainingMission = null;

    // Build planet registry for quick world-coordinate lookups
    this.planetRegistry = new Map();
    this.planetRegistry.set('sun', {
      body: sun,
      data: sun.data,
      surfaceMesh: sun.surfaceMesh,
      root: sun.bodyGroup,
    });
    for (const p of planets) {
      this.planetRegistry.set(p.data.id, {
        body: p,
        data: p.data,
        surfaceMesh: p.surfaceMesh,
        root: p.root,
      });
    }

    for (const planet of planets) {
      for (const moon of planet.moons) {
        this.planetRegistry.set(moon.data.id, { body: moon, data: moon.data, surfaceMesh: moon.surfaceMesh, root: moon.root });
      }
    }

    // Subsystems
    this.progress = new StudentProgress();
    this.safePosition = new THREE.Vector3();
    this.safeRotation = new THREE.Quaternion();
    this.savedCameraUp = new THREE.Vector3();
    this.audio = new AudioSystem();
    this.drone = new RepairDrone(scene);
    this.rocket = new Rocket();
    this.scene.add(this.rocket.group);
    this.rocket.setVisible(false);

    this.meteors = new MeteorChallenge(this.scene);
    this.meteors.onDamage = () => { this.audio.playBeep(140,.12); this.hud?.showTip('टक्कर! दिशा बदलें • 2 सेकंड की सुरक्षा मिली'); };
    this.meteors.onPickup = () => { this.audio.playBeep(1100,.12); this.hud.showTip('Shield मिला—अगली टक्कर से सुरक्षा'); };
    this.meteors.onShield = () => this.hud.showTip('Shield ने टक्कर रोक ली');
    this.missions = new MissionManager(this.scene, this.planetRegistry);
    this.missions.onWaypointComplete = (curr, total) => this.handleWaypointHit(curr, total);
    this.missions.onMissionComplete = (res) => this.handleMissionSuccess(res);
    this.challenges = new ChallengeManager(this.scene);
    this.challenges.onObjective = (current, total) => {
      this.audio.playCheckpointChime(current, total);
      this.hud?.showTip(`Objective complete • ${current}/${total}`);
    };
    this.challenges.onDamage = () => {
      this.audio.playBeep(140, .12);
      this.hud?.showTip('मलबे से टक्कर! थोड़ी दूरी बनाकर उड़ें।');
    };

    this.challenges.onSignalPulse = frequency => this.audio.playBeep(frequency, .045);

    this.controls = new FlightControls({
      onBoostChange: (boosting) => this.handleBoostChange(boosting),
      onCameraToggle: () => this.toggleCameraMode(),
      onPauseToggle: () => this.togglePause(),
      onSettingsOpen: () => this.setOverlayPause('settings', true),
      onSettingsClose: () => this.setOverlayPause('settings', false),
    });

    this.hud = new FlightHUD({
      progress: this.progress,
      onCameraToggle: () => this.toggleCameraMode(),
      onPhoto: () => this.takePhoto(),
      onColor: (color) => this.rocket.setPaint(color),
      onSkin: (skin) => this.rocket.setLivery(skin),
      onPractice: () => { this.afterTrainingMission = null; this.startLaunchForMission('training_flight'); },
      onTrainingContinue: () => this.finishTrainingFlow(true),
      onResume: () => this.resumeFlight(),
      onRestart: () => this.restartMission(),
      onRetryMeteor: () => this.retryMeteorChallenge(),
      onChallengeAction: (action) => {
        if (this.state !== GAME_STATE.FLYING) return;
        if (action === 'hint') this.challenges.hint();
        else if (action === 'left') this.challenges.rotateRelay(-1);
        else if (action === 'right') this.challenges.rotateRelay(1);
        else if (action === 'link') this.challenges.linkRelay();
        else if (action.startsWith('sample:')) this.challenges.classifySample(action.slice(7));
        else if (action === 'skip-training' && this.activeMission?.kind === 'training') { this.finishTrainingFlow(false); return; }
        this.hud.updateChallengeHUD(this.challenges.view());
      },
      onSelectMission: (id) => this.startLaunchForMission(id),
      onNextMission: () => this.startNextMission(),
      onExitExplore: () => this.exitToSolarSystem(),
      onPauseClick: () => this.togglePause(),
      onToggleSound: (enabled) => this.audio.setMuted(!enabled),
      onToggleQuality: (lvl) => this.setQualityLevel(lvl),
      onOpenSettings: () => this.controls.openSettingsModal(),
    });

    this.hud.root.append(this.controls.settingsModal);
    this.launchSeq = new LaunchSequence(this.scene, this.camera, this.rocket);

    // Flight physics & dynamics variables
    this.velocity = new THREE.Vector3();
    this.flightSpeed = 0.0; // Stationary on start! Only moves when lever is pushed
    this.requestedThrottle = 0.0;
    this.enginePower = 0.0;
    this.boostPower = 0.0;
    this.cruiseSpeed = 0.0;
    this.maxCruiseSpeed = 12.0; // Max speed when lever pushed to AAGE
    this.boostSpeed = 24.0;
    this.brakeSpeed = 0.0;
    this.boostEnergy = 100.0;
    this.maxBoostEnergy = 100.0;
    this.boostDrainRate = 28.0;
    this.boostRechargeRate = 20.0;
    this.isBoosting = false;

    // Angular velocities with damping
    this.pitchRate = 0;
    this.yawRate = 0;
    this.rollRate = 0;
    this.visualBank = 0;
    this.maxTurnRate = 1.85; // rad/s
    this.maxRollRate = 2.2;  // rad/s

    // Vectors for camera interpolation
    this.camTargetPos = new THREE.Vector3();
    this.camCurrentPos = new THREE.Vector3();
    this.camLookTarget = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.tempV1 = new THREE.Vector3();
    this.tempV2 = new THREE.Vector3();
    this.tempV3 = new THREE.Vector3();
    this.navScreenVec = new THREE.Vector3();

    // Cache camera state before entering explore mode
    this.savedCamPos = new THREE.Vector3();
    this.savedControlsTarget = new THREE.Vector3();

    this.activeMission = null;

    // Space warp speed particles
    this.#buildWarpParticles();

    // 360-degree free-look touch orbit camera with smooth auto-centering
    this.freeLookYaw = 0.0;
    this.freeLookPitch = 0.0;
    this.targetFreeLookYaw = 0.0;
    this.targetFreeLookPitch = 0.0;
    this.isFreeLooking = false;
    this.#bindFreeLookEvents();
    this.onDashboardOverlay = event => {
      if (!isTrustedDashboardEvent(event) || event.data?.type !== 'pjmc:overlay-state' ||
          event.data.reason !== 'ranking' || typeof event.data.open !== 'boolean') return;
      this.setOverlayPause('ranking', event.data.open);
    };
    this.onVisibilityChange = () => { if (document.hidden) this.pauseFlight(); };
    this.onWindowBlur = () => this.pauseFlight();
    window.addEventListener('message', this.onDashboardOverlay);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    announceFlightReady();
  }

  #buildWarpParticles() {
    const count = 180;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 40;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: 0x66e5ff,
      size: 2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Fade each point to a circle instead of rendering its square sprite.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_particle_fragment>',
        `#include <map_particle_fragment>
        float particleRadius = length(gl_PointCoord - vec2(0.5));
        if (particleRadius >= 0.5) discard;
        diffuseColor.a *= 1.0 - smoothstep(0.12, 0.5, particleRadius);`,
      );
    };
    material.customProgramCacheKey = () => 'soft-flight-particles-v1';
    this.warpPoints = new THREE.Points(geometry, material);
    // Positions move around the spacecraft, outside the original bounding sphere.
    this.warpPoints.frustumCulled = false;
    this.warpPoints.visible = false;
    this.scene.add(this.warpPoints);
  }

  updateWarpParticles(dt) {
    if (!this.warpPoints || !this.warpPoints.visible) return;

    if (this.flightSpeed < 0.2 && !this.isBoosting) {
      this.warpPoints.material.opacity = 0.0;
      return;
    }

    const posAttr = this.warpPoints.geometry.attributes.position;
    const posArr = posAttr.array;
    const rocketPos = this.rocket.position;
    const forward = this.rocket.getForwardVector(this.tempV1);

    const speed = this.flightSpeed * (this.isBoosting ? 2.4 : 1.2);
    const step = speed * dt;

    for (let i = 0; i < posArr.length; i += 3) {
      // Move particle backwards along rocket heading
      posArr[i] -= forward.x * step;
      posArr[i + 1] -= forward.y * step;
      posArr[i + 2] -= forward.z * step;

      const dx = posArr[i] - rocketPos.x;
      const dy = posArr[i + 1] - rocketPos.y;
      const dz = posArr[i + 2] - rocketPos.z;
      const dotFwd = dx * forward.x + dy * forward.y + dz * forward.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dotFwd < -25 || dist > 50) {
        posArr[i] = rocketPos.x + forward.x * (32 + Math.random() * 20) + (Math.random() - 0.5) * 28;
        posArr[i + 1] = rocketPos.y + forward.y * (32 + Math.random() * 20) + (Math.random() - 0.5) * 20;
        posArr[i + 2] = rocketPos.z + forward.z * (32 + Math.random() * 20) + (Math.random() - 0.5) * 28;
      }
    }

    posAttr.needsUpdate = true;
    this.warpPoints.material.opacity = this.isBoosting ? 0.32 : Math.min(0.22, (this.flightSpeed / this.maxCruiseSpeed) * 0.22);
    this.warpPoints.material.size = this.isBoosting ? 3 : 2;
  }

  /* ------------------------------------------------------------------ */
  /* 360° Free-Look Touch Orbit Camera (Auto-centers on release)         */
  /* ------------------------------------------------------------------ */

  #bindFreeLookEvents() {
    this.freeLookPointerId = null;
    this.freeLookPrevX = 0;
    this.freeLookPrevY = 0;

    const onPointerDown = (e) => {
      if (this.state !== GAME_STATE.FLYING) return;
      if (this.freeLookPointerId !== null) return;

      // Ignore touches on HUD buttons, joystick, lever, settings modal, etc.
      if (e.target && e.target.closest) {
        if (e.target.closest('.pjmc-joystick-zone, .pjmc-actions-zone, .pjmc-hud-pause-btn, .pjmc-modal, .pjmc-controls-root button, .pjmc-lever-zone, .pjmc-skip-intro-btn, .challenge-panel')) {
          return;
        }
      }

      this.freeLookPointerId = e.pointerId;
      this.freeLookPrevX = e.clientX;
      this.freeLookPrevY = e.clientY;
      this.isFreeLooking = true;
    };

    const onPointerMove = (e) => {
      if (!this.isFreeLooking || e.pointerId !== this.freeLookPointerId) return;

      const dx = e.clientX - this.freeLookPrevX;
      const dy = e.clientY - this.freeLookPrevY;
      this.freeLookPrevX = e.clientX;
      this.freeLookPrevY = e.clientY;

      // Orbit sensitivity
      const sens = 0.0055;
      this.targetFreeLookYaw += dx * sens;

      // Clamp vertical tilt angle between -1.25 rad (-72 deg) and +1.25 rad (+72 deg)
      this.targetFreeLookPitch = Math.max(-1.25, Math.min(1.25, this.targetFreeLookPitch + dy * sens));
    };

    const onPointerUp = (e) => {
      if (e && this.freeLookPointerId !== null && e.pointerId !== this.freeLookPointerId) return;
      this.freeLookPointerId = null;
      this.isFreeLooking = false;

      // Finger released: smoothly auto-glide back to forward chase view ("auto aage set ho jae")
      this.targetFreeLookYaw = 0;
      this.targetFreeLookPitch = 0;
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* Mode Transitions & Lifecycle                                       */
  /* ------------------------------------------------------------------ */

  openMenu() {
    this.audio.init(); // User gesture unlocks audio context
    if (this.state !== GAME_STATE.INACTIVE) {
      this.drone.recall();
      this.hud.updateDrone(this.drone, this.camera);
      this.state = GAME_STATE.MENU;
      this.controls.hide();
      this.audio.stopEngine(); this.audio.stopBoost();
      this.hud.hideTrainingComplete();
      this.hud.hidePauseModal();
      this.hud.openMissionModal();
      return;
    }

    // Save camera & orbit controls state
    this.savedCameraUp.copy(this.camera.up);
    this.savedCamPos.copy(this.camera.position);
    this.savedControlsTarget.copy(this.orbitControls.target);
    this.orbitControls.enabled = false;

    this.state = GAME_STATE.MENU;
    this.hud.openMissionModal();
  }

  startLaunchForMission(missionId) {
    const missionIndex = MISSIONS.findIndex(m => m.id === missionId);
    if (missionIndex < 0 || !this.progress.unlocked(missionIndex)) return;
    if (this.pauseBlocks.has('ranking')) return;
    this.controls.closeSettingsModal();
    this.hud.hideTrainingComplete();
    this.hud.hidePauseModal();
    this.solarHeat = 0;
    this.drone.reset();
    this.classicRetryCount = 0;
    this.classicDamageTaken = 0;
    this.boostEnergy = this.maxBoostEnergy;
    this.meteors.reset(missionIndex);
    this.pendingMissionSuccess = null;
    this.hud.hideMeteorFailure();
    this.hud.hideVictoryModal();
    this.challenges.clear();
    this.activeMission = this.missions.startMission(missionId);
    this.rocket.setPaint(this.progress.data.color);
    if (this.progress.skin) this.rocket.setLivery(this.progress.skin);
    this.hud.closeMissionModal();
    this.createRover();

    // Begin above the orbital plane instead of the sun-facing Earth launchpad.
    const start = safeAboveSystem(this.planetRegistry);
    const target = this.missions.getPlanetWorldPos(this.activeMission.target, new THREE.Vector3());
    const radius = this.planetRegistry.get(this.activeMission.target)?.body?.radiusWorld || 2;
    target.y += radius + 4;
    if (Boolean(this.activeMission.kind)) target.copy(this.challenges.start(this.activeMission, start));
    this.rocket.teleport(start, target);
    this.startSpaceFlight(start, this.rocket.quaternion.clone());
  }

  startSpaceFlight(startPos, startRot) {
    this.state = GAME_STATE.FLYING;
    this.camera.near = .12;
    this.camera.updateProjectionMatrix();
    this.launchSeq.stop();

    // Position rocket
    this.rocket.setPosition(startPos.x, startPos.y, startPos.z);
    if (startRot) {
      if (startRot.isQuaternion) {
        this.rocket.quaternion.copy(startRot);
      } else if (startRot.isEuler) {
        this.rocket.rotation.copy(startRot);
      }
    }
    this.rocket.setVisible(true);

    // Initial momentum is 0 (Stationary in orbit until player pushes the lever forward!)
    this.flightSpeed = 0.0;
    this.requestedThrottle = 0.0;
    this.enginePower = 0.0;
    this.boostPower = 0.0;
    this.isBoosting = false;
    this.pitchRate = 0;
    this.yawRate = 0;
    this.rollRate = 0;
    this.visualBank = 0;
    this.rocket.setVisualBank(0);
    this.velocity.set(0, 0, 0);

    // Initial engine visual and audio are OFF (zero flame, zero light, zero noise)
    this.rocket.update(0.016, 0.0, 0.0, false);
    this.audio.playEngineThrottle(0.0, false);

    // Reset free-look orbit camera
    this.freeLookYaw = 0.0;
    this.freeLookPitch = 0.0;
    this.targetFreeLookYaw = 0.0;
    this.targetFreeLookPitch = 0.0;
    this.isFreeLooking = false;

    // Setup initial chase camera behind rocket (scaled proportionally to sleek rocket)
    const offset = this.chaseOffset().applyQuaternion(this.rocket.quaternion);
    this.camera.position.copy(this.rocket.position).add(offset);
    this.camCurrentPos.copy(this.camera.position);

    const lookTarget = new THREE.Vector3(0, 0.15, 1.8).applyQuaternion(this.rocket.quaternion);
    this.camLookTarget.copy(this.rocket.position).add(lookTarget);

    const rocketUp = this.rocket.getUpVector(this.tempV2);
    this.camUp.copy(rocketUp);
    this.camera.up.copy(this.camUp);
    this.camera.lookAt(this.camLookTarget);

    // Enable touch & keyboard controls
    this.controls.disable();
    this.controls.show();
    this.safePosition.copy(this.rocket.position);
    this.safeRotation.copy(this.rocket.quaternion);
    this.safeSampleTimer = 0;
    if (this.activeMission.kind) {
      this.challenges.frame = { position: this.rocket.position.clone(), quaternion: this.rocket.quaternion.clone() };
      this.challenges.saveCheckpoint();
    }
    this.missions.prepareRoute(this.rocket.position, this.rocket.getForwardVector(new THREE.Vector3()));
    this.hud.show();
    this.hud.updateHull(100, 0);
    this.hud.updateDrone(this.drone, this.camera);
    this.hud.updateChallengeHUD(this.challenges.view());
    this.setCockpitMode(false);
    if (this.warpPoints) this.warpPoints.visible = true;
  }

  retryMeteorChallenge() {
    if (this.state !== GAME_STATE.WRECKED || this.pauseBlocks.size) return;
    this.solarHeat = 0;
    if (this.activeMission?.kind) {
      const checkpoint = this.challenges.restoreCheckpoint();
      if (!checkpoint) return;
      this.rocket.position.copy(recoverOutsideBodies(checkpoint.position, this.planetRegistry));
      this.rocket.quaternion.copy(checkpoint.quaternion);
      this.challenges.resetMotion(this.rocket.position);
    } else {
      this.classicRetryCount++;
      this.classicDamageTaken += this.meteors.damageTaken;
      const level = this.meteors.level;
      const resumeShower = this.meteors.phase !== 'idle';
      this.meteors.reset(level);
      if (resumeShower) this.meteors.begin();
      this.rocket.position.copy(recoverOutsideBodies(this.safePosition, this.planetRegistry));
      this.rocket.quaternion.copy(this.safeRotation);
      this.missions.previousRocketPos = this.rocket.position.clone();
    }
    this.safePosition.copy(this.rocket.position); this.safeRotation.copy(this.rocket.quaternion);
    this.resetFlightMotion();
    this.camCurrentPos.copy(this.rocket.position).add(new THREE.Vector3(0, .85, -3.2).applyQuaternion(this.rocket.quaternion));
    this.hud.hideMeteorFailure(); this.state = GAME_STATE.PAUSED; this.resumeFlight();
  }

  resetFlightMotion() {
    this.flightSpeed = 0; this.velocity.set(0, 0, 0);
    this.enginePower = 0; this.boostPower = 0; this.requestedThrottle = 0; this.isBoosting = false;
    this.pitchRate = 0; this.yawRate = 0; this.rollRate = 0; this.visualBank = 0;
    this.rocket.setVisualBank(0); this.controls.disable();
    this.targetFreeLookYaw = 0; this.targetFreeLookPitch = 0; this.isFreeLooking = false;
  }

  resumeFlight() {
    if (this.state !== GAME_STATE.PAUSED || this.pauseBlocks.size) return;
    this.state = GAME_STATE.FLYING;
    this.hud.hidePauseModal();
    this.controls.show();
    this.audio.playEngineThrottle(this.enginePower, this.isBoosting);
  }

  pauseFlight() {
    if (this.state !== GAME_STATE.FLYING) return;
    this.state = GAME_STATE.PAUSED;
    this.isBoosting = false; this.boostPower = 0;
    this.isFreeLooking = false; this.freeLookPointerId = null;
    this.hud.showPauseModal();
    this.controls.hide();
    this.audio.stopEngine(); this.audio.stopBoost();
    this.rocket.update(.016, 0, 0, false);
  }

  setOverlayPause(reason, open) {
    if (open) { this.pauseBlocks.add(reason); this.pauseFlight(); }
    else this.pauseBlocks.delete(reason);
    this.hud.setPauseBlocked(this.pauseBlocks.size > 0);
  }

  togglePause() {
    if (this.controls.settingsModal.style.display === 'flex') { this.controls.closeSettingsModal(); return; }
    if (this.hud.diaryModal.style.display === 'flex') { this.hud.diaryModal.style.display = 'none'; return; }
    if (this.state === GAME_STATE.FLYING) this.pauseFlight();
    else if (this.state === GAME_STATE.PAUSED) this.resumeFlight();
  }

  handleTrainingComplete() {
    this.state = GAME_STATE.VICTORY;
    this.progress.finishTraining(true);
    this.resetFlightMotion(); this.controls.hide();
    this.audio.stopEngine(); this.audio.stopBoost();
    this.rocket.update(0, 0); this.hud.updateChallengeHUD({ visible: false });
    this.hud.showTrainingComplete(Boolean(this.afterTrainingMission));
  }

  finishTrainingFlow(completed) {
    this.progress.finishTraining(completed);
    this.hud.hideTrainingComplete(); this.challenges.clear();
    const next = this.afterTrainingMission; this.afterTrainingMission = null;
    if (next) this.startLaunchForMission(next);
    else this.openMenu();
  }

  restartMission() {
    this.hud.hidePauseModal();
    this.isBoosting = false;
    this.boostPower = 0.0;
    this.enginePower = 0.0;
    this.requestedThrottle = 0.0;
    this.audio.stopEngine();
    this.audio.stopBoost();
    if (this.activeMission) {
      this.startLaunchForMission(this.activeMission.id);
    } else {
      this.startLaunchForMission('mission_01');
    }
  }

  startNextMission() {
    if (!this.activeMission) return;
    this.isBoosting = false;
    this.boostPower = 0.0;
    this.enginePower = 0.0;
    this.requestedThrottle = 0.0;
    this.audio.stopEngine();
    this.audio.stopBoost();
    const playable = MISSIONS.filter(m => m.kind !== 'training');
    const curIdx = playable.findIndex(m => m.id === this.activeMission.id);
    this.startLaunchForMission(playable[(curIdx + 1) % playable.length].id);
  }

  exitToSolarSystem() {
    this.state = GAME_STATE.INACTIVE;
    this.afterTrainingMission = null;
    this.drone.recall();
    this.meteors.reset();
    this.challenges.clear();
    this.hud.updateChallengeHUD({ visible: false });
    this.pendingMissionSuccess = null;
    this.hud.hideMeteorFailure();

    // Stop audio
    this.audio.stopEngine();
    this.audio.stopBoost();

    // Reset dynamics & states
    this.isBoosting = false;
    this.boostPower = 0.0;
    this.enginePower = 0.0;
    this.requestedThrottle = 0.0;
    this.flightSpeed = 0.0;

    // Cleanup launch, rocket, waypoints, controls, HUD
    this.launchSeq.stop();
    if (this.rover) this.scene.remove(this.rover);
    if (this.moonFlag) this.scene.remove(this.moonFlag);
    this.rocket.update(0.016, 0.0, 0.0, false);
    this.rocket.setVisible(false);
    if (this.warpPoints) this.warpPoints.visible = false;
    this.missions.clearCheckpoints();
    this.controls.hide();
    this.hud.hide();

    // Reset free-look orbit state
    this.isFreeLooking = false;
    this.freeLookYaw = 0.0;
    this.freeLookPitch = 0.0;
    this.targetFreeLookYaw = 0.0;
    this.targetFreeLookPitch = 0.0;

    // Restore OrbitControls
    this.camera.up.copy(this.savedCameraUp);
    this.orbitControls.enabled = true;
    this.camera.position.copy(this.savedCamPos);
    this.orbitControls.target.copy(this.savedControlsTarget);
    this.orbitControls.update();
  }

  createRover() {
    if (this.rover) { this.scene.remove(this.rover); this.rover.visible = false; }
    if (this.activeMission.id !== 'mission_02') return;
    if (!this.rover) {
      this.rover = new THREE.Group();
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: 0xf4b942 }));
      chassis.position.y = 0.18; this.rover.add(chassis);
      const wheelGeometry = new THREE.SphereGeometry(0.09, 8, 6);
      const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x222222 });
      for (const x of [-0.23, 0.23]) for (const z of [-0.18, 0, 0.18]) {
        const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial); wheel.position.set(x, 0.09, z); this.rover.add(wheel);
      }
      const beacon = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0x48d9ff }));
      beacon.position.y = 0.5; this.rover.add(beacon);
    }
    const mars = this.planetRegistry.get('mars');
    const center = mars.surfaceMesh.getWorldPosition(new THREE.Vector3());
    const earth = this.planetRegistry.get('earth').surfaceMesh.getWorldPosition(new THREE.Vector3());
    const normal = earth.sub(center).normalize();
    this.rover.position.copy(center).addScaledVector(normal, mars.body.radiusWorld);
    this.rover.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    this.rover.visible = true; this.scene.add(this.rover);
  }

  takePhoto() {
    try {
      this.renderer.render(this.scene, this.camera);
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = Math.round(480 * this.renderer.domElement.height / this.renderer.domElement.width);
      canvas.getContext('2d').drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
      const saved = this.progress.addPhoto(canvas.toDataURL('image/jpeg', 0.72), this.activeMission?.title || 'Space');
      this.hud.showTip(saved ? 'फोटो Space Diary में सेव हो गई।' : 'फोटो सेव नहीं हुई। ब्राउज़र storage भर सकता है।');
    } catch { this.hud.showTip('इस ब्राउज़र में फोटो सेव नहीं हो सकी।'); }
  }

  placeMoonFlag() {
    if (this.moonFlag) this.scene.remove(this.moonFlag);
    const moon = this.planetRegistry.get('moon');
    const center = moon.surfaceMesh.getWorldPosition(new THREE.Vector3());
    const normal = this.rocket.position.clone().sub(center).normalize();
    const surface = center.clone().addScaledVector(normal, moon.body.radiusWorld);
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#063955'; ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('PJMC', 16, 42);
    ctx.font = '20px sans-serif'; ctx.fillText(this.progress.data.name.slice(0, 18), 16, 77);
    if (this.flagMaterial) { this.flagMaterial.map.dispose(); this.flagMaterial.dispose(); }
    this.flagMaterial = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) });
    this.moonFlag = new THREE.Sprite(this.flagMaterial);
    this.moonFlag.position.copy(surface).addScaledVector(normal, 0.25);
    this.moonFlag.scale.set(0.8, 0.3, 1);
    this.scene.add(this.moonFlag);
    this.rocket.position.copy(surface).addScaledVector(normal, 0.4);
    this.camCurrentPos.copy(this.rocket.position).addScaledVector(normal, 2);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(surface);
  }

  toggleCameraMode() {
    this.setCockpitMode(!this.isCockpit);
  }

  setCockpitMode(isCockpit) {
    this.isCockpit = isCockpit;
    this.hud.setCockpitMode(isCockpit);
    // Hide outer rocket fuselage in cockpit mode so it doesn't block view
    this.rocket.setVisible(!isCockpit);
  }

  setQualityLevel(level) {
    const dpr = level === 'LOW' ? 1.0 : level === 'MED' ? 1.5 : Math.min(window.devicePixelRatio, 2.0);
    this.renderer.setPixelRatio(dpr);
  }

  /* ------------------------------------------------------------------ */
  /* Checkpoint & Gameplay Callbacks                                    */
  /* ------------------------------------------------------------------ */

  handleWaypointHit(current, total) {
    this.safePosition.copy(this.rocket.position);
    this.safeRotation.copy(this.rocket.quaternion);
    this.safeSampleTimer = 0;
    this.audio.playCheckpointChime(current, total);
    this.hud.showTip(`PJMC GOLD +1 • ${current}/${total} collected`);
  }

  handleMissionSuccess({ mission, elapsedSeconds }) {
    if (mission.kind === 'training') { this.handleTrainingComplete(); return; }
    if (!mission.kind && !this.meteors.finished) {
      this.pendingMissionSuccess = { mission, elapsedSeconds };
      this.meteors.begin();
      this.hud.showTip('Gold पूरा! Meteor shower से बचकर mission पूरा करें।');
      return;
    }
    this.pendingMissionSuccess = null;
    this.state = GAME_STATE.VICTORY;
    this.audio.stopEngine();
    this.audio.stopBoost();
    this.flightSpeed = 0;
    this.rocket.update(0.016, 0, 0, false);
    this.audio.playFanfare();
    this.controls.hide();
    this.hud.updateChallengeHUD({ visible: false });
    if (mission.id === 'mission_01') this.placeMoonFlag();
    if (mission.id === 'mission_04') this.takePhoto();
    const performance = mission.kind ? this.challenges.performance() : {
      seconds: elapsedSeconds, damage: this.classicDamageTaken + this.meteors.damageTaken, retries: this.classicRetryCount,
    };
    const record = this.progress.recordFlight(mission.id, performance);
    this.hud.showVictoryModal(mission, elapsedSeconds, record);
    if (!mission.kind && performance.damage === 0 && !performance.retries) this.hud.showTip('PERFECT FLIGHT • बिना damage के mission पूरा!');
  }

  handleBoostChange(boosting) {
    if (boosting && this.boostEnergy > 10) {
      this.isBoosting = true;
      this.audio.playBoostWhoosh();
    } else {
      this.isBoosting = false;
      this.audio.stopBoost();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Main Per-Frame Update Loop                                         */
  /* ------------------------------------------------------------------ */

  update(dt) {
    if (this.state === GAME_STATE.INACTIVE) return;

    if (this.state === GAME_STATE.LAUNCHING) {
      this.launchSeq.update(dt);
      return;
    }

    if (this.state === GAME_STATE.PAUSED || this.state === GAME_STATE.VICTORY) {
      return;
    }

    if (this.state === GAME_STATE.FLYING) {
      this.updateFlightPhysics(dt);
      const hull = this.activeMission?.kind ? this.challenges : this.meteors;
      const exposure = this.getSolarExposure();
      const thermal = advanceHeat(this.solarHeat, exposure, dt);
      this.solarHeat = thermal.heat;
      hull.damageTaken += Math.min(hull.health, thermal.damage);
      hull.health = Math.max(0, hull.health - thermal.damage);
      if (thermal.damage > 0 && hull.health === 0) {
        this.hud.updateHull(0, thermal.heat);
        const reason = 'सूरज की गर्मी से hull क्षतिग्रस्त हुआ। सुरक्षित दूरी पर लौटें।';
        if (this.activeMission?.kind) this.challenges.fail(reason);
        this.state = GAME_STATE.WRECKED;
        this.resetFlightMotion(); this.controls.hide();
        this.audio.stopEngine(); this.audio.stopBoost(); this.rocket.update(0, 0);
        this.hud.showMeteorFailure({ reason });
        return;
      }
      if (Boolean(this.activeMission?.kind)) {
        this.challenges.update(dt, {
          position: this.rocket.position, speed: this.flightSpeed,
          turnRate: Math.hypot(this.pitchRate, this.yawRate, this.rollRate),
          quaternion: this.rocket.quaternion, input: this.controls.getInput(),
        });
        this.hud.updateChallengeHUD(this.challenges.view());
        if (this.challenges.phase === 'failed') {
          this.hud.updateHull(hull.health, this.solarHeat);
          this.state = GAME_STATE.WRECKED;
          this.flightSpeed = 0; this.velocity.set(0, 0, 0); this.requestedThrottle = 0;
          this.controls.hide(); this.controls.disable(); this.audio.stopEngine(); this.audio.stopBoost();
          this.rocket.update(0, 0);
          this.hud.showMeteorFailure({ reason: this.challenges.failureReason, retry: 'Checkpoint से फिर कोशिश करें', title: 'Flight recovery' });
          return;
        }
        if (this.challenges.phase === 'complete') {
          this.handleMissionSuccess({ mission: this.activeMission, elapsedSeconds: this.challenges.elapsedSeconds });
          return;
        }
        this.updateCamera(dt);
        this.updateHUDAndNav(dt, hull, exposure);
        return;
      }
      this.missions.update(dt, this.rocket.position);
      if (this.state !== GAME_STATE.FLYING) return;
      const progress = this.missions.getMissionProgress();
      if (progress.total > 0 && progress.current >= Math.max(1,progress.total-2)) this.meteors.begin();
      this.meteors.update(dt,this.rocket.position,this.rocket.getForwardVector(new THREE.Vector3()));
      this.hud.updateMeteorHUD(this.meteors,this.camera);
      if (this.meteors.phase === 'dead') {
        this.hud.updateHull(0, this.solarHeat);
        this.state=GAME_STATE.WRECKED;this.flightSpeed=0;this.velocity.set(0,0,0);this.requestedThrottle=0;
        this.controls.hide();this.controls.disable();this.audio.stopEngine();this.audio.stopBoost();this.rocket.update(0,0);
        this.hud.showMeteorFailure();return;
      }
      if (this.pendingMissionSuccess && this.meteors.finished) { this.handleMissionSuccess({...this.pendingMissionSuccess,elapsedSeconds:this.missions.elapsedSeconds});return; }
      this.updateCamera(dt);
      if (this.meteors.impactTime > 0 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        this.camera.position.x += Math.sin(this.meteors.impactTime*60)*.025;
      }
      this.updateHUDAndNav(dt, hull, exposure);
    }
  }

  getSolarExposure() {
    const center = this.sun.getWorldPosition(this.tempV2);
    return solarExposure(this.rocket.position.distanceTo(center) - this.sun.radiusWorld, this.sun.radiusWorld);
  }

  updateFlightPhysics(dt) {
    const input = this.controls.getInput();
    const previousPosition = this.rocket.position.clone();

    // 1. Boost energy & thruster management
    const wantBoost = input.boost && this.boostEnergy > 3.0;
    if (wantBoost) {
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * this.boostDrainRate);
      if (!this.isBoosting) {
        this.isBoosting = true;
        this.audio.playBoostWhoosh();
      }
      if (this.boostEnergy <= 0.5) {
        // Boost depleted: automatically stop boost
        this.isBoosting = false;
        this.audio.stopBoost();
      }
    } else {
      this.boostEnergy = Math.min(this.maxBoostEnergy, this.boostEnergy + dt * this.boostRechargeRate);
      if (this.isBoosting) {
        this.isBoosting = false;
        this.audio.stopBoost();
      }
    }

    // 2. Throttle and Engine Power Decoupling
    // Commanded positive throttle:
    this.requestedThrottle = (input.thrust > 0.02) ? Math.min(1.0, input.thrust) : 0.0;

    // Smoothly damp actual engine output power towards commanded throttle
    this.enginePower = THREE.MathUtils.damp(this.enginePower, this.requestedThrottle, 8.5, dt);
    if (this.enginePower < 0.002 && this.requestedThrottle === 0.0) {
      this.enginePower = 0.0;
    }

    // Boost power damp
    const targetBoostPwr = this.isBoosting ? 1.0 : 0.0;
    this.boostPower = THREE.MathUtils.damp(this.boostPower, targetBoostPwr, 12.0, dt);
    if (this.boostPower < 0.002 && !this.isBoosting) {
      this.boostPower = 0.0;
    }

    // 3. Spacecraft Forward Speed
    // CRITICAL: Stationary on start! Only moves forward when lever is pushed up towards AAGE.
    // When lever is released (input.thrust == 0), the jet gradually glides to a stop ("dhire dhire ruk jae")!
    let targetSpeed = 0.0;
    if (this.isBoosting) {
      targetSpeed = this.boostSpeed;
    } else if (this.requestedThrottle > 0.02) {
      // Pushing AAGE on lever accelerates up to maxCruiseSpeed (38.0)
      targetSpeed = this.requestedThrottle * this.maxCruiseSpeed;
    } else if (input.thrust < -0.05 || input.brake) {
      // Pulling PICHE on lever or brake decelerates quickly to full stop (0)
      targetSpeed = 0.0;
    }

    // Slow down near a surface or the next gate so new pilots can steer safely.
    for (const entry of this.planetRegistry.values()) {
      const center = entry.surfaceMesh.getWorldPosition(new THREE.Vector3());
      const radius = entry.body?.radiusWorld || entry.surfaceMesh.getWorldScale(new THREE.Vector3()).x;
      const clearance = this.rocket.position.distanceTo(center) - radius;
      targetSpeed = Math.min(targetSpeed, Math.max(1.2, clearance * 1.5));
    }
    const nextGate = new THREE.Vector3();
    const hasTarget = Boolean(this.activeMission?.kind)
      ? this.challenges.getNavigationTarget(nextGate, true) : this.missions.getActiveWaypointPosition(nextGate);
    if (hasTarget) {
      targetSpeed = Math.min(targetSpeed, Math.max(1.2, this.rocket.position.distanceTo(nextGate) * 1.5));
    }

    // Smooth acceleration / gradual stopping damping:
    // Accelerating: damp 3.8
    // Gliding to a stop when lever is released: damp 2.2 (natural smooth glide to stop)
    // Active braking: damp 5.8
    const speedDamp = this.isBoosting
      ? 5.0
      : targetSpeed > this.flightSpeed
        ? 3.8
        : (input.thrust < -0.05 || input.brake)
          ? 5.8
          : 2.2;

    this.flightSpeed = THREE.MathUtils.damp(this.flightSpeed, targetSpeed, speedDamp, dt);

    // If nearly stopped and no throttle is applied, snap to absolute zero
    if (this.flightSpeed < 0.08 && targetSpeed === 0.0) {
      this.flightSpeed = 0.0;
    }

    // 4. Angular velocity with responsive damping
    const targetPitchRate = input.pitch * this.maxTurnRate;
    const targetYawRate = input.yaw * this.maxTurnRate;
    const targetRollRate = input.roll * this.maxRollRate;

    this.pitchRate = THREE.MathUtils.damp(this.pitchRate, targetPitchRate, 7.5, dt);
    this.yawRate = THREE.MathUtils.damp(this.yawRate, targetYawRate, 7.5, dt);
    this.rollRate = THREE.MathUtils.damp(this.rollRate, targetRollRate, 8.0, dt);

    // Apply rotation around spacecraft's local axes via pure quaternion operations
    // Pitch: Uper (+1.0) -> Nose tilts UP, Niche (-1.0) -> Nose tilts DOWN
    // Yaw: Left (-1.0) -> Nose turns LEFT, Right (+1.0) -> Nose turns RIGHT
    const pitchDelta = -this.pitchRate * dt;
    const yawDelta = this.yawRate * dt;
    const rollDelta = -this.rollRate * dt;
    this.rocket.applyLocalRotation(pitchDelta, yawDelta, rollDelta);

    // 5. Automatic Visual Banking (tilts visual mesh along Z without altering flight orientation)
    if (this.controls.settings.autoBank) {
      const targetBank = -this.yawRate * 0.52; // Bank naturally into the turn
      this.visualBank = THREE.MathUtils.damp(this.visualBank, targetBank, 6.0, dt);
    } else {
      this.visualBank = THREE.MathUtils.damp(this.visualBank, 0, 6.0, dt);
    }
    this.rocket.setVisualBank(this.visualBank);

    // 6. Forward movement along actual facing vector (+Z) ONLY when flightSpeed > 0
    if (this.flightSpeed > 0.001) {
      const forward = this.rocket.getForwardVector(this.tempV1);
      this.velocity.copy(forward).multiplyScalar(this.flightSpeed);
      this.rocket.position.addScaledVector(this.velocity, dt);
    } else {
      this.velocity.set(0, 0, 0);
    }

    if (this.activeMission?.kind && this.challenges.resolveStructureCollision(this.rocket.position, previousPosition, this.flightSpeed)) {
      this.resetFlightMotion(); this.controls.show();
    }

    // 7. Update Space Warp Particles
    this.updateWarpParticles(dt);

    // Soft celestial boundaries: prevent flying beyond radius 260
    const distFromOrigin = this.rocket.position.length();
    if (distFromOrigin > 250) {
      const pull = this.tempV2.copy(this.rocket.position).normalize().negate();
      this.rocket.position.addScaledVector(pull, (distFromOrigin - 250) * dt * 2.0);
    }

    let recovered = false;
    // Soft planetary atmospheric barrier: prevent clipping inside planets
    for (const [id, entry] of this.planetRegistry) {

      const pPos = this.tempV1;
      this.missions.getPlanetWorldPos(id, pPos);
      const dist = this.rocket.position.distanceTo(pPos);
      const baseR = entry.body?.radiusWorld || entry.surfaceMesh.getWorldScale(new THREE.Vector3()).x;
      const minAltitude = baseR + 0.35;
      if (dist < minAltitude) {
        if (id === 'sun') {
          // Stay in the corona so heat continues to act. The pilot keeps
          // steering authority and can fly outward from the photosphere.
          const outward = this.tempV3.copy(this.rocket.position).sub(pPos);
          if (outward.lengthSq() < 1e-12) outward.copy(previousPosition).sub(pPos);
          if (outward.lengthSq() < 1e-12) outward.set(0, 1, 0);
          this.rocket.position.copy(pPos).addScaledVector(outward.normalize(), minAltitude);
          continue;
        }
        this.safePosition.copy(recoverOutsideBodies(this.safePosition, this.planetRegistry));
        this.rocket.position.copy(this.safePosition);
        this.rocket.quaternion.copy(this.safeRotation);
        this.velocity.set(0, 0, 0);
        this.flightSpeed = 0;
        this.missions.previousRocketPos = this.safePosition.clone();
        this.controls.input.thrust = 0;
        this.controls.input.accelerate = false;
        this.controls.input.boost = false;
        this.controls.keys.clear();
        this.isBoosting = false;
        this.requestedThrottle = 0;
        this.enginePower = 0;
        recovered = true;
        this.meteors.previousRocket = this.rocket.position.clone();
        if (Boolean(this.activeMission?.kind)) {
          this.challenges.hit(20); this.challenges.resetMotion(this.rocket.position);
          this.hud.showTip('Planet से टक्कर—safe position पर लौटे। ऊपर health जाँचें।');
        } else this.hud.showTip('आप सुरक्षित हैं। आपका Gold बचा है—दिशा बदलकर आगे बढ़ें।');
        this.camCurrentPos.copy(this.safePosition).add(new THREE.Vector3(0, 1, -3).applyQuaternion(this.safeRotation));
        break;
      }
    }

    this.safeSampleTimer = (this.safeSampleTimer || 0) + dt;
    if (!recovered && this.safeSampleTimer >= .25 && this.getSolarExposure() === 0 && clearOfBodies(this.rocket.position, this.planetRegistry, 3)) {
      this.safePosition.copy(this.rocket.position);
      this.safeRotation.copy(this.rocket.quaternion);
      this.safeSampleTimer = 0;
    }

    // 8. Update rocket flame animation and boost intensity based directly on engine power (NOT flightSpeed)
    this.rocket.update(dt, this.enginePower, this.boostPower, this.isBoosting);

    // 9. Modulate engine audio based directly on engine power (NOT flightSpeed)
    this.audio.playEngineThrottle(this.enginePower, this.isBoosting);
  }

  chaseOffset() {
    // Fit both wingtips even on a tall phone. A slightly raised viewpoint
    // shows the canopy and wing planform behind the navigation marker.
    const back = Math.max(3.4, 2.65 / this.camera.aspect);
    return new THREE.Vector3(.12, back * .43, -back);
  }

  updateCamera(dt) {
    // 1. Smoothly interpolate free-look orbit angles
    // When actively dragging: fast responsive tracking (18.0)
    // When released: smoothly glides back to forward view (4.5) ("chhodne par auto aage set ho jae")
    const returnSpeed = this.isFreeLooking ? 18.0 : 4.5;
    this.freeLookYaw = THREE.MathUtils.damp(this.freeLookYaw, this.targetFreeLookYaw, returnSpeed, dt);
    this.freeLookPitch = THREE.MathUtils.damp(this.freeLookPitch, this.targetFreeLookPitch, returnSpeed, dt);

    if (!this.isFreeLooking && Math.abs(this.freeLookYaw) < 0.0005 && Math.abs(this.freeLookPitch) < 0.0005) {
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
    }

    // Free-look rotation quaternion in spacecraft local space
    // Yaw rotates around rocket local UP (0, 1, 0)
    // Pitch rotates around rocket local RIGHT (1, 0, 0)
    const qFreeYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.freeLookYaw);
    const qFreePitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.freeLookPitch);
    const qFree = qFreeYaw.multiply(qFreePitch);

    if (this.isCockpit) {
      // First-Person Cockpit View (Looking out canopy with free-look pilot head rotation)
      const cockpitWorldPos = this.rocket.getCockpitWorldPosition(this.tempV1);
      this.camera.position.copy(cockpitWorldPos);
      this.camera.quaternion.copy(this.rocket.quaternion).multiply(qFree).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    } else {
      // Third-Person 360° Orbit Chase Camera (proportional to 0.28 sleek rocket)
      const baseLocalOffset = this.chaseOffset().applyQuaternion(qFree);
      const worldOffset = baseLocalOffset.applyQuaternion(this.rocket.quaternion);
      this.camTargetPos.copy(this.rocket.position).add(worldOffset);

      // Smooth camera position interpolation
      const posLerpSpeed = this.isFreeLooking ? 18.0 : 7.5;
      this.camCurrentPos.lerp(this.camTargetPos, Math.min(1.0, dt * posLerpSpeed));
      this.camera.position.copy(this.camCurrentPos);

      // Camera look target:
      // When looking straight forward: look ahead into space past rocket nose (+Z)
      // When orbiting to look around planets or backwards: camera points toward rocket center
      const freeMag = Math.min(1.0, Math.hypot(this.freeLookYaw, this.freeLookPitch) * 1.5);
      const lookZ = THREE.MathUtils.lerp(1.8, 0.25, freeMag);
      const localLook = new THREE.Vector3(0, 0.15, lookZ)
        .applyQuaternion(qFree)
        .applyQuaternion(this.rocket.quaternion);
      this.camLookTarget.copy(this.rocket.position).add(localLook);

      // Camera UP vector aligns with rocket local UP to prevent flipping
      const targetUp = this.rocket.getUpVector(this.tempV3);
      this.camUp.lerp(targetUp, Math.min(1.0, dt * 6.0)).normalize();
      this.camera.up.copy(this.camUp);

      this.camera.lookAt(this.camLookTarget);
    }
  }

  updateHUDAndNav(dt, hull, exposure) {
    this.drone.update(dt, this.rocket, this.controls.getInput(), this.flightSpeed, hull,
      exposure === 0 && this.solarHeat <= 20);
    this.hud.updateHull(hull.health, this.solarHeat);
    this.hud.updateDrone(this.drone, this.camera, hull.health);
    const rocketPos = this.rocket.position;

    // Find target planet position & distance
    const targetId = this.activeMission?.target || 'earth';
    const planetPos = this.tempV1;
    this.missions.getTargetPlanetPosition(targetId, planetPos);
    const distToPlanet = rocketPos.distanceTo(planetPos);

    // Mission progress
    const progress = this.missions.getMissionProgress();
    const isFree = this.activeMission?.id === 'free_flight';
    const isChallenge = Boolean(this.activeMission?.kind);

    this.hud.updateTelemetry({
      speed: this.flightSpeed, // Game world units per second
      boostPercent: this.boostEnergy,
      missionTitle: this.activeMission?.title || 'EXPLORATION',
      targetName: targetId,
      targetDistance: distToPlanet, // Game world units
      waypointCurrent: progress.current,
      waypointTotal: progress.total,
      isFreeFlight: isFree || isChallenge,
      hideTarget: isChallenge,
    });

    // 3D-to-2D Screen Waypoint Pointer
    const wpPos = this.tempV2;
    const hasActiveWp = isChallenge ? this.challenges.getNavigationTarget(wpPos) : this.missions.getActiveWaypointPosition(wpPos);

    if (!hasActiveWp || isFree) {
      this.hud.updateNavArrow(0, 0, '', false);
      return;
    }

    // Project active waypoint to screen coordinates
    this.navScreenVec.copy(wpPos).project(this.camera);

    const isBehind = this.navScreenVec.z > 1.0;
    let x = (this.navScreenVec.x * 0.5 + 0.5) * window.innerWidth;
    let y = (-(this.navScreenVec.y * 0.5) + 0.5) * window.innerHeight;

    if (isBehind) {
      x = window.innerWidth - x;
      y = window.innerHeight - y;
    }

    // Clamp to screen padding
    const padding = 45;
    const clampedX = Math.max(padding, Math.min(window.innerWidth - padding, x));
    const clampedY = Math.max(padding, Math.min(window.innerHeight - padding, y));

    const distToWp = rocketPos.distanceTo(wpPos);
    const distText = `${distToWp.toFixed(1)} u`;

    this.hud.updateNavArrow(clampedX, clampedY, distText, true);
  }

  destroy() {
    window.removeEventListener('message', this.onDashboardOverlay);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.exitToSolarSystem();
    this.audio.dispose();
    this.controls.destroy();
    this.missions.dispose();
    this.drone.dispose();
    this.meteors.dispose();
    this.challenges.dispose();
    this.hud.destroy();
    this.launchSeq.dispose();
    this.rocket.dispose();
  }
}
