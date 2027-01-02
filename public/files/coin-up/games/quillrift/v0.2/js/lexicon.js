import { CATEGORY_LIST } from "./categories.js";
import { COMMON, MORE } from "./words.js";

const ORDER = [];
const COMMON_SET = new Set();
/* names of people and places that the word lists carry, and that are not also ordinary words:
   never accepted, never whispered ("frank", "bill", "turkey" and "olive" are words too, so they stay) */
const NAMES = new Set((
  "james frances dolores bess angeles holmes barnes niles hayes wilkes forbes achilles " +
  "mary paris york london boston oliver hans orleans lester jared ernest lars gladys marcos " +
  "jenkins stevens simmons davies ewing perkins fraser forrest walters reeves yates swilkes " +
  "rogers greer cher morales ferris everest midlands soviets acer ther ares gras " +
  "ben henry tony jane german russia japan swiss turk canada colorado montana dakota michigan bali geneva " +
  "warsaw iceland morocco atlantic pacific broadway neal shaw caroline rita maya sammy willie marco graham travis " +
  "colin spencer seth franklin benny troy rex barney walt satan peggy collins stella alison benjamin morris phoebe " +
  "rodney ana lin kirk pedro chang irene pablo florence manny cassie willy marc blair fletcher elaine otto sophia " +
  "sal rio peg easter napoleon amelia lionel marcel gilbert dexter chester brett gemma tammy cyrus milo lori abigail " +
  "brent ethel yale alf norma dalton timothy mina abu madeline allan cora alma cain tory ginny lambert kerry colleen " +
  "samson rufus barton benedict kiki chico roxy minnie dixie bennet davy tamara sabine apache fay ambrose amir celeste " +
  "lai kodak scotia joe june donna vincent steven jordan betty lewis ross beth nancy ralph cole amy " +
  "kim jeff dan anna eric san pete maria jerry alan walter laura lucy emma jenny carl rick luke ted kyle clark blake " +
  "morgan barry molly hank john george david michael william robert richard thomas susan sarah"
).split(" "));
/* ordinary words the word list's filter threw out for their first letters; accepted, never whispered */
const RESTORED = "cocked cocker cocking cocky titer japer japing dicker dicky fager chinked spicer spicing retarder".split(" ");
/* real words a player may bind, which the game never puts forward itself */
const HUSHED = new Set(("prick anal butt boob nipple crap bugger orgy horny sperm suck titties panties thong pimp douche " +
  "crotch poop pee virgin slave heroin cocaine suicide puss pussy turd randy erection screwed").split(" "));
function take(word) {
  if (!/^[a-z]{3,8}$/.test(word) || NAMES.has(word) || COMMON_SET.has(word)) return;
  COMMON_SET.add(word);
  ORDER.push(word);
}
for (const word of COMMON.split(" ")) take(word);
for (const list of Object.values(CATEGORY_LIST)) for (const word of list) take(word);
/* everyday words the two lists missed; at the end, so they never count as common ones for an edict */
for (const word of "box hang fax zap zit pixel spicy spiced ageing bused busing whys".split(" ")) take(word);
const MORE_SET = new Set(MORE.split(" "));
for (const word of RESTORED) MORE_SET.add(word);
for (const word of NAMES) MORE_SET.delete(word);
const known = (word) => COMMON_SET.has(word) || MORE_SET.has(word);

const RANK = new Map();
ORDER.forEach((word, index) => RANK.set(word, index));

/* dictionaries list "cat", not "cats": plurals of any word, and -ed / -ing of everyday words, count too */
function singulars(word) {
  const out = [];
  /* not "boxs" or "citys": those take -es and -ies */
  if (word.endsWith("s") && !word.endsWith("ss") && !/(x|sh|[^aeiou]y)s$/.test(word)) out.push(word.slice(0, -1));
  if (/(s|x|z|ch|sh|o)es$/.test(word)) out.push(word.slice(0, -2));
  if (word.endsWith("zzes")) out.push(word.slice(0, -3));
  if (word.endsWith("ies")) out.push(word.slice(0, -3) + "y");
  return out.filter((w) => w.length >= 3);
}
/* the everyday words a spelling of -ed / -ing can honestly come from: "run" doubles (not "runing"),
   "make" drops its e (not "makeing"), "try" turns to i only before -ed */
