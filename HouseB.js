// HouseB.js — compact peasant cottage interior. Standalone module; mirrors HouseA's runtime API.
import * as THREE from "three";

const H = 4.2, T = .3, DOOR_H = 3.0;
const ROOMS = { main: { x0: -5.5, x1: 5.5, z0: -5.5, z1: 5.5 } };

export function initHouseB(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(0, -100, 0);
  const SC = opts.scale ?? 1.4, autoDoors = opts.autoDoors !== false;
  const root = new THREE.Group();
  root.name = "HOUSE_B_INTERIOR";
  root.position.copy(origin); root.scale.setScalar(SC); root.visible = false; scene.add(root);

  const colliders = [], doors = [], lights = [], flames = [];
  let active = false, restore = [];
  const mat = (c, r = .9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const oak = mat(0x382719), darkWood = mat(0x24180f), wood = mat(0x76502f), woodLight = mat(0x9a7047);
  const plaster = mat(0xd0c1a0), stone = mat(0x77736a), stoneLight = mat(0xaaa092), iron = mat(0x292a29,.55,.65);
  const cream = mat(0xe4d9bf), blanket = mat(0x7c5542), soot = mat(0x171513), clay = mat(0x9b5d3d);
  const ceramic = mat(0xd8d0bd,.48), ceramicBlue = mat(0x526b78,.42), brass = mat(0x9b783d,.42,.62);
  const floorMat = mat(0x735337), roofMat = mat(0x55483a), glass = new THREE.MeshBasicMaterial({color:0x9bb7c0});
  const flameMat = new THREE.MeshBasicMaterial({color:0xff8a24}), flameCore = new THREE.MeshBasicMaterial({color:0xffd27a});
  const glowMat = new THREE.MeshBasicMaterial({color:0xffa044,transparent:true,opacity:.18,depthWrite:false});
  const boxGeo = new THREE.BoxGeometry(1,1,1), sphereGeo = new THREE.SphereGeometry(1,10,8);
  function box(parent, material, w,h,d,x,y,z, ry=0) {
    const o = new THREE.Mesh(boxGeo, material); o.position.set(x,y,z); o.scale.set(w,h,d); o.rotation.y=ry; o.castShadow=true; o.receiveShadow=true; parent.add(o); return o;
  }
  function cylinder(parent, material, rt,rb,h,x,y,z,n=12) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),material); o.position.set(x,y,z); o.castShadow=true; parent.add(o); return o;
  }
  function sphere(parent, material, r,x,y,z,sx=1,sy=1,sz=1) {
    const o=new THREE.Mesh(sphereGeo,material); o.position.set(x,y,z); o.scale.set(r*sx,r*sy,r*sz); parent.add(o); return o;
  }
  function solid(x0,z0,x1,z1,door=null) { colliders.push({x0,z0,x1,z1,door}); }
  function furniture(x,z,w,d) { solid(x-w/2,z-d/2,x+w/2,z+d/2); }
  function wallX(z,x0,x1) {
    box(root,plaster,x1-x0,H,T,(x0+x1)/2,H/2,z);
    box(root,oak,x1-x0+.08,.22,T+.08,(x0+x1)/2,H-.11,z);
    box(root,oak,x1-x0+.08,.18,T+.08,(x0+x1)/2,.09,z);
    solid(x0,z-T/2,x1,z+T/2);
  }
  function wallZ(x,z0,z1) {
    box(root,plaster,T,H,z1-z0,x,H/2,(z0+z1)/2);
    box(root,oak,T+.08,.22,z1-z0+.08,x,H-.11,(z0+z1)/2);
    box(root,oak,T+.08,.18,z1-z0+.08,x,.09,(z0+z1)/2);
    solid(x-T/2,z0,x+T/2,z1);
  }
  // Timber-framed cottage shell. Entrance is centered on the south (+Z) wall.
  box(root,floorMat,11,.2,11,0,-.1,0);
  box(root,roofMat,11,.2,11,0,H+.1,0);
  wallX(-5.5,-5.5,5.5); wallZ(-5.5,-5.5,5.5); wallZ(5.5,-5.5,5.5);
  // Front wall split around a wide doorway.
  wallX(5.5,-5.5,-1.15); wallX(5.5,1.15,5.5);
  box(root,plaster,2.3,H-DOOR_H,T,0,(H+DOOR_H)/2,5.5);
  box(root,oak,2.55,.2,T+.1,0,H-.1,5.5);
  for (const x of [-1.25,1.25]) box(root,oak,.18,DOOR_H,T+.12,x,DOOR_H/2,5.5);
  const pivot=new THREE.Group(); pivot.position.set(-1.08,0,5.5); root.add(pivot);
  box(pivot,woodLight,2.05,DOOR_H-.1,.12,1.025,(DOOR_H-.1)/2,0);
  for(let i=1;i<5;i++) box(pivot,oak,.035,DOOR_H-.16,.14,2.05*i/5,(DOOR_H-.1)/2,0);
  for(const y of [.45,1.45,2.45]) box(pivot,iron,1.95,.1,.15,1.025,y,.02);
  sphere(pivot,iron,.075,1.78,1.4,.1);
  const door={axis:"x",pivot,swing:-1,progress:0,target:0,manual:false,cx:0,cz:5.5}; doors.push(door);
  solid(-1.15,5.35,1.15,5.65,door);

  // Small glazed windows with thick timber frames.
  function windowAt(x,z,rot=0) {
    const g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=rot; root.add(g);
    box(g,glass,1.45,1.35,.035,0,2.05,0);
    for(const sx of [-1,1]) box(g,oak,.09,1.55,.12,sx*.77,2.05,.02);
    for(const sy of [1.32,2.78]) box(g,oak,1.65,.09,.12,0,sy,.02);
    box(g,oak,.055,1.35,.13,0,2.05,.04); box(g,oak,1.45,.055,.13,0,2.05,.04);
    box(g,woodLight,1.8,.12,.35,0,1.34,.12);
  }
  windowAt(-5.48,-1.4,Math.PI/2); windowAt(5.48,-2.1,-Math.PI/2);

  // One large shared bed, built to human scale and kept clear of the entrance path.
  const bed=new THREE.Group(); bed.position.set(2.65,0,-2.95); root.add(bed);
  box(bed,darkWood,3.25,.34,2.55,0,.25,0);
  for(const x of [-1.48,1.48]) for(const z of [-1.12,1.12]) {
    box(bed,oak,.16,1.0,.16,x,.55,z);
    sphere(bed,woodLight,.11,x,1.08,z);
  }
  box(bed,wood,3.18,.16,2.5,0,.48,0);
  box(bed,cream,3.02,.22,2.32,0,.65,0);
  box(bed,blanket,2.05,.13,2.34,-.42,.81,0);
  box(bed,cream,2.12,.07,.14,-.42,.9,0);
  for(const z of [-.68,.68]) box(bed,cream,.72,.18,.62,1.02,.84,z);
  box(bed,oak,3.35,.18,.16,0,1.12,-1.22);
  furniture(2.65,-2.95,3.35,2.65);

  // Cooking alcove: stone hearth, iron pot and wood store. No chimney.
  const hx=-3.65, hz=-2.35;
  box(root,stone,2.8,3.1,1.25,hx,1.55,-4.75);
  box(root,stoneLight,2.25,.18,1.4,hx,.16,-4.05);
  box(root,soot,1.45,1.65,.08,hx,.95,-4.08);
  box(root,soot,1.6,.08,1.35,hx,.12,-3.95);
  box(root,iron,1.12,.06,.85,hx,.42,-3.9);
  // Hearth fire and low amber light.
  const f1=new THREE.Mesh(new THREE.ConeGeometry(.24,.78,7),flameMat); f1.position.set(hx,.72,-3.92); root.add(f1);
  const f2=new THREE.Mesh(new THREE.ConeGeometry(.13,.53,7),flameCore); f2.position.set(hx,.67,-3.9); root.add(f2);
  flames.push({a:f1,b:f2,base:.78,phase:0});
  const pot=cylinder(root,iron,.34,.42,.42,hx,.83,-3.55,12); pot.rotation.x=.12;
  cylinder(root,wood,.43,.43,.08,hx,1.08,-3.55,12);
  box(root,iron,.05,.48,.05,hx-.52,.8,-3.55); box(root,iron,.05,.48,.05,hx+.52,.8,-3.55);
  box(root,glowMat,2.8,.02,2.0,hx,.025,-3.75);
  solid(-5.25,-5.35,-2.05,-3.45);

  // A compact preparation counter beside the hearth: only practical cooking props.
  box(root,oak,1.85,.82,.72,-2.25,.43,-1.75);
  box(root,woodLight,1.98,.12,.82,-2.25,.9,-1.75);
  for(const x of [-2.85,-1.65]) box(root,darkWood,.1,.82,.1,x,.43,-1.75);
  box(root,cream,.48,.05,.38,-2.55,1.0,-1.72);
  cylinder(root,clay,.15,.13,.22,-1.98,1.08,-1.72,10);
  cylinder(root,woodLight,.2,.2,.035,-1.98,1.21,-1.72,10);

  furniture(-2.25,-1.75,2.0,.9);

  // Dining table with simple sturdy legs and a place setting.
  const dining = new THREE.Group(); dining.position.set(.35,0,1.65); root.add(dining);
  box(dining,oak,2.35,.16,1.35,0,.82,0);
  box(dining,woodLight,2.28,.07,1.28,0,.94,0);
  for(const x of [-1.02,1.02]) for(const z of [-.52,.52])
    box(dining,darkWood,.13,.78,.13,x,.39,z);
  // Two simple benches tucked along the long sides.
  for(const z of [-1.02,1.02]) {
    box(dining,wood,1.85,.14,.38,0,.48,z);
    for(const x of [-.78,.78]) box(dining,darkWood,.1,.46,.1,x,.23,z);
  }
  // Plates, bowls and cups on the tabletop.
  for(const x of [-.62,.62]) {
    cylinder(dining,ceramic,.22,.22,.035,x,.995,-.22,20);
    cylinder(dining,ceramicBlue,.105,.105,.07,x,1.045,-.22,16);
    cylinder(dining,ceramic,.105,.105,.12,x,1.04,.28,14);
  }
  furniture(.35,1.65,2.55,2.25);

  // Wall-mounted kitchen rack: stacked plates, bowls and hanging utensils.
  box(root,oak,1.85,.12,.42,-4.95,2.25,-.15);
  box(root,woodLight,1.92,.09,.46,-4.95,2.34,-.15);
  for(const x of [-5.72,-4.95,-4.18]) {
    cylinder(root,ceramic,.19,.19,.045,x,2.48,-.15,18);
    cylinder(root,ceramicBlue,.135,.135,.035,x,2.52,-.15,18);
  }
  // Small open shelf below the plates for bowls and cups.
  box(root,wood,1.65,.09,.34,-4.95,1.72,-.15);
  for(const x of [-5.48,-4.95,-4.42]) {
    cylinder(root,ceramic,.12,.15,.16,x,1.84,-.15,12);
  }
  // Iron hooks with a ladle, spoon and cooking fork.
  box(root,oak,1.55,.12,.12,-4.95,1.35,-.12);
  for(let i=0;i<3;i++) {
    const x=-5.45+i*.5;
    box(root,brass,.035,.24,.035,x,1.18,-.12);
    sphere(root,brass,.065,x,1.04,-.12,.7,1.35,.7);
    box(root,iron,.045,.34,.045,x,1.0,-.12);
  }

  // A small wood basket and a stack of split logs beside the cooking alcove.
  cylinder(root,woodLight,.36,.28,.42,-4.65,.22,-2.0,10);
  for(let i=0;i<4;i++) {
    const log=cylinder(root,wood,.09,.09,1.05,-4.65+i*.12,.55,-1.95,8);
    log.rotation.z=Math.PI/2;
  }
  // Minimal warm practical lighting; no decorative clutter.
  const ambient=new THREE.HemisphereLight(0xffe5c2,0x40352b,.52); root.add(ambient);
  const fireLight=new THREE.PointLight(0xff9b4b,65,15,2); fireLight.position.set(hx,1.1,-3.5); root.add(fireLight); lights.push({light:fireLight,base:65,phase:0});
  const bedLight=new THREE.PointLight(0xffd5a0,12,10,2); bedLight.position.set(2.5,2.6,-2.4); root.add(bedLight); lights.push({light:bedLight,base:12,phase:1});

  const spawnLocal=new THREE.Vector3(0,0,3.75), exitLocal=new THREE.Vector3(0,0,5.0);
  const toLocal=p=>new THREE.Vector3((p.x-origin.x)/SC,(p.y-origin.y)/SC,(p.z-origin.z)/SC);
  function isBlocked(wx,wz,r=.48) {
    r/=SC; const x=(wx-origin.x)/SC,z=(wz-origin.z)/SC;
    for(const c of colliders) {
      if(c.door&&c.door.progress>=.55) continue;
      const px=Math.max(c.x0,Math.min(x,c.x1)),pz=Math.max(c.z0,Math.min(z,c.z1));
      if((x-px)**2+(z-pz)**2<r*r) return true;
    }
    return false;
  }
  function nearestDoor(wp,maxD=3.4) {
    const p=toLocal(wp); let best=null,bd=maxD/SC;
    for(const d of doors) { const dd=Math.hypot(p.x-d.cx,p.z-d.cz); if(dd<bd){bd=dd;best=d;} }
    return best;
  }
  function interact(wp) { const d=nearestDoor(wp); if(!d)return false; d.manual=!d.manual; return true; }
  function isAtExit(wp,r=1.3*SC) {
    const p=toLocal(wp); return active&&Math.hypot(p.x-exitLocal.x,p.z-exitLocal.z)*SC<r&&Math.abs(p.y)*SC<3;
  }
  function constrainCamera(cam,target) {
    const t=toLocal(target),c=toLocal(cam.position);
    const lim=[[-5.15,5.15],[.35,H-.3],[-5.15,5.15]],tv=[Math.max(lim[0][0],Math.min(lim[0][1],t.x)),t.y,Math.max(lim[2][0],Math.min(lim[2][1],t.z))],cv=[c.x,c.y,c.z];
    let k=1;
    for(let i=0;i<3;i++){const d=cv[i]-tv[i];if(Math.abs(d)<1e-5)continue;if(cv[i]>lim[i][1])k=Math.min(k,(lim[i][1]-tv[i])/d);else if(cv[i]<lim[i][0])k=Math.min(k,(lim[i][0]-tv[i])/d);}
    k=Math.max(.15,k);cam.position.set(origin.x+(tv[0]+(cv[0]-tv[0])*k)*SC,origin.y+(tv[1]+(cv[1]-tv[1])*k)*SC,origin.z+(tv[2]+(cv[2]-tv[2])*k)*SC);return cam;
  }
  function update(dt,playerWorld,time,dayTime) {
    if(!active)return;
    flames.forEach(f=>{const s=.85+Math.sin(time*9+f.phase)*.14;f.a.scale.y=s;f.b.scale.y=s*.8;f.a.rotation.y+=dt*.7;});
    lights.forEach(v=>{v.light.intensity=v.base*(1+.045*Math.sin(time*8+v.phase));});
    for(const d of doors) {
      if(autoDoors&&playerWorld){const p=toLocal(playerWorld),dist=Math.hypot(p.x-d.cx,p.z-d.cz);if(dist<1.9)d.target=1;else if(dist>2.6)d.target=d.manual?1:0;}
      else d.target=d.manual?1:0;
      d.progress=THREE.MathUtils.damp(d.progress,d.target,6,dt);d.pivot.rotation.y=d.swing*1.5*d.progress;
    }
  }
  function inside(o){for(let p=o;p;p=p.parent)if(p===root)return true;return false;}
  function enter(){
    if(active)return;active=true;root.visible=true;restore=[];
    scene.traverse(o=>{if(!o.isLight||inside(o))return;if(o.isDirectionalLight){const v=o.visible;o.visible=false;restore.push(()=>o.visible=v);}else if(o.isHemisphereLight){const v=o.intensity;o.intensity*=.2;restore.push(()=>o.intensity=v);}});
  }
  function leave(){if(!active)return;active=false;root.visible=false;restore.forEach(f=>f());restore=[];for(const d of doors){d.progress=0;d.target=0;d.manual=false;d.pivot.rotation.y=0;}}
  function warmup(renderer,camera){const v=root.visible;root.visible=true;renderer.compile(scene,camera);root.visible=v;}
  function dispose(){leave();scene.remove(root);boxGeo.dispose();sphereGeo.dispose();for(const m of [oak,darkWood,wood,woodLight,plaster,stone,stoneLight,iron,cream,blanket,soot,clay,ceramic,ceramicBlue,brass,floorMat,roofMat,glass,flameMat,flameCore,glowMat])m.dispose();}
  return {
    id:"house_b",group:root,origin,floorY:origin.y,ceilingHeight:H*SC,scale:SC,rooms:ROOMS,doors,
    bounds:new THREE.Box3(new THREE.Vector3(-5.5,0,-5.5).multiplyScalar(SC).add(origin),new THREE.Vector3(5.5,6.6,5.5).multiplyScalar(SC).add(origin)),
    spawn:{position:spawnLocal.clone().multiplyScalar(SC).add(origin),heading:Math.PI,camYaw:Math.PI},
    exit:{position:exitLocal.clone().multiplyScalar(SC).add(origin),radius:1.3*SC,returnPosition:opts.returnPosition?opts.returnPosition.clone():null},
    get active(){return active;},enter,leave,update,isBlocked,isAtExit,interact,nearestDoor,constrainCamera,setDayTime(){},warmup,dispose
  };
}
export default initHouseB;
