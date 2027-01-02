import { playBind, playFail, playHeartbeat, playLash, playReady, playSnare, resumeAudio, setMuted, suspendAudio, unlockAudio } from "./audio.js";
import { orbAt, paint } from "./draw.js";
import { bestSolution, edictLabel, solutionsFor } from "./edicts.js";
import { RELICS, relicById } from "./relics.js";
import { loadSave, rememberRun, writeSave } from "./save.js";
import {
  breadthLabel, createWorld, cycleWild, judge, poolOf, returnToTitle, startRun, step, swapSlots, tossAt,
  takeRelic, triggerHint, triggerLash, tryBind, trySnare, undoLast, wrap,
} from "./sim.js";
import { drawSplash } from "./splash.js";

const $ = (id) => document.getElementById(id);
const app = $("app");
const canvas = $("field");
const ctx = canvas.getContext("2d");
const coarse = matchMedia("(pointer: coarse)").matches;

let save = loadSave();
const world = createWorld();
world.shake = save.shake;
world.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
setMuted(!save.sound);

let recorded = true;      /* false while there is a run still to be written into the codex */
let newBest = false;
let bestBefore = 0;       /* the best as it stood when this run began */
let overAt = 0;
let relicAt = 0;
let rules = false;       /* the codex shows the rules page, not the words */
let demo = null;
let idle = 0;
let tut = null;

/* ---------- actions ---------- */
const playing = () => world.phase === "playing" && !demo;
function snare(aimed) {
  if (!playing()) return;
  const r = trySnare(world, aimed);
  if (r === "perfect") playSnare(true);
  else if (r === "ok") playSnare(false);
  else if (r === "miss" || r === "full") playFail();
}
function bind() {
  if (!playing()) return;
  const before = world.chain;
  const r = tryBind(world);
  if (r === "ok") playBind(world.chain > before || world.chain > 0);
  else if (r === "unknown" || r === "edict" || r === "used") playFail();
}
const undo = () => { if (playing()) undoLast(world); };
const lash = () => { if (playing() && triggerLash(world)) playLash(); };
const hint = () => { if (playing()) triggerHint(world); };

/* a finger or key still busy binding as the offer appears must not choose for the player */
const settled = () => performance.now() - relicAt > 700;
function pick(i) {
  if (settled() && !demo && takeRelic(world, i)) playReady();
}

/* write the run into the codex as it stands; safe to repeat */
function keep() {
  if (!recorded) save = rememberRun(save, world.mode, world.runWords, world.score, world.bestChainRun);
}
function record() {
  if (recorded) return;
  newBest = world.score > bestBefore;
  keep();
  recorded = true;
}
function start(mode) {
  if (!save.tutorialSeen) return openTutorial(() => start(mode));
  unlockAudio();
  stopDemo();
  startRun(world, mode, save.coachDone);
  recorded = false;
  newBest = false;
  bestBefore = mode === "calm" ? save.bestCalm : save.best;
}
function pause() {
  if (playing()) world.phase = "paused";
}
function resume() {
  if (world.phase === "paused") world.phase = "playing";
}
function toTitle() {
  record();
  returnToTitle(world);
  idle = 0;
}
function setSound(on) {
  if (on) unlockAudio();
  setMuted(!on);
  save = { ...save, sound: on };
  writeSave(save);
}

