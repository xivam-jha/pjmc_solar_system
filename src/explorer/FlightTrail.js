import * as THREE from 'three';

// A single dynamic line, bounded in memory even in an unlimited free flight.
export class FlightTrail {
  constructor(scene) {
    this.geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(192 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    this.line = new THREE.Line(
      this.geometry,
      new THREE.LineBasicMaterial({
        color: 0x65beff,
        transparent: true,
        opacity: 0.64,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.line.frustumCulled = false;
    this.last = new THREE.Vector3();
    scene.add(this.line);
    this.reset();
  }
  reset() {
    this.count = 0;
    this.line.visible = false;
    this.geometry.setDrawRange(0, 0);
  }
  sample(p, visible) {
    if (this.count && p.distanceTo(this.last) > 4) this.reset();
    if (!this.count || this.last.distanceToSquared(p) > 0.16) {
      if (this.count === this.position.count) {
        this.position.array.copyWithin(0, 3);
        this.count--;
      }
      this.position.setXYZ(this.count++, p.x, p.y, p.z);
      this.position.needsUpdate = true;
      this.geometry.setDrawRange(0, this.count);
      this.last.copy(p);
    }
    this.line.visible = visible && this.count > 1;
  }
  dispose() {
    this.line.removeFromParent();
    this.geometry.dispose();
    this.line.material.dispose();
  }
}
