/* PROXIMA I: EXODUS. The page: start screen, game loop, keys, stage pointer, save, end of part. Reads state; every change goes through rules.js. */
(function () {
  'use strict';
  const D = window.ExodusData, R = window.ExodusRules, U = window.ExodusUI, $ = (id) => document.getElementById(id);
  const SAVE = 'proxima-exodus-v1';
  const app = { S: null, scene: null, km: null, speed: 0, viewPinned: false, evOpened: 0 };
  let acc = 0, lastT = 0, started = false, pkgSel = 'standard', diffSel = 'standard', saved = null;

  function persist() { try { if (app.S) localStorage.setItem(SAVE, JSON.stringify(app.S)); } catch (e) { /* storage full or blocked: play on */ } }
  function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE)); if (s && s.v === 1 && s.blocs) return s; } catch (e) { /* none */ } return null; }

  /* ---------- app object for the interface ---------- */
  app.setView = function (v) { app.scene.setView(v); U.rail && syncStage(); document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v)); $('bloclabel').hidden = true; };
  app.pause = function () { setSpeed(0); };
  app.say = function (m, k) { U.ticker(m, k); };
  app.toTitle = function (fresh) { persist(); U.resetSheets(); showTitle(); };
  app.changed = function (kind) {
    const S = app.S; if (!S) return; R.derive(S);
    app.scene.setState(S, false); U.rail();
    if (kind === 'light') { U.controls(); return; }
    U.refresh(); U.eventSheet(); checkOver();
  };
  function checkOver() { const S = app.S; if (S.over && !U.endOpen() && !app.endDone) { app.endDone = true; finish(); } }
  function finish() {
    const S = app.S, r = S.result; setSpeed(0);
    if (r && r.manifest) { const m = window.Manifest.fix(r.manifest); window.Manifest.save(m); r.saved = true; }
    persist(); setTimeout(U.endSheet, 900); U.refresh();
  }

  /* ---------- stepping ---------- */
  function advance() {
    const S = app.S; if (!S || S.over || S.pending) return false;
    const before = S.log.length; R.step(S);
    app.scene.setState(S, false); U.rail(); U.refresh(); U.eventSheet();
    const news = S.log.slice(before).filter((l) => l.k === 'bad' || l.k === 'good' || l.k === 'warn'); const l = news.length ? news[news.length - 1] : S.log[S.log.length - 1];
    if (l) U.ticker(l.m, l.k);
    if (S.turn % 4 === 0 || S.over) persist();
    checkOver(); return !S.over && !S.pending;
  }
  const PERIOD = [0, 1500, 330, 125];
  function setSpeed(n) { app.speed = n; acc = 0; document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.sp === n)); }
  function loop(t) {
    const dt = Math.min(250, t - (lastT || t)); lastT = t;
    if (app.speed > 0 && !window.Shell.isSheetOpen() && !U.endOpen() && !U.eventOpen() && !$('game').hidden) {
      acc += dt; let n = 0; while (acc >= PERIOD[app.speed] && n < 4) { acc -= PERIOD[app.speed]; n++; if (!advance()) { if (app.S.pending || app.S.over) setSpeed(0); break; } }
    }
    requestAnimationFrame(loop);
  }

  /* ---------- stage rect and pointer ---------- */
  function syncStage() { const r = $('stagehit').getBoundingClientRect(); if (r.width > 20 && !$('game').hidden) app.scene.setRect({ x: r.left, y: r.top, w: r.width, h: r.height }); }
  function wireStage() {
    const el = $('stagehit'); let drag = null;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(syncStage).observe(el); window.addEventListener('resize', syncStage);
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('.hud, .kscreen')) return; el.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.classList.add('drag'); });
    el.addEventListener('pointermove', (e) => {
      if (e.target.closest && e.target.closest('.hud, .kscreen')) return;
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > 5) { app.scene.drag(dx, dy); U.hoverLabel(-1); return; } }
      const i = app.scene.pick(e.clientX, e.clientY); app.scene.hoverSet(i); el.classList.toggle('pick', i >= 0); U.hoverLabel(i, e.clientX, e.clientY);
    });
    el.addEventListener('pointerup', (e) => { const was = drag; drag = null; el.classList.remove('drag'); if (was && was.moved <= 5 && !(e.target.closest && e.target.closest('.hud, .kscreen'))) { const i = app.scene.pick(e.clientX, e.clientY); if (i >= 0) U.selectBloc(i); } });
    el.addEventListener('pointerleave', () => { app.scene.hoverSet(-1); U.hoverLabel(-1); });
    el.addEventListener('wheel', (e) => { if (e.target.closest && e.target.closest('.kscreen')) return; e.preventDefault(); app.scene.wheel(e.deltaY); }, { passive: false });
  }

  /* ---------- keys ---------- */
  function keys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$('modal').hidden) return;
    const g = $('game').hidden; if (g) return;
    if (U.eventOpen()) { const n = +e.key; if (n >= 1 && n <= 9) { U.eventAnswer(n - 1); e.preventDefault(); } return; }
    if (U.endOpen()) { if (e.key === 'Escape') U.endClose(); return; }
    const t = e.target; if (t && (t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'range' || t.tagName === 'TEXTAREA')) return;
    const k = e.key; let used = true;
    if (k === ' ') { if (t && (t.tagName === 'BUTTON' || t.tagName === 'INPUT' || t.id === 'kmap')) return; setSpeed(app.speed ? 0 : 1); }
    else if (k === 'Enter' || k === '.') { if (t && (t.tagName === 'BUTTON' || t.id === 'kmap' || t.tagName === 'INPUT') && k === 'Enter') return; setSpeed(0); advance(); }
    else if (k === '1' || k === '2' || k === '3') setSpeed(+k);
    else if (k === 'v' || k === 'V') { const o = ['earth', 'yard', 'hangar']; app.viewPinned = true; app.setView(o[(o.indexOf(app.scene.view) + 1) % 3]); }
    else if (k === 'o' || k === 'O') { const o = ['stab', 'ind', 'kno', 'trust']; app.scene.setOverlay(o[(o.indexOf(app.scene.overlay) + 1) % 4]); U.render(); document.querySelectorAll('#overlays button').forEach((b) => b.classList.toggle('on', b.dataset.ov === app.scene.overlay)); }
    else if ('bapksclBAPKSCL'.indexOf(k) >= 0 && k.length === 1) U.setTab({ b: 'brief', a: 'alloc', p: 'build', k: 'know', s: 'ship', c: 'blocs', l: 'log' }[k.toLowerCase()]);
    else if (k === 'Escape') { if (!$('kscreen').hidden) U.setTab('brief'); else menu(); }
    else used = false;
    if (used) { e.preventDefault(); }
  }

  /* ---------- menus ---------- */
  function menu() {
    window.Shell.sheet('Menu', `<div class="btnrow" style="flex-direction:column;align-items:stretch">
      <button id="mn-save">Save now</button><button id="mn-how">How to play</button><button id="mn-cred">Credits</button><button id="mn-title">Back to the start screen</button><a class="btnlink" href="../../index.html">Back to PROXIMA</a></div>`);
    setSpeed(0);
    $('mn-save').onclick = () => { persist(); window.Shell.closeSheet(); app.say('Saved.'); };
    $('mn-how').onclick = () => { window.Shell.closeSheet(); U.howto(); };
    $('mn-cred').onclick = () => { window.Shell.closeSheet(); U.credits(window.VERSION); };
    $('mn-title').onclick = () => { window.Shell.closeSheet(); app.toTitle(); };
  }

  /* ---------- title ---------- */
  function buildTitle() {
    const P = D.PACKAGES;
    $('packs').innerHTML = ['standard', 'lastdecade', 'blueprint'].map((k) => `<button data-pk="${k}" class="${k === pkgSel ? 'on' : ''}">${P[k].name}<small>${P[k].blurb}</small></button>`).join('');
    $('diffs').innerHTML = D.DIFF_ORDER.map((k) => `<button data-df="${k}" class="${k === diffSel ? 'on' : ''}" data-tip="${D.DIFF[k].years} years of warning">${k[0].toUpperCase() + k.slice(1)} ${D.DIFF[k].years}y</button>`).join('');
    $('diffrow').classList.toggle('off', !P[pkgSel].diffs);
    saved = loadSave(); $('m-continue').hidden = !saved || !!saved.over;
    if (saved && !saved.over) $('m-continue').textContent = 'Continue, ' + R.dateStr(saved.turn);
  }
  function showTitle() {
    $('game').hidden = true; $('title').hidden = false; $('newbox').hidden = true; document.body.classList.remove('newopen'); setSpeed(0);
    app.scene.setMode('title'); app.scene.setRect(null); app.scene.setView('earth'); buildTitle(); app.endDone = false;
    const f = $('m-continue').hidden ? $('m-new') : $('m-continue'); setTimeout(() => f.focus(), 50);
  }
  function startGame(S) {
    app.S = S; app.endDone = !!S.over; app.viewPinned = false; U.resetSheets(); if (S.over) app.endDone = false;
    $('title').hidden = true; $('game').hidden = false; app.km.setState(S); app.scene.setMode('game'); app.scene.setState(S, true); app.scene.setView('earth'); app.scene.select(-1);
    U.setTab('brief'); U.rail(); U.controls(); U.refresh(); syncStage(); setTimeout(syncStage, 60); setSpeed(0); lastT = 0;
    U.ticker(); U.eventSheet(); if (S.over) checkOver();
  }
  function wireTitle() {
    $('m-new').onclick = () => { $('newbox').hidden = !$('newbox').hidden; document.body.classList.toggle('newopen', !$('newbox').hidden); };
    $('packs').onclick = (e) => { const b = e.target.closest('button[data-pk]'); if (!b) return; pkgSel = b.dataset.pk; buildTitle(); };
    $('diffs').onclick = (e) => { const b = e.target.closest('button[data-df]'); if (!b) return; diffSel = b.dataset.df; buildTitle(); };
    $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 99999); };
    $('m-go').onclick = () => { const seed = Math.max(1, Math.min(999999, +$('seed').value | 0 || 7)); startGame(R.create({ pkg: pkgSel, difficulty: diffSel, seed })); };
    $('m-continue').onclick = () => { if (saved) startGame(R.restore(saved)); };
    $('m-how').onclick = () => U.howto(); $('m-credits').onclick = () => U.credits(window.VERSION);
    $('b-menu').onclick = menu; $('b-end').onclick = () => { setSpeed(0); advance(); };
    $('b-board').onclick = () => { const r = R.boardNow(app.S); if (r && r.msg) app.say(r.msg); app.changed(false); };
    $('speeds').onclick = (e) => { const b = e.target.closest('button[data-sp]'); if (b) setSpeed(+b.dataset.sp); };
    $('k-fit').onclick = () => app.km.fit(); $('k-in').onclick = () => app.km.zoom(1.25); $('k-out').onclick = () => app.km.zoom(0.8);
    addEventListener('keydown', keys); addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); setSpeed(0); } });
  }

  /* ---------- debug handle: drive the real page from the console ---------- */
  window.Exodus = {
    get S() { return app.S; }, app, R, D,
    step(n) { for (let i = 0; i < (n || 1); i++) { if (!advance()) break; } return app.S.turn; },
    new(o) { startGame(R.create(o || {})); return app.S; },
    autoplay(kind, o) {
      o = o || {}; const S = app.S, bot = window.ExodusBots.make(kind || 'sensible'); let n = 0, cap = o.max || 400;
      const draw = o.draw !== false; while (!S.over && n < cap) { bot(S); if (S.over) break; if (S.pending) { bot(S); } if (draw) { advance(); } else { R.step(S); } n++; if (o.until && S.turn >= o.until) break; }
      app.changed(false); return { turn: S.turn, over: S.over, outcome: S.result && S.result.outcome };
    }, resume() { return advance(); }
  };

  /* ---------- boot ---------- */
  async function boot() {
    try { await Promise.race([Promise.all(['800 20px "Big Shoulders Stencil"', '700 16px "Barlow Semi Condensed"', '500 16px "Barlow Semi Condensed"', '400 16px "Barlow"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { /* fonts optional */ }
    U.init(app); wireTitle(); wireStage();
    const km = window.ExodusKMap.create($('kmap'), $('kscreen')); app.km = km;
    km.onSelect = (id) => U.selectNode(id);
    km.onToggle = (id) => { const S = app.S, a = S.active.find((x) => x.id === id); if (a) R.setResearch(S, id, false); else { const r = R.setResearch(S, id, true); if (r && r.msg && !r.ok) app.say(r.msg, 'warn'); } app.changed(false); km.setState(S); };
    app.scene = await window.ExodusScene.create($('stage3d'));
    $('loadnote').hidden = true; app.scene.start(); showTitle(); requestAnimationFrame(loop);
  }
  boot().catch((e) => { console.error(e); const n = $('loadnote'); n.hidden = false; n.textContent = 'The 3D stage could not start. Reload the page.'; });
})();