/* ---------- tutorial and help ---------- */
const letter = (ch, cls = "") => `<span class="tile ${cls}">${ch}</span>`;
const TUT = [
  ["Aim the quill", `<svg viewBox="0 0 120 84" fill="none" stroke="#b3a28c"><circle cx="60" cy="42" r="18"/><circle cx="60" cy="42" r="38"/><path d="M60 42 108 14" stroke="#e8a04a" stroke-width="3"/><circle cx="92" cy="23" r="9" fill="#2c241c" stroke="#e8a04a"/></svg>`,
    () => coarse ? "Letters circle the eclipse. Tap a letter to snare it, or drag to swing the beam and press Snare."
      : "Letters circle the eclipse. Aim the beam with the mouse or ← → and snare with Space, or click a letter. A dead-centre snare scores extra."],
  ["Bind a word", letter("R") + letter("A") + letter("I", "perfect") + letter("N"),
    () => `Spell a real English word of 3 to 8 letters that obeys the edict, then ${coarse ? "press Bind" : "press Enter"}. Tap a tile to send it back, drag tiles to reorder. A ✶ is a wild vowel.`],
  ["Hold off the eclipse", `<svg viewBox="0 0 120 84"><circle cx="60" cy="42" r="30" fill="#f4ead7"/><circle cx="76" cy="38" r="28" fill="#1a120e"/><circle cx="60" cy="42" r="33" fill="none" stroke="#e8a04a" stroke-width="2"/></svg>`,
    () => "The page light drains. Words restore it; a word the edict or the lexicon refuses costs some. No word counts twice in a run."],
  ["Kindle resonance", letter("S") + letter("T", "perfect") + letter("O", "perfect") + letter("N") + letter("E"),
    () => `Follow a word with one that rhymes, starts alike or shares letters: the chain multiplies your score. Lash freezes the orbits; Hint whispers a word for a little light.${coarse ? "" : " Gamepad: stick aims, A snare, RB bind, B return, Y lash, X hint."}`],
  ["Relics and gilt", `<svg viewBox="0 0 120 84" fill="none"><circle cx="60" cy="42" r="26" fill="#ffe08a22" stroke="#ffe08a" stroke-width="3" stroke-dasharray="6 5"/><path d="M60 26 65 37 76 42 65 47 60 58 55 47 44 42 55 37Z" fill="#e8a04a"/></svg>`,
    () => "A gilded letter, ringed in gold, lifts the score of the word that uses it and lights the page a little. Every sixth word, choose one of two relics to keep for the run. The Codex lists every rule and relic."],
];
function openTutorial(then) {
  const wasPlaying = playing();
  pause();
  tut = { i: 0, then: then || null, resume: wasPlaying };
  showTut();
  $("tut").hidden = false;
  $("tutNext").focus({ preventScroll: true });
}
function showTut() {
  const [head, art, text] = TUT[tut.i];
  $("tutStep").textContent = `How to play ${tut.i + 1}/${TUT.length}`;
  $("tutHead").textContent = head;
  $("tutArt").innerHTML = art;
  $("tutText").textContent = text();
  $("tutNext").textContent = tut.i === TUT.length - 1 ? (tut.then ? "Begin" : "Done") : "Next";
  $("tutSkip").textContent = tut.then ? "Skip" : "Close";
}
function closeTutorial() {
  const { then, resume: again } = tut;
  tut = null;
  $("tut").hidden = true;
  if (!save.tutorialSeen) {
    save = { ...save, tutorialSeen: true };
    writeSave(save);
  }
  if (then) then();
  else if (again) resume();
}

/* ---------- attract mode: the orrery plays itself on an idle title ---------- */
function startDemo() {
  startRun(world, "calm", true);
  demo = { word: null, orb: null, wait: 1, t: 0 };
  $("demoTag").hidden = false;
}
function stopDemo() {
  idle = 0;
  if (!demo) return;
  demo = null;
  $("demoTag").hidden = true;
  returnToTitle(world);
}
function runDemo(dt) {
  demo.t += dt;
  if (world.phase === "relic") takeRelic(world, 0);
  world.light = world.maxLight * 0.7;
  if (demo.t > 40) return stopDemo();
  if ((demo.wait -= dt) > 0) return;
  if (!demo.word) {
    const pool = poolOf(world);
    demo.word = bestSolution(solutionsFor(world.edicts, pool.chars, pool.wilds, world.prevWord).filter((w) => !world.runWords.includes(w)));
    if (!demo.word) return stopDemo();
  }
  const have = world.ribbon.length;
  if (have >= demo.word.length) {
    tryBind(world);
    demo.word = null;
    demo.wait = 1.4;
    return;
  }
  if (!demo.orb || demo.orb.snared) {
    const ch = demo.word[have];
    demo.orb = world.letters.find((o) => !o.snared && o.ch === ch) || world.letters.find((o) => !o.snared && o.ch === "*");
    if (!demo.orb) return stopDemo();
  }
  const delta = wrap(demo.orb.angle - world.aim);
  world.aim += Math.sign(delta) * Math.min(Math.abs(delta), 4.5 * dt);
  if (Math.abs(delta) < 0.08) {
    trySnare(world, demo.orb);
    const slot = world.ribbon.at(-1);
    if (slot?.wild) slot.ch = demo.word[have];
    demo.orb = null;
    demo.wait = 0.35;
  }
}

