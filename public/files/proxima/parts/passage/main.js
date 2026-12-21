/* PROXIMA II: Passage. The glue: start screen, save, the walking game (Mode A), the council (Mode B), cutscenes, keyboard, click-to-move.
   Rules are in rules.js and world.js; this file only calls them and reads state. Everything here is the page. */
(function () {
  'use strict';
  const D = window.PassageData, R = window.PassageRules, Wd = window.PassageWorld, L = window.PassageLayout, UI = window.PassageUI, HUD = window.PassageHUD, Council = window.PassageCouncil;
  const Scene = window.PassageScene, Shell = window.Shell, Manifest = window.Manifest, Gfx = window.Gfx;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'proxima-passage-v1';            // bump the number when the save layout changes: an old save is ignored
  let S = null, mode = 'A', pkg = 'waking', view = null, C = null, building = null, glOK = false, paused = false;
  const ctx = { tab: 'table', card: 'law:ration', motion: null, stance: null, approach: 'safe', concl: { hyp: 'A', app: 'disprove', sus: 'none' }, flows: { power: true, air: true }, selRoom: null, view: 'table', digits: '', order: [], useItem: null, which: null };
  const sub = { list: [], t: 0 }; let hudT = 0, autoSaveT = 0, lastHud = {};

  /* ---------- storage that may be blocked ---------- */
  const mem = {};
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } } };
  function save() { try { if (S) store.set(SAVE_KEY, JSON.stringify({ S, mode, ctx: { tab: ctx.tab, approach: ctx.approach, concl: ctx.concl, card: ctx.card } })); } catch (e) { /* storage full or blocked */ } }
  function loadSave() { const j = store.get(SAVE_KEY); if (!j) return null; try { const o = JSON.parse(j); return o && o.S && o.S.v === 1 && o.S.crew && o.S.world ? o : null; } catch (e) { return null; } }

  /* ---------- audio (v0.81: sfx.js, synthesised, behind the Sound switch and volume in the Menu; nothing plays before a first click or key) ---------- */
  const PS = window.PassageSound || { unlock() { return Promise.resolve(false); }, play() {}, step() {}, duck() {}, mood() {}, ambient() {}, toggle() { return false; }, setVolume() {}, muted: true, volume: 0 };
  let ambOn = false;
  function audio() { PS.unlock().then((ok) => { if (ok) { ambOn = true; PS.ambient(true); } }); }
  const STEP_SURF = { cryo: 'concrete', quarters: 'concrete', archive: 'concrete', bridge: 'concrete', blister: 'concrete', council: 'concrete', medbay: 'tile', galley: 'tile', garden: 'soil', sealed: 'vacuum' };      // TUNING: the floor under the foot (ring corridors, workshop, reactor and air-lock stay steel plate)
  const SFX = { door: (open) => PS.play(open === false ? 'door_close' : 'door_open'), pick: () => PS.play('pick'), deny: () => PS.play('deny'), hit: () => PS.play('hit'), rod: () => PS.play('rod'), lamp: (on) => PS.play(on === false ? 'lamp_off' : 'lamp'), sting: () => PS.play('sting'), step: (o) => PS.step(o), key: () => PS.play('key'), click: () => PS.play('click'), ok: () => PS.play('ok'), hide: (on) => PS.play(on ? 'hide' : 'unhide'), bang: () => PS.play('bang'), phantom: () => PS.play('phantom'), chirp: () => PS.play('chirp'), heart: () => PS.play('heart'), matter: () => PS.play('matter'), year: () => PS.play('year'), verdict: () => PS.play('verdict'), arrive: () => PS.play('arrive'), fail: () => PS.play('fail'), chair: () => PS.play('chair') };

  /* ---------- the scene: built once, behind the title ---------- */
  function prebuild() {
    if (building) return building;
    const S0 = S || R.create({ seed: 1 }); Wd.init(S0);
    const prog = (f, t) => { $('load-bar').style.width = Math.round(f * 100) + '%'; $('load-pct').textContent = Math.round(f * 100) + '%'; $('load-msg').textContent = t || ''; const h = $('loadhint'); if (h) h.textContent = f < 1 ? 'Loading the ship ' + Math.round(f * 100) + '%' : ''; };
    building = Scene.create($('stage3d'), S0, prog).then((v) => { view = v; glOK = true; performance.mark('ship-ready'); v.S = S || S0; v.st.start(); v.st.onFrame((dt, t) => tick(dt, t)); $('loading').hidden = true; (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => v.buildAll(), { timeout: 1500 }); return v; }).catch((e) => { console.warn('3D unavailable', e); $('nogl').hidden = false; $('loading').hidden = true; });
    return building;
  }

  /* the council chamber's 3D (seven seated figures, cards, the cutaway) is made the first time it is wanted, with the people it needs */
  let councilP = null;
  const HEAD_ROLES = ['sec', 'med', 'agro', 'edu', 'arc', 'nav', 'eng'];
  function ensureCouncil() {
    if (C) return Promise.resolve(C);
    return councilP || (councilP = (async () => { await prebuild(); await view.need(HEAD_ROLES); view.buildRoom('council'); view.S = S || view.S; C = Council.create(view); C.show(false); return C; })());
  }

  /* ---------- keys and the walk (v0.9x first person) ----------
     You are the camera. Mouse (pointer lock, or drag when the browser will not lock) or a drag of the right thumb turns the head; W A S D walk relative to where you look (the arrow keys: up and down walk,
     left and right turn); Shift runs; the left stick (touch) walks. Click or tap an object or the floor and you walk there on your own (steering round furniture, any key stops you), and use the object on arrival.
     The head's yaw is the body's facing (the world gets it as `fp.yaw`): what you look at is what E uses. */
  const keys = {}; const stk = { on: false, x: 0, y: 0 };
  const Tut = window.PassageTutorial || { begin() {}, event() {}, input() {}, tick() {}, target() { return null; }, arm() {}, skipAll() {}, active: false, shouldStart() { return false; }, setEnabled() {} };
  /* round 14 (review13 #7): the ship's clock (dread, lamp, the Presence, the exposure meter) does not run from the first frame. A new game waits, with the rules frozen, for the player's first act (a look, a key, a click, a touch, the stick), so the numbers on the glass never move before the player has done anything. TUNING; undo: set grace to false in begin(). */
  let grace = false;
  { const tin = Tut.input; Tut.input = function (k) { if (k !== 'stick' || stk.on) grace = false; return tin && tin.apply(Tut, arguments); }; }
  let moodT = 0, lastSteps = 0;
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  /* a footstep is played when the head's stride crosses a footfall (scene.js counts them), so the sound is in step with the bob at any frame rate */
  function footfalls(W) {
    const fp = view && view.fp; if (!fp) return; const n = fp.steps; if (n === lastSteps) return; const fresh = n > lastSteps; lastSteps = n;
    if (fresh && mode === 'A' && !view.cine && !W.hide && !paused) PS.step({ run: W.speedNow > 2.6, x: W.pos.x, z: W.pos.z, lv: W.speedNow > 0.5 ? 1 : 0.5, surf: STEP_SURF[W.room] || 'plate' });
  }

  const held = (a, b2) => (keys[a] || keys[b2]) ? 1 : 0;
  function moveInput() {
    const fp = view.fp, f = held('w', 'arrowup') - held('s', 'arrowdown'), r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    let sf = 0, sr = 0, sm = 0; if (stk.on) { const m0 = Math.hypot(stk.x, stk.y); if (m0 > 0.18) { sm = Math.min(1, (m0 - 0.18) / 0.82); sf = -stk.y / m0; sr = stk.x / m0; } }
    if (!f && !r && !sm) return null;
    const run = !!keys.shift || sm > 0.85; let ff = f, rr = r, mag = run ? 1 : 0.85;        // TUNING: a walk on keys is 0.85 of the body's top walking pace (1.6 m/s), a run is full
    if (sm && !f && !r) { ff = sf; rr = sr; mag = run ? 1 : Math.min(0.85, sm / 0.8 * 0.85); }
    if (ff < 0) mag *= 0.62;                                                                // backing up is slower
    const l = Math.hypot(ff, rr) || 1; ff /= l; rr /= l; const sy = Math.sin(fp.yaw), cy = Math.cos(fp.yaw);
    return { x: sy * ff - cy * rr, z: cy * ff + sy * rr, mag, run };
  }
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  /* ---------- the head (v0.9x): yaw and pitch are smoothed toward where the mouse, the arrow keys or a walk want them ---------- */
  const look = { invY: store.get('proxima-passage-invy') === 'on', lockAt: 0, dragged: false, yawT: null, pitchT: 0, idle: 9, ax: 0, ay: 0, free: false, locked: false, everLocked: false, px: 0, py: 0, pmoved: 0 };
  const MAXP = 1.35;
  function turnBy(dyaw, dpitch) { if (look.yawT == null) return; look.yawT -= dyaw; look.pitchT = Math.max(-MAXP, Math.min(MAXP, look.pitchT - dpitch)); look.idle = 0; }
  function headTick(dt) {
    const fp = view.fp, W = S.world; if (look.yawT == null || fp.yaw == null) { fp.yaw = W.face; look.yawT = W.face; look.pitchT = 0; fp.pitch = 0; }
    look.idle += dt;
    if (!look.locked && (look.denied || !lockOK()) && look.inCv && !ptr.size && !paused && !view.cine && !W.hide && !document.documentElement.classList.contains('ptouch')) {       // TUNING: the no-lock look: the outer 22% of the picture turns the head, up to 1.7 rad/s at the very edge
      const ex = Math.abs(look.ax) - 0.78, ey = Math.abs(look.ay) - 0.86;
      if (ex > 0) { look.yawT -= Math.sign(look.ax) * Math.min(1, ex / 0.2) * 1.7 * (view.fp.sens || 1) * dt; look.idle = 0; look.edge = (look.edge || 0) + dt; Tut.input('look'); }
      if (ey > 0) { look.pitchT = Math.max(-MAXP, Math.min(MAXP, look.pitchT - Math.sign(look.ay) * Math.min(1, ey / 0.1) * 1.0 * (view.fp.sens || 1) * dt * (look.invY ? -1 : 1))); look.idle = 0; }
    }
    const turn = held('arrowright', '') - held('arrowleft', ''); if (turn && !paused) { look.yawT -= turn * dt * 1.9; look.idle = 0; Tut.input('look'); }
    if (look.idle > 0.7 && !W.hide) {
      if (W.goal && W.speedNow > 0.3 && W.vh != null) { look.yawT += angDiff(look.yawT, W.vh) * Math.min(1, dt * 3.4); look.pitchT += (0.04 - look.pitchT) * Math.min(1, dt * 2.5); }          // a walk to a spot turns the head to where it goes, gently
      else if (!W.goal && W.look && W.speedNow < 0.3) { const want = Math.atan2(W.look.x - W.pos.x, W.look.z - W.pos.z); const e = angDiff(look.yawT, want); look.yawT += e * Math.min(1, dt * 4); look.pitchT += (-0.12 - look.pitchT) * Math.min(1, dt * 3); if (Math.abs(e) < 0.04) W.look = null; }       // having arrived at something, look at it
    }
    const ky = 1 - Math.exp(-dt * (look.locked ? 70 : 34));      // v0.2: a captured mouse is nearly direct (about 15 ms behind); a drag or the arrow keys keep the softer 30 ms
    fp.yaw += angDiff(fp.yaw, look.yawT) * ky; fp.pitch += (look.pitchT - fp.pitch) * ky;
    if (fp.yaw > Math.PI) { fp.yaw -= 2 * Math.PI; look.yawT -= 2 * Math.PI; } else if (fp.yaw < -Math.PI) { fp.yaw += 2 * Math.PI; look.yawT += 2 * Math.PI; }
  }
  /* what the crosshair (or, with a free cursor, the pointer) points at; the label and the outline follow it every frame and are cleared the moment nothing is aimed */
  let aimC = null, aimP = null, aimTag = null;
  function aimTick(dt) {
    const FPS = window.PassageFPS, W = S.world; const ok = mode === 'A' && !paused && !view.cine && !S.over && !W.hide;
    aimC = ok ? FPS.aim(view, S, 0, 0) : null;
    const usePtr = ok && !document.documentElement.classList.contains('ptouch') && !look.locked && look.pmoved > 0 && look.pmoved < 2.5;
    aimP = usePtr ? FPS.aim(view, S, look.ax, look.ay) : null; if (look.pmoved > 0) look.pmoved += dt;
    const a = usePtr ? aimP : aimC; view.aimed = a; FPS.drawMarker(view, a, dt);
    const el = $('aimlabel'), cr = $('cross'); if (!el) return;
    const key = a ? a.label + '|' + a.far + '|' + (usePtr ? 'p' : 'c') : (ok && !W.goal && W.near && document.documentElement.classList.contains('ptouch') ? 'n|' + W.near.label : '');
    if (key !== aimTag) { aimTag = key; if (a) { el.innerHTML = '<b>' + UI.esc(a.label) + '</b>' + (a.far ? '<small>Too far</small>' : ''); el.hidden = false; el.classList.toggle('far', !!a.far); } else el.hidden = true; }
    if (a && usePtr) { el.style.left = Math.max(70, Math.min(cv.clientWidth - 70, look.px)) + 'px'; el.style.top = Math.max(10, look.py - 46) + 'px'; el.classList.add('atptr'); } else { el.style.left = ''; el.style.top = ''; el.classList.remove('atptr'); }
    cr.hidden = !ok || (usePtr && !a); cr.classList.toggle('hot', !!aimC && !aimC.far); cr.classList.toggle('dim', !look.locked && !document.documentElement.classList.contains('ptouch'));
    const ub = $('b-use'); if (ub && !ub.hidden) { const lab = aimC && !aimC.far ? aimC.label : (W.near ? W.near.label : ''); ub.dataset.l = lab ? lab.slice(0, 26) : ''; ub.classList.toggle('ready', !!lab); }
  }
  function tick(dt, t) {
    if (!S || !view || !S.world || $('game').hidden) return; view.S = S;
    const W = S.world; { const tb = $('tut'); if (tb) { tb.classList.toggle('bm', mode === 'B'); tb.style.visibility = view.cine || (!$('panel').hidden && mode === 'A' && document.documentElement.classList.contains('ptouch')) ? 'hidden' : ''; } }
    if (mode === 'A') headTick(dt);
    if (mode === 'A' && !paused && !view.cine && !S.over) {
      const mv = moveInput(); if (mv) grace = false;
      if (!grace) Wd.step(S, dt, Object.assign(mv || { x: 0, z: 0, run: false }, { fp: { yaw: view.fp.yaw } }));
      footfalls(W);
      for (const e of Wd.drain(S)) onEvent(e);
    } else { if (mode === 'A') { W.sp = 0; W.speedNow = 0; W.running = false; W.turn = 0; W.roll = 0; W.pitch = 0; W.moving = false; if (W.goal) Wd.cancelGoal(S, 'paused'); } for (const e of Wd.drain(S)) onEvent(e); }
    if (mode === 'A') aimTick(dt);
    if (mode === 'A' || Tut.index === 11) Tut.tick(dt, {      /* third playthrough (touch): the last step, "call the council", never finished because the tutorial only ticked while walking, so its box sat over the council's dials. */  S, mode, cine: !!view.cine, paused, panel: cur && cur.kind, room: W.room, lamp: W.lamp, hidden: !!W.hide, aim: view.aimed, locked: look.locked, yaw: view.fp.yaw, pitch: view.fp.pitch });
    if (Tut.active && stk.on && mode === 'A') Tut.input('stick');
    moodT -= dt; if (moodT <= 0) { moodT = 0.6; PS.mood({ dread: W.dread, lit: Wd.roomLit(S, W.room) }); }
    view.setGoalMark(mode === 'A' && W.goal && !view.cine ? { x: W.goal.x, z: W.goal.z, room: Wd.roomAt(W.goal.x, W.goal.z, W.room), path: W.goal.path, run: W.goal.run } : null);
    markObjective(dt); if (mode === 'A' && !paused && !view.cine) playT += dt;
    // HUD at 8 Hz
    hudT -= dt; if (hudT <= 0) { hudT = 0.12; drawHud(); }
    sub.t += dt; if (sub.list.length && sub.t > 4.5) { sub.list.shift(); sub.t = 2.5; drawSubs(); }
    autoSaveT += dt; if (autoSaveT > 8) { autoSaveT = 0; save(); }
  }
  function setHtml(id, html) { if (lastHud[id] !== html) { lastHud[id] = html; $(id).innerHTML = html; } }
  function drawHud() {
    if (mode !== 'A') return; const W = S.world;
    setHtml('vitals', HUD.vitals(S)); setHtml('inv', HUD.inventory(S, ctx)); setHtml('prompt', paused || view.cine ? '' : HUD.prompt(S));
    $('b-lamp').classList.toggle('on', !!W.lamp); $('b-lamp').disabled = !W.inv.some((s) => s.id === 'lamp'); $('b-rod').disabled = !W.inv.some((s) => s.id === 'rod'); $('b-rod').textContent = 'Rod ' + (W.inv.some((s) => s.id === 'rod') ? W.rodC : '');
    $('hudA').classList.toggle('exposed', (W.expose || 0) > 0.3); $('hudA').classList.toggle('gripped', (W.catches || 0) > 0);
    $('hideveil').hidden = !W.hide; $('b-use').textContent = W.hide ? 'Leave' : 'Use'; if (W.hide) $('b-use').dataset.l = '';
    const g = goalLine(); setHtml('goalline', g ? '<span>' + g + '</span>' : '');
  }
  /* the goal line: the next thing to do (world.objective, guidance only), and a marker on the floor that comes up on H or after a long wait with nothing done */
  let playT = 0, obj = null, objT = 0, objSteps = -1, objKey = '', stillT = 0, hintOn = false;
  function goalLine() {
    const W = S.world; if (view && view.cine) return ''; if (S.pending.length) return 'A matter waits on the council desk. Sit at the chair to read it.';
    objT -= 0.12; if (objT <= 0 || objSteps !== W.steps) { objT = 0.5; objSteps = W.steps; obj = Wd.objective(S); const k = obj ? obj.iid + '|' + obj.room : ''; if (k !== objKey) { objKey = k; stillT = 0; } }
    if (!obj) return '';
    if (!W.lamp && !Wd.roomLit(S, W.room) && Wd.has(W, 'lamp') && ((W.lampT || 0) > 0 || Wd.has(W, 'cells'))) return '<b>Dark</b> The lights are out. ' + (document.documentElement.classList.contains('ptouch') ? 'Tap Lamp' : 'Press F') + ' to light your lamp.';
    if (playT > 60 && !hintOn && stillT < 20 && (window.innerWidth < 900 || window.innerHeight < 540)) return '';      // v0.5: on a small screen the line gets out of the way after the first minute (H brings it back, and it returns by itself if you stand still)
    const first = !W.excursions && W.steps < 3 ? (document.documentElement.classList.contains('ptouch') ? ' Drag the stick to walk, drag the picture to look, tap Use at things.' : (lockOK() ? ' Mouse to look, WASD to walk, E to use, F for the lamp, H to mark it.' : ' Drag the picture to look, WASD to walk, E to use, F for the lamp, H to mark it.')) : '';
    return '<b>Next</b> ' + UI.esc(obj.text) + '.' + (obj.note ? ' <small class="gnote">' + UI.esc(obj.note) + '.</small>' : '') + first;
  }
  function markObjective(dt) {
    if (!view || !view.setMark) return; const W = S.world;
    const obj0 = obj; if (paused || view.cine || mode !== 'A' || (!obj0 && !(Tut.active && Tut.target(S)))) { view.setMark(null); const a0 = $('markarrow'); if (a0) a0.hidden = true; return; }
    stillT += dt; const tg = Tut.active ? Tut.target(S) : null; const on = !!tg || hintOn || stillT > 35; const ob = tg || obj0; view.setMark(on ? ob : null); if (!ob) { const a1 = $('markarrow'); if (a1) a1.hidden = true; return; }
    const pr0 = ob.room === W.room ? Scene.project(view, ob.x, 0.8, ob.z) : null, offscreen = !!pr0 && !(pr0.on && pr0.x > 40 && pr0.x < view.st.w - 40 && pr0.y > 40 && pr0.y < view.st.h - 80);
    // when the place is out of the picture, an arrow on the edge of the glass points toward it
    let ar = $('markarrow'); if (!ar) { ar = document.createElement('div'); ar.id = 'markarrow'; $('hudA').appendChild(ar); }
    if (!(on || (offscreen && (tg || stillT > 2.5))) || ob.room !== W.room) { ar.hidden = true; return; }      // v0.5: a goal that is out of the picture gets its edge arrow after 2.5 s (the first lever was off to the side of the first camera), the floor ring only on H or after a long wait
    const pr = Scene.project(view, ob.x, 0.8, ob.z), w = view.st.w, h = view.st.h, m = 46;
    if (pr.on && pr.x > m && pr.x < w - m && pr.y > m && pr.y < h - m * 1.6) { ar.hidden = true; return; }
    const cx = w / 2, cy = h / 2; let dx = pr.x - cx, dy = pr.y - cy; if (pr.behind) { dx = -dx; dy = -dy; } const k = Math.min((w / 2 - m) / Math.max(1e-3, Math.abs(dx)), (h / 2 - m * 1.6) / Math.max(1e-3, Math.abs(dy)));
    ar.hidden = false; ar.style.left = (cx + dx * k) + 'px'; ar.style.top = (cy + dy * k) + 'px'; ar.style.transform = 'translate(-50%,-50%) rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI + 90) + 'deg)';
  }
  function say(text, kind) { { const Wn = S && S.world && S.world.need; if (Wn && /^The door /.test(text) && text.indexOf(Wn.why) > 0 && S.world.t - Wn.t < 5 && !S.world.goal) return; } if (sub.list.length && sub.list[sub.list.length - 1].text === text) { sub.t = 0; return; } sub.list.push({ text, kind: kind || 'say' }); if (sub.list.length > 3) sub.list.shift(); sub.t = 0; drawSubs(); }
  function drawSubs() { setHtml('subs', HUD.subs(sub.list)); }

  /* ---------- world events ---------- */
  function onEvent(e) {
    Tut.event(e);
    switch (e.type) {
      case 'sub': say(e.text, e.kind); if (e.kind === 'warden') SFX.sting(); else if (e.kind !== 'sys') PS.duck(2.4); break;
      case 'read': openPanel(HUD.reading(e)); if (e.kind === 'clue') SFX.pick(); save(); break;
      case 'panel': openByName(e); break;
      case 'pick': SFX.pick(); say('Taken: ' + (L.ITEMS[e.item] ? L.ITEMS[e.item].name : e.item) + '.', 'sys'); break;
      case 'door': SFX.door(e.open); break;
      case 'denied': SFX.deny(); break;
      case 'lamp': SFX.lamp(S.world.lamp); break;
      case 'rod': SFX.rod(); view.shake = 0.5; break;
      case 'hit': SFX.hit(); view.hurt = 1; view.shake = 1; break;
      case 'bang': SFX.bang(); view.shake = 0.6; break;
      case 'phantom': case 'falsesound': SFX.phantom(); break;
      case 'down': {      // v0.9x playtest: being caught only changed the room; now the screen goes black for a moment, then clears in the medbay
        say('Everything goes dark. You wake in the medbay.', 'sys');
        let c = document.getElementById('caught'); if (!c) { c = document.createElement('div'); c.id = 'caught'; c.setAttribute('aria-live', 'polite'); (document.querySelector('.passage') || document.body).appendChild(c); }
        c.innerHTML = '<b>Caught</b><span>You were down for hours. Someone carried you to the medbay. You lost your lamp cell and a little standing.</span>'; c.className = 'show'; clearTimeout(c._t); c._t = setTimeout(() => { c.className = ''; }, 3200); break; }
      case 'warn': { SFX.heart(); if (e.what === 'grip' || e.k === 1) setTimeout(SFX.sting, 350); view.shake = Math.max(view.shake || 0, 0.4); break; }
      case 'taken': presenceTakes(e); break;
      case 'cut': playCine(e.id); break;
      case 'council': sitDown(); break;
      case 'talk': openPanel(HUD.talk(S, e, ctx), { kind: 'talk', cid: e.cid }); ctx.talkCid = e.cid; ctx.say = ''; break;
      case 'repair': SFX.pick(); break;
      case 'heal': SFX.pick(); break;
      case 'hide': if (!e.on) closePanel(); SFX.hide(e.on); lastHud = {}; drawHud(); break;
      case 'cam': break;
      case 'full': SFX.deny(); break;
      default: break;
    }
  }

  /* v0.2 the Presence keeps you: a black cut with a heartbeat, then the end sheet (what happened, what it means, Play again / title) */
  function presenceTakes(e) {
    releaseLock(); closePanel(); paused = true; SFX.hit(); setTimeout(SFX.sting, 300); setTimeout(SFX.heart, 900); if (view) view.hurt = 1;
    let c = document.getElementById('caught'); if (!c) { c = document.createElement('div'); c.id = 'caught'; c.setAttribute('aria-live', 'polite'); (document.querySelector('.passage') || document.body).appendChild(c); }
    c.innerHTML = '<b>The Presence</b><span>' + (e.how === 'exposed' ? 'Your lamp gave you away. It did not hurry.' : 'It had hold of you for the last time.') + '</span>'; c.className = 'show'; clearTimeout(c._t);
    c._t = setTimeout(() => { c.className = ''; afterEnd(); renderEnd(); }, 2600);
  }
  /* ---------- panels ---------- */
  let cur = null;
  function openPanel(p, st) { if (!p) return; if (look.locked) look.relock = true; releaseLock(); if (S && S.world) { const W0 = S.world; W0.sp = 0; W0.speedNow = 0; W0.turn = 0; if (W0.goal) Wd.cancelGoal(S, 'panel'); } cur = st || { kind: 'sheet' }; cur.build = cur.build || null; $('panel-title').textContent = p.title; $('panel-body').innerHTML = p.body; $('panel').hidden = false; paused = true; const f = $('panel-body').querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true }); }
  function closePanel() { const was = !$('panel').hidden; $('panel').hidden = true; paused = false; cur = null; $('stage3d').focus({ preventScroll: true }); if (was && look.relock && mode === 'A') { look.relock = false; setTimeout(() => requestLock(true), 50); } }
  function refreshPanel() {
    if (!cur) return; let p = null;
    if (cur.kind === 'fuse') p = HUD.fuse(S); else if (cur.kind === 'keypad') p = HUD.keypad(S, ctx); else if (cur.kind === 'airlock') p = HUD.airlock(S); else if (cur.kind === 'reader') p = HUD.reader(S, ctx);
    else if (cur.kind === 'locker') p = HUD.locker(S, cur.ev); else if (cur.kind === 'talk') p = HUD.talk(S, { cid: cur.cid }, ctx); else if (cur.kind === 'notebook') p = HUD.notebook(S, ctx); else if (cur.kind === 'tree') p = HUD.tree(S, ctx);
    if (p) { const sc = $('panel-body').scrollTop; $('panel-title').textContent = p.title; $('panel-body').innerHTML = p.body; $('panel-body').scrollTop = sc; }
  }
  function openByName(e) {
    ctx.msg = ''; ctx.say = '';
    if (e.panel === 'fuse') openPanel(HUD.fuse(S), { kind: 'fuse' });
    else if (e.panel === 'keypad') { ctx.which = e.which; ctx.digits = ''; openPanel(HUD.keypad(S, ctx), { kind: 'keypad' }); }
    else if (e.panel === 'airlock') openPanel(HUD.airlock(S), { kind: 'airlock' });
    else if (e.panel === 'reader') { ctx.order = []; ctx.show = null; openPanel(HUD.reader(S, ctx), { kind: 'reader' }); }
    else if (e.panel === 'locker') openPanel(HUD.locker(S, e), { kind: 'locker', ev: e });
    else if (e.panel === 'tree') openPanel(HUD.tree(S, ctx), { kind: 'tree' });
    else if (e.panel === 'cams') openPanel(HUD.cams(S), { kind: 'sheet' });
  }
  function openNotebook() { if (mode !== 'A' || $('game').hidden) return; if (cur && cur.kind === 'notebook') return closePanel(); openPanel(HUD.notebook(S, ctx), { kind: 'notebook' }); }
  $('panel-x').onclick = closePanel;

  /* ---------- cutscenes (v0.9x first person): the camera is the player's own eyes, so there is no body to show ----------
     A shot is a camera move (p,t to p2,t2 over dur; 'eye' stands for where the head is now, 'ahead' for a point 3 m in front of it) plus, optionally, actors: { who (a crew role, or 'saboteur' / 'keeper' / 'listener'),
     at:[x,z], face deg, pose, pose2, k0, k1, from (s, fades in at that time) }. Actors are never walked (no gait on show): they stand and fade in. The last shot ends where the head is, so play simply continues. */
  const propOf = (room, t) => L.ROOMS[room].props.find((p) => p.t === t);
  function cineShots(name) {
    const W = S && S.world, fw = W ? [Math.sin(W.face), Math.cos(W.face)] : [0, 1], ex = W ? W.pos.x : 0, ez = W ? W.pos.z : 0;
    if (name === 'wake') return [
      { p: [-8.2, 0.7, -1.9], t: [-8.2, 3.2, -1.3], p2: [-8.2, 0.95, -1.8], t2: [-7.4, 2.5, 0.0], dur: 4.2, line: 'Cold, and then a ceiling. A lamp that flickers when it should not.', hide: true, sway: 0.03 },
      { p: [-8.2, 0.95, -1.8], t: [-7.4, 2.5, 0.0], p2: [-8.1, 1.35, -1.45], t2: [-6.2, 1.2, 0.6], dur: 4.4, line: 'The lid of your pod is up. The cycle ended early, and nobody came to wake you.', sway: 0.02 },
      { p: [-8.1, 1.35, -1.45], t: [-6.2, 1.2, 0.6], p2: [ex, 1.65, ez], t2: [ex + fw[0] * 3, 1.5, ez + fw[1] * 3], dur: 3.6, line: 'The controller still knows something. Find out what.' }
    ];
    if (name === 'morgue') { const d = propOf('medbay', 'drawers') || { x: 28, z: 4.5 }; return [
      { p: [ex, 1.65, ez], t: [ex + fw[0] * 3, 1.4, ez + fw[1] * 3], p2: [(ex * 2 + d.x) / 3, 1.5, (ez * 2 + d.z + 1.1) / 3], t2: [d.x, 1.0, d.z], dur: 2.6, line: 'Drawer 14 sticks, then gives. The tag has been written over twice.' },
      { p: [(ex * 2 + d.x) / 3, 1.5, (ez * 2 + d.z + 1.1) / 3], t: [d.x, 1.0, d.z], p2: [(ex * 2 + d.x) / 3, 1.45, (ez * 2 + d.z + 1.1) / 3], t2: [d.x + 0.5, 0.85, d.z], dur: 2.6, line: '' }]; }
    if (name === 'sealed') return [
      { p: [ex, 1.65, ez], t: [42, 1.4, 40], p2: [ex + (42 - ex) * 0.12, 1.65, ez + (40 - ez) * 0.12], t2: [43.6, 1.45, 43.6], dur: 4.8, line: 'Beyond the outer door the lights are red. Someone has been living here.', acts: [{ who: 'saboteur', at: [43.6, 43.4], face: 200, from: 1.8, fade: 1.4 }] }];
    if (name === 'sit') return [{ p: [ex, 1.65, ez], t: [ex + fw[0] * 3, 1.3, ez + fw[1] * 3], p2: [L.SEAT.x, 1.28, L.SEAT.z], t2: [43.6, 0.95, 1.75], dur: 2.4, line: '' }];
    return [];
  }
  function playCine(name, done) {
    const shots = cineShots(name); if (!shots.length || !view) { done && done(); return; }
    view.cine = { name }; $('cine').hidden = false; document.body.classList.add('cining'); let i = 0, t0 = view.st.time; paused = true; releaseLock();
    const PP = window.PassagePeople, used = []; let lastLook = null;
    const stage = (sh) => {                                   // find or call up each actor of this shot
      for (const a of sh.acts || []) {
        const f = view.npcs.find((n) => n.role === a.who) || view.pres[a.who];
        if (f) { if (!f.cine) { f.cine = true; f.pose0 = f.group.position.clone(); used.push(f); } a.f = f; }
      }
    };
    const next = () => { if (i >= shots.length) return end(); const sh = shots[i]; $('cine-line').textContent = sh.line || ''; t0 = view.st.time; view.cutFade = i === 0 ? 1 : 0; stage(sh); };
    const end = (ev0) => { const skipped = !!(ev0 && ev0.type); for (const f of used) { f.cine = false; if (PP.setAlpha) PP.setAlpha(f, 1); } view.pres.saboteur && (view.pres.saboteur.group.visible = false); view.cine = null; view.hold(null); $('cine').hidden = true; document.body.classList.remove('cining'); paused = !$('panel').hidden;
      if (lastLook && S && S.world && view.fp) { const W = S.world, yaw = skipped ? W.face : Math.atan2(lastLook[0], lastLook[2]), pitch = skipped ? 0 : Math.atan2(lastLook[1], Math.hypot(lastLook[0], lastLook[2])); look.yawT = view.fp.yaw = yaw; W.face = yaw; look.pitchT = view.fp.pitch = Math.max(-0.5, Math.min(0.5, pitch)); }
      done && done(); };
    let lastT = view.st.time;
    view.hold((dt, t, cam) => {
      const sh = shots[i]; if (!sh) return false; const el = view.st.time - t0, k = Math.min(1, el / sh.dur), e = k * k * (3 - 2 * k), sw = view.reduced && view.reduced() ? 0 : (sh.sway || 0.008);
      const eye = (v) => v;
      const px = sh.p[0] + (sh.p2[0] - sh.p[0]) * e + Math.sin(t * 0.9) * sw, py = sh.p[1] + (sh.p2[1] - sh.p[1]) * e + Math.sin(t * 1.3) * sw * 0.7, pz = sh.p[2] + (sh.p2[2] - sh.p[2]) * e;
      const tx = eye(sh.t[0] + (sh.t2[0] - sh.t[0]) * e), ty = sh.t[1] + (sh.t2[1] - sh.t[1]) * e, tz = sh.t[2] + (sh.t2[2] - sh.t[2]) * e;
      cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); const fv = view.fp ? view.fp.fov : 70; if (Math.abs(cam.fov - fv) > 0.01) { cam.fov = fv; cam.updateProjectionMatrix(); } lastLook = [tx - px, ty - py, tz - pz];
      const d2 = Math.max(0.001, view.st.time - lastT); lastT = view.st.time;
      for (const a of sh.acts || []) {
        const f = a.f; if (!f) continue; const shown = !a.from || el >= a.from; f.group.visible = shown; if (!shown) continue;
        f.group.position.set(a.at[0], 0, a.at[1]); f.group.rotation.y = (a.face || 0) * Math.PI / 180; if (PP.setAlpha) PP.setAlpha(f, Math.min(1, (el - (a.from || 0)) / (a.fade || 0.01)));
        const kk = (a.k0 || 0) + ((a.k1 == null ? 0 : a.k1) - (a.k0 || 0)) * e; PP.tick(f, d2, 0, { pose: a.pose || 'stand', to: a.pose2, k: kk });
      }
      if (k >= 1) { i++; next(); }
      return true;
    });
    $('cine-skip').onclick = end; next();
  }
  if ($('cine-skip')) $('cine-skip').onclick = () => { /* set when a scene plays */ };

  /* ---------- mode switch: the chair ---------- */
  function sitDown() {
    if (!S || S.over) return; const W = S.world; closePanel();
    SFX.chair(); const go = () => playCine('sit', () => { Wd.endExcursion(S); enterCouncil(); });
    if (C) go(); else { say('The chamber fills.', 'sys'); ensureCouncil().then(go); }
    void W;
  }
  function enterCouncil() {
    releaseLock(); mode = 'B'; ctx.tab = 'table'; ctx.view = 'table'; ctx.motion = null; ctx.stance = null; document.body.classList.add('modeB'); $('game').classList.remove('modeA'); $('game').classList.add('modeB'); $('hudA').hidden = true; $('hudB').hidden = false; $('controls').hidden = false;
    C.show(true); C.setView('table'); paused = false; render(); save();
  }
  function leaveCouncil() {
    mode = 'A'; $('game').classList.remove('modeB'); $('game').classList.add('modeA'); $('hudA').hidden = false; $('hudB').hidden = true; $('controls').hidden = true; C.show(false); view.setMode('A'); view.cutFade = 1; const W = S.world; W.pos.x = L.SEAT.x - 0.4; W.pos.z = L.SEAT.z; W.face = Math.PI / 2; W.room = 'council'; look.yawT = null; render(); save();
  }
  function setMode(m) {
    if (!S || m === mode) return;
    if (m === 'B') { const W = S.world, d = Math.hypot(W.pos.x - L.SEAT.x, W.pos.z - L.SEAT.z); if (W.room !== 'council' || d > 3.6) { say('The council meets in the chamber. Walk to the chair at the table, or press E at it.', 'sys'); return; } sitDown(); } else leaveCouncil();
  }

  /* ---------- Mode B: render the side, the dossier, the rail ---------- */
  function render() {
    if (!S) return; const r = UI.rail(S);
    $('r-year').textContent = r.year; $('r-pop').textContent = r.pop; $('r-order').textContent = r.order; $('r-hull').textContent = r.hull; $('r-order').className = r.orderTone; $('r-hull').className = r.hullTone; $('r-act').textContent = r.act; $('r-prog').style.width = Math.min(100, r.prog).toFixed(1) + '%';
    for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === mode);
    const side = $('side'); const top = side.scrollTop;
    if (mode === 'B') {
      $('overtop').innerHTML = UI.dials(S); side.innerHTML = UI.sideB(S, ctx); side.scrollTop = top;
      const over = !!S.over, pend = S.pending.length > 0; $('b-end').hidden = !(over && ctx.endDismissed); for (const id of ['b-q', 'b-y', 'b-run']) $(id).disabled = over || pend; $('runhint').textContent = pend ? 'Next: read the matter on your desk and decide it (the first card in the list).' : over ? 'The passage is over.' : 'Next: let a quarter pass, or walk the ship (Leave the chair) to look into what the council is hearing.';
      $('v-table').classList.toggle('on', ctx.view === 'table'); $('v-ship').classList.toggle('on', ctx.view === 'ship');
      C.sync({ tabled: ctx.card, stance: ctx.motion ? ctx.stance : null, selRoom: ctx.selRoom, flows: ctx.flows, view: ctx.view, focus: ctx.focus || null, hover: ctx.hover });
    } else side.innerHTML = '';
    renderDossier(); renderEnd();
  }
  function renderDossier() {
    const d = S && !S.over && mode === 'B' ? UI.dossier(S) : null, el = $('dossier'); el.hidden = !d; if (!d) { el.dataset.shown = ''; return; }
    $('dos-title').textContent = d.title; $('dos-kind').textContent = d.kind; $('dos-body').innerHTML = d.body; const first = $('dos-body').querySelector('button:not(:disabled)'); if (first && !el.dataset.shown) first.focus(); if (!el.dataset.shown) SFX.matter(); el.dataset.shown = '1';
  }
  function renderEnd() {
    const el = $('endsheet'), has = S && S.over; if (!has) { el.hidden = true; return; } if (!el.hidden || ctx.endDismissed) return;      // v0.2: "Read the log" used to close the sheet and the next render opened it again
    const e = UI.ending(S); $('end-title').textContent = e.title; $('end-kind').textContent = e.kind; $('end-body').innerHTML = e.body;
    const failed = S.over && S.over.kind === 'fail';        // v0.9y: nobody lands after a failure, so there is no Landfall to continue to
    $('end-foot').innerHTML = '<button id="e-log">Read the log</button>' + (failed ? '<button id="e-again" class="go">Play again</button><button id="e-menu">Back to the title</button>' : '<button id="e-menu">Menu</button><a class="go" id="e-go" href="../landfall/index.html" data-tip="Your ship, its people and what you learned are written to the Ark Manifest. Landfall reads them.">Continue to Landfall</a>');
    $('e-log').onclick = () => { el.hidden = true; ctx.endDismissed = true; ctx.tab = 'log'; const go = () => { if (mode !== 'B') enterCouncil(); render(); }; if (C) go(); else ensureCouncil().then(go); };
    $('e-menu').onclick = () => { el.hidden = true; ctx.endDismissed = false; toTitle(); };
    if ($('e-again')) $('e-again').onclick = () => { el.hidden = true; ctx.endDismissed = false; audio(); newGame({ seed: 1 + Math.floor(Math.random() * 999998), pkg, kind: D.PACKAGES[pkg].manifest }); };
    el.hidden = false; if (failed) SFX.fail(); else SFX.arrive(); ($('e-again') || $('e-go') || $('e-menu')).focus();
  }
  /* coordinator item: a failed voyage (breach, blackout, collapse, extinct, flyby, the Presence...) used to write its manifest too, and Landfall's title then offered a chained start from a dead ship.
     Only arrivals (kind arrival or partial, the sheets that offer "Continue to Landfall") write it; a failure clears the chain slot (and this title's own "chain" button hides with it). */
  function afterEnd() { if (!S || !S.over) return; if (S.over.kind === 'fail') { Manifest.clear(); save(); return; } if (S.manifestOut) { Manifest.save(S.manifestOut); save(); } }

  /* ---------- time ---------- */
  function step(kind) {
    if (!S || S.over || S.pending.length || mode !== 'B') return;
    const hull0 = S.dials.hull, y0 = S.year; let n = 0; const max = kind === 'q' ? 1 : kind === 'y' ? 4 : 400, act0 = S.act;
    while (n < max && !S.over && !S.pending.length) { Wd.quarterEffects(S); R.advance(S); n++; if (kind === 'y' && S.q === 0) break; if (kind === 'run' && S.act !== act0) break; }
    if (S.dials.hull < hull0 - 0.5 && view) view.hurt = 0.6;
    const W = S.world; W.dread = Math.max(8, W.dread - 25); W.hp = Math.min(100, W.hp + 25); W.alarm = 0; if (W.lampT < 120) W.lampT = Wd.T.CELL_SEC * 0.6;
    ctx.motion = null; ctx.stance = null; render(); save(); if (S.over) afterEnd(); else if (!S.pending.length) SFX.year();
    $('stagemsg').innerHTML = 'Year ' + S.year + ' of ' + S.trip + '<small>' + (S.pending.length ? 'A matter is waiting on your desk.' : kind === 'run' ? (S.year - y0) + ' years passed.' : 'The quarter passes.') + '</small>'; setTimeout(() => { $('stagemsg').innerHTML = ''; }, 3500);
  }
  function afterAction() { render(); save(); }
  function ensureApp() { const T0 = D.TRUTHS[ctx.concl.hyp]; return T0.resolutions.some((r) => r.id === ctx.concl.app) ? ctx.concl.app : T0.resolutions[0].id; }

  /* ---------- starting, resuming, ending ---------- */
  const LOAD_LINES = ['The Ark has been dark for twenty years.', 'Warming the cryo bay.', 'Somebody opened your pod early.', 'The ring corridors are cold.', 'Checking the lamps.', 'Someone aboard is hiding something.'];      // session 7: the load bar used to say only 'Loading the ship' for 15 seconds on a slow machine; the wait now carries the hook
  async function begin(state, m, resume) {
    S = state; grace = !resume && (m || 'A') === 'A' && !(state.world && state.world.t > 1); ctx.endDismissed = false;      // round 14: set before the load, the world used to tick behind the loading card (2.9 s of it before the wake film)
    if (window.__titleStage) window.__titleStage.stop(); $('title').hidden = true; $('game').hidden = false; $('endsheet').hidden = true; $('dossier').hidden = true; $('dossier').dataset.shown = '';
    $('loading').hidden = !!view; if (!view) await prebuild(); if (!view) return;
    if (!view.allDone) {                                   // v0.41: every room and figure is made before play (nothing is built while you walk); on a slow machine this is the short load
      $('loading').hidden = false; const iv = setInterval(() => { $('load-bar').style.width = Math.round((view.allFrac || 0) * 100) + '%'; $('load-pct').textContent = Math.round((view.allFrac || 0) * 100) + '%'; { const f = view.allFrac || 0; $('load-msg').textContent = LOAD_LINES[Math.min(LOAD_LINES.length - 1, Math.floor(f * LOAD_LINES.length))]; } }, 120);
      try { await view.buildAll(); } catch (e) { console.warn('build', e); } clearInterval(iv); $('loading').hidden = true;
    }
    if (window.PassageKit && window.PassageKit.failed.length) setTimeout(() => say(window.PassageKit.failed.length + ' surface picture(s) did not load; the ship is drawn without them. Reload the page to try again.', 'sys'), 2500);
    view.active = true; view.S = S; if (!S.world) Wd.init(S); view.needPres(S.world.pres && S.world.pres.kind); if (m === 'B') await ensureCouncil(); view.lastRoom = null; view.cutFade = 1; view.cine = null; view.hold(null); closePanel();
    ctx.concl = { hyp: D.TRUTH_IDS[0], app: D.TRUTHS[D.TRUTH_IDS[0]].resolutions[0].id, sus: 'none' }; sub.list = []; drawSubs(); lastHud = {}; look.yawT = null; if (S.world) S.world.goal = null;
    view.st.size(); mode = m || 'A'; $('game').classList.toggle('modeA', mode === 'A'); $('game').classList.toggle('modeB', mode === 'B'); $('hudA').hidden = mode !== 'A'; $('hudB').hidden = mode !== 'B'; $('controls').hidden = mode !== 'B';
    if (C) C.show(mode === 'B'); if (mode === 'B') { C.setView('table'); } view.setMode(mode);
    render(); save(); $('stage3d').focus({ preventScroll: true });
    if (!resume && !S.world.seenCut.wake) { S.world.seenCut.wake = 1; playCine('wake'); }
  }
  function newGame(opts) {
    const st = R.create(opts); Wd.init(st); store.set('proxima-passage-last', String(opts.seed)); if (Tut.shouldStart() && !opts.noTutorial) Tut.arm(); begin(st, 'A');
  }
  function toTitle() { if (view) view.active = false; save(); $('game').hidden = true; $('title').hidden = false; if (window.__titleStage) { window.__titleStage.start(); window.__titleStage.size(); } refreshTitle(); if (view) view.hold(null); }

  /* ---------- clicks ---------- */
  document.addEventListener('click', (ev) => {
    const t = ev.target.closest && ev.target.closest('[data-act],[data-mode]'); if (!t || t.disabled || !S) return; audio();
    if (t.dataset.mode) return setMode(t.dataset.mode);
    const a = t.dataset.act, id = t.dataset.id, W = S.world;
    switch (a) {
      // --- panels
      case 'fuse': { const r = Wd.fuseSet(S, id, t.dataset.on === '1'); if (!r.ok && r.msg) say(r.msg, 'sys'); SFX.key(); refreshPanel(); break; }
      case 'key': { SFX.key(); if (id === 'C') { ctx.digits = ''; ctx.msg = ''; } else if (id === 'OK') { const r = Wd.keypadTry(S, ctx.which, ctx.digits); if (r.ok) { closePanel(); } else { ctx.msg = 'Wrong code.'; ctx.digits = ''; } } else if (ctx.digits.length < 4) ctx.digits += id; refreshPanel(); drain(); break; }
      case 'air': { const r = Wd.airlockOp(S, id); if (!r.ok && r.msg) say(r.msg, 'sys'); refreshPanel(); drain(); if (r.ok && (id === 'pump' || id === 'equalise')) { say(id === 'pump' ? 'The pump runs for a few seconds. Wait here, then open the outer door from the panel.' : 'The pump runs for a few seconds, then the inner door will open.', 'sys'); closePanel(); } break; }
      case 'chip': { if (!ctx.order.includes(id)) ctx.order.push(id); SFX.key(); refreshPanel(); break; }
      case 'chipclear': ctx.order = []; ctx.msg = ''; ctx.show = null; refreshPanel(); break;
      case 'chiprun': { const r = Wd.profileTry(S, ctx.order); ctx.msg = r.msg || (r.ok ? 'The profile builds itself on the screen.' : ''); ctx.ok = r.ok; if (r.ok) { ctx.order = []; } else ctx.order = []; drain(); refreshPanel(); break; }
      case 'ltake': { if (Wd.lockerTake(S, id, t.dataset.item)) SFX.pick(); else SFX.deny(); cur.ev.contents = W.lockerC[id] || []; refreshPanel(); break; }
      case 'lstash': { Wd.lockerStash(S, id, t.dataset.item); refreshPanel(); break; }
      case 'hide': { Wd.hideIn(S, id); closePanel(); drain(); break; }
      case 'ask': { const cc = S.crew.find((x) => x.id === +id), l0 = cc ? cc.loy : 0, ap = t.dataset.ap; const r = Wd.talk(S, +id, ap);
        /* v0.81: every answer must look different from the last one and say what changed, or the buttons seem dead */
        const lead = ap === 'press' ? 'You lean in and press. ' : ap === 'favour' ? 'You offer a favour (one spare part). ' : 'You ask, politely. ';
        const dl = cc ? Math.round(cc.loy - l0) : 0, tail = r.clue ? '' : (dl < 0 ? ' They trust you less.' : dl > 0 ? ' They trust you more.' : '');
        const n = cc ? (S.inv.talked[cc.id] || 0) : 0;
        PS.duck(3.2);      // third playthrough: a spoken answer was text only and the bed of the ship played on at full level under it
        ctx.say = lead + (r.msg || 'They say nothing.') + tail + (!r.clue && !r.fail && n > 1 ? ' (You have talked ' + n + ' times; try another approach, or another person.)' : '');
        Tut.event({ type: 'ask' }); PS.play('click'); if (r.clue) { say('A clue goes on the corkboard.', 'sys'); SFX.pick(); } refreshPanel(); drain(); save(); break; }
      case 'pin': { SFX.click(); R.pinClue(S, id, t.dataset.t || null); S.myst.manual = true; refreshPanel(); save(); break; }
      case 'slot': { if (id === 'medkit' || id === 'cells') { Wd.useItem(S, id); } else if (id === 'lamp') Wd.toggleLamp(S); else if (id === 'rod') Wd.rod(S); drain(); break; }
      // --- council
      case 'tab': ctx.tab = id; if (id === 'shipview') { ctx.view = 'ship'; } else if (id === 'table') ctx.view = 'table'; return render();
      case 'card': ctx.card = id; ctx.motion = null; ctx.stance = null; return render();
      case 'motion': { ctx.motion = { kind: 'law', key: id, to: +t.dataset.v }; ctx.stance = Council.stance(S, ctx.motion); return render(); }
      case 'vote': return vote(false);
      case 'overrule': return vote(true);
      case 'flow': ctx.flows[id] = !ctx.flows[id]; return render();
      case 'crew': { const on = !(W.crews && W.crews[id]); Wd.setCrew(S, id, on); return render(); }
      case 'lockroom': { const on = !(W.lock && W.lock[id]); Wd.setLock(S, [id], on); return render(); }
      case 'conclude': return conclude();
      case 'alloc': R.setAlloc(S, id, +t.dataset.d); return afterAction();
      case 'pol': R.setPolicy(S, id, +t.dataset.v); return afterAction();
      case 'appr': ctx.approach = id; return render();
      case 'tech': { const r = R.startResearch(S, id, ctx.approach); $('stagemsg').textContent = r.ok ? 'Project started' : r.msg; setTimeout(() => { $('stagemsg').textContent = ''; }, 2500); render(); refreshPanel(); return save(); }
      case 'redo': R.redo(S, id); return afterAction();
      case 'stop': R.stopResearch(S, id); return afterAction();
      case 'pap': R.setApproach(S, id, t.dataset.a); return afterAction();
      case 'plan': R.setBurnPlan(S, id); return afterAction();
      case 'decide': { R.decide(S, +t.dataset.uid, +t.dataset.i); $('dossier').dataset.shown = ''; return afterAction(); }
    }
  });
  function drain() { for (const e of Wd.drain(S)) onEvent(e); }
  function vote(over) {
    const m = ctx.motion; if (!m) return; const st = ctx.stance; let yes = 0, no = 0; for (const d of D.DEPT_IDS) { const v = st[d].v; if (v > 0.15) yes++; else if (v < -0.15) no++; }
    const passes = yes >= no; let msg;
    if (passes) { R.setPolicy(S, m.key, m.to); msg = 'The motion carries, ' + yes + ' to ' + no + '.'; }
    else if (over) { R.setPolicy(S, m.key, m.to); R.applyFx(S, { order: -3, legit: -2 }); msg = 'You overrule the table. The motion stands; the table will remember.'; }
    else msg = 'The motion falls, ' + no + ' to ' + yes + '.';
    $('stagemsg').innerHTML = msg; setTimeout(() => { $('stagemsg').innerHTML = ''; }, 3200); ctx.motion = null; ctx.stance = null; afterAction();
  }
  function conclude() { const c = ctx.concl, res = R.conclude(S, c.hyp, c.sus, c.app); SFX.verdict(); $('stagemsg').innerHTML = (res.ok ? 'Case closed' : res.wrong ? 'Wrong cause' : 'Not enough proof') + '<small>' + UI.esc(res.msg || '') + '</small>'; setTimeout(() => { $('stagemsg').innerHTML = ''; }, 4500); afterAction(); }
  document.addEventListener('change', (ev) => {
    const t = ev.target; if (!S || !t.dataset || !t.dataset.sel) return;
    if (t.dataset.sel === 'hyp') { ctx.concl.hyp = t.value; ctx.concl.app = D.TRUTHS[t.value].resolutions[0].id; return render(); }
    if (t.dataset.sel === 'app') { ctx.concl.app = t.value; return render(); }
    if (t.dataset.sel === 'sus') { ctx.concl.sus = t.value === 'none' ? 'none' : +t.value; return; }
    if (t.dataset.sel === 'lead') { if (t.value) R.appoint(S, t.dataset.id, +t.value); else S.lead[t.dataset.id] = null; return afterAction(); }
  });
  $('b-end').onclick = () => { ctx.endDismissed = false; $('endsheet').hidden = true; renderEnd(); };
  $('b-q').onclick = () => step('q'); $('b-y').onclick = () => step('y'); $('b-run').onclick = () => step('run');
  $('b-hint').onclick = () => { if (!S || paused) return; hintOn = !hintOn; stillT = 0; objT = 0; $('b-hint').classList.toggle('on', hintOn); say(hintOn ? 'The next place is marked on the floor, and the line says what to do.' : 'Marker off.', 'sys'); };      // session 6: touch has no H key, and the goal line hides after the first minute on a small screen
  $('b-note').onclick = openNotebook; $('b-lamp').onclick = () => { if (S && !paused) Wd.toggleLamp(S); }; $('b-rod').onclick = () => { if (S && !paused) Wd.rod(S); }; $('b-leave').onclick = () => { if (S) { Wd.unhide(S); drain(); } };
  $('v-table').onclick = () => { ctx.view = 'table'; if (ctx.tab === 'shipview') ctx.tab = 'table'; render(); }; $('v-ship').onclick = () => { ctx.view = 'ship'; ctx.tab = 'shipview'; render(); }; $('v-chair').onclick = () => setMode('A');
  const setS = (k, v) => store.set('proxima-passage-' + k, String(v));
  const menu = () => { releaseLock(); Shell.sheet('Menu', '<p>Your game is saved as you go.</p>'
    + '<p style="color:#10121c">Head bob: <b>' + (view && view.fp.bobOn ? 'on' : 'off') + '</b> &nbsp; Sound: <b>' + (PS.muted ? 'off' : 'on') + '</b> <input type="range" id="m-vol" min="0" max="100" value="' + Math.round(PS.volume * 100) + '" aria-label="Volume" style="vertical-align:middle;width:8em"></p>'
    + '<p style="color:#10121c">Field of view <b id="m-fovv">' + Math.round(view ? view.fp.fov : 70) + '</b> <input type="range" id="m-fov" min="60" max="100" value="' + Math.round(view ? view.fp.fov : 70) + '" aria-label="Field of view" style="vertical-align:middle;width:8em"> &nbsp; Mouse speed <b id="m-sensv">' + Math.round((view ? view.fp.sens : 1) * 100) + '%</b> <input type="range" id="m-sens" min="20" max="300" step="5" value="' + Math.round((view ? view.fp.sens : 1) * 100) + '" aria-label="Mouse speed" style="vertical-align:middle;width:7em"></p>'
    + '<div class="opts"><button data-menu="bob">Head bob ' + (view && view.fp.bobOn ? 'off' : 'on') + '</button><button data-menu="snd">Sound ' + (PS.muted ? 'on' : 'off') + '</button><button data-menu="invy">Invert mouse Y: ' + (look.invY ? 'on' : 'off') + '</button><button data-menu="tut">' + (Tut.active ? 'Skip all tutorial steps' : 'Replay tutorial') + '</button><button data-menu="title">Back to the start screen</button><button data-menu="how">How to play</button></div>'); };
  $('b-menu').onclick = menu;
  document.addEventListener('input', (ev) => { const id = ev.target && ev.target.id; if (id === 'm-vol') { PS.setVolume(ev.target.value / 100); audio(); } else if (id === 'm-fov' && view) { view.fp.fov = +ev.target.value; setS('fov', view.fp.fov); const o = $('m-fovv'); if (o) o.textContent = ev.target.value; } else if (id === 'm-sens' && view) { view.fp.sens = ev.target.value / 100; setS('sens', view.fp.sens); const o = $('m-sensv'); if (o) o.textContent = ev.target.value + '%'; } });
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.id === 'm-vol') PS.play('click'); });
  document.addEventListener('click', (ev) => { const m = ev.target.closest && ev.target.closest('[data-menu]'); if (!m) return; if (m.dataset.menu === 'tut') { Shell.closeSheet(); if (Tut.active) { Tut.skipAll(); say('Tutorial skipped. The Menu can replay it.', 'sys'); } else { Tut.arm(); say('The tutorial starts again.', 'sys'); } return; } if (m.dataset.menu === 'snd') { PS.toggle(); audio(); PS.play('click'); menu(); return; } if (m.dataset.menu === 'invy') { look.invY = !look.invY; setS('invy', look.invY ? 'on' : 'off'); PS.play('click'); menu(); return; } if (m.dataset.menu === 'bob') { view.fp.bobOn = !view.fp.bobOn; setS('bob', view.fp.bobOn ? 'on' : 'off'); PS.play('click'); menu(); return; } Shell.closeSheet(); if (m.dataset.menu === 'title') toTitle(); else how(); });

  /* ---------- the canvas (v0.9x): look, click to go, use ----------
     Desktop: the first click on the picture captures the mouse (pointer lock: "Click to look around"); then the mouse turns the head, a left click uses what the crosshair points at (and walks to it first if it is out of
     reach, or walks to the floor point it points at), Esc gives the mouse back. With the mouse free (after Esc, or where the browser will not lock) a drag turns the head and a click walks to the spot or the object
     under the pointer, exactly as before. Touch: a drag anywhere on the picture turns the head, a tap walks to what it touches, the left stick walks. */
  const cv = $('stage3d'); let lastTap = { t: 0, x: 0, y: 0 };
  const isTouchUI = () => document.documentElement.classList.contains('ptouch');
  const lockOK = () => !!(cv.requestPointerLock && !isTouchUI() && !window.__noPointerLock);
  /* v0.2: ask for raw (unaccelerated) mouse movement first, which is what a first-person game wants; where the browser does not offer it, ask plainly; where it refuses both, the free-cursor drag takes over (never a dead button) */
  /* v1.0x (the author, angrily: "in Passage the mouse seems stuck"): the lock can be lost or refused without the player knowing (Esc, alt-tab, a menu, an embedding page, a browser without the API) and then a plain mouse move did
     nothing at all. Now: (1) every click on the picture asks for the lock again unless the browser has really refused it (look.denied); (2) a refused lock switches on the no-lock look: move the pointer to the left or right
     edge of the picture to turn, or hold the button and drag; (3) the prompt says which of these is true. MODEL: the unadjusted-movement request is tried first, its rejection is not a refusal, only the plain request's is. */
  function lockFailed() {
    const now = performance.now(); look.free = true; look.unadj = false;
    if (look.auto || (look.everLocked && now - look.lostAt < 1800)) { look.transient = true; }      // Chrome refuses a re-lock for a moment after Esc: not a denial, the next click tries again
    else look.denied = true;
    showLockHint();
  }
  function requestLock(auto) {       // auto: the game asks by itself (after a panel closes), possibly with no fresh click: a refusal then is never counted as the browser's denial
    if (!lockOK() || look.locked || mode !== 'A') return; const now = performance.now(); if (now - (look.reqAt || 0) < 250) return; look.reqAt = now; look.transient = false; look.auto = auto === true;
    const plain = () => { look.unadj = false; try { const r2 = cv.requestPointerLock(); if (r2 && r2.catch) r2.catch(lockFailed); } catch (e) { lockFailed(); } };
    look.unadj = true;
    try { const r = cv.requestPointerLock({ unadjustedMovement: true }); if (r && r.then) r.then(() => { look.unadj = false; }, plain); } catch (e) { plain(); }
    clearTimeout(look.lt); look.lt = setTimeout(() => { if (!look.locked) lockFailed(); }, 1200);
  }
  function releaseLock() { try { if (document.pointerLockElement === cv) { look.wantRelock = true; document.exitPointerLock(); } } catch (e) { /* none */ } }
  let lockShown = 0;      // round 14: the big 'Click to look around' banner shrinks to a corner chip after 4 s (review13 #6)
  function showLockHint() {
    const h = $('lockhint'); if (!h) return;
    const idle = mode === 'A' && !look.locked && !isTouchUI() && !paused && !(view && view.cine) && S && !S.over && !(S.world && S.world.hide);
    if (!lockOK() || look.denied) {       // v0.9x playtest: where the browser cannot lock the pointer a "Click to look around" button did nothing; say how to look instead, once, and never offer a dead button
      h.hidden = !(idle && !look.dragged); h.classList.add('small', 'info'); h.textContent = 'The browser would not capture the mouse: move to the screen edge, or hold the button and drag, to look'; return;
    }
    h.classList.remove('info'); h.hidden = !idle; if (h.hidden) lockShown = 0; else if (!lockShown) lockShown = performance.now();
    h.classList.toggle('small', lockShown > 0 && performance.now() - lockShown > 4000); h.textContent = look.everLocked ? 'Mouse released: click to look again' : 'Click to look around';
  }
  document.addEventListener('pointerlockchange', () => {
    const was = look.locked; look.locked = document.pointerLockElement === cv; if (look.locked) { look.everLocked = true; look.free = false; look.lockAt = performance.now(); Tut.input('lock'); }
    else if (was) { look.lostAt = performance.now(); lockShown = 0; if (!look.wantRelock) { look.free = true; look.relock = false; } look.wantRelock = false; }       // Esc: the user took the mouse back
    showLockHint();
  });
  document.addEventListener('pointerlockerror', () => { if (look.unadj) return; lockFailed(); });
  setInterval(showLockHint, 400);
  document.addEventListener('mousemove', (ev) => { if (!look.locked || !S || !view || mode !== 'A' || paused || view.cine) return; if (performance.now() - look.lockAt < 80) return;       // v0.2: Chrome sends one huge jump when the lock is taken
    const mx = Math.max(-180, Math.min(180, ev.movementX || 0)), my = Math.max(-180, Math.min(180, ev.movementY || 0)); const k = 0.0022 * (view.fp.sens || 1); turnBy(mx * k, my * k * (look.invY ? -1 : 1)); Tut.input('look'); });
  /* what is under a point of the picture: a thing to use (with its distance), else null */
  const toNdc = (px, py) => [(px / view.st.w) * 2 - 1, -(py / view.st.h) * 2 + 1];
  function pickTarget(px, py) { const a = window.PassageFPS.aim(view, S, ...toNdc(px, py)); return a && a.t.kind !== 'drop' ? a.t : null; }
  /* the floor spot under the pointer. A click on a wall means the foot of that wall; a click through an open doorway means the floor beyond it. */
  const _rc = { r: null };
  function pickFloor(px, py) {
    const W = S.world, R = L.ROOMS[W.room], T = Gfx.T, fp = Scene.floorPoint(view, px, py), inR = (q) => q && q.x >= R.x0 + 0.1 && q.x <= R.x1 - 0.1 && q.z >= R.z0 + 0.1 && q.z <= R.z1 - 0.1;
    if (fp && Math.hypot(fp.x - W.pos.x, fp.z - W.pos.z) > 40) return null;
    if (inR(fp)) return fp;
    const ray = _rc.r || (_rc.r = new T.Raycaster()); ray.setFromCamera(new T.Vector2((px / view.st.w) * 2 - 1, -(py / view.st.h) * 2 + 1), view.camera);
    const box = new T.Box3(new T.Vector3(R.x0, -1, R.z0), new T.Vector3(R.x1, R.h, R.z1)), E = new T.Vector3();
    if (box.containsPoint(view.camera.position) && ray.ray.intersectBox(box, E)) {
      for (const d of Wd.DOORS_OF[W.room] || []) { const v = d.axis === 'v', near = v ? Math.abs(E.x - d.x) < 0.3 : Math.abs(E.z - d.z) < 0.3, along = v ? Math.abs(E.z - d.z) < d.w / 2 : Math.abs(E.x - d.x) < d.w / 2; if (near && along && E.y < 2.3 && fp && Wd.roomAt(fp.x, fp.z, null)) return fp; }
      const dists = [[E.x - R.x0, 1, 0], [R.x1 - E.x, -1, 0], [E.z - R.z0, 0, 1], [R.z1 - E.z, 0, -1]].sort((a, b2) => a[0] - b2[0])[0];
      return { x: Math.max(R.x0 + 0.5, Math.min(R.x1 - 0.5, E.x + dists[1] * 0.75)), z: Math.max(R.z0 + 0.5, Math.min(R.z1 - 0.5, E.z + dists[2] * 0.75)), hit: { x: E.x, y: E.y, z: E.z } };
    }
    return fp && Wd.roomAt(fp.x, fp.z, null) ? fp : null;
  }
  function walkTo(px, py, run, floorOnly) {
    Tut.input('click');
    const W = S.world, pick = pickTarget(px, py); let r, at = null;
    if (pick) { r = Wd.setGoal(S, { target: pick, run }); if (r && r.ok && pick.kind !== 'door') Tut.input('use'); }      // third hand playthrough: with a free cursor a click on a thing walks there and uses it, but the tutorial's Use step only heard the E key
    else { const fp = pickFloor(px, py); if (!fp || (floorOnly && fp.hit)) { if (!floorOnly) view.clickPing(W.pos.x, W.pos.z, true); return; } at = fp; r = Wd.setGoal(S, { x: fp.x, z: fp.z, run });
      if (!r.ok && fp.hit) {                                              // the spot in front of the wall is furniture: take the nearest free floor around it
        const free = (x, z) => Wd.free(W, x, z, false, 0.1); let found = null;
        for (let rad = 0.3; rad <= 3.2 && !found; rad += 0.3) for (let k = 0; k < 16 && !found; k++) { const x = fp.x + Math.cos(k * 0.3927) * rad, z = fp.z + Math.sin(k * 0.3927) * rad; if (free(x, z) && Wd.roomAt(x, z, W.room) === W.room) found = { x, z }; }
        if (found) { at = found; r = Wd.setGoal(S, { x: found.x, z: found.z, run }); }
      }
      if (fp.hit) {                                                       // a click on a wall: go to the floor in front of it, and say what is there
        let nb = null, nd = 1.7; for (const t of Wd.TARGETS[W.room] || []) { const d = Math.hypot(t.x - fp.hit.x, t.z - fp.hit.z); if (d < nd && t.label && t.kind !== 'item') { nd = d; nb = t; } }
        say(nb ? (nb.label || 'Something') + '.' : fp.hit.y > 2.2 ? 'Pipes and ceiling plates.' : 'A bare bulkhead.', 'sys');
      } }
    if (r.ok) { const g = W.goal; view.clickPing(g.x, g.z, false); if (r.msg) say(r.msg, 'sys'); SFX.key(); }
    else { const p = pick || at; if (p) view.clickPing(p.x, p.z, true); if (r.msg) say(r.msg, 'sys'); }
  }
  /* the left click while the mouse is captured: use what the crosshair points at; walk to it if it is out of reach; walk to the floor under the crosshair otherwise */
  function clickCentre(run) {
    const a = aimC; if (a && !a.far) return doUse();
    if (a) return walkTo(cv.clientWidth / 2, cv.clientHeight / 2, run);
    walkTo(cv.clientWidth / 2, cv.clientHeight / 2, run, true);
  }
  /* pointers on the picture: a drag turns the head (mouse with a free cursor, finger), a tap or click goes */
  const ptr = new Map();
  cv.addEventListener('pointerdown', (ev) => {
    if (!S || !view) return; const rc = cv.getBoundingClientRect(), px = ev.clientX - rc.left, py = ev.clientY - rc.top; audio(); if (ev.pointerType !== 'mouse') Tut.input('touch');
    if (mode === 'B') { const hit = C.pickAt(px, py); if (hit) { if (hit.kind === 'card') { ctx.card = hit.id; ctx.tab = 'table'; ctx.motion = null; ctx.stance = null; ctx.view = 'table'; render(); } else if (hit.kind === 'head') { ctx.focus = ctx.focus === hit.id ? null : hit.id; render(); } else if (hit.kind === 'room') { ctx.selRoom = hit.id; ctx.tab = 'shipview'; render(); } } else if (ctx.view === 'ship') { C.drag = { x: ev.clientX, y: ev.clientY, yaw: C.cam.yaw, pitch: C.cam.pitch }; cv.setPointerCapture(ev.pointerId); } return; }
    if (mode === 'A' && S.world.hide && !paused && !view.cine) { Wd.unhide(S); drain(); return; }          // v0.41: tap anywhere comes out of the locker
    if (ev.pointerType === 'mouse' && ev.button > 0) return; if (paused || view.cine || S.over) return;
    if (ev.pointerType === 'mouse' && look.locked) { clickCentre(!!ev.shiftKey); return; }
    if (ev.pointerType === 'mouse' && !look.denied && lockOK()) { requestLock(); return; }        // a click captures the mouse (the first time, and again after Esc or any loss); only a real refusal falls through to the drag and edge look
    ptr.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, px, py, t: performance.now(), moved: 0, id: ev.pointerId, type: ev.pointerType });
    try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* none */ }
  });
  cv.addEventListener('pointermove', (ev) => {
    if (S && view && mode === 'A') {
      const rc0 = cv.getBoundingClientRect(), px = ev.clientX - rc0.left, py = ev.clientY - rc0.top;
      if (ev.pointerType === 'mouse' && !look.locked) { look.inCv = true; look.btn = ev.buttons > 0; look.px = px; look.py = py; const nd = toNdc(px, py); look.ax = nd[0]; look.ay = nd[1]; look.pmoved = 0.001; Tut.input('mouse'); }
      const q = ptr.get(ev.pointerId);
      if (q) { const dx = ev.clientX - q.x, dy = ev.clientY - q.y; q.moved += Math.abs(dx) + Math.abs(dy); q.x = ev.clientX; q.y = ev.clientY;
        if (q.moved > (q.type === 'mouse' ? 6 : 10) && !paused && !view.cine && !S.world.hide) { look.dragged = true; const k = (q.type === 'mouse' ? 0.0026 : 0.0052) * (view.fp.sens || 1); turnBy(dx * k, dy * k * (q.type === 'mouse' && look.invY ? -1 : 1)); Tut.input(q.type === 'mouse' ? 'look' : 'touch'); } else if (q.moved > 10) { /* looking while hidden is limited to a cone by the scene */ turnBy(dx * 0.003, dy * 0.003); } }
      if (ev.pointerType !== 'mouse') Tut.input('touch'); return;
    }
    if (!S || !view || mode !== 'B') return; const rc = cv.getBoundingClientRect(), px = ev.clientX - rc.left, py = ev.clientY - rc.top;
    if (C.drag) { C.cam.yaw = C.drag.yaw - (ev.clientX - C.drag.x) * 0.006; C.cam.pitch = Math.max(0.35, Math.min(1.45, C.drag.pitch + (ev.clientY - C.drag.y) * 0.005)); return; }
    const hit = ctx.view === 'table' ? C.pickAt(px, py) : null; const h = hit && hit.kind === 'card' ? hit.id : null; cv.style.cursor = hit ? 'pointer' : ''; if (h !== ctx.hover) { ctx.hover = h; C.hover = h; }
  });
  const endPtr = (ev) => {
    const q = ptr.get(ev.pointerId); ptr.delete(ev.pointerId); if (C) C.drag = null; if (!q || !S || !view || mode !== 'A' || paused || view.cine || S.over) return;
    if (q.moved <= (q.type === 'mouse' ? 6 : 10) && performance.now() - q.t < 600) {       // a tap or a click
      const now = performance.now(), dbl = now - lastTap.t < 380 && Math.hypot(q.px - lastTap.x, q.py - lastTap.y) < 36; lastTap = { t: now, x: q.px, y: q.py };
      if (q.type !== 'mouse') tapTag(q.px, q.py);
      walkTo(q.px, q.py, !!ev.shiftKey || dbl);
    }
  };
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', (ev) => { ptr.delete(ev.pointerId); });
  cv.addEventListener('pointerleave', (ev) => { look.pmoved = 0; look.inCv = false; }); cv.addEventListener('pointerenter', () => { look.inCv = true; });
  cv.addEventListener('contextmenu', (ev) => { ev.preventDefault(); });
  cv.addEventListener('wheel', (ev) => { if (mode === 'B' && ctx.view === 'ship') { C.cam.dist = Math.max(30, Math.min(110, C.cam.dist + ev.deltaY * 0.04)); ev.preventDefault(); } }, { passive: false });
  /* touch has no hover, so a tap names what it hit for a moment (the same label the crosshair gets), then the walk starts */
  let tapTagT = 0;
  function tapTag(px, py) {
    const a = window.PassageFPS.aim(view, S, ...toNdc(px, py)); const el = $('aimlabel'); if (!a || !el) return;
    el.innerHTML = '<b>' + UI.esc(a.label) + '</b>' + (a.far ? '<small>Too far</small>' : ''); el.hidden = false; el.classList.toggle('far', !!a.far); aimTag = 'tap';
    clearTimeout(tapTagT); tapTagT = setTimeout(() => { aimTag = null; }, 1500);
  }

  /* ---------- touch: a stick under the left thumb, Use and Lamp under the right; the rest of the picture turns the head ---------- */
  { const st = $('stick'), kn = $('stick-knob'), touch = document.documentElement.classList.contains('touch') || (window.Mobile && Mobile.touch);
    if (touch) { st.hidden = false; $('b-use').hidden = false; $('b-lamp2').hidden = false; document.documentElement.classList.add('ptouch'); }
    let id = null, cx = 0, cy = 0;
    const setKeys = (dx, dy) => { stk.on = !!(dx || dy); stk.x = dx; stk.y = dy; };
    const move = (ev) => { if (ev.pointerId !== id) return; const R0 = st.clientWidth / 2; let dx = (ev.clientX - cx) / R0, dy = (ev.clientY - cy) / R0, l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } kn.style.transform = 'translate(' + dx * R0 * 0.6 + 'px,' + dy * R0 * 0.6 + 'px)'; setKeys(dx, dy); ev.preventDefault(); };
    const end = (ev) => { if (ev.pointerId !== id) return; id = null; kn.style.transform = ''; setKeys(0, 0); };
    st.addEventListener('pointerdown', (ev) => { id = ev.pointerId; const r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; st.setPointerCapture(ev.pointerId); audio(); if (S && S.world && S.world.goal) Wd.cancelGoal(S, 'stick'); move(ev); });
    st.addEventListener('pointermove', move); st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    $('b-use').onclick = () => { if (S && !paused && mode === 'A' && !(view && view.cine)) doUse(); };
    $('b-lamp2').onclick = () => { if (S && !paused) { Wd.toggleLamp(S); drain(); } };
    // two fingers on the ship cutaway pinch to zoom
    const pts = new Map(); let d0 = 0, z0 = 0;
    cv.addEventListener('pointerdown', (ev) => { pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pts.size === 2 && C) { const a = [...pts.values()]; d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); z0 = C.cam.dist; if (C.drag) C.drag = null; } });
    cv.addEventListener('pointermove', (ev) => { if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pts.size === 2 && C && mode === 'B' && ctx.view === 'ship' && d0) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); C.cam.dist = Math.max(30, Math.min(110, z0 * d0 / Math.max(10, d))); } });
    const up = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) d0 = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); }
  $('lockhint').addEventListener('pointerdown', (ev) => { ev.stopPropagation(); }); $('lockhint').addEventListener('click', (ev) => { ev.stopPropagation(); audio(); look.free = false; look.denied = false; requestLock(); });

  /* ---------- keyboard ---------- */
  addEventListener('keydown', (ev) => {
    if (!S || $('game').hidden || ev.ctrlKey || ev.metaKey || ev.altKey) return; audio();
    const tag = ev.target.tagName; if (tag === 'SELECT' || tag === 'INPUT') return; if (Shell.isSheetOpen()) return; if (!(view && view.cine) && mode === 'A') grace = false;
    const k = ev.key.toLowerCase();
    if (!$('endsheet').hidden) return;
    if (!$('dossier').hidden) { const n = parseInt(k, 10); if (n >= 1 && n <= 9) { const b = $('dos-body').querySelectorAll('.opts button')[n - 1]; if (b && !b.disabled) { ev.preventDefault(); b.click(); } } return; }
    if (view && view.cine) { if (k === 'escape' || k === ' ' || k === 'enter') { ev.preventDefault(); $('cine-skip').click(); } return; }
    if (mode === 'A' && S.world && S.world.goal && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'escape'].includes(k)) Wd.cancelGoal(S, 'keys');      // even a tap shorter than a frame stops the walk
    if (k === 'escape') { if (cur) closePanel(); else if (mode === 'A' && S.world.hide) { Wd.unhide(S); drain(); } return; }
    if (mode === 'A') {
      if (cur) { const n = parseInt(k, 10); if (cur.kind === 'talk' && n >= 1 && n <= 3) { const b = $('panel-body').querySelectorAll('.opts button')[n - 1]; if (b) b.click(); ev.preventDefault(); } if ((k === 'n' || k === 'q' || k === 'tab') && cur.kind === 'notebook') { closePanel(); ev.preventDefault(); } if (k === 'e' && (cur.kind === 'sheet')) closePanel(); return; }
      if (view && view.cine) { if (k === 'escape' || k === ' ' || k === 'enter') $('cine-skip').click(); return; }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; Tut.input('key'); ev.preventDefault(); return; }
      if (k === 'shift') { keys.shift = true; return; }
      if (k === 'e' || k === 'enter') { ev.preventDefault(); doUse(); return; }
      if (k === 'f' || k === 'l') { Wd.toggleLamp(S); drain(); return ev.preventDefault(); }
      if (k === ' ') { Wd.rod(S); drain(); return ev.preventDefault(); }
      if (k === 'n' || k === 'q' || k === 'tab') { openNotebook(); Tut.input('board'); return ev.preventDefault(); }
      if (k === 'h') { hintOn = !hintOn; stillT = 0; say(hintOn ? 'The next place is marked on the floor.' : 'Marker off.', 'sys'); return ev.preventDefault(); }
      if (k === 'm') { setMode('B'); return ev.preventDefault(); }
      const n = parseInt(k, 10); if (n >= 1 && n <= 8) { const s = S.world.inv[n - 1]; if (s && (s.id === 'medkit' || s.id === 'cells')) { Wd.useItem(S, s.id); drain(); } else if (s && s.id === 'lamp') { Wd.toggleLamp(S); drain(); } else if (s && s.id === 'rod') { Wd.rod(S); drain(); } }
    } else {
      if (k === 'm') { setMode('A'); return ev.preventDefault(); }
      if (k === 'n') { step('q'); return ev.preventDefault(); } if (k === 'y') { step('y'); return ev.preventDefault(); } if (k === 'e') { step('run'); return ev.preventDefault(); }
      const n = parseInt(k, 10); if (n >= 1 && n <= UI.TABS.length) { ctx.tab = UI.TABS[n - 1][0]; if (ctx.tab === 'shipview') ctx.view = 'ship'; else if (ctx.tab === 'table') ctx.view = 'table'; render(); ev.preventDefault(); }
    }
  });
  addEventListener('keyup', (ev) => { const k = ev.key.toLowerCase(); keys[k] = false; if (k === 'shift') keys.shift = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  /* E, the Use button, or a click on what the crosshair points at. What is aimed at (within reach) is used; with nothing aimed (the touch Use button, a thing beside you) the rules' own nearest thing in front is used. */
  function doUse() {
    const W = S.world; if (W.hide) { Wd.unhide(S); drain(); return; }
    const p = W.pres; if (p && p.state === 'stunned' && p.room === W.room && Math.hypot(p.x - W.pos.x, p.z - W.pos.z) < 2.2 && !p.searched) { Wd.searchBody(S); drain(); return; }
    const a = view.aimed && !paused ? (look.locked || isTouchUI() ? aimC : view.aimed) : null;
    Wd.cancelGoal(S, 'use');
    if (a) {
      if (a.far) { say('Too far. Walk closer to ' + a.label.charAt(0).toLowerCase() + a.label.slice(1) + '.', 'sys'); SFX.deny(); return; }
      const t = a.t;
      if (t.kind === 'drop') { if (Wd.takeDrop(S, t.drop.id)) SFX.pick(); else say('Your hands are full.', 'sys'); drain(); return; }
      if (t.kind === 'door' && t.open) return;
      W.near = t; Tut.input('use'); Wd.interact(S); drain(); save(); return;
    }
    if (!W.near) { if (!isTouchUI()) say('Nothing there to use.', 'sys'); return; }
    Tut.input('use'); Wd.interact(S); drain(); save();
  }

  /* ---------- the start screen ---------- */
  function refreshTitle() { const m = Manifest.load(); $('m-chain').hidden = !m; $('chaininfo').hidden = !m; if (m) $('chaininfo').textContent = 'Ark Manifest: ' + Manifest.summary(m); $('m-continue').hidden = !loadSave(); }
  function pkgButtons() { const pn = $('pkgnote'); if (pn) pn.innerHTML = '<b>' + UI.esc(D.PACKAGES[pkg].name) + '</b> ' + UI.esc(D.PACKAGES[pkg].blurb); $('pkgs').innerHTML = Object.keys(D.PACKAGES).map((k) => '<button data-pkg="' + k + '" class="' + (k === pkg ? 'on' : '') + '">' + UI.esc(D.PACKAGES[k].name) + '<small>' + UI.esc(D.PACKAGES[k].blurb) + '</small></button>').join(''); }
  $('pkgs').addEventListener('click', (ev) => { const b = ev.target.closest('[data-pkg]'); if (b) { pkg = b.dataset.pkg; pkgButtons(); } });
  const seedVal = () => Math.max(1, Math.min(999999, parseInt($('seed').value, 10) || 7));
  const tutBtn = () => { $('m-tut').textContent = 'Tutorial: ' + (Tut.shouldStart() ? 'on' : 'off'); };
  $('m-tut').onclick = () => { Tut.setEnabled(!Tut.shouldStart()); tutBtn(); }; tutBtn();
  /* round 14 (coordinator, review13 #14): Quick start starts at once with the defaults (the first package, the seed in the box, the tutorial as set in the Tutorial button, on by default); More options opens the form */
  $('m-new').onclick = () => { audio(); newGame({ seed: seedVal(), pkg, kind: D.PACKAGES[pkg].manifest }); };
  $('m-more').onclick = () => { $('m-more').setAttribute('aria-expanded', String($('newbox').hidden)); $('newbox').hidden = !$('newbox').hidden; document.querySelector('#title .titlebox').classList.toggle('picking', !$('newbox').hidden); if (!$('newbox').hidden) setTimeout(() => $('m-go').scrollIntoView({ block: 'end', behavior: 'smooth' }), 30); };
  $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 999998); };
  $('m-go').onclick = () => { audio(); newGame({ seed: seedVal(), pkg, kind: D.PACKAGES[pkg].manifest }); };
  $('m-chain').onclick = () => { audio(); newGame({ seed: seedVal() + Math.floor(Date.now() / 1000) % 1000, pkg: 'waking', manifest: Manifest.load() }); };
  $('m-continue').onclick = () => { const o = loadSave(); if (!o) return; audio(); if (o.ctx) { ctx.approach = o.ctx.approach || 'safe'; ctx.tab = o.ctx.tab || 'table'; ctx.card = o.ctx.card || 'law:ration'; } begin(o.S, o.mode || 'A', true).then(() => { if (o.ctx && o.ctx.concl) ctx.concl = o.ctx.concl; }); };
  function how() {
    Shell.sheet('How to play', `
<p>You wake in a cryo bay with the lids up and nobody about. Something is wrong aboard the Ark, and the council is yours to chair. The game has two halves that feed each other.</p>
<p>A short guided tutorial runs on a new game: it asks you to look, walk, run, use something, go through a door, light the lamp, pick something up, talk, read a clue, hide, open the corkboard and call the council, and moves on only when you do each. <b>Skip step</b> and <b>Skip all</b> are on its box; the Menu (in the game) or the start screen can switch it off or play it again.</p>
<h3>Walk the ship (first person)</h3>
<p>You see the ship through your own eyes: there is no camera cut anywhere, the whole ship is one space. <b>Click the picture once</b> to capture the mouse (<kbd>Esc</kbd> gives it back); move the mouse to look. <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk the way you look (<kbd>Shift</kbd> runs); the arrow keys walk up and down and turn left and right. The dot in the middle of the picture is where you look: when it rests on something you can use, its name appears under it (<b>Too far</b> means walk closer). <kbd>E</kbd> or a click uses it; a click on something far away walks you to it first, a click on the floor walks you there on your own (any key stops you). Without the mouse captured, drag to look and click to go. On a touch screen the left stick walks, a drag anywhere else looks, a tap walks to what you touch, the big button uses what the dot points at. <kbd>F</kbd> or <kbd>L</kbd> is the lamp (a real torch that shines where you look; a cell lasts four minutes), <kbd>Space</kbd> fires the stun rod, <kbd>Q</kbd> or <kbd>N</kbd> or <kbd>Tab</kbd> opens the corkboard, <kbd>1</kbd> to <kbd>8</kbd> use an inventory slot. In a locker you look out through the louvres; <kbd>E</kbd> or the big button brings you out. The Menu has head bob, field of view, mouse speed and Invert mouse Y.</p>
<p>The ship has locked doors, a fuse board that takes one fuse too few, an air-lock that must be cycled in order, a code you assemble from two scraps of paper, and parts that must be tested before they are swapped. Dark and silence raise your <b>dread</b>; at 55 you hear things that are not there, at 68 you see them. Something else is aboard, and what it does depends on the truth of this voyage: you learn that by what it leaves behind. <b>It can win.</b> If a hunting figure lays hands on you three times close together, or sees your lit lamp in a dark room while you are afraid (dread 78 or more) for seven seconds, it keeps you and the passage ends. You are warned: a heartbeat and a line of text, a <b>GRIP</b> row (hits so far) and a <b>SEEN</b> bar under your health. Light, the stun rod (<kbd>Space</kbd>), a locker, or the lamp put out will save you; a faint (health zero) only costs you a night in the medbay.</p>
<h3>Sit at the table</h3>
<p>Press <kbd>E</kbd> at the chair in the council chamber. Seven department heads sit round the table. Click a card to table a motion, read how the heads lean, and call the vote. The Ship view is a cutaway: crews are little figures in the rooms they work, and the lines are the ship's flows. Lock a room down or send a repair crew; what you order shows in the corridors when you walk them again. Then let a quarter, a year, or a run pass.</p>
<h3>The corkboard</h3>
<p>Every clue you find goes on the board. Pin it to the cause you think it supports. In the council, the accusation counts only pinned clues; a clue pinned to the wrong cause counts against it. A wrong accusation costs order and trust and jails an innocent.</p>
<h3>The end</h3>
<p>The last seven years are the burn. Every ending has a cost. When it is over your ship and its people are written to the Ark Manifest and carried to Landfall.</p>
<p><kbd>M</kbd> sits you at the table or stands you up. <kbd>N</kbd> a quarter, <kbd>Y</kbd> a year, <kbd>E</kbd> run to the next matter (in the council). The game saves as you go.</p>`);
  }
  $('m-how').onclick = how;
  $('m-credits').onclick = () => Shell.sheet('Credits', `<div class="credits"><div class="studio"><img src="../../assets/mark.png" alt=""><div><b style="font:800 20px/1 var(--sign);letter-spacing:.12em">PROXIMA II: PASSAGE</b><br><span>Version ${window.VERSION} &middot; &copy; 2026 ElVec1o's Game Studios</span></div></div>
<p>Created by ElVec1o.<br>Code, pictures and game writing: Made with Claude.</p>
<p>The ship, the crew and the signals are fiction. The voyage length and the nearest star come from the Ark Manifest and from what is known of Proxima Centauri. The 3D is built in the page with Three.js (MIT licence). The characters are the Rocketbox Avatar Library (Microsoft, MIT licence) and the surfaces are CC0 photographs from Poly Haven; see assets/LICENSES.md.</p>
<h3>Lettering</h3><p>Source Serif Pro, Source Sans Pro, Source Code Pro (Adobe) and Teko (Indian Type Foundry), SIL Open Font License 1.1.</p></div>`);
  function titleArt() {
    const cv = $('titleart'); cv.removeAttribute('width'); cv.removeAttribute('height');
    Gfx.ready().then(() => {
      const lib = Gfx.lib, T = lib.T, st = Gfx.stage(cv, { bloom: 0.3, radius: 0.5, thresh: 1.05, exposure: 1.1, fov: 30 });
      st.renderer.shadowMap.enabled = true; st.camera.near = 0.1; st.camera.far = 6000;
      st.scene.add(Gfx.stars(5000, 3000, 14, false));
      const ark = ArkModel.build(lib); st.scene.add(ark.group);
      const key = new T.DirectionalLight(0xff8a55, 5); key.position.set(-22, 14, 22); key.castShadow = true; key.shadow.mapSize.setScalar(2048);
      const sc = key.shadow.camera; sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.far = 120; key.shadow.bias = -0.0004; st.scene.add(key);
      st.scene.add(new T.AmbientLight(0x3a4468, 2.5)); const fill = new T.DirectionalLight(0x6f98ff, 1.2); fill.position.set(20, -6, 25); st.scene.add(fill);
      const rim = new T.DirectionalLight(0xa9c2ff, 2.4); rim.position.set(24, 9, -16); st.scene.add(rim);      // round 14 (review13 #8, TUNING): a cool rim from behind the ring so the hull reads against the stars
      const star = Gfx.glow(0xff7a40, 60, 1.0); star.position.set(-400, 150, -260); star.scale.setScalar(200); st.scene.add(star);
      st.onFrame((dt, t) => { ark.update(t); ark.group.rotation.set(0.15, 2.1 + Math.sin(t * 0.05) * 0.25, 0.06); const asp = st.camera.aspect || 1.78; ark.group.position.set(3.2 + Math.min(2.2, Math.max(0, (asp - 1.3) * 3.6)), -0.3, 0); st.camera.position.set(0, 1.6, 20); st.camera.lookAt(1.2, 0, 0); });      // round 14 (TUNING): on a wide screen the ship moves right (up to 2.2 units, about 150 px at 1280 x 720) so the nose cone is not behind the menu card
      window.__titleStage = st; st.start(); st.size();
    }).catch((e) => console.warn('title scene', e));
  }
  function rng(s) { let x = s >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }

  /* ---------- go ---------- */
  performance.mark('title-usable'); pkgButtons(); titleArt(); $('seed').value = 1 + Math.floor(Math.random() * 99999); $('title').hidden = false; refreshTitle();
  if (!document.getElementById('loadhint')) { const h = document.createElement('div'); h.id = 'loadhint'; h.className = 'hint'; $('chaininfo').parentNode.insertBefore(h, $('m-new')); }
  $('loading').hidden = true;
  /* the menu is usable at once; the ship is built behind it once the title has painted and the browser has a moment to spare */
  (window.requestIdleCallback || ((f) => setTimeout(f, 400)))(() => setTimeout(() => prebuild(), 500), { timeout: 2500 });

  /* ---------- a handle for testing ---------- */
  window.Passage = {
    get S() { return S; }, get mode() { return mode; }, get view() { return view; }, get C() { return C; }, R, D, Wd, L, ctx, keys,
    start(o) { newGame(Object.assign({ seed: 7, pkg: 'waking', kind: 'standard' }, o || {})); return S; },
    ready() { return building; }, setMode, step, render, save, say, playCine, sitDown, enterCouncil, leaveCouncil,
    teleport(room, x, z, yaw, pitch) { const W = S.world; W.room = room; W.pos.x = x; W.pos.z = z; W.sp = 0; W.vh = W.face; if (yaw != null) { W.face = yaw; look.yawT = yaw; if (view && view.fp) view.fp.yaw = yaw; } if (pitch != null) { look.pitchT = pitch; if (view && view.fp) view.fp.pitch = pitch; } W.goal = null; },
    look, aimC: () => aimC, doUse, walkTo, requestLock, releaseLock,
    skipCine() { $('cine-skip').click(); }, get grace() { return grace; }, openPanel, closePanel, drain, onEvent
  };
})();
