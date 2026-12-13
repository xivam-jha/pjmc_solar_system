import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.localStorage = {getItem:()=>null};
const { StudentProgress } = await import('../src/explorer/StudentProgress.js');
const { orbitalModel, lunarBase, marsRover, researchCentre, disposeModel } =
  await import('../src/objects/SpaceModels.js');
delete globalThis.localStorage;

test('Migrate a diary, keep local IDs stable and gate new certificates on completion', () => {
  let saved = JSON.stringify({name:'Pilot',badges:{mission_01:true},photos:[{title:'Earth',image:'data:image/jpeg;base64,AA=='}]});
  globalThis.localStorage = {getItem:()=>saved,setItem:(_,v)=>{saved=v;}};
  try {
    const p = new StudentProgress();
    const pilot = p.data.passport.pilot;
    assert.equal(p.data.passport.signPhotos,false);
    assert.equal(p.data.photos.length,1);
    assert.match(pilot,/^[A-F0-9]{16}$/);
    p.visit('earth');
    const issued = p.certificate('mission_01');
    assert.ok(issued.code);
    assert.equal(issued.medal,null);
    assert.equal(p.certificate('constructor'),null);
    assert.equal(p.certificate('free_flight'),null);
    assert.equal(p.certificate('mission_02'),null);
    p.recordFlight('mission_02',{seconds:24});
    assert.equal(p.certificate('mission_02'),null);
    p.award('mission_02');
    const second = p.certificate('mission_02');
    assert.equal(second.medal,'Gold');
    assert.notEqual(second.code,issued.code);
    assert.equal(p.certificate('docking'),null);
    p.completeScience('docking');
    assert.equal(p.stars,6);
    p.data.passport.signPhotos=true;
    p.save();
    const restored = new StudentProgress();
    assert.equal(restored.data.passport.signPhotos,true);
    assert.equal(restored.data.passport.pilot,pilot);
    assert.deepEqual(restored.certificate('mission_01'),issued);
    assert.deepEqual(restored.certificate('docking'),p.certificate('docking'));
    assert.equal(restored.data.passport.visits.earth,p.data.passport.visits.earth);
    assert.equal(restored.data.photos.length,1);
    localStorage.setItem = () => { throw Error('full'); };
    assert.equal(restored.completeScience('rover'),false);
    assert.ok(restored.certificate('rover'));
  } finally { delete globalThis.localStorage; }
});

test('Each educational model has bounded geometry and independent cleanup',()=>{
  const scene = new THREE.Scene();
  for (const model of [orbitalModel(),orbitalModel(true),lunarBase('Pilot'),marsRover(),researchCentre()]) {
    scene.add(model);
    const box = new THREE.Box3().setFromObject(model);
    assert.ok(!box.isEmpty());
    let triangles=0, draws=0;
    model.traverse(o=>{
      if (!o.isMesh) return;
      draws++;
      assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite));
      triangles+=(o.geometry.index?.count || o.geometry.attributes.position.count)/3;
    });
    assert.ok(draws<=7,model.name+' '+draws);
    assert.ok(triangles<5000,model.name+' '+triangles);
    disposeModel(model);
    assert.equal(scene.children.length,0);
  }
});