/* ---------- screen ---------- */
const SPEAKER = (on) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z"/>${on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`;
const shown = {};
/* touch the page only when something changed */
function set(key, value, apply) {
  if (shown[key] === value) return;
  shown[key] = value;
  apply(value);
}
const text = (id, value) => set(id, value, (v) => { $(id).textContent = v; });
const COACH = () => [
  coarse ? "Tap a letter to snare it, or drag to aim and press Snare." : "Aim with the mouse or ← →. Click a letter, or press Space.",
  "A letter in the beam glows. Snare it.",
  "Now spell any real word of three letters or more, and bind it.",
];

const RULES = [
  ["Edicts", ["Each binding must obey the edict shown. Some ask for a length, or a letter at the start, end or middle; a rhyme; a kind of thing; no letter twice; two vowels; a common ending; or letters shared with your last word.",
    "A doubled letter: the same letter twice in a row, as in moon.",
    "No letter: one named letter is struck out.",
    "Where your word ended: begin with the last letter of your last word.",
    "Five letters or more: short words will not do.",
    "Late in a run, two edicts may hold at once, for a richer score."]],
  ["Words", ["Three to eight letters, never twice in a run. Names of people and places do not count unless they are also everyday words."]],
  ["Gilt", ["One letter may arrive ringed in gold. A word that uses it scores 15% more and gives 1 extra light."]],
  ["Whispers", ["Hint costs light. When it would leave the page all but dark, it asks first: press Hint again to pay."]],
  ["Relics", ["Every sixth binding offers two relics; keep one for the run. Each one kept makes the eclipse drain 4% faster.", ...RELICS.map((r) => `${r.name}: ${r.text}`)]],
];
function fillCodex() {
  const box = $("codexWords");
  box.className = rules ? "words rules" : "words";
  box.textContent = "";
  box.scrollTop = 0;
  $("bRules").textContent = rules ? "Words kept" : "Rules and relics";
  if (rules) {
    for (const [head, lines] of RULES) {
      box.append(Object.assign(document.createElement("h3"), { textContent: head }));
      for (const line of lines) box.append(Object.assign(document.createElement("p"), { textContent: line }));
    }
    return;
  }
  if (!save.lexicon.length) box.textContent = "No words bound yet. The margin is blank.";
  for (const w of [...save.lexicon].sort()) box.append(Object.assign(document.createElement("span"), { textContent: w }));
}

