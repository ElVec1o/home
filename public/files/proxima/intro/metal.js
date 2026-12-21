/* The visitor: an iron-nickel body (a piece of a differentiated core), built for the film and for nothing else.
   Shape: a convex polyhedron of ~40 planes cut from an elongated ellipsoid (soft-max of the plane distances rounds each edge a little, as ablation does),
   thumbprint pits (regmaglypts) pressed in with raised burnished rims, one saw-flat seam face that the body will later part along, and one sheared fracture
   with stepped hackle. Seam face: Widmanstatten pattern (four families of kamacite plates with taenite edges, in random crystal domains).
   Fracture: cleavage facets that glint. Crust: blue-black fusion crust with heat-tinted oxide on the edges and burnished bare iron on the ridges.
   Shading: own GGX with anisotropic highlight (the saw marks), split-sum environment from a drawn star/Earth-shine cube.
   Nothing here is shared with Sotto's cratered rock or the old film's sphere. Constants: MODEL physical, TUNING taste. */
(function () {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- JS side: shape ---------- */
  function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* planes of the body: {n:[x,y,z], h, tag}. Axes: long x, then y, z (MODEL: aspect 12 : 6.6 : 4.8 like an elongated octahedrite fragment) */
  function bodyPlanes(seed, ax, count, cutDeep) {
    const R = mulberry(seed), P = [];
    for (let i = 0; i < count; i++) {
      let x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const sup = Math.hypot(ax[0] * x, ax[1] * y, ax[2] * z);                      // support distance of the ellipsoid in that direction
      P.push({ n: [x, y, z], h: sup * (i < 7 ? (cutDeep || 0.68) + R() * 0.12 : 0.84 + R() * 0.13), tag: 0, bare: R() < 0.38 ? 0.55 + R() * 0.45 : 0 });
    }
    // a body must be closed in every direction: with only random planes, some rays met none and the vertex flew off to infinity (the holes and the curled sheets of v0.3).
    // These 14 planes (3 axes both ways, 4 cube diagonals both ways) hold the shape inside a loose box-and-diamond around the ellipsoid, so the polytope is always bounded.
    const fixed = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,1],[-1,-1,-1],[1,1,-1],[-1,-1,1],[1,-1,1],[-1,1,-1],[-1,1,1],[1,-1,-1]];
    for (const f of fixed) { const l = Math.hypot(f[0], f[1], f[2]); const n = [f[0] / l, f[1] / l, f[2] / l]; P.push({ n, h: Math.hypot(ax[0] * n[0], ax[1] * n[1], ax[2] * n[2]) * 1.02, tag: 0, bare: 0 }); }
    return P;
  }
  const K0 = 20;                                                                     // TUNING: soft-max sharpness: higher is sharper edges (the shards use 70: a broken piece has crisp edges)
  function radial(P, c, dx, dy, dz, wOut, KK, ell) {
    const K = KK || K0;
    let amax = 0; const n = P.length, a = radial.a || (radial.a = new Float64Array(256));
    for (let i = 0; i < n; i++) { const p = P[i], den = p.n[0] * dx + p.n[1] * dy + p.n[2] * dz; if (den > 1e-5) { const v = den / Math.max(1e-4, p.h - (p.n[0] * c[0] + p.n[1] * c[1] + p.n[2] * c[2])); a[i] = v; if (v > amax) amax = v; } else a[i] = 0; }
    // the envelope of a real iron: an irregular lumpy ellipsoid (the ray from the centre c meets it in closed form; the lumps scale that distance), cut by the planes through a soft maximum
    let ellW = 0;
    if (ell) { const ax = ell.ax, ia = 1 / ax[0], ib = 1 / ax[1], ic = 1 / ax[2];
      const A = (dx * ia) * (dx * ia) + (dy * ib) * (dy * ib) + (dz * ic) * (dz * ic), B = 2 * (c[0] * dx * ia * ia + c[1] * dy * ib * ib + c[2] * dz * ic * ic), C = (c[0] * ia) * (c[0] * ia) + (c[1] * ib) * (c[1] * ib) + (c[2] * ic) * (c[2] * ic) - 1;
      let r = (-B + Math.sqrt(Math.max(B * B - 4 * A * C, 0))) / (2 * A); const qx = c[0] + dx * r, qy = c[1] + dy * r, qz = c[2] + dz * r;
      r *= 1 + ell.lump(qx, qy, qz); wOut.ex = qx; wOut.ey = qy; wOut.ez = qz; const v = 1 / Math.max(r, 1e-3); a[n] = v; if (v > amax) amax = v; ellW = n + 1; }
    const nn = ell ? n + 1 : n;
    let sum = 0; for (let i = 0; i < nn; i++) { if (a[i] > 0) { const q = Math.pow(a[i] / amax, K); a[i] = q; sum += q; } }
    let ws = 0, wf = 0, wb = 0, nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) { const q = a[i] / sum; if (!q) continue; const p = P[i]; nx += q * p.n[0]; ny += q * p.n[1]; nz += q * p.n[2]; if (p.tag === 1) ws += q; else if (p.tag === 2) wf += q; else wb += q * (p.bare || 0); }
    if (ell) wOut.we = a[n] / sum;
    const F = amax * Math.pow(sum, 1 / K); wOut.ws = ws; wOut.wf = wf; wOut.wb = wb; wOut.nx = nx; wOut.ny = ny; wOut.nz = nz;
    return F > 1e-6 ? 1 / F : 4;                                                       // never at infinity
  }
  /* regmaglypts: the thumbprints a meteorite carves in its own surface while it falls. Cellular dimples in 3-D (flat floor, steep wall, a raised burnished ridge between neighbours), two sizes.
     Returns displacement, depth (0..1, for the shading) and ridge (0..1, bright bare metal on the ridges). TUNING: sizes and depths. */
  function ih(x, y, z, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1103515245) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  const REG = { d: 0, deep: 0, ridge: 0 };
  function regmag(x, y, z, cs, dep, seed) {
    const X = x / cs, Y = y / cs, Z = z / cs, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z); let f1 = 9, f2 = 9, cx = 0, cy = 0, cz = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = ix + i, gy = iy + j, gz = iz + k, dx = gx + 0.15 + 0.7 * ih(gx, gy, gz, seed) - X, dy = gy + 0.15 + 0.7 * ih(gx, gy, gz, seed + 1) - Y, dz = gz + 0.15 + 0.7 * ih(gx, gy, gz, seed + 2) - Z, d = dx * dx + dy * dy + dz * dz;
      if (d < f1) { f2 = f1; f1 = d; cx = gx; cy = gy; cz = gz; } else if (d < f2) f2 = d; }
    f1 = Math.sqrt(f1); f2 = Math.sqrt(f2);
    const pres = ih(cx, cy, cz, seed + 5) > 0.42 ? 0.35 + 0.65 * ih(cx, cy, cz, seed + 6) : 0, R = 0.5 + 0.12 * ih(cx, cy, cz, seed + 7), k = f1 / R;
    const wall = k < 1 ? 1 - (k < 0.45 ? 0 : (k - 0.45) / 0.55) : 0, sw = wall * wall * (3 - 2 * wall), edge = f2 - f1;
    REG.d = -dep * pres * sw + dep * 0.18 * pres * Math.exp(-Math.pow((k - 1.02) / 0.16, 2)); REG.deep = pres * sw; REG.ridge = Math.exp(-edge * edge / 0.004) * 0.55;
    return REG;
  }
  function interior(P, lo, hi, R) {                                                  // a point well inside the polyhedron: the best of many samples (largest smallest slack)
    let best = null, bs = -1e9;
    for (let k = 0; k < 900; k++) {
      const p = [lo[0] + (hi[0] - lo[0]) * R(), lo[1] + (hi[1] - lo[1]) * R(), lo[2] + (hi[2] - lo[2]) * R()]; let m = 1e9;
      for (const q of P) m = Math.min(m, q.h - (q.n[0] * p[0] + q.n[1] * p[1] + q.n[2] * p[2]));
      if (m > bs) { bs = m; best = p; }
    }
    return best;
  }

  const nh = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
  function vnoise(x, y, z) { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(nh(ix, iy, iz), nh(ix + 1, iy, iz), u), L(nh(ix, iy + 1, iz), nh(ix + 1, iy + 1, iz), u), v), L(L(nh(ix, iy, iz + 1), nh(ix + 1, iy, iz + 1), u), L(nh(ix, iy + 1, iz + 1), nh(ix + 1, iy + 1, iz + 1), u), v), w); }

  /* a cube-sphere with shared vertices on the cube edges (no lighting seam, no poles) */
  function cubeSphere(T, N) {
    const pos = [], idx = [], map = new Map(), key = (x, y, z) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5);
    const faces = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 1, 0, 1, 0, 0, 0, 0, -1], [0, -1, 0, 1, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0], [0, 0, -1, -1, 0, 0, 0, 1, 0]];
    const get = (x, y, z) => { const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; const k = key(x, y, z); let i = map.get(k); if (i === undefined) { i = pos.length / 3; map.set(k, i); pos.push(x, y, z); } return i; };
    for (const f of faces) {
      const row = [];
      for (let j = 0; j <= N; j++) { const a = Math.tan((j / N - 0.5) * Math.PI / 2); const r = []; for (let i = 0; i <= N; i++) { const b = Math.tan((i / N - 0.5) * Math.PI / 2); r.push(get(f[0] + f[3] * b + f[6] * a, f[1] + f[4] * b + f[7] * a, f[2] + f[5] * b + f[8] * a)); } row.push(r); }
      const flip = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = row[j][i], b = row[j][i + 1], c = row[j + 1][i + 1], d = row[j + 1][i]; idx.push(a, b, c, a, c, d); }
    }
    return { dirs: new Float32Array(pos), index: new Uint32Array(idx) };
  }

  let SPHERES = {};
  /* one half (or a shard) of the body: geometry centred on its own centroid. opts {planes, lo, hi, N, seed, pits, pitDepth, hackle, noPits} */
  function makeGeometry(T, o) {
    const key = o.N; const S = SPHERES[key] || (SPHERES[key] = cubeSphere(T, o.N)), nv = S.dirs.length / 3, R = mulberry(o.seed || 5);
    const P = o.planes, c = o.center || interior(P, o.lo, o.hi, R);
    const pit = [], pn = o.pits == null ? 150 : o.pits;                               // pit centres: jittered Fibonacci on the sphere
    for (let i = 0; i < pn; i++) { const y = 1 - (i + 0.5) / pn * 2, rr = Math.sqrt(1 - y * y), a = i * 2.399963 + R() * 0.9; const q = [Math.cos(a) * rr + (R() - 0.5) * 0.12, y + (R() - 0.5) * 0.12, Math.sin(a) * rr + (R() - 0.5) * 0.12], l = Math.hypot(q[0], q[1], q[2]);
      pit.push({ d: [q[0] / l, q[1] / l, q[2] / l], rho: (o.pitSize || 0.15) * (0.6 + R() * 0.9), dep: (o.pitDepth || 0.26) * (0.4 + R() * 0.9) }); }
    const pos = new Float32Array(nv * 3), msk = new Float32Array(nv * 4), w = {};
    for (let v = 0; v < nv; v++) {
      const dx = S.dirs[v * 3], dy = S.dirs[v * 3 + 1], dz = S.dirs[v * 3 + 2];
      let r = radial(P, c, dx, dy, dz, w, o.K, o.ell);
      let disp = 0, rim = 0, deep = 0;
      if (o.ell) {
        const px = c[0] + dx * r, py = c[1] + dy * r, pz = c[2] + dz * r, flat = clamp(1 - w.ws * 2.5, 0, 1) * clamp(1 - w.wf * 1.8, 0, 1) * clamp(w.we * 1.15, 0, 1) * (0.4 + 0.6 * clamp(w.we * 3 - 1, 0, 1));
        const g1 = regmag(px, py, pz, 0.78, o.pitDepth || 0.11, 3), d1 = g1.d, dp1 = g1.deep, rg1 = g1.ridge, g2 = regmag(px, py, pz, 0.37, (o.pitDepth || 0.11) * 0.38, 9);
        disp += (d1 + g2.d) * flat; deep = clamp(dp1 * flat * 0.9 + g2.deep * flat * 0.3, 0, 1); rim = clamp(rg1 * 0.5 * flat + w.wb * 0.6 + o.ell.bare(px, py, pz) * flat, 0, 1);
      }
      if (o.ell && o.batter) {                                                       // a battered iron: impact scars, creases, stepped plates (flat faces stay flat)
        const px = c[0] + dx * r, py = c[1] + dy * r, pz = c[2] + dz * r, flat2 = clamp(1 - w.ws * 3, 0, 1) * clamp(1 - w.wf * 3, 0, 1);
        disp += o.batter(px, py, pz) * flat2;
      }
      if (!o.noPits && !o.ell) {
        const flat = clamp(1 - w.ws * 2.5, 0, 1) * clamp(1 - w.wf * 1.6, 0, 1);       // none on the saw-flat face, fewer on the fracture
        for (let j = 0; j < pit.length; j++) {
          const q = pit[j], cs = q.d[0] * dx + q.d[1] * dy + q.d[2] * dz; if (cs < 0.6) continue; const th = Math.acos(clamp(cs, -1, 1));
          if (th < q.rho) { const k = th / q.rho, b = 0.5 + 0.5 * Math.cos(Math.PI * k); disp -= q.dep * b * b * flat; deep = Math.max(deep, b * flat); }
        }
      }
      if (w.wf > 0.05 && o.hackle) {                                                  // sheared fracture: parallel steps across the face
        const px = c[0] + dx * r, py = c[1] + dy * r, pz = c[2] + dz * r, s = (px * 0.62 + py * 0.25 - pz * 0.74) * 3.1 + 1.6 * Math.sin(py * 2.3 + pz * 1.7) + 1.2 * Math.sin(px * 1.9 - py * 2.6), st = s - Math.floor(s);
        disp += w.wf * ((vnoise(px * 3.3, py * 3.3 + 5, pz * 3.3) - 0.5) * 0.08 + (vnoise(px * 8.1 + 2, py * 8.1, pz * 8.1) - 0.5) * 0.03);
      }
      if (o.jag) {                                                                    // a broken piece is not a polyhedron: ragged edges, hackle ridges and chips at three scales, strongest on the fracture faces
        const px = dx * r, py = dy * r, pz = dz * r, sd = o.seed * 1.7, fw = clamp(w.wf * 1.4 + 0.25, 0, 1);
        disp += o.jag * fw * ((vnoise(px * 2.6 + sd, py * 2.6, pz * 2.6) - 0.5) * 0.7 + (vnoise(px * 6.1, py * 6.1 + sd, pz * 6.1) - 0.5) * 0.32 + (vnoise(px * 14, py * 14, pz * 14 + sd) - 0.5) * 0.1 + Math.max(0, Math.sin((px * 0.7 + py * 1.3 - pz * 0.4) * 9 + sd)) * 0.05);
      }
      r += disp;
      pos[v * 3] = dx * r; pos[v * 3 + 1] = dy * r; pos[v * 3 + 2] = dz * r;       // geometry is built around the centre c; the mesh is then placed at c
      msk[v * 4] = clamp(w.ws * 1.15, 0, 1); msk[v * 4 + 1] = clamp(w.wf * 1.15, 0, 1); msk[v * 4 + 2] = o.ell ? clamp(rim, 0, 1) : clamp(w.wb * 1.1, 0, 1); msk[v * 4 + 3] = deep;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aMask', new T.BufferAttribute(msk, 4)); g.setIndex(new T.BufferAttribute(S.index, 1));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.center = c;
    g.setAttribute('aCurv', new T.BufferAttribute(curvature(pos, g.attributes.normal.array, S.index), 2));
    return g;
  }
  /* curvature for the wear: x = convexity of the lightly smoothed surface (edges and corners, 1 on a sharp ridge), y = the surface minus a strongly smoothed copy along the normal (+ on bumps and rims, - in pits and hollows).
     Both are scaled by their own 95th percentile, so that every mesh and every scale of shard uses the whole range. MODEL: a Laplacian on the mesh graph; TUNING: iterations. */
  function curvature(pos, nor, idx) {
    const nv = pos.length / 3, nb = new Int32Array(nv * 8).fill(-1), dg = new Uint8Array(nv);
    const add = (a, b) => { const d = dg[a]; if (d >= 8) return; for (let k = 0; k < d; k++) if (nb[a * 8 + k] === b) return; nb[a * 8 + d] = b; dg[a] = d + 1; };
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; add(a, b); add(b, a); add(b, c); add(c, b); add(c, a); add(a, c); }
    const avg = (P, Q) => { for (let v = 0; v < nv; v++) { let x = 0, y = 0, z = 0; const d = dg[v]; for (let k = 0; k < d; k++) { const j = nb[v * 8 + k]; x += P[j * 3]; y += P[j * 3 + 1]; z += P[j * 3 + 2]; } if (d) { Q[v * 3] = 0.5 * P[v * 3] + 0.5 * x / d; Q[v * 3 + 1] = 0.5 * P[v * 3 + 1] + 0.5 * y / d; Q[v * 3 + 2] = 0.5 * P[v * 3 + 2] + 0.5 * z / d; } else { Q[v * 3] = P[v * 3]; Q[v * 3 + 1] = P[v * 3 + 1]; Q[v * 3 + 2] = P[v * 3 + 2]; } } };
    let A = Float32Array.from(pos), Bf = new Float32Array(pos.length); for (let i = 0; i < 2; i++) { avg(A, Bf); const t = A; A = Bf; Bf = t; }
    const P2 = Float32Array.from(A); for (let i = 0; i < 8; i++) { avg(A, Bf); const t = A; A = Bf; Bf = t; }
    const ed = new Float32Array(nv), ca = new Float32Array(nv);
    for (let v = 0; v < nv; v++) { let x = 0, y = 0, z = 0; const d = dg[v] || 1; for (let k = 0; k < dg[v]; k++) { const j = nb[v * 8 + k]; x += P2[j * 3]; y += P2[j * 3 + 1]; z += P2[j * 3 + 2]; }
      const lx = x / d - P2[v * 3], ly = y / d - P2[v * 3 + 1], lz = z / d - P2[v * 3 + 2], n0 = nor[v * 3], n1 = nor[v * 3 + 1], n2 = nor[v * 3 + 2];
      ed[v] = -(lx * n0 + ly * n1 + lz * n2); ca[v] = (pos[v * 3] - A[v * 3]) * n0 + (pos[v * 3 + 1] - A[v * 3 + 1]) * n1 + (pos[v * 3 + 2] - A[v * 3 + 2]) * n2; }
    const pc = (arr, q) => { const t = Float32Array.from(arr, Math.abs).sort(); return Math.max(t[Math.floor(t.length * q)], 1e-6); };
    const se = pc(ed, 0.95), sc = pc(ca, 0.95), out = new Float32Array(nv * 2);
    for (let v = 0; v < nv; v++) { out[v * 2] = clamp(ed[v] / se, -1, 1); out[v * 2 + 1] = clamp(ca[v] / sc, -1, 1); }
    return out;
  }

  /* ---------- GLSL ---------- */
  const VS = `attribute vec4 aMask; attribute vec2 aCurv; varying vec3 vP; varying vec3 vN; varying vec4 vM; varying vec2 vC; varying vec3 vWp;
void main(){ vP=position; vN=normal; vM=aMask; vC=aCurv; vWp=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
  const FS = `
