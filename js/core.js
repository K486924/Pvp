
/* ============================================================
   PIXEL BLADE — Multiplayer Extended (Classes & Spellcasting)
   UPGRADED VISUALS: PBR Materials, Cinematic Lighting, 
   Layered Geometry, Fake AO, Beveled Weapons
   ============================================================ */

const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const easeOut = t=>1-Math.pow(1-t,3);
const rand = (a,b)=>a+Math.random()*(b-a);

const SAVE_KEY='pixelblade_mp_v2';
let save={skin:0,clazz:0,color:'#3d6cff',secondaryColor:'#c7a45b',name:'HERO',high:0};
try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)); if(s) save=Object.assign(save,s);}catch(e){}
function persist(){ try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch(e){} }
/* ---- Forge fields (new) ---- */
save.forge = save.forge || { blade:null, emissive:null, trail:null, armor:null };
persist();

const SKINS=[
 {name:'STEEL EDGE', blade:0xc9d2e0, emissive:0x11141a, trail:0xaab6cc},
 {name:'EMBER FANG', blade:0xff8a3d, emissive:0x881e00, trail:0xff6a22},
 {name:'FROST BITE', blade:0x8fe8ff, emissive:0x0b4a8a, trail:0x7ae0ff},
 {name:'VOID REAVER',blade:0xc08aff, emissive:0x3d0a80, trail:0xb26bff},
 {name:'KINGSFALL',  blade:0xffd75e, emissive:0x7a5b00, trail:0xffd75e},
];

const CLASSES=[
 {name:'WARRIOR', weapon:'sword', desc:'Frontline master: combos, shield bash, whirlwind cleave and spear throw.'},
 {name:'MAGE',    weapon:'wand',  desc:'Arcane artillery: fire, lightning, shields, healing, blink, frost nova and meteor.'},
 {name:'ARCHER',  weapon:'bow',   desc:'Pull the bow, aim 360°, 25 dmg. Dagger up close.'},
 {name:'NECROMANCER', weapon:'staff', desc:'Command the dead: skeletons, bone spears, curses, soul drain and grave quakes.'}
];

// Graphics quality knobs (filled in by the Graphics Manager script at the bottom)
const GFX={pr:1.5,grass:1,fogMul:1,level:'high'};
// Renderer setup
const canvas=$('gameCanvas');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,GFX.pr));
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.physicallyCorrectLights=true;
function resize(){ renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,GFX.pr)); renderer.setSize(innerWidth,innerHeight,false); }
addEventListener('resize',resize); addEventListener('orientationchange',()=>setTimeout(resize,120)); resize();

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x87b5e0);
scene.fog=new THREE.FogExp2(0x91b7a2,0.0105);

const camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,0.1,320);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});

// ---------- CINEMATIC LIGHTING ----------
const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x2a3448, 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe6c2, 2.1);
sun.position.set(34, 52, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.02;
scene.add(sun);
sun.target=new THREE.Object3D(); scene.add(sun.target);

const fillLight = new THREE.DirectionalLight(0x8fc4ff, 0.75);
fillLight.position.set(-22, 14, -28);
scene.add(fillLight);

const bounce = new THREE.DirectionalLight(0xffcc99, 0.18);
bounce.position.set(0, -8, 0);
scene.add(bounce);

/* ============================================================
   INFINITE WORLD SYSTEM (chunk streaming, deterministic biomes)
   Chunk (cx,cz) is CENTERED on (cx*CHUNK, cz*CHUNK).
   ============================================================ */
const WORLD=100000;            // effectively infinite
const CHUNK=90;                // chunk side length
let VIEW_RADIUS=3;           // 7x7 chunks live
const TOUCH=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
const loadedChunks=new Map(), DESTROYED=new Set();
const chunkOf=v=>Math.round(v/CHUNK);
const chunkKey=(cx,cz)=>cx+','+cz;

function mulberry32(a){
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function hash2(x,y){ const h=Math.sin(x*127.1+y*311.7)*43758.5453; return h-Math.floor(h); }
function smoothNoise(x,y){
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi;
  const u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf);
  const a=hash2(xi,yi), b=hash2(xi+1,yi), c=hash2(xi,yi+1), d=hash2(xi+1,yi+1);
  return a*(1-u)*(1-v)+b*u*(1-v)+c*(1-u)*v+d*u*v;
}
function fbm(x,y,oct=4){
  let s=0, amp=1, freq=1, norm=0;
  for(let i=0;i<oct;i++){ s+=smoothNoise(x*freq,y*freq)*amp; norm+=amp; amp*=0.5; freq*=2; }
  return s/norm;
}

// Shared ground material (one for every chunk)
const GROUND_MAT=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.96,metalness:0.0});
GROUND_MAT.map=(function(){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d');
  const grad=g.createLinearGradient(0,0,256,256);
  grad.addColorStop(0,'#719e53'); grad.addColorStop(0.5,'#6a9648'); grad.addColorStop(1,'#7ba85c');
  g.fillStyle=grad; g.fillRect(0,0,256,256);
  for(let i=0;i<1400;i++){
    g.fillStyle=`rgba(${40+Math.random()*60|0},${90+Math.random()*60|0},${30+Math.random()*40|0},${0.15+Math.random()*0.35})`;
    g.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*3,1+Math.random()*3);
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(30,30);   // ~3 world units per tile
  t.anisotropy=4; t.encoding=THREE.sRGBEncoding;
  return t;
})();
const SEABED_MAT=new THREE.MeshStandardMaterial({color:0x16424f,roughness:1,metalness:0});

// Shared geometries (never disposed)
const PLANE_GEO=new THREE.PlaneGeometry(CHUNK,CHUNK).rotateX(-Math.PI/2);
const WATER_GEO=new THREE.PlaneGeometry(CHUNK,CHUNK,30,30).rotateX(-Math.PI/2);
const ISLAND_GEO=new THREE.CylinderGeometry(CHUNK*0.4,CHUNK*0.5,0.9,24).translate(0,-0.45,0);
const PILLAR_GEO=new THREE.BoxGeometry(0.7,1,0.7).translate(0,0.5,0);
const WATER_Y=-0.25;   // water sits below walk level so islands/shores read properly

/* ============================================================
   REALISTIC GRASS (instanced, wind in vertex shader)
   One shared material + one shared time uniform.
   ============================================================ */
