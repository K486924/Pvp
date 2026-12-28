import * as THREE from 'three';

export function createPeasant(opt = {}) {
    const F = !!opt.female;
    const cls = opt.cls || 'starter';
    const tier = opt.tier || 0;
    const K = cls === 'knight';
    const M = cls === 'mage';
    const R = cls === 'archer';

    const J = {};
    const root = new THREE.Group();

    // Low-poly flat-shaded medieval material palette
    const mat = (c, rough = 0.78, metal = 0.04, emissiveHex) => {
      const m = new THREE.MeshStandardMaterial({
        color: c,
        flatShading: true,
        roughness: rough,
        metalness: metal
      });
      if (emissiveHex !== undefined) m.emissive.setHex(emissiveHex);
      return m;
    };

    // Peasant & Class Materials
    const khaki      = mat(0xb6a078, 0.85);
    const khakiDark  = mat(0x937e5a, 0.88);
    const tunicMat   = mat(F ? 0xe4dac6 : 0xd7ccb6, 0.84);
    const bodiceMat  = mat(F ? 0x6b3e2e : 0x5d4c3c, 0.82);
    const skirtMat   = mat(0x745842, 0.86);
    const leather    = mat(0x4a3221, 0.72);
    const leatherLt  = mat(0x694830, 0.74);
    const brass      = mat(0xc79c42, 0.42, 0.45);
    const steel      = mat(0xc9ced6, 0.34, 0.72);
    const darkMetal  = mat(0x444956, 0.48, 0.45);
    const gold       = mat(0xd9a83b, 0.36, 0.65);
    const wood       = mat(0x755233, 0.86, 0.05);
    const initialSkinHex = opt.skinColor !== undefined ? opt.skinColor : (F ? 0xeab999 : 0xdfa986);
    const skin       = mat(initialSkinHex, 0.68);
    const skinShade  = mat(new THREE.Color(initialSkinHex).multiplyScalar(0.86), 0.72);
    const initialHairHex = opt.hairColor !== undefined ? opt.hairColor : (F ? 0x6e371e : 0x563d28);
    const hair       = mat(initialHairHex, 0.80);

    // Geometry helpers
    function mesh(p, geo, m, x = 0, y = 0, z = 0) {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      p.add(o);
      return o;
    }
    const box  = (p, w, h, d, m, x, y, z) => mesh(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
    const cyl  = (p, a, b, h, m, x, y, z, n = 8) => mesh(p, new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
    const ball = (p, r, m, x, y, z, det = 0) => mesh(p, new THREE.IcosahedronGeometry(r, det), m, x, y, z);
    const tor  = (p, r, w, m, x, y, z, arc = Math.PI * 2) =>
      mesh(p, new THREE.TorusGeometry(r, w, 5, 16, arc), m, x, y, z);

    function joint(name, p, x = 0, y = 0, z = 0) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.order = 'YXZ';
      p.add(g);
      return (J[name] = g);
    }
    const grp = (p, x = 0, y = 0, z = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      p.add(g);
      return g;
    };

    // --- HIPS & KHAKI TROUSERS PELVIS ---
    const hips = joint('hips', root, 0, 1.03, 0);
    cyl(hips, F ? 0.185 : 0.21, F ? 0.215 : 0.22, 0.25, khaki, 0, -0.06, 0, 8).scale.z = 0.82;
    cyl(hips, F ? 0.19 : 0.218, F ? 0.195 : 0.22, 0.065, leather, 0, 0.065, 0, 8).scale.z = 0.84;
    box(hips, 0.06, 0.075, 0.03, brass, 0, 0.065, F ? 0.165 : 0.188);
    box(hips, 0.075, 0.1, 0.055, leatherLt, -0.2, 0.01, 0.04).rotation.z = -0.1;

    let skirtDouble = null;
    if (F) {
      const skirtGeo = new THREE.CylinderGeometry(0.195, 0.31, 0.36, 10, 1, true, Math.PI * 0.22, Math.PI * 1.56);
      skirtDouble = skirtMat.clone();
      skirtDouble.side = THREE.DoubleSide;
      const skirt = mesh(hips, skirtGeo, skirtDouble, 0, -0.13, 0);
      skirt.scale.z = 0.86;
      cyl(hips, 0.19, 0.25, 0.16, tunicMat, 0, -0.02, -0.02, 8).scale.z = 0.82;
    } else {
      cyl(hips, 0.215, 0.245, 0.18, tunicMat, 0, -0.02, 0, 8).scale.z = 0.84;
    }

    // --- TORSO (PEASANT TUNIC / BODICE) ---
    const torso = joint('torso', hips, 0, 0.07, 0);
    cyl(torso, F ? 0.175 : 0.225, F ? 0.185 : 0.215, 0.22, F ? bodiceMat : tunicMat, 0, 0.11, 0, 8).scale.z = 0.78;
    cyl(torso, F ? 0.225 : 0.285, F ? 0.175 : 0.225, 0.34, tunicMat, 0, 0.37, 0, 8).scale.z = 0.74;

    if (F) {
      cyl(torso, 0.21, 0.178, 0.26, bodiceMat, 0, 0.27, 0.006, 8).scale.z = 0.76;
      [-0.078, 0.078].forEach(x => {
        ball(torso, 0.082, tunicMat, x, 0.39, 0.095, 1).scale.set(1.0, 0.88, 0.72);
      });
      for (let k = 0; k < 3; k++) {
        box(torso, 0.055, 0.012, 0.015, leatherLt, 0, 0.21 + k * 0.055, 0.155);
      }
      cyl(torso, 0.13, 0.16, 0.06, skin, 0, 0.54, 0.01, 8).scale.z = 0.78;
    } else {
      cyl(torso, 0.145, 0.18, 0.07, tunicMat, 0, 0.54, 0, 8).scale.z = 0.8;
      mesh(torso, new THREE.ConeGeometry(0.055, 0.14, 4), skin, 0, 0.47, 0.185).rotation.x = Math.PI;
      for (let k = 0; k < 2; k++) {
        box(torso, 0.05, 0.012, 0.015, leather, 0, 0.44 + k * 0.045, 0.205);
      }
    }

    // --- HEAD & ANATOMICAL LOW-POLY FACIAL STRUCTURE ---
    const head = joint('head', torso, 0, 0.61, 0.01);
    const neck = cyl(head, F ? 0.056 : 0.068, F ? 0.066 : 0.08, 0.13, skin, 0, 0.02, -0.005, 8);
    neck.rotation.x = 0.08;

    const ringSpec = F ? [
      [0.045, 0.122, 0.032, 0.112, 0.052, 0.055, 0.042, -0.015, -0.035],
      [0.082, 0.136, 0.056, 0.122, 0.088, 0.048, 0.072, -0.055, -0.078],
      [0.125, 0.134, 0.076, 0.128, 0.112, 0.045, 0.098, -0.088, -0.118],
      [0.168, 0.132, 0.088, 0.134, 0.126, 0.044, 0.116, -0.108, -0.145],
      [0.212, 0.122, 0.078, 0.118, 0.124, 0.042, 0.122, -0.118, -0.162],
      [0.252, 0.142, 0.086, 0.132, 0.128, 0.045, 0.126, -0.118, -0.168],
      [0.305, 0.134, 0.082, 0.120, 0.122, 0.035, 0.118, -0.110, -0.158],
      [0.355, 0.095, 0.062, 0.085, 0.094, 0.015, 0.092, -0.085, -0.122],
      [0.388, 0.040, 0.030, 0.035, 0.046, 0.000, 0.044, -0.045, -0.065]
    ] : [
      [0.042, 0.134, 0.048, 0.124, 0.068, 0.062, 0.050, -0.015, -0.035],
      [0.082, 0.145, 0.068, 0.132, 0.106, 0.052, 0.080, -0.055, -0.080],
      [0.126, 0.140, 0.082, 0.134, 0.126, 0.048, 0.108, -0.092, -0.122],
      [0.170, 0.136, 0.092, 0.136, 0.136, 0.046, 0.124, -0.112, -0.150],
      [0.214, 0.124, 0.082, 0.118, 0.132, 0.042, 0.128, -0.122, -0.168],
      [0.258, 0.156, 0.096, 0.144, 0.138, 0.046, 0.134, -0.122, -0.174],
      [0.312, 0.140, 0.088, 0.126, 0.128, 0.034, 0.124, -0.112, -0.162],
      [0.360, 0.100, 0.066, 0.088, 0.098, 0.012, 0.095, -0.086, -0.125],
      [0.392, 0.042, 0.032, 0.036, 0.048, 0.000, 0.046, -0.046, -0.068]
    ];

    const rings = ringSpec.map(([y, f, a, b, c, d, e, g, h]) => [
      [0, y, f], [a, y, b], [c, y, d], [e, y, g],
      [0, y, h], [-e, y, g], [-c, y, d], [-a, y, b]
    ]);

    const poly = (tris, m) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
      g.computeVertexNormals();
      return mesh(head, g, m);
    };

    const headTris = [];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const l = rings[r], u = rings[r + 1];
        headTris.push([l[i], l[j], u[i]], [l[j], u[j], u[i]]);
      }
    }
    const lastR = rings.length - 1;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      headTris.push([[0, 0.042, 0.045], rings[0][j], rings[0][i]]);
      headTris.push([[0, 0.402, -0.01], rings[lastR][i], rings[lastR][j]]);
    }
    poly(headTris, skin);

    // Sculpted 3D Nose
    const nRoot = F ? [0, 0.222, 0.132] : [0, 0.232, 0.144];
    const nTip  = F ? [0, 0.162, 0.162] : [0, 0.160, 0.182];
    const nSub  = F ? [0, 0.146, 0.136] : [0, 0.144, 0.144];
    const nL    = F ? [-0.017, 0.154, 0.138] : [-0.024, 0.152, 0.144];
    const nR    = [-nL[0], nL[1], nL[2]];
    poly([
      [nRoot, nL, nTip],
      [nRoot, nTip, nR],
      [nTip, nL, nSub],
      [nTip, nSub, nR]
    ], skin);

    // Eyes, eyelids, brows & ears
    const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xf7f5f0 });
    const irisMat  = new THREE.MeshBasicMaterial({ color: F ? 0x3b6e52 : 0x4b5d73 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x141318 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    [-1, 1].forEach(s => {
      const ex = s * (F ? 0.048 : 0.052);
      const ey = F ? 0.208 : 0.212;
      const ez = F ? 0.125 : 0.129;

      const sclera = mesh(head, new THREE.CircleGeometry(F ? 0.024 : 0.021, 10), eyeWhite, ex, ey, ez);
      sclera.scale.set(1.22, F ? 0.88 : 0.76, 1);
      sclera.rotation.y = s * 0.16;

      const iris = mesh(head, new THREE.CircleGeometry(F ? 0.015 : 0.013, 10), irisMat, ex + s * 0.001, ey, ez + 0.002);
      iris.rotation.y = s * 0.16;

      const pupil = mesh(head, new THREE.CircleGeometry(F ? 0.008 : 0.007, 8), pupilMat, ex + s * 0.001, ey, ez + 0.003);
      pupil.rotation.y = s * 0.16;

      const glint = mesh(head, new THREE.CircleGeometry(0.004, 6), glintMat, ex + s * 0.005, ey + 0.005, ez + 0.004);
      glint.rotation.y = s * 0.16;

      const lid = box(head, F ? 0.056 : 0.052, F ? 0.008 : 0.01, 0.012, F ? leather : skinShade, ex, ey + (F ? 0.017 : 0.014), ez + 0.003);
      lid.rotation.set(0, s * 0.16, -s * (F ? 0.08 : 0.04));

      const brow = box(head, F ? 0.058 : 0.066, F ? 0.009 : 0.014, 0.015, hair, ex, ey + (F ? 0.036 : 0.035), ez + 0.011);
      brow.rotation.set(0, s * 0.16, s * (F ? 0.07 : 0.09));

      if (F) {
        const blush = mesh(head, new THREE.CircleGeometry(0.02, 8), new THREE.MeshBasicMaterial({ color: 0xe38f86 }), s * 0.074, 0.165, 0.133);
        blush.scale.set(1.1, 0.65, 1);
        blush.rotation.y = s * 0.35;
      }

      const ear = box(head, 0.022, 0.064, 0.036, skinShade, s * (F ? 0.136 : 0.146), 0.194, -0.012);
      ear.rotation.y = -s * 0.22;
    });

    // Mouth & lips
    const lipMat = mat(F ? 0xc9686e : 0xa66c5c, 0.72);
    if (F) {
      box(head, 0.046, 0.009, 0.012, lipMat, 0, 0.114, 0.136);
      box(head, 0.040, 0.011, 0.012, lipMat, 0, 0.103, 0.134);
    } else {
      box(head, 0.058, 0.010, 0.014, lipMat, 0, 0.112, 0.142);
      box(head, 0.048, 0.012, 0.014, skinShade, 0, 0.099, 0.140);
    }

    // --- SEAMLESS FULL-COVERAGE SCULPTED HAIR (10 STYLES PER GENDER) ---
    const hairRoot = new THREE.Group();
    const hairDrape = new THREE.Group();
    hairDrape.position.set(0, 0.24, -0.14);
    head.add(hairRoot, hairDrape);

    const PI = Math.PI;
    const hm = hair.clone();
    hm.side = THREE.DoubleSide;

    function buildFullCap(options = {}) {
      const { includeNape = true, coverEars = false, volume = 1.0 } = options;
      const rx = (F ? 0.148 : 0.158) * volume;
      const rz = (F ? 0.172 : 0.184) * volume;

      const dome = mesh(hairRoot, new THREE.SphereGeometry(1, 14, 7, 0, PI * 2, 0, PI * 0.62), hm, 0, 0.272, -0.018);
      dome.scale.set(rx, (F ? 0.148 : 0.156) * volume, rz);

      const upperWrap = mesh(hairRoot, new THREE.CylinderGeometry(rx * 0.99, rx * 0.97, 0.125, 14, 1, true, PI * 0.24, PI * 1.52), hm, 0, 0.238, -0.022);
      upperWrap.scale.z = rz / rx;

      const earSurround = mesh(
        hairRoot,
        new THREE.CylinderGeometry(
          rx * 0.96,
          rx * (coverEars ? 0.94 : 0.86),
          0.115,
          14,
          1,
          true,
          coverEars ? PI * 0.26 : PI * 0.56,
          coverEars ? PI * 1.48 : PI * 0.88
        ),
        hm,
        0, 0.165, -0.028
      );
      earSurround.scale.z = (rz / rx) * 0.98;

      if (includeNape) {
        const nape = mesh(hairRoot, new THREE.CylinderGeometry(rx * 0.88, rx * 0.72, 0.095, 12, 1, true, PI * 0.58, PI * 0.84), hm, 0, 0.118, -0.036);
        nape.scale.z = (rz / rx) * 0.95;
      }

      [-1, 1].forEach(s => {
        const temple = box(hairRoot, 0.034, 0.095, 0.075, hair, s * (F ? 0.126 : 0.136), 0.258, 0.036);
        temple.rotation.set(0.12, s * 0.22, s * 0.08);

        const sb = box(hairRoot, 0.026, F ? 0.095 : 0.088, 0.048, hair, s * (F ? 0.126 : 0.136), 0.205, 0.034);
        sb.rotation.set(0.05, s * 0.15, s * 0.05);

        const mastoid = box(hairRoot, 0.032, 0.095, 0.062, hair, s * (F ? 0.122 : 0.132), 0.175, -0.052);
        mastoid.rotation.set(-0.08, -s * 0.25, -s * 0.08);
      });
    }

    const lock = (p, rx, ry, rz, x, y, z, rxRot = 0, ryRot = 0, rzRot = 0) => {
      const m = ball(p, 1, hair, x, y, z, 1);
      m.scale.set(rx, ry, rz);
      m.rotation.set(rxRot, ryRot, rzRot);
      return m;
    };

    const tuft = (p, r, h, t, rad, y, tilt = 0) => {
      const s = mesh(p, new THREE.ConeGeometry(r, h, 5), hair, Math.sin(t) * rad, y, Math.cos(t) * rad - 0.015);
      s.rotation.order = 'YXZ';
      s.rotation.set(PI * 0.92, t, tilt);
      s.scale.z = 0.48;
      return s;
    };

    function setHair(styleIdx) {
      hairRoot.clear();
      hairDrape.clear();

      if (!F) {
        if (styleIdx === 9) {
          const ring = mesh(hairRoot, new THREE.TorusGeometry(0.136, 0.032, 7, 14), hair, 0, 0.245, -0.02);
          ring.rotation.x = PI / 2;
          ring.scale.y = 1.18;
          const earWrap = mesh(hairRoot, new THREE.CylinderGeometry(0.148, 0.132, 0.11, 12, 1, true, PI * 0.54, PI * 0.92), hm, 0, 0.175, -0.028);
          earWrap.scale.z = 1.14;
          const nape = mesh(hairRoot, new THREE.CylinderGeometry(0.134, 0.112, 0.09, 10, 1, true, PI * 0.58, PI * 0.84), hm, 0, 0.115, -0.036);
          nape.scale.z = 1.12;
          [-1, 1].forEach(s => {
            box(hairRoot, 0.024, 0.075, 0.045, hair, s * 0.136, 0.21, 0.032);
            box(hairRoot, 0.028, 0.085, 0.055, hair, s * 0.130, 0.175, -0.05);
          });
          return;
        }

        buildFullCap({
          includeNape: true,
          coverEars: styleIdx === 3 || styleIdx === 8,
          volume: styleIdx === 2 || styleIdx === 3 ? 1.04 : 1.0
        });

        if (styleIdx === 0) {
          lock(hairRoot, 0.095, 0.058, 0.115, 0.00, 0.405, 0.065, -0.38, 0.12, -0.10);
          lock(hairRoot, 0.072, 0.048, 0.095, -0.055, 0.392, 0.055, -0.32, -0.18, 0.16);
          lock(hairRoot, 0.072, 0.048, 0.095, 0.055, 0.395, 0.058, -0.34, 0.22, -0.18);
          lock(hairRoot, 0.092, 0.045, 0.110, 0.00, 0.398, -0.045, 0.12, 0, 0);
          for (let i = -2; i <= 2; i++) {
            const sp = mesh(hairRoot, new THREE.ConeGeometry(0.032, 0.085, 5), hair, i * 0.034, 0.425, 0.095 - Math.abs(i) * 0.01);
            sp.rotation.set(-0.45, i * 0.1, -i * 0.14);
          }
        } else if (styleIdx === 1) {
          lock(hairRoot, 0.115, 0.048, 0.115, 0.018, 0.388, 0.035, 0.18, -0.25, -0.22);
          for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.030, 0.082, i * 0.18 + 0.15, 0.154, 0.295, 0.58);
          lock(hairRoot, 0.068, 0.038, 0.075, 0.075, 0.325, 0.115, 0.35, 0.3, -0.45);
        } else if (styleIdx === 2) {
          const curlCoords = [
            [0.00, 0.412, 0.065, 0.058], [-0.068, 0.398, 0.055, 0.052], [0.068, 0.402, 0.055, 0.052],
            [-0.042, 0.415, -0.025, 0.056], [0.045, 0.412, -0.028, 0.056], [0.00, 0.395, -0.095, 0.058],
            [-0.105, 0.345, 0.035, 0.046], [0.105, 0.348, 0.035, 0.046], [-0.035, 0.342, 0.122, 0.044],
            [0.042, 0.345, 0.118, 0.045], [-0.112, 0.325, -0.055, 0.048], [0.112, 0.325, -0.055, 0.048]
          ];
          curlCoords.forEach(([x, y, z, r], idx) => {
            const c = ball(hairRoot, r, hair, x, y, z, 1);
            c.scale.set(1.15, 0.85, 1.1);
            c.rotation.set(idx * 0.4, idx * 0.7, idx * 0.3);
          });
        } else if (styleIdx === 3) {
          lock(hairRoot, 0.115, 0.052, 0.125, 0.0, 0.395, 0.015, 0.08, 0.15, -0.12);
          for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.028, 0.085, i * 0.20, 0.158, 0.295, i * 0.12);
          [-1, 1].forEach(s => {
            lock(hairRoot, 0.045, 0.095, 0.075, s * 0.152, 0.215, -0.005, 0.12, s * 0.2, -s * 0.26);
            lock(hairRoot, 0.042, 0.085, 0.068, s * 0.148, 0.145, -0.035, -0.15, -s * 0.2, -s * 0.32);
          });
          const backWaves = cyl(hairDrape, 0.152, 0.172, 0.22, hair, 0, -0.10, -0.015, 10);
          backWaves.scale.z = 0.58;
        } else if (styleIdx === 4) {
          lock(hairRoot, 0.088, 0.068, 0.135, 0.0, 0.412, 0.035, -0.25, 0.05, -0.05);
          lock(hairRoot, 0.065, 0.052, 0.115, -0.052, 0.395, 0.025, -0.20, -0.14, 0.12);
          lock(hairRoot, 0.065, 0.052, 0.115, 0.052, 0.395, 0.025, -0.20, 0.14, -0.12);
          const crest = box(hairRoot, 0.125, 0.055, 0.185, hair, 0, 0.398, 0.005);
          crest.rotation.x = -0.18;
        } else if (styleIdx === 5) {
          [-1, 1].forEach(s => {
            lock(hairRoot, 0.062, 0.085, 0.088, s * 0.068, 0.305, 0.095, 0.28, s * 0.28, -s * 0.28);
            lock(hairRoot, 0.048, 0.088, 0.072, s * 0.118, 0.235, 0.068, 0.18, s * 0.22, -s * 0.22);
          });
        } else if (styleIdx === 6) {
          for (let i = -3; i <= 3; i++) {
            const sp = mesh(hairRoot, new THREE.ConeGeometry(0.042, 0.105, 5), hair, i * 0.038, 0.382, 0.048 - Math.abs(i) * 0.008);
            sp.rotation.set(0.45, 0, -i * 0.16);
          }
          for (let i = -3; i <= 3; i++) tuft(hairRoot, 0.025, 0.058, i * 0.21, 0.152, 0.288, i * 0.05);
        } else if (styleIdx === 7) {
          ball(hairRoot, 0.072, hair, 0, 0.422, -0.105, 1);
          cyl(hairRoot, 0.044, 0.044, 0.026, leatherLt, 0, 0.388, -0.09, 8).rotation.x = -0.55;
        } else if (styleIdx === 8) {
          for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.026, 0.075, i * 0.2, 0.154, 0.290, i * 0.08);
          const backMane = cyl(hairDrape, 0.152, 0.165, 0.30, hair, 0, -0.14, -0.015, 10);
          backMane.scale.z = 0.56;
          [-1, 1].forEach(s => {
            cyl(hairRoot, 0.036, 0.026, 0.26, hair, s * 0.142, 0.13, 0.015, 7).scale.z = 0.78;
          });
        }
        return;
      }

      const isUpdo = styleIdx === 6 || styleIdx === 9;
      buildFullCap({
        includeNape: true,
        coverEars: !isUpdo,
        volume: (styleIdx === 0 || styleIdx === 3 || styleIdx === 4) ? 1.04 : 1.0
      });

      if (styleIdx === 0) {
        [-1, 1].forEach(s => {
          lock(hairRoot, 0.075, 0.048, 0.115, s * 0.058, 0.388, 0.01, -0.12, s * 0.15, -s * 0.22);
          lock(hairRoot, 0.055, 0.095, 0.078, s * 0.072, 0.285, 0.092, 0.25, s * 0.32, -s * 0.32);
          lock(hairRoot, 0.048, 0.125, 0.075, s * 0.138, 0.185, 0.042, 0.12, s * 0.18, -s * 0.28);
          lock(hairRoot, 0.046, 0.155, 0.072, s * 0.145, 0.045, 0.052, 0.08, s * 0.12, -s * 0.18);
        });
        const upperBack = cyl(hairDrape, 0.155, 0.185, 0.28, hair, 0, -0.13, -0.015, 10);
        upperBack.scale.z = 0.44;
        const lowerBack = cyl(hairDrape, 0.175, 0.145, 0.34, hair, 0, -0.34, -0.02, 10);
        lowerBack.scale.z = 0.38;
      } else if (styleIdx === 1) {
        [-1, 1].forEach(s => {
          lock(hairRoot, 0.058, 0.092, 0.082, s * 0.068, 0.282, 0.096, 0.26, s * 0.30, -s * 0.28);
          lock(hairRoot, 0.036, 0.185, 0.056, s * 0.136, 0.105, 0.048, 0.06, s * 0.1, -s * 0.10);
        });
        const fall = cyl(hairDrape, 0.150, 0.135, 0.50, hair, 0, -0.24, -0.02, 10);
        fall.scale.z = 0.38;
      } else if (styleIdx === 2) {
        for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.020, i % 2 ? 0.068 : 0.082, i * 0.16, 0.146, 0.286, i * 0.04);
        [-1, 1].forEach(s => {
          lock(hairRoot, 0.042, 0.165, 0.065, s * 0.138, 0.125, 0.044, 0.08, s * 0.12, -s * 0.16);
          lock(hairRoot, 0.044, 0.135, 0.064, s * 0.144, 0.015, 0.054, 0.05, s * 0.08, -s * 0.12);
        });
        const fall = cyl(hairDrape, 0.152, 0.158, 0.46, hair, 0, -0.22, -0.02, 10);
        fall.scale.z = 0.40;
      } else if (styleIdx === 3) {
        for (let i = -5; i <= 5; i++) tuft(hairRoot, 0.024, 0.076, i * 0.18, 0.148, 0.290, i * 0.08);
        [-1, 1].forEach(s => {
          lock(hairRoot, 0.046, 0.085, 0.068, s * 0.138, 0.215, 0.048, 0.15, s * 0.2, -s * 0.34);
          lock(hairRoot, 0.052, 0.115, 0.072, s * 0.148, 0.095, 0.042, 0.10, s * 0.15, -s * 0.38);
        });
        const shagBack = cyl(hairDrape, 0.152, 0.182, 0.38, hair, 0, -0.18, -0.018, 10);
        shagBack.scale.z = 0.44;
      } else if (styleIdx === 4) {
        lock(hairRoot, 0.115, 0.052, 0.115, 0.028, 0.386, 0.032, 0.16, -0.32, -0.26);
        lock(hairRoot, 0.068, 0.095, 0.085, 0.082, 0.285, 0.085, 0.24, 0.35, -0.32);
        lock(hairRoot, 0.052, 0.165, 0.078, 0.136, 0.115, 0.062, 0.16, 0.18, -0.20);
        lock(hairRoot, 0.054, 0.155, 0.076, 0.132, -0.015, 0.085, 0.22, 0.12, -0.12);
        lock(hairRoot, 0.034, 0.145, 0.058, -0.134, 0.125, -0.025, -0.08, -0.15, 0.12);
        const sideBack = cyl(hairDrape, 0.150, 0.142, 0.44, hair, 0.025, -0.21, -0.018, 10);
        sideBack.scale.z = 0.38;
        sideBack.rotation.z = 0.12;
      } else if (styleIdx === 5) {
        for (let i = -5; i <= 5; i++) tuft(hairRoot, 0.022, i % 2 ? 0.058 : 0.074, i * 0.19, 0.144, 0.286, i * 0.04);
        [-1, 1].forEach(s => {
          cyl(hairRoot, 0.030, 0.018, 0.28, hair, s * 0.134, 0.12, 0.042, 7).scale.z = 0.68;
        });
        const fall = cyl(hairDrape, 0.150, 0.128, 0.52, hair, 0, -0.25, -0.02, 10);
        fall.scale.z = 0.36;
        for (let i = -2; i <= 2; i++) mesh(hairDrape, new THREE.ConeGeometry(0.034, 0.1, 4), hair, i * 0.044, -0.53, -0.02).rotation.x = PI;
      } else if (styleIdx === 6) {
        for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.020, 0.062, i * 0.19, 0.144, 0.286, i * 0.04);
        [-1, 1].forEach(s => cyl(hairRoot, 0.022, 0.012, 0.20, hair, s * 0.128, 0.16, 0.045, 6).scale.z = 0.6);
        ball(hairDrape, 0.048, leatherLt, 0, 0.035, -0.02).scale.set(0.9, 0.7, 0.9);
        ball(hairDrape, 0.082, hair, 0, 0.005, -0.06, 1);
        const tail = cyl(hairDrape, 0.078, 0.024, 0.45, hair, 0, -0.22, -0.075, 9);
        tail.rotation.x = 0.14;
      } else if (styleIdx === 7) {
        [-1, 1].forEach(s => {
          lock(hairRoot, 0.052, 0.078, 0.072, s * 0.068, 0.288, 0.092, 0.24, s * 0.28, -s * 0.26);
          const sideLob = box(hairRoot, 0.038, 0.21, 0.15, hair, s * 0.136, 0.135, 0.01);
          sideLob.rotation.z = -s * 0.06;
        });
        const lobBack = mesh(hairRoot, new THREE.CylinderGeometry(0.148, 0.166, 0.20, 12, 1, true, PI * 0.24, PI * 1.52), hm, 0, 0.115, -0.02);
        lobBack.scale.z = 1.12;
      } else if (styleIdx === 8) {
        for (let i = -4; i <= 4; i++) tuft(hairRoot, 0.021, 0.066, i * 0.19, 0.144, 0.286, i * 0.04);
        [-1, 1].forEach(s => {
          for (let b = 0; b < 5; b++) {
            const seg = ball(hairRoot, 0.029 - b * 0.002, hair, s * (0.134 + b * 0.004), 0.16 - b * 0.055, 0.045 + b * 0.014, 0);
            seg.scale.set(0.95, 1.2, 0.95);
          }
          ball(hairRoot, 0.018, leatherLt, s * 0.152, -0.10, 0.11);
        });
      } else if (styleIdx === 9) {
        [-1, 1].forEach(s => cyl(hairRoot, 0.020, 0.011, 0.18, hair, s * 0.128, 0.17, 0.046, 6).scale.z = 0.6);
        ball(hairRoot, 0.088, hair, 0, 0.285, -0.178, 1);
        const band = mesh(hairRoot, new THREE.TorusGeometry(0.070, 0.012, 6, 12), leatherLt, 0, 0.28, -0.152);
        band.rotation.x = 0.35;
      }
    }
    setHair(Number.isInteger(opt.hairStyle) ? opt.hairStyle : 0);

    // --- ARMS (ROLLED/PUFFED PEASANT SLEEVES + BARE FOREARMS & HANDS) ---
    const A = {};
    [['R', -1], ['L', 1]].forEach(([k, s]) => {
      const sh = joint('sh' + k, torso, s * (F ? 0.255 : 0.325), 0.47, 0);
      ball(sh, F ? 0.098 : 0.115, tunicMat, 0, 0.01, 0, 1).scale.set(0.95, 0.9, 0.9);
      cyl(sh, F ? 0.078 : 0.092, F ? 0.072 : 0.082, 0.21, tunicMat, 0, -0.11, 0, 8);
      cyl(sh, F ? 0.078 : 0.088, F ? 0.078 : 0.088, 0.045, khakiDark, 0, -0.22, 0, 8);
      cyl(sh, F ? 0.056 : 0.068, F ? 0.052 : 0.064, 0.09, skin, 0, -0.28, 0, 7);

      const el = joint('el' + k, sh, 0, -0.32, 0);
      cyl(el, F ? 0.052 : 0.064, F ? 0.040 : 0.048, 0.26, skin, 0, -0.13, 0, 7);
      box(el, F ? 0.048 : 0.058, 0.085, F ? 0.072 : 0.085, skin, 0, -0.29, 0.01);
      const hd = grp(el, 0, -0.29, 0.01);
      A[k] = { sh, el, hd };
    });

    // --- LEGS (KHAKI TROUSERS, KNEE PATCHES & WORN LEATHER BOOTS) ---
    [['R', -1], ['L', 1]].forEach(([k, s]) => {
      const hp = joint('hip' + k, hips, s * (F ? 0.105 : 0.125), -0.08, 0);
      cyl(hp, F ? 0.098 : 0.116, F ? 0.078 : 0.092, 0.44, khaki, 0, -0.22, 0, 8);

      const kn = joint('kn' + k, hp, 0, -0.45, 0);
      box(kn, F ? 0.11 : 0.13, 0.11, 0.04, khakiDark, 0, -0.01, F ? 0.065 : 0.078);
      cyl(kn, F ? 0.078 : 0.092, F ? 0.068 : 0.078, 0.19, khaki, 0, -0.10, 0, 8);
      cyl(kn, F ? 0.076 : 0.088, F ? 0.072 : 0.084, 0.055, leatherLt, 0, -0.21, 0, 8);
      cyl(kn, F ? 0.068 : 0.078, F ? 0.060 : 0.068, 0.21, leather, 0, -0.33, 0, 8);
      box(kn, F ? 0.115 : 0.135, 0.085, F ? 0.24 : 0.27, leather, 0, -0.45, 0.055);
      A[k].hp = hp;
      A[k].kn = kn;
    });

    // Independent body proportions. Capture original transforms so sliders can
    // update the same rig live without rebuilding or disturbing its animation joints.
    const captureBodyMeshes = group => group.children.filter(o => o.isMesh).map(mesh => ({
      mesh, scale: mesh.scale.clone(), position: mesh.position.clone()
    }));
    const bodyShapeParts = {
      chest: captureBodyMeshes(torso),
      waist: captureBodyMeshes(hips),
      arms: ['R','L'].flatMap(k => [...captureBodyMeshes(A[k].sh), ...captureBodyMeshes(A[k].el)]),
      legs: ['R','L'].flatMap(k => [...captureBodyMeshes(A[k].hp), ...captureBodyMeshes(A[k].kn)])
    };
    const shoulderBase = { R: J.shR.position.x, L: J.shL.position.x };
    function applyBodyProportions(values = {}) {
      const factor = (key) => THREE.MathUtils.clamp(Number(values[key]) || 1, 0.72, 1.38);
      const chestWidth = factor('chestWidth');
      const waistWidth = factor('waistWidth');
      const shoulderWidth = factor('shoulderWidth');
      const armThickness = factor('armThickness');
      const legThickness = factor('legThickness');
      const apply = (parts, width) => parts.forEach(part => {
        part.mesh.scale.copy(part.scale);
        part.mesh.position.copy(part.position);
        part.mesh.scale.x *= width;
        part.mesh.scale.z *= width;
        part.mesh.position.x *= width;
        part.mesh.position.z *= width;
      });
      apply(bodyShapeParts.chest, chestWidth);
      apply(bodyShapeParts.waist, waistWidth);
      apply(bodyShapeParts.arms, armThickness);
      apply(bodyShapeParts.legs, legThickness);
      J.shR.position.x = shoulderBase.R * shoulderWidth;
      J.shL.position.x = shoulderBase.L * shoulderWidth;
    }
    applyBodyProportions(opt.bodyProportions || {});

    // --- CLASS WEAPONS, ARMOR & GEAR TIERS (1–5) ---
    const fxAnchors = {
      knife: null,
      swordTip: null,
      tip: null,
      arrow: null,
      arrowMid: null,
      bowG: null,
      setBowInHand: null,
      bowRoot: null,
      bowR: 0.42,
      bowString: null
    };

    let weaponSheathedOverride = null;
    let handWeapon = null;
    let handWeaponHome = null;
    const registerHandWeapon = g => {
      handWeapon = g;
      handWeaponHome = {
        parent: g.parent,
        position: g.position.clone(),
        quaternion: g.quaternion.clone(),
        scale: g.scale.clone()
      };
    };
    const moveHandWeapon = sheathed => {
      if (!handWeapon || !handWeaponHome) return;
      if (sheathed) {
        torso.add(handWeapon);
        if (K) {
          handWeapon.position.set(0.22, 0.10, -0.255);
          handWeapon.rotation.set(0.04, 0, -0.52);
        } else {
          handWeapon.position.set(0.19, 0.12, -0.275);
          handWeapon.rotation.set(0.08, 0, -0.12);
        }
      } else {
        handWeaponHome.parent.add(handWeapon);
        handWeapon.position.copy(handWeaponHome.position);
        handWeapon.quaternion.copy(handWeaponHome.quaternion);
        handWeapon.scale.copy(handWeaponHome.scale);
      }
    };

    // Throwing knife (used by Starter, Knight & Archer)
    const throwHand = R ? A.R.hd : A.L.hd;
    const kf = grp(throwHand, 0, 0, 0);
    kf.rotation.x = Math.PI;
    kf.visible = false;
    box(kf, 0.028, 0.07, 0.018, leather, 0, 0.02, 0);
    box(kf, 0.032, 0.19, 0.008, mat(0xdfe5ec, 0.25, 0.78), 0, 0.15, 0);
    fxAnchors.knife = kf;

    function buildSword(tempered) {
      const g = grp(A.R.hd, 0, 0, 0);
      g.rotation.x = 1.5;
      const bladeMat = tempered ? mat(0xdfe5ec, 0.22, 0.82) : mat(0x7a6150, 0.78, 0.35);
      const guardMat = tempered ? gold : darkMetal;
      cyl(g, 0.021, 0.021, 0.21, darkMetal, 0, 0, 0, 7);
      box(g, 0.20, 0.032, 0.048, guardMat, 0, 0.125, 0);
      box(g, 0.056, 0.84, 0.014, bladeMat, 0, 0.56, 0);
      const tipCone = mesh(g, new THREE.ConeGeometry(0.03, 0.11, 4), bladeMat, 0, 1.03, 0);
      tipCone.rotation.y = 0.785;
      ball(g, 0.028, guardMat, 0, -0.115, 0);
      fxAnchors.swordTip = grp(g, 0, 0.96, 0);
      registerHandWeapon(g);
    }

    function buildWand() {
      const g = grp(A.R.hd, 0, 0, 0);
      g.rotation.x = 1.5;
      cyl(g, 0.011, 0.019, 0.42, wood, 0, 0.16, 0, 6);
      ball(g, 0.028, mat(0x9fe8ff, 0.2, 0.3, 0x226a80), 0, 0.38, 0, 1);
      fxAnchors.tip = grp(g, 0, 0.41, 0);
      registerHandWeapon(g);
    }

    function buildStaff(isArchmage) {
      // Staff held vertically in right hand: top orb at +0.76, bottom base ferrule at -0.94
      const g = grp(A.R.hd, 0, 0, 0);
      cyl(g, 0.024, 0.029, 1.66, wood, 0, -0.09, 0, 8);
      // Ground-contact iron/brass butt cap at bottom of staff (-0.92)
      cyl(g, 0.030, 0.022, 0.08, isArchmage ? gold : darkMetal, 0, -0.91, 0, 8);
      const crystalMat = mat(isArchmage ? 0xffc84a : 0x7ad0e0, 0.2, 0.3, isArchmage ? 0xaa6a10 : 0x1a6a7a);
      ball(g, isArchmage ? 0.115 : 0.078, crystalMat, 0, 0.78, 0, 1);
      if (isArchmage) {
        tor(g, 0.165, 0.014, gold, 0, 0.78, 0).rotation.x = 1.15;
        tor(g, 0.165, 0.014, gold, 0, 0.78, 0).rotation.y = 1.15;
      } else {
        ball(g, 0.056, wood, 0, 0.67, 0);
      }
      fxAnchors.tip = grp(g, 0, 0.78, 0);
      registerHandWeapon(g);
    }

    function buildBow(radius) {
      // Bow held in Left hand (A.L.hd), oriented vertically in world space when aiming
      const g = grp(A.L.hd, 0, 0, 0);
      g.rotation.set(Math.PI / 2, 0, 0);
      const b = grp(g, 0, 0, -radius * 0.86);
      const limb = tor(b, radius, 0.016, leather, 0, 0, 0, Math.PI);
      limb.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
      // Grip wrap
      cyl(b, 0.024, 0.024, 0.14, darkMetal, 0, 0, radius, 7);

      // Two-segment flexing bowstring so drawing pulls string center backward!
      const strMat = new THREE.LineBasicMaterial({ color: 0xf0e7d0 });
      const strGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, radius, 0),
        new THREE.Vector3(0, 0, -0.26),
        new THREE.Vector3(0, -radius, 0)
      ]);
      const strLine = new THREE.Line(strGeo, strMat);
      b.add(strLine);
      fxAnchors.bowString = strLine;

      // Nocked arrow resting on bow shelf & string (its nock end rides the string as it is drawn)
      const ar = grp(b, 0, 0, 0);
      ar.visible = false;
      cyl(ar, 0.007, 0.007, 1.10, mat(0xcdb98a, 0.7), 0, 0.015, 0.30, 5).rotation.x = Math.PI / 2;
      const headCone = mesh(ar, new THREE.ConeGeometry(0.019, 0.075, 4), steel, 0, 0.015, 0.885);
      headCone.rotation.x = Math.PI / 2;
      // Fletching feathers at nock
      box(ar, 0.032, 0.004, 0.06, mat(0xb83838, 0.8), 0, 0.015, -0.19);
      fxAnchors.arrow = ar;
      fxAnchors.arrowMid = grp(ar, 0, 0.015, 0.30);
      fxAnchors.bowRoot = b;
      fxAnchors.bowR = radius;

      // Relaxed = bow slung flat across the back; aiming = bow in the left hand
      const bY = new THREE.Vector3(0.30, 0.95, 0), bZ = new THREE.Vector3(-0.95, 0.30, 0);
      const bX = new THREE.Vector3().crossVectors(bY, bZ);
      const backQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bX, bY, bZ));
      const backPos = new THREE.Vector3(0.02, 0.24, -0.40).addScaledVector(bZ, 0.86 * radius);
      fxAnchors.bowG = g;
      let inHand = true;
      fxAnchors.setBowInHand = want => {
        if (want === inHand) return;
        inHand = want;
        if (want) { A.L.hd.add(g); g.position.set(0, 0, 0); g.rotation.set(Math.PI / 2, 0, 0); }
        else { torso.add(g); g.position.copy(backPos); g.quaternion.copy(backQ); }
      };
      fxAnchors.setBowInHand(false);
    }

    const addHood = hex => {
      const m = mat(hex, 0.88, 0.05);
      m.side = THREE.DoubleSide;
      const cowl = mesh(head, new THREE.SphereGeometry(F ? 0.188 : 0.198, 12, 8, Math.PI * 0.78, Math.PI * 1.44, 0, Math.PI * 0.74), m, 0, 0.22, -0.02);
      cowl.scale.z = 1.12;
      cyl(torso, F ? 0.18 : 0.21, F ? 0.25 : 0.29, 0.14, m, 0, 0.56, 0, 8).scale.z = 0.82;
    };

    const addCape = (w, h, hex, yTop) => {
      const m = mat(hex, 0.88, 0.05);
      m.side = THREE.DoubleSide;
      const p = mesh(torso, new THREE.PlaneGeometry(w, h), m, 0, yTop - h / 2, -0.21);
      p.rotation.x = 0.09;
      return p;
    };

    // --- KNIGHT PROGRESSION (TIERS 1–5) ---
    if (K) {
      if (tier >= 1) buildSword(tier >= 2);
      if (tier >= 3) {
        cyl(torso, F ? 0.24 : 0.295, F ? 0.19 : 0.23, 0.31, steel, 0, 0.38, 0, 8).scale.z = 0.76;
        for (const k of ['R', 'L']) {
          cyl(A[k].el, F ? 0.062 : 0.074, F ? 0.054 : 0.064, 0.17, steel, 0, -0.18, 0, 7);
          ball(A[k].el, F ? 0.054 : 0.065, steel, 0, -0.29, 0.01);
        }
      }
      if (tier >= 4) {
        const royalBlue = mat(0x24305a, 0.82, 0.08);
        cyl(torso, F ? 0.265 : 0.325, F ? 0.205 : 0.245, 0.48, steel, 0, 0.35, 0, 8).scale.z = 0.80;
        tor(torso, F ? 0.22 : 0.26, 0.018, gold, 0, 0.12, 0).rotation.x = Math.PI / 2;
        cyl(hips, F ? 0.22 : 0.245, F ? 0.25 : 0.275, 0.20, steel, 0, -0.11, 0, 8).scale.z = 0.84;
        cyl(torso, 0.12, 0.15, 0.09, steel, 0, 0.57, 0, 8);
        // Royal tabard & gold trim
        box(torso, 0.24, 0.56, 0.022, royalBlue, 0, 0.16, F ? 0.185 : 0.225);
        box(torso, 0.24, 0.56, 0.022, royalBlue, 0, 0.16, F ? -0.185 : -0.225);
        box(torso, 0.045, 0.54, 0.026, gold, 0, 0.16, F ? 0.19 : 0.23);
        for (const k of ['R', 'L']) {
          ball(A[k].sh, F ? 0.125 : 0.148, steel, 0, 0.02, 0, 1).scale.y = 0.82;
          cyl(A[k].el, F ? 0.072 : 0.084, F ? 0.06 : 0.07, 0.24, steel, 0, -0.13, 0, 7);
          cyl(A[k].hp, F ? 0.108 : 0.126, F ? 0.088 : 0.102, 0.42, steel, 0, -0.22, 0, 8);
          ball(A[k].kn, 0.078, gold, 0, 0, 0.045);
          cyl(A[k].kn, F ? 0.088 : 0.102, F ? 0.068 : 0.078, 0.38, steel, 0, -0.22, 0, 8);
          box(A[k].kn, F ? 0.125 : 0.145, 0.09, F ? 0.25 : 0.28, steel, 0, -0.45, 0.06);
        }
      }
      if (tier >= 5) {
        // Great Knight's Helm + Plume (hides hair cleanly)
        cyl(head, 0.165, 0.175, 0.21, steel, 0, 0.18, -0.01, 8).scale.z = 1.1;
        mesh(head, new THREE.ConeGeometry(0.175, 0.20, 8), steel, 0, 0.37, -0.01).scale.z = 1.1;
        box(head, 0.21, 0.03, 0.036, darkMetal, 0, 0.20, 0.165);
        box(head, 0.03, 0.17, 0.04, gold, 0, 0.18, 0.17);
        box(head, 0.042, 0.14, 0.24, mat(0x24305a, 0.8), 0, 0.45, -0.04);
        hairRoot.visible = false;
        hairDrape.visible = false;
      }
    }

    // --- MAGE PROGRESSION (TIERS 1–5) ---
    if (M) {
      if (tier === 1) buildWand();
      if (tier >= 2) buildStaff(tier >= 5);
      if (tier >= 2) {
        const robeHex = tier >= 3 ? 0x2f3f6b : 0x77747c;
        const robeMat = mat(robeHex, 0.88, 0.05);
        cyl(torso, F ? 0.23 : 0.275, F ? 0.39 : 0.43, 1.48, robeMat, 0, -0.22, 0, 10).scale.z = 0.84;
        for (const k of ['R', 'L']) {
          cyl(A[k].sh, F ? 0.105 : 0.122, F ? 0.15 : 0.17, 0.32, robeMat, 0, -0.17, 0, 8);
          cyl(A[k].el, F ? 0.095 : 0.11, F ? 0.11 : 0.125, 0.07, mat(0xcdb98a, 0.8), 0, -0.02, 0, 8);
        }
        if (tier >= 5) {
          cyl(torso, F ? 0.395 : 0.435, F ? 0.395 : 0.435, 0.045, gold, 0, -0.94, 0, 10).scale.z = 0.84;
        }
      }
      if (tier >= 3) addHood(0x2f3f6b);
      if (tier >= 4) {
        cyl(torso, F ? 0.26 : 0.295, F ? 0.28 : 0.315, 0.075, leather, 0, 0.08, 0, 10).scale.z = 0.84;
        box(torso, 0.10, 0.11, 0.07, leather, 0.26, 0.01, 0.08);
        box(torso, 0.10, 0.11, 0.07, leather, -0.26, 0.01, 0.08);
        // Spellbook at hip
        box(torso, 0.17, 0.22, 0.055, mat(0x6b2a30, 0.75), 0.29, -0.16, 0.05);
        const sash = box(torso, 0.085, 0.72, 0.02, mat(0xb8944a, 0.55, 0.35), 0.04, 0.32, F ? 0.195 : 0.225);
        sash.rotation.z = 0.55;
        cyl(torso, F ? 0.24 : 0.28, F ? 0.36 : 0.41, 0.15, mat(0x3d5290, 0.86), 0, 0.50, 0, 10);
      }
      if (tier >= 5) {
        addCape(0.72, 1.24, 0x2a3868, 0.54);
        tor(head, 0.152, 0.011, gold, 0, 0.29, -0.01).rotation.x = Math.PI / 2;
        ball(head, 0.026, mat(0x9fe8ff, 0.2, 0.3, 0x226a80), 0, 0.29, 0.145);
      }
    }

    // --- ARCHER PROGRESSION (TIERS 1–5) ---
    if (R) {
      if (tier >= 1) buildBow(tier >= 4 ? 0.58 : 0.42);
      // Arrow quiver ("bucket") on the back, tilted toward the draw (right) shoulder - every archer tier
      const q = grp(torso, -0.05, 0.27, -0.27);
      q.rotation.z = 0.40;
      cyl(q, 0.088, 0.074, 0.44, leather, 0, 0, 0, 8);
      tor(q, 0.088, 0.012, darkMetal, 0, 0.21, 0).rotation.x = Math.PI / 2;
      tor(q, 0.075, 0.012, darkMetal, 0, -0.20, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) {
        const ax = (i % 3 - 1) * 0.036, az = (i < 3 ? -0.022 : 0.026);
        cyl(q, 0.006, 0.006, 0.30, mat(0xcdb98a, 0.7), ax, 0.27 + (i % 2) * 0.03, az, 4);
        box(q, 0.03, 0.004, 0.045, mat(i % 2 ? 0xb34040 : 0xe8e0c8, 0.8), ax, 0.40 + (i % 2) * 0.03, az);
      }
      if (tier >= 2) {
        cyl(torso, F ? 0.245 : 0.298, F ? 0.19 : 0.23, 0.39, leather, 0, 0.35, 0, 8).scale.z = 0.76;
        box(torso, 0.055, 0.48, 0.02, darkMetal, 0.08, 0.36, F ? 0.175 : 0.21).rotation.z = 0.5;
        // Left forearm archer bracer
        cyl(A.L.el, F ? 0.064 : 0.076, F ? 0.054 : 0.064, 0.15, darkMetal, 0, -0.18, 0, 7);
      }
      if (tier >= 3) {
        addHood(0x35523a);
        addCape(0.64, 0.86, 0x35523a, 0.54);
        if (tier >= 5) tor(q, 0.065, 0.011, gold, 0, 0.23, 0).rotation.x = Math.PI / 2;
      }
      if (tier >= 4) {
        const fur = mat(0xd9d4c7, 0.95, 0);
        tor(torso, F ? 0.165 : 0.185, 0.048, fur, 0, 0.55, 0).rotation.x = Math.PI / 2;
        for (const k of ['R', 'L']) {
          cyl(A[k].kn, F ? 0.084 : 0.096, F ? 0.072 : 0.082, 0.24, leather, 0, -0.31, 0, 8);
          cyl(A[k].kn, F ? 0.098 : 0.11, F ? 0.086 : 0.096, 0.09, fur, 0, -0.21, 0, 8);
        }
      }
      if (tier >= 5) {
        cyl(torso, F ? 0.22 : 0.25, F ? 0.34 : 0.38, 0.18, mat(0x4a3a26, 0.88), 0, 0.50, 0, 10);
        tor(torso, F ? 0.28 : 0.31, 0.042, mat(0xd9d4c7, 0.95, 0), 0, 0.41, 0).rotation.x = Math.PI / 2;
        mesh(head, new THREE.ConeGeometry(0.175, 0.15, 8), mat(0x35523a, 0.88), 0, 0.36, -0.01).scale.z = 1.1;
        tor(head, 0.162, 0.018, leather, 0, 0.29, -0.01).rotation.x = Math.PI / 2;
        const feather = cyl(head, 0.01, 0.01, 0.28, mat(0xe8e0c8, 0.7), 0.12, 0.39, -0.02, 3);
        feather.rotation.z = -0.68;
        ball(head, 0.026, mat(0xb34040, 0.7), 0.20, 0.48, -0.02);
      }
    }

    // --- FULL-BODY COLLISION SOLVER & HITBOX RIG ---
    const colliderSpecs = [
      { name: 'heelL',    joint: J.knL,   offset: new THREE.Vector3(0, -0.445, -0.02), radius: 0.052 },
      { name: 'toeL',     joint: J.knL,   offset: new THREE.Vector3(0, -0.445,  0.12), radius: 0.048 },
      { name: 'heelR',    joint: J.knR,   offset: new THREE.Vector3(0, -0.445, -0.02), radius: 0.052 },
      { name: 'toeR',     joint: J.knR,   offset: new THREE.Vector3(0, -0.445,  0.12), radius: 0.048 },
      { name: 'kneeL',    joint: J.knL,   offset: new THREE.Vector3(0, -0.02,   0.02), radius: 0.085 },
      { name: 'kneeR',    joint: J.knR,   offset: new THREE.Vector3(0, -0.02,   0.02), radius: 0.085 },
      { name: 'pelvis',   joint: hips,    offset: new THREE.Vector3(0, -0.03,   0.00), radius: F ? 0.165 : 0.18 },
      { name: 'abdomen',  joint: torso,   offset: new THREE.Vector3(0,  0.16,   0.00), radius: F ? 0.155 : 0.175 },
      { name: 'chest',    joint: torso,   offset: new THREE.Vector3(0,  0.39,   0.00), radius: F ? 0.175 : 0.195 },
      { name: 'head',     joint: head,    offset: new THREE.Vector3(0,  0.22,   0.00), radius: 0.155 },
      { name: 'shoulderL',joint: J.shL,   offset: new THREE.Vector3(0, -0.02,   0.00), radius: 0.095 },
      { name: 'shoulderR',joint: J.shR,   offset: new THREE.Vector3(0, -0.02,   0.00), radius: 0.095 },
      { name: 'elbowL',   joint: J.elL,   offset: new THREE.Vector3(0, -0.02,   0.00), radius: 0.065 },
      { name: 'elbowR',   joint: J.elR,   offset: new THREE.Vector3(0, -0.02,   0.00), radius: 0.065 },
      { name: 'handL',    joint: J.elL,   offset: new THREE.Vector3(0, -0.29,   0.01), radius: 0.055 },
      { name: 'handR',    joint: J.elR,   offset: new THREE.Vector3(0, -0.29,   0.01), radius: 0.055 }
    ];

    const hitboxGroup = new THREE.Group();
    hitboxGroup.visible = false;
    root.add(hitboxGroup);

    const hbMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.55
    });

    const colliders = colliderSpecs.filter(spec => spec.joint && spec.joint.matrixWorld).map(spec => {
      const debugMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(spec.radius, 1), hbMat);
      hitboxGroup.add(debugMesh);
      return {
        name: spec.name,
        joint: spec.joint,
        offset: spec.offset,
        radius: spec.radius,
        worldPos: new THREE.Vector3(),
        debugMesh
      };
    });

    const _tmpVec = new THREE.Vector3();
    let lowestClearance = 0;

    function resolveFloorCollision(floorY = 0) {
      root.position.y = 0;
      root.updateMatrixWorld(true);

      let minBottomY = Infinity;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        c.worldPos.copy(c.offset).applyMatrix4(c.joint.matrixWorld);
        const bottomY = c.worldPos.y - c.radius;
        if (bottomY < minBottomY) minBottomY = bottomY;
      }

      const lift = floorY - minBottomY;
      root.position.y = lift;
      root.updateMatrixWorld(true);

      lowestClearance = Infinity;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        c.worldPos.copy(c.offset).applyMatrix4(c.joint.matrixWorld);
        const clr = c.worldPos.y - c.radius - floorY;
        if (clr < lowestClearance) lowestClearance = clr;

        if (hitboxGroup.visible) {
          _tmpVec.copy(c.worldPos);
          root.worldToLocal(_tmpVec);
          c.debugMesh.position.copy(_tmpVec);
        }
      }

      const headPitch = Math.abs(P.root[0]);
      if (headPitch > 0.6) {
        hairDrape.rotation.x = Math.min(1.15, (headPitch - 0.6) * 0.85);
      } else {
        hairDrape.rotation.x += (0 - hairDrape.rotation.x) * 0.2;
      }
    }

    // --- ANIMATION & CLASS COMBAT SYSTEM ---
    const HIP_Y = 1.03;
    const base = {
      shR: [-0.14, 0, -0.14],
      elR: [-0.32, 0, 0],
      shL: [-0.14, 0, 0.14],
      elL: [-0.32, 0, 0],
      hipL: [-0.04, 0, 0.03],
      hipR: [0.04, 0, -0.03],
      knL: [0.08, 0, 0],
      knR: [0.08, 0, 0],
      hips: [0, 0, 0],
      torso: [0.03, 0, 0],
      head: [0, 0, 0],
      root: [0, 0, 0],
      y: [0, 0, 0],
      // ik: [weight, drawFraction, 0] -> archer draw hand is solved onto the bowstring when weight > 0
      ik: [0, 0, 0]
    };

    const P = JSON.parse(JSON.stringify(base));

    const staggerSeq = [
      [0.16, 24, { torso: [-0.48, 0.28, -0.12], head: [-0.38, -0.15, 0], shR: [0.35, 0, -0.85], elR: [-0.7, 0, 0], shL: [0.25, 0, 0.85], elL: [-0.7, 0, 0], hipR: [0.45, 0, 0], knR: [0.45, 0, 0], hipL: [-0.3, 0, 0], knL: [0.35, 0, 0], y: [-0.06, 0, 0] }],
      [0.24, 14, { torso: [0.36, -0.18, 0.10], head: [0.28, 0.1, 0.15], shR: [-0.5, 0, -0.45], elR: [-1.1, 0, 0], shL: [-0.4, 0, 0.45], elL: [-1.1, 0, 0], hipL: [-0.55, 0, 0], knL: [0.75, 0, 0], hipR: [0.2, 0, 0], knR: [0.65, 0, 0], y: [-0.18, 0, 0] }],
      [0.32, 10, { torso: [0.12, 0.05, 0], head: [0.08, 0, 0], knL: [0.28, 0, 0], knR: [0.28, 0, 0], hipL: [-0.18, 0, 0], hipR: [-0.12, 0, 0], y: [-0.07, 0, 0] }]
    ];

    const fallSeq = [
      [0.18, 18, { torso: [-0.35, 0, 0.12], head: [-0.3, 0, 0], knL: [0.65, 0, 0], knR: [0.65, 0, 0], hipL: [-0.35, 0, 0], hipR: [-0.35, 0, 0], y: [-0.18, 0, 0], shR: [-0.4, 0, -0.9], shL: [-0.4, 0, 0.9] }],
      [0.35, 11, { root: [-1.52, 0, 0.14], y: [-0.84, 0, 0], torso: [0.12, 0.08, 0], head: [0.22, -0.15, 0.1], shR: [-0.25, 0, -1.15], elR: [-0.55, 0, 0], shL: [-0.35, 0, 1.05], elL: [-0.65, 0, 0], hipL: [-0.25, 0, 0.18], knL: [0.42, 0, 0], hipR: [-0.1, 0, -0.14], knR: [0.22, 0, 0] }],
      [1.20, 7,  { root: [-1.54, 0, 0.16], y: [-0.85, 0, 0], torso: [0.08, 0.1, 0], head: [0.18, -0.2, 0.14], shR: [-0.15, 0, -1.25], elR: [-0.45, 0, 0], shL: [-0.2, 0, 1.15], elL: [-0.5, 0, 0], hipL: [-0.3, 0, 0.22], knL: [0.55, 0, 0], hipR: [-0.08, 0, -0.16], knR: [0.18, 0, 0] }],
      [0.45, 8,  { root: [-0.45, 0, 0], y: [-0.36, 0, 0], hipL: [-1.35, 0, 0], knL: [1.75, 0, 0], hipR: [-0.35, 0, 0], knR: [1.45, 0, 0], torso: [0.65, 0, 0], shR: [-0.6, 0, -0.3], elR: [-0.9, 0, 0] }]
    ];

    const deadPose = {
      root: [1.54, 0.18, 0.22],
      y: [-0.84, 0, 0],
      hips: [0, 0.12, 0.15],
      torso: [0.12, -0.18, 0.12],
      head: [-0.22, 0.45, 0.28],
      shR: [-2.35, -0.25, -0.45],
      elR: [-0.85, 0, 0],
      shL: [-0.45, 0.35, 0.95],
      elL: [-1.15, 0, 0],
      hipL: [-0.35, 0, 0.24],
      knL: [0.68, 0, 0],
      hipR: [-0.06, 0, -0.12],
      knR: [0.15, 0, 0]
    };

    // Archer shot keyframes (standing or crouched). Body yaw is shared so the pose is always side-on.
    function archerShotKeys(crouched) {
      const stand = { y: [-0.02, 0, 0], hipL: [-0.08, 0, 0.20], knL: [0.10, 0, 0], hipR: [-0.04, 0, -0.20], knR: [0.10, 0, 0] };
      const legs = crouched
        ? { y: [-0.38, 0, 0], hipL: [-1.05, 0, 0.30], knL: [1.55, 0, 0], hipR: [-0.78, 0, -0.30], knR: [1.45, 0, 0] }
        : stand;
      // chest yaw is exactly -90deg (hips -1.15, torso -0.42) so the shoulder line points at the target
      const body = (el, extra) => Object.assign({
        hips: [crouched ? 0.06 : 0, -1.15, 0],
        torso: [crouched ? 0.02 : 0, -0.42, 0],
        head: [0.14, 1.50, 0],
        shL: [-(Math.PI / 2 + el), Math.PI / 2, 0],
        elL: [0, 0, 0]
      }, legs, extra || {});
      // ik = [weight, drawFraction, quiverBlend]  (quiverBlend 1 = right hand reaches behind the shoulder)
      const K = (t, el, ik, pull, extra) => [t, body(el, Object.assign({ ik }, extra || {})), pull];
      // relaxed, front-facing, bow on the back
      const relaxed = t => [t, {
        hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0],
        shL: [0.02, 0, 0.14], elL: [-0.12, 0, 0], shR: [0.02, 0, -0.14], elR: [-0.12, 0, 0],
        hipL: [0, 0, 0.03], knL: [0.04, 0, 0], hipR: [0, 0, -0.03], knR: [0.04, 0, 0], y: [0, 0, 0],
        ik: [0, 0.30, 0]
      }, 0.30];
      return [
        relaxed(0.00),                                           // relaxed, bow slung on the back
        K(0.40, -0.60, [1, 0.30, 1], 0.30),                      // turn side-on, reach back over the shoulder for the bow
        K(0.70, -0.60, [0, 0.30, 0], 0.30),                      // bow now in the left hand, held low
        K(0.95, -0.55, [1, 0.30, 1], 0.30),                      // reach back to the quiver for an arrow
        K(1.20, -0.50, [1, 0.30, 0], 0.30),                      // arrow nocked on the string
        K(1.50, -0.02, [1, 0.60, 0], 0.60),                      // raise the bow, start the draw
        K(1.85,  0.00, [1, 1.00, 0], 1.00, { head: [0.16, 1.52, 0] }),   // full draw
        K(2.15,  0.01, [1, 1.00, 0], 1.00, { head: [0.16, 1.52, 0] }),   // hold & aim
        K(2.23,  0.00, [1, 1.32, 0], 0.00, { torso: [crouched ? 0.02 : 0, -0.48, 0] }), // release
        K(2.55,  0.00, [1, 1.18, 0], 0.00),                      // follow-through
        K(2.95, -0.60, [0, 0.30, 0], 0.30, { shR: [-0.1, 0, -0.14], elR: [-0.12, 0, 0] }), // lower the bow
        relaxed(3.50)                                            // bow back on the back, relaxed
      ];
    }

    // Class Combat Action Keyframes:
    // Each keyframe: [time, overrideObj, stringPull0to1]
    const COMBAT_ACTS = {
      // Unarmed three-hit combo from the character fight builder.
      punch1: { d: 0.34, evTime: 99, keys: [[0, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0] }, 0], [0.14, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-1.5, -0.1, 0], elL: [-0.05, 0, 0], torso: [0.1, -0.45, 0], head: [-0.06, 0.315, 0] }, 0], [0.19, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-1.5, -0.1, 0], elL: [-0.05, 0, 0], torso: [0.1, -0.45, 0], head: [-0.06, 0.315, 0] }, 0], [0.34, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0] }, 0]] },
      punch2: { d: 0.4, evTime: 99, keys: [[0, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0] }, 0], [0.16, { shR: [-1.5, 0.1, 0], elR: [-0.05, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0.55, 0], head: [-0.06, -0.385, 0] }, 0], [0.22, { shR: [-1.5, 0.1, 0], elR: [-0.05, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0.55, 0], head: [-0.06, -0.385, 0] }, 0], [0.4, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0] }, 0]] },
      punch3: { d: 0.6, evTime: 99, keys: [[0, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0], hipR: [0, 0, 0], knR: [0.05, 0, 0] }, 0], [0.24, { shR: [-0.7, 0, -0.7], elR: [-1.2, 0, 0], shL: [-0.7, 0, 0.7], elL: [-1.2, 0, 0], torso: [0.1, -0.5, 0], head: [-0.06, 0.35, 0], hipR: [-1.5, 0, -0.35], knR: [0.15, 0, 0] }, 0], [0.33, { shR: [-0.7, 0, -0.7], elR: [-1.2, 0, 0], shL: [-0.7, 0, 0.7], elL: [-1.2, 0, 0], torso: [0.1, -0.5, 0], head: [-0.06, 0.35, 0], hipR: [-1.5, 0, -0.35], knR: [0.15, 0, 0] }, 0], [0.6, { shR: [-0.6, 0.3, -0.05], elR: [-1.9, 0, 0], shL: [-0.6, -0.3, 0.05], elL: [-1.9, 0, 0], torso: [0.1, 0, 0], head: [-0.06, 0.0, 0], hipR: [0, 0, 0], knR: [0.05, 0, 0] }, 0]] },
      // 3-Stage Diagonal Overhead Slash (Knight)
      slash: {
        d: 0.78,
        evTime: 0.30,
        keys: [
          [0.00, { shR: [-0.42, 0.1, -0.22], elR: [-0.85, 0, 0], shL: [-0.25, 0, 0.32], elL: [-0.55, 0, 0], torso: [0.06, 0.22, 0], head: [-0.04, -0.18, 0] }, 0],
          [0.20, { shR: [-2.35, -0.25, -0.35], elR: [-0.42, 0, 0], shL: [-0.45, 0.2, 0.55], elL: [-0.75, 0, 0], torso: [-0.18, -0.45, -0.06], head: [0.08, 0.35, 0] }, 0],
          [0.34, { shR: [-0.35, 0.32, 0.28], elR: [-0.22, 0, 0], shL: [0.25, -0.2, 0.48], elL: [-0.45, 0, 0], torso: [0.28, 0.55, 0.08], head: [-0.14, -0.42, 0] }, 0],
          [0.54, { shR: [-0.15, 0.25, 0.22], elR: [-0.35, 0, 0], shL: [0.12, 0, 0.38], elL: [-0.45, 0, 0], torso: [0.18, 0.35, 0.04], head: [-0.08, -0.25, 0] }, 0],
          [0.78, { shR: [-0.42, 0.1, -0.22], elR: [-0.85, 0, 0], shL: [-0.25, 0, 0.32], elL: [-0.55, 0, 0], torso: [0.06, 0.22, 0], head: [-0.04, -0.18, 0] }, 0]
        ]
      },
      // Throwing Knife (Starter, Knight, Archer)
      knife: {
        d: 0.78,
        evTime: 0.36,
        keys: R ? [
          [0.00, { shR: [-0.3, 0, -0.2], elR: [-0.6, 0, 0], torso: [0.04, 0, 0], ik: [0, 0, 0] }, 0],
          [0.24, { shR: [-2.45, -0.15, -0.25], elR: [-1.45, 0, 0], shL: [-0.45, 0.2, 0.35], elL: [-0.4, 0, 0], torso: [-0.16, -0.48, 0], head: [0.06, 0.38, 0], ik: [0, 0, 0] }, 0],
          [0.38, { shR: [-0.85, 0.22, 0.12], elR: [-0.15, 0, 0], shL: [0.25, 0, 0.45], elL: [-0.5, 0, 0], torso: [0.26, 0.44, 0], head: [-0.12, -0.35, 0], ik: [0, 0, 0] }, 0],
          [0.78, { shR: [-0.3, 0, -0.2], elR: [-0.6, 0, 0], torso: [0.04, 0, 0], ik: [0, 0, 0] }, 0]
        ] : [
          [0.00, { shL: [-0.3, 0, 0.2], elL: [-0.6, 0, 0], torso: [0.04, 0, 0] }, 0],
          [0.24, { shL: [-2.45, 0.15, 0.25], elL: [-1.45, 0, 0], shR: [-0.45, -0.2, -0.35], elR: [-0.4, 0, 0], torso: [-0.16, 0.48, 0], head: [0.06, -0.38, 0] }, 0],
          [0.38, { shL: [-0.85, -0.22, -0.12], elL: [-0.15, 0, 0], shR: [0.25, 0, -0.45], elR: [-0.5, 0, 0], torso: [0.26, -0.44, 0], head: [-0.12, 0.35, 0] }, 0],
          [0.78, { shL: [-0.3, 0, 0.2], elL: [-0.6, 0, 0], torso: [0.04, 0, 0] }, 0]
        ]
      },
      // Archer draw & release (side-on stance like the reference clips).
      // Chest is turned ~83deg so the shoulder line points at the target; the bow arm (left) is straight
      // along the arrow; the draw hand is solved by IK onto the bowstring, elbow raised & back.
      // Per key: [time, pose, stringPull]. pose.ik = [weight, drawFraction (hand), 0]
      shoot: {
        d: 3.5,
        evTime: 2.23,
        keys: archerShotKeys(false)
      },
      // Same shot from a low crouch (knees bent, torso upright)
      shootc: {
        d: 3.5,
        evTime: 2.23,
        keys: archerShotKeys(true)
      },
      // Mage Fireball Cast
      fire: {
        d: 0.95,
        evTime: 0.40,
        keys: [
          [0.00, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0],
          [0.24, { shR: [-2.15, -0.15, -0.22], elR: [-0.35, 0, 0], shL: [-1.15, 0.2, 0.42], elL: [-0.45, 0, 0], torso: [-0.16, -0.28, 0], head: [-0.1, 0.2, 0] }, 0],
          [0.42, { shR: [-1.25, 0.12, -0.12], elR: [-0.15, 0, 0], shL: [-1.35, -0.15, 0.25], elL: [-0.25, 0, 0], torso: [0.22, 0.28, 0], head: [0.05, -0.2, 0] }, 0],
          [0.95, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0]
        ]
      },
      // Mage Frost Nova Slam
      frost: {
        d: 1.20,
        evTime: 0.56,
        keys: [
          [0.00, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0],
          [0.36, { shR: [-2.45, 0, -0.18], elR: [-0.25, 0, 0], shL: [-2.25, 0, 0.22], elL: [-0.3, 0, 0], torso: [-0.25, 0, 0], head: [-0.22, 0, 0] }, 0],
          [0.58, { shR: [-0.85, 0, -0.16], elR: [-0.35, 0, 0], shL: [-0.65, 0, 0.28], elL: [-0.45, 0, 0], torso: [0.34, 0, 0], head: [0.16, 0, 0], y: [-0.08, 0, 0], knL: [0.32, 0, 0], knR: [0.32, 0, 0] }, 0],
          [1.20, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0]
        ]
      },
      // Mage Lightning Bolt Call
      bolt: {
        d: 1.30,
        evTime: 0.66,
        keys: [
          [0.00, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0],
          [0.34, { shR: [-2.75, 0, -0.14], elR: [-0.15, 0, 0], shL: [-2.15, 0, 0.35], elL: [-0.28, 0, 0], torso: [-0.24, 0, 0], head: [-0.28, 0, 0] }, 0],
          [0.68, { shR: [-2.75, 0, -0.14], elR: [-0.15, 0, 0], shL: [-2.15, 0, 0.35], elL: [-0.28, 0, 0], torso: [-0.24, 0, 0], head: [-0.32, 0, 0] }, 0],
          [0.82, { shR: [-1.45, 0, -0.16], elR: [-0.22, 0, 0], shL: [-1.05, 0, 0.32], elL: [-0.35, 0, 0], torso: [0.22, 0, 0], head: [0.1, 0, 0] }, 0],
          [1.30, { shR: [-0.45, 0, -0.25], elR: [-0.85, 0, 0], torso: [0.02, 0, 0] }, 0]
        ]
      }
    };


    COMBAT_ACTS.slash2 = {
      d:0.78, evTime:0.30,
      keys:[
        [0.00,{shR:[-0.42,0.1,-0.22],elR:[-0.85,0,0],shL:[-0.25,0,0.32],elL:[-0.55,0,0],torso:[0.06,-0.22,0],head:[-0.04,0.18,0]},0],
        [0.20,{shR:[-2.10,0.35,-0.12],elR:[-0.38,0,0],shL:[-0.45,-0.2,0.48],elL:[-0.75,0,0],torso:[-0.12,0.62,0.02],head:[0.08,-0.28,0]},0],
        [0.34,{shR:[-0.18,-0.48,0.35],elR:[-0.18,0,0],shL:[0.22,0.25,0.42],elL:[-0.45,0,0],torso:[0.22,-0.62,-0.04],head:[-0.12,0.38,0]},0],
        [0.54,{shR:[-0.15,-0.30,0.26],elR:[-0.32,0,0],shL:[0.12,0,0.35],elL:[-0.45,0,0],torso:[0.16,-0.42,-0.02],head:[-0.08,0.22,0]},0],
        [0.78,{shR:[-0.42,0.1,-0.22],elR:[-0.85,0,0],shL:[-0.25,0,0.32],elL:[-0.55,0,0],torso:[0.06,-0.22,0],head:[-0.04,0.18,0]},0]
      ]
    };
    COMBAT_ACTS.slash3 = {
      d:0.78, evTime:0.30,
      keys:[
        [0.00,{shR:[-0.42,0.1,-0.22],elR:[-0.85,0,0],shL:[-0.25,0,0.32],elL:[-0.55,0,0],torso:[0.06,0.22,0],head:[-0.04,-0.18,0]},0],
        [0.20,{shR:[-2.45,0.18,-0.42],elR:[-0.40,0,0],shL:[-0.48,0.3,0.60],elL:[-0.72,0,0],torso:[-0.22,-0.12,0.04],head:[0.10,0.12,0]},0],
        [0.34,{shR:[-0.22,0.52,0.48],elR:[-0.20,0,0],shL:[0.30,-0.25,0.52],elL:[-0.42,0,0],torso:[0.32,0.35,0.10],head:[-0.16,-0.30,0]},0],
        [0.54,{shR:[-0.12,0.36,0.28],elR:[-0.30,0,0],shL:[0.14,0.08,0.40],elL:[-0.42,0,0],torso:[0.20,0.24,0.05],head:[-0.08,-0.18,0]},0],
        [0.78,{shR:[-0.42,0.1,-0.22],elR:[-0.85,0,0],shL:[-0.25,0,0.32],elL:[-0.55,0,0],torso:[0.06,0.22,0],head:[-0.04,-0.18,0]},0]
      ]
    };

    let seq = null;
    let dashState = null;
    let comboIndex = 0;
    let seqIdx = 0;
    let seqTimer = 0;
    let combatAct = null;
    let combatTimer = 0;
    let combatFired = false;
    let isDead = false;
    let clock = 0;

    function computeDashPose(dir, u) {
      const burst = Math.sin(Math.min(1, u / 0.78) * Math.PI);
      const dive = Math.pow(burst, 0.65);
      const recover = u > 0.72 ? (u - 0.72) / 0.28 : 0;
      if (dir === 'n' || dir === 'ne' || dir === 'nw') {
        const yawBank = dir === 'ne' ? -0.52 : dir === 'nw' ? 0.52 : 0;
        const rollBank = dir === 'ne' ? -0.26 : dir === 'nw' ? 0.26 : 0;
        return {
          hips: [0.14 * dive, yawBank * 0.75 * dive, rollBank * 0.65 * dive],
          torso: [0.76 * dive - 0.18 * recover, yawBank * 0.35 * dive, rollBank * 0.85 * dive],
          head: [-0.58 * dive + 0.14 * recover, -yawBank * 0.65 * dive, -rollBank * 0.45 * dive],
          hipL: [-1.08 * dive - 0.25 * recover, 0, 0.08 + rollBank * 0.2],
          knL: [1.42 * dive + 0.35 * recover, 0, 0],
          hipR: [0.92 * dive - 0.35 * recover, 0, -0.08 + rollBank * 0.15],
          knR: [0.34 * dive + 0.55 * recover, 0, 0],
          shR: [K && tier >= 1 ? -0.28 : 0.95 * dive, 0.15, -0.36 * dive - 0.14],
          elR: [K && tier >= 1 ? -1.15 : -0.45 * dive - 0.2, 0, 0],
          shL: [0.98 * dive, -0.15, 0.42 * dive + 0.14],
          elL: [-0.48 * dive - 0.2, 0, 0],
          y: [-0.22 * dive + 0.09 * Math.sin(u * Math.PI) - 0.12 * recover, 0, 0]
        };
      }
      if (dir === 'e' || dir === 'w') {
        const side = dir === 'e' ? -1 : 1;
        return {
          hips: [0.08 * dive, -side * 0.42 * dive, -side * 0.28 * dive],
          torso: [0.24 * dive, -side * 0.28 * dive, -side * 0.48 * dive + side * 0.15 * recover],
          head: [-0.18 * dive, side * 0.52 * dive, side * 0.32 * dive],
          hipL: [dir === 'w' ? -0.58 * dive : 0.22 * dive, 0, dir === 'w' ? 0.62 * dive : 0.12],
          knL: [dir === 'w' ? 0.95 * dive : 0.22 * dive, 0, 0],
          hipR: [dir === 'e' ? -0.58 * dive : 0.22 * dive, 0, dir === 'e' ? -0.62 * dive : -0.12],
          knR: [dir === 'e' ? 0.95 * dive : 0.22 * dive, 0, 0],
          shR: [-0.35 * dive, 0, -0.65 * dive - 0.18],
          elR: [-0.85 * dive - 0.25, 0, 0],
          shL: [-0.35 * dive, 0, 0.65 * dive + 0.18],
          elL: [-0.85 * dive - 0.25, 0, 0],
          y: [-0.24 * dive + 0.11 * Math.sin(u * Math.PI) - 0.12 * recover, 0, 0]
        };
      }
      return {
        hips: [-0.12 * dive, 0.18 * dive, 0],
        torso: [0.42 * dive - 0.12 * recover, -0.18 * dive, 0],
        head: [-0.26 * dive, 0.12 * dive, 0],
        hipL: [-0.88 * dive - 0.2 * recover, 0, 0.12],
        knL: [1.35 * dive + 0.3 * recover, 0, 0],
        hipR: [-0.45 * dive, 0, -0.12],
        knR: [0.92 * dive + 0.3 * recover, 0, 0],
        shR: [-0.82 * dive, 0, -0.45 * dive - 0.15],
        elR: [-0.65 * dive - 0.25, 0, 0],
        shL: [-0.82 * dive, 0, 0.45 * dive + 0.15],
        elL: [-0.65 * dive - 0.25, 0, 0],
        y: [-0.18 * dive + 0.16 * Math.sin(u * Math.PI) - 0.14 * recover, 0, 0]
      };
    }

    function playSeq(s) {
      isDead = false;
      combatAct = null;
      seq = s;
      seqIdx = 0;
      seqTimer = 0;
    }

    function updateBowString(pull) {
      if (!fxAnchors.bowString) return;
      const r = fxAnchors.bowR;
      const D0 = 0.86 * r + 0.24;                    // hand -> string distance when relaxed
      const zs = -0.24 - pull * (1.10 - D0);        // string centre on the bow's local Z (pulled backward)
      const pos = fxAnchors.bowString.geometry.attributes.position;
      pos.setZ(1, zs);
      pos.needsUpdate = true;
      // the nocked arrow rides the string
      if (fxAnchors.arrow) fxAnchors.arrow.position.z = zs + 0.25;
    }

    // Two-bone IK: put the draw hand (right) on the bowstring, elbow raised & back.
    const _ikHand = new THREE.Vector3(), _ikDir = new THREE.Vector3(), _ikT = new THREE.Vector3();
    const _ikV = new THREE.Vector3(), _ikN = new THREE.Vector3(), _ikU = new THREE.Vector3();
    const _ikE = new THREE.Vector3(), _ikF = new THREE.Vector3(), _ikX = new THREE.Vector3();
    const _ikY = new THREE.Vector3(), _ikZ = new THREE.Vector3();
    const _ikM = new THREE.Matrix4(), _ikQs = new THREE.Quaternion(), _ikQe = new THREE.Quaternion();
    const _ikEu = new THREE.Euler();
    const _ikQuiver = new THREE.Vector3(-0.17, 0.68, -0.30);   // top of the quiver, behind the draw shoulder
    const _ikPole = new THREE.Vector3();
    const _clamp1 = v => Math.min(1, Math.max(-1, v));

    function applyDrawArmIK(w, f, q) {
      root.updateMatrixWorld(true);
      const D0 = 0.86 * fxAnchors.bowR + 0.24;
      const hd = D0 + f * (1.10 - D0);
      A.L.hd.getWorldPosition(_ikHand);
      if (!fxAnchors.bowRoot || !fxAnchors.bowRoot.matrixWorld) return 0;
      _ikDir.set(0, 0, 1).transformDirection(fxAnchors.bowRoot.matrixWorld);   // arrow direction
      _ikT.copy(_ikHand).addScaledVector(_ikDir, -hd);                          // string hand target (world)
      torso.worldToLocal(_ikT);                                                  // -> torso space
      if (q > 0) _ikT.lerp(_ikQuiver, Math.min(1, q));                           // or the arrow quiver behind the shoulder
      if (q < 0.5) {
        // keep the draw hand out of the chest and the head (simple body collision)
        const x = _ikT.x;
        if (_ikT.y < 0.62 && Math.abs(x) < 0.34 && _ikT.z > -0.30) {
          const zmin = 0.08 + 0.20 * Math.sqrt(Math.max(0, 1 - (x / 0.34) * (x / 0.34)));
          if (_ikT.z < zmin) _ikT.z = zmin;
        }
        const hx = x, hy = _ikT.y - 0.76, hz = _ikT.z - 0.01;
        const hl = Math.hypot(hx, hy, hz);
        if (hl < 0.22 && hl > 1e-4) { const k = 0.22 / hl; _ikT.set(hx * k, 0.76 + hy * k, 0.01 + hz * k); }
      }
      _ikF.copy(_ikT); torso.localToWorld(_ikF);
      _ikX.copy(_ikHand).sub(_ikF);
      const hdEff = _ikX.dot(_ikDir);                                            // where the hand really ended up on the arrow line

      const S = J.shR.position;
      const L1 = 0.32, L2 = 0.29;
      _ikV.copy(_ikT).sub(S);
      const d = _ikV.length();
      if (d < 1e-4) return;
      _ikV.multiplyScalar(1 / d);
      const dc = Math.min(Math.max(d, 0.14), (L1 + L2) * 0.998);
      const B = Math.acos(_clamp1((L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc)));

      // pole: elbow up and slightly behind
      _ikN.set(-0.10, 0.08, 1);   // elbow level with the arrow, out to the draw side
      if (q > 0) _ikN.lerp(_ikPole.set(-1, -0.2, -0.3), Math.min(1, q));
      _ikN.addScaledVector(_ikV, -_ikN.dot(_ikV)).normalize();
      _ikU.copy(_ikV).multiplyScalar(Math.cos(B)).addScaledVector(_ikN, Math.sin(B)).normalize();
      _ikE.copy(S).addScaledVector(_ikU, L1);
      _ikF.copy(_ikT).sub(_ikE).normalize();

      const cA = _clamp1(_ikU.dot(_ikF));
      const flex = Math.acos(cA);
      if (flex > 0.02) _ikZ.copy(_ikF).addScaledVector(_ikU, -cA).normalize();
      else _ikZ.copy(_ikN).addScaledVector(_ikU, -_ikN.dot(_ikU)).normalize();
      _ikY.copy(_ikU).negate();
      _ikX.crossVectors(_ikY, _ikZ);

      _ikQs.setFromRotationMatrix(_ikM.makeBasis(_ikX, _ikY, _ikZ));
      _ikQe.setFromEuler(_ikEu.set(-flex, 0, 0));
      J.shR.quaternion.slerp(_ikQs, w);
      J.elR.quaternion.slerp(_ikQe, w);
      return hdEff;
    }

    let benchPoseOverride = null;
    const api = {
      group: root,
      joints: J,
      setBenchPose(pose) {
        benchPoseOverride = pose || null;
        api.move = pose || 'idle';
      },
      colliders,
      move: 'idle',
      setWeaponSheathed(sheathed) {
        weaponSheathedOverride = !!sheathed;
        if (R && fxAnchors.setBowInHand) fxAnchors.setBowInHand(!weaponSheathedOverride);
        else moveHandWeapon(weaponSheathedOverride);
        return true;
      },
      onCombatFX: null,
      onBloodBurst: null,
      hair: setHair,
      setHairColor(hex) {
        hair.color.setHex(hex);
        hm.color.setHex(hex);
      },
      setSkinColor(hex) {
        skin.color.setHex(hex);
        skinShade.color.setHex(hex).multiplyScalar(0.86);
      },
      setBodyProportions(values = {}) {
        applyBodyProportions(values);
      },
      setClothingColors(colors = {}) {
        const top = Number.isFinite(Number(colors.top)) ? Number(colors.top) : (F ? 0xe4dac6 : 0xd7ccb6);
        const bottom = Number.isFinite(Number(colors.bottom)) ? Number(colors.bottom) : 0xb6a078;
        const accent = Number.isFinite(Number(colors.accent)) ? Number(colors.accent) : 0x4a3221;
        tunicMat.color.setHex(top);
        bodiceMat.color.setHex(top).multiplyScalar(0.62);
        khaki.color.setHex(bottom);
        khakiDark.color.setHex(bottom).multiplyScalar(0.78);
        skirtMat.color.setHex(bottom);
        if (skirtDouble) skirtDouble.color.setHex(bottom);
        leather.color.setHex(accent);
        leatherLt.color.setHex(accent).multiplyScalar(1.22);
        brass.color.setHex(accent);
      },
      setHitboxesVisible(v) {
        hitboxGroup.visible = !!v;
      },
      getClearance() {
        return lowestClearance;
      },
      triggerSkill(skillName) {
        // Shooting while crouched automatically uses the crouched shot
        if (skillName === 'shoot' && String(api.move || '').startsWith('crouch')) skillName = 'shootc';
        if (isDead || seq || !COMBAT_ACTS[skillName]) return false;
        combatAct = skillName;
        combatTimer = 0;
        combatFired = false;
        return true;
      },
      isDashing() { return !!dashState; },
      getDashState() { return dashState; },
      triggerDash(dir = 'n') {
        if (isDead || seq || dashState) return false;
        const valid = ['n', 's', 'e', 'w', 'ne', 'nw'].includes(dir) ? dir : 'n';
        combatAct = null;
        dashState = { dir: valid, t: 0, dur: 0.36 };
        return true;
      },
      punch() {
        if (api.isBusy()) return false;
        const started = api.triggerSkill('punch' + (comboIndex % 3 + 1));
        if (started) comboIndex++;
        return started;
      },
      isBusy() {
        return !!combatAct || !!seq || !!dashState;
      },
      stagger() {
        if (!isDead && seq !== fallSeq) playSeq(staggerSeq);
      },
      fall() {
        if (!isDead && seq !== fallSeq) playSeq(fallSeq);
      },
      dead() {
        seq = null;
        combatAct = null;
        dashState = null;
        isDead = true;
        if (api.onBloodBurst) api.onBloodBurst(root.position);
      },
      revive(nextState = 'idle') {
        isDead = false;
        seq = null;
        combatAct = null;
        dashState = null;
        api.move = nextState;
      },
      update(dt) {
        clock += dt;
        if (dashState) {
          dashState.t += dt;
          if (dashState.t >= dashState.dur) dashState = null;
        }
        const T = JSON.parse(JSON.stringify(base));
        let rate = 13;
        const m = benchPoseOverride || api.move || 'idle';
        let stringPull = 0;

        if (isDead) {
          Object.assign(T, deadPose);
          rate = 9;
        } else if (seq) {
          Object.assign(T, seq[seqIdx][2]);
          rate = seq[seqIdx][1];
          seqTimer += dt;
          if (seqTimer >= seq[seqIdx][0]) {
            seqTimer = 0;
            seqIdx++;
            if (seqIdx >= seq.length) seq = null;
          }
        } else if (dashState) {
          Object.assign(T, computeDashPose(dashState.dir, Math.min(1, dashState.t / dashState.dur)));
          rate = 34;
        } else if (m === 'sit' || m === 'sitRelax' || m === 'sitLap') {
          const relaxing = m === 'sitRelax';
          const lap = m === 'sitLap';
          Object.assign(T, {
            y: [-0.27, 0, 0],
            hips: [relaxing ? -0.12 : (lap ? 0.08 : 0), 0, 0],
            torso: [relaxing ? -0.20 : (lap ? 0.16 : 0.025), 0, 0],
            head: [lap ? -0.34 : (relaxing ? 0.04 : -0.015), lap ? 0 : 0, 0],
            hipL: [-1.18, 0, 0.035],
            knL: [1.42, 0, 0],
            hipR: [-1.18, 0, -0.035],
            knR: [1.42, 0, 0],
            shR: [relaxing ? -0.95 : (lap ? -0.58 : -0.48), 0, -0.22],
            elR: [relaxing ? -0.38 : -0.88, 0, 0],
            shL: [relaxing ? -0.95 : (lap ? -0.58 : -0.48), 0, 0.22],
            elL: [relaxing ? -0.38 : -0.88, 0, 0]
          });
          rate = 11;
        } else if (m === 'benchLay') {
          const breathe = Math.sin(clock * 1.8);
          Object.assign(T, {
            root: [-1.53, 0, 0],
            y: [-0.78 + breathe * 0.006, 0, 0],
            hips: [0, 0, 0],
            torso: [0.02 + breathe * 0.008, 0, 0],
            head: [-0.08, Math.sin(clock * 0.7) * 0.035, 0],
            shR: [-2.18, -0.18, -0.42],
            elR: [-0.48, 0, 0],
            shL: [-2.18, 0.18, 0.42],
            elL: [-0.48, 0, 0],
            hipL: [-0.04, 0, 0.04],
            knL: [0.08, 0, 0],
            hipR: [-0.04, 0, -0.04],
            knR: [0.08, 0, 0]
          });
          rate = 10;
        } else if (m === 'crouch') {
          const b = Math.sin(clock * 2.4);
          Object.assign(T, {
            y: [-0.37 + b * 0.012, 0, 0],
            hips: [0.12, 0, 0],
            torso: [0.34 + b * 0.02, 0, 0],
            head: [-0.36, 0, 0],
            hipL: [-1.05, 0.08, 0.08],
            knL: [1.55, 0, 0],
            hipR: [-0.62, -0.08, -0.08],
            knR: [1.38, 0, 0],
            shR: [-0.45, -0.15, -0.22],
            elR: [-1.15, 0, 0],
            shL: [-0.55, 0.15, 0.22],
            elL: [-1.25, 0, 0]
          });
          rate = 12;
        } else if (m.startsWith('crouch_')) {
          const dir = m.split('_')[1];
          const p = clock * (dir === 'b' ? -6.5 : 7.2);
          const s = Math.sin(p);
          const c = Math.cos(p);
          const isLat = dir === 'l' || dir === 'r';
          const sign = dir === 'l' ? -1 : dir === 'r' ? 1 : 0;

          Object.assign(T, {
            y: [-0.36 + Math.abs(c) * 0.035, 0, 0],
            hips: [0.1, sign * 0.35, -sign * 0.08],
            torso: [0.36, -sign * 0.25 + s * 0.12, sign * 0.06],
            head: [-0.36, -sign * 0.1, 0],
            hipL: [isLat ? -0.82 + s * 0.28 : -0.82 + s * 0.42, 0.06, isLat ? 0.14 + c * 0.16 : 0.08],
            knL: [1.38 + Math.max(0, -c) * 0.48, 0, 0],
            hipR: [isLat ? -0.82 - s * 0.28 : -0.82 - s * 0.42, -0.06, isLat ? -0.14 - c * 0.16 : -0.08],
            knR: [1.38 + Math.max(0, c) * 0.48, 0, 0],
            shR: [-0.48 - s * 0.32, -0.1, -0.24],
            elR: [-1.15, 0, 0],
            shL: [-0.48 + s * 0.32, 0.1, 0.24],
            elL: [-1.15, 0, 0]
          });
          rate = 16;
        } else if (m === 'prone') {
          const b = Math.sin(clock * 2.2);
          Object.assign(T, {
            root: [1.53, 0, 0],
            y: [-0.85 + b * 0.005, 0, 0],
            torso: [-0.14 + b * 0.015, 0, 0],
            head: [-1.05, Math.sin(clock * 0.9) * 0.15, 0],
            shR: [-2.25, -0.25, -0.35],
            elR: [-1.35, 0, 0],
            shL: [-2.25, 0.25, 0.35],
            elL: [-1.35, 0, 0],
            hipL: [-0.08, 0, 0.10],
            knL: [0.16, 0, 0],
            hipR: [-0.08, 0, -0.10],
            knR: [0.16, 0, 0]
          });
          rate = 10;
        } else if (m.startsWith('snake_')) {
          const dir = m.split('_')[1];
          const rev = dir === 'b' ? -1 : 1;
          const p = clock * 6.8 * rev;
          const s = Math.sin(p);
          const lat = dir === 'l' ? -1 : dir === 'r' ? 1 : 0;
          const rPull = Math.max(0, s);
          const lPull = Math.max(0, -s);

          Object.assign(T, {
            root: [1.53, 0, lat * 0.32 + s * 0.08],
            y: [-0.84 + Math.abs(s) * 0.015, 0, 0],
            hips: [0, s * 0.24, lat * 0.18 - s * 0.12],
            torso: [-0.16, -s * 0.28 + lat * 0.15, s * 0.14],
            head: [-1.02, -lat * 0.25 + s * 0.12, -s * 0.08],
            shR: [-2.55 + rPull * 0.95, -0.25, -0.35 - rPull * 0.25],
            elR: [-0.75 - rPull * 0.95, 0, 0],
            shL: [-2.55 + lPull * 0.95, 0.25, 0.35 + lPull * 0.25],
            elL: [-0.75 - lPull * 0.95, 0, 0],
            hipL: [-0.12 - rPull * 0.65, 0, 0.14 + rPull * 0.25],
            knL: [0.18 + rPull * 1.15, 0, 0],
            hipR: [-0.12 - lPull * 0.65, 0, -0.14 - lPull * 0.25],
            knR: [0.18 + lPull * 1.15, 0, 0]
          });
          rate = 16;
        } else if (m.startsWith('walk_') || m.startsWith('sprint_')) {
          const isSprint = m.startsWith('sprint_');
          const dir = m.split('_')[1];
          const isBack = dir === 'b';
          const freq = isSprint ? (isBack ? -10.5 : 12.2) : (isBack ? -6.2 : 7.4);
          const p = clock * freq;
          const s = Math.sin(p);
          const c = Math.cos(p);

          let bodyYaw = 0;
          let latAxis = 0;
          if (dir === 'ne') { bodyYaw = -0.58; latAxis = 0.45; }
          else if (dir === 'nw') { bodyYaw = 0.58; latAxis = -0.45; }
          else if (dir === 'r')  { bodyYaw = -0.78; latAxis = 0.85; }
          else if (dir === 'l')  { bodyYaw = 0.78;  latAxis = -0.85; }

          const stride = isSprint ? (isBack ? 0.68 : 0.96) : (isBack ? 0.44 : 0.56);
          const kneeLift = isSprint ? (isBack ? 1.15 : 1.62) : (isBack ? 0.65 : 0.82);
          const bounce = isSprint ? 0.085 : 0.032;

          Object.assign(T, {
            hips: [0, bodyYaw * 0.65 + s * 0.08, -latAxis * (isSprint ? 0.09 : 0.04)],
            torso: [
              isSprint ? (isBack ? -0.18 : 0.36) : (isBack ? -0.06 : 0.08),
              bodyYaw * 0.35 - s * (isSprint ? 0.18 : 0.11),
              -latAxis * (isSprint ? 0.07 : 0.03)
            ],
            head: [
              isSprint ? (isBack ? 0.12 : -0.26) : -0.04,
              -bodyYaw * 0.75,
              latAxis * 0.05
            ],
            hipL: [s * stride - (isSprint && !isBack ? 0.16 : 0), 0, 0.04 + latAxis * s * 0.16],
            knL:  [0.14 + Math.max(0, -c) * kneeLift, 0, 0],
            hipR: [-s * stride - (isSprint && !isBack ? 0.16 : 0), 0, -0.04 - latAxis * s * 0.16],
            knR:  [0.14 + Math.max(0, c) * kneeLift, 0, 0],
            shR:  [(isSprint ? s * 0.92 : s * 0.46) - 0.1, 0, -0.18],
            elR:  [isSprint ? -1.28 : -0.48 - Math.max(0, s) * 0.25, 0, 0],
            shL:  [(isSprint ? -s * 0.92 : -s * 0.46) - 0.1, 0, 0.18],
            elL:  [isSprint ? -1.28 : -0.48 - Math.max(0, -s) * 0.25, 0, 0],
            y:    [Math.abs(c) * bounce - (isSprint ? 0.045 : 0.015), 0, 0]
          });

          // Class Weapon Carry Adjustments during Locomotion
          if (K && tier >= 1 && weaponSheathedOverride !== true) {
            T.shR = [-0.36 + s * 0.22, 0.1, -0.22];
            T.elR = [-0.82, 0, 0];
          } else if (M && tier >= 2 && weaponSheathedOverride !== true) {
            // Lift mage staff slightly off ground while walking/sprinting
            T.shR = [-0.52 + s * 0.18, 0, -0.22];
            T.elR = [-0.85, 0, 0];
          } else if (R && tier >= 1 && weaponSheathedOverride !== true) {
            // Bow carried angled across torso while running
            T.shL = [-0.55 - s * 0.22, 0.25, 0.28];
            T.elL = [-0.95, 0, 0];
          }
          rate = isSprint ? 20 : 15;
        } else {
          // IDLE STANCES (Class-Specific!)
          const b = Math.sin(clock * 2.1);
          const sw = Math.sin(clock * 1.05);
          Object.assign(T, {
            y: [b * 0.011, 0, 0],
            torso: [0.03 + b * 0.018, sw * 0.035, 0],
            head: [-b * 0.015, -sw * 0.045, 0],
            shR: [-0.14, 0, -0.14 - b * 0.015],
            shL: [-0.14, 0, 0.14 + b * 0.015]
          });

          if (K && tier >= 1 && weaponSheathedOverride !== true) {
            // Knight Swordsman Ready Stance
            T.hips = [0, 0.14, 0];
            T.torso = [0.04 + b * 0.015, 0.16, 0];
            T.head = [-0.03, -0.26, 0];
            T.shR = [-0.42 + b * 0.03, 0.1, -0.22];
            T.elR = [-0.85, 0, 0];
            T.shL = [-0.24, 0, 0.32];
            T.elL = [-0.55, 0, 0];
          } else if (M && tier === 1) {
            // Mage Wand Ready Stance
            T.shR = [-0.38 + b * 0.03, 0, -0.22];
            T.elR = [-0.78, 0, 0];
          } else if (M && tier >= 2 && weaponSheathedOverride !== true) {
            // Mage Grounded Staff Idle:
            // Shoulder height (~1.53m) + upper arm (-0.32m) + forearm/hand (-0.29m) = ~0.92m hand height -> staff bottom (-0.92m) plants flush on floor (y=0)!
            T.torso = [0.02 + b * 0.008, sw * 0.02, 0];
            T.head = [-0.02, -sw * 0.03, 0];
            T.shR = [-0.22, 0, -0.24];
            T.elR = [-0.52, 0, 0];
            T.shL = [-0.16, 0, 0.18 + b * 0.01];
            T.elL = [-0.42, 0, 0];
          } else if (R && tier >= 1) {
            // Archer relaxed stance: facing forward, arms loose, bow slung on the back
            T.torso = [b * 0.008, sw * 0.02, 0];
            T.head = [0, -sw * 0.03, 0];
            T.shL = [0.02 + b * 0.02, 0, 0.14 + b * 0.01];
            T.elL = [-0.12, 0, 0];
            T.shR = [0.02 + b * 0.02, 0, -0.14 - b * 0.01];
            T.elR = [-0.12, 0, 0];
            stringPull = 0.30;
          }
          rate = 10;
        }

        // Overlay active Combat / Spell Keyframe Sequence
        if (combatAct && !isDead && !seq) {
          const actDef = COMBAT_ACTS[combatAct];
          combatTimer += dt;
          const ks = actDef.keys;
          let idx = 0;
          while (idx < ks.length - 2 && combatTimer > ks[idx + 1][0]) idx++;
          const t0 = ks[idx][0];
          const t1 = ks[idx + 1][0];
          const rawU = Math.min(1, Math.max(0, (combatTimer - t0) / Math.max(0.0001, t1 - t0)));
          const ease = rawU * rawU * (3 - 2 * rawU);

          const poseA = ks[idx][1];
          const poseB = ks[idx + 1][1];
          for (const key in poseB) {
            const aVal = poseA[key] || T[key] || [0, 0, 0];
            const bVal = poseB[key];
            T[key] = [
              aVal[0] + (bVal[0] - aVal[0]) * ease,
              aVal[1] + (bVal[1] - aVal[1]) * ease,
              aVal[2] + (bVal[2] - aVal[2]) * ease
            ];
          }
          stringPull = ks[idx][2] + (ks[idx + 1][2] - ks[idx][2]) * ease;
          rate = 26;

          if (!combatFired && combatTimer >= actDef.evTime) {
            combatFired = true;
            if (api.onCombatFX) api.onCombatFX(combatAct, fxAnchors, root);
          }
          if (combatTimer >= actDef.d) {
            combatAct = null;
          }
        }

        // Toggle visibility of nocked arrow & throwing knife
        if (fxAnchors.knife) {
          fxAnchors.knife.visible = combatAct === 'knife' && combatTimer < COMBAT_ACTS.knife.evTime;
        }
        if (fxAnchors.arrow) {
          fxAnchors.arrow.visible = (combatAct === 'shoot' || combatAct === 'shootc') && combatTimer > 1.20 && combatTimer < COMBAT_ACTS[combatAct].evTime;
        }
        const bowCombatDraw = (combatAct === 'shoot' || combatAct === 'shootc') && combatTimer >= 0.45 && combatTimer < 3.0;
        if (fxAnchors.setBowInHand) {
          fxAnchors.setBowInHand(bowCombatDraw || (weaponSheathedOverride === null ? false : !weaponSheathedOverride));
        }
        if (handWeapon && weaponSheathedOverride !== null) {
          moveHandWeapon(weaponSheathedOverride === true);
        }
        updateBowString(stringPull);

        const k = 1 - Math.exp(-rate * dt);
        for (const n in base) {
          for (let a = 0; a < 3; a++) {
            P[n][a] += (T[n][a] - P[n][a]) * k;
          }
          if (J[n]) J[n].rotation.set(...P[n]);
        }
        root.rotation.set(...P.root);
        hips.position.y = HIP_Y + P.y[0];
        if (R && tier >= 1 && fxAnchors.bowRoot && P.ik[0] > 0.002) {
          const hdE = applyDrawArmIK(Math.min(1, P.ik[0]), P.ik[1], P.ik[2]);
          // the bowstring follows the hand, so the pushed-out hand still holds the string
          if (hdE !== undefined && P.ik[2] < 0.5 && P.ik[1] <= 1.02 && stringPull > 0.45) {
            const D0 = 0.86 * fxAnchors.bowR + 0.24;
            updateBowString(Math.max(0, (hdE - D0) / (1.10 - D0)));
          }
        }

        // Resolve full-body floor collision so zero parts ever pass below y = 0
        resolveFloorCollision(0);
      }
    };

    api.setClothingColors(opt.clothingColors || {});
    return api;
  }

