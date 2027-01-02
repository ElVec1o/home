import {
  bestSolution,
  chooseEdicts,
  edictKey,
  edictsMatch,
  formableWords,
  resonanceReasons,
  solutionsFor,
} from "./edicts.js";
import { isWord } from "./lexicon.js";
import { RELICS, RELIC_EVERY } from "./relics.js";

const TARGET = [6, 8, 7];
const BASE_SPEED = [0.58, -0.36, 0.22];
export const RING = [0.31, 0.5, 0.69];
const GATE = 0.22;
const PERFECT = 0.07;
const VOWELS = "aeiou";
const SEEDS = [
  "stone",
  "light",
  "water",
  "dream",
  "flame",
  "crane",
  "music",
  "heart",
  "night",
  "river",
  "glass",
  "storm",
  "bread",
  "green",
  "horse",
  "plant",
  "dance",
  "sweet",
  "cloud",
  "brave",
];

let nextId = 1;

export function wrap(angle) {
  const tau = Math.PI * 2;
  let value = angle % tau;
  if (value > Math.PI) value -= tau;
  if (value < -Math.PI) value += tau;
  return value;
}

function say(world, message) {
  world.message = message;
  world.messageT = 3.2;
}

export const has = (world, id) => world.relics.includes(id);
/* each relic kept makes the eclipse a little hungrier, so a long run still ends */
const RELIC_HUNGER = 0.04;
export const hintCost = (world) => (world.mode === "calm" ? 1.15 : 2.35) * (has(world, "glass") ? 0.5 : 1);
/* a whisper that would leave less than this is asked about first */
const HINT_MARGIN = 1.5;

function pickFrom(bag) {
  return bag[Math.floor(Math.random() * bag.length)] ?? "e";
}

export function createWorld() {
  const world = {
    phase: "title",
    mode: "rift",
    t: 0,
    light: 16,
    maxLight: 26,
    heat: 0,
    score: 0,
    chain: 0,
    bestChainRun: 0,
    binds: 0,
    letters: [],
    ribbon: [],
    edicts: [],
    edictKey: "",
    breadth: "many",
    prevWord: null,
    aim: -Math.PI / 2,
    aim0: -Math.PI / 2,
    lashCharges: 1,
    lashTime: 0,
    hitstop: 0,
    trauma: 0,
    punch: 0,
    flash: 0,
    flashHue: "gold",
    particles: [],
    floaters: [],
    memories: [],
    message: "",
    messageT: 0,
    hint: null,
    hintT: 0,
    hintArm: 0,
    relics: [],
    offer: null,
    coach: 3,
    runWords: [],
    magnet: 0,
    vowelDrag: 0,
    beat: 1,
    pulse: false,
    reduce: false,
    shake: true,
  };
  refill(world);
  return world;
}

export function poolOf(world) {
  const chars = [];
  let wilds = 0;
  for (const orb of world.letters) {
    if (orb.snared) continue;
    if (orb.ch === "*") wilds++;
    else chars.push(orb.ch);
  }
  for (const slot of world.ribbon) {
    if (slot.wild) wilds++;
    else chars.push(slot.ch);
  }
  return { chars, wilds };
}

function spreadAngle(world, ring) {
  let best = Math.random() * Math.PI * 2;
  let bestDist = -1;
  for (let attempt = 0; attempt < 10; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    let min = 99;
    for (const orb of world.letters) {
      if (orb.ring !== ring) continue;
      min = Math.min(min, Math.abs(wrap(angle - orb.angle)));
    }
    if (min > bestDist) {
      bestDist = min;
      best = angle;
    }
  }
  return best;
}

function pickLetter(world, ring) {
  const wilds = world.letters.some((orb) => orb.ch === "*" && !orb.snared);
  if (ring === 2 && !wilds && Math.random() < 0.09) return "*";
  if (ring === 0) return pickFrom("aeiouaeiouy");
  if (ring === 1) return pickFrom("rrssssttttllnnnnddhhccmmbpfg");
  return pickFrom("kkwvxjrstlnhq");
}

