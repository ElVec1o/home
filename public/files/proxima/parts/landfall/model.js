/*
 * PROXIMA — Part III planet model (prototype)
 *
 * A deliberately simple, coupled model of a tidally locked planet around a red dwarf.
 *  - Geometry: bands of angular distance theta from the SUBSTELLAR point (0..180 deg) x azimuth sectors.
 *    A tidally locked planet is symmetric about the star-planet axis, so climate is a 1-D energy balance in theta.
 *  - Climate: absorbed starlight - outgoing IR (grey greenhouse) + diffusive heat transport (atmosphere + ocean).
 *  - Feedbacks: ice-albedo, water-vapour greenhouse, substellar cloud deck, CO2 cold-trapping on the night side,
 *    carbonate-silicate weathering, flare-driven atmospheric stripping, biology -> O2 and CO2 drawdown.
 *  - Player levers: "programs" (flows), a magnetic shield project, and orbital surveys (knowledge).
 *
 * All numbers are game-scale approximations, not research-grade physics. See GAME_DESIGN.md.
 */
(function (root) {
  'use strict';

  const SIGMA = 5.670374e-8;
  const MIRROR_GAIN = 0.035;      // TUNING: each orbital mirror array adds 3.5% to the light the world takes in
  const HEAT_PUMP_W = 22;         // TUNING: W/m2 each heat-pump grid level moves into the terminator ring (a band about 0.45 rad wide around 83 degrees from the star)
  const S0 = 885;                 // W/m2, ~65% of Earth's insolation
  const NB = 36, NS = 72, NC = NB * NS;
  const DTH = Math.PI / NB;
  const TWO_PI = Math.PI * 2;

  const THETA = new Float64Array(NB);
  const SIN_I = new Float64Array(NB);
  const SIN_H = new Float64Array(NB + 1);
  const COSAVG = new Float64Array(NB);
  const WBAND = new Float64Array(NB);     // area weight of ONE cell in band b (sums to 1 over all cells)
  (function init() {
    let tot = 0;
    for (let i = 0; i <= NB; i++) SIN_H[i] = Math.sin(i * DTH);
    for (let i = 0; i < NB; i++) {
      THETA[i] = (i + 0.5) * DTH;
      SIN_I[i] = Math.sin(THETA[i]);
      const lo = i * DTH, hi = Math.min((i + 1) * DTH, Math.PI / 2);
      const area = Math.cos(i * DTH) - Math.cos((i + 1) * DTH);
      COSAVG[i] = lo >= Math.PI / 2 ? 0 : ((Math.sin(hi) ** 2 - Math.sin(lo) ** 2) / 2) / area;
      tot += SIN_I[i] * NS;
    }
    for (let i = 0; i < NB; i++) WBAND[i] = SIN_I[i] / tot;
  })();

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash3(x, y, z, seed) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 144665);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, z, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const l = (a, b, t) => a + (b - a) * t;
    const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, seed);
    return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
             l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  function terrain(x, y, z, seed) {
    let a = 0, amp = 0.55, f = 2.0, norm = 0;
    for (let o = 0; o < 5; o++) { a += amp * vnoise(x * f, y * f, z * f, seed + o * 17); norm += amp; amp *= 0.5; f *= 2.05; }
    return a / norm;
  }

  /* ---------------- Planet presets: the hidden "Truth Seed" ---------------- */
  const PRESETS = {
    sheltered: { name: 'Sheltered Ocean', blurb: 'Decent magnetic field, lots of water, modest atmosphere. The kind world.',
      pN2: 0.80, pCO2: 0.12, W: 0.75, field: 0.60, flare: 1.0, volc: 1.0, sink: 0.10 },
    lost:      { name: 'Lost Ocean', blurb: 'Water-rich but no magnetic field: the star is stripping the air away.',
      pN2: 0.45, pCO2: 0.04, W: 0.50, field: 0.02, flare: 1.3, volc: 0.8, sink: 0.10 },
    thin:      { name: 'Thin & Dry', blurb: 'Little air, little water, weak field. Slow and hard.',
      pN2: 0.15, pCO2: 0.03, W: 0.12, field: 0.15, flare: 1.4, volc: 1.0, sink: 0.12 },
    bare:      { name: 'Bare Rock', blurb: 'Almost no atmosphere, scorched by flares. Very hard.',
      pN2: 0.01, pCO2: 0.004, W: 0.04, field: 0.05, flare: 1.8, volc: 1.2, sink: 0.12 },
    random:    { name: 'Random (within observed bounds)', blurb: 'Rolled from the seed.' },
  };

  function rollRandom(rng) {
    return {
      pN2: 0.02 + rng() ** 1.5 * 1.2, pCO2: 0.004 + rng() ** 2 * 0.25, W: 0.04 + rng() * 0.9,
      field: rng() < 0.4 ? rng() * 0.1 : rng() * 0.8, flare: 0.9 + rng() * 1.0, volc: 0.6 + rng() * 0.8, sink: 0.08 + rng() * 0.08,
    };
  }

  /* ---------------- Player programs ---------------- */
  const PROGRAMS = {
    ghg:  { label: 'Greenhouse-gas factories', desc: 'Engineered fluorocarbons. Strong, long-lived warming.', cost: 8,  max: 4 },
    co2:  { label: 'Volatile release (CO₂)', desc: 'Vent CO₂ from carbonates and buried volatiles.', cost: 6,  max: 4 },
    n2:   { label: 'Nitrogen import', desc: 'Ammonia from outer bodies, split to N₂. Raises pressure.', cost: 8,  max: 4 },
    ice:  { label: 'Ice import', desc: 'Capture comets and bring water down.', cost: 10, max: 4 },
    seed: { label: 'Far-red microbe seeding', desc: 'Seed engineered phototrophs into liquid water. They make O₂.', cost: 5,  max: 4 },
    dust: { label: 'Dark dust on night-side ice', desc: 'Lowers ice albedo so the ice melts and warms.', cost: 6,  max: 4 },
  };
  const SHIELD_TIERS = [
    { name: 'None', cost: 0, value: 0 },
    { name: 'L1 deflector (prototype)', cost: 300, value: 0.45 },
    { name: 'L1 deflector (full)', cost: 900, value: 0.78 },
    { name: 'L1 deflector + ring', cost: 2200, value: 0.93 },
  ];
  const SURVEY_COST = [150, 300, 600];
  const SURVEY_UNCERTAINTY = [0.55, 0.28, 0.1, 0];

  /* ---------------- Creation ---------------- */
  function create(presetKey, seed) {
    seed = (seed >>> 0) || 1;
    const rng = mulberry32(seed);
    let truth = Object.assign({}, PRESETS[presetKey] || PRESETS.sheltered);
    if (presetKey === 'random') truth = Object.assign(truth, rollRandom(rng));
    const S = {
      seed, presetKey, truth, rngState: (seed ^ 0x9e3779b9) | 0,
      year: 0,
      pN2: truth.pN2, pCO2: truth.pCO2, pO2: 0, ghg: 0, W: truth.W, co2ice: 0, o2sink: truth.sink,
      artShield: 0, shieldTier: 0, shieldProgress: 0, dust: 0,
      ip: 200, income: 20, survey: 0,
      levels: { ghg: 0, co2: 0, n2: 0, ice: 0, seed: 0, dust: 0 },
      works: { reactor: 0, vault: 0, mirror: 0, heat: 0 },                      // great works bought with credits (colony.js WORKS); mirror and heat act on the climate below
      buildingShield: false, efficiency: 1,
      T: new Float64Array(NB).fill(230),
      bio: new Float32Array(NC),
      elev: new Float32Array(NC),
      rankFrac: new Float32Array(NC),
      cellT: new Float32Array(NC),
      cellType: new Uint8Array(NC),   // 0 land, 1 liquid water, 2 ice, 3 snow-covered land
      hab: new Uint8Array(NC),        // 0 none, 1 domed, 2 open-air
      log: [], hist: [], diag: {},
      nextFlare: 0, flareNow: 0, goalYears: 0, won: false,
      estOffsets: { field: rng() * 2 - 1, flare: rng() * 2 - 1, W: rng() * 2 - 1, volc: rng() * 2 - 1, ptot: rng() * 2 - 1 },
    };
    S.rng = function () {   // resumable stream: its state lives in S.rngState so a save can restore it
      const a = (S.rngState = (S.rngState + 0x6D2B79F5) | 0);
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // terrain on the sphere (planet frame: x = substellar axis)
    for (let b = 0; b < NB; b++) {
      for (let s = 0; s < NS; s++) {
        const th = THETA[b], ph = (s + 0.5) / NS * TWO_PI;
        S.elev[b * NS + s] = terrain(Math.cos(th) * 1.3, Math.sin(th) * Math.cos(ph) * 1.3, Math.sin(th) * Math.sin(ph) * 1.3, seed);
      }
    }
    // rank by elevation, area-weighted cumulative fraction (so cover fraction f floods the lowest f of the surface)
    const order = Array.from({ length: NC }, (_, i) => i).sort((a, b) => S.elev[a] - S.elev[b]);
    let cum = 0;
    for (const c of order) { cum += WBAND[(c / NS) | 0]; S.rankFrac[c] = cum; }
    S.nextFlare = 6 + rng() * 25 / truth.flare;
    for (let i = 0; i < 40; i++) climate(S);
    classify(S, S.T, true);
    diagnose(S);
    logMsg(S, `Landfall. Orbit established above ${truth.name}. Surveys and programs are available.`);
    return S;
  }

  function logMsg(S, msg, kind) { S.log.push({ year: S.year, msg, kind: kind || 'info' }); if (S.log.length > 200) S.log.shift(); }

  /* ---------------- Climate ---------------- */
  function frostCO2(pBar) {            // CO2 frost point, Clausius-Clapeyron from the triple point
    const p = Math.max(pBar, 1e-7);
    return 1 / (1 / 216.6 - Math.log(p / 5.18) / 3122);
  }
  function shieldTotal(S) { return 1 - (1 - S.truth.field) * (1 - S.artShield); }

  // classifies every cell for temperature T[] (band temps). Writes cell arrays if write==true.
  // returns per-band stats.
  function classify(S, T, write) {
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    const cover = Math.min(1, S.W);
    const canLiquid = ptot > 0.006;
    const alb = new Float64Array(NB), fLiq = new Float64Array(NB), fIce = new Float64Array(NB);
    let oceanLiq = 0;
    for (let b = 0; b < NB; b++) {
      let aSum = 0, liq = 0, ice = 0;
      for (let s = 0; s < NS; s++) {
        const c = b * NS + s;
        const water = S.rankFrac[c] < cover;
        const e = S.elev[c];
        const Tc = T[b] + (water ? 0 : -8 * (e - 0.5));
        const bio = S.bio[c];
        let a, type;
        if (water) {
          if (Tc > 273.15 && canLiquid) { a = 0.07 + 0.08 * bio; type = 1; liq++; }
          else { a = 0.58 - 0.33 * S.dust; type = 2; ice++; }
        } else if (Tc < 268 && S.W > 0.03) { a = 0.52 - 0.33 * S.dust; type = 3; }
        else { a = 0.24 * (1 - bio) + 0.13 * bio; type = 0; }
        aSum += a;
        if (write) { S.cellT[c] = Tc; S.cellType[c] = type; }
      }
      alb[b] = aSum / NS; fLiq[b] = liq / NS; fIce[b] = ice / NS;
      oceanLiq += liq / NS * SIN_I[b];
    }
    let sinSum = 0; for (let b = 0; b < NB; b++) sinSum += SIN_I[b];
    return { alb, fLiq, fIce, oceanLiqFrac: oceanLiq / sinSum, ptot };
  }

  function climate(S) {
    const wk = S.works || { mirror: 0, heat: 0 };
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    const gScale = ptot < 0.004 ? 0 : Math.min(1, ptot / 0.2);
    const tauCO2 = 0.15 * Math.pow(Math.max(S.pCO2, 1e-6) / 4e-4, 0.3);
    const tauG = 1.2 * (1 - Math.exp(-S.ghg / 1.5));
    let T = Float64Array.from(S.T);
    const lo = new Float64Array(NB), di = new Float64Array(NB), up = new Float64Array(NB), rhs = new Float64Array(NB);
    for (let iter = 0; iter < 6; iter++) {
      const st = classify(S, T, false);
      const D = 1.6 * Math.pow(ptot, 0.7) + 0.6 * st.oceanLiqFrac;
      for (let b = 0; b < NB; b++) {
        const wet = Math.min(1, st.fLiq[b] + 0.15 * st.fIce[b]);
        const tauH = Math.min(1.5, 0.7 * wet * Math.exp((T[b] - 288) / 18));
        const tau = gScale * (tauCO2 + tauG + tauH);
        const cloud = 0.34 * Math.exp(-Math.pow(THETA[b] / 0.8, 2)) * Math.min(1, st.fLiq[b] * 1.5) * Math.min(1, ptot / 0.3);
        const A = Math.min(0.85, st.alb[b] + cloud * (1 - st.alb[b]));
        const absorbed = S0 * (1 + MIRROR_GAIN * wk.mirror) * (1 - A) * COSAVG[b] + HEAT_PUMP_W * wk.heat * Math.exp(-Math.pow((THETA[b] - 1.45) / 0.45, 2));
        const T0 = Math.max(T[b], 20);
        const k = 1 + 0.75 * tau;
        const olr0 = SIGMA * T0 ** 4 / k, sl = 4 * SIGMA * T0 ** 3 / k;
        const aL = D * SIN_H[b] / (SIN_I[b] * DTH * DTH);
        const aU = D * SIN_H[b + 1] / (SIN_I[b] * DTH * DTH);
        lo[b] = -aL; up[b] = -aU; di[b] = sl + aL + aU;
        rhs[b] = absorbed - olr0 + sl * T0;
      }
      // Thomas algorithm
      const cp = new Float64Array(NB), dp = new Float64Array(NB);
      cp[0] = up[0] / di[0]; dp[0] = rhs[0] / di[0];
      for (let i = 1; i < NB; i++) {
        const m = di[i] - lo[i] * cp[i - 1];
        cp[i] = up[i] / m; dp[i] = (rhs[i] - lo[i] * dp[i - 1]) / m;
      }
      const Tn = new Float64Array(NB);
      Tn[NB - 1] = dp[NB - 1];
      for (let i = NB - 2; i >= 0; i--) Tn[i] = dp[i] - cp[i] * Tn[i + 1];
      for (let i = 0; i < NB; i++) T[i] = Math.max(20, T[i] + 0.7 * (Tn[i] - T[i]));
    }
    for (let i = 0; i < NB; i++) S.T[i] = S.T[i] + 0.4 * (T[i] - S.T[i]);   // thermal inertia
  }

  /* ---------------- Radiation ---------------- */
  function radiation(S) {
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    const shield = shieldTotal(S);
    const particle = S.truth.flare * (1 - shield) * Math.exp(-ptot / 0.35);
    const ozone = 1 - Math.exp(-S.pO2 / 0.012);
    const uv = 1 - 0.92 * ozone;
    return { particle, uv, index: particle * 0.8 + uv * 0.6, ozone, shield };
  }

  /* ---------------- Habitability ---------------- */
  function evalHab(S, rad) {
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    const openAtm = ptot >= 0.5 && S.pO2 >= 0.15 && S.pO2 <= 0.4 && S.pCO2 < 0.01 && rad.index < 0.35;
    let open = 0, dome = 0, land = 0;
    for (let c = 0; c < NC; c++) {
      const t = S.cellType[c], T = S.cellT[c];
      const w = WBAND[(c / NS) | 0];
      let h = 0;
      if (t === 0 || t === 3) {
        land += w;
        if (openAtm && T >= 268 && T <= 312 && t === 0) h = 2;
        else if (T >= 225 && T <= 335) h = 1;
      }
      S.hab[c] = h;
      if (h === 2) open += w; else if (h === 1) dome += w;
    }
    return { open, dome, land, openAtm };
  }

  /* ---------------- One game year ---------------- */
  function step(S) {
    S.year++;
    const t = S.truth;

    // --- programs & budget ---
    let upkeep = 0;
    for (const k in PROGRAMS) upkeep += PROGRAMS[k].cost * S.levels[k];
    const shieldSpend = S.buildingShield && S.shieldTier < 3 ? 40 : 0;
    const budget = S.ip + S.income;
    S.efficiency = upkeep > 0 ? Math.min(1, Math.max(0, (budget - shieldSpend) / upkeep)) : 1;
    S.ip = Math.max(0, budget - upkeep * S.efficiency);
    const e = S.efficiency, L = S.levels;
    S.ghg += 0.03 * L.ghg * e; S.pCO2 += 0.004 * L.co2 * e; S.pN2 += 0.006 * L.n2 * e;
    S.W = Math.min(1.2, S.W + 0.003 * L.ice * e); S.dust = Math.min(1, S.dust + 0.02 * L.dust * e);
    if (S.buildingShield && S.shieldTier < 3) {
      const next = SHIELD_TIERS[S.shieldTier + 1];
      const pay = Math.min(40, S.ip, next.cost - S.shieldProgress);
      S.ip -= pay; S.shieldProgress += pay;
      if (S.shieldProgress >= next.cost - 1e-6) {
        S.shieldTier++; S.shieldProgress = 0; S.artShield = SHIELD_TIERS[S.shieldTier].value;
        logMsg(S, `Magnetic shield complete: ${SHIELD_TIERS[S.shieldTier].name}.`, 'good');
        if (S.shieldTier >= 3) S.buildingShield = false;
      }
    }
    S.ghg *= 0.998; S.dust *= 0.99;
    if (L.seed > 0 && e > 0) {
      let placed = 0, tries = 0;
      const want = Math.round(25 * L.seed * e);
      while (placed < want && tries < 600) {
        tries++;
        const c = (S.rng() * NC) | 0;
        if (S.cellType[c] === 1 && S.bio[c] < 0.02) { S.bio[c] = 0.08; placed++; }
      }
    }

    // --- flares & stripping ---
    S.flareNow = 0;
    if (S.year >= S.nextFlare) {
      S.flareNow = 5 + S.rng() * 20;
      S.nextFlare = S.year + 8 + (-Math.log(1 - S.rng())) * 35 / t.flare;
    }
    const shield = shieldTotal(S);
    const strip = Math.min(0.2, 0.0015 * t.flare * (1 - shield) * (1 + S.flareNow));
    S.pN2 *= 1 - strip; S.pCO2 *= 1 - strip; S.pO2 *= 1 - strip; S.W *= 1 - strip * 0.15;
    const rad0 = radiation(S);
    if (S.flareNow > 0) {
      const hit = Math.min(0.9, 0.02 * S.flareNow * rad0.index);
      for (let c = 0; c < NC; c++) { const mar = S.cellType[c] === 1 ? 0.12 : 1; S.bio[c] *= 1 - hit * mar; }
      logMsg(S, `SUPERFLARE (x${S.flareNow.toFixed(0)}). Atmosphere stripped ${(strip * 100).toFixed(1)}%; surface biomass hit.`, 'bad');
    }

    // --- climate ---
    climate(S);
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    classify(S, S.T, true);

    // --- CO2 cold trap, weathering, outgassing ---
    const Tf = frostCO2(S.pCO2);
    let fCold = 0;
    for (let c = 0; c < NC; c++) if (S.cellT[c] < Tf) fCold += WBAND[(c / NS) | 0];
    if (fCold > 0 && S.pCO2 > 1e-6) { const d = S.pCO2 * Math.min(0.5, 0.1 * fCold); S.pCO2 -= d; S.co2ice += d; }
    if (S.co2ice > 0) { const d = Math.min(S.co2ice, S.co2ice * 0.06 * Math.max(0, 1 - 3 * fCold)); S.co2ice -= d; S.pCO2 += d; }
    let liqLand = 0, liqOcean = 0;
    for (let c = 0; c < NC; c++) {
      const ty = S.cellType[c], w = WBAND[(c / NS) | 0];
      if (ty === 1) liqOcean += w; else if (ty === 0 && S.cellT[c] > 273) liqLand += w;
    }
    const moist = Math.min(1, liqOcean * 5);
    S.pCO2 += 3e-6 * t.volc;
    S.pCO2 = Math.max(0, S.pCO2 - 8e-5 * (liqLand * moist + 0.5 * liqOcean) * Math.pow(Math.max(S.pCO2, 1e-6), 0.4));

    // --- biology ---
    const rad = radiation(S);
    const co2f = S.pCO2 / (S.pCO2 + 0.0005);
    const newBio = new Float32Array(NC);
    let prod = 0, bioTot = 0;
    for (let b = 0; b < NB; b++) {
      const light = THETA[b] < 1.66 ? 0.25 + 0.75 * Math.max(0, Math.cos(THETA[b])) : 0;
      for (let s = 0; s < NS; s++) {
        const c = b * NS + s, w = WBAND[b];
        const ty = S.cellType[c], T = S.cellT[c], bio = S.bio[c];
        const marine = ty === 1, land = ty === 0;
        const canLive = marine || (land && moist > 0.05);
        // neighbours (azimuth wrap, band edges)
        let nb = S.bio[b * NS + (s + 1) % NS] + S.bio[b * NS + (s + NS - 1) % NS];
        let cnt = 2;
        if (b > 0) { nb += S.bio[(b - 1) * NS + s]; cnt++; }
        if (b < NB - 1) { nb += S.bio[(b + 1) * NS + s]; cnt++; }
        let v = bio + 0.04 * (nb / cnt - bio);
        if (canLive) {
          const tf = Math.exp(-Math.pow((T - 295) / 28, 2));
          const cap = tf * light * co2f * (land ? moist : 1);
          const uvStress = rad.uv * (marine ? 0.03 : 0.22) + rad.particle * (marine ? 0.01 : 0.1);
          v += 0.18 * cap * v * (1 - v) - 0.03 * uvStress * v * 4;
          if (T < 255 || T > 338) v -= 0.15 * v;
          prod += w * v * cap;
        } else v *= 0.7;
        v = Math.max(0, Math.min(1, v));
        if (v < 0.002) v = 0;
        newBio[c] = v; bioTot += w * v;
      }
    }
    S.bio = newBio;
    let dO2 = 0.03 * prod;
    dO2 = Math.min(dO2, S.pCO2 * 0.5);
    S.pCO2 -= dO2;
    if (S.o2sink > 0) { const sunk = Math.min(S.o2sink, dO2 * 0.9); S.o2sink -= sunk; S.pO2 += dO2 - sunk; }
    else S.pO2 += dO2;

    // --- diagnostics & income ---
    diagnose(S);
    if (!S.colony) {   // planet-only mode (no colony layer): a placeholder income and the old goal
      S.income = 20 + 0.05 * S.year + 30 * S.diag.domeFrac + 120 * S.diag.openFrac;
      if (S.diag.openOfLand >= 0.35) S.goalYears++; else S.goalYears = Math.max(0, S.goalYears - 1);
      if (!S.won && S.goalYears >= 20) { S.won = true; logMsg(S, 'The world holds. Open-air settlement is stable across a third of the land. LANDFALL COMPLETE.', 'good'); }
    }
    return S;
  }

  function diagnose(S) {
    const ptot = S.pN2 + S.pCO2 + S.pO2;
    const rad = radiation(S);
    const hab = evalHab(S, rad);
    let day = 0, dayW = 0, term = 0, termW = 0, night = 0, nightW = 0, glob = 0, ice = 0, liq = 0, bio = 0;
    for (let b = 0; b < NB; b++) {
      const w = SIN_I[b];
      glob += S.T[b] * w;
      if (THETA[b] < 1.4) { day += S.T[b] * w; dayW += w; }
      else if (THETA[b] < 1.75) { term += S.T[b] * w; termW += w; }
      else { night += S.T[b] * w; nightW += w; }
    }
    let sw = 0; for (let b = 0; b < NB; b++) sw += SIN_I[b];
    for (let c = 0; c < NC; c++) {
      const w = WBAND[(c / NS) | 0];
      if (S.cellType[c] === 1) liq += w; else if (S.cellType[c] === 2) ice += w;
      bio += S.bio[c] * w;
    }
    const d = {
      ptot, rad, Tglob: glob / sw, Tday: day / dayW, Tterm: term / termW, Tnight: night / nightW,
      frost: frostCO2(S.pCO2), liqFrac: liq, iceFrac: ice, bioMean: bio,
      openFrac: hab.open, domeFrac: hab.dome, landFrac: hab.land, openAtm: hab.openAtm,
      openOfLand: hab.land > 0 ? hab.open / hab.land : 0, domeOfLand: hab.land > 0 ? hab.dome / hab.land : 0,
      shield: rad.shield,
    };
    S.diag = d;
    if (S.year % 1 === 0) {
      S.hist.push({ y: S.year, Tn: d.Tnight, Tt: d.Tterm, Td: d.Tday, p: ptot, o2: S.pO2, co2: S.pCO2, open: d.openOfLand, bio: d.bioMean });
      if (S.hist.length > 1500) S.hist.shift();
    }
    const stage = d.openOfLand >= 0.6 ? 'Home' : d.openOfLand >= 0.35 ? 'World' : d.openOfLand >= 0.08 ? 'Settlement' : 'Foothold';
    d.rank = stage;
  }

  /* ---------------- Knowledge (survey) ---------------- */
  function estimate(S, key) {
    const truth = key === 'ptot' ? S.truth.pN2 + S.truth.pCO2 : S.truth[key];
    const u = SURVEY_UNCERTAINTY[S.survey];
    const off = S.estOffsets[key] || 0;
    const half = key === 'field' ? u * 0.5 : truth * u;
    const centre = truth + off * half * 0.6;
    return { lo: Math.max(0, centre - half), hi: centre + half, exact: u === 0, truth };
  }
  function buySurvey(S) {
    if (S.survey >= 3) return false;
    const c = SURVEY_COST[S.survey];
    if (S.ip < c) return false;
    S.ip -= c; S.survey++;
    logMsg(S, `Orbital survey level ${S.survey} complete. Estimates tightened.`, 'good');
    return true;
  }

  const API = { create, step, estimate, buySurvey, frostCO2, shieldTotal, radiation, PRESETS, PROGRAMS, SHIELD_TIERS, SURVEY_COST,
    NB, NS, NC, DTH, THETA, SIN_I, WBAND, S0, SIGMA };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PlanetModel = API;
})(typeof window !== 'undefined' ? window : globalThis);
