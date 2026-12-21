/* PROXIMA II: Passage. Builds each room of layout.js as a 3D set: floor, ceiling, walls with door gaps and windows to space,
   door frames and sliding leaves, ceiling fittings with their fixtures, the props (props.js), light shafts and dust. Static meshes are
   merged per material, so a room is a few dozen draw calls. The light itself is a pool of real lights moved by scene.js; here are only
   the fixtures and the data. Pictures only. */
(function (root) {
  'use strict';
  const K = root.PassageKit, PR = root.PassageProps, L = root.PassageLayout;
  let T = null, merge = null;
  const DH = 2.3, W2 = L.WALL / 2, RAD = Math.PI / 180;

  function setup(lib) { T = lib.T; merge = lib.mergeGeometries; PR.setup(lib); }

  /* ---- merge: bake every static mesh of a group into one mesh per material ---- */
  function mergeStatic(group) {
    group.updateMatrixWorld(true); const by = new Map(), keep = [];
    group.traverse((o) => {
      if (!o.isMesh) return; if (o.userData.dyn || o.userData.keep || (o.parent && o.parent.userData.dyn)) { keep.push(o); return; }
      const key = o.material.uuid + (o.castShadow ? 'c' : 'n') + (o.receiveShadow ? 'r' : 'n'); let e = by.get(key); if (!e) by.set(key, e = { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [], list: [] });
      e.list.push(o);
    });
    const out = new T.Group();
    for (const e of by.values()) {
      const geos = e.list.map((o) => { let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (g.index) g = g.toNonIndexed(); return g; });
      let mg = null; try { mg = merge(geos, false); } catch (err) { console.warn('merge failed', err); }
      if (!mg) continue; const m = new T.Mesh(mg, e.mat); m.castShadow = e.cast; m.receiveShadow = e.recv; m.matrixAutoUpdate = false; out.add(m);
      for (const o of e.list) { o.geometry.dispose && 0; o.removeFromParent(); }
    }
    // remove now-empty groups left behind, keep dynamic ones
    group.add(out); return out;
  }

  /* ---- the shell ---- */
  const WALL_TILE = 2.2;      // TUNING (session 15): metres per wall texture (was 3): the same photograph at 1.36 times the texel density reads as finer rust at 0.5 m (kit.js standard wall: tile 2.2, seams to match)
  const wallBox = (b, mats, w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d); K.boxUV(g, w, h, d, WALL_TILE, x * 0.37, y / WALL_TILE); const m = new T.Mesh(g, mats.wall); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; b.add(m); return m; };
  function edgeWall(group, mats, room, edge, openings) {
    // edge: 'n' (z0), 's' (z1), 'w' (x0), 'e' (x1). The slab lies inside the room's rectangle, from the edge to 0.1 m in.
    const horiz = edge === 'n' || edge === 's', len = horiz ? room.x1 - room.x0 : room.z1 - room.z0, a0 = horiz ? room.x0 : room.z0, c = edge === 'n' ? room.z0 : edge === 's' ? room.z1 : edge === 'w' ? room.x0 : room.x1;
    const inward = edge === 'n' || edge === 'w' ? 1 : -1, cc = c + inward * W2 * 0.5 * 1.0;       // slab centre line (0.1 thick: W2)
    const ops = openings.slice().sort((p, q) => p.a - q.a), h = room.h; let at = a0;
    const seg = (s, e, y0, y1) => { if (e - s < 0.01 || y1 - y0 < 0.01) return; const mid = (s + e) / 2, w = e - s, hh = y1 - y0; if (horiz) wallBox(group, mats, w, hh, W2, mid, y0, cc); else wallBox(group, mats, W2, hh, w, cc, y0, mid); };
    for (const o of ops) { seg(at, o.a, 0, h); seg(o.a, o.b, 0, o.y0); seg(o.a, o.b, o.y1, h); at = Math.max(at, o.b); }
    seg(at, a0 + len, 0, h);
    return { horiz, cc, inward };
  }

  function buildRoom(room, extra) {
    const group = new T.Group(); group.name = room.id; const mats = K.standard(room.mood); const h = room.h;
    const w = room.x1 - room.x0, d = room.z1 - room.z0, cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2;
    // floor and ceiling at true scale: the texture is 3 m
    const fg = new T.PlaneGeometry(w, d); K.planeUV(fg, w, d, 3, room.x0 / 3, -room.z0 / 3); const fl = new T.Mesh(fg, mats.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0, cz); fl.receiveShadow = true; group.add(fl);
    const cg = new T.PlaneGeometry(w, d); K.planeUV(cg, w, d, 1.7, room.x0 / 1.7, room.z0 / 1.7); const ce   /* v0.5: a 1.7 m repeat (was 3 m): the wake shot looks straight up at it and the stains were giant ovals */ = new T.Mesh(cg, mats.ceil); ce.rotation.x = Math.PI / 2; ce.position.set(cx, h, cz); ce.receiveShadow = true; group.add(ce);
    // openings: doors from L.DOORS, windows from the props
    const ops = { n: [], s: [], w: [], e: [] }, doors = [];
    for (const dr of L.DOORS) {
      if (dr.a !== room.id && dr.b !== room.id) continue; const half = dr.w / 2;
      if (dr.axis === 'v') { const edge = Math.abs(dr.x - room.x0) < 0.01 ? 'w' : 'e'; ops[edge].push({ a: dr.z - half, b: dr.z + half, y0: DH, y1: h, door: dr.id }); }
      else { const edge = Math.abs(dr.z - room.z0) < 0.01 ? 'n' : 's'; ops[edge].push({ a: dr.x - half, b: dr.x + half, y0: DH, y1: h, door: dr.id }); }
    }
    const wins = [];
    for (const p of room.props) if (p.t === 'window') {
      const dN = Math.abs(p.z - room.z0), dS = Math.abs(p.z - room.z1), dW = Math.abs(p.x - room.x0), dE = Math.abs(p.x - room.x1), m = Math.min(dN, dS, dW, dE), edge = m === dN ? 'n' : m === dS ? 's' : m === dW ? 'w' : 'e';
      const horiz = edge === 'n' || edge === 's', mid = horiz ? p.x : p.z; ops[edge].push({ a: mid - p.w / 2, b: mid + p.w / 2, y0: p.y, y1: Math.min(h - 0.05, p.y + p.h), win: p }); wins.push({ p, edge });
    }
    // an opening that is cut from the full-height slab leaves wall below and above; doors have no wall below
    for (const e of ['n', 's', 'w', 'e']) {
      // doors: opening runs from 0 to DH, so remove the lower slab: model as y0 = 0 for the "below" part
      const lst = ops[e].map((o) => o.door ? { a: o.a, b: o.b, y0: 0, y1: DH } : o);
      edgeWall(group, mats, room, e, lst);
      // wall above the door heads (DH..h) is built by the segment above (y1..h): doors set y1 = DH so it is covered
    }
    // vertical ribs, a baseboard and a rail: structure and a sense of scale
    const trim = mats.trim, rib = (x, z, ax) => { const g = new T.BoxGeometry(ax ? 0.14 : 0.24, h, ax ? 0.24 : 0.14); K.boxUV(g, ax ? 0.14 : 0.24, h, ax ? 0.24 : 0.14, 2); const m = new T.Mesh(g, trim); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; group.add(m); };
    const ribGap = room.id.startsWith('ring') ? 3 : 4;
    for (let x = room.x0 + ribGap; x < room.x1 - 1; x += ribGap) { if (!ops.n.some((o) => x > o.a - 0.2 && x < o.b + 0.2)) rib(x, room.z0 + W2 + 0.05, true); if (!ops.s.some((o) => x > o.a - 0.2 && x < o.b + 0.2)) rib(x, room.z1 - W2 - 0.05, true); }
    for (let z = room.z0 + ribGap; z < room.z1 - 1; z += ribGap) { if (!ops.w.some((o) => z > o.a - 0.2 && z < o.b + 0.2)) rib(room.x0 + W2 + 0.05, z, false); if (!ops.e.some((o) => z > o.a - 0.2 && z < o.b + 0.2)) rib(room.x1 - W2 - 0.05, z, false); }
    const baseboard = (e) => { const horiz = e === 'n' || e === 's', len = horiz ? w : d, c = e === 'n' ? room.z0 + W2 + 0.04 : e === 's' ? room.z1 - W2 - 0.04 : e === 'w' ? room.x0 + W2 + 0.04 : room.x1 - W2 - 0.04; const a0 = horiz ? room.x0 : room.z0; let at = a0; const list = ops[e].filter((o) => o.door || o.y0 < 0.3).sort((p, q) => p.a - q.a); const seg = (s, t) => { if (t - s < 0.05) return; const ln = t - s, mid = (s + t) / 2; for (const [yy, hh, dd] of [[0, 0.16, 0.07], [1.12, 0.07, 0.05]]) { const g = new T.BoxGeometry(horiz ? ln : dd, hh, horiz ? dd : ln); K.boxUV(g, horiz ? ln : dd, hh, horiz ? dd : ln, 2); const m = new T.Mesh(g, trim); m.position.set(horiz ? mid : c, yy + hh / 2, horiz ? c : mid); m.castShadow = m.receiveShadow = true; group.add(m); } }; for (const o of list) { seg(at, o.a); at = o.b; } seg(at, a0 + len); void len; };
    for (const e of ['n', 's', 'w', 'e']) baseboard(e);
    // ceiling beams across the short way
    const beamGap = 3, across = w >= d;
    for (let t = (across ? room.x0 : room.z0) + beamGap; t < (across ? room.x1 : room.z1) - 1; t += beamGap) { const g = new T.BoxGeometry(across ? 0.2 : w, 0.22, across ? d : 0.2); K.boxUV(g, across ? 0.2 : w, 0.22, across ? d : 0.2, 2); const m = new T.Mesh(g, trim); m.position.set(across ? t : cx, h - 0.11, across ? cz : t); m.castShadow = m.receiveShadow = true; group.add(m); }

    // windows: frame, mullions, a thin pane
    for (const { p, edge } of wins) {
      const horiz = edge === 'n' || edge === 's', face = edge === 'n' ? room.z0 + W2 : edge === 's' ? room.z1 - W2 : edge === 'w' ? room.x0 + W2 : room.x1 - W2, mid = horiz ? p.x : p.z, y = p.y + p.h / 2, fr = K.plate('#2b2e31', { dark: true });
      const bx = (ww, hh, dd, a, yy) => { const g = new T.BoxGeometry(horiz ? ww : dd, hh, horiz ? dd : ww); K.boxUV(g, horiz ? ww : dd, hh, horiz ? dd : ww, 1.5); const m = new T.Mesh(g, fr); m.position.set(horiz ? a : face, yy, horiz ? face : a); m.castShadow = m.receiveShadow = true; group.add(m); };
      const sgn = edge === 'n' || edge === 'w' ? 1 : -1; void sgn;
      bx(p.w + 0.24, 0.12, 0.18, mid, p.y - 0.04); bx(p.w + 0.24, 0.12, 0.18, mid, p.y + p.h + 0.04); bx(0.12, p.h, 0.18, mid - p.w / 2 - 0.0, y); bx(0.12, p.h, 0.18, mid + p.w / 2, y);
      const n = Math.max(1, Math.round(p.w / 2.4)); for (let i = 1; i < n; i++) bx(0.07, p.h, 0.1, mid - p.w / 2 + i * p.w / n, y);
      bx(p.w, 0.06, 0.1, mid, y);
      const pane = new T.Mesh(new T.PlaneGeometry(horiz ? p.w : p.h, horiz ? p.h : p.w), new T.MeshPhysicalMaterial({ color: 0x9ab4c4, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.06, depthWrite: false, clearcoat: 1 }));
      void pane;   // the pane is left out on purpose: the stars are seen directly; only the frame is drawn
    }

    // doors: frame always, leaf as two sliding halves (dynamic)
    const doorRefs = {};
    for (const dr of L.DOORS) {
      if (dr.a !== room.id) continue;                       // each door is built once, by its first room
      const horiz = dr.axis === 'h', c = horiz ? dr.z : dr.x, mid = horiz ? dr.x : dr.z, half = dr.w / 2, fr = K.plate('#3a3e42', { dark: true, wear: 0.6 }), sg = new T.Group(); sg.position.set(horiz ? mid : c, 0, horiz ? c : mid);
      const bx = (ww, hh, dd, a, yy, g2) => { const g = new T.BoxGeometry(horiz ? ww : dd, hh, horiz ? dd : ww); K.boxUV(g, horiz ? ww : dd, hh, horiz ? dd : ww, 1.5); const m = new T.Mesh(g, g2 || fr); m.position.set(horiz ? a : 0, yy, horiz ? 0 : a); m.castShadow = m.receiveShadow = true; m.userData.keep = true; sg.add(m); return m; };      // v0.9x: the whole door stays its own group (scene.js shows it when either room is drawn)
      bx(0.16, DH, 0.34, -half - 0.05, DH / 2); bx(0.16, DH, 0.34, half + 0.05, DH / 2); bx(dr.w + 0.34, 0.2, 0.34, 0, DH + 0.06);
      // hazard chevrons on the frame head
      const hz = K.signTex('', '', {}); void hz;
      const leafMat = K.plate(dr.lock && dr.lock.card ? '#7f6a3a' : dr.state === 'jammed' ? '#5a4a3a' : '#59636c', { wear: 1.0 });
      const halves = [];
      for (const sgn of [-1, 1]) {
        const g = new T.Group(); const hw = half; const bxl = (ww, hh, dd, a, yy, mt) => { const gg = new T.BoxGeometry(horiz ? ww : dd, hh, horiz ? dd : ww); K.boxUV(gg, horiz ? ww : dd, hh, horiz ? dd : ww, 1.5); const m = new T.Mesh(gg, mt || leafMat); m.position.set(horiz ? a : 0, yy, horiz ? 0 : a); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
        bxl(hw, DH - 0.04, 0.07, sgn * hw / 2, DH / 2); bxl(hw - 0.1, 0.12, 0.09, sgn * hw / 2, 0.5, fr); bxl(hw - 0.1, 0.12, 0.09, sgn * hw / 2, 1.6, fr);
        g.userData.dyn = true; g.userData.sgn = sgn; g.userData.hw = hw; sg.add(g); halves.push(g); g.children.forEach((m) => { m.userData.keep = true; });
      }
      // status lamp above the door, both faces
      const lamp = new T.Mesh(new T.BoxGeometry(horiz ? 0.22 : 0.05, 0.1, horiz ? 0.05 : 0.22), new T.MeshBasicMaterial({ color: 0x66ff99, toneMapped: false })); lamp.position.set(0, DH + 0.06, 0); lamp.userData.keep = true; lamp.userData.dyn = true; sg.add(lamp);
      const sign = new T.Mesh(new T.PlaneGeometry(0.9, 0.22), new T.MeshStandardMaterial({ map: K.signTex(L.ROOMS[dr.b].name.toUpperCase().slice(0, 22), null, { bg: '#cfc9b2' }), roughness: 0.6 })); sign.position.set(horiz ? 0 : -0.175, DH + 0.28, horiz ? -0.175 : 0); sign.rotation.y = horiz ? Math.PI : -Math.PI / 2; sign.userData.keep = true; sg.add(sign);
      const sign2 = new T.Mesh(new T.PlaneGeometry(0.9, 0.22), new T.MeshStandardMaterial({ map: K.signTex(L.ROOMS[dr.a].name.toUpperCase().slice(0, 22), null, { bg: '#cfc9b2' }), roughness: 0.6 })); sign2.position.set(horiz ? 0 : 0.175, DH + 0.28, horiz ? 0.175 : 0); sign2.rotation.y = horiz ? 0 : Math.PI / 2; sign2.userData.keep = true; sg.add(sign2);
      doorRefs[dr.id] = { halves, lamp, g: sg, dr, open: dr.state === 'open' ? 1 : 0 };
      group.add(sg);
    }

    // props
    const refs = { fuse: null, cams: {}, drips: [], ring: null, pods: [] }, dynProps = [];
    room.props.forEach((p) => {
      const fn = PR.P[p.t]; if (!fn) return; const pg = new T.Group(); pg.position.set(p.x, 0, p.z); pg.rotation.y = (p.r || 0) * RAD; const b = new PR.Builder(pg);
      fn(b, p); group.add(pg);
      for (const rf of b.refs) { if (rf.k === 'fuseleds') refs.fuse = rf.leds; if (rf.k === 'cam') refs.cams[rf.id] = rf.node; }
      pg.traverse((o) => { if (o.userData.drip) refs.drips.push(o); if (o.userData.reactorRing) refs.ring = o; if (o.userData.dyn && o.parent && o.parent.userData && o.parent.parent === pg) { /* lid etc */ } });
      if (p.t === 'pod') refs.pods.push(pg);
    });
    // ceiling fixtures at each practical light
    for (const lt of room.lights) {
      if (lt.win || lt.y < h - 0.6) continue; const along = w >= d; const fg2 = new T.Group(); fg2.position.set(lt.x, lt.y, lt.z);
      const hs = new T.Mesh(new T.BoxGeometry(along ? 1.0 : 0.26, 0.07, along ? 0.26 : 1.0), K.plate('#2b2d2f', { dark: true })); hs.position.y = 0.04; hs.castShadow = false; fg2.add(hs);
      const hex = '#' + (new T.Color(lt.c).multiplyScalar(1).getHexString()); const em = new T.Mesh(new T.BoxGeometry(along ? 0.9 : 0.14, 0.02, along ? 0.14 : 0.9), K.emit(hex, 1.35, 'fx' + hex)); em.position.y = -0.003; fg2.add(em); group.add(fg2); lt._fx = em;
    }
    // light shafts: from the window into the room, and a faint cone under the key light
    const shafts = [];
    for (const { p, edge } of wins) { const wl0 = room.lights.find((l) => l.win); if (wl0 && ((wl0.c >> 16) & 255) < (wl0.c & 255)) continue; const horiz = edge === 'n' || edge === 's', sgn = edge === 'n' || edge === 'w' ? 1 : -1, len = 4.6; const wl = room.lights.find((l) => l.win), sh = shaft(p.w * 0.85, p.h * 0.8, len, wl ? wl.c : 0xff8a58, 0.032); sh.position.set(horiz ? p.x : p.x + sgn * len / 2 * 0.0, p.y + p.h / 2, horiz ? p.z : p.z); sh.userData.edge = edge; orientShaft(sh, edge, len, p); group.add(sh); shafts.push(sh); }
    // dust motes and steam (v0.9x: vents breathe, and the ring corridors leak a little overhead)
    const dust = dustPoints(room); group.add(dust);
    const steam = steamPoints(room); if (steam) group.add(steam);
    const out = mergeStatic(group);
    return { id: room.id, group, doors: doorRefs, refs, shafts, dust, steam, room, merged: out };
  }
  function shaft(w, hgt, len, col, op) {
    const g = new T.BoxGeometry(w, hgt, len, 1, 1, 1), c = K.cv(4, 64), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    const m = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, map: K.tex(c, { clamp: true }), toneMapped: false });
    const mesh = new T.Mesh(g, m); mesh.castShadow = false; mesh.userData.keep = true; mesh.userData.dyn = true; mesh.renderOrder = 4; return mesh;
  }
  function orientShaft(sh, edge, len, p) {
    // the box's long axis is z; rotate so it extends from the window into the room, and tilt a little toward the floor
    const dirs = { n: [0, 0, 1], s: [0, 0, -1], w: [1, 0, 0], e: [-1, 0, 0] }, dv = dirs[edge];
    sh.rotation.y = Math.atan2(dv[0], dv[2]); sh.position.x += dv[0] * len / 2; sh.position.z += dv[2] * len / 2; sh.rotation.x = 0; sh.position.y = Math.max(0.6, p.y + p.h * 0.35);
    sh.userData.tilt = 1;
  }
  /* steam: soft puffs that rise from each vent and from a few leaking joints under the ceiling, all moved in the vertex shader (no per-frame cost but one uniform). MODEL: looks only. */
  let STEAMU = { value: 0 };
  function steamPoints(room) {
    const em = [], R = K.rng(room.x0 * 7 + room.z0 * 3 + 5);
    for (const p of room.props) if (p.t === 'vent') { const a = (p.r || 0) * RAD; em.push([p.x + Math.sin(a) * 0.12, p.kind === 'duct' ? 0.9 : 0.3, p.z + Math.cos(a) * 0.12, Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.55]); }
    if (room.id.startsWith('ring') || room.id === 'airlock' || room.id === 'workshop') { const n = room.id.startsWith('ring') ? 2 : 1; for (let i = 0; i < n; i++) { const x = room.x0 + (room.x1 - room.x0) * (0.25 + 0.5 * R() + i * 0.0), z = room.z0 + 0.5 + R() * (room.z1 - room.z0 - 1); em.push([x, room.h - 0.35, z, 0, 0, 1.0]); } }
    if (!em.length) return null; const per = 14, n = em.length * per, pos = new Float32Array(n * 3), dir = new Float32Array(n * 4), seed = new Float32Array(n);
    let k = 0; for (const e of em) for (let i = 0; i < per; i++) { pos[k * 3] = e[0]; pos[k * 3 + 1] = e[1]; pos[k * 3 + 2] = e[2]; dir[k * 4] = e[3]; dir[k * 4 + 1] = e[4]; dir[k * 4 + 2] = e[5]; dir[k * 4 + 3] = e[1] > room.h - 0.5 ? -1 : 1; seed[k] = i / per + R() * 0.05; k++; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aDir', new T.BufferAttribute(dir, 4)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 1));
    const m = new T.ShaderMaterial({ uniforms: { uT: STEAMU, uCol: { value: new T.Color(0x7d858c) } }, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'uniform float uT; attribute vec4 aDir; attribute float aSeed; varying float vA; void main(){ float ph=fract(uT*0.11*aDir.z+aSeed+aDir.x*3.1+position.x*0.37); float up=aDir.w; vec3 p=position+vec3(aDir.x*ph*1.6+sin(uT*0.7+aSeed*40.0)*0.15*ph, up*(ph*1.3-(up<0.0?0.0:0.0)), aDir.y*ph*1.6+cos(uT*0.6+aSeed*31.0)*0.15*ph); if(up<0.0) p.y-=ph*ph*0.9; vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; float sz=(0.35+ph*1.5); gl_PointSize=min(110.0, sz*projectionMatrix[1][1]*0.5*3.0*500.0/max(0.2,-mv.z)); vA=sin(3.14159*ph)*0.15*smoothstep(0.5,1.6,-mv.z); }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c)*2.0; float a=smoothstep(1.0,0.0,d); a*=a; gl_FragColor=vec4(uCol,a*vA); }' });
    const pts = new T.Points(g, m); pts.frustumCulled = false; pts.userData.keep = true; pts.userData.dyn = true; pts.renderOrder = 5; pts.userData.steam = true; return pts;
  }
  const steamTick = (t) => { STEAMU.value = t; };
  function dustPoints(room) {
    const n = Math.round((room.x1 - room.x0) * (room.z1 - room.z0) * 0.55 + 20), pos = new Float32Array(n * 3), R = K.rng(room.x0 * 17 + room.z0 * 5 + 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = room.x0 + 0.3 + R() * (room.x1 - room.x0 - 0.6); pos[i * 3 + 1] = 0.3 + R() * (room.h - 0.5); pos[i * 3 + 2] = room.z0 + 0.3 + R() * (room.z1 - room.z0 - 0.6); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); const m = new T.PointsMaterial({ color: 0xffe2bd, size: 0.035, map: K.softTex(), transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true, blending: T.AdditiveBlending, toneMapped: false });
    m.onBeforeCompile = (sh) => {      // v0.41: a mote near the lens was a 20 px blob. Cap the size and fade out what is nearer than 2 m (MODEL: looks only)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_PointSize = min(gl_PointSize, 4.0); vFade = smoothstep(1.0, 2.6, -mvPosition.z);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a *= vFade;');
    }; m.customProgramCacheKey = () => 'dustcap';
    const pts = new T.Points(g, m); pts.userData.keep = true; pts.userData.dyn = true; pts.userData.seed = R(); pts.frustumCulled = false; return pts;
  }

  /* ---- pickups, small and distinct ---- */
  function itemMesh(it) {
    const g = new T.Group(), M = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; g.add(m); return m; };
    const steel = K.solid('#8d9296', 0.35, 0.85, 'it_steel'), dark = K.solid('#202325', 0.6, 0.4, 'it_dark'), card = (hex) => K.solid(hex, 0.5, 0.1, 'card' + hex);
    switch (it) {
      case 'lamp': { const b = M(new T.CylinderGeometry(0.03, 0.035, 0.16, 12), dark, 0, 0.08, 0); b.rotation.z = Math.PI / 2; const hd = M(new T.CylinderGeometry(0.055, 0.04, 0.07, 14), steel, 0.1, 0.08, 0); hd.rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.045, 0.045, 0.01, 14), K.emit('#ffe9b8', 1.1, 'lampglass'), 0.14, 0.08, 0).rotation.z = Math.PI / 2; break; }
      case 'cells': for (let i = 0; i < 3; i++) M(new T.CylinderGeometry(0.02, 0.02, 0.07, 10), K.solid(i % 2 ? '#d9a02a' : '#b8741f', 0.4, 0.6, 'cell' + i % 2), (i - 1) * 0.05, 0.035, 0); break;
      case 'rod': { const r = M(new T.CylinderGeometry(0.018, 0.018, 0.5, 10), dark, 0, 0.03, 0); r.rotation.z = Math.PI / 2; const t = M(new T.CylinderGeometry(0.03, 0.022, 0.1, 10), K.emit('#6fd0ff', 1.2, 'rodtip'), 0.28, 0.03, 0); t.rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.024, 0.024, 0.12, 10), K.solid('#c9a02a', 0.4, 0.6, 'rodgrip'), -0.12, 0.03, 0).rotation.z = Math.PI / 2; break; }
      case 'card1': case 'card2': case 'card3': { const hex = { card1: '#4aa86a', card2: '#d3a032', card3: '#c23a2a' }[it]; M(new T.BoxGeometry(0.1, 0.006, 0.065), K.solid('#e6e4dc', 0.5, 0.1, 'cardbase'), 0, 0.004, 0); M(new T.BoxGeometry(0.1, 0.007, 0.02), card(hex), 0, 0.005, -0.02); M(new T.BoxGeometry(0.024, 0.008, 0.018), K.solid('#c9b36a', 0.3, 0.9, 'cardchip'), -0.03, 0.006, 0.014); break; }
      case 'fuse': { const c = M(new T.CylinderGeometry(0.014, 0.014, 0.07, 10), K.solid('#d6e0e0', 0.1, 0.1, 'fuseglass'), 0, 0.02, 0); c.rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.016, 0.016, 0.014, 10), K.solid('#c9bfa0', 0.3, 0.9, 'fusecap'), 0.04, 0.02, 0).rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.016, 0.016, 0.014, 10), K.solid('#c9bfa0', 0.3, 0.9, 'fusecap'), -0.04, 0.02, 0).rotation.z = Math.PI / 2; break; }
      case 'torch': { M(new T.CylinderGeometry(0.035, 0.035, 0.28, 12), K.solid('#a02a22', 0.5, 0.4, 'torchbody'), 0, 0.04, 0).rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.012, 0.012, 0.16, 8), steel, 0.2, 0.04, 0).rotation.z = Math.PI / 2; M(new T.BoxGeometry(0.04, 0.09, 0.03), dark, -0.02, 0.0, 0); break; }
      case 'tester': { M(new T.BoxGeometry(0.1, 0.04, 0.16), K.solid('#b9852a', 0.55, 0.3, 'testerbody'), 0, 0.02, 0); M(new T.BoxGeometry(0.07, 0.006, 0.05), K.emit('#8be0a0', 0.9, 'testerscr'), 0, 0.044, -0.03); M(new T.CylinderGeometry(0.007, 0.007, 0.12, 6), steel, 0, 0.02, 0.14).rotation.x = Math.PI / 2; break; }
      case 'chipA': case 'chipB': case 'chipC': case 'chipD': case 'chipE': { const hex = { chipA: '#3a9ad0', chipB: '#d09a3a', chipC: '#9a5ad0', chipD: '#5ad08a', chipE: '#d05a5a' }[it]; M(new T.BoxGeometry(0.05, 0.006, 0.04), K.solid('#14352a', 0.4, 0.3, 'chipbase'), 0, 0.004, 0); M(new T.BoxGeometry(0.02, 0.01, 0.02), dark, 0, 0.009, 0); M(new T.BoxGeometry(0.05, 0.007, 0.006), card(hex), 0, 0.006, -0.017); for (let i = 0; i < 4; i++) M(new T.BoxGeometry(0.004, 0.001, 0.008), K.solid('#c9b36a', 0.3, 0.9, 'chipcont'), -0.015 + i * 0.01, 0.0075, 0.016); break; }
      case 'medkit': M(new T.BoxGeometry(0.2, 0.09, 0.14), K.solid('#d9dcd6', 0.5, 0.1, 'medbody'), 0, 0.045, 0); M(new T.BoxGeometry(0.1, 0.092, 0.03), K.solid('#2a9a5a', 0.5, 0.1, 'medcross'), 0, 0.046, 0.0); M(new T.BoxGeometry(0.03, 0.093, 0.1), K.solid('#2a9a5a', 0.5, 0.1, 'medcross'), 0, 0.046, 0); break;
      case 'suit': M(new T.BoxGeometry(0.3, 0.12, 0.22), K.solid('#cfd2cf', 0.7, 0.1, 'suitpack'), 0, 0.06, 0); M(new T.SphereGeometry(0.07, 12, 8), K.solid('#d7dad7', 0.5, 0.1, 'suithelm'), 0.08, 0.14, 0); break;
      default: { // parts: a labelled cylinder or block
        const c = M(new T.CylinderGeometry(0.04, 0.04, 0.16, 12), K.plate('#8a8e90', { wear: 0.8 }), 0, 0.04, 0); c.rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.05, 0.05, 0.02, 12), steel, 0.05, 0.04, 0).rotation.z = Math.PI / 2; M(new T.CylinderGeometry(0.05, 0.05, 0.02, 12), steel, -0.05, 0.04, 0).rotation.z = Math.PI / 2; M(new T.BoxGeometry(0.06, 0.002, 0.03), K.solid('#d6d0bc', 0.7, 0, 'partlabel'), 0, 0.083, 0);
      }
    }
    g.traverse((o) => { if (o.isMesh) o.userData.keep = true; }); return g;
  }

  root.PassageRooms3D = { setup, buildRoom, itemMesh, mergeStatic, DH, steamTick };
})(window);