function spawn(world, ring) {
  world.letters.push({
    id: nextId++,
    ch: pickLetter(world, ring),
    ring,
    angle: spreadAngle(world, ring),
    speed: BASE_SPEED[ring],
    snared: false,
    born: world.t,
  });
}

/* now and then a fresh letter arrives gilded: at most one is on the page */
const GILT_CHANCE = 0.35;

export function refill(world) {
  const before = world.letters.length;
  for (let ring = 0; ring < 3; ring = (ring + 1)) {
    while (world.letters.filter((orb) => orb.ring === ring).length < TARGET[ring]) spawn(world, ring);
  }
  const fresh = world.letters.slice(before).filter((orb) => orb.ch !== "*");
  if (fresh.length && !world.letters.some((orb) => orb.gilded) && Math.random() < GILT_CHANCE) {
    fresh[Math.floor(Math.random() * fresh.length)].gilded = true;
  }
}

function inject(world, seed) {
  const mids = world.letters.filter((orb) => orb.ring === 1 && !orb.snared);
  for (let i = 0; i < seed.length && i < mids.length; i++) {
    mids[i].ch = seed[i] ?? "e";
    mids[i].born = world.t;
  }
}

export function ensurePlayable(world) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pool = poolOf(world);
    if (formableWords(pool.chars, pool.wilds).length >= 8) return;
    inject(world, SEEDS[Math.floor(Math.random() * SEEDS.length)] ?? "stone");
  }
}

function applyEdicts(world) {
  const pool = poolOf(world);
  const picked = chooseEdicts({
    chars: pool.chars,
    wilds: pool.wilds,
    prev: world.prevWord,
    heat: world.heat,
    mode: world.mode,
    avoid: world.edictKey,
    used: world.runWords,
  });
  world.edicts = picked.edicts;
  world.edictKey = picked.key;
  world.breadth = picked.breadth;
}

export function startRun(world, mode, coachDone) {
  world.phase = "playing";
  world.mode = mode;
  world.score = 0;
  world.chain = 0;
  world.bestChainRun = 0;
  world.binds = 0;
  world.heat = 0;
  world.light = mode === "calm" ? 26 : 20;
  world.maxLight = 26;
  world.prevWord = null;
  world.ribbon = [];
  world.runWords = [];
  world.memories = [];
  world.floaters = [];
  world.lashCharges = mode === "calm" ? 2 : 1;
  world.lashTime = 0;
  world.hitstop = 0;
  world.particles = [];
  world.trauma = 0;
  world.punch = 0;
  world.flash = 0;
  world.beat = 1;
  world.pulse = false;
  world.magnet = 0;
  world.vowelDrag = 0;
  world.hint = null;
  world.hintT = 0;
  world.hintArm = 0;
  world.relics = [];
  world.offer = null;
  world.letters = [];
  world.coach = coachDone ? 3 : 0;
  world.aim0 = world.aim;
  refill(world);
  ensurePlayable(world);
  if (!coachDone) {
    world.edicts = [{ kind: "any" }];
    world.edictKey = edictKey(world.edicts);
    world.breadth = "many";
    say(world, "The page is lit. Catch a word.");
  } else {
    applyEdicts(world);
    say(world, mode === "calm" ? "Study the margin. Light fades slowly." : "The eclipse is hungry.");
  }
}

export function returnToTitle(world) {
  world.phase = "title";
  world.score = 0;
  world.chain = 0;
  world.runWords = [];
  world.prevWord = null;
  world.memories = [];
  world.ribbon = [];
  world.hint = null;
  world.hintArm = 0;
  world.relics = [];
  world.offer = null;
  world.message = "";
  world.messageT = 0;
  world.lashTime = 0;
  for (const orb of world.letters) orb.snared = false;
  if (world.letters.length < 12) {
    world.letters = [];
    refill(world);
  }
  world.light = 16;
  world.maxLight = 26;
}

