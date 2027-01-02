import { CATEGORY_LABEL, } from "./categories.js";
import { DICT, frequencyRank, inCategory, rhymeCue, rhymeKey, speakable } from "./lexicon.js";

const NUM = ["", "", "", "Three", "Four", "Five", "Six", "Seven", "Eight"];

export function edictLabel(edict) {
  switch (edict.kind) {
    case "any":
      return "Any real word";
    case "length":
      return `${NUM[edict.n] ?? edict.n} letters`;
    case "starts":
      return `Begins with ${edict.ch.toUpperCase()}`;
    case "ends":
      return `Ends with ${edict.ch.toUpperCase()}`;
    case "contains":
      return `Contains ${edict.ch.toUpperCase()}`;
    case "rhyme":
      return `Rhymes with ${edict.cue}`;
    case "unique":
      return "No letter twice";
    case "vowels":
      return "At least two vowels";
    case "suffix":
      return `Ends in -${edict.suf}`;
    case "category":
      return CATEGORY_LABEL[edict.cat];
    case "share":
      return `Echoes ${edict.n} letters of ${edict.with}`;
    case "double":
      return "A doubled letter";
    case "without":
      return `No letter ${edict.ch.toUpperCase()}`;
    case "tail":
      return `Begins with ${edict.ch.toUpperCase()}, where ${edict.of} ended`;
    case "least":
      return `${NUM[edict.n] ?? edict.n} letters or more`;
  }
}

export function edictKey(edicts) {
  return edicts.map((edict) => edictLabel(edict)).join(" + ");
}

function vowelCount(word) {
  let n = 0;
  for (const ch of word) if (ch === "a" || ch === "e" || ch === "i" || ch === "o" || ch === "u") n++;
  return n;
}

function uniqueLetters(word) {
  const seen = new Set();
  for (const ch of word) {
    if (seen.has(ch)) return false;
    seen.add(ch);
  }
  return true;
}

export function sharedLetters(a, b) {
  const left = new Set(a);
  let n = 0;
  const right = new Set(b);
  for (const ch of right) if (left.has(ch)) n++;
  return n;
}

export function edictsMatch(word, edicts, prev) {
  for (const edict of edicts) {
    switch (edict.kind) {
      case "any":
        break;
      case "length":
        if (word.length !== edict.n) return false;
        break;
      case "starts":
        if (!word.startsWith(edict.ch)) return false;
        break;
      case "ends":
        if (!word.endsWith(edict.ch)) return false;
        break;
      case "contains":
        if (!word.includes(edict.ch)) return false;
        break;
      case "rhyme":
        if (rhymeKey(word) !== edict.key) return false;
        break;
      case "unique":
        if (!uniqueLetters(word)) return false;
        break;
      case "vowels":
        if (vowelCount(word) < edict.min) return false;
        break;
      case "suffix":
        if (word.length < edict.suf.length + 2 || !word.endsWith(edict.suf)) return false;
        break;
      case "category":
        if (!inCategory(word, edict.cat)) return false;
        break;
      case "share":
        if (!prev || sharedLetters(word, edict.with) < edict.n) return false;
        break;
      case "double":
        if (!/(.)\1/.test(word)) return false;
        break;
      case "without":
        if (word.includes(edict.ch)) return false;
        break;
      case "tail":
        if (!word.startsWith(edict.ch)) return false;
        break;
      case "least":
        if (word.length < edict.n) return false;
        break;
    }
  }
  return true;
}

export function canSpell(word, counts, wilds) {
  let wild = wilds;
  const need = new Int16Array(26);
  for (let i = 0; i < word.length; i++) {
    const code = word.charCodeAt(i) - 97;
    if (code < 0 || code > 25) return false;
    need[code]++;
  }
  for (let i = 0; i < 26; i++) {
    if (need[i] <= counts[i]) continue;
    const deficit = need[i] - counts[i];
    const ch = String.fromCharCode(97 + i);
    if (ch === "a" || ch === "e" || ch === "i" || ch === "o" || ch === "u") {
      if (wild < deficit) return false;
      wild -= deficit;
    } else return false;
  }
  return true;
}

export function tally(chars) {
  const counts = new Int16Array(26);
  for (const ch of chars) {
    const code = ch.charCodeAt(0) - 97;
    if (code >= 0 && code < 26) counts[code]++;
  }
  return counts;
}

export function formableWords(chars, wilds) {
  const counts = tally(chars);
  const total = chars.length + wilds;
  const out = [];
  for (const word of DICT) {
    if (word.length > total) continue;
    if (canSpell(word, counts, wilds)) out.push(word);
  }
  return out;
}

export function breadthOf(count) {
  if (count <= 5) return "few";
  if (count <= 16) return "some";
  return "many";
}

function filterMatch(words, edicts, prev) {
  const out = [];
  for (const word of words) if (edictsMatch(word, edicts, prev)) out.push(word);
  return out;
}

const everyday = (word) => frequencyRank(word) < 5000 && speakable(word);

const NEWER = new Set(["double", "without", "tail", "least"]);

function sweet(count) {
  if (count < 2) return 0;
  if (count <= 12) return 4;
  if (count <= 24) return 1.6;
  if (count <= 60) return 0.45;
  return 0.12;
}

