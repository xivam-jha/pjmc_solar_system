import * as THREE from 'three';
import { marsRover, disposeModel } from './SpaceModels.js';

// A local, illustrative crater field. The orbital map remains the full globe.
const craters = [
  [-12, -12, 17], [26, -33, 12], [-37, 24, 10], [3, 31, 6],
  [60, 4, 23], [-61, -45, 20], [14, -69, 19], [-24, 52, 8],
];
function elevation(x, z) {
  let h = 2.3 * Math.sin(x * .045) * Math.cos(z * .038)
    + 1.5 * Math.sin(x * .072 + z * .034) + .23 * Math.sin(z * .38 + x * .21);
  for (const [cx, cz, radius] of craters) {
    const d = Math.hypot(x - cx, z - cz) / radius;
    if (d < 1.7) h += radius * (.14 * Math.exp(-((d - 1) ** 2) * 30) - .27 * Math.max(0, 1 - d * d));
  }
  return h;
}

export class MarsSurface {
  constructor(canvas, leave, lang) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdca481);
    this.scene.fog = new THREE.FogExp2(0xce9070, .009);
    this.camera = new THREE.PerspectiveCamera(62, 1, .12, 600);
    this.camera.rotation.order = 'YXZ';
    this.yaw = -.24; this.pitch = -.12; this.elapsed = 0; this.distance = 0;
    this.abort = new AbortController();
    const geometry = new THREE.PlaneGeometry(360, 360, 160, 160);
    geometry.rotateX(-Math.PI / 2);
    const points = geometry.attributes.position, colors = [], pigment = new THREE.Color();
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i), h = elevation(x, z);
      points.setY(i, h);
      pigment.setHex(0xb66a43).multiplyScalar(.88 + .11 * Math.sin(h * 2 + x * .2) + .06 * Math.cos(z * 2.1));
      colors.push(pigment.r, pigment.g, pigment.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    this.land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    this.scene.add(this.land, new THREE.HemisphereLight(0xffe3bf, 0x814630, 1.5));
    const sun = new THREE.DirectionalLight(0xffdbac, 2.3);
    sun.position.set(-70, 34, -60); this.scene.add(sun);
    // One draw call for the scattered basalt rocks, including their rough
    // silhouettes in the foreground when looking across the crater rim.
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),
      new THREE.MeshStandardMaterial({color: 0x88553f, roughness: 1, flatShading: true}), 480);
    const pose = new THREE.Object3D();
    let seed = 193;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < this.rocks.count; i++) {
      const x = (random() - .5) * 220, z = (random() - .5) * 220;
      const size = .12 + random() ** 3 * 1.45;
      pose.scale.set(size, size * (.48 + random() * .45), size * (.75 + random() * .5));
      pose.rotation.set(random(), random() * 6, random() * .3);
      pose.position.set(x, elevation(x, z) + size * .1, z);
      pose.updateMatrix();
      this.rocks.setMatrixAt(i, pose.matrix);
    }
    this.scene.add(this.rocks);
    this.x = 9; this.z = 20;
    // Align the rover and both tread trails with the landing site's slope.
    this.rover = marsRover();
    const rx = 10.9, rz = 12;
    this.rover.position.set(rx,elevation(rx,rz),rz);
    const terrainNormal = (x,z) => new THREE.Vector3(
      elevation(x-.5,z)-elevation(x+.5,z),1,elevation(x,z-.5)-elevation(x,z+.5)
    ).normalize();
    const up = new THREE.Vector3(0,1,0);
    this.rover.quaternion.setFromUnitVectors(up,terrainNormal(rx,rz));
    this.tracks = new THREE.InstancedMesh(new THREE.BoxGeometry(.32,.074,.11),
      new THREE.MeshBasicMaterial({color:0x80462f}),64);
    const tread = new THREE.Object3D();
    for(let i=0;i<64;i++) {
      const x = rx + (i%2 ? 1 : -1), z = rz-1-Math.floor(i/2)*.28;
      tread.position.set(x,elevation(x,z)+.025,z);
      tread.quaternion.setFromUnitVectors(up,terrainNormal(x,z));
      tread.updateMatrix();
      this.tracks.setMatrixAt(i,tread.matrix);
    }
    this.scene.add(this.rover,this.tracks);
    this.bar = document.createElement('div');
    this.bar.className = 'surface-controls';
    const label = document.createElement('span');
    label.textContent = lang === 'mai' ? 'मंगल · सतहक मॉडल' : lang === 'hi' ? 'मंगल · मॉडल सतह' : 'Mars · terrain model';
    const back = document.createElement('button');
    back.textContent = lang !== 'en' ? '↩ सौरमंडल' : '↩ Solar system';
    const step = document.createElement('button');
    step.textContent = lang === 'mai' ? '↑ आगाँ बढ़ू' : lang === 'hi' ? '↑ आगे बढ़ें' : '↑ Move forward';
    step.onclick = () => { this.distance = 5; };
    back.onclick = leave;
    label.prepend('PJMC MARS ROVER · ');
    this.bar.append(label, step, back);
    document.body.append(this.bar);
    back.focus();
    const on = (el, type, fn) => el.addEventListener(type, fn, { signal: this.abort.signal });
    let pointer = null, lastX = 0, lastY = 0;
    on(canvas, 'pointerdown', event => {
      if (pointer !== null) return;
      pointer = event.pointerId; lastX = event.clientX; lastY = event.clientY;
      canvas.setPointerCapture(pointer);
    });
    on(canvas, 'pointermove', event => {
      if (pointer !== event.pointerId) return;
      this.yaw -= (event.clientX - lastX) * .006;
      this.pitch = THREE.MathUtils.clamp(this.pitch - (event.clientY - lastY) * .006, -1.25, .85);
      lastX = event.clientX; lastY = event.clientY;
    });
    on(canvas, 'lostpointercapture', event => { if (event.pointerId === pointer) pointer = null; });
    on(window, 'keydown', event => {
      if (event.key === 'Escape') leave();
      if (event.key === 'ArrowUp') this.distance = 5;
      if (event.key === 'ArrowLeft') this.yaw += .12;
      if (event.key === 'ArrowRight') this.yaw -= .12;
    });
  }

  render(renderer, dt) {
    this.elapsed += dt;
    const move = Math.min(this.distance, dt * 8);
    this.distance -= move;
    this.x = THREE.MathUtils.clamp(this.x - move * Math.sin(this.yaw), -115, 115);
    this.z = THREE.MathUtils.clamp(this.z - move * Math.cos(this.yaw), -115, 115);
    const descent = Math.max(0, 1 - this.elapsed / 2.3) ** 2;
    this.camera.position.set(this.x, elevation(this.x, this.z) + 2.4 + 55 * descent, this.z);
    this.camera.rotation.set(this.pitch - descent * .8, this.yaw, 0, 'YXZ');
    const aspect = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
    if (this.camera.aspect !== aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.abort.abort(); this.bar.remove();
    disposeModel(this.rover);
    this.tracks.dispose(); disposeModel(this.tracks);
    this.rocks.dispose(); this.rocks.geometry.dispose(); this.rocks.material.dispose();
    this.land.geometry.dispose(); this.land.material.dispose();
  }
}
