/* PROXIMA I: EXODUS. The guide: one skippable, step-by-step tutorial that replaces the old Briefing sheet and the First steps card (v0.81).
   Each step is one short sentence, lights up the control it is about (an ember ring) and marks the unit or hex on the board. A step advances ONLY when the
   player really does the thing: its done() reads the game state or an event noted by main.js (zoom, fit, centre, a decision answered); it never acts for the player.
   Rules never touch the page: this file reads the state (and S.tut, which only stores where the guide is) and the page. Style and mechanism follow Sotto's tutorial.js:
   a paper card with "Step n of N", a Your turn / Done chip, Skip all (asks twice), Back, Skip step. */
(function (root) {
  'use strict';
  const D = root.ExodusData, Wd = root.ExodusWorld, R = root.ExodusRules, F = root.FlatMap;
  const $ = (id) => document.getElementById(id);
  const touchy = () => !!(root.Mobile && root.Mobile.touch) || !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  const PREF = 'proxima-exodus-guide';           // 'off' once the player has skipped or finished the guide: a new game then starts without it (the new-game box can switch it on)
  const Guide = { app: null, active: false };
  let lastEl = null, card = null, timer = 0, shown = '', wasDone = false, sure = 0, lastText = '', lastGlow = '', lastMarks = '', doneShown = false;

  /* ---------- helpers: read the state only ---------- */
  const S = () => Guide.app && Guide.app.S;
  const T = () => { const s = S(); return s && s.tut ? s.tut : null; };
  const key = (k) => (touchy() ? '' : ' (' + k + ')');
  const labs = (s) => Object.values(s.imps).filter((m) => m.type === 'lab');
  const unitById = (s, id) => s.units.find((u) => u.id === id);
  const firstOf = (s, type) => s.units.find((u) => u.type === type && !u.build) || s.units.find((u) => u.type === type);
  const envoy = (s, t) => unitById(s, t.env) || firstOf(s, 'envoy');
  const engineer = (s, t) => unitById(s, t.eng) || firstOf(s, 'engineer');
  /* ROUND 6: the opening tiles sit side by side (Convoy, two Envoys and two Engineers on neighbouring hexes, in a dense city); a first-timer clicked the big Paris counter and got the Convoy while the
     card said "Envoy". The card now says which unit was picked instead and points back at the ring; a tile with several units steps through them on a second click. */
  function pickText(c, want, nm) {
    const sel = c.app.sel.unit >= 0 ? unitById(c.s, c.app.sel.unit) : null, tap = touchy() ? 'tap' : 'click';
    if (sel && sel.id !== want.id) return 'That was the ' + sel.type + '. The <b>' + nm + '</b> stands on the <b>ringed</b> tile: ' + tap + ' that one.';
    return Tap(tap) + ' your <b>' + nm + '</b>: it stands on the <b>ringed</b> tile (a second ' + tap + ' on a crowded tile steps through its units).';
  }
  const Tap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const idle = (s) => { const u = []; s.units.forEach((x) => { if (x.type === 'engineer' && !x.build) u.push(x); }); return u; };
  /* the nearest bloc that is not with you yet: where the Envoy is sent (shortest road for that Envoy) */
  function nearestCapital(s, u) {
    let best = null;
    Wd.BLOCS.forEach((b, i) => { if (s.blocs[i].status !== 'free') return; const r = R.route(s, u, b.capHex); if (!r || !r.path.length) return; if (!best || r.path.length < best.len) best = { bloc: i, hex: b.capHex, len: r.path.length }; });
    return best;
  }
  function pickCity(s, from) {          // a city of yours with nothing queued (the biggest, then the nearest to where you stand)
    let best = null;
    Wd.CITIES.forEach((c, i) => { if (s.blocs[c.bloc].status !== 'coalition' || !s.cities[i] || s.cities[i].queue.length) return; const d = from >= 0 ? Math.hypot(Wd.cx(c.hex) - Wd.cx(from), Wd.cy(c.hex) - Wd.cy(from)) : 0, sc = c.cls * 100 - d; if (!best || sc > best.sc) best = { sc, hex: c.hex, i }; });
    return best;
  }
  const queued = (s) => Wd.CITIES.reduce((n, c, i) => n + (s.blocs[c.bloc].status === 'coalition' && s.cities[i] && s.cities[i].queue.length ? 1 : 0), 0);
  const readyNode = (s) => D.NODE_IDS.find((id) => s.know[id].lvl < 4 && s.active.indexOf(id) < 0 && !R.nodeBlockers(s, id).length);
  const noSheet = (a) => !a.sheet && $('sheet-edict').hidden;
  const sheetUp = (a) => !!a.sheet || !$('sheet-edict').hidden || !$('sheet-event').hidden;

  /* ---------- the steps. ch: context for the log. text: ONE sentence (a function is re-read on every check). board: needs the board in front.
     mark: hexes to ring on the board. glow: controls to ring. enter: runs once on arrival. done: has the player done it? ---------- */
  const STEPS = [
    { id: 'welcome', title: 'Welcome', text: () => 'A comet shower is coming. Win the world\'s <b>nations</b> into your coalition, build an Ark, and leave before Boarding Day. Press <b>End turn</b> (the glowing button) to let one quarter pass.', board: true,
      glow: () => ['#b-end'],      // ROUND 8: the first card now has a verb and a lit button
      enter: (c) => { c.app.select(-1, -1); },
      done: (c) => c.s.turn > 0 },      // ROUND 5: a player who simply pressed End turn used to stay on this card for good
    { id: 'select', title: 'Select the Envoy', text: (c) => pickText(c, envoy(c.s, c.t), 'Envoy'), board: true,
      enter: (c) => { const u = firstOf(c.s, 'envoy'); c.t.env = u.id; c.app.select(-1, -1); c.app.frame([u.hex]); },
      mark: (c) => [envoy(c.s, c.t).hex],
      done: (c) => c.app.sel.unit === envoy(c.s, c.t).id },
    { id: 'move', title: 'Move it', board: true,
      text: (c) => { const u = envoy(c.s, c.t); if (u.hex === c.t.cap || (u.goal === c.t.cap && u.path.length)) return 'The Envoy is on its way.'; return touchy() ? 'The marked city is the capital of a free <b>nation</b> (a country or region outside your coalition). Press <b>Move</b> (it glows), then tap the marked capital.' : 'The marked city is the capital of a free <b>nation</b> (a country or region outside your coalition). Right click it to send the Envoy there, or press <b>Move</b> and click it.'; },
      enter: (c) => { const u = envoy(c.s, c.t), cap = nearestCapital(c.s, u); if (cap) { c.t.cap = cap.hex; c.t.bloc = cap.bloc; } c.app.select(u.hex, u.id); c.app.frame([u.hex, c.t.cap]); },
      mark: (c) => [c.t.cap],
      glow: () => ['[data-g="move"]'],
      done: (c) => { const u = envoy(c.s, c.t); return c.t.cap >= 0 && (u.hex === c.t.cap || (u.goal === c.t.cap && u.path.length > 0)); } },
    { id: 'engsel', title: 'Select the Engineer', board: true, text: (c) => pickText(c, engineer(c.s, c.t), 'Engineer'),
      enter: (c) => { const u = firstOf(c.s, 'engineer'); c.t.eng = u.id; c.app.select(-1, -1); c.app.frame([u.hex]); },
      mark: (c) => [engineer(c.s, c.t).hex],
      done: (c) => c.app.sel.unit === engineer(c.s, c.t).id },
    { id: 'build', title: 'Build', board: true,
      text: (c) => (labs(c.s).length ? 'The laboratory is placed.' : 'Press <b>Build</b> beside a <b>Laboratory</b> in the panel.'),
      mark: (c) => (labs(c.s).length ? [] : [engineer(c.s, c.t).hex]),
      glow: () => ['[data-g="build-lab"] button'],
      done: (c) => labs(c.s).length > 0 },
    { id: 'walk', title: 'Wait for the Envoy', board: true,
      text: (c) => { const u = envoy(c.s, c.t); if (u.hex === c.t.cap) return 'The Envoy has arrived.'; if (!u.path.length) return 'The Envoy has no order: send it to the marked capital again.'; const q = Math.max(1, Math.ceil(u.path.length / D.UNITS.envoy.speed)); return 'Press <b>End turn</b>' + key('Space') + ' to pass a quarter; the Envoy needs about ' + q + ' more.'; },
      skipIf: (c) => envoy(c.s, c.t).hex === c.t.cap,           // a capital within one quarter's walk: the Envoy is already there
      enter: (c) => { const u = envoy(c.s, c.t); c.app.frame([u.hex, c.t.cap]); },
      mark: (c) => [c.t.cap],
      glow: () => ['#b-end'],
      done: (c) => envoy(c.s, c.t).hex === c.t.cap },
    { id: 'negotiate', title: 'Open the talks', board: true,
      text: (c) => (c.app.sel.unit === envoy(c.s, c.t).id ? 'Press <b>Negotiate</b> in the panel: you ask this nation to join your coalition.' : 'Select the Envoy, then press <b>Negotiate</b>.'),
      enter: (c) => { const u = envoy(c.s, c.t); c.app.select(-1, -1); c.app.frame([u.hex]); },
      mark: (c) => [envoy(c.s, c.t).hex],
      glow: () => ['[data-g="negotiate"]'],
      done: (c) => c.s.pending.length > 0 && c.s.pending[0].kind === 'neg' },
    { id: 'decide', title: 'Choose', text: () => 'Read the offer, then choose one: each shows its chance of success.',
      glow: () => ['#ev-opts'],
      done: (c) => !!c.f.decided },
    { id: 'queue', title: 'Queue a city', board: true,
      text: () => (touchy() ? 'Tap' : 'Click') + ' the marked city, then press a building under <b>Build queue</b>.',
      enter: (c) => { const u = engineer(c.s, c.t), p = pickCity(c.s, u ? u.hex : -1); c.t.city = p ? p.hex : -1; if (p) c.app.frame([p.hex]); },
      mark: (c) => (c.t.city >= 0 ? [c.t.city] : []),
      glow: () => ['[data-g="queue"]'],
      done: (c) => queued(c.s) > 0 },
    { id: 'wait', title: 'End the quarter', board: true,
      text: (c) => { const l = labs(c.s); if (!l.length) return 'No laboratory is being built: press Back and place one.'; const m = l.find((x) => !x.done); if (!m) return 'The laboratory stands.'; const q = Math.ceil(m.left); return 'Press <b>End turn</b>' + key('Space') + ' to pass a quarter: the laboratory needs ' + q + ' more.'; },
      glow: () => ['#b-end'],
      done: (c) => labs(c.s).some((m) => m.done) },
    { id: 'know', title: 'Knowledge Map', text: () => 'Open the <b>Knowledge</b> map' + key('K') + ': it is where research is chosen.',
      glow: () => ['#b-know'],
      done: (c) => c.app.sheet === 'know' },
    { id: 'research', title: 'Research', text: () => 'Select a project and press <b>Research</b>; up to three can run at once.',
      enter: (c) => { c.t.picked = 0; },
      glow: () => ['[data-g="research"]'],
      done: (c) => c.s.active.length > 0 },
    { id: 'kclose', title: 'Close the map', text: () => 'Press <b>Close</b>' + (touchy() ? '.' : ' or Esc.'),
      glow: () => ['#k-close'],
      done: (c) => c.app.sheet !== 'know' },
    { id: 'finish', title: 'You are ready', text: () => 'The <b>Next</b> strip now says what to do. Also on the bar: <b>Ark design</b>' + key('S') + ', <b>Globe</b>' + key('G') + ', <b>Yard</b>' + key('Y') + '. <b>Menu</b> brings this guide back.', finish: 'Finish', board: true },
  ];
  Guide.STEPS = STEPS;
  const at = (id) => STEPS.findIndex((s) => s.id === id);
  const cur = () => { const t = T(); return t ? STEPS[at(t.step)] || STEPS[STEPS.length - 1] : null; };      // a save from the longer guide (a step that no longer exists) lands on the last card
  const ctx = () => { const t = T(); return { app: Guide.app, s: S(), t, f: t.flags || (t.flags = {}) }; };

  /* ---------- the card ---------- */
  function build() {
    card = document.createElement('div'); card.id = 'guide'; card.hidden = true; card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Guide'); card.setAttribute('aria-live', 'polite');
    card.innerHTML = '<div class="gtop"><b class="gstep"></b><i class="gprog"><i></i></i></div><div class="gmain"><h3 class="gtitle"></h3><span class="gchip"></span></div><p class="gtext"></p><div class="grow"></div>';
    document.body.appendChild(card);
    if (root.ResizeObserver) new ResizeObserver(place).observe(card);
    addEventListener('resize', place);
  }
  function place() {
    if (!card || card.hidden) return; const r = card.getBoundingClientRect();
    document.documentElement.style.setProperty('--gh', Math.ceil(r.height) + 'px');
  }
  function btn(row, label, cls, fn) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); }); row.appendChild(b); return b; }
  function render() {
    const t = T(), s = cur(), a = Guide.app;
    const show = !!(t && s && a && a.S && !a.over && !$('game').hidden);
    Guide.active = show; document.body.classList.toggle('guiding', show); if (!card) build();
    card.hidden = !show; if (!show) { shown = ''; clearGlow(); setMarks([]); return; }
    if (shown === s.id) return; shown = s.id; doneShown = false; lastText = ''; lastEl = null;
    const i = at(s.id), c = ctx();
    if (s.board) { if (a.mode !== 'flat') a.setMode('flat'); if (a.sheet || !$('sheet-edict').hidden) a.closeSheets(); }
    if (s.enter) s.enter(c);
    if (s.skipIf && s.skipIf(c)) return Guide.go(i + 1);
    wasDone = !!(s.done && s.done(c));
    card.querySelector('.gstep').textContent = 'Step ' + (i + 1) + ' of ' + STEPS.length; card.querySelector('.gprog i').style.width = (100 * (i + 1) / STEPS.length) + '%';
    card.querySelector('.gtitle').textContent = s.title;
    const chip = card.querySelector('.gchip'); chip.textContent = !s.done ? '' : wasDone ? 'Already done' : touchy() ? 'Your turn' : 'Your turn'; chip.className = 'gchip' + (wasDone ? ' ok' : '') + (s.done ? '' : ' none');
    const row = card.querySelector('.grow'); row.innerHTML = '';
    const skip = btn(row, 'Skip all', 'skip', (b) => { if (!sure || Date.now() - sure > 3500) { sure = Date.now(); b.textContent = 'Skip all?'; setTimeout(() => { if (b.isConnected) b.textContent = 'Skip all'; sure = 0; }, 3500); return; } Guide.skip(); });
    skip.setAttribute('data-tip', 'Leave the guide. Menu, then Replay tutorial, brings it back.');
    if (i > 0) btn(row, 'Back', '', () => Guide.go(i - 1));
    if (s.finish) btn(row, s.finish, 'primary', () => Guide.finish());
    else if (!s.done || wasDone) btn(row, 'Next', 'primary', () => Guide.next());
    else btn(row, 'Skip step', '', () => Guide.next());
    place(); Guide.check(true);
  }
  Guide.render = render;

  function clearGlow() { lastEl = lastEl; for (const e of document.querySelectorAll('.tut-glow')) e.classList.remove('tut-glow'); lastGlow = ''; }
  function setMarks(m) { m = m.filter((h) => Number.isInteger(h) && h >= 0); const k = m.join(); if (k === lastMarks) return; lastMarks = k; F.marks = m.map((hex) => ({ hex })); F.dirty = true; }

  Guide.go = function (i) {
    clearTimeout(timer); timer = 0; const t = T(); if (!t) return;
    if (i >= STEPS.length) return Guide.finish();
    t.step = STEPS[Math.max(0, i)].id; t.flags = {}; shown = ''; render(); Guide.app.persist && Guide.app.persist();
  };
  Guide.next = function () { const s = cur(); if (!s) return; Guide.go(at(s.id) + 1); };
  function end(msg) {
    const s = S(); clearTimeout(timer); timer = 0; if (s) s.tut = null; try { localStorage.setItem(PREF, 'off'); } catch (e) { /* no storage */ }
    clearGlow(); setMarks([]); shown = ''; render(); if (Guide.app.refresh) Guide.app.refresh(); if (msg) Guide.app.toast(msg, 5200);
  }
  Guide.skip = function () { end('Guide skipped. Menu, then Replay tutorial, brings it back.'); };
  Guide.finish = function () { end('That is the guide. The Next strip now says what to do.'); };

  /* a new game starts the guide unless it was skipped before; the new-game box has a tick for it */
  Guide.wanted = function () { let v = null; try { v = localStorage.getItem(PREF); } catch (e) { /* no storage */ } return v !== 'off'; };
  Guide.setWanted = function (on) { try { if (on) localStorage.removeItem(PREF); else localStorage.setItem(PREF, 'off'); } catch (e) { /* no storage */ } };
  Guide.start = function () { const s = S(); if (!s) return; s.tut = { step: STEPS[0].id, flags: {} }; shown = ''; try { localStorage.removeItem(PREF); } catch (e) { /* no storage */ } render(); };
  Guide.replay = function () { Guide.app.running = false; Guide.app.closeSheets(); Guide.start(); };

  /* an event the player caused (main.js): zoom in or out, fit, centre, a decision answered */
  Guide.note = function (flag) { const t = T(); if (!t || !Guide.active) return; (t.flags || (t.flags = {}))[flag] = true; Guide.check(); };

  /* called after every change of state, and about five times a second: marks, rings, the live sentence, and has the step been done? */
  Guide.check = function (force) {
    const t = T(), s = cur(); if (!t || !s || !Guide.active) return; const a = Guide.app, c = ctx();
    if (s.id === 'research' && !t.picked && a.kmap && a.kmap() && a.sheet === 'know') { const id = readyNode(c.s); t.picked = 1; if (id) { const K = a.kmap(); K.select(id); K.reveal && K.reveal(id); } }
    setMarks(Guide.active && s.mark && !a.sheet ? s.mark(c) : []);
    const g = (s.glow ? s.glow(c) : []).join(','), all = g ? [...document.querySelectorAll(g)].slice(0, 1) : [];      // ROUND 11: one lit control (the Laboratory step used to light all four lab kinds)
    if (g !== lastGlow || force || (all[0] && all[0] !== lastEl)) {
      clearGlow(); lastGlow = g; for (const e of all) e.classList.add('tut-glow');
      // the panel is a scrolled column: bring what is lit into view (once per new element, so the player can still scroll it away)
      const e0 = all[0]; if (e0 && e0 !== lastEl) { const box = e0.closest('#side, #kside, #dside'); if (box) { const cr = box.getBoundingClientRect(), er = e0.getBoundingClientRect(); if (er.top < cr.top || er.bottom > cr.bottom) e0.scrollIntoView({ block: er.height > cr.height * 0.8 ? 'start' : 'nearest' }); } } lastEl = e0 || null;
    }
    document.body.classList.toggle('guide-sheet', sheetUp(a));
    const txt = typeof s.text === 'function' ? s.text(c) : s.text; if (txt !== lastText) { lastText = txt; card.querySelector('.gtext').innerHTML = txt; }
    if (s.done && !wasDone && !timer && s.done(c)) {
      const chip = card.querySelector('.gchip'); chip.textContent = 'Done'; chip.className = 'gchip ok'; doneShown = true;
      timer = setTimeout(() => { timer = 0; Guide.next(); }, 1000);
    }
  };
  setInterval(() => { if (Guide.active) Guide.check(); }, 220);

  Guide.init = function (app) { Guide.app = app; build(); };
  root.ExodusGuide = Guide;
})(window);
