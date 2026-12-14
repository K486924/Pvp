// HouseB.js — The young peasant couple's cottage (standalone interior for "The First Reach")
// Same API and conventions as HouseA.js. Built in its own root group at `origin` (default Y = -100,
// offset east of House A so the two interiors never overlap). Does not touch index.html or any game system.
//
// Compact floor plan (local metres == game units, +x east, +z south). Entrance faces SOUTH, like the
// exterior "cottage" door at (-62, 15):
//   Living   x -3.6..3.6, z -2.8..3.4   (portal doorway in south wall at x=0)
//   Bedroom  x -3.6..3.6, z -7.6..-2.8  (hinged door in the dividing wall at x=1.8)
import * as THREE from "three";

const H = 3.3, T = .26, DOOR_H = 2.6, STONE_H = 1.15, S = 1.2; // ceiling, wall thickness, door height, stone course, furniture scale
const ROOMS = { living: { x0: -3.6, x1: 3.6, z0: -2.8, z1: 3.4 }, bedroom: { x0: -3.6, x1: 3.6, z0: -7.6, z1: -2.8 } };

function mkRng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tile(geo, u, v) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return geo; }
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function initHouseB(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(100, -100, 0);
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1; // overall interior scale (1 = authored, realistic cottage size)
  let lightScale = opts.lightScale ?? 1;
  // Where the player re-appears outside (just in front of the exterior doorway). Tweak to taste.
  const returnPosition = opts.returnPosition ? opts.returnPosition.clone() : new THREE.Vector3(-62, 0, 19.4);
  const root = new THREE.Group(); root.name = 'HOUSE_B_INTERIOR'; root.position.copy(origin); root.scale.setScalar(SC); root.visible = false; scene.add(root);
  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(4412);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- textures
  const texPlank = canvasTex(512, 512, (g, w, h) => { const r = mkRng(5); for (let i = 0; i < 7; i++) { g.fillStyle = `hsl(30,${30 + r() * 10}%,${30 + r() * 10}%)`; g.fillRect(0, i * 73, w, 73); for (let k = 0; k < 22; k++) { g.strokeStyle = `rgba(30,16,6,${.06 + r() * .12})`; g.beginPath(); const y = i * 73 + r() * 73; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 6, w * .6, y + (r() - .5) * 6, w, y + (r() - .5) * 4); g.stroke(); } g.fillStyle = 'rgba(20,10,4,.75)'; g.fillRect(0, i * 73, w, 2); g.fillRect(r() * w, i * 73, 2, 73); } }, true);
  const texPlaster = canvasTex(256, 256, (g, w, h) => { const r = mkRng(9); g.fillStyle = '#d3c6a8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1000; i++) { g.fillStyle = `rgba(${r() < .5 ? '110,95,70' : '255,248,230'},${.03 + r() * .07})`; g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 14, 0, 7); g.fill(); } }, true);
  const texStone = canvasTex(256, 256, (g, w, h) => { const r = mkRng(3); g.fillStyle = '#37342f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { let x = -r() * 30; while (x < w) { const bw = 36 + r() * 44; g.fillStyle = `hsl(38,5%,${40 + r() * 18}%)`; g.fillRect(x + 2, y + 2, bw - 4, 28 - r() * 3); x += bw; } } }, true);
  const texMat = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b9a47a'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? '#8f7650' : '#cdb98f'; g.fillRect(x, 0, 16, h); } for (let i = 0; i < 300; i += 3) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, i, w, 1); } });
  const texGlow = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const texAO = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 10, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.9)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });

  // ---------------------------------------------------------------- materials & helpers
  const reg = m => { disposables.add(m); return m; };
  const mat = (c, r = .88, m = 0, x = {}) => reg(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x }));
  const basic = (c, x = {}) => reg(new THREE.MeshBasicMaterial({ color: c, ...x }));
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const oak = mat(0x4a3a2a), oakD = mat(0x33261a), wood = mat(0x8a6a45, .82), woodL = mat(0xa58259, .85), bark = mat(0x55402b, .95), cream = mat(0xe8e0cc, .95), offw = mat(0xdcd2ba, .95), white = mat(0xf0ead8, .95),
    tan = mat(0xb9a37a, .95), brown = mat(0x6b5238, 1), blue = mat(0x1f2f5a, 1), iron = mat(0x2e2e30, .5, .7), brass = mat(0x9c7c3a, .4, .8), clay = mat(0x9a6a48, .9), clay2 = mat(0xc4ab86, .9),
    glaze = mat(0x5f6f62, .5), green = mat(0x5a6e44, .9), soot = mat(0x14110e, 1), leather = mat(0x3d2a1c, .9),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), stone = mat(0xd0cabd, 1, 0, { map: texStone }), floorM = mat(0xffffff, .85, 0, { map: texPlank }), ceilM = mat(0xb09878, .9, 0, { map: texPlank }),
    rugM = mat(0xffffff, 1, 0, { map: texMat });
  const winMat = basic(0xdfe9f2), candleFlameM = basic(0xffd27a, add),
    aoMat = basic(0x000000, { map: texAO, transparent: true, opacity: .5, depthWrite: false }),
    patchMat = basic(0xffe9b8, { map: texGlow, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }),
    portalMat = basic(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: .93 }), haloMat = basic(0xffffff, { map: texGlow, side: THREE.DoubleSide, ...add, opacity: .55 }),
    flameOut = basic(0xff7a18, { ...add, opacity: .8, side: THREE.DoubleSide }), flameIn = basic(0xffd060, { ...add, opacity: .9, side: THREE.DoubleSide }), fireGlowMat = basic(0xff7a2a, { map: texGlow, ...add, opacity: .3 });
  const U = new THREE.BoxGeometry(1, 1, 1);
  const gG = (k, f) => { if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
  const gcyl = (rt, rb, h, s = 12) => gG(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
  const gsph = (r, w = 10, h = 7) => gG(`s${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
  function put(p, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; p.add(o); return o; }
  const bx = (p, m, w, h, d, x, y, z, ry = 0) => put(p, U, m, x, y, z, w, h, d, ry);
  const cy = (p, m, rt, rb, h, x, y, z, s) => put(p, gcyl(rt, rb, h, s), m, x, y, z);
  function grp(x, z, ry = 0, sc = S) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(sc); root.add(g); g.updateMatrix(); return g; }
  function solid(x0, z0, x1, z1) { colliders.push({ x0, z0, x1, z1 }); }
  function aoBlob(cx, cz, w, d) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w + .5, d + .5), aoMat); o.rotation.x = -Math.PI / 2; o.position.set(cx, .026, cz); root.add(o); }
  function fc(g, w, d, ao = true) {
    const s = Math.abs(Math.sin(g.rotation.y)); let a = w * S, b = d * S; if (s > .9) [a, b] = [b, a]; else if (s > .1) a = b = Math.hypot(a, b);
    solid(g.position.x - a / 2, g.position.z - b / 2, g.position.x + a / 2, g.position.z + b / 2); if (ao) aoBlob(g.position.x, g.position.z, a, b);
  }
  function addLight(x, y, z, color, intensity, dist, flicker = .05) { const l = new THREE.PointLight(color, intensity * SC * SC * lightScale, dist * SC, 2); l.position.set(x, y, z); root.add(l); lights.push({ l, base: intensity * SC * SC, flicker, seed: rng() * 9 }); }
  function candle(p, x, y, z, s = 1) { cy(p, cream, .03, .034, .16 * s, x, y + .08 * s, z, 8); candleFlames.push(put(p, gsph(.035, 6, 5), candleFlameM, x, y + .19 * s, z, 1, 1.6, 1)); }
  function potItem(g, x, y) { const t = (rng() * 4) | 0, m = [clay, clay2, glaze, woodL][(rng() * 4) | 0]; if (t === 0) { cy(g, m, .06, .08, .2, x + .09, y + .1, 0, 9); cy(g, m, .035, .05, .06, x + .09, y + .23, 0, 9); } else if (t === 1) cy(g, m, .12, .07, .09, x + .12, y + .045, 0, 10); else if (t === 2) { cy(g, m, .08, .08, .16, x + .09, y + .08, 0, 9); cy(g, woodL, .085, .085, .025, x + .09, y + .18, 0, 9); } else { cy(g, m, .055, .065, .15, x + .07, y + .075, 0, 8); bx(g, m, .025, .09, .025, x + .15, y + .09, 0); } }
  function rug(cx, cz, w, d, ry = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), rugM); o.position.set(cx, .01, cz); o.rotation.y = ry; root.add(o); }
  function table(x, z, ry, w, d, h = .74) { const g = grp(x, z, ry); bx(g, wood, w, .06, d, 0, h, 0).rotation.y = .01; bx(g, oak, w - .14, .08, d - .14, 0, h - .08, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .09, h, .09, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08)); bx(g, oak, .05, .05, d - .2, 0, .22, 0); fc(g, w, d); return g; }
  function chair(x, z, ry) { // plain ladder-back chair
    const g = grp(x, z, ry); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, wood, .05, .44, .05, sx * .18, .22, sz * .18);
    bx(g, woodL, .42, .05, .4, 0, .46, 0); for (const sx of [-1, 1]) bx(g, wood, .045, .62, .045, sx * .18, .78, -.18); for (const y of [.7, .9]) bx(g, wood, .36, .06, .03, 0, y, -.18); fc(g, .44, .42, false); return g;
  }
  function chest(x, z, ry, w, d, h) { const g = grp(x, z, ry); bx(g, wood, w, h, d, 0, h / 2, 0); bx(g, oak, w + .03, .08, d + .03, 0, h + .01, 0); for (const s of [-1, 1]) bx(g, iron, .05, h + .03, d + .04, s * w * .3, h / 2, 0); bx(g, brass, .06, .08, .025, 0, h - .04, d / 2 + .015); fc(g, w, d); return g; }
  function crate(x, z, ry, y = 0) { const g = grp(x, z, ry); g.position.y = y; g.updateMatrix(); bx(g, woodL, .6, .6, .6, 0, .3, 0); for (const yy of [.03, .57]) bx(g, oak, .63, .06, .63, 0, yy, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .06, .6, .06, sx * .28, .3, sz * .28); bx(g, oak, .45, .05, .63, 0, .3, 0); if (y === 0) fc(g, .63, .63); }
  function sack(x, z, s = 1, ry = 0) { const g = grp(x, z, ry, S * s); put(g, gsph(.3, 9, 7), tan, 0, .26, 0, 1, 1.15, .85); cy(g, cream, .06, .09, .12, 0, .58, 0, 8); fc(g, .6, .5, false); }
  function basket(x, z, fill) { const g = grp(x, z); cy(g, woodL, .27, .21, .3, 0, .15, 0, 12); put(g, gG('brim', () => new THREE.TorusGeometry(.27, .02, 5, 12)), wood, 0, .3, 0).rotation.x = Math.PI / 2; for (let i = 0; i < 4; i++) put(g, gsph(.11, 7, 6), fill, Math.sin(i * 1.7) * .1, .34, Math.cos(i * 1.7) * .1); fc(g, .55, .55, false); }
  function curtains(g, w, y0, h) { bx(g, wood, w + .7, .04, .04, 0, y0 + h + .2, .26); for (const s of [-1, 1]) bx(g, offw, .24, h + .35, .05, s * (w / 2 + .2), y0 + h / 2, .24); }
  function win(x, z, theta, w, h, y0, curt) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = theta; root.add(g);
    put(g, new THREE.PlaneGeometry(w, h), winMat, 0, y0 + h / 2, .14);
    for (const s of [-1, 1]) { bx(g, oak, .08, h + .08, .07, s * (w / 2 + .02), y0 + h / 2, .17); bx(g, oak, w + .12, .08, .07, 0, y0 + h / 2 + s * (h / 2 + .02), .17); }
    bx(g, oak, .04, h, .04, 0, y0 + h / 2, .16); bx(g, oak, w, .04, .04, 0, y0 + h / 2, .16); bx(g, oak, w + .2, .06, .22, 0, y0 - .03, .24);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, 2.2), patchMat); p.rotation.x = -Math.PI / 2; p.position.set(0, .035, 1.4); g.add(p); if (curt) curtains(g, w, y0, h);
  }
  function pegRail(x, z, theta, hang) { // wall peg rail; hang(g) adds clothes/tools in rail-local space (+z = into the room)
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = theta; root.add(g); bx(g, oak, 1.5, .1, .04, 0, 1.85, .1); for (const px of [-.5, 0, .5]) cy(g, oakD, .02, .02, .1, px, 1.85, .16, 6).rotation.x = Math.PI / 2; hang(g); return g;
  }

  // ---------------------------------------------------------------- architecture
  function roomShell(r) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const fl = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .2, d), w / 3, d / 3), floorM); fl.position.set(cx, -.1, cz); root.add(fl);
    const ce = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .16, d), w / 3, d / 3), ceilM); ce.position.set(cx, H + .08, cz); root.add(ce);
    const n = Math.max(2, Math.round(w / 1.9)); for (let i = 0; i < n; i++) bx(root, oak, .22, .26, d, r.x0 + (i + .5) / n * w, H - .13, cz);
  }
  function seg(axis, fixed, s, e, y0) {
    const len = e - s, mid = (s + e) / 2;
    const mk = (ya, yb, m, u) => { const hh = yb - ya, geo = tile(axis === 'x' ? new THREE.BoxGeometry(len, hh, T) : new THREE.BoxGeometry(T, hh, len), len / u, hh / u); const o = new THREE.Mesh(geo, m); o.position.set(axis === 'x' ? mid : fixed, ya + hh / 2, axis === 'x' ? fixed : mid); root.add(o); };
    const L = (w, h, t, y) => axis === 'x' ? bx(root, oak, w, h, t, mid, y, fixed) : bx(root, oak, t, h, w, fixed, y, mid);
    const P = p => axis === 'x' ? bx(root, oak, .2, H, T + .06, p, H / 2, fixed) : bx(root, oak, T + .06, H, .2, fixed, H / 2, p);
    if (y0 === 0) {
      mk(0, STONE_H, stone, 1.5); mk(STONE_H, H, plaster, 2.2); L(len, .12, T + .05, STONE_H); L(len, .18, T + .07, H - .09); P(s); P(e);
      const n = Math.floor(len / 2.2); for (let i = 1; i <= n; i++) P(s + len * i / (n + 1));
      axis === 'x' ? solid(s, fixed - T / 2, e, fixed + T / 2) : solid(fixed - T / 2, s, fixed + T / 2, e);
    } else { mk(y0, H, plaster, 2.2); L(len, .18, T + .07, H - .09); }
  }
  function frame(axis, fixed, c, w) {
    const dep = T + .1; for (const s of [-1, 1]) { const p = c + s * (w / 2 + .02); axis === 'x' ? bx(root, oak, .16, DOOR_H, dep, p, DOOR_H / 2, fixed) : bx(root, oak, dep, DOOR_H, .16, fixed, DOOR_H / 2, p); }
    axis === 'x' ? bx(root, oak, w + .36, .2, dep, c, DOOR_H - .04, fixed) : bx(root, oak, dep, .2, w + .36, fixed, DOOR_H - .04, c);
  }
  function addDoor(axis, fixed, c, w, swing) {
    const pivot = new THREE.Group(), lw = w - .08; if (axis === 'x') pivot.position.set(c - w / 2 + .04, 0, fixed); else pivot.position.set(fixed, 0, c - w / 2 + .04);
    const leaf = new THREE.Group(); leaf.rotation.y = axis === 'x' ? 0 : -Math.PI / 2; pivot.add(leaf);
    bx(leaf, woodL, lw, DOOR_H - .08, .08, lw / 2, (DOOR_H - .08) / 2, 0); for (let i = 1; i < 4; i++) bx(leaf, oak, .02, DOOR_H - .1, .09, lw * i / 4, (DOOR_H - .08) / 2, 0);
    for (const y of [.45, 1.15, 1.85]) bx(leaf, iron, lw * .9, .1, .1, lw / 2, y, 0); for (const s of [-1, 1]) put(leaf, gG('dring', () => new THREE.TorusGeometry(.07, .012, 6, 10)), iron, lw - .2, 1.1, s * .07);
    root.add(pivot); const d = { axis, pivot, swing, progress: 0, target: 0, manual: false, cx: axis === 'x' ? c : fixed, cz: axis === 'x' ? fixed : c }; doors.push(d);
    colliders.push(axis === 'x' ? { x0: c - w / 2, x1: c + w / 2, z0: fixed - .1, z1: fixed + .1, door: d } : { x0: fixed - .1, x1: fixed + .1, z0: c - w / 2, z1: c + w / 2, door: d });
  }
  function wallLine(axis, fixed, a0, a1, gaps) {
    gaps = [...gaps].sort((p, q) => p.c - q.c); let cur = a0;
    for (const g of gaps) { if (g.c - g.w / 2 - cur > .05) seg(axis, fixed, cur, g.c - g.w / 2, 0); cur = g.c + g.w / 2; } if (a1 - cur > .05) seg(axis, fixed, cur, a1, 0);
    for (const g of gaps) { seg(axis, fixed, g.c - g.w / 2, g.c + g.w / 2, DOOR_H); frame(axis, fixed, g.c, g.w); if (!g.portal) addDoor(axis, fixed, g.c, g.w, g.swing); }
  }
  roomShell(ROOMS.living); roomShell(ROOMS.bedroom);
  wallLine('x', 3.4, -3.6, 3.6, [{ c: 0, w: 1.6, portal: true }]); // south wall + glowing exit doorway
  wallLine('z', 3.6, -7.6, 3.4, []); wallLine('z', -3.6, -7.6, 3.4, []); wallLine('x', -7.6, -3.6, 3.6, []);
  wallLine('x', -2.8, -3.6, 3.6, [{ c: 1.8, w: 1.4, swing: 1 }]); // bedroom door, opens into the bedroom
  const portal = new THREE.Group(); portal.position.set(0, 0, 3.37); root.add(portal);
  put(portal, new THREE.PlaneGeometry(1.45, DOOR_H - .08), portalMat, 0, (DOOR_H - .08) / 2, 0); put(portal, new THREE.PlaneGeometry(3, 3.6), haloMat, 0, 1.2, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .32 })); reg(pf.material); pf.rotation.x = -Math.PI / 2; pf.position.set(0, .04, 2.3); root.add(pf);
  solid(-.95, 3.45, .95, 3.9);

  // windows (small, handmade)
  win(-2.2, 3.4, Math.PI, .95, .9, 1.25, false); win(2.4, 3.4, Math.PI, .95, .9, 1.25, true); win(1.6, -7.6, 0, .9, .9, 1.25, true);

  // ================================================================ LIVING ROOM
  (function fireplace() {
    const x0 = -3.47, dep = .9, cx = x0 + dep / 2, fz = .4;
    bx(root, stone, dep, H, .55, cx, H / 2, fz - .825); bx(root, stone, dep, H, .55, cx, H / 2, fz + .825); bx(root, stone, dep, H - 1.0, 1.1, cx, 1.0 + (H - 1.0) / 2, fz);
    bx(root, soot, .06, 1.0, 1.1, x0 + .03, .5, fz); bx(root, soot, dep - .2, 1.0, .04, cx - .08, .5, fz - .54); bx(root, soot, dep - .2, 1.0, .04, cx - .08, .5, fz + .54);
    bx(root, stone, 1.5, .1, 2.6, x0 + .75, .05, fz); bx(root, oak, .3, .16, 2.4, x0 + dep + .06, 1.5, fz);
    const log = (y, z, len) => { cy(root, bark, .07, .07, len, x0 + .4, y, z, 8).rotation.x = Math.PI / 2; };
    log(.17, fz - .2, .7); log(.17, fz + .2, .7); log(.3, fz, .7); bx(root, iron, .6, .03, .9, x0 + .4, .1, fz);
    [[-.25, .55], [0, .75], [.25, .5]].forEach(([dz, h], i) => { const o = put(root, gG(`fo${h}`, () => new THREE.ConeGeometry(.15, h, 7, 1, true)), flameOut, x0 + .4, .2 + h / 2, fz + dz), n = put(root, gG(`fi${h}`, () => new THREE.ConeGeometry(.08, h * .65, 7, 1, true)), flameIn, x0 + .4, .2 + h * .33, fz + dz); flames.push({ o, n, i, base: h, y: .2 }); });
    fireGlow = put(root, new THREE.PlaneGeometry(3.2, 3.2), fireGlowMat, x0 + 1.4, .045, fz); fireGlow.rotation.x = -Math.PI / 2;
    // hanging pot on an iron arm
    bx(root, iron, .04, .04, .5, x0 + .2, .95, fz - .1); cy(root, iron, .14, .12, .2, x0 + .4, .72, fz - .1, 10); cy(root, iron, .005, .005, .2, x0 + .4, .87, fz - .1, 4);
    // herbs + mantel items
    for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.position.set(x0 + dep + .08, 1.38, fz - .8 + i * .5); root.add(b); cy(b, tan, .004, .004, .2, 0, .1, 0, 4); put(b, gG('herb', () => new THREE.ConeGeometry(.06, .22, 6)), i % 2 ? green : tan, 0, -.05, 0).rotation.x = Math.PI; }
    candle(root, x0 + dep + .06, 1.58, fz - .8); cy(root, clay2, .06, .08, .2, x0 + dep + .06, 1.68, fz + .6, 9);
    solid(x0, fz - 1.1, x0 + dep, fz + 1.1); solid(x0, fz - 1.3, x0 + 1.5, fz + 1.3, false);
    colliders.pop(); // hearth slab is walkable-height; only the stone breast blocks
    // firewood stack
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) cy(root, bark, .075, .075, .7, -3.35 + c * .16 + r * .08, .08 + r * .14, -1.65, 8).rotation.x = Math.PI / 2; solid(-3.47, -2.05, -2.85, -1.25);
  })();
  rug(1.6, .3, 2.4, 2.0);
  table(1.6, .3, 0, .8, 1.2); chair(.7, .3, Math.PI / 2 + .05); chair(2.5, .3, -Math.PI / 2 - .04);
  { const t = new THREE.Group(); t.position.set(1.6, .74 * S + .03, .3); root.add(t); cy(t, clay2, .1, .08, .09, .05, .045, .2, 10); put(t, gsph(.045, 7, 6), mat(0xa93a2a, .6), .05, .12, .2); put(t, gsph(.045, 7, 6), mat(0x6c8a2a, .6), .11, .1, .22); cy(t, glaze, .05, .06, .2, -.12, .1, -.25, 9); cy(t, tan, .1, .11, .07, .1, .035, -.2, 10); candle(t, -.05, 0, .0, 1.1); cy(t, iron, .06, .07, .02, -.05, .01, 0, 8); }
  { // cupboard on the east wall (open pottery shelves above, doors below)
    const g = grp(3.22, -1.4, -Math.PI / 2), w = 1.1; bx(g, wood, w, .8, .42, 0, .4, 0); bx(g, oak, w + .04, .05, .46, 0, .82, 0);
    for (const s of [-1, 1]) { bx(g, woodL, w / 2 - .05, .66, .03, s * w / 4, .42, .22); put(g, gsph(.025, 6, 5), brass, s * .06, .45, .25); bx(g, oak, .05, .9, .3, s * (w / 2 - .03), 1.28, -.05); }
    bx(g, oakD, w - .08, .9, .03, 0, 1.28, -.19);
    for (const y of [.86, 1.2, 1.62]) { bx(g, wood, w, .04, .3, 0, y, -.05); if (y < 1.5) { for (let x2 = -w / 2 + .1; x2 < w / 2 - .2; x2 += .22) { if (rng() < .3) { const p = put(g, gcyl(.1, .1, .02, 14), cream, x2 + .1, y + .13, -.15); p.rotation.x = Math.PI / 2 - .12; } else potItem(g, x2, y + .02); } } }
    for (let i = 0; i < 3; i++) bx(g, offw, .3, .06, .22, -.25, 1.65 + .03 + i * .065, -.05); cy(g, tan, .08, .09, .1, .25, 1.69, -.05, 9); fc(g, w, .42);
  }
  sack(-3.05, 2.8, 1, .3); sack(-2.4, 3.0, .9, -.2); basket(-1.6, 2.95, tan); crate(-3.15, 1.95, .12); crate(-3.15, 1.95, -.1, .6 * S); basket(3.0, 1.0, white); sack(3.1, 2.9, .85);
  pegRail(3.47, 2.0, -Math.PI / 2, g => { bx(g, brown, .5, 1.25, .05, -.5, 1.18, .14); put(g, gG('hat', () => new THREE.ConeGeometry(.14, .22, 8)), mat(0x5a4630, 1), 0, 1.7, .2); const sk = bx(g, iron, .03, .5, .03, .5, 1.5, .13); sk.rotation.z = .3; bx(g, iron, .3, .03, .03, .62, 1.3, .13).rotation.z = -.5; });
  { const g = new THREE.Group(); g.position.set(-1.6, 1.95, -2.66); root.add(g); const r = put(g, gG('wreath', () => new THREE.TorusGeometry(.18, .04, 6, 14)), green, 0, 0, 0); for (let i = 0; i < 5; i++) put(g, gsph(.03, 5, 4), i % 2 ? mat(0xd9c76a) : cream, Math.cos(i * 1.26) * .18, Math.sin(i * 1.26) * .18, .03); }
  { const g = new THREE.Group(); g.position.set(.2, 1.5, -2.62); root.add(g); bx(g, wood, .9, .04, .18, 0, 0, 0); cy(g, clay2, .05, .06, .1, -.25, .07, 0, 8); cy(g, glaze, .05, .05, .09, 0, .065, 0, 8); candle(g, .27, .02, 0, 1); }
  addLight(-2.6, .8, .4, 0xff8b3d, 22, 10, .14); addLight(1.6, 1.7, .3, 0xffd9a0, 8, 7, .04);

  // ================================================================ BEDROOM
  rug(.3, -5.7, 1.3, 2.5);
  { const g = grp(-1.8, -6.28, 0), W = 1.5, D = 2.0; // double bed, head against the north wall
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .08, .34, .08, sx * (W / 2 + .02), .17, sz * (D / 2 - .04)); bx(g, wood, .07, .2, D, -W / 2 - .02, .32, 0); bx(g, wood, .07, .2, D, W / 2 + .02, .32, 0);
    bx(g, oak, W + .12, .9, .07, 0, .62, -D / 2 + .02); bx(g, oak, W + .12, .45, .06, 0, .46, D / 2 - .03); bx(g, tan, W - .06, .16, D - .1, 0, .42, 0.0); bx(g, white, W - .04, .07, D - .12, 0, .52, .02);
    bx(g, offw, W - .02, .06, D * .55, 0, .58, .36); bx(g, cream, W - .06, .09, .14, 0, .6, .08); for (const s of [-1, 1]) bx(g, cream, .55, .12, .36, s * .37, .64, -D / 2 + .3, s * .06);
    fc(g, W + .2, D + .1); }
  { const g = grp(-.2, -7.15, 0); bx(g, wood, .42, .05, .4, 0, .52, 0); bx(g, oak, .38, .46, .36, 0, .26, 0); bx(g, woodL, .3, .14, .03, 0, .38, .19); put(g, gsph(.018, 5, 4), brass, 0, .38, .22); candle(g, -.08, .545, 0, 1.1); cy(g, clay2, .045, .05, .1, .08, .6, .03, 8); cy(g, brass, .05, .05, .01, .1, .55, .1, 10).rotation.x = .2; fc(g, .42, .4, false); addLight(-.2, 1.2, -7.0, 0xffbe70, 7, 6, .1); }
  { const g = chest(-1.8, -4.45, 0, 1.0, .5, .5); bx(g, white, .38, .06, .3, -.25, .55, 0); bx(g, blue, .38, .08, .3, -.25, .61, 0).rotation.y = .06; bx(g, brown, .4, .08, .32, .2, .57, 0).rotation.y = -.05; }
  for (const [x, z, sc2, ry, m] of [[-.75, -4.1, 1.15, .3, leather], [-.5, -4.0, 1.15, .1, leather], [-2.95, -4.35, .9, -.2, brown], [-2.78, -4.3, .9, -.1, brown]]) { const b = grp(x, z, ry, S * sc2 * .8); bx(b, m, .13, .14, .3, 0, .07, 0); bx(b, m, .11, .2, .12, 0, .14, -.08); }
  pegRail(3.47, -5.4, -Math.PI / 2, g => { bx(g, brown, .42, .9, .05, -.5, 1.38, .14); const f = bx(g, blue, .4, 1.0, .05, 0, 1.33, .14); bx(g, white, .38, .35, .05, 0, 1.72, .15); bx(g, leather, .06, .5, .02, .5, 1.58, .14); });
  { const g = grp(3.0, -7.0, 0); cy(g, wood, .2, .22, .4, 0, .2, 0, 10); cy(g, clay2, .18, .13, .1, 0, .45, 0, 12); cy(g, glaze, .08, .1, .26, .08, .7, -.02, 9); fc(g, .45, .45); }
  bx(root, oakD, .5, .38, .04, -3.46 + .02, 2.0, -5.3).rotation.y = Math.PI / 2; // small framed cloth on west wall
  const amb = new THREE.HemisphereLight(0xffe6c0, 0x3b2c20, .5); root.add(amb);

  // ---------------------------------------------------------------- runtime (same API as HouseA)
  const spawnLocal = new THREE.Vector3(0, 0, 1.4), exitLocal = new THREE.Vector3(0, 0, 2.8);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);
  function setDayTime(t) { const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2)); winMat.color.setRGB(.05 + day * .78, .07 + day * .8, .14 + day * .8); patchMat.opacity = .04 + day * .22; amb.intensity = .26 + day * .3; }
  setDayTime(.32);
  function isBlocked(wx, wz, r = .48) { r /= SC; const x = (wx - origin.x) / SC, z = (wz - origin.z) / SC; for (const c of colliders) { if (c.door && c.door.progress >= .55) continue; const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1)); if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true; } return false; }
  function nearestDoor(wp, maxD = 3.4) { const p = toLocal(wp); let best = null, bd = maxD / SC; for (const d of doors) { const dd = Math.hypot(p.x - d.cx, p.z - d.cz); if (dd < bd) { bd = dd; best = d; } } return best; }
  function interact(wp) { const d = nearestDoor(wp); if (!d) return false; d.manual = !d.manual; return true; }
  function isAtExit(wp, r = .8 * SC) { const p = toLocal(wp); return active && Math.hypot(p.x - exitLocal.x, p.z - exitLocal.z) * SC < r && Math.abs(p.y) * SC < 3; }
  function constrainCamera(cam, target) {
    const t = toLocal(target), c = toLocal(cam.position); let room = null, bd = 1e9;
    for (const k in ROOMS) { const r = ROOMS[k], dx = Math.max(r.x0 - t.x, 0, t.x - r.x1), dz = Math.max(r.z0 - t.z, 0, t.z - r.z1), dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; room = r; } }
    const lim = [[room.x0 + .3, room.x1 - .3], [.3, H - .25], [room.z0 + .3, room.z1 - .3]], tv = [Math.max(lim[0][0], Math.min(lim[0][1], t.x)), t.y, Math.max(lim[2][0], Math.min(lim[2][1], t.z))], cv = [c.x, c.y, c.z]; let s = 1;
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
    for (const d of doors) { if (autoDoors && p) { const dd = Math.hypot(p.x - d.cx, p.z - d.cz); if (dd < 1.7) d.target = 1; else if (dd > 2.4) d.target = d.manual ? 1 : 0; } else d.target = d.manual ? 1 : 0; d.progress = THREE.MathUtils.damp(d.progress, d.target, 6, dt); d.pivot.rotation.y = d.swing * 1.5 * d.progress; }
  }
  function inside(o) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
  function enter() {
    if (active) return; active = true; root.visible = true; restore = [];
    scene.traverse(o => { if (!o.isLight || inside(o)) return; if (o.isDirectionalLight) { const v = o.visible; o.visible = false; restore.push(() => { o.visible = v; }); } else if (o.isHemisphereLight) { const i = o.intensity; o.intensity = i * .2; restore.push(() => { o.intensity = i; }); } });
  }
  function leave() { if (!active) return; active = false; root.visible = false; restore.forEach(f => f()); restore = []; doors.forEach(d => { d.progress = 0; d.target = 0; d.manual = false; d.pivot.rotation.y = 0; }); }
  function warmup(renderer, camera) { const was = root.visible; root.visible = true; renderer.compile(scene, camera); root.visible = was; }
  function dispose() {
    leave(); scene.remove(root); gcache.forEach(g => g.dispose()); U.dispose();
    root.traverse(o => { if (o.geometry && !gcache.has(o.geometry) && o.geometry !== U) o.geometry.dispose(); });
    disposables.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); [texPlank, texPlaster, texStone, texMat, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = 0;
  }
  return {
    id: 'house_b', group: root, origin, floorY: origin.y, ceilingHeight: H * SC, scale: SC, rooms: ROOMS, doors,
    bounds: new THREE.Box3(new THREE.Vector3(-3.6, 0, -7.6).multiplyScalar(SC).add(origin), new THREE.Vector3(3.6, H, 3.9).multiplyScalar(SC).add(origin)),
    spawn: { position: spawnLocal.clone().multiplyScalar(SC).add(origin), heading: Math.PI, camYaw: Math.PI },
    exit: { position: exitLocal.clone().multiplyScalar(SC).add(origin), radius: .8 * SC, returnPosition },
    get active() { return active; }, enter, leave, update, isBlocked, isAtExit, interact, nearestDoor, constrainCamera, setDayTime,
    setLightScale(s) { lightScale = s; }, warmup, dispose
  };
}
export default initHouseB;
