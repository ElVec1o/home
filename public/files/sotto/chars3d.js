/* The small figures on the stage, and the poses. Close-ups are in human3d.js.
 * Pictures only. Needs Three.js, handed over by stage3d.js once it has loaded. */
(function () {
  'use strict';
  let T, mergeGeometries;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const noise3 = (x, y, z) => Math.sin(x * 13.1 + y * 7.7) * Math.sin(y * 11.3 + z * 9.1) * Math.sin(z * 12.7 + x * 5.3);

  /* ---------- the head: a sphere pulled into a skull, jaw, chin and eye sockets (unit size, face towards +z) ---------- */
  function shape(x, y, z, v) {
    let X = x * 0.9, Z = z;
    if (y < 0) {
      const t = -y;
      X *= 1 - 0.26 * t * t;
      Z *= z < 0 ? 1 - 0.34 * t : 1 - 0.05 * t;
      if (z > 0.35 && y < -0.62) Z += 0.1 * smooth((-y - 0.62) / 0.25) * smooth(1 - Math.abs(x) * 2.4);   // chin
    }
    if (z > 0) {
      for (const ex of [-0.34, 0.34]) { const d = Math.hypot(x - ex, y - 0.02); if (d < 0.27) Z -= 0.1 * smooth(1 - d / 0.27); }   // sockets
      const c = Math.hypot(Math.abs(x) - 0.5, y + 0.22); if (c < 0.3) Z += 0.025 * smooth(1 - c / 0.3);                          // cheekbones
    }
    return v.set(X, y * 1.17, Z);
  }
  function headGeo(seg, tint) {
    const g = new T.SphereGeometry(1, seg, Math.round(seg * 0.75)), p = g.attributes.position, v = new T.Vector3();
    const col = tint ? new Float32Array(p.count * 3) : null, c = new T.Color(), base = tint && new T.Color(tint.skin);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      shape(x, y, z, v); p.setXYZ(i, v.x, v.y, v.z);
      if (col) {
        c.copy(base);
        const cheek = smooth(1 - Math.hypot(Math.abs(x) - 0.48, y + 0.25) / 0.34) * smooth(z * 2);
        c.r *= 1 + 0.1 * cheek; c.g *= 1 - 0.12 * cheek; c.b *= 1 - 0.1 * cheek;
        const under = smooth(1 - Math.hypot(Math.abs(x) - 0.34, (y + 0.15) * 2) / 0.26) * smooth(z * 2);
        c.multiplyScalar(1 - (tint.tired ? 0.3 : 0.07) * under);
        if (tint.stubble) c.lerp(new T.Color('#3a2c24'), 0.34 * smooth((-y - 0.22) / 0.2) * smooth(z + 0.2) * (0.7 + 0.3 * noise3(x * 6, y * 6, z * 6)));
        c.multiplyScalar(1 + 0.035 * noise3(x * 4, y * 4, z * 4));
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
    }
    if (col) g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  /* a layer that follows the head above (or inside) a line: hair, beard, cap, scarf */
  function shell(seg, line, off, rough, inside) {
    const g = new T.SphereGeometry(1, seg, Math.round(seg * 0.75)), p = g.attributes.position, v = new T.Vector3();
    const keep = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const l = line(x, y, z);
      keep[i] = (inside ? y <= l : y >= l) ? 1 : 0;
      if (!keep[i]) {                       // pull outside points onto the line so the edge is clean
        const ny = clamp(l, -0.999, 0.999), r = Math.hypot(x, z) || 1e-6, nr = Math.sqrt(1 - ny * ny);
        x *= nr / r; z *= nr / r; y = ny;
      }
      const k = 1 + off * (keep[i] ? 1 : 0.35) + (rough || 0) * Math.abs(noise3(x * 1.7, y * 1.7, z * 1.7));
      shape(x, y, z, v); p.setXYZ(i, v.x * k, v.y * k, v.z * k);
    }
    const ix = g.index.array, out = [];
    for (let i = 0; i < ix.length; i += 3) if (keep[ix[i]] || keep[ix[i + 1]] || keep[ix[i + 2]]) out.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(out);
    g.computeVertexNormals();
    return g;
  }
  const hairline = (x, y, z) => z > 0 ? 0.14 + 0.5 * smooth(z / 0.75) - 0.06 * smooth(Math.abs(x) * 1.5) : 0.14 - 0.62 * smooth(-z * 1.2);
  const ball = (r, x, y, z, sx, sy, sz, seg) => { const g = new T.SphereGeometry(r, seg || 10, Math.max(6, Math.round((seg || 10) * 0.7))); g.scale(sx || 1, sy || 1, sz || 1); g.translate(x, y, z); return g; };
  const clean = list => { const out = list.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }); return mergeGeometries(out); };

  /* the fringe a bald head keeps: round the sides and back */
  function band(seg) {
    const g = new T.SphereGeometry(1, seg, Math.round(seg * 0.75)), p = g.attributes.position, v = new T.Vector3(), keep = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      keep[i] = z < 0.22 && y < 0.3 && y > (z > -0.2 ? -0.08 : -0.42);
      shape(x, y, z, v).multiplyScalar(1.03); p.setXYZ(i, v.x, v.y, v.z);
    }
    const ix = g.index.array, out = [];
    for (let i = 0; i < ix.length; i += 3) if (keep[ix[i]] && keep[ix[i + 1]] && keep[ix[i + 2]]) out.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(out); g.computeVertexNormals();
    return g;
  }

  function hairGeo(style, seg) {
    const hi = seg > 30, list = [];
    if (style === 'bald') return clean([band(seg)]);
    const off = style === 'crop' ? 0.04 : style === 'curl' ? 0.09 : style === 'mop' ? 0.14 : 0.12;
    list.push(shell(seg, hairline, off, style === 'mop' ? 0.11 : style === 'curl' ? 0.09 : 0.025));
    if (style === 'short') for (let i = 0; i < (hi ? 9 : 4); i++) { const q = i / (hi ? 8 : 3) - 0.5; list.push(ball(0.25, q * 1.2 + 0.14, 0.94 - q * q * 0.55, 0.62 - q * q * 0.5, 1.25, 0.6, 1, hi ? 14 : 8)); }
    if (style === 'bun') { list.push(ball(0.45, 0, 1.28, -0.34, 1.05, 0.85, 1, hi ? 20 : 10)); for (const sx of [-1, 1]) list.push(ball(0.34, sx * 0.72, 0.38, 0.12, 0.8, 1.25, 1.2, hi ? 18 : 8)); }
    if (style === 'long') {
      const g = new T.CylinderGeometry(1.06, 1.34, 1.85, hi ? 36 : 14, 8, true, Math.PI * 0.46, Math.PI * 1.08);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 1 + 0.05 * Math.sin(p.getX(i) * 19) + 0.04 * Math.sin(p.getY(i) * 6); p.setXYZ(i, p.getX(i) * k * 0.97, p.getY(i), p.getZ(i) * k); }
      g.translate(0, -0.58, -0.06); g.computeVertexNormals();
      list.push(g);
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) list.push(ball(0.23, sx * (0.86 + i * 0.03), 0.45 - i * 0.27, 0.2 - i * 0.03, 0.75, 1.3, 1, hi ? 14 : 7));
    }
    if (style === 'curl' || style === 'mop') {
      const n = hi ? (style === 'curl' ? 170 : 60) : (style === 'curl' ? 36 : 18), v = new T.Vector3();
      for (let i = 0; i < n; i++) {
        const y = 1 - (i + 0.5) / n * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (y < hairline(x, y, z) + 0.06) continue;
        shape(x, y, z, v).multiplyScalar(1.1);
        list.push(style === 'curl' ? ball(0.12 + 0.05 * hash(i), v.x, v.y, v.z, 1, 1, 1, hi ? 8 : 6) : ball(0.17, v.x, v.y - 0.03, v.z, 0.75, 1.35, 0.75, hi ? 10 : 6));
      }
    }
    if (style === 'braids') for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) list.push(ball(0.17 - i * 0.008, sx * (0.82 + Math.sin(i * 0.5) * 0.05), -0.25 - i * 0.19, -0.08 + (i > 3 ? (i - 3) * 0.07 : 0), 1, 0.85, 1, hi ? 12 : 7));
    return clean(list);
  }
  const beardGeo = seg => {
    const g = shell(seg, (x, y, z) => -0.27 - 0.36 * smooth((0.46 - Math.abs(x)) / 0.22) * smooth((z - 0.4) / 0.3) - 1.2 * smooth((0.2 - z) / 0.45), 0.07, 0.07, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.8) p.setY(i, y - (-0.8 - y) * 0.45); }
    g.computeVertexNormals(); return g;
  };

  /* ---------- shared body pieces ---------- */
  /* a rounded, tapering limb hanging from its joint at the origin */
  function limbGeo(r0, r1, len, seg) {
    const pts = [], n = 5;
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r1, -len + Math.sin(a) * r1)); }
    pts.push(new T.Vector2((r0 + r1) / 2 * 1.04, -len * 0.45));
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; pts.push(new T.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
    pts[0].x = 0.0001; pts[pts.length - 1].x = 0.0001;
    return new T.LatheGeometry(pts, seg || 10);
  }
  /* chest and belly, from the hips up to the shoulders */
  function torsoGeo(h, w, seg) {
    const prof = [[0.001, -0.04], [0.7, -0.02], [0.8, 0.05], [0.74, 0.26], [0.84, 0.48], [0.97, 0.68], [1.02, 0.8], [0.95, 0.89], [0.7, 0.96], [0.36, 1.02], [0.001, 1.04]];
    const g = new T.LatheGeometry(prof.map(q => new T.Vector2(q[0] * w, q[1] * h)), seg || 14);
    g.scale(1, 1, 0.62); g.computeVertexNormals();
    return g;
  }
  const handGeo = (r, seg) => clean([ball(r, 0, -r * 0.9, 0, 0.8, 1.25, 0.6, seg), ball(r * 0.42, r * 0.62, -r * 0.55, r * 0.2, 1, 1.5, 1, 6)]);
  const bootGeo = (r, seg) => clean([ball(r, 0, 0.005, r * 0.5, 0.95, 0.7, 1.6, seg), limbGeo(r * 0.92, r * 0.9, r * 0.5, seg).translate(0, r * 0.5, 0)]);

  const STAGE = { hip: 0.70, thigh: 0.33, shin: 0.33, torso: 0.47, width: 0.19, shoulderY: 0.385, shoulderX: 0.213, upper: 0.25, fore: 0.23, neckY: 0.49, headY: 0.645, headR: 0.125, hipX: 0.09 };
  const FILM = { hip: 0.90, thigh: 0.43, shin: 0.43, torso: 0.54, width: 0.21, shoulderY: 0.447, shoulderX: 0.207, upper: 0.29, fore: 0.27, neckY: 0.55, headY: 0.7, headR: 0.114, hipX: 0.095 };

  /* small figures: one geometry per part, drawn many times */
  function stageParts() {
    const d = STAGE;
    const face = (() => {                     // eyes and brows, readable from far away
      const list = [], col = (g, hex) => { const c = new T.Color(hex), n = g.index ? g.toNonIndexed() : g; const a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); n.setAttribute('color', new T.BufferAttribute(a, 3)); return n; };
      for (const sx of [-1, 1]) {
        list.push(col(ball(0.13, sx * 0.31, 0.03, 0.82, 1.15, 0.8, 0.6, 8), '#f2ece4'), col(ball(0.078, sx * 0.31, 0.025, 0.9, 1, 1, 0.5, 8), '#241610'), col(ball(0.07, sx * 0.31, 0.25, 0.92, 2.6, 0.55, 0.7, 8), '#2a1b12'));
      }
      list.push(col(ball(0.07, 0, -0.55, 0.85, 3, 0.7, 0.7, 8), '#8a3f36'));
      const g = mergeGeometries(list); g.scale(d.headR, d.headR, d.headR); return g;
    })();
    const head = clean([headGeo(20), ball(0.15, 0, -0.2, 0.92, 0.85, 1.25, 1, 8), ball(0.16, -0.9, -0.02, -0.02, 0.5, 1.25, 0.85, 8), ball(0.16, 0.9, -0.02, -0.02, 0.5, 1.25, 0.85, 8)]);
    head.scale(d.headR, d.headR, d.headR);
    const k = g => { g.scale(d.headR, d.headR, d.headR); return g; };
    const hair = {};
    for (const s of ['short', 'crop', 'bun', 'long', 'curl', 'mop', 'braids', 'bald']) hair[s] = k(hairGeo(s, 22));
    const cap = k(clean([shell(20, (x, y, z) => 0.34 + 0.12 * z, 0.16), ball(0.62, 0, 0.55, 0.86, 1.05, 0.13, 0.95, 12)]));
    const pelvis = new T.CylinderGeometry(d.width * 0.8, d.width * 0.7, 0.13, 12); pelvis.scale(1, 1, 0.66);
    const collar = new T.TorusGeometry(0.07, 0.024, 6, 14); collar.rotateX(Math.PI / 2); collar.scale(1, 1, 0.85);
    const band = new T.CylinderGeometry(d.width * 0.99, d.width * 0.95, 0.055, 14, 1, true); band.scale(1, 1, 0.65);
    return {
      d, head, face, hair, cap, beard: k(beardGeo(18)),
      torso: torsoGeo(d.torso, d.width, 14), pelvis, collar, band,
      neck: new T.CylinderGeometry(0.052, 0.062, 0.1, 10),
      thigh: limbGeo(0.088, 0.062, d.thigh), shin: limbGeo(0.064, 0.047, d.shin), boot: bootGeo(0.066, 10),
      upper: limbGeo(0.062, 0.048, d.upper), fore: limbGeo(0.05, 0.036, d.fore), hand: handGeo(0.048, 8)
    };
  }

  const POSES = {
    stand: { elbowL: -0.15, elbowR: -0.15 },
    // the speaking hand rests at about the height of the belt rather than held out level at the viewer
    talk: { armL: -0.1, elbowL: -0.35, armR: -0.2, elbowR: -0.8, armRz: 0.06 },
    point: { armL: -0.06, elbowL: -0.25, armR: -0.4, elbowR: -0.62, armRz: 0.08 },
    // startled by a shock: hands drawn in toward the chest, knees bent (arms held out sideways read as a shop dummy)
    brace: { armL: -0.55, elbowL: -1.3, armR: -0.3, elbowR: -1.05, armLz: -0.1, armRz: 0.14, chest: 0.2, head: -0.32, legL: -0.4, legR: 0.18, kneeL: 0.55, kneeR: 0.22, drop: 0.02 },
    shield: { armR: -0.95, elbowR: -0.75, armRz: -0.05, armL: -0.3, elbowL: -0.55, armLz: -0.45, chest: -0.13, head: 0.08, legL: -0.3, legR: 0.26, kneeL: 0.36, kneeR: 0.1 },
    // arms folded: forearms turned so that each hand lies palm down on the other arm (palms up, they looked held out to beg)
    cross: { armL: -0.28, armR: -0.34, elbowL: -1.45, elbowR: -1.62, armLz: 0.06, armRz: -0.06, elbowLy: 1.35, elbowRy: -1.35, wristL: -1.4, wristR: 1.4 },
    work: { armL: -0.8, armR: -0.95, elbowL: -0.85, elbowR: -0.7, chest: 0.2 },
    sit: { legL: -1.5, legR: -1.5, kneeL: 1.55, kneeR: 1.55, armL: -0.35, armR: -0.35, elbowL: -0.9, elbowR: -0.9, drop: 0.4 },
    slump: { legL: -1.5, legR: -1.45, kneeL: 1.4, kneeR: 1.6, armL: -0.7, armR: -0.7, elbowL: -1.0, elbowR: -1.0, chest: 0.55, head: 0.4, drop: 0.4 },
    // a hand put up to be counted: the elbow stays bent (an arm locked straight overhead reads as a shop dummy)
    raise: { armR: -1.85, elbowR: -1.1, armRz: 0.16, elbowL: -0.3 },
    cough: { armR: -1.15, elbowR: -2.0, armRz: -0.3, chest: 0.3, head: 0.25, elbowL: -0.5 },
    stir: { armL: -0.55, armR: -0.85, elbowL: -1.0, elbowR: -0.75, chest: 0.14, head: 0.12 },
    // asleep on one side: knees drawn up a little, arms in along the body (laid down by the card that uses it)
    lie: { legL: -0.45, legR: -0.6, kneeL: 0.7, kneeR: 0.85, armL: -0.12, armR: -0.18, elbowL: -0.5, elbowR: -0.6, chest: 0.18, head: 0.1 }
  };
  const setups = [];
  window.Chars3D = {
    setup(lib) { T = lib.T; mergeGeometries = lib.mergeGeometries; for (const f of setups) f(lib); },
    setups, stageParts, POSES, STAGE, FILM
  };
})();
