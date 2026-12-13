import * as THREE from "three";

/*
 * The First Reach — original anime base character.
 * Built from continuous lofted surfaces and swept mesh forms, not box/sphere body primitives.
 * The model is intentionally separate from the live player until a weighted armature is added.
 */
export function createAnimeCharacter({female=false, hairColor=0x563d28, cls="starter"}={}) {
  const root = new THREE.Group(); root.name = female ? "FirstReach_Female_Base" : "FirstReach_Male_Base";
  const rig = new THREE.Group(); root.add(rig);
  const mat=(color,roughness=.72,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const M={
    skin:mat(0xeebea3,.82), shadow:mat(0xbe7b6c,.86), hair:mat(hairColor,.48), hairHi:mat(hairColor,.52),
    eye:mat(0xfff9ee,.3), iris:mat(0x41979e,.25), pupil:mat(0x14171f,.22), coat:mat(0x4a5b69,.78),
    dark:mat(0x263442,.8), ivory:mat(0xe7dcc6,.9), leather:mat(0x4a2d22,.8), boot:mat(0x2b2222,.72),
    gold:mat(0xca9d4d,.34,.62), steel:mat(0x97a9b6,.3,.78), red:mat(0x7d313b,.7)
  };
  const add=(g,n)=>{g.name=n;g.castShadow=true;g.receiveShadow=true;return g;};
  function loft(parent,name,rings,material,segments=32) {
    const v=[],uv=[],idx=[];
    rings.forEach((r,i)=>{for(let j=0;j<=segments;j++){const a=j/segments*Math.PI*2;v.push(r[1]+Math.cos(a)*r[3],r[0],r[2]+Math.sin(a)*r[4]);uv.push(j/segments,i/(rings.length-1));}});
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<segments;j++){const a=i*(segments+1)+j,b=a+1,c=b+segments+1,d=a+segments+1;idx.push(a,d,b,b,d,c);}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(v,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
    const mesh=add(new THREE.Mesh(geo,material),name);parent.add(mesh);return mesh;
  }
  function swept(parent,name,points,radii,material,sides=12) {
    const v=[],idx=[],pts=points.map(p=>new THREE.Vector3(...p));
    pts.forEach((p,i)=>{const tangent=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();let u=new THREE.Vector3(0,0,1).cross(tangent).normalize();if(u.lengthSq()<.001)u.set(1,0,0);const w=tangent.clone().cross(u).normalize();for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2;const q=p.clone().addScaledVector(u,Math.cos(a)*radii[i]).addScaledVector(w,Math.sin(a)*radii[i]);v.push(q.x,q.y,q.z);}});
    for(let i=0;i<pts.length-1;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+1,c=b+sides+1,d=a+sides+1;idx.push(a,b,d,b,c,d);}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();const mesh=add(new THREE.Mesh(geo,material),name);parent.add(mesh);return mesh;
  }
  function surface(parent,name,positions,indices,material){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();const m=add(new THREE.Mesh(g,material),name);parent.add(m);return m;}
  function panel(parent,name,coords,material){const [a,b,c,d]=coords;return surface(parent,name,[...a,...b,...c,...d],[0,1,2,0,2,3],material);}
  // Main body is lofted as anatomical tapered surfaces.
  if(female){
    loft(rig,"tailored bodice",[[.88,0,0,.19,.13],[1.03,0,0,.22,.145],[1.22,0,0,.18,.12],[1.39,0,0,.235,.145],[1.49,0,0,.18,.12]],M.coat);
    loft(rig,"waist and hips",[[.62,0,0,.17,.12],[.73,0,0,.23,.15],[.89,0,0,.22,.145],[1,0,0,.19,.13]],M.dark);
    loft(rig,"layered skirt",[[.43,0,0,.34,.25],[.60,0,0,.29,.21],[.80,0,0,.22,.16]],M.ivory,40);
  } else {
    loft(rig,"tailored torso",[[.78,0,0,.18,.13],[.94,0,0,.22,.145],[1.18,0,0,.20,.13],[1.38,0,0,.27,.16],[1.49,0,0,.19,.13]],M.coat);
    loft(rig,"pelvis",[[.62,0,0,.19,.13],[.72,0,0,.22,.15],[.84,0,0,.20,.14]],M.dark);
    for(const s of [-1,1])loft(rig,"split coat tail",[[.48,s*.12,.005,.11,.045],[.63,s*.12,.005,.10,.05],[.82,s*.10,.005,.09,.05]],M.dark,20);
  }
  loft(rig,"neck",[[1.43,0,0,.075,.075],[1.54,0,0,.075,.075],[1.62,0,0,.09,.08]],M.skin,24);
  // Sculpted head profile: stacked elliptical cross-sections create a custom jaw/cheek silhouette.
  loft(rig,"sculpted anime head",[[1.60,0,.005,.075,.085],[1.64,0,.005,.125,.12],[1.72,0,.005,.178,.15],[1.84,0,.005,.195,.17],[1.96,0,.005,.17,.15],[2.035,0,.005,.105,.095],[2.055,0,.005,.015,.015]],M.skin,40);
  // Facial features are shallow fitted surfaces, not detached spherical eyeballs.
  for(const s of [-1,1]){
    swept(rig,"cheek shading",[[s*.12,1.72,.137],[s*.145,1.735,.128]],[.012,.002],M.shadow,8);
    loft(rig,"eye socket",[[1.775,s*.078,.143,.061,.018],[1.81,s*.078,.15,.065,.025],[1.85,s*.078,.143,.055,.018]],M.shadow,24);
    loft(rig,"anime eye white",[[1.785,s*.078,.16,.049,.013],[1.82,s*.078,.17,.052,.018],[1.85,s*.078,.16,.043,.012]],M.eye,24);
    loft(rig,"iris",[[1.79,s*.078,.178,.026,.009],[1.82,s*.078,.185,.029,.012],[1.845,s*.078,.176,.021,.008]],M.iris,20);
    loft(rig,"pupil",[[1.795,s*.078,.189,.013,.006],[1.82,s*.078,.195,.015,.007],[1.84,s*.078,.187,.01,.005]],M.pupil,16);
    swept(rig,"eyebrow",[[s*.04,1.91,.16],[s*.078,1.925,.164],[s*.115,1.91,.155]],[.008,.012,.006],M.hair,8);
    loft(rig,"ear",[[1.72,s*.20,0,.022,.035],[1.77,s*.21,0,.034,.045],[1.82,s*.20,0,.02,.03]],M.skin,16);
  }
  swept(rig,"nose bridge",[[0,1.82,.165],[0,1.77,.184],[0,1.75,.19]],[.012,.015,.006],M.skin,10);
  swept(rig,"mouth",[[ -.027,1.685,.165],[0,1.68,.172],[.027,1.685,.165]],[.003,.005,.003],M.red,8);
  // Hair is a cap plus individually swept tapered locks that overlap naturally.
  loft(rig,"hair cap",[[1.94,0,-.012,.17,.15],[2.00,0,-.012,.215,.18],[2.055,0,-.012,.17,.15],[2.07,0,-.012,.02,.02]],M.hair,40);
  loft(rig,"rear hair volume",[[1.55,0,-.13,.12,.055],[1.68,0,-.14,.19,.08],[1.84,0,-.13,.20,.095],[1.98,0,-.08,.18,.09]],M.hair,32);
  for(const s of [-1,1]){
    swept(rig,"long face-framing lock",[[s*.14,2.01,.02],[s*.18,1.91,.07],[s*.195,1.77,.09],[s*.18,1.61,.055]],[.065,.06,.04,.002],M.hair,16);
    swept(rig,"hair highlight strand",[[s*.12,2.045,.08],[s*.15,1.96,.12],[s*.17,1.82,.13]],[.014,.011,.001],M.hairHi,10);
  }
  for(let i=0;i<9;i++){
    const x=-.17+i*.0425;
    swept(rig,"individual swept fringe",[[x,2.055,.10],[x+.014,2.015,.16],[x+.024,1.955,.19],[x+.01,1.86+Math.abs(i-4)*.009,.175]],[.035,.037,.024,.001],i%2?M.hair:M.hairHi,12);
  }
  // Tailored collar, chest panels, seam piping, belt and fittings.
  loft(rig,"raised collar",[[1.42,0,0,.14,.11],[1.52,0,0,.11,.095]],M.ivory,28);
  panel(rig,"front fitted chest panel",[[-.095,1.34,.146],[.095,1.34,.146],[.09,1.05,.17],[-.09,1.05,.17]],M.dark);
  panel(rig,"gold center piping",[[-.008,1.34,.18],[.008,1.34,.18],[.008,1.06,.19],[-.008,1.06,.19]],M.gold);
  panel(rig,"belt",[[-.20,.93,.14],[.20,.93,.14],[.20,.88,.15],[-.20,.88,.15]],M.leather);
  panel(rig,"belt clasp",[[-.03,.94,.17],[.03,.94,.17],[.03,.88,.18],[-.03,.88,.18]],M.gold);
  // Arms and legs are tapered swept meshes with articulated pivots.
  const joints={};
  for(const s of [-1,1]){
    const side=s<0?"L":"R", arm=new THREE.Group();arm.position.set(s*.24,1.38,0);rig.add(arm);joints["arm"+side]=arm;
    swept(arm,"upper sleeve",[[0,0,0],[s*.055,-.11,.005],[s*.085,-.24,.02]],[.095,.085,.066],M.coat,20);
    swept(arm,"forearm",[[s*.085,-.24,.02],[s*.10,-.35,.04],[s*.11,-.47,.07]],[.063,.056,.043],M.ivory,18);
    swept(arm,"glove hand",[[s*.11,-.46,.07],[s*.115,-.53,.08]],[.045,.038],M.skin,14);
    swept(rig,"leg",[[s*.12,.68,0],[s*.13,.49,.01],[s*.13,.27,.02]],[female ? .09 : .11,female ? .075 : .09,.062],female?M.skin:M.dark,20);
    swept(rig,"boot shaft",[[s*.13,.29,.02],[s*.13,.16,.035],[s*.13,.07,.08]],[.074,.078,.075],M.boot,18);
    loft(rig,"boot toe",[[.025,s*.13,.13,.055,.10],[.07,s*.13,.13,.07,.13],[.11,s*.13,.10,.045,.09]],M.boot,20);
    panel(rig,"boot gold cuff",[[s*.20,.25,.055],[s*.06,.25,.055],[s*.06,.21,.06],[s*.20,.21,.06]],M.gold);
    loft(rig,"shoulder mantle",[[1.34,s*.24,0,.10,.12],[1.40,s*.24,0,.14,.15],[1.46,s*.24,0,.09,.10]],M.dark,24);
    loft(rig,"shoulder clasp",[[1.39,s*.24,.12,.02,.02],[1.42,s*.24,.14,.045,.025],[1.45,s*.24,.12,.02,.02]],M.gold,16);
  }
  // Back cape as a draped, triangulated surface with a slight central fold.
  surface(rig,"back cape",[-.22,1.43,-.12,.22,1.43,-.12,-.32,.56,-.16,.28,.48,-.16,0,1.31,-.22,0,.44,-.20],[0,1,4,0,4,2,4,1,3,2,4,5,4,3,5],M.red);
  // Leather diagonal strap and side pouch.
  swept(rig,"diagonal leather strap",[[-.18,1.42,.13],[-.08,1.27,.17],[.02,1.08,.17],[.13,.93,.15]],[.018,.022,.022,.018],M.leather,10);
  panel(rig,"belt pouch",[ [.17,.94,.12],[.29,.94,.12],[.29,.79,.12],[.17,.79,.12] ],M.leather);
  panel(rig,"pouch clasp",[[.21,.92,.15],[.25,.92,.15],[.25,.88,.15],[.21,.88,.15]],M.gold);
  root.userData={female,cls,rigged:false,modelQuality:"lofted-mesh-base-v1"};
  // Animation hooks are deliberately placeholders until a weighted skeleton is authored.
  let phase=0,mode="idle";
  return {
    group:root, move:"idle",
    hair(style){root.userData.hairStyle=Number(style)||0;return root.userData.hairStyle;},
    setHairColor(hex){M.hair.color.setHex(hex);M.hairHi.color.setHex(hex);},
    setHitboxesVisible(){},
    revive(next="idle"){mode=next;this.move=next;},
    triggerSkill(name){root.userData.lastAction=name;return true;},
    update(dt){phase+=Math.min(dt,.05);const moving=String(this.move||mode);root.position.y=(moving==="walk_f"||moving==="sprint_f")?Math.abs(Math.sin(phase*(moving==="sprint_f"?11:7)))*.025:Math.sin(phase*1.7)*.006;root.rotation.y=Math.sin(phase*.7)*.018;}
  };
}