uniform vec3 uSunO, uCamO, uSunCol, uFillO, uFillCol, uFT, uFB; uniform sampler2D uEtchA, uEtchB, uCrA, uCrB, uNet, uFac, uShadow; uniform float uPer; uniform mat3 uR, uEnvRot; uniform samplerCube uEnv; uniform vec3 uEarthW, uEarthCol, uRimCol; uniform float uEarthK, uRimK, uFocus, uAper;
uniform float uEnvK, uMaxLod, uHeat, uTime, uSeed, uQ, uHotK, uTexK, uShOn, uShTx, uShN; uniform vec3 uHotPos; uniform mat4 uShM;
varying vec3 vP; varying vec3 vN; varying vec4 vM; varying vec2 vC; varying vec3 vWp;
const float PI=3.14159265;
vec3 tw(vec3 n){ vec3 w=pow(abs(n),vec3(6.0)); return w/(w.x+w.y+w.z); }
vec4 tri(sampler2D t, vec3 p, vec3 w, float k){ return texture2D(t,p.zy*k)*w.x+texture2D(t,p.xz*k+vec2(0.37,0.11))*w.y+texture2D(t,p.xy*k+vec2(0.71,0.43))*w.z; }
vec4 triG(sampler2D t, vec3 p, vec3 w, float k, vec3 dx, vec3 dy){ return textureGrad(t,p.zy*k,dx.zy*k,dy.zy*k)*w.x+textureGrad(t,p.xz*k+vec2(0.37,0.11),dx.xz*k,dy.xz*k)*w.y+textureGrad(t,p.xy*k+vec2(0.71,0.43),dx.xy*k,dy.xy*k)*w.z; }
vec3 bb(float x){ x=max(x,0.0); vec3 c=vec3(smoothstep(0.03,0.30,x), pow(smoothstep(0.16,1.05,x),1.5)*0.9, pow(smoothstep(0.62,1.45,x),1.8)*0.85); return c*(0.10+1.7*x*x)*(0.45+0.55*smoothstep(0.0,0.2,x)); }      // black body: dull red, orange, yellow, white only at the very hottest
// the bump from a scalar that is itself a texture lookup: its screen-space gradient projected on the surface (no extra taps)
vec3 bump(vec3 N, vec3 P, float h, float depth){ vec3 dpx=dFdx(P), dpy=dFdy(P); vec3 r1=cross(dpy,N), r2=cross(N,dpx); float det=dot(dpx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)/max(abs(det),1e-12); return normalize(N-depth*(g-N*dot(g,N))); }
float shadowAt(vec3 wp, vec3 nw){ if(uShOn<0.5) return 1.0; vec4 q=uShM*vec4(wp+nw*uShN,1.0); vec3 c=q.xyz*0.5+0.5; if(c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0) return 1.0;
 float s=0.0; vec2 tx=vec2(uShTx); const vec2 o[8]=vec2[8](vec2(-0.7,-0.2),vec2(0.3,-0.8),vec2(0.8,0.1),vec2(-0.2,0.7),vec2(-1.5,0.9),vec2(1.4,-1.1),vec2(0.9,1.5),vec2(-1.1,-1.5));
 for(int i=0;i<8;i++) s+=step(c.z-0.0009,texture2D(uShadow,c.xy+o[i]*tx).r); return s/8.0; }
