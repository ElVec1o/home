/* Landfall: the settlement picture, part 3. What makes a town look lived in: pavement and kerbs, crossings, street trees and planted ground,
   steam from the cooling towers and plants, smoke from industry, and a few point lights that follow the camera at night.
   Pictures only: reads the settlement W (and the tile heights town3d worked out), never changes it. 1 unit = 1 tile = 6 m. */
(function () {
  'use strict';
  const LS = window.LScene, Sx = window.Settle, N = Sx.N, U = LS.U;
  const phone = !!(window.Mobile && window.Mobile.phone), touch = !!(window.Mobile && window.Mobile.touch);
  const CAP = { slab: phone ? 2500 : 6000, zebra: 900, tree: phone ? 500 : 1400, puffs: phone ? 12 : 22 };     // TUNING: instance caps, and particles per emitter
  const NLIGHTS = phone ? 0 : touch ? 2 : 4;                                                                    // TUNING: pooled point lights at night
  let T, lib, st, scene, W = null, slabs, zebra, trees = [], smoke, lights = [], lampList = [], smokeData = null;
  const hash = (a, b, k) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((k || 0) + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  /* ---------- geometry kit ---------- */
  function paint(geo, hex, jitter) {                       // vertex colours on a non-indexed geometry; jitter varies the shade a little per call
    geo = geo.index ? geo.toNonIndexed() : geo; const c = new T.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new T.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo;
  }
  const merge = (list) => lib.mergeGeometries(list);
  function treeGeo(kind) {
    const L = [];
    if (kind === 0) {                                      // round-crowned tree on a slim trunk
      L.push(paint(new T.CylinderGeometry(0.014, 0.024, 0.3, 5).translate(0, 0.15, 0), '#5a4332'));
      L.push(paint(new T.IcosahedronGeometry(0.15, 0).scale(1, 0.85, 1).translate(0, 0.36, 0), '#4f7f3a'));
      L.push(paint(new T.IcosahedronGeometry(0.1, 0).translate(0.07, 0.29, 0.04), '#5f9144'));
    } else if (kind === 1) {                               // dark conifer
      L.push(paint(new T.CylinderGeometry(0.012, 0.02, 0.16, 5).translate(0, 0.08, 0), '#4a392c'));
      L.push(paint(new T.ConeGeometry(0.16, 0.26, 7).translate(0, 0.28, 0), '#2f5a3a')); L.push(paint(new T.ConeGeometry(0.12, 0.22, 7).translate(0, 0.44, 0), '#376a42')); L.push(paint(new T.ConeGeometry(0.08, 0.18, 7).translate(0, 0.58, 0), '#3f7a4a'));
    } else {                                               // palm: a bent trunk and five drooping fronds
      L.push(paint(new T.CylinderGeometry(0.012, 0.022, 0.5, 5).translate(0, 0.25, 0).rotateZ(0.08), '#7a6248'));
      for (let k = 0; k < 6; k++) L.push(paint(new T.BoxGeometry(0.24, 0.008, 0.05).translate(0.12, 0, 0).rotateZ(-0.35).rotateY(k * Math.PI / 3).translate(0.02, 0.5, 0), k % 2 ? '#5b8f3e' : '#6aa247'));
    }
    return merge(L);
  }

  function init(ctx) {
    T = ctx.T; lib = ctx.lib; st = ctx.st; scene = st.scene;
    const slabGeo = paint(new T.BoxGeometry(1, 0.05, 0.14), '#b9b2a2');
    slabs = new T.InstancedMesh(slabGeo, LS.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { key: 'slab', over: false, spill: 'wall' }), CAP.slab);
    slabs.castShadow = false; slabs.receiveShadow = true; slabs.count = 0; slabs.frustumCulled = false; scene.add(slabs);
    slabs.instanceColor = new T.InstancedBufferAttribute(new Float32Array(CAP.slab * 3), 3);
    zebra = new T.InstancedMesh(paint(new T.BoxGeometry(0.22, 0.004, 0.07), '#ece7da'), LS.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'zebra', over: false, spill: 'ground' }), CAP.zebra);
    zebra.count = 0; zebra.frustumCulled = false; zebra.receiveShadow = true; scene.add(zebra);
    for (let k = 0; k < 3; k++) {
      const m = new T.InstancedMesh(treeGeo(k), LS.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: 'tree' + k, over: false, spill: 'wall' }), CAP.tree);
      m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(CAP.tree * 3), 3); scene.add(m); trees.push(m);
    }
    makeSmoke();
    for (let i = 0; i < NLIGHTS; i++) { const l = new T.PointLight(0xffa860, 0, 7, 2); l.castShadow = false; scene.add(l); lights.push(l); }
    LS.life = { init, sync, frame };
    const prev = LS.onFrame; LS.onFrame = (dt, t) => { if (prev) prev(dt, t); frame(dt, t); };
  }

  /* ---------- smoke and steam: soft points that rise from the emitters, shear with the wind and fade ---------- */
  function makeSmoke() {
    const n = 160 * CAP.puffs;                                       // up to 160 emitters
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new T.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aKind', new T.BufferAttribute(new Float32Array(n * 2), 2));
    smoke = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNight: U.uNight, uScale: { value: 600 }, uSun: U.uSunDir },
      vertexShader: `attribute float aSeed; attribute vec2 aKind; uniform float uTime,uScale; varying float vA; varying float vK; varying float vS;
void main(){ float rate=0.16+0.1*aSeed; float age=fract(uTime*rate+aSeed*7.13); float k=aKind.x; float sz=aKind.y;
 vec3 wind=vec3(0.55,0.0,0.32); vec3 p=position; p.y+=age*(k>0.5?1.5:1.9)*sz; p+=wind*pow(age,1.4)*(1.2+aSeed)*sz; p.x+=sin(uTime*0.7+aSeed*40.0)*0.04*age; p.z+=cos(uTime*0.6+aSeed*30.0)*0.04*age;
 vec4 mv=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; float world=(0.13+age*0.72)*sz*(k>0.5?0.85:1.0); gl_PointSize=clamp(world*uScale/max(-mv.z,0.1),1.0,160.0);
 vA=smoothstep(0.0,0.08,age)*pow(1.0-age,1.4)*(k>0.5?0.7:0.6); vK=k; vS=aSeed; }`,
      fragmentShader: `uniform float uNight; varying float vA; varying float vK; varying float vS;
void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); float a=exp(-r*3.4)*vA; if(a<0.004) discard; vec3 steam=vec3(0.93,0.91,0.88), smk=vec3(0.19,0.17,0.16); vec3 c=mix(steam,smk,vK); c*=mix(1.0,0.38,uNight); c+=vec3(0.04,0.06,0.12)*uNight*(1.0-vK); gl_FragColor=vec4(c,a); }`
    }));
    smoke.frustumCulled = false; smoke.renderOrder = 7; scene.add(smoke);
  }
  // where the plumes start, relative to the centre of the building's footprint (from build3d.js): [x, z, top height, size, kind 0 steam 1 smoke]
  const PLUMES = {
    reactor: [[0.75, -0.6, 1.8, 1.0, 0], [0.85, 0.5, 1.5, 1.0, 0]], oxygen: [[0.45, -0.5, 1.72, 0.55, 0], [0.7, -0.2, 1.42, 0.55, 0]], water: [[-0.45, -0.4, 0.97, 0.4, 0]],
    industry1: [[0.3, -0.3, 0.95, 0.7, 1]], industry2: [[0.34, -0.26, 1.4, 0.85, 1]], industry3: [[-0.28, -0.26, 1.9, 0.9, 1], [0.02, -0.3, 1.7, 0.8, 0], [0.3, -0.28, 2.3, 1.0, 1]]
  };
  function buildSmoke(emit) {                                        // emit: [x, y, z, size, kind]
    const g = smoke.geometry, p = g.attributes.position, sd = g.attributes.aSeed, kd = g.attributes.aKind; let n = 0;
    const per = CAP.puffs, maxE = Math.min(emit.length, 160);
    for (let e = 0; e < maxE; e++) for (let k = 0; k < per; k++) {
      const i = n++; p.setXYZ(i, emit[e][0], emit[e][1], emit[e][2]); sd.setX(i, (k + hash(e, k, 3) * 0.9) / per); kd.setXY(i, emit[e][4], emit[e][3]);
    }
    g.setDrawRange(0, n); p.needsUpdate = true; sd.needsUpdate = true; kd.needsUpdate = true;
  }

  /* ---------- everything that stands on the ground: rebuilt whenever the town changes ---------- */
  function sync(w, hb, lamps) {
    W = w; lampList = (lamps || []).map(([x, y]) => [x - 48 + 0.5 - 0.4 + 0.15, Sx.hAt(W, x + 0.1, y + 0.9) + 0.72, y - 48 + 0.5 + 0.4]);
    const road = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.road[y * N + x];
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(1, 1, 1), c = new T.Color();
    let ns = 0, nz = 0; const tc = [0, 0, 0], tlist = [[], [], []];
    const slab = (cx, cz, y, len, yaw, shade) => { if (ns >= CAP.slab) return; e.set(0, yaw, 0); q.setFromEuler(e); p.set(cx, y, cz); s.set(len, 1, 1); m4.compose(p, q, s); slabs.setMatrixAt(ns, m4); const v = 0.9 + 0.12 * shade; c.setRGB(v, v * 0.99, v * 0.96); slabs.instanceColor.setXYZ(ns, c.r, c.g, c.b); ns++; };
    const occupied = new Uint8Array(N * N);
    for (let t = 0; t < N * N; t++) if (W.road[t] || W.zone[t] || W.stc[t] || W.pow[t] || W.pipe[t] || W.wet[t]) occupied[t] = 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = y * N + x; if (!W.road[t]) continue;
      const wx = x - 48 + 0.5, wz = y - 48 + 0.5, gy = Sx.hAt(W, x + 0.5, y + 0.5);
      const nb = [road(x, y - 1), road(x + 1, y), road(x, y + 1), road(x - 1, y)];            // N, E, S, W
      const cnt = nb[0] + nb[1] + nb[2] + nb[3];
      const sh = hash(x, y, 1);
      // pavement on every side that is not road: a slab with its kerb face toward the street
      if (!nb[0]) slab(wx, wz - 0.43, gy + 0.025, 1, 0, sh); if (!nb[2]) slab(wx, wz + 0.43, gy + 0.025, 1, 0, sh);
      if (!nb[1]) slab(wx + 0.43, wz, gy + 0.025, 1, Math.PI / 2, sh); if (!nb[3]) slab(wx - 0.43, wz, gy + 0.025, 1, Math.PI / 2, sh);
      // crossings: on a straight piece next to a junction, once per approach
      if (cnt === 2 && ((nb[0] && nb[2]) || (nb[1] && nb[3])) && nz < CAP.zebra - 6) {
        const alongZ = nb[0] && nb[2];
        const junction = (alongZ ? [road(x, y - 1) && cntAt(x, y - 1) >= 3, road(x, y + 1) && cntAt(x, y + 1) >= 3] : [road(x - 1, y) && cntAt(x - 1, y) >= 3, road(x + 1, y) && cntAt(x + 1, y) >= 3]);
        if (junction[0] || junction[1]) for (let k = 0; k < 5; k++) { const off = (k - 2) * 0.15; e.set(0, alongZ ? Math.PI / 2 : 0, 0); q.setFromEuler(e); p.set(wx + (alongZ ? off : 0), gy + 0.012, wz + (alongZ ? 0 : off)); m4.compose(p, q, s.set(1, 1, 1)); zebra.setMatrixAt(nz++, m4); }
      }
      // street trees, every other lamp-free tile along a pavement
      if (((x + y) & 1) === 1 && cnt <= 2) {
        const sides = [[0, -0.36, 0, !nb[0]], [0, 0.36, 0, !nb[2]], [0.36, 0, 0, !nb[1]], [-0.36, 0, 0, !nb[3]]];
        for (let k = 0; k < 4; k++) if (sides[k][3] && hash(x, y, 7 + k) < 0.3 && !(road(x + (k === 2 ? 1 : k === 3 ? -1 : 0), y + (k === 0 ? -1 : k === 1 ? 1 : 0)))) {
          const kind = hash(x, y, 20 + k) < 0.5 ? 0 : hash(x, y, 30 + k) < 0.5 ? 1 : 2; tlist[kind].push([wx + sides[k][0] * 0.78 + (k < 2 ? (hash(x, y, 40) - 0.5) * 0.4 : 0), gy + 0.04, wz + sides[k][1] * 0.78 + (k >= 2 ? (hash(x, y, 41) - 0.5) * 0.4 : 0), 0.85 + hash(x, y, k) * 0.35, hash(x, y, 50 + k)]);
          break;
        }
      }
    }
    function cntAt(x, y) { return road(x, y - 1) + road(x + 1, y) + road(x, y + 1) + road(x - 1, y); }
    slabs.count = ns; slabs.instanceMatrix.needsUpdate = true; slabs.instanceColor.needsUpdate = true; zebra.count = nz; zebra.instanceMatrix.needsUpdate = true;
    // planted ground: parks and gardens on bare tiles beside the town, inside the glass (or anywhere once the air is open)
    const near = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (W.road[y * N + x] || W.zb[y * N + x] || W.stc[y * N + x]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N) near[yy * N + xx] = 1; }
    const open = W.env && W.env.open;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = y * N + x; if (occupied[t] || !near[t] || !(W.dome[t] || open)) continue;
      const hh = hash(x, y, 90); if (hh > 0.17) continue;
      const kind = hash(x, y, 91) < 0.45 ? 0 : hash(x, y, 92) < 0.5 ? 1 : 2, jx = hash(x, y, 93), jz = hash(x, y, 94);
      tlist[kind].push([x - 48 + 0.15 + jx * 0.7, Sx.hAt(W, x + 0.15 + jx * 0.7, y + 0.15 + jz * 0.7) - 0.01, y - 48 + 0.15 + jz * 0.7, 0.7 + hash(x, y, 95) * 0.7, hash(x, y, 96)]);
    }
    const tint = new T.Color();
    for (let k = 0; k < 3; k++) {
      const m = trees[k], L = tlist[k]; let n = 0;
      for (const [tx, ty, tz, sc, hv] of L) { if (n >= CAP.tree) break; e.set(0, hv * 6.28, 0); q.setFromEuler(e); p.set(tx, ty, tz); s.setScalar(sc); m4.compose(p, q, s); m.setMatrixAt(n, m4); tint.setRGB(0.82 + hv * 0.3, 0.88 + (1 - hv) * 0.22, 0.8 + hv * 0.2); m.instanceColor.setXYZ(n, tint.r, tint.g, tint.b); n++; }
      m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    }
    // plumes
    const emit = [];
    for (const sIt of W.st) {
      if (sIt.gone || sIt.type === 'dome') continue; const P = PLUMES[sIt.type]; if (!P || sIt.off > 0) continue;
      if (sIt.type !== 'reactor' && !(sIt.pr > 0.4)) continue;
      const Bx = Sx.STRUCT[sIt.type], cx = sIt.x + Bx.w / 2 - 48, cz = sIt.y + Bx.h / 2 - 48; let g0 = 1e9; for (let j = 0; j < Bx.h; j++) for (let i = 0; i < Bx.w; i++) g0 = Math.min(g0, W.ground[(sIt.y + j) * N + sIt.x + i]);
      for (const [ox, oz, top, size, kind] of P) emit.push([cx + ox, g0 - 0.02 + top, cz + oz, size, kind]);
    }
    for (let t = 0; t < N * N && emit.length < 150; t++) {
      if (!W.zb[t] || W.zone[t] !== 3 || !(W.svc[t] & 2)) continue; const x = t % N, y = (t / N) | 0, l = Math.min(3, W.zl[t] || 1), P = PLUMES['industry' + l];
      let rot = 0; if (road(x, y + 1)) rot = 0; else if (road(x + 1, y)) rot = Math.PI / 2; else if (road(x, y - 1)) rot = Math.PI; else if (road(x - 1, y)) rot = -Math.PI / 2;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      for (const [ox, oz, top, size, kind] of P) emit.push([x - 48 + 0.5 + ox * cr + oz * sr, W.ground[t] - 0.02 + top, y - 48 + 0.5 - ox * sr + oz * cr, size, kind]);
    }
    buildSmoke(emit);
  }

  /* ---------- per frame: pooled lights, particle scale ---------- */
  let lt = 0;
  function frame(dt, t) {
    if (!W) return;
    smoke.material.uniforms.uScale.value = st.camera.projectionMatrix.elements[5] * st.h * 0.5 * st.renderer.getPixelRatio();
    const night = U.uNight.value; lt -= dt || 0;
    if (!lights.length) return;
    if (night < 0.03) { for (const l of lights) l.intensity = 0; return; }
    if (lt <= 0) {
      lt = 0.25; const c = LS.cam.get();
      const d = lampList.map((l, i) => [(l[0] - c.tx) ** 2 + (l[2] - c.tz) ** 2, i]).sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < lights.length; i++) { const L = d[i] ? lampList[d[i][1]] : null; if (L) { lights[i].position.set(L[0], L[1] + 0.1, L[2]); lights[i].userData.on = 1; } else lights[i].userData.on = 0; }
    }
    for (const l of lights) l.intensity = (l.userData.on ? 4.2 : 0) * night;
  }

  window.Life = { init, sync };
})();
