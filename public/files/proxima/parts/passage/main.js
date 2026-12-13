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
  const sub = { list: [], t: 0 };

  /* ---------- storage that may be blocked ---------- */
  const mem = {};
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } } };
  function save() { try { if (S) store.set(SAVE_KEY, JSON.stringify({ S, mode, ctx: { tab: ctx.tab, approach: ctx.approach, concl: ctx.concl, card: ctx.card } })); } catch (e) { /* storage full or blocked */ } }
  function loadSave() { const j = store.get(SAVE_KEY); if (!j) return null; try { const o = JSON.parse(j); return o && o.S && o.S.v === 1 && o.S.crew && o.S.world ? o : null; } catch (e) { return null; } }

  /* ---------- audio (v0.81: sfx.js, synthesised, behind the Sound switch and volume in the Menu; nothing plays before a first click or key) ---------- */
  const PS = window.PassageSound || { unlock() { return Promise.resolve(false); }, play() {}, step() {}, duck() {}, mood() {}, ambient() {}, toggle() { return false; }, setVolume() {}, muted: true, volume: 0 };
  let ambOn = false;
  function audio() { PS.unlock().then((ok) => { if (ok) { ambOn = true; PS.ambient(true); } }); }
  const SFX = { door: (open) => PS.play(open === false ? 'door_close' : 'door_open'), pick: () => PS.play('pick'), deny: () => PS.play('deny'), hit: () => PS.play('hit'), rod: () => PS.play('rod'), lamp: (on) => PS.play(on === false ? 'lamp_off' : 'lamp'), sting: () => PS.play('sting'), step: (o) => PS.step(o), key: () => PS.play('key'), click: () => PS.play('click'), ok: () => PS.play('ok'), hide: (on) => PS.play(on ? 'hide' : 'unhide'), bang: () => PS.play('bang'), phantom: () => PS.play('phantom'), chirp: () => PS.play('chirp') };

  /* ---------- the scene: built once, behind the title ---------- */
  function prebuild() {
    if (building) return building;
    const S0 = S || R.create({ seed: 1 }); Wd.init(S0);
    const prog = (f, t) => { $('load-bar').style.width = Math.round(f * 100) + '%'; $('load-msg').textContent = t || ''; const h = $('loadhint'); if (h) h.textContent = f < 1 ? 'Loading the ship ' + Math.round(f * 100) + '%' : ''; };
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

  /* ---------- keys and the walk (v0.3) ----------
     Two control schemes, chosen in the Menu (saved): 'cam' (the default) moves you relative to what the fixed camera shows: up is up the screen, and the
     direction you are holding stays what it was when you pressed it, even through a camera cut, until you let go or change keys; 'tank' is up/down walk and back
     up, left/right turn the body. The stick (touch) is analog and works like 'cam'. Click or tap sends the body to a spot or an object (point and go). */
  const keys = {}; let ctl = store.get('proxima-passage-controls') === 'tank' ? 'tank' : 'cam';
  const latch = { on: false, fx: 0, fz: 1, cam: -1, room: null, sig: '' }, stk = { on: false, x: 0, y: 0 };
  const Tut = window.PassageTutorial || { begin() {}, event() {}, input() {}, tick() {}, target() { return null; }, arm() {}, skipAll() {}, active: false, shouldStart() { return false; }, setEnabled() {} };
  let moodT = 0, lastLand = 0;
  /* a footstep is played when a foot of the figure really lands (gait.js counts them), so the sound is in step with the legs on screen at any frame rate */
  function footfalls(W) {
    const P = view && view.player, G = P && P.gait; if (!G) return; const n = G.landed || 0; if (n === lastLand) return; const fresh = n > lastLand; lastLand = n;
    if (fresh && mode === 'A' && !view.cine && !W.hide && !paused) PS.step({ run: G.run > 0.5, x: W.pos.x, z: W.pos.z, lv: G.spd > 0.5 ? 1 : 0.5 });
  }

  const held = (a, b2) => (keys[a] || keys[b2]) ? 1 : 0;
  function moveInput() {
    const f = held('w', 'arrowup') - held('s', 'arrowdown'), r = held('d', 'arrowright') - held('a', 'arrowleft');
    let sf = 0, sr = 0, sm = 0; if (stk.on) { const m0 = Math.hypot(stk.x, stk.y); if (m0 > 0.18) { sm = Math.min(1, (m0 - 0.18) / 0.82); sf = -stk.y / m0; sr = stk.x / m0; } }
    if (!f && !r && !sm) { latch.on = false; return null; }
    const run = !!keys.shift || sm > 0.85;
    if (ctl === 'tank') { const tf = f + sf * sm, tr = r + sr * sm; return { tank: { fwd: clamp1(tf), turn: -clamp1(tr) }, run }; }
    // relative to the camera, latched on the first press and kept through cuts until the keys change
    const b = view.camBasis(), sig = (f > 0 ? 'F' : f < 0 ? 'B' : '') + (r > 0 ? 'R' : r < 0 ? 'L' : '') + (sm ? 'S' : '');
    if (!latch.on) { latch.on = true; latch.fx = b.fx; latch.fz = b.fz; latch.cam = b.cam; latch.room = b.room; latch.sig = sig; }
    else if (sig !== latch.sig) { if (b.cam !== latch.cam || b.room !== latch.room) { latch.fx = b.fx; latch.fz = b.fz; latch.cam = b.cam; latch.room = b.room; } latch.sig = sig; }
    let ff = f, rr = r, mag = 1; if (sm && !f && !r) { ff = sf; rr = sr; mag = sm < 0.8 ? sm / 0.8 : 1; }
    const l = Math.hypot(ff, rr) || 1; ff /= l; rr /= l;
    return { x: latch.fx * ff - latch.fz * rr, z: latch.fz * ff + latch.fx * rr, mag, run };
  }
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  function tick(dt, t) {
    if (!S || !view || !S.world || $('game').hidden) return; view.S = S;
    const W = S.world;
    if (mode === 'A' && !paused && !view.cine && !S.over) {
      const mv = moveInput(); Wd.step(S, dt, mv || { x: 0, z: 0, run: false });
      footfalls(W);
      for (const e of Wd.drain(S)) onEvent(e);
    } else { if (mode === 'A') { W.sp = 0; W.speedNow = 0; W.running = false; W.turn = 0; W.roll = 0; W.pitch = 0; W.moving = false; if (W.goal) Wd.cancelGoal(S, 'paused'); } for (const e of Wd.drain(S)) onEvent(e); }     // a panel, a cut or the council: the body stands still at once (it used to freeze mid-stride)
    if (mode === 'A') Tut.tick(dt, { S, mode, cine: !!view.cine, paused, panel: cur && cur.kind, room: W.room, lamp: W.lamp });
    if (Tut.active && stk.on && mode === 'A') Tut.input('stick');
    moodT -= dt; if (moodT <= 0) { moodT = 0.6; PS.mood({ dread: W.dread, lit: Wd.roomLit(S, W.room) }); }
    view.setGoalMark(mode === 'A' && W.goal && !view.cine ? { x: W.goal.x, z: W.goal.z, room: Wd.roomAt(W.goal.x, W.goal.z, W.room), path: W.goal.path, run: W.goal.run } : null);
    markObjective(dt); if (mode === 'A' && !paused && !view.cine) playT += dt;
    // HUD at 8 Hz
    hudT -= dt; if (hudT <= 0) { hudT = 0.12; drawHud(); }
    sub.t += dt; if (sub.list.length && sub.t > 4.5) { sub.list.shift(); sub.t = 2.5; drawSubs(); }
    autoSaveT += dt; if (autoSaveT > 8) { autoSaveT = 0; save(); }
  }
  let hudT = 0, autoSaveT = 0, lastHud = {};
  function setHtml(id, html) { if (lastHud[id] !== html) { lastHud[id] = html; $(id).innerHTML = html; } }
  function drawHud() {
    if (mode !== 'A') return; const W = S.world;
    setHtml('vitals', HUD.vitals(S)); setHtml('inv', HUD.inventory(S, ctx)); setHtml('prompt', paused || view.cine ? '' : HUD.prompt(S));
    $('b-lamp').classList.toggle('on', !!W.lamp); $('b-lamp').disabled = !W.inv.some((s) => s.id === 'lamp'); $('b-rod').disabled = !W.inv.some((s) => s.id === 'rod'); $('b-rod').textContent = 'Rod ' + (W.inv.some((s) => s.id === 'rod') ? W.rodC : '');
    $('hideveil').hidden = !W.hide; $('b-use').textContent = W.hide ? 'Leave' : 'Use';
    const g = goalLine(); setHtml('goalline', g ? '<span>' + g + '</span>' : '');
  }
  /* the goal line: the next thing to do (world.objective, guidance only), and a marker on the floor that comes up on H or after a long wait with nothing done */
  let playT = 0, obj = null, objT = 0, objSteps = -1, objKey = '', stillT = 0, hintOn = false;
  function goalLine() {
    const W = S.world; if (view && view.cine) return ''; if (S.pending.length) return 'A matter waits on the council desk. Sit at the chair to read it.';
    objT -= 0.12; if (objT <= 0 || objSteps !== W.steps) { objT = 0.5; objSteps = W.steps; obj = Wd.objective(S); const k = obj ? obj.iid + '|' + obj.room : ''; if (k !== objKey) { objKey = k; stillT = 0; } }
    if (!obj) return '';
    if (!W.lamp && !Wd.roomLit(S, W.room) && Wd.has(W, 'lamp')) return '<b>Dark</b> The lights are out. ' + (document.documentElement.classList.contains('ptouch') ? 'Tap Lamp' : 'Press F') + ' to light your lamp.';
    if (playT > 60 && !hintOn && stillT < 20 && (window.innerWidth < 900 || window.innerHeight < 540)) return '';      // v0.5: on a small screen the line gets out of the way after the first minute (H brings it back, and it returns by itself if you stand still)
    const first = !W.excursions && W.steps < 3 ? (document.documentElement.classList.contains('ptouch') ? ' Drag the stick to walk, tap Use at things, or tap the floor.' : ' WASD to walk, E to use, F for the lamp, H to mark it.') : '';
    return '<b>Next</b> ' + UI.esc(obj.text) + '.' + first;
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
  function say(text, kind) { sub.list.push({ text, kind: kind || 'say' }); if (sub.list.length > 3) sub.list.shift(); sub.t = 0; drawSubs(); }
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
      case 'down': say('Everything goes dark. You wake in the medbay.', 'sys'); break;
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

  /* ---------- panels ---------- */
  let cur = null;
  function openPanel(p, st) { if (!p) return; if (S && S.world) { const W0 = S.world; W0.sp = 0; W0.speedNow = 0; W0.turn = 0; if (W0.goal) Wd.cancelGoal(S, 'panel'); } cur = st || { kind: 'sheet' }; cur.build = cur.build || null; $('panel-title').textContent = p.title; $('panel-body').innerHTML = p.body; $('panel').hidden = false; paused = true; const f = $('panel-body').querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true }); }
  function closePanel() { $('panel').hidden = true; paused = false; cur = null; $('stage3d').focus({ preventScroll: true }); }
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

  /* ---------- cutscenes: a few scripted shots of the same set ---------- */
  const propOf = (room, t) => L.ROOMS[room].props.find((p) => p.t === t);
  /* A shot is a camera move (p,t to p2,t2 over dur) plus, optionally, actors: { who, at:[x,z], to:[x,z] (walks), face deg, pose, pose2, k0, k1 }.
     'player' is the walker; any other name is a crew role standing in the room, or 'saboteur' / 'keeper' / 'listener' for the Presence figures.
     Poses blend from pose to pose2 as the shot runs (k0 to k1), so a body can sit up, stand, flinch: a held pose moving under a moving camera. */
  function cineShots(name) {
    const W = S && S.world;
    if (name === 'wake') return [
      { p: [-8.2, 0.7, -1.9], t: [-8.2, 3.2, -1.3], p2: [-8.2, 0.95, -1.8], t2: [-7.4, 2.5, 0.0], dur: 4.2, line: 'Cold, and then a ceiling. A lamp that flickers when it should not.', hide: true, sway: 0.03 },
      { p: [-5.9, 1.5, 2.9], t: [-8.0, 0.9, -1.4], p2: [-6.9, 1.35, 1.2], t2: [-8.1, 0.95, -1.5], dur: 5.0, line: 'The lid of your pod is up. The cycle ended early, and nobody came to wake you.', acts: [{ who: 'player', at: [-8.2, -1.45], face: 20, pose: 'slump', pose2: 'stand', k0: 0, k1: 1 }] },
      { p: [-3.2, 1.55, 3.8], t: [-5.6, 1.1, 0.4], p2: [-3.9, 1.5, 3.3], t2: [-5.4, 1.1, 0.8], dur: 4.2, line: 'The controller still knows something. Find out what.', acts: [{ who: 'player', at: [-8.2, -1.45], to: [W ? W.pos.x : -6.2, W ? W.pos.z : -0.4], face0: 20, sync: true }] }
    ];
    if (name === 'morgue') { const d = propOf('medbay', 'drawers') || { x: 28, z: 4.5 }; return [
      { p: [d.x + 2.4, 1.6, d.z + 3.4], t: [d.x, 1.0, d.z], p2: [d.x + 1.3, 1.5, d.z + 2.6], t2: [d.x + 0.4, 0.95, d.z], dur: 3.4, line: 'Drawer 14 sticks, then gives. The tag has been written over twice.', acts: [{ who: 'player', at: [d.x + 0.2, d.z + 1.15], face: 180, pose: 'hold', pose2: 'raise', k0: 0, k1: 0.6 }] },
      { p: [d.x + 0.4, 1.4, d.z + 1.5], t: [d.x + 0.5, 0.9, d.z], p2: [d.x + 0.5, 1.25, d.z + 1.05], t2: [d.x + 0.5, 0.85, d.z], dur: 2.4, line: '', acts: [{ who: 'player', at: [d.x - 0.8, d.z + 1.4], face: 200, pose: 'raise', pose2: 'brace', k0: 0.6, k1: 1 }] }]; }
    if (name === 'sealed') return [
      { p: [42, 2.0, 34.0], t: [42, 1.4, 40], p2: [42, 1.8, 35.8], t2: [42, 1.2, 42], dur: 4.6, line: 'Beyond the outer door the lights are red. Someone has been living here.', acts: [{ who: 'saboteur', at: [43.4, 41.6], to: [44.6, 44.4], face: 20, speed: 0.5, from: 2.6 }] }];
    if (name === 'sit') return [{ p: [37.2, 1.5, 5.8], t: [39.2, 1.1, 1.75], p2: [37.6, 2.3, 1.75], t2: [43.6, 0.95, 1.75], dur: 2.6, line: '', acts: [{ who: 'player', at: [L.SEAT.x, L.SEAT.z], face: 90, pose: 'stand', pose2: 'sit', k0: 0, k1: 1 }] }];
    return [];
  }
  function playCine(name, done) {
    const shots = cineShots(name); if (!shots.length || !view) { done && done(); return; }
    view.cine = { name }; $('cine').hidden = false; document.body.classList.add('cining'); let i = 0, t0 = view.st.time; paused = true;
    const PP = window.PassagePeople, used = [];
    const stage = (sh) => {                                   // find or call up each actor of this shot
      for (const a of sh.acts || []) {
        let f = a.who === 'player' ? view.player : view.npcs.find((n) => n.role === a.who) || view.pres[a.who];
        if (f) { if (!f.cine) { f.cine = true; f.pose0 = f.group.position.clone(); used.push(f); } a.f = f; }
      }
    };
    const next = () => { if (i >= shots.length) return end(); const sh = shots[i]; $('cine-line').textContent = sh.line || ''; t0 = view.st.time; view.player.group.visible = !sh.hide; view.cutFade = 1; stage(sh); };
    const end = () => { for (const f of used) { f.cine = false; } view.pres.saboteur && (view.pres.saboteur.group.visible = false); view.cine = null; view.hold(null); $('cine').hidden = true; document.body.classList.remove('cining'); paused = !$('panel').hidden; if (name === 'wake' && S && S.world && used.includes(view.player)) S.world.face = view.player.group.rotation.y; view.player.group.visible = true; view.cutFade = 1; done && done(); };
    let lastT = view.st.time;
    view.hold((dt, t, cam) => {
      const sh = shots[i]; if (!sh) return false; if (!(sh.acts || []).some((a) => a.who === 'player')) view.player.group.visible = !sh.hide; const el = view.st.time - t0, k = Math.min(1, el / sh.dur), e = k * k * (3 - 2 * k), sw = sh.sway || 0.008;
      cam.position.set(sh.p[0] + (sh.p2[0] - sh.p[0]) * e + Math.sin(t * 0.9) * sw, sh.p[1] + (sh.p2[1] - sh.p[1]) * e + Math.sin(t * 1.3) * sw * 0.7, sh.p[2] + (sh.p2[2] - sh.p[2]) * e);
      cam.lookAt(sh.t[0] + (sh.t2[0] - sh.t[0]) * e, sh.t[1] + (sh.t2[1] - sh.t[1]) * e, sh.t[2] + (sh.t2[2] - sh.t[2]) * e); cam.fov = 50; cam.updateProjectionMatrix();
      const d2 = Math.max(0.001, view.st.time - lastT); lastT = view.st.time;
      for (const a of sh.acts || []) {
        const f = a.f; if (!f) continue; const wlk = !!a.to, u = wlk ? Math.min(1, el / Math.max(0.1, sh.dur - (a.from || 0))) : 0, shown = !a.from || el >= a.from;
        f.group.visible = shown; if (!shown) continue; const ux = wlk ? (a.to[0] - a.at[0]) * u : 0, uz = wlk ? (a.to[1] - a.at[1]) * u : 0;
        f.group.position.set(a.at[0] + ux, 0, a.at[1] + uz);
        if (wlk) { const hd = Math.atan2(a.to[0] - a.at[0], a.to[1] - a.at[1]); if (a.h == null) a.h = (a.face0 != null ? a.face0 : hd * 180 / Math.PI) * Math.PI / 180; let dd = hd - a.h; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); a.h += dd * Math.min(1, d2 * 5); f.group.rotation.y = a.h; } else f.group.rotation.y = (a.face || 0) * Math.PI / 180;
        const kk = (a.k0 || 0) + ((a.k1 == null ? 0 : a.k1) - (a.k0 || 0)) * e; PP.tick(f, d2, wlk && u < 1 ? (a.sync ? Math.hypot(a.to[0] - a.at[0], a.to[1] - a.at[1]) / Math.max(0.1, sh.dur - (a.from || 0)) : (a.speed || 1)) : 0, wlk && u < 1 ? {} : { pose: a.pose || 'stand', to: a.pose2, k: kk });
        if (wlk && u >= 1 && a.face != null) f.group.rotation.y = a.face * Math.PI / 180;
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
    const go = () => playCine('sit', () => { Wd.endExcursion(S); enterCouncil(); });
    if (C) go(); else { say('The chamber fills.', 'sys'); ensureCouncil().then(go); }
    void W;
  }
  function enterCouncil() {
    mode = 'B'; ctx.tab = 'table'; ctx.view = 'table'; ctx.motion = null; ctx.stance = null; document.body.classList.add('modeB'); $('game').classList.remove('modeA'); $('game').classList.add('modeB'); $('hudA').hidden = true; $('hudB').hidden = false; $('controls').hidden = false;
    C.show(true); C.setView('table'); paused = false; render(); save();
  }
  function leaveCouncil() {
    mode = 'A'; $('game').classList.remove('modeB'); $('game').classList.add('modeA'); $('hudA').hidden = false; $('hudB').hidden = true; $('controls').hidden = true; C.show(false); view.setMode('A'); view.cutFade = 1; const W = S.world; W.pos.x = L.SEAT.x - 0.4; W.pos.z = L.SEAT.z; W.face = -Math.PI / 2 * 0 + Math.PI / 2; W.room = 'council'; W.cam = undefined; render(); save();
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
      const over = !!S.over, pend = S.pending.length > 0; for (const id of ['b-q', 'b-y', 'b-run']) $(id).disabled = over || pend; $('runhint').textContent = pend ? 'Next: read the matter on your desk and decide it (the first card in the list).' : over ? 'The passage is over.' : 'Next: let a quarter pass, or walk the ship (Leave the chair) to look into what the council is hearing.';
      $('v-table').classList.toggle('on', ctx.view === 'table'); $('v-ship').classList.toggle('on', ctx.view === 'ship');
      C.sync({ tabled: ctx.card, stance: ctx.motion ? ctx.stance : null, selRoom: ctx.selRoom, flows: ctx.flows, view: ctx.view, focus: ctx.focus || null, hover: ctx.hover });
    } else side.innerHTML = '';
    renderDossier(); renderEnd();
  }
  function renderDossier() {
    const d = S && !S.over && mode === 'B' ? UI.dossier(S) : null, el = $('dossier'); el.hidden = !d; if (!d) { el.dataset.shown = ''; return; }
    $('dos-title').textContent = d.title; $('dos-kind').textContent = d.kind; $('dos-body').innerHTML = d.body; const first = $('dos-body').querySelector('button:not(:disabled)'); if (first && !el.dataset.shown) first.focus(); el.dataset.shown = '1';
  }
  function renderEnd() {
    const el = $('endsheet'), has = S && S.over; if (!has) { el.hidden = true; return; } if (!el.hidden) return;
    const e = UI.ending(S); $('end-title').textContent = e.title; $('end-kind').textContent = e.kind; $('end-body').innerHTML = e.body;
    $('end-foot').innerHTML = '<button id="e-log">Read the log</button><button id="e-menu">Menu</button><a class="go" id="e-go" href="../landfall/index.html" data-tip="Your ship, its people and what you learned are written to the Ark Manifest. Landfall reads them.">Continue to Landfall</a>';
    $('e-log').onclick = () => { el.hidden = true; ctx.tab = 'log'; if (mode !== 'B') { mode = 'B'; enterCouncil(); } render(); };
    $('e-menu').onclick = () => { el.hidden = true; toTitle(); }; el.hidden = false; $('e-go').focus();
  }
  function afterEnd() { if (S && S.over && S.manifestOut) { Manifest.save(S.manifestOut); save(); } }

  /* ---------- time ---------- */
  function step(kind) {
    if (!S || S.over || S.pending.length || mode !== 'B') return;
    const hull0 = S.dials.hull, y0 = S.year; let n = 0; const max = kind === 'q' ? 1 : kind === 'y' ? 4 : 400, act0 = S.act;
    while (n < max && !S.over && !S.pending.length) { Wd.quarterEffects(S); R.advance(S); n++; if (kind === 'y' && S.q === 0) break; if (kind === 'run' && S.act !== act0) break; }
    if (S.dials.hull < hull0 - 0.5 && view) view.hurt = 0.6;
    const W = S.world; W.dread = Math.max(8, W.dread - 25); W.hp = Math.min(100, W.hp + 25); W.alarm = 0; if (W.lampT < 120) W.lampT = Wd.T.CELL_SEC * 0.6;
    ctx.motion = null; ctx.stance = null; render(); save(); if (S.over) afterEnd();
    $('stagemsg').innerHTML = 'Year ' + S.year + ' of ' + S.trip + '<small>' + (S.pending.length ? 'A matter is waiting on your desk.' : kind === 'run' ? (S.year - y0) + ' years passed.' : 'The quarter passes.') + '</small>'; setTimeout(() => { $('stagemsg').innerHTML = ''; }, 3500);
  }
  function afterAction() { render(); save(); }
  function ensureApp() { const T0 = D.TRUTHS[ctx.concl.hyp]; return T0.resolutions.some((r) => r.id === ctx.concl.app) ? ctx.concl.app : T0.resolutions[0].id; }

  /* ---------- starting, resuming, ending ---------- */
  async function begin(state, m, resume) {
    S = state; if (window.__titleStage) window.__titleStage.stop(); $('title').hidden = true; $('game').hidden = false; $('endsheet').hidden = true; $('dossier').hidden = true; $('dossier').dataset.shown = '';
    $('loading').hidden = !!view; if (!view) await prebuild(); if (!view) return;
    if (!view.allDone) {                                   // v0.41: every room and figure is made before play (nothing is built while you walk); on a slow machine this is the short load
      $('loading').hidden = false; const iv = setInterval(() => { $('load-bar').style.width = Math.round((view.allFrac || 0) * 100) + '%'; $('load-msg').textContent = 'Loading the ship'; }, 120);
      try { await view.buildAll(); } catch (e) { console.warn('build', e); } clearInterval(iv); $('loading').hidden = true;
    }
    if (window.PassageKit && window.PassageKit.failed.length) setTimeout(() => say(window.PassageKit.failed.length + ' surface picture(s) did not load; the ship is drawn without them. Reload the page to try again.', 'sys'), 2500);
    view.active = true; view.S = S; if (!S.world) Wd.init(S); view.needPres(S.world.pres && S.world.pres.kind); if (m === 'B') await ensureCouncil(); view.lastRoom = null; view.cutFade = 1; view.cine = null; view.hold(null); closePanel();
    ctx.concl = { hyp: D.TRUTH_IDS[0], app: D.TRUTHS[D.TRUTH_IDS[0]].resolutions[0].id, sus: 'none' }; sub.list = []; drawSubs(); lastHud = {}; latch.on = false; if (S.world) S.world.goal = null;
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
      case 'air': { const r = Wd.airlockOp(S, id); if (!r.ok && r.msg) say(r.msg, 'sys'); refreshPanel(); drain(); break; }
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
        ctx.say = lead + (r.msg || 'They say nothing.') + tail + (!r.clue && !r.fail && n > 1 ? ' (You have talked ' + n + ' times; try another approach, or another person.)' : '');
        Tut.event({ type: 'ask' }); PS.play('click'); if (r.clue) { say('A clue goes on the corkboard.', 'sys'); SFX.pick(); } refreshPanel(); drain(); save(); break; }
      case 'pin': { R.pinClue(S, id, t.dataset.t || null); S.myst.manual = true; refreshPanel(); save(); break; }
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
  function conclude() { const c = ctx.concl, res = R.conclude(S, c.hyp, c.sus, c.app); $('stagemsg').innerHTML = (res.ok ? 'Case closed' : res.wrong ? 'Wrong cause' : 'Not enough proof') + '<small>' + UI.esc(res.msg || '') + '</small>'; setTimeout(() => { $('stagemsg').innerHTML = ''; }, 4500); afterAction(); }
  document.addEventListener('change', (ev) => {
    const t = ev.target; if (!S || !t.dataset || !t.dataset.sel) return;
    if (t.dataset.sel === 'hyp') { ctx.concl.hyp = t.value; ctx.concl.app = D.TRUTHS[t.value].resolutions[0].id; return render(); }
    if (t.dataset.sel === 'app') { ctx.concl.app = t.value; return render(); }
    if (t.dataset.sel === 'sus') { ctx.concl.sus = t.value === 'none' ? 'none' : +t.value; return; }
    if (t.dataset.sel === 'lead') { if (t.value) R.appoint(S, t.dataset.id, +t.value); else S.lead[t.dataset.id] = null; return afterAction(); }
  });
  $('b-q').onclick = () => step('q'); $('b-y').onclick = () => step('y'); $('b-run').onclick = () => step('run');
  $('b-note').onclick = openNotebook; $('b-lamp').onclick = () => { if (S && !paused) Wd.toggleLamp(S); }; $('b-rod').onclick = () => { if (S && !paused) Wd.rod(S); }; $('b-leave').onclick = () => { if (S) { Wd.unhide(S); drain(); } };
  $('v-table').onclick = () => { ctx.view = 'table'; if (ctx.tab === 'shipview') ctx.tab = 'table'; render(); }; $('v-ship').onclick = () => { ctx.view = 'ship'; ctx.tab = 'shipview'; render(); }; $('v-chair').onclick = () => setMode('A');
  const menu = () => Shell.sheet('Menu', '<p>Your game is saved as you go.</p><p style="color:#10121c">Walking: <b>' + (ctl === 'tank' ? 'tank (up and down walk, left and right turn)' : 'camera relative (up is up the screen)') + '</b></p><p style="color:#10121c">Sound: <b>' + (PS.muted ? 'off' : 'on') + '</b> <input type="range" id="m-vol" min="0" max="100" value="' + Math.round(PS.volume * 100) + '" aria-label="Volume" style="vertical-align:middle;width:9em"></p><div class="opts"><button data-menu="snd">Sound ' + (PS.muted ? 'on' : 'off') + '</button><button data-menu="ctl">Switch to ' + (ctl === 'tank' ? 'camera relative' : 'tank controls') + '</button><button data-menu="tut">' + (Tut.active ? 'Skip all tutorial steps' : 'Replay tutorial') + '</button><button data-menu="title">Back to the start screen</button><button data-menu="how">How to play</button></div>');
  $('b-menu').onclick = menu;
  document.addEventListener('input', (ev) => { if (ev.target && ev.target.id === 'm-vol') { PS.setVolume(ev.target.value / 100); audio(); } });
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.id === 'm-vol') PS.play('click'); });
  document.addEventListener('click', (ev) => { const m = ev.target.closest && ev.target.closest('[data-menu]'); if (!m) return; if (m.dataset.menu === 'tut') { Shell.closeSheet(); if (Tut.active) { Tut.skipAll(); say('Tutorial skipped. The Menu can replay it.', 'sys'); } else { Tut.arm(); say('The tutorial starts again.', 'sys'); } return; } if (m.dataset.menu === 'snd') { PS.toggle(); audio(); PS.play('click'); menu(); return; } Shell.closeSheet(); if (m.dataset.menu === 'title') toTitle(); else if (m.dataset.menu === 'ctl') { ctl = ctl === 'tank' ? 'cam' : 'tank'; latch.on = false; store.set('proxima-passage-controls', ctl); say('Walking: ' + (ctl === 'tank' ? 'tank controls.' : 'relative to the camera.'), 'sys'); } else how(); });

  /* ---------- the canvas: click to move, click the table ---------- */
  const cv = $('stage3d'); let lastTap = { t: 0, x: 0, y: 0 };
  /* what is under the pointer: an object of this room (a prop, a pickup, a person, a door), found by the screen box of its footprint; the smallest box wins, so a card on a table beats the table */
  const TALLP = { locker: 2.0, lockers: 2.0, rack: 2.0, shelf: 1.8, stack: 2.2, pillar: 2.4, cage: 2.4, reactor: 3.0, pod: 1.3, bunk: 1.6, tank: 2.6, safe: 1.0, suitlocker: 2.0, coupling: 1.0, pump: 1.0, table: 0.9, desk: 0.9, console: 1.5, console2: 1.5, bed: 0.9, drawers: 1.0, radio: 1.6, scope: 1.5, rackplant: 2.8, planter: 1.2, dock: 1.6, shield: 2.2, crate: 1.0, crates: 1.4, counter: 1.0, stove: 1.0, bench: 0.9, bench_w: 1.0, lathe: 1.3, cart: 1.0, chair: 1.0, ctable: 1.0, cchair: 1.1, couch: 1.0, vdoor: 2.3, term: 1.8, panel: 1.8, board: 2.0, lever: 1.4, screen: 1.8 };
  function boxHit(x0, x1, z0, z1, y0, y1, px, py, pad, minSz) {
    let lx = 1e9, hx = -1e9, ly = 1e9, hy = -1e9, any = false;
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [y0, y1]) { const p = Scene.project(view, x, y, z); if (p.behind) return null; lx = Math.min(lx, p.x); hx = Math.max(hx, p.x); ly = Math.min(ly, p.y); hy = Math.max(hy, p.y); any = true; }
    if (!any) return null; const cx = (lx + hx) / 2, cy = (ly + hy) / 2; if (hx - lx < minSz) { lx = cx - minSz / 2; hx = cx + minSz / 2; } if (hy - ly < minSz) { ly = cy - minSz / 2; hy = cy + minSz / 2; }
    lx -= pad; hx += pad; ly -= pad; hy += pad; return px >= lx && px <= hx && py >= ly && py <= hy ? Math.hypot(px - cx, py - cy) + 0.001 * Math.sqrt((hx - lx) * (hy - ly)) : null;      // the score is the distance from the click to the box centre: the nearest of overlapping objects wins
  }
  function pickTarget(px, py) {
    const W = S.world, room = W.room; let best = null, ba = 1e12;
    const phone = !!document.documentElement.classList.contains('ptouch'), pad = phone ? 14 : 6, minItem = phone ? 56 : 40;
    for (const t of Wd.TARGETS[room] || []) {
      if (t.kind === 'item' && W.taken[t.spawn.id]) continue; if (t.kind === 'npc' && !Wd.npcPresent(S, t.npc.role)) continue; if (t.iid === 'lever:cryo' && W.puz.lever) continue;
      let a = null;
      if (t.kind === 'item') { const iy = t.spawn && t.spawn.y != null ? t.spawn.y : 0.15; a = boxHit(t.x - 0.2, t.x + 0.2, t.z - 0.2, t.z + 0.2, Math.max(0, iy - 0.15), iy + 0.25, px, py, pad, minItem); }      // v0.5b: at the item's own height (a fuse on a crate sits at 0.95 m; the box used to stay at the floor and the visible item could not be clicked)
      else if (t.kind === 'npc') a = boxHit(t.x - 0.35, t.x + 0.35, t.z - 0.35, t.z + 0.35, 0, 1.85, px, py, pad, 20);
      else { const r = t.rect, wall = !r, hh = TALLP[t.prop && t.prop.t] || 1.5; a = boxHit(r ? r.x0 : t.x - 0.35, r ? r.x1 : t.x + 0.35, r ? r.z0 : t.z - 0.35, r ? r.z1 : t.z + 0.35, wall ? 0.5 : 0, wall ? 2.0 : hh, px, py, pad, 36); }
      if (a != null && a < ba) { ba = a; best = t; }
    }
    for (const d of Wd.DOORS_OF[room] || []) {
      const hw = d.w / 2, v = d.axis === 'v'; const a = boxHit(v ? d.x - 0.2 : d.x - hw, v ? d.x + 0.2 : d.x + hw, v ? d.z - hw : d.z - 0.2, v ? d.z + hw : d.z + 0.2, 0, 2.0, px, py, pad, 36);
      if (a != null && best && best.kind !== 'door' && a >= ba * 0.7) continue;                                     // v0.41: a lever or panel under the click beats the door box behind it (no door bonus)
      if (a != null && a < ba) { ba = a; const open = W.doors[d.id] === 'open'; best = { kind: 'door', door: d, iid: 'door:' + d.id, label: open ? 'Go through the door' : Wd.doorLabel(S, d), x: d.x, z: d.z, room, reach: 1.4, close: false }; }      // v0.41: an open door is walked through; Close is its own action (C, the Close button, or a right click)
    }
    return best;
  }
  /* the floor spot under the pointer. A click on a wall means the foot of that wall; a click through an open doorway means the floor beyond it. */
  const _rc = { r: null };
  function pickFloor(px, py) {
    const W = S.world, R = L.ROOMS[W.room], T = Gfx.T, fp = Scene.floorPoint(view, px, py), inR = (q) => q && q.x >= R.x0 + 0.1 && q.x <= R.x1 - 0.1 && q.z >= R.z0 + 0.1 && q.z <= R.z1 - 0.1;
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
  function walkTo(px, py, run) {
    Tut.input('click');
    const W = S.world, pick = pickTarget(px, py); let r, at = null;
    if (pick) { r = Wd.setGoal(S, { target: pick, run }); }
    else { const fp = pickFloor(px, py); if (!fp) { view.clickPing(W.pos.x, W.pos.z, true); return; } at = fp; r = Wd.setGoal(S, { x: fp.x, z: fp.z, run });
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
  let hoverT = 0, hoverTag = null;
  /* v0.8: the name tag follows the mouse only while it moves; after a click, a walk or a camera cut it must not stay behind (it said "Open the door" in the next corridor) */
  setInterval(() => { if (hoverTag && !hoverTag.hidden && performance.now() - hoverT > 900) hoverTag.hidden = true; }, 250);
  function hover(px, py, ev) {
    if (document.documentElement.classList.contains('ptouch')) return; const now = performance.now(); if (now - hoverT < 45) return; hoverT = now;
    if (!hoverTag) { hoverTag = document.createElement('div'); hoverTag.id = 'hovertag'; $('hudA').appendChild(hoverTag); }
    const t = paused || view.cine || S.over ? null : pickTarget(px, py);
    cv.style.cursor = t ? 'pointer' : 'crosshair'; if (!t) { hoverTag.hidden = true; return; }
    hoverTag.hidden = false; hoverTag.textContent = t.label || (t.kind === 'door' ? 'Door' : 'Use'); hoverTag.style.left = Math.min(px + 16, cv.clientWidth - 150) + 'px'; hoverTag.style.top = Math.max(8, py - 30) + 'px';
  }
  /* v0.5: touch has no hover, so a tap names what it hit for a moment (the same tag the mouse gets), then the walk starts */
  let tapTagT = 0;
  function tapTag(px, py) {
    const t = pickTarget(px, py); if (!hoverTag) { hoverTag = document.createElement('div'); hoverTag.id = 'hovertag'; $('hudA').appendChild(hoverTag); }
    if (!t) { hoverTag.hidden = true; return; } hoverTag.hidden = false; hoverTag.textContent = t.label || (t.kind === 'door' ? 'Door' : 'Use'); hoverTag.style.left = Math.max(6, Math.min(px - 40, cv.clientWidth - 160)) + 'px'; hoverTag.style.top = Math.max(8, py - 44) + 'px';
    clearTimeout(tapTagT); tapTagT = setTimeout(() => { if (hoverTag) hoverTag.hidden = true; }, 1500);
  }
  cv.addEventListener('pointerdown', (ev) => {
    if (!S || !view) return; const rc = cv.getBoundingClientRect(), px = ev.clientX - rc.left, py = ev.clientY - rc.top; audio(); if (ev.pointerType !== 'mouse') Tut.input('touch');
    if (mode === 'A' && ev.pointerType !== 'mouse' && !paused && !view.cine && !S.over && !S.world.hide) tapTag(px, py);
    if (mode === 'B') { const hit = C.pickAt(px, py); if (hit) { if (hit.kind === 'card') { ctx.card = hit.id; ctx.tab = hit.id.startsWith('law:') ? 'table' : 'table'; ctx.motion = null; ctx.stance = null; ctx.view = 'table'; render(); } else if (hit.kind === 'head') { ctx.focus = ctx.focus === hit.id ? null : hit.id; render(); } else if (hit.kind === 'room') { ctx.selRoom = hit.id; ctx.tab = 'shipview'; render(); } } else if (ctx.view === 'ship') { C.drag = { x: ev.clientX, y: ev.clientY, yaw: C.cam.yaw, pitch: C.cam.pitch }; cv.setPointerCapture(ev.pointerId); } return; }
    if (mode === 'A' && S.world.hide && !paused && !view.cine) { Wd.unhide(S); drain(); return; }          // v0.41: tap anywhere comes out of the locker
    if (ev.button > 0 || ev.isPrimary === false) return; if (paused || view.cine || S.over) return;
    const now = performance.now(), dbl = now - lastTap.t < 380 && Math.hypot(px - lastTap.x, py - lastTap.y) < 36; lastTap = { t: now, x: px, y: py };
    walkTo(px, py, !!ev.shiftKey || dbl);
  });
  cv.addEventListener('contextmenu', (ev) => {                       // a right click on an open door closes it (the only mouse way to; walking and E never do)
    if (!S || !view || mode !== 'A' || paused || view.cine || S.over) return; ev.preventDefault(); const rc = cv.getBoundingClientRect(), t = pickTarget(ev.clientX - rc.left, ev.clientY - rc.top);
    /* v0.6: right-click on a door used to close it; doors are automatic now, so there is nothing to close */
  });
  cv.addEventListener('pointerleave', () => { if (hoverTag) hoverTag.hidden = true; });
  cv.addEventListener('pointermove', (ev) => {
    if (S && view && mode === 'A') { const rc0 = cv.getBoundingClientRect(); if (ev.pointerType === 'mouse') { hover(ev.clientX - rc0.left, ev.clientY - rc0.top, ev); Tut.input('mouse'); } else Tut.input('touch'); return; }
    if (!S || !view || mode !== 'B') return; const rc = cv.getBoundingClientRect(), px = ev.clientX - rc.left, py = ev.clientY - rc.top;
    if (C.drag) { C.cam.yaw = C.drag.yaw - (ev.clientX - C.drag.x) * 0.006; C.cam.pitch = Math.max(0.35, Math.min(1.45, C.drag.pitch + (ev.clientY - C.drag.y) * 0.005)); return; }
    const hit = ctx.view === 'table' ? C.pickAt(px, py) : null; const h = hit && hit.kind === 'card' ? hit.id : null; cv.style.cursor = hit ? 'pointer' : ''; if (h !== ctx.hover) { ctx.hover = h; C.hover = h; }
  });
  cv.addEventListener('pointerup', () => { if (C) C.drag = null; });
  cv.addEventListener('wheel', (ev) => { if (mode === 'B' && ctx.view === 'ship') { C.cam.dist = Math.max(30, Math.min(110, C.cam.dist + ev.deltaY * 0.04)); ev.preventDefault(); } }, { passive: false });

  /* ---------- touch: a stick under the left thumb, Use and Lamp under the right. Tapping the floor still walks. ---------- */
  { const st = $('stick'), kn = $('stick-knob'), touch = document.documentElement.classList.contains('touch') || (window.Mobile && Mobile.touch);
    if (touch) { st.hidden = false; $('b-use').hidden = false; $('b-lamp2').hidden = false; document.documentElement.classList.add('ptouch'); }
    let id = null, cx = 0, cy = 0;
    const setKeys = (dx, dy) => { stk.on = !!(dx || dy); stk.x = dx; stk.y = dy; };
    const move = (ev) => { if (ev.pointerId !== id) return; const R0 = st.clientWidth / 2; let dx = (ev.clientX - cx) / R0, dy = (ev.clientY - cy) / R0, l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } kn.style.transform = 'translate(' + dx * R0 * 0.6 + 'px,' + dy * R0 * 0.6 + 'px)'; setKeys(dx, dy); ev.preventDefault(); };
    const end = (ev) => { if (ev.pointerId !== id) return; id = null; kn.style.transform = ''; setKeys(0, 0); };
    st.addEventListener('pointerdown', (ev) => { id = ev.pointerId; const r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; st.setPointerCapture(ev.pointerId); audio(); move(ev); });
    st.addEventListener('pointermove', move); st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    $('b-use').onclick = () => { if (S && !paused && mode === 'A' && !(view && view.cine)) doUse(); };
    $('b-lamp2').onclick = () => { if (S && !paused) { Wd.toggleLamp(S); drain(); } };
    // two fingers on the ship cutaway pinch to zoom
    const pts = new Map(); let d0 = 0, z0 = 0;
    cv.addEventListener('pointerdown', (ev) => { pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pts.size === 2 && C) { const a = [...pts.values()]; d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); z0 = C.cam.dist; if (C.drag) C.drag = null; } });
    cv.addEventListener('pointermove', (ev) => { if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pts.size === 2 && C && mode === 'B' && ctx.view === 'ship' && d0) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); C.cam.dist = Math.max(30, Math.min(110, z0 * d0 / Math.max(10, d))); } });
    const up = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) d0 = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); }

  /* ---------- keyboard ---------- */
  addEventListener('keydown', (ev) => {
    if (!S || $('game').hidden || ev.ctrlKey || ev.metaKey || ev.altKey) return; audio();
    const tag = ev.target.tagName; if (tag === 'SELECT' || tag === 'INPUT') return; if (Shell.isSheetOpen()) return;
    const k = ev.key.toLowerCase();
    if (!$('endsheet').hidden) return;
    if (!$('dossier').hidden) { const n = parseInt(k, 10); if (n >= 1 && n <= 9) { const b = $('dos-body').querySelectorAll('.opts button')[n - 1]; if (b && !b.disabled) { ev.preventDefault(); b.click(); } } return; }
    if (view && view.cine) { if (k === 'escape' || k === ' ' || k === 'enter') { ev.preventDefault(); $('cine-skip').click(); } return; }
    if (mode === 'A' && S.world && S.world.goal && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'escape'].includes(k)) Wd.cancelGoal(S, 'keys');      // even a tap shorter than a frame stops the walk
    if (k === 'escape') { if (cur) closePanel(); return; }
    if (mode === 'A') {
      if (cur) { const n = parseInt(k, 10); if (cur.kind === 'talk' && n >= 1 && n <= 3) { const b = $('panel-body').querySelectorAll('.opts button')[n - 1]; if (b) b.click(); ev.preventDefault(); } if (k === 'n' && cur.kind === 'notebook') closePanel(); if (k === 'e' && (cur.kind === 'sheet')) closePanel(); return; }
      if (view && view.cine) { if (k === 'escape' || k === ' ' || k === 'enter') $('cine-skip').click(); return; }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; Tut.input('key'); ev.preventDefault(); return; }
      if (k === 'shift') { keys.shift = true; return; }
      if (k === 'e' || k === 'enter') { ev.preventDefault(); doUse(); return; }
      if (k === 'f') { Wd.toggleLamp(S); drain(); return ev.preventDefault(); }
      if (k === ' ') { Wd.rod(S); drain(); return ev.preventDefault(); }
      if (k === 'n') { openNotebook(); return ev.preventDefault(); }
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
  function doUse() {
    const W = S.world; if (W.hide) { Wd.unhide(S); drain(); return; }
    const p = W.pres; if (p && p.state === 'stunned' && p.room === W.room && Math.hypot(p.x - W.pos.x, p.z - W.pos.z) < 1.6 && !p.searched) { Wd.searchBody(S); drain(); return; }
    Wd.cancelGoal(S, 'use'); Wd.interact(S); drain(); save();
  }

  /* ---------- the start screen ---------- */
  function refreshTitle() { const m = Manifest.load(); $('m-chain').hidden = !m; $('chaininfo').hidden = !m; if (m) $('chaininfo').textContent = 'Ark Manifest: ' + Manifest.summary(m); $('m-continue').hidden = !loadSave(); }
  function pkgButtons() { $('pkgs').innerHTML = Object.keys(D.PACKAGES).map((k) => '<button data-pkg="' + k + '" class="' + (k === pkg ? 'on' : '') + '">' + UI.esc(D.PACKAGES[k].name) + '<small>' + UI.esc(D.PACKAGES[k].blurb) + '</small></button>').join(''); }
  $('pkgs').addEventListener('click', (ev) => { const b = ev.target.closest('[data-pkg]'); if (b) { pkg = b.dataset.pkg; pkgButtons(); } });
  const seedVal = () => Math.max(1, Math.min(999999, parseInt($('seed').value, 10) || 7));
  const tutBtn = () => { $('m-tut').textContent = 'Tutorial: ' + (Tut.shouldStart() ? 'on' : 'off'); };
  $('m-tut').onclick = () => { Tut.setEnabled(!Tut.shouldStart()); tutBtn(); }; tutBtn();
  $('m-new').onclick = () => { $('newbox').hidden = !$('newbox').hidden; if (!$('newbox').hidden) setTimeout(() => $('m-go').scrollIntoView({ block: 'end', behavior: 'smooth' }), 30); };
  $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 999998); };
  $('m-go').onclick = () => { audio(); newGame({ seed: seedVal(), pkg, kind: D.PACKAGES[pkg].manifest }); };
  $('m-chain').onclick = () => { audio(); newGame({ seed: seedVal() + Math.floor(Date.now() / 1000) % 1000, pkg: 'waking', manifest: Manifest.load() }); };
  $('m-continue').onclick = () => { const o = loadSave(); if (!o) return; audio(); if (o.ctx) { ctx.approach = o.ctx.approach || 'safe'; ctx.tab = o.ctx.tab || 'table'; ctx.card = o.ctx.card || 'law:ration'; } begin(o.S, o.mode || 'A', true).then(() => { if (o.ctx && o.ctx.concl) ctx.concl = o.ctx.concl; }); };
  function how() {
    Shell.sheet('How to play', `
<p>You wake in a cryo bay with the lids up and nobody about. Something is wrong aboard the Ark, and the council is yours to chair. The game has two halves that feed each other.</p>
<p>A short guided tutorial runs on a new game: it asks you to look, walk, light the lamp, open a door, pick something up, read, talk, hide, open the corkboard and call the council, and moves on only when you do each. <b>Skip step</b> and <b>Skip all</b> are on its box; the Menu (in the game) or the start screen can switch it off or play it again.</p>
<h3>Walk the ship</h3>
<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys walk (hold <kbd>Shift</kbd> to run); or click or tap the floor, a door or an object to walk there on your own (double click to run; any key stops you; you use the object when you arrive). The camera is fixed in each room and cuts as you cross: the direction you hold stays the same through a cut. The Menu can switch to tank controls (up and down walk, left and right turn). <kbd>E</kbd> uses what the prompt names. <kbd>F</kbd> is the lamp (cells last four minutes), <kbd>Space</kbd> fires the stun rod, <kbd>N</kbd> opens the corkboard, <kbd>1</kbd> to <kbd>8</kbd> use an inventory slot.</p>
<p>The ship has locked doors, a fuse board that takes one fuse too few, an air-lock that must be cycled in order, a code you assemble from two scraps of paper, and parts that must be tested before they are swapped. Dark and silence raise your <b>dread</b>; at 55 you hear things that are not there, at 68 you see them. Something else is aboard, and what it does depends on the truth of this voyage: you learn that by what it leaves behind.</p>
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
      st.scene.add(new T.AmbientLight(0x3a4468, 1.8)); const fill = new T.DirectionalLight(0x6f98ff, 0.7); fill.position.set(20, -6, 25); st.scene.add(fill);
      const star = Gfx.glow(0xff7a40, 60, 1.0); star.position.set(-400, 150, -260); star.scale.setScalar(200); st.scene.add(star);
      st.onFrame((dt, t) => { ark.update(t); ark.group.rotation.set(0.15, 2.1 + Math.sin(t * 0.05) * 0.25, 0.06); ark.group.position.set(3.2, -0.3, 0); st.camera.position.set(0, 1.6, 20); st.camera.lookAt(1.2, 0, 0); });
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
    teleport(room, x, z, cam) { const W = S.world; W.room = room; W.pos.x = x; W.pos.z = z; W.cam = cam; W.camHold = null; },
    skipCine() { $('cine-skip').click(); }, openPanel, closePanel, drain, onEvent
  };
})();
