/* Wiring: input, saves, screens. Holds no rule. */
(function () {
  'use strict';
  const R = Rules, D = Data, { WORLDS, PEOPLE, SHIPS, LEVELS } = D, $ = UI.$, go = UI.go;
  const slot = SaveSlot('edge-v1', { fix: (s) => (s && s.S && s.S.v === 1 && s.S.worlds && s.S.worlds.earth && s.S.truths && LEVELS[s.S.level] ? s : null) });
  let S = null, back = [], opened = null, peek = false; const opt = { level: 'standard', seed: '', lesson: true };
  const App = window.App = { sel: null, view: null, draft: null, seenTruth: {}, get S() { return S; }, tutOn: () => Tut.on, undoable: () => back.length > 0 };
  App.unit = () => Math.max(1, Math.min(3, innerWidth * 0.00078, innerHeight * 0.0014));

  function save() { if (S) slot.save({ S, tut: Tut.on ? Tut.i : -1, at: Date.now() }); }
  App.save = save;
  App.render = function () {
    if (!S) return; UI.S = S; Scene.set(S); Scene.select(App.sel); Sfx.noise(R.loud(S).total);
    UI.top(S); UI.crew(S); UI.sheet(S); UI.tags(S); UI.foot(S); layout();
    Scene.route = App.view === 'draft' && App.draft.to ? { from: S.ships[App.draft.ship].at, to: App.draft.to, mode: App.draft.mode, n: R.travel(S, App.draft.ship, App.draft.to, App.draft.mode) } : null;
    if (S.over && !peek) { if (opened !== 'end') { opened = 'end'; UI.end(S); Sfx.play('end'); } }
    else if (S.news) { if (opened !== 'news') { opened = 'news'; UI.news(S.news); Sfx.play('bad'); } }
    else if (S.card && !Tut.on) { if (opened !== S.card) { opened = S.card; UI.card(S); Sfx.play('card'); } }
    Tut.tick();
  };
  function layout() {
    const u = App.unit(), sh = $('sheet').hidden ? 0 : $('sheet').offsetWidth + 10 * u; $('zoom').style.right = 10 * u + sh + 'px'; $('zoom').hidden = !!(sh && window.Mobile && Mobile.phone);
    if ($('title').hidden) Scene.free((sh - $('crew').offsetWidth) / 2, 0); else Scene.free(-Math.min(440 * u, innerWidth * 0.62) / 2, 0);
  }
  /* every order goes through here: try, tell, keep one step back */
  App.order = function (o) {
    const before = JSON.stringify(S), x = R.act(S, o); if (!x.ok) { UI.toast(x.why, true); Sfx.play('no'); return false; }
    if (o.k === 'card') back = []; else { back.push(before); if (back.length > 40) back.shift(); }
    Sfx.play(o.k === 'switch' ? (S.worlds[o.w].sw[o.s] ? 'on' : 'off') : o.k === 'storm' ? 'bad' : o.k === 'show' || o.k === 'publish' || o.k === 'send' ? 'good' : 'click');
    if (o.k !== 'task') UI.toast(x.said); if (o.k === 'card') { UI.unmodal(); opened = null; } save(); App.render(); return true;
  };
  App.next = function () {
    if (!S || S.over) return; if (S.card) { if (Tut.on) { UI.toast('Finish or skip the lesson first.', true); return; } opened = null; App.render(); return; }
    const x = R.next(S); if (!x.ok) { UI.toast(x.why, true); return; } back = []; Sfx.play(S.log.some((l) => l.t === S.turn && l.kind === 'bad') ? 'bad' : 'week'); if (App.view === 'draft' && S.ships[App.draft.ship].to) App.view = null; save(); App.render();
  };
  App.open = function (w) { if (!S) return; App.sel = w; App.view = 'world'; App.draft = null; App.render(); Sfx.play('click'); };
  App.close = function () { App.view = null; App.sel = null; App.draft = null; App.render(); };
  App.draftOrder = () => ({ k: 'send', ship: App.draft.ship, to: App.draft.to, mode: App.draft.mode, crew: App.draft.crew.slice(), loads: App.draft.loads });
  function start(seed, level, lesson) {
    if (slot.has()) slot.backup(); S = R.create(seed, level); back = []; opened = null; peek = false; App.seenTruth = {}; App.sel = App.view = App.draft = null; enter(); if (lesson) Tut.start(0); save(); App.render();
  }
  function enter() { $('title').hidden = true; $('hud').hidden = false; $('labels').hidden = false; UI.unmodal(); layout(); Scene.fit(); }
  function resume(s) { S = s.S; back = []; opened = null; peek = false; enter(); if (s.tut >= 0) Tut.start(s.tut); App.render(); }
  const newSeed = () => 1 + Math.floor(Math.random() * 99999);
  /* ---- title ---- */
  App.title = function () {
    Tut.stop(true); save(); S = null; UI.unmodal(); $('sheet').hidden = true; $('hud').hidden = true; $('labels').hidden = true; $('title').hidden = false; opened = null; const s = slot.load(), old = s && !s.S.over;
    UI.put($('title'), `<div class="side"><h1>Edge of the Solar</h1><p>Something in the dark steers by our noise. You have a seat, a few friends and four ships. Silence eight worlds before it is sure where we are.</p><div class="menu">${old ? go('Continue', 'week ' + s.S.turn, 'continue', 'want') : ''}${go('Quick start', 'Standard', 'quick', old ? '' : 'want')}${go('More options', '', 'options')}${go('How to play', '', 'how')}</div></div><footer><span class="verline">v${VERSION}</span>. ElVec1o's Game Studios. ${slot.persistent ? '' : 'This browser keeps no saves. '}<button class="plain" data-do="film">Watch the opening</button><button class="plain" data-do="credits">Credits</button></footer>`);
    const show = R.create(7); Scene.set(show); Scene.select(null); Scene.route = null; layout(); Scene.fit(); Sfx.noise(20);
  };
  function options() { UI.modal(`<h2>A new run</h2><p>How well does it hear, and how long must we hold our breath?</p>${Object.keys(LEVELS).map((k) => `<div class="ans"><button class="tk ${opt.level === k ? 'on' : ''}" data-do="level:${k}" aria-pressed="${opt.level === k}"><span>${LEVELS[k].name}</span></button><small>Hearing line ${LEVELS[k].line}. Hold for ${LEVELS[k].hold} weeks. Fix starts at ${LEVELS[k].fix0}.</small></div>`).join('')}<div class="set"><span>Seed</span><input type="text" id="seed" inputmode="numeric" maxlength="6" placeholder="any" value="${opt.seed}" aria-label="Seed number"><small>The same seed gives the same messages.</small></div><div class="set"><span>Lesson</span><button class="tk ${opt.lesson ? 'on' : ''}" data-do="lesson" aria-pressed="${opt.lesson}"><span>${opt.lesson ? 'On' : 'Off'}</span></button></div><div class="tks" style="margin-top:12px">${go('Start', LEVELS[opt.level].name, 'begin', 'want')}${go('Cancel', '', 'shut')}</div>${slot.has() ? '<p style="margin-top:10px">Your saved run is kept as a copy: Menu, then Bring back the last run.</p>' : ''}`); }
  function how() { UI.modal(`<h2>How to play</h2><p class="say">It hears us. Every week that our noise is over the hearing line, its Fix on us grows. At 100 it has us.</p><p><b>To win</b>, keep the noise under the line for ${LEVELS.standard.hold} weeks in a row (Standard). You lose if the Fix reaches 100, if three worlds die, or if the year ends.</p><p><b>Switches</b> make worlds quiet, but beacons bring food, broadcasts keep people calm, and works bring votes. A world only switches off what it trusts you with.</p><p><b>Speaking is noise.</b> An order to a world where you have nobody goes by radio. Someone on the spot orders in silence, so send people. Ships that drift are silent and slow; under torch they are fast and heard.</p><p><b>The plan that works:</b> end the singing, find truths and show them, win trust, fill the stores, then shut everything together.</p><p>${window.Mobile && Mobile.touch ? 'One finger turns the map, two fingers move and zoom it. Hold a finger on a button to read what it does.' : 'Keys: Space next week, 1 to 8 worlds, U undo, T truths, L log, M sound, Esc back. Drag turns the map, right drag moves it, the wheel zooms.'}</p>${go('Close', '', 'shut', 'want')}`); }
  function credits() { UI.modal(`<h2>Credits</h2><p>Created by ElVec1o. Code, pictures, music and game writing: Made with Claude.</p><p>From the novel <i>The Long Fall, Book One</i> by Shadab, all rights reserved. The game leaves the book on 12 October 2191; what happens then is ours, and simplified for play.</p><p>Earth: NASA Blue Marble, public domain. Lettering: EB Garamond and Inconsolata, SIL Open Font License. 3D: Three.js, MIT.</p><p>2026, v${VERSION}</p>${go('Close', '', 'shut', 'want')}`); }
  function menu() { UI.modal(`<h2>Menu</h2><p>Saved by itself after every order.${slot.persistent ? '' : ' <span class="red">This browser keeps no saves: closing the page ends the run.</span>'}</p><div class="set"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${Sfx.vol.music}" data-vol="music" aria-label="Music volume"></div><div class="set"><span>Effects</span><input type="range" min="0" max="1" step="0.05" value="${Sfx.vol.fx}" data-vol="fx" aria-label="Effects volume"></div><div class="tks">${go('Go on', '', 'shut', 'want')}${go('Sound ' + (Sfx.on ? 'on' : 'off'), 'M', 'mute')}${go('How to play', '', 'how')}${go('Log', '', 'log')}${go('Lesson again', '', 'relesson')}${go('Full screen', '', 'full')}${go('Bring back the last run', '', 'restore', '', 'Swaps this run for the copy kept when you last started a new one.')}${go('Title', '', 'totitle')}</div>`); }

  /* ---- presses ---- */
  const DO = {
    close: App.close, next: App.next, menu, how, credits, options, shut: () => { UI.unmodal(); opened = null; if (S) App.render(); },
    truths() { App.view = App.view === 'truths' ? null : 'truths'; App.sel = null; for (const t in S.truths) if (S.truths[t].found) App.seenTruth[t] = 1; App.render(); }, log() { UI.unmodal(); opened = null; App.view = App.view === 'log' ? null : 'log'; App.sel = null; App.render(); },
    undo() { if (!back.length) { UI.toast('Nothing to take back this week.', true); return; } S = JSON.parse(back.pop()); if (App.view === 'draft' && S.ships[App.draft.ship].to) App.view = null; UI.toast('Taken back.'); save(); App.render(); },
    advice() { const a = Advice.hint(S); if (a && a.w) App.open(a.w); }, crew() { App.view = App.view === 'crew' ? null : 'crew'; App.sel = null; App.render(); }, film() { Tut.stop(true); $('title').hidden = true; UI.unmodal(); Intro.play(App.title); }, skipfilm: () => Intro.stop(),
    zin: () => Scene.zoom(0.8), zout: () => Scene.zoom(1.25), zfit: () => Scene.fit(),
    quick: () => start(newSeed(), 'standard', true), begin() { const v = parseInt(($('seed') || {}).value, 10); start(v > 0 ? v : newSeed(), opt.level, opt.lesson); }, lesson() { opt.seed = $('seed').value; opt.lesson = !opt.lesson; options(); },
    continue() { const s = slot.load(); if (s) resume(s); else UI.toast('The saved run could not be read.', true); }, newrun() { UI.unmodal(); options(); }, sameseed: () => start(S.seed, S.level, false), lookend() { peek = true; UI.unmodal(); }, totitle: () => App.title(),
    newsok() { delete S.news; opened = null; UI.unmodal(); save(); App.render(); }, mute() { Sfx.mute(); if (!$('modal').hidden) menu(); else UI.toast('Sound ' + (Sfx.on ? 'on' : 'off')); }, relesson() { UI.unmodal(); opened = null; Tut.start(0); App.render(); },
    full() { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => UI.toast('This browser does not allow full screen here.', true)); }, restore() { const s = slot.restore(); if (s) resume(s); else UI.toast('There is no earlier run.', true); },
    scroll() { const b = $('sheet').querySelector('.body'); b.scrollBy({ top: b.clientHeight * 0.8, behavior: 'smooth' }); },
    send() { const o = App.draftOrder(), no = R.canDo(S, o); if (no) { UI.toast(no, true); Sfx.play('no'); return; } App.view = 'world'; App.sel = S.ships[o.ship].at; App.order(o); },
    less() { App.draft.loads = Math.max(0, App.draft.loads - 1); App.render(); }, moreload() { const m = Math.min(SHIPS[App.draft.ship].loads, S.votes); if (App.draft.loads >= m) UI.toast(m < SHIPS[App.draft.ship].loads ? 'No votes for more stores.' : 'The hold is full.', true); else { App.draft.loads++; App.render(); } }
  };
  const DO1 = {
    person(p) { const q = S.people[p]; if (q.ship) { UI.toast(PEOPLE[p].name + ' is on the way to ' + WORLDS[S.ships[q.ship].to].name + '.'); App.open(S.ships[q.ship].to); return; } App.open(q.at); const e = $('p-' + p); if (e) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    ship(h) { const x = S.ships[h]; if (x.to) { UI.toast('The ' + SHIPS[h].name + ' reaches ' + WORLDS[x.to].name + ' in ' + UI.wk(x.left) + '.'); App.open(x.to); } else DO1.draft(h); },
    draft(h) { App.draft = { ship: h, to: null, mode: 'drift', crew: [], loads: 0 }; App.sel = S.ships[h].at; App.view = 'draft'; App.render(); Sfx.play('click'); },
    to(w) { if (w === S.ships[App.draft.ship].at) { UI.toast('The ship is already there.', true); return; } App.draft.to = w; App.render(); Sfx.play('click'); }, mode(m) { App.draft.mode = m; App.render(); Sfx.play('click'); },
    seat(p) { const a = App.draft.crew, i = a.indexOf(p); if (i >= 0) a.splice(i, 1); else { if (!R.awake(S, p)) { UI.toast(PEOPLE[p].name + ' cannot travel yet.', true); return; } if (a.length >= SHIPS[App.draft.ship].seats) { UI.toast('No seat left.', true); return; } a.push(p); } App.render(); Sfx.play('click'); },
    level(k) { opt.seed = $('seed').value; opt.level = k; options(); }
  };
  let twice = null;
  function press(b) {
    if ($('modal').contains(b) && !UI.cardReady()) return;
    if (b.dataset.w) { if (App.view === 'draft') DO1.to(b.dataset.w); else App.open(b.dataset.w); return; }
    if (b.dataset.o) { const o = JSON.parse(b.dataset.o); if (b.dataset.twice && !b.classList.contains('off') && twice !== b.dataset.o) { twice = b.dataset.o; b.firstChild.textContent = b.dataset.twice; setTimeout(() => { if (twice === b.dataset.o) { twice = null; if (S) { $('sheet')._h = ''; App.render(); } } }, 4000); return; } twice = null; App.order(o); return; }
    const [k, v] = (b.dataset.do || '').split(':'); if (v !== undefined && DO1[k]) DO1[k](v); else if (DO[k]) DO[k]();
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && (b.dataset.do || b.dataset.o || b.dataset.w)) press(b); });
  document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.vol; if (k) { Sfx.vol[k] = +e.target.value; Sfx.set(); } });
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT)$/.test(e.target.tagName) || !$('boot').hidden) return; const m = !$('modal').hidden;
    if (m && !UI.keyReady()) { if (e.key !== 'Tab') e.preventDefault(); return; }
    if (e.key === 'Escape') { if (m) { if (S && (S.over || S.card || S.news) && ['end', 'news', S.card].includes(opened)) return; DO.shut(); } else if (App.view) App.close(); else if (S) menu(); return; }
    if (m || !S || e.repeat) return; if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); App.next(); return; }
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
  if (window.Mobile && Mobile.touch) document.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', () => { if (!$('hud').hidden) UI.resized(); layout(); if (Scene.ok) { Scene.fit(); Scene.stage.renderOnce(); } if (S) { $('sheet')._h = ''; App.render(); } });
  slot.auto(() => (S ? { S, tut: Tut.on ? Tut.i : -1, at: Date.now() } : null));

  /* ---- boot: letters first, then the sky ---- */
  (async function () {
    const bar = $('bootbar'), say = (t, n) => { $('bootline').textContent = t; bar.style.width = n + '%'; }; Tip.init(); say('Loading the lettering', 20);
    const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]); await wait(Promise.all([document.fonts.load('40px Garamond12'), document.fonts.load('14px Slip')]).catch(() => 0), 6000);
    document.querySelector('#boot h1').style.fontFamily = 'Garamond12'; say('Loading the sky', 45);
    const slow = setTimeout(() => say('Still waiting for the 3D library', 55), 6000);
    try { await Scene.start($('sky')); } catch (e) { clearTimeout(slow); console.error(e); say('The sky could not be drawn. Check the connection, then reload the page. This game needs WebGL.', 55); return; }
    clearTimeout(slow); Scene.onLabels = UI.placeTags; Scene.set(R.create(7)); Scene.stage.renderOnce(); say(window.Mobile && Mobile.touch ? 'Tap to start. Headphones recommended.' : 'Press any key. Headphones recommended.', 100);
    const open = (e) => { if (e.type === 'keydown' && (e.metaKey || e.ctrlKey)) return; removeEventListener('keydown', open); removeEventListener('click', open); $('boot').hidden = true; if (Intro.seen() || matchMedia('(prefers-reduced-motion: reduce)').matches) App.title(); else Intro.play(App.title); }; addEventListener('keydown', open); addEventListener('click', open);
  })();
})();
