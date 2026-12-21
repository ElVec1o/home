/*
 * PROXIMA III: Landfall, BUILD CHECK (no DOM, no pictures, never changes a settlement).
 *
 * Answers one question for the interface: "can this tool do something useful on this tile, and if not, why not?"
 * It only READS the settlement W and repeats the rules of settle.js in words (road within 2 tiles of a zone, a power line right beside it,
 * a pipe within 2 tiles, a live dome where the air is not open, 2 tiles reach for plants, and so on). It also says what to do next.
 * A rule change in settle.js means a change here; test_buildcheck.js checks the two agree.
 * State codes for the picture: 1 ok (green), 0 blocked (red, hatched), 2 works but idle until fixed (amber), 3 already there (grey).
 * Constants are labelled MODEL (copied from settle.js), TUNING or SOURCE.
 */
(function (root) {
  'use strict';
  const Sx = typeof module !== 'undefined' && module.exports ? require('./settle.js') : root.Settle;
  const { N, NT, ZS, STRUCT, COST, inb, ix } = Sx;
  const REACH_STRUCT = 2;                 // MODEL: a plant or service reaches a power line or a pipe this many tiles away (settle.js recompute: R = 2)
  const REACH_ROAD = 2;                   // MODEL: a zone needs a road within this many tiles (rnear)
  const WATER_NEAR = 6.5;                 // MODEL: a water plant runs at full output within this many tiles of water or ice (waterSource0)
  const ZNAME = ['', 'housing', 'farms', 'industry', 'research', 'commerce'];
  const cr = (n) => Math.round(n).toLocaleString('en-US') + ' cr';

  const near = (arr, x0, y0, x1, y1, r) => { for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y1 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x1 + r); x++) if (arr[y * N + x]) return true; return false; };

  /* ---------- one tile, per tool ---------- */
  function lineTile(W, kind, x, y) {
    if (!inb(x, y)) return { s: 0, why: 'outside the settlement area' };
    const t = ix(x, y);
    if (W.wet[t]) return { s: 0, why: 'water or ice' };
    if (W.slope[t] >= 1.1 && kind === 'road') return { s: 0, why: 'too steep for a road' };
    if (W.stc[t] !== 0 && W.st[W.stc[t] - 1].type !== 'dome') return { s: 0, why: 'a ' + STRUCT[W.st[W.stc[t] - 1].type].name.toLowerCase() + ' stands here' };
    if (W.zb[t] !== 0) return { s: 0, why: 'a building stands here: bulldoze it first' };
    if (W[kind][t]) return { s: 3, why: 'already there' };
    return { s: 1, why: '' };
  }
  function zoneTile(W, z, x, y) {
    if (!inb(x, y)) return { s: 0, why: 'outside the settlement area' };
    const t = ix(x, y);
    if (W.wet[t]) return { s: 0, why: 'water or ice: nothing can be zoned' };
    if (W.slope[t] >= 1.1) return { s: 0, why: 'too steep' };
    if (W.road[t]) return { s: 0, why: 'a road is here: zones go beside it' };
    if (W.stc[t] !== 0) return { s: 0, why: 'a ' + STRUCT[W.st[W.stc[t] - 1].type].name.toLowerCase() + ' stands here' };
    if (W.zb[t] && W.zone[t] !== z) return { s: 0, why: 'a ' + ZNAME[W.zone[t]] + ' building stands here: bulldoze it first' };
    if (W.zone[t] === z) return { s: 3, why: 'already zoned for ' + ZNAME[z] };
    const f = W.svc[t], needsAir = z === 1 || z === 4 || z === 5;
    if (!(f & 1)) return { s: 2, why: 'needs a road within ' + REACH_ROAD + ' tiles' };
    if (needsAir && !(f & 8)) return { s: 2, why: 'outside the dome: needs air' };
    if (!(f & 2)) {
      let near = false; for (let yy = Math.max(0, y - 2); yy <= Math.min(N - 1, y + 2) && !near; yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(N - 1, x + 2); xx++) if (W.pow[yy * N + xx]) { near = true; break; }
      return { s: 2, why: near ? 'gets power once the buildings beside the road stand' : 'needs a power line right beside it' };      // playtest r3: the inside of a block said "needs a power line" with a line two tiles away
    }
    if (!(f & 4)) return { s: 2, why: 'needs a pipe within ' + REACH_ROAD + ' tiles' };
    return { s: 1, why: '' };
  }
  // ground only (terrain and what stands there): the cheap map painted around the pointer while a structure tool is held
  function groundTile(W, x, y) {
    if (!inb(x, y)) return { s: 0, why: 'outside the settlement area' };
    const t = ix(x, y);
    if (W.wet[t]) return { s: 0, why: 'water or ice' };
    if (W.slope[t] >= 1.1) return { s: 0, why: 'too steep' };
    if (W.stc[t] !== 0 && W.st[W.stc[t] - 1].type !== 'dome') return { s: 0, why: 'a ' + STRUCT[W.st[W.stc[t] - 1].type].name.toLowerCase() + ' stands here' };
    if (W.zb[t]) return { s: 0, why: 'a building stands here' };
    return { s: 1, why: '' };
  }

  /* ---------- a whole structure at an origin: blockers (red), things it would remove or lack (amber) ---------- */
  function structCheck(W, type, ox, oy) {
    const B = STRUCT[type], cost = Sx.structCost(W, type), funds = W.bank.funds, out = { ok: true, why: '', warns: [], tiles: [], cost };
    if (type === 'dome') {
      if (!inb(ox, oy)) return { ok: false, why: 'outside the settlement area', warns: [], tiles: [], cost };
      for (const d of W.domes) if (!d.gone && Math.hypot(d.x - ox, d.y - oy) < d.r + B.r - 3) { out.ok = false; out.why = 'too close to the dome at ' + Math.round(d.x) + ', ' + Math.round(d.y) + ': keep ' + Math.ceil(d.r + B.r - 3) + ' tiles apart (this is ' + Math.round(Math.hypot(d.x - ox, d.y - oy)) + ')'; return out; }
      if (!Sx.buildable(W, ox, oy)) { out.ok = false; out.why = 'the centre is water, ice or too steep'; return out; }
      if (funds < cost) { out.ok = false; out.why = 'not enough funds: needs ' + cr(cost) + ', you have ' + cr(funds); return out; }
      // power and pipes anywhere inside the glass, and somebody making air
      let pw = false, pp = false;
      for (let y = Math.max(0, Math.floor(oy - B.r)); y <= Math.min(N - 1, Math.ceil(oy + B.r)); y++) for (let x = Math.max(0, Math.floor(ox - B.r)); x <= Math.min(N - 1, Math.ceil(ox + B.r)); x++) { if (Math.hypot(x + 0.5 - ox, y + 0.5 - oy) > B.r) continue; const t = y * N + x; if (W.pow[t] || W.stc[t]) pw = true; if (W.pipe[t]) pp = true; }
      if (!pw) out.warns.push('no power line inside: the dome stays dark');
      if (!pp) out.warns.push('no pipe inside: it gets no air');
      else if (!W.st.some((s) => !s.gone && s.type === 'oxygen')) out.warns.push('no oxygen plant yet: it needs one on the same pipes');
      return out;
    }
    const cells = Sx.footprint(type, ox, oy);
    let wet = 0, steep = 0, occ = 0, built = 0, off = 0;
    for (const [fx, fy] of cells) {
      if (!inb(fx, fy)) { off++; out.tiles.push([fx, fy, 0]); continue; }
      const g = groundTile(W, fx, fy); out.tiles.push([fx, fy, g.s]);
      if (g.s === 0) { const t = ix(fx, fy); if (W.wet[t]) wet++; else if (W.slope[t] >= 1.1) steep++; else if (W.zb[t]) built++; else occ++; }
    }
    if (off) { out.ok = false; out.why = 'outside the settlement area'; }
    else if (wet || steep || occ || built) { out.ok = false; out.why = [wet ? 'water or ice' : '', steep ? 'too steep' : '', occ ? 'something already stands here' : '', built ? 'a building stands here: bulldoze it first' : ''].filter(Boolean).join(', '); }
    else if (funds < cost) { out.ok = false; out.why = 'not enough funds: needs ' + cr(cost) + ', you have ' + cr(funds); for (const q of out.tiles) q[2] = 0; }
    if (!out.ok) return out;
    // placeable: say what it would wipe and what it lacks
    let road = 0, line = 0, pipe = 0, zone = 0; for (const [fx, fy] of cells) { const t = ix(fx, fy); if (W.road[t]) road++; if (W.pow[t]) line++; if (W.pipe[t]) pipe++; if (W.zone[t]) zone++; }
    if (road || line || pipe) {                       // round 11: a structure no longer replaces roads, lines or pipes under it (a rescue station cut a dome's air); it refuses and says which
      out.ok = false; out.why = 'a ' + [road ? road + ' road' : '', line ? line + ' power line' : '', pipe ? pipe + ' pipe' : ''].filter(Boolean).join(', ') + ' tile' + (road + line + pipe === 1 ? '' : 's') + ' would be cut: clear ' + (road + line + pipe === 1 ? 'it' : 'them') + ' first or build beside ' + (road + line + pipe === 1 ? 'it' : 'them');
      for (const q of out.tiles) { const t = ix(q[0], q[1]); if (W.road[t] || W.pow[t] || W.pipe[t]) q[2] = 0; }
      return out;
    }
    if (zone) out.warns.push('it replaces ' + zone + ' zoned tiles under it');
    const x1 = ox + B.w - 1, y1 = oy + B.h - 1;
    const powerNeed = B.power !== 0, pipeNeed = !!(B.waterOut || B.airOut);
    if (powerNeed && !near(W.pow, ox, oy, x1, y1, REACH_STRUCT) && !nearStruct(W, ox, oy, x1, y1)) out.warns.push(B.power > 0 ? 'no power line within ' + REACH_STRUCT + ' tiles: it cannot feed the town' : 'no power line within ' + REACH_STRUCT + ' tiles: it will not run');
    if (pipeNeed && !near(W.pipe, ox, oy, x1, y1, REACH_STRUCT)) out.warns.push('no pipe within ' + REACH_STRUCT + ' tiles: its ' + (B.waterOut ? 'water' : 'air') + ' goes nowhere');
    if (B.waterOut && !nearWet(W, ox + B.w / 2, oy + B.h / 2)) out.warns.push('no lake or ice within ' + Math.floor(WATER_NEAR) + ' tiles: it runs at 30%');
    return out;
  }
  function nearStruct(W, x0, y0, x1, y1, r) { r = r || REACH_STRUCT; for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y1 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x1 + r); x++) { const t = y * N + x; if (W.stc[t] && W.st[W.stc[t] - 1] && W.st[W.stc[t] - 1].type !== 'dome') return true; } return false; }
  function nearWet(W, cx, cy) { for (let y = Math.floor(cy - 7); y <= cy + 7; y++) for (let x = Math.floor(cx - 7); x <= cx + 7; x++) if (inb(x, y) && W.wet[y * N + x] && Math.hypot(x - cx, y - cy) < WATER_NEAR) return true; return false; }

  /* the ring drawn around the footprint: what it covers, in tiles from the middle, and a word for it */
  function reach(type) {
    const B = STRUCT[type]; if (!B) return null;
    if (type === 'dome') return { r: B.r, label: 'the glass covers this circle (radius ' + B.r + ')' };
    if (B.radius) return { r: B.radius, label: B.name.toLowerCase() + ' cover reaches ' + B.radius + ' tiles' };
    if (B.shelter) return { r: 0, label: '' };
    return { r: Math.max(B.w, B.h) / 2 + REACH_STRUCT, label: 'lines and pipes within ' + REACH_STRUCT + ' tiles connect' };
  }

  /* ---------- plain words for a tool: what it does, what it needs, what it costs, what it makes ---------- */
  function info(W, it) {
    const o = { name: it.name, cost: '', does: '', needs: '', makes: '' };
    if (it.k === 'line') {
      const c = COST[it.line === 'pow' ? 'power' : it.line]; o.cost = c + ' cr per tile';
      if (it.line === 'road') { o.does = 'A straight street. Builders only reach zones that have a road within ' + REACH_ROAD + ' tiles.'; o.needs = 'Dry, gentle ground. Drag from the end of an existing road so it joins.'; o.makes = 'Access for zones. Power lines and pipes are laid along roads.'; }
      else if (it.line === 'pow') { o.does = 'Carries electricity from reactors and solar fields.'; o.needs = 'A reactor or solar field joined to it. Anything right beside a line has power; plants reach 2 tiles.'; o.makes = 'Power for the tiles beside it.'; }
      else { o.does = 'Carries water from water plants and air from oxygen plants.'; o.needs = 'A water plant or oxygen plant within 2 tiles of it.'; o.makes = 'Water and air for every zone within 2 tiles.'; }
    } else if (it.k === 'zone') {
      const z = it.z, open = W && W.env.open, air = z === 1 || z === 4 || z === 5;
      o.cost = '1 cr per tile';
      o.does = { 1: 'Homes for your people.', 2: 'Glasshouses and growing racks.', 3: 'Foundries and plants. Smoke hurts nearby homes.', 4: 'Labs. Knowledge and survey results.', 5: 'Shops and offices.' }[z];
      o.needs = 'A road within ' + REACH_ROAD + ' tiles, a power line right beside it, a pipe within ' + REACH_ROAD + ' tiles' + (air && !open ? ', and a live dome overhead (the air outside is not breathable).' : '.');
      const S = ZS[z], mk = { 1: 'beds', 2: 'food', 3: 'ind', 4: 'know', 5: 'shop' }[z], v = S[mk];
      o.makes = { 1: v[0] + ' to ' + v[2] + ' beds per tile', 2: v[0] + ' to ' + v[2] + ' food and ' + S.jobs[0] + ' to ' + S.jobs[2] + ' jobs per tile', 3: 'Industry points and ' + S.jobs[0] + ' to ' + S.jobs[2] + ' jobs per tile', 4: 'Knowledge and ' + S.jobs[0] + ' to ' + S.jobs[2] + ' jobs per tile', 5: S.jobs[0] + ' to ' + S.jobs[2] + ' jobs and taxes per tile' }[z] + '. Taller with good land value.';
    } else if (it.k === 'struct') {
      const B = STRUCT[it.t]; o.cost = cr(W ? Sx.structCost(W, it.t) : B.cost) + ' and ' + B.upkeep + ' cr per month'; o.does = B.blurb;
      const need = [];
      if (B.power < 0) need.push('power ' + (-B.power) + ' MW'); if (B.power !== 0) need.push('a power line within ' + REACH_STRUCT + ' tiles'); if (B.waterOut || B.airOut) need.push('a pipe within ' + REACH_STRUCT + ' tiles');
      if (it.t === 'dome') need.push('power, pipes and an oxygen plant on the same pipes');
      o.needs = need.length ? need.join(', ') + '.' : 'Open, flat ground.';
      const mk = []; if (B.power > 0) mk.push(B.power + ' MW of power'); if (B.waterOut) mk.push(B.waterOut + ' water'); if (B.airOut) mk.push(B.airOut + ' air'); if (B.cover) mk.push((B.cover === 'health' ? 'health' : B.cover === 'edu' ? 'education' : 'rescue') + ' cover to ' + B.radius + ' tiles'); if (B.shelter) mk.push('shelter for ' + B.shelter.toLocaleString('en-US') + ' people in a flare'); if (type_dome(it.t)) mk.push('a sealed bubble of radius ' + B.r); if (B.jobs) mk.push(B.jobs + ' jobs');
      o.makes = mk.join(', ') + '.';
    } else if (it.k === 'dozer') { o.cost = 'free, 30% of a building returns'; o.does = 'Clears roads, lines, pipes, zones and buildings.'; o.needs = 'Drag a block. The landing craft cannot be cleared.'; o.makes = 'Empty ground.'; }
    else { o.cost = 'free'; o.does = 'Click a tile to read it: power, water, land value, smoke, unrest.'; o.needs = 'Nothing.'; o.makes = 'Repair buttons for broken buildings and domes.'; }
    return o;
  }
  const type_dome = (t) => t === 'dome';

  /* ---------- what to do next, from the real state of the town ---------- */
  // returns { text, at: {x, y} | null, tool: tool id | null, sev: 0 to 3, key }
  function next(W, o) {
    o = o || {};
    const find = (fn) => { for (let t = 0; t < NT; t++) if (fn(t)) return { x: t % N, y: (t / N) | 0 }; return null; };
    const out = (text, at, tool, sev, key, extra) => Object.assign({ text, at: at || null, tool: tool || null, sev, key }, extra || {});   // ROUND 14: extra = { short: the one-line imperative for the Next strip, fix: 'water' | 'power' (the town planner can place it in one click) }
    const open = W.env.open, lander = W.st.find((q) => q.type === 'lander' && !q.gone), hub = lander ? { x: Math.floor(lander.cx), y: Math.floor(lander.cy) } : { x: 48, y: 48 };
    for (const d of W.domes) if (d.breach) return out('A dome is breached. Click the repair crew on it (80 cr).', { x: Math.floor(d.x), y: Math.floor(d.y) }, 'look', 3, 'breach', { short: 'Repair the breached dome (80 cr).' });
    for (const s of W.st) if (!s.gone && s.off > 0) return out(STRUCT[s.type].name + ' is down. Pay 80 cr for a crew, or add power elsewhere.', { x: Math.floor(s.cx), y: Math.floor(s.cy) }, 'look', 3, 'down', { short: STRUCT[s.type].name + ' is down: repair it (80 cr).' });
    if (!W.st.some((s) => !s.gone && s.type === 'water')) return out('No water plant. Place one (best beside a lake or ice) and pipe it.', hub, 'water', 3, 'nowater', { short: 'No water plant: build one.', fix: 'water' });
    if (W.power.dem > 0 && W.power.ratio < 0.95) return out('Power is ' + Math.round(W.power.ratio * 100) + '% of demand. Place a reactor or solar field and join it with a power line.', find((t) => W.zb[t] && W.pwr[t] < 90) || hub, 'reactor', W.power.ratio < 0.6 ? 3 : 2, 'power', { short: 'Power short (' + Math.round(W.power.ratio * 100) + '%): add power.', fix: 'power' });
    if (W.waterN.dem > 0 && W.waterN.ratio < 0.95) return out('Water is ' + Math.round(W.waterN.ratio * 100) + '% of demand. ' + (Sx.noLake(W) ? 'No lake or ice is near, so each water plant makes a third: build several (260 cr each), joined by pipes.' : 'Place another water plant beside the lake or ice and join it with a pipe.'), hub, 'water', W.waterN.ratio < 0.6 ? 3 : 2, 'waterlow', { short: 'Water short (' + Math.round(W.waterN.ratio * 100) + '%): add water plants.', fix: 'water' });   // playtest: a town at 63% water said nothing
    const zonedIdle = (fn) => find((t) => W.zone[t] && !W.zb[t] && !W.road[t] && fn(t, W.svc[t]));
    const noRoad = zonedIdle((t, f) => !(f & 1)); if (noRoad) return out('Some zoned land has no road within ' + REACH_ROAD + ' tiles. Lay a road beside it.', noRoad, 'road', 2, 'noroad');
    const outside = !open && zonedIdle((t, f) => (W.zone[t] === 1 || W.zone[t] === 4 || W.zone[t] === 5) && !(f & 8)); if (outside) { let nOut = 0; for (let t = 0; t < NT; t++) if (W.zone[t] && !W.zb[t] && !W.road[t] && (W.zone[t] === 1 || W.zone[t] === 4 || W.zone[t] === 5) && !(W.svc[t] & 8)) nOut++; return out('Homes, labs or shops are zoned outside the dome: no air there. Place a pressure dome over them' + (nOut < 30 ? ' (only ' + nOut + ' tiles: or bulldoze them).' : '.'), outside, 'dome', nOut < 30 ? 1 : 2, 'nodome'); }   // playtest r3: ten stray corner tiles outranked a full town
    const lineNear2 = (t) => { const x = t % N, y = (t / N) | 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(N - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(N - 1, x + 2); xx++) if (W.pow[yy * N + xx]) return true; return false; };   // playtest r3: the inner tiles of a block wait for the outer ones (power spreads from a built tile), so only land with no line within 2 tiles is a real fault
    const noPow = zonedIdle((t, f) => !(f & 2) && !lineNear2(t)); if (noPow) return out('Zoned land has no power line beside it. Lay a power line along its road.', noPow, 'pow', 2, 'nopow');
    const noPipe = zonedIdle((t, f) => !(f & 4)); if (noPipe) return out('Zoned land has no pipe within 2 tiles. Lay a pipe along its road.', noPipe, 'pipe', 2, 'nopipe');
    const dry = find((t) => W.zb[t] && W.zone[t] !== 1 && W.wtr[t] < 60); if (dry) return out('Buildings here are dry. Lay a pipe from a water plant.', dry, 'pipe', 2, 'dry');
    if (!open && W.domes.length && W.airN.dem > 0 && W.airN.ratio < 0.9) return out('The domes are short of air. Place an oxygen plant and join it to the pipes.', hub, 'oxygen', 3, 'air');
    if (W.foodRatio < 0.95) return out('Farms make ' + Math.round(W.foodRatio * 100) + '% of the food needed. Zone farms beside a road with power and water.', o.spot || null, 'z2', 3, 'food', { short: 'Food short (' + Math.round(W.foodRatio * 100) + '%): zone farms.', fix: 'farm' });
    if (W.beds > 0 && W.pop > W.beds * 0.88) return out('Beds are ' + Math.round(W.pop / W.beds * 100) + '% full. Zone more housing' + (open ? '.' : ' under a dome.'), o.spot || null, 'z1', 2, 'beds', { short: 'Beds ' + Math.round(W.pop / W.beds * 100) + '% full: add housing.', fix: 'home' });
    if (W.stats.unemployment > 0.25) return out(Sx.jobsLine(W), Sx.jobsWait(W) >= 8 ? null : (o.spot || null), Sx.jobsWait(W) >= 8 ? null : 'z5', 2, 'jobs');
    if (W.bank.funds < 150) return out('The treasury is low. Raise taxes in the Budget panel or wait for income.', null, null, 2, 'cash');
    return out('Running well. Grow it: more homes, farms and services, then Planet, Found a settlement.', null, null, 0, 'ok');
  }

  const API = { lineTile, zoneTile, groundTile, structCheck, reach, info, next, REACH_STRUCT, REACH_ROAD };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BuildCheck = API;
})(typeof window !== 'undefined' ? window : globalThis);
