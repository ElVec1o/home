// Bots for the headless tests: what a person does with the mouse, through the same API. No DOM.
const M = require('./model.js');
const Sx = require('./settle.js');
const C = require('./colony.js');
const Pl = require('./plans.js');
const YEARS = 400;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* =====================================================================================================
   The mayor bot: what a person does with the mouse, once a year, in one settlement.
   It lays a street grid (road + power line + pipe in the same tiles), puts utilities and services in the
   blocks, domes where the air is closed, and paints zones by demand. It never cheats: every action is an API call with a cost.
   ===================================================================================================== */
const B = (bx, by) => [48 + 5 * bx + 1, 48 + 5 * by + 1];
function blockUsable(W, bx, by) {
  const [x0, y0] = B(bx, by);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = x0 + i, y = y0 + j; if (!Sx.inb(x, y)) return false; const t = Sx.ix(x, y);
    if (!Sx.buildable(W, x, y) || W.stc[t] || W.zb[t] || W.zone[t] || W.road[t]) return false;
  }
  return true;
}
const blockDomed = (W, bx, by) => { const [x0, y0] = B(bx, by); let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (W.dome[Sx.ix(x0 + i, y0 + j)]) n++; return n >= 10; };
function blocksByDistance(R) { const out = []; for (let by = -R; by < R; by++) for (let bx = -R; bx < R; bx++) out.push([bx, by, Math.hypot(bx + 0.5, by + 0.5)]); return out.sort((a, b) => a[2] - b[2]); }
const count = (W, type) => W.st.filter(s => !s.gone && s.type === type).length;

function mayor(S, W, o) {
  o = o || {};
  const open = W.env.open, bot = W.bot = W.bot || { R: 2 };
  if (W.lost) return;
  const funds = () => W.bank.funds;
  const roadsLaid = () => W.nRoad || 0;
  const blocks = blocksByDistance(bot.R + 1);
  const free = blocks.filter(([bx, by]) => blockUsable(W, bx, by));
  const placeInBlock = (type) => {
    const sz = Sx.STRUCT[type].w;
    for (const [bx, by] of free) {
      if (!blockUsable(W, bx, by) || (type === 'oxygen' && false)) continue;
      const [x, y] = B(bx, by);
      if (Sx.place(W, type, x, y).ok) return true;
    }
    return false;
  };
  const zoneIn = (z, needDome) => {
    const list = (!needDome && !open) ? free.slice().sort((a, b) => (blockDomed(W, a[0], a[1]) ? 1 : 0) - (blockDomed(W, b[0], b[1]) ? 1 : 0)) : free;   // keep dome room for living zones
    for (const [bx, by] of list) {
      if (!blockUsable(W, bx, by)) continue;
      if (needDome && !open && !blockDomed(W, bx, by)) continue;
      const [x, y] = B(bx, by);
      const r = Sx.zoneRect(W, z, x, y, x + 3, y + 3); if (r.n > 0) return true;
    }
    return false;
  };
  const ensureDome = () => {                       // a dome on the intersection that covers the most free blocks
    if (open || o.noDome) return false;
    let best = null, bs = 0;
    for (let ky = -bot.R; ky <= bot.R; ky++) for (let kx = -bot.R; kx <= bot.R; kx++) {
      const cx = 48 + 5 * kx, cy = 48 + 5 * ky; let sc = 0;
      for (const [bx, by] of free) if (Math.hypot(48 + 5 * bx + 3 - cx, 48 + 5 * by + 3 - cy) < 6) sc++;
      if (sc > bs && Sx.canPlace(W, 'dome', cx, cy).ok) { bs = sc; best = [cx, cy]; }
    }
    return best && bs >= 2 ? Sx.place(W, 'dome', best[0], best[1]).ok : false;
  };
  // ---- the grid: make sure there are free blocks to work with
  const wantGrid = free.length < 3 && bot.R < 9;
  if (wantGrid) { bot.R++; Sx.grid(W, 48, 48, 5 * bot.R, 5, false); }
  else if ((W.nRoad || 0) < 40) Sx.grid(W, 48, 48, 5 * bot.R, 5, false);
  Sx.recompute(W);
  // ---- utilities first: the colony is its networks
  const pop = W.pop, d = Array.from(W.demand);
  let built = false;
  for (let k = 0; k < 3; k++) if (W.power.dem > 0 && W.power.sup < W.power.dem * 1.25 + 6 && placeInBlock('reactor')) { built = true; Sx.recompute(W); }
  for (let k = 0; k < 3; k++) if (W.waterN.dem > 0 && W.waterN.sup < W.waterN.dem * 1.25 + 20 && placeInBlock('water')) { built = true; Sx.recompute(W); }
  if (!open && W.domes.length && W.airN.dem > 0 && W.airN.sup < W.airN.dem * 1.15 + 20) { if (placeInBlock('oxygen')) built = true; }
  if (built) return;
  // ---- services by size
  const need = (type, per) => count(W, type) < Math.ceil(pop / per);
  if (pop > 7000 && need('clinic', 18000) && funds() > 250) placeInBlock('clinic');
  if (pop > 9000 && need('school', 22000) && funds() > 280) placeInBlock('school');
  if (pop > 12000 && need('rescue', 28000) && funds() > 280) placeInBlock('rescue');
  if (pop > 8000 && W.env.rad > 0.25 && count(W, 'shelter') < Math.floor(pop / 9000) && funds() > 220) placeInBlock('shelter');
  // ---- zones, by what the town asks for
  if (funds() < 60) return;
  const dd = d.slice(); if (W.foodRatio < 1.1) dd[2] = Math.max(dd[2], 0.5);   // never let food run short
  const order = [1, 2, 3, 5, 4].map(z => [z, dd[z]]).sort((a, b) => b[1] - a[1]);
  let painted = 0;
  for (const [z, dz] of order) {
    if (dz < 0.12 || painted >= 2) continue;
    const living = (z === 1 || z === 4 || z === 5);
    if (living && !open && !free.some(([bx, by]) => blockDomed(W, bx, by))) { if (ensureDome()) painted++; continue; }
    if (zoneIn(z, living)) painted++;
  }
  // spare money: tax a little higher when rich, lower when poor
  W.tax = funds() > 3000 ? 1.0 : funds() < 300 ? 1.15 : 0.9;
}