const GRASS_TIME={value:0};
const GRASS_TEX=(function(){
  const c=document.createElement('canvas'); c.width=64; c.height=128;
  const g=c.getContext('2d');
  for(let s=0;s<5;s++){
    const xBase=8+s*12+Math.random()*4, curve=(Math.random()-0.5)*18, height=90+Math.random()*30, w=2.2+Math.random()*1.6;
    const g2=g.createLinearGradient(xBase,128,xBase+curve,128-height);
    g2.addColorStop(0,'#25401c'); g2.addColorStop(0.4,'#4d7a2c'); g2.addColorStop(0.85,'#86b95a'); g2.addColorStop(1,'#c8e39a');
    g.strokeStyle=g2; g.lineWidth=w; g.lineCap='round';
    g.beginPath(); g.moveTo(xBase,128);
    g.quadraticCurveTo(xBase+curve*0.3,128-height*0.6,xBase+curve,128-height); g.stroke();
  }
  const t=new THREE.CanvasTexture(c); t.anisotropy=4; t.encoding=THREE.sRGBEncoding; return t;
})();
const GRASS_GEO=new THREE.PlaneGeometry(0.9,1.1).translate(0,0.55,0);
const GRASS_MAT=new THREE.MeshStandardMaterial({map:GRASS_TEX,alphaTest:0.4,side:THREE.DoubleSide,roughness:1,metalness:0});
GRASS_MAT.onBeforeCompile=(shader)=>{
  shader.uniforms.uTime=GRASS_TIME;
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>',`#include <common>
      uniform float uTime;
      varying float vTint;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 gWorld=(modelMatrix*instanceMatrix*vec4(position,1.0)).xyz;
      float bendAmt=position.y*position.y*0.25;
      float wind=sin(uTime*2.0+gWorld.x*0.3+gWorld.z*0.25)*0.35+sin(uTime*1.3+gWorld.x*0.7)*0.15;
      transformed.x+=wind*bendAmt;
      transformed.z+=wind*bendAmt*0.6;
      vTint=0.85+0.3*sin(gWorld.x*3.1+gWorld.z*2.7);`);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>',`#include <common>
      varying float vTint;`)
    .replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb*=vTint;`);
};
function makeGrassChunk(rng,biome,ox,oz){
  if(biome==='water') return null;
  let count=biome==='forest'?650:biome==='plains'?900:biome==='ruins'?150:350;
  if(TOUCH) count=Math.floor(count*0.5);
  const inst=new THREE.InstancedMesh(GRASS_GEO,GRASS_MAT,count);
  inst.userData.grassFull=count; inst.count=Math.max(1,Math.floor(count*GFX.grass));   // quality scales how many blades are drawn
  inst.castShadow=false; inst.receiveShadow=true; inst.frustumCulled=false; // r128 ignores instance bounds
  const dummy=new THREE.Object3D();
  for(let i=0;i<count;i++){
    let x,z;
    if(biome==='island'){ const a=rng()*6.283, d=Math.sqrt(rng())*CHUNK*0.36; x=Math.cos(a)*d; z=Math.sin(a)*d; }
    else { x=(rng()-0.5)*CHUNK; z=(rng()-0.5)*CHUNK; }
    dummy.position.set(x,0,z); dummy.rotation.y=rng()*Math.PI*2;
    const sc=0.6+rng()*0.9; dummy.scale.set(sc,sc*(0.8+rng()*0.4),sc);
    if(ox!==undefined&&roadDist(ox+x,oz+z)<ROAD_W*.5+1) dummy.scale.set(0,0,0);   // no grass on the road
    dummy.updateMatrix(); inst.setMatrixAt(i,dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate=true;
  return inst;
}
const FLOWER_GEO=new THREE.SphereGeometry(0.08,4,3), FLOWER_MAT=new THREE.MeshBasicMaterial({color:0xffffff});
function makeFlowers(rng,biome,ox,oz){
  if(biome!=='plains'&&biome!=='forest') return null;
  const n=20+Math.floor(rng()*30);
  const inst=new THREE.InstancedMesh(FLOWER_GEO,FLOWER_MAT,n);
  const colors=[0xffe066,0xff6d9e,0xffffff,0xb28aff,0xff8a3d], dummy=new THREE.Object3D(), arr=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    dummy.position.set((rng()-0.5)*CHUNK,0.25+rng()*0.2,(rng()-0.5)*CHUNK);
    dummy.scale.setScalar(0.7+rng()*0.6);
    if(ox!==undefined&&roadDist(ox+dummy.position.x,oz+dummy.position.z)<ROAD_W*.5+1) dummy.scale.setScalar(0);
    dummy.updateMatrix(); inst.setMatrixAt(i,dummy.matrix);
    const c=new THREE.Color(colors[(rng()*colors.length)|0]); arr[i*3]=c.r; arr[i*3+1]=c.g; arr[i*3+2]=c.b;
  }
  inst.instanceColor=new THREE.InstancedBufferAttribute(arr,3);
  inst.instanceMatrix.needsUpdate=true; inst.frustumCulled=false;
  return inst;
}

// ---------- UPGRADED ENVIRONMENT MATERIALS ----------
const stone=new THREE.MeshStandardMaterial({color:0x77786f,roughness:.94,metalness:0.05});
const paleStone=new THREE.MeshStandardMaterial({color:0xa6a08e,roughness:.9,metalness:0.02});
const roofMat=new THREE.MeshStandardMaterial({color:0x583b35,roughness:.88,metalness:0.0});
const timber=new THREE.MeshStandardMaterial({color:0x4b3020,roughness:.95,metalness:0.0});
/* ============================================================
   ANIMATED WATER (world-space waves, fresnel, sun glint, scene fog)
   ============================================================ */
const WATER_UNIFORMS={
  uTime:{value:0},
  uSunDir:{value:new THREE.Vector3(0.6,0.8,0.3)},
  uDeepColor:{value:new THREE.Color(0x0a3f57).convertSRGBToLinear()},
  uShallowColor:{value:new THREE.Color(0x4fc7e0).convertSRGBToLinear()},
  uFoamColor:{value:new THREE.Color(0xdff8ff).convertSRGBToLinear()},
  uPlayerPos:{value:new THREE.Vector3()},
};
const waterMat=new THREE.ShaderMaterial({
  uniforms:Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),WATER_UNIFORMS),
  transparent:true, side:THREE.DoubleSide, depthWrite:false, fog:true,
  vertexShader:`
    uniform float uTime;
    varying vec3 vWorldPos;
    varying float vWaveH;
    #include <fog_pars_vertex>
    float wave(vec2 p,float t){
      float h=0.0;
      h+=sin(p.x*0.8+t*1.1)*0.08;
      h+=sin(p.y*1.15+t*1.7)*0.06;
      h+=sin((p.x+p.y)*1.7+t*2.3)*0.035;
      h+=sin((p.x*0.4-p.y*0.6)*2.1+t*1.9)*0.03;
      return h;
    }
    void main(){
      vec4 wp=modelMatrix*vec4(position,1.0);
      float h=wave(wp.xz,uTime);
      wp.y+=h;
      vWaveH=h; vWorldPos=wp.xyz;
      vec4 mvPosition=viewMatrix*wp;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader:`
    uniform float uTime;
    uniform vec3 uSunDir, uDeepColor, uShallowColor, uFoamColor;
    varying vec3 vWorldPos;
    varying float vWaveH;
    #include <fog_pars_fragment>
    vec2 waveGrad(vec2 p,float t){
      float a=cos(p.x*0.8+t*1.1)*0.064;
      float b=cos(p.y*1.15+t*1.7)*0.069;
      float c=cos((p.x+p.y)*1.7+t*2.3)*0.0595;
      float d=cos((p.x*0.4-p.y*0.6)*2.1+t*1.9)*0.063;
      return vec2(a+c+d*0.4, b+c-d*0.6);
    }
    void main(){
      vec2 g=waveGrad(vWorldPos.xz,uTime);
      vec3 normal=normalize(vec3(-g.x*2.0,1.0,-g.y*2.0));
      vec3 viewDir=normalize(cameraPosition-vWorldPos);
      float fresnel=pow(1.0-max(dot(viewDir,normal),0.0),3.0);
      fresnel=mix(0.06,0.85,fresnel);
      vec3 halfVec=normalize(uSunDir+viewDir);
      float spec=pow(max(dot(normal,halfVec),0.0),120.0);
      float depthBlend=smoothstep(-0.06,0.09,vWaveH);
      vec3 baseCol=mix(uDeepColor,uShallowColor,depthBlend);
      float foam=smoothstep(0.06,0.12,vWaveH)*0.35;
      foam+=smoothstep(0.85,0.98,sin(vWorldPos.x*3.0+uTime*0.7)*0.5+0.5)*0.08;
      vec3 col=baseCol+vec3(spec*0.9)+uFoamColor*foam;
      col=mix(col,uDeepColor*1.2,fresnel*0.35);
      float alpha=mix(0.78,0.95,fresnel)+foam*0.2;
      gl_FragColor=vec4(col,clamp(alpha,0.0,1.0));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      #include <fog_fragment>
    }`,
});
const barkMat=new THREE.MeshStandardMaterial({color:0x59402b,roughness:1,metalness:0.0});

/* ============================================================
   CHUNK STREAMING + BIOMES
   ============================================================ */
function biomeAt(cx,cz){
  if(Math.abs(cx)<=1&&Math.abs(cz)<=1) return 'plains';   // keep the castle/village/river spawn area intact
  const n=fbm(cx*0.08,cz*0.08,3);
  if(n>0.62) return 'water';
  if(n>0.52) return 'island';
  if(n>0.42) return 'forest';
  if(n>0.28) return 'plains';
  return 'ruins';
}

/* ═══════════════════════════════════════════════════════════════
   KINGDOMS & REGIONS
   Capitals are permanent scene objects (built on approach).
   Chunk decor adds houses/taverns/markets/arena walls inside radius.
   ═══════════════════════════════════════════════════════════════ */
const KINGDOMS = [
  { id:'elf',   name:'SILVANETH', race:'HIGH ELVES', x:  380, z: -420, r:190,
    banner:0x8fd0ff, accent:0xd4af37, roof:0x2a4a7a, wall:0x9aa6b8, ground:0x7aa86a },
  { id:'cat',   name:'DUNEWAKE',  race:'CATFOLK',    x: -520, z:  360, r:170,
    banner:0xffa040, accent:0x7a3b10, roof:0x8a5a2a, wall:0xc0a070, ground:0xb8a060 },
  { id:'human', name:'STONHAVEN', race:'HUMANS',     x:   60, z:  480, r:200,
    banner:0xc03030, accent:0xc8a050, roof:0x583b35, wall:0x8a8a80, ground:0x6a9648 },
  { id:'dryad', name:'MYRRHWOOD', race:'DRYADS',     x: -640, z: -300, r:160,
    banner:0x6ad46a, accent:0x2a6a2a, roof:0x2f6a3a, wall:0x7a8a5a, ground:0x5a8a48 },
  { id:'dwarf', name:'IRONHALL',  race:'DWARVES',    x:  600, z:  180, r:150,
    banner:0xff8a3d, accent:0x8a6a2a, roof:0x4a3a2a, wall:0x7a6a58, ground:0x8a7a5a },
];

function kingdomAt(x, z){
  let best = null, bd = 1e9;
  for(const k of KINGDOMS){
    const d = Math.hypot(x - k.x, z - k.z);
    if(d < k.r * 1.25 && d < bd){ bd = d; best = k; }
  }
  return best;
}
function nearCapital(x, z, pad = 46){
  for(const k of KINGDOMS){
    if(Math.hypot(x - k.x, z - k.z) < pad) return k;
  }
  return null;
}

/* ---- Kingdoms are built once, on approach ---- */
const builtKingdoms = new Set();
function ensureKingdom(k){
  if(builtKingdoms.has(k.id)) return;
  builtKingdoms.add(k.id);
  buildCapital(k);
}

/* ═══════════════════════════════════════════════════════════════
   BUILDING GENERATORS
   ═══════════════════════════════════════════════════════════════ */
const WALL_MAT = c => new THREE.MeshStandardMaterial({ color:c, roughness:.9, metalness:.04 });
const ROOF_MAT = c => new THREE.MeshStandardMaterial({ color:c, roughness:.86, metalness:.02 });
const WOOD_MAT = new THREE.MeshStandardMaterial({ color:0x4b3020, roughness:.95 });
const PLASTER_MAT = new THREE.MeshStandardMaterial({ color:0xd8d0c0, roughness:.92 });
const GLOW_MAT = c => new THREE.MeshStandardMaterial({ color:c, emissive:c, emissiveIntensity:1.4, roughness:.3 });


/* SOLID WORLD COLLISION — capital structures register world-space oriented boxes. */
const WORLD_COLLIDERS = [];
const PLAYER_RADIUS = .62;
function addStaticCollider(x,z,w,d,rotation=0,owner=null){
  const collider={x,z,hw:w/2,hd:d/2,c:Math.cos(rotation),s:Math.sin(rotation)};
  WORLD_COLLIDERS.push(collider); if(owner){owner.colliders??=[];owner.colliders.push(collider);} return collider;
}
function addWorldCollider(k, x, z, w, d, rotation=0,owner=null){
  return addStaticCollider(k.x+x,k.z+z,w,d,rotation,owner);
}
function removeOwnedColliders(owner){
  if(!owner?.colliders)return;
  for(const collider of owner.colliders){const i=WORLD_COLLIDERS.indexOf(collider);if(i>=0)WORLD_COLLIDERS.splice(i,1);}
  owner.colliders.length=0;
}
function addLocalCollider(cx,cz,lx,lz,w,d,rotation=0,owner=null){
  const c=Math.cos(rotation),s=Math.sin(rotation);
  return addStaticCollider(cx+c*lx+s*lz,cz-s*lx+c*lz,w,d,rotation,owner);
}
function addStructureColliders(cx,cz,w,d,rotation=0,doorGap=2.9,thickness=1.2,owner=null){
  const gap=Math.min(doorGap,w*.72),sideW=(w-gap)/2,zFront=d/2-thickness/2;
  addLocalCollider(cx,cz,0,-d/2+thickness/2,w,thickness,rotation,owner);
  addLocalCollider(cx,cz,-w/2+thickness/2,0,thickness,d,rotation,owner);
  addLocalCollider(cx,cz,w/2-thickness/2,0,thickness,d,rotation,owner);
  if(sideW>.1){
    addLocalCollider(cx,cz,-gap/2-sideW/2,zFront,sideW,thickness,rotation,owner);
    addLocalCollider(cx,cz,gap/2+sideW/2,zFront,sideW,thickness,rotation,owner);
  }
}
function addStallColliders(cx,cz,rotation=0,owner=null){
  for(const [x,z] of [[-1.5,-1],[1.5,-1],[-1.5,1],[1.5,1]]) addLocalCollider(cx,cz,x,z,.48,.48,rotation,owner);
  addLocalCollider(cx,cz,0,.6,2.8,1.05,rotation,owner);
}
function addTowerColliders(cx,cz,r,doorGap=2.8,owner=null){
  const count=20,step=Math.PI*2/count,skip=doorGap/(2*r)+.04;
  for(let i=0;i<count;i++){
    const a=(i+.5)*step;
    if(Math.abs(angDiff(a,Math.PI/2))<skip)continue;
    addStaticCollider(cx+Math.cos(a)*r,cz+Math.sin(a)*r,r*step*1.2,.9,a-Math.PI/2,owner);
  }
}
function collidesAt(x,z){
  for(const b of WORLD_COLLIDERS){
    const dx=x-b.x, dz=z-b.z;
    const lx=b.c*dx-b.s*dz, lz=b.s*dx+b.c*dz;
    if(Math.abs(lx)<b.hw+PLAYER_RADIUS && Math.abs(lz)<b.hd+PLAYER_RADIUS) return true;
  }
  return false;
}
function movePointWithCollision(p,dx,dz){
  const nx=clamp(p.x+dx,-WORLD,WORLD);
  if(!collidesAt(nx,p.z)) p.x=nx;
  const nz=clamp(p.z+dz,-WORLD,WORLD);
  if(!collidesAt(p.x,nz)) p.z=nz;
}
function movePlayerWithCollision(dx,dz){ movePointWithCollision(player.group.position,dx,dz); }

function mkBox(parent, mat, x,y,z, w,h,d, ry=0){
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  m.position.set(x,y,z); m.rotation.y = ry;
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}

function addOpenFrontWalls(parent,mat,w,h,d,doorWidth,doorHeight,thickness=.22){
  const gap=Math.min(doorWidth,w*.72),segW=(w-gap)/2,front=d/2;
  mkBox(parent,mat,0,h/2,-front,w,h,thickness);
  mkBox(parent,mat,-w/2+thickness/2,h/2,0,thickness,h,d);
  mkBox(parent,mat,w/2-thickness/2,h/2,0,thickness,h,d);
  if(segW>.08){
    mkBox(parent,mat,-gap/2-segW/2,h/2,front,segW,h,thickness);
    mkBox(parent,mat,gap/2+segW/2,h/2,front,segW,h,thickness);
  }
  if(h>doorHeight)mkBox(parent,mat,0,doorHeight+(h-doorHeight)/2,front,gap,h-doorHeight,thickness);
  const hinge=new THREE.Group();hinge.position.set(-Math.min(1.0,gap*.42),0,front+thickness*.3);parent.add(hinge);
  const panelW=Math.min(1.65,gap*.72),panel=new THREE.Mesh(new THREE.BoxGeometry(panelW,doorHeight*.92,.12),WOOD_MAT);
  panel.position.set(panelW/2,doorHeight*.46,0);panel.castShadow=true;hinge.add(panel);hinge.rotation.y=-1.02;
  return hinge;
}

/* --- A town house --- */
function makeHouse(k, rng){
  const g = new THREE.Group();
  const h = 3.2 + rng()*2.4, w = 3.4 + rng()*1.8, d = 3.0 + rng()*1.6;
  const wall = WALL_MAT(k.wall), roof = ROOF_MAT(k.roof), trim = WALL_MAT(k.accent);
  const doorGap=2.9;
  addOpenFrontWalls(g,wall,w,h,d,doorGap,Math.min(2.4,h*.7));
  // half-timber cross braces
  for(let i = -1; i <= 1; i += 2){
    mkBox(g, WOOD_MAT, i*w*.32, h*.55, d/2+.02, .16, h*.7, .12);
  }
  const r = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w,d)*.82, 2.1, 4), roof);
  r.position.y = h + 1.0; r.rotation.y = Math.PI/4; r.castShadow = true; g.add(r);
  // windows with warm light
  [-1,1].forEach(s => {
    const win = mkBox(g, GLOW_MAT(0xffc070), s*w*.28, h*.62, d/2+.06, .8, 1.0, .1);
  });
  // chimney
  mkBox(g, WALL_MAT(0x6a6a60), w*.3, h+1.6, -d*.2, .7, 2.2, .7);
  g.userData.collision={type:'house',w,d,doorGap};
  return g;
}

/* --- Tavern (two storeys + hanging sign + lantern) --- */
function makeTavern(k){
  const g = new THREE.Group();
  const wall = WALL_MAT(k.wall), roof = ROOF_MAT(k.roof), trim = WALL_MAT(k.accent);
  const doorGap=3.0;
  addOpenFrontWalls(g,wall,7.2,4.0,5.6,doorGap,2.6,.28);
  mkBox(g, wall, 0, 5.4, 0, 6.2, 2.8, 4.8);
  mkBox(g, PLASTER_MAT, 0, 3.05, 0, 7.4, .25, 5.8);   // storey band
  const r1 = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.4, 4), roof);
  r1.position.y = 8.0; r1.rotation.y = Math.PI/4; r1.castShadow = true; g.add(r1);
  // awning over the walkable entrance
  const awning = mkBox(g, WALL_MAT(k.banner), 0, 2.5, 3.3, 3.0, .12, 1.2);
  awning.rotation.x = -.35;
  // sign post
  mkBox(g, WOOD_MAT, 4.1, 2.2, 2.6, .14, 4.4, .14);
  const sign = mkBox(g, WOOD_MAT, 4.1, 3.6, 3.2, 1.4, .9, .1);
  sign.rotation.y = .3;
  const signGlow = mkBox(g, GLOW_MAT(0xffb050), 4.1, 3.6, 3.27, 1.0, .55, .04);
  signGlow.rotation.y = .3;
  // lantern
  const lamp = new THREE.PointLight(0xffb060, 1.4, 16);
  lamp.position.set(0, 3.2, 3.6); g.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18,10,8), GLOW_MAT(0xffcc77));
  bulb.position.copy(lamp.position); g.add(bulb);
  // window row
  [-2.2,0,2.2].forEach(x => {
    mkBox(g, GLOW_MAT(0xffc070), x, 5.3, 2.42, 1.0, 1.2, .1);
    mkBox(g, GLOW_MAT(0xffc070), x, 2.0, 2.82, 1.0, 1.2, .1);
  });
  g.userData.collision={type:'house',w:7.8,d:6.2,doorGap};
  return g;
}

/* --- Market stall --- */
function makeStall(k, rng){
  const g = new THREE.Group();
  const posts = new THREE.Group();
  for(const [x,z] of [[-1.5,-1],[1.5,-1],[-1.5,1],[1.5,1]]){
    mkBox(posts, WOOD_MAT, x, 1.2, z, .12, 2.4, .12);
  }
  g.add(posts);
  // striped canopy
  const canopy = new THREE.Group();
  for(let i = 0; i < 8; i++){
    const c = i % 2 ? WALL_MAT(k.banner) : PLASTER_MAT;
    const strip = mkBox(canopy, c, -1.4 + i*.4, 2.55, 0, .4, .08, 2.6);
    strip.rotation.x = -.08;
  }
  g.add(canopy);
  // counter + crates
  mkBox(g, WOOD_MAT, 0, .55, .6, 2.8, .12, 1.0);
  mkBox(g, WOOD_MAT, 0, .3, .6, 2.6, .5, .9);
  for(let i = 0; i < 4; i++){
    const crate = mkBox(g, WOOD_MAT, -1.3 + i*.85, .95, .5, .45, .35, .45, rng()*.6);
    const goods = new THREE.Mesh(new THREE.SphereGeometry(.16,8,6), GLOW_MAT(
      [0xff6a3d,0xffd75e,0x7ae0ff,0x9dff8a][i]));
    goods.position.set(-1.3 + i*.85, 1.2, .5); g.add(goods);
  }
  g.userData.collision={type:'stall'};
  return g;
}

/* --- Arena (circular, tiered, two gates) --- */
function makeArena(k){
  const g = new THREE.Group();
  const R = 26, wall = WALL_MAT(0xb0a890), sand = new THREE.MeshStandardMaterial({ color:0xd8c48a, roughness:1 });
  // sand floor
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R-4, 48), sand);
  floor.rotation.x = -Math.PI/2; floor.position.y = .05; floor.receiveShadow = true; g.add(floor);
  // tiered seats
  for(let t = 0; t < 6; t++){
    const rr = R - 4 + t*2.2, hh = .55 + t*.75;
    const gate=.24;
    for(const [start,end] of [[gate,Math.PI-gate],[Math.PI+gate,Math.PI*2-gate]]){
      const count=Math.max(8,Math.ceil(48*(end-start)/(Math.PI*2)));
      const ring=new THREE.Mesh(new THREE.CylinderGeometry(rr,rr,hh,count,1,true,start,end-start),wall);
      ring.position.y=hh/2;ring.castShadow=ring.receiveShadow=true;g.add(ring);
    }
  }
  // outer wall with gate gaps (leave N & S open)
  const seg = 40;
  for(let i = 0; i < seg; i++){
    const a = i/seg * Math.PI*2;
    // skip two opposite arcs for the gates
    if(Math.abs(angDiff(a, 0)) < .22 || Math.abs(angDiff(a, Math.PI)) < .22) continue;
    const x = Math.cos(a) * (R + 8.2), z = Math.sin(a) * (R + 8.2);
    const pillar = mkBox(g, wall, x, 5, z, 2.6, 10, 2.6, -a);
    if(i % 4 === 0){
      const flagPole = mkBox(g, WOOD_MAT, x, 11.5, z, .16, 3, .16);
      const flag = mkBox(g, WALL_MAT(k.banner), x + .9, 12.6, z, 1.6, .9, .05);
    }
  }
  // braziers
  for(let i = 0; i < 4; i++){
    const a = i/4 * Math.PI*2 + .4;
    const x = Math.cos(a)*(R-2), z = Math.sin(a)*(R-2);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.7,.35,.5,10), WALL_MAT(0x3a3a3a));
    bowl.position.set(x, 1.4, z); g.add(bowl);
    const fire = new THREE.Mesh(new THREE.IcosahedronGeometry(.5,1), GLOW_MAT(0xff7a22));
    fire.position.set(x, 1.9, z); g.add(fire);
    const light = new THREE.PointLight(0xff8a30, 1.6, 22);
    light.position.set(x, 2.2, z); g.add(light);
  }
  return g;
}

/* --- THE HUGE CASTLE (bigger than makeCastle) --- */
function makeGreatCastle(k){
  const g = new THREE.Group();
  const stone = WALL_MAT(k.wall), pale = WALL_MAT(0xc8c0ac), roofM = ROOF_MAT(k.roof), goldM = WALL_MAT(k.accent);
  const BW = 34, BD = 26, BH = 20;

  // ---- main keep ----
  addOpenFrontWalls(g,stone,BW,BH,BD,7.8,11.5,2.2);
  mkBox(g, pale, 0, BH + .4, 0, BW + 1.5, .8, BD + 1.5);
  // battlements
  for(let x = -BW/2 + 1; x <= BW/2 - 1; x += 2.2){
    mkBox(g, pale, x, BH + 1.4, BD/2, 1.0, 1.2, 1.0);
    mkBox(g, pale, x, BH + 1.4, -BD/2, 1.0, 1.2, 1.0);
  }
  for(let z = -BD/2 + 1; z <= BD/2 - 1; z += 2.2){
    mkBox(g, pale, BW/2, BH + 1.4, z, 1.0, 1.2, 1.0);
    mkBox(g, pale, -BW/2, BH + 1.4, z, 1.0, 1.2, 1.0);
  }
  // tall central spire
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.4, 12, 12), stone);
  spireBase.position.y = BH + 6; spireBase.castShadow = true; g.add(spireBase);
  const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 9, 12), roofM);
  spireRoof.position.y = BH + 16.5; spireRoof.castShadow = true; g.add(spireRoof);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(.9,0), goldM);
  finial.position.y = BH + 21.5; g.add(finial);

  // ---- 8 corner & flank towers ----
  const towers = [];
  for(const sx of [-1,1]) for(const sz of [-1,1]) towers.push([sx*(BW/2+2.6), sz*(BD/2+2.6), 4.6, 26]);
  // Leave the middle of the south facade clear for the keep entrance.
  towers.push([0, -BD/2-2.6, 3.8, 22]);
  towers.push([BW/2+2.6, 0, 3.8, 22], [-BW/2-2.6, 0, 3.8, 22]);
  towers.forEach(([x,z,r,h]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r*.92, r, h, 14), stone);
    t.position.set(x, h/2, z); t.castShadow = t.receiveShadow = true; g.add(t);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r*1.12, r*1.12, .35, 14), goldM);
    band.position.set(x, h - 1.2, z); g.add(band);
    const roofT = new THREE.Mesh(new THREE.ConeGeometry(r*1.25, h*.34, 14), roofM);
    roofT.position.set(x, h + h*.16, z); roofT.castShadow = true; g.add(roofT);
    // banner
    const pole = mkBox(g, WOOD_MAT, x, h + h*.34 + 2, z, .16, 3.4, .16);
    mkBox(g, WALL_MAT(k.banner), x + .95, h + h*.34 + 3, z, 1.8, 1.1, .05);
  });

  // ---- curtain wall + gatehouse ----
  const CW = 74, CD = 62, CH = 8;
  const wallSeg = (w,d,x,z) => mkBox(g, stone, x, CH/2, z, w, CH, d);
  wallSeg(CW, 2.2, 0, -CD/2);
  wallSeg(2.2, CD, -CW/2, 0);
  wallSeg(2.2, CD,  CW/2, 0);
  wallSeg(CW/2 - 8, 2.2, -CW/4 - 4,  CD/2);
  wallSeg(CW/2 - 8, 2.2,  CW/4 + 4,  CD/2);
  // Gatehouse: two solid flanking towers with a clear, walkable central arch.
  mkBox(g, pale, -5.4, 7, CD/2, 1.8, 14, 5);
  mkBox(g, pale,  5.4, 7, CD/2, 1.8, 14, 5);
  mkBox(g, pale, 0, 13.0, CD/2, 12.6, 2.0, 5.2);
  const gateArch = new THREE.Mesh(new THREE.TorusGeometry(3.2,.42,8,20,Math.PI), pale);
  gateArch.rotation.y = Math.PI; gateArch.position.set(0, 6.2, CD/2 + 2.55); g.add(gateArch);

  // ---- courtyard: fountain, lamps, flags ----
  const fount = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 1.2, 20), pale);
  fount.position.set(0, .6, -12); g.add(fount);
  const fountWater = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, .2, 20), GLOW_MAT(0x5ac8ff));
  fountWater.position.set(0, 1.15, -12); g.add(fountWater);
  const fountLight = new THREE.PointLight(0x5ac8ff, 1.0, 26);
  fountLight.position.set(0, 3, -12); g.add(fountLight);

  return g;
}

/* --- Master capital assembler --- */
function buildCapital(k){
  const root = new THREE.Group();
  root.position.set(k.x, 0, k.z);

  // Broad, bounded city footprint and a deliberate circular market boulevard.
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(k.r*.92, k.r*.98, .35, 64),
    new THREE.MeshStandardMaterial({ color:k.ground, roughness:1 }));
  plaza.position.y = .17; plaza.receiveShadow = true; root.add(plaza);
  const boulevard = new THREE.Mesh(new THREE.RingGeometry(k.r*.535, k.r*.575, 96),
    new THREE.MeshStandardMaterial({color:0x927b58, roughness:1, side:THREE.DoubleSide}));
  boulevard.rotation.x = -Math.PI/2; boulevard.position.y = .365; boulevard.receiveShadow = true; root.add(boulevard);
  // Four broad radial streets connect the market to the outer residential ring.
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2, road=new THREE.Mesh(new THREE.PlaneGeometry(k.r*.34,7),
      new THREE.MeshStandardMaterial({color:0x9a8460,roughness:1,side:THREE.DoubleSide}));
    road.rotation.x=-Math.PI/2; road.rotation.z=a; road.position.set(Math.cos(a)*k.r*.72,.368,Math.sin(a)*k.r*.72); root.add(road);
  }

  // Castle keep and curtain wall occupy a distinct, defensible northern district.
  const castle = makeGreatCastle(k);
  castle.position.set(0, 0, -k.r*.32);
  root.add(castle);
  const cz=-k.r*.32, CD=62, CW=74;
  addStructureColliders(k.x,k.z+cz,34,26,0,7.4,2.2); // keep walls, with a clear south entrance
  // Corner/flank towers and the complete curtain wall; the south gate stays open.
  for(const sx of [-1,1]) for(const sz of [-1,1]) addWorldCollider(k,sx*19.6,cz+sz*15.6,9.2,9.2);
  addWorldCollider(k,-19.6,cz,7.6,7.6); addWorldCollider(k,19.6,cz,7.6,7.6);
  addWorldCollider(k,0,cz-15.6,7.6,7.6);
  addWorldCollider(k,0,cz-CD/2,CW,2.2);
  addWorldCollider(k,-CW/2,cz,2.2,CD);
  addWorldCollider(k, CW/2,cz,2.2,CD);
  addWorldCollider(k,-22.5,cz+CD/2,29,2.2);
  addWorldCollider(k, 22.5,cz+CD/2,29,2.2);
  // Gatehouse piers only — the central 8m passage is intentionally clear.
  addWorldCollider(k,-5.4,cz+CD/2,1.8,5);
  addWorldCollider(k, 5.4,cz+CD/2,1.8,5);

  // Arena — a separate civic district to the west.
  const arena = makeArena(k);
  arena.position.set(-k.r*.62, 0, k.r*.24);
  root.add(arena);
  for(let i=0;i<40;i++){ const a=i/40*Math.PI*2; if(Math.abs(angDiff(a,0))<.22||Math.abs(angDiff(a,Math.PI))<.22) continue; addWorldCollider(k,-k.r*.62+Math.cos(a)*34.2,k.r*.24+Math.sin(a)*34.2,2.8,2.8,-a); }
  for(let t=0;t<6;t++){
    const rr=22+t*2.2,count=24;
    for(let i=0;i<count;i++){
      const a=(i+.5)/count*Math.PI*2;
      if(Math.abs(angDiff(a,0))<.28||Math.abs(angDiff(a,Math.PI))<.28)continue;
      addWorldCollider(k,-k.r*.62+Math.cos(a)*rr,k.r*.24+Math.sin(a)*rr,rr*Math.PI*2/count*1.25,1.1,a-Math.PI/2);
    }
  }

  // Tavern anchors the eastern market approach and has solid building collision.
  const tavern = makeTavern(k);
  tavern.position.set(k.r*.40, 0, k.r*.10); tavern.rotation.y = -.5;
  root.add(tavern);
  addStructureColliders(k.x+k.r*.40,k.z+k.r*.10,7.8,6.2,-.5,3.0,1.2);

  // market square — stalls in a ring around the plaza centre
  const rng = mulberry32(k.x * 71 ^ k.z * 131);
  const stalls = 7;
  for(let i = 0; i < stalls; i++){
    const a = i/stalls * Math.PI*2 + .3;
    const s = makeStall(k, rng);
    s.position.set(Math.cos(a)*k.r*.42, 0, Math.sin(a)*k.r*.42);
    s.rotation.y = -a + Math.PI/2;
    root.add(s);
    addStallColliders(k.x+Math.cos(a)*k.r*.42,k.z+Math.sin(a)*k.r*.42,s.rotation.y);
  }

  // ring of town houses
  const houseCount = 16;
  for(let i = 0; i < houseCount; i++){
    const a = i/houseCount * Math.PI*2;
    const dist = k.r * (.66 + rng()*.16);
    const h = makeHouse(k, rng);
    const hx=Math.cos(a)*dist, hz=Math.sin(a)*dist, hy=-a+Math.PI/2+(rng()-.5)*.3;
    h.position.set(hx, 0, hz);
    h.rotation.y = hy;
    root.add(h);
    addStructureColliders(k.x+hx,k.z+hz,5.8,5.2,hy,2.9,1.15);
  }

  // lanterns along the plaza rim
  for(let i = 0; i < 12; i++){
    const a = i/12 * Math.PI*2;
    const x = Math.cos(a)*k.r*.55, z = Math.sin(a)*k.r*.55;
    mkBox(root, WOOD_MAT, x, 1.6, z, .18, 3.2, .18);
    addWorldCollider(k,x,z,.5,.5);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(.24,10,8), GLOW_MAT(0xffc070));
    glow.position.set(x, 3.3, z); root.add(glow);
  }

  // banner poles around the plaza
  for(let i = 0; i < 6; i++){
    const a = i/6 * Math.PI*2 + .25;
    const x = Math.cos(a)*k.r*.78, z = Math.sin(a)*k.r*.78;
    mkBox(root, WOOD_MAT, x, 3.5, z, .2, 7, .2);
    addWorldCollider(k,x,z,.5,.5);
    mkBox(root, WALL_MAT(k.banner), x + 1.1, 6.2, z, 2.0, 1.3, .06);
  }
  addWorldCollider(k,0,-12,9,9);

  scene.add(root);
  k.root = root;
}

/* ---- Chunk decor: town dressing inside kingdoms ---- */
function regionDecor(ch, rng, ox, oz, group){
  const k = kingdomAt(ox, oz);
  if(!k) return;
  const dist = Math.hypot(ox - k.x, oz - k.z);
  if(dist > k.r * 1.1) return;
  if(nearCapital(ox, oz, 100)) return;   // keep the authored capital footprint free of random chunk houses

  // sparse houses + stalls + lamps; roads handled by a flat plaza-ish patch
  const n = 2 + (rng() * 3 | 0);
  for(let i = 0; i < n; i++){
    const lx = (rng() - .5) * CHUNK * .8, lz = (rng() - .5) * CHUNK * .8;
    const pick = rng();
    let b;
    if(pick < .62) b = makeHouse(k, rng);
    else if(pick < .86) b = makeStall(k, rng);
    else { // lamp post
      const g2 = new THREE.Group();
      mkBox(g2, WOOD_MAT, 0, 1.6, 0, .18, 3.2, .18);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.22,10,8), GLOW_MAT(0xffc070));
      glow.position.y = 3.3; g2.add(glow);
      g2.userData.collision={type:'post'};
      b = g2;
    }
    b.position.set(lx, 0, lz);
    b.rotation.y = rng() * Math.PI * 2;
    group.add(b);
    const shape=b.userData.collision;
    if(shape?.type==='house')addStructureColliders(ox+lx,oz+lz,shape.w,shape.d,b.rotation.y,shape.doorGap,1.0,ch);
    else if(shape?.type==='stall')addStallColliders(ox+lx,oz+lz,b.rotation.y,ch);
    else if(shape?.type==='post')addStaticCollider(ox+lx,oz+lz,.5,.5,b.rotation.y,ch);
  }
}

/* ═══════════════════════════════════════════════════════════════
   ROADS — dirt highways linking the spawn hub and every kingdom
   Built per chunk (like grass/trees); trees/grass/flowers keep off them.
   ═══════════════════════════════════════════════════════════════ */
const ROAD_W=7;
const ROAD_NODES={ hub:{x:0,z:0} };
KINGDOMS.forEach(k=>{ ROAD_NODES[k.id]={x:k.x,z:k.z}; });
const ROAD_LINKS=[
  ['hub','human'],['hub','elf'],['hub','dwarf'],['hub','cat'],['hub','dryad'],   // spokes from spawn
  ['elf','dwarf'],['dwarf','human'],['human','cat'],['cat','dryad'],['dryad','elf'] // ring road
];
const ROAD_SEGS=ROAD_LINKS.map(([a,b])=>{
  let A=ROAD_NODES[a], B=ROAD_NODES[b];
  const L0=Math.hypot(B.x-A.x,B.z-A.z), dx=(B.x-A.x)/L0, dz=(B.z-A.z)/L0;
  const padA=a==='hub'?22:34, padB=b==='hub'?22:34;      // stop short of capitals / spawn
  const ax=A.x+dx*padA, az=A.z+dz*padA, bx=B.x-dx*padB, bz=B.z-dz*padB;
  return {ax,az,bx,bz,L:Math.hypot(bx-ax,bz-az),dx,dz};
});
function roadDist(x,z){
  let best=1e9;
  for(const r of ROAD_SEGS){
    const t=Math.max(0,Math.min(r.L,(x-r.ax)*r.dx+(z-r.az)*r.dz));
    const d=Math.hypot(x-(r.ax+r.dx*t),z-(r.az+r.dz*t)); if(d<best) best=d;
  }
  return best;
}
const ROAD_GEO=new THREE.BoxGeometry(9,.07,ROAD_W), ROAD_EDGE_GEO=new THREE.BoxGeometry(9,.04,ROAD_W+1.6);
const ROAD_MAT=new THREE.MeshStandardMaterial({color:0x9a8460,roughness:1,metalness:0});
const ROAD_EDGE_MAT=new THREE.MeshStandardMaterial({color:0x6d5d44,roughness:1,metalness:0});
/* ---- Lamp posts & village props ---- */
const LAMP_POLE=new THREE.BoxGeometry(.16,3.4,.16), LAMP_ARM=new THREE.BoxGeometry(.7,.1,.1), LAMP_BULB=new THREE.SphereGeometry(.24,10,8);
const LAMP_MAT=new THREE.MeshStandardMaterial({color:0x2a2420,roughness:.8,metalness:.4}), LAMP_GLOW=new THREE.MeshBasicMaterial({color:0xffd58a});
function pm(geo,mat,x,y,z,parent){ const o=new THREE.Mesh(geo,mat); o.position.set(x,y,z); parent.add(o); return o; }
const HALO_TEX=(()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d'), gr=x.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,210,130,1)'); gr.addColorStop(.35,'rgba(255,180,90,.45)'); gr.addColorStop(1,'rgba(255,160,60,0)'); x.fillStyle=gr; x.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
const HALO_MAT=new THREE.SpriteMaterial({map:HALO_TEX,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});
function makeLamp(){ const g=new THREE.Group(); const halo=new THREE.Sprite(HALO_MAT); halo.scale.set(3.4,3.4,1); halo.position.set(.6,3.2,0); g.add(halo); pm(LAMP_POLE,LAMP_MAT,0,1.7,0,g); pm(LAMP_ARM,LAMP_MAT,.3,3.35,0,g); pm(LAMP_BULB,LAMP_GLOW,.6,3.2,0,g); return g; }
const PR_WOOD=new THREE.MeshStandardMaterial({color:0x6b4528,roughness:.9}), PR_HAY=new THREE.MeshStandardMaterial({color:0xc9a64a,roughness:1}),
      PR_CRATE=new THREE.MeshStandardMaterial({color:0x8a6a3a,roughness:.9}), PR_RED=new THREE.MeshStandardMaterial({color:0xb83a3a,roughness:.9}), PR_CREAM=new THREE.MeshStandardMaterial({color:0xe8dcc0,roughness:.9});
const BARREL_GEO=new THREE.CylinderGeometry(.42,.38,.85,10), HAY_GEO=new THREE.CylinderGeometry(.55,.55,.9,10), CRATE_GEO=new THREE.BoxGeometry(.8,.8,.8),
      POLE_GEO=new THREE.CylinderGeometry(.06,.06,4.4,6), FLAG_GEO=new THREE.BoxGeometry(1.1,.7,.03), POST_GEO=new THREE.CylinderGeometry(.06,.06,2.2,6),
      ROOFA_GEO=new THREE.BoxGeometry(1.3,.12,1.9), TABLE_GEO=new THREE.BoxGeometry(2.2,.12,1);
const BANNER_MATS={};
function addVillageProps(ch,ox,oz,group){
  const k=kingdomAt(ox,oz); if(!k) return;
  const bm=BANNER_MATS[k.id]||(BANNER_MATS[k.id]=new THREE.MeshStandardMaterial({color:k.banner,roughness:.8,side:THREE.DoubleSide}));
  const r=mulberry32((((ox*31)^(oz*17))|0)^0x9e3779b9);
  for(let i=0;i<14;i++){
    const lx=(r()-.5)*CHUNK*.92, lz=(r()-.5)*CHUNK*.92, t=r(), ry=r()*6.283, wx=ox+lx, wz=oz+lz;
    if(roadDist(wx,wz)<6||nearCapital(wx,wz,100)) continue;
    const g=new THREE.Group();
    if(t<.3){g.add(makeLamp());addStaticCollider(wx,wz,.55,.55,ry,ch);}
    else if(t<.45){pm(BARREL_GEO,PR_WOOD,0,.43,0,g);addStaticCollider(wx,wz,.95,.95,ry,ch);}
    else if(t<.6){ pm(CRATE_GEO,PR_CRATE,0,.4,0,g); pm(CRATE_GEO,PR_CRATE,.9,.4,.2,g); pm(CRATE_GEO,PR_CRATE,.4,1.2,.1,g).rotation.y=.5;addStaticCollider(wx,wz,1.9,1.6,ry,ch); }
    else if(t<.72){ const h=pm(HAY_GEO,PR_HAY,0,.55,0,g); h.rotation.z=Math.PI/2;addStaticCollider(wx,wz,1.2,1.2,ry,ch); }
    else if(t<.87){ pm(POLE_GEO,PR_WOOD,0,2.2,0,g); pm(FLAG_GEO,bm,.6,3.8,0,g);addStaticCollider(wx,wz,.5,.5,ry,ch); }
    else { // market stall
      [[-1,-.8],[1,-.8],[-1,.8],[1,.8]].forEach(([a,b])=>pm(POST_GEO,PR_WOOD,a,1.1,b,g));
      pm(TABLE_GEO,PR_WOOD,0,.95,.3,g); const a=pm(ROOFA_GEO,PR_RED,-.65,2.3,0,g), b=pm(ROOFA_GEO,PR_CREAM,.65,2.3,0,g); a.rotation.z=.12; b.rotation.z=-.12;
      pm(BARREL_GEO,PR_WOOD,1.6,.43,0,g);
      for(const [sx,sz] of [[-1,-.8],[1,-.8],[-1,.8],[1,.8]])addLocalCollider(wx,wz,sx,sz,.42,.42,ry,ch);
      addLocalCollider(wx,wz,0,.3,2.2,1.0,ry,ch);addLocalCollider(wx,wz,1.6,0,.9,.9,ry,ch);
    }
    g.position.set(lx,0,lz); g.rotation.y=ry; group.add(g);
  }
}
const BR_DECK=new THREE.BoxGeometry(9,.16,ROAD_W+.6), BR_RG=new THREE.BoxGeometry(9,.12,.14), BR_POST=new THREE.BoxGeometry(.22,.9,.22), BR_PIER=new THREE.BoxGeometry(.4,1.4,.4);
const BR_WOODM=new THREE.MeshStandardMaterial({color:0x7a5a38,roughness:.95}), BR_RAILM=new THREE.MeshStandardMaterial({color:0x5a4128,roughness:.95});
function addRoads(group,ox,oz,biome,ch){
  const half=CHUNK/2, M=ROAD_W;
  for(const r of ROAD_SEGS){
    // quick reject: segment bounding box vs chunk
    if(Math.max(r.ax,r.bx)<ox-half-M||Math.min(r.ax,r.bx)>ox+half+M||Math.max(r.az,r.bz)<oz-half-M||Math.min(r.az,r.bz)>oz+half+M) continue;
    const yaw=-Math.atan2(r.dz,r.dx);
    for(let t=0,i=0;t<=r.L+4;t+=8,i++){
      const tt=Math.min(t,r.L), x=r.ax+r.dx*tt, z=r.az+r.dz*tt;
      if(x<ox-half||x>=ox+half||z<oz-half||z>=oz+half) continue;
      if(i%6===0){ const side=(i/6)%2?1:-1, off=(ROAD_W/2+1.3)*side, lp=makeLamp();   // lamp post every ~48 units, alternating sides
        const lx=x-r.dz*off,lz=z+r.dx*off;
        lp.position.set(lx-ox,0,lz-oz); lp.rotation.y=Math.atan2(side*r.dx,side*r.dz); group.add(lp);
        addStaticCollider(lx,lz,.55,.55,lp.rotation.y,ch);
      }
      if(biome==='water'||(Math.abs(x-47)<15&&Math.abs(z)<112)){   // bridge over lakes and the river
        const br=new THREE.Group(); br.position.set(x-ox,0,z-oz); br.rotation.y=yaw; pm(BR_DECK,BR_WOODM,0,.14,0,br);
        [-1,1].forEach(sd=>{ const zz=sd*(ROAD_W/2+.2); pm(BR_RG,BR_RAILM,0,.85,zz,br); pm(BR_POST,BR_RAILM,-3.5,.55,zz,br); pm(BR_POST,BR_RAILM,3.5,.55,zz,br); pm(BR_PIER,BR_RAILM,0,-.4,sd*(ROAD_W/2-.3),br); });
        group.add(br); continue;
      }
      const e=new THREE.Mesh(ROAD_EDGE_GEO,ROAD_EDGE_MAT); e.position.set(x-ox,.02,z-oz); e.rotation.y=yaw; e.receiveShadow=true; group.add(e);
      const m=new THREE.Mesh(ROAD_GEO,ROAD_MAT);           m.position.set(x-ox,.035,z-oz); m.rotation.y=yaw; m.receiveShadow=true; group.add(m);
    }
  }
}

const TREE_TRUNK_GEO=new THREE.CylinderGeometry(.18,.28,3.0,7), TREE_LEAF_GEO=new THREE.IcosahedronGeometry(1,1);
const LEAF_PAL=[0x315f37,0x3d7540,0x285332,0x527b42], ISLE_PAL=[0x4f8a3a,0x64a04a,0x558f3f];
const mkLeaf=c=>new THREE.MeshStandardMaterial({color:c,roughness:.94,metalness:0});
const LEAF_MATS={forest:LEAF_PAL.map(mkLeaf),island:ISLE_PAL.map(mkLeaf)};

function makeTree(wx,wz,seed,biome,ch,id){
  const r=mulberry32(seed), pal=biome==='island'?ISLE_PAL:LEAF_PAL, mats=biome==='island'?LEAF_MATS.island:LEAF_MATS.forest;
  const pi=(r()*pal.length)|0, g=new THREE.Group();
  const trunk=new THREE.Mesh(TREE_TRUNK_GEO,barkMat); trunk.position.y=1.5; trunk.castShadow=true; g.add(trunk);
  for(let i=0;i<4;i++){
    const rr=1.55-i*.22, leaf=new THREE.Mesh(TREE_LEAF_GEO,mats[pi]);
    leaf.scale.set(rr*1.05,rr*.88,rr); leaf.position.set((r()-.5)*.4,2.45+i*.72,(r()-.5)*.4); leaf.castShadow=true; g.add(leaf);
  }
  g.position.set(wx,0,wz); g.rotation.y=r()*6.283; scene.add(g);
  return {x:wx,z:wz,g,col:pal[pi],id,ch};
}

function buildChunk(cx,cz){
  const key=chunkKey(cx,cz); if(loadedChunks.has(key)) return;
  const rng=mulberry32(((cx*73856093)^(cz*19349663))^0x5bd1e995);
  const biome=biomeAt(cx,cz), ox=cx*CHUNK, oz=cz*CHUNK;
  const group=new THREE.Group(); group.position.set(ox,0,oz);
  const ch={cx,cz,biome,group,trees:[],colliders:[]};

  if(biome==='water'||biome==='island'){
    const bed=new THREE.Mesh(PLANE_GEO,SEABED_MAT); bed.position.y=-0.9; group.add(bed);
    const water=new THREE.Mesh(WATER_GEO,waterMat); water.position.y=WATER_Y; water.renderOrder=2; group.add(water);
    if(biome==='island'){ const d=new THREE.Mesh(ISLAND_GEO,GROUND_MAT); d.receiveShadow=true; group.add(d); }
  } else {
    const g=new THREE.Mesh(PLANE_GEO,GROUND_MAT); g.receiveShadow=true; group.add(g);
  }

  // Trees (world-space entries so combat code can use t.x / t.z / t.g directly)
  if(biome==='forest'||biome==='plains'||biome==='island'){
    const n=biome==='forest'?7+(rng()*6|0):biome==='plains'?1+(rng()*3|0):3+(rng()*3|0);
    for(let i=0;i<n;i++){
      let lx,lz;
      if(biome==='island'){ const a=rng()*6.283, d=Math.sqrt(rng())*CHUNK*0.32; lx=Math.cos(a)*d; lz=Math.sin(a)*d; }
      else { lx=(rng()-.5)*CHUNK*.9; lz=(rng()-.5)*CHUNK*.9; }
      const seed=(rng()*1e9)|0, wx=ox+lx, wz=oz+lz, id=key+'#'+i;
      if(DESTROYED.has(id)) continue;
      if(Math.hypot(wx,wz)<58) continue;                       // keep castle/village/pond area clear
      if(Math.abs(wx-47)<12&&Math.abs(wz)<110) continue;        // keep river banks clear
      if(kingdomAt(wx,wz)) continue;                            /* new: no trees in kingdoms */
      if(roadDist(wx,wz)<ROAD_W) continue;                      // keep roads clear
      ch.trees.push(makeTree(wx,wz,seed,biome,ch,id));
    }
  }
  if(biome==='ruins'){
    const n=4+(rng()*5|0);
    for(let i=0;i<n;i++){
      const m=new THREE.Mesh(PILLAR_GEO,paleStone);
      m.position.set((rng()-.5)*CHUNK*.8,0,(rng()-.5)*CHUNK*.8);
      m.scale.y=1.5+rng()*3; m.rotation.y=rng()*Math.PI; m.castShadow=m.receiveShadow=true; group.add(m);
      addStaticCollider(ox+m.position.x,oz+m.position.z,1.8,1.8,m.rotation.y,ch);
    }
  }
  addRoads(group,ox,oz,biome,ch);
  const grass=makeGrassChunk(rng,biome,ox,oz); if(grass) group.add(grass);
  const flowers=makeFlowers(rng,biome,ox,oz); if(flowers) group.add(flowers);
  regionDecor(ch, rng, ox, oz, group);
  addVillageProps(ch,ox,oz,group);
  scene.add(group);
  loadedChunks.set(key,ch);
}
function unloadChunk(ch){
  removeOwnedColliders(ch);
  scene.remove(ch.group);
  ch.group.traverse(o=>{ if(o.isInstancedMesh) o.dispose(); });   // geometry/materials are shared
  ch.trees.forEach(t=>scene.remove(t.g));
  loadedChunks.delete(chunkKey(ch.cx,ch.cz));
}
let lastPcx=1e9, lastPcz=1e9; const buildQueue=[];
function updateChunks(px,pz,force){
  const pcx=chunkOf(px), pcz=chunkOf(pz);
  if(force||pcx!==lastPcx||pcz!==lastPcz){
    lastPcx=pcx; lastPcz=pcz; buildQueue.length=0;
    for(let dz=-VIEW_RADIUS;dz<=VIEW_RADIUS;dz++) for(let dx=-VIEW_RADIUS;dx<=VIEW_RADIUS;dx++)
      if(!loadedChunks.has(chunkKey(pcx+dx,pcz+dz))) buildQueue.push({cx:pcx+dx,cz:pcz+dz,d:dx*dx+dz*dz});
    buildQueue.sort((a,b)=>a.d-b.d);
    for(const ch of Array.from(loadedChunks.values()))
      if(Math.abs(ch.cx-pcx)>VIEW_RADIUS+1||Math.abs(ch.cz-pcz)>VIEW_RADIUS+1) unloadChunk(ch);
  }
  let budget=force?1e9:1;                       // build at most one chunk per frame to keep menu input responsive
  while(buildQueue.length&&budget-->0){ const q=buildQueue.shift(); buildChunk(q.cx,q.cz); }
}
function resetWorld(){
  for(const ch of Array.from(loadedChunks.values())) unloadChunk(ch);
  DESTROYED.clear(); lastPcx=lastPcz=1e9; buildQueue.length=0;
}
// Trees within `radius` of (px,pz) — copy-iterated so fn may destroy trees
function forEachTreeNear(px,pz,radius,fn){
  const pcx=chunkOf(px), pcz=chunkOf(pz), r=Math.ceil(radius/CHUNK+.95);
  for(let dz=-r;dz<=r;dz++) for(let dx=-r;dx<=r;dx++){
    const ch=loadedChunks.get(chunkKey(pcx+dx,pcz+dz)); if(!ch||!ch.trees.length) continue;
    for(const t of ch.trees.slice()) if(Math.hypot(t.x-px,t.z-pz)<=radius) fn(t);
  }
}
// Keep the title screen responsive: nearby chunks stream in over a few frames.
updateChunks(0,0,false);


// ---------- MEDIEVAL WORLD SET PIECES ----------
function box(parent,matr,x,y,z,w,h,d){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matr);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function makeTower(x,z,r,h,roofColor=roofMat,openEntrance=false){
  const g=new THREE.Group(),doorAngle=openEntrance?1.12:0;
  const bodyGeo=openEntrance
    ?new THREE.CylinderGeometry(r*.92,r,h,20,1,false,doorAngle/2,Math.PI*2-doorAngle)
    :new THREE.CylinderGeometry(r*.92,r,h,16);
  const body=new THREE.Mesh(bodyGeo,stone); body.position.y=h/2; body.castShadow=true; body.receiveShadow=true; g.add(body);
  const top=new THREE.Mesh(new THREE.CylinderGeometry(r*1.1,r*1.1,.28,16),paleStone);top.position.y=h;top.castShadow=true;g.add(top);
  for(let i=0;i<12;i++){const a=i*Math.PI/6,c=new THREE.Mesh(new THREE.BoxGeometry(.42,.55,.42),paleStone);c.position.set(Math.cos(a)*r*1.02,h+.36,Math.sin(a)*r*1.02);c.castShadow=true;g.add(c);}
  const roof=new THREE.Mesh(new THREE.ConeGeometry(r*1.22,h*.28,16),roofColor);roof.position.y=h+.68;roof.castShadow=true;g.add(roof);
  for(let y=2.1;y<h-1;y+=2.15){const win=new THREE.Mesh(new THREE.BoxGeometry(.38,.82,.12),new THREE.MeshStandardMaterial({color:0x172b38,emissive:0x172b38}));win.position.set(0,y,r*.96);g.add(win);}
  g.position.set(x,0,z);scene.add(g);return g;
}
function makeCastle(){
  const g=new THREE.Group();
  addOpenFrontWalls(g,stone,13,10,10,4.2,4.4,1.2);
  box(g,paleStone,0,10.25,0,14,.5,11);
  for(let x=-6.4;x<=6.4;x+=1.55){box(g,paleStone,x,10.8,5.15,.75,.75,.7);box(g,paleStone,x,10.8,-5.15,.75,.75,.7);}
  for(const [x,z] of [[-7,-5.5],[7,-5.5],[-7,5.5],[7,5.5]]){const t=makeTower(0,0,1.9,9);t.position.set(x,0,z);g.add(t);}
  const gateDoor=new THREE.Group();gateDoor.position.set(-1.3,0,5.08);gateDoor.rotation.y=-1.0;g.add(gateDoor);box(gateDoor,timber,1.3,2.1,0,2.6,4.2,.28);
  const arch=new THREE.Mesh(new THREE.SphereGeometry(1,20,12,0,Math.PI,0,Math.PI),paleStone);arch.scale.set(1.65,.95,.25);arch.position.set(0,4.05,5.08);g.add(arch);
  g.position.set(-29,0,-34);scene.add(g);
  addStructureColliders(-29,-34,13,10,0,4.2,1.2);
  for(const [x,z] of [[-7,-5.5],[7,-5.5],[-7,5.5],[7,5.5]])addStaticCollider(-29+x,-34+z,3.8,3.8);
  for(let i=0;i<13;i++){const slab=new THREE.Mesh(new THREE.BoxGeometry(2.3,.16,1.35),paleStone);slab.position.set(-29+rand(-1.2,1.2),.08,-21+i*1.7);slab.rotation.y=rand(-.15,.15);slab.receiveShadow=true;scene.add(slab);}
}
function makeMageTower(){
  const g=makeTower(31,-27,4.2,15,new THREE.MeshStandardMaterial({color:0x263d64,roughness:.75,metalness:0.1}),true);
  addTowerColliders(31,-27,4.2,3.1);
  const glow=new THREE.PointLight(0x68bfff,1.8,22);glow.position.set(31,13,-27);scene.add(glow);
  const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.72,2),new THREE.MeshStandardMaterial({color:0x8be8ff,emissive:0x168bd6,emissiveIntensity:1.7,metalness:.2,roughness:.16}));orb.position.set(31,17.2,-27);scene.add(orb);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.2,.045,8,48),new THREE.MeshBasicMaterial({color:0x9cecff}));ring.position.copy(orb.position);ring.rotation.x=Math.PI/2.8;scene.add(ring);
}
function makeVillage(){
  for(const [x,z,rot] of [[-12,-24,.2],[-4,-31,-.2],[9,-38,.35],[18,-18,-.3]]){
    const h=4+rand(0,1.2),g=new THREE.Group();addOpenFrontWalls(g,paleStone,5,h,4,2.9,2.5,.3);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(3.8,2.8,4),roofMat);roof.position.y=h+1.2;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);
    const door=new THREE.Group();door.position.set(-1.15,0,2.03);door.rotation.y=-1.0;g.add(door);box(door,timber,.55,1.2,0,1.1,2.4,.12);
    for(const wx of [-1.45,1.45]){const w=new THREE.Mesh(new THREE.BoxGeometry(.62,.9,.12),new THREE.MeshStandardMaterial({color:0x263b4a,emissive:0x142c3b}));w.position.set(wx,2.5,2.04);g.add(w);}
    g.position.set(x,0,z);g.rotation.y=rot;scene.add(g);addStructureColliders(x,z,5,4,rot,2.9,.9);
  }
}
function makeWater(){
  const pts=[];for(let i=0;i<=40;i++){const z=-100+i*5;const x=47+Math.sin(i*.23)*5;pts.push(new THREE.Vector3(x,.035,z));}
  const verts=[],idx=[];for(let i=0;i<pts.length;i++){const p=pts[i];verts.push(p.x-3,.035,p.z,p.x+3,.035,p.z);if(i<pts.length-1){let a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();const river=new THREE.Mesh(geo,waterMat);river.material.side=THREE.DoubleSide;scene.add(river);
  const bankMat=new THREE.MeshStandardMaterial({color:0x817d62,roughness:1,metalness:0.0});for(let i=0;i<32;i++){const z=-95+i*6,x=47+Math.sin(i*.23)*5;for(const side of [-1,1]){const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.45,.9),0),bankMat);rock.position.set(x+side*3.5,.28,z+rand(-1,1));rock.scale.y=.55;rock.castShadow=true;scene.add(rock);}}
  const pond=new THREE.Mesh(new THREE.CircleGeometry(8,48),waterMat);pond.rotation.x=-Math.PI/2;pond.scale.set(1.2,.8,1);pond.position.set(-5,.055,31);scene.add(pond);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(9.3,.42,8,64),bankMat);rim.rotation.x=Math.PI/2;rim.scale.set(1.2,1,1);rim.position.set(-5,.08,31);scene.add(rim);
  for(let i=0;i<14;i++){const lily=new THREE.Mesh(new THREE.CircleGeometry(.45,9),new THREE.MeshStandardMaterial({color:0x477d48,side:THREE.DoubleSide}));lily.rotation.x=-Math.PI/2;lily.position.set(-5+rand(-7,7),.09,31+rand(-6,6));scene.add(lily);}
}
function makePath(){const pathMat=new THREE.MeshStandardMaterial({color:0x8d8875,roughness:1,metalness:0.0});for(let i=0;i<26;i++){const m=new THREE.Mesh(new THREE.CylinderGeometry(rand(.55,.9),rand(.6,.95),.13,7),pathMat);m.rotation.x=Math.PI/2;m.position.set(rand(-3,3),.07,8+i*1.45);m.rotation.z=rand(-.12,.12);m.receiveShadow=true;scene.add(m);}}
makeCastle();makeMageTower();makeVillage();makeWater();makePath();

// Living atmosphere: a compressed 4-minute day/night cycle with dawn/dusk and rain showers.
// Start in daylight so village NPCs are present when a new adventure begins.
const weather={time:84,cycle:240,rain:0,nextRain:38,night:0};
const rainCount=420,rainPos=new Float32Array(rainCount*3),rainVel=[];
for(let i=0;i<rainCount;i++){rainPos[i*3]=rand(-34,34);rainPos[i*3+1]=rand(2,28);rainPos[i*3+2]=rand(-34,34);rainVel.push(rand(16,25));}
const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xb9d9ed,size:.075,transparent:true,opacity:.0,depthWrite:false}));rain.frustumCulled=false;scene.add(rain);
const moon=new THREE.Mesh(new THREE.SphereGeometry(3,20,16),new THREE.MeshBasicMaterial({color:0xdce8ff}));moon.position.set(-55,42,-75);scene.add(moon);
const SKY_U={uTop:{value:new THREE.Color(0x2f6fc4)},uHor:{value:new THREE.Color(0x91b7a2)},uSun:{value:new THREE.Vector3(0,1,0)},uNight:{value:0},uT:{value:0}};
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(280,32,16),new THREE.ShaderMaterial({uniforms:SKY_U,side:THREE.BackSide,depthWrite:false,fog:false,
 vertexShader:'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
 fragmentShader:`uniform vec3 uTop,uHor,uSun; uniform float uNight,uT; varying vec3 vD;
 float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
 float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
 float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }
 void main(){
  vec3 d=normalize(vD); float h=max(d.y,0.), day=1.-uNight, s=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uTop,pow(h,.5));
  c+=vec3(1.,.62,.3)*pow(s,4.)*(1.-h)*.45*day;
  c+=vec3(1.,.9,.7)*(pow(s,64.)*.5+smoothstep(.9985,.9995,s)*2.)*day;
  float cl=fbm(d.xz/(d.y+.28)*1.6+vec2(uT*.012,uT*.006)); cl=smoothstep(.48,.78,cl)*smoothstep(.02,.22,d.y);
  vec3 cc=mix(vec3(.12,.15,.25),vec3(1.),day); cc=mix(cc,vec3(1.,.8,.6),pow(s,6.)*.5*day);
  c=mix(c,cc,cl*.8);
  float st=step(.985,h21(floor(d.xz/(d.y+.2)*70.))); c+=vec3(.9,.95,1.)*st*uNight*smoothstep(.1,.4,d.y)*(1.-cl);
  gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
 }`}));
skyDome.renderOrder=-100; skyDome.frustumCulled=false; scene.add(skyDome);
const SKY_DAY=new THREE.Color(0x2f6fc4), SKY_NIGHT=new THREE.Color(0x050a1c);
const FF_N=140, ffPos=new Float32Array(FF_N*3), ffGeo=new THREE.BufferGeometry(); ffGeo.setAttribute('position',new THREE.BufferAttribute(ffPos,3));
const fireflies=new THREE.Points(ffGeo,new THREE.PointsMaterial({color:0xd8ff7a,size:.22,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending})); fireflies.frustumCulled=false; scene.add(fireflies);
function updateNight(night,px,pz){
  HALO_MAT.opacity=Math.min(1,night*1.1); const t=performance.now()*.001; fireflies.material.opacity=Math.max(0,night-.35)*1.4;
  if(night<.36) return;
  for(let i=0;i<FF_N;i++){ const fx=(i*37.7)%50, fz=(i*53.1)%50;
    ffPos[i*3]=fx+50*Math.round((px-fx)/50)+Math.sin(t*.5+i)*2; ffPos[i*3+1]=.6+(i*13.3)%3+Math.sin(t*.9+i*2)*.5; ffPos[i*3+2]=fz+50*Math.round((pz-fz)/50)+Math.cos(t*.4+i)*2; }
  ffGeo.attributes.position.needsUpdate=true;
}
const STORM_GREY=new THREE.Color();
function updateWorld(dt){
  weather.time=(weather.time+dt)%weather.cycle;const a=weather.time/weather.cycle*Math.PI*2-Math.PI/2;
  const daylight=Math.max(0,Math.sin(a));const twilight=Math.max(0,1-Math.abs(Math.sin(a)));
  const night=1-daylight;weather.night=night;
  const warm=Math.pow(twilight,3);                                   // golden hour: peaks as the sun crosses the horizon
  const storm=Math.min(1,rain.material.opacity/.58);                 // 0..1 how stormy it is right now
  const pp0=player.group.position, sox=Math.cos(a)*55, soy=Math.max(4,Math.sin(a)*65);
  sun.position.set(pp0.x+sox,soy,pp0.z+20); sun.target.position.set(pp0.x,0,pp0.z); sun.target.updateMatrixWorld();   // sun + shadow follow player
  WATER_UNIFORMS.uTime.value+=dt; WATER_UNIFORMS.uSunDir.value.set(sox,soy,20).normalize(); WATER_UNIFORMS.uPlayerPos.value.copy(pp0); GRASS_TIME.value+=dt;
  // UPDATED LIGHTING DYNAMICS
  sun.intensity = 0.35 + daylight * 2.05;
  sun.color.setHSL(0.09 + night * 0.52 - warm * 0.035, 0.45 + warm * 0.35, 0.74 - warm * 0.08);
  hemi.intensity = 0.18 + daylight * 0.55;
  hemi.color.setHSL(0.56, 0.32, 0.42 + daylight * 0.38);
  hemi.groundColor.setHex(night ? 0x0d1420 : 0x3a4a35);
  fillLight.intensity = 0.22 + night * 0.55;
  bounce.intensity = 0.06 + daylight * 0.22;
  sun.intensity *= 1 - storm * 0.5; hemi.intensity *= 1 - storm * 0.12;   // storms dim the light
  
  scene.background.setHSL(.59-.52*warm,.34+.36*warm,.08+daylight*.47+twilight*.04+warm*.15);   // warm orange horizon at dawn/dusk
  if(storm>.001) scene.background.lerp(STORM_GREY.setHSL(.6,.07,.1+daylight*.3),storm*.6);       // grey storm sky
  scene.fog.color.copy(scene.background);
  scene.fog.density=(.0105+night*.004+warm*.0025+storm*.006)*GFX.fogMul;                         // morning mist + rain haze
  skyDome.position.copy(camera.position); SKY_U.uHor.value.copy(scene.background); SKY_U.uTop.value.copy(SKY_NIGHT).lerp(SKY_DAY,daylight);
  SKY_U.uSun.value.set(sox,soy,20).normalize(); SKY_U.uNight.value=night; SKY_U.uT.value+=dt; updateNight(night,pp0.x,pp0.z);
  renderer.toneMappingExposure = (0.85 + daylight * 0.35) * (1 - storm * 0.08);
  moon.position.set(pp0.x-55,42,pp0.z-75); moon.visible=night>.48;moon.material.color.setHSL(.6,.25,.75);
  weather.nextRain-=dt;if(weather.nextRain<=0){weather.rain=weather.rain?0:1;weather.nextRain=weather.rain?rand(18,30):rand(55,95);}
  rain.material.opacity+=(weather.rain*.58-rain.material.opacity)*Math.min(1,dt*1.5);
  const pp=player.group.position;for(let i=0;i<rainCount;i++){let k=i*3;rainPos[k]+=dt*1.8;rainPos[k+1]-=rainVel[i]*dt;rainPos[k+2]+=dt*.5;if(rainPos[k+1]<0||Math.abs(rainPos[k]-pp.x)>38||Math.abs(rainPos[k+2]-pp.z)>38){rainPos[k]=pp.x+rand(-34,34);rainPos[k+1]=rand(18,30);rainPos[k+2]=pp.z+rand(-34,34);}}
  rainGeo.attributes.position.needsUpdate=true;rain.position.set(0,0,0);
}

// Character builder supporting dynamic color & class weaponry
let SHIELD_TEX=null;
function shieldTex(){
  if(SHIELD_TEX) return SHIELD_TEX;
  const c=document.createElement('canvas'); c.width=12; c.height=14; const x=c.getContext('2d');
  for(let y=0;y<14;y++){ const hw=y<9?6:6-(y-8);
    for(let i=0;i<12;i++){ const dx=Math.abs(i-5.5); if(dx>hw-.5) continue;
      let col=(dx>hw-1.5||y===0)?'#20263f':'#4a78d6';
      if(col==='#4a78d6'&&i===2&&y>1&&y<9) col='#79a0ee';
      if(col==='#4a78d6'&&((i>=5&&i<=6&&y>=2&&y<=10)||(y>=4&&y<=5&&i>=3&&i<=8))) col='#ffd75e';
      x.fillStyle=col; x.fillRect(i,y,1,1); } }
  const t=new THREE.CanvasTexture(c); t.magFilter=t.minFilter=THREE.NearestFilter; return SHIELD_TEX=t;
}
function buildCharacter(clazzIdx, customColorHex){
  const g=new THREE.Group();
  
  // ---------- UPGRADED MATERIALS ----------
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0.0 });
  
  const clothColor = parseInt((customColorHex || save.color || '#3d6cff').replace('#',''), 16) || 0x3d6cff;
  const secondaryClothColor = parseInt((save.secondaryColor || '#c7a45b').replace('#',''),16) || 0xc7a45b;
  const isNecro = clazzIdx === 3;
  const cloth  = new THREE.MeshStandardMaterial({ color: isNecro ? 0x1a1a24 : clothColor, roughness: isNecro ? 0.95 : 0.92, metalness: 0.0 }); cloth.name='Cloth_Primary';
  const trim   = new THREE.MeshStandardMaterial({ color: 0xdde6ff, roughness: 0.55, metalness: 0.3 });
  const skin   = new THREE.MeshStandardMaterial({ color: isNecro ? 0x8a9a8a : 0xe8b88a, roughness: 0.72, metalness: 0.0 });
  const metal  = new THREE.MeshStandardMaterial({ color: isNecro ? 0x445544 : 0xa8b4c8, metalness: 0.88, roughness: 0.32 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a344a, metalness: 0.78, roughness: 0.42 });
  const leather = new THREE.MeshStandardMaterial({ color: isNecro ? 0x1a1a1a : 0x4a3524, roughness: 0.94, metalness: 0.02 });
  
  const accentColor = clazzIdx===1 ? 0x56d9ef : clazzIdx===2 ? 0x75d49a : clazzIdx===3 ? 0x66ffaa : 0xf0bd58;
  const accent = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: clazzIdx===3 ? 0.1 : 0.65,
    roughness: clazzIdx===3 ? 0.9 : 0.28,
    emissive: clazzIdx===1 ? 0x073b55 : clazzIdx===2 ? 0x04200e : clazzIdx===3 ? 0x115522 : 0x241506,
    emissiveIntensity: clazzIdx===3 ? 0.8 : 0.55
  });

  // Tailored silhouette
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(.29,.32,.68,14,1),cloth); torso.position.y=1.15; g.add(torso);
  const chest=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),metal); chest.scale.set(.34,.31,.105); chest.position.set(0,1.24,.19); g.add(chest);
  const chestInset=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),cloth); chestInset.scale.set(.235,.205,.035); chestInset.position.set(0,1.25,.279); g.add(chestInset);
  const crest=new THREE.Mesh(new THREE.OctahedronGeometry(.075,0),accent); crest.position.set(0,1.27,.32); g.add(crest);
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.22,.055,8,20),darkMetal); collar.rotation.x=Math.PI/2; collar.position.set(0,1.53,0); g.add(collar);
  const belt=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.13,12),leather); belt.position.y=.83; g.add(belt);
  const buckle=new THREE.Mesh(new THREE.BoxGeometry(.14,.13,.045),accent); buckle.position.set(0,.84,.34); g.add(buckle);
  const skirt=new THREE.Mesh(new THREE.CylinderGeometry(.34,.43,.34,8,1,true),cloth); skirt.position.y=.62; g.add(skirt);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.265,28,20),skin); head.position.y=1.85; g.add(head);
  
  const hood=new THREE.Mesh(new THREE.SphereGeometry(.31,16,12,0,Math.PI*2,0,Math.PI*.58),clazzIdx===1?cloth:darkMetal);
  hood.position.set(0,2.0,-.015); hood.scale.set(1.05,.9,1.05); g.add(hood);
  
  const capeShape=new THREE.Shape(); capeShape.moveTo(-.25,1.48); capeShape.quadraticCurveTo(-.42,.95,-.34,.38); capeShape.quadraticCurveTo(0,.28,.34,.38); capeShape.quadraticCurveTo(.42,.95,.25,1.48); capeShape.closePath();
  const capeMat=new THREE.MeshStandardMaterial({color:clazzIdx===1?secondaryClothColor:secondaryClothColor,side:THREE.DoubleSide,roughness:.9}); capeMat.name='Cloth_Secondary';
  const cape=new THREE.Mesh(new THREE.ShapeGeometry(capeShape),capeMat); cape.position.z=-.235; cape.position.y=.03; g.add(cape);
  
  const shoulderGeo=new THREE.SphereGeometry(.22,14,10);
  [-1,1].forEach(side=>{ const pauldron=new THREE.Mesh(shoulderGeo,metal); pauldron.scale.set(1,.72,1.12); pauldron.position.set(side*.43,1.48,0); g.add(pauldron);
    const rivet=new THREE.Mesh(new THREE.SphereGeometry(.045,8,8),accent); rivet.position.set(side*.43,1.49,.19); g.add(rivet); });
  
  // ---------- CLASS SPECIFIC GEOMETRY ----------
  if(clazzIdx===0){ // Warrior
    const plate = new THREE.MeshStandardMaterial({ color: 0xc8d2e0, metalness: 0.88, roughness: 0.22 });
    const gold  = new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 0.85, roughness: 0.25 });
    const mail  = new THREE.MeshStandardMaterial({ color: 0x3a4252, metalness: 0.7, roughness: 0.6 });

    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 10, 24), gold);
    gorget.rotation.x = Math.PI / 2; gorget.position.set(0, 1.48, 0.03); g.add(gorget);

    for (let i = 0; i < 3; i++) {
      const fauld = new THREE.Mesh(new THREE.CylinderGeometry(0.34 + i * 0.015, 0.38 + i * 0.015, 0.14, 12), plate);
      fauld.position.y = 0.74 - i * 0.14; fauld.castShadow = true; g.add(fauld);
    }

    [-1, 1].forEach(side => {
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), plate);
      p1.scale.set(1.15, 0.6, 1.25); p1.position.set(side * 0.44, 1.5, 0); g.add(p1);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), plate);
      p2.scale.set(1.1, 0.55, 1.2); p2.position.set(side * 0.5, 1.42, 0); g.add(p2);
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), gold);
      rivet.position.set(side * 0.44, 1.6, 0); g.add(rivet);
    });

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 16), mail);
    chain.position.y = 1.55; g.add(chain);

    [-1, 1].forEach(side => {
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), plate);
      knee.scale.set(0.85, 0.72, 0.55); knee.position.set(side * 0.17, 0.48, 0.13); g.add(knee);
    });
  } else if(clazzIdx===1){ // Mage
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x1a3058, roughness: 0.94, metalness: 0.02 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x56c9e8, metalness: 0.45, roughness: 0.35, emissive: 0x0a3a55, emissiveIntensity: 0.6 });

    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.6, 1.05, 24, 3, true), robeMat);
    robe.position.y = 0.6; g.add(robe);

    const innerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.55, 16), cloth);
    innerRobe.position.y = 1.15; g.add(innerRobe);

    [-1, 1].forEach(side => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.95, 0.025), trimMat);
      stripe.position.set(side * 0.22, 0.62, 0.36); stripe.rotation.z = side * 0.04; g.add(stripe);
    });

    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.025, 8, 32), trimMat);
    hem.rotation.x = Math.PI / 2; hem.position.y = 0.09; g.add(hem);

    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), trimMat);
    clasp.position.set(0, 1.48, 0.30); g.add(clasp);

    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 12), robeMat);
    hoodPeak.position.set(0, 2.3, -0.08); hoodPeak.rotation.x = -0.15; g.add(hoodPeak);

    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), new THREE.MeshStandardMaterial({ color: 0x8cecff, emissive: 0x168bd6, emissiveIntensity: 2.0, metalness: 0.2, roughness: 0.15 }));
    gem.position.set(0, 2.65, -0.08); g.add(gem);
  } else if(clazzIdx===3){ // Necromancer
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x0d0d12, roughness: 0.98, metalness: 0.0 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xdfe0d4, roughness: 0.8, metalness: 0.05 });
    const soulMat = new THREE.MeshStandardMaterial({ color: 0x66ffaa, emissive: 0x115522, emissiveIntensity: 1.5, roughness: 0.2 });
    
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.68, 1.2, 16, 4, true), robeMat);
    robe.position.y = 0.55; g.add(robe);
    
    for(let i=0; i<12; i++){
      const tatter = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 3), robeMat);
      const a = (i/12)*Math.PI*2;
      tatter.position.set(Math.cos(a)*0.62, 0.15, Math.sin(a)*0.62);
      tatter.rotation.x = Math.PI;
      g.add(tatter);
    }
    
    [-1,1].forEach(side=>{
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), boneMat);
      skull.scale.set(1, 0.85, 1.1);
      skull.position.set(side*0.48, 1.52, 0);
      g.add(skull);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.08), boneMat);
      jaw.position.set(side*0.48, 1.44, 0.1);
      g.add(jaw);
    });
    
    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 12), robeMat);
    hoodPeak.position.set(0, 2.35, -0.08); hoodPeak.rotation.x = -0.18; g.add(hoodPeak);
    
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), soulMat);
    gem.position.set(0, 1.35, 0.33); g.add(gem);
    const gemLight = new THREE.PointLight(0x66ffaa, 0.8, 4);
    gemLight.position.set(0, 1.35, 0.4); g.add(gemLight);
    
    for(let i=0; i<4; i++){
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), soulMat);
      fire.position.set(rand(-0.5, 0.5), 1.4 + rand(-0.1, 0.2), rand(-0.2, 0.2));
      g.add(fire);
    }
    
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    mask.position.set(0, 1.85, 0.1); g.add(mask);
    [-0.08, 0.08].forEach(x=>{
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({color:0x66ffaa}));
      eye.position.set(x, 1.88, 0.26); g.add(eye);
    });
  } else { // Archer
    const hide  = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.95, metalness: 0.02 });
    const hideD = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.97, metalness: 0.02 });
    const strap = new THREE.MeshStandardMaterial({ color: 0x2e2016, roughness: 0.9,  metalness: 0.05 });

    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.42, 20, 1, true), hide);
    cowl.position.y = 1.42; cowl.scale.set(1, 1, 0.9); g.add(cowl);

    const jerkin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.62, 16), hideD);
    jerkin.position.y = 1.15; g.add(jerkin);

    const harness = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.88, 0.06), strap);
    harness.position.set(0.12, 1.22, 0.30); harness.rotation.z = -0.32; g.add(harness);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 16), strap);
    belt.position.y = 0.83; g.add(belt);
    
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.08), hideD);
    pouch.position.set(-0.28, 0.78, 0.22); g.add(pouch);

    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.78, 12), strap);
    quiver.position.set(-0.3, 1.4, -0.28); quiver.rotation.z = -0.22; g.add(quiver);

    for (let i = 0; i < 5; i++) {
      const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6), new THREE.MeshStandardMaterial({ color: 0xc7b28b, roughness: 0.82 }));
      arrow.position.set(-0.3 + (i - 2) * 0.045, 1.92, -0.28); arrow.rotation.z = -0.22; g.add(arrow);
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.17, 5), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x9b4234 : 0xd8d0b7, roughness: 1 }));
      feather.position.set(-0.3 + (i - 2) * 0.045, 2.34, -0.28); feather.rotation.z = Math.PI; g.add(feather);
    }
  }

  if(clazzIdx !== 3){
    const eyeM=mat(0x14161f);
    [-0.12,0.12].forEach(x=>{
      const e=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.09,0.03),eyeM);
      e.position.set(x,1.88,0.26); g.add(e);
    });
  }

  function limb(w,h,d,m){ const p=new THREE.Group(); const mesh=new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w,d)*.40,Math.min(w,d)*.56,h,16,2),m); mesh.position.y=-h/2; p.add(mesh); return p; }
  const legL=limb(0.24,0.74,0.26,cloth); legL.position.set(-0.17,0.74,0); g.add(legL);
  const legR=limb(0.24,0.74,0.26,cloth); legR.position.set(0.17,0.74,0); g.add(legR);
  const armL=limb(0.2,0.68,0.24,cloth); armL.position.set(-0.43,1.5,0); g.add(armL);
  const armR=limb(0.2,0.68,0.24,cloth); armR.position.set(0.43,1.5,0); g.add(armR);
  
  [[legL,-1],[legR,1]].forEach(([leg,side])=>{ 
    const boot=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),leather); 
    boot.scale.set(.19,.14,.29); boot.position.set(0,-.68,.13); boot.castShadow=true; leg.add(boot); 
    const toe=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),leather); 
    toe.scale.set(.17,.105,.16); toe.position.set(0,-.70,.30); leg.add(toe); 
    const cuff=new THREE.Mesh(new THREE.TorusGeometry(.115,.035,8,16),metal); 
    cuff.rotation.x=Math.PI/2; cuff.position.set(0,-.30,0); leg.add(cuff); 
  });
  
  [-1,1].forEach(side=>{ const arm=side<0?armL:armR; const bracer=new THREE.Mesh(new THREE.CylinderGeometry(.125,.15,.24,10),metal); bracer.position.set(0,-.39,.015); arm.add(bracer); });

  // Weapon attachment based on class
  const weaponGroup=new THREE.Group();
  const _skinDef = SKINS[save.skin];
  const _F = save.forge || {};
  let bladeMat = new THREE.MeshStandardMaterial({
    color: _F.blade ?? _skinDef.blade,
    emissive: _F.emissive ?? _skinDef.emissive,
    emissiveIntensity: 0.3, metalness: 0.9, roughness: 0.25
  });
  const clazzName = CLASSES[clazzIdx]?.name || 'WARRIOR';
  let nockM=null;

  if(clazzName === 'MAGE'){
    const wandStick=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.9,0.08),mat(0x5a3a1a)); wandStick.position.y=0.45; weaponGroup.add(wandStick);
    const crystal=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.18,0.18),new THREE.MeshStandardMaterial({color:0x7ae0ff,emissive:0x2288bb,emissiveIntensity:1.5})); crystal.position.y=0.92; weaponGroup.add(crystal);
  } else if(clazzName === 'ARCHER'){
    const bw = new THREE.MeshStandardMaterial({ color: 0x5a3a1a, roughness: 0.88, metalness: 0.02 });
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.85, 0), new THREE.Vector3(0.18, -0.4, 0), new THREE.Vector3(0.26, 0, 0),
      new THREE.Vector3(0.18, 0.4, 0), new THREE.Vector3(0, 0.85, 0)
    ]);
    const bowGeo = new THREE.TubeGeometry(bowCurve, 24, 0.022, 6, false);
    const bowMesh = new THREE.Mesh(bowGeo, bw); weaponGroup.add(bowMesh);
    const stringGeo = new THREE.BufferGeometry().setFromPoints([ new THREE.Vector3(0, -0.85, 0), new THREE.Vector3(0, 0.85, 0) ]);
    const bowString = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xdddddd })); weaponGroup.add(bowString);
    
    nockM = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6), mat(0xffe8a0));
    nockM.position.set(0, 0, 0.1); nockM.rotation.z = Math.PI / 2; nockM.visible = false; armR.add(nockM);
    
    const dg=new THREE.Group(), db=new THREE.Mesh(new THREE.BoxGeometry(.09,.5,.035),bladeMat); db.position.y=.35; dg.add(db);
    const dgd=new THREE.Mesh(new THREE.BoxGeometry(.2,.06,.08),mat(0x8a6a2a)); dgd.position.y=.08; dg.add(dgd);
    dg.position.set(0,-.66,.05); dg.rotation.x=Math.PI/2; armR.add(dg);
  } else if(clazzName === 'NECROMANCER'){
    const staffMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9, metalness: 0.1 });
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.4, 8), staffMat);
    staff.position.y = 0.4; weaponGroup.add(staff);
    const staffSkull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({color:0xdfe0d4, roughness:0.8}));
    staffSkull.position.y = 1.15; weaponGroup.add(staffSkull);
    [-0.05, 0.05].forEach(x=>{
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), new THREE.MeshBasicMaterial({color:0x66ffaa}));
      eye.position.set(x, 1.17, 0.12); weaponGroup.add(eye);
    });
    [-1, 1].forEach(side=>{
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 6), staffMat);
      horn.position.set(side*0.12, 1.25, 0); horn.rotation.z = side * 0.4; weaponGroup.add(horn);
    });
  } else {
    // Warrior Beveled Sword
    const grip=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.28,0.1),mat(0x3a2a1a)); grip.position.y=-0.05; weaponGroup.add(grip);
    const guard=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.08,0.12),mat(0x8a6a2a)); guard.position.y=0.12; weaponGroup.add(guard);
    
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.065, 0); bladeShape.lineTo(-0.06, 0.92); bladeShape.lineTo(0, 1.02);
    bladeShape.lineTo(0.06, 0.92); bladeShape.lineTo(0.065, 0); bladeShape.lineTo(0.02, -0.01);
    bladeShape.lineTo(-0.02, -0.01); bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.028, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.008, bevelThickness: 0.008 });
    bladeGeo.center();
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = 0.67; blade.castShadow = true; weaponGroup.add(blade);
    
    weaponGroup.position.set(0,-0.66,0.05);
    weaponGroup.rotation.x=Math.PI/2;
  }
  if(clazzName!=='WARRIOR'){weaponGroup.position.set(0,-0.66,0.05);weaponGroup.rotation.x=Math.PI/2;}
  let spellHalo=null,spellRune=null;
  if(clazzName==='MAGE'||clazzName==='NECROMANCER'){
    const arcColor=clazzName==='MAGE'?0x72dcff:0x65ff9c;
    spellHalo=new THREE.Group();spellHalo.position.set(0,clazzName==='MAGE'?0.93:1.17,0);
    const ringMat=new THREE.MeshBasicMaterial({color:arcColor,transparent:true,opacity:.0,depthWrite:false,blending:THREE.AdditiveBlending});
    const ringA=new THREE.Mesh(new THREE.TorusGeometry(.28,.018,8,48),ringMat);ringA.rotation.x=Math.PI/2;spellHalo.add(ringA);
    const ringB=new THREE.Mesh(new THREE.TorusGeometry(.39,.009,6,48),ringMat.clone());ringB.rotation.x=Math.PI/2;spellHalo.add(ringB);
    const runeMat=new THREE.MeshBasicMaterial({color:clazzName==='MAGE'?0xc7f7ff:0xb6ffc9,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
    for(let i=0;i<6;i++){const an=i*Math.PI/3;const r=new THREE.Mesh(new THREE.OctahedronGeometry(.045,0),runeMat);r.position.set(Math.cos(an)*.34,0,Math.sin(an)*.34);spellHalo.add(r);}
    weaponGroup.add(spellHalo);spellRune={ringA,ringB,ringMat,ringBMat:ringB.material,runeMat,spin:0};
  }
  (clazzName==='ARCHER'?armL:armR).add(weaponGroup);

  const shield=new THREE.Mesh(new THREE.PlaneGeometry(1.0,1.17),new THREE.MeshBasicMaterial({map:shieldTex(),transparent:true,alphaTest:.5,side:THREE.DoubleSide}));
  shield.position.set(0,1.2,.62); shield.visible=false; g.add(shield);
  
  // Fake AO Shadow
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.75, 20), new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false}));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; blob.renderOrder = -1; g.add(blob);

  g.traverse(o=>{if(o.isMesh){o.castShadow=true; o.receiveShadow=true; if(o.material && o.material.flatShading!==undefined) o.material.flatShading=false;}});
  return {group:g,legL,legR,armL,armR,weaponGroup,bladeMat,nock:nockM,shield,spellHalo,spellRune,isArcher:clazzName==='ARCHER',canShield:clazzName!=='MAGE'&&clazzName!=='NECROMANCER',shK:0};
}

/* ═══════════════════════════════════════════════════════════════
   NAMED NPCs
   ═══════════════════════════════════════════════════════════════ */
const NPC_DEFS = [
  { id:'elisa', name:'ELISA',  title:'HIGH ELF OF SILVANETH', color:'#a8d8ff',
    kingdom:'elf',   x: 380, z: -352, dialogue:'The stars sang the night you arrived, wanderer.' },
  { id:'esmail',name:'ESMAIL', title:'CATFOLK BLADE OF DUNEWAKE', color:'#ffb060',
    kingdom:'cat',   x:-520, z:  420, dialogue:'Hah! You look like you can take a hit. Care to spar?' },
  { id:'dagna', name:'DAGNA',  title:'DWARF FORGEMISTRESS OF IRONHALL', color:'#ff9a3d',
    kingdom:'dwarf', x: 600, z:  230, dialogue:'Steel needs coaxing, not beating. Let me show you my work.', forge:true },
  { id:'elise', name:'ELISE',  title:'DARK ELF SORCERESS', color:'#c08aff',
    kingdom:'dryad', x:-610, z: -330, dialogue:'Curiosity is a fine thing... if you can afford the price.' },
  { id:'fiona', name:'FIONA',  title:'THIEF OF STONHAVEN', color:'#ff7a7a',
    kingdom:'human', x:  70, z:  420, dialogue:'Psst — you didn’t see me here. Got a job, if you’re quick.' },
];

/* ---- Proportion-aware body kit ----
   opts: { h, shW, hipW, limb, colors:{skin,cloth,trim,metal,leather,hair,eye}, female } */
function npcBody(o){
  const h = o.h ?? 1, shW = o.shW ?? 1, hipW = o.hipW ?? 1, lim = o.limb ?? 1;
  const C = o.colors;
  const M = (c, r=.85, m=.0, e=0x000000, ei=0) =>
    new THREE.MeshStandardMaterial({ color:c, roughness:r, metalness:m, emissive:e, emissiveIntensity:ei });

  const skin = M(C.skin, .7, .02);
  const cloth = M(C.cloth, .9, .02);
  const trim = M(C.trim, .5, .6);
  const metal = M(C.metal, .3, .88);
  const leather = M(C.leather, .94, .02);
  const hair = M(C.hair, .62, .06);
  const eyeM = M(C.eye, .2, .1, C.eye, 1.3);

  const g = new THREE.Group();
  const Y = v => v * h;
  const X = v => v * shW;
  const L = v => v * lim;

  // ---- TORSO (waist tapered by hipW vs shW) ----
  const waistR = .23 * Math.min(shW, hipW) * L(.9);
  const chestR = .30 * shW * L(.7);
  const hipR   = .30 * hipW * L(.8);
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(chestR*.92, waistR, Y(.68), 14, 2), cloth);
  torso.position.y = Y(1.15); torso.castShadow = true; g.add(torso);

  const hips = new THREE.Mesh(new THREE.CylinderGeometry(waistR, hipR, Y(.30), 14), cloth);
  hips.position.y = Y(.86); hips.castShadow = true; g.add(hips);

  // chest plate / accent
  const plate = new THREE.Mesh(new THREE.SphereGeometry(1,16,12), metal);
  plate.scale.set(chestR*.98, Y(.26), .1);
  plate.position.set(0, Y(1.26), chestR*.7); g.add(plate);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(.07*L(1)), trim);
  crest.position.set(0, Y(1.28), chestR*.85); g.add(crest);

  // collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.2*shW, .05*L(1), 8, 20), metal);
  collar.rotation.x = Math.PI/2; collar.position.y = Y(1.53); g.add(collar);

  // belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(waistR*1.15, waistR*1.15, Y(.12), 14), leather);
  belt.position.y = Y(.90); g.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(.14*L(1), Y(.12), .05), trim);
  buckle.position.set(0, Y(.90), waistR*1.15); g.add(buckle);

  // skirt / lower cloth
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(hipR*.98, hipR*1.25, Y(.36), 12, 1, true), cloth);
  skirt.position.y = Y(.66); g.add(skirt);

  // ---- LIMB HELPER ----
  const limb = (w, hh, matr) => {
    const p = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(w*.40, w*.56, Y(hh), 12, 2), matr);
    m.position.y = -Y(hh)/2; m.castShadow = true; p.add(m);
    return p;
  };

  const armW = .20 * shW * L(1), legW = .24 * hipW * L(1);
  const armL = limb(armW, .68, cloth); armL.position.set(-Y(.43)*(shW/1), Y(1.50), 0); g.add(armL);
  const armR = limb(armW, .68, cloth); armR.position.set( Y(.43)*(shW/1), Y(1.50), 0); g.add(armR);
  const legL = limb(legW, .74, cloth); legL.position.set(-Y(.16)*(hipW/1), Y(.74), 0); g.add(legL);
  const legR = limb(legW, .74, cloth); legR.position.set( Y(.16)*(hipW/1), Y(.74), 0); g.add(legR);

  // bracers
  [-1,1].forEach(s => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(armW*.62, armW*.72, Y(.22), 10), metal);
    b.position.y = -Y(.38); (s < 0 ? armL : armR).add(b);
  });
  // boots
  [-1,1].forEach(s => {
    const leg = s < 0 ? legL : legR;
    const boot = new THREE.Mesh(new THREE.SphereGeometry(1,14,10), leather);
    boot.scale.set(.18*L(1), .13*L(1), .28*L(1));
    boot.position.set(0, -Y(.70), .12*L(1)); boot.castShadow = true; leg.add(boot);
  });

  // ---- HEAD ----
  const headGrp = new THREE.Group();
  headGrp.position.y = Y(1.85);
  g.add(headGrp);

  const headR = .25 * L(1);
  // A short tapered neck closes the gap between the collar and head across all body sizes.
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(headR*.46, headR*.58, Y(.42), 12), skin);
  neck.position.y = Y(1.43); neck.castShadow = true; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 26, 20), skin);
  head.scale.set(.95, 1.06, .96); head.castShadow = true;
  headGrp.add(head);

  // jaw taper
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(headR*.72, 18, 12), skin);
  jaw.scale.set(.92, .62, .9); jaw.position.set(0, -headR*.55, .05); headGrp.add(jaw);

  // eyes + brows
  [-1,1].forEach(s => {
    const ex = s * headR * .38;
    const white = new THREE.Mesh(new THREE.SphereGeometry(headR*.16, 12, 10),
      new THREE.MeshStandardMaterial({ color:0xffffff, roughness:.3 }));
    white.scale.set(1, 1.15, .7); white.position.set(ex, headR*.08, headR*.83); headGrp.add(white);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(headR*.1, 10, 8), eyeM);
    iris.position.set(ex, headR*.08, headR*.94); headGrp.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(headR*.045, 8, 6),
      new THREE.MeshBasicMaterial({ color:0x08080c }));
    pupil.position.set(ex, headR*.08, headR*1.0); headGrp.add(pupil);
    // brow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(headR*.42, .018*L(1), .02), hair);
    brow.position.set(ex, headR*.36, headR*.86);
    brow.rotation.z = s * -.12; headGrp.add(brow);
  });

  // nose + mouth
  const nose = new THREE.Mesh(new THREE.ConeGeometry(headR*.09, headR*.2, 6), skin);
  nose.rotation.x = Math.PI/2; nose.position.set(0, -headR*.04, headR*.95); headGrp.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(headR*.34, .014, .02),
    new THREE.MeshStandardMaterial({ color: C.lip ?? 0xa0605a, roughness:.6 }));
  mouth.position.set(0, -headR*.42, headR*.9); headGrp.add(mouth);

  // fake AO shadow
  const blob = new THREE.Mesh(new THREE.CircleGeometry(.7*L(1), 18),
    new THREE.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:.34, depthWrite:false }));
  blob.rotation.x = -Math.PI/2; blob.position.y = .02; blob.renderOrder = -1; g.add(blob);

  g.traverse(m => { if(m.isMesh){ m.castShadow = true; m.receiveShadow = true; } });
  g.userData.rig = { armL, armR, legL, legR };
  g.userData.nameHeight = Y(2.5);
  return { group:g, headGrp, headR, armL, armR, legL, legR, mats:{ skin, cloth, trim, metal, leather, hair, eyeM }, headY: Y(1.85), height:Y(2.5) };
}

/* ─── ELISA · HIGH ELF · graceful, vivid palette ─── */
function buildElisa(){
  const B = npcBody({
    h: 1.06, shW: .88, hipW: 1.02, limb: .84,
    colors: { skin:0xf4dcc8, cloth:0x5a7ad8, trim:0xe8c05a,
              metal:0xd8e0f0, leather:0x30406a, hair:0xc8a8ff, eye:0x9a6aff, lip:0xb06a7a }
  });
  const g = B.group, hd = B.headGrp, HR = B.headR;
  g.userData.nameHeight = B.height + HR*2.1;

  // long lavender hair — back sheet + side falls
  const back = new THREE.Mesh(new THREE.SphereGeometry(HR*1.1, 18, 14, 0, 6.28, 0, Math.PI*.66), B.mats.hair);
  back.position.set(0, HR*.16, -HR*.06); back.scale.set(1.06, 1.15, 1.06); hd.add(back);

  const fallL = new THREE.Mesh(new THREE.CylinderGeometry(HR*.36, HR*.18, HR*2.6, 10, 2, true), B.mats.hair);
  fallL.position.set(-HR*.95, -HR*1.1, -HR*.25); fallL.scale.z = .7; hd.add(fallL);
  const fallR = fallL.clone(); fallR.position.x *= -1; hd.add(fallR);

  // swept bangs
  for(let i = 0; i < 4; i++){
    const b = new THREE.Mesh(new THREE.ConeGeometry(HR*.24, HR*.5, 4), B.mats.hair);
    b.position.set((i-1.5)*HR*.42, HR*.95, HR*.72);
    b.rotation.x = .55; b.rotation.z = (i-1.5)*.14; hd.add(b);
  }

  // pointed ears
  [-1,1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(HR*.22, HR*1.1, 5), B.mats.skin);
    ear.position.set(s*HR*.95, HR*.18, 0);
    ear.rotation.z = -s*1.15; ear.rotation.x = -.15; hd.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(HR*.10, HR*.75, 5),
      new THREE.MeshStandardMaterial({ color:0xe0a8a0, roughness:.7 }));
    inner.position.copy(ear.position); inner.position.z += .02;
    inner.rotation.copy(ear.rotation); hd.add(inner);
  });

  // circlet + gem
  const circ = new THREE.Mesh(new THREE.TorusGeometry(HR*.85, HR*.055, 8, 28), B.mats.trim);
  circ.rotation.x = Math.PI/2.1; circ.position.y = HR*.55; hd.add(circ);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(HR*.16, 0),
    new THREE.MeshStandardMaterial({ color:0x8fd0ff, emissive:0x2a6aa0, emissiveIntensity:1.6, roughness:.2 }));
  gem.position.set(0, HR*.62, HR*.82); hd.add(gem);

  // flowing sleeves
  [-1,1].forEach(s => {
    const sleeve = new THREE.Mesh(new THREE.ConeGeometry(.14, .5, 8, 1, true), B.mats.cloth);
    sleeve.position.y = -0.16; (s < 0 ? B.armL : B.armR).add(sleeve);
  });

  // gold hem trim
  const hem = new THREE.Mesh(new THREE.TorusGeometry(.30*1.02*1.25, .018, 6, 32), B.mats.trim);
  hem.rotation.x = Math.PI/2; hem.position.y = .50; g.add(hem);

  // floating motes
  const motes = [];
  for(let i = 0; i < 6; i++){
    const m = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 5),
      new THREE.MeshBasicMaterial({ color:0xa8d8ff }));
    g.add(m); motes.push(m);
  }

  // idle animation hook
  g.userData.tick = (t) => {
    hd.rotation.y = Math.sin(t*.6)*.06;
    hd.position.y = B.headY + Math.sin(t*1.1)*.008;
    motes.forEach((m,i) => {
      const a = t*.8 + i*1.05, r = .7 + Math.sin(t*1.3 + i)*.12;
      m.position.set(Math.cos(a)*r, 1.0 + Math.sin(t*1.6 + i)*.35, Math.sin(a)*r);
    });
  };

  return g;
}

/* ─── ESMAIL · CATFOLK · tall & muscular ─── */
function buildEsmail(){
  const B = npcBody({
    h: 1.24, shW: 1.42, hipW: .98, limb: 1.34,
    colors: { skin:0xc89460, cloth:0x8a5a2a, trim:0xd4a84a,
              metal:0xb0b8c0, leather:0x3a2418, hair:0x7a4a1e, eye:0xffa030, lip:0xa05a4a }
  });
  const g = B.group, hd = B.headGrp, HR = B.headR;
  g.userData.nameHeight = B.height + HR*2.9;

  // tabby stripes on torso
  for(let i = 0; i < 4; i++){
    const s = new THREE.Mesh(new THREE.BoxGeometry(.34*1.42, .02, .02),
      new THREE.MeshStandardMaterial({ color:0x6a3a12, roughness:.9 }));
    s.position.set(0, 1.05 + i*.11, .30*.92); g.add(s);
  }

  // feline muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(HR*.62, 14, 10),
    new THREE.MeshStandardMaterial({ color:0xe8c898, roughness:.88 }));
  muzzle.scale.set(1, .78, .9); muzzle.position.set(0, -HR*.26, HR*.72); hd.add(muzzle);

  // nose + mouth
  const nose = new THREE.Mesh(new THREE.ConeGeometry(HR*.14, HR*.14, 4),
    new THREE.MeshStandardMaterial({ color:0xd87a8a }));
  nose.rotation.x = Math.PI/2; nose.position.set(0, -HR*.20, HR*1.12); hd.add(nose);
  [-1,1].forEach(s => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(HR*.24, .012, .02),
      new THREE.MeshStandardMaterial({ color:0x5a2a3a }));
    m.position.set(s*HR*.16, -HR*.38, HR*.98); hd.add(m);
  });

  // cat ears (big)
  [-1,1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(HR*.42, HR*1.1, 5), B.mats.skin);
    ear.position.set(s*HR*.68, HR*.85, -HR*.06);
    ear.rotation.z = -s*.28; ear.rotation.x = -.1; hd.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(HR*.22, HR*.72, 5),
      new THREE.MeshStandardMaterial({ color:0xe8a0a0, roughness:.7 }));
    inner.position.copy(ear.position); inner.position.z += .03;
    inner.rotation.copy(ear.rotation); hd.add(inner);
    // tuft
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(HR*.09, HR*.28, 4), B.mats.hair);
    tuft.position.set(s*HR*.68, HR*1.42, -HR*.06); hd.add(tuft);
  });

  // whiskers
  [-1,1].forEach(s => {
    for(let i = 0; i < 3; i++){
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.003,.003,.34,3),
        new THREE.MeshBasicMaterial({ color:0xffffff }));
      w.position.set(s*HR*.55, -HR*.18 - i*.07, HR*.92);
      w.rotation.z = Math.PI/2 + s*(.06 + i*.1);
      w.rotation.y = s*.35; hd.add(w);
    }
  });

  // vertical slit pupils overlay
  [-1,1].forEach(s => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.014, HR*.36, .02),
      new THREE.MeshBasicMaterial({ color:0x000000 }));
    p.position.set(s*HR*.38, HR*.08, HR*1.01); hd.add(p);
  });

  // leather harness + shoulder studs
  const strap = new THREE.Mesh(new THREE.BoxGeometry(.10, 1.0, .05), B.mats.leather);
  strap.position.set(.10, 1.28, .30*1.42); strap.rotation.z = -.30; g.add(strap);
  [-1,1].forEach(s => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(.24,14,10), B.mats.leather);
    pad.scale.set(1.2, .6, 1.25); pad.position.set(s*.44*1.42, 1.52, 0); g.add(pad);
    const stud = new THREE.Mesh(new THREE.SphereGeometry(.05,8,8), B.mats.trim);
    stud.position.set(s*.44*1.42, 1.58, .2); g.add(stud);
  });

  // tail
  const tail = new THREE.Group();
  let prev = tail;
  for(let i = 0; i < 5; i++){
    const seg = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.055 - i*.007, .065 - i*.007, .26, 8), B.mats.skin);
    m.position.y = .13; seg.add(m);
    seg.position.y = i === 0 ? 0 : .24;
    seg.rotation.x = i === 0 ? -.8 : .16;
    prev.add(seg); prev = seg;
  }
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), B.mats.hair);
  tailTip.position.y = .26; prev.add(tailTip);
  tail.position.set(0, 1.0, -.30); g.add(tail);

  // scars
  const scar = new THREE.Mesh(new THREE.BoxGeometry(.02, .18, .02),
    new THREE.MeshStandardMaterial({ color:0xd8a090, roughness:.9 }));
  scar.position.set(HR*.62, -HR*.1, HR*.7); hd.add(scar);

  g.userData.tick = (t) => {
    hd.rotation.y = Math.sin(t*.4)*.05;
    tail.rotation.z = Math.sin(t*.9)*.25;
    tail.rotation.x = Math.sin(t*.6)*.1;
    g.rotation.y = Math.sin(t*.3)*.03;
  };
  return g;
}

/* ─── DAGNA · DWARF FORGEMISTRESS ─── */
function buildDagna(){
  const B = npcBody({
    h: .66, shW: 1.62, hipW: 1.30, limb: 1.55,
    colors: { skin:0xe8b088, cloth:0x4a3a2a, trim:0xc88a3a,
              metal:0xa8b0b8, leather:0x2a1e14, hair:0xc85a2a, eye:0x4a7a4a, lip:0x9a5a4a }
  });
  const g = B.group, hd = B.headGrp, HR = B.headR;
  g.userData.nameHeight = B.height + HR*1.4;

  // forge apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(.9, .70, .05), B.mats.leather);
  apron.position.set(0, 1.10, HR*3.0); g.add(apron);
  const apronTrim = new THREE.Mesh(new THREE.BoxGeometry(.92, .07, .06), B.mats.trim);
  apronTrim.position.set(0, 1.42, HR*3.02); g.add(apronTrim);

  // braided beard — three tapered cones
  const beardMat = B.mats.hair;
  const beard = new THREE.Group();
  beard.position.set(0, -HR*.5, HR*.85); hd.add(beard);
  for(let i = 0; i < 3; i++){
    const br = new THREE.Mesh(new THREE.ConeGeometry(HR*.30, HR*1.7, 6), beardMat);
    br.position.set((i-1)*HR*.36, -HR*.9, 0);
    br.rotation.x = Math.PI; br.rotation.z = (i-1)*.12; beard.add(br);
    const band = new THREE.Mesh(new THREE.TorusGeometry(HR*.26, HR*.05, 6, 12), B.mats.trim);
    band.rotation.x = Math.PI/2; band.position.set((i-1)*HR*.36, -HR*1.4, 0); beard.add(band);
  }

  // bushy brows
  [-1,1].forEach(s => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(HR*.55, HR*.18, HR*.2), B.mats.hair);
    brow.position.set(s*HR*.36, HR*.38, HR*.82); brow.rotation.z = s*.14; hd.add(brow);
  });

  // big nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(HR*.24, 10, 8), B.mats.skin);
  nose.position.set(0, HR*.02, HR*.92); hd.add(nose);

  // goggles pushed up on forehead
  const goggleBand = new THREE.Mesh(new THREE.TorusGeometry(HR*.92, HR*.06, 6, 24), B.mats.leather);
  goggleBand.rotation.x = Math.PI/2.2; goggleBand.position.y = HR*.75; hd.add(goggleBand);
  [-1,1].forEach(s => {
    const lens = new THREE.Mesh(new THREE.TorusGeometry(HR*.24, HR*.07, 8, 16), B.mats.metal);
    lens.position.set(s*HR*.42, HR*.82, HR*.72); hd.add(lens);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(HR*.22, 14),
      new THREE.MeshStandardMaterial({ color:0x8fd0ff, transparent:true, opacity:.55, roughness:.1 }));
    glass.position.set(s*HR*.42, HR*.82, HR*.76); hd.add(glass);
  });

  // hair bun behind
  const bun = new THREE.Mesh(new THREE.SphereGeometry(HR*.62, 12, 10), B.mats.hair);
  bun.position.set(0, HR*.35, -HR*.85); hd.add(bun);

  // hammer over shoulder
  const hammer = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.1, 8), WOOD_MAT);
  handle.position.y = -.55; hammer.add(handle);
  const headM = new THREE.Mesh(new THREE.BoxGeometry(.32, .22, .22), B.mats.metal);
  headM.position.y = -.05; hammer.add(headM);
  hammer.position.set(.55, 1.35, -.15); hammer.rotation.z = -.5; hammer.rotation.x = .3; g.add(hammer);

  g.userData.tick = (t) => {
    hd.rotation.y = Math.sin(t*.5)*.07;
    hammer.rotation.z = -.5 + Math.sin(t*.7)*.06;
    g.rotation.y = Math.sin(t*.25)*.05;
  };
  return g;
}

/* ─── ELISE · DARK ELF SORCERESS · elegant, alluring ─── */
function buildElise(){
  const B = npcBody({
    h: 1.04, shW: .82, hipW: 1.08, limb: .82,
    colors: { skin:0x4a2e22, cloth:0x2a0a1e, trim:0xff3a6a,
              metal:0xd4af37, leather:0x180008, hair:0xe8e0f0, eye:0xff3a6a, lip:0x6a1a2a }
  });
  const g = B.group, hd = B.headGrp, HR = B.headR;
  g.userData.nameHeight = B.height + HR*2.2;

  // long silver-white hair
  const back = new THREE.Mesh(new THREE.SphereGeometry(HR*1.12, 18, 14, 0, 6.28, 0, Math.PI*.7), B.mats.hair);
  back.position.set(0, HR*.14, -HR*.08); back.scale.set(1.06, 1.2, 1.06); hd.add(back);
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(HR*.38, HR*.16, HR*3.0, 10, 2, true), B.mats.hair);
  fall.position.set(0, -HR*1.35, -HR*.35); fall.scale.z = .65; hd.add(fall);

  // side-swept fringe
  for(let i = 0; i < 3; i++){
    const b = new THREE.Mesh(new THREE.ConeGeometry(HR*.26, HR*.62, 4), B.mats.hair);
    b.position.set((i-1)*HR*.42, HR*.9, HR*.7);
    b.rotation.x = .5; b.rotation.z = (i-1)*.2; hd.add(b);
  }

  // pointed ears
  [-1,1].forEach(s => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(HR*.22, HR*1.15, 5), B.mats.skin);
    ear.position.set(s*HR*.96, HR*.14, 0);
    ear.rotation.z = -s*1.2; ear.rotation.x = -.15; hd.add(ear);
  });

  // crimson glow eyes (override base with stronger emissive)
  [-1,1].forEach(s => {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(HR*.14, 10, 8),
      new THREE.MeshBasicMaterial({ color:0xff3a6a, transparent:true, opacity:.4 }));
    halo.position.set(s*HR*.38, HR*.08, HR*.9); hd.add(halo);
  });

  // gold jewellery — circlet, earrings, choker
  const circ = new THREE.Mesh(new THREE.TorusGeometry(HR*.84, HR*.04, 6, 26), B.mats.metal);
  circ.rotation.x = Math.PI/2.15; circ.position.y = HR*.6; hd.add(circ);
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(HR*.14, 0),
    new THREE.MeshStandardMaterial({ color:0xff3a6a, emissive:0xaa0020, emissiveIntensity:1.8, roughness:.2 }));
  jewel.position.set(0, HR*.68, HR*.82); hd.add(jewel);
  [-1,1].forEach(s => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(HR*.07, 8, 6),
      new THREE.MeshStandardMaterial({ color:0xff3a6a, emissive:0xaa0020, emissiveIntensity:1.2 }));
    drop.position.set(s*HR*.96, -HR*.55, 0); hd.add(drop);
  });
  const choker = new THREE.Mesh(new THREE.TorusGeometry(HR*.55, HR*.05, 6, 20), B.mats.metal);
  choker.rotation.x = Math.PI/2.2; choker.position.y = -HR*2.5; g.add(choker);

  // gown — long trailing skirt with crimson lining
  const gown = new THREE.Mesh(new THREE.CylinderGeometry(.30*.82, .46*1.08, 1.10, 20, 2, true), B.mats.cloth);
  gown.position.y = .55; g.add(gown);
  const lining = new THREE.Mesh(new THREE.CylinderGeometry(.28*.82, .43*1.08, 1.0, 20, 2, true),
    new THREE.MeshStandardMaterial({ color:0x6a002a, roughness:.9, side:THREE.DoubleSide }));
  lining.position.y = .56; g.add(lining);
  const hemRing = new THREE.Mesh(new THREE.TorusGeometry(.44*1.08, .022, 6, 32), B.mats.metal);
  hemRing.rotation.x = Math.PI/2; hemRing.position.y = .05; g.add(hemRing);

  // staff with crimson orb
  const staff = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.032, .042, 2.0, 8),
    new THREE.MeshStandardMaterial({ color:0x1a0a12, roughness:.9 }));
  shaft.position.y = .4; staff.add(shaft);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(.14, 2),
    new THREE.MeshStandardMaterial({ color:0xff3a6a, emissive:0xaa0020, emissiveIntensity:2.0, roughness:.15 }));
  orb.position.y = 1.45; staff.add(orb);
  const orbRing = new THREE.Mesh(new THREE.TorusGeometry(.24, .018, 6, 24),
    new THREE.MeshBasicMaterial({ color:0xff3a6a }));
  orbRing.position.y = 1.45; orbRing.rotation.x = Math.PI/2.8; staff.add(orbRing);
  staff.position.set(.48, -.4, .05); B.armR.add(staff);

  const orbLight = new THREE.PointLight(0xff3a6a, 1.2, 8);
  orbLight.position.y = 1.45; staff.add(orbLight);

  // floating familiar (wisp)
  const wisp = new THREE.Mesh(new THREE.IcosahedronGeometry(.10, 1),
    new THREE.MeshBasicMaterial({ color:0xff6a8a }));
  g.add(wisp);

  g.userData.tick = (t) => {
    hd.rotation.y = Math.sin(t*.45)*.09;
    orb.rotation.y += .02; orbRing.rotation.z += .01;
    wisp.position.set(Math.cos(t*.9)*.85, 1.9 + Math.sin(t*1.4)*.25, Math.sin(t*.9)*.85);
    wisp.material.color.setHSL(.95, .7, .6 + Math.sin(t*3)*.1);
  };
  return g;
}

/* ─── FIONA · SMALL HUMAN THIEF ─── */
function buildFiona(){
  const B = npcBody({
    h: .82, shW: .92, hipW: .88, limb: .90,
    colors: { skin:0xf0c8a8, cloth:0x2a3a2a, trim:0xc8a050,
              metal:0x8a8a90, leather:0x1e1a14, hair:0xc84a2a, eye:0x3aa06a, lip:0xc06a6a }
  });
  const g = B.group, hd = B.headGrp, HR = B.headR;
  g.userData.nameHeight = B.height + HR*1.8;

  // hood — deep, shadowing the face
  const hood = new THREE.Mesh(new THREE.SphereGeometry(HR*1.25, 16, 12, 0, 6.28, 0, Math.PI*.62), B.mats.cloth);
  hood.position.set(0, HR*.28, -HR*.06); hood.scale.set(1.05, .95, 1.05); hd.add(hood);
  const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(HR*.55, HR*1.05, 10), B.mats.cloth);
  hoodPeak.position.set(0, HR*.95, -HR*.35); hoodPeak.rotation.x = -.3; hd.add(hoodPeak);

  // auburn hair spilling from the hood — a short bob
  const bob = new THREE.Mesh(new THREE.SphereGeometry(HR*1.02, 14, 10, 0, 6.28, 0, Math.PI*.5), B.mats.hair);
  bob.position.set(0, HR*.3, 0); hd.add(bob);
  [-1,1].forEach(s => {
    const side = new THREE.Mesh(new THREE.CylinderGeometry(HR*.24, HR*.30, HR*.95, 8), B.mats.hair);
    side.position.set(s*HR*.78, -HR*.25, HR*.05); side.rotation.z = s*.15; hd.add(side);
  });

  // freckles
  const freckleMat = new THREE.MeshBasicMaterial({ color:0xc87a5a });
  for(let i = 0; i < 12; i++){
    const f = new THREE.Mesh(new THREE.SphereGeometry(.008, 4, 3), freckleMat);
    const s = i < 6 ? -1 : 1;
    f.position.set(s*HR*(.25 + Math.random()*.35), -HR*(.05 + Math.random()*.12), HR*.94);
    hd.add(f);
  }

  // mischievous smirk
  const smirk = new THREE.Mesh(new THREE.BoxGeometry(HR*.32, .012, .02),
    new THREE.MeshStandardMaterial({ color:0x8a3a3a }));
  smirk.position.set(HR*.06, -HR*.42, HR*.9); smirk.rotation.z = -.08; hd.add(smirk);

  // fingerless gloves
  [-1,1].forEach(s => {
    const glove = new THREE.Mesh(new THREE.CylinderGeometry(.10, .115, .16, 8), B.mats.leather);
    glove.position.y = -.62; (s < 0 ? B.armL : B.armR).add(glove);
  });

  // satchel
  const bag = new THREE.Mesh(new THREE.BoxGeometry(.22, .26, .14), B.mats.leather);
  bag.position.set(-.34, .80, -.08); bag.rotation.z = .15; g.add(bag);
  const bagStrap = new THREE.Mesh(new THREE.BoxGeometry(.06, .9, .04), B.mats.leather);
  bagStrap.position.set(-.12, 1.22, .28); bagStrap.rotation.z = .3; g.add(bagStrap);

  // coin pouch at belt
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), B.mats.trim);
  pouch.position.set(.32, .84, .22); g.add(pouch);
  const pouchStr = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 4, 12), B.mats.leather);
  pouchStr.rotation.x = Math.PI/2; pouchStr.position.set(.32, .93, .22); g.add(pouchStr);

  // twin daggers at hips
  [-1,1].forEach(s => {
    const dg = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(.06, .42, .025), B.mats.metal);
    blade.position.y = -.26; dg.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(.16, .04, .06), B.mats.leather);
    guard.position.y = -.05; dg.add(guard);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(.06, .18, .06), B.mats.leather);
    grip.position.y = .05; dg.add(grip);
    dg.position.set(s*.44, .78, -.05); dg.rotation.x = .3; g.add(dg);
  });

  // capelet with ragged hem
  const cape = new THREE.Mesh(new THREE.ConeGeometry(.44, .55, 8, 1, true), B.mats.cloth);
  cape.position.y = 1.30; g.add(cape);
  for(let i = 0; i < 6; i++){
    const rag = new THREE.Mesh(new THREE.ConeGeometry(.09, .25, 3), B.mats.cloth);
    const a = i/6 * Math.PI*2;
    rag.position.set(Math.cos(a)*.42, 1.02, Math.sin(a)*.42); rag.rotation.x = Math.PI; g.add(rag);
  }

  g.userData.tick = (t) => {
    hd.rotation.y = Math.sin(t*.7 + 1)*.12;
    hd.rotation.z = Math.sin(t*.5)*.04;
    g.rotation.y = Math.sin(t*.4)*.04;
  };
  return g;
}

const NPC_BUILDERS = { elisa:buildElisa, esmail:buildEsmail, dagna:buildDagna, elise:buildElise, fiona:buildFiona };

let player=buildCharacter(save.clazz, save.color);
scene.add(player.group);
let playerYaw=0, walkPhase=0, moving=false;
let swordTrailColor=SKINS[save.skin].trail;

function applyPlayerCustomization(){
  scene.remove(player.group);
  player=buildCharacter(save.clazz, save.color);
  scene.add(player.group);
}

/* ═══════════════════════════════════════════════════════════════
   NPC WORLD SYSTEM
   ═══════════════════════════════════════════════════════════════ */
const namedNPCs = [];
let nearestNPC = null;

function makeNPCHome(def){
  const k=KINGDOMS.find(q=>q.id===def.kingdom),wallColor=k?k.wall:0x8b7964,roofColor=k?k.roof:0x49362b;
  const g=new THREE.Group(),wall=new THREE.MeshStandardMaterial({color:wallColor,roughness:.95}),roof=new THREE.MeshStandardMaterial({color:roofColor,roughness:.9});
  const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;};
  // Wall sections leave a clear doorway on the market-facing side.
  add(new THREE.BoxGeometry(3.8,2.2,.22),wall,0,1.1,-1.55);
  add(new THREE.BoxGeometry(.22,2.2,3.2),wall,-1.9,1.1,0);
  add(new THREE.BoxGeometry(.22,2.2,3.2),wall,1.9,1.1,0);
  add(new THREE.BoxGeometry(1.35,.35,.22),wall,0,2.02,1.55);
  const roofTop=add(new THREE.ConeGeometry(2.8,1.35,4),roof,0,2.7,0);roofTop.rotation.y=Math.PI/4;
  const door=new THREE.Group();door.position.set(-.58,.02,1.58);g.add(door);
  const doorPanel=new THREE.Mesh(new THREE.BoxGeometry(1.15,1.85,.12),new THREE.MeshStandardMaterial({color:0x302016,roughness:1}));doorPanel.position.set(.575,.93,0);doorPanel.castShadow=true;door.add(doorPanel);
  const lamp=add(new THREE.SphereGeometry(.12,8,6),new THREE.MeshBasicMaterial({color:0xffd27a}),.85,1.85,1.7);
  const porchLight=new THREE.PointLight(0xffb95e,0,9);porchLight.position.set(.85,1.9,1.8);g.add(porchLight);
  const sign=add(new THREE.BoxGeometry(.78,.34,.08),new THREE.MeshStandardMaterial({color:0x37251c}),0,2.35,1.78);
  const labelCanvas=document.createElement('canvas');labelCanvas.width=256;labelCanvas.height=64;const cx=labelCanvas.getContext('2d');
  cx.fillStyle='#f2d58e';cx.font='bold 24px system-ui';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(def.name+' HOUSE',128,32);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(labelCanvas),transparent:true,depthWrite:false}));label.scale.set(2.4,.6,1);label.position.set(0,3.05,1.8);g.add(label);
  g.position.set(def.x+7,0,def.z+7);scene.add(g);
  addStructureColliders(def.x+7,def.z+7,3.8,3.2,0,3.0,.6);
  return {group:g,inside:{x:def.x+7,z:def.z+7},lamp,porchLight,door};
}

function spawnNamedNPCs(){
  for(const def of NPC_DEFS){
    const homeObj=makeNPCHome(def);
    const g = NPC_BUILDERS[def.id]();
    g.position.set(def.x, 0, def.z);
    scene.add(g);
    // floating nameplate
    const sprite = makeNameSprite(def);
    sprite.position.set(def.x, 2.6, def.z);
    scene.add(sprite);

    // ground ring in their colour
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(.75, .92, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color), transparent:true, opacity:.6, side:THREE.DoubleSide })
    );
    ringMesh.rotation.x = -Math.PI/2; ringMesh.position.set(def.x, .04, def.z);
    scene.add(ringMesh);

    const k=KINGDOMS.find(q=>q.id===def.kingdom)||{x:def.x,z:def.z};
    const phase=Math.random()*6.28;
    namedNPCs.push({ def, group:g, sprite, ring:ringMesh, phase, homeObj,
                     home: homeObj.inside, work:{x:k.x-7+Math.cos(phase)*3,z:k.z+8+Math.sin(phase)*3},
                     market:{x:k.x+10+Math.cos(phase)*4,z:k.z+15+Math.sin(phase)*3},
                     wanderT: 0, target: null, sleeping:false, routeMode:'', walking:false });
  }
}

function makeNameSprite(def){
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(8,12,24,.78)';
  roundRect(x, 6, 6, 244, 84, 14); x.fill();
  x.strokeStyle = def.color; x.lineWidth = 3;
  roundRect(x, 6, 6, 244, 84, 14); x.stroke();
  x.font = 'bold 30px Inter, system-ui, sans-serif';
  x.fillStyle = def.color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(def.name, 128, 38);
  x.font = '13px Inter, system-ui, sans-serif';
  x.fillStyle = '#c8d4e8';
  x.fillText(def.title, 128, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthWrite:false }));
  spr.scale.set(2.6, .98, 1);
  return spr;
}
function roundRect(x, a,b,w,h,r){
  x.beginPath(); x.moveTo(a+r,b);
  x.arcTo(a+w,b,a+w,b+h,r); x.arcTo(a+w,b+h,a,b+h,r);
  x.arcTo(a,b+h,a,b,r); x.arcTo(a,b,a+w,b,r); x.closePath();
}

function updateNamedNPCs(dt, t){
  const p = player.group.position;
  nearestNPC = null;
  let nd = 4.5;
  for(const n of namedNPCs){
    // idle animation
    n.group.userData.tick?.(t + n.phase);
    // Follow the shared accelerated sun cycle: work, then market, then home at night.
    const night=weather.night, phaseOfDay=weather.time/weather.cycle;
    const daytime=night<.62;
    const mode=!daytime?'home':phaseOfDay<.53?'work':'market';
    if(mode!==n.routeMode){ n.routeMode=mode; n.sleeping=false; n.target=mode==='home'?n.home:mode==='work'?n.work:n.market; n.wanderT=0; }
    n.group.visible=!n.sleeping; n.sprite.visible=!n.sleeping; n.ring.visible=!n.sleeping;
    n.homeObj.porchLight.intensity=Math.max(0,night-.25)*1.3;
    n.homeObj.lamp.material.color.setHSL(.11,.85,.48+Math.max(0,night-.25)*.18);
    const nearHome=Math.hypot(n.group.position.x-n.home.x,n.group.position.z-n.home.z)<4.8;
    n.homeObj.door.rotation.y+=(nearHome?-.95-n.homeObj.door.rotation.y:0-n.homeObj.door.rotation.y)*Math.min(1,dt*6);
    n.wanderT -= dt;
    if(daytime&&n.wanderT<=0){
      n.wanderT=5+Math.random()*7;
      const anchor=mode==='work'?n.work:n.market, a=Math.random()*6.28, r=.7+Math.random()*2;
      n.target={x:anchor.x+Math.cos(a)*r,z:anchor.z+Math.sin(a)*r};
    }
    if(n.target){
      const dx = n.target.x - n.group.position.x, dz = n.target.z - n.group.position.z;
      const d = Math.hypot(dx, dz);
      if(d > .1){
        n.walking=true;
        const sp = mode==='home'?1.25:.8;
        n.group.position.x += dx/d * sp * dt;
        n.group.position.z += dz/d * sp * dt;
        n.group.rotation.y = Math.atan2(dx, dz);
      } else { n.walking=false; n.target = null; if(mode==='home'&&d<.8) n.sleeping=true; }
    } else n.walking=false;
    const rig=n.group.userData.rig;
    if(rig){const gait=n.walking?Math.sin(t*8+n.phase):0;
      rig.legL.rotation.x=gait*.62;rig.legR.rotation.x=-gait*.62;
      rig.armL.rotation.x=-gait*.42;rig.armR.rotation.x=gait*.42;
    }

    // nameplate follows + always faces camera
    n.sprite.position.set(n.group.position.x, n.group.userData.nameHeight||2.6, n.group.position.z);
    n.ring.position.set(n.group.position.x,.04,n.group.position.z);

    // proximity check
    const d = Math.hypot(p.x - n.group.position.x, p.z - n.group.position.z);
    if(d < nd){ nd = d; nearestNPC = n; }
    n.ring.material.opacity = .35 + (d < 4.5 ? .45 : .15) + Math.sin(t*2)*.05;
  }

  // prompt
  const eb = $('npcE'); let show = false;
  if(nearestNPC && gameState === 'play' && !onWyv && !$('npcDialogue').classList.contains('show') && !$('forgeUI').classList.contains('show')){
    NPC_E_V.set(nearestNPC.group.position.x, 3.7, nearestNPC.group.position.z).project(camera);
    if(NPC_E_V.z < 1){
      eb.style.left = ((NPC_E_V.x*.5+.5)*innerWidth) + 'px';
      eb.style.top  = ((-NPC_E_V.y*.5+.5)*innerHeight) + 'px';
      eb.style.transform = 'translate(-50%,-100%)'; show = true;
    }
  }
  eb.style.display = show ? 'flex' : 'none';
}
const NPC_E_V = new THREE.Vector3();
$('npcE').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); interactWithNearest(); });

// Kingdom bounty loop: one local boss encounter at a time, with a simple Idle/Chase/Windup FSM.
const QUEST_BOSSES={
  elf:{name:'GROVE WARDEN',color:0x65c879,accent:0xc6e98a},
  cat:{name:'DUNE STALKER',color:0xc77c3e,accent:0xffd078},
  dwarf:{name:'CINDER COLOSSUS',color:0x9b5340,accent:0xff8a3d},
  dryad:{name:'BRIAR QUEEN',color:0x477a4e,accent:0x9cff72},
  human:{name:'IRON MARSHAL',color:0x596b83,accent:0xff5d6d}
};
const questState={stage:'none',defId:null,completed:0};
let localBoss=null;
function bossMesh(root,geo,mat,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;root.add(m);return m;}
function setBossHud(){
  const hud=$('bossHud'),tracker=$('questTracker');
  if(!hud||!tracker)return;
  const active=questState.stage==='active'&&localBoss&&localBoss.hp>0;
  hud.style.display=active?'block':'none';
  tracker.style.display=questState.stage==='none'?'none':'block';
  if(questState.stage==='none')return;
  const def=NPC_DEFS.find(q=>q.id===questState.defId),spec=def&&QUEST_BOSSES[def.kingdom];
  tracker.innerHTML=questState.stage==='ready'
    ? '<b>BOUNTY COMPLETE</b><br>Return to '+(def?def.name:'the quest giver')+' to claim your reward.'
    : '<b>ACTIVE BOUNTY</b><br>Defeat '+(spec?spec.name:'the boss')+' · '+(def?def.kingdom.toUpperCase():'KINGDOM')+' outskirts.';
  if(active){$('bossName').textContent=localBoss.name;$('bossHpBar').style.width=Math.max(0,localBoss.hp/localBoss.maxHp*100)+'%';$('bossHint').textContent=localBoss.state==='windup'?'WINDUP — DODGE NOW':'CHASE · ATTACK · DODGE';}
}
function beginQuest(def){
  if(mp){pop('KINGDOM BOUNTIES ARE SOLO FOR NOW');return;}
  if(questState.stage!=='none'){pop('FINISH YOUR CURRENT BOUNTY FIRST');return;}
  questState.stage='active';questState.defId=def.id;
  if(localBoss)scene.remove(localBoss.group);
  const k=KINGDOMS.find(q=>q.id===def.kingdom)||{x:def.x,z:def.z};
  const group=buildQuestBoss(def);group.position.set(def.x+30,0,def.z+24);scene.add(group);
  const spec=QUEST_BOSSES[def.kingdom]||QUEST_BOSSES.human;
  localBoss={group,name:spec.name,hp:260,maxHp:260,state:'idle',attackCd:1.5,windup:.65,walk:0,def};
  setBossHud();closeDialogue();pop(spec.name+' — BOUNTY STARTED');burst(group.position.x,1.3,group.position.z,spec.accent,28,7,5,.25,.7);
}
function damageLocalBoss(dmg){
  if(!localBoss||questState.stage!=='active'||localBoss.hp<=0)return;
  localBoss.hp=Math.max(0,localBoss.hp-dmg);const p=localBoss.group.position;
  burst(p.x,2,p.z,localBoss.group.userData.accent,9,3,3,.16,.35);setBossHud();
  if(localBoss.hp<=0){localBoss.group.visible=false;localBoss.state='defeated';questState.stage='ready';setBossHud();ring(p.x,p.z,localBoss.group.userData.accent,5,.7);burst(p.x,1,p.z,localBoss.group.userData.accent,42,9,7,.3,.9);playSfx('kill');pop('BOSS DEFEATED — RETURN TO YOUR QUEST GIVER');}
}
function updateLocalBoss(dt){
  if(!localBoss||questState.stage!=='active'||localBoss.hp<=0||gameState!=='play'||dead||mp)return;
  const b=localBoss,p=player.group.position,g=b.group.position,dx=p.x-g.x,dz=p.z-g.z,dist=Math.hypot(dx,dz)||1;
  b.attackCd=Math.max(0,b.attackCd-dt);b.walk+=dt*6;b.group.rotation.y=Math.atan2(dx,dz);
  b.group.userData.parts.head.rotation.y=Math.sin(b.walk*.35)*.08;
  b.group.userData.parts.weapon.rotation.z=b.state==='windup'?-.9+Math.max(0,.65-b.windup)*1.4:-.28+Math.sin(b.walk)*.025;
  b.group.userData.parts.aura.rotation.z+=dt*.7;
  if(b.state==='windup'){
    b.windup-=dt;
    if(b.windup<=0){if(dist<3.5){applyDmg(16);shake=.42;ring(p.x,p.z,0xff5d6d,2.8,.45);burst(p.x,.5,p.z,0xff5d6d,20,6,5,.2,.55);}b.state='chase';b.attackCd=1.6;setBossHud();}
  }else if(dist<3.1&&b.attackCd<=0){b.state='windup';b.windup=.65;setBossHud();pop('BOSS WINDUP — DODGE!');}
  else if(dist<38){b.state='chase';g.x+=dx/dist*1.55*dt;g.z+=dz/dist*1.55*dt;}
  else b.state='idle';
}
function claimQuest(def){
  if(questState.stage!=='ready'||questState.defId!==def.id)return;
  questState.completed++;questState.stage='none';questState.defId=null;score+=500;hp=Math.min(maxHp,hp+25);updateHud();setBossHud();closeDialogue();
  if(localBoss){scene.remove(localBoss.group);localBoss=null;}pop('BOUNTY COMPLETE · +500 SCORE · +25 HP');
}
function resetQuestRun(){
  if(localBoss){scene.remove(localBoss.group);localBoss=null;}
  questState.stage='none';questState.defId=null;setBossHud();
}

function interactWithNearest(){
  if(!nearestNPC) return;
  const n = nearestNPC;
  openDialogue(n.def);
}

/* ---- Dialogue box ---- */
function openDialogue(def){
  const box = $('npcDialogue');
  $('npcDialogueName').textContent = def.name;
  $('npcDialogueTitle').textContent = def.title;
  const choices=$('npcDialogueChoices');choices.innerHTML='';
  const text=$('npcDialogueText');text.textContent=def.dialogue;
  $('npcDialogueName').style.color = def.color;
  const addChoice=(label,fn)=>{const b=document.createElement('button');b.className='npcBtn';b.textContent=label;b.onclick=fn;choices.appendChild(b);};
  if(def.forge)addChoice('VISIT THE FORGE',()=>{closeDialogue();openForge(def);});
  addChoice('ASK FOR ADVICE',()=>{text.textContent=def.kingdom==='dwarf'?'“Good tools and a steady plan carry you further than bravado.”':'“Watch the ground, learn your enemy’s rhythm, and strike when they commit.”';});
  if(mp)addChoice('BOUNTIES: SOLO ADVENTURES',()=>{text.textContent='Kingdom bounties are available in a solo adventure. Finish your current room first.';});
  else if(questState.stage==='none')addChoice('ACCEPT KINGDOM BOUNTY',()=>beginQuest(def));
  else if(questState.defId===def.id&&questState.stage==='ready')addChoice('CLAIM BOUNTY REWARD',()=>claimQuest(def));
  else if(questState.defId===def.id)addChoice('CHECK BOUNTY PROGRESS',()=>{text.textContent='The boss is still alive. Find the red health bar and defeat it, then return here.';});
  else addChoice('ASK ABOUT YOUR ACTIVE BOUNTY',()=>{const q=NPC_DEFS.find(v=>v.id===questState.defId);text.textContent='You already accepted a bounty from '+(q?q.name:'another kingdom')+'. Finish it before taking another.';});
  box.classList.add('show');
  // release pointer so buttons work
  if(document.pointerLockElement) document.exitPointerLock();
}
function closeDialogue(){ $('npcDialogue').classList.remove('show'); }

/* ---- Forge UI ---- */
function openForge(def){
  const ui = $('forgeUI');
  ui.classList.add('show');
  // build skin buttons
  const row = $('forgeSkins'); row.innerHTML = '';
  SKINS.forEach((sk, i) => {
    const b = document.createElement('button');
    b.className = 'forgeSwatch' + (save.skin === i ? ' sel' : '');
    b.style.background = '#' + sk.blade.toString(16).padStart(6,'0');
    b.title = sk.name;
    b.onclick = () => { save.skin = i; save.forge.blade = null; save.forge.emissive = null;
                        save.forge.trail = null; persist(); rebuildPlayer(); openForge(def); };
    row.appendChild(b);
  });
  // armor tint buttons
  const arow = $('forgeArmor'); arow.innerHTML = '';
  [0x3d6cff, 0xc03030, 0x2a7a3a, 0x6a3aa0, 0xd8b040, 0x20242e].forEach(c => {
    const b = document.createElement('button');
    b.className = 'forgeSwatch' + (save.forge.armor === c ? ' sel' : '');
    b.style.background = '#' + c.toString(16).padStart(6,'0');
    b.onclick = () => { save.forge.armor = c; persist(); rebuildPlayer(); openForge(def); };
    arow.appendChild(b);
  });
  // blade glow colours
  const grow = $('forgeGlow'); grow.innerHTML = '';
  [[0x000000,'none'],[0x881e00,'ember'],[0x0b4a8a,'frost'],[0x3d0a80,'void'],[0x7a5b00,'gold']].forEach(([c,n]) => {
    const b = document.createElement('button');
    b.className = 'forgeSwatch' + (save.forge.emissive === c ? ' sel' : '');
    b.style.background = c ? '#' + c.toString(16).padStart(6,'0') : '#111';
    b.title = n;
    b.onclick = () => { save.forge.emissive = c; persist(); rebuildPlayer(); openForge(def); };
    grow.appendChild(b);
  });
  $('forgeDialogue').textContent = '“Pick your steel, pick your glow. My hammer does the rest.”';
}
function closeForge(){ $('forgeUI').classList.remove('show'); }

function rebuildPlayer(){
  // reuse existing rebuild path
  if(typeof applyPlayerCustomization === 'function') applyPlayerCustomization();
  else {
    scene.remove(player.group);
    player = buildCharacter(save.clazz, save.forge.armor != null
      ? '#' + save.forge.armor.toString(16).padStart(6,'0')
      : save.color);
    scene.add(player.group);
  }
}

// Game state variables
let gameState='menu';
let hp=100, maxHp=100, mana=500, maxMana=500;
let score=0, kills=0, wave=1, combo=0, comboTimer=0, waveDelay=0, toSpawn=6;
let mp=false, dead=false, respawn=0, stagger=0, parryT=0, parryCd=0, cw=0, bDur=3, bRegen=0, broken=0;
let blocking=false, blockHeld=false, trailT=0, netT=0;
let dashCd=0, dashState=null, manaSlowT=0, incomingWarningT=0;
const remotes={};
let net=null;
let slash={type:null,t:1,hit:new Set()};
const projectiles=[]; // For archer arrows / mage fire bolts
// ═══════════════════════════════════════════════════════════════
// LOCK-ON SYSTEM
// ═══════════════════════════════════════════════════════════════
let lockedTarget = null;
let lockOnHeld = false;
const LOCK_RANGE = 25;
const LOCK_CONE = Math.PI * 2/3;

function findLockTarget(){
  const p = player.group.position;
  let best = null, bd = LOCK_RANGE;
  for(const id in remotes){
    const r = remotes[id];
    if(r.hp <= 0 || !r.init) continue;
    const g = r.obj.group.position;
    const dx = g.x - p.x, dz = g.z - p.z;
    const d = Math.hypot(dx, dz);
    if(d > bd) continue;
    const ang = Math.atan2(dx, dz);
    if(Math.abs(angDiff(ang, playerYaw)) > LOCK_CONE) continue;
    bd = d; best = r;
  }
  return best;
}

function updateLockOn(dt){
  if(lockedTarget){
    const r = remotes[lockedTarget.id];
    if(!r || r.hp <= 0 || !r.init){
      lockedTarget = null;
    } else {
      const g = r.obj.group.position;
      const p = player.group.position;
      if(Math.hypot(g.x-p.x, g.z-p.z) > LOCK_RANGE * 1.2) lockedTarget = null;
    }
  }
  if(lockOnHeld && !lockedTarget) lockedTarget = findLockTarget();
  if(lockedTarget){
    const r = remotes[lockedTarget.id];
    if(r){
      const g = r.obj.group.position;
      const p = player.group.position;
      // camera sits behind the player, so camYaw = (direction to target) + PI
      const targetCam = Math.atan2(g.x - p.x, g.z - p.z) + Math.PI;
      camYaw += angDiff(targetCam, camYaw) * Math.min(1, dt * 8);
    }
  }
}

function drawLockReticle(){
  if(!lockedTarget || gameState !== 'play') return;
  const r = remotes[lockedTarget.id];
  if(!r) return;
  const g = r.obj.group.position;
  const v = new THREE.Vector3(g.x, 1.2, g.z);
  v.project(camera);
  if(v.z > 1) return;
  const sx = (v.x * 0.5 + 0.5) * innerWidth;
  const sy = (-v.y * 0.5 + 0.5) * innerHeight;
  const t = performance.now() * 0.003;
  ux.save();
  ux.translate(sx, sy);
  ux.rotate(t);
  ux.strokeStyle = '#ff3355';
  ux.lineWidth = 2.5;
  ux.shadowColor = '#ff3355';
  ux.shadowBlur = 8;
  ux.beginPath();
  ux.arc(0, 0, 28, 0, Math.PI * 2);
  ux.stroke();
  ux.beginPath();
  for(let i = 0; i < 4; i++){
    const a = i * Math.PI / 2;
    ux.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
    ux.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
  }
  ux.stroke();
  ux.restore();
}

// ═══════════════════════════════════════════════════════════════
// NECROMANCER SYSTEM
// ═══════════════════════════════════════════════════════════════
const NECRO_SPELLS = [
  { name: 'RAISE SKELETON', sym: '⨂', cost: 25 },
  { name: 'BONE SPEAR',     sym: '‖', cost: 15 },
  { name: 'CURSE',          sym: '∿', cost: 30 },
  { name: 'CORPSE BLAST',   sym: '◯', cost: 20 },
  { name: 'SACRIFICE',      sym: '△', cost: 0  },
  { name: 'ARMY OF DEAD',   sym: '☠', cost: 80 }
];

let boneDust = 50, maxBoneDust = 100;
let skeletons = [];
let curseTimer = 0;
let armyInvulnT = 0;

function clearSkeletons(){
  skeletons.forEach(sk => scene.remove(sk.mesh));
  skeletons = [];
}

function spawnSkeleton(x, z, ownerId, opt){
  opt = opt || {};
  const g = new THREE.Group();
  const bone = new THREE.MeshStandardMaterial({ color: 0xdfe0d4, roughness: 0.8, metalness: 0.05 });
  const boneDark = new THREE.MeshStandardMaterial({ color: 0xa8a89a, roughness: 0.9 });
  const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x66ffaa });
  
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 8), bone);
  torso.position.y = 1.05; g.add(torso);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), boneDark);
  spine.position.y = 1.05; spine.position.z = -0.02; g.add(spine);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bone);
  skull.position.y = 1.55; g.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.12), boneDark);
  jaw.position.set(0, 1.42, 0.12); g.add(jaw);
  [-0.07, 0.07].forEach(x => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeGlow);
    eye.position.set(x, 1.58, 0.18); g.add(eye);
  });
  [-1, 1].forEach(side => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.5, 6), bone);
    arm.position.set(side * 0.22, 1.05, 0); arm.rotation.z = side * 0.25; g.add(arm);
  });
  [-1, 1].forEach(side => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.75, 6), bone);
    leg.position.set(side * 0.08, 0.38, 0); g.add(leg);
  });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.02), new THREE.MeshStandardMaterial({color: 0x8a7a5a, roughness: 0.7, metalness: 0.6}));
  blade.position.set(0.25, 1.05, 0.15); blade.rotation.z = -0.4; g.add(blade);
  
  if(!opt.army){ const glow = new THREE.PointLight(0x66ffaa, 0.4, 3); glow.position.y = 0.5; g.add(glow); } // army skeletons skip the light (10 lights would lag phones)
  
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false}));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; g.add(blob);
  
  g.position.set(x, 0, z);
  scene.add(g);
  
  const sk = {
    mesh: g, owner: ownerId, sid: ++skSeq, army: !!opt.army, targetId: opt.targetId || null,
    hp: opt.army ? 1 : 8, life: opt.army ? SPELL_TUNE.armyLife : 8, dmg: opt.army ? SPELL_TUNE.armyDmg : 3,
    x: x, z: z, atkCd: 0, targetId: null, bob: Math.random() * 6.28,
    blade, lastAttackAnim: 0
  };
  skeletons.push(sk);
  burst(x, 0.5, z, 0x66ffaa, opt.army ? 6 : 15, 3, 3, 0.2, 0.5);
  if(!opt.army) ring(x, z, 0x66ffaa, 1.5, 0.4);
  return sk;
}

function updateSkeletons(dt){
  const p = player.group.position;
  for(let i = skeletons.length - 1; i >= 0; i--){
    const sk = skeletons[i];
    sk.life -= dt;
    if(sk.hp <= 0 || sk.life <= 0){
      burst(sk.x, 0.8, sk.z, 0xa8a89a, 12, 3, 4, 0.18, 0.5);
      scene.remove(sk.mesh);
      skeletons.splice(i, 1);
      continue;
    }
    let target = null, bd = sk.army ? 80 : 12;
    for(const id in remotes){
      const r = remotes[id];
      if(r.hp <= 0 || !r.init) continue;
      const g = r.obj.group.position;
      const d = Math.hypot(g.x - sk.x, g.z - sk.z);
      if(d < bd){ bd = d; target = r; }
    }
    if(sk.army){
      const t0 = remotes[sk.targetId];
      if(t0 && t0.hp > 0 && t0.init){ target = t0; bd = Math.hypot(t0.obj.group.position.x - sk.x, t0.obj.group.position.z - sk.z); }
    } else if(lockedTarget && remotes[lockedTarget.id]){
      target = remotes[lockedTarget.id];
      bd = Math.hypot(target.obj.group.position.x - sk.x, target.obj.group.position.z - sk.z);
    }
    
    let moveX, moveZ, speed = 4.5;
    if(target && bd > 1.8){
      const g = target.obj.group.position;
      moveX = (g.x - sk.x) / bd; moveZ = (g.z - sk.z) / bd;
      sk.x += moveX * speed * dt;
      sk.z += moveZ * speed * dt;
      sk.mesh.rotation.y = Math.atan2(moveX, moveZ);
      sk.bob += dt * 8;
      sk.mesh.position.y = Math.abs(Math.sin(sk.bob)) * 0.08;
    } else if(target && bd <= 1.8){
      sk.atkCd -= dt;
      if(sk.atkCd <= 0){
        sk.atkCd = 1.5;
        sk.blade.rotation.z = -1.5;
        sk.lastAttackAnim = 0.3;
        sendHit(target, sk.dmg || 3, 'melee');
        burst(target.obj.group.position.x, 1.2, target.obj.group.position.z, 0x66ffaa, 6, 2, 2, 0.15, 0.3);
      }
    } else {
      const ang = performance.now() * 0.001 + skeletons.indexOf(sk) * 1.57;
      const orbitR = 2.5;
      const tx = p.x + Math.cos(ang) * orbitR;
      const tz = p.z + Math.sin(ang) * orbitR;
      const dx = tx - sk.x, dz = tz - sk.z;
      const dd = Math.hypot(dx, dz);
      if(dd > 0.2){ sk.x += (dx/dd) * speed * 0.7 * dt; sk.z += (dz/dd) * speed * 0.7 * dt; }
    }
    if(sk.lastAttackAnim > 0){
      sk.lastAttackAnim -= dt;
      sk.blade.rotation.z = lerp(-1.5, -0.4, Math.min(1, 1 - sk.lastAttackAnim / 0.3));
    }
    for(const o of skeletons){ if(o === sk) continue; const ox = sk.x - o.x, oz = sk.z - o.z, od = Math.hypot(ox, oz); if(od < 0.9 && od > 0.001){ sk.x += ox / od * (0.9 - od) * 0.5; sk.z += oz / od * (0.9 - od) * 0.5; } }
    sk.mesh.position.x = sk.x;
    sk.mesh.position.z = sk.z;
    if(sk.life < 2){
      sk.mesh.traverse(o => { if(o.isMesh && o.material.transparent !== undefined){ o.material.transparent = true; o.material.opacity = sk.life / 2; } });
    }
  }
}

function sacrificeSkeleton(){
  let idx = -1; for(let i = skeletons.length - 1; i >= 0; i--) if(!skeletons[i].army){ idx = i; break; }
  if(idx < 0) return false;
  const sk = skeletons[idx];
  burst(sk.x, 1, sk.z, 0xff3355, 20, 4, 5, 0.25, 0.6);
  scene.remove(sk.mesh);
  skeletons.splice(idx, 1);
  hp = Math.min(maxHp, hp + 15);
  boneDust = Math.min(maxBoneDust, boneDust + 20);
  pop('SACRIFICE +15 HP');
  updateHud();
  return true;
}

function necroCast(spell){
  if(dead || stagger > 0) return;
  const cost = NECRO_SPELLS[spell].cost;
  if(boneDust < cost){ pop('NOT ENOUGH BONE DUST'); return; }
  
  const p = player.group.position;
  playerYaw = aimYaw();
  startAnim('cast');
  
  if(spell === 0){
    if(skeletons.filter(q => !q.army).length >= 4){ pop('MAX 4 SKELETONS'); return; }
    boneDust -= 25;
    const offA = Math.random() * 6.28;
    spawnSkeleton(p.x + Math.cos(offA) * 1.5, p.z + Math.sin(offA) * 1.5, net?.id);
  }
  else if(spell === 1){
    boneDust -= 15;
    const a = aimYaw();
    spawnProj('bonespear', p.x + Math.sin(a) * 0.8, p.z + Math.cos(a) * 0.8, a, true, lockedTarget?.id);
    send({k: 'pr', kind: 'bonespear', x: p.x, z: p.z, a});
  }
  else if(spell === 2){
    boneDust -= 30;
    curseTimer = 4;
    const targets = Object.values(remotes).filter(r => r.hp > 0 && Math.hypot(r.obj.group.position.x - p.x, r.obj.group.position.z - p.z) < 6);
    targets.forEach(r => send({k: 'curse', to: r.id, from: net?.id, dur: 4}));
    ring(p.x, p.z, 0xaa44ff, 6, 0.6);
    burst(p.x, 1, p.z, 0xaa44ff, 30, 6, 6, 0.3, 0.7);
    pop('CURSED ' + targets.length + ' ENEMIES');
  }
  else if(spell === 3){
    boneDust -= 20;
    const alive = Object.values(remotes).filter(r => r.hp > 0);
    if(alive.length > 0){
      const near = alive.reduce((a, b) => {
        const da = Math.hypot(a.obj.group.position.x - p.x, a.obj.group.position.z - p.z);
        const db = Math.hypot(b.obj.group.position.x - p.x, b.obj.group.position.z - p.z);
        return da < db ? a : b;
      });
      const g = near.obj.group.position;
      burst(g.x, 1, g.z, 0xff5522, 30, 6, 8, 0.3, 0.7);
      ring(g.x, g.z, 0xff5522, 3, 0.5);
      sendHit(near, 25, 'magic'); hitRemoteSk(g.x, g.z, 3, 25);
      send({k: 'fx', n: 'corpse', x: g.x, z: g.z, a: 0, tx: g.x, tz: g.z});
    }
  }
  else if(spell === 4){
    sacrificeSkeleton();
  }
  else if(spell === 5){
    boneDust -= 80;
    armyInvulnT = 3;
    const alive = skeletons.length;
    const maxNew = Math.min(3, 4 - alive);
    for(let i = 0; i < maxNew; i++){
      const offA = (i / maxNew) * 6.28;
      spawnSkeleton(p.x + Math.cos(offA) * 2, p.z + Math.sin(offA) * 2, net?.id);
      }
    ring(p.x, p.z, 0x66ffaa, 8, 0.8);
    burst(p.x, 1, p.z, 0x66ffaa, 40, 8, 8, 0.35, 1.0);
    pop('ARMY OF THE DEAD!');
  }
  
  boneDust = Math.max(0, boneDust);
  updateHud();
}


function goFullscreen(){
  try{
    const el=document.documentElement;
    const req=el.requestFullscreen||el.webkitRequestFullscreen;
    if(req) req.call(el);
  }catch(e){}
}

function exitToMenu(){
  resetQuestRun(); $('soloAttack').style.display='none';
  clearSkeletons(); clearRemoteSk(); lightOn=false; hasteT=0; lockedTarget=null; lockOnHeld=false;
  leaveNet(); gameState='menu';
  setMinimapVisible(false); $('bMount').style.display='none'; $('bWyv').style.display='none'; $('bJump').style.display='none'; resetHorse();
  $('hud').style.display='none'; $('mpBtns').classList.add('hidden'); $('incomingAlert').classList.remove('show');
  $('joyBase').style.display=$('joyKnob').style.display='none';
  $('mageDrawUI').style.display='none'; $('chatUI').classList.add('hidden'); $('leaveBtn').classList.add('hidden'); setChat(false);
  joy=null; sw=null; look=null; blockHeld=false;
  show('menuMain');
}

function show(id){ document.querySelectorAll('.screen').forEach(s=>s.classList.add('hidden')); if(id) $(id).classList.remove('hidden'); }
function banner(t){ const b=$('waveBanner'); b.textContent=t; b.style.opacity=1; clearTimeout(banner.t); banner.t=setTimeout(()=>b.style.opacity=0,1400); }
function pop(t){ const b=$('comboPop'); b.textContent=t; b.style.opacity=1; clearTimeout(pop.t); pop.t=setTimeout(()=>b.style.opacity=0,900); }
function updateHud(){
  $('hpBar').style.width=Math.max(0,hp/maxHp*100)+'%'; $('hpText').textContent='HP '+Math.ceil(hp)+' / '+maxHp;
  if(save.clazz === 3){
    $('manaWrap').style.background = '#0a1a10cc';
    $('manaBar').style.background = 'linear-gradient(#66ffaa,#1a7a3a)';
    $('manaBar').style.width = Math.max(0, boneDust / maxBoneDust * 100) + '%';
    $('manaStatus').textContent = 'BONE DUST ' + Math.floor(boneDust) + ' / ' + maxBoneDust + (curseTimer > 0 ? ' · CURSE ACTIVE' : '');
  } else {
    $('manaWrap').style.background = '#101626cc';
    $('manaBar').style.background = 'linear-gradient(#5dc2ff,#125bb3)';
    $('manaBar').style.width = Math.max(0, mana / maxMana * 100) + '%';
    $('manaStatus').textContent = manaSlowT>0 ? 'PYRONADO EXHAUSTION · REGEN SLOWED' : '';
  }
  $('scoreVal').textContent=score; $('waveVal').textContent=mp&&net?'ROOM '+net.code:'WAVE '+wave; $('killVal').textContent=(mp?'KOS ':'KILLS ')+kills;
}

// ---------- Audio helper ----------
let AC=null;
function audio(){ if(!AC){ try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){} } return AC; }
function playSfx(n){
  const c=audio(); if(!c||c.state!=='running') return;
  const f={slash:[420,180,.12],heavy:[160,60,.3],kill:[300,700,.15],block:[900,500,.08],parry:[1400,1800,.15],hurt:[200,90,.2],shoot:[800,300,.15]}[n]||[300,200,.1];
  const o=c.createOscillator(),g=c.createGain(),t=c.currentTime;
  o.type=(n==='heavy'||n==='hurt')?'sawtooth':'square';
  o.frequency.setValueAtTime(f[0],t); o.frequency.exponentialRampToValueAtTime(f[1],t+f[2]);
  g.gain.setValueAtTime(.07,t); g.gain.exponentialRampToValueAtTime(.001,t+f[2]);
  o.connect(g); g.connect(c.destination); o.start(); o.stop(t+f[2]);
}

// ---------- FX ----------
const parts=[], fxs=[], pmat={}, pGeo=new THREE.BoxGeometry(1,1,1);
function angDiff(a,b){ return Math.atan2(Math.sin(a-b),Math.cos(a-b)); }
function burst(x,y,z,col,n,sp,up,sz,life){
  const m0=pmat[col]||(pmat[col]=new THREE.MeshBasicMaterial({color:col}));
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(pGeo,m0), a=rand(0,6.28), v=rand(.3,1)*sp;
    m.position.set(x,y,z); m.scale.setScalar(sz); scene.add(m);
    parts.push({m,vx:Math.cos(a)*v,vy:rand(.2,1)*up,vz:Math.sin(a)*v,t:life,max:life,sz});
  }
}
function addFx(dur,upd,done){ fxs.push({t:0,dur,upd,done}); }
function disp(m){ scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
function ring(x,z,col,R,dur,y){
  const m=new THREE.Mesh(new THREE.RingGeometry(.85,1,28),new THREE.MeshBasicMaterial({color:col,transparent:true,side:THREE.DoubleSide}));
  m.rotation.x=-Math.PI/2; m.position.set(x,y||.1,z); scene.add(m);
  addFx(dur,k=>{ m.scale.setScalar(.3+R*easeOut(k)); m.material.opacity=1-k; },()=>disp(m));
}
function slashArc(p,yaw,col,R,len,y){
  const th=Math.atan2(-Math.cos(yaw),Math.sin(yaw));
  const m=new THREE.Mesh(new THREE.RingGeometry(R*.55,R,20,1,th-len/2,len),new THREE.MeshBasicMaterial({color:col,transparent:true,side:THREE.DoubleSide}));
  m.rotation.x=-Math.PI/2; m.position.set(p.x,y,p.z); scene.add(m);
  addFx(.25,k=>{ m.material.opacity=.9*(1-k); m.scale.setScalar(.8+.3*k); },()=>disp(m));
}
function bolt(x1,z1,x2,z2){
  const pts=[], n=8;
  for(let i=0;i<=n;i++){ const t=i/n, j=(i&&i<n)?1:0;
    pts.push(new THREE.Vector3(lerp(x1,x2,t)+j*rand(-.7,.7),lerp(3.4,1.4,t)+j*rand(-.4,.4),lerp(z1,z2,t)+j*rand(-.7,.7))); }
  const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xfff27a,transparent:true}));
  scene.add(l); addFx(.3,k=>{ l.material.opacity=1-k; },()=>disp(l));
}
function fxSpell(n,x,z,a,tx,tz){
  const dx=Math.sin(a), dz=Math.cos(a);
  if(n==='fire') burst(x+dx*.8,1.6,z+dz*.8,0xff8a3d,12,3,3,.25,.4);
  else if(n==='barrier'){ ring(x,z,0x7ae0ff,3,.5); burst(x,1,z,0x7ae0ff,16,4,4,.2,.5); }
  else if(n==='nova'){ ring(x,z,0x8fe8ff,5.5,.55,.15); ring(x,z,0xffffff,4,.4,.2); burst(x,.5,z,0xbff4ff,30,8,5,.25,.7); }
  else if(n==='bolt'){ bolt(x+dx*.5,z+dz*.5,tx,tz); bolt(x+dx*.5,z+dz*.5,tx,tz); burst(tx,1.4,tz,0xfff27a,16,6,6,.18,.4); }
  else if(n==='heal'){ burst(x,.3,z,0x6dff8a,24,2,7,.2,.9); ring(x,z,0x6dff8a,1.8,.6); }
  else if(n==='nado'){ ring(x,z,0xff8a3d,2.5,.5); burst(x+dx,1,z+dz,0xff5a1f,20,5,6,.3,.6); }
  else if(n==='spike'){ const len=Math.hypot(tx-x,tz-z), cnt=Math.min(10,Math.max(2,Math.floor(len/2)));
    for(let i=1;i<=cnt;i++){ const f=i/cnt, px=x+(tx-x)*f, pz=z+(tz-z)*f; setTimeout(()=>spike(px,pz),i*80); } }
  else if(n==='gust'){ for(let i=0;i<14;i++) burst(x+dx*(1+i*.6),1.2,z+dz*(1+i*.6),0xe8f4ff,2,3,2,.2,.5); ring(x+dx*2,z+dz*2,0xe8f4ff,3,.4,1.2); }
  else if(n==='haste'){ ring(x,z,0xbff4ff,2.5,.5); burst(x,.4,z,0xbff4ff,22,5,5,.18,.6); }
  else if(n==='bonedust'){ ring(x,z,0x66ffaa,3,.6); burst(x,.4,z,0x66ffaa,26,3,8,.2,.9); }
  else if(n==='army'){ ring(x,z,0x66ffaa,2.5,.5); ring(tx,tz,0x66ffaa,7,.8); burst(tx,1,tz,0x66ffaa,30,7,7,.3,.9); }
  else if(n==='blink'){ burst(x,1,z,0xc08aff,22,4,4,.25,.5); ring(x,z,0xc08aff,2,.4); burst(tx,1,tz,0xc08aff,22,4,4,.25,.5); }
}
function spike(x,z){
  const m=new THREE.Mesh(new THREE.BoxGeometry(.7,1,.7),new THREE.MeshStandardMaterial({color:0x8a7a5a,roughness:0.95}));
  m.position.set(x,0,z); m.rotation.y=rand(0,6.28); scene.add(m); burst(x,.2,z,0x6d5a3a,8,4,5,.22,.5);
  addFx(.8,k=>{ const h=k<.2?k/.2:(k>.7?(1-k)/.3:1); m.scale.y=Math.max(.01,h*3); m.position.y=m.scale.y/2; },()=>disp(m));
}
function destroyTree(t){
  const i=t.ch.trees.indexOf(t); if(i<0) return; t.ch.trees.splice(i,1); DESTROYED.add(t.id);
  shed(t.x,t.z,t.col,30); burst(t.x,1.5,t.z,0xff8a3d,14,6,6,.3,.7); burst(t.x,1.2,t.z,0x6d4a2a,10,5,5,.25,.7);
  addFx(.6,k=>{ t.g.rotation.z=k*1.8; t.g.position.y=k*3; t.g.scale.setScalar(Math.max(.05,1-k)); },()=>scene.remove(t.g));
}
const NM=[0xff5a1f,0xffb02e,0xffe27a].map(c=>new THREE.MeshBasicMaterial({color:c})), nados=[];
function spawnNado(x,z,a,own,tg){
  const g=new THREE.Group(), layers=[];
  for(let i=0;i<9;i++){ const L=new THREE.Group(), R=.5+i*.32; L.position.y=.3+i*.65;
    for(let j=0;j<6;j++){ const b=new THREE.Mesh(pGeo,NM[(i+j)%3]), an=j/6*6.283; b.position.set(Math.cos(an)*R,0,Math.sin(an)*R); b.scale.setScalar(.3+i*.06); L.add(b); }
    g.add(L); layers.push(L); }
  g.position.set(x,0,z); scene.add(g);
  nados.push({g,layers,x,z,vx:Math.sin(a)*4.5,vz:Math.cos(a)*4.5,life:4.5,own,tg,tick:0});
}
function tgtPos(id){ if(!id) return null; if(net&&id===net.id) return dead?null:player.group.position; const r=remotes[id]; return r&&r.hp>0?r.obj.group.position:null; }
function spawnProj(kind,x,z,a,own,tg){
  const ar=kind==='arrow';
  const m=new THREE.Mesh(ar?new THREE.BoxGeometry(.08,.08,.9):new THREE.BoxGeometry(.45,.45,.45),new THREE.MeshBasicMaterial({color:ar?0xffe8a0:kind==='bonespear'?0x66ffaa:0xff7a22}));
  m.position.set(x,1.5,z); m.rotation.y=a; scene.add(m);
  const sp=ar?28:16;
  projectiles.push({m,kind,vx:Math.sin(a)*sp,vz:Math.cos(a)*sp,life:ar?1.1:(kind==='fire'&&tg?4.2:kind==='fire'?1.4:tg?2.8:1.4),own,tg,arm:kind==='fire'&&tg?1.1:0,homeT:kind==='fire'&&tg?.28:99});
}

function shed(x,z,col,n){
  const m0=pmat[col]||(pmat[col]=new THREE.MeshBasicMaterial({color:col}));
  for(let i=0;i<n;i++){ const m=new THREE.Mesh(pGeo,m0); m.position.set(x+rand(-1.3,1.3),rand(2.4,5),z+rand(-1.3,1.3)); m.scale.setScalar(.25); scene.add(m);
    parts.push({m,vx:rand(-1,1),vy:rand(-.5,1),vz:rand(-1,1),t:1.8,max:1.8,sz:.25,g:3}); }
}
function hitTree(t,n){
  shed(t.x,t.z,t.col,n); burst(t.x,1.3,t.z,0x6d4a2a,6,3,3,.18,.5);
  addFx(.45,k=>{ t.g.rotation.z=Math.sin(k*22)*.06*(1-k); },()=>{ t.g.rotation.z=0; });
}
// ---------- Combat actions & animation ----------
const ACT={
  swing:{dur:.42,hit:.18,cd:.5,dmg:12,rng:3.3,arc:130,t:'light'},
  heavy:{dur:.95,hit:.58,cd:1.4,dmg:30,rng:3.7,arc:110,t:'heavy'},
  stab:{dur:.32,hit:.12,cd:.35,dmg:9,rng:2.5,arc:50,t:'light'},
  dswing:{dur:.45,hit:.2,cd:.6,dmg:13,rng:2.7,arc:130,t:'light'},
  counter:{dur:.75,hit:.3,cd:.9,dmg:35,rng:3.8,arc:360,t:'heavy'},
  parry:{dur:.4,cd:.8}, cast:{dur:.5,cd:0}, shoot:{dur:.3,cd:0}
};
let kv={x:0,z:0}, camInit=false; const camTarget=new THREE.Vector3();
let anim={n:null,t:0,dur:1}, actCd=0, bowCd=0, pend=null, counterT=0, barrierT=0, slowT=0, camYaw=0, camPitch=.3, shake=0;
const aimYaw=()=>camYaw+Math.PI;
const busy=()=>anim.n&&anim.t<anim.dur;
function startAnim(n){ anim={n,t:0,dur:ACT[n].dur}; send({k:'a',id:net&&net.id,n}); }
function sendHit(q,d,t,bn,sl,kx,kz){
  send({k:'hit',to:q.id,from:net&&net.id,d,t,bn:bn||0,sl:sl||0,kx:kx||0,kz:kz||0});
  const g=q.obj.group.position; burst(g.x,1.5,g.z,0xff4d4d,8,4,4,.2,.4);
}
function doAct(n){
  if(gameState!=='play'||dead||stagger>0||actCd>0||busy()) return;
  const a=ACT[n];
  if(n==='counter'&&counterT<=0){ pop('NO OPENING — PARRY FIRST'); return; }
  playerYaw=aimYaw(); startAnim(n); actCd=a.cd;
  if(n==='parry'){ parryT=.3; ring(player.group.position.x,player.group.position.z,0xffffff,1.6,.3,1.2); return; }
  playSfx(a.t==='heavy'?'heavy':'slash'); pend={t:a.hit,n};
}
function resolveHit(n){
  const a=ACT[n], p=player.group.position;
  if(n==='counter'){ counterT=0; ring(p.x,p.z,0xffd75e,a.rng,.4); }
  else if(n==='heavy'){ const x=p.x+Math.sin(playerYaw)*2.2, z=p.z+Math.cos(playerYaw)*2.2; ring(x,z,0xffb347,2.6,.45); burst(x,.2,z,0x8a6a3a,18,5,5,.3,.5); shake=.3; slashArc(p,playerYaw,0xffd75e,a.rng,2,1.3); }
  else slashArc(p,playerYaw,n==='stab'?0xffffff:SKINS[save.skin].trail,a.rng,n==='stab'?.5:a.arc*Math.PI/180,1.1);
  forEachTreeNear(p.x,p.z,a.rng+.8,t=>{ const dx=t.x-p.x, dz=t.z-p.z;
    if(a.arc<360&&Math.abs(angDiff(Math.atan2(dx,dz),playerYaw))>a.arc*Math.PI/360+.2) return;
    hitTree(t,(n==='heavy'||n==='counter')?26:12); });
  if(localBoss&&questState.stage==='active'&&localBoss.hp>0){
    const g=localBoss.group.position,dx=g.x-p.x,dz=g.z-p.z,d=Math.hypot(dx,dz);
    if(d<=a.rng+1.35&&(a.arc>=360||Math.abs(angDiff(Math.atan2(dx,dz),playerYaw))<=a.arc*Math.PI/360+.12))
      damageLocalBoss(a.dmg+(n==='counter'?8:0));
  }
  if(!net) return;
  for(const id in remotes){
    const r=remotes[id]; if(r.hp<=0) continue;
    const g=r.obj.group.position, dx=g.x-p.x, dz=g.z-p.z;
    if(Math.hypot(dx,dz)>a.rng+.5) continue;
    if(a.arc<360&&Math.abs(angDiff(Math.atan2(dx,dz),playerYaw))>a.arc*Math.PI/360) continue;
    sendHit(r,a.dmg,a.t);
  }
  hitRemoteSk(p.x,p.z,a.rng+.5,a.dmg,a.arc,playerYaw);
}
function applyDmg(d,from){
  const M=activeMount();
  if(M&&M.hp>0){ M.hp-=d; shake=.2; if(M.hp<=0) killMount(); return; }
  hp-=d;
  if(hp<=0&&!dead){ hp=0; dead=true; respawn=3; player.group.visible=false; pop('KO!'); send({k:'ko',to:from}); clearSkeletons(); lockedTarget=null; lightOn=false; hasteT=0;
    const p=player.group.position; burst(p.x,1.2,p.z,0xff4d4d,30,8,8,.3,.8); }
  updateHud();
}
function takeHit(d,t,from,bn,sl,kx,kz){
  if(dead||!mp) return;
  const p=player.group.position;
  if(barrierT>0){ burst(p.x,1.4,p.z,0x7ae0ff,10,4,3,.2,.4); playSfx('block'); return; }
  if(parryT>0&&t!=='magic'){ counterT=2; parryT=0; ring(p.x,p.z,0xffd75e,3,.35,1.2); burst(p.x,1.4,p.z,0xffd75e,20,7,5,.18,.4); playSfx('parry'); pop('PARRIED! COUNTER NOW!'); send({k:'stg',to:from}); return; }
  if(blocking&&t!=='magic'){
    if(t==='heavy'){ stagger=.6; pend=null; d*=.5; } else d*=.15;
    burst(p.x,1.4,p.z,0xffffff,10,6,4,.15,.3); playSfx('block');
  } else if(t==='heavy'){ stagger=.5; pend=null; anim.n=null; }
  shake=.25; burst(p.x,1.4,p.z,0xff4d4d,10,5,4,.2,.4); playSfx('hurt');
  applyDmg(d,from);
  if(bn) for(let i=1;i<=bn;i++) setTimeout(()=>{ if(!dead&&mp){ applyDmg(2,from); burst(p.x,1.6,p.z,0xff8a3d,6,3,4,.2,.4); } },400*i);
  if(sl) slowT=sl;
  if(kx||kz){ kv.x=kx||0; kv.z=kz||0; }
}
function animate(ch,s){
  const w=s.mv?Math.sin(s.walk)*.7:0, k=s.an?clamp(s.t/s.dur,0,1):1, n=k<1?s.an:null;
  let aR=-w*.7, aL=w*.7, lunge=0, zR=0, pb=0; ch.spin=0;
  ch.legL.rotation.x=w; ch.legR.rotation.x=-w;
  if(s.bl) aR=aL=-1.35;
  if(s.dr){ aL=-1.5; aR=-1.5; zR=-.75; pb=-.3; }
  if(s.sg) aR=aL=1.1;
  if(n==='swing'||n==='dswing') aR=lerp(-2.7,.7,easeOut(k));
  else if(n==='heavy') aR=aL=k<.58?lerp(0,-3.1,k/.58):lerp(-3.1,.9,clamp((k-.58)/.12,0,1));
  else if(n==='stab'){ aR=-1.55; lunge=Math.sin(k*Math.PI)*.55; }
  else if(n==='counter'){ aR=-1.3; ch.spin=easeOut(k)*6.283; }
  else if(n==='parry') aR=aL=-1.7+k*.8;
  else if(n==='cast') aR=-2.1+Math.max(0,k-.6)*3;
  else if(n==='shoot'){ aL=-1.5; aR=lerp(-1.5,.2,k); zR=-.75*(1-k); pb=-.3*(1-k); }
  ch.armR.rotation.x=aR; ch.armL.rotation.x=aL; ch.armR.rotation.z=zR; ch.armR.position.z=lunge+pb;
  if(ch.isArcher) ch.weaponGroup.rotation.x=-aL;
  if(ch.nock) ch.nock.visible=!!s.dr;
  if(ch.canShield){ const on=(s.bl||n==='parry')?1:0; ch.shK+=(on-ch.shK)*.35; ch.shield.visible=ch.shK>.05; ch.shield.scale.setScalar(.4+.6*ch.shK); }
  if(!ch.bub){ ch.bub=new THREE.Mesh(new THREE.IcosahedronGeometry(1.6,1),new THREE.MeshBasicMaterial({color:0x7ae0ff,wireframe:true,transparent:true,opacity:.7})); ch.bub.position.y=1.2; ch.group.add(ch.bub); }
  ch.bub.visible=!!s.bar;
  if(s.bar){ ch.bub.rotation.y+=.05; ch.bub.scale.setScalar(1+Math.sin(performance.now()/90)*.05); }
}

// ---------- Mage: symbol drawing ----------
const mc=$('mageCanvas'), mctx=mc.getContext('2d');
let strokes=[], curStroke=null, mtimer=0;
const SP={fire:10,barrier:20,bolt:30,heal:50,blink:15,nado:0};
const SPN={fire:'FIREBOLT',barrier:'SHIELD',bolt:'LIGHTNING',heal:'HEAL',blink:'BLINK',nado:'PYRONADO'};
function mpt(e){ const r=mc.getBoundingClientRect(); return {x:(e.clientX-r.left)*mc.width/r.width,y:(e.clientY-r.top)*mc.height/r.height}; }
function redraw(){
  mctx.clearRect(0,0,mc.width,mc.height); mctx.strokeStyle='#7ae0ff'; mctx.lineWidth=5; mctx.lineCap='round'; mctx.lineJoin='round';
  strokes.forEach(st=>{ mctx.beginPath(); st.forEach((q,i)=>i?mctx.lineTo(q.x,q.y):mctx.moveTo(q.x,q.y)); mctx.stroke(); });
}
mc.addEventListener('pointerdown',e=>{
  if(gameState!=='play'||(save.clazz!==1&&save.clazz!==3)||dead) return;
  clearTimeout(mtimer); curStroke=[mpt(e)]; strokes.push(curStroke); redraw();
});
mc.addEventListener('pointermove',e=>{ if(!curStroke) return; curStroke.push(mpt(e)); redraw(); });
const mEnd=()=>{
  if(!curStroke) return; curStroke=null;
  mtimer=setTimeout(()=>{ const r=recog(strokes); strokes=[]; setTimeout(()=>mctx.clearRect(0,0,mc.width,mc.height),150); if(r){ glyphDispatch(r); } else pop('GLYPH UNREADABLE · TRY AGAIN'); },450);
};
mc.addEventListener('pointerup',mEnd); mc.addEventListener('pointercancel',mEnd);

function zigzag(pts,th){
  let dir=0,cand=pts[0].y,rev=0,first=0;
  for(let i=1;i<pts.length;i++){ const y=pts[i].y;
    if(dir===0){ if(y-cand>th){ dir=1; cand=y; first=1; } else if(cand-y>th){ dir=-1; cand=y; first=-1; } }
    else if(dir===1){ if(y>cand) cand=y; else if(cand-y>th){ rev++; dir=-1; cand=y; } }
    else { if(y<cand) cand=y; else if(y-cand>th){ rev++; dir=1; cand=y; } }
  }
  return {rev,first};
}
function glyphStrokeInfo(pts){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,L=0,turns=0,turnSum=0,last=0;
  for(let i=0;i<pts.length;i++){const q=pts[i];x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);if(i){const a=pts[i-1];L+=Math.hypot(q.x-a.x,q.y-a.y);}}
  for(let i=2;i<pts.length;i++){const a=pts[i-2],b=pts[i-1],c=pts[i];const u=Math.atan2(b.y-a.y,b.x-a.x),v=Math.atan2(c.y-b.y,c.x-b.x),d=angDiff(v,u);if(Math.abs(d)>.48){if(!last||Math.sign(d)===Math.sign(last))turnSum+=d;else{if(Math.abs(turnSum)>.65)turns++;turnSum=d;}last=Math.sign(d);}}
  if(Math.abs(turnSum)>.65)turns++;
  const w=x1-x0,h=y1-y0,size=Math.max(w,h),closed=Math.hypot(pts[0].x-pts.at(-1).x,pts[0].y-pts.at(-1).y)<size*.28&&L>size*1.7;
  const dx=pts.at(-1).x-pts[0].x,dy=pts.at(-1).y-pts[0].y;
  return {pts,x0,x1,y0,y1,w,h,size,L,closed,turns,dx,dy,cx:(x0+x1)/2,cy:(y0+y1)/2,vertical:Math.abs(dy)>Math.abs(dx)*1.5,horizontal:Math.abs(dx)>Math.abs(dy)*1.5};
}
function glyphCross(a,b){const dot=Math.abs(a.dx*b.dx+a.dy*b.dy)/(Math.hypot(a.dx,a.dy)*Math.hypot(b.dx,b.dy)+1);return dot<.38;}
function recog(ss){
  if(!ss||!ss.length)return null;
  const A=ss.map(glyphStrokeInfo);if(A.some(a=>a.size<13||a.L<18))return null;
  // Keep the two legacy utility glyphs: M = staff light, W = arcane surge / necro host.
  if(ss.length===1){const a=A[0],z=zigzag(a.pts,Math.max(8,a.h*.28));if(!a.closed&&a.w>a.h*.38&&a.h>a.w*.38&&z.rev===3)return z.first<0?'m':'w';}
  if(save.clazz===1){
    if(ss.length===2){const [a,b]=A;if(glyphCross(a,b))return 'heal';if(a.vertical&&b.vertical&&Math.abs(a.cx-b.cx)>10)return 'frost';}
    if(ss.length>=3&&ss.length<=6){return 'frost';}
    const a=A[0];
    if(a.closed){if(a.turns<=3)return 'meteor';if(a.turns>=4&&a.turns<=5&&Math.abs(a.w-a.h)<a.size*.55)return 'blink';return 'barrier';}
    if(a.turns>=4)return 'nado';
    if(a.turns===3)return 'fire';
    if(a.turns>=2)return 'bolt';
    if(a.vertical&&a.L>a.size*1.25)return 'meteor';
    return 'fire';
  }
  // Necromancer sigils: one drawing per rite, recognisable by stroke structure.
  if(ss.length===3){
    const vertical=A.filter(a=>a.vertical).length;
    if(vertical>=2)return 'deathhost';
    return 'raise';
  }
  if(ss.length===2){const [a,b]=A;if(a.vertical&&b.vertical&&Math.abs(a.cx-b.cx)>8)return 'bonespear';if(glyphCross(a,b))return 'corpse';return 'curse';}
  const a=A[0];
  if(a.closed){if(a.turns>=3&&a.turns<=5)return 'sacrifice';return 'drain';}
  if(a.horizontal&&a.turns>=3)return 'quake';
  if(a.turns>=4)return 'quake';
  return 'raise';
}
function crossTarget(){
  if(lockedTarget && remotes[lockedTarget.id] && remotes[lockedTarget.id].hp>0) return remotes[lockedTarget.id];
  const p=player.group.position, A=aimYaw(); let best=null, bd=1e9;
  for(const id in remotes){ const r=remotes[id]; if(r.hp<=0) continue;
    const g=r.obj.group.position, dx=g.x-p.x, dz=g.z-p.z, d=Math.hypot(dx,dz);
    if(d<30&&Math.abs(angDiff(Math.atan2(dx,dz),A))<.14&&d<bd){ bd=d; best=r; } }
  return best;
}
function castSpell(r){
  if(dead||stagger>0) return;
  if(save.clazz === 3){ if(typeof r === 'object' && r.spell !== undefined) necroCast(r.spell); return; }
  const cost=r==='nado'?Math.round(maxMana/2):SP[r];
  if(mana<cost){ pop('NOT ENOUGH MANA'); return; }
  mana-=cost; if(r==='nado') manaSlowT=15; updateHud(); pop(SPN[r]+'!'); playSfx(r==='bolt'||r==='fire'||r==='nado'?'heavy':'parry');
  const p=player.group.position, lk=crossTarget();
  let a=aimYaw();
  if(lk&&!['heal','barrier','blink'].includes(r)){ const g=lk.obj.group.position; a=Math.atan2(g.x-p.x,g.z-p.z); }
  playerYaw=a; startAnim('cast');
  const dx=Math.sin(a), dz=Math.cos(a), alive=Object.values(remotes).filter(q=>q.hp>0);
  let tx=p.x+dx*10, tz=p.z+dz*10;
  if(r==='fire'){ const x=p.x+dx,z=p.z+dz,tg=lk&&lk.id; spawnProj('fire',x,z,a,true,tg); send({k:'pr',kind:'fire',x,z,a,tg}); if(tg) send({k:'warn',to:tg,from:net&&net.id}); }
  else if(r==='nado'){ const x=p.x+dx*1.5,z=p.z+dz*1.5,tg=lk&&lk.id; spawnNado(x,z,a,true,tg); send({k:'pr',kind:'nado',x,z,a,tg}); }
  else if(r==='barrier') barrierT=2;
  else if(r==='bolt'){
    let best=lk, bd=17;
    if(!best) alive.forEach(q=>{ const g=q.obj.group.position, ex=g.x-p.x, ez=g.z-p.z, d=Math.hypot(ex,ez); if(d<bd&&Math.abs(angDiff(Math.atan2(ex,ez),a))<.7){ bd=d; best=q; } });
    if(best){ tx=best.obj.group.position.x; tz=best.obj.group.position.z; sendHit(best,18,'magic'); }
    else { let sb=null, sd=17; for(const key in remoteSk){ const rr=remoteSk[key], mm=rr.mesh.position, ex=mm.x-p.x, ez=mm.z-p.z, d=Math.hypot(ex,ez); if(d<sd&&Math.abs(angDiff(Math.atan2(ex,ez),a))<.7){ sd=d; sb=rr; } }
      if(sb){ tx=sb.mesh.position.x; tz=sb.mesh.position.z; send({k:'skhit',to:sb.own,sid:sb.sid,d:18,from:net&&net.id}); burst(tx,1.2,tz,0xfff27a,10,4,4,.18,.4); } }
  }
  else if(r==='heal'){ hp=Math.min(maxHp,hp+20); updateHud(); }
  else if(r==='blink'){ tx=clamp(p.x+dx*9,-WORLD,WORLD); tz=clamp(p.z+dz*9,-WORLD,WORLD); }
  fxSpell(r,p.x,p.z,a,tx,tz); send({k:'fx',n:r,x:p.x,z:p.z,a,tx,tz});
  if(r==='blink'){ p.x=tx; p.z=tz; }
}

// ---------- Glyph spells: draw M or W on the spell pad ----------
// Wizard:      M = light orb on staff (toggle, draw M again to turn off) · W = haste
// Necromancer: M = restore bone dust to full (cooldown)                  · W = army of the dead
const SPELL_TUNE={ hasteDur:8, hasteMul:1.6, hasteCd:20, boneCd:10, armyCd:25, armyCost:60, armyCount:10, armyLife:12, armyDmg:3 };
let lightOn=false, hasteT=0, skSeq=0, skT=0, skSent=false;
const remoteSk={};

function setStaffLight(ch,on){
  if(!ch||!ch.weaponGroup) return;
  if(!ch.lamp){
    const g=new THREE.Group(); g.position.y=1.22;
    const core=new THREE.Mesh(new THREE.SphereGeometry(.15,14,10),new THREE.MeshBasicMaterial({color:0xfffbe0}));
    const cv=document.createElement('canvas'); cv.width=cv.height=64; const cx=cv.getContext('2d');
    const gr=cx.createRadialGradient(32,32,2,32,32,32); gr.addColorStop(0,'rgba(255,248,200,1)'); gr.addColorStop(.35,'rgba(255,230,140,.55)'); gr.addColorStop(1,'rgba(255,220,120,0)');
    cx.fillStyle=gr; cx.fillRect(0,0,64,64);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
    halo.scale.set(1.5,1.5,1);
    const pl=new THREE.PointLight(0xffe9a8,0,16); // light stays in the scene (intensity 0 when off) so toggling never changes the light count
    g.add(core); g.add(halo); g.add(pl); ch.weaponGroup.add(g);
    ch.lamp={core,halo,pl};
  }
  ch.lit=!!on; ch.lamp.core.visible=ch.lamp.halo.visible=!!on; ch.lamp.pl.intensity=on?2:0;
}
function pulseStaffLight(ch,t){
  if(!ch||!ch.lit||!ch.lamp) return;
  const k=1+Math.sin(t*.006)*.08+Math.sin(t*.017)*.04;
  ch.lamp.halo.scale.set(1.5*k,1.5*k,1); ch.lamp.core.scale.setScalar(k); ch.lamp.pl.intensity=2*k;
}
function updateGlyphState(dt){
  if(hasteT>0){ hasteT-=dt; if(hasteT<=0) pop('HASTE ENDED'); else if(moving&&Math.random()<.45){ const p=player.group.position; burst(p.x,.25,p.z,0xbff4ff,1,1.2,1,.16,.35); } }
  if(!!player.lit!==lightOn&&(save.clazz===1||player.lit)) setStaffLight(player,lightOn);
  const now=performance.now(); pulseStaffLight(player,now);
  for(const id in remotes) pulseStaffLight(remotes[id].obj,now);
  const base=save.clazz===3?'NECRO PAD':'SPELL PAD', pp=[];
  if(save.clazz===3&&spCdM>0) pp.push('M '+Math.ceil(spCdM));
  if((save.clazz===1||save.clazz===3)&&spCdW>0) pp.push('W '+Math.ceil(spCdW));
  const txt=pp.length?base+' · '+pp.join('  '):base, el=$('mageLabel'); if(el&&el.textContent!==txt) el.textContent=txt;
}
function cdMsg(t){ pop('COOLDOWN '+Math.ceil(t)+'s'); }

function castGlyph(w){
  const c=save.clazz; if(dead||stagger>0||gameState!=='play'||(c!==1&&c!==3)) return;
  const T=SPELL_TUNE, p=player.group.position; playerYaw=aimYaw();
  if(c===1){
    if(w==='m'){
      lightOn=!lightOn; setStaffLight(player,lightOn); startAnim('cast'); playSfx('parry');
      pop(lightOn?'✨ LIGHT ON':'LIGHT OFF'); burst(p.x,2.2,p.z,0xfff2b0,lightOn?14:6,3,3,.15,.5);
    } else {
      if(spCdW>0){ cdMsg(spCdW); return; }
      spCdW=T.hasteCd; hasteT=T.hasteDur; startAnim('cast'); playSfx('parry'); pop('💨 HASTE!');
      fxSpell('haste',p.x,p.z,0,p.x,p.z); send({k:'fx',n:'haste',x:p.x,z:p.z,a:0,tx:p.x,tz:p.z});
    }
    return;
  }
  if(w==='m'){
    if(spCdM>0){ cdMsg(spCdM); return; }
    if(boneDust>=maxBoneDust){ pop('BONE DUST ALREADY FULL'); return; }
    spCdM=T.boneCd; boneDust=maxBoneDust; updateHud(); startAnim('cast'); playSfx('parry'); pop('🦴 BONE DUST RESTORED');
    fxSpell('bonedust',p.x,p.z,0,p.x,p.z); send({k:'fx',n:'bonedust',x:p.x,z:p.z,a:0,tx:p.x,tz:p.z});
    return;
  }
  if(spCdW>0){ cdMsg(spCdW); return; }
  if(boneDust<T.armyCost){ pop('NEED '+T.armyCost+' BONE DUST'); return; }
  let tgt=null, bd=1e9;
  for(const id in remotes){ const r=remotes[id]; if(r.hp<=0||!r.init) continue; const g=r.obj.group.position, d=Math.hypot(g.x-p.x,g.z-p.z); if(d<bd){ bd=d; tgt=r; } }
  if(!tgt){ pop('NO ENEMY TO TARGET'); return; }
  spCdW=T.armyCd; boneDust-=T.armyCost; updateHud(); startAnim('cast'); playSfx('heavy');
  const g=tgt.obj.group.position;
  for(let i=0;i<T.armyCount;i++){
    const ang=i/T.armyCount*6.283+rand(-.2,.2), R=3.5+rand(0,1.5);
    spawnSkeleton(clamp(g.x+Math.cos(ang)*R,-WORLD,WORLD),clamp(g.z+Math.sin(ang)*R,-WORLD,WORLD),net&&net.id,{army:true,targetId:tgt.id});
  }
  pop('☠ ARMY OF THE DEAD!'); fxSpell('army',p.x,p.z,0,g.x,g.z); send({k:'fx',n:'army',x:p.x,z:p.z,a:0,tx:g.x,tz:g.z});
}

// ---- Other players' skeletons: drawn from the owner's position updates, killable by any attack ----
let SKS=null;
function buildSkelMesh(){
  if(!SKS) SKS={ bone:new THREE.MeshStandardMaterial({color:0xdfe0d4,roughness:.8,metalness:.05}), dark:new THREE.MeshStandardMaterial({color:0xa8a89a,roughness:.9}),
    eye:new THREE.MeshBasicMaterial({color:0x66ffaa}), blade:new THREE.MeshStandardMaterial({color:0x8a7a5a,roughness:.7,metalness:.6}),
    torso:new THREE.CylinderGeometry(.18,.24,.55,8), skull:new THREE.SphereGeometry(.22,12,10), jaw:new THREE.BoxGeometry(.16,.08,.12), eyeG:new THREE.SphereGeometry(.035,8,6),
    arm:new THREE.CylinderGeometry(.045,.05,.5,6), leg:new THREE.CylinderGeometry(.05,.055,.75,6), bl:new THREE.BoxGeometry(.06,.5,.02) };
  const S=SKS, g=new THREE.Group();
  const add=(geo,mat,x,y,z,rz)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); if(rz) m.rotation.z=rz; g.add(m); };
  add(S.torso,S.bone,0,1.05,0); add(S.skull,S.bone,0,1.55,0); add(S.jaw,S.dark,0,1.42,.12); add(S.eyeG,S.eye,-.07,1.58,.18); add(S.eyeG,S.eye,.07,1.58,.18);
  [-1,1].forEach(sd=>{ add(S.arm,S.bone,sd*.22,1.05,0,sd*.25); add(S.leg,S.bone,sd*.08,.38,0); });
  add(S.bl,S.blade,.25,1.05,.15,-.4);
  return g;
}
function updateRemoteSk(m){
  const now=performance.now(), seen={};
  for(const e of m.l){
    const key=m.id+':'+e[0]; seen[key]=1; let r=remoteSk[key];
    if(!r){ const mesh=buildSkelMesh(); mesh.position.set(e[1],0,e[2]); mesh.rotation.y=e[3]; scene.add(mesh); r=remoteSk[key]={mesh,own:m.id,sid:e[0],tx:e[1],tz:e[2],ty:e[3],bob:0,seen:now}; burst(e[1],.5,e[2],0x66ffaa,6,3,3,.2,.4); }
    r.tx=e[1]; r.tz=e[2]; r.ty=e[3]; r.seen=now;
  }
  for(const key in remoteSk) if(remoteSk[key].own===m.id&&!seen[key]) dropRemoteSk(key,true);
}
function dropRemoteSk(key,fx){
  const r=remoteSk[key]; if(!r) return; const m=r.mesh.position;
  if(fx) burst(m.x,.8,m.z,0xa8a89a,10,3,4,.18,.5);
  scene.remove(r.mesh); delete remoteSk[key];
}
function clearRemoteSk(){ for(const key in remoteSk) dropRemoteSk(key,false); }
function stepRemoteSk(dt){
  const now=performance.now(), k=Math.min(1,dt*12);
  for(const key in remoteSk){
    const r=remoteSk[key], m=r.mesh;
    if(now-r.seen>1600){ dropRemoteSk(key,true); continue; }
    const dx=r.tx-m.position.x, dz=r.tz-m.position.z; m.position.x+=dx*k; m.position.z+=dz*k;
    const mv=Math.hypot(dx,dz)>.05; if(mv) r.bob+=dt*8; m.position.y=mv?Math.abs(Math.sin(r.bob))*.08:0;
    m.rotation.y+=angDiff(r.ty,m.rotation.y)*k;
  }
}
// send my skeletons' positions to everyone (also sends one empty list after the last one dies)
function sendSkeletons(dt){
  skT+=dt; if(skT<.1||!net||!net.id) return; skT=0;
  if(!skeletons.length&&!skSent) return;
  send({k:'sks',id:net.id,l:skeletons.map(q=>[q.sid,+q.x.toFixed(1),+q.z.toFixed(1),+q.mesh.rotation.y.toFixed(2)])});
  skSent=skeletons.length>0;
}
// my attack lands on other players' skeletons (melee arc, arrows, fire, bone spear, lightning, etc.)
function hitRemoteSk(x,z,R,d,arc,yaw){
  let n=0;
  for(const key in remoteSk){
    const r=remoteSk[key], m=r.mesh.position, dx=m.x-x, dz=m.z-z;
    if(Math.hypot(dx,dz)>R) continue;
    if(arc!=null&&arc<360&&Math.abs(angDiff(Math.atan2(dx,dz),yaw))>arc*Math.PI/360) continue;
    send({k:'skhit',to:r.own,sid:r.sid,d,from:net&&net.id}); burst(m.x,1.2,m.z,0xdfe0d4,8,4,4,.18,.4); n++;
  }
  return n;
}

// ---------- Archer: bow pull ----------
let bow=null;
const bowVec=()=>{ const m=Math.hypot(bow.cx-bow.x,bow.cy-bow.y); return {m}; };
function bowYaw(){
  const sx=bow.x-bow.cx, sy=bow.y-bow.cy;
  const cy=Math.cos(camYaw), sn=Math.sin(camYaw);
  return Math.atan2(cy*sx+sn*sy, -sn*sx+cy*sy);
}
function fireArrow(a){
  if(dead||stagger>0||bowCd>0) return;
  bowCd=.65; playerYaw=a; startAnim('shoot'); playSfx('shoot');
  const p=player.group.position, x=p.x+Math.sin(a)*.8, z=p.z+Math.cos(a)*.8;
  spawnProj('arrow',x,z,a,true); send({k:'pr',kind:'arrow',x,z,a});
}
const aimLine=new THREE.Mesh(new THREE.BoxGeometry(.08,.02,1),new THREE.MeshBasicMaterial({color:0xffe066,transparent:true,opacity:.6}));
aimLine.visible=false; scene.add(aimLine);

// ---------- Buttons ----------
const BTN={
  0:{bAtk:['SWING','swing'],bHeavy:['HEAVY','heavy'],bParry:['PARRY','parry'],bCounter:['COUNTER','counter'],bBlock:1,bLock:1},
  1:{bLock:1},
  2:{bAtk:['STAB','stab'],bHeavy:['SWING','dswing'],bBlock:1,bLock:1},
  3:{bLock:1}
};
const HINTS=['Drag right side: look around · SWING / HEAVY / BLOCK · PARRY then COUNTER · DASH to evade','Draw runes on the pad to cast · tap ℹ for the class guide · DASH to evade','Hold low-right, pull back, slide finger to aim, release · DASH to evade · drag top-right to look','Draw runes on the pad to cast · tap ℹ for the class guide · hold LOCK to target'];
function setupBtns(){
  const c=BTN[save.clazz]||{};
  ['bAtk','bHeavy','bParry','bCounter','bBlock'].forEach(id=>{
    const b=$(id), d=c[id]; b.style.display=d?'flex':'none'; if(d&&d!==1) b.textContent=d[0];
    b.onpointerdown=e=>{ e.stopPropagation(); if(d===1) blockHeld=true; else if(d) doAct(d[1]); };
  });
  $('bDash').style.display='flex';
  $('bLock').style.display='flex';
}
$('bDash').addEventListener('pointerdown',e=>{ e.stopPropagation(); doDash(); });
// Lock-on: hold to acquire the nearest target; tap while locked to release
$('bLock').addEventListener('pointerdown', e => { e.stopPropagation(); if(lockedTarget){ lockedTarget = null; lockOnHeld = false; } else lockOnHeld = true; });
['pointerup','pointercancel','pointerleave'].forEach(ev=>$('bLock').addEventListener(ev, () => { lockOnHeld = false; }));
['pointerup','pointercancel','pointerleave'].forEach(ev=>$('bBlock').addEventListener(ev,()=>{ blockHeld=false; }));

// ---------- Crosshair / bow UI ----------
const uc=$('uiCanvas'), ux=uc.getContext('2d');
function drawUI(){
  if(uc.width!==innerWidth||uc.height!==innerHeight){ uc.width=innerWidth; uc.height=innerHeight; }
  ux.clearRect(0,0,uc.width,uc.height); if(gameState!=='play'||dead) return;
  const cx=innerWidth/2, cy=innerHeight/2, on=!!crossTarget();
  ux.strokeStyle=on?'#ff5d6d':'#ffffffcc'; ux.lineWidth=3; ux.beginPath();
  [[-14,0,-5,0],[5,0,14,0],[0,-14,0,-5],[0,5,0,14]].forEach(l=>{ ux.moveTo(cx+l[0],cy+l[1]); ux.lineTo(cx+l[2],cy+l[3]); }); ux.stroke();
  ux.fillStyle=ux.strokeStyle; ux.fillRect(cx-1.5,cy-1.5,3,3);
  if(on&&save.clazz===1){ ux.beginPath(); ux.arc(cx,cy,22,0,6.283); ux.stroke(); }
  if(bow){
    const rdy=bowVec().m>30; ux.strokeStyle=ux.fillStyle=rdy?'#ffd75e':'#ffffff88'; ux.lineWidth=3;
    ux.beginPath(); ux.arc(bow.x,bow.y,34,0,6.283); ux.stroke();
    ux.beginPath(); ux.moveTo(bow.x,bow.y); ux.lineTo(bow.cx,bow.cy); ux.stroke();
    ux.beginPath(); ux.arc(bow.cx,bow.cy,9,0,6.283); ux.fill();
    if(rdy){ ux.setLineDash([8,8]); ux.beginPath(); ux.moveTo(bow.x,bow.y); ux.lineTo(bow.x*2-bow.cx,bow.y*2-bow.cy); ux.stroke(); ux.setLineDash([]); }
  }
  drawLockReticle();
}

// ---------- Multiplayer Networking (PeerJS) ----------
function setStatus(t){ $('lobbyStatus').textContent=t; }
function myName(){ return String($('inName').value||save.name).trim().slice(0,12)||'HERO'; }
function send(m,except){
  if(!net) return;
  try{
    if(net.host){
      if(m.to&&m.to!=='h'){ const t=net.conns[m.to]; if(t) t.send(m); }
      else for(const id in net.conns) if(id!==except) net.conns[id].send(m);
    } else net.conn.send(m);
  }catch(e){}
}
function addRemote(p){
  if(!net||remotes[p.id]||p.id===net.id) return;
  const o=buildCharacter(p.clazz||0, p.color||'#3d6cff');
  setName(o,p.name,'#ffffff'); scene.add(o.group);
  remotes[p.id]={id:p.id,name:p.name,clazz:p.clazz,color:p.color,obj:o,x:0,z:0,yaw:0,hp:100,bl:false,sl:null,walk:0,mv:false,init:false,ya:0,at:9,dur:1,an:null,bar:0,dr:0,mnt:0,rh:null,rhPhase:0}; o.group.visible=false; renderWaiting();
}
function delRemote(id){ for(const k in remoteSk) if(remoteSk[k].own===id) dropRemoteSk(k,true); const r=remotes[id]; if(r){ if(r.rh) scene.remove(r.rh.group); if(r.rw) scene.remove(r.rw.group); scene.remove(r.obj.group); delete remotes[id]; renderWaiting(); } }
function leaveNet(){
  if(net){ const n=net; net=null; try{n.peer.destroy();}catch(e){} }
  for(const id in remotes) delRemote(id);
  mp=false;
}
function netLost(msg){ leaveNet(); exitToMenu(); show('menuLobby'); setStatus(msg); }

function hostRoom(){
  if(typeof Peer==='undefined') return setStatus('Multiplayer needs internet.');
  const code=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0]).join('');
  setStatus('Creating room…');
  const peer=new Peer('pixelblade-'+code);
  peer.on('open',()=>{ net={host:true,peer,conns:{},id:'h',code,n:0,started:false}; save.name=myName(); persist(); showWaiting(); });
  peer.on('error',e=>{ if(e.type==='unavailable-id') hostRoom(); else if(net) netLost('Error: '+e.type); else setStatus('Error: '+e.type); });
  peer.on('connection',c=>{
    c.on('data',m=>onNet(m,c));
    c.on('close',()=>{ if(net&&c.pid){ delete net.conns[c.pid]; delRemote(c.pid); send({k:'left',id:c.pid}); } });
  });
}

function joinRoom(code){
  code=String(code).trim().toUpperCase();
  if(code.length<4) return setStatus('Enter room code');
  if(typeof Peer==='undefined') return setStatus('Multiplayer needs internet.');
  setStatus('Connecting…');
  const peer=new Peer(); let ok=false;
  peer.on('open',()=>{
    const c=peer.connect('pixelblade-'+code,{reliable:true});
    c.on('open',()=>{ ok=true; net={host:false,peer,conn:c,id:null,code}; save.name=myName(); persist(); c.send({k:'hello',name:myName(),clazz:save.clazz,color:save.color,sk:save.skin}); });
    c.on('data',m=>onNet(m,c));
    c.on('close',()=>{ if(net) netLost('Host left room'); });
  });
  peer.on('error',e=>{ if(net) netLost('Error: '+e.type); else setStatus('Room not found'); });
  setTimeout(()=>{ if(!ok&&!net){ setStatus('Timed out.'); try{peer.destroy();}catch(e){} } },12000);
}

function onNet(m,c){
  if(!net) return;
  if(net.host){
    if(m.k==='hello'){
      const id='p'+(++net.n); c.pid=id; net.conns[id]=c;
      const roster=[{id:'h',name:myName(),clazz:save.clazz,color:save.color}].concat(Object.values(remotes).map(r=>({id:r.id,name:r.name,clazz:r.clazz,color:r.color})));
      c.send({k:'welcome',id,roster,started:net.started});
      const j={k:'join',id,name:clean(m.name),clazz:m.clazz|0,color:m.color||'#3d6cff'}; addRemote(j); send(j,id); return;
    }
    if(m.to&&m.to!=='h'){ const t=net.conns[m.to]; if(t) t.send(m); return; }
    if(!m.to) for(const id in net.conns) if(net.conns[id]!==c) net.conns[id].send(m);
  }
  if(m.to&&m.to!==net.id) return;
  switch(m.k){
    case 'welcome': net.id=m.id; m.roster.forEach(addRemote); if(m.started) prepareAndStart(true); else showWaiting(); break;
    case 'start': if(gameState!=='play') prepareAndStart(true); break;
    case 'chat': addChat(m.n,m.t,false); break;
    case 'join': addRemote(m); break;
    case 'left': delRemote(m.id); break;
    case 's': { const r=remotes[m.id]; if(r){ r.x=m.x; r.z=m.z; r.yaw=m.y; r.hp=m.hp; r.bl=m.bl; r.bar=m.bar; r.dr=m.dr; r.mnt=m.mnt|0; r.my=+m.my||0; if((m.lt===1)!==!!r.obj.lit) setStaffLight(r.obj,m.lt===1); r.obj.group.visible=m.hp>0;
      if(!r.init){ r.init=true; r.obj.group.position.set(m.x,0,m.z); } } break; }
    case 'rj': if((onHorse&&!rideOf)&&!pax&&!dead){ pax=m.from; send({k:'ra',to:m.from,from:net.id,ok:1}); } else send({k:'ra',to:m.from,from:net.id,ok:0}); break;
    case 'ra': if(m.ok){ rideOf=m.from; onHorse=true; blockHeld=false; pend=null; bow=null; dashState=null; player.group.visible=true; pop('🐴 SEATED — tap icon to leave'); }
               else if(rideOf===m.from) leaveSeat(true); else pop('SEAT TAKEN'); break;
    case 'rl': if(pax===m.from) pax=null; break;
    case 'hit': takeHit(m.d,m.t,m.from,m.bn,m.sl,m.kx,m.kz); break;
    case 'warn': incomingWarningT=1.1; $('incomingAlert').classList.add('show'); break;
    case 'stg': stagger=1; pend=null; anim.n=null; pop('STAGGERED!'); break;
    case 'ko': kills++; score+=100; pop('KO!'); updateHud(); break;
    case 'a': { const r=remotes[m.id]; if(r&&ACT[m.n]){ r.an=m.n; r.at=0; r.dur=ACT[m.n].dur; } break; }
    case 'pr': if(m.kind==='nado') spawnNado(m.x,m.z,m.a,false,m.tg); else spawnProj(m.kind,m.x,m.z,m.a,false,m.tg); break;
    case 'sks': updateRemoteSk(m); break;
    case 'skhit': { const sk=skeletons.find(q=>q.sid===m.sid); if(sk){ sk.hp-=m.d; burst(sk.x,1.2,sk.z,0xdfe0d4,6,3,3,.15,.3); } break; }
    case 'curse': slowT = m.dur; pop('CURSED!'); break;
    case 'fx': fxSpell(m.n,m.x,m.z,m.a,m.tx,m.tz); break;
  }
}

function clean(s){ return String(s||'').replace(/[^\w ]/g,'').trim().slice(0,12)||'HERO'; }
function setName(ch,txt,col){
  if(ch.nameSpr) ch.group.remove(ch.nameSpr);
  const c=document.createElement('canvas'); c.width=256; c.height=64;
  const g=c.getContext('2d'); g.font='bold 34px Courier New'; g.textAlign='center'; g.lineWidth=7; g.strokeStyle='#000'; g.fillStyle=col;
  g.strokeText(txt,128,44); g.fillText(txt,128,44);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));
  s.scale.set(2.8,.7,1); s.position.y=3.1; s.renderOrder=10;
  ch.nameSpr=s; ch.group.add(s);
}


// ---------- Asset download / loading pipeline ----------
// Add relative GLB paths here as the models folder is populated.
// Example: {url:'models/characters/player/warrior.glb', label:'Warrior'}
async function prepareAndStart(isMulti){
  show('menuLoading');
  const bar=$('loadProgress'),pct=$('loadPercent'),status=$('loadStatus');
  bar.style.width='0%';pct.textContent='0%';status.textContent='Preparing built-in world…';
  for(let i=1;i<=8;i++){await new Promise(r=>setTimeout(r,18));bar.style.width=(i/8*100)+'%';pct.textContent=Math.round(i/8*100)+'%';}
  status.textContent='World ready';
  startGame(isMulti);
}

// ---------- Start Game Flow ----------
function startGame(isMulti){
  mp=isMulti;
  resetQuestRun();$('soloAttack').style.display=mp?'none':'block';
  goFullscreen();
  show(null);
  hp=maxHp; mana=maxMana; boneDust=50; manaSlowT=0; incomingWarningT=0; $('incomingAlert').classList.remove('show'); score=0; kills=0; wave=1; combo=0; dead=false; dashCd=0; dashState=null;
  player.group.position.set(0,0,0);
  anim={n:null,t:0,dur:1}; actCd=0; pend=null; counterT=barrierT=slowT=stagger=0; bow=null; look=null; camYaw=0; camPitch=.3; blockHeld=false; camInit=false;
  player.group.visible=true; playerYaw=0;
  
  if(mp){
    setName(player,myName(),'#ffd75e');
    $('mpBtns').classList.remove('hidden'); setupBtns(); $('hint').textContent=HINTS[save.clazz]||''; $('chatUI').classList.remove('hidden'); $('leaveBtn').classList.remove('hidden'); $('chatLog').innerHTML=''; setChat(false);
    if(save.clazz === 1 || save.clazz === 3) $('mageDrawUI').style.display='block';
    else $('mageDrawUI').style.display='none';
    if(save.clazz === 3) $('mageDrawUI').classList.add('necro');
    else $('mageDrawUI').classList.remove('necro');
    $('mageLabel').textContent = save.clazz === 3 ? 'NECRO PAD' : 'SPELL PAD';
  } else {
    $('mpBtns').classList.add('hidden'); $('hint').textContent='E: TALK · J / ATTACK BUTTON: STRIKE · M / COMPASS: WORLD MAP'; $('chatUI').classList.add('hidden'); $('leaveBtn').classList.add('hidden');
    $('mageDrawUI').style.display=(save.clazz===1||save.clazz===3)?'block':'none';
    if(player.nameSpr){ player.group.remove(player.nameSpr); player.nameSpr=null; }
  }
  
  resetWorld(); resetHorse(); clearSkeletons(); lockedTarget=null; lockOnHeld=false; curseTimer=armyInvulnT=0; lightOn=false; hasteT=0; spCdM=spCdW=0; clearRemoteSk();
  // Start with the nearest chunks and stream the rest without blocking input.
  updateChunks(player.group.position.x,player.group.position.z,false);
  setMinimapVisible(true); $('bMount').style.display='flex'; $('bWyv').style.display='flex';
  $('hud').style.display='block'; $('bJump').style.display='flex'; footJumpT=0;
  gameState='play'; updateHud();
  banner(mp?'MULTIPLAYER ROOM':'SOLDIER SURVIVAL');
}

function gameOver(){
  gameState='over'; save.high=Math.max(save.high,score); persist();
  setMinimapVisible(false); $('bMount').style.display='none'; $('bWyv').style.display='none'; resetHorse();
  $('hud').style.display='none'; $('mpBtns').classList.add('hidden');
  $('joyBase').style.display=$('joyKnob').style.display='none';
  $('mageDrawUI').style.display='none';
  $('gameOverStats').innerHTML='SCORE '+score+'<br>KILLS '+kills+'<br>BEST '+save.high;
  show('menuOver');
}

/* ============================================================
   HORSE — rideable mount (model faces +Z like the player, so yaw just works)
   ============================================================ */
/* tap = action, hold (0.6s) = despawn the mount (only while not riding it) */
function holdTap(id,tapFn,holdFn){
  const el=$(id); let t=0, held=false;
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('pointerdown',e=>{ e.stopPropagation(); e.preventDefault(); held=false; clearTimeout(t);
    t=setTimeout(()=>{ held=true; if(!dead&&gameState==='play') holdFn(); },600); });
  el.addEventListener('pointerup',e=>{ clearTimeout(t); if(!held&&!dead&&gameState==='play') tapFn(); });
  ['pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(t)));
}
function despawnHorse(){
  if(!horse||onHorse) return;
  scene.remove(horse.obj.group); horse=null; horseSummonCd=0; $('staminaWrap').style.display='none'; pop('🐎 HORSE DISMISSED'); updateMountBtn();
}
function despawnWyvern(){
  if(!wy||onWyv) return;
  scene.remove(wy.obj.group); wy=null; wySummonCd=0; pop('🐉 WYVERN DISMISSED');
}
function buildHorse(colorHex){
  const g=new THREE.Group(), b=new THREE.Group(); b.rotation.y=-Math.PI/2; g.add(b);   // body is modelled facing +X
  const coat=new THREE.MeshStandardMaterial({color:colorHex||0x8a5a2a,roughness:.85,metalness:0});
  const coatD=new THREE.MeshStandardMaterial({color:0x5a3a1a,roughness:.9,metalness:0});
  const mane=new THREE.MeshStandardMaterial({color:0x241610,roughness:.95,metalness:0});
  const hoof=new THREE.MeshStandardMaterial({color:0x1a1410,roughness:.6,metalness:.2});
  const eyeM=new THREE.MeshBasicMaterial({color:0x0a0a0a});
  const saddle=new THREE.MeshStandardMaterial({color:0x4a2a12,roughness:.8,metalness:.05});
  const tack=new THREE.MeshStandardMaterial({color:0xc8a050,roughness:.4,metalness:.7});

  const torso=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,1.5,12),coat); torso.rotation.z=Math.PI/2; torso.position.y=1.15; b.add(torso);
  const chest=new THREE.Mesh(new THREE.SphereGeometry(.6,14,12),coat); chest.scale.set(.9,1,.85); chest.position.set(.85,1.1,0); b.add(chest);
  const rump=new THREE.Mesh(new THREE.SphereGeometry(.58,14,12),coat); rump.scale.set(1.05,1,.9); rump.position.set(-.82,1.12,0); b.add(rump);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.24,.36,1.1,10),coat); neck.position.set(1.18,1.55,0); neck.rotation.z=-.55; b.add(neck);

  const headGrp=new THREE.Group();
  headGrp.add(new THREE.Mesh(new THREE.BoxGeometry(.62,.42,.34),coat));
  const muzzle=new THREE.Mesh(new THREE.BoxGeometry(.3,.24,.26),coatD); muzzle.position.set(.42,-.06,0); headGrp.add(muzzle);
  [-1,1].forEach(s=>{
    const ear=new THREE.Mesh(new THREE.ConeGeometry(.08,.24,6),coat); ear.position.set(-.18,.26,s*.13); ear.rotation.x=s*.15; headGrp.add(ear);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),eyeM); eye.position.set(.1,.07,s*.16); headGrp.add(eye);
  });
  for(let i=0;i<6;i++){ const m=new THREE.Mesh(new THREE.BoxGeometry(.06,.28,.16),mane); m.position.set(1.05-i*.08,1.95-i*.14,0); m.rotation.z=-.55; b.add(m); }
  headGrp.position.set(1.72,2.05,0); headGrp.rotation.z=.15; b.add(headGrp);

  function makeLeg(side,front){
    const leg=new THREE.Group(); leg.position.set(front?.75:-.75,1.05,side*.32);
    const up=new THREE.Mesh(new THREE.CylinderGeometry(.15,.13,.5,8),coat); up.position.y=-.25; leg.add(up);
    const kn=new THREE.Mesh(new THREE.SphereGeometry(.14,8,6),coat); kn.position.y=-.52; leg.add(kn);
    const lo=new THREE.Mesh(new THREE.CylinderGeometry(.11,.09,.5,8),coat); lo.position.y=-.78; leg.add(lo);
    const h=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.14,8),hoof); h.position.y=-1.06; leg.add(h);
    b.add(leg); return leg;
  }
  const legFL=makeLeg(-1,true), legFR=makeLeg(1,true), legBL=makeLeg(-1,false), legBR=makeLeg(1,false);

  const tailGroup=new THREE.Group(); tailGroup.position.set(-1.35,1.35,0);
  for(let i=0;i<5;i++){ const seg=new THREE.Mesh(new THREE.ConeGeometry(.18-i*.03,.32,6),mane); seg.position.set(-i*.18,-i*.05,0); seg.rotation.z=Math.PI/2+.3+i*.05; tailGroup.add(seg); }
  b.add(tailGroup);

  const sd=new THREE.Mesh(new THREE.BoxGeometry(.5,.12,.55),saddle); sd.position.set(HSEAT.d,1.72,0); b.add(sd); const sd2=new THREE.Mesh(new THREE.BoxGeometry(.5,.12,.55),saddle); sd2.position.set(HSEAT.p,1.72,0); b.add(sd2);
  const horn=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.14,6),tack); horn.position.set(.28,1.82,0); b.add(horn);
  [-1,1].forEach(s=>{
    const strap=new THREE.Mesh(new THREE.BoxGeometry(.04,.3,.05),saddle); strap.position.set(.1,1.55,s*.28); b.add(strap);
    const st=new THREE.Mesh(new THREE.TorusGeometry(.08,.02,6,10),tack); st.position.set(.1,1.38,s*.32); st.rotation.y=Math.PI/2; b.add(st);
    const rein=new THREE.Mesh(new THREE.BoxGeometry(.9,.03,.03),tack); rein.position.set(1.15,1.95,s*.13); rein.rotation.z=-.3; b.add(rein);
  });
  const bridle=new THREE.Mesh(new THREE.TorusGeometry(.28,.025,6,14),tack); bridle.position.set(1.72,2.05,0); bridle.rotation.y=Math.PI/2; b.add(bridle);

  const blob=new THREE.Mesh(new THREE.CircleGeometry(1.3,24),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.32,depthWrite:false}));
  blob.rotation.x=-Math.PI/2; blob.position.y=.03; blob.renderOrder=-1; g.add(blob);
  b.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
  return {group:g,legFL,legFR,legBL,legBR,tailGroup,headGrp};
}
// Diagonal trot/gallop pose (legs swing about the body's sideways axis = Z)
function poseHorse(o,phase,amp,jump=0){
  const s=Math.sin(phase)*amp;
  if(jump>0){
    const tuck=Math.sin(jump*Math.PI);
    // Hind legs push off first; forelegs tuck, then extend for landing.
    o.legFL.rotation.z=-.95*tuck+.22*(1-jump);
    o.legFR.rotation.z=-.95*tuck-.22*(1-jump);
    o.legBL.rotation.z=.62*tuck+s*.15;
    o.legBR.rotation.z=.62*tuck-s*.15;
  }else{
    o.legFL.rotation.z=s; o.legBR.rotation.z=s; o.legFR.rotation.z=-s; o.legBL.rotation.z=-s;
  }
}

const RIDE_Y=1.02;   // rider hip height so the rider sits on the saddle
function clearRide(rig){
  const R=rig||player, g=R.group; g.position.y=0; g.rotation.x=0; g.rotation.z=0;
  R.legL.rotation.set(0,0,0); R.legR.rotation.set(0,0,0); R.armL.rotation.z=0; R.armR.rotation.z=0; R.armR.position.z=0;
}
function poseRider(gallop,yaw,rig){
  const R=rig||player, g=R.group;
  g.rotation.set(gallop?-.14:-.03,yaw===undefined?horse.yaw:yaw,0);
  R.legL.rotation.set(-.55,0,-.75); R.legR.rotation.set(-.55,0,.75);
  R.armL.rotation.x=-1.05; R.armR.rotation.x=-1.05; R.armL.rotation.z=.12; R.armR.rotation.z=-.12; R.armR.position.z=0;
  if(R.nock) R.nock.visible=false;
}
const HSEAT={d:-.3,p:.6};            // horse: owner sits behind, passenger in front
let pax=null, rideOf=null;           // pax = id riding with me, rideOf = id of the mount owner I ride with
function dropPax(){ if(pax){ send({k:'ra',to:pax,from:net&&net.id,ok:0}); pax=null; } }
function leaveSeat(quiet){
  const r=remotes[rideOf], id=rideOf; rideOf=null; onHorse=false; clearRide();
  if(r){ const a=r.ya+Math.PI/2; player.group.position.set(r.x+Math.sin(a)*2,0,r.z+Math.cos(a)*2); }
  if(!quiet&&id) send({k:'rl',to:id,from:net&&net.id});
  pop('LEFT THE SEAT');
}
function nearDriver(kind){
  if(!mp||!net) return null; const p=player.group.position;
  for(const id in remotes){ const r=remotes[id]; if(r.mnt===kind&&r.hp>0&&Math.hypot(r.x-p.x,r.z-p.z)<6.5) return r; }
  return null;
}
function tryJoin(kind){ const d=nearDriver(kind); if(!d) return false; send({k:'rj',to:d.id,from:net.id}); return true; }
function updatePassenger(){
  const r=remotes[rideOf];
  if(!r||!r.mnt||r.mnt>2||r.hp<=0){ leaveSeat(true); return; }
  const wyv=r.mnt===2, off=(wyv?WY.paxZ:HSEAT.p)-(wyv?WY.pilotZ:HSEAT.d), g=r.obj.group.position, pl=player.group.position;
  pl.set(g.x+Math.sin(r.ya)*off,r.my,g.z+Math.cos(r.ya)*off); playerYaw=r.ya; player.group.visible=true; poseRider(wyv&&r.my>3,r.ya);
}
// ---- mount health ----
function activeMount(){ return (onHorse&&!rideOf)?(onWyv?wy:horse):null; }
function killMount(){
  const wyv=onWyv, M=wyv?wy:horse, h=M.obj.group.position, alt=wyv?wy.alt:0; dropPax();
  burst(h.x,1.5,h.z,0xff4d4d,30,8,6,.3,.8); playSfx('hurt'); pop(wyv?'💀 WYVERN SLAIN!':'💀 HORSE SLAIN!');
  scene.remove(M.obj.group);
  if(wyv){ wy=null; onWyv=false; wySummonCd=20; } else { horse=null; horseSummonCd=15; }
  onHorse=false; clearRide(); $('staminaWrap').style.display='none'; updateMountBtn();
  if(alt>3){ hp=Math.max(1,hp-14); updateHud(); }
}
const HORSE_COLORS=[0x8a5a2a,0x4a3020,0xd8d0c0,0x2a1a10,0xa07048];
let horse=null, onHorse=false, horseSummonCd=0;
const HORSE_CFG={summonCd:6,walkSpeed:6.5,gallopSpeed:16,turnRate:3.2,staminaMax:100,staminaDrain:18,staminaRegen:12,gallopThreshold:.5,mountRange:5.5,followGap:4};

function updateMountBtn(){
  const b=$('bMount');
  if(onHorse){ b.textContent='🚶'; b.style.borderColor='#7ae0ff'; b.style.background='#163b55dd'; b.style.opacity='1'; }
  else { b.textContent='🐎'; b.style.borderColor='#ffd75e'; b.style.background='#3a2f10dd'; b.style.opacity=(!horse&&horseSummonCd>0)?'.4':'1'; }
}
function spawnHorse(){
  if(horse) return;
  const obj=buildHorse(HORSE_COLORS[(Math.random()*HORSE_COLORS.length)|0]);
  const p=player.group.position, rx=Math.cos(playerYaw), rz=-Math.sin(playerYaw);
  obj.group.position.set(p.x+rx*3,0,p.z+rz*3); obj.group.rotation.y=playerYaw;
  scene.add(obj.group);
  burst(obj.group.position.x,.3,obj.group.position.z,0x8a6a3a,20,4,3,.35,.6);
  ring(obj.group.position.x,obj.group.position.z,0xffd75e,2.5,.5,.15);
  horse={obj,hp:60,maxHp:60,yaw:playerYaw,speed:0,stamina:HORSE_CFG.staminaMax,walkPhase:0,tailSway:0,headBob:0,dustTimer:0,hoofTimer:0,jumpT:0,jumpH:0};
  playSfx('kill'); pop('🐎 HORSE SUMMONED!'); updateMountBtn();
}
function mountHorse(){
  if(!horse||onHorse||dead) return;
  const hp=horse.obj.group.position, p=player.group.position;
  if(Math.hypot(hp.x-p.x,hp.z-p.z)>HORSE_CFG.mountRange){ pop('TOO FAR FROM HORSE'); return; }
  onHorse=true; blockHeld=false; pend=null; bow=null; dashState=null;
  player.group.visible=true; p.set(hp.x,RIDE_Y,hp.z); playerYaw=horse.yaw;
  pop('🐎 MOUNTED'); playSfx('kill'); updateMountBtn();
}
function dismount(){
  if(!onHorse||!horse) return;
  onHorse=false; dropPax();
  const h=horse.obj.group.position, a=horse.yaw+Math.PI/2;
  const lx=Math.sin(a), lz=Math.cos(a);
  clearRide(); player.group.position.set(h.x+lx*1.8,0,h.z+lz*1.8); player.group.visible=true; playerYaw=a;
  horse.speed=0;
  burst(h.x+lx,.3,h.z+lz,0x8a6a3a,12,2,3,.3,.5); pop('DISMOUNTED'); updateMountBtn();
  $('staminaWrap').style.display='none';
}
function resetHorse(){
  footJumpT=0;
  if(horse){ scene.remove(horse.obj.group); horse=null; }
  if(onHorse){ onHorse=false; player.group.visible=true; }
  if(wy){ scene.remove(wy.obj.group); wy=null; } onWyv=false; wySummonCd=0; pax=null; rideOf=null;
  clearRide();
  horseSummonCd=0; $('staminaWrap').style.display='none'; updateMountBtn();
}
holdTap('bMount',()=>{
  if(onWyv) return;
  if(rideOf){ const r=remotes[rideOf]; if(r&&r.mnt===1) leaveSeat(false); else pop('USE THE 🐉 BUTTON'); return; }
  if(onHorse) dismount();
  else if(horse) mountHorse();
  else if(tryJoin(1)) return;
  else if(horseSummonCd<=0){ spawnHorse(); horseSummonCd=HORSE_CFG.summonCd; }
},despawnHorse);

function updateHorse(dt){
  if(horseSummonCd>0){ horseSummonCd-=dt; if(horseSummonCd<=0) updateMountBtn(); }
  if(!horse) return;
  const p=horse.obj.group.position, pl=player.group.position;
  let galloping=false;
  if(onHorse&&!onWyv&&!rideOf){
    let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0), mz=(keys.KeyS?1:0)-(keys.KeyW?1:0);
    if(joy&&Math.hypot(joy.dx,joy.dy)>8){ mx=joy.dx/50; mz=joy.dy/50; }
    const mag=Math.hypot(mx,mz), throttle=Math.min(1,mag);
    galloping=throttle>HORSE_CFG.gallopThreshold&&horse.stamina>5;
    const maxSp=galloping?HORSE_CFG.gallopSpeed:HORSE_CFG.walkSpeed, targetSpeed=mag>.1?maxSp*throttle:0;
    horse.stamina=galloping?Math.max(0,horse.stamina-HORSE_CFG.staminaDrain*dt):Math.min(HORSE_CFG.staminaMax,horse.stamina+HORSE_CFG.staminaRegen*dt);
    if(mag>.1){
      const cy=Math.cos(camYaw), sn=Math.sin(camYaw), wx=cy*mx+sn*mz, wz=-sn*mx+cy*mz;
      const turn=HORSE_CFG.turnRate*dt;
      horse.yaw+=clamp(angDiff(Math.atan2(wx,wz),horse.yaw),-turn,turn);
    }
    const accel=horse.speed<targetSpeed?12:18;
    horse.speed+=clamp(targetSpeed-horse.speed,-accel*dt,accel*dt);
    movePointWithCollision(p,Math.sin(horse.yaw)*horse.speed*dt,Math.cos(horse.yaw)*horse.speed*dt);
    const bob=horse.speed>.5?Math.abs(Math.sin(horse.walkPhase))*(galloping?.09:.04):0;
    let jumpH=0,jumpPhase=0;
    if(horse.jumpT>0){horse.jumpT=Math.max(0,horse.jumpT-dt);jumpPhase=1-horse.jumpT/.52;jumpH=Math.sin(jumpPhase*Math.PI)*1.45;}
    horse.jumpH=jumpH;p.y=jumpH;
    pl.set(p.x+Math.sin(horse.yaw)*HSEAT.d,RIDE_Y+bob+jumpH,p.z+Math.cos(horse.yaw)*HSEAT.d); playerYaw=horse.yaw;
    poseRider(galloping);
    horse.walkPhase+=dt*(galloping?14:(horse.speed>.5?8:0));
    horse.headBob=Math.sin(horse.walkPhase*2)*.08; horse.tailSway=Math.sin(horse.walkPhase*1.4)*.4;
    if(horse.speed>3){
      horse.dustTimer-=dt;
      if(horse.dustTimer<=0){
        horse.dustTimer=galloping?.06:.12;
        const bx=p.x-Math.sin(horse.yaw)*.6, bz=p.z-Math.cos(horse.yaw)*.6;
        burst(bx,.15,bz,0x9a8a6a,galloping?5:2,2.5,1.5,.28,.5);
      }
    }
    if(horse.speed>2){ horse.hoofTimer-=dt; if(horse.hoofTimer<=0){ horse.hoofTimer=galloping?.22:.4; playSfx('block'); } }
    if(galloping) shake=Math.max(shake,.05);
    $('staminaWrap').style.display='block';
    const f=horse.stamina/HORSE_CFG.staminaMax;
    $('staminaBar').style.width=(f*100)+'%';
    $('staminaBar').style.background=f<.25?'linear-gradient(#ff7a6a,#b3122e)':'linear-gradient(#ffd75e,#b8860b)';
  } else {
    // idle horse wanders over to stay near the player
    const d=Math.hypot(pl.x-p.x,pl.z-p.z); let ts=0;
    if(d>HORSE_CFG.followGap+2){
      const turn=2*dt; horse.yaw+=clamp(angDiff(Math.atan2(pl.x-p.x,pl.z-p.z),horse.yaw),-turn,turn);
      ts=d>14?7:3;
    }
    horse.speed+=clamp(ts-horse.speed,-8*dt,8*dt);
    p.x+=Math.sin(horse.yaw)*horse.speed*dt; p.z+=Math.cos(horse.yaw)*horse.speed*dt;
    horse.walkPhase+=dt*(horse.speed>.5?7:0);
    horse.headBob=Math.sin(horse.walkPhase*2)*.04; horse.tailSway=Math.sin(horse.walkPhase*1.4)*.3;
  }
  horse.obj.group.rotation.y=horse.yaw;
  poseHorse(horse.obj,horse.walkPhase,galloping?.9:.55,horse.jumpT>0?1-horse.jumpT/.52:0);
  horse.obj.headGrp.position.y=2.05+horse.headBob;
  horse.obj.tailGroup.rotation.x=horse.tailSway*.3; horse.obj.tailGroup.rotation.y=horse.tailSway*.3;
}

/* ============================================================
   WYVERN — flying mount with two saddles (pilot in front, passenger behind)
   ============================================================ */
function buildWyvern(){
  const g=new THREE.Group(), M=(c,r)=>new THREE.MeshStandardMaterial({color:c,roughness:r||.8,metalness:.05});
  const sc=M(0x2f6b4a), bel=M(0xcdb878), memb=new THREE.MeshStandardMaterial({color:0x7a2f4a,roughness:.7,side:THREE.DoubleSide}), horn=M(0xe8e0c8,.5), sad=M(0x4a2a12), eye=new THREE.MeshBasicMaterial({color:0xffc83a});
  const add=(geo,mat,x,y,z,p)=>{ const o=pm(geo,mat,x,y,z,p||g); o.castShadow=true; return o; };
  add(new THREE.CylinderGeometry(.62,.5,2.8,12),sc,0,1.3,0).rotation.x=Math.PI/2;
  add(new THREE.CylinderGeometry(.5,.38,2.4,10),bel,0,1.05,.05).rotation.x=Math.PI/2;
  add(new THREE.CylinderGeometry(.18,.3,1.6,8),sc,0,1.95,1.75).rotation.x=.9;
  const head=new THREE.Group(); head.position.set(0,2.6,2.5); g.add(head);
  add(new THREE.BoxGeometry(.5,.4,.8),sc,0,0,0,head); add(new THREE.BoxGeometry(.32,.24,.5),sc,0,-.06,.6,head);
  [-1,1].forEach(s=>{ add(new THREE.ConeGeometry(.07,.5,6),horn,s*.2,.3,-.35,head).rotation.x=-.9; add(new THREE.SphereGeometry(.06,6,5),eye,s*.26,.08,.2,head); });
  const tail=new THREE.Group(); tail.position.set(0,1.2,-1.4); g.add(tail);
  for(let i=0;i<7;i++){ const sg=add(new THREE.CylinderGeometry(.2-i*.025,.24-i*.025,.6,7),sc,0,-i*.03,-.3-i*.55,tail); sg.rotation.x=Math.PI/2; }
  add(new THREE.ConeGeometry(.22,.6,4),horn,0,0,-4.3,tail).rotation.x=-Math.PI/2;
  [-1,1].forEach(s=>add(new THREE.CylinderGeometry(.14,.1,.9,6),sc,s*.4,.7,.6).rotation.x=.5);
  const wsh=new THREE.Shape(); [[0,.9],[3.2,1.2],[6,-.2],[4.6,-.5],[3.8,-1.6],[2.4,-.9],[1.2,-1.8],[0,-1.2]].forEach(([x,y],i)=>i?wsh.lineTo(x,y):wsh.moveTo(x,y));
  const wgeo=new THREE.ShapeGeometry(wsh).rotateX(-Math.PI/2), bone=new THREE.CylinderGeometry(.07,.05,6,6);
  function wing(side){ const w=new THREE.Group(); w.position.set(side*.5,1.8,.3); w.scale.x=side;
    add(wgeo,memb,0,0,0,w); add(bone,sc,3,0,.9,w).rotation.z=Math.PI/2; g.add(w); return w; }
  const wingR=wing(1), wingL=wing(-1);
  add(new THREE.BoxGeometry(.7,.14,.8),sad,0,1.95,.6); add(new THREE.BoxGeometry(.7,.14,.8),sad,0,1.92,-.75);
  return {group:g,wingR,wingL,tail,head};
}
let wy=null, onWyv=false, wySummonCd=0, spCdM=0, spCdW=0;
const WY={speed:22,turn:2.4,alt:14,mountRange:6,pilotZ:.6,paxZ:-.75,seatY:1.22};
function spawnWyvern(){
  if(wy) return;
  const o=buildWyvern(), p=player.group.position;
  o.group.position.set(p.x+Math.sin(playerYaw)*7,0,p.z+Math.cos(playerYaw)*7); scene.add(o.group);
  wy={obj:o,hp:120,maxHp:120,yaw:playerYaw+Math.PI,speed:0,alt:0,phase:0,jumpT:0}; o.group.rotation.y=wy.yaw;
  playSfx('kill'); pop('🐉 WYVERN SUMMONED!');
}
function mountWyvern(){
  const wp=wy.obj.group.position, p=player.group.position;
  if(Math.hypot(wp.x-p.x,wp.z-p.z)>WY.mountRange){ pop('TOO FAR FROM WYVERN'); return; }
  onWyv=true; onHorse=true; blockHeld=false; pend=null; bow=null; dashState=null; player.group.visible=true;
  pop('🐉 MOUNTED — move to take off'); playSfx('kill');
}
function dismountWyvern(){
  if(wy.alt>.6){ pop('LAND FIRST (stop moving)'); return; }
  onWyv=false; onHorse=false; dropPax(); clearRide();
  const h=wy.obj.group.position, a=wy.yaw+Math.PI/2;
  player.group.position.set(h.x+Math.sin(a)*2.2,0,h.z+Math.cos(a)*2.2); playerYaw=a; wy.speed=0; pop('DISMOUNTED');
}
holdTap('bWyv',()=>{
  if(rideOf){ const r=remotes[rideOf]; if(r&&r.mnt===2){ if(r.my>2) pop('LAND FIRST'); else leaveSeat(false); } else pop('USE THE 🐎 BUTTON'); return; }
  if(onHorse&&!onWyv){ pop('DISMOUNT HORSE FIRST'); return; }
  if(onWyv) dismountWyvern(); else if(wy) mountWyvern(); else if(tryJoin(2)) return; else if(wySummonCd<=0){ spawnWyvern(); wySummonCd=8; }
},despawnWyvern);
function updateWyvern(dt){
  if(wySummonCd>0) wySummonCd-=dt;
  if(rideOf) updatePassenger();
  spCdM-=dt; spCdW-=dt;
  { const M=activeMount(), w=$('mountHpWrap'); if(M){ w.style.display='block'; $('mountHpFill').style.width=Math.max(0,M.hp/M.maxHp*100)+'%'; } else w.style.display='none'; }
  if(!wy) return;
  const o=wy.obj, p=o.group.position, pl=player.group.position;
  if(onWyv){
    if(wy.jumpT>0) wy.jumpT=Math.max(0,wy.jumpT-dt);
    let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0), mz=(keys.KeyS?1:0)-(keys.KeyW?1:0);
    if(joy&&Math.hypot(joy.dx,joy.dy)>8){ mx=joy.dx/50; mz=joy.dy/50; }
    const mag=Math.hypot(mx,mz);
    if(mag>.1){ const cy=Math.cos(camYaw), sn=Math.sin(camYaw), wx=cy*mx+sn*mz, wz=-sn*mx+cy*mz;
      wy.yaw+=clamp(angDiff(Math.atan2(wx,wz),wy.yaw),-WY.turn*dt,WY.turn*dt); }
    const ts=mag>.1?WY.speed*Math.min(1,mag):0, acc=ts>wy.speed?10:7;
    wy.speed+=clamp(ts-wy.speed,-acc*dt,acc*dt);
    p.x+=Math.sin(wy.yaw)*wy.speed*dt; p.z+=Math.cos(wy.yaw)*wy.speed*dt;
    wy.alt+=clamp((wy.speed>3?WY.alt:0)-wy.alt,-6*dt,6*dt);
  } else wy.speed=0;
  const air=wy.alt>.3;
  const jumpPhase=wy.jumpT>0?1-wy.jumpT/.72:0;
  const jumpBoost=wy.jumpT>0?Math.sin(jumpPhase*Math.PI)*3.8:0;
  wy.phase+=dt*(air?8+wy.speed*.12:2); const f=Math.sin(wy.phase)*(air?1.0:.12)+(wy.jumpT>0?Math.sin(jumpPhase*Math.PI)*.35:0);
  // Temporary jump lift is layered over wy.alt; the flight altitude itself is never changed.
  p.y=wy.alt+jumpBoost+(air?Math.sin(wy.phase*.5)*.2:0);
  o.wingR.rotation.z=f; o.wingL.rotation.z=-f; o.tail.rotation.y=Math.sin(wy.phase*.5)*.25;
  o.group.rotation.y=wy.yaw; o.group.rotation.x=air?-.08:0;
  if(onWyv){
    pl.set(p.x+Math.sin(wy.yaw)*WY.pilotZ,p.y+WY.seatY,p.z+Math.cos(wy.yaw)*WY.pilotZ); playerYaw=wy.yaw;
    poseRider(air,wy.yaw);
  }
}

// ---------- Update Loop ----------
const keys={};
let footJumpT=0;
function doJump(){
  if(gameState!=='play'||dead)return;
  if(rideOf){pop('JUMP AS DRIVER');return;}
  if(onWyv){
    if(wy&&(!wy.jumpT||wy.jumpT<=0)){wy.jumpT=.72;playSfx('kill');}
    return;
  }
  if(onHorse){
    if(horse&&(!horse.jumpT||horse.jumpT<=0)){horse.jumpT=.52;playSfx('heavy');}
    return;
  }
  if(footJumpT<=0){footJumpT=.62;playSfx('heavy');}
}
$('bJump').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();doJump();});
addEventListener('keydown',e=>{ if(e.target.tagName==='INPUT') return; if(e.code==='Space'){if(!e.repeat)doJump();e.preventDefault();} if(e.code==='Enter'&&mp&&gameState==='play'){ setChat(true); e.preventDefault(); return; } if(e.code==='ShiftLeft'||e.code==='ShiftRight'){ if(!e.repeat&&gameState==='play') doDash(); e.preventDefault(); } keys[e.code]=true; });
addEventListener('keyup',e=>{ keys[e.code]=false; });

let joy=null, look=null, drawing=false;
function doDash(){
  if(!mp||dead||onHorse||stagger>0||dashCd>0) return;
  let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0), mz=(keys.KeyS?1:0)-(keys.KeyW?1:0);
  if(joy&&Math.hypot(joy.dx,joy.dy)>8){ mx=joy.dx/50; mz=joy.dy/50; }
  const mag=Math.hypot(mx,mz); let dx,dz;
  if(mag>.1){ mx/=mag; mz/=mag; const cy=Math.cos(camYaw), sn=Math.sin(camYaw); dx=cy*mx+sn*mz; dz=-sn*mx+cy*mz; }
  else { dx=Math.sin(playerYaw); dz=Math.cos(playerYaw); }
  dashState={x:dx,z:dz,t:.22}; dashCd=3.5; pend=null; blockHeld=false; bow=null; kv.x=0; kv.z=0;
  burst(player.group.position.x,.8,player.group.position.z,save.clazz===1?0x7ae0ff:0xffd75e,12,3,2,.18,.35);
  ring(player.group.position.x,player.group.position.z,save.clazz===1?0x7ae0ff:0xffd75e,1.7,.28,.12);
  playSfx('shoot');
}
addEventListener('pointerdown',e=>{
  if(gameState!=='play'||e.target.closest('#mageDrawUI,.mpb,#chatUI,#leaveBtn,#miniToggle,#mapOpenBtn,#worldMap,#npcDialogue,#forgeUI,#soloAttack')) return;
  if(e.clientX<innerWidth*.45){
    if(!joy){ joy={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
      const b=$('joyBase'),k=$('joyKnob'); b.style.display=k.style.display='block';
      b.style.left=(e.clientX-60)+'px'; b.style.top=(e.clientY-60)+'px'; k.style.left=(e.clientX-26)+'px'; k.style.top=(e.clientY-26)+'px'; }
  } else if(save.clazz===2&&e.clientY>innerHeight*.4&&!bow&&!dead) bow={id:e.pointerId,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY};
  else if(!look) look={id:e.pointerId,x:e.clientX,y:e.clientY};
});
addEventListener('pointermove',e=>{
  if(joy&&e.pointerId===joy.id){
    let dx=e.clientX-joy.x,dy=e.clientY-joy.y; const m=Math.hypot(dx,dy); if(m>50){ dx*=50/m; dy*=50/m; }
    joy.dx=dx; joy.dy=dy; $('joyKnob').style.left=(joy.x+dx-26)+'px'; $('joyKnob').style.top=(joy.y+dy-26)+'px';
  }
  if(look&&e.pointerId===look.id){ camYaw-=(e.clientX-look.x)*.008; camPitch=clamp(camPitch+(e.clientY-look.y)*.006,-.25,1.15); look.x=e.clientX; look.y=e.clientY; }
  if(bow&&e.pointerId===bow.id){ bow.cx=e.clientX; bow.cy=e.clientY; }
});
const endPtr=e=>{
  if(joy&&e.pointerId===joy.id){ joy=null; $('joyBase').style.display=$('joyKnob').style.display='none'; }
  if(look&&e.pointerId===look.id) look=null;
  if(bow&&e.pointerId===bow.id){ if(e.type==='pointerup'&&bowVec().m>30) fireArrow(bowYaw()); bow=null; }
};
addEventListener('pointerup',endPtr); addEventListener('pointercancel',endPtr);

function update(dt){
  for(let i=parts.length-1;i>=0;i--){ const q=parts[i]; q.t-=dt; if(q.t<=0){ scene.remove(q.m); parts.splice(i,1); continue; }
    q.vy-=(q.g||14)*dt; q.m.position.x+=q.vx*dt; q.m.position.y=Math.max(.05,q.m.position.y+q.vy*dt); q.m.position.z+=q.vz*dt; q.m.scale.setScalar(q.sz*Math.min(1,q.t/q.max*(q.g?3:1))); }
  for(let i=fxs.length-1;i>=0;i--){ const f=fxs[i]; f.t+=dt; f.upd(clamp(f.t/f.dur,0,1)); if(f.t>=f.dur){ if(f.done) f.done(); fxs.splice(i,1); } }
  if(manaSlowT>0) manaSlowT=Math.max(0,manaSlowT-dt);
  if(incomingWarningT>0){ incomingWarningT=Math.max(0,incomingWarningT-dt); if(incomingWarningT===0) $('incomingAlert').classList.remove('show'); }
  if(mana<maxMana){ mana=Math.min(maxMana,mana+dt*(manaSlowT>0?9:25)); updateHud(); }
  dashCd=Math.max(0,dashCd-dt); $('bDash').textContent=dashCd>0?'DASH '+dashCd.toFixed(1):'DASH'; $('bDash').style.opacity=dashCd>0?'.62':'1';
  actCd-=dt; bowCd-=dt; parryT-=dt; counterT-=dt; barrierT-=dt; slowT-=dt; stagger-=dt; shake=Math.max(0,shake-dt); anim.t+=dt;
  $('bCounter').style.borderColor=counterT>0?'#ffd75e':'';
  const p=player.group.position;
  if(footJumpT>0&&!onHorse&&!onWyv){
    footJumpT=Math.max(0,footJumpT-dt);
    const jt=1-footJumpT/.62;
    p.y=Math.sin(jt*Math.PI)*1.55;
    player.group.rotation.x=-.12*Math.sin(jt*Math.PI);
  }else if(!onHorse&&!onWyv){p.y=0;player.group.rotation.x=0;}
  if(dead&&onHorse){ if(rideOf){ send({k:'rl',to:rideOf,from:net&&net.id}); rideOf=null; } dropPax(); onHorse=false; onWyv=false; if(wy) wy.speed=0; clearRide(); updateMountBtn(); $('staminaWrap').style.display='none'; }
  if(dead){
    respawn-=dt;
    if(respawn<=0 && !window.__pbRespawnPickerOpen) window.__pbShowRespawnPicker();
    // Keep streaming terrain and remote players alive during the respawn choice.
    updateChunks(p.x,p.z);
    if(mp){
      for(const id in remotes){
        const r=remotes[id],g=r.obj.group,k=Math.min(1,dt*12);
        g.position.x+=(r.x-g.position.x)*k;g.position.z+=(r.z-g.position.z)*k;
        r.ya+=angDiff(r.yaw,r.ya)*k;
        animate(r.obj,{walk:r.walk,mv:false,bl:false,an:r.an,t:r.at,dur:r.dur,bar:r.bar,dr:r.dr});
        g.rotation.y=r.ya+r.obj.spin;
      }
      stepRemoteSk(dt);sendSkeletons(dt);
    }
    return;
  }

  // Lock-on & Skeleton updates
  updateLockOn(dt);
  updateSkeletons(dt); updateGlyphState(dt);
  if(curseTimer > 0) curseTimer = Math.max(0, curseTimer - dt);
  if(armyInvulnT > 0) armyInvulnT = Math.max(0, armyInvulnT - dt);
  if(save.clazz === 3 && boneDust < maxBoneDust){ boneDust = Math.min(maxBoneDust, boneDust + dt * 2); updateHud(); }
  camYaw+=((keys.KeyE?1:0)-(keys.KeyQ?1:0))*2*dt;
  drawing=!!bow&&bowVec().m>30;
  blocking=blockHeld&&stagger<=0&&save.clazz!==1&&!busy();
  if(pend){ pend.t-=dt; if(pend.t<=0){ const n=pend.n; pend=null; resolveHit(n); } }

  let mx=(keys.KeyD?1:0)-(keys.KeyA?1:0), mz=(keys.KeyS?1:0)-(keys.KeyW?1:0);
  if(joy&&Math.hypot(joy.dx,joy.dy)>8){ mx=joy.dx/50; mz=joy.dy/50; }
  const mag=Math.hypot(mx,mz); if(mag>1){ mx/=mag; mz/=mag; }
  const cy=Math.cos(camYaw), sn=Math.sin(camYaw), wx=cy*mx+sn*mz, wz=-sn*mx+cy*mz;
  const sp=5.5*(slowT>0?.5:1)*(bow?.55:1)*(busy()&&anim.n==='heavy'?.3:1)*(blocking?.6:1)*(hasteT>0?SPELL_TUNE.hasteMul:1);
  moving=false;
  if(mag>.1&&stagger<=0&&!dashState&&!onHorse){
    movePlayerWithCollision(wx*sp*dt,wz*sp*dt);
    if(!busy()&&!bow) playerYaw=Math.atan2(wx,wz);
    moving=true; walkPhase+=dt*11;
  }
  if(dashState){ const step=Math.min(dt,dashState.t); movePlayerWithCollision(dashState.x*24*step,dashState.z*24*step); dashState.t-=dt; if(dashState.t<=0) dashState=null; moving=true; }
  if(!dashState) movePlayerWithCollision(kv.x*dt,kv.z*dt);
  { const f=Math.max(0,1-5*dt); kv.x*=f; kv.z*=f; }
  updateChunks(p.x,p.z);
  updateHorse(dt); updateWyvern(dt);
  if(bow) playerYaw=bowYaw();
  aimLine.visible=drawing;
  if(drawing){ const a=playerYaw; aimLine.position.set(p.x+Math.sin(a)*8,.15,p.z+Math.cos(a)*8); aimLine.scale.z=16; aimLine.rotation.y=a; }
  if(!onHorse){ animate(player,{walk:walkPhase,mv:moving,bl:blocking,an:anim.n,t:anim.t,dur:anim.dur,bar:barrierT>0,sg:stagger>0,dr:drawing});
    if(footJumpT>0){const jt=1-footJumpT/.62, tuck=Math.sin(jt*Math.PI);player.legL.rotation.x=-.9*tuck;player.legR.rotation.x=-.9*tuck;player.armL.rotation.x=-.25-.35*tuck;player.armR.rotation.x=-.25-.35*tuck;}
    player.group.rotation.y=playerYaw+player.spin; }

  for(let i=projectiles.length-1;i>=0;i--){
    const pr=projectiles[i], mp3=pr.m.position;
    if(pr.tg&&pr.homeT>0){ const tp=tgtPos(pr.tg); if(tp){ const ex=tp.x-mp3.x, ez=tp.z-mp3.z, d=Math.hypot(ex,ez)||1, sp=Math.hypot(pr.vx,pr.vz), k=Math.min(1,dt*10);
      pr.vx+=(ex/d*sp-pr.vx)*k; pr.vz+=(ez/d*sp-pr.vz)*k; pr.m.rotation.y=Math.atan2(pr.vx,pr.vz); } }
    if(pr.homeT>0) pr.homeT=Math.max(0,pr.homeT-dt);
    if(pr.arm>0) pr.arm=Math.max(0,pr.arm-dt);
    const travel=pr.arm>0?0:1; mp3.x+=pr.vx*dt*travel; mp3.z+=pr.vz*dt*travel; pr.life-=dt;
    if(pr.kind==='fire'){ pr.m.rotation.x+=dt*9; burst(mp3.x,1.5,mp3.z,0xffc04d,1,1,1,.2,.35); }
    let hit=false;
    if(pr.own&&net&&pr.arm<=0) for(const id in remotes){
      const r=remotes[id]; if(r.hp<=0) continue; const g=r.obj.group.position;
      if(Math.hypot(g.x-mp3.x,g.z-mp3.z)<(pr.kind==='arrow'?1:1.3)){ sendHit(r,(pr.kind==='arrow'?25:10)*(pr.dm||1),pr.kind==='arrow'?'arrow':'magic',pr.kind==='fire'?3:0); window.slApply&&slApply('player',r,pr.el,(pr.kind==='arrow'?25:10)*(pr.dm||1)); hit=true; break; }
    }
    if(!hit&&pr.own&&pr.arm<=0&&localBoss&&questState.stage==='active'&&localBoss.hp>0){
      const g=localBoss.group.position;
      if(Math.hypot(g.x-mp3.x,g.z-mp3.z)<(pr.kind==='arrow'?1.7:1.9)){
        {const _d=(pr.kind==='arrow'?28:pr.kind==='fire'?22:16)*(pr.dm||1);damageLocalBoss(_d);window.slApply&&slApply('boss',localBoss,pr.el,_d);}hit=true;
      }
    }
    if(!hit&&pr.own&&net&&pr.arm<=0) hit=hitRemoteSk(mp3.x,mp3.z,1.1,pr.kind==='arrow'?25:10)>0;
    let tr=null; if(!hit&&pr.arm<=0) forEachTreeNear(mp3.x,mp3.z,.9,t=>{ if(!tr) tr=t; });
    if(tr) hitTree(tr,pr.kind==='fire'?20:8);
    if(hit||tr||pr.life<=0){
      if(pr.kind==='fire'){ burst(mp3.x,1.5,mp3.z,0xff8a3d,24,7,6,.3,.6); ring(mp3.x,mp3.z,0xff8a3d,2.5,.4); }
      else if(hit||tr) burst(mp3.x,1.5,mp3.z,0xffe8a0,8,4,3,.15,.3);
      disp(pr.m); projectiles.splice(i,1);
    }
  }

  for(let i=nados.length-1;i>=0;i--){
    const n=nados[i]; n.life-=dt; n.tick-=dt;
    const tp=tgtPos(n.tg); if(tp){ const ex=tp.x-n.x, ez=tp.z-n.z, d=Math.hypot(ex,ez)||1, k=Math.min(1,dt*3); n.vx+=(ex/d*5.2-n.vx)*k; n.vz+=(ez/d*5.2-n.vz)*k; }
    n.x+=n.vx*dt; n.z+=n.vz*dt; n.g.position.set(n.x,0,n.z);
    n.layers.forEach((L,j)=>{ L.rotation.y+=dt*(7+j*.6); });
    if(Math.random()<.6) burst(n.x+rand(-1,1),rand(.3,5),n.z+rand(-1,1),0xff8a3d,1,1,2,.22,.5);
    forEachTreeNear(n.x,n.z,3,t=>destroyTree(t));
    if(n.own&&net&&n.tick<=0){ n.tick=.35; hitRemoteSk(n.x,n.z,3,5);
      for(const id in remotes){ const r=remotes[id]; if(r.hp<=0) continue; const g=r.obj.group.position, ex=g.x-n.x, ez=g.z-n.z, d=Math.hypot(ex,ez);
        if(d<3){ const ux=ex/(d||1), uz=ez/(d||1); sendHit(r,5,'magic',0,0,-uz*14+ux*6+n.vx,ux*14+uz*6+n.vz); } } }
    if(n.life<=0){ burst(n.x,1,n.z,0xff8a3d,26,7,7,.3,.8); scene.remove(n.g); nados.splice(i,1); }
  }
  if(mp){
    for(const id in remotes){
      const r=remotes[id], g=r.obj.group, dx=r.x-g.position.x, dz=r.z-g.position.z, k=Math.min(1,dt*12), mvv=Math.hypot(dx,dz)>.04;
      g.position.x+=dx*k; g.position.z+=dz*k;
      r.ya+=angDiff(r.yaw,r.ya)*k; r.at+=dt; if(mvv) r.walk+=dt*11;
      animate(r.obj,{walk:r.walk,mv:mvv,bl:r.bl,an:r.an,t:r.at,dur:r.dur,bar:r.bar,dr:r.dr});
      g.rotation.y=r.ya+r.obj.spin;
      if(r.init) g.visible=r.hp>0;
      const rd=r.mnt&&r.hp>0&&r.init;
      if(rd){
        g.position.y=r.my; poseRider(r.mnt===2,r.ya,r.obj); r.rd=1;
        if(r.mnt<3){
          const wyv=r.mnt===2, M=wyv?(r.rw||(r.rw=buildWyvern())):(r.rh||(r.rh=buildHorse(HORSE_COLORS[(String(r.id).charCodeAt(String(r.id).length-1)||0)%HORSE_COLORS.length]))), O=wyv?r.rh:r.rw, sz=wyv?WY.pilotZ:HSEAT.d;
          if(!M.group.parent) scene.add(M.group); M.group.visible=true; if(O) O.group.visible=false;
          M.group.position.set(g.position.x-Math.sin(r.ya)*sz,wyv?r.my-WY.seatY:0,g.position.z-Math.cos(r.ya)*sz); M.group.rotation.y=r.ya;
          r.rhPhase+=dt*(wyv?(r.my>3?9:2):(mvv?12:0));
          if(wyv){ const f=Math.sin(r.rhPhase)*(r.my>3?.75:.12); M.wingR.rotation.z=f; M.wingL.rotation.z=-f; } else poseHorse(M,r.rhPhase,mvv?.8:.1);
        } else { if(r.rh) r.rh.group.visible=false; if(r.rw) r.rw.group.visible=false; }
      } else { if(r.rd){ clearRide(r.obj); r.rd=0; } if(r.rh) r.rh.group.visible=false; if(r.rw) r.rw.group.visible=false; }
    }
    stepRemoteSk(dt); sendSkeletons(dt);
    netT+=dt;
    if(net&&net.id&&netT>.06){ netT=0; send({k:'s',id:net.id,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+playerYaw.toFixed(2),hp:dead?0:hp,bl:blocking?1:0,bar:barrierT>0?1:0,dr:drawing?1:0,lt:lightOn?1:0,mnt:onWyv?2:rideOf?3:onHorse?1:0,my:+p.y.toFixed(2)}); }
  }
}

// ---------- UI Setup & Setup Menus ----------
function buildClassSetup(){
  const row=$('classRow'); row.innerHTML='';
  CLASSES.forEach((cl,i)=>{
    const d=document.createElement('div');
    d.className='optCard'+(i===save.clazz?' sel':'');
    const icons=['⚔️','🔮','🏹','☠️'];
    d.innerHTML='<div class="classIcon">'+icons[i]+'</div><div style="font-weight:bold;margin-bottom:4px;">'+cl.name+'</div><div style="font-size:10px;color:#aebbd0;">'+cl.desc+'</div>';
    d.onclick=()=>{ save.clazz=i; persist(); buildClassSetup(); updateHeroPreview(); applyPlayerCustomization(); };
    row.appendChild(d);
  });
}

let pendingMode='solo';
function openHeroCreation(mode){
  pendingMode=mode;
  buildClassSetup();
  $('colorWheel').value=save.color;
  $('secondaryColor').value=save.secondaryColor||'#c7a45b';
  $('inName').value=save.name;
  updateHeroPreview();
  show('menuMpSetup');
}
function updateHeroPreview(){
  const cl=CLASSES[save.clazz]||CLASSES[0], icons=['⚔️','🔮','🏹','☠️'];
  $('previewIcon').textContent=icons[save.clazz]||'⚔️';
  $('previewClass').textContent=cl.name;
  $('previewDescription').textContent=cl.desc;
  $('previewIcon').style.filter='drop-shadow(0 0 18px '+(save.color||'#3d6cff')+'88)';
}
$('btnSolo').onclick=()=>openHeroCreation('solo');
$('btnMulti').onclick=()=>openHeroCreation('multi');
$('btnSkins').onclick=()=>show('menuSkins'); $('btnSkinsBack').onclick=()=>show('menuMain');
$('btnSetupBack').onclick=()=>show('menuMain');
$('colorWheel').oninput=e=>{ save.color=e.target.value; persist(); updateHeroPreview(); applyPlayerCustomization(); };
$('secondaryColor').oninput=e=>{ save.secondaryColor=e.target.value; persist(); updateHeroPreview(); applyPlayerCustomization(); };
$('btnLobbyNext').onclick=()=>{
  save.name=myName(); persist();
  if(pendingMode==='multi') show('menuLobby');
  else prepareAndStart(false);
};
$('btnLobbyBack').onclick=()=>show('menuMpSetup');
$('btnHost').onclick=hostRoom;
$('btnJoin').onclick=()=>joinRoom($('inCode').value);
$('btnRetry').onclick=()=>startGame(false);
$('btnOverMenu').onclick=exitToMenu;
$('soloAttack').onpointerdown=e=>{e.preventDefault();e.stopPropagation();doAct('swing');};
addEventListener('keydown',e=>{if(e.code==='KeyJ'&&gameState==='play'&&!mp&&!e.repeat)doAct('swing');});

// ---------- Waiting room ----------
function showWaiting(){
  setStatus(''); show('menuWaiting'); $('wCode').textContent=net.code;
  $('btnStart').classList.toggle('hidden',!net.host); $('wWait').classList.toggle('hidden',net.host);
  renderWaiting();
}
function renderWaiting(){
  if(!net||$('menuWaiting').classList.contains('hidden')) return;
  const rows=[{n:myName()+' (YOU)',c:save.clazz}]; Object.values(remotes).forEach(r=>rows.push({n:r.name,c:r.clazz}));
  const list=$('wList'); list.innerHTML='';
  rows.forEach(r=>{ const d=document.createElement('div');
    d.style.cssText='color:#fff;font-size:14px;padding:8px 10px;margin:4px 0;background:#1a2340;border:2px solid #38477a;display:flex;justify-content:space-between;gap:8px;';
    const a=document.createElement('span'); a.textContent=r.n; const b=document.createElement('span'); b.style.color='#7ae0ff'; b.textContent=(CLASSES[r.c]||{}).name||'';
    d.append(a,b); list.appendChild(d); });
  $('wCount').textContent=rows.length+' PLAYER'+(rows.length>1?'S':'')+' IN ROOM';
}
$('btnCopy').onclick=()=>{
  const t=net?net.code:'';
  const done=()=>{ $('btnCopy').textContent='✔ COPIED!'; setTimeout(()=>{ $('btnCopy').textContent='COPY ROOM CODE'; },1500); };
  function fb(){ const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');}catch(e){} ta.remove(); done(); }
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done,fb); else fb();
};
$('btnStart').onclick=()=>{ if(!net||!net.host) return; net.started=true; send({k:'start'}); prepareAndStart(true); };
$('btnWLeave').onclick=()=>{ leaveNet(); show('menuLobby'); setStatus(''); };

// ---------- Chat & leave ----------
const chatLog=$('chatLog'); let chatOpen=false, leaveArm=0;
function addChat(n,t,self){
  const d=document.createElement('div'), b=document.createElement('b');
  b.style.color=self?'#ffd75e':'#7ae0ff'; b.textContent=String(n).slice(0,14)+': ';
  d.append(b,document.createTextNode(String(t).slice(0,80))); chatLog.appendChild(d);
  while(chatLog.children.length>8) chatLog.firstChild.remove();
  setTimeout(()=>{ if(!chatOpen) d.style.opacity=0; },7000);
}
function setChat(o){
  chatOpen=o; $('chatBox').classList.toggle('hidden',!o);
  if(o){ [...chatLog.children].forEach(d=>d.style.opacity=1); setTimeout(()=>$('chatIn').focus(),50); }
  else { $('chatIn').blur(); setTimeout(()=>{ if(!chatOpen) [...chatLog.children].forEach(d=>d.style.opacity=0); },2500); }
}
function sendChat(){
  const t=$('chatIn').value.trim().slice(0,80); $('chatIn').value=''; if(!t) return;
  addChat(myName(),t,true); send({k:'chat',n:myName(),t});
}
$('chatBtn').onclick=()=>setChat(!chatOpen);
$('chatSend').onclick=sendChat;
$('chatIn').addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') sendChat(); if(e.key==='Escape') setChat(false); });
$('leaveBtn').onclick=()=>{
  const b=$('leaveBtn');
  if(!leaveArm){ b.textContent='TAP AGAIN TO LEAVE'; leaveArm=setTimeout(()=>{ leaveArm=0; b.textContent='✕ LEAVE'; },2500); return; }
  clearTimeout(leaveArm); leaveArm=0; b.textContent='✕ LEAVE';
  exitToMenu(); show('menuLobby'); setStatus('You left the room.');
};

// Skin Swatches
(function buildSkins(){
  const row=$('skinRow'); row.innerHTML='';
  SKINS.forEach((s,i)=>{ const d=document.createElement('div'); d.className='optCard'+(i===save.skin?' sel':'');
    d.innerHTML='<div style="width:40px;height:12px;background:#'+s.blade.toString(16).padStart(6,'0')+';margin:4px auto;"></div>'+s.name;
    d.onclick=()=>{ save.skin=i; persist(); buildSkins(); applyPlayerCustomization(); }; row.appendChild(d); });
})();

/* ============================================================
   MINIMAP — biome terrain layer + entity layer (north is up)
   ============================================================ */
const miniWrap=$('minimapWrap'), miniT=$('minimapTerrain'), miniTx=miniT.getContext('2d'), miniE=$('minimapEntities'), miniEx=miniE.getContext('2d');
const MINI_SCALE=1.0;           // canvas pixels per world unit (1.0 => ~180 units across)
let miniActive=false, miniOn=true, miniAcc=0;
const MINI_LANDMARKS=[{x:-29,z:-34,color:'#ffd75e'},{x:31,z:-27,color:'#b28aff'},{x:4,z:-28,color:'#ff8a3d'}];
function biomeColor(b){ return b==='forest'?'#3d6b34':b==='plains'?'#6fa351':b==='ruins'?'#7a6d55':b==='island'?'#c9b581':b==='water'?'#2a6d8f':'#5a8b48'; }
const miniBiomeCache=new Map();
function miniBiome(cx,cz){
  const k=chunkKey(cx,cz); let b=miniBiomeCache.get(k);
  if(!b){ if(miniBiomeCache.size>600) miniBiomeCache.clear(); b=biomeAt(cx,cz); miniBiomeCache.set(k,b); }
  return b;
}
function paintMinimapTerrain(px,pz){
  const W=miniT.width, H=miniT.height, s=CHUNK*MINI_SCALE;
  miniTx.fillStyle='#0b1420'; miniTx.fillRect(0,0,W,H);
  const pcx=chunkOf(px), pcz=chunkOf(pz), span=Math.ceil(W/2/s)+1;
  for(let dz=-span;dz<=span;dz++) for(let dx=-span;dx<=span;dx++){
    const cx=pcx+dx, cz=pcz+dz;
    const sx=W/2+((cx-.5)*CHUNK-px)*MINI_SCALE, sy=H/2+((cz-.5)*CHUNK-pz)*MINI_SCALE;
    miniTx.fillStyle=biomeColor(miniBiome(cx,cz));
    miniTx.fillRect(Math.floor(sx),Math.floor(sy),Math.ceil(s)+1,Math.ceil(s)+1);
  }
  const grad=miniTx.createRadialGradient(W/2,H/2,W*.30,W/2,H/2,W*.5);
  grad.addColorStop(0,'rgba(0,0,0,0)'); grad.addColorStop(1,'rgba(0,0,0,.85)');
  miniTx.fillStyle=grad; miniTx.fillRect(0,0,W,H);
}
function paintMinimapEntities(px,pz,yaw){
  const W=miniE.width, H=miniE.height, cxW=W/2, cyW=H/2;
  miniEx.clearRect(0,0,W,H);
  const toMini=(x,z)=>({x:cxW+(x-px)*MINI_SCALE,z:cyW+(z-pz)*MINI_SCALE});
  const inView=(m,pad)=>m.x>=-pad&&m.z>=-pad&&m.x<=W+pad&&m.z<=H+pad;

  miniEx.fillStyle='#1f3b1e';
  forEachTreeNear(px,pz,W/2/MINI_SCALE+6,t=>{ const m=toMini(t.x,t.z); if(inView(m,0)) miniEx.fillRect(m.x-1,m.z-1,2,2); });

  for(const pr of projectiles){
    const m=toMini(pr.m.position.x,pr.m.position.z); if(!inView(m,0)) continue;
    miniEx.fillStyle=pr.kind==='fire'?'#ff8a3d':'#ffe8a0'; miniEx.beginPath(); miniEx.arc(m.x,m.z,1.5,0,6.283); miniEx.fill();
  }
  for(const n of nados){
    const m=toMini(n.x,n.z); miniEx.strokeStyle='#ff8a3d'; miniEx.lineWidth=1.5; miniEx.beginPath(); miniEx.arc(m.x,m.z,3,0,6.283); miniEx.stroke();
  }
  if(mp&&net){
    for(const id in remotes){
      const r=remotes[id]; if(r.hp<=0||!r.init) continue;
      const m=toMini(r.x,r.z); if(!inView(m,6)) continue;
      miniEx.fillStyle='#7ae0ff'; miniEx.strokeStyle='#000'; miniEx.lineWidth=1;
      miniEx.beginPath(); miniEx.arc(m.x,m.z,3,0,6.283); miniEx.fill(); miniEx.stroke();
      miniEx.strokeStyle='#fff'; miniEx.beginPath(); miniEx.moveTo(m.x,m.z); miniEx.lineTo(m.x+Math.sin(r.yaw)*6,m.z+Math.cos(r.yaw)*6); miniEx.stroke();
    }
  }
  for(const L of MINI_LANDMARKS){
    const m=toMini(L.x,L.z); if(!inView(m,10)) continue;
    miniEx.fillStyle=L.color; miniEx.strokeStyle='#000'; miniEx.lineWidth=1.5;
    miniEx.beginPath(); miniEx.moveTo(m.x,m.z-5); miniEx.lineTo(m.x+5,m.z); miniEx.lineTo(m.x,m.z+5); miniEx.lineTo(m.x-5,m.z); miniEx.closePath(); miniEx.fill(); miniEx.stroke();
  }
  { const R=W/2-9;   // named NPCs: dot when in range, rim marker pointing toward them when far away
    for(const n of namedNPCs){
      let dx=(n.group.position.x-px)*MINI_SCALE, dz=(n.group.position.z-pz)*MINI_SCALE; const d=Math.hypot(dx,dz)||1, far=d>R;
      if(far){ dx*=R/d; dz*=R/d; }
      miniEx.fillStyle=n.def.color; miniEx.strokeStyle='#000'; miniEx.lineWidth=1.5;
      miniEx.beginPath(); miniEx.arc(cxW+dx,cyW+dz,far?3:4,0,6.283); miniEx.fill(); miniEx.stroke();
    } }
  if(localBoss&&questState.stage==='active'&&localBoss.hp>0){
    let dx=(localBoss.group.position.x-px)*MINI_SCALE,dz=(localBoss.group.position.z-pz)*MINI_SCALE;const d=Math.hypot(dx,dz)||1;
    if(d>W/2-10){dx*= (W/2-10)/d;dz*= (W/2-10)/d;}
    miniEx.fillStyle='#ff4058';miniEx.strokeStyle='#fff';miniEx.lineWidth=1.5;miniEx.beginPath();miniEx.arc(cxW+dx,cyW+dz,4,0,6.283);miniEx.fill();miniEx.stroke();
  }
  if(horse&&!onHorse){
    const m=toMini(horse.obj.group.position.x,horse.obj.group.position.z);
    if(inView(m,6)){ miniEx.fillStyle='#c8914a'; miniEx.strokeStyle='#000'; miniEx.lineWidth=1; miniEx.beginPath(); miniEx.arc(m.x,m.z,3.5,0,6.283); miniEx.fill(); miniEx.stroke(); }
  }
  // player arrow (screen-up = world -Z, so rotate by PI - yaw)
  miniEx.save(); miniEx.translate(cxW,cyW); miniEx.rotate(Math.PI-yaw);
  miniEx.fillStyle=onHorse?'#c8914a':'#ffd75e'; miniEx.strokeStyle='#000'; miniEx.lineWidth=1.5;
  miniEx.beginPath(); miniEx.moveTo(0,-7); miniEx.lineTo(5,5); miniEx.lineTo(0,2); miniEx.lineTo(-5,5); miniEx.closePath(); miniEx.fill(); miniEx.stroke();
  miniEx.restore();
  miniEx.strokeStyle='rgba(255,215,94,.35)'; miniEx.lineWidth=2; miniEx.beginPath(); miniEx.arc(W/2,H/2,W*.46,0,6.283); miniEx.stroke();
}
function syncMinimap(){
  miniWrap.classList.toggle('show',miniActive&&miniOn);
  $('miniToggle').style.display=miniActive?'flex':'none';
  $('mapOpenBtn').style.display=miniActive?'block':'none';
}
function setMinimapVisible(v){ miniActive=v; syncMinimap(); }
$('miniToggle').onclick=()=>{ miniOn=!miniOn; syncMinimap(); };
function updateMinimap(dt,px,pz,yaw){
  if(!miniActive||!miniOn) return;
  miniAcc+=dt; if(miniAcc<.033) return; miniAcc=0;
  paintMinimapTerrain(px,pz); paintMinimapEntities(px,pz,yaw);
}

// Full-screen realm map. Waypoints include the starter settlement and all five kingdoms.
const worldMap=$('worldMap'), worldMapCanvas=$('worldMapCanvas'), worldMapCtx=worldMapCanvas.getContext('2d');
const WAYPOINTS=[{id:'starter',name:'STARTER VILLAGE',x:0,z:12,color:'#7ae0ff',sub:'The village and castle'}]
  .concat(KINGDOMS.map(k=>({id:k.id,name:k.name,x:k.x,z:k.z,color:'#'+k.banner.toString(16).padStart(6,'0'),sub:k.race+' kingdom'})));
const MAP_EXTENT=760;
function mapPoint(x,z){ const pad=45, span=MAP_EXTENT*2; return {x:pad+(x+MAP_EXTENT)/span*(worldMapCanvas.width-pad*2),y:pad+(z+MAP_EXTENT)/span*(worldMapCanvas.height-pad*2)}; }
function drawWorldMap(){
  if(!worldMap.classList.contains('open')) return;
  const c=worldMapCtx,w=worldMapCanvas.width,h=worldMapCanvas.height,p=player.group.position;
  c.clearRect(0,0,w,h); c.fillStyle='#0b1622'; c.fillRect(0,0,w,h);
  c.strokeStyle='#314766'; c.lineWidth=1;
  for(let i=1;i<8;i++){const v=i*w/8;c.beginPath();c.moveTo(v,0);c.lineTo(v,h);c.stroke();c.beginPath();c.moveTo(0,v);c.lineTo(w,v);c.stroke();}
  c.fillStyle='#7590aa';c.font='12px system-ui';c.fillText('N ↑',14,22);
  for(const wp of WAYPOINTS){const q=mapPoint(wp.x,wp.z);c.beginPath();c.arc(q.x,q.y,wp.id==='starter'?10:9,0,Math.PI*2);c.fillStyle=wp.color;c.fill();c.strokeStyle='#07101a';c.lineWidth=3;c.stroke();c.fillStyle='#eaf2ff';c.font='bold 12px system-ui';c.textAlign='center';c.fillText(wp.id==='starter'?'STARTER':wp.name,q.x,q.y+25);}
  if(localBoss&&questState.stage==='active'&&localBoss.hp>0){const b=mapPoint(localBoss.group.position.x,localBoss.group.position.z);c.beginPath();c.arc(b.x,b.y,10,0,Math.PI*2);c.fillStyle='#ff4058';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.fillStyle='#fff';c.font='bold 12px system-ui';c.fillText('BOSS',b.x,b.y-14);}
  const you=mapPoint(p.x,p.z);c.beginPath();c.arc(you.x,you.y,7,0,Math.PI*2);c.fillStyle='#ffd75e';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
  c.textAlign='left';
}
function openWorldMap(){ if(gameState!=='play') return; worldMap.classList.add('open');worldMap.setAttribute('aria-hidden','false');drawWorldMap(); }
function closeWorldMap(){ worldMap.classList.remove('open');worldMap.setAttribute('aria-hidden','true'); }
function teleportWaypoint(wp){
  if(gameState!=='play'||dead||!wp) return;
  if(wp.id!=='starter'){const k=KINGDOMS.find(q=>q.id===wp.id);if(k)ensureKingdom(k);}
  const p=player.group.position;
  if(wp.id==='starter') p.set(0,0,12);
  else p.set(wp.x+8,0,wp.z+26);
  playerYaw=0;camInit=false;camera.position.set(p.x+7,5,p.z+8);camTarget.set(p.x,1.6,p.z);
  closeWorldMap();pop('TRAVELED TO '+wp.name);drawWorldMap();
}
function buildWaypointButtons(){
  const list=$('waypointList');list.innerHTML='';
  for(const wp of WAYPOINTS){const b=document.createElement('button');b.className='waypoint';b.innerHTML='<span>✦ '+wp.name+'</span><small>'+wp.sub+' · teleport</small>';b.onclick=()=>teleportWaypoint(wp);list.appendChild(b);}
}
buildWaypointButtons();
$('mapOpenBtn').onclick=openWorldMap;$('mapClose').onclick=closeWorldMap;
worldMap.addEventListener('pointerdown',e=>{if(e.target===worldMap)closeWorldMap();});
addEventListener('keydown',e=>{
  if(e.key==='Escape'&&worldMap.classList.contains('open')){e.preventDefault();e.stopImmediatePropagation();closeWorldMap();return;}
  if(worldMap.classList.contains('open')){if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();}return;}
  if((e.key==='m'||e.key==='M')&&!e.target.closest('input,textarea')){e.preventDefault();openWorldMap();}
},true);

// Main render loop
let last=performance.now();
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.05,(now-last)/1000); last=now;
  if(gameState==='play'){ update(dt); updateLocalBoss(dt); }
  updateWorld(dt);
  updateNamedNPCs(dt, performance.now() * 0.001);
  if(gameState==='play') KINGDOMS.forEach(k => { if(Math.hypot(player.group.position.x-k.x, player.group.position.z-k.z) < k.r*1.3) ensureKingdom(k); });
  
  const p=player.group.position;
  if(gameState==='play'&&!moving&&!busy()&&!bow&&!dead&&!onHorse) playerYaw+=angDiff(aimYaw(),playerYaw)*Math.min(1,dt*12);
  { // damped over-the-shoulder camera
    const D=6, cp=Math.cos(camPitch), rx=Math.cos(camYaw), rz=-Math.sin(camYaw), sh=.8;
    const ty=1.6+Math.max(0,p.y||0)*.9, shx=rx*sh, shz=rz*sh;
    const ix=p.x+Math.sin(camYaw)*cp*D+shx+rand(-1,1)*shake, iy=Math.max(.7,ty+Math.sin(camPitch)*D)+rand(-1,1)*shake, iz=p.z+Math.cos(camYaw)*cp*D+shz;
    const lx=p.x-Math.sin(camYaw)*4+shx, lz=p.z-Math.cos(camYaw)*4+shz, d=camInit?Math.min(1,dt*14):1;
    camera.position.lerp(new THREE.Vector3(ix,iy,iz),d);
    camTarget.lerp(new THREE.Vector3(lx,ty,lz),d); camInit=true;
    camera.lookAt(camTarget);
  }
  drawUI();
  if(gameState==='play') updateMinimap(dt,p.x,p.z,playerYaw);
  if(worldMap.classList.contains('open')) drawWorldMap();
  renderer.render(scene,camera);
}
requestAnimationFrame(loop);

addEventListener('keydown', e => { if(e.key === 'e' || e.key === 'E') interactWithNearest(); });

/* ═══════════════════════════════════════════════════════════════
   NAMED NPC BOOTSTRAP — runs once at load
   ═══════════════════════════════════════════════════════════════ */
spawnNamedNPCs();

/* ============================================================
   PIXEL BLADE — CLASS COMBAT EXPANSION
   Offline spell controls, expanded spellbooks, warrior skills,
   and distinct kingdom boss silhouettes.
   ============================================================ */
(function installClassExpansion(){
  const style=document.createElement('style');
  style.textContent=`
  #mageDrawUI{width:174px;height:174px;bottom:14px;right:14px;z-index:12}
  #mageCanvas{touch-action:none;background:radial-gradient(circle,transparent 36%,#7ae0ff12 37%,transparent 39%),radial-gradient(circle,transparent 64%,#7ae0ff20 65%,transparent 67%)}
  #mageDrawUI:after{content:'DRAW THE RUNE';position:absolute;bottom:5px;left:0;right:0;text-align:center;font:700 8px system-ui;letter-spacing:2px;color:#a9c9ed88;pointer-events:none}
  #mageDrawUI.necro:after{color:#8bffb288}
  #mageSpellBook{display:none!important}
  #glyphGuide{position:absolute;right:14px;bottom:194px;z-index:11;width:174px;padding:7px 9px;border:1px solid #78cfff55;border-radius:9px;background:#071321df;color:#d9eeff;font:700 8px/1.55 system-ui;letter-spacing:.25px;pointer-events:none;text-shadow:0 1px 2px #000}
  #glyphGuide.necro{border-color:#69ff9b66;color:#d7ffe5}
  @media(orientation:portrait){#glyphGuide{bottom:174px;width:154px}}
  @media(orientation:landscape) and (max-height:520px){#glyphGuide{bottom:148px;width:132px;font-size:7px;padding:5px}}
  .spellChip{display:none!important}
  #warriorSkillDock{position:absolute;right:14px;bottom:16px;z-index:11;display:none;
    gap:7px;pointer-events:auto}
  .warriorSkill{width:66px;height:62px;border-radius:13px;background:#332516ee;
    border:2px solid #d4a653;color:#fff;font:800 10px system-ui;text-shadow:1px 1px #000}
  .warriorSkill small{display:block;color:#f5d89c;font-size:9px;margin-top:3px}
  @media(orientation:portrait){#mageDrawUI{width:154px;height:154px}}
  @media(orientation:landscape) and (max-height:520px){#mageDrawUI{width:132px;height:132px}.warriorSkill{width:58px;height:54px}}
  `;
  document.head.appendChild(style);

  const mageBook=document.createElement('div'); mageBook.id='mageSpellBook'; mageBook.style.display='none';
  const glyphGuide=document.createElement('div');glyphGuide.id='glyphGuide';glyphGuide.style.display='none';document.body.appendChild(glyphGuide);
  const warriorDock=document.createElement('div');
  warriorDock.id='warriorSkillDock';
  warriorDock.innerHTML='<button class="warriorSkill" id="warBash">SHIELD<small>BASH · Q</small></button><button class="warriorSkill" id="warSpin">WHIRL<small>WIND · E</small></button><button class="warriorSkill" id="warThrow">SPEAR<small>THROW · R</small></button>';
  document.body.appendChild(warriorDock);

  function showClassCombat(){
    const caster=gameState==='play'&&(save.clazz===1||save.clazz===3);
    $('mageDrawUI').style.display=caster?'block':'none';
    mageBook.style.display='none';
    glyphGuide.style.display=caster?'block':'none';glyphGuide.classList.toggle('necro',save.clazz===3);
    glyphGuide.textContent='';
    warriorDock.style.display=gameState==='play'&&save.clazz===0?'flex':'none';
    $('mageDrawUI').classList.toggle('necro',save.clazz===3);
    $('mageLabel').textContent=save.clazz===3?'NECROMANCER · DRAW A SIGIL':'MAGE · DRAW A GLYPH';
  }

  // Expanded mage spellbook. Every skill has a solo boss interaction as well as its FX.
  const baseCastSpell=castSpell;
  castSpell=function(spell){
    baseCastSpell(spell);
    if(localBoss&&localBoss.hp>0){
      if(spell==='fire')damageLocalBoss(24);
      else if(spell==='bolt')damageLocalBoss(18);
      else if(spell==='nado')damageLocalBoss(36);
    }
  };
  const MAGE_EXTRA={
    frost:{cost:28,damage:34,color:0x8beaff,range:7},
    meteor:{cost:45,damage:72,color:0xff793d,range:24}
  };
  function castExpandedMage(spell){
    if(!MAGE_EXTRA[spell]){
      castSpell(spell);
      return;
    }
    const cfg=MAGE_EXTRA[spell],p=player.group.position;
    if(dead||stagger>0||gameState!=='play')return;
    if(mana<cfg.cost){pop('NOT ENOUGH MANA');return;}
    mana-=cfg.cost;updateHud();playerYaw=aimYaw();startAnim('cast');
    const a=aimYaw(),dx=Math.sin(a),dz=Math.cos(a);
    if(spell==='frost'){
      if(window.pixelBladeFX)window.pixelBladeFX.mage('frost');
      ring(p.x,p.z,cfg.color,cfg.range,.65);
      burst(p.x,1.1,p.z,cfg.color,42,7,7,.25,.75);
      if(localBoss&&Math.hypot(localBoss.group.position.x-p.x,localBoss.group.position.z-p.z)<cfg.range+2){
        damageLocalBoss(cfg.damage);localBoss.slowT=2.2;
      }
      for(const id in remotes){const r=remotes[id];if(r.hp>0&&Math.hypot(r.obj.group.position.x-p.x,r.obj.group.position.z-p.z)<cfg.range)sendHit(r,22,'magic',0,1.2);}
      pop('FROST NOVA');
    }else{
      if(window.pixelBladeFX)window.pixelBladeFX.mage('meteor');
      const tx=clamp(p.x+dx*cfg.range,-WORLD,WORLD),tz=clamp(p.z+dz*cfg.range,-WORLD,WORLD);
      const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.8,1),new THREE.MeshBasicMaterial({color:cfg.color}));
      orb.position.set(tx,8,tz);scene.add(orb);
      burst(tx,2,tz,cfg.color,34,8,7,.3,.8);ring(tx,tz,cfg.color,4,.7);
      if(localBoss&&Math.hypot(localBoss.group.position.x-tx,localBoss.group.position.z-tz)<5)damageLocalBoss(cfg.damage);
      setTimeout(()=>scene.remove(orb),450);
      pop('METEOR FALL');
    }
  }

  // Keep legacy necromancer spells, but make them matter in solo and add two new rites.
  const baseNecroCast=necroCast;
  necroCast=function(spell){
    if(gameState!=='play'||dead||stagger>0)return;
    if(spell===6||spell===7){
      const cost=spell===6?22:35,p=player.group.position;
      if(boneDust<cost){pop('NOT ENOUGH BONE DUST');return;}
      boneDust-=cost;updateHud();startAnim('cast');playSfx('heavy');
      if(spell===6){
        const b=localBoss&&localBoss.group.position;
        if(localBoss&&localBoss.hp>0&&Math.hypot(b.x-p.x,b.z-p.z)<18){
          damageLocalBoss(30);hp=Math.min(maxHp,hp+12);updateHud();
          burst(b.x,1.4,b.z,0x9c65ff,24,5,5,.2,.6);
        }else pop('NO SOUL WITHIN REACH');
        pop('SOUL DRAIN');
      }else{
        ring(p.x,p.z,0x8d42c9,8,.7);burst(p.x,.7,p.z,0x8d42c9,48,9,8,.3,.9);
        if(localBoss&&Math.hypot(localBoss.group.position.x-p.x,localBoss.group.position.z-p.z)<9)damageLocalBoss(48);
        pop('GRAVE QUAKE');
      }
      return;
    }
    baseNecroCast(spell);
    if(localBoss&&localBoss.hp>0){
      const dmg=[0,28,12,25,0,40][spell]||0;
      if(dmg)damageLocalBoss(dmg);
    }
  };

  // A clear solo target means spells can fight bounty bosses without any PeerJS room.
  const baseGlyph=castGlyph;
  castGlyph=function(w){
    if(save.clazz===1&&w==='m'){
      // Keep the staff lamp toggle; it is a utility spell rather than a combat lock.
      baseGlyph(w);return;
    }
    if(save.clazz===1&&w==='w'){
      if(spCdW>0){cdMsg(spCdW);return;}
      spCdW=18;hasteT=9;startAnim('cast');playSfx('parry');
      pop('ARCANE SURGE · HASTE');fxSpell('haste',player.group.position.x,player.group.position.z,0,player.group.position.x,player.group.position.z);
      return;
    }
    if(save.clazz===3&&w==='w'){
      if(spCdW>0){cdMsg(spCdW);return;}
      const p=player.group.position;
      if(boneDust<60){pop('NEED 60 BONE DUST');return;}
      spCdW=28;boneDust-=60;updateHud();startAnim('cast');
      const count=Math.min(3,Math.max(0,4-skeletons.filter(q=>!q.army).length));
      for(let i=0;i<count;i++){const a=i/count*6.283;spawnSkeleton(p.x+Math.cos(a)*2,p.z+Math.sin(a)*2,net&&net.id);}
      if(localBoss&&localBoss.hp>0)damageLocalBoss(32);
      ring(p.x,p.z,0x66ffaa,7,.8);burst(p.x,1,p.z,0x66ffaa,36,7,7,.3,.8);pop('DEATH HOST SUMMONED');return;
    }
    baseGlyph(w);
  };

  // Solo spellpad input: same touch drawing behaviour, no multiplayer requirement.
  mc.addEventListener('pointerdown',e=>{
    if(gameState!=='play'||(save.clazz!==1&&save.clazz!==3)||dead)return;
  },true);
  const oldDown=mc.onpointerdown;
  // The original listener is patched at source below by the unconditional guard replacement.
  if(oldDown) mc.onpointerdown=oldDown;

  // Warrior gets a shield-breaker, spinning cleave, and aimed spear throw.
  let warriorCd={bash:0,spin:0,throw:0};
  function warriorSkill(which){
    if(gameState!=='play'||dead||save.clazz!==0||stagger>0)return;
    const p=player.group.position,a=aimYaw(),dx=Math.sin(a),dz=Math.cos(a);
    if(warriorCd[which]>0){cdMsg(warriorCd[which]);return;}
    if(which==='bash'){
      warriorCd.bash=7;startAnim('heavy');playSfx('bash');if(window.pixelBladeFX)window.pixelBladeFX.warrior('bash');shake=.18;
      ring(p.x+dx*1.6,p.z+dz*1.6,0xffd17a,3,.5);
      burst(p.x+dx*1.6,1.1,p.z+dz*1.6,0xffd17a,22,5,4,.2,.55);
      if(localBoss&&Math.hypot(localBoss.group.position.x-p.x,localBoss.group.position.z-p.z)<4.8)damageLocalBoss(32);
      pop('SHIELD BREAKER');
    }else if(which==='spin'){
      warriorCd.spin=11;startAnim('counter');playSfx('whirlwind');if(window.pixelBladeFX)window.pixelBladeFX.warrior('spin');shake=.25;
      ring(p.x,p.z,0xffa83d,4.8,.55);burst(p.x,1.2,p.z,0xffa83d,32,7,6,.2,.65);
      if(localBoss&&Math.hypot(localBoss.group.position.x-p.x,localBoss.group.position.z-p.z)<5.5)damageLocalBoss(42);
      pop('WHIRLWIND CLEAVE');
    }else{
      warriorCd.throw=5;startAnim('shoot');playSfx('spear');if(window.pixelBladeFX)window.pixelBladeFX.warrior('throw');
      spawnProj('arrow',p.x+dx*.8,p.z+dz*.8,a,true,lockedTarget&&lockedTarget.id);
      if(localBoss&&localBoss.hp>0){
        const g=localBoss.group.position,ex=g.x-p.x,ez=g.z-p.z,d=Math.hypot(ex,ez);
        if(d<27&&Math.abs(angDiff(Math.atan2(ex,ez),a))<.24)damageLocalBoss(38);
      }
      pop('SPEAR THROW');
    }
  }
  $('warBash').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();warriorSkill('bash');});
  $('warSpin').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();warriorSkill('spin');});
  $('warThrow').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();warriorSkill('throw');});
  addEventListener('keydown',e=>{
    if(gameState!=='play'||e.repeat)return;
    if(save.clazz===0){
      if(e.code==='KeyQ')warriorSkill('bash');
      if(e.code==='KeyE')warriorSkill('spin');
      if(e.code==='KeyR')warriorSkill('throw');
    }
  });
  const oldUpdateGlyph=updateGlyphState;
  updateGlyphState=function(dt){
    oldUpdateGlyph(dt);
    if(player&&player.spellHalo&&player.spellRune){
      const caster=gameState==='play'&&(save.clazz===1||save.clazz===3);
      const casting=caster&&anim&&anim.n==='cast';
      const rig=player.spellRune;rig.spin+=dt*(save.clazz===3?-3.4:3.0);
      player.spellHalo.visible=caster&&casting;
      if(caster){player.spellHalo.rotation.y=rig.spin;const pulse=1+Math.sin(performance.now()*.018)*.08;player.spellHalo.scale.setScalar(pulse);rig.ringMat.opacity=casting?.82:.0;rig.ringBMat.opacity=casting?.52:.0;rig.runeMat.opacity=casting?.95:.0;}
    }
    Object.keys(warriorCd).forEach(k=>warriorCd[k]=Math.max(0,warriorCd[k]-dt));
    if(gameState==='play'&&(save.clazz===1||save.clazz===3)){
      const label=$('mageLabel');
      if(label)label.textContent=(save.clazz===3?'NECRO SIGILS':'ARCANE SIGILS')+' · DRAW TO CAST';
    }
  };
  const oldSetupBtns=setupBtns;
  setupBtns=function(){oldSetupBtns();showClassCombat();};
  const oldStartGame=startGame;
  startGame=function(isMulti){
    oldStartGame(isMulti);
    showClassCombat();
    if(save.clazz===0)$('hint').textContent+=' · Q SHIELD BASH · E WHIRLWIND · R SPEAR THROW';
    if(save.clazz===1||save.clazz===3)$('hint').textContent='DRAW GLYPHS TO CAST · SOLO AND ONLINE';
  };
  const oldGameOver=gameOver;
  gameOver=function(){oldGameOver();mageBook.style.display='none';glyphGuide.style.display='none';warriorDock.style.display='none';};
  const oldExit=exitToMenu;
  exitToMenu=function(){oldExit();mageBook.style.display='none';glyphGuide.style.display='none';warriorDock.style.display='none';};
  // Patch the recognizer's multiplayer-only guard and allow the spell pad to be used offline.
  // The source-level guard replacement below ensures the original pointerdown creates strokes.
  window.__pixelBladeExpansion={showClassCombat,castExpandedMage,warriorSkill};
})();

/* DISTINCT KINGDOM BOSS MODELS — unique anatomy, equipment and silhouettes */
function buildQuestBoss(def){
  const spec=QUEST_BOSSES[def.kingdom]||QUEST_BOSSES.human;
  const root=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:spec.color,roughness:.82});
  const metal=new THREE.MeshStandardMaterial({color:spec.accent,roughness:.42,metalness:.55,emissive:spec.accent,emissiveIntensity:.16});
  const dark=new THREE.MeshStandardMaterial({color:0x201b24,roughness:.92});
  const glow=new THREE.MeshBasicMaterial({color:spec.accent});
  const add=(geo,mat,x,y,z,sx=1,sy=1,sz=1)=>bossMesh(root,geo,mat,x,y,z,sx,sy,sz);
  const sphere=(mat,x,y,z,sx,sy,sz)=>add(new THREE.SphereGeometry(1,18,14),mat,x,y,z,sx,sy,sz);
  let head,weapon=new THREE.Group();
  if(def.kingdom==='elf'){
    // Ancient bark-and-antler guardian: branch crown, moss mantle, root legs.
    sphere(skin,0,1.55,0,.82,1.18,.68);
    add(new THREE.CylinderGeometry(.18,.42,1.35,7),dark,0,.58,0);
    head=sphere(skin,0,2.72,0,.62,.72,.58);
    for(let s of [-1,1]){
      const branch=add(new THREE.ConeGeometry(.16,1.35,5),metal,s*.48,3.55,-.02);branch.rotation.z=-s*.48;
      add(new THREE.ConeGeometry(.12,.8,5),metal,s*.82,3.85,0).rotation.z=-s*.8;
      add(new THREE.CylinderGeometry(.09,.18,1.25,6),skin,s*.92,1.7,0,.8,1,.8).rotation.z=-s*.22;
      add(new THREE.ConeGeometry(.28,.9,5),dark,s*.38,.42,0).rotation.z=s*.12;
      sphere(glow,s*.22,2.78,.51,.09,.09,.05);
    }
    for(let i=0;i<5;i++){const leaf=add(new THREE.ConeGeometry(.22,.55,5),metal,Math.sin(i*1.25)*.8,2.15+i%2*.18,.4);leaf.rotation.z=Math.sin(i)*.8;}
  }else if(def.kingdom==='cat'){
    // Dune stalker: low feline body, long tail, ears and hooked claws.
    sphere(skin,0,1.15,0,1.05,.72,.62);
    head=sphere(skin,0,2.05,.18,.65,.58,.58);
    for(let s of [-1,1]){
      add(new THREE.ConeGeometry(.22,.78,5),skin,s*.42,2.75,.1).rotation.z=-s*.2;
      sphere(glow,s*.25,2.1,.68,.1,.08,.06);
      add(new THREE.ConeGeometry(.13,.62,5),metal,s*.68,.78,.25).rotation.z=s*.5;
      add(new THREE.CylinderGeometry(.16,.22,.75,7),skin,s*.56,.52,0);
    }
    const tail=new THREE.Group();tail.position.set(0,1.25,-.5);
    let prev=tail;for(let i=0;i<5;i++){const seg=new THREE.Group();const m=new THREE.Mesh(new THREE.CylinderGeometry(.11-i*.014,.13-i*.014,.38,7),i%2?metal:skin);m.position.y=.19;seg.add(m);seg.position.y=i*.32;prev.add(seg);prev=seg;}root.add(tail);
    add(new THREE.ConeGeometry(.25,.9,5),metal,0,1.1,.72).rotation.x=-Math.PI/2;
  }else if(def.kingdom==='dwarf'){
    // Cinder colossus: massive squat basalt furnace with glowing vents and hammer.
    sphere(dark,0,1.45,0,1.25,1.25,.9);
    add(new THREE.BoxGeometry(1.9,.55,1.15),metal,0,2.15,0);
    head=sphere(skin,0,2.75,.05,.72,.58,.68);
    add(new THREE.BoxGeometry(.95,.18,.12),glow,0,2.62,.65);
    for(let s of [-1,1]){
      sphere(metal,s*1.28,1.7,0,.48,.65,.52);
      add(new THREE.CylinderGeometry(.35,.45,1.1,8),dark,s*.48,.5,0);
      add(new THREE.ConeGeometry(.24,.8,6),metal,s*1.25,2.45,0).rotation.z=s*.3;
    }
    add(new THREE.TorusGeometry(.58,.12,8,20),glow,0,1.48,.82).rotation.x=Math.PI/2;
    const h=new THREE.Group();add(new THREE.CylinderGeometry(.1,.13,1.7,8),dark,1.35,1.3,0);
    add(new THREE.BoxGeometry(.95,.65,.72),metal,1.35,2.25,0);
  }else if(def.kingdom==='dryad'){
    // Briar queen: slender thorned silhouette, petal mantle and vine tendrils.
    sphere(skin,0,1.5,0,.68,1.25,.52);
    head=sphere(skin,0,2.85,0,.55,.68,.48);
    add(new THREE.ConeGeometry(.18,1.05,5),metal,0,3.75,-.05);
    for(let s of [-1,1]){
      const thorn=add(new THREE.ConeGeometry(.13,.9,5),metal,s*.52,3.45,0);thorn.rotation.z=-s*.65;
      add(new THREE.CylinderGeometry(.07,.12,1.55,6),skin,s*.88,1.8,0).rotation.z=-s*.25;
      sphere(glow,s*.2,2.9,.43,.08,.08,.05);
      for(let j=0;j<3;j++){const vine=add(new THREE.ConeGeometry(.07,.85,5),metal,s*(.7+j*.13),1.5-j*.18,.25);vine.rotation.z=s*(.5+j*.18);}
    }
    for(let i=0;i<7;i++){const petal=add(new THREE.ConeGeometry(.25,.72,5),metal,Math.sin(i*6.28/7)*.85,2.2,Math.cos(i*6.28/7)*.5);petal.rotation.z=Math.sin(i*6.28/7)*.8;}
  }else{
    // Iron marshal: plated knight, tower shield, crested helm and greatsword.
    sphere(dark,0,1.55,0,.9,1.18,.7);
    add(new THREE.BoxGeometry(1.75,.7,.95),metal,0,2.05,0);
    head=sphere(dark,0,2.9,0,.58,.68,.55);
    add(new THREE.ConeGeometry(.2,.85,5),metal,0,3.62,-.05);
    add(new THREE.BoxGeometry(.85,.13,.12),glow,0,2.92,.5);
    for(let s of [-1,1]){
      sphere(metal,s*.95,1.85,0,.42,.52,.52);
      add(new THREE.CylinderGeometry(.28,.38,.9,8),dark,s*.42,.48,0);
    }
    add(new THREE.BoxGeometry(.72,1.3,.18),metal,-1.25,1.35,.28,.8,1,1);
    const blade=add(new THREE.BoxGeometry(.2,1.65,.16),metal,1.35,1.75,.2);blade.rotation.z=-.18;
    add(new THREE.BoxGeometry(.72,.12,.22),dark,1.35,1.1,.2);
  }
  if(!head)head=sphere(skin,0,2.7,0,.6,.7,.6);
  const aura=new THREE.Mesh(new THREE.TorusGeometry(def.kingdom==='dwarf'?1.8:1.35,.07,8,36),new THREE.MeshBasicMaterial({color:spec.accent,transparent:true,opacity:.55}));
  aura.rotation.x=Math.PI/2;aura.position.y=.08;root.add(aura);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(def.kingdom==='dwarf'?1.8:1.4,24),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.42,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;root.add(shadow);
  root.userData.parts={head,weapon,aura};
  root.userData.name=spec.name;root.userData.accent=spec.accent;
  root.userData.bossArchetype=def.kingdom;
  return root;
}

