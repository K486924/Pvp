/* ======================================================================
   PIXEL BLADE – PHYSICS LAYER  (stagger • fall • lie • get back up)
   ----------------------------------------------------------------------
   Paste this AFTER buildWarriorRig / updateWarriorRig / buildClassRig /
   updateClassRig. No libraries needed. Works on Warrior, Mage, Archer,
   Necromancer (cape + robes get physics too).

   HOW IT WORKS
   - Balance = inverted pendulum. A hit gives the centre of mass a push.
     Small push  -> lean + recover.
     Medium push -> 1-3 recovery steps (legs actually step, arms flail,
                    chest/head whip, cape/robes lag behind).
     Big push or can't catch itself -> falls, bounces, lies, then
     plays a get-up (different for face-up and face-down).
   - It is applied ON TOP of your existing animation, so your atk/walk/
     run code is untouched.

   USE IT
     physHit(ch, pushWorldX, pushWorldZ, force)
        pushWorldX/Z = direction the victim is pushed (away from attacker)
        force: ~1.3 flinch | ~3 stagger | >=5.5 knockdown
     physKnock(ch, wx, wz, force, {noGetup:true})   // death / permanent
     physGetUp(ch)                                   // revive a lying char
     physReset(ch)                                   // respawn
     physTakeSlide(ch,out)   // optional: knock-back as real movement
   Read-only flags for your game logic:
     ch.phys.busy        true while falling / lying / getting up
                         (block movement + attacks while true)
     ch.phys.state       'idle'|'stagger'|'fall'|'down'|'getup'
   Also automatic: if your game already plays anim 'hit' / 'stagger' /
   'death', physics kicks in by itself (push direction = behind him).
   ====================================================================== */

const PHYS = {
  g: 9.8, H: 1.0,        // gravity, centre-of-mass height (m)
  footR: .2,             // capture distance that forces a recovery step
  reach: .85,            // longest possible recovery step, beyond = fall
  ankle: .07,            // free balance zone
  stepT: .2, maxSteps: 3,
  impulse: .42,          // force -> metres/second
  knockdown: 5.5,        // force that goes straight to the floor
  downTime: 1.1,         // seconds lying before getting up
  floorAng: 1.5,         // radians, "lying flat"
  bounce: .25,
  returnRate: 6          // how fast the visual slide eases back to 0
};

const _pq = new THREE.Quaternion(), _pax = new THREE.Vector3(),
      _pv = new THREE.Vector3(), _pm = new THREE.Matrix4();
const _clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const _sm = u => { u = _clamp(u, 0, 1); return u * u * (3 - 2 * u); };

/* ---------- secondary-motion springs (pitch = [0], roll = [1]) ---------- */
const SPR = {
  spine: { k: 90, c: 9,   ix: 1.0, iz: .8,  gx: .5, gz: .4 },
  chest: { k: 70, c: 7,   ix: 1.4, iz: 1.0, gx: .7, gz: .5 },
  head:  { k: 45, c: 4.5, ix: 1.5, iz: 1.0, gx: 1.0, gz: .7 },
  uaL:   { k: 25, c: 2.6, ix: -.6, iz: .8,  gx: 0, gz: 0, abs: 1 },
  uaR:   { k: 25, c: 2.6, ix: -.6, iz: -.8, gx: 0, gz: 0, abs: 1 },
  cape:  { k: 30, c: 3.5, ix: 1.0, iz: 0,   gx: .9, gz: 0 },
  robeF: { k: 40, c: 4,   ix: .8,  iz: 0,   gx: .7, gz: 0 },
  robeB: { k: 40, c: 4,   ix: .8,  iz: 0,   gx: .7, gz: 0 }
};

