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
  D.DIFF = {                    // years = SOURCE (GAME_DESIGN 2.1); push = how much of the world's output reaches the common Industry pool: the shorter the warning the harder it is pushed (MODEL, TUNING ROUND3: retuned with POOL_SCALE in rules.js so the sensible bot wins Story 80-90 percent, Standard 40-60, Hard 15-35, Cruel 0). v0.84 RETUNE (TUNING): the Ark advisor, near-site Engineers and the engineering-lab-first order lifted every band, so push was cut to Story 0.41, Standard 0.575, Hard 0.80, Cruel 1.12 to hold Story ~89, Standard ~60, Hard ~40, Cruel under 10 (bands are a knife edge: 3 percent of push moves a band by 20 points; see DELEGATED_CHOICES), stay = Stayer programme speed (TUNING), ev = event pressure, kp = research cost, defl = deflection difficulty (TUNING)
    story:    { id: 'story',    name: 'Story',    years: 80, push: 0.41, stay: 0.55, ev: 0.70, kp: 0.90, defl: 0.80, blurb: '80 years of warning. Generous research time.' },
    standard: { id: 'standard', name: 'Standard', years: 55, push: 0.575, stay: 1.45, ev: 1.00, kp: 1.00, defl: 1.00, blurb: '55 years. Tight but fair.' },
    hard:     { id: 'hard',     name: 'Hard',     years: 40, push: 0.62, stay: 1.9, ev: 1.15, kp: 0.95, defl: 1.20, blurb: '40 years. Needs early focus. Four scripted crises, a shorter Boarding Day grace.',
              crisis: { grace: 10, lead: 10, k: 3.0, list: ['famine', 'grid', 'coup', 'sabotage'], at: [0.42, 0.55, 0.68, 0.82] } },
    cruel:    { id: 'cruel',    name: 'Cruel',    years: 28, push: 1.5, stay: 1.9, ev: 1.30, kp: 1.0, defl: 1.45, blurb: '28 years. One mistake is fatal. Six scripted crises, a very short Boarding Day grace.',
              crisis: { grace: 8, lead: 8, k: 2.3, list: ['plague', 'famine', 'grid', 'early', 'coup', 'sabotage'], at: [0.30, 0.42, 0.52, 0.62, 0.74, 0.86] } }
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
    { id: 'faith',      name: 'Faith groups', short: 'FAIT', blurb: 'Moral and religious voices: care for the living first, doubt about embryo banks and machine-made choices.' }
  ];
  D.FAC_IDS = D.FACTIONS.map((f) => f.id);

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


  /* ---------- units: what you move on the map ----------
     speed = movement points per quarter (TUNING). cost = Industry from a city queue (TUNING). sea = movement cost of one sea hex (MODEL: ferry or flight). */
  D.UNITS = {
    envoy:    { id: 'envoy',    name: 'Envoy',    speed: 3, cost: 38, sea: 0.5, blurb: 'Carries your word to a nation capital. Runs negotiations, gives relief, reads the country.', role: 'Diplomat' },
    engineer: { id: 'engineer', name: 'Engineer', speed: 2, cost: 48, sea: 1, blurb: 'Builds improvements on the hexes you control and mends what an impact breaks.', role: 'Builder' },
    convoy:   { id: 'convoy',   name: 'Convoy',   speed: 2, cost: 44, sea: 0.75, cap: 10, blurb: 'Trucks, trains and ships. Carries ore from mines to launch pads, or relief to a nation.', role: 'Haulage' }
  };

  /* ---------- improvements built on hexes by Engineers ----------
     cost = Industry, turns = quarters of an Engineer's work, power = MW drawn (negative: supplied), tech = node and Understanding needed (MODEL/TUNING). */
  D.IMPROVEMENTS = {
    mine:      { id: 'mine',      name: 'Mine',          cost: 80,  turns: 2, power: 1,   tech: null,              blurb: 'Digs the ore under the hex. The hex decides what: iron, bauxite, titanium, lithium, uranium or rare earths.', needs: 'ore' },
    farm:      { id: 'farm',      name: 'Hydroponic farm', cost: 60, turns: 2, power: 1,  tech: ['hydro', 1],       blurb: 'Food for the coalition. Needs open, fertile land.', needs: 'fertile' },
    lab:       { id: 'lab',       name: 'Laboratory',    cost: 150, turns: 3, power: 3,   tech: null,              blurb: 'Knowledge Points. Pick its kind when you build it: the right lab is needed to research a node.', needs: 'land', kinds: true },
    reactor:   { id: 'reactor',   name: 'Fission reactor', cost: 260, turns: 4, power: -14, tech: ['reactor', 1],    blurb: 'Power for labs, pads and the yard. Draws 1 kt of uranium in its life; none if you are short.', needs: 'land' },
    bunker:    { id: 'bunker',    name: 'Bunker',        cost: 130, turns: 3, power: 1,   tech: ['bunker', 1],      blurb: 'Deep shelter and stored food. Saves people near an impact. The Stayers love it.', needs: 'land' },
    pad:       { id: 'pad',       name: 'Launch pad',    cost: 360, turns: 5, power: 6,   tech: ['chem', 2],        blurb: 'Lifts ship modules to orbit. Payload is better near the equator. Ore must be hauled here.', needs: 'land' },
    seedvault: { id: 'seedvault', name: 'Seed vault',    cost: 160, turns: 3, power: 1,   tech: ['gene', 1],        blurb: 'Seeds and cell lines for the Ark cargo.', needs: 'land' },
    depot:     { id: 'depot',     name: 'Relief depot',  cost: 30,  turns: 1, power: 0,   tech: null,              blurb: 'Grain, blankets and a medical post near the cities. The nation it stands in grows calmer (stability target +4, at most two depots per nation), and a calm nation produces more. The cheapest thing an Engineer can build.', needs: 'land' },
    archive:   { id: 'archive',   name: 'Archive',       cost: 160, turns: 3, power: 1,   tech: ['crisis', 1],      blurb: 'Everything we know, on media that last. Ark cargo and a hedge against loss.', needs: 'land' }
  };
  D.IMP_ORDER = ['depot', 'mine', 'farm', 'lab', 'reactor', 'bunker', 'pad', 'seedvault', 'archive'];
  D.LAB_KINDS = {
    astro: { name: 'Observatory', domains: ['Astronomy'], blurb: 'Telescopes and spectrographs. Astronomy.' },
    eng:   { name: 'Engineering lab', domains: ['Propulsion', 'Structures', 'Space industry', 'Planetary', 'Automation'], blurb: 'Drives, hulls, robots, orbit.' },
    bio:   { name: 'Biology lab', domains: ['Life support'], blurb: 'Farms, loops, embryos.' },
    soc:   { name: 'Institute', domains: ['Society', 'Earth survival'], blurb: 'Governance, selection, bunkers and deflection.' }
  };
  D.LAB_ORDER = ['astro', 'eng', 'bio', 'soc'];
  D.DOMAIN_LAB = {}; for (const k of D.LAB_ORDER) for (const d of D.LAB_KINDS[k].domains) D.DOMAIN_LAB[d] = k;
  /* which Understanding grows by use: node -> improvement type whose running time counts as "use" (MODEL) */
  D.USE = { chem: 'pad', launch: 'pad', alloy: 'mine', reactor: 'reactor', hydro: 'farm', loop: 'farm', gene: 'seedvault', crisis: 'archive', bunker: 'bunker', rv: 'lab:astro', transit: 'lab:astro', ao: 'lab:astro',
    coron: 'lab:astro', spectro: 'lab:astro', interf: 'lab:astro', robot: 'lab:eng', composite: 'lab:eng', ntr: 'lab:eng', rad: 'lab:eng', algae: 'lab:bio', soil: 'lab:bio', embryo: 'lab:bio',
    govern: 'lab:soc', select: 'lab:soc', justice: 'lab:soc', weather: 'lab:soc', deflect: 'lab:soc' };

  /* ---------- city buildings (a city queue builds these and units) ---------- */
  D.CITY_BUILDS = {
    workshop: { id: 'workshop', name: 'Workshop',   cost: 60, prod: 3, blurb: 'Plant and tools: more production in the city.', tech: null },
    academy:  { id: 'academy',  name: 'Academy',    cost: 75, know: 2.5, blurb: 'A technical college: Knowledge and a new specialist.', tech: ['robot', 1] },
    clinic:   { id: 'clinic',   name: 'Clinic',     cost: 45, mood: 8, blurb: 'Health and calm: stability in the nation.', tech: null },
    granary:  { id: 'granary',  name: 'Granary',    cost: 40, food: 3, blurb: 'Stored grain and a fair ration.', tech: ['hydro', 1] }
  };
  D.CITY_BUILD_ORDER = ['workshop', 'academy', 'clinic', 'granary'];

  /* ---------- edicts: Political Capital for a short, sharp push (TUNING) ---------- */
  D.EDICTS = {
    crash_ind: { id: 'crash_ind', name: 'Emergency production', pc: 4, turns: 6, blurb: 'Industry +35% for 6 quarters. Stability -3.' },
    crash_kp:  { id: 'crash_kp',  name: 'Crash research',       pc: 4, turns: 6, blurb: 'Knowledge +40% for 6 quarters. Stability -2.' },
    order:     { id: 'order',     name: 'Martial order',        pc: 3, turns: 1, blurb: 'Stability +8 in every coalition nation now. Trust -2 everywhere.' },
    routes:    { id: 'routes',    name: 'Secure the routes',    pc: 3, turns: 8, blurb: 'Clears every cut route; none for 8 quarters.' },
    relief:    { id: 'relief',    name: 'Open the granaries',   pc: 2, turns: 1, blurb: 'Food +30 and trust +2 in the nation with the worst mood.' }
  };
  D.EDICT_ORDER = ['crash_ind', 'crash_kp', 'order', 'routes', 'relief'];

  /* ---------- ship modules ----------
     mass: kt (MODEL). mix: share of mass in each ore (MODEL). ind: Industry per kt lifted (TUNING). req: Understanding needed to design it.
     rel: nodes whose Understanding sets its reliability. asm: quarters in the yard. test: quarters of testing. w: weight in ship reliability. */
  D.MODULES = {
    yardcore: { id: 'yardcore', name: 'Yard core',          required: true, mass: 12, mix: { iron: .5, alu: .5 },               ind: 10.0, req: { assembly: 1 },           rel: [], asm: 0, test: 0, w: 0, blurb: 'The first thing lifted: a docking truss, cranes and a power plant. Nothing else can be put together without it.' },
    hull:     { id: 'hull',     name: 'Hull and habitat',   required: true, mass: 70, mix: { iron: .5, alu: .3, ti: .2 },        ind: 8.0, req: { alloy: 2, composite: 1 }, rel: ['alloy', 'composite', 'assembly'], asm: 5, test: 4, w: .17, berths: 6000, blurb: 'The pressure shell where people live and sleep.' },
    spin:     { id: 'spin',     name: 'Spin ring',          required: false, mass: 35, mix: { alu: .5, ti: .3, iron: .2 },       ind: 8.0, req: { spin: 2 },                rel: ['spin', 'composite', 'robot'], asm: 4, test: 4, w: .08, berths: 3000, blurb: 'A rotating ring for weight. Without it bones and hearts fail on the way.' },
    reactor:  { id: 'reactor',  name: 'Reactor and radiators', required: true, mass: 28, mix: { u: .25, ti: .35, iron: .4 },    ind: 8.8, req: { reactor: 2 },             rel: ['reactor', 'rad', 'ai'], asm: 4, test: 4, w: .18, blurb: 'Power for fifty years of dark.' },
    drive:    { id: 'drive',    name: 'Drive and nozzle',   required: true, mass: 55, mix: { iron: .3, ti: .3, re: .2, u: .2 },  ind: 9.5, req: {},                         rel: [], asm: 6, test: 6, w: .22, blurb: 'The reason the ship moves at all. Which drive depends on what you have mastered.' },
    shield:   { id: 'shield',   name: 'Dust and radiation shield', required: true, mass: 40, mix: { alu: .4, iron: .3, ti: .3 }, ind: 7.5, req: { dust: 2 },               rel: ['dust', 'mag', 'composite'], asm: 4, test: 4, w: .20, blurb: 'A disc in front of everything: dust first, then field.' },
    farms:    { id: 'farms',    name: 'Farms and water loop', required: true, mass: 30, mix: { iron: .5, alu: .5 },               ind: 7.0, req: { hydro: 2, loop: 1 },     rel: ['hydro', 'loop', 'algae', 'soil'], asm: 4, test: 4, w: .15, feeds: 9000, blurb: 'Food and water for decades, closed loop.' },
    embryo:   { id: 'embryo',   name: 'Embryo bank',        required: false, mass: 8, mix: { ti: .5, li: .3, re: .2 },           ind: 10.0, req: { embryo: 1 },               rel: ['embryo', 'gene'], asm: 3, test: 3, w: .04, blurb: 'Frozen embryos. A second chance for diversity.' },
    archive:  { id: 'archive',  name: 'Archive and library', required: false, mass: 6, mix: { re: .4, alu: .3, li: .3 },         ind: 10.0, req: { ai: 1 },                   rel: ['ai', 'robot'], asm: 3, test: 3, w: .04, blurb: 'Everything we know, on media that last.' }
  };
  D.MODULE_ORDER = ['yardcore', 'hull', 'reactor', 'drive', 'shield', 'farms', 'spin', 'embryo', 'archive'];
  D.SLOTS = ['hull', 'spin', 'reactor', 'drive', 'shield', 'farms', 'embryo', 'archive'];     // the designer's truss, aft to fore (as drawn)

  /* ---------- start packages ---------- */
  D.PACKAGES = {
    standard: {
      id: 'standard', name: 'Standard Exodus', blurb: 'The full game. One nation beside you, two envoys, an engineer, and a warning of decades. Everything on the map is yours to win.',
      diffs: true, difficulty: 'standard', coalition: ['weu'], know: { chem: 3, alloy: 2, hydro: 2, rv: 3, transit: 1, robot: 2, launch: 2, bunker: 1, crisis: 1, reactor: 1, composite: 1, loop: 1 },
      units: { envoy: 2, engineer: 2, convoy: 1 }, ind: 120, pc: 10, imps: 0
    },
    lastdecade: {
      id: 'lastdecade', name: 'Last Decade', blurb: '28 years left. Seven nations already stand with you. Science is mid-game, the stores are thin, the clock is Cruel.',
      diffs: false, difficulty: 'cruel', coalition: ['weu', 'nor', 'jpk', 'can', 'aus', 'usa', 'scn'],
      know: { chem: 4, ntr: 2, pulse: 1, rad: 1, alloy: 3, composite: 2, dust: 1, mag: 1, spin: 1, hydro: 3, loop: 2, algae: 1, gene: 2, embryo: 1, rv: 4, transit: 3, ao: 2, coron: 1, robot: 3, repair: 1, ai: 1, crisis: 2, govern: 1, launch: 3, assembly: 2, moon: 1, bunker: 2, weather: 1, deflect: 1, reactor: 2, dome: 1 },
      units: { envoy: 3, engineer: 4, convoy: 3 }, ind: 220, pc: 14, imps: 10
    },
    blueprint: {
      id: 'blueprint', name: 'Blueprint Rush', blurb: 'The technology exists, the coalition holds, mines and pads stand. 21 years to design the ship, lift it, pick who goes.',
      diffs: false, difficulty: 'hard', years: 21, coalition: ['weu', 'nor', 'jpk', 'can', 'aus', 'usa', 'scn', 'chn', 'ind', 'bra', 'eeu', 'mex', 'and', 'saf'], noCorp: true,
      know: { chem: 4, ntr: 4, pulse: 4, fusion: 3, rad: 3, nozzle: 3, he3: 3, laser: 2, sail: 2, alloy: 4, composite: 4, dust: 3, mag: 3, spin: 3, hydro: 4, loop: 4, algae: 3, soil: 2, gene: 3, embryo: 3, rv: 4, transit: 4, ao: 3, coron: 3, spectro: 2, interf: 1, robot: 4, repair: 3, ai: 3, crisis: 3, govern: 3, select: 2, justice: 2, launch: 4, assembly: 3, moon: 3, asteroid: 1, bunker: 3, weather: 2, deflect: 2, reactor: 4, dome: 3, terra: 1 },
      units: { envoy: 3, engineer: 5, convoy: 5 }, ind: 400, pc: 20, imps: 22
    }
  };

  D.INTRO = 'A dark object, found in 2027 by a survey telescope, is on a path that will throw a comet shower into the inner Solar System. '
    + 'The first dangerous impacts arrive on a known date. Soot, sulfate haze and failed harvests follow. There is no way to stop all of it. '
    + 'You head the Exodus Authority, a fragile coalition. The map is the real Earth. Win the nations, dig the ore, build the pads, lift an Ark, choose who goes.';

  /* ---------- names for people (mixed, plausible) ---------- */
  D.NAMES = {
    f: ['Amara', 'Lucia', 'Mei', 'Ingrid', 'Priya', 'Noor', 'Katarzyna', 'Yuki', 'Fatima', 'Elena', 'Thandiwe', 'Sofia', 'Hana', 'Marisol', 'Aigerim', 'Ruth', 'Ana', 'Oksana', 'Leila', 'Chiara', 'Dalia', 'Ngozi', 'Mina', 'Beatriz'],
    m: ['Tomas', 'Kwame', 'Haruto', 'Rafael', 'Sven', 'Omar', 'Dmitri', 'Arjun', 'Lars', 'Mateo', 'Jin', 'Kofi', 'Pavel', 'Samir', 'Luca', 'Daniel', 'Bakhyt', 'Ivan', 'Tariq', 'Wei', 'Emeka', 'Hugo', 'Diego', 'Ravi'],
    s: ['Okafor', 'Lindqvist', 'Tanaka', 'Moreau', 'Haddad', 'Petrova', 'Iyer', 'Duarte', 'Nowak', 'Chen', 'Mwangi', 'Rossi', 'Castillo', 'Sato', 'Bekele', 'Novak', 'Varga', 'Hassan', 'Kovacs', 'Jensen', 'Ortega', 'Silva', 'Kim', 'Alvarez', 'Nasser', 'Fischer', 'Dube', 'Park', 'Yilmaz', 'Roy']
  };
  D.FIELDS = { astro: 'Astronomer', eng: 'Engineer', bio: 'Biologist', soc: 'Sociologist' };
  D.JOBS = ['Doctor', 'Teacher', 'Farmer', 'Welder', 'Nurse', 'Electrician', 'Pilot', 'Chemist', 'Mechanic', 'Cook', 'Programmer', 'Geologist', 'Midwife', 'Carpenter', 'Botanist', 'Linguist'];
  D.FEMALE = 'f01 f02 f03 f04 f05 f06 f07 f08 f09 f10 f11 f12 f13 f14 f15 f17 fb1 fb2 fb3'.split(' ');
  D.MALE = 'm01 m02 m03 m04 m05 m06 m07 m08 m09 m10 m11 m12 m13 m14 m15 m16 m17 m18 m19 m21 mb4'.split(' ');

  /* ---------- negotiations: one scenario per leading faction of the bloc. diff: hardness 0..1 (success chance falls with it). ----------
     cost: {pc, ind, kp}. seats: berths promised (taken from the Ark's capacity). ob: an obligation with a due date (quarters). fac: faction shifts. */
  D.NEGOTIATIONS = {
    stayers: {
      title: 'The Bunker Question', pic: 'hall',
      text: '{leader} receives you in {cap}. "My people have lived here for a thousand years. Show me why they should help build a ship that none of them will ride. Show me what stays."',
      options: [
        { label: 'Bunkers first', diff: 0.30, tip: 'Promise a Bunker on your land within 24 quarters. The Stayers cheer. Leavers fret.', ob: { kind: 'bunker', due: 24 }, fac: { stayers: 6, leavers: -3 } },
        { label: 'Share the data', diff: 0.45, tip: 'Hand over your impact forecasts. Costs 30 Knowledge. Trust grows fast if it works.', cost: { kp: 30 }, fac: { stayers: 3, meritists: 2 } },
        { label: 'Demand it', diff: 0.70, tip: 'Spend Political Capital and demand. Only works if they already trust you.', cost: { pc: 2 }, fac: { stayers: -4, leavers: 2 } }
      ]
    },
    leavers: {
      title: 'A Seat at the Table', pic: 'council',
      text: '{leader} is brisk. "We will build, we will mine, we will lift. What do we get? I want a number, and I want it in writing."',
      options: [
        { label: 'Berths, in writing', diff: 0.25, tip: 'Guarantee 400 berths on the Ark. Easy yes, but they come out of your capacity.', seats: 400, fac: { leavers: 5, lotterists: -2 } },
        { label: 'A pad on their land', diff: 0.40, tip: 'Promise to raise a Launch pad there within 28 quarters. Prestige for them.', ob: { kind: 'pad', due: 28 }, fac: { leavers: 4 } },
        { label: 'Common cause', diff: 0.65, tip: 'Ask for support on trust alone. Spend 2 Political Capital.', cost: { pc: 2 }, fac: { leavers: 1 } }
      ]
    },
    lotterists: {
      title: 'The Fair Draw', pic: 'square',
      text: '{leader} meets you in a crowded square in {cap}. "If this ship leaves, every adult must have the same chance. Not the rich. Not the clever. The same."',
      options: [
        { label: 'Pledge the draw', diff: 0.25, tip: 'Commit to a lottery for half the berths. Meritists will object.', fac: { lotterists: 8, meritists: -6, corporates: -3 }, pledge: 'lottery' },
        { label: 'Open the books', diff: 0.45, tip: 'Publish the Ark accounts. Costs 2 Political Capital, builds lasting trust.', cost: { pc: 2 }, fac: { lotterists: 4, corporates: -4 } },
        { label: 'Offer relief now', diff: 0.50, tip: 'Pay for relief convoys. Costs 40 Industry.', cost: { ind: 40 }, fac: { lotterists: 3, faith: 2 } }
      ]
    },
    meritists: {
      title: 'The Skills Argument', pic: 'lab',
      text: '{leader} sets a stack of reports on the desk. "Every seat given to someone who cannot fix a pump or deliver a child is a seat taken from the whole ship. Convince me you understand that."',
      options: [
        { label: 'Merit seats', diff: 0.30, tip: 'Pledge that a third of berths go by skill. Lotterists will object.', fac: { meritists: 7, lotterists: -5 }, pledge: 'merit' },
        { label: 'A lab in {cap}', diff: 0.40, tip: 'Promise a Laboratory on their land within 24 quarters.', ob: { kind: 'lab', due: 24 }, fac: { meritists: 3 } },
        { label: 'Argue it out', diff: 0.60, tip: 'Spend 2 Political Capital on a hard public debate.', cost: { pc: 2 }, fac: { meritists: 2 } }
      ]
    },
    corporates: {
      title: 'The Terms Sheet', pic: 'glass',
      text: '{leader} slides a contract across the table in {cap}. "We move faster than any council. Let us build for you, own what we build, and we will have your ship in the sky."',
      options: [
        { label: 'Sign the contract', diff: 0.20, tip: 'They join and send 80 Industry. A quarter of berths are theirs when the Ark leaves. Lotterists seethe.', cost: { ind: -80 }, seats: 300, fac: { corporates: 8, lotterists: -6, faith: -3 } },
        { label: 'Counter-offer', diff: 0.45, tip: 'Fixed fees, no berths. Costs 2 Political Capital.', cost: { pc: 2 }, fac: { corporates: 2, lotterists: 1 } },
        { label: 'Walk out', diff: 0.75, tip: 'Hold the line. They may follow, or they may not. Costs 1 Political Capital.', cost: { pc: 1 }, fac: { corporates: -4, lotterists: 3 } }
      ]
    },
    faith: {
      title: 'Before the Altar', pic: 'temple',
      text: '{leader} greets you in the old quarter of {cap}. "Our dead are here. Our children are here. You are asking us to give you the future. We ask what you will do with the past."',
      options: [
        { label: 'A garden aboard', diff: 0.30, tip: 'Promise a burial garden and a chapel on the Ark: 60 berths of space. Faith groups approve.', seats: 60, fac: { faith: 8, meritists: -2 } },
        { label: 'Care for the living', diff: 0.40, tip: 'Send relief food: costs 30 Industry. A convoy will do the rest.', cost: { ind: 30 }, fac: { faith: 4, lotterists: 2 } },
        { label: 'Reason with them', diff: 0.60, tip: 'Explain the science. 2 Political Capital. Works if they are not afraid.', cost: { pc: 2 }, fac: { faith: -1, meritists: 2 } }
      ]
    }
  };
  /* ---------- scripted crises (ROUND 4, Hard and Cruel only) ----------
     Each is announced `lead` quarters ahead with a sheet and a countdown in the Next strip, and strikes on a fixed turn (a fraction of the warning, TUNING; no dice).
     q = cost to prepare, in QUARTERS OF CURRENT INCOME (MODEL: the cost scales with the economy, so it bites the same at any push); it is paid from income first (a levy), not from the pool.
     Preparing, or meeting the free answer (the state test in rules.js R.crisisNow), averts the blow. Bracing takes it: pen is what it does (TUNING, about twice the preparing cost). */
  D.CRISES = {
    famine:   { title: 'The harvests are failing', who: 'Food ministry', pic: 'camp', q: 2,
      text: 'A drought and a blight are about to meet. In {left} quarters the stores will be hit: {pen}. Ship grain ahead of it for {cost} Industry (taken from income), or build {ok}. You have {now}.',
      pen: 'food falls by 70, stability falls by 10 and output drops 55% for 14 quarters', ok: '{GRAN_OK} granaries in coalition cities' },
    grid:     { title: 'The grids are failing', who: 'Grid operators', pic: 'glass', q: 2,
      text: 'Storm damage and old transformers: in {left} quarters the grids drop. {pen}. Buy spares for {cost} Industry (taken from income), or keep {ok}. Spare power is {now}.',
      pen: 'every launch pad stands idle for 6 quarters, Knowledge falls 70% and output 30% for 10 quarters', ok: '{SPARE_MW} MW of spare power (about two reactors)' },
    coup:     { title: '{bloc} is about to walk out', who: 'Council of Nations', pic: 'council', q: 2.5, pcs: 3,
      text: '{bloc} is the shakiest part of the coalition: stability {stab}, trust {trust}. In {left} quarters its government will fall and it will leave the coalition, with its cities, mines and berths. Send a delegation: {cost} Industry (from income) and 3 Capital raise its stability by 12 and trust by 10. Or lift it to stability {COUP_STAB} and trust {COUP_TRUST} yourself (relief depots, clinics, Martial order, aid at its capital).',
      pen: '{bloc} leaves the coalition and must be won back, and trust and stability fall everywhere', ok: '{bloc} at stability {COUP_STAB} and trust {COUP_TRUST}' },
    sabotage: { title: 'Saboteurs at the launch yards', who: 'Security service', pic: 'yardgate', q: 2.5,
      text: 'The security service has a name and a date. In {left} quarters a cell will strike the stores at the pads. A guard detail costs {cost} Industry (taken from income). Without it, the part furthest along in lifting loses 60% of what is already lifted; if nothing is lifted yet, every pad stands idle 6 quarters.',
      pen: 'the furthest-lifted part loses 60% of its lifted mass, and a built part is flagged for a fault', ok: '' },
    plague:   { title: 'A plague cuts the workforce', who: 'Health ministry', pic: 'lab', q: 2,
      text: 'A fast respiratory illness is moving through the cities. In {left} quarters the wave peaks: {pen}. Vaccinate for {cost} Industry (taken from income), or have {ok}. You have {now}.',
      pen: 'output falls 50% and Knowledge 40% for 14 quarters, stability falls by 3', ok: '{CLINICS_OK} clinics in coalition cities' },
    early:    { title: 'The shower will come early', who: 'Observatory network', pic: 'port', q: 1,
      text: 'Fresh tracking shows the debris stream is {shift} quarters closer than the warning said. In {left} quarters the first dangerous impact and Boarding Day both move {shift} quarters earlier. Re-fitting every telescope to the new orbit costs {cost} Industry (taken from income) and limits the move to {keep} quarters.',
      pen: 'the first impact and Boarding Day move 8 quarters earlier', ok: '' }
  };
  /* ---------- ROUND 7: DEALINGS. A rolling offer every few quarters, from the first lab until Boarding Day. Each has two or three options with visible numbers (Industry, ore at the pad, output for some quarters,
     a bloc's trust, the next crisis' price). Amounts are written in QUARTERS OF CURRENT INCOME (v.m(q)), so the stakes rise with the economy, and a tier (1.0 at turn 12 up to 2.0 at turn 82, TUNING) widens ore and boosts.
     Everything here is TUNING; the mechanism (a scheduled offer, applied through fx keys) is MODEL. v: u income unit, tier, m(q) money, kt(n) ore, bloc / blocI, ore, oreRes. need = condition keys rules.js checks. ---------- */
  D.DEAL_CADENCE = { story: 7, standard: 5, hard: 5, cruel: 5 };      // TUNING: quarters between offers
  D.DEAL_FIRST = 14;                                                     // TUNING: the first offer (after the guide's first lab has had time)
  D.DEAL_PRICE = { story: 1, standard: 1, hard: 1, cruel: 1 };        // TUNING (Round 9): price multiplier on Industry costs; Cruel's guided player dropped from 2 to 1 of 5 when Dealings arrived, they cost Industry it needs for pads
  D.DEAL_COOL = 36;                                                      // TUNING: the same offer does not return within 36 quarters (ROUND 10: was 28; the first 90 quarters of a hand-played game showed 'The foremen offer a surge' at 16 and 62)
  D.DEALS = {
    ore: { need: ['pad', 'short'], title: 'Ore on the table', pic: 'port',
      text: (v) => v.bloc + ' has ' + v.ore + ' to spare and a price in mind. You are short of it at the pads, and a convoy cannot haul it all in time.',
      options: (v) => [
        { label: 'Buy it', tip: 'Pay ' + v.m(2.2) + ' Industry; ' + v.kt(16) + ' kt of ' + v.ore + ' arrive at your pad now.', fx: { ind: -v.m(2.2), ore: { res: v.oreRes, kt: v.kt(16) } } },
        { label: 'Call in a favour', tip: 'Costs ' + v.pcc(4) + ' Political Capital and some goodwill with ' + v.bloc + '; ' + v.kt(10) + ' kt arrive at the pad.', fx: { pc: -v.pcc(4), blocTrust: -3, ore: { res: v.oreRes, kt: v.kt(10) } } },
        { label: 'Pass', tip: 'Nothing changes.', fx: {} }] },
    overtime: { need: [], title: 'The foremen offer a surge', pic: 'yardgate',
      text: () => 'The pad and mine foremen can push the crews for a stretch if you let them. It is a quarter-and-a-half of output for a price that is not all in Industry.',
      options: (v) => [
        { label: 'Double shifts', tip: 'Output +30% for 6 quarters, but stability -3 and trust -1 everywhere.', fx: { boost: { prod: 1.3, q: 6 }, stab: -3, trust: -1 } },
        { label: 'Fair pay', tip: 'Pay ' + v.m(1) + ' Industry; output +15% for 6 quarters, stability +1.', fx: { ind: -v.m(1), boost: { prod: 1.15, q: 6 }, stab: 1 } },
        { label: 'Refuse', tip: 'Nothing changes; the crews are grateful, stability +1.', fx: { stab: 1 } }] },
    demand: { need: ['blocs2'], title: 'A nation wants more', pic: 'council',
      text: (v) => v.bloc + ' says it carries its share of the Ark and gets a seat at nobody\'s table. It wants something it can show its people, and it wants an answer now.',
      options: (v) => [
        { label: 'Fund its depots', tip: 'Pay ' + v.m(1.6) + ' Industry; ' + v.bloc + ' trust +10 and stability +6.', fx: { ind: -v.m(1.6), blocTrust: 10, blocStab: 6 } },
        { label: 'Promise berths', tip: 'Costs nothing now: ' + v.seats + ' berths owed to others at selection. ' + v.bloc + ' trust +12.', fx: { seats: v.seats, blocTrust: 12 } },
        { label: 'Refuse', tip: v.bloc + ' trust -8 and stability -5.', fx: { blocTrust: -8, blocStab: -5 } }] },
    grant: { need: ['lab'], title: 'A grant with strings', pic: 'lab',
      text: () => 'A foundation offers a large grant for the laboratories. The only question is who owns what the labs find.',
      options: (v) => [
        { label: 'Publish openly', tip: 'About ' + v.kpq(1.8) + ' Knowledge now, but the open-access terms cost ' + v.m(1.5) + ' Industry; trust +2, the Corporates -6.', fx: { kp: v.kpq(1.8), ind: -v.m(1.5), trust: 2, fac: { corporates: -6 } } },
        { label: 'License it', tip: '+' + v.m(1.5) + ' Industry now, but the labs lose about ' + v.kpq(1.5) + ' Knowledge to paperwork; the Corporates +5.', fx: { ind: v.m(1.5), kp: -v.kpq(1.5), fac: { corporates: 5 } } },
        { label: 'Decline', tip: 'Nothing changes.', fx: {} }] },
    insurer: { need: ['crises'], title: 'Cover against the next blow', pic: 'office',
      text: () => 'A reinsurance syndicate has priced the shower and your coalition\'s soft spots. It offers to underwrite part of the next crisis if you pay the premium today.',
      options: (v) => [
        { label: 'Full cover', tip: 'Pay ' + v.m(3) + ' Industry; the next crisis costs 50% less to prepare for.', fx: { ind: -v.m(3), disc: 0.5 } },
        { label: 'Partial cover', tip: 'Pay ' + v.m(1.5) + ' Industry; the next crisis costs 25% less to prepare for.', fx: { ind: -v.m(1.5), disc: 0.25 } },
        { label: 'No premium', tip: 'Nothing changes.', fx: {} }] },
    poach: { need: ['lab'], title: 'Corporate recruiters at the gate', pic: 'glass',
      text: () => 'A firm with its own ark ambitions is offering your pad engineers double. The engineers are polite about it and are waiting for your answer.',
      options: (v) => [
        { label: 'Raise wages', tip: 'Pay ' + v.m(2) + ' Industry; the Corporates -3.', fx: { ind: -v.m(2), fac: { corporates: -3 } } },
        { label: 'Offer shares', tip: 'Costs ' + v.pcc(2) + ' Political Capital; the Corporates +5, trust -1.', fx: { pc: -v.pcc(2), trust: -1, fac: { corporates: 5 } } },
        { label: 'Let them go', tip: 'The launch complex loses two quarters of lifting.', fx: { hold: 2 } }] },
    toll: { need: ['mine'], title: 'Wardens on the ore road', pic: 'camp',
      text: () => 'Local wardens have put a gate across the convoy road and want a toll. Your haulers are waiting in a line.',
      options: (v) => [
        { label: 'Pay the toll', tip: 'Pay ' + v.m(1) + ' Industry; the cut lines open.', fx: { ind: -v.m(1), cutClear: 1 } },
        { label: 'Send escorts', tip: 'Costs ' + v.pcc(3) + ' Political Capital, stability -1; the cut lines open.', fx: { pc: -v.pcc(3), stab: -1, cutClear: 1 } },
        { label: 'Drive through', tip: 'Free, but a convoy loses half its load.', fx: { rob: 1 } }] },
    grain: { need: ['hungry'], title: 'Grain on the water', pic: 'square',
      text: () => 'Traders have grain on the water and not enough buyers. Your food balance is thinner than it looks.',
      options: (v) => [
        { label: 'Buy grain', tip: 'Pay ' + v.m(1.2) + ' Industry; +60 food.', fx: { ind: -v.m(1.2), food: 60 } },
        { label: 'Ration', tip: 'Stability -3; +30 food.', fx: { stab: -3, food: 30 } },
        { label: 'Wait', tip: 'Nothing changes.', fx: {} }] },
    defector: { need: ['lab'], title: 'An engineer comes over', pic: 'glass',
      text: () => 'A senior engineer from a corporate programme has walked out with drive plans and wants to talk to you before anyone else.',
      options: (v) => [
        { label: 'Take the plans', tip: 'About ' + v.kpq(2) + ' Knowledge now; security and a bounty cost ' + v.m(2) + ' Industry; the Corporates -8, trust -2.', fx: { kp: v.kpq(2), ind: -v.m(2), trust: -2, fac: { corporates: -8 } } },
        { label: 'Debrief in public', tip: 'About ' + v.kpq(1) + ' Knowledge and 2 Political Capital for ' + v.m(0.8) + ' Industry; the Corporates -2.', fx: { kp: v.kpq(1), pc: 2, ind: -v.m(0.8), fac: { corporates: -2 } } },
        { label: 'Send him back', tip: 'Nothing changes; trust +1.', fx: { trust: 1 } }] },
    court: { need: ['free'], title: 'A free nation is being courted', pic: 'hall',
      text: (v) => 'Corporate envoys are courting ' + v.free + ' with cheap credit. You have not been to its capital yet, and its government has noticed.',
      options: (v) => [
        { label: 'Send aid ahead', tip: 'Pay ' + v.m(1.5) + ' Industry; ' + v.free + ' trust in you +14, so the talks go better when your Envoy arrives.', fx: { ind: -v.m(1.5), blocTrust: 14 } },
        { label: 'Quiet diplomacy', tip: 'Costs ' + v.pcc(3) + ' Political Capital; ' + v.free + ' trust in you +9.', fx: { pc: -v.pcc(3), blocTrust: 9 } },
        { label: 'Not now', tip: v.free + ' trust in you -5; the Corporates +2.', fx: { blocTrust: -5, fac: { corporates: 2 } } }] },
    summit: { need: ['blocs2'], title: 'The nations ask for a summit', pic: 'hall',
      text: () => 'Two nations have asked for a summit before they will commit more. A week of speeches, or a week of private deals.',
      options: (v) => [
        { label: 'Hold the summit', tip: 'Costs ' + v.pcc(4) + ' Political Capital; trust +3 and stability +2 everywhere.', fx: { pc: -v.pcc(4), trust: 3, stab: 2 } },
        { label: 'Private deals', tip: '+2 Political Capital; trust -4 and stability -3 everywhere.', fx: { pc: 2, trust: -4, stab: -3 } },
        { label: 'Skip it', tip: 'Nothing changes.', fx: {} }] }
  };
  D.LEADER_TITLES = ['President', 'Prime Minister', 'Chancellor', 'Premier', 'Secretary General', 'First Minister', 'Speaker', 'Governor-General'];

  /* ---------- crisis events (each has a picture key `pic`). fx keys are applied by rules.js (pc ind kp stab trust fac hold risk seats news). ---------- */
  D.EVENTS = {
    selection: {
      title: 'The Selection Question', who: 'Council of Nations', pic: 'council', forced: true,
      text: 'The hull will soon have berths and the coalition has to say who gets one. The nations have waited as long as they can. Three plans are on the table.',
      options: [
        { label: 'Lottery', tip: 'Every adult has an equal draw. Best genetic diversity. Meritists and Corporates object.', fx: { policy: 'lottery', fac: { lotterists: 14, faith: 6, meritists: -14, corporates: -8 } } },
        { label: 'Mixed', tip: 'Half by lot, half by need. A compromise nobody loves.', fx: { policy: 'mixed', fac: { lotterists: 2, meritists: 2 } } },
        { label: 'Merit', tip: 'Places go to the skills, health and record the ship needs. Lotterists and Faith object.', fx: { policy: 'merit', fac: { meritists: 14, corporates: 8, lotterists: -16, faith: -10 } } }
      ]
    },
    whistle: {
      title: 'The invoice', who: 'A procurement clerk', pic: 'office',
      text: 'A clerk hands you paper: a supplier billed the pad programme for steel that never arrived. It runs through three nations. The press has a copy too.',
      options: [
        { label: 'Audit', tip: 'Costs 4 Political Capital and 30 Industry. Trust rises.', fx: { pc: -4, ind: -30, trust: 3, fac: { corporates: -8, lotterists: 4 } } },
        { label: 'Quiet word', tip: 'Free. Nothing changes; the story leaks later.', fx: { stab: -2, trust: -2, fac: { corporates: 3 } } }
      ]
    },
    strike: {
      title: 'Pad workers walk out', who: 'Launch complex', pic: 'yardgate',
      text: 'The crews at the launch complex have stopped work. They want hazard pay and a say in the schedule. The next window is in days.',
      options: [
        { label: 'Pay', tip: 'Costs 50 Industry. Work resumes.', fx: { ind: -50, fac: { leavers: 3 } } },
        { label: 'Negotiate', tip: 'Costs 3 Political Capital. Launches pause for two quarters.', fx: { pc: -3, hold: 2, trust: 1 } },
        { label: 'Break it', tip: 'Free now. Stability drops and launch risk rises for four quarters.', fx: { stab: -4, risk: 4, trust: -3 } }
      ]
    },
    blackmarket: {
      title: 'Ore leaves by night', who: 'Customs', pic: 'port',
      text: 'Customs report ore and uranium leaving by night on unregistered freighters. The buyers pay in gold. One of your own mines is on the route.',
      options: [
        { label: 'Crack down', tip: 'Costs 3 Political Capital. Stops the leak and a cut route.', fx: { pc: -3, cutClear: true, trust: -1 } },
        { label: 'Tax it', tip: 'A cut of 40 Industry comes to you; corruption rises.', fx: { ind: 40, trust: -3, fac: { corporates: 4, lotterists: -3 } } },
        { label: 'Look away', tip: 'A convoy is robbed on its next run.', fx: { rob: true } }
      ]
    },
    refugees: {
      title: 'Refugees at the border', who: 'Border council', pic: 'camp',
      text: 'Millions are moving out of a ruined region into its neighbours. Camps are full. Local governors ask what the coalition will do.',
      options: [
        { label: 'Open the camps', tip: 'Costs 50 Industry. Stability holds. Faith approves.', fx: { ind: -50, stab: 1, fac: { faith: 7, lotterists: 3 } } },
        { label: 'Hold the line', tip: 'Free. Border nations lose stability.', fx: { stab: -3, trust: -2, fac: { faith: -6 } } }
      ]
    },
    cult: {
      title: 'Threat against the pads', who: 'Security service', pic: 'yardgate',
      text: 'A doomsday group has threatened the launch complex. The service can double the guard or trust its sources.',
      options: [
        { label: 'Guard it', tip: 'Costs 45 Industry. No incident.', fx: { ind: -45 } },
        { label: 'Trust the sources', tip: 'Free. Launch risk is higher for six quarters.', fx: { risk: 6 } }
      ]
    },
    bid: {
      title: 'A consortium bids for the Ark', who: 'Corporate board', pic: 'glass',
      text: 'A consortium of firms offers to finance the drive section in exchange for ownership of the yard after launch. Engineering says the money is real.',
      options: [
        { label: 'Accept', tip: 'Gain 140 Industry. Lotterists and Faith are angry. A quarter of the berths go to them.', fx: { ind: 140, seats: 250, fac: { corporates: 12, lotterists: -10, faith: -5 } } },
        { label: 'Refuse', tip: 'Corporates drift away.', fx: { fac: { corporates: -8, lotterists: 4 } } }
      ]
    },
    publish: {
      title: 'A laboratory asks to publish', who: 'Lab directors', pic: 'lab',
      text: 'A consortium of labs asks to share its raw results across the nations. It speeds everyone and shows a hand you wanted to keep.',
      options: [
        { label: 'Publish', tip: 'Knowledge Points rise now. Corporates lose edge.', fx: { kp: 120, trust: 2, fac: { corporates: -5 } } },
        { label: 'Hold', tip: 'No change.', fx: { fac: { corporates: 2 } } }
      ]
    },
    raid: {
      title: 'The line is cut', who: 'Route wardens', pic: 'port',
      text: 'Armed men have taken a bridge on a freight line near an unstable region. Convoys cannot pass until it is cleared or paid for.',
      options: [
        { label: 'Pay the toll', tip: 'Costs 25 Industry. The line opens.', fx: { ind: -25, cutClear: true } },
        { label: 'Send an Engineer', tip: 'Free, but an Engineer must go there and spend a quarter.', fx: {} }
      ]
    }
  };

  /* ---------- the picture behind an event: a drawn scene key -> description used by the art code ---------- */
  D.PIC_KEYS = ['hall', 'council', 'square', 'lab', 'glass', 'temple', 'office', 'yardgate', 'port', 'camp'];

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
