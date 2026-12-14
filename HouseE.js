// HouseE.js — Guard Quarters & Village Storage (standalone interior for "The First Reach")
// Same API and conventions as HouseA.js and HouseB.js. Built in its own root group at `origin`
// (default Y = -100, offset east so interiors never overlap).
//
// Used by:
//   - Kara (red-haired female guard NPC)
//   - Ismael (male guard NPC)
//   - One spare bed
// (Epik does NOT live here — he lives in House F with Granny Po.)
//
// Floor plan (local metres == game units, +x east, +z south). Entrance faces SOUTH:
//   Common / Storage Hall   x -5.2..5.2, z -1.5..4.6   (portal doorway in south wall at x=0)
//   Guard Sleeping Quarters x -5.2..5.2, z -7.2..-1.5  (hinged door in dividing wall at x=0)
import * as THREE from "three";

const H = 3.5, T = .28, DOOR_H = 2.7, STONE_H = 1.25, S = 1.1; // ceiling, wall thickness, door height, stone course, furniture scale
const ROOMS = {
  storage: { x0: -5.2, x1: 5.2, z0: -1.5, z1: 4.6 },
  quarters: { x0: -5.2, x1: 5.2, z0: -7.2, z1: -1.5 }
};

function mkRng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tile(geo, u, v) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return geo; }
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function initHouseE(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(400, -100, 0);
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1.05;
  let lightScale = opts.lightScale ?? 1;
  const returnPosition = opts.returnPosition ? opts.returnPosition.clone() : new THREE.Vector3(-8, 0, 29.4);
  const root = new THREE.Group(); root.name = 'HOUSE_E_INTERIOR'; root.position.copy(origin); root.scale.setScalar(SC); root.visible = false; scene.add(root);
  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(7731);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- textures
  const texPlank = canvasTex(512, 512, (g, w, h) => {
    const r = mkRng(11);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(28,${28 + r() * 10}%,${27 + r() * 9}%)`;
      g.fillRect(0, i * 64, w, 64);
      for (let k = 0; k < 22; k++) {
        g.strokeStyle = `rgba(25,14,5,${.07 + r() * .12})`;
        g.beginPath();
        const y = i * 64 + r() * 64;
        g.moveTo(0, y);
        g.bezierCurveTo(w * .3, y + (r() - .5) * 5, w * .6, y + (r() - .5) * 5, w, y + (r() - .5) * 4);
        g.stroke();
      }
      g.fillStyle = 'rgba(18,9,3,.78)';
      g.fillRect(0, i * 64, w, 2);
      g.fillRect(r() * w, i * 64, 2, 64);
    }
  }, true);

  const texPlaster = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(19);
    g.fillStyle = '#cfc2a3';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 950; i++) {
      g.fillStyle = `rgba(${r() < .5 ? '105,90,66' : '250,242,222'},${.03 + r() * .07})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 3 + r() * 14, 0, 7);
      g.fill();
    }
  }, true);

  const texStone = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(7);
    g.fillStyle = '#383530';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      let x = -r() * 30;
      while (x < w) {
        const bw = 38 + r() * 42;
        g.fillStyle = `hsl(36,6%,${39 + r() * 17}%)`;
        g.fillRect(x + 2, y + 2, bw - 4, 28 - r() * 2);
        x += bw;
      }
    }
  }, true);

  const texRug = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5a2d24';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = (x / 16) % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.04)';
      g.fillRect(x, 0, 8, h);
    }
    g.strokeStyle = '#c8b48a';
    g.lineWidth = 8;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#2d3f4a';
    g.lineWidth = 10;
    g.strokeRect(32, 32, w - 64, h - 64);
  });

  const texShield = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b3e52';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c89b3c';
    g.fillRect(w * .44, 0, w * .12, h);
    g.fillRect(0, h * .44, w, h * .12);
    g.strokeStyle = '#7c8288';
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
  const mat = (c, r = .86, m = 0, x = {}) => reg(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x }));
  const basic = (c, x = {}) => reg(new THREE.MeshBasicMaterial({ color: c, ...x }));
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  const oak = mat(0x3f2e1f, .82), oakD = mat(0x2b1f14, .88), wood = mat(0x7d5b38, .8), woodL = mat(0x9a754c, .84),
    bark = mat(0x4d3824, .95), cream = mat(0xe6dec9, .95), offw = mat(0xd8ceb4, .95), white = mat(0xefe9d6, .95),
    tan = mat(0xb69e74, .95), brown = mat(0x634830, .95), leather = mat(0x3b2618, .85),
    iron = mat(0x383a3e, .45, .78), steel = mat(0x8e959e, .32, .88), brass = mat(0xb38b3c, .36, .84),
    clay = mat(0x99603e, .9), clay2 = mat(0xc6ac84, .9), glaze = mat(0x48635a, .42), green = mat(0x4d633b, .92),
    crimson = mat(0x7c2b23, .9), navy = mat(0x273852, .9), slate = mat(0x52575e, .9), soot = mat(0x14110e, 1),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), stone = mat(0xcbc4b6, 1, 0, { map: texStone }),
    floorM = mat(0xffffff, .84, 0, { map: texPlank }), ceilM = mat(0xa88f6e, .9, 0, { map: texPlank }),
    rugM = mat(0xffffff, 1, 0, { map: texRug }), shieldM = mat(0xffffff, .55, .25, { map: texShield });

  const winMat = basic(0xdfe9f2), lanternGlow = basic(0xffcf7a), candleFlameM = basic(0xffd27a, add),
    aoMat = basic(0x000000, { map: texAO, transparent: true, opacity: .48, depthWrite: false }),
    patchMat = basic(0xffe9b8, { map: texGlow, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false }),
    portalMat = basic(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: .93 }),
    haloMat = basic(0xffffff, { map: texGlow, side: THREE.DoubleSide, ...add, opacity: .55 }),
    flameOut = basic(0xff7a18, { ...add, opacity: .8, side: THREE.DoubleSide }),
    flameIn = basic(0xffd060, { ...add, opacity: .9, side: THREE.DoubleSide }),
    fireGlowMat = basic(0xff7a2a, { map: texGlow, ...add, opacity: .28 });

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
    bx(g, iron, .18, .028, .18, 0, 0, 0);
    bx(g, iron, .18, .028, .18, 0, .28, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, iron, .018, .28, .018, sx * .08, .14, sz * .08);
    bx(g, lanternGlow, .11, .2, .11, 0, .14, 0);
    put(g, gcyl(.01, .13, .07, 4), iron, 0, .32, 0);
    const r = put(g, gG('lring', () => new THREE.TorusGeometry(.045, .009, 5, 10)), iron, 0, .38, 0);
    r.rotation.x = Math.PI / 2;
  }
  function wallLantern(x, y, z, theta, lit = true) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = theta; root.add(g);
    bx(g, iron, .05, .24, .05, 0, 0, .03);
    bx(g, iron, .04, .04, .28, 0, .08, .16);
    lantern(g, 0, -.24, .26, .95);
    if (lit) {
      const wp = new THREE.Vector3(0, -.1, .28).applyAxisAngle(new THREE.Vector3(0, 1, 0), theta).add(new THREE.Vector3(x, y, z));
      addLight(wp.x, wp.y, wp.z, 0xffc878, 13, 9, .09);
    }
  }
  function rug(cx, cz, w, d, ry = 0) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), rugM);
    o.position.set(cx, .01, cz); o.rotation.y = ry; root.add(o);
  }
  function chest(x, z, ry, w = .92, d = .46, h = .46, bandMat = iron) {
    const g = grp(x, z, ry);
    bx(g, wood, w, h, d, 0, h / 2, 0);
    bx(g, oak, w + .03, .08, d + .03, 0, h + .01, 0);
    for (const s of [-1, 1]) bx(g, bandMat, .05, h + .03, d + .04, s * w * .31, h / 2, 0);
    bx(g, brass, .06, .08, .025, 0, h - .04, d / 2 + .016);
    fc(g, w, d);
    return g;
  }
  function barrel(x, z, s = 1) {
    const g = grp(x, z, 0, S * s);
    const geo = gG('barrelE', () => new THREE.LatheGeometry([[0, 0], [.28, 0], [.35, .24], [.37, .4], [.35, .56], [.28, .8], [0, .8]].map(p => new THREE.Vector2(p[0], p[1])), 14));
    put(g, geo, wood, 0, 0, 0);
    for (const y of [.16, .64]) {
      const r = put(g, gG('hoopE', () => new THREE.TorusGeometry(.35, .018, 5, 14)), iron, 0, y, 0, 1.03, 1.03, 1);
      r.rotation.x = Math.PI / 2;
    }
    fc(g, .76 * s, .76 * s);
    return g;
  }
  function crate(x, z, ry, y = 0, sz = .58) {
    const g = grp(x, z, ry);
    g.position.y = y; g.updateMatrix();
    bx(g, woodL, sz, sz, sz, 0, sz / 2, 0);
    for (const yy of [.03, sz - .03]) bx(g, oak, sz + .03, .06, sz + .03, 0, yy, 0);
    for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) bx(g, oak, .06, sz, .06, sx * (sz / 2 - .02), sz / 2, sz2 * (sz / 2 - .02));
    bx(g, oak, sz * .75, .05, sz + .03, 0, sz / 2, 0);
    if (y === 0) fc(g, sz + .04, sz + .04);
    return g;
  }
  function sack(x, z, s = 1, ry = 0) {
    const g = grp(x, z, ry, S * s);
    put(g, gsph(.28, 9, 7), tan, 0, .24, 0, 1, 1.12, .86);
    cy(g, cream, .055, .085, .11, 0, .54, 0, 8);
    fc(g, .56 * s, .48 * s, false);
    return g;
  }
  function curtains(g, w, y0, h) {
    bx(g, wood, w + .75, .04, .04, 0, y0 + h + .22, .26);
    for (const s of [-1, 1]) bx(g, offw, .24, h + .35, .05, s * (w / 2 + .2), y0 + h / 2, .24);
  }
  function win(x, z, theta, w, h, y0, curt) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = theta; root.add(g);
    put(g, new THREE.PlaneGeometry(w, h), winMat, 0, y0 + h / 2, .15);
    for (const s of [-1, 1]) {
      bx(g, oak, .08, h + .08, .07, s * (w / 2 + .02), y0 + h / 2, .18);
      bx(g, oak, w + .12, .08, .07, 0, y0 + h / 2 + s * (h / 2 + .02), .18);
    }
    bx(g, oak, .04, h, .04, 0, y0 + h / 2, .17);
    bx(g, oak, w, .04, .04, 0, y0 + h / 2, .17);
    bx(g, oak, w + .22, .06, .24, 0, y0 - .03, .25);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, 2.3), patchMat);
    p.rotation.x = -Math.PI / 2; p.position.set(0, .035, 1.45); g.add(p);
    if (curt) curtains(g, w, y0, h);
  }

  // ---------------------------------------------------------------- architecture
  function roomShell(r) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const fl = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .2, d), w / 3.2, d / 3.2), floorM);
    fl.position.set(cx, -.1, cz); root.add(fl);
    const ce = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .16, d), w / 3.2, d / 3.2), ceilM);
    ce.position.set(cx, H + .08, cz); root.add(ce);
    const n = Math.max(3, Math.round(w / 2.1));
    for (let i = 0; i < n; i++) bx(root, oak, .24, .28, d, r.x0 + (i + .5) / n * w, H - .14, cz);
    bx(root, oak, w, .22, .24, cx, H - .11, cz); // longitudinal ridge tie beam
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
    const P = p => axis === 'x' ? bx(root, oak, .22, H, T + .06, p, H / 2, fixed) : bx(root, oak, T + .06, H, .22, fixed, H / 2, p);
    if (y0 === 0) {
      mk(0, STONE_H, stone, 1.6);
      mk(STONE_H, H, plaster, 2.3);
      L(len, .13, T + .05, STONE_H);
      L(len, .2, T + .07, H - .1);
      P(s); P(e);
      const n = Math.floor(len / 2.4);
      for (let i = 1; i <= n; i++) P(s + len * i / (n + 1));
      axis === 'x' ? solid(s, fixed - T / 2, e, fixed + T / 2) : solid(fixed - T / 2, s, fixed + T / 2, e);
    } else {
      mk(y0, H, plaster, 2.3);
      L(len, .2, T + .07, H - .1);
    }
  }
  function frame(axis, fixed, c, w) {
    const dep = T + .1;
    for (const s of [-1, 1]) {
      const p = c + s * (w / 2 + .02);
      axis === 'x' ? bx(root, oak, .18, DOOR_H, dep, p, DOOR_H / 2, fixed) : bx(root, oak, dep, DOOR_H, .18, fixed, DOOR_H / 2, p);
    }
    axis === 'x' ? bx(root, oak, w + .4, .22, dep, c, DOOR_H - .04, fixed) : bx(root, oak, dep, .22, w + .4, fixed, DOOR_H - .04, c);
  }
  function addDoor(axis, fixed, c, w, swing) {
    const pivot = new THREE.Group(), lw = w - .08;
    if (axis === 'x') pivot.position.set(c - w / 2 + .04, 0, fixed); else pivot.position.set(fixed, 0, c - w / 2 + .04);
    const leaf = new THREE.Group(); leaf.rotation.y = axis === 'x' ? 0 : -Math.PI / 2; pivot.add(leaf);
    bx(leaf, woodL, lw, DOOR_H - .08, .085, lw / 2, (DOOR_H - .08) / 2, 0);
    for (let i = 1; i < 4; i++) bx(leaf, oak, .022, DOOR_H - .1, .095, lw * i / 4, (DOOR_H - .08) / 2, 0);
    for (const y of [.48, 1.25, 2.02]) bx(leaf, iron, lw * .92, .1, .105, lw / 2, y, 0);
    for (const s of [-1, 1]) put(leaf, gG('dringE', () => new THREE.TorusGeometry(.075, .013, 6, 10)), iron, lw - .22, 1.18, s * .072);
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

  roomShell(ROOMS.storage);
  roomShell(ROOMS.quarters);

  // Exterior walls & central partition
  wallLine('x', 4.6, -5.2, 5.2, [{ c: 0, w: 1.8, portal: true }]); // south front wall + exit portal
  wallLine('z', 5.2, -7.2, 4.6, []); // east wall
  wallLine('z', -5.2, -7.2, 4.6, []); // west wall
  wallLine('x', -7.2, -5.2, 5.2, []); // north back wall
  wallLine('x', -1.5, -5.2, 5.2, [{ c: 0, w: 1.55, swing: 1 }]); // central doorway into guard sleeping quarters

  // Glowing exit doorway + outer stop collider
  const portal = new THREE.Group(); portal.position.set(0, 0, 4.57); root.add(portal);
  put(portal, new THREE.PlaneGeometry(1.65, DOOR_H - .08), portalMat, 0, (DOOR_H - .08) / 2, 0);
  put(portal, new THREE.PlaneGeometry(3.2, 3.8), haloMat, 0, 1.3, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.8), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .32 }));
  reg(pf.material); pf.rotation.x = -Math.PI / 2; pf.position.set(0, .04, 3.4); root.add(pf);
  solid(-1.1, 4.65, 1.1, 5.1);

  // Windows
  win(-3.1, 4.6, Math.PI, 1.15, 1.0, 1.35, false);
  win(3.1, 4.6, Math.PI, 1.15, 1.0, 1.35, false);
  win(-3.3, -7.2, 0, 1.1, 1.0, 1.35, true);
  win(0, -7.2, 0, 1.1, 1.0, 1.35, true);
  win(3.3, -7.2, 0, 1.1, 1.0, 1.35, true);

  // ================================================================ SECTION 1 — GUARD SLEEPING QUARTERS (NORTH ROOM)
  // Three separate wooden single beds with wide walking aisles between them:
  //   West bed  (x = -3.45): Kara's bed (crimson woolen blanket, personal chest, shield leaning nearby)
  //   Center bed (x = 0.00): Ismael's bed (navy woolen blanket, personal chest, patrol lantern)
  //   East bed  (x = +3.45): Spare guard bed (folded grey/slate blanket, empty ready gear chest)
  function guardBed(x, z, blanketMat, accentMat, isSpare = false) {
    const g = grp(x, z, 0), W = 1.08, D = 2.02;
    // Frame & posts
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, oak, .08, sz < 0 ? 1.02 : .56, .08, sx * (W / 2 + .02), (sz < 0 ? 1.02 : .56) / 2, sz * (D / 2 - .02));
    }
    bx(g, wood, .06, .18, D, -W / 2 - .01, .3, 0);
    bx(g, wood, .06, .18, D, W / 2 + .01, .3, 0);
    bx(g, oak, W + .08, .72, .06, 0, .62, -D / 2 + .02); // headboard
    bx(g, oak, W + .08, .36, .05, 0, .42, D / 2 - .02);  // footboard
    // Mattress & linen sheet
    bx(g, tan, W - .06, .15, D - .1, 0, .39, 0);
    bx(g, white, W - .04, .06, D - .12, 0, .49, .01);
    // Pillow
    put(g, U, cream, 0, .57, -D / 2 + .32, .66, .12, .38).rotation.x = .06;
    // Blanket (spread on occupied beds, neatly folded at foot on spare bed)
    if (!isSpare) {
      bx(g, blanketMat, W - .02, .06, D * .62, 0, .54, .28);
      bx(g, accentMat, W - .04, .07, .14, 0, .55, -.28);
    } else {
      bx(g, blanketMat, W - .12, .12, .52, 0, .57, .55);
      bx(g, cream, W - .16, .06, .46, 0, .65, .55);
    }
    fc(g, W + .16, D + .1);
    return g;
  }

  function bedsideTable(x, z, propFn) {
    const g = grp(x, z, 0);
    bx(g, wood, .46, .05, .44, 0, .55, 0);
    bx(g, oak, .42, .48, .4, 0, .28, 0);
    bx(g, woodL, .34, .15, .03, 0, .4, .21);
    put(g, gsph(.018, 5, 4), brass, 0, .4, .24);
    if (propFn) propFn(g);
    fc(g, .48, .46, false);
    return g;
  }

  // Kara's Bed (West, x = -3.45)
  guardBed(-3.45, -5.85, crimson, offw, false);
  bedsideTable(-2.45, -6.72, g => {
    candle(g, -.06, .575, 0, 1.05);
    cy(g, glaze, .05, .06, .13, .1, .64, .04, 9);
  });
  {
    const c = chest(-3.45, -4.18, 0, .96, .46, .46, iron);
    bx(c, crimson, .42, .07, .32, -.18, .55, 0).rotation.y = .05;
    bx(c, leather, .34, .06, .26, .22, .54, .02).rotation.y = -.08;
  }
  // Kara's boots & leaned shield beside her bed
  for (const [bxp, bzp, ry] of [[-4.25, -5.1, .2], [-4.08, -5.05, .08]]) {
    const b = grp(bxp, bzp, ry, S * .95);
    bx(b, leather, .12, .14, .28, 0, .07, 0);
    bx(b, leather, .1, .22, .11, 0, .15, -.07);
  }

  // Ismael's Bed (Center, x = 0.0)
  guardBed(0.0, -5.85, navy, tan, false);
  bedsideTable(1.0, -6.72, g => {
    lantern(g, 0, .575, 0, .82);
    cy(g, clay2, .055, .065, .12, .13, .635, .08, 9);
  });
  {
    const c = chest(0.0, -4.18, 0, .96, .46, .46, iron);
    bx(c, navy, .44, .07, .32, .16, .55, 0).rotation.y = -.06;
    cy(c, leather, .07, .07, .36, -.24, .58, .02, 8).rotation.z = Math.PI / 2;
  }
  // Ismael's boots
  for (const [bxp, bzp, ry] of [[-.82, -5.15, -.15], [-.64, -5.1, -.05]]) {
    const b = grp(bxp, bzp, ry, S * 1.05);
    bx(b, leather, .13, .15, .3, 0, .075, 0);
    bx(b, leather, .11, .24, .12, 0, .16, -.08);
  }

  // Spare Guard Bed (East, x = +3.45)
  guardBed(3.45, -5.85, slate, cream, true);
  bedsideTable(2.45, -6.72, g => {
    candle(g, .05, .575, -.04, 1.0);
  });
  chest(3.45, -4.18, 0, .96, .46, .46, iron);

  // Rugs & wall coat pegs in sleeping quarters
  rug(-3.45, -3.1, 1.35, .85);
  rug(0.0, -3.1, 1.35, .85);
  rug(3.45, -3.1, 1.35, .85);

  // Guard cloak & duty belt peg rails on east/west sleeping walls
  {
    const g = new THREE.Group(); g.position.set(-5.04, 0, -3.2); g.rotation.y = Math.PI / 2; root.add(g);
    bx(g, oak, 1.6, .1, .04, 0, 1.88, .04);
    for (const px of [-.55, 0, .55]) cy(g, oakD, .02, .02, .1, px, 1.88, .1, 6).rotation.x = Math.PI / 2;
    bx(g, crimson, .48, 1.18, .05, -.55, 1.25, .1);
    bx(g, leather, .07, .62, .03, 0, 1.54, .1);
    bx(g, navy, .5, 1.22, .05, .55, 1.23, .1);
  }
  {
    const g = new THREE.Group(); g.position.set(5.04, 0, -3.2); g.rotation.y = -Math.PI / 2; root.add(g);
    bx(g, oak, 1.4, .1, .04, 0, 1.88, .04);
    for (const px of [-.45, 0, .45]) cy(g, oakD, .02, .02, .1, px, 1.88, .1, 6).rotation.x = Math.PI / 2;
    bx(g, brown, .46, 1.1, .05, -.45, 1.28, .1);
    cy(g, tan, .16, .16, .04, .45, 1.68, .1, 12).rotation.x = Math.PI / 2; // coiled rope
  }

  // ================================================================ SECTION 2 — GUARD ARMORY & VILLAGE STORAGE (SOUTH ROOM)
  // Organized into distinct, readable zones with clear central aisle (x = -1.6..1.6):
  //   1. Northwest Wall (-3.3, -1.05): Weapon Storage Rack (spears, halberds, training swords)
  //   2. West Wall (-4.65, 1.15): Guard Armor & Shield Stand (spare shields, iron helmets, chestplate)
  //   3. Southwest Corner (-4.55..-3.1, 3.65..4.15): Organized Farm Tool Rack (shovels, hoes, rakes, sickles)
  //   4. Northeast Wall (3.25, -1.02): Village Antiques & Old Household Shelving Unit
  //   5. East & Southeast Storage (3.6..4.75, 1.1..4.15): Stacked Crates, Barrels, Sacks & Ledger Table

  // 1. WEAPON STORAGE RACK (North wall of south room, west of center door: x = -3.15, z = -1.12)
  {
    const g = grp(-3.15, -1.12, 0), w = 2.1, h = 1.95, d = .44;
    for (const sx of [-1, 1]) {
      bx(g, oak, .09, h, .09, sx * (w / 2 - .05), h / 2, -d / 2 + .05);
      bx(g, oak, .09, .55, d, sx * (w / 2 - .05), .275, 0);
    }
    bx(g, wood, w, .08, d, 0, .14, 0);       // butt rest rail
    bx(g, wood, w, .07, .12, 0, 1.42, -.12); // upper notched barrel/shaft bar
    bx(g, oak, w + .08, .08, .18, 0, h, -.12);
    // Notch dividers
    for (let i = 0; i <= 7; i++) {
      bx(g, oakD, .035, .08, .15, -w / 2 + .16 + i * .25, 1.44, -.08);
    }
    // 4 Spears & Halberds on the left half
    for (let i = 0; i < 4; i++) {
      const px = -w / 2 + .28 + i * .25;
      cy(g, woodL, .022, .025, 2.18, px, 1.24, -.06, 8);
      put(g, gG('spearHead', () => new THREE.ConeGeometry(.045, .24, 6)), steel, px, 2.42, -.06);
      if (i === 3) bx(g, steel, .14, .18, .016, px + .06, 2.26, -.06); // halberd blade
    }
    // 3 Broadswords / Practice Blades on the right half
    for (let i = 0; i < 3; i++) {
      const px = .18 + i * .26;
      bx(g, steel, .055, 1.05, .016, px, .74, -.04);
      bx(g, brass, .22, .035, .04, px, 1.28, -.04); // crossguard
      cy(g, leather, .02, .022, .22, px, 1.4, -.04, 8);
      put(g, gsph(.032, 6, 5), brass, px, 1.52, -.04);
    }
    fc(g, w, d);
  }

  // 2. GUARD ARMOR, HELMETS & SPARE SHIELDS RACK (West wall, x = -4.72, z = 1.15)
  {
    const g = grp(-4.72, 1.15, Math.PI / 2), w = 2.0, h = 1.9, d = .52;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .07, h, .07, sx * (w / 2 - .04), h / 2, sz * (d / 2 - .04));
    for (const y of [.22, .95, 1.65]) bx(g, wood, w - .06, .06, d - .04, 0, y, 0);
    bx(g, oak, w + .08, .08, d + .06, 0, h, 0);

    // Top shelf (y = 1.68): 3 Iron Guard Helmets
    for (let i = 0; i < 3; i++) {
      const hx = -.62 + i * .62;
      put(g, gG('helmDome', () => new THREE.SphereGeometry(.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * .58)), steel, hx, 1.72, 0);
      cy(g, iron, .165, .175, .04, hx, 1.71, 0, 12);
      bx(g, steel, .03, .12, .02, hx, 1.68, .15); // nasal guard
    }

    // Middle shelf (y = .98): Folded chainmail/gambeson & spare bracers
    bx(g, slate, .55, .16, .36, -.58, 1.09, 0);
    bx(g, leather, .5, .12, .34, -.58, 1.22, 0);
    for (const s of [-1, 1]) cy(g, steel, .07, .06, .22, .1 + s * .14, 1.11, 0, 10);
    bx(g, leather, .45, .18, .32, .64, 1.1, 0);
    bx(g, brass, .46, .03, .33, .64, 1.18, 0);

    // Lower deck (y = .25): 3 Round Wooden-and-Iron Guard Shields leaning neatly
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.Group();
      sh.position.set(-.6 + i * .6, .6, .04);
      sh.rotation.x = -.18;
      g.add(sh);
      const disc = put(sh, gcyl(.34, .34, .035, 18), shieldM, 0, 0, 0);
      disc.rotation.x = Math.PI / 2;
      put(sh, gsph(.07, 8, 6), steel, 0, 0, .02); // shield boss
    }
    fc(g, w, d);
  }

  // 3. ORGANIZED FARM TOOLS RACK (Southwest corner, x = -3.85, z = 4.18)
  {
    const g = grp(-3.85, 4.18, Math.PI), w = 1.95, h = 1.55, d = .44;
    for (const sx of [-1, 1]) bx(g, oak, .07, h, d, sx * (w / 2 - .04), h / 2, 0);
    bx(g, wood, w, .07, d, 0, .1, 0);
    bx(g, oak, w, .08, .12, 0, 1.28, -.1);
    bx(g, oak, w, .08, .12, 0, .65, -.1);

    // Shovel (x = -0.68)
    cy(g, woodL, .022, .022, 1.48, -.68, .86, 0, 8);
    bx(g, iron, .24, .3, .02, -.68, .22, .02);

    // Hoe (x = -0.24)
    cy(g, woodL, .022, .022, 1.52, -.24, .88, 0, 8);
    bx(g, iron, .22, .03, .16, -.24, 1.62, .06);

    // Wooden/Iron Rake (x = +0.22)
    cy(g, woodL, .022, .022, 1.56, .22, .9, 0, 8);
    bx(g, iron, .42, .04, .04, .22, 1.68, 0);
    for (let t = -3; t <= 3; t++) bx(g, iron, .016, .1, .016, .22 + t * .06, 1.63, .02);

    // Hanging Sickles on right peg bar (x = +0.68)
    for (const [sx, sy] of [[.56, 1.15], [.8, 1.15]]) {
      cy(g, wood, .022, .022, .16, sx, sy, .04, 7);
      const blade = put(g, gG('sickle', () => new THREE.TorusGeometry(.13, .014, 5, 12, Math.PI * 1.15)), steel, sx + .09, sy - .12, .04);
      blade.rotation.z = -Math.PI * .35;
    }
    fc(g, w, d);
  }

  // 4. VILLAGE ANTIQUES & OLD HOUSEHOLD OBJECTS SHELVING (Northeast wall, x = 3.15, z = -1.12)
  {
    const g = grp(3.15, -1.12, 0), w = 2.1, h = 2.15, d = .46;
    for (const sx of [-1, 1]) bx(g, oak, .07, h, d, sx * (w / 2 - .035), h / 2, 0);
    bx(g, oakD, w - .08, h, .03, 0, h / 2, -d / 2 + .015);
    bx(g, oak, w + .08, .09, d + .06, 0, h, 0);
    const levels = [.18, .72, 1.26, 1.76];
    for (const y of levels) bx(g, wood, w - .08, .05, d - .02, 0, y, 0);

    // Bottom shelf (y = .21): Old bronze brazier, stone mortar & pestle, antique copper kettle
    cy(g, brass, .18, .13, .18, -.68, .3, 0, 12);
    cy(g, stone, .14, .11, .16, -.15, .29, 0, 12);
    cy(g, wood, .025, .03, .22, -.11, .39, .02, 8).rotation.z = -.35;
    cy(g, clay, .16, .18, .24, .55, .33, 0, 12);
    put(g, gG('khandle', () => new THREE.TorusGeometry(.12, .016, 5, 12, Math.PI)), iron, .55, .46, 0);

    // Second shelf (y = .75): Painted heirloom amphorae & glazed stoneware jugs
    cy(g, clay2, .11, .08, .34, -.72, .92, 0, 12);
    cy(g, glaze, .12, .14, .3, -.26, .9, 0, 12);
    cy(g, clay, .13, .1, .32, .24, .91, 0, 12);
    cy(g, brass, .1, .12, .26, .72, .88, 0, 12);

    // Third shelf (y = 1.29): Antique brass scale, old lantern, wooden reliquary box, candlesticks
    bx(g, brass, .03, .32, .03, -.65, 1.45, 0);
    bx(g, brass, .34, .02, .02, -.65, 1.58, 0);
    for (const s of [-1, 1]) cy(g, brass, .08, .06, .02, -.65 + s * .15, 1.48, 0, 10);
    bx(g, oak, .36, .2, .24, -.05, 1.39, 0);
    bx(g, brass, .38, .03, .26, -.05, 1.49, 0);
    lantern(g, .58, 1.29, 0, .85);

    // Top shelf (y = 1.79): Old ceramic plates on stands & heirloom wooden clock/bust
    for (let i = 0; i < 3; i++) {
      const pl = put(g, gcyl(.14, .14, .02, 16), i === 1 ? glaze : cream, -.68 + i * .34, 1.93, -.06);
      pl.rotation.x = Math.PI / 2 - .18;
    }
    bx(g, oak, .26, .3, .18, .58, 1.94, 0);
    cy(g, brass, .09, .09, .02, .58, 1.96, .095, 14).rotation.x = Math.PI / 2;

    fc(g, w, d);
  }

  // 5. VILLAGE GENERAL PROVISIONS — CRATES, BARRELS, SACKS & QUARTERMASTER TABLE (East & Southeast)
  // Organized barrel & crate rows along the east wall (clear of walkway)
  barrel(4.52, .75, 1.0);
  barrel(4.52, 1.72, 1.0);
  barrel(4.52, 2.68, .95);

  crate(4.45, 3.85, 0, 0, .62);
  crate(4.45, 3.85, .18, .62 * S, .56);
  crate(3.68, 3.92, -.08, 0, .62);
  crate(2.92, 3.95, .04, 0, .58);

  sack(2.1, 4.02, .95, .2);
  sack(1.48, 4.08, .85, -.15);

  // Quartermaster inspection & duty log table (east-center of south hall, leaving central aisle wide open)
  {
    const g = grp(2.65, 1.55, 0), w = 1.15, d = 1.65, h = .76;
    bx(g, wood, w, .07, d, 0, h, 0);
    bx(g, oak, w - .14, .08, d - .14, 0, h - .08, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .09, h, .09, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08));
    fc(g, w, d);

    // Table props: guard duty ledger, lantern, inkpot, mug
    const top = new THREE.Group(); top.position.set(2.65, h * S + .035, 1.55); root.add(top);
    bx(top, leather, .38, .035, .48, -.1, .018, -.22, .12);
    bx(top, offw, .34, .025, .44, -.1, .035, -.22, .12);
    lantern(top, .2, 0, .34, .9);
    cy(top, glaze, .055, .065, .14, -.22, .07, .35, 10);
    cy(top, iron, .04, .05, .07, .16, .035, -.38, 8);
  }
  // Stool tucked neatly beside the quartermaster table
  {
    const g = grp(1.75, 1.55, 0);
    cy(g, wood, .22, .22, .06, 0, .46, 0, 12);
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI * 2 / 3);
      const leg = bx(g, oak, .045, .46, .045, Math.cos(a) * .13, .23, Math.sin(a) * .13);
      leg.rotation.z = -Math.cos(a) * .12;
      leg.rotation.x = Math.sin(a) * .12;
    }
    fc(g, .46, .46, false);
  }

  rug(0, 1.6, 2.2, 3.8);

  // Warm lantern lighting throughout both rooms
  wallLantern(-1.45, 2.25, 4.42, Math.PI, true);
  wallLantern(1.45, 2.25, 4.42, Math.PI, true);
  wallLantern(-1.45, 2.25, -1.68, Math.PI, true);
  wallLantern(1.45, 2.25, -1.68, Math.PI, true);
  addLight(0, 2.85, 1.5, 0xffd296, 26, 13, .04);
  addLight(0, 2.85, -4.6, 0xffca84, 24, 13, .04);

  const amb = new THREE.HemisphereLight(0xffe6c0, 0x3b2c20, .52);
  root.add(amb);

  // ---------------------------------------------------------------- runtime (same API as HouseA & HouseB)
  const spawnLocal = new THREE.Vector3(0, 0, 2.55), exitLocal = new THREE.Vector3(0, 0, 3.95);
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

  function isAtExit(wp, r = .9 * SC) {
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
    const lim = [[room.x0 + .32, room.x1 - .32], [.32, H - .25], [room.z0 + .32, room.z1 - .32]];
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
    candleFlames.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(time * 12 + i * 2.1) * .35; });
    for (const l of lights) l.l.intensity = l.base * lightScale * (1 + l.flicker * (Math.sin(time * 11 + l.seed) * .6 + Math.sin(time * 23 + l.seed * 2) * .4));
    const p = playerWorld ? toLocal(playerWorld) : null;
    for (const d of doors) {
      if (autoDoors && p) {
        const dd = Math.hypot(p.x - d.cx, p.z - d.cz);
        if (dd < 1.8) d.target = 1;
        else if (dd > 2.5) d.target = d.manual ? 1 : 0;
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
    [texPlank, texPlaster, texStone, texRug, texShield, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = 0;
  }

  return {
    id: 'house_e',
    group: root,
    origin,
    floorY: origin.y,
    ceilingHeight: H * SC,
    scale: SC,
    rooms: ROOMS,
    doors,
    bounds: new THREE.Box3(
      new THREE.Vector3(-5.2, 0, -7.2).multiplyScalar(SC).add(origin),
      new THREE.Vector3(5.2, H, 5.1).multiplyScalar(SC).add(origin)
    ),
    spawn: { position: spawnLocal.clone().multiplyScalar(SC).add(origin), heading: Math.PI, camYaw: Math.PI },
    exit: { position: exitLocal.clone().multiplyScalar(SC).add(origin), radius: .9 * SC, returnPosition },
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

export default initHouseE;