export function focusOf(world) {
  const gate = world.lashTime > 0 ? 0.34 : GATE;
  let best = null;
  let bestAbs = gate;
  let signed = 0;
  for (const orb of world.letters) {
    if (orb.snared) continue;
    const delta = wrap(world.aim - orb.angle);
    const abs = Math.abs(delta);
    if (abs < bestAbs) {
      bestAbs = abs;
      best = orb;
      signed = delta;
    }
  }
  if (!best) return null;
  return { orb: best, delta: signed };
}

function burst(world, angle, radius, color, count) {
  const n = world.reduce ? Math.max(1, Math.ceil(count / 3)) : count;
  for (let i = 0; i < n; i++) {
    if (world.particles.length > 170) world.particles.shift();
    const spread = angle + (Math.random() - 0.5) * 0.9;
    const speed = 0.12 + Math.random() * 0.5;
    world.particles.push({
      nx: Math.cos(spread) * radius,
      ny: Math.sin(spread) * radius,
      vx: Math.cos(spread) * speed,
      vy: Math.sin(spread) * speed,
      life: 0.35 + Math.random() * 0.45,
      max: 0.8,
      size: 1.4 + Math.random() * 2.6,
      color,
    });
  }
}

function mote(world) {
  if (world.particles.length > 36) return;
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.12 + Math.random() * 0.8;
  world.particles.push({
    nx: Math.cos(angle) * radius,
    ny: Math.sin(angle) * radius,
    vx: (Math.random() - 0.5) * 0.03,
    vy: -0.02 - Math.random() * 0.04,
    life: 1.6 + Math.random() * 1.4,
    max: 3,
    size: 1.1,
    color: "#8a7b68",
  });
}

function fail(world) {
  world.light = Math.max(0, world.light - (has(world, "ink") ? 0.825 : 1.65));
  if (!world.reduce) world.trauma = Math.min(1, world.trauma + 0.3);
  world.flash = 0.42;
  world.flashHue = "wax";
  world.hitstop = world.reduce ? 0 : 0.05;
  if (world.light <= 0) world.phase = "over";
}

export function trySnare(world, aimed = null) {
  if (world.phase !== "playing") return "idle";
  /* `aimed` is a letter the player tapped straight on; otherwise the one in the beam */
  const focus = aimed && !aimed.snared ? { orb: aimed, delta: wrap(world.aim - aimed.angle) } : focusOf(world);
  if (!focus) {
    say(world, "Nothing is in the beam.");
    return "miss";
  }
  if (world.ribbon.length >= 8) {
    say(world, "The ribbon is full.");
    return "full";
  }
  focus.orb.snared = true;
  const wild = focus.orb.ch === "*";
  const ch = wild ? "a" : focus.orb.ch;
  const perfect = Math.abs(focus.delta) <= PERFECT;
  world.ribbon.push({ orbId: focus.orb.id, ch, wild, perfect, gilded: !!focus.orb.gilded });
  if (world.coach < 2) world.coach = 2;
  if (!wild && VOWELS.includes(ch)) world.magnet = 0.42;
  else world.vowelDrag = 0.48;
  burst(world, focus.orb.angle, RING[focus.orb.ring], perfect ? "#e8a04a" : "#f4ead7", perfect ? 16 : 8);
  if (!world.reduce) world.trauma = Math.min(1, world.trauma + (perfect ? 0.22 : 0.1));
  return perfect ? "perfect" : "ok";
}

/* every way of reading the wild vowels, the current reading first */
function readings(ribbon) {
  let out = [""];
  for (const slot of ribbon) {
    const choices = slot.wild ? [slot.ch, ...[...VOWELS].filter((v) => v !== slot.ch)] : [slot.ch];
    out = out.flatMap((head) => choices.map((ch) => head + ch));
  }
  return out;
}

/* what the ribbon would bind as right now, and whether it would be accepted */
export function judge(world) {
  const written = currentWord(world);
  if (written.length < 3) return { word: written, verdict: written.length ? "short" : "empty" };
  let real = null;
  let used = null;
  for (const word of readings(world.ribbon)) {
    if (!isWord(word)) continue;
    real ??= word;
    if (!edictsMatch(word, world.edicts, world.prevWord)) continue;
    if (!world.runWords.includes(word)) return { word, verdict: "ok" };
    used ??= word;
  }
  if (used) return { word: used, verdict: "used" };
  return real ? { word: real, verdict: "edict" } : { word: written, verdict: "unknown" };
}