function render() {
  const phase = demo ? "title" : world.phase;
  set("phase", phase, (p) => {
    app.dataset.phase = p;
    for (const id of ["codex", "paused", "over", "relic"]) $(id).hidden = p !== id;
    if (p === "relic") {
      relicAt = performance.now();
      $("picks").textContent = "";
      world.offer.forEach((id, i) => {
        const relic = relicById(id);
        const b = Object.assign(document.createElement("button"), { type: "button", className: "btn ghost pick" });
        b.append(Object.assign(document.createElement("b"), { textContent: relic.name }), Object.assign(document.createElement("span"), { textContent: relic.text }));
        b.addEventListener("click", () => { unlockAudio(); pick(i); });
        $("picks").append(b);
      });
    }
    if (p === "paused") $("pausedRelics").textContent = world.relics.length ? `Relics: ${world.relics.map((id) => relicById(id).name).join(", ")}.` : "";
    if (p === "over") {
      overAt = performance.now();
      record();
      $("final").textContent = world.score.toLocaleString("en");
      $("finalLine").textContent = `${newBest ? "New best." : `Best ${(world.mode === "calm" ? save.bestCalm : save.best).toLocaleString("en")}.`} Resonance ${world.bestChainRun}. ${world.runWords.length} bound.`;
      $("runWords").textContent = "";
      for (const w of world.runWords) $("runWords").append(Object.assign(document.createElement("span"), { textContent: w }));
    }
    if (p === "codex") {
      $("codexLine").textContent = `Best ${save.best.toLocaleString("en")} · calm ${save.bestCalm.toLocaleString("en")} · longest resonance ${save.bestChain} · ${save.lexicon.length} words kept`;
      rules = false;
      fillCodex();
    }
    const focus = { codex: "bCodexBack", paused: "bResume" }[p];
    if (focus) $(focus).focus({ preventScroll: true });
    else document.activeElement?.blur?.();
  });
  set("menu", phase === "title" && !demo, (on) => { $("title").hidden = !on; });
  set("record", `${save.best}|${save.bestChain}|${save.lexicon.length}`, () => {
    $("record").textContent = save.best || save.lexicon.length ? `Best ${save.best.toLocaleString("en")} · resonance ${save.bestChain} · ${save.lexicon.length} words kept` : "";
  });
  set("sound", save.sound, (on) => { $("bSound").innerHTML = SPEAKER(on); $("bSound").setAttribute("aria-label", on ? "Mute sound" : "Unmute sound"); });
  set("shake", save.shake, (on) => { $("shake").checked = on; });
  text("hi", `HI ${Math.max(world.mode === "calm" ? save.bestCalm : save.best, demo ? 0 : world.score).toLocaleString("en")}`);
  text("score", world.score.toLocaleString("en"));
  text("chain", world.chain > 0 ? `×${world.chain}` : "");
  if (phase !== "playing" && phase !== "paused" && phase !== "relic") return;
  set("warn", world.hintArm > 0, (armed) => {
    $("bHint").classList.toggle("warn", armed);
    $("bHint").firstChild.textContent = armed ? "Risk it? " : "Hint ";
  });

  const lightPct = Math.round((world.light / world.maxLight) * 100);
  set("light", lightPct, (v) => { $("lightbar").style.width = `${v}%`; $("lightbar").classList.toggle("low", v < 25); });
  set("heat", Math.min(5, Math.round(world.heat / 1.5)), (n) => [...$("heat").children].forEach((d, i) => d.classList.toggle("on", i < n)));
  const labels = world.edicts.map(edictLabel);
  set("edicts", labels.join("|"), () => {
    $("edicts").textContent = "";
    labels.forEach((label, i) => {
      if (i) $("edicts").append(Object.assign(document.createElement("span"), { textContent: "and" }));
      $("edicts").append(Object.assign(document.createElement("b"), { textContent: label }));
    });
  });
  text("breadth", breadthLabel(world.breadth, world.edicts) ?? "");

  const side = world.hint && world.hintT > 0 ? ["Whisper · ", world.hint, "gold"] : world.coach < 3 ? [COACH()[world.coach], "", "coach"] : world.prevWord ? ["Last word ", world.prevWord, ""] : ["", "", ""];
  set("side", side.join("|"), () => {
    const el = $("side");
    el.className = `side ${side[2] === "coach" ? "coach" : ""}`;
    el.textContent = side[0];
    if (side[1]) el.append(Object.assign(document.createElement("em"), { textContent: side[1], className: side[2] }));
  });

  const spelled = world.ribbon.map((s) => s.ch).join("");
  set("spell", `${spelled}|${world.ribbon.map((s) => +s.wild).join("")}|${world.prevWord}|${labels}`, () => {
    const { word, verdict } = judge(world);
    const ready = verdict === "ok";
    /* a wild vowel may be read another way than the tile shows: name the word that Bind will take */
    $("spell").textContent = (ready ? word : spelled) || "—";
    $("spell").className = `spell ${ready ? "ready" : verdict === "edict" || verdict === "used" ? "known" : ""}`;
    set("ready", ready, (r) => { $("bBind").classList.toggle("ready", r); if (r && !demo) playReady(); });
  });
  set("ribbon", world.ribbon.map((s) => `${s.orbId}${s.ch}${s.perfect}${s.gilded}`).join(), () => {
    const el = $("ribbon");
    el.textContent = "";
    if (!world.ribbon.length) el.append(Object.assign(document.createElement("span"), { textContent: "Snare letters to spell.", className: "none" }));
    world.ribbon.forEach((slot, i) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: slot.ch, className: `tile${slot.perfect ? " perfect" : ""}${slot.wild ? " wild" : ""}${slot.gilded ? " gilded" : ""}` });
      b.dataset.slot = i;
      b.setAttribute("aria-label", `${slot.wild ? "Wild vowel" : slot.gilded ? "Gilded letter" : "Letter"} ${slot.ch}`);
      el.append(b);
    });
  });
  text("lash", String(world.lashCharges));
  text("msg", world.messageT > 0 ? world.message : "");
  text("sr", `${world.message} ${labels.join(" and ")}. Score ${world.score}`);
}

