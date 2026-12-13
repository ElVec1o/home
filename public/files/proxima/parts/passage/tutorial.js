/* PROXIMA II: Passage. The guided tutorial, in the manner of Sotto's tutorial.js: a short list of steps, each one sentence, each advancing only when the player really does the thing
   (the step's `done` reads the game: a world event, a panel, a position travelled by a named kind of input). A coach box at the top centre, a glow on the button that does it,
   and a ring in the world (the same floor marker the goal line uses: main.js asks target()). Skip step, Skip all (two clicks), Replay from the Menu. Mouse, keyboard and touch.
   The tutorial never changes a rule; it reads state that main.js hands it each frame and the events and inputs main.js reports. It never blocks play.
   Constants are TUNING. API: PassageTutorial.begin(S) / stop() / skipAll() / replay() / event(e) / input(kind) / tick(dt, info) / target(S) / active / enabled / setEnabled(b) */
(function (root) {
  'use strict';
  const KEY = 'proxima-passage-tutorial';          // 'off' = never start by itself; absent = start on the next new game
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, put = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* none */ } };
  const touch = () => document.documentElement.classList.contains('ptouch');
  const W = (S) => S && S.world;
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  /* nearest world target of a kind in the room the player is in (positions come from the world's own target list) */
  function nearestTarget(S, test) {
    const w = W(S), Wd = root.PassageWorld; if (!w || !Wd) return null; let best = null, bd = 1e9;
    for (const t of Wd.TARGETS[w.room] || []) { if (t.quiet || !test(t, w)) continue; const d = dist2(w.pos, t); if (d < bd) { bd = d; best = t; } }
    return best ? { x: best.x, z: best.z, room: w.room, label: best.label } : null;
  }
  function doorTarget(S) {
    const w = W(S), Wd = root.PassageWorld; let best = null, bd = 1e9;
    for (const d of Wd.DOORS_OF[w.room] || []) { const dd = dist2(w.pos, d); if (dd < bd) { bd = dd; best = d; } }
    if (w.room === 'cryo' && !w.puz.lever) { const lv = nearestTarget(S, (t) => /lever/.test(t.iid)); if (lv) return lv; }
    return best ? { x: best.x, z: best.z, room: w.room, label: 'Door' } : null;
  }
  /* a free spot 3 to 6 m away that a path reaches and the camera sees well inside the picture */
  const roomCentre = (S) => {
    const w = W(S), Wd = root.PassageWorld, Ly = root.PassageLayout, r = Ly.ROOMS[w.room], V = root.Passage && root.Passage.view; if (T.spot && T.spot.room === w.room && T.spot.step === T.i) return T.spot;
    const tg = (Wd.TARGETS[w.room] || []).filter((t) => !t.quiet); let best = null, bs = -1e9;
    for (let k = 0; k < 120; k++) { const a = k * 2.399, d = 2.5 + (k % 9) * 0.5, x = w.pos.x + Math.cos(a) * d, z = w.pos.z + Math.sin(a) * d;
      if (x < r.x0 + 1 || x > r.x1 - 1 || z < r.z0 + 1 || z > r.z1 - 1 || !Wd.free(w, x, z) || !Wd.findPath(w, w.pos.x, w.pos.z, x, z)) continue;
      let sc = -Math.abs(d - 4) * 0.5, md = 1e9;
      if (V && V.camera) { const q = root.PassageScene.project(V, x, 0, z); if (!q.on || q.x < V.st.w * 0.1 || q.x > V.st.w * 0.9 || q.y < V.st.h * 0.28 || q.y > V.st.h * 0.85) continue;
        for (const t of tg) for (const hy of [0.2, 0.9, 1.6]) { const u = root.PassageScene.project(V, t.x, hy, t.z); md = Math.min(md, Math.hypot(u.x - q.x, u.y - q.y) / V.st.h); } }
      sc += Math.min(md, 0.25) * 30 + Math.min(...tg.map((t) => Math.hypot(t.x - x, t.z - z)), 6) * 0.6; if (sc > bs) { bs = sc; best = { x, z, room: w.room, step: T.i }; } }
    return (T.spot = best || { x: w.pos.x + 1.5, z: w.pos.z, room: w.room, step: T.i }); };

  /* the steps. done(T, info) is read every frame. info = { S, mode, panel (kind of the open panel or null), room, hidden, lamp } */
  const STEPS = [
    { id: 'look', glow: [], text: () => touch() ? 'Look around. Drag a finger over the room; what you can use is named at the bottom.' : 'Look around. Move the pointer over the room; what you can use is named at the bottom.',
      done: (T) => T.n.mouse >= 25 || T.n.touch >= 1 || T.n.key >= 1 },
    { id: 'click', glow: [], mark: roomCentre, text: () => touch() ? 'Tap the floor at the ring. You walk there by yourself.' : 'Click the floor at the ring. You walk there by yourself.',
      done: (T) => T.d.click >= 1.5 },
    { id: 'keys', glow: [], text: () => touch() ? 'Now use the stick: put a thumb on the left of the screen and drag.' : 'Now walk by hand: W A S D or the arrow keys (hold Shift to run).',
      done: (T) => T.d.key + T.d.stick >= 1.5 },
    { id: 'lamp', glow: ['b-lamp', 'b-lamp2'], text: () => touch() ? 'Tap Lamp to light your lamp. Dark rooms raise your dread.' : 'Press F, or the Lamp button, to light your lamp. Dark rooms raise your dread.',
      done: (T, i) => !!i.lamp },
    { id: 'door', glow: ['b-use'], mark: doorTarget, text: () => 'Go to the ring and open the door: walk into it' + (touch() ? ', or tap Use.' : ', or press E.') + ' Some doors need a lever, a pass or a code.',
      done: (T, i) => T.n.door >= 1 || i.room !== T.room0 },
    { id: 'pick', glow: ['b-use'], mark: (S) => nearestTarget(S, (t, w) => t.kind === 'item' && !w.taken[t.spawn.id]), text: () => 'Pick something up: walk to it and ' + (touch() ? 'tap Use.' : 'press E.') + ' Your things are along the bottom.',
      done: (T) => T.n.pick >= 1 },
    { id: 'read', glow: ['b-use'], mark: (S) => nearestTarget(S, (t, w) => /^(read|poi):/.test(t.iid) && !w.read[t.iid.split(':')[1]]), text: () => 'Read a note or search a place. Clues go on the corkboard.',
      done: (T) => T.n.read >= 1 },
    { id: 'talk', glow: ['b-use'], mark: (S) => nearestTarget(S, (t) => t.kind === 'npc'), text: () => 'Talk to someone: use them, then Ask, Press or Offer a favour (keys 1, 2, 3). Press costs trust, a favour costs a spare.',
      done: (T) => T.n.ask >= 1 },
    { id: 'hide', glow: ['b-use'], mark: (S) => nearestTarget(S, (t) => t.prop && /^lockers?$/.test(t.prop.t) && !t.prop.kind), text: () => 'Hide in a locker: use it, choose Hide, then ' + (touch() ? 'tap to come out.' : 'press E to come out.') + ' Hidden, you cannot be seen.',
      done: (T) => T.n.hid >= 1 && T.n.out >= 1 },
    { id: 'board', glow: ['b-note'], text: () => touch() ? 'Open the corkboard (the Corkboard button) and pin a clue to a cause.' : 'Open the corkboard: press N, or the Corkboard button. Pin each clue to the cause it supports.',
      done: (T, i) => i.panel === 'notebook' || T.n.board >= 1 },
    { id: 'council', glow: [], mark: (S) => ({ x: root.PassageLayout.SEAT.x, z: root.PassageLayout.SEAT.z, room: 'council' }), text: () => 'Call the council: walk to the chair in the council chamber and ' + (touch() ? 'tap Use.' : 'press E.'),
      done: (T, i) => i.mode === 'B' }
  ];

  const T = { on: false, i: 0, n: {}, d: {}, room0: null, last: 'key', lastT: 0, prev: null, confirm: 0, doneT: 0, pending: false, steps: STEPS };
  let box = null, S0 = null;
  function css() {
    if (document.getElementById('tut-css')) return; const s = document.createElement('style'); s.id = 'tut-css';
    s.textContent = '#tut{position:absolute;left:50%;top:calc(10 * var(--u,1px));translate:-50% 0;z-index:30;width:clamp(210px,38%,400px);background:rgba(12,13,16,.92);border:1px solid #b88a4a;border-radius:calc(6 * var(--u,1px));padding:calc(8 * var(--u,1px)) calc(11 * var(--u,1px)) calc(9 * var(--u,1px));color:#e8e2d4;font:500 calc(13 * var(--u,1px))/1.4 var(--text,system-ui);box-shadow:0 calc(4 * var(--u,1px)) calc(18 * var(--u,1px)) rgba(0,0,0,.55);pointer-events:auto}' +
      '#tut[hidden]{display:none}#tut .tn{font:700 calc(10.5 * var(--u,1px))/1 var(--label,system-ui);letter-spacing:.12em;text-transform:uppercase;color:#d9a35a;margin-bottom:calc(4 * var(--u,1px));display:flex;justify-content:space-between}' +
      '#tut .tb{display:flex;gap:calc(6 * var(--u,1px));margin-top:calc(7 * var(--u,1px))}#tut button{font-size:calc(11.5 * var(--u,1px));padding:calc(4 * var(--u,1px)) calc(9 * var(--u,1px));min-height:calc(26 * var(--u,1px))}' +
      '#tut .bar{height:calc(3 * var(--u,1px));background:#2a2c33;margin-top:calc(7 * var(--u,1px));border-radius:2px;overflow:hidden}#tut .bar i{display:block;height:100%;background:#d9a35a;transition:width .3s}' +
      '#tut.ok{border-color:#7fbf8a}#tut.ok .tn{color:#9bd6a4}' +
      '.tutglow{animation:tutglow 1.1s ease-in-out infinite;outline:calc(2 * var(--u,1px)) solid #ffb27a;outline-offset:calc(2 * var(--u,1px))}@keyframes tutglow{50%{box-shadow:0 0 calc(14 * var(--u,1px)) #ffb27a}}' +
      'body.tutoring .goalline{display:none!important}html.ptouch #tut{width:clamp(200px,36%,300px);top:4px}';
    document.head.appendChild(s);
  }
  function mount() { if (box) return box; css(); const host = document.getElementById('stagebox') || document.body; box = document.createElement('div'); box.id = 'tut'; box.hidden = true; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); host.appendChild(box);
    box.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('button'); if (!b) return; ev.stopPropagation(); if (b.dataset.t === 'step') next(); else if (b.dataset.t === 'all') { if (T.confirm > 0) skipAll(); else { T.confirm = 3.2; draw(); } } });
    box.addEventListener('pointerdown', (ev) => ev.stopPropagation()); return box; }
  const glowIds = () => { const s = STEPS[T.i]; return T.on && s ? s.glow : []; };
  function glow() { document.querySelectorAll('.tutglow').forEach((e) => e.classList.remove('tutglow')); for (const id of glowIds()) { const e = document.getElementById(id); if (e && !e.hidden && e.offsetParent !== null) e.classList.add('tutglow'); } }
  function draw() {
    mount(); if (!T.on) { box.hidden = true; document.body.classList.remove('tutoring'); glow(); return; }
    document.body.classList.add('tutoring'); const s = STEPS[T.i]; box.hidden = false; box.className = T.doneT > 0 ? 'ok' : '';
    if (T.doneT > 0) { box.innerHTML = '<div class="tn"><span>Done</span></div><div>Good. ' + (T.i + 1 < STEPS.length ? '' : 'That is the tutorial. The Menu can replay it.') + '</div>'; glow(); return; }
    box.innerHTML = '<div class="tn"><span>Tutorial ' + (T.i + 1) + ' / ' + STEPS.length + '</span></div><div>' + s.text() + '</div><div class="bar"><i style="width:' + Math.round(100 * T.i / STEPS.length) + '%"></i></div>' +
      '<div class="tb"><button data-t="step" type="button">Skip step</button><button data-t="all" type="button">' + (T.confirm > 0 ? 'Really skip all?' : 'Skip all') + '</button></div>'; glow();
  }
  function begin(S) { S0 = S; T.on = true; T.i = 0; T.pending = false; resetStep(); put('on'); draw(); }
  function resetStep() { T.n = { mouse: 0, touch: 0, key: 0, door: 0, pick: 0, read: 0, ask: 0, hid: 0, out: 0, board: 0 }; T.d = { click: 0, key: 0, stick: 0 }; T.room0 = S0 && S0.world ? S0.world.room : null; T.prev = null; T.doneT = 0; T.confirm = 0; }
  function next() { if (!T.on) return; T.doneT = 0; T.i++; if (T.i >= STEPS.length) { finish(); return; } resetStep(); draw(); }
  function finish() { T.on = false; put('off'); draw(); const m = document.getElementById('stagemsg'); if (m) { m.textContent = 'Tutorial finished.'; setTimeout(() => { if (m.textContent === 'Tutorial finished.') m.textContent = ''; }, 2500); } }
  function skipAll() { T.on = false; T.pending = false; put('off'); draw(); }
  function replay() { put('on'); T.pending = true; if (S0 && T.i !== undefined) { T.on = false; } }
  function stop() { T.on = false; draw(); }
  function event(e) { if (!T.on || !e) return; const n = T.n; if (e.type === 'door' && e.open) n.door++; else if (e.type === 'pick') n.pick++; else if (e.type === 'read') n.read++; else if (e.type === 'ask') n.ask++; else if (e.type === 'hide') { if (e.on) n.hid++; else if (n.hid) n.out++; } else if (e.type === 'panel' && e.panel === 'notebook') n.board++; }
  function input(kind) { if (!T.on) return; if (kind === 'mouse') T.n.mouse++; else if (kind === 'touch') T.n.touch++; else { T.last = kind; T.lastT = 0; if (kind === 'key') T.n.key++; } }
  function tick(dt, info) {
    if (T.pending && info && info.S && info.mode === 'A' && !info.cine && !info.paused) { S0 = info.S; begin(info.S); }
    if (!T.on || !info || !info.S) return; S0 = info.S; const w = info.S.world; if (!w) return;
    T.lastT += dt; if (T.confirm > 0) { T.confirm -= dt; if (T.confirm <= 0) { T.confirm = 0; draw(); } }
    if (T.doneT > 0) { T.doneT -= dt; if (T.doneT <= 0) next(); return; }
    if (info.paused && info.panel !== 'notebook') { /* a panel is open: distances do not count */ T.prev = null; } else {
      if (T.prev && info.room === T.prev.room) { const d = Math.hypot(w.pos.x - T.prev.x, w.pos.z - T.prev.z); if (d > 0 && d < 2) { const k = T.lastT < 0.8 ? T.last : (w.goal ? 'click' : 'key'); T.d[k === 'stick' ? 'stick' : k === 'click' ? 'click' : 'key'] += d; } }
      T.prev = { x: w.pos.x, z: w.pos.z, room: info.room };
    }
    const s = STEPS[T.i]; if (s.done(T, info)) { T.doneT = 1.1; draw(); if (root.PassageSound) root.PassageSound.play('ok'); }
    else if ((tick.c = (tick.c || 0) + 1) % 30 === 0) glow();
  }
  /* the floor ring for this step (main.js hands it to the same marker the goal line uses); null when the step has none or it is already done */
  function target(S) { if (!T.on || T.doneT > 0) return null; const s = STEPS[T.i]; if (!s || !s.mark) return null; try { return s.mark(S) || null; } catch (e) { return null; } }
  root.PassageTutorial = { begin, stop, skipAll, replay, event, input, tick, target, next, get active() { return T.on; }, get enabled() { return get() !== 'off'; }, get index() { return T.i; }, STEPS,
    setEnabled(b) { put(b ? 'on' : 'off'); if (b) T.pending = true; else skipAll(); }, shouldStart() { return get() !== 'off'; }, arm() { T.pending = true; }, state: T };
})(window);
