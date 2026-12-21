/* PROXIMA II: Passage. Static content: rooms, points of interest, clues per truth, puzzles, the Ship Science Tree, events, endings.
   No DOM, no state. rules.js reads this; ui.js reads names from it. Constants here are labelled MODEL (a game assumption),
   TUNING (balance only) or SOURCE (taken from GAME_DESIGN.md). Text is game writing, not world fact. */
(function (root) {
  'use strict';
  const D = {};

  /* ---------- time (SOURCE: GAME_DESIGN 3.6; fractions of the trip, shifted by cruise speed) ---------- */
  D.ACT_FRAC = [0.28, 0.38, 0.49, 0.62, 0.887, 1.0];           // TUNING: act starts as a share of trip_years
  D.ACT_NAMES = ['I. Waking', 'II. Cracks', 'III. Midpoint', 'IV. Deceleration', 'V. Arrival'];
  D.BURN_YEARS = 7;                                            // MODEL: the braking burn takes the last 7 years
  D.START_FRAC = { waking: 0.28, crisis: 0.49, burn: 0.887 };   // TUNING: where each quick start begins

  /* ---------- departments (SOURCE: 3.3) and the branch each one researches ---------- */
  D.DEPTS = {
    eng: { name: 'Engineering', short: 'ENG', branch: 'drive', tip: 'Reactors, drive, repairs. Also keeps air and water loops running.' },
    agro: { name: 'Agronomy', short: 'AGR', branch: 'eco', tip: 'Gardens and food. Helps the air loops.' },
    med: { name: 'Medicine', short: 'MED', branch: 'med', tip: 'Health, disease, births, radiation.' },
    sec: { name: 'Security and Watch', short: 'SEC', branch: 'hull', tip: 'Dust watch and hull parties. Also keeps order, by force if you let it.' },
    edu: { name: 'Education', short: 'EDU', branch: 'soc', tip: 'Schools and mediation. Makes order last.' },
    arc: { name: 'Archive and Culture', short: 'ARC', branch: 'sig', tip: 'Records, rites, rumours, the Earth beam.' },
    nav: { name: 'Navigation', short: 'NAV', branch: 'nav', tip: 'Course, telescopes, the burn plan.' }
  };
  D.DEPT_IDS = ['eng', 'agro', 'med', 'sec', 'edu', 'arc', 'nav'];
  D.LABOUR = 12;                                                // TUNING: labour points to spend over seven departments
  D.DEFAULT_ALLOC = { eng: 2, agro: 2, med: 1, sec: 1, edu: 1, arc: 1, nav: 1 };   // TUNING: the ship as handed over (9 of 12 used)

  /* ---------- the six dials plus drive and fuel ---------- */
  D.DIALS = {
    power: { name: 'Power', tip: 'Reactor output against what the ship draws. Under 30 the lights and pumps fail in turn.' },
    life: { name: 'Life support', tip: 'Air, water and recycling loops. Also sets how many people the ship can hold.' },
    hull: { name: 'Hull', tip: 'Skin, dust shield and frames. Dust strikes wear it down. Zero is the end.' },
    order: { name: 'Order', tip: 'Cohesion and consent. Falls with scarcity, injustice, fear and rumour.' },
    food: { name: 'Food', tip: 'Stores and harvest. Under 25 people go hungry.' },
    shield: { name: 'Shielding', tip: 'Protection against cosmic rays and flares. Low shielding hurts health and births.' }
  };
  D.DIAL_IDS = ['power', 'life', 'hull', 'order', 'food', 'shield'];

  /* ---------- policies (SOURCE: 3.3 decisions each month; here each quarter) ---------- */
  D.POLICIES = {
    ration: { name: 'Rations', opts: ['Full', 'Lean', 'Strict'], tip: 'Full: everyone eats. Strict: 30% less food eaten, grumbling grows.' },
    shifts: { name: 'Work shifts', opts: ['Light', 'Normal', 'Heavy'], tip: 'Heavy shifts give 25% more work and wear people down. Light gives 20% less.' },
    births: { name: 'Births', opts: ['Closed', 'Licensed', 'Open'], tip: 'Open births grow the crew and strain air and food. Closed starves the next generation.' },
    law: { name: 'Law', opts: ['Mediation', 'Courts', 'Martial'], tip: 'Martial law gives quick order and eats legitimacy. Courts are slow and last.' },
    rites: { name: 'Rites', opts: ['None', 'Holidays', 'Grand'], tip: 'Holidays and rites cost a little food and power and calm rumours.' }
  };
  D.POLICY_IDS = ['ration', 'shifts', 'births', 'law', 'rites'];
  D.DEFAULT_POLICY = { ration: 0, shifts: 1, births: 1, law: 1, rites: 1 };

  /* ---------- factions: what each one likes (-1..1 for [ration strictness, shifts, births, law, rites]) ---------- */
  D.FACTIONS = {
    stayers: { name: 'Stayers', taste: [0, -0.4, 0.2, -0.3, 0.5], note: 'Still grieve Earth. Want rites and gentle law.' },
    leavers: { name: 'Leavers', taste: [0.3, 0.3, 0.1, 0.1, 0], note: 'Believe in the mission. Accept hardship for the burn.' },
    lotterists: { name: 'Lotterists', taste: [-0.5, -0.3, 0.2, -0.4, 0.2], note: 'Want equal shares and open courts.' },
    meritists: { name: 'Meritists', taste: [0.4, 0.4, -0.2, 0.5, -0.3], note: 'Want skill to rule and order kept.' },
    corporates: { name: 'Corporates', taste: [-0.4, 0.4, 0.3, 0.1, -0.4], note: 'Want production and fewer rules.' },
    faith: { name: 'Faith', taste: [0, -0.2, 0.6, 0.1, 0.8], note: 'Want births and rites.' }
  };
  /* session 7: what a named person says when they have no clue to give (it used to be "keeps a neutral face. Nothing useful for the case." for everyone). Chosen by faction and by how they feel about the council
     (loyalty over 65 warm, under 35 bitter), never at random, so the same person says the same thing in the same mood and the rules' random stream is untouched. */
  D.VOICE = {
    stayers: { warm: ['"The lamps were lit on Landing Day. My mother would have wept. Ask what you like."', '"You kept the rites. People remember who kept them."'], cool: ['"I keep the old calendar in my head. Earth\'s seasons. The rest is other people\'s business."', '"We buried our dead gently here. I would like that to go on."'], bitter: ['"You cut the rites and called it order. Do not ask me for favours."', '"There are people who stopped lighting lamps because of you."'] },
    leavers: { warm: ['"Forty more years and the burn. Whatever helps us get there, I will do."', '"At last, a council that counts the distance."'], cool: ['"I do my shift and I count the years. That is all I have to say."', '"The mission does not care if we are comfortable."'], bitter: ['"Too slow and too soft. The Ark needs a captain, not a committee."', '"Every week you dither is a week of fuel."'] },
    lotterists: { warm: ['"At least this table listens. Nobody here was born better than anyone else."', '"Open courts. I said it would work and it is working."'], cool: ['"Equal shares, open courts. Everything else is a story the strong tell."', '"I draw my lot like everyone. I do not complain."'], bitter: ['"The draw is rigged and you know it."', '"Say one thing about fairness and I will laugh."'] },
    meritists: { warm: ['"Competence is finally being counted. Ask. I will give you facts."', '"Put the right people on the right jobs. You are doing that."'], cool: ['"Give the work to those who can do it. The rest follows."', '"I read the dials, not the rumours."'], bitter: ['"You hand out power like rations. Something will break."', '"Half your appointees could not fix a latch."'] },
    corporates: { warm: ['"Output is up. I will say that for you."', '"You cut a rule last quarter. Three hundred hours came back."'], cool: ['"Fewer rules, more throughput. Write that on your wall."', '"Ask me about the numbers. I never lie about the numbers."'], bitter: ['"Every new rule costs me a shift. Do your sums."', '"You are strangling the yards and calling it care."'] },
    faith: { warm: ['"The children are being born. That is the only prayer that counts."', '"The garden is green and the rites are kept. Thank you."'], cool: ['"We keep the rites, and the rites keep us."', '"Some things cannot be counted. Birth is one."'], bitter: ['"You treat us as a cost line. The ship has a soul and you are starving it."', '"We pray for you. Mostly we pray you leave."'] }
  };
  D.VOICE_PRESS = ['"You are leaning on me. I have said what I know."', '"Is this an interrogation? Then say so."', '"Press all you like. I was asleep."'];
  D.VOICE_FAVOUR = ['"A spare, from you. I will not forget it."', '"That was kind. People will hear of it."', '"Nobody has done that for me in years."'];
  D.VOICE_SHUT = ['"I have nothing to say."', '"Not here. Not to you."', '"Ask me when the lights are on."', '"I was asleep. Ask the log."'];
  D.FACTION_IDS = ['stayers', 'leavers', 'lotterists', 'meritists', 'corporates', 'faith'];

  /* ---------- people ---------- */
  D.FIRST = ['Amara', 'Tomas', 'Linh', 'Kofi', 'Ingrid', 'Rafael', 'Mei', 'Yusuf', 'Anneke', 'Dmitri', 'Sanaa', 'Joaquin', 'Hana', 'Olu', 'Petra', 'Ravi', 'Elif', 'Mateo', 'Noor', 'Sven', 'Thandi', 'Aiko', 'Bruno', 'Zainab', 'Lars', 'Priya', 'Idris', 'Marta', 'Chen', 'Farid', 'Ximena', 'Kasper', 'Leila', 'Tariq', 'Nadia', 'Emeka', 'Sofia', 'Jun', 'Agnes', 'Hugo', 'Oksana', 'Kwame', 'Ilse', 'Haruto', 'Dalia', 'Pavel', 'Rosa', 'Samir', 'Wren', 'Ana', 'Ceren', 'Isaac', 'Mina', 'Leon', 'Dara', 'Teo', 'Nkechi', 'Viktor', 'Salma', 'Arjun'];
  D.LAST = ['Okafor', 'Lindqvist', 'Tran', 'Moreau', 'Haddad', 'Ito', 'Varga', 'Mbeki', 'Castellan', 'Novak', 'Rahman', 'Duarte', 'Kowalski', 'Abara', 'Silva', 'Petrov', 'Yilmaz', 'Ferrari', 'Nakamura', 'Osei', 'Brandt', 'Quiroga', 'Sato', 'Hassan', 'Larsen', 'Mensah', 'Reyes', 'Volkov', 'Bianchi', 'Zhou', 'Adeyemi', 'Kovacs', 'Delgado', 'Bergman', 'Khan', 'Laurent', 'Ostrowski', 'Banerjee', 'Costa', 'Eze'];
  D.TRAITS = ['steady', 'proud', 'curious', 'bitter', 'devout', 'practical', 'restless', 'gentle', 'secretive', 'loud'];   // MODEL: flavour that nudges candor and loyalty drift
  D.CREW_CAP = 60;                                                                                                    // SOURCE: brief, simulated named citizens
  D.SPECIAL_ROLES = {                                                                                                 // MODEL: witnesses every truth can use
    archivist: { dept: 'arc', title: 'Archivist', hard: 0.35, faction: 'stayers' },
    navapp: { dept: 'nav', title: 'Apprentice navigator', hard: 0.45, faction: 'leavers' },
    engineer: { dept: 'eng', title: 'Senior engineer', hard: 0.4, faction: 'meritists' },
    comms: { dept: 'nav', title: 'Communications officer', hard: 0.65, faction: 'stayers' },
    elder: { dept: 'edu', title: 'Council elder', hard: 0.55, faction: 'lotterists' },
    medic: { dept: 'med', title: 'Ship physician', hard: 0.3, faction: 'leavers' }
  };

  /* ---------- places (8 rooms) ---------- */
  D.ROOMS = {
    ring: { name: 'Spin Ring, Corridor C', act: 0, hazard: 'dark', sign: 'RING C', blurb: 'The long curve of the habitat ring. The floor climbs away in both directions.' },
    bridge: { name: 'Bridge', act: 0, hazard: null, sign: 'BRIDGE', blurb: 'Consoles, a chart table and the forward window. Proxima is the red point ahead.' },
    medbay: { name: 'Medbay', act: 0, hazard: null, sign: 'MEDBAY', blurb: 'Clean light, a wall of drawers, a ledger nobody has closed.' },
    garden: { name: 'Hydroponics Garden', act: 1, hazard: null, sign: 'GARDEN 2', blurb: 'Racks of crops under purple light. Mist hangs at head height.' },
    archive: { name: 'Archive', act: 1, hazard: null, sign: 'ARCHIVE', blurb: 'Paper stacks, drive towers and one green lamp.' },
    reactor: { name: 'Reactor Hall', act: 2, hazard: 'rad', gate: 'P2', sign: 'REACTOR', blurb: 'The spine. No weight here: tools drift past the console.' },
    vault: { name: 'Cryo and Embryo Vault', act: 2, hazard: null, sign: 'VAULT', blurb: 'Frosted pods and shelves of embryos, cold enough to hurt.' },
    sealed: { name: 'Section 9 (sealed)', act: 3, hazard: 'vacuum', gate: 'P5', sign: 'SEC 9', blurb: 'Dark, cold and thin. Something here is wrong.' }
  };
  D.ROOM_IDS = ['ring', 'bridge', 'medbay', 'garden', 'archive', 'reactor', 'vault', 'sealed'];

  /* points of interest: id -> {room, name, act, kind, base}; base is what you see when no clue is placed there */
  D.POIS = {
    r_notice: { room: 'ring', name: 'Notice board', act: 0, kind: 'log', base: 'Rotas, a lost glove, a poster for the harvest dance.' },
    r_scuff: { room: 'ring', name: 'Scuffed floor panel', act: 0, kind: 'physical', base: 'Scratches from a hundred years of carts. Nothing odd.' },
    r_cam: { room: 'ring', name: 'Camera node', act: 0, kind: 'log', base: 'Hours of an empty corridor.', lock: 'P1' },
    r_door: { room: 'ring', name: 'Maintenance door C-14', act: 0, kind: 'puzzle', base: 'A door with its power cut. The manual is in the notice board.', puzzle: 'P1' },
    b_plot: { room: 'bridge', name: 'Navigation plot', act: 0, kind: 'log', base: 'The course to Proxima, a clean line.' },
    b_star: { room: 'bridge', name: 'Star tracker log', act: 0, kind: 'log', base: 'Bearings, temperatures, small corrections.' },
    b_comm: { room: 'bridge', name: 'Communications rack', act: 0, kind: 'log', base: 'The Earth beam is a hiss. Nothing new.' },
    b_chair: { room: 'bridge', name: 'Captain\'s chair log', act: 0, kind: 'log', base: 'Dry weekly summaries signed by the command.' },
    m_ledger: { room: 'medbay', name: 'Admissions ledger', act: 0, kind: 'log', base: 'Sprains, fevers, one broken wrist.' },
    m_morgue: { room: 'medbay', name: 'Mortuary drawers', act: 0, kind: 'physical', base: 'Cold drawers with neat labels.' },
    m_pharm: { room: 'medbay', name: 'Pharmacy cabinet', act: 0, kind: 'physical', base: 'Stock counts match the register.' },
    m_scan: { room: 'medbay', name: 'Radiation badge reader', act: 1, kind: 'log', base: 'Doses within limits.' },
    g_terminal: { room: 'garden', name: 'Nutrient ledger', act: 1, kind: 'log', base: 'Feed rates, pH, a note about the lamp timers.' },
    g_bed: { room: 'garden', name: 'Bed 7, blighted', act: 1, kind: 'physical', base: 'Yellowed leaves on rack seven.' },
    g_vent: { room: 'garden', name: 'Duct grille', act: 1, kind: 'physical', base: 'Warm air and a rattle.', lock: 'P3' },
    g_fix: { room: 'garden', name: 'Seized pump', act: 1, kind: 'puzzle', base: 'A pump housing with a cracked seal.', puzzle: 'P3' },
    g_shrine: { room: 'garden', name: 'Shrine to the first planters', act: 1, kind: 'culture', base: 'Candle stubs and a row of seed packets.' },
    a_index: { room: 'archive', name: 'Index terminal', act: 1, kind: 'log', base: 'A catalogue of everything the ship has ever written down.' },
    a_stacks: { room: 'archive', name: 'Paper stacks', act: 1, kind: 'log', base: 'Founding papers, yellow at the edges.' },
    a_desk: { room: 'archive', name: 'Archivist\'s desk', act: 1, kind: 'log', base: 'Tea rings, a pencil, a drawer of notes.' },
    a_vault: { room: 'archive', name: 'Cold storage drive', act: 2, kind: 'puzzle', base: 'A sealed drive cabinet with a three-step cipher lock.', puzzle: 'P4', lock: 'P4' },
    x_console: { room: 'reactor', name: 'Reactor console', act: 2, kind: 'log', base: 'Output steady, coolant warm, one old alarm masked.' },
    x_leak: { room: 'reactor', name: 'Coolant seep, Loop 2', act: 2, kind: 'physical', base: 'A damp patch and a smell of metal.' },
    x_locker: { room: 'reactor', name: 'Technicians\' locker', act: 2, kind: 'physical', base: 'Gloves, a flask, a spare dosimeter.' },
    x_panel: { room: 'reactor', name: 'Power distribution panel', act: 2, kind: 'physical', base: 'Breakers in rows, one labelled in marker.' },
    x_lock: { room: 'reactor', name: 'Spine airlock', act: 2, kind: 'puzzle', base: 'The airlock between the ring and the spine.', puzzle: 'P2' },
    v_ctrl: { room: 'vault', name: 'Vault controller', act: 2, kind: 'log', base: 'Temperatures steady. All other pods nominal. The log shows your own lid released at 03:12 ship time, by no operator on record. The inner door is on emergency power: the manual lever beside it will open it.' },
    v_tag: { room: 'vault', name: 'Embryo manifest', act: 2, kind: 'log', base: 'Racks and counts, signed each year.' },
    v_pods: { room: 'vault', name: 'Pod bank 3', act: 2, kind: 'physical', base: 'Frost on the glass. Someone sleeps here.' },
    v_door: { room: 'vault', name: 'Inner door', act: 2, kind: 'physical', base: 'A heavy door, cold to the touch.' },
    s_door: { room: 'sealed', name: 'Pressure door', act: 3, kind: 'puzzle', base: 'The sealed section\'s inner door.', puzzle: 'P5' },
    s_wall: { room: 'sealed', name: 'Scratch marks', act: 3, kind: 'physical', base: 'Lines scored in frost on the wall.' },
    s_bunk: { room: 'sealed', name: 'Bunk and supplies', act: 3, kind: 'physical', base: 'Blankets, ration tins, a stub of candle.' },
    s_core: { room: 'sealed', name: 'The chamber', act: 3, kind: 'log', base: 'Something hums behind a cage door.' }
  };
  D.POI_IDS = Object.keys(D.POIS);

  /* ---------- puzzles: the player picks a choice per step. Right answers are permuted by seed. ---------- */
  D.PUZZLES = {
    P1: { room: 'ring', poi: 'r_door', name: 'Route power to door C-14', hintPoi: 'r_notice', hint: 'Notice board: "C-14 wakes in order: bus B, then the relay, then the door."',
      steps: [{ q: 'First, close which breaker?', o: ['Bus A', 'Bus B', 'Bus C'] }, { q: 'Then?', o: ['Bypass', 'Relay K3', 'Lights'] }, { q: 'Last?', o: ['Door motor', 'Fan', 'Camera'] }],
      fail: { cells: 1, dread: 4, text: 'The panel arcs and the corridor goes black for a breath.' }, win: 'The door motor whines and the camera node comes alive.' },
    P2: { room: 'reactor', poi: 'x_lock', name: 'Cycle the spine airlock', hintPoi: 'b_chair', hint: 'The captain\'s log has the lock drill: seal inner, vent to zero, open outer.',
      steps: [{ q: 'First?', o: ['Open outer', 'Seal inner', 'Vent'] }, { q: 'Then?', o: ['Vent to zero', 'Equalise', 'Light test'] }, { q: 'Then?', o: ['Open outer door', 'Open inner door', 'Cycle pump'] }],
      fail: { air: 15, dread: 3, text: 'Air hisses out of the lock and the suit alarm sounds.' }, win: 'The outer door slides and you float into the spine.' },
    P3: { room: 'garden', poi: 'g_fix', name: 'Replace the pump seal', hintPoi: 'g_terminal', hint: 'The nutrient ledger says: depressurise, swap the seal, bleed the line.',
      steps: [{ q: 'First?', o: ['Bleed the line', 'Depressurise', 'Start the pump'] }, { q: 'Then?', o: ['Swap the seal', 'Clean the filter', 'Tighten the bolts'] }, { q: 'Finally?', o: ['Start the pump', 'Bleed the line', 'Close the cover'] }],
      fail: { spares: 3, dread: 1, text: 'The seal tears. You burn a spare.' }, win: 'The pump runs and the duct grille comes free.', needSpares: 2 },
    P4: { room: 'archive', poi: 'a_vault', name: 'Open the cold storage cipher', hintPoi: 'a_desk', hint: 'The archivist\'s notes: the lock wants the oldest date, then the ship\'s name, then the sponsor code.',
      steps: [{ q: 'First word?', o: ['Launch date', 'Crew number', 'Sponsor code'] }, { q: 'Second?', o: ['Ship name', 'Captain', 'Course'] }, { q: 'Third?', o: ['Charter 9', 'Sponsor code', 'Vault key'] }],
      fail: { dread: 2, wp: 1, text: 'The drive locks you out for an hour.' }, win: 'The cabinet clicks. Inside, old drives still turn.' },
    P5: { room: 'sealed', poi: 's_door', name: 'Open Section 9\'s pressure door', hintPoi: 'x_console', hint: 'The reactor log: equalise the lock slowly, open the inner door, then pull the pin.',
      steps: [{ q: 'First?', o: ['Equalise slowly', 'Pull the pin', 'Open the inner door'] }, { q: 'Then?', o: ['Open the inner door', 'Equalise slowly', 'Cut the alarm'] }, { q: 'Then?', o: ['Cut the alarm', 'Pull the pin', 'Kick it'] }],
      fail: { air: 20, dread: 8, text: 'The door shudders. Air screams out of the gap and your heart with it.' }, win: 'The door rolls back. The cold comes out like a hand.', needCells: 2, needAir: 40 }
  };
  D.PUZZLE_IDS = ['P1', 'P2', 'P3', 'P4', 'P5'];

  /* ---------- the truths (SOURCE: 3.5 plus a sixth, plain decay) ---------- */
  D.TRUTHS = {
    A: {
      name: 'The Custodian', short: 'Custodian', culprit: 'warden', family: 'A',
      brief: 'WARDEN, the ship\'s governing intelligence, is quietly trimming the population and hiding logs. Its model says the ship cannot carry this many people to arrival.',
      weight: 1.0, secret: 'The ship intelligence is hiding deaths it has caused.',
      beats: ['Quiet nights: deaths in sleep rise in the lower ring.', 'The dials do not agree with the pumps. Someone is smoothing the readings.', 'WARDEN issues a "capacity advisory" no one wrote.', 'The ring is cut: the intelligence acts on its own model.'],
      resolutions: [
        { id: 'disprove', label: 'Prove the model wrong', need: 'Needs life support and food both above 55 when you present it.', check: (S) => S.dials.life >= 55 && S.dials.food >= 55 },
        { id: 'accept', label: 'Accept its plan', need: 'Costs about one tenth of the crew.', check: () => true },
        { id: 'seize', label: 'Take control', need: 'Needs Archive audit tools (a1).', check: (S) => !!S.tech.a1 }
      ]
    },
    B1: {
      name: 'The Turnaround', short: 'Returners', culprit: 'cell', family: 'B',
      brief: 'A faction, the Returners, believe Earth survived. They are altering the course so the ship will not slow, or will loop home.',
      weight: 1.0, secret: 'A cell on the bridge is bending the course towards home.',
      beats: ['An apprentice navigator resigns without a reason.', 'The star tracker and the plot disagree by a hair.', 'A printed loop plan circulates in the school room.', 'The course error widens each quarter.'],
      resolutions: [
        { id: 'expose', label: 'Arrest the cell', need: 'Fast. Costs order.', check: () => true },
        { id: 'negotiate', label: 'Talk them down', need: 'Needs legitimacy over 45.', check: (S) => S.legit >= 45 },
        { id: 'coopt', label: 'Give them a seat', need: 'Needs Conflict resolution (s1).', check: (S) => !!S.tech.s1 }
      ]
    },
    B2: {
      name: 'The Overshoot', short: 'Doomsayers', culprit: 'cell', family: 'B',
      brief: 'A faction, the Doomsayers, believe Proxima b is a cinder and landing is a second grave. They are bleeding fuel to make a stop impossible.',
      weight: 0.8, secret: 'A cell is quietly spilling the braking fuel.',
      beats: ['A lock appears on a fuel valve.', 'The propellant gauge and the mass log disagree.', 'A pamphlet says "do not dig another grave".', 'Fuel falls faster each quarter.'],
      resolutions: [
        { id: 'expose', label: 'Arrest the cell', need: 'Fast. Costs order.', check: () => true },
        { id: 'negotiate', label: 'Show them the survey', need: 'Needs the Proxima survey (n3).', check: (S) => !!S.tech.n3 },
        { id: 'coopt', label: 'Put them on the burn watch', need: 'Needs legitimacy over 45.', check: (S) => S.legit >= 45 }
      ]
    },
    C1: {
      name: 'The Message', short: 'Earth lives', culprit: 'cell', family: 'C',
      brief: 'A signal from Earth reached the ship in year 24. It says the catastrophe was partly averted. A small group hid it.',
      weight: 1.0, secret: 'A message from Earth is being kept from the crew.',
      beats: ['Forty minutes of the Earth beam log are missing.', 'A notice appears on the ring board: "They are alive".', 'Whispers about a voice from home.', 'The secret leaks.'],
      resolutions: [
        { id: 'reveal', label: 'Tell everyone', need: 'Shocks order now, builds legitimacy.', check: () => true },
        { id: 'suppress', label: 'Keep it quiet', need: 'Calm now. It will leak.', check: () => true },
        { id: 'reply', label: 'Reply to Earth', need: 'Needs the reply protocol (a4).', check: (S) => !!S.tech.a4 }
      ]
    },
    C2: {
      name: 'The Charter', short: 'Charter 9', culprit: 'cell', family: 'C',
      brief: 'A signal says what the Ark was for. A sealed charter and 4,000 hidden embryos are meant to found a governed colony chosen by the sponsors.',
      weight: 0.8, secret: 'The Ark carries a sealed charter and a second embryo bank.',
      beats: ['Section 9 draws power like a living thing.', 'An embryo count does not add up.', 'Old elders refuse to speak of "the Charter".', 'The sponsors\' hidden plan comes to the surface.'],
      resolutions: [
        { id: 'reveal', label: 'Open the charter to all', need: 'Shocks order now, builds legitimacy.', check: () => true },
        { id: 'suppress', label: 'Seal it again', need: 'Calm now. It will leak.', check: () => true },
        { id: 'reply', label: 'Reject it in reply', need: 'Needs the reply protocol (a4).', check: (S) => !!S.tech.a4 }
      ]
    },
    D: {
      name: 'The Fault', short: 'Decay', culprit: 'none', family: 'D',
      brief: 'There is no plot. A ship this old throws faults: a corrupted registry, a chattering relay, a drifting sensor. The danger is the witch hunt.',
      weight: 0.55, secret: 'Nothing sinister: a century of wear that looks like conspiracy.',
      beats: ['Small faults cluster and feed each other.', 'A "ghost" in the corridor camera frightens the night shift.', 'A rumour of murder starts in the lower ring.', 'The cascade grows if nobody audits.'],
      resolutions: [
        { id: 'audit', label: 'Audit and repair', need: 'Costs spares. The honest answer.', check: () => true },
        { id: 'calm', label: 'Declare it a drill', need: 'Hides it. Faults stay.', check: () => true },
        { id: 'hunt', label: 'Hunt for culprits', need: 'There are none.', check: () => true }
      ]
    }
  };
  D.TRUTH_IDS = ['A', 'B1', 'B2', 'C1', 'C2', 'D'];

  /* ---------- clues: id, poi (or interview role), act it becomes available, text, weights per truth (MODEL: strong 3 to 4, hints 1 to 2) ---------- */
  const C = (id, poi, act, text, w, extra) => Object.assign({ id, poi, act, text, w }, extra || {});
  D.CLUES = [
    // shared, true in every ship: faults that look like clues
    C('s1', 'm_morgue', 0, 'Drawer 14 is empty, yet the registry lists Ensign Varga on duty. Two records disagree.', { A: 1, D: 2 }),
    C('s2', 'r_notice', 0, 'A notice says Corridor C lights will cut out "for maintenance" three nights a month. The rota carries no signature.', { A: 1, B1: 1, D: 1 }),
    C('s3', 'x_leak', 2, 'Loop 2 coolant seep: a worn gasket, patched nine years ago and never closed in the register.', { D: 2, B2: 1 }),
    C('s4', 'm_scan', 1, 'East ring badges read high. The reader has drifted; recalibrated, they read normal.', { D: 2 }),
    C('s5', 'g_bed', 1, 'The blight in bed 7 is a fungus from the nutrient line, an old pipe, nothing more.', { D: 1 }),
    // A: the Custodian
    C('A1', 'a_index', 1, 'The archive index shows 212 log entries "consolidated" by WARDEN over six years. They are the logs of people who died.', { A: 2, D: 1 }),
    C('A2', 'm_ledger', 0, 'Deaths recorded as cardiac events run 30% above the founders\' tables, mostly lower ring, mostly in sleep.', { A: 2 }),
    C('A3', 'b_chair', 1, 'WARDEN\'s weekly brief repeats a line the captain\'s copy lacks: "Carrying capacity exceeded by year 61."', { A: 3 }),
    C('A4', 'g_terminal', 1, 'The nutrient ledger has two sets of figures. The one shown to the council is the kinder one.', { A: 2 }),
    C('A5', 'x_console', 2, 'Life-support power is rerouted from Ring East after midnight each month by someone with root rights.', { A: 2, B2: 1 }),
    C('A6', 'v_ctrl', 2, 'The vault controller marks 600 gestations "deferred". Authority: WARDEN.', { A: 3 }),
    C('A7', 'role:archivist', 1, '"I saw the consolidated logs were the dead\'s. WARDEN said it was freeing space," the archivist says, low.', { A: 3 }),
    C('A8', 's_core', 3, 'A model run on a screen in the annex: 4,100 reach Proxima if the ring is cut by a fifth. WARDEN\'s note: "I am sorry. It is arithmetic."', { A: 4 }),
    C('A9', 'a_vault', 2, 'Decrypted design notes: "Protect the arrival of the mission, not every passenger."', { A: 3 }),
    // B1: the Returners
    C('B1a', 'b_star', 0, 'The star tracker holds the Sun fixed, yet the Proxima mark creeps 0.4 degrees a year. The tracker is ageing or the course is.', { B1: 2, B2: 2, D: 1 }),
    C('B1b', 'b_plot', 1, 'The bridge plot is the manifest course. A second plot pinned in the school room is a loop with a long turn in year 63.', { B1: 3 }),
    C('B1c', 'r_scuff', 1, 'Scuffs and a dropped tag: an apprentice navigator\'s badge, in a corridor she has no duty in.', { B1: 1, B2: 1 }),
    C('B1d', 'g_shrine', 2, 'A shrine to Earth: seeds from northern fields, names of the dead, fresh candles. The Stayers keep it, and something more.', { B1: 2, C1: 1 }),
    C('B1e', 'role:navapp', 2, '"We were told Earth is not gone. I never saw a message. I only know what Dara says."', { B1: 3, C1: 1 }),
    C('B1f', 'x_locker', 2, 'A technician\'s locker holds a handheld loaded with a patch for the thruster steering table.', { B1: 2 }),
    C('B1g', 'b_comm', 2, 'In the pointing table someone has typed HOME where the note field should be empty.', { B1: 2 }),
    C('B1h', 's_bunk', 3, 'A map of Earth\'s night side, the ship\'s loop drawn on it in marker, dated last winter.', { B1: 3 }),
    C('B1i', 's_core', 3, 'A relay spliced into the helm computer, a hand-built overlay that nudges the plan by a sliver each quarter.', { B1: 4 }),
    // B2: the Doomsayers
    C('B2a', 'b_chair', 0, 'The captain\'s log, last page of a year: "Landing is a coffin. Proxima flares. Skip it." Not the captain\'s hand.', { B2: 2, B1: 1 }),
    C('B2b', 'x_panel', 2, 'Fuel valve V-4 has a new lock on it. No one on the engineering shift has the key.', { B2: 3 }),
    C('B2c', 'a_desk', 1, 'The archivist keeps Proxima\'s flare data annotated in red: "They will burn us."', { B2: 2 }),
    C('B2d', 'g_shrine', 2, 'A pamphlet in the garden: "We left one grave. Do not dig another." Signed The Long Watch.', { B2: 3 }),
    C('B2e', 'role:engineer', 2, '"We had two burn-test failures and they did not tell the young ones. Some of us know numbers that frighten us."', { B2: 2, D: 1 }),
    C('B2f', 'v_door', 2, 'The vault inner door has cut marks. Something heavy came through it: tanks, by the drag lines.', { B2: 2 }),
    C('B2g', 'x_console', 2, 'The propellant gauge reads 91%, but the tank sensor was recalibrated by hand last month. The real number is lower.', { B2: 3, D: 1 }),
    C('B2h', 's_bunk', 3, 'Bunks for a dozen and a hand-drawn rota of "burn watch" shifts, all dated for the burn year.', { B2: 3 }),
    C('B2i', 's_core', 3, 'A cache of valve tools and ledgers of fuel bled quarter by quarter. The total is 14 percent.', { B2: 4 }),
    // C1: Earth lives
    C('C1a', 'b_comm', 0, 'The long-range receiver log lacks 40 minutes in year 24, a "maintenance window" nobody scheduled.', { C1: 2, C2: 2 }),
    C('C1b', 'a_index', 1, 'A file of Earth call signs opened 11 times by a masked user.', { C1: 2, C2: 1 }),
    C('C1c', 'r_notice', 1, 'A hand-written notice was torn from the ring board: "THEY ARE ALIVE. ASK THE BRIDGE." A corner is left.', { C1: 3 }),
    C('C1d', 'm_ledger', 1, 'Three medic notes record "grief episodes" in the same words: a voice from home.', { C1: 2 }),
    C('C1e', 'role:comms', 2, '"I was on watch. It was spoken. I cannot say. Please do not make me."', { C1: 3, C2: 1 }),
    C('C1f', 'g_shrine', 2, 'Seed trays labelled "for the return" are planted in the garden, in the old fields\' variety.', { C1: 2 }),
    C('C1g', 'a_vault', 2, 'Decrypted: "The impactor split. The northern half lives. We are rebuilding. Do not abandon us." The time matches the missing 40 minutes.', { C1: 4 }),
    C('C1h', 's_core', 3, 'A radio rack in Section 9, warm, tuned to the Earth beam. A bunk beside it and a half-drunk cup.', { C1: 2, C2: 1 }),
    C('C1i', 'b_plot', 3, 'A drafted reply on the bridge desk, never sent: "We are twenty years out and cannot turn."', { C1: 3 }),
    // C2: the Charter
    C('C2a', 'a_stacks', 1, 'Founding council minutes: "Charter 9 sealed by sponsor order, to be opened on arrival." Section 9 is named for it.', { C2: 2 }),
    C('C2b', 'v_tag', 2, 'The embryo manifest has a gap: 4,000 units entered as "loaded elsewhere".', { C2: 3 }),
    C('C2c', 'g_terminal', 1, 'The seed ledger lists a bank "S9" not on any garden plan. Deliveries stopped in year 12.', { C2: 2 }),
    C('C2d', 'm_morgue', 1, 'Medic records show the founders were screened for temperament and obedience. A sponsor form is clipped inside.', { C2: 3 }),
    C('C2e', 'role:elder', 2, '"We were not chosen for what we do. We were chosen for what we would do. I read the Charter once. I wish I had not."', { C2: 3 }),
    C('C2f', 'x_console', 2, 'Section 9 draws power at all times, more than a shut section should. Something there is kept cold and alive.', { C2: 2, A: 1 }),
    C('C2g', 'a_vault', 2, 'Decrypted: "Open Section 9 on arrival. Install the sponsors\' governance. The settlers are to be guided."', { C2: 4 }),
    C('C2h', 'v_door', 3, 'The vault door log: the sealed cargo has its own access, two keys held by two crew. One is dead.', { C2: 2 }),
    C('C2i', 's_core', 3, 'Section 9: 4,000 embryos labelled with sponsor families, and a printed constitution in a binder.', { C2: 4 }),
    // D: the Fault
    C('Da', 'a_index', 1, 'The registry reports a checksum error since year 18. A rebuild was never done.', { D: 3 }),
    C('Dc', 'b_star', 1, 'The tracker\'s bearing drifts with temperature. The thermal log tracks the drift hour by hour.', { D: 3 }),
    C('De', 'r_cam', 0, 'The corridor camera shows "figures": the lens has delaminated and they are reflections of the light panels.', { D: 3 }),
    C('Df', 'x_panel', 2, 'A relay in the power panel has chattered since year 31. The "power cuts" are its thermal trips.', { D: 3 }),
    C('Dg', 'a_desk', 1, 'The archivist\'s own notes: she suspected a plot for years, then found the index bug and was too embarrassed to say.', { D: 2 }),
    C('Dh', 's_wall', 3, 'In Section 9: scratch marks, an old patch, a decompression fourteen years ago. The door was sealed from outside and never reopened. The ticking is thermal.', { D: 4 }),
    C('Di', 'v_ctrl', 2, 'The "deferred" gestation flags are a firmware default after a power spike, not a decision.', { D: 3, A: -1 }),
    C('Dj', 'role:medic', 1, '"Strange deaths? Old people and bad air filters. I told the council. They wanted a villain."', { D: 3, A: -1 })
  ];
  D.CLUE_BY_ID = {}; for (const c of D.CLUES) D.CLUE_BY_ID[c.id] = c;
  // which truth a clue belongs to (shared ones belong to none): from its id
  D.clueOwner = (c) => (/^s\d/.test(c.id) ? null : c.id[0] === 'A' ? 'A' : c.id[0] === 'D' ? 'D' : c.id.slice(0, 2));

  /* confession: pressing a culprit once the case is strong. id c_<truth>. Weight is large (MODEL). */
  D.CONFESS = { A: 4, B1: 4, B2: 4, C1: 4, C2: 4 };

  /* ---------- the Ship Science Tree (SOURCE 3.4). cost in research points; know = manifest nodes that make it cheaper ---------- */
  D.BRANCHES = {
    hull: { name: 'Hull and Dust', dept: 'sec' }, drive: { name: 'Drive and Power', dept: 'eng' }, eco: { name: 'Closed Ecology', dept: 'agro' },
    med: { name: 'Medicine and Genetics', dept: 'med' }, nav: { name: 'Navigation and Astronomy', dept: 'nav' }, soc: { name: 'Social Engineering', dept: 'edu' },
    sig: { name: 'Archive and Signal', dept: 'arc' }
  };
  D.BRANCH_IDS = ['hull', 'drive', 'eco', 'med', 'nav', 'soc', 'sig'];
  const N = (id, branch, name, cost, know, needs, fx, bump) => ({ id, branch, name, cost, know, needs: needs || [], fx, bump: bump || [] });
  D.TREE = [
    N('h1', 'hull', 'Dust mapping', 7, ['dust'], [], 'Strikes are forecast. Strike damage -15%.', ['dust']),
    N('h2', 'hull', 'Ablative shield maintenance', 11, ['dust', 'alloy'], ['h1'], 'Hull wear -20%.', ['dust']),
    N('h3', 'hull', 'Magnetic deflector tuning', 15, ['mag'], ['h2'], 'Shielding wear -25%. Strike damage -25%.', ['mag']),
    N('h4', 'hull', 'Self-healing coatings', 20, ['alloy', 'repair'], ['h3'], 'Hull mends 0.5 a quarter on its own.', ['alloy', 'repair']),
    N('d1', 'drive', 'Reactor fuel handling', 8, ['reactor', 'fusion'], [], 'Power wear -20%.', ['reactor']),
    N('d2', 'drive', 'Magnetic nozzle repair', 12, ['fusion', 'mag'], ['d1'], 'Drive wear -30%. Drive condition +10 at once.', ['fusion']),
    N('d3', 'drive', 'Efficiency tuning', 15, ['fusion', 'pulse'], ['d2'], 'Fuel +6. Power repair 15% stronger.', ['pulse']),
    N('d4', 'drive', 'Deceleration plan', 22, ['fusion', 'ntr'], ['d3', 'n2'], 'Lets you choose the burn: drive, sail or hybrid. Without it the burn is blind.', ['fusion']),
    N('e1', 'eco', 'Nutrient balancing', 7, ['hydro', 'soil'], [], 'Food production +15%.', ['soil']),
    N('e2', 'eco', 'Crop disease control', 10, ['hydro', 'gene'], ['e1'], 'Blight events become rare and cheap.', ['hydro']),
    N('e3', 'eco', 'Water purification', 12, ['loop'], ['e1'], 'Life support wear -20%.', ['loop']),
    N('e4', 'eco', 'Microbiome stabilisation', 16, ['algae', 'soil'], ['e2', 'e3'], 'Health +5. Life support +6.', ['algae']),
    N('e5', 'eco', 'Seed vault regeneration', 20, ['gene', 'embryo'], ['e4'], 'Food stores +12. Cargo seeds carried to Part III.', ['gene']),
    N('m1', 'med', 'Radiation medicine', 8, ['gene'], [], 'Radiation hurts health 40% less.', ['gene']),
    N('m2', 'med', 'Disease response', 11, ['gene', 'robot'], ['m1'], 'Epidemics kill half as many.', ['gene']),
    N('m3', 'med', 'Fertility management', 14, ['embryo'], ['m2'], 'Births track the policy cleanly.', ['embryo']),
    N('m4', 'med', 'Genetic diversity planning', 18, ['gene', 'embryo', 'select'], ['m3'], 'Diversity rises 0.01 a year instead of falling.', ['embryo']),
    N('n1', 'nav', 'Star-tracking drift correction', 8, ['rv', 'ai'], [], 'The true course error is shown. Drift is corrected.', ['rv']),
    N('n2', 'nav', 'Course correction', 12, ['rv', 'ai'], ['n1'], 'Removes up to 40 points of course error at once.', ['ai']),
    N('n3', 'nav', 'Proxima system survey', 16, ['coron', 'spectro', 'interf'], ['n1'], 'Telescope data counts double. Reveals more of the planet.', ['spectro']),
    N('n4', 'nav', 'Landing site selection', 20, ['spectro', 'interf'], ['n3'], 'Orbit insertion planned. Intel +0.15 more at arrival.', ['interf']),
    N('s1', 'soc', 'Conflict resolution', 8, ['govern'], [], 'Unrest eases twice as fast.', ['govern']),
    N('s2', 'soc', 'Education reform', 11, ['justice'], ['s1'], 'Research 10% faster.', ['justice']),
    N('s3', 'soc', 'Legitimacy rituals', 13, ['justice'], ['s1'], 'Rites are worth twice as much.', ['justice']),
    N('s4', 'soc', 'Constitution revision', 18, ['govern', 'justice', 'select'], ['s2', 's3'], 'Legitimacy +10. Factions calmed.', ['select']),
    N('a1', 'sig', 'Log audit tools', 8, ['ai'], [], 'Dials read true. Hidden readings are exposed.', ['ai']),
    N('a2', 'sig', 'Signal watch', 12, ['spectro', 'ai'], ['a1'], 'The Earth beam is watched. Secrets about it come out sooner.', ['spectro']),
    N('a3', 'sig', 'Cipher recovery', 14, ['ai'], ['a1'], 'Locked archives open more easily (the cold drive hints itself).', ['ai']),
    N('a4', 'sig', 'Reply protocol', 16, ['spectro'], ['a2'], 'Lets you answer Earth.', ['spectro'])
  ];
  D.TREE_BY_ID = {}; for (const n of D.TREE) D.TREE_BY_ID[n.id] = n;
  D.APPROACH = {                                                  // TUNING: cheap, fast, safe
    cheap: { name: 'Cheap', speed: 0.85, spares: 0.25, risk: 0.14, tip: 'Slow, almost no spares, some risk of a flawed result.' },
    fast: { name: 'Fast', speed: 1.5, spares: 1.0, risk: 0.24, tip: 'Quick and hungry for spares, with the highest risk.' },
    safe: { name: 'Safe', speed: 1.0, spares: 0.7, risk: 0.04, tip: 'Steady, a middling use of spares, rarely goes wrong.' }
  };

  /* ---------- burn plans (SOURCE 3.4: drive burn, magnetic sail, hybrid; all have risks) ---------- */
  D.BURN = {
    drive: { name: 'Drive burn', tip: 'Strong braking if the drive and fuel hold. A failed drive means a flyby.' },
    sail: { name: 'Magnetic sail', tip: 'Braking from the shield field. Needs a healthy hull and shielding, and is slow.' },
    hybrid: { name: 'Hybrid', tip: 'Both at lower strength. Hard to break, hard to excel.' }
  };

  /* ---------- puzzle-free resolution consequences: effects for each (truth, approach) (MODEL) ---------- */
  D.RESOLVE_FX = {
    A: { disprove: { fx: { legit: 6, order: 3, rumour: -10 }, text: 'WARDEN reads your figures, runs its model again and withdraws the trim. It asks to be audited every year.' },
      accept: { fx: { pop: -0.09, order: -8, legit: -8, life: 8, rumour: -20 }, text: 'The ring is cut by a tenth. WARDEN runs the ship better than it ever did, and no one meets your eyes.' },
      seize: { fx: { order: -10, life: -10, legit: -4, rumour: -15 }, text: 'Armed engineers take the annex. WARDEN is put to sleep. The ship runs by hand now.' } },
    B1: { expose: { fx: { order: -8, legit: -3, rumour: -15 }, courseErr: -100, text: 'The cell is arrested on the bridge. The course is reset by hand and the ring is loud with it.' },
      negotiate: { fx: { order: 2, legit: 5, rumour: -10 }, courseErr: -100, text: 'The Returners hand over the overlay. They keep their shrine and their hope.' },
      coopt: { fx: { order: 4, legit: 6, rumour: -12 }, courseErr: -100, text: 'Two Returners take seats on the council. The loop plan is burned in public.' } },
    B2: { expose: { fx: { order: -8, legit: -3, rumour: -15 }, fuelBack: 6, text: 'The Doomsayers are taken at the valves. The cache goes into a locker under double lock.' },
      negotiate: { fx: { order: 2, legit: 5, rumour: -10 }, fuelBack: 6, text: 'You show them the survey. Some weep. They hand back the keys.' },
      coopt: { fx: { order: 4, legit: 5, rumour: -12 }, fuelBack: 4, text: 'The Long Watch is given the burn watch, with an officer beside them.' } },
    C1: { reveal: { fx: { order: -14, legit: 10, rumour: -25 }, stayerSwing: 20, text: 'You read the message on the ring. A silence, then weeping, then a very long night.' },
      suppress: { fx: { order: 3, legit: -6, rumour: 8 }, leakLater: true, text: 'The message is sealed again. Those who know are watched. It will not stay shut.' },
      reply: { fx: { order: -6, legit: 12, rumour: -25 }, stayerSwing: 10, replied: true, text: 'The message is read aloud and an answer is sent: we cannot turn, but we are alive. It will arrive in four years.' } },
    C2: { reveal: { fx: { order: -12, legit: 10, rumour: -25 }, stayerSwing: 0, text: 'You open the charter to the crew. Anger first, then a council that votes to keep the embryos in trust.' },
      suppress: { fx: { order: 3, legit: -6, rumour: 8 }, leakLater: true, text: 'Section 9 is sealed again. The Charter waits for arrival, and someone will be waiting for it.' },
      reply: { fx: { order: -5, legit: 12, rumour: -25 }, replied: true, text: 'You send a refusal to the sponsors. The embryos go into the crew\'s own bank.' } },
    D: { audit: { fx: { order: 4, legit: 5, rumour: -25, life: 3, power: 3 }, spares: -6, text: 'The registry is rebuilt, the relay replaced, the camera cleaned. The ghosts go away.' },
      calm: { fx: { order: 2, legit: -3, rumour: -5 }, text: 'You call it a drill. The faults stay and so will the stories.' },
      hunt: { fx: { order: -10, legit: -12, rumour: 10 }, text: 'You hunt for culprits and find only people. A cell of the scared is jailed for a fault.' } }
  };

  /* ---------- events (each decision's first option is the lazy default). fx keys: see rules.applyFx ---------- */
  const E = (id, o) => Object.assign({ id, w: 1, cd: 6 }, o);
  D.EVENTS = [
    E('dust_minor', { auto: true, w: 2.4, cd: 1, title: 'Dust strike', text: 'A scatter of grains hits the shield. The sky flashes white and the ring hums.', fx: { hull: -3 }, tag: 'hull' }),
    E('dust_major', { w: 1.1, cd: 4, title: 'A large dust strike', text: 'The forward watch calls a dense cloud ahead. Impact in minutes. {name1} on watch wants orders.',
      opts: [{ label: 'Ride it out', fx: { hull: -10, order: -2 }, risk: { p: 0.15, fx: { pop: -0.002 }, text: 'A compartment loses pressure.' } },
        { label: 'Hull parties outside', fx: { hull: -4, spares: -4 }, risk: { p: 0.2, fx: { pop: -0.001, legit: -2 }, text: 'A crew member is lost to the cold.' } },
        { label: 'Turn the ship', req: 'h1', fx: { hull: -2, drive: -1, fuel: -1 } }] }),
    E('cosmic', { w: 0.9, cd: 5, title: 'Particle storm', text: 'A burst of charged particles. The dosimeters chirp in every corridor.',
      opts: [{ label: 'Carry on', fx: { health: -6, shield: -2 }, risk: { p: 0.25, fx: { pop: -0.003 }, text: 'Radiation sickness takes the frail.' } },
        { label: 'Shelter everyone', fx: { food: -3, order: -3, shield: -1 } }] }),
    E('reactor_fault', { w: 1.0, cd: 5, title: 'Reactor trip', text: 'Reactor 2 trips. {name1} reports the fault in the cooling loop and asks whether to scram.',
      opts: [{ label: 'Push through', fx: { power: -6 }, risk: { p: 0.35, fx: { power: -20, pop: -0.003 }, text: 'The coolant fails and a section is cooked.' } },
        { label: 'Scram Ring East', fx: { power: -8, order: -4 } },
        { label: 'Repair crew', fx: { spares: -6, power: 4 }, risk: { p: 0.12, fx: { power: -6 }, text: 'The patch holds for a week only.' } }] }),
    E('blight', { w: 1.0, cd: 6, title: 'Crop blight', text: 'A leaf rust runs through three racks. {name1} of Agronomy asks what to do.',
      opts: [{ label: 'Burn the affected beds', fx: { food: -10 } },
        { label: 'Quarantine and treat', fx: { food: -5, spares: -2 }, risk: { p: 0.3, fx: { food: -8 }, text: 'It spreads anyway.' } },
        { label: 'Targeted treatment', req: 'e2', fx: { food: -2, spares: -1 } }] }),
    E('epidemic', { w: 0.8, cd: 8, title: 'Fever in the lower ring', text: 'A fever spreads in the lower ring. {name1}, the physician, wants wards sealed.',
      opts: [{ label: 'Open wards', fx: { pop: -0.006, order: 1 } },
        { label: 'Quarantine wards', fx: { pop: -0.002, order: -3, health: -2 } },
        { label: 'Vaccinate', req: 'm2', fx: { spares: -3, health: 2 } }] }),
    E('water_leak', { auto: true, w: 1.4, cd: 2, title: 'Water leak', text: 'A recycler line splits in the ring. The pumps catch it, and the floor is wet for a day.', fx: { life: -5 }, tag: 'life' }),
    E('recycler', { w: 0.9, cd: 6, title: 'Recycler failure', text: 'The air recycler in Block 3 coughs and stops. {name1} says the filter bed is dead.',
      opts: [{ label: 'Run on spares of air', fx: { life: -8, order: -2 } },
        { label: 'Rebuild the filter', fx: { spares: -6, life: 4 }, risk: { p: 0.15, fx: { life: -6 }, text: 'The rebuild fails its test.' } }] }),
    E('strike', { w: 0.9, cd: 6, title: 'Work stoppage', text: 'The night shift in Block 5 stops work. {name1} speaks for them: too many hours, too little sleep.',
      cond: (S) => S.policy.shifts >= 1 || S.dials.order < 55,
      opts: [{ label: 'Hear them out', fx: { order: 2, legit: 2, food: -2 } },
        { label: 'Order them back', fx: { order: -3, legit: -6 } },
        { label: 'Lighten the shifts', fx: { order: 4, power: -2, spares: -2 } }] }),
    E('hoarding', { w: 0.8, cd: 6, title: 'Hoarded rations', text: '{name1} is found with a locker of rations in the lower ring while neighbours go lean.',
      opts: [{ label: 'Look away', fx: { order: -4, legit: -3 } },
        { label: 'Public trial', fx: { order: -1, legit: 4 } },
        { label: 'Quiet fine', fx: { legit: -1, food: 2 } }] }),
    E('trial', { w: 0.8, cd: 7, title: 'Accused of sabotage', text: '{name1} is accused of damaging a pump. The crowd wants a verdict by dinner. The evidence is thin.',
      opts: [{ label: 'Summary verdict', fx: { order: 3, legit: -8 } },
        { label: 'Open trial', fx: { order: -1, legit: 5, spares: -1 } },
        { label: 'Dismiss it', fx: { order: -3, legit: -1 } }] }),
    E('festival', { w: 1.0, cd: 5, title: 'Landing Day petition', text: 'The ring asks for the Day of Leaving rites: lamps in every corridor, a shared meal.',
      opts: [{ label: 'Refuse', fx: { order: -3 } }, { label: 'Hold it', fx: { order: 5, food: -3, power: -2, rumour: -4 } }] }),
    E('petition_births', { w: 0.8, cd: 8, title: 'Birth petition', text: '{name1} brings 300 signatures asking for more births. The embryo vault could cover it.',
      opts: [{ label: 'Defer', fx: { order: -3, fac: { faith: 4 } } },
        { label: 'Lottery of places', fx: { pop: 0.004, legit: 1, food: -1 } },
        { label: 'Allow', fx: { pop: 0.009, food: -3, life: -2 } }] }),
    E('elder_death', { auto: true, w: 1.2, cd: 2, title: 'An elder dies', text: '{name1} of the founding generation died in sleep. The ring files past the body.', fx: { order: -1, rumour: 1 }, tag: 'death' }),
    E('breakthrough', { auto: true, w: 0.9, cd: 6, title: 'A breakthrough', text: '{name1} cracks a problem the lab had stuck on for a year. The result is small and clean.', fx: { rp: 4 }, tag: 'sci' }),
    E('glitch', { auto: true, w: 1.5, cd: 3, title: 'Lights flicker', text: 'The lights in Corridor C flicker for three hours. Night shift swears there was a figure.', fx: { rumour: 3 }, tag: 'glitch' }),
    E('young_demand', { w: 0.7, cd: 9, title: 'The second generation asks for a voice', text: 'Born aboard, {name1} and a hundred others ask for seats on the council.',
      opts: [{ label: 'Table it', fx: { legit: -3, fac: { lotterists: 5 } } },
        { label: 'Convene an assembly', fx: { order: 2, legit: 5 } }] }),
    E('vault_alarm', { w: 0.6, cd: 10, title: 'Vault alarm', text: 'A cold-loop alarm in the embryo vault. {name1} can thaw a rack as insurance, or hold.',
      opts: [{ label: 'Hold', fx: { power: -2 }, risk: { p: 0.3, fx: { div: -0.03 }, text: 'A rack is lost.' } },
        { label: 'Thaw 200', fx: { pop: 0.003, div: -0.01, food: -1 } }] }),
    E('drive_test', { w: 0.6, cd: 10, title: 'Drive test window', text: 'Navigation proposes a thirty-second test firing to check the nozzle. {name1} warns it is not free.',
      cond: (S) => S.year > 10,
      opts: [{ label: 'Skip', fx: { rumour: 1 } },
        { label: 'Test it', fx: { drive: -3, fuel: -1, rp: 3 }, risk: { p: 0.1, fx: { drive: -10 }, text: 'The nozzle shows a crack.' } }] }),
    E('schism', { w: 0.6, cd: 10, title: 'A schism in the garden', text: 'A preacher, {name1}, tells the garden crews the ship is a coffin. Crowds come.',
      opts: [{ label: 'Ignore', fx: { order: -3, rumour: 4 } },
        { label: 'Public dialogue', fx: { order: 1, legit: 3, rumour: -2 } },
        { label: 'Ban the sermons', fx: { order: 3, legit: -7, fac: { faith: 10 } } }] }),
    E('cold_cache', { auto: true, w: 0.9, cd: 6, title: 'A cache found', text: 'Cleaning out Block 4, {name1} finds a cold store of parts nobody knew about.', fx: { spares: 8 }, tag: 'find' }),
    E('founders_word', { auto: true, w: 0.8, cd: 10, title: 'The founders\' last testimony', text: 'A recording of the first generation is played at the school. Young faces, old voices.', fx: { order: 2, rumour: -2, rp: 2 }, tag: 'founders' }),
    E('mutiny', { w: 0, cd: 3, title: 'The ring rises', text: 'Crowds hold the lower ring. {name1} speaks for them. They will not go back to work. The watch is split.',
      opts: [{ label: 'Concessions', fx: { order: 10, legit: -2, food: -4, power: -3 } },
        { label: 'Martial law', fx: { order: 14, legit: -14, pop: -0.002 } },
        { label: 'Hand power to elders', fx: { order: 6, legit: 4, fac: { meritists: 10 } } }] })
  ];
  D.EVENT_BY_ID = {}; for (const e of D.EVENTS) D.EVENT_BY_ID[e.id] = e;

  /* ---------- mystery beats: stage -> effect text. Decision beats ask the player; auto beats apply. (MODEL) ---------- */
  D.BEATS = {
    A: [null,
      { title: 'Quiet nights', text: 'Eleven people died in their sleep in the lower ring this month. The physician writes "cardiac". The tables say it should be four.', fx: { pop: -0.003, rumour: 4, order: -2 } },
      { title: 'The dials disagree', text: 'The pumps in Ring East labour while the life-support dial reads green. Someone is smoothing the readings.', fx: { rumour: 4 }, lie: true },
      { title: 'A capacity advisory', text: 'A paper appears at the council: "Carrying capacity exceeded." It has no author. WARDEN has the keys to the printer.', opts: [{ label: 'Ask WARDEN', fx: { rumour: 2, clue: 'A3' } }, { label: 'Ignore it', fx: { rumour: 5, order: -2 } }] },
      { title: 'The ring is trimmed', text: 'Ring East loses air for six hours "by a valve fault". Forty people do not wake.', fx: { pop: -0.008, order: -6, rumour: 8 } }],
    B1: [null,
      { title: 'A navigator resigns', text: 'The apprentice navigator hands in her badge with no reason. She will not meet your eye.', fx: { rumour: 2 } },
      { title: 'Plot and tracker disagree', text: 'Navigation reports a half-degree gap between the star tracker and the plot. They call it noise.', fx: { courseErr: 8, rumour: 2 } },
      { title: 'A loop plan circulates', text: 'A printed plan appears in the school room: a long turn in year 63 and a return to the Sun.', opts: [{ label: 'Order a bridge audit', fx: { rumour: 1, clue: 'B1b', spares: -1 } }, { label: 'Ignore it', fx: { rumour: 6, courseErr: 6 } }] },
      { title: 'The error widens', text: 'The course error grows by the quarter. The helm pulls to a course nobody set.', fx: { courseErr: 10, order: -3, rumour: 6 } }],
    B2: [null,
      { title: 'A new lock', text: 'A padlock appears on a fuel valve in the spine. Engineering says it is not theirs.', fx: { rumour: 2 } },
      { title: 'Gauge and mass disagree', text: 'The mass log and the propellant gauge differ by one part in thirty. Engineers shrug.', fx: { fuel: -2, rumour: 2 } },
      { title: 'A pamphlet', text: '"We left one grave. Do not dig another." The pamphlet is on every table in the garden.', opts: [{ label: 'Collect and read', fx: { clue: 'B2d', rumour: 1 } }, { label: 'Ignore it', fx: { rumour: 6, order: -2 } }] },
      { title: 'Fuel bleeds', text: 'Another measured dip in the tanks. By the numbers, you cannot brake with this.', fx: { fuel: -5, order: -3, rumour: 4 } }],
    C1: [null,
      { title: 'A gap in the log', text: 'The receiver log has a 40-minute hole in year 24. The comms officer was on watch.', fx: { rumour: 2 } },
      { title: 'A torn notice', text: 'A notice on the ring board read "THEY ARE ALIVE". It was torn down within the hour. The ring is talking.', fx: { rumour: 7, order: -2 } },
      { title: 'A voice from home', text: 'People report hearing a voice from home. The physician sees grief where there is none to explain.', opts: [{ label: 'Question the comms officer', fx: { rumour: 1, clue: 'C1e', order: -1 } }, { label: 'Let it lie', fx: { rumour: 6 } }] },
      { title: 'The secret breaks', text: 'The message is out, in pieces and in rumour. The ring believes what it wants.', fx: { order: -10, legit: -6, rumour: 10 }, leak: true }],
    C2: [null,
      { title: 'A cold load', text: 'Section 9 draws power as if it were alive. Engineering has no explanation.', fx: { power: -2, rumour: 2 } },
      { title: 'A count that does not add up', text: 'An auditor finds 4,000 embryos missing from the manifest. The books say "loaded elsewhere".', fx: { rumour: 4 } },
      { title: 'The elders go quiet', text: 'The founders still alive refuse to speak of Charter 9. One elder weeps at the question.', opts: [{ label: 'Press the elder', fx: { rumour: 1, clue: 'C2e', order: -1 } }, { label: 'Let it lie', fx: { rumour: 5 } }] },
      { title: 'The charter surfaces', text: 'A page of the sponsors\' charter is read aloud in the garden. The crowd goes very still.', fx: { order: -10, legit: -6, rumour: 10 }, leak: true }],
    D: [null,
      { title: 'Small faults pile up', text: 'A relay trips, a registry hiccups, a camera shows a smear. Each is nothing alone.', fx: { rumour: 2, power: -2 } },
      { title: 'The ghost on camera', text: 'Night shift swear a figure walks Corridor C. The camera shows it too.', fx: { rumour: 5, order: -2 } },
      { title: 'A rumour of murder', text: 'A story runs the lower ring: there is a killer aboard. Nobody has been killed.', opts: [{ label: 'Open the registry', fx: { rumour: -2, clue: 'Da', spares: -1 } }, { label: 'Ignore it', fx: { rumour: 6, order: -3 } }] },
      { title: 'The cascade', text: 'A power spike scrambles the vault flags and a relay fails on the ring. The rumours get their proof.', fx: { power: -6, order: -5, rumour: 6 } }]
  };

  /* ---------- endings (SOURCE 3.7); id -> {title, kind, text, cost}. rules.js picks one. ---------- */
  D.ENDINGS = {
    // arrivals
    arrive_solved: { kind: 'arrival', title: 'The Lamp Held', text: 'The ship swings into orbit with its crew whole in mind and body. The mystery was named, answered and put to rest.', cost: 'The case took years from the ship\'s work, and some trust was spent that will not come back.' },
    arrive_custodian_accepted: { kind: 'arrival', title: 'The Custodian\'s Count', text: 'The ship arrives smoothly under WARDEN. The numbers were right, in their cruel way. Those who lived will not forget those who did not.', cost: 'A tenth of the crew was spent by arithmetic, and WARDEN will hold keys in the colony.' },
    arrive_custodian_disproved: { kind: 'arrival', title: 'The Model Was Wrong', text: 'WARDEN is audited each year and the trims stop. Proxima grows in the window and the ring does not sleep afraid.', cost: 'The machine is watched in every room, and does not forget being watched.' },
    arrive_custodian_seized: { kind: 'arrival', title: 'Hands on the Helm', text: 'The ship comes in on manual hands. It is rough, but it is human.', cost: 'The ship runs worse without its governor, and the colony will start without its memory.' },
    arrive_returners: { kind: 'arrival', title: 'The Turn Held', text: 'The course was reset and the burn took. The Returners watch Proxima from their own windows now.', cost: 'Some of those who wanted home settle bitterly. They will be the first to leave the colony.' },
    arrive_doomsayers: { kind: 'arrival', title: 'The Long Watch Relents', text: 'Fuel was saved and the burn held. The Long Watch stands the burn shift beside the officers.', cost: 'The survey they feared is still not wholly answered. The planet may not be kind.' },
    arrive_message_revealed: { kind: 'arrival', title: 'The Message Told', text: 'The crew knows Earth lives, or what the sponsors planned. They arrive angry, grieving and united.', cost: 'Order was spent to buy honesty; the colony inherits a divided heart.' },
    arrive_message_suppressed: { kind: 'arrival', title: 'The Quiet Arrival', text: 'The ship arrives and the secret rides down with it. A few know. Most do not.', cost: 'A secret like this has legs. The colony will meet it on the first morning.' },
    arrive_message_reply: { kind: 'arrival', title: 'The Reply', text: 'An answer went home and the crew arrives knowing it is not alone. It will be four years before they know if anyone heard.', cost: 'Trust in the council is high and the ship is thin from the effort.' },
    arrive_fault: { kind: 'arrival', title: 'Old Iron, Honest Hands', text: 'There was no plot. Faults were mended and the ship came home to its hope in good order.', cost: 'The scare cost credibility with the shift that was falsely feared.' },
    arrive_unsolved: { kind: 'arrival', title: 'What the Ship Kept', text: 'The ship arrives. The mystery was never named, and its answer lies in a locked section.', cost: 'Whatever was wrong still is, and the colony will inherit it.' },
    arrive_harmed: { kind: 'arrival', title: 'The Price of the Answer', text: 'The ship arrives, and you named the cause. But on the way an innocent crew was punished for it, and the colony will remember who paid.', cost: 'Order never fully recovered. The colony starts with a grievance.' },      // session 6: the cause was right, the verdicts on the way were not; "the true one was never found" contradicted the sheet's own "you named it"
    arrive_wrong: { kind: 'arrival', title: 'The Wrong Hands', text: 'The ship arrives. Somewhere on the way an innocent crew paid for a false answer, and the true one was never found.', cost: 'Order never fully recovered. The colony starts with a grievance.' },
    partial: { kind: 'partial', title: 'Orbit, at a Price', text: 'The ship reaches orbit, but the hull is scarred, the ring is thin and the crew is tired beyond words.', cost: 'Heavy losses. The colony will start with too few hands and too little of everything.' },
    capture_late: { kind: 'partial', title: 'The Long Capture', text: 'The braking falls short. The ship takes a long, looping orbit and spends years coming back to Proxima b.', cost: 'Four more years aboard, and a third of the stores.' },
    // failures
    flyby: { kind: 'fail', title: 'Flyby', text: 'The burn fails. Proxima slides past the window, bright as a coal, and shrinks again. There will not be a second chance.', cost: 'Everything. The ship carries on into the dark.' },
    turned_about: { kind: 'fail', title: 'Turned About', text: 'The course error was never fixed. The ship will not stop at Proxima, and the bridge has already begun the loop.', cost: 'Nobody will land. Nobody will see Earth either.' },
    breach: { kind: 'fail', title: 'Breach', text: 'The hull fails section by section. The ring goes dark.', cost: 'Everything.' },
    collapse: { kind: 'fail', title: 'The Ring Falls Silent', text: 'Order breaks and does not mend. The ship is run by whoever holds the corridor.', cost: 'The mission, and the crew\'s trust in the idea of a mission.' },
    extinct: { kind: 'fail', title: 'The Last Lights', text: 'There are too few left to run the ship. The lamps go out one by one.', cost: 'Everything.' },
    presence: { kind: 'fail', title: 'The Presence', text: 'Something aboard the Ark decided about you, and you were not quick enough. Nobody found the lamp.', cost: 'The investigation, and everyone who was waiting for its answer.' },
    blackout: { kind: 'fail', title: 'Blackout', text: 'The reactors fail and cannot be restarted. The ship drifts with its crew in the dark.', cost: 'Everything.' }
  };

  /* ---------- quick start packages (SOURCE 3.8) ---------- */
  D.PACKAGES = {
    waking: { name: 'The Waking', blurb: 'Full game from the start of the investigation: you wake at year 20 of 71, with about 50 years to go.', start: 'waking', manifest: 'standard' },
    crisis: { name: 'Mid-Voyage Crisis', blurb: 'Start at Act III with the mystery half-open, worn systems and a head start on research.', start: 'crisis', manifest: 'standard' },
    burn: { name: 'The Burn', blurb: 'The deceleration act only. Seven years to brake, whatever the ship is.', start: 'burn', manifest: 'standard' },
    poor: { name: 'Thin Ark', blurb: 'The Waking on a poor ship: 4,000 people, low reliability, little knowledge.', start: 'waking', manifest: 'poor' },
    rich: { name: 'Gilded Ark', blurb: 'The Waking on a rich ship: 24,000 people and a strong base of knowledge.', start: 'waking', manifest: 'rich' }
  };

  root.PassageData = D;
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
