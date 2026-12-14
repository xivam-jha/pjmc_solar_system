import * as THREE from 'three';
import { Rocket } from './Rocket.js';
import { FlightCamera } from './FlightCamera.js';
import { chaseOffset, chaseTarget } from './LunarDeparture.js';

// A separate camera, scene, and craft. The paused mission never receives practice input.
export class FlightPractice {
  constructor(game) {
    this.renderer = game.renderer;
    this.controls = game.controls;
    this.audio = game.audio;
    this.turn = game.maxTurnRate;
    this.cruise = game.maxCruiseSpeed;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x041024);
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 5000);
    this.rocket = new Rocket();
    this.rocket.paintMaterial.color.copy(game.rocket.paintMaterial.color);
    this.rocket.paintMaterial.emissive.copy(this.rocket.paintMaterial.color);
    this.rocket.flameMaterial.uniforms.uSimple.value =
      this.controls.settings.fire === 'simple' || this.controls.settings.battery;
    this.scene.add(this.rocket.root, new THREE.HemisphereLight(0xe5efff, 0xa3b2d6, 2.5));
    const positions = [];
    for (let i = 0; i < (1800 * this.controls.settings.stars) / 100; i++) {
      positions.push(
        ...new THREE.Vector3()
          .randomDirection()
          .multiplyScalar(40 + Math.random() * 240)
          .toArray(),
      );
    }
    const stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)),
      new THREE.PointsMaterial({ size: 0.22, color: 0xcbdfff }),
    );
    this.scene.add(stars);
    this.stars = stars;
    this.geometry = new THREE.TorusGeometry(2.6, 0.06, 6, 48);
    this.material = new THREE.MeshBasicMaterial({ color: 0x82abff });
    for (let i = 1; i <= 18; i++) {
      const ring = new THREE.Mesh(this.geometry, this.material);
      ring.position.set(Math.sin(i * 0.5) * i * 0.6, Math.cos(i * 0.7) * i * 0.25, i * 10);
      this.scene.add(ring);
    }
    this.planetRegistry = new Map();
    this.state = 'FLYING';
    this.speed = this.yaw = this.pitch = 0;
    this.flightCamera = new FlightCamera(this);
    this.camCurrentPos = chaseOffset(this.camera.aspect);
    this.forward = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.offset = new THREE.Vector3();
    this.euler = new THREE.Euler();
  }

  render(dt) {
    const { controls, camera, rocket, flightCamera, renderer } = this;
    if (document.hidden) {
      this.audio.stopEngine();
      this.audio.ambient(false);
      return;
    }
    this.audio.ambient(true);
    if (camera.aspect !== innerWidth / innerHeight) {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    }
    const { yaw, pitch, thrust, brake } = controls.getInput();
    this.yaw = THREE.MathUtils.damp(this.yaw, yaw, 7.5, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, pitch, 7.5, dt);
    rocket.root.rotateY(this.yaw * this.turn * dt);
    rocket.root.rotateX(-this.pitch * this.turn * dt);
    rocket.setVisualBank(controls.settings.autoBank ? -0.4 * this.yaw : 0);
    this.speed = THREE.MathUtils.damp(this.speed, this.cruise * Math.max(0, thrust), brake ? 6 : 2, dt);
    const forward = rocket.getForwardVector(this.forward);
    rocket.position.addScaledVector(forward, this.speed * dt);
    this.stars.position.copy(rocket.position);
    rocket.update(dt, Math.max(0, thrust), 0, false, this.speed / this.cruise);
    this.audio.playEngineThrottle(Math.max(0, thrust), false);
    this.isCockpit = controls.testCockpit;
    rocket.setVisible(!this.isCockpit);
    rocket.getUpVector(camera.up);
    this.euler.set(this.targetFreeLookPitch, -this.targetFreeLookYaw, 0, 'YXZ');
    if (this.isCockpit) {
      rocket.getCockpitWorldPosition(camera.position);
      camera.lookAt(
        this.aim.set(0, 0, 1).applyEuler(this.euler).applyQuaternion(rocket.quaternion).add(camera.position),
      );
    } else {
      flightCamera.offset(chaseOffset(camera.aspect, this.offset).applyEuler(this.euler), dt);
      this.camCurrentPos.copy(this.offset.applyQuaternion(rocket.quaternion)).add(rocket.position);
      this.aim
        .copy(chaseTarget())
        .applyEuler(this.euler)
        .applyQuaternion(rocket.quaternion)
        .add(rocket.position);
      flightCamera.frame(this, this.aim, dt);
    }
    renderer.render(this.scene, camera);
  }

  dispose() {
    this.audio.stopEngine();
    this.audio.ambient(false);
    this.flightCamera.destroy();
    this.rocket.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.scene.clear();
  }
}