void main(){
 vec3 N=normalize(vN), N0=N, V=normalize(uCamO-vP), L=normalize(uSunO);
 float ws=smoothstep(0.28,0.66,vM.x), wf=smoothstep(0.28,0.66,vM.y), pit=vM.w;      // the etched cut face, the fresh fracture; the weights come soft from the vertices and are sharpened here
 float edge=clamp(vC.x,0.0,1.0), cav=clamp(-vC.y,0.0,1.0), ridge=clamp(vC.y,0.0,1.0);       // convexity: ridges and corners; cavity: pits and hollows
 vec3 p=vP*uTexK; vec3 wt=tw(N0);
 float flatw=max(ws,wf);
 // ---- the crust: albedo and relief from the baked tile (three projections), a second tile at another scale for rust, roughness and scrape noise
 vec4 ca=tri(uCrA,p+uSeed,wt,0.33); vec4 cb=tri(uCrB,p*1.0+vec3(1.7,0.3,2.9)+uSeed,wt,0.57);
 float pxw=length(fwidth(vP))*uTexK; float lod=smoothstep(0.004,0.03,pxw);
 N=bump(N,vP,ca.a,0.09/uTexK*uQ*(1.0-0.9*flatw));
 // wear: bare metal on the edges and ridges, patchy (the scrape noise), and a few specks; soot and rust gather in the hollows
 float scrape=clamp(smoothstep(0.55,0.95,edge*1.1+ridge*0.35+(cb.b-0.5)*1.1)*(1.0-0.8*cav)+smoothstep(0.86,0.97,cb.b)*0.18,0.0,1.0);
 float rust=clamp(cb.g+cav*0.5,0.0,1.0);
 vec3 albC=ca.rgb*mix(1.0,0.45,cav*0.7); float rouC=clamp(cb.r+0.14,0.3,1.0); float metC=mix(0.12,0.3,1.0-rust);
 vec3 albB=vec3(0.40,0.385,0.36)*(0.7+0.5*cb.b); float rouB=0.40+0.14*cb.b;
 vec3 alb=mix(albC,albB,scrape); float rou=mix(rouC,rouB,scrape); float met=mix(metC,0.96,scrape); float an=mix(0.10,0.40,scrape);
 // ---- the cut face: etched iron from the baked plates, planar; the relief makes the lamellae stand proud; the highlight is brushed along each colony's plates
 vec2 fuv=vec2(dot(p,uFT),dot(p,uFB))/uPer; vec2 gx=dFdx(fuv), gy=dFdy(fuv); vec4 ea=vec4(0.3,0.3,0.3,0.5), eb=vec4(0.5,0.5,0.6,0.5);
 if(ws>0.01){ ea=textureGrad(uEtchA,fuv,gx,gy); eb=textureGrad(uEtchB,fuv,gx,gy); }
 vec3 albS=ea.rgb; float rouS=eb.b; float anS=0.30+0.55*eb.a;
 if(ws>0.01){ float e2=1.6/float(textureSize(uEtchA,0).x); float hx=textureGrad(uEtchA,fuv+vec2(e2,0.0),gx,gy).a-textureGrad(uEtchA,fuv-vec2(e2,0.0),gx,gy).a, hy=textureGrad(uEtchA,fuv+vec2(0.0,e2),gx,gy).a-textureGrad(uEtchA,fuv-vec2(0.0,e2),gx,gy).a;      // relief by central differences on the texels (not by screen derivatives: those made a bead on every lamella)
   vec3 ge=(hx*uFT+hy*uFB)/(2.0*e2*uPer); ge-=N*dot(ge,N); N=normalize(N-0.0030/uTexK*ws*ge*uTexK*0.5); }
 vec3 T=normalize(cross(N,vec3(0.31,0.22,0.92))); T=normalize(T-N*dot(T,N)+1e-5); vec3 B=cross(N,T);
 if(ws>0.01){ vec3 fT=normalize(uFT-N*dot(uFT,N)); vec3 fB=cross(N,fT); vec2 d2=eb.rg*2.0-1.0; float a2=atan(d2.y,d2.x)*0.5; vec3 tdir=normalize(fT*cos(a2)+fB*sin(a2)); T=mix(T,tdir,ws); B=cross(N,T); }
 alb=mix(alb,albS,ws); rou=mix(rou,rouS,ws); met=mix(met,0.88,ws); an=mix(an,anS,ws);
 // ---- the fresh fracture: grey iron in cleavage facets that each catch the light on their own
 vec4 fa=vec4(0.5,0.5,1.0,0.0); if(wf>0.01) fa=triG(uFac,p,wt,0.45,dFdx(p),dFdy(p)); vec3 tl=(vec3(fa.rg-0.5,0.0))*0.22; vec3 ft=normalize(cross(N,vec3(0.0,1.0,0.31)+1e-4)); vec3 fb2=cross(N,ft);
 float wff=wf*(1.0-ws);
 N=normalize(N+(ft*tl.x+fb2*tl.y)*wff);
 vec3 albF=vec3(0.40,0.39,0.38)*(0.93+0.14*fa.b)*(0.85+0.3*cb.b); float rouF=0.30+0.18*cb.r;
 alb=mix(alb,albF,wff); rou=mix(rou,rouF,wff); met=mix(met,0.9,wff); an=mix(an,0.45,wff);
 // ---- light
 float NL=max(dot(N,L),0.0), NV=max(dot(N,V),1e-3); vec3 H=normalize(L+V); float NH=max(dot(N,H),0.0), VH=max(dot(V,H),0.0);
 float r=clamp(rou,0.14,1.0); float a=r*r; float at=max(0.012,a*(1.0+an*1.2)), ab=max(0.012,a*(1.0-an*0.85));
 float TH=dot(T,H), BH=dot(B,H);
 float dd=TH*TH/(at*at)+BH*BH/(ab*ab)+NH*NH; float D=1.0/(PI*at*ab*dd*dd);
 float a2=at*ab; float Vv=0.5/(NL*sqrt(NV*NV*(1.0-a2)+a2)+NV*sqrt(NL*NL*(1.0-a2)+a2)+1e-4);
 vec3 F0=mix(vec3(0.045),alb*vec3(1.0,0.98,0.95),met); vec3 F=F0+(1.0-F0)*pow(1.0-VH,5.0);
 float sh=shadowAt(vWp,normalize(uR*N0)); float terminator=smoothstep(0.0,0.12,dot(N0,L));
 vec3 direct=uSunCol*NL*sh*terminator*(alb*(1.0-met)*(1.0-F)/PI*2.0+F*D*Vv*mix(1.0,0.5,ws));
 { vec3 Lf=normalize(uFillO); float NLf=max(dot(N,Lf),0.0); vec3 Hf=normalize(Lf+V); float NHf=max(dot(N,Hf),0.0), VHf=max(dot(V,Hf),0.0); float rf=max(r,0.5), af=rf*rf; float Df=af*af/(PI*pow(NHf*NHf*(af*af-1.0)+1.0,2.0)); vec3 Ff=F0+(1.0-F0)*pow(1.0-VHf,5.0);
   direct+=uFillCol*NLf*(alb*(1.0-met)/PI*2.0+Ff*Df*0.25); }
 // environment: split-sum, the cube is prefiltered by mip level (the sky of the shot and its stars)
 vec3 Rw0=uR*reflect(-V,N), Nw0=uR*N; vec3 Rw=uEnvRot*Rw0; vec3 Nw=uEnvRot*Nw0;
 vec4 c0=vec4(-1.0,-0.0275,-0.572,0.022), c1=vec4(1.0,0.0425,1.04,-0.04); vec4 r4=r*c0+c1; float a004=min(r4.x*r4.x,exp2(-9.28*NV))*r4.x+r4.y; vec2 AB=vec2(-1.04,1.04)*a004+r4.zw;
 vec3 specW=F0*AB.x+AB.y; vec3 ecomp=vec3(1.0)+F0*(1.0/max(AB.x+AB.y,0.05)-1.0);
 vec3 envS=textureLod(uEnv,Rw,r*uMaxLod).rgb*uEnvK;
 envS+=uEarthCol*pow(max(dot(normalize(Rw0),uEarthW),0.0),mix(70.0,2.2,r*r))*uEarthK*mix(1.0,0.5,r);
 envS*=specW*ecomp;
 vec3 envD=(textureLod(uEnv,Nw,uMaxLod).rgb*uEnvK+uEarthCol*uEarthK*0.2*pow(0.5+0.5*dot(Nw0,uEarthW),2.0))*alb*(1.0-met);
 float ao=clamp(1.0-pit*0.5-cav*0.55,0.15,1.0);
 vec3 col=direct+(envS+envD+alb*(1.0-met)*vec3(0.02,0.022,0.03))*ao;
 float rimF=pow(1.0-NV,3.0), shade=smoothstep(0.3,-0.4,dot(N,L));      // cool light round the edge, strongest on the side the sun does not touch
 col+=uRimCol*uRimK*rimF*(0.3+0.7*shade)*(alb*0.5*(1.0-met)+F0*1.2)*ao;
 // a few bright stars as point lights, so the ridges catch glints that the blurred cube cannot give
 { mat3 Ri=transpose(uR); vec3 sd[3]; sd[0]=normalize(vec3(-0.62,0.55,0.56)); sd[1]=normalize(vec3(0.3,-0.7,0.65)); sd[2]=normalize(vec3(0.85,0.25,-0.46));
   for(int i=0;i<3;i++){ vec3 Ls=Ri*sd[i]; float nl=max(dot(N,Ls),0.0); vec3 Hs=normalize(Ls+V); float nh=max(dot(N,Hs),0.0), vh=max(dot(V,Hs),0.0); float as=max(a,0.06); float Ds=as*as/(PI*pow(nh*nh*(as*as-1.0)+1.0,2.0)); col+=vec3(0.55,0.65,1.0)*nl*(F0+(1.0-F0)*pow(1.0-vh,5.0))*Ds*0.25*0.35; } }
 // a hot seam nearby lights the metal orange (a point light written by hand: the metal is not a three material)
 vec3 th=uHotPos-vWp; float dh=length(th); col+=vec3(1.0,0.42,0.1)*uHotK*max(dot(normalize(uR*N),th/dh),0.0)/(1.0+dh*dh*0.05)*(alb*0.7+0.12);
 // fresh faces glow while they are still hot: a black-body ramp in veins; the crust between stays dark
 if(uHeat>0.001){ float fm=wf+ws*0.6; float net=0.0; vec4 nt=tri(uNet,p+uSeed,wt,0.3); vec4 nt2=tri(uNet,p*2.9+vec3(3.0),wt,0.3);
 if(fm>0.02){ net=(1.0-smoothstep(0.0,0.10,nt.r))*0.9+(1.0-smoothstep(0.0,0.07,nt2.g))*0.55; }
 float cellG=0.07+0.34*smoothstep(0.35,0.8,nt.b);
 float etch=0.8+0.3*smoothstep(0.10,0.62,dot(ea.rgb,vec3(0.3333)));
 float Tn=0.52*uHeat*(fm*(cellG+net*(0.55+0.6*nt2.b))+vM.z*0.2*cellG+0.04*(1.0-flatw))*etch; col+=bb(Tn)*(0.5+0.5*alb.r*2.0); }
 float coc=uAper>0.0?clamp(abs(length(cameraPosition-vWp)-uFocus)/max(length(cameraPosition-vWp),0.01)*uAper,0.0,1.0):0.0;      // depth of field: the circle of confusion goes in alpha for the DOF pass
 gl_FragColor=vec4(col,1.0-coc);
}`;

  /* ---------- the environment cube: the film's own sky (the baked nebula texture, with its dust lanes) and a bright star field, seen from the visitor. The Earth is a lobe in the shader, so that it can stand where the shot puts it. ---------- */
  function buildEnv(lib, renderer, gfx, nebTex, size) {
    const T = lib.T, sc = new T.Scene();
    sc.add(new T.Mesh(new T.SphereGeometry(900, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { uTex: { value: nebTex } }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform sampler2D uTex; varying vec3 vP; void main(){ vec3 d=normalize(vP); vec2 uv=vec2(atan(d.z,d.x)/6.2831853+0.5, asin(clamp(d.y,-1.0,1.0))/3.1415927+0.5); gl_FragColor=vec4(texture2D(uTex,uv).rgb*3.0,1.0); }' })));      // the sky is dim and a metal would show nothing of it: raised, as a photographer lifts the shadows
    const st1 = gfx.stars(5000, 800, 21, false); st1.material.uniforms.uPx.value = 2.5; sc.add(st1);
    const rt = new T.WebGLCubeRenderTarget(size || 256, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, type: T.HalfFloatType });
    const cam = new T.CubeCamera(0.1, 3000, rt); sc.add(cam); cam.position.set(0, 0, 0); cam.update(renderer, sc);
    return { tex: rt.texture, rt, maxLod: Math.log2(size || 256) };
  }


  /* ---------- BAKES: everything the visitor's surface needs is drawn once into textures (2-D, periodic, mip-mapped, half float), then only looked up per pixel ----------
     (v0.9x: the shader used to evaluate 12 octaves of 3-D noise and a Voronoi per pixel; that was most of the cost of S2 and S4, and it looked like noise.)
     ETCH A  : the cut face. rgb albedo, a relief.  ETCH B: rg = band direction as a doubled angle, b roughness, a sheen.
     CRUST A : rgb albedo (fusion crust, rust, soot), a relief.  CRUST B: r roughness, g rust, b scrape noise, a soot.
     NET     : crack network (two scales) and glow cells for the hot fracture.  FACET: cleavage facets of a fresh break (rg tilt, b tone). */
  const BAKE_HEAD = `precision highp float;
