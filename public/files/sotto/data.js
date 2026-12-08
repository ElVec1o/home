/* Sotto, year 1: values and text for the prototype.
 * Comment tags:  PRM-xxx-nnn / DRV-nnn  = taken from the project (03_world), cited by ID
 *                MODEL                  = output of 02_theory/calc/timemodel.py (illustrative, unreviewed)
 *                TUNING                 = game tuning, NOT canon; creates no world fact
 * Every run of this game is a non-canon branch (COHERENCE R7). */
(function (root) {
  'use strict';

  const V = {
    days: 365,                     // first slice: T0 to T0 + 1 year
    people: 46,                    // PRM-POP-001
    built: 30,                     // PRM-POP-002: people the refuge was built to house
    airRating: 40,                 // PRM-POP-003
    groups: { vetted: 22, staff: 16, unrecorded: 8 },   // PRM-POP-008

    // scenario draws [low, most likely, high]
    restartRange: [2, 5, 9],       // PRM-SCN-001 (DRV-001)
    sinkRange: [2, 14, 60],        // PRM-SCN-002 (DRV-033)
    batteryRange: [7, 14, 21],     // PRM-SCN-003
    plantRange: [20, 60, 240],     // PRM-SCN-004; only the lower end binds here: a later repair is a branch
    seriesPicks: { restartDay: 5, batteryDays: 14 },    // PRM-SCN-006

    cisternL: 90000,               // PRM-WAT-002
    demandL: [655, 735],           // DRV-002, L a day with the plant down
    refillL: 500,                  // MODEL (assumption there)
    waterCut: [1, 0.84, 0.66],     // TUNING: normal / washing limited / strict
    foodCut: [1, 0.9, 0.8],        // TUNING (DRV-023 uses 80% of need)

    supplyKw: 320,                 // PRM-PWR-002
    ratedKw: 400,                  // PRM-PWR-001
    shedKw: 164.4,                 // MODEL: non-farm running load
    passiveKw: 40.5,               // MODEL: load on the battery
    coreKw: 118.4,                 // TUNING: split of the non-farm load, never shed
    quartersKw: [14, 28],          // TUNING: low / normal
    workshopKw: [0, 18, 34],       // TUNING: off / normal / priority
    farmKw: 155.6,                 // MODEL: full farm load (320 - 164.4)
    efficiency: 0.33,              // MODEL: reactor electric/thermal
    bodyKw: 5.52,                  // MODEL: 46 x 0.12 kW
    iceKwDays: 17702,              // MODEL: 4,437 m3 ice store, as thermal kW-days
    refreezeDays: 365,             // MODEL
    tripRestartDays: 2,            // MODEL

    chemDays: 60,                  // PRM-AIR-003
    co2Start: 0.76,                // MODEL, mmHg
    co2Rate: 1.97,                 // MODEL, mmHg a day with no treatment
    co2Continuous: 3.8,            // PRM-HLT-001
    co2Emergency: 19,              // PRM-HLT-002
    floodDays: 8.2,                // MODEL: days of no pumping to fill the lowest level (DRV-003)
    heatShedDays: 1.3,             // MODEL (later than DRV-005's hours: see timemodel_output.md T1)
    heatHarmDays: 4.8,             // MODEL

    storesKg: 344800,              // MODEL, from PRM-FOD-008 basis
    kgPerPersonDay: 1.0,           // PRM-FOD-008, middle case
    grownShare: 0.179,             // MODEL (DRV-010)
    bayStart: 0.7,                 // PRM-FOD-002
    farmRampDays: 30,              // MODEL (optimistic, D-059)
    designDays: 7305,              // PRM-EVT-005
    foodTargetDays: 8400,          // TUNING: year-1 goal for the day the food runs out, about T0 + 23 years

    techs: 9,                      // PRM-SCN-005
    hands: 20,                     // TUNING: other adults who can be put to work
    handCaps: { winch: 8, farm: 6, shop: 6, care: 4 },   // TUNING
    // work in technician-days, TUNING [low, mode, high]
    work: { inspect: [3, 8, 15], coolers: [15, 35, 90], diagnose: [4, 6, 9], part: [200, 360, 660], fit: [9, 12, 18], grid: [60, 60, 60], bay: [45, 45, 45], teach: [75, 75, 75] },
    testPass: 0.65,                // TUNING: was 0.5, a coin toss that cost a quarter of well-played runs
    rework: 0.7,                   // TUNING: share of the work kept when a made part fails its test                 // TUNING: chance a made part passes its test
    dryDaysLimit: 5,               // TUNING
    removalSupport: 26,            // TUNING: weighted trust under this...
    removalDays: 14,               // ...for this many days ends the office
    longRate: 1.55,                 // TUNING: work rate on long shifts
    // Technician traits, TUNING: game only, no world fact. restAt: fatigue at which they stop on their own.
    traits: {
      practised: { rate: 1.15 }, teacher: { teach: 1.6, wear: 1.15 }, steady: { risk: 0.25 },
      stubborn: { restAt: 86, risk: 1.3 }, watchful: { rounds: 1.7 }, handy: { offSkill: 0.6 },
      tireless: { wear: 0.72 }, cheerful: { cheer: 0.004 }, sleeper: { recover: 1.45 }
    },
    spares: { air: 2, chiller: 2, pump: 3, inverter: 1 },          // TUNING (DRV-016)
    faultWork: { air: 8, chiller: 14, pump: 7, inverter: 9 },     // TUNING
    faultSkill: { air: 'air', chiller: 'air', pump: 'water', inverter: 'power' },
    faultChance: { air: 1 / 110, chiller: 1 / 130, pump: 1 / 170, inverter: 1 / 160 },   // TUNING (DRV-016, DRV-020)
    jobSkill: { inspect: 'power', coolers: 'air', plant: 'water', grid: 'power', bay: 'air' }   // TUNING: the three skill names are a game abstraction
  };

  // Technicians: 3 skills x 3 holders (PRM-SCN-005). Teresa is CHR-008, Paolo a delegated choice;
  // the other seven are game nicknames, NOT canon names. [id, name, skill, trait]
  const TECHS = [
    ['w1', 'Teresa', 'water', 'practised'],
    ['w2', 'Paolo', 'water', 'teacher'],
    ['w3', 'Mitts', 'water', 'steady'],
    ['p1', 'Gaunt', 'power', 'stubborn'], ['p2', 'Specs', 'power', 'watchful'], ['p3', 'Cap', 'power', 'handy'],
    ['a1', 'Shorty', 'air', 'tireless'], ['a2', 'Braids', 'air', 'cheerful'], ['a3', 'Greybeard', 'air', 'sleeper']
  ];

  /* Events. Trigger: day window [from, to] with one drawn day (or daily chance), optional `if`.
   * With `needs` (a flag) or `when` (a test of the state) it comes on the first day from the drawn one on which they hold.
   * Effects are numbers only; sim.js applies them. `roll` gives a second outcome with probability p.
   * t: all-group trust; v / s / u: vetted / staff / unrecorded. */
  const EVENTS = [
    { id: 'ration_rule', drv: 'DRV-023', day: [8, 8], options: [
      { fx: { policy: { rule: 'need' }, v: -4, s: 4, u: 3 } },
      { fx: { policy: { rule: 'equal' }, v: 3, s: -3, u: -4 } }] },
    { id: 'aftershock1', drv: 'DRV-008', day: [1, 6], options: [
      { fx: { handsOut: [6, 3], t: 2 } },
      { fx: { roll: { p: 0.55, fx: { fault: 'pump', t: -3 } } } }] },
    { id: 'aftershock2', drv: 'DRV-008', day: [9, 30], options: [
      { fx: { handsOut: [6, 3], t: 1 } },
      { fx: { roll: { p: 0.5, fx: { fault: 'air', t: -3 } } } }] },
    { id: 'roll', drv: 'DRV-023', day: [15, 15], options: [
      { fx: { roll_: true, u: 18, v: -7, s: -2 } },
      { fx: { u: -16, v: 4 } }] },
    { id: 'grief', drv: 'DRV-021', day: [20, 90], options: [
      { fx: { handsOut: [3, 20], t: 5 } },
      { fx: { t: -5, roll: { p: 0.35, fx: { handsOut: [2, 90], t: -8 } } } }] },
    { id: 'outbreak', drv: 'DRV-014', day: [40, 300], options: [
      { fx: { handsOut: [8, 8], t: -2 } },
      { fx: { roll: { p: 0.6, fx: { handsOut: [12, 16], techsOut: [3, 12], t: -6 } } } }] },
    // `when`: the words speak of a falling cistern, so not once the plant is refilling it
    { id: 'hoard', drv: 'DRV-002', sec: 'SEC-005', day: [50, 80], when: s => s.plant.stage !== 'done', start: { leak: 45 }, options: [
      { fx: { handsOut: [5, 6], leak: 0, flag: 'found' } },
      { fx: { v: -4 } }] },
    { id: 'hoard_found', drv: 'DRV-023', sec: 'SEC-005', day: [57, 100], needs: 'found', options: [
      { fx: { v: 6, s: 2, u: -14, water: 900 } },
      { fx: { v: -6, u: 8, s: 1, water: 900 } }] },
    // `when`: there must be a crop to lose
    { id: 'fouling', drv: 'DRV-010', day: [60, 260], when: s => s.farm > 0.1, options: [
      { fx: { farm: 0.35 } },
      { fx: { roll: { p: 0.5, fx: { farm: 0, stores: -2500, t: -4 } } } }] },
    { id: 'door', drv: 'DRV-023', sec: 'SEC-004', day: [86, 100], options: [
      { fx: { v: 6, s: -9, u: 2 } },
      { fx: { v: -11, s: 6, u: 4 } },
      { fx: { roll: { p: 0.6, fx: { v: -16, u: -6, s: -6 } } } }] },
    { id: 'fire', drv: 'DRV-006', chance: 1 / 350, longShiftFactor: 3, options: [
      { fx: { partLoss: 0.15 } },
      { fx: { chem: -5, roll: { p: 0.25, fx: { techsOut: [1, 30], t: -4 } } } }] },
    { id: 'emergency', drv: 'DRV-024', if: s => s.day > 20 && (s.cistern < 36000 && s.plant.stage !== 'done' || s.support < 38), options: [
      { fx: { powers: 14, v: 1, s: -5, u: -8 } },
      { fx: { t: 4 } }] },
    { id: 'elder', drv: 'DRV-013', day: [150, 250], options: [
      { fx: { handsOut: [2, 25], t: 6 } },
      { fx: { t: -7 } }] },
    // the second half of the year had two cards: three more, from the same drivers
    { id: 'turns', drv: 'DRV-023', day: [120, 145], options: [
      { fx: { v: -5, u: 6, s: 1 } },
      { fx: { v: 3, u: -7 } }] },
    { id: 'beds', drv: 'DRV-016', day: [185, 230], when: s => s.restarted && !s.tripped, options: [
      { fx: { handsOut: [4, 10] } },
      { fx: { roll: { p: 0.45, fx: { fault: 'air', t: -2 } } } }] },
    { id: 'seals', drv: 'DRV-016', day: [300, 340], when: s => s.restarted && !s.tripped, options: [
      { fx: { handsOut: [5, 6] } },
      { fx: { roll: { p: 0.4, fx: { fault: 'pump', t: -2 } } } }] },
    { id: 'winter', drv: 'DRV-021', day: [270, 320], options: [
      { fx: { stores: -900, t: 7 } },
      { fx: { t: -4 } }] }
  ];

  /* Words. Speakers are canon characters or unnamed roles from the season 1 scripts; the lines are
   * game dialogue in a non-canon branch. */
  const WHO = {
    ada: 'Ada Piras', teresa: 'Teresa Loi', bruno: 'Bruno Melis', nino: 'Nino Sanna', luca: 'Luca',
    cook: 'The cook', vetted: 'The man from unit nine', grower: 'The grower', volunteer: 'A volunteer',
    neighbour: 'A neighbour', contractor: 'The young contractor', mother: "Luca's mother", custode: 'CUSTODE'
  };
  const TEXT = {
    who: WHO,
    // [title, speaker, line, [choice labels], picture]
    events: {
      ration_rule: ['How are shares set?', 'cook', '"Before anyone is hungry, tell me the rule. The same ladle for everybody, or more for them that need it?"', ['By need, figures on the wall', 'The same share each'], 'ladle'],
      aftershock1: ['The rock moves', 'teresa', '"That one was close. The machine can\'t see inside the pipe runs. Somebody has to walk them."', ['Walk every run by hand', 'Keep the crews working'], 'quake'],
      aftershock2: ['Another one', 'contractor', '"Dust off the ceiling on two levels. Those air beds sit on old mountings, you know."', ['Check the mountings', 'Trust the sensors'], 'quake'],
      roll: ['The roll', 'nino', '"Eight of us eat, breathe and carry. On your list we are not here. Are we here or not?"', ['Put them on the roll', 'The list stays as it was'], 'roll'],
      grief: ['Four days in the bunk', 'neighbour', '"She hasn\'t got up since Sunday. People are watching what you do about it."', ['Sit with her in turns', 'Everyone has lost someone'], 'bunk'],
      outbreak: ['A cough in shared air', 'volunteer', '"Three with fever on one level. And there is only one air."', ['Close off the level', 'Carry on and watch'], 'cough'],
      hoard: ['The numbers are off', 'custode', '"The cistern falls faster than my meters account for. I am not wired past the drainage passage."', ['Send people to look', 'Bigger problems today'], 'drain'],
      hoard_found: ['Cans in the old workings', 'vetted', '"Water and tins, stacked in the dark. One of theirs. I want to hear a name."', ['Name them and punish', 'Return it quietly'], 'cans'],
      fouling: ['The loop smells wrong', 'grower', '"There\'s a film in the lines. I can flush it and lose the growth, or nurse it and hope."', ['Flush it now', 'Nurse the crop'], 'leaf'],
      door: ['The other door', 'nino', '"The log says it never opened. It opened. One of the staff let people in before the count."', ['Take their post and keys', 'Keep them on, say why', 'Bury it'], 'door'],
      fire: ['Smoke at the bench', 'teresa', '"Fire by the lathe! Smother it and we lose work, or vent it and burn air."', ['Smother it', 'Vent and scrub'], 'fire'],
      emergency: ['"Just decide for us"', 'vetted', '"Stop counting hands. Fourteen days, your word is the rule. Then it ends."', ['Accept the powers', 'Keep voting'], 'gavel'],
      elder: ['A chest that will not clear', 'mother', '"She needs someone day and night. There is no hospital to send her to."', ['Nurse her in turns', 'Make her comfortable'], 'bunk'],
      turns: ['Sleeping in turns', 'neighbour', '"Forty-six of us and bunks for thirty. Some sleep every night and some never get the lower levels. Who goes round?"', ['One turn for everybody', 'Leave the bunks as they are'], 'bunk'],
      beds: ['The air beds are tiring', 'contractor', '"These beds have not had a day off since the doors shut. I can repack them now, with help, or we run them till they say no."', ['Repack them now', 'Run them on'], 'cough'],
      seals: ['A seal is weeping', 'teresa', '"The cooling pumps are sweating at the seals. A few days of hands and I make them good. Or we watch them."', ['Reseal them now', 'Watch them'], 'drain'],
      winter: ['Most of a year', 'cook', '"One full meal out of the long store. And the names read out loud."', ['Open the store', 'Not this year'], 'candle']
    },
    // log lines are CUSTODE's voice: only things it could measure or was told
    log: {
      sealed: 'The doors have been shut three days. The units are down. Battery and chemical air carry us.',
      restart: 'Reactor units restarted. The damaged grid limits what I can deliver.',
      sink: 'The surface coolers are out. The heat has somewhere to go. The farm can be lit.',
      trip: 'The ice store is spent. The units have tripped. We are on battery.',
      rejoin: 'The units are running again.',
      gap: 'The battery is empty. No pumps. No air treatment.',
      falling: 'The cistern falls and nothing returns to it. I do not see why. A fitter would have to look.',
      diagnosed: 'The fitters report a broken pump wheel. A new one must be made on the bench.',
      testfail: 'The new wheel failed on test. Part of the work can be used again.',
      testpass: 'The wheel passed on test. Fitting can begin.',
      plant: 'The recovery plant runs. The cistern is rising.',
      grid: 'The grid is repaired. More power reaches the levels.',
      bay: 'The grow bay is repaired.',
      newholder: 'A second pair of hands now knows the {skill} work.',
      fault: 'Fault in {kind}. {spare}',
      fixed: 'Repaired: {kind}.',
      injury: '{name} is hurt or ill and off the lists for {days} days.',
      dry: 'The cistern is empty.',
      chemlow: 'Less than fifteen days of chemical air in stock.',
      cisternlow: 'The cistern is under one third.',
      icelow: 'The ice store is under one quarter.',
      co2: 'Carbon dioxide is above the continuous limit.',
      water30: 'At this draw there is less than a month of water. Rations stretch it. So does the repair.',
      water10: 'Under ten days of water.',
      // said for a broken pump or chiller as well as for stowed coolers: it does not guess which (the Ice ring says)
      cooling: 'Heat is not leaving the refuge. Whatever stops it must be put right. I give it a few days.',
      heatcrit: 'The rock is hot. Very little time is left.',
      airshort: 'I cannot take the carbon dioxide out as fast as you make it.',
      aircrit: 'The air is turning dangerous.',
      flooding: 'The pumps are still. Water is rising in the lowest level.',
      floodcrit: 'The lowest level is more than half flooded.',
      dimming: 'People are speaking against you. I am only repeating what is said at the command table.',
      powersEnd: 'The emergency powers have expired.',
      vote_ok: 'Carried, {yes} of {n}. I will apply it.',
      vote_no: 'Lost, {yes} of {n}. The order stays.',
      confidence: 'There is open talk of taking the key from you.',
      confidence2: 'A week, perhaps, before they take the key.'
    },
    faults: { air: 'a CO2 treatment train', chiller: 'the chillers', pump: 'the cooling pumps', inverter: 'a power inverter' },
    skills: { water: 'water fitter', power: 'electrician', air: 'air technician' },
    traits: {
      practised: ['Practised', 'Works faster than the others.'], teacher: ['Teacher', 'Bad back, tires sooner; teaches much faster.'],
      steady: ['Steady', 'Rarely gets hurt.'], stubborn: ['Stubborn', 'Will not stop until nearly spent.'],
      watchful: ['Watchful', 'On rounds, catches faults before they happen.'], handy: ['Handy', 'Useful outside their own trade.'],
      tireless: ['Tireless', 'Tires slowly.'], cheerful: ['Cheerful', 'People feel better with them around.'],
      sleeper: ['Heavy sleeper', 'Recovers quickly when resting.']
    },
    endings: {
      held: ['Held', 'A year on, the water renews, the food date stands, there is one roll, and the key is still yours without anyone having to be afraid of it.'],
      divided: ['Held, divided', 'A year on, you are alive. The people are not one people. The next vote will say so.'],
      thin: ['Held, thin', 'You are alive, but the margin is gone: the water, the food date or the skills will come due in a later year.'],
      water: ['The cistern', 'Five days dry. The refuge does not recover.'],
      air: ['The air', 'Carbon dioxide passed the emergency limit with nothing left to take it out.'],
      heat: ['The heat', 'Cooling was lost too long. The rock gave the heat back.'],
      flood: ['The water below', 'With no pumps, the lowest levels and the systems on them went under.'],
      removed: ['The key is taken', 'The council no longer accepts your office. Someone else holds the key.']
    },
    custode: {
      noAdvice: 'That is yours and the council\'s. Ask me what I measure.',
      blind: 'The inside of most pipe runs. Private quarters, by charter. Anything not wired to me. You have not asked about a particular place.',
      blindDrain: 'Past the drainage passage under level six, nothing. There are old workings there. I am not wired into them.'
    }
  };

  const Data = { V, TECHS, EVENTS, TEXT };
  if (typeof module !== 'undefined' && module.exports) module.exports = Data; else root.Data = Data;
})(this);
