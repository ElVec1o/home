const KEY = "quillrift-v1";

export const DEFAULT_SAVE = { version: 1, best: 0, bestCalm: 0, bestChain: 0, lexicon: [], sound: true, shake: true, coachDone: false, tutorialSeen: false };

export function loadSave() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY));
    if (!p || p.version !== 1) return { ...DEFAULT_SAVE, lexicon: [] };
    const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
    return {
      version: 1,
      best: num(p.best),
      bestCalm: num(p.bestCalm),
      bestChain: num(p.bestChain),
      lexicon: Array.isArray(p.lexicon) ? p.lexicon.filter((w) => typeof w === "string" && /^[a-z]{3,8}$/.test(w)).slice(-300) : [],
      sound: p.sound !== false,
      shake: p.shake !== false,
      coachDone: p.coachDone === true,
      tutorialSeen: p.tutorialSeen === true,
    };
  } catch {
    return { ...DEFAULT_SAVE, lexicon: [] };
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private mode */
  }
}

export function rememberRun(save, mode, words, score, chain) {
  const lexicon = [...save.lexicon];
  for (const word of words) if (!lexicon.includes(word)) lexicon.push(word);
  const best = mode === "calm" ? "bestCalm" : "best";
  const next = {
    ...save,
    [best]: Math.max(save[best], score),
    bestChain: Math.max(save.bestChain, chain),
    lexicon: lexicon.slice(-300),
    coachDone: save.coachDone || words.length > 0,
  };
  writeSave(next);
  return next;
}
