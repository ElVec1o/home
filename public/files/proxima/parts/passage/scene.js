/* PROXIMA II: Passage. The stage for Mode A: builds the ship (rooms3d), runs a pool of real lights, cuts between each room's fixed
   cameras, shows the player, the crew and the Presence (Rocketbox figures) and the pickups, and adds a dread pass on top of the
   studio grade. It only reads the world state (S.world); it never changes it. Pictures only. */
(function (root) {
  'use strict';
  const L = root.PassageLayout, K = root.PassageKit, RM = root.PassageRooms3D, PP = root.PassagePeople, Wd = root.PassageWorld;
  let T = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, RAD = Math.PI / 180;
  const CAST = { player: 'm05', sec: 'm12', med: 'f07', agro: 'f11', edu: 'f03', arc: 'm09', nav: 'fb2', eng: 'm16', elder: 'm04', medic: 'f02', navapp: 'm02', comms: 'f13', archivist: 'm06', engineer: 'm18', saboteur: 'm10', keeper: 'm21', listener: 'cf1', chair: 'f05' };
  const SHIRT = { player: '#3d5f7a', sec: '#5a3a30', med: '#d7dedb', agro: '#4f6a3c', edu: '#8a6a3a', arc: '#5d5a6d', nav: '#2f4560', eng: '#7b5a2a', elder: '#6d675a', medic: '#cfd8d6', navapp: '#2f4560', comms: '#4a5b66', archivist: '#5d5a6d', engineer: '#7b5a2a', saboteur: '#16181b', keeper: '#201a18', listener: '#6a5a3a' };
  const LEGS = { player: '#2c3035', saboteur: '#101214', keeper: '#161210' };

  const DREAD_PASS = {
    uniforms: { tDiffuse: { value: null }, uD: { value: 0 }, uT: { value: 0 }, uFade: { value: 1 }, uHurt: { value: 0 }, uPl: { value: null }, uAsp: { value: 1.6 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uD,uT,uFade,uHurt,uAsp; uniform vec3 uPl; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 c=vUv-0.5; float r=dot(c,c); float d=smoothstep(0.35,1.0,uD);
        vec2 uv=vUv+c*r*(0.04+0.12*d)*(0.5+0.5*sin(uT*1.3));
        float ab=(0.0005+0.0035*d+0.004*uHurt)*(1.0+r*3.0);
        vec3 col=vec3(texture2D(tDiffuse,uv+vec2(ab,0.0)).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-vec2(ab,0.0)).b);
        float tear=step(0.995-0.01*d,h(vec2(floor(uT*14.0),floor(vUv.y*40.0))))*d*0.5; col=mix(col,texture2D(tDiffuse,vec2(fract(uv.x+0.03*d),uv.y)).rgb,tear);
        float vig=1.0-smoothstep(0.15,0.85-0.45*uD,r*1.6);
        /* v0.81: the vignette used to crush the picture's outer ring to 15% at full dread, and the body in a bottom corner went black ("the player disappears at the bottom left"). Now it takes at most 55% and not at all where the body stands. */
        float near=1.0-smoothstep(0.07,0.2,length((vUv-uPl.xy)*vec2(uAsp,1.0))); vig=mix(vig,1.0,near*uPl.z);
        col*=mix(1.0,vig,0.3+0.25*uD);
        col=mix(col,col*vec3(1.1,0.55,0.5),uHurt*0.5); col=mix(col,vec3(dot(col,vec3(0.3,0.59,0.11))),0.18*d);
        gl_FragColor=vec4(col*uFade,1.0); }`
  };

  async function create(canvas, S, progress) {
    await window.Gfx.ready(); T = window.Gfx.T; const lib = window.Gfx.lib;
    const phone = !!(window.Mobile && window.Mobile.phone), view = { phone, rooms: {}, dyn: {}, rockReady: false };
    /* round 14 (review13 #22): prefers-reduced-motion. Read live (the setting can change while the page is open). When on: no head bob or breath (unless the player turns Head bob on in the Menu), no camera shake, the hurt flash and the cut fades are soft and slow, the film does not sway, the Presence does not blink between hops, the arc and the dying lamp hold a steady light instead of flickering. The story and the rules are unchanged. */
    const RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; view.reduced = () => !!(RMQ && RMQ.matches);
    K.setup(lib); RM.setup(lib);
    /* what a first screen needs: steel, floor, cloth and wood now; the rock (planters, shields) arrives behind it. Phones get 512 px copies (a fifth of the bytes). */
    if (progress) progress(0.04, 'Surfaces');
    if (phone) await K.load('surf512/'); else { await K.load('../../assets/surf/', ['rust', 'floor', 'cloth', 'wood']); view.rockP = K.load('../../assets/surf/', ['rock'], true).then(() => { view.rockReady = true; }); }
    view.rockReady = phone || view.rockReady;
    const st = window.Gfx.stage(canvas, { bloom: phone ? 0.22 : 0.32, radius: 0.5, thresh: 0.95, exposure: 1.18, fov: 70, samples: phone ? 0 : 2, pixels: phone ? 0.9e6 : 2.6e6 });
    const { scene, camera, renderer, composer } = st;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    { const clip = new T.Plane(new T.Vector3(0, -1, 0), 99); renderer.clippingPlanes = [clip]; st.clipPlane = clip; }
    const sky = K.skyTex(); sky.mapping = T.EquirectangularReflectionMapping; scene.background = sky; scene.fog = new T.FogExp2(0x12151b, 0.03);
    const dreadPass = new lib.ShaderPass(DREAD_PASS); composer.addPass(dreadPass);
    const U = dreadPass.uniforms; U.uPl.value = new T.Vector3(0.5, 0.5, 0);
    const fpS = (k, d) => { try { const v = localStorage.getItem('proxima-passage-' + k); return v == null ? d : v; } catch (e) { return d; } };
    _v1 = new T.Vector3(); _v2 = new T.Vector3(); _up = new T.Vector3(0, 1, 0); _fc = new T.Color(); _fb = new T.Color(0x12151b);
    view.fp = { yaw: null, pitch: 0, fov: +fpS('fov', 70), bobOn: fpS('bob', RMQ && RMQ.matches ? 'off' : 'on') !== 'off', bobA: 0, ph: 0, steps: 0, hideK: 0, eye: 1.65, sens: +fpS('sens', 1), lampDir: null };
    Object.assign(view, { clip: st.clipPlane, st, scene, camera, T, S, mode: 'A', cutFade: 0, customCam: null, lastRoom: null, lastCam: -1, shake: 0, hurt: 0, cine: null, people: {}, loadedPeople: false, aspect: 1 });

    /* ---- rooms: built when needed, a few at a time, never all at once ---- */
    const ids = L.ROOM_IDS;
    view.nbuilt = 0; view.buildLog = []; view.warmLog = []; view.warmed = {};
    view.buildRoom = (id) => {
      if (view.rooms[id]) return view.rooms[id];
      if ((id === 'garden' || id === 'reactor' || id === 'sealed') && !view.rockReady) return null;       // planters and shields need the rock photograph
      const t0 = performance.now(); const b = RM.buildRoom(L.ROOMS[id]); scene.add(b.group); b.group.visible = false; view.rooms[id] = b; view.nbuilt++;
      for (const dd of Object.values(b.doors)) { dd.t = dd.open; scene.add(dd.g); dd.g.visible = false; }      // v0.9x: a door is its own group, drawn when either of its rooms is
      view.buildLog.push([id, Math.round(performance.now() - t0)]);
      populate(id);
      // warm the shaders now, off the walking path: compileAsync reads the visible set, so show the room for that one call
      if (renderer.compileAsync && !view.noWarm) { b.group.visible = true; try { const t1 = performance.now(); renderer.compileAsync(scene, camera).then(() => { view.warmLog.push([id, Math.round(performance.now() - t1)]); }).catch(() => {}); } catch (e) {} b.group.visible = false; }
      return b;
    };
    /* ---- lights ---- */
    const amb = new T.AmbientLight(0x8890a8, 0.5); scene.add(amb);
    const hemi = new T.HemisphereLight(0xaab8d0, 0x3a2e24, 0.28); scene.add(hemi);
    const key = new T.SpotLight(0xfff0d8, 30, 24, 1.25, 0.9, 1.6); key.castShadow = true; key.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.camera.near = 0.3; key.shadow.camera.far = 24; scene.add(key, key.target);
    const pts = []; for (let i = 0; i < 6; i++) { const p = new T.PointLight(0xffffff, 0, 12, 1.8); scene.add(p); pts.push(p); }
    const lamp = new T.SpotLight(0xffe6bd, 0, 16, 0.62, 0.7, 1.4); lamp.castShadow = true; lamp.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024); lamp.shadow.bias = -0.0003; lamp.shadow.normalBias = 0.02; lamp.shadow.camera.near = 0.2; lamp.shadow.camera.far = 16; scene.add(lamp, lamp.target);
    const emerg = new T.PointLight(0xff3a22, 0, 9, 2); scene.add(emerg);
    Object.assign(view, { amb, hemi, key, pts, lamp, emerg, U });

    /* ---- people: a model is fetched only when someone on screen needs it (about 0.5 MB each) ---- */
    view.people = {}; view.npcs = []; view.pres = {}; view.player = null;
    const mk = (role, o) => { const p = PP.make(Object.assign({ id: CAST[role], shirt: SHIRT[role], legs: LEGS[role] }, o || {})); if (p) { p.role = role; p.group.visible = false; scene.add(p.group); } return p; };
    view.mk = mk;
    let ppReady = null; const pending = {};
    /* need(roles): resolves when every role's model is loaded (and does it once per role). Background people lose their normal maps and get 512 px textures. */
    view.need = (roles) => {
      ppReady = ppReady || PP.init(lib).catch((e) => { console.warn('people unavailable', e); return false; });
      return ppReady.then(() => Promise.all([...new Set(roles)].map((r) => {
        const id = CAST[r]; if (!id) return null; if (PP.ids().includes(id)) return id;
        return pending[id] || (pending[id] = PP.loadOne(id, { small: r !== 'player', plain: r !== 'player' && r !== 'medic' }).then((x) => { delete pending[id]; return x; }));
      }))).then(() => { view.loadedPeople = PP.ids().length > 0; });
    };
    function populate(id) {                       // the people of a room, once their models are here
      const R = L.ROOMS[id]; if (!R.npcs.length) return;
      view.need(R.npcs.map((nc) => nc.role)).then(() => {
        for (const nc of R.npcs) { if (view.npcs.some((q) => q.home === nc)) continue; const p = mk(nc.role, { pose: nc.pose === 'talk' ? 'talk' : 'stand' }); if (!p) continue; p.group.position.set(nc.x, 0, nc.z); p.group.rotation.y = nc.face * RAD; p.room = id; p.home = nc; view.npcs.push(p); }
      });
    }
    /* v0.41: the player is never lost. A flat warm silhouette is drawn only where something stands in front of him (depth test GREATER, sharing his skeleton), and a faint cool light follows him so that a dark room is not black on black. */
    const GHOST = new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.35, 0.85), transparent: true, opacity: 0.62, depthFunc: T.GreaterDepth, depthWrite: false, toneMapped: false });      // v0.81: brighter and firmer (it was 36% of a dim orange: in a dark room a black shape)
    const GHOST_NONE = new T.MeshBasicMaterial({ visible: false });
    function addGhost(P) {
      P.ghosts = []; P.model.traverse((n) => { if (!n.isSkinnedMesh) return; const ms = Array.isArray(n.material) ? n.material : [n.material];
        const gm = Array.isArray(n.material) ? ms.map((m) => (m && m.alphaTest > 0 ? GHOST_NONE : GHOST)) : (ms[0] && ms[0].alphaTest > 0 ? GHOST_NONE : GHOST);       // hair and lashes (alpha cut-outs) are left out
        const g = new T.SkinnedMesh(n.geometry, gm); g.bind(n.skeleton, n.bindMatrix); g.frustumCulled = false; g.renderOrder = 12; g.visible = false; n.parent.add(g); P.ghosts.push(g); });
    }
    view.fill = new T.PointLight(0xaec4ff, 0, 3.4, 2); scene.add(view.fill);
    view.needPlayer = () => Promise.resolve(null);       // v0.9x: first person. The player's body is never drawn, so no figure is made for it
    void addGhost; void GHOST_NONE;
    /* the Presence of this run: only the one figure the truth calls for */
    view.needPres = (kind) => {
      if (!kind || view.pres[kind]) return Promise.resolve(view.pres[kind] || null);
      return view.need([kind]).then(() => { if (!view.pres[kind]) view.pres[kind] = mk(kind, kind === 'saboteur' ? { hood: true, eyes: true, dark: 0.07, scale: 1.06 } : kind === 'keeper' ? { scale: 1.16, eyes: 'red', dark: 0.1 } : kind === 'listener' ? { eyes: true, dark: 0.3, scale: 1.04 } : {}); return view.pres[kind]; });
    };
    // pickups: small meshes, all at once
    view.items = {};
    for (const id of ids) for (const it of L.ROOMS[id].items) { const m = RM.itemMesh(it.it); m.position.set(it.x, it.y || 0.02, it.z); m.visible = false; scene.add(m); view.items[it.id] = { mesh: m, spawn: it, room: id }; }
    view.dropMeshes = {};
    // the objective marker: a ring on the floor and a chevron above it
    { const rc = K.cv(128, 128), g = rc.getContext('2d'); g.strokeStyle = '#ffb27a'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 52, 0, 6.3); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 40, 0, 6.3); g.stroke();
      const ring = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({ map: K.tex(rc, { clamp: true }), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
      const cc = K.cv(64, 64), g2 = cc.getContext('2d'); g2.fillStyle = '#ffb27a'; g2.beginPath(); g2.moveTo(8, 14); g2.lineTo(32, 52); g2.lineTo(56, 14); g2.lineTo(32, 26); g2.closePath(); g2.fill();
      const chev = new T.Sprite(new T.SpriteMaterial({ map: K.tex(cc, { clamp: true }), transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false })); chev.scale.set(0.6, 0.6, 1); chev.visible = false; chev.renderOrder = 20; scene.add(chev);
      view.mark = { ring, chev, to: null, t: 0 };
      // the Fault's arc: a flickering blue-white light on the panel and a red ring on the floor that marks the burn radius
      const arcL = new T.PointLight(0xa8d4ff, 0, 7, 1.6); scene.add(arcL);
      const dc = K.cv(128, 128), gd = dc.getContext('2d'); gd.strokeStyle = '#ff5a3a'; gd.lineWidth = 6; gd.setLineDash([14, 10]); gd.beginPath(); gd.arc(64, 64, 54, 0, 6.3); gd.stroke();
      const dring = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), new T.MeshBasicMaterial({ map: K.tex(dc, { clamp: true }), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); dring.rotation.x = -Math.PI / 2; dring.visible = false; scene.add(dring);
      const sk = K.cv(64, 64), gs = sk.getContext('2d'); const gr = gs.createRadialGradient(32, 32, 1, 32, 32, 30); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#bfe0ff'); gr.addColorStop(1, 'rgba(120,180,255,0)'); gs.fillStyle = gr; gs.fillRect(0, 0, 64, 64);
      const spark = new T.Sprite(new T.SpriteMaterial({ map: K.tex(sk, { clamp: true }), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); spark.scale.set(0.9, 0.9, 1); spark.visible = false; scene.add(spark);
      view.arc = { arcL, dring, spark };
      view.setMark = (o) => { view.mark.to = o; }; }
    // point and go (v0.3): the spot you sent the body to (a ring and a chevron), the route as small dots on the floor, and a ripple where you clicked
    { const gc = K.cv(128, 128), g = gc.getContext('2d'); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 50, 0, 6.3); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 9, 0, 6.3); g.fill(); g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(64 + Math.cos(i * 1.5708) * 56, 64 + Math.sin(i * 1.5708) * 56); g.lineTo(64 + Math.cos(i * 1.5708) * 38, 64 + Math.sin(i * 1.5708) * 38); g.stroke(); }
      const gt = K.tex(gc, { clamp: true }), mkRing = (sz) => { const m = new T.Mesh(new T.PlaneGeometry(sz, sz), new T.MeshBasicMaterial({ map: gt, color: new T.Color(1.6, 1.1, 0.55), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 6; scene.add(m); return m; };
      const ring = mkRing(0.9), ping = mkRing(0.9), dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(60 * 3), 3));
      const dots = new T.Points(dg, new T.PointsMaterial({ color: 0xffc27a, size: 0.09, map: K.softTex(), transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true, blending: T.AdditiveBlending, toneMapped: false })); dots.frustumCulled = false; dots.visible = false; dots.renderOrder = 6; scene.add(dots);
      view.go = { ring, ping, dots, to: null, t: 0, pingT: 9, bad: false };
      /* set from the page every frame: { x, z, room, path:[{x,z}], run } or null */
      view.setGoalMark = (o) => { view.go.to = o; };
      view.clickPing = (x, z, bad) => { const p = view.go.ping; p.position.set(x, 0.05, z); view.go.pingT = 0; view.go.bad = !!bad; p.material.color.setRGB(bad ? 1.6 : 1.6, bad ? 0.25 : 1.1, bad ? 0.2 : 0.55); p.visible = true; }; }
    // sparkle marker for what can be picked up
    const spr = new T.Sprite(new T.SpriteMaterial({ map: K.softTex(), color: 0xffe0a0, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); spr.scale.set(0.35, 0.35, 1); spr.visible = false; scene.add(spr); view.spark = spr;

    camera.near = 0.05; camera.far = 120; camera.updateProjectionMatrix();
    const yieldUI = () => new Promise((r) => setTimeout(r, 0));
    if (progress) progress(0.45, 'The first rooms'); await yieldUI(); view.buildRoom('cryo'); await yieldUI(); view.buildRoom('ringA');
    if (progress) progress(0.8, 'Waking you'); await view.needPlayer();
    st.onFrame((dt, t) => { if (view.frame) view.frame(dt, t); });
    view.visibleSet = new Set();
    /* what to fetch ahead of the player: the council chamber's people when the chamber is a door away, the Presence's figure when it is near */
    const HEADS = ['sec', 'med', 'agro', 'edu', 'arc', 'nav', 'eng', 'elder'];
    view.onRoom = (room) => {
      const nb = (Wd.NEIGH[room] || []).map((q) => q.to);
      if (room === 'council' || nb.includes('council')) view.need(HEADS);
      if (room === 'airlock' || room === 'sealed' || nb.includes('airlock')) view.needPres('saboteur');
    };
    attach(view); if (root.PassageFPS) root.PassageFPS.makeMarker(view);
    /* v0.41: every room and every figure is made BEFORE play, one at a time with a breath between, behind the title (idle) or a short loading bar; nothing is built while the player walks.
       (Before: rooms of 24 to 340 ms and figures of 85 to 100 ms were made on the walking frames.) */
    /* third playthrough, the walking hitch: the first time a room is DRAWN the GPU gets its buffers and textures (geos 108 to 341, textures 82 to 174 in the renderer's own counters), and that frame took 130 to 270 ms
       on entering Ring A, Ring B and so on. Shaders were already warmed (compileAsync); the uploads were not. So each room is drawn once here, alone, with culling off, while the loading bar (or the title) covers the canvas,
       and then hidden again. Measured by tools/hitch.js (frames over 100 ms while walking the ring). */
    view.warmRoom = (id) => {
      const b = view.rooms[id]; if (!b || view.noWarm) return; const saved = [], cull = [];
      for (const k in view.rooms) { const r = view.rooms[k]; saved.push([r.group, r.group.visible]); r.group.visible = k === id; for (const dd of Object.values(r.doors)) { saved.push([dd.g, dd.g.visible]); dd.g.visible = k === id; } }
      const sh = [view.key, view.lamp].map((l) => [l, l.shadow.autoUpdate]); for (const [l] of sh) l.shadow.autoUpdate = true;
      b.group.traverse((o) => { if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } }); for (const dd of Object.values(b.doors)) dd.g.traverse((o) => { if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
      try { if (composer) composer.render(0); else renderer.render(scene, camera); } catch (e) { /* the real frame will report it */ }
      for (const o of cull) o.frustumCulled = true; for (const [g, v] of saved) g.visible = v; for (const [l, a] of sh) l.shadow.autoUpdate = a;
    };
    /* and once more with EVERYTHING visible (figures, the Presence, markers, sprites, items, doors): programs for skinned shadow casters and sprites were first compiled when an NPC or a marker first showed (130 to 290 ms) */
    view.warmAll = () => {
      if (view.noWarm) return; const vis = [], cull = [], sh = [view.key, view.lamp].map((l) => [l, l.shadow.autoUpdate]); for (const [l] of sh) l.shadow.autoUpdate = true;
      scene.traverse((o) => { vis.push([o, o.visible]); if (!o.isLight) o.visible = true; if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
      try { if (composer) composer.render(0); else renderer.render(scene, camera); } catch (e) { /* the real frame will report it */ }
      for (const o of cull) o.frustumCulled = true; for (const [o, v] of vis) o.visible = v; for (const [l, a] of sh) l.shadow.autoUpdate = a;
    };
    view.allFrac = 0; view.allDone = false;
    view.buildAll = () => view.allP || (view.allP = (async () => {
      const breath = () => new Promise((r) => setTimeout(r, 20)), W0 = view.S && view.S.world, order = view.bq.order((W0 && W0.room) || 'cryo');
      const roles = new Set(); for (const id of ids) for (const nc of L.ROOMS[id].npcs) roles.add(nc.role); for (const r of HEADS) roles.add(r);
      const total = order.length + roles.size; let n = 0;
      for (const id of order) {
        if (!view.rooms[id]) { if ((id === 'garden' || id === 'reactor' || id === 'sealed') && !view.rockReady && view.rockP) await view.rockP.catch(() => {}); try { view.buildRoom(id); } catch (e) { console.warn('room failed', id, e); } await breath(); }
        try { if (view.warmRoom && !view.warmed[id] && view.rooms[id]) { view.warmed[id] = 1; if (view.warmGate) await view.warmGate(); view.warmRoom(id); await breath(); } } catch (e) { /* none */ }
        view.allFrac = ++n / total;
      }
      for (const r of roles) { try { await view.need([r]); } catch (e) { console.warn('figure failed', r, e); } await breath(); view.allFrac = ++n / total; }
      /* session 6 (hitch): the Presence's figure and the saboteur's (the Sealed Section cut and the air-lock call for it) used to be made on the walk into ring C (a depth program for the hooded model: 112 to 280 ms).
         They are made here, behind the bar, before the all-visible warm render, so that render compiles them */
      { const pk = view.S && view.S.world && view.S.world.pres && view.S.world.pres.kind; for (const k of new Set(['saboteur', pk])) { if (!k) continue; try { await view.needPres(k); } catch (e) { console.warn('presence figure failed', k, e); } await breath(); } }
      try { view.warmAll(); } catch (e) { /* none */ }
      view.allDone = true; view.allFrac = 1; return true;
    })());
    if (progress) progress(1, 'Ready');
    return view;
  }

  function attach(view) {
    WHITE = new T.Color(0xffffff);
    const { scene, camera, st, U } = view; const v3 = new T.Vector3(), cp = new T.Vector3(), ct = new T.Vector3(), tmpc = new T.Color();
    let prev = null;
    const OCC_H = { rack: 2.0, locker: 2.0, lockers: 2.0, shelf: 1.8, stack: 2.2, pillar: 2.4, cage: 2.4, reactor: 3.0, tank: 2.6, rackplant: 2.8, shield: 2.2, console: 1.5, console2: 1.5, crates: 1.4, crate: 1.0, suitlocker: 2.0, planter: 1.2, scope: 1.5, radio: 1.6, bunk: 1.6, dock: 1.6, safe: 1.0, pod: 1.3, drawers: 1.0, vdoor: 0 };
    // the build queue: rooms by distance (in doors) from where the player stands
    const bq = { t: 0.5, order(from) { const d = { [from]: 0 }, q = [from]; while (q.length) { const u = q.shift(); for (const nb of Wd.NEIGH[u] || []) if (!(nb.to in d)) { d[nb.to] = d[u] + 1; q.push(nb.to); } } return L.ROOM_IDS.slice().sort((a, b) => (d[a] == null ? 99 : d[a]) - (d[b] == null ? 99 : d[b])); } };
    view.bq = bq;
    /* v0.9x first person: the whole ship is one space. A room is drawn when it is the one you are in, or when a door of it is open (or sliding) in a room that is drawn, up to two doors deep
       (a long run of open doors); a shut door hides what is behind it, so a far room costs nothing. (Before: every neighbour was drawn all the time for the fixed cameras.) */
    const doorAmt = (id) => { let m = 0; for (const rid in view.rooms) { const dd = view.rooms[rid].doors[id]; if (dd && dd.open > m) m = dd.open; } return m; };
    const doorSeen = (W, id) => W.doors[id] === 'open' || doorAmt(id) > 0.01;
    const roomsVisible = (W) => {
      const s = new Set([W.room]), seen = new Set();
      for (let hop = 0, front = [W.room]; hop < 2 && front.length; hop++) { const nx = []; for (const r of front) for (const nb of Wd.NEIGH[r] || []) { if (s.has(nb.to) || !doorSeen(W, nb.d.id)) continue; s.add(nb.to); nx.push(nb.to); seen.add(nb.d.id); } front = nx; }
      for (const r of s) for (const nb of Wd.NEIGH[r] || []) seen.add(nb.d.id);
      view.doorsSeen = seen; return s;
    };
    view.roomsVisible = roomsVisible;

    view.setMode = (m) => { view.mode = m; };
    /* the ground direction the current fixed camera looks along (unit): 'up the screen' for the keys. From the camera's own definition, so it does not sway with the follow. */
    view.camBasis = () => { const W = view.S.world, room = L.ROOMS[W.camHold || W.room], ci = W.cam == null ? Wd.camIndex(W.room, W.pos.x, W.pos.z) : W.cam, cam = room.cams[ci] || room.cams[0]; let dx = cam.t[0] - cam.p[0], dz = cam.t[2] - cam.p[2]; const l = Math.hypot(dx, dz) || 1; return { fx: dx / l, fz: dz / l, cam: ci, room: W.camHold || W.room }; };
    /* a custom camera function (council, cutscenes): fn(dt, t, camera) returns true while it holds the camera */
    view.hold = (fn) => { view.customCam = fn; };

    view.frame = (dt, t) => {
      const S = view.S, W = S.world; U.uT.value = t; if (!W) return;
      if (view.mode === 'B') { if (view.councilFrame) view.councilFrame(dt, t); U.uD.value = 0; U.uHurt.value = 0; U.uFade.value = lerp(U.uFade.value, 1, Math.min(1, dt * 8)); return; }
      const vis = roomsVisible(W); view.visibleSet = vis;
      // rooms: the ones in view are built now (one per frame at most); the rest are built a few at a time behind the player, nearest first
      let built = 0; for (const id of vis) { if (!view.rooms[id] && built < 1) { view.buildRoom(id); built++; } }
      bq.t -= dt;
      if (bq.t <= 0 && dt < 0.04 && !built && view.active && !view.allP) { const want = bq.order(W.room); const nx = want.find((id) => !view.rooms[id] && (view.rockReady || !(id === 'garden' || id === 'reactor' || id === 'sealed'))); if (nx) { view.buildRoom(nx); bq.t = 0.45; } else bq.t = 1; }
      for (const id in view.rooms) view.rooms[id].group.visible = vis.has(id);
      // ---- doors (each door is its own group, drawn when one of its rooms is; one that nobody sees just takes its state)
      for (const rid in view.rooms) { const rb = view.rooms[rid]; for (const dId in rb.doors) { const d = rb.doors[dId], st2 = W.doors[dId], tgt = st2 === 'open' ? 1 : 0, seen = view.doorsSeen.has(dId); d.g.visible = seen;
        if (!seen) { if (d.open !== tgt) { d.open = tgt; slideDoor(d); } continue; }
        d.open += Math.max(-dt / 0.55, Math.min(dt / 0.55, tgt - d.open)); slideDoor(d);
        const col = (W.need && W.need.id === dId && W.t - W.need.t < 5) ? (Math.sin(t * 14) > 0 ? 0xff2a1a : 0xffffff) : st2 === 'open' ? 0x66ff99 : st2 === 'closed' ? 0xffc255 : (st2 === 'jammed' ? (Math.sin(t * 7) > 0 ? 0xff3b2a : 0x331008) : 0xff3b2a); d.lamp.material.color.setHex(col); } }
      // ---- live screens of this room (and the next one when it is a door away is not drawn: only here)
      { /* v0.5b: every monitor kind in the room animates (radio, cage, lock panel and pod heads included) */ const rr = L.ROOMS[W.room]; if (!rr._sk) { rr._sk = new Set(); for (const q of rr.props) { if (q.screen) rr._sk.add(q.screen); if (q.t === 'console' || q.t === 'console2') rr._sk.add(q.screen2 || (q.t === 'console2' ? 'boot' : 'log')); if (!q.screen && q.t === 'console') rr._sk.add('boot'); if (!q.screen && (q.t === 'term' || q.t === 'screen')) rr._sk.add('boot'); if (q.t === 'pod') rr._sk.add(q.dead ? 'cold' : 'boot'); if (q.t === 'radio' || q.t === 'cage') rr._sk.add('cold'); if (q.t === 'panel' && q.kind !== 'fuse') rr._sk.add('lock'); }} K.tickScreens(t, rr._sk); }
      // ---- the player is never drawn (first person); a faint cool light rides with the head so that a dark room is not black on black
      const X = W.pos.x, Z = W.pos.z;
      { const f = view.fill, lit0 = Wd.roomLit(S, W.room); f.position.set(X, 1.9, Z); f.intensity = lerp(f.intensity, W.hide ? 0 : lit0 ? 0.35 : (W.lamp ? 0.5 : 1.8), Math.min(1, dt * 4)); }
      // ---- the crew: each person has their own idle (a base stance, a rhythm of their own, a gesture now and then) and looks at you with the head before the body follows
      const eyeP = fpEye(view);
      for (const p of view.npcs) { if (p.cine) continue; const on = vis.has(p.room); p.group.visible = on; if (on) {
        if (p.seed == null) { p.seed = hash01(p.home.x * 13.1 + p.home.z * 7.7); p.stance = p.home.pose === 'talk' ? 'talk' : ['stand', 'clasp', 'stand', 'back', 'lift', 'clasp'][Math.floor(p.seed * 6) % 6]; p.yaw = p.group.rotation.y; }
        const talk = p.home.pose === 'talk', ph = Math.sin(t * (0.4 + p.seed * 0.3) + p.seed * 40), gest = talk ? clamp((ph - 0.35) * 3, 0, 1) : clamp((ph - 0.86) * 5, 0, 1);
        const dx = eyeP.x - p.group.position.x, dz = eyeP.z - p.group.position.z, dist = Math.hypot(dx, dz), near = dist < 6.5; let look = 0;
        if (near) { const want = Math.atan2(dx, dz); let d = want - p.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); look = clamp(d, -0.75, 0.75); if (Math.abs(d) > 0.6) p.group.rotation.y += d * Math.min(1, dt * 1.1); }
        else { let d = p.home.face * RAD - p.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.group.rotation.y += d * Math.min(1, dt * 0.6); }
        p.lookS = lerp(p.lookS || 0, look, Math.min(1, dt * 3));
        if (dist < 14 || !p.ticked) { p.ticked = 1; PP.tick(p, dt, 0, { pose: p.stance, to: talk ? 'raise' : 'hold', k: gest * (talk ? 0.7 : 0.5), idle: { seed: p.seed, look: p.lookS } }); } } }
      // ---- the Presence. First person shows it where it stands, never walking: it is seen in a pose and moves in hops with a flicker (a figure seen between two blinks of the light), so no gait is ever on show
      const Pr = W.pres; for (const k in view.pres) if (view.pres[k]) view.pres[k].group.visible = false;
      if (Pr && Pr.kind && view.pres[Pr.kind] && !Pr.hidden && vis.has(Pr.room) && Pr.state !== 'dormant') {
        const f = view.pres[Pr.kind]; f.group.visible = true;
        if (f.hx == null) { f.hx = Pr.x; f.hz = Pr.z; f.hopT = 0; f.alpha = 1; }
        f.hopT -= dt; const far = Math.hypot(Pr.x - f.hx, Pr.z - f.hz);
        if (far > 0.05 && f.hopT <= 0) { const stepL = Math.min(far, far > 5 ? far : 1.4); f.hx += (Pr.x - f.hx) / far * stepL; f.hz += (Pr.z - f.hz) / far * stepL; f.hopT = far > 5 ? 0.1 : (Pr.state === 'hunt' ? 0.34 : 0.55); f.blink = 0.11; f.face = Math.atan2(Pr.x - f.hx, Pr.z - f.hz); if (far > 5) f.snap = 1; }
        f.blink = Math.max(0, (f.blink || 0) - dt);
        f.group.position.set(f.hx, 0, f.hz); const tp = Math.atan2(eyeP.x - f.hx, eyeP.z - f.hz); f.group.rotation.y = lerpAngle(f.group.rotation.y, Math.hypot(eyeP.x - f.hx, eyeP.z - f.hz) < 9 ? tp : (f.face == null ? tp : f.face), Math.min(1, dt * 3));
        PP.setAlpha(f, f.blink > 0 && !view.reduced() ? 0 : 1);
        PP.tick(f, dt, 0, { pose: Pr.state === 'stunned' ? 'slump' : null, idle: { seed: 0.37, look: 0 } });
        if (Pr.state === 'stunned') f.group.position.y = -0.02;
      }
      // ---- the objective marker
      { const m = view.mark, o = m.to, here = o && o.room === W.room; m.t += dt; const want = here ? 1 : 0; m.ring.material.opacity = lerp(m.ring.material.opacity, want * (0.8 + 0.2 * Math.sin(m.t * 3.2)), Math.min(1, dt * 6)); m.chev.material.opacity = lerp(m.chev.material.opacity, want * 0.9, Math.min(1, dt * 6));
        m.ring.visible = m.chev.visible = m.ring.material.opacity > 0.02; if (here) { m.ring.position.set(o.x, 0.04, o.z); m.ring.scale.setScalar(1 + 0.12 * Math.sin(m.t * 3.2)); let cy = 1.5; for (const q of view.npcs) { if (q.group.visible && Math.hypot(q.group.position.x - o.x, q.group.position.z - o.z) < 0.9) { cy = 2.45; break; } } m.cy = lerp(m.cy == null ? cy : m.cy, cy, Math.min(1, dt * 8)); m.chev.position.set(o.x, m.cy + 0.1 * Math.sin(m.t * 3.2), o.z); } }
      // ---- point and go: ring, route dots, ripple
      { const q = view.go, o = q.to, on = o && vis.has(o.room); q.t += dt; q.pingT += dt;
        if (on) { q.ring.visible = true; q.ring.position.set(o.x, 0.045, o.z); q.ring.scale.setScalar(0.85 + 0.12 * Math.sin(q.t * 6)); q.ring.material.opacity = lerp(q.ring.material.opacity, 0.9, Math.min(1, dt * 12)); q.ring.rotation.z = q.t * 0.8; } else { q.ring.material.opacity = lerp(q.ring.material.opacity, 0, Math.min(1, dt * 14)); if (q.ring.material.opacity < 0.02) q.ring.visible = false; }
        if (q.pingT < 0.6) { const k = q.pingT / 0.6; q.ping.scale.setScalar(0.5 + k * 1.6); q.ping.material.opacity = (1 - k) * 0.85; } else if (q.ping.visible) { q.ping.visible = false; q.ping.material.opacity = 0; }
        if (on && o.path && o.path.length) { const a = q.dots.geometry.attributes.position.array; let n = 0, px = X, pz = Z, rem = 0; const pts = o.path.slice(0, 12);
          for (const p of pts) { const dx = p.x - px, dz = p.z - pz, len = Math.hypot(dx, dz); if (len < 1e-4) continue; let at = 0.45 - rem; while (at <= len && n < 60) { a[n * 3] = px + dx / len * at; a[n * 3 + 1] = 0.04; a[n * 3 + 2] = pz + dz / len * at; n++; at += 0.45; } rem = len - (at - 0.45); px = p.x; pz = p.z; }
          for (let i = n; i < 60; i++) { a[i * 3 + 1] = -50; } q.dots.geometry.attributes.position.needsUpdate = true; q.dots.visible = n > 0; q.dots.material.opacity = 0.55 + 0.25 * Math.sin(q.t * 4); } else q.dots.visible = false; }
      // ---- the Fault's arc
      { const a = view.arc, tr = W.pres && W.pres.trip, here = tr && tr.room === W.room; if (here) { const on = view.reduced() ? (tr.warn > 0 ? 0.3 : 0.5) : tr.warn > 0 ? (Math.sin(t * 40) > 0.6 ? 0.5 : 0.08) : (((tr.pulse || 0) * 2.2) % 1) < 0.35 ? 1 : 0.12 + 0.1 * Math.random(); a.arcL.position.set(tr.x, 1.3, tr.z); a.arcL.intensity = 40 * on; a.spark.position.set(tr.x, 1.2, tr.z); a.spark.material.opacity = on; a.spark.visible = true; a.dring.position.set(tr.x, 0.05, tr.z); a.dring.material.opacity = tr.warn > 0 ? 0.35 : 0.8; a.dring.visible = true; } else { a.arcL.intensity = 0; a.spark.visible = false; a.dring.visible = false; } }
      // ---- the pickups
      let nearest = null;
      for (const id in view.items) { const it = view.items[id], on = vis.has(it.room) && !W.taken[id]; it.mesh.visible = on; if (on) { it.mesh.rotation.y = t * 0.8; it.mesh.position.y = (it.spawn.y || 0.02) + Math.sin(t * 2 + it.spawn.x) * 0.012; const dd = Math.hypot(it.spawn.x - X, it.spawn.z - Z); if (dd < 4 && (!nearest || dd < nearest.d)) nearest = { d: dd, it }; } }
      for (const d of W.drops || []) { let m = view.dropMeshes[d.id]; if (!m) { m = RM.itemMesh(d.it); scene.add(m); view.dropMeshes[d.id] = m; } m.visible = !d.gone && vis.has(d.room); m.position.set(d.x, 0.05, d.z); }
      for (const k in view.dropMeshes) if (!(W.drops || []).some((d) => d.id === k)) { scene.remove(view.dropMeshes[k]); delete view.dropMeshes[k]; }
      if (nearest) { view.spark.visible = true; view.spark.position.set(nearest.it.spawn.x, (nearest.it.spawn.y || 0.02) + 0.12, nearest.it.spawn.z); view.spark.material.opacity = 0.35 + 0.2 * Math.sin(t * 3); } else view.spark.visible = false;
      // ---- room dressing
      for (const id of vis) {
        const rb = view.rooms[id], r = L.ROOMS[id], lit = Wd.roomLit(view.S, id); if (!rb) continue;
        if (rb.refs.fuse) rb.refs.fuse.forEach((led, i) => { const on = W.circ[['lights', 'doors', 'cams', 'pumps', 'cool'][i]]; led.material = on ? ledOn() : ledOff(); });
        for (const dr of rb.refs.drips) { dr.visible = W.leak === dr.userData.drip && !W.puz.coupling; if (dr.visible) { dr.position.y = 0.9 - ((t * 1.6 + dr.position.x) % 1) * 0.8; } }
        if (rb.refs.ring) rb.refs.ring.material.color.setRGB(1.35 + Math.sin(t * 2) * 0.1, 0.5, 0.12).multiplyScalar(W.circ.cool || W.puz.coupling ? 0.6 : 1);
        for (const cid in rb.refs.cams) { const node = rb.refs.cams[cid]; const broken = W.camBroken[id]; node.rotation.y = Math.sin(t * 0.4 + id.length) * 0.5; const eye = node.userData.eye; eye.material.color.setRGB(broken || !W.circ.cams ? 0.08 : 2.2, 0.15, 0.1); }
        rb.shafts.forEach((s) => { s.visible = id === W.room; });
        if (rb.steam) rb.steam.visible = true;
        rb.dust.visible = id === W.room; if (id === W.room) { const a = rb.dust.geometry.attributes.position, sd = rb.dust.userData.seed; for (let i = 0; i < a.count; i += 1) { a.array[i * 3 + 1] += Math.sin(t * 0.3 + i * 1.7 + sd * 9) * dt * 0.02; a.array[i * 3] += Math.cos(t * 0.21 + i * 2.3) * dt * 0.012; } a.needsUpdate = true; }
        void r; void lit;
      }
      RM.steamTick(t);
      // ---- lights
      updateLights(view, W, t, dt, vis);
      // ---- the camera: the player's eyes (first person). No cuts anywhere: one continuous space.
      if (W.room !== view.lastRoom) { view.onRoom && view.onRoom(W.room); view.lastRoom = W.room; }
      if (view.customCam && view.customCam(dt, t, camera)) { /* a scripted scene or the council holds the camera */ }
      else fpCamera(view, W, dt, t);
      U.uPl.value.set(0.5, 0.5, 0);
      if (view.reduced()) view.shake = 0; if (view.shake > 0) { camera.position.x += (Math.random() - 0.5) * view.shake * 0.06; camera.position.y += (Math.random() - 0.5) * view.shake * 0.06; view.shake = Math.max(0, view.shake - dt * 2.5); }
      { const rd = view.reduced(); view.cutFade = Math.max(0, view.cutFade - dt * (rd ? 1.6 : 5)); U.uFade.value = 1 - view.cutFade * (rd ? 0.3 : 0.7) * (view.cine ? 0 : 1); }
      U.uD.value = lerp(U.uD.value, clamp((W.dread - 35) / 65, 0, 1), Math.min(1, dt * 3)) + (W.panic ? 0.2 : 0);
      { const rd = view.reduced(); view.hurt = Math.max(0, view.hurt - dt * (rd ? 0.7 : 1.8)); U.uHurt.value = view.hurt * (rd ? 0.35 : 1); }
      // the lamp is a real spot held at the camera (after the camera, so it never lags a frame)
      updateLamp(view, W, t, dt);
      prev = W; void prev;
    };
  }
  function slideDoor(d) { const eo = d.open * d.open * (3 - 2 * d.open), horiz = d.dr.axis === 'h'; for (const h of d.halves) { const off = h.userData.sgn * eo * (d.dr.w / 2 - 0.02); if (horiz) h.position.x = off; else h.position.z = off; } }
  let _v1 = null, _v2 = null, _up = null, _fc = null, _fb = null;
  const fpEye = (view) => view.camera.position;
  /* the head: position at eye height with a small bob and breath while walking (Menu: Head bob), yaw and pitch from the page, a smooth glide into a locker */
  function fpCamera(view, W, dt, t) {
    const fp = view.fp, cam = view.camera, sp = W.speedNow || 0, X = W.pos.x, Z = W.pos.z;
    let yaw = fp.yaw == null ? W.face : fp.yaw; if (fp.yaw == null) fp.yaw = yaw;
    const moving = !W.hide && !W.busy && sp > 0.15, want = moving && fp.bobOn ? Math.min(1.5, sp / 1.9) : 0;
    fp.bobA += (want - fp.bobA) * Math.min(1, dt * (want > fp.bobA ? 5 : 8));
    if (moving) { fp.ph += sp * dt / (sp > 2.6 ? 1.9 : 1.5) * Math.PI * 2; const n = Math.floor(fp.ph / Math.PI); if (n > fp.steps) fp.steps = n; }
    const A = fp.bobA, vy = -0.017 * A * Math.cos(2 * fp.ph) + 0.0045 * A * Math.sin(t * 2.3), lat = 0.010 * A * Math.sin(fp.ph), roll = 0.0035 * A * Math.sin(fp.ph), nod = 0.0045 * A * Math.cos(2 * fp.ph) + 0.002 * A * Math.sin(t * 1.7);
    let x = X, y = fp.eye + vy, z = Z, pitch = fp.pitch;
    // the locker: glide the head into the cabinet and look out through its louvres (the page veils the picture); free look is held to a narrow cone
    const hid = W.hide ? findProp(view, W.hide) : null; fp.hideK += ((hid ? 1 : 0) - fp.hideK) * Math.min(1, dt * 7); if (hid) fp.hide = hid;
    if (fp.hideK > 0.002 && fp.hide) { const h = fp.hide, fr = (h.r || 0) * RAD, k = fp.hideK * fp.hideK * (3 - 2 * fp.hideK); x = lerp(x, h.x + Math.sin(fr) * 0.235, k); z = lerp(z, h.z + Math.cos(fr) * 0.235, k);      // just behind the door plates, in the cabinet's own front wall (the near plane clips the wall; the door plates are one-sided) y = lerp(y, 1.52, k);
      const dy = clamp(Math.atan2(Math.sin(yaw - fr), Math.cos(yaw - fr)), -0.62, 0.62); yaw = lerpAngle(yaw, fr + dy, k); pitch = lerp(pitch, clamp(pitch, -0.28, 0.3), k); }
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    cam.position.set(x + rx * lat, y, z + rz * lat); cam.rotation.order = 'YXZ'; cam.rotation.set(pitch + nod, yaw + Math.PI, roll);
    // field of view: the setting, cut so that a very wide window does not stretch the edges
    const asp = cam.aspect || 1.78, fv = Math.min(fp.fov, asp > 1.9 ? 2 * Math.atan(Math.tan(52.5 * RAD) / asp) / RAD : 999);
    if (Math.abs(cam.fov - fv) > 0.01) { cam.fov = fv; cam.updateProjectionMatrix(); } if (cam.near !== 0.05) { cam.near = 0.05; cam.updateProjectionMatrix(); }
  }
  function findProp(view, id) { for (const rid of L.ROOM_IDS) for (const p of L.ROOMS[rid].props) if (p.id === id) return p; return null; }
  const hash01 = (x) => { const s2 = Math.sin(x * 12.9898) * 43758.5453; return s2 - Math.floor(s2); };
  const lerpAngle = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
  let WHITE = null;
  let LED_ON = null, LED_OFF = null;
  const ledOn = () => LED_ON || (LED_ON = new T.MeshBasicMaterial({ color: new T.Color(0.3, 2.0, 0.8), toneMapped: false })), ledOff = () => LED_OFF || (LED_OFF = new T.MeshBasicMaterial({ color: new T.Color(2.2, 0.15, 0.1), toneMapped: false }));

  const ROOM_BOOST = { bridge: 2.2, blister: 1.5, quarters: 1.4, reactor: 1.3, galley: 1.15, council: 1.15 };      // TUNING session 7: fill per room when lit (the bridge, quarters and reactor read as black at the edges of the picture)
  const AMBK = 0.62;       // TUNING v0.9x: ambient and sky fill at eye height (the fixed cameras were far from the walls; close up, a flat fill washes the metal out)
  /* the light pool: the current room's key as a shadow spot, the nearest practicals as points, the lamp, an emergency red when dark */
  function updateLights(view, W, t, dt, vis) {
    const S = view.S, room = L.ROOMS[W.room], lit = Wd.roomLit(S, W.room), { key, pts, emerg, amb, hemi } = view;
    const X = W.pos.x, Z = W.pos.z;
    // key light of this room
    const kl = room.lights.find((l) => l.key) || room.lights[0];
    const flick = (l) => l.flick ? 1 - l.flick * (0.5 + 0.5 * Math.sin(t * 31 + l.x) * Math.sin(t * 7.3 + l.z)) * (Math.sin(t * 2.1 + l.x) > 0.2 ? 1 : 0.15) : 1;
    if (view.keyRoom !== W.room) { view.keyRoom = W.room; view.keyFade = 0; } view.keyFade = Math.min(1, (view.keyFade || 0) + dt / 0.6); const kfade = view.keyFade * view.keyFade * (3 - 2 * view.keyFade);
    if (kl && lit) { key.visible = true; key.position.set(kl.x, Math.min(kl.y, room.h - 0.1), kl.z); key.target.position.set(kl.x, 0, kl.z); key.color.setHex(kl.c); if (room.mood === 'amber') key.color.lerp(WHITE, 0.5); key.intensity = kl.i * (room.mood === 'amber' ? 2.3 : 4.0) * flick(kl) * kfade;   /* v0.5: amber corridors were one saturated orange; the key is cut toward white and the fill (below) goes cool so that form reads */ key.distance = Math.max(14, kl.d * 2); key.angle = 1.3; key.penumbra = 1.0; key.shadow.autoUpdate = true; } else { key.intensity = 0; key.shadow.autoUpdate = false; }      // v0.9x hitch: a light that turns visible or invisible changes the light COUNT and three recompiles every material in view (130 to 390 ms). Lights stay visible; an unused one has intensity 0 and its shadow map is not redrawn
    // practicals: the nearest of the rest in visible rooms, lit rooms only
    const cand = [];
    for (const id of vis) { const litR = Wd.roomLit(S, id); for (const l of L.ROOMS[id].lights) { if (!litR && !l.self) continue; if (l === kl && id === W.room) continue; cand.push({ id, l, d: Math.hypot(l.x - X, l.z - Z) + (id === W.room ? 0 : 6) }); } }
    cand.sort((a, b) => a.d - b.d);
    pts.forEach((p, i) => { const c = cand[i]; if (!c) { p.intensity = 0; return; } p.visible = true; p.position.set(c.l.x, c.l.y, c.l.z); p.color.setHex(c.l.c); if (L.ROOMS[c.id].mood === 'amber') p.color.lerp(WHITE, 0.45); p.intensity = c.l.i * (L.ROOMS[c.id].mood === 'amber' ? 1.7 : 2.7) * flick(c.l) * (c.l.em ? 0.25 + 0.75 * Math.max(0, Math.sin(t * 2.4 + c.l.x)) : 1); p.distance = Math.max(7, c.l.d * 1.5); });
    // haze: the air of the room you are in, thicker in the long corridors; far rooms fade into it (depth, and no hard edge where a door shows the next room)
    { const fg = view.scene.fog || (view.scene.fog = new T.FogExp2(0x10131a, 0.03)); const fc = _fc.setHex(lit ? (room.fog || 0x14161a) : 0x0a0a0c); fc.lerp(_fb, 0.55); fg.color.lerp(fc, Math.min(1, dt * 2)); const dn = (room.id.startsWith('ring') ? 0.046 : room.h > 5 ? 0.017 : 0.03) * (lit ? 1 : 1.3); fg.density += (dn - fg.density) * Math.min(1, dt * 2); }
    // when the room is dark
    if (!lit) { emerg.intensity = 4.2 + Math.sin(t * 3) * 1.2; emerg.position.set((room.x0 + room.x1) / 2, room.h - 0.4, (room.z0 + room.z1) / 2); emerg.distance = Math.max(room.x1 - room.x0, room.z1 - room.z0); } else emerg.intensity = 0;
    const lampOn = W.lamp && !W.hide, RB = lit ? (ROOM_BOOST[room.id] || 1) : 1; amb.intensity = (lit ? 1.1 : 0.34 + (lampOn ? 0.22 : 0)) * AMBK * RB; hemi.intensity = (lit ? 0.55 : 0.2 + (lampOn ? 0.1 : 0)) * AMBK * RB; amb.color.setHex(room.fog || 0x889098).lerp(new T.Color(0x9098b0), 0.7); if (room.mood === 'amber' && lit) { hemi.color.setHex(0x8aa6d6); hemi.intensity = 0.62 * AMBK; amb.color.lerp(new T.Color(0x8fa6d0), 0.5); } else hemi.color.setHex(0xaab8d0);
    // the hand lamp: a real spot, brighter in the dark, dying with its cell
  }
  /* the hand lamp: a real spot at the camera (a little right and low, aimed a hair behind the view so that it trails a turn), brighter in the dark, dying with its cell */
  function updateLamp(view, W, t, dt) {
    const { lamp, camera } = view, on = W.lamp && !W.hide, wob = W.lampT < 30 ? (view.reduced() ? 0.8 : 0.55 + 0.45 * Math.abs(Math.sin(t * 17))) : 1;
    if (!on) { lamp.intensity = 0; lamp.shadow.autoUpdate = false; return; }
    camera.updateMatrixWorld(); const fw = _v1.set(0, 0, -1).transformDirection(camera.matrixWorld), rt = _v2.set(1, 0, 0).transformDirection(camera.matrixWorld);
    const fp = view.fp; if (!fp.lampDir) fp.lampDir = fw.clone(); fp.lampDir.lerp(fw, Math.min(1, dt * 14)).normalize();
    lamp.position.copy(camera.position).addScaledVector(rt, 0.16).addScaledVector(_up, -0.14).addScaledVector(fw, 0.12);
    lamp.target.position.copy(lamp.position).addScaledVector(fp.lampDir, 6); lamp.intensity = 85 * wob; lamp.shadow.autoUpdate = true;
  }

  /* ---- helpers for the page ---- */
  function project(view, x, y, z, out) { const v = new T.Vector3(x, y, z).project(view.camera); out = out || {}; out.x = (v.x * 0.5 + 0.5) * view.st.w; out.y = (-v.y * 0.5 + 0.5) * view.st.h; out.on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; out.behind = v.z > 1; return out; }
  const ray = new (function () { return null; })();
  function floorPoint(view, px, py) {
    const T2 = T, r = new T2.Raycaster(), nd = new T2.Vector2((px / view.st.w) * 2 - 1, -(py / view.st.h) * 2 + 1); r.setFromCamera(nd, view.camera);
    const pl = new T2.Plane(new T2.Vector3(0, 1, 0), 0), out = new T2.Vector3(); return r.ray.intersectPlane(pl, out) ? { x: out.x, z: out.z } : null;
  }
  void ray;
  root.PassageScene = { create, project, floorPoint, CAST, SHIRT, LEGS };
})(window);
