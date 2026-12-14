// HouseB.js — Home of the peasant couple in The First Reach.
// Standalone interior: Three.js only, no external assets or changes to the village scene.
import * as THREE from "three";

export function initHouseB(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(0, -100, 0);
  const SC = opts.scale ?? 1.4;
  const root = new THREE.Group();
  root.name = "HOUSE_B_INTERIOR";
  root.position.copy(origin);
  root.scale.setScalar(SC);
  root.visible = false;
  scene.add(root);

  const H = 4.4;
  const rooms = {
    living: { x0: -7.7, x1: 7.7, z0: -0.7, z1: 9.7 },
    bedroom: { x0: -7.7, x1: 7.7, z0: -7.7, z1: -1.3 }
  };
  const colliders = [];
  const doors = [];
  const lights = [];
  const disposables = new Set();
  let active = false;
  let restoreLights = [];

  const mat = (color, roughness = .9, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    disposables.add(m);
    return m;
  };
  const plaster = mat(0xd4c4a5);
  const plasterDark = mat(0xb8a17f);
  const timber = mat(0x553923);
  const timberLight = mat(0x795638);
  const floorMat = mat(0x79583b);
  const stone = mat(0x66615a);
  const iron = mat(0x292d30, .45, { metalness: .65 });
  const linen = mat(0xe8dfc9);
  const blue = mat(0x263f63);
  const brown = mat(0x76513a);
  const red = mat(0x8d4931);
  const glass = mat(0x9fc4c5, .25, { emissive: 0x263e42, emissiveIntensity: .18 });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a28 });
  disposables.add(fireMat);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const sphereGeo = new THREE.SphereGeometry(1, 12, 8);
  const addBox = (parent, name, x, y, z, w, h, d, material, cast = true) => {
    const o = new THREE.Mesh(boxGeo, material);
    o.name = name;
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.castShadow = cast;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const addCylinder = (parent, x, y, z, rt, rb, h, material, segments = 12) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments), material);
    disposables.add(o.geometry);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const addSphere = (parent, x, y, z, sx, sy, sz, material) => {
    const o = new THREE.Mesh(sphereGeo, material);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  function wall(x, z, w, h, d, material = plaster, collision = true) {
    addBox(root, "plastered timber wall", x, h / 2, z, w, h, d, material);
    if (collision) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  }
  function pointLight(x, y, z, color, intensity, distance, flicker = 0) {
    const l = new THREE.PointLight(color, intensity, distance, 1.7);
    l.position.set(x, y, z);
    l.castShadow = false;
    root.add(l);
    lights.push({ light: l, base: intensity, flicker, seed: lights.length * 2.17 });
    return l;
  }

  // Floor and exposed timber structure.
  addBox(root, "worn oak floor", 0, -.12, 1, 15.8, .24, 18.2, floorMat);
  for (let z = -7.5; z <= 9; z += 1.35) {
    addBox(root, "floor plank seam", 0, .006, z, 15.4, .012, .025, timber, false);
  }
  wall(-7.9, 1, .34, H, 18.2, timber);
  wall(7.9, 1, .34, H, 18.2, timber);
  wall(0, -8.1, 15.9, H, .34, timber);
  wall(-4.65, 10.1, 6.5, H, .34, timber);
  wall(4.65, 10.1, 6.5, H, .34, timber);
  // Low plaster infill gives the rooms a lived-in cottage finish.
  wall(-7.72, 1, .12, 3.25, 17.8, plaster, false);
  wall(7.72, 1, .12, 3.25, 17.8, plaster, false);
  wall(0, -7.92, 15.5, 3.25, .12, plaster, false);
  wall(-4.65, 9.92, 6.2, 3.25, .12, plaster, false);
  wall(4.65, 9.92, 6.2, 3.25, .12, plaster, false);
  // Open doorway in the bedroom partition.
  wall(-4.65, -1, 6.5, H, .28, plaster);
  wall(4.65, -1, 6.5, H, .28, plaster);
  wall(0, -1, 6.5, H, .28, plaster, false);
  // Decorative ceiling beams; the ceiling itself is intentionally omitted for a clear mobile view.
  for (const x of [-7.5, -3.8, 0, 3.8, 7.5]) {
    addBox(root, "ceiling crossbeam", x, 4.18, 1, .18, .22, 18, timberLight);
  }
  for (const z of [-7.7, -3.5, .7, 4.9, 9.5]) {
    addBox(root, "ceiling tie beam", 0, 4.03, z, 15.5, .16, .2, timber);
  }

  // Front entrance: hinged door, bright threshold lantern, and a clear walk-through gap.
  const frontDoor = new THREE.Group();
  frontDoor.position.set(-1.05, 0, 9.91);
  root.add(frontDoor);
  addBox(frontDoor, "oak front door", .55, 1.48, 0, 1.1, 2.96, .16, timberLight);
  addBox(frontDoor, "door inset upper", .55, 2.1, -.09, .72, .82, .035, brown);
  addBox(frontDoor, "door inset lower", .55, .82, -.09, .72, .82, .035, brown);
  addBox(frontDoor, "door iron latch", .91, 1.45, -.13, .07, .24, .06, iron);
  const doorState = { pivot: frontDoor, progress: 0, target: 0, manual: false, cx: -.5, cz: 9.65, swing: -1 };
  doors.push(doorState);
  addBox(root, "entrance threshold", 0, .08, 9.94, 2.2, .16, .48, stone);
  pointLight(0, 2.8, 8.8, 0xffbd72, 1.5, 8, .08);

  // Hearth in the living room: stone surround, iron grate and animated fire.
  addBox(root, "hearth stone base", -5.35, .42, 1.5, 3.3, .84, 1.05, stone);
  addBox(root, "hearth dark opening", -5.35, .92, 1.98, 2.0, .92, .08, mat(0x171513));
  addBox(root, "hearth lintel", -5.35, 1.48, 1.48, 3.5, .24, 1.2, stone);
  addBox(root, "hearth left jamb", -6.95, 1.05, 1.48, .28, 1.05, 1.2, stone);
  addBox(root, "hearth right jamb", -3.75, 1.05, 1.48, .28, 1.05, 1.2, stone);
  addCylinder(root, -5.45, .42, 1.8, .13, .13, 1.25, timberLight);
  addCylinder(root, -5.05, .42, 1.83, .13, .13, 1.1, timberLight);
  const flame = addSphere(root, -5.35, 1.0, 1.83, .28, .48, .2, fireMat);
  const flameCore = addSphere(root, -5.35, .92, 1.77, .13, .3, .12, mat(0xffd66b));
  pointLight(-5.35, 1.5, 2.5, 0xff8a36, 2.0, 10, .16);
  addBox(root, "hearth rug", -2.6, .018, 3.1, 4.4, .035, 3.2, red, false);

  // Simple two-seat living space, with a sturdy dining table.
  addBox(root, "two seat settle", 2.1, .62, 5.0, 3.8, 1.0, 1.05, brown);
  addBox(root, "settle back", 2.1, 1.25, 4.45, 3.8, .42, .22, timber);
  for (const x of [.65, 3.55]) for (const z of [4.65, 5.35]) addBox(root, "settle leg", x, .28, z, .16, .56, .16, timber);
  addBox(root, "wool seat cushion", 2.1, 1.16, 5.0, 3.25, .18, .82, linen);
  addBox(root, "dining table top", -1.4, 1.05, 6.2, 2.7, .18, 1.65, timberLight);
  for (const x of [-2.45, -.35]) for (const z of [5.65, 6.75]) addBox(root, "table leg", x, .52, z, .16, 1.04, .16, timber);
  addBox(root, "bread loaf", -1.4, 1.23, 6.15, .62, .22, .34, mat(0xb77a3f));
  addSphere(root, -2.05, 1.23, 6.15, .18, .12, .18, mat(0x78934d));
  addBox(root, "wooden stool", 1.2, .43, 7.55, .85, .82, .82, timberLight);

  // Kitchen corner: work counter, shelves, pots and crockery.
  addBox(root, "kitchen counter", -5.6, 1.05, 6.5, 3.25, 1.05, 1.0, timberLight);
  addBox(root, "counter stone top", -5.6, 1.62, 6.5, 3.4, .16, 1.12, stone);
  addBox(root, "open wall shelf", -5.6, 2.75, 6.0, 3.0, .16, .45, timber);
  for (let i = 0; i < 4; i++) {
    addCylinder(root, -6.7 + i * .72, 2.98, 6.0, .16, .2, .32, i % 2 ? linen : brown);
  }
  addCylinder(root, -6.1, 1.86, 6.35, .25, .28, .32, iron);
  addCylinder(root, -5.05, 1.86, 6.35, .2, .24, .32, mat(0x9c704a));
  addBox(root, "hanging ladle", -4.4, 2.25, 6.2, .08, .6, .08, iron);
  addBox(root, "wooden chopping board", -5.5, 1.74, 6.5, .8, .06, .52, brown);
  pointLight(-5.5, 3.15, 6.2, 0xffc98b, .65, 7, .04);

  // Bedroom behind the partition: double bed, linens, chest and clothes storage.
  addBox(root, "bed frame", 2.0, .48, -5.15, 4.2, .75, 3.5, timber);
  addBox(root, "mattress", 2.0, .91, -5.15, 3.95, .28, 3.25, linen);
  addBox(root, "blue bed blanket", 2.0, 1.1, -4.45, 3.8, .18, 1.85, blue);
  addBox(root, "folded blanket", 2.0, 1.22, -3.75, 1.6, .12, .65, red);
  addBox(root, "left pillow", .95, 1.12, -6.3, 1.05, .2, .8, linen);
  addBox(root, "right pillow", 3.05, 1.12, -6.3, 1.05, .2, .8, linen);
  addBox(root, "bedside chest", -1.4, .68, -6.2, 1.3, 1.25, 1.2, timberLight);
  addBox(root, "chest lid", -1.4, 1.34, -6.2, 1.38, .16, 1.28, brown);
  addBox(root, "wardrobe", 5.65, 1.55, -6.3, 2.3, 3.0, 1.0, timber);
  addBox(root, "wardrobe door left", 5.1, 1.55, -5.76, 1.0, 2.7, .08, brown);
  addBox(root, "wardrobe door right", 6.2, 1.55, -5.76, 1.0, 2.7, .08, brown);
  addBox(root, "bedroom rug", 2.1, .02, -2.65, 4.9, .04, 1.25, red, false);
  pointLight(2.2, 3.0, -4.8, 0xffc78a, .7, 8, .05);

  // Windows with deep wooden frames and muted daylight glass.
  for (const x of [-5.1, 5.0]) {
    addBox(root, "window glass", x, 2.45, 9.88, 1.5, 1.0, .08, glass);
    addBox(root, "window sill", x, 1.9, 9.72, 1.8, .14, .32, timber);
    for (const dx of [-.82, .82]) addBox(root, "window upright", x + dx, 2.45, 9.72, .12, 1.25, .18, timber);
    addBox(root, "window crossbar", x, 2.45, 9.72, 1.7, .1, .18, timber);
  }
  for (const z of [-5.4, 4.2]) {
    addBox(root, "side window glass", -7.72, 2.45, z, .08, 1.0, 1.5, glass);
    addBox(root, "side window sill", -7.52, 1.9, z, .32, .14, 1.8, timber);
    addBox(root, "side window crossbar", -7.52, 2.45, z, .18, .1, 1.7, timber);
  }

  const spawnLocal = new THREE.Vector3(0, 0, 7.2);
  const exitLocal = new THREE.Vector3(0, 0, 9.0);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);

  function setDayTime(t) {
    const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2));
    glass.emissiveIntensity = .08 + day * .16;
  }
  setDayTime(.32);
  function isBlocked(wx, wz, radius = .48) {
    const x = (wx - origin.x) / SC, z = (wz - origin.z) / SC, r = radius / SC;
    for (const c of colliders) {
      const cx = Math.max(c.x0, Math.min(x, c.x1));
      const cz = Math.max(c.z0, Math.min(z, c.z1));
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
    }
    return false;
  }
  function isAtExit(wp, radius = 1.3 * SC) {
    const p = toLocal(wp);
    return active && Math.hypot(p.x - exitLocal.x, p.z - exitLocal.z) * SC < radius && Math.abs(p.y) * SC < 3;
  }
  function nearestDoor(wp, maxD = 3.4) {
    const p = toLocal(wp);
    return Math.hypot(p.x - doorState.cx, p.z - doorState.cz) < maxD / SC ? doorState : null;
  }
  function interact(wp) {
    const d = nearestDoor(wp);
    if (!d) return false;
    d.manual = !d.manual;
    return true;
  }
  function constrainCamera(cam, target) {
    const t = toLocal(target), c = toLocal(cam);
    const lim = [[-7.35, 7.35], [.35, H - .3], [-7.55, 9.55]];
    const tv = [Math.max(lim[0][0], Math.min(lim[0][1], t.x)), t.y, Math.max(lim[2][0], Math.min(lim[2][1], t.z))];
    const cv = [c.x, c.y, c.z];
    let f = 1;
    for (let i = 0; i < 3; i++) {
      const d = cv[i] - tv[i];
      if (Math.abs(d) < 1e-5) continue;
      if (cv[i] > lim[i][1]) f = Math.min(f, (lim[i][1] - tv[i]) / d);
      else if (cv[i] < lim[i][0]) f = Math.min(f, (lim[i][0] - tv[i]) / d);
    }
    f = Math.max(.15, f);
    cam.set(origin.x + (tv[0] + (cv[0] - tv[0]) * f) * SC,
      origin.y + (tv[1] + (cv[1] - tv[1]) * f) * SC,
      origin.z + (tv[2] + (cv[2] - tv[2]) * f) * SC);
    return cam;
  }
  function update(dt, playerWorld, time, dayTime) {
    if (!active) return;
    if (dayTime !== undefined) setDayTime(dayTime);
    const p = playerWorld ? toLocal(playerWorld) : null;
    if (p) {
      const d = Math.hypot(p.x - doorState.cx, p.z - doorState.cz);
      if (d < 1.9) doorState.target = 1;
      else if (d > 2.6) doorState.target = doorState.manual ? 1 : 0;
    }
    doorState.progress = THREE.MathUtils.damp(doorState.progress, doorState.target, 6, dt);
    frontDoor.rotation.y = doorState.swing * 1.5 * doorState.progress;
    flame.scale.set(.9 + Math.sin(time * 7) * .08, .9 + Math.sin(time * 11) * .18, .9);
    flameCore.scale.y = .75 + Math.sin(time * 13) * .18;
    for (const l of lights) {
      l.light.intensity = l.base * (1 + l.flicker * (Math.sin(time * 11 + l.seed) * .6 + Math.sin(time * 19 + l.seed * 2) * .4));
    }
  }
  function inside(o) {
    for (let p = o; p; p = p.parent) if (p === root) return true;
    return false;
  }
  function enter() {
    if (active) return;
    active = true;
    root.visible = true;
    restoreLights = [];
    scene.traverse(o => {
      if (!o.isLight || inside(o)) return;
      if (o.isDirectionalLight) {
        const v = o.visible; o.visible = false;
        restoreLights.push(() => { o.visible = v; });
      } else if (o.isHemisphereLight) {
        const v = o.intensity; o.intensity = v * .2;
        restoreLights.push(() => { o.intensity = v; });
      }
    });
  }
  function leave() {
    if (!active) return;
    active = false;
    root.visible = false;
    restoreLights.forEach(fn => fn());
    restoreLights = [];
    doorState.progress = doorState.target = 0;
    doorState.manual = false;
    frontDoor.rotation.y = 0;
  }
  function dispose() {
    leave();
    scene.remove(root);
    root.traverse(o => { if (o.geometry && o.geometry !== boxGeo && o.geometry !== cylGeo && o.geometry !== sphereGeo) o.geometry.dispose(); });
    boxGeo.dispose(); cylGeo.dispose(); sphereGeo.dispose();
    disposables.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    colliders.length = doors.length = lights.length = 0;
  }

  return {
    id: "house_b", group: root, origin, floorY: origin.y, ceilingHeight: H * SC, scale: SC,
    rooms, doors, spawn: { position: spawnLocal.clone().multiplyScalar(SC).add(origin), heading: Math.PI, camYaw: Math.PI },
    exit: { position: exitLocal.clone().multiplyScalar(SC).add(origin), radius: 1.3 * SC },
    get active() { return active; }, enter, leave, update, isBlocked, isAtExit, interact, nearestDoor,
    constrainCamera, setDayTime, dispose
  };
}
export default initHouseB;
