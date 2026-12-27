import { CATEGORY_LIST } from "./categories.js";
import { COMMON, MORE } from "./words.js";

const ORDER = [];
const COMMON_SET = new Set();
function take(word) {
  if (!/^[a-z]{3,8}$/.test(word) || COMMON_SET.has(word)) return;
  COMMON_SET.add(word);
  ORDER.push(word);
}
for (const word of COMMON.split(" ")) take(word);
for (const list of Object.values(CATEGORY_LIST)) for (const word of list) take(word);
const MORE_SET = new Set(MORE.split(" "));
const known = (word) => COMMON_SET.has(word) || MORE_SET.has(word);

const RANK = new Map();
ORDER.forEach((word, index) => RANK.set(word, index));

/* dictionaries list "cat", not "cats": plurals of any word, and -ed / -ing of everyday words, count too */
function singulars(word) {
  const out = [];
  if (word.endsWith("s") && !word.endsWith("ss")) out.push(word.slice(0, -1));
  if (/(s|x|z|ch|sh|o)es$/.test(word)) out.push(word.slice(0, -2));
  if (word.endsWith("ies")) out.push(word.slice(0, -3) + "y");
  return out.filter((w) => w.length >= 3);
}
function stems(word) {
  const end = word.endsWith("ed") ? 2 : word.endsWith("ing") ? 3 : 0;
  if (!end) return [];
  const root = word.slice(0, -end);
  const out = [root, root + "e"];
  if (root.length > 2 && root.at(-1) === root.at(-2)) out.push(root.slice(0, -1));
  if (root.endsWith("i")) out.push(root.slice(0, -1) + "y");
  return out.filter((w) => w.length >= 3);
}
export function isWord(word) {
  if (!/^[a-z]{3,8}$/.test(word)) return false;
  return known(word) || singulars(word).some(known) || stems(word).some((w) => COMMON_SET.has(w));
}

/** Longer, more reliable spelling-rhymes first so they win over short tails. */
const ENDINGS = ("aught ought ight ound oon oom ool ook ake ale ame ane ate ail ain air ell ice ide ile ine ire ink ank unk " +
  "ock old ore orn eet eep eed eam ack ash ick ill ish ing ust ush ess ent end est og ug ip un ay oy ew").split(" ");
/* words whose spelling promises a rhyme their sound does not keep */
const ODD = new Set(("eight weight freight height sleight straight laugh draught wash squash quash said plaid again " +
  "police office notice justice service practice machine engine marine routine famine genuine give live " +
  "work fork word lord sword pint aisle isle chocolate climate private senate pirate palate " +
  "forest modest honest interest sew quay").split(" "));
const RHYMES = new Map();
export function rhymeKey(word) {
  let key = RHYMES.get(word);
  if (key !== undefined) return key;
  key = ODD.has(word) ? null : ENDINGS.find((end) => word.length > end.length && word.endsWith(end)) ?? null;
  RHYMES.set(word, key);
  return key;
}

const CUE = new Map();
for (const word of ORDER) {
  const key = rhymeKey(word);
  if (key && !CUE.has(key)) CUE.set(key, word);
}

export const frequencyRank = (word) => RANK.get(word) ?? 1_000_000;
export const DICT = ORDER;

export function rhymeCue(key, avoid) {
  if (avoid) for (const word of ORDER) if (rhymeKey(word) === key && !avoid.has(word)) return word;
  return CUE.get(key) ?? key;
}

const CAT_SETS = {};
for (const [cat, list] of Object.entries(CATEGORY_LIST)) CAT_SETS[cat] = new Set(list);
export function inCategory(word, cat) {
  return CAT_SETS[cat].has(word) || singulars(word).some((w) => CAT_SETS[cat].has(w));
}
