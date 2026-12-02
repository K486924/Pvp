
(function(){
 const points=[{x:0,z:0},{x:455,z:-500},{x:-610,z:430},{x:110,z:575},{x:-735,z:-340},{x:700,z:235},{x:0,z:-1050},{x:1100,z:0},{x:0,z:1050},{x:-1100,z:0}];
 window.__pbRespawnPickerOpen=false;
 function randomSpawn(){const p=points[Math.floor(Math.random()*points.length)];return {x:Math.max(-WORLD+12,Math.min(WORLD-12,p.x)),z:Math.max(-WORLD+12,Math.min(WORLD-12,p.z))};}
 const root=document.getElementById('pbRespawnPicker'),grid=document.getElementById('pbRespawnClasses');
 window.__pbShowRespawnPicker=function(){
   if(!mp||!dead||window.__pbRespawnPickerOpen)return;
   window.__pbRespawnPickerOpen=true;grid.innerHTML='';
   const icons=['⚔️','🔮','🏹','☠️'];
   CLASSES.forEach((cl,i)=>{const b=document.createElement('button');b.className='pbRespawnClass';b.innerHTML=icons[i]+' '+cl.name+'<small>'+cl.desc+'</small>';b.onclick=()=>respawnAs(i);grid.appendChild(b);});
   root.classList.add('show');
 };
 function respawnAs(clazz){
   save.clazz=clazz;persist();
   const old=player.group.position.clone();
   applyPlayerCustomization();
   const spawn=randomSpawn();
   player.group.position.set(spawn.x,0,spawn.z);
   player.group.visible=true;playerYaw=0;
   dead=false;respawn=0;hp=maxHp;mana=maxMana;boneDust=50;
   blocking=false;blockHeld=false;pend=null;bow=null;dashState=null;stagger=0;barrierT=0;counterT=0;parryT=0;slowT=0;
   $('hint').textContent=HINTS[save.clazz]||'';
   $('mageDrawUI').style.display=(save.clazz===1||save.clazz===3)?'block':'none';
   $('mageDrawUI').classList.toggle('necro',save.clazz===3);
   $('mageLabel').textContent=save.clazz===3?'NECRO PAD':'SPELL PAD';
   root.classList.remove('show');window.__pbRespawnPickerOpen=false;
   setMinimapVisible(true);updateChunks(spawn.x,spawn.z,false);updateHud();
   if(net){
     const packet={k:'class',id:net.id||'h',clazz,color:save.color};
     if(net.host){for(const id in net.conns)net.conns[id].send(packet);}
     else if(net.conn&&net.conn.open)net.conn.send(packet);
   }
   pop('RETURNED AS '+CLASSES[clazz].name);
 }
 // Initial multiplayer spawn points are spread across the map too.
 const _startGame=startGame;
 startGame=function(isMulti){_startGame(isMulti);if(isMulti){const p=randomSpawn();player.group.position.set(p.x,0,p.z);updateChunks(p.x,p.z,false);}};
 // Synchronize class changes across the room.
 const _onNet=onNet;
 onNet=function(m,c){
   if(net&&net.host&&m&&m.k==='class'){
     const r=remotes[m.id];
     if(r){
       const pos=r.obj.group.position.clone();scene.remove(r.obj.group);
       r.clazz=m.clazz|0;r.color=m.color||r.color;r.obj=buildCharacter(r.clazz,r.color);
       setName(r.obj,r.name,'#ffffff');scene.add(r.obj.group);r.obj.group.position.copy(pos);r.obj.group.visible=r.hp>0;
     }
     for(const id in net.conns)if(net.conns[id]!==c)net.conns[id].send(m);
     return;
   }
   _onNet(m,c);
 };
 // Guests receive class changes for the host or another guest.
 const _oldOnNet=onNet;
 onNet=function(m,c){
   if(m&&m.k==='class'&&net&&!net.host){
     const r=remotes[m.id];
     if(r){
       const pos=r.obj.group.position.clone();scene.remove(r.obj.group);
       r.clazz=m.clazz|0;r.color=m.color||r.color;r.obj=buildCharacter(r.clazz,r.color);
       setName(r.obj,r.name,'#ffffff');scene.add(r.obj.group);r.obj.group.position.copy(pos);r.obj.group.visible=r.hp>0;
     }
     return;
   }
   _oldOnNet(m,c);
 };
})();
