import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { brandImage } from '../config/brand.js';
import { flagTexture } from '../explorer/IndianFlag.js';

const pearl = 0xe2eaf2, steel = 0x72869f, dark = 0x192b42;
const copper = 0xe7a14b, blue = 0x3868c8;
const half = Math.PI / 2;

export function disposeModel(group) {
  if (!group) return;
  group.removeFromParent();
  const resources = new Set();
  group.traverse(item => {
    if (item.geometry) resources.add(item.geometry);
    if (item.material) {
      resources.add(item.material);
      if (item.material.map) resources.add(item.material.map);
    }
  });
  resources.forEach(item => item.dispose());
}

// The small decals are rasterized once. Defer the mark when the first page
// is still loading and detach the listener if a flight ends before it arrives.
export function insignia(text, background = '#f1f6ff') {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (background) { ctx.fillStyle = background; ctx.fillRect(0,0,512,128); }
  ctx.fillStyle = '#122747'; ctx.font = '850 74px system-ui';
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#f6f8fe';
  ctx.strokeText(text,318,66,365); ctx.fillText(text,318,66,365);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const image = brandImage();
  const paint = () => { ctx.drawImage(image,4,4,120,120); texture.needsUpdate = true; };
  if (image?.naturalWidth) paint();
  else if (image) {
    image.addEventListener('load',paint,{once:true});
    texture.addEventListener('dispose', () => image.removeEventListener('load',paint));
  }
  return texture;
}

export function plaque(text, width, height) {
  const board = new THREE.Mesh(new THREE.PlaneGeometry(width,height),
    new THREE.MeshBasicMaterial({map:insignia(text),toneMapped:false}));
  board.name = text;
  return board;
}

// Merge stationary metal parts per vehicle, including the individual solar
// cells. Only decals, flags and the beacon need their own draw calls.
function workshop(name) {
  const group = new THREE.Group(), parts = [];
  group.name = name;
  function piece(geometry, color, x, y, z, rx=0, ry=0, rz=0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3);
    for (let n=0; n<colors.count; n++) colors.setXYZ(n,c.r,c.g,c.b);
    geometry.setAttribute('color',colors);
    parts.push(geometry);
  }
  function box(col,w,h,d,...pose) { piece(new THREE.BoxGeometry(w,h,d),col,...pose); }
  function tube(col,r,h,...pose) { piece(new THREE.CylinderGeometry(r,r,h,16),col,...pose); }
  function panel(x,y,z,w,h) {
    box(steel,w+.055,h+.055,.055,x,y,z);
    box(0x142957,w,h,.063,x,y,z);
    for (let i=1;i<7;i++) box(0x739be0,.012,h,.069,x+(i/7-.5)*w,y,z);
    for (let i=1;i<4;i++) box(0x7194d9,w,.012,.069,x,y+(i/4-.5)*h,z);
    box(copper,.035,h,.072,x,y,z);
  }
  function dish(x,y,z,r) {
    tube(steel,.025,.4,x,y-.18,z);
    piece(new THREE.CylinderGeometry(r,r*.24,r*.45,18,1,true),pearl,x,y,z,.45);
    tube(dark,.018,r*1.2,x,y+.07,z+.04,.45);
    tube(copper,.05,.08,x,y+.51*r,z+.25*r,.45);
  }
  function sign(label,w,h,x,y,z,ry=0) {
    const board = plaque(label,w,h);
    board.position.set(x,y,z); board.rotation.y = ry;
    group.add(board);
  }
  function flag(x,y,z,w,brand=false) {
    tube(steel,.018,w*1.8,x,y+.9*w,z);
    const cloth = brand ? plaque('PJMC',w,w*.54) :
      new THREE.Mesh(new THREE.PlaneGeometry(w,w*2/3),new THREE.MeshBasicMaterial({
        map:flagTexture(),side:THREE.DoubleSide,toneMapped:false}));
    cloth.name = brand ? 'PJMC pennant' : 'Indian tricolour';
    cloth.position.set(x+w*.5,y+1.46*w,z);
    group.add(cloth);
    if (brand) {
      const back = cloth.clone(); back.rotation.y = Math.PI; group.add(back);
    }
  }
  function finish() {
    const geometry = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    const material = new THREE.MeshStandardMaterial({
      vertexColors:true, metalness:.28, roughness:.48, side:THREE.DoubleSide,
    });
    // Local reflected light keeps the model legible without lighting any planet.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * 0.42;\n#include <opaque_fragment>');
    };
    const frame = new THREE.Mesh(geometry,material);
    frame.name = name + ' · chassis';
    group.add(frame);
    return group;
  }
  return {box,tube,panel,dish,flag,sign,finish};
}

