
/* ============================================================
   PIXEL BLADE — GRAPHICS MANAGER
   Modes: AUTO (adapts to your frame rate), HIGH, BALANCED, LOW.
   Tap the small GFX pill at the top of the screen to switch.
   ============================================================ */
(function installGraphicsManager(){
  const KEY='pixelblade_gfx_v1';
  const LEVELS={
    high:    {label:'HIGH',     pr:1.5,  shadow:2048, grass:1,  view:3, fog:1,    lights:99, fx:true},
    balanced:{label:'BALANCED', pr:1.15, shadow:1024, grass:.6, view:2, fog:1.12, lights:10, fx:true},
    low:     {label:'LOW',      pr:.85,  shadow:0,    grass:.3, view:2, fog:1.3,  lights:6,  fx:false}
  };
  const ORDER=['low','balanced','high'];
  const MODES=['auto','high','balanced','low'];
  let mode='';
  try{ mode=localStorage.getItem(KEY)||''; }catch(e){}
  if(!MODES.includes(mode)) mode=TOUCH?'auto':'high';          // phones start in AUTO, PCs in HIGH
  let level=mode==='auto'?(TOUCH?'balanced':'high'):mode;
  let lightBudget=99, fpsNow=0;
  const failed={};                                              // levels AUTO already found too slow this session
  const _p=new THREE.Vector3(), _v=new THREE.Vector3();

  /* Keep only the nearest few point lights switched on. Every light in the scene costs every pixel on
     phones, so far-away porch lamps / remote glows are hidden. The number of ACTIVE lights stays constant
     so the shaders never need recompiling while you move around. Lights attached to the player stay on. */
  function budgetLights(){
    const cands=[]; scene.traverse(o=>{ if(o.isPointLight && o.parent!==scene) cands.push(o); });
    if(lightBudget>=cands.length){ for(const l of cands) if(l.userData._gfxHid){ l.visible=true; l.userData._gfxHid=false; } return; }
    player.group.getWorldPosition(_p);
    const scored=cands.map(l=>{
      l.getWorldPosition(_v); const dx=_v.x-_p.x, dz=_v.z-_p.z, d2=dx*dx+dz*dz;
      const on=l.visible||l.userData._gfxHid;
      return {l, s: d2<36 ? d2-1e9 : d2+((on&&l.intensity>.02)?0:1e6)};
    }).sort((a,b)=>a.s-b.s);
    scored.forEach((e,i)=>{
      if(i<lightBudget){ if(e.l.userData._gfxHid){ e.l.visible=true; e.l.userData._gfxHid=false; } }
      else if(e.l.visible){ e.l.visible=false; e.l.userData._gfxHid=true; }
    });
  }

  function apply(name){
    const L=LEVELS[name]; level=name;
    GFX.pr=L.pr; GFX.grass=L.grass; GFX.fogMul=L.fog; GFX.level=name;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,L.pr)); renderer.setSize(innerWidth,innerHeight,false);
    const shadowsOn=L.shadow>0;
    if(sun.castShadow!==shadowsOn) sun.castShadow=shadowsOn;
    if(sun.shadow.map && (!shadowsOn || sun.shadow.mapSize.x!==L.shadow)){ sun.shadow.map.dispose(); sun.shadow.map=null; }
    if(shadowsOn && sun.shadow.mapSize.x!==L.shadow) sun.shadow.mapSize.set(L.shadow,L.shadow);
    if(VIEW_RADIUS!==L.view){ VIEW_RADIUS=L.view; lastPcx=1e9; lastPcz=1e9; }   // forces the chunk streamer to re-evaluate
    for(const ch of loadedChunks.values()) ch.group.traverse(o=>{
      if(o.isInstancedMesh && o.userData.grassFull) o.count=Math.max(1,Math.floor(o.userData.grassFull*L.grass));
    });
    rain.visible=L.fx; fireflies.visible=L.fx;
    lightBudget=L.lights;
    if(gameState==='play' && player && player.group) budgetLights();
    else if(L.lights>=99) scene.traverse(o=>{ if(o.isPointLight && o.userData._gfxHid){ o.visible=true; o.userData._gfxHid=false; } });
    label();
  }

  /* ---- little GFX pill ---- */
  const btn=document.createElement('div');
  btn.id='gfxBtn';
  btn.style.cssText="position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:30;padding:3px 10px;font:bold 10px 'Courier New',monospace;letter-spacing:1px;color:#cfe3ff;background:#101626cc;border:1px solid #7183a8aa;border-radius:999px;opacity:.78;pointer-events:auto;white-space:nowrap;cursor:pointer;text-shadow:1px 1px 0 #000";
  document.body.appendChild(btn);
  function label(){
    btn.textContent='GFX '+(mode==='auto'?'AUTO · ':'')+LEVELS[level].label+(fpsNow?' · '+Math.round(fpsNow)+' FPS':'');
  }
  ['touchstart','pointerdown','mousedown'].forEach(ev=>btn.addEventListener(ev,e=>e.stopPropagation(),{passive:true}));
  btn.addEventListener('click',e=>{
    e.stopPropagation();
    mode=MODES[(MODES.indexOf(mode)+1)%MODES.length];
    try{ localStorage.setItem(KEY,mode); }catch(err){}
    for(const k in failed) delete failed[k];
    apply(mode==='auto'?level:mode);
  });

  /* ---- frame-rate watcher: drives AUTO mode and the FPS readout ---- */
  let last=performance.now(), acc=0, frames=0, slow=0, fast=0, lastSwitch=0, budgetClock=0;
  (function tick(now){
    requestAnimationFrame(tick);
    const dt=now-last; last=now;
    if(dt>250) return;                                         // ignore loading hitches / tab switches
    acc+=dt; frames++; budgetClock+=dt;
    if(budgetClock>1200){ budgetClock=0; if(lightBudget<99 && gameState==='play' && player && player.group) budgetLights(); }
    if(acc<2000) return;
    fpsNow=frames*1000/acc; acc=0; frames=0;
    if(mode==='auto' && gameState==='play'){
      const i=ORDER.indexOf(level);
      if(fpsNow<40){ slow++; fast=0; } else if(fpsNow>56){ fast++; slow=0; } else { slow=0; fast=0; }
      if(slow>=2 && i>0 && now-lastSwitch>6000){ failed[level]=true; slow=0; lastSwitch=now; apply(ORDER[i-1]); }
      else if(fast>=8 && i<ORDER.length-1 && !failed[ORDER[i+1]] && now-lastSwitch>20000){ fast=0; lastSwitch=now; apply(ORDER[i+1]); }
    }
    label();
  })(last);

  apply(level);
  window.pixelBladeGfx={apply,budgetLights,get mode(){return mode;},get level(){return level;}};
})();
