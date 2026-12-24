/* Wiring: input, saves, screens. Holds no rule. */
(function () {
  'use strict';
  const R = Rules, D = Data, { WORLDS, PEOPLE, SHIPS, LEVELS } = D, $ = UI.$, go = UI.go;
  const slot = SaveSlot('edge-v1', { fix: (s) => (s && s.S && s.S.v === 1 && s.S.worlds && s.S.worlds.earth && s.S.truths && s.S.people && s.S.ships && Array.isArray(s.S.log) && Array.isArray(s.S.keys) && typeof s.S.fix === 'number' && D.CREW.every((p) => s.S.people[p]) && D.FLEET.every((h) => s.S.ships[h]) && (!s.S.card || D.CARDS[s.S.card]) && LEVELS[s.S.level] ? s : null) });
  let S = null, back = [], opened = null, peek = false, gloom = false, ended = false, passed = 0, hold = 0; const opt = { level: 'standard', seed: '', lesson: true };
  const App = window.App = { sel: null, view: null, draft: null, seenTruth: {}, get S() { return S; }, tutOn: () => Tut.on && !Tut.last(), undoable: () => back.length > 0 };
  App.unit = () => Math.max(1, Math.min(3, innerWidth * 0.00078, innerHeight * 0.0014));

  const state = () => (S ? { S, tut: Tut.on ? Tut.i : -1, at: Date.now() } : null);
  function save() { if (S) slot.save(state()); }
  App.save = save; App.layout = () => layout();
  App.render = function () {
    if (!S) return; if (twice) { clearTimeout(twice.end); twice = null; $('sheet')._h = ''; } UI.S = S; Scene.set(S); Scene.select(App.sel); if (!S.over) { gloom = S.fix >= (gloom ? 50 : 60); Sfx.mood(gloom ? 'dusk' : 'play'); }
    UI.top(S); UI.crew(S); UI.sheet(S); UI.tags(S); UI.foot(S); layout();
    Scene.route = App.view === 'draft' && App.draft.to ? { from: S.ships[App.draft.ship].at, to: App.draft.to, mode: App.draft.mode, n: R.travel(S, App.draft.ship, App.draft.to, App.draft.mode) } : null;
    if (S.over && !peek) { if (opened !== 'end') { opened = 'end'; const first = !ended; if (first) { ended = true; Sfx.mood(S.over.won ? 'won' : 'lost'); Sfx.say(S.over.won ? 'won' : 'lost'); }
      /* it has lost us: first the sky, with its stars back, then the paper */
      if (first && S.over.won && performance.now() - passed < 1500 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { document.body.classList.add('won'); hold = setTimeout(() => { sky(); if (S && S.over && opened === 'end') UI.end(S); }, WON); } else UI.end(S); } }
    else if ((S.news || S.card) && !opened && performance.now() - passed < LOOK) { clearTimeout(look); look = setTimeout(() => { if (S && !opened && $('modal').hidden) App.render(); }, LOOK - performance.now() + passed + 5); }
    else if (S.news) { if (opened !== 'news') { opened = 'news'; UI.news(S.news); Sfx.play('bad'); } }
    else if (S.card) { if (opened !== S.card) { opened = S.card; UI.card(S); Sfx.play('card'); } }
    Tut.tick();
  };
  /* tell the camera which part of the glass is free */
  const WON = 3400, LOOK = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550; let look = 0;      /* TUNING: ms the sky has to itself after a win, and after a week before its message comes */
  const sky = () => { clearTimeout(hold); hold = 0; document.body.classList.remove('won'); };
  function layout() {
    const u = App.unit(), W = innerWidth, H = innerHeight, sh = $('sheet').hidden ? 0 : $('sheet').offsetWidth + 10 * u; $('zoom').style.right = 10 * u + sh + 'px'; $('zoom').hidden = !!((sh || Tut.room()) && window.Mobile && Mobile.phone);
    if ($('title').hidden) { const c = $('crew').offsetWidth; Scene.free(c ? c + 10 * u : 0, $('top').offsetHeight, W - (sh || Tut.room()), H - $('foot').offsetHeight); } else Scene.free(Math.min(440 * u, W * 0.62) * 0.8, 0, W, H);
  }
  /* every order goes through here: try, tell, keep one step back */
  App.order = function (o) {
    const before = JSON.stringify(S), x = R.act(S, o); if (!x.ok) { UI.toast(x.why, true); Sfx.play('no'); return false; }
    if (o.k === 'card') back = []; else { back.push(before); if (back.length > 40) back.shift(); }
    Sfx.play(o.k === 'switch' ? (S.worlds[o.w].sw[o.s] ? 'on' : 'off') : o.k === 'storm' ? 'bad' : o.k === 'show' || o.k === 'publish' || o.k === 'send' ? 'good' : 'click');
    if (o.k !== 'task') UI.toast(x.said); if (o.k === 'card') { UI.unmodal(); opened = null; } save(); App.render(); return true;
  };
  App.next = function () {
    if (!S) return; if (S.over) { DO.ended(); return; } if (S.card || S.news) { opened = null; passed = 0; App.render(); return; }
    const x = R.next(S); if (!x.ok) { UI.toast(x.why, true); return; } back = []; passed = performance.now(); $('toasts').innerHTML = ''; Sfx.play(S.log.some((l) => l.t === S.turn && l.kind === 'bad') ? 'bad' : 'week'); if (App.view === 'draft' && S.ships[App.draft.ship].to || S.over) App.view = App.sel = null; save(); App.render();
  };
  App.open = function (w) { if (!S) return; App.sel = w; App.view = 'world'; App.draft = null; App.render(); Sfx.play('click'); toSheet(); };
  /* the keyboard goes into a sheet that a key opened, and back to the button it came from. A number key came from nowhere: then Space stays the week */
  let from = null; const named = (b) => (b.dataset.w ? '#labels [data-w="' + b.dataset.w + '"]' : '#' + b.closest('[id]').id + ' [data-do="' + b.dataset.do + '"]');
  function toSheet() { if (!UI.byKey) { from = null; return; } const a = document.activeElement; if (!$('sheet').contains(a)) from = a && a.tagName === 'BUTTON' ? named(a) : null; $('sheet').focus({ preventScroll: true }); }
  App.close = function () {
    App.view = null; App.sel = null; App.draft = null; App.render();
    const b = UI.byKey && from && document.querySelector(from); from = null; if (b) b.focus({ preventScroll: true });
  };
  App.draftOrder = () => ({ k: 'send', ship: App.draft.ship, to: App.draft.to, mode: App.draft.mode, crew: App.draft.crew.slice(), loads: App.draft.loads });
  function start(seed, level, lesson) {
    if (slot.has()) slot.backup(); S = R.create(seed, level); fresh(); App.seenTruth = {}; enter(); if (lesson) Tut.start(0); save(); App.render();
  }
  function enter() { $('title').hidden = true; $('hud').hidden = false; $('labels').hidden = false; UI.unmodal(); layout(); Scene.fit(); }
  function fresh() { sky(); Tut.stop(true); back = []; opened = null; peek = ended = false; App.sel = App.view = App.draft = null; }
  function resume(s) { S = s.S; fresh(); enter(); if (s.tut >= 0) Tut.start(s.tut); App.render(); }
  const newSeed = () => 1 + Math.floor(Math.random() * 99999);
  /* ---- title ---- */
  App.title = function () {
    if (S) slot.keep(state()); sky(); Tut.stop(true); S = null; UI.unmodal(); $('sheet').hidden = true; $('hud').hidden = true; $('labels').hidden = true; $('title').hidden = false; opened = null; const s = slot.load(), old = s && !s.S.over;
    UI.put($('title'), `<div class="side"><h1>Edge of the Solar</h1><p>Something in the dark steers by our noise. You have a seat, a few friends and four ships. Silence eight worlds before it is sure where we are.</p><div class="menu">${old ? go('Continue', 'week ' + s.S.turn, 'continue', 'want') : ''}${go('Quick start', 'Standard', 'quick', old ? '' : 'want')}${go('More options', '', 'options')}${go('How to play', '', 'how')}</div></div><footer><span class="verline">v${VERSION}</span>. ElVec1o's Game Studios. ${slot.persistent ? '' : 'This browser keeps no saves. '}<button class="plain" data-do="film">Watch the opening</button><button class="plain snd" data-do="mute">Sound on</button><button class="plain" data-do="credits">Credits</button></footer>`);
    const show = R.create(7); Scene.set(show); Scene.select(null); Scene.route = null; layout(); Scene.fit(); Sfx.hush(); Sfx.mood('title'); soundWord();
    /* what Quick start needs first, once the title has settled */
    setTimeout(() => { if (!S && !$('title').hidden) Sfx.fetch(['day', 'voice/l1', 'voice/l2', 'voice/l3']); }, 2500);
  };
  const soundWord = () => document.querySelectorAll('.snd').forEach((e) => { e.textContent = 'Sound ' + (Sfx.on ? 'on' : 'off'); });
  function options() { UI.modal(`<h2>A new run</h2><p>How well does it hear, and how long must we hold our breath?</p>${Object.keys(LEVELS).map((k) => `<div class="ans"><button class="tk ${opt.level === k ? 'on' : ''}" data-do="level:${k}" aria-pressed="${opt.level === k}"><span>${LEVELS[k].name}</span></button><small>Hearing line ${LEVELS[k].line}. Hold for ${LEVELS[k].hold} weeks. Fix starts at ${LEVELS[k].fix0}.</small></div>`).join('')}<div class="set"><span>Seed</span><input type="text" id="seed" inputmode="numeric" maxlength="6" placeholder="any" value="${opt.seed}" aria-label="Seed number"><small>The same seed gives the same run.</small></div><div class="set"><span>Lesson</span><button class="tk ${opt.lesson ? 'on' : ''}" data-do="lesson" aria-pressed="${opt.lesson}"><span>${opt.lesson ? 'On' : 'Off'}</span></button></div><div class="tks" style="margin-top:12px">${go('Start', LEVELS[opt.level].name, 'begin', 'want')}${go('Cancel', '', 'shut')}</div>${slot.has() ? '<p style="margin-top:10px">Your saved run is kept as a copy: Menu, then Bring back the last run.</p>' : ''}`); }
  function how() { UI.modal(`<h2>How to play</h2><p class="say">It hears us. Every week that our noise is over the hearing line, its Fix on us grows. At 100 it has us.</p><p><b>To win</b>, keep the noise under the line for ${LEVELS.standard.hold} weeks in a row (Standard). You lose if the Fix reaches 100, if three worlds die, or if the year ends.</p><p><b>Switches</b> make worlds quiet, but beacons bring food, broadcasts keep people calm, and works bring votes. A world only switches off what it trusts you with. In the dark a world eats its stores, and empty shelves call for help, which is noise. A ship can bring more.</p><p><b>Speaking is noise.</b> An order to a world where you have nobody goes by radio. Someone on the spot orders in silence, so send people. Ships that drift are silent and slow; under torch they are fast and heard.</p><p><b>The plan that works:</b> end the singing, find truths and show them, win trust, fill the stores, then shut everything together.</p><p>${window.Mobile && Mobile.touch ? 'One finger turns the map, two fingers move and zoom it. Hold a finger on a button to read what it does.' : 'Keys: Space next week, 1 to 8 worlds, U undo, T truths, L log, M sound, Esc back. Drag turns the map, right drag moves it, the wheel zooms.'}</p>${go('Close', '', 'shut', 'want')}`); }
  function credits() { UI.modal(`<h2>Credits</h2><p>Created by ElVec1o. Code, pictures, music and game writing: Made with Claude. The narrator is a computer voice.</p><p>From the novel <i>The Long Fall, Book One</i> by Shadab, all rights reserved. The game leaves the book on 12 October 2191; what happens then is ours, and simplified for play.</p><p>Earth: NASA Blue Marble, public domain. Lettering: EB Garamond and Inconsolata, SIL Open Font License. 3D: Three.js, MIT.</p><p>2026, v${VERSION}</p>${go('Close', '', 'shut', 'want')}`); }
  function menu() { UI.modal(`<h2>Menu</h2><p>Saved by itself after every order.${slot.persistent ? '' : ' <span class="red">This browser keeps no saves: closing the page ends the run.</span>'}</p><div class="set"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${Sfx.vol.music}" data-vol="music" aria-label="Music volume"></div><div class="set"><span>Voice</span><input type="range" min="0" max="1" step="0.05" value="${Sfx.vol.voice}" data-vol="voice" aria-label="Voice volume"></div><div class="set"><span>Effects</span><input type="range" min="0" max="1" step="0.05" value="${Sfx.vol.fx}" data-vol="fx" aria-label="Effects volume"></div><div class="tks">${go('Go on', '', 'shut', 'want')}${go('Sound ' + (Sfx.on ? 'on' : 'off'), 'M', 'mute')}${go('How to play', '', 'how')}${go('Log', '', 'log')}${go('Lesson again', '', 'relesson')}${document.documentElement.requestFullscreen ? go('Full screen', '', 'full') : ''}${go('Bring back the last run', '', 'restore', '', 'Swaps this run with the copy kept when you last started a new one. Press it again to swap back.')}${go('Title', '', 'totitle')}</div>`); }

  /* ---- presses ---- */
  const DO = {
    close: App.close, next: App.next, menu, how, credits, options, shut: () => { UI.unmodal(); opened = null; if (S) App.render(); },
    truths() { App.view = App.view === 'truths' ? null : 'truths'; App.sel = null; for (const t in S.truths) if (S.truths[t].found) App.seenTruth[t] = 1; App.render(); if (App.view) toSheet(); }, log() { UI.unmodal(); opened = null; App.view = App.view === 'log' ? null : 'log'; App.sel = null; App.render(); if (App.view) toSheet(); },
    undo() { if (!back.length) { UI.toast('Nothing to take back this week.', true); return; } S = JSON.parse(back.pop()); if (App.view === 'draft' && S.ships[App.draft.ship].to) App.view = null; UI.toast('Taken back.'); save(); App.render(); },
    advice() { const a = Advice.hint(S); if (a && a.w) App.open(a.w); }, crew() { App.view = App.view === 'crew' ? null : 'crew'; App.sel = null; App.render(); if (App.view) toSheet(); }, film() { Tut.stop(true); $('title').hidden = true; UI.unmodal(); Intro.play(App.title); }, skipfilm: () => Intro.stop(),
    zin: () => Scene.zoom(0.8), zout: () => Scene.zoom(1.25), zfit: () => Scene.fit(),
    quick: () => start(newSeed(), 'standard', true), begin() { const v = parseInt(($('seed') || {}).value, 10); start(v > 0 ? v : newSeed(), opt.level, opt.lesson); }, lesson() { opt.seed = $('seed').value; opt.lesson = !opt.lesson; options(); },
    continue() { const s = slot.load(); if (s) resume(s); else UI.toast('The saved run could not be read.', true); }, newrun() { UI.unmodal(); opened = null; options(); }, ended() { sky(); peek = false; opened = null; App.render(); }, sameseed: () => start(S.seed, S.level, false), lookend() { peek = true; opened = null; UI.unmodal(); App.render(); }, totitle: () => App.title(),
    newsok() { delete S.news; opened = null; UI.unmodal(); save(); App.render(); }, mute() { Sfx.mute(); soundWord(); if (!$('modal').hidden) menu(); else if (S) UI.toast('Sound ' + (Sfx.on ? 'on' : 'off')); }, relesson() { if (S.over) { UI.toast('This run is over. The lesson needs a new one.', true); return; } UI.unmodal(); opened = null; Tut.start(0); App.render(); },
    full() { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => UI.toast('This browser does not allow full screen here.', true)); }, restore() { save(); const s = slot.restore(); if (s) resume(s); else UI.toast('There is no earlier run.', true); },
    scroll() { const b = $('sheet').querySelector('.body'); b.scrollBy({ top: b.clientHeight * 0.8, behavior: 'smooth' }); },
    send() { const o = App.draftOrder(), no = R.canDo(S, o); if (no) { UI.toast(no, true); Sfx.play('no'); return; } const from = S.ships[o.ship].at; App.view = 'world'; App.sel = from; App.order(o); },
    less() { App.draft.loads = Math.max(0, App.draft.loads - 1); App.render(); }, moreload() { const m = Math.min(SHIPS[App.draft.ship].loads, S.votes); if (App.draft.loads >= m) UI.toast(m < SHIPS[App.draft.ship].loads ? 'No votes for more stores.' : 'The hold is full.', true); else { App.draft.loads++; App.render(); } }
  };
  const DO1 = {
    person(p) { const q = S.people[p]; if (q.ship) { UI.toast(PEOPLE[p].name + ' is on the way to ' + UI.the(S.ships[q.ship].to) + '.'); App.open(S.ships[q.ship].to); return; } App.open(q.at); const e = $('p-' + p); if (e) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    ship(h) { const x = S.ships[h]; if (x.to) { UI.toast('The ' + SHIPS[h].name + ' reaches ' + UI.the(x.to) + ' in ' + UI.wk(x.left) + '.'); App.open(x.to); } else DO1.draft(h); },
    draft(h) { App.draft = { ship: h, to: null, mode: 'drift', crew: [], loads: 0 }; App.sel = S.ships[h].at; App.view = 'draft'; App.render(); Sfx.play('click'); },
    to(w) { if (w === S.ships[App.draft.ship].at) { UI.toast('The ship is already there.', true); return; } App.draft.to = w; App.render(); Sfx.play('click'); }, mode(m) { App.draft.mode = m; App.render(); Sfx.play('click'); },
    seat(p) { const a = App.draft.crew, i = a.indexOf(p); if (i >= 0) a.splice(i, 1); else { if (!R.awake(S, p)) { UI.toast(PEOPLE[p].name + ' cannot travel yet.', true); return; } if (a.length >= SHIPS[App.draft.ship].seats) { UI.toast('No seat left.', true); return; } a.push(p); } App.render(); Sfx.play('click'); },
    level(k) { opt.seed = $('seed').value; opt.level = k; options(); }
  };
  /* a button that asks twice: the second press counts only while the question stands, and not as the tail of a double click. TUNING: ms */
  const TWICE = { min: 500, max: 4000 }; let twice = null;
  const calm = () => { if (twice) App.render(); };      /* every redraw takes the question back */
  function press(b) {
    if ($('modal').contains(b) && !UI.cardReady()) return; const ask = b.dataset.twice && !b.classList.contains('off') ? b.dataset.o : null, n = performance.now();
    if (ask && twice && twice.o === ask) { if (n - twice.at < TWICE.min) return; clearTimeout(twice.end); twice = null; App.order(JSON.parse(ask)); return; }
    if (twice && b.dataset.do !== 'scroll') { const o = b.dataset.o, d = b.dataset.do; calm(); if (!b.isConnected) b = [...document.querySelectorAll('button')].find((x) => x.dataset.o === o && x.dataset.do === d) || b; }
    if (ask) { twice = { o: ask, at: n, end: setTimeout(calm, TWICE.max) }; b.firstChild.textContent = b.dataset.twice; return; }
    /* a double click on Next week is one week */
    if (b.dataset.do === 'next') { if (n - passed < 350) return; passed = n; }
    if (b.dataset.w) { if (App.view === 'draft') DO1.to(b.dataset.w); else App.open(b.dataset.w); return; }
    if (b.dataset.o) { App.order(JSON.parse(b.dataset.o)); return; }
    const [k, v] = (b.dataset.do || '').split(':'); if (v !== undefined && DO1[k]) DO1[k](v); else if (DO[k]) DO[k]();
  }
  document.addEventListener('click', (e) => { let b = e.target.closest && e.target.closest('button'); if (b && b.classList.contains('tag') && e.detail > 0) b = UI.nameAt(e.clientX, e.clientY) || b; if (b && (b.dataset.do || b.dataset.o || b.dataset.w)) press(b);
    /* after a mouse or a finger no button keeps the keyboard, or Space would press it again instead of passing the week */
    const a = document.activeElement; if (e.detail > 0 && a && a.tagName === 'BUTTON') a.blur(); });
  addEventListener('pointerdown', () => { UI.byKey = false; }, true); addEventListener('keydown', () => { UI.byKey = true; }, true);
  document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.vol; if (k) { Sfx.vol[k] = +e.target.value; Sfx.set(); } });
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !$('boot').hidden) return; const m = !$('modal').hidden;
    if (e.target.tagName === 'INPUT' && e.key !== 'Escape') { if (e.key === 'Enter' && e.target.id === 'seed' && UI.keyReady()) DO.begin(); return; }
    if (e.repeat && e.key === 'Enter' && e.target.tagName === 'BUTTON') { e.preventDefault(); return; }
    if (m && !UI.keyReady()) { if (e.key !== 'Tab') e.preventDefault(); return; }
    if (e.key === 'Escape') { if (m) { if (S && opened && (S.over || S.card || S.news) && ['end', 'news', S.card].includes(opened)) return; DO.shut(); } else if (App.view) App.close(); else if (S) menu(); return; }
    if (!m && !S && !e.repeat && e.code === 'KeyM') { DO.mute(); return; }
    if (m || !S || e.repeat) return; if (!['Enter', ' ', 'Tab'].includes(e.key)) calm(); if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); App.next(); return; }
    if (/^Digit[1-8]$/.test(e.code)) { const w = D.ORDER[+e.code[5] - 1]; if (App.view === 'draft') DO1.to(w); else App.open(w); return; }
    const k = { KeyU: 'undo', KeyT: 'truths', KeyL: 'log', KeyM: 'mute', Equal: 'zin', Minus: 'zout', Digit0: 'zfit' }[e.code]; if (k) DO[k]();
  });
  /* the map: drag turns, right drag moves, wheel zooms by amount, a press picks the nearest world */
  { const c = $('sky'); let d = null; const pts = new Map(); let two = null; const span = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; }; c.addEventListener('contextmenu', (e) => e.preventDefault());
    /* a finger that lands on a name still moves the map; the name keeps its own tap */
    const on = (k, f) => { c.addEventListener(k, f); $('labels').addEventListener(k, (e) => { if (e.pointerType === 'touch') f(e); }); };
    on('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { two = span(); if (d) d.far = 99; return; } if (pts.size > 2) return; d = { x: e.clientX, y: e.clientY, far: 0, b: e.button }; if (e.currentTarget === c) c.setPointerCapture(e.pointerId); if (document.activeElement) document.activeElement.blur(); });
    on('pointermove', (e) => { if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (two && pts.size >= 2) { const q = span(); Scene.zoom(two.r / q.r); Scene.panBy(q.x - two.x, q.y - two.y); two = q; return; } if (!d) { c.style.cursor = S && near(e, 30) ? 'pointer' : ''; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.far += Math.abs(dx) + Math.abs(dy); if (d.far > 5) { c.classList.add('drag'); if (d.b === 2 || e.shiftKey) Scene.panBy(dx, dy); else Scene.turnBy(dx, dy); } });
    const up = (e) => { pts.delete(e.pointerId); if (two) { if (pts.size < 2) { two = null; const r = [...pts.values()][0]; if (r && d) { d.x = r.x; d.y = r.y; d.far = 99; } } if (pts.size) return; } if (d && d.far <= 5 && S && e.type === 'pointerup' && e.currentTarget === c) { const w = near(e, 34); if (w) { if (App.view === 'draft') DO1.to(w); else App.open(w); } else if (App.view) App.close(); } d = null; c.classList.remove('drag'); }; on('pointerup', up); on('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); let y = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); y = Math.max(-120, Math.min(120, y)); Scene.zoom(Math.exp(y * (e.ctrlKey ? 0.008 : 0.0016))); }, { passive: false });
    function near(e, r) { let best = null, bd = r; for (const w of D.ORDER) { const p = Scene.where(w); if (!p) continue; const q = Math.hypot(p.x - e.clientX, p.y - e.clientY) - p.r; if (q < bd) { bd = q; best = w; } } return best; } }
  /* gesturestart: iPhones zoom the page by a pinch whatever the viewport tag says */
  if (window.Mobile && Mobile.touch) for (const k of ['contextmenu', 'gesturestart']) document.addEventListener(k, (e) => e.preventDefault(), { passive: false });
  addEventListener('resize', () => { if (!$('hud').hidden) UI.resized(); layout(); if (Scene.ok) { Scene.fit(); Scene.stage.renderOnce(); } if (S) { $('sheet')._h = ''; App.render(); } });
  slot.auto(state);

  /* ---- boot: letters first, then the sky ---- */
  (async function () {
    if (window.gameLost) return;
    const bar = $('bootbar'), say = (t, n) => { $('bootline').textContent = t; bar.style.width = n + '%'; }; Tip.init(); say('Loading the lettering', 20);
    /* the first visit opens with the film, and the film needs its sound: ask for it first */
    const film = !Intro.seen() && !matchMedia('(prefers-reduced-motion: reduce)').matches; let part = 0, tell = null; const sound = Sfx.fetch(film ? Intro.FILES.concat('fx') : ['fx', 'title'], (p) => { part = p; if (tell) tell(); });
    /* the title's music comes while the film runs, so that no silence follows it */
    if (film) sound.then(() => Sfx.fetch(['title']));
    const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]); await wait(Promise.all([document.fonts.load('40px Garamond12'), document.fonts.load('14px Slip')]).catch(() => 0), 6000);
    document.querySelector('#boot h1').style.fontFamily = 'Garamond12'; say('Loading the sky', 45);
    const slow = setTimeout(() => say('Still waiting for the 3D library', 55), 6000);
    try { await Scene.start($('sky')); } catch (e) { clearTimeout(slow); console.error(e); say('The sky could not be drawn. Check the connection, then reload the page. This game needs WebGL.', 55); return; }
    clearTimeout(slow); Scene.onLabels = UI.placeTags; Scene.set(R.create(7)); Scene.stage.renderOnce(); if (window.gameLost) return; soundWord();
    if (film && Sfx.on) { tell = () => say('Loading the opening', 60 + 38 * part); tell(); await wait(sound, 25000); tell = null; if (window.gameLost) return; }
     say(window.Mobile && Mobile.touch ? 'Tap to start. Headphones recommended.' : 'Press any key. Headphones recommended.', 100);
    const open = (e) => { if (window.Mobile && Mobile.blocked) return; if (e.type === 'keydown' && (e.metaKey || e.ctrlKey)) return; removeEventListener('keydown', open); removeEventListener('click', open); $('boot').hidden = true; if (Intro.seen() || matchMedia('(prefers-reduced-motion: reduce)').matches) App.title(); else Intro.play(App.title); }; addEventListener('keydown', open); addEventListener('click', open);
  })();
})();
