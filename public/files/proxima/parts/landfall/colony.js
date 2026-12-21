/*
 * PROXIMA III: Landfall, PLANET-level colony layer (rules only: no DOM, no pictures).
 *
 * The planet model (model.js) says what the air, heat and radiation are. The settlements (settle.js) are where people
 * actually live: each is a 96 x 96 tile patch founded on a cell of the globe. This file:
 *   - reads the planet into each settlement's environment every year (open air or domes only, light, radiation, snow, life),
 *   - runs twelve settlement months per planet year and adds up people, food, power, Industry, knowledge,
 *   - turns each settlement's size into a REACH on the globe (the land colonised is the sum of the reaches),
 *   - founds new settlements (a landing shipment of Industry, funds and people),
 *   - owns the goal: colonise the land, 400,000 people, fed and powered, morale 50, held for 20 years.
 * Every constant is labelled MODEL, TUNING or SOURCE. See MECHANICS.md.
 */
(function (root) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./model.js') : root.PlanetModel;
  const Sx = (typeof module !== 'undefined' && module.exports) ? require('./settle.js') : root.Settle;
  const { NB, NS, NC, THETA, WBAND } = M;

  const START_POP = 10000;                                 // TUNING: the Ark's settlers (the manifest overrides it)
  const GOAL = { colonised: 0.30, pop: 400000, morale: 50, years: 20 };   // TUNING (unchanged from the planet-only game): the kind world's goal and the fallback
  /* ROUND 7: one goal per map (TUNING). A closed world (no breathable air, every roof a dome) gives each town half the reach on the globe and a poor world fills each town
     slowly, so 30% of the land needed about 40 towns of full size on Lost Ocean and more than 60 on Thin Air (bots, 600 years). The goal each map asks for is the one a competent
     player reaches with about 14 to 30 towns in 250 to 450 years (measured: see DELEGATED_CHOICES, round 7). The kind world keeps the old goal. Ranks scale with the goal. */
  const GOALS = {
    sheltered: { colonised: 0.30, pop: 400000 },
    lost:      { colonised: 0.22, pop: 400000 },
    thin:      { colonised: 0.12, pop: 150000 },
    bare:      { colonised: 0.06, pop: 60000 },
    random:    { colonised: 0.18, pop: 250000 },
  };
  const goalOf = (S) => Object.assign({}, GOAL, GOALS[S.presetKey] || {}, S.goal || {});
  const FOUND = { ip: 400, funds: 500, people: 2500, donorMin: 8500, apart: 14, grow: 700, pow: 1.5, reserve: 9000 };   // TUNING: a landing shipment; apart = minimum degrees between settlements.
  /* ROUND 12 (TUNING): the price of a landing grows with the colony (every town already standing makes the next shipment longer and dearer: crews, relay, supply). 500 cr for the second town, about 30,000 for the
     fifteenth and 100,000 for the thirtieth. It keeps founding a decision when the treasury is full (the old flat 500 cr was nothing next to 13,000,000 idle). `reserve` = what a new town needs for its first farms, homes and power. */
  const liveTowns = (S) => (S.colony ? S.colony.settlements.filter((w) => !w.lost).length : 1);
  const foundCost = (S) => Math.round((FOUND.funds + FOUND.grow * Math.pow(Math.max(0, liveTowns(S) - 1), FOUND.pow)) / 100) * 100 || FOUND.funds;
  const KNOW_PER_SURVEY = [60, 120, 240];                  // TUNING: research points that replace an orbital survey

  /* ---------- geometry (same cell layout as the planet model) ---------- */
  const VEC = new Float32Array(NC * 3);
  for (let b = 0; b < NB; b++) for (let s = 0; s < NS; s++) {
    const th = THETA[b], ph = (s + 0.5) / NS * Math.PI * 2, c = b * NS + s;
    VEC[c * 3] = Math.cos(th); VEC[c * 3 + 1] = Math.sin(th) * Math.cos(ph); VEC[c * 3 + 2] = Math.sin(th) * Math.sin(ph);
  }
  const capCache = new Map();
  function capCells(c, deg) {
    deg = Math.round(deg * 2) / 2; const key = c * 1000 + deg * 2; let l = capCache.get(key); if (l) return l;
    const cs = Math.cos(deg * Math.PI / 180), x = VEC[c * 3], y = VEC[c * 3 + 1], z = VEC[c * 3 + 2]; l = [];
    for (let i = 0; i < NC; i++) if (VEC[i * 3] * x + VEC[i * 3 + 1] * y + VEC[i * 3 + 2] * z >= cs) l.push(i);
    capCache.set(key, l); return l;
  }
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, VEC[a * 3] * VEC[b * 3] + VEC[a * 3 + 1] * VEC[b * 3 + 1] + VEC[a * 3 + 2] * VEC[b * 3 + 2]))) * 180 / Math.PI;
  const lightAt = (b) => (THETA[b] < 1.66 ? 0.25 + 0.75 * Math.max(0, Math.cos(THETA[b])) : 0);   // same law as the model's biology light
  function hash(a, b) { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  const neighbours = (c, r) => { const b = (c / NS) | 0, s = c % NS, out = []; for (let db = -r; db <= r; db++) for (let ds = -r; ds <= r; ds++) { const bb = b + db; if (bb < 0 || bb >= NB) continue; out.push(bb * NS + ((s + ds + NS * 4) % NS)); } return out; };

  /* ---------- reading the planet at a cell ---------- */
  function siteInfo(S, c) {
    const ty = S.cellType[c], h = S.hab[c], b = (c / NS) | 0;
    const nb = neighbours(c, 3); let sw = 0, ice = 0, wet = 0, m = 0, m2 = 0;
    for (const i of nb) { const t = S.cellType[i]; sw++; if (t === 1) wet++; if (t === 2 || t === 3) ice++; m += S.elev[i]; m2 += S.elev[i] * S.elev[i]; }
    const sd = Math.sqrt(Math.max(0, m2 / sw - (m / sw) ** 2));
    const site = { flat: Math.max(0, Math.min(1, 1 - sd / 0.11)), water: Math.min(1, wet / sw * 2.4), ice: Math.min(1, ice / sw * 2), ore: hash(S.seed, c) };
    let ok = true, why = '';
    if (ty === 1 || ty === 2) { ok = false; why = 'Water or ice. Settlements need land.'; }
    else if (h < 1) { ok = false; why = 'Too hot or too cold even for a dome (needs 225 to 335 K).'; }
    return { cell: c, ok, why, site, hab: h, T: S.cellT[c], theta: THETA[b] * 180 / Math.PI };
  }
  function envAt(S, c) {
    const b = (c / NS) | 0, d = S.diag, th = THETA[b] * 180 / Math.PI;
    let bio = 0; const nb = neighbours(c, 1); for (const i of nb) bio += S.bio[i]; bio /= nb.length;
    return {
      T: S.cellT[c], open: S.hab[c] === 2, dome: S.hab[c] >= 1, ptot: d.ptot, o2: S.pO2, rad: d.rad.index, bio: Math.min(1, bio), snow: S.cellType[c] === 3 || S.cellT[c] < 268 ? 1 : 0,
      frozen: S.cellT[c] < 273.15 ? 1 : 0, wet: Math.min(1, S.W), light: lightAt(b), theta: th, sunElev: 90 - th, sunSwing: 10, pressure: d.ptot, flare: S.flareNow || 0, shield: d.shield,
    };
  }

  /* ---------- the Ark Manifest becomes starting conditions ---------- */
  function fromManifest(m) {
    const k = m.knowledge || {}, g = (id) => k[id] || 0, cargo = m.cargo || {}, intel = m.proxima_intel || {};
    const avg = (['atmosphere', 'field', 'flare', 'water', 'rotation'].reduce((a, key) => a + (intel[key] || 0), 0)) / 5;
    return {
      pop: Math.max(2000, Math.min(30000, m.population.count)),
      ip: Math.round((cargo.machines || 0) * 1.2 + (cargo.materials || 0) * 1.5),                    // MODEL: machines and materials arrive as Industry
      funds: Math.round(900 + (cargo.machines || 0) * 9 + (cargo.materials || 0) * 6 + (cargo.archives || 0) * 2),
      survey: avg > 0.7 ? 2 : avg > 0.4 ? 1 : 0,
      effic: {
        farm: 0.82 + 0.06 * g('hydro') + 0.03 * g('soil') + 0.001 * (cargo.seeds || 0), ind: 0.82 + 0.05 * g('robot') + 0.02 * g('alloy'), know: 0.8 + 0.05 * g('ai') + 0.04 * g('robot'),
        domeCost: Math.max(0.7, 1.45 - 0.17 * g('dome')), power: 0.78 + 0.08 * g('reactor'), birth: 0.8 + 0.4 * (m.genetic_diversity || 0.7), trust: ((m.culture && m.culture.trust) || 50) / 100 - 0.5,
      },
      origin: m.origin || 'default',
    };
  }

  /* ---------- creation ---------- */
  function init(S, opts) {
    opts = opts || {};
    const pop = Math.max(2000, Math.min(30000, opts.pop || START_POP));
    if (opts.ip) S.ip += opts.ip;
    if (opts.survey) S.survey = Math.max(S.survey || 0, opts.survey);
    const C = S.colony = { settlements: [], bank: { funds: opts.funds == null ? 2200 : opts.funds }, pop, morale: 70, foodRatio: 1, powerRatio: 1, colonised: 0, claim: new Uint8Array(NC), lost: false, lostWhy: '',
      hist: [], flags: {}, deaths: 0, popPeak: pop, goalYears: 0, effic: opts.effic || {}, know: 0, knowSpent: 0, nextName: 0, funds0: 0, ind: 0, year: 0 };
    // the first landing: nearest habitable land to the terminator ring (same rule as before)
    let best = -1, bd = 1e9;
    for (let c = 0; c < NC; c++) { if (S.hab[c] < 1 || S.cellType[c] !== 0) continue; const b = (c / NS) | 0, d = Math.abs(THETA[b] - 1.45) + 0.02 * (1 - siteInfo(S, c).site.flat); if (d < bd) { bd = d; best = c; } }
    if (best < 0) { S.income = 5; C.lost = true; C.lostWhy = 'No habitable ground to land on.'; return C; }
    S.baseCell = best;
    const W = addSettlement(S, best, 'First Landing', pop, true, opts.kind);
    refresh(S); S.income = 5;
    return C;
  }
  const NAMES = ['First Landing', 'Marrow Creek', 'Kestrel Bay', 'Ostrava', 'Valle Luz', 'Nkosi Ridge', 'Hanok', 'Tern Point', 'Salt Cairn', 'Ayla', 'Brightwater', 'Coldharbour', 'New Dunmore', 'Pilar', 'Quill', 'Rowan Deep'];
  function addSettlement(S, c, name, pop, first, kind) {
    const C = S.colony, info = siteInfo(S, c);
    const W = Sx.create({ seed: (S.seed * 31 + c * 7 + 11) >>> 0, name: name || NAMES[C.nextName % NAMES.length] + (C.nextName >= NAMES.length ? ' ' + ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Math.min(9, Math.floor(C.nextName / NAMES.length))] : ''),   /* playtest: with 40 towns the sixteen names repeated (two First Landings on one globe) */ cell: c, site: info.site, env: envAt(S, c), pop, bank: C.bank, effic: C.effic });
    C.nextName++; for (const k of ['reactor', 'vault', 'bedsX', 'waterX', 'indX', 'knowX', 'rad_health', 'rad_edu', 'rad_safe']) W.effic[k] = C.effic[k] || 1;      // Sx.create copies effic: carry the works over
    if (first) Sx.starter(W, kind); else outpost(W, pop);
    C.settlements.push(W); return W;
  }
  function outpost(W, pop) {                                         // a smaller start: lander, camp, power, water, a street grid
    const free = true, cx = 48, cy = 48, B = (bx, by) => [cx + 5 * bx + 1, cy + 5 * by + 1];
    Sx.grid(W, cx, cy, 5, 5, free);
    const put = (type, bx, by, ox, oy) => { const [x, y] = B(bx, by); return Sx.place(W, type, x + (ox || 0), y + (oy || 0), free); };
    const L = put('lander', 0, 0); if (L.ok) L.s.fixed = true;
    const camp = put('camp', -1, 0); if (camp.ok) camp.s.beds0 = Math.max(2500, Math.round(pop * 1.3));
    put('reactor', 1, -1); put('water', -1, 1); put('oxygen', 1, 1);       // utilities sit on the rim, so the two blocks north-west of the dome are empty: farms can be zoned on the first day
    if (!W.env.open) Sx.place(W, 'dome', cx, cy, free);   // r stays 8: the same dome at 14 took the settler bot from 4/6 to 0/6 (air and power for 3 times the area)
    Sx.recompute(W); Sx.coverage(W); Sx.landvalue(W); Sx.aggregate(W);
    const pop0 = W.pop; W.ration = Sx.RATION_MONTHS * pop0; for (let m = 0; m < 3; m++) Sx.month(W, { events: false });
    W.pop = pop0; W.ration = Sx.RATION_MONTHS * pop0;   // the landing ration is set after the warm-up months so they do not eat it
    W.deaths = 0; W.born = 0; Sx.aggregate(W);
    W.log.length = 0; W.events.length = 0; Sx.logW(W, 'Landing complete at ' + W.name + '. A lander, a camp, a reactor, a street grid and ' + Sx.RATION_MONTHS + ' months of food. Zone farms now: the ration is all there is until they grow.', 'info');
  }
  function canFound(S, c) {
    const C = S.colony; if (!C || C.lost) return { ok: false, why: 'No colony.' };
    const info = siteInfo(S, c); if (!info.ok) return { ok: false, why: info.why };
    for (const W of C.settlements) if (!W.lost && angle(W.cell, c) < FOUND.apart) return { ok: false, why: `Too close to ${W.name} (settlements need ${FOUND.apart} degrees of arc between them).` };
    const donor = donorOf(S); if (!donor) return { ok: false, why: `A landing needs ${FOUND.people.toLocaleString('en-US')} settlers from a town of at least ${FOUND.donorMin.toLocaleString('en-US')}.` };
    if (S.ip < FOUND.ip) return { ok: false, why: `Needs ${FOUND.ip} Industry for the landing craft.` };
    if (C.bank.funds < foundCost(S)) return { ok: false, why: `Needs ${foundCost(S).toLocaleString('en-US')} cr in the treasury (a landing costs more with every town already standing).` };
    return { ok: true, why: '', info, donor };
  }
  function donorOf(S) { let best = null; for (const W of S.colony.settlements) if (W.pop >= FOUND.donorMin && (!best || W.pop > best.pop)) best = W; return best; }
  function found(S, c, name) {
    const r = canFound(S, c); if (!r.ok) return r;
    S.ip -= FOUND.ip; S.colony.bank.funds -= foundCost(S); r.donor.pop -= FOUND.people;
    const W = addSettlement(S, c, name, FOUND.people, false);
    refresh(S);
    S.colony.lastFound = S.year; S.log.push({ year: S.year, msg: `Landing craft down at ${W.name}. ${FOUND.people.toLocaleString('en-US')} settlers from ${r.donor.name}.`, kind: 'good' });
    return { ok: true, why: '', W };
  }

  /* ---------- yearly aggregation ---------- */
  function refresh(S) {
    const C = S.colony; let pop = 0, mor = 0, fMin = 9, pMin = 9, ind = 0, know = 0, n = 0;
    C.claim.fill(0);
    for (const W of C.settlements) {
      if (W.lost) continue; pop += W.pop; mor += W.happy * 100 * W.pop;
      if (W.pop > 1500) { fMin = Math.min(fMin, W.foodRatio); pMin = Math.min(pMin, W.power.ratio); n++; }
      ind += W.ind * 12; know += W.know * 12;
      const reach = Math.max(2.5, W.reach); for (const i of capCells(W.cell, reach)) if (C.claim[i] < 255) C.claim[i]++;
    }
    C.pop = pop; C.morale = pop > 0 ? mor / pop : 0; C.foodRatio = n ? fMin : 1; C.powerRatio = n ? pMin : 1; C.ind = ind; C.know = know;
    let landA = 0, cl = 0;
    for (let c = 0; c < NC; c++) { if (S.cellType[c] === 1 || S.cellType[c] === 2) continue; const w = WBAND[(c / NS) | 0]; landA += w; if (C.claim[c] > 0) cl += w; }
    C.colonised = landA > 0 ? cl / landA : 0;
  }
  function logOnce(S, key, cond, msg, kind) { const f = S.colony.flags; if (cond && !f[key]) { f[key] = true; S.log.push({ year: S.year, msg, kind: kind || 'info' }); if (S.log.length > 200) S.log.shift(); } else if (!cond && f[key]) f[key] = false; }

  /* one planet year = begin + 12 x month + end. step() does all three (headless tests, fast play); the live game calls them one by one
     so the player watches the months go by. */
  function begin(S) {
    const C = S.colony; if (!C || C.lost) return false;
    C.year++;
    for (const W of C.settlements) { const was = W.env.open; W.env = Object.assign(W.env, envAt(S, W.cell)); if (was !== W.env.open || C.year % 4 === 0) W.dirty = true; }   // networks only change with the air or the player
    return true;
  }
  function month(S, m, opts) {
    const C = S.colony; if (!C || C.lost) return;
    if (m === 5 && S.flareNow > 0) for (const W of C.settlements) Sx.flareWarning(W, S.flareNow);
    tradeStep(S); treasuryStep(S);
    for (const W of C.settlements) Sx.month(W, { fast: !(opts && opts.live) });
  }
  function step(S, opts) {
    const C = S.colony; if (!C || C.lost) return;
    begin(S);
    for (let m = 0; m < 12; m++) month(S, m, opts);
    end(S);
  }
  function end(S) {
    const C = S.colony; if (!C || C.lost) return;
    refresh(S);
    // industry and knowledge go to the planet
    S.income = Math.max(2, C.ind) + 0;
    C.know += 0; let k = 0; for (const W of C.settlements) k += W.know * 12; C.knowSpent = (C.knowSpent || 0) + k;
    while ((S.survey || 0) < 3 && C.knowSpent >= KNOW_PER_SURVEY[S.survey || 0]) { C.knowSpent -= KNOW_PER_SURVEY[S.survey || 0]; S.survey++; S.log.push({ year: S.year, msg: `The labs finished the equivalent of an orbital survey (level ${S.survey}).`, kind: 'good' }); }
    S.ip += 0;
    // people in the open when it flares are the planet's problem too: the log carries the settlement's own message
    for (const W of C.settlements) { for (const l of W.log) if (l.month === W.month && l.kind === 'bad' && /ICE-QUAKE|RADIATION|DOME BREACH|POWER FAILURE|DISEASE/.test(l.msg)) { /* the per-settlement log is the place */ } }
    C.popPeak = Math.max(C.popPeak, C.pop); C.deaths = C.settlements.reduce((a, W) => a + W.deaths, 0);
    const G = goalOf(S), g = C.colonised >= G.colonised && C.pop >= G.pop && C.foodRatio >= 0.98 && C.powerRatio >= 0.98 && C.morale >= G.morale;
    if (g) C.goalYears++; else C.goalYears = Math.max(0, C.goalYears - 1);
    if (!S.won && C.goalYears >= G.years) { S.won = true; S.log.push({ year: S.year, msg: 'LANDFALL COMPLETE. The settlements hold across the world.', kind: 'good' }); }
    S.goalYears = C.goalYears;
    // progress that stops: the best of (people / goal, land / goal) has not improved by half a point in STALL_YEARS years -> the colony stagnates (an honest ending, not a loss)
    { const sc = Math.min(1, C.pop / G.pop) * 0.5 + Math.min(1, C.colonised / G.colonised) * 0.5;
      if (C.bestScore == null || sc > C.bestScore + 0.005) { C.bestScore = sc; C.bestYear = S.year; }
      C.stall = S.year - (C.bestYear == null ? S.year : C.bestYear);
      if (!S.won && !S.stagnant && C.stall >= STALL_YEARS && S.year >= 150) { S.stagnant = true; S.stagnantYear = S.year; S.log.push({ year: S.year, msg: 'THE COLONY STAGNATES. ' + verdictLine(S), kind: 'bad' }); }
      if (S.stagnant && C.stall < 20) S.stagnant = false; }
    // the director speaks in the log every 10 years while funds pile up (TUNING), so a long run at speed never sits on millions without being told what to buy
    if (S.year % 10 === 0 && !S.won) { const D = director(S); if (D.idle && D.items.length && D.items[0].ok) S.log.push({ year: S.year, msg: `DIRECTOR: ${Math.round(D.funds).toLocaleString('en-US')} cr idle. ` + D.items[0].text, kind: 'warn' }); }
    logOnce(S, 'hunger', C.foodRatio < 0.95, 'Food is short in at least one settlement.', 'bad');
    logOnce(S, 'dark', C.powerRatio < 0.9, 'Power is short in at least one settlement.', 'warn');
    logOnce(S, 'unrest', C.morale < 25, 'Unrest. Output is down.', 'bad');
    logOnce(S, 'freeze', S.diag.Tterm < 268 && S.year > 10, 'The terminator ring is freezing. CO2 or greenhouse gas would warm it.', 'warn');
    logOnce(S, 'leak', S.diag.ptot < 0.3 && S.diag.shield < 0.5 && S.year > 10, 'The air is leaking away under the flares. Build the magnetic shield.', 'warn');
    if (C.pop < 100 && S.year > 1) { C.lost = true; C.lostWhy = 'The settlers are gone.'; S.log.push({ year: S.year, msg: 'THE COLONY IS LOST. ' + C.lostWhy, kind: 'bad' }); }
    C.hist.push({ y: S.year, pop: C.pop, morale: C.morale, col: C.colonised, food: C.foodRatio, power: C.powerRatio, n: C.settlements.length });
    if (C.hist.length > 1500) C.hist.shift();
  }

  function rank(S) {
    const C = S.colony; if (!C) return '';
    if (C.lost) return 'Lost'; if (S.won) return 'Home';
    const G = goalOf(S);                                           // the ranks are fractions of this map's goal (30% / 400,000 gives the old 15% / 80,000 and 5% / 30,000)
    if (C.colonised >= G.colonised / 2 && C.pop >= G.pop * 0.2) return 'World';
    if (C.colonised >= G.colonised / 6 && C.pop >= G.pop * 0.075) return 'Settlement';
    return 'Foothold';
  }
  /* the next rung of the ladder, as numbers the player can chase (the long middle needs a visible next step) */
  const rungs = (S) => { const G = goalOf(S); return [['Settlement', G.pop * 0.075, G.colonised / 6], ['World', G.pop * 0.2, G.colonised / 2], ['Home', G.pop, G.colonised]]; };
  /* ---------- great works: the late-game sink for credits. Each has levels; the next level costs more (TUNING) ---------- */
  const WORKS = {                                                    // TUNING: base cost in credits, growth per level, levels, effect per level
    reactor: { name: 'Second-generation reactors', base: 14000, g: 2.3, max: 3, per: 0.25, text: 'Every fission reactor in every settlement gives 25% more power per level.' },
    vault:   { name: 'Seed vault', base: 11000, g: 2.1, max: 3, per: 0.12, text: 'Hardier seed stock: every farm in every settlement gives 12% more food per level.' },
    mirror:  { name: 'Orbital mirror array', base: 22000, g: 2.5, max: 3, per: 0.035, text: 'Mirrors in orbit add 3.5% to the light the whole world takes in, per level. The planet warms (Planet view, Heat map).' },
    heat:    { name: 'Heat-pump grid', base: 30000, g: 2.5, max: 3, per: 22, text: 'Pumps carry heat from the day side to the terminator ring, 22 W/m2 per level, where most people live.' },
    /* ROUND 11 (TUNING): four more research tiers, each with a number the player can watch move (beds, water, Industry, knowledge). A new tier only multiplies; with none bought every factor is 1, so the bots' bands do not move. */
    habitat: { name: 'Habitat engineering', base: 18000, g: 2.2, max: 8, per: 0.08, text: 'Stacked, better-braced homes: every home in every town holds 8% more people per level under the same glass.' },
    recycle: { name: 'Water recycling', base: 16000, g: 2.2, max: 8, per: 0.2, text: 'Every water plant in every town gives 20% more water per level (a town with no lake gets the most out of it).' },
    yards:   { name: 'Orbital yards', base: 20000, g: 2.4, max: 8, per: 0.2, text: 'Foundries work 20% harder per level: more Industry a year for landing craft, shields and surveys.' },
    medicine: { name: 'Hospital network', base: 15000, g: 2.2, max: 5, per: 0.2, text: 'Clinics reach 20% further per level (the Health map): fewer deaths in an outbreak, more homes covered.' },
    schooling: { name: 'Open university', base: 15000, g: 2.2, max: 5, per: 0.2, text: 'Schools reach 20% further per level (the Education map): tall blocks and labs can grow in more places.' },
    guard:   { name: 'Civil guard', base: 16000, g: 2.2, max: 5, per: 0.2, text: 'Rescue stations (fire, rescue, order) reach 20% further per level: fewer riots and smaller disasters.' },
    college: { name: 'University network', base: 19000, g: 2.3, max: 8, per: 0.3, text: 'Labs give 30% more knowledge per level, so the orbital surveys finish sooner.' },
    /* ROUND 15 (TUNING): tiered works. They do not exist as an option until the colony has the towns for them, so there is always a bigger thing to save for. Tier II: three towns of 5,000. Tier III: six towns of 5,000 and 150,000 people. */
    deepfarm: { name: 'Deep farms', base: 40000, g: 2.3, max: 5, per: 0.15, tier: 2, need: { big: 3 }, text: 'Farm decks under glass and lamps: every farm in every town gives 15% more food per level (on top of the seed vault).' },
    fusion:   { name: 'Fusion grid', base: 60000, g: 2.4, max: 5, per: 0.3, tier: 2, need: { big: 3 }, text: 'Fusion plants join the grid: every fission reactor gives 30% more power per level (on top of the second generation).' },
    arcology: { name: 'Arcologies', base: 120000, g: 2.4, max: 5, per: 0.1, tier: 3, need: { big: 6, pop: 150000 }, text: 'Whole districts under one roof: every home holds 10% more people per level (on top of habitat engineering).' },
  };
  const UNLOCK_BIG = 5000;                                           // people a town needs to count as one of the 'big' towns of a tier
  function unlockOf(S, id) {                                         // { ok, text }: can this work be bought at all yet, and if not, what is missing
    const w = WORKS[id], K = S.colony; if (!w || !w.need || !K) return { ok: true, text: '' };
    const big = K.settlements.filter((t) => !t.lost && t.pop >= UNLOCK_BIG).length, miss = [];
    if (w.need.big && big < w.need.big) miss.push(`${w.need.big} towns of ${UNLOCK_BIG.toLocaleString('en-US')} people (you have ${big})`);
    if (w.need.pop && K.pop < w.need.pop) miss.push(`${w.need.pop.toLocaleString('en-US')} people in all (you have ${Math.round(K.pop).toLocaleString('en-US')})`);
    return miss.length ? { ok: false, text: 'Not yet invented: it needs ' + miss.join(' and ') + '.' } : { ok: true, text: '' };
  }
  const worksOf = (S) => { const w = S.works || (S.works = {}); for (const k in WORKS) if (w[k] == null) w[k] = 0; return w; };
  /* ROUND 12 (TUNING): a great work is built for the whole colony, so its price also grows with the people it serves: x(1 + people / 250,000). 1.0x for a young colony (20,000 people: 1.08x), 5x at a million. Round 11 left 13,000,000 cr idle because every stage had a fixed price. */
  const WORK_PEOPLE = 250000;
  const worksScale = (S) => { const K = S.colony; return (1 + 0.04 * ((K ? K.settlements.length : 1) - 1)) * (1 + (K ? K.pop : 0) / WORK_PEOPLE); };
  function workCost(S, id) { const w = WORKS[id], n = worksOf(S)[id]; return Math.round(w.base * Math.pow(w.g, n) * worksScale(S) / 100) * 100; }   // dearer with every level and a little with every settlement
  function canWork(S, id) {
    const K = S.colony, w = WORKS[id]; if (!K || K.lost || !w) return { ok: false, why: 'No colony.' };
    const n = worksOf(S)[id]; if (n >= w.max) return { ok: false, why: 'Finished.' };
    { const u = unlockOf(S, id); if (!u.ok) return { ok: false, why: u.text, locked: true }; }
    const c = workCost(S, id); if (K.bank.funds < c) return { ok: false, why: `Needs ${c.toLocaleString('en-US')} cr in the treasury.` };
    return { ok: true, why: '', cost: c };
  }
  function applyWorks(S) {                                           // the settlement rules read these two numbers; the climate reads S.works itself
    const K = S.colony, wk = worksOf(S); if (!K) return;
    K.effic.reactor = (1 + WORKS.reactor.per * wk.reactor) * (1 + WORKS.fusion.per * wk.fusion); K.effic.vault = (1 + WORKS.vault.per * wk.vault) * (1 + WORKS.deepfarm.per * wk.deepfarm);
    K.effic.bedsX = (1 + WORKS.habitat.per * wk.habitat) * (1 + WORKS.arcology.per * wk.arcology); K.effic.waterX = 1 + WORKS.recycle.per * wk.recycle; K.effic.indX = 1 + WORKS.yards.per * wk.yards; K.effic.knowX = 1 + WORKS.college.per * wk.college; K.effic.rad_health = 1 + WORKS.medicine.per * wk.medicine; K.effic.rad_edu = 1 + WORKS.schooling.per * wk.schooling; K.effic.rad_safe = 1 + WORKS.guard.per * wk.guard;
    for (const W of K.settlements) { for (const k of ['reactor', 'vault', 'bedsX', 'waterX', 'indX', 'knowX', 'rad_health', 'rad_edu', 'rad_safe']) W.effic[k] = K.effic[k]; W.dirty = true; }
  }
  function buildWork(S, id) {
    const r = canWork(S, id); if (!r.ok) return r;
    S.colony.bank.funds -= r.cost; worksOf(S)[id]++; applyWorks(S);
    S.log.push({ year: S.year, msg: `${WORKS[id].name}, stage ${worksOf(S)[id]} of ${WORKS[id].max}, finished for ${r.cost.toLocaleString('en-US')} cr.`, kind: 'good' });
    return { ok: true, cost: r.cost };
  }
  /* ---------- ROUND 11: queue of works, focus of a town, trade routes, milestones ---------- */
  const queueOf = (S) => (S.queue || (S.queue = []));
  function queueQuote(S, ids) {                                     // the stages in order, each at the price it will have once the earlier ones are bought; the first one that cannot be paid stops the list
    const K = S.colony, wk = Object.assign({}, worksOf(S)), sc = worksScale(S); let funds = K ? K.bank.funds : 0, total = 0, stop = false; const items = [];
    for (const id of ids) {
      const w = WORKS[id]; if (!w || wk[id] >= w.max) { items.push({ id, ok: false, why: 'finished' }); continue; }
      if (!unlockOf(S, id).ok) { items.push({ id, ok: false, why: 'locked' }); stop = true; continue; }
      const cost = Math.round(w.base * Math.pow(w.g, wk[id]) * sc / 100) * 100, ok = !stop && funds >= cost;
      items.push({ id, stage: wk[id] + 1, cost, ok, why: ok ? '' : stop ? 'after an unaffordable stage' : 'not enough credits' });
      if (ok) { funds -= cost; total += cost; wk[id]++; } else stop = true;
    }
    return { items, total, count: items.filter((i) => i.ok).length };
  }
  function buyQueue(S, ids) { const bought = []; let spent = 0; for (const id of ids) { const r = buildWork(S, id); if (!r.ok) break; bought.push(id); spent += r.cost; } return { bought, spent }; }
  const SPEC_MIN_POP = 3000;                                        // TUNING: a town this big can take a focus
  const specCost = (W) => Math.round((2000 + 0.25 * W.pop) / 100) * 100;     // TUNING: 2,000 cr and a quarter of a credit per person (a town of 10,000 pays 4,500 cr)
  function canSpec(S, W, key) {
    if (!W || W.lost || !Sx.SPEC[key]) return { ok: false, why: 'No such focus.' };
    if (W.spec === key) return { ok: false, why: 'Already the focus.' };
    if (W.pop < SPEC_MIN_POP) return { ok: false, why: `Needs ${SPEC_MIN_POP.toLocaleString('en-US')} people (${W.name} has ${Math.round(W.pop).toLocaleString('en-US')}).` };
    const c = specCost(W); if (S.colony.bank.funds < c) return { ok: false, why: `Needs ${c.toLocaleString('en-US')} cr.`, cost: c };
    return { ok: true, why: '', cost: c };
  }
  function setSpec(S, W, key) {
    const r = canSpec(S, W, key); if (!r.ok) return r;
    S.colony.bank.funds -= r.cost; W.spec = key; W.dirty = true; Sx.logW(W, `${W.name} takes a new focus: ${Sx.SPEC[key].name}. ${Sx.SPEC[key].text}`, 'good');
    S.log.push({ year: S.year, msg: `${W.name} is now a ${Sx.SPEC[key].name} (${r.cost.toLocaleString('en-US')} cr). ${Sx.SPEC[key].text}`, kind: 'good' });
    return r;
  }
  /* trade routes: a link between two towns of 1,500 people or more. TUNING: it shares food (a town short of food takes what the other has beyond its own need, 85% arrives) and pays a little each month */
  const ROUTE = { base: 3000, perDeg: 40, income: 0.01, share: 0.85, maxPer: 4, minPop: 1500 };
  const routesOf = (S) => (S.colony.routes || (S.colony.routes = []));
  function routeCost(S, a, b) { return Math.round((ROUTE.base + ROUTE.perDeg * angle(a.cell, b.cell)) / 100) * 100; }
  function routeIncome(a, b) { return ROUTE.income * Math.min(a.pop, b.pop) * 12 * (1 + 0.25 * ((a.spec === 'trade' ? 1 : 0) + (b.spec === 'trade' ? 1 : 0))); }       // credits a year
  function canRoute(S, i, j) {
    const K = S.colony, A = K.settlements[i], B = K.settlements[j];
    if (!A || !B || i === j) return { ok: false, why: 'Pick two different towns.' };
    if (A.lost || B.lost) return { ok: false, why: 'A town has died out.' };
    const lo = Math.min(i, j), hi = Math.max(i, j);
    if (routesOf(S).some((r) => r[0] === lo && r[1] === hi)) return { ok: false, why: 'They are already linked.' };
    if (A.pop < ROUTE.minPop || B.pop < ROUTE.minPop) return { ok: false, why: `Both towns need ${ROUTE.minPop.toLocaleString('en-US')} people.` };
    for (const w of [i, j]) if (routesOf(S).filter((r) => r[0] === w || r[1] === w).length >= ROUTE.maxPer) return { ok: false, why: `${K.settlements[w].name} already has ${ROUTE.maxPer} routes.` };
    const c = routeCost(S, A, B); if (K.bank.funds < c) return { ok: false, why: `Needs ${c.toLocaleString('en-US')} cr.`, cost: c };
    return { ok: true, why: '', cost: c };
  }
  function addRoute(S, i, j) {
    const r = canRoute(S, i, j); if (!r.ok) return r; const K = S.colony, A = K.settlements[i], B = K.settlements[j];
    K.bank.funds -= r.cost; routesOf(S).push([Math.min(i, j), Math.max(i, j)]);
    S.log.push({ year: S.year, msg: `Trade route opened between ${A.name} and ${B.name} (${r.cost.toLocaleString('en-US')} cr): food is shared, about ${Math.round(routeIncome(A, B)).toLocaleString('en-US')} cr a year.`, kind: 'good' });
    return r;
  }
  /* ROUND 15 (TUNING): the treasury is never free to hoard. (1) Inflation: credits above a reserve (INFL.floor plus a year of the towns' running cost) lose INFL.rate a year. (2) Great works are kept up: each stage costs WORKS_UP of its unscaled price a year. Both are charged monthly from the shared treasury and shown in the Budget and on the Planet panel. */
  const INFL = { rate: 0.08, floor: 25000 };
  const WORKS_UP = 0.005;
  function worksUpkeep(S) { let t = 0; const wk = worksOf(S); for (const id in WORKS) { const w = WORKS[id]; for (let i = 0; i < wk[id]; i++) t += w.base * Math.pow(w.g, i); } return Math.round(t * WORKS_UP); }     // cr a year
  function reserveOf(S) { const K = S.colony; return INFL.floor + K.settlements.reduce((a, w) => a + (w.lost ? 0 : (w.expense || 0) * 12), 0); }
  function treasuryStep(S) {
    const K = S.colony; if (!K || K.lost) return;
    const wu = worksUpkeep(S) / 12; K.bank.funds -= wu; K.worksUp = wu * 12;
    const res = reserveOf(S), ex = Math.max(0, K.bank.funds - res), loss = ex * INFL.rate / 12; K.bank.funds -= loss; K.reserve = res; K.inflYear = loss * 12;
    if (K.bank.funds < -2000) K.bank.funds = -2000;
  }
  function tradeStep(S) {
    const K = S.colony; if (!K) return;
    for (const W of K.settlements) W.imp = 0;
    const rs = K.routes; if (!rs || !rs.length) return;
    const sur = new Map(); for (const W of K.settlements) if (!W.lost) sur.set(W, Math.max(0, (W.food0 == null ? W.food : W.food0) - W.pop * 1.02));
    let inc = 0;
    for (const [i, j] of rs) {
      const A = K.settlements[i], B = K.settlements[j]; if (!A || !B || A.lost || B.lost) continue;
      inc += routeIncome(A, B) / 12;
      for (const [X, Y] of [[A, B], [B, A]]) {
        const need = Math.max(0, X.pop * 1.0 - ((X.food0 == null ? X.food : X.food0) + X.imp)), have = sur.get(Y) || 0, give = Math.min(need / ROUTE.share, have);
        if (give > 0) { sur.set(Y, have - give); X.imp += give * ROUTE.share; }
      }
    }
    K.bank.funds += inc;
  }
  /* ROUND 12: REDEVELOPMENT of one town (the way out for a town with no free ground): stages of Sx.DENS, priced by the town's own size */
  function canDens(S, W) {
    if (!W || W.lost) return { ok: false, why: 'No such town.' };
    const D = Sx.DENS, n = W.dens || 0; if (n >= D.max) return { ok: false, why: 'Every district of this town is already as tall as it goes.' };
    if (W.pop < D.minPop) return { ok: false, why: `Needs ${D.minPop.toLocaleString('en-US')} people (${W.name} has ${Math.round(W.pop).toLocaleString('en-US')}).` };
    const c = Sx.densCost(W); if (S.colony.bank.funds < c) return { ok: false, why: `Needs ${c.toLocaleString('en-US')} cr.`, cost: c };
    return { ok: true, why: '', cost: c };
  }
  function buyDens(S, W) {
    const r = canDens(S, W); if (!r.ok) return r;
    S.colony.bank.funds -= r.cost; W.dens = (W.dens || 0) + 1; W.dirty = true; Sx.refresh(W);
    const t = `${W.name} raises its districts, stage ${W.dens} of ${Sx.DENS.max} (${r.cost.toLocaleString('en-US')} cr): homes, jobs, farms, industry and shops give ${Math.round(Sx.DENS.per * W.dens * 100)}% more on the same ground.`;
    Sx.logW(W, t, 'good'); S.log.push({ year: S.year, msg: t, kind: 'good' });
    return r;
  }
  /* ROUND 12: is it time to found another town? Rules for the strip near the map. Only when the land goal is still short, a free site exists, a town can give the settlers, and the treasury covers the landing AND a first-years reserve. */
  function foundWarn(S, cell) {
    const C = S.colony, out = [], fc = foundCost(S), after = C.bank.funds - fc, hungry = C.settlements.filter((w) => !w.lost && w.pop > 1500 && w.foodRatio < 0.95), net = C.settlements.reduce((a, w) => a + (w.lastNet || 0), 0);
    const reserve = FOUND.reserve + 250 * liveTowns(S);
    if (after < reserve) out.push(`Only ${fmtN(Math.max(0, after))} cr would be left. A new town needs about ${fmtN(reserve)} cr in its first years for farms, homes and power, and you cannot feed it from an empty treasury.`);
    if (hungry.length) out.push(`${hungry.slice(0, 3).map((w) => w.name).join(', ')} ${hungry.length === 1 ? 'is' : 'are'} short of food already (${Math.round(Math.min(...hungry.map((w) => w.foodRatio)) * 100)}% at worst). A new town draws ${fmtN(FOUND.people)} settlers from your largest town and brings no farms for months.`);
    if (net < 0) out.push(`The towns lose ${fmtN(-net)} cr a month in all: another town would add costs before it adds tax.`);
    return out;
  }
  const NAG_GAP = 12, FOUND_GAP = 5;                                // TUNING: years of quiet after Later, and after a landing (the new town needs its first farms before the next one)
  let readyCache = null;
  function foundReady(S) {                                          // can a new town be paid for AND fed right now, and where is the best site (cached per year, town count and 2,000 cr of funds: the site search is not free)
    const C = S.colony; if (!C || C.lost || S.won) return null;
    const key = S.year + '|' + C.settlements.length + '|' + Math.floor(C.bank.funds / 2000) + '|' + Math.floor(S.ip / 100);
    if (readyCache && readyCache.S === S && readyCache.key === key) return readyCache.v;
    let v = null; const G = goalOf(S);
    if (C.colonised < G.colonised) {
      const site = bestSite(S);
      if (site) {
        const r = canFound(S, site.cell), fc = foundCost(S), cash = C.bank.funds - fc - FOUND.reserve - 250 * liveTowns(S);
        if (r.ok && cash >= 0) { const pot = outlook(S).pot || potential(S), more = pot.need == null ? null : pot.need;
          v = { cell: site.cell, gain: site.gain, more, cost: fc, short: `Found another town (${fmtN(fc)} cr, best site adds ${(site.gain * 100).toFixed(1)}% of the land)`, text: `Time for another town: land is ${Math.round(C.colonised * 100)}% of ${Math.round(G.colonised * 100)}%` + (more ? `, ${more} more ${more === 1 ? 'town is' : 'towns are'} needed` : '') + `. Best site: +${(site.gain * 100).toFixed(1)}% land. Cost ${fmtN(fc)} cr.` }; } }
    }
    readyCache = { S, key, v }; return v;
  }
  function foundNag(S) {
    const C = S.colony; if (!C || C.lost || S.won || S.year < 14) return null;
    if (C.lastFound != null && S.year - C.lastFound < FOUND_GAP) return null;                                        // a town just landed: give it a few years
    if (C.nagSnooze != null && S.year - C.nagSnooze < NAG_GAP) return null;
    return foundReady(S);
  }
  /* milestones: the goal is far, so one next step per kind of progress, each a bar */
  function milestones(S) {
    const C = S.colony; if (!C) return { rows: [], done: 0, total: 0 };
    const G = goalOf(S), f = fmtN, wkN = Object.values(worksOf(S)).reduce((a, n) => a + n, 0), big = C.settlements.filter((w) => !w.lost && w.pop >= 5000).length, foc = C.settlements.filter((w) => !w.lost && w.spec).length, nr = (C.routes || []).length, densN = C.settlements.reduce((a, w) => a + (w.lost ? 0 : (w.dens || 0)), 0);
    const kinds = [
      ['people', 'People', C.pop, [0.05, 0.15, 0.3, 0.5, 0.75, 1].map((p) => G.pop * p), (v) => f(v) + ' people'],
      ['land', 'Land', C.colonised, [0.15, 0.35, 0.6, 0.8, 1].map((p) => G.colonised * p), (v) => Math.round(v * 100) + '% of the land'],
      ['towns', 'Towns of 5,000', big, [2, 4, 6, 9, 12, 16, 20], (v) => v + ' towns of 5,000 people'],
      ['works', 'Great works', wkN, [1, 3, 6, 10, 15, 24, 33, 41, 50, 59, 68, 77], (v) => v + ' great-work stages'],
      ['trade', 'Trade routes', nr, [1, 3, 5, 8], (v) => v + ' trade routes'],
      ['focus', 'Town focus', foc, [1, 3, 5, 8], (v) => v + ' towns with a focus'],
      ['dens', 'Raised districts', densN, [1, 3, 6, 12, 24, 48], (v) => v + ' district stages'],
    ];
    let done = 0, total = 0; const rows = [];
    for (const [id, label, have, steps, text] of kinds) {
      const d = steps.filter((x) => have >= x).length; done += d; total += steps.length;
      const nx = steps.find((x) => have < x);
      rows.push({ id, label, have, next: nx == null ? null : nx, text: nx == null ? 'all done' : text(nx), frac: nx == null ? 1 : Math.min(1, have / nx), done: d, of: steps.length, haveText: id === 'land' ? Math.round(have * 100) + '%' : f(have) });
    }
    return { rows, done, total };
  }
  function ladder(S) {
    const C = S.colony, f = (n) => Math.round(n).toLocaleString('en-US');
    const G = goalOf(S), r = rungs(S).find((q) => C.pop < q[1] || C.colonised < q[2]); if (!r) return 'Keep the goal clock running: ' + G.years + ' years.';
    const miss = []; if (C.pop < r[1]) miss.push(`${f(C.pop)} of ${f(r[1])} people`); if (C.colonised < r[2]) miss.push(`${Math.round(C.colonised * 100)}% of ${Math.round(r[2] * 100)}% of the land`);
    return (r[0] === 'Home' ? 'The goal, then ' + G.years + ' years of holding it' : 'Next rank, ' + r[0]) + ': ' + miss.join(', ') + '.';
  }
  /* ROUND 15: the Planet view's NOW line carries its own button. nowFull returns the sentence and what the button does (act.kind: 'town' opens a town, 'found' picks a landing site, 'work' buys a stage, 'works' / 'trade' scroll to the panel). */
  function nowFull(S) {
    const C = S.colony; if (!C) return { text: '', act: null };
    if (C.lost) return { text: 'The colony is lost.', act: null };
    const R = (text, act) => ({ text, act: act || null }), open = (w) => w ? { kind: 'town', town: w.name, label: 'Open ' + w.name } : null;
    if (S.diag.Tterm < 268 && S.pCO2 < 0.05) return R('The terminator is freezing as CO2 thins. Run greenhouse-gas factories.', { kind: 'programs', label: 'Open the programs' });
    if (S.diag.ptot < 0.3 && S.diag.shield < 0.5) return R('The air is leaking away. Build the magnetic shield.', { kind: 'programs', label: 'Open the programs' });
    if (C.foodRatio < 0.98) {
      const w = C.settlements.filter((q) => !q.lost && q.pop > 1500 && q.foodRatio < 0.98).sort((x, y) => x.foodRatio - y.foodRatio)[0];
      if (w && w.ration > 0) return R(`${w.name} lives on its landing ration (about ${Math.max(1, Math.round(w.ration / Math.max(1, w.pop)))} months left): zone farms there now.`, open(w));
      return R('Food is short in ' + (w ? w.name : 'a settlement') + ': zone farms there.', open(w));
    }
    if (C.powerRatio < 0.98) { const w = C.settlements.filter((q) => !q.lost && q.pop > 1500).sort((x, y) => x.power.ratio - y.power.ratio)[0]; return R(`Power is short in ${w ? w.name + ' (' + Math.round(w.power.ratio * 100) + '%)' : 'a settlement'}: open it and press Fix power (Plan this town adds a power pack).`, open(w)); }
    { const fr = foundReady(S); if (fr && S.year >= 14) return R(fr.text, { kind: 'found', label: 'Choose a place' }); }                      // round 12: money for a town beats money for a work (the NOW line said 'Great works' with the land at 3%)
    { const D = director(S); if (D.idle && D.items.length && D.items[0].ok) { const it = D.items[0]; return R(`${Math.round(D.funds).toLocaleString('en-US')} cr are idle (inflation takes ${Math.round(INFL.rate * 100)}% a year of what is above ${fmtN(reserveOf(S))}). ` + it.text, it.kind === 'found' ? { kind: 'found', label: 'Choose a place' } : it.kind === 'town' ? { kind: 'town', town: it.town, label: 'Open ' + it.town } : it.kind === 'work' ? { kind: 'work', work: it.work, label: 'Build it' } : it.kind === 'trade' ? { kind: 'trade', label: 'Trade and focus' } : null); } }
    const wk = Object.keys(WORKS).filter((id) => canWork(S, id).ok).sort((x, y) => workCost(S, y) - workCost(S, x))[0];
    if (wk && C.bank.funds > 12000) return R(`${Math.round(C.bank.funds).toLocaleString('en-US')} cr are idle. Great works (panel below, Planet view): ${WORKS[wk].name}, stage ${worksOf(S)[wk] + 1}, ${workCost(S, wk).toLocaleString('en-US')} cr. ` + ladder(S), { kind: 'works', label: 'Great works' });
    const nx = ladder(S);
    const G = goalOf(S);
    if (C.colonised < G.colonised) return R('Spread out: found settlements in new regions (Planet view). ' + nx, { kind: 'found', label: 'Choose a place' });
    if (C.pop < G.pop) { const w = C.settlements.filter((q) => !q.lost && q.beds > 0).sort((x, y) => y.pop / y.beds - x.pop / x.beds)[0]; return R('Grow: zone more housing, jobs and services. ' + nx, open(w)); }
    return R('Hold steady until the goal clock finishes.');
  }
  const now = (S) => nowFull(S).text;

  /* ---------- the goal, said plainly (round 7): progress rows, a projection, a verdict, the director ---------- */
  const STALL_YEARS = 100;                                          // TUNING: this many years without half a point of progress and the colony stagnates (an ending, not a loss)
  const FULL_REACH = (open) => 2.5 + 14 * (0.5 + 0.5 * (open ? 1 : 0));   // MODEL: the reach of a town of REACH_POP people (settle.js aggregate), in degrees of arc
  const fmtN = (n) => Math.round(n).toLocaleString('en-US');
  const pace = (r) => `${Math.abs(r.pop) < 5 ? 'no change in people' : (r.pop >= 0 ? '+' : '-') + fmtN(Math.abs(r.pop)) + ' people a year'} and ${Math.abs(r.col * 100) < 0.005 ? 'no change in land' : (r.col >= 0 ? '+' : '-') + Math.abs(r.col * 100).toFixed(2) + ' points of land a year'}`;
  let landW = null;                                                 // area weight of every land cell and the total land weight
  function landWeights(S) {
    let tot = 0; const w = new Float32Array(NC);
    for (let c = 0; c < NC; c++) { if (S.cellType[c] === 1 || S.cellType[c] === 2) continue; w[c] = WBAND[(c / NS) | 0]; tot += w[c]; }
    return { w, tot };
  }
  /* the land a new settlement at cell c would add at its FULL reach, as a share of all land (what the goal counts) */
  function fullGain(S, c, claim, LW) {
    let g = 0; for (const i of capCells(c, FULL_REACH(S.hab[c] === 2))) if (!claim[i]) g += LW.w[i];
    return g / Math.max(1e-9, LW.tot);
  }
  /* If every free site were settled by a town of full size, how much of the land would be claimed, and how many more towns does the goal need?
     Greedy: always the site that adds the most unclaimed land, at least FOUND.apart degrees from every other town. */
  function potential(S) {
    const C = S.colony, G = goalOf(S), LW = landW = landWeights(S), claim = new Uint8Array(NC);
    // claim from settlements at their FULL reach (what they will claim once grown)
    const towns = []; for (const W of C.settlements) if (!W.lost) { towns.push(W.cell); for (const i of capCells(W.cell, FULL_REACH(S.hab[W.cell] === 2))) claim[i] = 1; }
    const cand = []; for (let c = 0; c < NC; c++) if (siteInfo(S, c).ok) cand.push(c);
    let cl = 0; for (let i = 0; i < NC; i++) if (claim[i]) cl += LW.w[i]; let col = cl / Math.max(1e-9, LW.tot), picks = 0, need = null; const have = towns.length;
    if (col >= G.colonised) need = 0;
    for (let k = 0; k < 120; k++) {
      let best = -1, bg = 0.0008;
      for (const c of cand) { let ok = true; for (const t of towns) if (angle(t, c) < FOUND.apart) { ok = false; break; } if (!ok) continue; const g = fullGain(S, c, claim, LW); if (g > bg) { bg = g; best = c; } }
      if (best < 0) break;
      towns.push(best); picks++; for (const i of capCells(best, FULL_REACH(S.hab[best] === 2))) claim[i] = 1; col += bg;
      if (need == null && col >= G.colonised) need = picks;
    }
    // a free site now: the best one that passes the distance rule
    return { col, need, free: picks, towns: have, gainFull: have ? (col - 0) / Math.max(1, towns.length) : 0 };
  }
  function bestSite(S) {                                            // the free site that adds the most land (null if none)
    const C = S.colony, LW = landW || (landW = landWeights(S)); let best = -1, bg = 0;
    for (let c = 0; c < NC; c++) { const info = siteInfo(S, c); if (!info.ok) continue; let ok = true; for (const W of C.settlements) if (!W.lost && angle(W.cell, c) < FOUND.apart) { ok = false; break; } if (!ok) continue; const g = fullGain(S, c, C.claim, LW) * (0.7 + 0.3 * info.site.flat) * (0.8 + 0.2 * Math.min(1, info.site.water + 0.3)); if (g > bg) { bg = g; best = c; } }
    return best < 0 ? null : { cell: best, gain: bg };
  }
  function progress(S) {                                            // the rows of the meter, each with what is had, what is needed and whether it holds
    const C = S.colony, G = goalOf(S), pc = (v) => Math.round(v * 100) + '%';
    const row = (k, label, have, need, ok, text) => ({ k, label, have, need, ok, frac: Math.max(0, Math.min(1, need > 0 ? have / need : 1)), text });
    return [
      row('land', 'Land settled', C.colonised, G.colonised, C.colonised >= G.colonised, `${pc(C.colonised)} of ${pc(G.colonised)}`),
      row('pop', 'People', C.pop, G.pop, C.pop >= G.pop, `${fmtN(C.pop)} of ${fmtN(G.pop)}`),
      row('food', 'Food, worst town', C.foodRatio, 0.98, C.foodRatio >= 0.98, `${pc(C.foodRatio)} (needs 98%)`),
      row('power', 'Power, worst town', C.powerRatio, 0.98, C.powerRatio >= 0.98, `${pc(C.powerRatio)} (needs 98%)`),
      row('morale', 'Morale', C.morale, G.morale, C.morale >= G.morale, `${Math.round(C.morale)} (needs ${G.morale})`),
      row('clock', 'Goal clock', C.goalYears, G.years, C.goalYears >= G.years, `${C.goalYears} of ${G.years} years`),
    ];
  }
  let outCache = null;
  const PLAN = { gap: 16, grow: 60 };               // TUNING (round 15): the plan forecast assumes a landing every 16 years, each town taking about 60 years to reach its full reach (bots that keep founding win around year 300 to 400; a human who founds early can be faster)
  const EARLY_YEARS = 100;                          // TUNING (round 15: 100, round 4: 60, was 30); at year 38 with two towns the sheet already said the goal 'does not arrive in any foreseeable time', which is a verdict on a colony that has barely begun
  function outlook(S) {
    const C = S.colony; if (!C) return null;
    if (outCache && outCache.S === S && outCache.year === S.year && outCache.n === C.settlements.length) return outCache.v;
    const G = goalOf(S), rows = progress(S), v = { state: 'early', headline: '', lines: [], eta: null, rate: { pop: 0, col: 0 }, pot: null, rows, goal: G };
    outCache = { S, year: S.year, n: C.settlements.length, v };
    if (C.lost) { v.state = 'lost'; v.headline = 'The colony is lost.'; return v; }
    if (S.won) { v.state = 'won'; v.headline = 'The goal was reached and held: Landfall is complete.'; return v; }
    const alive = C.settlements.filter((w) => !w.lost), n = alive.length;
    const h = C.hist, last = h[h.length - 1];
    // rates over the last 40 years and the last 15 (the better of the two is used: growth that has just picked up should not be judged by a slow past)
    const rateOver = (y) => { if (h.length < 2) return null; const i0 = Math.max(0, h.length - 1 - y), a = h[i0], dy = Math.max(1, last.y - a.y); return { dy, pop: (last.pop - a.pop) / dy, col: (last.col - a.col) / dy }; };
    const r40 = rateOver(40), r15 = rateOver(15);
    const etaOf = (r) => { if (!r) return Infinity; const yp = C.pop >= G.pop ? 0 : r.pop > 40 ? (G.pop - C.pop) / r.pop : Infinity, yl = C.colonised >= G.colonised ? 0 : r.col > 0.0002 ? (G.colonised - C.colonised) / r.col : Infinity; return Math.max(yp, yl); };
    let eta = Math.min(etaOf(r40), etaOf(r15)); if (Number.isFinite(eta)) eta += Math.max(0, G.years - C.goalYears);
    v.rate = { pop: r40 ? r40.pop : 0, col: r40 ? r40.col : 0, dy: r40 ? r40.dy : 0 }; v.eta = Number.isFinite(eta) ? Math.round(eta) : null;
    const pot = v.pot = potential(S);
    const gainFull = pot.towns > 0 ? pot.col / pot.towns : 0;       // rough: land per town once every town is grown (used only in a sentence)
    const lines = v.lines, pc = (x) => (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%';
    // 1. why not yet: each failing row, in words, with the move
    const net = alive.reduce((a, w) => a + (w.lastNet || 0), 0), broke = C.bank.funds < 300 && net < 8;
    const site = bestSite(S), fr = site ? canFound(S, site.cell) : null;
    if (C.colonised < G.colonised) {
      const more = pot.need == null ? null : pot.need;
      let t = `Land: ${pc(C.colonised)} of ${pc(G.colonised)}. `;
      if (pot.col < G.colonised * 0.98) t += `On this world as it is, even a full-size town on every free site claims only ${pc(pot.col)}: the land goal cannot be reached until the air or the ground changes (open air doubles every town's reach: Planet view, programs).`;
      else t += `Every town of full size (about 30,000 people) claims its full reach, so ${more == null ? 'many' : 'about ' + more} more ${more === 1 ? 'town' : 'towns'} of full size ${more === 1 ? 'is' : 'are'} needed. ${pot.free} free ${pot.free === 1 ? 'site is' : 'sites are'} left.` + (fr && !fr.ok ? ` You cannot found one now: ${fr.why}` : site ? ' The best site is shown by the Director (Planet view).' : '');
      lines.push(t);
    }
    if (C.pop < G.pop) { const per = n ? C.pop / n : 0; lines.push(`People: ${fmtN(C.pop)} of ${fmtN(G.pop)}, ${fmtN(per)} per town on average. Towns of 30,000 claim their full land reach; zone housing, jobs and services where beds are full.`); }
    if (C.foodRatio < 0.98) { const w = alive.filter((q) => q.pop > 1500).sort((a, b) => a.foodRatio - b.foodRatio)[0]; lines.push(`Food: ${w ? w.name : 'a town'} makes ${Math.round(C.foodRatio * 100)}% of its food. Zone farms there.`); }
    if (C.powerRatio < 0.98) { const w = alive.filter((q) => q.pop > 1500).sort((a, b) => a.power.ratio - b.power.ratio)[0]; lines.push(`Power: ${w ? w.name : 'a town'} has ${Math.round(C.powerRatio * 100)}% of its power. Add a reactor.`); }
    if (C.morale < G.morale) lines.push(`Morale is ${Math.round(C.morale)}, the goal needs ${G.morale}: read the Unrest plate in the unhappiest town (cut taxes, restore services, jobs, homes).`);
    if (broke) lines.push(`Money: the treasury is ${fmtN(C.bank.funds)} cr and the towns only just pay for themselves (${net.toFixed(0)} cr a month in all). Without surplus there is no growth: build shops and industry for jobs and tax, stop buying domes the town cannot fill, and raise taxes a little (above 100% people get angry).`);
    /* ROUND 15: an honest forecast that also says what to do. Two numbers: the PACE (the last decades, extrapolated: what happens if nothing changes) and the PLAN (what happens if a new town lands every PLAN.gap years and takes PLAN.grow years to grow). Land is the long pole on every world, and only landings add land. */
    const landNeed = C.colonised >= G.colonised ? 0 : pot.need, clock = Math.max(0, G.years - C.goalYears);
    const planYear = landNeed == null ? null : S.year + (landNeed > 0 ? landNeed * PLAN.gap + PLAN.grow : 0) + clock;
    let next = '';
    if (C.colonised < G.colonised) { if (site) next = fr && fr.ok ? `Next: found a town now (${fmtN(foundCost(S))} cr, ${FOUND.ip} Industry, ${fmtN(FOUND.people)} settlers): Choose a place on the Planet view.` : `Next: get ready for the next landing. ${fr ? fr.why : ''}`; else next = 'Next: no free site is left at the spacing; open air (Planet view, programs) gives every town a longer reach.'; }
    else if (C.pop < G.pop) next = 'Next: fill every bed, then press Raise the district in towns that have no free ground (Plans panel).';
    v.plan = { landNeed, year: planYear, gap: PLAN.gap, next };
    const planText = landNeed > 0 && planYear != null ? ` A new town every ${PLAN.gap} years (${landNeed} more) would finish near year ${planYear}.` : '';
    // 2. the verdict
    const holding = rows.every((r) => r.k === 'clock' || r.ok);
    let st, head;
    if (holding) { st = 'holding'; head = `Holding the goal: ${C.goalYears} of ${G.years} years. Do not let anything slip.`; }
    else if (S.year < EARLY_YEARS || h.length < 25) { st = 'early'; head = 'Too early to forecast from the pace: the first decades are for the first town and a few more.' + (landNeed > 0 && planYear != null ? ` The land goal needs ${landNeed} more towns of full size. A new town every ${PLAN.gap} years finishes near year ${planYear}.` : '') + (next ? ' ' + next : ''); }
    else if (pot.col < G.colonised * 0.98 && C.colonised < G.colonised) { st = 'blocked'; head = `Out of reach as things are: ${pc(G.colonised)} of the land is the goal, but every free site together would give only ${pc(pot.col)}. What changes it: the air and the warmth (Planet view, programs): open air doubles every town's reach.`; }
    else if (v.eta != null && v.eta <= 250) { st = 'course'; head = `On course: about year ${S.year + v.eta} at the pace of the last ${v.rate.dy} years.`; }
    else if (v.eta != null && v.eta <= 600) { st = 'slow'; head = `Slow: about year ${S.year + v.eta} at the pace of the last ${v.rate.dy} years (${pace(v.rate)}).` + planText + (next ? ' ' + next : ''); }
    else { st = 'stalled'; head = `Off pace: at the last ${v.rate.dy} years (${pace(v.rate)}) the goal is more than 600 years away. That is the pace, not the verdict.` + (landNeed > 0 ? ` Land is the slow part and only new towns add land.` + planText : ' People are the slow part.') + (next ? ' ' + next : ''); }   // round 12: a verdict with no move in it read as doom at year 84; round 15: it says how far off the pace is, what a steady plan would do, and the next move
    if (C.stall >= 40 && st !== 'holding' && st !== 'early') head += ` No real progress for ${C.stall} years.`;
    v.state = st; v.headline = head; v.stall = C.stall || 0;
    return v;
  }
  function verdictLine(S) { const v = outlook(S); if (!v) return ''; return v.headline + (v.lines[0] ? ' ' + v.lines[0] : ''); }
  /* the director: when money piles up, concrete things to spend it on, best first. Each has a kind the page can act on. */
  function director(S) {
    const C = S.colony, out = []; if (!C || C.lost) return { idle: false, funds: 0, items: out };   // playtest r3: a lost colony returned a bare array and the Planet panel threw (renderGoal .map of undefined)
    const G = goalOf(S), f = C.bank.funds, alive = C.settlements.filter((w) => !w.lost);
    const monthly = alive.reduce((a, w) => a + (w.expense || 0), 0), idle = f >= Math.max(6000, monthly * 36);
    // 1. found: the land goal is the long pole
    if (C.colonised < G.colonised) {
      const site = bestSite(S);
      if (site) { const r = canFound(S, site.cell); out.push({ id: 'found', kind: 'found', cell: site.cell, ok: r.ok, cost: foundCost(S), text: r.ok ? `Found a settlement: the best free site adds about ${(site.gain * 100).toFixed(1)}% of the land when it has grown. Costs ${fmtN(foundCost(S))} cr, ${FOUND.ip} Industry and ${fmtN(FOUND.people)} settlers.` : `The best free site adds about ${(site.gain * 100).toFixed(1)}% of the land, but you cannot land there yet: ${r.why}`, pri: r.ok ? 10 : 4 }); }
      else out.push({ id: 'nosite', kind: 'info', ok: false, text: 'No free site is left at the settlement spacing. More land needs open air (bigger reach) or a landing closer than 14 degrees: it is not allowed.', pri: 3 });
    }
    // 2. great works that can be bought now
    for (const id of Object.keys(WORKS)) { const r = canWork(S, id); if (r.ok && f >= r.cost * 1.2) out.push({ id: 'work' + id, kind: 'work', work: id, ok: true, cost: r.cost, text: `${WORKS[id].name}, stage ${worksOf(S)[id] + 1}: ${fmtN(r.cost)} cr. ${WORKS[id].text}`, pri: 6 }); }
    // 3. towns: the ones that are full, jobless or short of services (open it and build)
    for (const W of alive) {
      if (W.pop < 1500) continue;
      if (W.beds > 0 && W.pop > W.beds * 0.93) out.push({ id: 'beds' + W.name, kind: 'town', town: W.name, ok: true, text: `${W.name}: beds are ${Math.round(W.pop / W.beds * 100)}% full. Open it and press "Plan this town" (Plans panel): one click lays out the next quarters and a dome.`, pri: 7 });
      else if (W.stats.unemployment > 0.18) out.push({ id: 'jobs' + W.name, kind: 'town', town: W.name, ok: true, text: `${W.name}: ${Math.round(W.stats.unemployment * 100)}% have no job. ` + (Sx.jobsWait && Sx.jobsWait(W) >= 8 ? 'Industry, shops or labs are zoned and waiting for builders.' : 'Zone industry, shops or labs.'), pri: 5 });
      else if (W.pop > 7000 && W.stats.health < 0.3) out.push({ id: 'clinic' + W.name, kind: 'town', town: W.name, ok: true, text: `${W.name}: most homes are far from a clinic. Build one.`, pri: 4 });
      if (W.pop > 12000 && Sx.unrestLevel && Sx.unrestLevel(W) === 0 && W.stats.edu < 0.2) out.push({ id: 'school' + W.name, kind: 'town', town: W.name, ok: true, text: `${W.name}: no school in reach of most homes. Build one so blocks can grow tall.`, pri: 3 });
    }
    // 3a. round 12: a town whose beds are full and that cannot grow outward can grow up
    for (const W of alive) { if (W.pop < Sx.DENS.minPop || (W.dens || 0) >= Sx.DENS.max) continue; const full = W.beds > 0 && W.pop > W.beds * 0.93, short = W.foodRatio < 0.98; if (!(full || short)) continue; const c = Sx.densCost(W); out.push({ id: 'dens' + W.name, kind: 'town', town: W.name, ok: f >= c, cost: c, text: `${W.name}: ${full ? 'beds are full' : 'food is short'}. If there is no free ground left, open it and press "Raise the district" (Plans panel): stage ${(W.dens || 0) + 1}, ${fmtN(c)} cr, +${Math.round(Sx.DENS.per * 100)}% homes, jobs, farms, power and water on the same ground.`, pri: full ? 6.5 : 6 }); }
    // 3b. round 11: focus and trade, the sinks that make towns differ
    { const fo = alive.filter((w) => w.pop >= SPEC_MIN_POP && !w.spec).sort((a, b) => b.pop - a.pop)[0];
      if (fo) { const c = specCost(fo); out.push({ id: 'focus' + fo.name, kind: 'trade', ok: f >= c, cost: c, text: `Give ${fo.name} a focus (Settlements panel, Trade and focus): breadbasket, foundry, college, market or garden town. ${c.toLocaleString('en-US')} cr.`, pri: 5 }); }
      const big = alive.filter((w) => w.pop >= ROUTE.minPop);
      if (big.length >= 2 && !(C.routes || []).length) { out.push({ id: 'route0', kind: 'trade', ok: f >= ROUTE.base, cost: ROUTE.base, text: `Link two towns by a trade route (Trade and focus): they share food and earn credits every month. From ${ROUTE.base.toLocaleString('en-US')} cr.`, pri: 5 }); } }
    // 4. nothing sensible left to buy: say so
    out.sort((a, b) => b.pri - a.pri);
    return { idle, funds: f, items: out.slice(0, 5) };
  }
  const first = (S) => S.colony && S.colony.settlements[0];

  const API = { nowFull, INFL, WORKS_UP, worksUpkeep, reserveOf, unlockOf, UNLOCK_BIG, foundCost, foundWarn, foundNag, foundReady, canDens, buyDens, worksScale, queueOf, queueQuote, buyQueue, SPEC_MIN_POP, specCost, canSpec, setSpec, ROUTE, routesOf, routeCost, routeIncome, canRoute, addRoute, tradeStep, milestones, GOALS, goalOf, progress, outlook, verdictLine, director, potential, bestSite, STALL_YEARS, WORKS, workCost, canWork, buildWork, applyWorks, worksOf, ladder, GOAL, FOUND, START_POP, init, step, begin, month, end, refresh, rank, now, capCells, lightAt, VEC, siteInfo, envAt, fromManifest, canFound, found, addSettlement, first, angle, KNOW_PER_SURVEY, NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Colony = API;
})(typeof window !== 'undefined' ? window : globalThis);
