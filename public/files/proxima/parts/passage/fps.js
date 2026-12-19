/* PROXIMA II: Passage. First person (v0.9x): what the player is looking at, and the outline drawn on it.
   aim(view, S, nx, ny) casts a ray from the eye through a point of the picture (nx, ny in -1..1; 0,0 is the crosshair) at the things you can use in the room:
   props with an action, pickups, people and doors. The nearest box the ray enters wins, unless a solid piece of furniture is nearer (it hides what is behind it).
   The result says whether it is within reach (reach of the thing plus FP_SLACK) or "too far"; the page shows a label either way and never keeps an old one.
   Pictures and picking only: it reads the world, it never changes it. Constants are TUNING. */
(function (root) {
  'use strict';
  const L = root.PassageLayout, Wd = root.PassageWorld;
  const FP_SLACK = 0.6;                // TUNING: extra reach in first person, m (the old reach was measured from a body seen from afar)
  const MAX_AIM = 7.5;                 // TUNING: how far a label is offered at all, m
  const NPC_REACH = 2.3;               // TUNING: talking distance, m
  const TALL = { locker: 2.0, lockers: 2.0, rack: 2.0, shelf: 1.8, stack: 2.2, pillar: 2.4, cage: 2.4, reactor: 3.0, pod: 1.3, bunk: 1.6, tank: 2.6, safe: 1.0, suitlocker: 2.0, coupling: 1.0, pump: 1.0, table: 0.9, desk: 0.9, console: 1.5, console2: 1.5, bed: 0.9, drawers: 1.0, radio: 1.6, scope: 1.5, rackplant: 2.8, planter: 1.2, dock: 1.6, shield: 2.2, crate: 1.0, crates: 1.4, counter: 1.0, stove: 1.0, bench: 0.9, bench_w: 1.0, lathe: 1.3, cart: 1.0, chair: 1.0, ctable: 1.0, cchair: 1.1, couch: 1.0, vdoor: 2.3, term: 1.8, panel: 1.8, board: 2.0, lever: 1.4, screen: 1.8 };
  const rectDist = (r, x, z) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

  /* slab test: distance along the ray to the box, or null (0 when the origin is inside) */
  function slab(o, d, b) {
    let a = 0, e = 1e9;
    for (const [p, v, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
      if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return null; continue; }
      let t0 = (lo - p) / v, t1 = (hi - p) / v; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } a = Math.max(a, t0); e = Math.min(e, t1); if (a > e) return null;
    }
    return a;
  }
  /* the box a target is drawn and picked as */
  function boxOf(view, S, t) {
    if (t.kind === 'item') { const iy = t.spawn && t.spawn.y != null ? t.spawn.y : 0.15; return { x0: t.x - 0.17, x1: t.x + 0.17, z0: t.z - 0.17, z1: t.z + 0.17, y0: Math.max(0, iy - 0.08), y1: iy + 0.22 }; }
    if (t.kind === 'npc') { const p = view.npcs.find((q) => q.home === t.npc); const x = p ? p.group.position.x : t.x, z = p ? p.group.position.z : t.z; return { x0: x - 0.32, x1: x + 0.32, z0: z - 0.32, z1: z + 0.32, y0: 0, y1: 1.85 }; }
    if (t.kind === 'door') { const d = t.door, hw = d.w / 2, v = d.axis === 'v'; return { x0: v ? d.x - 0.2 : d.x - hw, x1: v ? d.x + 0.2 : d.x + hw, z0: v ? d.z - hw : d.z - 0.2, z1: v ? d.z + hw : d.z + 0.2, y0: 0, y1: 2.3 }; }
    const r = t.rect, wall = !r, hh = TALL[t.prop && t.prop.t] || 1.5;
    return { x0: r ? r.x0 : t.x - 0.4, x1: r ? r.x1 : t.x + 0.4, z0: r ? r.z0 : t.z - 0.4, z1: r ? r.z1 : t.z + 0.4, y0: wall ? 0.5 : 0, y1: wall ? 2.1 : hh };
  }
  const gather = (view, S) => {
    const W = S.world, room = W.room, out = [];
    for (const t of Wd.TARGETS[room] || []) {
      if (t.kind === 'item' && W.taken[t.spawn.id]) continue; if (t.kind === 'npc' && !Wd.npcPresent(S, t.npc.role)) continue; if (t.iid === 'lever:cryo' && W.puz.lever) continue; if (t.quiet && !(t.kind === 'item')) continue;
      out.push(t);
    }
    for (const d of Wd.DOORS_OF[room] || []) { const open = W.doors[d.id] === 'open'; out.push({ kind: 'door', door: d, iid: 'door:' + d.id, label: open ? 'Go through the door' : Wd.doorLabel(S, d), x: d.x, z: d.z, room, reach: 1.55, close: false, open }); }
    for (const dr of W.drops || []) if (!dr.gone && dr.room === room) out.push({ kind: 'drop', iid: 'drop:' + dr.id, drop: dr, label: 'Take ' + ((L.ITEMS[dr.it] || { name: dr.it }).name.toLowerCase()), x: dr.x, z: dr.z, reach: 1.0, room, spawn: { y: 0.05 } });
    return out;
  };
  const nameOf = (S, t) => { if (t.kind === 'npc') { const c = S.crew.find((x) => x.role === t.npc.role); return 'Talk to ' + (c ? c.name : 'them'); } return t.label || (t.kind === 'door' ? 'Door' : 'Use'); };

  let _o = null, _d = null, _rc = null;
  function aim(view, S, nx, ny) {
    const T = root.Gfx.T, W = S.world; if (!W || W.hide) return null;
    _o = _o || new T.Vector3(); _d = _d || new T.Vector3(); _rc = _rc || new T.Raycaster();
    const cam = view.camera; cam.updateMatrixWorld(); _rc.setFromCamera({ x: nx || 0, y: ny || 0 }, cam); const o = _o.copy(_rc.ray.origin), d = _d.copy(_rc.ray.direction);
    let best = null, bt = 1e9;
    for (const t of gather(view, S)) {
      const b = boxOf(view, S, t), grow = 0.03 + 0.025 * Math.hypot(t.x - o.x, t.z - o.z), bb = { x0: b.x0 - grow, x1: b.x1 + grow, z0: b.z0 - grow, z1: b.z1 + grow, y0: b.y0 - grow, y1: b.y1 + grow };
      const h = slab(o, d, bb); if (h == null || h > MAX_AIM || h >= bt) continue;
      // furniture nearer than the target hides it (never the thing's own footprint, nor what stands on it)
      let hid = false;
      for (const q of Wd.OBST) { if (q.room !== W.room || q.fill || !(q.h || 0.9) || q.npc && t.kind === 'npc') continue; if (t.kind === 'door') continue;
        if (t.rect && q.x0 < t.rect.x1 && q.x1 > t.rect.x0 && q.z0 < t.rect.z1 && q.z1 > t.rect.z0) continue; if (t.kind === 'item' && t.x > q.x0 - 0.05 && t.x < q.x1 + 0.05 && t.z > q.z0 - 0.05 && t.z < q.z1 + 0.05) continue;
        const qh = slab(o, d, { x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1, y0: 0, y1: q.h || 1.0 }); if (qh != null && qh < h - 0.12) { hid = true; break; } }
      if (hid) continue; bt = h; best = { t, b, dist: h };
    }
    if (!best) return null; const t = best.t, p = W.pos;
    let reach = t.kind === 'npc' ? NPC_REACH : (t.reach || 1.2) + FP_SLACK, dd;
    if (t.kind === 'npc') { const bx = best.b; dd = Math.hypot((bx.x0 + bx.x1) / 2 - p.x, (bx.z0 + bx.z1) / 2 - p.z); } else dd = t.rect ? rectDist(t.rect, p.x, p.z) : Math.hypot(t.x - p.x, t.z - p.z);
    if (t.kind === 'door') { reach = 2.4; dd = Math.hypot(t.x - p.x, t.z - p.z); }
    return { t, box: best.b, dist: best.dist, far: dd > reach + 0.05, label: nameOf(S, t), d: dd };
  }

  /* the outline: eight corner brackets around the aimed box, drawn over the picture so that it reads through a haze */
  function makeMarker(view) {
    const T = root.Gfx.T, geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(8 * 3 * 2 * 3), 3));
    const m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: new T.Color(2.2, 1.35, 0.6), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 30; m.visible = false; view.scene.add(m);
    view.aimMark = { m, k: 0, far: false };
  }
  function drawMarker(view, a, dt) {
    const M = view.aimMark; if (!M) return; const tgt = a ? (a.far ? 0.35 : 0.95) : 0; M.k += (tgt - M.k) * Math.min(1, dt * 14); M.m.material.opacity = M.k; M.m.visible = M.k > 0.02;
    if (!a) return; const b = a.box, e = 0.015, P = M.m.geometry.attributes.position.array; let n = 0;
    const x0 = b.x0 - e, x1 = b.x1 + e, y0 = b.y0 - e, y1 = b.y1 + e, z0 = b.z0 - e, z1 = b.z1 + e, lx = Math.min(0.22, (x1 - x0) * 0.3), ly = Math.min(0.22, (y1 - y0) * 0.3), lz = Math.min(0.22, (z1 - z0) * 0.3);
    for (const X of [0, 1]) for (const Y of [0, 1]) for (const Z of [0, 1]) { const px = X ? x1 : x0, py = Y ? y1 : y0, pz = Z ? z1 : z0, sx = X ? -1 : 1, sy = Y ? -1 : 1, sz = Z ? -1 : 1;
      for (const [dx, dy, dz] of [[lx * sx, 0, 0], [0, ly * sy, 0], [0, 0, lz * sz]]) { P[n++] = px; P[n++] = py; P[n++] = pz; P[n++] = px + dx; P[n++] = py + dy; P[n++] = pz + dz; } }
    M.m.geometry.attributes.position.needsUpdate = true;
  }
  root.PassageFPS = { aim, makeMarker, drawMarker, boxOf, FP_SLACK, MAX_AIM };
})(window);
