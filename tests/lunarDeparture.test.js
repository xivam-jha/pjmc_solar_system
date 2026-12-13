import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LunarDeparture, ASCENT, COUNTDOWN, chaseOffset, chaseTarget } from '../src/explorer/LunarDeparture.js';
import { MissionManager } from '../src/explorer/Missions.js';
import { clearOfBodies } from '../src/explorer/FlightSafety.js';
import { solarExposure } from '../src/explorer/SolarHeat.js';

function setup(angle, phase) {
  const bodies = new Map();
  function add(id, center, radiusWorld) {
    const mesh = new THREE.Object3D();
    mesh.position.copy(center);
    bodies.set(id, {body:{radiusWorld},surfaceMesh:mesh});
    return center;
  }
  add('sun',new THREE.Vector3(),17.86);
  const earth = add('earth',new THREE.Vector3(Math.cos(angle)*27,0,Math.sin(angle)*27),2.16);
  const moon = add('moon',new THREE.Vector3(4.608*Math.cos(phase),0,4.608*Math.sin(phase))
    .applyAxisAngle(new THREE.Vector3(0,0,1),.409).add(earth),.905);
  const missions = new MissionManager(new THREE.Scene(),bodies);
  missions.startMission('mission_01');
  return {bodies,earth,moon,missions,path:new LunarDeparture(earth,2.16,moon,missions)};
}

test('Departure follows a continuous climb and turn, with no camera cut or change of velocity at handover',()=>{
  const {earth,path,missions} = setup(.7,2.5);
  const camera = new THREE.PerspectiveCamera(50,.56,.12,50000);
  assert.ok(Math.abs(path.pad.distanceTo(earth)-2.16)<1e-7);
  const dt = 1/120;
  let last, view, heading;
  for (let i=0;i<=(COUNTDOWN+ASCENT)*120;i++) {
    const elapsed=i*dt;
    path.sample(elapsed-COUNTDOWN);
    path.frameCamera(camera,elapsed);
    if (i <= COUNTDOWN*120) {
      assert.equal(path.speed,0);
      assert.ok(path.position.distanceTo(path.rest)<1e-8);
    }
    if (last) {
      assert.ok(path.position.distanceTo(last)<.36,'position continuity '+elapsed);
      assert.ok(path.rotation.angleTo(heading)<.09,'heading continuity '+elapsed);
      assert.ok(camera.quaternion.angleTo(view)<.09,'camera continuity '+elapsed);
    }
    last=path.position.clone(); view=camera.quaternion.clone(); heading=path.rotation.clone();
  }
  assert.ok(path.speed>0);
  const expected = path.forward.clone().multiplyScalar(path.speed);
  const previous = path.sample(ASCENT-.0001).position.clone();
  assert.ok(last.clone().sub(previous).multiplyScalar(10000).distanceTo(expected)<.01);
  path.sample(ASCENT);
  const eye=chaseOffset(camera.aspect).applyQuaternion(path.rotation).add(path.position);
  const aim=chaseTarget().applyQuaternion(path.rotation).add(path.position);
  assert.ok(eye.distanceTo(camera.position)<1e-8);
  assert.ok(camera.up.distanceTo(path.up)<1e-8);
  assert.ok(aim.distanceTo(path.aim)<1e-8);
  missions.dispose();
});

test('Lunar departures keep the camera outside Earth and put the actual first Gold in view across orbital phases',()=>{
  for (let i=0;i<6;i++) for (let j=0;j<12;j++) {
    const {path,bodies,earth,moon,missions} = setup(i*Math.PI/3,j*Math.PI/6);
    const camera = new THREE.PerspectiveCamera(50,[.45, .57, 1.78][j%3],.12,50000);
    for (let frame=0;frame<=90;frame++) {
      const time=frame/10;
      path.sample(time-COUNTDOWN);
      path.frameCamera(camera,time);
      assert.ok(clearOfBodies(path.position,bodies,.35),'hull clearance '+[i,j,time]);
      assert.ok(camera.position.distanceTo(earth)>2.28 && camera.position.distanceTo(moon)>1.025,
        'camera clearance '+[i,j,time]);
      const ship = path.position.clone().project(camera);
      assert.ok(Math.abs(ship.x)<.95 && Math.abs(ship.y)<.95 && Math.abs(ship.z)<1,
        'ship out of shot '+[i,j,time,ship.x,ship.y]);
    }
    assert.equal(solarExposure(path.position.length()-17.86,17.86),0);
    assert.ok(clearOfBodies(path.position,bodies,3));
    const first = missions.route[0], screen=first.clone().project(camera);
    assert.ok(first.distanceTo(path.position)>5,'room to take control');
    assert.ok(first.clone().sub(path.position).normalize().dot(path.forward)>.999999);
    assert.ok(Math.abs(screen.x)<.75 && Math.abs(screen.y)<.75 && Math.abs(screen.z)<1,
      'gold out of shot '+[i,j,screen.x,screen.y]);
    missions.previewDeparture(1,camera.position);
    assert.equal(missions.elapsedSeconds,0);
    assert.equal(missions.activeWaypointIndex,0);
    assert.equal(missions.checkpointMeshes.length,5);
    assert.ok(missions.checkpointMeshes[0].position.equals(first));
    let prev=path.position;
    for (const gold of missions.route) {
      for (let n=0;n<=30;n++) assert.ok(clearOfBodies(prev.clone().lerp(gold,n/30),bodies,.35),
        'flight path obstruction '+[i,j,n]);
      prev=gold;
    }
    missions.dispose();
  }
});
