/* Constants, tables and texts. Computes nothing. MODEL = describes the world, TUNING = balance, SOURCE = from the book. */
(function (root) {
  'use strict';
  const C = {
    WEEKS: 52,            // TUNING: a year from 12 October 2191
    LOST_MAX: 3,          // TUNING: three dead worlds end the run
    CLOSE_AT: 24,         // TUNING: from this week on it is close, and hears better every week
    CLOSE_STEP: 0.12,     // TUNING: each week after that, its Fix climbs this much faster while we are over the line
    FIX_FALL: 1.6,        // TUNING: how fast it loses us in a quiet week
    RADIO: 3,             // TUNING: noise of one order sent by radio
    TORCH: 3,             // TUNING: noise of a ship under torch, each week
    PUBLISH: 8,           // TUNING: noise of publishing a truth on every channel
    LOAD: 3,              // TUNING: weeks of stores in one load
    CRY: 6,               // TUNING: noise of a world with empty shelves: it calls for help
    LOAD_COST: 1,         // TUNING: votes
    STORM_COST: 8,        // TUNING: votes
    STORM: { dead: 8, fear: 22, trust: 12, fearAll: 6, trustAll: 12 }, // TUNING: storming, here and on every other world. With 10 a storm in week 0 still paid on Hard
    LOST: { fear: 15, trust: 10 }, // TUNING: what the death of a world does to every other world
    SHIFT: 8,             // TUNING: trust and fear of each world start up to this much higher or lower, by the seed
    GATHER: 3,            // MODEL: weeks of open fear before a transmitter is seized
    FEAR_RIOT: 75,        // MODEL
    SLIP: 15,             // MODEL: a world turns a switch back on when trust falls this far under what it asked for
    CUT_WEEKS: 2, CUT_RISK: 0.25, // TUNING: cutting a cable in the night
    TIRED: 0.9,           // TUNING: trust lost each week for each switch that is off
    SPREAD: 0.4,          // TUNING: fear each week for each transmitter singing on another world
    NEARER: 0.10,         // MODEL: it comes closer, so the hearing line sinks this much each week
    START_VOTES: 10       // TUNING
  };
  const LEVELS = {        // TUNING. line = hearing line, hold = quiet weeks to win, k = Fix per noise over the line, dark = fear each week without broadcasts
    story:    { name: 'Story',    line: 26, hold: 6,  k: 0.055, fix0: 8, dark: 2.5 },
    standard: { name: 'Standard', line: 22, hold: 8,  k: 0.070, fix0: 12, dark: 3.7 },
    hard:     { name: 'Hard',     line: 19, hold: 10, k: 0.078, fix0: 18, dark: 3.3 }
  };
  const SWITCHES = {      // need = trust asked for; cost = votes
    beacons:   { name: 'Beacons',    need: 55, cost: 3, off: 'No ships but yours find their way in: stores fall by 1 week every week.' },
    broadcast: { name: 'Broadcasts', need: 45, cost: 2, off: 'No news, no music: fear rises every week.' },
    works:     { name: 'Works',      need: 40, cost: 3, off: 'Mines and launch rails stop: you lose the votes they bring.' }
  };
  /* r, a0 (degrees), period (weeks): MODEL, a compressed map as in the book. cap = most weeks of stores its storehouse holds, fewer where many people eat: TUNING. sw = noise of each switch, votes = weekly from works. TUNING */
  const WORLDS = {
    earth:    { name: 'Earth',    place: 'Geneva and eleven billion others', r: 2.0, a0: 128, period: 52,   sw: { beacons: 4, broadcast: 6, works: 5 }, votes: 2, trust: 28, fear: 30, stock: 99, dish: 5, dishName: 'the old radar dishes', talk: 14, yard: true, tie: 'Áile Somby reads the core to anyone who will listen.' },
    moon:     { name: 'Moon',     place: 'Shackleton, 200,000 people',       r: 2.0, a0: 128, period: 52,   sw: { beacons: 3, broadcast: 2, works: 4 }, votes: 1, trust: 32, fear: 44, stock: 5, cap: 6, dish: 8, dishName: 'the Shackleton mirrors', beam: true, talk: 14, tie: 'Rafa grew up here. His oldest friend runs the mirrors.', tieP: 'rafa', tieV: 3 },
    mars:     { name: 'Mars',     place: 'New Jezero and the Phobos Ring',   r: 3.0, a0: 22,  period: 98,   sw: { beacons: 3, broadcast: 3, works: 3 }, votes: 1, trust: 38, fear: 38, stock: 6, cap: 8, dish: 5, dishName: 'the Phobos dish', beam: true, talk: 12, yard: true, tie: 'Elena lives here. People know her voice.', tieP: 'elena', tieV: 2 },
    ceres:    { name: 'Ceres',    place: 'the belt city, two million',       r: 4.0, a0: 62,  period: 240,  sw: { beacons: 2, broadcast: 2, works: 3 }, votes: 1, trust: 36, fear: 48, stock: 4, cap: 5, dish: 5, dishName: 'the Ceres mast', beam: true, talk: 12, tie: 'Grandmother Rose sells water and fears nobody. She helps whoever comes.', tieP: '*', tieV: 2 },
    callisto: { name: 'Callisto', place: 'Valhalla, the ice co-op',          r: 5.3, a0: 214, period: 618,  sw: { beacons: 2, broadcast: 1, works: 3 }, votes: 1, trust: 52, fear: 25, stock: 6, cap: 7, dish: 5, dishName: 'the yard antenna', talk: 10, yard: true, tie: 'The co-op looks after its own. The Lark is its own.' },
    titan:    { name: 'Titan',    place: 'Huygens Station, 1,100 people',    r: 6.6, a0: 146, period: 1530, sw: { beacons: 1, broadcast: 1, works: 1 }, votes: 0, trust: 42, fear: 30, stock: 7, cap: 9, dish: 4, dishName: 'the Huygens dish', beam: true, talk: 10, tie: 'Losa Tavake is thirteen and flies. The station listens to her.', tieP: '*', tieV: 2 },
    oberon:   { name: 'Oberon',   place: 'the outpost, six people',          r: 7.9, a0: 58,  period: 4370, sw: { beacons: 1, broadcast: 1, works: 0 }, votes: 0, trust: 74, fear: 10, stock: 11, cap: 12, tie: 'Yara Ndiaye never raises her voice.' },
    triton:   { name: 'Triton',   place: 'Deep Sky Observatory, four people', r: 9.1, a0: 316, period: 8570, sw: { beacons: 1, broadcast: 1, works: 0 }, votes: 0, trust: 80, fear: 8, stock: 11, cap: 12, tie: 'Sigrid Halvorsen saw the first bent star.' }
  };
  const ORDER = ['earth', 'moon', 'mars', 'ceres', 'callisto', 'titan', 'oberon', 'triton'];
  /* skills per week. TUNING; who is good at what: SOURCE */
  const PEOPLE = {
    rafa:  { name: 'Rafa Cole',  job: 'pilot, captain of the Lark', at: 'callisto', trust: 3, calm: 2, talk: 3, line: 'Jokes when he is afraid. People do things for him.' },
    iris:  { name: 'Iris Ade',   job: 'astronomer',                 at: 'callisto', trust: 4, calm: 1, talk: 2, study: true, line: 'She saw it first. She will not round a number.' },
    chen:  { name: 'Wei Chen',   job: 'navy lieutenant',            at: 'callisto', trust: 2, calm: 2, talk: 1, guard: true, cut: true, line: 'Polite. Stands between you and the door.' },
    elena: { name: 'Elena Moore', job: 'recovers damaged voices',   at: 'mars',     trust: 2, calm: 5, talk: 4, study: true, line: 'She listens until the noise is gone.' },
    lin:   { name: 'Lin Mei',    job: 'reads old proteins',         at: 'earth',    trust: 3, calm: 1, talk: 1, study: true, line: 'Doubts herself first, then everybody.' },
    leo:   { name: 'Leo Kade',   job: 'engineer',                   at: 'callisto', wakes: 6, trust: 3, calm: 4, talk: 2, grow: true, cut: true, line: 'Slow, devout, right about engines.' }
  };
  const CREW = ['rafa', 'iris', 'chen', 'elena', 'lin', 'leo'];
  const TASKS = {
    trust: { name: 'Win trust', tip: 'Goes door to door. Trust rises every week.' },
    calm:  { name: 'Calm fear', tip: 'Sits with people. Fear falls every week.' },
    talk:  { name: 'Talk them out', tip: 'Talks to the Children at the transmitter until they switch it off themselves.' },
    cut:   { name: 'Cut the cable', tip: 'Two weeks of quiet work in the dark. If found out, fear rises and the transmitter stays.' },
    study: { name: 'Find a truth', tip: 'Works on the proof that can be found on this world.' },
    grow:  { name: 'Grow food', tip: 'Greenhouses: stores do not fall here while the beacons are off.' },
    guard: { name: 'Stand guard', tip: 'No transmitter can be seized here, and a storming frightens fewer people.' }
  };
  /* speed in map units a week: MODEL (compressed with the map) */
  const SHIPS = {
    lark:   { name: 'Saffron Lark',  kind: 'old freighter',     at: 'callisto', torch: 2.7, drift: 1.35, seats: 4, loads: 2 },
    vasco:  { name: 'Vasco Bay',     kind: "miners' bus",       at: 'moon',     torch: 1.9, drift: 1.1,  seats: 4, loads: 5 },
    hypatia: { name: 'Hypatia',      kind: 'European ship',     at: 'mars',     torch: 2.3, drift: 1.25, seats: 4, loads: 3 },
    geyser: { name: 'Little Geyser', kind: 'ice tanker',        at: 'titan',    torch: 1.8, drift: 1.1,  seats: 2, loads: 5 }
  };
  const FLEET = ['lark', 'vasco', 'hypatia', 'geyser'];
  const TRUTHS = {
    papers: { name: "Vance's papers", at: ['callisto'], by: ['iris'], weeks: 3, trust: 14, fear: 6, many: true, text: '"It came because they called." Typed on cream paper, a circle with a dot at the top. Somebody knew.' },
    voice:  { name: 'The voice',      at: ['mars'], by: ['elena'], weeks: 4, trust: 14, fear: 0, calm: 8, text: 'A mother sings to a child on a ship, 56 million years ago. Then the wind takes it.' },
    core:   { name: 'The core',       at: ['earth'], by: ['lin', 'iris'], weeks: 4, trust: 14, fear: 5, text: 'Comet dust, then fire, in the same mud from Svalbard. The dust came first. Nine thousand years of falling.' },
    line:   { name: 'The line',       at: ['triton', 'oberon'], by: ['iris'], weeks: 3, trust: 10, fear: 4, line: 3, text: 'Ten bent stars, one line, and the line has turned toward us. Now we know how well it hears.' },
    blood:  { name: 'The proteins',   at: ['mars'], by: ['lin'], weeks: 6, after: 'core', trust: 22, fear: 8, many: true, text: 'From the couch on the old ship. Lin Mei ran it four times. She has told nobody but you what it says.' }
  };
  const PROOFS = ['papers', 'voice', 'core', 'line', 'blood'];
  /* Cards. eff: votes, fix, noise (this week only), all:{trust,fear}, w:{id:{trust,fear,stock}}, sw:[world,switch,on], beam:[world, on/off], dead.
     hold = a message of the long quiet: it comes only after that many quiet weeks in a row (see HOLD_CARDS).
     The words under each option are written from eff by the rules, so they cannot lie. when(S) keeps a card out of states it does not fit. */
  const live = (S, id) => !S.worlds[id].lost, room = (S, id) => live(S, id) && S.worlds[id].stock + 2 <= WORLDS[id].cap, on = (S, id) => live(S, id) && !!S.worlds[id].beam;
  const CARDS = {
    brandt: { title: 'Orders to storm', who: 'Captain Hana Brandt, Shackleton', text: 'I have forty officers and an order to go in at six. There are a hundred and forty of them, and some are sixteen. My sister is inside. Give me a reason to wait.', until: 14, when: (S) => on(S, 'moon'),
      opts: [{ t: 'Let her go in', eff: { beam: ['moon', false], w: { moon: { fear: 22, trust: -12 } }, all: { fear: 5, trust: -10 }, dead: 7 } }, { t: 'Ask her to wait', eff: { votes: -4, w: { moon: { trust: 6 } } } }] },
    losa: { title: 'She was saying shh', who: 'Losa Tavake, Titan', text: 'You all think the mother on the recording is singing. She is not singing. My baby cousin does not stop for singing. She is saying shh. Can I tell everyone that?', when: (S) => live(S, 'titan'),
      opts: [{ t: 'Tell Titan', eff: { w: { titan: { trust: 16, fear: -10 } } } }, { t: 'Tell every world', eff: { noise: 5, all: { trust: 4, fear: -3 } } }] },
    rose: { title: 'Two kinds of singing', who: 'Grandmother Rose, Ceres', text: 'The girl from my stall has gone to the mast with them. Fourteen. I can walk the twenty kilometres and sit beside her. Or I can stay and keep the water line honest. I am eighty. Not both.', when: (S) => on(S, 'ceres'),
      opts: [{ t: 'Go and sit with her', eff: { w: { ceres: { talk: 5, stock: -2 } } } }, { t: 'Keep the water line', eff: { w: { ceres: { stock: 3, fear: -8 } } } }] },
    marr: { title: 'One hour', who: 'Diane Marr, the Children', text: 'You are frightened of an answer. We are not. Give us one hour on every channel, all of us together, and I will ask my people to be patient with you.',
      opts: [{ t: 'Give her the hour', eff: { noise: 14, all: { fear: -8 } } }, { t: 'Refuse', eff: { all: { fear: 4 } } }, { t: 'Answer her in public', eff: { votes: -5, noise: 4, all: { trust: 3 } } }] },
    wedding: { title: 'A wedding', who: 'Ella Roe, the Lark', text: 'They are getting married. In the galley, with the scarred table, and I am playing. People on nine stations have asked if they can listen. They have not had anything nice in a while.', from: 5,
      opts: [{ t: 'Let them listen', eff: { noise: 7, all: { fear: -7, trust: 2 } } }, { t: 'Keep it in the galley', eff: { votes: 2 } }] },
    tanker: { title: 'A dark tanker', who: 'The Little Geyser, Saturn', text: 'We turned the transponder off on Tuesday. Nobody noticed. If the Commission said it was allowed, others would do it too. Some of them will hit things.', from: 4, when: (S) => live(S, 'titan'),
      opts: [{ t: 'Allow it', eff: { votes: -3, all: { trust: 2 }, w: { titan: { stock: -2 }, callisto: { stock: -2 } } } }, { t: 'Forbid it', eff: { votes: 3, w: { titan: { trust: -5 } } } }] },
    officer: { title: 'A custody officer', who: 'Lin Mei', text: 'A man with a good letter and a small pin, a circle with a dot, wants the vials moved for their safety. The letter has no errors in it at all. I have never seen a letter with no errors.', from: 6, when: (S) => live(S, 'mars'),
      opts: [{ t: 'Carry them out in a bag', eff: { w: { mars: { trust: 6 } }, all: { fear: 1 } } }, { t: 'Show his face to everyone', eff: { noise: 5, votes: 5, all: { fear: 3 } } }] },
    star: { title: 'It flickered', who: 'Yara Ndiaye, Oberon', text: 'A star went out and came back. Three times, in a rhythm. Ilse says it is the rhythm of the name on the recording. I have the outpost dark. I am using the last of my power to tell you this.', from: 12, when: (S) => live(S, 'oberon'),
      opts: [{ t: 'Tell the worlds', eff: { noise: 4, all: { trust: 7, fear: 9 } } }, { t: 'Keep it on Oberon', eff: { votes: -4 } }] },
    fleet: { title: 'Ships in a ring', who: 'Commander Sara Okeke', text: 'Nineteen warships around the old wreck, all with radar on, all watching each other. I can bring ours home dark. The others say that is how a war starts.', from: 5,
      opts: [{ t: 'Bring them home', eff: { votes: -6, fix: -4, w: { earth: { trust: 5 } } } }, { t: 'Leave them there', eff: { fix: 3, votes: 2 } }] },
    boats: { title: 'Fourteen ships', who: 'Sigrid Halvorsen, Triton', text: 'Twelve lifeboats and two black ships, running dark toward Sedna. Four thousand of the richest people alive. I am the only one who has seen them go. They left the rest of us the noise.', from: 8, when: (S) => live(S, 'triton'),
      opts: [{ t: 'Tell everyone', eff: { noise: 4, votes: 7, all: { fear: 6 } } }, { t: 'Say nothing', eff: { all: { trust: -2 } } }] },
    comets: { title: 'Naked eye', who: 'Lia Moore, ten, Mars', text: 'I have counted fifty-one. You do not need a telescope now. My class wants to know if they are pretty or if they are bad. I said I would ask somebody.', from: 7, when: (S) => live(S, 'mars'),
      opts: [{ t: 'Tell her the truth', eff: { all: { trust: 4, fear: 5 } } }, { t: 'Say they are pretty', eff: { all: { fear: -5, trust: -3 } } }] },
    adastra: { title: 'Ad Astra', who: 'The yard at Shackleton', text: 'Ten thousand people have tickets for the big ship. Lighting its engine for one test will be heard past Neptune. Stopping it will break the yard, and the yard votes.', from: 9, when: (S) => live(S, 'moon'),
      opts: [{ t: 'Allow the test', eff: { noise: 16, votes: 6 } }, { t: 'Stop it', eff: { votes: -4, w: { moon: { trust: -8 } } } }] },
    lantern: { title: 'Do not cancel', who: 'Account LANTERN', text: '"Image every hour. Do not cancel." The account was closed two years ago. The order went out this morning, on our dishes, in our name. Nobody here sent it.', from: 14,
      opts: [{ t: 'Trace it', eff: { votes: -5, fix: -5 } }, { t: 'Shut the dishes', eff: { w: { moon: { trust: -5 }, triton: { trust: -10 } }, fix: -3 } }, { t: 'Let it look', eff: { fix: 3, votes: 3 } }] },
    hoard: { title: 'Empty shelves', who: 'Councillor Mehta, Mars', text: 'They have bought every bag of flour in New Jezero. There is no shortage. There will be one by Friday if they go on. I can open the reserve or I can shout at them. I am good at shouting.', from: 3, when: (S) => live(S, 'mars'),
      opts: [{ t: 'Open the reserve', eff: { w: { mars: { stock: -3, fear: -12 } } } }, { t: 'Let him shout', eff: { noise: 2, w: { mars: { fear: 5, trust: 5 } } } }] },
    oreboat: { title: 'One hour of light', who: 'The dock master, Phobos Ring', text: 'An ore boat is coming in blind. Thirty-one people. With one beacon lit for one hour they will find us. Without it I will stand at the window and listen to them pass.', hold: 2, when: (S) => live(S, 'mars') && !S.worlds.mars.sw.beacons,
      opts: [{ t: 'Light it for an hour', eff: { noise: 4, w: { mars: { trust: 8 } } } }, { t: 'Keep it dark', eff: { dead: 31, w: { mars: { trust: -10, fear: 10 } } } }] },
    song: { title: 'We practised', who: 'Lia Moore, ten, Mars', text: 'It is so quiet that I can hear the pumps. My class wants to sing one song for the people on the Moon, because they sound sad. It is a short song. We practised it very quietly.', hold: 2, when: (S) => live(S, 'mars') && live(S, 'moon'),
      opts: [{ t: 'Let them sing', eff: { noise: 3, all: { fear: -6 } } }, { t: 'Ask them to wait', eff: { w: { mars: { trust: -7 }, moon: { fear: 6 } } } }] },
    barge: { title: 'One barge of flour', who: 'A barge master, no name given', text: 'I have flour for one world and fuel for one push. Mars is asking and Callisto is asking. Do not tell me to split it. Split, it saves nobody.', hold: 2, when: (S) => room(S, 'mars') && room(S, 'callisto'),
      opts: [{ t: 'To Mars', eff: { w: { mars: { stock: 2, trust: 4 }, callisto: { trust: -6 } } } }, { t: 'To Callisto', eff: { w: { callisto: { stock: 2, trust: 4 }, mars: { trust: -6 } } } }] },
    tapping: { title: 'Somebody is tapping', who: 'The foreman, Valhalla', text: 'Somebody here taps on the hull at night. One short, one long, three times. It is not loud. I can find out who it is, but I would have to go through every home, and these are people who leave their doors open.', hold: 2, when: (S) => live(S, 'callisto'),
      opts: [{ t: 'Go through the homes', eff: { w: { callisto: { trust: -12, fear: 6 } } } }, { t: 'Let it tap', eff: { fix: 5 } }] },
    speech: { title: 'A few words', who: 'The Secretary, Geneva', text: 'Earth has been quiet for weeks, and a president wishes to say a few words about it. He believes that people need to hear a voice. He means his. He has friends in the Commission.', hold: 4,
      opts: [{ t: 'Let him speak', eff: { noise: 5, votes: 4, w: { earth: { fear: -8 } } } }, { t: 'Cut his line', eff: { votes: -3, w: { earth: { trust: -6 } } } }] },
    listening: { title: 'Nothing for two nights', who: 'Sigrid Halvorsen, Triton', text: 'No star has gone out for two nights. Either it has lost us, or it has stopped to listen. One sweep with the big radar and we would know. Otherwise we sit in the dark, and we do not know.', hold: 4, when: (S) => live(S, 'triton'),
      opts: [{ t: 'Sweep once', eff: { noise: 6, all: { trust: 6, fear: -6 } } }, { t: 'Sit in the dark', eff: { all: { fear: 5 } } }] },
    goodbye: { title: 'One minute', who: 'Diane Marr, the Children', text: 'You have made it very quiet. Half of my people have gone home, and I did not stop them. The others would like to say goodbye to it. One minute, and then I will sit in the dark like everybody else.', hold: 4,
      opts: [{ t: 'Give them the minute', eff: { noise: 5, all: { trust: 3, fear: -4 } } }, { t: 'Not one second', eff: { all: { trust: -3, fear: 4 } } }] }
  };
  /* TUNING: the weeks of an unbroken quiet in which a message of the long quiet comes, and the weeks of the ordinary ones */
  const HOLD_CARDS = [2, 5, 8], CARD_WEEKS = [2, 6, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46, 49];
  const DECK = Object.keys(CARDS);
  /* what it does when its Fix passes a mark. One each; no choice, only a consequence that was announced on the Fix gauge. gone: the words when Triton is dead */
  const MARKS = [
    { at: 40, title: 'It has turned', text: 'The dark stars no longer lie on the old line. The line has bent. It bent toward the loudest of us.', eff: { all: { fear: 5 } } },
    { at: 65, title: 'It is saying it back', text: 'Two hundred stars flicker, one short, one long, three times. It is the name from the recording. It is saying the name back.', eff: { all: { fear: 8, trust: 4 } } },
    { at: 85, title: 'One blue circle', text: 'Halvorsen has drawn where the line meets an orbit. She will not say on the radio which one. There are only weeks.', gone: 'A line has been drawn to where it meets an orbit. Nobody is left on Triton to say which one. There are only weeks.', eff: { all: { fear: 8, trust: 8 } } }
  ];
  const api = { C, LEVELS, SWITCHES, WORLDS, ORDER, PEOPLE, CREW, TASKS, SHIPS, FLEET, TRUTHS, PROOFS, CARDS, DECK, HOLD_CARDS, CARD_WEEKS, MARKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Data = api;
})(typeof window !== 'undefined' ? window : globalThis);
