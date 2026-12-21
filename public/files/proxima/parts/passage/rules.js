/* PROXIMA II: Passage. The rules. DOM-free, seeded, resumable (the whole state S is plain JSON; the random generator state lives in S.rs).
   The UI only reads S and calls the functions below. Constants are labelled MODEL (a game assumption), TUNING (balance only) or SOURCE (design doc).
   Time: one step is a quarter of a year (4 sub-steps per year); the player acts between steps. See MECHANICS.md for the numbers. */
(function (root) {
  'use strict';
  const D = root.PassageData || require('./data.js');
  const Manifest = root.Manifest || (typeof require !== 'undefined' ? require('../../core/manifest.js') : null);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const round1 = (x) => Math.round(x * 10) / 10;

  /* ---------- random: mulberry32, state kept in S.rs so a saved game resumes the same sequence ---------- */
  function rnd(S) { const a = (S.rs = (S.rs + 0x6D2B79F5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const rint = (S, a, b) => a + Math.floor(rnd(S) * (b - a + 1));
  const pick = (S, arr) => arr[Math.floor(rnd(S) * arr.length) % arr.length];
  function shuffle(S, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function wpick(S, items, wf) { let tot = 0; for (const x of items) tot += wf(x); let r = rnd(S) * tot; for (const x of items) { r -= wf(x); if (r <= 0) return x; } return items[items.length - 1]; }

  /* ---------- TUNING ---------- */
  const T = {
    WP_PER_Q: 4, WP_CAP: 12,                         // TUNING: investigation watch points gained per quarter and the most you can bank
    AGE_WEAR: [0.95, 4.4],                           // TUNING: wear multiplier from launch to arrival (0.95 + 4.4 x share of trip)
    REL_BASE: 0.55, REL_SLOPE: 0.4,                  // TUNING: wear x (0.55 + (1 - reliability) x 0.4)
    WEAR_FLOOR: 0.55,                                // TUNING: a battered system wears slower (wear x (0.55 + 0.45 x dial/100)), so decline is not a cliff
    DIAL_CEIL: 115,                                  // TUNING: repair slows as a dial nears 100 (x(1 - dial/115))
    SPARE_USE: 0.28,                                 // TUNING: spares burnt per point of repair done
    SPARE_FAB: 0.9, SPARE_FAB_ENG: 0.35,             // TUNING: spares made per quarter, plus per unit of engineering effort
    RESEARCH_K: 0.34,                                // TUNING: research points per quarter per unit of department effort
    ORDER_BASE: 82,                                  // TUNING: order a calm, fed, fairly governed ship settles at before penalties
    EVENT_P: 0.5,                                    // TUNING: chance of an event each quarter
    FOOD_PROD: 2.9, FOOD_CONS: 2.9, FOOD_SPOIL: 0.03,// TUNING: food stock dynamics
    CAP_HEADROOM: 1.28,                              // MODEL: the ship was built for 28% more people than it left with
    BURN_NEED: 100, BURN_DRIVE: 5.2, BURN_SAIL: 3.5, BURN_FUEL: 2.6, // TUNING: braking needed, rate per quarter at full power, fuel per quarter
    ARRIVE_GOOD: 88, ARRIVE_CAPTURE: 58              // TUNING: braking share for a clean orbit, and the least for a late capture
  };
  const SYS = {                                      // MODEL: wear W per quarter at start, K repair per unit of department effort, Understanding nodes that relieve wear
    power: { W: 1.0, K: { eng: 2.6 }, kn: ['reactor', 'fusion'], tech: [['d1', 0.2]] },
    life: { W: 1.1, K: { eng: 1.0, agro: 1.4 }, kn: ['hydro', 'loop', 'algae'], tech: [['e3', 0.2]] },
    hull: { W: 0.9, K: { sec: 1.8, eng: 0.8 }, kn: ['dust', 'alloy'], tech: [['h2', 0.2]] },
    shield: { W: 0.7, K: { sec: 1.0, eng: 1.0 }, kn: ['mag', 'dust'], tech: [['h3', 0.25]] },
    drive: { W: 0.5, K: { eng: 1.0, nav: 1.0 }, kn: ['fusion', 'pulse', 'ntr'], tech: [['d2', 0.3]] }
  };
  const SYS_IDS = ['power', 'life', 'hull', 'shield', 'drive'];
  const TECH_CLUES = { a1: ['A1', 'Da'], a2: ['C1a', 'C1b'], n1: ['B1a', 'Dc'], a3: [] };   // MODEL: tools that find a clue by themselves
  const ROOM_HOME = { archivist: 'archive', navapp: 'bridge', engineer: 'ring', comms: 'bridge', elder: 'ring', medic: 'medbay' };
  const DEPT_HOME = { eng: 'ring', agro: 'garden', med: 'medbay', sec: 'ring', edu: 'ring', arc: 'archive', nav: 'bridge' };

  /* ---------- small readers ---------- */
  const has = (S, id) => !!S.tech[id];
  const techPower = (S, id) => (S.tech[id] ? (S.flaw[id] ? 0.5 : 1) : 0);
  const know = (S, id) => S.know[id] || 0;
  function actOf(S, year) { const y = year == null ? S.year : year; for (let i = 4; i >= 0; i--) if (y >= Math.round(D.ACT_FRAC[i] * S.trip)) return i; return 0; }
  const burnStart = (S) => S.trip - D.BURN_YEARS;
  const inBurn = (S) => S.year >= burnStart(S);
  function leadSkill(S, d) {
    const id = S.lead[d]; const c = id != null && S.crew.find((x) => x.id === id && x.alive && !x.jailed);
    return c ? c.skill * (c.dept === d ? 1 : 0.65) : 0.3;
  }
  function effort(S, d) {
    const pts = S.alloc[d] || 0, shift = [0.8, 1, 1.25][S.policy.shifts];
    const auto = 1 + 0.025 * (know(S, 'robot') + know(S, 'repair') + know(S, 'ai'));
    const draw = 1 - 0.25 * S.proj.filter((p) => D.BRANCHES[D.TREE_BY_ID[p.id].branch].dept === d).length;
    return pts * (0.6 + 0.4 * leadSkill(S, d)) * shift * auto * Math.max(0.25, draw) * (1 - S.fatigue / 220);
  }
  const effAll = (S) => { const e = {}; for (const d of D.DEPT_IDS) e[d] = effort(S, d); return e; };
  const capacity = (S) => S.pop0 * T.CAP_HEADROOM * (0.5 + 0.5 * S.dials.life / 100) * (0.75 + 0.25 * S.dials.power / 100);
  const sysAvg = (S) => (S.dials.power + S.dials.life + S.drive + S.dials.shield) / 4;
  const shown = (S, k) => clamp(S.dials[k] + (S.lie[k] || 0), 0, 100);           // a hidden hand can smooth the readings (Truth A)

  /* ---------- log ---------- */
  function log(S, kind, msg) { S.log.push({ y: S.year, q: S.q, kind, msg }); if (S.log.length > 400) S.log.splice(0, 100); }

  /* ---------- effects (the same keys are shown as stakes chips) ---------- */
  const DIAL_KEYS = ['power', 'life', 'hull', 'order', 'food', 'shield'];
  function applyFx(S, fx, ctx) {
    if (!fx) return;
    for (const k of Object.keys(fx)) {
      const v = fx[k];
      if (DIAL_KEYS.includes(k)) S.dials[k] = clamp(S.dials[k] + v, 0, 100);
      else if (k === 'drive') S.drive = clamp(S.drive + v, 0, 100);
      else if (k === 'fuel') S.fuel = clamp(S.fuel + v, 0, 100);
      else if (k === 'spares') S.spares = clamp(S.spares + v, 0, 100);
      else if (k === 'legit') S.legit = clamp(S.legit + v, 0, 100);
      else if (k === 'rumour') S.rumour = clamp(S.rumour + v, 0, 100);
      else if (k === 'health') S.health = clamp(S.health + v, 0, 100);
      else if (k === 'div') S.div = clamp(S.div + v, 0, 1);
      else if (k === 'pop') { const d = S.pop * v; S.pop = Math.max(0, S.pop + d); if (d < 0) { S.tally.deaths += -d; killNamed(S, -v); } }
      else if (k === 'rp') S.rpBank += v;
      else if (k === 'dread') S.inv.dread = clamp(S.inv.dread + v, 0, 100);
      else if (k === 'courseErr') S.myst.courseErr = clamp(S.myst.courseErr + v, 0, 100);
      else if (k === 'fac') for (const f of Object.keys(v)) S.fac[f].g = clamp(S.fac[f].g + v[f], 0, 100);
      else if (k === 'clue') findClue(S, v, 'event');
    }
  }
  function killNamed(S, frac) {                         // a share of the population lost takes some named citizens with it
    for (const c of S.crew) if (c.alive && !c.keep && rnd(S) < frac * 1.6) { c.alive = false; c.fate = 'died'; }
    reassignLeads(S);
  }
  /* stakes shown on a choice: a list of {k, v, label} computed from the numbers the rules will apply */
  const CHIP = { power: 'Power', life: 'Life support', hull: 'Hull', order: 'Order', food: 'Food', shield: 'Shielding', drive: 'Drive', fuel: 'Fuel', spares: 'Spares', legit: 'Legitimacy', rumour: 'Rumours', health: 'Health', pop: 'Crew', rp: 'Research', div: 'Diversity', dread: 'Dread', courseErr: 'Course error' };
  function chips(fx) {
    const out = [];
    if (!fx) return out;
    for (const k of Object.keys(fx)) {
      if (k === 'fac' || k === 'clue') { if (k === 'clue') out.push({ k, v: 1, label: 'A lead' }); continue; }
      const v = fx[k]; const txt = k === 'pop' ? (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%' : k === 'div' ? (v > 0 ? '+' : '') + v.toFixed(2) : (v > 0 ? '+' : '') + Math.round(v);
      // for these, a rise is bad: rumours, dread, course error
      const goodUp = !(k === 'rumour' || k === 'dread' || k === 'courseErr');
      out.push({ k, v: goodUp ? v : -v, label: CHIP[k] + ' ' + txt });
    }
    return out;
  }

  /* ---------- creation ---------- */
  function hashSeed(n) { let h = (n | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) | 0; }
  function makeName(S, used, first) {
    for (let i = 0; i < 40; i++) { const n = (first || pick(S, D.FIRST)) + ' ' + pick(S, D.LAST); if (!used.has(n)) { used.add(n); return n; } }
    return (first || pick(S, D.FIRST)) + ' ' + pick(S, D.LAST) + ' ' + rint(S, 2, 9);
  }
  function newCitizen(S, o) {
    const used = new Set(S.crew.map((c) => c.name));
    const age = o.age != null ? o.age : 18;
    const c = {
      id: S.nextId++, name: makeName(S, used, o.first), born: S.year - age, dept: o.dept || pick(S, D.DEPT_IDS), skill: clamp(0.2 + rnd(S) * 0.7 + (o.skillBonus || 0), 0.1, 0.98),
      faction: o.faction || wpick(S, D.FACTION_IDS, (f) => (S.fac[f] ? S.fac[f].share : 0.1) + 0.02), trait: pick(S, D.TRAITS),
      loy: clamp(o.loy != null ? o.loy : S.legit * 0.6 + rnd(S) * 40, 5, 98), role: o.role || null, alive: true, jailed: false, fate: null, cell: false, leader: false, sus: false, talked: 0, cool: 0, confessed: false, keep: !!o.keep,
      home: o.home || null
    };
    c.home = c.home || (c.role ? ROOM_HOME[c.role] : DEPT_HOME[c.dept]);
    if (rnd(S) < 0.18 && !c.role) c.home = pick(S, ['ring', 'garden', 'medbay', 'bridge', 'archive']);
    S.crew.push(c); return c;
  }
  function pickAge(S) { const r = rnd(S); return r < 0.3 ? rint(S, 18, 30) : r < 0.6 ? rint(S, 31, 45) : r < 0.85 ? rint(S, 46, 60) : rint(S, 61, 80); }
  function reassignLeads(S) {
    for (const d of D.DEPT_IDS) {
      const cur = S.crew.find((c) => c.id === S.lead[d]);
      if (cur && cur.alive && !cur.jailed) continue;
      let best = null, bs = -1;
      for (const c of S.crew) { if (!c.alive || c.jailed || c.cell && c.leader) continue; const s = c.skill * (c.dept === d ? 1 : 0.5) + (Object.values(S.lead).includes(c.id) ? -1 : 0); if (s > bs) { bs = s; best = c; } }
      S.lead[d] = best ? best.id : null;
    }
  }

  function chooseTruth(S, man) {
    const f = man.culture.factions || {}, k = man.knowledge, w = {};
    for (const t of D.TRUTH_IDS) w[t] = D.TRUTHS[t].weight;
    if ((k.ai || 0) >= 3) w.A *= 1.5;
    if (man.culture.trust < 45) { w.B1 *= 1.4; w.B2 *= 1.4; }
    if (man.earth_status === 'lost') w.C1 *= 1.3;
    if (man.earth_status === 'saved') w.C2 *= 1.4;
    if ((f.stayers || 0) > 0.15) w.B1 *= 1.3;
    if ((f.faith || 0) > 0.1) w.B2 *= 1.2;
    if ((f.meritists || 0) > 0.25 || (k.select || 0) >= 3) w.C2 *= 1.3;
    if (man.ship.reliability < 0.65) w.D *= 1.6;
    return wpick(S, D.TRUTH_IDS, (t) => w[t]);
  }

  function create(o) {
    o = o || {};
    const man = JSON.parse(JSON.stringify(Manifest.fix(o.manifest || Manifest.defaults(o.kind || 'standard'))));
    const pkg = o.pkg || 'waking';
    const S = { v: 1, seed: (o.seed | 0) || 1, pkg, rs: 0, kind: o.kind || man.kind || 'standard' };
    S.rs = hashSeed(S.seed);
    S.trip = clamp(Math.round(man.ship.trip_years || 71), 30, 140);
    S.manifest = man;
    S.y0 = pkg === 'burn' || (D.PACKAGES[pkg] && D.PACKAGES[pkg].start === 'burn') ? S.trip - D.BURN_YEARS - 1 : Math.round(S.trip * (D.START_FRAC[(D.PACKAGES[pkg] || {}).start || 'waking']));
    S.year = S.y0; S.q = 0; S.quarters = 0;
    const rel = man.ship.reliability, age = S.y0 / S.trip, base = 97 - 38 * age * (1.45 - rel);
    S.rel = rel;
    S.pop0 = man.population.count; S.pop = S.pop0 * (pkg === 'waking' ? 1 : 0.97 + rnd(S) * 0.06);
    S.div = man.genetic_diversity; S.health = 85; S.fatigue = 30;
    S.dials = { power: 0, life: 0, hull: 0, order: 0, food: 0, shield: 0 };
    for (const k of ['power', 'life', 'hull', 'shield']) S.dials[k] = clamp(base + (rnd(S) - 0.5) * 8, 20, 99);
    S.drive = clamp(base + (rnd(S) - 0.5) * 8, 20, 99);
    S.fuel = clamp(85 + 15 * rel, 40, 100);
    S.spares = clamp((man.cargo.materials + man.cargo.machines) / 2 * 0.8 + 6, 15, 100);
    S.dials.food = clamp(40 + man.cargo.seeds * 0.3, 20, 90);
    S.dials.order = clamp(52 + (man.culture.trust - 55) * 0.4, 25, 90);
    S.legit = clamp(man.culture.trust * 0.85 + 8, 15, 95);
    S.rumour = 6; S.lie = {}; S.know = Object.assign({}, man.knowledge);
    S.policy = Object.assign({}, D.DEFAULT_POLICY); S.alloc = Object.assign({}, D.DEFAULT_ALLOC);
    S.tech = {}; S.flaw = {}; S.proj = []; S.rpBank = 0; S.techYear = {};
    S.cd = {}; S.pending = []; S.log = []; S.hist = []; S.uid = 1; S.nextId = 1; S.crew = []; S.lead = {};
    S.tally = { deaths: 0, events: 0, decisions: 0, trials: 0, wrong: 0 };
    S.burn = { plan: null, prog: 0, quarters: 0, fuelUsed: 0, crises: 0 };
    S.obs = 0; S.intel0 = Object.assign({}, man.proxima_intel); S.intel = Object.assign({}, man.proxima_intel);
    S.over = null; S.lowOrder = 0; S.noPower = 0; S.flags = {};
    // factions: share from the manifest, grievance low
    S.fac = {};
    const fsum = D.FACTION_IDS.reduce((a, f) => a + (man.culture.factions[f] || 0.05), 0);
    for (const f of D.FACTION_IDS) S.fac[f] = { share: (man.culture.factions[f] || 0.05) / fsum, g: 22, trust: 55 };
    // the crew: named citizens drawn from the population (cap CREW_CAP), the rest aggregate
    const n = clamp(Math.round(S.pop0 / 170), 14, D.CREW_CAP);
    for (const role of Object.keys(D.SPECIAL_ROLES)) {
      const r = D.SPECIAL_ROLES[role];
      newCitizen(S, { age: rint(S, 38, 66), dept: r.dept, role, faction: r.faction, skillBonus: 0.1, keep: false, loy: 55 + rnd(S) * 25 });
    }
    while (S.crew.length < n) newCitizen(S, { age: pickAge(S) });
    // the mystery
    const truth = o.truth || chooseTruth(S, man);
    S.truth = truth;
    S.myst = { stage: 0, clues: {}, solved: null, resolution: null, cool: 0, courseErr: 0, leaked: false, leakAt: -1, hyp: null, suspects: [], conf: {}, wrong: 0, replied: false, fuelLost: 0 };
    setupCell(S);
    reassignLeads(S);
    S.inv = { room: 'bridge', wp: 6, air: 100, cells: 4, dread: 8, done: {}, puz: {}, hints: {}, visited: { bridge: true }, examined: {}, talked: {}, shots: 0, rescued: 0, steps: 0 };
    for (const id of D.PUZZLE_IDS) S.inv.puz[id] = { solved: false, step: 0, bad: [[], [], []], order: puzzleOrder(S, id) };
    S.act = actOf(S);
    // starting packages
    if (D.PACKAGES[pkg] && D.PACKAGES[pkg].start === 'crisis') startCrisis(S);
    if (D.PACKAGES[pkg] && D.PACKAGES[pkg].start === 'burn') startBurn(S);
    S.act = actOf(S);
    S.myst.stage = S.act >= 1 ? S.act : 0;
    snapshot(S);
    log(S, 'info', 'You wake at year ' + S.year + ' of ' + S.trip + '. ' + S.crew.length + ' named citizens, ' + Math.round(S.pop) + ' souls aboard.');
    return S;
  }

  function setupCell(S) {
    const t = S.truth, T0 = D.TRUTHS[t];
    S.myst.culprit = T0.culprit === 'warden' ? 'warden' : null; S.myst.cellIds = [];
    if (T0.culprit !== 'cell') return;
    const pool = S.crew.filter((c) => !c.role);
    const ids = shuffle(S, pool).slice(0, rint(S, 3, 4));
    const fac = { B1: 'stayers', B2: 'faith', C1: 'stayers', C2: 'meritists' }[t];
    ids.forEach((c, i) => { c.cell = true; c.leader = i === 0; c.faction = i < 2 ? fac : c.faction; c.loy = clamp(c.loy - 15, 5, 80); c.dept = (t === 'B1' || t === 'C1') ? 'nav' : t === 'B2' ? 'eng' : 'arc'; c.home = 'bridge'; c.keep = true; });
    if (t === 'B1') { const used = new Set(S.crew.map((c) => c.name)); used.delete(ids[0].name); ids[0].name = makeName(S, used, 'Dara'); }
    S.myst.cellIds = ids.map((c) => c.id); S.myst.leaderId = ids[0].id;
    if (t === 'B1') { const ap = S.crew.find((c) => c.role === 'navapp'); if (ap) ap.faction = 'stayers'; }
  }
  function puzzleOrder(S, pid) {                       // the right option index for each step (seeded)
    return D.PUZZLES[pid].steps.map((s) => rint(S, 0, 2));
  }
  /* The right option is placed by rotating the listed options so the true action sits at a seeded index: we store the permutation by offset. */
  function puzzleOptions(S, pid, step) {
    const st = D.PUZZLES[pid].steps[step], off = S.inv.puz[pid].order[step];
    const idx = [0, 1, 2].map((i) => (i + off) % 3);
    return idx.map((i) => ({ i, label: st.o[i], right: i === rightIndex(pid, step) }));
  }
  function rightIndex(pid, step) { return D.PUZZLE_RIGHT[pid][step]; }
  // the right answers (index into o), taken from the hint text order: fixed per puzzle (MODEL)
  D.PUZZLE_RIGHT = { P1: [1, 1, 0], P2: [1, 0, 0], P3: [1, 0, 1], P4: [0, 0, 1], P5: [0, 0, 1] };

  function startCrisis(S) {
    // Act III already: two beats played, three clues in the notebook, some research done, systems worn
    S.myst.stage = 2; S.inv.puz.P1.solved = true; S.inv.puz.P3.solved = true;
    const early = D.CLUES.filter((c) => c.act <= 1 && !c.poi.startsWith('role:') && (!D.clueOwner(c) || D.clueOwner(c) === S.truth) && D.clueOwner(c) === S.truth);
    for (const c of shuffle(S, early).slice(0, 3)) findClue(S, c.id, 'start', true);
    for (const id of ['h1', 'd1', 'e1', 'm1', 'n1', 's1', 'a1']) if (rnd(S) < 0.6) { S.tech[id] = true; S.techYear[id] = S.year; }
    S.spares = clamp(S.spares - 8, 10, 100); S.legit -= 4; S.rumour = 22; S.dials.order -= 6;
    S.inv.visited = { bridge: true, ring: true, medbay: true, garden: true, archive: true };
    S.flags.crisis = true;
  }
  function startBurn(S) {
    S.myst.stage = 4;
    for (const id of D.PUZZLE_IDS) S.inv.puz[id].solved = id !== 'P5' || rnd(S) < 0.5;
    const want = ['h1', 'h2', 'd1', 'd2', 'd3', 'e1', 'e2', 'e3', 'm1', 'n1', 'n2', 'n3', 's1', 'a1'];
    for (const id of want) if (rnd(S) < 0.8) { S.tech[id] = true; S.techYear[id] = S.year; if (rnd(S) < 0.12) S.flaw[id] = true; }
    if (S.tech.d3 && S.tech.n2 && rnd(S) < 0.75) { S.tech.d4 = true; S.techYear.d4 = S.year; }
    const c = D.CLUES.filter((x) => D.clueOwner(x) === S.truth && !x.poi.startsWith('role:'));
    for (const x of shuffle(S, c).slice(0, rint(S, 3, 6))) findClue(S, x.id, 'start', true);
    S.rumour = 20; S.spares = clamp(S.spares - 10, 10, 100);
    S.flags.burnStart = true; S.inv.visited = { bridge: true, ring: true, medbay: true, garden: true, archive: true, reactor: true, vault: true };
    // the mystery's state at the burn, by seed: the truth is partly dealt with already or still biting
    const r = rnd(S);
    if (r < 0.28) { S.myst.solved = { good: true, hyp: S.truth, approach: D.TRUTHS[S.truth].resolutions[0].id, year: S.year - 1, auto: true }; S.myst.resolution = S.myst.solved; }
    else { threatJump(S); }
  }
  function threatJump(S) {
    const t = S.truth;
    if (t === 'B1') S.myst.courseErr = rint(S, 18, 40);
    if (t === 'B2') { S.fuel = clamp(S.fuel - rint(S, 6, 14), 0, 100); S.myst.fuelLost = 10; }
    if (t === 'A') { S.lie.life = 8; S.lie.food = 8; S.pop *= 0.96; }
    if (t === 'D') S.dials.power -= 6;
  }

  /* ---------- the mystery ---------- */
  function cluesPresent(S) { return D.CLUES.filter((c) => { const o = D.clueOwner(c); return !o || o === S.truth; }); }
  function pinClue(S, id, truth) { if (!S.myst.links) S.myst.links = {}; if (!S.myst.clues[id]) return false; if (truth) S.myst.links[id] = truth; else delete S.myst.links[id]; return true; }
  function findClue(S, id, how, quiet) {
    const c = D.CLUE_BY_ID[id]; if (!c) return false;
    const o = D.clueOwner(c); if (o && o !== S.truth) return false;
    if (S.myst.clues[id]) return false;
    S.myst.clues[id] = { y: S.year, q: S.q, how: how || 'examine' };
    if (!quiet) log(S, 'clue', 'Clue: ' + c.text);
    return true;
  }
  function evidence(S) {
    const H = {}; for (const t of D.TRUTH_IDS) H[t] = 0;
    for (const id of Object.keys(S.myst.clues)) {
      const c = D.CLUE_BY_ID[id]; if (!c) continue;
      if (S.myst.manual) { const t = S.myst.links && S.myst.links[id]; if (t && c.w[t]) H[t] += c.w[t]; else if (t) H[t] -= 0.5; }   // the notebook: only what you pinned to a cause counts, and a clue pinned to a wrong cause counts against it
      else for (const t of Object.keys(c.w)) H[t] += c.w[t];
    }
    for (const id of Object.keys(S.myst.conf)) H[S.myst.conf[id]] += D.CONFESS[S.myst.conf[id]] || 0;
    const ranked = D.TRUTH_IDS.slice().sort((a, b) => H[b] - H[a]);
    return { H, lead: ranked[0], second: ranked[1], margin: H[ranked[0]] - H[ranked[1]], count: Object.keys(S.myst.clues).length, ranked };
  }
  function confidence(S) { const e = evidence(S); return clamp((e.H[S.truth] - Math.max(0, ...D.TRUTH_IDS.filter((t) => t !== S.truth).map((t) => e.H[t]))) / 8, 0, 1) * 0.5 + clamp(e.H[S.truth] / 14, 0, 1) * 0.5; }

  function mysteryTick(S) {            // threat each quarter while unresolved (MODEL)
    const m = S.myst; if (m.solved && m.solved.good) return;
    const st = m.stage, t = S.truth;
    if (t === 'A') {
      if (st >= 2) { S.lie.life = has(S, 'a1') ? 0 : 8; S.lie.food = has(S, 'a1') ? 0 : 8; }
      if (st >= 2) { const f = st >= 4 ? 0.0045 : st === 3 ? 0.003 : 0.0015; S.pop *= 1 - f; S.tally.deaths += S.pop * f; S.dials.life = clamp(S.dials.life - 0.4, 0, 100); }
    } else if (t === 'B1') { if (st >= 2) m.courseErr = clamp(m.courseErr + (has(S, 'n1') ? 0.22 : 0.45), 0, 100); }
    else if (t === 'B2') { if (st >= 2) { const l = st >= 3 ? 0.45 : 0.25; S.fuel = clamp(S.fuel - l, 0, 100); m.fuelLost += l; } }
    else if (t === 'C1' || t === 'C2') { if (st >= 1) S.rumour = clamp(S.rumour + 0.8, 0, 100); }
    else if (t === 'D') { if (st >= 1) for (const k of ['power', 'life', 'hull']) S.dials[k] = clamp(S.dials[k] - 0.35, 0, 100); }
  }
  function playBeat(S, stage) {
    const b = (D.BEATS[S.truth] || [])[stage]; if (!b) return;
    if (b.opts) {
      S.pending.push({ uid: S.uid++, kind: 'beat', src: { truth: S.truth, stage }, title: b.title, text: b.text, names: [] });
    } else {
      log(S, 'bad', b.title + '. ' + b.text);
      applyFx(S, b.fx);
      if (b.lie) { S.lie.life = has(S, 'a1') ? 0 : 8; S.lie.food = has(S, 'a1') ? 0 : 8; }
      if (b.leak && !(S.myst.solved && S.myst.solved.good)) { S.myst.leaked = true; for (const f of D.FACTION_IDS) S.fac[f].g = clamp(S.fac[f].g + (f === 'stayers' ? 14 : 8), 0, 100); }
      else if (b.leak) { S.rumour = clamp(S.rumour - 10, 0, 100); }
    }
    S.pending.forEach((p) => { p._new = true; });
  }

  /* ---------- investigation (Mode A) ---------- */
  function roomOpen(S, room) { const r = D.ROOMS[room]; return !!r && r.act <= S.act; }
  function gateOpen(S, room) { const g = D.ROOMS[room].gate; return !g || S.inv.puz[g].solved; }
  function roomHazardCost(S, room) {
    const h = D.ROOMS[room].hazard; if (!h) return null;
    if (h === 'dark') return S.dials.power < 60 ? { cells: 1 } : null;
    if (h === 'rad') return { air: 6, dread: 1 };
    if (h === 'vacuum') return { air: 12, dread: 5 };
  }
  function spendWP(S, n) { if (S.inv.wp < n) return false; S.inv.wp -= n; S.inv.steps++; return true; }
  function move(S, room) {
    if (S.over) return { ok: false, msg: 'The passage is over.' };
    if (!D.ROOMS[room]) return { ok: false, msg: 'No such place.' };
    if (S.inv.room === room) return { ok: true, msg: 'You are here.', same: true };
    if (!roomOpen(S, room)) return { ok: false, msg: 'That part of the ship is not open yet (' + D.ACT_NAMES[D.ROOMS[room].act] + ').' };
    if (!spendWP(S, 1)) return { ok: false, msg: 'No watch points left. Let a quarter pass in the Council.' };
    const hz = roomHazardCost(S, room), r = D.ROOMS[room];
    let msg = 'You walk to the ' + r.name + '.';
    if (hz) {
      if (hz.cells) { if (S.inv.cells >= hz.cells) { S.inv.cells -= hz.cells; msg += ' The lights are out: you light the lamp (a cell burnt).'; } else { S.inv.dread = clamp(S.inv.dread + 4, 0, 100); S.inv.dark = true; msg += ' It is dark and your lamp is dead.'; } }
      if (hz.air) { S.inv.air = clamp(S.inv.air - hz.air, 0, 100); msg += room === 'sealed' ? ' The air is thin.' : ' You seal your suit against the dose.'; }
      if (hz.dread) S.inv.dread = clamp(S.inv.dread + hz.dread, 0, 100);
    }
    if (room === 'garden') S.inv.dread = clamp(S.inv.dread - 3, 0, 100);
    S.inv.room = room; S.inv.visited[room] = true;
    if (S.inv.air <= 0) { rescue(S); msg += ' Your suit alarm shrieks. The crew drags you back.'; }
    return { ok: true, msg };
  }
  function rescue(S) {
    S.inv.air = 60; S.inv.dread = clamp(S.inv.dread + 12, 0, 100); S.inv.room = 'ring'; S.inv.wp = Math.max(0, S.inv.wp - 2); S.spares = clamp(S.spares - 2, 0, 100); S.inv.rescued++;
    S.legit = clamp(S.legit - 1, 0, 100); log(S, 'bad', 'You were pulled out with your suit empty. It cost two watch points and some spares.');
  }
  function poisAt(S, room) { return D.POI_IDS.filter((id) => D.POIS[id].room === room); }
  function poiState(S, id) {                                   // 'open' | 'locked' | 'later' | 'done'
    const p = D.POIS[id];
    if (p.act > S.act) return { st: 'later', why: 'Not yet (' + D.ACT_NAMES[p.act] + ').' };
    if (D.ROOMS[p.room].gate && p.kind !== 'puzzle' && !S.inv.puz[D.ROOMS[p.room].gate].solved) return { st: 'locked', why: 'Blocked until you open the way in.' };
    if (p.lock && !S.inv.puz[p.lock].solved) return { st: 'locked', why: 'Locked: ' + D.PUZZLES[p.lock].name + '.' };
    if (p.kind === 'puzzle') return { st: S.inv.puz[p.puzzle].solved ? 'done' : 'open', why: S.inv.puz[p.puzzle].solved ? 'Solved.' : D.PUZZLES[p.puzzle].name };
    const left = cluesAt(S, id).filter((c) => !S.myst.clues[c.id]);
    if (S.inv.examined[id] && !left.length) return { st: 'done', why: 'Nothing more here.' };
    return { st: 'open', why: left.length ? 'Something here.' : (S.inv.examined[id] ? 'Nothing more.' : 'Unread.') };
  }
  function cluesAt(S, poi) { return D.CLUES.filter((c) => c.poi === poi && c.act <= S.act && (!D.clueOwner(c) || D.clueOwner(c) === S.truth)); }
  function examine(S, poi) {
    if (S.over) return { ok: false, msg: 'The passage is over.' };
    const p = D.POIS[poi]; if (!p) return { ok: false, msg: 'Nothing there.' };
    if (S.inv.room !== p.room) return { ok: false, msg: 'You are not there.' };
    const ps = poiState(S, poi);
    if (ps.st === 'later' || ps.st === 'locked') return { ok: false, msg: ps.why };
    if (p.kind === 'puzzle') return { ok: true, puzzle: p.puzzle, msg: D.PUZZLES[p.puzzle].name };
    if (S.inv.dark && D.ROOMS[p.room].hazard === 'dark' && S.dials.power < 60) return { ok: false, msg: 'Too dark to read anything. You need a cell for the lamp.' };
    if (!spendWP(S, 1)) return { ok: false, msg: 'No watch points left. Let a quarter pass in the Council.' };
    S.inv.examined[poi] = true;
    // hints from manuals
    for (const pid of D.PUZZLE_IDS) if (D.PUZZLES[pid].hintPoi === poi) S.inv.hints[pid] = true;
    if (p.room === 'sealed' || p.room === 'vault') S.inv.dread = clamp(S.inv.dread + (p.room === 'sealed' ? 3 : 1), 0, 100);
    if (D.ROOMS[p.room].hazard === 'vacuum') S.inv.air = clamp(S.inv.air - 4, 0, 100);
    if (S.inv.dread >= 80 && rnd(S) < 0.3) return { ok: true, misread: true, msg: 'Your hands shake. The page swims and you cannot trust what you read. Rest, then try again.' };
    const avail = cluesAt(S, poi).filter((c) => !S.myst.clues[c.id] && !c.poi.startsWith('role:'));
    let res;
    if (avail.length) {
      const c = avail[0]; findClue(S, c.id, 'examine');
      res = { ok: true, clue: c.id, msg: c.text, ev: evidence(S) };
    } else res = { ok: true, msg: p.base };
    if (S.inv.air <= 0) { rescue(S); res.msg += ' (Your suit ran dry. The crew pulled you out.)'; }
    return res;
  }

  function puzzleView(S, pid) {
    const pz = D.PUZZLES[pid], st = S.inv.puz[pid];
    const steps = st.solved ? pz.steps.length : st.step;
    const cur = st.solved ? null : { q: pz.steps[st.step].q, opts: puzzleOptions(S, pid, st.step).map((o) => ({ i: o.i, label: o.label, bad: st.bad[st.step].includes(o.i), hint: S.inv.hints[pid] || has(S, 'a3') && pid === 'P4' ? o.right : false })) };
    return { id: pid, name: pz.name, solved: st.solved, step: st.step, of: pz.steps.length, cur, hint: S.inv.hints[pid] || (has(S, 'a3') && pid === 'P4') ? pz.hint : null, needs: { spares: pz.needSpares, cells: pz.needCells, air: pz.needAir }, started: !!st.started };
  }
  function puzzleChoose(S, pid, i) {
    const pz = D.PUZZLES[pid], st = S.inv.puz[pid];
    if (st.solved) return { ok: true, msg: 'Already open.' };
    if (S.inv.room !== pz.room) return { ok: false, msg: 'You are not there.' };
    if (!st.started) {
      if (pz.needSpares && S.spares < pz.needSpares) return { ok: false, msg: 'You need ' + pz.needSpares + ' spares.' };
      if (pz.needCells && S.inv.cells < pz.needCells) return { ok: false, msg: 'You need ' + pz.needCells + ' cells to light the way.' };
      if (pz.needAir && S.inv.air < pz.needAir) return { ok: false, msg: 'Your suit air is under ' + pz.needAir + '. Rest first.' };
      if (!spendWP(S, 1)) return { ok: false, msg: 'No watch points left. Let a quarter pass in the Council.' };
      st.started = true;
    }
    if (st.bad[st.step].includes(i)) return { ok: false, msg: 'You already tried that.' };
    if (i === rightIndex(pid, st.step)) {
      st.step++;
      if (st.step >= pz.steps.length) {
        st.solved = true; log(S, 'good', pz.win);
        if (pz.needSpares) S.spares -= 1;
        return { ok: true, solved: true, msg: pz.win };
      }
      return { ok: true, msg: 'That was right.' };
    }
    st.bad[st.step].push(i);
    const f = pz.fail;
    if (f.cells) S.inv.cells = Math.max(0, S.inv.cells - f.cells);
    if (f.air) S.inv.air = clamp(S.inv.air - f.air, 0, 100);
    if (f.spares) S.spares = clamp(S.spares - f.spares, 0, 100);
    if (f.dread) S.inv.dread = clamp(S.inv.dread + f.dread, 0, 100);
    if (f.wp) S.inv.wp = Math.max(0, S.inv.wp - f.wp);
    let msg = f.text;
    if (S.inv.air <= 0) { rescue(S); msg += ' The crew pulled you out.'; }
    return { ok: false, msg, penalty: true };
  }

  function peopleAt(S, room) { return S.crew.filter((c) => c.alive && !c.jailed && c.home === room && (!c.cell || c.fate !== 'gone')); }
  function candor(S, c, approach) {
    const hard = c.role ? D.SPECIAL_ROLES[c.role].hard : 0.5;
    let p = 0.35 + c.loy / 220 + S.legit / 300 - hard * 0.5 + (approach === 'press' ? 0.22 : approach === 'favour' ? 0.16 : 0);
    if (c.cool > 0) p -= 0.25;
    if (c.cell) p -= 0.3;
    if (c.trait === 'secretive') p -= 0.08; if (c.trait === 'gentle' || c.trait === 'curious') p += 0.05;
    return clamp(p, 0.05, 0.95);
  }
  function interview(S, cid, approach, opts) {
    approach = approach || 'ask'; const free = !!(opts && opts.free);
    if (S.over) return { ok: false, msg: 'The passage is over.' };
    const c = S.crew.find((x) => x.id === cid); if (!c || !c.alive || c.jailed) return { ok: false, msg: 'They are not here.' };
    if (!free && c.home !== S.inv.room) return { ok: false, msg: c.name + ' is not in this room.' };
    if (approach === 'favour' && S.spares < 1) return { ok: false, msg: 'A favour costs a spare.' };
    if (!free && !spendWP(S, 1)) return { ok: false, msg: 'No watch points left. Let a quarter pass in the Council.' };
    c.talked++; S.inv.talked[c.id] = (S.inv.talked[c.id] || 0) + 1;
    S.inv.dread = clamp(S.inv.dread - 2, 0, 100);
    if (approach === 'press') { c.loy = clamp(c.loy - 6, 0, 100); S.legit = clamp(S.legit - 0.8, 0, 100); }
    if (approach === 'favour') { S.spares -= 1; c.loy = clamp(c.loy + 5, 0, 100); }
    const res = { ok: true, who: c.id, approach, msg: '' };
    // a culprit under pressure with a strong case confesses
    const e = evidence(S);
    if (c.cell && !c.confessed && approach === 'press' && e.H[S.truth] >= 7 && !S.myst.conf['c_' + c.id]) {
      S.myst.conf['c_' + c.id] = S.truth; c.confessed = true; c.sus = true; if (!S.myst.suspects.includes(c.id)) S.myst.suspects.push(c.id);
      res.msg = c.name + ' looks at the papers in your hand and stops pretending. A confession, in pieces.'; res.confession = true; log(S, 'clue', c.name + ' confessed to being part of the plot.');
      return res;
    }
    const roleClue = D.CLUES.find((k) => k.poi === 'role:' + c.role && c.role && k.act <= S.act && (!D.clueOwner(k) || D.clueOwner(k) === S.truth) && !S.myst.clues[k.id]);
    const p = candor(S, c, approach);
    if (roleClue) {
      if (rnd(S) < p) { findClue(S, roleClue.id, 'interview'); res.clue = roleClue.id; res.msg = roleClue.text; }
      else { c.cool = 2; res.msg = c.name + ' looks at the floor. ' + D.VOICE_SHUT[(c.id * 3 + c.talked) % D.VOICE_SHUT.length] + ' ' + (approach === 'press' ? 'You pressed too hard.' : 'Perhaps another approach.'); res.fail = true; }
    } else {
      const mood = c.loy > 65 ? 'warm' : c.loy < 35 ? 'bitter' : 'cool', V = (D.VOICE[c.faction] || D.VOICE.leavers)[mood], pick = (arr) => arr[(c.id * 5 + c.talked) % arr.length];
      const line = approach === 'press' ? pick(D.VOICE_PRESS) : approach === 'favour' ? pick(D.VOICE_FAVOUR) : pick(V);      // session 7: a voice, by faction and mood, chosen without the random stream
      res.msg = c.name + ' (' + D.FACTIONS[c.faction].name + ', ' + (c.role ? D.SPECIAL_ROLES[c.role].title : D.DEPTS[c.dept].name) + '): ' + line + ' ' + (c.cell ? 'Something in the eyes does not match the words.' : 'Nothing for the case here.');
      if (c.cell && rnd(S) < 0.4) { c.sus = true; res.msg += ' You note them down.'; }
    }
    return res;
  }
  function rest(S) {
    if (S.inv.wp < 1) return { ok: false, msg: 'No watch points left.' };
    if (!['medbay', 'ring', 'bridge', 'garden'].includes(S.inv.room)) return { ok: false, msg: 'You cannot rest here. Go somewhere with air.' };
    S.inv.wp -= 1; S.inv.air = 100; S.inv.dread = clamp(S.inv.dread - 22, 0, 100); S.inv.dark = false;
    if (S.inv.cells < 6 && S.spares >= 1) { S.inv.cells++; S.spares -= 1; }
    return { ok: true, msg: 'You rest, refill your suit and charge a cell.' };
  }
  function toggleSuspect(S, cid) { const a = S.myst.suspects, i = a.indexOf(cid); if (i >= 0) a.splice(i, 1); else a.push(cid); }

  /* Conclude the case: name the truth, the person, and what you will do (SOURCE 3.5 resolution). */
  function conclude(S, hyp, suspect, approach) {
    const m = S.myst;
    if (S.over) return { ok: false, msg: 'The passage is over.' };
    if (m.solved && m.solved.good) return { ok: false, msg: 'The case is closed.' };
    if (m.cool > 0) return { ok: false, msg: 'The council will not hear another accusation for ' + m.cool + ' quarter(s).' };
    const T0 = D.TRUTHS[hyp]; if (!T0) return { ok: false, msg: 'Pick a hypothesis.' };
    const r = T0.resolutions.find((x) => x.id === approach); if (!r) return { ok: false, msg: 'Pick what to do.' };
    if (!r.check(S)) return { ok: false, msg: r.need };
    if (hyp !== S.truth) {
      m.wrong++; S.tally.wrong++; m.cool = 2;
      applyFx(S, { order: -8, legit: -10, rumour: 6 });
      const innocent = suspect && suspect !== 'warden' && suspect !== 'none' ? S.crew.find((c) => c.id === suspect) : null;
      if (innocent) { innocent.jailed = true; innocent.fate = 'jailed'; innocent.loy = 0; reassignLeads(S); }
      if (hyp === 'D' || !innocent) S.fac.stayers.g = clamp(S.fac.stayers.g + 4, 0, 100);
      log(S, 'bad', 'You named the wrong cause (' + T0.name + '). ' + (innocent ? innocent.name + ' was jailed on your word. ' : '') + 'Order and trust fall.');
      return { ok: false, wrong: true, msg: 'Wrong. ' + (innocent ? innocent.name + ' is jailed for nothing. ' : '') + 'Order and legitimacy fall, and the council will not hear you again for two quarters.' };
    }
    // right truth: success depends on the evidence you hold
    const conf = confidence(S), p = 0.4 + 0.6 * conf;
    if (rnd(S) > p) {
      m.cool = 1; applyFx(S, { legit: -5, order: -3 });
      log(S, 'bad', 'The case against the ' + T0.short + ' falls apart in the council for want of proof.');
      return { ok: false, thin: true, msg: 'You had the right idea but not the proof. The council laughs it down. Find more evidence.' };
    }
    const rf = D.RESOLVE_FX[hyp][approach];
    let extra = '';
    const sus = suspect && suspect !== 'warden' && suspect !== 'none' ? S.crew.find((c) => c.id === suspect) : null;
    let innocentHarmed = false;
    if (T0.culprit === 'cell') {
      if (!sus) { applyFx(S, { legit: -3 }); extra = ' You named no one, so the people behind it walk free, and some say you were afraid.'; }      // session 7: "No one in particular" is the default in the card and used to count as naming an innocent (arrive_harmed, "an innocent was punished", when nobody was). Now nobody is punished; it costs a little standing.
      else if (!sus.cell) { innocentHarmed = true; if (sus) { sus.jailed = true; sus.fate = 'jailed'; sus.loy = 0; } applyFx(S, { legit: -6, order: -3 }); extra = ' But you named the wrong person (' + sus.name + ' is jailed for nothing).'; S.tally.wrong++; }
      else extra = ' ' + sus.name + ' was part of it, and the ship has seen it named.';
      for (const id of m.cellIds) { const c = S.crew.find((x) => x.id === id); if (c && approach === 'expose') { c.jailed = true; c.fate = 'jailed'; } else if (c) c.cell = false; }
    }
    applyFx(S, rf.fx);
    if (rf.spares) S.spares = clamp(S.spares + rf.spares, 0, 100);
    if (rf.courseErr) m.courseErr = Math.max(0, m.courseErr + rf.courseErr);
    if (rf.fuelBack) { S.fuel = clamp(S.fuel + rf.fuelBack, 0, 100); }
    if (rf.stayerSwing) S.fac.stayers.g = clamp(S.fac.stayers.g + rf.stayerSwing * 0.3, 0, 100);
    if (rf.replied) m.replied = true;
    if (rf.leakLater) m.leakAt = S.year + 4;
    for (const k of ['life', 'food']) S.lie[k] = 0;
    m.solved = { good: !rf.leakLater, hyp, approach, year: S.year, conf: round1(conf), innocentHarmed, suppressed: !!rf.leakLater };
    m.resolution = m.solved; reassignLeads(S);
    log(S, 'good', rf.text + extra);
    return { ok: true, msg: rf.text + extra, solved: true };
  }

  /* ---------- research ---------- */
  function techStatus(S, id) {
    const n = D.TREE_BY_ID[id];
    if (S.tech[id]) return { st: 'done', flaw: !!S.flaw[id] };
    if (S.proj.find((p) => p.id === id)) return { st: 'active' };
    const miss = n.needs.filter((r) => !S.tech[r]);
    if (miss.length) return { st: 'locked', why: 'Needs ' + miss.map((r) => D.TREE_BY_ID[r].name).join(', ') + '.' };
    return { st: 'open' };
  }
  function techCost(S, id) {
    const n = D.TREE_BY_ID[id]; const u = n.know.reduce((a, k) => a + know(S, k), 0) / Math.max(1, n.know.length);
    return Math.round(n.cost * (1.25 - 0.17 * u) * 10) / 10;
  }
  function startResearch(S, id, approach) {
    approach = approach || 'safe';
    if (!D.TREE_BY_ID[id] || !D.APPROACH[approach]) return { ok: false, msg: 'No such project.' };
    const st = techStatus(S, id); if (st.st !== 'open') return { ok: false, msg: st.st === 'done' ? 'Already done.' : st.st === 'active' ? 'Already underway.' : st.why };
    if (S.proj.length >= 3) return { ok: false, msg: 'Three projects at most: the labs are full.' };
    S.proj.push({ id, prog: 0, approach, cost: techCost(S, id), age: 0 });
    return { ok: true };
  }
  function stopResearch(S, id) { const i = S.proj.findIndex((p) => p.id === id); if (i < 0) return false; S.proj.splice(i, 1); return true; }
  function setApproach(S, id, approach) { const p = S.proj.find((x) => x.id === id); if (p && D.APPROACH[approach]) p.approach = approach; }
  function researchStep(S, eff) {
    const done = [];
    for (const p of S.proj.slice()) {
      const n = D.TREE_BY_ID[p.id], dept = D.BRANCHES[n.branch].dept, ap = D.APPROACH[p.approach];
      const share = S.proj.filter((q) => D.BRANCHES[D.TREE_BY_ID[q.id].branch].dept === dept).length;
      let rate = eff[dept] / share * T.RESEARCH_K * ap.speed * (1 + (has(S, 's2') ? 0.1 : 0));
      const spareNeed = ap.spares * 0.5;
      if (S.spares < spareNeed) rate *= 0.4; else S.spares -= spareNeed;
      if (S.rpBank > 0) { const b = Math.min(S.rpBank, p.cost * 0.25); rate += b; S.rpBank -= b; }
      p.prog += rate; p.age++;
      if (p.prog >= p.cost) {
        S.proj.splice(S.proj.indexOf(p), 1);
        const u = n.know.reduce((a, k) => a + know(S, k), 0) / Math.max(1, n.know.length);
        const pFlaw = ap.risk * (1.5 - 0.3 * u), pFail = pFlaw * 0.4, r = rnd(S);
        if (r < pFail) {
          S.proj.push({ id: p.id, prog: p.cost * 0.4, approach: p.approach, cost: p.cost, age: 0 });
          log(S, 'bad', 'Research on ' + n.name + ' failed its test and was set back.');
        } else {
          S.tech[p.id] = true; S.techYear[p.id] = S.year;
          if (r < pFlaw) { S.flaw[p.id] = true; log(S, 'warn', n.name + ' is done, but the tests show flaws. Its effect is halved until it is redone.'); }
          else log(S, 'good', 'Research complete: ' + n.name + '. ' + n.fx);
          for (const b of n.bump) S.know[b] = clamp((S.know[b] || 0) + (S.know[b] >= 4 ? 0 : 1) * 1, 0, 4);
          onTech(S, p.id); done.push(p.id);
        }
      }
    }
    return done;
  }
  function onTech(S, id) {
    if (id === 'd2') S.drive = clamp(S.drive + 10, 0, 100);
    if (id === 'd3') S.fuel = clamp(S.fuel + 6, 0, 100);
    if (id === 'e4') { S.health = clamp(S.health + 5, 0, 100); S.dials.life = clamp(S.dials.life + 6, 0, 100); }
    if (id === 'e5') S.dials.food = clamp(S.dials.food + 12, 0, 100);
    if (id === 's4') { S.legit = clamp(S.legit + 10, 0, 100); for (const f of D.FACTION_IDS) S.fac[f].g = clamp(S.fac[f].g - 10, 0, 100); }
    if (id === 'n2') S.myst.courseErr = Math.max(0, S.myst.courseErr - 40);
    if (id === 'a1') { S.lie.life = 0; S.lie.food = 0; }
    for (const cid of TECH_CLUES[id] || []) if (findClue(S, cid, 'tool')) break;
  }
  /* a re-do of a flawed technology (cheaper, safe) */
  function redo(S, id) {
    if (!S.flaw[id]) return { ok: false, msg: 'It is not flawed.' };
    if (S.proj.length >= 3) return { ok: false, msg: 'The labs are full.' };
    delete S.flaw[id]; delete S.tech[id];
    const r = startResearch(S, id, 'safe'); if (r.ok) { const p = S.proj.find((x) => x.id === id); p.prog = p.cost * 0.4; }
    return r;
  }

  /* ---------- the burn ---------- */
  function setBurnPlan(S, plan) { if (!has(S, 'd4')) return { ok: false, msg: 'You need the Deceleration plan (d4) to choose.' }; if (!D.BURN[plan]) return { ok: false }; S.burn.plan = plan; return { ok: true }; }
  function burnRates(S) {
    const dr = (0.35 + 0.65 * S.drive / 100), sailTech = clamp(0.45 + 0.1 * know(S, 'mag') + 0.25 * techPower(S, 'h3'), 0.3, 1);
    const sail = T.BURN_SAIL * (S.dials.shield / 100) * (0.5 + 0.5 * S.dials.hull / 100) * sailTech;
    const drive = S.fuel > 0 ? T.BURN_DRIVE * dr : 0;
    const plan = has(S, 'd4') ? (S.burn.plan || 'hybrid') : 'drive';
    const blind = has(S, 'd4') ? 1 : 0.78;
    const err = S.myst.courseErr > 20 ? clamp(1 - (S.myst.courseErr - 20) / 60, 0.4, 1) : 1;
    let rate, fuel;
    if (plan === 'drive') { rate = drive; fuel = T.BURN_FUEL; }
    else if (plan === 'sail') { rate = sail; fuel = 0; }
    else { rate = 0.62 * drive + 0.62 * sail; fuel = T.BURN_FUEL * 0.6; }
    const eff = (has(S, 'd3') ? techPower(S, 'd3') * 0.15 : 0);
    fuel *= 1 - eff;
    return { plan, rate: rate * blind * err, fuel, drive, sail };
  }
  function burnStep(S) {
    const b = burnRates(S);
    if (S.burn.plan == null && has(S, 'd4')) S.burn.plan = 'hybrid';
    const use = Math.min(S.fuel, b.fuel);
    const rate = b.fuel > 0 && S.fuel < b.fuel ? b.rate * (S.fuel / b.fuel) : b.rate;
    S.burn.prog += rate; S.burn.quarters++; S.fuel = clamp(S.fuel - use, 0, 100); S.burn.fuelUsed += use;
    S.drive = clamp(S.drive - (b.plan === 'sail' ? 0.3 : 1.1), 0, 100);
    if (b.plan !== 'drive') { S.dials.hull = clamp(S.dials.hull - 0.5, 0, 100); S.dials.shield = clamp(S.dials.shield - 0.5, 0, 100); }
    S.dials.power = clamp(S.dials.power - 0.6, 0, 100);
    if (b.plan !== 'sail' && S.drive < 60 && rnd(S) < 0.05 * (1.3 - S.drive / 100) * 2) {
      S.pending.push({ uid: S.uid++, kind: 'burn', src: { id: 'nozzle' }, title: 'The nozzle cracks', text: 'A hairline crack runs down the drive nozzle mid-burn. The engineer on watch needs a ruling.', names: [], _new: true });
    }
  }
  const BURN_EVENT = { opts: [
    { label: 'Throttle down', fx: { drive: -4, fuel: -1 }, burnLoss: 3 },
    { label: 'Burn on', fx: { drive: -8 }, risk: { p: 0.4, fx: { drive: -35 }, text: 'The nozzle gives way.' } },
    { label: 'Switch to the sail', fx: { shield: -4, hull: -3 }, planSail: true }] };

  /* ---------- events ---------- */
  function drawEvent(S) {
    const cands = D.EVENTS.filter((e) => e.w > 0 && (S.cd[e.id] == null || S.year >= S.cd[e.id]) && (!e.cond || e.cond(S)));
    if (!cands.length) return null;
    return wpick(S, cands, (e) => {
      let w = e.w;
      if (e.id === 'blight' && S.dials.food < 50) w *= 1.4;
      if (e.id === 'blight' && has(S, 'e2')) w *= 0.5;
      if (e.id === 'epidemic') w *= (1 + (100 - S.health) / 100) * (has(S, 'm2') ? 0.8 : 1);
      if (e.id === 'dust_major' || e.id === 'dust_minor') w *= has(S, 'h1') ? 0.9 : 1;
      if (e.id === 'strike' || e.id === 'hoarding' || e.id === 'trial') w *= 0.6 + (100 - S.dials.order) / 60;
      if (e.id === 'reactor_fault') w *= 0.6 + (100 - S.dials.power) / 70;
      if (e.id === 'recycler') w *= 0.6 + (100 - S.dials.life) / 70;
      return w;
    });
  }
  function pickName(S, tag) {
    const alive = S.crew.filter((c) => c.alive && !c.jailed);
    return alive.length ? pick(S, alive).name : 'a citizen';
  }
  function fillText(S, text) {
    const n1 = pickName(S), n2 = pickName(S);
    return text.replace(/\{name1\}/g, n1).replace(/\{name2\}/g, n2);
  }
  function fireEvent(S, e) {
    S.cd[e.id] = S.year + e.cd; S.tally.events++;
    if (e.auto) {
      let fx = e.fx;
      if (e.id === 'dust_minor') fx = { hull: -Math.round(3 * (has(S, 'h1') ? 0.85 : 1) * (has(S, 'h3') ? 0.75 : 1) * (0.7 + rnd(S) * 0.8) * 10) / 10 };
      if (e.id === 'elder_death') { const old = S.crew.filter((c) => c.alive && S.year - c.born >= 60); const v = old.length ? pick(S, old) : null; if (v && !v.keep) { v.alive = false; v.fate = 'died'; reassignLeads(S); log(S, 'info', e.title + '. ' + v.name + ' (' + (S.year - v.born) + ') died in sleep.'); applyFx(S, fx); return; } }
      log(S, e.tag === 'hull' ? 'warn' : 'info', e.title + '. ' + fillText(S, e.text));
      applyFx(S, fx);
      return;
    }
    S.pending.push({ uid: S.uid++, kind: 'event', src: { id: e.id }, title: e.title, text: fillText(S, e.text), names: [], _new: true });
  }
  function optsOf(S, p) {
    if (p.kind === 'event') return D.EVENT_BY_ID[p.src.id].opts;
    if (p.kind === 'beat') return D.BEATS[p.src.truth][p.src.stage].opts;
    if (p.kind === 'burn') return BURN_EVENT.opts;
    return [];
  }
  function optView(S, p) {
    return optsOf(S, p).map((o, i) => {
      const ok = !o.req || has(S, o.req);
      return { i, label: o.label, chips: chips(o.fx), risk: o.risk ? { p: o.risk.p, chips: chips(o.risk.fx), text: o.risk.text } : null, ok, why: ok ? '' : 'Needs ' + D.TREE_BY_ID[o.req].name + '.' };
    });
  }
  function decide(S, uid, idx) {
    const pi = S.pending.findIndex((p) => p.uid === uid); if (pi < 0) return { ok: false, msg: 'No such matter.' };
    const p = S.pending[pi], opts = optsOf(S, p), o = opts[idx];
    if (!o) return { ok: false, msg: 'No such option.' };
    if (o.req && !has(S, o.req)) return { ok: false, msg: 'You lack the knowledge.' };
    S.pending.splice(pi, 1); S.tally.decisions++;
    let msg = p.title + ': ' + o.label + '.';
    const fx = Object.assign({}, o.fx);
    if (p.src && p.src.id === 'dust_major') { const k = (has(S, 'h3') ? 0.75 : 1) * (has(S, 'h1') ? 0.85 : 1); if (fx.hull < 0) fx.hull = Math.round(fx.hull * k); }
    applyFx(S, fx);
    if (o.risk && rnd(S) < o.risk.p) { applyFx(S, o.risk.fx); msg += ' ' + (o.risk.text || 'It went badly.'); }
    if (o.burnLoss) S.burn.prog -= o.burnLoss;
    if (o.planSail) S.burn.plan = 'sail';
    if (p.kind === 'beat') S.myst.beatsSeen = (S.myst.beatsSeen || 0) + 1;
    log(S, 'info', msg);
    return { ok: true, msg };
  }

  /* ---------- the quarter ---------- */
  function wearAndRepair(S, eff) {
    const ageF = T.AGE_WEAR[0] + T.AGE_WEAR[1] * (S.year + S.q / 4) / S.trip;
    const relM = T.REL_BASE + (1 - S.rel) * T.REL_SLOPE;
    const sparesOk = 0.25 + 0.75 * Math.min(1, S.spares / 12);        // TUNING: repairs slow smoothly as spares run low
    const gain = { power: 1, life: 1, hull: 1, shield: 1, drive: 1 };
    let used = 0;
    const cascade = S.truth === 'D' && S.myst.stage >= 1 && !(S.myst.solved && S.myst.solved.good) ? 1.25 : 1;
    const cap = capacity(S), over = S.pop > cap ? S.pop / cap - 1 : 0;
    for (const k of SYS_IDS) {
      const sy = SYS[k], cur = k === 'drive' ? S.drive : S.dials[k];
      let relief = 0; for (const n of sy.kn) relief += know(S, n); relief = 0.045 * relief / sy.kn.length;
      for (const [t, v] of sy.tech) relief += v * techPower(S, t);
      let wear = sy.W * ageF * relM * (1 - Math.min(0.6, relief)) * cascade * (T.WEAR_FLOOR + (1 - T.WEAR_FLOOR) * cur / 100);
      if (k === 'life') wear += over * 3.5 + Math.max(0, 40 - S.dials.power) * 0.03;
      if (k === 'drive' && inBurn(S)) wear *= 1.2;
      let rep = 0; for (const d of Object.keys(sy.K)) rep += sy.K[d] * eff[d];
      if (k === 'power') rep *= 1 + 0.15 * techPower(S, 'd3');
      if (k === 'life' && S.dials.power < 30) rep *= 0.6;
      rep *= sparesOk * Math.max(0, 1 - cur / T.DIAL_CEIL);
      let next = cur + rep - wear;
      if (k === 'hull') next += 0.5 * techPower(S, 'h4');
      next = clamp(next, 0, 100);
      used += Math.max(0, rep);
      if (k === 'drive') S.drive = next; else S.dials[k] = next;
    }
    S.spares = clamp(S.spares - used * T.SPARE_USE + (T.SPARE_FAB + T.SPARE_FAB_ENG * eff.eng) * (0.55 + 0.05 * (know(S, 'moon') + know(S, 'assembly') + know(S, 'robot'))), 0, 100);
  }
  function peopleStep(S, eff) {
    const cap = capacity(S), foodShort = Math.max(0, 30 - S.dials.food), lifeShort = Math.max(0, 35 - S.dials.life), powShort = Math.max(0, 35 - S.dials.power);
    S.scar = foodShort * 0.7 + lifeShort * 0.5 + powShort * 0.4;
    // food
    const ration = [1, 0.85, 0.7][S.policy.ration], rites = S.policy.rites;
    const prod = T.FOOD_PROD * eff.agro * (0.5 + 0.5 * Math.min(1, S.dials.power / 60)) * (0.55 + 0.45 * Math.min(1, S.dials.life / 70)) * (1 + 0.15 * techPower(S, 'e1')) * (S.truth === 'D' && S.myst.stage >= 1 && !(S.myst.solved && S.myst.solved.good) ? 0.95 : 1);
    const cons = T.FOOD_CONS * (S.pop / S.pop0) * ration + (rites === 1 ? 0.3 : rites === 2 ? 0.9 : 0);
    S.dials.food = clamp(S.dials.food + prod - cons - T.FOOD_SPOIL * S.dials.food, 0, 100);
    S.lastFood = { prod: round1(prod), cons: round1(cons) };
    if (rites === 1) S.dials.power = clamp(S.dials.power - 0.15, 0, 100); else if (rites === 2) S.dials.power = clamp(S.dials.power - 0.4, 0, 100);
    // health
    const tgt = 92 - (100 - S.dials.shield) * 0.30 * (1 - 0.4 * techPower(S, 'm1')) - foodShort * 0.5 - lifeShort * 0.5 - S.fatigue * 0.15 + eff.med * 3 + 5 * techPower(S, 'e4');
    S.health = clamp(S.health + (clamp(tgt, 10, 98) - S.health) * 0.25, 0, 100);
    // deaths and births (annual rates over four)
    const dr = (0.009 + (100 - S.health) * 0.0003 + foodShort * 0.002 + lifeShort * 0.0015) / 4;
    const crowd = S.pop < cap * 1.05 ? 1 : 0.3, br = [0.002, 0.010, 0.019][S.policy.births] * (S.health / 100) * crowd * (has(S, 'm3') ? 1.1 : 1) * (S.div < 0.4 ? 0.8 : 1) / 4;
    const dPop = S.pop * (br - dr); S.pop = Math.max(0, S.pop + dPop); S.tally.deaths += S.pop * dr;
    // diversity
    S.div = clamp(S.div - 0.0007 * Math.sqrt(S.pop0 / Math.max(S.pop, 1)) + (has(S, 'm4') ? 0.0035 * techPower(S, 'm4') : 0) - (S.policy.births === 0 ? 0.0003 : 0), 0, 1);
    // fatigue
    const ft = [10, 30, 65][S.policy.shifts] - (rites > 0 ? 5 : 0);
    S.fatigue = clamp(S.fatigue + (ft - S.fatigue) * 0.3, 0, 100);
  }
  function orderStep(S, eff) {
    const pol = [S.policy.ration - 1, S.policy.shifts - 1, S.policy.births - 1, S.policy.law - 1, S.policy.rites - 1];
    let sumG = 0;
    for (const f of D.FACTION_IDS) {
      const t = D.FACTIONS[f].taste; let dot = 0, nrm = 0; for (let i = 0; i < 5; i++) { dot += t[i] * pol[i]; nrm += Math.abs(t[i]); }
      const sat = nrm ? dot / nrm : 0, F = S.fac[f];
      const tg = 38 - 28 * sat + S.scar * 0.9 + Math.max(0, 50 - S.legit) * 0.4 + S.rumour * 0.12 - (has(S, 's4') ? 8 : 0);
      F.g = clamp(F.g + (clamp(tg, 0, 100) - F.g) * 0.2 * (has(S, 's1') ? 1.2 : 1), 0, 100);
      F.trust = clamp(S.legit * 0.6 + (100 - F.g) * 0.4, 0, 100); sumG += F.share * F.g;
    }
    S.sumG = sumG;
    const law = S.policy.law, rites = S.policy.rites;
    const lawB = [0, 3, 14][law], ritesB = [0, 3, 6][rites] * (has(S, 's3') ? 2 * techPower(S, 's3') : 1);
    const tgt = T.ORDER_BASE - 0.55 * sumG - 0.22 * S.rumour - 0.15 * S.fatigue - S.scar * 0.5 + lawB + ritesB + Math.min(7, 2.5 * eff.sec) + Math.min(6, 3 * eff.edu) + Math.min(3, 1.5 * eff.arc) + (S.legit - 50) * 0.2;
    const k = (tgt > S.dials.order ? 0.28 : 0.28) * (tgt > S.dials.order && has(S, 's1') ? 1.3 : 1);
    S.dials.order = clamp(S.dials.order + (tgt - S.dials.order) * k, 0, 100);
    // legitimacy: courts build it, martial law eats it
    const anchor = 52 + (S.dials.order - 50) * 0.35 + 2 * Math.min(2, eff.edu) + (law === 1 ? 4 : 0) - (law === 2 ? 10 : 0);
    S.legit = clamp(S.legit + (anchor - S.legit) * 0.05 + (law === 1 ? 0.3 : law === 2 ? -1.6 : 0) + (rites === 2 ? 0.3 : 0), 0, 100);
    // rumours
    const decay = S.rumour * (0.10 + 0.03 * eff.arc + (rites > 0 ? 0.03 : 0) + (law === 2 ? 0.05 : 0) + (has(S, 'a1') ? 0.02 : 0));
    S.rumour = clamp(S.rumour + 0.4 + (S.dials.order < 40 ? 1 : 0) - decay, 0, 100);
    // loyalty of named citizens follows legitimacy
    for (const c of S.crew) if (c.alive) c.loy = clamp(c.loy + (S.legit - 50) * 0.015 + (rnd(S) - 0.5) * 1.2, 0, 100);
  }

  function observe(S, eff) {                     // ship telescopes: the closer, the sharper (MODEL)
    const t = (S.year + S.q / 4) / S.trip; if (t < 0.5) return;
    const prox = Math.pow((t - 0.5) / 0.5, 2);
    const scope = 0.5 + 0.12 * (know(S, 'coron') + know(S, 'spectro') + know(S, 'interf')) + (has(S, 'n3') ? 1.0 * techPower(S, 'n3') : 0);
    S.obs += eff.nav * scope * prox;
    const K = { atmosphere: 0.011, field: 0.007, flare: 0.02, water: 0.009, rotation: 0.025 };
    for (const k of Object.keys(K)) S.intel[k] = clamp(S.intel0[k] + (1 - S.intel0[k]) * (1 - Math.exp(-S.obs * K[k])), 0, 1);
  }

  function snapshot(S) { S.hist.push({ y: S.year, pop: Math.round(S.pop), order: round1(S.dials.order), hull: round1(S.dials.hull), power: round1(S.dials.power), life: round1(S.dials.life), food: round1(S.dials.food), shield: round1(S.dials.shield), legit: round1(S.legit) }); }

  function checkEnd(S) {
    if (S.over) return;
    if (S.dials.hull <= 0) return finish(S, 'breach');
    if (S.pop < Math.max(300, S.pop0 * 0.05)) return finish(S, 'extinct');
    if (S.dials.power <= 0) { if (++S.noPower >= 2) return finish(S, 'blackout'); } else S.noPower = 0;
    if (S.dials.order <= 8) { if (++S.lowOrder >= 3) return finish(S, 'collapse'); } else S.lowOrder = 0;
  }
  function arrivalEnding(S) {
    const b = S.burn.prog, m = S.myst, sol = m.solved;
    if (S.truth === 'B1' && m.courseErr >= 45) return 'turned_about';
    if (b < T.ARRIVE_CAPTURE) return 'flyby';
    const good = S.dials.hull >= 40 && sysAvg(S) >= 40 && S.pop >= S.pop0 * 0.6 && S.dials.order >= 30;
    if (b < T.ARRIVE_GOOD) return 'capture_late';
    if (!good) return 'partial';
    if (!sol) return 'arrive_unsolved';
    if (sol.hyp !== S.truth) return 'arrive_wrong';
    if (m.wrong >= 2 || sol.innocentHarmed) return 'arrive_harmed';
    const t = S.truth, a = sol.approach;
    if (t === 'A') return a === 'accept' ? 'arrive_custodian_accepted' : a === 'seize' ? 'arrive_custodian_seized' : 'arrive_custodian_disproved';
    if (t === 'B1') return 'arrive_returners';
    if (t === 'B2') return 'arrive_doomsayers';
    if (t === 'C1' || t === 'C2') return a === 'reveal' ? 'arrive_message_revealed' : a === 'reply' ? 'arrive_message_reply' : 'arrive_message_suppressed';
    if (t === 'D') return a === 'audit' ? 'arrive_fault' : 'arrive_wrong';
    return 'arrive_solved';
  }
  function finish(S, id) {
    if (S.over) return;
    const e = D.ENDINGS[id];
    S.over = { id, kind: e.kind, title: e.title, text: e.text, cost: e.cost, year: S.year, solved: !!(S.myst.solved && S.myst.solved.hyp === S.truth), score: scoreOf(S, e.kind) };
    S.manifestOut = manifestOut(S);
    log(S, e.kind === 'fail' ? 'bad' : 'good', 'End: ' + e.title + '. ' + e.text);
  }
  function scoreOf(S, kind) { const a = kind === 'arrival' ? 50 : kind === 'partial' ? 25 : 0; return Math.round(a + 20 * S.pop / S.pop0 + 0.15 * S.dials.hull + 0.15 * sysAvg(S) + 0.1 * S.dials.order); }

  function advance(S) {
    if (S.over) return { ok: false, msg: 'The passage is over.' };
    if (S.pending.length) return { ok: false, msg: 'A matter is waiting on your desk.', blocked: true };
    S.quarters++;
    const eff = effAll(S);
    wearAndRepair(S, eff);
    peopleStep(S, eff);
    researchStep(S, eff);
    orderStep(S, eff);
    mysteryTick(S);
    observe(S, eff);
    if (S.myst.cool > 0) S.myst.cool--;
    if (inBurn(S)) burnStep(S);
    if (S.myst.leakAt > 0 && S.year >= S.myst.leakAt && S.myst.solved && !S.myst.solved.good) { S.myst.leakAt = -1; S.myst.solved.good = false; S.myst.leaked = true; log(S, 'bad', 'The secret you sealed has leaked. The crew knows, and knows you hid it.'); applyFx(S, { order: -10, legit: -8, rumour: 10 }); }
    // events
    if (!S.flags.noEvents && rnd(S) < T.EVENT_P) { const e = drawEvent(S); if (e) fireEvent(S, e); }
    if (S.dials.order < 18 && (S.cd.mutiny == null || S.year >= S.cd.mutiny) && !S.pending.some((p) => p.src && p.src.id === 'mutiny')) fireEvent(S, D.EVENT_BY_ID.mutiny);
    // investigator: watch points regenerate
    S.inv.wp = Math.min(T.WP_CAP, S.inv.wp + T.WP_PER_Q);
    S.inv.dread = clamp(S.inv.dread - 4, 0, 100);
    for (const c of S.crew) if (c.cool > 0) c.cool--;
    checkEnd(S);
    S.q++;
    if (S.q >= 4) { S.q = 0; S.year++; yearStep(S); }
    return { ok: true };
  }
  function yearStep(S) {
    // crew ageing: named citizens die, youth come of age
    for (const c of S.crew) {
      if (!c.alive) continue;
      const age = S.year - c.born, p = 0.0015 + Math.max(0, age - 60) * 0.0035;
      if (!c.keep && rnd(S) < p) { c.alive = false; c.fate = 'died'; }
    }
    const alive = S.crew.filter((c) => c.alive).length, target = clamp(Math.round(S.pop / 170), 12, D.CREW_CAP);
    for (let i = alive; i < target; i++) newCitizen(S, { age: 18 + rint(S, 0, 4), loy: S.legit * 0.6 + rnd(S) * 40 });
    reassignLeads(S);
    snapshot(S);
    const prevAct = S.act; S.act = actOf(S);
    if (S.act > prevAct) {
      log(S, 'info', 'Act ' + D.ACT_NAMES[S.act] + ' begins.');
      if (S.act >= 1) { S.myst.stage = S.act; playBeat(S, S.act); }
    }
    S.inv.cells = Math.min(6, S.inv.cells);
    // arrival
    if (S.year >= S.trip && !S.over) { finish(S, arrivalEnding(S)); }
  }

  /* ---------- the manifest we hand to Part III (SOURCE: GAME_DESIGN 1.2) ---------- */
  function manifestOut(S) {
    const m = JSON.parse(JSON.stringify(S.manifest));
    m.origin = 'part2';
    m.population.count = Math.max(0, Math.round(S.pop));
    m.genetic_diversity = round1(S.div * 100) / 100;
    m.ship_condition = { hull: round1(S.dials.hull) / 100, systems: round1(sysAvg(S)) / 100 };
    const fsum = D.FACTION_IDS.reduce((a, f) => a + S.fac[f].share, 0);
    m.culture.trust = Math.round(clamp(S.legit * 0.6 + S.dials.order * 0.4, 0, 100));
    m.culture.governance = S.policy.law === 2 ? 'martial council' : S.policy.law === 0 ? 'mediation assembly' : has(S, 's4') ? 'constitutional council' : 'council';
    m.culture.factions = {}; for (const f of D.FACTION_IDS) m.culture.factions[f] = Math.round(S.fac[f].share / fsum * 1000) / 1000;
    for (const k of Object.keys(S.know)) m.knowledge[k] = clamp(S.know[k], 0, 4);
    for (const k of Object.keys(S.intel)) m.proxima_intel[k] = round1(clamp(S.intel[k] + (has(S, 'n4') ? 0.15 * techPower(S, 'n4') : 0), 0, 1) * 100) / 100;
    if (has(S, 'e5')) m.cargo.seeds = clamp(m.cargo.seeds + 12 * techPower(S, 'e5'), 0, 100);
    m.cargo.materials = clamp(Math.round(S.spares), 0, 100);
    if (S.myst.replied && S.truth === 'C1') m.earth_status = m.earth_status === 'lost' ? 'scarred' : m.earth_status;
    else if (S.truth === 'C1' && S.myst.solved && S.myst.solved.hyp === 'C1') m.earth_status = m.earth_status === 'lost' ? 'scarred' : m.earth_status;
    const o = S.over || { id: 'running' };
    m.passage = { arrived: !!(o.kind === 'arrival' || o.kind === 'partial'), ending: o.id, title: o.title || '', truth: S.truth, solved: !!(S.myst.solved && S.myst.solved.hyp === S.truth), resolution: S.myst.solved ? S.myst.solved.approach : null,
      years: S.year - S.y0, burn: round1(S.burn.prog), hull: round1(S.dials.hull), order: round1(S.dials.order), package: S.pkg };
    m.log = (m.log || []).concat(['Part II: ' + (o.title || 'in progress') + ', year ' + S.year + ', ' + Math.round(S.pop) + ' aboard.']).slice(-20);
    return m;
  }

  /* ---------- player actions on the ship ---------- */
  function setPolicy(S, k, v) { if (!D.POLICIES[k]) return false; S.policy[k] = clamp(v | 0, 0, 2); return true; }
  function setAlloc(S, d, delta) {
    const used = D.DEPT_IDS.reduce((a, x) => a + S.alloc[x], 0), cur = S.alloc[d];
    const nv = clamp(cur + delta, 0, 5);
    if (nv - cur > D.LABOUR - used) return false;
    S.alloc[d] = nv; return nv !== cur;
  }
  const labourLeft = (S) => D.LABOUR - D.DEPT_IDS.reduce((a, x) => a + S.alloc[x], 0);
  /* session 6 (clean-arrival playthrough): a fair player was never told what keeps the ship alive. With the ship as handed over (9 of 12 labour points used) it wears out by about year 51 to 68
     (idle bot: breach or blackout in 33 of 40 seeds); all 12 points on the weak spots reach the end in 33 of 40. This is the council's guidance line (no rule reads it): idle labour first, then the lowest vital dial and who repairs it.
     Repair is MODEL (SYS above): power <- Engineering; life support <- Agronomy, Engineering; hull and shielding <- Security, Engineering; food <- Agronomy. */
  const CARE_BELOW = 55;      // TUNING: a vital dial under this gets named
  function burnCare(S) {                // session 6: a clean arrival wants 88 of 100 braking; a player who kept the ship alive still ended in a long capture with no word of why. Say it while there is time (TUNING: the sums only read the live pace)
    if (!inBurn(S)) return !has(S, 'd4') && S.act >= 2 && S.year >= burnStart(S) - 18 ? 'The braking burn starts in year ' + burnStart(S) + ' and without a Deceleration plan it is flown blind and falls short (Table, Research: Reactor fuel handling, Magnetic nozzle repair, Efficiency tuning and Course correction lead to it)' : null;
    const br = burnRates(S), qLeft = Math.max(0, (S.trip - S.year) * 4 - S.q), proj = S.burn.prog + br.rate * qLeft;
    if (proj >= T.ARRIVE_GOOD + 6) return null;      // the Drive wears fast under the burn (82 to 44 in seven years with 4 on Engineering), so the line speaks while the pace still looks fine
    return 'The braking burn stands at ' + Math.round(S.burn.prog) + ' of 100 and, at this pace, reaches about ' + Math.round(proj) + ' by arrival; a clean orbit needs ' + T.ARRIVE_GOOD + '. The Drive and Shielding set the pace (Engineering and Security keep them up)' + (has(S, 'd4') ? ', and the burn plan on the Burn plan card matters (drive, sail or hybrid)' : ', and a Deceleration plan (Table, Research) ends the blind burn');
  }
  function shipCare(S) {
    if (!S || S.over) return null;
    const left = labourLeft(S);
    if (left > 0) return left + ' of your ' + D.LABOUR + ' labour points are idle (Table, Labour): Engineering keeps Power, the Hull and the Drive up, Agronomy keeps Food and Life Support up, and the ship wears down every quarter';
    const rows = [['power', 'Power', 'Engineering'], ['life', 'Life support', 'Agronomy and Engineering'], ['hull', 'Hull', 'Security and Engineering'], ['food', 'Food', 'Agronomy'], ['shield', 'Shielding', 'Security and Engineering']];
    const low = rows.map((r) => [S.dials[r[0]], r[1], r[2]]).filter((x) => x[0] < CARE_BELOW).sort((x, y) => x[0] - y[0])[0];
    const bc = burnCare(S);
    if (!low) return bc;
    return (bc ? bc + '. Also: ' : '') + low[1] + ' is down to ' + Math.round(low[0]) + ': ' + low[2] + ' repair it, so move labour points to them (Table, Labour)' + (S.spares < 15 ? '. Spares are nearly gone, which slows every repair: Engineering makes more' : '') + (S.dials.power < 30 ? '. At zero Power for two quarters the passage ends' : '');
  }
  function appoint(S, dept, cid) {
    const c = S.crew.find((x) => x.id === cid); if (!c || !c.alive || c.jailed) return false;
    for (const d of D.DEPT_IDS) if (S.lead[d] === cid && d !== dept) S.lead[d] = null;
    S.lead[dept] = cid; reassignLeads(S); S.lead[dept] = cid; c.loy = clamp(c.loy + 6, 0, 100); return true;
  }

  const Rules = { create, advance, setPolicy, setAlloc, labourLeft, shipCare, appoint, startResearch, stopResearch, setApproach, redo, techStatus, techCost, setBurnPlan, decide, optView, chips,
    pinClue, move, examine, puzzleView, puzzleChoose, interview, rest, toggleSuspect, conclude, evidence, confidence, poiState, poisAt, cluesAt, peopleAt, candor, roomOpen, gateOpen, cluesPresent,
    effort, effAll, capacity, sysAvg, shown, actOf, burnStart, inBurn, burnRates, manifestOut, optsOf, leadSkill, has, techPower, T, SYS_IDS, finish, arrivalEnding, applyFx, findClue, playBeat, log, rnd };
  root.PassageRules = Rules;
  if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
})(typeof window !== 'undefined' ? window : globalThis);