function releaseSlot(world, slot) {
  if (!slot) return;
  const orb = world.letters.find((item) => item.id === slot.orbId);
  if (!orb) return;
  orb.snared = false;
  orb.angle = wrap(world.aim + 0.55);
  if (slot.wild) orb.ch = "*";
  orb.born = world.t;
}

export function undoLast(world) {
  if (world.phase !== "playing" || world.ribbon.length === 0) return false;
  releaseSlot(world, world.ribbon.pop());
  return true;
}

export function tossAt(world, index) {
  if (world.phase !== "playing") return;
  const [slot] = world.ribbon.splice(index, 1);
  releaseSlot(world, slot);
}

export function swapSlots(world, i, j) {
  if (i === j || i < 0 || j < 0 || i >= world.ribbon.length || j >= world.ribbon.length) return;
  const tmp = world.ribbon[i];
  world.ribbon[i] = world.ribbon[j];
  world.ribbon[j] = tmp;
}

export function cycleWild(world, index) {
  const slot = world.ribbon[index];
  if (!slot?.wild) return;
  const at = VOWELS.indexOf(slot.ch);
  slot.ch = VOWELS[(at + 1) % VOWELS.length] ?? "a";
}

export function triggerLash(world) {
  if (world.phase !== "playing") return false;
  if (world.lashCharges <= 0) {
    say(world, "No lash left. Resonance restores it.");
    return false;
  }
  world.lashCharges--;
  world.lashTime = 2.2;
  world.flash = 0.28;
  world.flashHue = "gold";
  say(world, "The orbits crystallize.");
  return true;
}

export function triggerHint(world) {
  if (world.phase !== "playing") return false;
  if (world.hint && world.hintT > 0) {
    world.hintT = 8;
    return true;
  }
  if (world.light < 2.2) {
    say(world, "Too dark to read the margin.");
    return false;
  }
  const pool = poolOf(world);
  const word = bestSolution(
    solutionsFor(world.edicts, pool.chars, pool.wilds, world.prevWord).filter((w) => !world.runWords.includes(w)),
  );
  if (!word) {
    say(world, "The margin is blank.");
    ensurePlayable(world);
    return false;
  }
  const cost = hintCost(world);
  if (world.light - cost < HINT_MARGIN) {
    /* the first press only warns; a second one, a moment later, pays */
    if (world.hintArm <= 0) {
      world.hintArm = 3.2;
      say(world, "This whisper would all but snuff the page. Press Hint again to risk it.");
      return false;
    }
    if (world.hintArm > 2.8) return false;
  }
  world.hintArm = 0;
  world.light = Math.max(0, world.light - cost);
  world.hint = word;
  world.hintT = 9;
  say(world, "A whisper rises from the margin.");
  if (world.light <= 0) world.phase = "over";
  return true;
}

