/* Landfall: citizens and traffic. The downloaded Rocketbox characters (assets/LICENSES.md) are posed through a walk cycle once, the vertex
   positions of eight frames are baked into a texture, and every citizen is one instance that reads its frame in the vertex shader.
   Hundreds of animated people cost a few draw calls and nothing per frame in JavaScript beyond moving the instances.
   Also: vehicles on the roads, and the advisor portraits (a head and shoulders render of the same models). Pictures only. */
(function () {
  'use strict';
  const LS = window.LScene, Sx = window.Settle, N = Sx.N, U = LS.U;
  const FR = 8, SIZE = 0.0015;                            // walk frames; centimetres to tile units (1 tile = 6 m, drawn a little tall: a 1.78 m person is 0.27 tiles)
  const LOOKS = ['m01', 'f01', 'm03'];                                    // TUNING: three Rocketbox bodies for the close view; the rest of the crowd is the simple figure
  const NEAR_IN = 26, NEAR_OUT = 32;                                      // TUNING: camera distance (tiles) at which the real characters are fetched / shown; farther, instanced simple figures
  const DRESS = ['#d86a3c', '#4f8fb8', '#c9b24a', '#6aa86a', '#a4607c', '#8a8d93', '#e0d8c4', '#b04a3a', '#3f6a8a'];
  const PH = !!(window.Mobile && window.Mobile.phone), MAXC = PH ? 360 : 900, MAXV = PH ? 80 : 180;     // TUNING: crowd and traffic caps (phones fewer)
  let T, lib, st, W = null, FBXLoader = null, clone = null;
  const models = {}; let near = false, wanted = false;         // id -> {mesh, count}
  let crowd = [], carMesh = null, fallback = null, crowdOn = true;
  let rngS = 12345; const rnd = () => { rngS = (Math.imul(rngS, 1664525) + 1013904223) >>> 0; return rngS / 4294967296; };

  /* ---------- loading ---------- */
  function texture(url, srgb) { return new Promise((res) => new T.TextureLoader().load(url, (t) => { if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; res(t); }, undefined, () => res(null))); }
  async function bytes(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url); if (r.ok) return await r.arrayBuffer(); } catch (e) { /* retry */ } await new Promise((r) => setTimeout(r, 200 + 300 * i)); } return null; }
  async function loadOne(id, small) {
    const B = '../../assets/people/', child = id[0] === 'c', TB = small ? 'assets/people512/' : B;       // small: 512 px copies made for the crowd (the 1024 px ones are for portraits only)
    const [buf, head, body, opac] = await Promise.all([bytes(B + id + '.fbx'), texture(TB + id + '_head.jpg', true), texture(TB + id + '_body.jpg', true), child || /^m(1[1-9]|2)/.test(id) ? Promise.resolve(null) : texture(TB + id + (small ? '_opacity.jpg' : '_opacity.png'), false)]);
    if (!buf) return null;
    const manager = new T.LoadingManager(); manager.setURLModifier((u) => /\.(tga|png|jpe?g|bmp|tif)$/i.test(u) && !u.startsWith('data:') ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : u);
    manager.addHandler(/\.tga$/i, new T.TextureLoader(manager));
    const model = new FBXLoader(manager).parse(buf, B);
    const junk = []; model.traverse((o) => { if (o.isLight || o.isCamera) junk.push(o); o.name = o.name.replace(/^Bip02/, 'Bip01'); }); junk.forEach((o) => o.removeFromParent());
    return { id, model, head, body, opac };
  }

  /* turn a bone so it points along dir (world), whatever its own axes */
  function aim(bone, child, dir) {
    if (!bone || !child) return; bone.updateWorldMatrix(true, true);
    const a = bone.getWorldPosition(new T.Vector3()), b = child.getWorldPosition(new T.Vector3());
    const turn = new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(), dir.normalize()), world = bone.getWorldQuaternion(new T.Quaternion()), parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(world)); bone.updateWorldMatrix(false, true);
  }
  const down = (rx, rz, base) => { const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, 0, rz || 0, 'YXZ')); return base ? base.clone().multiply(q) : q; };
  const ray = (q) => new T.Vector3(0, -1, 0).applyQuaternion(q);
  function walkPose(model, k) {
    const f = k / FR * Math.PI * 2, s = Math.sin(f), c = Math.cos(f), B = (n) => model.getObjectByName('Bip01_' + n);
    const P = { legL: -0.5 * s, legR: 0.5 * s, kneeL: 0.12 + 0.8 * Math.max(0, c), kneeR: 0.12 + 0.8 * Math.max(0, -c), armL: 0.42 * s, armR: -0.42 * s, elbL: -0.32 - 0.25 * Math.max(0, -s), elbR: -0.32 - 0.25 * Math.max(0, s) };
    model.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const hand = B(side + '_Hand'); if (!hand) continue; const sx = hand.getWorldPosition(new T.Vector3()).x > 0 ? 1 : -1, kk = sx > 0 ? 'R' : 'L';
      const upper = down(P['arm' + kk], sx * 0.05), lower = down(P['elb' + kk], 0, upper);
      aim(B(side + '_UpperArm'), B(side + '_Forearm'), ray(upper)); aim(B(side + '_Forearm'), hand, ray(lower).add(new T.Vector3(-sx * 0.05, 0, 0.05)));
      const thigh = down(P['leg' + kk], sx * 0.03), shin = down(P['knee' + kk], 0, thigh);
      aim(B(side + '_Thigh'), B(side + '_Calf'), ray(thigh)); aim(B(side + '_Calf'), B(side + '_Foot'), ray(shin));
    }
  }

  /* bake the walk into a texture of vertex positions and build the instanced meshes (one per body part picture) */
  function bake(src) {
    const model = src.model; let sk = null; model.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; });
    if (!sk) return null;
    model.updateMatrixWorld(true);
    const rel = new T.Matrix4().copy(model.matrixWorld).invert().multiply(sk.matrixWorld), geo = sk.geometry, pos = geo.attributes.position, nv = pos.count;
    const TW = 2048, rows = Math.ceil(nv / TW), data = new Float32Array(TW * rows * FR * 4), v = new T.Vector3();
    // rest height, to put the soles on the ground
    let minY = 1e9; sk.skeleton.update();
    for (let i = 0; i < nv; i += 7) { v.fromBufferAttribute(pos, i); sk.applyBoneTransform(i, v); v.applyMatrix4(rel); minY = Math.min(minY, v.y); }
    for (let k = 0; k < FR; k++) {
      walkPose(model, k); model.updateMatrixWorld(true); sk.skeleton.update();
      for (let i = 0; i < nv; i++) {
        v.fromBufferAttribute(pos, i); sk.applyBoneTransform(i, v); v.applyMatrix4(rel);
        const o = ((k * rows * TW) + i) * 4; data[o] = v.x * SIZE / 1; data[o + 1] = (v.y - minY) * SIZE; data[o + 2] = v.z * SIZE; data[o + 3] = 1;
      }
    }
    const vat = new T.DataTexture(data, TW, rows * FR, T.RGBAFormat, T.FloatType); vat.minFilter = vat.magFilter = T.NearestFilter; vat.needsUpdate = true;
    // geometry: rest normals and uvs; positions come from the texture
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute('normal', geo.attributes.normal); g.setAttribute('uv', geo.attributes.uv);
    const vid = new Float32Array(nv); for (let i = 0; i < nv; i++) vid[i] = i; g.setAttribute('aVid', new T.BufferAttribute(vid, 1));
    if (geo.index) g.setIndex(geo.index); for (const gr of geo.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.15, 0), 1e5);
    const srcMats = Array.isArray(sk.material) ? sk.material : [sk.material];
    return { geo: g, vat, rows, TW, mats: srcMats.map((m) => (/head/i.test(m.name) ? 'head' : /opac|hair/i.test(m.name) ? 'opac' : 'body')), nv, solid: !!geo.groups.length };
  }
  const VATFN = (rows, TW) => `
 float fr=mod(uTime*aAnim.y+aAnim.x,1.0)*${FR}.0; int f0=int(floor(fr)); int f1=(f0+1)%${FR}; float fk=fract(fr); int vi=int(aVid);
 ivec2 t0=ivec2(vi%${TW}, f0*${rows}+vi/${TW}), t1=ivec2(vi%${TW}, f1*${rows}+vi/${TW});
 vec3 transformed=mix(texelFetch(uVat,t0,0).xyz,texelFetch(uVat,t1,0).xyz,fk);`;
  function crowdMaterial(kind, b, src, depth) {
    const base = depth ? new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, alphaTest: kind === 'opac' ? 0.4 : 0 }) : new T.MeshStandardMaterial({ map: kind === 'head' ? src.head : kind === 'opac' ? src.opac || src.body : src.body, roughness: 0.78, alphaTest: kind === 'opac' ? 0.4 : 0, side: kind === 'opac' ? T.DoubleSide : T.FrontSide });
    if (kind === 'opac' && src.opac && !depth) base.alphaMap = src.opac, base.map = src.head, base.alphaTest = 0.4;
    base.onBeforeCompile = (sh) => {
      sh.uniforms.uVat = { value: b.vat }; sh.uniforms.uTime = U.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVid; attribute vec2 aAnim; attribute vec3 aDye; uniform sampler2D uVat; uniform float uTime; varying vec3 vDye;')
        .replace('#include <begin_vertex>', VATFN(b.rows, b.TW)).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vDye=aDye;');
      if (!depth) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDye;').replace('#include <map_fragment>', '#include <map_fragment>\n' + (kind === 'body' ? ' diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vDye*1.6,0.7);' : ''));
    };
    base.customProgramCacheKey = () => 'crowd' + kind + (depth ? 'D' : '') + (b.rows);
    return base;
  }
  function makeMesh(src, b) {
    const mats = b.mats.map((k) => crowdMaterial(k, b, src, false)), depthMats = b.mats.map((k) => crowdMaterial(k, b, src, true));
    const m = new T.InstancedMesh(b.geo, b.solid ? mats : mats[0], MAXC); m.count = 0; m.castShadow = true; m.frustumCulled = false;
    if (b.solid && m.geometry.groups.length) m.customDepthMaterial = depthMats[0];
    m.geometry.setAttribute('aAnim', new T.InstancedBufferAttribute(new Float32Array(MAXC * 2), 2)); m.geometry.setAttribute('aDye', new T.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3));
    st.scene.add(m); return m;
  }

  /* ---------- simple fall-back figure while the characters load ---------- */
  function makeFallback() {
    const part = (g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };       // a figure: two legs, a coat, shoulders, a head
    const g = lib.mergeGeometries([part(new T.CylinderGeometry(0.016, 0.014, 0.13, 5).translate(-0.017, 0.065, 0)), part(new T.CylinderGeometry(0.016, 0.014, 0.13, 5).translate(0.017, 0.065, 0)),
      part(new T.CylinderGeometry(0.04, 0.05, 0.13, 7).translate(0, 0.19, 0)), part(new T.BoxGeometry(0.1, 0.03, 0.045).translate(0, 0.25, 0)), part(new T.SphereGeometry(0.032, 7, 5).translate(0, 0.30, 0))]);
    g.setAttribute('aAnim', new T.InstancedBufferAttribute(new Float32Array(MAXC * 2), 2)); g.setAttribute('aDye', new T.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3));
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aAnim; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float wph=(uTime*aAnim.y*1.6+aAnim.x)*6.2832; transformed.y+=abs(sin(wph))*0.012*step(0.001,transformed.y-0.14); transformed.z+=sin(wph)*0.022*smoothstep(0.0,0.14,0.14-transformed.y)*sign(transformed.x);'); };
    mat.customProgramCacheKey = () => 'crowdfar';
    const m = new T.InstancedMesh(g, mat, MAXC); m.count = 0; m.castShadow = true; m.frustumCulled = false; st.scene.add(m); return m;
  }

  /* ---------- walking on roads ---------- */
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const road = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.road[y * N + x];
  function spawnAt(a, vehicle) {
    for (let k = 0; k < 40; k++) {
      const t = (rnd() * N * N) | 0; if (!W.road[t]) continue;
      const x = t % N, y = (t / N) | 0;
      // near buildings preferably
      let near = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N && W.zb[yy * N + xx]) near++; }
      if (near < 2 && rnd() < 0.8) continue;
      a.x = x + 0.5; a.y = y + 0.5; a.tx = x; a.ty = y; a.dir = (rnd() * 4) | 0; a.p = 0; a.sx = undefined; return true;
    }
    return false;
  }
  function nextTile(a) {
    const opts = []; const back = (a.dir + 2) % 4;
    for (let d = 0; d < 4; d++) { if (d === back) continue; const nx = a.tx + DIRS[d][0], ny = a.ty + DIRS[d][1]; if (road(nx, ny)) opts.push(d); }
    if (!opts.length) { const nx = a.tx + DIRS[back][0], ny = a.ty + DIRS[back][1]; if (road(nx, ny)) opts.push(back); else return false; }
    a.dir = opts.includes(a.dir) && rnd() < 0.72 ? a.dir : opts[(rnd() * opts.length) | 0];
    a.nx = a.tx + DIRS[a.dir][0]; a.ny = a.ty + DIRS[a.dir][1]; a.p = 0; return true;
  }
  function stepAgent(a, dt, speed) {
    if (a.nx === undefined || a.p >= 1) { if (a.nx !== undefined && a.p >= 1) { a.tx = a.nx; a.ty = a.ny; } if (!road(a.tx, a.ty) || !nextTile(a)) return false; }
    a.p += dt * speed; const k = Math.min(1, a.p), dx = DIRS[a.dir][0], dy = DIRS[a.dir][1];
    a.x = a.tx + 0.5 + dx * (k - 0.0) - dy * a.off * 1; a.y = a.ty + 0.5 + dy * k + dx * a.off;
    // right-hand traffic: offset to the right of the heading
    a.x = a.tx + 0.5 + dx * k + (-dy) * a.off; a.y = a.ty + 0.5 + dy * k + dx * a.off;
    // what is drawn follows the walking point through a short filter (about 0.1 s): at a corner the lane offset and the heading change in one step, which showed
    // as a sideways hop and a 90 degree snap every turn. TUNING: rate 9 per second
    const yw = Math.atan2(dx, dy);
    if (a.sx === undefined) { a.sx = a.x; a.sy = a.y; a.sw = yw; }
    else { const f = 1 - Math.exp(-Math.min(dt, 0.1) * 9); a.sx += (a.x - a.sx) * f; a.sy += (a.y - a.sy) * f; let dw = yw - a.sw; dw = Math.atan2(Math.sin(dw), Math.cos(dw)); a.sw += dw * f; }
    return true;
  }

  /* ---------- per frame ---------- */
  function update(dt, t, hour) {
    if (!W) return;
    const awake = 0.3 + 0.7 * (1 - U.uNight.value * 0.7);
    const pop = W.pop, want = Math.min(MAXC, Math.round(pop / 40 * awake * (W.alert && W.alert.type === 'flare' ? 0.25 : 1))), wantCars = Math.min(MAXV, Math.round(pop / 300 * awake));
    while (crowd.length < MAXC && crowd.length < want) { const a = { off: 0.4 * (rnd() < 0.5 ? 1 : -1) * 0.8, look: (rnd() * LOOKS.length) | 0, ph: rnd(), sp: 0.85 + rnd() * 0.3, dye: DRESS[(rnd() * DRESS.length) | 0], v: 0.2 + rnd() * 0.15, ok: false }; if (!spawnAt(a)) break; a.ok = true; crowd.push(a); }
    if (crowd.length > want) crowd.length = want;
    // citizens
    const counts = {}, e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(1, 1, 1), m = new T.Matrix4();
    const dist = LS.cam.get().dist; if (!near && dist < NEAR_IN) { near = true; wantModels(); } else if (near && dist > NEAR_OUT) near = false;
    const have = near ? Object.keys(models).filter((k) => models[k].mesh) : [];
    for (const k in models) if (models[k].mesh) models[k].mesh.count = 0;
    for (const id of have) counts[id] = 0;
    let fb = 0;
    for (let i = 0; i < crowd.length; i++) {
      const a = crowd[i];
      if (!stepAgent(a, dt || 0, 0.2 * a.sp)) { if (!spawnAt(a)) continue; a.nx = undefined; }
      const ax = a.sx === undefined ? a.x : a.sx, ay = a.sx === undefined ? a.y : a.sy, h = Sx.hAt(W, ax, ay); const yaw = a.sx === undefined ? Math.atan2(DIRS[a.dir][0], DIRS[a.dir][1]) : a.sw;
      e.set(0, yaw + (models.__yaw || 0), 0); q.setFromEuler(e); p.set(ax - 48, h, ay - 48); const c = have.length ? have[a.look % have.length] : null;
      if (c) {
        const mm = models[c], k = counts[c]++; const sc = c[0] === 'c' ? 0.78 : 1; s.setScalar(sc); m.compose(p, q, s); mm.mesh.setMatrixAt(k, m);
        const aa = mm.mesh.geometry.attributes.aAnim, dd = mm.mesh.geometry.attributes.aDye; aa.setXY(k, a.ph, a.sp * 0.9); const col = a.cdye || (a.cdye = new T.Color(a.dye)); dd.setXYZ(k, col.r, col.g, col.b);
      } else if (fallback) { s.setScalar(1.0); m.compose(p, q, s); fallback.setMatrixAt(fb, m); const col = a.cdye || (a.cdye = new T.Color(a.dye)); fallback.setColorAt && fallback.setColorAt(fb, col); fallback.geometry.attributes.aAnim.setXY(fb, a.ph, a.sp); fb++; }
    }
    for (const id of have) { const mm = models[id]; mm.mesh.count = counts[id]; mm.mesh.instanceMatrix.needsUpdate = true; mm.mesh.geometry.attributes.aAnim.needsUpdate = true; mm.mesh.geometry.attributes.aDye.needsUpdate = true; }
    if (fallback) { fallback.visible = !have.length; fallback.count = have.length ? 0 : fb; fallback.instanceMatrix.needsUpdate = true; fallback.geometry.attributes.aAnim.needsUpdate = true; if (fallback.instanceColor) fallback.instanceColor.needsUpdate = true; }
    // vehicles: cars, buses (they dwell at stops beside buildings) and trucks (more of them where there are farms and industry)
    { const night = U.uNight.value, tc = W.built ? (W.built[2] || 0) + (W.built[3] || 0) : 0;
      const want = { car: wantCars, bus: Math.min(VEH.bus.max, Math.round(pop / 3500)), truck: Math.min(VEH.truck.max, Math.round(tc / 9)) };
      for (const k of ['car', 'bus', 'truck']) {
        const V = VEH[k], list = V.list; if (!V.mesh) continue;
        while (list.length < want[k]) { const a = { off: V.off, col: k === 'car' ? new T.Color().setHSL(rnd(), 0.35 + rnd() * 0.3, 0.45 + rnd() * 0.15) : new T.Color(V.cols[(rnd() * V.cols.length) | 0]), ph: rnd(), wait: 0, stop: -1 }; if (!spawnAt(a, true)) break; list.push(a); }
        if (list.length > want[k]) list.length = want[k];
        let n = 0;
        for (const a of list) {
          if (a.wait > 0) a.wait -= dt || 0;
          else {
            if (!stepAgent(a, dt || 0, V.speed)) { if (!spawnAt(a)) continue; a.nx = undefined; }
            if (k === 'bus' && a.p > 0.45 && a.p < 0.55 && a.nx !== undefined) { const ti = a.ty * N + a.tx; if (a.stop !== ti) { let nb = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = a.tx + dx, yy = a.ty + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N && W.zb[yy * N + xx]) nb++; } if (nb >= 3) { a.stop = ti; a.wait = 2.5 + rnd() * 3; } } }
          }
          const ax = a.sx === undefined ? a.x : a.sx, ay = a.sx === undefined ? a.y : a.sy, h = Sx.hAt(W, ax, ay), yaw = a.sx === undefined ? Math.atan2(DIRS[a.dir][0], DIRS[a.dir][1]) : a.sw;
          e.set(0, yaw, 0); q.setFromEuler(e); p.set(ax - 48, h + 0.03, ay - 48); s.setScalar(1); m.compose(p, q, s); V.mesh.setMatrixAt(n, m); V.mesh.setColorAt(n, a.col); V.lights.setMatrixAt(n, m); n++;
        }
        V.mesh.count = n; V.mesh.instanceMatrix.needsUpdate = true; if (V.mesh.instanceColor) V.mesh.instanceColor.needsUpdate = true;
        V.lights.count = n; V.lights.instanceMatrix.needsUpdate = true; V.lights.visible = night > 0.05; V.lights.material.color.setRGB(1, 0.85, 0.6).multiplyScalar(0.5 + 5 * night);
      }
      shuttleFrame(dt || 0, t);
    }
  }
  /* the vehicle kit: each one is a few boxes with vertex colours (white body, dark glass, dark wheels), tinted per instance */
  const VEH = { car: { max: MAXV, speed: 0.85, off: 0.13, list: [], cols: [] }, bus: { max: PH ? 4 : 10, speed: 0.5, off: 0.15, list: [], cols: ['#e8dcb8', '#4a9ac0', '#d9a52b', '#c8d4cc'] }, truck: { max: PH ? 8 : 22, speed: 0.6, off: 0.14, list: [], cols: ['#c8c4b4', '#d9a52b', '#5a8aaa', '#b4aa98', '#a9503a'] } };
  let shuttle = null, shut = { ph: 'idle', t: 0, wait: 25, dir: 0 };
  function makeCars() {
    const paintG = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new T.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
    const B = (w, h, d, x, y, z, hex) => paintG(new T.BoxGeometry(w, h, d).translate(x, y, z), hex), Wh = (x, y, z, r) => paintG(new T.CylinderGeometry(r || 0.025, r || 0.025, 0.03, 8).rotateZ(Math.PI / 2).translate(x, y, z), '#1c1c1e');
    const GLASS = '#1d2a36', parts = {
      car: [B(0.15, 0.06, 0.3, 0, 0.06, 0), B(0.12, 0.05, 0.15, 0, 0.115, -0.02, '#ffffff'), B(0.125, 0.03, 0.12, 0, 0.12, -0.02, GLASS), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => Wh(sx * 0.08, 0.025, sz * 0.1)))].map((g, i) => i === 0 ? paintG(g, '#ffffff') : g),
      bus: [B(0.14, 0.1, 0.58, 0, 0.05, 0, '#ffffff'), B(0.145, 0.04, 0.5, 0, 0.1, 0, GLASS), B(0.07, 0.015, 0.22, 0, 0.152, -0.05, '#9a9e9e'), B(0.146, 0.012, 0.5, 0, 0.06, 0, '#e8e8e0'), ...[-1, 1].flatMap((sx) => [-0.2, 0.2].map((z) => Wh(sx * 0.075, 0.028, z, 0.028)))],
      truck: [B(0.125, 0.09, 0.14, 0, 0.07, 0.2, '#ffffff'), B(0.127, 0.035, 0.1, 0, 0.1, 0.205, GLASS), B(0.14, 0.12, 0.36, 0, 0.1, -0.08, '#d4d0c4'), B(0.1, 0.03, 0.54, 0, 0.03, 0.0, '#2a2a2a'), ...[-1, 1].flatMap((sx) => [0.2, -0.02, -0.2].map((z) => Wh(sx * 0.075, 0.028, z, 0.028)))],
    };
    const mat = LS.patch(new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, metalness: 0.3 }), { key: 'veh', over: false });
    const lz = { car: [0.15, 0.07], bus: [0.29, 0.07], truck: [0.28, 0.085] };
    for (const k of ['car', 'bus', 'truck']) {
      const V = VEH[k], fixed = parts[k].map((g) => { if (!g.attributes.color) paintG(g, '#ffffff'); return g; });
      V.mesh = new T.InstancedMesh(lib.mergeGeometries(fixed), mat, V.max); V.mesh.count = 0; V.mesh.castShadow = true; V.mesh.frustumCulled = false; st.scene.add(V.mesh);
      const lg = lib.mergeGeometries([new T.SphereGeometry(0.018, 6, 4).translate(-0.05, lz[k][1], lz[k][0]), new T.SphereGeometry(0.018, 6, 4).translate(0.05, lz[k][1], lz[k][0])].map((g) => g.toNonIndexed()));
      V.lights = new T.InstancedMesh(lg, new T.MeshBasicMaterial({ color: 0xffd9a0 }), V.max); V.lights.count = 0; V.lights.frustumCulled = false; V.lights.visible = false; st.scene.add(V.lights);
    }
    carMesh = VEH.car.mesh;
    // the shuttle: a blunt hull, two stub wings, a tail fin, hot nozzles
    const hull = lib.mergeGeometries([paintG(new T.CylinderGeometry(0.2, 0.32, 1.1, 10).rotateX(Math.PI / 2), '#e6e2d8'), paintG(new T.ConeGeometry(0.2, 0.5, 10).rotateX(Math.PI / 2).translate(0, 0, 0.8), '#d8d4c8'), B(1.3, 0.04, 0.45, 0, -0.05, -0.2, '#bdbab0'), B(0.04, 0.34, 0.3, 0, 0.28, -0.45, '#bdbab0'), B(0.5, 0.1, 0.1, 0, 0.15, 0.25, '#2a3642'), B(0.9, 0.025, 0.05, 0, -0.04, -0.05, '#c8372a')]);
    shuttle = new T.Mesh(hull, LS.patch(new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0.35 }), { key: 'shuttle', over: false }));
    shuttle.castShadow = true; shuttle.frustumCulled = false; shuttle.visible = false; shuttle.scale.setScalar(2.0);
    const glow = new T.Mesh(new T.ConeGeometry(0.2, 0.9, 10).rotateX(-Math.PI / 2).translate(0, 0, -1.0), new T.MeshBasicMaterial({ color: 0xffa860, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); glow.name = 'glow'; shuttle.add(glow);
    st.scene.add(shuttle);
  }
  /* the shuttle flies in from far off, comes down over the lander, hangs there a few seconds, and climbs out the other way (TUNING: every 60 to 110 seconds once 2,000 people live here) */
  function shuttleFrame(dt, t) {
    if (!shuttle || !W) return; const lander = W.st.find((q) => q.type === 'lander' && !q.gone); if (!lander) { shuttle.visible = false; return; }
    const lx = lander.cx - 48, lz = lander.cy - 48, ly = Sx.hAt(W, lander.cx, lander.cy), HOV = ly + 7.5;
    if (shut.ph === 'idle') { shuttle.visible = false; if ((W.pop || 0) > 2000 && (shut.wait -= dt) <= 0) { shut.ph = 'in'; shut.t = 0; shut.dir = rnd() * 6.283; shut.out = shut.dir + 2.2 + rnd() * 1.6; } return; }
    shut.t += dt; shuttle.visible = true; const IN = 16, HOLD = 7, OUT = 14; let x, y, z, yaw, thr = 1;
    if (shut.ph === 'in') { const k = Math.min(1, shut.t / IN), e2 = 1 - Math.pow(1 - k, 2.2), R = 150 * (1 - e2) + 2; x = lx + Math.cos(shut.dir) * R; z = lz + Math.sin(shut.dir) * R; y = HOV + 55 * Math.pow(1 - e2, 1.5); yaw = Math.atan2(lx - x, lz - z); thr = 0.4 + 0.6 * (1 - k); if (k >= 1) { shut.ph = 'hold'; shut.t = 0; shut.yaw = yaw; } }
    else if (shut.ph === 'hold') { x = lx + Math.cos(shut.dir) * 2; z = lz + Math.sin(shut.dir) * 2; y = HOV + Math.sin(t * 1.3) * 0.06; yaw = shut.yaw + Math.min(1, shut.t / 3) * 1.2; thr = 0.8; if (shut.t > HOLD) { shut.ph = 'out'; shut.t = 0; shut.yaw = yaw; } }
    else { const k = Math.min(1, shut.t / OUT), e2 = k * k, R = 2 + 160 * e2; x = lx + Math.cos(shut.out) * R; z = lz + Math.sin(shut.out) * R; y = HOV + 60 * Math.pow(k, 1.7); yaw = Math.atan2(Math.cos(shut.out), Math.sin(shut.out)); thr = 1; if (k >= 1) { shut.ph = 'idle'; shut.wait = 60 + rnd() * 50; } }
    shuttle.position.set(x, y, z); shuttle.rotation.set(shut.ph === 'hold' ? 0 : -0.12, yaw, 0, 'YXZ'); const g = shuttle.getObjectByName('glow'); if (g) { g.scale.set(1, 1, 0.5 + thr * (0.9 + 0.2 * Math.sin(t * 40))); g.material.opacity = 0.35 + 0.5 * thr; }
  }

  /* ---------- advisor portraits: head and shoulders of the same models, drawn once ---------- */
  const portraits = {};
  async function portrait(id) {
    if (portraits[id]) return portraits[id];
    return (portraits[id] = (async () => {
      await libs();
      let src = loadedSrc[id] || await loadOne(id); if (!src) return null; loadedSrc[id] = src;
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true }); r.setClearColor(0x14100e, 1);
      const sc = new T.Scene(), cam = new T.PerspectiveCamera(22, 1, 1, 400);
      const mdl = clone(src.model); sc.add(mdl);
      mdl.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const mats = Array.isArray(o.material) ? o.material : [o.material]; const out = mats.map((m) => { const kind = /head/i.test(m.name) ? 'head' : /opac|hair/i.test(m.name) ? 'opac' : 'body'; const nm = new T.MeshStandardMaterial({ map: kind === 'head' ? src.head : kind === 'opac' && src.opac ? src.head : src.body, roughness: 0.7, side: kind === 'opac' ? T.DoubleSide : T.FrontSide }); if (kind === 'opac' && src.opac) { nm.alphaMap = src.opac; nm.alphaTest = 0.4; } return nm; }); o.material = Array.isArray(o.material) ? out : out[0]; } });
      sc.add(new T.HemisphereLight(0xb8a8ff, 0x402018, 1.0)); const key = new T.DirectionalLight(0xffa070, 2.6); key.position.set(-60, 40, 90); sc.add(key); const rim = new T.DirectionalLight(0x70a0ff, 1.2); rim.position.set(80, 30, -60); sc.add(rim);
      mdl.updateMatrixWorld(true); const head = mdl.getObjectByName('Bip01_Head') || mdl; const hp = head.getWorldPosition(new T.Vector3());
      cam.position.set(hp.x, hp.y + 3, hp.z + 105); cam.lookAt(hp.x, hp.y - 1, hp.z);
      r.setSize(256, 256, false); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.render(sc, cam);
      const url = cv.toDataURL('image/jpeg', 0.85); r.dispose(); r.forceContextLoss && r.forceContextLoss(); return url;
    })());
  }

  /* ---------- start ---------- */
  const loadedSrc = {}; let ready = null;
  function libs() { return ready || (ready = Promise.all([import('three/addons/loaders/FBXLoader.js'), import('three/addons/utils/SkeletonUtils.js')]).then(([f, s]) => { FBXLoader = f.FBXLoader; clone = s.clone; })); }
  /* the real characters are fetched only when the camera comes close to the town, and baked one by one (about 1.7 MB and 3 x 100 KB of 512 px textures, once) */
  function wantModels() {
    if (wanted) return; wanted = true;
    libs().then(async () => {
      for (const id of LOOKS) {
        try { const src = loadedSrc[id] || (loadedSrc[id] = await loadOne(id, true)); if (!src) continue; const b = bake(src); if (!b) continue; models[id] = { mesh: makeMesh(src, b) }; } catch (e) { console.warn('citizen model failed', id, e); }
        await new Promise((r) => setTimeout(r, 30));
      }
    }).catch((e) => console.warn('characters unavailable', e));
  }
  function init(ctx) {
    T = ctx.T; lib = ctx.lib; st = ctx.st;
    fallback = makeFallback(); makeCars();
    const prev = LS.onFrame; LS.onFrame = (dt, t) => { if (prev) prev(dt, t); update(dt, t, LS.sun.hour); };
    const prevTown = LS.onTown; LS.onTown = (w) => { if (prevTown) prevTown(w); setTown(w); };
    LS.people = api;
  }
  function setTown(w) { W = w; crowd = []; for (const k in VEH) VEH[k].list = []; shut = { ph: 'idle', t: 0, wait: 20, dir: 0 }; }
  const api = { init, setTown, portrait, get loaded() { return Object.keys(models).length; }, get count() { return crowd.length; }, get cars() { return VEH.car.list.length; }, get buses() { return VEH.bus.list.length; }, get trucks() { return VEH.truck.list.length; }, get shuttle() { return shut.ph; }, callShuttle() { shut.ph = 'in'; shut.t = 0; shut.dir = rnd() * 6.283; shut.out = shut.dir + 3; } };
  window.People = api;
})();