/* ---------- the ribbon: tap a tile to send it back (a wild one cycles), drag to reorder, drag down to drop ---------- */
let drag = null;
$("ribbon").addEventListener("pointerdown", (e) => {
  const tile = e.target.closest("[data-slot]");
  if (!tile || !playing()) return;
  drag = { id: e.pointerId, at: Number(tile.dataset.slot), x: e.clientX, y: e.clientY, moved: false };
});
addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) drag.moved = true;
  if (!drag.moved) return;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest("#ribbon [data-slot]");
  if (!over) return;
  const next = Number(over.dataset.slot);
  if (next !== drag.at) {
    swapSlots(world, drag.at, next);
    drag.at = next;
  }
});
addEventListener("pointerup", (e) => {
  /* a pressed or dragged tile must not keep the focus, or Enter would toss it instead of binding */
  if (document.activeElement?.matches?.("#ribbon [data-slot]")) document.activeElement.blur();
  if (!drag || e.pointerId !== drag.id) return;
  const { at, y, x, moved } = drag;
  drag = null;
  if (!playing()) return;
  if (moved) {
    if (e.clientY - y > 40 && Math.abs(e.clientY - y) > Math.abs(e.clientX - x)) tossAt(world, at);
  } else if (world.ribbon[at]?.wild) cycleWild(world, at);
  else tossAt(world, at);
});
addEventListener("pointercancel", () => { drag = null; });
/* a tile reached with Tab is pressed with Enter */
$("ribbon").addEventListener("click", (e) => {
  const tile = e.target.closest("[data-slot]");
  if (!tile || e.detail !== 0 || !playing()) return;
  const at = Number(tile.dataset.slot);
  if (world.ribbon[at]?.wild) cycleWild(world, at);
  else tossAt(world, at);
});

/* ---------- the orrery: the beam follows the pointer; a tap on a letter snares that letter ---------- */
const presses = new Map(); /* one per finger, so two thumbs can tap in quick turn */
let pointerAim = null;
const local = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
};
function aimAt(p) {
  pointerAim = Math.atan2(p.y - p.h / 2, p.x - p.w / 2);
  if (playing()) world.aim = pointerAim;
}
canvas.addEventListener("pointerdown", (e) => {
  if (!playing() || e.button > 0) return;
  unlockAudio();
  const p = local(e);
  presses.set(e.pointerId, { x: p.x, y: p.y, moved: false, orb: orbAt(world, p.w, p.h, p.x, p.y) });
  aimAt(p);
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  const press = presses.get(e.pointerId);
  if (!playing() || (e.pointerType !== "mouse" && !press)) return;
  const p = local(e);
  aimAt(p);
  if (press && Math.hypot(p.x - press.x, p.y - press.y) > 12) press.moved = true;
});
canvas.addEventListener("pointerup", (e) => {
  const press = presses.get(e.pointerId);
  if (!press) return;
  presses.delete(e.pointerId);
  if (!press.moved) snare(press.orb);
});
canvas.addEventListener("pointercancel", (e) => presses.delete(e.pointerId));

