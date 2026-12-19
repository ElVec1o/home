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
  const GOAL = { colonised: 0.30, pop: 400000, morale: 50, years: 20 };   // TUNING (unchanged from the planet-only game)
  const FOUND = { ip: 400, funds: 500, people: 2500, donorMin: 8500, apart: 14 };   // TUNING: a landing shipment; apart = minimum degrees between settlements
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
    C.nextName++; W.effic.reactor = C.effic.reactor || 1; W.effic.vault = C.effic.vault || 1;      // Sx.create copies effic: carry the works over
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
    if (C.bank.funds < FOUND.funds) return { ok: false, why: `Needs ${FOUND.funds} cr in the treasury.` };
    return { ok: true, why: '', info, donor };
  }
  function donorOf(S) { let best = null; for (const W of S.colony.settlements) if (W.pop >= FOUND.donorMin && (!best || W.pop > best.pop)) best = W; return best; }
  function found(S, c, name) {
    const r = canFound(S, c); if (!r.ok) return r;
    S.ip -= FOUND.ip; S.colony.bank.funds -= FOUND.funds; r.donor.pop -= FOUND.people;
    const W = addSettlement(S, c, name, FOUND.people, false);
    refresh(S);
    S.log.push({ year: S.year, msg: `Landing craft down at ${W.name}. ${FOUND.people.toLocaleString('en-US')} settlers from ${r.donor.name}.`, kind: 'good' });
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
    const g = C.colonised >= GOAL.colonised && C.pop >= GOAL.pop && C.foodRatio >= 0.98 && C.powerRatio >= 0.98 && C.morale >= GOAL.morale;
    if (g) C.goalYears++; else C.goalYears = Math.max(0, C.goalYears - 1);
    if (!S.won && C.goalYears >= GOAL.years) { S.won = true; S.log.push({ year: S.year, msg: 'LANDFALL COMPLETE. The settlements hold across the world.', kind: 'good' }); }
    S.goalYears = C.goalYears;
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
    if (C.colonised >= 0.15 && C.pop >= 80000) return 'World';
    if (C.colonised >= 0.05 && C.pop >= 30000) return 'Settlement';
    return 'Foothold';
  }
  /* the next rung of the ladder, as numbers the player can chase (the long middle needs a visible next step) */
  const RUNGS = [['Settlement', 30000, 0.05], ['World', 80000, 0.15], ['Home', GOAL.pop, GOAL.colonised]];
  /* ---------- great works: the late-game sink for credits. Each has levels; the next level costs more (TUNING) ---------- */
  const WORKS = {                                                    // TUNING: base cost in credits, growth per level, levels, effect per level
    reactor: { name: 'Second-generation reactors', base: 14000, g: 2.3, max: 3, per: 0.25, text: 'Every fission reactor in every settlement gives 25% more power per level.' },
    vault:   { name: 'Seed vault', base: 11000, g: 2.1, max: 3, per: 0.12, text: 'Hardier seed stock: every farm in every settlement gives 12% more food per level.' },
    mirror:  { name: 'Orbital mirror array', base: 22000, g: 2.5, max: 3, per: 0.035, text: 'Mirrors in orbit add 3.5% to the light the whole world takes in, per level. The planet warms (Planet view, Heat map).' },
    heat:    { name: 'Heat-pump grid', base: 30000, g: 2.5, max: 3, per: 22, text: 'Pumps carry heat from the day side to the terminator ring, 22 W/m2 per level, where most people live.' },
  };
  const worksOf = (S) => S.works || (S.works = { reactor: 0, vault: 0, mirror: 0, heat: 0 });
  function workCost(S, id) { const w = WORKS[id], n = worksOf(S)[id], K = S.colony; return Math.round(w.base * Math.pow(w.g, n) * (1 + 0.04 * ((K ? K.settlements.length : 1) - 1)) / 100) * 100; }   // dearer with every level and a little with every settlement
  function canWork(S, id) {
    const K = S.colony, w = WORKS[id]; if (!K || K.lost || !w) return { ok: false, why: 'No colony.' };
    const n = worksOf(S)[id]; if (n >= w.max) return { ok: false, why: 'Finished.' };
    const c = workCost(S, id); if (K.bank.funds < c) return { ok: false, why: `Needs ${c.toLocaleString('en-US')} cr in the treasury.` };
    return { ok: true, why: '', cost: c };
  }
  function applyWorks(S) {                                           // the settlement rules read these two numbers; the climate reads S.works itself
    const K = S.colony, wk = worksOf(S); if (!K) return;
    K.effic.reactor = 1 + WORKS.reactor.per * wk.reactor; K.effic.vault = 1 + WORKS.vault.per * wk.vault;
    for (const W of K.settlements) { W.effic.reactor = K.effic.reactor; W.effic.vault = K.effic.vault; W.dirty = true; }
  }
  function buildWork(S, id) {
    const r = canWork(S, id); if (!r.ok) return r;
    S.colony.bank.funds -= r.cost; worksOf(S)[id]++; applyWorks(S);
    S.log.push({ year: S.year, msg: `${WORKS[id].name}, stage ${worksOf(S)[id]} of ${WORKS[id].max}, finished for ${r.cost.toLocaleString('en-US')} cr.`, kind: 'good' });
    return { ok: true, cost: r.cost };
  }
  function ladder(S) {
    const C = S.colony, f = (n) => Math.round(n).toLocaleString('en-US');
    const r = RUNGS.find((q) => C.pop < q[1] || C.colonised < q[2]); if (!r) return 'Keep the goal clock running: ' + GOAL.years + ' years.';
    const miss = []; if (C.pop < r[1]) miss.push(`${f(C.pop)} of ${f(r[1])} people`); if (C.colonised < r[2]) miss.push(`${Math.round(C.colonised * 100)}% of ${Math.round(r[2] * 100)}% of the land`);
    return (r[0] === 'Home' ? 'The goal, then ' + GOAL.years + ' years of holding it' : 'Next rank, ' + r[0]) + ': ' + miss.join(', ') + '.';
  }
  function now(S) {
    const C = S.colony; if (!C) return '';
    if (C.lost) return 'The colony is lost.';
    if (S.diag.Tterm < 268 && S.pCO2 < 0.05) return 'The terminator is freezing as CO2 thins. Run greenhouse-gas factories.';
    if (S.diag.ptot < 0.3 && S.diag.shield < 0.5) return 'The air is leaking away. Build the magnetic shield.';
    if (C.foodRatio < 0.98) {
      const w = C.settlements.filter((q) => !q.lost && q.pop > 1500 && q.foodRatio < 0.98).sort((x, y) => x.foodRatio - y.foodRatio)[0];
      if (w && w.ration > 0) return `${w.name} lives on its landing ration (about ${Math.max(1, Math.round(w.ration / Math.max(1, w.pop)))} months left): zone farms there now.`;
      return 'Food is short in ' + (w ? w.name : 'a settlement') + ': zone farms there.';
    }
    if (C.powerRatio < 0.98) return 'Power is short in a settlement: add a reactor or solar field.';
    const wk = Object.keys(WORKS).filter((id) => canWork(S, id).ok).sort((x, y) => workCost(S, y) - workCost(S, x))[0];
    if (wk && C.bank.funds > 12000) return `${Math.round(C.bank.funds).toLocaleString('en-US')} cr are idle. Great works (panel below, Planet view): ${WORKS[wk].name}, stage ${worksOf(S)[wk] + 1}, ${workCost(S, wk).toLocaleString('en-US')} cr. ` + ladder(S);
    const nx = ladder(S);
    if (C.colonised < GOAL.colonised) return 'Spread out: found settlements in new regions (Planet view). ' + nx;
    if (C.pop < GOAL.pop) return 'Grow: zone more housing, jobs and services. ' + nx;
    return 'Hold steady until the goal clock finishes.';
  }
  const first = (S) => S.colony && S.colony.settlements[0];

  const API = { WORKS, workCost, canWork, buildWork, applyWorks, worksOf, ladder, GOAL, FOUND, START_POP, init, step, begin, month, end, refresh, rank, now, capCells, lightAt, VEC, siteInfo, envAt, fromManifest, canFound, found, addSettlement, first, angle, KNOW_PER_SURVEY, NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Colony = API;
})(typeof window !== 'undefined' ? window : globalThis);