export function tryBind(world) {
  if (world.phase !== "playing") return "idle";
  const { word, verdict } = judge(world);
  if (verdict === "empty") return say(world, "Snare a letter first."), "empty";
  if (verdict === "short") return say(world, "Words need at least three letters."), "short";
  if (verdict === "used") return say(world, "That word is already in the margin."), "used";
  if (verdict === "unknown" || verdict === "edict") {
    fail(world);
    say(world, verdict === "unknown" ? "The lexicon doesn't know that word." : "That word ignores the edict.");
    return verdict;
  }

  const reasons = resonanceReasons(word, world.prevWord);
  const chainReasons = reasons.filter((reason) => reason !== "same length");
  const matchedLength = !!world.prevWord && word.length === world.prevWord.length;
  if (world.prevWord) {
    if (chainReasons.length > 0) world.chain += 1;
    else world.chain = has(world, "echo") ? Math.min(3, Math.floor(world.chain / 2)) : 0;
  }
  if (world.chain > world.bestChainRun) world.bestChainRun = world.chain;

  let mult = (1 + world.chain * 0.34) * (world.edicts.length > 1 ? 1.48 : 1);
  if (matchedLength) mult *= 1.12;
  const perfects = world.ribbon.filter((slot) => slot.perfect).length;
  const gilded = world.ribbon.some((slot) => slot.gilded);
  if (gilded) mult *= 1.15;
  if (has(world, "long") && word.length >= 6) mult *= 1.2;
  const gained = Math.round((word.length * 120 + perfects * (has(world, "gilt") ? 90 : 50)) * mult);
  world.score += gained;
  world.binds += 1;
  world.heat = world.mode === "calm" ? world.binds * 0.16 : world.binds * 0.4;
  const lightGain = 3.15 + word.length * 0.5 + Math.min(world.chain, 8) * 0.28 + (gilded ? 1 : 0);
  world.light = Math.min(world.maxLight, world.light + lightGain);
  world.runWords.push(word);
  world.memories.push({ word, angle: world.aim, hot: chainReasons.length > 0 });
  if (world.memories.length > 6) world.memories.shift();

  let granted = false;
  if (chainReasons.length > 0 && world.chain > 0 && world.chain % 3 === 0 && world.lashCharges < (has(world, "lash") ? 3 : 2)) {
    world.lashCharges++;
    granted = true;
  }

  const bits = [...chainReasons];
  if (matchedLength) bits.push("matched length");
  if (gilded) bits.push("gilded");
  if (!world.prevWord) say(world, `${word} · +${gained}`);
  else if (granted) say(world, `Resonance · ${bits.join(", ")} · lash restored · +${gained}`);
  else if (chainReasons.length > 0) say(world, `Resonance · ${bits.join(", ")} · +${gained}`);
  else say(world, `${word} · resonance breaks · +${gained}`);

  world.prevWord = word;
  world.floaters.push({ text: `+${gained}`, life: 1.15, max: 1.15, hot: chainReasons.length > 0 });
  burst(world, world.aim, 0.2, "#e8a04a", 28);
  if (!world.reduce) world.trauma = Math.min(1, world.trauma + (chainReasons.length ? 0.55 : 0.36));
  world.punch = 1;
  world.flash = chainReasons.length ? 0.5 : 0.32;
  world.flashHue = "gold";
  world.hitstop = world.reduce ? 0.02 : 0.09;
  world.hint = null;
  world.hintT = 0;
  world.hintArm = 0;
  world.coach = 3;

  world.letters = world.letters.filter((orb) => !orb.snared);
  world.ribbon = [];
  refill(world);
  ensurePlayable(world);
  applyEdicts(world);
  if (world.binds % RELIC_EVERY === 0) offerRelics(world);
  return "ok";
}

function offerRelics(world) {
  const left = RELICS.filter((relic) => !has(world, relic.id)).map((relic) => relic.id);
  if (!left.length) return;
  const offer = [];
  while (offer.length < 2 && left.length) offer.push(...left.splice(Math.floor(Math.random() * left.length), 1));
  world.offer = offer;
  world.phase = "relic";
}

export function takeRelic(world, index) {
  const id = world.offer?.[index];
  if (world.phase !== "relic" || !id) return false;
  world.relics.push(id);
  world.offer = null;
  world.phase = "playing";
  if (id === "wick") {
    world.maxLight += 6;
    world.light = Math.min(world.maxLight, world.light + 6);
  }
  if (id === "lash") world.lashCharges = Math.min(3, world.lashCharges + 1);
  say(world, `${RELICS.find((relic) => relic.id === id).name} is yours.`);
  return true;
}

/* letters of one ring never sit on top of each other (the magnet and returned tiles would pile them up) */
const GAP = [0.44, 0.28, 0.21];
function spread(world, dt) {
  const letters = world.letters;
  for (let i = 0; i < letters.length; i++) {
    for (let j = i + 1; j < letters.length; j++) {
      const a = letters[i], b = letters[j];
      if (a.ring !== b.ring || a.snared || b.snared) continue;
      const delta = wrap(b.angle - a.angle);
      const short = GAP[a.ring] - Math.abs(delta);
      if (short <= 0) continue;
      const push = Math.min(short / 2, 1.6 * dt) * (delta < 0 ? -1 : 1);
      a.angle = wrap(a.angle - push);
      b.angle = wrap(b.angle + push);
    }
  }
}

