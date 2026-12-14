import { FlightCamera } from './FlightCamera.js';
import { EmergencyEscape } from './EmergencyEscape.js';
import { FlightView } from './FlightView.js';
import { FlightPractice } from './FlightPractice.js';
import { t as flightText } from './FlightText.js';
import { lunarBase, marsRover, disposeModel } from '../objects/SpaceModels.js';
import { signPhoto } from './SpacePassport.js';
import { language, word, flightNames } from '../science/language.js';
import { RepairDrone } from './RepairDrone.js';
import { advanceHeat, solarExposure } from './SolarHeat.js';
import * as THREE from 'three';
import {
  safeAboveSystem,
  clearOfBodies,
  recoverOutsideBodies
} from './FlightSafety.js';

import { MeteorChallenge } from './MeteorChallenge.js';
import { ChallengeManager } from './ChallengeManager.js';
import { Rocket } from './Rocket.js';
import { FlightControls } from './FlightControls.js';
import { AudioSystem } from './AudioSystem.js';
import { chaseOffset, chaseTarget } from './LunarDeparture.js';
import { LaunchSequence } from './LaunchSequence.js';
import { MissionManager, MISSIONS } from './Missions.js';
import { StudentProgress } from './StudentProgress.js';
import { startScienceMission } from '../science/ScienceMission.js';
import { FlightHUD } from './FlightHUD.js';

import {
  announceFlightReady,
  isTrustedDashboardEvent
} from './StudentAuth.js';

// ==================================================
// PJMC SPACE EXPLORER GAME STATE
// ==================================================

export const GAME_STATE = {
  INACTIVE: 'INACTIVE',
  MENU: 'MENU',
  LAUNCHING: 'LAUNCHING',
  FLYING: 'FLYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  WRECKED: 'WRECKED',
};

// ==================================================
// PJMC EXPLORER GAME
// ==================================================

export class ExplorerGame {

