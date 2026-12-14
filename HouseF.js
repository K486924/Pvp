// HouseF.js — Granny Po's House (standalone interior + optional exterior builder for "The First Reach")
// Same API and conventions as HouseA.js, HouseB.js, and HouseE.js. Built in its own root group at
// `origin` (default Y = -100, offset east so interiors never overlap).
//
// Residents (existing NPCs — never duplicated or modified here):
//   - Granny Po — Elderly village woman
//   - Epik      — Her grandson and the village's third guard
// (Kara and Ismael live in House E. House G is the stable.)
//
// Floor plan (local metres == game units, +x east, +z south). Entrance faces SOUTH:
//   Shared Living & Hearth  x -4.6..4.6, z -1.4..4.2   (portal doorway in south wall at x=0)
//   Granny Po's Bedroom     x -4.6..0.4, z -6.4..-1.4  (hinged door in dividing wall at x=-1.6)
//   Epik's Sleeping Area    x  0.4..4.6, z -6.4..-1.4  (hinged door in dividing wall at x=2.0)
import * as THREE from "three";

const H = 3.35, T = .26, DOOR_H = 2.6, STONE_H = 1.2, S = 1.08; // ceiling, wall thickness, door height, stone course, furniture scale
const ROOMS = {
  living:     { x0: -4.6, x1: 4.6, z0: -1.4, z1: 4.2 },
  grannyRoom: { x0: -4.6, x1: 0.4, z0: -6.4, z1: -1.4 },
  epikRoom:   { x0:  0.4, x1: 4.6, z0: -6.4, z1: -1.4 }
};

