import * as THREE from "three";

export function createSpiderDungeon(THREERef, scene, entrance) {
  const T = THREERef || THREE;
  const root = new T.Group();
  root.name = "SPIDER_DUNGEON";
  const cx = entrance.x, frontZ = entrance.z - 1, backZ = frontZ - 61;
  const halfW = 15;
  const stone = new T.MeshStandardMaterial({color:0x34332f,roughness:1,flatShading:true});
  const dark = new T.MeshStandardMaterial({color:0x171916,roughness:1,side:T.DoubleSide});
  const floorMat = new T.MeshStandardMaterial({color:0x292b26,roughness:1});
  const webMat = new T.MeshStandardMaterial({color:0xb8b7a1,transparent:true,opacity:.25,roughness:1,side:T.DoubleSide});
  const rockGeo = new T.IcosahedronGeometry(1,1);
  const floor = new T.Mesh(new T.PlaneGeometry(halfW*2,61),floorMat);
  floor.rotation.x=-Math.PI/2;floor.position.set(cx,.015,(frontZ+backZ)/2);root.add(floor);
  function rock(x,y,z,sx,sy,sz,seed=0){
    const m=new T.Mesh(rockGeo,stone);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(seed*.7,seed*1.3,seed*.31);m.castShadow=true;root.add(m);return m;
  }
  // Broken, irregular cave walls and a jagged ceiling fringe.
  for(let i=0;i<24;i++){
    const z=frontZ-2.2-i*2.45;
    for(const side of [-1,1]){
      const n=Math.sin(i*12.7+side)*.65;
      rock(cx+side*(halfW+.5+n),1.6+(i%3)*.35,z,1.5,2.1+(i%4)*.25,1.7,i*.71+side);
      if(i%2===0)rock(cx+side*(halfW-.2),4.2,z-.5,1.6,1.0,1.8,i*.33);
    }
    if(i%2===0)rock(cx+Math.sin(i*3)*8,5.6,z,1.5,.9,1.5,i*.8);
  }
  for(let i=0;i<34;i++){
    const x=cx+Math.sin(i*8.13)*12.5,z=frontZ-3-(i*1.73)%55;
    const web=new T.Mesh(new T.PlaneGeometry(2.2+(i%3),1.3+(i%4)*.4),webMat);
    web.position.set(x,2.4+(i%4)*.7,z);web.rotation.set(Math.PI/2+(i%3)*.25,i*.8,(i%5)*.12);root.add(web);
  }
  // Stalagmites and stalactites make the chamber read as a natural cavern.
  for(let i=0;i<28;i++){
    const x=cx+Math.sin(i*17.3)*12,z=frontZ-4-(i*2.17)%53,h=.8+(i%5)*.48;
    const spike=new T.Mesh(new T.ConeGeometry(.28+(i%3)*.12,h,5),stone);
    spike.position.set(x,h*.5,z);spike.rotation.z=(i%2?-.12:.12);root.add(spike);
    const top=new T.Mesh(new T.ConeGeometry(.22+(i%3)*.1,h*.8,5),stone);
    top.position.set(x,5.6-h*.4,z);top.rotation.z=Math.PI;root.add(top);
  }
  const glowA=new T.PointLight(0x6b8c69,1.35,26);glowA.position.set(cx-7,3,frontZ-19);root.add(glowA);
  const glowB=new T.PointLight(0x7d7460,1.15,30);glowB.position.set(cx+7,3,frontZ-43);root.add(glowB);
  const entranceLight=new T.PointLight(0x9b8b67,.65,18);entranceLight.position.set(cx,2.5,frontZ+1);root.add(entranceLight);
  scene.add(root);

  const bodyMat=new T.MeshStandardMaterial({color:0x29231f,roughness:.72});
  const legMat=new T.MeshStandardMaterial({color:0x171513,roughness:.62});
  const eyeMat=new T.MeshStandardMaterial({color:0xc64231,emissive:0x5b1008,emissiveIntensity:1.2});
  const fluidMat=new T.MeshStandardMaterial({color:0x72d7b1,emissive:0x1c7053,emissiveIntensity:1.15,roughness:.25});
  const eyeDropMat=new T.MeshStandardMaterial({color:0xc84a38,emissive:0x68150d,emissiveIntensity:1.1,roughness:.2});
  const spiders=[],drops=[];
  let entered=false,wave=0,nextWaveAt=0;
  function cylinderBetween(a,b,r1,r2,material){
    const d=new T.Vector3().subVectors(b,a),mesh=new T.Mesh(new T.CylinderGeometry(r2,r1,d.length(),5),material);
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return mesh;
  }
  function makeSpider(x,z,index){
    const g=new T.Group();g.position.set(x,.22,z);g.rotation.y=Math.random()*Math.PI*2;
    const abdomen=new T.Mesh(new T.SphereGeometry(.27,8,6),bodyMat);abdomen.scale.set(1.2,.82,1.35);abdomen.position.z=-.18;g.add(abdomen);
    const head=new T.Mesh(new T.SphereGeometry(.19,8,6),bodyMat);head.position.z=.22;g.add(head);
    for(let e=0;e<4;e++){const eye=new T.Mesh(new T.SphereGeometry(.045,6,5),eyeMat);eye.position.set((e-1.5)*.075,.055,.37);g.add(eye);}
    const legs=[];
    for(let side of [-1,1])for(let j=0;j<4;j++){
      const pivot=new T.Group();pivot.position.set(side*.13,.02,.16-(j-1.5)*.14);g.add(pivot);
      const upper=new T.Group();pivot.add(upper);
      const end=new T.Vector3(side*(.34+(j%2)*.08),.03,(j-1.5)*.18);
      const knee=new T.Vector3(side*.36,.18,(j-1.5)*.16);
      upper.add(cylinderBetween(new T.Vector3(0,0,0),knee,.045,.033,legMat));
      upper.add(cylinderBetween(knee,end,.033,.018,legMat));
      const joint=new T.Mesh(new T.SphereGeometry(.045,5,4),legMat);joint.position.copy(knee);upper.add(joint);
      legs.push({pivot,phase:j*.9+(side>0?Math.PI:0),side,j});
    }
    scene.add(g);return {group:g,legs,hp:1,speed:.62+(index%4)*.12,phase:index*1.7,dead:false};
  }
  function spawnWave(){
    if(wave>=4)return;
    wave++;
    const count=wave===1?7:wave===2?8:wave===3?9:10;
    for(let i=0;i<count;i++){
      const angle=i/count*Math.PI*2+(wave*.37),radius=7+(i%3)*2.2;
      spiders.push(makeSpider(cx+Math.cos(angle)*radius,frontZ-30+Math.sin(angle)*radius,i+wave*11));
    }
  }
  function isInside(x,z){return Math.abs(x-cx)<halfW+1&&z<frontZ+1&&z>backZ-1;}
  function isBlocked(x,z){
    if(z<frontZ+1&&z>backZ-1&&Math.abs(x-cx)>halfW-1.1)return true;
    if(z<=backZ+1&&Math.abs(x-cx)<halfW)return true;
    return false;
  }
  function dropAt(x,z){
    if(Math.random()>1/3)return;
    const id=Math.random()<.5?'spider_fluid':'spider_eye';
    const mat=id==='spider_fluid'?fluidMat:eyeDropMat;
    const mesh=new T.Mesh(new T.IcosahedronGeometry(.16,1),mat);
    mesh.position.set(x,.42,z);scene.add(mesh);drops.push({id,mesh,phase:Math.random()*6});
  }
  function hitInFront(pos,heading,inventory){
    let best=null,bestDist=2.35;
    const fx=Math.sin(heading),fz=Math.cos(heading);
    for(const s of spiders){if(s.dead)continue;const dx=s.group.position.x-pos.x,dz=s.group.position.z-pos.z,d=Math.hypot(dx,dz),dot=d>0?(dx*fx+dz*fz)/d:1;
      if(d<bestDist&&dot>.12){best=s;bestDist=d;}
    }
    if(!best)return false;
    best.dead=true;scene.remove(best.group);dropAt(best.group.position.x,best.group.position.z);return true;
  }
  function update(dt,pos,time,inventory,save){
    const inRoom=isInside(pos.x,pos.z);
    if(inRoom&&!entered){entered=true;spawnWave();nextWaveAt=time+14;}
    if(inRoom&&wave<4&&spiders.every(s=>s.dead)&&time>nextWaveAt){spawnWave();nextWaveAt=time+17;}
    for(const s of spiders){
      if(s.dead)continue;
      const p=s.group.position,dx=pos.x-p.x,dz=pos.z-p.z,d=Math.hypot(dx,dz)||1;
      const active=inRoom&&d<25;
      if(active){const vx=dx/d,vz=dz/d;p.x+=vx*s.speed*dt;p.z+=vz*s.speed*dt;s.group.rotation.y=Math.atan2(vx,vz);}
      s.phase+=dt*8;
      for(const leg of s.legs){const swing=Math.sin(s.phase+leg.phase)*.24;leg.pivot.rotation.y=swing*leg.side;leg.pivot.rotation.x=Math.cos(s.phase+leg.phase)*.12; }
      s.group.position.y=.22+Math.sin(time*4+s.phase)*.025;
    }
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i];d.mesh.rotation.y+=dt*1.8;d.mesh.position.y=.42+Math.sin(time*3+d.phase)*.07;
      if(Math.hypot(pos.x-d.mesh.position.x,pos.z-d.mesh.position.z)<1.35){
        inventory.push(d.id);if(save)save();
        const label=d.id==='spider_fluid'?'SPIDER FLUID — Used for making high-quality fibre (thread).':'SPIDER EYE — Used in alchemy.';
        showPickup(label);scene.remove(d.mesh);drops.splice(i,1);
      }
    }
  }
  const notice=document.createElement('div');
  notice.style.cssText='position:fixed;z-index:85;left:50%;top:calc(74px + env(safe-area-inset-top));transform:translateX(-50%);max-width:88vw;padding:10px 14px;border:1px solid #8e9d7d;border-radius:7px;background:#111a15ee;color:#e8e2ce;font:800 10px/1.45 system-ui;letter-spacing:.04em;text-align:center;display:none;pointer-events:none';
  document.body.appendChild(notice);let noticeUntil=0;
  function showPickup(message){notice.textContent=message;notice.style.display='block';noticeUntil=performance.now()+3600;}
  function tickNotice(){if(notice.style.display!=='none'&&performance.now()>noticeUntil)notice.style.display='none';}
  const updateBase=update;
  function updateWithNotice(dt,pos,time,inventory,save){updateBase(dt,pos,time,inventory,save);tickNotice();}
  return {root,isInside,isBlocked,update:updateWithNotice,hitInFront,get wave(){return wave;}};
}
