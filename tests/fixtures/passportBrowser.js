import '../../src/science/science.css';
import '../../src/styles.css';
import '../../src/appearance.css';
import '../../src/explorer/MissionTheme.css';
import '../../src/branding.css';
import * as THREE from 'three';
import { brandImage } from '../../src/config/brand.js';
import { ExplorerGame } from '../../src/explorer/ExplorerGame.js';
import { LESSONS } from '../../src/explorer/StudentProgress.js';
import { signPhoto } from '../../src/explorer/SpacePassport.js';
import { SpaceExhibits } from '../../src/ui/SpaceExhibits.js';
import { MarsSurface } from '../../src/objects/MarsSurface.js';

function check(ok, message) { if(!ok) throw Error(message); }
const get = selector => document.querySelector(selector);
const logo = brandImage();
function run() {
  try {
    check(logo.naturalWidth>0,'official logo failed');
    const renderer = new THREE.WebGLRenderer({antialias:true});
    renderer.setSize(400,320);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50,1,.01,1000);
    function planet(id,x,r) {
      const mesh = new THREE.Object3D();
      mesh.position.set(x,0,0);
      return {data:{id},surfaceMesh:mesh,root:mesh,moons:[],radiusWorld:r,getWorldPosition:v=>mesh.getWorldPosition(v)};
    }
    const earth = planet('earth',27,2.16), mars = planet('mars',38,1.7);
    earth.moons.push(planet('moon',32,.88));
    const game = new ExplorerGame(scene,camera,renderer,[earth,mars],planet('sun',0,4),
      {target:new THREE.Vector3(),enabled:true});
    game.audio.muted = true;
    game.openMenu();
    const p = game.progress;
    p.data.name = 'Test <pilot> · शिवम';
    p.visit('earth');
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 320;
    const ctx = canvas.getContext('2d'), output=[];
    const draw = ctx.fillText.bind(ctx);
    ctx.fillText = (...args)=>{ output.push(args[0]); draw(...args); };
    signPhoto(canvas,p);
    check(!output.includes(p.data.name),'name included by default');
    p.completeScience('rover');
    get('.passport-link').click();
    check(get('.pilot-card strong').textContent === p.data.name,'pilot text');
    get('.passport-page input').click();
    signPhoto(canvas,p);
    check(output.includes(p.data.name),'missing opt-in name');
    check(get('.passport-body').scrollWidth <= get('.passport-body').clientWidth+1,'passport overflow');
    get('.passport-stamps .certificate-btn').click();
    check(get('.brand-dialog[open] a')?.href.startsWith('data:image/png;base64,'),'certificate PNG export');
    get('.brand-dialog[open]').close();
    game.handleAndroidBack();
    check(get('.student-diary').style.display==='none','return to mission picker');
    const pilot = get('#student-pilot-name');
    pilot.value = 'New pilot';
    pilot.dispatchEvent(new Event('input'));
    check(!p.data.passport.signPhotos, 'name opt-in survived pilot edit');
    game.startLaunchForMission('mission_01');
    check(game.state==='LAUNCHING','intro did not start');
    for(let i=0;i<40;i++) game.update(.1);
    check(game.launchSeq.vapour.visible && game.missions.elapsedSeconds===0,'vapour or timer');
    const skip = get('.pjmc-skip-intro-btn'), rect=skip.getBoundingClientRect();
    check(document.elementFromPoint(rect.left+8,rect.top+8)===skip,'covered skip');
    if (innerWidth >= 1000) {
      for (let i=0;i<51 && game.state==='LAUNCHING'; i++) game.update(.1);
    } else skip.click();
    check(game.state==='FLYING' && !game.launchSeq.gantryGroup.visible,'countdown or skip to flight');
    game.hud.setCockpitMode(true);
    check(get('.cockpit-pilot').textContent===p.data.name,'cockpit pilot');
    game.hud.setCockpitMode(false);
    game.placeMoonFlag();
    check(game.moonFlag.getObjectByName('Indian tricolour') && game.moonFlag.getObjectByName('PJMC pennant'),'flags');
    const baseViewer = new SpaceExhibits(scene, earth, () => p.data.badges.mission_01 ? p.data.name : '');
    game.hud.callbacks.onLunarBase = () => baseViewer.open(2);
    game.hud.showVictoryModal(game.activeMission,23,null);
    const cert=get('#student-lesson .certificate-btn');
    check(cert.hidden,'premature flight certificate');
    get('#student-lesson').querySelectorAll('button')[LESSONS.mission_01.correct].click();
    check(!cert.hidden && p.stars===3,'earned certificate');
    get('#student-lesson .visit-base').click();
    baseViewer.renderPreview(renderer);
    check(baseViewer.preview.scene.getObjectByName(p.data.name),'signed lunar base');
    check(get('.brand-dialog[open] p').textContent.includes(p.data.name),'landing crew');
    get('.brand-dialog[open]').close();
    const sunlit = new THREE.DirectionalLight(0xffffff,1);
    scene.add(sunlit);
    const exhibits = new SpaceExhibits(scene,earth);
    camera.position.set(27,0,10); camera.up.set(0,1,0); camera.lookAt(27,0,0);
    exhibits.update(camera,.01,true,true);
    check(exhibits.items.length===2,'Earth orbit');
    exhibits.open(0);
    exhibits.renderPreview(renderer);
    const image = get('.brand-dialog[open] canvas').getContext('2d').getImageData(0,0,800,400);
    check(image.data.some((v,i)=>i%4===0 && v>140),'blank station preview');
    get('.brand-dialog[open]').close();
    exhibits.update(camera,.1,false,false);
    check(exhibits.items.every(i=>i.label.hidden && !i.model.visible),'hidden orbits');
    const surface=new MarsSurface(renderer.domElement,()=>{},'en');
    surface.render(renderer,2.5);
    check(surface.rover.name==='PJMC MARS ROVER','surface rover');
    surface.dispose();
    renderer.dispose();
    document.body.dataset.check='passed';
  } catch(error) { document.body.textContent=String(error)+' '+error.stack?.slice(0,280); }
}
if (logo.complete) run(); else logo.onload = logo.onerror = run;
