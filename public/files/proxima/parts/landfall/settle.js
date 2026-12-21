/*
 * PROXIMA III: Landfall, SETTLEMENT rules (no DOM, no pictures, no story text beyond advisor lines).
 *
 * One settlement is a 96 x 96 tile patch (1 tile = 6 m, MODEL) with roads, power lines, pipes, zones that fill with
 * buildings by land value and services, service buildings, utilities, domes, a population, a budget, and events.
 * One tick = one colony month. Twelve ticks = one planet year (colony.js drives that).
 * Every constant is labelled MODEL (a physical or logical assumption), TUNING (balance only) or SOURCE.
 * Random numbers come from W.rs (resumable). The picture only reads W.
 */
(function (root) {
  'use strict';

  const N = 96, NT = N * N;                 // MODEL: playable tiles
  const G = 192, OFF = 48;                  // MODEL: tiles drawn (the playable patch sits in the middle of a wider landscape)
  const NC = 48, NCT = NC * NC;             // MODEL: coarse grid (2 x 2 tiles) for land value, pollution, unrest, coverage

  const ZONE = { housing: 1, farm: 2, industry: 3, research: 4, commerce: 5 };
  const ZONE_NAMES = ['', 'Housing', 'Farms', 'Industry', 'Research', 'Commerce'];

  // TUNING: per level (1..3) stats of a developed zone tile
  const ZS = {
    1: { beds: [40, 110, 240], jobs: [0, 0, 0], pw: [0.1, 0.3, 0.7], water: [0.4, 1.1, 2.4], tall: [1.0, 1.9, 3.8] },
    2: { food: [150, 400, 900], jobs: [14, 40, 90], pw: [0.3, 0.7, 1.4], water: [0.8, 1.8, 3.5], tall: [0.9, 1.3, 1.9] },
    3: { ind: [0.10, 0.32, 0.8], jobs: [30, 80, 180], pw: [0.6, 1.3, 2.6], water: [0.3, 0.8, 1.8], poll: [1.0, 2.2, 4.0], tall: [1.0, 1.6, 2.4] },
    4: { know: [0.05, 0.16, 0.4], jobs: [25, 65, 140], pw: [0.5, 1.1, 2.2], water: [0.2, 0.5, 1.0], tall: [1.1, 2.0, 3.2] },
    5: { shop: [300, 800, 1800], jobs: [28, 75, 160], pw: [0.25, 0.6, 1.3], water: [0.15, 0.4, 0.9], tall: [0.9, 1.5, 2.3], tax: [0.25, 0.7, 1.6] },
  };

  // TUNING: placed structures. size w x h, cost (cr), upkeep (cr per month), power (+ supplies, - demands, MW), jobs, effects
  const STRUCT = {
    reactor: { name: 'Fission reactor', w: 3, h: 3, cost: 600, upkeep: 4, power: 45, jobs: 30, poll: 0.5, group: 'utility', blurb: 'Compact fission. 45 MW at any hour. Needs maintenance money or it trips.' },
    solar:   { name: 'Solar field', w: 3, h: 3, cost: 160, upkeep: 0.6, power: 7, jobs: 4, solar: true, group: 'utility', blurb: 'Up to 7 MW from red light. Less on the night side; a dust storm cuts it.' },
    water:   { name: 'Water plant', w: 2, h: 2, cost: 260, upkeep: 2, power: -6, jobs: 14, waterOut: 220, group: 'utility', blurb: 'Melts and cleans ice. 220 units. Best beside a lake or ice, or it runs at 30%.' },
    oxygen:  { name: 'Oxygen plant', w: 2, h: 2, cost: 320, upkeep: 2.5, power: -8, jobs: 14, airOut: 300, group: 'utility', blurb: 'Splits water into breathing air for domes. Not needed where the air is open.' },
    dome:    { name: 'Pressure dome', w: 0, h: 0, r: 8, cost: 900, upkeep: 6, power: -10, jobs: 6, group: 'utility', blurb: 'A pressurised bubble of radius 8. Housing, shops and labs can stand inside it on any world.' },
    clinic:  { name: 'Clinic', w: 2, h: 2, cost: 130, upkeep: 2, power: -2, jobs: 22, cover: 'health', radius: 15, group: 'service', blurb: 'Health cover within 15 tiles. Stops disease from spreading.' },
    school:  { name: 'School', w: 2, h: 2, cost: 150, upkeep: 2, power: -2, jobs: 26, cover: 'edu', radius: 15, group: 'service', blurb: 'Education cover within 15 tiles. Dense towers and labs need it.' },
    rescue:  { name: 'Rescue station', w: 2, h: 2, cost: 140, upkeep: 2.2, power: -2, jobs: 24, cover: 'safe', radius: 18, group: 'service', blurb: 'Fire, rescue and order within 18 tiles. Cuts losses in every disaster.' },
    shelter: { name: 'Radiation shelter', w: 2, h: 2, cost: 110, upkeep: 0.8, power: -1, jobs: 4, shelter: 4000, group: 'service', blurb: 'Buried vault. Holds 4,000 people through a flare.' },
    lander:  { name: 'Landing craft', w: 3, h: 3, cost: 0, upkeep: 0, power: -2, jobs: 40, group: 'special', fixed: true },
    camp:    { name: 'Landing camp', w: 4, h: 4, cost: 0, upkeep: 0, power: -3, jobs: 0, group: 'special', fixed: true, beds: 12000 },
  };
  const COST = { road: 3, power: 1, pipe: 1, zone: 1 };           // TUNING: per tile
  const REFUND = 0.3;                                              // TUNING
  const WORKER_SHARE = 0.45;                                       // MODEL
  const RATION_MONTHS = 8;                                         // TUNING: a landing shipment carries this many months of food for its settlers (person-months in W.ration); see colony.js outpost()
  const FOOD_PER = 1;                                              // MODEL: one person-ration per person per month
  const AGE = { free: 120, rate: 0.4, years: 200 };                // TUNING (round 15): buildings under 120 years old cost the normal upkeep (a young colony runs on a razor edge: a +3% on upkeep put two of three bot seeds into a poverty trap); after that it rises, up to +40% at a mean age of 320 years
  const DENS_UP = 0.06;                                            // TUNING: each raised-district stage adds 6% to the town's upkeep
  const CIVIC = { free: 12000, per: 0.0025 };                      // TUNING: cr a month for every resident above 12,000 in one town (big towns cost more per head)
  const TAX = 0.016;                                               // TUNING: cr per resident per month at tax 100%
  /* ---- UNREST (round 7: it never exceeded 38% and never did anything; tax had no effect on happiness at all) ----
     Every constant below is TUNING unless a line says MODEL. Pain is in points of happiness (1.0 = 100 points). */
  const UNREST = {
    taxNeutral: 1.0, taxLow: 0.9, taxPain: 0.36, taxCut: 0.10,     // TUNING: tax above 100% costs 0.36 happiness per 100 points; below 90% gives back 0.10 per 100 points; between 90% and 100% nothing (the default and the bots' usual rate)
    fundPain: 0.25,                                                // TUNING: clinics, schools and rescue/police funded under 100% cost 0.25 happiness per 100 points missing
    curfewPain: 0.04, resentPain: 0.05, riotPain: 0.04,            // TUNING: a curfew, the aftermath of arrests (18 months) and of a riot (6 months)
    tension: { hap: 1.5, crime: 0.8, base: 0.40 },                 // MODEL: tension = 1.5 (1 - happy) + 0.8 crime - 0.40
    curfewCalm: 0.12, arrestCalm: 0.25,                            // TUNING: how much a curfew / fresh arrests take off the tension
    restless: 0.30, strike: 0.48, riot: 0.66,                      // TUNING: unrest levels: restless (warning), strikes (output down), riots (buildings burn)
    strikeMax: 0.55,                                               // TUNING: the largest share of industry, labs and shops that stays at home (at unrest 0.88)
    curfewShops: 0.8,                                              // TUNING: shop income under a curfew
    arrestCost: 120, arrestPerPop: 0.015, arrestCool: 12, arrestMonths: 6, resentMonths: 18, riotMonths: 6,
  };
  const BIRTH_YEAR = 0.012, BIRTH_BONUS = 0.018;                   // TUNING: yearly birth rate = BIRTH_YEAR + BIRTH_BONUS * happiness
  const ADVISORS = [
    { id: 'eng', name: 'Ilse Brandt', role: 'Engineer', look: 'f05' },
    { id: 'doc', name: 'Dr Kofi Mensah', role: 'Health', look: 'm03' },
    { id: 'sec', name: 'Mara Quispe', role: 'Rescue', look: 'f07' },
    { id: 'plan', name: 'Tomas Reyes', role: 'Planner', look: 'm07' },
  ];

  /* ROUND 11: a town can take a FOCUS (a sink for credits and a reason to make towns differ). All TUNING; no focus, no trade and no research tier means every multiplier is 1, so the bots' bands do not move. */
  const SPEC = {
    farm:     { name: 'Breadbasket', text: 'Farms give 20% more food.', food: 1.2 },
    industry: { name: 'Foundry town', text: 'Industry gives 20% more.', ind: 1.2 },
    science:  { name: 'College town', text: 'Labs give 25% more knowledge.', know: 1.25 },
    trade:    { name: 'Market town', text: 'Shops pay 25% more tax.', tax: 1.25 },
    home:     { name: 'Garden town', text: '12% more beds per home and 15% more births.', beds: 1.12, birth: 1.15 },
  };
  const specOf = (W) => (W.spec && SPEC[W.spec]) || null;
  /* ROUND 12 (TUNING): REDEVELOPMENT, the way out for a town with no free ground. Each stage raises the district: homes, jobs, farms, industry, labs and shops of the town give 12% more, and its power and water plants run 12% harder (towers, terraces, hydroponic decks).
     The price scales with the size of the town (so late money has a use that grows with the colony), each stage dearer than the last. With no stage every factor is 1: old saves and the bots' bands are untouched. */
  const DENS = { max: 6, per: 0.12, base: 4000, perBed: 1.2, g: 1.5, minPop: 4000 };
  const densOf = (W) => 1 + DENS.per * (W.dens || 0);
  const densCost = (W) => Math.round((DENS.base + DENS.perBed * Math.max(W.beds || 0, W.pop || 0)) * Math.pow(DENS.g, W.dens || 0) / 100) * 100;
  const REACH_POP = 30000;       // TUNING: a settlement of this many people claims its full reach on the globe (was 650 housing buildings; people now, so a few tall blocks reach as far as many huts)
  /* ---------- small tools ---------- */
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ix = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rnd(W) { const a = (W.rs = (W.rs + 0x6D2B79F5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function hash2(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct) { let a = 0, amp = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { a += amp * vnoise(x * f, y * f, s + o * 31); n += amp; amp *= 0.5; f *= 2.03; } return a / n; }
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- terrain ---------- */
  // site: { flat 0..1, water 0..1, ice 0..1, ore 0..1 }  (read from the planet by colony.js)
  function genTerrain(W) {
    const s = W.seed & 0xffff, site = W.site, V = G + 1;
    const H = W.H = new Float32Array(V * V);
    const flat = clamp(site.flat, 0, 1);
    const lakeAng = hash2(s, 5, 9) * 6.283, lakeD = 27 + hash2(s, 6, 9) * 8, lakeR = 12 + 10 * site.water;
    const lx = 48 + Math.cos(lakeAng) * lakeD, ly = 48 + Math.sin(lakeAng) * lakeD;
    const iceAng = lakeAng + 2.2 + hash2(s, 7, 9) * 1.5;
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const x = i - OFF, y = j - OFF;                                   // playable coordinates (0..96)
      const d = Math.hypot(x - 48, y - 48);
      let h = (fbm(x * 0.022, y * 0.022, s, 5) - 0.45) * (30 - 16 * flat);                 // rolling relief
      const ridge = 1 - Math.abs(fbm(x * 0.045 + 9, y * 0.045 - 4, s + 70, 4) * 2 - 1);
      h += ridge * ridge * (9 - 6 * flat);                                                 // rock ridges
      const basin = 1 - smooth(20, 56, d);                                                 // a buildable basin around the landing
      h = h * (0.12 + 0.88 * smooth(14, 62, d)) + 1.6 + basin * 0.2;
      h += smooth(46, 120, d) * (14 + 16 * fbm(x * 0.03, y * 0.03, s + 5, 4));              // mountains frame the horizon
      if (site.water > 0.22) { const dl = Math.hypot(x - lx, y - ly); h -= (1 - smooth(lakeR * 0.45, lakeR, dl)) * (5.5 * smooth(0.22, 0.6, site.water)); }
      if (site.ice > 0.4) { const a = Math.atan2(y - 48, x - 48), da = Math.abs(((a - iceAng + 9.4247) % 6.2832) - 3.1416); h += (1 - smooth(0.2, 1.1, da)) * smooth(34, 70, d) * 6 * site.ice; }
      H[j * V + i] = h;
    }
    // landing pad: levelled ground around the middle, blended out
    let sum = 0; for (let j = 40; j <= 56; j++) for (let i = 40; i <= 56; i++) sum += H[(j + OFF) * V + i + OFF];
    const pad = Math.max(sum / 289, 1.2);
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const d = Math.hypot(i - OFF - 48, j - OFF - 48), k = 1 - smooth(11, 24, d); if (k > 0) H[j * V + i] = H[j * V + i] * (1 - k) + pad * k;
    }
    W.wl = 0;                                                                              // water level
    // ore deposits, away from the pad
    W.ore = [];
    const nOre = site.ore > 0.55 ? 3 : site.ore > 0.3 ? 2 : 1;
    for (let k = 0; k < nOre; k++) { const a = hash2(s, k, 31) * 6.283, r = 22 + hash2(s, k, 32) * 18; W.ore.push({ x: Math.round(48 + Math.cos(a) * r), y: Math.round(48 + Math.sin(a) * r), r: 5 + 3 * site.ore }); }
    // per tile terrain facts
    W.slope = new Float32Array(NT); W.ground = new Float32Array(NT); W.wet = new Uint8Array(NT); W.shore = new Float32Array(NT);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = H[(y + OFF) * V + x + OFF], b = H[(y + OFF) * V + x + 1 + OFF], c = H[(y + 1 + OFF) * V + x + OFF], e = H[(y + 1 + OFF) * V + x + 1 + OFF];
      const t = ix(x, y); W.slope[t] = Math.max(a, b, c, e) - Math.min(a, b, c, e); W.ground[t] = Math.min(a, b, c, e);
      W.wet[t] = (Math.min(a, b, c, e) < W.wl + 0.12) ? 1 : 0;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {      // nearness of water or ice (a view and a source)
      let best = 99; if (W.wet[ix(x, y)]) { W.shore[ix(x, y)] = 1; continue; }
      for (let dy = -7; dy <= 7 && best > 1; dy++) for (let dx = -7; dx <= 7; dx++) { const xx = x + dx, yy = y + dy; if (inb(xx, yy) && W.wet[ix(xx, yy)]) { const d = Math.hypot(dx, dy); if (d < best) best = d; } }
      W.shore[ix(x, y)] = best > 7.5 ? 0 : 1 - best / 8;
    }
  }
  const hAtV = (W, i, j) => W.H[(j + OFF) * (G + 1) + i + OFF];
  function hAt(W, x, y) {                                          // bilinear height at fractional playable coords (tile corners are integers)
    const V = G + 1; x += OFF; y += OFF; const i = clamp(Math.floor(x), 0, G - 1), j = clamp(Math.floor(y), 0, G - 1), u = clamp(x - i, 0, 1), v = clamp(y - j, 0, 1);
    const H = W.H, a = H[j * V + i], b = H[j * V + i + 1], c = H[(j + 1) * V + i], d = H[(j + 1) * V + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const buildable = (W, x, y) => inb(x, y) && !W.wet[ix(x, y)] && W.slope[ix(x, y)] < 1.1;

  /* ---------- creation ---------- */
  function create(o) {
    o = o || {};
    const W = {
      v: 1, seed: (o.seed >>> 0) || 1, name: o.name || 'First Landing', cell: o.cell == null ? -1 : o.cell, rs: ((o.seed || 1) * 2654435761) | 0,
      site: Object.assign({ flat: 0.6, water: 0.5, ice: 0.3, ore: 0.4 }, o.site || {}),
      env: Object.assign({ T: 285, open: false, dome: true, ptot: 0.3, o2: 0, rad: 0.5, bio: 0, snow: 0, wet: 0.5, light: 0.5, sunElev: 8, sunSwing: 11, pressure: 0.3, flare: 0 }, o.env || {}),
      month: 0, clockHour: 8, bank: o.bank || { funds: 1500 },
      road: new Uint8Array(NT), pow: new Uint8Array(NT), pipe: new Uint8Array(NT), zone: new Uint8Array(NT),
      zb: new Uint8Array(NT), zl: new Uint8Array(NT), zv: new Uint8Array(NT), za: new Uint8Array(NT), zbad: new Uint8Array(NT),
      stc: new Int16Array(NT), st: [], dome: new Uint8Array(NT), domes: [],
      svc: new Uint8Array(NT), pwr: new Uint8Array(NT), wtr: new Uint8Array(NT), air: new Uint8Array(NT),
      cov: { health: new Float32Array(NCT), edu: new Float32Array(NCT), safe: new Float32Array(NCT), poll: new Float32Array(NCT), lv: new Float32Array(NCT), crime: new Float32Array(NCT), happy: new Float32Array(NCT) },
      pop: o.pop == null ? 10000 : o.pop, popPeak: 0, happy: 0.7, tax: 0.9, fund: { health: 1, edu: 1, safe: 1 },
      unrest: 0.1, tension: 0.1, strike: 0, strikeOn: false, riotCool: 0, riotMonths: 0, calm: 0, resent: 0, arrestCool: 0, curfew: false, riots: 0, lastRiot: null,
      food: 0, foodRatio: 1, fed: 1, ration: 0, beds: 0, jobs: 0, workers: 0, staffed: 1, power: { sup: 0, dem: 0, ratio: 1 }, waterN: { sup: 0, dem: 0, ratio: 1 }, airN: { sup: 0, dem: 0, ratio: 1 },
      ind: 0, know: 0, indTotal: 0, knowTotal: 0, commerce: 0, shopCap: 0, tiles: [0, 0, 0, 0, 0, 0], built: [0, 0, 0, 0, 0, 0],
      demand: [0, 0, 0, 0, 0, 0], income: 0, expense: 0, taxIn: 0, upkeepOut: 0, lastNet: 0,
      alert: null, events: [], log: [], nextId: 1, dirty: true, dirtyZ: true, dirtyC: true, sinceCov: 99, quake: null, storm: 0, disease: 0, flareWarn: 0, flareMag: 0,
      shelterCap: 0, reach: 3, openShare: 0, deaths: 0, born: 0, lost: false,
      stats: { edu: 0, health: 0, safe: 0, poll: 0, lv: 0, crime: 0, unemployment: 0, homeless: 0 },
      effic: Object.assign({ farm: 1, ind: 1, know: 1, domeCost: 1, power: 1, birth: 1, trust: 0 }, o.effic || {}), tick: 0,
    };
    genTerrain(W);
    W.zl_list = [[], [], [], [], [], []];
    return W;
  }
  function logW(W, msg, kind, at) { W.log.push({ month: W.month, msg, kind: kind || 'info', at: at || null }); if (W.log.length > 120) W.log.shift(); W.events.push({ msg, kind: kind || 'info', at: at || null, month: W.month }); }

  /* ---------- costs and the bank ---------- */
  const funds = (W) => W.bank.funds;
  function pay(W, c, free) { if (free) return true; if (W.bank.funds < c) return false; W.bank.funds -= c; return true; }
  /* ROUND 15 (TUNING): building in a big town costs more (land, labour, lifts): x(1 + (people - 15,000) / 20,000) above 15,000 people in the town. 1.0x for a young town, 2.25x at 40,000, 3.25x at 60,000. A quarter that cost 5,500 cr in a town of 6,000 people cost 5,500 cr in a town of 60,000 too, and a played colony sat on 250,000 cr at year 226 with every plan at 2% of the treasury. */
  const SIZE = { free: 15000, per: 20000 };
  const sizeX = (W) => 1 + Math.max(0, (W.pop || 0) - SIZE.free) / SIZE.per;
  const structCost = (W, type) => Math.ceil(STRUCT[type].cost * (type === 'dome' ? (W.effic.domeCost || 1) : 1) * sizeX(W));

  /* ---------- placing: lines, roads, zones ---------- */
  function occupied(W, t) { return W.stc[t] !== 0 || W.zb[t] !== 0; }
  function canLine(W, kind, x, y) {
    if (!inb(x, y)) return { ok: false, why: 'Off the map.' };
    const t = ix(x, y);
    if (W.wet[t]) return { ok: false, why: 'Water or ice.' };
    if (W.slope[t] >= 1.1 && kind === 'road') return { ok: false, why: 'Too steep for a road.' };
    if (W.stc[t] !== 0 && W.st[W.stc[t] - 1].type !== 'dome') return { ok: false, why: 'A building stands here.' };
    if (W.zb[t] !== 0) return { ok: false, why: 'A building stands here. Bulldoze it first.' };
    if (W[kind][t]) return { ok: false, why: 'Already there.' };
    return { ok: true, why: '' };
  }
  function setLine(W, kind, x, y, free) {
    const c = canLine(W, kind, x, y); if (!c.ok) return c;
    const cost = COST[kind === 'pow' ? 'power' : kind];
    if (!pay(W, cost, free)) return { ok: false, why: 'Needs ' + cost + ' cr.' };
    const t = ix(x, y); W[kind][t] = 1; if (kind === 'road' && W.zone[t] && !W.zb[t]) W.zone[t] = 0;
    W.dirty = true; W.dirtyZ = true; return { ok: true, why: '', cost };
  }
  // an axis-straight run (dominant axis) from a to b; returns the tiles the run covers
  function runTiles(x0, y0, x1, y1) {
    const out = [], dx = x1 - x0, dy = y1 - y0;
    if (Math.abs(dx) >= Math.abs(dy)) { const s = dx < 0 ? -1 : 1; for (let x = x0; x !== x1 + s; x += s) out.push([x, y0]); }
    else { const s = dy < 0 ? -1 : 1; for (let y = y0; y !== y1 + s; y += s) out.push([x0, y]); }
    return out;
  }
  function pathTiles(pts) {                                         // freehand: join consecutive points with 4-connected steps
    const out = []; let px = pts[0][0], py = pts[0][1]; out.push([px, py]);
    for (let k = 1; k < pts.length; k++) { let [x, y] = pts[k]; while (px !== x || py !== y) { if (Math.abs(x - px) >= Math.abs(y - py)) px += Math.sign(x - px); else py += Math.sign(y - py); out.push([px, py]); } }
    return out;
  }
  function lineQuote(W, kind, tiles) { let n = 0, c = 0; for (const [x, y] of tiles) if (canLine(W, kind, x, y).ok) { n++; c += COST[kind === 'pow' ? 'power' : kind]; } return { n, cost: c }; }
  function lineBuild(W, kind, tiles, free) {
    let n = 0, why = '';
    for (const [x, y] of tiles) { const r = setLine(W, kind, x, y, free); if (r.ok) n++; else if (r.why && r.why !== 'Already there.') why = r.why; if (r.why && r.why.startsWith('Needs')) break; }
    return { n, why };
  }
  function canZone(W, x, y) {
    if (!inb(x, y)) return false; const t = ix(x, y);
    return !W.wet[t] && W.slope[t] < 1.1 && !W.road[t] && W.stc[t] === 0;
  }
  function zoneRect(W, z, x0, y0, x1, y1, free) {
    let n = 0;
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      if (!canZone(W, x, y)) continue; const t = ix(x, y);
      if (W.zone[t] === z) continue;
      if (W.zb[t]) { if (W.zone[t] !== z) continue; }
      if (!pay(W, COST.zone, free)) { W.dirtyZ = true; return { n, why: 'Needs ' + COST.zone + ' cr per tile.' }; }
      W.zone[t] = z; n++;
    }
    if (n) { W.dirty = true; W.dirtyZ = true; }
    return { n, why: n ? '' : 'Nothing to zone here (water, road, building or too steep).' };
  }
  function zoneQuote(W, z, x0, y0, x1, y1) { let n = 0; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (canZone(W, x, y) && W.zone[ix(x, y)] !== z && !W.zb[ix(x, y)]) n++; return { n, cost: n * COST.zone }; }

  /* ---------- structures ---------- */
  function footprint(type, x, y) { const B = STRUCT[type]; const out = []; for (let j = 0; j < B.h; j++) for (let i = 0; i < B.w; i++) out.push([x + i, y + j]); return out; }
  function canPlace(W, type, x, y, free) {
    const B = STRUCT[type]; if (!B) return { ok: false, why: 'Unknown.' };
    if (type === 'dome') {
      if (!inb(x, y)) return { ok: false, why: 'Off the map.' };
      for (const d of W.domes) if (!d.gone && Math.hypot(d.x - x, d.y - y) < d.r + B.r - 3) return { ok: false, why: 'Too close to another dome.' };
      if (!buildable(W, x, y)) return { ok: false, why: 'Unfit ground for the foundation ring.' };
      if (!free && funds(W) < structCost(W, type)) return { ok: false, why: 'Needs ' + structCost(W, type) + ' cr.' };
      return { ok: true, why: '' };
    }
    let rd = 0, ln = 0, pp = 0;
    for (const [fx, fy] of footprint(type, x, y)) {
      if (!inb(fx, fy)) return { ok: false, why: 'Off the map.' };
      if (!buildable(W, fx, fy)) return { ok: false, why: 'Water, ice or too steep.' };
      const t = ix(fx, fy);
      if (W.stc[t] !== 0 && W.st[W.stc[t] - 1].type !== 'dome') return { ok: false, why: 'Occupied.' };
      if (W.zb[t]) return { ok: false, why: 'A building stands there. Bulldoze it first.' };
      if (W.road[t]) rd++; if (W.pow[t]) ln++; if (W.pipe[t]) pp++;
    }
    // round 11 (playtest r4): a rescue station was placed on a road, a line and pipes and quietly cut them (a dome lost its air). A player's structure now REFUSES ground that carries roads, lines or pipes
    // (the landing party, 'free', still lays its structures over its own grid). The caller says which tiles to clear.
    if (!free && (rd || ln || pp)) return { ok: false, why: 'A ' + [rd ? rd + ' road' : '', ln ? ln + ' power line' : '', pp ? pp + ' pipe' : ''].filter(Boolean).join(', ') + ' tile' + (rd + ln + pp === 1 ? '' : 's') + ' would be cut. Clear them first (bulldozer) or build beside them.', lines: true };
    if (!free && funds(W) < structCost(W, type)) return { ok: false, why: 'Needs ' + structCost(W, type) + ' cr.' };
    return { ok: true, why: '' };
  }
  /* the same checks without the funds test (blueprints quote a whole batch against the funds once) */
  function canPlaceAt(W, type, x, y) { const f0 = W.bank.funds; W.bank.funds = 1e12; try { return canPlace(W, type, x, y, false); } finally { W.bank.funds = f0; } }
  function place(W, type, x, y, free) {
    const c = canPlace(W, type, x, y, free); if (!c.ok) return c;
    const B = STRUCT[type]; if (!pay(W, structCost(W, type), free)) return { ok: false, why: 'Needs ' + structCost(W, type) + ' cr.' };
    const s = { id: W.nextId++, type, x, y, w: B.w, h: B.h, hp: 1, off: 0, age: 0, on: 1, born: W.month, r: B.r || 0, run: 1, cx: x + B.w / 2, cy: y + B.h / 2 };
    if (type === 'dome') { s.cx = x; s.cy = y; s.r = B.r; s.gone = false; W.domes.push(s); }
    W.st.push(s); s.i = W.st.length - 1;
    if (type !== 'dome') for (const [fx, fy] of footprint(type, x, y)) { const t = ix(fx, fy); W.stc[t] = W.st.length; W.zone[t] = 0; W.road[t] = 0; W.pow[t] = 0; W.pipe[t] = 0; }
    W.dirty = true; W.dirtyZ = true; W.dirtyC = true; return { ok: true, why: '', s };
  }
  function removeStruct(W, s) {
    if (STRUCT[s.type].fixed) return false;
    if (s.type !== 'dome') for (const [fx, fy] of footprint(s.type, s.x, s.y)) W.stc[ix(fx, fy)] = 0;
    s.gone = true; s.dead = true;
    W.bank.funds += Math.floor(structCost(W, s.type) * REFUND);
    W.dirty = true; W.dirtyZ = true; W.dirtyC = true; return true;
  }
  function bulldoze(W, x, y) {
    if (!inb(x, y)) return false; const t = ix(x, y); let did = false;
    for (const d of W.domes) if (!d.gone && Math.abs(d.x - x) <= 1 && Math.abs(d.y - y) <= 1) { removeStruct(W, d); W.domes = W.domes.filter(q => !q.gone); rebuildDomeMask(W); return true; }
    if (W.stc[t]) { const s = W.st[W.stc[t] - 1]; if (s && removeStruct(W, s)) did = true; else if (s && STRUCT[s.type] && STRUCT[s.type].fixed) return false; }
    else if (W.zb[t]) { W.zb[t] = 0; W.zl[t] = 0; W.zone[t] = 0; did = true; }
    else if (W.road[t]) { W.road[t] = 0; did = true; }
    else if (W.pow[t]) { W.pow[t] = 0; did = true; }
    else if (W.pipe[t]) { W.pipe[t] = 0; did = true; }
    else if (W.zone[t]) { W.zone[t] = 0; did = true; }
    if (did) { W.dirty = true; W.dirtyZ = true; W.dirtyC = true; }
    return did;
  }
  function bulldozeRect(W, x0, y0, x1, y1) { let n = 0; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (bulldoze(W, x, y)) n++; return n; }
  function rebuildDomeMask(W) {
    W.dome.fill(0);
    W.domes = W.domes.filter(d => !d.gone); W.domes.forEach((d, k) => { d.k = k + 1; for (let y = Math.max(0, Math.floor(d.y - d.r)); y <= Math.min(N - 1, Math.ceil(d.y + d.r)); y++) for (let x = Math.max(0, Math.floor(d.x - d.r)); x <= Math.min(N - 1, Math.ceil(d.x + d.r)); x++) if (Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) <= d.r) W.dome[ix(x, y)] = k + 1; });
    // a building the glass would cut in two goes wholly to the dome that holds its centre, so the rim of the glass never runs through a structure
    if (W.domes.length) for (const s of W.st) { if (s.gone || s.type === 'dome') continue; const k = W.domes.findIndex(d => Math.hypot(s.cx - d.x, s.cy - d.y) <= d.r); if (k < 0) continue; for (const [fx, fy] of footprint(s.type, s.x, s.y)) { const t = ix(fx, fy); if (!W.dome[t]) W.dome[t] = k + 1; } }
  }

  /* ---------- networks: power, water and air ---------- */
  // Components by flood fill. Power flows through lines, structures and any developed tile touching them (8 neighbours).
  // Water and air flow only through pipe tiles; a consumer must touch a pipe (8 neighbours).
  function recompute(W) {
    rebuildDomeMask(W);
    const comp = new Int32Array(NT).fill(-1), q = new Int32Array(NT);
    // ---- power ----
    const cond = new Uint8Array(NT);
    { const pw = W.pow, sc = W.stc, zbb = W.zb; for (let t = 0; t < NT; t++) if (pw[t] || sc[t] || zbb[t]) cond[t] = 1; }
    let nc = 0; const psup = [], pdem = [], dsu = [];
    const dfind = (a) => { while (dsu[a] !== a) { dsu[a] = dsu[dsu[a]]; a = dsu[a]; } return a; };
    for (let t0 = 0; t0 < NT; t0++) {
      if (!cond[t0] || comp[t0] >= 0) continue;
      let h = 0, e = 0; q[e++] = t0; comp[t0] = nc; dsu[nc] = nc;
      while (h < e) {
        const t = q[h++], x = t % N, y = (t / N) | 0, R = W.stc[t] ? 2 : 1;      // a structure reaches a line two tiles away
        const lineA = W.pow[t] || W.stc[t], zbT = W.zb[t];
        const ya = y < R ? 0 : y - R, yb = y + R >= N ? N - 1 : y + R, xa = x < R ? 0 : x - R, xb = x + R >= N ? N - 1 : x + R;
        for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) {
          const u = yy * N + xx; if (u === t || !cond[u]) continue;
          const dx = xx - x, dy = yy - y;
          if (R === 2 && (dx === 2 || dx === -2 || dy === 2 || dy === -2) && !W.pow[u]) continue;
          // developed tiles conduct only to orthogonal neighbours of other developed tiles, or to a line / structure at any of 8
          if (dx && dy) { const lineB = W.pow[u] || W.stc[u]; if (!(lineA && lineB) && !(lineA && W.zb[u]) && !(lineB && zbT)) continue; }
          if (comp[u] >= 0) { if (comp[u] !== nc) { const a = dfind(comp[u]), b = dfind(nc); if (a !== b) dsu[a] = b; } continue; }
          comp[u] = nc; q[e++] = u;
        }
      }
      psup.push(0); pdem.push(0); dsu.push(nc); nc++;
    }
    for (let t = 0; t < NT; t++) if (comp[t] >= 0) comp[t] = dfind(comp[t]);
    const sun = solarFactor(W);
    const dying = (s) => s.off > 0 || s.hp <= 0;
    for (const s of W.st) {
      if (s.gone || s.type === 'dome') continue;
      const B = STRUCT[s.type], t = ix(s.x, s.y), c = comp[t]; if (c < 0) continue;
      s.net = c;
      let p = B.power;
      if (p > 0) p = dying(s) ? 0 : (B.solar ? p * sun * W.effic.power : p * W.effic.power * (s.type === 'reactor' ? (W.effic.reactor || 1) : 1)) * densOf(W); else p = p;   // round 12: a raised district also runs its plants harder (a full town short of power has no ground for another reactor)
      if (p > 0) psup[c] += p; else pdem[c] -= p;
    }
    for (const d of W.domes) { const c = domeComp(W, d, comp); d.net = c; if (c >= 0) pdem[c] += STRUCT.dome.power * -1; }
    for (let t = 0; t < NT; t++) if (W.zb[t]) { const c = comp[t]; if (c >= 0) pdem[c] += ZS[W.zone[t]].pw[W.zl[t] - 1]; }
    const pr = psup.map((s, i) => (pdem[i] > 0 ? Math.min(1, s / pdem[i]) : (s > 0 ? 1 : 0)));
    let supT = 0, demT = 0; for (let i = 0; i < nc; i++) { supT += psup[i]; demT += pdem[i]; }
    W.power = { sup: supT, dem: demT, ratio: demT > 0 ? Math.min(1, supT / demT) : 1 };
    // a tile with no network of its own takes the first neighbour (scan order) that has one; only tiles beside a network need the search
    const nearNet = new Uint8Array(NT);
    for (let t = 0; t < NT; t++) if (comp[t] >= 0) { const x = t % N, y = (t / N) | 0; const ya = y < 1 ? 0 : y - 1, yb = y + 1 >= N ? N - 1 : y + 1, xa = x < 1 ? 0 : x - 1, xb = x + 1 >= N ? N - 1 : x + 1; for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) nearNet[yy * N + xx] = 1; }
    for (let t = 0; t < NT; t++) {
      let c = comp[t];
      if (c < 0) { if (!nearNet[t]) { W.pwr[t] = 0; continue; } const x = t % N, y = (t / N) | 0; for (let dy = -1; dy <= 1 && c < 0; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (inb(xx, yy) && comp[ix(xx, yy)] >= 0 && (W.pow[ix(xx, yy)] || W.zb[ix(xx, yy)] || W.stc[ix(xx, yy)])) { c = comp[ix(xx, yy)]; break; } } }
      W.pwr[t] = c >= 0 ? Math.round(255 * Math.min(1, pr[c] * (psup[c] > 0 ? 1 : 0))) : 0;
    }
    for (const d of W.domes) d.powered = d.net >= 0 ? pr[d.net] : 0;
    for (const s of W.st) if (!s.gone && s.type !== 'dome') s.pr = s.net >= 0 ? pr[s.net] : 0;
    W.pcomp = comp;
    // ---- pipes: water and air ----
    const pc = new Int32Array(NT).fill(-1); let pn = 0;
    for (let t0 = 0; t0 < NT; t0++) {
      if (!W.pipe[t0] || pc[t0] >= 0) continue; let h = 0, e = 0; q[e++] = t0; pc[t0] = pn;
      while (h < e) { const t = q[h++], x = t % N, y = (t / N) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue; const u = ix(xx, yy); if (W.pipe[u] && pc[u] < 0) { pc[u] = pn; q[e++] = u; } } }
      pn++;
    }
    const par = Array.from({ length: pn }, (_, i) => i); const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    // nearest pipe component within two tiles of every tile, and road nearness (stamped, not searched)
    const pnear = new Int16Array(NT).fill(-1), rnear = new Uint8Array(NT);
    for (let t = 0; t < NT; t++) {
      const isP = pc[t] >= 0, isR = W.road[t]; if (!isP && !isR) continue; const x = t % N, y = (t / N) | 0;
      const x0 = x < 2 ? 0 : x - 2, x1 = x > N - 3 ? N - 1 : x + 2, y0 = y < 2 ? 0 : y - 2, y1 = y > N - 3 ? N - 1 : y + 2;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const u = yy * N + xx; if (isP && pnear[u] < 0) pnear[u] = pc[t]; if (isR) rnear[u] = 1; }
    }
    const touch = (x0, y0, x1, y1, rr) => { rr = rr || 2; const out = []; for (let y = y0 - rr; y <= y1 + rr; y++) for (let x = x0 - rr; x <= x1 + rr; x++) if (inb(x, y) && pc[ix(x, y)] >= 0) out.push(pc[ix(x, y)]); return out; };
    const sNet = new Map();
    for (const s of W.st) { if (s.gone || s.type === 'dome') continue; s.pnet = touch(s.x, s.y, s.x + s.w - 1, s.y + s.h - 1); }
    for (const d of W.domes) { const ids = []; for (let y = Math.max(0, Math.floor(d.y - d.r)); y <= Math.min(N - 1, Math.ceil(d.y + d.r)); y++) for (let x = Math.max(0, Math.floor(d.x - d.r)); x <= Math.min(N - 1, Math.ceil(d.x + d.r)); x++) if (pc[ix(x, y)] >= 0 && Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) <= d.r) ids.push(pc[ix(x, y)]); d.pnet = ids; for (let k = 1; k < ids.length; k++) par[find(ids[k])] = find(ids[0]); }
    const wsup = new Float64Array(pn), wdem = new Float64Array(pn), asup = new Float64Array(pn), adem = new Float64Array(pn);
    for (const s of W.st) {
      if (s.gone || s.type === 'dome') continue; const B = STRUCT[s.type]; const ids = s.pnet; if (!ids.length) continue; const r = find(ids[0]);
      if (B.waterOut) { const out = B.waterOut * waterSource(W, s) * (W.effic.waterX || 1) * densOf(W) * (s.pr > 0.3 ? Math.min(1, s.pr) : 0) * (dying(s) ? 0 : 1); wsup[r] += out; s.wout = out; }
      if (B.airOut) { const out = B.airOut * (s.pr > 0.3 ? Math.min(1, s.pr) : 0) * (dying(s) ? 0 : 1); asup[r] += out; s.aout = out; }
      if (B.waterOut || B.airOut) { wdem[r] += 0; }
      else if (s.type !== 'lander' && s.type !== 'camp') wdem[r] += 1;
    }
    const domeLive = (d) => d.powered > 0.4 && d.hp > 0.05 && !d.breach;
    for (let t = 0; t < NT; t++) {
      if (!W.zb[t]) continue; const x = t % N, y = (t / N) | 0; const z = W.zone[t], l = W.zl[t] - 1; const id0 = pnear[t]; W.wtr[t] = 0; if (id0 < 0) continue;
      const r = find(id0); wdem[r] += ZS[z].water[l];
      const inDome = W.dome[t] ? W.domes[W.dome[t] - 1] : null;
      if (inDome && !W.env.open) adem[r] += airUse(z, l);
    }
    for (const s of W.st) { if (s.gone) continue; if (s.type === 'camp') { const ids = s.pnet; if (ids && ids.length) { wdem[find(ids[0])] += Math.min(W.pop, s.beds0 == null ? 12000 : s.beds0) * 0.01; } } }
    const wr = new Float64Array(pn), ar = new Float64Array(pn);
    const rsW = new Map(), rsA = new Map();
    for (let i = 0; i < pn; i++) { const r = find(i); rsW.set(r, (rsW.get(r) || [0, 0])); rsW.get(r)[0] += wsup[i]; rsW.get(r)[1] += wdem[i]; rsA.set(r, (rsA.get(r) || [0, 0])); rsA.get(r)[0] += asup[i]; rsA.get(r)[1] += adem[i]; }
    for (let i = 0; i < pn; i++) { const r = find(i), w = rsW.get(r), a = rsA.get(r); wr[i] = w[1] > 0 ? Math.min(1, w[0] / w[1]) : (w[0] > 0 ? 1 : 0); ar[i] = a[1] > 0 ? Math.min(1, a[0] / a[1]) : (a[0] > 0 ? 1 : 0); }
    let wS = 0, wD = 0, aS = 0, aD = 0; for (const [, v] of rsW) { wS += v[0]; wD += v[1]; } for (const [, v] of rsA) { aS += v[0]; aD += v[1]; }
    W.waterN = { sup: wS, dem: wD, ratio: wD > 0 ? Math.min(1, wS / wD) : 1 }; W.airN = { sup: aS, dem: aD, ratio: aD > 0 ? Math.min(1, aS / aD) : 1 };
    for (const d of W.domes) { const ids = d.pnet; d.air = ids.length ? ar[ids[0]] : 0; d.water = ids.length ? wr[ids[0]] : 0; d.live = domeLive(d); }
    for (const s of W.st) { if (s.gone || s.type === 'dome') continue; const ids = s.pnet; s.wr = ids && ids.length ? wr[ids[0]] : 0; s.ar = ids && ids.length ? ar[ids[0]] : 0; }
    // ---- per tile flags: bit0 road, bit1 power, bit2 water, bit3 pressurised (a place people can live), bit4 air ok
    const open = W.env.open;
    const fPwr = W.pwr, fWtr = W.wtr, fSvc = W.svc, fAir = W.air, fDome = W.dome;
    for (let t = 0; t < NT; t++) {
      let f = 0;
      if (rnear[t]) f |= 1;
      if (fPwr[t] > 100) f |= 2;
      const pid = pnear[t]; let wok = 0, aok = 0;
      if (pid >= 0) { wok = wr[pid]; aok = ar[pid]; }
      fWtr[t] = Math.round(255 * wok); if (wok > 0.5) f |= 4;
      let press = open ? 1 : 0, airok = 1;
      if (fDome[t]) { const d = W.domes[fDome[t] - 1]; if (d.live) { press = 1; airok = open ? 1 : (d.air > 0.5 ? 1 : 0); } else if (!open) press = 0; }
      if (press) f |= 8; if (airok && press) f |= 16;
      fSvc[t] = f; fAir[t] = Math.round(255 * (open ? 1 : (pid >= 0 ? aok : 0)));
    }
    let nr = 0, np = 0; { const rd = W.road, pp = W.pipe; for (let t = 0; t < NT; t++) { nr += rd[t]; np += pp[t]; } } W.nRoad = nr; W.nPipe = np;
    W.dirty = false; W.dirtyB = false;
  }
  function roadNear(W, x, y) { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (inb(xx, yy) && W.road[ix(xx, yy)]) return true; } return false; }
  function domeComp(W, d, comp) { for (let y = Math.max(0, Math.floor(d.y - d.r)); y <= Math.min(N - 1, Math.ceil(d.y + d.r)); y++) for (let x = Math.max(0, Math.floor(d.x - d.r)); x <= Math.min(N - 1, Math.ceil(d.x + d.r)); x++) { const t = ix(x, y); if (comp[t] >= 0 && Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) <= d.r && (W.pow[t] || W.stc[t])) return comp[t]; } return -1; }
  const airUse = (z, l) => (z === 1 ? ZS[1].beds[l] * 0.012 : ZS[z].jobs[l] * 0.01);
  function solarFactor(W) { return clamp(W.env.light, 0, 1) * (W.storm > 0 ? 0.15 : 1); }
  /* playtest r3: the advice said "beside the lake or ice" in a town with none (First Landing has no wet tile at all), where every water plant makes 30% */
  const DRY_CACHE = new WeakMap();
  function noLake(W) { if (DRY_CACHE.has(W)) return DRY_CACHE.get(W); let any = false; for (let y = 20; y < 76 && !any; y++) for (let x = 20; x < 76; x++) if (W.wet[y * N + x]) { any = true; break; } DRY_CACHE.set(W, !any); return !any; }
  const WATER_FIX = (W, r) => noLake(W) ? 'There is no lake or ice near this town, so each water plant makes only a third of its water. Build more of them (260 cr each) and join them with pipes.' : 'Place another water plant beside the lake or ice and join it with a pipe.';
  const WS_CACHE = new WeakMap();                                   // the wet map never changes, so a structure's distance to water is computed once
  function waterSource(W, s) { const hit = WS_CACHE.get(s); if (hit !== undefined && hit.W === W) return hit.v; const v = waterSource0(W, s); WS_CACHE.set(s, { W, v }); return v; }
  function waterSource0(W, s) { let best = 99; for (let y = s.y - 6; y <= s.y + s.h + 5; y++) for (let x = s.x - 6; x <= s.x + s.w + 5; x++) if (inb(x, y) && W.wet[ix(x, y)]) { const d = Math.hypot(x - s.cx, y - s.cy); if (d < best) best = d; } return best < 6.5 ? 1 : 0.3; }

  /* ---------- coverage grids (coarse) ---------- */
  const cidx = (x, y) => ((y >> 1) * NC + (x >> 1));
  function coverage(W) {
    const C = W.cov; C.health.fill(0); C.edu.fill(0); C.safe.fill(0); C.poll.fill(0);
    for (const s of W.st) {
      if (s.gone || s.dead) continue; const B = STRUCT[s.type]; if (!B) continue;
      const on = s.type !== 'dome' && (s.pr > 0.4) && s.off <= 0, f = (B.cover === 'health' ? W.fund.health : B.cover === 'edu' ? W.fund.edu : W.fund.safe);
      if (B.cover && on) {
        const arr = C[B.cover], r = B.radius * (W.effic['rad_' + B.cover] || 1) / 2, cx = s.cx / 2, cy = s.cy / 2;
        for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(NC - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(NC - 1, Math.ceil(cx + r)); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > r) continue; const v = (1 - d / r * 0.7) * f * s.hp; const i = y * NC + x; if (v > arr[i]) arr[i] = v;
        }
      }
      if (B.poll && s.off <= 0) { const i = cidx(Math.floor(s.cx), Math.floor(s.cy)); C.poll[i] += B.poll * 2; }
    }
    // pollution from industry, traffic from roads, relief from vegetation (open-air only)
    for (let t = 0; t < NT; t++) {
      const x = t % N, y = (t / N) | 0;
      if (W.zb[t] && W.zone[t] === 3) C.poll[cidx(x, y)] += ZS[3].poll[W.zl[t] - 1] * (W.svc[t] & 2 ? 1 : 0.2) * 0.45;
      else if (W.road[t]) C.poll[cidx(x, y)] += 0.02;
    }
    blur(C.poll, 2, W.dirtyC ? 1 : 1); for (let i = 0; i < NCT; i++) C.poll[i] = Math.min(1, C.poll[i] * 0.6 * (1 - 0.25 * W.env.bio));
  }
  function blur(a, passes) {
    const b = new Float32Array(NCT);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < NC; y++) for (let x = 0; x < NC; x++) {
        let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= NC || yy >= NC) continue; s += a[yy * NC + xx]; n++; }
        b[y * NC + x] = s / 9 * 1.25 + 0 * n;                                  // slightly more than a plain average so that smoke carries
      }
      a.set(b);
    }
  }
  function landvalue(W) {
    const C = W.cov, lv = C.lv, cr = C.crime;
    // commerce and a pleasant view help; pollution, crime and no services hurt
    const com = new Float32Array(NCT);
    for (let t = 0; t < NT; t++) if (W.zb[t] && W.zone[t] === 5) com[cidx(t % N, (t / N) | 0)] += 0.12 * W.zl[t];
    blur(com, 2);
    const u = W.stats.unemployment, hap = W.happy;
    for (let y = 0; y < NC; y++) for (let x = 0; x < NC; x++) {
      const i = y * NC + x, tx = x * 2, ty = y * 2, sh = W.shore[ix(tx, ty)];
      const air = W.env.open ? 0.12 * (1 + W.env.bio) : 0;
      let v = 0.3 + 0.2 * sh + air + 0.17 * C.health[i] + 0.2 * C.edu[i] + 0.1 * clamp(com[i], 0, 1) - 0.5 * C.poll[i] + 0.06 * (1 - clamp(W.slope[ix(tx, ty)] / 1.1, 0, 1));
      cr[i] = clamp(0.04 + (1 - hap) * 0.4 + u * 0.5 + (1 - C.safe[i]) * 0.14 - 0.1 * v, 0, 1) * (1 - 0.7 * C.safe[i] * (0.4 + 0.6 * W.fund.safe));
      lv[i] = clamp(v - 0.25 * cr[i], 0, 1);
    }
  }
  const lvAt = (W, x, y) => W.cov.lv[cidx(x, y)];

  /* ---------- aggregates, demand, money ---------- */
  function aggregate(W) {
    const E = W.effic, env = W.env, fx = specOf(W), dn = densOf(W);
    let beds = 0, jobs = 0, food = 0, ind = 0, know = 0, shop = 0, taxC = 0, poll = 0, up = 0, shelter = 0;
    W.tiles = [0, 0, 0, 0, 0, 0]; W.built = [0, 0, 0, 0, 0, 0];
    const oreBoost = (x, y) => { for (const o of W.ore) if (Math.hypot(x - o.x, y - o.y) < o.r) return 1.5; return 1; };
    let openFood = 0;
    for (let t = 0; t < NT; t++) {
      const z = W.zone[t]; if (!z) continue; W.tiles[z]++;
      if (!W.zb[t]) continue; W.built[z]++;
      const l = W.zl[t] - 1, f = W.svc[t], x = t % N, y = (t / N) | 0;
      const powered = (f & 2) ? (W.pwr[t] / 255) : 0, watered = z === 1 ? 1 : Math.min(1, 0.4 + 0.6 * (W.wtr[t] / 255));
      const ok = Math.min(powered, watered);
      const live = z === 1 ? (f & 8) !== 0 : true;                        // housing, shops and labs need a place people can live
      const needsLive = (z === 1 || z === 4 || z === 5);
      if (needsLive && !live) { W.zbad[t] = Math.min(255, W.zbad[t] + 1); continue; }
      if (z === 1) { beds += ZS[1].beds[l] * (ok > 0.3 ? 1 : 0.4) * (E.bedsX || 1) * (fx && fx.beds || 1) * dn; }
      else {
        const j = ZS[z].jobs[l]; jobs += j * (ok > 0.3 ? 1 : 0) * dn;
        // MODEL: in open air a dome over a field no longer matters (the starter dome is big enough to cover the first farms)
        if (z === 2) { const inD = W.dome[t] ? 1 : 0; const soil = env.open ? (1 + 0.25 * Math.min(1, env.bio * 3)) : 0.85; food += ZS[2].food[l] * ok * soil * E.farm * (E.vault || 1) * (fx && fx.food || 1) * dn; }
        if (z === 3) ind += ZS[3].ind[l] * ok * oreBoost(x, y) * E.ind * (E.indX || 1) * (fx && fx.ind || 1) * dn;
        if (z === 4) know += ZS[4].know[l] * ok * E.know * (E.knowX || 1) * (fx && fx.know || 1) * dn;
        if (z === 5) { shop += ZS[5].shop[l] * ok * dn; taxC += ZS[5].tax[l] * ok * (fx && fx.tax || 1) * dn; }
      }
    }
    for (const s of W.st) {
      if (s.gone) continue; const B = STRUCT[s.type]; if (!B) continue; up += B.upkeep * (s.type === 'dome' ? 1 : 1) * (B.cover ? W.fund[B.cover] : 1);
      if (s.type === 'dome') { jobs += B.jobs * (s.powered > 0.4 ? 1 : 0); continue; }
      const on = s.off <= 0 && s.pr > 0.3 && s.hp > 0.05; jobs += on ? B.jobs : 0;
      if (B.shelter && on) shelter += B.shelter;
      if (B.beds) beds += (s.beds0 == null ? B.beds : s.beds0);
    }
    W.food0 = food; food += (W.imp || 0);                              // round 11: food that arrives on a trade route (colony.js tradeStep) counts like food from a farm
    // strikes: part of the workforce stays at home (UNREST.strikeMax), a curfew closes the shops early
    { const k = 1 - (W.strike || 0); ind *= k; know *= k; shop *= k; taxC *= k * (W.curfew ? UNREST.curfewShops : 1); food *= 1 - 0.5 * (W.strike || 0); }
    for (let t = 0; t < NCT; t++) poll += W.cov.poll[t];
    W.beds = beds; W.jobs = jobs; W.food = food; W.ind = ind; W.know = know; W.shopCap = shop; W.commerce = taxC; W.shelterCap = shelter; W.upkeepOut = up;
    W.workers = W.pop * WORKER_SHARE; W.staffed = jobs > 0 ? Math.min(1, W.workers / jobs) : 1;
    W.foodRatio = W.pop > 0 ? clamp(food * (0.45 + 0.55 * W.staffed) / (W.pop * FOOD_PER), 0, 3) : 1;
    W.stats.unemployment = W.workers > 0 ? clamp(1 - jobs / W.workers, 0, 1) : 0;
    W.stats.homeless = Math.max(0, W.pop - beds);
    let sh = 0, sp = 0, sl = 0, sc = 0, sed = 0, shl = 0, n = 0;
    for (let i = 0; i < NCT; i++) { sp += W.cov.poll[i]; }
    // population-weighted views of the coarse grids over housing tiles
    for (let t = 0; t < NT; t++) if (W.zb[t] && W.zone[t] === 1) { const c = cidx(t % N, (t / N) | 0), b = ZS[1].beds[W.zl[t] - 1]; sl += W.cov.lv[c] * b; sc += W.cov.crime[c] * b; sed += W.cov.edu[c] * b; shl += W.cov.health[c] * b; sh += W.cov.poll[c] * b; n += b; }
    if (n > 0) { W.stats.lv = sl / n; W.stats.crime = sc / n; W.stats.edu = sed / n; W.stats.health = shl / n; W.stats.poll = sh / n; } else { W.stats.lv = 0.4; W.stats.crime = 0.2; W.stats.edu = 0; W.stats.health = 0; W.stats.poll = 0; }
    W.stats.safe = 0; { let q = 0, m = 0; for (let t = 0; t < NT; t += 7) { q += W.cov.safe[cidx(t % N, (t / N) | 0)]; m++; } W.stats.safe = q / m; }
    { const U = UNREST; W.tension = clamp(U.tension.hap * (1 - W.happy) + U.tension.crime * W.stats.crime - U.tension.base - (W.curfew ? U.curfewCalm : 0) - (W.calm > 0 ? U.arrestCalm : 0), 0, 1); }
    W.openShare = Math.min(1, env.open ? 1 : 0);
    // reach on the planet (degrees of arc): grows with the PEOPLE who live there (not the number of buildings), wider when they can live in the open
    W.reach = 2.5 + 14 * Math.pow(Math.min(1, W.pop / REACH_POP), 0.7) * (0.5 + 0.5 * (env.open ? 1 : 0));        // TUNING: REACH_POP people reach the full 16.5 degrees
    // demand, in -1..1
    const fill = W.pop / Math.max(1, beds), w = W.workers, J = jobs;
    const dem = W.demand;
    dem[1] = clamp(1.7 * (fill - 0.78) + 0.5 * (J - w) / (J + 800), -1, 1);
    dem[2] = clamp(1.8 * (1.12 - W.foodRatio), -0.3, 1);
    dem[3] = clamp(0.25 + 0.7 * (w - J) / (w + 600) + (W.demand[5] > 0.2 ? 0.1 : 0), -0.4, 1);
    dem[5] = clamp(1.3 * (W.pop / (shop + 400) - 0.9), -0.4, 1);
    dem[4] = clamp(W.pop > 4000 ? 0.45 + 0.4 * (w - J) / (w + 600) - W.built[4] / Math.max(1, W.built[1]) * 1.6 : -0.1, -0.4, 0.8);
    W.dem = dem;
  }

  /* ---------- the monthly step ---------- */
  function month(W, o) {
    o = o || {};
    if (W.lost) return W;
    W.month++; W.tick++;
    // heavy work (networks, coverage, totals) runs every month when a person is playing, and every 4th month when the colony
    // steps a whole year at a time (fast mode: headless tests, the 3x speed); anything the player changed always refreshes first
    const heavy = !o.fast || W.dirty || (W.tick % 4 === 0);
    const env = W.env;
    if (heavy) {
      if (W.dirty || (W.dirtyB && W.tick % 3 === 0) || W.tick % 12 === 0) { recompute(W); W.dirtyB = false; }
      if (W.dirtyC || W.sinceCov >= 3) { coverage(W); landvalue(W); W.dirtyC = false; W.sinceCov = 0; } else W.sinceCov++;
      aggregate(W);
    }
    // ---- growth of zone tiles (the private builders) ----
    growth(W);
    // ---- the people ----
    // the landing ration: stored food covers what the farms do not, so a new town does not starve before its first farms grow
    W.fed = W.foodRatio;
    if (W.ration > 0 && W.foodRatio < 1 && W.pop > 0) { const need = (1 - W.foodRatio) * W.pop * FOOD_PER, use = Math.min(W.ration, need); W.ration -= use; W.fed = W.foodRatio + use / (W.pop * FOOD_PER); if (W.ration < 1) W.ration = 0; }
    const happyT = happiness(W);
    W.happy += (happyT - W.happy) * 0.25;
    unrestStep(W, o);
    let pop = W.pop;
    const cap = W.beds;
    const birth = (BIRTH_YEAR + BIRTH_BONUS * W.happy) / 12 * W.effic.birth * (specOf(W) && specOf(W).birth || 1);
    if (W.fed >= 0.95 && pop < cap) pop += Math.min(cap - pop, pop * birth);
    if (pop > cap) pop -= (pop - cap) * 0.05 + 0;                              // no roof: people drift away or die
    if (W.fed < 1) pop -= pop * (1 - Math.min(1, W.fed)) * 0.04;    // hunger
    if (W.disease > 0) { pop -= pop * 0.004 * (1 - 0.7 * W.stats.health) * (1 - 0.5 * W.cov.safe[cidx(48, 48)]); W.disease--; if (!W.disease) logW(W, 'The outbreak is over.', 'good'); }
    // dome breach: people inside die slowly unless rescued
    for (const d of W.domes) if (d.breach > 0) { const inside = domePop(W, d); const dead = inside * 0.03 * (1 - 0.7 * W.cov.safe[cidx(Math.floor(d.x), Math.floor(d.y))]); pop -= dead; W.deaths += dead; d.breach--; if (d.breach <= 0) { d.hp = 0.6; logW(W, 'The dome breach is sealed.', 'good', { x: d.x, y: d.y }); W.dirty = true; } }
    // stricken
    W.pop = Math.max(0, pop); W.popPeak = Math.max(W.popPeak, W.pop);
    // ---- money ----
    const tax = W.pop * TAX * W.tax * (0.45 + 0.7 * W.happy) + W.commerce * 3 * W.tax;
    /* ROUND 15 (TUNING): money stays a decision all game. Three running costs that grow with the colony: ageing (the mean age of the town's buildings raises their upkeep up to +AGE.rate), a raised district runs hotter machinery (+DENS_UP of upkeep a stage), and a town above CIVIC.free people pays CIVIC.per cr a month for every extra resident (transit, mains, courts). */
    W.ageF = 1 + AGE.rate * Math.max(0, Math.min(1, ((W.meanAge || 0) - AGE.free) / AGE.years)); W.civic = Math.max(0, W.pop - CIVIC.free) * CIVIC.per;
    W.taxIn = tax; W.income = tax; W.expense = W.upkeepOut * W.ageF * (1 + DENS_UP * (W.dens || 0)) + W.civic + (W.nRoad || 0) * 0.04 + (W.nPipe || 0) * 0.01;
    W.lastNet = W.income - W.expense; W.bank.funds += W.lastNet;
    if (W.bank.funds < -2000) W.bank.funds = -2000;
    // ---- structures age, maintenance ----
    let ageSum = 0, ageN = 0;
    for (const s of W.st) {
      if (s.gone) continue; s.age++; if (!(STRUCT[s.type] && STRUCT[s.type].fixed)) { ageSum += s.age; ageN++; }
      if (s.type === 'camp' && s.beds0 > 1500) s.beds0 *= 0.9982;                 // the landing camp is cannibalised for parts: 2% a year
      if (s.off > 0) { s.off--; if (!s.off) { logW(W, STRUCT[s.type].name + ' is back online.', 'good', { x: s.cx, y: s.cy }); W.dirty = true; } }
      else if (s.type === 'reactor' && o.events !== false) { const p = 0.0015 * (W.bank.funds < 0 ? 4 : 1); if (rnd(W) < p) { s.off = 2 + ((rnd(W) * 3) | 0); logW(W, 'POWER FAILURE: the reactor has tripped.', 'bad', { x: s.cx, y: s.cy }); W.dirty = true; W.events.push({ kind: 'powerfail', at: { x: s.cx, y: s.cy }, month: W.month, msg: '' }); } }
    }
    W.meanAge = ageN ? ageSum / ageN / 12 : 0;                          // years
    for (const d of W.domes) { d.hp = Math.min(1, d.hp + 0.004); if (W.storm > 0) d.hp -= 0.01; if (d.hp < 0.15 && !d.breach && rnd(W) < 0.15) breach(W, d); }
    if (o.events !== false) disasters(W);
    // ---- the colony clock ----
    W.clockHour = (W.clockHour + 24 / 4) % 24;
    if (W.pop < 50 && W.month > 6) { W.lost = true; logW(W, 'The settlement has died out.', 'bad'); }
    W.zl_dirty = false;
    // round 12: a reactor that trips or comes back, a sealed breach, a storm: the networks are re-read at the END of the month, so the numbers a player sees are never a month behind (the stale 'Water 0%' with a working plant: the flag was set after this month's re-read and the screen showed last month's networks)
    if (W.dirty) { recompute(W); W.dirtyB = false; aggregate(W); }
    return W;
  }
  function domePop(W, d) { let n = 0; for (let y = Math.max(0, Math.floor(d.y - d.r)); y <= Math.min(N - 1, Math.ceil(d.y + d.r)); y++) for (let x = Math.max(0, Math.floor(d.x - d.r)); x <= Math.min(N - 1, Math.ceil(d.x + d.r)); x++) { const t = ix(x, y); if (W.zb[t] && W.zone[t] === 1 && W.dome[t] && Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) <= d.r) n += ZS[1].beds[W.zl[t] - 1]; } return Math.min(W.pop, n); }
  /* what hurts the town, in points of happiness (1.0 = 100 points). The same numbers feed happiness() and the "why" list the player reads (fair causes) */
  function pains(W) {
    const s = W.stats, U = UNREST, avgFund = (W.fund.health + W.fund.edu + W.fund.safe) / 3, fed = Math.min(1, W.fed == null ? W.foodRatio : W.fed);
    return {
      food: 0.22 * (1 - fed), power: 0.12 * (1 - Math.min(1, W.power.ratio)), water: 0.10 * (1 - Math.min(1, W.waterN.ratio)),
      smoke: 0.25 * s.poll, jobs: 0.3 * s.unemployment, homes: 0.3 * Math.min(1, s.homeless / Math.max(2000, W.pop)), crime: 0.15 * s.crime,
      tax: W.tax > U.taxNeutral ? U.taxPain * (W.tax - U.taxNeutral) : W.tax < U.taxLow ? -U.taxCut * (U.taxLow - W.tax) : 0,
      services: U.fundPain * Math.max(0, 1 - avgFund),
      disease: W.disease > 0 ? 0.1 : 0, curfew: W.curfew ? U.curfewPain : 0, resent: W.resent > 0 ? U.resentPain : 0, riot: W.riotMonths > 0 ? U.riotPain : 0,
    };
  }
  function happiness(W) {
    const s = W.stats, P = pains(W);
    let h = 0.35 + 0.22 * Math.min(1, W.fed == null ? W.foodRatio : W.fed) + 0.12 * Math.min(1, W.power.ratio) + 0.1 * (W.waterN.ratio) + 0.12 * s.lv;
    h += 0.08 * (s.health + s.edu) / 2 - P.smoke - P.jobs - P.homes - P.crime;
    h += 0.08 * (W.env.open ? 1 : 0) + 0.05 * (W.effic.trust || 0);
    h -= P.disease + P.tax + P.services + P.curfew + P.resent + P.riot; if (W.storm > 0) h -= 0.03;
    return clamp(h, 0, 1);
  }
  /* ---------- unrest: causes, levels, strikes, riots, and what the player can do ---------- */
  /* round 4: the 'no job' advice used to say 'zone industry' while industry, shops or labs were already zoned and waiting for builders. Counts the job zones (3 industry, 4 research, 5 commerce) with no building yet. */
  const jobsWait = (W) => { let n = 0; for (let t = 0; t < W.zone.length; t++) { const z = W.zone[t]; if (z >= 3 && z <= 5 && !W.zb[t]) n++; } return n; };
  const jobsLine = (W) => { const n = jobsWait(W), u = Math.round(W.stats.unemployment * 100); return n >= 8 ? `${u}% of workers have no job. ${n} tiles of industry, shops or labs are zoned and waiting: builders fill them as roads, power and water allow.` : `${u}% of workers have no job. Zone industry, commerce or research.`; };
  const unrestLevel = (W) => (W.unrest >= UNREST.riot ? 3 : W.unrest >= UNREST.strike ? 2 : W.unrest >= UNREST.restless ? 1 : 0);
  function unrestWhy(W) {                                           // the causes, biggest first: { k, pts, label, fix }
    const P = pains(W), s = W.stats, pc = (v) => Math.round(v * 100), out = [];
    const add = (k, v, label, fix) => { const pts = Math.round(v * 100); if (pts >= 2) out.push({ k, pts, label, fix }); };
    add('tax', P.tax, `taxes at ${pc(W.tax)}%`, 'cut the tax rate in the Budget');
    add('services', P.services, `clinics, schools and rescue stations funded at ${pc((W.fund.health + W.fund.edu + W.fund.safe) / 3)}%`, 'put the funding sliders back to 100%');
    add('food', P.food, `food at ${pc(W.foodRatio)}% of need`, 'zone farms');
    add('power', P.power, `power at ${pc(W.power.ratio)}%`, 'add a reactor or solar field');
    add('water', P.water, `water at ${pc(W.waterN.ratio)}%`, 'add a water plant and a pipe');
    add('jobs', P.jobs, `${pc(s.unemployment)}% of workers have no job`, jobsWait(W) >= 8 ? 'wait for the zoned job blocks to be built (check their road, power and water)' : 'zone industry, shops or labs');
    add('homes', P.homes, `${Math.round(s.homeless).toLocaleString('en-US')} people have no bed`, 'zone more housing');
    add('smoke', P.smoke, 'smoke over the homes', 'move industry away from the homes');
    add('crime', P.crime, 'crime in blocks with no rescue or police cover', 'build a rescue station (it is the police too) near the homes');
    add('disease', P.disease, 'an outbreak', 'build a clinic');
    add('curfew', P.curfew, 'the curfew', 'lift the curfew once the town is calm');
    add('resent', P.resent, `resentment after the arrests (${W.resent} more months)`, 'give it time, and fix the real causes');
    add('riot', P.riot, 'the aftermath of a riot', 'repair what was burned');
    return out.sort((a, b) => b.pts - a.pts);
  }
  function unrestText(W) {                                          // one plain paragraph for the advisor, the NOW card and the log
    const lvl = unrestLevel(W), why = unrestWhy(W).slice(0, 3), p = Math.round(W.unrest * 100), U = UNREST;
    const causes = why.length ? 'Causes: ' + why.map((w) => `${w.label} (-${w.pts})`).join(', ') + '.' : 'No single cause: many small ones.';
    const fixes = why.length ? ' Fix: ' + why.map((w) => w.fix).join('; ') + '.' : '';
    if (lvl === 0) return '';
    const quick = ` For a quick calm: a curfew (free, but shops lose ${Math.round((1 - U.curfewShops) * 100)}%) or arrests (${arrestCost(W)} cr, calm for ${U.arrestMonths} months, then resentment).`;
    if (lvl === 1) return `The town is restless (unrest ${p}%). At ${Math.round(U.strike * 100)}% workers strike, at ${Math.round(U.riot * 100)}% there are riots. ${causes}${fixes}`;
    if (lvl === 2) return `STRIKE: workers are out and industry, labs and shops run at ${Math.round((1 - W.strike) * 100)}% (unrest ${p}%, riots at ${Math.round(U.riot * 100)}%). ${causes}${fixes}${quick}`;
    return `RIOTS: unrest ${p}%. Crowds burn homes and close services. ${causes}${fixes}${quick}`;
  }
  const arrestCost = (W) => Math.round(UNREST.arrestCost + UNREST.arrestPerPop * W.pop);
  function setCurfew(W, on) { on = !!on; if (on === W.curfew) return; W.curfew = on; W.dirty = true; logW(W, on ? 'CURFEW declared: shops close early (income -' + Math.round((1 - UNREST.curfewShops) * 100) + '%), unrest eases, and people resent it.' : 'The curfew is lifted.', on ? 'warn' : 'good'); }
  function arrest(W) {
    const U = UNREST;
    if (W.unrest < U.restless) return { ok: false, why: 'Nothing to put down: the town is calm.' };
    if (W.arrestCool > 0) return { ok: false, why: `The police need ${W.arrestCool} more months before another sweep.` };
    const c = arrestCost(W); if (W.bank.funds < c) return { ok: false, why: `Arrests cost ${c.toLocaleString('en-US')} cr; the treasury has ${Math.floor(W.bank.funds).toLocaleString('en-US')}.` };
    W.bank.funds -= c; W.calm = U.arrestMonths; W.resent = U.resentMonths; W.arrestCool = U.arrestCool; W.unrest *= 0.7;
    logW(W, `ARRESTS: agitators are detained (${c.toLocaleString('en-US')} cr). Calm for ${U.arrestMonths} months, but resentment lasts ${U.resentMonths}. Fix the causes meanwhile.`, 'warn');
    return { ok: true, cost: c };
  }
  function unrestStep(W, o) {                                       // once a month, after happiness (riots are random events: like disasters they are off when the caller passes events:false)
    const U = UNREST;
    W.unrest = clamp(W.unrest + (W.tension - W.unrest) * 0.25, 0, 1);
    W.strike = clamp((W.unrest - U.strike) / 0.4, 0, 1) * U.strikeMax * (W.curfew ? 0.8 : 1);
    if (W.strike > 0.02 && !W.strikeOn) { W.strikeOn = true; logW(W, unrestText(W), 'bad'); }
    else if (W.strike <= 0.02 && W.strikeOn) { W.strikeOn = false; logW(W, 'The strike is over. Work is back to normal.', 'good'); }
    if (W.unrest >= U.restless && !W.restlessOn) { W.restlessOn = true; if (!W.strikeOn) logW(W, unrestText(W), 'warn'); }
    else if (W.unrest < U.restless - 0.05) W.restlessOn = false;
    if (W.calm > 0) W.calm--; if (W.resent > 0) W.resent--; if (W.riotMonths > 0) W.riotMonths--; if (W.arrestCool > 0) W.arrestCool--;
    if (W.riotCool > 0) W.riotCool--;
    else if (W.unrest >= U.riot && W.pop > 500 && !(o && o.events === false)) {
      const p = (0.06 + 0.9 * (W.unrest - U.riot)) * (W.curfew ? 0.3 : 1);
      if (rnd(W) < p) riot(W);
    }
  }
  function riot(W) {                                                // a crowd burns a neighbourhood; rescue/police cover and curfew soften it
    const U = UNREST; let best = -1, bs = -1;
    for (let k = 0; k < 60; k++) { const t = (rnd(W) * NT) | 0; if (!W.zb[t] && !W.stc[t]) continue; const sc = W.cov.crime[cidx(t % N, (t / N) | 0)] + 0.25 * rnd(W) + (W.zone[t] === 1 ? 0.1 : 0); if (sc > bs) { bs = sc; best = t; } }
    if (best < 0) return;
    const cx = best % N, cy = (best / N) | 0, r = 3 + 3 * clamp((W.unrest - U.riot) / 0.3, 0, 1), safe = W.cov.safe[cidx(cx, cy)];
    let burned = 0, closed = 0, lines = 0;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(N - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy); if (d > r) continue; const t = ix(x, y), k = (1 - d / r) * (1 - 0.55 * safe) * 0.7;
      if (W.zb[t] && rnd(W) < k) { if (W.zl[t] > 1) W.zl[t]--; else { W.zb[t] = 0; W.zl[t] = 0; } burned++; }
      if ((W.road[t] || W.pow[t] || W.pipe[t]) && rnd(W) < k * 0.25) { W.pow[t] = 0; lines++; }
    }
    for (const s of W.st) {
      if (s.gone || s.type === 'dome' || STRUCT[s.type].fixed) continue; const d = Math.hypot(s.cx - cx, s.cy - cy); if (d > r + 1) continue;
      const hit = STRUCT[s.type].group === 'service' ? 1 : 0.4;                       // services (clinics, schools, rescue stations, shelters) are what a crowd goes for
      if (rnd(W) < (1 - d / (r + 1)) * hit * (1 - 0.5 * safe) + 0.1 * hit) { s.hp = Math.max(0.05, s.hp - 0.35); s.off = Math.max(s.off, 2 + ((rnd(W) * 2) | 0)); closed++; }
    }
    const dead = W.pop * 0.0004 * Math.min(20, burned) / 10 * (1 - 0.6 * safe); W.pop = Math.max(0, W.pop - dead); W.deaths += dead;
    W.riotCool = 3; W.riotMonths = U.riotMonths; W.riots = (W.riots || 0) + 1; W.lastRiot = { x: cx, y: cy, month: W.month };
    W.dirty = W.dirtyZ = W.dirtyC = true;
    logW(W, `RIOT near (${cx}, ${cy}): ${burned} buildings burned or damaged, ${closed} installations closed${lines ? ', power lines cut' : ''}${dead >= 1 ? ', ' + Math.round(dead) + ' dead' : ''}. Unrest ${Math.round(W.unrest * 100)}%: see the Budget panel and the Advisors.`, 'bad', { x: cx, y: cy });
    W.events.push({ kind: 'riot', at: { x: cx, y: cy }, r, month: W.month, msg: '' });
  }

  /* ---------- growth ---------- */
  function growth(W) {
    if (W.dirtyZ) { for (let z = 1; z <= 5; z++) W.zl_list[z].length = 0; for (let t = 0; t < NT; t++) if (W.zone[t]) W.zl_list[W.zone[t]].push(t); W.dirtyZ = false; }
    const dem = W.demand;
    for (let z = 1; z <= 5; z++) {
      const list = W.zl_list[z]; if (!list.length) continue;
      const tries = 3 + Math.ceil(list.length / 40);
      for (let k = 0; k < tries; k++) {
        const t = list[(rnd(W) * list.length) | 0], x = t % N, y = (t / N) | 0, f = W.svc[t];
        if (!W.zb[t]) {                                            // a new building?
          if (dem[z] < -0.1 || rnd(W) > 0.25 + 0.6 * Math.max(0, dem[z])) continue;
          if (!(f & 1) || !(f & 2) || !(f & 4)) continue;             // road within 2 tiles, power, water
          if ((z === 1 || z === 4 || z === 5) && !(f & 8)) continue;       // people need air and pressure
          if (W.pwr[t] < 90) continue;
          W.zb[t] = 1; W.zl[t] = 1; W.zv[t] = (rnd(W) * 256) | 0; W.za[t] = 0; W.zbad[t] = 0; W.dirtyB = true; W.born++;
          W.zNew = W.zNew || []; W.zNew.push(t);
        } else {                                                   // grow, hold, or fall back
          W.za[t] = Math.min(255, W.za[t] + 1);
          const ok = (f & 2) && (f & 1) && (W.wtr[t] > 60) && (z === 2 || z === 3 || (f & 8));
          if (!ok) { W.zbad[t] = Math.min(255, W.zbad[t] + 2); if (W.zbad[t] > 14) { if (W.zl[t] > 1) W.zl[t]--; else { W.zb[t] = 0; W.zl[t] = 0; } W.zbad[t] = 6; W.dirtyB = true; } continue; }
          W.zbad[t] = Math.max(0, W.zbad[t] - 1);
          const l = W.zl[t], c = cidx(x, y), lv = W.cov.lv[c], sv = (W.cov.health[c] + W.cov.edu[c]) / 2;
          if (l < 3 && W.za[t] > 5 + l * 5 && dem[z] > 0.05 + 0.1 * l && lv > 0.3 + 0.17 * l && sv > 0.12 * l && (l < 2 || (W.cov.edu[c] > 0.2 && lv > 0.55))) {
            if (rnd(W) < 0.35) { W.zl[t]++; W.za[t] = 0; W.dirtyB = true; W.zUp = W.zUp || []; W.zUp.push(t); }
          } else if (l > 1 && lv < 0.22 && rnd(W) < 0.1) { W.zl[t]--; W.dirtyB = true; }
        }
      }
    }
  }

  /* ---------- disasters ---------- */
  function disasters(W) {
    const env = W.env;
    if (W.flareWarn > 0) { W.flareWarn--; if (W.flareWarn === 0) flareHit(W); }
    if (W.storm > 0) { W.storm--; if (!W.storm) logW(W, 'The dust storm has passed.', 'info'); }
    else if (rnd(W) < 0.004 * (1 + 2 * (env.light))) { W.storm = 2 + ((rnd(W) * 3) | 0); logW(W, 'DUST STORM. Solar fields give almost nothing; domes take wear.', 'warn'); W.events.push({ kind: 'storm', month: W.month, msg: '' }); W.dirty = true; }
    if (W.disease === 0 && W.pop > 3000) { const p = 0.0016 * (1 + 3 * (1 - W.stats.health)) * (W.pop > W.beds ? 2 : 1); if (rnd(W) < p) { W.disease = 3 + ((rnd(W) * 3) | 0); logW(W, 'DISEASE has broken out in the crowded blocks. Clinics will slow it.', 'bad'); W.events.push({ kind: 'disease', month: W.month, msg: '' }); } }
    if (!W.quake && rnd(W) < 0.0015 * (env.T < 268 ? 2.5 : 1) * (1 + W.site.ice)) iceQuake(W);
    else if (W.quake) { W.quake.t++; if (W.quake.t > 3) W.quake = null; }
    for (const d of W.domes) if (!d.breach && W.cov.safe && rnd(W) < 0.0006 * (d.hp < 0.6 ? 6 : 1)) breach(W, d);
  }
  function breach(W, d) { d.breach = 3 + ((rnd(W) * 3) | 0); d.hp = Math.max(0.05, d.hp * 0.5); logW(W, 'DOME BREACH. Air is leaking: get rescue crews to it.', 'bad', { x: d.x, y: d.y }); W.events.push({ kind: 'breach', at: { x: d.x, y: d.y }, month: W.month, msg: '' }); W.dirty = true; }
  function iceQuake(W) {
    const x = 6 + ((rnd(W) * 84) | 0), y = 6 + ((rnd(W) * 84) | 0), r = 4 + rnd(W) * 3;
    W.quake = { x, y, r, t: 0 }; let lost = 0, hurt = 0;
    const safe = W.cov.safe[cidx(x, y)];
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
      if (!inb(i, j) || Math.hypot(i - x, j - y) > r) continue; const t = ix(i, j), k = (1 - Math.hypot(i - x, j - y) / r) * (1 - 0.6 * safe);
      if (rnd(W) < k * 0.8) { if (W.zb[t]) { W.zl[t] = Math.max(0, W.zl[t] - 1); if (!W.zl[t]) { W.zb[t] = 0; } lost++; } if (W.road[t] && rnd(W) < 0.5) W.road[t] = 0; if (W.pow[t] && rnd(W) < 0.5) W.pow[t] = 0; if (W.pipe[t] && rnd(W) < 0.5) W.pipe[t] = 0; }
    }
    for (const s of W.st) if (!s.gone && !STRUCT[s.type].fixed && s.type !== 'dome' && Math.hypot(s.cx - x, s.cy - y) < r * 0.8 && rnd(W) < 0.5 * (1 - 0.6 * safe)) { s.hp -= 0.4; s.off = Math.max(s.off, 2); hurt++; }
    for (const d of W.domes) if (Math.hypot(d.x - x, d.y - y) < r + d.r * 0.6) { d.hp -= 0.5; if (d.hp < 0.25 && !d.breach) breach(W, d); }
    const dead = W.pop * 0.002 * (1 - 0.7 * safe) * (lost + hurt > 0 ? 1 : 0); W.pop = Math.max(0, W.pop - dead); W.deaths += dead;
    W.dirty = true; W.dirtyZ = true; W.dirtyC = true;
    logW(W, `ICE-QUAKE near (${x}, ${y}): ${lost} buildings damaged, ${hurt} installations hurt. ${Math.round(dead)} dead.`, 'bad', { x, y });
    W.events.push({ kind: 'quake', at: { x, y }, r, month: W.month, msg: '' });
  }
  // the planet announces a flare: one month of warning
  function flareWarning(W, mag) { W.flareWarn = 1; W.flareMag = mag; W.alert = { type: 'flare', mag }; logW(W, `RADIATION ALERT: a flare reaches the planet next month (class ${mag.toFixed(0)}). Get people to shelter.`, 'bad'); W.events.push({ kind: 'flare', month: W.month, mag, msg: '' }); }
  function flareHit(W) {
    const env = W.env, mag = W.flareMag; W.alert = null;
    const exposed = W.pop * (env.open ? 1 : 0.18);                     // people outdoors in the open air, or the ones who work outside domes
    const rad = Math.min(0.3, 0.012 * mag * Math.max(0.15, env.rad));
    const shelter = Math.min(W.shelterCap, exposed);
    const dead = Math.max(0, exposed - shelter) * rad * (1 - 0.65 * W.cov.safe[cidx(48, 48)]) + Math.min(W.pop, shelter) * rad * 0.02 + (env.open ? 0 : W.pop * rad * 0.01);
    W.pop = Math.max(0, W.pop - dead); W.deaths += dead;
    if (dead > 1) logW(W, `The flare is over. ${Math.round(dead).toLocaleString('en-US')} people died; shelters held ${Math.round(shelter).toLocaleString('en-US')}.`, dead > W.pop * 0.01 ? 'bad' : 'warn');
    else logW(W, 'The flare is over. No one was lost.', 'good');
    return dead;
  }
  function repair(W, s) {                                                // the player pays to dispatch a crew
    const c = 80; if (W.bank.funds < c) return false;
    if (s.type === 'dome' && s.breach) { W.bank.funds -= c; s.breach = 1; return true; }
    if (s.off > 0) { W.bank.funds -= c; s.off = 0; s.hp = Math.max(s.hp, 0.7); W.dirty = true; return true; }
    return false;
  }

  /* ---------- advisors: concrete requests ---------- */
  // playtest r4: with 250,000 cr idle and every dome full, 'zone more housing inside a dome' sent the player round in circles; count the free dome ground
  function domeRoom(W) { let n = 0; for (let t = 0; t < NT; t++) if (W.dome[t] && !W.road[t] && !W.zone[t] && !W.stc[t] && !W.pow[t] && !W.pipe[t]) n++; return n; }
  function advise(W) {
    const out = [], A = (who, sev, text, at, key) => out.push({ who, sev, text, at: at || null, key });
    const find = (fn) => { for (let t = 0; t < NT; t++) if (fn(t)) return { x: t % N, y: (t / N) | 0 }; return null; };
    const lander = W.st.find(s => s.type === 'lander' && !s.gone), hub = lander ? { x: lander.cx, y: lander.cy } : { x: 48, y: 48 };
    if (W.alert && W.alert.type === 'flare') A('sec', 3, 'Radiation alert. A flare arrives next month. ' + (W.shelterCap >= W.pop * 0.5 ? 'Shelters will hold most of us.' : `Shelters hold only ${Math.round(W.shelterCap).toLocaleString('en-US')} of ${Math.round(W.pop).toLocaleString('en-US')}. Everyone else must dig in.`), hub, 'flare');
    for (const d of W.domes) if (d.breach) A('sec', 3, 'The dome is breached. Dispatch a crew from the structure panel, and keep a rescue station nearby.', { x: d.x, y: d.y }, 'breach' + d.k);
    for (const s of W.st) if (!s.gone && s.off > 0) A('eng', 3, `${STRUCT[s.type].name} is down for ${s.off} more months. Pay 80 cr for a crew, or add power from elsewhere.`, { x: s.cx, y: s.cy }, 'down' + s.id);
    if (W.power.dem > 0 && W.power.ratio < 0.95) A('eng', W.power.ratio < 0.6 ? 3 : 2, `Power is ${Math.round(W.power.ratio * 100)}% of demand. Build a reactor or a solar field and connect it with a power line.`, find(t => W.zb[t] && W.pwr[t] < 90), 'power');
    if (W.waterN.dem > 0 && W.waterN.ratio < 0.95 && W.st.some(q => !q.gone && q.type === 'water')) A('eng', W.waterN.ratio < 0.6 ? 3 : 2, `Water is ${Math.round(W.waterN.ratio * 100)}% of demand. ` + (noLake(W) ? WATER_FIX(W) : 'Build another water plant, best beside the lake or ice, and join it with a pipe.'), hub, 'waterlow');
    const noDome = !W.env.open && find(t => (W.zone[t] === 1 || W.zone[t] === 4 || W.zone[t] === 5) && W.zb[t] === 0 && (W.svc[t] & 7) === 7 && !(W.svc[t] & 8));
    if (noDome) A('eng', 2, 'Homes, labs and shops zoned here stand outside every live dome, so nobody will build them: the air is not breathable. Raise a pressure dome over them (it needs power, a pipe and an oxygen plant), or zone them inside the glass. Click here to see it.', noDome, 'nodome');
    const lineNear2 = (t) => { const x = t % N, y = (t / N) | 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(N - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(N - 1, x + 2); xx++) if (W.pow[yy * N + xx]) return true; return false; };
    const noPow = find(t => W.zone[t] && W.zb[t] === 0 && (W.svc[t] & 1) && !(W.svc[t] & 2) && !lineNear2(t));
    if (noPow) A('eng', 2, 'Some zoned land is out of reach of a power line (a line powers the tiles right beside it), so nothing will be built there. Click here to see it, then run a line next to it.', noPow, 'nopow');
    const noPipe = find(t => W.zb[t] && W.zone[t] !== 1 && W.wtr[t] < 60) || find(t => W.zb[t] && W.zone[t] === 1 && W.wtr[t] < 20);
    if (noPipe) A('eng', 2, 'Buildings here are dry. Lay a pipe from a water plant.', noPipe, 'dry');
    if (!W.st.some(s => !s.gone && s.type === 'water') && W.pop > 0) A('eng', 3, 'There is no water plant. Place one, ideally beside the lake or ice, and pipe it.', hub, 'nowater');
    if (!W.env.open && W.domes.length && W.airN.dem > 0 && W.airN.ratio < 0.9) A('eng', 3, 'The domes are short of air. Build an oxygen plant and join it to the pipes.', hub, 'air');
    if (W.foodRatio < 0.95) A('plan', 3, `Farms make ${Math.round(W.foodRatio * 100)}% of the food the town needs.` + (W.ration > 0 ? ` The landing ration covers the rest for about ${Math.max(1, Math.round(W.ration / Math.max(1, (1 - W.foodRatio) * W.pop)))} more months.` : '') + ' Zone farms beside a road, with power and water.', null, 'food');
    if (W.bank.funds > 6000 && W.month > 60) A('plan', 1, `${Math.round(W.bank.funds).toLocaleString('en-US')} cr are sitting in the treasury. Spend them: more homes and jobs, a clinic or school, a dome, a great work in the Planet view (second-generation reactors, a seed vault, orbital mirrors, a heat-pump grid), or found another settlement (the Found strip has the price).`, null, 'idlecash');
    if (W.pop > W.beds * 0.88 && W.beds > 0) A('plan', W.pop > W.beds * 0.95 ? 3 : 2, `Beds are ${Math.round(W.pop / W.beds * 100)}% full.` + (W.st.some(q => !q.gone && q.type === 'camp') ? ' The landing camp loses about 2% of its beds a year.' : '') + (!W.env.open && domeRoom(W) < 12 ? ' Every dome is full: build a pressure dome (999 cr) on open ground next to the town, then zone homes inside it.' : ` Zone more housing${W.env.open ? '' : ' inside a dome'} before people are left out.`), null, 'beds');
    else if (W.beds > 0 && W.month > 6 && W.pop > 500 && !W.zone.some(z => z === 1) && W.st.some(q => !q.gone && q.type === 'camp')) A('plan', 2, 'Everyone sleeps in the landing camp, and its beds wear out. Zone housing now (inside a dome) so there are homes before the camp is full.', null, 'beds0');
    if (W.stats.unemployment > 0.25) A('plan', 2, jobsLine(W), null, 'jobs');
    if (W.bank.funds < 150) A('plan', 2, 'The treasury is low. Raise taxes in the Budget, or stop building for a while.', null, 'cash');
    if (W.stats.health < 0.3 && W.pop > 2500) A('doc', W.disease ? 3 : 2, W.disease ? 'The outbreak is spreading. A clinic in the crowded blocks is the only cure.' : 'Most homes are beyond a clinic. Place one in the middle of the housing.', find(t => W.zb[t] && W.zone[t] === 1 && W.cov.health[cidx(t % N, (t / N) | 0)] < 0.15), 'clinic');
    if (W.stats.edu < 0.25 && W.pop > 5000) A('doc', 1, 'Taller blocks and labs need a school within 15 tiles.', find(t => W.zb[t] && W.zone[t] === 1 && W.cov.edu[cidx(t % N, (t / N) | 0)] < 0.1), 'school');
    { const lv = unrestLevel(W); if (lv >= 2) out.pri = 1; if (lv >= 1) A('sec', lv === 1 ? 2 : 3, unrestText(W), W.lastRiot && W.riotMonths > 0 ? { x: W.lastRiot.x, y: W.lastRiot.y } : find(t => W.zb[t] && W.cov.crime[cidx(t % N, (t / N) | 0)] > 0.35), 'unrest' + lv); }
    if (W.stats.poll > 0.35) A('doc', 2, 'Smoke from industry is sitting over the homes. Move housing, or put industry downwind.', find(t => W.zb[t] && W.zone[t] === 1 && W.cov.poll[cidx(t % N, (t / N) | 0)] > 0.4), 'smoke');
    if (W.pop > 2000 && W.shelterCap < W.pop * 0.3 && W.env.rad > 0.2) A('sec', 1, 'Flares will come. Shelters hold 4,000 each; today we could shelter ' + Math.round(W.shelterCap / Math.max(1, W.pop) * 100) + '% of us.', hub, 'shelter');
    if (W.env.open && W.domes.length) A('eng', 0, 'The air outside is breathable now. Domes are optional: you can zone homes anywhere.', hub, 'open');
    if (!out.length) A('plan', 0, 'All quiet. Keep zoning, and widen the roads of the district that grows fastest.', null, 'quiet');
    out.sort((a, b) => b.sev - a.sev || (b.who === 'sec' && out.pri ? 1 : 0) - (a.who === 'sec' && out.pri ? 1 : 0));
    return out;
  }

  /* ---------- a ready start, built with the same tools the player has ---------- */
  // a square street grid with power and pipes in the road tiles; returns the number of road tiles laid
  function grid(W, cx, cy, half, sp, free, utilities) {
    let n = 0; const lay = (x, y) => { if (setLine(W, 'road', x, y, free).ok) n++; if (utilities !== false) { setLine(W, 'pow', x, y, free); setLine(W, 'pipe', x, y, free); } };
    for (let k = -half; k <= half; k += sp) { for (let i = -half; i <= half; i++) { lay(cx + i, cy + k); lay(cx + k, cy + i); } }
    return n;
  }
  function seedBuild(W, t, z, l) { if (W.zb[t] || !W.zone[t]) return false; W.zb[t] = 1; W.zl[t] = l; W.zv[t] = (rnd(W) * 256) | 0; W.za[t] = 40; return true; }
  const STARTER_DOME_R = 14;       // TUNING: radius of the dome the landing party brings (a bought dome stays STRUCT.dome.r = 8). 14 covers every block of the starter town and its utilities
  function starter(W, kind) {
    kind = kind || 'standard';
    const free = true, cx = 48, cy = 48, B = (bx, by) => [cx + 5 * bx + 1, cy + 5 * by + 1];     // top-left tile of a 4 x 4 block
    grid(W, cx, cy, 10, 5, free);
    const put = (type, bx, by, ox, oy) => { const [x, y] = B(bx, by); return place(W, type, x + (ox || 0), y + (oy || 0), free); };
    const L = put('lander', 0, 0); if (L.ok) L.s.fixed = true;
    const camp = put('camp', -1, 0); if (camp.ok) camp.s.beds0 = Math.max(4000, Math.round(W.pop * 1.25));
    { const dm = place(W, 'dome', cx, cy, free); if (dm.ok) dm.s.r = STARTER_DOME_R; }          // the first dome is cut to fit the starter blocks (the 21 x 21 street grid has corners 13.4 tiles out)
    put('reactor', -2, -1); put('reactor', -2, -2); put('oxygen', -1, 1);
    // the water plant goes to the block nearest a lake or ice
    let bestB = [1, 1], bestS = -1;
    for (const [bx, by] of [[1, 1], [1, -1], [-1, 1], [1, 0], [0, 1], [-2, 1], [-2, 0], [0, -2], [-1, -2], [1, -2]]) { const [x, y] = B(bx, by); const sc = W.shore[ix(x + 1, y + 1)]; if (sc > bestS) { bestS = sc; bestB = [bx, by]; } }
    for (let k = 0; k < 2 && !put('water', bestB[0], bestB[1], 0, 0).ok; k++) bestB = [1, 1];
    put('water', bestB[0], bestB[1], 2, 2);
    put('clinic', 1, -1, 0, 0); put('school', 1, 0, 0, 0); put('rescue', 0, 1, 0, 0); put('shelter', 0, 1, 2, 2);
    const zoneBlock = (z, bx, by, test) => { const [x, y] = B(bx, by); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (!test || test(x + i, y + j)) zoneRect(W, z, x + i, y + j, x + i, y + j, free); };
    const inDome = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= 7.2;   // layout radius of the first zoned blocks (kept from the r = 8 dome: the zoned area is unchanged, the glass now covers all of it)
    zoneBlock(ZONE.housing, -1, -1, inDome); zoneBlock(ZONE.housing, 0, -1, inDome); zoneBlock(ZONE.commerce, 1, -1, inDome); zoneBlock(ZONE.commerce, 1, 0, inDome);
    zoneBlock(ZONE.farm, -2, 0); zoneBlock(ZONE.farm, -2, 1); zoneBlock(ZONE.farm, -1, -2);
    zoneBlock(ZONE.industry, 0, 1, (x, y) => !inDome(x, y)); zoneBlock(ZONE.industry, 1, 1); zoneBlock(ZONE.farm, 0, -2); zoneBlock(ZONE.research, 1, -2);
    recompute(W);
    // the first crews have already put up some buildings (seed buildings, not paid for)
    for (let t = 0; t < NT; t++) {
      const z = W.zone[t]; if (!z || W.zb[t] || !(W.svc[t] & 1) || !(W.svc[t] & 2) || !(W.svc[t] & 4)) continue;
      if (z === 2) seedBuild(W, t, z, 2); else if (z === 3) { if (rnd(W) < 0.7) seedBuild(W, t, z, 1); } else if (z === 5 && (W.svc[t] & 8)) seedBuild(W, t, z, 1); else if (z === 1 && (W.svc[t] & 8)) seedBuild(W, t, z, 1);
    }
    if (kind === 'lean') W.bank.funds = Math.min(W.bank.funds, 900);
    W.dirty = true; recompute(W); coverage(W); landvalue(W); aggregate(W);
    const pop0 = W.pop;                                           // the warm-up months below let people be born: the settlers who landed are exactly the number asked for (a Part II manifest of 4,884 started with 4,958)
    for (let m = 0; m < 6; m++) month(W, { events: false });
    W.pop = pop0; W.deaths = 0; W.born = 0; aggregate(W);
    W.log.length = 0; W.events.length = 0; W.zNew = []; W.zUp = []; logW(W, 'Landfall. The lander is down and the first blocks are up. The rest is yours.', 'info');
    return W;
  }

  /* ---------- readers for the picture ---------- */
  // overlay values per tile in 0..1 (or -1 where the layer has nothing to say)
  function overlayData(W, kind, out) {
    out = out || new Float32Array(NT);
    for (let t = 0; t < NT; t++) {
      const x = t % N, y = (t / N) | 0, c = cidx(x, y);
      let v = -1;
      switch (kind) {
        case 'lv': v = W.wet[t] ? -1 : W.cov.lv[c]; break;
        case 'pollution': v = W.wet[t] ? -1 : W.cov.poll[c]; break;
        case 'unrest': v = W.wet[t] ? -1 : clamp(W.cov.crime[c] * (0.4 + 1.6 * W.unrest) + 0.25 * W.unrest, 0, 1); break;   // the local crime, scaled by how hot the whole town is (round 7)
        case 'happy': v = W.wet[t] ? -1 : clamp(W.happy * 0.5 + W.cov.lv[c] * 0.6 - W.cov.crime[c] * 0.4 - W.cov.poll[c] * 0.4 + 0.1, 0, 1); break;
        case 'power': v = (W.pow[t] || W.zb[t] || W.stc[t]) ? W.pwr[t] / 255 : (W.zone[t] ? 0 : -1); break;
        case 'water': v = (W.pipe[t] || W.zb[t] || W.stc[t]) ? W.wtr[t] / 255 : (W.zone[t] ? 0 : -1); break;
        case 'air': v = (W.pipe[t] || W.zb[t]) ? (W.svc[t] & 16 ? 1 : (W.svc[t] & 8 ? 0.4 : 0)) : -1; break;
      }
      out[t] = v;
    }
    return out;
  }
  // playtest r4: a town stepped in the background for years can show networks that are out of date (Water 0% with a working plant) until a recompute; opening a town re-reads them
  function refresh(W) { W.dirty = true; recompute(W); coverage(W); landvalue(W); aggregate(W); W.dirty = false; return W; }
  const stats = (W) => ({ ration: W.ration > 0 ? W.ration / Math.max(1, W.pop) : 0, pop: W.pop, beds: W.beds, jobs: W.jobs, workers: W.workers, food: W.foodRatio, power: W.power.ratio, water: W.waterN.ratio, air: W.airN.ratio, happy: W.happy, funds: W.bank.funds, net: W.lastNet, ind: W.ind, know: W.know, built: W.built.slice(), tiles: W.tiles.slice(), demand: W.demand.slice(), unemployment: W.stats.unemployment, lv: W.stats.lv, crime: W.stats.crime, unrest: W.unrest, strike: W.strike, poll: W.stats.poll, reach: W.reach, shelter: W.shelterCap });
  function describe(W, x, y) {
    if (!inb(x, y)) return null; const t = ix(x, y), c = cidx(x, y), f = W.svc[t];
    const o = { x, y, zone: W.zone[t] ? ZONE_NAMES[W.zone[t]] : '', level: W.zb[t] ? W.zl[t] : 0, road: !!W.road[t], pow: W.pwr[t] / 255, wtr: W.wtr[t] / 255, lv: W.cov.lv[c], poll: W.cov.poll[c], crime: W.cov.crime[c], health: W.cov.health[c], edu: W.cov.edu[c], safe: W.cov.safe[c], lit: !!(f & 2), press: !!(f & 8), wet: !!W.wet[t], dome: !!W.dome[t], struct: W.stc[t] ? W.st[W.stc[t] - 1] : null, slope: W.slope[t] };
    return o;
  }

  /* ---------- save and load (layers as run-length text; terrain is made again from the seed) ---------- */
  const RLE = (a) => { const o = []; let p = a[0], n = 1; for (let i = 1; i < a.length; i++) { if (a[i] === p && n < 65000) n++; else { o.push(p, n); p = a[i]; n = 1; } } o.push(p, n); return o; };
  const UNRLE = (r, a) => { let k = 0; for (let i = 0; i < r.length; i += 2) for (let j = 0; j < r[i + 1]; j++) a[k++] = r[i]; return a; };
  function serialize(W) {
    const o = {}; const skip = new Set(['H', 'slope', 'ground', 'wet', 'shore', 'road', 'pow', 'pipe', 'zone', 'zb', 'zl', 'zv', 'za', 'zbad', 'stc', 'dome', 'svc', 'pwr', 'wtr', 'air', 'cov', 'zl_list', 'pcomp', 'events', 'bank', 'zNew', 'zUp', 'ore']);
    for (const k in W) if (!skip.has(k) && typeof W[k] !== 'function') o[k] = W[k];
    o.st = W.st.map(s => { const q = {}; for (const k in s) if (!['net', 'pnet', 'pr', 'wr', 'ar', 'wout', 'aout', 'powered', 'live', 'water', 'i'].includes(k) || k === 'i') q[k] = s[k]; return q; });
    o.domes = [];
    o.layers = { road: RLE(W.road), pow: RLE(W.pow), pipe: RLE(W.pipe), zone: RLE(W.zone), zb: RLE(W.zb), zl: RLE(W.zl), zv: RLE(W.zv), za: RLE(W.za), zbad: RLE(W.zbad) };
    o.stc = null;
    return o;
  }
  function deserialize(o, bank) {
    const W = create({ seed: o.seed, name: o.name, cell: o.cell, site: o.site, env: o.env, bank: bank || { funds: 0 } });
    const skip = new Set(['layers', 'st', 'domes', 'stc']);
    for (const k in o) if (!skip.has(k)) W[k] = o[k];
    W.bank = bank || { funds: 0 }; W.events = [];
    for (const k of ['road', 'pow', 'pipe', 'zone', 'zb', 'zl', 'zv', 'za', 'zbad']) UNRLE(o.layers[k], W[k]);
    W.st = []; W.domes = []; W.stc.fill(0);
    for (const s of o.st) { W.st.push(s); s.i = W.st.length - 1; if (s.gone) continue; if (s.type === 'dome') W.domes.push(s); else for (const [fx, fy] of footprint(s.type, s.x, s.y)) W.stc[ix(fx, fy)] = W.st.length; }
    W.cov = { health: new Float32Array(NCT), edu: new Float32Array(NCT), safe: new Float32Array(NCT), poll: new Float32Array(NCT), lv: new Float32Array(NCT), crime: new Float32Array(NCT), happy: new Float32Array(NCT) };
    W.zl_list = [[], [], [], [], [], []]; W.dirty = W.dirtyZ = W.dirtyC = true; W.sinceCov = 99;
    recompute(W); coverage(W); landvalue(W); aggregate(W);
    return W;
  }

  const API = { noLake, N, NT, G, OFF, NC, ZONE, ZONE_NAMES, ZS, STRUCT, COST, ADVISORS, create, genTerrain, hAt, hAtV, buildable, canLine, setLine, runTiles, pathTiles, lineQuote, lineBuild, canZone, zoneRect, zoneQuote,
    DENS, densOf, densCost, SIZE, sizeX, AGE, CIVIC, DENS_UP, SPEC, specOf, RATION_MONTHS, refresh, footprint, canPlace, canPlaceAt, place, bulldoze, bulldozeRect, removeStruct, month, recompute, coverage, landvalue, aggregate, flareWarning, repair, advise, starter, grid, seedBuild, overlayData, stats, describe, serialize, deserialize,
    cidx, ix, inb, structCost, solarFactor, rnd, logW, rebuildDomeMask, UNREST, unrestLevel, jobsWait, jobsLine, unrestWhy, unrestText, setCurfew, arrest, arrestCost, riot, pains, STARTER_DOME_R, WORKER_SHARE, domePop, mulberry };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Settle = API;
})(typeof window !== 'undefined' ? window : globalThis);
