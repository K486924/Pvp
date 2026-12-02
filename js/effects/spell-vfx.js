
/* PIXEL BLADE — spell VFX + procedural audio pass.
   Built with the project's bundled legacy THREE build; no external assets or network calls. */
(()=>{
  const T=window.THREE;
  if(!T||typeof scene==='undefined'||typeof player==='undefined')return;
  const P=window.pixelBladeFX={};
  const alive=()=>typeof gameState==='undefined'||gameState==='play';
  const pos=()=>player.group.position;
  const bossPos=()=>localBoss&&localBoss.hp>0?localBoss.group.position:null;
  const colorMat=(c,opacity=1)=>new T.MeshBasicMaterial({color:c,transparent:opacity<1,opacity,depthWrite:opacity>=1,side:T.DoubleSide});
  function pulseRing(x,z,c,r=3,d=.6,y=.12){
    const m=new T.Mesh(new T.TorusGeometry(1,.055,7,42),colorMat(c,.95));m.rotation.x=Math.PI/2;m.position.set(x,y,z);scene.add(m);
    addFx(d,k=>{m.scale.setScalar(.2+r*k);m.material.opacity=1-k; m.rotation.z=k*.8;},()=>{scene.remove(m);m.geometry.dispose();m.material.dispose();});
    return m;
  }
  function orb(x,y,z,c,size=.35,d=.65){
    const m=new T.Mesh(new T.IcosahedronGeometry(size,1),colorMat(c,.9));m.position.set(x,y,z);scene.add(m);
    addFx(d,k=>{m.rotation.x+=.08;m.rotation.y+=.11;m.scale.setScalar(1+k*1.8);m.material.opacity=1-k;},()=>{scene.remove(m);m.geometry.dispose();m.material.dispose();});return m;
  }
  function lineFx(a,b,c,d=.24,width=.045){
    const g=new T.BufferGeometry().setFromPoints([new T.Vector3(a.x,a.y,a.z),new T.Vector3(b.x,b.y,b.z)]);
    const m=new T.Line(g,new T.LineBasicMaterial({color:c,transparent:true,opacity:1,linewidth:width}));scene.add(m);
    addFx(d,k=>{m.material.opacity=1-k;},()=>{scene.remove(m);g.dispose();m.material.dispose();});
  }
  function lightning(a,b,c=0x78dfff){
    const pts=[],n=9;for(let i=0;i<=n;i++){const t=i/n,j=i&&i<n?1:0;pts.push(new T.Vector3(a.x+(b.x-a.x)*t+(j?(Math.random()-.5)*.85:0),a.y+(b.y-a.y)*t+(j?(Math.random()-.5)*.55:0),a.z+(b.z-a.z)*t+(j?(Math.random()-.5)*.85:0)));}
    const g=new T.BufferGeometry().setFromPoints(pts),m=new T.Line(g,new T.LineBasicMaterial({color:c,transparent:true,opacity:1}));scene.add(m);
    addFx(.32,k=>{m.material.opacity=1-k;},()=>{scene.remove(m);g.dispose();m.material.dispose();});
  }
  function pillar(x,z,c,h=3,r=.35,d=.65){
    const m=new T.Mesh(new T.CylinderGeometry(r*.15,r,h,7),colorMat(c,.82));m.position.set(x,h/2,z);scene.add(m);
    addFx(d,k=>{m.scale.y=Math.max(.01,1-k);m.position.y=h*(1-k)/2;m.material.opacity=.82*(1-k);},()=>{scene.remove(m);m.geometry.dispose();m.material.dispose();});
  }
  function shardRain(x,z,c,count=9,rad=3){
    for(let i=0;i<count;i++){const a=i/count*Math.PI*2,r=rad*(.35+Math.random()*.65),xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r;const m=new T.Mesh(new T.ConeGeometry(.16+Math.random()*.12,.8+Math.random()*.8,5),colorMat(c,.9));m.position.set(xx,2.8,zz);m.rotation.z=(Math.random()-.5)*.35;scene.add(m);addFx(.65+Math.random()*.2,k=>{m.position.y=2.8-k*2.8;m.rotation.x+=.07;m.material.opacity=1-k;},()=>{scene.remove(m);m.geometry.dispose();m.material.dispose();});}
  }
  function beamToTarget(c=0xa96aff){const p=pos(),b=bossPos();if(!b)return;const a={x:p.x,y:1.55,z:p.z},q={x:b.x,y:2,z:b.z};lineFx(a,q,c,.5,.06);for(let i=0;i<5;i++){const t=i/5;orb(a.x+(q.x-a.x)*t, a.y+(q.y-a.y)*t,a.z+(q.z-a.z)*t,c,.09,.55);}}
  function floatingSigil(x,z,c,r=1.1,d=.8){
    const g=new T.Group(),m=new T.Mesh(new T.TorusGeometry(r,.035,6,36),colorMat(c,.95));m.rotation.x=Math.PI/2;g.add(m);
    for(let i=0;i<4;i++){const s=new T.Mesh(new T.OctahedronGeometry(.18,0),colorMat(c,.95));const a=i*Math.PI/2;s.position.set(Math.cos(a)*r,.03,Math.sin(a)*r);g.add(s);}
    g.position.set(x,.09,z);scene.add(g);addFx(d,k=>{g.rotation.y=k*2.4;g.scale.setScalar(1+.35*k);g.traverse(o=>{if(o.material)o.material.opacity=1-k;});},()=>{scene.remove(g);g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});});
  }
  // WebAudio synth: generated at cast time, so there are no downloaded sound files.
  let ctx=null, suppressLegacySound=false;
  function audioCtx(){try{ctx=ctx||(window.AudioContext?new AudioContext():new webkitAudioContext());if(ctx.state==='suspended')ctx.resume();return ctx;}catch(e){return null;}}
  const sounds={
    fire:{f:150,to:48,w:'sawtooth',dur:.32,vol:.09,sub:62}, lightning:{f:980,to:120,w:'sawtooth',dur:.2,vol:.075,sub:1450}, aegis:{f:520,to:1040,w:'sine',dur:.48,vol:.07,sub:780}, heal:{f:440,to:880,w:'sine',dur:.62,vol:.065,sub:660}, blink:{f:760,to:90,w:'triangle',dur:.28,vol:.07,sub:1200}, pyronado:{f:110,to:42,w:'sawtooth',dur:.55,vol:.09,sub:220}, frost:{f:1250,to:260,w:'triangle',dur:.42,vol:.07,sub:1750}, meteor:{f:220,to:38,w:'sawtooth',dur:.72,vol:.12,sub:65},
    raise:{f:180,to:420,w:'triangle',dur:.48,vol:.075,sub:90}, bonespear:{f:680,to:170,w:'sawtooth',dur:.25,vol:.075,sub:1100}, curse:{f:260,to:75,w:'square',dur:.5,vol:.065,sub:390}, corpse:{f:95,to:35,w:'sawtooth',dur:.48,vol:.12,sub:55}, sacrifice:{f:720,to:220,w:'sine',dur:.55,vol:.065,sub:1040}, deathhost:{f:130,to:510,w:'triangle',dur:.8,vol:.095,sub:70}, drain:{f:380,to:115,w:'sawtooth',dur:.55,vol:.07,sub:570}, quake:{f:75,to:28,w:'sawtooth',dur:.72,vol:.12,sub:42}, bash:{f:105,to:48,w:'square',dur:.22,vol:.12,sub:180}, whirlwind:{f:280,to:75,w:'sawtooth',dur:.5,vol:.09,sub:460}, spear:{f:920,to:260,w:'triangle',dur:.22,vol:.08,sub:1450}
  };
  P.sound=function(name){const c=audioCtx(),s=sounds[name];if(!c||!s)return;const t=c.currentTime;
    [s.f,s.sub].forEach((hz,i)=>{const o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();o.type=i?sineType(s.w):s.w;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(Math.max(25,s.to*(i?1.35:1)),t+s.dur);f.type='lowpass';f.frequency.setValueAtTime(i?2400:1800,t);f.frequency.exponentialRampToValueAtTime(260,t+s.dur);g.gain.setValueAtTime(s.vol*(i?.42:1),t);g.gain.exponentialRampToValueAtTime(.001,t+s.dur);o.connect(f);f.connect(g);g.connect(c.destination);o.start(t);o.stop(t+s.dur+.02);});
  };
  function sineType(w){return w==='sawtooth'?'triangle':w;}
  const originalSfx=playSfx;
  window.playSfx=function(n){if(sounds[n]){P.sound(n);return;}if(suppressLegacySound)return;if(originalSfx)originalSfx(n);};
  // Existing lexical calls resolve the reassigned global function binding.
  try{playSfx=window.playSfx;}catch(e){}

  P.mage=function(spell){if(!alive())return;const p=pos(),b=bossPos(),x=p.x,z=p.z,a=aimYaw(),dx=Math.sin(a),dz=Math.cos(a);const target=b||{x:x+dx*7,z:z+dz*7};
    const map={fire:'fire',bolt:'lightning',barrier:'aegis',heal:'heal',blink:'blink',nado:'pyronado',frost:'frost',meteor:'meteor'};if(map[spell])P.sound(map[spell]);
    if(spell==='fire'){orb(x+dx*1.4,1.5,z+dz*1.4,0xff7a22,.32,.5);burst(x+dx*1.2,1.5,z+dz*1.2,0xff8a32,16,4,3,.16,.48);if(b)burst(b.x,1.7,b.z,0xffa13a,20,4,4,.18,.5);}
    else if(spell==='bolt'){for(let i=0;i<3;i++){const q=b||{x:x+dx*(7+i*1.2),z:z+dz*(7+i*1.2)};lightning({x:x+dx*.7,y:2.6,z:z+dz*.7},{x:q.x+(Math.random()-.5)*1.2,y:1.8,z:q.z+(Math.random()-.5)*1.2},0x79dfff);}if(b)burst(b.x,1.7,b.z,0xc4f5ff,24,5,5,.14,.45);}
    else if(spell==='barrier'){const sh=new T.Mesh(new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({color:0x75dfff,wireframe:true,transparent:true,opacity:.65}));sh.position.set(x,1.25,z);sh.scale.set(.8,1.25,.8);scene.add(sh);addFx(1.0,k=>{sh.rotation.y=k*2.5;sh.scale.set(.8+k*.4,1.25+k*.3,.8+k*.4);sh.material.opacity=.65*(1-k);},()=>{scene.remove(sh);sh.geometry.dispose();sh.material.dispose();});pulseRing(x,z,0x8deaff,2.8,.8);}
    else if(spell==='heal'){for(let i=0;i<7;i++)pillar(x+Math.cos(i*.897)*.7,z+Math.sin(i*.897)*.7,0x79ff9b,1.8+Math.random()*1.1,.12,.75);burst(x,1,z,0xb4ff8b,30,3,6,.13,.8);pulseRing(x,z,0x9dffae,2.3,.8);}
    else if(spell==='blink'){pulseRing(x,z,0x8ddfff,2.4,.35);burst(x,1,z,0x7bdcff,26,5,5,.16,.45);const q={x:x+dx*2.2,y:1.4,z:z+dz*2.2};orb(q.x,q.y,q.z,0x9ceaff,.28,.45);pulseRing(q.x,q.z,0x9ceaff,1.8,.45);}
    else if(spell==='nado'){const g=new T.Group();for(let i=0;i<6;i++){const tor=new T.Mesh(new T.TorusGeometry(.45+i*.17,.07,6,24),colorMat([0xff6b21,0xffc04b,0xffee8a][i%3],.85));tor.position.y=.35+i*.48;tor.rotation.x=Math.PI/2;g.add(tor);}g.position.set(x+dx*1.5,.05,z+dz*1.5);scene.add(g);addFx(1.4,k=>{g.rotation.y+=.22;g.scale.setScalar(1+k*.45);g.traverse(o=>{if(o.material)o.material.opacity=.85*(1-k);});},()=>{scene.remove(g);g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});});}
    else if(spell==='frost'){pulseRing(x,z,0x83eaff,7,.85);pulseRing(x,z,0xe7ffff,5.2,.7,.18);shardRain(x,z,0xb8f5ff,14,5);burst(x,.4,z,0xd4fbff,35,7,4,.14,.8);}
    else if(spell==='meteor'){const tx=x+dx*12,tz=z+dz*12;const rock=new T.Mesh(new T.IcosahedronGeometry(.68,1),new T.MeshStandardMaterial({color:0x552d20,emissive:0xff4b12,emissiveIntensity:1,roughness:1}));rock.position.set(tx,12,tz);scene.add(rock);const tail=new T.Mesh(new T.ConeGeometry(.5,2.1,7),colorMat(0xff7a22,.8));tail.position.y=-1.2;tail.rotation.x=Math.PI;rock.add(tail);addFx(.72,k=>{rock.position.y=12-11.5*k;rock.rotation.x+=.13;rock.rotation.z+=.1;},()=>{scene.remove(rock);rock.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});pulseRing(tx,tz,0xff6b24,5,.7);pulseRing(tx,tz,0xffd17a,3.2,.5,.2);burst(tx,.6,tz,0xff6b24,42,9,7,.24,.9);shardRain(tx,tz,0xffa044,10,3);});}
  };
  P.necro=function(spell){if(!alive())return;const p=pos(),b=bossPos(),x=p.x,z=p.z,a=aimYaw(),dx=Math.sin(a),dz=Math.cos(a);const target=b||{x:x+dx*7,z:z+dz*7};
    const snd=['raise','bonespear','curse','corpse','sacrifice','deathhost','drain','quake'][spell];if(snd)P.sound(snd);
    if(spell===0){floatingSigil(x,z,0x66ffaa,1.35,.85);for(let i=0;i<4;i++)pillar(x+Math.cos(i*1.57)*1.1,z+Math.sin(i*1.57)*1.1,0x65ff9b,1.2,.14,.6);burst(x,.4,z,0x8dffb2,24,3,5,.14,.7);}
    else if(spell===1){const q={x:target.x,y:1.6,z:target.z};lineFx({x:x+dx*.9,y:1.55,z:z+dz*.9},q,0x8affc0,.45,.065);for(let i=0;i<7;i++)orb(x+dx*(1+i*.65),1.55,z+dz*(1+i*.65),0x9affc7,.075,.42);if(b)burst(b.x,1.7,b.z,0x8affc0,18,4,4,.15,.45);}
    else if(spell===2){floatingSigil(target.x,target.z,0xa64aff,1.55,.9);const aura=new T.Mesh(new T.TorusGeometry(1.15,.08,7,28),colorMat(0x8f35d9,.9));aura.position.set(target.x,2,target.z);scene.add(aura);addFx(1.1,k=>{aura.rotation.y+=.12;aura.scale.setScalar(1+k*.6);aura.material.opacity=.9*(1-k);},()=>{scene.remove(aura);aura.geometry.dispose();aura.material.dispose();});burst(target.x,2,target.z,0x9c4bff,20,3,4,.15,.65);}
    else if(spell===3){pulseRing(target.x,target.z,0x70ff83,4,.55);burst(target.x,1.2,target.z,0x5dff77,38,8,7,.22,.75);shardRain(target.x,target.z,0x9bff89,12,3);}
    else if(spell===4){for(let i=0;i<9;i++){const an=i/9*6.283;orb(x+Math.cos(an)*1.1,.5+i%3*.45,z+Math.sin(an)*1.1,0x75ffad,.12,.75);}pulseRing(x,z,0x74ffae,2.5,.8);burst(x,1,z,0x8cffb5,25,3,5,.15,.7);}
    else if(spell===5){for(let i=0;i<3;i++){const an=i/3*6.283,xx=x+Math.cos(an)*2.3,zz=z+Math.sin(an)*2.3;floatingSigil(xx,zz,0x60ff9a,1,.95);pillar(xx,zz,0x66ff9c,3,.35,.7);burst(xx,.5,zz,0x83ffad,16,4,6,.18,.75);}pulseRing(x,z,0x69ff9c,5,.8);}
    else if(spell===6){beamToTarget(0xb35cff);pulseRing(x,z,0xa64cff,2,.5);if(b)burst(b.x,1.8,b.z,0xb96cff,18,3,4,.15,.6);}
    else if(spell===7){pulseRing(x,z,0x8d42c9,8,.9);pulseRing(x,z,0x55ff88,5,.75,.2);for(let i=0;i<12;i++){const an=i/12*6.283;pillar(x+Math.cos(an)*3.4,z+Math.sin(an)*3.4,0x72ff8a,2.1,.2,.75);}shardRain(x,z,0x8b55cf,12,5);burst(x,.35,z,0x6dff87,48,9,7,.22,.9);}
  };
  P.warrior=function(which){const p=pos(),x=p.x,z=p.z,a=aimYaw(),dx=Math.sin(a),dz=Math.cos(a);if(which==='bash'){pulseRing(x+dx*1.5,z+dz*1.5,0xffd27a,3.3,.5);for(let i=0;i<5;i++)lineFx({x:x+dx*.5+Math.cos(i*.35)*.35,y:.8,z:z+dz*.5+Math.sin(i*.35)*.35},{x:x+dx*3,y:.8,z:z+dz*3},0xffd27a,.22,.04);}
    else if(which==='spin'){for(let i=0;i<3;i++){const m=new T.Mesh(new T.TorusGeometry(2+i*.45,.07,6,48),colorMat(i%2?0xffe29a:0xff8b32,.9));m.rotation.x=Math.PI/2;m.position.set(x,.8+i*.25,z);scene.add(m);addFx(.55,k=>{m.rotation.z+=.3;m.scale.setScalar(1+k*.4);m.material.opacity=.9*(1-k);},()=>{scene.remove(m);m.geometry.dispose();m.material.dispose();});}burst(x,1,z,0xffb34d,24,6,5,.17,.55);}
    else{const q={x:x+dx*7,y:1.5,z:z+dz*7};lineFx({x:x+dx,y:1.5,z:z+dz},q,0xffe5a0,.28,.07);for(let i=0;i<5;i++)orb(x+dx*(1+i*1.2),1.5,z+dz*(1+i*1.2),0xffe5a0,.06,.35);}
  };

  // Wrap legacy drawing-pad spells. The cast itself remains owned by the game's existing combat logic.
  const oldCast=castSpell;
  castSpell=function(spell){const before=mana;suppressLegacySound=true;oldCast(spell);suppressLegacySound=false;if(mana<before)P.mage(spell);};
  const oldNecro=necroCast;
  necroCast=function(spell){const dust=boneDust,sk=skeletons.length;suppressLegacySound=true;oldNecro(spell);suppressLegacySound=false;if((spell===4&&skeletons.length<sk)||(spell!==4&&boneDust<dust))P.necro(spell);};
  // Also give a satisfying hit cue when a local bounty boss takes damage.
  const oldBossDamage=damageLocalBoss;
  damageLocalBoss=function(d){const before=localBoss&&localBoss.hp;oldBossDamage(d);if(localBoss&&before>localBoss.hp){const g=localBoss.group.position;burst(g.x,1.8,g.z,localBoss.group.userData.accent||0xffffff,8,3,3,.12,.3);}};
  window.addEventListener('pointerdown',()=>{const c=audioCtx();}, {once:true,passive:true});
})();
/* ═══════════════════════════════════════════════════════════════
   SPELL LIGHT & SHADOW FX
   Mage  = every spell floods the area with its own colour of light
   Necro = every rite drags the world into a dark green/purple/blue gloom
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const NECRO=[0x66ffaa,0x9b4dff,0x2a3cff,0x1fe08a,0x6a1fd6,0x14206e], NSET=new Set(NECRO);
  const MAGE={fire:0xff6a1a,bolt:0x9ad8ff,nado:0xff3a00,nova:0x8fe8ff,frost:0x7fd8ff,heal:0x6dff8a,barrier:0x5aa8ff,blink:0xc08aff,haste:0xffe45e,meteor:0xff2a00,gust:0xe8f4ff,spike:0xffc23d,water:0x3aa0ff};
  const MFALL=[0xff4a4a,0xffb02e,0x6dff8a,0x4ad0ff,0xc08aff,0xff5ad0];
  const NFX={bonedust:1,army:1,curse:1,bonespear:1,corpse:1,drain:1,quake:1,raise:1,sacrifice:1};
  const DARKC=new THREE.Color(0x04000c);
  const isNecro=()=>save.clazz===3;
  const necroCol=()=>NECRO[(Math.random()*NECRO.length)|0];
  const mageCol=n=>{n=String(n);if(MAGE[n])return MAGE[n];let h=0;for(const c of n)h=(h*31+c.charCodeAt(0))|0;return MFALL[Math.abs(h)%MFALL.length];};
  const hex=c=>'rgb('+((c>>16)&255)+','+((c>>8)&255)+','+(c&255)+')';
  const FXV=()=>window.SLFX?SLFX.fx:1;const kick=v=>{if(window.SLFX&&!SLFX.shake)return;if(typeof shake==='number')shake=Math.max(shake,v*FXV());};
  let fxSeen=false, castWin=0, dark=0, darkT=0, holdT=0, flashA=0, tintT=0;

  /* overlays: necro vignette + mage colour wash */
  const st=document.createElement('style');
  st.textContent='.slO{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0}#slVig{--c:hsl(160 80% 22%);background:radial-gradient(ellipse at 50% 55%,rgba(0,0,0,0) 14%,var(--c) 58%,rgba(2,0,10,.97) 100%)}#slFlash{mix-blend-mode:screen}';
  document.head.appendChild(st);
  const vig=document.createElement('div');vig.id='slVig';vig.className='slO';
  const fl=document.createElement('div');fl.id='slFlash';fl.className='slO';
  document.body.appendChild(vig);document.body.appendChild(fl);
  const flashScr=(col,a)=>{fl.style.background='radial-gradient(circle at 50% 58%,'+hex(col).replace(')',',.95)').replace('rgb','rgba')+' 0%,'+hex(col).replace(')',',.4)').replace('rgb','rgba')+' 40%,rgba(0,0,0,0) 78%)';flashA=Math.max(flashA,a);};

  /* fixed pool of coloured lights (constant count = no shader recompiles) */
  const pool=[];
  for(let i=0;i<3;i++){const l=new THREE.PointLight(0xffffff,0,46,1.5);l.position.set(0,3,0);scene.add(l);pool.push({l,t:1,dur:1,int:0,follow:null,trail:0,tc:0});}
  function flash(x,y,z,col,int,dur,follow,tc){
    let b=pool[0];for(const p of pool){if(p.t>=p.dur){b=p;break;}if(p.t/p.dur>b.t/b.dur)b=p;}
    b.l.color.setHex(col);b.l.position.set(x,y,z);b.t=0;b.dur=dur;b.int=int*FXV();b.follow=follow||null;b.tc=tc||col;b.trail=0;
  }
  function pulse(a,hold){darkT=Math.max(darkT,a*FXV());holdT=Math.max(holdT,hold);}

  /* exaggerated shapes */
  function pillar(x,z,col,h,r,dur){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r*1.7,h,20,1,true),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.35,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    m.position.set(x,h/2,z);scene.add(m);
    addFx(dur,k=>{m.scale.set(1+k*1.4,1+k*.3,1+k*1.4);m.material.opacity=.35*(1-k)*(1-k);},()=>disp(m));
  }
  function dome(x,z,col,R,dur,darkMode){
    const m=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.5,blending:darkMode?THREE.NormalBlending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    m.position.set(x,.2,z);scene.add(m);
    addFx(dur,k=>{m.scale.setScalar(.2+R*easeOut(k));m.material.opacity=(darkMode?.4:.25)*(1-k);},()=>disp(m));
  }
  function mageBlast(x,z,col,P){
    P=(P||1)*FXV();if(P<.05)return;
    flash(x,2.2,z,col,4*P,.7+.2*P);flashScr(col,Math.min(.25,.15*P));
    ring(x,z,col,3.5*P,.6,.12);
    pillar(x,z,col,5*P,.4*P,.5);dome(x,z,col,2.2*P,.4);
    burst(x,1,z,col,12,5*P,4*P,.24,.7);
    kick(.05*P);
  }
  function necroBlast(x,z,P,hold){
    P=(P||1)*FXV();if(P<.05)return;
    pulse(Math.min(.55,.25+.15*P),Math.min(hold||2,1.6));
    flash(x,1.2,z,NECRO[(Math.random()*3)|0],1.6*P,1.2);
    ring(x,z,NECRO[1],4*P,.9,.1);
    pillar(x,z,NECRO[0],6*P,.4*P,.7);dome(x,z,0x0a0014,2.5*P,.8,true);
    burst(x,.4,z,NECRO[0],12,3*P,6*P,.24,1);burst(x,.4,z,NECRO[1],8,3*P,5*P,.22,1);
    kick(.06*P);
  }

  /* per-frame: light pool, darkness, overlays — and darkening applied only to the render pass */
  const R=renderer.render.bind(renderer);let lastT=performance.now();
  function tick(dt,now){
    for(const p of pool){
      if(p.t>=p.dur){p.l.intensity=0;continue;}
      p.t+=dt;const k=Math.min(1,p.t/p.dur);
      p.l.intensity=p.int*(k<.12?k/.12:Math.pow(1-(k-.12)/.88,1.6));
      if(p.follow){
        if(!p.follow.parent){p.t=p.dur;p.l.intensity=0;continue;}
        const q=p.follow.position;p.l.position.set(q.x,q.y+.4,q.z);
        if((p.trail-=dt)<=0){p.trail=.12;burst(q.x,q.y,q.z,p.tc,1,1,1,.14,.3);}
      }
    }
    if(castWin>0)castWin-=dt;
    if(holdT>0)holdT-=dt;else darkT=Math.max(0,darkT-dt*.45);
    dark+=(darkT-dark)*Math.min(1,dt*(darkT>dark?7:1.6));
    flashA=Math.max(0,flashA-dt*1.8);fl.style.opacity=flashA;
    vig.style.opacity=Math.min(.6,dark*.7);
    if(dark>.01&&now-tintT>120){tintT=now;vig.style.setProperty('--c','hsl('+(150+(Math.sin(now/900)*.5+.5)*140)+'deg 85% '+(16+dark*8)+'%)');}
  }
  renderer.render=function(s,c){
    if(s!==scene){R(s,c);return;}
    const now=performance.now(),dt=Math.min(.05,(now-lastT)/1000);lastT=now;tick(dt,now);
    if(dark<.01){R(s,c);return;}
    const o={h:hemi.intensity,s:sun.intensity,f:fillLight.intensity,b:bounce.intensity,e:renderer.toneMappingExposure,fc:scene.fog.color.clone(),fd:scene.fog.density,bg:(scene.background&&scene.background.isColor)?scene.background.clone():null,
      uh:(typeof SKY_U!=='undefined')?SKY_U.uHor.value.clone():null,ut:(typeof SKY_U!=='undefined')?SKY_U.uTop.value.clone():null};
    const k=1-.5*dark;
    hemi.intensity*=k;sun.intensity*=k;fillLight.intensity*=k;bounce.intensity*=k;
    renderer.toneMappingExposure*=1-.15*dark;
    scene.fog.color.lerp(DARKC,.5*dark);scene.fog.density*=1+.6*dark;
    if(o.bg)scene.background.lerp(DARKC,.5*dark);
    if(o.uh){SKY_U.uHor.value.lerp(DARKC,.5*dark);SKY_U.uTop.value.lerp(DARKC,.5*dark);}
    R(s,c);
    hemi.intensity=o.h;sun.intensity=o.s;fillLight.intensity=o.f;bounce.intensity=o.b;renderer.toneMappingExposure=o.e;
    scene.fog.color.copy(o.fc);scene.fog.density=o.fd;if(o.bg)scene.background.copy(o.bg);
    if(o.uh){SKY_U.uHor.value.copy(o.uh);SKY_U.uTop.value.copy(o.ut);}
  };

  /* hooks */
  window.__SL={mageBlast,mageCol,flash,necroBlast};
  const _fx=fxSpell;
  fxSpell=function(n,x,z,a,tx,tz){
    _fx.apply(this,arguments);fxSeen=true;
    const p=player.group.position,f=Math.max(0,1-Math.hypot(x-p.x,z-p.z)/50);if(f<.05)return;
    const hit=(n==='bolt'||n==='spike'||n==='army'||n==='blink'),X=hit?tx:x,Z=hit?tz:z;
    if(NFX[n])necroBlast(X,Z,(n==='army'?1.7:1)*f,n==='army'?3.6:2.2);
    else mageBlast(X,Z,mageCol(n),(/meteor|nova|frost|nado/.test(n)?1.25:1)*f);
  };
  const _cs=castSpell;
  castSpell=function(r){
    const m0=mana;fxSeen=false;castWin=.9;
    _cs.apply(this,arguments);
    if(!isNecro()&&typeof r==='string'&&mana<m0&&!fxSeen){const p=player.group.position,a=playerYaw||0;mageBlast(p.x+Math.sin(a)*7,p.z+Math.cos(a)*7,mageCol(r),1);}
  };
  const _nc=necroCast;
  necroCast=function(spell){
    const d0=boneDust,s0=skeletons.length;fxSeen=false;castWin=.9;
    _nc.apply(this,arguments);
    const ok=spell===4?skeletons.length<s0:boneDust<d0;
    if(ok&&!fxSeen){const p=player.group.position,a=playerYaw||0,P=[1,.8,1.1,1.3,1.2,1.9,1,1.4][spell]||1,d=spell===0?2:5;necroBlast(p.x+Math.sin(a)*d,p.z+Math.cos(a)*d,P,spell===5?3.6:2.2);}
  };
  const _b=burst,_r=ring;
  burst=function(x,y,z,col,n,sp,up,sz,life){if(castWin>0&&isNecro()&&!NSET.has(col))col=necroCol();return _b(x,y,z,col,n,sp,up,sz,life);};
  ring=function(x,z,col,Rr,dur,y){if(castWin>0&&isNecro()&&!NSET.has(col))col=necroCol();return _r(x,z,col,Rr,dur,y);};
  const _sp=spawnProj;
  spawnProj=function(kind,x,z){
    _sp.apply(this,arguments);if(kind==='arrow')return;
    const pr=projectiles[projectiles.length-1],nc=kind==='bonespear';
    if(pr&&pr.m)flash(x,1.5,z,nc?NECRO[0]:0xff6a1a,nc?1.5:3,4,pr.m,nc?NECRO[1]:0xffb02e);
  };
  const _sn=spawnNado;
  spawnNado=function(){_sn.apply(this,arguments);const n=nados[nados.length-1];if(n&&n.g)flash(n.x,2,n.z,0xff4a10,3,5,n.g,0xffb02e);};
})();

