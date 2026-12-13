import { plaque } from '../objects/SpaceModels.js';
import * as THREE from 'three';

const CAPACITY = 30;
const REPAIR_PER_SECOND = 5;
const UP = new THREE.Vector3(0, 1, 0);

export class RepairDrone {
  constructor(scene) {
    this.group = new THREE.Group();
    this.craft = new THREE.Group();
    this.group.add(this.craft);
    scene.add(this.group);
    const shell = new THREE.MeshStandardMaterial({
      color: 0xe8ecf1, emissive: 0x91a3bf, emissiveIntensity: .55, metalness: .32, roughness: .4,
    });
    const blue = new THREE.MeshBasicMaterial({color: 0x5a7fe0});
    const lamp = new THREE.MeshBasicMaterial({color: 0xacf3ff});
    const body = new THREE.Mesh(new THREE.SphereGeometry(.19, 16, 10), shell);
    body.scale.set(1, .62, 1.2);
    this.craft.add(body);
    this.craft.name = 'PJMC-RD01';
    const id = plaque('PJMC-RD01', .26, .085);
    id.position.set(0,.121,0);
    id.rotation.x = -Math.PI / 2;
    this.craft.add(id);
    const shroud = new THREE.TorusGeometry(.12, .033, 6, 16);
    const hub = new THREE.SphereGeometry(.055, 10, 6);
    for (const x of [-.22, .22]) {
      for (const z of [-.12, .12]) {
        const ring = new THREE.Mesh(shroud, blue);
        ring.position.set(x, 0, z);
        ring.rotation.x = Math.PI / 2;
        const light = new THREE.Mesh(hub, lamp);
        light.position.copy(ring.position);
        this.craft.add(ring, light);
      }
    }
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(.009, .018, 1, 8), lamp);
    this.group.add(this.beam);
    this.goal = new THREE.Vector3();
    this.delta = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.charge = CAPACITY;
    this.recall();
  }

  recall() {
    this.group.visible = false;
    this.beam.visible = false;
    this.braked = false;
  }

  update(dt, rocket, input, speed, hull, safe) {
    if (!safe || hull.health <= 0 || hull.health >= 100 || this.charge <= 0) {
      this.recall();
      return;
    }
    const position = this.craft.position;
    if (!this.group.visible) {
      position.set(.9, .9, 4.5).applyQuaternion(rocket.quaternion).add(rocket.position);
      this.group.visible = true;
    }
    if (input.brake) this.braked = true;
    if (input.thrust > .02 || Math.abs(input.pitch) + Math.abs(input.yaw) > .15) this.braked = false;
    // Rendezvous ahead of the pilot. Once stopped, move to the starboard wing.
    const docking = this.braked && speed < .8;
    if (docking) this.goal.set(.94, .46, .1);
    else this.goal.set(.85, .62, 2.8);
    this.goal.applyQuaternion(rocket.quaternion).add(rocket.position);
    this.delta.subVectors(this.goal, position);
    const distance = this.delta.length();
    // Can catch a cruising ship, and approaches smoothly at close range.
    position.addScaledVector(this.delta, Math.min(1 - Math.exp(-4 * dt), 15 * dt / Math.max(distance, .001)));
    this.craft.quaternion.copy(rocket.quaternion);
    this.beam.visible = docking && position.distanceToSquared(this.goal) < .18 ** 2;
    if (!this.beam.visible) return;

    const amount = Math.min(this.charge, 100 - hull.health, dt * REPAIR_PER_SECOND);
    hull.health += amount;
    this.charge -= amount;
    if (this.charge < 1e-8) this.charge = 0;
    this.goal.set(.66, .03, -.30).applyQuaternion(rocket.quaternion).add(rocket.position);
    this.delta.subVectors(this.goal, position);
    this.beam.position.copy(position).addScaledVector(this.delta, .5);
    this.beam.scale.y = this.delta.length();
    this.beam.quaternion.setFromUnitVectors(UP, this.delta.normalize());
  }

  dispose() {
    const geometries = new Set(), materials = new Set();
    this.group.traverse(node => {
      if (node.isMesh) { geometries.add(node.geometry); materials.add(node.material); }
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => { material.map?.dispose(); material.dispose(); });
    this.group.removeFromParent();
  }
}
