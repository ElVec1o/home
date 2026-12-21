/* The Ark Manifest: the only thing the three parts share (GAME_DESIGN.md 1.2). Plain JSON, no DOM.
   Part I writes it, Part II reads and updates it, Part III reads it. With none, a default is made.
   Constants: TUNING unless marked. */
(function () {
  'use strict';
  const KEY = 'proxima-manifest-v1';

  /* knowledge nodes shared across parts: id -> {name, domain}. Understanding 0..3 = none, theory, prototype, industrial, mastered (see GAME_DESIGN 2.5; 0..4 here: 0 unknown). */
  const NODES = {
    chem: ['Chemical rockets', 'Propulsion'], ntr: ['Nuclear thermal', 'Propulsion'], pulse: ['Nuclear pulse', 'Propulsion'],
    fusion: ['D-He3 fusion', 'Propulsion'], sail: ['Beamed sail', 'Propulsion'],
    alloy: ['Alloys', 'Structures'], dust: ['Dust shield', 'Structures'], mag: ['Magnetic deflector', 'Structures'], spin: ['Spin gravity', 'Structures'],
    hydro: ['Hydroponics', 'Life support'], loop: ['Closed-loop water', 'Life support'], algae: ['Algae reactors', 'Life support'], soil: ['Soil engineering', 'Life support'],
    gene: ['Gene bank', 'Life support'], embryo: ['Embryo cryo', 'Life support'],
    rv: ['Radial velocity', 'Astronomy'], transit: ['Transit detection', 'Astronomy'], coron: ['Coronagraphy', 'Astronomy'], spectro: ['Spectroscopy', 'Astronomy'], interf: ['Interferometer', 'Astronomy'],
    robot: ['Robotics', 'Automation'], repair: ['Autonomous repair', 'Automation'], ai: ['Fault-tolerant software', 'Automation'],
    govern: ['Resource-sharing institutions', 'Society'], select: ['Selection protocols', 'Society'], justice: ['Legitimacy and justice', 'Society'],
    launch: ['Reusable launch', 'Space industry'], assembly: ['Orbital assembly', 'Space industry'], moon: ['Lunar mining', 'Space industry'],
    bunker: ['Bunkers', 'Earth survival'], deflect: ['Impact deflection', 'Earth survival'],
    terra: ['Terraforming theory', 'Planetary'], dome: ['Pressure domes', 'Planetary'], reactor: ['Compact fission', 'Planetary']
  };

  function defaults(kind) {
    const k = kind || 'standard';
    const know = {};
    for (const id of Object.keys(NODES)) know[id] = 0;
    // a default Ark: a competent but not heroic one (Standalone Start for Parts II and III)
    Object.assign(know, { chem: 3, ntr: 3, pulse: 2, fusion: 2, alloy: 3, dust: 2, mag: 1, spin: 2, hydro: 3, loop: 3, algae: 2, soil: 1, gene: 2, embryo: 2,
      rv: 3, transit: 3, coron: 2, spectro: 2, robot: 3, repair: 2, ai: 2, govern: 2, select: 2, justice: 2, launch: 3, assembly: 3, moon: 2, dome: 2, terra: 1, reactor: 3 });
    const poor = k === 'poor', rich = k === 'rich';
    return {
      v: 1, origin: 'default', kind: k,
      population: { count: poor ? 4000 : rich ? 24000 : 10000, young: 0.3, adult: 0.55, old: 0.15 },
      genetic_diversity: poor ? 0.55 : rich ? 0.9 : 0.75,
      ship: { name: 'Ark', hull: 'composite', drive: 'D-He3 fusion', shielding: 'dust + magnetic', spin_gravity: true, reactors: 3,
        cruise_c: 0.06, trip_years: 71, reliability: poor ? 0.6 : rich ? 0.9 : 0.78, mass_t: 4.2e5 },   // 0.06 c ~ 71 years to 4.24 ly (MODEL)
      knowledge: know,
      cargo: { seeds: 60, embryos: 55, machines: 60, archives: 70, materials: 60 },   // 0..100 each
      culture: { governance: 'council', trust: 55, factions: { stayers: 0.1, leavers: 0.4, lotterists: 0.2, meritists: 0.2, corporates: 0.05, faith: 0.05 } },
      proxima_intel: { atmosphere: 0.35, field: 0.25, flare: 0.5, water: 0.3, rotation: 0.8 },   // how well known, 0..1
      earth_status: 'lost',
      ship_condition: { hull: 1, systems: 1 },
      log: []
    };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function valid(m) { return m && typeof m === 'object' && m.v === 1 && m.population && m.ship && m.knowledge && m.cargo && m.proxima_intel; }
  function fix(m) {                       // fill gaps from defaults, clamp ranges
    if (!valid(m)) return defaults();
    const d = defaults(), o = Object.assign({}, d, m);
    for (const k of ['population', 'ship', 'cargo', 'culture', 'proxima_intel', 'ship_condition']) o[k] = Object.assign({}, d[k], m[k] || {});
    o.knowledge = Object.assign({}, d.knowledge, m.knowledge || {});
    o.population.count = clamp(Math.round(o.population.count) || 1000, 100, 200000);
    o.genetic_diversity = clamp(+o.genetic_diversity || 0.5, 0, 1);
    for (const k of Object.keys(o.knowledge)) o.knowledge[k] = clamp(Math.round(o.knowledge[k]) || 0, 0, 4);
    for (const k of Object.keys(o.proxima_intel)) o.proxima_intel[k] = clamp(+o.proxima_intel[k] || 0, 0, 1);
    for (const k of Object.keys(o.cargo)) o.cargo[k] = clamp(+o.cargo[k] || 0, 0, 100);
    o.ship.reliability = clamp(+o.ship.reliability || 0.5, 0.05, 1);
    o.culture.trust = clamp(+o.culture.trust || 0, 0, 100);
    o.ship_condition.hull = clamp(+o.ship_condition.hull, 0, 1); o.ship_condition.systems = clamp(+o.ship_condition.systems, 0, 1);
    if (!Array.isArray(o.log)) o.log = [];
    return o;
  }
  function save(m) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { mem = m; } }
  let mem = null;
  function load() { try { const s = localStorage.getItem(KEY); if (s) return fix(JSON.parse(s)); } catch (e) { /* none */ } return mem ? fix(mem) : null; }
  function clear() { try { localStorage.removeItem(KEY); } catch (e) { /* none */ } mem = null; }
  function toText(m) { return JSON.stringify(m, null, 1); }
  function fromText(t) { try { const m = JSON.parse(t); return valid(m) ? fix(m) : null; } catch (e) { return null; } }
  function summary(m) {
    return `${m.population.count.toLocaleString('en-US')} people, diversity ${Math.round(m.genetic_diversity * 100)}%, ship reliability ${Math.round(m.ship.reliability * 100)}%, `
      + `Earth ${m.earth_status}, from ${({ part1: 'Part I', part2: 'Part II', default: 'a ready-made Ark' })[m.origin] || m.origin}`;
  }
  (typeof window !== 'undefined' ? window : globalThis).Manifest = { NODES, defaults, fix, valid, save, load, clear, toText, fromText, summary, KEY };
  if (typeof module !== 'undefined') module.exports = globalThis.Manifest || (typeof window !== 'undefined' && window.Manifest);
})();
