/* PROXIMA I: EXODUS. The page: start screen, the three views (board, globe, yard), the turn loop, pointer and keys, the roster sheet, save and the end of the part.
   Every change to the game goes through rules.js (and bots.js for units set to Auto); this file draws and routes input. */
(function () {
  'use strict';
  const D = window.ExodusData, Wd = window.ExodusWorld, R = window.ExodusRules, UI = window.ExodusUI, F = window.FlatMap;
  // globe, yard, Knowledge Map and drafting table arrive when a screen asks for them (ROUND2: the title opens at once)
  let G = { ready: false, anims: [], addAnim() {}, setSelection() {}, setHover() {}, sync() {}, enable() {}, focus() {}, pick() { return -1; } }, Y = { ready: false, shuttleIn() {}, sync() {}, drag() {}, zoom() {} }, K = null, X = null;
  const LOADED = {};
  function need(file) { if (LOADED[file]) return LOADED[file]; return (LOADED[file] = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = file + '?r=' + (window.EXODUS_R || 1); sc.onload = ok; sc.onerror = () => { delete LOADED[file]; no(new Error(file)); }; document.head.appendChild(sc); })); }
  const touchy = () => !!(window.Mobile && window.Mobile.touch) || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);      // ROUND 11: a coarse primary pointer (a phone or tablet) gets the touch wording and tools even when core/mobile.js did not flag it
  const $ = (id) => document.getElementById(id), h = UI.h;
  const SAVE = 'proxima-exodus-v1', VERSION = (window.VERSION || window.PROXIMA_VERSION || '0.1');
  const app = { S: null, mode: 'flat', sel: { hex: -1, unit: -1 }, routeMode: null, earthImg: null, nightImg: null, running: false, stage: null, lib: null, sheet: null, seenLog: 0, seenLaunch: 0, over: false };
  window.exodusApp = app; UI.app = app;
  let mem = null, pkgSel = 'standard', diffSel = 'standard', lastT = 0, frames = 0, fpsT = 0;

  /* ---------- save ---------- */
  function persist() { if (!app.S || app.over) return;      // a finished game is not saved again (the debounced save from refresh() used to rewrite it after finish() had cleared it)
    const s = JSON.stringify(app.S); try { localStorage.setItem(SAVE, s); } catch (e) { mem = s; } }
  function loadSave() { let s = null; try { s = localStorage.getItem(SAVE); } catch (e) { /* blocked */ } s = s || mem; app.lostSave = false; if (!s) return null; try { const S = JSON.parse(s); if (S && S.v === 2 && S.blocs) return S; app.lostSave = true; return null; } catch (e) { app.lostSave = true; return null; } }      // P2-19: a save that cannot be read is said so on the start screen
  function clearSave() { try { localStorage.removeItem(SAVE); } catch (e) { /* none */ } mem = null; }

  /* ---------- boot: the title opens at once (DOM and fonts only); the globe, then the board photograph, arrive behind it ---------- */
  function loadImg(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(url)); i.src = url; }); }
  async function boot() {
    const note = $('loadnote');
    ExodusGuide.init(app); wireTitle(); wireGame(); wireInput(); showTitle(); window.__exodusTitle = performance.now();
    (window.Shell && Shell.fontsReady ? Shell.fontsReady : (document.fonts ? Promise.all(['700 20px "Source Serif Pro"', '700 16px "Source Sans Pro"', '400 16px "Source Sans Pro"'].map((f) => document.fonts.load(f))) : Promise.resolve())).then(() => { if (F.ready) { F.invalidate(); } }).catch(() => {});
    requestAnimationFrame(tick);
    note.textContent = 'Lighting the globe';
    try {
      const [lib, day, night] = await Promise.all([Gfx.ready(), loadImg('img/earth_2k.jpg'), loadImg('img/night_1k.jpg').catch(() => null), need('globe.js')]);
      app.lib = lib; app.earthImg = day; app.nightImg = night || day; G = window.Globe;
      const st = app.stage = Gfx.stage($('stage3d'), { exposure: 1.25, bloom: 0.45, radius: 0.5, thresh: 0.9, fov: 36, pixels: 2.2e6, samples: window.Mobile && window.Mobile.phone ? 0 : 2 });
      G.init(st, lib, app.earthImg, app.nightImg); G.attach(st.camera, $('stage3d'));
      st.onFrame((dt, t) => { if (app.mode === 'yard' && Y.ready) { Y.camera.aspect = st.w / st.h; Y.camera.updateProjectionMatrix(); Y.frame(dt, t); } else G.frame(dt, t); });
      if (app.S) G.sync(app.S, true);
      if (document.body.classList.contains('intro')) { setMode('globe'); }
      note.textContent = '';
    } catch (e) { console.warn('3D unavailable', e); note.textContent = ''; for (const v of ['globe', 'yard']) { const b = document.querySelector('[data-view="' + v + '"]'); b.disabled = true; b.setAttribute('data-tip', 'The 3D views need WebGL, which this browser does not offer.'); } }
    window.__exodusReady = true;
    // the flat board's photograph, behind the title, so that Begin does not wait for it
    (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => boardImage().catch(() => {}));
  }
  let boardP = null;
  function boardImage() { return boardP || (boardP = loadImg('img/earth_3k.jpg').then((img) => { app.boardImg = img; return img; })); }
  async function ensureBoard() { if (F.ready) return; const note = $('loadnote'); note.textContent = 'Charting the planet'; const img = await boardImage().catch(() => app.earthImg); await new Promise((r) => setTimeout(r, 30)); F.init($('flat'), img || app.earthImg); F.resize(); note.textContent = ''; }

  // the orbital yard builds the Ark model (large canvas textures): only when somebody goes there
  async function ensureYard() {
    if (Y.ready) return true; const note = $('loadnote'); note.textContent = 'Raising the yard';
    try { await need('yard.js'); await need('../../intro/ark.js'); Y = window.Yard; Y.init(app.lib, app.earthImg, app.nightImg); if (app.S) Y.sync(app.S); note.textContent = ''; return true; }
    catch (e) { console.warn('yard unavailable', e); note.textContent = ''; return false; }
  }

  /* ---------- views ---------- */
  function setMode(m) {
    if (!app.stage && m !== 'flat') m = 'flat';
    if (m === 'yard' && !Y.ready) { ensureYard().then((ok) => { if (ok && app.mode === 'yard') setMode('yard'); else if (!ok && app.mode === 'yard') setMode('flat'); }); }
    const prev = app.mode; app.mode = m; document.body.classList.toggle('mode-flat', m === 'flat'); document.body.classList.toggle('mode-3d', m !== 'flat');
    document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === m));
    if (app.stage) {
      const pass = app.stage.composer.passes[0];
      if (m === 'yard' && Y.ready) { pass.scene = Y.scene; pass.camera = Y.camera; G.enable(false); if (app.S) Y.sync(app.S); }
      else if (m === 'yard') { pass.scene = app.stage.scene; pass.camera = app.stage.camera; G.enable(false); }
      else { pass.scene = app.stage.scene; pass.camera = app.stage.camera; G.enable(m === 'globe'); }
      if (m === 'flat') app.stage.stop(); else app.stage.start();
    }
    if (m === 'flat') F.dirty = true;
    if (m === 'globe' && app.S) { G.sync(app.S, true); G.setSelection(app.sel.hex, app.sel.unit); if (app.sel.hex >= 0 && prev !== 'globe' && !document.body.classList.contains('intro')) G.focus(app.sel.hex, 1.7); }
    app.refresh();
  }
  app.setMode = setMode;

  /* ---------- view controls: the same four actions for the board, the globe and the yard (P2-02, P2-03) ---------- */
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const wheelF = (e, gain) => { const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); return clampN(Math.exp(-dy * (e.ctrlKey ? gain * 7 : gain)), 0.8, 1.25); };   // by deltaY (P2-01): a trackpad's many small events and a wheel's few large ones give the same zoom per distance scrolled
  function sideInset() { const sd = $('side'); F.inset = (!sd || document.body.classList.contains('noside') || sd.offsetParent === null) ? 0 : Math.round(sd.offsetWidth + 8); }
  const sfx = (k) => { if (window.ESfx) ESfx.play(k); };
  const note = (f) => { if (window.ExodusGuide) window.ExodusGuide.note(f); };      // the guide (tutorial.js) is told what the player did
  function viewZoom(f) { if (app.mode === 'flat') { F.zoomBy(F.w / 2, F.h / 2, f); note(f > 1 ? 'zoomIn' : 'zoomOut'); } else if (app.mode === 'globe') G.zoom(1 / f); else if (Y.ready) Y.zoom(1 / f); }
  function viewFit() { if (app.mode === 'flat') { F.fitWorld(); note('fit'); } else if (app.mode === 'globe') G.fit(); else if (Y.ready && Y.fit) Y.fit(); }
  function viewCentre() {
    if (app.mode === 'flat') { if (app.sel.hex >= 0) { app.frame([app.sel.hex]); F.addAnim('ring', app.sel.hex, 1, 1.2); note('centre'); } else { F.fitWorld(); app.say('Nothing is selected, so the whole world is shown. Select a unit or a hex, then press Centre.'); } }
    else if (app.mode === 'globe') { if (app.sel.hex >= 0) G.focus(app.sel.hex, 2.2); else G.fit(); }
    else if (Y.ready && Y.fit) Y.fit();
  }
  function viewPan(dx, dy) { if (app.mode === 'flat') F.pan(dx, dy); else if (app.mode === 'globe') G.orbit(-dx * 0.004, -dy * 0.004); else if (Y.ready) Y.drag(-dx * 0.5, -dy * 0.5); }
  app.viewZoom = viewZoom; app.viewFit = viewFit; app.viewCentre = viewCentre;

  /* ---------- state changes ---------- */
  app.say = (m) => { const S = app.S; if (S) { S.log.push({ t: S.turn, k: 'note', m, hex: -1 }); UI.ticker(S); toast(m, 4200); } };      // a hint or a refusal is a note (it used to be filed as a DECISION), and it shows on the board a moment
  /* a short line over the board: hints, refusals and the quarter report (P1-04, P1-05) */
  let toastT = 0;
  function toast(m, ms) { const el = $('qrep'); if (!el) return; el.textContent = m; el.hidden = false; el.classList.remove('fade'); clearTimeout(toastT); toastT = setTimeout(() => { el.classList.add('fade'); setTimeout(() => { if (el.classList.contains('fade')) el.hidden = true; }, 500); }, ms || 3600); }
  app.toast = toast;
  let saveT = 0;                                          // every change (design, research, orders) is saved a moment later, not only at the end of a quarter
  app.refresh = function (light) {
    clearTimeout(saveT); saveT = setTimeout(persist, 400);
    const S = app.S; if (!S) return; R.derive(S);
    sideInset(); UI.rail(S); UI.ticker(S); drawCtx(); bar(S); F.dirty = true; if (app.mode === 'globe') G.sync(S); if (app.mode === 'yard') Y.sync(S);
    if (X && !$('sheet-design').hidden) { X.dirty = true; if (!light) X.build(S); }
    if (K && !$('sheet-know').hidden) { K.dirty = true; kside(); }
    if (!$('sheet-edict').hidden) UI.edicts(S);
    F.drawMini($('mini'), S);
    if (window.ExodusGuide) ExodusGuide.check();
  };
  function drawCtx() {
    const S = app.S; const ctx = $('ctx');
    { const su = app.sel.unit >= 0 ? S.units.find((x) => x.id === app.sel.unit) : null; if (su && su.hex !== app.sel.hex) app.sel.hex = su.hex; }       // the selected hex follows its unit (an Auto unit walks off; the outline used to stay behind on open sea)
    const selKey = app.mode + ':' + app.sel.hex + ':' + app.sel.unit; if (selKey !== app.lastSelKey) { app.lastSelKey = selKey; $('side').scrollTop = 0; }       // a new selection shows its plate from the top, not wherever the last one was scrolled to
    if (app.mode === 'yard') { ctx.innerHTML = ''; ctx.appendChild(yardPlate(S)); return; }
    UI.ctx(S, app.sel);
  }
  function yardPlate(S) {
    const st = R.shipStats(S), body = h('div', null);
    body.appendChild(UI.kv('Yard', S.ark.yard ? 'Built' : 'Not built', S.ark.yard ? 'ok' : 'want'));
    body.appendChild(UI.kv('Ship', Math.round(100 * R.shipProgress(S)) + '% lifted')); body.appendChild(UI.meter(R.shipProgress(S), 'want'));
    for (const id of R.wanted(S)) { const ms = R.modState(S, id), M = D.MODULES[id]; body.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, M.name), h('small', null, ms.stage + (ms.stage === 'lifting' ? ' ' + ms.lifted.toFixed(0) + '/' + ms.mass + ' kt' : '') + (ms.tested ? ', tested' : '')))), ms.stage === 'built' && !ms.tested && id !== 'yardcore' ? null : null); }
    body.appendChild(UI.kv('Reliability', Math.round(st.rel * 100) + '%')); body.appendChild(UI.kv('Berths', Math.round(st.berths).toLocaleString('en')));
    body.appendChild(h('div', { class: 'btnrow' }, h('button', { onclick: openDesign }, 'Ark design'), h('button', { onclick: openSelect }, 'Selection')));
    const L = S.launches.slice(-4).reverse(); if (L.length) { body.appendChild(h('div', { class: 'hint' }, 'Recent launches')); for (const l of L) body.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, (D.MODULES[l.mod] || { name: l.mod }).name), h('small', null, R.dateStr(l.turn) + ', ' + l.kt.toFixed(0) + ' kt' + (l.fail ? ', LOST' : ''))))); }
    return h('div', { class: 'plate' }, h('h2', null, 'Orbital yard'), h('div', { class: 'in' }, body));
  }
  function bar(S) {
    const att = R.needsAttention(S).length, nx = $('b-next'); nx.innerHTML = 'Next unit' + (att ? '<span class="n">' + att + '</span>' : ''); nx.disabled = !att; nx.dataset.tip = att ? 'Select the next unit that needs orders (N)' : 'Every unit has orders. Nothing to select.';
    const ready = R.readyToBoard(S); const be = $('b-end'); be.textContent = ready ? 'Board' : 'End turn'; be.classList.toggle('alert', !att && !ready); be.dataset.tip = ready ? 'Board the Ark now and leave (Space)' : 'End the quarter (Space or Enter)';
    $('b-select').innerHTML = 'Selection'; $('b-run').classList.toggle('on', app.running); $('b-run').textContent = app.running ? 'Stop' : 'Run';
    const hv = F.ui.hover >= 0 ? F.ui.hover : app.sel.hex; $('hexline').innerHTML = app.moveMode ? '<b>Move:</b> tap the hex to go to' : hv >= 0 ? hexText(S, hv) : '<span class="dim">' + (touchy() ? 'Tap a hex or a unit. Move (or press and hold a hex) orders the selected unit.' : 'Click a hex or a unit. Right click orders the selected unit.') + '</span>';
    todo(S); try { charter(S); } catch (e) { console.warn(e); }
    const live = R.forecast(S).length; $('b-know').innerHTML = 'Knowledge' + (R.slotsUsed(S) < 3 && S.d.kp > 0 ? '<span class="n">' + (3 - R.slotsUsed(S)) + '</span>' : '');
    $('mm-sub').textContent = live ? live + ' threat' + (live > 1 ? 's' : '') : '';
  }
  /* "What to do next" (P1-02): every open item is listed in order of urgency (decision, laboratory, idle research, full Capital, empty city queues, idle units, then the Ark
     and the rest); the two most urgent are shown. Read from the state only (never changes it), except through the buttons. */
  function emptyCities(S) { const out = []; Wd.CITIES.forEach((c, i) => { if (S.blocs[c.bloc].status === 'coalition' && S.cities[i] && S.cities[i].queue.length === 0) out.push(i); }); return out; }
  function queueEmpty(S) {
    let n = 0;
    for (const i of emptyCities(S)) { const opts = R.cityOptions(S, i); for (const id of ['workshop', 'academy', 'granary', 'clinic']) { const o = opts.find((x) => x.id === id); if (o && o.ok && R.queueCity(S, i, id)) { n++; break; } } }
    return n;
  }
  // Playtest fix: queues ran dry every few quarters (idle cities waste 75 percent of their share), a chore on every long Run. "Keep queues full" is a page-level
  // habit like Auto units (S.autoQueue): before each quarter every empty city of yours gets the next building. The rules are not touched.
  function queueAll() {
    const S = app.S, n = queueEmpty(S); S.autoQueue = true;
    app.refresh(); app.say(n ? 'Queued a building in ' + n + ' cit' + (n > 1 ? 'ies' : 'y') + ', and every empty city will get the next one by itself. Switch this off in the Menu.' : 'No city could take a building. Open a city to queue a unit.');
  }
  app.queueAll = queueAll;
  /* v0.84: a name for a hex a player can find: the nearest city and its bloc */
  function siteName(hex) { let b = null, bd = 99; for (const c of Wd.CITIES) { const d = Wd.dist(c.hex, hex); if (d < bd) { bd = d; b = c; } } const o = Wd.owner[hex]; return b ? (bd === 0 ? b.name : bd + ' hex' + (bd > 1 ? 'es' : '') + ' from ' + b.name) + (o >= 0 ? ', ' + Wd.BLOCS[o].name : '') : 'the coast'; }
  function sendEngineer(hex, why) {
    const S = app.S, es = S.units.filter((u) => u.type === 'engineer' && !u.build); if (!es.length) { app.say('Every Engineer is busy building. Queue another in a city near the site.'); app.focusHex(hex); return; }
    es.sort((a, b) => Wd.dist(a.hex, hex) - Wd.dist(b.hex, hex)); const u = es[0]; u.auto = false; R.orderMove(S, u.id, hex); app.refresh(); app.focusHex(hex); select(hex, u.id);
    app.say(u.name + ' is on its way to ' + siteName(hex) + ' (' + Math.max(1, Math.ceil(Wd.dist(u.hex, hex) / 2)) + ' quarters). When it stands there, choose ' + why + ' in the Build list.');
  }
  function addStepFn(S, add) {
    return (sp) => {
      if (sp.act === 'build' && sp.hex != null && sp.type !== 'lab') add(sp.text + ' Site: ' + siteName(sp.hex) + '.', 'Send Engineer', () => sendEngineer(sp.hex, sp.type === 'pad' ? 'Launch pad' : 'Mine'));
      else if (sp.act === 'build') add(sp.text, 'Find Engineer', () => app.reveal('engineer'));
      else if (sp.act === 'queue') add(sp.text, 'Queue it', () => { if (sp.city < 0) { app.say('No city of yours can queue it.'); return; } if (R.queueCity(S, sp.city, sp.unit)) { const cs = S.cities[sp.city], q = cs.queue[cs.queue.length - 1]; const price = Math.ceil((q.cost - q.prog) * 2); if (cs.queue.length === 1 && S.ind >= price + 40) { R.buyCity(S, sp.city); app.say('Queued and bought: ' + price + ' Industry. It joins next quarter.'); } else app.say('Queued in ' + Wd.CITIES[sp.city].name + '. Open the city and press Buy to hurry it (' + price + ' Industry).'); } else app.say('That city queue is full.'); app.refresh(); });
      else if (sp.act === 'win') add(sp.text, 'Find Envoy', () => app.reveal('envoy'));
    };
  }
  /* v0.84: Boarding Day warning, 40 quarters out: what the Ark still lacks and what to do about it. Read from state only. */
  function boardWarn(S, rep, st, wanted) {
    const left = S.deadline - S.turn; if (left > 40 || left < 0 || R.readyToBoard(S)) return '';
    const parts = [];
    for (const m of st.missing) if (m !== 'yardcore') { if (!S.ark.want[m]) parts.push(D.MODULES[m].name.split(' and ')[0] + ' not designed' + (R.modInfo(S, m).ok ? ' (fit it in Ark design)' : ' (needs ' + R.modInfo(S, m).miss.join(', ') + ')')); }
    for (const p of rep.parts) if (p.stage === 'plan' || p.stage === 'lifting') parts.push(p.name.split(' and ')[0] + ' ' + Math.round(p.lifted) + ' of ' + Math.round(p.mass) + ' kt lifted'); else if (p.stage === 'orbit' || p.stage === 'assembly') parts.push(p.name.split(' and ')[0] + ' being assembled');
    const ore = rep.short.slice(0, 3).map((x) => x.text);
    const act = rep.etaWhy === 'industry' ? 'Industry is the limit: cast Emergency production and spend nothing on buildings.' : rep.etaWhy === 'pads' ? 'Build another launch pad.' : 'Ore is the limit: more Mines on the missing ore, more Convoys.';
    return 'Boarding Day in ' + left + ' quarters. Still missing: ' + (parts.slice(0, 5).join('; ') || 'nothing but testing') + '.' + (ore.length ? ' Ore: ' + ore.join('; ') + '.' : '') + (rep.eta != null ? ' About ' + rep.eta + ' quarters to go. ' : ' ') + act;
  }
  app.boardWarn = () => { const S = app.S; return boardWarn(S, R.arkReport(S), R.shipStats(S), R.wanted(S)); };
  function todo(S) {
    const el = $('todo'); if (!el) return; const items = [];
    const add = (t, lab, go) => items.push({ t, lab, go });
    const att = R.needsAttention(S).length, st = R.shipStats(S), wanted = R.wanted(S).filter((i) => i !== 'yardcore');
    const states = wanted.map((i) => S.ark.mods[i] ? S.ark.mods[i].stage : 'plan');
    const unfit = st.missing.filter((i) => !S.ark.want[i]), fittable = unfit.filter((i) => R.modInfo(S, i).ok), lockedU = unfit.filter((i) => !R.modInfo(S, i).ok);
    const free = S.blocs.filter((b) => b.status === 'free').length;
    if (S.over) { el.hidden = true; $('todo-pill').hidden = true; return; }
    const findU = (type) => () => { app.reveal(type); };
    const addStep = addStepFn(S, add);
    if (S.pending.length) add('A decision is waiting. Read it and choose.', 'Open', () => openPending());
    const rnx = (lockedU.length && S.d.labs > 0 && R.slotsUsed(S) < 3) ? R.researchNext(S, lockedU).slice(0, 3 - R.slotsUsed(S)) : [];
    if (R.readyToBoard(S)) add('The Ark can fly' + (R.shipStats(S).rel < 0.7 ? ' but reliability is ' + Math.round(R.shipStats(S).rel * 100) + ' percent: under 70 it departs WOUNDED. Test the modules first.' : '. Choose who boards in Selection, then press Board.'), R.shipStats(S).rel < 0.7 ? 'Ark design' : 'Selection', R.shipStats(S).rel < 0.7 ? openDesign : openSelect);
    if ((S.resIdle || 0) >= 3 && lockedU.length && !rnx.length && R.researchNext(S, lockedU).length) add('Nothing is being researched, so Knowledge (' + Math.round(S.d.kp) + ' a quarter) is being wasted. Switch on up to three projects.', 'Knowledge Map', openKnow);
    if (lockedU.length && S.d.labs === 0 && S.active.length === 0 && !Object.values(S.imps).some((m) => m.type === 'lab')) {
      const lc = R.costOf(S, 'lab');
      if (S.ind < lc) add('Research needs a laboratory (' + lc + ' Industry, you have ' + Math.floor(S.ind) + '). Send an Envoy to a capital and negotiate: nations that join raise Industry.', 'Find Envoy', findU('envoy'));
      else add('Build an Engineering lab (' + lc + ' Industry): select an Engineer on land you hold and pick it in the Build list. Ark parts (reactor, shield, drive) are researched there; without a lab nothing is.', 'Find Engineer', findU('engineer'));
    } else if (lockedU.length && S.active.length === 0 && S.d.labs > 0 && !rnx.length && R.researchNext(S, lockedU).length) add(lockedU.map((m) => D.MODULES[m].name.split(' and ')[0]).join(', ') + ' cannot be fitted until researched. Switch on up to three projects.', 'Knowledge Map', openKnow);
    if (rnx.length) {      // v0.84 playtest: a first-time player switched on three nodes that were all paused behind a prerequisite and wasted 15 quarters of Knowledge
      const nx = rnx;
      if (nx.length) add('Research next, for the ' + lockedU.map((m) => D.MODULES[m].name.split(' and ')[0].toLowerCase()).join(', ') + ': ' + nx.map((id) => D.NODE[id].name).join(', ') + '. Each is the first step of a chain the Ark needs.', 'Switch on', () => { for (const id of nx) R.setResearch(S, id, true); app.say('Researching ' + nx.map((id) => D.NODE[id].name).join(', ') + '.'); app.refresh(); });
    }
    /* v0.84 (playtest): the Ark plan. The same list the Auto engineers follow (R.arkSteps), in order, each with a button: where the first pad goes (near the ore), which mine
       is missing, which city to queue Engineers and Convoys in, which bloc to win for an ore nobody of yours holds. Then how far the Ark is and how long it will take. */
    const rep = R.arkReport(S), steps = R.arkSteps(S);
    const bw = boardWarn(S, rep, st, wanted); if (bw) items.splice(S.pending.length ? 1 : 0, 0, { t: bw, lab: 'Ark design', go: openDesign });
    const lifting = states.some((x) => x === 'plan' || x === 'lifting') || !S.ark.yard || rep.pct < 1;      // playtest: with no part designed yet nothing was 'planned', so the whole plan vanished from the strip
    if (S.pc >= 30 && !(S.edicts.crash_ind > S.turn && S.edicts.crash_kp > S.turn)) { const e = !(S.edicts.crash_ind > S.turn) ? 'crash_ind' : 'crash_kp'; add('Political Capital ' + Math.round(S.pc) + ' of 40, and it is wasted at 40. ' + (e === 'crash_ind' ? 'Emergency production (4 Capital) gives Industry +35% for 6 quarters: Industry is what lifts the Ark.' : 'Crash research (4 Capital) gives Knowledge +40% for 6 quarters.') + ' Both can run together.', 'Cast it', () => { R.edict(S, e); app.refresh(); app.say(D.EDICTS[e].name + ' is on for ' + D.EDICTS[e].turns + ' quarters.'); }); }
    if (lifting && steps.length) for (const sp of steps.filter((x) => !(x.type === 'lab' && items.some((i) => /laborator|engineering lab/i.test(i.t)))).slice(0, 3)) addStep(sp);
    if (lifting && S.turn > 10 && (S.ark.yard || rep.eta != null)) {
      const left = S.deadline - S.turn;
      if (rep.pct < 1 && rep.eta != null && rep.eta > left - 8) add('Pace: the Ark is ' + Math.round(100 * rep.pct) + '% lifted and needs about ' + rep.eta + ' more quarters (held back by ' + ({ ore: 'ore at the pads', pads: 'launch pad capacity: build another pad', industry: 'Industry: cast Emergency production, spend less on buildings' })[rep.etaWhy] + '), but Boarding Day is in ' + left + '.', 'Yard', () => { if (app.stage) setMode('yard'); else openDesign(); });
    }
    if (states.some((x) => x === 'plan' || x === 'lifting')) {
      const left = wanted.filter((i) => { const m = S.ark.mods[i]; return !m || m.stage === 'plan' || m.stage === 'lifting'; }).length; add(left + ' module' + (left > 1 ? 's' : '') + ' still to lift (' + Math.round(100 * rep.pct) + '% of ' + Math.round(rep.total) + ' kt). Convoys haul ore to the pads, pads lift it: keep both busy and end turns.', 'Yard', () => { if (!app.stage) { app.say('The 3D yard needs WebGL, which this browser does not offer.'); return; } setMode('yard'); }); }
    const ec = emptyCities(S);
    if (ec.length && !S.autoQueue) {      // v0.84 playtest: a Story run never found this item (it sat ninth) and earned a quarter of the Industry; with many idle cities it goes first
      const it = { t: ec.length + ' of your cities have nothing queued, so their output is wasted (a city that is building pays far more into Industry, and grows). Queue something, or keep them all filled by themselves.', lab: 'Keep queues full', go: queueAll };
      if (ec.length >= 6) items.splice(S.pending.length ? 1 : 0, 0, it); else items.push(it);
    }
    if (S.turn < 90 && S.ind >= 30 && Object.values(S.imps).some((m) => m.type === 'pad') && !Object.values(S.imps).some((m) => m.type === 'depot') && S.units.some((u) => u.type === 'engineer')) add('Spare Industry? A Relief depot costs only ' + D.IMPROVEMENTS.depot.cost + ' and one quarter of an Engineer. It calms a nation, and a calm nation produces more.', 'Find Engineer', findU('engineer'));
    if (att) add(att + ' unit' + (att > 1 ? 's' : '') + ' without orders. Order each one, or set them to Auto: Auto Engineers build what this list asks for (labs, pad, mines), Auto Convoys haul the ore, Auto Envoys win nations.', 'Auto all', () => { S.autoNew = true; for (const u of S.units) if (!u.build && !u.route && !u.auto) { u.auto = true; u.route = null; } app.refresh(); app.say('Idle and new units now choose their own work. Open a unit and untick Auto to take it back.'); });
    if (fittable.length) add((wanted.length < 3 ? 'The Ark has no design yet. ' : '') + 'Fit ' + fittable.map((m) => D.MODULES[m].name.toLowerCase()).join(', ') + ' onto the truss.' + (lockedU.length ? ' ' + lockedU.map((m) => D.MODULES[m].name.split(' and ')[0]).join(', ') + (lockedU.length > 1 ? ' need' : ' needs') + ' research first.' : ''), 'Ark design', openDesign);
    if (S.active.length === 0 && S.d.kp >= 100 && S.turn < 6 && !items.some((i) => i.lab === 'Knowledge Map')) add('Nothing is being researched. Switch on up to three projects.', 'Knowledge Map', openKnow);
    if (wanted.some((i) => S.ark.mods[i] && S.ark.mods[i].stage === 'built' && !S.ark.mods[i].tested)) add('Parts are built. Testing them in orbit raises reliability.', 'Ark design', openDesign);
    if (free > 0 && S.units.some((u) => u.type === 'envoy')) add(free + (free > 1 ? ' nations are' : ' nation is') + ' not with you. Send an Envoy to a capital and negotiate.', 'Find Envoy', findU('envoy'));
    if (fittable.length) { const fi = items.findIndex((i) => /^(Fit |The Ark has no design yet)/.test(i.t)); let at = S.pending.length ? 1 : 0; while (at < fi && items[at] && (items[at].lab === 'Switch on' || items[at].lab === 'Knowledge Map')) at++; if (fi > at) items.splice(at, 0, items.splice(fi, 1)[0]); }      // QA: idle research stays above the fit item (on a small screen only one row shows, and Fit sent the player to a drawing table that could not help while the drive was unresearched)      // playtest: a finished research left the part unfitted for 80 quarters, the item sat fifth; nothing lifts until it is on the truss
    if (S.pc >= 37) { const pi = items.findIndex((i) => /^Political Capital /.test(i.t)), at0 = S.pending.length ? 1 : 0; if (pi > at0) items.splice(at0, 0, items.splice(pi, 1)[0]); }      // ROUND 5: about to be wasted (40 is the cap): it goes to the top, it used to sit under three plan rows (TUNING: 37)
    { // ROUND4 (Hard and Cruel): scripted crises. Every announced one is a row with its countdown, what it does, what it costs to prepare and the free answer; then what is still hurting.
      const at = S.pending.length ? 1 : 0, ci = R.crisisInfo(S).filter((c) => c.state === 'open').sort((x, y) => x.left - y.left);
      ci.forEach((c, k) => items.splice(at + k, 0, { t: 'CRISIS in ' + c.left + ' q: ' + c.title + '. If it hits: ' + c.pen + '. Prepare for ' + c.cost + ' Industry out of income' + (c.pcs ? ' and ' + c.pcs + ' Capital' : '') + (c.ok ? ', or reach ' + c.ok + ' (now ' + c.now + ')' : '') + '.', lab: 'Prepare', go: () => { if (R.crisisPrepare(S, c.key)) { app.say('Prepared. ' + c.cost + ' Industry will come out of income.'); } else app.say('You need ' + c.pcs + ' Capital for that.'); app.refresh(); } }));
      const hurt = (S.slump || []).filter((x) => x.until > S.turn && x.prod <= 1 && x.key !== 'deal').map((x) => ({ famine: 'famine', grid: 'grid failure', plague: 'plague' })[x.key] + ' (output ' + Math.round((x.prod - 1) * 100) + '%' + (x.kp < 1 ? ', Knowledge ' + Math.round((x.kp - 1) * 100) + '%' : '') + ' until Q' + R.dateOf(x.until).q + ' ' + R.dateOf(x.until).year + ')');
      if (hurt.length) items.splice(at + ci.length, 0, { t: 'Still hurting: ' + hurt.join('; ') + '.', lab: '', go: null });
      if ((S.debt || 0) > 0.5) items.splice(at + ci.length + (hurt.length ? 1 : 0), 0, { t: 'Crisis levy: ' + Math.round(S.debt) + ' Industry is still taken from income before it reaches the pool.', lab: '', go: null });
    }
    if (!items.length) add('Press End turn. The Ark is lifting.', '', null);
    const list = $('todo-list'); list.innerHTML = '';
    if (S.pending.length) app.todoHidden = false;
    const small = window.matchMedia && window.matchMedia('(max-height: 560px)').matches, baseN = small ? 1 : 2, shownN = app.todoAll ? items.length : baseN;      // phones and small windows show one line, the rest is one tap away (the plan was invisible there)
    items.slice(0, shownN).forEach((it, i) => { const row = h('div', { class: 'ti' + (i ? ' second' : '') }, h('span', null, it.t)); if (it.go) row.appendChild(h('button', { onclick: it.go }, it.lab)); list.appendChild(row); });
    if (items.length > baseN) list.appendChild(h('button', { class: 'more', tip: app.todoAll ? 'Show only the most urgent' : 'Show every open item', onclick: () => { app.todoAll = !app.todoAll; todo(app.S); } }, app.todoAll ? 'Show fewer' : '+ ' + (items.length - baseN) + ' more'));
    el.hidden = !!app.todoHidden; $('todo-pill').hidden = !app.todoHidden;
  }
  function hexText(S, hx) {
    const o = Wd.owner[hx], ci = Wd.cityAt[hx], m = S.imps[hx]; const parts = [];
    parts.push('<b>' + (ci >= 0 ? Wd.CITIES[ci].name : Wd.TNAME[Wd.terrain[hx]]) + '</b>');
    if (ci >= 0) parts.push(Wd.TNAME[Wd.terrain[hx]]); if (o >= 0) parts.push(Wd.BLOCS[o].name + (S.blocs[o].status === 'coalition' ? ' (yours)' : ''));
    if (Wd.res[hx]) parts.push(Wd.RES[Wd.res[hx]].name); if (m) parts.push(D.IMPROVEMENTS[m.type].name);
    parts.push(Math.abs(Wd.lat(hx)).toFixed(0) + (Wd.lat(hx) >= 0 ? 'N ' : 'S ') + Math.abs(Wd.lon(hx)).toFixed(0) + (Wd.lon(hx) >= 0 ? 'E' : 'W'));
    return parts.join('<span class="dim"> - </span>');
  }
  /* v0.81: "where is it?" must be seen. Centre on the hex (the side panel opens first, so the hex is clear of it and, on a phone, the panel is there at all), pulse a ring on it
     for 1.5 s, and bring the panel to the top. A news line, a forecast row and the Find buttons in the Next strip all come through here. */
  function openPanel() { document.body.classList.remove('noside'); sideInset(); }
  function guideTop() { const g = $('guide'); return g && !g.hidden ? g.offsetHeight + 12 : 0; }
  app.focusHex = function (hex) {
    const uh = app.S.units.find((x) => x.hex === hex); openPanel(); select(hex, uh ? uh.id : -1);
    if (app.mode === 'globe') G.focus(hex, 2.5); else { app.frame([hex]); F.addAnim('ring', hex, 1, 1.5); }
    const sd = $('side'); if (sd) sd.scrollTop = 0;
  };
  /* frame one or more hexes: the board is centred on them (clear of the panel and the guide card) at a scale where all of them show */
  app.frame = function (hexes) {
    hexes = hexes.filter((h) => Number.isInteger(h) && h >= 0); if (!hexes.length || app.mode !== 'flat' || !F.ready) return; sideInset();
    const a = hexes[0], x0 = Wd.cx(a), y0 = Wd.cy(a); let lx = 0, hx = 0, ly = 0, hy = 0;
    for (const h of hexes) { let dx = Wd.cx(h) - x0; if (dx > Wd.W / 2) dx -= Wd.W; if (dx < -Wd.W / 2) dx += Wd.W; const dy = Wd.cy(h) - y0; lx = Math.min(lx, dx); hx = Math.max(hx, dx); ly = Math.min(ly, dy); hy = Math.max(hy, dy); }
    const top = guideTop(), availW = Math.max(120, F.w - F.inset), availH = Math.max(120, F.h - top - 40), v = F.view;
    const s = hexes.length === 1 ? Math.max(v.s, 28) : Math.max(F.minScale(), Math.min(30, availW / (hx - lx + 9), availH / (hy - ly + 6)));
    F.zt = null; v.s = s; v.cx = x0 + (lx + hx) / 2 + F.inset / 2 / s; v.cy = y0 + (ly + hy) / 2 - top / 2 / s; F.clamp(); F.dirty = true;
  };
  /* Find Engineer, Find Envoy: select the next one of that type (idle ones first), centre on it, ring it, open the panel, and flash the buttons it offers */
  function flashEl(sel) { const e = document.querySelector(sel); if (!e) return; e.classList.remove('flash15'); void e.offsetWidth; e.classList.add('flash15'); setTimeout(() => e.classList.remove('flash15'), 1700); }
  app.reveal = function (type) {
    const S = app.S, all = S.units.filter((u) => u.type === type);
    if (!all.length) { app.say('You have no ' + type + ' left. Units come with new nations and from the cities\' queues.'); return false; }
    const list = all.filter((u) => !u.build).concat(all.filter((u) => u.build)), i = list.findIndex((u) => u.id === app.sel.unit), u = list[(i + 1) % list.length];
    closeSheets(); $('sheet-edict').hidden = true; if (app.mode !== 'flat') setMode('flat');
    app.focusHex(u.hex); select(u.hex, u.id);
    setTimeout(() => { const bl = document.querySelector('#ctx .buildlist'); if (type === 'engineer' && bl) { bl.scrollIntoView({ block: 'nearest' }); flashEl('#ctx .buildlist'); } else flashEl('#ctx .plate.now .btnrow'); }, 30);
    app.toast((type === 'engineer' ? u.name + ' selected. Choose what to build in the panel on the right.' : type === 'envoy' ? u.name + (touchy() ? ' selected. Press Move, tap a capital to send it there, then press Negotiate.' : ' selected. Right click a capital to send it there (or press Move and click it), then press Negotiate.') : u.name + ' selected.') + (all.length > 1 ? ' Press again for the next one.' : ''), 5200);
    return true;
  };
  app.select = select; app.closeSheets = closeSheets; app.persist = persist; app.kmap = () => K;
  app.beginRoute = function (uid) { app.routeMode = { uid, a: null }; app.say('Pick the mine, then the launch pad.'); drawCtx(); };
  app.nextUnit = function () {
    const S = app.S, list = R.needsAttention(S); if (!list.length) { app.refresh(); app.say('Every unit already has orders, so there is no next unit.'); return false; }
    const cur = list.findIndex((x) => x.id === app.sel.unit), nx = list[(cur + 1) % list.length]; const u = S.units.find((x) => x.id === nx.id); select(u.hex, u.id); app.focusHex(u.hex); select(u.hex, u.id); return true;
  };
  app.negotiate = function (uid) { const r = R.startNegotiation(app.S, uid); if (!r.ok) { app.say(r.why); return; } openPending(); };
  app.sabotage = function (uid) { const r = R.corpSabotage(app.S, uid); app.refresh(); };
  app.openKnow = openKnow;
  app.toggleMove = function (uid) { app.moveMode = !app.moveMode; if (app.moveMode) app.say('Pick a hex for ' + app.S.units.find((u) => u.id === uid).name + '.'); drawCtx(); bar(app.S); };
  function trackMoves(S, before) { for (const u of S.units) { const b = before[u.id]; if (b != null && b !== u.hex) F.slide(u.id, b, u.hex); } }
  const snapHex = (S) => { const o = {}; for (const u of S.units) o[u.id] = u.hex; return o; };
  app.orderTo = function (uid, hx) { const b4 = snapHex(app.S), r = R.orderMove(app.S, uid, hx); trackMoves(app.S, b4); if (r.ok) { F.addAnim('ping', hx, 1, 0.9); app.moveMode = false; select(app.sel.hex, uid); app.refresh(); } else app.say('No way there.'); };

  /* ---------- selection and orders ---------- */
  function select(hex, unit) {
    const S = app.S; app.sel.hex = hex; app.sel.unit = unit; F.ui.selHex = hex; F.ui.selUnit = unit;
    const u = unit >= 0 ? S.units.find((x) => x.id === unit) : null;
    F.ui.reach = u ? R.reach(S, u) : null; F.ui.path = null; F.ui.pathFrom = u ? u.hex : -1;
    if (app.mode === 'globe') G.setSelection(hex, unit); F.dirty = true; drawCtx(); bar(S);
  }
  function clickHex(hx, right) {
    const S = app.S; if (hx < 0) return;
    if (app.routeMode) {
      const m = S.imps[hx], rm = app.routeMode;
      if (!rm.a) { if (m && m.type === 'mine' && m.done) { rm.a = hx; app.say('Mine chosen. Now pick the launch pad.'); } else app.say('That is not a finished mine.'); return; }
      if (m && m.type === 'pad' && m.done) { R.setRoute(S, rm.uid, rm.a, hx); app.routeMode = null; app.say('Route set. The convoy shuttles by itself.'); app.refresh(); } else app.say('That is not a finished launch pad.'); return;
    }
    const u = app.sel.unit >= 0 ? S.units.find((x) => x.id === app.sel.unit) : null;
    if (right || (app.moveMode && u)) {
      if (!u) return; const b4 = snapHex(S), r = R.orderMove(S, u.id, hx); trackMoves(S, b4); if (!r.ok) { app.say(r.why === 'no route' ? 'No way there.' : r.why === 'building' ? u.name + ' is still building.' : 'Cannot go there.'); return; }
      F.addAnim('ping', hx, 1, 0.9); app.moveMode = false; select(app.sel.hex, u.id); F.ui.path = null; app.refresh(); return;
    }
    const here = S.units.filter((x) => x.hex === hx);
    app.moveMode = false; if (touchy()) { document.body.classList.remove('noside'); sideInset(); }      // P2-09: on a phone the panel opens when something is selected; the Panel button closes it
    if (here.length) { const i = here.findIndex((x) => x.id === app.sel.unit); select(hx, here[(i + 1) % here.length].id); }
    else select(hx, -1);
  }
  function hover(hx) {
    const S = app.S; if (hx === F.ui.hover) return; F.ui.hover = hx; F.dirty = true; if (app.mode === 'globe') G.setHover(hx);
    const u = app.sel.unit >= 0 ? S.units.find((x) => x.id === app.sel.unit) : null;
    F.ui.path = null; if (u && hx >= 0 && hx !== u.hex && !u.build) { const r = R.route(S, u, hx); if (r && r.path.length) F.ui.path = r.path; }
    $('hexline').innerHTML = hx >= 0 ? hexText(S, hx) : '';
  }

  /* ---------- the turn ---------- */
  function autoUnits() { const S = app.S; if (S.autoQueue) queueEmpty(S); if (S.autoNew) for (const u of S.units) if (!u.build && !u.route && !u.auto && !u.path.length) u.auto = true; for (const u of S.units) if (u.auto && window.ExodusBots) { try { ExodusBots.unit(S, u, 'sensible'); u.auto = true; } catch (e) { u.auto = false; } } }
  function openPending() {
    const S = app.S; if (!S.pending.length || app.over) return false; if (!$('sheet-event').hidden) return true;
    const ev = S.pending[0], eta0 = ev.deal ? R.arkReport(S).eta : null, own0 = ev.deal ? { ind: S.ind, pc: S.pc } : null; sfx(/^crisis_/.test(ev.key || '') ? 'alarm' : 'ask'); UI.showEvent(S, ev, (res, ev2, pick) => {
      if (ev2.deal) { try {      // ROUND 10: the toast says what was bought, and the Ark ETA whenever a design exists (it used to need the yard in orbit, so it never showed in the first half of the game)
        const eta1 = R.arkReport(S).eta, op = ev2.options[pick] || {}, got = (UI.fxLine(op.fx) || '').replace(/^Effect: /, '').replace(/\.$/, ''), etaTxt = eta0 != null && eta1 != null ? (eta0 === eta1 ? 'Ark ETA unchanged at ' + eta1 + ' quarters. ' : 'Ark ETA ' + eta0 + ' to ' + eta1 + ' quarters. ') : '';
        app.mileAt = S.turn; toast('DEAL DONE  ' + (op.label ? op.label + (got ? ': ' + got + '. ' : '. ') : '') + etaTxt + 'Industry ' + Math.round(own0.ind) + ' to ' + Math.round(S.ind) + ', Capital ' + Math.round(own0.pc) + ' to ' + Math.round(S.pc) + '.', 7000); } catch (e) { /* none */ } }
      note('decided'); if (res && ev2.kind === 'neg') { /* rules.js already logs the join or the refusal; a second line here printed it twice */ if (res.win) { F.addAnim('ping', Wd.BLOCS[res.bloc].capHex, 1, 1.5); } }
      app.refresh(); if (!openPending()) { if (app.running) loopRun(); }
    }); return true;
  }
  function advance() {
    const S = app.S; if (!S || S.over) return false;
    if (S.pending.length) { openPending(); return false; }
    if (R.readyToBoard(S) && !app.running && app.askedBoard !== S.turn) { }
    const b4 = snapHex(S), before = { ind: S.ind, food: S.food, log: S.log.length, turn: S.turn }; autoUnits(); R.step(S); trackMoves(S, b4); afterStep(); if (!app.running) quarterReport(S, before); return !S.over && !S.pending.length;
  }
  /* P1-04: after End turn, a line says what the quarter did (it used to give nothing but a ping) */
  function quarterReport(S, b) {
    if (S.over || app.mileAt === S.turn) return; const d = R.dateOf(S.turn), di = Math.round(S.ind - b.ind), parts = ['Q' + d.q + ' ' + d.year + ':', 'Industry ' + (di >= 0 ? '+' : '') + di, 'Knowledge ' + Math.round(S.d.kp), 'food ' + (S.d.food - S.d.eat >= 0 ? '+' : '') + Math.round((S.d.food - S.d.eat) * 0.5)];
    const news = S.log.slice(b.log).filter((l) => l.k !== 'note' && l.k !== 'impact').map((l) => l.m); let t = parts[0] + ' ' + parts.slice(1).join(', ') + '.'; if (news.length) t += ' ' + news[0] + (news.length > 1 ? ' (+' + (news.length - 1) + ' more)' : '');
    toast(t.length > 190 ? t.slice(0, 187) + '...' : t, 4200);
  }
  /* v0.84: Boarding Day warnings at 40, 20 and 10 quarters: a sheet with the concrete shortfall and what to do. Once each (S.warned), Run stops for it. */
  function boardSheet() {
    const S = app.S; if (S.over || R.readyToBoard(S)) return; const left = S.deadline - S.turn; S.warned = S.warned || {}; let hit = 0;
    for (const w of [40, 20, 10]) if (left <= w && left > 0 && !S.warned[w]) { S.warned[w] = 1; hit = w; }
    if (!hit) return; app.running = false; bar(S);
    const txt = app.boardWarn(); if (!txt) return;
    Shell.sheet('Boarding Day in ' + left + ' quarters', '<p>' + txt.replace(/^Boarding Day in \d+ quarters\. /, '') + '</p><p class="hint">Whatever happens, when the Ark leaves with a reliability under 70 percent it departs wounded: Part II then starts with a damaged ship. Test the modules in orbit to raise it.</p><div class="btnrow" style="display:flex;gap:8px;margin-top:10px"><button class="primary" id="bw-design">Ark design</button><button id="bw-yard">Yard</button><button id="bw-ok">Keep playing</button></div>');
    $('bw-design').onclick = () => { Shell.closeSheet(); openDesign(); }; $('bw-yard').onclick = () => { Shell.closeSheet(); if (app.stage) setMode('yard'); }; $('bw-ok').onclick = () => Shell.closeSheet();
  }
  /* ROUND 6: the Charter. Twelve goals for the whole run, in the order a good game meets them (the quarters 10 to 100 used to have no named goals at all, only the Next strip's tactics). One rung is shown
     under the top bar; finishing one pulses the plate, plays a chime and says what is next. Read from the state only; no reward changes the rules (so no band moves). have/need are the bar. */
  function charterRungs(S) {
    const rep = R.arkReport(S), cn = R.counts(S), nb = R.coalitionBlocs(S).length, pct = rep.pct, st = R.shipStats(S), wanted = R.wanted(S).filter((i) => i !== 'yardcore');
    const unfit = st.missing.filter((m) => m !== 'yardcore' && !S.ark.want[m]), oresNeeded = rep.ores.filter((o) => o.need > 1), oresMined = oresNeeded.filter((o) => o.mines > 0 || o.miss <= 0.5);
    const empty = emptyCities(S).length, cities = Wd.CITIES.filter((c, i) => S.blocs[c.bloc].status === 'coalition' && S.cities[i]).length;
    return [
      { t: 'Win 3 nations: send an Envoy to a capital and negotiate.', have: nb, need: 3 },
      { t: 'Build a laboratory with an Engineer.', have: cn.lab || 0, need: 1 },
      { t: 'Switch on three research projects in the Knowledge Map (K).', have: Math.min(3, S.active.length), need: 3 },
      { t: 'Give every city something to build (or tick Keep queues full).', have: S.autoQueue ? cities : cities - empty, need: Math.max(1, cities) },
      { t: 'Open a mine on every ore the Ark needs.', have: oresMined.length, need: Math.max(1, oresNeeded.length) },
      { t: 'Build the first launch pad.', have: cn.pad || 0, need: 1 },
      { t: 'Fit every part of the Ark in Ark design (S).', have: wanted.length, need: Math.max(1, wanted.length + unfit.length) },
      { t: 'Win 12 nations: half the world.', have: nb, need: 12 },
      { t: 'Lift a quarter of the Ark.', have: Math.round(pct * 100), need: 25 },
      { t: 'Lift half of the Ark.', have: Math.round(pct * 100), need: 50 },
      { t: 'Lift three quarters of the Ark.', have: Math.round(pct * 100), need: 75 },
      { t: 'Finish the Ark, test it to 70 percent reliability and board.', have: Math.min(100, Math.round(pct * 60 + Math.min(1, st.rel / 0.7) * 40)), need: 100 }
    ].map((r) => (r.ok = r.have >= r.need, r));
  }
  function charter(S) {
    const el = $('charter'); if (!el) return; if (!S || S.over) { el.hidden = true; return; }
    const rs = charterRungs(S), c = app.charterDone || (app.charterDone = { init: false, got: {} }), fresh = [];
    rs.forEach((r, i) => { if (r.ok && !c.got[i]) { c.got[i] = 1; fresh.push(i); } });      // a goal once met stays met (the queue goal flickers when a city finishes a building)
    const cur = rs.find((r, i) => !c.got[i]), done = Object.keys(c.got).length; el.hidden = !cur;
    if (cur) { const i = rs.indexOf(cur); el.querySelector('.chn').textContent = 'Charter ' + (i + 1) + ' of ' + rs.length; el.querySelector('.cht').textContent = cur.t; el.querySelector('.chbar i').style.width = Math.round(100 * Math.min(1, cur.have / cur.need)) + '%'; el.dataset.tip = done + ' of ' + rs.length + ' goals done. This one: ' + cur.have + ' of ' + cur.need + '.'; }
    if (c.init && fresh.length && cur) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); app.mileAt = S.turn; toast('CHARTER  Goal done. Next: ' + cur.t, 5200); sfx('good'); }
    c.init = true;
  }
  /* ROUND 5: progress you can feel. A short banner (and a rising chime) when the game passes a mark: the first pad, blocs won, and each quarter of the Ark lifted. Read from the state only; marks already
     passed when a game is opened (Continue) are not announced again. TUNING: the marks. */
  function milestones(S) {
    const m = app.mile || (app.mile = { init: false }), rep = R.arkReport(S), pct = Math.round(rep.pct * 100), nb = R.coalitionBlocs(S).length, pads = R.counts(S).pad || 0, hit = [];
    const lab = R.counts(S).lab || 0, marks = [['b2', nb >= 2, 'Your first ally: a second nation joins the coalition.'], ['lab1', lab >= 1, 'First laboratory built. Switch on research in the Knowledge Map (K).'], ['pad1', pads >= 1, 'First launch pad stands. Ore can now leave the ground.'], ['b6', nb >= 6, 'Six nations stand with you.'], ['b12', nb >= 12, 'Half the world is with you: ' + nb + ' nations.'], ['b24', nb >= 24, 'Every nation stands with you.'],
      ['l25', pct >= 25, 'A quarter of the Ark is in orbit.'], ['l50', pct >= 50, 'Half the Ark is in orbit. Keep the convoys moving.'], ['l75', pct >= 75, 'Three quarters of the Ark is in orbit.'], ['l100', pct >= 100, 'Every part is lifted. Test the modules, then board.']];
    for (const [k, ok, msg] of marks) { if (ok && !m[k]) { m[k] = 1; if (m.init) hit.push(msg); } }
    m.init = true; if (hit.length && !S.over) { app.mileAt = S.turn; toast('MILESTONE  ' + hit[hit.length - 1], 5200); sfx('good'); }
  }
  function afterStep() {
    const S = app.S;
    for (let i = app.seenLog; i < S.log.length; i++) { const l = S.log[i]; if (l.k === 'impact' && l.hex >= 0) { F.addAnim('impact', l.hex, 3, 3); if (G.ready) G.addAnim('impact', l.hex, 3); } }
    for (let i = app.seenLaunch; i < S.launches.length; i++) { const l = S.launches[i]; F.addAnim('launch', l.hex); if (G.ready) G.addAnim('launch', l.hex); if (Y.ready) Y.shuttleIn(); }
    { let snd = '', rank = { turn: 0, build: 1, good: 2, lift: 3, impact: 4, alarm: 5 };      // round 5: one sound per quarter, the strongest thing that happened
      const pick = (k) => { if ((rank[k] || 0) >= (rank[snd] == null ? -1 : rank[snd])) snd = k; };
      for (let i = app.seenLog; i < S.log.length; i++) { const k = S.log[i].k; if (k === 'impact') pick('impact'); else if (k === 'crisis' || k === 'fail') pick('alarm'); else if (k === 'join' || k === 'science') pick('good'); else if (k === 'built' || k === 'orbit') pick('build'); }
      if (S.launches.length > app.seenLaunch) pick('lift'); if (snd) sfx(snd); }
    app.seenLog = S.log.length; app.seenLaunch = S.launches.length;
    if (app.sel.unit >= 0 && !S.units.find((u) => u.id === app.sel.unit)) { app.sel.unit = -1; F.ui.selUnit = -1; }
    select(app.sel.hex, app.sel.unit); app.refresh(); persist(); try { milestones(S); } catch (e) { console.warn(e); }
    if (S.over) return finish(); if (!S.pending.length) boardSheet(); openPending();
  }
  function endTurn() {
    const S = app.S; if (!S || S.over) return;
    if (R.readyToBoard(S)) { if (confirmBoard()) return; }
    app.running = false; sfx('turn'); advance();
  }
  function confirmBoard() {
    const S = app.S; const st = R.shipStats(S), r = R.selectionResult(S);
    const why = []; if (st.rel < 0.7) why.push('reliability is ' + Math.round(st.rel * 100) + ' percent (under 70)'); if (r.cap && r.total < 0.4 * r.cap) why.push('only ' + r.total.toLocaleString('en') + ' of ' + r.cap.toLocaleString('en') + ' berths are filled (under 40 percent)'); if (r.owed > r.total) why.push('seats promised to nations are not met');
    const wound = why.length ? '<p class="banner warn" id="bd-wound"><b>If you board now, the Ark departs WOUNDED:</b> ' + why.join('; ') + '. It still leaves, but Part II starts with a damaged ship and fewer people. ' + (st.rel < 0.7 ? 'Test the built modules in Ark design (each Test button raises reliability) and board when it reads 70 percent or more.' : '') + '</p>' : '';
    Shell.sheet('Board the Ark?', wound + '<p>The Ark is ready: ' + Math.round(st.berths).toLocaleString('en') + ' berths, reliability ' + Math.round(st.rel * 100) + ' percent, trip ' + Math.round(st.trip) + ' years. You have chosen ' + r.total.toLocaleString('en') + ' people.</p><p>Once you board, there is no coming back. You can also keep building: more tests raise reliability, more farms and shields make the voyage safer, but the shower keeps coming.</p><div class="btnrow" style="display:flex;gap:8px;margin-top:10px"><button class="primary" id="bd-go">Board and leave</button><button id="bd-sel">Review selection</button><button id="bd-no">Keep building</button></div>');
    $('bd-go').onclick = () => { Shell.closeSheet(); app.S.sel = app.S.sel || R.defaultSel(app.S); R.board(app.S); afterStep(); };
    $('bd-sel').onclick = () => { Shell.closeSheet(); openSelect(); }; $('bd-no').onclick = () => { Shell.closeSheet(); app.running = false; app.S.pending.length || advance(); };
    return true;
  }
  function flashNext() { const n = $('b-next'); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1800); }
  /* Playtest fix: a long Run used to roll past idle laboratories and finished research (Knowledge wasted for dozens of quarters). It now stops, once, when
     research has sat idle for 3 quarters with something ready to start, or when research makes a new Ark part fittable. TUNING: 3 quarters (same as the Next strip). */
  function runWhy(S) {
    const lockedParts = R.shipStats(S).missing.some((m) => !S.ark.want[m] && !R.modInfo(S, m).ok);        // only nag while some Ark part still waits for research
    const freeNode = lockedParts && R.slotsUsed(S) < 3 && S.d.labs > 0 && D.NODE_IDS.some((id) => S.know[id].lvl < 4 && S.active.indexOf(id) < 0 && !R.nodeBlockers(S, id).length);
    app.slotIdle = freeNode ? (app.slotIdle || 0) + 1 : 0;           // quarters a research slot has sat empty with something ready to start
    if (app.slotIdle >= (R.slotsUsed(S) === 0 ? 3 : 5)) { app.slotIdle = 0; return 'Run stopped: ' + (3 - R.slotsUsed(S)) + ' research slot' + (R.slotsUsed(S) === 2 ? ' is' : 's are') + ' empty and Knowledge is being wasted. Open the Knowledge Map.'; }
    app.fitSeen = app.fitSeen || {}; const st = R.shipStats(S);
    for (const m of st.missing) if (!S.ark.want[m] && R.modInfo(S, m).ok && !app.fitSeen[m]) { app.fitSeen[m] = 1; if (S.turn > 2) return 'Run stopped: ' + D.MODULES[m].name.toLowerCase() + ' can now be fitted. Open Ark design.'; }
    return '';
  }
  function loopRun() {
    if (!app.running) return; if (app.S.autoNew) for (const u of app.S.units) if (!u.build && !u.route && !u.auto && !u.path.length) u.auto = true;
    const why = app.S.over ? '' : runWhy(app.S);
    if (R.needsAttention(app.S).length || app.S.over || app.S.pending.length || R.readyToBoard(app.S) || why) {
      app.running = false; const S = app.S, n = R.needsAttention(S).length; bar(S);
      if (!S.over) { if (S.pending.length) app.say('Run stopped: a decision is waiting.'); else if (R.readyToBoard(S)) app.say('Run stopped: the Ark is ready. Press Board.'); else if (why && !n) { app.say(why); app.todoHidden = false; bar(S); } else runPrompt(n); }
      return;
    }
    setTimeout(() => { if (!app.running) return; advance(); loopRun(); bar(app.S); }, 140);
  }
  /* P1-05: Run used to refuse with one log line when any unit was idle. Now it asks: set them all to Auto and run, or skip them this quarter, or cancel. */
  /* ROUND 6: the first Run just works. Outside the guide, idle units go to Auto at once and one plain line says so (it used to open a three-button sheet at the first Run of every game).
     While the guide is running the sheet stays (an Auto Envoy would walk off and negotiate before the guide has taught it). */
  function runPrompt(n) {
    if (!(window.ExodusGuide && ExodusGuide.active) && !app.S.runAsked) {
      const S = app.S; S.runAsked = 1; S.autoNew = true; for (const u of S.units) if (!u.build && !u.route && !u.auto) { u.auto = true; u.route = null; }
      app.refresh(); app.running = true; loopRun(); bar(S); toast(n + ' idle unit' + (n > 1 ? 's' : '') + ' set to Auto so Run can go on. They follow the Ark plan; give one an order to take it back.', 6000); return;
    }
    Shell.sheet('Run needs your units', '<p>' + n + ' unit' + (n > 1 ? 's have' : ' has') + ' no orders, so Run would stop at once. Run ends quarters one after another until something needs you.</p><div class="btnrow" style="display:flex;flex-direction:column;gap:8px;margin-top:10px"><button class="primary" id="rn-auto">Set them to Auto, then run</button><button id="rn-skip">Skip them this quarter and end it</button><button id="rn-no">Cancel</button></div>');
    $('rn-auto').onclick = () => { Shell.closeSheet(); const S = app.S; S.autoNew = true; for (const u of S.units) if (!u.build && !u.route && !u.auto) { u.auto = true; u.route = null; } app.refresh(); app.running = true; loopRun(); bar(S); };
    $('rn-skip').onclick = () => { Shell.closeSheet(); for (const u of app.S.units) if (!u.path.length && !u.build && !u.route && !u.auto) u.mp = 0; app.refresh(); endTurn(); };
    $('rn-no').onclick = () => { Shell.closeSheet(); flashNext(); };
    $('rn-auto').blur();
  }
  function toggleRun() { if (app.running) { app.running = false; bar(app.S); return; } const S = app.S; if (R.readyToBoard(S)) { endTurn(); return; } if (S.pending.length) { openPending(); return; } const n = R.needsAttention(S).length; if (n && !S.autoNew) { runPrompt(n); return; } app.running = true; loopRun(); bar(S); }

  /* ---------- sheets ---------- */
  const SHEETS = ['sheet-know', 'sheet-design', 'sheet-select', 'sheet-edict'];
  function closeSheets() { for (const id of SHEETS) $(id).hidden = true; app.sheet = null; document.body.classList.remove('sheeted'); F.dirty = true; }
  async function openKnow() {
    closeSheets(); $('sheet-know').hidden = false; app.sheet = 'know';
    if (!K) { $('k-sub').textContent = 'Opening the map'; $('kside').innerHTML = '<div class="plate"><h2>Knowledge Map</h2><div class="in"><p class="hint">Drawing the map. This only takes a moment the first time.</p></div></div>'; try { await need('kmap.js'); } catch (e) { console.warn(e); $('kside').innerHTML = '<div class="plate"><h2>Knowledge Map</h2><div class="in"><div class="banner warn">The map file did not load. Close this and try again.</div></div></div>'; return; } K = window.KMap; K.init($('kcv')); K.onChange = () => { kside(); app.refresh(true); }; }
    K.S = app.S; K.resize(); if (!K.sel) K.sel = app.S.active[0] || 'chem'; K.fit(true); K.focusDomain(D.NODE[K.sel].domain); kside(); K.draw(app.S, performance.now() / 1000); $('kcv').focus();
  }
  function kside() {
    const S = app.S, el = $('kside'); el.innerHTML = ''; const id = K.sel; if (!id) return; const n = D.NODE[id], k = S.know[id], cost = R.nodeCost(S, id), bl = R.nodeBlockers(S, id), on = S.active.indexOf(id) >= 0, need = R.USE_NEED[Math.min(3, k.lvl)];
    $('k-sub').textContent = !(S.d.labs > 0) && !S.active.length ? 'No laboratory yet: build one first, then everything here opens' : Math.round(S.d.kp) + ' KP per quarter, ' + R.slotsUsed(S) + ' of 3 nodes on' + (S.active.length > R.slotsUsed(S) ? ' (' + (S.active.length - R.slotsUsed(S)) + ' waiting for use)' : '');
    const b = h('div', null, h('p', null, n.note), UI.kv('Domain', n.domain), UI.kv('Understanding', D.UNDERSTANDING[k.lvl] + (k.lvl < 4 ? ' (next: ' + D.UNDERSTANDING[k.lvl + 1] + ')' : '')), k.lvl < 4 ? UI.kv('Knowledge', Math.floor(k.kp) + ' / ' + cost) : null, k.lvl < 4 ? UI.meter(k.kp / cost, 'want') : null,
      k.lvl < 4 && need ? UI.kv('Use', Math.min(Math.floor(k.use), need) + ' / ' + need + ' quarters', k.use >= need ? 'ok' : 'want') : null, n.req.length ? UI.kv('Needs', n.req.map((r) => D.NODE[r].name + ' ' + (S.know[r].lvl >= (k.lvl >= 2 ? 2 : 1) ? '' : '(missing)')).join(', ')) : null);
    // P1-10: say what the block means. A node that is switched on but blocked is PAUSED: it takes no Knowledge and resumes by itself when the missing thing exists.
    const real = bl.filter((x) => x !== 'Mastered');
    const needLab = real.some((x) => /lab/i.test(x)) && !(S.d.labs > 0);      // ROUND 8: the first look at the map was a wall of BLOCKED with no way out
    if (real.length && needLab && !on) b.appendChild(h('div', { class: 'banner warn' }, 'Nothing starts until a laboratory stands: select the Engineer, Build, Laboratory (about 3 quarters).', h('div', { class: 'btnrow' }, h('button', { class: 'primary', onclick: () => $('k-close').click() }, 'Close and build it'))));
    else if (real.length) b.appendChild(h('div', { class: 'banner warn' }, (on ? 'Paused: ' : 'Cannot start: ') + real.join('; ') + '.' + (on ? ' It takes no Knowledge until then and resumes by itself. Stop it to free the slot.' : '')));
    const use = D.USE && Object.entries(D.USE).filter(([imp, nodes]) => (Array.isArray(nodes) ? nodes : []).includes(id)).map(([imp]) => imp); if (use && use.length) b.appendChild(h('p', { class: 'hint' }, 'Rises with use: ' + use.join(', ') + ' in running order.'));
    b.appendChild(h('div', { class: 'btnrow' }, h('button', { 'data-g': 'research', class: on ? '' : 'primary', disabled: k.lvl >= 4 || (!on && (bl.length || R.slotsUsed(S) >= 3)), tip: k.lvl >= 4 ? 'Already mastered.' : on ? 'Switch this project off and free its slot.' : bl.length ? 'Cannot start: ' + bl.join('; ') + '.' : R.slotsUsed(S) >= 3 ? 'Three projects are already on. Stop one first.' : 'Switch this project on: it takes Knowledge each quarter.', onclick: () => { K.toggle(id); app.refresh(); } }, on ? 'Stop research' : R.slotsUsed(S) >= 3 ? 'Three already on' : 'Research')));
    el.appendChild(h('div', { class: 'plate' }, h('h2', null, n.name, h('em', null, ({ done: 'Mastered', use: 'Waits for use', active: 'Researching', paused: 'Paused', blocked: 'Blocked', locked: 'Locked', ready: 'Ready' })[K.status(S, id)] || '')), h('div', { class: 'in' }, b)));
    const act = h('div', null); for (const a of S.active) act.appendChild(h('div', { class: 'rowline', style: 'cursor:pointer', onclick: () => K.select(a) }, h('div', { class: 'grow' }, h('b', null, D.NODE[a].name), UI.meter(S.know[a].kp / R.nodeCost(S, a), 'want')))); if (!S.active.length) act.appendChild(h('p', { class: 'hint' }, 'Nothing switched on.'));
    el.appendChild(h('div', { class: 'plate' }, h('h2', null, 'Under way'), h('div', { class: 'in' }, act)));
  }
  async function openDesign() {
    closeSheets(); $('sheet-design').hidden = false; app.sheet = 'design';
    if (!X) { $('dside').innerHTML = '<div class="plate"><h2>Ark design</h2><div class="in"><p class="hint">Setting up the drafting table.</p></div></div>'; try { await need('designer.js'); } catch (e) { console.warn(e); $('dside').innerHTML = '<div class="plate"><h2>Ark design</h2><div class="in"><div class="banner warn">The drafting table did not load. Close this and try again.</div></div></div>'; return; } X = window.Designer; X.init($('dcv'), $('dside'), app); }
    X.resize(); X.build(app.S); X.dirty = true; X.draw(app.S); $('d-sub') && ($('d-sub').textContent = D.DRIVES[app.S.ark.drive].name);
  }
  function openSelect() { closeSheets(); $('sheet-select').hidden = false; app.sheet = 'select'; if (!app.S.sel) app.S.sel = R.defaultSel(app.S); drawSelect(); }
  let rosterCache = null;
  function drawSelect() {
    const S = app.S; const sel = S.sel = S.sel || R.defaultSel(S), res = R.selectionResult(S), st = R.shipStats(S);
    $('s-sub').textContent = res.cap ? res.total.toLocaleString('en') + ' of ' + res.cap.toLocaleString('en') + ' berths' : 'no berths yet';
    const left = $('sleft'), right = $('sright'); left.innerHTML = ''; right.innerHTML = '';
    if (!rosterCache || rosterCache.turn !== S.seed) rosterCache = { turn: S.seed, list: R.makeRoster(S) };
    const list = rosterCache.list.slice().sort((a, b) => (sel.vip.includes(b.id) ? 1 : 0) - (sel.vip.includes(a.id) ? 1 : 0) || b.skill - a.skill).slice(0, 80);
    for (const p of list) {
      const vip = sel.vip.includes(p.id), tally = h('div', { class: 'tally' + (vip ? ' on' : ''), style: '--strip:hsl(' + Wd.BLOCS[p.bloc].hue + ',45%,48%)', onclick: () => { R.toggleVip(S, p.id); drawSelect(); }, tip: vip ? 'Pinned: this person boards whatever the lottery says. ' + (touchy() ? 'Tap' : 'Click') + ' to unpin.' : '' + (touchy() ? 'Tap' : 'Click') + ' to pin: this person boards whatever the method says (up to 12).' },
        h('div', { class: 'face' }, UI.face(p.model, 'head', null, 'view', p.name)), vip ? h('i', { class: 'pin' }, 'PINNED') : null, h('div', null, h('b', null, p.name), h('span', null, p.job + ', ' + p.age), h('span', null, Wd.BLOCS[p.bloc].name), h('div', { class: 'bars' }, h('i', { style: '--w:' + Math.round(p.skill * 100) + '%' }), h('i', { style: '--w:' + Math.round(p.health * 100) + '%' }))));
      left.appendChild(tally);
    }
    if (!res.cap) right.appendChild(h('div', { class: 'nob' }, 'The Ark has no berths yet, so nobody can be chosen. Build the hull and the spin ring in Ark design; this sheet fills in as modules are lifted. You can still read the candidates and pin up to 12 now.'));
    const mode = h('div', { class: 'seg' }); for (const [m, name, tip] of [['lottery', 'Lottery', 'Everyone has the same chance. Fair, and the best for diversity.'], ['mixed', 'Mixed', 'Half by lottery, half by merit.'], ['merit', 'Merit', 'Skills and health decide. The ship runs best, the people trust you less.']]) mode.appendChild(h('button', { class: sel.mode === m ? 'on' : '', tip, onclick: () => { R.setMode(S, m); drawSelect(); } }, name));
    right.appendChild(h('div', { class: 'plate' }, h('h2', null, 'Method'), h('div', { class: 'in' }, mode)));
    const q = h('div', null); for (const b of R.coalitionBlocs(S)) { const n = sel.quota[b.i] || 0; q.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, Wd.BLOCS[b.i].name), h('small', null, Math.round(b.pop || Wd.BLOCS[b.i].pop) + ' million people')), h('button', { disabled: !res.cap, tip: res.cap ? 'One percent of the berths fewer' : 'The Ark has no berths yet', onclick: () => { R.setQuota(S, b.i, -Math.max(1, Math.round(res.cap * 0.01))); drawSelect(); } }, '\u2212'), h('b', null, n.toLocaleString('en')), h('button', { disabled: !res.cap, tip: res.cap ? 'One percent of the berths more' : 'The Ark has no berths yet', onclick: () => { R.setQuota(S, b.i, Math.max(1, Math.round(res.cap * 0.01))); drawSelect(); } }, '+'))); }
    if (!R.coalitionBlocs(S).length) q.appendChild(h('p', { class: 'hint' }, 'No nation stands with you yet.'));
    right.appendChild(h('div', { class: 'plate' }, h('h2', null, 'Seats by nation'), h('div', { class: 'in' }, q)));
    const rs = h('div', null, UI.kv('Chosen', res.total.toLocaleString('en') + ' / ' + res.cap.toLocaleString('en'), res.total > res.cap ? 'bad' : ''), UI.kv('Diversity', Math.round(res.diversity * 100) + '%', res.diversity < 0.4 ? 'bad' : 'ok'), UI.kv('Skills', Math.round(res.skills * 100) + '%'), UI.kv('Nations aboard', String(res.blocs)), UI.kv('Seats owed', res.owed.toLocaleString('en'), res.seatsOk ? 'ok' : 'bad'), UI.kv('Pinned', res.vip + ' of 12'));
    if (!res.seatsOk) rs.appendChild(h('div', { class: 'banner warn' }, 'Promised seats exceed what you have chosen. Nations that were promised seats will remember it.'));
    right.appendChild(h('div', { class: 'plate' }, h('h2', null, 'Result'), h('div', { class: 'in' }, rs)));
  }

  /* ---------- end of the part ---------- */
  function finish() {
    const S = app.S; if (app.over) return; app.over = true; app.running = false; clearSave();      // a finished game is not offered under Continue (the Manifest is stored separately)
    if (S.manifest) { try { Manifest.save(Manifest.fix(S.manifest)); } catch (e) { console.warn(e); } }
    const win = S.manifest && ['ark_full', 'ark_comp', 'shared'].includes(S.over) || S.over === 'stayer'; sfx(win ? 'win' : 'lose'); if (window.ESfx) ESfx.theme(null); { const g = $('guide'); if (g) g.hidden = true; }      // ROUND 5: the guide card used to sit on top of the end sheet when the tutorial was still running
    const titles = { ark_full: 'The Ark departs', ark_comp: 'The Ark departs, wounded', shared: 'A shared ship departs', stayer: 'The sky is turned', rival: 'The corporate ark leaves without you', collapse: 'The coalition falls apart' };
    setTimeout(() => {
      closeSheets(); $('sheet-event').hidden = true; $('end-title').textContent = (S.over === 'collapse' && /Boarding Day/.test(S.overText || '')) ? 'Boarding Day passes' : titles[S.over] || 'The end'; $('end-date').textContent = R.dateStr(S.turn);
      const body = $('end-body'); body.innerHTML = ''; body.appendChild(h('div', { class: 'banner ' + (win ? 'win' : 'lose') }, S.overText || ''));
      /* ROUND 5: the sheet opens with the run itself (what you played, how it ended, how close it was) so a win feels earned and a loss says how near it was */
      { const df = D.DIFF[S.diff] || D.DIFF.standard, rep = R.arkReport(S), pads = R.counts(S).pad || 0, left = S.deadline - S.turn;
        body.appendChild(UI.kv('Played', df.name + ', ' + df.years + ' years of warning, seed ' + S.seed));
        if (win && S.over !== 'stayer') body.appendChild(UI.kv('Departed', R.dateStr(S.turn) + (S.doomTurn > S.turn ? ', ' + (S.doomTurn - S.turn) + ' quarters before the first impact' : ', ' + (S.turn - S.doomTurn) + ' quarters after the first impact'), 'ok'));
        else if (!win) body.appendChild(UI.kv('Ark lifted', Math.round(rep.pct * 100) + ' percent' + (rep.eta != null && /Boarding Day/.test(S.overText || '') ? ', about ' + rep.eta + ' quarters of work left' : ''), rep.pct < 0.6 ? 'bad' : ''));
        if (!win) app.endPads = pads; }
      const c = R.counts(S); body.appendChild(UI.kv('Nations with you', String(R.coalitionBlocs(S).length)));
      body.appendChild(UI.kv('Built', Object.entries(c).map(([k, v]) => { const nm = D.IMPROVEMENTS[k].name.toLowerCase(); return v + ' ' + (v > 1 ? (/[^aeiou]y$/.test(nm) ? nm.slice(0, -1) + 'ies' : nm + 's') : nm); }).join(', ') || 'nothing'));
      body.appendChild(UI.kv('Impacts', S.stat.impacts + ' fell, ' + (S.stat.deflected || 0) + ' turned aside')); body.appendChild(UI.kv('People lost', Math.round(S.stat.popLost) + ' million'));
      if (S.manifest) {
        const m = S.manifest, earth = { saved: 'saved', scarred: 'scarred but alive', lost: 'lost' }[m.earth_status] || m.earth_status;
        body.appendChild(h('h3', { style: 'margin:10px 0 4px;font:700 15px var(--sign);letter-spacing:.08em' }, 'WHAT THE ARK CARRIES'));
        // ROUND3: this used to print "from part1" and a raw JSON dump; the plain lines are for the player, the JSON stays under a fold for the next part
        body.appendChild(UI.kv('People aboard', m.population.count.toLocaleString('en'))); body.appendChild(UI.kv('Genetic diversity', Math.round(m.genetic_diversity * 100) + '%', m.genetic_diversity < 0.4 ? 'bad' : 'ok'));
        body.appendChild(UI.kv('Drive', m.ship.drive)); body.appendChild(UI.kv('Trip', Math.round(m.ship.trip_years) + ' years at ' + (m.ship.cruise_c * 100).toFixed(1) + '% of light')); body.appendChild(UI.kv('Ship reliability', Math.round(m.ship.reliability * 100) + '%', m.ship.reliability < 0.7 ? 'bad' : 'ok'));
        body.appendChild(UI.kv('Trust among the people', Math.round(m.culture.trust) + ' of 100')); body.appendChild(UI.kv('Government', m.culture.governance)); body.appendChild(UI.kv('Earth behind you', earth));
        body.appendChild(h('p', { class: 'hint' }, 'Saved in this browser. Part II, The Passage, starts from exactly this ship and these people.'));
        body.appendChild(h('details', null, h('summary', { class: 'hint' }, 'Show the saved record (for the curious)'), h('pre', null, Manifest.toText(m))));
      }
      else {
        body.appendChild(h('p', null, 'No Ark flies. Nothing is carried on to Part II.'));
        /* Playtest fix: a lost game used to say only "not ready". It now says what was missing, so the next try knows where the time went. */
        if (/Boarding Day/.test(S.overText || '')) {
          const st = R.shipStats(S), names = (ids) => ids.map((m) => D.MODULES[m].name.toLowerCase()).join(', ');
          const notFit = st.missing.filter((m) => !S.ark.want[m]), notBuilt = st.missing.filter((m) => S.ark.want[m] && !(S.ark.mods[m] && S.ark.mods[m].stage === 'built'));
          const why = [];
          if (notFit.length) why.push('Never fitted in Ark design: ' + names(notFit) + '.');
          if (notBuilt.length) why.push('Fitted but not finished in orbit: ' + names(notBuilt) + '. Ore did not reach the pads fast enough: more convoys, earlier.');
          if (!why.length) why.push('The Ark was complete but not safe enough to board (reliability ' + Math.round(st.rel * 100) + ' percent).');
          body.appendChild(h('h3', { style: 'margin:10px 0 4px;font:700 15px var(--sign);letter-spacing:.08em' }, 'WHY IT WAS NOT READY'));
          for (const w of why) body.appendChild(h('p', null, w));
        }
      }
      if (!win && !S.manifest) {      // ROUND 5: what to change next time, read from the state only (no rule is touched)
        const tips = [], cn = R.counts(S), pads = cn.pad || 0, mines = cn.mine || 0;
        if (pads < 2) tips.push('You built ' + (pads ? 'one launch pad' : 'no launch pad') + '. Ore reaches orbit through the pads, so a second pad (and a third on Cruel) is the fastest way to lift more.');
        if (mines < 5) tips.push((mines ? 'Only ' + mines + ' mine' + (mines === 1 ? '' : 's') + ' stood.' : 'No mine stood.')+' Each missing ore needs its own mine, early; then Convoys on Auto carry it.');
        if (S.pc >= 30) tips.push('You ended with ' + Math.round(S.pc) + ' Political Capital unspent. Emergency production (Edicts, E) turns it into Industry.');
        if (S.ind >= 300) tips.push(Math.round(S.ind) + ' Industry sat unspent in the pool at the end.');
        if (S.stat.impacts > 3) tips.push(S.stat.impacts + ' impacts fell. Telescopes and the Knowledge Map decide how many are turned aside.');
        if (!tips.length) tips.push('Start the Ark earlier: open Ark design in the first quarters and keep the Next strip empty.');
        body.appendChild(h('h3', { style: 'margin:10px 0 4px;font:700 15px var(--sign);letter-spacing:.08em' }, 'NEXT TIME'));
        for (const t of tips.slice(0, 3)) body.appendChild(h('p', null, t));
      }
      const foot = $('end-foot'); foot.innerHTML = ''; const sm = !!(window.matchMedia && window.matchMedia('(max-height: 560px)').matches);      // short labels on a small screen so the four buttons stay on one row
      if (S.manifest) foot.appendChild(h('button', { class: 'primary', onclick: () => { location.href = '../passage/index.html'; } }, (sm ? 'On to Part II' : 'On to Part II: The Passage')));
      foot.appendChild(h('button', { class: S.manifest ? '' : 'primary', onclick: () => { clearSave(); app.over = false; $('sheet-end').hidden = true; newGame({ pkg: S.pkg, difficulty: S.diff, seed: S.seed }); } }, S.manifest ? (sm ? 'Same seed' : 'Same seed again') : (sm ? 'Try again' : 'Try this seed again')));
      foot.appendChild(h('button', { onclick: () => { clearSave(); location.reload(); } }, 'New game')); foot.appendChild(h('button', { onclick: () => { location.href = '../../index.html'; } }, sm ? 'Back' : 'Back to PROXIMA'));
      $('sheet-end').hidden = false; endPicture(win); app.endWin = win;
    }, 700);
  }
  app.finish = finish; app.startGame = (S, fresh) => startGame(S, fresh);       // exposed for the end-sheet check and tests
  /* P3-04: the end picture is painted here (no UI icons): the Earth under a thin atmosphere, and either the Ark under way (hull, spin ring, radiators, drive plume)
     or the planet as it was left (burn scars, a dust haze, no ship) */
  function drawArk(c, cx, cy, sc, ang) {
    c.save(); c.translate(cx, cy); c.rotate(ang); c.scale(sc, sc);
    let g = c.createRadialGradient(-128, 0, 4, -128, 0, 110); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.18, 'rgba(150,225,255,0.75)'); g.addColorStop(0.55, 'rgba(70,140,255,0.22)'); g.addColorStop(1, 'rgba(70,140,255,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(-150, 0, 150, 30, 0, 0, 6.2832); c.fill();
    const steel = (y0, y1) => { const q = c.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, '#e9eef8'); q.addColorStop(0.45, '#9aa6c0'); q.addColorStop(1, '#3a4160'); return q; };
    c.fillStyle = '#2a3048'; c.beginPath(); c.moveTo(-112, -9); c.lineTo(-92, -13); c.lineTo(-92, 13); c.lineTo(-112, 9); c.closePath(); c.fill();           // nozzle
    for (const sgn of [-1, 1]) { c.fillStyle = steel(0, 40 * sgn); c.beginPath(); c.moveTo(-84, 10 * sgn); c.lineTo(-48, 10 * sgn); c.lineTo(-58, 48 * sgn); c.lineTo(-92, 40 * sgn); c.closePath(); c.fill(); c.strokeStyle = 'rgba(10,12,22,.6)'; c.lineWidth = 1; for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(-84 + k * 8, 10 * sgn); c.lineTo(-92 + k * 8.5, 41 * sgn); c.stroke(); } }       // radiators
    c.fillStyle = steel(-16, 16); c.beginPath(); c.moveTo(-92, -15); c.lineTo(74, -15); c.quadraticCurveTo(100, -15, 106, 0); c.quadraticCurveTo(100, 15, 74, 15); c.lineTo(-92, 15); c.closePath(); c.fill();          // hull
    c.strokeStyle = 'rgba(10,12,22,.55)'; c.lineWidth = 1; for (const x of [-60, -28, 4, 36, 66]) { c.beginPath(); c.moveTo(x, -15); c.lineTo(x, 15); c.stroke(); }
    c.fillStyle = 'rgba(255,214,140,.9)'; for (let x = -54; x < 66; x += 9) c.fillRect(x, -3, 3, 2.5);                                                                // lit ports
    c.strokeStyle = 'rgba(210,222,245,.95)'; c.lineWidth = 3.4; c.beginPath(); c.ellipse(20, 0, 13, 50, 0, 0, 6.2832); c.stroke(); c.strokeStyle = 'rgba(40,48,80,.9)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(20, 0, 13, 50, 0, 0, 6.2832); c.stroke();      // spin ring
    c.fillStyle = '#566080'; c.beginPath(); c.ellipse(92, 0, 7, 26, 0, 0, 6.2832); c.fill(); c.strokeStyle = 'rgba(230,236,250,.5)'; c.lineWidth = 1; c.stroke();            // dust shield
    c.restore();
  }
  function endPicture(win) {
    const cv = $('end-pic'), S = app.S; { const r = cv.getBoundingClientRect(), dp = Math.min(2, window.devicePixelRatio || 1); if (r.width > 20 && r.height > 20) { cv.width = Math.round(r.width * dp); cv.height = Math.round(r.height * dp); } }       // P2-20: the picture fills its half of the full-screen sheet at its real size
    const c = cv.getContext('2d'), w = cv.width, hh = cv.height, K = Math.min(w / 520, hh / 420);
    c.fillStyle = '#03040a'; c.fillRect(0, 0, w, hh); let sd = 3;
    for (let i = 0; i < 380; i++) { sd = (sd * 16807) % 2147483647; const x = sd / 2147483647 * w; sd = (sd * 16807) % 2147483647; const y = sd / 2147483647 * hh; const a = 0.2 + (i % 5) * 0.14; c.fillStyle = 'rgba(230,235,245,' + a + ')'; const z = (i % 17 === 0 ? 2.2 : 1.3) * Math.max(1, K * 0.8); c.fillRect(x, y, z, z); }
    const px = w * 0.5, py = hh * 1.38, pr = Math.min(hh * 0.82, w * 0.62), eimg = app.boardImg || app.earthImg;
    c.save(); c.beginPath(); c.arc(px, py, pr, 0, 6.2832); c.clip();
    if (eimg) c.drawImage(eimg, px - pr * 2.6, py - pr * 1.0, pr * 5.2, pr * 2.6); else { c.fillStyle = '#16314f'; c.fillRect(0, 0, w, hh * 2); }
    const sh = c.createRadialGradient(px - pr * 0.35, py - pr * 0.6, pr * 0.2, px, py, pr * 1.05); sh.addColorStop(0, 'rgba(0,0,10,0)'); sh.addColorStop(1, 'rgba(0,0,12,0.78)'); c.fillStyle = sh; c.fillRect(0, 0, w, hh * 2);
    if (!win) {                                                                         // the Earth as it was left: burn scars, soot over the north, no lights
      c.fillStyle = 'rgba(50,30,18,0.5)'; c.fillRect(0, 0, w, hh * 2);
      for (let i = 0; i < 9; i++) { sd = (sd * 16807) % 2147483647; const x = px + (sd / 2147483647 - 0.5) * pr * 1.5; sd = (sd * 16807) % 2147483647; const y = py - pr * (0.15 + 0.7 * sd / 2147483647); const r = 14 + (i % 4) * 9; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,190,90,0.95)'); g.addColorStop(0.35, 'rgba(255,90,30,0.6)'); g.addColorStop(1, 'rgba(60,20,10,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
      const hz = c.createLinearGradient(0, py - pr, 0, py - pr * 0.3); hz.addColorStop(0, 'rgba(70,52,38,0.8)'); hz.addColorStop(1, 'rgba(70,52,38,0)'); c.fillStyle = hz; c.fillRect(0, 0, w, hh * 2);
    }
    c.restore();
    const at = c.createRadialGradient(px, py, pr * 0.98, px, py, pr * 1.07); at.addColorStop(0, win ? 'rgba(120,175,255,0.7)' : 'rgba(255,150,90,0.55)'); at.addColorStop(1, 'rgba(110,160,255,0)'); c.fillStyle = at; c.beginPath(); c.arc(px, py, pr * 1.07, 0, 6.2832); c.fill();
    if (win) drawArk(c, w * 0.52, hh * 0.3, 1.45 * Math.min(w / 520, hh / 420) * 1.15, -0.16);
    c.fillStyle = 'rgba(230,235,245,0.8)'; c.font = '700 ' + Math.round(12 * Math.max(1, K)) + 'px "Source Sans Pro", sans-serif'; c.letterSpacing = '2px'; c.textAlign = 'center'; c.fillText(win ? 'UNDER WAY' : 'EARTH, AFTER', w / 2, hh - 18 * Math.max(1, K)); c.letterSpacing = '0px';
  }

  /* ---------- title and menus ---------- */
  function showTitle() {
    if (window.ESfx) ESfx.theme('title'); document.body.classList.add('intro'); $('title').hidden = false; $('game').hidden = true; closeSheets(); $('sheet-end').hidden = true; $('sheet-event').hidden = true; setModeSafe('globe');
    const sv = loadSave(); { const sn = $('savenote'); sn.hidden = !app.lostSave; sn.textContent = app.lostSave ? 'An older or unreadable saved game was found and could not be opened. Quick start begins a new one.' : ''; } $('m-continue').hidden = !sv; if (sv) $('m-continue').textContent = 'Continue, ' + R.dateStr(sv.turn); $('m-new').hidden = false; $('m-new').classList.toggle('primary', !sv);       // one orange button: Continue when there is a save, else Quick start
    $('newbox').hidden = true;
  }
  function setModeSafe(m) { if (app.stage) setMode(m); else { document.body.classList.add('mode-flat'); } }
  function wireTitle() {
    // ROUND 9: Quick start begins at once (Standard, seed 7, the guide as the player last left it, on for a new player); More options opens the form that Quick start used to open
    $('m-more').onclick = () => { $('newbox').hidden = !$('newbox').hidden; $('m-more').setAttribute('aria-expanded', String(!$('newbox').hidden)); if (!$('newbox').hidden) $('m-go').scrollIntoView({ block: 'nearest' }); };
    $('m-new').onclick = () => {
      app.wantGuide = ExodusGuide.wanted();
      const go = () => { clearSave(); newGame({ pkg: 'standard', difficulty: 'standard', seed: 7 }); }, sv = loadSave();
      if (!sv) return go();
      Shell.sheet('Replace the saved game?', '<p>A game is saved (' + R.dateStr(sv.turn) + '). Quick start replaces it, and it cannot be brought back.</p><div class="btnrow" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button id="ng-no" class="primary">Keep my saved game</button><button id="ng-go">Replace it and begin</button></div>');
      $('ng-no').onclick = () => Shell.closeSheet(); $('ng-go').onclick = () => { Shell.closeSheet(); go(); };
    };
    const packs = $('packs'); packs.innerHTML = '';
    for (const id of Object.keys(D.PACKAGES)) { const p = D.PACKAGES[id]; const b = h('button', { class: id === pkgSel ? 'on' : '', 'data-id': id, onclick: () => { pkgSel = id; [...packs.children].forEach((c) => c.classList.toggle('on', c.dataset.id === id)); $('diffrow').hidden = !p.diffs; } }, p.name, h('small', null, p.blurb)); packs.appendChild(b); }
    const diffs = $('diffs'); diffs.innerHTML = ''; for (const id of Object.keys(D.DIFF)) { const d = D.DIFF[id]; diffs.appendChild(h('button', { class: id === diffSel ? 'on' : '', 'data-id': id, tip: d.years + ' years of warning' + (d.crisis ? '. Boarding Day comes ' + d.crisis.grace + ' quarters after the first impact. ' + d.crisis.list.length + ' scripted crises, each announced ' + d.crisis.lead + ' quarters ahead.' : ''), onclick: () => { diffSel = id; [...diffs.children].forEach((c) => c.classList.toggle('on', c.dataset.id === id)); diffNote(); } }, d.name, h('small', { class: 'yrs' }, d.years + ' yr'))); }
    function diffNote() { const d = D.DIFF[diffSel], n = $('diffnote'); if (n && d) n.textContent = d.blurb; }       // round 5: the tooltip never shows on a phone and nobody read it; the line under the row says what the choice means
    diffNote();
    $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 99999); };
    $('g-guide').checked = ExodusGuide.wanted(); $('m-more').addEventListener('click', () => { $('g-guide').checked = ExodusGuide.wanted(); });
    $('m-go').onclick = () => {
      app.wantGuide = $('g-guide').checked; ExodusGuide.setWanted(app.wantGuide);
      const go = () => { clearSave(); newGame({ pkg: pkgSel, difficulty: D.PACKAGES[pkgSel].diffs ? diffSel : undefined, seed: +$('seed').value || 7 }); }, sv = loadSave();
      if (!sv) return go();
      Shell.sheet('Replace the saved game?', '<p>A game is saved (' + R.dateStr(sv.turn) + '). Beginning a new one replaces it, and it cannot be brought back.</p><div class="btnrow" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button id="ng-no" class="primary">Keep my saved game</button><button id="ng-go">Replace it and begin</button></div>');      // P2-16: Begin used to overwrite the save without a word
      $('ng-no').onclick = () => Shell.closeSheet(); $('ng-go').onclick = () => { Shell.closeSheet(); go(); };
    };
    $('m-continue').onclick = () => { const S = loadSave(); if (S) startGame(S, false); };
    $('m-how').onclick = UI.how; $('m-credits').onclick = () => UI.credits(VERSION);
  }
  async function newGame(o) { const S = R.create(o); await ensureBoard(); startGame(S, true); }
  async function startGame(S, fresh) {
    await ensureBoard();
    app.S = S; app.over = false; app.running = false; app.mile = null; app.charterDone = null; app.seenLog = S.log.length; app.seenLaunch = S.launches.length; app.sel = { hex: -1, unit: -1 }; rosterCache = null;
    if (window.ESfx) ESfx.theme('exodus'); document.body.classList.remove('intro'); $('title').hidden = true; $('game').hidden = false; closeSheets(); document.body.classList.toggle('noside', touchy());
    R.derive(S); if (app.stage) G.sync(S, true); setMode('flat'); F.resize();
    const u = S.units[0]; const cap = Wd.BLOCS[S.blocs.findIndex((b) => b.status === 'coalition')].capHex;
    F.view.s = Math.max(F.minScale() * 2.6, 9); F.centerOn(u ? u.hex : cap, F.view.s); if (u) select(u.hex, u.id); else select(-1, -1);
    app.refresh(); F.dirty = true; persist(); if (F.ready) F.draw(S, performance.now() / 1000);      // P2-11: the first frame is painted now, not on the next animation frame
    // v0.81: the Briefing sheet and the First steps card are one thing now, the guide (tutorial.js); it starts on a new game unless it was skipped before (the new-game box has a tick)
    if (fresh) { delete S.tut; if (app.wantGuide !== false) ExodusGuide.start(); }
    ExodusGuide.render(); if (!S.tut) openPending();
    else openPending();
  }
  function menu() {
    const S0 = app.S;
    Shell.sheet('Menu', '<div style="display:flex;flex-direction:column;gap:8px"><button id="mn-save" class="primary">Save and continue</button><p class="hint" style="margin:0">The game also saves itself after every move. One save slot.</p><button id="mn-how">How to play</button><button id="mn-aq">Keeping city queues full: ' + (S0 && S0.autoQueue ? 'on' : 'off') + '</button><button id="mn-guide">' + (S0 && S0.tut ? 'Skip the tutorial' : 'Replay tutorial') + '</button><button id="mn-snd">Sound: ' + (window.ESfx && ESfx.on ? 'on' : 'off') + '</button><button id="mn-cred">Credits</button><button id="mn-title">Save and go to the start screen</button><button id="mn-back">Back to PROXIMA</button></div>');
    $('mn-save').onclick = () => { persist(); Shell.closeSheet(); }; $('mn-aq').onclick = () => { if (S0) { S0.autoQueue = !S0.autoQueue; if (S0.autoQueue) queueEmpty(S0); } Shell.closeSheet(); app.refresh(); app.say(S0 && S0.autoQueue ? 'Empty cities will queue the next building by themselves.' : 'City queues are yours to fill again.'); }; $('mn-how').onclick = () => { Shell.closeSheet(); setTimeout(UI.how, 20); }; $('mn-guide').onclick = () => { Shell.closeSheet(); if (S0 && S0.tut) ExodusGuide.skip(); else ExodusGuide.replay(); }; $('mn-snd').onclick = () => { if (window.ESfx) ESfx.toggle(); Shell.closeSheet(); app.say(window.ESfx && ESfx.on ? 'Sound on.' : 'Sound off.'); }; $('mn-cred').onclick = () => { Shell.closeSheet(); setTimeout(() => UI.credits(VERSION), 20); }; $('mn-title').onclick = () => { persist(); Shell.closeSheet(); showTitle(); }; $('mn-back').onclick = () => { persist(); location.href = '../../index.html'; };
  }

  /* ---------- wiring ---------- */
  // resizing clears a canvas: paint again in the same task so no empty frame is ever shown (P2-11)
  function drawNow() { if (app.S && F.ready && app.mode === 'flat' && !$('game').hidden) F.draw(app.S, performance.now() / 1000); }
  function wireGame() {
    document.querySelectorAll('#views button').forEach((b) => { b.onclick = () => setMode(b.dataset.view); });
    $('b-end').onclick = endTurn; $('b-next').onclick = () => app.nextUnit(); $('b-run').onclick = toggleRun; $('b-menu').onclick = menu;
    $('rd-ark').onclick = () => openDesign(); $('rd-ark').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); openDesign(); } };
    $('b-know').onclick = openKnow; $('b-design').onclick = openDesign; $('b-select').onclick = openSelect; $('b-edict').onclick = () => UI.edicts(app.S);
    $('k-close').onclick = closeSheets; $('d-close').onclick = closeSheets; $('s-close').onclick = closeSheets; $('ed-close').onclick = () => { $('sheet-edict').hidden = true; };
    $('todo-x').onclick = () => { app.todoHidden = true; $('todo').hidden = true; $('todo-pill').hidden = false; }; $('todo-pill').onclick = () => { app.todoHidden = false; todo(app.S); };
    $('b-side').onclick = () => { document.body.classList.toggle('noside'); sideInset(); F.dirty = true; };
    $('z-in').onclick = () => viewZoom(1.4); $('z-out').onclick = () => viewZoom(1 / 1.4); $('z-fit').onclick = viewFit; $('z-ctr').onclick = viewCentre;
    $('k-fit').onclick = () => K && K.fit(false); $('k-in').onclick = () => K && K.zoom(1.2); $('k-out').onclick = () => K && K.zoom(0.83);
    // legend for the Knowledge Map
    $('k-leg').innerHTML = '<span><i style="background:#3fe08f"></i>Researching</span><span><i style="background:#ff8a3c"></i>Waits for use</span><span><i style="background:#8ee6ff"></i>Understanding lamps</span><span><i style="background:#222840"></i>Locked</span><span><i style="background:#8a8a8a;height:3px"></i>Tab on a plate: needs another domain</span>';
    const mini = $('mini'); mini.addEventListener('pointerdown', (e) => { const r = mini.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * Wd.W, y = (e.clientY - r.top) / r.height * Wd.TOTAL_H; const hx = F.hexAt((x - F.view.cx) * F.view.s + F.w / 2, (y - F.view.cy) * F.view.s + F.h / 2); if (hx >= 0) { if (app.mode === 'globe') G.focus(hx, 2.2); F.centerOn(hx); } });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (F.ready) { F.resize(); drawNow(); } if (K && !$('sheet-know').hidden) { K.resize(); K.fit(true); } if (X && !$('sheet-design').hidden) X.resize(); }).observe($('world'));
    window.addEventListener('resize', () => { if (!$('sheet-end').hidden) endPicture(app.endWin); if (F.ready) { F.resize(); drawNow(); } if (K && !$('sheet-know').hidden) K.resize(); if (X && !$('sheet-design').hidden) X.resize(); });
  }
  /* ROUND 11: a touch screen has no right button. PRESS AND HOLD (about half a second, finger still) on a hex is the right click: it orders the selected unit there. TUNING: 520 ms, 10 px of slack.
     A short buzz (where the phone allows it) and a ping on the hex say it was taken; the finger's lift afterwards is not a second tap (drag.held). */
  let holdT = 0;
  function armHold(d, x0, y0, pick) {
    clearTimeout(holdT); if (!d.touch) return;
    holdT = setTimeout(() => {
      if (!app.S || d.moved > 10 || !app.sel || app.sel.unit < 0) return;
      const hx = pick(x0, y0); if (hx < 0) return; d.held = true; d.moved = 999; try { navigator.vibrate && navigator.vibrate(18); } catch (e) { /* none */ } clickHex(hx, true);
    }, 520);
  }
  function wireInput() {
    const cv = $('flat'); let drag = null, pinch = null, wasPinch = false; const pts = new Map(); const edge = app.edge = { on: false, x: 0, y: 0, since: 0 };
    cv.addEventListener('contextmenu', (e) => e.preventDefault()); $('stage3d').addEventListener('contextmenu', (e) => e.preventDefault());
    const two = () => { const a = [...pts.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
    cv.addEventListener('pointerdown', (e) => {
      F.vel = null; cv.focus(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button, touch: e.pointerType === 'touch' }; armHold(drag, e.clientX, e.clientY, (x, y) => { const r = cv.getBoundingClientRect(); return F.hexAt(x - r.left, y - r.top); }); }
      else if (pts.size === 2) { pinch = two(); wasPinch = true; if (drag) drag.moved = 999; clearTimeout(holdT); }
    });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinch) {                       // two fingers: pinch zooms about their midpoint, the midpoint drags the board
        const n = two(); F.pan(n.x - pinch.x, n.y - pinch.y); F.zt = null; F.zoomAt(n.x - r.left, n.y - r.top, n.d / pinch.d); if (n.d / pinch.d > 1.005) note('zoomIn'); else if (n.d / pinch.d < 0.995) note('zoomOut'); pinch = n; return;
      }
      if (drag && drag.btn === 0 && !drag.held) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > (drag.touch ? 10 : 5)) { F.pan(dx, dy); F.vel = null; cv.style.cursor = 'grabbing'; const now = performance.now(), dtm = Math.max(8, now - (drag.tl || now)); drag.tl = now; drag.vx = 0.7 * (drag.vx || 0) + 0.3 * (dx / dtm * 1000); drag.vy = 0.7 * (drag.vy || 0) + 0.3 * (dy / dtm * 1000); } return; }
      if (e.pointerType !== 'touch') { edge.x = e.clientX - r.left; edge.y = e.clientY - r.top; edge.on = !drag; }
      if (app.S && !drag && e.pointerType !== 'touch') hover(F.hexAt(e.clientX - r.left, e.clientY - r.top));
    });
    const up = (e) => {
      clearTimeout(holdT); const r = cv.getBoundingClientRect(); pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (pts.size === 0) { if (drag && !drag.held && drag.moved < (drag.touch ? 12 : 6) && !wasPinch && app.S && e.type === 'pointerup') clickHex(F.hexAt(e.clientX - r.left, e.clientY - r.top), drag.btn === 2); else if (drag && drag.moved >= 12 && !wasPinch && e.type === 'pointerup' && performance.now() - (drag.tl || 0) < 90 && Math.hypot(drag.vx || 0, drag.vy || 0) > 250) F.vel = { x: Math.max(-2600, Math.min(2600, drag.vx)), y: Math.max(-2600, Math.min(2600, drag.vy)) };   /* P2-05: a flick glides on */ drag = null; wasPinch = false; cv.style.cursor = 'default'; }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', (e) => { edge.on = false; if (!drag && e.pointerType !== 'touch') hover(-1); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), f = wheelF(e, 0.0016); F.zoomBy(e.clientX - r.left, e.clientY - r.top, f); if (f > 1.01) note('zoomIn'); else if (f < 0.99) note('zoomOut'); }, { passive: false });
    // globe and yard share the 3D canvas; the globe's own controls turn it by finger or mouse, the yard turns and zooms here
    const c3 = $('stage3d'); let d3 = null, pinch3 = null; const p3 = new Map();
    c3.addEventListener('pointerdown', (e) => { p3.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (p3.size === 1) { d3 = { x: e.clientX, y: e.clientY, moved: 0, btn: e.button, touch: e.pointerType === 'touch' }; if (app.mode === 'globe' && app.S && G.ready) armHold(d3, e.clientX, e.clientY, (x, y) => G.pick(x, y, c3.getBoundingClientRect())); } else { clearTimeout(holdT); if (d3) d3.moved = 999; const a = [...p3.values()]; pinch3 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; } });
    c3.addEventListener('pointermove', (e) => {
      if (p3.has(e.pointerId)) p3.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (p3.size >= 2 && pinch3 && app.mode === 'yard') { const a = [...p3.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; Y.zoom(pinch3 / d); pinch3 = d; return; }
      if (d3) { const dx = e.clientX - d3.x, dy = e.clientY - d3.y; d3.moved += Math.abs(dx) + Math.abs(dy); if (app.mode === 'yard' && d3.btn === 0 && p3.size < 2) { Y.drag(dx, dy); d3.x = e.clientX; d3.y = e.clientY; } return; }
      if (app.mode === 'globe' && app.S && G.ready && e.pointerType !== 'touch') hover(G.pick(e.clientX, e.clientY, c3.getBoundingClientRect()));
    });
    const up3 = (e) => { clearTimeout(holdT); p3.delete(e.pointerId); if (p3.size < 2) pinch3 = null; if (p3.size === 0) { if (d3 && !d3.held && d3.moved < (d3.touch ? 12 : 6) && e.type === 'pointerup' && app.mode === 'globe' && app.S && G.ready) clickHex(G.pick(e.clientX, e.clientY, c3.getBoundingClientRect()), d3.btn === 2); d3 = null; } };
    c3.addEventListener('pointerup', up3); c3.addEventListener('pointercancel', up3);
    c3.addEventListener('wheel', (e) => { if (app.mode === 'yard') { e.preventDefault(); Y.zoom(1 / wheelF(e, 0.0016)); } }, { passive: false });
    // a finger has no hover: a press and hold on anything with a tip (rail read-outs, buttons) shows it, a tap on a read-out too
    let hold = null;
    document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; const el = e.target.closest && e.target.closest('[data-tip]'); if (!el) return; clearTimeout(hold); hold = setTimeout(() => { const r = el.getBoundingClientRect(); Shell.showTip(el.getAttribute('data-tip'), r.left, r.bottom - 8, el); setTimeout(Shell.hideTip, 3600); }, 450); }, true);
    document.addEventListener('pointerup', () => clearTimeout(hold), true); document.addEventListener('pointermove', () => {}, true);
    document.addEventListener('click', (e) => { const el = e.target.closest && e.target.closest('.rail .read[data-tip]'); if (el && touchy()) { const r = el.getBoundingClientRect(); Shell.showTip(el.getAttribute('data-tip'), r.left, r.bottom, el); setTimeout(Shell.hideTip, 3600); } });
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail > 0 && !Shell.isSheetOpen()) setTimeout(() => b.blur(), 0); }, true);   // ROUND3: after a mouse click on a strip or rail button Space ends the turn again, instead of pressing that button a second time
    addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key;
    const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (!$('title').hidden || !app.S) return;
    if (k === 'Escape') { if (Shell.isSheetOpen()) return; if (app.moveMode || app.routeMode) { app.moveMode = false; app.routeMode = null; drawCtx(); bar(app.S); app.say('Order cancelled.'); e.preventDefault(); return; } if (!$('sheet-edict').hidden || app.sheet) { closeSheets(); e.preventDefault(); return; } if ($('sheet-event').hidden && $('sheet-end').hidden) menu(); return; }
    if (Shell.isSheetOpen() || !$('sheet-event').hidden || !$('sheet-end').hidden) { if (!$('sheet-event').hidden && /^[1-3]$/.test(k)) { const b = $('ev-opts').children[+k - 1]; if (b) b.click(); } return; }
    if (app.sheet === 'know' || app.sheet === 'design' || app.sheet === 'select') { if (k === 'k' || k === 'K' || k === 's' || k === 'S' || k === 'b' || k === 'B') closeSheets(); return; }
    const fast = e.shiftKey ? 3 : 1;
    switch (k) {
      case ' ': case 'Enter': if (tag === 'button' && !(e.target.closest && e.target.closest('#todo'))) return; e.preventDefault(); if (e.repeat) break; endTurn(); break;      // a held key ends one quarter, not thirty
      case 'n': case 'N': app.nextUnit(); break; case 'r': case 'R': toggleRun(); break;
      case 'm': case 'M': setMode('flat'); break; case 'g': case 'G': setMode('globe'); break; case 'y': case 'Y': setMode('yard'); break;
      case 'k': case 'K': openKnow(); break; case 's': case 'S': openDesign(); break; case 'b': case 'B': openSelect(); break; case 'e': case 'E': if (!$('sheet-edict').hidden) $('sheet-edict').hidden = true; else UI.edicts(app.S); break;
      case 'p': case 'P': document.body.classList.toggle('noside'); sideInset(); break;
      case '+': case '=': viewZoom(1.25); break; case '-': case '_': viewZoom(0.8); break;
      case 'f': case 'F': case '0': viewFit(); break; case 'c': case 'C': viewCentre(); break;
      case 'ArrowLeft': case 'a': case 'A': viewPan(60 * fast, 0); e.preventDefault(); break; case 'ArrowRight': case 'd': case 'D': viewPan(-60 * fast, 0); e.preventDefault(); break;
      case 'ArrowUp': case 'w': case 'W': viewPan(0, 60 * fast); e.preventDefault(); break; case 'ArrowDown': viewPan(0, -60 * fast); e.preventDefault(); break;
      case 'Home': if (app.sel.unit >= 0) app.focusHex(app.S.units.find((u) => u.id === app.sel.unit).hex); else app.say('Select a unit first: Home centres on it.'); break;
      default: break;
    }
  }

  /* ---------- P2-05: a flick glides on (inertia), and the pointer held at the board's edge scrolls it ---------- */
  const EDGE_PX = 14, EDGE_DWELL = 280, EDGE_SPEED = 780;      // TUNING: edge band in px, hold in ms before it scrolls, px per second at the very edge
  function panDrift(dt) {
    if (F.vel) { F.pan(F.vel.x * dt, F.vel.y * dt); const k = Math.exp(-dt * 4.2); F.vel.x *= k; F.vel.y *= k; if (Math.hypot(F.vel.x, F.vel.y) < 14) F.vel = null; }
    const e = app.edge; if (!e || !e.on || touchy() || Shell.isSheetOpen() || app.sheet || !$('sheet-event').hidden || !$('sheet-end').hidden) { if (e) e.since = 0; return; }
    let vx = 0, vy = 0; if (e.x < EDGE_PX) vx = (EDGE_PX - e.x) / EDGE_PX; else if (e.x > F.w - EDGE_PX) vx = -(e.x - (F.w - EDGE_PX)) / EDGE_PX; if (e.y < EDGE_PX) vy = (EDGE_PX - e.y) / EDGE_PX; else if (e.y > F.h - EDGE_PX) vy = -(e.y - (F.h - EDGE_PX)) / EDGE_PX;
    if (!vx && !vy) { e.since = 0; return; } const now = performance.now(); if (!e.since) e.since = now; if (now - e.since < EDGE_DWELL) return;
    F.pan(Math.max(-1, Math.min(1, vx)) * EDGE_SPEED * dt, Math.max(-1, Math.min(1, vy)) * EDGE_SPEED * dt);
  }

  /* ---------- frame ---------- */
  function tick(t) {
    requestAnimationFrame(tick); const dt = (t - lastT) / 1000; lastT = t; frames++; if (t - fpsT > 1000) { window.__fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; }
    if (document.hidden) return; if (F.zt) F.stepZoom(Math.min(0.1, dt));
    if (app.mode === 'flat' && F.ready) panDrift(Math.min(0.05, dt));
    const S = app.S, vis = !$('game').hidden;
    if (vis && S && F.ready && app.mode === 'flat') { const live = F.anims.length || (S.impacts && R.forecast(S).length); if (F.dirty || live) F.draw(S, t / 1000); }
    if (!vis && !$('title').hidden && app.mode === 'flat') { /* title shows the globe; nothing to draw */ }
    if (K && !$('sheet-know').hidden && K.dirty) K.draw(S, t / 1000);
    if (X && !$('sheet-design').hidden && X.dirty) X.draw(S);
  }
  let booted = false; const go = () => { if (!booted) { booted = true; boot(); } };
  window.addEventListener('DOMContentLoaded', go); if (document.readyState !== 'loading') go();
})();
