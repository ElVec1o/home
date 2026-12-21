/*
 * PROXIMA III: Landfall, the guided tutorial (the one guide; it replaces the old "First steps" card).
 *
 * Same idea as Sotto's tutorial.js: a skippable card with one short sentence per step, the buttons it talks about lit, a marker on the map, and it moves on
 * only when the player has really done the thing (the town is read, never changed, except that the lesson tops the funds up if the player spent them
 * elsewhere, and says so). The card, the marker and the lit buttons are drawn by main.js (host.draw); this file only decides what to say and when it is done.
 *
 * The lesson builds one new street east, west, north or south of the starter town: road, power line, pipe, reactor, water plant, dome, oxygen plant,
 * housing and farms, laid out by plan() on ground that is really free. Constants are labelled MODEL, TUNING or SOURCE.
 */
(function (root) {
  'use strict';
  const Sx = typeof module !== 'undefined' && module.exports ? require('./settle.js') : root.Settle;
  const N = Sx.N;
  const SPARE = 120;                    // TUNING: credits kept in hand after a lesson purchase; the lesson tops the treasury up to the price of the next building step plus this if the player spent the money elsewhere, and says so

  /* ---------- the lesson's street, laid out in a frame (u outward from the town, v sideways) on ground that is really free ---------- */
  const DIRS = [{ ux: 1, uy: 0, vx: 0, vy: 1 }, { ux: -1, uy: 0, vx: 0, vy: 1 }, { ux: 0, uy: 1, vx: 1, vy: 0 }, { ux: 0, uy: -1, vx: 1, vy: 0 }];
  // in tiles, u outward from the last street tile of the town (u 1 is the first new tile), v sideways; D is where the dome stands (the street ends there)
  const local = (D) => ({ road: [1, D, 0, 0], reactor: [1, 3, -4, -2], water: [1, 2, 1, 2], oxygen: [4, 5, 1, 2], house: [D - 8, D - 1, -1, -1], farm: [D - 4, D - 1, 1, 1] });   /* v0.81: one row, the row the street's power line runs beside: a second row stayed idle ('needs a power line right beside it') and the lesson taught a layout that does not work */
  function build(W, pl) {
    const d = DIRS[pl.di], L = local(pl.D), at = (u, v) => [pl.x + d.ux * u + d.vx * v, pl.y + d.uy * u + d.vy * v];
    const rect = (r) => { const a = at(r[0], r[2]), b = at(r[1], r[3]); return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }; };
    const P = { di: pl.di, x: pl.x, y: pl.y, D: pl.D, dir: d, road: rect(L.road), reactor: rect(L.reactor), water: rect(L.water), oxygen: rect(L.oxygen), house: rect(L.house), farm: rect(L.farm) };
    const dc = at(pl.D, 0), a0 = at(1, 0); P.dome = { x: dc[0], y: dc[1] }; P.start = { x: a0[0], y: a0[1] };
    return P;
  }
  function plan(W, fixed) {
    if (!W) return null;
    if (fixed) return build(W, fixed);
    const BC = root.BuildCheck || require('./buildcheck.js');
    let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    for (let t = 0; t < W.road.length; t++) if (W.road[t]) { const x = t % N, y = (t / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    let best = null;
    for (let di = 0; di < DIRS.length; di++) {
      const d = DIRS[di], cand = [];                                   // the street tiles on the edge of the town that face this way
      for (let t = 0; t < W.road.length; t++) if (W.road[t]) { const x = t % N, y = (t / N) | 0; if (d.ux ? x === (d.ux > 0 ? x1 : x0) : y === (d.uy > 0 ? y1 : y0)) cand.push([x, y]); }
      for (const [x, y] of cand) for (const D of [10, 12, 14]) {
        const P = build(W, { di, x, y, D }); let ok = true;
        for (let yy = P.road.y0; yy <= P.road.y1 && ok; yy++) for (let xx = P.road.x0; xx <= P.road.x1; xx++) { const q = Sx.canLine(W, 'road', xx, yy); if (!Sx.inb(xx, yy) || (!q.ok && q.why !== 'Already there.')) { ok = false; break; } }
        for (const key of ['reactor', 'water', 'oxygen']) { const r = P[key]; for (let yy = r.y0; yy <= r.y1 && ok; yy++) for (let xx = r.x0; xx <= r.x1; xx++) if (BC.groundTile(W, xx, yy).s !== 1) { ok = false; break; } }
        for (const key of ['house', 'farm']) { const r = P[key]; for (let yy = r.y0; yy <= r.y1 && ok; yy++) for (let xx = r.x0; xx <= r.x1; xx++) if (!Sx.canZone(W, xx, yy) || W.zb[yy * N + xx]) { ok = false; break; } }
        if (ok && !Sx.buildable(W, P.dome.x, P.dome.y)) ok = false;
        if (ok && !W.domes.every((q) => q.gone || Math.hypot(q.x - P.dome.x, q.y - P.dome.y) >= q.r + Sx.STRUCT.dome.r - 3)) ok = false;
        if (ok) { const score = Math.hypot(x - mx, y - my) * 2 + D * 0.5 + di * 0.1; if (!best || score < best.score) { best = P; P.score = score; } }
      }
    }
    return best;
  }
  const tilesOf = (r) => { const o = []; for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) o.push([x, y]); return o; };
  const mid = (r) => ({ x: r.x0 + Math.floor((r.x1 - r.x0 + 1) / 2), y: r.y0 + Math.floor((r.y1 - r.y0 + 1) / 2) });   // round 15: the TILE a click must land on (footOrigin puts a w x h plant at tile - floor(w / 2)); the ring is drawn at its centre. It used to sit on a tile corner for a 3 x 3 reactor, so clicking the ring was a coin toss
  const origin = (r) => ({ x: r.x0, y: r.y0 });

  /* ---------- counting what the town has (the lesson reads these; it never writes) ---------- */
  const cnt = (a) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i]) n++; return n; };
  const cntZ = (w, z) => { let n = 0; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] === z) n++; return n; };
  const nSt = (w, t) => w.st.filter((q) => q.type === t && !q.gone).length;
  const counts = (w) => ({ road: cnt(w.road), pow: cnt(w.pow), pipe: cnt(w.pipe), reactor: nSt(w, 'reactor'), water: nSt(w, 'water'), oxygen: nSt(w, 'oxygen'), dome: w.domes.filter((q) => !q.gone).length, z1: cntZ(w, 1), z2: cntZ(w, 2), month: w.month });
  const MAPS = ['lv', 'power', 'water', 'pollution'];

  /* t(a, b): a for the mouse and keyboard, b for a finger */
  let host = null, shown = '', timer = 0, confirmSkip = false;
  const T = (a, b) => (host && host.touch ? b : a);
  const k = (key) => `<kbd>${key}</kbd>`;
  const money = (n) => Math.round(n).toLocaleString('en-US') + ' cr';

  /* ch: chapter. text: one short sentence. task: what to do (shown in the gold box). glow: buttons to light. mark: where on the map. done: has the player done it?
     skipIf: the step does not apply here. fund: credits the player needs in hand for this step. after: run when the step is left. */
  const STEPS = [
    { id: 'welcome', ch: 'Welcome', title: 'Your first town', text: () => 'You run a walled town on a world that always faces its star. This guide builds one new street with you, step by step. Skip it any time.' },
    { id: 'pan', ch: 'Look around', title: 'Move', skipIf: () => !(host && host.touch), text: () => 'Slide the town around to see more of it.',
      task: () => 'Drag <b>one finger</b> across the map.',
      done: (c) => c.cam.gx !== undefined && (Math.abs(c.cam.gx - c.e.gx) + Math.abs(c.cam.gz - c.e.gz)) > 3 },
    { id: 'zoom', ch: 'Look around', title: 'Zoom', glow: ['#ck-in', '#ck-out'], text: () => 'Zoom in and out to see the town up close.',
      task: () => T('Press <b>+</b> or <b>−</b> on the picture, scroll the wheel, or press ' + k('+') + ' ' + k('−') + '.', 'Pinch with two fingers, or tap <b>+</b> or <b>−</b> at the right.'),
      done: (c) => c.cam.dist > 0 && Math.abs(c.cam.gdist / c.e.dist - 1) > 0.15 },
    { id: 'turn', ch: 'Look around', title: 'Turn', glow: ['#ck-rl', '#ck-rr'], text: () => 'Turn the view to see the town from every side.',
      task: () => T('Press a <b>turn</b> button, press ' + k('Q') + ' ' + k('E') + ', or hold the right mouse button and drag.', 'Twist two fingers, or tap a <b>turn</b> button at the right.'),
      done: (c) => Math.abs(c.cam.gyaw - c.e.yaw) > 0.2 },

    { id: 'road', ch: 'Streets', title: 'A road', where: 'town', glow: ['[data-t=road]'], text: () => 'Builders only reach land that has a road within 2 tiles. Lay a street out of the town, along the gold squares.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.road).filter((q) => !c.W.road[q[1] * N + q[0]]), rings: [[c.P.start.x, c.P.start.y, 1]], at: { x: c.P.start.x, y: c.P.start.y, label: 'start here' } } : null,
      task: () => T('Pick <b>Road</b> (' + k('R') + '), then drag along the gold squares, starting at the town edge.', 'Tap <b>Roads</b>, pick <b>Road</b>, drag a finger along the gold squares from the town edge, then tap <b>Build</b>.'),
      done: (c) => c.n.road - c.e.road >= 5 },
    { id: 'pow', ch: 'Streets', title: 'A power line', where: 'town', glow: ['[data-t=pow]'], text: () => 'A power line carries electricity. Run one along the new road, joined to the town\'s line.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.road).filter((q) => !c.W.pow[q[1] * N + q[0]]), at: { x: c.P.start.x, y: c.P.start.y, label: 'power here' } } : null,
      task: () => T('Pick <b>Power line</b> (' + k('T') + '), then drag along the road.', 'Tap <b>Roads</b>, pick <b>Power line</b>, drag along the road, then tap <b>Build</b>.'),
      done: (c) => c.n.pow - c.e.pow >= 4 },
    { id: 'pipe', ch: 'Streets', title: 'A pipe', where: 'town', glow: ['[data-t=pipe]'], text: () => 'A pipe carries water and air. Lay one along the same road.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.road).filter((q) => !c.W.pipe[q[1] * N + q[0]]), at: { x: c.P.start.x, y: c.P.start.y, label: 'pipe here' } } : null,
      task: () => T('Pick <b>Pipe</b> (' + k('P') + '), then drag along the road.', 'Tap <b>Roads</b>, pick <b>Pipe</b>, drag along the road, then tap <b>Build</b>.'),
      done: (c) => c.n.pipe - c.e.pipe >= 4 },

    { id: 'reactor', ch: 'Plants', title: 'A reactor', where: 'town', glow: ['[data-t=reactor]'], fund: 'reactor', text: () => 'A reactor makes power. Put it within 2 tiles of the line.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.reactor), at: Object.assign(mid(c.P.reactor), { label: 'reactor here' }) } : null,
      task: () => T('Pick <b>Fission reactor</b>, then click the gold square (the ghost turns green).', 'Tap <b>Build</b>, pick <b>Fission reactor</b>, tap the gold square, then tap <b>Build</b> on the bar.'),
      done: (c) => c.n.reactor > c.e.reactor },
    { id: 'water', ch: 'Plants', title: 'Water', where: 'town', glow: ['[data-t=water]'], fund: 'water', text: () => 'A water plant fills the pipes. Put it beside the pipe, best near a lake or ice.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.water), at: Object.assign(mid(c.P.water), { label: 'water plant here' }) } : null,
      task: () => T('Pick <b>Water plant</b>, then click the gold square.', 'Tap <b>Build</b>, pick <b>Water plant</b>, tap the gold square, then tap <b>Build</b> on the bar.'),
      done: (c) => c.n.water > c.e.water },
    { id: 'dome', ch: 'Plants', title: 'The dome', where: 'town', glow: ['[data-t=dome]'], fund: 'dome', skipIf: (c) => c.W.env.open,
      text: () => 'The air outside cannot be breathed. A pressure dome keeps air in, and homes must stand under it.',
      mark: (c) => c.P ? { tiles: [], rings: [[c.P.dome.x, c.P.dome.y, 1]], range: { x: c.P.dome.x, y: c.P.dome.y, r: 8 }, at: { x: c.P.dome.x, y: c.P.dome.y, label: 'dome centre' } } : null,
      task: () => T('Pick <b>Pressure dome</b>, then click the gold ring: the green circle is the glass.', 'Tap <b>Build</b>, pick <b>Pressure dome</b>, tap the gold ring, then tap <b>Build</b> on the bar.'),
      done: (c) => c.n.dome > c.e.dome },
    { id: 'oxygen', ch: 'Plants', title: 'Air', where: 'town', glow: ['[data-t=oxygen]'], fund: 'oxygen', skipIf: (c) => c.W.env.open,
      text: () => 'An oxygen plant makes the air for the dome. It must touch the same pipes.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.oxygen), at: Object.assign(mid(c.P.oxygen), { label: 'oxygen plant here' }) } : null,
      task: () => T('Pick <b>Oxygen plant</b>, then click the gold square.', 'Tap <b>Build</b>, pick <b>Oxygen plant</b>, tap the gold square, then tap <b>Build</b> on the bar.'),
      done: (c) => c.n.oxygen > c.e.oxygen },

    { id: 'house', ch: 'Zones', title: 'Homes', where: 'town', glow: ['[data-t=z1]'], text: (c) => 'A zone is land set aside; builders fill it once road, power, water' + (c.W.env.open ? '' : ' and air') + ' reach it. Zone homes beside the road' + (c.W.env.open ? '.' : ', under the dome.'),
      mark: (c) => c.P ? { tiles: tilesOf(c.P.house).filter((q) => c.W.zone[q[1] * N + q[0]] !== 1), at: Object.assign(mid(c.P.house), { label: 'homes here' }) } : null,
      task: () => T('Pick <b>Housing</b>, then drag a block over the gold squares.', 'Tap <b>Zones</b>, pick <b>Housing</b>, drag a block over the gold squares, then tap <b>Build</b>.'),
      done: (c) => c.n.z1 - c.e.z1 >= 8 },
    { id: 'farm', ch: 'Zones', title: 'Food', where: 'town', glow: ['[data-t=z2]'], text: () => 'People eat. Zone farms on the other side of the road.',
      mark: (c) => c.P ? { tiles: tilesOf(c.P.farm).filter((q) => c.W.zone[q[1] * N + q[0]] !== 2), at: Object.assign(mid(c.P.farm), { label: 'farms here' }) } : null,
      task: () => T('Pick <b>Farms</b>, then drag a block over the gold squares.', 'Tap <b>Zones</b>, pick <b>Farms</b>, drag a block over the gold squares, then tap <b>Build</b>.'),
      done: (c) => c.n.z2 - c.e.z2 >= 4 },

    { id: 'play', noTool: true, ch: 'Time', title: 'Let time run', where: 'town', glow: ['#speeds [data-sp="1"]'], text: () => 'Time is paused while you build. Run it and builders fill the zones.',
      task: () => T('Press <b>play</b> (' + k('Space') + ') and let two months pass.', 'Tap <b>play</b> in the top bar and let two months pass.'),
      done: (c) => c.n.month - c.e.month >= 2, onDone: (c, h) => h.setSpeed(0) },
    { id: 'maps', noTool: true, ch: 'Maps', title: 'Read the maps', where: 'town', glow: ['#overlays [data-k=lv]', '#overlays [data-k=power]', '#overlays [data-k=water]', '#overlays [data-k=pollution]', '#ovsel'], text: () => 'Maps colour the ground by one fact: land value, power, water, smoke.',
      task: (c) => T('Press', 'Tap') + ' <b>Land value</b>, <b>Power</b>, <b>Water</b> and <b>Pollution</b> in turn (' + MAPS.filter((m) => c.flags['map:' + m]).length + ' of 4).' + T(' The letter key ' + k('O') + ' (not zero) steps through them.', ''),
      done: (c) => MAPS.every((m) => c.flags['map:' + m]), after: (c, h) => h.setOverlay('off') },
    { id: 'now', noTool: true, ch: 'Your advisors', title: 'The NOW card', where: 'town', glow: ['#nowplate'], text: () => 'The NOW card names the most urgent problem. Read it whenever you are lost.',
      task: () => T('Click the <b>NOW</b> card to read it all.', 'Tap <b>Town</b>, then the <b>NOW</b> card, to read it all.'),
      done: (c) => !!c.flags.now },
    { id: 'speed', noTool: true, ch: 'Time', title: 'Speed', where: 'town', glow: ['#speeds'], text: () => 'Fast and fastest run months in seconds. Slow down when something goes wrong.',
      task: () => T('Press <b>fast</b> (' + k('2') + '), then <b>pause</b> (' + k('Space') + ').', 'Tap <b>fast</b>, then <b>pause</b> in the top bar.'),
      done: (c) => !!c.flags.fast && c.speed === 0 },
    { id: 'save', noTool: true, ch: 'Save', title: 'Save', where: 'town', glow: ['#b-save'], text: () => 'Save keeps the town. It also saves by itself every ten years and when you leave.',
      task: () => T('Press <b>Save</b>.', 'Tap <b>Town</b>, the <b>Menu</b> tab, then <b>Save</b>.'),
      done: (c) => !!c.flags.save },
    { id: 'end', ch: 'Ready', title: 'The town is yours', text: (c) => (c && c.W && c.W.waterN && c.W.waterN.dem > 0 && c.W.waterN.ratio < 0.97 ? 'Water is still at ' + Math.round(c.W.waterN.ratio * 100) + '% (the town grew while you built): the green Next line will offer <b>Fix water</b> for one click. ' : '') + 'Watch the NOW card and the green Next line. Later: Planet, then Found a settlement. <b>Tutorial</b> in the menu runs this again.', finish: 'Start playing' },
  ];
  const AT = (id) => STEPS.findIndex((s) => s.id === id);

  /* ---------- the engine ---------- */
  const tut = () => host.tut();
  function ctx() {
    const t = tut(), W = host.W();
    if (!t.pl) { const P = plan(W); if (P) t.pl = { di: P.di, x: P.x, y: P.y, D: P.D }; }
    return { S: host.S(), W, mode: host.mode(), speed: host.speed(), tover: host.tover(), cam: host.cam(), flags: t.flags || (t.flags = {}), e: Object.assign({}, t.e || (t.e = snap()), t.e0 ? { road: t.e0.road, pow: t.e0.pow, pipe: t.e0.pipe, reactor: t.e0.reactor, water: t.e0.water, oxygen: t.e0.oxygen, dome: t.e0.dome, z1: t.e0.z1, z2: t.e0.z2 } : {}),   /* counts are measured from the start of the lesson, not from the step: what the player built a step early, or during the 0.9 s pause, still counts */ n: counts(W), P: t.pl ? plan(W, t.pl) : null, touch: host.touch };
  }
  function snap() { const W = host.W(), c = host.cam(); return Object.assign(counts(W), { dist: c.gdist, yaw: c.gyaw, gx: c.gx, gz: c.gz }); }
  const current = () => { const t = host && tut(); return t && t.on ? STEPS[AT(t.step)] || null : null; };

  function go(i) {
    clearTimeout(timer); timer = 0; confirmSkip = false;
    const t = tut(); if (!t) return;
    for (let j = i; j < STEPS.length; j++) {                        // steps that do not apply here (no dome in open air) are passed over
      const s = STEPS[j]; t.step = s.id; t.e = snap(); t.at = host.W().month;
      if (s.skipIf && s.skipIf(ctx())) continue;
      shown = ''; if (s.noTool && host.setTool) host.setTool(null);
      if (s.fund) fund(Sx.structCost(host.W(), s.fund));
      host.enter && host.enter(s);
      render(); host.save(); return;
    }
    finish();
  }
  function finish() { const t = tut(); if (t) { t.on = false; t.done = true; } shown = ''; host.draw(null); render(); host.save(); }
  function fund(need) {                                              // the lesson must be finishable: top the treasury up to what the steps still need, and say so
    const W = host.W(); if (host.sandbox() || !W) return;
    const want = need + SPARE;
    if (W.bank.funds < want) { const add = Math.ceil((want - W.bank.funds) / 10) * 10; W.bank.funds += add; host.toast('Tutorial: the landing office adds ' + money(add) + ' so this step can be built.'); }
  }
  function next() {
    const s = current(); if (!s) return;
    const c = ctx(); if (s.after) s.after(c, host);
    go(AT(s.id) + 1);
  }
  /* called after anything the player does, and every few frames: has the task been done? */
  function check() {
    const s = current(); if (!s) return;
    const c = ctx(), m = s.mark && s.where !== 'planet' ? s.mark(c) : null;
    host.draw(host.mode() === 'town' ? m : null, s);
    if (!s.done || timer) { refreshTask(s, c); return; }
    if (s.where === 'town' && c.mode !== 'town') { refreshTask(s, c); return; }
    if (s.done(c)) {
      const box = host.coach(), task = box.querySelector('.task');
      if (task) { task.classList.add('ok'); task.innerHTML = 'Done'; }
      host.sound && host.sound('good'); if (s.onDone) s.onDone(c, host);
      timer = setTimeout(next, 900);
    } else refreshTask(s, c);
  }
  function refreshTask(s, c) { const el = host.coach().querySelector('.task:not(.ok) .tx'); if (el && s.task) { const h = (typeof s.task === 'function' ? s.task(c) : s.task); if (el.innerHTML !== h) el.innerHTML = h; } }
  function render() {
    const box = host.coach(), t = tut(), s = current();
    const showing = !!s && host.screen();
    box.hidden = !showing; document.body.classList.toggle('coaching', showing);
    host.lights(showing && s ? lit(s) : []);
    if (!showing) { shown = ''; host.draw(null); host.layout(); return; }
    const c = ctx(), away = s.where === 'town' && c.mode !== 'town', key = s.id + (away ? '*' : '');
    if (shown === key) return;
    shown = key;
    const i = AT(s.id), words = away ? (host && host.touch ? 'This step is in the town. Tap <b>Settlement</b> to go back.' : 'This step is in the town. Press <b>Settlement</b> to go back.') : (typeof s.text === 'function' ? s.text(c) : s.text);
    const task = away ? '' : s.task ? (typeof s.task === 'function' ? s.task(c) : s.task) : '';
    box.innerHTML = `<small class="ch"><span>${s.ch}</span><b>Step ${i + 1} of ${STEPS.length}</b></small><i class="prog"><i style="width:${100 * (i + 1) / STEPS.length}%"></i></i><h3>${s.title}</h3>` +
      `<div class="words"><p>${words}</p></div>` + (task ? `<div class="task"><b>Your turn</b><span class="tx">${task}</span></div>` : '') + '<div class="row"></div>';
    const row = box.lastChild;
    const button = (label, cls, fn) => { const b = document.createElement('button'); b.textContent = label; b.className = cls || ''; b.onclick = (e) => { e.stopPropagation(); fn(b); }; row.append(b); return b; };
    button('Skip all', 'skip', (b) => { if (!confirmSkip) { confirmSkip = true; b.textContent = 'Skip all?'; b.dataset.tip = T('Click again to skip the whole tutorial', 'Tap again to skip the whole tutorial'); return; } skipAll(); });
    if (i > 0) button('Back', '', () => { host.sound && host.sound('click'); let j = i - 1; while (j > 0 && STEPS[j].skipIf && STEPS[j].skipIf(ctx())) j--; go(j); });
    if (away) button('Settlement', 'primary', () => host.setMode('town'));
    else {
      if (s.mark && c.P) button('Show me', 'more', () => { const m = s.mark(ctx()); if (m && m.at) host.look(m.at.x, m.at.y); });
      if (s.finish) button(s.finish, 'primary', () => { host.sound && host.sound('good'); finish(); });
      else if (!s.task) button('Next', 'primary', () => { host.sound && host.sound('click'); next(); });
      else button('Skip step', '', () => { host.sound && host.sound('click'); next(); });
    }
    const more = document.createElement('button'); more.className = 'less'; more.textContent = box.classList.contains('min') ? 'More' : 'Less'; more.onclick = (e) => { e.stopPropagation(); box.classList.toggle('min'); more.textContent = box.classList.contains('min') ? 'More' : 'Less'; host.layout(); }; row.prepend(more);
    host.layout();
    if (!away && s.mark && c.P && host.mode() === 'town' && t.viewed !== s.id) { const m = s.mark(c); t.viewed = s.id; if (m && m.at) host.look(m.at.x, m.at.y); }
    check();
  }
  const lit = (s) => { return host.mode() !== 'town' && s.where === 'town' ? ['#modes button:last-child'] : (s.glow || []); };
  function skipAll() { const t = tut(); if (t) { t.on = false; t.skipped = true; } clearTimeout(timer); timer = 0; confirmSkip = false; shown = ''; host.draw(null); render(); host.save(); }
  function start() {                                                  // from the first step; used by a new game and by Replay tutorial
    const t = host.tut(true); t.on = true; t.done = false; t.skipped = false; t.flags = {}; t.pl = null; t.viewed = null; t.step = STEPS[0].id; t.e = snap(); t.e0 = snap(); clearTimeout(timer); timer = 0; shown = '';
    go(0);
  }

  root.Tutorial = {
    STEPS, plan, counts,
    init(h) { host = h; },
    start, render, check, skipAll,
    get active() { return !!(host && current()); },
    get step() { const s = host && current(); return s ? s.id : ''; },
    note(flag) { const t = host && tut(); if (!t || !t.on) return; (t.flags || (t.flags = {}))[flag] = true; check(); },
    /* a loaded or fresh game: begin the lesson once for a brand-new town, forget what was on screen otherwise */
    reset() { clearTimeout(timer); timer = 0; shown = ''; const t = host.tut(); if (t && t.on && AT(t.step) < 0) t.step = STEPS[0].id; render(); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Tutorial;
})(typeof window !== 'undefined' ? window : globalThis);
