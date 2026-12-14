import * as THREE from 'three';
const V=(x,y,z)=>new THREE.Vector3(x,y,z),PI=Math.PI,Y=V(0,1,0);
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t,C=h=>{const c=new THREE.Color(h);return [c.r,c.g,c.b]},cmix=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const h3=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)};
function n3(x,y,z){const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),u=sm(0,1,x-ix),v=sm(0,1,y-iy),w=sm(0,1,z-iz);
  const q=(a,b,c)=>mix(mix(h3(ix+a,iy+b,iz+c),h3(ix+a+1,iy+b,iz+c),u),mix(h3(ix+a,iy+b+1,iz+c),h3(ix+a+1,iy+b+1,iz+c),u),v);
  return mix(q(0,0,0),q(0,0,1),w);}
const VARS=[
 {name:'Bay',coat:0x8a4a26,pts:0x17120f,hair:0x17120f,sock:0,blaze:0,pat:'',s:1,bt:1,ll:1,mm:1,tm:1},
 {name:'Black',coat:0x131316,pts:0x0c0c0e,hair:0x0c0c0e,sock:0,blaze:1,pat:'',s:1.05,bt:1.06,ll:1,mm:1.2,tm:1.1},
 {name:'Palomino',coat:0xd9a85a,pts:0xc79a55,hair:0xf3ead2,sock:0,blaze:1,pat:'',s:1,bt:1,ll:1,mm:1.2,tm:1.1},
 {name:'Grey dapple',coat:0xb4b8bd,pts:0x6d7075,hair:0xe2e4e8,sock:0,blaze:0,pat:'dapple',s:1,bt:1,ll:1,mm:1.1,tm:1.1},
 {name:'Pinto',coat:0x7a3b1e,pts:0x3b2415,hair:0x3b2415,sock:1,blaze:1,pat:'pinto',s:1,bt:1,ll:1,mm:1,tm:1},
 {name:'Draft',coat:0x9c4a1f,pts:0xf2ede4,hair:0xefe6d2,sock:1,blaze:1,pat:'',s:1.12,bt:1.2,ll:.92,mm:1.4,tm:1.2},
 {name:'Pony',coat:0x6b4a32,pts:0x2a1c12,hair:0x1c140f,sock:0,blaze:0,pat:'',s:.68,bt:1.2,ll:.8,mm:1.9,tm:1.5},
 {name:'Arabian',coat:0xe9e6df,pts:0xd8d4cb,hair:0xe9e6df,sock:0,blaze:0,pat:'',s:.98,bt:.88,ll:1.06,mm:1.2,tm:1.3}
];
function grid(R,Cn,fn,mat){
  const g=new THREE.BufferGeometry(),pos=new Float32Array((R+1)*(Cn+1)*3),idx=[];
  for(let i=0;i<=R;i++)for(let j=0;j<=Cn;j++){const p=fn(i/R,j/Cn*2*PI);pos.set([p.x,p.y,p.z],(i*(Cn+1)+j)*3);}
  for(let i=0;i<R;i++)for(let j=0;j<Cn;j++){const a=i*(Cn+1)+j,b=a+Cn+1;idx.push(a,b,a+1,b,b+1,a+1);}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(pos.length),3));
  g.setIndex(idx);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.castShadow=true;return m;
}
function loft(path,rw,rh,R,Cn,mat){
  return grid(R,Cn,(u,a)=>{
    const P=path(u),T=path(Math.min(1,u+.01)).sub(path(Math.max(0,u-.01))).normalize(),N=T.clone().cross(Y).normalize(),B=N.clone().cross(T);
    return P.addScaledVector(N,Math.cos(a)*rw(u)).addScaledVector(B,Math.sin(a)*rh(u));},mat);
}
function paint(m,fn){const g=m.geometry,p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  for(let i=0;i<p.count;i++){const k=fn(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));c.setXYZ(i,k[0],k[1],k[2]);}c.needsUpdate=true;}
const ball=new THREE.SphereGeometry(1,14,10),cone=new THREE.ConeGeometry(1,1,6),bgeo=new THREE.CylinderGeometry(.6,1,1,8);
function setBone(m,a,b,r){const d=b.clone().sub(a),l=d.length();m.position.copy(a).addScaledVector(d,.5);m.scale.set(r,l,r);m.quaternion.setFromUnitVectors(Y,d.normalize());}
const saddleOn=true;
const K=[0,.04,.12,.3,.45,.6,.72,.85,.97,1],RY=[.05,.45,.58,.62,.6,.55,.48,.37,.25,.05],RW=[.04,.4,.5,.5,.46,.34,.2,.17,.15,.04];
const prof=(vals,u)=>{for(let i=1;i<K.length;i++)if(u<=K[i])return mix(vals[i-1],vals[i],sm(K[i-1],K[i],u));return vals[vals.length-1];};
const caps=u=>Math.sqrt(Math.max(0,1-Math.pow(Math.max(0,(.08-u)/.08),2)))*Math.sqrt(Math.max(0,1-Math.pow(Math.max(0,(u-.94)/.06),2)));