export function chooseEdicts(opts

 ) {
  const used = new Set(opts.used ?? []);
  const words = formableWords(opts.chars, opts.wilds).filter((word) => !used.has(word));
  const prev = opts.prev;
  const calm = opts.mode === "calm";
  const spiceCap = calm ? 1 : opts.heat < 1.4 ? 2 : 4;
  const candidates = [];

  const push = (edicts, spice) => {
    if (spice > spiceCap) return;
    const key = edictKey(edicts);
    if (key === opts.avoid) return;
    const solutions = filterMatch(words, edicts, prev);
    /* at least two answers, and one of them an everyday word */
    const fair = solutions.length >= 2 && solutions.some(everyday);
    if (!fair && !(edicts.length === 1 && edicts[0].kind === "any" && solutions.length >= 1)) return;
    candidates.push({ edicts, solutions, spice });
  };

  if (words.length >= 1) push([{ kind: "any" }], 0);

  for (let n = 3; n <= 8; n++) push([{ kind: "length", n }], 1);

  const present = new Set(opts.chars);
  if (opts.wilds > 0) {
    present.add("a");
    present.add("e");
    present.add("i");
    present.add("o");
    present.add("u");
  }
  for (const ch of present) {
    push([{ kind: "starts", ch }], 1);
    push([{ kind: "ends", ch }], 1);
    push([{ kind: "contains", ch }], 1);
  }

  push([{ kind: "unique" }], 2);
  push([{ kind: "vowels", min: 2 }], 2);
  for (const suf of ["ing", "ed", "er", "ly"]) push([{ kind: "suffix", suf }], 2);

  if (prev && prev.length >= 3) push([{ kind: "share", n: 2, with: prev }], 3);

  push([{ kind: "double" }], 2);
  push([{ kind: "least", n: 5 }], 2);
  /* one common letter struck out, so it is a real constraint without being a wall */
  const struck = ["e", "a", "s", "t", "o", "r"].filter((ch) => present.has(ch));
  if (struck.length) push([{ kind: "without", ch: struck[Math.floor(Math.random() * struck.length)] }], 2);
  if (prev) push([{ kind: "tail", ch: prev.at(-1), of: prev }], 3);

  const byRhyme = new Map();
  for (const word of words) {
    const key = rhymeKey(word);
    if (!key) continue;
    const list = byRhyme.get(key);
    if (list) list.push(word);
    else byRhyme.set(key, [word]);
  }
  for (const [key, group] of byRhyme) {
    if (group.length < 2 || group.length > 18) continue;
    const cue = rhymeCue(key, new Set(group));
    push([{ kind: "rhyme", key, cue }], 3);
  }

  const cats = ["animal", "color", "weather", "body", "motion", "feeling", "kitchen"];
  for (const cat of cats) push([{ kind: "category", cat }], 3);

  const usable = candidates.filter((candidate) => candidate.edicts[0].kind !== "any" || candidates.length === 1);
  const pool = usable.length > 0 ? usable : candidates;

  const picked = weighted(pool, (candidate) => {
    const open = sweet(candidate.solutions.length);
    const heatBias = 1 + candidate.spice * (calm ? 0 : opts.heat * 0.18);
    const calmBias = calm && candidate.spice <= 1 ? 1.8 : 1;
    /* the newer edicts are lifted so that a run actually meets them */
    const fresh = NEWER.has(candidate.edicts[0].kind) ? 2.5 : 1;
    return open * heatBias * calmBias * fresh;
  });

  let edicts = picked?.edicts ?? [{ kind: "any" }];
  let solutions = picked?.solutions ?? words;

  const wantPair = !calm && opts.heat >= 2.3 && edicts.length === 1 && edicts[0].kind !== "any" && Math.random() < 0.62;
  if (wantPair && picked) {
    const partners = pool.filter((candidate) => {
      if (candidate.edicts.length !== 1) return false;
      if (candidate.edicts[0].kind === "any") return false;
      if (candidate.edicts[0].kind === edicts[0].kind) return false;
      return true;
    });
    let best = null;
    let bestScore = 0;
    for (const partner of partners) {
      const combined = [edicts[0], partner.edicts[0]];
      const both = filterMatch(words, combined, prev);
      const min = opts.heat >= 5 ? 1 : 2;
      if (both.length < min || !both.some(everyday)) continue;
      const score = sweet(both.length) * (1 + partner.spice);
      if (score > bestScore) {
        bestScore = score;
        best = { edicts: combined, solutions: both, spice: picked.spice + partner.spice };
      }
    }
    if (best && Math.random() < 0.85) {
      edicts = best.edicts;
      solutions = best.solutions;
    }
  }

  if (edicts.length === 0) edicts = [{ kind: "any" }];
  if (solutions.length === 0 && words.length > 0) {
    edicts = [{ kind: "any" }];
    solutions = words;
  }

  return { edicts, breadth: breadthOf(solutions.length || words.length), key: edictKey(edicts) };
}

export function bestSolution(words) {
  words = words.filter(speakable);
  if (words.length === 0) return null;
  let best = words[0];
  let bestRank = frequencyRank(best) + best.length * 80;
  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const rank = frequencyRank(word) + word.length * 80;
    if (rank < bestRank) {
      best = word;
      bestRank = rank;
    }
  }
  return best;
}

export function solutionsFor(
  edicts,
  chars,
  wilds,
  prev,
) {
  return filterMatch(formableWords(chars, wilds), [...edicts], prev);
}

function weighted (items, weight) {
  if (items.length === 0) return null;
  let total = 0;
  const weights = items.map((item) => {
    const value = Math.max(0, weight(item));
    total += value;
    return value;
  });
  if (total <= 0) return items[0];
  let roll = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function resonanceReasons(word, prev) {
  if (!prev) return [];
  const reasons = [];
  const a = rhymeKey(word);
  const b = rhymeKey(prev);
  if (a && a === b) reasons.push("it rhymes");
  if (word[0] === prev[0]) reasons.push("it alliterates");
  if (word.length === prev.length) reasons.push("same length");
  if (sharedLetters(word, prev) >= 2) reasons.push("letters echo");
  return reasons;
}