/* ═══════════════════════════════════════════════════════════════
   EIGHT-GLYPH CASTING:  X  Z  M  W  O  =  @  V
   Same glyph, different spell for Mage and Necromancer.  "=" is the
   shared recovery spell (health + mana / bone dust, long cooldown).
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const REC_CD=30;let recCd=0,lt=performance.now();
  (function t(n){recCd=Math.max(0,recCd-Math.min(.1,(n-lt)/1000));lt=n;requestAnimationFrame(t);})(lt);

  function rs(pts,n){let L=0;const d=[0];for(let i=1;i<pts.length;i++){L+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);d.push(L);}
    const o=[];for(let k=0;k<n;k++){const t=L*k/(n-1);let j=1;while(j<d.length-1&&d[j]<t)j++;const f=(t-d[j-1])/((d[j]-d[j-1])||1);o.push({x:pts[j-1].x+(pts[j].x-pts[j-1].x)*f,y:pts[j-1].y+(pts[j].y-pts[j-1].y)*f});}return o;}
  const nd=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
  function turnInfo(pts){
    const p=rs(pts,64),h=[];for(let i=1;i<p.length;i++)h.push(Math.atan2(p[i].y-p[i-1].y,p[i].x-p[i-1].x));
    let rot=0;const loc=[];for(let i=0;i<h.length-1;i++){const d=nd(h[i+1]-h[i]);rot+=d;loc.push(d);}
    const cs=[];for(let i=0;i<loc.length-2;i++)cs.push(loc[i]+loc[i+1]+loc[i+2]);
    const corners=[];
    for(let i=0;i<cs.length;i++){const v=Math.abs(cs[i]);
      if(v>1.1&&v>=Math.abs(cs[i-1]||0)&&v>=Math.abs(cs[i+1]||0)&&(!corners.length||i-corners[corners.length-1].i>3))corners.push({i,s:cs[i]});}
    return {rot,corners};
  }
  const straight=a=>turnInfo(a.pts).corners.length===0&&Math.abs(turnInfo(a.pts).rot)<1.3;
  const horiz=a=>Math.abs(a.dx)>Math.abs(a.dy)*1.8;

  recog=function(ss){
    if(!ss||!ss.length)return null;
    const A=ss.map(glyphStrokeInfo);if(A.some(a=>a.size<13||a.L<18))return null;
    if(ss.length===2){
      const [a,b]=A;
      if(straight(a)&&straight(b)){
        if(horiz(a)&&horiz(b)&&Math.abs(a.cy-b.cy)>Math.max(a.w,b.w)*.18)return '=';
        if(glyphCross(a,b)&&!(horiz(a)&&horiz(b)))return 'X';
      }
      return null;
    }
    if(ss.length!==1)return null;
    const a=A[0];
    const z=zigzag(a.pts,Math.max(8,a.h*.28));
    if(!a.closed&&a.w>a.h*.38&&a.h>a.w*.38&&z.rev===3)return z.first<0?'M':'W';
    const {rot,corners}=turnInfo(a.pts),R=Math.abs(rot);
    if(R>8.2)return '@';
    if(corners.length===3&&R>4.7)return 'V';
    if(R>4.7&&corners.length<=1)return 'O';
    if(corners.length===2&&corners[0].s*corners[1].s<0&&a.w>a.h*.5)return 'Z';
    if(corners.length===1&&a.w>a.h*.3)return 'V';
    return null;
  };

  function recover(){
    if(recCd>0){cdMsg(recCd);return;}
    const p=player.group.position,nec=save.clazz===3;
    recCd=REC_CD;hp=Math.min(maxHp,hp+maxHp*.45);
    if(nec)boneDust=maxBoneDust;else mana=maxMana;
    updateHud();startAnim('cast');playSfx('parry');
    pop(nec?'🦴 RECOVERED':'✨ RECOVERED');
    const n=nec?'bonedust':'heal';
    fxSpell(n,p.x,p.z,0,p.x,p.z);send({k:'fx',n,x:p.x,z:p.z,a:0,tx:p.x,tz:p.z});
  }
  const MM={X:'fire',Z:'bolt',M:'barrier',W:'nado',O:'blink','@':'meteor',V:'frost'};
  const NM_={X:1,Z:2,M:0,W:5,O:6,'@':3,V:7};
  window.glyphDispatch=function(g){
    if(dead||gameState!=='play')return;
    if(g==='=')return recover();
    if(save.clazz===3){necroCast(NM_[g]);return;}
    const s=MM[g],m0=mana;
    if(s==='frost'||s==='meteor'){
      window.__pixelBladeExpansion.castExpandedMage(s);
      if(mana<m0&&window.__SL){const p=player.group.position,a=playerYaw||0,d=s==='meteor'?20:0;window.__SL.mageBlast(p.x+Math.sin(a)*d,p.z+Math.cos(a)*d,window.__SL.mageCol(s),1.3);}
    }else castSpell(s);
  };
})();

/* ═══════════════════════════════════════════════════════════════
   PRACTICE DUMMY · ARCHER CHARGE SHOT · GLYPH FEEDBACK
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const st=document.createElement('style');
  st.textContent='.slDmg,#slDLbl{position:fixed;pointer-events:none;z-index:6;transform:translate(-50%,-50%);font:900 18px system-ui;text-shadow:0 2px 4px #000,0 0 8px #000}#slDLbl{font:800 11px system-ui;color:#ffe9a8;letter-spacing:.5px;display:none}'+
  '#slCharge{position:fixed;width:76px;height:76px;border-radius:50%;pointer-events:none;z-index:6;display:none;--p:0;--c:#fff;background:conic-gradient(var(--c) calc(var(--p)*1%),#ffffff22 0);-webkit-mask:radial-gradient(circle,transparent 56%,#000 58%);mask:radial-gradient(circle,transparent 56%,#000 58%)}'+
  '#slCharge.full{animation:slPulse .22s infinite alternate;filter:drop-shadow(0 0 10px #ff9a2e)}@keyframes slPulse{to{transform:scale(1.18)}}'+
  '#slGlyph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;opacity:0;font:900 56px system-ui;text-shadow:0 0 18px currentColor}#slGlyph small{font:800 10px system-ui;letter-spacing:.6px;margin-top:-4px}';
  document.head.appendChild(st);
  const lbl=document.createElement('div');lbl.id='slDLbl';document.body.appendChild(lbl);
  const ring=document.createElement('div');ring.id='slCharge';document.body.appendChild(ring);
  const v3=new THREE.Vector3();
  const scr=(x,y,z)=>{v3.set(x,y,z).project(camera);return v3.z>1?null:{x:(v3.x*.5+.5)*innerWidth,y:(-v3.y*.5+.5)*innerHeight};};

  /* floating damage numbers */
  const nums=[];
  function floatText(x,y,z,txt,col){const e=document.createElement('div');e.className='slDmg';e.textContent=txt;e.style.color=col;document.body.appendChild(e);nums.push({e,x,y,z,t:0});}

  /* practice dummy */
  const D={x:0,z:0,g:null,total:0,w:0,placed:false,tm:0};
  function buildDummy(){
    const M=(g,m)=>new THREE.Mesh(g,m),g=new THREE.Group();
    const wood=new THREE.MeshStandardMaterial({color:0x7a5230,roughness:.95}),straw=new THREE.MeshStandardMaterial({color:0xd8b765,roughness:1});
    const add=(m,x,y,z)=>{m.position.set(x,y,z);g.add(m);return m;};
    add(M(new THREE.CylinderGeometry(.7,.8,.15,12),wood),0,.08,0);
    add(M(new THREE.CylinderGeometry(.12,.15,2.2,8),wood),0,1.1,0);
    add(M(new THREE.BoxGeometry(1.5,.14,.14),wood),0,1.6,0);
    add(M(new THREE.CylinderGeometry(.42,.5,1.1,12),straw),0,1.35,0);
    add(M(new THREE.SphereGeometry(.3,12,10),straw),0,2.15,0);
    [[.38,0xd62f2f],[.26,0xf4f0e6],[.14,0xd62f2f]].forEach(([r,c],i)=>{const m=add(M(new THREE.CylinderGeometry(r,r,.02,20),new THREE.MeshBasicMaterial({color:c})),0,1.4,.46+i*.01);m.rotation.x=Math.PI/2;});
    return g;
  }
  function hitDummy(dmg,col,tag){
    if(!D.g||dmg<=0)return;
    dmg=Math.round(dmg);D.total+=dmg;D.w=1;
    floatText(D.x+rand(-.4,.4),2.6,D.z+rand(-.4,.4),(tag?tag+' ':'')+dmg,col||'#ffe27a');
    burst(D.x,1.5,D.z,0xd8b765,8,3,3,.16,.5);
  }
  function castHit(dmg,range,cone,col,tag,fx,fz){
    if(!D.g)return;const p=player.group.position,dx=(fx!=null?fx:D.x)-p.x,dz=(fz!=null?fz:D.z)-p.z;
    const d=Math.hypot(D.x-p.x,D.z-p.z),ang=Math.abs(angDiff(Math.atan2(D.x-p.x,D.z-p.z),playerYaw||0));
    if(d<=range&&(cone>3||ang<cone))setTimeout(()=>hitDummy(dmg,col,tag),260);
  }
  const MH={fire:[22,18,.5,'#ff9a3d'],bolt:[18,17,.7,'#9ad8ff'],nado:[36,14,.6,'#ff6a1a'],frost:[34,7,9,'#8fe8ff'],meteor:[72,24,.6,'#ff5a2a']};
  const NH={1:[28,16,.4,'#66ffaa'],2:[12,15,.7,'#9b4dff'],3:[25,12,9,'#66ffaa'],5:[40,20,.9,'#66ffaa'],6:[30,18,.7,'#9b4dff'],7:[48,9,9,'#2a3cff']};
  const _cs=castSpell;
  castSpell=function(r){const m0=mana;_cs.apply(this,arguments);if(mana<m0&&MH[r])castHit(...MH[r].slice(0,3),MH[r][3],'');};
  const _nc=necroCast;
  necroCast=function(s){const d0=boneDust;_nc.apply(this,arguments);if(boneDust<d0&&NH[s])castHit(...NH[s].slice(0,3),NH[s][3],'');};
  const _ex=window.__pixelBladeExpansion&&window.__pixelBladeExpansion.castExpandedMage;
  if(_ex)window.__pixelBladeExpansion.castExpandedMage=function(s){const m0=mana;_ex.apply(this,arguments);if(mana<m0&&MH[s])castHit(...MH[s].slice(0,3),MH[s][3],'');};

  window.__SLD={D,hit:hitDummy};
  /* archer charge shot */
  const _fa=fireArrow;
  fireArrow=function(a){
    const ch=bow?Math.min(1,(bow.t||0)/1.2):0,n0=projectiles.length;
    _fa.apply(this,arguments);
    const pr=projectiles[projectiles.length-1];
    if(projectiles.length>n0&&pr&&pr.kind==='arrow'){
      const k=1+ch*.6;pr.vx*=k;pr.vz*=k;pr.life*=k;pr.dm=.6+ch*1.1;pr.fromBow=true;
      if(ch>.85){pr.m.scale.set(1.6,1.6,1.4);pr.m.material.color.setHex(0xffb02e);if(window.__SL)window.__SL.flash(pr.m.position.x,1.5,pr.m.position.z,0xffc23d,2,2.5,pr.m,0xff8a1f);}
    }
  };

  /* glyph feedback on the spell pad */
  const GN={mage:{X:'FIREBOLT',Z:'ARC LIGHTNING',M:'AEGIS',W:'PYRONADO',O:'BLINK','=':'RECOVERY','@':'METEOR',V:'FROST NOVA'},necro:{X:'BONE SPEAR',Z:'CURSE',M:'RAISE SKELETON',W:'DEATH HOST',O:'SOUL DRAIN','=':'REPLENISH','@':'CORPSE BLAST',V:'GRAVE QUAKE'}};
  const pad=document.getElementById('mageDrawUI'),gf=document.createElement('div');gf.id='slGlyph';
  if(pad){if(getComputedStyle(pad).position==='static')pad.style.position='relative';pad.appendChild(gf);
    pad.addEventListener('pointerdown',()=>{try{const n=save.clazz===3;mctx.shadowBlur=14;mctx.shadowColor=n?'#66ffaa':'#7ae0ff';}catch(e){}},true);}
  let gT=0;
  const _rg=recog;
  recog=function(ss){
    const r=_rg(ss),n=save.clazz===3;
    gf.innerHTML=r?'✦':'✕';
    gf.style.color=r?(n?'#8bffb2':'#9fe4ff'):'#ff6a6a';gf.style.opacity=1;gT=.9;
    return r;
  };

  /* per-frame */
  let lt=performance.now();
  (function tick(n){
    requestAnimationFrame(tick);const dt=Math.min(.05,(n-lt)/1000);lt=n;
    if(gT>0){gT-=dt;if(gT<.4)gf.style.opacity=Math.max(0,gT/.4);}
    if(bow){bow.t=(bow.t||0)+dt;const p=Math.min(1,bow.t/1.2);ring.style.display='block';ring.style.left=(bow.x-38)+'px';ring.style.top=(bow.y-38)+'px';
      ring.style.setProperty('--p',p*100);ring.style.setProperty('--c',p<.5?'#ffffff':p<1?'#ffd75e':'#ff8a1f');ring.classList.toggle('full',p>=1);}
    else ring.style.display='none';
    if(gameState!=='play'){lbl.style.display='none';return;}
    if(!D.placed&&player&&player.group){
      const p=player.group.position;D.x=p.x-Math.sin(camYaw)*8;D.z=p.z-Math.cos(camYaw)*8;
      D.g=buildDummy();D.g.position.set(D.x,0,D.z);D.g.rotation.y=Math.atan2(p.x-D.x,p.z-D.z);scene.add(D.g);D.placed=true;
    }
    if(D.g){
      D.tm+=dt;D.w=Math.max(0,D.w-dt*2.2);D.g.rotation.z=Math.sin(D.tm*26)*D.w*.22;
      for(let i=projectiles.length-1;i>=0;i--){const pr=projectiles[i];
        if(pr.own&&pr.kind==='arrow'&&Math.hypot(pr.m.position.x-D.x,pr.m.position.z-D.z)<1.1){hitDummy(25*(pr.dm||1),pr.dm>1.5?'#ff8a1f':'#ffe27a',pr.dm>1.5?'FULL DRAW':'');window.slApply&&slApply('dummy',D,pr.el,25*(pr.dm||1));pr.life=0;}}
      const pp=player.group.position,d=Math.hypot(pp.x-D.x,pp.z-D.z),s=scr(D.x,3.1,D.z);
      if(s&&d<35){lbl.style.display='block';lbl.style.left=s.x+'px';lbl.style.top=s.y+'px';lbl.textContent='PRACTICE DUMMY · '+D.total+' DMG';}else lbl.style.display='none';
    }
    for(let i=nums.length-1;i>=0;i--){const q=nums[i];q.t+=dt;const s=scr(q.x,q.y+q.t*1.6,q.z);
      if(q.t>.9||!s){q.e.remove();nums.splice(i,1);continue;}
      q.e.style.left=s.x+'px';q.e.style.top=s.y+'px';q.e.style.opacity=1-q.t/.9;q.e.style.fontSize=(18+Math.max(0,.25-q.t)*50)+'px';}
  })(lt);
})();

