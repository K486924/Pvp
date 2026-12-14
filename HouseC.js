// HouseC.js — Mara the blacksmith & her nephew Pep's home (standalone interior for "The First Reach")
// Self-contained: only depends on the project's existing "three" import. No external assets.
// Built in local coordinates under one root group placed at `origin` (default Y = -100, offset east of House B),
// matching HouseA.js / HouseB.js conventions, scale, and runtime API without touching index.html or game systems.
//
// Floor plan (local metres == game units, +x east, +z south; entrance faces SOUTH at x = 0):
//   Living & Kitchen  x -4.2..4.2, z -2.6..3.6   (portal doorway in south wall at x=0; hearth + cooking area west/northwest, dining east/southeast)
//   Mara's Bedroom    x -4.2..0.0, z -7.2..-2.6  (hinged door from living room at x=-2.0)
//   Pep's Bedroom     x  0.0..4.2, z -7.2..-2.6  (hinged door from living room at x=2.0; solid timber-and-plaster partition wall at x=0)
import * as THREE from "three";

const H = 3.4, T = .26, DOOR_H = 2.6, STONE_H = 1.15, S = 1.2; // ceiling, wall thickness, door height, stone course, furniture scale (matches HouseB cottage proportions)
const ROOMS = {
  living: { x0: -4.2, x1: 4.2, z0: -2.6, z1: 3.6 },
  maraRoom: { x0: -4.2, x1: 0.0, z0: -7.2, z1: -2.6 },
  pepRoom: { x0: 0.0, x1: 4.2, z0: -7.2, z1: -2.6 }
};

function mkRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function tile(geo, u, v) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return geo;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function initHouseC(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(200, -100, 0);
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1;
  let lightScale = opts.lightScale ?? 1;
  const returnPosition = opts.returnPosition ? opts.returnPosition.clone() : new THREE.Vector3(-62, 0, 28.4);

  const root = new THREE.Group();
  root.name = 'HOUSE_C_INTERIOR';
  root.position.copy(origin);
  root.scale.setScalar(SC);
  root.visible = false;
  scene.add(root);

  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(7319);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- procedural textures
  const texPlank = canvasTex(512, 512, (g, w, h) => {
    const r = mkRng(11);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = `hsl(28,${32 + r() * 10}%,${28 + r() * 10}%)`;
      g.fillRect(0, i * 73, w, 73);
      for (let k = 0; k < 24; k++) {
        g.strokeStyle = `rgba(26,14,5,${.07 + r() * .12})`;
        g.beginPath();
        const y = i * 73 + r() * 73;
        g.moveTo(0, y);
        g.bezierCurveTo(w * .3, y + (r() - .5) * 6, w * .6, y + (r() - .5) * 6, w, y + (r() - .5) * 4);
        g.stroke();
      }
      g.fillStyle = 'rgba(18,9,3,.78)';
      g.fillRect(0, i * 73, w, 2);
      g.fillRect(r() * w, i * 73, 2, 73);
    }
  }, true);

  const texPlaster = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(17);
    g.fillStyle = '#d4c6a8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1000; i++) {
      g.fillStyle = `rgba(${r() < .5 ? '105,88,64' : '255,248,230'},${.03 + r() * .07})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 3 + r() * 14, 0, 7);
      g.fill();
    }
  }, true);

  const texStone = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(23);
    g.fillStyle = '#33302b';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      let x = -r() * 30;
      while (x < w) {
        const bw = 36 + r() * 44;
        g.fillStyle = `hsl(36,6%,${38 + r() * 18}%)`;
        g.fillRect(x + 2, y + 2, bw - 4, 28 - r() * 3);
        x += bw;
      }
    }
  }, true);

  const texRug = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7a3b28';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      g.fillStyle = (y / 6) % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,235,200,.06)';
      g.fillRect(0, y, w, 3);
    }
    g.strokeStyle = '#d4be8e';
    g.lineWidth = 8;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#3c4a3a';
    g.lineWidth = 10;
    g.strokeRect(32, 32, w - 64, h - 64);
    g.fillStyle = '#b88b46';
    g.fillRect(56, 118, w - 112, 20);
  });

  const texMat = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b49d72';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 28) {
      g.fillStyle = (x / 28) % 2 ? '#876d47' : '#cbb68a';
      g.fillRect(x, 0, 14, h);
    }
    for (let i = 0; i < 256; i += 4) {
      g.fillStyle = 'rgba(0,0,0,.06)';
      g.fillRect(0, i, w, 1);
    }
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

  const oak = mat(0x473626, .85), oakD = mat(0x2f2318, .88), wood = mat(0x84633e, .82), woodL = mat(0x9f7b52, .84),
    bark = mat(0x523d28, .95), cream = mat(0xe8dfca, .95), offw = mat(0xd8ceb4, .95), white = mat(0xf0ead8, .95),
    tan = mat(0xb69e74, .95), brown = mat(0x694f35, .95), russet = mat(0x7c3e2b, .92), blue = mat(0x283a5e, .94),
    iron = mat(0x2b2b2e, .48, .75), steel = mat(0x6e7378, .35, .85), brass = mat(0xa3813d, .38, .82), copper = mat(0x9a5634, .42, .78),
    clay = mat(0x996543, .9), clay2 = mat(0xc4ab86, .9), glaze = mat(0x56685b, .45), green = mat(0x556a41, .9),
    soot = mat(0x14110e, 1), leather = mat(0x3b281a, .88), leatherTan = mat(0x6e4a2b, .86),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), stone = mat(0xcbc4b6, 1, 0, { map: texStone }),
    stoneDark = mat(0x9e978b, .95, 0, { map: texStone }), floorM = mat(0xffffff, .85, 0, { map: texPlank }),
    ceilM = mat(0xad9474, .9, 0, { map: texPlank }), rugM = mat(0xffffff, 1, 0, { map: texRug }), matM = mat(0xffffff, 1, 0, { map: texMat });

  const winMat = basic(0xdfe9f2), candleFlameM = basic(0xffd27a, add),
    aoMat = basic(0x000000, { map: texAO, transparent: true, opacity: .5, depthWrite: false }),
    patchMat = basic(0xffe9b8, { map: texGlow, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }),
    portalMat = basic(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: .93 }),
    haloMat = basic(0xffffff, { map: texGlow, side: THREE.DoubleSide, ...add, opacity: .55 }),
    flameOut = basic(0xff7a18, { ...add, opacity: .82, side: THREE.DoubleSide }),
    flameIn = basic(0xffd264, { ...add, opacity: .92, side: THREE.DoubleSide }),
    fireGlowMat = basic(0xff7a2a, { map: texGlow, ...add, opacity: .32 });

  const U = new THREE.BoxGeometry(1, 1, 1);
  const gG = (k, f) => { if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
  const gcyl = (rt, rb, h, s = 12) => gG(`c${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
  const gsph = (r, w = 10, h = 7) => gG(`s${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));

  function put(p, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.y = ry;
    p.add(o);
    return o;
  }
  const bx = (p, m, w, h, d, x, y, z, ry = 0) => put(p, U, m, x, y, z, w, h, d, ry);
  const cy = (p, m, rt, rb, h, x, y, z, s) => put(p, gcyl(rt, rb, h, s), m, x, y, z);

  function grp(x, z, ry = 0, sc = S) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.scale.setScalar(sc);
    root.add(g);
    g.updateMatrix();
    return g;
  }
  function solid(x0, z0, x1, z1) { colliders.push({ x0, z0, x1, z1 }); }
  function aoBlob(cx, cz, w, d) {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w + .5, d + .5), aoMat);
    o.rotation.x = -Math.PI / 2;
    o.position.set(cx, .026, cz);
    root.add(o);
  }
  function fc(g, w, d, ao = true) {
    const s = Math.abs(Math.sin(g.rotation.y));
    let a = w * S, b = d * S;
    if (s > .9) [a, b] = [b, a];
    else if (s > .1) a = b = Math.hypot(a, b);
    solid(g.position.x - a / 2, g.position.z - b / 2, g.position.x + a / 2, g.position.z + b / 2);
    if (ao) aoBlob(g.position.x, g.position.z, a, b);
  }

  function addLight(x, y, z, color, intensity, dist, flicker = .05) {
    const l = new THREE.PointLight(color, intensity * SC * SC * lightScale, dist * SC, 2);
    l.position.set(x, y, z);
    root.add(l);
    lights.push({ l, base: intensity * SC * SC, flicker, seed: rng() * 9 });
  }
  function candle(p, x, y, z, s = 1) {
    cy(p, cream, .03, .034, .16 * s, x, y + .08 * s, z, 8);
    candleFlames.push(put(p, gsph(.035, 6, 5), candleFlameM, x, y + .19 * s, z, 1, 1.6, 1));
  }
  function potItem(g, x, y) {
    const t = (rng() * 4) | 0, m = [clay, clay2, glaze, woodL][(rng() * 4) | 0];
    if (t === 0) {
      cy(g, m, .06, .08, .2, x + .09, y + .1, 0, 9);
      cy(g, m, .035, .05, .06, x + .09, y + .23, 0, 9);
    } else if (t === 1) {
      cy(g, m, .12, .07, .09, x + .12, y + .045, 0, 10);
    } else if (t === 2) {
      cy(g, m, .08, .08, .16, x + .09, y + .08, 0, 9);
      cy(g, woodL, .085, .085, .025, x + .09, y + .18, 0, 9);
    } else {
      cy(g, m, .055, .065, .15, x + .07, y + .075, 0, 8);
      bx(g, m, .025, .09, .025, x + .15, y + .09, 0);
    }
  }
  function rug(cx, cz, w, d, m = rugM, ry = 0) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, .02, d), m);
    o.position.set(cx, .01, cz);
    o.rotation.y = ry;
    root.add(o);
  }
  function table(x, z, ry, w, d, h = .74) {
    const g = grp(x, z, ry);
    bx(g, wood, w, .06, d, 0, h, 0).rotation.y = .008;
    bx(g, oak, w - .14, .08, d - .14, 0, h - .08, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .09, h, .09, sx * (w / 2 - .08), h / 2, sz * (d / 2 - .08));
    bx(g, oak, .05, .05, d - .2, 0, .22, 0);
    fc(g, w, d);
    return g;
  }
  function chair(x, z, ry) {
    const g = grp(x, z, ry);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, wood, .05, .44, .05, sx * .18, .22, sz * .18);
    bx(g, woodL, .42, .05, .4, 0, .46, 0);
    for (const sx of [-1, 1]) bx(g, wood, .045, .62, .045, sx * .18, .78, -.18);
    for (const y of [.7, .9]) bx(g, wood, .36, .06, .03, 0, y, -.18);
    fc(g, .44, .42, false);
    return g;
  }
  function bench(x, z, ry, w = 1.15) {
    const g = grp(x, z, ry);
    bx(g, woodL, w, .055, .36, 0, .45, 0);
    for (const s of [-1, 1]) {
      bx(g, oak, .07, .43, .3, s * (w / 2 - .12), .215, 0);
      bx(g, iron, .08, .03, .32, s * (w / 2 - .12), .41, 0);
    }
    bx(g, oak, w - .28, .05, .05, 0, .2, 0);
    fc(g, w, .36, false);
    return g;
  }
  function chest(x, z, ry, w, d, h) {
    const g = grp(x, z, ry);
    bx(g, wood, w, h, d, 0, h / 2, 0);
    bx(g, oak, w + .03, .08, d + .03, 0, h + .01, 0);
    for (const s of [-1, 1]) bx(g, iron, .05, h + .03, d + .04, s * w * .3, h / 2, 0);
    bx(g, brass, .06, .08, .025, 0, h - .04, d / 2 + .015);
    fc(g, w, d);
    return g;
  }
  function crate(x, z, ry, y = 0) {
    const g = grp(x, z, ry);
    g.position.y = y;
    g.updateMatrix();
    bx(g, woodL, .56, .56, .56, 0, .28, 0);
    for (const yy of [.03, .53]) bx(g, oak, .59, .06, .59, 0, yy, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .06, .56, .06, sx * .26, .28, sz * .26);
    bx(g, iron, .44, .035, .59, 0, .28, 0);
    if (y === 0) fc(g, .59, .59);
  }
  function sack(x, z, s = 1, ry = 0) {
    const g = grp(x, z, ry, S * s);
    put(g, gsph(.28, 9, 7), tan, 0, .24, 0, 1, 1.15, .85);
    cy(g, cream, .055, .085, .11, 0, .54, 0, 8);
    fc(g, .56, .48, false);
  }
  function curtains(g, w, y0, h) {
    bx(g, wood, w + .7, .04, .04, 0, y0 + h + .2, .26);
    for (const s of [-1, 1]) bx(g, offw, .24, h + .35, .05, s * (w / 2 + .2), y0 + h / 2, .24);
  }
  function win(x, z, theta, w, h, y0, curt) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = theta;
    root.add(g);
    put(g, new THREE.PlaneGeometry(w, h), winMat, 0, y0 + h / 2, .14);
    for (const s of [-1, 1]) {
      bx(g, oak, .08, h + .08, .07, s * (w / 2 + .02), y0 + h / 2, .17);
      bx(g, oak, w + .12, .08, .07, 0, y0 + h / 2 + s * (h / 2 + .02), .17);
    }
    bx(g, oak, .04, h, .04, 0, y0 + h / 2, .16);
    bx(g, oak, w, .04, .04, 0, y0 + h / 2, .16);
    bx(g, oak, w + .2, .06, .22, 0, y0 - .03, .24);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, 2.2), patchMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(0, .035, 1.4);
    g.add(p);
    if (curt) curtains(g, w, y0, h);
  }
  function pegRail(x, z, theta, hang) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = theta;
    root.add(g);
    bx(g, oak, 1.5, .1, .04, 0, 1.85, .1);
    for (const px of [-.5, 0, .5]) cy(g, oakD, .02, .02, .1, px, 1.85, .16, 6).rotation.x = Math.PI / 2;
    hang(g);
    return g;
  }

  // ---------------------------------------------------------------- architecture
  function roomShell(r) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const fl = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .2, d), w / 3, d / 3), floorM);
    fl.position.set(cx, -.1, cz);
    root.add(fl);
    const ce = new THREE.Mesh(tile(new THREE.BoxGeometry(w, .16, d), w / 3, d / 3), ceilM);
    ce.position.set(cx, H + .08, cz);
    root.add(ce);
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
      P(s);
      P(e);
      const n = Math.floor(len / 2.2);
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
    if (axis === 'x') pivot.position.set(c - w / 2 + .04, 0, fixed);
    else pivot.position.set(fixed, 0, c - w / 2 + .04);
    const leaf = new THREE.Group();
    leaf.rotation.y = axis === 'x' ? 0 : -Math.PI / 2;
    pivot.add(leaf);
    bx(leaf, woodL, lw, DOOR_H - .08, .08, lw / 2, (DOOR_H - .08) / 2, 0);
    for (let i = 1; i < 4; i++) bx(leaf, oak, .02, DOOR_H - .1, .09, lw * i / 4, (DOOR_H - .08) / 2, 0);
    // Wrought-iron strap hinges & latch
    for (const y of [.45, 1.15, 1.85]) bx(leaf, iron, lw * .9, .1, .1, lw / 2, y, 0);
    for (const s of [-1, 1]) {
      put(leaf, gG('dring', () => new THREE.TorusGeometry(.07, .012, 6, 10)), iron, lw - .2, 1.1, s * .07);
      bx(leaf, iron, .04, .18, .09, lw - .2, 1.16, s * .045);
    }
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
  roomShell(ROOMS.maraRoom);
  roomShell(ROOMS.pepRoom);

  // Exterior & interior partition walls
  wallLine('x', 3.6, -4.2, 4.2, [{ c: 0, w: 1.6, portal: true }]); // south wall + front entrance
  wallLine('z', 4.2, -7.2, 3.6, []); // east wall
  wallLine('z', -4.2, -7.2, 3.6, []); // west wall
  wallLine('x', -7.2, -4.2, 4.2, []); // north wall
  wallLine('x', -2.6, -4.2, 4.2, [{ c: -2.0, w: 1.35, swing: 1 }, { c: 2.0, w: 1.35, swing: 1 }]); // two bedroom doors
  wallLine('z', 0.0, -7.2, -2.6, []); // solid dividing wall separating Mara's room & Pep's room

  // Glowing exit portal (South wall is z=3.6 with thickness T=.26 -> spans 3.47..3.73; keep stop collider just past the threshold)
  const portal = new THREE.Group();
  portal.position.set(0, 0, 3.57);
  root.add(portal);
  put(portal, new THREE.PlaneGeometry(1.45, DOOR_H - .08), portalMat, 0, (DOOR_H - .08) / 2, 0);
  put(portal, new THREE.PlaneGeometry(3.0, 3.6), haloMat, 0, 1.2, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .32 }));
  reg(pf.material);
  pf.rotation.x = -Math.PI / 2;
  pf.position.set(0, .04, 2.5);
  root.add(pf);
  solid(-.95, 3.75, .95, 4.15);

  // Windows
  win(-2.5, 3.6, Math.PI, 1.0, .9, 1.25, false);
  win(2.6, 3.6, Math.PI, 1.0, .9, 1.25, true);
  win(-2.2, -7.2, 0, .95, .9, 1.25, true);
  win(2.2, -7.2, 0, .95, .9, 1.25, true);

  // ================================================================ KITCHEN & COOKING AREA (West / Northwest of Main Room)
  (function hearthAndKitchen() {
    const x0 = -4.07, dep = .92, cx = x0 + dep / 2, fz = .35;
    // Stone hearth jambs & upper chimney breast
    bx(root, stone, dep, H, .56, cx, H / 2, fz - .86);
    bx(root, stone, dep, H, .56, cx, H / 2, fz + .86);
    bx(root, stone, dep, H - 1.05, 1.
