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
    return g;
  }

  /* ---------- GLSL ---------- */
  const VS = `attribute vec4 aMask; varying vec3 vP; varying vec3 vN; varying vec4 vM; varying vec3 vWp;
void main(){ vP=position; vN=normal; vM=aMask; vWp=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
  const FS = `
uniform vec3 uSunO, uCamO, uSunCol, uFillO, uFillCol, uFT, uFB; uniform sampler2D uIron, uIron2; uniform float uPer; uniform mat3 uR, uEnvRot; uniform samplerCube uEnv; uniform vec3 uEarthW, uEarthCol, uRimCol; uniform float uEarthK, uRimK, uFocus, uAper; uniform float uEnvK, uMaxLod, uHeat, uTime, uSeed, uQ, uHotK, uTexK; uniform vec3 uHotPos;
varying vec3 vP; varying vec3 vN; varying vec4 vM; varying vec3 vWp;
const float PI=3.14159265;
float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.57, s=0.0; for(int i=0;i<3;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }      // three octaves (it was four): the broad patches do not need the fourth, and it was a quarter of the cost
float fbm4(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
mat3 rot(vec3 a,float t){ float c=cos(t), s=sin(t), k=1.0-c; return mat3(k*a.x*a.x+c, k*a.x*a.y+s*a.z, k*a.x*a.z-s*a.y, k*a.x*a.y-s*a.z, k*a.y*a.y+c, k*a.y*a.z+s*a.x, k*a.x*a.z+s*a.y, k*a.y*a.z-s*a.x, k*a.z*a.z+c); }
/* the etched iron: a baked 2-D texture (see BAKE below), rgb = albedo, a = etch relief. Planar on the flat face (two scales blended by a patch mask, so no tile repeats),
   tri-planar and faint on the bare ridges and the fracture facets. */
vec4 ironPl(vec2 uv, float bi){
 vec4 a=texture2D(uIron,uv,bi);      // a sharpening bias (bi): near, the etched plates keep their contrast instead of averaging to a flat grey; far it is 0, because a bias there only aliases
 vec4 b=texture2D(uIron,mat2(0.8,0.6,-0.6,0.8)*uv*1.37+vec2(0.31,0.57),bi);
 float m=smoothstep(0.25,0.75,fbm(vec3(uv*0.7,uSeed)));
 return mix(a,b,m);
}
vec4 ironTri(vec3 p, vec3 n){
 vec3 w=pow(abs(n),vec3(5.0)); w/=(w.x+w.y+w.z); float k=0.62;
 return texture2D(uIron,p.zy*k)*w.x+texture2D(uIron,p.xz*k+0.37)*w.y+texture2D(uIron,p.xy*k+0.71)*w.z;
}
vec3 vor(vec2 p,float sd){ vec2 i=floor(p), f=fract(p); float best=9.0; vec3 id=vec3(0.0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec3 h=h33(vec3(i+g,sd)); vec2 o=g+0.15+0.7*h.xy-f; float d=dot(o,o); if(d<best){ best=d; id=h33(vec3(i+g+17.0,sd+3.0)); } } return id; }
float cr3(vec3 p){ vec3 i=floor(p), f=fract(p); float d1=9.0,d2=9.0; for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 g=vec3(float(x),float(y),float(z)); vec3 r=g+h33(i+g)*0.8+0.1-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; } return sqrt(d2)-sqrt(d1); }      // distance to the nearest cell border (3-D Voronoi): the cracks
vec3 bb(float x){ x=max(x,0.0); vec3 c=vec3(smoothstep(0.03,0.30,x), pow(smoothstep(0.16,1.05,x),1.5)*0.9, pow(smoothstep(0.62,1.45,x),1.8)*0.85); return c*(0.10+1.7*x*x)*(0.45+0.55*smoothstep(0.0,0.2,x)); }      // black body: dull red, orange, yellow, then white only at the very hottest (x is the temperature index); less saturated than v0.7
vec3 temper(float x){ x=fract(x)*4.0; vec3 a=vec3(0.82,0.66,0.3), b=vec3(0.55,0.24,0.1), c=vec3(0.28,0.1,0.42), d=vec3(0.08,0.25,0.62), e=vec3(0.12,0.22,0.3);
 return x<1.0?mix(a,b,x):x<2.0?mix(b,c,x-1.0):x<3.0?mix(c,d,x-2.0):mix(d,e,x-3.0); }
