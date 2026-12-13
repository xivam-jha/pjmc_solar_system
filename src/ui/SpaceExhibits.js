import * as THREE from 'three';
import { orbitalModel, lunarBase, marsRover, disposeModel } from '../objects/SpaceModels.js';
import { brandDialog } from './brandDialog.js';
import { brandImage } from '../config/brand.js';
import { language, word } from '../science/language.js';

const names = ['PJMC Space Station','PJMC SAT-01','PJMC Lunar Base — 01','PJMC Mars Rover'];
const descriptions = [
  ['Two solar arrays supply the station with electricity. The central module houses the crew.',
   'दो सौर पैनल स्टेशन को बिजली देते हैं। बीच का हिस्सा यात्रियों के रहने के लिए है।',
   'दूटा सौर पैनल स्टेशन केँ बिजली दैत अछि। बीचक भाग यात्री सभक रहबाक लेल अछि।'],
  ['The dish points radio signals toward Earth. The panels convert sunlight into electricity.',
   'एंटीना पृथ्वी की ओर रेडियो संकेत भेजता है। पैनल धूप से बिजली बनाते हैं।',
   'एंटीना पृथ्वी दिस रेडियो संकेत पठबैत अछि। पैनल धूप सँ बिजली बनबैत अछि।'],
  ['The antenna connects the base to Earth. Fly Earth to Moon to see your name at the landing site.',
   'एंटीना बेस को पृथ्वी से जोड़ता है। चाँद का मिशन पूरा करने पर बेस पर आपका नाम दिखेगा।',
   'एंटीना बेस केँ पृथ्वी सँ जोड़ैत अछि। चानक अभियान पूरा कएलापर बेस पर अहाँक नाम देखायत।'],
  ['Six wheels help the rover cross uneven ground. The raised cameras look ahead for rocks.',
   'छह पहिए ऊबड़-खाबड़ ज़मीन पर चलने में मदद करते हैं। ऊँचे कैमरे रास्ते के पत्थर दिखाते हैं।',
   'छह पहिया ऊबड़-खाबड़ जमीन पर चलबामे मदद करैत अछि। ऊपरक कैमरा आगाँक पाथर देखबैत अछि।'],
];

// Illustrative models are separate from celestial bodies, collision targets,
// gravity and the real-scale mode. Nothing needs a second WebGL context.
export class SpaceExhibits {
  constructor(scene, earth, getPilot = () => '') {
    this.getPilot = getPilot;
    this.scene = scene;
    this.earth = earth;
    this.center = new THREE.Vector3();
    this.screen = new THREE.Vector3();
    this.toEarth = new THREE.Vector3();
    this.toModel = new THREE.Vector3();
    this.items = [];
    this.time = 0;
  }
  addButtons(area, bodyId) {
    const indices = {earth:[0,1], moon:[2], mars:[3]}[bodyId] || [];
    for (const index of indices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'info-action-btn';
      btn.textContent = names[index] + ' · 3D';
      btn.onclick = () => this.open(index);
      area.append(btn);
    }
  }
  init() {
    for (let i=0;i<2;i++) {
      const model = orbitalModel(i===1);
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'orbit-tag';
      label.textContent = names[i];
      label.onclick = () => this.open(i);
      label.hidden = true;
      document.body.append(label);
      this.scene.add(model);
      this.items.push({model,label,beacon:model.getObjectByName('Beacon')});
    }
  }
  hide() {
    for (const {model,label} of this.items) {
      model.visible = false;
      label.hidden = true;
    }
  }
  update(camera, dt, enabled, labels) {
    if (!enabled) { this.hide(); return; }
    const radius = this.earth.radiusWorld;
    this.earth.getWorldPosition(this.center);
    const distance = this.toEarth.subVectors(this.center,camera.position).length();
    if (distance > 18*radius) { this.hide(); return; }
    if (!this.items.length) this.init();
    this.time += dt;
    this.toEarth.normalize();
    camera.updateMatrixWorld();
    const p = this.screen;
    let lastX = -Infinity, lastY = -Infinity;
    for (const [i, item] of this.items.entries()) {
      const {model,label,beacon} = item;
      const angle = i ? 2.5 + this.time*.165 : .2 + this.time*.095;
      const orbit = radius * (i ? 1.99 : 1.45);
      const tilt = i ? -.56 : .37;
      model.position.set(Math.cos(angle),Math.sin(angle)*Math.sin(tilt),
        Math.sin(angle)*Math.cos(tilt)).multiplyScalar(orbit).add(this.center);
      model.scale.setScalar(radius*(i ? .052 : .084));
      model.rotation.set(.16,-angle+.4,tilt);
      model.visible = true;
      beacon.material.color.setScalar(.25 + .75*(.5+.5*Math.sin(this.time*3+i)));
      beacon.material.color.g *= .23;
      beacon.material.color.b *= .08;
      if (!labels) { label.hidden = true; continue; }
      p.copy(model.position).project(camera);
      const range = this.toModel.subVectors(model.position,camera.position).length();
      const along = this.toModel.normalize().dot(this.toEarth)*distance;
      const behind = along > 0 && range > along && distance*distance-along*along < radius*radius;
      const x = (p.x+1)*innerWidth/2, y = (1-p.y)*innerHeight/2;
      label.hidden = behind || p.z < -1 || p.z > 1 || x < 76 || x > innerWidth-76 ||
        y < 92 || y > innerHeight-72 || (Math.abs(x-lastX)<150 && Math.abs(y-lastY)<40);
      if (!label.hidden) {
        label.style.transform = `translate(${Math.round(x)}px,${Math.round(y+14)}px) translateX(-50%)`;
        lastX=x; lastY=y;
      }
    }
  }
  pick(ray, bodyDistance=Infinity) {
    let best = bodyDistance, index = -1;
    this.items.forEach(({model},i) => {
      if (!model.visible) return;
      const hit = ray.intersectObject(model,true)[0];
      if (hit && hit.distance < best) { best = hit.distance; index = i; }
    });
    if (index >= 0) this.open(index);
    return index >= 0;
  }