/* ═══════════════════════════════════════════════════════════════
   UI REVAMP · CLASS GUIDE · LOFI NIGHT MUSIC & AMBIENCE
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const CLS=['#ffd75e','#7ae0ff','#8fe58a','#66ffaa'];
  const css=document.createElement('style');
  css.textContent=`
:root{--ac:#ffd75e;--glass:rgba(12,18,36,.55)}
#topBar>div:first-child{background:var(--glass);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid color-mix(in srgb,var(--ac) 45%,transparent);border-radius:18px;padding:10px 12px 8px;box-shadow:0 6px 24px #0008,inset 0 0 18px #ffffff08}
#hpWrap,#manaWrap,#staminaWrap{border:none!important;background:#05080f99!important;box-shadow:inset 0 1px 3px #000c,0 0 0 1px #ffffff1a!important}
#hpWrap{height:14px!important}#manaWrap{height:10px!important}
#hpBar{background:linear-gradient(180deg,#ff8f9c,#e0213f 55%,#8e0f26)!important;box-shadow:0 0 12px #ff2d5588}
#manaBar{background:linear-gradient(180deg,#9be0ff,#2d8cff 55%,#1349a8)!important;box-shadow:0 0 10px #4aa8ff88}
#hpText{font:700 10px/1 system-ui;letter-spacing:1.4px;color:#dfe8ff;text-shadow:0 1px 2px #000;margin:3px 0 2px}
#scoreBox{background:var(--glass);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid #ffffff22;border-radius:16px;padding:8px 14px;text-shadow:0 1px 2px #000;box-shadow:0 6px 24px #0008}
#scoreBox .big{font:900 22px system-ui;background:linear-gradient(#fff,var(--ac));-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none}
#waveVal,#killVal{font:700 10px system-ui;letter-spacing:2px;color:#b9c6e6}
#minimapWrap{border:2px solid var(--ac);box-shadow:0 0 18px color-mix(in srgb,var(--ac) 40%,transparent),inset 0 0 20px #000c}
#minimapCompass{color:var(--ac)}
.mpb{background:radial-gradient(circle at 35% 28%,#ffffff2e,var(--glass) 62%);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:2px solid color-mix(in srgb,var(--ac) 75%,transparent);box-shadow:0 4px 16px #0009,0 0 14px color-mix(in srgb,var(--ac) 30%,transparent),inset 0 2px 6px #ffffff22;letter-spacing:.6px;transition:transform .08s,filter .08s}
.mpb:active{transform:scale(.92);filter:brightness(1.35)}
#mageDrawUI{background:radial-gradient(circle at 50% 40%,#1b2a52cc,#070b18ee);border-radius:26px;box-shadow:0 0 24px color-mix(in srgb,var(--ac) 35%,transparent),inset 0 0 30px #000;animation:slBreath 3.2s ease-in-out infinite}
#mageDrawUI::before{content:'';position:absolute;inset:7px;border:1px dashed color-mix(in srgb,var(--ac) 45%,transparent);border-radius:19px;pointer-events:none}
@keyframes slBreath{50%{box-shadow:0 0 38px color-mix(in srgb,var(--ac) 60%,transparent),inset 0 0 30px #000}}
#mageLabel,#glyphGuide{display:none!important}
#hint{font:600 11px system-ui;letter-spacing:.6px;text-shadow:0 1px 3px #000,0 0 8px #000}
.btn{border-radius:16px!important;letter-spacing:.8px;transition:transform .15s,filter .2s;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.btn:hover{transform:translateY(-2px);filter:brightness(1.12)}.btn:active{transform:scale(.97)}.btn small{opacity:.75;letter-spacing:.3px}
#menuMain{background-image:radial-gradient(ellipse at 18% 8%,#2a3f7a66,transparent 55%),radial-gradient(ellipse at 85% 92%,#7a3a8a55,transparent 50%)}
#menuMain .title{background:linear-gradient(180deg,#fff 0,#ffe08a 45%,#d8901a 100%);-webkit-background-clip:text;background-clip:text;color:transparent!important;text-shadow:none!important;filter:drop-shadow(0 4px 0 #0009) drop-shadow(0 0 22px #ffb84a55);animation:slFloat 5s ease-in-out infinite}
@keyframes slFloat{50%{transform:translateY(-4px)}}
#slNight{position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at 50% 42%,transparent 38%,#050a2acc 100%);opacity:0;mix-blend-mode:multiply}
#slBtns{position:fixed;right:25px;top:226px;z-index:7;display:none;flex-direction:column;gap:8px}
#slBtns div{width:50px;height:44px;border-radius:14px;background:var(--glass);border:2px solid color-mix(in srgb,var(--ac) 70%,transparent);color:var(--ac);font:800 18px system-ui;display:flex;align-items:center;justify-content:center;pointer-events:auto;cursor:pointer;backdrop-filter:blur(6px);box-shadow:0 4px 14px #0008}
#slInfo{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:14px;background:#050914d9;backdrop-filter:blur(6px);pointer-events:auto}
#slInfo.open{display:flex}
.slPanel{width:min(560px,96vw);max-height:90vh;overflow:auto;background:linear-gradient(150deg,#17243aee,#090e19f2);border:1px solid color-mix(in srgb,var(--tc,#ffd75e) 70%,transparent);border-radius:22px;padding:16px;color:#fff;font-family:system-ui;box-shadow:0 20px 70px #000c,0 0 30px color-mix(in srgb,var(--tc,#ffd75e) 30%,transparent)}
.slHead{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.slHead b{letter-spacing:3px;font-size:18px;color:var(--tc,#ffd75e)}
.slX{padding:8px 12px;border-radius:10px;background:#233257;border:1px solid #7894c9;cursor:pointer;font-weight:700}
.slTabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.slTabs div{padding:8px 2px;text-align:center;border-radius:12px;background:#1a2842;border:1px solid #ffffff22;font:700 11px system-ui;cursor:pointer}
.slTabs div.on{background:color-mix(in srgb,var(--tc) 28%,#0b1220);border-color:var(--tc);color:#fff}
.slTabs span{display:block;font-size:20px}
.slRole{color:var(--tc);font:800 13px system-ui;letter-spacing:1.5px;margin-bottom:8px}
.slPanel li{margin:0 0 6px;font-size:13px;line-height:1.45;color:#d6e0f5}
.slPanel ul{padding-left:18px;margin:0 0 12px}
.slG{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.slG div{display:flex;gap:9px;align-items:center;background:#0d1526;border:1px solid #ffffff1a;border-radius:12px;padding:6px 9px}
.slG b{font:900 24px 'Courier New',monospace;color:var(--tc);width:26px;text-align:center}
.slG i{font-style:normal;font-weight:700;font-size:12px;display:block}.slG small{color:#9eb5d9;font-size:10px}
.slFoot{margin-top:12px;color:#8ea3c8;font-size:11px;line-height:1.5}`;
  document.head.appendChild(css);

  /* ---- class guide ---- */
  const MG=[['X','Firebolt','Fast flaming projectile'],['Z','Arc Lightning','Lightning strike'],['M','Arcane Aegis','Protective shield'],['W','Pyronado','Rotating fire tornado'],['O','Blink','Short-range teleport'],['=','Arcane Recovery','Restores health and mana'],['@','Meteor','Massive falling meteor'],['V','Frost Nova','Freezing radial blast'],['Λ','Tidal Surge','Water blast that soaks enemies']];
  const NG=[['X','Bone Spear','Piercing bone projectile'],['Z','Curse','Weakens enemies'],['M','Raise Skeleton','Summons one undead warrior'],['W','Death Host','Summons an undead army'],['O','Soul Drain','Steals enemy life'],['=','Grave Replenishment','Restores health and bone dust'],['@','Corpse Blast','Explodes a corpse'],['V','Grave Quake','Ground eruption'],['Λ','Grasping Dead','Skeletal hands root enemies']];
  const INFO=[
   {n:'Knight',ic:'⚔',c:'#ffd75e',role:'FRONT-LINE DUELIST',l:['ATTACK swings your blade; HEAVY hits harder and breaks guards.','Hold BLOCK, or tap PARRY just before a hit, then COUNTER.','DASH through telegraphed attacks to avoid damage.','Hold LOCK to target the nearest enemy.']},
   {n:'Mage',ic:'🔮',c:'#7ae0ff',role:'GLYPH CASTER · LIGHT',l:['Draw runes on the pad at the bottom-right. Each spell costs mana.','Every spell lights the area in its own colour.','Water then cold (or cold then water) freezes enemies. Fire on a soaked enemy makes steam.','Recovery has a long cooldown, so save it for emergencies.'],g:MG},
   {n:'Archer',ic:'🏹',c:'#8fe58a',role:'RANGED MARKSMAN',l:['Hold low on the right side, pull back, slide to aim, release.','Hold the pull for about 1.2 s for a full draw: faster, farther, about 1.7× damage.','A full draw glows gold. A quick tap is only about 60% damage.','Tap the arrow button to switch between fire, water and cold arrows.','Water + cold freezes enemies solid. Fire + water makes steam that adds bonus damage.','DASH to reposition and keep your distance.']},
   {n:'Necromancer',ic:'☠',c:'#66ffaa',role:'GLYPH CASTER · DARKNESS',l:['Draw runes on the pad. Spells spend bone dust.','Every rite dims the world in green, purple and blue.','Skeletons fight for you. Hold LOCK to target an enemy.','Recovery has a long cooldown.'],g:NG}];
  const wrap=document.createElement('div');wrap.id='slInfo';
  wrap.innerHTML='<div class="slPanel"><div class="slHead"><b>CLASS GUIDE</b><div class="slX" id="slXc">CLOSE ✕</div></div><div class="slTabs" id="slTabs"></div><div id="slBody"></div><div class="slFoot">Open the realm map from the compass button. Tap the horse or dragon icon to summon a mount. A practice dummy stands near where you start.</div></div>';
  document.body.appendChild(wrap);
  const panel=wrap.firstChild,tabs=wrap.querySelector('#slTabs'),bodyEl=wrap.querySelector('#slBody');
  function showTab(i){
    const d=INFO[i];panel.style.setProperty('--tc',d.c);
    [...tabs.children].forEach((t,k)=>t.classList.toggle('on',k===i));
    bodyEl.innerHTML='<div class="slRole">'+d.role+'</div><ul>'+d.l.map(x=>'<li>'+x+'</li>').join('')+'</ul>'+(d.g?'<div class="slG">'+d.g.map(g=>'<div><b>'+g[0]+'</b><span><i>'+g[1]+'</i><small>'+g[2]+'</small></span></div>').join('')+'</div>':'');
  }
  INFO.forEach((d,i)=>{const t=document.createElement('div');t.innerHTML='<span>'+d.ic+'</span>'+d.n;t.onclick=()=>showTab(i);tabs.appendChild(t);});
  const openInfo=()=>{showTab(Math.max(0,Math.min(3,save.clazz|0)));wrap.classList.add('open');};
  wrap.querySelector('#slXc').onclick=()=>wrap.classList.remove('open');
  wrap.addEventListener('pointerdown',e=>{if(e.target===wrap)wrap.classList.remove('open');});
  const acts=document.querySelector('#menuMain .menuActions'),foot=acts&&acts.querySelector('.menuFooter');
  if(acts){const b=document.createElement('div');b.className='btn';b.id='btnGuide';b.innerHTML='📖 &nbsp; CLASS GUIDE<small>Controls and spells for all four classes</small>';b.onclick=openInfo;acts.insertBefore(b,foot||null);}
  const bt=document.createElement('div');bt.id='slBtns';bt.innerHTML='<div id="slI">ℹ</div><div id="slM">♪</div>';document.body.appendChild(bt);
  bt.querySelector('#slI').onclick=openInfo;
  const night=document.createElement('div');night.id='slNight';document.body.appendChild(night);

  /* ---- audio ---- */
  let AC,master,musicBus,ambBus,rev,nb,muted=false,nightMus=0,calmMus=0,nextT=0,step=0,bar=0,nextOwl=0;
  const BEAT=60/74,CH=[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]],PENT=[72,74,76,79,81,84];
  const mf=n=>440*Math.pow(2,(n-69)/12),ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x);};
  const env=(g,t,a,d,pk)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.exponentialRampToValueAtTime(.0008,t+a+d);};
  function osc(ty,f,t,d,pk,dest,det){const o=AC.createOscillator(),g=AC.createGain();o.type=ty;o.frequency.value=f;if(det)o.detune.value=det;env(g,t,.008,d,pk);o.connect(g);g.connect(dest);o.start(t);o.stop(t+d+.1);return o;}
  function ep(f,t,d,v){osc('sine',f,t,d,v,musicBus,(Math.random()-.5)*8);osc('triangle',f*2,t,d*.7,v*.22,musicBus,3);}
  function hit(t,d,v,type,fr){const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=nb;f.type=type;f.frequency.value=fr;env(g,t,.002,d,v);s.connect(f);f.connect(g);g.connect(musicBus);s.start(t,Math.random()*1.5);s.stop(t+d+.05);}
  function kick(t){const o=AC.createOscillator(),g=AC.createGain();o.frequency.setValueAtTime(125,t);o.frequency.exponentialRampToValueAtTime(42,t+.16);env(g,t,.003,.24,.3);o.connect(g);g.connect(musicBus);o.start(t);o.stop(t+.3);}
  function bell(f,t,v){[[0,1],[.75,.4],[1.5,.18]].forEach(([dl,k])=>{osc('sine',f,t+BEAT*dl,1,v*k,musicBus);osc('sine',f*2.01,t+BEAT*dl,.5,v*k*.15,musicBus);});}
  function playStep(s,b,t){
    const c=CH[b];
    if(nightMus<=.45){if(s===0)c.forEach((n,i)=>ep(mf(n),t+i*.2,BEAT*6,.04));if(s===4&&Math.random()<.5)bell(mf(PENT[(Math.random()*PENT.length)|0]),t,.04);return;}
    if(s===0){c.forEach((n,i)=>ep(mf(n),t+i*.012,BEAT*3.4,.07));osc('sine',mf(c[0]-12),t,BEAT*1.8,.2,musicBus);}
    if(s===3)c.slice(1).forEach(n=>ep(mf(n),t,BEAT*.9,.05));
    if(s===4)osc('sine',mf(c[0]-12),t,BEAT,.15,musicBus);
    if(s===0||s===5)kick(t);
    if(s===2||s===6)hit(t,.16,.07,'bandpass',1800);
    if(Math.random()>.15)hit(t,.05,s%2?.018:.03,'highpass',3500);
    if(s%2===0&&Math.random()<.35)bell(mf(PENT[(Math.random()*PENT.length)|0]),t+(Math.random()-.5)*.016,.05);
  }
  function sched(){
    if(!AC||AC.state!=='running')return;
    if(Math.max(nightMus,calmMus)<.03){nextT=AC.currentTime+.1;return;}
    if(nextT<AC.currentTime-.5)nextT=AC.currentTime+.05;
    while(nextT<AC.currentTime+.2){playStep(step,bar,nextT+(step%2?BEAT*.1:0));nextT+=BEAT/2;if(++step>=8){step=0;bar=(bar+1)%4;}}
  }
  let windG,rainG;
  function initAudio(){
    if(AC)return;
    try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
    master=AC.createGain();master.gain.value=muted?0:.9;const cp=AC.createDynamicsCompressor();master.connect(cp);cp.connect(AC.destination);
    const len=AC.sampleRate*2.2,ib=AC.createBuffer(2,len,AC.sampleRate);
    for(let c=0;c<2;c++){const d=ib.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
    rev=AC.createConvolver();rev.buffer=ib;const rg=AC.createGain();rg.gain.value=.5;rev.connect(rg);rg.connect(master);
    musicBus=AC.createGain();musicBus.gain.value=0;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3200;musicBus.connect(lp);lp.connect(master);lp.connect(rev);
    ambBus=AC.createGain();ambBus.gain.value=0;ambBus.connect(master);const asend=AC.createGain();asend.gain.value=.35;ambBus.connect(asend);asend.connect(rev);
    nb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
    /* vinyl crackle */
    const cb=AC.createBuffer(1,AC.sampleRate*3,AC.sampleRate),cd=cb.getChannelData(0);for(let i=0;i<cd.length;i++)cd[i]=Math.random()<.0007?(Math.random()*2-1)*.7:(Math.random()*2-1)*.004;
    const cs=AC.createBufferSource(),cf=AC.createBiquadFilter(),cg=AC.createGain();cs.buffer=cb;cs.loop=true;cf.type='highpass';cf.frequency.value=1500;cg.gain.value=.5;cs.connect(cf);cf.connect(cg);cg.connect(musicBus);cs.start();
    /* wind + rain beds */
    const loop=(type,fr,q)=>{const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=nb;s.loop=true;f.type=type;f.frequency.value=fr;f.Q.value=q;g.gain.value=0;s.connect(f);f.connect(g);g.connect(ambBus);s.start();return g;};
    windG=loop('bandpass',380,.6);rainG=loop('highpass',1200,.3);
    const lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=.09;lg.gain.value=.008;lfo.connect(lg);lg.connect(windG.gain);lfo.start();
    setInterval(sched,30);setInterval(ambTick,250);
  }
  function cricket(n){
    const f=4200+Math.random()*500,t0=AC.currentTime+.02,p=AC.createStereoPanner?AC.createStereoPanner():null;if(p){p.pan.value=Math.random()*2-1;p.connect(ambBus);}
    for(let k=0;k<4;k++)osc('sine',f,t0+k*.07,.035,.014*n,p||ambBus);
  }
  window.__SLA={crackle:function(v){if(!AC||!nb)return;const t=AC.currentTime,sr=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();sr.buffer=nb;f.type='bandpass';f.frequency.value=1500+Math.random()*3000;f.Q.value=2;env(g,t,.002,.04+Math.random()*.05,v);sr.connect(f);f.connect(g);g.connect(ambBus);sr.start(t,Math.random()*1.5);sr.stop(t+.12);}};
  function owl(){
    const t=AC.currentTime+.05,lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;lp.connect(ambBus);
    [[420,0,.3],[420,.5,.3],[372,1,.7]].forEach(([f,dl,d])=>{const o=osc('sine',f,t+dl,d,.06,lp);o.frequency.setValueAtTime(f,t+dl);o.frequency.exponentialRampToValueAtTime(f*.93,t+dl+d);});
  }
  function ambTick(){
    if(!AC)return;
    const play=gameState==='play',n=weather.night||0,r=weather.rain||0,t=AC.currentTime;
    nightMus=play?ss(.5,.85,n):0;calmMus=play?Math.max(ss(.2,.4,n),ss(.25,.6,r))*(1-ss(.5,.85,n)):0;
    musicBus.gain.setTargetAtTime(Math.max(nightMus*.9,calmMus*.7)*(window.SLFX?SLFX.music:1),t,1.5);
    ambBus.gain.setTargetAtTime(play?(window.SLFX?SLFX.amb:1):0,t,.8);
    windG.gain.setTargetAtTime(.012+.02*n+.03*r,t,1);rainG.gain.setTargetAtTime(r*.06,t,.6);
    night.style.opacity=play?(n*.5).toFixed(2):0;
    if(play&&n>.55&&r<.3&&Math.random()<.4)cricket(n);
    if(play&&n>.6&&r<.4&&performance.now()>nextOwl){if(nextOwl)owl();nextOwl=performance.now()+(18+Math.random()*22)*1000;}
  }
  function tick(){if(!AC||muted)return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type='triangle';o.frequency.setValueAtTime(560,t);o.frequency.exponentialRampToValueAtTime(780,t+.05);env(g,t,.004,.07,.05);o.connect(g);g.connect(master);o.start(t);o.stop(t+.12);}
  function chime(ok){
    if(!AC||muted)return;const t=AC.currentTime,n=save.clazz===3;
    if(!ok){osc('square',190,t,.12,.03,master);return;}
    if(n){osc('triangle',196,t,.9,.08,rev);osc('triangle',294,t,.9,.05,rev);osc('sine',98,t,1,.1,master);}
    else{osc('sine',880,t,.9,.06,rev);osc('sine',1320,t+.05,.8,.04,rev);osc('sine',1760,t+.1,.7,.025,rev);}
  }
  ['pointerdown','keydown','touchstart'].forEach(e=>addEventListener(e,()=>{initAudio();if(AC&&AC.state==='suspended')AC.resume();},{passive:true}));
  document.addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('.btn,.mpb,#slBtns div,.slTabs div,.slX'))tick();},true);
  bt.querySelector('#slM').onclick=()=>{muted=!muted;if(master)master.gain.value=muted?0:.9;bt.querySelector('#slM').style.opacity=muted?.4:1;};
  const _rg=recog;recog=function(ss){const r=_rg(ss);chime(!!r);return r;};

  /* accent colour + HUD buttons visibility */
  setInterval(()=>{
    document.documentElement.style.setProperty('--ac',CLS[Math.max(0,Math.min(3,save.clazz|0))]);
    bt.style.display=(gameState==='play'&&getComputedStyle(document.getElementById('hud')).display!=='none')?'flex':'none';
  },400);
})();

