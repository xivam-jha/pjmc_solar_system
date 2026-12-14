import * as THREE from 'three';

export function heatLevel(heat) {
  return heat >= 100 ? 4 : heat >= 80 ? 3 : heat >= 50 ? 2 : heat >= 25 ? 1 : 0;
}

// Select a clear ray away from the photosphere. Prefer the local vertical,
// then fan away from the orbital plane to miss nearby planets and moons.
export function escapeDirection(game, outward) {
  const p = game.rocket.position;
  const axis = new THREE.Vector3(0, 1, 0);
  if (Math.abs(axis.dot(outward)) > 0.85) axis.set(1, 0, 0);
  axis.addScaledVector(outward, -axis.dot(outward)).normalize();
  const other = new THREE.Vector3().crossVectors(outward, axis);
  const to = new THREE.Vector3();
  let best = -Infinity,
    direction = outward.clone();
  for (const angle of [0, 0.45, 0.85, 1.22]) {
    for (let i = 0; i < (angle ? 10 : 1); i++) {
      const a = (i * Math.PI) / 5;
      const ray = outward
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(axis, Math.sin(angle) * Math.cos(a))
        .addScaledVector(other, Math.sin(angle) * Math.sin(a));
      let score = 5;
      for (const [id, entry] of game.planetRegistry) {
        if (id === 'sun') continue;
        entry.surfaceMesh.getWorldPosition(to).sub(p);
        const along = to.dot(ray);
        if (along <= 0) continue;
        to.addScaledVector(ray, -Math.min(along, 16));
        score = Math.min(score, to.length() - entry.body.radiusWorld);
      }
      if (score > 1.9) return ray;
      if (score > best) {
        best = score;
        direction = ray;
      }
    }
  }
  return direction;
}

export class EmergencyEscape {
  constructor() {
    this.center = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.reset();
  }
  reset() {
    this.active = false;
    this.shield = 100;
    this.direction = null;
    this.saved = false;
  }
  update(g, dt, exposure, heat) {
    this.saved = false;
    if (exposure > 0) {
      this.shield = Math.min(this.shield, 100 - heat);
      if (heat >= 100 && !this.active && g.controls.settings.escape) {
        const center = g.sun.getWorldPosition(this.center);
        const outward = g.rocket.position.clone().sub(center).normalize();
        if (!outward.lengthSq()) outward.set(0, 1, 0);
        this.direction = escapeDirection(g, outward);
        this.active = true;
        g.departureTime = 0;
        g.pitchRate = g.yawRate = g.rollRate = 0;
        g.controls.releaseInputs();
      }
    } else {
      this.shield = Math.min(100 - heat, this.shield + dt * 22);
      if (this.active && heat <= 65) {
        this.active = false;
        this.saved = true;
        g.controls.releaseInputs();
      }
    }
  }

  steer(g, dt) {
    const q = g.rocket.quaternion;
    const forward = g.rocket.getForwardVector(this.forward);
    const angle = forward.angleTo(this.direction);
    // Rotate only the existing craft. The regular speed, collision, score and
    // mission updates keep running throughout the assisted departure.
    this.rotation.setFromUnitVectors(forward, this.direction).multiply(q);
    q.rotateTowards(this.rotation, g.maxTurnRate * dt);
    return { pitch: 0, yaw: 0, roll: 0, boost: false, brake: angle > 0.45, thrust: angle > 0.45 ? -1 : 0.9 };
  }
}
