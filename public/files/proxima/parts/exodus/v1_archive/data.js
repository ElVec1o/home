/* PROXIMA I: EXODUS. Static data: blocs, factions, the Knowledge Map, ship modules, drives, start packages, choice events.
   No logic, no DOM: it runs under Node and in the page. Every number is labelled MODEL (a logical assumption), TUNING (balance only)
   or SOURCE (from the design or the article). Rules are in rules.js. */
(function (root) {
  'use strict';
  const D = {};

  /* ---------- time and difficulty ---------- */
  D.TPY = 4;                    // MODEL: one turn is one quarter-year
  D.START_YEAR = 2027;          // MODEL: the object is found in 2027; the first dangerous impact falls after the warning time
  D.PROXIMA_LY = 4.25;          // SOURCE: distance to Proxima Centauri in light-years
  D.DIFF = {                    // years = SOURCE (GAME_DESIGN 2.1); push = emergency mobilisation: the shorter the warning the harder the world works (MODEL), ev = event pressure, kp = research cost, defl = deflection difficulty (TUNING)
    story:    { id: 'story',    name: 'Story',    years: 80, push: 1.0, ev: 0.70, kp: 0.90, defl: 0.80, blurb: '80 years of warning. Generous research time.' },
    standard: { id: 'standard', name: 'Standard', years: 55, push: 1.0, ev: 1.00, kp: 1.00, defl: 1.00, blurb: '55 years. Tight but fair.' },
    hard:     { id: 'hard',     name: 'Hard',     years: 40, push: 1.3, ev: 1.15, kp: 0.95, defl: 1.20, blurb: '40 years. Needs early focus.' },
    cruel:    { id: 'cruel',    name: 'Cruel',    years: 28, push: 1.65, ev: 1.30, kp: 1.0, defl: 1.45, blurb: '28 years. One mistake is fatal.' }
  };
  D.DIFF_ORDER = ['story', 'standard', 'hard', 'cruel'];

  /* ---------- Understanding levels (Manifest 0..4) ---------- */
  D.UNDERSTANDING = ['Unknown', 'Theory', 'Prototype', 'Industrial', 'Mastered'];
  D.LEVEL_MULT = [1.0, 1.6, 2.4, 3.6];   // TUNING: KP cost of level 1..4 is node.cost times this

  /* ---------- factions ---------- */
  D.FACTIONS = [
    { id: 'stayers',    name: 'Stayers',    short: 'STAY', blurb: 'Survive here: bunkers, weather control, deflecting the shower. They fear the ship eats the budget.' },
    { id: 'leavers',    name: 'Leavers',    short: 'LEAV', blurb: 'Build the ship and go. They judge you by launched mass.' },
    { id: 'lotterists', name: 'Lotterists', short: 'LOTT', blurb: 'A seat must be drawn by lot. Nobody buys or earns the right to live.' },
    { id: 'meritists',  name: 'Meritists',  short: 'MERI', blurb: 'A seat goes to those the ship needs most: skills, health, record.' },
    { id: 'corporates', name: 'Corporates', short: 'CORP', blurb: 'Let firms build, fund and own parts of the ship. Fast, efficient, and not fair.' },
    { id: 'faith',      name: 'Faith blocs', short: 'FAIT', blurb: 'Moral and religious voices: care for the living first, doubt about embryo banks and machine-made choices.' }
  ];
  D.FAC_IDS = D.FACTIONS.map((f) => f.id);

  /* ---------- the 20 blocs ----------
     lat/lon: degrees (SOURCE: geography). pop: millions (MODEL, rounded). ind/kno/mat: 0..10 profile (TUNING). stab: starting stability (TUNING).
     trust: starting trust in the coalition (TUNING). lean: main faction, lean2: second. exp: how exposed to impacts, 0.5..1.5 (MODEL). */
  D.BLOCS = [
    { id: 'naw', name: 'North America West', lat: 40, lon: -120, pop: 70,   ind: 8,  kno: 9,  mat: 6, stab: 66, trust: 36, lean: 'corporates', lean2: 'meritists', exp: 0.9 },
    { id: 'nae', name: 'North America East', lat: 40, lon: -78,  pop: 260,  ind: 9,  kno: 8,  mat: 5, stab: 58, trust: 30, lean: 'stayers',    lean2: 'corporates', exp: 1.0 },
    { id: 'mxc', name: 'Mexico and Caribbean', lat: 19, lon: -98, pop: 200, ind: 5,  kno: 3,  mat: 5, stab: 48, trust: 34, lean: 'faith',      lean2: 'lotterists', exp: 1.2 },
    { id: 'and', name: 'Andean States',      lat: -9,  lon: -75,  pop: 60,   ind: 3,  kno: 2,  mat: 7, stab: 45, trust: 30, lean: 'lotterists', lean2: 'faith',      exp: 0.9 },
    { id: 'bra', name: 'Brazil and Amazon',  lat: -10, lon: -52,  pop: 220,  ind: 5,  kno: 4,  mat: 8, stab: 50, trust: 36, lean: 'faith',      lean2: 'leavers',    exp: 1.0 },
    { id: 'scn', name: 'Southern Cone',      lat: -35, lon: -62,  pop: 70,   ind: 3,  kno: 3,  mat: 5, stab: 55, trust: 38, lean: 'lotterists', lean2: 'stayers',    exp: 0.8 },
    { id: 'eur', name: 'Europe',             lat: 49,  lon: 8,    pop: 480,  ind: 8,  kno: 9,  mat: 3, stab: 68, trust: 42, lean: 'lotterists', lean2: 'stayers',    exp: 0.9 },
    { id: 'rus', name: 'Russia and East Europe', lat: 55, lon: 40, pop: 260,  ind: 6,  kno: 6,  mat: 8, stab: 45, trust: 24, lean: 'stayers',    lean2: 'meritists',  exp: 0.9 },
    { id: 'sib', name: 'Siberia and Far East', lat: 62, lon: 105, pop: 40,   ind: 3,  kno: 2,  mat: 9, stab: 52, trust: 28, lean: 'stayers',    lean2: 'leavers',    exp: 0.7 },
    { id: 'cas', name: 'Central Asia',       lat: 42,  lon: 66,   pop: 90,   ind: 3,  kno: 2,  mat: 7, stab: 44, trust: 26, lean: 'faith',      lean2: 'stayers',    exp: 0.9 },
    { id: 'mea', name: 'Middle East',        lat: 30,  lon: 46,   pop: 280,  ind: 5,  kno: 3,  mat: 8, stab: 38, trust: 22, lean: 'faith',      lean2: 'corporates', exp: 1.2 },
    { id: 'nor', name: 'North Africa',       lat: 28,  lon: 10,   pop: 200,  ind: 3,  kno: 2,  mat: 4, stab: 40, trust: 28, lean: 'faith',      lean2: 'lotterists', exp: 1.1 },
    { id: 'waf', name: 'West Africa',        lat: 10,  lon: -2,   pop: 450,  ind: 2,  kno: 1,  mat: 5, stab: 38, trust: 34, lean: 'lotterists', lean2: 'faith',      exp: 1.2 },
    { id: 'eaf', name: 'East Africa',        lat: 2,   lon: 37,   pop: 520,  ind: 2,  kno: 1,  mat: 4, stab: 40, trust: 34, lean: 'lotterists', lean2: 'leavers',    exp: 1.2 },
    { id: 'saf', name: 'Southern Africa',    lat: -22, lon: 25,   pop: 120,  ind: 3,  kno: 2,  mat: 8, stab: 46, trust: 32, lean: 'lotterists', lean2: 'corporates', exp: 0.9 },
    { id: 'ind', name: 'India',              lat: 22,  lon: 79,   pop: 1500, ind: 6,  kno: 7,  mat: 3, stab: 55, trust: 38, lean: 'meritists',  lean2: 'faith',      exp: 1.1 },
    { id: 'sea', name: 'South East Asia',    lat: 8,   lon: 108,  pop: 700,  ind: 5,  kno: 4,  mat: 5, stab: 50, trust: 34, lean: 'corporates', lean2: 'faith',      exp: 1.3 },
    { id: 'chn', name: 'China',              lat: 34,  lon: 108,  pop: 1400, ind: 10, kno: 8,  mat: 5, stab: 62, trust: 32, lean: 'leavers',    lean2: 'meritists',  exp: 1.0 },
    { id: 'jpk', name: 'Japan and Korea',    lat: 36,  lon: 134,  pop: 200,  ind: 8,  kno: 9,  mat: 1, stab: 66, trust: 40, lean: 'meritists',  lean2: 'leavers',    exp: 1.2 },
    { id: 'oce', name: 'Oceania',            lat: -27, lon: 134,  pop: 45,   ind: 4,  kno: 5,  mat: 8, stab: 66, trust: 40, lean: 'stayers',    lean2: 'lotterists', exp: 0.7 }
  ];
  D.ISSUES = { // what each bloc says it needs (flavour only); keyed by lean
    stayers: 'wants bunkers before launch pads', leavers: 'wants the ship first', lotterists: 'wants a fair draw for seats',
    meritists: 'wants seats for the people the ship needs', corporates: 'wants contracts and a free hand', faith: 'wants care for the living and a say in the rules'
  };

  /* ---------- the Knowledge Map ----------
     Ids of core/manifest.js NODES are kept; the extra ids (ao, composite, rad, nozzle, he3, laser, asteroid, weather, crisis) are mine.
     cost = KP for level 1 (Theory); later levels multiply (LEVEL_MULT). req = nodes that must be at Understanding 1 before level 1,
     and 2 before level 3 and 4. col = depth column used by the map (TUNING for layout). */
  D.DOMAINS = [
    { id: 'Propulsion',      name: 'Propulsion' },
    { id: 'Structures',      name: 'Structures and shielding' },
    { id: 'Life support',    name: 'Life support and biology' },
    { id: 'Astronomy',       name: 'Astronomy' },
    { id: 'Automation',      name: 'Computing and automation' },
    { id: 'Society',         name: 'Society and governance' },
    { id: 'Space industry',  name: 'Space industry' },
    { id: 'Earth survival',  name: 'Earth survival (Stayers)' },
    { id: 'Planetary',       name: 'Planetary and energy' }
  ];
  const N = (id, name, domain, req, cost, note) => ({ id, name, domain, req, cost, note });
  D.NODES = [
    N('chem', 'Chemical rockets', 'Propulsion', [], 12, 'The workhorse. Everything starts from reliable launch.'),
    N('ntr', 'Nuclear thermal', 'Propulsion', ['chem', 'reactor'], 40, 'Hydrogen heated by a reactor: twice the efficiency of chemical.'),
    N('pulse', 'Nuclear pulse', 'Propulsion', ['ntr', 'alloy'], 70, 'Orion class: bombs behind a pusher plate. Slow, heavy, proven on paper. About 0.035 c.'),
    N('fusion', 'D-He3 fusion', 'Propulsion', ['pulse', 'nozzle', 'he3'], 130, 'Daedalus class fusion torch. About 0.10 c if the ship stays light.'),
    N('sail', 'Beamed sail', 'Propulsion', ['laser', 'composite'], 110, 'A sail pushed by a huge laser array. Fast, hard to brake.'),
    N('rad', 'Radiators', 'Propulsion', ['alloy'], 30, 'Heat has to go somewhere. Every reactor and drive needs them.'),
    N('nozzle', 'Magnetic nozzles', 'Propulsion', ['pulse', 'mag'], 90, 'Steer the plasma with fields, not metal.'),
    N('he3', 'Tritium and He-3 supply', 'Propulsion', ['moon', 'reactor'], 80, 'Fusion fuel is rare on Earth. The Moon has helium-3.'),
    N('laser', 'Laser arrays', 'Propulsion', ['reactor', 'rad'], 90, 'Gigawatt lasers in orbit.'),

    N('alloy', 'Alloys', 'Structures', [], 18, 'Steel, aluminium, titanium: the base of every hull.'),
    N('composite', 'Composite hulls', 'Structures', ['alloy'], 40, 'Light, strong, and a long way from rust.'),
    N('dust', 'Ablative dust shield', 'Structures', ['composite'], 60, 'At 0.1 c one grain of dust is a bomb. A thick sacrificial shield goes in front.'),
    N('mag', 'Magnetic deflector', 'Structures', ['alloy', 'reactor'], 100, 'A field that pushes charged dust and cosmic rays away.'),
    N('spin', 'Rotating habitats', 'Structures', ['composite', 'robot'], 70, 'A spinning ring gives weight. Bones and hearts need it.'),

    N('hydro', 'Hydroponics', 'Life support', [], 20, 'Plants without soil.'),
    N('loop', 'Closed-loop water', 'Life support', ['hydro'], 40, 'Recycle every drop, for decades.'),
    N('algae', 'Algae and microbial reactors', 'Life support', ['loop'], 55, 'Protein and oxygen from tanks of green water.'),
    N('soil', 'Soil engineering', 'Life support', ['loop'], 60, 'Living soil in a sealed ship.'),
    N('gene', 'Gene banks', 'Life support', ['hydro'], 50, 'Seeds and cell lines of ten thousand species.'),
    N('embryo', 'Embryo cryopreservation', 'Life support', ['gene'], 90, 'Frozen embryos: a second chance for diversity.'),

    N('rv', 'Radial velocity', 'Astronomy', [], 15, 'The wobble that found Proxima b.'),
    N('transit', 'Transit detection', 'Astronomy', ['rv'], 30, 'Dimming starlight gives size and orbit.'),
    N('ao', 'Adaptive optics', 'Astronomy', ['transit'], 45, 'Mirrors that undo the shimmer of the air.'),
    N('coron', 'Coronagraphy', 'Astronomy', ['ao'], 60, 'Hide the star to see the planet beside it.'),
    N('spectro', 'ELT-class spectroscopy', 'Astronomy', ['coron'], 85, 'Read the air of another world from reflected light.'),
    N('interf', 'Space interferometer', 'Astronomy', ['spectro', 'assembly'], 130, 'Several telescopes acting as one, in orbit.'),

    N('robot', 'Robotics', 'Automation', [], 30, 'Machines that work where people cannot.'),
    N('repair', 'Autonomous repair', 'Automation', ['robot'], 60, 'A ship that fixes itself for fifty years.'),
    N('ai', 'Fault-tolerant software', 'Automation', ['repair'], 85, 'Code that must not fail and does not need updates.'),

    N('crisis', 'Crisis communication', 'Society', [], 20, 'Telling people the truth in a way they can act on.'),
    N('govern', 'Resource-sharing institutions', 'Society', ['crisis'], 40, 'Pools, quotas and treaties that hold under stress.'),
    N('select', 'Selection protocols', 'Society', ['govern'], 55, 'How to choose who goes, in a way people accept.'),
    N('justice', 'Legitimacy and justice', 'Society', ['govern'], 60, 'Courts and rules that survive a bad year.'),

    N('launch', 'Reusable launch', 'Space industry', ['chem'], 35, 'Boosters that land and fly again: cheaper and safer lift.'),
    N('assembly', 'Orbital assembly', 'Space industry', ['launch', 'robot'], 55, 'Build the ship in orbit from lifted parts.'),
    N('moon', 'Lunar mining', 'Space industry', ['assembly'], 80, 'Metal and helium-3 from the Moon, lifted from a shallow well.'),
    N('asteroid', 'Asteroid mining', 'Space industry', ['moon'], 110, 'Whole metal asteroids moved to the yard.'),

    N('bunker', 'Bunkers', 'Earth survival', [], 25, 'Deep shelters and stored food.'),
    N('weather', 'Weather engineering', 'Earth survival', ['bunker'], 70, 'Keep sunlight on the crops after the soot.'),
    N('deflect', 'Impact deflection', 'Earth survival', ['launch', 'transit'], 120, 'Kinetic impactors and gravity tractors: nudge the comets early.'),

    N('reactor', 'Compact fission', 'Planetary', ['alloy'], 45, 'Small reactors for the ship and the grid.'),
    N('dome', 'Pressure domes', 'Planetary', ['alloy', 'hydro'], 45, 'Sealed shells for people.'),
    N('terra', 'Terraforming theory', 'Planetary', ['soil', 'algae'], 90, 'How to turn a dead world slowly into a living one.')
  ];
  D.NODE = {}; D.NODES.forEach((n) => { D.NODE[n.id] = n; });
  D.NODE_IDS = D.NODES.map((n) => n.id);

  /* ---------- ship drives ----------
     c0: cruise speed (fraction of light) at reference mass m0 (kt). brake: extra years to slow down. mass: kt. power: MW the drive needs to run. (TUNING, SOURCE for speeds: GAME_DESIGN 0) */
  D.DRIVES = {
    pulse:  { id: 'pulse',  name: 'Nuclear pulse',      short: 'Pulse',  c0: 0.040, m0: 520, brake: 0, mass: 105, power: 60,  req: { pulse: 2 },            nodes: ['pulse', 'ntr'],                      blurb: 'Orion class. 110 to 140 years.' },
    fusion: { id: 'fusion', name: 'D-He3 fusion torch', short: 'Fusion', c0: 0.118, m0: 400, brake: 0, mass: 140, power: 140, req: { fusion: 3 },           nodes: ['fusion', 'he3', 'nozzle', 'rad'],    blurb: 'Daedalus class. 40 to 55 years.' },
    sail:   { id: 'sail',   name: 'Beamed sail',        short: 'Sail',   c0: 0.150, m0: 300, brake: 14, mass: 70,  power: 30,  req: { sail: 3, laser: 2 },   nodes: ['sail', 'laser', 'composite'],        blurb: 'Fast, but braking is hard (+14 years).' }
  };

  /* ---------- ship modules ----------
     req: Understanding needed before the module can start. rel: nodes whose Understanding gives its reliability.
     indK/matK: Industry and Materials per kt of launch mass. hc: Human Capital while it is being built. en: Energy draw. asm: turns to assemble. test: turns to test.
     w: weight in the ship's reliability. required: the Ark cannot leave without it. (TUNING) */
  D.MODULES = {
    hull:    { id: 'hull',    name: 'Hull and habitat',  required: true,  req: { alloy: 2, composite: 2 }, rel: ['alloy', 'composite', 'assembly'], indK: 6.5, matK: 5.5, hc: 20, en: 14, asm: 6, test: 6, w: 0.17, blurb: 'The pressure shell where people live and sleep.' },
    spin:    { id: 'spin',    name: 'Spin ring',         required: false, req: { spin: 2 },                rel: ['spin', 'composite', 'robot'],     indK: 6.0, matK: 5.0, hc: 12, en: 10, asm: 6, test: 5, w: 0.08, blurb: 'A rotating ring for gravity. Without it bones and hearts fail.' },
    reactor: { id: 'reactor', name: 'Reactor and radiators', required: true, req: { reactor: 2, rad: 1 },  rel: ['reactor', 'rad', 'ai'],           indK: 7.0, matK: 6.0, hc: 16, en: 6,  asm: 5, test: 6, w: 0.18, blurb: 'Power for fifty years of dark.' },
    drive:   { id: 'drive',   name: 'Drive and nozzle',  required: true,  req: {},                         rel: [],                                 indK: 8.0, matK: 6.5, hc: 30, en: 20, asm: 8, test: 8, w: 0.22, blurb: 'The reason the ship moves at all.' },
    shield:  { id: 'shield',  name: 'Dust and radiation shield', required: true, req: { dust: 2 },          rel: ['dust', 'mag', 'composite'],       indK: 5.5, matK: 5.0, hc: 14, en: 8,  asm: 6, test: 6, w: 0.20, blurb: 'A disc in front of everything: dust, then field.' },
    farms:   { id: 'farms',   name: 'Farms and water loop', required: true, req: { hydro: 2, loop: 2 },    rel: ['hydro', 'loop', 'algae', 'soil'], indK: 5.0, matK: 4.5, hc: 12, en: 8,  asm: 5, test: 5, w: 0.15, blurb: 'Food and water for decades, closed loop.' },
    embryo:  { id: 'embryo',  name: 'Embryo bank',       required: false, req: { embryo: 2 },              rel: ['embryo', 'gene'],                 indK: 5.0, matK: 4.0, hc: 10, en: 4,  asm: 4, test: 4, w: 0.04, blurb: 'Frozen embryos. A second chance for diversity.' },
    archive: { id: 'archive', name: 'Archive and library', required: false, req: { ai: 1 },               rel: ['ai', 'robot'],                    indK: 4.0, matK: 3.0, hc: 8,  en: 3,  asm: 4, test: 4, w: 0.04, blurb: 'Everything we know, on media that last.' }
  };
  D.MODULE_ORDER = ['hull', 'reactor', 'drive', 'shield', 'farms', 'spin', 'embryo', 'archive'];

  /* ---------- infrastructure tracks (levels 0..10) ---------- */
  D.INFRA = {
    labs:      { name: 'Laboratories',   blurb: 'More Knowledge Points.',                         base: 70 },
    factories: { name: 'Factories',      blurb: 'More Industry.',                                  base: 80 },
    grid:      { name: 'Power grid',     blurb: 'More Energy for mega-projects.',                  base: 60 },
    schools:   { name: 'Schools and colleges', blurb: 'More Human Capital, the real bottleneck.', base: 60 },
    pads:      { name: 'Launch complex', blurb: 'More mass to orbit each quarter.',                base: 90 },
    yard:      { name: 'Orbital shipyard', blurb: 'Faster assembly, more projects in parallel.',   base: 90 }
  };
  D.INFRA_ORDER = ['labs', 'factories', 'grid', 'schools', 'pads', 'yard'];
  D.INFRA_MAX = 10;

  /* ---------- cargo ---------- */
  D.CARGO = {
    seeds:     { name: 'Seeds and plants',   cap0: 40, capMod: 'farms',  ind: 10, mat: 8 },
    embryos:   { name: 'Embryos',            cap0: 35, capMod: 'embryo', ind: 12, mat: 8 },
    machines:  { name: 'Machines and tools', cap0: 100, capMod: null,    ind: 16, mat: 14 },
    archives:  { name: 'Archives',           cap0: 30, capMod: 'archive', ind: 8, mat: 4 },
    materials: { name: 'Spare materials',    cap0: 100, capMod: null,    ind: 10, mat: 20 }
  };
  D.CARGO_ORDER = ['seeds', 'embryos', 'machines', 'archives', 'materials'];

  /* ---------- start packages (Standalone Start) ----------
     know: starting Understanding. infra: starting levels. All TUNING. */
  D.PACKAGES = {
    standard: {
      id: 'standard', name: 'Standard Exodus', blurb: 'The full game: the object is found, you have the warning time of the difficulty you pick, and a coalition of strangers.',
      diffs: true, difficulty: 'standard',
      know: { chem: 3, alloy: 2, hydro: 2, rv: 3, transit: 1, robot: 2, launch: 2, bunker: 1, crisis: 1, reactor: 1, composite: 1, loop: 1 },
      infra: { labs: 1, factories: 1, grid: 1, schools: 1, pads: 1, yard: 0 }, treaty: false, trustBonus: 0, mats: 120, pc: 20
    },
    lastdecade: {
      id: 'lastdecade', name: 'Last Decade', blurb: '28 years left. The world has argued for thirty years; science is mid-game, the stores are thin, the clock is Cruel.',
      diffs: false, difficulty: 'cruel',
      know: { chem: 4, ntr: 2, pulse: 1, rad: 1, alloy: 3, composite: 2, dust: 1, mag: 1, spin: 1, hydro: 3, loop: 2, algae: 1, gene: 2, embryo: 1,
        rv: 4, transit: 3, ao: 2, coron: 1, robot: 3, repair: 1, ai: 1, crisis: 2, govern: 1, launch: 3, assembly: 2, moon: 1,
        bunker: 2, weather: 1, deflect: 1, reactor: 2, dome: 1 },
      infra: { labs: 2, factories: 2, grid: 2, schools: 2, pads: 2, yard: 1 }, treaty: false, trustBonus: 8, mats: 140, pc: 25
    },
    blueprint: {
      id: 'blueprint', name: 'Blueprint Rush', blurb: 'The technology exists and the coalition holds. 21 years to design the ship, build it, run the launch campaign and pick who goes.',
      diffs: false, difficulty: 'hard', years: 21,
      know: { chem: 4, ntr: 4, pulse: 4, fusion: 3, rad: 3, nozzle: 3, he3: 3, laser: 2, sail: 2, alloy: 4, composite: 4, dust: 3, mag: 3, spin: 3, hydro: 4, loop: 4, algae: 3, soil: 2, gene: 3, embryo: 3,
        rv: 4, transit: 4, ao: 3, coron: 3, spectro: 2, interf: 1, robot: 4, repair: 3, ai: 3, crisis: 3, govern: 3, select: 2, justice: 2, launch: 4, assembly: 3, moon: 3, asteroid: 1,
        bunker: 3, weather: 2, deflect: 2, reactor: 4, dome: 3, terra: 1 },
      infra: { labs: 4, factories: 5, grid: 4, schools: 3, pads: 4, yard: 3 }, treaty: true, trustBonus: 22, mats: 600, pc: 40, noStayer: true
    }
  };

  /* ---------- start of the story ---------- */
  D.INTRO = 'A dark object, found in 2027 by a survey telescope, is on a path that will throw a comet shower into the inner Solar System. '
    + 'The first dangerous impacts arrive on a known date. Soot, sulfate haze and failed harvests follow. There is no way to stop all of it. '
    + 'Some of you want to build a ship to Proxima Centauri, 4.25 light-years away. Some want to shelter or turn the comets. All of you need the same twenty blocs to cooperate.';

  /* ---------- choice events ----------
     fx keys (applied by rules.js applyFx): pc, ind (cost, negative = commit), mat, stab (all blocs), trust (all blocs), fac {id:delta}, policy {selection}, hold (turns of build freeze),
     risk (turns of extra launch risk), kp (instant KP into active research), deflect (points), hc, bunker (+levels progress), worst/best (stab, trust on the lowest/highest bloc), news. */
  D.EVENTS = {
    selection: {
      title: 'The Selection Question', who: 'Council of Blocs',
      text: 'The hull will soon have berths and the coalition has to say who gets one. The blocs have waited as long as they can. Three plans are on the table.',
      options: [
        { label: 'Lottery', tip: 'Every adult has an equal draw. Best genetic diversity, culture of an assembly. Meritists and Corporates object.', fx: { policy: { selection: 'lottery' }, fac: { lotterists: 14, faith: 6, meritists: -14, corporates: -8 } } },
        { label: 'Mixed', tip: 'Half by lot, half by need. A compromise nobody loves. Moderate diversity.', fx: { policy: { selection: 'mixed' }, fac: { lotterists: 2, meritists: 2, faith: 0 } } },
        { label: 'Merit', tip: 'Places go to the skills, health and record the ship needs. Faster, safer, and a council of experts. Lotterists and Faith object.', fx: { policy: { selection: 'merit' }, fac: { meritists: 14, corporates: 8, lotterists: -16, faith: -10 } } }
      ]
    },
    whistle: {
      title: 'The invoice', who: 'A procurement clerk',
      text: 'A clerk hands you paper: a supplier billed the pad programme for steel that never arrived. It runs through three blocs. The press has a copy too.',
      options: [
        { label: 'Audit', tip: 'Costs 4 Political Capital and some Industry. Trust rises, Corporates sulk.', fx: { pc: -4, ind: -30, trust: 3, fac: { corporates: -8, lotterists: 4 } } },
        { label: 'Quiet word', tip: 'Free. Nothing changes, and the story leaks later. Stability drops a little.', fx: { stab: -2, trust: -2, fac: { corporates: 3 } } },
        { label: 'Take it over', tip: 'The state seizes the supplier. Materials come in, Corporates are furious.', fx: { mat: 90, trust: 1, fac: { corporates: -14, stayers: 3 } } }
      ]
    },
    strike: {
      title: 'Pad workers walk out', who: 'Launch complex',
      text: 'The crews at the main launch complex have stopped work. They want hazard pay and a say in the launch schedule. The next window is in days.',
      options: [
        { label: 'Pay', tip: 'Costs 60 Industry. Work resumes. Meritists approve.', fx: { ind: -60, fac: { leavers: 3 } } },
        { label: 'Negotiate', tip: 'Costs 5 Political Capital. Two quarters of slower launches.', fx: { pc: -5, hold: 2, trust: 1 } },
        { label: 'Break it', tip: 'Free now. Stability drops and launch risk rises for four quarters.', fx: { stab: -4, risk: 4, trust: -3 } }
      ]
    },
    seats: {
      title: 'A bloc asks for seats', who: 'A delegation',
      text: 'The delegation of a mid-sized bloc asks for a guaranteed block of berths in return for steady supplies. Other blocs will ask the same if you say yes.',
      options: [
        { label: 'Grant them', tip: 'Materials arrive and the bloc is loyal. Lotterists and Faith object.', fx: { mat: 70, best: { trust: 14 }, fac: { lotterists: -8, faith: -4, corporates: 3 } } },
        { label: 'Refuse', tip: 'Trust drops in that bloc. Lotterists approve.', fx: { worst: { trust: -8 }, fac: { lotterists: 5 } } }
      ]
    },
    chapel: {
      title: 'A petition from Faith blocs', who: 'Faith bloc delegates',
      text: 'The Faith blocs ask for a place on the ship for a chapel, a burial garden and a say in how embryos are used.',
      options: [
        { label: 'Say yes', tip: 'Costs 25 Materials. Faith approves. A small hit to schedules.', fx: { mat: -25, fac: { faith: 12 }, hold: 1 } },
        { label: 'Say no', tip: 'Faith blocs lose trust.', fx: { fac: { faith: -10 }, trust: -1 } }
      ]
    },
    stayers: {
      title: 'Stayers ask for lift', who: 'Stayer committee',
      text: 'The Stayers want one in ten of next quarter\'s launches turned over to bunker supplies and deflection hardware. The Leavers are listening.',
      options: [
        { label: 'Divert', tip: 'Deflection and bunkers gain. The ship waits a quarter.', fx: { deflect: 2, bunker: 40, hold: 1, fac: { stayers: 10, leavers: -6 } } },
        { label: 'Refuse', tip: 'Stayers lose faith.', fx: { fac: { stayers: -9, leavers: 4 } } }
      ]
    },
    blackmarket: {
      title: 'Black-market diversion', who: 'Customs',
      text: 'Customs report steel and uranium leaving by night on unregistered freighters. The buyers pay in gold.',
      options: [
        { label: 'Crack down', tip: 'Costs 3 Political Capital. Stops the leak.', fx: { pc: -3, mat: 20, trust: -1 } },
        { label: 'Tax it', tip: 'A cut of 40 Industry comes to you; corruption rises.', fx: { ind: 40, trust: -3, fac: { corporates: 4, lotterists: -3 } } },
        { label: 'Look away', tip: 'You lose 60 Materials.', fx: { mat: -60 } }
      ]
    },
    refugees: {
      title: 'Refugees at the border', who: 'Border council',
      text: 'Millions are moving out of a ruined bloc into its neighbours. Camps are full. Local governors ask what the coalition will do.',
      options: [
        { label: 'Open the camps', tip: 'Costs 50 Industry. Stability holds. Faith approves.', fx: { ind: -50, stab: 1, fac: { faith: 7, lotterists: 3 } } },
        { label: 'Hold the line', tip: 'Free. Border blocs lose stability.', fx: { stab: -3, trust: -2, fac: { faith: -6 } } }
      ]
    },
    cult: {
      title: 'Threat against the pads', who: 'Security service',
      text: 'A doomsday group has threatened the launch complex. The service can double the guard or trust its sources.',
      options: [
        { label: 'Guard it', tip: 'Costs 45 Industry. No incident.', fx: { ind: -45 } },
        { label: 'Trust the sources', tip: 'Free. Launch risk is higher for six quarters.', fx: { risk: 6 } }
      ]
    },
    bid: {
      title: 'A consortium bids for the Ark', who: 'Corporate board',
      text: 'A consortium of firms offers to finance the drive section in exchange for ownership of the yard after launch. Engineering says the money is real.',
      options: [
        { label: 'Accept', tip: 'Gain 140 Industry and 60 Materials. Lotterists and Faith are angry.', fx: { ind: 140, mat: 60, fac: { corporates: 12, lotterists: -10, faith: -5 } } },
        { label: 'Refuse', tip: 'Corporates drift away.', fx: { fac: { corporates: -8, lotterists: 4 } } }
      ]
    },
    rushtest: {
      title: 'Schedule pressure', who: 'Programme office',
      text: 'The programme office wants to cut test time on the next module to catch the next launch window. The review board says a month of testing finds faults a decade of flying will not.',
      options: [
        { label: 'Keep tests', tip: 'Tests keep their time. Leavers grumble.', fx: { fac: { leavers: -3 } } },
        { label: 'Cut tests', tip: 'Gain 3 quarters on the next project. Hidden fault chance rises on it.', fx: { fac: { leavers: 4 }, rushNext: true } }
      ]
    },
    breakthrough_offer: {
      title: 'A laboratory asks to publish', who: 'Lab directors',
      text: 'A consortium of labs asks to share its raw results across the blocs. It speeds everyone and shows a hand you wanted to keep.',
      options: [
        { label: 'Publish', tip: 'Knowledge Points rise now. Corporates lose edge.', fx: { kp: 120, trust: 2, fac: { corporates: -5 } } },
        { label: 'Hold', tip: 'No change.', fx: { fac: { corporates: 2 } } }
      ]
    }
  };

  /* ---------- news lines (plain, specific; {b} is a bloc name) ---------- */
  D.NEWS = {
    quiet: [
      'Survey crews finish a new orbit fit: the shower is still on schedule.',
      'A schoolboy in {b} wins a regional physics prize with a model of the shower.',
      'Dockers in {b} refuse to load luxury cargo and ask for steel instead.',
      'Archives ask citizens in {b} to hand in family photographs for the Ark library.',
      'A night-sky festival in {b} draws a crowd to watch the first faint comet.',
      '{b} opens a technical college for orbital welders.',
      'The first green tomatoes from the closed-loop trial are served in {b}.',
      'A grain exchange in {b} reports calm trading, and a small run on canned fish.'
    ],
    unrest: ['Protests in {b}: people want to know who gets a seat.', 'A fuel depot in {b} is looted at night.', 'Transport workers in {b} strike over the draft.', 'Mayors in {b} refuse a coalition order.'],
    impact: ['A bright comet fragment strikes near {b}. The sky glows red for a night.', 'An airburst over {b} flattens a forest and a power station.', 'Debris rains on {b}: dozens of towns without power.'],
    famine: ['Harvest failure in {b}: bread is rationed.', 'A cold summer in {b} cuts the wheat by a third.'],
    migration: ['Columns of refugees leave {b} on foot.', 'Ferries are full: {b} is emptying.'],
    relief: ['A grain convoy reaches {b} under escort.', 'A donor consortium funds clinics in {b}.']
  };

  root.ExodusData = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