/* ---------- buttons ---------- */
const on = (id, fn) => $(id).addEventListener("click", (e) => {
  unlockAudio();
  fn(e);
  /* a clicked button must not keep the focus, or the next Space would press it again */
  if (e.detail > 0) e.currentTarget?.blur?.();
});
const tap = (id, fn) => {
  $(id).addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); unlockAudio(); fn(); });
  $(id).addEventListener("click", (e) => { if (e.detail === 0) fn(); });
};
tap("bSnare", () => snare());
tap("bBind", bind);
tap("bUndo", undo);
tap("bLash", lash);
tap("bHint", hint);
on("bRift", () => start("rift"));
on("bCalm", () => start("calm"));
on("bCodex", () => { world.phase = "codex"; });
on("bRules", () => { rules = !rules; fillCodex(); });
on("bCodexBack", () => { world.phase = "title"; idle = 0; });
on("bResume", resume);
on("bQuit", toTitle);
/* a finger still tapping Snare or Bind as the run ends must not press the buttons that appear under it */
const onOver = (id, fn) => on(id, (e) => { if (e.detail === 0 || performance.now() - overAt > 600) fn(); });
onOver("bAgain", () => start(world.mode));
onOver("bTitle", toTitle);
on("bPause", () => (world.phase === "paused" ? resume() : pause()));
on("bPauseHelp", () => openTutorial());
on("bHelp", () => { if (!tut) { stopDemo(); openTutorial(); } });
on("bSound", () => setSound(!save.sound));
on("tutNext", () => { if (++tut.i >= TUT.length) closeTutorial(); else showTut(); });
on("tutSkip", closeTutorial);
$("shake").addEventListener("change", (e) => {
  world.shake = e.target.checked;
  save = { ...save, shake: e.target.checked };
  writeSave(save);
  e.target.blur();
});

/* ---------- splash ---------- */
const splash = $("splash");
const best = Math.max(save.best, save.bestCalm);
$("splashHi").textContent = best ? `HI SCORE ${best.toLocaleString("en")}` : "";
$("splashStart").textContent = coarse ? "TAP TO START" : "PRESS START";
function leaveSplash() {
  if (splash.hidden) return;
  splash.hidden = true;
  idle = 0;
  unlockAudio();
  playSnare(true);
}
splash.addEventListener("click", leaveSplash);

