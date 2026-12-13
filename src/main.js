import {
  initializeStudentAuth,
  isTrustedDashboardEvent,
} from './explorer/StudentAuth.js';

/**
 * PJMC Solar System Explorer
 *
 * Renderer, Camera, Simulation, Planet Focus,
 * Mars Surface and Android Manual Back Handling.
 */

import * as THREE from 'three';
import './science/science.css';
import { FocusedTexture } from './textures/FocusedTexture.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  CELESTIAL_BODIES,
  SUN_DATA,
  SPEED_PRESETS,
  DEFAULT_SPEED_INDEX,
  J2000_MS,
  AU_KM,
} from './data/celestialBodies.js';

import { createTextureSet } from './textures/proceduralTextures.js';
import { Sun } from './objects/Sun.js';
import { Planet } from './objects/Planet.js';
import { createNightSideLight } from './objects/NightSideLight.js';
import { createStarfield } from './objects/Starfield.js';
import { AsteroidBelt } from './objects/AsteroidBelt.js';
import { createConstellationText } from './objects/ConstellationText.js';
import { createHUD } from './ui/hud.js';
import { InfoPanel } from './ui/infoPanel.js';
import { Labels } from './ui/labels.js';
import { AboutModal } from './ui/aboutModal.js';
import { ExplorerGame } from './explorer/ExplorerGame.js';
import { adaptiveQuality } from './renderer/AdaptiveQuality.js';
import { planetTextureManager } from './textures/PlanetTextureManager.js';
import { MarsSurface } from './objects/MarsSurface.js';

import './styles.css';
import './appearance.css';
import './explorer/MissionTheme.css';
import './branding.css';
import { SpaceExhibits } from './ui/SpaceExhibits.js';

// ==================================================
// SCALE SYSTEM
// ==================================================

const AU_UNIT = 60;

const KM_TO_UNIT = AU_UNIT / AU_KM;

const vizRadiusOf = (data, isMoon) =>
  Math.max(
    0.9 * (data.diameterKm / 12742) ** 0.45,
    isMoon ? 0.14 : 0.3
  );

const vizOrbitOfAU = (au) =>
  11 + 16 * au ** 0.65;

const trueRadiusOf = (data) =>
  data.diameterKm * 0.5 * KM_TO_UNIT;

const scaleState = {
  mix: 0,
};

const lerp = (a, b, t) =>
  a + (b - a) * t;

let explorerModeActive = false;

const scaleAPI = {

  bodyRadius(p) {

    const base = lerp(
      vizRadiusOf(p.data, p.isMoon),
      trueRadiusOf(p.data),
      scaleState.mix
    );

    if (explorerModeActive) {

      return base * (
        p.isMoon ? 1.8 : 2.4
      );
    }

    return base;
  },

  orbitRadius(p) {

    if (p.isMoon) {

      const viz =
        vizRadiusOf(p.parent.data, false) *
        p.data.vizDistanceFactor *
        (explorerModeActive ? 1.6 : 1.0);

      return lerp(
        viz,
        p.data.distanceKm * KM_TO_UNIT,
        scaleState.mix
      );
    }

    if (!p.data.distanceAU) return 0;

    return lerp(
      vizOrbitOfAU(p.data.distanceAU),
      p.data.distanceAU * AU_UNIT,
      scaleState.mix
    );
  },

  orbitRadiusOfAU(au) {

    return lerp(
      vizOrbitOfAU(au),
      au * AU_UNIT,
      scaleState.mix
    );
  },
};

// ==================================================
// CAMERA DEFAULT POSITION
// ==================================================

const DEFAULT_CAM_VIZ =
  new THREE.Vector3(0, 115, 255);

const DEFAULT_CAM_TRUE =
  new THREE.Vector3(0, 1050, 2400);

const defaultCameraPos = (mix, out) =>

  out.copy(DEFAULT_CAM_VIZ)
    .lerp(DEFAULT_CAM_TRUE, mix);

const systemRadius = (mix) =>

  lerp(
    vizOrbitOfAU(30.05),
    30.05 * AU_UNIT,
    mix
  );

// ==================================================
// TWEEN ENGINE
// ==================================================

const tweens = [];

const easeInOutCubic = (t) =>

  t < 0.5

    ? 4 * t * t * t

    : 1 - (-2 * t + 2) ** 3 / 2;

function addTween({
  duration,
  onUpdate,
  onComplete,
}) {

  const tween = {

    t: 0,

    duration,

    onUpdate,

    onComplete,

    done: false,
  };

  tweens.push(tween);

  return tween;
}

function updateTweens(dt) {

  for (const tw of tweens) {

    if (tw.done) continue;

    tw.t = Math.min(
      tw.t + dt / tw.duration,
      1
    );

    tw.onUpdate(
      easeInOutCubic(tw.t)
    );

    if (tw.t >= 1) {

      tw.done = true;

      tw.onComplete?.();
    }
  }

  for (
    let i = tweens.length - 1;
    i >= 0;
    i--
  ) {

    if (tweens[i].done) {

      tweens.splice(i, 1);
    }
  }
}

