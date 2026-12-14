// HouseD.js — The Farmhand Family: Jol, Mathie, Bell & Mal (standalone interior for "The First Reach")
// Self-contained: only depends on the project's existing "three" import. No external assets.
// Built in local coordinates under one root group placed at `origin` (default Y = -100, offset east of House C),
// matching HouseA.js / HouseB.js / HouseC.js conventions, scale, and runtime API without touching index.html or game systems.
//
// Floor plan (local metres == game units, +x east, +z south; entrance faces SOUTH at x = 0):
//   Main Living & Kitchen   x -4.6..4.6, z -2.4..3.8   (portal doorway in south wall at x=0; hearth + farm mudroom west/southwest, kitchen + dining east/southeast)
//   Parents' Bedroom (Jol & Mathie) x -4.6..-1.3, z -7.2..-2.4  (hinged door from living room at x=-2.95)
//   Bell's Bedroom          x -1.3..1.65, z -7.2..-2.4  (hinged door from living room at x=0.15)
//   Mal's Bedroom           x  1.65..4.6, z -7.2..-2.4  (hinged door from living room at x=3.15)
import * as THREE from "three";

const H = 3.4, T = .26, DOOR_H = 2.6, STONE_H = 1.15, S = 1.2; // ceiling, wall thickness, door height, stone course, furniture scale (matches HouseB / HouseC)
const ROOMS = {
  living: { x0: -4.6, x1: 4.6, z0: -2.4, z1: 3.8 },
  parentsRoom: { x0: -4.6, x1: -1.3, z0: -7.2, z1: -2.4 },
  bellRoom: { x0: -1.3, x1: 1.65, z0: -7.2, z1: -2.4 },
  malRoom: { x0: 1.65, x1: 4.6, z0: -7.2, z1: -2.4 }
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

export function initHouseD(scene, opts = {}) {
  const origin = opts.origin ? opts.origin.clone() : new THREE.Vector3(300, -100, 0);
  const autoDoors = opts.autoDoors !== false;
  const SC = opts.scale ?? 1;
  let lightScale = opts.lightScale ?? 1;
  const returnPosition = opts.returnPosition ? opts.returnPosition.clone() : new THREE.Vector3(-48, 0, 34.0);

  const root = new THREE.Group();
  root.name = 'HOUSE_D_INTERIOR';
  root.position.copy(origin);
  root.scale.setScalar(SC);
  root.visible = false;
  scene.add(root);

  const colliders = [], doors = [], lights = [], flames = [], candleFlames = [], disposables = new Set(), gcache = new Map();
  const rng = mkRng(8429);
  let active = false, fireGlow = null, restore = [];

  // ---------------------------------------------------------------- procedural textures
  const texPlank = canvasTex(512, 512, (g, w, h) => {
    const r = mkRng(13);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = `hsl(29,${30 + r() * 10}%,${27 + r() * 10}%)`;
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
    const r = mkRng(19);
    g.fillStyle = '#d8ccb0';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1000; i++) {
      g.fillStyle = `rgba(${r() < .5 ? '110,92,66' : '255,248,232'},${.03 + r() * .07})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 3 + r() * 14, 0, 7);
      g.fill();
    }
  }, true);

  const texStone = canvasTex(256, 256, (g, w, h) => {
    const r = mkRng(29);
    g.fillStyle = '#36322c';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      let x = -r() * 30;
      while (x < w) {
        const bw = 36 + r() * 44;
        g.fillStyle = `hsl(37,7%,${39 + r() * 18}%)`;
        g.fillRect(x + 2, y + 2, bw - 4, 28 - r() * 3);
        x += bw;
      }
    }
  }, true);

  const texRug = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6f4228';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      g.fillStyle = (y / 6) % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,235,200,.06)';
      g.fillRect(0, y, w, 3);
    }
    g.strokeStyle = '#d9c394';
    g.lineWidth = 8;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#47593a';
    g.lineWidth = 10;
    g.strokeRect(32, 32, w - 64, h - 64);
    g.fillStyle = '#b98b44';
    g.fillRect(56, 118, w - 112, 20);
  });

  const texQuilt = canvasTex(256, 256, (g, w, h) => {
    const cols = ['#8c3c2e', '#d6b878', '#526846', '#b86b42', '#e4d5b4', '#9e4736'];
    const r = mkRng(41);
    const step = 32;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        g.fillStyle = cols[(r() * cols.length) | 0];
        g.fillRect(x, y, step, step);
        g.strokeStyle = 'rgba(255,244,220,.35)';
        g.lineWidth = 2;
        g.strokeRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
  });

  const texMat = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b69e70';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 28) {
      g.fillStyle = (x / 28) % 2 ? '#8a6f47' : '#ceb888';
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

  const oak = mat(0x4a3827, .85), oakD = mat(0x2e2217, .88), wood = mat(0x86653f, .82), woodL = mat(0xa27e54, .84),
    bark = mat(0x523d28, .95), cream = mat(0xeae1cc, .95), offw = mat(0xd8ceb4, .95), white = mat(0xf2ecdc, .95),
    tan = mat(0xb8a074, .95), straw = mat(0xc9b06b, .94), brown = mat(0x694f35, .95), russet = mat(0x883f2c, .92),
    terracotta = mat(0xa85538, .9), blue = mat(0x354d6e, .94), slateBlue = mat(0x4d647a, .92),
    iron = mat(0x2b2b2e, .48, .75), steel = mat(0x74797e, .35, .85), brass = mat(0xa3813d, .38, .82), copper = mat(0x9a5634, .42, .78),
    clay = mat(0x996543, .9), clay2 = mat(0xc4ab86, .9), glaze = mat(0x56685b, .45), green = mat(0x556a41, .9),
    sage = mat(0x758862, .9), soot = mat(0x14110e, 1), leather = mat(0x3d291a, .88), leatherTan = mat(0x724d2d, .86),
    plaster = mat(0xffffff, 1, 0, { map: texPlaster }), stone = mat(0xcbc4b6, 1, 0, { map: texStone }),
    stoneDark = mat(0x9e978b, .95, 0, { map: texStone }), floorM = mat(0xffffff, .85, 0, { map: texPlank }),
    ceilM = mat(0xad9474, .9, 0, { map: texPlank }), rugM = mat(0xffffff, 1, 0, { map: texRug }),
    quiltM = mat(0xffffff, .94, 0, { map: texQuilt }), matM = mat(0xffffff, 1, 0, { map: texMat });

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
  function bench(x, z, ry, w = 1.2) {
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
  function basket(x, z, s = 1, ry = 0, contents = 'veg') {
    const g = grp(x, z, ry, S * s);
    cy(g, straw, .22, .16, .28, 0, .14, 0, 12);
    put(g, gG('bskrim', () => new THREE.TorusGeometry(.22, .018, 6, 12)), tan, 0, .28, 0).rotation.x = Math.PI / 2;
    if (contents === 'veg') {
      for (const [px, pz, c, r0] of [[-.07, .05, 0xb85526, .055], [.06, .04, 0x6c8738, .05], [0, -.06, 0xd49a3a, .052], [.04, -.02, 0x9c4128, .048]]) {
        put(g, gsph(r0, 7, 6), mat(c, .7), px, .27, pz);
      }
    } else if (contents === 'wool') {
      put(g, gsph(.075, 8, 6), russet, -.06, .28, .04);
      put(g, gsph(.07, 8, 6), cream, .06, .29, -.03);
      put(g, gsph(.065, 8, 6), sage, 0, .31, .05);
    } else if (contents === 'grain') {
      cy(g, straw, .2, .2, .05, 0, .265, 0, 10);
    }
    fc(g, .44, .44, false);
    return g;
  }
  function sack(x, z, s = 1, ry = 0) {
    const g = grp(x, z, ry, S * s);
    put(g, gsph(.28, 9, 7), tan, 0, .24, 0, 1, 1.15, .85);
    cy(g, cream, .055, .085, .11, 0, .54, 0, 8);
    fc(g, .56, .48, false);
  }
  function curtains(g, w, y0, h, m = offw) {
    bx(g, wood, w + .7, .04, .04, 0, y0 + h + .2, .26);
    for (const s of [-1, 1]) bx(g, m, .24, h + .35, .05, s * (w / 2 + .2), y0 + h / 2, .24);
  }
  function win(x, z, theta, w, h, y0, curt, curtMat = offw) {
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
    if (curt) curtains(g, w, y0, h, curtMat);
  }
  function pegRail(x, z, theta, len, hang) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = theta;
    root.add(g);
    bx(g, oak, len, .1, .04, 0, 1.85, .1);
    const n = Math.max(2, Math.round(len / .45));
    for (let i = 0; i < n; i++) {
      const px = -len / 2 + .2 + (len - .4) * (i / Math.max(1, n - 1));
      cy(g, oakD, .02, .02, .1, px, 1.85, .16, 6).rotation.x = Math.PI / 2;
    }
    hang(g);
    return g;
  }
  function flowerPot(p, x, y, z, col = 0xc95b3c) {
    cy(p, terracotta, .07, .05, .11, x, y + .055, z, 9);
    cy(p, bark, .062, .062, .02, x, y + .11, z, 9);
    for (const [dx, dz, dy] of [[0, 0, .16], [-.03, .02, .14], [.03, -.02, .15]]) {
      cy(p, sage, .006, .006, dy - .09, x + dx, y + .1 + (dy - .09) / 2, z + dz, 5);
      put(p, gsph(.028, 6, 5), mat(col, .65), x + dx, y + dy, z + dz);
    }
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
    for (const y of [.45, 1.15, 1.85]) bx(leaf, iron, lw * .9, .09, .1, lw / 2, y, 0);
    for (const s of [-1, 1]) {
      put(leaf, gG('dring', () => new THREE.TorusGeometry(.07, .012, 6, 10)), iron, lw - .18, 1.1, s * .07);
      bx(leaf, iron, .04, .18, .09, lw - .18, 1.16, s * .045);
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
  roomShell(ROOMS.parentsRoom);
  roomShell(ROOMS.bellRoom);
  roomShell(ROOMS.malRoom);

  // Exterior & interior partition walls
  wallLine('x', 3.8, -4.6, 4.6, [{ c: 0, w: 1.6, portal: true }]); // south exterior wall + front entrance
  wallLine('z', 4.6, -7.2, 3.8, []); // east exterior wall
  wallLine('z', -4.6, -7.2, 3.8, []); // west exterior wall
  wallLine('x', -7.2, -4.6, 4.6, []); // north exterior wall
  wallLine('x', -2.4, -4.6, 4.6, [
    { c: -2.95, w: 1.25, swing: 1 }, // Parents' bedroom door
    { c: 0.15, w: 1.25, swing: 1 },  // Bell's bedroom door
    { c: 3.15, w: 1.25, swing: 1 }   // Mal's bedroom door
  ]);
  wallLine('z', -1.3, -7.2, -2.4, []); // solid partition between Parents' room & Bell's room
  wallLine('z', 1.65, -7.2, -2.4, []); // solid partition between Bell's room & Mal's room

  // Glowing exit portal (South wall is z=3.8 with thickness T=.26 -> spans 3.67..3.93; keep stop collider just past threshold)
  const portal = new THREE.Group();
  portal.position.set(0, 0, 3.77);
  root.add(portal);
  put(portal, new THREE.PlaneGeometry(1.45, DOOR_H - .08), portalMat, 0, (DOOR_H - .08) / 2, 0);
  put(portal, new THREE.PlaneGeometry(3.0, 3.6), haloMat, 0, 1.2, .02);
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffffff, ...add, opacity: .32 }));
  reg(pf.material);
  pf.rotation.x = -Math.PI / 2;
  pf.position.set(0, .04, 2.7);
  root.add(pf);
  solid(-.95, 3.95, .95, 4.35);

  // Windows
  win(-2.6, 3.8, Math.PI, 1.0, .9, 1.25, true, offw);      // Living room south-west window
  win(2.7, 3.8, Math.PI, 1.05, .9, 1.25, true, sage);      // Dining south-east window
  win(-3.0, -7.2, 0, .95, .9, 1.25, true, quiltM);         // Jol & Mathie's north window
  win(0.18, -7.2, 0, .9, .9, 1.25, true, russet);          // Bell's north window
  win(3.15, -7.2, 0, .9, .9, 1.25, true, slateBlue);       // Mal's north window

  // ================================================================ SHARED LIVING ROOM, HEARTH & FARM MUDROOM (West / Southwest)
  (function hearthAndFarmMudroom() {
    const x0 = -4.47, dep = .92, cx = x0 + dep / 2, fz = .15;
    // Stone hearth jambs & chimney breast
    bx(root, stone, dep, H, .56, cx, H / 2, fz - .86);
    bx(root, stone, dep, H, .56, cx, H / 2, fz + .86);
    bx(root, stone, dep, H - 1.05, 1.16, cx, 1.05 + (H - 1.05) / 2, fz);

    // Protruding dressed stone blocks around firebox & tapered chimney hood
    for (let i = 0; i < 6; i++) {
      const yy = .18 + i * .36;
      const bw = .22 + (i % 2) * .05;
      bx(root, i % 2 ? stoneDark : stone, bw, .32, .22, x0 + dep + .02, yy, fz - .68);
      bx(root, i % 2 ? stone : stoneDark, bw, .32, .22, x0 + dep + .02, yy, fz + .68);
    }
    for (let j = 0; j < 5; j++) {
      bx(root, j % 2 ? stoneDark : stone, .24, .22, .3, x0 + dep + .03, 1.14, fz - .6 + j * .3);
    }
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

    // Swinging iron crane arm & cast-iron cooking cauldron + copper kettle
    bx(root, iron, .04, .75, .04, x0 + .16, .62, fz - .42);
    bx(root, iron, .035, .035, .56, x0 + .34, .96, fz - .18);
    cy(root, iron, .006, .006, .22, x0 + .44, .85, fz - .06, 5);
    cy(root, iron, .16, .13, .22, x0 + .44, .66, fz - .06, 12);
    put(root, gG('caulrim', () => new THREE.TorusGeometry(.16, .016, 6, 12)), iron, x0 + .44, .77, fz - .06).rotation.x = Math.PI / 2;
    cy(root, copper, .09, .11, .14, x0 + 1.15, .18, fz + .75, 10);
    cy(root, iron, .04, .04, .03, x0 + 1.15, .26, fz + .75, 8);

    // Hearth poker, tongs & ash shovel
    for (let i = 0; i < 3; i++) {
      const tz = fz + 1.18 + i * .12;
      cy(root, iron, .012, .012, .95, x0 + .95, .52, tz, 6);
      bx(root, iron, .06, .08, .02, x0 + .95, .14, tz);
    }

    // Mantel shelf props: dried herbs (Mathie), spice jars, family candle & carved harvest wheat sheaf
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      b.position.set(x0 + dep + .1, 1.42, fz - .75 + i * .34);
      root.add(b);
      cy(b, tan, .004, .004, .18, 0, .09, 0, 4);
      put(b, gG('herb', () => new THREE.ConeGeometry(.055, .2, 6)), i % 2 ? green : sage, 0, -.05, 0).rotation.x = Math.PI;
    }
    candle(root, x0 + dep + .08, 1.62, fz - .88);
    cy(root, clay2, .055, .07, .18, x0 + dep + .08, 1.71, fz + .52, 9);
    cy(root, glaze, .05, .06, .15, x0 + dep + .08, 1.695, fz + .72, 9);
    // Bundled dried golden wheat stalks tied with russet ribbon on mantel center
    cy(root, straw, .055, .075, .28, x0 + dep + .08, 1.76, fz + .05, 9);
    cy(root, russet, .058, .058, .025, x0 + dep + .08, 1.72, fz + .05, 9);
    flowerPot(root, x0 + dep + .08, 1.62, fz - .35, 0xd87844);

    solid(x0, fz - 1.14, x0 + dep, fz + 1.14);

    // Firewood stack tucked north of hearth (x: -4.45..-3.85, z: -1.65..-1.05)
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3 - r; c++) {
        cy(root, bark, .075, .075, .64, -4.3 + c * .16 + r * .08, .08 + r * .14, -1.35, 8).rotation.x = Math.PI / 2;
      }
    }
    solid(-4.47, -1.72, -3.82, -1.0);

    // Jol's Agricultural Gear & Family Mudroom Corner (Southwest: x -4.45..-2.2, z 1.85..3.65)
    // Tool rack against west wall (z = 2.55): pitchfork, scythe/hoe, spade, coiled rope & whetstone
    {
      const tr = grp(-4.24, 2.55, Math.PI / 2);
      for (const s of [-1, 1]) bx(tr, oak, .06, 1.25, .34, s * .42, .625, 0);
      bx(tr, wood, .92, .05, .36, 0, .04, 0);
      bx(tr, wood, .92, .05, .36, 0, 1.15, 0);
      bx(tr, woodL, .88, .04, .22, 0, .62, 0);

      // Pitchfork (3 iron tines)
      cy(tr, wood, .016, .018, 1.28, -.28, .68, .03, 7);
      bx(tr, iron, .16, .025, .02, -.28, 1.32, .03);
      for (const dx of [-.065, 0, .065]) bx(tr, iron, .016, .22, .016, -.28 + dx, 1.43, .03);

      // Heavy iron spade / shovel
      cy(tr, wood, .018, .02, 1.08, -.08, .72, .03, 7);
      bx(tr, steel, .18, .24, .018, -.08, .18, .03);

      // Long-handled hoe / field mattock
      cy(tr, wood, .016, .018, 1.18, .12, .66, .03, 7);
      bx(tr, iron, .16, .03, .12, .12, 1.24, .06);

      // Hand sickle & coiled hemp rope on lower shelf
      put(tr, gG('sickle', () => new THREE.TorusGeometry(.11, .012, 5, 10, Math.PI * 1.15)), steel, .3, .85, .04).rotation.z = .4;
      cy(tr, woodL, .014, .016, .14, .24, .74, .04, 6);
      put(tr, gG('rope', () => new THREE.TorusGeometry(.11, .026, 6, 12)), tan, -.2, .1, .02).rotation.x = Math.PI / 2;
      put(tr, gG('rope2', () => new THREE.TorusGeometry(.09, .024, 6, 12)), tan, -.2, .145, .02).rotation.x = Math.PI / 2;
      bx(tr, stoneDark, .18, .05, .08, .22, .09, .02); // whetstone block
      fc(tr, .92, .36);
    }

    // Burlap grain sacks & woven harvest baskets near mudroom
    sack(-3.75, 3.35, 1.0, .2);
    sack(-3.12, 3.42, .9, -.15);
    basket(-2.45, 3.32, .95, .3, 'veg');
    basket(-3.88, 1.85, .85, -.2, 'grain');

    // Family muddy boots lined up by the south-west wall / entrance (Jol's large work boots, Mathie's, Bell's, Mal's)
    const bootPair = (bx0, bz0, ry, sc, col) => {
      for (const side of [-1, 1]) {
        const b = grp(bx0 + Math.cos(ry) * side * .09 * sc, bz0 - Math.sin(ry) * side * .09 * sc, ry, S * sc);
        bx(b, col, .11, .11, .26, 0, .055, 0);
        bx(b, col, .095, .21, .11, 0, .14, -.07);
        bx(b, oakD, .115, .028, .27, 0, .014, 0);
      }
    };
    bootPair(-1.55, 3.48, Math.PI + .1, 1.08, leather);      // Jol's heavy mud-caked farm boots
    bootPair(-1.18, 3.52, Math.PI - .05, .92, leatherTan);  // Mathie's ankle boots
    bootPair(1.15, 3.52, Math.PI + .08, .82, russet);       // Bell's red-brown boots
    bootPair(1.48, 3.48, Math.PI - .12, .80, brown);        // Mal's boots

    // Entryway peg rail with Jol's straw sun-hat & heavy work cloak, plus Mathie's woven shawl
    pegRail(1.95, 3.67, Math.PI, 1.45, g => {
      // Jol's wide-brimmed straw field hat
      cy(g, straw, .1, .12, .09, -.48, 1.82, .2, 10);
      cy(g, straw, .24, .24, .016, -.48, 1.78, .2, 12);
      // Jol's heavy canvas work coat
      bx(g, brown, .44, .95, .05, -.02, 1.32, .14);
      bx(g, leather, .46, .06, .055, -.02, 1.56, .15);
      // Mathie's sage-green shawl & woven market satchel
      bx(g, sage, .38, .82, .04, .46, 1.38, .14);
      bx(g, leatherTan, .24, .22, .07, .48, 1.25, .17);
    });
  })();

  // ================================================================ PRACTICAL KITCHEN & FAMILY DINING AREA (East / Southeast)
  // Cozy hearthside rug & family dining table for four (Jol, Mathie, Bell & Mal)
  rug(1.25, .65, 2.9, 2.5, rugM);
  table(1.25, .65, 0, .98, 1.55);
  chair(.3, .2, Math.PI / 2 + .05);     // Jol's sturdy armchair at west side
  chair(.3, 1.1, Math.PI / 2 - .04);    // Mathie's chair beside Jol
  bench(2.2, .65, -Math.PI / 2, 1.35);  // Shared bench for Bell & Mal on east side

  // Family meal & tableware for four on the dining table
  {
    const t = new THREE.Group();
    t.position.set(1.25, .74 * S + .03, .65);
    root.add(t);
    for (const [px, pz] of [[-.24, -.42], [-.24, .42], [.24, -.36], [.24, .36]]) {
      cy(t, cream, .11, .095, .016, px, .008, pz, 12);
      cy(t, clay2, .07, .048, .042, px, .032, pz, 10);
    }
    for (const [cx, cz] of [[-.14, -.58], [-.14, .24], [.14, -.52], [.14, .2]]) {
      cy(t, glaze, .038, .034, .08, cx, .04, cz, 9);
    }
    // Cutting board with fresh loaf of bread, wedge of farm cheese & apples
    cy(t, woodL, .17, .15, .02, 0, .01, 0, 12);
    put(t, gsph(.095, 9, 7), tan, -.03, .045, -.04, 1.35, .6, .85);
    bx(t, mat(0xd8b458, .75), .08, .045, .07, .06, .04, .05, .3);
    put(t, gsph(.036, 7, 6), russet, .05, .046, -.08);
    put(t, gsph(.034, 7, 6), sage, -.07, .044, .07);
    cy(t, clay, .055, .07, .19, .14, .095, -.02, 10);
    cy(t, iron, .055, .065, .02, -.02, .01, .52, 8);
    candle(t, -.02, .02, .52, 1.05);
  }

  // Practical Kitchen Prep Counter along east wall (z = 1.45)
  {
    const cg = grp(4.12, 1.45, -Math.PI / 2);
    bx(cg, wood, 1.65, .76, .56, 0, .38, 0);
    bx(cg, oak, 1.72, .06, .6, 0, .79, 0);
    for (const s of [-1, 1]) {
      bx(cg, woodL, .74, .62, .03, s * .4, .38, .29);
      put(cg, gsph(.022, 6, 5), iron, s * .08, .42, .32);
    }
    const topY = .82 * S;
    const ct = new THREE.Group();
    ct.position.set(4.12, topY, 1.45);
    root.add(ct);
    // Butcher block, cleaver/knife, kneading dough, bowl of root vegetables & milk jug
    bx(ct, woodL, .36, .026, .5, .02, .013, -.25);
    bx(ct, steel, .028, .006, .22, .06, .028, -.14, .35);
    bx(ct, oakD, .02, .016, .1, .11, .03, -.04, .35);
    put(ct, gsph(.11, 9, 7), cream, -.04, .06, -.34, 1.25, .6, .95); // risen bread dough
    cy(ct, clay2, .13, .085, .11, .02, .055, .28, 10);
    for (const [px, pz, c] of [[.02, .28, 0xb85a28], [.06, .31, 0x6b8434], [-.03, .26, 0xc9963a], [.01, .33, 0x9c3f28]]) {
      put(ct, gsph(.042, 7, 6), mat(c, .65), px, .115, pz);
    }
    cy(ct, glaze, .065, .078, .2, -.08, .1, .58, 9);
    // Copper mixing bowl
    cy(ct, copper, .11, .07, .09, .05, .045, .8, 10);
    fc(cg, 1.65, .56);
  }

  // Wall-mounted kitchen utensil rack & spice/preserve shelf above prep counter
  {
    const ur = new THREE.Group();
    ur.position.set(4.44, 1.62, 1.45);
    ur.rotation.y = -Math.PI / 2;
    root.add(ur);
    bx(ur, oak, 1.55, .045, .2, 0, .3, .1);
    for (const s of [-1, 1]) bx(ur, iron, .03, .18, .18, s * .64, .21, .09);
    cy(ur, clay, .05, .06, .13, -.5, .385, .1, 8);
    cy(ur, clay2, .048, .058, .12, -.3, .38, .1, 8);
    cy(ur, glaze, .052, .052, .11, -.1, .375, .1, 8);
    cy(ur, terracotta, .048, .055, .12, .12, .38, .1, 8);
    cy(ur, brass, .045, .05, .1, .45, .37, .1, 8);
    // Hanging iron skillet, copper ladle & wooden spoons
    bx(ur, iron, 1.48, .03, .025, 0, 0, .06);
    cy(ur, iron, .13, .115, .035, -.46, -.28, .07, 12).rotation.x = Math.PI / 2;
    bx(ur, iron, .025, .22, .015, -.46, -.11, .07);
    cy(ur, copper, .048, .036, .03, -.08, -.24, .07, 8);
    bx(ur, iron, .016, .24, .012, -.08, -.12, .07);
    cy(ur, woodL, .042, .042, .015, .32, -.22, .07, 8).rotation.x = Math.PI / 2;
    bx(ur, woodL, .018, .22, .012, .32, -.11, .07);
  }

  // Mathie's Tall Kitchen Pantry Hutch & Larder (Northeast of Living Room: x = 4.18, z = -0.95)
  {
    const g = grp(4.18, -.95, -Math.PI / 2), w = 1.35;
    bx(g, wood, w, .84, .46, 0, .42, 0);
    bx(g, oak, w + .04, .05, .5, 0, .86, 0);
    for (const s of [-1, 1]) {
      bx(g, woodL, w / 2 - .05, .7, .03, s * w / 4, .43, .24);
      bx(g, iron, .14, .035, .035, s * (w / 2 - .12), .64, .245);
      bx(g, iron, .14, .035, .035, s * (w / 2 - .12), .22, .245);
      put(g, gsph(.024, 6, 5), iron, s * .06, .46, .27);
      bx(g, oak, .05, .92, .32, s * (w / 2 - .03), 1.34, -.07);
    }
    bx(g, oakD, w - .08, .92, .03, 0, 1.34, -.22);
    for (const y of [.9, 1.3, 1.76]) {
      bx(g, wood, w, .04, .32, 0, y, -.07);
      if (y < 1.7) {
        for (let x2 = -w / 2 + .13; x2 < w / 2 - .2; x2 += .24) {
          if (rng() < .35) {
            const p = put(g, gcyl(.1, .1, .02, 14), cream, x2 + .1, y + .13, -.17);
            p.rotation.x = Math.PI / 2 - .12;
          } else {
            potItem(g, x2, y + .02);
          }
        }
      }
    }
    // Neatly folded checkered linens & copper pitcher on top shelf (Mathie's household order)
    for (let i = 0; i < 3; i++) bx(g, i % 2 ? sage : offw, .34, .055, .24, -.32, 1.81 + i * .06, -.07);
    cy(g, copper, .07, .085, .15, .3, 1.85, -.07, 9);
    fc(g, w, .46);
  }

  // Barrel of salted provisions & basket of fresh-picked produce beside pantry
  {
    const br = grp(3.98, -1.98, 0);
    cy(br, wood, .25, .22, .64, 0, .32, 0, 12);
    cy(br, oakD, .22, .22, .02, 0, .63, 0, 12);
    for (const yy of [.12, .32, .52]) {
      put(br, gG('bhoop', () => new THREE.TorusGeometry(.245, .013, 5, 12)), iron, 0, yy, 0).rotation.x = Math.PI / 2;
    }
    fc(br, .52, .52);
  }

  // ================================================================ PARENTS' BEDROOM — JOL & MATHIE (Northwest: x -4.6..-1.3, z -7.2..-2.4)
  rug(-2.45, -4.9, 1.5, 2.2, matM);
  {
    // Double farmhouse bed with Mathie's handmade patchwork quilt & two pillows
    const g = grp(-3.45, -5.65, 0), W = 1.55, D = 2.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, oak, .085, .42, .085, sx * (W / 2 + .02), .21, sz * (D / 2 - .04));
      put(g, gsph(.045, 7, 6), brass, sx * (W / 2 + .02), .44, sz * (D / 2 - .04));
    }
    bx(g, wood, .07, .2, D, -W / 2 - .02, .33, 0);
    bx(g, wood, .07, .2, D, W / 2 + .02, .33, 0);
    bx(g, oak, W + .12, .98, .07, 0, .66, -D / 2 + .02);
    bx(g, woodL, W - .08, .52, .08, 0, .68, -D / 2 + .02);
    bx(g, oak, W + .12, .48, .06, 0, .47, D / 2 - .03);
    bx(g, tan, W - .06, .16, D - .1, 0, .43, 0);
    bx(g, white, W - .04, .07, D - .12, 0, .53, .02);
    bx(g, quiltM, W - .01, .068, D * .58, 0, .592, .34); // Mathie's colorful patchwork quilt
    bx(g, cream, W - .06, .09, .14, 0, .61, .04);
    bx(g, cream, .58, .12, .36, -.36, .65, -D / 2 + .32, .04);
    bx(g, cream, .58, .12, .36, .36, .65, -D / 2 + .32, -.04);
    fc(g, W + .18, D + .1);
  }
  {
    // Nightstand with candle, Mathie's sewing basket & ledger book
    const g = grp(-1.82, -6.78, 0);
    bx(g, wood, .48, .05, .42, 0, .54, 0);
    bx(g, oak, .42, .48, .38, 0, .27, 0);
    bx(g, woodL, .34, .14, .03, 0, .39, .2);
    put(g, gsph(.018, 5, 4), brass, 0, .39, .23);
    candle(g, -.12, .565, -.02, 1.05);
    // Household account ledger & inkwell (Mathie keeps the household organized)
    bx(g, russet, .18, .04, .14, .08, .585, -.06, .12);
    bx(g, cream, .165, .028, .13, .08, .585, -.06, .12);
    cy(g, glaze, .032, .038, .055, .12, .592, .1, 8);
    fc(g, .48, .42, false);
    addLight(-1.82, 1.25, -6.65, 0xffbe70, 7, 6, .08);
  }
  // Mathie's woven sewing & mending basket next to the bed
  basket(-1.75, -5.95, .82, .2, 'wool');

  {
    // Foot-of-bed cedar chest with Jol's Sunday tunic & Mathie's folded apron
    const g = chest(-3.45, -3.85, 0, 1.25, .5, .52);
    bx(g, offw, .42, .06, .3, -.28, .57, 0);
    bx(g, sage, .4, .065, .28, -.28, .63, 0).rotation.y = .05;
    bx(g, leatherTan, .38, .05, .28, .26, .565, 0);
  }
  pegRail(-1.43, -4.9, -Math.PI / 2, 1.35, g => {
    bx(g, sage, .42, .94, .045, -.42, 1.35, .14);      // Mathie's linen dress
    bx(g, brown, .46, .98, .05, .08, 1.32, .14);       // Jol's clean vest
    bx(g, leather, .05, .48, .02, .48, 1.6, .14);      // Jol's leather work belt
  });

  // ================================================================ BELL'S BEDROOM (North-Center: x -1.3..1.65, z -7.2..-2.4)
  // Warm, spirited & creative room for Bell (brown-skinned girl with red hair)
  rug(.18, -4.95, 1.45, 2.1, rugM);
  {
    const g = grp(-.48, -5.7, 0), W = 1.22, D = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bx(g, wood, .08, .36, .08, sx * (W / 2 + .02), .18, sz * (D / 2 - .04));
      put(g, gsph(.04, 7, 6), woodL, sx * (W / 2 + .02), .38, sz * (D / 2 - .04));
    }
    bx(g, woodL, .07, .19, D, -W / 2 - .02, .32, 0);
    bx(g, woodL, .07, .19, D, W / 2 + .02, .32, 0);
    bx(g, wood, W + .1, .88, .07, 0, .61, -D / 2 + .02);
    bx(g, wood, W + .1, .44, .06, 0, .45, D / 2 - .03);
    bx(g, tan, W - .06, .15, D - .1, 0, .41, 0);
    bx(g, white, W - .04, .065, D - .12, 0, .51, .02);
    bx(g, russet, W - .02, .062, D * .56, 0, .572, .34);     // Bell's warm russet-red blanket
    bx(g, terracotta, W - .04, .025, .28, 0, .605, .15);    // Decorative woven border stripe
    bx(g, cream, W - .06, .085, .13, 0, .59, .05);
    bx(g, cream, .6, .11, .36, 0, .63, -D / 2 + .3, .06);
    // Stuffed cloth rabbit tucked beside Bell's pillow
    put(g, gsph(.065, 7, 6), offw, -.24, .64, -D / 2 + .52);
    put(g, gsph(.048, 7, 6), offw, -.24, .72, -D / 2 + .50);
    bx(g, offw, .018, .08, .014, -.26, .79, -D / 2 + .50, .15);
    bx(g, offw, .018, .08, .014, -.22, .79, -D / 2 + .50, -.15);
    fc(g, W + .16, D + .1);
  }
  {
    // Bell's bedside table & small art/nature desk with pressed flowers, sketchbook & clay pots
    const g = grp(.95, -6.72, 0);
    bx(g, woodL, .62, .05, .44, 0, .54, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, wood, .05, .52, .05, sx * .26, .26, sz * .17);
    candle(g, -.2, .565, -.08, .95);
    flowerPot(g, .2, .565, -.08, 0xe06d44);
    // Open sketchbook & charcoal/colored chalk sticks
    bx(g, cream, .22, .018, .16, -.02, .574, .06, -.12);
    bx(g, russet, .23, .012, .17, -.02, .568, .06, -.12);
    cy(g, terracotta, .008, .008, .08, .14, .573, .09, 6).rotation.z = Math.PI / 2;
    cy(g, sage, .008, .008, .08, .15, .573, .12, 6).rotation.set(0, .4, Math.PI / 2);
    fc(g, .62, .44, false);
    addLight(.95, 1.25, -6.58, 0xffbe70, 6.2, 5.5, .08);
  }
  {
    // Bell's painted keepsake chest with woven flower crown & hair ribbons
    const g = chest(-.48, -3.95, 0, .95, .44, .44);
    put(g, gG('fcrown', () => new THREE.TorusGeometry(.11, .022, 6, 12)), sage, -.18, .505, 0).rotation.x = Math.PI / 2;
    for (const [dx, dz, c] of [[.11, 0, 0xd85c3c], [-.11, 0, 0xe8b848], [0, .11, 0x9c4632], [0, -.11, 0xd87844]]) {
      put(g, gsph(.026, 6, 5), mat(c, .6), -.18 + dx, .525, dz);
    }
    bx(g, russet, .32, .05, .24, .2, .485, 0).rotation.y = -.08;
  }
  // Wall shelf in Bell's room with wildflower garland, painted wooden bird & collected river pebbles
  {
    const g = new THREE.Group();
    g.position.set(1.52, 1.52, -4.8);
    g.rotation.y = -Math.PI / 2;
    root.add(g);
    bx(g, woodL, 1.05, .04, .2, 0, 0, 0);
    for (const s of [-1, 1]) bx(g, wood, .035, .16, .18, s * .4, -.09, -.01);
    flowerPot(g, -.32, .02, 0, 0xd98a3c);
    // Painted wooden songbird figurine
    put(g, gsph(.045, 7, 6), terracotta, .02, .065, .01, 1.3, .9, .9);
    put(g, gsph(.03, 6, 5), terracotta, .065, .095, .01);
    // Stack of storybooks
    bx(g, russet, .18, .035, .14, .32, .038, 0);
    bx(g, sage, .17, .035, .13, .32, .073, 0).rotation.y = .14;
  }

  // ================================================================ MAL'S BEDROOM (Northeast: x 1.65..4.6, z -7.2..-2.4)
  // Distinctly outdoorsy, practical & tinker-minded room for Mal (white-skinned boy with white hair)
  rug(2.72, -4.95, 1.45, 2.1, matM);
  {
    const g = grp(3.65, -5.7, 0), W = 1.22, D = 2.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .08, .36, .08, sx * (W / 2 + .02), .18, sz * (D / 2 - .04));
    bx(g, wood, .07, .19, D, -W / 2 - .02, .32, 0);
    bx(g, wood, .07, .19, D, W / 2 + .02, .32, 0);
    bx(g, oak, W + .1, .88, .07, 0, .61, -D / 2 + .02);
    bx(g, oak, W + .1, .44, .06, 0, .45, D / 2 - .03);
    bx(g, tan, W - .06, .15, D - .1, 0, .41, 0);
    bx(g, white, W - .04, .065, D - .12, 0, .51, .02);
    bx(g, slateBlue, W - .02, .062, D * .56, 0, .572, .34);   // Mal's slate-blue & forest-green bedding
    bx(g, green, W - .04, .025, .28, 0, .605, .15);
    bx(g, cream, W - .06, .085, .13, 0, .59, .05);
    bx(g, cream, .6, .11, .36, 0, .63, -D / 2 + .3, -.06);
    fc(g, W + .16, D + .1);
  }
  {
    // Mal's whittling & tinkering table with carved wooden animals, whittling knife & lantern
    const g = grp(2.22, -6.72, 0);
    bx(g, oak, .64, .05, .44, 0, .54, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, oak, .05, .52, .05, sx * .27, .26, sz * .17);
    candle(g, .2, .565, -.08, .95);
    // Hand-whittled wooden horse & pine-cone / acorn collection
    bx(g, woodL, .055, .055, .12, -.12, .615, .03, .3);
    bx(g, woodL, .032, .065, .038, -.1, .66, .075, .3);
    for (const sx of [-.016, .016]) for (const sz of [-.038, .038]) bx(g, wood, .012, .042, .012, -.12 + sx, .585, .03 + sz);
    // Small whittling knife & block of pine wood
    bx(g, woodL, .09, .045, .06, .06, .588, .06, -.2);
    bx(g, steel, .018, .005, .09, .14, .572, -.02, .45);
    bx(g, wood, .02, .015, .07, .17, .575, .04, .45);
    fc(g, .64, .44, false);
    addLight(2.22, 1.25, -6.58, 0xffbe70, 6.2, 5.5, .08);
  }
  {
    // Mal's storage chest with coiled fishing line, slingshot & folded green wool cloak
    const g = chest(3.65, -3.95, 0, .98, .45, .46);
    bx(g, green, .36, .06, .26, .2, .51, 0).rotation.y = -.06;
    // Wooden Y-slingshot & small river-stone pouch
    bx(g, wood, .018, .018, .12, -.22, .49, .04);
    bx(g, wood, .016, .018, .08, -.25, .49, -.03, .35);
    bx(g, wood, .016, .018, .08, -.19, .49, -.03, -.35);
    put(g, gsph(.042, 7, 5), leatherTan, -.05, .5, .05);
  }
  // Wall shelf & peg rack in Mal's room: wooden practice bow, quiver, fishing rod & field map
  {
    const g = new THREE.Group();
    g.position.set(1.78, 1.52, -4.8);
    g.rotation.y = Math.PI / 2;
    root.add(g);
    bx(g, oak, 1.1, .04, .2, 0, 0, 0);
    for (const s of [-1, 1]) bx(g, oak, .035, .16, .18, s * .42, -.09, -.01);
    // Miniature carved wooden boat & river stone
    bx(g, woodL, .22, .045, .08, -.28, .042, .01, .1);
    cy(g, offw, .005, .005, .16, -.28, .13, .01, 5);
    bx(g, cream, .09, .1, .005, -.28, .14, .015);
    put(g, gsph(.04, 7, 6), stoneDark, .04, .055, .01, 1.2, .75, 1.0);
    // Rolled parchment map of the village fields
    cy(g, cream, .025, .025, .24, .32, .045, .01, 8).rotation.z = Math.PI / 2;
    // Leaning bamboo/ash fishing pole & small practice bow against the west wall of Mal's room
    const fp = cy(root, woodL, .01, .016, 1.75, 1.85, .88, -3.55, 6);
    fp.rotation.z = -.12;
    const bow = put(root, gG('mbow', () => new THREE.TorusGeometry(.48, .014, 5, 12, Math.PI * .95)), wood, 1.84, .82, -3.85);
    bow.rotation.set(0, Math.PI / 2, Math.PI * .03);
  }

  // Main room warm hearth & dining lights + ambient hemisphere
  addLight(-3.4, .95, .15, 0xff8b3d, 25, 11.5, .14);
  addLight(1.4, 1.85, .75, 0xffd9a0, 10, 8.5, .04);
  const amb = new THREE.HemisphereLight(0xffe6c0, 0x3b2c20, .54);
  root.add(amb);

  // ---------------------------------------------------------------- runtime (matches HouseA, HouseB & HouseC API)
  const spawnLocal = new THREE.Vector3(0, 0, 1.8), exitLocal = new THREE.Vector3(0, 0, 3.2);
  const toLocal = p => new THREE.Vector3((p.x - origin.x) / SC, (p.y - origin.y) / SC, (p.z - origin.z) / SC);

  function setDayTime(t) {
    const day = Math.max(0, Math.sin(t * Math.PI * 2 - Math.PI / 2));
    winMat.color.setRGB(.05 + day * .78, .07 + day * .8, .14 + day * .8);
    patchMat.opacity = .04 + day * .22;
    amb.intensity = .26 + day * .32;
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
    [texPlank, texPlaster, texStone, texRug, texQuilt, texMat, texGlow, texAO].forEach(t => t.dispose());
    colliders.length = doors.length = lights.length = flames.length = candleFlames.length = 0;
  }

  return {
    id: 'house_d',
    group: root,
    origin,
    floorY: origin.y,
    ceilingHeight: H * SC,
    scale: SC,
    rooms: ROOMS,
    doors,
    bounds: new THREE.Box3(
      new THREE.Vector3(-4.6, 0, -7.2).multiplyScalar(SC).add(origin),
      new THREE.Vector3(4.6, H, 4.35).multiplyScalar(SC).add(origin)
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

export default initHouseD;