/* ---------- keyboard and gamepad ---------- */
const openLayer = () => ["tut", "relic", "paused", "over", "codex", "title"].map($).find((el) => !el.hidden);
function moveFocus(step) {
  const layer = openLayer();
  if (!layer) return;
  const items = [...layer.querySelectorAll("button, input")];
  const at = items.indexOf(document.activeElement);
  items[at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length]?.focus({ preventScroll: false });
}
/* up and down read through a long list of words before they move the focus */
function scrollWords(dir) {
  const el = openLayer()?.querySelector(".words");
  if (!el) return false;
  const at = el.scrollTop;
  el.scrollTop = at + dir * el.clientHeight * 0.6;
  return el.scrollTop !== at;
}
function back() {
  if (tut) return closeTutorial();
  if (world.phase === "playing") pause();
  else if (world.phase === "paused") resume();
  else if (world.phase === "codex") world.phase = "title";
  else if (world.phase === "over") toTitle();
}
const keys = new Set();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  idle = 0;
  if (!splash.hidden) {
    if (e.code !== "Tab") { e.preventDefault(); if (!e.repeat) leaveSplash(); }
    return;
  }
  if (demo) { e.preventDefault(); stopDemo(); return; }
  if (e.code === "KeyM" && !e.repeat) return setSound(!save.sound);
  if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) return back();
  if (playing() && !tut) {
    const act = { Space: () => snare(), Enter: bind, NumpadEnter: bind, Backspace: undo, KeyF: lash, KeyH: hint,
      KeyC: () => cycleWild(world, world.ribbon.findIndex((s) => s.wild)) }[e.code];
    if (act && !(e.code.endsWith("Enter") && document.activeElement?.tagName === "BUTTON")) {
      e.preventDefault();
      if (!e.repeat) act();
    } else if (["KeyA", "KeyD", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
    return;
  }
  if (world.phase === "relic" && !tut) {
    const n = { Digit1: 0, Digit2: 1, Numpad1: 0, Numpad2: 1 }[e.code];
    if (n !== undefined) { if (!e.repeat) pick(n); return; }
    /* a held or hurried Enter must not press the choice it lands on */
    if ((e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") && (e.repeat || !settled())) return e.preventDefault();
  }
  /* menus */
  if (["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.code)) {
    e.preventDefault();
    const dir = e.code === "ArrowDown" || e.code === "ArrowRight" ? 1 : -1;
    if (!((e.code === "ArrowDown" || e.code === "ArrowUp") && scrollWords(dir))) moveFocus(dir);
  } else if (e.code === "Enter" || e.code === "Space") {
    /* a key held down as the run ends must not start the next one */
    if (e.repeat || (world.phase === "over" && performance.now() - overAt < 900)) e.preventDefault();
    else if (!openLayer()?.contains(document.activeElement)) { e.preventDefault(); openLayer()?.querySelector(".gold")?.click(); }
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
function leave() {
  keys.clear();
  presses.clear();
  drag = null;
  pause();
}
addEventListener("blur", leave);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") resumeAudio();
  else { leave(); keep(); suspendAudio(); }
});
addEventListener("pagehide", keep);
addEventListener("pointerdown", () => { idle = 0; if (demo) stopDemo(); }, true);
addEventListener("pointermove", () => { if (!demo) idle = 0; });

const padHeld = [];
function pads(dt) {
  let axis = 0;
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (!pad) continue;
    const down = pad.buttons.map((b) => b.pressed);
    const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
    down.push(ay < -0.6 || ax < -0.6, ay > 0.6 || ax > 0.6); /* 17, 18: stick as a menu cursor */
    const was = padHeld[pad.index] ?? [];
    const edge = (i) => down[i] && !was[i];
    padHeld[pad.index] = down;
    if (down.some((v, i) => i < 17 && v && !was[i])) { idle = 0; if (demo) { stopDemo(); continue; } }
    if (!splash.hidden) { if (edge(0) || edge(9)) leaveSplash(); continue; }
    if (edge(9)) back();
    if (playing() && !tut) {
      if (Math.hypot(ax, ay) > 0.55) world.aim = Math.atan2(ay, ax);
      axis += (down[15] ? 1 : 0) - (down[14] ? 1 : 0) + (Math.abs(pad.axes[2] ?? 0) > 0.2 ? pad.axes[2] : 0);
      if (edge(0)) snare();
      if (edge(5) || edge(7)) bind();
      if (edge(1)) undo();
      if (edge(3)) lash();
      if (edge(2)) hint();
    } else {
      const up = edge(12) || (edge(17) && ay < -0.6), down_ = edge(13) || (edge(18) && ay > 0.6);
      if (up ? !scrollWords(-1) : edge(14) || edge(17)) moveFocus(-1);
      if (down_ ? !scrollWords(1) : edge(15) || edge(18)) moveFocus(1);
      if (edge(0) && !(world.phase === "over" && performance.now() - overAt < 900) && !(world.phase === "relic" && !settled())) {
        const layer = openLayer();
        if (layer?.contains(document.activeElement)) document.activeElement.click();
        else layer?.querySelector(".gold")?.click();
      }
      if (edge(1)) back();
    }
  }
  return axis;
}

/* ---------- loop ---------- */
let last = performance.now();
let held = 0;
function frame(now) {
  /* the studio's turn-your-phone cover holds frames back: the gap is never more than one step */
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  let axis = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + pads(dt);
  axis = Math.max(-1, Math.min(1, axis));
  /* slow at first for a fine aim, faster when held */
  held = axis ? Math.min(1, held + dt * 2.5) : 0;
  if (playing() && axis) world.aim += axis * (1.5 + 2.2 * held) * dt;

  if (!splash.hidden) drawSplash($("splashArt"), world.reduce ? 0.8 : now / 1000);
  else {
    if (demo) runDemo(dt);
    else if (world.phase === "title" && !tut && !world.reduce && (idle += dt) > 14) startDemo();
    step(world, dt);
    if (world.pulse) {
      world.pulse = false;
      if (!demo) playHeartbeat();
    }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.max(1, Math.round(w * d));
      canvas.height = Math.max(1, Math.round(h * d));
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paint(ctx, world, w, h);
    render();
  }
  requestAnimationFrame(frame);
}
render();
requestAnimationFrame(frame);
splash.focus({ preventScroll: true });

/* for the cabinet's checks */
window.quill = {
  world, snare, bind, start,
  get save() { return save; },
  get demo() { return !!demo; },
  answers: () => {
    const pool = poolOf(world);
    return solutionsFor(world.edicts, pool.chars, pool.wilds, world.prevWord).filter((w) => !world.runWords.includes(w));
  },
};