varying vec2 vUv; uniform float uSeed, uSize; uniform int uOut;
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 float a=h21(mod(i,per)+uSeed), b=h21(mod(i+vec2(1,0),per)+uSeed), c=h21(mod(i+vec2(0,1),per)+uSeed), d=h21(mod(i+vec2(1,1),per)+uSeed); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float pfbm(vec2 p, vec2 per){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*pn(p,per); p*=2.0; per*=2.0; a*=0.5; } return s/0.9375; }
// periodic Voronoi with G cells across the tile: xy = vector to the nearest point, z = distance to it, w = distance to the border (second minus first)
vec4 vor(vec2 u, float G, float sd, out vec2 id){ vec2 q=u*G, ic=floor(q), fp=fract(q); float d1=9.0,d2=9.0; vec2 r1=vec2(0.0); id=vec2(0.0);
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cid=mod(ic+g,G); vec2 o=0.12+0.76*h22(cid+sd+uSeed); vec2 r=g+o-fp; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; r1=r; id=cid; } else if(d<d2) d2=d; }
 return vec4(r1,sqrt(d1),sqrt(d2)-sqrt(d1)); }`;

  /* ETCH: Widmanstatten, built the way the metal is built. Large crystal grains (the old taenite crystals); in each grain, colonies of parallel kamacite plates (the octahedral planes cut by the face give
     three directions at 60 degrees); a colony is one direction, its own plate spacing and its own tone (the etch reflects differently from each orientation), so the face reads as a woven field of
     triangles and rhombs. Each plate: kamacite (matte silver, fine etch grain), a thin bright taenite lamella on one side, dark plessite between plates. Plates thin, thicken and stop along their length;
     a few troilite nodules with a bright swathing rim; schreibersite flecks. The plate frequency is an integer vector, so the pattern tiles without a seam. */
  const ETCH_FS = BAKE_HEAD + `
