/* PROXIMA I: EXODUS. The orbital yard: the Ark of the intro film (window.ArkModel, intro/ark.js, read only) built module by module on its truss above a lit Earth.
   A module you have not lifted is a blue wireframe ghost; lifted and waiting is the real part with a welding light and a crane; built is the finished part; tested adds a green lamp.
   Real light: one sun with a shadow map (the ship shades itself and the crane), earthshine from below, no glow tricks. Reads state only. */
(function (root) {
  'use strict';
  const D = root.ExodusData, R = root.ExodusRules;
  const Y = { ready: false, scene: null, camera: null, key: '', anims: [], t: 0, ang: 0.7, elev: 0.26, dist: 21, mods: null };
  let T, lib, ark, model, earth, clouds, ghostMat, shuttleProto, shuttles = [], weld, craneG, sun, cranes = [];
  const ORDER = ['yardcore', 'reactor', 'hull', 'spin', 'farms', 'embryo', 'archive', 'shield', 'drive'];
  const SCALE = 1.35;                                              // TUNING: the 10.9 unit model becomes about 15 units long on screen

  Y.init = function (library, dayImg, nightImg) {
    lib = library; T = lib.T; const sc = Y.scene = new T.Scene();
    Y.camera = new T.PerspectiveCamera(34, 1, 0.1, 600);
    // the planet: lit by the same sun, so the terminator is real; night lights and cloud shell
    const dayT = new T.CanvasTexture(dayImg); dayT.colorSpace = T.SRGBColorSpace; dayT.anisotropy = 8;
    earth = new T.Group(); earth.position.set(0, -67.5, -30); earth.rotation.order = 'YXZ'; earth.rotation.x = 0.92; earth.rotation.y = -0.35; sc.add(earth);      // P3-06: lower in the frame, tipped so continents (not the white polar cap) face the yard
    const ground = new T.Mesh(new T.SphereGeometry(60, 128, 96), new T.MeshStandardMaterial({ map: dayT, roughness: 0.95, color: 0xa4a8b0 })); earth.add(ground);
    if (nightImg) { const nt = new T.CanvasTexture(nightImg); nt.colorSpace = T.SRGBColorSpace;
      earth.add(new T.Mesh(new T.SphereGeometry(60.05, 96, 64), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { map: { value: nt }, sun: { value: new T.Vector3(26, 24, 18).normalize() } },
        vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 sun; varying vec2 vUv; varying vec3 vN; void main(){ float k=smoothstep(0.08,-0.22,dot(normalize(vN),sun)); vec3 c=texture2D(map,vUv).rgb; float l=max(max(c.r,c.g),c.b); gl_FragColor=vec4(c*vec3(1.35,1.05,0.7)*k*smoothstep(0.08,0.5,l)*1.5,1.); }' }))); }
    const ct = root.Globe && root.Globe.cloudTex;
    if (ct) { clouds = new T.Mesh(new T.SphereGeometry(60.7, 96, 64), new T.MeshStandardMaterial({ map: ct, alphaMap: ct, transparent: true, depthWrite: false, roughness: 1, color: 0xf2f2f4 })); earth.add(clouds); }
    earth.add(new T.Mesh(new T.SphereGeometry(63.2, 96, 64), new T.ShaderMaterial({ transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending, uniforms: { sun: { value: new T.Vector3(26, 24, 18).normalize() } },
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 sun; varying vec3 vN; varying vec3 vP; void main(){ vec3 v=normalize(cameraPosition-vP); float f=pow(max(0.,dot(-vN,v)),2.4); float lit=0.2+0.8*smoothstep(-0.25,0.35,dot(normalize(vP-vec3(0.,-67.5,-30.)),sun)); gl_FragColor=vec4(vec3(0.28,0.5,0.95)*f*lit*1.1,f*lit); }' })));
    earth.add(new T.Mesh(new T.SphereGeometry(60.9, 96, 64), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { sun: { value: new T.Vector3(26, 24, 18).normalize() } },      // a thin bright limb on the sunlit side (P3-06)
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 sun; varying vec3 vN; varying vec3 vP; void main(){ vec3 v=normalize(cameraPosition-vP); float f=pow(1.-max(0.,dot(vN,v)),4.0); float lit=smoothstep(-0.1,0.5,dot(vN,sun)); gl_FragColor=vec4(vec3(0.42,0.68,1.)*f*lit*1.6,1.); }' })));
    // stars
    const n = 3200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - u * u); pos.set([q * Math.cos(a) * 300, Math.abs(u) * 300 * 0.85 - 20, q * Math.sin(a) * 300 - 60], i * 3); const b = Math.pow(r(), 2.2) * 0.9 + 0.12, tint = r(); col.set([b * (0.85 + 0.15 * tint), b * 0.95, b * (1 - 0.18 * tint)], i * 3); }      // many faint stars and a few bright, slightly tinted
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('color', new T.BufferAttribute(col, 3)); sc.add(new T.Points(sg, new T.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false })));
    // light: one sun with a shadow map over the ship, earthshine from below, a very low blue ambient
    const phone = !!(root.Mobile && root.Mobile.phone);
    sun = new T.DirectionalLight(0xfff1de, 3.7); sun.position.set(26, 24, 18); sun.castShadow = !phone; sun.shadow.mapSize.setScalar(phone ? 512 : 2048);
    const sh = sun.shadow.camera; sh.left = sh.bottom = -10; sh.right = sh.top = 10; sh.near = 5; sh.far = 90; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sc.add(sun);
    const fill = new T.DirectionalLight(0x6f98ff, 0.6); fill.position.set(-14, -22, 10); fill.intensity = 1.0; sc.add(fill); sc.add(new T.AmbientLight(0x3a4a6c, 1.5));
    // the ship
    ark = new T.Group(); ark.position.set(0, 1.2, 0); ark.scale.setScalar(SCALE); sc.add(ark);
    ghostMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { time: { value: 0 } },      // P3-06: a hologram: fresnel rim, slow scanlines, a faint body
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float time; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2); float sc=0.5+0.5*sin(vW.y*38.-time*1.6); float sc2=smoothstep(0.55,1.,sc); float a=0.07+0.55*f+0.10*sc2; vec3 c=mix(vec3(0.25,0.55,1.),vec3(0.7,0.92,1.),f)+vec3(0.15,0.2,0.2)*sc2; gl_FragColor=vec4(c*a*1.5,a); }' });
    ghostMat.isGhost = true;
    buildShip();
    shuttleProto = makeShuttle();
    Y.ready = true;
  };

  /* ---- the Ark: the film's model, taken apart into the nine modules by where each piece sits ---- */
  function modOf(o, ringObj) {
    if (o === ringObj) return 'spin';
    const p = o.position, x = Math.abs(p.x), z = p.z;
    if (x > 0.8) return 'reactor';                                   // radiator wings, their struts and cross bar
    if (z < -4.0) return 'shield';                                   // boom and ablative cone
    if (z < -2.5) return 'hull';                                     // lead module, its lettering and running lights
    if (z < -1.5) return 'embryo';
    if (z < -0.5) return 'archive';
    if (z < 1.2) return 'yardcore';                                  // the lattice spine
    if (z < 2.1) return 'farms';                                     // foil tanks
    if (z < 3.8) return 'reactor';                                   // radiators, reactor drum, shadow shield disc
    return 'drive';
  }
  function buildShip() {
    model = root.ArkModel.build(lib); Y.model = model; const g = model.group; ark.add(g);
    Y.mods = {}; for (const id of ORDER) Y.mods[id] = { real: [], ghost: [] };
    for (const o of g.children.slice()) {
      if (o.isPointLight || (o.material && o.material.isShaderMaterial)) continue;                   // exhaust cone and its core stay with the burn (hidden)
      const id = modOf(o, model.ring); const gh = o.clone(true);
      gh.traverse((q) => { if (q.isMesh) { q.material = ghostMat; q.castShadow = q.receiveShadow = false; } });
      gh.visible = false; g.add(gh); Y.mods[id].real.push(o); Y.mods[id].ghost.push(gh);
    }
    for (const o of g.children) if (o.geometry && o.material && o.material.isShaderMaterial) o.visible = false;
    // a crane and work lights, shown where parts are being assembled
    craneG = []; for (let i = 0; i < 2; i++) {
      const c = new T.Group(), m = new T.MeshStandardMaterial({ color: 0xd9a52b, roughness: 0.55, metalness: 0.3 });
      const mast = new T.Mesh(new T.BoxGeometry(0.08, 1.6, 0.08), m), arm = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 1.8), m), lamp = new T.Mesh(new T.SphereGeometry(0.05, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.45, 0.1).multiplyScalar(3) }));
      mast.position.y = 0.8; arm.position.set(0, 1.6, 0.8); lamp.position.set(0, 1.62, 1.7); mast.castShadow = arm.castShadow = true; c.add(mast, arm, lamp); c.visible = false; g.add(c); craneG.push(c);
    }
    weld = new T.PointLight(0xffa860, 0, 6, 2); g.add(weld);
  }
  const place = (m) => { m.real.forEach((o, i) => { m.ghost[i].position.copy(o.position); m.ghost[i].quaternion.copy(o.quaternion); m.ghost[i].scale.copy(o.scale); }); };

  /* ---- a shuttle: cream orbiter on an orange tank with two white boosters, lathe-turned, with a real light under it ---- */
  function makeShuttle() {
    const g = new T.Group(), body = new T.MeshStandardMaterial({ color: 0xe4e0d2, roughness: 0.5, metalness: 0.15 }), tank = new T.MeshStandardMaterial({ color: 0xc8672a, roughness: 0.85, metalness: 0.05 }), dark = new T.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.7 });
    const lat = (pts, mt) => { const q = new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), 20); const m = new T.Mesh(q, mt); m.castShadow = true; return m; };
    const tk = lat([[0.001, -0.9], [0.14, -0.86], [0.17, -0.6], [0.17, 0.5], [0.14, 0.82], [0.06, 0.98], [0.001, 1.02]], tank); g.add(tk);
    for (const sx of [-1, 1]) { const b = lat([[0.001, -0.7], [0.06, -0.68], [0.065, 0.3], [0.05, 0.55], [0.001, 0.66]], body); b.position.set(sx * 0.24, -0.1, 0); g.add(b); }
    const orb = lat([[0.001, -0.5], [0.09, -0.46], [0.1, 0.1], [0.07, 0.36], [0.001, 0.5]], body); orb.position.set(0, 0, 0.19); orb.scale.set(1, 1, 0.8); g.add(orb);
    const wing = new T.Mesh(new T.BoxGeometry(0.46, 0.02, 0.22), body); wing.position.set(0, -0.28, 0.2); wing.castShadow = true; g.add(wing);
    const belly = new T.Mesh(new T.BoxGeometry(0.16, 0.02, 0.55), dark); belly.position.set(0, -0.1, 0.1); g.add(belly);
    const plume = new T.Mesh(new T.ConeGeometry(0.1, 1.2, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); plume.position.y = -1.4; plume.rotation.x = Math.PI; plume.name = 'plume'; g.add(plume);
    g.scale.setScalar(0.9); return g;
  }

  Y.sync = function (S) {
    if (!Y.ready) return;
    const key = JSON.stringify(Object.keys(S.ark.mods).map((k) => k + S.ark.mods[k].stage + (S.ark.mods[k].tested ? 't' : ''))) + R.wanted(S).join(',') + S.ark.drive;
    if (key === Y.key) return; Y.key = key;
    const want = new Set(R.wanted(S)); let crane = 0;
    for (const id of ORDER) {
      const st = S.ark.mods[id], stage = st ? st.stage : 'plan', m = Y.mods[id], on = id === 'yardcore' || want.has(id);
      const built = stage === 'built' || stage === 'tested', waiting = stage === 'orbit' || stage === 'assembly';
      const yc = id === 'yardcore' ? (stage !== 'plan' && stage !== 'lifting') : null;
      const solid = id === 'yardcore' ? yc : (built || waiting);
      place(m); m.real.forEach((o, i) => { o.visible = !!solid && on; m.ghost[i].visible = on && !solid; });
      if (waiting || (id === 'yardcore' && stage === 'lifting')) { const c = craneG[crane++ % 2]; const q = m.real[0] || m.ghost[0]; if (c && q) { c.visible = true; c.position.set(q.position.x + (q.position.x > 0 ? 0.6 : -0.6), q.position.y + 0.55, q.position.z); } }
    }
    for (; crane < 2; crane++) craneG[crane].visible = false;
    Y.welding = Object.values(S.ark.mods).some((m) => m.stage === 'orbit' || m.stage === 'assembly');
    model.setBurn(S.ark.mods.drive && S.ark.mods.drive.tested ? 0.0 : 0);
  };
  Y.shuttleIn = function () { Y.anims.push({ t: 0, dur: 6, x: -10 + Math.random() * 8, z: 6 + Math.random() * 4 }); };
  Y.frame = function (dt, t) {
    if (!Y.ready) return; Y.t = t; const cam = Y.camera;
    const d = Y.dist, a = Y.ang, e = Y.elev; cam.position.set(Math.sin(a) * Math.cos(e) * d, 1.2 + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d); cam.lookAt(0, 1.0, 0);
    model.update(t); if (ghostMat && ghostMat.uniforms) ghostMat.uniforms.time.value = t;
    if (Y.mods.spin) Y.mods.spin.ghost.forEach((gh) => { gh.rotation.z = t * 0.16; });
    ark.rotation.z = Math.sin(t * 0.05) * 0.02;
    earth.rotation.y += dt * 0.004; if (clouds) clouds.rotation.y += dt * 0.002;
    weld.intensity = Y.welding ? (1.6 + Math.sin(t * 38) * 0.9 * Math.random()) : 0;
    const wm = craneG.find((c) => c.visible); if (wm) weld.position.copy(wm.position).add(new T.Vector3(0, 1.0, 1.1));
    // shuttles climb from the planet to the truss, then slide away
    const keep = []; for (const s of Y.anims) { s.t += dt; if (s.t < s.dur) keep.push(s); } Y.anims = keep;
    while (shuttles.length) { const m = shuttles.pop(); Y.scene.remove(m); }
    for (const s of Y.anims) {
      const k = s.t / s.dur, m = shuttleProto.clone(true), e2 = k * k * (3 - 2 * k);
      m.position.set(s.x * (1 - e2) * 0.4, -14 + e2 * 15.4, s.z * (1 - e2) + 2.2); m.rotation.set(0.12 * (1 - e2), 0, -0.08 * (1 - e2) + (k > 0.8 ? (k - 0.8) * 1.5 : 0));
      const pl = m.getObjectByName('plume'); if (pl) pl.visible = k < 0.82;
      Y.scene.add(m); shuttles.push(m);
    }
  };
  Y.drag = function (dx, dy) { Y.ang -= dx * 0.006; Y.elev = Math.max(-0.25, Math.min(1.15, Y.elev + dy * 0.004)); };
  Y.fit = function () { Y.ang = 0.7; Y.elev = 0.26; Y.dist = 21; };
  Y.zoom = function (f) { Y.dist = Math.max(8, Math.min(34, Y.dist * f)); };
  root.Yard = Y;
})(typeof window !== 'undefined' ? window : globalThis);
