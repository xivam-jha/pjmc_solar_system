import * as THREE from 'three';
import { bodyName, language } from '../science/language.js';
import { cameraRange } from './FlightCamera.js';
import { FlightTrail } from './FlightTrail.js';
import { heatLevel } from './SolarHeat.js';
import { t } from './FlightText.js';
import { icon } from './MissionIcons.js';

const hot = new THREE.Color(0xff300b);
const setText = (el, value) => {
  if (el.textContent !== value) el.textContent = value;
};
const pad = (n) => String(n).padStart(2, '0');

export class FlightView {
  constructor(game) {
    this.g = game;
    this.trail = new FlightTrail(game.scene);
    this.point = new THREE.Vector3();
    this.world = new THREE.Vector3();
    this.center = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.names = new Map();
    const add = (cls, parent = this.root) => {
      const el = document.createElement('div');
      el.className = cls;
      parent.append(el);
      return el;
    };
    this.root = add('flight-readouts', game.hud.root);
    this.banner = add('flight-distance');
    this.alert = add('solar-alert');
    this.arrow = add('solar-turn', this.alert);
    this.arrow.innerHTML = icon('pointer', 23);
    this.head = add('solar-title', this.alert);
    this.head.setAttribute('role', 'status');
    this.meters = add('solar-meters', this.alert);
    this.altitude = add('solar-altitude', this.alert);
    this.fact = add('solar-fact');
    this.craft = add('flight-craft');
    this.needle = add('flight-heading', this.craft);
    this.needle.innerHTML = icon('pointer', 13);
    add('flight-tag', this.craft).textContent = 'PJMC-01';
    this.goal = add('flight-goal');
    this.gold = add('flight-gold');
    this.time = add('flight-time', game.hud.telemetryEl.querySelector('.pjmc-hud-left'));
    this.fps = add('flight-fps');
    for (const id of game.planetRegistry.keys()) this.names.set(id, add('flight-name'));
    this.reset();
  }

  configure(persisted = true) {
    const { hud, controls } = this.g,
      p = controls.settings;
    for (const key of ['speed', 'health', 'coins', 'range', 'timer'])
      hud.root.classList.toggle('no-' + key, !p[key]);
    hud.root.style.setProperty('--flight-opacity', p.hudOpacity / 100);
    hud.root.style.setProperty('--flight-size', p.textSize / 100);
    this.fps.hidden = !p.showFPS;
    let notice = hud.pauseModalEl.querySelector('.fc-storage');
    if (!persisted && !notice) {
      notice = document.createElement('p');
      notice.className = 'fc-storage';
      notice.textContent = t('session');
      hud.pauseModalEl.querySelector('h2').after(notice);
    } else if (persisted) notice?.remove();
  }

  reset() {
    this.peak = this.level = this.nextAlarm = this.factTime = this.frames = 0;
    this.shield = 100;
    this.glow = null;
    this.configure();
    this.trail.reset();
    this.g.rocket.paintMaterial.emissive.copy(this.g.rocket.paintMaterial.color);
    this.g.rocket.paintMaterial.emissiveIntensity = 0.42;
    this.suspend();
  }