// ==================================================
// LOADING STATUS
// ==================================================

const loadingStatus =
  document.getElementById('loading-status');

const setStatus = (text) => {

  loadingStatus.textContent = text;
};

// ==================================================
// NEW: SECURE ANDROID BACK BRIDGE
// ==================================================

function installAndroidBackBridge(handleBack) {

  const completedRequests = new Map();

  const validRequestId = value =>

    typeof value === 'string' &&

    /^[A-Za-z0-9_-]{1,80}$/.test(value);

  window.addEventListener('message', event => {

    const data = event.data;

    // Only the authenticated PJMC parent
    // is allowed to send Back requests.

    if (!isTrustedDashboardEvent(event)) {

      return;
    }

    if (data?.type !== 'pjmc:back-request') {

      return;
    }

    if (!validRequestId(data.requestId)) {

      return;
    }

    if (!Number.isSafeInteger(data.expiresAt)) {

      return;
    }

    const now = Date.now();

    // Ignore delayed or expired requests.

    if (

      data.expiresAt <= now ||

      data.expiresAt > now + 2000

    ) {

      return;
    }

    // Remove expired duplicate records.

    for (const [id, entry] of completedRequests) {

      if (entry.expiresAt <= now) {

        completedRequests.delete(id);
      }
    }

    const reply = handled => {

      // Reply only to the verified parent.

      window.parent.postMessage({

        type: 'pjmc:back-result',

        nonce: data.nonce,

        requestId: data.requestId,

        handled: handled === true,

      }, event.origin);
    };

    // Prevent duplicate Back actions.

    const previous =
      completedRequests.get(data.requestId);

    if (previous) {

      reply(previous.handled);

      return;
    }

    // Keep the cache bounded.

    if (completedRequests.size >= 64) {

      reply(false);

      return;
    }

    let handled = false;

    try {

      handled = handleBack() === true;

    } catch (error) {

      console.error(
        'PJMC Space Back action failed',
        error
      );
    }

    completedRequests.set(

      data.requestId,

      {

        handled,

        expiresAt: data.expiresAt,
      }
    );

    reply(handled);
  });
}

// ==================================================
// INITIALIZATION
// ==================================================

