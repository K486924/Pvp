import * as THREE from "three";

export function createSpiderDungeon(THREERef, scene, entrance, onKill=()=>{}, onPlayerHit=()=>{}) {
  const T=THREERef||THREE, levels=Array(5).fill(null), spiders=[], drops=[];
  const stone=new T.MeshStandardMaterial({color:0x171816,roughness:1,flatShading:true});
  const floorMat=new T.MeshStandardMaterial({color:0x10120f,roughness:1});
  const webMat=new T.MeshStandardMaterial({color:0x55584e,roughness:1,transparent:true,opacity:.16,side:T.DoubleSide});
  const bodySmall=new T.MeshStandardMaterial({color:0x29221d,roughness:.85});
  const bodyBig=new T.MeshStandardMaterial({color:0x3b2920,roughness:.9});
  const legMat=new T.MeshStandardMaterial({color:0x0c0d0c,roughness:.7});
  const eyeMat=new T.MeshStandardMaterial({color:0x8e241c,emissive:0x260400,emissiveIntensity:.8});
  const fluidMat=new T.MeshStandardMaterial({color:0x397e69,roughness:.8});
  const eyeDropMat=new T.MeshStandardMaterial({color:0x71352c,roughness:.8});
  const rockGeo=new T.IcosahedronGeometry(1,1);
  let active=false,currentLevel=1,currentRoom=1,returning=false;
  let lastDamageAt=0;
  const notice=document.createElement('div');
  notice.style.cssText='position:fixed;z-index:85;left:50%;top:calc(74px + env(safe-area-inset-top));transform:translateX(-50%);max-width:88vw;padding:10px 14px;border:1px solid #74796b;border-radius:7px;background:#080a08ee;color:#e8e2ce;font:800 10px/1.45 system-ui;letter-spacing:.04em;text-align:center;display:none;pointer-events:none';
  document.body.appendChild(notice);let noticeUntil=0;
  function tell(message){notice.textContent=message;notice.style.display='block';noticeUntil=performance.now()+3000;}
  function tickNotice(){if(notice.style.display!=='none'&&performance.now()>noticeUntil)notice.style.display='none';}
  function roomQuota(level,room){return 10+(room-1)*10+(level-1)*5;}
  function makeLevel(level){
    const root=new T.Group();root.name='SPIDER_DUNGEON_LEVEL_'+level;
    const cx=1000+(level-1)*120,front=52,back=-52,width=17;
    const floor=new T.Mesh(new T.PlaneGeometry(width*2,108),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(cx,.01,0);root.add(floor);
    function rock(x,y,z,sx,sy,sz,seed){const m=new T.Mesh(rockGeo,stone);m.position.set(cx+x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(seed*.7,seed*1.3,seed*.31);root.add(m);return m;}
    // Long, unlit tunnel: irregular rock walls and a low broken ceiling.
    for(let i=0;i<42;i++){
      const z=front-2.5-i*2.5;
      for(const side of [-1,1]){
        const n=Math.sin(i*12.7+side)*.6;
        rock(side*(width+.3+n),1.6+(i%3)*.25,z,1.5,2.1+(i%4)*.2,1.8,i*.71+side);
        if(i%2===0)rock(side*(width-.4),4.3,z-.4,1.7,.9,1.8,i*.33);
      }
      if(i%3===0)rock(Math.sin(i*3)*11,5.1,z,1.2,.8,1.4,i*.8);
    }
    // Three chambers are separated by narrow central passages.
    for(const z of [17,-17]){
      rock(-10,2.1,z,7,2.5,.9,level+z);
      rock(10,2.1,z,7,2.5,.9,level-z);
      for(let i=0;i<5;i++){
        const x=cx-14+i*7;
        if(Math.abs(x-cx)>3.1)rock(x,4.7,z,1.5,.9,1.2,i+level);
      }
    }
    for(let i=0;i<60;i++){
      const x=(Math.sin(i*8.13)*14),z=front-3-(i*1.73)%101;
      const web=new T.Mesh(new T.PlaneGeometry(1.5+(i%4),.8+(i%3)*.5),webMat);
      web.position.set(cx+x,2.2+(i%4)*.65,z);web.rotation.set(Math.PI/2+(i%3)*.2,i*.8,(i%5)*.1);root.add(web);
    }
    for(let i=0;i<44;i++){
      const x=Math.sin(i*17.3)*14,z=front-4-(i*2.17)%100,h=.7+(i%5)*.38;
      const spike=new T.Mesh(new T.ConeGeometry(.22+(i%3)*.1,h,5),stone);
      spike.position.set(cx+x,h*.5,z);root.add(spike);
      const top=new T.Mesh(new T.ConeGeometry(.2+(i%3)*.1,h*.8,5),stone);
      top.position.set(cx+x,5.2-h*.4,z);top.rotation.z=Math.PI;root.add(top);
    }
    scene.add(root);
    const rooms=[];
    for(let room=1;room<=3;room++){
      const z=room===1?34:room===2?0:-34,count=roomQuota(level,room),spawns=[];
      for(let i=0;i<count;i++){
        const angle=i/count*Math.PI*2+(room*.37),radius=5+(i%5)*1.8;
        spawns.push({x:cx+Math.cos(angle)*radius,z:z+Math.sin(angle)*radius*0.72,big:i%7===0});
      }
      rooms.push({room,count,kills:0,spawns,unlocked:room===1});
    }
    return {root,cx,front,back,width,rooms};
  }
  function getLevel(level){if(!levels[level-1])levels[level-1]=makeLevel(level);return levels[level-1];}
  function cylinderBetween(a,b,r1,r2,material,parent){
    const d=new T.Vector3().subVectors(b,a),mesh=new T.Mesh(new T.CylinderGeometry(r2,r1,d.length(),5),material);
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());parent.add(mesh);return mesh;
  }
  function makeSpider(x,z,index,big,level,room){
    const g=new T.Group();g.position.set(x,.18,z);g.rotation.y=Math.random()*Math.PI*2;
    const scale=big?1.55:.68,body=big?bodyBig:bodySmall;
    const abdomen=new T.Mesh(new T.SphereGeometry(.27,8,6),body);abdomen.scale.set(1.2,.82,1.35);abdomen.position.z=-.18;g.add(abdomen);
    const head=new T.Mesh(new T.SphereGeometry(.19,8,6),body);head.position.z=.22;g.add(head);
    for(let e=0;e<4;e++){const eye=new T.Mesh(new T.SphereGeometry(big?.052:.035,6,5),eyeMat);eye.position.set((e-1.5)*.075,.055,.37);g.add(eye);}
    const legs=[];
    for(const side of [-1,1])for(let j=0;j<4;j++){
      const pivot=new T.Group();pivot.position.set(side*.13,.02,.16-(j-1.5)*.14);g.add(pivot);
      const end=new T.Vector3(side*(.34+(j%2)*.08),.03,(j-1.5)*.18),knee=new T.Vector3(side*.36,.18,(j-1.5)*.16);
      cylinderBetween(new T.Vector3(),knee,.045,.033,legMat,pivot);cylinderBetween(knee,end,.033,.018,legMat,pivot);
      const joint=new T.Mesh(new T.SphereGeometry(.045,5,4),legMat);joint.position.copy(knee);pivot.add(joint);
      legs.push({pivot,phase:j*.9+(side>0?Math.PI:0),side,j});
    }
    g.scale.setScalar(scale);scene.add(g);
    return {group:g,legs,hp:big?2:1,maxHp:big?2:1,big,speed:(big?.75:1.2)+(index%4)*.1,phase:index*1.7,dead:false,respawnAt:0,level,room,spawnX:x,spawnZ:z,lunge:0,attackCooldown:Math.random()*1.5,hitDone:false};
  }
  function spawnRoom(level,room){
    const data=getLevel(level),r=data.rooms[room-1];
    for(let i=0;i<r.spawns.length;i++){
      const p=r.spawns[i],s=makeSpider(p.x,p.z,i,p.big,level,room);spiders.push(s);
    }
  }
  function enter(level=1,room=1){
    currentLevel=Math.max(1,Math.min(5,level));currentRoom=Math.max(1,Math.min(3,room));active=true;returning=false;
    const d=getLevel(currentLevel),r=getLevel(currentLevel).rooms[currentRoom-1];
    if(!r.spawned){r.spawned=true;spawnRoom(currentLevel,currentRoom);}
    tell('DUNGEON · LEVEL '+currentLevel+' · ROOM '+currentRoom);
    return {x:d.cx,y:0,z:currentRoom===1?42:currentRoom===2?8:-26,heading:Math.PI};
  }
  function leave(){active=false;returning=true;return {x:entrance.x,y:0,z:entrance.z+5,heading:Math.PI};}
  function getRoom(){return getLevel(currentLevel).rooms[currentRoom-1];}
  function getRoomCenter(){const d=getLevel(currentLevel);return {x:d.cx,z:currentRoom===1?34:currentRoom===2?0:-34};}
  function isInside(x,z){if(!active)return false;const d=getLevel(currentLevel);return Math.abs(x-d.cx)<d.width+2&&z<d.front+2&&z>d.back-2;}
  function isBlocked(x,z){
    if(!active)return false;
    const d=getLevel(currentLevel),localX=x-d.cx;
    if(Math.abs(localX)>d.width-1.1)return true;
    if(z>d.front-1||z<d.back+1)return true;
    for(const gateZ of [17,-17]){
      if(Math.abs(z-gateZ)<.8&&Math.abs(localX)>2.6)return true;
      if(Math.abs(z-gateZ)<.8&&Math.abs(localX)<2.6){
        const previous=gateZ===17?1:2,room=getLevel(currentLevel).rooms[previous-1];
        if(room.kills<room.count)return true;
      }
    }
    return false;
  }
  function dropAt(x,z){
    if(Math.random()>1/3)return;
    const id=Math.random()<.5?'spider_fluid':'spider_eye',mat=id==='spider_fluid'?fluidMat:eyeDropMat;
    const mesh=new T.Mesh(new T.IcosahedronGeometry(.14,1),mat);mesh.position.set(x,.35,z);scene.add(mesh);drops.push({id,mesh,phase:Math.random()*6});
  }
  function hitInFront(pos,heading,inventory){
    if(!active)return false;
    let best=null,bestDist=2.4;const fx=Math.sin(heading),fz=Math.cos(heading);
    for(const s of spiders){if(s.dead||s.level!==currentLevel||s.room!==currentRoom)continue;
      const dx=s.group.position.x-pos.x,dz=s.group.position.z-pos.z,d=Math.hypot(dx,dz),dot=d>0?(dx*fx+dz*fz)/d:1;
      if(d<bestDist&&dot>.05){best=s;bestDist=d;}
    }
    if(!best)return false;
    best.hp--;
    if(best.hp<=0){
      best.dead=true;best.respawnAt=performance.now()/1000+10;scene.remove(best.group);
      const room=getLevel(currentLevel).rooms[currentRoom-1];room.kills++;
      onKill(3,{level:currentLevel,room:currentRoom,big:best.big});
      tell('SPIDER DEFEATED · +3 XP');
      dropAt(best.group.position.x,best.group.position.z);
      if(room.kills>=room.count){tell('ROOM '+currentRoom+' CLEARED · PASSAGE OPEN');if(currentRoom<3)getLevel(currentLevel).rooms[currentRoom].unlocked=true;else tell('LEVEL '+currentLevel+' EXIT UNLOCKED');}
      return {killed:true,xp:3,big:best.big};
    }
    tell('LARGE SPIDER · HIT AGAIN');
    return {killed:false,xp:0,big:best.big};
  }
  function update(dt,pos,time,inventory,save){
    tickNotice();if(!active)return 0;
    const d=getLevel(currentLevel),room=getRoom();let damage=0;
    for(const s of spiders){
      if(s.level!==currentLevel||s.room!==currentRoom)continue;
      if(s.dead&&time>=s.respawnAt){
        s.dead=false;s.hp=s.maxHp;s.group.position.set(s.spawnX,.18,s.spawnZ);s.group.rotation.y=Math.random()*Math.PI*2;scene.add(s.group);
      }
      if(s.dead)continue;
      const p=s.group.position,dx=pos.x-p.x,dz=pos.z-p.z,dist=Math.hypot(dx,dz)||1,vx=dx/dist,vz=dz/dist;
      s.attackCooldown=Math.max(0,s.attackCooldown-dt);
      if(s.lunge>0){
        const speed=s.big?5.5:7.2;p.x+=vx*speed*dt;p.z+=vz*speed*dt;s.lunge=Math.max(0,s.lunge-dt);
        if(s.lunge<.12&&!s.hitDone&&dist<1.65){s.hitDone=true;damage+=s.big?16:8;}
      }else if(dist<14){
        if(dist>1.1){p.x+=vx*s.speed*dt;p.z+=vz*s.speed*dt;s.group.rotation.y=Math.atan2(vx,vz);}const roomMin=s.room===1?18:s.room===2?-16:-51,roomMax=s.room===1?51:s.room===2?16:-18;p.x=T.MathUtils.clamp(p.x,d.cx-14,d.cx+14);p.z=T.MathUtils.clamp(p.z,roomMin+1,roomMax-1);
        if(dist<5.5&&s.attackCooldown<=0){s.lunge=s.big?.42:.3;s.attackCooldown=s.big?2.6:1.9;s.hitDone=false;}
      }
      s.phase+=dt*(s.big?6:9);
      for(const leg of s.legs){const swing=Math.sin(s.phase+leg.phase)*.28;leg.pivot.rotation.y=swing*leg.side;leg.pivot.rotation.x=Math.cos(s.phase+leg.phase)*.16;}
      s.group.position.y=.18+Math.sin(time*4+s.phase)*.025;
    }
    if(damage>0){onPlayerHit(damage);tell('SPIDER ATTACK · -'+damage+' HEALTH');}
    for(let i=drops.length-1;i>=0;i--){
      const drop=drops[i];drop.mesh.rotation.y+=dt*1.8;drop.mesh.position.y=.35+Math.sin(time*3+drop.phase)*.06;
      if(Math.hypot(pos.x-drop.mesh.position.x,pos.z-drop.mesh.position.z)<1.35){
        inventory.push(drop.id);if(save)save();tell(drop.id==='spider_fluid'?'SPIDER FLUID COLLECTED':'SPIDER EYE COLLECTED');scene.remove(drop.mesh);drops.splice(i,1);
      }
    }
    return damage;
  }
  function isLevelExit(x,z){if(!active)return false;const d=getLevel(currentLevel);return currentRoom===3&&getRoom().kills>=getRoom().count&&Math.abs(x-d.cx)<2.2&&z<d.back+5;}
  function isRoomGate(x,z){if(!active)return 0;const d=getLevel(currentLevel);if(currentRoom===1&&getRoom().kills>=getRoom().count&&z<14&&z>0)return 2;if(currentRoom===2&&getRoom().kills>=getRoom().count&&z< -20&&z> -40)return 3;return 0;}
  function advanceRoom(){
    if(currentRoom<3){currentRoom++;const d=getLevel(currentLevel),r=getRoom();if(!r.spawned){r.spawned=true;spawnRoom(currentLevel,currentRoom);}tell('ROOM '+currentRoom+' · '+r.count+' SPIDERS');return {x:d.cx,y:0,z:currentRoom===2?12:-22,heading:Math.PI};}
    if(currentLevel<5){const oldLevel=currentLevel,old=getLevel(oldLevel);scene.remove(old.root);for(const spider of spiders)if(spider.level===oldLevel){scene.remove(spider.group);spider.dead=true;}for(let i=spiders.length-1;i>=0;i--)if(spiders[i].level===oldLevel)spiders.splice(i,1);for(let i=drops.length-1;i>=0;i--){const drop=drops[i];if(Math.abs(drop.mesh.position.x-old.cx)<old.width+3){scene.remove(drop.mesh);drops.splice(i,1);}}currentLevel++;currentRoom=1;const d=getLevel(currentLevel),r=getRoom();if(!r.spawned){r.spawned=true;spawnRoom(currentLevel,currentRoom);}tell('LEVEL '+currentLevel+' · DESCENDING');return {x:d.cx,y:0,z:42,heading:Math.PI};}
    active=false;tell('FIVE LEVELS COMPLETE');return null;
  }
  function returnToEntrance(){const p=leave();return p;}
  return {enter,leave,advanceRoom,returnToEntrance,isInside,isBlocked,isLevelExit,isRoomGate,update,hitInFront,get active(){return active;},get level(){return currentLevel;},get room(){return currentRoom;},get levels(){return levels;}};
}