void main(){
 vec2 u=vUv; vec2 wp=vec2(pfbm(u*vec2(5.0)+1.0,vec2(5.0)),pfbm(u*vec2(5.0)+8.0,vec2(5.0)))-0.5; vec2 gid, cid; vec4 g=vor(u+wp*0.05,4.0,3.0,gid); vec4 c=vor(u+wp*0.07+0.01*(vec2(pfbm(u*vec2(17.0)+3.0,vec2(17.0)),pfbm(u*vec2(17.0)+6.0,vec2(17.0)))-0.5),13.0,11.0,cid);
 // colony: the grain gives the base angle, the colony picks one of the three plate families
 float ang0=h21(gid+uSeed*2.0)*3.14159; float fam=floor(h21(cid+5.0)*3.0); float ang=ang0+fam*1.0472+(h21(cid+9.0)-0.5)*0.16;
 float per=mix(0.0085,0.0145,h21(cid+17.0)); float mag=1.0/per; vec2 k=floor(mag*vec2(cos(ang),sin(ang))+0.5); if(abs(k.x)+abs(k.y)<1.0) k=vec2(1.0,0.0);
 float s=dot(k,u)+h21(cid+31.0)*40.0+1.3*(pfbm(u*vec2(22.0)+cid,vec2(22.0))-0.5) /*plates are bent*/; float pid=floor(s), x=fract(s); float fw=max(fwidth(s),1.0/uSize*length(k))*1.2+0.004;
 vec2 tn=normalize(vec2(-k.y,k.x));                                    // along the plates
 float modl=pn(u*vec2(9.0)+pid*7.31,vec2(9.0));
 float hp=h21(vec2(pid,h21(cid)*91.0)), hq=h21(vec2(pid+3.0,h21(cid+2.0)*57.0));
 float wK=0.72+0.08*hp+0.14*(modl-0.5);                               // kamacite share of the period: thickens and thins along the plate
 float tw=0.08+0.05*hq;
 float present=smoothstep(0.10,0.22,pn(u*vec2(6.0)+pid*3.7,vec2(6.0)));   // a plate stops: the neighbour spreads into the gap
 float kam=smoothstep(0.0,fw,x)*(1.0-smoothstep(wK-fw,wK,x));
 float tae=smoothstep(wK-fw*0.5,wK+fw*0.5,x)*(1.0-smoothstep(wK+tw-fw*0.5,wK+tw+fw*0.5,x));
 kam=mix(kam,smoothstep(0.0,fw,x)*(1.0-smoothstep(0.90-fw,0.90,x)),1.0-present);
 float tone=0.43+0.17*h21(cid+23.0)+0.06*(hp-0.5);                     // colony tone: each orientation etches to its own grey
 float mott=pfbm(u*vec2(40.0),vec2(40.0));
 float grain=0.9+0.2*h21(floor(u*uSize*0.5)+uSeed);
 vec3 ples=vec3(0.25,0.24,0.23)*(0.6+0.8*mott);
 vec3 kc=vec3(tone)*vec3(1.02,1.0,0.97)*(0.88+0.24*pfbm(u*vec2(70.0,70.0)+pid,vec2(70.0)))*grain;
 vec3 tc=vec3(0.80,0.79,0.76)*(0.92+0.12*hq);
 vec3 col=ples; float ht=0.40+0.1*mott; float rgh=0.62; float shn=0.15;
 col=mix(col,kc,kam); ht=mix(ht,0.30+0.14*tone+0.05*grain,kam); rgh=mix(rgh,0.40+0.22*(1.0-tone),kam); shn=mix(shn,0.55+0.45*tone,kam);
 col=mix(col,tc,tae*present); ht=mix(ht,0.97,tae*present); rgh=mix(rgh,0.16,tae*present); shn=mix(shn,0.25,tae*present);
 // colony and grain borders: a bright taenite seam where plates of different direction meet
 float bd=1.0-smoothstep(0.0,0.004,c.w); col=mix(col,tc*0.85,bd*0.45); ht=mix(ht,0.9,bd*0.45); rgh=mix(rgh,0.22,bd*0.5);
 float bg=1.0-smoothstep(0.0,0.007,g.w); col=mix(col,tc,bg*0.5); ht=mix(ht,0.95,bg*0.5);
 // inclusions: troilite nodules (dark brown, bright swathing kamacite rim) on a coarse jittered grid, and schreibersite flecks
 vec2 nid; vec4 nv=vor(u+0.13,5.0,41.0,nid); float has=step(0.82,h21(nid+13.0)); float rad=mix(0.007,0.018,h21(nid+19.0)); float rr=nv.z*0.2/rad*(1.0+0.4*(pn(u*vec2(60.0),vec2(60.0))-0.5));
 float nod=has*(1.0-smoothstep(0.78,0.82,rr)); float ring=has*smoothstep(0.80,0.84,rr)*(1.0-smoothstep(1.0,1.08,rr));
 col=mix(col,vec3(0.30,0.21,0.15)*(0.6+0.8*h21(floor(u*uSize*0.5)))*(0.6+0.8*mott),nod); ht=mix(ht,0.33,nod); rgh=mix(rgh,0.7,nod); shn=mix(shn,0.0,nod);
 col=mix(col,vec3(0.74,0.72,0.66),ring); ht=mix(ht,0.9,ring); rgh=mix(rgh,0.2,ring);
 vec2 fid; vec4 fv=vor(u,38.0,77.0,fid); float fl=step(0.965,h21(fid+9.0)); float fm=fl*(1.0-smoothstep(0.08,0.2,fv.z)); col=mix(col,vec3(0.86,0.82,0.62),fm); ht=mix(ht,0.99,fm); rgh=mix(rgh,0.2,fm);
 col*=0.94+0.12*pfbm(u*vec2(3.0),vec2(3.0));
 col=clamp(col,0.06,0.92);
 if(uOut==0) gl_FragColor=vec4(col,clamp(ht,0.0,1.0));
 else { float a2=atan(tn.y,tn.x)*2.0; gl_FragColor=vec4(0.5+0.5*cos(a2),0.5+0.5*sin(a2),clamp(rgh,0.05,1.0),clamp(shn,0.0,1.0)); } }`;

  /* CRUST: the fusion crust of an iron that has been through the air and then through a long dark journey. Dull blackish-brown, hammered by cellular pits and low swells, fractured by sparse crevices;
     rust-brown oxide runs in streaks and gathers low; soot darkens patches; the bare metal shows as bright specks. A = albedo and relief; B = roughness, rust, scrape noise, soot. */
  const CRUST_FS = BAKE_HEAD + `
