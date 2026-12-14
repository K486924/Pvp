// HouseA.js — The Village Elder's residence (standalone interior for "The First Reach")
// Self-contained: only depends on the project's existing "three" import. No external assets.
// Everything is built in local coordinates under one root group placed at `origin` (default Y = -100),
// so it never touches the village exterior, NPCs, player controller, camera or game loop.
//
// Floor plan (local metres, +x east, +z south; entrance faces south, player spawns facing north):
//   Storage   x -10..4,  z -12..-4        (door from corridor at x=-3)
//   Corridor  x -10..18, z  -4..0         (doors to Living x=-2, Study x=12, Storage x=-3)
//   Living    x -10..6,  z   0..16        (front doorway south wall x=-2; doors to Study z=3.5, Bedroom z=11.5)
//   Study     x   6..18, z   0..7
//   Bedroom   x   6..18, z   7..16
import * as THREE from "three";

const H = 4.2, T = .3, DOOR_H = 3.0, S = 1.0; // ceiling, wall thickness, door height, furniture scale (layout units; whole house is then scaled by opts.scale)
const ROOMS = {
  living: { x0: -10, x1: 6, z0: 0, z1: 16 }, corridor: { x0: -10, x1: 18, z0: -4, z1: 0 },
  study: { x0: 6, x1: 18, z0: 0, z1: 7 }, bedroom: { x0: 6, x1: 18, z0: 7, z1: 16 },
  storage: { x0: -10, x1: 4, z0: -12, z1: -4 }
};
const BOOKCOL = [0x6b2a22, 0x2f4a3a, 0x3b3f66, 0x7a5a2c, 0x4a2f40, 0x8b7a4a, 0x2b2b2b, 0x5a3a28, 0x7d6a55];

