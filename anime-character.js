import * as THREE from 'three';

// Original anime-inspired procedural character. Kept separate from the live game rig.
export function createAnimeCharacter(options = {}) {
  const female = !!options.female;
  const cls = options.cls || 'starter';
  const root = new THREE.Group();
  root.name = 'FirstReach_AnimeCharacter';
  const joints = {};
  const mats = {};
  const material = (name, color, roughness = 0.72, metalness = 0) => {
    const m = new THREE.MeshStandardMaterial({color, roughness, metalness});
    mats[name] = m;
    return m;
  };
  const skin = material('skin', 0xf0c5a8, .82);
  const skinShadow = material('skinShadow', 0xd99d83, .84);
  const hair = material('hair', options.hairColor ?? (female ? 0x75412f : 0x46302a), .48);
  const hairLight = material('hairLight', options.hairColor ?? (female ? 0x75412f : 0x46302a), .48);
  const eyeWhite = material('eyeWhite', 0xfffaf4, .34);
  const iris = material('iris', female ? 0x4e9b9a : 0x5681b7, .32);
  const pupil = material('pupil', 0x171a25, .25);
  const shine = new THREE.MeshBasicMaterial({color:0xffffff});
  const outfit = material('outfit', cls === 'mage' ? 0x354b78 : cls === 'knight' ? 0x68717b : cls === 'archer' ? 0x526c4b : 0x8d6049, .78);
  const outfit2 = material('outfit2', cls === 'mage' ? 0x202b50 : cls === 'knight' ? 0x3e4855 : cls === 'archer' ? 0x344c39 : 0x604333, .8);
  const trim = material('trim', cls === 'mage' ? 0x70c8d5 : 0xd8b66a, .36, .35);
  const cloth = material('cloth', cls === 'mage' ? 0x9b82c7 : 0xe7dfce, .88);
  const leather = material('leather', 0x493126, .8);
  const bootMat = material('boots', 0x382a27, .68);
  const metal = material('metal', 0xb8c3cc, .32, .72);
  const dark = material('dark', 0x242b35, .58, .28);

  const group = (p, x=0, y=0, z=0) => { const g=new THREE.Group(); g.position.set(x,y,z); p.add(g); return g; };
  const mesh = (p, geo, mat, x=0, y=0, z=0, sx=1, sy=1, sz=1) => {
    const o=new THREE.Mesh(geo,mat); o.position.set(x,y,z); o.scale.set(sx,sy,sz);
    o.castShadow=true; o.receiveShadow=true; p.add(o); return o;
  };
  const sphere = (p, mat, x,y,z,sx,sy,sz, seg=24) => mesh(p,new THREE.SphereGeometry(1,seg,Math.max(12,Math.floor(seg*.7))),mat,x,y,z,sx,sy,sz);
  const box = (p,mat,x,y,z,sx,sy,sz, bevel=.04) => {
    const g=new THREE.BoxGeometry(sx,sy,sz,2,2,2);
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){const v=new THREE.Vector3().fromBufferAttribute(pos,i);v.x=Math.sign(v.x)*Math.max(0,Math.abs(v.x)-bevel*.35);v.y=Math.sign(v.y)*Math.max(0,Math.abs(v.y)-bevel*.35);v.z=Math.sign(v.z)*Math.max(0,Math.abs(v.z)-bevel*.35);pos.setXYZ(i,v.x,v.y,v.z);}
    g.computeVertexNormals(); return mesh(p,g,mat,x,y,z);
  };
  const capsule=(p,mat,x,y,z,r,len,axis='y')=>{
    const o=mesh(p,new THREE.CapsuleGeometry(r,len,6,12),mat,x,y,z);
    if(axis==='x')o.rotation.z=Math.PI/2; if(axis==='z')o.rotation.x=Math.PI/2; return o;
  };
  const joint=(name,p,x,y,z)=>{const g=group(p,x,y,z);joints[name]=g;return g;};

  // Silhouette: compact anime proportions, large head and expressive eyes.
  const hips=joint('hips',root,0,1.02,0);
  sphere(hips,outfit2,0,0,0,female?.235:.225,.19,.15);
  const waist=joint('waist',hips,0,.12,0);
  capsule(waist,outfit,0,.15,0,.205,.30);
  sphere(waist,cloth,0,.29,.005,.218,.19,.145);
  // Layered tunic panels and fitted waist belt.
  box(waist,leather,0,.02,.151,.36,.075,.045,.018);
  box(waist,trim,0,.02,.179,.075,.065,.018,.008);
  for(const s of [-1,1]){
    const panel=box(waist,cloth,s*.105,-.12,.125,.13,.28,.035,.02);panel.rotation.z=s*-.08;
    box(waist,trim,s*.105,-.26,.15,.13,.018,.012,.004);
  }
  if(female){
    const skirt=mesh(waist,new THREE.CylinderGeometry(.19,.34,.38,32,2,true),cloth,0,-.19,0,1,1,.82);
    skirt.material.side=THREE.DoubleSide;
    for(let i=0;i<6;i++){const a=i*Math.PI/3;const pleat=box(waist,trim,Math.sin(a)*.27,-.2,Math.cos(a)*.19,.012,.30,.012,.003);pleat.rotation.y=a;}
  } else {
    for(const s of [-1,1]){
      const leg=joint(s<0?'legL':'legR',hips,s*.115,-.34,0);
      capsule(leg,outfit2,0,-.18,0,.105,.27);
      const knee=joint(s<0?'kneeL':'kneeR',leg,0,-.32,0);
      capsule(knee,outfit,0,-.15,0,.083,.22);
      capsule(knee,bootMat,0,-.30,.015,.09,.12);
      box(knee,trim,0,-.08,.085,.13,.045,.025,.01);
    }
  }
  if(female){
    for(const s of [-1,1]){
      const leg=joint(s<0?'legL':'legR',hips,s*.11,-.35,0);
      capsule(leg,outfit2,0,-.17,0,.09,.25);
      const knee=joint(s<0?'kneeL':'kneeR',leg,0,-.29,0);
      capsule(knee,skin,0,-.12,0,.075,.20);
      capsule(knee,bootMat,0,-.27,.015,.09,.12);
    }
  }

  // Torso with layered collar, shoulder mantle and class-specific chest details.
  const torso=joint('torso',hips,0,.29,0);
  capsule(torso,outfit,0,.14,0,female?.19:.22,.25);
  sphere(torso,cloth,0,.24,.012,.205,.16,.145);
  const chest=box(torso,outfit2,0,.18,.132,.29,.22,.055,.025);
  box(torso,trim,0,.29,.16,.19,.035,.018,.008);
  for(let i=0;i<3;i++)sphere(torso,trim,0,.19-i*.055,.166,.012,.012,.008,12);
  // High collar and asymmetric shoulder cape.
  const collar=mesh(torso,new THREE.CylinderGeometry(.105,.14,.09,24,1,true),trim,0,.34,0,1,1,.8);collar.material.side=THREE.DoubleSide;
  const cape=mesh(torso,new THREE.ConeGeometry(.24,.42,4,1,true),outfit2,-.12,.02,-.13);cape.rotation.z=.18;cape.rotation.x=-.15;cape.material.side=THREE.DoubleSide;
  if(cls==='knight'){
    for(const s of [-1,1]){
      sphere(torso,metal,s*.205,.31,0,.14,.12,.16);
      sphere(torso,trim,s*.205,.31,.115,.075,.06,.025);
    }
    box(torso,metal,0,.11,.17,.20,.22,.035,.025);
    box(torso,trim,0,.11,.194,.035,.16,.012,.005);
  } else if(cls==='mage'){
    const emblem=mesh(torso,new THREE.OctahedronGeometry(.075,1),trim,0,.18,.205);emblem.rotation.z=Math.PI/4;
    for(let i=0;i<3;i++){const bead=sphere(torso,trim,0,.08-i*.045,.205,.018,.018,.018,12);}
    const mantle=mesh(torso,new THREE.ConeGeometry(.25,.38,4),cloth,.08,-.03,-.17);mantle.rotation.z=-.25;mantle.material.side=THREE.DoubleSide;
  } else if(cls==='archer'){
    const strap=box(torso,leather,.04,.16,.17,.055,.34,.035,.012);strap.rotation.z=-.45;
    sphere(torso,trim,.12,.22,.205,.045,.045,.02);
    const quiver=capsule(torso,leather,-.19,.08,-.15,.07,.30);quiver.rotation.z=-.25;
    for(let i=0;i<3;i++){const arrow=capsule(torso,trim,-.19+i*.025,.27,-.15,.009,.28);arrow.rotation.z=-.12;}
  }

  // Neck and carefully layered face.
  const neck=joint('neck',torso,0,.36,0);capsule(neck,skin,0,.025,0,.075,.12);
  const head=joint('head',neck,0,.14,.015);
  sphere(head,skin,0,.12,0,.205,.255,.18,32);
  // Chin and cheeks soften the face silhouette.
  sphere(head,skinShadow,0,-.005,.085,.105,.075,.075,24);
  for(const s of [-1,1]){
    sphere(head,skin, s*.132,.055,.09,.055,.045,.045,20);
    // eye socket, large eye, iris gradient and twin highlights
    sphere(head,skinShadow,s*.078,.145,.145,.064,.083,.028,24);
    sphere(head,eyeWhite,s*.078,.145,.163,.055,.070,.025,24);
    sphere(head,iris,s*.078,.14,.184,.031,.047,.013,24);
    sphere(head,pupil,s*.078,.14,.195,.016,.033,.009,20);
    sphere(head,shine,s*.088,.163,.204,.010,.014,.005,12);
    sphere(head,shine,s*.064,.125,.204,.005,.007,.003,10);
    const brow= capsule(head,hair,s*.078,.232,.154,.012,.075,'x');brow.rotation.z=s*.10;
    // ears
    sphere(head,skinShadow,s*.198,.105,0,.032,.055,.04,16);
  }
  // small nose and mouth
  sphere(head,skinShadow,0,.085,.178,.018,.025,.014,16);
  const mouth=box(head,material('mouth',0x9d5d62,.7),0,.035,.168,.045,.009,.008,.004);
  mouth.rotation.z=0;
  // Anime hair cap, long back locks, bangs and side locks.
  sphere(head,hair,0,.315,-.005,.218,.16,.19,32);
  const hairBack=sphere(head,hair,0,.16,-.135,.20,.29,.105,28);
  for(let i=0;i<7;i++){
    const x=(i-3)*.052;
    const bang=mesh(head,new THREE.ConeGeometry(.055,.20,10,2),i%2?hair:hairLight,x,.265,.145);
    bang.rotation.z=(i-3)*-.17; bang.rotation.x=-.22;
  }
  for(const s of [-1,1]){
    const lock=mesh(head,new THREE.ConeGeometry(.065,.34,12,2),hair,s*.18,.12,.035);
    lock.rotation.z=s*.22;lock.rotation.x=-.10;
    sphere(head,hair,s*.19,.28,.015,.07,.12,.10,20);
  }
  // Hair ornaments differ by class.
  if(cls==='mage'){
    const circ=mesh(head,new THREE.TorusGeometry(.19,.018,8,32),trim,0,.39,-.01);circ.rotation.x=Math.PI/2;
    sphere(head,trim,0,.50,.02,.045,.06,.045,16);
  } else if(cls==='knight'){
    box(head,trim,.13,.34,.12,.09,.035,.025,.008).rotation.z=-.35;
  } else if(cls==='archer'){
    sphere(head,trim,-.16,.35,.04,.045,.035,.03,16);
  }

  // Arms are articulated so preview motions affect the silhouette.
  for(const s of [-1,1]){
    const side=s<0?'L':'R';
    const shoulder=joint('shoulder'+side,torso,s*.235,.28,0);
    sphere(shoulder,outfit2,0,-.015,0,.105,.105,.11);
    if(cls==='knight')sphere(shoulder,metal,0,0,.02,.12,.10,.12);
    capsule(shoulder,outfit,0,-.14,0,.075,.19);
    const elbow=joint('elbow'+side,shoulder,0,-.27,0);
    sphere(elbow,skin,0,0,0,.064,.065,.065);
    capsule(elbow,skin,0,-.13,0,.052,.16);
    const glove=sphere(elbow,cls==='mage'?trim:leather,0,-.25,.015,.065,.075,.06);
    if(cls==='knight')box(elbow,metal,0,-.13,.055,.10,.12,.025,.01);
    // cuffs
    const cuff=mesh(elbow,new THREE.CylinderGeometry(.06,.06,.045,16),trim,0,-.205,0);cuff.rotation.x=0;
  }

  // Class signature gear, held close to body for a clean preview.
  if(cls==='knight'){
    const sword=group(joints.shoulderR,.02,-.28,.04);sword.name='Knight_Sword';
    const blade=box(sword,metal,.0,-.12,.0,.045,.42,.018,.008);blade.rotation.z=-.12;
    box(sword,trim,0,-.34,0,.15,.035,.035,.008);
    capsule(sword,leather,0,-.42,0,.025,.12);
  } else if(cls==='mage'){
    const staff=group(joints.shoulderR,.03,-.30,-.02);staff.name='Mage_Staff';
    capsule(staff,leather,0,-.25,0,.025,.72);
    sphere(staff,trim,0,.13,0,.09,.09,.09,20);
    sphere(staff,shine,0,.13,.07,.035,.035,.02,16);
  } else if(cls==='archer'){
    const bow=group(torso,-.28,.12,-.12);bow.name='Archer_Bow';
    const arc=mesh(bow,new THREE.TorusGeometry(.23,.018,8,32,Math.PI),leather,0,0,0);arc.rotation.z=Math.PI/2;
    capsule(bow,trim,0,-.23,0,.009,.46);
  }

  // Simple cape tails and pouches complete the silhouette.
  const pouch=box(hips,leather,.22,.02,-.04,.10,.13,.10,.018);pouch.rotation.z=-.12;
  const capeTail=mesh(torso,new THREE.ConeGeometry(.15,.48,5,1,true),outfit2,.18,-.20,-.12);capeTail.rotation.z=-.12;capeTail.material.side=THREE.DoubleSide;

  const baseY=root.position.y;
  let clock=0, currentMove='idle', action=null, actionTime=0;
  const api={
    group:root,
    move:'idle',
    hair(style){ // hairstyle selector supports 10 distinct silhouettes
      const styleIndex=Math.max(0,Math.min(9,Number(style)||0));
      hairBack.scale.set(.20,.29+styleIndex*.012,.105);
      head.children.filter(o=>o.geometry?.type==='ConeGeometry').forEach((o,i)=>{
        o.visible = styleIndex===0 || (i+styleIndex)%3!==0;
        o.scale.y=.82+(styleIndex%4)*.10;
        o.rotation.z+=(styleIndex-4.5)*.006;
      });
      return styleIndex;
    },
    setHairColor(hex){hair.color.setHex(hex);hairLight.color.setHex(hex);},
    setHitboxesVisible(){},
    revive(next='idle'){currentMove=next;api.move=next;action=null;},
    triggerSkill(name){if(action)return false;action=name;actionTime=0;return true;},
    update(dt){
      clock+=Math.min(dt,.05);
      const t=clock, moving=String(api.move||currentMove);
      currentMove=moving;
      const run=moving.startsWith('sprint')||moving==='run';
      const walk=moving.startsWith('walk')||moving==='walk';
      const speed=run?11:walk?7:1.7;
      const swing=(walk||run)?Math.sin(t*speed):Math.sin(t*1.6)*.08;
      hips.rotation.y=Math.sin(t*.7)*.025;
      hips.position.y=1.02+((walk||run)?Math.abs(Math.cos(t*speed))*(run?.055:.025):Math.sin(t*1.8)*.008);
      joints.legL.rotation.x=swing*(run?.72:.42);
      joints.legR.rotation.x=-swing*(run?.72:.42);
      joints.kneeL.rotation.x=Math.max(0,-Math.cos(t*speed))*(run?.85:.35);
      joints.kneeR.rotation.x=Math.max(0,Math.cos(t*speed))*(run?.85:.35);
      joints.shoulderL.rotation.x=-swing*(run?.8:.45)-.08;
      joints.shoulderR.rotation.x=swing*(run?.8:.45)-.08;
      joints.elbowL.rotation.x=walk||run?-.45:-.12;
      joints.elbowR.rotation.x=walk||run?-.45:-.12;
      torso.rotation.x=run?.12:walk?.035:Math.sin(t*1.8)*.012;
      head.rotation.y=Math.sin(t*.8)*.045;
      head.rotation.x=Math.sin(t*1.3)*.012;
      if(action){
        actionTime+=dt;
        const p=Math.min(1,actionTime/.9);
        const pulse=Math.sin(p*Math.PI);
        joints.shoulderR.rotation.x=-1.8*pulse;
        joints.elbowR.rotation.x=-.8*pulse;
        joints.shoulderL.rotation.x=-.9*pulse;
        torso.rotation.y=.18*pulse;
        if(actionTime>.9){action=null;torso.rotation.y=0;}
      }
    }
  };
  return api;
}