  suspend() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.trail.line.visible = false;
    this.g.hud.root.classList.remove('solar-active', 'zoom-active');
    this.g.audio.ambient(false);
    if (this.vibrating) navigator.vibrate?.(0);
    this.vibrating = false;
  }

  project(node, world) {
    const q = this.point.copy(world).project(this.g.camera);
    node.hidden = Math.abs(q.z) > 1 || Math.abs(q.x) > 0.96 || Math.abs(q.y) > 0.95;
    if (!node.hidden)
      node.style.transform =
        'translate(' +
        Math.round(((q.x + 1) * innerWidth) / 2) +
        'px,' +
        Math.round(((1 - q.y) * innerHeight) / 2) +
        'px) translate(-50%,-50%)';
    return !node.hidden;
  }

  heading(el, dir) {
    dir.transformDirection(this.g.camera.matrixWorldInverse);
    // The camera looks down -Z. A vector pointing directly behind needs a U-turn.
    const turn = Math.hypot(dir.x, dir.y) < 0.08 ? (dir.z > 0 ? Math.PI : 0) : Math.atan2(dir.x, dir.y);
    el.style.transform = 'rotate(' + turn + 'rad)';
  }

  navigation(target, wp) {
    const g = this.g,
      p = g.controls.settings,
      m = g.activeMission;
    const d = g.flightCamera.distance;
    const zoomed = !g.isCockpit && d > g.flightCamera.normal * 2.3;
    this.trail.sample(g.rocket.position, zoomed && p.trail && !p.battery);
    this.craft.hidden = this.goal.hidden = this.gold.hidden = true;
    if (zoomed && p.marker && this.project(this.craft, g.rocket.position)) {
      this.heading(this.needle, g.rocket.getForwardVector(this.dir));
    }
    const targetId = m?.id !== 'free_flight' && !m?.kind ? m?.target : null;
    const name = (id) => bodyName(language(), id) || t(id);
    if (zoomed && p.navigation) {
      if (targetId && this.project(this.goal, target)) setText(this.goal, name(targetId));
      if (wp && this.project(this.gold, wp)) setText(this.gold, m.kind ? t('objective') : 'PJMC Gold');
    }
    const occupied = [];
    for (const [id, el] of this.names) {
      if (
        !p.names ||
        (id === targetId && !this.goal.hidden) ||
        (g.planetRegistry.get(id).body.isMoon && id !== 'moon')
      ) {
        el.hidden = true;
        continue;
      }
      const entry = g.planetRegistry.get(id);
      entry.surfaceMesh.getWorldPosition(this.world);
      if (!this.project(el, this.world)) continue;
      const x = (this.point.x * innerWidth) / 2,
        y = (this.point.y * innerHeight) / 2;
      if (occupied.some(([a, b]) => Math.abs(x - a) < 64 && Math.abs(y - b) < 20)) el.hidden = true;
      else {
        occupied.push([x, y]);
        setText(el, name(id));
      }
    }
  }

  solar(dt, exposure) {
    const g = this.g,
      p = g.controls.settings,
      heat = g.solarHeat;
    const level = heatLevel(heat);
    const cooling = exposure <= 0;
    const alarm = level > 0 && !cooling;
    const visible = alarm || (p.showHeat && heat > 0);
    // The shield meter recovers during cooling and never affects steering or damage.
    this.shield = Math.min(100 - heat, this.shield + (cooling ? dt * 22 : 0));
    this.alert.hidden = !visible;
    this.g.hud.root.classList.toggle('solar-active', visible);
    const glow = p.effects && !p.battery ? Math.max(0, (heat - 45) / 55) : 0;
    if (glow !== this.glow) {
      this.glow = glow;
      this.root.style.setProperty('--heat', glow);
      const paint = g.rocket.paintMaterial;
      paint.emissive.copy(paint.color).lerp(hot, glow);
      paint.emissiveIntensity = 0.42 + glow * 0.65;
    }
    this.nextAlarm -= dt;
    if (alarm && (level > this.level || this.nextAlarm <= 0)) {
      this.nextAlarm = [0, 3, 1.8, 0.85, 0.48][level];
      if (p.alarms && p.sound && p.master && p.warning) {
        g.audio.playBeep(340 + level * 125, 0.15, 'warning');
        if (level >= 2 && p.vibration && navigator.vibrate) {
          this.vibrating = navigator.vibrate(Math.round(p.vibration * 0.35 * level));
        }
      }
    }
    this.level = alarm ? level : 0;
    if (cooling && heat > 0 && p.facts && !g.controls.prefs.learned && this.peak >= 25) {
      this.factTime = 7;
      g.controls.prefs.learned = true;
      g.controls.prefs.persist();
      setText(this.fact, t('fact'));
    }
    this.peak = heat === 0 ? 0 : Math.max(this.peak || 0, heat);
    if (!visible) this.factTime = Math.max(0, this.factTime - dt);
    this.fact.hidden = visible || this.factTime <= 0 || !p.facts;
    if (!visible) return;
    this.alert.dataset.level = cooling ? '0' : String(Math.max(1, level));
    setText(this.head, t(cooling ? 'cooling' : level ? 'warning' + level : 'sun'));
    this.meters.hidden = this.altitude.hidden = !p.showHeat && level < 3;
    const center = g.sun.getWorldPosition(this.center);
    const radius = g.sun.radiusWorld;
    const altitude =
      (Math.max(0, g.rocket.position.distanceTo(center) / radius - 1) * g.sun.data.diameterKm) / 2;
    setText(
      this.meters,
      t('heat') + ' ' + Math.floor(heat) + '%  ·  ' + t('shield') + ' ' + Math.ceil(this.shield) + '%',
    );
    setText(this.altitude, t('surface') + ' ≈ ' + Math.round(altitude).toLocaleString('en-IN') + ' km');
    this.arrow.hidden = cooling;
    this.heading(this.arrow, this.dir.subVectors(g.rocket.position, center));
  }

  update(dt, exposure, target, wp) {
    const g = this.g,
      fc = g.flightCamera,
      p = g.controls.settings;
    if (this.root.hidden) {
      this.root.hidden = false;
      this.fpsStart = performance.now();
      this.frames = 0;
      g.audio.ambient(true);
    }
    g.camera.updateMatrixWorld();
    this.navigation(target, wp);
    this.solar(dt, exposure);
    const seconds = Math.floor((g.activeMission?.kind ? g.challenges : g.missions).elapsedSeconds || 0);
    setText(this.time, pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60));
    if (p.showFPS) {
      this.frames++;
      const now = performance.now();
      if (now - this.fpsStart >= 600) {
        setText(this.fps, Math.round((1000 * this.frames) / (now - this.fpsStart)) + ' FPS');
        this.frames = 0;
        this.fpsStart = now;
      }
    }
    this.banner.hidden = g.isCockpit || !p.indicator || !fc.banner || !this.alert.hidden;
    g.hud.root.classList.toggle('zoom-active', !this.banner.hidden);
    if (!this.banner.hidden) {
      this.fact.hidden = true;
      const d = g.camera.position.distanceTo(g.rocket.position);
      const key =
        fc.overview > 0.8
          ? 'system'
          : d > 40
            ? 'orbital'
            : d > fc.normal * 1.45
              ? 'wide'
              : d < 2.3
                ? 'extreme'
                : d < fc.normal * 0.85
                  ? 'closeView'
                  : 'chase';
      setText(this.banner, t(key) + '  ·  ≈ ' + cameraRange(d));
    }
  }
  dispose() {
    this.suspend();
    this.trail.dispose();
    this.root.remove();
  }
}
