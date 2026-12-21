/* PROXIMA I: EXODUS. The rules. DOM-free, seeded, resumable (the state is plain JSON). The page only reads state and calls the actions below.
   Every constant is labelled MODEL (a logical assumption), TUNING (balance only) or SOURCE (design document or article).
   One turn is one quarter-year. Things happen on a real hex map (world.js): units move, engineers build, convoys haul ore to pads, pads lift ship modules. */
(function (root) {
  'use strict';
  const D = root.ExodusData || require('./data.js');
  const Wd = root.ExodusWorld || require('./world.js');
  const R = {};
  const N = Wd.N, TPY = D.TPY;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- tuning ---------- */
  const CITY_PROD = [0, 0.6, 1.2, 2.0, 3.2], CITY_KNOW = [0, 0.1, 0.25, 0.45, 0.7], CITY_FOOD = [0, 2, 4, 7, 11], CITY_EAT = [0, 1.8, 3.8, 6.6, 10.4];   // TUNING
  const POOL_SCALE = 0.22;                 // TUNING (ROUND3): Industry that reaches the common pool, as a share of the old figure; the old economy left 6,000 Industry unspent (Standard was trivial). Multiplied by the difficulty's push
  const POOL_SHARE = 0.4;                  // TUNING: share of a city's production that goes to the common pool; the rest to its build queue
  const KP_SCALE = 1.7;                    // TUNING: research is slower than the raw node costs
  const USE_NEED = [0, 2, 6, 12];          // TUNING: quarters of use before Understanding can pass level 1, 2, 3
  const BASE_GRID = 4, GRID_PER_BLOC = 2;  // TUNING: MW of existing national grids
  const STAY_K = 0.3;      // TUNING: scales how fast the Stayers' bunker-and-deflection programme finishes (was 1.0: the stayer bot won every seed)
  const MINE_CAP = 60, PAD_CAP = 160, PAD_ORE_CAP = 70;      // TUNING: kt stored at a mine; at a pad (shown as a bar of 160) and the most of any one ore a pad takes (a pad full of uranium used to refuse aluminium for ever)
  const PAD_LIFT = 5;                      // TUNING: kt a pad can lift per quarter before technology and latitude
  const JOIN_STAB = 10;                    // TUNING: stability a bloc gains on joining
  const LEVEL_MULT = D.LEVEL_MULT;

  /* ---------- small helpers ---------- */
  function rnd(S) { let t = (S.rng += 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const pick = (S, a) => a[(rnd(S) * a.length) | 0];
  function log(S, k, m, hex) { S.log.push({ t: S.turn, k, m, hex: hex == null ? -1 : hex }); S.fresh.push({ k, m, hex: hex == null ? -1 : hex }); if (S.log.length > 400) S.log.shift(); }
  const dateOf = (t) => ({ year: D.START_YEAR + Math.floor(t / TPY), q: (t % TPY) + 1 });
  R.dateOf = dateOf;
  const dateStr = (t) => { const d = dateOf(t); return 'Q' + d.q + ' ' + d.year; };
  R.dateStr = dateStr;
  class Heap { constructor() { this.a = []; } get size() { return this.a.length; }
    push(c, v) { const a = this.a; a.push([c, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; } }

  /* ---------- creation ---------- */
  function create(o) {
    o = o || {};
    const pk = D.PACKAGES[o.pkg || 'standard'], diff = D.DIFF[o.difficulty || pk.difficulty] || D.DIFF.standard;
    const years = pk.years || diff.years;
    const S = {
      v: 2, pkg: pk.id, diff: diff.id, seed: o.seed || 1, rng: ((o.seed || 1) * 2654435761) >>> 0, turn: 0, years, doomTurn: years * TPY, deadline: years * TPY + 28,
      over: null, log: [], fresh: [], pending: [], ind: pk.ind, kp: 0, pc: pk.pc, food: 60, power: { sup: 0, dem: 0, ratio: 1 }, stab: 50, winter: 0,
      fac: { stayers: 20, leavers: 30, lotterists: 20, meritists: 20, corporates: 10, faith: 10 },
      blocs: [], cities: [], units: [], imps: {}, cuts: {}, dust: {}, craters: [], nextId: 1, know: {}, active: [], edicts: {},
      people: [], obs: [], seatsOwed: 0, pledges: [], policy: { selection: null }, hold: 0, risk: 0,
      ark: { drive: 'pulse', want: {}, mods: {}, rel: 0, tested: {} }, impacts: [], launches: [], eventsSeen: {}, stat: { launches: 0, kt: 0, negotiations: 0, joined: 0, built: 0, impacts: 0, popLost: 0, firstLaunch: 0, boardReady: 0 },
      corp: { hex: 0, prog: 0, rate: 0, status: 'hidden', delay: 0, seen: false }, stay: { prog: 0, rate: 0 }, sel: null, cutStreak: 0, collapseStreak: 0, lastEvent: -99
    };
    for (const b of Wd.BLOCS) {
      S.blocs.push({ i: b.i, status: 'free', trust: b.trust + (pk.trustBonus || 0), stab: b.stab, popLost: 0, cd: 0, fails: 0, intel: false, rival: null, leader: leaderName(S, b), model: pick(S, b.i % 2 ? D.MALE : D.FEMALE), aidAt: -9, since: -1 });
    }
    for (const c of Wd.CITIES) S.cities.push({ k: c.k, queue: [], prog: 0, bld: {}, mood: 0, spec: 0 });
    for (const id of D.NODE_IDS) S.know[id] = { lvl: (pk.know && pk.know[id]) || 0, kp: 0, use: 0, rush: 0 };
    for (const id of D.NODE_IDS) { const n = S.know[id]; n.use = n.lvl ? USE_NEED[Math.min(3, n.lvl)] : 0; }
    for (const id of pk.coalition) { const bi = Wd.BLOCS.findIndex((b) => b.id === id); S.blocs[bi].status = 'coalition'; S.blocs[bi].trust = Math.max(S.blocs[bi].trust, 62); S.blocs[bi].intel = true; S.blocs[bi].since = 0; }
    // rivals: bloc leaning corporate or stayer start aligned with the rival of that name
    for (const b of Wd.BLOCS) { const sb = S.blocs[b.i]; if (sb.status === 'free') { if (b.lean === 'corporates' && rnd(S) < 0.7) sb.rival = 'corp'; else if (b.lean === 'stayers' && rnd(S) < 0.5) sb.rival = 'stay'; } }
    // corporate yard: an equatorial site on the coast of South America (a fictional consortium)
    S.corp.hex = Wd.fromLL(1.5, -50);
    if (!Wd.isLand(S.corp.hex)) { for (const n of Wd.hexRing(S.corp.hex, 3)) if (Wd.isLand(n)) { S.corp.hex = n; break; } }
    S.corp.rate = 100 / (S.doomTurn * 0.97 + 8); if (pk.noCorp) { S.corp.status = 'none'; S.corp.rate = 0; }
    makePeople(S);
    spawnStart(S, pk);
    scheduleImpacts(S, diff);
    crisisSetup(S, diff);
    S.ark.rel = 0.78;
    derive(S);
    log(S, 'start', D.INTRO);
    if (pk.imps) seedImprovements(S, pk);
    derive(S);
    return S;
  }
  function leaderName(S, b) { return pick(S, D.LEADER_TITLES) + ' ' + pick(S, D.NAMES.s); }

  function makePeople(S) {
    for (const b of Wd.BLOCS) {
      const n = 2 + Math.round(b.kno / 4);
      for (let i = 0; i < n; i++) {
        const fem = rnd(S) < 0.5, field = pick(S, D.LAB_ORDER), skill = 1 + Math.floor(rnd(S) * 3);
        S.people.push({ id: S.people.length, name: pick(S, fem ? D.NAMES.f : D.NAMES.m) + ' ' + pick(S, D.NAMES.s), model: pick(S, fem ? D.FEMALE : D.MALE), f: fem, field, skill, bloc: b.i, age: 28 + Math.floor(rnd(S) * 30), job: D.FIELDS[field] });
      }
    }
  }

  /* starting units stand in the cities of the first coalition bloc */
  function spawnStart(S, pk) {
    const home = Wd.BLOCS.findIndex((b) => b.id === pk.coalition[0]);
    const cap = Wd.BLOCS[home].capHex;
    const ring = Wd.hexRing(cap, 1).filter(Wd.isLand);
    let k = 0;
    for (const t of ['envoy', 'engineer', 'convoy']) for (let i = 0; i < ((pk.units && pk.units[t]) || 0); i++) addUnit(S, t, ring[k++ % ring.length]);
  }
  function addUnit(S, type, hex) {
    const u = { id: S.nextId++, type, hex, mp: D.UNITS[type].speed, path: [], skill: 1, cargo: null, load: 0, build: null, route: null, auto: false, name: null, ago: 0 };
    u.name = pick(S, D.NAMES.s) + ' ' + (type === 'envoy' ? 'Mission' : type === 'engineer' ? 'Crew' : 'Convoy');
    S.units.push(u); return u;
  }
  R.addUnit = addUnit;

  /* ready-made improvements for the Last Decade and Blueprint starts: labs, mines, reactors, pads in the coalition's land */
  function seedImprovements(S, pk) {
    const own = (h) => coalitionHex(S, h);
    const places = [];
    for (let h = 0; h < N; h++) if (Wd.isLand(h) && own(h) && !S.imps[h] && Wd.cityAt[h] < 0 && Wd.terrain[h] !== Wd.T.ICE) places.push(h);
    const n = pk.imps;
    const take = (pred, cnt, type, kind) => { let c = 0; const cand = places.filter(pred); for (let i = cand.length - 1; i > 0; i--) { const j = (rnd(S) * (i + 1)) | 0; [cand[i], cand[j]] = [cand[j], cand[i]]; } for (const h of cand) { if (c >= cnt) break; if (S.imps[h]) continue; S.imps[h] = { type, kind: kind || null, done: true, left: 0, store: type === 'mine' || type === 'pad' ? {} : null, t: 0 }; c++; } };
    take((h) => Wd.res[h], Math.ceil(n * 0.45), 'mine');
    take((h) => Math.abs(Wd.lat(h)) < 46, Math.max(1, Math.ceil(n / 8)), 'reactor');
    take((h) => Math.abs(Wd.lat(h)) < 36, Math.max(2, Math.ceil(n / 6)), 'pad');
    for (const k of ['astro', 'eng', 'bio', 'soc']) take((h) => true, 1 + (n > 15 ? 1 : 0), 'lab', k);
    take((h) => Wd.fertile[h], Math.ceil(n / 8), 'farm');
    take((h) => true, 1, 'bunker'); take((h) => true, 1, 'seedvault'); take((h) => true, 1, 'archive');
  }

  /* ---------- the map and the coalition ---------- */
  const blocOf = (h) => Wd.owner[h];
  function coalitionHex(S, h) { const o = Wd.owner[h]; return o >= 0 && S.blocs[o].status === 'coalition'; }
  R.coalitionHex = coalitionHex;
  const coalition = (S) => S.blocs.filter((b) => b.status === 'coalition');
  R.coalition = coalition;
  const impAt = (S, h) => S.imps[h] || null;
  R.impAt = impAt;

  /* ---------- knowledge ---------- */
  const uOf = (S, id) => (S.know[id] ? S.know[id].lvl : 0);
  R.uOf = uOf;
  function nodeCost(S, id) { const n = D.NODE[id], k = S.know[id]; if (k.lvl >= 4) return Infinity; return Math.round(n.cost * LEVEL_MULT[k.lvl] * KP_SCALE * D.DIFF[S.diff].kp); }
  R.nodeCost = nodeCost;
  function nodeBlockers(S, id) {                 // the reasons a node cannot be researched now (empty list: it can)
    const n = D.NODE[id], k = S.know[id], out = [];
    if (k.lvl >= 4) { out.push('Mastered'); return out; }
    for (const r of n.req) if (uOf(S, r) < (k.lvl >= 2 ? 2 : 1)) out.push('needs ' + D.NODE[r].name + (k.lvl >= 2 ? ' at Prototype' : ''));
    const lab = D.DOMAIN_LAB[n.domain];
    if (!labsOf(S, lab).length) out.push('needs ' + (/^[AEIOU]/i.test(D.LAB_KINDS[lab].name) ? 'an ' : 'a ') + D.LAB_KINDS[lab].name);
    return out;
  }
  R.nodeBlockers = nodeBlockers;
  const labsOf = (S, kind) => { const out = []; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'lab' && m.kind === kind && m.done && coalitionHex(S, +h)) out.push(+h); } return out; };
  R.labsOf = labsOf;
  // Playtest fix (design decision, no band moves: the bots keep their own 3-node rule): a node that is full of Knowledge and only waits for its quarters of use takes no
  // Knowledge, so it does not hold one of the three research slots any more. It stays switched on and levels up by itself when the use is met.
  const slotsUsed = (S) => S.active.filter((id) => { const k = S.know[id]; return !(k.kp >= nodeCost(S, id) - 1e-6 && k.use < USE_NEED[Math.min(3, k.lvl)]); }).length;
  R.slotsUsed = slotsUsed;
  function setResearch(S, id, on) {
    const i = S.active.indexOf(id);
    if (on) { if (i >= 0) return true; if (nodeBlockers(S, id).length || slotsUsed(S) >= 3) return false; S.active.push(id); return true; }
    if (i >= 0) S.active.splice(i, 1); return true;
  }
  R.setResearch = setResearch;
  // Research advisor (v0.84 playtest): which projects to switch on so the locked Ark parts can be fitted. Walks each part's required Understanding down its prerequisite chain
  // and returns the nodes that can be switched on right now (no missing prerequisite, a lab for them exists), in the order the parts are listed. Reads only; the bots keep their own list.
  function researchNext(S, mods) {
    const out = [], seen = {};
    const walk = (id, want) => {
      const k = S.know[id]; if (!k || k.lvl >= want || seen[id + want]) return; seen[id + want] = 1;
      for (const r of D.NODE[id].req) walk(r, want >= 3 ? 2 : 1);
      if (k.lvl >= 4 || S.active.includes(id) || out.includes(id)) return;
      const bl = nodeBlockers(S, id); if (!bl.length) out.push(id);
    };
    for (const m of mods) { const need = m === 'drive' ? drive(S).req : D.MODULES[m].req; for (const n in need) walk(n, need[n]); }
    return out;
  }
  R.researchNext = researchNext;
  function doResearch(S) {
    const d = S.d;
    // use accrues for nodes whose improvement or lab is running
    const use = {};
    for (const h in S.imps) { const m = S.imps[h]; if (!m.done || !coalitionHex(S, +h)) continue; m.t = (m.t || 0) + 1; use[m.type] = 1; if (m.type === 'lab') use['lab:' + m.kind] = 1; }
    for (const id of D.NODE_IDS) {
      const k = S.know[id]; if (!k.lvl && !S.active.includes(id)) continue;
      const key = D.USE[id] || ('lab:' + D.DOMAIN_LAB[D.NODE[id].domain]);
      if (use[key]) k.use += 1;
    }
    let pool = d.kp * (S.edicts.crash_kp > S.turn ? 1.4 : 1) + S.kp;
    S.kpLast = pool - S.kp; S.kp = 0;
    const act = S.active.filter((id) => { const k = S.know[id]; if (k.kp >= nodeCost(S, id) - 1e-6 && k.use < USE_NEED[Math.min(3, k.lvl)]) { k.waiting = true; return false; } k.waiting = false; return true; });
    for (const id of act) {
      const k = S.know[id], bl = nodeBlockers(S, id);
      if (bl.length) continue;
      if (pool <= 0) break;
      const share = pool / Math.max(1, act.length - act.indexOf(id));
      const need = nodeCost(S, id) - k.kp, put = Math.min(need, share);
      k.kp += put; pool -= put;
      if (k.kp >= nodeCost(S, id) - 1e-6 && k.use >= USE_NEED[Math.min(3, k.lvl)]) levelUp(S, id);
    }
    // nodes already full of KP but waiting for use
    for (const id of D.NODE_IDS) { const k = S.know[id]; if (k.lvl < 4 && k.kp >= nodeCost(S, id) - 1e-6 && k.lvl > 0 && k.use >= USE_NEED[Math.min(3, k.lvl)] && S.active.includes(id)) levelUp(S, id); }
    // breakthroughs: specialists in a field raise the chance an active node jumps
    for (const id of S.active) {
      const k = S.know[id], n = D.NODE[id]; if (k.lvl >= 4 || nodeBlockers(S, id).length) continue;
      const sp = specialists(S, D.DOMAIN_LAB[n.domain]);
      if (sp > 0 && rnd(S) < 0.0007 * sp) { k.kp = Math.max(k.kp, nodeCost(S, id) * 0.8); log(S, 'science', 'Breakthrough in ' + n.name + ': a paper nobody expected shortens the road.'); S.stat.breakthroughs = (S.stat.breakthroughs || 0) + 1; }
    }
    S.kp = Math.min(pool, 400);
    S.active = S.active.filter((id) => S.know[id].lvl < 4);
  }
  function levelUp(S, id) {
    const k = S.know[id]; k.lvl++; k.kp = 0; k.waiting = false;
    log(S, 'science', D.NODE[id].name + ' reaches ' + D.UNDERSTANDING[k.lvl] + '.');
    S.stat.levels = (S.stat.levels || 0) + 1;
    if (k.lvl >= 4) S.active = S.active.filter((x) => x !== id);
  }
  function specialists(S, kind) { let n = 0; for (const p of S.people) if (p.field === kind && S.blocs[p.bloc].status === 'coalition' && !p.lost) n += p.skill; return n; }
  R.specialists = specialists;

  /* ---------- yields (derived each turn from the map) ---------- */
  function derive(S) {
    const d = { prod: 0, pool: 0, income: 0, kp: 0, food: 0, eat: 0, cityYield: {}, labs: 0, pops: 0, stab: 0, cities: 0 };
    const co = coalition(S);
    const edI = (S.edicts.crash_ind > S.turn ? 1.35 : 1) * slumpMult(S).prod, slKP = slumpMult(S).kp;
    let stabSum = 0, popSum = 0;
    for (const sb of S.blocs) { const b = Wd.BLOCS[sb.i]; sb.pop = b.pop * (1 - sb.popLost); }
    for (const b of co) { stabSum += b.stab * Wd.BLOCS[b.i].pop; popSum += Wd.BLOCS[b.i].pop; }
    d.stab = popSum ? stabSum / popSum : 0;
    for (const c of Wd.CITIES) {
      const sb = S.blocs[c.bloc]; if (sb.status !== 'coalition') continue;
      const bd = Wd.BLOCS[c.bloc], cs = S.cities[c.k], alive = 1 - sb.popLost;
      const mood = clamp(0.45 + sb.stab / 100 * 0.75, 0.3, 1.2);
      const bldP = (cs.bld.workshop ? D.CITY_BUILDS.workshop.prod : 0), bldK = (cs.bld.academy ? D.CITY_BUILDS.academy.know : 0), bldF = (cs.bld.granary ? D.CITY_BUILDS.granary.food : 0);
      const dust = S.dust[c.hex] || 0;
      const prod = (CITY_PROD[c.cls] * (0.5 + bd.ind / 10) + bldP) * mood * alive * edI * (1 - dust * 0.4);
      const know = (CITY_KNOW[c.cls] * (0.4 + bd.kno / 8) + bldK) * mood * alive * slKP;
      const food = (CITY_FOOD[c.cls] + bldF) * (1 - S.winter * 0.6) * (1 - dust * 0.7) * alive, eat = CITY_EAT[c.cls] * alive;
      d.cityYield[c.k] = { prod, know, food, eat, mood };
      d.prod += prod; d.kp += know; d.food += food; d.eat += eat; d.cities++; d.income += prod * (cs.queue.length ? POOL_SHARE : 0.25) * POOL_SCALE * D.DIFF[S.diff].push;      // what runCities will pay into the pool this quarter
    }
    // improvements
    let supply = BASE_GRID + GRID_PER_BLOC * co.length, demand = 0, labKP = 0, farms = 0;
    for (const h in S.imps) { const m = S.imps[h], I = D.IMPROVEMENTS[m.type]; if (!m.done || !coalitionHex(S, +h)) continue; if (m.type === 'reactor') supply += 14; else demand += I.power; }
    const ratio = demand > 0 ? clamp(supply / demand, 0.25, 1) : 1;
    S.power = { sup: supply, dem: demand, ratio };
    const spBoost = {}; for (const k of D.LAB_ORDER) spBoost[k] = 1 + Math.min(1, specialists(S, k) * 0.07);
    for (const h in S.imps) {
      const m = S.imps[h]; if (!m.done || !coalitionHex(S, +h)) continue;
      const bd = Wd.BLOCS[blocOf(+h)];
      if (m.type === 'lab') { const g = 3.2 * (0.5 + bd.kno / 8) * ratio * spBoost[m.kind] * slKP; labKP += g; d.labs++; }
      if (m.type === 'farm') { farms += (4 + 0.8 * uOf(S, 'hydro') + 0.6 * uOf(S, 'loop')) * ratio * (1 - (S.dust[+h] || 0)); }
    }
    d.kp += labKP; d.food += farms; d.pool = d.prod * POOL_SHARE * POOL_SCALE * D.DIFF[S.diff].push;
    d.edgeFood = d.food - d.eat;
    S.d = d; S.stab = d.stab;
    return d;
  }
  R.derive = derive;

  /* ---------- movement ---------- */
  function stepCost(S, u, h, ignoreCut) {
    const t = Wd.terrain[h], U = D.UNITS[u.type];
    if (t === Wd.T.SEA) return U.sea;
    if (u.type === 'envoy') return t === Wd.T.ICE || t === Wd.T.MOUNTAIN ? 1.5 : 1;
    const own = coalitionHex(S, h);
    const base = t === Wd.T.MOUNTAIN || t === Wd.T.ICE ? 2 : 1;
    return own ? Math.min(base, 0.5) : base;
  }
  function route(S, u, goal, opts) {                 // Dijkstra to goal; returns {path, cost} or null
    opts = opts || {};
    const start = u.hex;
    if (start === goal) return { path: [], cost: 0 };
    const dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), hp = new Heap();
    dist[start] = 0; hp.push(0, start);
    while (hp.size) {
      const [c, h] = hp.pop();
      if (c > dist[h]) continue;
      if (h === goal) break;
      for (const n of Wd.neighbors(h)) {
        if (S.cuts[n] > S.turn && u.type === 'convoy' && !opts.cutOk && n !== goal) continue;
        if (Wd.terrain[n] === Wd.T.ICE && Math.abs(Wd.lat(n)) > 74 && u.type !== 'envoy') continue;
        const nc = c + stepCost(S, u, n);
        if (nc < dist[n]) { dist[n] = nc; prev[n] = h; hp.push(nc, n); }
      }
    }
    if (prev[goal] < 0) return null;
    const path = []; for (let h = goal; h !== start; h = prev[h]) path.push(h); path.reverse();
    return { path, cost: dist[goal] };
  }
  R.route = route;
  function reach(S, u) {                              // hexes reachable this quarter: Map hex -> turns needed (for the map overlay)
    const dist = new Float32Array(N).fill(1e9), hp = new Heap(), out = new Map(), speed = D.UNITS[u.type].speed;
    dist[u.hex] = 0; hp.push(0, u.hex);
    const limit = (u.mp || 0) + speed * 3;
    while (hp.size) {
      const [c, h] = hp.pop(); if (c > dist[h]) continue;
      out.set(h, c <= (u.mp || 0) + 1e-6 || (u.mp > 0 && c - stepCost(S, u, h) < u.mp) ? 1 : 1 + Math.ceil(Math.max(0, c - (u.mp || 0)) / speed));
      for (const n of Wd.neighbors(h)) { const nc = c + stepCost(S, u, n); if (nc < dist[n] && nc <= limit) { dist[n] = nc; hp.push(nc, n); } }
    }
    return out;
  }
  R.reach = reach;
  function turnsFor(S, u, path) {                    // quarters until arrival, following the rule that a unit may always start a step with any movement left
    let mp = u.mp, t = path.length ? 0 : 0; const speed = D.UNITS[u.type].speed;
    for (const h of path) { if (mp <= 1e-6) { t++; mp = speed; } mp = Math.max(0, mp - stepCost(S, u, h)); }
    return t + (u.mp <= 1e-6 ? 1 : 1) - (path.length ? 0 : 1);
  }
  function orderMove(S, uid, goal) {
    const u = S.units.find((x) => x.id === uid); if (!u) return { ok: false };
    if (u.build) return { ok: false, why: 'building' };
    const r = route(S, u, goal);
    if (!r) return { ok: false, why: 'no route' };
    u.path = r.path; u.route = null; u.goal = goal; u.auto = false;
    const turns = turnsFor(S, u, r.path);
    advance(S, u);
    return { ok: true, path: r.path, turns };
  }
  R.orderMove = orderMove;
  function advance(S, u) {
    while (u.path.length && u.mp > 1e-6) {
      const nx = u.path[0], c = stepCost(S, u, nx);
      if (u.type === 'convoy' && S.cuts[nx] > S.turn) {                // a convoy that runs into a cut line loses half its load
        u.path = []; u.hex = nx; u.mp = 0;
        if (u.load > 0) { const lost = Math.ceil(u.load / 2); u.load -= lost; log(S, 'raid', 'A convoy meets a cut line and loses ' + lost + ' kt.', nx); }
        return;
      }
      u.hex = nx; u.path.shift(); u.mp = Math.max(0, u.mp - c);
    }
    arrive(S, u);
  }
  function arrive(S, u) {
    const h = u.hex, o = blocOf(h);
    if (o >= 0 && !S.blocs[o].intel) { S.blocs[o].intel = true; log(S, 'contact', 'Your people reach ' + Wd.BLOCS[o].name + '. Their profile is now on file.', h); }
    if (u.type === 'convoy' && !u.path.length) {
      const m = S.imps[h];
      if (m && m.done && m.type === 'mine' && coalitionHex(S, h) && m.store) {          // load ore
        const res = Wd.res[h]; if (res && (!u.cargo || u.cargo === res || u.load === 0)) { const take = Math.min(D.UNITS.convoy.cap - u.load, m.store[res] || 0); if (take > 0) { m.store[res] -= take; u.cargo = res; u.load += take; } }
      }
      if (m && m.done && m.type === 'pad' && coalitionHex(S, h) && u.load > 0) { m.store = m.store || {}; const room = PAD_ORE_CAP - (m.store[u.cargo] || 0); const put = Math.max(0, Math.min(room, u.load)); m.store[u.cargo] = (m.store[u.cargo] || 0) + put; u.load -= put; S.stat.delivered = (S.stat.delivered || 0) + put; if (!u.load) u.cargo = null; }
      const ci = Wd.cityAt[h];
      if (ci >= 0 && u.load >= 4 && o >= 0 && S.blocs[o].status !== 'coalition' && S.blocs[o].status !== 'lost' && Wd.CITIES[ci].name === Wd.BLOCS[o].cap) {   // relief
        S.blocs[o].trust = clamp(S.blocs[o].trust + 6, 0, 100); log(S, 'relief', 'A relief convoy reaches ' + Wd.BLOCS[o].cap + '. Trust in ' + Wd.BLOCS[o].name + ' rises.', h); u.load = 0; u.cargo = null;
      }
    }
  }
  function routeNext(S, u) {                         // a convoy on a standing route shuttles between its two ends
    const r = u.route; if (!r || u.path.length || u.build) return;
    if (u.hex === r.a) { if (u.load >= 3 || u.wait > 2) { u.wait = 0; const p = route(S, u, r.b); if (p) u.path = p.path; } else u.wait = (u.wait || 0) + 1; }
    else if (u.hex === r.b) { const p = route(S, u, r.a); if (p) u.path = p.path; }
    else { const p = route(S, u, r.load ? r.b : r.a); if (p) u.path = p.path; }
  }
  function setRoute(S, uid, a, b) { const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'convoy') return false; u.route = { a, b }; u.auto = false; u.path = []; u.wait = 0; routeNext(S, u); advance(S, u); return true; }
  R.setRoute = setRoute;

  /* ---------- engineers ---------- */
  function buildOptions(S, h) {                      // what can be built on hex h right now: [{type, kind?, ok, why}]
    const out = [], own = coalitionHex(S, h), land = Wd.isLand(h) && Wd.terrain[h] !== Wd.T.ICE || (Wd.terrain[h] === Wd.T.ICE && false);
    for (const id of D.IMP_ORDER) {
      const I = D.IMPROVEMENTS[id];
      const kinds = I.kinds ? D.LAB_ORDER : [null];
      for (const kind of kinds) {
        let why = '';
        if (!own) why = 'not your land'; else if (!land) why = 'no ground'; else if (S.imps[h]) why = 'hex is taken'; else if (Wd.cityAt[h] >= 0) why = 'city hex';
        else if (I.needs === 'ore' && !Wd.res[h]) why = 'no ore here'; else if (I.needs === 'fertile' && !Wd.fertile[h]) why = 'not fertile';
        else if (I.tech && uOf(S, I.tech[0]) < I.tech[1]) why = 'needs ' + D.NODE[I.tech[0]].name + ' ' + D.UNDERSTANDING[I.tech[1]];
        else if (S.ind < costOf(S, id)) why = 'needs ' + costOf(S, id) + ' Industry';
        out.push({ type: id, kind, ok: !why, why, cost: costOf(S, id), turns: I.turns });
      }
    }
    return out;
  }
  R.buildOptions = buildOptions;
  const FIRST_LAB = 100;      // TUNING (ROUND3): a founding grant. The first laboratory costs 100, not 150, so the 120 Industry you start with buys it in the first quarter. Hand play showed an 8-10 quarter wait otherwise.
  const costOf = (S, id) => (id === 'lab' && !Object.values(S.imps).some((m) => m.type === 'lab') ? Math.min(FIRST_LAB, D.IMPROVEMENTS.lab.cost) : D.IMPROVEMENTS[id].cost);
  R.costOf = costOf;
  function build(S, uid, type, kind) {
    const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'engineer') return { ok: false, why: 'not an engineer' };
    const opt = buildOptions(S, u.hex).find((o) => o.type === type && o.kind === (kind || null));
    if (!opt || !opt.ok) return { ok: false, why: opt ? opt.why : 'unknown' };
    S.ind -= opt.cost;
    S.imps[u.hex] = { type, kind: kind || null, done: false, left: opt.turns, store: type === 'mine' || type === 'pad' ? {} : null, t: 0 };
    u.build = u.hex; u.path = []; u.mp = 0; u.auto = u.auto;
    return { ok: true };
  }
  R.build = build;
  function clearCut(S, uid) { const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'engineer' || !(S.cuts[u.hex] > S.turn)) return false; delete S.cuts[u.hex]; u.mp = 0; log(S, 'raid', 'Engineers reopen the line.', u.hex); return true; }
  R.clearCut = clearCut;
  function repair(S, uid) { const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'engineer') return false; const m = S.imps[u.hex]; if (!m || !m.damaged) return false; if (S.ind < 15) return false; S.ind -= 15; m.damaged = false; u.mp = 0; return true; }
  R.repair = repair;
  function demolish(S, h) { delete S.imps[h]; for (const u of S.units) if (u.build === h) u.build = null; }
  R.demolish = demolish;
  function disband(S, uid) { S.units = S.units.filter((u) => u.id !== uid); }
  R.disband = disband;

  /* ---------- negotiation ---------- */
  function canNegotiate(S, uid) {
    const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'envoy') return { ok: false, why: 'not an envoy' };
    const o = blocOf(u.hex); if (o < 0) return { ok: false, why: 'no nation here' };
    const sb = S.blocs[o], b = Wd.BLOCS[o];
    if (sb.status === 'coalition') return { ok: false, why: 'already with you' };
    if (sb.status === 'lost') return { ok: false, why: 'the nation is gone' };
    if (u.hex !== b.capHex) return { ok: false, why: 'go to the capital, ' + b.cap };
    if (sb.cd > S.turn) return { ok: false, why: 'they will not see you until ' + dateStr(sb.cd) };
    return { ok: true, bloc: o };
  }
  R.canNegotiate = canNegotiate;
  function chance(S, o, opt, u, press) {
    const sb = S.blocs[o];
    let p = 0.70 - opt.diff + sb.trust / 100 * 0.6 + (u.skill - 1) * 0.04 - sb.fails * 0.05 + (press ? 0.12 : 0);
    if (sb.rival) p -= 0.1;
    return clamp(p, 0.06, 0.95);
  }
  R.chance = chance;
  function startNegotiation(S, uid) {
    const c = canNegotiate(S, uid); if (!c.ok) return c;
    const u = S.units.find((x) => x.id === uid), b = Wd.BLOCS[c.bloc], sb = S.blocs[c.bloc];
    const lean = sb.fails % 2 === 1 && b.lean2 ? b.lean2 : b.lean, tpl = D.NEGOTIATIONS[lean] || D.NEGOTIATIONS.leavers;
    const ev = { kind: 'neg', bloc: c.bloc, unit: uid, tpl: lean, title: tpl.title, pic: tpl.pic, text: tpl.text.replace('{leader}', sb.leader).replace('{cap}', b.cap),
      options: tpl.options.map((op) => Object.assign({}, op, { label: op.label.replace('{cap}', b.cap), p: chance(S, c.bloc, op, u, false) })), who: sb.leader + ', ' + b.name, model: sb.model };
    S.pending.push(ev); S.stat.negotiations++;
    return { ok: true, ev };
  }
  R.startNegotiation = startNegotiation;
  function answerNegotiation(S, idx, press) {
    const ev = S.pending[0]; if (!ev || ev.kind !== 'neg') return null;
    const op = ev.options[idx], sb = S.blocs[ev.bloc], b = Wd.BLOCS[ev.bloc], u = S.units.find((x) => x.id === ev.unit);
    if (!op) return null;
    if (press && S.pc < 1) press = false;
    if (press) S.pc -= 1;
    const cost = op.cost || {};
    if (cost.pc) S.pc = Math.max(0, S.pc - cost.pc);
    if (cost.ind) S.ind = Math.max(0, S.ind - cost.ind);
    if (cost.kp) S.kp = Math.max(0, S.kp - cost.kp);
    const p = chance(S, ev.bloc, op, u || { skill: 1 }, press), win = rnd(S) < p;
    S.pending.shift();
    const res = { win, p, bloc: ev.bloc, label: op.label };
    if (win) {
      sb.status = 'coalition'; sb.trust = clamp(sb.trust + 8, 0, 100); sb.stab = clamp(sb.stab + JOIN_STAB, 0, 100); sb.since = S.turn; sb.fails = 0; sb.intel = true; S.stat.joined++;
      if (sb.rival === 'corp') S.corp.rate *= 0.85; if (sb.rival === 'stay') S.stay.rate *= 0.9; sb.rival = null;
      if (cost.ind < 0) S.ind += -cost.ind;
      if (op.seats) S.seatsOwed += op.seats;
      if (op.ob) S.obs.push({ bloc: ev.bloc, kind: op.ob.kind, due: S.turn + op.ob.due, done: false, failed: false });
      if (op.pledge) S.pledges.push(op.pledge);
      for (const k in (op.fac || {})) S.fac[k] = clamp(S.fac[k] + op.fac[k], 0, 100);
      if (u) { u.skill = Math.min(5, u.skill + 1); }
      log(S, 'join', b.name + ' joins the coalition. ' + op.label + '.', b.capHex);
      derive(S);
    } else {
      sb.trust = clamp(sb.trust - 6, 0, 100); sb.cd = S.turn + 5; sb.fails++;
      log(S, 'fail', sb.leader + ' of ' + b.name + ' turns you down. Trust falls; they will not see you for five quarters.', b.capHex);
    }
    return res;
  }
  R.answerNegotiation = answerNegotiation;
  function aid(S, uid) {                              // an envoy at a capital spends Industry on relief: trust rises
    const c = canNegotiate(S, uid); if (!c.ok && c.why && !/until/.test(c.why)) return false;
    const u = S.units.find((x) => x.id === uid), o = blocOf(u.hex); if (o < 0) return false; const sb = S.blocs[o];
    if (sb.status === 'coalition' || S.ind < 25 || sb.aidAt > S.turn - 4) return false;
    S.ind -= 25; sb.trust = clamp(sb.trust + 5, 0, 100); sb.aidAt = S.turn; u.mp = 0; log(S, 'relief', 'Aid arrives in ' + Wd.BLOCS[o].name + '. Trust rises.', u.hex); return true;
  }
  R.aid = aid;

  /* ---------- cities: build queues ---------- */
  function cityOptions(S, k) {
    const c = Wd.CITIES[k], out = [], cs = S.cities[k];
    for (const t of ['envoy', 'engineer', 'convoy']) out.push({ id: t, kind: 'unit', name: D.UNITS[t].name, cost: D.UNITS[t].cost, blurb: D.UNITS[t].blurb, ok: S.units.length < 30 });
    for (const id of D.CITY_BUILD_ORDER) { const b = D.CITY_BUILDS[id]; const have = cs.bld[id] || cs.queue.some((q) => q.id === id); const lock = b.tech && uOf(S, b.tech[0]) < b.tech[1]; out.push({ id, kind: 'bld', name: b.name, cost: b.cost, blurb: b.blurb, ok: !have && !lock, why: have ? 'built or queued' : lock ? 'needs ' + D.NODE[b.tech[0]].name : '' }); }
    return out;
  }
  R.cityOptions = cityOptions;
  function queueCity(S, k, id) { const cs = S.cities[k], o = cityOptions(S, k).find((x) => x.id === id); if (!o || !o.ok || S.blocs[Wd.CITIES[k].bloc].status !== 'coalition' || cs.queue.length >= 5) return false; cs.queue.push({ id, kind: o.kind, cost: o.cost, prog: 0 }); return true; }
  R.queueCity = queueCity;
  function dequeueCity(S, k, i) { S.cities[k].queue.splice(i, 1); }
  R.dequeueCity = dequeueCity;
  function moveQueue(S, k, i, d) { const q = S.cities[k].queue, j = i + d; if (j < 0 || j >= q.length) return; [q[i], q[j]] = [q[j], q[i]]; }
  R.moveQueue = moveQueue;
  function buyCity(S, k) { const q = S.cities[k].queue[0]; if (!q) return false; const left = Math.ceil((q.cost - q.prog) * 2); if (S.ind < left) return false; S.ind -= left; q.prog = q.cost; return true; }   // buy out the head of a queue at twice the remaining cost
  R.buyCity = buyCity;
  function runCities(S) {
    for (const c of Wd.CITIES) {
      const y = S.d.cityYield[c.k]; if (!y) continue;
      const cs = S.cities[c.k];
      const toPool = y.prod * (cs.queue.length ? POOL_SHARE : 0.25), toQ = cs.queue.length ? y.prod - toPool : 0;
      let inc = toPool * POOL_SCALE * D.DIFF[S.diff].push; if (S.debt > 0) { const pay = Math.min(S.debt, inc); S.debt -= pay; inc -= pay; }      // ROUND4: a crisis levy is paid out of income first
      S.ind += inc;
      if (cs.queue.length) {
        const q = cs.queue[0]; q.prog += toQ;
        if (q.prog >= q.cost) {
          cs.queue.shift();
          if (q.kind === 'unit') { if (S.units.length < 30) { const u = addUnit(S, q.id, c.hex); u.mp = 0; log(S, 'built', c.name + ' completes a new ' + D.UNITS[q.id].name + '.', c.hex); S.stat.units = (S.stat.units || 0) + 1; } }
          else { cs.bld[q.id] = true; log(S, 'built', c.name + ' completes its ' + D.CITY_BUILDS[q.id].name + '.', c.hex); if (q.id === 'academy') addSpecialist(S, c); }
        }
      }
    }
  }
  function addSpecialist(S, c) { const fem = rnd(S) < 0.5; S.people.push({ id: S.people.length, name: pick(S, fem ? D.NAMES.f : D.NAMES.m) + ' ' + pick(S, D.NAMES.s), model: pick(S, fem ? D.FEMALE : D.MALE), f: fem, field: pick(S, D.LAB_ORDER), skill: 2, bloc: c.bloc, age: 30, job: 'Graduate' }); }

  /* ---------- edicts ---------- */
  function edict(S, id) {
    const e = D.EDICTS[id]; if (!e || S.pc < e.pc || (S.edicts[id] > S.turn && e.turns > 1)) return false;
    S.pc -= e.pc; S.edicts[id] = S.turn + e.turns;
    const co = coalition(S);
    if (id === 'order') { for (const b of co) { b.stab = clamp(b.stab + 8, 0, 100); b.trust = clamp(b.trust - 2, 0, 100); } }
    if (id === 'crash_ind') for (const b of co) b.stab = clamp(b.stab - 3, 0, 100);
    if (id === 'crash_kp') for (const b of co) b.stab = clamp(b.stab - 2, 0, 100);
    if (id === 'routes') S.cuts = {};
    if (id === 'relief') { S.food += 30; let w = null; for (const b of co) if (!w || b.stab < w.stab) w = b; if (w) { w.trust = clamp(w.trust + 2, 0, 100); w.stab = clamp(w.stab + 3, 0, 100); } }
    log(S, 'edict', e.name + '.'); derive(S); return true;
  }
  R.edict = edict;

  /* ---------- impacts: schedule, forecast cone, effects ---------- */
  function scheduleImpacts(S, diff) {
    const n = 16 + Math.round(diff.ev * 8), pops = Wd.CITIES.map((c) => c.cls * c.cls);
    const tot = pops.reduce((a, b) => a + b, 0);
    let t = S.doomTurn;
    for (let i = 0; i < n; i++) {
      let hex, sea = rnd(S) < 0.22;
      if (!sea) { let x = rnd(S) * tot, k = 0; while (k < pops.length - 1 && (x -= pops[k]) > 0) k++; const c = Wd.CITIES[k]; const near = Wd.hexRing(c.hex, 2).filter(Wd.isLand); hex = near[(rnd(S) * near.length) | 0]; }
      else { let h; do { h = (rnd(S) * N) | 0; } while (Wd.isLand(h) || Math.abs(Wd.lat(h)) > 60); hex = h; }
      const size = rnd(S) < 0.55 ? 1 : rnd(S) < 0.7 ? 2 : 3;
      const ring = Wd.hexRing(hex, 6).filter((h) => h !== hex), off = ring[(rnd(S) * ring.length) | 0];
      S.impacts.push({ t: Math.round(t), hex, size, sea, off, unc0: 11 + Math.floor(rnd(S) * 4), landed: false, deflected: false });
      t += 0.6 + rnd(S) * (i < n / 2 ? 2.2 : 1.6);
    }
    S.impacts.sort((a, b) => a.t - b.t);
  }
  function astroLevel(S) { return clamp((uOf(S, 'rv') + uOf(S, 'transit') + uOf(S, 'ao') + uOf(S, 'coron') + uOf(S, 'spectro') + uOf(S, 'interf')) / 12, 0, 1.2); }
  R.astroLevel = astroLevel;
  function horizon(S) { return Math.round(5 + 26 * astroLevel(S)); }       // quarters ahead an impact can be forecast (MODEL)
  R.horizon = horizon;
  function forecast(S) {                               // [{i, t, in, hex(predicted), unc (hexes), size}] for impacts inside the horizon
    const hz = horizon(S), out = [], a = astroLevel(S);
    S.impacts.forEach((im, i) => {
      if (im.landed || im.deflected) return;
      const dt = im.t - S.turn; if (dt > hz || dt < 0) return;
      const f = clamp(1 - 0.78 * Math.min(1, a), 0.12, 1) * (0.35 + 0.65 * Math.min(1, dt / 14));
      const unc = Math.max(0.6, im.unc0 * f);
      // the predicted centre slides from the offset point towards the truth as the cone tightens
      const c = Wd.cube(im.hex), o = Wd.cube(im.off), k = clamp(unc / im.unc0, 0, 1);
      const px = c[0] + (o[0] - c[0]) * k * 0.5, pz = c[2] + (o[2] - c[2]) * k * 0.5;
      const r = Math.round(pz), q = Math.round(px + (r - (r & 1)) / 2);
      out.push({ i, t: im.t, in: dt, hex: Wd.id(q, clamp(r, 0, Wd.H - 1)), unc, size: im.size, sea: im.sea });
    });
    return out;
  }
  R.forecast = forecast;
  function runImpacts(S) {
    const landing = [];
    for (const im of S.impacts) {
      if (im.landed || im.deflected || im.t > S.turn) continue;
      const lvl = uOf(S, 'deflect'), a = astroLevel(S);
      const p = lvl * 0.085 * (0.5 + 0.5 * a) / D.DIFF[S.diff].defl;
      if (lvl > 0 && rnd(S) < p) { im.deflected = true; S.stat.deflected = (S.stat.deflected || 0) + 1; log(S, 'impact', 'A kinetic impactor nudges a fragment off course. It misses ' + Wd.BLOCS[Math.max(0, blocOf(im.hex))].name + '.', im.hex); continue; }
      land(S, im); landing.push(im);
    }
    return landing;
  }
  function land(S, im) {
    im.landed = true; S.stat.impacts++;
    const r = im.size, centre = im.hex, name = blocOf(centre) >= 0 ? Wd.BLOCS[blocOf(centre)].name : 'the ocean';
    for (const h of Wd.hexRing(centre, r)) {
      const d = Wd.dist(h, centre);
      if (S.imps[h] && !S.imps[h].damaged && d <= r) { if (d <= Math.max(0, r - 1) || rnd(S) < 0.5) { S.imps[h].damaged = true; if (d <= r - 1 || r >= 3) { delete S.imps[h]; for (const u of S.units) if (u.build === h) u.build = null; } } }
    }
    // people
    let lost = 0; const inRing = new Set(Wd.hexRing(centre, r + (im.sea ? 4 : 1)));
    for (const c of Wd.CITIES) if (inRing.has(c.hex)) { const sb = S.blocs[c.bloc], b = Wd.BLOCS[c.bloc], d = Wd.dist(c.hex, centre); const share = Wd.POPCLS[c.cls] / b.pop, shelter = shelterFor(S, c.hex); const k = (im.sea ? 0.25 : 1) * (1 - d / (r + 3)) * (1 - shelter); const dead = share * k * 0.7; sb.popLost = clamp(sb.popLost + dead, 0, 0.95); lost += dead * b.pop; sb.stab = clamp(sb.stab - 10 * k * b.exp, 0, 100); }
    S.stat.popLost += lost;
    for (const u of S.units.slice()) if (Wd.dist(u.hex, centre) <= r) { S.units = S.units.filter((x) => x !== u); log(S, 'impact', 'The ' + D.UNITS[u.type].name + ' ' + u.name + ' is lost in the blast.', centre); }
    // dust over the region and winter over the world
    for (const h of Wd.hexRing(centre, r * 2 + 3)) { const d = Wd.dist(h, centre); S.dust[h] = clamp((S.dust[h] || 0) + 0.85 - d * 0.7 / (r * 2 + 3), 0, 1); }
    S.winter = clamp(S.winter + 0.025 * r * r, 0, 0.8);
    S.craters.push({ hex: centre, t: S.turn, r });
    // neighbours lose stability (refugees)
    for (const sb of S.blocs) if (sb.status === 'coalition') sb.stab = clamp(sb.stab - 0.7 * r, 0, 100);
    if (blocOf(centre) >= 0) { const sb = S.blocs[blocOf(centre)]; if (sb.status === 'coalition') sb.trust = clamp(sb.trust - 3, 0, 100); }
    log(S, 'impact', 'IMPACT in ' + name + (im.sea ? ' (ocean, tsunami)' : '') + '. Size ' + r + '. About ' + Math.round(lost) + ' million dead.', centre);
  }
  function shelterFor(S, hex) { let s = 0; for (const h of Wd.hexRing(hex, 2)) { const m = S.imps[h]; if (m && m.type === 'bunker' && m.done && !m.damaged) s += 0.28; } return Math.min(0.7, s + uOf(S, 'bunker') * 0.04); }
  R.shelterFor = shelterFor;

  /* ---------- the ship: designer, modules, pads, the yard ---------- */
  const drive = (S) => D.DRIVES[S.ark.drive];
  function driveAvailable(S, id) { const d = D.DRIVES[id]; for (const k in d.req) if (uOf(S, k) < d.req[k]) return false; return true; }
  R.driveAvailable = driveAvailable;
  function modInfo(S, id) {                          // mass, mix and whether it can be designed now
    const M = D.MODULES[id]; let mass = M.mass, mix = M.mix;
    if (id === 'drive') { const dr = drive(S); mass = dr.mass; mix = id === 'drive' && S.ark.drive === 'sail' ? { alu: .3, ti: .3, re: .3, u: .1 } : M.mix; }
    const miss = []; for (const k in M.req) if (uOf(S, k) < M.req[k]) miss.push(D.NODE[k].name + ' ' + D.UNDERSTANDING[M.req[k]]);
    if (id === 'drive' && !driveAvailable(S, S.ark.drive)) miss.push(drive(S).name + ' not mastered');
    return { id, mass, mix, miss, ok: !miss.length };
  }
  R.modInfo = modInfo;
  function wanted(S) { return D.MODULE_ORDER.filter((id) => id === 'yardcore' || S.ark.want[id]); }
  R.wanted = wanted;
  function setWant(S, id, on) {
    if (id === 'yardcore') return false;
    if (on) { if (!modInfo(S, id).ok) return false; S.ark.want[id] = true; } else { const m = S.ark.mods[id]; if (m && m.lifted > 0) return false; delete S.ark.want[id]; }
    return true;
  }
  R.setWant = setWant;
  function setDrive(S, id) { if (!D.DRIVES[id]) return false; if (S.ark.mods.drive && S.ark.mods.drive.lifted > 0) return false; S.ark.drive = id; return true; }
  R.setDrive = setDrive;
  function modState(S, id) { return S.ark.mods[id] || (S.ark.mods[id] = { stage: 'plan', lifted: 0, mass: modInfo(S, id).mass, asmLeft: 0, testLeft: 0, fault: false, tested: false, mix: modInfo(S, id).mix }); }
  R.modState = modState;
  function padInfo(S, h) {
    const m = S.imps[h]; if (!m || m.type !== 'pad' || !m.done) return null;
    const la = Math.abs(Wd.lat(h)) * Math.PI / 180, eq = 0.7 + 0.5 * Math.cos(la) * Math.cos(la);   // MODEL: equator is worth 20 percent more payload than the mid-latitudes, 40 percent more than the high
    const tech = 1 + 0.18 * uOf(S, 'launch') + 0.06 * uOf(S, 'chem'), power = S.power.ratio;
    const cap = PAD_LIFT * eq * tech * power * (S.edicts.hold > S.turn ? 0 : 1);
    return { cap, eq, store: m.store || {}, tot: Object.values(m.store || {}).reduce((a, b) => a + b, 0), target: m.target || null, damaged: !!m.damaged };
  }
  R.padInfo = padInfo;
  function setPadTarget(S, h, id) { const m = S.imps[h]; if (!m || m.type !== 'pad') return false; m.target = id; return true; }
  R.setPadTarget = setPadTarget;
  function runPads(S) {
    if (S.hold > 0) { S.hold--; return; }
    const need = {};
    for (const h in S.imps) {
      const m = S.imps[h]; if (m.type !== 'pad' || !m.done || !coalitionHex(S, +h) || m.damaged) continue;
      const info = padInfo(S, +h); if (!info) continue;
      let id = m.target; const mods = wanted(S);
      // a pad with no target (or one whose module is finished) takes the next module that still needs ore it holds, yard core first: a new player never has to assign pads (ROUND2 part two)
      const open = (x) => { const q = modState(S, x); return mods.includes(x) && (q.stage === 'plan' || q.stage === 'lifting') && q.mass - q.lifted > 1e-6 && (x === 'yardcore' || S.ark.mods.yardcore); };
      if (!id || !open(id)) { id = mods.find((x) => open(x) && Object.keys(modState(S, x).mix).some((r) => (m.store && m.store[r] || 0) > 0)) || null; }
      if (!id) continue;
      const st = modState(S, id);
      if (st.stage !== 'plan' && st.stage !== 'lifting') continue;
      if (id !== 'yardcore' && !S.ark.mods.yardcore) continue;
      const left = st.mass - st.lifted; if (left <= 0) continue;
      // each ore the module still needs is lifted from this pad's own store, up to the pad's capacity and what Industry pays for
      st.got = st.got || {};
      let budget = info.cap, kt = 0; const indPer = D.MODULES[id].ind;
      for (const r in st.mix) {
        const need = st.mass * st.mix[r] - (st.got[r] || 0); if (need <= 1e-6) continue;
        const take = Math.floor(Math.min(budget, m.store[r] || 0, need, S.ind / indPer) * 10) / 10;
        if (take <= 0) continue;
        m.store[r] -= take; st.got[r] = (st.got[r] || 0) + take; budget -= take; kt += take; S.ind -= take * indPer;
      }
      if (kt < 0.05) { m.starved = (m.starved || 0) + 1; continue; }
      st.lifted = Math.min(st.mass, Object.values(st.got).reduce((x, y) => x + y, 0)); st.stage = 'lifting'; m.starved = 0;
      const fail = (S.risk > 0 ? 0.08 : 0.03) * (1 - 0.14 * uOf(S, 'launch')) / Math.max(0.5, info.eq);
      const boom = rnd(S) < fail;
      S.stat.launches++; S.stat.kt += kt; if (!S.stat.firstLaunch) S.stat.firstLaunch = S.turn;
      S.launches.push({ hex: +h, mod: id, kt, turn: S.turn, fail: boom });
      if (boom) { let back = kt; for (const r in st.got) { const dd = Math.min(st.got[r], back * (st.got[r] / Math.max(0.01, st.lifted + kt))); st.got[r] -= dd; } st.lifted = Object.values(st.got).reduce((x, y) => x + y, 0); S.stat.fails = (S.stat.fails || 0) + 1; log(S, 'launch', 'A launch from ' + padName(+h) + ' fails. ' + kt.toFixed(1) + ' kt of ' + D.MODULES[id].name + ' is lost.', +h); S.pc = Math.max(0, S.pc - 0); for (const b of coalition(S)) b.stab = clamp(b.stab - 1, 0, 100); }
      else log(S, 'launch', padName(+h) + ': ' + kt.toFixed(1) + ' kt of ' + D.MODULES[id].name + ' lifted.', +h);
      if (st.lifted >= st.mass - 0.6 && !boom) { for (const r in st.mix) st.got[r] = st.mass * st.mix[r]; st.lifted = st.mass; }
      if (st.lifted >= st.mass - 1e-6 && !boom) { st.stage = 'orbit'; log(S, 'orbit', D.MODULES[id].name + ' is in orbit.'); if (id === 'yardcore') { st.stage = 'built'; S.ark.yard = true; log(S, 'orbit', 'The yard core is up. Assembly can begin.'); } }
    }
    if (S.risk > 0) S.risk--;
  }
  function padName(h) { let b = null, bd = 99; for (const c of Wd.CITIES) { const d = Wd.dist(c.hex, h); if (d < bd) { bd = d; b = c; } } return 'Pad near ' + (b ? b.name : 'the coast'); }
  R.padName = padName;
  function runYard(S) {
    if (!S.ark.yard) return;
    const slots = 1 + Math.floor((uOf(S, 'assembly') + uOf(S, 'robot')) / 4);
    let busy = 0;
    for (const id of wanted(S)) { const st = S.ark.mods[id]; if (st && st.stage === 'assembly') busy++; }
    for (const id of wanted(S)) {
      const st = S.ark.mods[id]; if (!st) continue; const M = D.MODULES[id];
      if (st.stage === 'orbit' && busy < slots) { st.stage = 'assembly'; st.asmLeft = M.asm; busy++; }
      if (st.stage === 'assembly') {
        if (S.power.ratio < 0.3) continue; st.asmLeft--; if (st.asmLeft <= 0) {
          st.stage = 'built'; const fc = faultChance(S, id); st.fault = rnd(S) < fc; st.rel = relBase(S, id);
          log(S, 'orbit', M.name + ' is assembled in orbit.'); S.stat.built++;
        }
      }
      if (st.stage === 'testing') { st.testLeft--; if (st.testLeft <= 0) { st.stage = 'built'; st.tested = true; if (st.fault) { st.fault = false; log(S, 'orbit', 'Testing of the ' + M.name + ' finds a hidden fault. It is corrected.'); } else log(S, 'orbit', 'Testing of the ' + M.name + ' passes.'); st.rel = Math.min(1, st.rel + 0.07); } }
    }
  }
  function techT(S, ids) { if (!ids.length) return 0.5; let s = 0; for (const id of ids) s += uOf(S, id); return clamp(s / ids.length / 4, 0, 1); }
  function relNodes(S, id) { return id === 'drive' ? drive(S).nodes : D.MODULES[id].rel; }
  function relBase(S, id) { return 0.78 + 0.18 * techT(S, relNodes(S, id)); }                     // MODEL
  function faultChance(S, id) { return clamp(0.34 - 0.2 * techT(S, relNodes(S, id)), 0.05, 0.4); }   // MODEL: chance of a hidden fault in an untested module
  function testModule(S, id) { const st = S.ark.mods[id]; if (!st || st.stage !== 'built' || st.tested || id === 'yardcore') return false; st.stage = 'testing'; st.testLeft = D.MODULES[id].test; return true; }
  R.testModule = testModule;
  function shipStats(S) {
    const dr = drive(S), ids = wanted(S).filter((id) => id !== 'yardcore');
    let mass = 0, power = 0, rel = 0, wsum = 0; const built = {};
    for (const id of ids) { const st = S.ark.mods[id]; const mi = modInfo(S, id); mass += mi.mass; if (st && st.stage === 'built') built[id] = st; }
    const c = clamp(dr.c0 * Math.sqrt(dr.m0 / Math.max(mass, 40)), 0.01, dr.c0 * 1.1), trip = Math.round(D.PROXIMA_LY / c + dr.brake);
    for (const id of ids) { const st = built[id], M = D.MODULES[id]; wsum += M.w; let r = st ? st.rel * (st.fault ? 0.55 : 1) : 0; rel += M.w * r; }
    rel = wsum ? rel / wsum : 0;
    const req = D.MODULE_ORDER.filter((id) => D.MODULES[id].required && id !== 'yardcore');
    const missing = req.filter((id) => !built[id]);
    const berths = (built.hull ? D.MODULES.hull.berths : 0) + (built.spin ? D.MODULES.spin.berths : 0);
    const feeds = built.farms ? D.MODULES.farms.feeds : 0;
    return { mass, trip, cruise: c, rel, missing, berths: Math.min(berths, feeds || berths), rawBerths: berths, feeds, built, viable: missing.length === 0, power: drive(S).power };
  }
  R.shipStats = shipStats;
  function shipProgress(S) {
    const ids = wanted(S).filter((id) => id !== 'yardcore'); if (!ids.length) return 0;
    let a = 0, b = 0; for (const id of ids) { const mass = modInfo(S, id).mass, st = S.ark.mods[id]; b += mass; if (st) a += st.stage === 'built' || st.stage === 'tested' ? mass : st.lifted * (st.stage === 'orbit' || st.stage === 'assembly' ? 1 : 0.85); }
    return b ? a / b : 0;
  }
  R.shipProgress = shipProgress;
  /* Ore needed against ore on hand: [{res, need, have(pads), mines}] */
  function oreBalance(S) {
    const need = {}, pads = {};
    for (const id of wanted(S)) { const st = modState(S, id), left = Math.max(0, st.mass - st.lifted); for (const r in st.mix) need[r] = (need[r] || 0) + left * st.mix[r]; }
    for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.store) for (const r in m.store) pads[r] = (pads[r] || 0) + m.store[r]; }
    return Wd.RES_IDS.map((r) => ({ res: r, need: need[r] || 0, pads: pads[r] || 0 }));
  }
  R.oreBalance = oreBalance;

  /* ---------- mines, farms: produce each quarter ---------- */
  function runMines(S) {
    for (const h in S.imps) {
      const m = S.imps[h]; if (m.type !== 'mine' || !m.done || m.damaged || !coalitionHex(S, +h)) continue;
      const res = Wd.res[h]; if (!res) continue;
      const out = (2 + (Wd.rich[h] - 1) * 1.1) * (1 + 0.08 * uOf(S, 'alloy')) * S.power.ratio * (1 - (S.dust[+h] || 0) * 0.5);
      m.store = m.store || {}; m.store[res] = Math.min(MINE_CAP, (m.store[res] || 0) + out);
    }
  }
  /* ---------- engineers at work ---------- */
  function runBuilders(S) {
    for (const u of S.units) {
      if (u.type !== 'engineer' || u.build == null) continue;
      const m = S.imps[u.build]; if (!m || m.done || u.hex !== u.build) { u.build = null; continue; }
      let crew = 0; for (const v of S.units) if (v.type === 'engineer' && v.build === u.build) crew++;
      m.left -= 1 + (crew > 1 ? 0.5 : 0) + uOf(S, 'robot') * 0.1;
      if (m.left <= 0) { m.done = true; S.stat.improved = (S.stat.improved || 0) + 1; log(S, 'built', D.IMPROVEMENTS[m.type].name + (m.kind ? ' (' + D.LAB_KINDS[m.kind].name + ')' : '') + ' stands.', u.hex); for (const v of S.units) if (v.build === u.build) { v.build = null; v.mp = 0; } }
    }
  }

  /* ---------- the rivals ---------- */
  function runRivals(S) {
    const corp = S.corp;
    if (corp.status === 'hidden' || corp.status === 'seen') {
      let boost = 1; for (const sb of S.blocs) if (sb.rival === 'corp' && sb.status === 'free') boost += 0.08;
      if (corp.delay > 0) corp.delay--; else corp.prog = Math.min(100, corp.prog + corp.rate * boost);
      if (!corp.seen && corp.prog > 22) { corp.seen = true; corp.status = 'seen'; log(S, 'rival', 'Satellite pictures show a private yard rising on the equator of South America. A consortium is building its own ark.', corp.hex); }
      if (corp.prog >= 100 && S.turn >= 20) {
        corp.status = 'launched'; log(S, 'rival', 'THE CORPORATE ARK LEAVES. A consortium has launched a private ship with its own people. Trust in the Authority falls.', corp.hex);
        for (const b of coalition(S)) { b.trust = clamp(b.trust - 8, 0, 100); b.stab = clamp(b.stab - 6, 0, 100); } S.fac.corporates = clamp(S.fac.corporates + 10, 0, 100); S.fac.lotterists = clamp(S.fac.lotterists - 8, 0, 100);
      }
    }
    // Stayers: bunkers, aligned blocs, deflection and weather research
    let bunkers = 0; for (const h in S.imps) if (S.imps[h].type === 'bunker' && S.imps[h].done) bunkers++;
    let aligned = 0; for (const sb of S.blocs) if (sb.rival === 'stay' || (sb.status === 'coalition' && Wd.BLOCS[sb.i].lean === 'stayers')) aligned++;
    S.stay.rate = (0.02 + bunkers * 0.07 + aligned * 0.02 + uOf(S, 'weather') * 0.12 + uOf(S, 'deflect') * 0.15) * (S.fac.stayers / 25) * 0.5 * STAY_K * (D.DIFF[S.diff || S.difficulty || 'standard'].stay || 1) / D.DIFF[S.diff || S.difficulty || 'standard'].defl * (S.pkg === 'blueprint' ? 0 : 1);
    S.stay.prog = clamp(S.stay.prog + S.stay.rate, 0, 100);
    // as the Stayers grow they pull support away from the ship
    if (S.stay.prog > 40) { S.fac.leavers = clamp(S.fac.leavers - 0.08, 0, 100); }
  }
  function corpSabotage(S, uid) {
    const u = S.units.find((x) => x.id === uid); if (!u || u.type !== 'envoy' || u.hex !== S.corp.hex || S.corp.status === 'launched') return null;
    const ok = rnd(S) < 0.5 + (u.skill - 1) * 0.06; u.mp = 0;
    if (ok) { S.corp.delay += 14; S.corp.prog = Math.max(0, S.corp.prog - 8); log(S, 'rival', 'A quiet fire in the corporate yard costs them a year.', S.corp.hex); S.fac.corporates = clamp(S.fac.corporates - 3, 0, 100); }
    else { log(S, 'rival', 'The saboteur is caught. The consortium goes to the press. Trust falls.', S.corp.hex); for (const b of coalition(S)) b.trust = clamp(b.trust - 3, 0, 100); S.units = S.units.filter((x) => x !== u); }
    return ok;
  }
  R.corpSabotage = corpSabotage;
  function corpBuyout(S) { const c = S.corp; if (c.status !== 'seen' && c.status !== 'hidden') return false; const cost = Math.round(260 * (1 + c.prog / 100)); if (S.ind < cost || S.pc < 6) return false; S.ind -= cost; S.pc -= 6; c.status = 'bought'; S.ind += 40 + c.prog * 3; S.kp += 100; S.fac.corporates = clamp(S.fac.corporates - 12, 0, 100); log(S, 'rival', 'The Authority buys out the consortium. Its yard, crews and designs now serve the Ark.', c.hex); return true; }
  R.corpBuyout = corpBuyout;
  function corpJoin(S, uid) { const c = S.corp; const u = S.units.find((x) => x.id === uid); if (!u || u.hex !== c.hex || (c.status !== 'seen' && c.status !== 'hidden')) return false; if (S.fac.corporates < 25) return false; c.status = 'joined'; S.seatsOwed += 500; S.ind += 120 + c.prog * 3; S.kp += 80; S.fac.corporates = clamp(S.fac.corporates + 10, 0, 100); S.fac.lotterists = clamp(S.fac.lotterists - 8, 0, 100); log(S, 'rival', 'The consortium joins the Ark programme. Five hundred berths are theirs.', c.hex); return true; }
  R.corpJoin = corpJoin;

  /* ---------- obligations ---------- */
  function runObligations(S) {
    for (const o of S.obs) {
      if (o.done || o.failed) continue;
      let ok = false; const kind = o.kind === 'lab' ? 'lab' : o.kind;
      for (const h of Wd.blocHexes[o.bloc]) { const m = S.imps[h]; if (m && m.done && m.type === kind) { ok = true; break; } }
      if (ok) { o.done = true; S.blocs[o.bloc].trust = clamp(S.blocs[o.bloc].trust + 5, 0, 100); log(S, 'join', 'You keep your word to ' + Wd.BLOCS[o.bloc].name + ': the ' + D.IMPROVEMENTS[kind].name.toLowerCase() + ' stands. Trust rises.'); }
      else if (S.turn > o.due) { o.failed = true; const sb = S.blocs[o.bloc]; sb.trust = clamp(sb.trust - 14, 0, 100); sb.stab = clamp(sb.stab - 6, 0, 100); log(S, 'fail', Wd.BLOCS[o.bloc].name + ' says you broke your word about the ' + D.IMPROVEMENTS[kind].name.toLowerCase() + '. Trust collapses.'); }
    }
  }

  /* ---------- society: stability, food, trust ---------- */
  const DEPOT_STAB = 4;       // TUNING (P1-04): stability target a finished Relief depot adds to its bloc (two count). Bots never build it, so no band moves.
  function depotsIn(S, bi) { let n = 0; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'depot' && m.done && blocOf(+h) === bi) n++; } return n; }
  function runSociety(S) {
    const d = S.d, bal = d.food - d.eat;
    S.food = clamp(S.food + bal * 0.5, -40, 200);
    const famine = S.food < 0;
    S.winter = clamp(S.winter - 0.004, 0, 0.8);
    for (const h in S.dust) { S.dust[h] = S.dust[h] * 0.965; if (S.dust[h] < 0.03) delete S.dust[h]; }
    const afterDoom = Math.max(0, S.turn - S.doomTurn);
    for (const sb of coalition(S)) {
      const b = Wd.BLOCS[sb.i];
      let target = b.stab + 6 + (S.power.ratio < 0.6 ? -4 : 0) - S.winter * 30 - (famine ? 14 : 0) - Math.min(12, afterDoom * 0.15);
      for (const c of S.cities) if (Wd.CITIES[c.k].bloc === sb.i && c.bld.clinic) target += 1.2;
      target += DEPOT_STAB * Math.min(2, depotsIn(S, sb.i));      // the early Industry sink (P1-04): a 30 Industry depot, up to two a bloc
      // seats owed and pledges that cut against the leaning of a bloc sour the mood a little
      sb.stab = clamp(sb.stab + (target - sb.stab) * 0.1, 0, 100);
      sb.trust = clamp(sb.trust + (S.stab > 55 ? 0.06 : -0.1) + (S.stat.launches ? 0.04 : 0) - (sb.stab < 30 ? 0.3 : 0), 0, 100);
      if (sb.trust < 14 && sb.since >= 0 && S.turn - sb.since > 6 && rnd(S) < 0.07) { sb.status = 'free'; sb.cd = S.turn + 12; sb.trust = 24; log(S, 'fail', b.name + ' walks out of the coalition.', b.capHex); }
    }
    for (const sb of S.blocs) if (sb.status === 'free') { sb.trust = clamp(sb.trust + (S.stat.launches ? 0.1 : 0.03) - afterDoom * 0.01, 0, 100); }
    for (const k in S.fac) S.fac[k] = clamp(S.fac[k] + (S.fac[k] > 22 ? -0.05 : 0.04), 0, 100);
    if (S.cutStreak < 0) S.cutStreak = 0;
  }


  /* ---------- scripted crises (ROUND 4: Hard and Cruel; see D.CRISES and DELEGATED_CHOICES) ---------- */
  const GRAN_OK = 8, SPARE_MW = 28, CLINICS_OK = 8, COUP_STAB = 55, COUP_TRUST = 50;      // TUNING: the free answers (the state that averts the blow without paying)
  const EARLY_SHIFT = 8, EARLY_KEEP = 2;                                                  // TUNING: quarters the first impact and Boarding Day move; with the retracking, how many
  function crisisSetup(S, diff) {
    S.crises = []; S.slump = []; S.debt = 0;
    const c = diff.crisis; if (!c || S.pkg !== 'standard') return;
    S.deadline = S.doomTurn + c.grace;
    c.list.forEach((key, i) => S.crises.push({ key, due: Math.round(S.doomTurn * c.at[i]), open: Math.max(1, Math.round(S.doomTurn * c.at[i]) - c.lead), state: 'wait', cost: 0, bloc: -1 }));
  }
  function slumpMult(S) { let prod = 1, kp = 1; for (const s of (S.slump || [])) if (s.until > S.turn) { prod *= s.prod; kp *= s.kp; } return { prod, kp }; }
  R.slumpMult = slumpMult;
  function cityHeld(S, b) { let n = 0; for (const c of Wd.CITIES) if (S.blocs[c.bloc].status === 'coalition' && S.cities[c.k].bld[b]) n++; return n; }
  function crisisNow(S, c) {        // [the free answer is met right now, what it reads]
    switch (c.key) {
      case 'famine': { const n = cityHeld(S, 'granary'); return [n >= GRAN_OK, n + ' of ' + GRAN_OK + ' granaries']; }
      case 'grid': { const sp = S.power.sup - S.power.dem; return [sp >= SPARE_MW, 'spare power ' + Math.round(sp) + ' of ' + SPARE_MW + ' MW']; }
      case 'plague': { const n = cityHeld(S, 'clinic'); return [n >= CLINICS_OK, n + ' of ' + CLINICS_OK + ' clinics']; }
      case 'coup': { const b = S.blocs[c.bloc]; if (!b) return [false, '']; return [b.status === 'coalition' && b.stab >= COUP_STAB && b.trust >= COUP_TRUST, 'stability ' + Math.round(b.stab) + ', trust ' + Math.round(b.trust)]; }
      default: return [false, ''];
    }
  }
  R.crisisNow = crisisNow;
  function fill(t, v) { return t.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)); }
  function crisisVars(S, c) {
    const def = D.CRISES[c.key], b = S.blocs[c.bloc], now = crisisNow(S, c)[1];
    const v = { left: Math.max(0, c.due - S.turn), cost: c.cost, now, GRAN_OK, SPARE_MW, CLINICS_OK, COUP_STAB, COUP_TRUST, shift: EARLY_SHIFT, keep: EARLY_KEEP, bloc: b ? Wd.BLOCS[c.bloc].name : '', stab: b ? Math.round(b.stab) : 0, trust: b ? Math.round(b.trust) : 0 };
    v.ok = fill(def.ok, v); v.pen = fill(def.pen, v); return v;
  }
  function crisisTitle(S, c) { return fill(D.CRISES[c.key].title, crisisVars(S, c)); }
  function crisisInfo(S) {      // what the Next strip and the rail show: every announced crisis not yet over
    const out = [];
    for (const c of (S.crises || [])) {
      if (c.state !== 'open' && c.state !== 'prepared') continue;
      const v = crisisVars(S, c), now = crisisNow(S, c), def = D.CRISES[c.key];
      out.push({ key: c.key, title: crisisTitle(S, c), left: v.left, due: c.due, state: c.state, cost: c.cost, pcs: def.pcs || 0, met: now[0], now: now[1], ok: v.ok, pen: v.pen });
    }
    return out;
  }
  R.crisisInfo = crisisInfo;
  function crisisPrepare(S, key) {
    const c = (S.crises || []).find((x) => x.key === key && x.state === 'open'); if (!c) return false;
    const def = D.CRISES[key]; if (def.pcs && S.pc < def.pcs) return false;
    S.pc -= def.pcs || 0;
    const now = Math.min(S.ind, c.cost); S.ind -= now; S.debt = (S.debt || 0) + c.cost - now; c.state = 'prepared'; S.stat.levy = (S.stat.levy || 0) + c.cost;
    if (key === 'coup') { const b = S.blocs[c.bloc]; if (b) { b.stab = clamp(b.stab + 12, 0, 100); b.trust = clamp(b.trust + 10, 0, 100); } }
    log(S, 'crisis', 'Prepared for: ' + crisisTitle(S, c).toLowerCase() + '. ' + c.cost + ' Industry will come out of income.');
    derive(S); return true;
  }
  R.crisisPrepare = crisisPrepare;
  function raiseCrisis(S, c) {
    const def = D.CRISES[c.key];
    if (c.key === 'coup') { let w = null; for (const b of coalition(S)) if (!w || b.stab + b.trust < w.stab + w.trust) w = b; if (!w) { c.state = 'over'; return; } c.bloc = w.i; }
    c.cost = Math.max(20, Math.round(def.q * ((D.DIFF[S.diff].crisis || {}).k || 1) * Math.max(8, S.d.income) * (1 - (S.crDisc || 0)))); S.crDisc = 0;      // ROUND 7: a dealing can pre-pay part of the next crisis (or, never so far, raise it)
    c.state = 'open'; const v = crisisVars(S, c);
    S.pending.push({ kind: 'event', key: 'crisis_' + c.key, crisisKey: c.key, title: crisisTitle(S, c), text: fill(def.text, v), pic: def.pic, who: def.who,
      options: [{ label: 'Prepare now', tip: 'Taken from income until paid. The blow is averted' + (c.key === 'early' ? ' down to ' + EARLY_KEEP + ' quarters' : '') + '.', fx: { levy: c.cost, pcs: def.pcs || 0 } },
                { label: 'Decide later', tip: 'The Next strip keeps the countdown. You can still prepare until it strikes.', fx: {} }], model: pick(S, D.MALE.concat(D.FEMALE)) });
    S.lastEvent = S.turn; log(S, 'crisis', 'Warning: ' + crisisTitle(S, c).toLowerCase() + ' in ' + v.left + ' quarters.');
  }
  function strikeCrisis(S, c) {
    const def = D.CRISES[c.key], t = S.turn; let said = '';
    const lose = (id) => { const st = S.ark.mods[id]; if (!st) return 0; const gone = st.lifted * 0.6; for (const r in (st.got || {})) st.got[r] *= 0.4; st.lifted -= gone; st.stage = 'lifting'; return gone; };
    if (c.key === 'famine') { S.food = Math.max(-40, S.food - 70); for (const b of coalition(S)) b.stab = clamp(b.stab - 10, 0, 100); S.slump.push({ key: 'famine', until: t + 14, prod: 0.45, kp: 1 }); said = 'Famine: food -70, stability -10, output -55% for 14 quarters.'; }
    else if (c.key === 'grid') { S.hold += 6; S.slump.push({ key: 'grid', until: t + 10, prod: 0.7, kp: 0.3 }); said = 'The grids drop: pads idle 6 quarters, Knowledge -70% and output -30% for 10 quarters.'; }
    else if (c.key === 'plague') { for (const b of coalition(S)) b.stab = clamp(b.stab - 3, 0, 100); S.slump.push({ key: 'plague', until: t + 14, prod: 0.5, kp: 0.6 }); said = 'The plague peaks: output -50% and Knowledge -40% for 14 quarters.'; }
    else if (c.key === 'coup') { const sb = S.blocs[c.bloc]; if (sb && sb.status === 'coalition') { sb.status = 'free'; sb.cd = t + 12; sb.trust = 20; sb.stab = Math.min(sb.stab, 35); said = Wd.BLOCS[c.bloc].name + ' leaves the coalition. Its cities and mines no longer count. An Envoy can win it back.'; for (const b of coalition(S)) { b.trust = clamp(b.trust - 5, 0, 100); b.stab = clamp(b.stab - 4, 0, 100); } } }
    else if (c.key === 'sabotage') {
      let best = null, bl = 0; for (const id of wanted(S)) { const st = S.ark.mods[id]; if (st && id !== 'yardcore' && (st.stage === 'plan' || st.stage === 'lifting') && st.lifted > bl) { bl = st.lifted; best = id; } }
      if (best) { const g = lose(best); said = 'Sabotage: ' + g.toFixed(1) + ' kt of the ' + D.MODULES[best].name.toLowerCase() + ' lost.'; }
      else { let tb = null; for (const id of wanted(S)) { const st = S.ark.mods[id]; if (st && id !== 'yardcore' && st.stage === 'built') tb = id; } if (tb) { const st = S.ark.mods[tb]; st.fault = true; st.tested = false; st.rel = Math.max(0.5, st.rel - 0.08); said = 'Sabotage: the ' + D.MODULES[tb].name.toLowerCase() + ' may now hide a fault. Test it again.'; } else { S.hold += 6; said = 'Sabotage: every pad stands idle for 6 quarters.'; } }
    }
    else if (c.key === 'early') { const sh = EARLY_SHIFT; shiftDoom(S, sh); said = 'The first impact and Boarding Day move ' + sh + ' quarters earlier.'; }
    c.state = 'struck'; log(S, 'crisis', said);
    S.pending.push({ kind: 'event', key: 'crisis_' + c.key + '_hit', crisisKey: null, title: crisisTitle(S, c) + ': it has struck', text: said, pic: def.pic, who: def.who, options: [{ label: 'Understood', tip: 'You can still recover. Look at the Next strip.', fx: {} }], model: pick(S, D.MALE.concat(D.FEMALE)) });
  }
  function shiftDoom(S, sh) { S.doomTurn -= sh; S.deadline -= sh; for (const im of S.impacts) if (!im.landed) im.t = Math.max(S.turn + 1, im.t - sh); }
  function runCrises(S) {
    S.slump = (S.slump || []).filter((s) => s.until > S.turn);
    for (const c of (S.crises || [])) {
      if (c.state === 'wait' && S.turn >= c.open) raiseCrisis(S, c);
      else if (c.state === 'open' && S.turn >= c.due) {
        if (c.key !== 'sabotage' && c.key !== 'early' && crisisNow(S, c)[0]) { c.state = 'averted'; log(S, 'crisis', crisisTitle(S, c) + ': averted, ' + crisisNow(S, c)[1] + '.'); }
        else strikeCrisis(S, c);
      } else if (c.state === 'prepared' && S.turn >= c.due) {
        c.state = 'held';
        if (c.key === 'early') { shiftDoom(S, EARLY_KEEP); log(S, 'crisis', 'The retracking holds: the first impact and Boarding Day move only ' + EARLY_KEEP + ' quarters earlier.'); }
        else log(S, 'crisis', crisisTitle(S, c) + ': your preparations hold.');
      }
    }
  }

  /* ---------- ROUND 7: dealings (see data.js D.DEALS). A scheduled offer, never a dice roll: the same seed brings the same offer on the same turn, and nothing here draws from the game's rng
     (so the random events, the map and the crises are exactly as before). Offers start at D.DEAL_FIRST and come every D.DEAL_CADENCE quarters until a few quarters before Boarding Day. ---------- */
  const hash = (S, a, b) => { let t = (((S.seed || 1) * 2654435761) ^ Math.imul(a + 1, 40503) ^ Math.imul(b + 7, 69069)) >>> 0; t = Math.imul(t ^ (t >>> 15), 2246822519) >>> 0; t = Math.imul(t ^ (t >>> 13), 3266489917) >>> 0; return (t ^ (t >>> 16)) >>> 0; };
  // TUNING (v.m below): money is quarters of income, never under a 25 Industry quarter or a sixth of the stockpile (hand play at turn 28: 324 Industry in the bank made a 25 Industry price a rounding error) (early offers were noise next to a 360 pad), 1.3x at turn 12 up to 1.8x at turn 82
  function dealVars(S, key) {
    const u = Math.max(15, S.d.income || 0), tier = clamp(1 + (S.turn - 12) / 70, 1, 2), co = coalition(S), rep = S.d.labs > 0 || hasType(S, 'pad') ? arkReport(S) : null;      // TUNING: tier 1 at turn 12, 2 at turn 82
    const v = { u, tier, m: (q) => Math.max(5, Math.round(q * (D.DEAL_PRICE[S.diff] || 1) * Math.max(u, 25, S.ind / 6) * (0.8 + 0.5 * tier) / 5) * 5), kt: (n) => Math.round(n * tier), kpq: (q) => Math.max(10, Math.round(q * Math.max(2, S.d.kp) / 5) * 5), seats: Math.round(30 * tier) * 2,
      pcc: (n) => Math.round(n * clamp(S.pc / 12, 1, 3)) };      // ROUND 10 (TUNING): a Capital price grows with the Capital in hand (x1 up to 12, x3 at 36 or more). Capital sat at its cap of 40 through quarters 61 to 79 of a hand-played game, so every Capital price was free and the choice was no choice
    const bl = co.length ? co[hash(S, S.turn, 3) % co.length] : null; if (bl) { v.blocI = bl.i; v.bloc = Wd.BLOCS[bl.i].name; } else { v.blocI = -1; v.bloc = 'A nation'; }
    const fr = S.blocs.filter((b) => b.status === 'free' && !(b.cd > S.turn)); if (fr.length) { const f = fr[hash(S, S.turn, 7) % fr.length]; v.freeI = f.i; v.free = Wd.BLOCS[f.i].name; }
    const sh = rep ? rep.short.filter((x) => x.miss > 3) : []; if (sh.length) { const x = sh[hash(S, S.turn, 5) % sh.length]; v.oreRes = x.res; v.ore = ORE_NAME[x.res]; v.short = true; }
    if (key === 'ore' && !v.short) return null;
    return v;
  }
  function dealOk(S, key, v) {
    const need = D.DEALS[key].need || [], diff = D.DIFF[S.diff];
    for (const n of need) {
      if (n === 'pad' && !Object.values(S.imps).some((m) => m.type === 'pad' && m.done)) return false;
      if (n === 'mine' && !Object.values(S.imps).some((m) => m.type === 'mine' && m.done)) return false;
      if (n === 'lab' && !(S.d.labs > 0)) return false;
      if (n === 'free' && v.freeI === undefined) return false;
      if (n === 'hungry' && !(S.food < 80 || (S.d.food - S.d.eat) < 0)) return false;
      if (n === 'blocs2' && coalition(S).length < 2) return false;
      if (n === 'crises' && !(diff.crisis && (S.crises || []).some((c) => c.state === 'wait' || c.state === 'pending' || c.state === undefined || c.state === 'open'))) return false;
    }
    return true;
  }
  function runDeals(S) {
    S.deals = S.deals || { next: D.DEAL_FIRST + hash(S, 0, 1) % 3, at: {}, n: 0 };
    const dl = S.deals; if (S.tut && S.turn < 40 && S.turn >= dl.next) { dl.next = S.turn + 1; return; }      // not while the opening guide is still on the screen
    if (S.turn < dl.next || S.pending.length || S.turn >= S.deadline - 4 || S.over) return;
    if (S.turn - S.lastEvent < 2) { dl.next = S.lastEvent + 2; return; }      // ROUND 10 (TUNING): a Dealing never opens the quarter after a random event or a crisis notice (hand play: five of six Dealings from quarter 44 to 79 came one quarter after another sheet)
    const keys = Object.keys(D.DEALS).filter((k) => S.turn - (dl.at[k] === undefined ? -999 : dl.at[k]) >= D.DEAL_COOL);
    const order = keys.map((k, i) => ({ k, w: hash(S, S.turn, 11 + i) })).sort((a, b) => a.w - b.w);
    for (const o of order) {
      const v = dealVars(S, o.k); if (!v || !dealOk(S, o.k, v)) continue; const def = D.DEALS[o.k];
      S.pending.push({ kind: 'event', key: 'deal_' + o.k, deal: o.k, bloc: o.k === 'court' ? v.freeI : v.blocI, title: def.title, text: def.text(v), pic: def.pic, who: o.k === 'demand' || o.k === 'ore' || o.k === 'summit' ? v.bloc : def.who || 'Dealing', options: def.options(v).map((x) => { const o = Object.assign({}, x), f = o.fx || {}; if (f.ind < 0 || f.pc < 0) o.cost = { ind: f.ind < 0 ? -f.ind : 0, pc: f.pc < 0 ? -f.pc : 0 }; return o; }), model: D.MALE.concat(D.FEMALE)[hash(S, S.turn, 17) % (D.MALE.length + D.FEMALE.length)] });
      dl.at[o.k] = S.turn; dl.n++; dl.next = S.turn + (D.DEAL_CADENCE[S.diff] || 5) + hash(S, S.turn, 19) % 2; S.eventsSeen['deal_' + o.k] = (S.eventsSeen['deal_' + o.k] || 0) + 1; return;
    }
    dl.next = S.turn + 1;      // nothing fits today (no pad yet, no lab): try again next quarter
  }
  function applyDeal(S, ev, fx) {
    const b = ev.bloc >= 0 ? S.blocs[ev.bloc] : null, t = S.turn;
    if (fx.blocTrust && b) b.trust = clamp(b.trust + fx.blocTrust, 0, 100); if (fx.blocStab && b) b.stab = clamp(b.stab + fx.blocStab, 0, 100);
    if (fx.food) S.food = clamp(S.food + fx.food, -40, 200);
    if (fx.boost) { S.slump = S.slump || []; S.slump.push({ key: 'deal', until: t + fx.boost.q, prod: fx.boost.prod, kp: 1 }); }
    if (fx.disc) S.crDisc = Math.min(0.6, (S.crDisc || 0) + fx.disc);
    if (fx.ore) { const pads = Object.keys(S.imps).filter((h) => S.imps[h].type === 'pad' && S.imps[h].done); if (pads.length) { const m = S.imps[pads[0]]; m.store = m.store || {}; m.store[fx.ore.res] = Math.min(PAD_ORE_CAP + 20, (m.store[fx.ore.res] || 0) + fx.ore.kt); } else S.ind += fx.ore.kt * 3; }
    S.stat.deals = (S.stat.deals || 0) + 1;
  }
  R.dealPreview = function (S) { return arkReport(S).eta; };

  /* ---------- random events ---------- */
  function raisePending(S, key) { const e = D.EVENTS[key]; S.pending.push({ kind: 'event', key, title: e.title, text: e.text, pic: e.pic, who: e.who, options: e.options.map((o) => Object.assign({}, o)), model: pick(S, D.MALE.concat(D.FEMALE)) }); S.lastEvent = S.turn; S.eventsSeen[key] = (S.eventsSeen[key] || 0) + 1; }
  const EV_COOL = 40;      // TUNING (ROUND3): the same random event cannot come back within 40 quarters (the lab-publish decision came every 4 to 8)
  function runEvents(S) {
    const diff = D.DIFF[S.diff];
    // the Selection Question is forced a fixed time before the Ark can go
    if (!S.policy.selection && !S.eventsSeen.selection && S.turn >= S.doomTurn - 14 && S.turn >= 30) { raisePending(S, 'selection'); return; }
    if (S.turn - S.lastEvent < 6 || S.turn < 8) return;
    if (rnd(S) < 0.14 * diff.ev) {
      S.evAt = S.evAt || {}; const keys = ['whistle', 'strike', 'blackmarket', 'refugees', 'cult', 'bid', 'publish', 'raid'].filter((k) => S.turn - (S.evAt[k] === undefined ? -999 : S.evAt[k]) >= EV_COOL && !(k === 'bid' && (S.eventsSeen.bid || S.pkg === 'blueprint')) && !(k === 'refugees' && S.turn < S.doomTurn - 10) && !(k === 'strike' && S.stat.launches === 0 && !hasType(S, 'pad')) && !(k === 'raid' && !hasType(S, 'mine')));
      if (!keys.length) return; const key = pick(S, keys); S.evAt[key] = S.turn;
      if (key === 'raid') { const ms = Object.keys(S.imps).filter((h) => S.imps[h].type === 'mine'); const h = +pick(S, ms); const ring = Wd.hexRing(h, 3).filter(Wd.isLand); S.cuts[ring[(rnd(S) * ring.length) | 0]] = S.turn + 6; }
      raisePending(S, key);
    }
    // random cuts on unstable ground
    if (hasType(S, 'mine') && rnd(S) < 0.025 && S.edicts.routes <= S.turn) { const ms = Object.keys(S.imps).filter((h) => S.imps[h].type === 'mine'); const h = +pick(S, ms), ring = Wd.hexRing(h, 3).filter((x) => Wd.isLand(x) && S.blocs[Math.max(0, blocOf(x))].stab < 55); if (ring.length) { const c = ring[(rnd(S) * ring.length) | 0]; S.cuts[c] = S.turn + 5; log(S, 'raid', 'A line near ' + Wd.BLOCS[Math.max(0, blocOf(c))].name + ' is cut. Convoys must go round or clear it.', c); } }
  }
  const hasType = (S, t) => { for (const h in S.imps) if (S.imps[h].type === t) return true; return false; };
  function answerEvent(S, idx) {
    const ev = S.pending[0]; if (!ev || ev.kind !== 'event') return null;
    const op = ev.options[idx]; if (!op) return null; const fx = op.fx || {};
    S.pending.shift();
    if (fx.pc) S.pc = Math.max(0, S.pc + fx.pc); if (fx.ind) S.ind = Math.max(0, S.ind + fx.ind); if (fx.kp) S.kp += fx.kp;
    if (fx.stab) for (const b of coalition(S)) b.stab = clamp(b.stab + fx.stab, 0, 100);
    if (fx.trust) for (const b of coalition(S)) b.trust = clamp(b.trust + fx.trust, 0, 100);
    for (const k in (fx.fac || {})) S.fac[k] = clamp(S.fac[k] + fx.fac[k], 0, 100);
    if (fx.hold) S.hold += fx.hold; if (fx.risk) S.risk += fx.risk; if (fx.seats) S.seatsOwed += fx.seats; if (fx.policy) S.policy.selection = fx.policy;
    if (fx.cutClear) S.cuts = {};
    if (fx.levy != null && ev.crisisKey) crisisPrepare(S, ev.crisisKey);
    if (ev.deal) { applyDeal(S, ev, fx); derive(S); }
    if (fx.rob) for (const u of S.units) if (u.type === 'convoy' && u.load > 0) { u.load = Math.floor(u.load / 2); break; }
    log(S, 'event', ev.title + ': ' + op.label + '.');
    return true;
  }
  R.answerEvent = answerEvent;

  /* ---------- the turn ---------- */
  function step(S) {
    if (S.over) return { over: S.over };
    if (S.pending.length) return { blocked: true };
    S.fresh = [];
    S.turn++;
    derive(S);
    // units: orders, routes, builders
    for (const u of S.units) { u.mp = D.UNITS[u.type].speed; if (u.build != null) continue; if (u.route) routeNext(S, u); advance(S, u); u.ago = 0; }
    runBuilders(S); runMines(S);
    // ROUND3: how many quarters in a row the labs have had nothing switched on (the Next strip warns at 3)
    S.resIdle = (S.d.labs > 0 && S.active.length === 0 && D.NODE_IDS.some((id) => S.know[id].lvl < 4 && !nodeBlockers(S, id).length)) ? (S.resIdle || 0) + 1 : 0;
    S.kp += 0;
    doResearch(S);
    runCities(S); S.ind += S.d.pool * 0;
    runPads(S); runYard(S);
    runRivals(S); runObligations(S);
    const landed = runImpacts(S);
    runSociety(S);
    // political capital: a trickle from stability
    S.pc = Math.min(40, S.pc + 0.9 + S.d.stab / 80 + (S.pledges.length ? 0.1 : 0));
    // pop loss counts against the human total
    if (!S.corp.seen && S.corp.status === 'hidden' && S.turn % 6 === 0) { /* hidden */ }
    runCrises(S);
    runEvents(S); runDeals(S);
    derive(S);
    checkEnd(S);
    return { landed, over: S.over, pending: S.pending.length };
  }
  R.step = step;

  /* ---------- endings ---------- */
  function readyToBoard(S) { const st = shipStats(S); return S.ark.yard && st.viable && st.rel > 0.3 && st.berths > 100; }
  R.readyToBoard = readyToBoard;
  function checkEnd(S) {
    const co = coalition(S);
    if (!S.stat.boardReady && readyToBoard(S)) S.stat.boardReady = S.turn;
    if (S.d.stab < 8 && S.turn > S.doomTurn) S.collapseStreak++; else S.collapseStreak = 0;
    if (S.collapseStreak >= 4 || (co.length === 0 && S.turn > 8)) return finish(S, 'collapse', 'The coalition has come apart. Nothing leaves.');
    if (S.stay.prog >= 100 && uOf(S, 'deflect') >= 3 && uOf(S, 'weather') >= 2 && S.turn >= S.doomTurn - 4) return finish(S, 'stayer', 'The shower is turned and the bunkers hold. Earth survives, scarred. The Ark is not needed.');
    if (S.turn >= S.deadline) {
      if (S.corp.status === 'launched') return finish(S, 'rival', 'The Corporate ark left on its own. Yours did not. Humanity goes on in someone else\'s ship.');
      if (S.stay.prog >= 85 && uOf(S, 'deflect') >= 3) return finish(S, 'stayer', 'The Stayers hold the line. Much is lost, Earth survives.');
      return finish(S, 'collapse', 'Boarding Day passes. The Ark is not ready. The shower does not wait.');
    }
  }
  function finish(S, kind, text) { S.over = kind; S.overText = text; log(S, 'end', text); }

  /* ---------- selection: who boards ---------- */
  function makeRoster(S) {                            // named dossiers, deterministic from the seed and the coalition
    if (S.roster) return S.roster;
    const co = coalition(S), out = []; let id = 0;
    const save = S.rng; S.rng = (S.seed * 40503 + 17) >>> 0;
    for (const sb of co) {
      const b = Wd.BLOCS[sb.i], n = 1 + Math.round(Math.sqrt(b.pop) / 4);
      for (let i = 0; i < Math.min(n, 7); i++) {
        const fem = rnd(S) < 0.5, age = 20 + Math.floor(rnd(S) * 40);
        out.push({ id: id++, name: pick(S, fem ? D.NAMES.f : D.NAMES.m) + ' ' + pick(S, D.NAMES.s), model: pick(S, fem ? D.FEMALE : D.MALE), f: fem, age, job: pick(S, D.JOBS), bloc: sb.i, skill: 0.25 + rnd(S) * 0.75, health: 0.5 + rnd(S) * 0.5, gene: rnd(S), child: false });
      }
    }
    S.rng = save; S.roster = out; return out;
  }
  R.makeRoster = makeRoster;
  function defaultSel(S) {
    const st = shipStats(S), cap = Math.max(0, Math.round(st.berths)), co = coalition(S), tot = co.reduce((a, b) => a + Wd.BLOCS[b.i].pop, 0) || 1;
    const quota = {}; let used = 0;
    for (const b of co) { quota[b.i] = Math.round(cap * Wd.BLOCS[b.i].pop / tot); used += quota[b.i]; }
    let diff = used - cap, ids = Object.keys(quota).sort((x, y) => quota[y] - quota[x]);           // rounding left the quotas one over (6,001 of 6,000): trim the biggest blocs
    for (let k = 0; diff !== 0 && ids.length && k < 5000; k++) { const id = ids[k % ids.length]; if (diff > 0 && quota[id] > 0) { quota[id]--; diff--; } else if (diff < 0) { quota[id]++; diff++; } }
    S.sel = { mode: S.policy.selection || 'mixed', quota, vip: [], cap };
    return S.sel;
  }
  R.defaultSel = defaultSel;
  function selectionResult(S) {
    const sel = S.sel || defaultSel(S), st = shipStats(S), co = coalition(S);
    const cap = Math.round(st.berths); let total = 0, blocs = 0, skillSum = 0, popTot = 0;
    for (const b of co) { const q = sel.quota[b.i] || 0; total += q; if (q > 0) blocs++; popTot += Wd.BLOCS[b.i].pop; }
    const owed = Math.min(S.seatsOwed, cap);
    const mode = sel.mode, lot = mode === 'lottery' ? 1 : mode === 'mixed' ? 0.5 : 0;
    // diversity: how many distinct blocs, how evenly seats follow population, how much is by lot (MODEL)
    let evenness = 0; for (const b of co) { const q = (sel.quota[b.i] || 0) / Math.max(1, total), p = Wd.BLOCS[b.i].pop / popTot; evenness += Math.min(q, p); }
    const div = clamp(0.35 + 0.35 * evenness + 0.2 * lot + 0.1 * Math.min(1, blocs / 14), 0.1, 0.97);
    const vipSk = sel.vip.length / 12;
    const skills = clamp(0.35 + (mode === 'merit' ? 0.3 : mode === 'mixed' ? 0.15 : 0) + 0.25 * vipSk + 0.01 * specialists(S, 'eng'), 0, 1);
    const left = cap - total;
    const seatsOk = total >= owed;
    return { cap, total, left, diversity: div, skills, blocs, owed, seatsOk, vip: sel.vip.length };
  }
  R.selectionResult = selectionResult;
  function setQuota(S, bloc, delta) { const sel = S.sel || defaultSel(S); const r = selectionResult(S); sel.quota[bloc] = clamp((sel.quota[bloc] || 0) + delta, 0, r.cap); return true; }
  R.setQuota = setQuota;
  function setMode(S, mode) { (S.sel || defaultSel(S)).mode = mode; }
  R.setMode = setMode;
  function toggleVip(S, id) { const sel = S.sel || defaultSel(S), i = sel.vip.indexOf(id); if (i >= 0) sel.vip.splice(i, 1); else if (sel.vip.length < 12) sel.vip.push(id); }
  R.toggleVip = toggleVip;

  function board(S) {                                 // Boarding Day: build the Manifest and end
    if (!readyToBoard(S) || S.over) return null;
    const sel = S.sel || defaultSel(S), res = selectionResult(S), st = shipStats(S), M = root.Manifest;
    let count = Math.min(res.total, res.cap);
    if (S.corp.status === 'joined') count = Math.min(res.cap, count + 0);
    const pop = clamp(count - Math.round(Math.max(0, res.owed - res.total) * 0), 100, 200000);
    const k = {}; for (const id of Object.keys(M ? M.NODES : {})) k[id] = S.know[id] ? S.know[id].lvl : 0;
    const a = astroLevel(S);
    const earth = S.stay.prog > 55 ? 'scarred' : (S.stat.popLost < 800 && S.turn < S.doomTurn + 10 ? 'scarred' : 'lost');
    const unkept = S.obs.filter((o) => o.failed).length;
    const owedShort = Math.max(0, res.owed - res.total);
    const outcome = S.corp.status === 'joined' ? 'shared' : (st.rel >= 0.7 && res.total >= 0.4 * res.cap && !st.missing.length && owedShort === 0 ? 'ark_full' : 'ark_comp');
    const fac = S.fac, ftot = Object.values(fac).reduce((x, y) => x + y, 0) || 1; const factions = {}; for (const kf in fac) factions[kf] = Math.round(fac[kf] / ftot * 100) / 100;
    const intel = { atmosphere: clamp(0.15 + 0.7 * ((uOf(S, 'spectro') + uOf(S, 'coron')) / 8), 0, 1), field: clamp(0.1 + 0.6 * ((uOf(S, 'spectro') + uOf(S, 'interf') + uOf(S, 'mag')) / 12), 0, 1),
      flare: clamp(0.25 + 0.7 * ((uOf(S, 'rv') + uOf(S, 'transit')) / 8), 0, 1), water: clamp(0.1 + 0.7 * ((uOf(S, 'coron') + uOf(S, 'spectro') + uOf(S, 'interf')) / 12), 0, 1), rotation: clamp(0.4 + 0.6 * (uOf(S, 'transit') / 4), 0, 1) };
    const out = {
      v: 1, origin: 'part1', kind: 'standard',
      population: { count: pop, young: 0.3, adult: 0.55, old: 0.15 },
      genetic_diversity: Math.round(res.diversity * 100) / 100,
      ship: { name: 'Ark', hull: 'composite', drive: drive(S).name, shielding: S.ark.mods.shield ? 'dust + magnetic' : 'dust', spin_gravity: !!(S.ark.mods.spin && S.ark.mods.spin.stage === 'built'), reactors: 3, cruise_c: Math.round(st.cruise * 1000) / 1000, trip_years: st.trip, reliability: Math.round(st.rel * 100) / 100, mass_t: Math.round(st.mass * 1000) },
      knowledge: k,
      cargo: { seeds: clamp(20 + 18 * countImps(S, 'seedvault') + 2 * uOf(S, 'gene') * 3, 0, 100), embryos: S.ark.mods.embryo && S.ark.mods.embryo.stage === 'built' ? 60 + uOf(S, 'embryo') * 8 : 5, machines: clamp(25 + 5 * uOf(S, 'robot') + S.stat.built * 2, 0, 100), archives: clamp(15 + 22 * countImps(S, 'archive') + (S.ark.mods.archive ? 30 : 0), 0, 100), materials: clamp(Math.round(oreBalance(S).reduce((x, o) => x + o.pads, 0) / 3) + 20, 0, 100) },
      culture: { governance: sel.mode === 'merit' ? 'technocracy' : sel.mode === 'lottery' ? 'assembly' : 'council', trust: Math.round(clamp(coalition(S).reduce((x, b) => x + b.trust, 0) / Math.max(1, coalition(S).length) - unkept * 6, 5, 95)), factions },
      proxima_intel: intel, earth_status: earth, ship_condition: { hull: 1, systems: 1 }, log: S.log.slice(-40).map((l) => dateStr(l.t) + ': ' + l.m)
    };
    S.manifest = out; S.outcome = outcome;
    finish(S, outcome, outcome === 'ark_full' ? 'The Ark departs, whole and ready.' : outcome === 'shared' ? 'The Ark departs as a shared ship, with the consortium aboard.' : 'The Ark departs with flaws it will have to live with.');
    return out;
  }
  R.board = board;
  const countImps = (S, t) => { let n = 0; for (const h in S.imps) if (S.imps[h].type === t && S.imps[h].done) n++; return n; };

  /* ---------- ARK PLAN (v0.84 playtest round): read-only advice, used by Auto engineers, the bots and the Next strip, so the guide and the helpers say the same thing ----------
     A guided Standard run LOST because nothing told the player WHERE to put the first pad and mines (ore sits in a few blocs; an Engineer walks 2 hexes a quarter, so a pad
     built far from its ore costs 20 quarters of walking). The plan finds a pad site near the ore the Ark still needs, the nearest mine site for each ore, the city to queue
     units in, what is short and how long the lifting will take. It never changes the state. */
  const ORE_NAME = { iron: 'iron', alu: 'bauxite', ti: 'titanium', li: 'lithium', u: 'uranium', re: 'rare earths' };
  R.ORE_NAME = ORE_NAME;
  const MINE_RATE = 2.4;     // MODEL: kt a mine adds per quarter (about 2 + (rich - 1) * 1.1 in runMines at average richness)
  const PLAN_PAD_LAT = 0.12; // TUNING: how much latitude counts against a pad site, in hexes of ore distance per degree (a pad at 60 degrees lifts 30 percent less than at the equator)
  const PAD_WAIT = 40;       // TUNING: quarter after which the plan builds the first pad even if the coalition lacks three or more of the Ark's ores
  const PLAN_MISSING = 10;   // TUNING: hexes of distance charged for an ore no coalition land holds yet
  let oreHexMemo = null; const planMemo = new WeakMap(), hubMemo = new WeakMap();
  function oreHexes() { if (oreHexMemo) return oreHexMemo; oreHexMemo = {}; for (const r of Wd.RES_IDS) oreHexMemo[r] = []; for (let h = 0; h < Wd.N; h++) if (Wd.res[h] && oreHexMemo[Wd.res[h]] && Wd.isLand(h) && Wd.terrain[h] !== Wd.T.ICE) oreHexMemo[Wd.res[h]].push(h); return oreHexMemo; }
  function planKey(S) { let n = 0, q = 0; for (const h in S.imps) n++; for (const cs of S.cities) q += cs.queue.length; let d = 0; for (const h in S.imps) if (S.imps[h].done) d++; return S.turn + ':' + coalition(S).length + ':' + n + ':' + d + ':' + S.units.length + ':' + q + ':' + S.ark.want.length; }
  function planOf(S) {
    const k = planKey(S), m = planMemo.get(S); if (m && m.k === k) return m;
    const o = { k, hub: undefined, anchor: undefined }; planMemo.set(S, o); return o;
  }
  /* ore hexes you could still put a mine on (your land, free, no city) */
  function openOre(S, r) { return oreHexes()[r].filter((h) => coalitionHex(S, h) && !S.imps[h] && Wd.cityAt[h] < 0); }
  /* the Ark as planned: the five required parts and the yard core whether or not they are designed yet, plus whatever else was asked for */
  const PLAN_CORE = ['yardcore', 'hull', 'reactor', 'drive', 'shield', 'farms'];
  function planIds(S) { return D.MODULE_ORDER.filter((id) => PLAN_CORE.indexOf(id) >= 0 || id === 'yardcore' || S.ark.want[id]); }
  function oreLeft(S) {
    const need = {}; for (const id of planIds(S)) { const st = S.ark.mods[id], mi = modInfo(S, id), left = st ? Math.max(0, st.mass - st.lifted) : mi.mass, mix = st ? st.mix : mi.mix; if (st && st.stage !== 'plan' && st.stage !== 'lifting') continue; for (const r in mix) need[r] = (need[r] || 0) + left * mix[r]; }
    for (const r of Wd.RES_IDS) need[r] = need[r] || 0; return need;
  }
  function padSite(S) {
    const p = planOf(S); if (p.hub !== undefined) return p.hub;
    let np = 0, nm = 0; for (const h in S.imps) { if (S.imps[h].type === 'pad') np++; else if (S.imps[h].type === 'mine') nm++; }
    const hk = coalition(S).length + ':' + np + ':' + nm + ':' + wanted(S).length; if (hubMemo.has(S) && hubMemo.get(S).k === hk) return (p.hub = hubMemo.get(S).v);
    const need = oreLeft(S); let rs = Wd.RES_IDS.filter((r) => need[r] > 1); if (!rs.length) rs = Wd.RES_IDS.slice();
    const supply = {}; for (const r of rs) supply[r] = oreHexes()[r].filter((h) => coalitionHex(S, h) && (!S.imps[h] || S.imps[h].type === 'mine'));
    let best = null;
    for (let h = 0; h < Wd.N; h++) {
      if (!Wd.isLand(h) || Wd.terrain[h] === Wd.T.ICE || !coalitionHex(S, h) || S.imps[h] || Wd.cityAt[h] >= 0 || Wd.res[h]) continue;
      let s = Math.abs(Wd.lat(h)) * PLAN_PAD_LAT; const miss = [];
      for (const r of rs) { const L = supply[r]; if (!L.length) { s += PLAN_MISSING; miss.push(r); continue; } let bd = 99; for (const g of L) { const d = Wd.dist(h, g); if (d < bd) bd = d; } s += bd; }
      if (!best || s < best.score) best = { hex: h, score: s, missing: miss };
    }
    p.hub = best; hubMemo.set(S, { k: hk, v: best }); return best;
  }
  R.padSite = padSite;
  function planAnchor(S) {        // the hex ore is hauled to: a finished pad, else a pad being built, else the site the plan picks
    const p = planOf(S); if (p.anchor !== undefined) return p.anchor;
    let a = null; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.done) { a = +h; break; } }
    if (a == null) for (const h in S.imps) if (S.imps[h].type === 'pad') { a = +h; break; }
    if (a == null) { const s = padSite(S); a = s ? s.hex : null; }
    p.anchor = a; return a;
  }
  R.planAnchor = planAnchor;
  function mineSite(S, r, claimed) {
    const a = planAnchor(S); let best = null, bd = 1e9;
    for (const h of openOre(S, r)) { if (claimed && claimed.has(h)) continue; const d = a == null ? 0 : Wd.dist(h, a) + (Wd.rich[h] > 1.5 ? -1 : 0); if (d < bd) { bd = d; best = h; } }
    return best;
  }
  R.mineSite = mineSite;
  function nearCity(S, hex) {      // your city nearest a hex (units queued there start near the work); a city whose queue is full (5) cannot take the unit
    let b = null, bd = 1e9; for (const c of Wd.CITIES) { if (S.blocs[c.bloc].status !== 'coalition' || S.cities[c.k].queue.length >= 5) continue; const d = Wd.dist(c.hex, hex) - (S.cities[c.k].queue.length ? 0 : 2) - c.cls * 0.8; if (d < bd) { bd = d; b = c; } }
    return b;
  }
  R.nearCity = nearCity;
  function minesBy(S) { const out = {}; for (const r of Wd.RES_IDS) out[r] = 0; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'mine') out[Wd.res[h]] = (out[Wd.res[h]] || 0) + 1; } return out; }
  function freeBlocsWith(S, r, from) {    // blocs not with you that hold the ore, nearest first
    const out = []; for (const sb of S.blocs) { if (sb.status !== 'free') continue; let n = 0; for (const h of Wd.blocHexes[sb.i]) if (Wd.res[h] === r) n++; if (!n) continue; out.push({ bloc: sb.i, name: Wd.BLOCS[sb.i].name, n, d: from == null ? 0 : Wd.dist(Wd.BLOCS[sb.i].capHex, from) }); }
    return out.sort((a, b) => a.d - b.d);
  }
  R.freeBlocsWith = freeBlocsWith;
  /* The ordered list of what to do next for the Ark. Each step: {act: 'build' | 'queue' | 'win', ...}. The first steps are the ones that matter now. */
  function arkSteps(S) {
    const pm = planOf(S); if (pm.steps) return pm.steps.slice();
    const steps = [], co = counts(S), mines = minesBy(S), need = oreLeft(S), anchor = planAnchor(S);
    const nPads = Object.values(S.imps).filter((m) => m.type === 'pad').length, nMines = Object.values(S.imps).filter((m) => m.type === 'mine').length;
    const labs = {}; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'lab') labs[m.kind] = 1; }
    const nConv = S.units.filter((u) => u.type === 'convoy').length, nEng = S.units.filter((u) => u.type === 'engineer').length;
    const queued = (t) => { let n = 0; for (const cs of S.cities) for (const q of cs.queue) if (q.kind === 'unit' && q.id === t) n++; return n; };
    const ores = Wd.RES_IDS.filter((r) => need[r] > 1).sort((a, b) => need[b] - need[a]);
    const nEnv = S.units.filter((u) => u.type === 'envoy').length, freeN = S.blocs.filter((b) => b.status === 'free').length;
    if (freeN >= 5 && S.turn < 100 && nEnv + queued('envoy') < Math.min(4, 1 + Math.ceil(freeN / 6))) {      // every bloc won raises Industry, and two Envoys cannot reach 24 capitals in time
      let bc = null, bs = -1; for (const c of Wd.CITIES) { if (S.blocs[c.bloc].status !== 'coalition') continue; const q = S.cities[c.k].queue; const sc = c.cls * 10 - q.length * 14 + (q.length ? 0 : 5); if (sc > bs) { bs = sc; bc = c; } }
      if (bc) steps.push({ act: 'queue', unit: 'envoy', city: bc.k, text: 'Queue an Envoy in ' + bc.name + ': every nation you win raises Industry, and ' + nEnv + ' Envoy' + (nEnv > 1 ? 's' : '') + ' cannot reach ' + freeN + ' capitals in time.' });
    }
    if (!labs.eng) steps.push({ act: 'build', type: 'lab', kind: 'eng', text: 'Build an Engineering lab (' + costOf(S, 'lab') + ' Industry): Ark parts (reactor, shield, drive) need it.' });
    const site0 = nPads === 0 ? padSite(S) : null, padOk = site0 && (site0.missing.length <= 2 || S.turn >= PAD_WAIT);      // before the coalition holds most of the ores there is nothing to put a pad beside
    if (nPads === 0 && uOf(S, 'chem') >= 2 && padOk) { const s = site0; steps.push({ act: 'build', type: 'pad', hex: s ? s.hex : null, missing: s ? s.missing : [], text: 'Build the first Launch pad' + (s && s.missing.length ? ' (no land of yours holds ' + s.missing.map((r) => ORE_NAME[r]).join(' and ') + ' yet)' : ' beside the ore') + '.' }); }
    if (nPads === 0 && padOk && anchor != null && uOf(S, 'chem') >= 2 && nEng + queued('engineer') < 8) {       // an Engineer walks 2 hexes a quarter: if none is near the site, an Engineer bought there beats a walk across an ocean
      let nearest = 1e9; for (const u of S.units) if (u.type === 'engineer') nearest = Math.min(nearest, Wd.dist(u.hex, anchor) / D.UNITS.engineer.speed);
      if (nearest > 6) { const c = nearCity(S, anchor); if (c && !S.cities[c.k].queue.some((q) => q.id === 'engineer')) steps.splice(steps.findIndex((x) => x.type === 'pad'), 0, { act: 'queue', unit: 'engineer', city: c.k, text: 'Queue an Engineer in ' + c.name + ': your nearest Engineer is ' + Math.round(nearest) + ' quarters of walking from the pad site.' }); }
    }
    for (const r of ores) if (!mines[r]) {
      const h = mineSite(S, r);
      if (h != null) steps.push({ act: 'build', type: 'mine', res: r, hex: h, text: 'Build a Mine on ' + ORE_NAME[r] + ': the Ark still needs ' + Math.round(need[r]) + ' kt of it.' });
      else { const fb = freeBlocsWith(S, r, anchor); steps.push({ act: 'win', res: r, blocs: fb, text: 'No land of yours holds ' + ORE_NAME[r] + '. ' + (fb.length ? 'Send an Envoy to ' + fb.slice(0, 2).map((x) => x.name).join(' or ') + ' and win them.' : 'No free nation has any left: its mines must come from a nation already with you.') }); }
    }
    if (nMines >= 1 && nConv + queued('convoy') < Math.min(8, Math.max(2, nMines))) { const c = anchor != null ? nearCity(S, anchor) : null; steps.push({ act: 'queue', unit: 'convoy', city: c ? c.k : -1, text: 'Queue a Convoy' + (c ? ' in ' + c.name : '') + ': it hauls ore from the mines to the pad (you have ' + nConv + ', ' + nMines + ' mine' + (nMines > 1 ? 's' : '') + ').' }); }
    if (nEng + queued('engineer') < (nPads ? 4 : 3) && S.units.length < 28) { const c = anchor != null ? nearCity(S, anchor) : null; steps.push({ act: 'queue', unit: 'engineer', city: c ? c.k : -1, text: 'Queue another Engineer' + (c ? ' in ' + c.name : '') + ', near the ore: two Engineers cannot build a pad, mines and labs in time.' }); }
    if (nPads >= 1 && nPads < Math.min(4, Math.ceil(nMines / 3))) { const s = padSite(S); steps.push({ act: 'build', type: 'pad', hex: s ? s.hex : null, text: 'Build a second Launch pad: more mines than one pad can lift.' }); }
    const cap = Math.min(10, 3 + Math.floor(S.turn / 25));
    if (nPads >= 1 && nMines < cap) { const worst = ores.slice().sort((a, b) => need[b] / (1 + mines[b] * 2) - need[a] / (1 + mines[a] * 2))[0]; if (worst && need[worst] > 12 * Math.max(1, mines[worst])) { const h = mineSite(S, worst); if (h != null) steps.push({ act: 'build', type: 'mine', res: worst, hex: h, text: 'Build another Mine on ' + ORE_NAME[worst] + ': ' + Math.round(need[worst]) + ' kt still to lift from ' + mines[worst] + ' mine' + (mines[worst] > 1 ? 's' : '') + '.' }); } }
    if (!labs.bio) steps.push({ act: 'build', type: 'lab', kind: 'bio', text: 'Build a Biology lab (' + costOf(S, 'lab') + ' Industry): farms and the embryo bank need it.' });
    if (!labs.astro) steps.push({ act: 'build', type: 'lab', kind: 'astro', text: 'Build an Observatory (' + costOf(S, 'lab') + ' Industry): it teaches you where the rocks fall (comet deflection); no Ark part needs it.' });
    if (!labs.soc) steps.push({ act: 'build', type: 'lab', kind: 'soc', text: 'Build a Society lab (' + costOf(S, 'lab') + ' Industry).' });
    pm.steps = steps; return steps.slice();
  }
  R.arkSteps = arkSteps;
  /* How far the Ark is: kt lifted, ore each part still needs, and a rough number of quarters to go (MODEL: the slowest of Industry, pad capacity and ore supply, plus assembly). */
  function arkReport(S) {
    const all = planIds(S), parts = [];
    let total = 0, lifted = 0;
    for (const id of all) {
      const mi = modInfo(S, id), st = S.ark.mods[id], mass = st ? st.mass : mi.mass, lf = st ? (st.stage === 'plan' || st.stage === 'lifting' ? st.lifted : mass) : 0;
      total += mass; lifted += lf;
      const stage = !st && id !== 'yardcore' && !S.ark.want[id] ? 'undesigned' : st ? st.stage : 'plan'; parts.push({ id, name: D.MODULES[id].name, stage: stage === 'built' && st.tested ? 'tested' : stage, mass, lifted: lf, pct: mass ? lf / mass : 0 });
    }
    const needL = oreLeft(S), padStore = {}; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.store) for (const r in m.store) padStore[r] = (padStore[r] || 0) + m.store[r]; }
    const bal = Wd.RES_IDS.map((r) => ({ res: r, need: needL[r], pads: padStore[r] || 0 })), mines = minesBy(S); let indLeft = 0;
    for (const id of all) { const st = S.ark.mods[id]; const left = Math.max(0, (st ? st.mass : modInfo(S, id).mass) - (st ? st.lifted : 0)); if (!st || st.stage === 'plan' || st.stage === 'lifting') indLeft += left * D.MODULES[id].ind; }
    let capSum = 0; for (const h in S.imps) { const m = S.imps[h]; if (m.type === 'pad' && m.done) { const pi = padInfo(S, +h); if (pi) capSum += pi.cap; } }
    const short = [], oreRows = [];
    let eta = 0, why = '';
    const left = total - lifted;
    const income = Math.max(1, S.d.income || 1);
    const etaInd = Math.max(0, (indLeft - S.ind) / income), etaPad = capSum > 0 ? left / capSum : Infinity;
    for (const b of bal) {
      const have = b.pads, miss = Math.max(0, b.need - have), n = mines[b.res] || 0, blocs = b.need > 1 && !n && !openOre(S, b.res).length ? freeBlocsWith(S, b.res, planAnchor(S)) : [];
      const etaOre = miss <= 0.5 ? 0 : (n ? miss / (n * MINE_RATE) : Infinity);
      oreRows.push({ res: b.res, name: ORE_NAME[b.res], need: b.need, pad: have, miss, mines: n, eta: etaOre, blocs });
      if (b.need > 1 && miss > 0.5) short.push({ res: b.res, miss, mines: n, text: Math.round(miss) + ' kt of ' + ORE_NAME[b.res] + ' short at the pads' + (n ? ' (' + n + ' mine' + (n > 1 ? 's' : '') + ')' : ': no mine on it' + (blocs.length ? ', win ' + blocs[0].name : '')) });
    }
    const etaOreMax = oreRows.reduce((a, x) => Math.max(a, x.eta), 0);
    eta = Math.max(etaInd, etaPad, etaOreMax); why = eta === etaOreMax && etaOreMax >= etaInd && etaOreMax >= etaPad ? 'ore' : eta === etaPad && etaPad >= etaInd ? 'pads' : 'industry';
    const quarters = Number.isFinite(eta) ? Math.ceil(eta) + (left > 0.5 ? 12 : 0) : null;       // MODEL: about 12 quarters of assembly and testing after the last lift
    return { total, lifted, left, pct: total ? lifted / total : 0, parts, ores: oreRows, short, eta: quarters, etaWhy: why, indLeft, padCap: capSum, income };
  }
  R.arkReport = arkReport;

  /* ---------- score and summaries for the interface ---------- */
  function counts(S) { const c = {}; for (const h in S.imps) { const m = S.imps[h]; if (m.done) c[m.type] = (c[m.type] || 0) + 1; } return c; }
  R.counts = counts;
  function clock(S) { return { toDoom: S.doomTurn - S.turn, toDeadline: S.deadline - S.turn, doomDate: dateStr(S.doomTurn), deadlineDate: dateStr(S.deadline) }; }
  R.clock = clock;
  function needsAttention(S) {                         // what Space-bar "next" would stop for: idle units, empty queues, no research
    const out = [];
    for (const u of S.units) if (!u.path.length && !u.build && !u.route && !u.auto && u.mp > 0) out.push({ kind: 'unit', id: u.id });
    return out;
  }
  R.needsAttention = needsAttention;
  function save(S) { return JSON.stringify(S); }
  function load(s) { const S = JSON.parse(s); S.fresh = []; derive(S); return S; }
  R.save = save; R.load = load; R.create = create; R.log = log; R.rnd = rnd; R.coalitionBlocs = coalition; R.blocOf = blocOf; R.padCap = PAD_CAP;
  R.USE_NEED = USE_NEED; R.shelter = shelterFor; R.stepCost = stepCost; R.drive = drive;
  root.Exodus = Object.assign(root.Exodus || {}, { R, D, W: Wd });
  root.ExodusRules = R;
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