const SHORT = /^(qu|[^aeiouq])*[aeiou][^aeiouwxy]$/;
const DOUBLES = /(qu|[^aeiou])[aeiou][^aeiouwxy]$/;
/* no "goed", "maked" or "runned" */
const IRREGULAR = new Set(("begin bite bleed blow break bring build buy catch choose cling come creep cut deal dig draw drink drive eat " +
  "fall feed feel fight find flee fling freeze get give go grind grow hear hit hold hurt keep know lay lend let lose make " +
  "meet ride rise run say see seek sell send set shake shoot shut sing sink sit sleep slide speak spend spin split spread " +
  "stand steal sting stink strike swear sweep swim swing take teach tell think throw understand wear weep win write").split(" "));
const NOT_VERBS = new Set("the thee and that this what with they she his her him who how there here them than then you are was our not yes has had".split(" "));
function stems(word) {
  const end = word.endsWith("ed") ? 2 : word.endsWith("ing") ? 3 : 0;
  if (!end) return [];
  const root = word.slice(0, -end);
  const out = [];
  if (root.endsWith("e") ? end === 3 && /(ee|oe|ye)$/.test(root) : !SHORT.test(root)) out.push(root);
  if (end === 2 || !/[eioy]$/.test(root)) out.push(root + "e");
  if (root.at(-1) === root.at(-2) && DOUBLES.test(root.slice(0, -1))) out.push(root.slice(0, -1));
  if (end === 2 && /[^aeiou]i$/.test(root)) out.push(root.slice(0, -1) + "y");
  return out.filter((w) => w.length >= 3 && !NOT_VERBS.has(w) && !(end === 2 && IRREGULAR.has(w)));
}
/* words with no plural: no "thes", "ands", "onlies" or "wents" (a listed word such as "others" still counts) */
const NO_PLURAL = new Set(("the and that this with for are was were been being his her hers him she they them their theirs " +
  "who whom whose how why when then than there here where what which have has had did does from into onto upon very " +
  "just only also ever never both such each much more most some many few any our your you its can could may shall " +
  "should will would ought nor but yet not too own went took gave came told knew felt thought " +
  "because until since about above below under over between among through during without within against toward " +
  "every another either neither none myself itself himself yeah okay quite rather really maybe perhaps").split(" "));
/* these do have honest plurals ("cans", "wills", "overs", "yeahs") */
for (const word of ["can", "will", "may", "over", "under", "none", "yeah"]) NO_PLURAL.delete(word);
const pluralOf = (single) => known(single) && !NO_PLURAL.has(single) &&
  !(single.endsWith("ed") && stems(single).some((w) => COMMON_SET.has(w)));

export function isWord(word) {
  if (!/^[a-z]{3,8}$/.test(word) || NAMES.has(word)) return false;
  return known(word) || singulars(word).some(pluralOf) || stems(word).some((w) => COMMON_SET.has(w));
}

/* may the game itself show this word, as a whisper or a rhyme cue? */
export const speakable = (word) => !HUSHED.has(word) && !singulars(word).some((w) => HUSHED.has(w));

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
  if (key && !CUE.has(key) && speakable(word)) CUE.set(key, word);
}

export const frequencyRank = (word) => RANK.get(word) ?? 1_000_000;
export const DICT = ORDER;

export function rhymeCue(key, avoid) {
  if (avoid) for (const word of ORDER) if (rhymeKey(word) === key && !avoid.has(word) && speakable(word)) return word;
  return CUE.get(key) ?? key;
}

const CAT_SETS = {};
for (const [cat, list] of Object.entries(CATEGORY_LIST)) CAT_SETS[cat] = new Set(list);
export function inCategory(word, cat) {
  return CAT_SETS[cat].has(word) || singulars(word).some((w) => CAT_SETS[cat].has(w));
}