function createHorse(v){
  const root=new THREE.Group(),bodyG=new THREE.Group(),s=v.s,yo=(v.ll-1)*1.66;
  root.add(bodyG);root.scale.setScalar(s);bodyG.position.y=yo;
  const skin=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.05});
  const spine=new THREE.CatmullRomCurve3([V(-1.4,1.6,0),V(-.9,1.72,0),V(0,1.7,0),V(.85,1.74,0),V(1.2,1.85,0),V(1.5,2.12,0),V(1.8,2.45,0),V(1.97,2.62,0)]);
  const body=loft(u=>spine.getPointAt(u),u=>prof(RW,u)*v.bt,u=>prof(RY,u)*(.6+.4*v.bt),90,20,skin);
  const head=new THREE.CatmullRomCurve3([V(1.9,2.62,0),V(2.2,2.46,0),V(2.46,2.23,0),V(2.68,2.02,0)]);
  const hd=loft(u=>head.getPointAt(u),u=>.16*(1-.35*sm(.2,1,u))*caps(u),u=>(.27*(1-.48*sm(.15,1,u))+.04*Math.exp(-Math.pow((u-.3)/.15,2)))*caps(u),30,16,skin);
  const cc=C(v.coat),pc=C(v.pts),wc=C(0xf1ece4);
  const coat=(x,y,z,nx,ny)=>{let c=cc;
    if(v.pat==='dapple')c=cmix(c,cmix(cc,pc,.5),sm(.5,.68,n3(x*7,y*7,z*7))*.7);
    if(v.pat==='pinto')c=cmix(c,wc,sm(.48,.56,n3(x*1.3+3,y*1.5,z*1.3)));
    c=cmix(c,c.map(q=>Math.min(1,q*1.3)),sm(.2,.9,-ny)*.5);
    const f=.94+.06*n3(x*40,y*40,z*40);return c.map(q=>q*f);};
  paint(body,coat);
  paint(hd,(x,y,z,nx,ny)=>{let c=coat(x,y,z,nx,ny);c=cmix(c,pc,sm(2.4,2.75,x)*.85);if(v.blaze&&Math.abs(z)<.05&&ny>.1&&x>2)c=wc;return c;});
  const dock=new THREE.CatmullRomCurve3([V(-1.28,1.84,0),V(-1.6,1.84,0),V(-1.86,1.68,0),V(-2,1.4,0)]);
  const tl=loft(u=>dock.getPointAt(u),u=>.12*(1-.6*u),u=>.13*(1-.6*u),20,10,skin);paint(tl,coat);
  // tail swings from its base
  const tailBase=V(-1.28,1.84,0),tailG=new THREE.Group();tailG.position.copy(tailBase);tl.position.copy(tailBase).negate();tailG.add(tl);
  bodyG.add(body,hd,tailG);
  const em=new THREE.MeshStandardMaterial({color:0x100806,roughness:.1}),dk=new THREE.MeshBasicMaterial({color:0x0a0606});
  const add=(g,m,x,y,z,sx,sy,sz)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);bodyG.add(o);return o;};
  [-1,1].forEach(d=>{
    add(ball,em,2.17,2.5,d*.16,.04,.04,.03);add(ball,dk,2.67,2.06,d*.085,.025,.02,.02);
    const ear=add(cone,new THREE.MeshStandardMaterial({color:v.coat,roughness:.6}),1.95,2.91,d*.1,.06,.24,.045);ear.quaternion.setFromUnitVectors(Y,V(.15,1,d*.35).normalize());
  });

  // saddle: pad, leather seat, girth and stirrups, shaped to this horse's back
  const saddle=new THREE.Group();bodyG.add(saddle);saddle.visible=saddleOn;
  const lmat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.6,side:THREE.DoubleSide});
  const at=x=>{let u=0;while(u<1&&spine.getPointAt(u).x<x)u+=.005;return {y:spine.getPointAt(u).y,ry:prof(RY,u)*(.6+.4*v.bt),rw:prof(RW,u)*v.bt};};
  const sheet=(x0,x1,spread,off,color,lip)=>saddle.add(grid(14,18,(i,a)=>{const x=mix(x0,x1,i),b=at(x),th=(a/(2*PI)-.5)*2*spread,o=off+lip*Math.pow(Math.abs(i-.5)*2,3)*Math.max(0,Math.cos(th*2));
    return V(x,b.y+Math.cos(th)*(b.ry+o),-Math.sin(th)*(b.rw+o));},lmat(color)));
  sheet(-.22,.74,1.5,.025,0xa3242b,0);
  sheet(-.12,.62,1.05,.055,0x5a3218,.13);
  sheet(.2,.3,PI,.035,0x2a180d,0);
  [-1,1].forEach(d=>{const b=at(.3),z=d*(b.rw+.11);
    const strap=new THREE.Mesh(new THREE.BoxGeometry(.07,.62,.025),lmat(0x2a180d));strap.position.set(.3,b.y+.12,z);
    const iron=new THREE.Mesh(new THREE.TorusGeometry(.1,.022,8,16),new THREE.MeshStandardMaterial({color:0xc9ccd1,metalness:.7,roughness:.3}));iron.position.set(.3,b.y-.28,z);
    saddle.add(strap,iron);});

  // grip handle at the front of the seat, with reins running to the mouth
  const hb=at(.6),hy=hb.y+hb.ry+.17;
  const grip=new THREE.Mesh(new THREE.TorusGeometry(.14,.035,10,20,PI),lmat(0x1d1109));grip.position.set(.6,hy,0);grip.rotation.y=PI/2;saddle.add(grip);
  [-1,1].forEach(d=>{
    const path=new THREE.CatmullRomCurve3([V(2.5,2.1,d*.14),V(1.9,2.2,d*.3),V(1.15,2.28,d*.33*v.bt),V(.6,hy+.03,d*.14)]);
    saddle.add(new THREE.Mesh(new THREE.TubeGeometry(path,30,.016,6),lmat(0x1d1109)));
  });

  // legs (two-bone IK, planted in world space)
  const lm=new THREE.MeshStandardMaterial({color:v.pat==='pinto'?0xf1ece4:v.coat,roughness:.5}),
    sk=new THREE.MeshStandardMaterial({color:v.sock?0xf1ece4:v.pts,roughness:.5}),hm=new THREE.MeshStandardMaterial({color:v.sock?0xb9aea0:0x1a1410,roughness:.4});
  const mk=(g,m)=>{const o=new THREE.Mesh(g,m);o.castShadow=true;root.add(o);return o;};
  const seg=(r1,r2,m)=>mk(new THREE.CylinderGeometry(r2,r1,1,12),m);
  const joint=(r,m)=>{const o=mk(ball,m);o.scale.setScalar(r);return o;};
  const legs=[[1,1],[1,-1],[-1,1],[-1,-1]].map(([f,d])=>{const F=f>0;return {F,d,x:F?.95:-1.02,
    m1:mk(ball,lm),m2:mk(ball,lm),
    u:seg(F?.15:.19,.09,lm),k:joint(.095,sk),l:seg(.082,.067,sk),fb:joint(.082,sk),p:seg(.065,.075,sk),h:seg(.12,.082,hm),fw:null,st:-1};});
  // muscle: flattened oval running between two joints, mostly buried in the body
  const muscle=(m,a,b,rx,rz)=>{setBone(m,a,b,1);m.scale.set(rx,a.distanceTo(b)*.68,rz);};

  // hair strands: simulated in world space, drawn as camera-facing ribbons
  const strands=[],hc=C(v.hair);
  function addS(rootP,dir,n,seg,w,k){strands.push({root:rootP,dir:dir.normalize(),n,seg:seg*s,w:w*s,k,
    nodes:Array.from({length:n+1},()=>V(0,0,0)),prev:Array.from({length:n+1},()=>V(0,0,0)),init:false,tone:.85+Math.random()*.25});}
  // point on the top surface of the neck
  const crest=(u,z)=>{const P=spine.getPointAt(u),T=spine.getTangentAt(u),ry=prof(RY,u)*(.6+.4*v.bt)*.96;return V(P.x-T.y*ry,P.y+T.x*ry,z);};
  // short layer covering the whole top of the neck, so no bare strip
  for(let i=0;i<70;i++){const u=.98-.38*i/69,z=(Math.random()-.5)*.13;
    addS(crest(u,z),V(-.8,.35,z*5),4,.2*Math.min(1.4,v.mm)/4,.08,.16);}
  for(let i=0;i<75;i++){const side=i%2?1:-1,u=.97-.37*i/74,P=spine.getPointAt(u),ry=prof(RY,u)*(.6+.4*v.bt),r=Math.random();
    addS(crest(u,side*.05),V(-.25+(r-.5)*.3,-.45,side*(1+r*.3)),6,  .55*v.mm/6,.085,.09);}
  // forelock: starts between the ears and falls forward over the forehead
  for(let i=0;i<23;i++){const z=(Math.random()-.5)*.14;
    addS(V(1.96+Math.random()*.08,2.89,z),V(.9,-.38,z*2.5),5,(.08+Math.random()*.025)*Math.min(1.3,v.mm),.055,.22);}
  for(let i=0;i<55;i++){const r=Math.random();
    addS(dock.getPointAt(.82+r*.18).add(V(0,0,(Math.random()-.5)*.08)).sub(tailBase),V(-.35,-.9,(r-.5)*.35),9,1.2*v.tm/9,.09,.045);strands[strands.length-1].g=tailG;}
  const vc=strands.reduce((a,t)=>a+(t.n+1)*2,0),pos=new Float32Array(vc*3),col=new Float32Array(vc*3),idx=[];
  let o=0;strands.forEach(t=>{t.o=o;for(let j=0;j<=t.n;j++){const c=cmix(hc.map(q=>q*.7*t.tone),hc.map(q=>Math.min(1,q*1.15*t.tone)),j/t.n);
    for(let e=0;e<2;e++)col.set(c,(o+j*2+e)*3);}
    for(let j=0;j<t.n;j++){const a=o+j*2;idx.push(a,a+1,a+2,a+2,a+1,a+3);}o+=(t.n+1)*2;});
  const hg=new THREE.BufferGeometry();hg.setAttribute('position',new THREE.BufferAttribute(pos,3));hg.setAttribute('color',new THREE.BufferAttribute(col,3));hg.setIndex(idx);
  const hair=new THREE.Mesh(hg,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,side:THREE.DoubleSide}));hair.frustumCulled=false;

  // solid shapes the hair rests on (neck, body, head), so it never passes through
  const solids=[];
  for(let i=0;i<=22;i++){const u=.03+.95*i/22;solids.push([spine.getPointAt(u),prof(RY,u)*(.6+.4*v.bt),prof(RW,u)*v.bt+.015]);}
  for(let i=0;i<=4;i++){const u=.1+.7*i/4;solids.push([head.getPointAt(u),.25*(1-.45*u),.17]);}
  const inv=new THREE.Matrix4(),q3=V(0,0,0);
  function collide(p){
    q3.copy(p).applyMatrix4(inv);let hit=false;
    for(const [c,ry,rw] of solids){const x=q3.x-c.x,y=q3.y-c.y,z=q3.z-c.z,d=Math.hypot(x/ry,y/ry,z/rw);
      if(d<1&&d>.001){q3.set(c.x+x/d,c.y+y/d,c.z+z/d);hit=true;}}
    if(hit)p.copy(q3).applyMatrix4(bodyG.matrixWorld);
  }
  let ph=0,act=null,ak=0;
  function update(t,dt,speed,camPos){
    root.updateMatrixWorld(true);
    const gt=speed>3?2:0,G=gt===2,TR=gt===1,duty=G?.4:TR?.45:.65,S=(G?1.5:TR?1.0:.8)*v.ll,mv=Math.min(1,speed);
    ph=(ph+dt*(G?1.5+(speed-5.8)*.25:speed*duty/(S*s)))%1;
    const w=ph*2*PI,rock=G?Math.sin(w)*.04:Math.sin(w*2)*.012*mv,bob=G?Math.sin(w*2)*.03:Math.sin(w*2)*(TR?.035:.02)*mv;
    let ang=rock,h=0,a=0,px=0,py=1.6;
    if(act){ak+=dt/(act==='jump'?1.1:2.6);if(ak>=1)act=null;}
    if(act==='jump'){a=Math.sin(PI*ak);h=Math.sin(PI*Math.min(1,Math.max(0,(ak-.15)/.7)))*1.15;ang=Math.sin(2*PI*ak)*.32;}
    if(act==='rear'){a=sm(0,.3,ak)*(1-sm(.72,1,ak));ang=a*.9;px=-.95;py=1.35;}
    const co=Math.cos(ang),si=Math.sin(ang);
    bodyG.rotation.z=ang;bodyG.position.set(px-(co*px-si*py),yo+bob+h+py-(si*px+co*py),0);// tail: lifts and bobs with each stride, and flicks now and then, even standing still
    const run=Math.min(1,speed/9),flick=Math.pow(Math.max(0,Math.sin(t*1.3)*Math.sin(t*.47+1)),6);
    tailG.rotation.z=-(run*.45+Math.sin(ph*2*PI*(G?1:2))*(G?.16:.07)*Math.min(1,speed)+Math.sin(t*1.8)*.03+flick*.25);
    tailG.rotation.y=flick*Math.sin(t*14)*.6+Math.sin(t*.9)*.06;
    bodyG.updateMatrix();bodyG.updateMatrixWorld(true);
    legs.forEach((l,li)=>{
      // footfall order: gallop = hind, hind, fore, fore, then airborne
      const off0=G?(l.d>0?0:.5):TR?((l.F===(l.d>0))?0:.5):(l.F?(l.d>0?.25:.75):(l.d>0?0:.5));
      const p=(ph-off0+1)%1,q=p<duty?0:(p-duty)/(1-duty),lift=Math.sin(PI*q);
      const off=(p<duty?S*(.5-p/duty):S*(sm(0,1,q)-.5))*mv,Z=l.d*.29*v.bt;
      const F=V(l.x+off,.03+lift*(G?(l.F?.6:.45):TR?.24:.18)*mv,l.d*.24*v.bt);
      let an=-.22+lift*(G?1.7:TR?1.2:.9)*mv;
      if(a&&(act==='jump'||l.F))an=mix(an,1.5,a);
      const FA=F.clone().add(V(Math.sin(an)*.23,Math.cos(an)*.23,0));
      const T=P=>P.applyMatrix4(bodyG.matrix),ll=v.ll,lo=(ll-1)*-1.66;
      if(a){
        if(act==='jump'||l.F){
          const paw=act==='rear'?Math.sin(t*9+l.d*1.6)*.16:0;
          const tk=T(V(l.F?1.32+paw*.5:-1.45,(l.F?.72:.55)+paw+(l.F&&l.d>0?.12:0),l.d*.24*v.bt));
          F.lerp(tk,a);FA.copy(F).add(V(Math.sin(an-ang)*.23,Math.cos(an-ang)*.23,0));
        }else{F.x=mix(F.x,l.x+.2,a);F.y=mix(F.y,.03,a);FA.copy(F).add(V(-.05,.22,0));}
      }
      const top=T(V(l.F?.78:-.95,l.F?1.92:1.88,l.d*.2*v.bt)),
        mid=T(V(l.F?1.14+off*.25:-.7+off*.35,l.F?1.48:1.38,Z)),
        el=l.F?T(V(.94+off*.5,1.2+lo*.4-Math.abs(off)*.08,l.d*.27*v.bt)):mid;
      const L1=(l.F?.52:.66)*ll,L2=(l.F?.5:.62)*ll,dv=FA.clone().sub(el),len=dv.length(),u=dv.clone().normalize();
      const k=Math.max(1,len/(L1+L2-.005)),A=L1*k,B=L2*k,along=(A*A-B*B+len*len)/(2*len),hh=Math.sqrt(Math.max(0,A*A-along*along));
      const pole=l.F?V(co,si,0):V(-1,0,0),bend=pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
      const Kn=el.clone().addScaledVector(u,along).addScaledVector(bend,hh);
      muscle(l.m1,top,mid,(l.F?.2:.3)*v.bt,.16*v.bt);
      muscle(l.m2,mid,l.F?el:Kn.clone().lerp(mid,.35),(l.F?.15:.2)*v.bt,.13*v.bt);
      setBone(l.u,el,Kn,1);setBone(l.l,Kn,FA,1);setBone(l.p,FA,F.clone().lerp(FA,.4),1);setBone(l.h,F.clone().lerp(FA,-.1),F.clone().lerp(FA,.5),1);
      l.k.position.copy(Kn);l.fb.position.copy(FA);
      [l.u,l.l,l.p,l.h].forEach(m=>m.scale.x=m.scale.z=1);
    });
    const dtc=Math.min(dt,.033),fwd=V(1,0,0).transformDirection(root.matrixWorld);
    inv.copy(bodyG.matrixWorld).invert();
    strands.forEach(st=>{
      const par=st.g||bodyG,r=par.localToWorld(st.root.clone()),d=st.dir.clone().transformDirection(par.matrixWorld);st.nodes[0].copy(r);
      for(let j=1;j<=st.n;j++){
        const p=st.nodes[j],tg=r.clone().addScaledVector(d,st.seg*j);
        if(!st.init){p.copy(tg);st.prev[j].copy(tg);continue;}
        const vel=p.clone().sub(st.prev[j]).multiplyScalar(.92);st.prev[j].copy(p);p.add(vel);p.y-=9.8*dtc*dtc*.6*s;
        // headwind: blows from the front, stronger the faster the horse goes
        const gust=1+.35*Math.sin(t*11+j*1.3+st.tone*20);
        p.addScaledVector(fwd,-speed*1.5*gust*dtc*dtc*s);
        p.y+=Math.sin(t*13+j+st.tone*31)*speed*.25*dtc*dtc*s;
        p.x+=Math.sin(t*1.7+j*.5+st.tone*6)*.0006*s;if(j===1)p.lerp(tg,st.k*2);p.y=Math.max(p.y,.03);
      }
      st.init=true;
      for(let j=1;j<=st.n;j++){const a=st.nodes[j-1],b=st.nodes[j];const dr=b.clone().sub(a).normalize();b.copy(a).addScaledVector(dr,st.seg);if(j>1)collide(b);}
      for(let j=0;j<=st.n;j++){
        const tn=st.nodes[Math.min(j+1,st.n)].clone().sub(st.nodes[Math.max(j-1,0)]),cam=camPos.clone().sub(st.nodes[j]),
          w=tn.cross(cam).normalize().multiplyScalar(st.w*(1-.8*j/st.n)*.5),p=st.nodes[j];
        pos.set([p.x-w.x,p.y-w.y,p.z-w.z,p.x+w.x,p.y+w.y,p.z+w.z],(st.o+j*2)*3);
      }
    });
    hg.attributes.position.needsUpdate=true;
  }
  root.traverse(m=>{if(m.isMesh)m.castShadow=true;});
  return {root,hair,update,saddle,go:n=>{if(!act){act=n;ak=0;}},doing:()=>act,center:()=>root.localToWorld(V(0,1.8,0))};
}
export function createStableHorse(variantIndex=0){
 const v=VARS[Math.max(0,Math.min(VARS.length-1,variantIndex|0))];
 const horse=createHorse(v);
 return {root:horse.root,hair:horse.hair,update:horse.update,name:v.name,mountPoint:()=>horse.root.localToWorld(V(.3,2.25,0))};
}
