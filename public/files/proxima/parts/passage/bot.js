/* PROXIMA II: Passage. Strategy bots. DOM-free. They use only what a player can use: the same calls the interface makes.
   Used by test.js (balance) and by window.Passage.bot in the browser (a full passage driven through the real page). */
(function (root) {
  'use strict';
  const D = root.PassageData || require('./data.js');
  const R = root.PassageRules || require('./rules.js');
  const has = (S, id) => !!S.tech[id];

  const ALLOC = {
    sensible: { eng: 4, agro: 2, med: 1, sec: 2, edu: 1, arc: 1, nav: 1 },
    reckless: { eng: 0, agro: 1, med: 0, sec: 4, edu: 0, arc: 0, nav: 7 }
  };
  const RESEARCH = ['n1', 'd1', 'a1', 'e1', 'h1', 's1', 'h2', 'e3', 'n2', 'd2', 'd3', 'd4', 'm1', 'e2', 'h3', 'n3', 'a2', 's2', 's3', 'm2', 'e4', 'a3', 'a4', 'n4', 'm3', 'h4', 'e5', 'm4', 's4'];

  /* weigh a decision option by what is low right now */
  function optScore(S, o) {
    const w = (k) => {
      const lvl = k === 'drive' ? S.drive : k === 'fuel' ? S.fuel : S.dials[k] != null ? S.dials[k] : 60;
      const base = { order: 1.3, hull: 1, power: 1, life: 1, food: 1, shield: 0.8, drive: 0.7, fuel: 0.6, spares: 0.5, legit: 0.9, rumour: -0.5, health: 0.6, rp: 0.8, div: 40, pop: 220, dread: 0, courseErr: -0.6 };
      return (base[k] != null ? base[k] : 0) * (1 + Math.max(0, 55 - lvl) / 35);
    };
    const sc = (fx) => { let s = 0; for (const k of Object.keys(fx || {})) if (typeof fx[k] === 'number') s += fx[k] * w(k) * (k === 'rumour' || k === 'courseErr' ? 1 : 1); return s; };
    let s = sc(o.fx);
    if (o.risk) s += o.risk.p * sc(o.risk.fx);
    return s;
  }
  function decideAll(S, mode) {
    let g = 0;
    while (S.pending.length && g++ < 20) {
      const p = S.pending[0], ov = R.optView(S, p); let idx = 0;
      if (mode === 'idle') idx = 0;
      else if (mode === 'reckless') { const ok = ov.filter((o) => o.ok); idx = ok[(S.quarters * 7 + p.uid) % ok.length].i; }
      else { let best = -1e9; for (const o of ov) { if (!o.ok) continue; const s = optScore(S, R.optsOf(S, p)[o.i]) - (o.i === 0 ? 0 : 0.3); if (s > best) { best = s; idx = o.i; } } }
      R.decide(S, p.uid, idx);
    }
  }

  function manage(S, mode) {
    if (mode === 'idle') return;
    if (mode === 'reckless') {
      const a = ALLOC.reckless; for (const d of D.DEPT_IDS) S.alloc[d] = a[d];
      Object.assign(S.policy, { ration: 2, shifts: 2, births: 2, law: 2, rites: 0 });
      while (S.proj.length < 3) { const id = RESEARCH[(S.quarters + S.proj.length * 5) % RESEARCH.length]; if (!R.startResearch(S, id, 'fast').ok) { const o = RESEARCH.find((x) => R.techStatus(S, x).st === 'open'); if (!o || !R.startResearch(S, o, 'fast').ok) break; } }
      return;
    }
    // sensible: set labour once, then adapt a point a year to the weakest part
    if (!S.bot) S.bot = { alloc: false, last: -1 };
    if (!S.bot.alloc) { const a = ALLOC.sensible; for (const d of D.DEPT_IDS) S.alloc[d] = a[d]; S.bot.alloc = true; }
    if (S.q === 0 && S.bot.last !== S.year) {
      S.bot.last = S.year;
      const need = (d) => ({ eng: Math.min(S.dials.power, S.drive + 10), agro: S.dials.food + 20, sec: S.dials.hull, med: S.health + 10, edu: S.dials.order + 25 })[d];
      let worst = null, wv = 1e9, rich = null, rv = -1e9;
      for (const d of ['eng', 'agro', 'sec', 'med', 'edu']) { const v = need(d); if (v < wv && S.alloc[d] < 5) { wv = v; worst = d; } if (v > rv && S.alloc[d] > 1) { rv = v; rich = d; } }
      if (worst && rich && worst !== rich && wv < 55 && rv - wv > 25) { S.alloc[rich]--; S.alloc[worst]++; }
    }
    const cap = R.capacity(S);
    S.policy.births = S.pop > cap * 0.98 ? 0 : S.pop < S.pop0 * 0.8 ? 2 : 1;
    S.policy.ration = S.dials.food < 28 ? 1 : 0; S.policy.law = 1; S.policy.rites = 1; S.policy.shifts = S.fatigue > 55 ? 0 : 1;
    if (S.dials.order < 25) S.policy.law = 1;
    // research: keep three projects going, safe unless spares are plentiful
    for (const id of RESEARCH) {
      if (S.proj.length >= 3) break;
      const st = R.techStatus(S, id);
      if (st.st === 'open') R.startResearch(S, id, S.spares > 55 ? 'fast' : S.spares > 25 ? 'safe' : 'cheap');
    }
    for (const id of Object.keys(S.flaw)) if (S.flaw[id] && S.proj.length < 3 && ['d3', 'd4', 'n2', 'h3'].includes(id)) R.redo(S, id);
    // the burn plan
    if (has(S, 'd4')) {
      const dOK = S.drive >= 70 && S.fuel >= 80, sOK = S.dials.shield >= 65 && S.dials.hull >= 65;
      const r = R.burnRates(S); void r;
      S.burn.plan = dOK ? 'drive' : sOK && S.drive < 50 ? 'sail' : 'hybrid';
    }
  }

  /* ---------- investigation ---------- */
  const ROOM_ORDER = ['bridge', 'medbay', 'ring', 'archive', 'garden', 'reactor', 'vault', 'sealed'];
  function openRooms(S) { return ROOM_ORDER.filter((r) => R.roomOpen(S, r)); }
  function roomWork(S, room) {      // what is worth doing in this room right now: list of actions
    const out = [];
    for (const id of R.poisAt(S, room)) {
      const p = D.POIS[id], ps = R.poiState(S, id);
      if (ps.st === 'later' || ps.st === 'locked') continue;
      if (p.kind === 'puzzle') {
        const pid = p.puzzle; if (S.inv.puz[pid].solved) continue;
        const pz = D.PUZZLES[pid];
        // do not solve unless we need what it opens (every puzzle opens clues or rooms) and we know the hint
        if (S.inv.hints[pid] || (has(S, 'a3') && pid === 'P4')) { if ((!pz.needCells || S.inv.cells >= pz.needCells) && (!pz.needAir || S.inv.air >= pz.needAir) && (!pz.needSpares || S.spares >= pz.needSpares)) out.push({ t: 'puzzle', pid }); }
        continue;
      }
      const left = R.cluesAt(S, id).filter((c) => !S.myst.clues[c.id] && !c.poi.startsWith('role:'));
      if (left.length || !S.inv.examined[id]) {
        if (!S.inv.examined[id] || left.length) out.push({ t: 'poi', id, left: left.length });
      }
    }
    // hint POIs for puzzles we want to do
    for (const pid of D.PUZZLE_IDS) {
      const pz = D.PUZZLES[pid]; if (S.inv.puz[pid].solved || S.inv.hints[pid]) continue;
      if (D.POIS[pz.hintPoi].room === room && R.poiState(S, pz.hintPoi).st === 'open' && !S.inv.examined[pz.hintPoi]) { if (!out.some((a) => a.id === pz.hintPoi)) out.push({ t: 'poi', id: pz.hintPoi, left: 0 }); }
    }
    for (const c of R.peopleAt(S, room)) {
      if (c.role) { const k = D.CLUES.find((x) => x.poi === 'role:' + c.role && x.act <= S.act && (!D.clueOwner(x) || D.clueOwner(x) === S.truth) && !S.myst.clues[x.id]); if (k && (S.inv.talked[c.id] || 0) < 3) out.push({ t: 'talk', id: c.id }); }
    }
    return out;
  }
  function investigate(S, B) {
    let guard = 0; const wp0 = S.inv.wp;
    while (S.inv.wp > 0 && guard++ < 60 && !S.over) {
      if (B.limit && wp0 - S.inv.wp >= B.limit) break;
      if ((S.inv.dread >= 65 || S.inv.air < 45 || S.inv.cells < 1) && R.rest(S).ok) continue;
      if (S.inv.dread >= 65 || S.inv.air < 45) { const m = R.move(S, 'bridge'); if (!m.ok) break; continue; }
      let acted = false;
      const here = roomWork(S, S.inv.room);
      if (here.length) {
        const a = here[0];
        if (a.t === 'poi') R.examine(S, a.id);
        else if (a.t === 'puzzle') { const pid = a.pid; let tries = 0; while (!S.inv.puz[pid].solved && tries++ < 12) { const v = R.puzzleView(S, pid); const o = v.cur.opts.find((x) => x.hint) || v.cur.opts.find((x) => !x.bad); const r = R.puzzleChoose(S, pid, o.i); if (!r.ok && !r.penalty) break; } }
        else if (a.t === 'talk') { const n = S.inv.talked[a.id] || 0; R.interview(S, a.id, n === 0 ? 'ask' : n === 1 ? 'favour' : 'press'); }
        acted = true;
      } else {
        for (const room of openRooms(S)) {
          if (room === S.inv.room) continue;
          if (room === 'sealed' && (S.inv.cells < 2 || S.inv.air < 45)) continue;
          if (R.roomOpen(S, room) && roomWork(S, room).length) { const m = R.move(S, room); if (m.ok) acted = true; break; }
        }
        // a locked-gate room we have a hint for: go there to open it (puzzle POIs count as work only when the hint is known)
      }
      if (!acted) break;
    }
    trySuspects(S, B);
    tryConclude(S, B);
  }
  function trySuspects(S, B) {
    const e = R.evidence(S), fam = D.TRUTHS[e.lead].culprit;
    if (fam !== 'cell' || S.crew.some((c) => c.sus) || e.H[e.lead] < 6 || S.inv.wp < 1) return;
    // find who looks wrong: talk to the bridge crew (ask first, press on a good case)
    let guard = 0;
    while (S.inv.wp > 0 && guard++ < 10 && !S.crew.some((c) => c.sus)) {
      if (S.inv.room !== 'bridge') { if (!R.move(S, 'bridge').ok) break; continue; }
      const cand = R.peopleAt(S, 'bridge').filter((c) => !c.role && (S.inv.talked[c.id] || 0) < 3);
      if (!cand.length) break;
      cand.sort((a, b) => (S.inv.talked[a.id] || 0) - (S.inv.talked[b.id] || 0));
      const c = cand[0]; R.interview(S, c.id, (S.inv.talked[c.id] || 0) > 0 && e.H[e.lead] >= 7 ? 'press' : 'ask');
    }
  }
  function tryConclude(S, B) {
    const m = S.myst; if ((m.solved && m.solved.good) || m.cool > 0) return;
    if (B.noConclude) return;
    const e = R.evidence(S);
    if (e.H[e.lead] < (B.need || 9) || e.margin < (B.margin || 4)) return;
    const hyp = e.lead, T0 = D.TRUTHS[hyp];
    let suspect = T0.culprit === 'warden' ? 'warden' : T0.culprit === 'none' ? 'none' : null;
    if (T0.culprit === 'cell') {
      const conf = S.crew.find((c) => c.confessed) || S.crew.find((c) => c.sus);
      if (conf) suspect = conf.id; else { B.tries = (B.tries || 0) + 1; if (B.tries < 12) return; const s = S.crew.find((c) => c.alive && !c.jailed); suspect = s ? s.id : null; }
    }
    const pref = { A: ['disprove', 'seize', 'accept'], B1: ['negotiate', 'coopt', 'expose'], B2: ['negotiate', 'coopt', 'expose'], C1: ['reply', 'reveal', 'suppress'], C2: ['reply', 'reveal', 'suppress'], D: ['audit'] }[hyp];
    for (const a of pref) { const r = T0.resolutions.find((x) => x.id === a); if (r && r.check(S)) { R.conclude(S, hyp, suspect, a); return; } }
  }
  function rashAccuse(S) {          // reckless: accuses on the first quarter with no evidence
    if (S.myst.cool > 0 || (S.myst.solved && S.myst.solved.good)) return;
    const hyp = D.TRUTH_IDS[(S.quarters * 3 + 1) % D.TRUTH_IDS.length], T0 = D.TRUTHS[hyp];
    const alive = S.crew.filter((c) => c.alive && !c.jailed);
    const a = T0.resolutions[T0.resolutions.length - 1];
    R.conclude(S, hyp, alive[S.quarters % alive.length].id, T0.resolutions.find((x) => x.check(S)) ? T0.resolutions.find((x) => x.check(S)).id : a.id);
  }

  /* one quarter for strategy `mode`: manage, investigate (maybe), decide, advance */
  function turn(S, mode, B) {
    B = B || {};
    if (mode === 'casual') { B = { limit: 2, need: 7, margin: 3 }; manage(S, 'sensible'); investigate(S, B); decideAll(S, 'sensible'); return R.advance(S); }
    manage(S, mode);
    if (mode === 'sensible') investigate(S, B);
    if (mode === 'admin') { manage(S, 'sensible'); }
    if (mode === 'reckless' && S.quarters % 12 === 4) rashAccuse(S);
    decideAll(S, mode === 'admin' ? 'sensible' : mode);
    return R.advance(S);
  }
  function play(S, mode, B) {
    let g = 0; const m = mode === 'admin' ? 'sensible' : mode;
    while (!S.over && g++ < 900) {
      if (mode === 'admin') { manage(S, 'sensible'); decideAll(S, 'sensible'); R.advance(S); }
      else if (mode === 'guesser') { manage(S, 'sensible'); guess(S); decideAll(S, 'sensible'); R.advance(S); }
      else turn(S, m, B);
    }
    return S;
  }
  function guess(S) {                 // a sensible administrator who never investigates but names a cause at random at year 60
    if (S.year === S.trip - 12 && !S.bot.guessed) { S.bot.guessed = true; const hyp = D.TRUTH_IDS[(S.seed * 7 + 3) % D.TRUTH_IDS.length], T0 = D.TRUTHS[hyp]; const a = T0.resolutions.find((x) => x.check(S)); if (a) R.conclude(S, hyp, T0.culprit === 'warden' ? 'warden' : T0.culprit === 'none' ? 'none' : (S.crew.find((c) => c.alive) || {}).id, a.id); }
  }

  const Bot = { turn, play, investigate, manage, decideAll, optScore, ALLOC, RESEARCH };
  root.PassageBot = Bot;
  if (typeof module !== 'undefined' && module.exports) module.exports = Bot;
})(typeof window !== 'undefined' ? window : globalThis);
