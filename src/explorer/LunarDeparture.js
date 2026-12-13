import * as THREE from 'three';

export const COUNTDOWN = 5;
export const ASCENT = 4;
const RISE = 2;
const TURN = ASCENT - RISE;
const ARRIVAL_SPEED = 3;
const ARM = 12;
const UP = new THREE.Vector3(0, 1, 0);

// Match the straight climb, the start/end derivatives of the cubic turn,
// and the first second of manual flight. All distances are in game units.
const endRate = ARRIVAL_SPEED * TURN / (3 * ARM);
const entryRate = (1 - .4 * endRate) / .6;
const climbSpeed = 3 * ARM * entryRate / TURN;

export function chaseOffset(aspect, out = new THREE.Vector3()) {
  const back = Math.max(3.4, 2.65 / aspect);
  return out.set(back * .22, back * .62, -back);
}

export function chaseTarget(out = new THREE.Vector3()) {
  return out.set(0, .15, 1.8);
}

/** One Earth-relative trajectory, evaluated by elapsed time rather than a
 * frame counter. The launch site is on the lit side, clear of the Moon's
 * orbit. The lateral turn bends toward the Moon, above the planetary plane.
 */
export class LunarDeparture {
  constructor(earth, radius, moon, missions) {
    const sunward = new THREE.Vector3(-earth.x, 0, -earth.z);
    if (sunward.lengthSq() < 1e-8) sunward.set(1,0,0);
    sunward.normalize();
    const lateral = new THREE.Vector3().crossVectors(UP,sunward);
    if (lateral.dot(moon.clone().sub(earth)) < 0) lateral.negate();
    const normal = this.normal = UP.clone().addScaledVector(sunward,.34)
      .addScaledVector(lateral,-.52).normalize();
    const tangent = lateral.projectOnPlane(normal).normalize();
    this.axis = new THREE.Vector3().crossVectors(normal,tangent).normalize();

    this.pad = earth.clone().addScaledVector(normal,radius);
    this.rest = this.pad.clone().addScaledVector(normal,.91);
    const crest = earth.clone().addScaledVector(normal,39);
    this.rise = crest.distanceTo(this.rest);
    const end = crest.clone().addScaledVector(tangent,16);

    // The same route is previewed during pitch-over and scored during play.
    // Aim at the actual first coin, including its offset and any clearance adjustment.
    missions.prepareRoute(end,moon.clone().sub(end).normalize());
    const gold = new THREE.Vector3();
    missions.getActiveWaypointPosition(gold);
    const heading = gold.sub(end).normalize();
    this.arc = new THREE.CubicBezierCurve3(crest,
      crest.clone().addScaledVector(normal,ARM),
      end.clone().addScaledVector(heading,-ARM),end);

    this.position = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.basis = new THREE.Matrix4();
    this.offset = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.scratch = new THREE.Vector3();
    this.sample(0);
  }

  sample(seconds) {
    const time = THREE.MathUtils.clamp(seconds,0,ASCENT);
    if (time <= RISE) {
      const t = time / RISE, k = climbSpeed * RISE / this.rise;
      // Start at rest with zero acceleration, reaching the exact arc velocity.
      const height = this.rise * t**3 * (4-k + (k-3)*t);
      this.speed = this.rise / RISE * t*t * (3*(4-k) + 4*(k-3)*t);
      this.position.copy(this.rest).addScaledVector(this.normal,height);
      this.forward.copy(this.normal);
    } else {
      const t = (time-RISE)/TURN;
      // Integrate a smooth change of rate. u(0)=0, u(1)=1.
      const u = entryRate*t + (endRate-entryRate)*t**4*(1-.6*t);
      const rate = entryRate + (endRate-entryRate)*t**3*(4-3*t);
      const {v0,v1,v2,v3} = this.arc;
      this.arc.getPoint(u,this.position);
      // Use the exact derivative, including at the very last frame.
      this.forward.subVectors(v1,v0).multiplyScalar((1-u)**2)
        .addScaledVector(this.scratch.subVectors(v2,v1),2*(1-u)*u)
        .addScaledVector(this.scratch.subVectors(v3,v2),u*u);
      this.speed = this.forward.length()*3*rate/TURN;
      this.forward.normalize();
    }

    // Keep a continuous dorsal direction even as the nose passes vertical.
    this.right.copy(this.axis).projectOnPlane(this.forward).normalize();
    this.up.crossVectors(this.forward,this.right);
    this.rotation.setFromRotationMatrix(this.basis.makeBasis(this.right,this.up,this.forward));
    return this;
  }

  frameCamera(camera,elapsed) {
    const orbit = THREE.MathUtils.smoothstep(elapsed,0,COUNTDOWN);
    const blend = THREE.MathUtils.smootherstep(elapsed-COUNTDOWN,.18,2.35);
    const azimuth = -1.15 + 1.74*orbit;
    const distance = Math.max(3.15,2.28/camera.aspect);
    // A single camera follows the moving hull. Its last offset, look point
    // and up vector are identical to the gameplay chase camera.
    this.offset.set(Math.sin(azimuth)*distance,Math.cos(azimuth)*distance,.88)
      .lerp(chaseOffset(camera.aspect,this.scratch),blend)
      .applyQuaternion(this.rotation);
    camera.position.copy(this.position).add(this.offset);
    camera.up.set(0,blend,1-blend).normalize().applyQuaternion(this.rotation);
    this.aim.set(0,0,-.08).lerp(chaseTarget(this.scratch),blend)
      .applyQuaternion(this.rotation).add(this.position);
    camera.lookAt(this.aim);
    camera.updateMatrixWorld();
  }
}
