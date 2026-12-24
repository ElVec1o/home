/* The sky. Reads the state, never changes it. Sizes are map units: 1 unit = the Earth's orbit divided by two. */
(function () {
  'use strict';
  const { WORLDS, ORDER, SHIPS, FLEET } = Data;
  const V = window.Scene = { ok: false, pick: null };
  let T, st, cam, root, wave, stars, marks, S = null, turnShown = 0, sel = null, path = null, moved = false; const free = { l: 0, t: 0, r: 1, b: 1 }, bias = { x: 0, y: 0 }, shown = { x: 0, y: 0 };
  const bodies = {}, craft = {}, view = { yaw: -0.35, tilt: 0.92, dist: 27, tx: 0, tz: 0 }, goal = Object.assign({}, view);
  const calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  /* TUNING: how bright a world is that has gone quiet, and one that is dead; seconds of a ring that answers; seconds of the breath of a week and how far it runs */
  const HUSHED = 0.5, DEAD = 0.14, ANSWER = 1.1, BREATH = 1.7, FAR = 13; let past = null, breath = 9, still8 = 0, dread = 0;
  const TINT = { hush: 0x7fd9ab, loud: 0xffb350, ship: 0x8fb4ff };
  /* the patch of sky it comes from: far side of the map */
  const PATCH = V.PATCH = -1.95; V.film = null;
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  /* ---- painted surfaces: value noise baked once into small canvases ---- */
  function noise2(x, y, w, s) { const xi = Math.floor(x), yi = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), h = (a, b) => rnd(((a % w) + w) % w + b * 57.3 + s * 131); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; }
  function fbm(x, y, w, s, oct) { let n = 0, a = 0.5, k = 1; for (let i = 0; i < oct; i++) { n += a * noise2(x * k, y * k, w * k, s + i); a *= 0.5; k *= 2; } return n; }
  function paint(kind, cols, seed) {
    const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
    const mix = (t) => { t = Math.max(0, Math.min(0.999, t)) * (cols.length - 1); const i = Math.floor(t), f = t - i; return cols[i].map((v, k) => v + (cols[i + 1][k] - v) * f); };
    const pits = []; if (kind === 'rock') for (let i = 0; i < 46; i++) pits.push([rnd(seed + i) * W, 12 + rnd(seed + i + 90) * (H - 24), 2 + Math.pow(rnd(seed + i + 40), 3) * 12]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let t; const u = x / W * 8, v = y / H * 4;
      if (kind === 'gas') t = 0.5 + 0.36 * Math.sin(y / H * 34 + 2.2 * fbm(u, v * 2, 8, seed, 4)) * (0.6 + 0.4 * rnd(Math.floor(y / 6) + seed)) + 0.25 * (fbm(u * 0.5, y / H * 26, 4, seed + 5, 3) - 0.45);
      else { t = fbm(u, v, 8, seed, 6) * 1.05; for (const p of pits) { const dx = Math.min(Math.abs(x - p[0]), W - Math.abs(x - p[0])), d = Math.hypot(dx * Math.sin(Math.PI * y / H), y - p[1]) / p[2]; if (d < 1.25) t += d < 0.85 ? -0.13 : 0.13 * (1.25 - d) / 0.4; } }
      const q = mix(t), i = (y * W + x) * 4; im.data[i] = q[0]; im.data[i + 1] = q[1]; im.data[i + 2] = q[2]; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping; tex.anisotropy = 4; return tex;
  }
  function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); }

  /* lit by the Sun in the middle, soft edge between day and night, thin air */
  function ball(r, tex, air) {
    const m = new T.ShaderMaterial({ uniforms: { map: { value: tex }, air: { value: new T.Color(...(air || [0, 0, 0])) }, dim: { value: 1 }, spin: { value: 0 } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vP; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 air; uniform float dim,spin; varying vec2 vU; varying vec3 vN,vP; void main(){ vec3 n=normalize(vN), l=normalize(-vP+vec3(0.0,0.6,0.0)), e=normalize(cameraPosition-vP); float d=dot(n,l), day=smoothstep(-0.12,0.85,d); vec3 c=texture2D(map,vec2(fract(vU.x+spin),vU.y)).rgb; float rim=pow(max(1.0-max(dot(n,e),0.0),0.0),3.0); gl_FragColor=vec4((c*(day*1.9+0.17)+air*rim*(day*0.9+0.08))*dim,1.0); }' });
    return new T.Mesh(new T.SphereGeometry(r, 48, 32), m);
  }

  const LOOK = {
    earth:    { r: 0.32, air: [0.35, 0.6, 1.0] },
    moon:     { r: 0.125, kind: 'rock', cols: [[62, 62, 66], [120, 119, 120], [176, 174, 170], [214, 212, 208]], off: 0.78, turn: 0.35 },
    mars:     { r: 0.23, kind: 'rock', cols: [[78, 36, 24], [150, 74, 44], [196, 112, 70], [226, 168, 124]], air: [0.5, 0.25, 0.14] },
    ceres:    { r: 0.14, kind: 'rock', cols: [[50, 48, 46], [104, 100, 96], [150, 146, 140], [205, 204, 198]] },
    callisto: { r: 0.14, kind: 'rock', cols: [[44, 38, 34], [92, 82, 74], [136, 124, 112], [214, 206, 194]], off: 1.25, turn: 2.6, parent: { r: 0.72, cols: [[122, 78, 50], [204, 160, 116], [236, 214, 180], [178, 110, 70], [244, 230, 206]] } },
    titan:    { r: 0.15, kind: 'rock', cols: [[150, 92, 30], [204, 140, 54], [226, 170, 84], [236, 190, 110]], air: [0.8, 0.5, 0.16], off: 1.6, turn: 0.75, parent: { r: 0.58, ring: true, cols: [[176, 146, 100], [222, 198, 150], [240, 224, 184], [206, 176, 126]] } },
    oberon:   { r: 0.11, kind: 'rock', cols: [[66, 58, 56], [116, 106, 102], [152, 142, 138], [198, 190, 186]], off: 0.9, turn: 3.6, parent: { r: 0.4, cols: [[116, 186, 190], [146, 208, 208], [170, 224, 222]], air: [0.4, 0.8, 0.8] } },
    triton:   { r: 0.115, kind: 'rock', cols: [[136, 116, 112], [186, 166, 160], [214, 200, 196], [236, 230, 228]], off: 0.9, turn: 0.2, parent: { r: 0.39, cols: [[28, 56, 140], [46, 88, 190], [78, 128, 220], [120, 168, 236]], air: [0.2, 0.4, 0.9] } }
  };

  /* the ten stand inside the picture; the film looks along them from close by and has them further out */
  const ROW = { far: 11.6, step: 0.76, size: 0.72 };      /* TUNING: map units */
  let rowOf = null; function row(film) { if (rowOf === film) return; rowOf = film; marks.forEach(([s, d], i) => { const r = film ? 21 - i * 1.75 : ROW.far - i * ROW.step; s.position.set(Math.cos(PATCH) * r, 0, Math.sin(PATCH) * r); d.position.copy(s.position); s.userData.size = film ? 0.95 - i * 0.04 : ROW.size - i * 0.02; s.scale.setScalar(s.userData.size); }); }

  function build() {
    root = new T.Group(); st.scene.add(root);
    const gt = glowTex(), glow = (col, s, op) => { const p = new T.Sprite(new T.SpriteMaterial({ map: gt, color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false })); p.scale.setScalar(s); return p; };
    /* the Sun */
    root.add(new T.Mesh(new T.SphereGeometry(0.34, 48, 32), new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.7, 1.7) })), glow(0xffd9a0, 3.4, 0.75), glow(0xff9d4a, 8, 0.16));
    /* orbits: ink lines, brighter near the world that runs on them */
    for (const id of ORDER) {
      if (id === 'moon') continue; const n = 256, r = WORLDS[id].r, p = new Float32Array((n + 1) * 3); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p[i * 3] = Math.cos(a) * r; p[i * 3 + 2] = -Math.sin(a) * r; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
      root.add(new T.Line(g, new T.LineBasicMaterial({ color: 0x5d7488, transparent: true, opacity: 0.42, depthWrite: false })));
    }
    /* the belt */
    { const n = 1500, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd(i) * 6.283, r = 4 + (rnd(i + 5000) - 0.5) * (0.5 + rnd(i + 900) * 0.7); p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = (rnd(i + 7000) - 0.5) * 0.18; p[i * 3 + 2] = Math.sin(a) * r; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); root.add(new T.Points(g, new T.PointsMaterial({ color: 0x9c9488, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }))); }
    /* worlds */
    ORDER.forEach((id, i) => {
      const L = LOOK[id], b = bodies[id] = { g: new T.Group(), w: new T.Vector3() };
      const tex = id === 'earth' ? new T.TextureLoader().load('assets/earth.jpg?v=0.1', (t) => { t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; }, undefined, () => { console.warn('the Earth picture did not arrive: painted instead'); b.ball.material.uniforms.map.value = paint('rock', [[10, 40, 90], [20, 70, 130], [60, 110, 70], [180, 180, 170]], 3); }) : paint(L.kind, L.cols, i * 19 + 3);
      b.ball = ball(L.r, tex, L.air); b.ball.rotation.z = 0.35;
      b.lamp = glow(0xffc46a, L.r * 5.5, 0); b.g.add(b.ball, b.lamp);
      if (L.parent) { b.par = ball(L.parent.r, paint('gas', L.parent.cols, i * 7 + 1), L.parent.air || [0.35, 0.28, 0.18]); b.par.rotation.z = 0.3; root.add(b.par);
        if (L.parent.ring) { const rg = new T.RingGeometry(0.74, 1.32, 128, 1), m = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying float r; void main(){ r=length(position.xy); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying float r; void main(){ float t=(r-0.74)/0.58; float a=0.5+0.16*sin(t*17.0+1.0)+0.1*sin(t*41.0); a*=smoothstep(0.0,0.08,t)*smoothstep(1.0,0.93,t); a*=1.0-0.85*smoothstep(0.03,0.0,abs(t-0.66)); gl_FragColor=vec4(vec3(0.86,0.76,0.58)*0.8,a); }' }); const q = new T.Mesh(rg, m); q.rotation.x = -Math.PI / 2 + 0.32; q.rotation.y = 0.2; b.par.add(q); q.rotation.z = 0; } }
      b.ring = new T.Mesh(new T.RingGeometry(0.96, 1, 64), new T.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false })); b.ring.rotation.x = -Math.PI / 2; b.g.add(b.ring);
      b.echo = new T.Mesh(new T.RingGeometry(0.94, 1, 64), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false })); b.echo.rotation.x = -Math.PI / 2; b.echo.visible = false; b.g.add(b.echo);
      root.add(b.g);
    });
    /* all noise is one sheet of light in the plane of the orbits: rings that run outward from everything that is loud */
    { const src = []; for (let i = 0; i < 12; i++) src.push(new T.Vector4(0, 0, 0, 0));
      wave = new T.Mesh(new T.PlaneGeometry(64, 64), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { src: { value: src }, t: { value: 0 }, fog: { value: 1 }, go: { value: new T.Vector3(0, 0, 0) }, away: { value: new T.Vector2(Math.cos(PATCH), Math.sin(PATCH)) } },
        vertexShader: 'varying vec2 p; void main(){ vec4 w=modelMatrix*vec4(position,1.0); p=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform vec4 src[12]; uniform float t,fog; uniform vec3 go; uniform vec2 away; varying vec2 p;
void main(){ vec3 c=vec3(0.0);
 for(int i=0;i<12;i++){ vec4 s=src[i]; if(s.z<=0.001) continue; vec2 q=p-s.xy; float d=length(q), reach=0.32+s.z*0.085, gap=0.42;
  float x=d/gap-t*0.42-float(i)*0.37, w=fwidth(d/gap)+0.0001, g=abs(fract(x)-0.5)*2.0, thin=0.075; float ring=smoothstep(1.0-thin-w*2.0,1.0-thin*0.3,g)*min(1.0,thin*1.6/w);
  float f=exp(-d/reach)*smoothstep(0.1,0.42,d); c+=mix(vec3(1.0,0.68,0.3),vec3(1.0,0.42,0.3),s.w*0.6)*ring*f*(0.45+s.z*0.06); c+=vec3(0.9,0.45,0.16)*exp(-d/reach*2.2)*0.035*min(s.z,8.0)*0.6*fog;
  if(s.w>0.5){ float al=dot(q,away), ac=abs(dot(q,vec2(-away.y,away.x))), wide=0.045+al*0.035; float shaft=exp(-ac*ac/(wide*wide))*smoothstep(0.05,0.5,al)*exp(-al*0.09); float pulse=0.8+0.2*sin(al*1.6-t*2.4+float(i)); c+=vec3(1.0,0.2,0.16)*shaft*pulse*0.42; } }
 if(go.y>0.0){ float d=(length(p)-go.x)/0.14; c+=mix(vec3(0.3,0.8,0.6),vec3(1.0,0.6,0.25),go.z)*go.y*exp(-d*d)*0.42; }
 gl_FragColor=vec4(c,1.0); }` })); wave.rotation.x = -Math.PI / 2; wave.position.y = -0.02; root.add(wave); }
    /* stars; those in the patch go out one after the other as it comes to be sure of us */
    { const n = 7000, p = new Float32Array(n * 3), k = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { let a = rnd(i + 1) * 6.283, y = rnd(i + 20000) * 2 - 1; const inPatch = i < 1100; if (inPatch) { a = PATCH + (rnd(i + 3) - 0.5) * 0.9 * (0.3 + rnd(i + 8)); y = -0.02 + (rnd(i + 20) - 0.5) * 0.62; }
        const q = Math.sqrt(1 - y * y), R = 300; p[i * 3] = Math.cos(a) * q * R; p[i * 3 + 1] = y * R; p[i * 3 + 2] = Math.sin(a) * q * R;
        k[i * 3] = 1.5 + Math.pow(rnd(i + 77), 8) * 4.2; k[i * 3 + 1] = rnd(i + 99); k[i * 3 + 2] = inPatch ? 0.08 + rnd(i + 60) * 0.92 : 9; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 3));
      stars = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { fix: { value: 0 }, t: { value: 0 }, px: { value: 1 }, clear: { value: 0 } },
        vertexShader: 'attribute vec3 k; uniform float fix,t,px,clear; varying float a; varying vec3 c; void main(){ float on=1.0-smoothstep(k.z-0.02,k.z+0.02,fix); float near=1.0-smoothstep(0.0,0.06,abs(k.z-fix-0.03)); float beat=step(0.5,sin(t*2.2+k.y*2.0)); on*=mix(1.0,0.35+0.65*beat,near); float b=0.45+0.75*k.y; a=on*max(b,min(b*(1.0+0.9*clear),0.8)); c=mix(vec3(1.0,0.84,0.68),vec3(0.72,0.84,1.0),k.y); gl_PointSize=k.x*px*(1.0+0.25*clear); vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.0); gl_Position=q; }',
        fragmentShader: 'varying float a; varying vec3 c; void main(){ float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(c*a*smoothstep(1.0,0.2,d),1.0); }' })); stars.frustumCulled = false; root.add(stars); }
    /* the line of bent stars: ten red pencil circles from the patch towards us */
    marks = []; { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#ff6a70'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 70; i++) { const a = i / 70 * 6.7 - 0.6, r = 50 + 4 * Math.sin(a * 2.1) + i * 0.05; g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.94); } g.stroke(); const tex = new T.CanvasTexture(c);
      for (let i = 0; i < 10; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false })); root.add(s); const d = glow(0xffffff, 0.3, 0); root.add(d); marks.push([s, d]); } row(false); }
    /* ships */
    for (const h of FLEET) {
      const g = new T.Group(), hull = new T.Mesh(new T.ConeGeometry(0.048, 0.23, 8), new T.MeshBasicMaterial({ color: 0xe8eef2 })); hull.rotation.x = Math.PI / 2; g.add(hull); const fl = glow(0x9fd0ff, 0.5, 0); fl.position.z = -0.12; g.add(fl); root.add(g);
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(new Float32Array(66 * 3), 3)); const ln = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.75, depthWrite: false })); ln.frustumCulled = false; root.add(ln); craft[h] = { g, fl, ln, p: new T.Vector3() };
    }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(66 * 3), 3)); path = new T.LineSegments(pg, new T.LineBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false })); path.frustumCulled = false; path.visible = false; root.add(path);
  }

  /* where a world is drawn: the rules give the parent's place on the map; small worlds stand beside the big one */
  function place(id, turn, out) {
    const p = Rules.pos(id, turn), L = LOOK[id]; out.set(p.x, 0, -p.y);
    if (L.off) { const a = L.turn; out.x += Math.cos(a) * L.off; out.z -= Math.sin(a) * L.off; }
    return out;
  }
  const A = { x: 0 }; let va, vb;
  function dashes(line, a, b) { const p = line.geometry.attributes.position, lift = a.distanceTo(b) * 0.06; for (let i = 0; i < 66; i++) { const f = (i + (i % 2 ? 0.15 : 0)) / 65; p.setXYZ(i, a.x + (b.x - a.x) * f, Math.sin(f * Math.PI) * lift, a.z + (b.z - a.z) * f); } p.needsUpdate = true; }

  function frame(dt, t) {
    if (!S) return;
    const Q = V.film ? V.film(dt) : null, still = !Q && calm.matches; if (Q) t = Q.t;
    /* the map slides from week to week */
    turnShown += (S.turn - turnShown) * (still ? 1 : 1 - Math.exp(-dt * 5)); if (Math.abs(S.turn - turnShown) < 0.002) turnShown = S.turn;
    const e = still ? 1 : 1 - Math.exp(-dt * 7); for (const k in view) view[k] += (goal[k] - view[k]) * e;
    const src = wave.material.uniforms.src.value; row(!!Q);
    { const won = S.over && S.over.won, hold = Q ? 0 : won ? 1 : S.over ? 0 : Math.min(1, S.quiet / Rules.holdNeed(S)), c = still ? 1 : 1 - Math.exp(-dt * 1.4); still8 += (hold - still8) * (Q ? 1 : c);
      const f = S.fix / 100, want = Q || won ? 0 : S.over ? 1 : Math.max(0, Math.min(1, (f - 0.45) / 0.55)) * (1 - 0.6 * still8); dread += (want - dread) * (Q ? 1 : c); st.grade.uniforms.uAlarm.value = dread * (still ? 0.7 : 0.7 + 0.18 * Math.sin(t * 1.7)); }
    breath += dt; { const k = breath / BREATH, on = !Q && !still && k < 1; wave.material.uniforms.go.value.set(FAR * (1 - (1 - k) * (1 - k)), on ? 1 - k : 0, wave.userData.over || 0); }
    ORDER.forEach((id, i) => {
      const b = bodies[id], n = Rules.worldNoise(S, id), o = S.worlds[id]; place(id, turnShown, b.w); b.g.position.copy(b.w);
      b.ball.material.uniforms.spin.value = still ? 0 : t * 0.006 * (1 + i % 3); if (b.par) { const p = Rules.pos(id, turnShown); b.par.position.set(p.x, 0, -p.y); b.par.material.uniforms.spin.value = still ? 0 : t * 0.009; }
      b.n = Q ? Q.n[id] : (b.n === undefined ? n : b.n + (n - b.n) * Math.min(1, dt * 2.5)); src[i].set(b.w.x, b.w.z, b.n, (Q ? Q.beams && o.beam : o.beam && !(S.over && S.over.won)) ? 1 : 0); b.lamp.material.opacity = Math.min(0.5, b.n * 0.035) * (Q ? Q.fog : 1);
      const lit = Q ? 1 : o.lost ? DEAD : HUSHED + (1 - HUSHED) * Math.min(1, b.n); b.ball.material.uniforms.dim.value = lit;
      if (b.echo.visible || b.say) { if (b.say) { b.echo.material.color.set(TINT[b.say]); b.back = b.say === 'hush'; b.at = 0; b.say = null; } b.at += dt / ANSWER; const k = Math.min(1, b.at), f = b.back ? (1 - k) * (1 - k) : 1 - (1 - k) * (1 - k); b.echo.visible = !Q && !still && k < 1; b.echo.scale.setScalar(LOOK[id].r * 1.4 + f * 1.15); b.echo.material.opacity = 0.9 * (b.back ? Math.min(1, k * 4) * (1 - k * k * k) : 1 - k); }
      b.ring.material.opacity = sel === id ? 0.95 : 0; b.ring.scale.setScalar(LOOK[id].r * (2 + (still ? 0 : 0.12 * Math.sin(t * 2.4))));
    });
    FLEET.forEach((h, i) => {
      const x = S.ships[h], c = craft[h], live = !!x.to; c.g.visible = !Q;
      if (live) { place(x.from, x.sent, va); place(x.to, x.sent + x.total, vb); const f = Math.max(0, Math.min(1, (turnShown - x.sent) / x.total)); c.p.lerpVectors(va, vb, 0.04 + f * 0.94); c.p.y = Math.sin(f * Math.PI) * va.distanceTo(vb) * 0.06; c.g.position.copy(c.p); c.g.lookAt(vb); dashes(c.ln, c.p, vb); }
      else { place(x.at, turnShown, c.p); const a = i * 1.57 + 0.6, r = LOOK[x.at].r + 0.17; c.p.x += Math.cos(a) * r; c.p.z += Math.sin(a) * r; c.p.y = 0.06; c.g.position.copy(c.p); c.g.rotation.set(0, a, 0); }
      c.ln.visible = live; const loud = live && x.mode === 'torch'; c.fl.material.opacity = loud ? 0.95 : live ? 0.12 : 0; c.ln.material.color.set(loud ? 0xffb35c : 0x8fb4ff); src[8 + i].set(c.p.x, c.p.z, loud ? Data.C.TORCH : 0, 0);
    });
    wave.material.uniforms.t.value = still ? 0 : t; wave.material.uniforms.fog.value = Q ? Q.fog : 1; const F = Q ? Q.fix : S.over && S.over.won ? 0 : S.fix / 100; stars.material.uniforms.clear.value = still8; stars.material.uniforms.fix.value = Q ? F : stars.material.uniforms.fix.value + (F - stars.material.uniforms.fix.value) * (still ? 1 : Math.min(1, dt * (S.over ? 0.9 : 2))); stars.material.uniforms.t.value = still ? 0 : t; stars.material.uniforms.px.value = st.renderer.getPixelRatio() * Math.max(1, st.h / 760);
    const f = stars.material.uniforms.fix.value * 10; marks.forEach(([s, d], i) => { const on = Math.max(0, Math.min(1, f - i)), next = Math.max(0, 1 - Math.abs(f - i) * 1.2); s.material.opacity = on * 0.95 * (1 - 0.45 * still8); if (!Q) s.scale.setScalar(s.userData.size * (1 + 0.7 * (1 - on))); d.material.opacity = (1 - on) * (0.3 + 0.35 * next * (still ? 1 : 0.5 + 0.5 * Math.sin(t * 3))); });
    if (V.route) { const q = V.route; place(q.from, S.turn, va); place(q.to, S.turn + q.n, vb); dashes(path, va, vb); path.material.color.set(q.mode === 'torch' ? 0xffb35c : 0xffd84a); path.visible = true; } else path.visible = false;
    const cy = Math.sin(view.tilt) * view.dist, cr = Math.cos(view.tilt) * view.dist; cam.position.set(view.tx + Math.sin(view.yaw) * cr, cy, view.tz + Math.cos(view.yaw) * cr); cam.lookAt(view.tx, 0, view.tz); if (Q) { cam.position.set(Q.cam[0], Q.cam[1], Q.cam[2]); cam.lookAt(Q.at[0], Q.at[1], Q.at[2]); }
    { const f = Q ? [0, 0] : [st.w / 2 - (free.l + free.r) / 2 + bias.x, st.h / 2 - (free.t + free.b) / 2 + bias.y]; shown.x += (f[0] - shown.x) * e; shown.y += (f[1] - shown.y) * e; } cam.setViewOffset(st.w, st.h, shown.x, shown.y, st.w, st.h); cam.updateMatrixWorld();
    if (V.onLabels) V.onLabels(still ? 9 : dt);
  }
  /* place on the glass, in page pixels */
  V.where = function (id) { const b = bodies[id]; if (!b) return null; va.copy(b.w).project(cam); vb.copy(b.w); const d = vb.distanceTo(cam.position), px = LOOK[id].r / d * st.h / (2 * Math.tan(cam.fov * Math.PI / 360)); const o = { x: (va.x * 0.5 + 0.5) * st.w, y: (-va.y * 0.5 + 0.5) * st.h, r: px, front: va.z < 1 }; if (b.par) { va.copy(b.par.position).project(cam); o.big = { x: (va.x * 0.5 + 0.5) * st.w, y: (-va.y * 0.5 + 0.5) * st.h, r: px * LOOK[id].parent.r / LOOK[id].r }; } return o; };
  V.whereShip = function (h) { va.copy(craft[h].p).project(cam); return { x: (va.x * 0.5 + 0.5) * st.w, y: (-va.y * 0.5 + 0.5) * st.h }; };
  V.set = function (state) { if (!S || state.turn < S.turn || Math.abs(state.turn - turnShown) > 3) turnShown = state.turn; S = state; answer(); };
  /* what has changed since the last look is answered on the map: a world that went quiet draws a ring in, one that got louder sends one out,
     a ship that has come in sends a blue one, and a week that passed runs over the whole map like a breath */
  function answer() {
    const now = { run: S.seed + S.level, turn: S.turn, n: {}, to: {} }; for (const w of ORDER) now.n[w] = Rules.worldNoise(S, w); for (const h of FLEET) now.to[h] = S.ships[h].to;
    const a = past; past = now; if (!a || a.run !== now.run || !wave || now.turn < a.turn || now.turn > a.turn + 1) return;
    for (const w of ORDER) if (now.n[w] !== a.n[w]) bodies[w].say = now.n[w] === 0 ? 'hush' : now.n[w] > a.n[w] ? 'loud' : null;
    for (const h of FLEET) if (a.to[h] && !now.to[h]) bodies[S.ships[h].at].say = 'ship';
    if (now.turn > a.turn) { breath = 0; wave.userData.over = Rules.loud(S).total > Rules.forecast(S).line ? 1 : 0; }
  }
  V.select = function (id) { sel = id; };
  /* the part of the glass that no paper covers, in page pixels. The camera follows it until the player takes the camera */
  V.free = function (l, t, r, b) { if (free.l === l && free.t === t && free.r === r && free.b === b) return; Object.assign(free, { l, t, r, b }); if (!moved && st) V.fit(); };
  /* everything that must be whole, wherever the year takes it: [x, z, radius] */
  let whole = null; const PAD = { x: 12, y: 24 };      /* TUNING: px of air round the map, times the size of the letters; a name needs the height */
  function must() {
    if (whole) return whole; whole = []; const q = new T.Vector3();
    for (const id of ORDER) for (let t = 0; t <= 52; t += 6.5) { place(id, t, q); whole.push([q.x, q.z, LOOK[id].r]); const L = LOOK[id].parent; if (L) { const p = Rules.pos(id, t); whole.push([p.x, -p.y, L.ring ? 1.32 : L.r]); } }
    { const a = Math.cos(PATCH), b = Math.sin(PATCH), r = ROW.far; whole.push([a * r, b * r, ROW.size / 2]); } return whole;
  }
  /* the box round it all as seen from a distance, in pixels from the middle of the picture */
  function box(o) {
    const st2 = Math.sin(o.tilt), ct = Math.cos(o.tilt), sy = Math.sin(o.yaw), cy = Math.cos(o.yaw), f = st.h / (2 * Math.tan(cam.fov * Math.PI / 360)), B = [1e9, 1e9, -1e9, -1e9];
    for (const [x, z, r] of must()) { const side = x * cy - z * sy, away = -(x * sy + z * cy), d = o.dist + away * ct, k = f / d, X = side * k, Y = -away * st2 * k, R = r * k; B[0] = Math.min(B[0], X - R); B[1] = Math.min(B[1], Y - R); B[2] = Math.max(B[2], X + R); B[3] = Math.max(B[3], Y + R); }
    return B;
  }
  V.fit = function () {
    moved = false; const o = { yaw: -0.35, tilt: 0.92, tx: 0, tz: 0 }; if (!st) { Object.assign(goal, o); return; }
    const u = Math.max(1, Math.min(3, st.w * 0.00078, st.h * 0.0014)), w = Math.max(60, free.r - free.l - PAD.x * 2 * u), h = Math.max(60, free.b - free.t - PAD.y * 2 * u); let a = 14, b = 90;
    for (let i = 0; i < 22; i++) { o.dist = (a + b) / 2; const B = box(o); if (B[2] - B[0] > w || B[3] - B[1] > h) a = o.dist; else b = o.dist; }
    o.dist = b; const B = box(o); bias.x = (B[0] + B[2]) / 2; bias.y = (B[1] + B[3]) / 2; Object.assign(goal, o);
  };
  V.home = () => { const r = Math.cos(goal.tilt) * goal.dist; return [Math.sin(goal.yaw) * r, Math.sin(goal.tilt) * goal.dist, Math.cos(goal.yaw) * r]; };
  V.turnBy = function (dx, dy) { moved = true; goal.yaw -= dx * 0.005; goal.tilt = Math.max(0.32, Math.min(1.5, goal.tilt + dy * 0.004)); view.yaw = goal.yaw; view.tilt = goal.tilt; };
  V.panBy = function (dx, dy) { moved = true; const k = goal.dist * 0.0011, c = Math.cos(goal.yaw), s = Math.sin(goal.yaw); goal.tx = Math.max(-12, Math.min(12, goal.tx - (dx * c + dy * s) * k)); goal.tz = Math.max(-12, Math.min(12, goal.tz - (-dx * s + dy * c) * k)); };
  V.zoom = function (f) { moved = true; goal.dist = Math.max(4.5, Math.min(Math.max(48, goal.dist), goal.dist * f)); };
  V.start = async function (canvas) {
    await Gfx.ready(); T = Gfx.T; va = new T.Vector3(); vb = new T.Vector3();
    st = V.stage = Gfx.stage(canvas, { fov: 36, exposure: 1.15, thresh: 0.95, bloom: 0.55 }); cam = st.camera; cam.near = 0.1; cam.far = 700; build(); Object.assign(free, { r: st.w, b: st.h }); st.onFrame(frame); V.ok = true; V.fit(); Object.assign(view, goal); st.start();
  };
})();