void main(){
 vec2 u=vUv; vec2 id1; vec4 w1=vor(u,22.0,5.0,id1); vec2 id2; vec4 w2=vor(u,6.0,9.0,id2);
 float f1=pfbm(u*vec2(7.0),vec2(7.0)), f2=pfbm(u*vec2(4.0)+3.0,vec2(4.0)), f3=pfbm(u*vec2(19.0)+1.0,vec2(19.0));
 float pres=step(0.38,h21(id1+7.0)); float bowl=(1.0-smoothstep(0.0,0.40,w1.z))*pres*(0.5+0.5*h21(id1+3.0)); float rim=exp(-w1.w*w1.w/0.01)*pres*0.25*smoothstep(0.3,0.6,f3);
 float crack=(1.0-smoothstep(0.0,0.02,w2.w))*step(0.82,h21(id2+2.0))*smoothstep(0.5,0.7,f1);
 float ht=0.52+0.30*(f1-0.5)+0.12*(f3-0.5)+0.10*(pn(u*vec2(95.0),vec2(95.0))-0.5)+0.025*(pn(u*vec2(210.0),vec2(210.0))-0.5)-0.34*bowl+0.12*rim-0.2*crack;
 vec3 base=vec3(0.075,0.066,0.06)*(0.5+1.0*f2)*(0.75+0.5*f3)*(0.88+0.24*pn(u*vec2(110.0),vec2(110.0)));
 float streak=smoothstep(0.58,0.86,pfbm(vec2(u.x*17.0,u.y*2.6)+7.0,vec2(17.0,2.6)))*(0.35+0.65*smoothstep(0.65,0.25,ht));
 float rustN=pfbm(u*vec2(9.0)+11.0,vec2(9.0)); float rust=clamp(streak*(0.55+0.6*rustN)+smoothstep(0.66,0.85,f2)*0.25*smoothstep(0.7,0.3,ht),0.0,1.0);
 vec3 rc=vec3(0.24,0.125,0.066)*(0.55+0.7*rustN);
 float soot=smoothstep(0.56,0.80,pfbm(u*vec2(3.0)+5.0,vec2(3.0)));
 vec3 col=mix(base,rc,rust*0.7); col*=1.0-0.62*soot;
 float sp=0.0;      // v1.02: the single-texel 'bare metal' specks (0.8 % of half-res texels) are gone: magnified in the S4 close-up each one was a hard white dot with a glint (the speckle); bare metal comes from the scrape term only
 col*=1.0-0.3*crack;
 float rgh=clamp(0.66+0.20*(f1-0.5)+0.12*rust+0.10*soot-0.35*sp-0.1*rim,0.2,1.0);
 if(uOut==0) gl_FragColor=vec4(col,clamp(ht,0.0,1.0)); else gl_FragColor=vec4(rgh,rust,pfbm(u*vec2(11.0)+9.0,vec2(11.0)),soot); }`;

  const NET_FS = BAKE_HEAD + `