  constructor(
    scene,
    camera,
    renderer,
    planets,
    sun,
    orbitControls
  ) {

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

    // ==============================================
    // ANDROID MANUAL BACK STATE
    // ==============================================

    this.androidBackDialog = null;
    this.androidBackPreviousFocus = null;
    this.androidBackPreviousInert = false;

    // ==============================================
    // PLANET REGISTRY
    // ==============================================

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

        this.planetRegistry.set(moon.data.id, {
          body: moon,
          data: moon.data,
          surfaceMesh: moon.surfaceMesh,
          root: moon.root,
        });
      }
    }

    // ==============================================
    // STUDENT PROGRESS AND SUBSYSTEMS
    // ==============================================

    this.progress = new StudentProgress();

    this.safePosition = new THREE.Vector3();
    this.safeRotation = new THREE.Quaternion();
    this.savedCameraUp = new THREE.Vector3();

    this.audio = new AudioSystem();
    this.drone = new RepairDrone(scene);
    this.rocket = new Rocket();

    this.scene.add(this.rocket.group);

    this.rocket.setVisible(false);

    // ==============================================
    // METEOR CHALLENGE
    // ==============================================

    this.meteors = new MeteorChallenge(this.scene);

    this.meteors.onDamage = () => {

      this.audio.playBeep(140, .12, 'warning');

      this.hud?.showTip(
        'टक्कर! दिशा बदलें • 2 सेकंड की सुरक्षा मिली'
      );
    };

    this.meteors.onPickup = () => {

      this.audio.playBeep(1100, .12, 'gold');

      this.hud.showTip(
        'Shield मिला—अगली टक्कर से सुरक्षा'
      );
    };

    this.meteors.onShield = () => {

      this.hud.showTip(
        'Shield ने टक्कर रोक ली'
      );
    };

    // ==============================================
    // MISSION MANAGER
    // ==============================================

    this.missions = new MissionManager(
      this.scene,
      this.planetRegistry
    );

    this.missions.onWaypointComplete =
      (curr, total) =>
        this.handleWaypointHit(curr, total);

    this.missions.onMissionComplete =
      (res) =>
        this.handleMissionSuccess(res);

    // ==============================================
    // CHALLENGE MANAGER
    // ==============================================

    this.challenges = new ChallengeManager(this.scene);

    this.challenges.onObjective = (current, total) => {

      this.audio.playCheckpointChime(current, total);

      this.hud?.showTip(
        `Objective complete • ${current}/${total}`
      );
    };

    this.challenges.onDamage = () => {

      this.audio.playBeep(140, .12, 'warning');

      this.hud?.showTip(
        'मलबे से टक्कर! थोड़ी दूरी बनाकर उड़ें।'
      );
    };

    this.challenges.onSignalPulse =
      frequency => this.audio.playBeep(frequency, .045, 'click');

    // ==============================================
    // FLIGHT CONTROLS
    // ==============================================

    this.controls = new FlightControls({
      student: this.progress.student,
      onSettingsSave: persisted => {
        const prefs = this.controls.settings;
        this.audio.configure(prefs);
        if (this.appliedCamera !== prefs.camera) {
          this.setCockpitMode(prefs.camera === 'cockpit');
        }
        if (this.appliedCamera !== prefs.camera || this.appliedDistance !== prefs.distance) {
          this.flightCamera.configure();
        }
        this.appliedCamera = prefs.camera;
        this.appliedDistance = prefs.distance;
        this.flightView.configure(persisted);
      },
      onSample: (key, prefs) => this.audio.sample(key, prefs),
      onTest: active => {
        if (active) {
          this.audio.configure(this.controls.settings);
          this.practice = new FlightPractice(this);
        } else {
          this.practice?.dispose();
          this.practice = null;
          this.audio.configure(this.controls.prefs.current);
        }
      },

      onBoostChange:
        boosting => this.handleBoostChange(boosting),

      onCameraToggle:
        () => this.toggleCameraMode(),

      onPauseToggle:
        () => this.togglePause(),

      onSettingsOpen:
        () => this.setOverlayPause('settings', true),

      onSettingsClose:
        () => this.setOverlayPause('settings', false),
    });

    // ==============================================
    // FLIGHT HUD
    // ==============================================

    this.hud = new FlightHUD({

      progress: this.progress,

      onCameraToggle:
        () => this.toggleCameraMode(),

      onPhoto:
        () => this.takePhoto(),

      onColor:
        color => this.rocket.setPaint(color),

      onSkin:
        skin => this.rocket.setLivery(skin),

      onPractice: () => {

        this.afterTrainingMission = null;

        this.startLaunchForMission('training_flight');
      },

      onTrainingContinue:
        () => this.finishTrainingFlow(true),

      onResume:
        () => this.resumeFlight(),

      onRestart:
        () => this.restartMission(),

      onRetryMeteor:
        () => this.retryMeteorChallenge(),

      onChallengeAction: (action) => {

        if (this.state !== GAME_STATE.FLYING) return;

        if (action === 'hint') {

          this.challenges.hint();

        } else if (action === 'left') {

          this.challenges.rotateRelay(-1);

        } else if (action === 'right') {

          this.challenges.rotateRelay(1);

        } else if (action === 'link') {

          this.challenges.linkRelay();

        } else if (action.startsWith('sample:')) {

          this.challenges.classifySample(
            action.slice(7)
          );

        } else if (
          action === 'skip-training' &&
          this.activeMission?.kind === 'training'
        ) {

          this.finishTrainingFlow(false);

          return;
        }

        this.hud.updateChallengeHUD(
          this.challenges.view()
        );
      },

      onScienceMission: (id) => {
        this.scienceSession = startScienceMission(this,id,() => {
          this.scienceSession = null;
          this.hud.selectMissionCategory('science');
          this.hud.missionModalEl.querySelector('#tab-science').focus();
        });
      },
      onSelectMission:
        id => this.startLaunchForMission(id),

      onNextMission:
        () => this.startNextMission(),

      onExitExplore:
        () => this.exitToSolarSystem(),

      onPauseClick:
        () => this.togglePause(),

      onOpenSettings:
        () => this.controls.openSettingsModal(),
    });

    this.hud.root.append(this.controls.settingsModal);

    this.launchSeq = new LaunchSequence(this.scene, this.camera, this.rocket, this.audio);
    this.departureTime = 0;
    this.departurePower = 0;

    // ==============================================
    // FLIGHT PHYSICS
    // ==============================================

    this.velocity = new THREE.Vector3();

    this.flightSpeed = 0.0;
    this.requestedThrottle = 0.0;
    this.enginePower = 0.0;
    this.boostPower = 0.0;
    this.cruiseSpeed = 0.0;

    this.maxCruiseSpeed = 12.0;
    this.boostSpeed = 24.0;
    this.brakeSpeed = 0.0;

    this.boostEnergy = 100.0;
    this.maxBoostEnergy = 100.0;
    this.boostDrainRate = 28.0;
    this.boostRechargeRate = 20.0;

    this.isBoosting = false;

    // ==============================================
    // ANGULAR VELOCITIES
    // ==============================================

    this.pitchRate = 0;
    this.yawRate = 0;
    this.rollRate = 0;
    this.visualBank = 0;

    this.maxTurnRate = 1.85;
    this.maxRollRate = 2.2;

    // ==============================================
    // CAMERA VECTORS
    // ==============================================

    this.camTargetPos = new THREE.Vector3();
    this.camCurrentPos = new THREE.Vector3();
    this.camLookTarget = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);

    this.tempV1 = new THREE.Vector3();
    this.tempV2 = new THREE.Vector3();
    this.tempV3 = new THREE.Vector3();

    this.navScreenVec = new THREE.Vector3();

    this.savedCamPos = new THREE.Vector3();
    this.savedControlsTarget = new THREE.Vector3();

    this.activeMission = null;

    // ==============================================
    // SPACE WARP PARTICLES
    // ==============================================

    this.#buildWarpParticles();

    // ==============================================
    // FREE LOOK CAMERA
    // ==============================================

    this.freeLookYaw = 0.0;
    this.freeLookPitch = 0.0;

    this.targetFreeLookYaw = 0.0;
    this.targetFreeLookPitch = 0.0;

    this.isFreeLooking = false;

    this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.flightCamera = new FlightCamera(this);
    this.escape = new EmergencyEscape();
    this.flightView = new FlightView(this);
    this.appliedCamera = this.controls.settings.camera;
    this.appliedDistance = this.controls.settings.distance;
    this.audio.configure(this.controls.settings);
    const click = event => {
      if (event.target.closest('button, [data-control="speed"], [data-control="brake"]')) {
        this.audio.playBeep(540, .045, 'click');
      }
    };
    for (const root of [this.hud.root, this.controls.root]) {
      root.addEventListener('pointerdown', click, {signal: this.controls.abort.signal});
    }

    // ==============================================
    // DASHBOARD OVERLAY SECURITY
    // ==============================================

    this.onDashboardOverlay = event => {

      if (
        !isTrustedDashboardEvent(event) ||
        event.data?.type !== 'pjmc:overlay-state' ||
        event.data.reason !== 'ranking' ||
        typeof event.data.open !== 'boolean'
      ) return;

      this.setOverlayPause(
        'ranking',
        event.data.open
      );
    };

    this.onVisibilityChange = () => {

      if (document.hidden) {

        this.pauseFlight();
      }
    };

    this.retryPending = () => {
      if (this.progress.student && Object.keys(this.progress.data.pending).length) this.progress.syncOnline();
    };
    window.addEventListener('online', this.retryPending);
    this.onWindowBlur = () => {
      this.scienceSession?.pause();

      this.pauseFlight();
    };

    window.addEventListener(
      'message',
      this.onDashboardOverlay
    );

    window.addEventListener(
      'blur',
      this.onWindowBlur
    );

    document.addEventListener(
      'visibilitychange',
      this.onVisibilityChange
    );

    announceFlightReady();
  }

  // ================================================
  // BUILD SPACE WARP PARTICLES
  // ================================================

  #buildWarpParticles() {

    const count = 180;

    const geometry = new THREE.BufferGeometry();

    const positions =
      new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {

      positions[i * 3 + 0] =
        (Math.random() - 0.5) * 60;

      positions[i * 3 + 1] =
        (Math.random() - 0.5) * 40;

      positions[i * 3 + 2] =
        (Math.random() - 0.5) * 80;
    }

    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3)
    );

    const material = new THREE.PointsMaterial({

      color: 0x66e5ff,

      size: 2,

      sizeAttenuation: false,

      transparent: true,

      opacity: 0.22,

      blending: THREE.AdditiveBlending,

      depthWrite: false,
    });

    material.onBeforeCompile = shader => {

      shader.fragmentShader =
        shader.fragmentShader.replace(

          '#include <map_particle_fragment>',

          `#include <map_particle_fragment>
          float particleRadius = length(gl_PointCoord - vec2(0.5));
          if (particleRadius >= 0.5) discard;
          diffuseColor.a *= 1.0 - smoothstep(0.12, 0.5, particleRadius);`
        );
    };

    material.customProgramCacheKey =
      () => 'soft-flight-particles-v1';

    this.warpPoints = new THREE.Points(
      geometry,
      material
    );

    this.warpPoints.frustumCulled = false;

    this.warpPoints.visible = false;

    this.scene.add(this.warpPoints);
  }

  // ================================================
  // UPDATE WARP PARTICLES
  // ================================================

  updateWarpParticles(dt) {

    if (
      !this.warpPoints ||
      !this.warpPoints.visible
    ) return;

    if (
      this.flightSpeed < 0.2 &&
      !this.isBoosting
    ) {

      this.warpPoints.material.opacity = 0.0;

      return;
    }

    const posAttr =
      this.warpPoints.geometry.attributes.position;

    const posArr = posAttr.array;

    const rocketPos = this.rocket.position;

    const forward =
      this.rocket.getForwardVector(this.tempV1);

    const speed =
      this.flightSpeed *
      (this.isBoosting ? 2.4 : 1.2);

    const step = speed * dt;

    for (
      let i = 0;
      i < posArr.length;
      i += 3
    ) {

      posArr[i] -= forward.x * step;

      posArr[i + 1] -= forward.y * step;

      posArr[i + 2] -= forward.z * step;

      const dx =
        posArr[i] - rocketPos.x;

      const dy =
        posArr[i + 1] - rocketPos.y;

      const dz =
        posArr[i + 2] - rocketPos.z;

      const dotFwd =
        dx * forward.x +
        dy * forward.y +
        dz * forward.z;

      const dist = Math.hypot(dx, dy, dz);

      if (dotFwd < -25 || dist > 50) {

        posArr[i] =
          rocketPos.x +
          forward.x * (32 + Math.random() * 20) +
          (Math.random() - 0.5) * 28;

        posArr[i + 1] =
          rocketPos.y +
          forward.y * (32 + Math.random() * 20) +
          (Math.random() - 0.5) * 20;

        posArr[i + 2] =
          rocketPos.z +
          forward.z * (32 + Math.random() * 20) +
          (Math.random() - 0.5) * 28;
      }
    }

    posAttr.needsUpdate = true;

    this.warpPoints.material.opacity =
      this.isBoosting
        ? 0.32
        : Math.min(
            0.22,
            (this.flightSpeed / this.maxCruiseSpeed) * 0.22
          );

    this.warpPoints.material.size =
      this.isBoosting ? 3 : 2;
  }

  // ================================================
  // OPEN MISSION MENU
  // ================================================

  openMenu() {

    this.audio.init();

    if (this.state !== GAME_STATE.INACTIVE) {

      this.drone.recall();

      this.hud.updateDrone(
        this.drone,
        this.camera
      );

      this.state = GAME_STATE.MENU;

      this.controls.hide();

      this.audio.stopEngine();

      this.audio.stopBoost();

      this.hud.hideTrainingComplete();

      this.hud.hidePauseModal();

      this.hud.openMissionModal();

      return;
    }

    this.savedCameraUp.copy(
      this.camera.up
    );

    this.savedCamPos.copy(
      this.camera.position
    );

    this.savedControlsTarget.copy(
      this.orbitControls.target
    );

    this.orbitControls.enabled = false;

    this.state = GAME_STATE.MENU;

    this.hud.openMissionModal();
  }

  // ================================================
  // START MISSION
  // ================================================

  startLaunchForMission(missionId) {

    const missionIndex = MISSIONS.findIndex(
      m => m.id === missionId
    );

    if (
      missionIndex < 0 ||
      !this.progress.unlocked(missionIndex)
    ) return;

    if (
      this.pauseBlocks.has('ranking')
    ) return;

    this.closeAndroidBackDialog();

    this.controls.closeSettingsModal();

    this.hud.hideTrainingComplete();

    this.hud.hidePauseModal();

    this.solarHeat = 0;
    this.escape?.reset();
    this.flightView?.reset();

    this.drone.reset();

    this.classicRetryCount = 0;

    this.classicDamageTaken = 0;

    this.boostEnergy = this.maxBoostEnergy;

    this.meteors.reset(missionIndex);

    this.pendingMissionSuccess = null;

    this.hud.hideMeteorFailure();

    this.hud.hideVictoryModal();

    this.challenges.clear();

    this.activeMission =
      this.missions.startMission(missionId);

    this.rocket.setPaint(
      this.progress.data.color
    );

    if (this.progress.skin) {

      this.rocket.setLivery(
        this.progress.skin
      );
    }

    this.hud.closeMissionModal();

    disposeModel(this.moonFlag);
    this.moonFlag = null;
    this.createRover();

    if (missionId === 'mission_01') {
      const immediate = this.seenLaunch ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.seenLaunch = true;
      this.state = GAME_STATE.LAUNCHING;
      this.audio.setLaunching?.(true);
      this.controls.hide();
      this.hud.hide();
      this.setCockpitMode(false);
      this.rocket.setVisualBank(0);
      if (this.warpPoints) this.warpPoints.visible = false;
      this.camera.near = .12;
      this.camera.updateProjectionMatrix();
      this.launchSeq.start({
        earth: this.missions.getPlanetWorldPos('earth', new THREE.Vector3()),
        radius: this.planetRegistry.get('earth').body.radiusWorld,
        moon: this.missions.getPlanetWorldPos('moon', new THREE.Vector3()),
        missions: this.missions,
        cruiseSpeed: this.maxCruiseSpeed,
        immediate,
        onFlight: departure => this.startSpaceFlight(null, null, departure),
      });
      return;
    }

    // Other missions keep their existing safe starts and challenge layouts.

    const start =
      safeAboveSystem(this.planetRegistry);

    const target =
      this.missions.getPlanetWorldPos(
        this.activeMission.target,
        new THREE.Vector3()
      );

    const radius =
      this.planetRegistry.get(
        this.activeMission.target
      )?.body?.radiusWorld || 2;

    target.y += radius + 4;

    if (Boolean(this.activeMission.kind)) {

      target.copy(
        this.challenges.start(
          this.activeMission,
          start
        )
      );
    }

    this.rocket.teleport(start, target);
    this.startSpaceFlight(start, this.rocket.quaternion.clone());
  }

  // ================================================
  // START SPACE FLIGHT
  // ================================================

  startSpaceFlight(startPos, startRot, departure = null) {
    this.state = GAME_STATE.FLYING;
    this.audio.setLaunching?.(false);
    this.flightCamera?.reset(!!departure);
    this.camera.near = .12;
    this.camera.updateProjectionMatrix();
    if (!departure) {
      this.launchSeq.stop();
      this.rocket.position.copy(startPos);
      if (startRot?.isQuaternion) this.rocket.quaternion.copy(startRot);
      else if (startRot?.isEuler) this.rocket.rotation.copy(startRot);
    }
    this.rocket.setVisible(true);

    // Inherit the end of powered flight. No second placement or reset frame.
    this.flightSpeed = departure?.speed ?? 0;
    this.departureTime = departure ? 1.5 : 0;
    this.enginePower = this.flightSpeed / this.maxCruiseSpeed;
    this.departurePower = this.enginePower;
    this.requestedThrottle = this.enginePower;
    this.boostPower = 0.0;

    this.isBoosting = false;

    this.pitchRate = 0;

    this.yawRate = 0;

    this.rollRate = 0;

    this.visualBank = 0;

    this.rocket.setVisualBank(0);
    if (departure) {
      this.velocity.copy(departure.forward).multiplyScalar(this.flightSpeed);
    } else {
      this.velocity.set(0, 0, 0);
      this.rocket.update(.016,0,0,false);
      this.audio.playEngineThrottle(0,false);
    }

    this.freeLookYaw = 0.0;

    this.freeLookPitch = 0.0;

    this.targetFreeLookYaw = 0.0;

    this.targetFreeLookPitch = 0.0;

    this.isFreeLooking = false;

    if (departure) {
      // Keep the camera's world position and rotation; seed the existing
      // follow smoothers with the exact last cinematic frame.
      this.camCurrentPos.copy(this.camera.position);
      this.camLookTarget.copy(departure.aim);
      this.camUp.copy(this.camera.up);
    } else {
      this.camera.position.copy(this.rocket.position).add(
        this.chaseOffset().applyQuaternion(this.rocket.quaternion)
      );
      this.camCurrentPos.copy(this.camera.position);
      this.camLookTarget.copy(this.rocket.position).add(
        chaseTarget().applyQuaternion(this.rocket.quaternion)
      );
      this.camUp.copy(this.rocket.getUpVector(this.tempV2));
      this.camera.up.copy(this.camUp);
      this.camera.lookAt(this.camLookTarget);
    }

    this.controls.disable();

    this.controls.show();

    this.safePosition.copy(
      this.rocket.position
    );

    this.safeRotation.copy(
      this.rocket.quaternion
    );

    this.safeSampleTimer = 0;

    if (this.activeMission.kind) {

      this.challenges.frame = {

        position:
          this.rocket.position.clone(),

        quaternion:
          this.rocket.quaternion.clone(),
      };

      this.challenges.saveCheckpoint();
    }

    if (!departure) this.missions.prepareRoute(

      this.rocket.position,

      this.rocket.getForwardVector(
        new THREE.Vector3()
      )
    );

    this.hud.show();

    this.hud.updateHull(100, 0);

    this.hud.updateDrone(
      this.drone,
      this.camera
    );

    this.hud.updateChallengeHUD(
      this.challenges.view()
    );

    this.setCockpitMode(this.controls.settings?.camera === 'cockpit');
    if (departure) {
      this.updateHUDAndNav(0, this.meteors, this.getSolarExposure());
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const element of [this.controls.root, this.hud.telemetryEl, this.hud.navArrowEl]) {
          element.animate?.([{opacity:0},{opacity:1}], {duration:550, easing:'ease-out'});
        }
      }
    }

    if (this.warpPoints) {
      this.warpPoints.material.opacity = 0;

      this.warpPoints.visible = true;
    }
  }

  // ================================================
  // RETRY FROM CHECKPOINT
  // ================================================

  retryMeteorChallenge() {

    if (
      this.state !== GAME_STATE.WRECKED ||
      this.pauseBlocks.size ||
      this.androidBackDialog
    ) return;

    this.solarHeat = 0;
    this.escape?.reset();
    this.flightView?.reset();

    if (this.activeMission?.kind) {

      const checkpoint =
        this.challenges.restoreCheckpoint();

      if (!checkpoint) return;

      this.rocket.position.copy(

        recoverOutsideBodies(
          checkpoint.position,
          this.planetRegistry
        )
      );

      this.rocket.quaternion.copy(
        checkpoint.quaternion
      );

      this.challenges.resetMotion(
        this.rocket.position
      );

    } else {

      this.classicRetryCount++;

      this.classicDamageTaken +=
        this.meteors.damageTaken;

      const level =
        this.meteors.level;

      const resumeShower =
        this.meteors.phase !== 'idle';

      this.meteors.reset(level);

      if (resumeShower) {

        this.meteors.begin();
      }

      this.rocket.position.copy(

        recoverOutsideBodies(
          this.safePosition,
          this.planetRegistry
        )
      );

      this.rocket.quaternion.copy(
        this.safeRotation
      );

      this.missions.previousRocketPos =
        this.rocket.position.clone();
    }

    this.safePosition.copy(
      this.rocket.position
    );

    this.safeRotation.copy(
      this.rocket.quaternion
    );

    this.resetFlightMotion();

    this.camCurrentPos.copy(
      this.rocket.position
    ).add(

      new THREE.Vector3(
        0,
        .85,
        -3.2
      ).applyQuaternion(
        this.rocket.quaternion
      )
    );

    this.hud.hideMeteorFailure();

    this.state = GAME_STATE.PAUSED;

    this.resumeFlight();
  }

  // ================================================
  // RESET FLIGHT MOTION
  // ================================================

  resetFlightMotion() {
    this.departureTime = 0;

    this.flightSpeed = 0;

    this.velocity.set(0, 0, 0);

    this.enginePower = 0;

    this.boostPower = 0;

    this.requestedThrottle = 0;

    this.isBoosting = false;

    this.pitchRate = 0;

    this.yawRate = 0;

    this.rollRate = 0;

    this.visualBank = 0;

    this.rocket.setVisualBank(0);

    this.controls.disable();

    this.targetFreeLookYaw = 0;

    this.targetFreeLookPitch = 0;

    this.isFreeLooking = false;
  }

  // ================================================
  // RESUME FLIGHT
  // ================================================

  resumeFlight() {

    if (
      this.state !== GAME_STATE.PAUSED ||
      this.pauseBlocks.size ||
      this.androidBackDialog
    ) return;

    this.state = GAME_STATE.FLYING;

    this.hud.hidePauseModal();

    this.controls.show();

    this.audio.playEngineThrottle(
      this.enginePower,
      this.isBoosting
    );
  }

  // ================================================
  // PAUSE FLIGHT
  // ================================================

  pauseFlight() {

    if (
      this.state !== GAME_STATE.FLYING
    ) return;

    this.state = GAME_STATE.PAUSED;

    this.isBoosting = false;

    this.boostPower = 0;

    this.isFreeLooking = false;

    this.flightCamera?.cancel();
    this.flightView?.suspend();

    this.hud.showPauseModal();

    this.controls.hide();

    this.audio.stopEngine();

    this.audio.stopBoost();

    this.rocket.update(
      .016,
      0,
      0,
      false
    );
  }

  // ================================================
  // EXTERNAL OVERLAY PAUSE
  // ================================================

  setOverlayPause(reason, open) {

    if (open) {

      this.pauseBlocks.add(reason);

      this.pauseFlight();

    } else {

      this.pauseBlocks.delete(reason);
    }

    this.hud.setPauseBlocked(
      this.pauseBlocks.size > 0
    );
  }

  // ================================================
  // NORMAL PAUSE BUTTON
  // ================================================

  togglePause() {
    if (this.state === GAME_STATE.LAUNCHING) { this.launchSeq.skip(); return; }

    if (this.androidBackDialog) {

      this.closeAndroidBackDialog();

      return;
    }

    if (
      this.controls.settingsModal.style.display === 'flex'
    ) {

      this.controls.centre.back();

      return;
    }

    if (
      this.hud.diaryModal.style.display === 'flex'
    ) {

      if (this.hud.closeDiary) this.hud.closeDiary();
      else this.hud.diaryModal.style.display = 'none';

      return;
    }

    if (this.state === GAME_STATE.FLYING) {

      this.pauseFlight();

    } else if (this.state === GAME_STATE.PAUSED) {

      this.resumeFlight();
    }
  }

  // ================================================
  // NEW: ANDROID MANUAL BACK HANDLER
  // ================================================

  handleAndroidBack() {
    if (this.scienceSession) {
      this.scienceSession.close();
      return true;
    }

    // Main Solar System will handle its own Back.

    if (
      this.state === GAME_STATE.INACTIVE
    ) {

      return false;
    }

    // Close existing mission confirmation first.

    if (this.androidBackDialog) {

      this.closeAndroidBackDialog();

      return true;
    }

    // Never resume while PHP ranking is open.

    if (
      this.pauseBlocks.has('ranking')
    ) {

      return true;
    }

    // ==============================================
    // FLIGHT SETTINGS
    // ==============================================

    if (
      this.controls.settingsModal &&
      this.controls.settingsModal.style.display === 'flex'
    ) {

      this.controls.centre.back();

      return true;
    }

    // ==============================================
    // SPACE DIARY
    // ==============================================

    if (
      this.hud.diaryModal &&
      this.hud.diaryModal.style.display === 'flex'
    ) {

      if (this.hud.closeDiary) this.hud.closeDiary();
      else this.hud.diaryModal.style.display = 'none';

      return true;
    }

    // ==============================================
    // GAME SCREEN BACK HANDLING
    // ==============================================

    switch (this.state) {

      // Mission Menu -> Main Solar System

      case GAME_STATE.MENU:

        this.exitToSolarSystem();

        return true;

      // Running Mission -> Pause

      case GAME_STATE.FLYING:

        this.pauseFlight();

        return true;

      // Pause Screen -> Resume

      case GAME_STATE.PAUSED:

        if (this.pauseBlocks.size === 0) {

          this.resumeFlight();
        }

        return true;

      // Failed Mission -> Confirmation

      case GAME_STATE.WRECKED:

        this.showAndroidBackDialog('failed');

        return true;

      // Completed Mission

      case GAME_STATE.VICTORY:

        if (
          this.activeMission?.kind === 'training' ||
          this.hud.trainingModal?.style.display === 'flex'
        ) {

          this.returnToMissionMenu();

          return true;
        }

        // Do not discard the learning question
        // without explicit confirmation.

        if (
          this.activeMission &&
          !this.progress.data.badges[
            this.activeMission.id
          ]
        ) {

          this.showAndroidBackDialog('question');

          return true;
        }

        this.returnToMissionMenu();

        return true;

      // Protect cinematic launch state.

      case GAME_STATE.LAUNCHING:
        this.launchSeq.skip();
        return true;

      default:

        return true;
    }
  }

  // ================================================
  // BACK DIALOG LANGUAGE
  // ================================================

  androidBackText(reason) {

    let lang = 'en';

    try {

      const selected =
        localStorage.getItem('pjmc_language') ||
        localStorage.getItem('studentLoginLanguage');

      if (
        ['hi', 'mai', 'en'].includes(selected)
      ) {

        lang = selected;

      } else {

        const languageButton =
          document.querySelector('.language-btn');

        if (
          languageButton?.textContent.trim() === 'English'
        ) {

          lang = 'hi';

        } else {

          lang = document.documentElement.lang || 'en';
        }
      }

    } catch (_) {

      lang = document.documentElement.lang || 'en';
    }

    const question =
      reason === 'question';

    const translations = {

      en: {

        title: question
          ? 'Leave the question?'
          : 'Leave this mission?',

        description: question
          ? 'Answer the learning question to earn your mission stars. You can stay here and complete it.'
          : 'You can still retry from your checkpoint. Leaving will end your current attempt. Previously saved stars remain safe.',

        stay: 'Stay Here',

        leave: 'Leave Mission',
      },

      hi: {

        title: question
          ? 'प्रश्न छोड़ना चाहते हैं?'
          : 'मिशन छोड़ना चाहते हैं?',

        description: question
          ? 'मिशन के Stars पाने के लिए प्रश्न का सही उत्तर दें। आप यहीं रहकर इसे पूरा कर सकते हैं।'
          : 'आप Checkpoint से फिर कोशिश कर सकते हैं। छोड़ने पर वर्तमान प्रयास समाप्त हो जाएगा। पहले से सेव Stars सुरक्षित रहेंगे।',

        stay: 'यहीं रहें',

        leave: 'मिशन छोड़ें',
      },

      mai: {

        title: question
          ? 'प्रश्न छोड़य चाहैत छी?'
          : 'मिशन छोड़य चाहैत छी?',

        description: question
          ? 'मिशनक Stars प्राप्त करबाक लेल सही उत्तर दिअ। अहाँ एतहि रहि एकरा पूरा क सकैत छी।'
          : 'Checkpoint सँ फेर प्रयास क सकैत छी। छोड़ला पर वर्तमान प्रयास समाप्त भऽ जाएत। पहिने सँ सेव Stars सुरक्षित रहत।',

        stay: 'एतहि रहू',

        leave: 'मिशन छोड़ू',
      },
    };

    return translations[lang] || translations.en;
  }

  // ================================================
  // PREMIUM GLASS MISSION EXIT CONFIRMATION
  // ================================================

  showAndroidBackDialog(reason) {

    if (this.androidBackDialog) {

      return;
    }

    const text =
      this.androidBackText(reason);

    const originalState =
      this.state;

    this.androidBackPreviousFocus =
      document.activeElement;

    this.androidBackPreviousInert =
      this.hud.root.inert;

    // ==============================================
    // GLASS OVERLAY
    // ==============================================

    const overlay =
      document.createElement('div');

    overlay.className =
      'pjmc-modal pjmc-android-back-confirmation';

    overlay.setAttribute(
      'role',
      'dialog'
    );

    overlay.setAttribute(
      'aria-modal',
      'true'
    );

    overlay.setAttribute(
      'aria-labelledby',
      'pjmc-back-confirm-title'
    );

    overlay.setAttribute(
      'aria-describedby',
      'pjmc-back-confirm-description'
    );

    overlay.style.cssText = `
      position:fixed;
      inset:0;
      z-index:2147483000;
      display:flex;
      align-items:center;
      justify-content:center;
      padding:20px;
      box-sizing:border-box;
      background:rgba(5,10,20,.40);
      backdrop-filter:blur(12px);
      -webkit-backdrop-filter:blur(12px);
      pointer-events:auto;
      overflow:auto;
    `;

    // ==============================================
    // GLASS CARD
    // ==============================================

    const card =
      document.createElement('div');

    card.className =
      'pjmc-modal-window small';

    card.style.cssText = `
      position:relative;
      width:min(410px,100%);
      max-height:calc(100dvh - 40px);
      overflow:auto;
      padding:28px 22px 22px;
      box-sizing:border-box;
      border-radius:28px;
      border:1px solid rgba(153,185,235,.30);
      background:linear-gradient(
        145deg,
        rgba(30,46,72,.97),
        rgba(10,19,35,.97)
      );
      box-shadow:
        inset 0 1px 1px rgba(255,255,255,.13),
        0 24px 70px rgba(0,0,0,.45);
      color:#f0f5ff;
      text-align:center;
    `;

    // ==============================================
    // PREMIUM ROCKET ICON
    // ==============================================

    const badge =
      document.createElement('div');

    badge.style.cssText = `
      width:76px;
      height:76px;
      margin:0 auto 18px;
      display:grid;
      place-items:center;
      border-radius:50%;
      border:1px solid #7198d064;
      background:radial-gradient(
        circle at 30% 20%,
        #426797,
        #192c49
      );
      box-shadow:
        inset 0 1px 3px #ffffff30,
        0 10px 22px #00000040;
    `;

    badge.innerHTML = `
      <svg
        viewBox="0 0 64 64"
        width="43"
        height="43"
        fill="none"
        aria-hidden="true">

        <path
          d="M32 5 C45 17 47 32 39 46
             H25 C17 32 19 17 32 5Z"
          fill="#dbe9fc"/>

        <circle
          cx="32"
          cy="24"
          r="6"
          fill="#5688c5"/>

        <path
          d="M23 34 L12 50 L25 46
             M41 34 L52 50 L39 46"
          fill="#81a9df"/>

        <path
          d="M27 49 L32 61 L37 49Z"
          fill="#f5c17a"/>
      </svg>
    `;

    // ==============================================
    // BRAND LABEL
    // ==============================================

    const brand =
      document.createElement('div');

    brand.textContent =
      'PJMC · MISSION CONTROL';

    brand.style.cssText = `
      color:#9db5d6;
      font-size:10px;
      font-weight:700;
      letter-spacing:2px;
      margin-bottom:12px;
    `;

    // ==============================================
    // DIALOG TITLE
    // ==============================================

    const title =
      document.createElement('h2');

    title.id =
      'pjmc-back-confirm-title';

    title.textContent =
      text.title;

    title.style.cssText = `
      color:#ffffff;
      font-size:22px;
      line-height:1.4;
      font-weight:650;
      margin:0 0 12px;
    `;

    // ==============================================
    // DIALOG DESCRIPTION
    // ==============================================

    const description =
      document.createElement('p');

    description.id =
      'pjmc-back-confirm-description';

    description.textContent =
      text.description;

    description.style.cssText = `
      color:#b9c9de;
      font-size:14px;
      line-height:1.65;
      margin:0;
    `;

    // ==============================================
    // BUTTON ROW
    // ==============================================

    const buttons =
      document.createElement('div');

    buttons.style.cssText = `
      display:grid;
      grid-template-columns:1fr 1fr;
      gap:10px;
      margin-top:24px;
    `;

    function createButton(label, primary) {

      const button =
        document.createElement('button');

      button.type = 'button';

      button.textContent = label;

      button.style.cssText = `
        display:block;
        min-height:52px;
        padding:10px 8px;
        border-radius:15px;
        border:1px solid rgba(160,187,230,.30);
        font:600 14px system-ui,sans-serif;
        color:#f0f5ff;
        cursor:pointer;
        background:${primary
          ? 'linear-gradient(145deg,#4773bd,#304f8c)'
          : 'linear-gradient(145deg,#30425e,#192a42)'};
        box-shadow:
          inset 0 1px 1px rgba(255,255,255,.12),
          0 4px 12px rgba(0,0,0,.15);
      `;

      return button;
    }

    const stayButton =
      createButton(text.stay, false);

    const leaveButton =
      createButton(text.leave, true);

    // ==============================================
    // STAY HERE
    // ==============================================

    stayButton.addEventListener(
      'click',
      () => {

        this.closeAndroidBackDialog();
      }
    );

    // ==============================================
    // LEAVE MISSION
    // ==============================================

    leaveButton.addEventListener(
      'click',
      () => {

        this.closeAndroidBackDialog();

        if (
          this.state !== originalState ||
          this.pauseBlocks.has('ranking')
        ) {

          return;
        }

        this.returnToMissionMenu();
      }
    );

    // ==============================================
    // KEYBOARD BACK AND ACCESSIBILITY
    // ==============================================

    overlay.addEventListener(
      'keydown',
      event => {

        if (event.key === 'Escape') {

          event.preventDefault();

          event.stopPropagation();

          this.closeAndroidBackDialog();

          return;
        }

        if (event.key === 'Tab') {

          if (
            event.shiftKey &&
            document.activeElement === stayButton
          ) {

            event.preventDefault();

            leaveButton.focus();

          } else if (
            !event.shiftKey &&
            document.activeElement === leaveButton
          ) {

            event.preventDefault();

            stayButton.focus();
          }
        }
      }
    );

    buttons.append(
      stayButton,
      leaveButton
    );

    card.append(
      badge,
      brand,
      title,
      description,
      buttons
    );

    overlay.append(card);

    this.androidBackDialog = overlay;

    this.hud.root.inert = true;

    document.body.append(overlay);

    stayButton.focus();

    // ==============================================
    // POPUP ANIMATION
    // ==============================================

    if (
      typeof card.animate === 'function' &&
      !window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches
    ) {

      card.animate(

        [
          {
            opacity: 0,
            transform: 'translateY(12px) scale(.96)'
          },
          {
            opacity: 1,
            transform: 'translateY(0) scale(1)'
          }
        ],

        {
          duration: 200,
          easing: 'cubic-bezier(.2,.75,.25,1)'
        }
      );
    }
  }

  // ================================================
  // CLOSE MISSION EXIT CONFIRMATION
  // ================================================

  closeAndroidBackDialog() {

    if (!this.androidBackDialog) {

      return;
    }

    this.androidBackDialog.remove();

    this.androidBackDialog = null;

    this.hud.root.inert =
      this.androidBackPreviousInert;

    const previous =
      this.androidBackPreviousFocus;

    this.androidBackPreviousFocus = null;

    this.androidBackPreviousInert = false;

    if (
      previous &&
      previous.isConnected &&
      typeof previous.focus === 'function'
    ) {

      previous.focus();
    }
  }

  // ================================================
  // RETURN TO MISSION MENU
  // ================================================

  returnToMissionMenu() {

    if (
      this.state === GAME_STATE.INACTIVE
    ) {

      return false;
    }

    if (
      this.pauseBlocks.has('ranking')
    ) {

      return false;
    }

    this.closeAndroidBackDialog();

    this.controls.closeSettingsModal();

    // Reuse game cleanup without invoking
    // the main.js Solar System exit wrapper.

    this.resetExploreSession();

    this.activeMission = null;

    this.openMenu();

    return true;
  }

  // ================================================
  // TRAINING COMPLETE
  // ================================================

  handleTrainingComplete() {

    this.state = GAME_STATE.VICTORY;

    this.progress.finishTraining(true);

    this.resetFlightMotion();

    this.controls.hide();

    this.audio.stopEngine();

    this.audio.stopBoost();

    this.rocket.update(0, 0);

    this.hud.updateChallengeHUD({
      visible: false
    });

    this.hud.showTrainingComplete(
      Boolean(this.afterTrainingMission)
    );
  }

  finishTrainingFlow(completed) {

    this.progress.finishTraining(completed);

    this.hud.hideTrainingComplete();

    this.challenges.clear();

    const next =
      this.afterTrainingMission;

    this.afterTrainingMission = null;

    if (next) {

      this.startLaunchForMission(next);

    } else {

      this.openMenu();
    }
  }

  // ================================================
  // RESTART MISSION
  // ================================================

  restartMission() {

    this.closeAndroidBackDialog();

    this.hud.hidePauseModal();

    this.isBoosting = false;

    this.boostPower = 0.0;

    this.enginePower = 0.0;

    this.requestedThrottle = 0.0;

    this.audio.stopEngine();

    this.audio.stopBoost();

    if (this.activeMission) {

      this.startLaunchForMission(
        this.activeMission.id
      );

    } else {

      this.startLaunchForMission(
        'mission_01'
      );
    }
  }

  // ================================================
  // NEXT MISSION
  // ================================================

  startNextMission() {

    if (!this.activeMission) return;

    this.closeAndroidBackDialog();

    this.isBoosting = false;

    this.boostPower = 0.0;

    this.enginePower = 0.0;

    this.requestedThrottle = 0.0;

    this.audio.stopEngine();

    this.audio.stopBoost();

    const playable =
      MISSIONS.filter(
        m => m.kind !== 'training'
      );

    const curIdx =
      playable.findIndex(
        m => m.id === this.activeMission.id
      );

    this.startLaunchForMission(

      playable[
        (curIdx + 1) % playable.length
      ].id
    );
  }

  // ================================================
  // EXIT TO SOLAR SYSTEM
  // ================================================

  exitToSolarSystem() {

    this.resetExploreSession();
  }

  // ================================================
  // SAFE MISSION SESSION CLEANUP
  // ================================================

  resetExploreSession() {

    this.closeAndroidBackDialog();

    this.state = GAME_STATE.INACTIVE;

    this.afterTrainingMission = null;

    this.drone.recall();

    this.meteors.reset();

    this.challenges.clear();

    this.hud.updateChallengeHUD({
      visible: false
    });

    this.pendingMissionSuccess = null;

    this.hud.hideMeteorFailure();

    this.audio.stopEngine();

    this.audio.stopBoost();

    this.isBoosting = false;

    this.boostPower = 0.0;

    this.enginePower = 0.0;

    this.requestedThrottle = 0.0;

    this.flightSpeed = 0.0;

    this.velocity.set(0, 0, 0);

    this.launchSeq.stop();

    if (this.rover) {

      this.scene.remove(this.rover);
    }

    disposeModel(this.moonFlag);
    this.moonFlag = null;

    this.rocket.update(
      0.016,
      0.0,
      0.0,
      false
    );

    this.rocket.setVisible(false);

    if (this.warpPoints) {

      this.warpPoints.visible = false;
    }

    this.missions.clearCheckpoints();

    this.controls.hide();

    this.hud.hide();

    this.isFreeLooking = false;

    this.flightCamera?.cancel();
    this.flightView?.suspend();

    this.freeLookYaw = 0.0;

    this.freeLookPitch = 0.0;

    this.targetFreeLookYaw = 0.0;

    this.targetFreeLookPitch = 0.0;

    this.camera.up.copy(
      this.savedCameraUp
    );

    this.orbitControls.enabled = true;

    this.camera.position.copy(
      this.savedCamPos
    );

    this.orbitControls.target.copy(
      this.savedControlsTarget
    );

    this.orbitControls.update();
  }

  // ================================================
  // CREATE MARS ROVER
  // ================================================

  createRover() {

    if (this.rover) {

      this.scene.remove(this.rover);

      this.rover.visible = false;
    }

    if (
      this.activeMission.id !== 'mission_02'
    ) return;

    if (!this.rover) {
      this.rover = marsRover();
      this.rover.scale.setScalar(.245);
    }

    const mars =
      this.planetRegistry.get('mars');

    const center =
      mars.surfaceMesh.getWorldPosition(
        new THREE.Vector3()
      );

    const earth =
      this.planetRegistry.get('earth')
        .surfaceMesh.getWorldPosition(
          new THREE.Vector3()
        );

    const normal =
      earth.sub(center).normalize();

    this.rover.position.copy(center)
      .addScaledVector(
        normal,
        mars.body.radiusWorld
      );

    this.rover.quaternion.setFromUnitVectors(

      new THREE.Vector3(0, 1, 0),

      normal
    );

    this.rover.visible = true;

    this.scene.add(this.rover);
  }

  // ================================================
  // SPACE DIARY PHOTO
  // ================================================

  takePhoto() {

    try {

      this.renderer.render(
        this.scene,
        this.camera
      );

      const canvas =
        document.createElement('canvas');

      canvas.width = 480;

      canvas.height = Math.round(

        480 *
        this.renderer.domElement.height /
        this.renderer.domElement.width
      );

      canvas.getContext('2d').drawImage(

        this.renderer.domElement,

        0,

        0,

        canvas.width,

        canvas.height
      );

      signPhoto(canvas, this.progress);
      const names = flightNames[this.activeMission?.id];
      const saved =
        this.progress.addPhoto(

          canvas.toDataURL(
            'image/jpeg',
            0.72
          ),

          names ? word(language(), ...names) : this.activeMission?.title || 'Space'
        );

      this.hud.showTip(

        saved

          ? word(language(),'Photo saved to Space Passport','फ़ोटो अंतरिक्ष पासपोर्ट में सहेजी गई।','फोटो अन्तरिक्ष पासपोर्टमे सुरक्षित भेल।')

          : word(language(),'Could not save photo. Check storage.','फ़ोटो सेव नहीं हुई। स्टोरेज जाँचें।','फोटो सेव नहि भेल। स्टोरेज जाँचू।')
      );

    } catch {

      this.hud.showTip(
        word(language(),'Could not capture photo.','फ़ोटो नहीं ली जा सकी।','फोटो नहि लेल गेल।')
      );
    }
  }

  // ================================================
  // PJMC LUNAR BASE — the landing site faces the final approach.
  // ================================================
  placeMoonFlag() {
    disposeModel(this.moonFlag);
    const moon = this.planetRegistry.get('moon');
    const center = moon.surfaceMesh.getWorldPosition(new THREE.Vector3());
    const normal = this.rocket.position.clone().sub(center).normalize();
    const surface = center.addScaledVector(normal, moon.body.radiusWorld);
    const base = lunarBase(this.progress.data.name);
    this.moonFlag = base;
    base.position.copy(surface);
    base.scale.setScalar(.15);
    base.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
    this.scene.add(base);
    const front = new THREE.Vector3(0,0,1).applyQuaternion(base.quaternion);
    this.rocket.position.copy(surface).addScaledVector(normal,.85).addScaledVector(front,-.65);
    this.camCurrentPos.copy(surface).addScaledVector(normal,.5).addScaledVector(front,1.3);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.up.copy(normal);
    this.camera.lookAt(surface.clone().addScaledVector(normal,.15));
    this.progress.visit('moon');
  }

  // ================================================
  // CAMERA MODE
  // ================================================

  toggleCameraMode() {

    this.setCockpitMode(
      !this.isCockpit
    );
  }

  setCockpitMode(isCockpit) {

    this.flightCamera?.cancel();
    if (this.isCockpit && !isCockpit && this.flightCamera) {
      this.camCurrentPos.copy(this.rocket.position).add(
        this.chaseOffset().setLength(this.flightCamera.distance).applyQuaternion(this.rocket.quaternion)
      );
      this.rocket.getUpVector(this.camUp);
    }
    this.isCockpit = isCockpit;

    this.hud.setCockpitMode(isCockpit);

    this.rocket.setVisible(!isCockpit);
  }

  // ================================================
  // GOLD COLLECTION
  // ================================================

  handleWaypointHit(current, total) {

    this.safePosition.copy(
      this.rocket.position
    );

    this.safeRotation.copy(
      this.rocket.quaternion
    );

    this.safeSampleTimer = 0;

    this.audio.playCheckpointChime(
      current,
      total
    );

    this.hud.showTip(
      `PJMC GOLD +1 • ${current}/${total} collected`
    );
  }

  // ================================================
  // MISSION SUCCESS
  // ================================================

  handleMissionSuccess({
    mission,
    elapsedSeconds
  }) {

    if (mission.kind === 'training') {

      this.handleTrainingComplete();

      return;
    }

    if (
      !mission.kind &&
      !this.meteors.finished
    ) {

      this.pendingMissionSuccess = {
        mission,
        elapsedSeconds
      };

      this.meteors.begin();

      this.hud.showTip(
        'Gold पूरा! Meteor shower से बचकर mission पूरा करें।'
      );

      return;
    }

    this.pendingMissionSuccess = null;

    this.state = GAME_STATE.VICTORY;

    this.audio.stopEngine();

    this.audio.stopBoost();

    this.flightSpeed = 0;

    this.rocket.update(
      0.016,
      0,
      0,
      false
    );

    this.audio.playFanfare();

    this.controls.hide();

    this.hud.updateChallengeHUD({
      visible: false
    });

    if (mission.id === 'mission_01') {

      this.placeMoonFlag();
    }

    if (mission.id === 'mission_04') {

      this.takePhoto();
    }

    const performance =
      mission.kind

        ? this.challenges.performance()

        : {

            seconds: elapsedSeconds,

            damage:
              this.classicDamageTaken +
              this.meteors.damageTaken,

            retries:
              this.classicRetryCount,
          };

    const record =
      this.progress.recordFlight(
        mission.id,
        performance
      );

    this.hud.showVictoryModal(

      mission,

      elapsedSeconds,

      record
    );

    if (
      !mission.kind &&
      performance.damage === 0 &&
      !performance.retries
    ) {

      this.hud.showTip(
        'PERFECT FLIGHT • बिना damage के mission पूरा!'
      );
    }
  }

  // ================================================
  // BOOST STATE
  // ================================================

  handleBoostChange(boosting) {

    if (
      boosting &&
      this.boostEnergy > 10
    ) {

      this.isBoosting = true;

      this.audio.playBoostWhoosh();

    } else {

      this.isBoosting = false;

      this.audio.stopBoost();
    }
  }

  // ================================================
  // MAIN GAME UPDATE LOOP
  // ================================================

  update(dt) {

    if (
      this.state === GAME_STATE.INACTIVE
    ) return;

    if (
      this.state === GAME_STATE.LAUNCHING
    ) {

      this.launchSeq.update(dt);

      return;
    }

    if (
      this.state === GAME_STATE.PAUSED ||
      this.state === GAME_STATE.VICTORY
    ) {

      return;
    }

    if (
      this.state === GAME_STATE.FLYING
    ) {

      this.updateFlightPhysics(dt);

      const hull =
        this.activeMission?.kind

          ? this.challenges

          : this.meteors;

      const exposure =
        this.getSolarExposure();

      const thermal =
        advanceHeat(
          this.solarHeat,
          exposure,
          dt
        );

      this.solarHeat = thermal.heat;
      this.escape?.update(this, dt, exposure, thermal.heat);
      if (this.escape?.active) thermal.damage = 0;

      hull.damageTaken += Math.min(
        hull.health,
        thermal.damage
      );

      hull.health = Math.max(
        0,
        hull.health - thermal.damage
      );

      // ============================================
      // SOLAR HEAT FAILURE
      // ============================================

      if (
        thermal.damage > 0 &&
        hull.health === 0
      ) {

        this.hud.updateHull(
          0,
          thermal.heat
        );

        const reason =
          flightText('failed');

        if (this.activeMission?.kind) {

          this.challenges.fail(reason);
        }

        this.state = GAME_STATE.WRECKED;

        this.resetFlightMotion();

        this.controls.hide();

        this.audio.stopEngine();

        this.audio.stopBoost();

        this.rocket.update(0, 0);

        this.hud.showMeteorFailure({
          reason
        });

        return;
      }

      // ============================================
      // SPECIAL CHALLENGE MISSIONS
      // ============================================

      if (Boolean(this.activeMission?.kind)) {

        this.challenges.update(dt, {

          position:
            this.rocket.position,

          speed:
            this.flightSpeed,

          turnRate:
            Math.hypot(
              this.pitchRate,
              this.yawRate,
              this.rollRate
            ),

          quaternion:
            this.rocket.quaternion,

          input:
            this.controls.getInput(),
        });

        this.hud.updateChallengeHUD(
          this.challenges.view()
        );

        if (
          this.challenges.phase === 'failed'
        ) {

          this.hud.updateHull(
            hull.health,
            this.solarHeat
          );

          this.state = GAME_STATE.WRECKED;

          this.flightSpeed = 0;

          this.velocity.set(0, 0, 0);

          this.requestedThrottle = 0;

          this.controls.hide();

          this.controls.disable();

          this.audio.stopEngine();

          this.audio.stopBoost();

          this.rocket.update(0, 0);

          this.hud.showMeteorFailure({

            reason:
              this.challenges.failureReason,

            retry:
              'Checkpoint से फिर कोशिश करें',

            title:
              'Flight recovery',
          });

          return;
        }

        if (
          this.challenges.phase === 'complete'
        ) {

          this.handleMissionSuccess({

            mission:
              this.activeMission,

            elapsedSeconds:
              this.challenges.elapsedSeconds,
          });

          return;
        }

        this.updateCamera(dt);

        this.updateHUDAndNav(
          dt,
          hull,
          exposure
        );

        return;
      }

      // ============================================
      // CLASSIC MISSIONS
      // ============================================

      this.missions.update(dt, this.rocket.position, this.camera.position);

      if (
        this.state !== GAME_STATE.FLYING
      ) return;

      const progress =
        this.missions.getMissionProgress();

      if (
        progress.total > 0 &&
        progress.current >=
          Math.max(1, progress.total - 2)
      ) {

        this.meteors.begin();
      }

      this.meteors.update(

        dt,

        this.rocket.position,

        this.rocket.getForwardVector(
          new THREE.Vector3()
        )
      );

      this.hud.updateMeteorHUD(
        this.meteors,
        this.camera
      );

      if (
        this.meteors.phase === 'dead'
      ) {

        this.hud.updateHull(
          0,
          this.solarHeat
        );

        this.state = GAME_STATE.WRECKED;

        this.flightSpeed = 0;

        this.velocity.set(0, 0, 0);

        this.requestedThrottle = 0;

        this.controls.hide();

        this.controls.disable();

        this.audio.stopEngine();

        this.audio.stopBoost();

        this.rocket.update(0, 0);

        this.hud.showMeteorFailure();

        return;
      }

      if (
        this.pendingMissionSuccess &&
        this.meteors.finished
      ) {

        this.handleMissionSuccess({

          ...this.pendingMissionSuccess,

          elapsedSeconds:
            this.missions.elapsedSeconds,
        });

        return;
      }

      this.updateCamera(dt);

      if (
        this.meteors.impactTime > 0 &&
        !this.controls.settings?.battery &&
        this.controls.settings?.shake &&
        !window.matchMedia?.(
          '(prefers-reduced-motion: reduce)'
        ).matches
      ) {

        this.camera.position.x +=

          Math.sin(
            this.meteors.impactTime * 60
          ) * .025 * this.controls.settings.shake / 35;
      }

      this.updateHUDAndNav(
        dt,
        hull,
        exposure
      );
    }
  }

  // ================================================
  // SOLAR EXPOSURE
  // ================================================

  getSolarExposure() {

    const center =
      this.sun.getWorldPosition(
        this.tempV2
      );

    return solarExposure(

      this.rocket.position.distanceTo(center) -
        this.sun.radiusWorld,

      this.sun.radiusWorld
    );
  }

  // ================================================
  // ROCKET FLIGHT PHYSICS
  // ================================================

  updateFlightPhysics(dt) {

    const input = this.escape?.active
      ? this.escape.steer(this, dt)
      : this.controls.getInput();

    const previousPosition =
      this.rocket.position.clone();

    // ==============================================
    // BOOST ENERGY
    // ==============================================

    const wantBoost =

      input.boost &&
      this.boostEnergy > 3.0;

    if (wantBoost) {

      this.boostEnergy = Math.max(

        0,

        this.boostEnergy -
          dt * this.boostDrainRate
      );

      if (!this.isBoosting) {

        this.isBoosting = true;

        this.audio.playBoostWhoosh();
      }

      if (this.boostEnergy <= 0.5) {

        this.isBoosting = false;

        this.audio.stopBoost();
      }

    } else {

      this.boostEnergy = Math.min(

        this.maxBoostEnergy,

        this.boostEnergy +
          dt * this.boostRechargeRate
      );

      if (this.isBoosting) {

        this.isBoosting = false;

        this.audio.stopBoost();
      }
    }

    // ==============================================
    // THROTTLE
    // ==============================================

    // Give a new pilot a short moving start. Either pedal takes priority
    // immediately. Releasing it must never bring automatic thrust back.
    if (input.brake || Math.abs(input.thrust) > .02 || input.boost) this.departureTime = 0;
    const hold = THREE.MathUtils.smoothstep(this.departureTime,0,.65);
    this.departureTime = Math.max(0,this.departureTime - dt);
    this.requestedThrottle = input.thrust > .02 ? Math.min(1,input.thrust) :
      hold * this.departurePower;

    this.enginePower = THREE.MathUtils.damp(

      this.enginePower,

      this.requestedThrottle,

      8.5,

      dt
    );

    if (
      this.enginePower < 0.002 &&
      this.requestedThrottle === 0.0
    ) {

      this.enginePower = 0.0;
    }

    const targetBoostPwr =

      this.isBoosting ? 1.0 : 0.0;

    this.boostPower = THREE.MathUtils.damp(

      this.boostPower,

      targetBoostPwr,

      12.0,

      dt
    );

    if (
      this.boostPower < 0.002 &&
      !this.isBoosting
    ) {

      this.boostPower = 0.0;
    }

    // ==============================================
    // SPACECRAFT FORWARD SPEED
    // ==============================================

    let targetSpeed = 0.0;

    if (this.isBoosting) {

      targetSpeed = this.boostSpeed;

    } else if (
      this.requestedThrottle > 0.02
    ) {

      targetSpeed =
        this.requestedThrottle *
        this.maxCruiseSpeed;

    } else if (
      input.thrust < -0.05 ||
      input.brake
    ) {

      targetSpeed = 0.0;
    }

    // Slow down near planets.

    for (
      const entry of this.planetRegistry.values()
    ) {

      const center =
        entry.surfaceMesh.getWorldPosition(
          new THREE.Vector3()
        );

      const radius =
        entry.body?.radiusWorld ||
        entry.surfaceMesh.getWorldScale(
          new THREE.Vector3()
        ).x;

      const clearance =
        this.rocket.position.distanceTo(center) -
        radius;

      targetSpeed = Math.min(

        targetSpeed,

        Math.max(
          1.2,
          clearance * 1.5
        )
      );
    }

    const nextGate =
      new THREE.Vector3();

    const hasTarget =

      Boolean(this.activeMission?.kind)

        ? this.challenges.getNavigationTarget(
            nextGate,
            true
          )

        : this.missions.getActiveWaypointPosition(
            nextGate
          );

    if (hasTarget) {

      targetSpeed = Math.min(

        targetSpeed,

        Math.max(

          1.2,

          this.rocket.position.distanceTo(
            nextGate
          ) * 1.5
        )
      );
    }

    // ==============================================
    // ACCELERATION AND BRAKING
    // ==============================================

    const speedDamp =

      this.isBoosting

        ? 5.0

        : targetSpeed > this.flightSpeed

          ? 3.8

          : (
              input.thrust < -0.05 ||
              input.brake
            )

            ? 5.8

            : 2.2;

    this.flightSpeed = THREE.MathUtils.damp(

      this.flightSpeed,

      targetSpeed,

      speedDamp,

      dt
    );

    if (
      this.flightSpeed < 0.08 &&
      targetSpeed === 0.0
    ) {

      this.flightSpeed = 0.0;
    }

    // ==============================================
    // FLIGHT ROTATION
    // ==============================================

    const targetPitchRate =
      input.pitch * this.maxTurnRate;

    const targetYawRate =
      input.yaw * this.maxTurnRate;

    const targetRollRate =
      input.roll * this.maxRollRate;

    this.pitchRate = THREE.MathUtils.damp(

      this.pitchRate,

      targetPitchRate,

      7.5,

      dt
    );

    this.yawRate = THREE.MathUtils.damp(

      this.yawRate,

      targetYawRate,

      7.5,

      dt
    );

    this.rollRate = THREE.MathUtils.damp(

      this.rollRate,

      targetRollRate,

      8.0,

      dt
    );

    const pitchDelta =
      -this.pitchRate * dt;

    const yawDelta =
      this.yawRate * dt;

    const rollDelta =
      -this.rollRate * dt;

    this.rocket.applyLocalRotation(

      pitchDelta,

      yawDelta,

      rollDelta
    );

    // ==============================================
    // AUTOMATIC VISUAL BANKING
    // ==============================================

    if (this.controls.settings.autoBank) {

      const targetBank =
        -this.yawRate * 0.52;

      this.visualBank =
        THREE.MathUtils.damp(

          this.visualBank,

          targetBank,

          6.0,

          dt
        );

    } else {

      this.visualBank =
        THREE.MathUtils.damp(

          this.visualBank,

          0,

          6.0,

          dt
        );
    }

    this.rocket.setVisualBank(
      this.visualBank
    );

    // ==============================================
    // FORWARD MOVEMENT
    // ==============================================

    if (this.flightSpeed > 0.001) {

      const forward =
        this.rocket.getForwardVector(
          this.tempV1
        );

      this.velocity.copy(forward)
        .multiplyScalar(this.flightSpeed);

      this.rocket.position.addScaledVector(

        this.velocity,

        dt
      );

    } else {

      this.velocity.set(0, 0, 0);
    }

    if (

      this.activeMission?.kind &&

      this.challenges.resolveStructureCollision(

        this.rocket.position,

        previousPosition,

        this.flightSpeed
      )

    ) {

      this.resetFlightMotion();

      this.controls.show();
    }

    this.warpPoints.visible = this.controls.settings.motion && !this.controls.settings.battery;
    this.updateWarpParticles(dt);

    // ==============================================
    // SPACE BOUNDARY
    // ==============================================

    const distFromOrigin =
      this.rocket.position.length();

    if (distFromOrigin > 250) {

      const pull =
        this.tempV2.copy(
          this.rocket.position
        ).normalize().negate();

      this.rocket.position.addScaledVector(

        pull,

        (distFromOrigin - 250) *
          dt * 2.0
      );
    }

    let recovered = false;

    // ==============================================
    // PLANET COLLISION DETECTION
    // ==============================================

    for (
      const [id, entry] of this.planetRegistry
    ) {

      const pPos =
        this.tempV1;

      this.missions.getPlanetWorldPos(
        id,
        pPos
      );

      const dist =
        this.rocket.position.distanceTo(pPos);

      const baseR =
        entry.body?.radiusWorld ||
        entry.surfaceMesh.getWorldScale(
          new THREE.Vector3()
        ).x;

      if (dist < baseR + 1.1 && id !== 'sun') this.progress.visit?.(id);
      const minAltitude =
        baseR + 0.35;

      if (dist < minAltitude) {

        // ==========================================
        // SUN COLLISION AND CORONA
        // ==========================================

        if (id === 'sun' || this.escape?.active) {

          const outward =
            this.tempV3.copy(
              this.rocket.position
            ).sub(pPos);

          if (
            outward.lengthSq() < 1e-12
          ) {

            outward.copy(
              previousPosition
            ).sub(pPos);
          }

          if (
            outward.lengthSq() < 1e-12
          ) {

            outward.set(0, 1, 0);
          }

          this.rocket.position.copy(pPos)
            .addScaledVector(

              outward.normalize(),

              minAltitude
            );

          continue;
        }

        // ==========================================
        // RECOVER SAFE SPACECRAFT POSITION
        // ==========================================

        this.safePosition.copy(

          recoverOutsideBodies(

            this.safePosition,

            this.planetRegistry
          )
        );

        this.rocket.position.copy(
          this.safePosition
        );

        this.rocket.quaternion.copy(
          this.safeRotation
        );

        this.velocity.set(0, 0, 0);

        this.flightSpeed = 0;

        this.missions.previousRocketPos =
          this.safePosition.clone();

        this.controls.input.thrust = 0;

        this.controls.input.accelerate = false;

        this.controls.input.boost = false;

        this.controls.keys.clear();

        this.isBoosting = false;

        this.requestedThrottle = 0;

        this.enginePower = 0;

        this.departureTime = 0;
        recovered = true;

        this.meteors.previousRocket =
          this.rocket.position.clone();

        if (
          Boolean(this.activeMission?.kind)
        ) {

          this.challenges.hit(20);

          this.challenges.resetMotion(
            this.rocket.position
          );

          this.hud.showTip(
            'Planet से टक्कर—safe position पर लौटे। ऊपर health जाँचें।'
          );

        } else {

          this.hud.showTip(
            'आप सुरक्षित हैं। आपका Gold बचा है—दिशा बदलकर आगे बढ़ें।'
          );
        }

        this.camCurrentPos.copy(
          this.safePosition
        ).add(

          new THREE.Vector3(
            0,
            1,
            -3
          ).applyQuaternion(
            this.safeRotation
          )
        );

        break;
      }
    }

    // ==============================================
    // SAFE POSITION SAMPLING
    // ==============================================

    this.safeSampleTimer =

      (this.safeSampleTimer || 0) + dt;

    if (

      !recovered &&

      this.safeSampleTimer >= .25 &&

      this.getSolarExposure() === 0 &&

      clearOfBodies(

        this.rocket.position,

        this.planetRegistry,

        3
      )

    ) {

      this.safePosition.copy(
        this.rocket.position
      );

      this.safeRotation.copy(
        this.rocket.quaternion
      );

      this.safeSampleTimer = 0;
    }

    // ==============================================
    // ROCKET ENGINE ANIMATION
    // ==============================================

    this.rocket.update(

      dt,

      this.enginePower,

      this.boostPower,

      this.isBoosting,
      this.flightSpeed / this.maxCruiseSpeed
    );

    this.audio.playEngineThrottle(

      this.enginePower,

      this.isBoosting
    );
  }

  // ================================================
  // CAMERA CHASE OFFSET
  // ================================================

  chaseOffset() {
    return chaseOffset(this.camera.aspect);
  }

  // ================================================
  // UPDATE CAMERA
  // ================================================

  updateCamera(dt) {

    const returnSpeed =

      this.isFreeLooking ? 18.0 : 4.5;

    this.freeLookYaw = THREE.MathUtils.damp(

      this.freeLookYaw,

      this.targetFreeLookYaw,

      returnSpeed,

      dt
    );

    this.freeLookPitch = THREE.MathUtils.damp(

      this.freeLookPitch,

      this.targetFreeLookPitch,

      returnSpeed,

      dt
    );

    if (

      !this.isFreeLooking &&

      Math.abs(this.freeLookYaw) < 0.0005 &&

      Math.abs(this.freeLookPitch) < 0.0005

    ) {

      this.freeLookYaw = 0;

      this.freeLookPitch = 0;
    }

    const qFreeYaw =

      new THREE.Quaternion()
        .setFromAxisAngle(

          new THREE.Vector3(0, 1, 0),

          -this.freeLookYaw
        );

    const qFreePitch =

      new THREE.Quaternion()
        .setFromAxisAngle(

          new THREE.Vector3(1, 0, 0),

          this.freeLookPitch
        );

    const qFree =
      qFreeYaw.multiply(qFreePitch);

    // ==============================================
    // COCKPIT CAMERA
    // ==============================================

    if (this.isCockpit) {

      const cockpitWorldPos =

        this.rocket.getCockpitWorldPosition(
          this.tempV1
        );

      this.camera.position.copy(
        cockpitWorldPos
      );

      this.camera.quaternion.copy(
        this.rocket.quaternion
      ).multiply(qFree).multiply(

        new THREE.Quaternion()
          .setFromAxisAngle(

            new THREE.Vector3(0, 1, 0),

            Math.PI
          )
      );

    } else {

      // ============================================
      // THIRD PERSON CAMERA
      // ============================================

      const baseLocalOffset =

        this.chaseOffset()
          .applyQuaternion(qFree);

      this.flightCamera.offset(baseLocalOffset, dt);
      const worldOffset =
        baseLocalOffset.applyQuaternion(
          this.rocket.quaternion
        );

      this.camTargetPos.copy(
        this.rocket.position
      ).add(worldOffset);

      const posLerpSpeed =

        this.isFreeLooking ? 18.0 : 12 - .09 * this.controls.settings.smooth;

      // Carry the dolly velocity into follow mode, then let damping take
      // over. A stationary follow camera would make the ship lurch forward.
      if (this.departureTime > 0 && !this.isFreeLooking) {
        this.camCurrentPos.addScaledVector(this.velocity,
          dt * THREE.MathUtils.smoothstep(this.departureTime,0,1.5));
      }
      this.camCurrentPos.lerp(

        this.camTargetPos,

        Math.min(
          1.0,
          dt * posLerpSpeed
        )
      );

      this.camera.position.copy(
        this.camCurrentPos
      );

      const freeMag = Math.min(

        1.0,

        (
          Math.abs(this.freeLookYaw) +
          Math.abs(this.freeLookPitch)
        ) * 1.5
      );

      const localLook = chaseTarget();
      localLook.z = THREE.MathUtils.lerp(localLook.z,.25,freeMag);
      localLook.applyQuaternion(qFree).applyQuaternion(this.rocket.quaternion);

      this.camLookTarget.copy(
        this.rocket.position
      ).add(localLook);

      const targetUp =
        this.rocket.getUpVector(
          this.tempV3
        );

      this.camUp.lerp(

        targetUp,

        Math.min(
          1.0,
          dt * 6.0
        )
      ).normalize();

      this.camera.up.copy(
        this.camUp
      );

      this.flightCamera.frame(this, this.camLookTarget, dt);
      if (!this.reduceMotion?.matches && !this.controls.settings.battery && this.controls.settings.shake && this.enginePower > .1) {
        const angle = this.controls.settings.shake * .00004 * this.enginePower;
        this.camera.rotateX(Math.sin(performance.now() * .048) * angle);
      }
    }
  }

  // ================================================
  // UPDATE FLIGHT HUD AND NAVIGATION
  // ================================================

  updateHUDAndNav(dt, hull, exposure) {

    // Repair drone system.

    this.drone.update(

      dt,

      this.rocket,

      this.controls.getInput(),

      this.flightSpeed,

      hull,

      exposure === 0 &&
      this.solarHeat <= 20
    );

    this.hud.updateHull(

      hull.health,

      this.solarHeat
    );

    this.hud.updateDrone(

      this.drone,

      this.camera,

      hull.health
    );

    const rocketPos =
      this.rocket.position;

    const targetId =

      this.activeMission?.target ||
      'earth';

    const planetPos =
      this.tempV1;

    this.missions.getTargetPlanetPosition(

      targetId,

      planetPos
    );

    const distToPlanet =

      rocketPos.distanceTo(planetPos);

    const progress =

      this.missions.getMissionProgress();

    const isFree =

      this.activeMission?.id ===
      'free_flight';

    const isChallenge =

      Boolean(this.activeMission?.kind);

    this.hud.updateTelemetry({

      speed:
        this.flightSpeed,

      boostPercent:
        this.boostEnergy,

      missionTitle:

        this.activeMission?.title ||
        'EXPLORATION',

      targetName:
        targetId,

      targetDistance:
        distToPlanet,

      waypointCurrent:
        progress.current,

      waypointTotal:
        progress.total,

      isFreeFlight:
        isFree || isChallenge,

      hideTarget:
        isChallenge,
    });

    // ==============================================
    // SCREEN NAVIGATION ARROW
    // ==============================================

    const wpPos =
      this.tempV2;

    const hasActiveWp =

      isChallenge

        ? this.challenges.getNavigationTarget(
            wpPos
          )

        : this.missions.getActiveWaypointPosition(
            wpPos
          );

    this.flightView?.update(dt, exposure, planetPos, hasActiveWp ? wpPos : null);

    if (
      this.controls.settings?.navigation === false ||
      !hasActiveWp ||
      isFree
    ) {

      this.hud.updateNavArrow(
        0,
        0,
        '',
        false
      );

      return;
    }

    this.camera.updateMatrixWorld();
    this.navScreenVec.copy(wpPos)
      .project(this.camera);

    const isBehind =

      this.navScreenVec.z > 1.0;

    let x =

      (
        this.navScreenVec.x * 0.5 + 0.5
      ) * window.innerWidth;

    let y =

      (
        -(this.navScreenVec.y * 0.5) + 0.5
      ) * window.innerHeight;

    if (isBehind) {

      x = window.innerWidth - x;

      y = window.innerHeight - y;
    }

    // Leave the front of the first PJMC Gold uncovered by its distance tag.
    if (this.activeMission?.id === 'mission_01' && !progress.current && !isBehind) {
      const depth = this.camera.position.distanceTo(wpPos);
      const coinRadius = .78 * this.camera.projectionMatrix.elements[5] * window.innerHeight / (2*depth);
      y += coinRadius + 23;
    }
    const padding = 45;

    const clampedX = Math.max(

      padding,

      Math.min(

        window.innerWidth - padding,

        x
      )
    );

    const clampedY = Math.max(

      padding,

      Math.min(

        window.innerHeight - padding,

        y
      )
    );

    const distToWp =

      rocketPos.distanceTo(wpPos);

    const distText =

      `${distToWp.toFixed(1)} u`;

    this.hud.updateNavArrow(

      clampedX,

      clampedY,

      distText,

      true
    );
  }

  // ================================================
  // DESTROY GAME SAFELY
  // ================================================

  destroy() {
    this.scienceSession?.close();
    window.removeEventListener('online', this.retryPending);

    this.closeAndroidBackDialog();

    window.removeEventListener(

      'message',

      this.onDashboardOverlay
    );

    window.removeEventListener(

      'blur',

      this.onWindowBlur
    );

    document.removeEventListener(

      'visibilitychange',

      this.onVisibilityChange
    );

    this.controls.closeSettingsModal();
    this.flightCamera.destroy();
    this.flightView.dispose();

    if (
      this.state !== GAME_STATE.INACTIVE
    ) {

      this.exitToSolarSystem();
    }

    this.audio.dispose();

    this.controls.destroy();

    this.missions.dispose();

    this.drone.dispose();

    this.meteors.dispose();

    this.challenges.dispose();

    this.hud.destroy();

    disposeModel(this.moonFlag);
    disposeModel(this.rover);
    this.launchSeq.dispose();

    this.rocket.dispose();
  }
}