/* ---- planet-level decisions (terraforming) and founding ---- */
function terraform(S) {
  const L = S.levels, d = S.diag;
  const rich = S.ip > 120;
  S.buildingShield = rich && S.shieldTier < 3;
  L.seed = rich && d.liqFrac > 0.05 ? 2 : 0;
  const carbon = S.pCO2 + S.pO2;
  L.co2 = rich && carbon < 0.30 ? 2 : 0;
  L.n2 = (rich && d.ptot < 0.9 && S.year < 150) ? 1 : 0;
  if (d.Tterm < 272 && S.year > 100) L.ghg = 1; else if (d.Tterm > 288) L.ghg = 0;
}
function works(S) {                                  // the late-game sink: buy the next stage of a work once the treasury is well above the price (only real surplus: 1.5 x the price plus 8000 cr, once ten towns stand or after year 120, so founding and building come first)
  if (S.year < 40) return;
  for (const id of (process.env.BOT_WORKS === undefined ? 'vault,reactor,mirror,heat' : process.env.BOT_WORKS).split(',').filter(Boolean)) { const q = C.canWork(S, id); if (q.ok && S.colony.bank.funds > q.cost * 1.5 + 8000 && (S.colony.settlements.length >= 10 || S.year > 120)) { C.buildWork(S, id); return; } }
}
function expand(S, r, cap) {                         // cap: how many settlements the bot will ever found (TUNING: 14 for the plain bots; the 'founder' plays on to 30, which a human can do)
  const K = S.colony; if (S.year % 3) return;
  if (K.settlements.length >= (cap || 14)) return;
  if (S.ip < C.FOUND.ip + 40 || K.bank.funds < C.foundCost(S) + 200) return;
  let best = -1, bs = -1;
  for (let k = 0; k < 120; k++) {
    const c = (r() * M.NC) | 0; const info = C.siteInfo(S, c); if (!info.ok) continue;
    if (K.settlements.some(W => C.angle(W.cell, c) < C.FOUND.apart)) continue;
    let sc = 0; for (const i of C.capCells(c, 12)) if (K.claim[i] === 0 && S.cellType[i] !== 1 && S.cellType[i] !== 2) sc += M.WBAND[(i / M.NS) | 0];
    sc *= (S.hab[c] === 2 ? 1.3 : 1) * (0.6 + 0.4 * info.site.flat) * (0.7 + 0.3 * Math.min(1, info.site.water + 0.3));
    if (sc > bs) { bs = sc; best = c; }
  }
  if (best >= 0) C.found(S, best);
}

