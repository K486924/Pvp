
/* ============================================================
   PIXEL BLADE — LIVING KINGDOMS, QUEST CHRONICLES & SOLO PROFILES
   ============================================================ */
(function installLivingWorld(){
  const originalStartGame = startGame;
  const originalUpdate = update;
  const originalNamedUpdate = updateNamedNPCs;
  const originalBossUpdate = updateLocalBoss;
  const originalBeginQuest = beginQuest;
  const originalClaimQuest = claimQuest;
  const residents = [];
  const kingdomGuards = [];
  const guardKingdoms = new Set();
  let saveClock = 0;
  let activeAlarmKingdom = null;

  const PROFILE_KEY = 'pixelblade_solo_profiles_v1';
  const cleanName = n => String(n || 'HERO').trim().toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,16) || 'hero';
  function readProfiles(){
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {}; }
    catch(e){ return {}; }
  }
  function profileKey(){ return cleanName(save.name || $('inName')?.value || 'HERO'); }
  function makeProfile(){
    return {
      version:1, name:save.name || 'HERO', savedAt:Date.now(),
      hero:{clazz:save.clazz,color:save.color,secondaryColor:save.secondaryColor,skin:save.skin,forge:save.forge},
      world:{x:player.group.position.x,z:player.group.position.z,yaw:playerYaw||0},
      stats:{hp,mana,boneDust,score,kills,wave,high:save.high},
      quest:{stage:questState.stage,defId:questState.defId,completed:questState.completed,
             bossHp:localBoss?localBoss.hp:null},
      npcProgress:save.npcProgress||{}
    };
  }
  function storeProfile(){
    if(mp || !player || !player.group || gameState==='menu') return;
    try {
      const all=readProfiles(), key=profileKey();
      all[key]=makeProfile();
      const keys=Object.keys(all).sort((a,b)=>(all[b].savedAt||0)-(all[a].savedAt||0));
      keys.slice(20).forEach(k=>delete all[k]);
      localStorage.setItem(PROFILE_KEY,JSON.stringify(all));
      save.lastSoloProfile=key;
      persist();
    } catch(e){ console.warn('Solo save could not be written',e); }
  }
  function loadProfile(){
    const p=readProfiles()[profileKey()];
    if(!p || p.version!==1) return null;
    if(p.hero){
      // Keep the class selected in hero creation; profiles restore cosmetics/progress only.
      save.color=p.hero.color||save.color;
      save.secondaryColor=p.hero.secondaryColor||save.secondaryColor;
      save.skin=Number.isInteger(p.hero.skin)?p.hero.skin:save.skin;
      save.forge=p.hero.forge||save.forge;
      persist();
      try { applyPlayerCustomization(); } catch(e){}
    }
    return p;
  }
  function restoreProfile(p){
    if(!p) return;
    const w=p.world||{}, st=p.stats||{};
    player.group.position.set(Number(w.x)||0,0,Number(w.z)||0);
    playerYaw=Number(w.yaw)||0;
    hp=clamp(Number(st.hp)||maxHp,1,maxHp);
    mana=clamp(Number(st.mana)||0,0,maxMana);
    boneDust=clamp(Number(st.boneDust)||0,0,maxBoneDust);
    score=Math.max(0,Number(st.score)||0);kills=Math.max(0,Number(st.kills)||0);
    wave=Math.max(1,Number(st.wave)||1);save.high=Math.max(save.high||0,st.high||0);
    save.npcProgress=p.npcProgress||save.npcProgress||{};
    questState.completed=Math.max(0,Number(p.quest?.completed)||0);
    resetQuestRun();
    const q=p.quest||{};
    if(q.stage==='active' && q.defId){
      const def=NPC_DEFS.find(n=>n.id===q.defId);
      if(def){
        originalBeginQuest(def);
        if(localBoss && Number.isFinite(q.bossHp)) localBoss.hp=clamp(q.bossHp,1,localBoss.maxHp);
      }
    } else if(q.stage==='ready' && q.defId){
      questState.stage='ready';questState.defId=q.defId;setBossHud();
    }
    camInit=false;updateHud();setBossHud();
    pop('WELCOME BACK, '+String(save.name||'HERO').toUpperCase());
  }
  startGame=function(isMulti){
    const p=isMulti?null:loadProfile();
    originalStartGame(isMulti);
    // Rebuild from the currently selected class after profile data is applied.
    applyPlayerCustomization();
    if(!isMulti && p) restoreProfile(p);
    saveClock=0;
    if(!isMulti) storeProfile();
  };
  update=function(dt){
    originalUpdate(dt);
    if(!mp && gameState==='play'){
      saveClock+=dt;
      if(saveClock>=4){saveClock=0;storeProfile();}
    }
  };
  addEventListener('pagehide',storeProfile);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')storeProfile();});

  /* Five populated regions: three adult residents and two children each.
     Children use the established named-NPC geometry at reduced scale. */
  const MODEL_FOR={elf:'elisa',cat:'esmail',dwarf:'dagna',dryad:'elise',human:'fiona'};
  const PALETTES={
    elf:[0x4778c9,0x9a6bc9,0x4b9a9a,0xb58b54,0x6c8f52],
    cat:[0xc87935,0x8d5b3d,0xd2a24c,0x557c91,0x9a6caa],
    dwarf:[0x9b5638,0x557b55,0x9b7b42,0x596c91,0x9b665f],
    dryad:[0x4b8b52,0x7c65a6,0xb28b4b,0x4e8c88,0x9a6b72],
    human:[0x426d9a,0x9b5948,0x65864d,0x987b43,0x725a9a]
  };
  const GIVEN=['Ari','Mira','Tarin','Nima','Oren','Sela','Kavi','Lio','Rhea','Toma','Iris','Bram','Neri','Juno','Perrin','Asha','Rook','Milo','Edda','Kellan'];
  const FAMILY=['Ashvale','Dunewind','Ironroot','Mossbrook','Stoneward','Brightmere','Thornfield','Emberfall'];
  function recolorResident(group, kingdom, seed){
    const palette=PALETTES[kingdom]||PALETTES.human, col=palette[seed%palette.length];
    const tint=new THREE.Color(col);
    group.traverse(o=>{
      if(!o.isMesh || !o.material || !o.material.color) return;
      const c=o.material.color;
      // Recolour the clothing/trim range while preserving skin, hair and eye materials.
      if(c.r>.12 && c.g>.12 && c.b>.12 && c.getHSL({h:0,s:0,l:0}).l<.72){
        c.lerp(tint,.34);
      }
    });
  }
  function makeResident(def, index, child){
    const model=MODEL_FOR[def.kingdom]||'fiona';
    const group=NPC_BUILDERS[model]();
    const scale=child?.56:(.88+Math.random()*.18);
    group.scale.setScalar(scale);
    recolorResident(group,def.kingdom,index+Math.floor(Math.random()*7));
    group.position.set(def.x,0,def.z);
    scene.add(group);
    const homeDef={...def,name:def.name.toUpperCase()};
    const homeObj=makeNPCHome(homeDef);
    const k=KINGDOMS.find(v=>v.id===def.kingdom);
    const a=Math.random()*Math.PI*2;
    const work={x:k.x+Math.cos(a)*(10+Math.random()*12),z:k.z+Math.sin(a)*(10+Math.random()*12)};
    const market={x:k.x+Math.cos(a+1.2)*(18+Math.random()*10),z:k.z+Math.sin(a+1.2)*(18+Math.random()*10)};
    const sprite=makeNameSprite({name:child?'YOUNG RESIDENT':'RESIDENT',title:child?'CHILD OF THE KINGDOM':'KINGDOM CITIZEN',color:'#d7d9e2'});
    sprite.scale.set(1.7,.62,1);sprite.position.set(def.x,child?1.55:2.35,def.z);scene.add(sprite);
    return {def,group,homeObj,home:homeObj.inside,work,market,sprite,phase:Math.random()*6.28,
      target:null,routeMode:'',wanderT:Math.random()*5,sleeping:false,walking:false,child,
      flee:false,fleeTarget:null,kind:'resident'};
  }
  function spawnResidents(){
    let idx=0;
    for(const k of KINGDOMS){
      const model=MODEL_FOR[k.id]||'fiona';
      for(let i=0;i<5;i++){
        const child=i>=3;
        const a=(i/5)*Math.PI*2+Math.random()*.4, r=22+Math.random()*24;
        const x=k.x+Math.cos(a)*r,z=k.z+Math.sin(a)*r;
        const name=GIVEN[idx%GIVEN.length]+' '+FAMILY[(idx*3)%FAMILY.length];
        const def={id:'resident_'+k.id+'_'+i,name,title:child?'YOUNG RESIDENT':k.race+' CITIZEN',
          color:'#cbd6e8',kingdom:k.id,x,z,dialogue:child?'I was playing near home before the alarm!':'Busy day in the kingdom.'};
        residents.push(makeResident(def,idx++,child));
      }
    }
  }

  /* Each kingdom gets its own guard silhouette/palette, with guards only
     materialising when a boss is active in that kingdom. */
  function spawnKingdomGuards(kingdom,boss){
    if(guardKingdoms.has(kingdom.id)) return;
    guardKingdoms.add(kingdom.id);
    const model=MODEL_FOR[kingdom.id]||'fiona';
    const palette=PALETTES[kingdom.id]||PALETTES.human;
    for(let i=0;i<3;i++){
      const group=NPC_BUILDERS[model]();
      group.scale.setScalar(1.06);
      recolorResident(group,kingdom.id,i+2);
      group.position.set(boss.group.position.x+(i-1)*3,0,boss.group.position.z-5-Math.random()*2);
      scene.add(group);
      // Kingdom-specific heraldic guard marker and shoulder pennant.
      const crest=new THREE.Mesh(new THREE.OctahedronGeometry(.23,0),
        new THREE.MeshStandardMaterial({color:kingdom.banner,emissive:kingdom.banner,emissiveIntensity:.35,metalness:.55}));
      crest.position.set(0,2.45,.28);group.add(crest);
      const ring=new THREE.Mesh(new THREE.RingGeometry(.52,.66,20),
        new THREE.MeshBasicMaterial({color:kingdom.banner,transparent:true,opacity:.72,side:THREE.DoubleSide}));
      ring.rotation.x=-Math.PI/2;ring.position.y=.035;group.add(ring);
      kingdomGuards.push({group,kingdom,boss,ring,attackT:1.1+Math.random(),phase:Math.random()*6.28});
    }
    pop(kingdom.name+' SENT ITS ROYAL GUARD!');
    burst(boss.group.position.x,1.2,boss.group.position.z,kingdom.banner,28,7,6,.2,.65);
  }
  function clearKingdomGuards(){
    for(const g of kingdomGuards) scene.remove(g.group);
    kingdomGuards.length=0;guardKingdoms.clear();activeAlarmKingdom=null;
  }
  function alarmForBoss(boss){
    if(!boss || boss.hp<=0) return null;
    return KINGDOMS.find(k=>k.id===boss.def.kingdom)||null;
  }
  function updateCivilians(dt,t){
    const boss=localBoss&&questState.stage==='active'&&localBoss.hp>0?localBoss:null;
    const alarmKingdom=boss?alarmForBoss(boss):null;
    if(alarmKingdom && activeAlarmKingdom!==alarmKingdom.id){
      activeAlarmKingdom=alarmKingdom.id;spawnKingdomGuards(alarmKingdom,boss);
    }
    if(!alarmKingdom && activeAlarmKingdom!==null) clearKingdomGuards();
    const p=player.group.position;
    for(const n of residents){
      n.group.userData.tick?.(t+n.phase);
      const k=KINGDOMS.find(v=>v.id===n.def.kingdom);
      const threatened=!!(boss&&alarmKingdom&&n.def.kingdom===alarmKingdom.id);
      if(threatened){
        n.flee=true;n.sleeping=false;
        if(!n.fleeTarget || Math.hypot(n.group.position.x-n.fleeTarget.x,n.group.position.z-n.fleeTarget.z)<5){
          const dx=n.group.position.x-boss.group.position.x,dz=n.group.position.z-boss.group.position.z,d=Math.hypot(dx,dz)||1;
          n.fleeTarget={x:clamp(n.group.position.x+dx/d*85,-WORLD,WORLD),z:clamp(n.group.position.z+dz/d*85,-WORLD,WORLD)};
        }
        n.target=n.fleeTarget;
      } else if(n.flee){
        n.flee=false;n.fleeTarget=null;n.target=n.home;n.routeMode='home';n.sleeping=false;
      }
      const daytime=weather.night<.62;
      if(!threatened){
        const mode=!daytime?'home':weather.time/weather.cycle<.48?'work':'market';
        if(mode!==n.routeMode){n.routeMode=mode;n.target=mode==='home'?n.home:mode==='work'?n.work:n.market;n.sleeping=false;n.wanderT=0;}
        n.wanderT-=dt;
        if(daytime&&n.wanderT<=0){
          n.wanderT=5+Math.random()*9;
          const a=Math.random()*Math.PI*2,r=Math.random()*5;
          const anchor=mode==='work'?n.work:n.market;
          n.target={x:anchor.x+Math.cos(a)*r,z:anchor.z+Math.sin(a)*r};
        }
      }
      if(n.target){
        const dx=n.target.x-n.group.position.x,dz=n.target.z-n.group.position.z,d=Math.hypot(dx,dz);
        if(d>.5){
          const speed=threatened?(n.child?7.8:6.2):(n.routeMode==='home'?1.55:1.0);
          n.group.position.x+=dx/d*speed*dt;n.group.position.z+=dz/d*speed*dt;
          n.group.rotation.y=Math.atan2(dx,dz);n.walking=true;
        } else {
          n.walking=false;n.target=null;
          if(!threatened&&n.routeMode==='home')n.sleeping=true;
        }
      } else n.walking=false;
      n.group.visible=!n.sleeping;n.sprite.visible=!n.sleeping;
      n.homeObj.porchLight.intensity=Math.max(0,weather.night-.25)*.85;
      const rig=n.group.userData.rig;
      if(rig){const gait=n.walking?Math.sin(t*9+n.phase):0;rig.legL.rotation.x=gait*.62;rig.legR.rotation.x=-gait*.62;rig.armL.rotation.x=-gait*.4;rig.armR.rotation.x=gait*.4;}
      n.sprite.position.set(n.group.position.x,n.child?1.55:2.35,n.group.position.z);
    }
    // Guards form a moving line between the boss and the settlement/player.
    for(let i=kingdomGuards.length-1;i>=0;i--){
      const g=kingdomGuards[i];
      if(!boss||g.boss!==boss||boss.hp<=0){scene.remove(g.group);kingdomGuards.splice(i,1);continue;}
      const bp=boss.group.position,gp=g.group.position;
      const dx=bp.x-gp.x,dz=bp.z-gp.z,d=Math.hypot(dx,dz)||1;
      g.group.rotation.y=Math.atan2(dx,dz);g.ring.material.opacity=.48+Math.sin(t*5+g.phase)*.22;
      if(d>2.5){gp.x+=dx/d*2.5*dt;gp.z+=dz/d*2.5*dt;}
      g.attackT-=dt;
      if(d<3.6&&g.attackT<=0){g.attackT=1.45;damageLocalBoss(3.5);burst(bp.x,1.5,bp.z,g.kingdom.banner,5,2,2,.1,.25);}
    }
  }
  const namedStories={
    elisa:['The oldest trees remember a kingdom before the first crown.','A star-map vanished from the moon archive. I fear the Grove Warden has taken it.','If Silvaneth survives, I will show you the hidden observatory.'],
    esmail:['Dunewake teaches two lessons: travel light, and never trust a quiet dune.','My old patrol disappeared beyond the salt road. The Dune Stalker hunts there.','Bring the road back to life and I will teach you the sand-dancer stance.'],
    dagna:['Ironhall was built around a sleeping furnace. Some nights, it answers my hammer.','The Cinder Colossus has been stealing the heat from our deep forges.','Return the furnace-heart and I will craft you a masterwork fitting.'],
    elise:['Myrrhwood is not silent; it is listening.','The Briar Queen has twisted the root paths and trapped the grove spirits.','Free the roots and I will reveal the old green magic.'],
    fiona:['Stonhaven has a hundred locks and twice as many secrets.','The Iron Marshal has sealed the old aqueduct. There is something beneath it.','Open the road and I will share the city thieves’ hidden routes.']
  };
  const originalOpenDialogue=openDialogue;
  openDialogue=function(def){
    originalOpenDialogue(def);
    const box=$('npcDialogueChoices'),text=$('npcDialogueText');
    const progress=save.npcProgress||{},rank=progress[def.id]||0,lines=namedStories[def.id]||[];
    if(lines.length){
      const story=document.createElement('button');story.className='npcBtn';story.textContent='HEAR THEIR STORY';
      story.onclick=()=>{text.textContent=lines[Math.min(rank,lines.length-1)];};box.appendChild(story);
      const local=document.createElement('button');local.className='npcBtn';local.textContent='ASK ABOUT THE KINGDOM';
      local.onclick=()=>{const k=KINGDOMS.find(v=>v.id===def.kingdom);text.textContent=k?k.name+' — '+k.race+'. The people work by day and return behind their doors when darkness falls. When a great threat comes, the royal guard answers the alarm.':'The realm has many roads and older secrets.';};box.appendChild(local);
    }
  };
  beginQuest=function(def){
    originalBeginQuest(def);
    if(localBoss&&questState.stage==='active'){
      const rank=(save.npcProgress&&save.npcProgress[def.id])||0;
      localBoss.maxHp=260+rank*95;localBoss.hp=localBoss.maxHp;
      setBossHud();
    }
  };
  claimQuest=function(def){
    const before=questState.completed;
    originalClaimQuest(def);
    if(questState.completed>before){
      save.npcProgress=save.npcProgress||{};
      save.npcProgress[def.id]=(save.npcProgress[def.id]||0)+1;
      storeProfile();
    }
  };
  const oldBossHud=setBossHud;
  setBossHud=function(){oldBossHud();if(questState.stage==='active'&&localBoss){const rank=(save.npcProgress&&save.npcProgress[localBoss.def.id])||0;$('bossHint').textContent='ROYAL GUARD ENGAGED · THREAT TIER '+(rank+1);}};
  const oldLoopUpdate=updateNamedNPCs;
  updateNamedNPCs=function(dt,t){
    oldLoopUpdate(dt,t);
    if(gameState!=='play')return;
    updateCivilians(dt,t);
    // Named citizens flee too, but keep their dialogue identity and home route.
    const boss=localBoss&&questState.stage==='active'&&localBoss.hp>0?localBoss:null;
    if(boss){
      for(const n of namedNPCs){
        if(n.def.kingdom!==boss.def.kingdom)continue;
        const dx=n.group.position.x-boss.group.position.x,dz=n.group.position.z-boss.group.position.z,d=Math.hypot(dx,dz)||1;
        n.target={x:clamp(n.group.position.x+dx/d*92,-WORLD,WORLD),z:clamp(n.group.position.z+dz/d*92,-WORLD,WORLD)};
        n.sleeping=false;n.group.visible=true;n.sprite.visible=true;n.ring.visible=true;
        n.group.position.x+=(n.target.x-n.group.position.x)/92*6.5*dt;
        n.group.position.z+=(n.target.z-n.group.position.z)/92*6.5*dt;
        n.group.rotation.y=Math.atan2(dx,dz);
      }
    }
  };
  const oldGameOver=gameOver;
  gameOver=function(){oldGameOver();storeProfile();};
  const oldExitToMenu=exitToMenu;
  exitToMenu=function(){storeProfile();oldExitToMenu();};

  /* Extra dialogue lines are unlocked as the named NPC quest chain advances. */
  save.npcProgress=save.npcProgress||{};
  spawnResidents();
  addEventListener('beforeunload',storeProfile);
  window.pixelBladeLivingWorld={residents,kingdomGuards,storeProfile,readProfiles};
})();