void main(){ vec2 u=vUv, i1, i2, i3; vec4 a=vor(u,5.0,2.0,i1), b=vor(u,14.0,7.0,i2), f=vor(u,26.0,15.0,i3);
 if(uOut==0) gl_FragColor=vec4(a.w,b.w,pfbm(u*vec2(6.0)+2.0,vec2(6.0)),pfbm(u*vec2(16.0),vec2(16.0)));
 else { vec2 t=(h22(i3+3.0)-0.5); gl_FragColor=vec4(0.5+t,0.85+0.3*h21(i3+8.0),1.0-smoothstep(0.0,0.06,f.w)); } }`;

  function bake(lib, renderer, size, fs, out, seed, hi, aniso) {
    const T = lib.T, MO = window.__metalOpt || {}, rt = new T.WebGLRenderTarget(size, size, { type: (hi || MO.half) ? T.HalfFloatType : T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false });
    rt.texture.wrapS = rt.texture.wrapT = T.RepeatWrapping; rt.texture.anisotropy = Math.min(aniso || 1, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    const mat = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: fs, uniforms: { uSeed: { value: seed || 3.7 }, uSize: { value: size }, uOut: { value: out || 0 } }, depthTest: false, depthWrite: false, extensions: { derivatives: true } });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), sc = new T.Scene(); sc.add(quad); const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, oc); renderer.setRenderTarget(prev); quad.geometry.dispose(); mat.dispose();
    return rt;
  }

  /* ---------- the public builder ---------- */
  function build(lib, o) {
    o = o || {}; const T = lib.T, phone = !!(window.Mobile && window.Mobile.phone), touchy = !!(window.Mobile && window.Mobile.touch), rd = o.renderer;
    const BK = {};
    if (rd) { const big = phone ? 1024 : 2048, mid = phone ? 512 : 1024;
      // PERF: anisotropic filtering was most of the visitor's cost (8x: 20 ms for a full-screen close-up, 1x: 11 ms). Only the cut face is seen at a grazing angle and only there is it asked for (textureGrad, inside a branch);
      // the triplanar crust needs none. Heights are half float, the rest 8-bit.
      BK.etchA = bake(lib, rd, big, ETCH_FS, 0, 3.7, true, 8); BK.etchB = bake(lib, rd, mid, ETCH_FS, 1, 3.7, false, 4); BK.crA = bake(lib, rd, mid, CRUST_FS, 0, 6.1, true, 1); BK.crB = bake(lib, rd, mid, CRUST_FS, 1, 6.1, false, 1);
      BK.net = bake(lib, rd, 512, NET_FS, 0, 2.3, false, 1); BK.fac = bake(lib, rd, 512, NET_FS, 1, 2.3, false, 2); }
    const N = phone ? 70 : touchy ? 90 : 112;                                       // sphere resolution per cube face (TUNING)
    const AX = [4.7, 3.0, 2.5], R = mulberry(1977);      // MODEL/TUNING: a chunky iron fragment, 1.9 : 1.2 : 1
    const nS = [0.93, 0.14, 0.34], l = Math.hypot(...nS); nS.forEach((_, i) => nS[i] /= l); const d0 = 0.55;
    // the envelope: a lumpy, elongated, slightly bent ellipsoid cut by many deep planes (fractured faces; the soft-max is sharp, K 34, so the edges between them are real edges)
    const lump = (x, y, z) => 0.32 * (vnoise(x * 0.25 + 3, y * 0.25, z * 0.25) - 0.5) * 2 + 0.11 * (vnoise(x * 0.55 + 9, y * 0.55, z * 0.55 + 4) - 0.5) * 2 + 0.04 * (vnoise(x * 1.3, y * 1.3 + 2, z * 1.3 + 7) - 0.5) * 2 + 0.09 * Math.sin(x * 0.5 + 0.8) * (z > 0 ? 1 : 0.35) - 0.07 * Math.exp(-((x - 1.2) * (x - 1.2) + (y + 2) * (y + 2) + z * z) / 3);
    const ell = { ax: AX, lump, bare: (x, y, z) => 0.35 * Math.max(0, vnoise(x * 1.3 + 2, y * 1.3, z * 1.3 + 1) - 0.64) * 3 };
    const facets = []; for (let i = 0; i < 15; i++) { let x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1; const q = Math.hypot(x, y, z) || 1; x /= q; y /= q; z /= q; facets.push({ n: [x, y, z], h: Math.hypot(AX[0] * x, AX[1] * y, AX[2] * z) * (0.72 + R() * 0.2), tag: 0, bare: 0 }); }
    // impact scars: bowls with a steep wall, a flat floor and a raised lip, pressed into the facets; ridged creases between them; stepped plates (a fractured, battered body; the saw face and the seam stay flat)
    const Rs = mulberry(4242), scoops = [];
    for (let i = 0; i < 11; i++) { let x = Rs() * 2 - 1, y = Rs() * 2 - 1, z = Rs() * 2 - 1; const q = Math.hypot(x, y, z) || 1; x /= q; y /= q; z /= q; const k = 0.93; scoops.push({ c: [x * AX[0] * k, y * AX[1] * k, z * AX[2] * k], r: 0.55 + Rs() * 1.15, dep: 0.12 + Rs() * 0.26 }); }
    const batter = (x, y, z) => {
      let d = 0;
      for (const s of scoops) { const dx = x - s.c[0], dy = y - s.c[1], dz = z - s.c[2], q = Math.sqrt(dx * dx + dy * dy + dz * dz) / s.r * (1 + 0.45 * (vnoise(x * 1.7 + s.r * 9, y * 1.7, z * 1.7) - 0.5)); if (q > 1.5) continue; const t = clamp((1 - q) / 0.35, 0, 1); d -= s.dep * t * t * (3 - 2 * t); d += 0.14 * s.dep * Math.exp(-Math.pow((q - 1.06) / 0.14, 2)); }
      const r1 = 1 - Math.abs(2 * vnoise(x * 0.62 + 1, y * 0.62, z * 0.62 + 5) - 1), r2 = 1 - Math.abs(2 * vnoise(x * 1.5, y * 1.5 + 3, z * 1.5) - 1), tq = vnoise(x * 0.42 + 5, y * 0.42, z * 0.42 + 2) * 4, fl = Math.floor(tq);
      d += 0.11 * (r1 * r1 * r1 - 0.28) + 0.04 * (r2 * r2 - 0.3) + 0.09 * (fl + clamp((tq - fl - 0.4) / 0.2, 0, 1)) - 0.14;
      return d;
    };
    const seamA = { n: nS.slice(), h: d0 - 0.015, tag: 2 }, seamB = { n: nS.map(v => -v), h: -d0 - 0.015, tag: 2 };
    const frac = { n: [-0.72, -0.38, 0.58], h: 3.05, tag: 1 };                       // the saw-flat cut face, on the far side of half A: Widmanstatten
    const fn = Math.hypot(...frac.n); frac.n = frac.n.map(v => v / fn);
    const PA = facets.concat([seamA, frac]), PB = facets.concat([seamB]);
    const gA = makeGeometry(T, { planes: PA, ell, center: [-2.1, 0, 0], N, seed: 11, hackle: true, pitDepth: 0.065, K: 46, batter });
    const gB = makeGeometry(T, { planes: PB, ell, center: [2.6, 0, 0], N, seed: 12, hackle: true, pitDepth: 0.065, K: 46, batter });

    const faceN = new T.Vector3(...frac.n), faceT = new T.Vector3().crossVectors(faceN, new T.Vector3(0, 1, 0)).normalize(), faceB = new T.Vector3().crossVectors(faceN, faceT).normalize();
    const U = { uSunO: { value: new T.Vector3(1, 0, 0) }, uCamO: { value: new T.Vector3() }, uSunCol: { value: new T.Vector3(4, 3.8, 3.5) }, uR: { value: new T.Matrix3() }, uEnvRot: { value: new T.Matrix3() },
      uEnv: { value: null }, uEnvK: { value: 1 }, uMaxLod: { value: 7 }, uHeat: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0.37 }, uQ: { value: phone ? 0.6 : 1 }, uFillO: { value: new T.Vector3(0, 1, 0) }, uFillCol: { value: new T.Vector3() }, uHotK: { value: 0 }, uHotPos: { value: new T.Vector3() }, uTexK: { value: 1 }, uEarthW: { value: new T.Vector3(0, 1, 0) }, uEarthCol: { value: new T.Vector3(0.5, 0.68, 1.0) }, uRimCol: { value: new T.Vector3(0.28, 0.42, 0.95) }, uEarthK: { value: 0 }, uRimK: { value: 0.45 }, uFocus: { value: 10 }, uAper: { value: 0 },
      uEtchA: { value: null }, uEtchB: { value: null }, uCrA: { value: null }, uCrB: { value: null }, uNet: { value: null }, uFac: { value: null }, uShadow: { value: null }, uShM: { value: new T.Matrix4() }, uShOn: { value: 0 }, uShTx: { value: 1 / 1024 }, uShN: { value: 0.05 },
      uFT: { value: new T.Vector3(1, 0, 0) }, uFB: { value: new T.Vector3(0, 1, 0) }, uPer: { value: 2.5 } };
    const shared = { earthW: new T.Vector3(0, 1, 0), earthK: 0, rimK: 0.45, focus: 10, aper: 0, fill: new T.Vector3(0, 1, 0), fillCol: new T.Color(0, 0, 0), hotPos: new T.Vector3(), hotK: 0, sun: new T.Vector3(1, 0, 0), sunCol: new T.Color(1, 1, 1), envRot: new T.Matrix3(), env: null, envK: 1, maxLod: 7, shOn: 0, shM: new T.Matrix4(), shTx: 1 / 1024, shN: 0.05, shTex: null };
    const camPos = new T.Vector3(), inv = new T.Matrix4(), rm = new T.Matrix4(), SHCAM = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    function material(heat) {
      const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, extensions: { derivatives: true }, uniforms: {} });
      for (const k in U) m.uniforms[k] = { value: U[k].value && U[k].value.clone ? U[k].value.clone() : U[k].value };
      m.uniforms.uHeat.value = heat || 0; const tx = (k, rt) => { m.uniforms[k].value = rt ? rt.texture : null; };
      tx('uEtchA', BK.etchA); tx('uEtchB', BK.etchB); tx('uCrA', BK.crA); tx('uCrB', BK.crB); tx('uNet', BK.net); tx('uFac', BK.fac);
      m.uniforms.uFT.value.copy(faceT); m.uniforms.uFB.value.copy(faceB); m.defines = {}; m.userData.shared = shared; return m;
    }
    function dress(mesh) {                                                          // per mesh, every frame: the sun and the camera in the mesh's own frame
      mesh.layers.enable(1);                                                         // layer 1: seen by the sun's shadow camera
      mesh.onBeforeRender = (renderer, scene, camera) => {
        if (camera === SHCAM) return;
        const u = mesh.material.uniforms, s = shared; mesh.updateMatrixWorld();
        inv.copy(mesh.matrixWorld).invert(); camPos.setFromMatrixPosition(camera.matrixWorld); u.uCamO.value.copy(camPos).applyMatrix4(inv);
        rm.extractRotation(mesh.matrixWorld); u.uR.value.setFromMatrix4(rm); u.uSunO.value.copy(s.sun).transformDirection(inv.copy(rm).invert());
        u.uSunCol.value.set(s.sunCol.r, s.sunCol.g, s.sunCol.b); u.uEnvRot.value.copy(s.envRot); u.uEnv.value = s.env; u.uEnvK.value = s.envK * (mesh.userData.envMul || 1); u.uSunCol.value.multiplyScalar(mesh.userData.envMul ? 0.55 : 1); u.uEarthW.value.copy(s.earthW); u.uEarthK.value = s.earthK; u.uRimK.value = s.rimK; u.uFocus.value = s.focus; u.uAper.value = s.aper; u.uMaxLod.value = s.maxLod; u.uFillO.value.copy(s.fill).transformDirection(inv.copy(rm).invert()); u.uFillCol.value.set(s.fillCol.r, s.fillCol.g, s.fillCol.b); u.uHotK.value = s.hotK; u.uHotPos.value.copy(s.hotPos);
        u.uShOn.value = s.shOn; u.uShM.value.copy(s.shM); u.uShadow.value = s.shTex; u.uShTx.value = s.shTx; u.uShN.value = s.shN;
      }; return mesh;
    }
    const group = new T.Group(), A = dress(new T.Mesh(gA, material())), B = dress(new T.Mesh(gB, material()));
    A.position.fromArray(gA.userData.center); B.position.fromArray(gB.userData.center); group.add(A, B);
    A.frustumCulled = B.frustumCulled = false;

    /* shards: pieces broken from the same iron. Slabs, wedges and chunks (flat to thick), many facets, most of them fresh fracture (tag 2: bare etched iron that glows when hot),
       ragged edges and chips (jag), sharp soft-max (K 70). Eight different shapes, so that no two near each other look alike. */
    const shardGeos = [];
    for (let i = 0; i < 8; i++) {
      const R2 = mulberry(700 + i * 31), ax = [0.75 + R2() * 0.45, 0.6 + R2() * 0.3, 0.42 + R2() * 0.28], pl = bodyPlanes(900 + i * 17, ax, 34 + (i % 3) * 4, 0.5 + 0.1 * R2());      // round 8: 22 to 28 planes at K 70 made clean crystals ('ridiculous shapes'); now 34 to 42 planes, K 14 (rounded edges), more ragged
      pl.forEach((q, k) => { if (k < 10) { q.tag = 2; q.bare = 0; } else if (k < 22) q.bare = R2() < 0.5 ? 0.5 : 0; });
      shardGeos.push(makeGeometry(T, { planes: pl, lo: [-0.3, -0.2, -0.15], hi: [0.3, 0.2, 0.15], N: phone ? 26 : 40, seed: 40 + i, pits: 10, pitDepth: 0.05, pitSize: 0.3, hackle: false, jag: 0.5, K: 34 }));
    }
    function shard(i, scale) { const m = dress(new T.Mesh(shardGeos[i % shardGeos.length], material(0))); m.scale.setScalar(scale || 1); m.material.uniforms.uTexK.value = 1 / Math.max(0.1, scale || 1); m.userData.envMul = 0.3; m.frustumCulled = false; return m; }

    /* the sun's shadow: the visitor's own meshes (layer 1) drawn as depth from the sun, once a frame, into one small map (orthographic, fitted to the meshes that are visible); the shader looks it up with eight taps.
       The body shades itself (the scars throw shadows, a half shades the other after the break) and the terminator is a real shadow, not only N.L. Phones: smaller map. */
    const shRT = rd ? new T.WebGLRenderTarget(phone ? 768 : 1536, phone ? 768 : 1536, { depthBuffer: true, depthTexture: new T.DepthTexture(phone ? 768 : 1536, phone ? 768 : 1536, T.UnsignedIntType) }) : null;
    if (shRT) { shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = T.NearestFilter; shRT.texture.type = T.UnsignedByteType; }
    const shMat = new T.MeshBasicMaterial({ colorWrite: false }), box = new T.Box3(), sph = new T.Sphere(), cen = new T.Vector3(), up = new T.Vector3(), tmpB = new T.Box3();
    function shadowPass(renderer, scene, parts) {
      if (!shRT || !group.visible) { shared.shOn = 0; return; }
      box.makeEmpty(); group.updateMatrixWorld(true);
      group.traverse(m => { if (m.isMesh && m.visible) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tmpB.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); box.union(tmpB); } });
      if (box.isEmpty()) { shared.shOn = 0; return; }
      box.getBoundingSphere(sph); const rad = Math.max(sph.radius, 0.5);
      const sd = shared.sun, cam = SHCAM; cen.copy(sph.center); up.set(0, 1, 0); if (Math.abs(sd.y) > 0.95) up.set(1, 0, 0);
      cam.left = -rad; cam.right = rad; cam.top = rad; cam.bottom = -rad; cam.near = 0.1; cam.far = rad * 2 + 0.2; cam.position.copy(cen).addScaledVector(sd, rad + 0.1); cam.up.copy(up); cam.lookAt(cen); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.layers.set(1);
      const prev = renderer.getRenderTarget(), ov = scene.overrideMaterial, bg = scene.background, ac = renderer.autoClear; const cc = renderer.getClearAlpha();
      scene.overrideMaterial = shMat; scene.background = null; renderer.autoClear = true; renderer.setRenderTarget(shRT); renderer.clearDepth(); renderer.render(scene, cam);
      renderer.setRenderTarget(prev); scene.overrideMaterial = ov; scene.background = bg; renderer.autoClear = ac;
      shared.shM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); shared.shTex = shRT.depthTexture; shared.shTx = 1 / shRT.width * 1.2; shared.shN = rad * 2 / shRT.width * 2.2; shared.shOn = 1;
    }

    const api = {
      group, halves: [A, B], shardGeos, shard, shared, seamNormal: new T.Vector3(...nS), axes: AX, shadowPass,
      setEnv(env) { shared.env = env.tex; shared.maxLod = env.maxLod; shared.earthDir = env.earthDir; },
      setSun(dir, col, k) { shared.sun.copy(dir).normalize(); shared.sunCol.copy(col || new T.Color(1, 0.97, 0.92)).multiplyScalar(k == null ? 1 : k); },
      /* put the Earth (as seen in the env cube) in this world direction */
      setEarthDir(worldDir, k) { shared.earthW.copy(worldDir).normalize(); shared.earthK = k == null ? 1 : k; },
      setSky(rot3, k) { if (rot3) shared.envRot.copy(rot3); shared.envK = k == null ? 1 : k; },
      setRim(k) { shared.rimK = k; },
      setDof(focus, aper) { shared.focus = focus; shared.aper = aper; },
      setFill(dir, col, k) { shared.fill.copy(dir).normalize(); shared.fillCol.copy(col).multiplyScalar(k); },
      hot(pos, k) { shared.hotPos.copy(pos); shared.hotK = k; },
      heat(k) { A.material.uniforms.uHeat.value = k; B.material.uniforms.uHeat.value = k; },
      time(t) { A.material.uniforms.uTime.value = t; B.material.uniforms.uTime.value = t; }
    };
    return api;
  }
  window.MetalBody = { build, buildEnv };
})();
