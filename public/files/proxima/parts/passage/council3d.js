/* PROXIMA II: Passage. Mode B in 3D. Two views of one state:
   TABLE: the round table in the council chamber, the chair (you), seven department heads (Rocketbox, seated, name plates), and the
          motions as paper cards on the table. A tabled motion slides to the middle; the heads' leanings show over their heads.
   SHIP:  a plan cutaway of the whole ship (the same rooms as Mode A, drawn as a model), with labour crews as little figures in
          the rooms where their department works, and the flows (power, air, water, food, heat, radiation) as lines of beads whose
          speed and thickness follow the dials. Both are read from the same state S; nothing here changes a rule. */
(function (root) {
  'use strict';
  const L = root.PassageLayout, K = root.PassageKit, PR = root.PassageProps, PP = root.PassagePeople, D = root.PassageData, R = root.PassageRules;
  let T = null;
  const OX = 0, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const CX = 42, CZ = 1.75, SEATR = 2.75;
  const ORDER = ['nav', 'eng', 'sec', 'med', 'agro', 'edu', 'arc'];            // clockwise from the chair
  const DEPT_COL = { eng: '#d9902a', agro: '#6faa4a', med: '#e8efe9', sec: '#b34a3a', edu: '#c9a96a', arc: '#8a7ab0', nav: '#4a86c9' };
  const DEPT_ROOM = { eng: 'reactor', agro: 'garden', med: 'medbay', sec: 'ringB', edu: 'quarters', arc: 'archive', nav: 'bridge' };
  const FLOWS = {
    power: { name: 'Power', col: 0xffb347, pairs: [['reactor', 'workshop'], ['reactor', 'medbay'], ['reactor', 'council'], ['reactor', 'bridge'], ['reactor', 'galley'], ['reactor', 'archive'], ['reactor', 'garden']], dial: (S) => S.dials.power },
    air: { name: 'Air', col: 0x8fe0ff, pairs: [['garden', 'galley'], ['garden', 'quarters'], ['garden', 'archive'], ['garden', 'workshop'], ['workshop', 'medbay'], ['garden', 'bridge']], dial: (S) => S.dials.life },
    water: { name: 'Water', col: 0x4d8dff, pairs: [['workshop', 'garden'], ['garden', 'galley'], ['galley', 'medbay'], ['workshop', 'reactor']], dial: (S) => S.dials.life },
    food: { name: 'Food', col: 0x92d65a, pairs: [['garden', 'galley'], ['galley', 'quarters'], ['galley', 'medbay'], ['galley', 'council']], dial: (S) => S.dials.food },
    heat: { name: 'Heat', col: 0xff6a3a, pairs: [['reactor', 'workshop'], ['workshop', 'garden'], ['reactor', 'airlock']], dial: (S) => S.dials.power },
    rad: { name: 'Radiation', col: 0xc08aff, pairs: [['reactor', 'sealed'], ['reactor', 'ringC']], dial: (S) => 100 - S.dials.shield }
  };

  /* ---- the table prop, used in Mode A as well (the room is the same room) ---- */
  PR.P.ctable = (b, p) => {
    const T2 = T || K.T, wood = K.wood('#5a4332', 'ctable'), dark = K.plate('#1f2124', { dark: true }), brass = K.solid('#9a7a3a', 0.35, 0.9, 'brass');
    b.cyl(2.05, 2.05, 0.09, wood, 0, 0.7, 0, { seg: 56 }); b.cyl(2.1, 2.1, 0.03, brass, 0, 0.69, 0, { seg: 56 }); b.cyl(0.75, 0.75, 0.02, K.CACHE.ctinlay || (K.CACHE.ctinlay = inlay()), 0, 0.756, 0, { seg: 48 });
    b.cyl(0.55, 0.8, 0.7, dark, 0, 0.35, 0, { seg: 24 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.7; b.box(0.14, 0.7, 0.14, dark, Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3); }
    for (let k = 1; k <= 7; k++) { const a = Math.PI + k * Math.PI / 4, x = Math.cos(a) * (SEATR - 0.0), z = Math.sin(a) * SEATR; const g = new T2.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); b.g.add(g); const sb = new PR.Builder(g); PR.P.chair(sb, { arms: true, col: '#4a4f58' }); }
  };
  function inlay() {
    const c = K.cv(512), g = c.getContext('2d'); g.fillStyle = '#0a0e12'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#2a7aa0'; g.globalAlpha = 0.8; g.lineWidth = 2;
    for (let r = 40; r < 256; r += 54) { g.beginPath(); g.arc(256, 256, r, 0, 6.3); g.stroke(); } g.globalAlpha = 0.5; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(i * 0.3927) * 250, 256 + Math.sin(i * 0.3927) * 250); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = '#ff8a3c'; g.beginPath(); g.arc(256, 256, 7, 0, 6.3); g.fill(); g.fillStyle = '#9ec9e8'; g.font = '600 18px "Barlow Semi Condensed", sans-serif'; g.fillText('PROXIMA', 270, 252);
    const T2 = K.T; return new T2.MeshStandardMaterial({ map: K.tex(c), emissiveMap: K.tex(c), emissive: new T2.Color(0.18, 0.28, 0.35), roughness: 0.4, metalness: 0.2 });
  }

  const hash = K.hash;
  function create(view) {
    T = view.T; tmp = new T.Vector3(); const scene = view.scene, S = view.S, C = { view, heads: {}, plates: {}, cards: {}, stance: {}, pick: [], cam: { mode: 'table', focus: null, yaw: 0.0, pitch: 0.95, dist: 72, t: 0 }, flows: {}, flowOn: { power: true, air: true }, crews: [], tabled: null, hover: null, selRoom: null };
    // --- seats and heads
    const grp = new T.Group(); grp.visible = false; scene.add(grp); C.grp = grp;
    ORDER.forEach((d, i) => {
      const k = i + 1, a = Math.PI + k * Math.PI / 4, x = CX + Math.cos(a) * SEATR, z = CZ + Math.sin(a) * SEATR, face = Math.atan2(CX - x, CZ - z);
      const lead = S.lead[d] != null ? S.crew.find((c) => c.id === S.lead[d]) : null;
      const cast = root.PassageScene.CAST[d];
      const person = view.mk(d, { pose: 'sit' }); if (person) { person.group.position.set(x, 0, z); person.group.rotation.y = face; person.group.visible = true; grp.add(person.group); C.heads[d] = person; }
      // proxy for picking
      const pk = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 1.5, 8), new T.MeshBasicMaterial({ visible: false })); pk.position.set(x, 0.75, z); pk.userData.pick = { kind: 'head', id: d }; grp.add(pk); C.pick.push(pk);
      // name plate standing on the table in front of the seat
      const px = CX + Math.cos(a) * 1.55, pz = CZ + Math.sin(a) * 1.55, pl = new T.Mesh(new T.PlaneGeometry(0.36, 0.135), new T.MeshBasicMaterial({ map: K.plateTex([lead ? lead.name.toUpperCase() : D.DEPTS[d].name.toUpperCase(), D.DEPTS[d].short], {}), toneMapped: false, color: new T.Color(0.8, 0.8, 0.8) }));
      pl.position.set(px, 0.86, pz); pl.rotation.y = Math.atan2(x - px, z - pz); pl.rotation.x = -0.35; grp.add(pl); C.plates[d] = pl; void cast;
      const stand = new T.Mesh(new T.BoxGeometry(0.34, 0.05, 0.06), K.solid('#222', 0.5, 0.6, 'standblk')); stand.position.set(px, 0.79, pz); stand.rotation.y = pl.rotation.y; grp.add(stand);
      // stance sprite
      const sp = new T.Sprite(new T.SpriteMaterial({ map: stanceTex('?'), transparent: true, depthWrite: false, toneMapped: false })); sp.scale.set(0.42, 0.42, 1); sp.position.set(x, 2.0, z); sp.visible = false; grp.add(sp); C.stance[d] = sp;
    });
    // --- the cards
    const CARDS = [['law:ration', 'Rations'], ['law:shifts', 'Shifts'], ['law:births', 'Births'], ['law:law', 'Law'], ['law:rites', 'Rites'], ['labour', 'Labour'], ['research', 'Research'], ['accuse', 'Accusation'], ['burn', 'Burn plan']];
    C.cardIds = CARDS.map((c) => c[0]);
    CARDS.forEach(([id, name], i) => {
      const m = new T.MeshBasicMaterial({ map: K.cardTex(name, '', ''), toneMapped: false, color: new T.Color(0.78, 0.78, 0.76) });
      const c = new T.Mesh(new T.PlaneGeometry(0.28, 0.4), m); c.rotation.x = -Math.PI / 2; c.userData.pick = { kind: 'card', id }; c.userData.i = i;
      const a = Math.PI + (i - 4) * 0.115, rr = 1.3 + (i % 2) * 0.08; c.userData.home = new T.Vector3(CX + Math.cos(a) * rr, 0.772 + i * 0.0006, CZ + Math.sin(a) * rr); c.userData.homeRot = Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI / 2 * 0 + 0;
      c.position.copy(c.userData.home); c.rotation.z = -a + Math.PI; grp.add(c); C.cards[id] = c; C.pick.push(c);
    });
    // --- the ship cutaway
    const ship = new T.Group(); ship.position.set(OX, 0, 0); ship.visible = false; scene.add(ship); C.ship = ship; buildShip(C, ship);
    C.lights = { table: new T.Group() };
    C.setView = (v) => { C.cam.mode = v; };
    view.councilFrame = (dt, t) => frame(C, dt, t);
    C.show = (on) => show(C, on);
    C.sync = (ctx) => sync(C, ctx);
    C.pickAt = (px, py) => pickAt(C, px, py);
    return C;
  }
  function stanceTex(sym, col) {
    const key = 'stance' + sym + (col || ''); if (K.CACHE[key]) return K.CACHE[key]; const c = K.cv(128), g = c.getContext('2d'); g.fillStyle = col || '#141618'; g.beginPath(); g.arc(64, 64, 52, 0, 6.3); g.fill(); g.strokeStyle = '#e8e4d4'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#f2efe2'; g.font = '800 78px "Big Shoulders Stencil", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sym, 64, 70);
    return K.CACHE[key] = K.tex(c, { clamp: true });
  }

  /* ---- the cutaway ---- */
  function doorPoint(d) { return { x: d.x, z: d.z }; }
  function pathBetween(a, b) {
    const prev = { [a]: null }, q = [a]; while (q.length) { const u = q.shift(); if (u === b) break; for (const d of L.DOORS) { const v = d.a === u ? d.b : d.b === u ? d.a : null; if (v && !(v in prev)) { prev[v] = { u, d }; q.push(v); } } }
    if (!(b in prev)) return null; const pts = [], mids = []; let cur = b; const ra = L.ROOMS[a], rb = L.ROOMS[b];
    while (prev[cur]) { mids.unshift(prev[cur].d); cur = prev[cur].u; }
    const c = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }); pts.push(c(ra)); for (const d of mids) pts.push(doorPoint(d)); pts.push(c(rb)); return pts;
  }
  function buildShip(C, ship) {
    /* The cutaway is the real ship: the same rooms as Mode A, seen from above with everything over 1.45 m clipped away (a section
       through the decks). What is added here: invisible pick plates, a status outline on each room's floor, labels low enough to survive
       the cut, crews, flows and lockdown plates. */
    const T2 = T, Hs = {};
    C.outlines = {};
    for (const id of L.ROOM_IDS) {
      const r = L.ROOMS[id], w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      const m = new T2.Mesh(new T2.PlaneGeometry(w - 0.2, d - 0.2), new T2.MeshBasicMaterial({ visible: false })); m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.3, cz); m.userData.pick = { kind: 'room', id }; ship.add(m); C.pick.push(m); Hs[id] = m;
      // status outline: four thin emissive bars laid on the floor just inside the walls; the colour says how the room is doing
      const mat = new T2.MeshBasicMaterial({ color: 0x30385a, toneMapped: false, transparent: true, opacity: 0.9 }), og = new T2.Group();
      for (const [x, z, ww, dd] of [[cx, r.z0 + 0.32, w - 0.5, 0.1], [cx, r.z1 - 0.32, w - 0.5, 0.1], [r.x0 + 0.32, cz, 0.1, d - 0.5], [r.x1 - 0.32, cz, 0.1, d - 0.5]]) { const bar = new T2.Mesh(new T2.BoxGeometry(ww, 0.05, dd), mat); bar.position.set(x, 0.07, z); og.add(bar); }
      ship.add(og); C.outlines[id] = mat;
      const sp = new T2.Sprite(new T2.SpriteMaterial({ map: K.plateTex([r.name.toUpperCase().slice(0, 18), r.sign || ''], { paper: true }), transparent: true, depthTest: false, toneMapped: false })); sp.scale.set(2.6, 0.97, 1); sp.position.set(cx, 1.25, cz); sp.renderOrder = 10; ship.add(sp);
    }
    // outside: a hull silhouette ring around (dark backing slab so the model reads)
    const bg = new T2.Mesh(new T2.BoxGeometry(64, 0.1, 54), new T2.MeshBasicMaterial({ color: 0x06070d })); bg.position.set(24, -0.06, 20); bg.receiveShadow = true; ship.add(bg);
    C.rooms = Hs;
    // flows: tubes and beads per kind
    for (const k of Object.keys(FLOWS)) {
      const F = FLOWS[k], g = new T2.Group(), curves = []; g.visible = false; ship.add(g);
      F.pairs.forEach(([a, b], i) => {
        const pts = pathBetween(a, b); if (!pts) return; const y = 0.5 + Object.keys(FLOWS).indexOf(k) * 0.12 + (i % 3) * 0.02;
        const v = pts.map((p) => new T2.Vector3(p.x, y, p.z)); const curve = new T2.CatmullRomCurve3(v, false, 'catmullrom', 0.05); curves.push(curve);
        const tube = new T2.Mesh(new T2.TubeGeometry(curve, 48, 0.07, 6, false), new T2.MeshBasicMaterial({ color: F.col, transparent: true, opacity: 0.35, toneMapped: false })); tube.userData.flowTube = true; g.add(tube);
      });
      const nb = curves.length * 14, geo = new T2.BufferGeometry(); geo.setAttribute('position', new T2.BufferAttribute(new Float32Array(nb * 3), 3));
      const pts = new T2.Points(geo, new T2.PointsMaterial({ color: F.col, size: 0.42, map: K.softTex(), transparent: true, depthWrite: false, blending: T2.AdditiveBlending, toneMapped: false })); pts.frustumCulled = false; g.add(pts);
      C.flows[k] = { g, curves, pts, nb };
    }
    // lockdown plates and crews are placed by sync
    C.lockMeshes = {};
    for (const id of L.ROOM_IDS) { const r = L.ROOMS[id], lm = new T2.Mesh(new T2.PlaneGeometry(r.x1 - r.x0 - 0.3, r.z1 - r.z0 - 0.3), new T2.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false })); lm.rotation.x = -Math.PI / 2; lm.position.set((r.x0 + r.x1) / 2, 0.23, (r.z0 + r.z1) / 2); lm.visible = false; ship.add(lm); C.lockMeshes[id] = lm; }
    C.sel = new T2.Mesh(new T2.PlaneGeometry(1, 1), new T2.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false })); C.sel.rotation.x = -Math.PI / 2; C.sel.visible = false; ship.add(C.sel);
  }

  function show(C, on) {
    const v = C.view; v.setMode(on ? 'B' : 'A'); if (v.scene.fog) { if (on) v.scene.fog.density = 0; }       // v0.9x: the haze of the corridors belongs to walking if (!on && v.clip) v.clip.constant = 99; C.grp.visible = on; C.ship.visible = on && C.cam.mode === 'ship';
    for (const id in v.rooms) { v.rooms[id].group.visible = on ? (id === 'council') : v.visibleSet.has(id); for (const dd of Object.values(v.rooms[id].doors)) dd.g.visible = on ? (dd.dr.a === 'council' || dd.dr.b === 'council') : false; }
    if (v.player) v.player.group.visible = !on; v.npcs.forEach((n) => { n.group.visible = !on && v.visibleSet.has(n.room); }); for (const k in v.pres) v.pres[k].group.visible = false;
    for (const k in v.items) v.items[k].mesh.visible = false; v.spark.visible = false; v.lamp.intensity = 0; v.lamp.visible = false;
    if (on) { v.rooms.council.group.visible = true; const l = L.ROOMS.council.lights[0]; v.key.visible = true; v.key.position.set(CX, 4.05, CZ); v.key.target.position.set(CX, 0, CZ); v.key.color.setHex(0xffd6a0); v.key.intensity = 190; v.key.distance = 20; v.key.angle = 1.0; v.key.penumbra = 0.8; void l; v.amb.intensity = 0.55; v.hemi.intensity = 0.4; v.pts.forEach((p, i) => { p.visible = i < 2; p.intensity = i === 0 ? 14 : 8; p.color.setHex(i === 0 ? 0xffb86a : 0x7f9bff); p.position.set(i === 0 ? 38 : 46.8, i === 0 ? 2.4 : 1.8, i === 0 ? 6.8 : 1.75); p.distance = 12; }); v.emerg.intensity = 0; }
  }

  /* what the page tells us each frame (context) */
  function sync(C, ctx) {
    const S = C.view.S; ctx = ctx || {};
    // plates
    ORDER.forEach((d) => { const lead = S.lead[d] != null ? S.crew.find((c) => c.id === S.lead[d]) : null; const nm = lead ? lead.name.toUpperCase() : 'VACANT'; const pl = C.plates[d]; const key = nm + d; if (pl.userData.key !== key) { pl.userData.key = key; pl.material.map = K.plateTex([nm, D.DEPTS[d].short + (lead ? '  ' + D.FACTIONS[lead.faction].name.toUpperCase().slice(0, 9) : '')], {}); pl.material.needsUpdate = true; } });
    // cards: one line from the current state
    const cardSpec = {
      'law:ration': ['Rations', D.POLICIES.ration.opts[S.policy.ration], 'Food eaten and mood'], 'law:shifts': ['Shifts', D.POLICIES.shifts.opts[S.policy.shifts], 'Work done and fatigue'], 'law:births': ['Births', D.POLICIES.births.opts[S.policy.births], 'Growth against air and food'],
      'law:law': ['Law', D.POLICIES.law.opts[S.policy.law], 'Order and legitimacy'], 'law:rites': ['Rites', D.POLICIES.rites.opts[S.policy.rites], 'Calms rumour, costs a little'], labour: ['Labour', R.labourLeft(S) + ' free', 'Twelve points, seven departments'],
      research: ['Research', S.proj.length + ' of 3 labs', 'The Ship Science Tree'], accuse: ['Accusation', S.myst.solved ? 'sealed' : 'open', 'Name the cause. Wrong costs trust'], burn: ['Burn plan', S.burn.plan ? D.BURN[S.burn.plan].name : 'unset', 'The last seven years']
    };
    for (const id of C.cardIds) { const c = C.cards[id], sp = cardSpec[id], key = sp.join('|') + (ctx.tabled === id ? 't' : ''); if (c.userData.key !== key) { c.userData.key = key; c.material.map = K.cardTex(sp[0], sp[1], sp[2], { col: id.startsWith('law') ? '#2a3a4a' : id === 'accuse' ? '#6a2a22' : '#3a3a2a' }); c.material.needsUpdate = true; } }
    C.tabled = ctx.tabled || null; C.hover = ctx.hover || null;
    // stances over heads
    ORDER.forEach((d) => { const sp = C.stance[d], st = ctx.stance && ctx.stance[d]; if (!st) { sp.visible = false; return; } sp.visible = true; const sym = st.v > 0.15 ? '+' : st.v < -0.15 ? '-' : '0', col = st.v > 0.15 ? '#2a7a4a' : st.v < -0.15 ? '#8a2a22' : '#4a4a40'; if (sp.userData.k !== sym) { sp.userData.k = sym; sp.material.map = stanceTex(sym, col); sp.material.needsUpdate = true; } });
    // heads: faces toward the one who speaks
    // crews
    const want = []; for (const d of D.DEPT_IDS) for (let i = 0; i < (S.alloc[d] || 0); i++) want.push([d, i]);
    const key = want.map((w) => w.join('')).join(',');
    if (C.crewKey !== key) {
      C.crewKey = key; for (const m of C.crews) m.removeFromParent(); C.crews = [];
      const counts = {}; for (const [d, i] of want) {
        const r = L.ROOMS[DEPT_ROOM[d]], n = counts[d] = (counts[d] || 0) + 1, cols = 3, ix = (n - 1) % cols, iz = Math.floor((n - 1) / cols);
        const peg = new T.Group(); const col = new T.Color(DEPT_COL[d]); const body = new T.Mesh(new T.CapsuleGeometry(0.22, 0.6, 4, 10), new T.MeshStandardMaterial({ color: col, roughness: 0.6 })); body.position.y = 0.75; body.castShadow = true; const head = new T.Mesh(new T.SphereGeometry(0.2, 12, 10), new T.MeshStandardMaterial({ color: 0xd8bfa4, roughness: 0.7 })); head.position.y = 1.4; head.castShadow = true; peg.add(body, head);
        const cx = (r.x0 + r.x1) / 2 + (ix - 1) * 0.9 + (d === 'sec' ? 4 : 0), cz = (r.z0 + r.z1) / 2 + 0.9 + iz * 0.9; peg.position.set(cx, 0.2, cz); peg.userData.bob = hash(n * 7 + d.length) * 6; C.ship.add(peg); C.crews.push(peg);
      }
    }
    // lockdown and quarantine: from the world lock list
    const W = C.view.S.world; for (const id of L.ROOM_IDS) C.lockMeshes[id].visible = !!(W && W.lock && W.lock[id]);
    // the status of each room, as the colour of its floor outline: red locked down, amber with a crew, grey with no power, orange leaking, green well
    const Wd2 = root.PassageWorld; const crewRooms = new Set(); for (const d of D.DEPT_IDS) if ((S.alloc[d] || 0) > 0) crewRooms.add(DEPT_ROOM[d]);
    for (const id of L.ROOM_IDS) { const lk = !!(W && W.lock && W.lock[id]), dark = Wd2 && !Wd2.roomLit(S, id), leak = !!(W && W.leak === id); C.outlines[id].color.setHex(lk ? 0xff3a2a : dark ? 0x222840 : leak ? 0xff8a2a : crewRooms.has(id) ? 0xff8a3c : 0x3fae82); }
    // selected room
    if (ctx.selRoom && L.ROOMS[ctx.selRoom]) { const r = L.ROOMS[ctx.selRoom]; C.sel.visible = true; C.sel.position.set((r.x0 + r.x1) / 2, 0.24, (r.z0 + r.z1) / 2); C.sel.scale.set(r.x1 - r.x0 - 0.2, r.z1 - r.z0 - 0.2, 1); } else C.sel.visible = false;
    for (const k of Object.keys(FLOWS)) C.flows[k].g.visible = !!(ctx.flows ? ctx.flows[k] : C.flowOn[k]);
    if (ctx.view && ctx.view !== C.cam.mode) C.cam.mode = ctx.view; C.cam.focus = ctx.focus || null;
    C.ship.visible = C.cam.mode === 'ship'; C.grp.visible = true;
    const shipMode = C.cam.mode === 'ship'; for (const id of L.ROOM_IDS) { const rb = C.view.rooms[id] || (shipMode ? C.view.buildRoom(id) : null); if (rb) { rb.group.visible = shipMode || id === 'council'; for (const dd of Object.values(rb.doors)) dd.g.visible = shipMode || dd.dr.a === 'council' || dd.dr.b === 'council'; } }
    if (C.view.clip) C.view.clip.constant = shipMode ? 1.45 : 99;
    C.view.scene.background = K.skyTex();
  }

  function frame(C, dt, t) {
    const v = C.view, cam = v.camera, S = v.S, c = C.cam; c.t += dt;
    // heads breathe, nod to the speaker
    for (const d of ORDER) { const h = C.heads[d]; if (h) PP.tick(h, dt, 0, { pose: 'sit' }); }
    // cards: hover lift, tabled slide
    for (const id of C.cardIds) { const cd = C.cards[id], home = cd.userData.home; const tgt = C.tabled === id ? new T.Vector3(CX - 0.1, 0.79, CZ) : home; const lift = (C.hover === id ? 0.06 : 0) + (C.tabled === id ? 0.01 : 0); cd.position.x = lerp(cd.position.x, tgt.x, Math.min(1, dt * 6)); cd.position.z = lerp(cd.position.z, tgt.z, Math.min(1, dt * 6)); cd.position.y = lerp(cd.position.y, tgt.y + lift, Math.min(1, dt * 10)); }
    if (c.mode === 'ship') {
      // orbit about the middle of the ship
      const tg = new T.Vector3(OX + 19, 0, 17.5), yaw = c.yaw, pitch = c.pitch, dist = c.dist; cam.fov = lerp(cam.fov, 42, Math.min(1, dt * 4)); cam.updateProjectionMatrix();
      const p = new T.Vector3(tg.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, tg.z + Math.cos(yaw) * Math.cos(pitch) * dist); cam.position.lerp(p, Math.min(1, dt * 4)); cam.lookAt(tg);
      v.key.visible = true; v.key.position.set(OX + 19, 70, 17.5); v.key.target.position.set(OX + 19, 0, 17.5); v.key.intensity = 14000; v.key.distance = 200; v.key.angle = 0.9; v.key.penumbra = 0.6; v.key.color.setHex(0xfff1dc); v.key.shadow.camera.far = 200; v.amb.intensity = 1.0; v.hemi.intensity = 0.7;
      v.pts.forEach((p2) => { p2.visible = false; });
      for (const k of Object.keys(FLOWS)) { const F = FLOWS[k], f = C.flows[k]; if (!f.g.visible) continue; const val = clamp(F.dial(S), 0, 100), good = k === 'rad' ? 100 - val : val; const speed = 0.012 + 0.035 * good / 100, arr = f.pts.geometry.attributes.position; let n = 0; const per = 14;
        f.curves.forEach((cv2, ci) => { for (let b = 0; b < per; b++) { const u = (b / per + t * speed + ci * 0.17) % 1; cv2.getPoint(u, tmp); arr.setXYZ(n++, tmp.x, tmp.y + 0.05, tmp.z); } }); arr.needsUpdate = true;
        f.pts.material.size = 0.3 + 0.35 * (k === 'rad' ? val : good) / 100; f.pts.material.color.setHex(good < 30 ? (Math.sin(t * 9) > 0 ? 0xff4a38 : F.col) : F.col); f.g.children.forEach((m) => { if (m.userData.flowTube) { m.material.opacity = 0.18 + 0.3 * good / 100; m.material.color.setHex(good < 30 ? 0xaa3322 : F.col); } }); }
      C.crews.forEach((p2) => { p2.position.y = 0.2 + Math.abs(Math.sin(t * 2 + p2.userData.bob)) * 0.05; });
    } else {
      // the table: the chair's view, drifting a little; a head close-up on request
      const cc = L.ROOMS.council.councilCam, foc = c.focus && C.heads[c.focus] ? C.heads[c.focus].group.position : null;
      let p, tg, fov;
      if (foc) { const a = Math.atan2(foc.x - CX, foc.z - CZ); p = new T.Vector3(foc.x - Math.sin(a) * 1.7 - Math.cos(a) * 0.4, 1.35, foc.z - Math.cos(a) * 1.7 + Math.sin(a) * 0.4); tg = new T.Vector3(foc.x, 1.15, foc.z); fov = 34; }
      else { p = new T.Vector3(cc.p[0] + Math.sin(c.t * 0.2) * 0.12, cc.p[1] + Math.sin(c.t * 0.27) * 0.05, cc.p[2] + Math.cos(c.t * 0.17) * 0.1); tg = new T.Vector3(cc.t[0], cc.t[1] - 0.05, cc.t[2]); fov = 58; }
      cam.position.lerp(p, Math.min(1, dt * 3)); C.look = (C.look || tg.clone()).lerp(tg, Math.min(1, dt * 3)); cam.lookAt(C.look); cam.fov = lerp(cam.fov, fov, Math.min(1, dt * 3)); cam.updateProjectionMatrix();
      v.key.position.set(CX, 4.05, CZ); v.key.target.position.set(CX, 0, CZ); v.key.intensity = 190; v.key.distance = 20; v.key.angle = 1.0; v.key.penumbra = 0.8; v.key.color.setHex(0xffd6a0); v.amb.intensity = 0.55; v.hemi.intensity = 0.4; v.key.shadow.camera.far = 24;
      v.pts.forEach((p2, i) => { p2.visible = i < 2; p2.intensity = i === 0 ? 14 : 8; p2.color.setHex(i === 0 ? 0xffb86a : 0x7f9bff); p2.position.set(i === 0 ? 38 : 46.8, i === 0 ? 2.4 : 1.8, i === 0 ? 6.8 : 1.75); p2.distance = 12; });
    }
  }
  let tmp = null;

  function pickAt(C, px, py) {
    const v = C.view, T2 = T, r = new T2.Raycaster(), nd = new T2.Vector2((px / v.st.w) * 2 - 1, -(py / v.st.h) * 2 + 1); r.setFromCamera(nd, v.camera);
    const list = C.pick.filter((m) => m.parent && m.parent.visible); const hit = r.intersectObjects(list, false)[0]; return hit ? hit.object.userData.pick : null;
  }
  /* the stance of a head on a motion: the faction's taste for the change, plus the department's own interest */
  function stance(S, motion) {
    const out = {};
    for (const d of D.DEPT_IDS) {
      const lead = S.lead[d] != null ? S.crew.find((c) => c.id === S.lead[d]) : null; let v = 0;
      if (motion && motion.kind === 'law') { const F = lead ? D.FACTIONS[lead.faction] : null, i = D.POLICY_IDS.indexOf(motion.key), dir = motion.to - S.policy[motion.key]; v = F ? F.taste[i] * Math.sign(dir) : 0; if (motion.key === 'ration' && d === 'agro') v += 0.2 * dir; if (motion.key === 'shifts' && d === 'eng') v += 0.2 * dir; if (motion.key === 'births' && d === 'med') v -= 0.1 * dir; if (motion.key === 'law' && d === 'sec') v += 0.25 * dir; if (motion.key === 'rites' && d === 'arc') v += 0.3 * dir; if (lead) v += (lead.loy - 50) / 250; }
      out[d] = { v: Math.round(v * 100) / 100, name: lead ? lead.name : null };
    }
    return out;
  }
  root.PassageCouncil = { create, stance, ORDER, FLOWS, DEPT_COL, DEPT_ROOM, OX, CX, CZ };
})(window);