/* ---------- lying poses + get-up keyframes ---------- */
const LIE = {
  supine: { hips: [0, 0, 0], spine: [-.05, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [-.15, 0, 0],
    uaL: [-.25, 0, .8], uaR: [-.25, 0, -.8], faL: [-.2, 0, 0], faR: [-.2, 0, 0],
    thL: [-.05, 0, .22], thR: [-.05, 0, -.22], shnL: [.1, 0, 0], shnR: [.1, 0, 0] },
  prone: { hips: [0, 0, 0], chest: [-.15, 0, 0], head: [-.55, 0, 0],
    uaL: [-2.5, 0, .45], uaR: [-2.5, 0, -.45], faL: [-.3, 0, 0], faR: [-.3, 0, 0],
    thL: [.15, 0, .15], thR: [.2, 0, -.15], shnL: [.35, 0, 0], shnR: [.25, 0, 0] }
};
/* [time, rootAngle, pose]  pose null = lying pose, {} = standing base */
const GU = {
  supine: { T: 1.5, k: [
    [0,    1.5,  null],
    [.30,  1.5,  { thL: [-1.5, 0, .25], thR: [-1.5, 0, -.25], shnL: [1.9, 0, 0], shnR: [1.9, 0, 0], uaL: [-.7, 0, .9], uaR: [-.7, 0, -.9], chest: [.2, 0, 0], head: [.15, 0, 0] }],
    [.65,  .85,  { hips: [.35, 0, 0], spine: [.5, 0, 0], chest: [.45, 0, 0], head: [.1, 0, 0], thL: [-1.5, 0, .2], thR: [-1.5, 0, -.2], shnL: [1.9, 0, 0], shnR: [1.9, 0, 0], uaL: [-1.1, 0, .5], uaR: [-1.1, 0, -.5], faL: [-.4, 0, 0], faR: [-.4, 0, 0] }],
    [.98,  .3,   { hips: [.55, 0, 0], spine: [.35, 0, 0], chest: [.4, 0, 0], thL: [-1.25, 0, .1], thR: [-1.25, 0, -.1], shnL: [1.6, 0, 0], shnR: [1.6, 0, 0], uaL: [-.9, 0, .3], uaR: [-.9, 0, -.3] }],
    [1.3,  .05,  { hips: [.2, 0, 0], spine: [.15, 0, 0], chest: [.15, 0, 0], thL: [-.5, 0, .05], thR: [-.35, 0, -.05], shnL: [.6, 0, 0], shnR: [.5, 0, 0] }],
    [1.5,  0,    {}]
  ] },
  prone: { T: 1.6, k: [
    [0,    1.5,  null],
    [.30,  1.3,  { chest: [-.4, 0, 0], head: [-.5, 0, 0], uaL: [-1.3, 0, .5], uaR: [-1.3, 0, -.5], faL: [-.2, 0, 0], faR: [-.2, 0, 0], thL: [.1, 0, .15], thR: [.15, 0, -.15] }],
    [.62,  .95,  { hips: [.6, 0, 0], spine: [.3, 0, 0], chest: [.2, 0, 0], thL: [-1.3, 0, .2], thR: [-.9, 0, -.2], shnL: [1.9, 0, 0], shnR: [1.7, 0, 0], uaL: [-1.0, 0, .4], uaR: [-1.0, 0, -.4] }],
    [.95,  .35,  { hips: [.5, 0, 0], spine: [.3, 0, 0], chest: [.45, 0, 0], thL: [-1.2, 0, .1], shnL: [1.4, 0, 0], thR: [.2, 0, -.1], shnR: [.8, 0, 0], uaL: [-.9, 0, .3], uaR: [-.9, 0, -.3] }],
    [1.3,  .05,  { hips: [.2, 0, 0], spine: [.15, 0, 0], chest: [.15, 0, 0], thL: [-.5, 0, .05], thR: [-.35, 0, -.05], shnL: [.6, 0, 0], shnR: [.5, 0, 0] }],
    [1.6,  0,    {}]
  ] }
};

/* body radii used to keep the body on the floor */
const _RAD = { hips: .13, spine: .14, chest: .16, head: .15, clavL: .1, clavR: .1,
  uaL: .06, uaR: .06, faL: .05, faR: .05, haL: .06, haR: .06,
  thL: .09, thR: .09, shnL: .065, shnR: .065, ftL: .05, ftR: .05 };

/* ======================= PURE PHYSICS (no THREE) ======================= */

/* Balance: linear inverted pendulum with ankle strategy + recovery steps.
   returns 'fall' | 'settled' | null.  Axes: [0]=side(+x), [1]=forward(+z) */
function physBalance(ph, dt) {
  const W2 = PHYS.g / PHYS.H, w = Math.sqrt(W2);
  if (ph.stepT > 0) {
    ph.stepT = Math.max(0, ph.stepT - dt);
    const u = _sm(1 - ph.stepT / PHYS.stepT);
    ph.p[0] = ph.ps[0] + (ph.pe[0] - ph.ps[0]) * u;
    ph.p[1] = ph.ps[1] + (ph.pe[1] - ph.ps[1]) * u;
  }
  for (let i = 0; i < 2; i++) {
    const c = ph.x[i] - ph.p[i], cc = _clamp(c, -PHYS.ankle, PHYS.ankle);
    const D = Math.abs(c) < PHYS.ankle * 1.2 ? 7 : 1.2;
    const a = W2 * (c - cc) - 40 * cc - D * ph.v[i];
    ph.acc[i] = a; ph.v[i] += a * dt; ph.x[i] += ph.v[i] * dt;
  }
  const xi0 = ph.x[0] - ph.p[0] + ph.v[0] / w, xi1 = ph.x[1] - ph.p[1] + ph.v[1] / w;
  const xl = Math.hypot(xi0, xi1) || 1e-6;
  ph.xiDir[0] = xi0 / xl; ph.xiDir[1] = xi1 / xl;
  if (ph.stepT <= 0 && xl > PHYS.footR) {
    if (xl > PHYS.reach || ph.stepN >= PHYS.maxSteps) return 'fall';
    ph.ps = [ph.p[0], ph.p[1]];
    ph.pe = [ph.p[0] + xi0 * .7, ph.p[1] + xi1 * .7];   // undershoot -> stumbling, multi-step recovery
    ph.stepT = PHYS.stepT; ph.stepN++; ph.stepLeg ^= 1;
    ph.stepDir = [xi0 / xl, xi1 / xl]; ph.stepLen = xl;
  }
  if (ph.stepT <= 0 && xl < .06 && Math.hypot(ph.v[0], ph.v[1]) < .15 && ph.t > .3) return 'settled';
  return null;
}

/* Fall: rigid pendulum about the feet, bounce on the floor, settle. true = landed */
function physFallStep(ph, dt) {
  const ww = PHYS.g / (PHYS.H * .9);
  ph.w += (ww * Math.sin(ph.phi) - .4 * ph.w) * dt;
  ph.phi += ph.w * dt;
  const f = Math.exp(-3 * dt);
  ph.p[0] += ph.sv[0] * dt; ph.p[1] += ph.sv[1] * dt; ph.sv[0] *= f; ph.sv[1] *= f;
  if (ph.phi >= PHYS.floorAng) {
    ph.phi = PHYS.floorAng;
    if (ph.w > 1.2 && !ph.bounced) { ph.w = -ph.w * PHYS.bounce; ph.bounced = 1; }
    else { ph.w = 0; return true; }
  }
  return ph.t > 2.5;
}

/* Get-up keyframes -> {pose, phi, done} */
function physPose(ch, partial) { return Object.assign({}, ch.rig.base, partial); }
function physGetupPose(ch, ph) {
  const g = GU[ph.supine ? 'supine' : 'prone'], k = g.k, t = Math.min(ph.t, g.T);
  const lie = ph.supine ? LIE.supine : LIE.prone;
  let j = 0; while (j < k.length - 2 && t > k[j + 1][0]) j++;
  const a = k[j], b = k[j + 1], u = _sm((t - a[0]) / ((b[0] - a[0]) || 1));
  const pa = physPose(ch, a[2] || lie), pb = physPose(ch, b[2] || lie), out = {};
  for (const key of ch.rig.keys) {
    const x = pa[key], y = pb[key];
    out[key] = [x[0] + (y[0] - x[0]) * u, x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u];
  }
  return { pose: out, phi: a[1] + (b[1] - a[1]) * u, done: ph.t >= g.T };
}

/* ============================ STATE + API ============================ */
function physGet(ch) {
  if (ch.phys) return ch.phys;
  const sp = {}; for (const n in SPR) sp[n] = { a: [0, 0], w: [0, 0] };
  return ch.phys = {
    state: 'idle', t: 0, busy: false,
    x: [0, 0], v: [0, 0], p: [0, 0], acc: [0, 0], ps: [0, 0], pe: [0, 0],
    stepT: 0, stepN: 0, stepLeg: 0, stepDir: [0, 1], stepLen: 0, xiDir: [0, -1],
    phi: 0, w: 0, d: [0, -1], sv: [0, 0], bounced: 0, noGetup: false, supine: true,
    hitDir: [0, -1], hitAt: -1e9, useSlide: false, lastAn: null, pose: {}, entered: false,
    exit: 0, snap: 0, sp
  };
}

function physKick(ph, lx, lz, force) {
  for (const n in SPR) {
    const c = SPR[n], s = ph.sp[n];
    if (c.abs) { s.w[0] += c.ix * force; s.w[1] += c.iz * force; }
    else { s.w[0] += lz * force * c.ix; s.w[1] += -lx * force * c.iz; }
  }
}

/* local-space push (x = side, z = forward). */
function physImpulse(ch, lx, lz, force, opt) {
  const ph = physGet(ch); opt = opt || {};
  if (ph.busy) return;
  const l = Math.hypot(lx, lz) || 1; lx /= l; lz /= l;
  ph.hitDir = [lx, lz];
  physKick(ph, lx, lz, force);
  if (force >= PHYS.knockdown || opt.noGetup) { physFall(ch, lx, lz, force, opt); return; }
  if (ph.state === 'idle') { ph.state = 'stagger'; ph.t = 0; ph.stepN = 0; ph.x = [ph.p[0], ph.p[1]]; ph.v = [0, 0]; }
  ph.v[0] += lx * force * PHYS.impulse; ph.v[1] += lz * force * PHYS.impulse;
}

function physFall(ch, lx, lz, force, opt) {
  const ph = physGet(ch);
  const c0 = ph.x[0] - ph.p[0], c1 = ph.x[1] - ph.p[1];
  const vd = Math.max(0, ph.v[0] * lx + ph.v[1] * lz) + (force || 0) * PHYS.impulse;
  ph.state = 'fall'; ph.t = 0; ph.busy = true; ph.d = [lx, lz]; ph.bounced = 0;
  ph.noGetup = !!(opt && opt.noGetup);
  ph.phi = Math.max(.12, Math.atan(Math.hypot(c0, c1) / PHYS.H));
  ph.w = vd / PHYS.H + .8;
  ph.sv = [lx * vd * .5, lz * vd * .5];
  ph.supine = lz < .35;           // fell backwards/sideways = face up
  ph.v = [0, 0]; ph.stepT = 0;
}

/* world-space push direction (away from attacker) */
function physHit(ch, wx, wz, force) {
  const ph = physGet(ch), y = ch.group.rotation.y, c = Math.cos(y), s = Math.sin(y);
  ph.hitAt = performance.now();
  physImpulse(ch, wx * c - wz * s, wx * s + wz * c, force);
}
function physKnock(ch, wx, wz, force, opt) {
  const ph = physGet(ch), y = ch.group.rotation.y, c = Math.cos(y), s = Math.sin(y);
  ph.hitAt = performance.now();
  physImpulse(ch, wx * c - wz * s, wx * s + wz * c, Math.max(force || PHYS.knockdown, PHYS.knockdown), opt);
}
function physGetUp(ch) {
  const ph = physGet(ch); ph.noGetup = false;
  if (ph.state === 'down') { ph.state = 'getup'; ph.t = 0; }
}
/* OPTIONAL: call every frame and add the result to your entity's world
   position. Then the knock-back is real movement and nothing slides back.
   Without it the visual slide just eases back to the start. */
function physTakeSlide(ch, out) {
  const ph = physGet(ch); ph.useSlide = true;
  const lx = ph.p[0], lz = ph.p[1], y = ch.group.rotation.y, c = Math.cos(y), s = Math.sin(y);
  ph.x[0] -= lx; ph.x[1] -= lz; ph.ps[0] -= lx; ph.ps[1] -= lz; ph.pe[0] -= lx; ph.pe[1] -= lz; ph.p[0] = ph.p[1] = 0;
  out = out || {}; out.x = lx * c + lz * s; out.z = -lx * s + lz * c; return out;
}
function physReset(ch) {
  ch.phys = null;
  ch.root.quaternion.identity(); ch.root.position.set(0, 0, 0);
}

/* ============================ PER-FRAME ============================ */
function physStep(ch, s) {
  const ph = physGet(ch), B = ch.B, r = ch.rig, root = ch.root;
  const dt = _clamp(s.dt || 1 / 60, .001, .05), an = s.an;

  /* automatic triggers from your existing anim names */
  if (an !== ph.lastAn) {
    ph.lastAn = an;
    const fresh = performance.now() - ph.hitAt > 250;
    if (an === 'death') {
      ph.noGetup = true;
      if (ph.state === 'idle' || ph.state === 'stagger') physImpulse(ch, ph.hitDir[0], ph.hitDir[1], PHYS.knockdown, { noGetup: true });
      else if (ph.state === 'getup') { ph.state = 'fall'; ph.t = 0; ph.w = 1; ph.phi = ph.phiNow || .5; ph.bounced = 0; }
    } else if (fresh && an === 'stagger') physImpulse(ch, ph.hitDir[0], ph.hitDir[1], 3.2);
    else if (fresh && an === 'hit') physImpulse(ch, ph.hitDir[0], ph.hitDir[1], 1.3);
  }

  /* quiet? nothing to do */
  let springsLive = false;
  for (const n in ph.sp) { const q = ph.sp[n]; if (Math.abs(q.a[0]) + Math.abs(q.a[1]) + Math.abs(q.w[0]) + Math.abs(q.w[1]) > .03) { springsLive = true; break; } }
  if (ph.state === 'idle' && ph.exit <= 0 && !springsLive && Math.abs(ph.p[0]) + Math.abs(ph.p[1]) < .002) return;

  /* ---- integrate ---- */
  ph.t += dt;
  const st = ph.state;
  if (st === 'stagger') {
    const res = physBalance(ph, dt);
    if (res === 'fall') physFall(ch, ph.xiDir[0], ph.xiDir[1], 0, {});
    else if (res === 'settled') { ph.state = 'idle'; ph.stepN = 0; ph.x = [ph.p[0], ph.p[1]]; ph.v = [0, 0]; }
  } else if (st === 'fall') {
    if (physFallStep(ph, dt)) { ph.state = 'down'; ph.t = 0; ph.phi = PHYS.floorAng; }
  } else if (st === 'down') {
    if (!ph.noGetup && ph.t > PHYS.downTime) { ph.state = 'getup'; ph.t = 0; }
  } else if (st === 'idle' && !ph.useSlide) {
    const k = Math.exp(-PHYS.returnRate * dt); ph.p[0] *= k; ph.p[1] *= k; ph.x[0] = ph.p[0]; ph.x[1] = ph.p[1];
  }
  ph.busy = ph.state === 'fall' || ph.state === 'down' || ph.state === 'getup';

  /* ---- springs ---- */
  for (const n in SPR) {
    const c = SPR[n], q = ph.sp[n];
    if (!c.abs) { q.w[0] += c.gx * ph.acc[1] * dt; q.w[1] += -c.gz * ph.acc[0] * dt; }
    for (let i = 0; i < 2; i++) {
      q.w[i] += (-c.k * q.a[i] - c.c * q.w[i]) * dt;
      q.a[i] = _clamp(q.a[i] + q.w[i] * dt, -.9, .9);
    }
  }
  ph.acc[0] *= .9; ph.acc[1] *= .9;

  const cx = ph.x[0] - ph.p[0], cz = ph.x[1] - ph.p[1];
  const over = ph.state === 'fall' || ph.state === 'down' || ph.state === 'getup';
  const add = (n, ax, az) => { const b = B[n]; if (b) { b.rotation.x += ax; b.rotation.z += az; } };

  if (!over) {
    /* ===== standing / staggering: lean + step + flail on top of anim ===== */
    const pitch = _clamp(Math.atan(cz / PHYS.H), -.8, .8), roll = _clamp(Math.atan(cx / PHYS.H), -.8, .8);
    root.rotation.set(root.rotation.x + pitch, 0, root.rotation.z - roll);

    const lean = Math.hypot(cx, cz), flail = ph.state === 'stagger' ? _clamp((lean - .08) / .3, 0, 1) : 0;
    const wob = Math.sin(ph.t * 16) * .15 * flail;
    add('spine', ph.sp.spine.a[0], ph.sp.spine.a[1]);
    add('chest', ph.sp.chest.a[0], ph.sp.chest.a[1]);
    add('head', ph.sp.head.a[0], ph.sp.head.a[1]);
    add('uaL', ph.sp.uaL.a[0] - .9 * flail + wob, ph.sp.uaL.a[1] + 1.0 * flail);
    add('uaR', ph.sp.uaR.a[0] - .9 * flail - wob, ph.sp.uaR.a[1] - 1.0 * flail);
    add('cape', ph.sp.cape.a[0], 0); add('robeF', ph.sp.robeF.a[0], 0); add('robeB', ph.sp.robeB.a[0], 0);

    if (ph.stepT > 0) {                              // real leg step
      const u = 1 - ph.stepT / PHYS.stepT, sw = Math.sin(Math.PI * u);
      const L = ph.stepLeg ? 'L' : 'R', O = ph.stepLeg ? 'R' : 'L', sd = ph.stepDir;
      const len = _clamp(ph.stepLen / .5, .3, 1.6);
      B['th' + L].rotation.x += (-sd[1] * 1.1 * len + .25) * sw;
      B['th' + L].rotation.z += sd[0] * .9 * len * sw;
      B['shn' + L].rotation.x += (.9 + .5 * len) * sw;
      B['th' + O].rotation.x += .2 * sw; B['shn' + O].rotation.x += .3 * sw;
    }
    physFeet(B);
    physSnap(ch, ph, dt, ph.state === 'stagger' ? 1 : 0);
    root.position.x = ph.p[0]; root.position.z = ph.p[1];
    ph.phiNow = 0;
  } else {
    /* ===== fall / lie / get up: physics owns the pose ===== */
    if (!ph.entered) { for (const k of r.keys) if (B[k]) ph.pose[k] = [B[k].rotation.x, B[k].rotation.y, B[k].rotation.z]; ph.entered = true; }
    const lie = ph.supine ? LIE.supine : LIE.prone;
    let target, phi, rate = 10;
    if (ph.state === 'getup') {
      const g = physGetupPose(ch, ph); target = g.pose; phi = g.phi; rate = 16;
      if (g.done) { ph.state = 'idle'; ph.exit = .3; ph.busy = false; ph.x = [ph.p[0], ph.p[1]]; ph.v = [0, 0]; ph.stepN = 0; ph.entered = false; phi = 0; }
    } else if (ph.state === 'down') {
      target = physPose(ch, lie); const br = Math.sin(ph.t * 2.6) * .025;
      target.chest = [(target.chest ? target.chest[0] : 0) + br, 0, 0]; phi = PHYS.floorAng + br * .3;
    } else { target = physPose(ch, lie); phi = ph.phi; rate = 8; }
    ph.phiNow = phi;

    const sm = 1 - Math.exp(-dt * rate);
    for (const k of r.keys) {
      if (!B[k]) continue;
      const a = ph.pose[k] || (ph.pose[k] = [0, 0, 0]), b = target[k] || r.base[k];
      for (let j = 0; j < 3; j++) a[j] += (b[j] - a[j]) * sm;
      B[k].rotation.set(a[0], a[1], a[2]);
    }
    add('cape', ph.sp.cape.a[0], 0); add('robeF', ph.sp.robeF.a[0], 0); add('robeB', ph.sp.robeB.a[0], 0);
    physFeet(B);
    _pax.set(ph.d[1], 0, -ph.d[0]);                 // lean toward fall direction
    root.quaternion.setFromAxisAngle(_pax, phi);
    physSnap(ch, ph, dt, 1);
    root.position.x = ph.p[0]; root.position.z = ph.p[1];
  }

  /* ---- ease from physics pose back into the normal animation ---- */
  if (ph.state === 'idle' && ph.exit > 0) {
    ph.exit = Math.max(0, ph.exit - dt);
    const w = _sm(ph.exit / .3);
    for (const k of r.keys) {
      const b = B[k], a = ph.pose[k]; if (!b || !a) continue;
      b.rotation.set(b.rotation.x + (a[0] - b.rotation.x) * w, b.rotation.y + (a[1] - b.rotation.y) * w, b.rotation.z + (a[2] - b.rotation.z) * w);
    }
    physFeet(B);
    root.quaternion.identity();
    root.position.y = ph.snap * w;
  }
}

function physFeet(B) {
  if (B.ftL) B.ftL.rotation.x = -(B.thL.rotation.x + B.shnL.rotation.x + B.hips.rotation.x);
  if (B.ftR) B.ftR.rotation.x = -(B.thR.rotation.x + B.shnR.rotation.x + B.hips.rotation.x);
}

/* keep the lowest body part exactly on the floor */
function physSnap(ch, ph, dt, weight) {
  if (!weight) { ph.snap += (0 - ph.snap) * (1 - Math.exp(-dt * 20)); ch.root.position.y = ph.snap; return; }
  ch.root.position.y = 0;
  ch.group.updateWorldMatrix(true, true);
  _pm.copy(ch.group.matrixWorld).invert();
  let lo = 1e9;
  for (const n in _RAD) {
    const b = ch.B[n]; if (!b) continue;
    b.getWorldPosition(_pv).applyMatrix4(_pm);
    lo = Math.min(lo, _pv.y - _RAD[n]);
  }
  const want = _clamp(-lo, -.15, .6);
  ph.snap += (want - ph.snap) * (1 - Math.exp(-dt * 20));
  ch.root.position.y = ph.snap;
}

/* ---- hook into your existing update functions ---- */
if (!window.__pbPhysHooked) {
  window.__pbPhysHooked = true;
  if (typeof updateWarriorRig === 'function') { const _w = updateWarriorRig; updateWarriorRig = function (ch, s) { _w(ch, s); physStep(ch, s); }; }
  if (typeof updateClassRig === 'function')   { const _c = updateClassRig;   updateClassRig   = function (ch, s) { _c(ch, s); physStep(ch, s); }; }
}
/* If your game keeps its own reference to those functions, instead add
   physStep(ch, s); as the last line of updateWarriorRig and updateClassRig. */