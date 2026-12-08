/* Close-up people for portraits and decision cards: sculpted from distance fields, painted point by point,
 * with hair grown strand by strand. Everything is generated here; no model or picture files. Pictures only. */
(function () {
  'use strict';
  const C = window.Chars3D;
  let T;

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const h3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
  function noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), L(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx), fy),
      L(L(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), L(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  }
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (x, y, z, rx, ry, rz) => {
    const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
    return k1 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
  };
  const cone = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
  };

  /* ---------- the head (units of about 8.5 cm, face towards +z) ---------- */
  const EYE = { x: 0.335, y: 0.0, z: 0.735, r: 0.165 };
  const mouthY = (ax, mood) => -0.665 + (0.022 + mood * 0.075) * Math.pow(Math.min(ax, 0.3) / 0.27, 2);
  function headSDF(x, y, z, mood) {
    const ax = Math.abs(x);
    let d = ell(x, y - 0.2, z + 0.1, 0.85, 0.97, 1.0);                            // cranium
    d = smin(d, ell(x, y + 0.24, z - 0.2, 0.67, 0.74, 0.68), 0.22);               // face
    d = smin(d, ell(x, y + 0.68, z - 0.18, 0.6, 0.4, 0.63), 0.22);                 // jaw
    d = smin(d, ell(ax - 0.49, y + 0.6, z + 0.06, 0.2, 0.26, 0.26), 0.2);         // jaw angle
    d = smin(d, ell(x, y + 0.93, z - 0.64, 0.25, 0.17, 0.19), 0.14);              // chin
    d = smin(d, ell(ax - 0.44, y + 0.2, z - 0.53, 0.19, 0.14, 0.2), 0.18);        // cheekbone
    d = smin(d, ell(ax - 0.32, y + 0.44, z - 0.55, 0.25, 0.26, 0.26), 0.22);      // flesh of the cheek
    d = smin(d, cone(ax, y, z, 0.09, 0.2, 0.84, 0.5, 0.2, 0.72, 0.1, 0.075), 0.12); // brow ridge
    // eye sockets, then lids wrapped round the eyeball, with the opening cut through them
    d = smax(d, -ell(ax - 0.34, y - 0.01, z - 0.99, 0.23, 0.15, 0.18), 0.11);
    const lid = Math.hypot(ax - EYE.x, y - EYE.y, z - EYE.z) - EYE.r - 0.028;
    d = smin(d, lid, 0.05);
    const tilt = y - 0.008 - (ax - EYE.x) * 0.09;
    d = smax(d, -ell(ax - EYE.x, tilt, z - 0.94, 0.155, 0.05, 0.16), 0.016);
    // nose
    let n = cone(x, y, z, 0, 0.1, 0.855, 0, -0.33, 1.095, 0.058, 0.098);
    n = smin(n, ell(ax - 0.108, y + 0.385, z - 0.96, 0.085, 0.07, 0.1), 0.06);
    d = smin(d, n, 0.075);
    d = smax(d, -ell(ax - 0.07, y + 0.455, z - 1.02, 0.042, 0.03, 0.055), 0.02);
    // lips
    const my = y - mouthY(ax, mood);
    const up = ell(x, my - 0.04 + 0.012 * Math.exp(-ax * ax * 400), z - 0.835 + ax * ax * 0.7, 0.275, 0.048, 0.1);
    const lo = ell(x, my + 0.058, z - 0.815 + ax * ax * 0.6, 0.235, 0.062, 0.1);
    d = smin(d, smin(up, lo, 0.015), 0.045);
    d = smax(d, -ell(x, my - 0.004, z - 0.92 + ax * ax * 0.65, 0.28, 0.011, 0.11), 0.012);
    d = smax(d, -cone(x, y, z, 0, -0.5, 0.975, 0, -0.6, 0.965, 0.012, 0.016), 0.05);
    // ears
    let e = ell(ax - 0.815 - (z + 0.08) * -0.18, y + 0.08, z + 0.1, 0.085, 0.27, 0.17);
    e = smax(e, -ell(ax - 0.915, y + 0.07, z + 0.07, 0.07, 0.16, 0.09), 0.04);
    return smin(d, e, 0.05);
  }
  /* distance from the centre to the skin along a direction */
  function radius(dx, dy, dz, mood) {
    let r = 1.36;
    for (let i = 0; i < 80; i++) {
      const d = headSDF(dx * r, dy * r, dz * r, mood);
      if (d < 0.0015) break;
      r -= Math.max(d * 0.8, 0.004);
    }
    return r;
  }
  const heads = {};
  function headMesh(mood, fine) {
    const key = mood + '|' + fine;
    if (heads[key]) return heads[key];
    const W = fine ? 240 : 100, H = fine ? 200 : 80;
    const pos = new Float32Array((W + 1) * (H + 1) * 3), idx = [];
    for (let j = 0, k = 0; j <= H; j++) {
      const v = j / H * 2 - 1, lat = Math.PI / 2 * (0.62 * v + 0.38 * v * v * v);
      for (let i = 0; i <= W; i++, k += 3) {
        const s = i / W * 2 - 1, lon = Math.PI * Math.sign(s) * Math.pow(Math.abs(s), 1.55);     // dense on the face
        const dx = Math.cos(lat) * Math.sin(lon), dy = Math.sin(lat), dz = Math.cos(lat) * Math.cos(lon), r = radius(dx, dy, dz, mood);
        pos[k] = dx * r; pos[k + 1] = dy * r; pos[k + 2] = dz * r;
      }
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = j * (W + 1) + i, b = a + 1, c = a + W + 1, e = c + 1;
      idx.push(a, b, e, a, e, c);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const nr = g.attributes.normal;                     // join the seam at the back
    for (let j = 0; j <= H; j++) { const a = j * (W + 1), b = a + W; const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
    return (heads[key] = g);
  }

  const hairline = (x, y, z) => z > 0 ? 0.12 + 0.62 * smooth(0, 0.8, z) - 0.07 * smooth(0.25, 0.75, Math.abs(x)) : 0.12 - 0.66 * smooth(0, 0.8, -z);
  const onScalp = (x, y, z, style) => {
    const l = Math.hypot(x, y, z), u = x / l, v = y / l, w = z / l;
    if (style === 'bald') return w < 0.2 && v < 0.28 && v > (w > -0.2 ? -0.05 : -0.38) ? 1 : 0;
    return smooth(-0.04, 0.07, v - hairline(u, v, w));
  };
  const inBeard = (x, y, z) => {
    const ax = Math.abs(x);
    const line = -0.5 - 0.3 * smooth(0.46, 0.2, ax) * smooth(0.5, 0.8, z) + 0.28 * smooth(0.45, 0.8, ax);
    return smooth(0.05, -0.05, y - line) * smooth(-0.05, 0.25, z) * (ax < 0.28 && y > -0.82 && z > 0.7 ? 0 : 1);
  };

  const isSoft = look => !look.beard && !look.stubble && ['long', 'bun', 'braids', 'scarf'].includes(look.style);

  /* colour every point of the skin */
  function paint(geo, look, o) {
    const g = geo.clone(), p = g.attributes.position, col = new Float32Array(p.count * 3);
    const base = new T.Color(look.skin), hair = new T.Color(look.hair), c = new T.Color();
    const red = new T.Color(look.skin).lerp(new T.Color('#a82c22'), 0.55), lip = new T.Color(look.skin).lerp(new T.Color('#7c2832'), isSoft(look) ? 0.82 : 0.55);
    const deep = base.clone().multiplyScalar(0.42), shade = base.clone().lerp(new T.Color('#4a2430'), 0.55), mood = o.mood || 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x);
      const near = (cx, cy, cz, rx, ry, rz) => smooth(1.25, 0.35, Math.hypot((ax - cx) / rx, (y - cy) / ry, (z - cz) / rz));
      c.copy(base);
      c.multiplyScalar(0.9 + 0.12 * noise(x * 7, y * 7, z * 7) + 0.09 * noise(x * 26, y * 26, z * 26));
      c.lerp(red, 0.17 * near(0.45, -0.27, 0.72, 0.28, 0.2, 0.3) + 0.28 * near(0, -0.37, 1.1, 0.16, 0.13, 0.2) + 0.28 * near(0.95, -0.06, -0.05, 0.16, 0.3, 0.2) + 0.1 * near(0, -0.95, 0.75, 0.2, 0.15, 0.2));
      c.lerp(shade, (o.tired ? 0.5 : 0.09) * near(0.31, -0.13, 0.86, 0.2, 0.08, 0.15) + 0.22 * near(0.33, 0.08, 0.86, 0.22, 0.08, 0.15));
      if (z > 0.55) {
        const my = y - mouthY(ax, mood);
        const lips = smooth(1.12, 0.8, Math.hypot(ax / 0.262, (my + (my > 0 ? -0.004 : 0.012)) / (my > 0 ? 0.078 - ax * 0.15 : 0.11 - ax * 0.22)));
        c.lerp(lip, lips * (look.beard ? 0.8 : 1));
        c.lerp(deep, 0.85 * smooth(0.016, 0.004, Math.abs(my - 0.004)) * smooth(0.29, 0.22, ax));
        c.lerp(deep, near(0.07, -0.46, 1.02, 0.045, 0.032, 0.07));
        const ey = (y - 0.008 - (ax - EYE.x) * 0.09), rim = Math.hypot((ax - EYE.x) / 0.155, ey / 0.05);
        c.lerp(deep, 0.75 * smooth(0.45, 0.05, Math.abs(rim - 1.08)) * (ey > 0 ? 1 : 0.35));                  // lash line
        c.lerp(shade, 0.3 * smooth(0.35, 0.0, Math.abs(rim - 1.75)) * (ey > 0 ? 1 : 0));                     // lid crease
        const by = 0.19 + 0.032 * (1 - Math.pow((ax - 0.36) / 0.22, 2)) + (mood < 0 ? (ax - 0.34) * 0.22 : 0.0);
        c.lerp(hair, (isSoft(look) ? 0.22 : 0.4) * smooth(0.07, 0.015, Math.abs(y - by)) * smooth(0.08, 0.16, ax) * smooth(0.58, 0.46, ax));
      }
      if (look.lines) {
        const crease = (v, w) => smooth(w, 0, Math.abs(v));
        let k = 0;
        if (y > 0.3 && y < 0.62 && z > 0.5) k += 0.5 * crease(Math.sin((y + 0.02 * Math.sin(x * 9)) * 34), 0.22) * smooth(0.45, 0.15, ax);
        k += crease(ax - (0.15 + (-0.38 - y) * 0.52), 0.028) * (y < -0.36 && y > -0.74 && z > 0.6 ? 0.7 : 0);
        k += crease(Math.sin((y - (ax - 0.5) * 0.5) * 40), 0.3) * near(0.57, 0.0, 0.7, 0.1, 0.1, 0.15) * 0.7;
        c.lerp(shade, clamp(k, 0, 0.75));
        c.lerp(deep, 0.28 * smooth(0.74, 0.86, noise(x * 15, y * 15, z * 15)));                                  // age spots
      }
      if (look.stubble || look.beard) {
        const b = inBeard(x, y, z) + (ax < 0.26 && z > 0.72 && y < -0.5 && y > -0.6 ? 0.6 : 0);
        if (b > 0) c.lerp(hair, b * (look.beard ? 0.75 : 0.5) * (0.45 + 0.55 * noise(x * 55, y * 55, z * 55)));
      }
      if (look.style !== 'scarf') {
        const s = onScalp(x, y, z, look.style) * (z > -2 ? 1 : 0);
        if (s > 0 && !(ax > 0.78 && y < 0.14 && z > -0.36 && z < 0.14)) c.lerp(hair, s * (look.style === 'crop' || look.style === 'bald' ? 0.55 + 0.35 * noise(x * 50, y * 50, z * 50) : 0.94));
      }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    return g;
  }

  /* ---------- hair: ribbons that follow the skull and fall under their own weight ---------- */
  function ribbons() {
    const pos = [], nor = [], col = [], idx = [];
    return {
      add(pts, normals, width, color) {
        const first = pos.length / 3, n = pts.length;
        for (let i = 0; i < n; i++) {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], N = normals[i], p = pts[i];
          let sx = (b[1] - a[1]) * N[2] - (b[2] - a[2]) * N[1], sy = (b[2] - a[2]) * N[0] - (b[0] - a[0]) * N[2], sz = (b[0] - a[0]) * N[1] - (b[1] - a[1]) * N[0];
          const l = Math.hypot(sx, sy, sz) || 1, w = width * (1 - 0.8 * Math.pow(i / (n - 1), 2)) / 2;
          sx *= w / l; sy *= w / l; sz *= w / l;
          const k = 0.75 + 0.45 * (i / (n - 1));
          pos.push(p[0] - sx, p[1] - sy, p[2] - sz, p[0] + sx, p[1] + sy, p[2] + sz);
          for (let q = 0; q < 2; q++) { nor.push(N[0], N[1], N[2]); col.push(color.r * k, color.g * k, color.b * k); }
        }
        for (let i = 0; i < n - 1; i++) { const a = first + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      },
      geometry() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        g.setIndex(idx); return g;
      }
    };
  }
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const grad = (p, mood, d) => {
    const e = 0.03, c = d === undefined ? headSDF(p[0], p[1], p[2], mood) : d;
    return norm([headSDF(p[0] + e, p[1], p[2], mood) - c, headSDF(p[0], p[1] + e, p[2], mood) - c, headSDF(p[0], p[1], p[2] + e, mood) - c]);
  };
  const STYLE = {
    short: { n: 3200, len: 0.5, lift: 0.07, grav: 0.3, flow: p => [0.9, -0.25, p[2] > 0 ? 0.35 : -0.5] },
    crop: { n: 3800, len: 0.12, lift: 0.025, grav: 0.2, flow: () => [0.1, -0.3, 0.9] },
    bun: { n: 3400, len: 0.75, lift: 0.085, wide: 1.5, grav: 0, flow: p => [-p[0] * 0.7, 1.05 - p[1], -0.6 - p[2]] },
    long: { n: 3000, len: 2.2, lift: 0.07, grav: 1.4, flow: p => [p[0] > 0.06 ? 0.8 : -0.8, -0.2, p[2] > 0 ? -0.5 : -0.2] },
    curl: { n: 4200, len: 0.3, lift: 0.075, grav: 0, curl: 0.06, wide: 1.9, flow: p => [p[0], 0.2, p[2]] },
    mop: { n: 4200, len: 0.42, lift: 0.05, grav: 0.9, wave: 0.022, wide: 2.1, flow: p => [p[0] * 0.8, 0.1, p[2] * 0.7 + 0.4] },
    braids: { n: 2600, len: 0.8, lift: 0.04, grav: 0.35, flow: p => [p[0] > 0.04 ? 0.7 : -0.7, -0.5, -0.6] },
    bald: { n: 1400, len: 0.13, lift: 0.025, grav: 0.5, flow: () => [0, -1, -0.2] }
  };
  function growHair(look, mood, fine) {
    const R = ribbons(), color = new T.Color(look.hair), c = new T.Color();
    const style = look.cap && (look.style === 'mop' || look.style === 'curl' || look.style === 'short') ? 'crop' : look.style;
    const S = STYLE[style];
    const shade = k => c.copy(color).multiplyScalar(0.7 + 0.75 * hash(k * 1.7));
    if (S && look.style !== 'scarf') {
      const n = fine ? S.n : Math.round(S.n * 0.2), seg = fine ? 9 : 5, N = n * 2.4, width = (fine ? 0.016 : 0.045) * (S.wide || 1);
      for (let i = 0; i < N; i++) {
        const v = 1 - (i + 0.5) / N * 1.55, r = Math.sqrt(Math.max(0, 1 - v * v)), a = i * 2.39996 + hash(i) * 0.2;
        const dir = [Math.cos(a) * r, v, Math.sin(a) * r];
        if (onScalp(dir[0], dir[1], dir[2], style) < 0.55 + 0.35 * hash(i + 5)) continue;
        const rr = radius(dir[0], dir[1], dir[2], mood);
        let p = [dir[0] * rr, dir[1] * rr, dir[2] * rr];
        if (Math.abs(p[0]) > 0.8 && p[1] < 0.14 && p[2] > -0.36 && p[2] < 0.14) continue;      // not on the ears
        if (look.cap && p[1] > 0.3) continue;
        let f = norm(S.flow(p)), g = grad(p, mood);
        const lift = S.lift * (0.25 + 0.75 * hash(i + 9)), len = S.len * (0.7 + 0.6 * hash(i + 3)), step = len / (seg - 1);
        const pts = [p.slice()], ns = [g];
        for (let k = 1; k < seg; k++) {
          const t = k / (seg - 1);
          f = norm([f[0] + (hash(i + k * 7) - 0.5) * 0.25, f[1] - S.grav * step * 1.3, f[2] + (hash(i + k * 13) - 0.5) * 0.25]);
          if (!S.curl) {                                      // lie along the skull
            const along = f[0] * g[0] + f[1] * g[1] + f[2] * g[2];
            if (along < 0 || S.grav < 0.6) f = norm([f[0] - g[0] * along, f[1] - g[1] * along, f[2] - g[2] * along]);
          }
          p = [p[0] + f[0] * step, p[1] + f[1] * step, p[2] + f[2] * step];
          if (S.curl) { const ph = t * 12 + hash(i) * 6; p[0] += Math.cos(ph) * S.curl * 0.6; p[1] += Math.sin(ph) * S.curl * 0.6; p[2] += Math.sin(ph + 1.5) * S.curl * 0.5; }
          const d = headSDF(p[0], p[1], p[2], mood), want = lift * Math.min(1, t * 2.5);
          g = grad(p, mood, d);
          if (d < want || (d > want * 1.8 && S.grav < 0.6 && !S.curl)) { const m = want - d; p = [p[0] + g[0] * m, p[1] + g[1] * m, p[2] + g[2] * m]; }
          if (style === 'long' && p[2] > 0.5 && Math.abs(p[0]) < 0.55 && p[1] < 0.5) p[0] = (p[0] >= 0 ? 0.55 : -0.55);
          const q = S.wave ? [p[0] + Math.sin(t * 9 + i) * S.wave, p[1], p[2] + Math.cos(t * 8 + i) * S.wave] : p.slice();
          pts.push(q); ns.push(g);
        }
        R.add(pts, ns, width, shade(i));
      }
    }
    // a knot or braids
    if (style === 'bun') for (let i = 0; i < (fine ? 700 : 160); i++) {
      const tilt = (hash(i) - 0.5) * 2.4, spin = hash(i + 1) * 6.28, rad = 0.3 + hash(i + 2) * 0.07, pts = [], ns = [];
      for (let k = 0; k < 9; k++) {
        const a = spin + k * 0.32, u = [Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt)];
        pts.push([u[0] * rad * 1.15, 1.16 + u[1] * rad * 0.9, -0.5 + u[2] * rad]); ns.push(u);
      }
      R.add(pts, ns, fine ? 0.024 : 0.06, shade(i));
    }
    if (style === 'braids') for (const sx of [-1, 1]) for (let s = 0; s < 3; s++) for (let i = 0; i < (fine ? 60 : 14); i++) {
      const pts = [], ns = [], ox = (hash(i) - 0.5) * 0.09, oz = (hash(i + 1) - 0.5) * 0.09;
      for (let k = 0; k <= 40; k++) {
        const t = k / 40, ph = t * 22 + s * 2.094, w = 0.095 * (1 - t * 0.45);
        pts.push([sx * (0.8 + 0.06 * Math.sin(t * 2)) + Math.sin(ph) * w + ox, -0.25 - t * 1.7 + Math.sin(ph * 2) * 0.03, -0.2 + t * 0.35 + Math.cos(ph) * w * 0.8 + oz]);
        ns.push(norm([Math.sin(ph) + sx, 0.2, Math.cos(ph)]));
      }
      R.add(pts, ns, 0.03, shade(i * 3 + s));
    }
    // brows and lashes
    if (fine) for (const sx of [-1, 1]) {
      for (let i = 0; i < (isSoft(look) ? 130 : 240); i++) {
        const t = hash(i + sx * 40), ax = 0.12 + t * 0.43;
        const y = 0.19 + 0.032 * (1 - Math.pow((ax - 0.36) / 0.22, 2)) + (mood < 0 ? (ax - 0.34) * 0.22 : 0) + (hash(i + 70) - 0.5) * 0.055 * (1 - t * 0.5);
        const d = norm([sx * ax, y, 0.9]), r = radius(d[0], d[1], d[2], mood) + 0.012, a = [d[0] * r, d[1] * r, d[2] * r], g = grad(a, mood);
        const out = sx * (0.05 + t * 0.05), upw = (0.45 - t) * 0.04;
        R.add([a, [a[0] + out * 0.55, a[1] + upw * 0.7, a[2] - t * 0.015 + 0.006], [a[0] + out, a[1] + upw, a[2] - t * 0.035]], [g, g, g], 0.009, c.copy(color).multiplyScalar(0.55 + 0.4 * hash(i)));
      }
      for (let i = 0; i < 55; i++) {
        const q = i / 54 * 2 - 1, x = sx * EYE.x + q * 0.147, y = 0.008 + 0.046 * Math.sqrt(Math.max(0, 1 - q * q)) + q * sx * 0.013;
        const z = EYE.z + Math.sqrt(Math.max(0, (EYE.r + 0.025) ** 2 - (q * 0.15) ** 2 - y * y));
        const long = isSoft(look) ? 1.45 : 0.9;
        R.add([[x, y, z], [x + q * 0.012, y + 0.012 * long, z + 0.035 * long], [x + q * 0.022, y + 0.032 * long, z + 0.052 * long]], [[0, 0.4, 1], [0, 0.6, 1], [0, 1, 0.6]], 0.007, c.setRGB(0.012, 0.008, 0.006));
      }
    }
    if (look.beard) {
      const bc = new T.Color(look.beard);
      for (let i = 0; i < (fine ? 5200 : 700); i++) {
        const x = (hash(i) - 0.5) * 1.4, y = -0.45 - hash(i + 1) * 0.65;
        const mous = i % 9 === 0;
        const tx = mous ? (hash(i + 2) - 0.5) * 0.52 : x, ty = mous ? -0.545 - hash(i + 3) * 0.05 - Math.abs(tx) * 0.12 : y;
        const d = norm([tx, ty, 0.72]), r = radius(d[0], d[1], d[2], mood), a = [d[0] * r, d[1] * r, d[2] * r];
        if (!mous && inBeard(a[0], a[1], a[2]) < 0.5) continue;
        const g = grad(a, mood), len = 0.07 + 0.1 * hash(i + 4) * (a[1] < -0.8 ? 1.8 : 1);
        const f = norm([mous ? Math.sign(tx) * 0.8 : (hash(i + 5) - 0.5) * 0.5, mous ? -0.5 : -1, (hash(i + 6) - 0.3) * 0.4]);
        const m = [a[0] + g[0] * 0.03 + f[0] * len * 0.5, a[1] + g[1] * 0.03 + f[1] * len * 0.5, a[2] + g[2] * 0.03 + f[2] * len * 0.5];
        R.add([a, m, [m[0] + f[0] * len * 0.5, m[1] + f[1] * len * 0.5, m[2] + f[2] * len * 0.5 - 0.01]], [g, g, g], fine ? 0.012 : 0.04, c.copy(bc).multiplyScalar(0.65 + 0.7 * hash(i + 8)));
      }
    }
    return R.geometry();
  }

  /* ---------- polygonise a distance field (surface nets) ---------- */
  function polygonise(f, lo, hi, h) {
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const V = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), B = 4;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const c = f(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), far = Math.abs(c) > h * 5;
      for (let z = k; z < Math.min(nz, k + B); z++) for (let y = j; y < Math.min(ny, j + B); y++) for (let x = i; x < Math.min(nx, i + B); x++) V[at(x, y, z)] = far ? c : f(lo[0] + x * h, lo[1] + y * h, lo[2] + z * h);
    }
    const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { v[c] = V[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])]; if (v[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of edges) {
        if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]);
        x += corner[a][0] + (corner[b][0] - corner[a][0]) * t; y += corner[a][1] + (corner[b][1] - corner[a][1]) * t; z += corner[a][2] + (corner[b][2] - corner[a][2]) * t; n++;
      }
      cell[at(i, j, k)] = pos.length / 3;
      pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = V[at(i, j, k)] < 0;
      if (s !== (V[at(i + 1, j, k)] < 0)) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s);
      if (s !== (V[at(i, j + 1, k)] < 0)) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s);
      if (s !== (V[at(i, j, k + 1)] < 0)) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* ---------- hands and boots ---------- */
  const parts = {};
  function handGeo() {
    if (parts.hand) return parts.hand;
    const f = (x, y, z) => {
      let d = ell(x, y + 0.048, z, 0.019, 0.05, 0.04);
      d = smin(d, cone(x, y, z, 0, 0.02, 0, 0, -0.03, 0, 0.027, 0.024), 0.02);
      for (let i = 0; i < 4; i++) {
        const fz = -0.028 + i * 0.019, l = [0.036, 0.044, 0.047, 0.04][i];
        const a = cone(x, y, z, 0, -0.082, fz, 0.007, -0.082 - l * 0.62, fz * 1.06, 0.0098, 0.0087);
        const b = cone(x, y, z, 0.007, -0.082 - l * 0.62, fz * 1.06, 0.022, -0.082 - l, fz * 1.1, 0.0087, 0.0075);
        d = smin(d, smin(a, b, 0.004), 0.006);
      }
      let t = cone(x, y, z, 0.008, -0.022, 0.026, 0.018, -0.06, 0.05, 0.016, 0.011);
      t = smin(t, cone(x, y, z, 0.018, -0.06, 0.05, 0.025, -0.088, 0.053, 0.011, 0.0085), 0.006);
      return smin(d, t, 0.012);
    };
    return (parts.hand = polygonise(f, [-0.04, -0.15, -0.055], [0.05, 0.05, 0.07], 0.003));
  }
  function bootGeo() {
    if (parts.boot) return parts.boot;
    const f = (x, y, z) => {
      let d = cone(x, y, z, 0, 0.12, -0.005, 0, 0.04, -0.005, 0.054, 0.058);
      d = smin(d, ell(x, y - 0.035, z - 0.06, 0.058, 0.045, 0.12), 0.03);
      d = smax(d, -(y + 0.004), 0.008);
      return smin(d, ell(x, y - 0.006, z - 0.055, 0.063, 0.014, 0.128), 0.004);
    };
    return (parts.boot = polygonise(f, [-0.08, -0.02, -0.09], [0.08, 0.19, 0.2], 0.007));
  }

  /* ---------- the body: one skin of cloth over a posed skeleton ---------- */
  const POSES = C.POSES, F = C.FILM;
  function skeleton(name, wide) {
    const p = POSES[name] || POSES.stand, V = () => new T.Vector3();
    const m = (parent, x, y, z, rx, ry, rz) => parent.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new T.Vector3(1, 1, 1)));
    const at = mx => V().setFromMatrixPosition(mx);
    const root = new T.Matrix4(), hips = m(root, 0, F.hip - (p.drop || 0), 0), chest = m(hips, 0, 0, 0, p.chest);
    const J = { hips: at(hips), chest, head: m(chest, 0, F.headY, 0.012, p.head), arms: [], legs: [] };
    for (const [n, sx] of [['L', -1], ['R', 1]]) {
      const rz = p['arm' + n + 'z'] !== undefined ? p['arm' + n + 'z'] : sx * 0.11;
      const sh = m(chest, sx * 0.17 * wide, F.shoulderY - 0.014, -0.005, p['arm' + n], 0, rz);
      const el = m(sh, 0, -F.upper, 0, (p['elbow' + n] || 0), p['elbow' + n + 'y']);
      const wr = m(el, 0, -F.fore, 0);
      J.arms.push({ s: at(sh), e: at(el), w: at(wr), wrist: wr, sx });
      const hp = m(hips, sx * F.hipX * wide, -0.05, 0, p['leg' + n]), kn = m(hp, 0, -F.thigh, 0, p['knee' + n]), an = m(kn, 0, -F.shin, 0);
      J.legs.push({ h: at(hp), k: at(kn), a: at(an), sx });
    }
    return J;
  }
  const bodies = {};
  function bodyGeo(name, wide, heavy, h) {
    const key = [name, wide, heavy, h].join('|');
    if (bodies[key]) return bodies[key];
    const J = skeleton(name, wide), inv = J.chest.clone().invert().elements;
    const seg = (x, y, z, a, b, ra, rb) => cone(x, y, z, a.x, a.y, a.z, b.x, b.y, b.z, ra, rb);
    const neckTop = new T.Vector3(0, F.neckY + 0.085, -0.004).applyMatrix4(J.chest), neckLow = new T.Vector3(0, F.neckY - 0.07, -0.008).applyMatrix4(J.chest);
    const H = J.hips;
    function field(x, y, z, out) {
      const lx = inv[0] * x + inv[4] * y + inv[8] * z + inv[12], ly = inv[1] * x + inv[5] * y + inv[9] * z + inv[13], lz = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
      let t = ell(lx, ly - 0.315, lz - 0.004, 0.158 * wide, 0.17, 0.108 * heavy);                          // ribcage
      t = smin(t, ell(lx, ly - 0.13, lz, 0.128 * wide, 0.17, 0.092 * heavy * heavy), 0.09);                // belly
      t = smin(t, cone(lx, ly, lz, -0.11 * wide, 0.418, -0.012, 0.11 * wide, 0.418, -0.012, 0.057, 0.057), 0.07);
      t = smin(t, cone(lx, ly, lz, -0.105 * wide, 0.447, -0.025, 0, 0.5, -0.02, 0.037, 0.058), 0.05);
      t = smin(t, cone(lx, ly, lz, 0.105 * wide, 0.45, -0.025, 0, 0.5, -0.02, 0.04, 0.062), 0.05);
      let hips = ell(x - H.x, y - H.y + 0.02, z - H.z, 0.15 * wide, 0.12, 0.1);
      let legs = 1e9;
      for (const l of J.legs) legs = Math.min(legs, smin(seg(x, y, z, l.h, l.k, 0.088, 0.058), seg(x, y, z, l.k, l.a, 0.062, 0.05), 0.025));
      const trousers = smin(hips, legs, 0.045);
      let arms = 1e9;
      for (const a of J.arms) arms = Math.min(arms, smin(seg(x, y, z, a.s, a.e, 0.055, 0.041), seg(x, y, z, a.e, a.w, 0.045, 0.031), 0.022));
      const neck = seg(x, y, z, neckLow, neckTop, 0.058, 0.047);
      // folds where cloth gathers
      let fold = 0;
      for (const a of J.arms) { const q = Math.hypot(x - a.e.x, y - a.e.y, z - a.e.z); if (q < 0.1) fold += (1 - q / 0.1) * Math.sin((x + y * 1.7 + z) * 190); }
      for (const l of J.legs) { const q = Math.hypot(x - l.k.x, y - l.k.y, z - l.k.z); if (q < 0.12) fold += (1 - q / 0.12) * Math.sin((y * 1.9 + x * 0.6) * 130); }
      if (ly < 0.22 && ly > 0.02) fold += smooth(0.22, 0.06, ly) * Math.sin(ly * 120 + lx * 45 + noise(lx * 18, ly * 9, lz * 18) * 12) * 0.3 * noise(lx * 9 + 3, ly * 7, lz * 9);
      const rough = (noise(x * 22, y * 17, z * 22) - 0.5) * 0.009 + fold * 0.0032;
      const shirt = smin(t, arms, 0.022) + rough;
      const low = trousers + rough * 0.8;
      if (out) { out[0] = shirt; out[1] = low; out[2] = neck; out[3] = ly; out[4] = lx; out[5] = lz; }
      return Math.min(smin(shirt, low, 0.012), neck);
    }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    const grow = (v, r) => { [v.x, v.y, v.z].forEach((q, i) => { lo[i] = Math.min(lo[i], q - r); hi[i] = Math.max(hi[i], q + r); }); };
    for (const a of J.arms) { grow(a.s, 0.12); grow(a.e, 0.09); grow(a.w, 0.07); }
    for (const l of J.legs) { grow(l.h, 0.16); grow(l.k, 0.1); grow(l.a, 0.08); }
    grow(neckTop, 0.08); grow(H, 0.2); grow(new T.Vector3(0, 0.3, 0).applyMatrix4(J.chest), 0.2);
    const g = polygonise((x, y, z) => field(x, y, z), lo, hi, h);
    const p = g.attributes.position, region = new Uint8Array(p.count), extra = new Float32Array(p.count * 3), o = [];
    for (let i = 0; i < p.count; i++) {
      field(p.getX(i), p.getY(i), p.getZ(i), o);
      region[i] = o[2] < o[0] - 0.002 && o[2] < o[1] ? 2 : o[0] < o[1] ? 0 : 1;
      extra[i * 3] = o[4]; extra[i * 3 + 1] = o[3]; extra[i * 3 + 2] = o[5];
    }
    return (bodies[key] = { g, J, region, extra });
  }
  function dress(body, look, o) {
    const g = body.g.clone(), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
    const shirt = new T.Color(look.cloth), low = new T.Color(o.legs || '#2c3038'), skin = new T.Color(look.skin).multiplyScalar(0.94), mud = new T.Color('#2e2218'), leather = new T.Color('#160f0a');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), lx = body.extra[i * 3], ly = body.extra[i * 3 + 1], lz = body.extra[i * 3 + 2], r = body.region[i];
      c.copy(r === 0 ? shirt : r === 1 ? low : skin);
      if (r !== 2) {
        c.multiplyScalar(0.86 + 0.28 * noise(x * 9, y * 9, z * 9));                                                  // faded, uneven dye
        c.lerp(mud, 0.5 * smooth(0.55, 0.82, noise(x * 5.5 + 7, y * 4, z * 5.5)) * (r === 1 ? 1 : 0.65));             // grime
        if (r === 0 && lz > 0.03 && Math.abs(lx) < 0.2) {
          if (Math.abs(lx - 0.013) < 0.004 || Math.abs(lx + 0.013) < 0.004) c.multiplyScalar(0.55);                   // button band
          const px = Math.abs(Math.abs(lx) - 0.085), py = ly - 0.33;
          if ((px < 0.045 && Math.abs(py + 0.045) < 0.003) || (px < 0.046 && Math.abs(py - 0.03) < 0.004) || (Math.abs(px - 0.043) < 0.0035 && py > -0.046 && py < 0.03)) c.multiplyScalar(0.62);
        }
      } else c.multiplyScalar(0.92 + 0.14 * noise(x * 60, y * 60, z * 60));
      if (r !== 2 && Math.abs(ly - 0.035) < 0.022 && Math.abs(lx) < 0.2 && Math.abs(lz) < 0.14) c.copy(leather);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    // cylindrical coordinates for the weave
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = Math.atan2(p.getZ(i), p.getX(i)) * 0.6; uv[i * 2 + 1] = p.getY(i) * 2.2; }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  }
  let cloth = null;
  function weave() {
    if (cloth) return cloth;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 3) { x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(i, 0, 1, 256); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, i, 256, 1); }
    for (let i = 0; i < 2500; i++) { x.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'; x.fillRect(hash(i + 1) * 256, hash(i + 2) * 256, 2, 1); }
    cloth = new T.CanvasTexture(c); cloth.wrapS = cloth.wrapT = T.RepeatWrapping; cloth.repeat.set(5, 5);
    return cloth;
  }

  /* ---------- eyes ---------- */
  let eyes = {};
  function eyeGeo(color) {
    if (eyes[color]) return eyes[color];
    const g = new T.SphereGeometry(EYE.r, 48, 48); g.rotateX(Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color(), iris = new T.Color(color), white = new T.Color('#b9b0a8'), pink = new T.Color('#a8766c');
    for (let i = 0; i < p.count; i++) {
      const a = Math.acos(clamp(p.getZ(i) / EYE.r, -1, 1)), x = p.getX(i), y = p.getY(i);
      if (a < 0.13) c.setRGB(0.004, 0.003, 0.003);
      else if (a < 0.36) { c.copy(iris).multiplyScalar(0.6 + 0.9 * hash(Math.floor(Math.atan2(y, x) * 22)) * smooth(0.13, 0.3, a)); if (a > 0.31) c.multiplyScalar(0.35); }
      else c.copy(white).lerp(pink, smooth(0.5, 1.2, a));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    return (eyes[color] = g);
  }

  const add = (parent, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  /* small differences of bone and flesh, the same each time for the same look */
  function features(look) {
    const k = [look.skin, look.hair, look.style, look.cloth].join('').split('').reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);
    const soft = isSoft(look);
    const r = i => hash(k * 0.013 + i) - 0.5;
    return { jaw: (soft ? 0.86 : 1.03) + r(1) * 0.14 + (look.wide ? 0.08 : 0), nose: (soft ? 0.86 : 1) + r(2) * 0.3, lips: (soft ? 1.12 : 0.94) + r(3) * 0.24,
      long: 1 + r(4) * 0.09, wide: 1 + r(5) * 0.08 + (look.wide ? 0.04 : look.thin ? -0.05 : 0), eyes: r(6) };
  }
  function warp(g, f) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const jaw = smooth(-0.3, -0.85, y);
      x *= 1 + (f.jaw - 1) * jaw;
      const n = smooth(0.34, 0.08, Math.hypot(x, (y + 0.32) * 0.8)) * smooth(0.7, 0.95, z);
      x *= 1 + (f.nose - 1) * n; z += (f.nose - 1) * 0.13 * n;
      const l = smooth(0.34, 0.1, Math.hypot(x * 0.8, y + 0.68)) * smooth(0.6, 0.85, z);
      y = -0.668 + (y + 0.668) * (1 + (f.lips - 1) * l);
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  function makeHead(look, o, fine) {
    const mood = o.mood || 0, head = new T.Group();
    const skin = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new T.Color('#c0604a'), clearcoat: 0.12, clearcoatRoughness: 0.45 });
    const f = features(look);
    add(head, warp(paint(headMesh(mood, fine), look, o), f), skin);
    const eyeM = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 });
    const lids = [], lidM = new T.MeshStandardMaterial({ color: new T.Color(look.skin).multiplyScalar(0.82), roughness: 0.6 });
    for (const sx of [-1, 1]) {
      const e = add(head, eyeGeo(look.eyes || (hash(look.skin.length + sx * 0 + look.hair.charCodeAt(2)) > 0.7 ? '#4a5a52' : '#3a2214')).clone(), eyeM, sx * EYE.x, EYE.y, EYE.z);
      e.rotation.y = -sx * 0.045;
      const lid = add(head, new T.SphereGeometry(EYE.r + 0.014, 24, 16, 0, Math.PI, 0, Math.PI), lidM, sx * EYE.x, EYE.y, EYE.z);
      lid.rotation.y = 0; lid.visible = false; lids.push(lid);
    }
    const hairM = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.05, side: T.DoubleSide });
    add(head, growHair(look, mood, fine), hairM);
    const soft = col => new T.MeshStandardMaterial({ color: col, roughness: 0.92, bumpMap: weave(), bumpScale: 1.2, side: T.DoubleSide });
    const wrap = (line, off, color) => {                      // a cap or scarf lying on the skull
      const g = headMesh(mood, false).clone(), p = g.attributes.position, nr = g.attributes.normal, keep = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z);
        keep[i] = y / l > line(x / l, y / l, z / l);
        const k = off * (1 + 0.5 * noise(x * 6, y * 6, z * 6));
        p.setXYZ(i, x + nr.getX(i) * k, y + nr.getY(i) * k, z + nr.getZ(i) * k);
      }
      const ix = g.index.array, out = [];
      for (let i = 0; i < ix.length; i += 3) if (keep[ix[i]] && keep[ix[i + 1]] && keep[ix[i + 2]]) out.push(ix[i], ix[i + 1], ix[i + 2]);
      g.setIndex(out); g.computeVertexNormals();
      add(head, g, soft(color));
    };
    if (look.style === 'scarf') {
      wrap((x, y, z) => hairline(x, y, z) - 0.06, 0.075, '#8e3a2c');
      add(head, new T.SphereGeometry(0.2, 20, 14), soft('#8e3a2c'), 0.55, 0.05, -0.82);
    }
    if (look.cap) {
      wrap((x, y, z) => 0.38 + 0.18 * z, 0.09, look.cap);
      const brim = add(head, new T.CylinderGeometry(0.58, 0.62, 0.05, 40, 1, false, -Math.PI / 2, Math.PI), soft(look.cap), 0, 0.64, 0.52);
      brim.scale.z = 1.05; brim.rotation.x = 0.14;
    }
    if (look.glasses) {
      const rim = new T.MeshStandardMaterial({ color: '#2a241e', roughness: 0.25, metalness: 0.85 });
      const pane = new T.MeshPhysicalMaterial({ color: 0xcfe0e4, roughness: 0.02, transparent: true, opacity: 0.1, clearcoat: 1, depthWrite: false });
      const tube = pts => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q => new T.Vector3(q[0], q[1], q[2]))), 24, 0.014, 8, false);
      for (const sx of [-1, 1]) {
        add(head, new T.TorusGeometry(0.205, 0.014, 8, 44), rim, sx * 0.34, -0.005, 1.04).scale.y = 0.85;
        add(head, new T.CircleGeometry(0.205, 36), pane, sx * 0.34, -0.005, 1.04).scale.y = 0.85;
        add(head, tube([[sx * 0.545, 0.02, 1.03], [sx * 0.82, 0.07, 0.62], [sx * 0.95, 0.09, 0.0], [sx * 0.94, -0.06, -0.24]]), rim);
      }
      add(head, tube([[-0.14, 0.03, 1.05], [0, 0.09, 1.1], [0.14, 0.03, 1.05]]), rim);
    }
    if (o.hurt) {
      wrap((x, y, z) => y > 0.7 ? 2 : 0.3 + 0.1 * z, 0.11, '#cfc8b6');
      add(head, new T.SphereGeometry(0.11, 14, 10), new T.MeshStandardMaterial({ color: '#6e1a14', roughness: 0.6 }), 0.34, 0.5, 0.9).scale.set(1.3, 0.9, 0.4);
    }
    if (look.cut) add(head, new T.BoxGeometry(0.2, 0.07, 0.02), new T.MeshStandardMaterial({ color: '#d9d2bf', roughness: 0.9 }), 0.4, 0.37, 0.93).rotation.set(0.35, 0.4, -0.7);
    return { head, lids };
  }

  /* look: {skin, hair, style, cloth, beard, glasses, lines, stubble, cap, wide, thin, coat, cut}
   * o: {mood, tired, hurt, legs, pose, child, detail: 'close' | 'mid' | 'far', bustOnly} */
  function person(look, o) {
    o = o || {};
    const detail = o.detail || 'far', fine = detail !== 'far';
    const root = new T.Group(), wide = look.wide ? 1.13 : look.thin ? 0.9 : 1, heavy = look.wide ? 1.16 : 1;
    const b = bodyGeo(o.pose || 'stand', wide, heavy, detail === 'close' ? 0.0068 : detail === 'mid' ? 0.009 : 0.017);
    const body = new T.Group(); root.add(body);
    add(body, dress(b, look, o), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.9, sheen: 0.5, sheenRoughness: 0.7, sheenColor: new T.Color(look.cloth).multiplyScalar(0.6), bumpMap: weave(), bumpScale: fine ? 1.4 : 0.6 }));
    const J = b.J;
    // collar, buttons and buckle ride on the chest
    const chest = new T.Group(); J.chest.decompose(chest.position, chest.quaternion, chest.scale); body.add(chest);
    const cm = new T.MeshStandardMaterial({ color: look.coat ? '#bdb6a8' : new T.Color(look.cloth).multiplyScalar(0.82), roughness: 0.9, bumpMap: weave(), bumpScale: 1, side: T.DoubleSide });
    const collar = new T.CylinderGeometry(0.056, 0.077, 0.045, 36, 3, true, 0.36, Math.PI * 2 - 0.72);
    add(chest, collar, cm, 0, F.neckY - 0.012, -0.004).rotation.x = 0.14;
    for (const sx of [-1, 1]) {
      const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(sx * 0.05, 0.008); s.lineTo(sx * 0.038, -0.038); s.lineTo(sx * 0.006, -0.02);
      const flap = add(chest, new T.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), cm, sx * 0.012, F.neckY - 0.018, 0.064);
      flap.rotation.set(-0.5, sx * 0.34, 0);
    }
    const button = new T.MeshStandardMaterial({ color: '#241c14', roughness: 0.35 });
    for (let i = 0; i < 4; i++) add(chest, new T.SphereGeometry(0.0085, 12, 8), button, 0, 0.14 + i * 0.082, [0.098, 0.103, 0.112, 0.106][i] * heavy + 0.004).scale.z = 0.45;
    add(chest, new T.BoxGeometry(0.05, 0.036, 0.012), new T.MeshStandardMaterial({ color: '#7a6c4a', metalness: 0.85, roughness: 0.4 }), 0, 0.035, 0.1 * heavy * heavy);
    if (look.coat) add(chest, new T.BoxGeometry(0.028, 0.2, 0.006), new T.MeshStandardMaterial({ color: '#5a1e1c', roughness: 0.5 }), 0, 0.37, 0.117).rotation.x = -0.06;

    const skin = new T.MeshPhysicalMaterial({ color: new T.Color(look.skin).multiplyScalar(0.92), roughness: 0.55, sheen: 0.35, sheenColor: new T.Color('#c0604a') });
    for (const a of J.arms) {
      const h = add(body, handGeo().clone(), skin);
      a.wrist.decompose(h.position, h.quaternion, h.scale);
      if (a.sx > 0) h.scale.x = -1;
      const cuff = add(body, new T.CylinderGeometry(0.036, 0.035, 0.035, 24, 1, true), cm);
      cuff.position.copy(a.w).lerp(a.e, 0.07); cuff.quaternion.copy(h.quaternion);
    }
    const leather = new T.MeshStandardMaterial({ color: '#1d150f', roughness: 0.48, bumpMap: weave(), bumpScale: 0.7 });
    for (const l of J.legs) add(body, bootGeo().clone(), leather, l.a.x, l.a.y - 0.055, l.a.z).rotation.y = l.sx * 0.12;

    const made = makeHead(look, o, fine);
    const neckJoint = new T.Group(); J.head.decompose(neckJoint.position, neckJoint.quaternion, neckJoint.scale); body.add(neckJoint);
    const head = made.head, f = features(look); head.scale.setScalar(F.headR);
    head.scale.x *= f.wide; head.scale.y *= f.long;
    neckJoint.add(head);
    root.userData = { head, lids: made.lids, body, baseY: 0 };
    if (o.child) root.scale.setScalar(0.7);
    return root;
  }
  /* breathing, blinking, small movements of the head */
  function alive(root, t, n) {
    const u = root.userData;
    const blink = (t + n * 1.37) % 4.3 < 0.12;
    for (const l of u.lids) l.visible = blink;
    u.body.scale.set(1, 1 + Math.sin(t * 1.7 + n) * 0.0016, 1 + Math.sin(t * 1.7 + n) * 0.006);
    u.head.rotation.y = Math.sin(t * 0.43 + n * 2) * 0.07; u.head.rotation.z = Math.sin(t * 0.31 + n) * 0.02;
  }

  C.setups.push(lib => { T = lib.T; });
  C.person = person; C.alive = alive;
})();
