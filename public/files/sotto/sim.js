/* Day-step simulation. No story text: it emits codes; data.js holds words and values.
 * Deterministic: every random number is a hash of (seed, day, tag), so the same seed and the same
 * decisions give the same run, and one decision does not reshuffle unrelated draws.
 * State is plain JSON (saveable). Simplified from 02_theory/calc/timemodel.py; not that model. */
(function (root) {
  'use strict';
  const Data = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.Data;
  const V = Data.V;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const G = ['vetted', 'staff', 'unrecorded'];

  function rand(seed, day, tag) {
    let h = 2166136261;
    const str = seed + '|' + day + '|' + tag;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function tri(u, [a, m, b]) {
    if (a === b) return a;
    const f = (m - a) / (b - a);
    return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
  }

  function newGame(seed, scenario) {
    const series = scenario === 'series';
    const draw = (tag, range) => tri(rand(seed, 0, tag), range);
    const need = {};
    for (const k of Object.keys(V.work)) need[k] = draw(k, V.work[k]);
    const s = {
      version: 2, seed: String(seed), scenario: series ? 'series' : 'ranges', day: 0, over: null,
      restartBy: series ? V.seriesPicks.restartDay : Math.round(draw('restart', V.restartRange)),
      batteryDays: series ? V.seriesPicks.batteryDays : Math.round(draw('battery', V.batteryRange)),
      demand: V.demandL[0] + rand(seed, 0, 'demand') * (V.demandL[1] - V.demandL[0]),
      need,
      restarted: false, sinkBack: false, tripped: false, battery: 1, ice: V.iceKwDays,
      chem: V.chemDays, co2: V.co2Start, flood: 0, heat: 0,
      cistern: V.cisternL, dryDays: 0, leak: 0,
      stores: V.storesKg, farm: 0, farmSum: 0, bay: V.bayStart, grown: 0,
      plant: { stage: 'unknown', done: 0, tries: 0 }, progress: { inspect: 0, coolers: 0, grid: 0, bay: 0 }, gridDone: false,
      teach: { water: 0, power: 0, air: 0 }, newHolders: [],
      techs: Data.TECHS.map(([id, name, skill, trait]) => ({ id, name, skill, trait, job: 'rest', target: null, fatigue: 0, out: 0, resting: false, worked: 0, hurt: 0, taught: 0, fixed: 0 })),
      hands: { winch: 0, farm: 0, shop: 0, care: 0 }, handsOut: [],
      policy: { water: 0, food: 0, quarters: 1, workshop: 1, farmPriority: 1, rule: 'need', shift: 'normal', rota: 'idle', autoRest: true, delegate: false },
      trust: { vetted: 58, staff: 54, unrecorded: 40 }, roll: false, support: 55, lowDays: 0, powers: 0, voteWait: 0,
      faults: [], spares: Object.assign({}, V.spares), pending: [], fired: {}, flags: {}, log: [], warned: {},
      kw: 0, load: {}
    };
    say(s, 'sealed');
    support(s);
    return s;
  }

  function say(s, code, vals, level) { s.log.push({ day: s.day, code, vals: vals || {}, level: level || 'info' }); }
  function warnOnce(s, code, cond) {
    if (cond && !s.warned[code]) { s.warned[code] = true; say(s, code, {}, 'alert'); }
    else if (!cond) s.warned[code] = false;
  }

  function voters(s) { return { vetted: V.groups.vetted, staff: V.groups.staff, unrecorded: s.roll ? V.groups.unrecorded : 0 }; }
  function support(s) {
    const n = voters(s); let a = 0, b = 0;
    for (const g of G) { a += s.trust[g] * n[g]; b += n[g]; }
    s.support = a / b;
    return s.support;
  }
  function bump(s, g, x) { s.trust[g] = clamp(s.trust[g] + x, 0, 100); }

  const availableHands = s => Math.max(0, V.hands - s.handsOut.reduce((a, h) => a + h.n, 0));
  const handsUsed = s => Object.values(s.hands).reduce((a, b) => a + b, 0);
  function setHands(s, key, n) {
    const now = s.hands[key], want = Math.round(n), others = handsUsed(s) - now;
    // asking for more never takes anyone away, even when an event has left too few; asking for fewer takes just those
    s.hands[key] = want > now ? Math.max(now, Math.min(want, V.handCaps[key], availableHands(s) - others)) : Math.max(0, want);
  }
  /* hands actually working today: scaled down if some were taken by events */
  function working(s, key) {
    const used = handsUsed(s), av = availableHands(s);
    return used > av && used > 0 ? s.hands[key] * av / used : s.hands[key];
  }
  function assign(s, techId, job, target) { const t = s.techs.find(x => x.id === techId); if (t) { t.job = job; t.target = target || null; } }

  /* Council: shed order and rations change only by recorded vote (PRM-AI-004; rations by tuning). */
  const VOTED = ['water', 'food', 'quarters', 'workshop', 'farmPriority'];
  function forecastVote(s, changes) {
    const d = { vetted: 0, staff: 0, unrecorded: 0 };
    const crisis = (s.cistern < V.cisternL * 0.5 && s.plant.stage !== 'done') || (!s.sinkBack && s.ice < V.iceKwDays * 0.6);
    for (const k of VOTED) {
      if (changes[k] === undefined || changes[k] === s.policy[k]) continue;
      const diff = changes[k] - s.policy[k];
      let cost = 0;
      if (k === 'water' || k === 'food') cost = diff > 0 ? -(crisis ? 5 : 14) * diff : -8 * diff;
      if (k === 'quarters') cost = diff < 0 ? (crisis ? -4 : -12) : 8;
      if (k === 'workshop' || k === 'farmPriority') cost = 1;
      for (const g of G) d[g] += cost * (g === 'unrecorded' && k === 'quarters' ? 1.5 : 1);
    }
    const n = voters(s); let yes = 0, total = 0; const by = {};
    for (const g of G) { total += n[g]; by[g] = n[g] * clamp(0.5 + (s.trust[g] + d[g] - 40) / 40, 0, 1); yes += by[g]; }
    return { yes: Math.round(yes), n: total, by, pass: s.powers > 0 || yes > total / 2 };
  }
  function propose(s, changes) {
    if (s.over || (s.voteWait > 0 && s.powers <= 0)) return null;
    if (!VOTED.some(k => changes[k] !== undefined && changes[k] !== s.policy[k])) return null;
    const r = forecastVote(s, changes);
    if (r.pass) for (const k of VOTED) { if (changes[k] !== undefined) s.policy[k] = changes[k]; }
    else s.voteWait = 3;
    if (s.powers <= 0) say(s, r.pass ? 'vote_ok' : 'vote_no', { yes: r.yes, n: r.n });
    return r;
  }
  /* Keyholder's own standing orders (no vote). */
  function order(s, key, value) {
    if (!['shift', 'rota', 'autoRest', 'delegate'].includes(key)) return;
    s.policy[key] = value;
    if (key === 'autoRest' && !value) for (const t of s.techs) t.resting = false;
  }

  function applyFx(s, fx, tag) {
    if (fx.policy) Object.assign(s.policy, fx.policy);
    if (fx.t) for (const g of G) bump(s, g, fx.t);
    if (fx.v) bump(s, 'vetted', fx.v);
    if (fx.s) bump(s, 'staff', fx.s);
    if (fx.u) bump(s, 'unrecorded', fx.u);
    if (fx.roll_) s.roll = true;
    if (fx.handsOut) s.handsOut.push({ n: fx.handsOut[0], days: fx.handsOut[1] });
    if (fx.techsOut) {
      const [n, days] = fx.techsOut;
      const order_ = s.techs.slice().sort((a, b) => rand(s.seed, s.day, tag + a.id) - rand(s.seed, s.day, tag + b.id));
      for (const t of order_.slice(0, n)) { t.out = Math.max(t.out, days); t.hurt += days; say(s, 'injury', { id: t.id, name: t.name, days }, 'alert'); }
    }
    if (fx.fault) addFault(s, fx.fault);
    if (fx.leak !== undefined) s.leak = fx.leak;
    if (fx.flag) s.flags[fx.flag] = true;
    if (fx.water) s.cistern = Math.min(V.cisternL, s.cistern + fx.water);
    if (fx.farm !== undefined) s.farm = Math.min(s.farm, fx.farm);
    if (fx.stores) s.stores += fx.stores;
    if (fx.chem) s.chem = Math.max(0, s.chem + fx.chem);
    if (fx.partLoss && s.plant.stage === 'part') s.plant.done *= 1 - fx.partLoss;
    if (fx.powers) s.powers = fx.powers;
    if (fx.roll && rand(s.seed, s.day, 'roll' + tag) < fx.roll.p) applyFx(s, fx.roll.fx, tag + 'r');
  }
  function choose(s, index) {
    const id = s.pending[0];
    const ev = Data.EVENTS.find(e => e.id === id);
    if (!ev || !ev.options[index]) return false;
    s.pending.shift();
    s.flags['chose_' + id] = index;
    applyFx(s, ev.options[index].fx, id);
    support(s);
    return true;
  }

  function addFault(s, kind) {
    if (s.faults.some(f => f.kind === kind)) return;
    const spare = s.spares[kind] > 0;
    if (spare) s.spares[kind]--;
    s.faults.push({ kind, left: V.faultWork[kind] * (spare ? 1 : 2) });
    say(s, 'fault', { kind, spare }, 'alert');
  }

  function events(s) {
    for (const ev of Data.EVENTS) {
      if (s.fired[ev.id]) continue;
      let fire = false;
      if (ev.day) {
        const when = ev.day[0] + Math.floor(rand(s.seed, 0, 'ev' + ev.id) * (ev.day[1] - ev.day[0] + 1));
        // `needs` (an earlier answer) or `when` (a state the words assume) hold the event back until they are true
        fire = ev.needs || ev.when ? ((!ev.needs || !!s.flags[ev.needs]) && (!ev.when || ev.when(s)) && s.day >= when) : s.day === when;
      } else if (ev.chance) {
        const k = (ev.longShiftFactor && s.policy.shift === 'long') ? ev.longShiftFactor : 1;
        fire = s.plant.stage === 'part' && rand(s.seed, s.day, 'ev' + ev.id) < ev.chance * k;
      } else if (ev.if) fire = ev.if(s);
      if (fire) {
        s.fired[ev.id] = true;
        if (ev.start && ev.start.leak) s.leak = ev.start.leak;
        s.pending.push(ev.id);
      }
    }
  }

  /* the fault someone on rounds works on: the one they were sent to, else one of their own trade. Outside their trade
   * they share out, in roster order, over the faults nobody of the trade is on (the cooling pumps first); a fault that
   * has its own trade on it is left to them, and the rest go on walking their rounds; only the cooling pumps, where
   * heat builds within days, take every spare pair of hands */
  function faultFor(s, t) {
    const open = s.faults.filter(f => f.left > 0);
    if (!open.length) return null;
    const mine = x => open.find(f => f.kind === x.target) || open.find(f => V.faultSkill[f.kind] === x.skill) || null;
    const own = mine(t);
    if (own) return own;
    const crew = s.techs.filter(x => x === t || (x.job === 'maintain' && !(x.out > 0) && !x.resting));
    const pump = open.filter(f => f.kind === 'pump');
    const bare = open.filter(f => !crew.some(x => mine(x) === f)).sort((a, b) => (b.kind === 'pump') - (a.kind === 'pump'));
    const list = bare.length ? bare : pump;
    return list.length ? list[crew.filter(x => !mine(x)).indexOf(t) % list.length] : null;
  }

  function work(s) {
    const effort = {}; const add = (k, x) => { effort[k] = (effort[k] || 0) + x; };
    const maint = { water: 0, power: 0, air: 0 };
    const mood = clamp(0.7 + 0.3 * s.support / 55, 0.7, 1.08);
    const long = s.policy.shift === 'long';
    const crews = {};
    for (const t of s.techs) {
      const tr = V.traits[t.trait] || {};
      if (t.out > 0) { t.out--; t.fatigue = Math.max(0, t.fatigue - 4); continue; }
      if (s.policy.autoRest) {
        if (t.fatigue >= (tr.restAt || 72)) t.resting = true;
        if (t.fatigue <= 30) t.resting = false;
      } else t.resting = false;
      let job = t.job;
      if ((job === 'inspect' && s.restarted) || (job === 'coolers' && s.sinkBack) || (job === 'plant' && s.plant.stage === 'done') ||
          (job === 'grid' && s.gridDone) || (job === 'bay' && s.bay >= 1) || (job === 'teach' && s.newHolders.includes(t.skill))) job = t.job = 'maintain';
      if (tr.cheer) for (const g of G) bump(s, g, tr.cheer);
      if (job === 'rest' || t.resting) { t.fatigue = Math.max(0, t.fatigue - 9 * (tr.recover || 1)); continue; }
      t.worked++;
      (t.did || (t.did = {}))[job] = (t.did[job] || 0) + 1;
      const tired = 1 - Math.max(0, t.fatigue - 40) / 110;
      const rate = (long ? V.longRate : 1) * tired * mood * (tr.rate || 1);
      const wear = x => { t.fatigue = Math.min(100, t.fatigue + x * (tr.wear || 1)); };
      if (job === 'maintain') {
        const fault = faultFor(s, t);
        wear(fault ? (long ? 3 : 1.4) : (long ? 1 : 0.2));
        if (fault) {
          fault.left -= rate * (V.faultSkill[fault.kind] === t.skill ? 1 : (tr.offSkill || 0.3)) * (s.policy.delegate ? 1.25 : 1);
          if (fault.left <= 0) t.fixed++;
        } else maint[t.skill] += tr.rounds || 1;
      } else {
        wear(long ? 3.2 : 1.4);
        if (job === 'teach') { t.taught++; add('teach_' + t.skill, rate * (tr.teach || 1)); }
        else {
          (crews[job] || (crews[job] = [])).push(rate * (V.jobSkill[job] === t.skill ? 1 : (tr.offSkill || 0.25)));
        }
      }
      const risk = (0.0004 + 0.00006 * Math.max(0, t.fatigue - 40)) * (long ? 2.8 : 1) * (tr.risk === undefined ? 1 : tr.risk);
      if (rand(s.seed, s.day, 'inj' + t.id) < risk) {
        t.out = 20 + Math.floor(rand(s.seed, s.day, 'injd' + t.id) * 40);
        t.hurt += t.out;
        say(s, 'injury', { id: t.id, name: t.name, days: t.out }, 'alert');
      }
    }
    // three on a job work properly; any more are in the way, the weakest first
    for (const [job, list] of Object.entries(crews)) list.sort((a, b) => b - a).forEach((x, i) => add(job, i < 3 ? x : x * 0.4));
    const handRate = (s.policy.rota === 'named' ? 0.9 : 1) * mood * (long ? 1.2 : 1);

    // restart (DRV-001): crews shorten the inspection; the day stays inside PRM-SCN-001
    s.progress.inspect += effort.inspect || 0;
    if (!s.restarted && s.day >= V.restartRange[0]) {
      const byWork = s.scenario === 'ranges' && s.progress.inspect >= s.need.inspect;
      const byDate = s.day >= (s.scenario === 'series' ? s.restartBy : Math.min(V.restartRange[2], s.restartBy + 2));
      if (byWork || byDate) { s.restarted = true; say(s, 'restart', {}, 'alert'); }
    }
    // coolers (DRV-033, PRM-THM-005): day stays inside PRM-SCN-002
    s.progress.coolers += ((effort.coolers || 0) + working(s, 'winch') * 0.3 * handRate) * (s.restarted ? 1 : 0.4);
    if (!s.sinkBack && s.day >= V.sinkRange[0] && (s.progress.coolers >= s.need.coolers || s.day >= V.sinkRange[2])) {
      s.sinkBack = true; say(s, 'sink', {}, 'alert');
    }
    // water plant (DRV-002, PRM-WAT-006)
    const p = s.plant;
    const bench = !s.restarted || s.tripped ? 0.25 : [0.25, 1, 1.35][s.policy.workshop];
    const e = effort.plant || 0;
    if (p.stage !== 'done' && e > 0) {
      const helpers = Math.min(working(s, 'shop') * 0.2 * handRate, e);
      if (p.stage === 'unknown') {
        p.done += e;
        if (p.done >= s.need.diagnose) { p.stage = 'part'; p.done = 0; say(s, 'diagnosed', {}, 'alert'); }
      } else if (p.stage === 'part') {
        p.done += (e + helpers) * bench;
        if (p.done >= s.need.part) {
          p.tries++;
          const odds = V.testPass + [-0.15, 0, 0.1][s.policy.workshop] - (long ? 0.12 : 0) + (p.tries - 1) * 0.15;
          if (rand(s.seed, p.tries, 'test') < odds) { p.stage = 'fit'; p.done = 0; say(s, 'testpass', {}, 'alert'); }
          else { p.done = s.need.part * V.rework; say(s, 'testfail', {}, 'alert'); }
        }
      } else if (p.stage === 'fit') {
        p.done += e + helpers;
        if (p.done >= s.need.fit && s.day >= V.plantRange[0]) {
          p.stage = 'done'; s.flags.plantDay = s.day; say(s, 'plant', {}, 'alert');
          for (const g of G) bump(s, g, 10);
        }
      }
    }
    s.progress.grid += effort.grid || 0;
    if (!s.gridDone && s.progress.grid >= s.need.grid) { s.gridDone = true; say(s, 'grid', {}, 'alert'); }
    s.progress.bay += effort.bay || 0;
    if (s.bay < 1 && s.progress.bay >= s.need.bay) { s.bay = 1; say(s, 'bay', {}, 'alert'); }
    // apprentices (TD-17: skills go with people)
    for (const skill of Object.keys(s.teach)) {
      s.teach[skill] += effort['teach_' + skill] || 0;
      if (!s.newHolders.includes(skill) && s.teach[skill] >= s.need.teach) { s.newHolders.push(skill); say(s, 'newholder', { skill }, 'alert'); }
    }
    for (const f of s.faults.filter(f => f.left <= 0)) say(s, 'fixed', { kind: f.kind });
    s.faults = s.faults.filter(f => f.left > 0);
    // new equipment faults after restart (DRV-016): looked-after systems fail less
    if (s.restarted) {
      for (const kind of Object.keys(V.faultChance)) {
        const k = 1.5 / (1 + 0.8 * maint[V.faultSkill[kind]]);
        if (rand(s.seed, s.day, 'f' + kind) < V.faultChance[kind] * k) addFault(s, kind);
      }
    }
  }

  function systems(s) {
    const has = k => s.faults.some(f => f.kind === k);
    if (s.tripped && s.sinkBack) {
      s.tripWait = (s.tripWait === undefined ? V.tripRestartDays : s.tripWait) - 1;
      if (s.tripWait <= 0) { s.tripped = false; delete s.tripWait; say(s, 'rejoin', {}, 'alert'); }
    }
    const up = s.restarted && !s.tripped;
    const p = s.policy;
    let load = { core: 0, quarters: 0, workshop: 0, farm: 0 };
    let powered = false;
    if (up) {
      powered = true; s.battery = 1; s.warned.gap = false;
      const supply = (s.gridDone ? V.ratedKw : V.supplyKw) - (has('inverter') ? 70 : 0);
      load = { core: V.coreKw, quarters: V.quartersKw[p.quarters], workshop: V.workshopKw[p.workshop], farm: 0 };
      if (s.sinkBack) {
        const spare = Math.max(0, supply - load.core - load.quarters - load.workshop);
        load.farm = Math.min(spare, V.farmKw * [0.5, 1][p.farmPriority]);
      }
      s.kw = supply;
    } else if (s.battery > 0) {
      powered = true;
      const extra = V.workshopKw[p.workshop] * (s.plant.stage === 'part' ? 0.5 : 0);
      s.battery = Math.max(0, s.battery - (1 + extra / V.passiveKw) / s.batteryDays);
      load.core = V.passiveKw; s.kw = V.passiveKw;
    } else {
      s.kw = 0;
      if (!s.warned.gap) { s.warned.gap = true; say(s, 'gap', {}, 'alert'); }
    }
    s.load = load;

    // heat (DRV-033, PRM-THM-001, PRM-THM-003)
    const elec = load.core + load.quarters + load.workshop + load.farm;
    const pumpsBroken = has('pump');
    if (powered && !s.sinkBack) {
      const thermal = (up ? elec / V.efficiency : elec) + V.bodyKw;
      s.ice -= thermal;
      if (s.ice <= 0) { s.ice = 0; if (up) { s.tripped = true; say(s, 'trip', {}, 'alert'); } }
    } else if (s.sinkBack && has('chiller') && powered) {
      s.ice = Math.max(0, s.ice - elec * 0.35);
    } else if (s.sinkBack && powered) {
      s.ice = Math.min(V.iceKwDays, s.ice + V.iceKwDays / V.refreezeDays);
    }
    const cooled = powered && !pumpsBroken && !(has('chiller') && s.ice <= 0) && (s.sinkBack || s.ice > 0);
    // a lost loop warms the rock at the shed load; the passive battery load is much slower (tuning 0.3)
    s.heat = cooled ? Math.max(0, s.heat - 0.5) : s.heat + (up ? 0.8 : 0.3) * (s.day < 1 ? 0 : 1);

    // farm and food (DRV-010)
    const lit = load.farm / V.farmKw;
    const tended = Math.min(1, working(s, 'farm') / V.handCaps.farm);
    const target = (s.sinkBack && up && s.heat < V.heatShedDays) ? lit * tended : 0;
    s.farm = target > s.farm ? Math.min(target, s.farm + 1 / V.farmRampDays) : target;
    s.farmSum += s.farm;
    s.grown = V.grownShare * s.farm * s.bay / V.bayStart * 0.85;   // repaired bay lifts output (tuning)
    s.stores -= V.people * V.kgPerPersonDay * V.foodCut[p.food] * (1 - s.grown);

    // air (DRV-032, DRV-004, PRM-AIR-003)
    let deficit = 0;
    if (!powered) deficit = 1;
    else if (!up) { if (s.chem > 0) s.chem = Math.max(0, s.chem - 1); else deficit = 1; }
    else {
      const need = has('air') ? 1 - s.grown : Math.max(0, 1 - V.airRating / V.people - s.grown);
      if (s.chem >= need) s.chem -= need; else { deficit = need - s.chem; s.chem = 0; }
    }
    if (deficit > 0) s.co2 += deficit * V.co2Rate; else s.co2 = V.co2Start + (s.co2 - V.co2Start) * 0.05;

    // groundwater (DRV-003)
    s.flood = powered ? Math.max(0, s.flood - 10 / V.floodDays) : s.flood + 1 / V.floodDays;

    // drinking water (DRV-002)
    if (s.plant.stage === 'done' && powered) s.cistern = Math.min(V.cisternL, s.cistern + V.refillL - s.leak);
    else s.cistern = Math.max(0, s.cistern - s.demand * V.waterCut[p.water] - s.leak);
    if (s.cistern <= 0) { if (!s.dryDays) say(s, 'dry', {}, 'alert'); s.dryDays++; } else s.dryDays = 0;
  }

  function people(s) {
    const p = s.policy;
    const d = { vetted: 0, staff: 0, unrecorded: 0 };
    const all = x => { for (const g of G) d[g] += x; };
    if (s.day < 180) all(-0.06);                                  // first-year grief (DRV-021)
    all(0.025 * working(s, 'care'));
    all([0, -0.07, -0.2][p.water]);
    all([0, -0.07, -0.22][p.food]);
    if (p.food > 0 || p.water > 0) {                              // DRV-023
      if (p.rule === 'equal') { d.staff -= 0.05; d.unrecorded -= 0.08; } else d.vetted -= 0.03;
    }
    if (p.quarters === 0) { all(-0.07); d.unrecorded -= 0.05; }
    if (p.shift === 'long') all(-0.15);                          // TUNING
    if (p.rota === 'idle' && (s.hands.winch + s.hands.farm + s.hands.shop) > 8) d.unrecorded -= 0.12;
    if (p.rota === 'named') { d.unrecorded += 0.04; d.vetted -= 0.02; }
    if (!s.roll && s.day > 15) d.unrecorded -= 0.1;
    if (p.delegate) { d.unrecorded -= 0.05; d.staff -= 0.02; }
    if (s.co2 > V.co2Continuous) all(-0.6);
    if (s.heat > V.heatShedDays) all(-1.5);
    if (!s.restarted && s.day > 6) all(-0.3);
    if (s.tripped) all(-1);
    if (s.plant.stage !== 'done' && s.cistern < V.cisternL / 3) all(-0.25);
    if (s.dryDays > 0) all(-6);
    for (const g of G) {
      // calm days pull gently back toward an even keel
      const rest = s.plant.stage === 'done' ? 0.004 * (55 - s.trust[g]) : 0.0015 * (48 - s.trust[g]);
      bump(s, g, d[g] + rest);
    }
    support(s);
    s.lowDays = (s.support < V.removalSupport || s.trust.vetted < 12) ? s.lowDays + 1 : 0;
    if (s.lowDays === 1) say(s, 'confidence', {}, 'alert');
    if (s.lowDays === Math.ceil(V.removalDays / 2)) say(s, 'confidence2', {}, 'alert');
    if (s.powers > 0 && --s.powers === 0) { say(s, 'powersEnd', {}, 'alert'); for (const g of G) bump(s, g, -8); }
    if (s.voteWait > 0) s.voteWait--;
    for (const h of s.handsOut) h.days--;
    s.handsOut = s.handsOut.filter(h => h.days > 0);
  }

  function ending(s) {
    if (s.dryDays >= V.dryDaysLimit) return 'water';
    if (s.co2 >= V.co2Emergency) return 'air';
    if (s.heat >= V.heatHarmDays) return 'heat';
    if (s.flood >= 1) return 'flood';
    if (s.lowDays >= V.removalDays) return 'removed';
    if (s.day >= V.days) {
      const c = checks(s);
      if (!c.plant || !c.food || !c.skill) return c.people ? 'thin' : 'divided';
      return c.people ? 'held' : 'divided';
    }
    return null;
  }

  function foodDay(s) { return s.day + s.stores / (V.people * V.kgPerPersonDay * (1 - s.grown)); }
  /* year-end goals; the food date uses the year's average farm level */
  function checks(s) {
    // the year's average farm level, assuming today's for the days still to come
    const level = (s.farmSum + s.farm * Math.max(0, V.days - s.day)) / Math.max(V.days, s.day);
    const meanGrown = V.grownShare * level * s.bay / V.bayStart * 0.85;
    const food = s.day + s.stores / (V.people * V.kgPerPersonDay * (1 - meanGrown));
    return {
      plant: s.plant.stage === 'done',
      food: food >= V.foodTargetDays,
      people: s.roll && s.support >= 45 && Math.min(s.trust.vetted, s.trust.staff, s.trust.unrecorded) >= 35,
      skill: s.newHolders.length >= 1,
      foodDays: food
    };
  }

  /* About which day the new pump wheel will be fitted if work goes on as it is now, and if the first one passes its
   * test. Before the fault is found the size of the job is the usual one; once found, the fitters know this one. */
  function plantEta(s) {
    const p = s.plant;
    if (p.stage === 'done') return null;
    const long = s.policy.shift === 'long', mood = clamp(0.7 + 0.3 * s.support / 55, 0.7, 1.08);
    // 0.85: what tiredness and rest days take off, on average
    const e = s.techs.filter(t => t.job === 'plant' && !(t.out > 0)).map(t => ((V.traits[t.trait] || {}).rate || 1) * (long ? V.longRate : 1) * mood * 0.85)
      .sort((a, b) => b - a).reduce((a, x, i) => a + (i < 3 ? x : x * 0.4), 0);
    if (!e) return Infinity;
    const helpers = Math.min(working(s, 'shop') * 0.2 * (s.policy.rota === 'named' ? 0.9 : 1) * mood * (long ? 1.2 : 1), e);
    const bench = s.tripped ? 0.25 : [0.25, 1, 1.35][s.policy.workshop];
    // on battery the bench works at a quarter speed (as in work()), until the day the units are expected back
    const back = s.restarted ? 0 : Math.max(0, (s.scenario === 'series' ? s.restartBy : V.restartRange[1]) - s.day);
    const diagnose = p.stage === 'unknown' ? Math.max(0, V.work.diagnose[1] - p.done) / e : 0;
    const part = p.stage === 'unknown' ? V.work.part[1] : p.stage === 'part' ? Math.max(0, s.need.part - p.done) : 0;
    const fit = p.stage === 'fit' ? Math.max(0, s.need.fit - p.done) : p.stage === 'part' ? s.need.fit : V.work.fit[1];
    const crew = e + helpers, slow = Math.max(0, back - diagnose), slowDone = slow * crew * 0.25;
    const make = part <= 0 ? 0 : part <= slowDone ? part / (crew * 0.25) : slow + (part - slowDone) / (crew * bench);
    return Math.max(V.plantRange[0], s.day + diagnose + make + fit / crew);
  }

  /* what CUSTODE can compute from what it is wired to */
  function forecast(s) {
    const p = s.policy;
    const use = s.demand * V.waterCut[p.water] + s.leak;
    const thermal = (s.load.core + s.load.quarters + s.load.workshop) / V.efficiency + V.bodyKw;
    // chemical air used a day, as systems() draws it: all of it on battery, only the gap over the plant's rating once the units run
    const up = s.restarted && !s.tripped, airFault = s.faults.some(f => f.kind === 'air');
    const chemUse = !up ? 1 : airFault ? 1 - s.grown : Math.max(0, 1 - V.airRating / V.people - s.grown);
    const eta = plantEta(s), dryDay = s.plant.stage === 'done' && s.kw > 0 ? Infinity : s.day + s.cistern / use;
    return {
      // the wheel may be late for the water: allow ten days for the estimate being hopeful and a failed test
      waterRisk: eta !== null && isFinite(eta) && eta + 10 > dryDay,
      airDays: chemUse > 0 ? s.chem / chemUse : Infinity,
      plantEta: eta,
      dryDay,
      chemUse,
      waterDays: s.plant.stage === 'done' && s.kw > 0 ? Infinity : s.cistern / use,
      iceDays: s.sinkBack ? Infinity : s.ice / (s.restarted && !s.tripped ? thermal : V.passiveKw + V.bodyKw),
      batteryDays: s.battery * s.batteryDays / (1 + (p.workshop && s.plant.stage === 'part' ? V.workshopKw[p.workshop] * 0.5 : 0) / V.passiveKw),
      foodDay: foodDay(s),
      chemDays: s.chem
    };
  }

  function step(s) {
    if (s.over || s.pending.length) return false;
    s.day++;
    work(s);
    systems(s);
    people(s);
    warnOnce(s, 'falling', s.day >= 4 && s.plant.stage === 'unknown');
    warnOnce(s, 'cisternlow', s.cistern < V.cisternL / 3 && s.plant.stage !== 'done');
    warnOnce(s, 'chemlow', s.chem < 15);
    warnOnce(s, 'icelow', !s.sinkBack && s.ice < V.iceKwDays / 4);
    warnOnce(s, 'co2', s.co2 > V.co2Continuous);
    warnings(s);
    s.over = ending(s);
    if (!s.over) events(s);
    return true;
  }

  /* Every loss is announced first: each danger raises an alert while there are still days to act. */
  function warnings(s) {
    const left = forecast(s).waterDays;
    warnOnce(s, 'water30', left < 30 && left >= 10);
    warnOnce(s, 'water10', left < 10 && s.cistern > 0);
    warnOnce(s, 'cooling', s.heat > 0);
    warnOnce(s, 'heatcrit', s.heat > V.heatHarmDays * 0.55);
    warnOnce(s, 'airshort', s.co2 > V.co2Start + 0.5);
    warnOnce(s, 'aircrit', s.co2 > V.co2Emergency * 0.55);
    warnOnce(s, 'flooding', s.flood > 0);
    warnOnce(s, 'floodcrit', s.flood > 0.55);
    warnOnce(s, 'dimming', s.support < V.removalSupport + 8 || s.trust.vetted < 20);
  }

  /* advance until something asks for attention, at most `max` days */
  function run(s, max) {
    let n = 0;
    while (n < max && !s.over && !s.pending.length) {
      const before = s.log.length;
      step(s); n++;
      if (s.log.slice(before).some(l => l.level === 'alert')) break;
    }
    return n;
  }

  const save = s => JSON.stringify(s);
  const load = str => { const s = JSON.parse(str); if (!s || s.version !== 2) throw new Error('bad save'); return s; };

  const Sim = { newGame, step, run, choose, assign, setHands, propose, forecastVote, order, forecast, checks, availableHands, handsUsed, working, faultFor, save, load, rand };
  if (typeof module !== 'undefined' && module.exports) module.exports = Sim; else root.Sim = Sim;
})(this);
