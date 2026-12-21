/*
 * PROXIMA III: Landfall, BLUEPRINTS (round 11). Rules only: no DOM, no pictures. main.js reads state and calls these.
 *
 * Why: the mid game was the same ten clicks per new town (roads, lines, pipes, zones, plants, domes) and nothing else to do with money.
 *   - capture / rotate / quote / apply : copy a block of a town (lines, zones, structures) and stamp it again, turned, in the same or another town
 *   - library: five 11 x 11 "quarters" on the same 5-tile street grid every town starts with (roads + power + pipes on every 5th tile)
 *   - planTown: reads the town (food, beds, jobs, power, water, air) and lays out the next quarters in valid places, one cost, one confirm
 *   - domeGap: where one more dome would cover the most zoned ground that has no glass yet
 *   - begin / end / undo: a journal of one build batch (tiles and structures) so the last batch can be taken back for its full price
 * Every constant is labelled MODEL or TUNING. Nothing here changes a rule; it only calls Settle's own placers, so every price and every refusal is the player's own.
 */
(function (root) {
  'use strict';
  const Sx = (typeof module !== 'undefined' && module.exports) ? require('./settle.js') : root.Settle;
  const { N, NT, ZONE, STRUCT, COST } = Sx;
  const ix = (x, y) => y * N + x, inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const LINES = ['road', 'pow', 'pipe'];
  const MAXSIDE = 40;               // TUNING: the largest block a player can copy (tiles on a side)
  const GRID_BASE = 48 % 5;         // MODEL: the starter and outpost street grids have their lines on x, y = 48 + 5k, so library quarters snap to x, y = 3 mod 5
  const CENTRE = 48;                // MODEL: both starter kinds are centred on tile 48, 48

  /* ---------- copy ---------- */
  function capture(W, x0, y0, x1, y1, name) {
    const ax = Math.max(0, Math.min(x0, x1)), ay = Math.max(0, Math.min(y0, y1)), bx = Math.min(N - 1, Math.max(x0, x1)), by = Math.min(N - 1, Math.max(y0, y1));
    const w = Math.min(MAXSIDE, bx - ax + 1), h = Math.min(MAXSIDE, by - ay + 1), cx1 = ax + w - 1, cy1 = ay + h - 1;
    const bp = { v: 1, name: name || 'My block', w, h, road: [], pow: [], pipe: [], zone: [], st: [] };
    for (let y = ay; y <= cy1; y++) for (let x = ax; x <= cx1; x++) {
      const t = ix(x, y), dx = x - ax, dy = y - ay;
      if (W.road[t]) bp.road.push([dx, dy]); if (W.pow[t]) bp.pow.push([dx, dy]); if (W.pipe[t]) bp.pipe.push([dx, dy]);
      if (W.zone[t]) bp.zone.push([dx, dy, W.zone[t]]);
    }
    for (const s of W.st) {
      if (s.gone || !STRUCT[s.type] || STRUCT[s.type].fixed) continue;
      if (s.type === 'dome') { if (s.x >= ax && s.x <= cx1 && s.y >= ay && s.y <= cy1) bp.st.push(['dome', s.x - ax, s.y - ay]); continue; }
      if (s.x >= ax && s.y >= ay && s.x + s.w - 1 <= cx1 && s.y + s.h - 1 <= cy1) bp.st.push([s.type, s.x - ax, s.y - ay]);
    }
    bp.n = bp.road.length + bp.pow.length + bp.pipe.length + bp.zone.length + bp.st.length;
    return bp.n ? bp : null;
  }
  /* ---------- turn by 90 degrees clockwise, k times ---------- */
  function rot90(bp) {
    const h = bp.h, R = (x, y) => [h - 1 - y, x], out = Object.assign({}, bp, { w: bp.h, h: bp.w });
    for (const k of LINES) out[k] = bp[k].map(([x, y]) => R(x, y));
    out.zone = bp.zone.map(([x, y, z]) => [...R(x, y), z]);
    out.st = bp.st.map(([t, x, y]) => { if (t === 'dome') { const r = R(x, y); return [t, r[0], r[1]]; } return [t, h - STRUCT[t].w - y, x]; });
    return out;
  }
  function turned(bp, k) { let b = bp; for (let i = 0; i < (((k % 4) + 4) % 4); i++) b = rot90(b); return b; }
  const snap5 = (v) => { const m = (((v - GRID_BASE) % 5) + 5) % 5; return m <= 2 ? v - m : v + (5 - m); };
  function origin(bp, tx, ty) {      // the block's top-left for a pointer on tile (tx, ty): the block is held by its middle; library quarters snap to the street grid
    let ox = tx - Math.floor(bp.w / 2), oy = ty - Math.floor(bp.h / 2);
    if (bp.lib) { ox = snap5(ox); oy = snap5(oy); }
    return { x: ox, y: oy };
  }

  /* ---------- quote: what a stamp would do and cost, tile by tile, against the town as it is now ---------- */
  function quote(W, bp, ox, oy) {
    const q = { cost: 0, n: { road: 0, pow: 0, pipe: 0, zone: 0, st: 0 }, have: 0, blocked: [], why: {}, tiles: [], structs: [], domes: [], total: 0 };
    const bad = (x, y, why) => { q.blocked.push([x, y, why]); q.why[why] = (q.why[why] || 0) + 1; q.tiles.push([x, y, 0]); };
    for (const kind of LINES) for (const [dx, dy] of bp[kind]) {
      const x = ox + dx, y = oy + dy; if (!inb(x, y)) { bad(x, y, 'off the map'); continue; }
      const c = Sx.canLine(W, kind, x, y);
      if (c.ok) { q.n[kind]++; q.cost += COST[kind === 'pow' ? 'power' : kind]; q.tiles.push([x, y, 1]); }
      else if (c.why === 'Already there.') { q.have++; q.tiles.push([x, y, 3]); } else bad(x, y, c.why.replace(/\.$/, '').toLowerCase());
    }
    for (const [dx, dy, z] of bp.zone) {
      const x = ox + dx, y = oy + dy; if (!inb(x, y)) { bad(x, y, 'off the map'); continue; }
      const t = ix(x, y);
      if (W.zone[t] === z && !W.road[t]) { q.have++; q.tiles.push([x, y, 3]); continue; }
      if (!Sx.canZone(W, x, y)) { bad(x, y, W.road[t] ? 'a road runs here' : W.stc[t] ? 'a building stands here' : 'water or too steep'); continue; }
      if (W.zb[t]) { bad(x, y, 'a different building stands here'); continue; }
      q.n.zone++; q.cost += COST.zone; q.tiles.push([x, y, 1]);
    }
    for (const [type, dx, dy] of bp.st) {
      const x = ox + dx, y = oy + dy, B = STRUCT[type]; if (!B) continue;
      const c = Sx.canPlaceAt(W, type, x, y);
      if (c.ok) { q.n.st++; q.cost += Sx.structCost(W, type); q.structs.push([type, x, y]); if (type === 'dome') { q.domes.push([x, y]); q.tiles.push([x, y, 1]); } else for (const [fx, fy] of Sx.footprint(type, x, y)) q.tiles.push([fx, fy, 1]); }
      else { const why = c.why.replace(/\.$/, '').replace(/^A \d.*would be cut.*$/, 'a road, line or pipe would be cut').toLowerCase(); if (type === 'dome') bad(x, y, why); else for (const [fx, fy] of Sx.footprint(type, x, y)) bad(fx, fy, why); q.structs.push(null); }
    }
    q.total = q.n.road + q.n.pow + q.n.pipe + q.n.zone + q.n.st;
    q.short = q.cost > W.bank.funds;
    return q;
  }
  /* ---------- apply: the placers of the rules, in the order roads, power, pipes, zones, structures ---------- */
  function apply(W, bp, ox, oy) {
    const q = quote(W, bp, ox, oy);
    if (!q.total) return { ok: false, why: q.blocked.length ? 'Nothing can be built there: ' + whyText(q) + '.' : 'Everything in that block is already built there.', q };
    if (q.short) return { ok: false, why: `That needs ${Math.ceil(q.cost).toLocaleString('en-US')} cr and the treasury has ${Math.floor(W.bank.funds).toLocaleString('en-US')} cr.`, q };
    const f0 = W.bank.funds;
    for (const kind of LINES) for (const [dx, dy] of bp[kind]) Sx.setLine(W, kind, ox + dx, oy + dy);
    for (const [dx, dy, z] of bp.zone) if (inb(ox + dx, oy + dy)) Sx.zoneRect(W, z, ox + dx, oy + dy, ox + dx, oy + dy);
    for (const [type, dx, dy] of bp.st) Sx.place(W, type, ox + dx, oy + dy);
    return { ok: true, cost: f0 - W.bank.funds, q, blocked: q.blocked.length };
  }
  function whyText(q) { const k = Object.keys(q.why).sort((a, b) => q.why[b] - q.why[a]).slice(0, 3); return k.map((w) => `${q.why[w]} ${q.why[w] === 1 ? 'tile' : 'tiles'} (${w})`).join(', '); }
  function describe(bp) { const p = []; const n = (a, w) => a.length ? p.push(a.length + ' ' + w) : 0; n(bp.road, 'road tiles'); n(bp.pow, 'power line tiles'); n(bp.pipe, 'pipe tiles'); n(bp.zone, 'zoned tiles'); n(bp.st, bp.st.length === 1 ? 'structure' : 'structures'); return `${bp.w} x ${bp.h}: ` + (p.join(', ') || 'empty'); }

  /* ---------- the journal: one build batch, taken back whole ---------- */
  const FIELDS = ['road', 'pow', 'pipe', 'zone', 'zb', 'zl', 'zv', 'za'];
  function begin(W) { const h = { W, f0: W.bank.funds, n0: W.st.length, gone0: W.st.map((s) => !!s.gone), arr: {}, month: W.month }; for (const f of FIELDS) h.arr[f] = W[f].slice(); return h; }
  function end(h, label) {
    const W = h.W, ch = [];
    for (const f of FIELDS) { const a = h.arr[f], b = W[f]; for (let t = 0; t < NT; t++) if (a[t] !== b[t]) ch.push([f, t, a[t], b[t]]); }
    const added = [], removed = [];
    for (let i = 0; i < W.st.length; i++) { const s = W.st[i]; if (i >= h.n0) { if (!s.gone) added.push(i); } else if (s.gone && !h.gone0[i]) removed.push(i); }
    if (!ch.length && !added.length && !removed.length) return null;
    return { W, label: label || 'the last build', spent: h.f0 - W.bank.funds, ch, added, removed, month: h.month, tiles: ch.length };
  }
  function undo(rec) {
    const W = rec && rec.W; if (!W) return { ok: false, why: 'Nothing to undo.' };
    const f1 = W.bank.funds;
    for (const [f, t, old, nw] of rec.ch) {
      if (W[f][t] !== nw) continue;
      W[f][t] = old;
      if (f === 'zone' && !old && W.zb[t]) { W.zb[t] = 0; W.zl[t] = 0; }       // a builder had already moved in: the zone and its house go together
    }
    for (const i of rec.added) { const s = W.st[i]; if (s && !s.gone) { Sx.removeStruct(W, s); } }
    W.domes = W.domes.filter((d) => !d.gone);
    for (const i of rec.removed) {
      const s = W.st[i]; if (!s || !s.gone) continue;
      if (s.type !== 'dome') { let free = true; for (const [fx, fy] of Sx.footprint(s.type, s.x, s.y)) if (W.stc[ix(fx, fy)]) free = false; if (!free) continue; for (const [fx, fy] of Sx.footprint(s.type, s.x, s.y)) W.stc[ix(fx, fy)] = i + 1; }
      else if (!W.domes.includes(s)) W.domes.push(s);
      s.gone = false; s.dead = false;
    }
    W.bank.funds = f1 + rec.spent;
    W.dirty = W.dirtyZ = W.dirtyC = true; Sx.rebuildDomeMask(W); Sx.recompute(W);
    return { ok: true, spent: rec.spent };
  }

  /* ---------- the library: 11 x 11 quarters, lines on x, y = 0, 5, 10 (the same 5-tile pitch as the first street grid) ---------- */
  const BLOCK = [[1, 1], [6, 1], [1, 6], [6, 6]];
  function quarter(name, blocks, dome) {
    const bp = { v: 1, name, w: 11, h: 11, road: [], pow: [], pipe: [], zone: [], st: [], lib: true };
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) if (x % 5 === 0 || y % 5 === 0) { bp.road.push([x, y]); bp.pow.push([x, y]); bp.pipe.push([x, y]); }
    blocks.forEach((b, i) => {
      const [bx, by] = BLOCK[i]; if (!b) return;
      if (b.z) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) bp.zone.push([bx + x, by + y, b.z]);
      if (b.st) b.st.forEach((t, k) => { const w = STRUCT[t].w; bp.st.push([t, bx + (k % 2) * 2, by + ((k / 2) | 0) * 2]); });
      if (b.big) bp.st.push([b.big, bx, by]);
    });
    if (dome) bp.st.push(['dome', 5, 5]);
    bp.n = bp.road.length + bp.pow.length + bp.pipe.length + bp.zone.length + bp.st.length;
    return bp;
  }
  function library(open) {
    const air = open ? [] : ['oxygen'];
    return {
      home:     Object.assign(quarter('Housing quarter', [{ z: 1 }, { z: 1 }, { z: 1 }, { st: [...air, 'clinic', 'school', 'shelter'].slice(0, 4).concat(open ? ['rescue'] : []).slice(0, 4) }], !open), { key: 'home', blurb: 'Three blocks of homes, a clinic, a school and a shelter' + (open ? '.' : ', an oxygen plant and a dome over it all.') }),
      trade:    Object.assign(quarter('Shops and labs quarter', [{ z: 5 }, { z: 5 }, { z: 4 }, { st: [...air, 'rescue', 'school', 'shelter'].slice(0, 4).concat(open ? ['clinic'] : []).slice(0, 4) }], !open), { key: 'trade', blurb: 'Two blocks of shops, one of labs, rescue, a school and a shelter' + (open ? '.' : ', an oxygen plant and a dome.') }),
      farm:     Object.assign(quarter('Farm quarter', [{ z: 2 }, { z: 2 }, { z: 2 }, { z: 2 }], false), { key: 'farm', blurb: 'Four blocks of glasshouses and growing racks. No dome needed.' }),
      industry: Object.assign(quarter('Industry quarter', [{ z: 3 }, { z: 3 }, { z: 3 }, { z: 3 }], false), { key: 'industry', blurb: 'Four blocks of foundries and plants. Jobs and Industry; the smoke hurts homes beside it.' }),
      water:    Object.assign(quarter('Water works', [{ st: ['water', 'water', 'water', 'water'] }], false), { key: 'water', blurb: 'Four water plants on the street grid, joined to the pipes. The cheap fix when the water runs short and the power is fine.' }),
      mini:     Object.assign(quarter('Starter power and water', [{ big: 'reactor' }, { st: ['water', 'water'] }], false), { key: 'mini', blurb: 'One reactor and two water plants: the smallest fix for a young town short of water.' }),
      power:    Object.assign(quarter('Power and water pack', [{ big: 'reactor' }, { big: 'reactor' }, { st: ['water', 'water', ...(open ? ['shelter'] : ['oxygen']), 'rescue'] }, { big: 'reactor' }], false), { key: 'power', blurb: 'Three reactors (135 MW), two water plants, ' + (open ? 'a shelter' : 'an oxygen plant') + ' and a rescue station.' }),
    };
  }
  const LIB_KEYS = ['home', 'farm', 'industry', 'trade', 'water', 'power'];

  /* ---------- the wizard: what this town needs next, and where it goes ---------- */
  const EST = { home: { pw: 22, wt: 45, ar: 40 }, trade: { pw: 28, wt: 20, ar: 20 }, farm: { pw: 18, wt: 60, ar: 0 }, industry: { pw: 45, wt: 22, ar: 0 }, power: { pw: -135, wt: -440 * 0.5, ar: -300 }, water: { pw: 24, wt: -440, ar: 0 }, mini: { pw: -33, wt: -146, ar: 0 } };   // TUNING: rough demand of a quarter at mid level (MW, water units, air units); a pack gives power, half its water (a town with no lake gets a third) and air
  function needs(W) {
    const t = W.tiles || [0, 0, 0, 0, 0, 0], b = W.built || [0, 0, 0, 0, 0, 0], pop = Math.max(W.pop, 1500), list = [], why = {};
    const add = (k, w) => { if (!list.includes(k)) { list.push(k); why[k] = w; } };
    if (W.food < pop * 1.25 || t[2] < 16) add('farm', 'food is short or about to be');
    if (t[1] < 24) add('home', 'there is almost no housing zoned'); else if (b[1] >= 0.6 * t[1] || W.pop > W.beds * 0.8) add('home', 'the homes are filling up');
    if (t[3] < 32) add('industry', 'there is almost no industry'); else if (W.stats && W.stats.unemployment > 0.15) add('industry', `${Math.round(W.stats.unemployment * 100)}% have no job`);
    if (pop > 3000 && t[5] + t[4] < 24) add('trade', 'no shops or labs yet');
    return { list, why };
  }
  function planTown(W, o) {
    o = o || {}; const open = !!W.env.open, lib = library(open), nd = needs(W), kinds = nd.list.slice(0, 4);
    const plan = { steps: [], cost: 0, notes: [], ok: false, tiles: [], why: nd.why };
    const taken = new Set(), domesPlanned = [];
    let pwHead = W.power.sup - W.power.dem, wtHead = W.waterN.sup - W.waterN.dem, arHead = W.airN.sup - W.airN.dem;
    const wantPower = (ks) => { let pw = pwHead, wt = wtHead, ar = arHead; for (const k of ks) { pw -= EST[k].pw; wt -= EST[k].wt; ar -= EST[k].ar; } return pw < 12 || wt < 8 || (!open && ar < 8); };
    if (!kinds.length) kinds.push('home');
    const order = kinds.slice(); if (wantPower(order.filter((k) => k !== 'power'))) { order.push('power'); nd.why.power = pwHead < 40 ? 'power is nearly used up' : 'water and air are nearly used up'; }
    /* ROUND 12 (playtest, a new game): at year 0 the water is at 63% and the plan spent 92% of the funds on homes and industry, leaving the power and water pack out for lack of money. A town that is ALREADY short of power, water or air gets the pack FIRST, and the pack is never the step that is dropped. */
    const shortNow = (W.waterN.dem > 0 && W.waterN.ratio < 0.97) || (W.power.dem > 0 && W.power.ratio < 0.97) || (!open && W.airN.dem > 0 && W.airN.ratio < 0.97);
    const waterOnly = W.waterN.dem > 0 && W.waterN.ratio < 0.97 && W.power.ratio >= 0.97 && (open || W.airN.ratio >= 0.97) && pwHead >= 30;
    if (shortNow) { const first = waterOnly ? 'water' : 'power', i = order.indexOf('power'); if (i >= 0) order.splice(i, 1); order.unshift(first); if (first === 'water') nd.why.water = `water is only ${Math.round(W.waterN.ratio * 100)}% of demand`; if (first === 'power') nd.why.power = W.waterN.ratio < 0.97 ? `water is only ${Math.round(W.waterN.ratio * 100)}% of demand` : W.power.ratio < 0.97 ? `power is only ${Math.round(W.power.ratio * 100)}% of demand` : 'air is short'; }
    if (o.only) { order.length = 0; order.push(o.only); nd.why[o.only] = o.only === 'water' ? `water is ${Math.round(W.waterN.ratio * 100)}% of demand` : o.only === 'power' ? `power is ${Math.round(W.power.ratio * 100)}% of demand` : ''; }   // ROUND 14: 'Fix water' / 'Fix power' on the Next strip: this one quarter only, nothing else
    if (o.mini) { const i = order.indexOf('power'); if (i >= 0) order[i] = 'mini'; if (order.includes('water')) order.splice(order.indexOf('water'), 1); }
    const used = [];
    const net = new Uint8Array(NT); let anyNet = false;                                   // tiles that carry road, power line and pipe together: the network a new quarter can join
    for (let t = 0; t < NT; t++) if (W.road[t] && W.pow[t] && W.pipe[t]) { net[t] = 1; anyNet = true; }
    const joins = (bp, ox, oy) => { if (!anyNet) return true; for (const [dx, dy] of bp.road) { const x = ox + dx, y = oy + dy; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inb(x + i, y + j) && net[ix(x + i, y + j)]) return true; } return false; };
    for (const k of order) {
      const bp = lib[k], cand = [];
      for (let oy = GRID_BASE; oy + 10 < N - 1; oy += 5) for (let ox = GRID_BASE; ox + 10 < N - 1; ox += 5) {
        const cx = ox + 5, cy = oy + 5, d = Math.hypot(cx - CENTRE, cy - CENTRE);
        let sc = d;
        if (k === 'industry') sc = Math.abs(d - 17) + (d < 11 ? 30 : 0);          // TUNING: industry sits about 17 tiles out: close enough to be served, far enough that smoke stays off the homes
        if (k === 'farm') sc = d * 0.9 + 3;
        if (k === 'power' || k === 'water' || k === 'mini') { let sh = 0; for (const [type, dx, dy] of bp.st) if (type === 'water') sh += W.shore[ix(ox + dx, oy + dy)] || 0; sc = d - Math.min(14, sh * 4); }
        cand.push([sc, ox, oy]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      let pick = null;
      for (const [sc, ox, oy] of cand) {
        const q = quote(W, bp, ox, oy);
        if (q.blocked.length > (k === 'farm' || k === 'industry' ? 4 : 0)) continue;
        if (bp.zone.length && q.n.zone < 0.7 * bp.zone.length) continue;
        if (!bp.zone.length && q.n.st < bp.st.length) continue;
        if (!joins(bp, ox, oy)) continue;                                                // every quarter must touch streets, power and pipes that already work (or a quarter of this plan)
        let clash = false;
        for (const tl of q.structs) if (tl) { const cells = tl[0] === 'dome' ? [] : Sx.footprint(tl[0], tl[1], tl[2]); for (const [fx, fy] of cells) if (taken.has(ix(fx, fy))) clash = true; }
        for (const [dx, dy, z] of bp.zone) if (taken.has(ix(ox + dx, oy + dy))) clash = true;
        for (const [x, y] of q.domes) for (const [px, py] of domesPlanned) if (Math.hypot(px - x, py - y) < 13.5) clash = true;
        if (q.domes.length === 0 && bp.st.some((s) => s[0] === 'dome')) continue;     // the dome would be refused: another place
        if (clash) continue;
        pick = { k, ox, oy, q, bp }; break;
      }
      if (!pick) { plan.notes.push(`No free ground for a ${bp.name.toLowerCase()} that joins the streets: clear space or found a new town.`); continue; }
      for (const [dx, dy, z] of pick.bp.zone) taken.add(ix(pick.ox + dx, pick.oy + dy));
      for (const tl of pick.q.structs) if (tl && tl[0] !== 'dome') for (const [fx, fy] of Sx.footprint(tl[0], tl[1], tl[2])) taken.add(ix(fx, fy));
      for (const d of pick.q.domes) domesPlanned.push(d);
      used.push(k);
      for (const [dx, dy] of pick.bp.road) net[ix(pick.ox + dx, pick.oy + dy)] = 1;
      plan.steps.push({ k, name: bp.name, ox: pick.ox, oy: pick.oy, cost: pick.q.cost, why: nd.why[k] || '' });
      plan.cost += pick.q.cost; for (const t of pick.q.tiles) plan.tiles.push(t);
    }
    if (plan.cost > W.bank.funds) {                                                         // drop the last steps until the treasury covers it (power stays last: it is cheap to add next time)
      while (plan.steps.length > 1 && plan.cost > W.bank.funds) { const s = plan.steps.pop(); plan.cost -= s.cost; plan.notes.push(`${s.name} left out: not enough funds yet.`); }
      plan.tiles = []; for (const s of plan.steps) { const q = quote(W, lib[s.k], s.ox, s.oy); for (const t of q.tiles) plan.tiles.push(t); }
    }
    if (!o.mini && (shortNow || o.only === 'power') && plan.steps.length && plan.steps[0].k === 'power' && plan.steps[0].cost > W.bank.funds) return planTown(W, Object.assign({}, o, { mini: true }));   // the full pack is out of reach: the smallest fix first
    plan.ok = plan.steps.length > 0 && plan.cost <= W.bank.funds;
    if (plan.steps.length && plan.cost > W.bank.funds) plan.notes.push(`Needs ${Math.ceil(plan.cost).toLocaleString('en-US')} cr, the treasury has ${Math.floor(W.bank.funds).toLocaleString('en-US')} cr.`);
    return plan;
  }
  function applyPlan(W, plan) {
    const lib = library(!!W.env.open); let cost = 0, n = 0;
    for (const s of plan.steps) { const r = apply(W, lib[s.k], s.ox, s.oy); if (r.ok) { cost += r.cost; n++; } }
    return { ok: n > 0, cost, n };
  }

  /* ---------- the dome that closes the gap: the place where a new dome covers the most zoned ground that has no glass ---------- */
  function domeGap(W) {
    if (W.env.open) return null;
    const R = STRUCT.dome.r; let best = null;
    const need = new Uint8Array(NT); let any = 0;
    for (let t = 0; t < NT; t++) if (W.zone[t] && !W.dome[t] && (W.zone[t] === 1 || W.zone[t] === 4 || W.zone[t] === 5)) { need[t] = 1; any++; }
    if (any < 8) return null;
    for (let y = 6; y < N - 6; y++) for (let x = 6; x < N - 6; x++) {
      let n = 0; for (let yy = y - R; yy <= y + R; yy++) for (let xx = x - R; xx <= x + R; xx++) if (inb(xx, yy) && need[ix(xx, yy)] && Math.hypot(xx + 0.5 - x, yy + 0.5 - y) <= R) n++;
      if (n < 8 || (best && n <= best.covers)) continue;
      if (!Sx.canPlaceAt(W, 'dome', x, y).ok) continue;
      best = { x, y, covers: n };
    }
    if (!best) return null;
    best.cost = Sx.structCost(W, 'dome'); best.tiles = [];
    for (let yy = best.y - R; yy <= best.y + R; yy++) for (let xx = best.x - R; xx <= best.x + R; xx++) if (inb(xx, yy) && Math.hypot(xx + 0.5 - best.x, yy + 0.5 - best.y) <= R) best.tiles.push([xx, yy, 1]);
    let pw = false, pp = false; for (const t of best.tiles) { const u = ix(t[0], t[1]); if (W.pow[u] || W.stc[u]) pw = true; if (W.pipe[u]) pp = true; }
    best.warn = !pp ? 'no pipe inside it yet' : !pw ? 'no power line inside it yet' : '';
    return best;
  }

  const API = { capture, turned, rot90, origin, quote, apply, describe, whyText, begin, end, undo, library, LIB_KEYS, needs, planTown, applyPlan, domeGap, MAXSIDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Plans = API;
})(typeof window !== 'undefined' ? window : globalThis);
