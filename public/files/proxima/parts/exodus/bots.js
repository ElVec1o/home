/* PROXIMA I: EXODUS. Players made of code. They use exactly the actions the interface uses (rules.js), so a bot is also a proof
   that the game can be played, and the same logic drives the "Auto" button for a unit. Styles: idle, sensible, reckless, stayer. */
(function (root) {
  'use strict';
  const R = root.ExodusRules || require('./rules.js'), D = root.ExodusData || require('./data.js'), W = root.ExodusWorld || require('./world.js');
  const A = {};
  const PRIORITY = {
    sensible: ['reactor', 'dust', 'spin', 'assembly', 'launch', 'chem', 'alloy', 'composite', 'hydro', 'loop', 'robot', 'rv', 'transit', 'crisis', 'gene', 'bunker', 'ntr', 'rad', 'pulse', 'mag', 'ao', 'embryo', 'govern', 'moon', 'he3', 'nozzle', 'fusion', 'ai', 'coron', 'select', 'repair', 'algae', 'spectro'],
    reckless: ['chem', 'launch', 'alloy', 'assembly', 'chem', 'reactor'],
    stayer: ['bunker', 'crisis', 'rv', 'transit', 'alloy', 'chem', 'launch', 'weather', 'ao', 'deflect', 'coron', 'robot', 'reactor', 'hydro', 'govern', 'moon', 'spectro']
  };
  const LEVEL_GOAL = { sensible: 3, reckless: 2, stayer: 3 };

  function unitsOf(S, t) { return S.units.filter((u) => u.type === t); }
  function ownLand(S) { const out = []; for (let h = 0; h < W.N; h++) if (W.isLand(h) && R.coalitionHex(S, h) && !S.imps[h] && W.cityAt[h] < 0 && W.terrain[h] !== W.T.ICE) out.push(h); return out; }
  function claimed(S, me) { const c = new Set(); for (const u of S.units) { if (u === me) continue; if (u.build != null) c.add(u.build); if (u.goal != null && u.type === 'engineer') c.add(u.goal); } return c; }
  function count(S, type, kind) { let n = 0; for (const h in S.imps) { const m = S.imps[h]; if (m.type === type && (!kind || m.kind === kind)) n++; } return n; }

  /* --- research and the empire (cities, pads, design) --- */
  A.empire = function (S, style) {
    // research
    const pr = PRIORITY[style] || PRIORITY.sensible, goal = LEVEL_GOAL[style] || 3;
    for (const id of S.active.slice()) if (S.know[id].lvl >= goal || S.know[id].waiting) R.setResearch(S, id, false);
    for (const id of pr) { if (S.active.length >= 3) break; const k = S.know[id]; if (k.lvl < goal && !R.nodeBlockers(S, id).length && !(k.kp >= R.nodeCost(S, id) && k.use < R.USE_NEED[Math.min(3, k.lvl)])) R.setResearch(S, id, true); }
    // pads work on what the ship needs first
    const wanted = R.wanted(S);
    for (const h in S.imps) { const m = S.imps[h]; if (m.type !== 'pad' || !m.done) continue; let t = null; for (const id of wanted) { const st = R.modState(S, id); if ((st.stage === 'plan' || st.stage === 'lifting') && st.lifted < st.mass - 1e-6 && (id === 'yardcore' || S.ark.mods.yardcore)) { t = id; break; } } m.target = t; }
    // design: the best drive we can build, then everything the knowledge allows
    if (style !== 'stayer') {
      const wantDrive = ['fusion', 'pulse', 'sail'].find((d) => R.driveAvailable(S, d));
      if (wantDrive) R.setDrive(S, wantDrive);
      const need = style === 'reckless' ? ['hull', 'reactor', 'drive', 'shield', 'farms'] : ['hull', 'reactor', 'drive', 'shield', 'farms', 'spin', 'embryo', 'archive'];
      if (R.driveAvailable(S, S.ark.drive)) for (const id of need) if (!S.ark.want[id]) R.setWant(S, id, true);
      if (style === 'reckless') { /* tries to build with whatever it has */ }
    }
    // cities: envoys while blocs remain, engineers, convoys
    const free = S.blocs.filter((b) => b.status === 'free').length;
    const wantE = style === 'idle' ? 0 : Math.min(4, 1 + Math.ceil(free / 6)), wantG = style === 'idle' ? 0 : (style === 'stayer' ? 5 : 7), wantC = style === 'idle' ? 0 : Math.min(10, Math.max(2, Math.floor(count(S, 'mine') * 0.9)));
    const want = { envoy: wantE, engineer: wantG, convoy: wantC };
    const queued = { envoy: 0, engineer: 0, convoy: 0 };
    for (const cs of S.cities) for (const q of cs.queue) if (q.kind === 'unit') queued[q.id]++;
    const homes = W.CITIES.filter((c) => S.blocs[c.bloc].status === 'coalition').sort((a, b) => b.cls - a.cls);
    for (const t of ['engineer', 'envoy', 'convoy']) {
      if (S.units.filter((u) => u.type === t).length + queued[t] >= want[t]) continue;
      let c = homes.find((c) => S.cities[c.k].queue.length === 0) || homes[0]; if (!c) break;
      if (style === 'sensible' && t !== 'envoy') { const hub = R.planAnchor(S); const nc = hub != null ? R.nearCity(S, hub) : null; if (nc && S.cities[nc.k].queue.length < 3) c = nc; }     // v0.84: engineers and convoys start beside the ore, not across the world
      if (R.queueCity(S, c.k, t)) queued[t]++;
    }
    if (style !== 'idle') for (const c of homes.slice(0, 14)) { const cs = S.cities[c.k]; if (!cs.queue.length) for (const b of ['workshop', 'academy', 'clinic', 'granary']) { if (R.queueCity(S, c.k, b)) break; } }
    if (style !== 'idle') { for (const c of homes) { const q = S.cities[c.k].queue[0]; if (q && q.kind === 'unit' && S.ind > (style === 'sensible' ? 140 : 300) + (q.cost - q.prog) * 2) R.buyCity(S, c.k); } }
    // ROUND4 crises (Hard and Cruel): the sensible and stayer bots prepare unless the free answer already holds, as a careful player does
    if (style !== 'idle' && style !== 'reckless') for (const c of R.crisisInfo(S)) if (c.state === 'open' && (!c.met || c.left <= 1 || c.key === 'sabotage' || c.key === 'early')) R.crisisPrepare(S, c.key);
    // edicts
    if (style !== 'idle') { if (S.pc >= 9 && !(S.edicts.crash_kp > S.turn)) R.edict(S, 'crash_kp'); else if (S.pc >= 9 && !(S.edicts.crash_ind > S.turn)) R.edict(S, 'crash_ind'); if (S.d.stab < 35 && S.pc >= 5) R.edict(S, 'order'); }
  };

  /* --- one unit --- */
  A.unit = function (S, u, style) {
    if (u.build != null) return;
    if (u.type === 'envoy') return envoy(S, u, style);
    if (u.type === 'engineer') return engineer(S, u, style);
    return convoy(S, u, style);
  };
  function envoy(S, u, style) {
    if (u.path.length && u.mp <= 0) return;
    const c = R.canNegotiate(S, u.id);
    if (c.ok) {
      const r = R.startNegotiation(S, u.id);
      if (r.ok) { const ev = S.pending[0]; let best = 0; ev.options.forEach((o, i) => { const v = style === 'reckless' ? -o.diff : o.p + (o.ob || o.seats ? -0.02 : 0); if (v > (style === 'reckless' ? -ev.options[best].diff : ev.options[best].p)) best = i; }); R.answerNegotiation(S, best, S.pc >= 4 && ev.options[best].p < 0.6); }
      return;
    }
    // corporate yard: sabotage if it is racing ahead, otherwise join if the faction allows
    if (S.corp.hex === u.hex && (S.corp.status === 'seen' || S.corp.status === 'hidden')) { if (style === 'sensible' && S.fac.corporates >= 25 && S.turn > 60 && R.corpJoin(S, u.id)) return; if (S.corp.prog > 50) { R.corpSabotage(S, u.id); return; } }
    // choose the next bloc: nearest free one that is not on cooldown, preferring the friendlier
    let best = null, bs = -1e9;
    const lack = style === 'sensible' ? R.arkSteps(S).filter((x) => x.act === 'win').map((x) => x.res) : [];       // v0.84: win the blocs that hold an ore no coalition land has
    for (const sb of S.blocs) {
      if (sb.status !== 'free' || sb.cd > S.turn + 2) continue;
      const b = W.BLOCS[sb.i]; const d = W.dist(u.hex, b.capHex) - (lack.some((r) => W.blocHexes[sb.i].some((h) => W.res[h] === r)) ? 22 : 0);
      const taken = S.units.some((o) => o !== u && o.type === 'envoy' && o.goal === b.capHex);
      const sc = -d * 1.0 + sb.trust * 0.25 - (taken ? 40 : 0) + b.pop * 0.01;
      if (sc > bs) { bs = sc; best = b; }
    }
    if (best) { if (u.goal !== best.capHex || !u.path.length) R.orderMove(S, u.id, best.capHex); return; }
    // nothing to negotiate: go and sit at the corporate yard if it is racing
    if (S.corp.status === 'seen' && style !== 'reckless' && u.goal !== S.corp.hex) R.orderMove(S, u.id, S.corp.hex);
  }
  function oreWanted(S) {                                 // ores in order of how short we are
    const bal = R.oreBalance(S), mined = {}; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'mine') { const r = W.res[h]; mined[r] = (mined[r] || 0) + 1; } }
    return bal.map((b) => ({ res: b.res, short: Math.max(0.5, b.need - b.pads) / (1 + (mined[b.res] || 0) * 6) })).sort((a, b) => b.short - a.short).map((x) => x.res);
  }
  function mined3(S, r) { let n = 0; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'mine' && W.res[h] === r) n++; } return n; }
  function engineer(S, u, style) {
    if (u.path.length && u.mp > 0) return;
    if (u.path.length) return;
    const here = u.hex, cl = claimed(S, u);
    // clear a cut we stand on, mend damage
    if (S.cuts[here] > S.turn) { R.clearCut(S, u.id); return; }
    const m = S.imps[here];
    if (m && m.damaged && R.repair(S, u.id)) return;
    // what to build next
    const task = style === 'sensible' ? (planBuild(S, u, cl) || (padPending(S) ? null : nextBuild(S, style, cl))) : nextBuild(S, style, cl);
    if (!task) return;
    if (task.hex === here) { const r = R.build(S, u.id, task.type, task.kind); if (!r.ok) { u.goal = null; } return; }
    u.goal = task.hex; R.orderMove(S, u.id, task.hex);
  }
  /* v0.84: the engineer follows R.arkSteps (the same list the Next strip shows). Labs go where the engineer stands; pad and mines go where the plan says. A near job
     beats a far one of nearly the same rank (an Engineer walks 2 hexes a quarter). */
  function padPending(S) { return R.uOf(S, 'chem') >= 2 && !Object.values(S.imps).some((m) => m.type === 'pad') && R.arkSteps(S).some((s) => s.type === 'pad'); }
  function planBuild(S, me, cl) {
    const steps = R.arkSteps(S).filter((s) => s.act === 'build'); let best = null, bs = 1e9;
    const pi = steps.findIndex((s) => s.type === 'pad'), reserve = pi >= 0 && !Object.values(S.imps).some((m) => m.type === 'pad') ? R.costOf(S, 'pad') : 0;      // the first pad is saved for: nothing ranked after it spends the money it needs
    for (let i = 0; i < Math.min(6, steps.length); i++) {
      const s = steps[i]; let hex = s.hex;
      if (reserve && i > pi && S.ind - R.costOf(S, s.type) < reserve) continue;
      if (s.type === 'lab') { hex = null; const here = R.buildOptions(S, me.hex).find((o) => o.type === 'lab' && o.kind === s.kind); if (here && !/not your|taken|city|no ground/.test(here.why)) hex = me.hex; else { let bd = 1e9; for (const h of ownLand(S)) { if (cl.has(h) || W.res[h]) continue; const d = W.dist(h, me.hex); if (d < bd) { bd = d; hex = h; } } } }
      if (hex == null || cl.has(hex)) continue;
      const sc = i * 2 + W.dist(me.hex, hex) / 2; if (sc < bs) { bs = sc; best = { type: s.type, kind: s.kind || null, hex }; }
    }
    return best;
  }
  function nextBuild(S, style, cl) {
    const co = R.counts(S), inProg = {}; for (const h in S.imps) { const m = S.imps[h]; if (!m.done) inProg[m.type + (m.kind || '')] = (inProg[m.type + (m.kind || '')] || 0) + 1; }
    const have = (t, k) => (co[t] || 0) + 0 + (k ? 0 : 0);
    const labs = {}; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'lab') labs[m.kind] = (labs[m.kind] || 0) + 1; }
    const free = ownLand(S).filter((h) => !cl.has(h));
    const nearTo = (pred, ref, tolerance) => { let b = -1, bd = 1e9; for (const h of free) if (pred(h)) { const d = ref == null ? 0 : W.dist(h, ref); const e = d + (tolerance ? Math.abs(W.lat(h)) * tolerance : 0); if (e < bd) { bd = e; b = h; } } return b; };
    const want = [];
    const mines = count(S, 'mine'), pads = count(S, 'pad'), reactors = count(S, 'reactor');
    const ok = (t) => R.buildOptions(S, free[0] != null ? free[0] : 0).find((o) => o.type === t && !/needs \d|not your|taken/.test(o.why) && !/needs [A-Z]/.test(o.why));
    const home = W.BLOCS[S.blocs.findIndex((b) => b.status === 'coalition')]; let homeHex = home ? home.capHex : 0; if (style === 'sensible') { const an = R.planAnchor(S); if (an != null) homeHex = an; }
    const lab = (k) => ({ type: 'lab', kind: k, hex: nearTo(() => true, homeHex) });
    if (!labs.astro && style !== 'reckless') want.push(lab('astro'));
    if (!labs.eng) want.push(lab('eng'));
    if (mines < 4) { const r = oreWanted(S)[0]; want.push({ type: 'mine', hex: nearTo((h) => W.res[h] === r || mines >= 1 && W.res[h], homeHex) }); }
    if (!labs.bio && style !== 'reckless') want.push(lab('bio'));
    if (reactors < 1 && R.uOf(S, 'reactor') >= 1) want.push({ type: 'reactor', hex: nearTo(() => true, homeHex) });
    if (!labs.soc && style !== 'reckless') want.push(lab('soc'));
    if (style !== 'reckless' && count(S, 'farm') < 1) want.push({ type: 'farm', hex: nearTo((h) => W.fertile[h], homeHex) });
    const padNeed = style === 'stayer' ? 0 : Math.min(4, 1 + Math.floor(S.turn / 25) + (S.stat.boardReady ? 0 : 0));
    if (style !== 'stayer' && pads < padNeed && R.uOf(S, 'chem') >= 2) want.push({ type: 'pad', hex: nearTo(() => true, homeHex, 0.3) });
    const mineCap = style === 'stayer' ? 4 : 12;
    if (mines < mineCap) { const r = oreWanted(S)[0]; want.push({ type: 'mine', hex: nearTo((h) => W.res[h] === r, homeHex) }); want.push({ type: 'mine', hex: nearTo((h) => W.res[h], homeHex) }); }
    if (reactors < Math.min(4, 1 + Math.floor((pads + count(S, 'lab')) / 4)) && R.uOf(S, 'reactor') >= 1) want.push({ type: 'reactor', hex: nearTo(() => true, homeHex) });
    if (style === 'stayer' || style === 'sensible') { const b = count(S, 'bunker'); if (b < (style === 'stayer' ? 8 : 2) && R.uOf(S, 'bunker') >= 1) want.push({ type: 'bunker', hex: nearTo(() => true, homeHex) }); }
    // obligations first
    for (const o of S.obs) if (!o.done && !o.failed) { const kind = o.kind; const cand = free.filter((h) => W.owner[h] === o.bloc); if (cand.length) { const h = cand.reduce((a, b) => (W.dist(a, homeHex) < W.dist(b, homeHex) ? a : b)); want.unshift({ type: kind, kind: kind === 'lab' ? 'soc' : null, hex: h }); } }
    if (labs.astro && count(S, 'farm') < 3) want.push({ type: 'farm', hex: nearTo((h) => W.fertile[h], homeHex) });
    if (count(S, 'seedvault') < 1) want.push({ type: 'seedvault', hex: nearTo(() => true, homeHex) });
    if (count(S, 'archive') < 1) want.push({ type: 'archive', hex: nearTo(() => true, homeHex) });
    if (count(S, 'pad') < 5 && style !== 'stayer' && R.uOf(S, 'chem') >= 2) want.push({ type: 'pad', hex: nearTo(() => true, homeHex, 0.3) });
    // ROUND3: once a pad stands, ore is the constraint: put a mine on the ore the Ark is shortest of ahead of everything else
    if (pads >= 1 && mines < mineCap) { const sh = R.oreBalance(S).filter((x) => x.need - x.pads > 5).sort((p, q) => (q.need - q.pads) - (p.need - p.pads)); for (const x of sh) { const h = nearTo((hh) => W.res[hh] === x.res, homeHex); if (h >= 0 && (mined3(S, x.res) < 3)) { want.splice(Math.min(2, want.length), 0, { type: 'mine', hex: h }); break; } } }
    for (const w of want) {
      if (w.hex == null || w.hex < 0) continue;
      const opt = R.buildOptions(S, w.hex).find((o) => o.type === w.type && o.kind === (w.kind || null));
      if (opt && (opt.ok || /Industry/.test(opt.why) === false && false)) return w;
      if (opt && /Industry/.test(opt.why) && S.ind > 15) { /* wait for money */ return null; }
    }
    return null;
  }
  function convoy(S, u, style) {
    if (u.path.length) return;
    if (u.route) {
      // a standing route to a pad that is already full of this ore is dead: free the convoy so it picks again (ROUND2 part two: five convoys sat on full pads for 40 quarters)
      const res = u.cargo || W.res[u.route.a], pad = S.imps[u.route.b], full = pad && pad.store && (pad.store[res] || 0) >= 66;
      if (!full) return;
      u.route = null; if (u.load > 0 && u.hex === u.route) { /* unreachable */ }
      const alt = []; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.done && +h !== +u.route && (!m.store || (m.store[res] || 0) < 55)) alt.push(+h); }
      if (u.load > 0) { if (alt.length) { const t = alt.reduce((a2, b2) => (W.dist(a2, u.hex) < W.dist(b2, u.hex) ? a2 : b2)); R.orderMove(S, u.id, t); u.auto = true; return; } u.load = 0; u.cargo = null; }
    }
    // ore to the nearest pad; with no pad yet, wait where the ore is
    const pads = []; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.done) pads.push(+h); }
    if (!pads.length) return;
    const taken = new Set(S.units.filter((x) => x.route).map((x) => x.route.a)); let best = null, bs = -1;
    const order = oreWanted(S); const mines = []; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'mine' && m.done) mines.push(+h); }
    for (const h of mines) { const m = S.imps[h]; const res = W.res[h]; const stock = Object.values(m.store || {}).reduce((a, b) => a + b, 0); let pad = pads.reduce((a, b) => (W.dist(a, h) < W.dist(b, h) ? a : b)); const d = W.dist(h, pad); const r = R.route(S, u, pad); if (!r) continue; const have = (S.imps[pad].store && S.imps[pad].store[res]) || 0; if (have >= 55) continue; const rank = Math.max(0, order.indexOf(res)); const sc = stock * 0.4 + (6 - rank) * 8 - d * 0.25 - (taken.has(h) ? 18 : 0) - have * 0.3; if (sc > bs) { bs = sc; best = { a: h, b: pad }; } }
    if (best) R.setRoute(S, u.id, best.a, best.b);
  }

  /* --- one whole turn for a style --- */
  A.turn = function (S, style) {
    if (style === 'idle') { if (S.pending.length) A.answer(S, style); return; }
    A.empire(S, style);
    for (const u of S.units.slice()) { if (S.pending.length) A.answer(S, style); A.unit(S, u, style); }
    // test, then board
    if (style !== 'stayer') {
      const st = R.shipStats(S);
      if (style !== 'reckless') for (const id of R.wanted(S)) { const m = S.ark.mods[id]; if (m && m.stage === 'built' && !m.tested && id !== 'yardcore') R.testModule(S, id); }
      const allTested = R.wanted(S).filter((id) => id !== 'yardcore').every((id) => { const m = S.ark.mods[id]; return m && (m.tested || m.stage !== 'built'); });
      const late = S.turn >= S.deadline - 8, soon = S.turn >= S.doomTurn - 6;
      if (R.readyToBoard(S) && (style === 'reckless' || (allTested && st.missing.length === 0 && (soon || S.turn > S.doomTurn * 0.7)) || late)) {
        A.select(S, style); R.board(S);
      }
    }
    if (S.pending.length) A.answer(S, style);
  };
  A.select = function (S, style) { const sel = R.defaultSel(S); sel.mode = style === 'reckless' ? 'merit' : (S.policy.selection || 'mixed'); const r = R.selectionResult(S); if (r.owed > r.total) { const co = R.coalition(S); const w = co[0]; if (w) sel.quota[w.i] = (sel.quota[w.i] || 0) + (r.owed - r.total); } };
  A.answer = function (S, style) {
    while (S.pending.length) {
      const ev = S.pending[0];
      if (ev.kind === 'neg') { R.answerNegotiation(S, 0, false); continue; }
      let idx = 0;
      if (ev.crisisKey !== undefined && /^crisis_/.test(ev.key)) { const c = ev.crisisKey ? R.crisisInfo(S).find((x) => x.key === ev.crisisKey) : null; idx = c && c.met && c.key !== 'sabotage' && c.key !== 'early' ? 1 : 0; }
      else if (ev.key === 'selection') idx = style === 'reckless' ? 2 : 1;
      else if (ev.key === 'bid') idx = style === 'reckless' ? 0 : 1;
      else { let bestV = -1e9; ev.options.forEach((o, i) => { const f = o.fx || {}; let v = (f.pc || 0) * 8 + (f.ind || 0) * 0.3 + (f.stab || 0) * 5 + (f.trust || 0) * 4 - (f.risk || 0) * 3 - (f.hold || 0) * 4 + (f.kp || 0) * 0.3; if (style === 'reckless') v = (f.ind || 0) + (f.hold ? -9 : 0); if (v > bestV) { bestV = v; idx = i; } }); }
      R.answerEvent(S, idx);
    }
  };
  A.make = function (style) { return (S) => A.turn(S, style); };
  root.ExodusBots = A;
  if (typeof module !== 'undefined' && module.exports) module.exports = A;
})(typeof window !== 'undefined' ? window : globalThis);