function mkRng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tile(geo, u, v) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return geo; }
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function initHouseF(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(500, -100, 0);
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1.05;
  let lightScale = opts.lightScale ?? 1;
  // Exterior doorway position in the village (south-east house slot at -8, 46)
  const returnPosition = opts.returnPosition ? opts.returnPosition.clone() : new THREE.Vector3(-8, 0, 50.4);
  const root = new THREE.Group(); root.name = 'HOUSE_F_INTERIOR'; root.position.copy(origin); root.scale.setScalar(SC); root.visible = false; scene.add(root);
  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(6194);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- aged, lived-in procedural textures
  const texPlank = canvasTex(512, 512, (g, w, h) => {
    const r = mkRng(23);
    for (let i = 0; i < 7; i++) {
      const ph = Math.ceil(h / 7);
      g.fillStyle = `hsl(27,${24 + r() * 10}%,${24 + r() * 9}%)`;
      g.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = `rgba(22,12,4,${.07 + r() * .13})`;
        g.beginPath();
        const y = i * ph + r() * ph;
        g.moveTo(0, y);
        g.bezierCurveTo(w * .33, y + (r() - .5) * 6, w * .66, y + (r() - .5) * 6, w, y + (r() - .5) * 4);
        g.stroke();
      }
      // Subtle scuff / wear marks
      g.fillStyle = 'rgba(180,155,120,.04)';
      g.fillRect(r() * w * .7, i * ph + 6, 40 + r() * 90, ph - 12);
      g.fillStyle = 'rgba(16,8,3,.8)';
      g.fillRect(0, i * ph, w, 2);
      g.fillRect(r() * w, i * ph, 2, ph);
    }
  }, true);

  const texPlaster = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(31);
    g.fillStyle = '#cabca0'; // slightly warmer, older plaster
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) {
      g.fillStyle = `rgba(${r() < .55 ? '98,82,58' : '246,236,214'},${.03 + r() * .08})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 3 + r() * 15, 0, 7);
      g.fill();
    }
    // Fine plaster age cracks
    g.strokeStyle = 'rgba(72,58,40,.14)';
    g.lineWidth = 1;
    for (let c = 0; c < 6; c++) {
      g.beginPath();
      let x = r() * w, y = r() * h;
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += (r() - .5) * 32; y += (r() - .5) * 32; g.lineTo(x, y); }
      g.stroke();
    }
  }, true);

  const texStone = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(13);
    g.fillStyle = '#36322c';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      let x = -r() * 30;
      while (x < w) {
        const bw = 34 + r() * 44;
        g.fillStyle = `hsl(36,7%,${37 + r() * 17}%)`;
        g.fillRect(x + 2, y + 2, bw - 4, 28 - r() * 3);
        x += bw;
      }
    }
  }, true);

  const texQuilt = canvasTex(256, 256, (g, w, h) => {
    const pal = ['#8d4c32', '#b9935a', '#6c7a58', '#a86b4c', '#c8b288', '#75523b'];
    const sz = 32;
    for (let y = 0; y < h; y += sz) {
      for (let x = 0; x < w; x += sz) {
        g.fillStyle = pal[((x / sz) * 3 + (y / sz) * 5) % pal.length];
        g.fillRect(x, y, sz, sz);
        g.strokeStyle = 'rgba(40,26,14,.28)';
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, sz - 2, sz - 2);
      }
    }
  });

  const texRug = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9c7f58';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = (y / 16) % 3 === 0 ? '#733b2c' : (y / 16) % 3 === 1 ? '#57684a' : '#b89f76';
      g.fillRect(0, y, w, 10);
    }
    g.strokeStyle = '#d8c7a2';
    g.lineWidth = 8;
    g.strokeRect(12, 12, w - 24, h - 24);
  });

  const texShield = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2d4054';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c5983b';
    g.fillRect(w * .45, 0, w * .1, h);
    g.fillRect(0, h * .45, w, h * .1);
    g.strokeStyle = '#7b8085';
    g.lineWidth = 18;
    g.beginPath();
    g.arc(128, 128, 114, 0, Math.PI * 2);
    g.stroke();
  });

  const texGlow = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });

  const texAO = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(0,0,0,.9)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });

  // ---------------------------------------------------------------- materials & helpers
  const reg = m => { disposables.add(m); return m; };
  const mat = (c, r = .88, m = 0, x = {}) => reg(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x }));
  const basic = (c, x = {}) => reg(new THREE.MeshBasicMaterial({ color: c, ...x }));
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  const oak = mat(0x413122, .86), oakD = mat(0x2c2015, .9), wood = mat(0x7a5c3c, .84), woodL = mat(0x967550, .86),
    agedWood = mat(0x695138, .9), bark = mat(0x4f3a25, .95), cream = mat(0xe3d8be, .95), offw = mat(0xd5c8ac, .95),
    white = mat(0xece3ce, .95), tan = mat(0xb29a70, .95), brown = mat(0x624932, .95), leather = mat(0x3f2a1b, .88),
    iron = mat(0x323336, .48, .76), steel = mat(0x888f96, .36, .84), brass = mat(0xa8823c, .4, .8), copper = mat(0x9e5832, .42, .72),
    clay = mat(0x985e3c, .9), clay2 = mat(0xc4aa82, .9), glaze = mat(0x4e665c, .45), green = mat(0x4c623c, .92),
    forest = mat(0x364d36, .92), plum = mat(0x6b3a42, .92), rust = mat(0x8b462e, .92), lavender = mat(0x7c6a92, .9),
    soot = mat(0x14110e, 1),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), stone = mat(0xc9c1b2, 1, 0, { map: texStone }),
    floorM = mat(0xffffff, .86, 0, { map: texPlank }), ceilM = mat(0x9e8565, .92, 0, { map: texPlank }),
    quiltM = mat(0xffffff, .96, 0, { map: texQuilt }), rugM = mat(0xffffff, 1, 0, { map: texRug }),
    shieldM = mat(0xffffff, .58, .25, { map: texShield });

  const winMat = basic(0xdfe9f2), lanternGlow = basic(0xffcf7a), candleFlameM = basic(0xffd27a, add),
    aoMat = basic(0x000000, { map: texAO, transparent: true, opacity: .48, depthWrite: false }),
    patchMat = basic(0xffe9b8, { map: texGlow, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false }),
    portalMat = basic(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: .93 }),
    haloMat = basic(0xffffff, { map: texGlow, side: THREE.DoubleSide, ...add, opacity: .55 }),
    flameOut = basic(0xff7a18, { ...add, opacity: .8, side: THREE.DoubleSide }),
    flameIn = basic(0xffd060, { ...add, opacity: .9, side: THREE.DoubleSide }),
    fireGlowMat = basic(0xff7a2a, { map: texGlow, ...add, opacity: .3 });

  const U = new THREE.BoxGeometry(1, 1, 1);
  const gG = (k, f) => { if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
  const gcyl = (rt, rb, h, s = 12) => gG(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
  const gsph = (r, w = 10, h = 7) => gG(`s${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
  function put(p, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; p.add(o); return o; }
  const bx = (p, m, w, h, d, x, y, z, ry = 0) => put(p, U, m, x, y, z, w, h, d, ry);
  const cy = (p, m, rt, rb, h, x, y, z, s) => put(p, gcyl(rt, rb, h, s), m, x, y, z);
  function grp(x, z, ry = 0, sc = S) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(sc); root.add(g); g.updateMatrix(); return g; }
  function solid(x0, z0, x1, z1) { colliders.push({ x0, z0, x1, z1 }); }
  function aoBlob(cx, cz, w, d) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w + .48, d + .48), aoMat); o.rotation.x = -Math.PI / 2; o.position.set(cx, .026, cz); root.add(o); }
  function fc(g, w, d, ao = true) {
    const s = Math.abs(Math.sin(g.rotation.y)); let a = w * S, b = d * S; if (s > .9) [a, b] = [b, a]; else if (s > .1) a = b = Math.hypot(a, b);
    solid(g.position.x - a / 2, g.position.z - b / 2, g.position.x + a / 2, g.position.z + b / 2); if (ao) aoBlob(g.position.x, g.position.z, a, b);
  }
  function addLight(x, y, z, color, intensity, dist, flicker = .05) {
    const l = new THREE.PointLight(color, intensity * SC * SC * lightScale, dist * SC, 2);
    l.position.set(x, y, z);
    root.add(l);
    lights.push({ l, base: intensity * SC * SC, flicker, seed: rng() * 9 });
  }
  function candle(p, x, y, z, s = 1) {
    cy(p, cream, .028, .032, .15 * s, x, y + .075 * s, z, 8);
    candleFlames.push(put(p, gsph(.034, 6, 5), candleFlameM, x, y + .18 * s, z, 1, 1.6, 1));
  }
  function lantern(p, x, y, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
    bx(g, iron, .17, .026, .17, 0, 0, 0);
    bx(g, iron, .17, .026, .17, 0, .26, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, iron, .016, .26, .016, sx * .075, .13, sz * .075);
    bx(g, lanternGlow, .1, .18, .1, 0, .13, 0);
    put(g, gcyl(.01, .12, .065, 4), iron, 0, .3, 0);
    const r = put(g, gG('lringF', () => new THREE.TorusGeometry(.042, .008, 5, 10)), iron, 0, .36, 0);
    r.rotation.x = Math.PI / 2;
  }
  function potItem(g, x, y, z = 0) {
    const t = (rng() * 4) | 0, m = [clay, clay2, glaze, copper][(rng() * 4) | 0];
    if (t === 0) { cy(g, m, .055, .078, .19, x + .08, y + .095, z, 9); cy(g, m, .035, .048, .055, x + .08, y + .21, z, 9); }
    else if (t === 1) cy(g, m, .11, .068, .085, x + .11, y + .042, z, 10);
    else if (t === 2) { cy(g, m, .075, .078, .15, x + .08, y + .075, z, 9); cy(g, woodL, .08, .08, .024, x + .08, y + .165, z, 9); }
    else { cy(g, m, .052, .062, .14, x + .07, y + .07, z, 8); bx(g, m, .022, .085, .022, x + .14, y + .085, z); }
  }
  function rug(cx, cz, w, d, ry = 0) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), rugM);
    o.position.set(cx, .01, cz); o.rotation.y = ry; root.add(o);
  }
  function table(x, z, ry, w, d, h = .74, mTop = agedWood) {
    const g = grp(x, z, ry);
    bx(g, mTop, w, .06, d, 0, h, 0);
    bx(g, oak, w - .14, .08, d - .14, 0, h - .08, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .085, h, .085, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08));
    bx(g, oak, .05, .05, d - .22, 0, .22, 0);
    fc(g, w, d);
    return g;
  }
  function chair(x, z, ry) {
    const g = grp(x, z, ry);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, wood, .048, .44, .048, sx * .18, .22, sz * .18);
    bx(g, woodL, .42, .05, .4, 0, .46, 0);
    for (const sx of [-1, 1]) bx(g, wood, .045, .6, .045, sx * .18, .77, -.18);
    for (const y of [.68, .88]) bx(g, agedWood, .36, .06, .03, 0, y, -.18);
    fc(g, .44, .42, false);
    return g;
  }
  function stool(x, z) {
    const g = grp(x, z, 0);
    cy(g, agedWood, .21, .21, .055, 0, .44, 0, 12);
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI * 2 / 3);
      const leg = bx(g, oak, .042, .44, .042, Math.cos(a) * .12, .22, Math.sin(a) * .12);
      leg.rotation.z = -Math.cos(a) * .12;
      leg.rotation.x = Math.sin(a) * .12;
    }
    fc(g, .44, .44, false);
    return g;
  }
  function chest(x, z, ry, w = .96, d = .48, h = .48) {
    const g = grp(x, z, ry);
    bx(g, agedWood, w, h, d, 0, h / 2, 0);
    bx(g, oak, w + .03, .08, d + .03, 0, h + .01, 0);
    for (const s of [-1, 1]) bx(g, iron, .045, h + .03, d + .04, s * w * .31, h / 2, 0);
    bx(g, brass, .06, .08, .025, 0, h - .04, d / 2 + .015);
    fc(g, w, d);
    return g;
  }
  function basket(x, z, fillMat) {
    const g = grp(x, z);
    cy(g, woodL, .26, .2, .28, 0, .14, 0, 12);
    put(g, gG('brimF', () => new THREE.TorusGeometry(.26, .018, 5, 12)), wood, 0, .28, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) put(g, gsph(.095, 7, 6), fillMat, Math.sin(i * 1.7) * .09, .32, Math.cos(i * 1.7) * .09);
    fc(g, .52, .52, false);
    return g;
  }
  function sack(x, z, s = 1, ry = 0) {
    const g = grp(x, z, ry, S * s);
    put(g, gsph(.28, 9, 7), tan, 0, .24, 0, 1, 1.12, .85);
    cy(g, cream, .055, .085, .11, 0, .54, 0, 8);
    fc(g, .56 * s, .48 * s, false);
    return g;
  }
  function curtains(g, w, y0, h, m = offw) {
    bx(g, wood, w + .7, .04, .04, 0, y0 + h + .2, .25);
    for (const s of [-1, 1]) bx(g, m, .24, h + .35, .05, s * (w / 2 + .2), y0 + h / 2, .23);
  }
  function win(x, z, theta, w, h, y0, curt, curtMat = offw) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = theta; root.add(g);
    put(g, new THREE.PlaneGeometry(w, h), winMat, 0, y0 + h / 2, .14);
    for (const s of [-1, 1]) {
      bx(g, oak, .08, h + .08, .07, s * (w / 2 + .02), y0 + h / 2, .17);
      bx(g, oak, w + .12, .08, .07, 0, y0 + h / 2 + s * (h / 2 + .02), .17);
    }
    bx(g, oak, .04, h, .04, 0, y0 + h / 2, .16);
    bx(g, oak, w, .04, .04, 0, y0 + h / 2, .16);
    bx(g, oak, w + .22, .06, .24, 0, y0 - .03, .24);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.25, 2.2), patchMat);
    p.rotation.x = -Math.PI / 2; p.position.set(0, .035, 1.4); g.add(p);
    if (curt) curtains(g, w, y0, h, curtMat);
  }

  // ---------------------------------------------------------------- architecture
  function roomShell(r) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const fl = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .2, d), w / 3.1, d / 3.1), floorM);
    fl.position.set(cx, -.1, cz); root.add(fl);
    const ce = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .16, d), w / 3.1, d / 3.1), ceilM);
    ce.position.set(cx, H + .08, cz); root.add(ce);
    const n = Math.max(2, Math.round(w / 1.9));
    for (let i = 0; i < n; i++) bx(root, oak, .22, .26, d, r.x0 + (i + .5) / n * w, H - .13, cz);
  }
  function seg(axis, fixed, s, e, y0) {
    const len = e - s, mid = (s + e) / 2;
    const mk = (ya, yb, m, u) => {
      const hh = yb - ya;
      const geo = tile(axis === 'x' ? new THREE.BoxGeometry(len, hh, T) : new THREE.BoxGeometry(T, hh, len), len / u, hh / u);
      const o = new THREE.Mesh(geo, m);
      o.position.set(axis === 'x' ? mid : fixed, ya + hh / 2, axis === 'x' ? fixed : mid);
      root.add(o);
    };
    const L = (w, h, t, y) => axis === 'x' ? bx(root, oak, w, h, t, mid, y, fixed) : bx(root, oak, t, h, w, fixed, y, mid);
    const P = p => axis === 'x' ? bx(root, oak, .2, H, T + .06, p, H / 2, fixed) : bx(root, oak, T + .06, H, .2, fixed, H / 2, p);
    if (y0 === 0) {
      mk(0, STONE_H, stone, 1.5);
      mk(STONE_H, H, plaster, 2.2);
      L(len, .12, T + .05, STONE_H);
      L(len, .18, T + .07, H - .09);
      P(s); P(e);
      const n = Math.floor(len / 2.3);
      for (let i = 1; i <= n; i++) P(s + len * i / (n + 1));
      axis === 'x' ? solid(s, fixed - T / 2, e, fixed + T / 2) : solid(fixed - T / 2, s, fixed + T / 2, e);
    } else {
      mk(y0, H, plaster, 2.2);
      L(len, .18, T + .07, H - .09);
    }
  }
  function frame(axis, fixed, c, w) {
    const dep = T + .1;
    for (const s of [-1, 1]) {
      const p = c + s * (w / 2 + .02);
      axis === 'x' ? bx(root, oak, .16, DOOR_H, dep, p, DOOR_H / 2, fixed) : bx(root, oak, dep, DOOR_H, .16, fixed, DOOR_H / 2, p);
    }
    axis === 'x' ? bx(root, oak, w + .36, .2, dep, c, DOOR_H - .04, fixed) : bx(root, oak, dep, .2, w + .36, fixed, DOOR_H - .04, c);
  }
  function addDoor(axis, fixed, c, w, swing) {
    const pivot = new THREE.Group(), lw = w - .08;
    if (axis === 'x') pivot.position.set(c - w / 2 + .04, 0, fixed); else pivot.position.set(fixed, 0, c - w / 2 + .04);
    const leaf = new THREE.Group(); leaf.rotation.y = axis === 'x' ? 0 : -Math.PI / 2; pivot.add(leaf);
    bx(leaf, woodL, lw, DOOR_H - .08, .08, lw / 2, (DOOR_H - .08) / 2, 0);
    for (let i = 1; i < 4; i++) bx(leaf, oak, .02, DOOR_H - .1, .09, lw * i / 4, (DOOR_H - .08) / 2, 0);
    for (const y of [.45, 1.18, 1.92]) bx(leaf, iron, lw * .9, .095, .095, lw / 2, y, 0);
    for (const s of [-1, 1]) put(leaf, gG('dringF', () => new THREE.TorusGeometry(.07, .012, 6, 10)), iron, lw - .2, 1.12, s * .068);
    root.add(pivot);
    const d = { axis, pivot, swing, progress: 0, target: 0, manual: false, cx: axis === 'x' ? c : fixed, cz: axis === 'x' ? fixed : c };
    doors.push(d);
    colliders.push(axis === 'x'
      ? { x0: c - w / 2, x1: c + w / 2, z0: fixed - .1, z1: fixed + .1, door: d }
      : { x0: fixed - .1, x1: fixed + .1, z0: c - w / 2, z1: c + w / 2, door: d });
  }
  function wallLine(axis, fixed, a0, a1, gaps) {
    gaps = [...gaps].sort((p, q) => p.c - q.c);
    let cur = a0;
    for (const g of gaps) {
      if (g.c - g.w / 2 - cur > .05) seg(axis, fixed, cur, g.c - g.w / 2, 0);
      cur = g.c + g.w / 2;
    }
    if (a1 - cur > .05) seg(axis, fixed, cur, a1, 0);
    for (const g of gaps) {
      seg(axis, fixed, g.c - g.w / 2, g.c + g.w / 2, DOOR_H);
      frame(axis, fixed, g.c, g.w);
      if (!g.portal) addDoor(axis, fixed, g.c, g.w, g.swing);
    }
  }

  roomShell(ROOMS.living);
  roomShell(ROOMS.grannyRoom);
  roomShell(ROOMS.epikRoom);

  // Exterior walls & interior partitions
  wallLine('x', 4.2, -4.6, 4.6, [{ c: 0, w: 1.7, portal: true }]); // south entrance wall
  wallLine('z', 4.6, -6.4, 4.2, []); // east wall
  wallLine('z', -4.6, -6.4, 4.2, []); // west wall
  wallLine('x', -6.4, -4.6, 4.6, []); // north back wall
  wallLine('x', -1.4, -4.6, 4.6, [
    { c: -1.6, w: 1.4, swing: 1 }, // door to Granny Po's bedroom
    { c:  2.0, w: 1.4, swing: 1 }  // door to Epik's sleeping area
  ]);
  wallLine('z', 0.4, -6.4, -1.4, []); // solid dividing wall between Granny Po's room and Epik's room

  // Glowing exit doorway + outer stop collider
  const portal = new THREE.Group(); portal.position.set(0, 0, 4.17); root.add(portal);
  put(portal, new THREE.PlaneGeometry(1.55, DOOR_H - .08), portalMat, 0, (DOOR_H - .08) / 2, 0);
  put(portal, new THREE.PlaneGeometry(3.0, 3.6), haloMat, 0, 1.25, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .32 }));
  reg(pf.material); pf.rotation.x = -Math.PI / 2; pf.position.set(0, .04, 3.0); root.add(pf);
  solid(-1.0, 4.25, 1.0, 4.7);

  // Windows (warm curtained cottage windows)
  win(-2.6, 4.2, Math.PI, 1.05, .95, 1.3, true, offw);
  win(2.6, 4.2, Math.PI, 1.05, .95, 1.3, true, offw);
  win(-2.2, -6.4, 0, 1.0, .95, 1.3, true, cream); // Granny Po's bedroom window
  win(2.4, -6.4, 0, 1.0, .95, 1.3, true, offw);   // Epik's bedroom window

  // ================================================================ ROOM 1 — SHARED LIVING & COOKING HEARTH
  (function cookingHearth() {
    const x0 = -4.46, dep = .94, cx = x0 + dep / 2, fz = 1.15;
    bx(root, stone, dep, H, .6, cx, H / 2, fz - .9);
    bx(root, stone, dep, H, .6, cx, H / 2, fz + .9);
    bx(root, stone, dep, H - 1.1, 1.2, cx, 1.1 + (H - 1.1) / 2, fz);
    bx(root, soot, .06, 1.1, 1.2, x0 + .03, .55, fz);
    bx(root, soot, dep - .18, 1.1, .04, cx - .08, .55, fz - .58);
    bx(root, soot, dep - .18, 1.1, .04, cx - .08, .55, fz + .58);
    // Stone hearth apron & aged timber mantel
    bx(root, stone, 1.55, .1, 2.75, x0 + .775, .05, fz);
    bx(root, oak, .32, .16, 2.55, x0 + dep + .07, 1.56, fz);
    // Logs & iron grate
    const log = (y, z, len) => { cy(root, bark, .072, .072, len, x0 + .42, y, z, 8).rotation.x = Math.PI / 2; };
    log(.17, fz - .22, .74); log(.17, fz + .22, .74); log(.3, fz, .72);
    bx(root, iron, .64, .03, .96, x0 + .42, .1, fz);
    // Flames & hearth glow
    [[-.26, .58], [0, .78], [.26, .54]].forEach(([dz, h], i) => {
      const o = put(root, gG(`foF${h}`, () => new THREE.ConeGeometry(.15, h, 7, 1, true)), flameOut, x0 + .42, .2 + h / 2, fz + dz);
      const n = put(root, gG(`fiF${h}`, () => new THREE.ConeGeometry(.08, h * .65, 7, 1, true)), flameIn, x0 + .42, .2 + h * .33, fz + dz);
      flames.push({ o, n, i, base: h, y: .2 });
    });
    fireGlow = put(root, new THREE.PlaneGeometry(3.4, 3.4), fireGlowMat, x0 + 1.45, .045, fz);
    fireGlow.rotation.x = -Math.PI / 2;

    // Iron swing crane & cast-iron cooking stew pot
    bx(root, iron, .04, .04, .56, x0 + .22, .98, fz - .08);
    cy(root, iron, .16, .13, .22, x0 + .42, .72, fz - .08, 12);
    cy(root, iron, .006, .006, .22, x0 + .42, .88, fz - .08, 5);
    // Copper kettle sitting on the warm hearthstone
    cy(root, copper, .1, .13, .16, x0 + 1.15, .18, fz + .75, 12);
    put(root, gG('kethF', () => new THREE.TorusGeometry(.09, .012, 5, 10, Math.PI)), iron, x0 + 1.15, .28, fz + .75);
    // Hearth poker & ash shovel leaning by the stone jamb
    cy(root, iron, .012, .012, .95, x0 + 1.05, .52, fz - .98, 6).rotation.z = .08;
    cy(root, iron, .012, .012, .92, x0 + 1.12, .5, fz - 1.06, 6).rotation.z = .06;
    bx(root, iron, .1, .14, .015, x0 + 1.09, .14, fz - 1.06);

    // Dried herbs hanging from the mantel + keepsake mantel jars & candle
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Group(); b.position.set(x0 + dep + .09, 1.43, fz - .9 + i * .45); root.add(b);
      cy(b, tan, .004, .004, .2, 0, .1, 0, 4);
      put(b, gG('herbF', () => new THREE.ConeGeometry(.06, .22, 6)), i % 2 ? green : lavender, 0, -.05, 0).rotation.x = Math.PI;
    }
    candle(root, x0 + dep + .07, 1.64, fz - .85);
    cy(root, clay2, .065, .085, .21, x0 + dep + .07, 1.75, fz + .25, 9);
    cy(root, glaze, .055, .065, .17, x0 + dep + .07, 1.73, fz + .68, 9);
    bx(root, oakD, .04, .42, .52, x0 + dep + .05, 2.02, fz - .18); // aged small wall plaque

    // Firewood stack beside the hearth
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) {
      cy(root, bark, .078, .078, .75, -4.32 + c * .165 + r * .08, .08 + r * .145, -.45, 8).rotation.x = Math.PI / 2;
    }
    solid(x0, fz - 1.18, x0 + dep, fz + 1.18);
    solid(x0, -.88, -3.72, -.02);
  })();

  // Patchwork hearth rug & Granny Po's favorite fireside armchair with knitting basket
  rug(-1.85, 1.25, 2.2, 2.6);
  {
    const g = grp(-2.25, 2.25, -2.35);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .065, .16, .065, sx * .28, .08, sz * .28);
    bx(g, agedWood, .68, .14, .68, 0, .22, 0);
    bx(g, quiltM, .54, .12, .54, 0, .35, .04);
    bx(g, agedWood, .68, .68, .11, 0, .62, -.3);
    bx(g, cream, .52, .46, .08, 0, .64, -.23);
    for (const s of [-1, 1]) bx(g, wood, .1, .26, .62, s * .34, .44, 0);
    fc(g, .76, .76);
  }
  basket(-1.55, 2.65, plum); // yarn / knitting basket beside Granny's chair

  // Shared dining table & 3 worn chairs (Granny Po, Epik, and a spare guest seat)
  rug(1.75, 1.25, 2.4, 2.2);
  table(1.75, 1.25, 0, .96, 1.48, .74, agedWood);
  chair(.92, 1.25, Math.PI / 2 + .06);
  chair(2.58, 1.25, -Math.PI / 2 - .05);
  chair(1.75, 2.22, Math.PI + .08);
  {
    // Lived-in table setting: soup bowls, wooden spoons, loaf of bread, glazed pitcher, tallow candle
    const t = new THREE.Group(); t.position.set(1.75, .74 * S + .032, 1.25); root.add(t);
    cy(t, clay2, .11, .07, .07, -.26, .035, -.22, 10);
    cy(t, clay2, .11, .07, .07, .26, .035, .18, 10);
    bx(t, woodL, .18, .016, .03, -.1, .01, -.22, .3);
    bx(t, woodL, .18, .016, .03, .1, .01, .18, -.2);
    put(t, gsph(.11, 9, 7), tan, .05, .055, -.42, 1.3, .7, .9); // bread loaf on wooden board
    bx(t, wood, .32, .02, .22, .05, .01, -.42);
    cy(t, glaze, .055, .075, .21, -.22, .105, .36, 10);
    cy(t, iron, .06, .07, .02, .02, .01, .02, 8);
    candle(t, .02, .02, .02, 1.1);
  }

  // Tall kitchen dresser & household supply shelves along the east wall (x = 4.2, z = 1.25)
  {
    const g = grp(4.2, 1.25, -Math.PI / 2), w = 1.75;
    bx(g, agedWood, w, .82, .46, 0, .41, 0);
    bx(g, oak, w + .05, .05, .5, 0, .84, 0);
    for (const s of [-1, 1]) {
      bx(g, woodL, w / 2 - .06, .66, .03, s * w / 4, .42, .24);
      put(g, gsph(.024, 6, 5), brass, s * .07, .45, .27);
      bx(g, oak, .05, 1.22, .32, s * (w / 2 - .03), 1.46, -.06);
    }
    bx(g, oakD, w - .08, 1.22, .03, 0, 1.46, -.21);
    for (const y of [.88, 1.28, 1.68, 2.06]) {
      bx(g, wood, w, .04, .32, 0, y, -.06);
      if (y < 2.0) {
        for (let x2 = -w / 2 + .12; x2 < w / 2 - .22; x2 += .24) {
          if (rng() < .32) {
            const p = put(g, gcyl(.1, .1, .02, 14), cream, x2 + .1, y + .13, -.16);
            p.rotation.x = Math.PI / 2 - .14;
          } else {
            potItem(g, x2, y + .02, -.04);
          }
        }
      }
    }
    // Folded dishcloths & wooden spice box on top
    for (let i = 0; i < 3; i++) bx(g, i % 2 ? offw : plum, .32, .055, .24, -.45, 2.1 + i * .06, -.06);
    bx(g, copper, .26, .16, .2, .45, 2.16, -.06);
    fc(g, w, .46);
  }

  // Hanging cooking utensils shelf on the north living wall (between the two bedroom doors, x = 0.2, z = -1.2)
  {
    const g = new THREE.Group(); g.position.set(.2, 1.65, -1.24); root.add(g);
    bx(g, agedWood, 1.4, .05, .2, 0, 0, 0);
    cy(g, clay, .06, .07, .14, -.42, .095, 0, 9);
    cy(g, glaze, .055, .065, .13, -.15, .09, 0, 9);
    cy(g, clay2, .065, .055, .12, .16, .085, 0, 9);
    cy(g, copper, .07, .07, .12, .44, .085, 0, 9);
    // Hanging iron ladle & copper skillet below the shelf
    cy(g, iron, .012, .012, .32, -.3, -.18, .05, 6);
    put(g, gsph(.045, 7, 5), iron, -.3, -.35, .05);
    cy(g, copper, .1, .1, .03, .22, -.26, .05, 12).rotation.x = Math.PI / 2;
    cy(g, iron, .014, .014, .22, .22, -.11, .05, 6);
  }

  // Entryway lived-in touches: coat pegs, worn boots, vegetable baskets & flour sacks
  {
    const g = new THREE.Group(); g.position.set(4.46, 0, 3.0); g.rotation.y = -Math.PI / 2; root.add(g);
    bx(g, oak, 1.4, .09, .04, 0, 1.82, .05);
    for (const px of [-.45, 0, .45]) cy(g, oakD, .018, .018, .09, px, 1.82, .11, 6).rotation.x = Math.PI / 2;
    bx(g, plum, .46, 1.05, .05, -.45, 1.26, .11);   // Granny Po's shawl
    bx(g, forest, .48, 1.18, .05, .45, 1.2, .11);   // Epik's cloak
  }
  sack(-3.95, 3.65, .95, .2);
  basket(-3.1, 3.72, rust);
  sack(3.95, 3.68, .9, -.15);
  basket(3.15, 3.72, tan);
  // Worn shoes near the south entrance
  for (const [bxp, bzp, ry] of [[1.35, 3.85, .15], [1.56, 3.82, -.05]]) {
    const b = grp(bxp, bzp, ry, S * .9);
    bx(b, leather, .12, .12, .26, 0, .06, 0);
  }

  // Living room lighting
  addLight(-3.4, .9, 1.15, 0xff8b3d, 26, 11, .14);
  addLight(1.75, 1.75, 1.25, 0xffd594, 14, 9, .04);

  // ================================================================ ROOM 2 — GRANNY PO'S BEDROOM (NORTHWEST)
  rug(-1.95, -3.75, 1.65, 2.2);

  // Old wooden bed with slightly worn mattress, pillow & simple quilted blanket (x = -3.25, z = -4.95)
  {
    const g = grp(-3.25, -4.95, 0), W = 1.22, D = 1.98;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, oak, .085, sz < 0 ? 1.05 : .54, .085, sx * (W / 2 + .02), (sz < 0 ? 1.05 : .54) / 2, sz * (D / 2 - .03));
    }
    bx(g, agedWood, .065, .18, D, -W / 2 - .02, .3, 0);
    bx(g, agedWood, .065, .18, D, W / 2 + .02, .3, 0);
    bx(g, oak, W + .1, .76, .065, 0, .62, -D / 2 + .02); // worn carved headboard
    bx(g, oak, W + .1, .38, .055, 0, .42, D / 2 - .02);  // footboard
    // Slightly worn mattress (subtle dip/age via layered linen & soft sagged center pad)
    bx(g, tan, W - .06, .15, D - .1, 0, .39, 0);
    bx(g, offw, W - .04, .055, D - .12, 0, .485, .01);
    // Simple quilt blanket & folded edge
    bx(g, quiltM, W - .02, .065, D * .62, 0, .54, .27);
    bx(g, cream, W - .04, .075, .15, 0, .55, -.28);
    // Soft plump pillow
    put(g, U, cream, 0, .575, -D / 2 + .33, .72, .13, .38).rotation.x = .07;
    fc(g, W + .18, D + .1);
  }

  // Bedside table with warm glowing lantern & teacup (x = -2.0, z = -5.85)
  {
    const g = grp(-2.0, -5.85, 0);
    bx(g, agedWood, .48, .05, .45, 0, .54, 0);
    bx(g, oak, .44, .48, .41, 0, .27, 0);
    bx(g, woodL, .36, .15, .03, 0, .39, .22);
    put(g, gsph(.018, 5, 4), brass, 0, .39, .25);
    lantern(g, -.06, .565, -.02, .9);
    cy(g, clay2, .048, .052, .09, .12, .61, .08, 9);
    fc(g, .5, .47, false);
    addLight(-2.0, 1.15, -5.8, 0xffbe6a, 14, 7.5, .09);
  }

  // Personal wooden chest at the foot of Granny Po's bed (x = -3.25, z = -3.3)
  {
    const c = chest(-3.25, -3.3, 0, .98, .48, .48);
    bx(c, quiltM, .46, .08, .34, -.2, .56, 0).rotation.y = .05;
    bx(c, cream, .36, .06, .28, .22, .55, .02).rotation.y = -.08;
  }

  // Small chest of drawers with personal keepsakes & old household objects (x = -.42, z = -5.88)
  {
    const g = grp(-.42, -5.88, 0), w = 1.05, h = .96, d = .48;
    bx(g, agedWood, w, h, d, 0, h / 2, 0);
    bx(g, oak, w + .05, .06, d + .05, 0, h + .02, 0);
    for (let j = 0; j < 3; j++) {
      const py = .18 + j * .27;
      bx(g, woodL, w - .12, .22, .03, 0, py, d / 2 + .01);
      for (const s of [-1, 1]) put(g, gsph(.02, 6, 5), brass, s * .22, py, d / 2 + .04);
    }
    // Top keepsakes: dried lavender vase, brass candlestick, small heirloom wooden box
    cy(g, glaze, .055, .075, .18, -.32, h + .14, -.04, 10);
    for (let i = 0; i < 4; i++) put(g, gsph(.038, 6, 5), lavender, -.32 + Math.sin(i * 1.6) * .04, h + .26 + (i % 2) * .04, -.04 + Math.cos(i * 1.6) * .04);
    bx(g, oak, .26, .12, .18, .05, h + .11, 0, .06);
    bx(g, brass, .27, .02, .19, .05, h + .17, 0, .06);
    cy(g, brass, .06, .07, .025, .36, h + .06, .04, 10);
    candle(g, .36, h + .07, .04, .95);
    fc(g, w, d);
  }

  // Small wall shelf & framed tapestry/embroidery on west wall of Granny Po's room
  {
    const g = new THREE.Group(); g.position.set(-4.44, 1.55, -3.3); g.rotation.y = Math.PI / 2; root.add(g);
    bx(g, agedWood, .9, .045, .18, 0, 0, 0);
    cy(g, clay, .05, .06, .12, -.25, .08, 0, 9);
    cy(g, clay2, .055, .055, .1, .05, .07, 0, 9);
    cy(g, glaze, .045, .055, .13, .28, .085, 0, 9);
  }
  bx(root, oakD, .04, .48, .62, -4.44, 2.05, -4.95);
  put(root, new THREE.PlaneGeometry(.52, .38), quiltM, -4.41, 2.05, -4.95).rotation.y = Math.PI / 2;
  stool(-.45, -3.55);

  // ================================================================ ROOM 3 — EPIK'S SLEEPING AREA (NORTHEAST)
  rug(2.2, -3.75, 1.45, 2.1);

  // Epik's simple single bed (x = 3.45, z = -4.95)
  {
    const g = grp(3.45, -4.95, 0), W = 1.05, D = 1.98;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, oak, .075, sz < 0 ? .95 : .5, .075, sx * (W / 2 + .02), (sz < 0 ? .95 : .5) / 2, sz * (D / 2 - .03));
    }
    bx(g, wood, .06, .17, D, -W / 2 - .015, .29, 0);
    bx(g, wood, .06, .17, D, W / 2 + .015, .29, 0);
    bx(g, oak, W + .08, .66, .06, 0, .58, -D / 2 + .02);
    bx(g, oak, W + .08, .34, .05, 0, .4, D / 2 - .02);
    bx(g, tan, W - .06, .14, D - .1, 0, .38, 0);
    bx(g, white, W - .04, .05, D - .12, 0, .475, .01);
    bx(g, forest, W - .02, .06, D * .62, 0, .53, .28); // simple dark-green guard wool blanket
    bx(g, tan, W - .04, .065, .13, 0, .54, -.28);
    put(g, U, cream, 0, .56, -D / 2 + .32, .64, .11, .36).rotation.x = .06;
    fc(g, W + .16, D + .1);
  }

  // Epik's wooden chest at the foot of his bed (x = 3.45, z = -3.3)
  {
    const c = chest(3.45, -3.3, 0, .92, .45, .45);
    bx(c, forest, .4, .065, .3, -.16, .52, 0).rotation.y = .08;
    bx(c, leather, .3, .05, .24, .2, .51, -.02).rotation.y = -.1;
  }

  // Epik's small table & stool (x = 1.45, z = -5.78)
  table(1.45, -5.78, 0, .95, .56, .72, wood);
  stool(1.45, -4.95);
  {
    const top = new THREE.Group(); top.position.set(1.45, .72 * S + .03, -5.78); root.add(top);
    cy(top, iron, .055, .065, .02, -.24, .01, -.06, 8);
    candle(top, -.24, .02, -.06, 1.05);
    bx(top, stone, .14, .035, .06, .08, .02, .06, .25);  // whetstone for blade upkeep
    bx(top, offw, .22, .01, .28, .28, .008, -.05, -.12); // folded guard roster/note
    cy(top, clay2, .048, .055, .11, -.04, .055, -.1, 9);
  }
  addLight(1.45, 1.35, -5.6, 0xffc478, 12, 7.5, .08);

  // Subtle guard-related belongings for Epik (modest — not an armory):
  // 1. Round guard shield leaning against the east wall beside his bed
  {
    const sh = new THREE.Group();
    sh.position.set(4.36, .42, -3.95);
    sh.rotation.y = -Math.PI / 2;
    sh.rotation.x = -.16;
    root.add(sh);
    put(sh, gcyl(.36, .36, .035, 18), shieldM, 0, 0, 0).rotation.x = Math.PI / 2;
    put(sh, gsph(.07, 8, 6), steel, 0, 0, .02);
  }
  // 2. Small wall shelf & peg rack on the dividing wall (x = 0.56, z = -3.65) with spare iron helmet & belt
  {
    const g = new THREE.Group(); g.position.set(.56, 0, -3.65); g.rotation.y = Math.PI / 2; root.add(g);
    bx(g, oak, .85, .05, .24, 0, 1.65, .12);
    // Spare iron guard helmet resting on the shelf
    put(g, gG('helmF', () => new THREE.SphereGeometry(.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * .58)), steel, -.18, 1.7, .12);
    cy(g, iron, .155, .165, .038, -.18, 1.69, .12, 12);
    bx(g, steel, .028, .11, .02, -.18, 1.66, .26);
    // Leather bracers beside the helmet
    cy(g, leather, .055, .05, .16, .2, 1.75, .12, 10);
    // Pegs underneath holding a leather patrol belt
    bx(g, oak, .85, .08, .04, 0, 1.46, .03);
    bx(g, leather, .065, .56, .025, .18, 1.18, .07);
  }
  // 3. Single patrol spear leaning neatly in the northeast corner (x = .78, z = -6.08)
  {
    const sp = new THREE.Group();
    sp.position.set(.78, 0, -6.08);
    sp.rotation.z = -.08;
    sp.rotation.x = .08;
    root.add(sp);
    cy(sp, woodL, .02, .023, 2.05, 0, 1.025, 0, 8);
    put(sp, gG('spearF', () => new THREE.ConeGeometry(.04, .22, 6)), steel, 0, 2.15, 0);
  }
  // Epik's guard boots beside his bed
  for (const [bxp, bzp, ry] of [[2.62, -4.3, -.18], [2.78, -4.25, -.05]]) {
    const b = grp(bxp, bzp, ry, S * 1.0);
    bx(b, leather, .125, .14, .29, 0, .07, 0);
    bx(b, leather, .105, .22, .115, 0, .15, -.07);
  }

  const amb = new THREE.HemisphereLight(0xffe4bc, 0x3a2a1e, .5);
  root.add(amb);

  // ---------------------------------------------------------------- runtime (same API as HouseA, HouseB, HouseE)
  const spawnLocal = new THREE.Vector3(0, 0, 2.25), exitLocal = new THREE.Vector3(0, 0, 3.6);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);

  function setDayTime(t) {
    const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2));
    winMat.color.setRGB(.05 + day * .78, .07 + day * .8, .14 + day * .8);
    patchMat.opacity = .04 + day * .2;
    amb.intensity = .26 + day * .3;
  }
  setDayTime(.32);

  function isBlocked(wx, wz, r = .48) {
    r /= SC;
    const x = (wx - origin.x) / SC, z = (wz - origin.z) / SC;
    for (const c of colliders) {
      if (c.door && c.door.progress >= .55) continue;
      const cx = Math.max(c.x0, Math.min(x, c.x1)), cz = Math.max(c.z0, Math.min(z, c.z1));
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
    }
    return false;
  }

  function nearestDoor(wp, maxD = 3.4) {
    const p = toLocal(wp);
    let best = null, bd = maxD / SC;
    for (const d of doors) {
      const dd = Math.hypot(p.x - d.cx, p.z - d.cz);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  function interact(wp) {
    const d = nearestDoor(wp);
    if (!d) return false;
    d.manual = !d.manual;
    return true;
  }

  function isAtExit(wp, r = .85 * SC) {
    const p = toLocal(wp);
    return active && Math.hypot(p.x - exitLocal.x, p.z - exitLocal.z) * SC < r && Math.abs(p.y) * SC < 3;
  }

  function constrainCamera(cam, target) {
    const t = toLocal(target), c = toLocal(cam.position);
    let room = null, bd = 1e9;
    for (const k in ROOMS) {
      const r = ROOMS[k];
      const dx = Math.max(r.x0 - t.x, 0, t.x - r.x1), dz = Math.max(r.z0 - t.z, 0, t.z - r.z1);
      const dd = dx * dx + dz * dz;
      if (dd < bd) { bd = dd; room = r; }
    }
    const lim = [[room.x0 + .3, room.x1 - .3], [.3, H - .25], [room.z0 + .3, room.z1 - .3]];
    const tv = [Math.max(lim[0][0], Math.min(lim[0][1], t.x)), t.y, Math.max(lim[2][0], Math.min(lim[2][1], t.z))];
    const cv = [c.x, c.y, c.z];
    let s = 1;
    for (let i = 0; i < 3; i++) {
      const dlt = cv[i] - tv[i];
      if (Math.abs(dlt) < 1e-5) continue;
      if (cv[i] > lim[i][1]) s = Math.min(s, (lim[i][1] - tv[i]) / dlt);
      else if (cv[i] < lim[i][0]) s = Math.min(s, (lim[i][0] - tv[i]) / dlt);
    }
    s = THREE.MathUtils.clamp(s, 0, 1);
    cam.position.set(
      origin.x + (tv[0] + (cv[0] - tv[0]) * s) * SC,
      origin.y + (tv[1] + (cv[1] - tv[1]) * s) * SC,
      origin.z + (tv[2] + (cv[2] - tv[2]) * s) * SC
    );
    return cam;
  }

  function update(dt, playerWorld, time, dayTime) {
    if (!active) return;
    if (dayTime !== undefined) setDayTime(dayTime);
    flames.forEach(f => {
      const w = Math.sin(time * 9 + f.i * 1.7) * .22 + Math.sin(time * 17 + f.i) * .08;
      const sy = .85 + w, sx = .92 + Math.sin(time * 7 + f.i * 2.3) * .12;
      f.o.scale.set(sx, sy, sx); f.n.scale.set(sx, sy * .95, sx);
      f.o.position.y = f.y + f.base * sy / 2; f.n.position.y = f.y + f.base * .66 * sy * .95 / 2;
      f.o.rotation.y += dt * .8;
    });
    candleFlames.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(time * 12 + i * 2.1) * .35; });
    for (const l of lights) l.l.intensity = l.base * lightScale * (1 + l.flicker * (Math.sin(time * 11 + l.seed) * .6 + Math.sin(time * 23 + l.seed * 2) * .4));
    if (fireGlow) {
      const k = 1 + Math.sin(time * 10) * .05;
      fireGlow.scale.set(k, k, k);
      fireGlowMat.opacity = .26 + Math.sin(time * 13) * .05;
    }
    const p = playerWorld ? toLocal(playerWorld) : null;
    for (const d of doors) {
      if (autoDoors && p) {
        const dd = Math.hypot(p.x - d.cx, p.z - d.cz);
        if (dd < 1.75) d.target = 1;
        else if (dd > 2.45) d.target = d.manual ? 1 : 0;
      } else d.target = d.manual ? 1 : 0;
      d.progress = THREE.MathUtils.damp(d.progress, d.target, 6, dt);
      d.pivot.rotation.y = d.swing * 1.5 * d.progress;
    }
  }

  function inside(o) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }

  function enter() {
    if (active) return;
    active = true;
    root.visible = true;
    restore = [];
    scene.traverse(o => {
      if (!o.isLight || inside(o)) return;
      if (o.isDirectionalLight) {
        const v = o.visible; o.visible = false;
        restore.push(() => { o.visible = v; });
      } else if (o.isHemisphereLight) {
        const i = o.intensity; o.intensity = i * .2;
        restore.push(() => { o.intensity = i; });
      }
    });
  }

  function leave() {
    if (!active) return;
    active = false;
    root.visible = false;
    restore.forEach(f => f());
    restore = [];
    doors.forEach(d => { d.progress = 0; d.target = 0; d.manual = false; d.pivot.rotation.y = 0; });
  }

  function warmup(renderer, camera) {
    const was = root.visible;
    root.visible = true;
    renderer.compile(scene, camera);
    root.visible = was;
  }

  function dispose() {
    leave();
    scene.remove(root);
    gcache.forEach(g => g.dispose());
    U.dispose();
    root.traverse(o => { if (o.geometry && !gcache.has(o.geometry) && o.geometry !== U) o.geometry.dispose(); });
    disposables.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
    [texPlank, texPlaster, texStone, texQuilt, texRug, texShield, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = 0;
  }

  return {
    id: 'house_f',
    group: root,
    origin,
    floorY: origin.y,
    ceilingHeight: H * SC,
    scale: SC,
    rooms: ROOMS,
    doors,
    bounds: new THREE.Box3(
      new THREE.Vector3(-4.6, 0, -6.4).multiplyScalar(SC).add(origin),
      new THREE.Vector3(4.6, H, 4.7).multiplyScalar(SC).add(origin)
    ),
    spawn: { position: spawnLocal.clone().multiplyScalar(SC).add(origin), heading: Math.PI, camYaw: Math.PI },
    exit: { position: exitLocal.clone().multiplyScalar(SC).add(origin), radius: .85 * SC, returnPosition },
    get active() { return active; },
    enter,
    leave,
    update,
    isBlocked,
    isAtExit,
    interact,
    nearestDoor,
    constrainCamera,
    setDayTime,
    setLightScale(s) { lightScale = s; },
    warmup,
    dispose
  };
}

