/* PROXIMA I: EXODUS. The rules. DOM-free, seeded, resumable (the whole state is plain JSON; the random stream lives in S.rngState).
   Runs under Node (test.js) and in the page (window.ExodusRules). The interface only reads state and calls the functions here.
   Every constant is labelled MODEL (a logical assumption), TUNING (balance only) or SOURCE (from the design brief or the article).
   One step = one quarter-year. See MECHANICS.md for where each number comes from. */
(function (root) {
  'use strict';
  const D = root.ExodusData || (typeof require !== 'undefined' ? require('./data.js') : null);
  const R = {};
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const TPY = D.TPY;

  /* ---------- economy constants (all TUNING unless marked) ---------- */
  const K_IND = 0.62, K_KP = 0.30, K_MAT = 0.42;            // output per profile point per quarter
  const POOL = 1.25;                                          // Treaty of Exodus: joined blocs pool their output
  const LIFT_BASE = 3, LIFT_PAD = 2.0, LIFT_TREATY = 1.5;     // launch capacity, kt per quarter
  const MAKE_TURNS = 9;                                       // fastest a module can be manufactured, in quarters
  const INFRA_GROW = 1.38;                                    // each infrastructure level costs this much more
  const JOIN_AT = 55, LEAVE_AT = 42;                          // trust thresholds for a bloc to count as joined (TUNING)
  const DEFL_POINTS = 0.019;                                 // deflection points per effective Industry (TUNING; 100 points turns the shower)
  const SEL_LEAD = 36;                                        // the Selection Question is forced this many quarters before the end (TUNING)
  const KP_SCALE = 3.1;                                        // research is slower than the raw node costs (TUNING)
  const COST_SCALE = 1.7;                                    // ship modules cost more than the raw per-kt numbers (TUNING)
  const RELY_FAULT = 0.55;                                    // reliability multiplier of a module with a hidden fault (MODEL)

  /* ---------- small helpers ---------- */
  function rnd(S) {
    S.rngState = (S.rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(S.rngState ^ (S.rngState >>> 15), 1 | S.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function log(S, k, m) { S.log.push({ t: S.turn, k, m }); if (S.log.length > 500) S.log.shift(); }
  const fmt = (x) => (Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 10) / 10);
  function pick(S, arr) { return arr[(rnd(S) * arr.length) | 0]; }
  function dateOf(t) { return { year: D.START_YEAR + Math.floor(t / TPY), q: (t % TPY) + 1 }; }
  const dateStr = (t) => { const d = dateOf(t); return d.year + ' Q' + d.q; };

  /* ---------- knowledge ---------- */
  const uOf = (S, id) => (S.know[id] ? S.know[id].u : 0);
  function eu(S, id) { const n = S.know[id]; return n ? Math.max(0, n.u - 0.5 * Math.min(n.rushed, n.u)) : 0; }
  function nodeCost(S, id) {
    const n = D.NODE[id], k = S.know[id];
    if (k.u >= 4) return Infinity;
    return Math.round(n.cost * D.LEVEL_MULT[k.u] * D.DIFF[S.diff].kp * KP_SCALE);
  }
  function canResearch(S, id) {
    const n = D.NODE[id], k = S.know[id];
    if (!n) return { ok: false, why: 'Unknown node' };
    if (k.u >= 4) return { ok: false, why: 'Mastered' };
    const need = k.u + 1 <= 2 ? 1 : 2, miss = [];
    for (const r of n.req) if (uOf(S, r) < need) miss.push(D.NODE[r].name + (need > 1 ? ' (Prototype)' : ''));
    if (miss.length) return { ok: false, why: 'Needs ' + miss.join(', '), missing: miss };
    return { ok: true };
  }
  function labSlots(S) { return Math.min(6, 3 + Math.floor(S.infra.labs / 3)); }

  /* ---------- design and ship ---------- */
  function driveAvailable(S, dr) {
    const d = D.DRIVES[dr]; if (!d) return { ok: false, why: 'Unknown drive' };
    for (const id in d.req) if (uOf(S, id) < d.req[id]) return { ok: false, why: 'Needs ' + D.NODE[id].name + ' at ' + D.UNDERSTANDING[d.req[id]] };
    if (dr === 'sail' && S.infra.grid < 5) return { ok: false, why: 'Needs a power grid at level 5 for the laser array' };
    return { ok: true };
  }
  function modMass(S, type) {
    const g = S.design;
    switch (type) {
      case 'hull': return 30 + 0.0055 * g.crew;
      case 'spin': return g.spin ? 40 + 0.0035 * g.crew : 0;
      case 'reactor': return 11 * g.reactors;
      case 'drive': return D.DRIVES[g.drive].mass;
      case 'shield': return 25 + 28 * g.shield;
      case 'farms': return 20 + 0.0025 * g.crew;
      case 'embryo': return 12;
      case 'archive': return 8;
    }
    return 0;
  }
  function relNodes(S, type) { return type === 'drive' ? D.DRIVES[S.design.drive].nodes : D.MODULES[type].rel; }
  function techT(S, ids) { if (!ids.length) return 0.5; let s = 0; for (const id of ids) s += eu(S, id); return clamp(s / ids.length / 4, 0, 1); }
  function relBase(S, type) { return 0.80 + 0.17 * techT(S, relNodes(S, type)); }                       // MODEL: reliability without testing, from Understanding
  function faultChance(S, type) {                                                                        // MODEL: chance of a hidden fault in an untested module
    const t = techT(S, relNodes(S, type));
    return clamp(0.46 - 0.38 * t, 0.03, 0.46) + (S.proj[type].rushed ? 0.12 : 0);
  }
  function massBudget(S) { return 300 + 30 * uOf(S, 'alloy') + 25 * uOf(S, 'assembly') + 25 * uOf(S, 'moon') + 12 * S.infra.yard; }   // kt (TUNING)
  function isru(S) { return clamp(0.06 * uOf(S, 'moon') + 0.04 * uOf(S, 'asteroid'), 0, 0.4); }          // share of mass made from lunar or asteroid metal
  function shipPlanned(S) { return D.MODULE_ORDER.filter((t) => S.proj[t].on && (t !== 'spin' || S.design.spin)); }
  function shipStats(S) {
    const g = S.design, dr = D.DRIVES[g.drive];
    let mass = 0; const per = {};
    for (const t of D.MODULE_ORDER) { const on = S.proj[t].on || t === 'hull' || t === 'drive' || t === 'reactor' || t === 'shield' || t === 'farms'; per[t] = on ? modMass(S, t) : 0; mass += per[t]; }
    const c = clamp(dr.c0 * Math.min(1.1, Math.sqrt(dr.m0 / mass)), 0.01, 0.16);
    const trip = D.PROXIMA_LY / c + dr.brake;
    const supply = g.reactors * (120 + 8 * uOf(S, 'reactor'));
    const demand = 20 + 0.010 * g.crew + 35 * g.shield + dr.power;
    const budget = massBudget(S);
    let rel = 1, pw = 0;
    for (const t of D.MODULE_ORDER) {
      const M = D.MODULES[t]; if (!M.required && !S.proj[t].on) continue;
      if (t === 'spin' && !g.spin) continue;
      let r = relBase(S, t); const P = S.proj[t];
      if (P.tested) r = Math.min(0.99, r + 0.05);
      rel *= Math.pow(r, M.w / 0.5); pw += M.w;
    }
    const spinOn = g.spin && S.proj.spin.on;
    return { mass, per, budget, massOk: mass <= budget, supply, demand, powerOk: supply >= demand, cruise: c, trip, relPaper: rel, spinOn };
  }
  function designIssues(S) {
    const st = shipStats(S), g = S.design, out = [];
    if (!st.massOk) out.push('Ship mass ' + Math.round(st.mass) + ' kt is over the budget of ' + Math.round(st.budget) + ' kt.');
    if (!st.powerOk) out.push('The ship needs ' + Math.round(st.demand) + ' MW but the reactors give ' + Math.round(st.supply) + ' MW.');
    const da = driveAvailable(S, g.drive); if (!da.ok) out.push('Drive: ' + da.why + '.');
    if (g.shield >= 2 && uOf(S, 'mag') < 1) out.push('Shield tier 2 needs the Magnetic deflector.');
    if (g.shield >= 3 && uOf(S, 'mag') < 2) out.push('Shield tier 3 needs the Magnetic deflector at Prototype.');
    if (g.spin && !S.proj.spin.on) out.push('A spin ring is part of the design but is not queued.');
    return out;
  }
  function setDesign(S, patch) {
    const g = S.design;
    if (patch.drive && patch.drive !== g.drive) {
      if (!D.DRIVES[patch.drive]) return { ok: false, msg: 'No such drive' };
      const P = S.proj.drive;
      if (P.made > 0 && P.stage !== 'idle') { P.made = 0; P.lifted = 0; P.stage = P.on ? 'make' : 'idle'; log(S, 'warn', 'Drive changed: the drive module starts again.'); }
      g.drive = patch.drive;
    }
    if (patch.crew != null) g.crew = clamp(Math.round(patch.crew / 500) * 500, 2000, 30000);
    if (patch.shield != null) g.shield = clamp(Math.round(patch.shield), 0, 3);
    if (patch.reactors != null) g.reactors = clamp(Math.round(patch.reactors), 1, 4);
    if (patch.spin != null) g.spin = !!patch.spin;
    derive(S);
    return { ok: true };
  }

  /* ---------- modules ---------- */
  function modReq(S, type) {
    const M = D.MODULES[type];
    const need = type === 'drive' ? D.DRIVES[S.design.drive].req : M.req;
    for (const id in need) if (uOf(S, id) < need[id]) return { ok: false, why: 'Needs ' + D.NODE[id].name + ' at ' + D.UNDERSTANDING[need[id]] };
    if (type === 'drive') { const a = driveAvailable(S, S.design.drive); if (!a.ok) return a; }
    return { ok: true };
  }
  function projInfo(S, type) {
    const M = D.MODULES[type], P = S.proj[type], mass = modMass(S, type);
    return { mass, massEff: mass * (1 - isru(S)), ind: mass * M.indK * COST_SCALE, mat: mass * M.matK * COST_SCALE, rel: relBase(S, type), pf: faultChance(S, type) };
  }
  function projProgress(P) {
    if (!P.on) return 0;
    if (P.stage === 'done') return 1;
    return Math.min(0.98, 0.5 * P.made + 0.35 * P.lifted + (P.stage === 'asm' || P.stage === 'test' || P.stage === 'rework' ? 0.13 : 0));
  }
  function shipProgress(S) {   // 0..1 over the required modules
    let s = 0, w = 0;
    for (const t of D.MODULE_ORDER) { const M = D.MODULES[t]; if (!M.required) continue; w += M.w; s += M.w * projProgress(S.proj[t]); }
    return s / w;
  }
  function viable(S) {
    const done = (t) => S.proj[t].stage === 'done';
    return { full: D.MODULE_ORDER.every((t) => !D.MODULES[t].required || done(t)), minimum: done('hull') && done('drive') && done('reactor') };
  }
  function queueModule(S, type) {
    const M = D.MODULES[type], P = S.proj[type]; if (!M) return { ok: false, msg: 'No such module' };
    if (P.on) return { ok: false, msg: 'Already queued' };
    const r = modReq(S, type); if (!r.ok) return { ok: false, msg: r.why };
    P.on = true; P.stage = 'make'; S.queue.push(type);
    log(S, 'info', M.name + ' joins the queue.'); derive(S);
    return { ok: true, msg: M.name + ' queued' };
  }
  function unqueueModule(S, type) {
    const P = S.proj[type];
    if (!P.on) return { ok: false, msg: 'Not queued' };
    if (P.made > 0 || P.stage === 'done') return { ok: false, msg: 'Work has started' };
    P.on = false; P.stage = 'idle'; S.queue = S.queue.filter((t) => t !== type); derive(S);
    return { ok: true };
  }
  function moveModule(S, type, dir) {
    const i = S.queue.indexOf(type), j = i + dir; if (i < 0 || j < 0 || j >= S.queue.length) return { ok: false };
    S.queue[i] = S.queue[j]; S.queue[j] = type; return { ok: true };
  }
  function setTest(S, type, on) {
    const P = S.proj[type]; if (!P.on) return { ok: false, msg: 'Not queued' };
    if (P.stage === 'done' && !P.tested && on) {       // retest an installed untested module
      if (S.turn + D.MODULES[type].test > S.doomTurn) return { ok: false, msg: 'Not enough time left to test' };
      P.test = true; P.stage = 'test'; P.left = testTurns(S, type); log(S, 'info', 'Tests begin on the ' + D.MODULES[type].name.toLowerCase() + '.'); return { ok: true, msg: 'Retest started' };
    }
    P.test = !!on; return { ok: true };
  }
  const testTurns = (S, type) => Math.max(2, Math.round(D.MODULES[type].test * (1 - 0.06 * uOf(S, 'ai'))));
  const asmTurns = (S, type) => Math.max(2, Math.round(D.MODULES[type].asm * (1 - 0.08 * uOf(S, 'assembly') - 0.03 * S.infra.yard)));
  function maxParallel(S) { return 2 + Math.floor(S.infra.yard / 2); }

  /* ---------- infrastructure ---------- */
  function infraCost(S, tr) { const c = Math.round(D.INFRA[tr].base * Math.pow(INFRA_GROW, S.infra[tr])); return { ind: c, mat: Math.round(c * 0.5) }; }
  function buyInfra(S, tr) {
    if (S.infra[tr] == null) return { ok: false, msg: 'No such track' };
    if (S.infra[tr] >= D.INFRA_MAX) return { ok: false, msg: 'Fully built' };
    const c = infraCost(S, tr);
    if (S.mat < c.mat) return { ok: false, msg: 'Needs ' + c.mat + ' Materials' };
    S.mat -= c.mat; S.indCommit += c.ind; S.infra[tr]++;
    log(S, 'good', D.INFRA[tr].name + ' reach level ' + S.infra[tr] + '.'); derive(S);
    return { ok: true, msg: D.INFRA[tr].name + ' level ' + S.infra[tr] };
  }

  /* ---------- cargo ---------- */
  function cargoCap(S, k) { const c = D.CARGO[k]; if (!c.capMod) return c.cap0; return S.proj[c.capMod].stage === 'done' ? 100 : c.cap0; }
  function buyCargo(S, k, n) {
    const c = D.CARGO[k]; n = n || 10; if (!c) return { ok: false, msg: 'No such cargo' };
    const room = cargoCap(S, k) - S.cargo[k]; if (room <= 0) return { ok: false, msg: c.capMod ? 'Needs the ' + D.MODULES[c.capMod].name + ' to carry more' : 'Hold full' };
    n = Math.min(n, room); const mat = c.mat * n / 10;
    if (S.mat < mat) return { ok: false, msg: 'Needs ' + Math.round(mat) + ' Materials' };
    S.mat -= mat; S.indCommit += c.ind * n / 10; S.cargo[k] += n;
    return { ok: true, msg: c.name + ' ' + S.cargo[k] };
  }

  /* ---------- allocation ---------- */
  function setAlloc(S, key, val) {
    const keys = ['ship', 'stayer', 'growth', 'welfare']; if (keys.indexOf(key) < 0) return;
    val = clamp(Math.round(val), 0, 100); const old = S.alloc[key], rest = 100 - old, others = keys.filter((k) => k !== key);
    S.alloc[key] = val; const left = 100 - val;
    if (rest <= 0) { for (const k of others) S.alloc[k] = Math.floor(left / 3); } else for (const k of others) S.alloc[k] = Math.round(S.alloc[k] * left / rest);
    let sum = 0; for (const k of keys) sum += S.alloc[k];
    const big = others.reduce((a, b) => (S.alloc[a] >= S.alloc[b] ? a : b)); S.alloc[big] += 100 - sum;
    if (S.alloc[big] < 0) { S.alloc[key] += S.alloc[big]; S.alloc[big] = 0; }
  }
  function setAllocAll(S, a) { const k = ['ship', 'stayer', 'growth', 'welfare']; let s = 0; for (const x of k) s += Math.max(0, a[x] || 0); if (s <= 0) return; let t = 0; for (const x of k) { S.alloc[x] = Math.round(100 * Math.max(0, a[x] || 0) / s); t += S.alloc[x]; } S.alloc.ship += 100 - t; }
  function setFocus(S, kind, val) { if (kind === 'growth' || kind === 'stayer') S.focus[kind] = val; }
  function setTempo(S, x) { S.tempo = clamp(Math.round(x * 20) / 20, 0.5, 1.5); }
  function setPolicy(S, sel) {
    if (['lottery', 'mixed', 'merit'].indexOf(sel) < 0) return { ok: false };
    if (S.policy.selection !== sel) { applyFx(S, D.EVENTS.selection.options[['lottery', 'mixed', 'merit'].indexOf(sel)].fx, 0.5); S.policy.changed++; }
    S.policy.selection = sel; S.policy.chosen = true; derive(S); return { ok: true };
  }

  /* ---------- research ---------- */
  function setResearch(S, id, on) {
    const i = S.active.findIndex((a) => a.id === id);
    if (on === false || (on === undefined && i >= 0)) { if (i >= 0) S.active.splice(i, 1); return { ok: true, msg: 'Stopped' }; }
    if (i >= 0) return { ok: true };
    const c = canResearch(S, id); if (!c.ok) return { ok: false, msg: c.why };
    if (S.active.length >= labSlots(S)) return { ok: false, msg: 'All ' + labSlots(S) + ' lab slots are in use' };
    S.active.push({ id, w: 2, rush: false }); return { ok: true, msg: 'Research started' };
  }
  function setWeight(S, id, w) { const a = S.active.find((x) => x.id === id); if (a) a.w = clamp(Math.round(w), 1, 4); }
  function setRush(S, id, on) { const a = S.active.find((x) => x.id === id); if (a) a.rush = !!on; }

  function levelUp(S, id, rush) {
    const k = S.know[id]; k.u++; if (rush) k.rushed++;
    log(S, 'good', D.NODE[id].name + ' reaches ' + D.UNDERSTANDING[k.u] + (rush ? ' (rushed: less trustworthy)' : '') + '.');
    S.stat.levels++;
  }
  function doResearch(S) {
    const d = S.d; let kp = d.kp; S.kpIdle = 0;
    S.active = S.active.filter((a) => S.know[a.id].u < 4 && canResearch(S, a.id).ok);
    if (!S.active.length) { S.kpIdle = kp; return; }
    let W = 0; for (const a of S.active) W += a.w;
    for (const a of S.active.slice()) {
      const k = S.know[a.id]; let share = kp * a.w / W * (a.rush ? 1.4 : 1);
      k.p += share;
      let cost = nodeCost(S, a.id);
      while (k.u < 4 && k.p >= cost) {
        k.p -= cost; levelUp(S, a.id, a.rush);
        if (k.u >= 4) { k.p = 0; S.active = S.active.filter((x) => x.id !== a.id); break; }
        cost = nodeCost(S, a.id);
        if (!canResearch(S, a.id).ok) { S.active = S.active.filter((x) => x.id !== a.id); k.p = 0; break; }
      }
    }
    // breakthrough: lab funding and specialist density (design rule: real science is non-linear)
    const pb = clamp(0.004 + 0.0004 * kp * Math.min(1, d.hcF) * (1 + 0.1 * S.infra.labs), 0, 0.035);
    if (rnd(S) < pb) breakthrough(S);
  }
  function breakthrough(S) {
    const leap = [];
    for (const n of D.NODES) { const k = S.know[n.id]; if (k.u === 0) { let miss = 0; for (const r of n.req) if (uOf(S, r) < 1) miss++; if (miss === 1) leap.push(n.id); } }
    if (leap.length && (rnd(S) < 0.4 || !S.active.length)) {
      const id = pick(S, leap); S.know[id].u = 1; S.know[id].p = 0; S.stat.breakthroughs++;
      log(S, 'good', 'BREAKTHROUGH: ' + D.NODE[id].name + ' is cracked from the side. A node jumps ahead of its prerequisites (Theory).'); return;
    }
    if (S.active.length) {
      const a = pick(S, S.active), k = S.know[a.id], c = nodeCost(S, a.id);
      k.p += c * 0.8; S.stat.breakthroughs++;
      log(S, 'good', 'BREAKTHROUGH: a lab team cuts the cost of ' + D.NODE[a.id].name + ' by most of a level.');
      if (k.p >= c) { k.p -= c; levelUp(S, a.id, false); if (k.u >= 4) { k.p = 0; S.active = S.active.filter((x) => x.id !== a.id); } }
    }
  }

  /* ---------- blocs, factions, derived flows ---------- */
  function initBlocs(S) {
    const out = [];
    D.BLOCS.forEach((b, i) => out.push({ i, id: b.id, pop: b.pop, ind: b.ind, kno: b.kno, mat: b.mat, stab0: b.stab, stab: b.stab, trust: b.trust, joined: false, collapsed: false, lowT: 0, surge: 0, cd: 0, scar: 0, press: 0, funded: 0, neglect: 0 }));
    return out;
  }
  function neighbours(i) {
    if (R._nb) return R._nb[i];
    R._nb = D.BLOCS.map((a, ia) => D.BLOCS.map((b, ib) => ({ i: ib, d: ia === ib ? 1e9 : Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180)) })).sort((x, y) => x.d - y.d).slice(0, 3).map((x) => x.i));
    return R._nb[i];
  }
  const facAvg = (S) => { let s = 0, w = 0; for (const f of D.FAC_IDS) { s += S.fac[f].sup * S.fac[f].w; w += S.fac[f].w; } return s / w; };
  function derive(S) {
    const d = S.d, B = S.blocs; let ind = 0, kno = 0, mat = 0, en = 0, hcb = 0, sw = 0, sst = 0, jN = 0, jPop = 0, tPop = 0, jStab = 0, colPop = 0;
    const treaty = S.treaty.state === 'signed';
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; const w = Math.pow(b.pop, 0.7); sw += w; tPop += b.pop;
      if (b.collapsed) { colPop += b.pop; continue; }
      sst += b.stab * w;
      const eng = 0.12 + 0.88 * clamp((b.trust - 25) / 45, 0, 1);
      const e = clamp(b.stab / 60, 0.2, 1.15) * eng * (b.joined && treaty ? POOL : 1) * (b.surge > 0 ? 1.35 : 1) * (1 - 0.6 * b.scar);
      ind += b.ind * e; kno += b.kno * e; mat += b.mat * e; en += b.ind * e * 1.2; hcb += b.kno * eng * (b.stab > 30 ? 1 : 0.4);
      if (b.joined) { jN++; jPop += b.pop; jStab += b.stab; }
    }
    d.stab = sst / sw; d.joinedN = jN; d.joinedShare = jPop / tPop; d.joinedStab = jN ? jStab / jN : 0; d.collapsedShare = colPop / tPop;
    const I = S.infra;
    d.enSupply = en + I.grid * 7 + uOf(S, 'reactor') * 2 + uOf(S, 'fusion') * 3;
    let act = 0; for (const t of D.MODULE_ORDER) { const P = S.proj[t]; if (P.on && (P.stage === 'make' || P.stage === 'asm' || P.stage === 'test' || P.stage === 'rework')) act += D.MODULES[t].en * (P.stage === 'make' ? 1 : 0.5); }
    d.enDemand = ind * 0.9 + act * (S.alloc.ship / 40) + S.alloc.stayer * 0.12 + S.alloc.growth * 0.05 + I.labs * 1.5;
    d.enRatio = d.enSupply / Math.max(1, d.enDemand); d.enF = clamp(0.5 + 0.5 * d.enRatio, 0.5, 1);
    d.hc = 22 + 0.6 * hcb + I.schools * 11;
    let need = 0; need += S.active.length * 5; for (const t of D.MODULE_ORDER) { const P = S.proj[t]; if (P.on && (P.stage === 'make' || P.stage === 'asm' || P.stage === 'test' || P.stage === 'rework')) need += D.MODULES[t].hc * (S.alloc.ship > 0 ? 1 : 0); }
    need += S.alloc.stayer * 0.25; d.hcNeed = need; d.hcF = clamp(d.hc / Math.max(1, need), 0.35, 1);
    const labs = 1 + 0.11 * I.labs, fact = 1 + 0.09 * I.factories;
    d.ind = ind * S.world.econ * D.DIFF[S.diff].push * K_IND * fact * d.enF * (0.6 + 0.4 * d.hcF);
    d.kp = kno * S.world.sci * D.DIFF[S.diff].push * K_KP * labs * d.enF * d.hcF;
    d.mat = mat * D.DIFF[S.diff].push * K_MAT * (1 + 0.08 * uOf(S, 'moon') + 0.08 * uOf(S, 'asteroid')) * (0.8 + 0.2 * d.enF);
    d.liftCap = (LIFT_BASE + LIFT_PAD * I.pads) * (1 + 0.07 * uOf(S, 'launch')) * (treaty ? LIFT_TREATY : 1) * d.enF;
    d.pcInc = 2 + 0.04 * d.joinedShare * 100 + (treaty ? 1.5 : 0) + (facAvg(S) - 50) / 25 + 0.25 * uOf(S, 'govern');
    d.dang = clamp(S.turn / S.doomTurn, 0, 1);
    d.facAvg = facAvg(S);
    d.remain = Math.max(0, S.doomTurn - S.turn);
  }

  /* ---------- the turn ---------- */
  function doIndustry(S) {
    const d = S.d; let ind = d.ind; const A = S.alloc;
    const pay = Math.min(ind, S.indCommit); ind -= pay; S.indCommit -= pay;
    S.mat += d.mat;
    const sh = (k) => ind * A[k] / 100;
    let shipI = sh('ship'), stayI = sh('stayer'), growI = sh('growth');
    S.lastShipI = shipI;
    // ship manufacturing, in queue order, limited by yard parallelism, Human Capital, Materials
    if (S.hold > 0) { S.hold--; }
    else {
      let par = 0; const lim = maxParallel(S);
      for (const t of S.queue) {
        const P = S.proj[t]; if (!P.on || P.stage !== 'make' || P.made >= 1) continue;
        if (par >= lim) break;
        if (!modReq(S, t).ok) continue;
        par++;
        const I = projInfo(S, t); let dm = Math.min(1 - P.made, 1 / MAKE_TURNS, shipI / I.ind, S.mat / I.mat);
        if (dm <= 1e-6) continue;
        dm *= (0.5 + 0.5 * d.hcF);
        P.made += dm; shipI -= dm * I.ind; S.mat -= dm * I.mat; S.spent.ship += dm * I.ind;
        if (P.made >= 0.9999) { P.made = 1; log(S, 'info', D.MODULES[t].name + ': all parts built on Earth. Waiting for lift to orbit.'); }
      }
    }
    // stayer programme
    const foc = S.focus.stayer, st = S.st;
    if (S.alloc.stayer > 0) {
      if (foc === 'deflect' && uOf(S, 'deflect') >= 1) {
        const techF = Math.pow(uOf(S, 'deflect') / 4, 1.3), mt = stayI * 0.3;
        if (S.mat >= mt) { S.mat -= mt; st.defl = Math.min(100, st.defl + stayI * techF * DEFL_POINTS / D.DIFF[S.diff].defl); S.spent.stayer += stayI; }
      } else if (foc === 'weather' && uOf(S, 'weather') >= 1) {
        st.weatherP += stayI; const c = 160 * (1 + st.weather); if (st.weather < Math.min(3, uOf(S, 'weather') + 1) && st.weatherP >= c) { st.weatherP -= c; st.weather++; log(S, 'good', 'Weather engineering reaches level ' + st.weather + '.'); }
        S.spent.stayer += stayI;
      } else if (foc === 'bunker' && uOf(S, 'bunker') >= 1) {
        st.bunkerP += stayI; const c = 90 * (1 + 0.5 * st.bunker); if (st.bunker < Math.min(6, 2 * uOf(S, 'bunker')) && st.bunkerP >= c) { st.bunkerP -= c; st.bunker++; log(S, 'good', 'Bunker programme reaches level ' + st.bunker + '.'); }
        S.spent.stayer += stayI;
      }
    }
    // growth: the focus track buys its next level from the pool
    S.growPool += growI;
    for (let g = 0; g < 2; g++) {
      let tr = S.focus.growth;
      if (tr === 'auto') { let best = null, bs = 1e9; for (const k of D.INFRA_ORDER) { if (S.infra[k] >= D.INFRA_MAX) continue; const sc = S.infra[k] + (k === 'yard' ? 1.5 : k === 'pads' ? 0.5 : 0); if (sc < bs) { bs = sc; best = k; } } tr = best; }
      if (!tr || S.infra[tr] >= D.INFRA_MAX) break;
      const c = infraCost(S, tr);
      if (S.growPool >= c.ind && S.mat >= c.mat) { S.growPool -= c.ind; S.mat -= c.mat; S.infra[tr]++; log(S, 'good', D.INFRA[tr].name + ' reach level ' + S.infra[tr] + '.'); } else break;
    }
    S.welfareI = sh('welfare');
    S.spent.growth += growI;
  }

  function riskNow(S) {
    let c = 0; for (const t of D.MODULE_ORDER) { const P = S.proj[t]; if (P.on && P.stage === 'make' && P.lifted > 0) c += P.lifted * projInfo(S, t).massEff; }
    const cong = c / (60 + 20 * S.infra.yard);
    const base = clamp(0.034 - 0.0055 * uOf(S, 'launch') - 0.0015 * S.infra.pads, 0.004, 0.04) * (S.riskTurns > 0 ? 1.8 : 1) * (1 + 0.7 * cong) * S.tempo * S.tempo;
    return clamp(base, 0, 0.2);
  }
  function doLaunch(S) {
    if (uOf(S, 'launch') < 1) return;
    if (S.hold > 0 && S.holdLaunch) return;
    let cap = S.d.liftCap * S.tempo, lifted = 0; const touched = [];
    for (const t of S.queue) {
      if (cap <= 1e-6) break;
      const P = S.proj[t]; if (!P.on || P.stage !== 'make') continue;
      const avail = P.made - P.lifted; if (avail <= 1e-6) continue;
      const I = projInfo(S, t), kt = avail * I.massEff, take = Math.min(kt, cap);
      const dl = take / I.massEff; P.lifted = Math.min(P.made, P.lifted + dl); cap -= take; lifted += take; touched.push([t, dl]);
    }
    S.liftedNow = lifted; S.stat.lifted += lifted;
    if (S.riskTurns > 0) S.riskTurns--;
    if (lifted > 0 && rnd(S) < riskNow(S)) {
      const loss = 0.15 + 0.3 * rnd(S);
      for (const [t, dl] of touched) { const P = S.proj[t]; P.lifted = Math.max(0, P.lifted - dl * loss * 1.4); P.made = Math.max(P.lifted, P.made - dl * loss); }
      S.hold = Math.max(S.hold, 2); S.holdLaunch = true; S.stat.accidents++;
      for (const b of S.blocs) if (!b.collapsed) b.stab -= 1.2;
      log(S, 'bad', 'LAUNCH ACCIDENT: a booster is lost on the pad. ' + Math.round(loss * 100) + '% of the quarter\'s cargo is gone and the complex is shut for two quarters.');
      S.flashes.push({ kind: 'accident', t: S.turn });
    } else if (S.hold === 0) S.holdLaunch = false;
    for (const t of S.queue) {
      const P = S.proj[t]; if (!P.on || P.stage !== 'make') continue;
      if (P.made >= 1 && P.lifted >= 0.9999) { P.lifted = 1; P.stage = 'asm'; P.left = asmTurns(S, t); P.fault = rnd(S) < faultChance(S, t); log(S, 'info', D.MODULES[t].name + ' is in orbit. Assembly begins (' + P.left + ' quarters).'); }
    }
  }
  function doAssembly(S) {
    if (uOf(S, 'assembly') < 1 && S.queue.some((t) => S.proj[t].stage === 'asm')) { S.asmBlocked = true; return; }
    S.asmBlocked = false;
    for (const t of S.queue) {
      const P = S.proj[t]; if (!P.on) continue; const M = D.MODULES[t];
      if (P.stage === 'asm') {
        P.left -= (S.d.hcF > 0.6 ? 1 : 0.6) * (P.rushed ? 1.5 : 1);
        if (P.left <= 0) {
          if (P.test && S.turn + testTurns(S, t) <= S.doomTurn + 2) { P.stage = 'test'; P.left = testTurns(S, t); log(S, 'info', M.name + ' is assembled. Tests begin.'); }
          else { P.stage = 'done'; P.tested = false; log(S, 'good', M.name + ' is installed on the Ark' + (P.fault === false ? '.' : ', untested.')); S.flashes.push({ kind: 'done', t: S.turn, mod: t }); }
        }
      } else if (P.stage === 'test') {
        P.left--;
        if (P.left <= 0) {
          if (P.fault) { P.stage = 'rework'; P.left = 3; P.fault = false; P.faultFound = true; S.stat.faultsFound++; log(S, 'warn', 'TESTS FOUND A FAULT in the ' + M.name.toLowerCase() + '. Rework takes 3 quarters.'); }
          else { P.stage = 'done'; P.tested = true; log(S, 'good', M.name + ' passes its tests and is installed.'); S.flashes.push({ kind: 'done', t: S.turn, mod: t }); }
        }
      } else if (P.stage === 'rework') {
        P.left--;
        if (P.left <= 0) { P.stage = 'done'; P.tested = true; log(S, 'good', M.name + ' is repaired, retested and installed.'); S.flashes.push({ kind: 'done', t: S.turn, mod: t }); }
      }
    }
  }

  function doBlocs(S) {
    const d = S.d, A = S.alloc, B = S.blocs;
    const food = S.earth.food, dang = d.dang, fa = d.facAvg;
    const welfare = (A.welfare - 18) * 0.35, doomFear = 22 * dang * dang;
    const tech = 1.4 * uOf(S, 'govern') + 1.2 * uOf(S, 'justice') + 0.8 * uOf(S, 'crisis');
    const treaty = S.treaty.state === 'signed';
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; if (b.cd > 0) b.cd--; if (b.surge > 0) b.surge--;
      b.press *= 0.9; b.scar = Math.max(0, b.scar - 0.012);
      if (b.collapsed) continue;
      const lean = S.fac[D.BLOCS[i].lean].sup;
      const target = b.stab0 + (fa - 50) * 0.25 + (lean - 50) * 0.12 + welfare + (food - 60) * 0.25 + (treaty ? 3 : 0) + (b.joined ? 2 : 0) + tech - 16 * b.scar - b.press - doomFear;
      b.stab = clamp(b.stab + (target - b.stab) * 0.14 + (rnd(S) - 0.5) * 1.6, 0, 100);
      const tt = 29 + 0.28 * (b.stab - 50) + 0.2 * (lean - 50) + 0.08 * (S.fac[D.BLOCS[i].lean2].sup - 50) + (treaty ? 6 : 0) + 1.5 * uOf(S, 'justice') + 1.5 * uOf(S, 'crisis') - b.neglect;
      b.trust = clamp(b.trust + (tt - b.trust) * 0.025, 0, 100);
      b.neglect = Math.min(10, b.neglect + 0.08);
      if (!b.joined && b.trust >= JOIN_AT && b.stab >= 35) { b.joined = true; log(S, 'good', D.BLOCS[i].name + ' joins the coalition.'); }
      else if (b.joined && (b.trust < LEAVE_AT || b.stab < 22)) { b.joined = false; log(S, 'bad', D.BLOCS[i].name + ' withdraws from the coalition.'); }
      if (b.stab < 12) b.lowT++; else b.lowT = Math.max(0, b.lowT - 1);
      if (b.lowT >= 3) collapse(S, b);
    }
    // unrest news
    if (rnd(S) < 0.05 && d.stab < 45) { const b = lowestBloc(S); if (b) log(S, 'warn', pick(S, D.NEWS.unrest).replace('{b}', D.BLOCS[b.i].name)); }
    else if (rnd(S) < 0.08) { const b = B[(rnd(S) * B.length) | 0]; if (!b.collapsed) log(S, 'info', pick(S, D.NEWS.quiet).replace('{b}', D.BLOCS[b.i].name)); }
  }
  function blocEff(S, b) {          // how much of its profile a bloc delivers now (0..~1.6), the same factor derive() uses
    if (b.collapsed) return 0;
    const eng = 0.12 + 0.88 * clamp((b.trust - 25) / 45, 0, 1);
    return clamp(b.stab / 60, 0.2, 1.15) * eng * (b.joined && S.treaty.state === 'signed' ? POOL : 1) * (b.surge > 0 ? 1.35 : 1) * (1 - 0.6 * b.scar);
  }
  function lowestBloc(S) { let w = null; for (const b of S.blocs) if (!b.collapsed && (!w || b.stab < w.stab)) w = b; return w; }
  function highestBloc(S) { let w = null; for (const b of S.blocs) if (!b.collapsed && (!w || b.trust > w.trust)) w = b; return w; }
  function collapse(S, b) {
    b.collapsed = true; b.joined = false; S.stat.collapses++;
    log(S, 'bad', 'REGIONAL COLLAPSE: ' + D.BLOCS[b.i].name + ' falls apart. Governments are gone and its output stops.');
    S.flashes.push({ kind: 'collapse', t: S.turn, bloc: b.i });
    for (const j of neighbours(b.i)) { const n = S.blocs[j]; if (!n.collapsed) { n.stab -= 5; n.pop += b.pop * 0.03; } }
    for (const x of S.blocs) if (!x.collapsed) x.stab -= 1.2;
    if (rnd(S) < 0.6) log(S, 'warn', pick(S, D.NEWS.migration).replace('{b}', D.BLOCS[b.i].name));
  }

  function doFactions(S) {
    const A = S.alloc, F = S.fac, pol = S.policy.selection, st = S.st;
    const shipP = shipProgress(S), tgt = {};
    const embryoOn = S.proj.embryo.on ? 1 : 0;
    const selTech = 1 - 0.1 * uOf(S, 'select');   // selection protocols soften the loser's anger (MODEL)
    tgt.stayers = 50 + (A.stayer - 20) * 1.3 - (A.ship - 45) * 0.35 + (st.defl > 50 ? 8 : 0) + st.bunker * 1.5;
    tgt.leavers = 50 + (A.ship - 40) * 1.0 + shipP * 24 - (A.stayer - 20) * 0.25;
    tgt.lotterists = 50 + (pol === 'lottery' ? 28 : pol === 'mixed' ? 0 : -30 * selTech);
    tgt.meritists = 50 + (pol === 'merit' ? 28 : pol === 'mixed' ? 0 : -30 * selTech);
    tgt.corporates = 50 + (A.growth - 20) * 0.8 + (pol === 'lottery' ? -10 * selTech : pol === 'merit' ? 6 : 0) + S.corp;
    tgt.faith = 50 + (A.welfare - 18) * 1.0 - embryoOn * 8 + (pol === 'merit' ? -10 * selTech : pol === 'lottery' ? 6 : 0) + 3 * uOf(S, 'justice');
    for (const f of D.FAC_IDS) { F[f].sup = clamp(F[f].sup + (tgt[f] - F[f].sup) * 0.12, 0, 100); }
    S.corp *= 0.95;
    for (const f of D.FAC_IDS) if (F[f].sup < 22 && rnd(S) < 0.08) {
      let c = 0; S.blocs.forEach((b, i) => { if (!b.collapsed && D.BLOCS[i].lean === f) { b.trust -= 7; b.stab -= 3; c++; } });
      if (c) log(S, 'bad', 'WALKOUT: the ' + D.FACTIONS.find((x) => x.id === f).name + ' leave the council table. Blocs close to them lose trust.');
    }
  }

  function doFood(S) {
    const E = S.earth, A = S.alloc, st = S.st;
    const target = 86 - 58 * E.soot * (1 - 0.07 * st.bunker - 0.1 * st.weather) + 3 * uOf(S, 'hydro') + 1.5 * uOf(S, 'loop') + 0.15 * (A.welfare - 18) - 6 * S.d.collapsedShare * 4;
    E.food = clamp(E.food + (target - E.food) * 0.1, 0, 100);
    E.soot = Math.max(0, E.soot - 0.003);
    if (E.food < 35 && rnd(S) < 0.15) { const b = lowestBloc(S); if (b) { b.stab -= 4; log(S, 'bad', pick(S, D.NEWS.famine).replace('{b}', D.BLOCS[b.i].name)); } }
  }

  function dangerEvents(S) {
    const dg = S.d.dang, ev = D.DIFF[S.diff].ev * S.dir.pressure;
    const p = (dg < 0.3 ? 0.01 : 0.01 + 0.5 * Math.pow((dg - 0.3) / 0.7, 2.2)) * ev;
    if (rnd(S) < Math.min(0.9, p)) {
      let tot = 0; const w = S.blocs.map((b, i) => { const v = b.collapsed ? 0 : D.BLOCS[i].exp * Math.pow(b.pop, 0.3); tot += v; return v; });
      let r = rnd(S) * tot, k = 0; while (k < w.length - 1 && r > w[k]) { r -= w[k]; k++; }
      const b = S.blocs[k]; if (b.collapsed) return;
      const sev = (0.15 + 0.85 * Math.pow(rnd(S), 1.5)) * (0.35 + 0.9 * dg) * (1 - 0.6 * S.st.defl / 100) * (D.DIFF[S.diff].ev > 1 ? 1.1 : 1);
      const bm = 1 - 0.09 * S.st.bunker;
      b.pop *= 1 - 0.07 * sev * bm; b.scar = Math.min(0.9, b.scar + 0.16 * sev * bm); b.stab -= 20 * sev * bm; S.earth.soot = Math.min(1, S.earth.soot + 0.03 * sev);
      for (const x of S.blocs) if (!x.collapsed) x.stab -= 1.8 * sev;
      S.stat.impacts++; S.flashes.push({ kind: 'impact', t: S.turn, bloc: k, sev });
      if (sev > 0.18) log(S, 'bad', pick(S, D.NEWS.impact).replace('{b}', D.BLOCS[k].name) + (sev > 0.5 ? ' (severe)' : ''));
    }
  }
  function pend(S, id) { S.pending = { id, turn: S.turn }; S.evLast[id] = S.turn; log(S, 'warn', 'DECISION: ' + D.EVENTS[id].title + '.'); }
  function randomChoice(S) {
    if (S.turn < 12) return;
    const pr = 0.04 * D.DIFF[S.diff].ev * S.dir.pressure; if (rnd(S) > pr) return;
    const d = S.d, ok = [];
    const can = (id, c) => { if (c && (S.evLast[id] == null || S.turn - S.evLast[id] > 36)) ok.push(id); };
    can('whistle', S.fac.corporates.sup > 40); can('strike', S.infra.pads >= 1 && S.alloc.ship > 20); can('seats', d.joinedN >= 3 && S.turn > 30);
    can('chapel', S.proj.hull.on || S.proj.embryo.on); can('stayers', S.alloc.stayer < 40); can('blackmarket', S.mat > 80);
    can('refugees', S.stat.collapses > 0 || S.stat.impacts > 5); can('cult', d.dang > 0.3); can('bid', S.turn > 40 && !S.evLast.bid);
    can('rushtest', S.queue.some((t) => S.proj[t].on && S.proj[t].stage !== 'done')); can('breakthrough_offer', S.infra.labs >= 2);
    if (ok.length) pend(S, pick(S, ok));
  }
  function doEvents(S) {
    dangerEvents(S);
    if (!S.policy.chosen && !S.pending && (S.proj.hull.made > 0.5 || S.turn >= S.doomTurn - SEL_LEAD)) pend(S, 'selection');
    if (!S.pending) randomChoice(S);
    // relief when the Director eases (it never changes the clock)
    if (S.dir.pressure < 0.85 && S.d.stab < 40 && rnd(S) < 0.05) {
      const b = lowestBloc(S); if (b) { b.stab += 7; S.pc = Math.min(60, S.pc + 4); log(S, 'info', pick(S, D.NEWS.relief).replace('{b}', D.BLOCS[b.i].name)); }
    }
  }
  function doDirector(S) {
    const dir = S.dir, T = S.turn / S.doomTurn, P = shipProgress(S);
    const lead = P - (T * 0.9 - 0.08) + 0.15 * (S.st.defl / 100);
    let tgt = 1; if (lead > 0.12 && S.d.stab > 45) tgt = 1.3; else if (lead < -0.2 || S.d.stab < 32) tgt = 0.7;
    dir.pressure += (tgt - dir.pressure) * 0.1; dir.lead = lead;
  }
  function doTreaty(S) {
    const t = S.treaty;
    if (t.state === 'signed') {
      if (S.d.joinedStab < 28 || S.d.joinedN < 4) t.strain++; else t.strain = Math.max(0, t.strain - 1);
      if (t.strain >= 6) { t.state = 'broken'; t.strain = 0; log(S, 'bad', 'THE TREATY OF EXODUS BREAKS. Pooled output and the extra launch capacity are gone until you sign again.'); for (const b of S.blocs) b.trust -= 6; }
    }
    S.pc = clamp(S.pc + S.d.pcInc, 0, 60);
  }
  function checkEnd(S) {
    if (S.over) return;
    if (S.st.defl >= 100) { finish(S, 'stayer'); return; }
    if (S.d.stab < 10) S.lowStab++; else S.lowStab = 0;
    if (S.lowStab >= 4 || S.d.collapsedShare >= 0.6) { finish(S, 'collapse'); return; }
    if (S.turn >= S.doomTurn) { boarding(S, false); return; }
    // time bought by deflection: the clock moves back (cap 3 years)
    const ext = Math.min(12, Math.floor(S.st.defl / 10));
    if (ext > S.ext) { S.doomTurn += ext - S.ext; log(S, 'good', 'Deflection buys time: the impact date moves back ' + (ext - S.ext) + ' quarter(s).'); S.ext = ext; }
  }

  /* ---------- player actions on blocs ---------- */
  const ACTION = {
    persuade: { name: 'Persuade', pc: 3, ind: 0, mat: 0, tip: 'Send envoys. Raises trust if it works; a clumsy visit lowers it.' },
    fund:     { name: 'Fund', pc: 1, ind: 15, mat: 0, tip: 'Pay for relief and clinics: stability up, trust up, scars heal.' },
    trade:    { name: 'Trade', pc: 2, ind: 0, mat: 6, tip: 'Swap goods for its raw materials. A little trust, and Materials in hand.' },
    pressure: { name: 'Pressure', pc: 3, ind: 0, mat: 0, tip: 'Demand a surge of output for four quarters. Trust and stability fall.' }
  };
  function blocAction(S, kind, i) {
    const a = ACTION[kind], b = S.blocs[i]; if (!a || !b) return { ok: false, msg: 'No such action' };
    if (b.collapsed) return { ok: false, msg: D.BLOCS[i].name + ' has collapsed' };
    if (b.cd > 0) return { ok: false, msg: 'Wait a quarter before another visit' };
    if (S.pc < a.pc) return { ok: false, msg: 'Needs ' + a.pc + ' Political Capital' };
    if (S.mat < a.mat) return { ok: false, msg: 'Needs ' + a.mat + ' Materials' };
    S.pc -= a.pc; S.mat -= a.mat; S.indCommit += a.ind; b.cd = 1; b.neglect = Math.max(0, b.neglect - 4); S.stat.actions++;
    const nm = D.BLOCS[i].name; let msg = '';
    if (kind === 'persuade') {
      const p = clamp(0.6 + 0.04 * uOf(S, 'crisis') + 0.003 * (S.fac[D.BLOCS[i].lean].sup - 50) - 0.002 * (b.trust - 50), 0.25, 0.9);
      if (rnd(S) < p) { const g = 8 + rnd(S) * 5; b.trust = Math.min(100, b.trust + g); msg = nm + ': envoys are heard. Trust +' + Math.round(g) + '.'; }
      else { b.trust -= 2; msg = nm + ': the visit goes badly. Trust -2.'; }
    } else if (kind === 'fund') {
      b.stab = Math.min(100, b.stab + 7); b.trust = Math.min(100, b.trust + 4); b.scar *= 0.8; b.funded++; b.ind = Math.min(D.BLOCS[i].ind * 1.4, b.ind + 0.12);
      msg = nm + ': relief funds arrive. Stability +7, trust +4.';
    } else if (kind === 'trade') {
      const g = Math.round(D.BLOCS[i].mat * 2.4 + 6); S.mat += g; b.trust = Math.min(100, b.trust + 2); S.corp += 1.5; msg = nm + ': trade brings ' + g + ' Materials.';
    } else {
      b.surge = 4; b.trust -= 9; b.stab -= 5; b.press += 4; msg = nm + ': ordered to surge. Output up for four quarters; trust -9, stability -5.';
      if (b.trust < 25 && rnd(S) < 0.3) { b.stab -= 8; msg += ' Workers strike.'; }
    }
    derive(S); return { ok: true, msg };
  }
  function proposeTreaty(S) {
    const t = S.treaty, d = S.d;
    if (t.state === 'signed') return { ok: false, msg: 'Already in force' };
    if (S.pc < 25) return { ok: false, msg: 'Needs 25 Political Capital' };
    if (d.joinedN < 6) return { ok: false, msg: 'Needs 6 joined blocs (now ' + d.joinedN + ')' };
    if (d.joinedShare < 0.25) return { ok: false, msg: 'Joined blocs must hold 25% of the world population (now ' + Math.round(d.joinedShare * 100) + '%)' };
    if (d.joinedStab < 38) return { ok: false, msg: 'Joined blocs must average stability 38 (now ' + Math.round(d.joinedStab) + ')' };
    S.pc -= 25; t.state = 'signed'; t.since = S.turn; t.strain = 0;
    for (const b of S.blocs) if (!b.collapsed) { b.trust = Math.min(100, b.trust + 4); }
    log(S, 'good', 'THE TREATY OF EXODUS IS SIGNED. Joined blocs pool their output; launch capacity rises by half.'); derive(S);
    return { ok: true, msg: 'Treaty signed' };
  }

  /* ---------- choice events ---------- */
  function applyFx(S, fx, k) {
    k = k == null ? 1 : k;
    if (fx.pc) S.pc = clamp(S.pc + fx.pc * k, 0, 60);
    if (fx.ind) { if (fx.ind > 0) S.growPool += fx.ind * k; else S.indCommit += -fx.ind * k; }
    if (fx.mat) S.mat = Math.max(0, S.mat + fx.mat * k);
    if (fx.stab) for (const b of S.blocs) if (!b.collapsed) b.stab = clamp(b.stab + fx.stab * k, 0, 100);
    if (fx.trust) for (const b of S.blocs) if (!b.collapsed) b.trust = clamp(b.trust + fx.trust * k, 0, 100);
    if (fx.fac) for (const f in fx.fac) S.fac[f].sup = clamp(S.fac[f].sup + fx.fac[f] * k, 0, 100);
    if (fx.policy && fx.policy.selection) { S.policy.selection = fx.policy.selection; S.policy.chosen = true; }
    if (fx.hold) { S.hold = Math.max(S.hold, fx.hold); S.holdLaunch = false; }
    if (fx.risk) S.riskTurns = Math.max(S.riskTurns, fx.risk);
    if (fx.kp) { const a = S.active[0]; if (a) { S.know[a.id].p += fx.kp * k; } }
    if (fx.deflect) S.st.defl = Math.min(100, S.st.defl + fx.deflect);
    if (fx.bunker) S.st.bunkerP += fx.bunker;
    if (fx.worst) { const b = lowestBloc(S); if (b) { if (fx.worst.trust) b.trust = clamp(b.trust + fx.worst.trust * k, 0, 100); if (fx.worst.stab) b.stab = clamp(b.stab + fx.worst.stab * k, 0, 100); } }
    if (fx.best) { const b = highestBloc(S); if (b) { if (fx.best.trust) b.trust = clamp(b.trust + fx.best.trust * k, 0, 100); if (fx.best.stab) b.stab = clamp(b.stab + fx.best.stab * k, 0, 100); } }
    if (fx.rushNext) { const t = S.queue.find((x) => S.proj[x].on && S.proj[x].stage !== 'done'); if (t) { S.proj[t].rushed = true; S.proj[t].made = Math.min(1, S.proj[t].made + 0.25); S.proj[t].test = false; } }
  }
  function resolveEvent(S, opt) {
    const p = S.pending; if (!p) return { ok: false };
    const ev = D.EVENTS[p.id], o = ev.options[opt]; if (!o) return { ok: false };
    applyFx(S, o.fx); S.pending = null; S.stat.decisions++;
    log(S, 'info', ev.title + ': ' + o.label + '.'); derive(S);
    return { ok: true };
  }

  /* ---------- Boarding Day and the Ark Manifest ---------- */
  function intel(S) {
    const u = (id) => eu(S, id) / 4;
    return {
      atmosphere: clamp(0.30 * u('coron') + 0.45 * u('spectro') + 0.2 * u('interf') + 0.1 * u('ao'), 0, 1),
      field: clamp(0.18 * u('spectro') + 0.5 * u('interf') + 0.12 * u('rv') + 0.12 * u('ao') + 0.1 * u('transit'), 0, 1),
      flare: clamp(0.28 * u('rv') + 0.3 * u('transit') + 0.2 * u('ao') + 0.22 * u('interf'), 0, 1),
      water: clamp(0.45 * u('spectro') + 0.25 * u('coron') + 0.15 * u('transit') + 0.2 * u('interf'), 0, 1),
      rotation: clamp(0.5 * u('rv') + 0.3 * u('transit') + 0.2 * u('ao'), 0, 1)
    };
  }
  function diversity(S, count) {
    const pol = S.policy.selection, pf = pol === 'lottery' ? 1.0 : pol === 'mixed' ? 0.92 : 0.80;
    let div = (1 - Math.exp(-count / 6000)) * pf;
    if (S.proj.embryo.stage === 'done') div += 0.07 + 0.05 * (S.proj.embryo.tested ? 1 : 0.5) + 0.01 * uOf(S, 'embryo');
    div += 0.01 * uOf(S, 'gene') + 0.002 * S.cargo.embryos / 10 * 5;
    return clamp(div, 0.15, 0.98);
  }
  function cultureTrust(S) { return clamp(0.5 * S.d.stab + 0.25 * S.d.facAvg + 4 * uOf(S, 'justice') + 2 * uOf(S, 'select') - 8 * S.policy.changed, 0, 100); }
  function factionShares(S) {
    const pol = S.policy.selection, m = { stayers: 0.3, leavers: 1.3, lotterists: 1, meritists: 1, corporates: 1, faith: 1 };
    if (pol === 'merit') Object.assign(m, { meritists: 2.2, corporates: 1.5, lotterists: 0.5, faith: 0.6 }); else if (pol === 'lottery') Object.assign(m, { lotterists: 1.8, faith: 1.3, meritists: 0.6, corporates: 0.7 });
    const o = {}; let s = 0; for (const f of D.FAC_IDS) { o[f] = S.fac[f].w * m[f] * (0.5 + S.fac[f].sup / 100); s += o[f]; }
    for (const f of D.FAC_IDS) o[f] = Math.round(o[f] / s * 1000) / 1000;
    return o;
  }
  function earthStatus(S) { return S.st.defl >= 100 ? 'saved' : (S.st.defl >= 45 || S.st.bunker + S.st.weather >= 5) ? 'scarred' : 'lost'; }
  function buildManifest(S, o) {
    const g = S.design, st = shipStats(S), pol = S.policy.selection;
    const stab = S.d.stab, rate = clamp(0.45 + 0.5 * stab / 100 + 0.04 * uOf(S, 'select') + 0.03 * uOf(S, 'justice') - 0.1 * S.d.collapsedShare, 0.3, 1.0);
    const count = Math.round(g.crew * rate / 10) * 10;
    // reliability: weighted geometric mean of module reliability; hidden faults and missing modules lower it for real
    let rel = 1, relPaper = 1; const faults = []; let tested = 0, untested = 0;
    for (const t of D.MODULE_ORDER) {
      const M = D.MODULES[t], P = S.proj[t];
      if (t === 'spin' && !(g.spin && P.on)) continue; if (!M.required && !P.on) continue;
      let r = relBase(S, t), done = P.stage === 'done'; if (P.tested) r = Math.min(0.99, r + 0.05);
      let rp = r; if (!done) { r *= 0.45; rp = r; }
      if (done && P.tested) tested++; else if (done) untested++;
      if (done && !P.tested && P.fault) { r *= RELY_FAULT; faults.push(t); }
      rel *= Math.pow(r, M.w / 0.5); relPaper *= Math.pow(rp, M.w / 0.5);
    }
    const knowledge = {}; for (const n of D.NODES) knowledge[n.id] = S.know[n.id].u;
    const spinOk = g.spin && S.proj.spin.stage === 'done';
    const ship = { name: 'Ark', hull: uOf(S, 'composite') >= 2 ? 'composite' : 'alloy', drive: D.DRIVES[g.drive].name, shielding: ['dust', 'dust + thin field', 'dust + magnetic', 'heavy dust + magnetic'][g.shield],
      spin_gravity: spinOk, reactors: g.reactors, cruise_c: Math.round(st.cruise * 1000) / 1000, trip_years: Math.round(st.trip), reliability: Math.round(clamp(rel, 0.05, 1) * 1000) / 1000,
      mass_t: Math.round(st.mass * 1000), hidden_faults: faults, paper_reliability: Math.round(clamp(relPaper, 0.05, 1) * 1000) / 1000, modules_tested: tested, modules_untested: untested };
    const cul = cultureTrust(S);
    const m = {
      v: 1, origin: 'part1', kind: 'part1', outcome: o,
      population: { count, young: pol === 'merit' ? 0.22 : pol === 'lottery' ? 0.32 : 0.28, adult: pol === 'merit' ? 0.68 : pol === 'lottery' ? 0.5 : 0.58, old: pol === 'merit' ? 0.10 : pol === 'lottery' ? 0.18 : 0.14 },
      genetic_diversity: Math.round(diversity(S, count) * 1000) / 1000, ship, knowledge,
      cargo: Object.assign({}, S.cargo), 
      culture: { governance: pol === 'lottery' ? 'assembly' : pol === 'merit' ? 'technocracy' : 'council', trust: Math.round(cul), factions: factionShares(S) },
      proxima_intel: intel(S), earth_status: earthStatus(S), ship_condition: { hull: 1, systems: 1 },
      log: ['Boarding Day, ' + dateStr(S.turn) + ': ' + count + ' people, ' + ship.drive + ', ' + ship.trip_years + ' years to Proxima.']
    };
    for (const k in m.proxima_intel) m.proxima_intel[k] = Math.round(m.proxima_intel[k] * 1000) / 1000;
    m.paper = { relPaper: ship.paper_reliability };
    return m;
  }
  function boarding(S, early) {
    const v = viable(S);
    if (!v.minimum) { finish(S, 'collapse', early ? 'The ship is not ready to leave.' : 'The date arrived and there was no ship.'); return; }
    const m = buildManifest(S, 'ark');
    const flaws = [], serious = [];
    const missing = D.MODULE_ORDER.filter((t) => D.MODULES[t].required && S.proj[t].stage !== 'done');
    for (const t of missing) serious.push('The ' + D.MODULES[t].name.toLowerCase() + ' was not finished: the Ark leaves without it.');
    if (m.ship.reliability < 0.55) serious.push('Ship reliability is only ' + Math.round(m.ship.reliability * 100) + '%.');
    if (m.genetic_diversity < 0.45) serious.push('Genetic diversity is thin (' + Math.round(m.genetic_diversity * 100) + '%).');
    if (m.population.count < 2000) serious.push('Only ' + m.population.count + ' people could board.');
    if (!m.ship.spin_gravity) flaws.push('No spin gravity: bones and hearts will weaken on the way.');
    if (m.ship.trip_years > 100) flaws.push('The trip takes ' + m.ship.trip_years + ' years: many generations.');
    if (m.culture.trust < 30) flaws.push('The crew does not trust its leaders.');
    if (m.ship.modules_untested > 2) flaws.push(m.ship.modules_untested + ' modules were never tested.');
    const quality = 0.35 * m.ship.reliability + 0.25 * m.genetic_diversity + 0.15 * Math.min(1, m.population.count / 8000) + 0.10 * (m.ship.spin_gravity ? 1 : 0.4) + 0.15 * Math.min(1, m.culture.trust / 70);
    const full = serious.length === 0 && quality >= 0.70;
    m.outcome = full ? 'ark_full' : 'ark_comp';
    S.result = { outcome: m.outcome, early: !!early, flaws: serious.concat(flaws), serious, quality, manifest: m, date: dateStr(S.turn) };
    S.over = m.outcome; log(S, full ? 'good' : 'warn', 'BOARDING DAY. ' + (full ? 'The Ark departs.' : 'The Ark departs with flaws.'));
  }
  function boardNow(S) {
    if (S.over) return { ok: false };
    const v = viable(S); if (!v.minimum) return { ok: false, msg: 'Hull, reactor and drive must be installed first' };
    if (S.pending) return { ok: false, msg: 'Answer the decision first' };
    boarding(S, true); return { ok: true };
  }
  function finish(S, kind, why) {
    S.over = kind;
    if (kind === 'stayer') {
      const mm = buildManifest(S, 'stayer'); mm.population.count = 800; mm.outcome = 'stayer'; mm.earth_status = 'saved';
      S.result = { outcome: 'stayer', flaws: [], serious: [], quality: 0, manifest: mm, date: dateStr(S.turn) };
      log(S, 'good', 'THE SHOWER IS TURNED. The last impactor has nudged the comets away from Earth.');
    } else {
      S.result = { outcome: 'collapse', flaws: [why || (S.lowStab >= 4 ? 'The coalition fell apart: governments across the world stopped answering.' : 'Too much of the world collapsed.')], serious: [], quality: 0, manifest: null, date: dateStr(S.turn) };
      log(S, 'bad', 'COLLAPSE. The coalition fails. Nothing leaves.');
    }
  }

  /* ---------- advice (the "Now" plate) ---------- */
  function advisories(S) {
    const d = S.d, out = [];
    if (S.over) return [{ k: 'info', m: 'The part is over.' }];
    if (S.pending) out.push({ k: 'warn', m: 'A decision is waiting: ' + D.EVENTS[S.pending.id].title + '.' });
    if (!S.active.length) out.push({ k: 'warn', m: 'No research is running. Pick nodes on the Knowledge Map: ' + Math.round(d.kp) + ' KP a quarter are going to waste.' });
    if (d.stab < 35) out.push({ k: 'bad', m: 'World stability is ' + Math.round(d.stab) + '. Raise Welfare, fund the weakest blocs, or the coalition falls.' });
    if (d.enRatio < 0.9) out.push({ k: 'warn', m: 'Energy is short (' + Math.round(d.enRatio * 100) + '% of demand). Output is cut. Build the power grid.' });
    if (d.hcF < 0.8) out.push({ k: 'warn', m: 'Not enough specialists: work runs at ' + Math.round((0.5 + 0.5 * d.hcF) * 100) + '%. Build schools or run fewer projects at once.' });
    if (S.earth.food < 40) out.push({ k: 'bad', m: 'Food and water are low (' + Math.round(S.earth.food) + '). Hunger will break blocs.' });
    if (S.treaty.state !== 'signed' && d.joinedN >= 6 && d.joinedShare >= 0.25 && d.joinedStab >= 38 && S.pc >= 25) out.push({ k: 'good', m: 'The Treaty of Exodus can be signed now.' });
    if (S.treaty.state === 'broken') out.push({ k: 'warn', m: 'The Treaty has broken. Win trust back, then sign again.' });
    const ready = D.MODULE_ORDER.filter((t) => !S.proj[t].on && modReq(S, t).ok && D.MODULES[t].required);
    if (ready.length) out.push({ k: 'info', m: 'Ready to queue: ' + ready.map((t) => D.MODULES[t].name).join(', ') + '.' });
    if (uOf(S, 'launch') < 1) out.push({ k: 'info', m: 'Nothing can be lifted until Reusable launch reaches Theory.' });
    if (S.asmBlocked) out.push({ k: 'warn', m: 'Parts wait in orbit: Orbital assembly is needed to put them together.' });
    const v = viable(S); if (v.full && !S.over) out.push({ k: 'good', m: 'Every required module is installed. You can board now, or use the time to test and load cargo.' });
    const left = d.remain; if (left <= 24 && !v.full) out.push({ k: 'bad', m: 'The impact date is ' + left + ' quarters away and the Ark is ' + Math.round(shipProgress(S) * 100) + '% ready.' });
    if (!out.length) out.push({ k: 'info', m: 'Nothing urgent. Keep research, projects and stability moving.' });
    return out;
  }

  /* ---------- create, restore ---------- */
  function blankProj() { return { on: false, stage: 'idle', made: 0, lifted: 0, left: 0, test: false, tested: false, fault: false, faultFound: false, rushed: false }; }
  function hide(S) { Object.defineProperty(S, 'd', { value: {}, writable: true, enumerable: false, configurable: true }); }
  function create(o) {
    o = o || {};
    const pkg = D.PACKAGES[o.pkg || 'standard'] || D.PACKAGES.standard;
    const diff = D.DIFF[pkg.diffs ? (o.difficulty || 'standard') : pkg.difficulty];
    const years = pkg.years || diff.years, seed = (o.seed | 0) || 1;
    const S = {
      v: 1, seed, rngState: (Math.imul(seed, 2654435761) ^ 0x9e3779b9) | 0, pkg: pkg.id, diff: diff.id,
      turn: 0, total: years * TPY, doomTurn: years * TPY, ext: 0, over: null, result: null, pending: null, evLast: {},
      world: { econ: 1, sci: 1, hazard: 1 }, blocs: null, know: {}, active: [], alloc: { ship: 40, stayer: 15, growth: 25, welfare: 20 }, focus: { growth: 'auto', stayer: 'deflect' },
      infra: {}, growPool: 0, indCommit: 0, mat: pkg.mats, pc: pkg.pc, tempo: 1, hold: 0, holdLaunch: false, riskTurns: 0, corp: 0, lowStab: 0,
      st: { bunker: 0, weather: 0, defl: 0, bunkerP: 0, weatherP: 0 }, earth: { soot: 0, food: 82 },
      proj: {}, queue: [], design: { crew: 10000, drive: 'pulse', shield: 1, spin: true, reactors: 3 }, cargo: { seeds: 20, embryos: 10, machines: 30, archives: 20, materials: 20 },
      policy: { selection: 'mixed', chosen: false, changed: 0 }, fac: {}, treaty: { state: pkg.treaty ? 'signed' : 'none', since: 0, strain: 0 }, dir: { pressure: 1, lead: 0 },
      log: [], flashes: [], hist: [], spent: { ship: 0, stayer: 0, growth: 0 }, lastShipI: 0, liftedNow: 0, kpIdle: 0, asmBlocked: false,
      stat: { levels: 0, breakthroughs: 0, impacts: 0, collapses: 0, accidents: 0, faultsFound: 0, actions: 0, decisions: 0, lifted: 0 }
    };
    hide(S);
    S.world = { econ: 0.8 + rnd(S) * 0.4, sci: 0.76 + rnd(S) * 0.44, hazard: 0.8 + rnd(S) * 0.5 };   // a different world for each seed (TUNING)
    S.blocs = initBlocs(S);
    for (const n of D.NODES) S.know[n.id] = { u: (pkg.know[n.id] || 0), p: 0, rush: false, rushed: 0 };
    for (const k of D.INFRA_ORDER) S.infra[k] = pkg.infra[k] || 0;
    for (const t of D.MODULE_ORDER) S.proj[t] = blankProj();
    let wt = 0; for (const f of D.FAC_IDS) { let w = 0; D.BLOCS.forEach((b) => { w += Math.sqrt(b.pop) * (b.lean === f ? 1 : b.lean2 === f ? 0.5 : 0); }); S.fac[f] = { sup: 50, w }; wt += w; }
    for (const f of D.FAC_IDS) S.fac[f].w = Math.round(S.fac[f].w / wt * 1000) / 1000;
    const bonus = pkg.trustBonus || 0; for (const b of S.blocs) { b.trust += bonus; b.joined = b.trust >= JOIN_AT; }
    if (pkg.noStayer) { S.alloc = { ship: 60, stayer: 0, growth: 20, welfare: 20 }; }
    if (pkg.id === 'lastdecade') S.alloc = { ship: 55, stayer: 10, growth: 15, welfare: 20 };
    if (pkg.id === 'blueprint') { S.design.drive = 'fusion'; S.design.shield = 2; }
    derive(S);
    log(S, 'info', 'Turn 0, ' + dateStr(0) + '. The first dangerous impact falls in ' + years + ' years. Build, or shelter, or both.');
    return S;
  }
  function restore(S) { hide(S); if (!R._nb) neighbours(0); derive(S); return S; }

  /* ---------- the public step ---------- */
  function step(S) {
    if (S.over) return { over: true };
    if (S.pending) return { blocked: true };
    derive(S); S.flashes = S.flashes.filter((f) => f.t >= S.turn - 1);
    doResearch(S); doIndustry(S); doLaunch(S); doAssembly(S); doBlocs(S); doFactions(S); doFood(S); doTreaty(S); doEvents(S); doDirector(S);
    if (!S.stat.readyAt && viable(S).full) S.stat.readyAt = S.turn + 1;
    S.hist.push([S.turn, Math.round(S.d.stab), Math.round(S.d.kp), Math.round(S.d.ind), Math.round(shipProgress(S) * 100), Math.round(S.st.defl)]); if (S.hist.length > 400) S.hist.shift();
    S.turn++; derive(S); checkEnd(S);
    return { ok: true };
  }
  function run(S, n) { for (let i = 0; i < n && !S.over; i++) { const r = step(S); if (r.blocked) break; } }

  Object.assign(R, { D, create, restore, step, run, derive, rnd, log, dateStr, dateOf, uOf, eu, nodeCost, canResearch, labSlots, setResearch, setWeight, setRush,
    driveAvailable, modMass, shipStats, designIssues, setDesign, massBudget, modReq, projInfo, projProgress, shipProgress, viable, queueModule, unqueueModule, moveModule, setTest,
    testTurns, asmTurns, maxParallel, infraCost, buyInfra, cargoCap, buyCargo, setAlloc, setAllocAll, setFocus, setTempo, setPolicy, blocAction, ACTION, proposeTreaty, resolveEvent,
    boardNow, advisories, riskNow, relBase, faultChance, intel, diversity, cultureTrust, buildManifest, neighbours, facAvg, isru, JOIN_AT, LEAVE_AT, SEL_LEAD, lowestBloc, blocEff, KP_SCALE });
  root.ExodusRules = R;
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
