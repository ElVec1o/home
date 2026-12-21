/* PROXIMA II: Passage. The world of Mode A: a real-time investigation on foot. DOM-free and seeded, so it runs under Node for the bots.
   The state lives in S.world (plain JSON). The page only calls World.step(S, dt, input) and the discrete actions, and reads the result;
   what it draws (rooms3d.js, scene.js) never changes anything here.
   Constants: SOURCE (GAMEPLAY_V2 section 3), MODEL (a game assumption), TUNING (balance only). */
(function (root) {
  'use strict';
  const L = root.PassageLayout || require('./layout.js');
  const D = root.PassageData || require('./data.js');
  const FOOT = root.PassageFootprints || (typeof require === 'function' ? (() => { try { return require('./footprints.js'); } catch (e) { return null; } })() : null);
  const R = root.PassageRules || require('./rules.js');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hyp = (a, b) => Math.sqrt(a * a + b * b);

  /* ---------- TUNING ---------- */
  const T = {
    WALK: 1.9, RUN: 3.5,                                // TUNING: m/s on foot and running (top speeds)
    ACC: 6.0, DEC: 8.0,                                  // TUNING (v0.3): m/s^2 speeding up and slowing down (walk speed in 0.3 s, a stop in 0.2 s)
    CAM_HOLD: 3.6,                                      // TUNING (v0.5): m past a door plane for which the previous room's camera keeps showing the body
    TURN_STAND: 6.5, TURN_RUN: 3.2, ANG_ACC: 26, TANK_TURN: 2.4,     // TUNING: body turn rate (rad/s) standing, at a run, and with tank controls
    BACK: 1.1,                                          // TUNING: backing up with tank controls (m/s)
    DOOR_PULL: 1.6, DOOR_PULL_V: 0.7, DOOR_BIAS: 0.4, SLIDE_HOLD: 0.25,   // TUNING (v0.41): doorway draw: reach (m), top sideways speed (m/s), and how much a lever or panel in front is preferred to the door beside it (m)
                      // TUNING: how far ahead a doorway draws you to its middle (m); how long a wall slide keeps its heading (s)
    CELL_SEC: 240,                                       // TUNING: seconds of light in one lamp cell
    LAMP_SIGHT: 9, DARK_SIGHT: 2.6,                      // MODEL: how far the Presence notices you with the lamp on, or off (m)
    DREAD_DARK: 1.7, DREAD_LAMP_DARK: 0.5, DREAD_CALM: 1.1, DREAD_NEAR: 3.0,   // TUNING: per second
    HP_FAINT: 0, ROD_CHARGES: 3, ROD_RANGE: 1.9,
    AIR_SEC: 180, PUMP_SEC: 7, TORCH_SEC: 3.2,           // MODEL: suit air, air-lock pump time, cutting a door
    SAB_QUARTER: 1,                                      // TUNING: each tampering that goes unseen
    EXCURSION_BOLD: 420,                                 // TUNING: after this many seconds out, the Presence gets bolder
    /* v0.2 the Presence can win (the failure ending 'The Presence'). Two ways, both warned in plain words, a sound and the HUD (GRIP and SEEN rows) before they bite: */
    CATCH_END: 3,                                        // TUNING: hits by a hunting Presence (saboteur, keeper) in one watch; the third keeps you. Sitting at the council chair or resting on a bed clears them
    CATCH_FORGIVE: 150,                                  // TUNING: seconds without a hit before one catch is forgiven (you catch your breath), so the three must come close together
    EXPOSE_SEC: 7, EXPOSE_DREAD: 78, EXPOSE_RANGE: 9     // TUNING: lamp lit in a dark room, dread at or above EXPOSE_DREAD, a hunting Presence within EXPOSE_RANGE m (LAMP_SIGHT) with a clear sight of you, for this many seconds
  };

  /* ---------- random (own stream in S.world.rs, so walking never moves the ship's dice) ---------- */
  function rnd(W) { const a = (W.rs = (W.rs + 0x6D2B79F5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const rint = (W, a, b) => a + Math.floor(rnd(W) * (b - a + 1));
  const pickOf = (W, arr) => arr[Math.floor(rnd(W) * arr.length) % arr.length];

  /* ---------- geometry: footprints, free space, rooms ---------- */
  const OBST = [];               // {x0,z0,x1,z1,room,id}
  const TARGETS = {};            // room -> [{id, x, z, rect, reach, label, prop}]
  const ROOM_LIST = Object.keys(L.ROOMS);
  const half = L.WALL / 2;
  for (const d of L.DOORS) {
    const A = L.ROOMS[d.a], B = L.ROOMS[d.b];
    const lo = (d.axis === 'v') ? (Math.abs(A.x1 - d.x) < 0.01 ? A : B) : (Math.abs(A.z1 - d.z) < 0.01 ? A : B);
    d.lo = lo.id; d.hi = lo === A ? B.id : A.id;
  }
  const DOORS_OF = {}; for (const id of ROOM_LIST) DOORS_OF[id] = L.DOORS.filter((d) => d.a === id || d.b === id);

  function rectOf(p) {
    const f = L.PT[p.t] || [0.8, 0.8]; let w = p.w && p.t !== 'window' ? p.w : f[0], d = f[1];
    if (!w && !d) return null;
    const a = (p.r || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    return { x0: p.x - hw, x1: p.x + hw, z0: p.z - hd, z1: p.z + hd };
  }
  for (const id of ROOM_LIST) {
    const r = L.ROOMS[id]; TARGETS[id] = [];
    r.props.forEach((p, n) => {
      const rc = rectOf(p);
      /* v0.81: the collision boxes are the footprints measured from the geometry the prop builders really draw (footprints.js, made by tools/footprints_run.js): a chair is a seat, a back
         and four legs; the council table and its seven chairs are eight objects. The hand-kept table L.PT is the fallback for a prop the file does not know (or a stale entry) and the
         rectangle used for pointing, reaching and the old tests. */
      const fe = FOOT && FOOT.rooms[id] && FOOT.rooms[id][n], sig = p.t + '@' + p.x + ',' + p.z + ',' + (p.r || 0), fresh = !!(fe && fe[0] === sig);
      if (fresh) { fe[1].forEach((q, k) => OBST.push({ room: id, id: (p.id || p.t + n) + (fe[1].length > 1 ? '.' + k : ''), t: p.t, x0: q[0], z0: q[1], x1: q[2], z1: q[3], h: q[4], gen: 1 })); }
      else if (rc && !p.nc) OBST.push(Object.assign({ room: id, id: p.id || p.t + n, t: p.t }, rc));
      if (p.i) TARGETS[id].push({ kind: 'prop', iid: p.i.id, label: p.i.label, reach: p.i.reach || 1.2, x: p.x, z: p.z, rect: rc, prop: p, room: id, quiet: !!p.i.quiet });
    });
    for (const it of r.items) { const ob = OBST.find((o) => it.x > o.x0 - 0.05 && it.x < o.x1 + 0.05 && it.z > o.z0 - 0.05 && it.z < o.z1 + 0.05); TARGETS[id].push({ kind: 'item', iid: 'item:' + it.id, spawn: it, label: 'Take ' + (L.ITEMS[it.it] || { name: it.it }).name.toLowerCase(), reach: 1.0, x: it.x, z: it.z, rect: ob ? { x0: ob.x0, x1: ob.x1, z0: ob.z0, z1: ob.z1 } : null, room: id }); }
    for (const n of r.npcs) OBST.push({ room: id, id: 'npc:' + n.role, t: 'npc', x0: n.x - 0.3, x1: n.x + 0.3, z0: n.z - 0.3, z1: n.z + 0.3, h: 1.85, npc: 1 });      // v0.9x: first person, so a person standing there is solid (the camera must never be inside a body)
    for (const n of r.npcs) TARGETS[id].push({ kind: 'npc', iid: 'npc:' + n.role, npc: n, label: 'Talk', reach: 1.5, x: n.x, z: n.z, rect: null, room: id });
  }
  /* dead-end slots (v0.3, TUNING): a gap between two pieces of furniture, or furniture and a wall, that is narrower than the body plus this margin is closed with an
     unseen filler, so sliding along a pod never leads the player into a pocket they must back out of. Filler rects are not drawn. */
  const SLOT = 2 * L.PLAYER_R + 0.26;
  for (const id of ROOM_LIST) {
    const r = L.ROOMS[id], mine = OBST.filter((o) => o.room === id), W0 = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }, add = [];
    const seg = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    for (const o of mine) {
      for (const q of mine) { if (q === o) continue;
        if (seg(o.z0, o.z1, q.z0, q.z1) > 0.1) { const g = q.x0 - o.x1; if (g > 0.02 && g < SLOT) add.push({ x0: o.x1, x1: q.x0, z0: Math.max(o.z0, q.z0), z1: Math.min(o.z1, q.z1) }); }
        if (seg(o.x0, o.x1, q.x0, q.x1) > 0.1) { const g = q.z0 - o.z1; if (g > 0.02 && g < SLOT) add.push({ x0: Math.max(o.x0, q.x0), x1: Math.min(o.x1, q.x1), z0: o.z1, z1: q.z0 }); }
      }
      if (o.x0 - W0.x0 > 0.02 && o.x0 - W0.x0 < SLOT) add.push({ x0: W0.x0, x1: o.x0, z0: o.z0, z1: o.z1 });
      if (W0.x1 - o.x1 > 0.02 && W0.x1 - o.x1 < SLOT) add.push({ x0: o.x1, x1: W0.x1, z0: o.z0, z1: o.z1 });
      if (o.z0 - W0.z0 > 0.02 && o.z0 - W0.z0 < SLOT) add.push({ x0: o.x0, x1: o.x1, z0: W0.z0, z1: o.z0 });
      if (W0.z1 - o.z1 > 0.02 && W0.z1 - o.z1 < SLOT) add.push({ x0: o.x0, x1: o.x1, z0: o.z1, z1: W0.z1 });
    }
    // doors: do not close a doorway
    const keep = add.filter((f) => !L.DOORS.some((d) => (d.a === id || d.b === id) && Math.abs((d.axis === 'v' ? d.x : d.z) - (d.axis === 'v' ? (f.x0 + f.x1) / 2 : (f.z0 + f.z1) / 2)) < 1.2 && (d.axis === 'v' ? d.z >= f.z0 - d.w / 2 && d.z <= f.z1 + d.w / 2 : d.x >= f.x0 - d.w / 2 && d.x <= f.x1 + d.w / 2)));
    keep.forEach((f, n) => OBST.push(Object.assign({ room: id, id: 'fill' + n, fill: true }, f)));
  }
  const roomRect = (r, m) => ({ x0: r.x0 + half + m, z0: r.z0 + half + m, x1: r.x1 - half - m, z1: r.z1 - half - m });
  const RR = L.PLAYER_R;
  const IN = ROOM_LIST.map((id) => Object.assign({ id }, roomRect(L.ROOMS[id], RR)));
  function gapRect(d, m) {
    const e = half + m + 0.03, hw = d.w / 2 - m;
    return d.axis === 'v' ? { x0: d.x - e, x1: d.x + e, z0: d.z - hw, z1: d.z + hw } : { x0: d.x - hw, x1: d.x + hw, z0: d.z - e, z1: d.z + e };
  }
  const GAPS = L.DOORS.map((d) => Object.assign({ d }, gapRect(d, RR)));
  const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  const inGap = (g, x, z, e) => !e ? inside(g, x, z) : g.d.axis === 'v' ? x >= g.x0 - e * 0.8 && x <= g.x1 + e * 0.8 && z >= g.z0 + e && z <= g.z1 - e : x >= g.x0 + e && x <= g.x1 - e && z >= g.z0 - e * 0.8 && z <= g.z1 + e * 0.8;   // with e: keep e clear of the door jambs
  function hitsObst(x, z, m) {
    for (const o of OBST) if (x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m) return o;
    return null;
  }
  /* can the body stand here? doors count only if open (or the caller says it can open them) */
  function free(W, x, z, passAll, extra) {
    let ok = false;
    const e8 = (extra || 0) * 0.8;
    for (const r of IN) if (e8 ? (x >= r.x0 + e8 && x <= r.x1 - e8 && z >= r.z0 + e8 && z <= r.z1 - e8) : inside(r, x, z)) { ok = true; break; }
    if (!ok) for (const g of GAPS) if (inGap(g, x, z, extra) && (passAll || W.doors[g.d.id] === 'open')) { ok = true; break; }
    return ok && !hitsObst(x, z, RR - 0.02 + (extra || 0));
  }
  function roomAt(x, z, prev) {
    for (const id of ROOM_LIST) { const r = L.ROOMS[id]; if (x >= r.x0 + half && x <= r.x1 - half && z >= r.z0 + half && z <= r.z1 - half) return id; }
    // in a doorway: the room whose side we are on
    for (const d of L.DOORS) { const g = gapRect(d, -RR); if (inside(g, x, z)) return (d.axis === 'v' ? x < d.x : z < d.z) ? d.lo : d.hi; }
    return prev || null;
  }

  /* ---------- the door graph ---------- */
  const NEIGH = {}; for (const id of ROOM_LIST) NEIGH[id] = DOORS_OF[id].map((d) => ({ d, to: d.a === id ? d.b : d.a }));
  function roomPath(from, to, okDoor) {
    if (from === to) return [from];
    const prev = { [from]: null }, q = [from];
    while (q.length) { const c = q.shift(); if (c === to) break; for (const n of NEIGH[c]) if (!(n.to in prev) && (!okDoor || okDoor(n.d))) { prev[n.to] = c; q.push(n.to); } }
    if (!(to in prev)) return null;
    const out = []; for (let c = to; c; c = prev[c]) out.unshift(c); return out;
  }
  const doorBetween = (a, b) => L.DOORS.find((d) => (d.a === a && d.b === b) || (d.a === b && d.b === a));

  /* ---------- navigation grid (A*) for click-to-move and the bots ---------- */
  const CLEAR = 0.14;                             // TUNING (v0.3): planned paths keep this far from furniture (m) so the turning body does not clip a corner; tight aisles fall back to none
  const NAV = { x0: -11, z0: -11, c: L.CELL, w: 0, h: 0, ok: null, okC: null, door: null };
  NAV.w = Math.ceil((49 + 11) / NAV.c); NAV.h = Math.ceil((46 + 11) / NAV.c);
  function buildNav() {
    if (NAV.ok) return;
    NAV.ok = new Uint8Array(NAV.w * NAV.h); NAV.okC = new Uint8Array(NAV.w * NAV.h); NAV.door = new Int16Array(NAV.w * NAV.h);
    const Wd = { doors: {} }; for (const d of L.DOORS) Wd.doors[d.id] = 'open';
    for (let j = 0; j < NAV.h; j++) for (let i = 0; i < NAV.w; i++) {
      const x = NAV.x0 + (i + 0.5) * NAV.c, z = NAV.z0 + (j + 0.5) * NAV.c;
      if (free(Wd, x, z, true)) { NAV.ok[j * NAV.w + i] = 1; if (free(Wd, x, z, true, CLEAR)) NAV.okC[j * NAV.w + i] = 1; GAPS.forEach((g, k) => { if (inside(g, x, z)) NAV.door[j * NAV.w + i] = k + 1; }); }
    }
  }
  const cellOf = (x, z) => [Math.floor((x - NAV.x0) / NAV.c), Math.floor((z - NAV.z0) / NAV.c)];
  function nearestCell(i, j, G) {
    G = G || NAV.ok;
    for (let r = 0; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < NAV.w && b < NAV.h && G[b * NAV.w + a]) return [a, b];
    }
    return null;
  }
  /* path from (x,z) to (tx,tz); pass(door) says which closed doors the walker is willing to open. Returns [{x,z}] or null. */
  function findPath(W, x, z, tx, tz, pass) { return findPathX(W, x, z, tx, tz, pass, CLEAR) || findPathX(W, x, z, tx, tz, pass, 0); }
  function findPathX(W, x, z, tx, tz, pass, extra) {
    buildNav(); const OK = extra ? NAV.okC : NAV.ok, fr = (p, q) => free(p, q.x, q.z, undefined, extra);
    let [si, sj] = cellOf(x, z), [ei, ej] = cellOf(tx, tz);
    const s = nearestCell(si, sj, OK), e = nearestCell(ei, ej, OK); if (!s || !e) return null;
    [si, sj] = s; [ei, ej] = e;
    const N = NAV.w * NAV.h, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [[0, sj * NAV.w + si]]; g[sj * NAV.w + si] = 0;
    const push = (it) => { open.push(it); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let k = 0; for (;;) { let a = 2 * k + 1, b = a + 1, m = k; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === k) break; [open[m], open[k]] = [open[k], open[m]]; k = m; } } return top; };
    const goal = ej * NAV.w + ei;
    while (open.length) {
      const [, cur] = pop(); if (closed[cur]) continue; closed[cur] = 1; if (cur === goal) break;
      const ci = cur % NAV.w, cj = (cur / NAV.w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= NAV.w || b >= NAV.h) continue;
        const n = b * NAV.w + a; if (!OK[n] || closed[n]) continue;
        if (di && dj && (!OK[cj * NAV.w + a] || !OK[b * NAV.w + ci])) continue;      // no corner cutting
        const dk = NAV.door[n]; if (dk) { const door = GAPS[dk - 1].d, st = W.doors[door.id]; if (st !== 'open' && !(pass && pass(door, st))) continue; }
        const ng = g[cur] + (di && dj ? 1.414 : 1) + (dk ? 0.5 : 0);
        if (ng < g[n]) { g[n] = ng; from[n] = cur; push([ng + hyp(a - ei, b - ej), n]); }
      }
    }
    if (!closed[goal]) return null;
    const pts = []; for (let c = goal; c >= 0; c = from[c]) pts.unshift({ x: NAV.x0 + ((c % NAV.w) + 0.5) * NAV.c, z: NAV.z0 + (((c / NAV.w) | 0) + 0.5) * NAV.c });
    // pull the string tight: skip points while the straight line between stays on free ground
    const clear = (a, b) => { const n = Math.ceil(hyp(b.x - a.x, b.z - a.z) / 0.06); for (let k = 1; k < n; k++) { const t = k / n, px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t; if (!free({ doors: Object.assign({}, W.doors, passDoors(W, pass)) }, px, pz, undefined, extra)) return false; } return true; };
    const out = [pts[0]]; let i0 = 0;
    for (let k = 2; k < pts.length; k++) if (!clear(pts[i0], pts[k])) { out.push(pts[k - 1]); i0 = k - 1; }
    out.push(pts[pts.length - 1]); out[out.length - 1] = { x: tx, z: tz };
    if (!free({ doors: Object.assign({}, W.doors, passDoors(W, pass)) }, tx, tz)) out[out.length - 1] = pts[pts.length - 1];
    return out;
  }
  function passDoors(W, pass) { const o = {}; if (pass) for (const d of L.DOORS) if (W.doors[d.id] !== 'open' && pass(d, W.doors[d.id])) o[d.id] = 'open'; return o; }

  /* ---------- creating the world state ---------- */
  function hashSeed(n) { let h = (n | 0) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) | 0; }
  const TRUTH_PRESENCE = { A: 'warden', B1: 'saboteur', B2: 'saboteur', C1: 'listener', C2: 'keeper', D: 'fault' };
  const ROUTES = {                                  // MODEL: where each Presence goes, in order (rooms), with the time it lingers there
    B1: [['bridge', 40], ['blister', 25], ['ringB', 12], ['bridge', 35], ['quarters', 20], ['ringA', 12]],
    B2: [['reactor', 40], ['workshop', 30], ['ringC', 12], ['medbay', 15], ['workshop', 25], ['reactor', 35]],
    C1: [['quarters', 45], ['galley', 40], ['garden', 50], ['archive', 40], ['medbay', 35]],
    C2: [['sealed', 50], ['airlock', 18], ['reactor', 40], ['workshop', 30], ['ringC', 20], ['medbay', 30]],
    A: [], D: []
  };
  const SPEEDS = { saboteur: 1.35, keeper: 1.05, listener: 1.6 };

  function init(S) {
    const W = { v: 1, rs: hashSeed(S.seed) || 1, t: 0, tx: 0, pos: { x: L.START.x, z: L.START.z }, face: L.START.face * Math.PI / 180, room: 'cryo', hp: 100, dread: 8, lamp: false, lampT: T.CELL_SEC, suitAir: 100, air: { inner: 'closed', outer: 'closed', press: 'norm' }, air2: 'norm',
      inv: [], rodC: T.ROD_CHARGES, torchF: 100, doors: {}, circ: { lights: true, doors: false, cams: false, pumps: true, cool: false },
      taken: {}, opened: {}, lockerC: {}, read: {}, codes: {}, puz: { lever: false, pump: false, coupling: false, relay: false, profile: false, safe: false, cold: false, tested: {} },
      drops: [], traces: {}, ev: [], seenCut: {}, camBroken: {}, hide: null, busy: null, near: null, sab: 0, stuns: 0, faints: 0, catches: 0, expose: 0, contained: false, resolved: false,
      lock: {}, crews: {}, alarm: 0, foundNow: 0, steps: 0, excursions: 0, lastSub: 0, phantomT: 12, sfxT: 10, hint: {}, lens: 0, truth: S.truth, quarter0: S.quarters };
    for (const d of L.DOORS) W.doors[d.id] = d.state;
    W.codes.archive = String(rint(W, 1000, 9999)); W.codes.safe = String(rint(W, 1000, 9999)); W.codes.old = '0000';
    W.leak = pickOf(W, ['cpl_a', 'cpl_b', 'cpl_c']);
    for (const id of ROOM_LIST) for (const p of L.ROOMS[id].props) if (p.c && p.id) W.lockerC[p.id] = p.c.slice();
    W.inv = [{ id: 'lamp', n: 1 }];
    W.pres = makePresence(S, W);
    S.world = W;
    return W;
  }
  function makePresence(S, W) {
    const kind = TRUTH_PRESENCE[S.truth], route = ROUTES[S.truth] || [];
    const r0 = route.length ? L.ROOMS[route[0][0]] : null; const P = { kind, truth: S.truth, room: route.length ? route[0][0] : null, x: r0 ? (r0.x0 + r0.x1) / 2 : 0, z: r0 ? (r0.z0 + r0.z1) / 2 : 0, state: kind === 'keeper' ? 'dormant' : 'patrol', ri: 0, timer: route.length ? route[0][1] : 0, stun: 0, alert: 0, flee: 0, speed: SPEEDS[kind] || 0, lastKnown: null, away: 0, seen: 0, hidden: kind === 'listener', tamper: 0, hit: 0, trip: null, tripT: 30 + rint(W, 0, 25), contain: false, face: 0, moveT: 0, path: null, searched: false, talked: false, stage: 0 };
    return P;
  }

  /* ---------- small readers ---------- */
  const invOf = (W, id) => W.inv.find((s) => s.id === id);
  const has = (W, id) => !!invOf(W, id);
  const count = (W, id) => (invOf(W, id) || { n: 0 }).n;
  function addItem(W, id, n) {
    n = n || 1; const def = L.ITEMS[id]; if (!def) return false;
    const s = invOf(W, id);
    if (s && def.stack) { if (s.n >= def.stack) return false; s.n = Math.min(def.stack, s.n + n); return true; }
    if (s) return false;
    if (W.inv.length >= L.SLOTS) { if (!dropSpent(W, id)) return false; }
    W.inv.push({ id, n: def.stack ? n : 1 });
    if (id === 'card2' || id === 'card3') dropSpent(W, null);                    // a higher pass does every job of a lower one (the doors and lockers test it): the lower card is not kept
    return true;
  }
  /* session 15 (act 3 chore): pockets hold 10 now, and what can no longer matter leaves them by itself, with a line. TUNING: the list is short and safe: a lower pass once a higher one is carried (the doors, lockers
     and the goal line all accept a higher pass for a lower one), and the data chips once the archive reader has been solved (W.puz.cold; the clues they gave are already in the notebook).
     With `need` (an item being picked up) it frees ONE slot only when the pockets are full; with null it clears every spent item. Returns true when a slot was freed. */
  const hasPass = (W, id) => has(W, id) || (id === 'card1' && (has(W, 'card2') || has(W, 'card3'))) || (id === 'card2' && has(W, 'card3'));
  function spentOf(W) {
    const out = [];
    if (has(W, 'card3')) { if (has(W, 'card2')) out.push('card2'); if (has(W, 'card1')) out.push('card1'); } else if (has(W, 'card2') && has(W, 'card1')) out.push('card1');
    if (W.puz && W.puz.cold) for (const c of ['chipA', 'chipB', 'chipC', 'chipD', 'chipE']) if (has(W, c)) out.push(c);
    return out;
  }
  function dropSpent(W, need) {
    const sp = spentOf(W).filter((i) => i !== need); if (!sp.length) return false;
    for (const i of need ? sp.slice(0, 1) : sp) { W.inv.splice(W.inv.indexOf(invOf(W, i)), 1); sub(W, 'You leave the ' + L.ITEMS[i].name.toLowerCase().replace(/^data chip/, 'data chip') + ' behind: you do not need it any more.', 'sys'); }
    return true;
  }
  /* v0.5b: can this item be picked up right now? (a full stack of cells or fuses, or a full pocket, says no) */
  function canAdd(W, id) { const def = L.ITEMS[id]; if (!def) return false; const s = invOf(W, id); if (s) return !!def.stack && s.n < def.stack; return W.inv.length < L.SLOTS || spentOf(W).some((i) => i !== id); }
  function takeItem(W, id, n) { const s = invOf(W, id); if (!s) return false; s.n -= (n || 1); if (s.n <= 0) W.inv.splice(W.inv.indexOf(s), 1); return true; }
  function ev(W, e) { W.ev.push(e); return e; }
  function sub(W, text, kind) { ev(W, { type: 'sub', text, kind: kind || 'say' }); }
  const roomPowered = (S, id) => { const r = L.ROOMS[id], W = S.world; const thr = [0, 20, 40, 60][r.grid || 0]; if (S.dials && S.dials.power < thr) return false; if (W.dark && W.dark[id] > 0) return false; return true; };
  function roomLit(S, id) {
    const W = S.world, r = L.ROOMS[id];
    if (!roomPowered(S, id)) return false;
    if (id === 'sealed') return W.circ.lights && S.dials.power > 30;
    const ckts = r.lights.map((l) => l.ckt).filter(Boolean);
    if (ckts.length && !ckts.every((c) => W.circ[c] || c === 'cool' && W.puz.coupling)) { if (id === 'reactor') return W.circ.cool || W.puz.coupling; return false; }
    return true;
  }
  const traceNow = (W, id) => (W.traces[id] || []).filter((t) => W.t - t.t < t.dur);
  function trace(W, room, k, dur) { if (!room) return; (W.traces[room] = (W.traces[room] || []).filter((t) => W.t - t.t < t.dur)).push({ k, t: W.t, dur: dur || 120 }); }

  /* ---------- reading the texts a log can hold ---------- */
  function codeFrag(W, which, half2) { const c = W.codes[which]; return half2 ? c.slice(2) : c.slice(0, 2); }
  const TEXTS = {
    diary_q: (S, W) => ({ title: 'Shared diary terminal', text: 'Entry, week 4: "They changed the archive door again. Standard practice is the two-two format now. Remember it as two pairs: the first pair is ' + codeFrag(W, 'archive', 0) + '. The second is on the duty note in the medbay, because nobody on the ring can keep four digits in their head and the doctor never forgets."' }),
    note_m: (S, W) => ({ title: 'Medbay duty note', text: 'Pinned by Dr. ' + (S.crew.find((c) => c.role === 'medic') || { name: 'the physician' }).name + ': "Archive door: the second pair is ' + codeFrag(W, 'archive', 1) + '. First pair is on the quarters diary. Do NOT write the full number anywhere. The old code was ' + W.codes.old + ' and it was changed after the incident."' }),
    rota_q: (S, W) => ({ title: 'Work rota, quarters ring', text: 'Rota for the quarter. Night shift in Corridor C is cancelled until further notice. Door codes reset on the first of each quarter. Old archive code ' + W.codes.old + ' has been retired.' }),
    rota_g: (S, W) => ({ title: 'Commons board', text: 'Harvest dance on the third night. Bring your own chair. Lamp cells are being rationed: one per person per quarter. The archive code ' + W.codes.old + ' is no longer valid, stop trying it.' }),
    menu_g: (S, W) => ({ title: 'Ration chalkboard', text: 'Rice, beans, kale. Tuesday: egg. The chalk says "ring B fuse panel takes five, we have four, someone has to go without". Under it, in another hand: "Cameras off if you want a quiet night."' }),
    log_b: (S, W) => ({ title: 'Bridge watch log', text: 'Last entry of the captain\'s hand: "The safe combination is the day I took command and the year of the burn. I wrote the first pair on the blister ledger so it is never in one place. First pair: ' + codeFrag(W, 'safe', 0) + '."' }),
    log_bl: (S, W) => ({ title: 'Blister watch ledger', text: 'Watch ledger, last page: "Second pair of the captain\'s combination: ' + codeFrag(W, 'safe', 1) + '. First pair is on the bridge log. Keep it split. Proxima has not stopped flaring today."' }),
    orders: (S, W) => ({ title: 'Work orders, reactor hall', text: 'Open order 41: Coolant loop 2 weeps at ' + W.leak.replace('cpl_', 'coupling ').toUpperCase() + '? The foreman marked "TEST FIRST, do not trust the dial". Replacement part: coupling K-7 (crate K-7, bottom shelf). Gasket R-3, valve V-2 and seal G-9 are NOT interchangeable, someone tried. Order 42: pump seal for garden pump, part G-9. Order 43: spare relay for the ring B power panel is on the bench.' }),
    scope: (S, W) => ({ title: 'Telescope', text: 'Through the eyepiece Proxima is a dull red coal, brighter than any other star but smaller than the Moon seen from Earth. A flare crawls across its limb. There is no sound on the blister but the pumps.' }),
    radio: (S, W) => ({ title: 'Radio rack', text: 'The set is warm. It is tuned to the Earth beam. Under the panel, a handwritten card: "If you can read this, do not shout. Sit with the lamp off and wait. I only talk to people who wait."' })
  };

  /* ---------- the psych profile: four fragments from four chips; the right order is by date ---------- */
  function profileOf(S) {
    const W = S.world, leader = S.myst.leaderId && S.crew.find((c) => c.id === S.myst.leaderId);
    const who = S.truth === 'A' ? 'WARDEN' : leader ? leader.name : 'the faulty relay chain';
    const y = S.y0;
    const Y = [Math.max(1, y - 19), Math.max(2, y - 13), Math.max(3, y - 6), Math.max(4, y - 1)];      // v0.9x playtest: the dates were y-31 ... y-1, which is a negative "Year -11" at a start in year 20; now they run from year 1
    const frag = [
      { chip: 'chipA', yr: Y[0], text: 'Year ' + Y[0] + ', month 3. Intake note: subject stable, methodical, trusts procedure over people.' },
      { chip: 'chipB', yr: Y[1], text: 'Year ' + Y[1] + ', month 9. Subject volunteers for the night shift. Reports "listening" to the ship. Colleagues call it a habit.' },
      { chip: 'chipC', yr: Y[2], text: 'Year ' + Y[2] + ', month 1. After the second burn test, subject is certain of a hidden plan and keeps a ledger nobody has seen.' },
      { chip: 'chipD', yr: Y[3], text: 'Year ' + Y[3] + ', month 11. Profile closed. Conclusion on file: ' + (S.truth === 'D' ? 'no culprit, the pattern is the relay chain, not a person.' : S.truth === 'A' ? 'the pattern is WARDEN\'s consolidations.' : 'the pattern fits ' + who + '.') }
    ];
    // v0.9x playtest: the chips were always dated A, B, C, D in letter order, so "put them in date order" was an answer you could guess without reading anything. The letters now follow a seed-fixed shuffle (the dates are shown on the reader).
    let h = (S.seed | 0) ^ 0x2f6d1b, ord = ['chipA', 'chipB', 'chipC', 'chipD'];
    for (let i = 3; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x1234567 | 0; const j = Math.abs(h) % (i + 1); const t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
    frag.forEach((f, i) => { f.chip = ord[i]; });
    return frag;
  }
  const PROFILE_CLUE = { A: 'A9', B1: 'B1e', B2: 'B2e', C1: 'C1g', C2: 'C2g', D: 'Dg' };

  /* ---------- interaction: the thing in front of you ---------- */
  function rectDist(r, x, z) { const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1); return hyp(dx, dz); }
  function nearest(S) {
    const W = S.world, out = []; const here = W.room;
    const cand = (TARGETS[here] || []).slice();
    for (const n of NEIGH[here] || []) for (const t of TARGETS[n.to] || []) if (hyp(t.x - W.pos.x, t.z - W.pos.z) < 3) cand.push(t);
    let best = null, bd = 1e9;
    const fx = Math.sin(W.face), fz = Math.cos(W.face);
    for (const t of cand) {
      if (t.kind === 'item' && (W.taken[t.spawn.id])) continue;
      if (t.kind === 'npc' && !npcPresent(S, t.npc.role)) continue;
      if (t.iid === 'lever:cryo' && W.puz.lever) continue;       // a pulled lever is no longer a thing to use
      let d = t.rect ? rectDist(t.rect, W.pos.x, W.pos.z) : hyp(t.x - W.pos.x, t.z - W.pos.z);
      if (d > t.reach + 0.25) continue;                          // TUNING: a little slack, so walking up to the ring always works
      const dx = t.x - W.pos.x, dz = t.z - W.pos.z, l = hyp(dx, dz) || 1, dot = (dx * fx + dz * fz) / l;
      if (dot < -0.35 && d > 0.7) continue;
      d += (1 - dot) * 0.45;
      if (d < bd) { bd = d; best = t; }
    }
    for (const dr of DOORS_OF[here]) {              // door panels on either side
      const px = dr.axis === 'v' ? dr.x : dr.x, pz = dr.z;
      if (W.doors[dr.id] === 'open') continue;        // v0.41: an open door is walked through, never offered for E (it used to toggle shut and open forever); 'Close' is its own action (closeDoor, key C)
      const d = hyp(px - W.pos.x, pz - W.pos.z);
      if (d < 1.55 && d < bd + 0.5) { const t = { kind: 'door', iid: 'door:' + dr.id, door: dr, label: doorLabel(S, dr), x: px, z: pz, reach: 1.55, room: here }; const dd2 = hyp(px - W.pos.x, pz - W.pos.z) || 1, dotD = ((px - W.pos.x) * fx + (pz - W.pos.z) * fz) / dd2; if (!best || d + T.DOOR_BIAS + (1 - dotD) * 0.6 < bd) { best = t; bd = d + T.DOOR_BIAS + (1 - dotD) * 0.6; } }   // a lever or panel in front beats the door beside it
    }
    return best;
  }
  /* the open door the player stands near (for the explicit Close action): within 1.6 m, but not while standing in the doorway itself */
  const inDoorway = (W, d) => { const along = d.axis === 'v' ? Math.abs(d.x - W.pos.x) : Math.abs(d.z - W.pos.z), off = d.axis === 'v' ? Math.abs(d.z - W.pos.z) : Math.abs(d.x - W.pos.x); return along < 0.5 && off < d.w / 2 + 0.2; };
  function nearestOpenDoor(S) {
    const W = S.world; let best = null, bd = 1.7;
    for (const dr of DOORS_OF[W.room] || []) {
      if (W.doors[dr.id] !== 'open') continue; const d = hyp(dr.x - W.pos.x, dr.z - W.pos.z); if (d < bd && !inDoorway(W, dr)) { bd = d; best = dr; }
    }
    return best;
  }
  /* explicit close: never reached by walking or by E. Refuses while the body is in the doorway. */
  function closeDoor(S, id) {
    const W = S.world, d = id ? L.DOOR_BY_ID[id] : nearestOpenDoor(S); if (!d || W.doors[d.id] !== 'open') return { ok: false, msg: '' };
    const along = d.axis === 'v' ? Math.abs(d.x - W.pos.x) : Math.abs(d.z - W.pos.z), off = d.axis === 'v' ? Math.abs(d.z - W.pos.z) : Math.abs(d.x - W.pos.x);
    if (along < 0.5 && off < d.w / 2 + 0.2) { sub(W, 'Step out of the doorway first.', 'sys'); return { ok: false, msg: 'Step out of the doorway first.' }; }
    W.doors[d.id] = 'closed'; ev(W, { type: 'door', id: d.id, open: false }); return { ok: true };
  }
  function npcPresent(S, role) { const c = S.crew.find((x) => x.role === role); return !!(c && c.alive && !c.jailed); }
  function doorLabel(S, d) {
    const st = S.world.doors[d.id];
    if (st === 'open') return 'Close the door';
    if (st === 'closed') return 'Open the door';
    if (st === 'jammed') return 'Cut the jammed door';
    return 'Try the door';
  }

  function doorOpenAttempt(S, d) {
    const W = S.world, st = W.doors[d.id], lk = d.lock || {};
    if (W.lock[d.a] || W.lock[d.b]) { if (!(W.lock[d.a] && W.lock[d.b])) { sub(W, 'The door is sealed by order of the Council (lockdown).', 'sys'); return false; } }
    if (st === 'open') return true;                       // v0.6: an open door is never toggled shut by hand
    if (d.id === 'd_lock_sealed') { sub(W, 'Interlock: the outer door answers only to the lock\'s control panel.', 'sys'); return false; }
    if (d.id === 'd_x_lock' && W.air.press === 'vac') { sub(W, 'Interlock: the lock is at vacuum. Equalise it from the control panel first.', 'sys'); return false; }
    if (st === 'jammed') {
      if (!has(W, 'torch')) { sub(W, 'The door is jammed in its frame. A cutting torch would do it.', 'sys'); return false; }
      if (W.torchF < 25) { sub(W, 'The torch is out of gas.', 'sys'); return false; }
      W.busy = { k: 'torch', t: T.TORCH_SEC, door: d.id, total: T.TORCH_SEC }; ev(W, { type: 'busy', k: 'torch', total: T.TORCH_SEC });
      return false;
    }
    if (st === 'locked' || st === 'closed') {
      if (lk.lever && !W.puz.lever) { sub(W, 'No power to the door. There is a manual release lever on the wall.', 'sys'); return false; }
      if (lk.card && count(W, 'card' + lk.card) + (['card3'].includes('card' + lk.card) ? 0 : 0) < 1 && !(lk.card <= 1 && has(W, 'card2') || lk.card <= 2 && has(W, 'card3'))) { sub(W, 'Access denied. Needs a level ' + lk.card + ' pass.', 'sys'); ev(W, { type: 'denied', door: d.id }); return false; }
      if (lk.power && !W.circ[lk.power]) { sub(W, 'The door has no power. Check the fuse panel in Ring B.', 'sys'); return false; }
      if (lk.code && !W.puz[lk.code + 'Open']) { ev(W, { type: 'panel', panel: 'keypad', which: lk.code, door: d.id }); return false; }
      if (lk.lockOuter) { if (W.air2 !== 'vac') { sub(W, 'The outer door will not move: the lock still holds air. Cycle it first.', 'sys'); return false; } }
      if (lk.warden) { sub(W, 'WARDEN: "Please remain where you are."', 'warden'); return false; }
      W.doors[d.id] = 'open'; ev(W, { type: 'door', id: d.id, open: true });
      if (d.id === 'd_lock_sealed' && !W.seenCut.sealed) { W.seenCut.sealed = 1; ev(W, { type: 'cut', id: 'sealed' }); }
      return true;
    }
    return false;
  }

  function interact(S) {
    const W = S.world; if (W.busy || W.hide || S.over) return null;
    const t = W.near || nearest(S); if (!t) return null;
    W.steps++;
    return handle(S, t);
  }
  function handle(S, t) {
    const W = S.world, id = t.iid;
    if (t.kind === 'door') { doorOpenAttempt(S, t.door); return t; }
    if (t.kind === 'item') { pickSpawn(S, t.spawn); return t; }
    if (t.kind === 'npc') { const c = S.crew.find((x) => x.role === t.npc.role); if (c) ev(W, { type: 'talk', cid: c.id, name: c.name, role: t.npc.role }); return t; }
    const [k, a] = id.split(':');
    if (k === 'poi') return examine(S, a), t;
    if (k === 'read') { const f = TEXTS[a]; if (f) { const r = f(S, W); W.read[a] = 1; ev(W, { type: 'read', title: r.title, text: r.text, kind: 'note' }); if (a === 'radio') radioTouch(S); } return t; }
    if (k === 'locker') { openLocker(S, a, t); return t; }
    if (k === 'lever') { if (W.puz.lever) { sub(W, 'The lever is already down.', 'sys'); return; } W.puz.lever = true; W.doors.d_cryo = 'open'; ev(W, { type: 'door', id: 'd_cryo', open: true }); sub(W, 'The release lever drops. The door grinds open and cold air spills out of the bay.', 'sys'); addDread(W, -2); return t; }
    if (k === 'fuse') { ev(W, { type: 'panel', panel: 'fuse' }); return t; }
    if (id === 'fuse') { ev(W, { type: 'panel', panel: 'fuse' }); return t; }
    if (id === 'airlock') { ev(W, { type: 'panel', panel: 'airlock' }); return t; }
    if (id === 'reader') { ev(W, { type: 'panel', panel: 'reader' }); return t; }
    if (id === 'sciwall') { ev(W, { type: 'panel', panel: 'tree' }); return t; }
    if (id === 'camwall') { ev(W, { type: 'panel', panel: 'cams' }); return t; }
    if (id === 'chair') { ev(W, { type: 'council' }); return t; }
    if (id === 'safe') { if (W.puz.safe) openLocker(S, 'safe', t); else ev(W, { type: 'panel', panel: 'keypad', which: 'safe' }); return t; }
    if (id === 'coldstore') { coldStore(S); return t; }
    if (id === 'dock') { if (!has(W, 'rod')) sub(W, 'The charging cradle is empty. You need a stun rod.', 'sys'); else { W.busy = { k: 'dock', t: 4, total: 4 }; ev(W, { type: 'busy', k: 'dock', total: 4 }); } return t; }
    if (id === 'bed') { restAtBed(S); return t; }
    if (id === 'morgue') { morgue(S, t); return t; }
    if (k === 'tester') { testCoupling(S, a); return t; }
    if (k === 'repair') { repairPump(S); return t; }
    return t;
  }
  function addDread(W, v) { W.dread = clamp(W.dread + v, 0, 100); }

  function pickSpawn(S, sp) {
    const W = S.world;
    if (W.taken[sp.id]) return;
    if (!addItem(W, sp.it, sp.n || 1)) { const def = L.ITEMS[sp.it], sl = invOf(W, sp.it); sub(W, sl && def.stack ? 'You already carry as many ' + def.name.toLowerCase() + ' as you can hold (' + def.stack + ').' : sl ? 'You already have one.' : 'Your pockets are full. Stash something in a locker first.', 'sys'); ev(W, { type: 'full' }); return; }
    W.taken[sp.id] = 1; ev(W, { type: 'pick', item: sp.it, n: sp.n || 1 });
    if (L.ITEMS[sp.it].chip) { sub(W, (L.ITEMS[sp.it].name) + ' taken. It will fit the reader in the archive.', 'sys'); }
  }
  function openLocker(S, id, t) {
    const W = S.world, p = t.prop || findProp(id);
    if (p && p.need && !has(W, p.need) && !(p.need === 'card1' && (has(W, 'card2') || has(W, 'card3'))) && !(p.need === 'card2' && has(W, 'card3'))) { sub(W, 'Locked. It wants a ' + L.ITEMS[p.need].name.toLowerCase() + '.', 'sys'); ev(W, { type: 'denied' }); return; }
    if (!W.opened[id]) { W.opened[id] = 1; }
    ev(W, { type: 'panel', panel: 'locker', id, label: p ? (p.i && p.i.label) || 'Locker' : 'Locker', stash: !!(p && p.stash), hide: !!(p && /^lockers?$/.test(p.t) && !p.kind), contents: (W.lockerC[id] || []).slice() });
  }
  function findProp(id) { for (const rid of ROOM_LIST) for (const p of L.ROOMS[rid].props) if (p.id === id) return p; return null; }
  function lockerTake(S, id, item) {
    const W = S.world, c = W.lockerC[id] || []; const i = c.indexOf(item); if (i < 0) return false;
    if (!addItem(W, item, 1)) { const def = L.ITEMS[item]; sub(W, invOf(W, item) ? 'You already carry as many ' + def.name.toLowerCase() + ' as you can hold.' : 'Your pockets are full.', 'sys'); return false; }
    c.splice(i, 1); W.lockerC[id] = c; ev(W, { type: 'pick', item, n: 1 });
    if (item === 'lamp') { sub(W, 'The lamp has a good heft. F switches it on.', 'sys'); }
    return true;
  }
  function lockerStash(S, id, item) {
    const W = S.world, p = findProp(id); if (!p || !p.stash) return false;
    const s = invOf(W, item); if (!s || item === 'lamp') return false;
    const n = s.n; takeItem(W, item, n); for (let k = 0; k < n; k++) (W.lockerC[id] = W.lockerC[id] || []).push(item);
    return true;
  }
  function hideIn(S, id) {
    const W = S.world; W.hide = id; ev(W, { type: 'hide', on: true, id }); sub(W, 'You pull the door shut and hold your breath.', 'sys');
  }
  function unhide(S) { const W = S.world; if (!W.hide) return; W.hide = null; ev(W, { type: 'hide', on: false }); }


  /* ---------- the goal line: what to do next. Guidance only (TUNING): it reads the state and changes no rule. ---------- */
  /* Returns { text, room, x, z, iid } or null. The point is a spot on the floor to mark: the thing itself, or the door that leads toward it. */
  /* v0.5b: the same answer the door itself gives (it used to say yes for any closed door, so the objective sent you at a level 2 door with no pass for ever) */
  function canPass(W, d) { return doorOk(W, d).ok; }
  function blockedWhy(W, d) {
    const st = W.doors[d.id], lk = d.lock || {};
    if (st === 'jammed') return 'is jammed: a cutting torch will open it';
    if (lk.lever && !W.puz.lever) return 'has no power: pull the manual release lever beside it';
    if (lk.card && !hasPass(W, 'card' + lk.card)) return 'needs a level ' + lk.card + ' pass: look in the lockers and desks of the ship';
    if (lk.power && !W.circ[lk.power]) return 'has no power: the fuse panel in Ring B feeds it';
    if (lk.code) return 'wants a four-digit code, written in two halves on two notes elsewhere';
    if (lk.lockOuter) return 'is the air-lock outer door: cycle the lock from its panel';
    return 'will not open yet';
  }
  /* v0.9x third playthrough: the lamp burnt its last cell (it burns in lit rooms too), the reactor hall was dark, and the line said "Press F to light your lamp" while F said "The lamp is dead".
     Nothing named where a cell is. When the lamp is dead the goal is the nearest cell (on the floor, or in a locker not yet opened). */
  function cellObjective(S, W) {
    const reach = new Map([[W.room, 0]]); { const q = [W.room]; while (q.length) { const u = q.shift(); for (const n of NEIGH[u]) if (!reach.has(n.to) && canPass(W, n.d)) { reach.set(n.to, reach.get(u) + 1); q.push(n.to); } } }
    let best = null;
    for (const rid of ROOM_LIST) { if (!reach.has(rid)) continue; for (const t of TARGETS[rid]) {
      const k = t.iid.split(':')[0], a = t.iid.split(':')[1]; let ok = false;
      if (t.kind === 'item') ok = !W.taken[t.spawn.id] && t.spawn.it === 'cells'; else if (k === 'locker') ok = !W.opened[a] && (W.lockerC[a] || []).includes('cells') && !(t.prop && t.prop.need && !hasPass(W, t.prop.need));
      if (ok) { const sc = reach.get(rid) * 1000 + hyp(t.x - W.pos.x, t.z - W.pos.z); if (!best || sc < best.sc) best = { t, sc }; } } }
    if (!best) return null; const t = best.t, lead = 'The lamp is dead: ', what = t.kind === 'item' ? 'take a lamp cell' : 'search the ' + String(t.label).replace(/^(Search|Open) (the )?/i, '').toLowerCase() + ' for a lamp cell';
    if (t.room !== W.room) { const path = roomPath(W.room, t.room, (d) => canPass(W, d)), dr = path && doorBetween(W.room, path[1]); return { text: lead + what + ', in the ' + L.ROOMS[t.room].name, room: W.room, x: dr ? dr.x : t.x, z: dr ? dr.z : t.z, iid: t.iid, far: true, cell: true }; }
    return { text: lead + what, room: t.room, x: t.x, z: t.z, iid: t.iid, cell: true };
  }
  function objective(S) {
    let o = objective0(S); const W = S && S.world; if (!o || !W) return o;
    // session 7: the first honest hand run was taken by the keeper in Section 9 and the goal line only said "go back". Say what to do while it hunts, and before the lock, arm yourself.
    { const P = W.pres;
      if (P && (P.kind === 'keeper' || P.kind === 'saboteur') && (P.state === 'hunt' || P.state === 'stunned') && P.room === W.room && !W.hide && hyp(P.x - W.pos.x, P.z - W.pos.z) < 11) {
        const armed = has(W, 'rod') && W.rodC > 0; return Object.assign({}, o, { text: P.state === 'stunned' ? 'It is down for a few seconds. Go: hold Shift and run to the door' : 'It is hunting you. Hold Shift and run for the door' + (armed ? ', or face it and use the rod (Space, or the Rod button) when it is close' : ', or hide in a locker with the lamp out') }); }
      const toLock = o.iid === 'locker:lk_suit' || o.iid === 'airlock' || o.iid === 'door:d_x_lock' || o.iid === 'door:d_lock_sealed' || String(o.iid).startsWith('poi:s_');
      const card = has(W, 'card1') || has(W, 'card2') || has(W, 'card3'), sec = findTarget('locker:lk_sec');
      if (toLock && !has(W, 'rod') && (W.lockerC.lk_sec || []).includes('rod') && card && sec && W.room !== 'sealed' && W.room !== 'airlock' && W.pres && (W.pres.kind === 'keeper' || W.pres.kind === 'saboteur')) {
        let x = sec.x, z = sec.z, far = false; if (sec.room !== W.room) { const path = roomPath(W.room, sec.room, (d) => canPass(W, d)), dr = path && doorBetween(W.room, path[1]); if (dr) { x = dr.x; z = dr.z; far = true; } else far = false; }
        if (sec.room === W.room || far) o = { text: 'A hunter is loose aboard, and Section 9 is its ground. Take the stun rod from the security cabinet first' + (sec.room === W.room ? '' : ', in the ' + L.ROOMS[sec.room].name), room: far ? W.room : sec.room, x, z, iid: sec.iid, far, gate: true, note: o.note }; }
    }
    if (!W.lamp && (W.lampT || 0) <= 0 && has(W, 'lamp') && !has(W, 'cells') && !o.cell) { const c = cellObjective(S, W); if (c) { c.note = o.note; o = c; } }      // (session 6: no early return, so a dead lamp with full pockets also says what to leave)      // (always, not only when the room is dark: a goal that depends on the room you stand in flips as you cross the door)
    // v0.9x playtest (second playthrough): standing in the vented lock with the outer door open, the line only named the way home ("take the case to the council") and the inner door answered with an interlock message. Say how to get back in.
    if ((W.room === 'airlock' || W.room === 'sealed') && W.air && W.air.press !== 'norm' && !o.stash && o.iid !== 'door:d_lock_sealed' && !String(o.iid).startsWith('poi:s_') && !/^(read:radio|item:sp_keycode)/.test(o.iid || '')) {
      const panel = findTarget('airlock'), at = W.room === 'airlock';
      if (panel && at) return Object.assign({}, o, { text: 'The lock is at vacuum. Use the air-lock controls: seal both doors, equalise, then open the inner door to go home', room: 'airlock', x: panel.x, z: panel.z, iid: 'airlock', far: false, gate: true });
      if (!at) return Object.assign({}, o, { text: 'Go back through the outer door to the air-lock (the suit holds three minutes of air), then equalise it from its panel', room: 'sealed', iid: 'door:d_lock_sealed' });
    }
    // v0.9x playtest: eight pockets fill up (lamp, cells, passes, tester, fuse, rod, four chips...), and the line kept naming a pick-up that would be refused. Say what to leave, and where.
    const picks = (o.gate || o.cell) && o.iid && (o.iid.startsWith('item:') || o.iid === 'morgue' || o.iid === 'safe' || (o.iid.startsWith('locker:') && (W.lockerC[o.iid.slice(7)] || []).some((i) => !has(W, i)))) && !o.stash;
    if (!(picks && W.inv.length >= L.SLOTS && !spentOf(W).length)) return o;       // spent passes and chips leave by themselves (dropSpent)
    const t0 = o.iid.startsWith('item:') ? findTarget(o.iid) : null, it0 = t0 && t0.spawn && t0.spawn.it;
    if (it0 && invOf(W, it0) && L.ITEMS[it0].stack && invOf(W, it0).n < L.ITEMS[it0].stack) return o;
    const pref = [has(W, 'card2') || has(W, 'card3') ? 'card1' : null, has(W, 'card3') ? 'card2' : null, W.puz.testedPort || W.puz.coupling ? 'tester' : null, W.puz.cold ? 'chipA' : null, W.puz.cold ? 'chipB' : null, W.puz.cold ? 'chipC' : null, W.puz.cold ? 'chipD' : null, W.doors.d_arch_g === 'open' && W.doors.d_g_ws === 'open' ? 'torch' : null, 'tester', 'card1', 'chipE', 'suit', 'fuse', 'part_gasket', 'torch'].filter(Boolean);      // session 6 (touch play, act 2): with lamp, spare fuse, gasket, cells, two chips, a pass and the third chip in hand the list was empty, the goal line named a pick-up the game refused, and a first-timer stood at the desk forever; a spare fuse and a gasket (both can be fetched again) are the last things to leave
    const give = pref.find((i) => has(W, i) && L.ITEMS[i]); if (!give) return o;
    let lk = (TARGETS[W.room] || []).find((t) => t.prop && t.prop.stash && t.iid.startsWith('locker:'));
    if (!lk) {
      const reach = new Map([[W.room, 0]]), q = [W.room]; while (q.length) { const u = q.shift(); for (const n of NEIGH[u]) if (!reach.has(n.to) && canPass(W, n.d)) { reach.set(n.to, reach.get(u) + 1); q.push(n.to); } }
      let bh = 99; for (const rid of ROOM_LIST) if (reach.has(rid) && reach.get(rid) < bh) { const c = TARGETS[rid].find((t) => t.prop && t.prop.stash && t.iid.startsWith('locker:')); if (c) { lk = c; bh = reach.get(rid); } }
    }
    if (!lk) return o;
    let x = lk.x, z = lk.z, far = false;
    if (lk.room !== W.room) { const path = roomPath(W.room, lk.room, (d) => canPass(W, d)), dr = path && doorBetween(W.room, path[1]); if (dr) { x = dr.x; z = dr.z; } far = true; }
    const where = lk.room === W.room ? 'the ' + String(lk.label).replace(/^(Search|Open) (the )?/i, '').replace(/ \(stash\)/, '').toLowerCase() : 'a locker, in the ' + L.ROOMS[lk.room].name;
    return { text: 'Your pockets are full: leave the ' + (/^data chip/i.test(L.ITEMS[give].name) ? L.ITEMS[give].name.charAt(0).toLowerCase() + L.ITEMS[give].name.slice(1) : L.ITEMS[give].name.toLowerCase()) + ' in ' + where + ' (not needed right now), then ' + o.text.charAt(0).toLowerCase() + o.text.slice(1), room: far ? W.room : lk.room, x, z, iid: lk.iid, far, stash: give, note: o.note };
  }
  function objective0(S) {
    const W = S && S.world; if (!W || S.over) return null;
    const rname = (id) => L.ROOMS[id].name;
    const reach = new Map([[W.room, 0]]); { const q = [W.room]; while (q.length) { const u = q.shift(); for (const n of NEIGH[u]) if (!reach.has(n.to) && canPass(W, n.d)) { reach.set(n.to, reach.get(u) + 1); q.push(n.to); } } }
    const todo = [];
    for (const rid of ROOM_LIST) {
      if (!reach.has(rid)) continue;
      for (const t of TARGETS[rid]) {
        if (t.quiet) continue; const k = t.iid.split(':')[0], a = t.iid.split(':')[1]; let label = t.label, open = false, rich = false;
        if (t.kind === 'item') { open = !W.taken[t.spawn.id] && canAdd(W, t.spawn.it); label = t.label; }
        else if (k === 'poi') { const p = D.POIS[a]; if (!p) continue; if (p.lock === 'P1' && !W.circ.cams || p.lock === 'P3' && !W.puz.pump || p.lock === 'P4' && !W.puz.cold) continue; if (p.room === 'sealed' && rid !== 'sealed') continue; const cl = R.cluesAt(S, a).some((c) => !S.myst.clues[c.id] && !c.poi.startsWith('role:')); open = cl || !(W.seen && W.seen[a]); rich = cl; label = 'Look at ' + p.name.toLowerCase(); }
        else if (k === 'read') open = !W.read[a];
        else if (k === 'locker') { open = !W.opened[a] && !(t.prop && t.prop.need && !hasPass(W, t.prop.need)); label = 'Search the ' + String(t.label).replace(/^(Search|Open) (the )?/i, '').toLowerCase(); }
        else if (k === 'lever') { open = !W.puz.lever; label = 'Pull the manual release lever by the inner door'; }
        else if (t.iid === 'morgue') { open = !W.seenCut.morgue || (W.lockerC.morgue || []).length > 0; label = 'Open the mortuary drawers (the level 2 pass is kept here)'; }      // v0.5b: the only level 2 pass lay in a drawer the guidance never named, so the bridge door was a dead end
        if (open) todo.push({ t, label, rich, hops: reach.get(rid), d: hyp(t.x - W.pos.x, t.z - W.pos.z) });
      }
    }
    // the opening is a fixed order: the controller, the lockers, the lever
    const first = (iid) => todo.find((q) => q.t.iid === iid);
    const lead = !W.puz.lever ? first('poi:v_ctrl') || first('locker:lk_cryo_a') || first('locker:lk_cryo_b') || first('lever:cryo') : null;
    todo.sort((p1, p2) => (p2.rich - p1.rich) || p1.hops - p2.hops || p1.d - p2.d);      // what holds a clue first, then the nearest
    // v0.9x playtest: the line used to send you to the council after one clue ("found something and nothing rich left"), while a clue this act offers still sat behind the mortuary pass and the bridge door.
    // Now: the clues this act offers are counted; while one is missing the line walks you through what stands in front of it (pass, fuse, code, torch, chips, air-lock); only when all are found does it say the ship has given what it will.
    const prog = actProgress(S), miss = prog.miss;
    const note = prog.total ? prog.found + ' of ' + prog.total + ' clues found this act' : '';
    const care = R.shipCare ? R.shipCare(S) : null;      // session 6: at the chair the line also says what keeps the ship alive
    const withNote = (o) => { if (o) o.note = note + (care && o.iid === 'chair' ? (note ? '. ' : '') + care : ''); return o; };
    const enough = !miss.length && prog.total > 0 && !todo.some((q) => q.rich) && W.room !== undefined;      // every clue this act offers is found: the rest is browsing, and the council is where time passes
    let pick = lead || (todo[0] && todo[0].rich ? todo[0] : null);
    if (!pick && miss.length) { const g = gate(S, reach, miss, todo); if (g) { g.gate = true; return withNote(g); } }
    if (!pick && !enough) pick = todo[0];
    if (pick) {
      const t = pick.t; let x = t.x, z = t.z;
      if (t.room !== W.room) { const path = roomPath(W.room, t.room, (d) => canPass(W, d)); const nx = path && path[1], dr = nx && doorBetween(W.room, nx); if (dr) { x = dr.x; z = dr.z; } return withNote({ text: pick.label + ', in the ' + rname(t.room), room: W.room, x, z, iid: t.iid, far: true }); }
      return withNote({ text: pick.label + (lead && t.iid !== 'lever:cryo' ? ', then pull the release lever beside the door' : ''), room: t.room, x, z, iid: t.iid });      // v0.5: the lever is the way out: it is named from the first line
    }
    // nothing left to find where you can go: what is in the way
    let best = null;
    for (const d of L.DOORS) { const ra = reach.has(d.a), rb = reach.has(d.b); if (ra === rb || canPass(W, d)) continue; const near = ra ? d.a : d.b, far = ra ? d.b : d.a; if (W.doors[d.id] === 'open') continue; const h = reach.get(near); if (!best || h < best.h) best = { d, near, far, h }; }
    if (best && !enough) { const t = { x: best.d.x, z: best.d.z }; if (best.near !== W.room) { const path = roomPath(W.room, best.near, (d) => canPass(W, d)), nx = path && path[1], dr = nx && doorBetween(W.room, nx); if (dr) { t.x = dr.x; t.z = dr.z; } return withNote({ text: 'The door to ' + rname(best.far) + ' ' + blockedWhy(W, best.d) + ' (' + rname(best.near) + ')', room: W.room, x: t.x, z: t.z, iid: 'door:' + best.d.id, far: true }); } return withNote({ text: 'The door to ' + rname(best.far) + ' ' + blockedWhy(W, best.d), room: W.room, x: t.x, z: t.z, iid: 'door:' + best.d.id }); }
    // the ship has given what it will: take it to the council, and say why (the rest of the ship opens as the years pass)
    const seat = L.SEAT, why = !prog.total ? '' : S.act >= 3 ? 'All ' + prog.total + ' clues the ship holds are found. Pin them on the corkboard (N), then put the case to the council. ' : 'All ' + prog.total + ' clues this stretch of the voyage offers are found; more of the ship opens as the years pass. ';
    if (W.room !== 'council') { const path = roomPath(W.room, 'council', (d) => canPass(W, d)), nx = path && path[1], dr = nx && doorBetween(W.room, nx); return withNote({ text: S.act >= 3 && prog.total ? 'All ' + prog.total + ' clues the ship holds are found. Pin them on the corkboard (N), then take the case to the council chamber' : why + 'Take what you have found to the council chamber', room: W.room, x: dr ? dr.x : seat.x, z: dr ? dr.z : seat.z, iid: 'chair', far: true }); }
    return withNote({ text: S.act >= 3 && prog.total ? 'Sit in the chair (E) and put the case to the council: open the Accuse card' : why + 'Sit in the chair at the table (E)', room: 'council', x: seat.x + 0.4, z: seat.z, iid: 'chair' });
  }
  /* the clues on offer this act (shared seeds and the true cause's), found and missing */
  function actProgress(S) {
    const cs = D.CLUES.filter((c) => c.act <= S.act && (!D.clueOwner(c) || D.clueOwner(c) === S.truth));
    const miss = cs.filter((c) => !S.myst.clues[c.id]); return { total: cs.length, found: cs.length - miss.length, miss };
  }
  const CARD_AT = { 1: ['locker:lk_cryo_b', 'a level 1 pass is in the cryo bay duty locker'], 2: ['morgue', 'the level 2 pass is kept in the mortuary drawers'], 3: ['safe', 'the level 3 pass is in the captain\'s safe'] };
  function findTarget(iid) { for (const rid of ROOM_LIST) { const t = TARGETS[rid].find((q) => q.iid === iid); if (t) return t; } return null; }
  /* what stands between you and the nearest missing clue, as one concrete step. Returns an objective or null. */
  function gate(S, reach, miss, todo) {
    const W = S.world, rname = (id) => L.ROOMS[id].name;
    const aimAt = (t, text) => { if (!t) return null; let x = t.x, z = t.z; if (t.room !== W.room) { const path = roomPath(W.room, t.room, (d) => canPass(W, d)); if (!path) return null; const nx = path[1], dr = doorBetween(W.room, nx); if (dr) { x = dr.x; z = dr.z; } return { text: text + ', in the ' + rname(t.room), room: W.room, x, z, iid: t.iid, far: true }; } return { text, room: t.room, x, z, iid: t.iid }; };
    const open = (t) => { const k = t.iid.split(':')[0], a = t.iid.split(':')[1]; if (t.kind === 'item') return !W.taken[t.spawn.id]; if (k === 'locker') return !W.opened[a]; if (t.iid === 'morgue') return !W.seenCut.morgue || (W.lockerC.morgue || []).length > 0; if (k === 'read') return !W.read[a]; return true; };
    // go to t (named text); when t is itself behind a door you cannot pass, solve that door first (depth-limited)
    const toward = (t, text, depth) => {
      if (!t) return null; if (reach.has(t.room)) return aimAt(t, text); if ((depth || 0) > 4) return null;
      const path = roomPath(W.room, t.room, null); if (!path) return null; let u = W.room;
      for (let i = 1; i < path.length; i++) { const d = doorBetween(u, path[i]); u = path[i]; if (!d || canPass(W, d)) continue; return needDoor(d, (depth || 0) + 1); }
      return null;
    };
    const fuseStep = (why, depth) => { const panel = findTarget('fuse'); if (has(W, 'fuse')) return toward(panel, 'Put a fuse in the ' + why + ' circuit on the fuse panel', depth); const it = todo.map((q) => q.t).find((t) => t.kind === 'item' && t.spawn.it === 'fuse'); if (it) return toward(it, 'Take the spare fuse (the ' + why + ' circuit needs one)', depth); return toward(panel, 'Free a fuse from a circuit you can spare on the fuse panel, for the ' + why + ' circuit', depth); };
    const needDoor = (d, depth) => {
      const lk = d.lock || {}, st = W.doors[d.id];
      if (st === 'jammed') { if (has(W, 'torch')) return toward(findTarget('door:' + d.id) || { room: d.a, x: d.x, z: d.z, iid: 'door:' + d.id }, 'The torch is low on gas: this door is jammed', depth); return W.opened.lk_tools && !has(W, 'torch') ? null : toward(findTarget('locker:lk_tools'), 'Take the cutting torch from the workshop tool cabinet (a jammed door ahead)', depth); }
      if (lk.lever && !W.puz.lever) return toward(findTarget('lever:cryo'), 'Pull the manual release lever', depth);
      if (lk.card && !(has(W, 'card' + lk.card) || (lk.card <= 1 && has(W, 'card2')) || (lk.card <= 2 && has(W, 'card3')))) { const h = CARD_AT[lk.card], ht = h && findTarget(h[0]);
        if (ht && h[0] === 'safe' && !W.puz.safe) { const a = findTarget('read:log_b'), b = findTarget('read:log_bl'); if (a && !W.read.log_b) return toward(a, 'Read the bridge watch log: half of the safe combination (the level 3 pass is in the captain\'s safe)', depth); if (b && !W.read.log_bl) return toward(b, 'Read the blister watch ledger: the other half of the safe combination', depth); }
        return ht && open(ht) ? toward(ht, 'Get the level ' + lk.card + ' pass: ' + h[1], depth) : null; }
      if (lk.power && !W.circ[lk.power]) return fuseStep(lk.power, depth);
      if (lk.code && !W.puz[lk.code + 'Open']) { const a = findTarget('read:diary_q'), b = findTarget('read:note_m'); if (a && !W.read.diary_q) return toward(a, 'Read the first half of the archive code on the shared diary terminal', depth); if (b && !W.read.note_m) return toward(b, 'Read the second half of the archive code on the duty note', depth); return toward(findTarget('door:' + d.id) || { room: d.a, x: d.x, z: d.z, iid: 'door:' + d.id }, 'Key the archive code into the door lock', depth); }
      if (lk.lockOuter && !has(W, 'suit') && !W.opened.lk_suit) return toward(findTarget('locker:lk_suit'), 'Take the pressure suit from the suit locker (the outer air-lock door needs it)', depth);
      if (lk.lockOuter && W.air2 !== 'vac') return toward(findTarget('airlock'), 'Cycle the air-lock from its panel: seal both doors, pump, open the outer door', depth);
      return null;
    };
    const wants = [];
    for (const c of miss) { const t = c.poi.startsWith('role:') ? findTarget('npc:' + c.poi.slice(5)) : findTarget(c.poi === 'm_morgue' ? 'morgue' : c.poi === 'a_vault' ? 'coldstore' : 'poi:' + c.poi); if (!t) continue; const hops = reach.has(t.room) ? reach.get(t.room) : 50 + ((roomPath(W.room, t.room, null) || []).length); wants.push({ c, t, hops }); }
    wants.sort((a, b) => a.hops - b.hops || a.c.act - b.c.act);
    // v0.9x playtest (second playthrough): the nearest clue is measured from where you stand, so in Ring B the line said "read the duty note" and in Ring C "put a fuse in the doors circuit", and walking either way just flipped it for ever.
    // The clue the line is working on is now kept (W.gateFocus) until it is found, so the line holds one errand.
    const fi = wants.findIndex((w) => w.c.id === W.gateFocus); if (fi > 0) wants.unshift(wants.splice(fi, 1)[0]);
    for (const w of wants) {
      W.gateFocus = w.c.id;
      const t = w.t, what = t.kind === 'npc' ? 'Talk to the ' + (L.ROOMS[t.room].npcs.find((n) => 'npc:' + n.role === t.iid) || { role: 'person' }).role + ' (if Ask gets nothing, try Press, then Offer a favour)' : t.iid === 'morgue' ? 'Open the mortuary drawers (the level 2 pass is kept in them)' : t.iid === 'coldstore' ? 'Open the cold-storage cabinet' : 'Look at ' + String(t.label).replace(/^(Read|Look at|Open|Examine) (the )?/i, '').toLowerCase();
      if (reach.has(t.room)) {
        const p = D.POIS[w.c.poi], lock = p && p.lock;
        if (lock === 'P1' && !W.circ.cams) { const o = fuseStep('cameras'); if (o) return o; }
        if (lock === 'P3' && !W.puz.pump) { if (has(W, 'part_seal')) { const r = TARGETS[t.room].find((q) => q.iid.startsWith('repair:')); if (r) return aimAt(r, 'Press the G-9 seal into the pump housing'); } const cr = findTarget('locker:cr_ws3'); if (cr && open(cr)) { const o = toward(cr, 'Fetch the pump seal G-9 from the workshop crates', 0); if (o) return o; } continue; }
        if (lock === 'P4' && !W.puz.cold) {
          const chips = [['chipA', 'locker:lk_q1'], ['chipB', 'item:sp_chipB'], ['chipC', 'item:sp_chipC'], ['chipD', 'item:sp_chipD']].filter(([c]) => !has(W, c));
          for (const [c, iid] of chips) { const ct = findTarget(iid); if (ct && (open(ct) || (iid.startsWith('locker:') && (W.lockerC[iid.slice(7)] || []).includes(c)))) { const o = toward(ct, 'Find data chip ' + c.slice(4) + ' (all four go in the archive reader, in date order)'); if (o) return o; } }
          if (!chips.length) { const rd = findTarget('reader'); if (rd) { const o = toward(rd, 'Slot the four data chips in date order at the archive reader'); if (o) return o; } }
          continue;
        }
        if (t.room === 'sealed' || reach.has(t.room)) { if (t.kind === 'npc' && !npcPresent(S, t.iid.slice(4))) continue; return aimAt(t, what); }
      }
      // the room is behind something: the first door on the plain route that you cannot pass yet
      { const o = toward(t, what, 0); if (o) return o; }
    }
    return null;
  }
  function examine(S, poi) {
    const W = S.world, p = D.POIS[poi]; if (!p) return; (W.seen = W.seen || {})[poi] = 1;
    const lock = p.lock;
    if (lock === 'P1' && !W.circ.cams) { sub(W, 'The camera node has no power. The cameras circuit on the fuse panel is dead.', 'sys'); return; }
    if (lock === 'P3' && !W.puz.pump) { sub(W, 'The grille is bolted behind the pump housing. Fix the pump first.', 'sys'); return; }
    if (lock === 'P4' && !W.puz.cold) { sub(W, 'Sealed cabinet.', 'sys'); return; }
    if (!roomLit(S, W.room) && !W.lamp) { sub(W, 'Too dark to read. Switch the lamp on (F).', 'sys'); return; }
    if (poi === 'x_panel' && S.truth === 'D' && !W.puz.relay) {
      if (has(W, 'part_relay')) { takeItem(W, 'part_relay'); W.puz.relay = true; W.pres.tripT = 1e9; sub(W, 'You swap the chattering relay for the spare. The panel stops clicking.', 'sys'); R.findClue(S, 'Df', 'repair'); S.dials.power = clamp(S.dials.power + 4, 0, 100); ev(W, { type: 'repair', what: 'relay' }); W.resolved = true; return; }
    }
    if (D.POIS[poi].room === 'sealed') addDread(W, 3);
    const avail = R.cluesAt(S, poi).filter((c) => !S.myst.clues[c.id] && !c.poi.startsWith('role:'));
    if (avail.length) {
      const c = avail[0]; R.findClue(S, c.id, 'examine'); W.foundNow++;
      ev(W, { type: 'read', title: p.name, text: c.text, kind: 'clue', clue: c.id });
    } else {
      const again = R.cluesAt(S, poi).filter((c) => S.myst.clues[c.id] && !c.poi.startsWith('role:'));
      ev(W, { type: 'read', title: p.name, text: again.length ? again[0].text + ' (already in your notebook)' : p.base, kind: 'note' });
    }
    if (poi === 'm_pharm' && !W.pharmTaken) { W.pharmTaken = 1; lockerOpenPharm(S); }
  }
  function lockerOpenPharm(S) { const W = S.world; openLocker(S, 'lk_pharm', { prop: findProp('lk_pharm') }); }

  function morgue(S, t) {
    const W = S.world;
    if (!W.seenCut.morgue) { W.seenCut.morgue = 1; ev(W, { type: 'cut', id: 'morgue' }); }
    examine(S, 'm_morgue');
    if ((W.lockerC.morgue || []).length) ev(W, { type: 'panel', panel: 'locker', id: 'morgue', label: 'Drawer 14', stash: false, hide: false, contents: W.lockerC.morgue.slice() });
  }
  function coldStore(S) {
    const W = S.world;
    if (!W.puz.cold) { sub(W, 'The cabinet wants a key phrase. Four chips from around the ship hold the profile it was sealed against; the reader in the archive can put them in order.', 'sys'); return; }
    examine(S, 'a_vault');
  }
  function restAtBed(S) {
    const W = S.world;
    if (!roomLit(S, 'medbay')) { sub(W, 'The bay is dark. You cannot rest here.', 'sys'); return; }
    if (W.restedAt === W.excursions) { sub(W, 'You have already rested this watch.', 'sys'); return; }
    W.restedAt = W.excursions; W.catches = Math.max(0, (W.catches || 0) - 1); W.hp = clamp(W.hp + 30, 0, 100); W.dread = Math.min(W.dread, 30); ev(W, { type: 'rest' }); sub(W, 'You sit on the edge of the bed and breathe until your hands are still.', 'sys');
  }
  function radioTouch(S) {
    const W = S.world; if (S.truth !== 'C1') return;
    if (!W.pres.talked) sub(W, 'Someone is listening. Switch the lamp off and keep still.', 'sys');
  }

  /* ---------- puzzles ---------- */
  function fuseSet(S, ckt, on) {
    const W = S.world; if (!(ckt in W.circ) || ckt === 'lights' && false) return { ok: false };
    const used = Object.keys(W.circ).filter((k) => W.circ[k] && k !== 'lights' || k === 'lights' && W.circ[k]).length;
    const total = count(W, 'fuse') + used - (W.circ.lights ? 0 : 0);
    if (on && !W.circ[ckt]) { if (!has(W, 'fuse')) return { ok: false, msg: 'You have no fuse to put in.' }; takeItem(W, 'fuse'); W.circ[ckt] = true; ev(W, { type: 'circ', ckt, on: true }); }
    else if (!on && W.circ[ckt]) { if (!addItem(W, 'fuse', 1)) return { ok: false, msg: 'Your pockets are full: you could not carry the fuse.' }; W.circ[ckt] = false; ev(W, { type: 'circ', ckt, on: false }); }
    if (ckt === 'cool' && W.circ.cool) S.dials.power = clamp(S.dials.power + 2, 0, 100);
    return { ok: true };
  }
  function keypadTry(S, which, digits) {
    const W = S.world, ok = String(digits) === W.codes[which];
    if (ok) {
      W.puz[which + 'Open'] = 1;
      if (which === 'archive') { W.doors.d_q_arch = 'open'; ev(W, { type: 'door', id: 'd_q_arch', open: true }); }
      if (which === 'safe') { W.puz.safe = 1; ev(W, { type: 'panel', panel: 'locker', id: 'safe', label: 'Captain\'s safe', stash: false, hide: false, contents: (W.lockerC.safe || []).slice() }); }
      sub(W, 'The lock clicks.', 'sys'); return { ok: true };
    }
    addDread(W, 4); W.alarm = Math.min(30, W.alarm + 6); sub(W, 'Wrong code. A tone sounds somewhere down the ring.', 'sys');
    if (W.pres.kind === 'saboteur') W.pres.lastKnown = { x: W.pos.x, z: W.pos.z, room: W.room };
    return { ok: false };
  }
  function profileTry(S, order) {                       // order: chips in the order the player slotted them
    const W = S.world, fr = profileOf(S), right = fr.slice().sort((a, b) => a.yr - b.yr).map((f) => f.chip);
    if (!right.every((c) => has(W, c))) return { ok: false, msg: 'You need all four chips A to D.' };
    if (order.join() !== right.join()) { addDread(W, 2); return { ok: false, msg: 'The fragments do not follow. The dates do not run in order.' }; }
    W.puz.profile = true; W.puz.cold = true; const cid = PROFILE_CLUE[S.truth]; R.findClue(S, cid, 'profile'); W.foundNow++;
    ev(W, { type: 'read', title: 'Profile reconstructed', text: right.map((c) => fr.find((f) => f.chip === c).text).join(' ') + ' The cold storage cabinet answers to the closing line.', kind: 'clue', clue: cid });
    return { ok: true };
  }
  function repairPump(S) {
    const W = S.world;
    if (W.puz.pump) { sub(W, 'The pump runs sweetly.', 'sys'); return; }
    if (has(W, 'part_seal')) { takeItem(W, 'part_seal'); W.puz.pump = true; S.dials.life = clamp(S.dials.life + 3, 0, 100); ev(W, { type: 'repair', what: 'pump' }); sub(W, 'You press the seal home and the pump coughs, then runs. The duct grille now comes free.', 'sys'); return; }
    if (['part_gasket', 'part_valve', 'part_coupling'].some((p) => has(W, p))) { sub(W, 'That part does not fit. The housing is stencilled G-9.', 'sys'); return; }
    sub(W, 'The housing is cracked at the seal, stencilled G-9. You need that part (see the workshop crates).', 'sys');
  }
  function testCoupling(S, id) {
    const W = S.world;
    if (W.puz.coupling) { sub(W, 'The loop is sound.', 'sys'); return; }
    if (id === 'port') {
      if (!has(W, 'tester')) { sub(W, 'A test port. You need a pressure tester.', 'sys'); return; }
      ev(W, { type: 'read', title: 'Pressure test, outer door', text: W.air2 === 'norm' ? 'The tester reads 100 kPa: the lock holds air.' : 'The tester reads 0.0 kPa. Beyond the outer door is vacuum. You will need the suit from the locker.', kind: 'note' }); W.puz.testedPort = 1; return;
    }
    if (W.puz.tested[id] && id === W.leak && has(W, 'part_coupling')) {
      takeItem(W, 'part_coupling'); W.puz.coupling = true; W.pres.stage = 0; S.dials.power = clamp(S.dials.power + 10, 0, 100); ev(W, { type: 'repair', what: 'coupling' });
      sub(W, 'The new coupling seats with a clunk. The pressure steadies and the hall stops ticking.', 'sys'); return;
    }
    if (!has(W, 'tester')) { sub(W, 'Warm to the touch. A pressure tester would tell you which one weeps.', 'sys'); return; }
    W.puz.tested[id] = 1;
    const leak = id === W.leak;
    ev(W, { type: 'read', title: 'Pressure test, ' + id.replace('cpl_', 'coupling ').toUpperCase(), text: leak ? 'The needle drops 14 percent in ten seconds. This coupling is weeping. Replace it with part K-7.' : 'The needle holds. This coupling is sound.', kind: 'note' });
    if (leak && has(W, 'part_coupling')) sub(W, 'You have K-7 on you. Interact again to fit it.', 'sys');
  }
  function airlockOp(S, op) {
    const W = S.world, A = W.air;
    A.inner = W.doors.d_x_lock === 'open' ? 'open' : 'closed'; A.outer = W.doors.d_lock_sealed === 'open' ? 'open' : 'closed';
    const msg = (t) => { sub(W, t, 'sys'); return { ok: false, msg: t }; };
    if (W.pumping) return msg('The pump is running.');
    if (op === 'seal_inner') { W.doors.d_x_lock = 'closed'; A.inner = 'closed'; ev(W, { type: 'door', id: 'd_x_lock', open: false }); return { ok: true }; }
    if (op === 'seal_outer') { W.doors.d_lock_sealed = 'closed'; A.outer = 'closed'; ev(W, { type: 'door', id: 'd_lock_sealed', open: false }); return { ok: true }; }
    if (op === 'pump') { if (A.inner !== 'closed' || A.outer !== 'closed') return msg('Both doors must be sealed first.'); if (A.press === 'vac') return msg('Already at vacuum.'); W.pumping = { t: T.PUMP_SEC, to: 'vac' }; ev(W, { type: 'busy', k: 'pump', total: T.PUMP_SEC }); return { ok: true }; }
    if (op === 'equalise') { if (A.inner !== 'closed' || A.outer !== 'closed') return msg('Both doors must be sealed first.'); if (A.press === 'norm') return msg('Already at pressure.'); W.pumping = { t: T.PUMP_SEC, to: 'norm' }; ev(W, { type: 'busy', k: 'pump', total: T.PUMP_SEC }); return { ok: true }; }
    if (op === 'open_outer') {
      if (A.press === 'norm') { W.doors.d_lock_sealed = 'open'; A.outer = 'open'; A.press = 'vac'; W.air2 = 'vac'; decompress(S); return { ok: true, blow: true }; }
      W.doors.d_lock_sealed = 'open'; A.outer = 'open'; ev(W, { type: 'door', id: 'd_lock_sealed', open: true });
      if (!W.seenCut.sealed) { W.seenCut.sealed = 1; ev(W, { type: 'cut', id: 'sealed' }); }
      if (S.truth === 'C2' && W.pres.state === 'dormant') wakeKeeper(S);
      return { ok: true };
    }
    if (op === 'open_inner') {
      if (A.outer === 'open') return msg('The outer door is open. Seal it first.');
      if (A.press === 'vac') { W.doors.d_x_lock = 'open'; A.inner = 'open'; A.press = 'norm'; W.air2 = 'norm'; decompress(S); return { ok: true, blow: true }; }
      W.doors.d_x_lock = 'open'; A.inner = 'open'; ev(W, { type: 'door', id: 'd_x_lock', open: true }); return { ok: true };
    }
    return { ok: false };
  }
  function decompress(S) {
    const W = S.world; W.hp = clamp(W.hp - 22, 0, 100); addDread(W, 18); W.alarm = 40; ev(W, { type: 'bang', what: 'decompress' }); sub(W, 'The lock vents with a roar. Wind tears at your coat and the ring alarm starts.', 'sys');
    S.dials.hull = clamp(S.dials.hull - 1.2, 0, 100);
  }
  /* session 7 (TUNING): the honest hand run (seed 21) was taken in the chamber: the keeper woke 1.6 m from the clue and landed two hits in a few seconds. It now wakes in the far corner and takes 4.5 s to get up, so a player who reads and goes is not taken. */
  function wakeKeeper(S) { const P = S.world.pres; P.room = 'sealed'; P.x = 45.6; P.z = 41.4; P.prev = 'hunt'; P.stun = 4.5; P.state = 'stunned'; P.lastKnown = { x: S.world.pos.x, z: S.world.pos.z, room: S.world.room }; sub(S.world, 'Something moves in the cold behind the cage.', 'warn'); }
  function ventLock(S) {                                     // from the reactor hall door panel: seal and vent the air-lock
    const W = S.world, A = W.air, P = W.pres;
    W.doors.d_x_lock = 'closed'; W.doors.d_lock_sealed = 'closed'; A.press = 'vac'; W.air2 = 'vac'; ev(W, { type: 'door', id: 'd_x_lock', open: false });
    if (P.kind === 'keeper' && P.room === 'airlock' && P.state !== 'dormant' && P.state !== 'contained') { P.state = 'contained'; W.contained = true; R.findClue(S, 'C2i', 'contain'); W.foundNow++; W.resolved = true; ev(W, { type: 'cut', id: 'contain' }); sub(W, 'The lock is sealed and vented. The thing inside stops moving. It will not be coming out.', 'sys'); S.myst.contained = true; }
    else sub(W, 'The air-lock is sealed and vented.', 'sys');
    return true;
  }

  /* ---------- the lamp and the rod ---------- */
  function toggleLamp(S) {
    const W = S.world; if (!has(W, 'lamp')) return;
    if (W.lamp) { W.lamp = false; ev(W, { type: 'lamp', on: false }); return; }
    if (W.lampT <= 0) { if (count(W, 'cells') > 0) { takeItem(W, 'cells'); W.lampT = T.CELL_SEC; sub(W, 'You slot a fresh cell into the lamp.', 'sys'); } else { sub(W, 'The lamp is dead. No cells left.', 'sys'); return; } }
    W.lamp = true; ev(W, { type: 'lamp', on: true });
  }
  function rod(S) {
    const W = S.world; if (!has(W, 'rod') || W.busy) return false;
    if (W.rodC <= 0) { sub(W, 'The rod is flat. Charge it at the workshop dock.', 'sys'); return false; }
    ev(W, { type: 'rod' });
    const P = W.pres, fx = Math.sin(W.face), fz = Math.cos(W.face);
    // a camera node in reach: burn it out (Truth A)
    const cams = (TARGETS[W.room] || []).concat([]).filter((t) => t.prop && t.prop.t === 'cam'); void cams;
    const camProp = L.ROOMS[W.room].props.find((p) => p.t === 'cam');
    if (camProp && hyp(camProp.x - W.pos.x, camProp.z - W.pos.z) < 3.2 && !W.camBroken[W.room]) { W.camBroken[W.room] = 1; W.rodC--; sub(W, 'The rod arcs into the camera node. Its red eye dies.', 'sys'); ev(W, { type: 'cambreak', room: W.room }); if (P.kind === 'warden') { P.alert = 0; if (W.lock[W.room] === 'warden') releaseWarden(S); } return true; }
    if (P.room === W.room && P.kind !== 'warden' && P.kind !== 'fault' && P.state !== 'dormant' && P.state !== 'contained' && P.state !== 'stunned') {
      const dx = P.x - W.pos.x, dz = P.z - W.pos.z, d = hyp(dx, dz), dot = (dx * fx + dz * fz) / (d || 1);
      if (d < T.ROD_RANGE && dot > 0.3) {
        W.rodC--; W.stuns++;
        P.stun = P.kind === 'keeper' ? 6 : P.kind === 'listener' ? 3 : 16; P.prev = P.state; P.state = 'stunned'; ev(W, { type: 'stun', kind: P.kind });
        sub(W, 'The rod cracks. It goes down.', 'sys'); addDread(W, -6);
        return true;
      }
    }
    return true;
  }
  function searchBody(S) {
    const W = S.world, P = W.pres;
    if (P.state !== 'stunned' || P.room !== W.room || P.searched || hyp(P.x - W.pos.x, P.z - W.pos.z) > 1.6) return false;
    P.searched = true; const cid = S.truth === 'B1' ? 'B1i' : S.truth === 'B2' ? 'B2i' : S.truth === 'C1' ? 'C1e' : null;
    if (cid) { R.findClue(S, cid, 'search'); W.foundNow++; ev(W, { type: 'read', title: 'The stunned figure', text: (D.CLUE_BY_ID[cid] || {}).text + ' In the pocket: a hand-drawn rota and a badge of the ' + (S.truth === 'B1' ? 'Returners' : 'Long Watch') + '.', kind: 'clue', clue: cid }); }
    const c = S.crew.find((x) => x.id === S.myst.leaderId); if (c) c.sus = true;
    return true;
  }

  /* ---------- the Presence ---------- */
  /* v0.2: how the Presence wins. presenceHit counts a hit by a hunting figure (saboteur, keeper) this watch: the first two are a bruise and a warning, the third keeps you.
     exposureTick: the lamp lit in a dark room, dread high and a hunting figure with sight of you: the beam is a signal. Fair play: sub lines at each step, the 'warn' event (a heartbeat and a sting),
     and the HUD rows GRIP (n / 3) and SEEN (a bar) read W.catches and W.expose. A careful player (rod, locker, lamp out, lit rooms) never fills either. */
  function presenceHit(S, by) {
    const W = S.world; W.catches = (W.catches || 0) + 1; W.lastHit = W.t;
    if (W.catches >= T.CATCH_END) return presenceTakes(S, 'caught', by);
    ev(W, { type: 'warn', what: 'grip', n: W.catches, of: T.CATCH_END });
    sub(W, W.catches === 1 ? 'It has had hold of you once. Two more and it will not let go. Stun it (Space), hide, or get into a lit room.' : 'Twice now. One more and it is over. Run for a lit room, stun it, or hide.', 'warn');
  }
  function exposureTick(S, dt) {
    const W = S.world, P = W.pres; if (!P || S.over) return;
    if ((W.catches || 0) > 0 && W.t - (W.lastHit || 0) > T.CATCH_FORGIVE) { W.catches--; W.lastHit = W.t; if (!W.catches) sub(W, 'Your hands have stopped shaking. It has not found you for a while.', 'sys'); }
    const hunts = P.kind === 'saboteur' || P.kind === 'keeper', live = ['chase', 'hunt', 'patrol', 'tamper'].includes(P.state);
    const d = P ? hyp(P.x - W.pos.x, P.z - W.pos.z) : 99;
    const on = hunts && live && P.room === W.room && !W.hide && W.lamp && !roomLit(S, W.room) && W.dread >= T.EXPOSE_DREAD && d < T.EXPOSE_RANGE && !(P.stun > 0);
    const was = W.expose || 0;
    W.expose = on ? was + dt : Math.max(0, was - 2.5 * dt);
    if (W.expose <= 0) W.expWarned = false;      // a new incident gets its own warning
    if (on && !W.expWarned && W.expose >= 0.2) { W.expWarned = true; sub(W, 'Your lamp is a beacon in the dark and your nerve is going. It is looking straight at you. Put the lamp out (F) and get out of its sight.', 'warn'); ev(W, { type: 'warn', what: 'exposed', k: 0 }); }      // session 6: a latch, not "was < 0.2": the line is said once before the bar can fill, and the bar never fills without it
    if (on && was < T.EXPOSE_SEC * 0.6 && W.expose >= T.EXPOSE_SEC * 0.6) { sub(W, 'It is coming for the light. Lamp out, now, or hide.', 'warn'); ev(W, { type: 'warn', what: 'exposed', k: 1 }); }
    if (W.expose >= T.EXPOSE_SEC && W.expWarned) presenceTakes(S, 'exposed', P.kind);      // the warning line is always said first (above)
  }
  function presenceTakes(S, how, by) {
    const W = S.world, P = W.pres; if (S.over) return;
    unhide(S); W.busy = null; W.pumping = null; W.goal = null; W.sp = 0; W.speedNow = 0;
    R.log(S, 'bad', how === 'exposed' ? 'The investigator was found by the light of their own lamp.' : 'The Presence caught the investigator for the last time.');
    R.finish(S, 'presence'); if (S.over) { S.over.how = how; S.over.by = by || (P && P.kind) || null; S.over.catches = W.catches || 0; }
    ev(W, { type: 'taken', how, by: S.over && S.over.by });
  }
  function presAct(S, dt) {
    const W = S.world, P = W.pres; if (!P || !P.kind) return;
    if (S.myst.solved && S.myst.solved.good && !P.done) { P.done = true; P.state = 'gone'; }
    if (P.state === 'gone' || P.state === 'contained') return;
    if (P.kind !== 'listener' && P.hidden) P.hidden = false;     // saves from before the fix: only the listener starts in a vent
    const bold = 1 + clamp((W.tx - T.EXCURSION_BOLD) / 300, 0, 0.6) + (S.myst.stage || 0) * 0.08;
    if (P.kind === 'warden') return wardenTick(S, dt, bold);
    if (P.kind === 'fault') return faultTick(S, dt);
    if (P.stun > 0) { P.stun -= dt; if (P.stun <= 0) { P.state = P.kind === 'saboteur' ? 'flee' : P.prev || 'patrol'; P.flee = 50; } return; }
    if (P.state === 'dormant') { if (W.tx > 300 + (S.myst.stage || 0) * 10 && S.truth === 'C2' && W.puz.coupling === false && false) wakeKeeper(S); if (S.truth === 'C2' && (W.tx > 520 || W.alarm > 20)) wakeKeeper(S); return; }
    const here = P.room === W.room;
    if (!here) return roamAbstract(S, dt);
    if (P.kind === 'saboteur') return saboteurLive(S, dt, bold);
    if (P.kind === 'keeper') return keeperLive(S, dt, bold);
    if (P.kind === 'listener') return listenerLive(S, dt, bold);
  }
  /* away from the player's room it only counts down and walks the door graph */
  function roamAbstract(S, dt) {
    const W = S.world, P = W.pres, route = ROUTES[S.truth];
    if (P.state === 'hunt') { P.timer -= dt; if (P.timer <= 0) { const next = stepToward(P.room, P.lastKnown ? P.lastKnown.room : W.room); if (next) { moveRoom(S, next); } P.timer = 7; } return; }
    P.timer -= dt;
    if (P.timer > 0) return;
    if (P.state === 'tamper') { P.state = 'patrol'; }
    // v0.9x playtest: this branch runs once a second (P.timer = 1) but took off one frame (dt, about 0.016), so a figure that fled while you were in another room stayed 'fleeing' in the bridge for 50 minutes of play. One tick is one second.
    if (P.state === 'flee') { P.flee -= 1; if (P.flee > 0) { P.timer = 1; return; } P.state = 'patrol'; }
    // advance along the route
    const target = route[P.ri % route.length][0];
    if (P.room !== target) { const next = stepToward(P.room, target); if (next) { moveRoom(S, next); P.timer = 9; return; } }
    // arrived: tamper (saboteur) or leave a trace (others), then the next stop
    if (P.kind === 'saboteur') sabotage(S, P.room);
    P.ri = (P.ri + 1) % route.length; P.timer = route[P.ri][1] * (0.7 + rnd(W) * 0.6);
  }
  function stepToward(from, to) { const path = roomPath(from, to, null); return path && path.length > 1 ? path[1] : null; }
  function moveRoom(S, to) {
    const W = S.world, P = W.pres, from = P.room, d = doorBetween(from, to);
    P.room = to;
    if (d && P.kind !== 'listener' && W.doors[d.id] !== 'open') { if (P.kind === 'keeper' || W.doors[d.id] === 'closed') { W.doors[d.id] = 'open'; ev(W, { type: 'door', id: d.id, open: true, forced: P.kind === 'keeper' }); } }
    trace(W, from, P.kind === 'listener' ? 'tins' : P.kind === 'keeper' ? 'cold' : 'flicker', 100);
    if (to === W.room && d) {                       // it comes in through a door: put it just inside
      const inward = d.axis === 'v' ? (d.lo === to ? -1 : 1) : (d.lo === to ? -1 : 1);
      P.x = d.axis === 'v' ? d.x - inward * 0.6 * -1 : d.x; P.z = d.axis === 'v' ? d.z : d.z - inward * 0.6 * -1;
      P.x = d.axis === 'v' ? d.x + (d.lo === to ? -0.7 : 0.7) : d.x; P.z = d.axis === 'v' ? d.z : d.z + (d.lo === to ? -0.7 : 0.7);
      P.state = P.state === 'hunt' ? 'hunt' : (P.state === 'flee' ? 'flee' : 'patrol'); P.targetProp = null; P.path = null;
      sub(W, P.kind === 'keeper' ? 'The door gives way. Something heavy is in the room.' : 'The door opens. Someone is in the room.', 'warn'); addDread(W, 6);
    } else if (from === W.room) { sub(W, P.kind === 'keeper' ? 'Heavy steps move off beyond the wall.' : 'Footsteps leave the room.', 'sfx'); }
    else if (NEIGH[W.room].some((n) => n.to === to || n.to === from)) {
      if (rnd(W) < 0.6) sub(W, P.kind === 'listener' ? 'A tapping in the walls, close by.' : P.kind === 'keeper' ? 'A slow, heavy tread, somewhere near.' : 'Footsteps on the other side of the door.', 'sfx');
    }
  }
  function sabotage(S, room) {
    const W = S.world, P = W.pres;
    W.sab += 1; P.tamper++; trace(W, room, 'dmg', 400);
    if (S.truth === 'B1') S.myst.courseErr = clamp(S.myst.courseErr + 0.8 * T.SAB_QUARTER, 0, 100);
    if (S.truth === 'B2') { S.fuel = clamp(S.fuel - 0.7 * T.SAB_QUARTER, 0, 100); S.myst.fuelLost += 0.7; }
    if (room === W.room) sub(W, 'A panel clicks shut. You hear a tool being put down.', 'warn');
  }
  /* ---- saboteur in the player's room ---- */
  function seesPlayer(S, P, range) {
    const W = S.world; if (W.hide) return false; const d = hyp(P.x - W.pos.x, P.z - W.pos.z);
    return d < (W.lamp ? Math.max(range, T.LAMP_SIGHT) : Math.min(range, T.DARK_SIGHT + 1));
  }
  function walkToward(W, P, tx, tz, sp, dt) {
    const dx = tx - P.x, dz = tz - P.z, d = hyp(dx, dz); if (d < 0.05) return true;
    const st = Math.min(d, sp * dt), nx = P.x + dx / d * st, nz = P.z + dz / d * st;
    if (freeAny(nx, nz)) { P.x = nx; P.z = nz; } else if (freeAny(nx, P.z)) P.x = nx; else if (freeAny(P.x, nz)) P.z = nz; else { P.stuck = (P.stuck || 0) + dt; }
    P.face = Math.atan2(dx, dz); return d - st < 0.1;
  }
  const freeAny = (x, z) => free({ doors: {} }, x, z, true);
  function saboteurLive(S, dt, bold) {
    const W = S.world, P = W.pres, d = hyp(P.x - W.pos.x, P.z - W.pos.z);
    if (P.state === 'flee') {
      P.flee -= dt; const out = NEIGH[P.room][0];
      const door = DOORS_OF[P.room].reduce((b, dd) => (!b || hyp(dd.x - P.x, dd.z - P.z) < hyp(b.x - P.x, b.z - P.z) ? dd : b), null);
      // v0.9x playtest: a shut door (bridge) is a wall to walkToward, so the figure stood against it until the flee timer ran out (14 to 50 s); within arm's reach of the door counts as through it
      if (door && (walkToward(W, P, door.x, door.z, T.RUN * 0.9, dt) || hyp(door.x - P.x, door.z - P.z) < 1.4) || P.flee <= 0) { const next = door ? (door.a === P.room ? door.b : door.a) : out.to; moveRoom(S, next); P.timer = 25; }
      return;
    }
    if (P.state !== 'chase' && seesPlayer(S, P, 7)) { P.state = 'chase'; addDread(W, 8); sub(W, 'A hooded figure turns. It has seen you.', 'warn'); ev(W, { type: 'seen' }); }
    if (P.state === 'chase') {
      if (!seesPlayer(S, P, 10) && W.lamp === false && d > 5) { P.state = 'patrol'; return; }
      walkToward(W, P, W.pos.x, W.pos.z, P.speed * bold * (W.lamp ? 1 : 0.85), dt);
      if (d < 0.75 && P.hit <= 0) {
        P.hit = 2.2; W.hp = clamp(W.hp - 18, 0, 100); addDread(W, 14); ev(W, { type: 'hit', by: 'saboteur' }); presenceHit(S, 'saboteur'); sub(W, 'A shoulder drives into you. Something spills from your pockets.', 'warn');
        const s = W.inv.filter((x) => ['cells', 'medkit', 'fuse'].includes(x.id)); if (s.length) { const v = pickOf(W, s);      // session 15: only what can be lost without ending the walk (a hand run at 720x420, truth B1, lost the level 2 pass to the spill and the goal line could only say 'look in the lockers'; the dropped pass was never named)
        takeItem(W, v.id, v.n > 1 ? 1 : 1); W.drops.push({ id: 'drop' + W.t.toFixed(1), it: v.id, n: 1, x: W.pos.x + 0.6, z: W.pos.z + 0.6, room: W.room }); }
        P.state = 'flee'; P.flee = 14;
      }
      P.hit -= dt; return;
    }
    // patrol: walk to a prop of interest and tamper
    P.hit -= dt;
    if (!P.targetProp) { const props = L.ROOMS[P.room].props.filter((p) => ['console', 'rack', 'panel', 'safe'].includes(p.t)); const pr = props.length ? pickOf(W, props) : null; P.targetProp = pr ? { x: pr.x, z: pr.z + 0.9 } : { x: P.x, z: P.z }; }
    if (P.state === 'tamper') { P.tamper2 = (P.tamper2 || 0) + dt; if (P.tamper2 > 7) { P.tamper2 = 0; sabotage(S, P.room); P.state = 'patrol'; P.targetProp = null; P.timer = 1; roamNext(S); } return; }
    if (walkToward(W, P, P.targetProp.x, P.targetProp.z, P.speed * 0.8, dt) || (P.stuck || 0) > 2) { P.stuck = 0; P.state = 'tamper'; trace(W, P.room, 'flicker', 60); }
    if (d < 4 && rnd(W) < dt * 0.3) addDread(W, 1);
  }
  function roamNext(S) { const W = S.world, P = W.pres, route = ROUTES[S.truth]; P.ri = (P.ri + 1) % route.length; const target = route[P.ri][0]; const next = P.room !== target ? stepToward(P.room, target) : null; if (next) moveRoom(S, next); P.timer = route[P.ri][1] * (0.6 + rnd(W) * 0.7); }
  /* ---- keeper in the player's room ---- */
  function keeperLive(S, dt, bold) {
    const W = S.world, P = W.pres, d = hyp(P.x - W.pos.x, P.z - W.pos.z);
    P.hit -= dt;
    const running = W.running && d < 14, sees = !W.hide && d < (W.lamp ? 8 : 3);
    if (running || sees) { P.lastKnown = { x: W.pos.x, z: W.pos.z, room: W.room }; P.away = 0; if (!P.noticed) { P.noticed = true; addDread(W, 10); sub(W, 'The thing turns toward the sound of you.', 'warn'); } } else { P.away += dt; if (P.away > 25) { P.noticed = false; } }
    const tgt = P.lastKnown && P.lastKnown.room === P.room ? P.lastKnown : null;
    if (W.hide && tgt && hyp(tgt.x - P.x, tgt.z - P.z) < 1.4 && rnd(W) < dt * 0.35) { unhide(S); W.hp = clamp(W.hp - 20, 0, 100); ev(W, { type: 'hit', by: 'keeper' }); presenceHit(S, 'keeper'); sub(W, 'The locker door is torn open.', 'warn'); }
    if (tgt) {
      if (walkToward(W, P, tgt.x, tgt.z, P.speed * bold, dt)) { if (!sees) { P.lastKnown = null; P.timer = 8; } }
      if (d < 0.9 && P.hit <= 0 && !W.hide) { P.hit = 3; W.hp = clamp(W.hp - 38, 0, 100); addDread(W, 22); ev(W, { type: 'hit', by: 'keeper' }); presenceHit(S, 'keeper'); sub(W, 'A huge hand closes on your arm and throws you across the room.', 'warn'); W.pos.x += Math.sin(W.face) * -1.4 * 0.4; }
    } else { if (rnd(W) < dt * 0.2) { const rr = L.ROOMS[P.room]; P.lastKnown = { x: rr.x0 + 1.5 + rnd(W) * (rr.x1 - rr.x0 - 3), z: rr.z0 + 1.5 + rnd(W) * (rr.z1 - rr.z0 - 3), room: P.room }; } }
  }
  /* ---- listener in the player's room ---- */
  function listenerLive(S, dt, bold) {
    const W = S.world, P = W.pres; const d = hyp(P.x - W.pos.x, P.z - W.pos.z);
    if (P.state === 'patrol') {                       // hiding in a vent of this room
      P.hidden = true;
      const still = !W.moving && !W.lamp && !W.hide;
      W.stillT = still ? (W.stillT || 0) + dt : 0;
      if (W.stillT > 8 && !P.talked && W.dread < 85) { P.state = 'talk'; P.hidden = false; const v = L.ROOMS[P.room]; P.x = clamp(W.pos.x + 2.2, v.x0 + 1, v.x1 - 1); P.z = clamp(W.pos.z + (rnd(W) < 0.5 ? -1.4 : 1.4), v.z0 + 1, v.z1 - 1); P.face = Math.atan2(W.pos.x - P.x, W.pos.z - P.z); sub(W, 'Something stirs in the vent and a figure slides out, hands open.', 'warn'); addDread(W, 6); return; }
      if (W.lamp && d < 6 && rnd(W) < dt * 0.4 && !P.scared) { P.scared = 1; sub(W, 'The beam catches a pair of eyes in the grille. They are gone.', 'sfx'); addDread(W, 5); P.timer = 4; roamNext(S); P.scared = 0; }
      return;
    }
    if (P.state === 'talk') {
      if (W.lamp && d < 5) { P.state = 'patrol'; sub(W, 'The light hits it and it bolts.', 'sfx'); roamNext(S); return; }
      if (!P.spoke && d < 3.2) {
        P.spoke = true; P.talked = true; R.findClue(S, 'C1e', 'listener'); R.findClue(S, 'C1h', 'listener'); W.foundNow += 2; W.resolved = true;
        ev(W, { type: 'read', title: 'The listener', text: '"Don\'t shout. I am Teo, I was the comms rating. The beam brought a voice and they said I would be put out of the lock if I spoke. I kept the set. I only wanted someone to know." ' + (D.CLUE_BY_ID.C1h || {}).text, kind: 'clue', clue: 'C1h' });
        P.state = 'patrol'; P.timer = 30; return;
      }
      walkToward(W, P, W.pos.x + 1.4, W.pos.z, 0.6, dt);
    }
  }
  /* ---- Warden: the ship itself ---- */
  function wardenTick(S, dt, bold) {
    const W = S.world, P = W.pres, room = W.room;
    P.stage = S.myst.stage || 0;
    const camOn = W.circ.cams && !W.camBroken[room] && L.ROOMS[room].props.some((p) => p.t === 'cam') && roomPowered(S, room);
    if (P.locked) { P.locked -= dt; if (P.locked <= 0) releaseWarden(S); else { W.hp = clamp(W.hp - 1.4 * dt, 0, 100); addDread(W, 3 * dt); return; } }
    if (camOn && !W.hide && room !== 'medbay' && room !== 'council') {
      const rate = (W.lamp ? 3.4 : 1.6) * (0.5 + 0.35 * P.stage) * bold;
      P.alert = clamp(P.alert + rate * dt, 0, 100); if (P.alert > 40 && !P.warned) { P.warned = true; sub(W, 'A red light on the camera node turns to face you.', 'warn'); ev(W, { type: 'seen' }); }
      if (P.alert >= 100) wardenAct(S);
    } else P.alert = clamp(P.alert - 5 * dt, 0, 100);
    if (P.alert < 30) P.warned = false;
  }
  function wardenAct(S) {
    const W = S.world, P = W.pres, room = W.room; P.alert = 0; P.locked = 18; W.lock[room] = 'warden';
    W.dark = W.dark || {}; W.dark[room] = 18;
    for (const d of DOORS_OF[room]) { if (W.doors[d.id] === 'open') { W.doors[d.id] = 'locked'; (W.wlocked = W.wlocked || []).push(d.id); ev(W, { type: 'door', id: d.id, open: false, slam: true }); } }
    sub(W, 'WARDEN: "Please remain where you are. A maintenance cycle is in progress."', 'warden'); addDread(W, 16); ev(W, { type: 'bang', what: 'lock' });
  }
  function releaseWarden(S) {
    const W = S.world, P = W.pres; P.locked = 0; delete W.lock[W.room]; if (W.dark) W.dark[W.room] = 0;
    for (const id of W.wlocked || []) if (W.doors[id] === 'locked') { W.doors[id] = 'open'; ev(W, { type: 'door', id, open: true }); }
    W.wlocked = []; sub(W, 'WARDEN: "Thank you for your patience."', 'warden'); P.alert = 0;
  }
  /* ---- the Fault: relays trip, the corridor sparks ---- */
  function faultTick(S, dt) {
    const W = S.world, P = W.pres;
    if (P.trip) {
      P.trip.t -= dt; P.trip.pulse = (P.trip.pulse || 0) + dt;
      if (P.trip.warn > 0) { P.trip.warn -= dt; if (P.trip.warn <= 0 && P.trip.room === W.room) sub(W, 'The lights die with a crack. Sparks leap from a panel: keep out of the red ring until it stops.', 'warn'); }
      else {
        W.dark = W.dark || {}; W.dark[P.trip.room] = P.trip.t;
        if (P.trip.room === W.room && hyp(W.pos.x - P.trip.x, W.pos.z - P.trip.z) < 1.5 && ((P.trip.pulse * 2.2) % 1) < 0.35) { if (P.hit <= 0) { P.hit = 0.9; W.hp = clamp(W.hp - 9, 0, 100); addDread(W, 6); ev(W, { type: 'hit', by: 'arc' }); sub(W, 'An arc snaps across the panel and burns your sleeve.', 'warn'); } }
      }
      P.hit -= dt;
      if (P.trip.t <= 0) { W.dark[P.trip.room] = 0; P.trip = null; P.tripT = 28 + rnd(W) * 30; }
      return;
    }
    P.tripT -= dt; if (P.tripT > 0) return;
    const rooms = ['ringA', 'ringB', 'ringC', 'workshop', 'reactor', 'galley', 'quarters'];
    const room = rnd(W) < 0.5 ? W.room : pickOf(W, rooms), r = L.ROOMS[room];
    const pr = r.props.filter((p) => ['console', 'rack', 'panel', 'term'].includes(p.t)); const pp = pr.length ? pickOf(W, pr) : { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    P.trip = { room, t: 14, warn: 3, x: pp.x, z: pp.z + (pp.t === 'term' || pp.t === 'panel' ? 0.4 : 0.8), pulse: 0 };
    trace(W, room, 'dmg', 200); if (room === W.room || NEIGH[W.room].some((n) => n.to === room)) sub(W, 'A relay chatters somewhere close. Click, click, click.', 'sfx');
  }

  /* ---------- the presence of other people: crew posted by the Council ---------- */
  function setCrew(S, room, on) { S.world.crews[room] = on ? 1 : 0; }
  function setLock(S, rooms, on) { for (const r of rooms) { if (on) S.world.lock[r] = 'council'; else if (S.world.lock[r] === 'council') delete S.world.lock[r]; } }

  /* ---------- movement (v0.3) ----------
     The body has a forward speed (accelerates and brakes), a facing that turns at a limited rate (slower when fast), and it moves along its facing:
     it cannot strafe or reverse in a frame. Walls slide it (the facing follows the slide), doorways pull it to their middle, a corner nudge frees a jamb.
     Visual state for the page (no rules read it): W.speedNow (actual ground speed), W.turn (rad/s), W.roll and W.pitch (lean into a turn, lean with acceleration). */
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  /* try to move the body by (dx,dz): full, then each axis alone, then a small sideways nudge round a corner. Returns the displacement made. */
  function slideMove(W, dx, dz) {
    const pass = { doors: W.doors }, x = W.pos.x, z = W.pos.z;
    if (free(pass, x + dx, z + dz)) { W.pos.x = x + dx; W.pos.z = z + dz; return { x: dx, z: dz, hit: 0 }; }
    const ax = free(pass, x + dx, z), az = free(pass, x, z + dz);
    if (ax && az) { // both axes free alone but not together (a convex corner): take the longer one
      if (Math.abs(dx) >= Math.abs(dz)) { W.pos.x = x + dx; return { x: dx, z: 0, hit: 1 }; } W.pos.z = z + dz; return { x: 0, z: dz, hit: 1 };
    }
    // v0.41: sliding along a wall keeps the walking speed (it used to keep only the component along the axis: a 30% dip on a diagonal)
    const len = hyp(dx, dz);
    if (ax) { const k = Math.sign(dx) * Math.min(len, Math.abs(dx) * 1.5 + 1e-9); if (free(pass, x + k, z)) { W.pos.x = x + k; return { x: k, z: 0, hit: 1, c: Math.abs(dx) }; } W.pos.x = x + dx; return { x: dx, z: 0, hit: 1 }; }
    if (az) { const k = Math.sign(dz) * Math.min(len, Math.abs(dz) * 1.5 + 1e-9); if (free(pass, x, z + k)) { W.pos.z = z + k; return { x: 0, z: k, hit: 1, c: Math.abs(dz) }; } W.pos.z = z + dz; return { x: 0, z: dz, hit: 1 }; }
    // nudge: head-on at a jamb or crate corner: slip sideways a little where the ground ahead is free
    const l = hyp(dx, dz) || 1, px = -dz / l, pz = dx / l;
    for (const k of [0.1, 0.2, 0.32]) for (const sg of [1, -1]) {
      const nx = x + dx + px * k * sg * 0.5, nz = z + dz + pz * k * sg * 0.5;
      if (free(pass, nx, nz)) { W.pos.x = nx; W.pos.z = nz; return { x: nx - x, z: nz - z, hit: 2 }; }
    }
    return { x: 0, z: 0, hit: 3 };
  }
  /* a doorway ahead draws the body toward its centre line, so that walking at a door is enough (lateral m/s, along the wall) */
  function doorPull(W, fx, fz) {
    let best = null;
    for (const d of DOORS_OF[W.room] || []) {
      const st = W.doors[d.id]; if (st !== 'open') continue;
      const along = d.axis === 'v' ? (d.x - W.pos.x) : (d.z - W.pos.z), off = d.axis === 'v' ? (W.pos.z - d.z) : (W.pos.x - d.x);
      const hw = d.w / 2, ahead = d.axis === 'v' ? fx * Math.sign(along) : fz * Math.sign(along);
      if (Math.abs(along) > T.DOOR_PULL || Math.abs(along) < 0.05 && false || Math.abs(off) > hw + 0.45 || ahead < 0.55) continue;
      const k = clamp(1 - (Math.abs(along) - 0.5) / (T.DOOR_PULL - 0.5), 0, 1); const v = clamp(-off * 3.0, -1.0, 1.0) * k * T.DOOR_PULL_V;
      if (!best || Math.abs(v) > Math.abs(best.v)) best = { d, v };
    }
    if (!best) return null; return best.d.axis === 'v' ? { x: 0, z: best.v } : { x: best.v, z: 0 };
  }
  /* one substep of the body. drive: { x, z, mag?, run, tank?: {fwd, turn} } (world-space direction wanted). Returns true if the body moved. */
  /* v0.5 locomotion. The body has a VELOCITY (W.sp speed along W.vh, the heading of travel) that the input accelerates toward as a vector, instead of a heading the body must first
     turn to (v0.3/v0.41: speed was gated by how well it faced the way, so a start or a change of key was a pivot and an arc: 0.2 to 0.45 s of lag, a wandering heading along walls, the
     speed ripple of the slide logic). Now: a key press accelerates the body that way at once; the body's FACING follows the velocity with a smoothed, rate-limited turn (visual only; the gait
     and the lean read it); a wall takes the component of the velocity that goes into it and the rest slides on (the slide keeps most of the walking speed). Tank controls keep a scalar
     speed along the facing, with the turn rate itself smoothed (it used to switch on and off). */
  function locomote(S, dt, drive) {
    const W = S.world; let moved = 0, left = dt; const ox = W.pos.x, oz = W.pos.z;
    W.sp = W.sp || 0; W.turn = W.turn || 0; if (W.vh == null) W.vh = W.face; W.av = W.av || 0; W.blockPhi = null;
    const wasSp = W.sp, face0 = W.face;
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 60); left -= h;
      const dx = drive.x || 0, dz = drive.z || 0, ml = hyp(dx, dz), tank = drive.tank;
      const top = (drive.run ? T.RUN : T.WALK) * (W.hp < 30 ? 0.8 : 1);
      const tr = T.TURN_STAND + (T.TURN_RUN - T.TURN_STAND) * clamp(Math.abs(W.sp) / T.RUN, 0, 1);
      let vx = Math.sin(W.vh) * W.sp, vz = Math.cos(W.vh) * W.sp, aimed = false, phi = null;
      if (tank && (tank.fwd || tank.turn)) {
        const des = (tank.turn || 0) * T.TANK_TURN; W.av += clamp(des - W.av, -T.ANG_ACC * 0.8 * h, T.ANG_ACC * 0.8 * h); W.face += W.av * h; aimed = !!tank.fwd;
        const want = tank.fwd > 0 ? top * Math.min(1, tank.fwd) : tank.fwd < 0 ? -T.BACK : 0;
        W.vh = W.face; W.sp += clamp(want - W.sp, -T.DEC * h, T.ACC * h); vx = Math.sin(W.face) * W.sp; vz = Math.cos(W.face) * W.sp;
      } else if (ml > 0.05) {
        const mag = Math.min(1, drive.mag != null ? drive.mag : ml), dvx = dx / ml * top * mag, dvz = dz / ml * top * mag, dl = hyp(dvx, dvz), vl = hyp(vx, vz);
        const cosA = vl > 0.2 && dl > 0.01 ? (vx * dvx + vz * dvz) / (vl * dl) : 1, ex = dvx - vx, ez = dvz - vz, el = hyp(ex, ez);
        const lim = (dl >= vl - 0.05 ? T.ACC * (1 + 0.5 * (1 - cosA)) : T.DEC) * h;      // speeding up or turning: ACC (more for a reversal); easing off: DEC
        if (el <= lim) { vx = dvx; vz = dvz; } else { vx += ex / el * lim; vz += ez / el * lim; }
        phi = hyp(vx, vz) > 0.5 ? Math.atan2(vx, vz) : Math.atan2(dx, dz); aimed = true; W.av += 0;
      } else {                                           // no input: brake
        const vl = hyp(vx, vz), nl = Math.max(0, vl - T.DEC * h); if (vl > 1e-6) { vx *= nl / vl; vz *= nl / vl; }
        if (W.look && vl < 0.2) phi = Math.atan2(W.look.x - W.pos.x, W.look.z - W.pos.z);          // standing still: turn to what was just used
        else if (!W.look && hyp(vx, vz) > 0.5) phi = Math.atan2(vx, vz);
      }
      if (phi != null) {                                  // the facing follows with a turn speed that builds up and dies away (no snap)
        const err = angDiff(W.face, phi), slow = !aimed || ml <= 0.05, lim2 = slow ? tr * 0.6 : tr, des = clamp(err * 9, -lim2, lim2); W.av += clamp(des - W.av, -T.ANG_ACC * h, T.ANG_ACC * h);
        let step = W.av * h; if (Math.sign(step) === Math.sign(err) && Math.abs(step) > Math.abs(err)) { step = err; W.av = 0; } W.face += step;
        if (W.look && !aimed && Math.abs(err - step) < 0.03) W.look = null;
      } else if (!(tank && (tank.fwd || tank.turn))) W.av += clamp(0 - W.av, -T.ANG_ACC * h, T.ANG_ACC * h);
      if (W.face > Math.PI) W.face -= 2 * Math.PI; else if (W.face < -Math.PI) W.face += 2 * Math.PI;
      if (!aimed && hyp(vx, vz) < 0.02) { vx = 0; vz = 0; }
      let ux = vx, uz = vz; const vl2 = hyp(vx, vz);
      if (aimed && vl2 > 0.3 && !drive.goal && !tank) { const pl = doorPull(W, vx / vl2, vz / vl2); if (pl) { ux += pl.x; uz += pl.z; const v2 = hyp(ux, uz); if (v2 > vl2 * 1.02) { ux *= vl2 * 1.02 / v2; uz *= vl2 * 1.02 / v2; } } }   // a gentle draw toward an open doorway's middle, never faster than the body
      const mx = ux * h, mz = uz * h; let gx = vx, gz = vz, pushed = false;
      if (Math.abs(mx) + Math.abs(mz) > 1e-6) {
        const r = slideMove(W, mx, mz), want2 = hyp(mx, mz), got = hyp(r.x, r.z);
        moved += got;
        if (r.hit && want2 > 1e-6) {
          const frac = (r.c != null ? r.c : got) / want2;
          if (got > 1e-5) { const sp2 = Math.min(hyp(vx, vz), got / h); gx = r.x / got * sp2; gz = r.z / got * sp2; } else { gx = 0; gz = 0; }        // the wall keeps the part of the speed that goes into it
          if (frac < 0.5 && aimed) { pushDoor(S, h); pushed = true; }     // doorway push: walking into a door that only needs pushing opens it
        } else W.push = 0;
      }
      /* v0.5b: pressing on a closed door at a slant (a camera-relative diagonal) slid along it and never counted as a push, so the player ended up at the door jamb for ever. Heading into a closed door's gap within 0.7 m is a push. */
      if (!pushed && aimed && ml > 0.05 && !tank && !drive.goal) { for (const d of DOORS_OF[W.room] || []) { if (W.doors[d.id] !== 'closed') continue; const v = d.axis === 'v', nx = v ? 1 : 0, nz = v ? 0 : 1, to = (d.x - W.pos.x) * nx + (d.z - W.pos.z) * nz, along = v ? Math.abs(W.pos.z - d.z) : Math.abs(W.pos.x - d.x); if (Math.abs(to) < 0.7 && along < d.w / 2 + 0.1 && (dx * nx + dz * nz) * Math.sign(to || 1) / ml > 0.55) { pushDoor(S, h); pushed = true; break; } } }
      if (tank && (tank.fwd || tank.turn)) { const along = gx * Math.sin(W.face) + gz * Math.cos(W.face); W.sp = Math.abs(along) < Math.abs(W.sp) ? along : W.sp; W.vh = W.face; }
      else { const gl = hyp(gx, gz); W.sp = gl; if (gl > 1e-4) W.vh = Math.atan2(gx, gz); }
    }
    const spd = hyp(W.pos.x - ox, W.pos.z - oz) / Math.max(dt, 1e-4);
    W.speedNow = W.speedNow == null ? spd : W.speedNow + (spd - W.speedNow) * Math.min(1, dt * 18);
    if (W.speedNow < 0.02) W.speedNow = 0;
    const turnRate = angDiff(face0, W.face) / Math.max(dt, 1e-4); W.turn = (W.turn || 0) + (turnRate - (W.turn || 0)) * Math.min(1, dt * 14);
    const acc = (W.sp - wasSp) / Math.max(dt, 1e-4), fwdAcc = W.sp >= 0 ? acc : -acc;
    const tgtRoll = -clamp(W.turn * Math.abs(W.speedNow) * 0.03, -0.17, 0.17), tgtPitch = clamp(fwdAcc * 0.012, -0.09, 0.09) + smooth(2.2, 3.5, W.speedNow) * 0.07;
    W.roll = (W.roll || 0) + (tgtRoll - (W.roll || 0)) * Math.min(1, dt * 8); W.pitch = (W.pitch || 0) + (tgtPitch - (W.pitch || 0)) * Math.min(1, dt * 8);
    W.running = !!drive.run && moved > 0.001 && W.speedNow > T.WALK * 1.15;
    return moved > 0.0005;
  }
  function pushDoor(S, h) {
    const W = S.world; W.push = (W.push || 0) + h; if (W.push < 0.3) return;
    for (const d of DOORS_OF[W.room] || []) {
      if (W.doors[d.id] !== 'closed') continue; const dd = hyp(d.x - W.pos.x, d.z - W.pos.z); if (dd > 1.1 || ((d.x - W.pos.x) * Math.sin(W.face) + (d.z - W.pos.z) * Math.cos(W.face)) / (dd || 1) < 0.3) continue;
      W.push = -1.5;                                  // do not try again at once (a refusal speaks, then waits)
      if (doorOk(W, d).ok) { doorOpenAttempt(S, d); } else if (W.t - (W.pushMsg || -9) > 4 && (d.lock || {}).code) { W.pushMsg = W.t; doorOpenAttempt(S, d); } else if (W.t - (W.pushMsg || -9) > 4 && !(W.need && W.need.id === d.id && W.t - W.need.t < 5)) { W.pushMsg = W.t; needMark(S, d, doorOk(W, d)); }
      return;
    }
  }

  /* ---------- point and go (v0.3) ----------
     A goal is a walk the rules do for you: W.goal = { kind:'floor'|'target'|'door', x, z, path:[{x,z}], target, run }. Keys or the stick cancel it. */
  /* can this door be opened right now, by walking up to it? (what doorOpenAttempt would do, without doing it) */
  function doorOk(W, d) {
    const st = W.doors[d.id], lk = d.lock || {};
    if (st === 'open') return { ok: true };
    if (W.lock[d.a] || W.lock[d.b]) { if (!(W.lock[d.a] && W.lock[d.b])) return { ok: false, why: 'sealed by order of the Council (lockdown)' }; }
    if (d.id === 'd_lock_sealed') return { ok: false, why: 'is the air-lock outer door: cycle the lock from its panel' };
    if (st === 'jammed') return has(W, 'torch') && W.torchF >= 25 ? { ok: true } : { ok: false, why: blockedWhy(W, d) };
    if (st === 'locked' || st === 'closed') {
      if (lk.lever && !W.puz.lever) return { ok: false, why: blockedWhy(W, d) };
      if (lk.card && !(has(W, 'card' + lk.card) || (lk.card <= 1 && has(W, 'card2')) || (lk.card <= 2 && has(W, 'card3')))) return { ok: false, why: blockedWhy(W, d) };
      if (lk.power && !W.circ[lk.power]) return { ok: false, why: blockedWhy(W, d) };
      if (lk.code && !W.puz[lk.code + 'Open']) return { ok: false, why: blockedWhy(W, d) };
      if (lk.lockOuter && W.air2 !== 'vac') return { ok: false, why: blockedWhy(W, d) };
      if (lk.warden) return { ok: false, why: 'will not open: WARDEN holds it' };
      if (d.id === 'd_x_lock' && W.air.press === 'vac') return { ok: false, why: 'is held shut: the lock is at vacuum' };
      return { ok: true };
    }
    return { ok: false, why: 'will not open yet' };
  }
  const walkPass = (W) => (d) => doorOk(W, d).ok;
  /* where to stand to use a target: a free spot in the target's room, close enough to reach it, nearest to the walker */
  function approachPoint(W, t, from, all) {
    const room = t.room, inr = IN.find((r) => r.id === room); let best = null;
    if (t.kind === 'door') {
      const d = t.door, off = 0.95; const side = (sx) => d.axis === 'v' ? { x: d.x + sx * off, z: d.z } : { x: d.x, z: d.z + sx * off };
      const c = [side(-1), side(1)].filter((p) => free({ doors: W.doors }, p.x, p.z, true)); c.sort((a, b) => hyp(a.x - from.x, a.z - from.z) - hyp(b.x - from.x, b.z - from.z)); return c[0] || null;
    }
    const reach = Math.max(t.kind === 'npc' ? 1.3 : 0.5, (t.reach || 1.2) - 0.12), cands = [];
    for (const clr of [CLEAR, 0]) { if (best) break; for (let rr = t.kind === 'npc' ? 1.15 : 0.3; rr <= reach + 0.9; rr += 0.15) for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2, x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr;
      if (!inside(inr, x, z) || !free({ doors: W.doors }, x, z, true, rr > 0.6 ? clr : 0)) continue;
      const d = t.rect ? rectDist(t.rect, x, z) : hyp(x - t.x, z - t.z); if (d > reach) continue;
      const cost = hyp(x - from.x, z - from.z) + rr * 0.3; if (all) cands.push({ x, z, cost }); if (!best || cost < best.cost) best = { x, z, cost };
    } }
    if (all) return cands.sort((a, b) => a.cost - b.cost);
    return best;
  }
  /* plan a walk from the body to spec: { x, z } (a floor spot) or { target } (a TARGETS entry or a door target). Pure: changes nothing.
     Returns { ok, path, goal, blocker?, msg } ; blocker = the first door on the way that cannot be opened now (the walk then ends at it, and trying it says why). */
  function planWalk(W, spec) {
    buildNav(); const from = { x: W.pos.x, z: W.pos.z }, pass = walkPass(W);
    let tx, tz, kind = 'floor', target = null;
    if (spec.target && spec.target.kind === 'door' && (W.doors[spec.target.door.id] === 'open' || doorOk(W, spec.target.door).ok)) {          // v0.6: a door you can use is walked through (it opens itself on the way)
      const d = spec.target.door, side = d.axis === 'v' ? Math.sign(d.x - from.x) || 1 : Math.sign(d.z - from.z) || 1;
      // v0.6: walk well clear of the doorway (the camera cuts to the next room and the body is not left half behind the frame): the furthest free spot 3.8 m beyond, else nearer
      const farRoom = roomAt(d.axis === 'v' ? d.x + side * 0.9 : d.x, d.axis === 'v' ? d.z : d.z + side * 0.9, null);
      let through = null; for (const k of [3.8, 3.0, 2.2, 1.1]) { const q = { x: d.axis === 'v' ? d.x + side * k : d.x, z: d.axis === 'v' ? d.z : d.z + side * k }; if (free({ doors: W.doors }, q.x, q.z, true, 0.1) && roomAt(q.x, q.z, null) === farRoom) { through = q; break; } }       // v0.9x playtest: the spot must lie in the room on the far side (a 3.5 m ring corridor between two doors used to send you 3.8 m on, through the next door, into the bridge or the galley)
      through = through || { x: d.axis === 'v' ? d.x + side * 1.1 : d.x, z: d.axis === 'v' ? d.z : d.z + side * 1.1 };
      spec = { x: through.x, z: through.z, run: spec.run };
    }
    if (spec.target) {
      target = spec.target; kind = target.kind === 'door' ? 'door' : 'target';
      const ap = approachPoint(W, target, from); if (!ap) return { ok: false, msg: 'There is no way to stand there.' }; tx = ap.x; tz = ap.z;
      if (target.kind !== 'door') {                  // v0.6: the nearest standing spot may be in a pocket the body cannot get to (behind a crate): try the next ones before giving up
        const cs = approachPoint(W, target, from, true); let pick = null, tried = 0;
        for (const c of cs) { if (pick || tried > 24) break; if (hyp(c.x - tx, c.z - tz) < 0.2 && tried) continue; tried++; if (findPath(W, from.x, from.z, c.x, c.z, (d) => pass(d))) pick = c; }
        if (pick) { tx = pick.x; tz = pick.z; }
      }
    } else { tx = spec.x; tz = spec.z; }
    const troom = roomAt(tx, tz, null); if (!troom) return { ok: false, msg: 'You cannot walk there.' };
    if (kind === 'floor' && !free({ doors: W.doors }, tx, tz, true)) { // snap a click on furniture or a wall to open floor near it, but not into another room
      let sn = null; for (let rr = 0.15; rr < 1.2 && !sn; rr += 0.15) for (let k = 0; k < 24 && !sn; k++) { const a = k / 24 * Math.PI * 2, x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr; if (free({ doors: W.doors }, x, z, true) && roomAt(x, z, null) === troom) sn = { x, z }; }
      if (!sn) return { ok: false, msg: 'You cannot walk there.' }; tx = sn.x; tz = sn.z;
    }
    let path = findPath(W, from.x, from.z, tx, tz, (d) => pass(d));
    if (path && path.length) return { ok: true, path: path.map((p) => ({ x: p.x, z: p.z })), goal: { x: tx, z: tz }, kind, target };
    // no way through: walk to the first door that will not open (it says why when tried)
    const rp = roomPath(roomAt(from.x, from.z, W.room) || W.room, troom, null);
    if (rp) for (let i = 0; i + 1 < rp.length; i++) { const d = doorBetween(rp[i], rp[i + 1]); if (d && !doorOk(W, d).ok) {
      const t = { kind: 'door', door: d, iid: 'door:' + d.id, x: d.x, z: d.z, room: rp[i], reach: 1.4 }, ap = approachPoint(W, t, from), p2 = ap && findPath(W, from.x, from.z, ap.x, ap.z, (dd) => pass(dd));
      if (p2 && p2.length) return { ok: true, path: p2.map((p) => ({ x: p.x, z: p.z })), goal: ap, kind: 'door', target: t, blocker: d, msg: 'The way is shut: the door to ' + L.ROOMS[rp[i + 1]].name.toLowerCase() + ' ' + doorOk(W, d).why + '.' };
    } }
    return { ok: false, msg: 'You cannot get there from here.' };
  }
  function setGoal(S, spec) {
    const W = S.world; if (!W || S.over || W.hide) return { ok: false, msg: '' };
    const r = planWalk(W, spec); if (!r.ok) { return r; }
    const t = r.path.length > 1 && hyp(r.path[0].x - W.pos.x, r.path[0].z - W.pos.z) < 0.3 ? r.path.slice(1) : r.path;
    W.goal = { kind: r.kind, x: r.goal.x, z: r.goal.z, path: t.length ? t : [{ x: r.goal.x, z: r.goal.z }], target: r.target ? { iid: r.target.iid, room: r.target.room, kind: r.target.kind, label: r.target.label, close: !!r.target.close } : null, run: !!spec.run, stall: 0, wait: 0, blocker: r.blocker ? r.blocker.id : null, doorTry: {} };
    W.goalTarget = r.target || null;           // the full target (not saved): handle() needs its props
    ev(W, { type: 'goal', state: 'start', kind: r.kind, x: r.goal.x, z: r.goal.z });
    return { ok: true, goal: W.goal, msg: r.msg || '' };
  }
  function cancelGoal(S, why) { const W = S.world; if (!W || !W.goal) return; W.goal = null; W.goalTarget = null; ev(W, { type: 'goal', state: 'cancel', why: why || '' }); }
  function resolveTarget(W) {
    if (W.goalTarget) return W.goalTarget; const g = W.goal; if (!g || !g.target) return null;
    if (g.target.kind === 'door') { const d = L.DOOR_BY_ID[g.target.iid.slice(5)]; return d ? { kind: 'door', door: d, iid: g.target.iid, label: g.target.label, x: d.x, z: d.z, room: g.target.room, reach: 1.4, close: !!g.target.close } : null; }
    return (TARGETS[g.target.room] || []).find((t) => t.iid === g.target.iid) || null;
  }
  /* the walker's input for this frame, or null when the walk is over */
  /* does the next stretch of the path (from the body through the next two waypoints, about 2 m) go through the gap of door d, or end within .45 m of its plane heading for it? */
  function pathCrosses(W, G, d) {
    const v = d.axis === 'v', hw = d.w / 2 + 0.25, pl = v ? d.x : d.z, pts = [{ x: W.pos.x, z: W.pos.z }].concat(G.path.slice(0, 3)); let len = 0;
    for (let i = 0; i + 1 < pts.length && len < 2.4; i++) {
      const a = pts[i], b = pts[i + 1], sa = (v ? a.x : a.z) - pl, sb = (v ? b.x : b.z) - pl; len += hyp(b.x - a.x, b.z - a.z);
      const t = sa === sb ? 0 : clamp(sa / (sa - sb), 0, 1), lat = v ? a.z + (b.z - a.z) * t - d.z : a.x + (b.x - a.x) * t - d.x;
      if (Math.abs(lat) > hw) continue;
      if (sa * sb <= 0 && sa !== sb) return true;
      if (Math.abs(sb) < 0.45 && Math.abs(sb) < Math.abs(sa)) return true;
    }
    return false;
  }
  function steerGoal(S, dt) {
    const W = S.world, G = W.goal; if (!G) return null;
    if (G.wait > 0) { G.wait -= dt; G.st0 = W.t; return { x: 0, z: 0 }; }
    while (G.path.length > 1 && hyp(G.path[0].x - W.pos.x, G.path[0].z - W.pos.z) < 0.34) G.path.shift();
    const p = G.path[0], dx = p.x - W.pos.x, dz = p.z - W.pos.z, d = hyp(dx, dz), final = G.path.length === 1;
    // a shut door on the way: open it when close, and wait for the leaves to slide
    for (const dr of DOORS_OF[W.room] || []) {
      if (W.doors[dr.id] === 'open') continue; if (G.kind === 'door' && G.target && G.target.iid === 'door:' + dr.id) continue; const dd = hyp(dr.x - W.pos.x, dr.z - W.pos.z); if (dd > 1.8) continue;
      if (!pathCrosses(W, G, dr)) continue;           // v0.41: only a door the walk really goes through (it used to cancel a click on the lever beside the door)
      if (G.doorTry[dr.id] >= 2) { cancelGoal(S, 'door'); return null; }
      G.doorTry[dr.id] = (G.doorTry[dr.id] || 0) + 1; const ok = doorOk(W, dr);
      if (!ok.ok && G.kind !== 'door') { sub(W, 'The door ' + ok.why + '.', 'sys'); cancelGoal(S, 'door'); return null; }
      doorOpenAttempt(S, dr); G.wait = W.busy ? 0.1 : 0.45; return { x: 0, z: 0 };
    }
    if (final && d < (G.kind === 'floor' ? 0.14 : 0.2) && Math.abs(W.sp) < 1.2) { arriveGoal(S); return null; }
    // stuck? try once more by planning again, then give up
    if (hyp(W.pos.x - (G.lx == null ? 1e9 : G.lx), W.pos.z - (G.lz == null ? 1e9 : G.lz)) > 0.08) { G.lx = W.pos.x; G.lz = W.pos.z; G.stall = 0; G.st0 = W.t; }
    else if (W.t - (G.st0 == null ? (G.st0 = W.t) : G.st0) > 0.7) {
      G.st0 = W.t; G.stall = (G.stall || 0) + 1;
      if (G.stall > 2) { cancelGoal(S, 'stuck'); return null; }
      const r = planWalk(W, G.target && resolveTarget(W) ? { target: resolveTarget(W), run: G.run } : { x: G.x, z: G.z });
      if (r.ok) G.path = r.path.slice(r.path.length > 1 ? 1 : 0); else { cancelGoal(S, 'stuck'); return null; }
    }
    const l = d || 1, want = G.run ? T.RUN : T.WALK, arrive = final ? clamp(Math.sqrt(2 * T.DEC * 0.75 * Math.max(0, d - 0.05)) / want, 0.12, 1) : 1;
    return { x: dx / l, z: dz / l, mag: arrive, run: G.run, goal: true };
  }
  function arriveGoal(S) {
    const W = S.world, G = W.goal, t = resolveTarget(W); W.goal = null; W.goalTarget = null;
    ev(W, { type: 'goal', state: 'arrive', kind: G.kind });
    if (!t) return;
    W.look = { x: t.x, z: t.z };
    if (t.kind === 'door' && W.doors[t.door.id] === 'open' && !t.close) return;     // an open door is only walked through, unless the click was 'Close the door'
    W.steps++; handle(S, t);
  }

  /* ---------- the main step ---------- */
  /* which lens (v0.81, TUNING): the zone's own camera while it still sees the whole body (L.camMargin at least CAM_OK), otherwise the lens that sees it best. Before this the zone rectangle alone
     decided, and in the corner of a room next to a lens, or under it, the body left the picture ("the player disappears at the bottom left"). Cameras added by tools/camfix.js have an empty zone and only
     ever come in by this rule. */
  const CAM_OK = 0.05, CAM_KEEP = 0.02;
  function camIndex(roomId, x, z) {
    const r = L.ROOMS[roomId]; let zi = -1;
    for (let i = 0; i < r.cams.length; i++) { const c = r.cams[i].zone; if (x >= c[0] && x <= c[2] && z >= c[1] && z <= c[3]) { zi = i; break; } }
    const zm = zi >= 0 ? L.camMargin(r.cams[zi], x, z) : -9; if (zm >= CAM_OK) return zi;
    let best = zi >= 0 ? zi : 0, bm = zm; for (let i = 0; i < r.cams.length; i++) { if (i === zi) continue; const m = L.camMargin(r.cams[i], x, z); if (m > bm + 0.005) { bm = m; best = i; } }
    return best;
  }
  /* the camera cut with a margin: the current camera is kept while it still sees the body (and, if it has a zone, the body is within 0.45 m of it), so standing on a boundary does not flicker between two views */
  function camIndexKeep(roomId, x, z, cur) {
    const r = L.ROOMS[roomId], c = camIndex(roomId, x, z); if (cur == null || cur === c || !r.cams[cur]) return c;
    const q = r.cams[cur].zone, m = 0.45, inZone = x >= q[0] - m && x <= q[2] + m && z >= q[1] - m && z <= q[3] + m, cm = L.camMargin(r.cams[cur], x, z);
    return cm >= CAM_KEEP && (inZone || cm >= 0.25) && L.camMargin(r.cams[c], x, z) < cm + 0.3 ? cur : c;
  }
  /* a body that is inside furniture or off the floor (an old save, a teleport) is set on the nearest free spot */
  function unstick(W) {
    if (free(W, W.pos.x, W.pos.z, true)) return;
    for (let r = 0.1; r < 4; r += 0.1) for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, x = W.pos.x + Math.cos(a) * r, z = W.pos.z + Math.sin(a) * r; if (free(W, x, z, true) && roomAt(x, z, W.room) === W.room) { W.pos.x = x; W.pos.z = z; W.sp = 0; return; } }
  }
  /* is the lens of room `croom`, camera ci, still a good view of the body in the room next door? (an open door between them, the line from the lens to the body passes through its gap,
     the body is inside the lens's horizontal view and within CAM_HOLD m past the door plane) */
  function camHoldOK(W, croom, ci) {
    const R0 = L.ROOMS[croom], cam = R0 && R0.cams[ci]; if (!cam || croom === W.room) return false;
    const d = (DOORS_OF[W.room] || []).find((q) => q.a === croom || q.b === croom); if (!d || W.doors[d.id] !== 'open') return false;
    const px = cam.p[0], pz = cam.p[2], vx = W.pos.x - px, vz = W.pos.z - pz, dist = hyp(vx, vz); if (dist < 1.3 || dist > 24) return false;
    const v = d.axis === 'v', past = Math.abs(v ? W.pos.x - d.x : W.pos.z - d.z); if (past > T.CAM_HOLD) return false;
    const t = v ? (d.x - px) / (vx || 1e-9) : (d.z - pz) / (vz || 1e-9); if (!(t > 0 && t < 1)) return false;
    const lat = v ? pz + vz * t - d.z : px + vx * t - d.x; if (Math.abs(lat) > d.w / 2 - 0.1) return false;
    const fx = cam.t[0] - px, fz = cam.t[2] - pz; return (fx * vx + fz * vz) / (hyp(fx, fz) * dist) > Math.cos(0.58);
  }

  /* ---------- v0.6 auto doors ----------
     A door the player can open opens by itself when they walk at it (or a point-and-go path runs through it), and shuts behind them once they have been clear of it
     for a moment. Nothing is ever closed by hand. A door that cannot open says why once (a short line) and leaves a marker (W.need) on it.
     TUNING: AUTO_R trigger radius (m), AUTO_CLEAR distance at which it may shut, AUTO_DELAY seconds clear before it shuts. */
  const AUTO_R = 1.7, AUTO_CLEAR = 4.2, AUTO_DELAY = 1.3;
  function autoDoors(S, dt) {
    const W = S.world; if (W.hide) return; W.autoT = W.autoT || {}; W.auto = W.auto || {};
    const vx = Math.sin(W.vh == null ? W.face : W.vh), vz = Math.cos(W.vh == null ? W.face : W.vh), moving = W.speedNow > 0.15;
    for (const d of DOORS_OF[W.room] || []) {
      const st = W.doors[d.id], v = d.axis === 'v', dx = d.x - W.pos.x, dz = d.z - W.pos.z, dist = hyp(dx, dz);
      const along = v ? Math.abs(dx) : Math.abs(dz), off = v ? Math.abs(dz) : Math.abs(dx), inGap = along < 0.6 && off < d.w / 2 + 0.3;
      if (st === 'closed' || st === 'locked') {
        if (dist > AUTO_R + d.w / 2) continue;
        let want = inGap;
        if (!want && moving && off < d.w / 2 + 0.9) want = (dx * vx + dz * vz) / (dist || 1) > 0.35;
        if (!want && W.goal && pathCrosses(W, W.goal, d)) want = true;
        if (!want) continue;
        const ok = doorOk(W, d);
        if (ok.ok) { if (doorOpenAttempt(S, d)) { W.auto[d.id] = 1; W.autoT[d.id] = 0; } }
        else if (moving && dist < 1.4) needMark(S, d, ok);
      } else if (st === 'open' && W.auto[d.id]) {
        if (dist < AUTO_CLEAR || inGap) { W.autoT[d.id] = 0; continue; }
        W.autoT[d.id] = (W.autoT[d.id] || 0) + dt;
        if (W.autoT[d.id] > AUTO_DELAY && !(W.goal && pathCrosses(W, W.goal, d))) { W.doors[d.id] = 'closed'; W.auto[d.id] = 0; ev(W, { type: 'door', id: d.id, open: false, auto: true }); }
      }
    }
    if (W.need && (W.t - W.need.t > 6 || doorOk(W, L.DOOR_BY_ID[W.need.id]).ok)) W.need = null;
  }
  /* a door that will not open: one short line, once in a while, and a marker the scene and hud draw on the door */
  function needMark(S, d, ok) {
    const W = S.world; if (W.need && W.need.id === d.id && W.t - W.need.t < 5) return;
    W.need = { id: d.id, x: d.x, z: d.z, t: W.t, why: ok.why || 'will not open' };
    sub(W, 'The door ' + (ok.why || 'will not open') + '.', 'sys');
  }
  function step(S, dt, inp) {
    const W = S.world; inp = inp || {}; if (!W || S.over) return; unstick(W);
    dt = Math.min(dt, 0.1); W.t += dt; W.tx += dt;
    const Pz = W.pres;
    // busy actions (torch, dock, pump) block movement until done
    if (W.busy) { W.busy.t -= dt; if (W.busy.t <= 0) finishBusy(S); }
    if (W.pumping) { W.pumping.t -= dt; if (W.pumping.t <= 0) { W.air.press = W.pumping.to; W.air2 = W.air.press; W.pumping = null; ev(W, { type: 'pumped', to: W.air.press }); sub(W, W.air.press === 'vac' ? 'The pump stops. The gauge reads zero.' : 'Pressure equalised.', 'sys'); } }
    let moving = false;
    const ml = hyp(inp.x || 0, inp.z || 0), tankOn = !!(inp.tank && (inp.tank.fwd || inp.tank.turn));
    if (W.hide) { if (ml > 0.3 || tankOn || inp.exit) unhide(S); }
    else if (!W.busy && !W.pumping) {
      if (W.goal && (ml > 0.05 || tankOn)) cancelGoal(S, 'keys');
      let drive = inp; if (W.goal && ml <= 0.05 && !tankOn) drive = steerGoal(S, dt) || { x: 0, z: 0 };
      if (inp.fp) W.face = inp.fp.yaw;                 // v0.9x first person: the body faces where the head looks (the page owns the yaw); it never turns to follow its own velocity
      moving = locomote(S, dt, drive);
      if (inp.fp) { W.face = inp.fp.yaw; W.turn = 0; W.roll = 0; W.pitch = 0; }
    } else { W.sp = 0; W.speedNow = 0; W.running = false; W.turn = 0; if (W.goal) W.goal.st0 = W.t; }
    if (W.hide) { W.sp = 0; W.speedNow = 0; W.running = false; W.turn = 0; }
    if (inp.face != null && ml <= 0.05) W.face = inp.face;
    W.moving = moving;
    const prevRoom = W.room; W.room = roomAt(W.pos.x, W.pos.z, W.room) || W.room;
    if (W.room !== prevRoom) { W.crossed = (W.crossed || 0) + 1; ev(W, { type: 'room', from: prevRoom, to: W.room }); onEnterRoom(S, W.room, prevRoom); }
    { // v0.5: the camera that was showing you keeps showing you through an open doorway (while it still sees you through the gap and you are within CAM_HOLD m past the door plane),
      // so a corridor's door-end lens never has you walk under it and out of the picture: the cut to the new room's camera comes a few metres later, with you well in frame
      let shown = W.camHold || prevRoom, ci0 = W.cam, hold = null;
      if (shown !== W.room && camHoldOK(W, shown, ci0)) hold = shown;
      if (hold) { if (W.camHold !== hold) { W.camHold = hold; ev(W, { type: 'cam', room: hold, cam: ci0 }); } }
      else { const wasHold = !!W.camHold; W.camHold = null; const ci = camIndexKeep(W.room, W.pos.x, W.pos.z, W.room === prevRoom && !wasHold ? W.cam : null); if (ci !== W.cam || W.room !== prevRoom || wasHold) { W.cam = ci; ev(W, { type: 'cam', room: W.room, cam: ci }); } } }
    // lamp
    if (W.lamp) { W.lampT -= dt; if (W.lampT <= 0) { W.lampT = 0; if (count(W, 'cells') > 0) { takeItem(W, 'cells'); W.lampT = T.CELL_SEC; sub(W, 'The lamp flickers and you slot in a fresh cell.', 'sys'); } else { W.lamp = false; ev(W, { type: 'lamp', on: false, dead: true }); sub(W, 'The lamp dies. You are in the dark.', 'warn'); } } }
    // suit air in vacuum
    const hz = L.ROOMS[W.room].hazard;
    const vac = (hz === 'vacuum' && W.room !== 'airlock') || (W.room === 'airlock' && W.air.press === 'vac');
    if (vac) {
      if (has(W, 'suit')) { W.suitAir = Math.max(0, W.suitAir - dt * 100 / T.AIR_SEC); if (W.suitAir <= 0) { W.hp = clamp(W.hp - 8 * dt, 0, 100); addDread(W, 5 * dt); } }
      else { W.hp = clamp(W.hp - 9 * dt, 0, 100); addDread(W, 6 * dt); }
    } else W.suitAir = Math.min(100, W.suitAir + dt * 25);
    if (hz === 'rad' && !W.puz.coupling && !W.circ.cool) { W.hp = clamp(W.hp - 0.35 * dt, 0, 100); addDread(W, 0.25 * dt); }
    if (W.alarm > 0) W.alarm = Math.max(0, W.alarm - dt);
    autoDoors(S, dt);
    presAct(S, dt);
    exposureTick(S, dt);
    if (S.over) return;
    dread(S, dt);
    if (W.hp <= T.HP_FAINT) faint(S);
    // a drop that was left on the floor is a pickup (handled by main via W.drops)
    W.near = nearest(S);
  }
  function finishBusy(S) {
    const W = S.world, b = W.busy; W.busy = null;
    if (b.k === 'torch') { W.torchF -= 25; W.doors[b.door] = 'open'; ev(W, { type: 'door', id: b.door, open: true, cut: true }); sub(W, 'The torch bites through the seam and the door drops open.', 'sys'); }
    if (b.k === 'dock') { W.rodC = T.ROD_CHARGES; sub(W, 'The rod hums. Three charges.', 'sys'); }
    ev(W, { type: 'busydone', k: b.k });
  }
  function onEnterRoom(S, room, from) {
    const W = S.world, P = W.pres;
    W.visited = W.visited || {}; const first = !W.visited[room]; W.visited[room] = 1;
    if (first) ev(W, { type: 'firstroom', room });
    if (P && P.room === room && P.state !== 'dormant' && P.kind !== 'warden' && P.kind !== 'fault') {
      const d = doorBetween(room, from);
      P.x = (L.ROOMS[room].x0 + L.ROOMS[room].x1) / 2 + (rnd(W) - 0.5) * 3; P.z = (L.ROOMS[room].z0 + L.ROOMS[room].z1) / 2 + (rnd(W) - 0.5) * 3;
      if (!freeAny(P.x, P.z)) { const r = L.ROOMS[room]; P.x = r.x0 + 1.2; P.z = r.z0 + 1.2; }
      if (P.kind === 'listener') { P.state = 'patrol'; const v = L.ROOMS[room]; P.x = v.x0 + 1; P.z = v.z0 + 1; }
      if (P.kind === 'keeper' && room === 'sealed') { P.x = 45.6; P.z = 41.4; if (P.state !== 'stunned') { P.prev = P.state; P.stun = 3.5; P.state = 'stunned'; sub(W, 'Something heavy shifts in the dark at the far end.', 'warn'); } }      // session 7 (TUNING): it used to be put in the middle of the room, beside the chamber; every entry now gives 3.5 s to read and turn
    }
    if (room === 'sealed' && S.truth === 'C2' && P.state === 'dormant') wakeKeeper(S);
    if (room === 'cryo' && !W.seenCut.wake && false) { /* the wake cutscene is played by the page at the start */ }
  }
  function dread(S, dt) {
    const W = S.world, P = W.pres; let rate = 0;
    const lit = roomLit(S, W.room), dark = !lit;
    if (dark && !W.lamp) rate += T.DREAD_DARK; else if (dark) rate += T.DREAD_LAMP_DARK;
    if (lit) rate -= T.DREAD_CALM * (W.room === 'medbay' || W.room === 'council' ? 1.6 : 1) * (W.lamp ? 0.7 : 1);
    if (['sealed', 'reactor'].includes(W.room)) rate += 0.35;
    if (traceNow(W, W.room).length) rate += 0.3;
    if (P && P.room === W.room && ['patrol', 'chase', 'hunt', 'tamper', 'talk', 'flee'].includes(P.state) && P.kind !== 'warden' && P.kind !== 'fault') { const d = hyp(P.x - W.pos.x, P.z - W.pos.z); if (d < 10 && P.state !== 'flee') rate += T.DREAD_NEAR * (1 - d / 10) * (P.kind === 'listener' ? 0.4 : 1); }
    if (W.hide) rate += 0.5;
    if (W.crews[W.room]) rate -= 1.0;
    if (W.alarm > 0) rate += 0.5;
    W.dread = clamp(W.dread + rate * dt, 0, 100);
    // false sights and sounds
    W.lens = clamp((W.dread - 45) / 55, 0, 1);
    if (W.dread > 55) {
      W.sfxT -= dt; if (W.sfxT <= 0) { W.sfxT = 7 + rnd(W) * 9 * (1.4 - W.lens); const t = pickOf(W, FALSE_SOUNDS); ev(W, { type: 'sub', text: t, kind: 'false' }); ev(W, { type: 'falsesound' }); }
    }
    if (W.dread > 68) {
      W.phantomT -= dt; if (W.phantomT <= 0) { W.phantomT = 11 + rnd(W) * 14 * (1.4 - W.lens); const r = L.ROOMS[W.room]; ev(W, { type: 'phantom', room: W.room, x: clamp(W.pos.x + (rnd(W) - 0.5) * 9, r.x0 + 1, r.x1 - 1), z: clamp(W.pos.z + (rnd(W) - 0.5) * 9, r.z0 + 1, r.z1 - 1), life: 1.6 }); }
    }
    if (W.dread >= 100 && !W.panicT) { W.panicT = 6; sub(W, 'Your hands will not stop shaking. Breathe.', 'warn'); ev(W, { type: 'panic' }); if (W.lamp) { W.lampT = Math.max(0, W.lampT - 25); } }
    if (W.panicT) { W.panicT -= dt; if (W.panicT <= 0) { W.panicT = 0; W.dread = 84; } }
  }
  const FALSE_SOUNDS = ['Footsteps, right behind you.', 'Someone whispers your name.', 'A door shuts, somewhere you have already been.', 'Breathing in the vent.', 'The pipes knock three times.', 'A child is humming, very far away.', 'Something drags across the deck plates.', 'You hear your own voice say "Don\'t turn around".'];
  function faint(S) {
    const W = S.world; W.faints++; unhide(S); W.busy = null; W.pumping = null;
    ev(W, { type: 'down' }); W.hp = 45; W.dread = Math.min(W.dread, 40);
    W.pos.x = 27.4; W.pos.z = 6.0; W.face = 1.57; W.room = 'medbay'; W.lamp = false;
    const c = invOf(W, 'cells'); if (c) { takeItem(W, 'cells', 1); }
    sub(W, 'You wake in the medbay with a splitting head. Someone found you and carried you here.', 'sys');
    S.legit = clamp(S.legit - 1, 0, 100); S.rumour = clamp(S.rumour + 3, 0, 100); R.log(S, 'bad', 'The investigator was found collapsed and carried to the medbay.');
    if (W.pres && ['chase', 'hunt'].includes(W.pres.state)) { W.pres.state = 'patrol'; W.pres.flee = 30; }
    if (W.dark) W.dark = {}; W.lock = {};
  }

  /* ---------- the quarter boundary: the ship notices what you did ---------- */
  function endExcursion(S) {
    const W = S.world, out = { clues: W.foundNow, sab: W.sab, repaired: [], faints: W.faints };
    W.excursions++; W.catches = 0; W.expose = 0; W.expWarned = false; W.tx = 0; W.foundNow = 0; W.sab = 0; W.pres.alert = 0; W.dark = {}; W.lock = Object.assign({}, W.lock); for (const k of Object.keys(W.lock)) if (W.lock[k] === 'warden') delete W.lock[k];
    unhide(S); W.busy = null;
    W.pos.x = L.SEAT.x; W.pos.z = L.SEAT.z; W.face = Math.PI / 2; W.room = 'council';
    return out;
  }
  /* once per quarter, called by the page just before the quarter passes: the circuits you chose, the crews, the trace of the Presence */
  function quarterEffects(S) {
    const W = S.world; if (!W) return;
    const c = W.circ, fx = {};
    if (!c.pumps) { fx.life = -0.9; fx.food = -0.6; }
    if (!c.lights) { fx.order = -0.6; fx.rumour = 1.0; }
    if (!c.cool && !W.puz.coupling) { fx.power = -0.8; }
    if (c.cams && S.truth !== 'A') { fx.rumour = (fx.rumour || 0) - 0.4; }
    if (c.cams && S.truth === 'A') { fx.rumour = (fx.rumour || 0) + 0.5; }
    R.applyFx(S, fx);
    W.pres.alert = 0;
  }
  function params(S) { const W = S.world; return { lit: (id) => roomLit(S, id), powered: (id) => roomPowered(S, id) }; }
  function drain(S) { const W = S.world; const e = W.ev; W.ev = []; return e; }
  function takeDrop(S, id) { const W = S.world, i = W.drops.findIndex((d) => d.id === id); if (i < 0) return false; const dr = W.drops[i]; if (!addItem(W, dr.it, dr.n)) return false; W.drops.splice(i, 1); ev(W, { type: 'pick', item: dr.it, n: dr.n }); return true; }
  function dropItem(S, item) { const W = S.world; if (item === 'lamp') return false; const s = invOf(W, item); if (!s) return false; takeItem(W, item, 1); W.drops.push({ id: 'drop' + W.t.toFixed(1) + item, it: item, n: 1, x: W.pos.x + Math.sin(W.face) * 0.6, z: W.pos.z + Math.cos(W.face) * 0.6, room: W.room }); return true; }
  function useItem(S, item) {                                // medkit, cell, from the inventory screen
    const W = S.world;
    if (item === 'medkit' && has(W, 'medkit')) { takeItem(W, 'medkit'); W.hp = clamp(W.hp + 45, 0, 100); W.dread = clamp(W.dread - 30, 0, 100); ev(W, { type: 'heal' }); sub(W, 'You work the kit. The shaking eases.', 'sys'); return true; }
    if (item === 'cells' && has(W, 'cells')) { if (W.lampT > 60) { sub(W, 'The lamp still has charge.', 'sys'); return false; } takeItem(W, 'cells'); W.lampT = T.CELL_SEC; sub(W, 'A fresh cell in the lamp.', 'sys'); return true; }
    return false;
  }
  function talk(S, cid, approach) {
    const W = S.world, c = S.crew.find((x) => x.id === cid); if (!c) return { ok: false, msg: '' };
    const r = R.interview(S, cid, approach, { free: true }); if (r.clue) W.foundNow++; if (r.ok) addDread(W, -3);
    return r;
  }

  const World = { T, init, step, interact, nearest, handle, drain, toggleLamp, rod, searchBody, hideIn, unhide, lockerTake, lockerStash, takeDrop, dropItem, useItem, fuseSet, keypadTry, profileTry, profileOf, airlockOp, ventLock, talk,
    findPath, free, roomAt, camIndex, roomLit, roomPowered, roomPath, doorBetween, endExcursion, quarterEffects, params, setCrew, setLock, addItem, canAdd, takeItem, has, count, invOf, traceNow, rectOf, TEXTS, TRUTH_PRESENCE, ROUTES,
    npcPresent, doorLabel, OBST, TARGETS, NEIGH, DOORS_OF, objective, setGoal, cancelGoal, planWalk, doorOk, approachPoint, locomote, camIndexKeep, steerGoal,  canPass, gapRect, GAPS, IN, buildNav, NAV, doorOpenAttempt, closeDoor, nearestOpenDoor, examine, pickSpawn, restAtBed, hyp, freeAny };
  root.PassageWorld = World;
  if (typeof module !== 'undefined' && module.exports) module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);
