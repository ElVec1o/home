/* The lesson only watches. A step is done when the state says so, however the player did it. While it is on, the advice line is silent. */
(function () {
  'use strict';
  const T = window.Tut = { on: false, i: 0 }; let wait = 0, again = 0, sure = 0, told = -1, back = false; const $ = (id) => document.getElementById(id);
  const S = () => App.S, at = (w) => App.view === 'world' && App.sel === w, base = {};
  /* the worlds whose stores cannot last the quiet of this level */
  const small = () => { const a = Data.ORDER.filter((w) => Data.WORLDS[w].cap < Rules.holdNeed(S())).map((w) => w === 'moon' ? 'the Moon' : Data.WORLDS[w].name); return a.length > 1 ? 'the storehouses of ' + a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] + ' are' : 'the storehouse of ' + a[0] + ' is'; };
  /* p may be a function: the words must be true on every level */
  const STEPS = [
    { t: 'This light is us', p: 'Every ring is noise: radio, engines, music. Something far out steers by it. The red circles at the far edge of the map mark stars that have gone out.', lit: null },
    { t: 'The hearing line', p: () => 'Top left: our noise, and a white mark. Under the mark it cannot hear us. Hold the noise there for ' + Rules.holdNeed(S()) + ' weeks in a row and it loses us. Next to it: its Fix. At 100, it has us.', lit: () => $('c-noise') },
    { t: 'Go to Callisto', p: 'Most of your people start at the ice co-op. The small letters on a name show who is there now.', d: 'Your turn: press Callisto on the map.', lit: () => document.querySelector('.tag[data-w=callisto]'), ok: () => at('callisto') || !!S().people.iris.task },
    { t: 'A truth in a drawer', p: 'Iris has Vance’s papers to read. A truth makes worlds trust you, and a world only switches off what it trusts you with.', d: 'Your turn: Iris, Find a truth.', lit: () => at('callisto') ? find('task', 'iris', 'study') : document.querySelector('.tag[data-w=callisto]'), ok: () => S().people.iris.task === 'study' || S().truths.papers.found },
    { t: 'The Children sing', p: 'A red circle beside a name is a stolen transmitter. People there sing to the thing in the dark. Elena is on Mars, and people listen to her.', d: 'Your turn: open Mars. Elena, Talk them out.', lit: () => at('mars') ? find('task', 'elena', 'talk') : document.querySelector('.tag[data-w=mars]'), ok: () => S().people.elena.task === 'talk' || !S().worlds.mars.beam },
    { t: 'Speaking is noise', p: 'An order to a world where you have nobody goes by radio: +3 noise. So send people. Rafa’s oldest friend runs the mirrors on the Moon, the loudest transmitter of all.', d: 'Your turn: Callisto, Saffron Lark, Send.', lit: () => App.view === 'draft' ? null : at('callisto') ? document.querySelector('[data-do="draft:lark"]') : document.querySelector('.tag[data-w=callisto]'), ok: () => (App.view === 'draft' && App.draft.ship === 'lark') || !!S().ships.lark.to },
    { t: 'Rafa to the Moon', p: 'Drift is silent and slow. Torch is fast, and it hears the engine. Both are right sometimes. Loads of stores cost votes.', d: 'Your turn: the Moon, Rafa on board, drift or torch, Send ship.', lit: () => { const d = App.draft; if (App.view !== 'draft' || d.ship !== 'lark') return document.querySelector('[data-do="draft:lark"]') || document.querySelector('.tag[data-w=callisto]'); return d.to !== 'moon' ? document.querySelector('[data-do="to:moon"]') : !d.crew.includes('rafa') ? document.querySelector('[data-do="seat:rafa"]') : $('d-go'); }, ok: () => !!S().ships.lark.to || S().people.rafa.at !== 'callisto' },
    { t: 'The oldest mud', p: 'Lin Mei is on Earth, where the second truth lies in a drill core from Svalbard. Earth is loud, and slow to trust.', d: 'Your turn: open Earth. Lin Mei, Find a truth.', lit: () => at('earth') ? find('task', 'lin', 'study') : document.querySelector('.tag[data-w=earth]'), ok: () => S().people.lin.task === 'study' || S().truths.core.found },
    { t: 'Let a week pass', p: 'The others can work too, if you like. Orders can be taken back until the week ends: that is Undo.', d: 'Your turn: Next week.', lit: () => document.querySelector('[data-do=next]'), arm: () => { base.turn = S().turn; }, ok: () => S().turn > base.turn },
    { t: 'The long quiet', p: () => 'The end is one long held breath. Without beacons a world eats a week of stores each week, and ' + small() + ' too small for the whole of it. So win trust, fill the stores, shut everything together, and have ships with more on their way.', lit: () => $('c-quiet') },
    { t: 'You are not alone', p: 'The line at the bottom names the problem that presses most, and Show me opens the world it means. What to do about it is yours. Messages come with a price written beside each answer.', lit: () => $('foot').querySelector('p') }
  ];
  T.count = STEPS.length; T.last = () => T.i === STEPS.length - 1;
  function find(k, p, t) { return [...document.querySelectorAll('#sheet [data-o]')].find((b) => { const o = JSON.parse(b.dataset.o); return o.k === k && o.p === p && (o.t === t || (o.t === null && b.classList.contains('on'))); }) || null; }
  T.start = (i) => { T.on = true; told = -1; back = false; T.i = Math.min(i || 0, STEPS.length - 1); arm(); setTimeout(T.tick, 350); };
  T.stop = (quiet) => { if (!T.on) return; T.on = false; $('tut').hidden = true; clear(); clearTimeout(again); clearTimeout(wait); wait = 0; Sfx.hush(); if (!quiet && S()) { App.save(); App.render(); } };
  function arm() { sure = 0; clearTimeout(wait); wait = 0; $('tut').classList.remove('ok'); const s = STEPS[T.i]; if (s.arm && S()) s.arm(); }
  function step(d) { if (T.i + d >= STEPS.length) { T.stop(); return; } T.i = Math.max(0, T.i + d); arm(); const s = STEPS[T.i]; back = d < 0 && !!(s.ok && s.ok()); App.save(); App.render(); }
  const clear = () => document.querySelectorAll('.tut-glow').forEach((e) => e.classList.remove('tut-glow'));
  /* back = the player came back to a step that is already done: it stays until he goes on */
  let lastLit = ''; addEventListener('resize', () => { lastLit = ''; });
  T.tick = function () {
    if (!T.on || !S()) return; if (S().over) { T.stop(true); return; } if (!$('modal').hidden) { $('tut').hidden = true; return; } const s = STEPS[T.i], box = $('tut'), done = s.ok && s.ok(); box.hidden = false; if (told !== T.i) { told = T.i; Sfx.say('l' + (T.i + 1)); }
    const go = !s.ok || (back && done);
    UI.put(box, `<div class="strip">${STEPS.map((_, i) => '<i class="' + (i <= T.i ? 'on' : '') + '"></i>').join('')}</div><small>Lesson, step ${T.i + 1} of ${STEPS.length}</small><h2>${s.t}</h2><p>${typeof s.p === 'function' ? s.p() : s.p}</p>${s.d ? '<p class="do">' + (done ? 'Done.' : s.d) + '</p>' : ''}<div class="tks">${!go ? '' : UI.go(T.i === STEPS.length - 1 ? 'Begin' : 'Go on', '', 'tnext', 'want')}${T.i ? UI.go('Back', '', 'tback') : ''}${!go ? UI.go('Skip step', '', 'tnext') : ''}${UI.go(sure ? 'Press again to end it' : 'Skip all', '', 'tskip')}</div>`);
    App.layout(); box.classList.toggle('ok', !!done); if (done && !back && !wait) wait = setTimeout(() => { wait = 0; step(1); }, 900);
    clear(); const e = !done && s.lit && s.lit(); if (e) { e.classList.add('tut-glow'); const k = T.i + (e.dataset.o || e.dataset.do || e.dataset.w || e.id); if (k !== lastLit && $('sheet').contains(e)) e.scrollIntoView({ block: 'center' }); lastLit = k; } T.place(e);
    clearTimeout(again); settle(8);
  };
  /* the map slides for a second after a redraw: the card gives way as soon as the lit thing comes under it, and looks once more at the end */
  function settle(n) { again = setTimeout(() => { const box = $('tut'), e = document.querySelector('.tut-glow'); if (!T.on || box.hidden) return; const a = box.getBoundingClientRect(), b = e && e.getBoundingClientRect(); if (n === 1 || (b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)) T.place(e); if (n > 1) settle(n - 1); }, 120); }
  /* the card stands clear of the lit thing, then of the sheet and the names. When the lit thing is not on the sheet, the sheet may be covered */
  T.place = function (e) {
    const box = $('tut'), u = App.unit(), W = box.offsetWidth, H = box.offsetHeight, sh = $('sheet').hidden ? innerWidth : innerWidth - $('sheet').offsetWidth - 10 * u, lo = $('crew').offsetWidth + 20 * u, r = e && e.getBoundingClientRect(), m = 10 * u, y1 = innerHeight - 62 * u - H, y0 = 64 * u;
    const own = T.room(); const spots = (own ? [[innerWidth - W - m / 2, y0], [innerWidth - W - m / 2, y1]] : [...[0.65, 0.5, 0.8, 0.35].map((k) => [lo + (sh - W - m - lo) * k, y1]), [lo, y1], [sh - W - m, y1], [lo, y0], [sh - W - m, y0], [m, y1], [m, y0], ...(!$('sheet').hidden && !(e && $('sheet').contains(e)) ? [[innerWidth - W - m, y0], [innerWidth - W - m, y1]] : [])]).map(([x, y]) => [Math.max(m, x), Math.max(4, y)]); const over = (q, x, y) => Math.max(0, Math.min(x + W, q.right + 8) - Math.max(x, q.left - 8)) * Math.max(0, Math.min(y + H, q.bottom + 8) - Math.max(y, q.top - 8)); const names = [...document.querySelectorAll('.tag')].map((b) => b.getBoundingClientRect()); const hit = ([x, y]) => (r ? over(r, x, y) * 200 : 0) + ($('sheet').hidden ? 0 : over($('sheet').getBoundingClientRect(), x, y) * (e && $('sheet').contains(e) ? 1 : 0.15)) + names.reduce((n, q) => n + over(q, x, y), 0) - (Math.abs(x - parseFloat(box.style.left)) + Math.abs(y - parseFloat(box.style.top)) < 60 ? 1500 : 0);
    spots.sort((a, b) => hit(a) - hit(b)); box.style.left = spots[0][0] + 'px'; box.style.top = spots[0][1] + 'px';
  };
  /* on a small window the card has a place of its own at the right edge, and the map makes room for it */
  T.room = () => (T.on && !$('tut').hidden && innerWidth < 900 && $('sheet').hidden ? $('tut').offsetWidth + 14 * App.unit() : 0);
  let tapped = 0;      /* a double click is one press */
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#tut button'); if (!b) return; const k = b.dataset.do; if (k !== 'tskip') { const n = performance.now(); if (n - tapped < 350) return; tapped = n; } if (k === 'tnext') step(1); else if (k === 'tback') step(-1); else if (k === 'tskip') { if (sure) T.stop(); else { sure = 1; T.tick(); } } });
})();
