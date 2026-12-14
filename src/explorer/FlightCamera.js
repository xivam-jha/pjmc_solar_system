import * as THREE from 'three';
import { clamp } from './FlightPreferences.js';
import { chaseOffset } from './LunarDeparture.js';

// Local model convention: approximately 36 m nose to engine for PJMC-01.
// Planet radii and orbital separations in the educational view use other scales.
export function cameraRange(distance) {
  const metres = 20 * distance;
  return metres < 1000 ? Math.round(metres) + ' m' : (metres / 1000).toFixed(2) + ' km';
}

export class FlightCamera {
  constructor(game) {
    this.game = game;
    this.points = new Map();
    this.center = new THREE.Vector3();
    this.delta = new THREE.Vector3();
    this.overhead = new THREE.Vector3();
    this.attitude = new THREE.Quaternion();
    this.axis = new THREE.Vector3(0, 0, 1);
    this.scratch = new THREE.Vector3();
    this.abort = new AbortController();
    this.bind(game.renderer.domElement);
    const viewport = game.renderer.domElement.ownerDocument?.defaultView;
    viewport?.addEventListener(
      'resize',
      () => {
        this.cancel();
        if (!this.hasZoomed) this.configure();
      },
      { signal: this.abort.signal },
    );
    this.reset();
  }

  get prefs() {
    return this.game.controls.settings;
  }
  get normal() {
    return chaseOffset(this.game.camera.aspect, this.scratch).length();
  }
  get limit() {
    const camera = this.game.camera;
    return 310 / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect));
  }

  reset(departure = false) {
    this.cancel();
    this.configure();
    this.distance = departure ? this.normal : this.target;
    this.overview = 0;
    this.banner = 0;
  }
  configure() {
    this.hasZoomed = false;
    this.target = clamp(
      ((this.normal * this.prefs.distance) / 100) * (this.prefs.camera === 'wide' ? 3 : 1),
      1.75,
      this.limit,
    );
  }

  zoom(logScale) {
    this.hasZoomed = true;
    this.target = clamp(this.target * Math.exp(logScale), 1.75, this.limit);
    this.banner = 2;
  }

  cancel() {
    const g = this.game;
    this.points.clear();
    this.lastTap = null;
    g.isFreeLooking = false;
    g.targetFreeLookYaw = g.targetFreeLookPitch = 0;
  }

  bind(canvas) {
    const g = this.game;
    const options = { passive: false, signal: this.abort.signal };
    const flying = () => g.state === 'FLYING';
    const gap = () => {
      const [a, b] = this.points.values();
      return Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    };
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (!flying() || this.points.size >= 2 || e.button !== 0) return;
        e.preventDefault();
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {}
        this.points.set(e.pointerId, { x: e.clientX, y: e.clientY, time: e.timeStamp, moved: 0 });
        if (this.points.size === 2) {
          this.prevGap = gap();
          this.lastTap = null;
          for (const p of this.points.values()) p.moved = Infinity;
        }
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const p = this.points.get(e.pointerId);
        if (!flying() || !p) return;
        e.preventDefault();
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        p.moved += Math.hypot(dx, dy);
        if (this.points.size === 2) {
          const next = gap();
          if (this.prefs.pinch && !g.isCockpit)
            this.zoom(Math.log(this.prevGap / next) * (0.55 + this.prefs.zoomSpeed * 0.024));
          this.prevGap = next;
        } else if (Number.isFinite(p.moved) && p.moved > 4 && this.points.size === 1) {
          g.isFreeLooking = true;
          const gain = 0.001 + this.prefs.orbitSpeed * 0.00009;
          g.targetFreeLookYaw += dx * gain;
          g.targetFreeLookPitch = clamp(g.targetFreeLookPitch + dy * gain, -1.25, 1.25);
        }
      },
      options,
    );
    const release = (e) => {
      const p = this.points.get(e.pointerId);
      if (!p) return;
      this.points.delete(e.pointerId);
      if (
        e.type === 'pointerup' &&
        this.prefs.doubleTap &&
        !g.isCockpit &&
        p.moved < 8 &&
        e.timeStamp - p.time < 280
      ) {
        const last = this.lastTap;
        if (last && e.timeStamp - last.time < 330 && Math.hypot(last.x - p.x, last.y - p.y) < 32) {
          this.target = this.normal;
          this.banner = 2;
          this.lastTap = null;
        } else this.lastTap = { time: e.timeStamp, x: p.x, y: p.y };
      } else this.lastTap = null;
      if (!this.points.size) {
        g.isFreeLooking = false;
        g.targetFreeLookYaw = g.targetFreeLookPitch = 0;
      }
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(type, release, options);
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!flying() || g.isCockpit) return;
        e.preventDefault();
        const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
        this.zoom(clamp(pixels, -280, 280) * (0.001 + this.prefs.zoomSpeed * 0.00002));
      },
      options,
    );
  }

  offset(base, dt) {
    this.target = Math.min(this.target, this.limit);
    this.distance = Math.exp(
      THREE.MathUtils.damp(Math.log(this.distance), Math.log(this.target), 15 - this.prefs.smooth * 0.11, dt),
    );
    this.overview = THREE.MathUtils.smoothstep(this.distance / this.limit, 0.18, 0.92);
    return base.setLength(this.distance);
  }

  // Pull the orbit camera above the ecliptic for the wide view, then ease back
  // into the chase heading. Keep the camera outside every displayed sphere.
  frame(g, aim, dt) {
    const position = g.camera.position.copy(g.camCurrentPos);
    const rocket = g.rocket.position;
    const wide = this.overview;
    if (wide > 0) {
      this.overhead.set(0, 0.94, 0.34).normalize().multiplyScalar(this.distance);
      this.delta.copy(position).sub(rocket);
      this.attitude.setFromUnitVectors(this.delta.normalize(), this.scratch.copy(this.overhead).normalize());
      this.attitude.slerp(IDENTITY, 1 - wide);
      this.delta.applyQuaternion(this.attitude).multiplyScalar(this.distance);
      position
        .copy(rocket)
        .multiplyScalar(1 - wide)
        .add(this.delta);
    }
    aim.lerp(rocket, 1 - THREE.MathUtils.smoothstep(this.distance / this.normal, 0.35, 1));
    aim.multiplyScalar(1 - wide);
    const avoid = (center, radius) => {
      this.delta.subVectors(position, center);
      if (this.delta.lengthSq() >= radius * radius) return;
      if (this.delta.lengthSq() < 1e-9) this.delta.set(0, 1, 0);
      position.copy(center).add(this.delta.setLength(radius));
    };
    avoid(rocket, 1.6);
    for (const entry of g.planetRegistry.values()) {
      entry.surfaceMesh.getWorldPosition(this.center);
      avoid(this.center, entry.body.radiusWorld + 0.2);
    }
    g.camera.up.lerp(this.axis.set(0, 1, 0), wide).normalize();
    g.camera.lookAt(aim);
    this.banner = Math.max(0, this.banner - dt);
  }
  destroy() {
    this.abort.abort();
    this.cancel();
  }
}
const IDENTITY = new THREE.Quaternion();