/* ═══ LAYOUT FIX: stop bottom-right and right-column buttons overlapping ═══ */
(function(){
  const st=document.createElement('style');
  st.textContent=`
:root{--padw:174px}
@media(orientation:portrait){:root{--padw:154px}}
@media(orientation:landscape) and (max-height:520px){:root{--padw:132px}}
@media(orientation:landscape) and (max-height:420px){:root{--padw:120px}}
#mageDrawUI{width:var(--padw)!important;height:var(--padw)!important;bottom:14px!important;right:14px!important}
body.slCaster #soloAttack{right:calc(var(--padw) + 28px)}
body.slCaster #mpBtns .mpb{translate:calc(-1 * (var(--padw) + 10px)) 0}
#mapOpenBtn{top:170px!important;height:40px!important}
#slBtns{right:84px;top:170px;flex-direction:row;gap:6px}
#slBtns div{width:44px;height:40px;font-size:16px}`;
  document.head.appendChild(st);
  setInterval(()=>{const p=document.getElementById('mageDrawUI');document.body.classList.toggle('slCaster',!!p&&getComputedStyle(p).display!=='none');},300);
})();

/* ═══════════════════════════════════════════════════════════════
   SETTINGS · QUICK MENU · CAMPFIRES · MOON & SHOOTING STARS
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const S=window.SLFX={fx:1,music:1,amb:1,shake:true};
  try{Object.assign(S,JSON.parse(localStorage.getItem('slSettings')||'{}'));}catch(e){}
  const save_=()=>{try{localStorage.setItem('slSettings',JSON.stringify(S));}catch(e){}};

  const css=document.createElement('style');
  css.textContent=`
#slBtns{display:none!important;padding:8px;border-radius:16px;background:var(--glass);border:1px solid color-mix(in srgb,var(--ac) 45%,transparent);backdrop-filter:blur(8px);left:76px;right:auto;top:50%;transform:translateY(-50%);z-index:9;flex-wrap:wrap;width:104px;max-width:calc(100vw - 110px);box-shadow:0 6px 24px #0008}
#slBtns.open{display:grid!important;grid-template-columns:repeat(2,44px);gap:6px}
#slBtns>*{position:static!important;width:44px!important;height:40px!important;border-radius:14px!important;font-size:17px!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;margin:0!important}
#slMenu{position:fixed;left:16px;right:auto;top:50%;transform:translateY(-50%);width:50px;height:50px;border-radius:16px;z-index:12;display:none;align-items:center;justify-content:center;font:800 22px system-ui;color:var(--ac);cursor:pointer;box-shadow:0 5px 18px #0009}
#slSet{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:14px;background:#050914d9;backdrop-filter:blur(6px);pointer-events:auto}
#slSet.open{display:flex}
.slRow{margin:0 0 14px;color:#d6e0f5;font:600 13px system-ui}
.slRow div{display:flex;justify-content:space-between;margin-bottom:4px}
.slRow input[type=range]{width:100%;accent-color:var(--ac)}
.slTg{padding:8px 14px;border-radius:12px;background:#1a2842;border:1px solid #ffffff33;cursor:pointer;font-weight:700}
#slRest{position:fixed;left:50%;bottom:74px;transform:translateX(-50%);padding:6px 14px;border-radius:999px;background:var(--glass);border:1px solid #ffb35a88;color:#ffd9a0;font:700 12px system-ui;letter-spacing:1px;z-index:6;pointer-events:none;display:none;backdrop-filter:blur(6px)}`;
  document.head.appendChild(css);

  /* settings modal */
  const set=document.createElement('div');set.id='slSet';
  set.innerHTML='<div class="slPanel" style="--tc:var(--ac)"><div class="slHead"><b>SETTINGS</b><div class="slX" id="slSx">CLOSE ✕</div></div>'+
   '<div class="slRow"><div><span>Spell effects</span><span id="vFx"></span></div><input type="range" id="rFx" min="0" max="150"></div>'+
   '<div class="slRow"><div><span>Music volume</span><span id="vMu"></span></div><input type="range" id="rMu" min="0" max="100"></div>'+
   '<div class="slRow"><div><span>Ambience volume</span><span id="vAm"></span></div><input type="range" id="rAm" min="0" max="100"></div>'+
   '<div class="slRow"><div><span>Screen shake</span><span class="slTg" id="tSh"></span></div></div>'+
   '<div class="slFoot">Saved on this device.</div></div>';
  document.body.appendChild(set);
  const $=id=>set.querySelector('#'+id);
  function sync(){
    $('rFx').value=S.fx*100;$('vFx').textContent=Math.round(S.fx*100)+'%';
    $('rMu').value=S.music*100;$('vMu').textContent=Math.round(S.music*100)+'%';
    $('rAm').value=S.amb*100;$('vAm').textContent=Math.round(S.amb*100)+'%';
    $('tSh').textContent=S.shake?'ON':'OFF';
  }
  $('rFx').oninput=e=>{S.fx=e.target.value/100;sync();save_();};
  $('rMu').oninput=e=>{S.music=e.target.value/100;sync();save_();};
  $('rAm').oninput=e=>{S.amb=e.target.value/100;sync();save_();};
  $('tSh').onclick=()=>{S.shake=!S.shake;sync();save_();};
  $('slSx').onclick=()=>set.classList.remove('open');
  set.addEventListener('pointerdown',e=>{if(e.target===set)set.classList.remove('open');});
  sync();

  /* quick menu: one button that opens a tray of all side buttons */
  const tray=document.getElementById('slBtns'),menu=document.createElement('div');
  menu.id='slMenu';menu.className='mpb';menu.textContent='☰';document.body.appendChild(menu);
  const gear=document.createElement('div');gear.id='slS';gear.className='mpb';gear.textContent='⚙';gear.onclick=()=>{sync();set.classList.add('open');};
  const first=tray.firstChild;
  ['mapOpenBtn','miniToggle','bMount','bWyv'].forEach(id=>{const e=document.getElementById(id);if(e)tray.insertBefore(e,first);});
  tray.insertBefore(gear,tray.querySelector('#slM'));
  ['slI','slM'].forEach(id=>{const e=tray.querySelector('#'+id);if(e)e.classList.add('mpb');});
  menu.addEventListener('pointerdown',e=>e.stopPropagation());
  menu.onclick=()=>tray.classList.toggle('open');
  tray.addEventListener('click',e=>{if(e.target.closest('#slI,#slS,#mapOpenBtn'))setTimeout(()=>tray.classList.remove('open'),60);});

  /* campfires */
  const fires=[];let placed=false;
  const gcv=document.createElement('canvas');gcv.width=gcv.height=64;
  {const x=gcv.getContext('2d'),g=x.createRadialGradient(32,32,2,32,32,32);g.addColorStop(0,'rgba(255,170,80,.9)');g.addColorStop(1,'rgba(255,120,40,0)');x.fillStyle=g;x.fillRect(0,0,64,64);}
  const gtex=new THREE.CanvasTexture(gcv);
  function buildFire(x,z){
    const g=new THREE.Group(),M=(a,b)=>new THREE.Mesh(a,b);
    const wood=new THREE.MeshStandardMaterial({color:0x5a3a1e,roughness:1}),rock=new THREE.MeshStandardMaterial({color:0x7d8088,roughness:1});
    for(let i=0;i<3;i++){const l=M(new THREE.CylinderGeometry(.1,.1,1.1,6),wood);l.position.y=.15;l.rotation.z=Math.PI/2;l.rotation.y=i*Math.PI/3;g.add(l);}
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2,r=M(new THREE.DodecahedronGeometry(.17+Math.random()*.06),rock);r.position.set(Math.cos(a)*.85,.1,Math.sin(a)*.85);g.add(r);}
    const fl=[[.38,1.1,0xff5a14,.85],[.26,.9,0xff9a2e,.8],[.14,.65,0xffe08a,.9]].map(([r,h,c,o])=>{
      const m=M(new THREE.ConeGeometry(r,h,8),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:THREE.AdditiveBlending,depthWrite:false}));m.position.y=.2+h/2;m.userData.h=h;g.add(m);return m;});
    const gl=M(new THREE.CircleGeometry(4.5,24),new THREE.MeshBasicMaterial({map:gtex,transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false}));
    gl.rotation.x=-Math.PI/2;gl.position.y=.06;g.add(gl);
    const li=new THREE.PointLight(0xff8a3a,0,16,1.6);li.position.set(0,1.3,0);g.add(li);
    g.position.set(x,0,z);scene.add(g);return {x,z,fl,gl,li,em:0,ck:0};
  }

  /* moon + shooting stars */
  const mcv=document.createElement('canvas');mcv.width=mcv.height=128;
  {const x=mcv.getContext('2d'),g=x.createRadialGradient(64,64,10,64,64,64);g.addColorStop(0,'rgba(220,230,255,.5)');g.addColorStop(1,'rgba(220,230,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);
   x.fillStyle='#eef2ff';x.beginPath();x.arc(64,64,22,0,7);x.fill();x.fillStyle='rgba(150,165,200,.5)';[[56,58,5],[72,70,4],[66,52,3]].forEach(([a,b,r])=>{x.beginPath();x.arc(a,b,r,0,7);x.fill();});}
  const moon=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(mcv),transparent:true,opacity:0,depthWrite:false,fog:false}));
  moon.scale.set(60,60,1);moon.renderOrder=-1;scene.add(moon);
  const sgeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
  const star=new THREE.Line(sgeo,new THREE.LineBasicMaterial({color:0xcfe6ff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  star.frustumCulled=false;scene.add(star);
  let sT=0,sNext=performance.now()+12000,sP=new THREE.Vector3(),sD=new THREE.Vector3();

  const rest=document.createElement('div');rest.id='slRest';rest.textContent='🔥 RESTING BY THE FIRE';document.body.appendChild(rest);
  const fwd=new THREE.Vector3();let lt=performance.now(),hudT=0,tm=0;
  (function loop(n){
    requestAnimationFrame(loop);const dt=Math.min(.05,(n-lt)/1000);lt=n;tm+=dt;
    const play=gameState==='play',night=weather.night||0;
    menu.style.display=(play&&getComputedStyle(document.getElementById('hud')).display!=='none')?'flex':'none';
    if(!play)tray.classList.remove('open');
    if(!S.shake&&typeof shake==='number')shake=0;
    /* moon */
    const mo=play?Math.max(0,(night-.35)/.4):0;moon.material.opacity=Math.min(1,mo);moon.visible=mo>.01;
    if(moon.visible){const d=SKY_U.uSun.value.clone().negate();d.y=Math.max(.2,d.y);d.normalize();moon.position.copy(camera.position).addScaledVector(d,245);}
    /* shooting star */
    if(play&&night>.6&&sT<=0&&n>sNext){
      camera.getWorldDirection(fwd);const az=Math.atan2(fwd.x,fwd.z)+(Math.random()-.5)*1.8,el=.35+Math.random()*.55;
      sP.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(235).add(camera.position);
      const sg=Math.random()<.5?1:-1;sD.set(Math.cos(az)*sg,-.28,-Math.sin(az)*sg).normalize();sT=.9;sNext=n+(25+Math.random()*35)*1000;
    }
    if(sT>0){
      sT-=dt;sP.addScaledVector(sD,175*dt);const k=Math.max(0,sT/.9),a=sgeo.attributes.position;
      a.setXYZ(0,sP.x,sP.y,sP.z);a.setXYZ(1,sP.x-sD.x*26,sP.y-sD.y*26,sP.z-sD.z*26);a.needsUpdate=true;star.material.opacity=Math.sin(k*Math.PI)*.9;
    }else star.material.opacity=0;
    /* campfires */
    if(!placed&&play&&player&&player.group){
      placed=true;const p=player.group.position,cy=camYaw,fx=-Math.sin(cy),fz=-Math.cos(cy),rx=Math.cos(cy),rz=-Math.sin(cy);
      fires.push(buildFire(p.x+fx*5+rx*8,p.z+fz*5+rz*8),buildFire(p.x-fx*14-rx*9,p.z-fz*14-rz*9));
    }
    let near=false;
    for(const f of fires){
      const fl=.85+.3*Math.sin(tm*13+f.x)+.15*Math.sin(tm*31+f.z);
      f.fl.forEach((m,i)=>{m.scale.set(.9+.15*Math.sin(tm*9+i),fl*(1-i*.08),.9+.15*Math.cos(tm*8+i));m.rotation.y=tm*(1+i);});
      f.li.intensity=(.5+1.8*night)*fl;f.gl.material.opacity=(.15+.5*night)*fl;
      if(!play)continue;
      const p=player.group.position,d=Math.hypot(p.x-f.x,p.z-f.z);
      if((f.em-=dt)<=0&&d<45){f.em=.3;burst(f.x,1,f.z,0xffa23a,1,.8,3,.12,.9);}
      if(d<14&&window.__SLA&&Math.random()<dt*3)window.__SLA.crackle(.02*(1-d/14));
      if(d<4)near=true;
    }
    if(near&&play&&!mp&&!dead){
      hp=Math.min(maxHp,hp+maxHp*.02*dt);mana=Math.min(maxMana,mana+maxMana*.03*dt);
      if((hudT-=dt)<=0){hudT=.5;updateHud();}
    }
    rest.style.display=(near&&play)?'block':'none';
  })(lt);
})();

/* ═══════════════════════════════════════════════════════════════
   ELEMENTS · WATER SPELL (Λ) · GRASPING DEAD (Λ) · ARCHER ARROW TYPES
   water+cold = freeze (ice-blue) · fire+water = steam (+2/3 combined dmg)
   ═══════════════════════════════════════════════════════════════ */
(function(){
  const ICE=new THREE.Color(0x9fe8ff);
  const ST=new WeakMap(),live=new Set();
  /* ---- targets ---- */
  function allTargets(){
    const o=[];
    if(localBoss&&questState.stage==='active'&&localBoss.hp>0)o.push({kind:'boss',ent:localBoss});
    if(window.__SLD&&__SLD.D.g)o.push({kind:'dummy',ent:__SLD.D});
    if(net)for(const id in remotes){const r=remotes[id];if(r&&r.hp>0&&r.obj)o.push({kind:'player',ent:r});}
    return o;
  }
  const posOf=t=>t.kind==='boss'?t.ent.group.position:t.kind==='dummy'?{x:t.ent.x,z:t.ent.z}:t.ent.obj.group.position;
  const rootOf=s=>s.kind==='boss'?s.ent.group:s.kind==='dummy'?s.ent.g:s.ent.obj.group;
  function dmgTo(kind,ent,d,col,tag){
    if(kind==='boss')damageLocalBoss(d);else if(kind==='dummy')__SLD.hit(d,col||'#7fd0ff',tag||'');else if(kind==='player')sendHit(ent,d,'magic',0);
  }
  /* ---- status ---- */
  function getS(kind,ent){let s=ST.get(ent);if(!s){s={kind,ent,wet:0,burn:0,chill:0,frozen:0,root:0,steam:0,wd:0,fd:0,tint:0,shell:null,chain:null,fx:0};ST.set(ent,s);}live.add(s);return s;}
  function steam(s,a,b){
    const d=Math.round((a+b)*2/3),p=rootOf(s).position;
    dmgTo(s.kind,s.ent,d,'#e8eef5','♨');
    s.steam=3.5;s.wet=0;s.burn=0;s.frozen=0;s.chill=0;
    burst(p.x,1.6,p.z,0xe8eef5,16,3,4,.34,1.1);ring(p.x,p.z,0xe8eef5,2.5,.6,.1);
  }
  function freeze(s){
    s.frozen=3.5;s.chill=0;s.wet=0;const p=rootOf(s).position;
    burst(p.x,1.4,p.z,0xbfefff,22,4,4,.2,.8);ring(p.x,p.z,0x9fe8ff,3,.6,.1);
    if(window.__SL)__SL.flash(p.x,1.5,p.z,0x9fe8ff,2.5,.9);
  }
  function slApply(kind,ent,el,dmg){
    if(!ent||!el)return;const s=getS(kind,ent);dmg=dmg||0;
    if(el==='water'){s.wd=dmg;if(s.burn>0)steam(s,dmg,s.fd);else if(s.chill>0)freeze(s);else s.wet=6;}
    else if(el==='fire'){s.fd=dmg;if(s.wet>0||s.frozen>0)steam(s,s.wd||dmg,dmg);else{s.burn=4;s.chill=0;}}
    else if(el==='cold'){if(s.burn>0){s.burn=0;}if(s.wet>0)freeze(s);else s.chill=5;}
    else if(el==='root'){s.root=4;}
  }
  window.slApply=slApply;
  function slArea(x,z,R,el,dmg,own,kinds){
    for(const t of allTargets()){
      if(kinds&&!kinds.includes(t.kind))continue;const q=posOf(t);
      if(Math.hypot(q.x-x,q.z-z)>R)continue;
      if(own)dmgTo(t.kind,t.ent,dmg);
      slApply(t.kind,t.ent,el,dmg);
    }
  }
  function slCone(range,cone,el,dmg,own,kinds){
    const p=player.group.position,a=playerYaw||0;
    for(const t of allTargets()){
      if(kinds&&!kinds.includes(t.kind))continue;const q=posOf(t);
      if(Math.hypot(q.x-p.x,q.z-p.z)>range)continue;
      if(Math.abs(angDiff(Math.atan2(q.x-p.x,q.z-p.z),a))>cone)continue;
      if(own)dmgTo(t.kind,t.ent,dmg);
      slApply(t.kind,t.ent,el,dmg);
    }
  }
  /* ---- tint / shell / chains ---- */
  function tintSet(s,amt){
    const r=rootOf(s);if(!r)return;
    r.traverse(o=>{
      if(!o.isMesh||o.userData.slSkip)return;
      if(amt>0){
        if(!o.userData.slOrig){o.userData.slOrig=o.material;o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();o.userData.slBase=[].concat(o.material).map(m=>m.color?m.color.clone():null);}
        [].concat(o.material).forEach((m,i)=>{const b=o.userData.slBase[i];if(m.color&&b)m.color.copy(b).lerp(ICE,amt);if(m.emissive){m.emissive.setHex(0x2a8ac0);m.emissiveIntensity=.5*amt;}});
      }else if(o.userData.slOrig){o.material=o.userData.slOrig;delete o.userData.slOrig;delete o.userData.slBase;}
    });
  }
  function size(r){const b=new THREE.Box3().setFromObject(r),v=new THREE.Vector3();b.getSize(v);return v;}
  function addShell(s){
    const r=rootOf(s),v=size(r),m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:.32,depthWrite:false}));
    m.userData.slSkip=true;const sc=r.scale;m.scale.set(v.x*1.05/sc.x,v.y*1.05/sc.y,v.z*1.05/sc.z);m.position.set(0,v.y/2/sc.y,0);r.add(m);s.shell=m;
  }
  function addChain(s){
    const v=size(rootOf(s)),R=Math.max(.35,Math.min(v.x,v.z)*.45),H=Math.max(1,v.y*.45),g=new THREE.Group();
    const mat=new THREE.MeshBasicMaterial({color:0x66ffaa,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});
    for(let i=0;i<3;i++){const t=new THREE.Mesh(new THREE.TorusGeometry(R,.04,6,18),mat);t.rotation.x=Math.PI/2;t.position.y=.2+i*H/3;g.add(t);}
    for(let i=0;i<5;i++){const a=i/5*6.28,c=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,H,4),mat);c.position.set(Math.cos(a)*R,H/2,Math.sin(a)*R);g.add(c);}
    scene.add(g);s.chain=g;
  }
  /* ---- per-frame ---- */
  let lt=performance.now(),wCd=0,hCd=0;
  const hands=[];
  (function loop(n){
    requestAnimationFrame(loop);const dt=Math.min(.05,(n-lt)/1000);lt=n;wCd=Math.max(0,wCd-dt);hCd=Math.max(0,hCd-dt);
    for(const s of live){
      for(const k of ['wet','burn','chill','frozen','root','steam'])s[k]=Math.max(0,s[k]-dt);
      const p=rootOf(s).position,want=s.frozen>0?.85:s.chill>0?.3:0;
      if(want!==s.tint){tintSet(s,want);s.tint=want;}
      if(s.frozen>0&&!s.shell)addShell(s);
      if(s.frozen<=0&&s.shell){s.shell.parent&&s.shell.parent.remove(s.shell);s.shell=null;}
      if(s.root>0&&!s.chain)addChain(s);
      if(s.chain){s.chain.position.set(p.x,0,p.z);s.chain.rotation.y+=dt*1.5;if(s.root<=0){scene.remove(s.chain);s.chain=null;}}
      if((s.fx-=dt)<=0){
        s.fx=.18;
        if(s.steam>0)burst(p.x,1.8,p.z,0xe8eef5,2,.5,2.5,.34,1);
        if(s.burn>0)burst(p.x,1.4,p.z,0xff7a1a,1,.8,3,.18,.5);
        if(s.wet>0&&Math.random()<.4)burst(p.x,1.2,p.z,0x4aa8ff,1,.4,.4,.12,.4);
        if(s.frozen>0&&Math.random()<.5)burst(p.x,1.5,p.z,0xbfefff,1,.5,1,.12,.6);
      }
      if(!(s.wet||s.burn||s.chill||s.frozen||s.root||s.steam)&&!s.shell&&!s.chain&&!s.tint)live.delete(s);
    }
    for(let i=hands.length-1;i>=0;i--){
      const h=hands[i];h.t+=dt;
      if(h.t<0){h.g.visible=false;continue;}
      if(!h.on){h.on=true;h.g.visible=true;burst(h.g.position.x,.1,h.g.position.z,Math.random()<.5?0x5a3a1e:0xdfe0d4,4,3,5,.18,.6);}
      const k=h.t<.45?1-Math.pow(1-h.t/.45,3):h.t>h.life-.4?Math.max(.01,(h.life-h.t)/.4):1;
      h.g.scale.y=Math.max(.01,k);
      if(h.t>h.life){scene.remove(h.g);hands.splice(i,1);}
    }
    if(window.slArrowBtn)window.slArrowBtn(gameState==='play'&&save.clazz===2);
  })(lt);

  /* boss: frozen = no action, rooted = cannot move */
  const _ub=updateLocalBoss;
  updateLocalBoss=function(dt){
    const s=localBoss&&ST.get(localBoss);
    if(s&&s.frozen>0)return;
    if(s&&s.root>0){const g=localBoss.group.position,x=g.x,z=g.z;_ub.apply(this,arguments);g.x=x;g.z=z;return;}
    return _ub.apply(this,arguments);
  };

  /* ---- Mage: water (Λ) ---- */
  function castWater(){
    if(dead||stagger>0||gameState!=='play'||wCd>0)return;
    if(mana<24){pop('NOT ENOUGH MANA');return;}
    mana-=24;wCd=1;updateHud();playerYaw=aimYaw();startAnim('cast');
    const p=player.group.position,a=playerYaw,x=p.x+Math.sin(a)*6,z=p.z+Math.cos(a)*6;
    if(window.__SL)__SL.mageBlast(x,z,0x3aa0ff,1.2);
    ring(x,z,0x7fd0ff,9,1,.1);setTimeout(()=>ring(x,z,0x3aa0ff,12,1.2,.1),180);
    burst(x,.5,z,0x7fd0ff,18,7,6,.2,.9);
    setTimeout(()=>slCone(11,.8,'water',20,true),250);
    send({k:'fx',n:'water',x:p.x,z:p.z,a,tx:x,tz:z});
  }
  /* ---- Necromancer: Grasping Dead (Λ) ---- */
  const BONE=new THREE.MeshStandardMaterial({color:0xd9d6c3,roughness:.8,emissive:0x1fe08a,emissiveIntensity:.2});
  const gArm=new THREE.CylinderGeometry(.06,.08,1,6),gPalm=new THREE.BoxGeometry(.22,.08,.2),gFing=new THREE.CylinderGeometry(.02,.03,.24,4);
  function makeHand(x,z,delay){
    const g=new THREE.Group(),h=.9+Math.random()*.7;
    const arm=new THREE.Mesh(gArm,BONE);arm.scale.y=h;arm.position.y=h/2;g.add(arm);
    const palm=new THREE.Mesh(gPalm,BONE);palm.position.y=h+.04;g.add(palm);
    for(let i=-1;i<=1;i++){const f=new THREE.Mesh(gFing,BONE);f.position.set(i*.07,h+.2,0);f.rotation.z=-i*.3;g.add(f);}
    g.position.set(x,0,z);g.rotation.set((Math.random()-.5)*.5,Math.random()*6.28,(Math.random()-.5)*.5);g.visible=false;g.scale.y=.01;
    scene.add(g);hands.push({g,t:-delay,life:3.6+Math.random()*.8,on:false});
  }
  function castHands(){
    if(dead||stagger>0||gameState!=='play'||hCd>0)return;
    if(boneDust<30){pop('NOT ENOUGH BONE DUST');return;}
    boneDust-=30;hCd=1.5;updateHud();playerYaw=aimYaw();startAnim('cast');
    const p=player.group.position,a=playerYaw;let cx=p.x+Math.sin(a)*7,cz=p.z+Math.cos(a)*7,best=22;
    for(const t of allTargets()){const q=posOf(t),d=Math.hypot(q.x-p.x,q.z-p.z);if(d<best){best=d;cx=q.x;cz=q.z;}}
    const R=7;
    for(let i=0;i<30;i++){const r=Math.sqrt(Math.random())*6.5,an=Math.random()*6.28;makeHand(cx+Math.cos(an)*r,cz+Math.sin(an)*r,Math.random()*.7);}
    for(const t of allTargets()){const q=posOf(t);if(Math.hypot(q.x-cx,q.z-cz)<R)for(let i=0;i<6;i++){const an=i/6*6.28;makeHand(q.x+Math.cos(an)*.8,q.z+Math.sin(an)*.8,.1+Math.random()*.3);}}
    if(window.__SL)__SL.necroBlast(cx,cz,1.2,2.2);
    ring(cx,cz,0x66ffaa,R,1,.1);
    burst(cx,.2,cz,0x5a3a1e,18,5,7,.22,.8);burst(cx,.2,cz,0xdfe0d4,10,4,8,.2,.8);
    setTimeout(()=>slArea(cx,cz,R,'root',18,true),350);
    send({k:'fx',n:'bonedust',x:cx,z:cz,a:0,tx:cx,tz:cz});
  }

  /* ---- glyph: Λ detection and dispatch ---- */
  const _rg=recog;
  recog=function(ss){
    const r=_rg(ss);
    if(r==='V'&&ss&&ss.length===1){
      try{
        const a=glyphStrokeInfo(ss[0]),ys=a.pts.map(q=>q.y),mn=Math.min(...ys),mx=Math.max(...ys);let up;
        if(a.closed)up=(ys.reduce((u,v)=>u+v,0)/ys.length)>(mn+mx)/2;
        else{const e=(a.pts[0].y+a.pts[a.pts.length-1].y)/2;up=(e-mn)>(mx-e);}
        if(up)return 'L';
      }catch(e){}
    }
    return r;
  };
  const _gd=window.glyphDispatch;
  window.glyphDispatch=function(g){
    if(g==='L'){if(dead||gameState!=='play')return;if(save.clazz===3)castHands();else if(save.clazz===1)castWater();return;}
    const mage=save.clazz===1,m0=mana;
    _gd.apply(this,arguments);
    if(mage&&mana<m0){
      const p=player.group.position,a=playerYaw||0;
      if(g==='X')setTimeout(()=>slCone(18,.4,'fire',22,false,['dummy']),260);
      if(g==='W')setTimeout(()=>slArea(p.x+Math.sin(a)*8,p.z+Math.cos(a)*8,6,'fire',36,false),400);
      if(g==='V')setTimeout(()=>slArea(p.x,p.z,8,'cold',34,false),300);
      if(g==='@')setTimeout(()=>slArea(p.x+Math.sin(a)*20,p.z+Math.cos(a)*20,6,'fire',72,false),900);
    }
  };
  const _sp=spawnProj;
  spawnProj=function(kind){_sp.apply(this,arguments);if(kind==='fire'){const pr=projectiles[projectiles.length-1];if(pr)pr.el='fire';}};

  /* ---- Archer: arrow types ---- */
  const AEL=[null,'fire','water','cold'],AIC=['🏹','🔥','💧','❄️'],ACOL=[0xffffff,0xff6a1a,0x3aa0ff,0xa6f0ff],ABD=['#8fe58a','#ff8a3d','#4aa8ff','#a6f0ff'];
  let ai=0;
  const btn=document.createElement('div');btn.id='slArrow';btn.className='mpb';btn.textContent=AIC[0];document.body.appendChild(btn);
  const st=document.createElement('style');st.textContent='#slArrow{position:fixed;right:104px;bottom:178px;width:52px;height:52px;border-radius:50%;font-size:24px;display:none;z-index:8}';document.head.appendChild(st);
  btn.onclick=()=>{ai=(ai+1)%4;btn.textContent=AIC[ai];btn.style.borderColor=ABD[ai];};
  window.slArrowBtn=v=>{btn.style.display=v?'flex':'none';};
  const _fa=fireArrow;
  fireArrow=function(a){
    const n0=projectiles.length;_fa.apply(this,arguments);
    if(projectiles.length>n0&&ai>0){
      const pr=projectiles[projectiles.length-1];
      if(pr&&pr.kind==='arrow'){pr.el=AEL[ai];pr.m.material.color.setHex(ACOL[ai]);if(window.__SL)__SL.flash(pr.m.position.x,1.5,pr.m.position.z,ACOL[ai],2,3,pr.m,ACOL[ai]);}
    }
  };
})();