export function step(world, dt) {
  if (world.phase === "paused") return;
  world.t += dt;
  world.trauma = Math.max(0, world.trauma - dt * (world.reduce ? 3.2 : 1.55));
  world.punch = Math.max(0, world.punch - dt * 2.5);
  world.flash = Math.max(0, world.flash - dt * 1.7);
  if (world.messageT > 0) world.messageT = Math.max(0, world.messageT - dt);
  if (world.hintT > 0) world.hintT = Math.max(0, world.hintT - dt);
  if (world.hintArm > 0) world.hintArm = Math.max(0, world.hintArm - dt);

  for (const particle of world.particles) {
    particle.life -= dt;
    particle.nx += particle.vx * dt;
    particle.ny += particle.vy * dt;
  }
  if (world.particles.some((particle) => particle.life <= 0)) {
    world.particles = world.particles.filter((particle) => particle.life > 0);
  }
  for (const floater of world.floaters) floater.life -= dt;
  if (world.floaters.some((floater) => floater.life <= 0)) {
    world.floaters = world.floaters.filter((floater) => floater.life > 0);
  }

  /* the eclipse waits while a relic is chosen */
  if (world.phase === "relic") return;

  if (world.lashTime <= 0) spread(world, dt);

  if (world.phase === "title" || world.phase === "codex") {
    for (const orb of world.letters) orb.angle = wrap(orb.angle + orb.speed * dt * 0.42);
    if (Math.random() < dt * 5) mote(world);
    return;
  }

  if (world.phase === "over") {
    for (const orb of world.letters) if (!orb.snared) orb.angle = wrap(orb.angle + orb.speed * dt * 0.12);
    return;
  }

  let sim = dt;
  if (world.hitstop > 0) {
    world.hitstop -= dt;
    sim = 0;
  }

  if (world.coach === 0 && Math.abs(wrap(world.aim - world.aim0)) > 0.22) world.coach = 1;

  if (sim > 0) {
    if (world.lashTime > 0) world.lashTime = Math.max(0, world.lashTime - sim);
    else {
      for (const orb of world.letters) {
        if (orb.snared) continue;
        const drag = world.vowelDrag > 0 && orb.ring === 0 ? 0.38 : 1;
        orb.angle = wrap(orb.angle + orb.speed * drag * sim);
      }
    }
    if (world.magnet > 0) {
      world.magnet -= sim;
      if (world.lashTime <= 0) {
        for (const orb of world.letters) {
          if (orb.snared) continue;
          const delta = wrap(world.aim - orb.angle);
          if (Math.abs(delta) < 1) orb.angle = wrap(orb.angle + Math.sign(delta) * 1.15 * sim);
        }
      }
    }
    if (world.vowelDrag > 0) world.vowelDrag = Math.max(0, world.vowelDrag - sim);

    const calm = world.mode === "calm" ? 0.5 : 1;
    const tutor = world.coach < 3 ? 0.3 : 1;
    const rate = (0.66 + world.heat * 0.105) * calm * tutor * (has(world, "water") ? 0.9 : 1) * (1 + world.relics.length * RELIC_HUNGER);
    world.light -= rate * sim;
    if (world.light <= 0) {
      world.light = 0;
      world.phase = "over";
      say(world, "The eclipse closes.");
    }
  }

  if (world.phase === "playing" && world.light > 0 && world.light < 6) {
    world.beat -= dt;
    if (world.beat <= 0) {
      world.beat = world.light < 3 ? 0.52 : 0.86;
      world.pulse = true;
    }
  }

  if (Math.random() < dt * 7) mote(world);
}

export function currentWord(world) {
  return world.ribbon.map((slot) => slot.ch).join("");
}

export function breadthLabel(breadth, edicts) {
  if (edicts.length === 0 || edicts[0]?.kind === "any") return null;
  if (breadth === "few") return "Few bindings exist";
  if (breadth === "some") return "A handful of bindings";
  return "Many bindings";
}