// Optional village exterior builder for House F (use only if index.html does not already render an exterior shell at -8, 46)
export function buildHouseFExterior(scene, opts = {}) {
  const pos = opts.position ? opts.position.clone() : new THREE.Vector3(-8, 0, 46);
  const rotY = opts.rotationY ?? 0;
  const sc = opts.scale ?? 1;
  const g = new THREE.Group();
  g.name = 'HOUSE_F_EXTERIOR';
  g.position.copy(pos);
  g.rotation.y = rotY;
  g.scale.setScalar(sc);
  scene.add(g);

  const disposables = [];
  const mat = (c, r = .9, m = 0) => { const mm = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); disposables.push(mm); return mm; };
  const stoneM = mat(0x7c766c, .95), plasterM = mat(0xcbbca0, .95), oakM = mat(0x3e2d1e, .88),
    doorM = mat(0x6e4f32, .85), roofM = mat(0x6c4330, .92), ironM = mat(0x2f3033, .5, .75),
    glassM = mat(0xc9d7e0, .25, .1), greenM = mat(0x4b643b, .92), clayM = mat(0x9a5d3a, .9);
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffcf7a }); disposables.push(glowM);
  const U = new THREE.BoxGeometry(1, 1, 1); disposables.push(U);
  const bx = (m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(U, m);
    o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz);
    o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
  };

  const W = 8.4, D = 7.4, Hw = 3.6;
  // Stone foundation & lower course + aged plaster upper body
  bx(stoneM, W + .2, 1.15, D + .2, 0, .575, 0);
  bx(plasterM, W, Hw - 1.1, D, 0, 1.1 + (Hw - 1.1) / 2, 0);

  // Corner & mid timber posts + horizontal tie beams (half-timber medieval cottage look)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(oakM, .28, Hw, .28, sx * (W / 2 - .06), Hw / 2, sz * (D / 2 - .06));
  for (const px of [-1.8, 1.8]) for (const sz of [-1, 1]) bx(oakM, .2, Hw, .22, px, Hw / 2, sz * (D / 2 - .04));
  for (const sz of [-1, 1]) {
    bx(oakM, W + .12, .2, .22, 0, 1.18, sz * (D / 2 - .04));
    bx(oakM, W + .16, .24, .26, 0, Hw - .08, sz * (D / 2 - .04));
  }
  for (const sx of [-1, 1]) {
    bx(oakM, .22, .2, D + .12, sx * (W / 2 - .04), 1.18, 0);
    bx(oakM, .26, .24, D + .16, sx * (W / 2 - .04), Hw - .08, 0);
  }

  // Pitched gabled roof (2 sloped planes + gable triangles + ridge beam)
  const roofH = 2.4, slopeLen = Math.hypot(D / 2 + .55, roofH), pitch = Math.atan2(roofH, D / 2 + .55);
  bx(roofM, W + .9, .24, slopeLen, 0, Hw + roofH / 2 - .08, (D / 2 + .55) / 2, pitch, 0, 0);
  bx(roofM, W + .9, .24, slopeLen, 0, Hw + roofH / 2 - .08, -(D / 2 + .55) / 2, -pitch, 0, 0);
  bx(oakM, W + 1.0, .24, .24, 0, Hw + roofH - .05, 0);
  // Gable end fill (east & west)
  const gShape = new THREE.Shape();
  gShape.moveTo(-D / 2, 0); gShape.lineTo(D / 2, 0); gShape.lineTo(0, roofH); gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: .22, bevelEnabled: false }); disposables.push(gGeo);
  for (const sx of [-1, 1]) {
    const gm = new THREE.Mesh(gGeo, plasterM);
    gm.position.set(sx * (W / 2 - .11), Hw, 0);
    gm.rotation.y = Math.PI / 2;
    g.add(gm);
  }

  // Stone chimney on the west side (aligned with the interior hearth)
  bx(stoneM, 1.05, Hw + roofH + .65, 1.15, -W / 2 - .2, (Hw + roofH + .65) / 2, .4);
  bx(stoneM, 1.2, .22, 1.3, -W / 2 - .2, Hw + roofH + .7, .4);

  // South entrance door, stone doorstep & warm porch lantern
  bx(stoneM, 1.9, .18, .9, 0, .09, D / 2 + .42);
  bx(oakM, 1.62, 2.48, .26, 0, 1.24, D / 2 + .02);
  bx(doorM, 1.32, 2.3, .14, 0, 1.15, D / 2 + .06);
  for (const y of [.65, 1.75]) bx(ironM, 1.18, .09, .18, 0, y, D / 2 + .07);
  bx(ironM, .18, .28, .18, .98, 2.15, D / 2 + .26);
  bx(glowM, .11, .18, .11, .98, 2.15, D / 2 + .26);

  // Front & side mullioned windows with wooden shutters and flower boxes
  for (const wx of [-2.75, 2.75]) {
    bx(oakM, 1.18, 1.08, .16, wx, 1.95, D / 2 + .04);
    bx(glassM, .98, .88, .12, wx, 1.95, D / 2 + .06);
    bx(oakM, .06, .92, .16, wx, 1.95, D / 2 + .08);
    bx(oakM, 1.02, .06, .16, wx, 1.95, D / 2 + .08);
    for (const s of [-1, 1]) bx(doorM, .42, .96, .08, wx + s * .76, 1.95, D / 2 + .08);
    bx(oakM, 1.2, .2, .28, wx, 1.32, D / 2 + .18);
    bx(greenM, 1.04, .18, .2, wx, 1.48, D / 2 + .18);
  }
  for (const sx of [-1, 1]) {
    bx(oakM, .16, 1.0, 1.1, sx * (W / 2 + .04), 1.95, -1.5);
    bx(glassM, .12, .82, .92, sx * (W / 2 + .06), 1.95, -1.5);
  }

  // Rustic exterior details: stacked firewood under west eaves & herb pot by stoop
  bx(oakM, .55, .65, 1.5, -W / 2 - .28, .325, -1.6);
  bx(clayM, .38, .36, .38, -1.25, .18, D / 2 + .45);
  bx(greenM, .36, .28, .36, -1.25, .46, D / 2 + .45);

  const halfW = (W / 2 + .35) * sc, halfD = (D / 2 + .35) * sc;
  return {
    group: g,
    bounds: new THREE.Box3(
      new THREE.Vector3(pos.x - halfW, pos.y, pos.z - halfD),
      new THREE.Vector3(pos.x + halfW, pos.y + (Hw + roofH) * sc, pos.z + halfD)
    ),
    colliders: [{ x0: pos.x - halfW, x1: pos.x + halfW, z0: pos.z - halfD, z1: pos.z + halfD }],
    doorPosition: new THREE.Vector3(0, 0, D / 2 + .9).multiplyScalar(sc).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(pos),
    dispose() {
      scene.remove(g);
      disposables.forEach(d => d.dispose());
    }
  };
}

export default initHouseF;
