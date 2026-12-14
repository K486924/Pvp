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
    bx(root, stone, dep, H - 1.05, 1.16, cx, 1.05 + (H - 1.05) / 2, fz);

    // Individual protruding dressed stone blocks around the firebox opening & chimney hood
    for (let i = 0; i < 6; i++) {
      const yy = .18 + i * .36;
      const bw = .22 + (i % 2) * .05;
      bx(root, i % 2 ? stoneDark : stone, bw, .32, .22, x0 + dep + .02, yy, fz - .68);
      bx(root, i % 2 ? stone : stoneDark, bw, .32, .22, x0 + dep + .02, yy, fz + .68);
    }
    for (let j = 0; j < 5; j++) {
      bx(root, j % 2 ? stoneDark : stone, .24, .22, .3, x0 + dep + .03, 1.14, fz - .6 + j * .3);
    }
    // Tapered stone-and-iron chimney hood rising to ceiling
    bx(root, stoneDark, .72, .85, 1.9, x0 + dep - .06, 2.55, fz);
    bx(root, iron, .76, .06, 1.94, x0 + dep - .05, 2.13, fz);
    bx(root, iron, .76, .06, 1.94, x0 + dep - .05, 2.98, fz);

    // Soot firebox interior
    bx(root, soot, .06, 1.05, 1.16, x0 + .03, .525, fz);
    bx(root, soot, dep - .18, 1.05, .04, cx - .06, .525, fz - .57);
    bx(root, soot, dep - .18, 1.05, .04, cx - .06, .525, fz + .57);

    // Raised stone hearth slab + timber mantel shelf
    bx(root, stone, 1.52, .11, 2.7, x0 + .76, .055, fz);
    bx(root, oak, .32, .16, 2.45, x0 + dep + .08, 1.54, fz);
    for (const s of [-1, 1]) bx(root, iron, .24, .18, .05, x0 + dep + .04, 1.42, fz + s * .85);

    // Wrought-iron andirons, logs & animated hearth fire
    for (const dz of [-.28, .28]) {
      bx(root, iron, .58, .04, .05, x0 + .42, .13, fz + dz);
      bx(root, iron, .05, .24, .05, x0 + .68, .22, fz + dz);
    }
    const log = (y, z, len) => { cy(root, bark, .07, .07, len, x0 + .4, y, z, 8).rotation.x = Math.PI / 2; };
    log(.19, fz - .2, .72);
    log(.19, fz + .2, .72);
    log(.32, fz, .72);

    [[-.24, .56], [0, .76], [.24, .52]].forEach(([dz, h], i) => {
      const o = put(root, gG(`fo${h}`, () => new THREE.ConeGeometry(.15, h, 7, 1, true)), flameOut, x0 + .42, .22 + h / 2, fz + dz);
      const n = put(root, gG(`fi${h}`, () => new THREE.ConeGeometry(.08, h * .65, 7, 1, true)), flameIn, x0 + .42, .22 + h * .33, fz + dz);
      flames.push({ o, n, i, base: h, y: .22 });
    });
    fireGlow = put(root, new THREE.PlaneGeometry(3.4, 3.4), fireGlowMat, x0 + 1.45, .045, fz);
    fireGlow.rotation.x = -Math.PI / 2;

    // Swinging iron crane arm & cast-iron cooking cauldron + kettle
    bx(root, iron, .04, .75, .04, x0 + .16, .62, fz - .42);
    bx(root, iron, .035, .035, .56, x0 + .34, .96, fz - .18);
    cy(root, iron, .006, .006, .22, x0 + .44, .85, fz - .06, 5);
    cy(root, iron, .16, .13, .22, x0 + .44, .66, fz - .06, 12);
    put(root, gG('caulrim', () => new THREE.TorusGeometry(.16, .016, 6, 12)), iron, x0 + .44, .77, fz - .06).rotation.x = Math.PI / 2;
    cy(root, copper, .09, .11, .14, x0 + 1.15, .18, fz + .75, 10);
    cy(root, iron, .04, .04, .03, x0 + 1.15, .26, fz + .75, 8);

    // Hearth tools standing beside stone jamb (poker, tongs, shovel)
    for (let i = 0; i < 3; i++) {
      const tz = fz + 1.18 + i * .12;
      cy(root, iron, .012, .012, .95, x0 + .95, .52, tz, 6);
      bx(root, iron, .06, .08, .02, x0 + .95, .14, tz);
    }

    // Mantel shelf props: dried herbs, spice jars & a small forged presentation hammer
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      b.position.set(x0 + dep + .1, 1.42, fz - .75 + i * .34);
      root.add(b);
      cy(b, tan, .004, .004, .18, 0, .09, 0, 4);
      put(b, gG('herb', () => new THREE.ConeGeometry(.055, .2, 6)), i % 2 ? green : tan, 0, -.05, 0).rotation.x = Math.PI;
    }
    candle(root, x0 + dep + .08, 1.62, fz - .88);
    cy(root, clay2, .055, .07, .18, x0 + dep + .08, 1.71, fz + .52, 9);
    cy(root, glaze, .05, .06, .15, x0 + dep + .08, 1.695, fz + .72, 9);
    for (const dz of [-.12, .12]) bx(root, oakD, .08, .06, .03, x0 + dep + .08, 1.65, fz + .05 + dz);
    cy(root, wood, .014, .016, .34, x0 + dep + .08, 1.69, fz + .05, 6).rotation.x = Math.PI / 2;
    bx(root, steel, .05, .05, .13, x0 + dep + .08, 1.69, fz - .08);

    solid(x0, fz - 1.14, x0 + dep, fz + 1.14);

    // Firewood stack tucked south of hearth
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3 - r; c++) {
        cy(root, bark, .075, .075, .68, -3.92 + c * .16 + r * .08, .08 + r * .14, 2.05, 8).rotation.x = Math.PI / 2;
      }
    }
    solid(-4.07, 1.65, -3.45, 2.45);

    // Kitchen prep counter against west wall north of hearth (z = -1.75)
    const cg = grp(-3.72, -1.75, Math.PI / 2);
    bx(cg, wood, 1.45, .74, .54, 0, .37, 0);
    bx(cg, oak, 1.52, .06, .58, 0, .77, 0);
    for (const s of [-1, 1]) {
      bx(cg, woodL, .64, .6, .03, s * .36, .37, .28);
      put(cg, gsph(.022, 6, 5), iron, s * .08, .4, .31);
    }
    const topY = .8 * S;
    const ct = new THREE.Group();
    ct.position.set(-3.72, topY, -1.75);
    root.add(ct);
    bx(ct, woodL, .34, .025, .48, .02, .012, -.15);
    bx(ct, steel, .025, .006, .2, .06, .028, -.05, .35);
    bx(ct, oakD, .02, .016, .1, .11, .03, .05, .35);
    put(ct, gsph(.11, 9, 7), tan, -.04, .06, -.24, 1.2, .65, .9);
    cy(ct, clay2, .12, .08, .1, .02, .05, .35, 10);
    for (const [px, pz, c] of [[.02, .35, 0xb85a28], [.06, .38, 0x6b8434], [-.03, .33, 0xc9963a]]) {
      put(ct, gsph(.042, 7, 6), mat(c, .65), px, .11, pz);
    }
    cy(ct, glaze, .065, .075, .18, -.1, .09, .58, 9);
    fc(cg, 1.45, .54);

    // Wall-mounted utensil rack & spice shelf above kitchen counter
    const ur = new THREE.Group();
    ur.position.set(-4.04, 1.58, -1.75);
    ur.rotation.y = Math.PI / 2;
    root.add(ur);
    bx(ur, oak, 1.35, .04, .18, 0, .28, .09);
    for (const s of [-1, 1]) bx(ur, iron, .03, .16, .16, s * .55, .2, .08);
    cy(ur, clay, .05, .06, .12, -.4, .36, .09, 8);
    cy(ur, clay2, .045, .055, .11, -.22, .355, .09, 8);
    cy(ur, glaze, .05, .05, .1, .35, .35, .09, 8);
    bx(ur, iron, 1.3, .03, .025, 0, 0, .06);
    cy(ur, iron, .12, .11, .035, -.38, -.28, .07, 12).rotation.x = Math.PI / 2;
    bx(ur, iron, .025, .22, .015, -.38, -.11, .07);
    cy(ur, copper, .045, .035, .03, .0, -.24, .07, 8);
    bx(ur, iron, .016, .24, .012, .0, -.12, .07);
    cy(ur, woodL, .04, .04, .015, .36, -.22, .07, 8).rotation.x = Math.PI / 2;
    bx(ur, woodL, .018, .22, .012, .36, -.11, .07);
  })();

  // ================================================================ MAIN LIVING & DINING AREA (East / Southeast)
  rug(1.75, .45, 2.7, 2.3, rugM);
  table(1.75, .45, 0, .92, 1.45);
  chair(.82, .05, Math.PI / 2 + .04);
  chair(.82, .85, Math.PI / 2 - .05);
  bench(2.65, .45, -Math.PI / 2, 1.25);

  // Dining table tableware & simple meal props
  {
    const t = new THREE.Group();
    t.position.set(1.75, .74 * S + .03, .45);
    root.add(t);
    for (const [px, pz] of [[-.22, -.38], [-.22, .38], [.22, .05]]) {
      cy(t, cream, .12, .1, .016, px, .008, pz, 12);
      cy(t, clay2, .075, .05, .045, px, .035, pz, 10);
    }
    for (const [cx, cz] of [[-.12, -.56], [-.12, .2], [.14, .24]]) {
      cy(t, glaze, .04, .036, .085, cx, .042, cz, 9);
    }
    cy(t, woodL, .16, .14, .02, 0, .01, -.02, 12);
    put(t, gsph(.09, 9, 7), tan, -.03, .045, -.05, 1.35, .6, .85);
    bx(t, mat(0xd8b458, .75), .08, .045, .07, .06, .04, .04, .3);
    put(t, gsph(.038, 7, 6), russet, .05, .048, -.08);
    cy(t, clay, .055, .07, .19, .16, .095, -.42, 10);
    cy(t, iron, .055, .065, .02, -.02, .01, .48, 8);
    candle(t, -.02, .02, .48, 1.05);
  }

  // Storage cabinet along east wall (z = -1.25)
  {
    const g = grp(3.82, -1.25, -Math.PI / 2), w = 1.2;
    bx(g, wood, w, .82, .44, 0, .41, 0);
    bx(g, oak, w + .04, .05, .48, 0, .84, 0);
    for (const s of [-1, 1]) {
      bx(g, woodL, w / 2 - .05, .68, .03, s * w / 4, .42, .23);
      bx(g, iron, .14, .035, .035, s * (w / 2 - .12), .62, .235);
      bx(g, iron, .14, .035, .035, s * (w / 2 - .12), .22, .235);
      put(g, gsph(.024, 6, 5), iron, s * .06, .45, .26);
      bx(g, oak, .05, .86, .3, s * (w / 2 - .03), 1.29, -.06);
    }
    bx(g, oakD, w - .08, .86, .03, 0, 1.29, -.2);
    for (const y of [.88, 1.24, 1.68]) {
      bx(g, wood, w, .04, .3, 0, y, -.06);
      if (y < 1.6) {
        for (let x2 = -w / 2 + .12; x2 < w / 2 - .2; x2 += .24) {
          if (rng() < .35) {
            const p = put(g, gcyl(.1, .1, .02, 14), cream, x2 + .1, y + .13, -.16);
            p.rotation.x = Math.PI / 2 - .12;
          } else {
            potItem(g, x2, y + .02);
          }
        }
      }
    }
    for (let i = 0; i < 3; i++) bx(g, offw, .32, .055, .22, -.28, 1.73 + i * .06, -.06);
    cy(g, brass, .07, .08, .12, .26, 1.76, -.06, 9);
    fc(g, w, .44);
  }

  // Wall-mounted household shelf on north living-room wall (between bedroom doors, x = 0)
  {
    const g = new THREE.Group();
    g.position.set(0, 1.56, -2.44);
    root.add(g);
    bx(g, wood, 1.15, .045, .22, 0, 0, 0);
    for (const s of [-1, 1]) bx(g, iron, .035, .18, .2, s * .44, -.1, -.01);
    cy(g, clay2, .055, .065, .12, -.34, .08, 0, 8);
    cy(g, glaze, .05, .055, .11, -.14, .075, 0, 8);
    const hs = put(g, gG('hshoe', () => new THREE.TorusGeometry(.065, .014, 5, 10, Math.PI * 1.35)), iron, .1, .08, .02);
    hs.rotation.z = -Math.PI * .18;
    candle(g, .36, .022, 0, 1.0);
  }

  // Blacksmith-family entryway details (east & south of main room)
  {
    const tr = grp(3.86, 2.15, -Math.PI / 2);
    for (const s of [-1, 1]) bx(tr, oak, .06, 1.05, .32, s * .34, .525, 0);
    bx(tr, wood, .76, .05, .34, 0, .04, 0);
    bx(tr, wood, .76, .05, .34, 0, .96, 0);
    bx(tr, woodL, .72, .04, .22, 0, .54, 0);
    for (let i = 0; i < 3; i++) {
      const tx = -.22 + i * .14;
      cy(tr, iron, .012, .012, .72, tx, .42, .02, 6);
      bx(tr, iron, .045, .12, .02, tx, .78, .02);
    }
    for (let j = 0; j < 2; j++) {
      const hx = .16 + j * .13;
      cy(tr, wood, .015, .018, .42, hx, .74, .02, 6);
      bx(tr, steel, .055, .055, .14, hx, .95, .02);
    }
    bx(tr, leatherTan, .36, .06, .24, -.12, .1, .02);
    bx(tr, leatherTan, .32, .045, .2, -.12, .15, .02).rotation.y = .08;
    bx(tr, offw, .24, .05, .2, .2, .095, .02);
    fc(tr, .76, .34);
  }

  pegRail(2.35, 3.47, Math.PI, g => {
    bx(g, leatherTan, .46, .92, .04, -.48, 1.32, .14);
    bx(g, leather, .48, .05, .05, -.48, 1.56, .15);
    bx(g, brown, .38, .85, .045, .02, 1.36, .14);
    bx(g, leather, .28, .26, .08, .5, 1.48, .15);
    bx(g, leather, .04, .42, .02, .5, 1.68, .13);
  });

  for (const [bx0, bz0, ry] of [[1.38, 3.22, .18], [1.6, 3.18, -.08]]) {
    const b = grp(bx0, bz0, ry, S * .95);
    bx(b, leather, .13, .13, .29, 0, .065, 0);
    bx(b, leather, .11, .22, .12, 0, .15, -.08);
    bx(b, oakD, .135, .03, .3, 0, .015, 0);
  }

  sack(-3.55, 3.05, .95, .25);
  sack(-2.95, 3.15, .85, -.2);
  crate(-3.65, 2.75, .1, .0);

  // ================================================================ MARA'S BEDROOM (Northwest: x -4.2..0.0, z -7.2..-2.6)
  rug(-1.6, -5.1, 1.6, 2.2, matM);
  {
    const g = grp(-3.05, -5.75, 0), W = 1.35, D = 2.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, oak, .085, .38, .085, sx * (W / 2 + .02), .19, sz * (D / 2 - .04));
      put(g, gsph(.045, 7, 6), iron, sx * (W / 2 + .02), .4, sz * (D / 2 - .04));
    }
    bx(g, wood, .07, .2, D, -W / 2 - .02, .33, 0);
    bx(g, wood, .07, .2, D, W / 2 + .02, .33, 0);
    bx(g, oak, W + .12, .94, .07, 0, .64, -D / 2 + .02);
    bx(g, iron, W - .06, .04, .08, 0, .92, -D / 2 + .02);
    bx(g, oak, W + .12, .48, .06, 0, .47, D / 2 - .03);
    bx(g, tan, W - .06, .16, D - .1, 0, .43, 0);
    bx(g, white, W - .04, .07, D - .12, 0, .53, .02);
    bx(g, russet, W - .02, .065, D * .56, 0, .59, .35);
    bx(g, cream, W - .06, .09, .14, 0, .61, .06);
    bx(g, cream, .68, .12, .38, 0, .65, -D / 2 + .32, .04);
    fc(g, W + .18, D + .1);
  }
  {
    const g = grp(-1.65, -6.78, 0);
    bx(g, wood, .46, .05, .42, 0, .54, 0);
    bx(g, oak, .4, .48, .38, 0, .27, 0);
    bx(g, woodL, .32, .14, .03, 0, .39, .2);
    put(g, gsph(.018, 5, 4), iron, 0, .39, .23);
    candle(g, -.1, .565, -.02, 1.05);
    cy(g, glaze, .045, .05, .09, .1, .61, .04, 8);
    bx(g, oakD, .16, .06, .12, .06, .595, -.1);
    bx(g, brass, .165, .015, .125, .06, .595, -.1);
    fc(g, .46, .42, false);
    addLight(-1.65, 1.25, -6.65, 0xffbe70, 7, 6, .08);
  }
  {
    const g = chest(-3.05, -3.95, 0, 1.15, .5, .52);
    bx(g, offw, .4, .06, .3, -.26, .57, 0);
    bx(g, russet, .38, .07, .28, -.26, .63, 0).rotation.y = .05;
    bx(g, leatherTan, .36, .05, .28, .24, .565, 0);
  }
  pegRail(-.13, -5.2, -Math.PI / 2, g => {
    bx(g, russet, .44, .98, .05, -.45, 1.34, .14);
    bx(g, offw, .4, .88, .045, .05, 1.38, .14);
    bx(g, leather, .05, .48, .02, .5, 1.6, .14);
  });
  bx(root, oakD, .46, .46, .04, -4.05, 1.95, -4.4).rotation.y = Math.PI / 2;
  put(root, gG('trivet', () => new THREE.TorusGeometry(.13, .016, 6, 12)), iron, -4.02, 1.95, -4.4).rotation.y = Math.PI / 2;

  // ================================================================ PEP'S BEDROOM (Northeast: x 0.0..4.2, z -7.2..-2.6)
  rug(1.75, -5.1, 1.5, 2.1, rugM);
  {
    const g = grp(3.1, -5.75, 0), W = 1.25, D = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .08, .35, .08, sx * (W / 2 + .02), .175, sz * (D / 2 - .04));
    bx(g, wood, .07, .19, D, -W / 2 - .02, .32, 0);
    bx(g, wood, .07, .19, D, W / 2 + .02, .32, 0);
    bx(g, oak, W + .1, .86, .07, 0, .6, -D / 2 + .02);
    bx(g, oak, W + .1, .44, .06, 0, .45, D / 2 - .03);
    bx(g, tan, W - .06, .15, D - .1, 0, .41, 0);
    bx(g, white, W - .04, .065, D - .12, 0, .51, .02);
    bx(g, blue, W - .02, .06, D * .55, 0, .57, .35);
    bx(g, cream, W - .06, .085, .13, 0, .59, .06);
    bx(g, cream, .62, .11, .36, 0, .63, -D / 2 + .3, -.05);
    fc(g, W + .16, D + .1);
  }
  {
    const g = grp(1.8, -6.78, 0);
    bx(g, wood, .42, .05, .4, 0, .52, 0);
    bx(g, oak, .38, .46, .36, 0, .26, 0);
    bx(g, woodL, .3, .13, .03, 0, .38, .19);
    put(g, gsph(.016, 5, 4), brass, 0, .38, .22);
    candle(g, .08, .545, -.02, 1.0);
    bx(g, woodL, .05, .05, .11, -.09, .59, .03, .25);
    bx(g, woodL, .03, .06, .035, -.08, .63, .07, .25);
    for (const sx of [-.015, .015]) for (const sz of [-.035, .035]) bx(g, wood, .012, .04, .012, -.09 + sx, .565, .03 + sz);
    fc(g, .42, .4, false);
    addLight(1.8, 1.25, -6.65, 0xffbe70, 6.5, 6, .08);
  }
  {
    const g = chest(3.1, -4.0, 0, 1.05, .48, .48);
    bx(g, blue, .36, .06, .28, .22, .53, 0).rotation.y = -.06;
    bx(g, tan, .34, .05, .26, -.24, .525, 0);
  }
  {
    const g = new THREE.Group();
    g.position.set(.14, 1.55, -5.2);
    g.rotation.y = Math.PI / 2;
    root.add(g);
    bx(g, wood, 1.05, .04, .2, 0, 0, 0);
    for (const s of [-1, 1]) bx(g, oak, .035, .16, .18, s * .4, -.09, -.01);
    const phs = put(g, gG('hshoe', () => new THREE.TorusGeometry(.065, .014, 5, 10, Math.PI * 1.35)), iron, -.28, .08, .01);
    phs.rotation.z = .2;
    cy(g, woodL, .04, .01, .07, 0, .055, .01, 8);
    bx(g, oakD, .22, .28, .025, .3, .16, -.03).rotation.x = -.14;
  }
  for (const [bx0, bz0, ry] of [[2.15, -3.95, -.22], [2.34, -4.02, -.05]]) {
    const b = grp(bx0, bz0, ry, S * .82);
    bx(b, brown, .12, .12, .27, 0, .06, 0);
    bx(b, brown, .1, .19, .11, 0, .14, -.07);
  }

  // Main room warm lights & ambient hemisphere
  addLight(-3.1, .95, .35, 0xff8b3d, 24, 11, .14);
  addLight(1.75, 1.85, .45, 0xffd9a0, 9.5, 8, .04);
  const amb = new THREE.HemisphereLight(0xffe6c0, 0x3b2c20, .52);
  root.add(amb);

  // ---------------------------------------------------------------- runtime (matches HouseA & HouseB API)
  const spawnLocal = new THREE.Vector3(0, 0, 1.6), exitLocal = new THREE.Vector3(0, 0, 3.0);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);

  function setDayTime(t) {
    const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2));
    winMat.color.setRGB(.05 + day * .78, .07 + day * .8, .14 + day * .8);
    patchMat.opacity = .04 + day * .22;
    amb.intensity = .26 + day * .3;
  }
  setDayTime(.32);

  function isBlocked(wx, wz, r = .48) {
    r /= SC;
    const x = (wx - origin.x) / SC, z = (wz - origin.z) / SC;
    for (const c of colliders) {
      if (c.door && c.door.progress >= .55) continue;
      const cx = Math.max(c.x0, Math.min(x, c.x1));
      const cz = Math.max(c.z0, Math.min(z, c.z1));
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

  function isAtExit(wp, r = .8 * SC) {
    const p = toLocal(wp);
    return active && Math.hypot(p.x - exitLocal.x, p.z - exitLocal.z) * SC < r && Math.abs(p.y) * SC < 3;
  }

  function constrainCamera(cam, target) {
    const t = toLocal(target), c = toLocal(cam.position);
    let room = null, bd = 1e9;
    for (const k in ROOMS) {
      const r = ROOMS[k];
      const dx = Math.max(r.x0 - t.x, 0, t.x - r.x1);
      const dz = Math.max(r.z0 - t.z, 0, t.z - r.z1);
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
      const sy = .85 + w;
      const sx = .92 + Math.sin(time * 7 + f.i * 2.3) * .12;
      f.o.scale.set(sx, sy, sx);
      f.n.scale.set(sx, sy * .95, sx);
      f.o.position.y = f.y + f.base * sy / 2;
      f.n.position.y = f.y + f.base * .66 * sy * .95 / 2;
      f.o.rotation.y += dt * .8;
    });

    candleFlames.forEach((f, i) => {
      f.scale.y = 1.5 + Math.sin(time * 12 + i * 2.1) * .35;
    });

    for (const l of lights) {
      l.l.intensity = l.base * lightScale * (1 + l.flicker * (Math.sin(time * 11 + l.seed) * .6 + Math.sin(time * 23 + l.seed * 2) * .4));
    }

    if (fireGlow) {
      const k = 1 + Math.sin(time * 10) * .05;
      fireGlow.scale.set(k, k, k);
      fireGlowMat.opacity = .27 + Math.sin(time * 13) * .05;
    }

    const p = playerWorld ? toLocal(playerWorld) : null;
    for (const d of doors) {
      if (autoDoors && p) {
        const dd = Math.hypot(p.x - d.cx, p.z - d.cz);
        if (dd < 1.7) d.target = 1;
        else if (dd > 2.4) d.target = d.manual ? 1 : 0;
      } else {
        d.target = d.manual ? 1 : 0;
      }
      d.progress = THREE.MathUtils.damp(d.progress, d.target, 6, dt);
      d.pivot.rotation.y = d.swing * 1.5 * d.progress;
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
    restore = [];
    scene.traverse(o => {
      if (!o.isLight || inside(o)) return;
      if (o.isDirectionalLight) {
        const v = o.visible;
        o.visible = false;
        restore.push(() => { o.visible = v; });
      } else if (o.isHemisphereLight) {
        const i = o.intensity;
        o.intensity = i * .2;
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
    doors.forEach(d => {
      d.progress = 0;
      d.target = 0;
      d.manual = false;
      d.pivot.rotation.y = 0;
    });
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
    root.traverse(o => {
      if (o.geometry && !gcache.has(o.geometry) && o.geometry !== U) o.geometry.dispose();
    });
    disposables.forEach(m => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
    [texPlank, texPlaster, texStone, texRug, texMat, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = 0;
  }

  return {
    id: 'house_c',
    group: root,
    origin,
    floorY: origin.y,
    ceilingHeight: H * SC,
    scale: SC,
    rooms: ROOMS,
    doors,
    bounds: new THREE.Box3(
      new THREE.Vector3(-4.2, 0, -7.2).multiplyScalar(SC).add(origin),
      new THREE.Vector3(4.2, H, 4.15).multiplyScalar(SC).add(origin)
    ),
    spawn: {
      position: spawnLocal.clone().multiplyScalar(SC).add(origin),
      heading: Math.PI,
      camYaw: Math.PI
    },
    exit: {
      position: exitLocal.clone().multiplyScalar(SC).add(origin),
      radius: .8 * SC,
      returnPosition
    },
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

export default initHouseC;