function mkRng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tile(geo, u, v) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return geo; }
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function initHouseA(scene, opts = {}) {
  const origin = (opts.origin ? opts.origin.clone() : new THREE.Vector3(0, -100, 0));
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1.4; // overall house scale (rooms, ceilings, doors, furniture). Raise for bigger rooms.
  let lightScale = opts.lightScale ?? 1;
  const root = new THREE.Group(); root.name = 'HOUSE_A_INTERIOR'; root.position.copy(origin); root.scale.setScalar(SC); root.visible = false; scene.add(root);
  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], bookList = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(1207);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- textures
  const texPlank = canvasTex(512, 512, (g, w, h) => { const r = mkRng(5); for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(28,${36 + r() * 10}%,${30 + r() * 9}%)`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 24; k++) { g.strokeStyle = `rgba(30,16,6,${.06 + r() * .12})`; g.beginPath(); const y = i * 64 + r() * 64; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 5, w * .6, y + (r() - .5) * 5, w, y + (r() - .5) * 3); g.stroke(); } g.fillStyle = 'rgba(20,10,4,.75)'; g.fillRect(0, i * 64, w, 2); g.fillRect(r() * w, i * 64, 2, 64); } }, true);
  const texPlaster = canvasTex(256, 256, (g, w, h) => { const r = mkRng(9); g.fillStyle = '#d6c9ac'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < .5 ? '110,95,70' : '255,248,230'},${.03 + r() * .06})`; g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 14, 0, 7); g.fill(); } }, true);
  const texStone = canvasTex(256, 256, (g, w, h) => { const r = mkRng(3); g.fillStyle = '#3d3a35'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { let x = -r() * 30; while (x < w) { const bw = 40 + r() * 40; g.fillStyle = `hsl(35,6%,${42 + r() * 16}%)`; g.fillRect(x + 2, y + 2, bw - 4, 28); x += bw; } } }, true);
  const texRug = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#6b2c25'; g.fillRect(0, 0, w, h); for (let i = 0; i < 256; i += 4) { g.fillStyle = `rgba(0,0,0,${(i % 8) ? .05 : .1})`; g.fillRect(i, 0, 1, h); } g.strokeStyle = '#d9c9a0'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.strokeStyle = '#2f4a3a'; g.lineWidth = 12; g.strokeRect(34, 34, w - 68, h - 68); g.fillStyle = '#c9a24f'; g.beginPath(); g.moveTo(128, 60); g.lineTo(196, 128); g.lineTo(128, 196); g.lineTo(60, 128); g.closePath(); g.fill(); g.fillStyle = '#2f4a3a'; g.beginPath(); g.moveTo(128, 90); g.lineTo(166, 128); g.lineTo(128, 166); g.lineTo(90, 128); g.closePath(); g.fill(); g.fillStyle = '#6b2c25'; g.beginPath(); g.arc(128, 128, 14, 0, 7); g.fill(); });
  const texMap = canvasTex(640, 440, (g, w, h) => { // parchment map of the village (matches game layout)
    g.fillStyle = '#d9c593'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(110,80,40,${Math.random() * .06})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 20, 0, 7); g.fill(); }
    const k = 3.6, X = x => 320 + (x + 35) * k, Z = z => 230 + (z - 25) * k;
    g.strokeStyle = '#5a3d1e'; g.lineWidth = 6; g.setLineDash([10, 6]); g.beginPath(); g.arc(320, 230, 49 * k, 0, 7); g.stroke(); g.setLineDash([]);
    g.lineWidth = 7; g.strokeStyle = '#a9926a'; g.beginPath(); g.moveTo(320, 230); g.lineTo(w, 230); g.stroke();
    g.fillStyle = '#7bb0c8'; g.beginPath(); g.arc(320, 230, 7 * k, 0, 7); g.fill(); g.strokeStyle = '#2d4a5a'; g.lineWidth = 2; g.stroke();
    for (const [x, z] of [[-62, 6], [-62, 15], [-62, 24], [-8, 4], [-8, 25], [-8, 46]]) { g.fillStyle = '#8a4a32'; g.fillRect(X(x) - 11, Z(z) - 9, 22, 18); g.strokeStyle = '#3a2412'; g.lineWidth = 2; g.strokeRect(X(x) - 11, Z(z) - 9, 22, 18); }
    g.strokeStyle = '#a21'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(-62) - 8, Z(6) - 6); g.lineTo(X(-62) + 8, Z(6) + 6); g.moveTo(X(-62) + 8, Z(6) - 6); g.lineTo(X(-62) - 8, Z(6) + 6); g.stroke();
    g.fillStyle = '#3f6b36'; for (const [x, z] of [[-85, 8], [-62, -16], [-19, -3], [-81, 29]]) { g.beginPath(); g.arc(X(x), Z(z), 7, 0, 7); g.fill(); }
    g.fillStyle = '#3a2412'; g.font = 'bold 26px Georgia'; g.textAlign = 'center'; g.fillText('THE FIRST REACH', 320, 36); g.font = '14px Georgia'; g.fillText('Fountain', 320, 236); g.fillText('East Road \u2192', 565, 222);
    g.strokeStyle = '#5a3d1e'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); });
  const texGlow = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const texAO = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 10, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.9)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });

  // ---------------------------------------------------------------- materials & helpers
  const reg = m => { disposables.add(m); return m; };
  const mat = (c, r = .85, m = 0, x = {}) => reg(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x }));
  const basic = (c, x = {}) => reg(new THREE.MeshBasicMaterial({ color: c, ...x }));
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const oak = mat(0x3a2818, .8), oakD = mat(0x2a1c10, .85), wood = mat(0x7b5532, .78), woodL = mat(0x946a40, .8), bark = mat(0x4a3523, .95),
    cream = mat(0xe6dabd, .95), tan = mat(0xb59a6c, .95), iron = mat(0x2a2a2d, .5, .75), brass = mat(0xb08a3c, .35, .85), clay = mat(0x9a5a3a, .9), clay2 = mat(0xc9b08a, .9),
    glaze = mat(0x3f5f55, .35), paper = mat(0xe2d3a4, 1), green = mat(0x44663a, .9), red = mat(0x8a2e24, .6), ink = mat(0x151a36, .2, .1), soot = mat(0x14110e, 1),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), ceilM = mat(0xcbbd9d, 1), floorM = mat(0xffffff, .8, 0, { map: texPlank }), flag = mat(0x9a968c, 1, 0, { map: texStone }),
    stoneM = mat(0xcfc9bd, 1, 0, { map: texStone }), rugM = mat(0xffffff, 1, 0, { map: texRug }), rugM2 = mat(0xbac8b6, 1, 0, { map: texRug }), mapM = mat(0xffffff, 1, 0, { map: texMap }),
    blanket = mat(0x9c8a68, 1), cloak = mat(0x3d5a3a, 1);
  const winMat = basic(0xdfe9f2), lanternGlow = basic(0xffcf7a), candleFlameM = basic(0xffd27a, add),
    aoMat = basic(0x000000, { map: texAO, transparent: true, opacity: .5, depthWrite: false }),
    patchMat = basic(0xffe9b8, { map: texGlow, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }),
    portalMat = basic(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: .93 }),
    haloMat = basic(0xffffff, { map: texGlow, side: THREE.DoubleSide, ...add, opacity: .55 }),
    flameOut = basic(0xff7a18, { ...add, opacity: .8, side: THREE.DoubleSide }), flameIn = basic(0xffd060, { ...add, opacity: .9, side: THREE.DoubleSide }),
    fireGlowMat = basic(0xff7a2a, { map: texGlow, ...add, opacity: .3 });
  const U = new THREE.BoxGeometry(1, 1, 1);
  const gG = (k, f) => { if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
  const gcyl = (rt, rb, h, s = 14) => gG(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
  const gsph = (r, w = 12, h = 8) => gG(`s${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
  function put(p, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; p.add(o); return o; }
  const bx = (p, m, w, h, d, x, y, z, ry = 0) => put(p, U, m, x, y, z, w, h, d, ry);
  const cy = (p, m, rt, rb, h, x, y, z, s) => put(p, gcyl(rt, rb, h, s), m, x, y, z);
  function grp(x, z, ry = 0, sc = S) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(sc); root.add(g); g.updateMatrix(); return g; }
  function solid(x0, z0, x1, z1) { colliders.push({ x0, z0, x1, z1 }); }
  function aoBlob(cx, cz, w, d) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w + .6, d + .6), aoMat); o.rotation.x = -Math.PI / 2; o.position.set(cx, .026, cz); root.add(o); }
  function fc(g, w, d, ao = true) { // collider + contact shadow for a furniture group
    const s = Math.abs(Math.sin(g.rotation.y)); let a = w * S, b = d * S; if (s > .9) [a, b] = [b, a]; else if (s > .1) a = b = Math.hypot(a, b);
    solid(g.position.x - a / 2, g.position.z - b / 2, g.position.x + a / 2, g.position.z + b / 2); if (ao) aoBlob(g.position.x, g.position.z, a, b);
  }
  function addBook(g, x, y, z, w, h, d, rz, col) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.z = rz; o.scale.set(w, h, d); o.updateMatrix(); bookList.push([g.matrix.clone().multiply(o.matrix), col]); }
  function addLight(x, y, z, color, intensity, dist, flicker = .05) { const l = new THREE.PointLight(color, intensity * SC * SC * lightScale, dist * SC, 2); l.position.set(x, y, z); root.add(l); const o = { l, base: intensity * SC * SC, flicker, seed: rng() * 9 }; lights.push(o); return o; }
  function candle(p, x, y, z, s = 1) { cy(p, cream, .035, .038, .18 * s, x, y + .09 * s, z, 8); const f = put(p, gsph(.04, 6, 5), candleFlameM, x, y + .21 * s, z, 1, 1.6, 1); candleFlames.push(f); }
  function lantern(p, x, y, z, s = 1) { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g); bx(g, iron, .2, .03, .2, 0, 0, 0); bx(g, iron, .2, .03, .2, 0, .3, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, iron, .02, .3, .02, sx * .09, .15, sz * .09); bx(g, lanternGlow, .12, .22, .12, 0, .15, 0); put(g, gcyl(.01, .14, .08, 4), iron, 0, .35, 0); const r = put(g, new THREE.TorusGeometry(.05, .01, 5, 10), iron, 0, .42, 0); r.rotation.x = Math.PI / 2; }
  function potItem(g, x, y) { const t = (rng() * 4) | 0, m = [clay, clay2, glaze, woodL][(rng() * 4) | 0]; if (t === 0) { cy(g, m, .07, .09, .22, x + .1, y + .11, 0, 10); cy(g, m, .04, .06, .07, x + .1, y + .25, 0, 10); } else if (t === 1) cy(g, m, .13, .08, .1, x + .13, y + .05, 0, 12); else if (t === 2) { cy(g, m, .09, .09, .18, x + .1, y + .09, 0, 10); cy(g, woodL, .095, .095, .03, x + .1, y + .2, 0, 10); } else { cy(g, m, .06, .07, .16, x + .08, y + .08, 0, 8); bx(g, m, .03, .1, .03, x + .17, y + .1, 0); } }
  function fillShelf(g, kind, len, hgt, d, y0) {
    let x = -len / 2;
    while (x < len / 2 - .12) {
      if (kind === 'books' || (kind === 'mixed' && rng() < .62)) { const bw = .05 + rng() * .07, bh = Math.min(hgt - .04, .28 + rng() * .18); addBook(g, x + bw / 2, y0 + bh / 2, 0, bw, bh, d * .62, rng() < .08 ? (rng() - .5) * .4 : 0, BOOKCOL[(rng() * BOOKCOL.length) | 0]); x += bw + .004; }
      else if (kind === 'linen' && rng() < .4) { const n = 2 + ((rng() * 3) | 0); for (let i = 0; i < n; i++) bx(g, rng() < .5 ? cream : tan, .3, .07, d * .6, x + .16, y0 + .04 + i * .075, 0); x += .34; }
      else { potItem(g, x, y0); x += .22; }
    }
  }
  function bookshelf(x, z, ry, w, h, rows, kind, d = .4) {
    const g = grp(x, z, ry); bx(g, oak, .06, h, d, -w / 2 + .03, h / 2, 0); bx(g, oak, .06, h, d, w / 2 - .03, h / 2, 0); bx(g, oak, w, .08, d + .04, 0, h - .04, 0); bx(g, oak, w, .14, d + .04, 0, .07, 0); bx(g, oakD, w - .1, h, .03, 0, h / 2, -d / 2 + .015);
    const gap = (h - .2) / rows;
    for (let r = 0; r < rows; r++) { const y = .14 + r * gap; if (r > 0) bx(g, wood, w - .1, .04, d - .02, 0, y, 0); fillShelf(g, kind, w - .18, gap - .08, d, y + .02); }
    fc(g, w, d); return g;
  }
  function cabinet(x, z, ry, w, h, d, kind) {
    const g = grp(x, z, ry); bx(g, wood, w, h - .12, d, 0, .12 + (h - .12) / 2, 0); bx(g, oak, w + .04, .12, d + .04, 0, .06, 0); bx(g, oak, w + .08, .1, d + .06, 0, h, 0);
    if (kind === 'doors') for (const s of [-1, 1]) { bx(g, woodL, w / 2 - .04, h - .4, .03, s * w / 4, h / 2 + .02, d / 2 + .01); bx(g, oak, w / 2 - .22, h - .62, .02, s * w / 4, h / 2 + .02, d / 2 + .03); put(g, gsph(.03, 6, 5), brass, s * .07, h * .5, d / 2 + .06); }
    else { const cols = Math.max(2, Math.round(w / .5)), rws = Math.max(3, Math.round((h - .3) / .32)), cw = w / cols, rh = (h - .3) / rws; for (let i = 0; i < cols; i++) for (let j = 0; j < rws; j++) { const px = -w / 2 + cw * (i + .5), py = .2 + rh * (j + .5); bx(g, woodL, cw - .04, rh - .04, .03, px, py, d / 2 + .01); put(g, gsph(.022, 6, 5), brass, px, py, d / 2 + .04); } }
    fc(g, w, d); return g;
  }
  function dresser(x, z, ry, w) {
    const g = grp(x, z, ry); bx(g, wood, w, .9, .5, 0, .45, 0); bx(g, oak, w + .06, .06, .54, 0, .93, 0);
    for (const s of [-1, 1]) { bx(g, woodL, w / 2 - .06, .7, .03, s * w / 4, .45, .26); put(g, gsph(.03, 6, 5), brass, s * .07, .5, .29); bx(g, oak, .05, 1.6, .3, s * (w / 2 - .03), 1.78, -.08); }
    bx(g, oakD, w - .1, 1.6, .03, 0, 1.78, -.22);
    for (const y of [1.25, 1.85, 2.45]) { bx(g, wood, w, .04, .3, 0, y, -.08); if (y < 2.4) for (let x2 = -w / 2 + .12; x2 < w / 2 - .25;) { if (rng() < .5) { const p = put(g, gcyl(.13, .13, .02, 16), cream, x2 + .13, y + .16, -.18); p.rotation.x = Math.PI / 2 - .12; x2 += .3; } else { potItem(g, x2, y + .02); x2 += .24; } } }
    bx(g, oak, w + .06, .06, .34, 0, 2.58, -.08); fc(g, w, .5); return g;
  }
  function chair(x, z, ry) {
    const g = grp(x, z, ry); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, wood, .06, .48, .06, sx * .2, .24, sz * .2);
    bx(g, wood, .48, .06, .46, 0, .5, 0); bx(g, cream, .4, .04, .38, 0, .55, .02); for (const sx of [-1, 1]) bx(g, wood, .05, .6, .05, sx * .2, .8, -.2);
    bx(g, wood, .44, .08, .05, 0, 1.06, -.2); bx(g, wood, .4, .07, .04, 0, .9, -.2); bx(g, wood, .4, .07, .04, 0, .74, -.2); fc(g, .5, .5, false); return g;
  }
  function armchair(x, z, ry) {
    const g = grp(x, z, ry); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .08, .16, .08, sx * .34, .08, sz * .34);
    bx(g, wood, .8, .16, .8, 0, .24, 0); bx(g, cream, .62, .16, .62, 0, .4, .05); bx(g, wood, .8, .8, .14, 0, .72, -.36); bx(g, cream, .6, .55, .1, 0, .74, -.27);
    for (const s of [-1, 1]) { bx(g, wood, .12, .3, .74, s * .4, .5, 0); bx(g, cream, .12, .05, .5, s * .4, .67, .05); } fc(g, .9, .9); return g;
  }
  function table(x, z, ry, w, d, h = .78) {
    const g = grp(x, z, ry); bx(g, wood, w, .08, d, 0, h, 0); bx(g, oak, w - .16, .1, d - .16, 0, h - .1, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .12, h, .12, sx * (w / 2 - .1), h / 2, sz * (d / 2 - .1)); bx(g, oak, .06, .06, d - .3, 0, .24, 0); fc(g, w, d); return g;
  }
  function barrel(x, z) { const g = grp(x, z); const geo = gG('barrel', () => new THREE.LatheGeometry([[0, 0], [.32, 0], [.4, .28], [.43, .45], [.4, .62], [.32, .9], [0, .9]].map(p => new THREE.Vector2(p[0], p[1])), 16)); put(g, geo, wood, 0, 0, 0); for (const y of [.18, .72]) { const r = put(g, gG('hoop', () => new THREE.TorusGeometry(.4, .02, 5, 16)), iron, 0, y, 0, 1.04, 1.04, 1); r.rotation.x = Math.PI / 2; } fc(g, .86, .86); }
  function crate(x, z, ry, y = 0) { const g = grp(x, z, ry); g.position.y = y; g.updateMatrix(); bx(g, woodL, .7, .7, .7, 0, .35, 0); for (const yy of [.04, .66]) bx(g, oak, .74, .08, .74, 0, yy, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .08, .7, .08, sx * .33, .35, sz * .33); bx(g, oak, .5, .06, .74, 0, .35, 0); if (y === 0) fc(g, .74, .74); }
  function sack(x, z, s = 1) { const g = grp(x, z, 0, s); put(g, gsph(.35, 10, 8), tan, 0, .3, 0, 1, 1.1, .85); cy(g, cream, .07, .1, .14, 0, .66, 0, 8); fc(g, .7, .6, false); }
  function rug(cx, cz, w, d, m = rugM, ry = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), m); o.position.set(cx, .01, cz); o.rotation.y = ry; root.add(o); }
  function scroll(p, x, y, z, len, rz = Math.PI / 2, ry = 0) { const o = cy(p, paper, .05, .05, len, x, y, z, 8); o.rotation.z = rz; o.rotation.y = ry; cy(p, red, .052, .052, .03, x, y, z, 8).rotation.z = rz; }
  function chest(x, z, ry, w, d, h) { const g = grp(x, z, ry); bx(g, wood, w, h, d, 0, h / 2, 0); bx(g, oak, w + .04, .1, d + .04, 0, h + .02, 0); for (const s of [-1, 1]) bx(g, iron, .06, h + .04, d + .06, s * w * .32, h / 2, 0); bx(g, brass, .08, .1, .03, 0, h - .05, d / 2 + .02); fc(g, w, d); return g; }
  function curtains(g, w, y0, h) { bx(g, wood, w + 1.1, .05, .05, 0, y0 + h + .3, .3); for (const s of [-1, 1]) bx(g, cream, .36, h + .55, .06, s * (w / 2 + .3), y0 + h / 2 + .02, .28); }
  function win(x, z, theta, w, h, y0, curt) { // window on a wall face; local +z points into the room
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = theta; root.add(g);
    put(g, new THREE.PlaneGeometry(w, h), winMat, 0, y0 + h / 2, .16);
    for (const s of [-1, 1]) { bx(g, oak, .1, h + .1, .08, s * (w / 2 + .03), y0 + h / 2, .19); bx(g, oak, w + .16, .1, .08, 0, y0 + h / 2 + s * (h / 2 + .03), .19); }
    bx(g, oak, .05, h, .05, 0, y0 + h / 2, .18); bx(g, oak, w, .05, .05, 0, y0 + h / 2, .18); bx(g, oak, w + .3, .07, .3, 0, y0 - .04, .3);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.2, 3), patchMat); p.rotation.x = -Math.PI / 2; p.position.set(0, .035, 1.9); g.add(p);
    if (curt) curtains(g, w, y0, h);
  }

  // ---------------------------------------------------------------- architecture
  function roomShell(r, fm) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const fl = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .2, d), w / 4, d / 4), fm); fl.position.set(cx, -.1, cz); root.add(fl);
    bx(root, ceilM, w, .2, d, cx, H + .1, cz);
    const long = Math.max(w, d), n = Math.max(1, Math.round(long / 2.8));
    for (let i = 0; i < n; i++) { const t = (i + .5) / n * long; if (w >= d) bx(root, oak, .3, .36, d, r.x0 + t, H - .18, cz); else bx(root, oak, w, .36, .3, cx, H - .18, r.z0 + t); }
  }
  function seg(axis, fixed, s, e, y0, y1) {
    const len = e - s, mid = (s + e) / 2, hh = y1 - y0, geo = tile(axis === 'x' ? new THREE.BoxGeometry(len, hh, T) : new THREE.BoxGeometry(T, hh, len), len / 3, hh / 3);
    const m = new THREE.Mesh(geo, plaster); m.position.set(axis === 'x' ? mid : fixed, y0 + hh / 2, axis === 'x' ? fixed : mid); root.add(m);
    const L = (w, h, t, y) => axis === 'x' ? bx(root, oak, w, h, t, mid, y, fixed) : bx(root, oak, t, h, w, fixed, y, mid);
    if (y1 === H) L(len, .28, T + .1, H - .14);
    if (y0 === 0) { L(len, .18, T + .05, .09); const P = p => axis === 'x' ? bx(root, oak, .3, H, T + .1, p, H / 2, fixed) : bx(root, oak, T + .1, H, .3, fixed, H / 2, p); P(s); P(e); axis === 'x' ? solid(s, fixed - T / 2, e, fixed + T / 2) : solid(fixed - T / 2, s, fixed + T / 2, e); }
  }
  function frame(axis, fixed, c, w) {
    const dep = T + .12; for (const s of [-1, 1]) { const p = c + s * (w / 2 + .02); axis === 'x' ? bx(root, oak, .2, DOOR_H, dep, p, DOOR_H / 2, fixed) : bx(root, oak, dep, DOOR_H, .2, fixed, DOOR_H / 2, p); }
    axis === 'x' ? bx(root, oak, w + .44, .26, dep, c, DOOR_H - .05, fixed) : bx(root, oak, dep, .26, w + .44, fixed, DOOR_H - .05, c);
  }
  function addDoor(axis, fixed, c, w, swing) {
    const pivot = new THREE.Group(), lw = w - .1; if (axis === 'x') pivot.position.set(c - w / 2 + .05, 0, fixed); else pivot.position.set(fixed, 0, c - w / 2 + .05);
    const leaf = new THREE.Group(); leaf.rotation.y = axis === 'x' ? 0 : -Math.PI / 2; pivot.add(leaf);
    bx(leaf, woodL, lw, DOOR_H - .1, .1, lw / 2, (DOOR_H - .1) / 2, 0); for (let i = 1; i < 5; i++) bx(leaf, oak, .025, DOOR_H - .12, .11, lw * i / 5, (DOOR_H - .1) / 2, 0);
    for (const y of [.5, 1.5, 2.5]) bx(leaf, iron, lw * .95, .12, .12, lw / 2, y, 0);
    for (const s of [-1, 1]) put(leaf, gG('dring', () => new THREE.TorusGeometry(.09, .015, 6, 12)), iron, lw - .25, 1.4, s * .08);
    root.add(pivot); const d = { axis, pivot, swing, progress: 0, target: 0, manual: false, cx: axis === 'x' ? c : fixed, cz: axis === 'x' ? fixed : c }; doors.push(d);
    colliders.push(axis === 'x' ? { x0: c - w / 2, x1: c + w / 2, z0: fixed - .12, z1: fixed + .12, door: d } : { x0: fixed - .12, x1: fixed + .12, z0: c - w / 2, z1: c + w / 2, door: d });
  }
  function wallLine(axis, fixed, a0, a1, gaps) {
    gaps = [...gaps].sort((p, q) => p.c - q.c); let cur = a0;
    for (const g of gaps) { if (g.c - g.w / 2 - cur > .05) seg(axis, fixed, cur, g.c - g.w / 2, 0, H); cur = g.c + g.w / 2; } if (a1 - cur > .05) seg(axis, fixed, cur, a1, 0, H);
    for (const g of gaps) { seg(axis, fixed, g.c - g.w / 2, g.c + g.w / 2, DOOR_H, H); frame(axis, fixed, g.c, g.w); if (!g.portal) addDoor(axis, fixed, g.c, g.w, g.swing); }
  }
  roomShell(ROOMS.living, floorM); roomShell(ROOMS.corridor, floorM); roomShell(ROOMS.study, floorM); roomShell(ROOMS.bedroom, floorM); roomShell(ROOMS.storage, flag);
  wallLine('x', 16, -10, 18, [{ c: -2, w: 2.2, portal: true }]); wallLine('z', 18, -4, 16, []);
  wallLine('x', -4, -10, 18, [{ c: -3, w: 1.7, swing: 1 }]); wallLine('z', -10, -12, 16, []);
  wallLine('x', -12, -10, 4, []); wallLine('z', 4, -12, -4, []);
  wallLine('x', 0, -10, 18, [{ c: -2, w: 1.7, swing: -1 }, { c: 12, w: 1.7, swing: -1 }]);
  wallLine('z', 6, 0, 16, [{ c: 3.5, w: 1.7, swing: -1 }, { c: 11.5, w: 1.7, swing: -1 }]); wallLine('x', 7, 6, 18, []);

  // Glowing white exit doorway (front wall) + stop collider behind it
  const portal = new THREE.Group(); portal.position.set(-2, 0, 15.97); root.add(portal);
  put(portal, new THREE.PlaneGeometry(2.0, DOOR_H - .1), portalMat, 0, (DOOR_H - .1) / 2, 0); put(portal, new THREE.PlaneGeometry(3.8, 4.6), haloMat, 0, 1.5, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .35 })); reg(pf.material); pf.rotation.x = -Math.PI / 2; pf.position.set(-2, .04, 14.6); root.add(pf);
  solid(-3.2, 16.1, -.8, 16.6);

  // ---------------------------------------------------------------- windows
  win(-7, 16, Math.PI, 1.7, 1.7, 1.3, true); win(3.5, 16, Math.PI, 1.7, 1.7, 1.3, true); win(-10, 2.4, Math.PI / 2, 1.5, 1.7, 1.3, true); win(-10, 13.6, Math.PI / 2, 1.5, 1.7, 1.3, true);
  win(18, 3.5, -Math.PI / 2, 1.8, 1.7, 1.3, true); win(12, 16, Math.PI, 1.4, 1.5, 1.4, true);
  win(10, -4, 0, 1.4, 1.6, 1.4, false); win(15, -4, 0, 1.4, 1.6, 1.4, false); win(18, -2, -Math.PI / 2, 1.2, 1.6, 1.4, false); win(-3, -12, 0, 1.2, .8, 2.4, false);

  // ================================================================ ROOM 1 — LIVING ROOM
  (function fireplace() {
    const x0 = -9.85, dep = 1.9, cx = x0 + dep / 2;
    bx(root, stoneM, dep, H, 1.5, cx, H / 2, 6.15); bx(root, stoneM, dep, H, 1.5, cx, H / 2, 9.85); bx(root, stoneM, dep, H - 2.3, 2.2, cx, 2.3 + (H - 2.3) / 2, 8);
    bx(root, soot, .1, 2.3, 2.2, x0 + .05, 1.15, 8); bx(root, soot, dep - .3, 2.3, .05, cx - .1, 1.15, 6.95); bx(root, soot, dep - .3, 2.3, .05, cx - .1, 1.15, 9.05); bx(root, soot, dep - .3, .05, 2.2, cx - .1, 2.3, 8);
    bx(root, stoneM, 3.0, .16, 3.6, x0 + 1.5, .08, 8); bx(root, oak, .5, .22, 5.0, x0 + dep + .12, 2.45, 8);
    bx(root, iron, 1.1, .05, 1.7, x0 + .8, .22, 8);
    const log = (x, y, z, len, r, rx) => { const o = cy(root, bark, r, r, len, x, y, z, 8); if (rx) o.rotation.x = Math.PI / 2; else o.rotation.z = Math.PI / 2; return o; };
    log(x0 + .8, .32, 7.55, 1.3, .13, true); log(x0 + .8, .32, 8.45, 1.3, .13, true); log(x0 + .8, .55, 8, 1.3, .12, true); log(x0 + .45, .3, 8, .9, .12, false);
    put(root, new THREE.PlaneGeometry(1.2, 1.7), basic(0xff4a10, { ...add, opacity: .55 }), x0 + .8, .27, 8).rotation.x = -Math.PI / 2;
    [[-.55, 1.0], [-.2, .8], [.15, 1.1], [.5, .85], [0, 1.25]].forEach(([dz, h], i) => { const o = put(root, gG(`fo${h}`, () => new THREE.ConeGeometry(.24, h, 8, 1, true)), flameOut, x0 + .8, .3 + h / 2, 8 + dz), n = put(root, gG(`fi${h}`, () => new THREE.ConeGeometry(.13, h * .66, 8, 1, true)), flameIn, x0 + .8, .3 + h * .33, 8 + dz); flames.push({ o, n, i, base: h, y: .3 }); });
    fireGlow = put(root, new THREE.PlaneGeometry(4.4, 4.4), fireGlowMat, x0 + 2.0, .045, 8); fireGlow.rotation.x = -Math.PI / 2;
    // firewood stack beside the fireplace
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) cy(root, bark, .11, .11, 1.45, -9.62 + c * .23 + r * .115, .12 + r * .2, 11.6, 8).rotation.x = Math.PI / 2;
    solid(x0, 5.4, x0 + dep, 10.6); solid(x0, 10.8, -8.7, 12.4);
    // mantel dressing + tapestry
    candle(root, x0 + dep + .1, 2.56, 6.3); candle(root, x0 + dep + .1, 2.56, 9.7); cy(root, clay2, .1, .13, .3, x0 + dep + .1, 2.72, 8, 10); cy(root, iron, .1, .1, .03, x0 + dep + .1, 2.57, 8, 10);
    bx(root, oak, .08, 1.5, 2.6, x0 + dep + .04, 3.3, 8); const tp = put(root, new THREE.PlaneGeometry(2.3, 1.3), rugM, x0 + dep + .1, 3.3, 8); tp.rotation.y = Math.PI / 2;
  })();
  rug(-5.5, 8, 5, 7); rug(1.5, 8, 3.6, 5.2, rugM2);
  armchair(-6.0, 4.4, -1.1); armchair(-6.0, 11.6, -2.04);
  table(1.5, 8, 0, 1.3, 2.8);
  chair(2.85, 7.1, -Math.PI / 2); chair(2.85, 8.9, -Math.PI / 2); chair(.15, 7.1, Math.PI / 2); chair(.15, 8.9, Math.PI / 2);
  (function tableDressing() { const y = .84 * S; // on the table (world units)
    const t = new THREE.Group(); t.position.set(1.5, y, 8); root.add(t);
    candle(t, 0, .0, -.6, 1.2); candle(t, 0, 0, 0, 1.2); candle(t, 0, 0, .6, 1.2); bx(t, iron, .1, .03, 1.5, 0, 0, 0);
    cy(t, clay2, .16, .1, .12, .3, .06, -.9, 12); for (const [px, pz, c] of [[.3, -.9, 0xb8322a], [.36, -.86, 0x6c8a2a], [.26, -.84, 0xc9852a]]) put(t, gsph(.05, 8, 6), mat(c, .6), px, .16, pz);
    cy(t, glaze, .07, .09, .3, -.35, .15, .8, 10); for (const z of [-.45, .45]) for (const s of [-1, 1]) { cy(t, cream, .17, .17, .015, s * .45, .01, z * 1.6, 14); } cy(t, tan, .13, .14, .1, -.3, .05, -.5, 10);
    for (const [px, pz] of [[.4, .2], [.4, -.2]]) cy(t, brass, .04, .03, .11, px, .06, pz, 8);
  })();
  bookshelf(-6.6, .39, 0, 3.0, 2.7, 5, 'mixed'); dresser(5.5, 7.6, -Math.PI / 2, 2.4);
  // entrance furnishings: bench, coat hooks, boots, plant, basket
  { const g = grp(1.0, 15.55, Math.PI); bx(g, wood, 1.5, .08, .42, 0, .45, 0); for (const s of [-1, 1]) bx(g, oak, .08, .45, .38, s * .65, .22, 0); bx(g, cream, 1.1, .06, .34, 0, .52, 0); fc(g, 1.5, .42); }
  bx(root, oak, 1.4, .12, .06, -5.5, 2.3, 15.8); for (let i = 0; i < 3; i++) put(root, gsph(.04, 6, 5), brass, -6 + i * .5, 2.2, 15.74); bx(root, cloak, .55, 1.35, .05, -5.5, 1.55, 15.74); put(root, gG('hat', () => new THREE.ConeGeometry(.2, .3, 8)), mat(0x5a4630, 1), -6.0, 2.05, 15.72);
  for (const s of [-1, 1]) bx(root, mat(0x3a2a1c, .9), .2, .22, .4, -4 + s * .15, .11, 15.45);
  { const g = grp(-8.6, 15.2, 0); cy(g, clay, .26, .2, .45, 0, .22, 0, 12); for (let i = 0; i < 6; i++) put(g, gsph(.18, 8, 6), green, Math.sin(i) * .18, .6 + (i % 3) * .1, Math.cos(i) * .18); fc(g, .55, .55); }
  { const g = grp(-3.8, 12.6, 0); put(g, gG('bask', () => new THREE.CylinderGeometry(.34, .26, .3, 12)), woodL, 0, .15, 0); for (let i = 0; i < 3; i++) put(g, gsph(.12, 8, 6), cream, (i - 1) * .13, .3, 0); fc(g, .7, .7, false); }
  // chandelier
  { const y = 3.15, g = new THREE.Group(); g.position.set(1.5, y, 8); root.add(g); cy(g, iron, .02, .02, H - y, 0, (H - y) / 2, 0, 6);
    const ring = put(g, new THREE.TorusGeometry(.85, .04, 6, 28), iron, 0, 0, 0); ring.rotation.x = Math.PI / 2; bx(g, iron, 1.7, .04, .04, 0, 0, 0); bx(g, iron, .04, .04, 1.7, 0, 0, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; candle(g, Math.cos(a) * .85, .02, Math.sin(a) * .85, 1.2); } put(g, gsph(.1, 8, 6), iron, 0, -.3, 0); cy(g, iron, .015, .015, .3, 0, -.15, 0, 6);
    addLight(1.5, y - .2, 8, 0xffd9a0, 45, 16, .03); }
  addLight(-8.2, 1.2, 8, 0xff8b3d, 60, 18, .14);

  // ================================================================ ROOM 2 — ELDER'S STUDY
  rug(12.2, 3.6, 3.8, 2.8, rugM2, .0);
  { const g = grp(15.0, 3.5, 0); bx(g, wood, 2.4, .08, 1.2, 0, .78, 0); g.rotation.y = Math.PI / 2; g.updateMatrix(); for (const s of [-1, 1]) { bx(g, wood, 1.1, .64, .5, s * .9, .32, 0); for (let j = 0; j < 2; j++) { bx(g, woodL, .46, .26, .03, s * .9 + (s > 0 ? 0 : 0), .18 + j * .3, .26); } }
    bx(g, oak, 2.5, .06, .06, 0, .64, .55); bx(g, oakD, 2.5, .05, 1.26, 0, .81, 0).scale.y = .02; fc(g, 2.4, 1.2);
    const d = new THREE.Group(); d.position.set(15.0, .78 * S + .05, 3.5); root.add(d);
    const pr = (w, h, x, z, ry) => bx(d, paper, w, .015, h, x, 0, z, ry); pr(.5, .4, -.4, -.9, .2); pr(.42, .3, -.1, .6, -.15); pr(.4, .3, .1, -.1, .1);
    bx(d, red, .3, .04, .4, -.3, .03, 1.0, .1); bx(d, paper, .26, .03, .36, -.3, .06, 1.0, .1); cy(d, ink, .05, .06, .1, .3, .05, -1.0, 10); cy(d, ink, .04, .05, .08, .45, .04, -.8, 10); cy(d, wood, .02, .02, .03, .3, .12, -1.0, 6);
    const q = cy(d, paper, .006, .006, .45, .3, .25, -1.0, 5); q.rotation.z = .35; bx(d, paper, .02, .22, .1, .2, .33, -1.0).rotation.z = .35; scroll(d, .5, .05, .2, .55, Math.PI / 2, .1); scroll(d, .55, .05, -.2, .5, Math.PI / 2, -.1);
    cy(d, brass, .09, .1, .03, .3, .02, .1, 10); candle(d, .3, .03, .1, 1.1); put(d, gsph(.03, 6, 5), red, 0, .02, 0); }
  chair(16.6, 3.5, -Math.PI / 2);
  bookshelf(8.9, .39, 0, 3.6, 3.0, 5, 'books'); { const b = bookshelf(15.4, .39, 0, 3.6, 3.0, 5, 'books'); for (let i = 0; i < 4; i++) scroll(b, -1.0 + i * .28, 1.25, 0, .5, Math.PI / 2, 0); }
  cabinet(14.5, 6.55, Math.PI, 2.0, 1.9, .5, 'drawers'); candle(root, 13.9, 1.9 * S + .02, 6.5); candle(root, 15.1, 1.9 * S + .02, 6.5); lantern(root, 14.5, 1.9 * S + .02, 6.5, .9);
  { const g = grp(7.3, 6.2, 0); cy(g, wood, .3, .26, .7, 0, .35, 0, 12); for (let i = 0; i < 6; i++) { const a = i * 1.05; cy(g, paper, .05, .05, 1.0, Math.cos(a) * .12, .95, Math.sin(a) * .12, 8); } fc(g, .6, .6); }
  bx(root, oak, 3.4, 2.3, .06, 10.5, 2.5, 6.82); const mp = put(root, new THREE.PlaneGeometry(3.2, 2.1), mapM, 10.5, 2.5, 6.78); mp.rotation.y = Math.PI;
  { const y = 3.2, g = new THREE.Group(); g.position.set(15.0, y, 3.5); root.add(g); cy(g, iron, .015, .015, H - y - .4, 0, (H - y - .4) / 2 + .45, 0, 6); lantern(g, 0, -.1, 0, 1.3); addLight(15, y + .1, 3.5, 0xffcf8a, 28, 13, .08); }
  { const g = grp(17.55, 6.4, Math.PI); bx(g, oak, 1.0, .5, .5, 0, .25, 0); fc(g, 1.0, .5, false); } // map chest in corner

  // ================================================================ ROOM 3 — ELDER'S BEDROOM
  rug(11.5, 11.5, 4.2, 3.4);
  { const g = grp(16.75, 11.5, 0); const bw = 2.2, bd = 1.9; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bx(g, oak, .12, 2.4, .12, sx * 1.05, 1.2, sz * .92); put(g, gsph(.08, 8, 6), brass, sx * 1.05, 2.45, sz * .92); }
    bx(g, wood, bw, .3, bd, 0, .3, 0); bx(g, cream, 2.08, .25, 1.78, 0, .57, 0); bx(g, oak, .1, 1.3, bd, 1.05, .9, 0); bx(g, oak, .08, .6, bd, -1.05, .6, 0);
    for (const s of [-1, 1]) { put(g, U, cream, .82, .72, s * .45, .42, .13, .6).rotation.z = .08; bx(g, tan, 2.2, .06, .06, 0, 2.4, s * .92); bx(g, cream, 2.2, .32, .02, 0, 2.24, s * .94); bx(g, cream, .08, 1.7, .34, -1.05, 1.5, s * .74); bx(g, cream, .08, 1.7, .34, 1.05, 1.5, s * .74); } bx(g, tan, .06, .06, bd, 1.05, 2.4, 0); bx(g, tan, .06, .06, bd, -1.05, 2.4, 0); bx(g, cream, .02, .32, bd, 1.06, 2.24, 0);
    bx(g, blanket, 1.45, .09, 1.84, -.3, .72, 0); bx(g, cream, .2, .1, 1.84, .45, .73, 0); fc(g, 2.2, 1.9); }
  { const g = chest(14.6, 11.5, 0, .6, 1.3, .5); bx(g, cream, .5, .08, .5, 0, .6, .3); bx(g, tan, .5, .08, .5, 0, .68, .3).rotation.y = .1; bx(g, blanket, .5, .09, .5, 0, .6, -.3); }
  for (const z of [10.2, 12.8]) { const g = grp(17.5, z, -Math.PI / 2); bx(g, wood, .5, .06, .45, 0, .6, 0); bx(g, oak, .44, .5, .4, 0, .3, 0); bx(g, woodL, .36, .16, .03, 0, .42, .22); put(g, gsph(.02, 6, 5), brass, 0, .42, .25); fc(g, .5, .45, false); if (z < 11) lantern(g, 0, .63, 0, .9); else candle(g, 0, .63, 0, 1.1); }
  addLight(17.3, 1.45, 10.2, 0xffbe70, 22, 11, .1);
  cabinet(9.5, 7.51, 0, 1.8, 2.3, .6, 'doors');
  { const g = grp(7.2, 15.55, Math.PI); bx(g, wood, .8, .08, .5, 0, .8, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .06, .8, .06, sx * .36, .4, sz * .2); cy(g, cream, .2, .15, .1, 0, .89, 0, 14); cy(g, glaze, .08, .1, .26, .22, .97, -.1, 10); bx(g, oak, .8, .05, .5, 0, .35, 0); fc(g, .8, .5); }
  bx(root, oak, 1.2, .9, .05, 13, 2.8, 7.18); put(root, new THREE.PlaneGeometry(1.0, .7), mapM, 13, 2.8, 7.21);
  bx(root, cream, .35, .12, .3, 13.0, .06, 10.0).rotation.y = .4; // slippers
  { const g = new THREE.Group(); g.position.set(12, 1.4 + .06, 15.65); root.add(g); cy(g, clay, .07, .05, .12, 0, .06, 0, 10); for (let i = 0; i < 4; i++) put(g, gsph(.05, 6, 5), i % 2 ? red : cream, Math.sin(i * 1.6) * .06, .17 + (i % 2) * .05, Math.cos(i * 1.6) * .06); }

  // ================================================================ ROOM 4 — STORAGE
  cabinet(-8.8, -11.52, 0, 1.5, 1.9, .55, 'doors'); cabinet(-6.8, -11.52, 0, 1.5, 1.9, .55, 'doors');
  bookshelf(-9.61, -8.2, Math.PI / 2, 3.0, 2.4, 4, 'mixed'); bookshelf(3.61, -9.0, -Math.PI / 2, 3.0, 2.4, 4, 'linen');
  barrel(2.3, -11.1); barrel(1.3, -11.3); barrel(2.4, -10.0); barrel(-.4, -11.3);
  crate(3.3, -5.7, 0); crate(3.3, -5.7, .3, .7 * S); crate(2.2, -5.0, -.2); crate(-1.0, -11.3, .1); crate(-1.0, -11.3, .25, .7 * S);
  sack(-8.6, -5.0); sack(-7.7, -5.2, .9); sack(-8.8, -6.0, .8);
  table(-3.0, -8.8, 0, 2.0, .9, .72);
  { const t = new THREE.Group(); t.position.set(-3.0, .75 * S, -8.8); root.add(t); for (let i = 0; i < 6; i++) cy(t, cream, .03, .03, .3, -.6 + i * .06, .15, 0, 6); cy(t, clay2, .09, .11, .26, .3, .13, -.2, 10); cy(t, clay, .08, .1, .22, .55, .11, .1, 10); cy(t, glaze, .09, .1, .2, .8, .1, -.1, 10); for (let i = 0; i < 3; i++) put(t, gG('rope', () => new THREE.TorusGeometry(.25, .045, 6, 16)), tan, -.1 + 0, .05 + i * .08, .15).rotation.x = Math.PI / 2; bx(t, wood, .5, .12, .4, -.3, .06, .2); }
  { const g = new THREE.Group(); g.position.set(-9.62, 0, -5.3); g.rotation.z = .08; root.add(g); cy(g, wood, .02, .02, 1.7, 0, .85, 0, 6); bx(g, tan, .16, .3, .08, 0, .12, 0); }
  { const g = grp(-1.5, -5.2, 0); cy(g, wood, .22, .17, .35, 0, .17, 0, 12); const r = put(g, gG('bh', () => new THREE.TorusGeometry(.2, .015, 5, 12)), iron, 0, .45, 0); r.rotation.x = Math.PI / 2 - .3; fc(g, .5, .5, false); }
  for (let i = 0; i < 6; i++) { const x = -8 + i * 2 + ((i * 7) % 3) * .2; for (const bz of [-9.5]) { const b = new THREE.Group(); b.position.set(x, H - .55, bz + (i % 2) * 2); root.add(b); cy(b, tan, .006, .006, .4, 0, .3, 0, 4); put(b, gG('herb', () => new THREE.ConeGeometry(.08, .3, 6)), i % 2 ? green : tan, 0, 0, 0).rotation.x = Math.PI; } }
  addLight(-3, 3.0, -8, 0xffc680, 26, 12, .06);
  for (const x of [-4, -6.8]) { lantern(root, x, 2.05 * S + .15, -11.5, .8); } lantern(root, 3.6, 2.4 * S + .03, -9, .7);

  // ================================================================ CORRIDOR
  rug(4, -2, 22, 1.5, rugM2);
  for (const x of [-6, 0, 8, 15]) { bx(root, iron, .05, .05, .3, x, 2.4, -3.78); cy(root, iron, .06, .06, .03, x, 2.34, -3.65, 8); candle(root, x, 2.35, -3.65, 1.1); }
  { const g = chest(8, -3.6, 0, 1.6, .55, .5); } cabinet(14, -3.58, 0, 1.4, 1.1, .45, 'drawers');
  { const g = new THREE.Group(); g.position.set(14, 1.1 * S + .02, -3.6); root.add(g); cy(g, clay2, .12, .09, .35, .2, .17, 0, 10); for (let i = 0; i < 5; i++) put(g, gsph(.08, 6, 5), i % 2 ? red : cream, .2 + Math.sin(i * 2) * .08, .43 + i * .02, Math.cos(i * 2) * .06); lantern(g, -.3, 0, 0, .7); }
  bx(root, oak, .06, .7, .9, -9.82, 2.4, -2); bx(root, mapM, .02, .6, .8, -9.78, 2.4, -2);
  addLight(4, 3.1, -2, 0xffd29a, 34, 24, .05);

  // books as one instanced mesh
  if (bookList.length) { const im = new THREE.InstancedMesh(U, mat(0xffffff, .85), bookList.length); bookList.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color(c)); }); im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; root.add(im); }
  const amb = new THREE.HemisphereLight(0xffe6c0, 0x3b2c20, .55); root.add(amb);

  // ---------------------------------------------------------------- runtime
  const spawnLocal = new THREE.Vector3(-2, 0, 12.8), exitLocal = new THREE.Vector3(-2, 0, 15.2);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);
  function setDayTime(t) { const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2)); winMat.color.setRGB(.05 + day * .78, .07 + day * .8, .14 + day * .8); patchMat.opacity = .04 + day * .22; amb.intensity = (.28 + day * .3); }
  setDayTime(.32);
  function isBlocked(wx, wz, r = .48) { r /= SC; const x = (wx - origin.x) / SC, z = (wz - origin.z) / SC; for (const c of colliders) { if (c.door && c.door.progress >= .55) continue; const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1)); if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true; } return false; }
  function nearestDoor(wp, maxD = 3.4) { const p = toLocal(wp); let best = null, bd = maxD / SC; for (const d of doors) { const dd = Math.hypot(p.x - d.cx, p.z - d.cz); if (dd < bd) { bd = dd; best = d; } } return best; }
  function interact(wp) { const d = nearestDoor(wp); if (!d) return false; d.manual = !d.manual; return true; }
  function isAtExit(wp, r = 1.3 * SC) { const p = toLocal(wp); return active && Math.hypot(p.x - exitLocal.x, p.z - exitLocal.z) * SC < r && Math.abs(p.y) * SC < 3; }
  function constrainCamera(cam, target) { // pull a third-person camera inside the room that contains the target
    const t = toLocal(target), c = toLocal(cam.position); let room = null, bd = 1e9;
    for (const k in ROOMS) { const r = ROOMS[k], dx = Math.max(r.x0 - t.x, 0, t.x - r.x1), dz = Math.max(r.z0 - t.z, 0, t.z - r.z1), dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; room = r; } }
    const lim = [[room.x0 + .35, room.x1 - .35], [.35, H - .3], [room.z0 + .35, room.z1 - .35]], tv = [Math.max(lim[0][0], Math.min(lim[0][1], t.x)), t.y, Math.max(lim[2][0], Math.min(lim[2][1], t.z))], cv = [c.x, c.y, c.z]; let s = 1;
    for (let i = 0; i < 3; i++) { const dlt = cv[i] - tv[i]; if (Math.abs(dlt) < 1e-5) continue; if (cv[i] > lim[i][1]) s = Math.min(s, (lim[i][1] - tv[i]) / dlt); else if (cv[i] < lim[i][0]) s = Math.min(s, (lim[i][0] - tv[i]) / dlt); }
    s = THREE.MathUtils.clamp(s, 0, 1); cam.position.set(origin.x + (tv[0] + (cv[0] - tv[0]) * s) * SC, origin.y + (tv[1] + (cv[1] - tv[1]) * s) * SC, origin.z + (tv[2] + (cv[2] - tv[2]) * s) * SC); return cam;
  }
  function update(dt, playerWorld, time, dayTime) {
    if (!active) return; if (dayTime !== undefined) setDayTime(dayTime);
    flames.forEach(f => { const w = Math.sin(time * 9 + f.i * 1.7) * .22 + Math.sin(time * 17 + f.i) * .08, sy = .85 + w, sx = .92 + Math.sin(time * 7 + f.i * 2.3) * .12; f.o.scale.set(sx, sy, sx); f.n.scale.set(sx, sy * .95, sx); f.o.position.y = f.y + f.base * sy / 2; f.n.position.y = f.y + f.base * .66 * sy * .95 / 2; f.o.rotation.y += dt * .8; });
    candleFlames.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(time * 12 + i * 2.1) * .35; });
    for (const l of lights) l.l.intensity = l.base * lightScale * (1 + l.flicker * (Math.sin(time * 11 + l.seed) * .6 + Math.sin(time * 23 + l.seed * 2) * .4));
    if (fireGlow) { const k = 1 + Math.sin(time * 10) * .05; fireGlow.scale.set(k, k, k); fireGlowMat.opacity = .26 + Math.sin(time * 13) * .05; }
    const p = playerWorld ? toLocal(playerWorld) : null;
    for (const d of doors) { if (autoDoors && p) { const dd = Math.hypot(p.x - d.cx, p.z - d.cz); if (dd < 1.9) d.target = 1; else if (dd > 2.6) d.target = d.manual ? 1 : 0; } else d.target = d.manual ? 1 : 0; d.progress = THREE.MathUtils.damp(d.progress, d.target, 6, dt); d.pivot.rotation.y = d.swing * 1.5 * d.progress; }
  }
  function inside(o) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
  function enter() { // show interior; mute the village sun/fill + dim hemisphere so the interior keeps its own warm lighting
    if (active) return; active = true; root.visible = true; restore = [];
    scene.traverse(o => { if (!o.isLight || inside(o)) return; if (o.isDirectionalLight) { const v = o.visible; o.visible = false; restore.push(() => { o.visible = v; }); } else if (o.isHemisphereLight) { const i = o.intensity; o.intensity = i * .2; restore.push(() => { o.intensity = i; }); } });
  }
  function leave() { if (!active) return; active = false; root.visible = false; restore.forEach(f => f()); restore = []; doors.forEach(d => { d.progress = 0; d.target = 0; d.manual = false; d.pivot.rotation.y = 0; }); }
  function warmup(renderer, camera) { const was = root.visible; root.visible = true; renderer.compile(scene, camera); root.visible = was; }
  function dispose() {
    leave(); scene.remove(root); gcache.forEach(g => g.dispose()); U.dispose();
    root.traverse(o => { if (o.geometry && !gcache.has(o.geometry) && o.geometry !== U) o.geometry.dispose(); });
    disposables.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); [texPlank, texPlaster, texStone, texRug, texMap, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = bookList.length = 0;
  }
  return {
    id: 'house_a', group: root, origin, floorY: origin.y, ceilingHeight: H * SC, scale: SC, rooms: ROOMS, doors,
    bounds: new THREE.Box3(new THREE.Vector3(-10, 0, -12).multiplyScalar(SC).add(origin), new THREE.Vector3(18, H, 16.6).multiplyScalar(SC).add(origin)),
    spawn: { position: spawnLocal.clone().multiplyScalar(SC).add(origin), heading: Math.PI, camYaw: Math.PI },
    exit: { position: exitLocal.clone().multiplyScalar(SC).add(origin), radius: 1.3 * SC, returnPosition: opts.returnPosition ? opts.returnPosition.clone() : null },
    get active() { return active; }, enter, leave, update, isBlocked, isAtExit, interact, nearestDoor, constrainCamera, setDayTime,
    setLightScale(s) { lightScale = s; }, warmup, dispose
  };
}
export default initHouseA;