/* ROUND 11: the player who uses the new tools. Every action is the same call a button ends in: Plans.planTown / applyPlan (one confirm), domeGap, setSpec, addRoute, buyQueue. It plays the mid game the way a person with the blueprint tools would. */
function wizard(S, r, cap) {
  const K = S.colony;
  for (const W of K.settlements) {
    if (W.lost) continue;
    const fresh = W.bot === undefined; if (fresh && W.pop < 1500) continue;
    const gap = (W.wiz = (W.wiz || 0) + 1) % 2; if (gap) continue;                  // every second year, like a person who looks at each town now and then
    if (W.bank.funds < 2500) continue;
    const plan = Pl.planTown(W); if (plan.ok) { Pl.applyPlan(W, plan); Sx.recompute(W); }
    if (!plan.ok && W.pop > W.beds * 0.93 && W.pop >= Sx.DENS.minPop && W.bank.funds > Sx.densCost(W) * 1.5 + 5000) C.buyDens(S, W);   // round 12: no free ground, so the district goes up
    const g = Pl.domeGap(W); if (g && W.bank.funds > g.cost * 2 + 2000 && W.pop > W.beds * 0.7) { Sx.place(W, 'dome', g.x, g.y); }
    if (S.year > 60 && !W.spec && W.pop >= C.SPEC_MIN_POP && W.bank.funds > C.specCost(W) * 4 + 8000) { const kinds = ['farm', 'industry', 'science', 'trade', 'home']; C.setSpec(S, W, kinds[(K.settlements.indexOf(W)) % 5]); }
  }
  if (S.year > 60 && S.year % 5 === 0) { const al = K.settlements.map((w, i) => [w, i]).filter(([w]) => !w.lost && w.pop >= 1500); for (let a = 0; a < al.length; a++) for (let b = a + 1; b < al.length; b++) if (C.canRoute(S, al[a][1], al[b][1]).ok && K.bank.funds > 15000 && (K.routes || []).length < 2 * al.length) C.addRoute(S, al[a][1], al[b][1]); }
  if (S.year > 40) { const ids = Object.keys(C.WORKS), q = C.queueQuote(S, ids.concat(ids).concat(ids)); if (S.colony.bank.funds > 20000) { const n = S.colony.settlements.length; for (const id of ids) { const c = C.canWork(S, id); if (c.ok && K.bank.funds > c.cost * 1.5 + 8000 && (n >= 8 || S.year > 120)) { C.buildWork(S, id); break; } } } }
  if (S.year > 20) expand(S, r, cap || 14);
}
const STRATS = {
  wizard: (S, r) => { terraform(S); for (const W of S.colony.settlements) if (W.pop < 1200 || (S.year < 40)) mayor(S, W); wizard(S, r, 14); },
  wizardf: (S, r) => { terraform(S); for (const W of S.colony.settlements) if (W.pop < 1200 || (S.year < 40)) mayor(S, W); wizard(S, r, 30); },
  idle: () => {},
  domes: (S, r) => { for (const W of S.colony.settlements) mayor(S, W); if (S.year > 20) expand(S, r); },        // build and expand, never terraform
  settler: (S, r) => { terraform(S); for (const W of S.colony.settlements) mayor(S, W); if (S.year > 20) expand(S, r); },
  founder: (S, r) => { terraform(S); for (const W of S.colony.settlements) mayor(S, W); if (S.year > 20) expand(S, r, 30); },   // round 7: the settler that keeps founding (30 towns): what the closed worlds' goals ask for
  planner: (S, r) => { terraform(S); for (const W of S.colony.settlements) mayor(S, W); if (S.year > 20) expand(S, r); works(S); },   // the sensible plan plus the late great works
  reckless: (S) => { for (const k in S.levels) S.levels[k] = 3; S.buildingShield = true; },                       // all programs maxed, nobody builds
  spender: (S, r) => {                                                                                            // builds only domes and zones, no power, no water, no pipes
    terraform(S);
    for (const W of S.colony.settlements) {
      if (W.lost) continue;
      for (let k = 0; k < 3; k++) { const ang = r() * 6.28, rr = 8 + r() * 25; Sx.place(W, 'dome', Math.round(48 + Math.cos(ang) * rr), Math.round(48 + Math.sin(ang) * rr)); }
      for (let k = 0; k < 6; k++) { const x = 20 + ((r() * 56) | 0), y = 20 + ((r() * 56) | 0); Sx.zoneRect(W, 1 + ((r() * 5) | 0), x, y, x + 3, y + 3); }
    }
  },
};

function play(preset, seed, strat, kind) {
  const S = M.create(preset, seed); C.init(S, { kind }); const r = rng(seed * 7919 + 1);
  let wonAt = 0, peakSet = 1, stagAt = 0;
  for (let y = 0; y < (strat === 'founder' || strat === 'wizardf' ? 460 : YEARS); y++) {   // the founder plays 60 years longer: the closed worlds' goals are reached around year 330 to 400
    STRATS[strat](S, r);
    M.step(S); C.step(S);
    peakSet = Math.max(peakSet, S.colony.settlements.length);
    if (S.won && !wonAt) wonAt = S.year;
    if (S.stagnant && !stagAt) stagAt = S.year;
    if (S.colony.lost) break;
    if (!Number.isFinite(S.colony.pop) || !Number.isFinite(S.diag.Tglob)) throw new Error(`NaN at year ${S.year} (${preset}/${seed}/${strat})`);
    if (wonAt && S.year > wonAt + 1) break;
  }
  const k = S.colony;
  return { stagAt, verdict: C.outlook(S).state, works: Object.values(S.works || {}).reduce((a, n) => a + n, 0), wonAt, lost: k.lost, pop: k.pop, col: k.colonised, rank: C.rank(S), openLand: S.diag.openOfLand, ip: S.ip, sets: peakSet, year: S.year, S };
}


module.exports = { rng, mayor, terraform, expand, STRATS, play, YEARS };