async function init() {

  setStatus('PJMC LOGIN CHECK');

  if (!(await initializeStudentAuth())) {

    return;
  }

  // ================================================
  // WEBGL RENDERER
  // ================================================

  setStatus('CREATING RENDERER…');

  const renderer =
    new THREE.WebGLRenderer({

      antialias: true,

      logarithmicDepthBuffer: true,
    });

  renderer.setPixelRatio(

    Math.min(
      window.devicePixelRatio,
      2
    )
  );

  renderer.setSize(

    window.innerWidth,

    window.innerHeight
  );

  renderer.setClearColor(0x000308);

  renderer.toneMapping =
    THREE.ACESFilmicToneMapping;

  renderer.toneMappingExposure = 1.05;

  planetTextureManager.setAnisotropy(

    renderer.capabilities.getMaxAnisotropy()
  );

  document.getElementById('app')
    .append(renderer.domElement);

  // ================================================
  // SCENE AND CAMERA
  // ================================================

  const scene = new THREE.Scene();

  const camera =
    new THREE.PerspectiveCamera(

      50,

      window.innerWidth /
        window.innerHeight,

      0.005,

      50000
    );

  defaultCameraPos(0, camera.position);

  // ================================================
  // ORBIT CONTROLS
  // ================================================

  const controls = new OrbitControls(

    camera,

    renderer.domElement
  );

  controls.enableDamping = true;

  controls.dampingFactor = 0.045;

  controls.rotateSpeed = 0.65;

  controls.zoomToCursor = true;
  controls.zoomSpeed = 0.85;

  controls.maxDistance = 26000;

  controls.minDistance = 0.01;

  // ================================================
  // LIGHTING
  // ================================================

  scene.add(

    new THREE.PointLight(

      0xfffaed,

      1.35,

      0,

      0
    )
  );

  scene.add(

    new THREE.AmbientLight(

      0x28384a,

      0.22
    )
  );

  // ================================================
  // POST PROCESSING
  // ================================================

  setStatus('SETTING UP POST-PROCESSING…');

  let composer = null;

  let bloomPass = null;

  try {

    const [

      { EffectComposer },

      { RenderPass },

      { UnrealBloomPass },

      { OutputPass },

    ] = await Promise.all([

      import(
        'three/addons/postprocessing/EffectComposer.js'
      ),

      import(
        'three/addons/postprocessing/RenderPass.js'
      ),

      import(
        'three/addons/postprocessing/UnrealBloomPass.js'
      ),

      import(
        'three/addons/postprocessing/OutputPass.js'
      ),
    ]);

    composer =
      new EffectComposer(renderer);

    composer.addPass(

      new RenderPass(
        scene,
        camera
      )
    );

    bloomPass = new UnrealBloomPass(

      new THREE.Vector2(

        window.innerWidth,

        window.innerHeight
      ),

      0.35,

      0.4,

      0.98
    );

    composer.addPass(bloomPass);

    composer.addPass(
      new OutputPass()
    );

  } catch (err) {

    console.info(

      'Bloom post-processing unavailable, using direct rendering.',

      err
    );

    composer = null;
  }

  // ================================================
  // PLANET TEXTURES
  // ================================================

  const textures = await createTextureSet(

    (label) =>

      setStatus(
        `GENERATING TEXTURES — ${label}`
      )
  );

  // ================================================
  // CELESTIAL BODIES
  // ================================================

  setStatus('BUILDING SOLAR SYSTEM…');

  const sun = new Sun(

    SUN_DATA,

    textures
  );

  scene.add(sun.bodyGroup);

  const planets = CELESTIAL_BODIES.map(

    (data) => {

      const planet =
        new Planet(data, textures);

      scene.add(planet.root);

      return planet;
    }
  );

  // ================================================
  // CELESTIAL BODY REGISTRY
  // ================================================

  const entries = [];

  const entryById = new Map();

  const addEntry = (body, parentEntry) => {

    const entry = {

      id: body.data.id,

      name: body.data.name,

      data: body.data,

      body,

      isMoon: body.isMoon,

      parentId:
        parentEntry?.id ?? null,

      parentName:
        parentEntry?.name ?? null,
    };

    entries.push(entry);

    entryById.set(
      entry.id,
      entry
    );

    return entry;
  };

  addEntry(sun, null);

  for (const planet of planets) {

    const planetEntry =
      addEntry(planet, null);

    for (const moon of planet.moons) {

      addEntry(
        moon,
        planetEntry
      );
    }
  }

  let explorerGame = null;
  const exhibits = new SpaceExhibits(scene, entryById.get('earth').body, () => {
    const data = explorerGame?.progress.data;
    return data?.badges.mission_01 ? data.name : '';
  });
  const pickMeshes = entries.map(

    (e) => e.body.surfaceMesh
  );

  // ================================================
  // ASTEROID BELT
  // ================================================

  setStatus('SCATTERING ASTEROIDS…');

  const belt = new AsteroidBelt(4500);

  scene.add(belt.mesh);

  // ================================================
  // STARFIELD
  // ================================================

  setStatus('IGNITING STARFIELD…');

  scene.add(
    createStarfield(textures)
  );

  const constellation =
    createConstellationText({

      text: 'PJMC STUDENT',
    });

  scene.add(
    constellation.group
  );

  // ================================================
  // SIMULATION CLOCK
  // ================================================

  const epochMs = Date.now();

  let simMs = 0;

  let playing = true;

  let speedIndex =
    DEFAULT_SPEED_INDEX;

  const MAX_SIM_MS =
    8.6e15 - epochMs;

  const daysSinceJ2000 = () =>

    (
      epochMs +
      simMs -
      J2000_MS
    ) / 86_400_000;

  // ================================================
  // PLANET FOCUS STATE
  // ================================================

  let followed = null;
  const focusedTexture = new FocusedTexture(renderer);

  let surface = null;

  let focusTweenActive = false;

  let activeCamTween = null;

  const lastFollowPos =
    new THREE.Vector3();

  const _v1 =
    new THREE.Vector3();

  const _v2 =
    new THREE.Vector3();

  // ================================================
  // NEW: SAFE MARS SURFACE EXIT
  // ================================================

  function exitMarsSurface() {

    if (!surface) {

      return false;
    }

    const previousSurface = surface;

    surface = null;

    previousSurface.dispose();

    pointerDown = false;

    contacts.clear();

    hud.setVisible(true);

    labels.setEnabled(
      labelsEnabled
    );

    resetView();

    return true;
  }

  // ================================================
  // ENTER MARS SURFACE
  // ================================================

  function enterMarsSurface() {

    if (

      surface ||

      followed?.id !== 'mars' ||

      explorerModeActive

    ) {

      return;
    }

    if (activeCamTween) {

      activeCamTween.done = true;

      activeCamTween = null;
    }

    focusTweenActive = false;

    controls.enabled = false;

    hud.setVisible(false);

    labels.setEnabled(false);

    infoPanel.hide();

    camera.clearViewOffset();
    exhibits.hide();
    surface = new MarsSurface(

      renderer.domElement,

      () => {

        exitMarsSurface();
      },

      infoPanel.lang
    );
  }

  // ================================================
  // ACTIVE PLANET SYSTEM
  // ================================================

  const focusSystemId = () => {

    if (!followed) {

      return null;
    }

    if (followed.isMoon) {

      return followed.parentId;
    }

    return followed.body.moons?.length

      ? followed.id

      : null;
  };

  let orbitsEnabled = true;

  function updateOrbitVisibility() {

    const systemId =
      focusSystemId();

    for (const planet of planets) {

      planet.orbitLine.visible =
        orbitsEnabled;

      const showMoons =

        orbitsEnabled &&

        planet.data.id === systemId;

      for (const moon of planet.moons) {

        moon.orbitLine.visible =
          showMoons;
      }
    }
  }

  // ================================================
  // PLANET CAMERA FOCUS
  // ================================================

  function frameGlobe() {
    const w = window.innerWidth, h = window.innerHeight;
    const box = infoPanel.panel.getBoundingClientRect();
    const narrow = box.width > w * .6;
    const right = narrow ? w : Math.min(w,box.left);
    const bottom = narrow ? box.top : h - 64;
    const top = Math.min(70, h * .12);
    const usableHeight = Math.max(h*.25,bottom-top);
    camera.setViewOffset(w,h,(w-right)/2,(h-top-bottom)/2,w,h);
    return Math.min(right/w*camera.aspect,usableHeight/h);
  }

  function focusBody(entry) {

    followed = entry;
    focusedTexture.select(entry, adaptiveQuality.getCurrentTier());
    controls.zoomToCursor = false;
    controls.minDistance = Math.max(1e-9, entry.body.radiusWorld * 1.045);

    focusTweenActive = true;

    controls.enabled = false;

    if (activeCamTween) {

      activeCamTween.done = true;
    }

    explorerGame?.progress.visit(entry.id);
    infoPanel.show(entry.data,entry.parentName);
    const frameFraction = frameGlobe();
    const startCam =
      camera.position.clone();

    const startTarget =
      controls.target.clone();

    const bodyPos0 =
      entry.body.getWorldPosition(_v1);

    const dir =

      camera.position.clone()
        .sub(bodyPos0);

    if (dir.lengthSq() < 1e-9) {

      dir.set(
        0.5,
        0.35,
        1
      );
    }

    dir.normalize();

    if (bodyPos0.lengthSq() > 1e-6) {

      const sunward =

        bodyPos0.clone()
          .multiplyScalar(-1)
          .normalize();

      dir.multiplyScalar(0.45)
        .addScaledVector(
          sunward,
          0.55
        )
        .normalize();

      dir.y += 0.25;

      dir.normalize();
    }

    activeCamTween = addTween({

      duration: 1.4,

      onUpdate(e) {

        const bodyPos =
          entry.body.getWorldPosition(_v1);

        const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
        const extent = entry.body.radiusWorld * (entry.data.rings?.outer || 1);
        const halfAngle = Math.atan(Math.tan(halfFov) * frameFraction);
        const dist = 1.25 * extent / Math.sin(halfAngle);

        const desired =

          _v2.copy(dir)
            .multiplyScalar(dist)
            .add(bodyPos);

        camera.position.lerpVectors(

          startCam,

          desired,

          e
        );

        controls.target.lerpVectors(

          startTarget,

          bodyPos,

          e
        );
      },

      onComplete() {

        focusTweenActive = false;

        controls.enabled = true;

        activeCamTween = null;

        entry.body.getWorldPosition(
          lastFollowPos
        );
      },
    });

    hud.setActiveBody(entry.id);

    hud.setFreeCam(false);



    updateOrbitVisibility();
  }

  // ================================================
  // RELEASE PLANET FOCUS
  // ================================================

  function releaseFocus() {
    if (activeCamTween) {
      activeCamTween.done = true;
      activeCamTween = null;
      focusTweenActive = false;
      controls.enabled = true;
    }

    followed = null;
    focusedTexture.select(null);
    camera.clearViewOffset();
    controls.zoomToCursor = true;

    controls.minDistance = 0.01;

    hud.setActiveBody(null);

    hud.setFreeCam(true);

    infoPanel.hide();

    updateOrbitVisibility();
  }

  // ================================================
  // RESET SOLAR SYSTEM CAMERA
  // ================================================

  function resetView() {

    releaseFocus();

    focusTweenActive = true;

    controls.enabled = false;

    if (activeCamTween) {

      activeCamTween.done = true;
    }

    const startCam =
      camera.position.clone();

    const startTarget =
      controls.target.clone();

    const endCam =
      defaultCameraPos(

        scaleState.mix,

        new THREE.Vector3()
      );

    activeCamTween = addTween({

      duration: 1.2,

      onUpdate(e) {

        camera.position.lerpVectors(

          startCam,

          endCam,

          e
        );

        controls.target.lerpVectors(

          startTarget,

          _v1.set(0, 0, 0),

          e
        );
      },

      onComplete() {

        focusTweenActive = false;

        controls.enabled = true;

        activeCamTween = null;
      },
    });
  }

  // ================================================
  // PLANET FOLLOW UPDATE
  // ================================================

  function followUpdate() {

    if (!followed || focusTweenActive) {

      return;
    }

    const bodyPos =
      followed.body.getWorldPosition(_v1);

    const delta =

      _v2.copy(bodyPos)
        .sub(lastFollowPos);

    camera.position.add(delta);

    controls.target.copy(bodyPos);

    lastFollowPos.copy(bodyPos);

    controls.minDistance = Math.max(1e-9, followed.body.radiusWorld * 1.045);

  }

  // ================================================
  // SCALE MODE
  // ================================================

  let scaleMode = 'viz';

  let activeMixTween = null;

  function setScaleMode(mode) {

    if (mode === scaleMode) {

      return;
    }

    scaleMode = mode;

    hud.setScaleMode(mode);

    if (activeMixTween) {

      activeMixTween.done = true;
    }

    const startMix =
      scaleState.mix;

    const endMix =

      mode === 'true' ? 1 : 0;

    let prevSystem =
      systemRadius(startMix);

    activeMixTween = addTween({

      duration: 1.6,

      onUpdate(e) {

        scaleState.mix = lerp(

          startMix,

          endMix,

          e
        );

        if (!followed) {

          const sys =
            systemRadius(scaleState.mix);

          const f =
            sys / prevSystem;

          prevSystem = sys;

          camera.position.multiplyScalar(f);

          controls.target.multiplyScalar(f);
        }
      },
    });

    if (followed) {

      focusBody(followed);
    }
  }

  // ================================================
  // UI BODY LIST
  // ================================================

  const bodyList = entries.map(

    (e) => ({

      id: e.id,

      name: e.name,

      isMoon: e.isMoon,
    })
  );

  const venusPlanet = planets.find(

    (p) => p.data.id === 'venus'
  );

  // ================================================
  // PLANET INFORMATION PANEL
  // ================================================

  const infoPanel = new InfoPanel(

    () => releaseFocus(),

    (radarMode) => {

      if (venusPlanet) {

        venusPlanet.setVenusRadarMode(
          radarMode
        );
      }
    },

    enterMarsSurface, exhibits
  );

  // ================================================
  // ABOUT MODAL
  // ================================================

  const aboutModal =
    new AboutModal();

  // ================================================
  // MAIN HUD
  // ================================================

  const hud = createHUD(

    {
      onNightSideLight: createNightSideLight(planets),

      onSelectBody: (id) =>

        focusBody(
          entryById.get(id)
        ),

      onLanguageChange: (lang) => {

        infoPanel.setLanguage(lang);

        labels.setLanguage(lang);

        aboutModal.setLanguage(lang);
      },

      onOpenAbout: () =>

        aboutModal.open(),

      // ============================================
      // GRAPHICS QUALITY
      // ============================================

      onCycleQuality: () => {

        const modes = [

          'auto',

          'ultra',

          'high',

          'balanced',

          'low',
        ];

        const current =
          adaptiveQuality.getMode();

        const nextIdx =

          (
            modes.indexOf(current) + 1
          ) % modes.length;

        const nextMode =
          modes[nextIdx];

        adaptiveQuality.setMode(nextMode);

        hud.setQuality(

          adaptiveQuality.getMode(),

          adaptiveQuality.getCurrentTier()
        );
      },

      // ============================================
      // SIMULATION PLAY / PAUSE
      // ============================================

      onTogglePlay: () => {

        playing = !playing;

        hud.setPlaying(playing);
      },

      onSetSpeed: (i) => {

        speedIndex = i;

        hud.setActiveSpeed(i);
      },

      onGoToNow: () => {

        playing = true;
        hud.setPlaying(true);
        simMs =
          Date.now() - epochMs;

        speedIndex = 0;

        hud.setActiveSpeed(0);

        refreshDateReadout();
      },

      onSetScaleMode:
        setScaleMode,

      onResetView:
        resetView,

      onFreeCamera:
        releaseFocus,

      onToggleOrbits: (on) => {

        orbitsEnabled = on;

        updateOrbitVisibility();
      },

      onToggleLabels: (on) => {

        labelsEnabled = on;

        labels.setEnabled(on);
      },

      // ============================================
      // START SPACE EXPLORER
      // ============================================

      onStartExplore: () => {

        if (!explorerGame) {

          return;
        }

        releaseFocus();

        if (scaleMode !== 'viz') {

          setScaleMode('viz');
        }

        if (activeMixTween) {

          activeMixTween.done = true;
        }

        scaleState.mix = 0;

        explorerModeActive = true;

        hud.setVisible(false);

        labels.setEnabled(false);

        for (const planet of planets) {

          planet.update(

            daysSinceJ2000(),

            scaleAPI
          );
        }

        explorerGame.openMenu();
      },
    },

    bodyList
  );

  // ================================================
  // ADAPTIVE GRAPHICS
  // ================================================

  adaptiveQuality.onQualityChange(

    (preset, tier) => {
      if (!explorerModeActive) {
        const ratio = Math.min(window.devicePixelRatio, {low:1, balanced:1.5, high:2, ultra:2.5}[tier]);
        renderer.setPixelRatio(ratio);
        composer?.setPixelRatio(ratio);
      }
      focusedTexture.select(followed,tier);
      planetTextureManager.setAnisotropy(Math.min(renderer.capabilities.getMaxAnisotropy(), preset.anisotropy));

      hud.setQuality(

        adaptiveQuality.getMode(),

        tier
      );
    }
  );

  hud.setQuality(

    adaptiveQuality.getMode(),

    adaptiveQuality.getCurrentTier()
  );

  let labelsEnabled = true;

  hud.setActiveSpeed(speedIndex);

  hud.setPlaying(playing);

  // ================================================
  // PLANET LABELS
  // ================================================

  const labels = new Labels(

    document.getElementById('labels'),

    entries,

    (id) =>

      focusBody(
        entryById.get(id)
      )
  );

  // ================================================
  // SPACE EXPLORER GAME
  // ================================================

  infoPanel.setLanguage(hud.getLanguage());
  labels.setLanguage(hud.getLanguage());
  aboutModal.setLanguage(hud.getLanguage());
  try {
    explorerGame =
      new ExplorerGame(

        scene,

        camera,

        renderer,

        planets,

        sun,

        controls
      );

    explorerGame.hud.callbacks.onLunarBase = () => exhibits.open(2);
    const origExitExplore =

      explorerGame.exitToSolarSystem
        .bind(explorerGame);

    explorerGame.exitToSolarSystem = () => {

      origExitExplore();

      explorerModeActive = false;

      hud.setVisible(true);

      labels.setEnabled(
        labelsEnabled
      );
    };

  } catch (err) {

    console.error(

      'ExplorerGame initialization error:',

      err
    );
  }

  // ================================================
  // PLANET PICKING
  // ================================================

  const raycaster =
    new THREE.Raycaster();

  const pointer =
    new THREE.Vector2();

  let downX = 0;

  let downY = 0;

  let pointerDown = false;

  const contacts = new Set();

  const canvas =
    renderer.domElement;

  // Rescale free dolly travel to the depth of a body under the gesture.
  // Keep the current camera direction so acquiring a depth never snaps the view.
  const touchPositions = new Map();
  function aimFreeZoom(x,y) {
    if (followed || surface || explorerModeActive || !controls.enabled) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
    raycaster.setFromCamera(pointer,camera);
    const hit = raycaster.intersectObjects(pickMeshes,false)[0];
    if (!hit) return;
    const forward = camera.getWorldDirection(_v1);
    const depth = _v2.copy(hit.point).sub(camera.position).dot(forward);
    if (depth>controls.minDistance) controls.target.copy(camera.position).addScaledVector(forward,depth);
  }
  canvas.addEventListener('wheel', e=>aimFreeZoom(e.clientX,e.clientY), {capture:true,passive:true});
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    touchPositions.set(e.pointerId,[e.clientX,e.clientY]);
    if(touchPositions.size===2){
      const [a,b]=touchPositions.values();
      aimFreeZoom((a[0]+b[0])/2,(a[1]+b[1])/2);
    }
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(type,e=>touchPositions.delete(e.pointerId));
  canvas.addEventListener(

    'pointerdown',

    e => {

      contacts.add(e.pointerId);

      pointerDown =

        contacts.size === 1 &&

        !surface;

      downX = e.clientX;

      downY = e.clientY;
    }
  );

  canvas.addEventListener(

    'pointercancel',

    e => {

      contacts.delete(e.pointerId);

      pointerDown = false;
    }
  );

  canvas.addEventListener(

    'pointerup',

    e => {

      contacts.delete(e.pointerId);

      const tap =

        pointerDown &&

        !contacts.size;

      pointerDown = false;

      if (

        !tap ||

        surface ||

        (

          explorerGame &&

          explorerGame.state !== 'INACTIVE'

        )

      ) {

        return;
      }

      if (

        Math.hypot(

          e.clientX - downX,

          e.clientY - downY

        ) > 6

      ) {

        return;
      }

      pointer.set(

        (
          e.clientX /
          window.innerWidth
        ) * 2 - 1,

        -(
          e.clientY /
          window.innerHeight
        ) * 2 + 1
      );

      raycaster.setFromCamera(

        pointer,

        camera
      );

      const hits =
        raycaster.intersectObjects(

          pickMeshes,

          false
        );

      if (exhibits.pick(raycaster,hits[0]?.distance)) return;
      // Labels sit above tiny planets. Keep touch gestures on the canvas,
      // then resolve a stationary label tap using its displayed rectangle.
      const labelEntry = entries.find(entry => {
        if (!labelsEnabled || !entry.labelEl || entry.labelEl.style.display === 'none') return false;
        const rect = entry.labelEl.getBoundingClientRect();
        return e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      });
      if (labelEntry) { focusBody(labelEntry); return; }
      if (hits.length > 0) {

        focusBody(

          entryById.get(

            hits[0].object.userData.bodyId
          )
        );

      } else {

        releaseFocus();
      }
    }
  );

  // ================================================
  // NEW: MOBILE MENU BACK HANDLING
  // ================================================

  function closeMobileControls() {

    const openMenu =
      document.querySelector(
        '.mobile-menu-open'
      );

    if (!openMenu) {

      return false;
    }

    const menuButton =
      openMenu.querySelector(
        '.mobile-menu-btn'
      );

    const bodyList =
      openMenu.querySelector(
        '.body-list.open'
      );

    // First close the planet selection list.

    if (bodyList) {

      const bodiesButton =
        openMenu.querySelector(
          '.bodies-toggle'
        );

      if (bodiesButton) {

        bodiesButton.click();

        return true;
      }
    }

    // Close the mobile control menu using
    // its existing button logic.

    if (menuButton) {

      menuButton.click();

      return true;
    }

    return false;
  }

  // ================================================
  // NEW: PLANET LIST BACK HANDLING
  // ================================================

  function closePlanetList() {

    const list =
      document.querySelector(
        '.body-list.open'
      );

    if (!list) {

      return false;
    }

    const toggle =
      document.querySelector(
        '.bodies-toggle'
      );

    if (!toggle) {

      return false;
    }

    toggle.click();

    return true;
  }

  // ================================================
  // NEW: ANDROID MANUAL BACK ACTION
  // ================================================
  //
  // This function operates only inside
  // PJMC Space Explorer.
  //
  // true  = Back handled internally.
  //
  // false = Android should show the native
  //         Space Explorer exit confirmation.
  //
  // Never navigate browser history from here.
  //
  // ================================================

  function handleSpaceBack() {
    const card = document.querySelector('.brand-dialog[open]');
    if (card) { card.close(); return true; }
    const comparison = document.querySelector('.planet-comparison[open]');
    if (comparison) { comparison.close(); return true; }


    // ==============================================
    // PRIORITY 1: ABOUT MODAL
    // ==============================================

    if (aboutModal.isOpen) {

      aboutModal.close();

      return true;
    }

    // ==============================================
    // PRIORITY 2: ACTIVE SPACE EXPLORER GAME
    // ==============================================

    if (

      explorerGame &&

      explorerGame.state !== 'INACTIVE'

    ) {

      // Part 5: detailed mission Back handling.
      // Use the game-owned method once available.

      if (

        typeof explorerGame.handleAndroidBack

          === 'function'

      ) {

        return explorerGame.handleAndroidBack()
          === true;
      }

      // Compatibility with the current game code.

      if (explorerGame.state === 'FLYING') {

        explorerGame.pauseFlight();

        return true;
      }

      // Do not destroy the current mission.
      // Android may offer exit confirmation until
      // the next game integration is installed.

      return false;
    }

    // ==============================================
    // PRIORITY 3: MARS SURFACE
    // ==============================================

    if (surface) {

      return exitMarsSurface();
    }

    // ==============================================
    // PRIORITY 4: MOBILE CONTROL MENU
    // ==============================================

    if (closeMobileControls()) {

      return true;
    }

    // ==============================================
    // PRIORITY 5: PLANET SELECTION LIST
    // ==============================================

    if (closePlanetList()) {

      return true;
    }

    // ==============================================
    // PRIORITY 6: PLANET INFORMATION PANEL
    // ==============================================

    const informationVisible =

      infoPanel.panel &&

      !infoPanel.panel.classList.contains(
        'hidden'
      );

    if (

      informationVisible ||

      followed

    ) {

      resetView();

      return true;
    }

    // ==============================================
    // PRIORITY 7: MAIN SOLAR SYSTEM
    // ==============================================

    // Nothing internal is open.
    // Let Android show its premium exit dialog.

    return false;
  }

  // ================================================
  // RESIZE HANDLING
  // ================================================

  window.addEventListener(

    'resize',

    () => {

      const w =
        window.innerWidth;

      const h =
        window.innerHeight;

      camera.aspect = w / h;
      if (followed && !surface && !explorerModeActive) frameGlobe();

      camera.updateProjectionMatrix();

      renderer.setSize(w, h);

      composer?.setSize(w, h);

      bloomPass?.setSize(w, h);
    }
  );

  // ================================================
  // RENDER TIMER
  // ================================================

  const timer = new THREE.Timer();

  let dateAccum = 1;

  // ================================================
  // SIMULATION DATE READOUT
  // ================================================

  function refreshDateReadout() {

    const d =
      new Date(epochMs + simMs);

    const ist =
      new Intl.DateTimeFormat(

        hud.getLanguage() + '-IN',

        {

          timeZone: 'Asia/Kolkata',

          year: 'numeric',

          month: 'short',

          day: '2-digit',

          hour: '2-digit',

          minute: '2-digit',

          second: '2-digit',

          hour12: false,
        }

      ).format(d);

    hud.setDate(
      `${ist} IST`, playing && speedIndex === 0 && Math.abs(d.getTime() - Date.now()) < 2000
    );
  }

  // ================================================
  // RENDER LOOP
  // ================================================

  function animate() {

    timer.update();

    if (explorerGame?.scienceSession) return;
    const elapsed = timer.getDelta();
    const dt = Math.min(elapsed, 0.1);
    if (!document.hidden && elapsed < 1) adaptiveQuality.update(elapsed);

    // ==============================================
    // MARS SURFACE MODE
    // ==============================================

    if (surface) {

      surface.render(

        renderer,

        dt
      );

      return;
    }

    // ==============================================
    // GRAPHICS AND TWEENS
    // ==============================================



    updateTweens(dt);

    // ==============================================
    // SIMULATION CLOCK
    // ==============================================

    if (playing && !explorerModeActive) {

      simMs = Math.min(

        simMs +

          dt *
          1000 *
          SPEED_PRESETS[speedIndex].mult,

        MAX_SIM_MS
      );
    }

    const days =
      daysSinceJ2000();

    // ==============================================
    // UPDATE CELESTIAL OBJECTS
    // ==============================================

    sun.update(

      days,

      scaleAPI,

      dt
    );

    for (const planet of planets) {

      planet.update(

        days,

        scaleAPI
      );
    }

    belt.update(

      days,

      scaleAPI.orbitRadiusOfAU
    );

    constellation.update(

      dt,

      scaleState.mix
    );

    // ==============================================
    // SPACE EXPLORER UPDATE
    // ==============================================

    if (

      explorerGame &&

      explorerGame.state !== 'INACTIVE'

    ) {

      explorerGame.update(dt);

    } else {

      // Keep true-scale clipping safe.

      const near = followed

        ? Math.max(

            Math.min(

              0.005,

              followed.body.radiusWorld * 0.02
            ),

            1e-10
          )

        : 0.005;

      if (camera.near !== near) {

        camera.near = near;

        camera.updateProjectionMatrix();
      }

      followUpdate();

      controls.update();

      if (labelsEnabled) {

        labels.update(

          camera,

          focusSystemId()
        );
      }
    }

    // ==============================================
    // Only show the fictional orbits in the illustrative Earth view.
    exhibits.update(camera,playing ? dt : 0,
      !explorerModeActive && followed?.id === 'earth' && scaleState.mix === 0,
      labelsEnabled && !focusTweenActive);
    exhibits.renderPreview(renderer);

    // FINAL FRAME RENDER
    // ==============================================

    if (composer) {

      composer.render();

    } else {

      renderer.render(

        scene,

        camera
      );
    }

    // ==============================================
    // SIMULATION DATE
    // ==============================================

    dateAccum += dt;

    if (dateAccum > 0.25) {

      dateAccum = 0;

      refreshDateReadout();
    }
  }

  // ================================================
  // INITIAL FRAME
  // ================================================

  updateOrbitVisibility();

  sun.update(

    daysSinceJ2000(),

    scaleAPI,

    0
  );

  for (const planet of planets) {

    planet.update(

      daysSinceJ2000(),

      scaleAPI
    );
  }

  belt.update(

    daysSinceJ2000(),

    scaleAPI.orbitRadiusOfAU
  );

  constellation.update(

    0,

    scaleState.mix
  );

  // ================================================
  // NEW: REGISTER SECURE ANDROID BACK BRIDGE
  // ================================================

  installAndroidBackBridge(
    handleSpaceBack
  );

  // ================================================
  // START RENDERING
  // ================================================

  renderer.setAnimationLoop(
    animate
  );

  document.getElementById('loading')
    .classList.add('hidden');
}

// ==================================================
// START SOLAR SYSTEM
// ==================================================

setTimeout(() => {

  init().catch((err) => {

    console.error(err);

    setStatus(

      err.message ||

      'INITIALIZATION FAILED — SEE CONSOLE'
    );

    const returnLink =
      document.createElement('a');

    returnLink.href =

      'https://shivamonline.gt.tc/student/dashboard.php';

    returnLink.textContent =

      'PJMC Dashboard खोलें';

    returnLink.style.color =
      '#74e0ff';

    document.querySelector('.loading-box')
      ?.append(returnLink);
  });

}, 30);