  open(index) {
    if (this.preview) return;
    const dialog = brandDialog(names[index]);
    const t = (...words) => word(language(), ...words);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32,2,.01,100);
    const pilot = index === 2 ? this.getPilot() : '';
    const model = index === 3 ? marsRover() : index === 2 ? lunarBase(pilot || '01') : orbitalModel(index===1);
    const light = new THREE.DirectionalLight(0xfff6e4,2.1);
    light.position.set(3,4,5);
    scene.add(model,light,new THREE.HemisphereLight(0xecf6ff,0x698dbd,1.45));
    scene.background = new THREE.Color(0x09162e);
    const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    model.position.sub(center);
    const pivot = new THREE.Group();
    pivot.add(model); scene.add(pivot);
    pivot.rotation.set(.18,-.32,0,'YXZ');
    camera.position.z = index===3 ? 7.6 : index===2 ? 6.4 : 6.9;
    const canvas = document.createElement('canvas');
    canvas.width = 800; canvas.height = 400; canvas.tabIndex = 0;
    canvas.ariaLabel = t('Drag or use arrow keys to rotate','घुमाने के लिए खींचें या तीर कुंजी दबाएँ','घुमाबय लेल खींचू वा तीर कुंजी दबाउ');
    const caption = document.createElement('small'), details = document.createElement('p');
    caption.textContent = t('Fictional learning model · Drag to rotate','काल्पनिक शैक्षणिक मॉडल · खींचकर घुमाएँ','काल्पनिक शैक्षणिक मॉडल · खींचि कऽ घुमाउ');
    details.textContent = pilot
      ? t('Landing crew','चंद्र दल','चन्द्र दल') + ' · ' + pilot + '  /  PJMC-01'
      : t(...descriptions[index]);
    dialog.append(canvas,caption,details);
    const preview = this.preview = {canvas,scene,camera,dirty:true};
    if (pilot) pivot.rotation.set(.08,0,0);
    const rotate = (dx,dy) => {
      pivot.rotation.y += dx*.012;
      pivot.rotation.x = THREE.MathUtils.clamp(pivot.rotation.x+dy*.012,-1.3,1.3);
      preview.dirty = true;
    };
    let x,y;
    canvas.onpointerdown = e => { x=e.clientX; y=e.clientY; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      rotate(e.clientX-x,e.clientY-y); x=e.clientX; y=e.clientY;
    };
    canvas.onkeydown = e => {
      const delta = {ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
      if (delta) { e.preventDefault(); rotate(...delta); }
    };
    brandImage()?.decode?.().then(()=>{preview.dirty=true;},()=>{});
    dialog.addEventListener('close',() => { this.preview = null; disposeModel(pivot); },{once:true});
    dialog.showModal();
  }

  // Draw on demand just before the normal full frame. Copy the lower left
  // viewport into the dialog while the GPU drawing buffer is still valid.
  renderPreview(renderer) {
    const preview = this.preview;
    if (!preview?.dirty) return;
    const {scene,camera,canvas} = preview;
    const source = renderer.domElement;
    const height = Math.min(400,source.height,Math.floor(source.width/2));
    if (height < 1) return;
    const viewport = renderer.getViewport(new THREE.Vector4());
    const size = height/renderer.getPixelRatio();
    try {
      renderer.setViewport(0,0,size*2,size);
      renderer.render(scene,camera);
      canvas.getContext('2d').drawImage(source,0,source.height-height,height*2,height,0,0,800,400);
      preview.dirty = false;
    } finally { renderer.setViewport(viewport); }
  }
}