export function orbitalModel(satellite=false) {
  const name = satellite ? 'PJMC SAT-01' : 'PJMC SPACE STATION';
  const {box,tube,panel,dish,flag,sign,finish} = workshop(name);
  tube(steel,.06,5,0,0,0,0,0,half);
  for (const side of [-1,1]) {
    panel(2.1*side,0,0,2.1,satellite ? .84 : 1.28);
    tube(copper,.15,.18,.94*side,0,0,0,0,half);
  }
  if (satellite) {
    box(copper,1.28,1.05,.92,0,0,0);
    box(steel,1.31,.13,.96,0,-.46,0);
    dish(0,.88,0,.49);
    tube(steel,.026,.84,-.48,.87,0);
  } else {
    tube(pearl,.45,1.78,0,0,0,0,0,half);
    tube(pearl,.29,2.1,0,0,0);
    for (const side of [-1,1]) {
      tube(blue,.31,.14,0,.94*side,0);
      tube(steel,.465,.12,.8*side,0,0,0,0,half);
      tube(dark,.47,.053,.65*side,0,0,0,0,half);
    }
    flag(.47,.35,0,.52);
    dish(-.57,.81,0,.27);
  }
  for (const s of [-1,1]) sign(satellite ? name : 'PJMC',1.16,.31,0,0,.47*s,s<0 ? Math.PI : 0);
  const model = finish();
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.085,8,6),
    new THREE.MeshBasicMaterial({color:0xff7746,toneMapped:false}));
  beacon.position.set(satellite ? -.48 : 0,satellite ? 1.31 : 1.11,0);
  beacon.name = 'Beacon';
  model.add(beacon);
  return model;
}

export function lunarBase(pilot) {
  const {box,tube,panel,dish,flag,sign,finish} = workshop('PJMC LUNAR BASE — 01');
  tube(steel,1.67,.24,0,-.065,0);
  tube(pearl,.77,.58,0,.33,0);
  tube(blue,.8,.08,0,.63,0);
  tube(pearl,.66,.12,0,.73,0);
  for (const s of [-1,1]) {
    box(steel,.07,.55,.08,s*1.15,.3,-.14);
    panel(s*1.15,.63,-.14,.68,.48);
    box(dark,.2,.15,.12,s*.43,.47,.59);
  }
  tube(steel,.034,1.44,0,1.04,-.55);
  dish(0,1.79,-.55,.36);
  flag(-1.3,.05,.7,.65);
  flag(.76,.05,.7,.65,true);
  box(pearl,1.35,.56,.14,0,.35,.78);
  sign('LUNAR BASE — 01',1.3,.28,0,.47,.855);
  sign(pilot,1.18,.2,0,.21,.856);
  return finish();
}

export function marsRover() {
  const {box,tube,dish,sign,flag,finish} = workshop('PJMC MARS ROVER');
  box(pearl,1.48,.52,1.92,0,.91,0);
  box(copper,1.55,.16,1.96,0,1.19,0);
  for (const x of [-1,1]) {
    box(steel,.11,.13,1.8,.83*x,.58,0);
    for (const z of [-.88,0,.88]) {
      tube(dark,.36,.33,x,.36,z,0,0,half);
      tube(steel,.205,.35,x,.36,z,0,0,half);
      tube(copper,.09,.37,x,.36,z,0,0,half);
      tube(steel,.066,.59,x*.71,.36,z,0,0,half);
      box(steel,.08,.5,.08,x*.62,.59,z);
    }
  }
  tube(steel,.07,.92,-.38,1.62,.6);
  box(pearl,.61,.27,.29,-.38,2.08,.6);
  for (const x of [-.52,-.24]) tube(dark,.094,.125,x,2.08,.77,half);
  dish(.42,1.63,.22,.3);
  flag(-.12,1.27,-.73,.69);
  sign('MARS ROVER',1.35,.39,0,.93,.964);
  return finish();
}

export function researchCentre() {
  const {box,tube,flag,sign,finish} = workshop('PJMC SPACE RESEARCH CENTRE');
  box(pearl,1,.34,.52,.28,.07,-.74);
  box(steel,1.04,.05,.55,.28,.26,-.74);
  for (let i=0;i<7;i++) box(blue,.1,.09,.54,-.12+i*.13,.17,-.74);
  flag(.26,.28,-.75,.4);
  tube(steel,.015,.46,-.02,.43,-.81);
  box(pearl,.055,.33,.51,-.35,1.23,0);
  sign('PJMC',.46,.14,-.32,1.24,0,half);
  sign('PJMC-01',.41,.1,0,-.055,.606);
  sign('RESEARCH CENTRE',.86,.18,.28,.03,-1.01,Math.PI);
  for(let i=0;i<6;i++) box(copper,.024,.025,.43,-.301,.12+.18*i,0,i%2 ? .44 : -.44);
  return finish();
}