void main(){
 vec3 N=normalize(vN), V=normalize(uCamO-vP), L=normalize(uSunO);
 float seam=smoothstep(0.28,0.66,vM.x), frac=smoothstep(0.28,0.66,vM.y), rim=vM.z, pit=vM.w;      // the weights come soft from the vertices: sharpened here, so the faces have clean edges
 vec3 p=vP*uTexK;
 float pxw=length(fwidth(vP))*uTexK; float lod=smoothstep(0.004,0.024,pxw);      // local units per pixel: the finest relief and the specks fade out when they would only sparkle
 // crust relief: fine hammering, finite-difference gradient of noise
 float f0=fbm4(p*10.0+uSeed);
 vec3 gr; { vec3 dpx0=dFdx(vP), dpy0=dFdy(vP), r10=cross(dpy0,N), r20=cross(N,dpx0); float det0=dot(dpx0,r10); gr=sign(det0)*(dFdx(f0)*r10+dFdy(f0)*r20)/max(abs(det0),1e-9)/max(uTexK,1e-3); gr=clamp(gr,-8.0,8.0)*0.22; }      // surface gradient of the hammering from screen derivatives: one noise lookup, not four
 float flatw=max(seam,frac);
 N=normalize(N+(gr-N*dot(gr,N))*0.16*(1.0-0.85*flatw)*uQ*(1.0-lod));
 // where the crust has been burnished away or never formed
 float patchm=smoothstep(0.30,0.46,fbm(p*1.3+uSeed*3.1));
 float scuff=clamp(rim*(0.45+0.7*patchm)*1.1+smoothstep(0.76,0.84,fbm(p*5.0+uSeed))*0.22*(1.0-pit),0.0,1.0);   // facets ground bright by the air, in patches, and bright specks on the ridges
 float ring=0.0;
 float bare=clamp(flatw+scuff,0.0,1.0);
 // ---- three surfaces
 vec3 albC; float rouC, metC, anC=0.12;
 float ox=smoothstep(0.64,0.84,fbm(p*4.6+uSeed*1.7));
 albC=mix(vec3(0.15,0.142,0.136),vec3(0.115,0.085,0.062),ox*0.45); rouC=mix(0.46,0.66,ox); metC=mix(0.88,0.62,ox);      // gunmetal fusion crust: high metalness, so it mirrors the stars and Earthshine instead of reading as rock
 albC=mix(albC,temper(fbm(p*5.0)*1.3+pit*0.4)*0.42,ring*0.5);
 float sp=step(0.993,h31(floor(p*60.0)))*(1.0-lod); albC+=vec3(0.7,0.68,0.6)*sp*0.22; rouC=mix(rouC,0.14,sp);   // schreibersite specks
 // the cut/fractured face: baked etched iron on planar uv (a natural fracture face, selectively etched by ablation and weathering: kamacite plates, bright taenite rims, grain boundaries)
 vec2 fuv=vec2(dot(p,uFT),dot(p,uFB))/uPer; float texPx=max(length(dFdx(fuv)),length(dFdy(fuv)))*float(textureSize(uIron,0).x); float nearK=1.0-smoothstep(1.5,9.0,texPx); vec4 fe=ironPl(fuv,-1.3*nearK); vec4 fd=texture2D(uIron,fuv*3.7+0.13,-0.6*nearK); fe.rgb*=mix(1.0,0.62+0.76*fd.a,nearK); fe.a=mix(fe.a,fd.a,0.3*nearK);
 vec4 ff=texture2D(uIron2,fuv*0.5+0.21); float farK=smoothstep(4.0,13.0,texPx); fe=mix(fe,vec4(ff.rgb*1.12,ff.a),farK*0.9);      // the coarse etch (plates five times wider) carries the pattern at middle distance, where the fine plates are under a pixel
 float eh=fe.a; float bumpK=1.0/(1.0+texPx*texPx*1.5);      // texels per pixel: the relief fades where it would only shimmer
 vec3 albS=fe.rgb; float rouS=mix(0.36,0.15,smoothstep(0.40,0.9,eh))+0.06*f0; float anS=0.35;
 // mid distance: the baked lamellae average out to one flat grey, so the crystal grains (about a tenth of the face) are shown by what survives the distance: each grain a different brightness, its own gloss and its own brushing direction (the face glints grain by grain as it turns, like etched metal)
 float mipK=smoothstep(0.3,2.0,texPx); vec3 gh=vec3(0.5), gh2=vec3(0.5); if(seam>0.01){ gh=vor(fuv*2.6,uSeed+4.0); gh2=vor(fuv*9.0,uSeed+9.0); }      // Voronoi grains (irregular, never a grid)
 albS=clamp((albS-0.36)*(1.0+0.5*mipK)+0.36,0.03,1.0); albS*=mix(1.0,0.92+0.16*gh.x,0.1+0.15*mipK)*mix(1.0,0.94+0.12*gh2.x,0.2*mipK); rouS=mix(rouS,0.2+0.18*gh.y,0.1+0.3*mipK); anS=mix(anS,0.45+0.25*gh.z,0.6*mipK);
 vec3 cell=vec3(n3(p*1.3+uSeed),n3(p*1.3+7.0+uSeed),n3(p*1.3+13.0+uSeed)); vec3 tilt=(cell-0.5)*0.34;      // smooth, not per-cube: the cubes showed as hard-edged rectangles on the faces
 vec3 albF=vec3(0.30,0.295,0.29)*(0.78+0.4*cell.x)*(0.8+0.2*f0*2.0); float rouF=0.34+0.2*cell.y;      // a fresh fracture is dull grey iron, not polish: it must not read as frosted glass
 float scT=smoothstep(0.35,0.75,fbm(p*6.0)); vec3 albB=mix(vec3(0.30,0.31,0.33),vec3(0.38,0.38,0.39),scT*0.5);
 vec4 tri=ironTri(p,normalize(vN)); albB=mix(albB,tri.rgb*1.1,0.3); albF=mix(albF,tri.rgb*1.25,0.3);
 vec3 alb=mix(albC,albB,scuff*(1.0-flatw));
 float rou=mix(rouC,0.27+0.12*f0,scuff*(1.0-flatw)); float met=mix(metC,0.88,scuff*(1.0-flatw)); float an=mix(anC,0.35,scuff);
 float ws=clamp(seam,0.0,1.0), wf=clamp(frac,0.0,1.0);
 { vec3 dpx=dFdx(vP), dpy=dFdy(vP); vec3 r1=cross(dpy,N), r2=cross(N,dpx); float det=dot(dpx,r1); vec3 gq=sign(det)*(dFdx(eh)*r1+dFdy(eh)*r2); N=normalize(abs(det)*N-gq*0.0007*ws*bumpK); }      // etch relief: kamacite eaten below the taenite rims
 alb=mix(alb,albS,ws); rou=mix(rou,rouS,ws); met=mix(met,0.96,ws); an=mix(an,anS,ws);
 N=normalize(N+tilt*wf*(1.0-ws)); alb=mix(alb,albF,wf*(1.0-ws)); rou=mix(rou,rouF,wf*(1.0-ws)); met=mix(met,0.85,wf*(1.0-ws)); an=mix(an,0.55,wf);
 // saw direction on the seam face, flow on the crust: a tangent that does not depend on the view
 vec3 T=normalize(cross(N,vec3(0.31,0.22,0.92))); T=normalize(T-N*dot(T,N)+1e-5); vec3 B=cross(N,T);
 float gang=(gh.z-0.5)*1.5*ws*(0.2+0.5*mipK); T=normalize(T*cos(gang)+B*sin(gang)); B=cross(N,T);
 float NL=max(dot(N,L),0.0), NV=max(dot(N,V),1e-3); vec3 H=normalize(L+V); float NH=max(dot(N,H),0.0), VH=max(dot(V,H),0.0);
 // roughness is never uniform: two scales of grain, broad oxide stains that are dull, and a floor so no face mirrors the sky
 float oxb=smoothstep(0.54,0.72,fbm(p*2.4+uSeed*2.3))*(1.0-0.85*ws); alb=mix(alb,alb*vec3(0.5,0.4,0.33)+vec3(0.01,0.008,0.006),oxb*0.35); met=mix(met,met*0.6,oxb); rou=mix(rou,0.7,oxb*0.5);
 rou+=((fbm(p*8.0+uSeed)-0.5)*0.22+(fbm(p*31.0)-0.5)*0.1)*(1.0-lod*0.8);
 float r=clamp(rou,0.12,1.0); float a=r*r; float at=max(0.012,a*(1.0+an*1.2)), ab=max(0.012,a*(1.0-an*0.85));
 float TH=dot(T,H), BH=dot(B,H);
 float dd=TH*TH/(at*at)+BH*BH/(ab*ab)+NH*NH; float D=1.0/(PI*at*ab*dd*dd);
 float a2=at*ab; float Vv=0.5/(NL*sqrt(NV*NV*(1.0-a2)+a2)+NV*sqrt(NL*NL*(1.0-a2)+a2)+1e-4);
 vec3 F0=mix(vec3(0.045),alb*vec3(1.0,0.98,0.95),met); vec3 F=F0+(1.0-F0)*pow(1.0-VH,5.0);
 vec3 direct=uSunCol*NL*(alb*(1.0-met)*(1.0-F)/PI*2.0 + F*D*Vv);
 { vec3 Lf=normalize(uFillO); float NLf=max(dot(N,Lf),0.0); vec3 Hf=normalize(Lf+V); float NHf=max(dot(N,Hf),0.0), VHf=max(dot(V,Hf),0.0); float rf=max(r,0.5), af=rf*rf; float Df=af*af/(PI*pow(NHf*NHf*(af*af-1.0)+1.0,2.0)); vec3 Ff=F0+(1.0-F0)*pow(1.0-VHf,5.0);
   direct+=uFillCol*NLf*(alb*(1.0-met)/PI*2.0+Ff*Df*0.25); }
 // environment: split-sum, the cube is prefiltered by mip level
 vec3 Rw0=uR*reflect(-V,N), Nw0=uR*N; vec3 Rw=uEnvRot*Rw0; vec3 Nw=uEnvRot*Nw0;
 vec4 c0=vec4(-1.0,-0.0275,-0.572,0.022), c1=vec4(1.0,0.0425,1.04,-0.04); vec4 r4=r*c0+c1; float a004=min(r4.x*r4.x,exp2(-9.28*NV))*r4.x+r4.y; vec2 AB=vec2(-1.04,1.04)*a004+r4.zw;
 vec3 specW=F0*AB.x+AB.y; vec3 ecomp=vec3(1.0)+F0*(1.0/max(AB.x+AB.y,0.05)-1.0);   // multiple scattering puts back the energy a rough metal loses
 vec3 envS=textureLod(uEnv,Rw,r*uMaxLod).rgb*uEnvK;                                   // the sky of the shot (nebula and stars), prefiltered by mip level
 envS+=uEarthCol*pow(max(dot(normalize(Rw0),uEarthW),0.0),mix(70.0,2.2,r*r))*uEarthK*mix(1.0,0.5,r);      // the Earth: a broad cool-white lobe in the world direction of the globe
 envS*=specW*ecomp;
 vec3 envD=(textureLod(uEnv,Nw,uMaxLod).rgb*uEnvK+uEarthCol*uEarthK*0.2*pow(0.5+0.5*dot(Nw0,uEarthW),2.0))*alb*(1.0-met);
 float ao=1.0-pit*0.55-0.25*(1.0-ws)*(1.0-wf)*smoothstep(0.4,0.8,f0);
 vec3 col=direct+(envS+envD)*ao;
 float rimF=pow(1.0-NV,3.0), shade=smoothstep(0.3,-0.4,dot(N,L));      // cool light round the edge, strongest on the side the sun does not touch
 col+=uRimCol*uRimK*rimF*(0.3+0.7*shade)*(alb*0.5*(1.0-met)+F0*1.2)*ao;
 // a few bright stars as point lights, so the ridges catch glints that the blurred cube cannot give
 { mat3 Ri=transpose(uR); vec3 sd[3]; sd[0]=normalize(vec3(-0.62,0.55,0.56)); sd[1]=normalize(vec3(0.3,-0.7,0.65)); sd[2]=normalize(vec3(0.85,0.25,-0.46));
   for(int i=0;i<3;i++){ vec3 Ls=Ri*sd[i]; float nl=max(dot(N,Ls),0.0); vec3 Hs=normalize(Ls+V); float nh=max(dot(N,Hs),0.0), vh=max(dot(V,Hs),0.0); float as=max(a,0.06); float Ds=as*as/(PI*pow(nh*nh*(as*as-1.0)+1.0,2.0)); col+=vec3(0.55,0.65,1.0)*nl*(F0+(1.0-F0)*pow(1.0-vh,5.0))*Ds*0.25*0.5; } }
 // a hot seam nearby lights the metal orange (a point light written by hand: the metal is not a three material)
 vec3 th=uHotPos-vWp; float dh=length(th); col+=vec3(1.0,0.42,0.1)*uHotK*max(dot(normalize(uR*N),th/dh),0.0)/(1.0+dh*dh*0.05)*(alb*0.7+0.12);
 // fresh faces glow while they are still hot: a black-body ramp (white where the iron is hottest, yellow, orange, red at the cooling edges), in veins; the crust between stays dark
 if(uHeat>0.001){ float fm=wf+ws*0.6; float net=0.0;
 if(fm>0.02){ float e1=cr3(p*1.6+uSeed), e2=cr3(p*4.6+3.0); net=(1.0-smoothstep(0.0,0.10,e1))*0.9+(1.0-smoothstep(0.0,0.07,e2))*0.55; }      // fresh iron glows along a net of cracks; between them it is dull red and dark
 float cellG=0.16+0.5*smoothstep(0.35,0.8,fbm(p*3.0+vec3(0.0,uTime*0.04,uSeed)));
 float lum=dot(tri.rgb,vec3(0.3333)); float etch=0.8+0.3*smoothstep(0.10,0.62,lum);
 float Tn=0.52*uHeat*(fm*(cellG+net*(0.55+0.6*fbm(p*8.0+uTime*0.1)))+rim*0.2*cellG+0.04*(1.0-flatw))*etch; col+=bb(Tn)*(0.5+0.5*alb.r*2.0); }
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


  /* ---------- BAKE: etched iron, drawn once into a texture (2-D, periodic, mip-mapped) ----------
     Voronoi grains (one crystal orientation each, 10 across the tile); in a grain, three families of kamacite plates at the octahedral angles (spacing 4 to 16 px of 2048, i.e. about 25
     plates per family across a grain), each plate its own width, grey and tint, bent a little and broken into patches so that no line runs straight across the whole face; a thin bright
     taenite rim on each plate, dark mottled plessite between; a dark grain boundary; fine speckle, a few bright schreibersite flecks and dark pits.
     rgb = albedo (iron, 0.25 to 0.68: never below 0.12, never black), a = etch relief (kamacite eaten low, taenite high). MODEL: structure; TUNING: tones. */
  const BAKE_FS = `precision highp float;
varying vec2 vUv; uniform float uG, uSeed, uSize, uFs;
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p, float per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 float a=h21(mod(i,per)+uSeed), b=h21(mod(i+vec2(1,0),per)+uSeed), c=h21(mod(i+vec2(0,1),per)+uSeed), d=h21(mod(i+vec2(1,1),per)+uSeed); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float pfbm(vec2 p, float per){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*pn(p,per); p*=2.0; per*=2.0; a*=0.5; } return s; }
void main(){
 vec2 p=vUv*uG; vec2 ic=floor(p), fp=fract(p);
 float d1=9.0, d2=9.0; vec2 r1=vec2(0.0), id1=vec2(0.0);
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cid=mod(ic+g,uG); vec2 o=0.12+0.76*h22(cid+uSeed); vec2 r=g+o-fp; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; r1=r; id1=cid; } else if(d<d2) d2=d; }
 float edge=sqrt(d2)-sqrt(d1);
 vec3 hg=vec3(h22(id1+11.0+uSeed),h21(id1+5.5+uSeed)); float ang=0.35+(hg.x-0.5)*1.0; float scl=mix(0.75,1.35,hg.y);
 // the matrix between plates: dark mottled plessite
 float mott=pfbm(vUv*uG*6.0, uG*6.0);
 vec3 col=vec3(0.17,0.168,0.165)*(0.75+0.5*mott); float ht=0.30+0.1*mott;
 float px=1.0/uSize;
 for(int k=0;k<4;k++){
  float fk=float(k); float fam=k==0?0.0:fk-1.0;      // k 0 is a coarse band set, parallel to the first fine family: it carries the pattern at middle distance
  float a=ang+fam*1.0472+(h21(id1+fk*3.7+uSeed)-0.5)*0.22;
  vec2 dir=vec2(cos(a),sin(a));
  float F=(k==0?7.0:k==1?26.0:k==2?36.0:49.0)*scl*uFs;
  float warp=(pfbm(vUv*uG*2.0+fk*17.0, uG*2.0)-0.5)*3.2*(0.6+0.4*fam);
  float s=dot(r1,dir)*F+warp+h21(id1+fk)*50.0;
  float id=floor(s), f=fract(s);
  float fw=max(F*px*uG*1.0,0.02);
  vec2 hq=vec2(id+fk*101.0,h21(id1+fk));
  float hb=h21(hq), hc=h21(hq+7.3);
  float bw=mix(0.30,0.82,hb*hb*(3.0-2.0*hb))*(k==0?1.0:0.8);
  float thr=k==0?0.12:k==1?0.28:k==2?0.42:0.52;
  float pres=smoothstep(thr,thr+0.12,pfbm(vUv*uG*3.0+fk*31.0+id1, uG*3.0));      // plates stop and start: broken into patches
  float inB=smoothstep(0.0,fw+0.02,f)*(1.0-smoothstep(bw-fw-0.02,bw,f));
  float rim=smoothstep(bw-fw,bw+0.01,f)*(1.0-smoothstep(bw+0.05,bw+0.05+fw+0.03,f));
  float tone=k==0?0.19+0.26*hc:0.24+0.20*hc+0.05*(hg.z-0.5);
  vec3 kam=vec3(tone)*vec3(1.0+0.05*(hb-0.5),1.0,1.0-0.06*(hb-0.5));
  kam*=0.94+0.12*pn(vec2(s*0.15,dot(r1,vec2(-dir.y,dir.x))*F*0.08)*7.0+id1, 1e4);       // faint streaking along each plate
  vec3 tae=vec3(0.64,0.635,0.62)*(0.92+0.16*hb);
  col=mix(col,kam,inB*pres); ht=mix(ht,0.38+0.12*hc,inB*pres);
  float rs=k==0?0.25:0.9; col=mix(col,tae,rim*pres*rs); ht=mix(ht,0.92,rim*pres*rs);
 }
 // each grain etches to its own overall tone
 col*=0.97+0.06*hg.z;
 // grain boundary: a thin dark groove
 float gb=1.0-smoothstep(0.0,0.025,edge); col*=1.0-0.16*gb; ht-=0.08*gb;
 // speckle, inclusions
 float sp=h21(floor(vUv*uSize)+uSeed); col*=0.96+0.08*sp; 
 vec2 q=vUv*uG*5.0; vec2 qc=floor(q); vec2 qo=h22(qc+uSeed*2.0); float rr=length(fract(q)-qo)/ (0.05+0.07*h21(qc+3.0));
 float fl=step(0.955,h21(qc+9.0)); col=mix(col,vec3(0.55,0.53,0.47),fl*(1.0-smoothstep(0.5,1.0,rr))); float pit=step(0.93,h21(qc+21.0)); col*=1.0-0.5*pit*(1.0-smoothstep(0.5,1.0,rr)); ht-=0.25*pit*(1.0-smoothstep(0.5,1.0,rr));
 col*=0.92+0.16*pfbm(vUv*uG*1.5+9.0,uG*1.5);
 col=clamp(col,0.07,0.78);
 gl_FragColor=vec4(col,clamp(ht,0.0,1.0)); }`;
  function bakeIron(lib, renderer, size, G, seed, fs) {
    const T = lib.T, rt = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false });
    rt.texture.wrapS = rt.texture.wrapT = T.RepeatWrapping; rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    const mat = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: BAKE_FS, uniforms: { uG: { value: G || 12 }, uSeed: { value: seed || 3.7 }, uSize: { value: size }, uFs: { value: fs || 1 } }, depthTest: false, depthWrite: false });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat); const sc = new T.Scene(); sc.add(quad); const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, oc); renderer.setRenderTarget(prev);
    quad.geometry.dispose(); mat.dispose();
    return rt;
  }

  /* ---------- the public builder ---------- */
  function build(lib, o) {
    o = o || {}; const T = lib.T, ironRT = o.renderer ? bakeIron(lib, o.renderer, (window.Mobile && window.Mobile.phone) ? 1024 : 2048) : null, ironRT2 = o.renderer ? bakeIron(lib, o.renderer, 1024, 6, 8.1, 0.2) : null, phone = !!(window.Mobile && window.Mobile.phone), touchy = !!(window.Mobile && window.Mobile.touch);
    const N = phone ? 70 : touchy ? 90 : 112;                                       // sphere resolution per cube face (TUNING)
    const AX = [4.7, 3.0, 2.5], R = mulberry(1977);      // MODEL/TUNING: a chunky iron fragment, 1.9 : 1.2 : 1 (it was 3.4 : 1.3 : 1, a pill)
    const nS = [0.93, 0.14, 0.34], l = Math.hypot(...nS); nS.forEach((_, i) => nS[i] /= l); const d0 = 0.55;
    // the envelope: a lumpy, elongated, slightly bent ellipsoid (three octaves of lumps), a few shallow ablation facets, one saw-cut face (small, on half A), and the seam plane the body parts along (S4)
    const lump = (x, y, z) => 0.32 * (vnoise(x * 0.25 + 3, y * 0.25, z * 0.25) - 0.5) * 2 + 0.11 * (vnoise(x * 0.55 + 9, y * 0.55, z * 0.55 + 4) - 0.5) * 2 + 0.04 * (vnoise(x * 1.3, y * 1.3 + 2, z * 1.3 + 7) - 0.5) * 2 + 0.09 * Math.sin(x * 0.5 + 0.8) * (z > 0 ? 1 : 0.35) - 0.07 * Math.exp(-((x - 1.2) * (x - 1.2) + (y + 2) * (y + 2) + z * z) / 3);      // lumps at three scales, a bend, one shallow scoop
    const ell = { ax: AX, lump, bare: (x, y, z) => 0.35 * Math.max(0, vnoise(x * 1.3 + 2, y * 1.3, z * 1.3 + 1) - 0.64) * 3 };
    const facets = []; for (let i = 0; i < 8; i++) { let x = R() * 2 - 1, y = R() * 2 - 1, z = R() * 2 - 1; const q = Math.hypot(x, y, z) || 1; x /= q; y /= q; z /= q; facets.push({ n: [x, y, z], h: Math.hypot(AX[0] * x, AX[1] * y, AX[2] * z) * (0.88 + R() * 0.08), tag: 0, bare: 0 }); }      // ablation facets: deeper cuts than before, so the body is chunky and not a smooth ellipsoid
    const seamA = { n: nS.slice(), h: d0 - 0.015, tag: 2 }, seamB = { n: nS.map(v => -v), h: -d0 - 0.015, tag: 2 };
    const frac = { n: [-0.72, -0.38, 0.58], h: 3.05, tag: 1 };                       // the saw-flat cut face, on the far side of half A: Widmanstatten
    const fn = Math.hypot(...frac.n); frac.n = frac.n.map(v => v / fn);
    const PA = facets.concat([seamA, frac]), PB = facets.concat([seamB]);
    const gA = makeGeometry(T, { planes: PA, ell, center: [-2.1, 0, 0], N, seed: 11, hackle: true, pitDepth: 0.10 });
    const gB = makeGeometry(T, { planes: PB, ell, center: [2.6, 0, 0], N, seed: 12, hackle: true, pitDepth: 0.10 });

    const faceN = new T.Vector3(...frac.n), faceT = new T.Vector3().crossVectors(faceN, new T.Vector3(0, 1, 0)).normalize(), faceB = new T.Vector3().crossVectors(faceN, faceT).normalize();
    const U = { uSunO: { value: new T.Vector3(1, 0, 0) }, uCamO: { value: new T.Vector3() }, uSunCol: { value: new T.Vector3(4, 3.8, 3.5) }, uR: { value: new T.Matrix3() }, uEnvRot: { value: new T.Matrix3() },
      uEnv: { value: null }, uEnvK: { value: 1 }, uMaxLod: { value: 7 }, uHeat: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 3.7 }, uQ: { value: phone ? 0.5 : 1 }, uFillO: { value: new T.Vector3(0, 1, 0) }, uFillCol: { value: new T.Vector3() }, uHotK: { value: 0 }, uHotPos: { value: new T.Vector3() }, uTexK: { value: 1 }, uEarthW: { value: new T.Vector3(0, 1, 0) }, uEarthCol: { value: new T.Vector3(0.5, 0.68, 1.0) }, uRimCol: { value: new T.Vector3(0.28, 0.42, 0.95) }, uEarthK: { value: 0 }, uRimK: { value: 0.45 }, uFocus: { value: 10 }, uAper: { value: 0 }, uIron: { value: null }, uIron2: { value: null }, uFT: { value: new T.Vector3(1, 0, 0) }, uFB: { value: new T.Vector3(0, 1, 0) }, uPer: { value: 2.5 } };
    const shared = { earthW: new T.Vector3(0, 1, 0), earthK: 0, rimK: 0.45, focus: 10, aper: 0, fill: new T.Vector3(0, 1, 0), fillCol: new T.Color(0, 0, 0), hotPos: new T.Vector3(), hotK: 0, sun: new T.Vector3(1, 0, 0), sunCol: new T.Color(1, 1, 1), envRot: new T.Matrix3(), env: null, envK: 1, maxLod: 7 };
    const camPos = new T.Vector3(), inv = new T.Matrix4(), rm = new T.Matrix4();
    function material(heat) {
      const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, extensions: { derivatives: true }, uniforms: {} });
      for (const k in U) m.uniforms[k] = { value: U[k].value && U[k].value.clone ? U[k].value.clone() : U[k].value };
      m.uniforms.uHeat.value = heat || 0; m.uniforms.uIron.value = ironRT ? ironRT.texture : null; m.uniforms.uIron2.value = ironRT2 ? ironRT2.texture : null; m.uniforms.uFT.value.copy(faceT); m.uniforms.uFB.value.copy(faceB); m.defines = { }; m.userData.shared = shared; return m;
    }
    function dress(mesh) {                                                          // per mesh, every frame: the sun and the camera in the mesh's own frame
      mesh.onBeforeRender = (renderer, scene, camera) => {
        const u = mesh.material.uniforms, s = shared; mesh.updateMatrixWorld();
        inv.copy(mesh.matrixWorld).invert(); camPos.setFromMatrixPosition(camera.matrixWorld); u.uCamO.value.copy(camPos).applyMatrix4(inv);
        rm.extractRotation(mesh.matrixWorld); u.uR.value.setFromMatrix4(rm); u.uSunO.value.copy(s.sun).transformDirection(inv.copy(rm).invert());
        u.uSunCol.value.set(s.sunCol.r, s.sunCol.g, s.sunCol.b); u.uEnvRot.value.copy(s.envRot); u.uEnv.value = s.env; u.uEnvK.value = s.envK; u.uEarthW.value.copy(s.earthW); u.uEarthK.value = s.earthK; u.uRimK.value = s.rimK; u.uFocus.value = s.focus; u.uAper.value = s.aper; u.uMaxLod.value = s.maxLod; u.uFillO.value.copy(s.fill).transformDirection(inv.copy(rm).invert()); u.uFillCol.value.set(s.fillCol.r, s.fillCol.g, s.fillCol.b); u.uHotK.value = s.hotK; u.uHotPos.value.copy(s.hotPos);
      }; return mesh;
    }
    const group = new T.Group(), A = dress(new T.Mesh(gA, material())), B = dress(new T.Mesh(gB, material()));
    A.position.fromArray(gA.userData.center); B.position.fromArray(gB.userData.center); group.add(A, B);
    A.frustumCulled = B.frustumCulled = false;

    /* shards: pieces broken from the same iron. Slabs, wedges and chunks (flat to thick), many facets, most of them fresh fracture (tag 2: bare etched iron that glows when hot),
       ragged edges and chips (jag), sharp soft-max (K 70). Eight different shapes, so that no two near each other look alike. */
    const shardGeos = [];
    for (let i = 0; i < 8; i++) {
      const R2 = mulberry(700 + i * 31), ax = [0.7 + R2() * 0.7, 0.35 + R2() * 0.4, 0.14 + R2() * 0.3], pl = bodyPlanes(900 + i * 17, ax, 22 + (i % 3) * 3, 0.5 + 0.1 * R2());
      pl.forEach((q, k) => { if (k < 10) { q.tag = 2; q.bare = 0; } else if (k < 22) q.bare = R2() < 0.5 ? 0.5 : 0; });
      shardGeos.push(makeGeometry(T, { planes: pl, lo: [-0.3, -0.2, -0.15], hi: [0.3, 0.2, 0.15], N: phone ? 26 : 40, seed: 40 + i, pits: 10, pitDepth: 0.05, pitSize: 0.3, hackle: false, jag: 0.17, K: 70 }));
    }
    function shard(i, scale) { const m = dress(new T.Mesh(shardGeos[i % shardGeos.length], material(0))); m.scale.setScalar(scale || 1); m.material.uniforms.uTexK.value = 1 / Math.max(0.1, scale || 1); m.frustumCulled = false; return m; }

    const api = {
      group, halves: [A, B], shardGeos, shard, shared, seamNormal: new T.Vector3(...nS), axes: AX,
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
