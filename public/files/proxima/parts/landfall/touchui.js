/* PROXIMA III: Landfall, the touch interface (round 16). Runs only when index.html has put html.lfm on the page (a phone or a tablet; ?lfm on a computer for testing).
   It does not change a rule and it does not redraw a panel: it takes the elements main.js already fills (the panels, the readouts, the speed buttons, the map strips) and puts them where a thumb can
   reach them:
     - a top bar with the five numbers that matter (funds, people, power, water, beds), speed buttons, and a fold arrow; a tap on the numbers opens the detail sheet
     - a bottom tool tray of big category buttons (Roads, Zones, Build, Plans, Inspect, Bulldoze, Town; on the planet: Towns, Found, Goal, Works, Terraform, World, Menu) that pulls up a sheet
     - the sheet is #side itself (the old side panel), one tab at a time, never more than 70% of the height upright and never more than half the width sideways, so the map is always in view
     - a dock over the tray for the confirm bar (Build / Cancel), the tool strip (Draw | Move, Done), the Next line, the lesson card
     - Undo and Redo at the left edge, the camera buttons at the right edge
     - long press shows a button's help (there is no hover), a tap on a readout shows its note, words written for a mouse and keys are said for a finger (tw())
   The gestures themselves (one finger moves the view, a tap stages a building, a drag draws, a long press reads a tile, two fingers move, turn and zoom) are in main.js, next to the mouse ones.
   Constants: TUNING unless said. */
(function () {
  'use strict';
  const root = document.documentElement;
  if (!root.classList.contains('lfm')) return;
  const L = window.__landfall, U = L && L.ui;
  if (!U) { console.error('touchui: main.js has not published its interface'); return; }
  const $ = (id) => document.getElementById(id);
  const SHEET_FRAC = { min: 0.3, def: 0.46, max: 0.7 };      // TUNING: sheet height as a share of the window, upright (it is a drawer at the right, half the width at most, when sideways)
  const TIP_MS = 520, TIP_SHOW = 5000;                      // TUNING: a finger held still on a button this long shows its help for 5 s
  const mk = (tag, cls, html, id) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (id) e.id = id; return e; };
  const svg = (d, extra) => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra || ''}>${d}</svg>`;
  const IC = {
    undo: svg('<path d="M8 4 3.5 8.5 8 13"/><path d="M4 8.5h9.5a6 6 0 0 1 0 12H9"/>'),
    redo: svg('<path d="M16 4l4.5 4.5L16 13"/><path d="M20 8.5h-9.5a6 6 0 0 0 0 12H15"/>'),
    globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>'),
    town: svg('<path d="M3 20.5V11l5.5-4.5L14 11v9.5zM14 20.5v-7l3.5-3 3.5 3v7M3 20.5h18"/>'),
    fold: svg('<path d="M6 14.5l6-6 6 6"/>'),
    look: svg('<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5l6 6"/>'),
    menu: svg('<circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/>'),
    found: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M7.5 12h9"/>'),
    goal: svg('<path d="M6 21V4M6 5h11l-2.5 4 2.5 4H6"/>'),
    works: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
    terra: svg('<path d="M4 18c0-8 6-13 16-13 0 8-5 14-13 14"/><path d="M4 20c3-5 6-8 10-10"/>'),
    world: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17"/>'),
    towns: svg('<path d="M2.5 19.5v-6l4-3.5 4 3.5v6zM12 19.5v-9l4-3.5 5.5 4.5v8zM2.5 19.5h19"/>'),
    plans: svg('<path d="M4 4h16v16H4zM4 10h16M10 4v16"/>'),
  };

  /* ---------- words written for a mouse and keys, said for a finger ---------- */
  const SWAPS = [
    [/ ?\((?:Ctrl\+Z|Space|Tab|Esc|Home|[A-Z0-9.]|\+ or wheel|- or wheel|\+ or -|Y)\)/g, ''],
    [/at the top of the map/g, 'at the left of the map'],
    [/Esc(?:ape)? puts the tool away\./g, 'Done puts the tool away.'],
    [/Esc cancels\./g, 'Cancel stops it.'],
    [/Escape or Cancel keeps/g, 'Cancel keeps'],
    [/Press Escape to go on\. V opens it again\./g, 'Tap Close to go on.'],
    [/ ?Keys: [^.]*\./g, ''],
    [/\bClick\b/g, 'Tap'], [/\bclick(s|ed|ing)?\b/g, 'tap$1'], [/\bPress\b/g, 'Tap'], [/\bpress\b/g, 'tap'],
    [/\bRest the mouse on\b/g, 'Tap'], [/\bHover over\b/g, 'Tap'],
  ];
  const tw = (s) => { if (!s) return s; let o = s; for (const [a, b] of SWAPS) o = o.replace(a, b); return o; };
  window.TouchWords = tw;
  function wordsIn(node) {
    if (node.nodeType === 3) { const t = tw(node.nodeValue); if (t !== node.nodeValue) node.nodeValue = t; return; }
    if (node.nodeType !== 1 || /^(SCRIPT|STYLE|CANVAS|SVG|KBD)$/i.test(node.tagName)) return;
    for (let c = node.firstChild; c; c = c.nextSibling) wordsIn(c);
  }
  new MutationObserver((list) => {
    for (const m of list) { if (m.type === 'characterData') wordsIn(m.target); else for (const n of m.addedNodes) wordsIn(n); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  /* ---------- the parts ---------- */
  const game = $('game'), side = $('side'), mapbox = $('mapbox');
  const top = mk('div', null, null, 'lf-top'), bar = mk('div', null, null, 'lf-bar'), notes = mk('div', null, null, 'lf-notes');
  const left = mk('div', null, null, 'lf-left'), dock = mk('div', null, null, 'lf-dock'), tray = mk('nav', null, null, 'lf-tray');
  tray.setAttribute('aria-label', 'Tools');
  const btn = (id, cls, label, html) => { const b = mk('button', cls, html || '', id); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };

  // top bar
  const bGlobe = btn('lf-globe', 'lf-tbtn', 'Switch between the planet and the town', IC.globe + '<span>Planet</span>');
  const bStats = btn('lf-stats', 'lf-stats', 'Status and details', '');
  const time = mk('div', null, null, 'lf-time');
  const bFold = btn('lf-fold', 'lf-tbtn lf-sq', 'Fold the top bar', IC.fold);
  bFold.setAttribute('aria-expanded', 'true');
  const bPP0 = btn('lf-pp', 'lf-tbtn lf-sq', 'Pause or play', '<i class="ic ic-pause"></i>');
  bar.append(bGlobe, bStats, bPP0, time, bFold); top.append(bar, notes);
  const STAT_KEYS = ['a', 'b', 'c', 'd', 'e'];
  bStats.innerHTML = STAT_KEYS.map((k) => `<span class="lf-st" data-k="${k}"><small></small><b></b></span>`).join('');
  const stat = {}; bStats.querySelectorAll('.lf-st').forEach((e) => { stat[e.dataset.k] = { root: e, label: e.querySelector('small'), val: e.querySelector('b') }; });

  // left edge: undo, redo
  const bUndo = btn('lf-undo', 'lf-fab', 'Undo the last build', IC.undo + '<span>Undo</span>'), bRedo = btn('lf-redo', 'lf-fab', 'Redo', IC.redo + '<span>Redo</span>');
  left.append(bUndo, bRedo);

  // map: everything lives over it
  game.append(top, left, dock, tray, $('camkeys'));

  // the hud (name, clock, alert chips) and the three message boxes ride in the notes under the top bar
  notes.append($('hud'), $('toast'), $('advice'), $('revstrip'));
  { const pq = $('plaque'); ['h-follow', 'h-undo', 'h-light'].forEach((id) => { const b = $(id); if (b) b.setAttribute('data-moved', '1'); }); if (pq) pq.setAttribute('aria-hidden', 'false'); }
  // the dock: lesson card, found strip, tool strip and Next line, confirm bar, map legend
  dock.append($('coach'), $('foundnag'), $('mapstrip'), $('confirm'), $('legend'));
  // speed buttons and +1 mo go in the top bar
  time.append($('speeds'), $('b-step'));
  const bPP = bPP0;

  // tool strip extras: Draw | Move and Done
  const ms = $('ms-tool');
  const bDraw = btn('lf-draw', 'lf-seg', 'Drawing or moving the view', '<span>Draw</span>'), bDone = btn('lf-done', 'lf-seg lf-done', 'Put the tool away', '<span>Done</span>');
  ms.append(bDraw, bDone);

  // the status plate (the old rail readouts), the maps plate (map buttons and legend), the menu plate
  const sPlate = mk('div', 'plate lf-p', '<div class="in"><div class="lf-reads"></div></div>', 'lf-statusplate');
  const mPlate = mk('div', 'plate lf-p', '<div class="in"></div>', 'lf-mapsplate');
  const nPlate = mk('div', 'plate lf-p', '<div class="in lf-menu"></div>', 'lf-menuplate');
  side.insertBefore(nPlate, side.firstChild); side.insertBefore(mPlate, nPlate); side.insertBefore(sPlate, mPlate);
  const reads = sPlate.querySelector('.lf-reads');
  game.querySelectorAll('.rail .read').forEach((e) => reads.append(e));
  { const mi = mPlate.querySelector('.in'); mi.append($('overlays')); const lg = mk('div', 'lf-legend2'); mi.append(lg); mPlate.lg = lg; }
  { const mi = nPlate.querySelector('.in'); const names = { 'b-sound': 'Sound', 'b-save': 'Save', 'b-guide': 'Tutorial', 'h-follow': 'Follow', 'h-light': 'Light', 'b-menu': 'Main menu' };
    for (const id of ['b-sound', 'b-save', 'b-guide', 'h-follow', 'h-light']) { const b = $(id); if (b) mi.append(b); }
    const how = btn('lf-how', null, null, 'How to play'); how.onclick = () => U.howto(); mi.append(how);
    const bm = $('b-menu'); if (bm) mi.append(bm); }
  { const rail = game.querySelector('.rail'); if (rail) rail.hidden = true; const ctl = game.querySelector('.controls'); if (ctl) { ctl.querySelectorAll('#b-panel').forEach((e) => e.remove()); } }

  /* ---------- the sheet: #side, one tab at a time ---------- */
  const head = mk('div', null, '<div class="lf-grab" aria-hidden="true"><i></i></div><div class="lf-shrow"><h2 id="lf-shtitle"></h2><div class="lf-tabs" role="tablist" aria-label="Sections"></div><button type="button" id="lf-shx" class="lf-sq" aria-label="Close this sheet">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button></div>', 'lf-sh');
  side.insertBefore(head, side.firstChild);
  const tabsBox = head.querySelector('.lf-tabs'), titleEl = $('lf-shtitle');
  const plates = {};
  const plate = (h) => { if (plates[h]) return plates[h]; for (const e of side.querySelectorAll('#town-panels > .plate, #town-panels > .paper, #planet-panels > .plate, #planet-panels > .paper')) { const h2 = e.querySelector(':scope > h2'); if (h2 && h2.textContent.trim().startsWith(h)) return (plates[h] = e); } return null; };
  const P = (...hs) => () => hs.map((h) => (h[0] === '#' ? $(h.slice(1)) : plate(h))).filter(Boolean);
  const TABS = {
    status: { id: 'status', label: 'Status', nodes: P('#banner', '#nowplate', '#lf-statusplate', 'Town', 'The goal') },
    advisors: { id: 'advisors', label: 'Advisors', nodes: P('Advisors') },
    budget: { id: 'budget', label: 'Budget', nodes: P('Budget') },
    unrest: { id: 'unrest', label: 'Unrest', nodes: P('#unrestplate') },
    maps: { id: 'maps', label: 'Maps', nodes: P('#lf-mapsplate') },
    tlog: { id: 'tlog', label: 'Log', nodes: P('Town log') },
    menu: { id: 'menu', label: 'Menu', nodes: P('#lf-menuplate') },
    towns: { id: 'towns', label: 'Towns', nodes: P('#banner', '#nowplate', 'Settlements') },
    goal: { id: 'goal', label: 'Goal', nodes: P('The goal') },
    works: { id: 'works', label: 'Great works', nodes: P('#worksplate') },
    trade: { id: 'trade', label: 'Trade', nodes: P('#tradeplate') },
    programs: { id: 'programs', label: 'Programs', nodes: P('#programsplate') },
    shield: { id: 'shield', label: 'Shield', nodes: P('Magnetic shield') },
    survey: { id: 'survey', label: 'Survey', nodes: P('What we know') },
    air: { id: 'air', label: 'Air & water', nodes: P('Air & water') },
    climate: { id: 'climate', label: 'Climate', nodes: P('Climate & radiation') },
    charts: { id: 'charts', label: 'Charts', nodes: P('Temperature, substellar', 'People and climate') },
    plog: { id: 'plog', label: 'Log', nodes: P('Station log') },
  };
  const BUILD = { roads: [0], zones: [1], util: [2], serv: [3], plans: [4] };
  const SHEETS = {
    roads: { title: 'Roads, power lines, pipes', build: [0], tabs: [] },
    zones: { title: 'Zones', build: [1], tabs: [] },
    build: { title: 'Build', build: null, tabs: [{ id: 'util', label: 'Power, water, air', build: [2] }, { id: 'serv', label: 'Services', build: [3] }] },
    plans: { title: 'Plans and blueprints', build: [4], tabs: [] },
    inspect: { title: 'Looking at', tabs: [{ id: 'inspect', label: 'Tile', nodes: P('#inspect-plate') }] },
    town: { title: 'Town', tabs: ['status', 'advisors', 'budget', 'unrest', 'maps', 'tlog', 'menu'].map((k) => TABS[k]) },
    info: { title: 'World', tabs: ['status', 'maps', 'plog', 'menu'].map((k) => TABS[k]) },
    towns: { title: 'Towns', tabs: [TABS.towns] },
    goal: { title: 'The goal', tabs: [TABS.goal] },
    works: { title: 'Great works', tabs: [TABS.works, TABS.trade] },
    terra: { title: 'Terraform', tabs: [TABS.programs, TABS.shield, TABS.survey] },
    world: { title: 'The world', tabs: [TABS.air, TABS.climate, TABS.charts, TABS.maps, TABS.plog] },
  };
  let cur = null;                                           // { sheet, tab }
  const isOpen = () => root.classList.contains('lf-sheet');
  let shH = 0;                                              // upright sheet height in px (0 = default)
  const port = () => window.innerHeight > window.innerWidth;
  function sheetHeight() { const H = window.innerHeight; const h = shH || Math.round(H * SHEET_FRAC.def); return Math.max(Math.round(H * SHEET_FRAC.min), Math.min(Math.round(H * SHEET_FRAC.max), h)); }
  function applyH() { root.style.setProperty('--lf-sh', sheetHeight() + 'px'); }
  function hideAll() {
    side.querySelectorAll(':scope > #banner, :scope > #nowplate, :scope > .lf-p, :scope > #coach').forEach((e) => e.classList.add('lf-hide'));
    side.querySelectorAll('#town-panels > *, #planet-panels > *').forEach((e) => e.classList.add('lf-hide'));
  }
  function render() {
    if (!cur) return; const S = SHEETS[cur.sheet]; hideAll();
    titleEl.textContent = S.title; tabsBox.innerHTML = '';
    const tabs = S.tabs || [];
    tabs.forEach((t) => { const b = mk('button', 'lf-tab' + (t.id === cur.tab ? ' on' : ''), t.label); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t.id === cur.tab)); b.dataset.tab = t.id; b.onclick = () => { cur.tab = t.id; render(); side.scrollTop = 0; }; tabsBox.append(b); });
    head.classList.toggle('lf-notabs', tabs.length < 2);
    { const on = tabsBox.querySelector('.on'); if (on) tabsBox.scrollLeft = Math.max(0, on.offsetLeft - (tabsBox.clientWidth - on.offsetWidth) / 2); }       // the chosen tab is never half cut off
    const t = tabs.find((q) => q.id === cur.tab) || tabs[0];
    const bp = plate('Build'), tools = $('tools');
    const groups = t && t.build ? t.build : S.build;
    if (groups) {
      if (bp) bp.classList.remove('lf-hide');
      [...tools.children].forEach((g, i) => g.classList.toggle('lf-hide', !groups.includes(i)));
    } else if (t && t.nodes) t.nodes().forEach((e) => e.classList.remove('lf-hide'));
    if (cur.sheet === 'inspect') { const ip = $('inspect-plate'); if (ip) ip.classList.remove('lf-hide'); }
    side.dataset.lfNow = t && t.nodes && !groups && t.nodes().some((e) => e.id === 'nowplate' || e.id === 'banner') ? '1' : '';      // main.js resets the class of these two, so CSS hides them unless the tab wants them
    root.dataset.lfSheet = cur.sheet; syncGlow(); layout();
  }
  function open(sheet, tab) {
    if (!SHEETS[sheet]) return;
    const S = SHEETS[sheet]; cur = { sheet, tab: tab || (S.tabs[0] && S.tabs[0].id) || '' };
    if (U.pending) U.cancelPending();
    root.classList.add('lf-sheet'); applyH(); render(); side.scrollTop = 0; update();
  }
  function close() { if (!isOpen()) return; root.classList.remove('lf-sheet'); delete root.dataset.lfSheet; cur = null; update(); layout(); window.dispatchEvent(new Event('resize')); fitStage(); }
  $('lf-shx').onclick = close;
  const toggleSheet = (sheet, tab) => { if (isOpen() && cur && cur.sheet === sheet && (!tab || cur.tab === tab)) close(); else open(sheet, tab); };

  // drag the grab bar (upright): taller or shorter; pull it right down to close it
  { let g = null;
    head.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !port()) return; g = { y: e.clientY, h: sheetHeight() }; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', (e) => { if (!g) return; shH = g.h + (g.y - e.clientY); root.style.setProperty('--lf-sh', Math.max(60, Math.min(Math.round(innerHeight * SHEET_FRAC.max), shH)) + 'px'); g.moved = true; });
    const end = (e) => { if (!g) return; const low = shH < innerHeight * (SHEET_FRAC.min - 0.08); g = null; if (low) { shH = 0; close(); } else { applyH(); } };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end); }

  /* ---------- the tray ---------- */
  const ICON_CANVAS = (name) => { const c = mk('canvas'); c.width = 56; c.height = 48; try { U.icon(c.getContext('2d'), name, 56, 48, '#e6ebf5'); } catch (e) { /* none */ } return c; };
  let trayMode = '';
  function tbtn(id, label, ico, act, tip) {
    const b = mk('button', 'lf-tb'); b.type = 'button'; b.dataset.id = id; b.setAttribute('aria-label', label); if (tip) b.dataset.tip = tip;
    const i = mk('span', 'lf-ico'); if (typeof ico === 'string') i.innerHTML = ico; else i.append(ico); b.append(i, mk('span', 'lf-lbl', label)); b.onclick = act; return b;
  }
  function buildTray(mode) {
    if (trayMode === mode) return; trayMode = mode; tray.innerHTML = '';
    if (mode === 'town') {
      tray.append(
        tbtn('roads', 'Roads', ICON_CANVAS('road'), () => toggleSheet('roads'), 'Roads, power lines and pipes'),
        tbtn('zones', 'Zones', ICON_CANVAS('z1'), () => toggleSheet('zones'), 'Zones: homes, farms, industry, labs, shops'),
        tbtn('build', 'Build', ICON_CANVAS('reactor'), () => toggleSheet('build'), 'Power, water and air plants, domes, clinics, schools, shelters'),
        tbtn('plans', 'Plans', ICON_CANVAS('stamp'), () => toggleSheet('plans'), 'Plan this town, ready-made quarters, copy and stamp'),
        tbtn('look', 'Inspect', IC.look, () => { close(); U.setTool(U.tool === 'look' ? null : 'look'); if (U.tool === 'look') note('Inspect: tap a tile to read it.'); }, 'Tap a tile to read it. A long press does the same with any tool.'),
        tbtn('doze', 'Demolish', ICON_CANVAS('dozer'), () => { close(); U.setTool(U.tool === 'dozer' ? null : 'dozer'); }, 'Drag over what to clear, then press Build'),
        tbtn('town', 'Town', IC.town, () => toggleSheet('town'), 'Status, advisors, budget, unrest, maps, menu'));
    } else {
      tray.append(
        tbtn('towns', 'Towns', IC.towns, () => toggleSheet('towns'), 'Your settlements'),
        tbtn('found', 'Found', IC.found, () => { close(); U.setFound(!U.foundMode); }, 'Found a settlement: tap a place on the land, then Found'),
        tbtn('goal', 'Goal', IC.goal, () => toggleSheet('goal'), 'The goal and the forecast'),
        tbtn('works', 'Works', IC.works, () => toggleSheet('works'), 'Great works and trade'),
        tbtn('terra', 'Terraform', IC.terra, () => toggleSheet('terra'), 'Programs, shield, survey'),
        tbtn('world', 'World', IC.world, () => toggleSheet('world'), 'Air, climate, charts, maps'),
        tbtn('menu', 'Menu', IC.menu, () => toggleSheet('info', 'menu'), 'Sound, save, tutorial, how to play, main menu'));
    }
    const tH = () => tray.offsetHeight; requestAnimationFrame(layout); void tH;
  }
  const trayBtn = (id) => tray.querySelector(`[data-id="${id}"]`);
  function note(msg) { const t = $('toast'); if (t) { t.textContent = msg; t.className = 'toast'; t.hidden = false; setTimeout(() => { if (t.textContent === msg) t.hidden = true; }, 3500); } }

  /* ---------- the glow: a lit button inside a closed sheet lights the tray button that opens it (and the tab) ---------- */
  function ownerOf(e) {
    const g = e.closest('#tools .toolgroup');
    if (g) { const i = [...$('tools').children].indexOf(g); return { tray: i === 0 ? 'roads' : i === 1 ? 'zones' : i === 4 ? 'plans' : 'build', tab: i === 2 ? 'util' : i === 3 ? 'serv' : '' }; }
    if (e.closest('#modes')) return { tray: 'globe' };
    const tabNode = (k) => { const t = TABS[k]; return t && t.nodes().some((n) => n.contains(e)); };
    for (const k of ['status', 'advisors', 'budget', 'unrest', 'maps', 'tlog', 'menu', 'towns', 'goal', 'works', 'trade', 'programs', 'shield', 'survey', 'air', 'climate', 'charts', 'plog']) if (tabNode(k)) {
      const planet = ['towns', 'goal', 'works', 'trade', 'programs', 'shield', 'survey', 'air', 'climate', 'charts', 'plog'].includes(k), tr = planet ? { towns: 'towns', goal: 'goal', works: 'works', trade: 'works', programs: 'terra', shield: 'terra', survey: 'terra', air: 'world', climate: 'world', charts: 'world', plog: 'world' }[k] : (k === 'menu' && trayMode === 'planet') ? 'menu' : 'town';
      return { tray: tr, tab: k };
    }
    return null;
  }
  let guidedEls = [];
  function syncGlow() {
    document.querySelectorAll('.lf-glow').forEach((e) => e.classList.remove('lf-glow'));
    for (const e of guidedEls) {
      if (!e.isConnected) continue;
      const vis = e.offsetParent !== null && !e.closest('.lf-hide');
      if (vis) continue;
      const o = ownerOf(e); if (!o) continue;
      const b = o.tray === 'globe' ? bGlobe : trayBtn(o.tray); if (b) b.classList.add('lf-glow');
      if (isOpen() && cur && o.tab && o.tray && (SHEETS[cur.sheet].tabs || []).some((t) => t.id === o.tab) && cur.tab !== o.tab) { const tb = tabsBox.querySelector(`[data-tab="${o.tab}"]`); if (tb) tb.classList.add('lf-glow'); }
    }
  }

  /* ---------- numbers and states, every UI tick ---------- */
  const k = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k' : Math.round(n).toLocaleString('en-US'));
  const set = (key, label, val, cls) => { const s = stat[key]; if (s.label.textContent !== label) s.label.textContent = label; if (s.val.textContent !== val) s.val.textContent = val; const c = 'lf-st' + (cls ? ' ' + cls : ''); if (s.root.className !== c) s.root.className = c; };
  const pc = (v) => Math.round(v * 100) + '%';
  let lastSig = '';
  function update() {
    const S = U.S(), W = U.W(); if (!S || game.hidden) return;
    const K = S.colony, town = L.mode === 'town' && W;
    buildTray(town ? 'town' : 'planet');
    root.classList.toggle('lf-town', !!town); root.classList.toggle('lf-planet', !town);
    bGlobe.querySelector('span').textContent = town ? 'Planet' : 'Town'; bGlobe.setAttribute('aria-label', town ? 'Show the planet' : 'Show the town');
    bGlobe.innerHTML = (town ? IC.globe : IC.town) + '<span>' + (town ? 'Planet' : 'Town') + '</span>';
    if (town) {
      const pw = W.power.dem ? W.power.ratio : 1, wt = W.waterN.dem ? W.waterN.ratio : 1, bd = W.pop / Math.max(1, W.beds);
      set('a', 'Funds', k(K.bank.funds), K.bank.funds < 100 ? 'bad' : K.bank.funds < 400 ? 'want' : '');
      set('b', 'People', k(W.pop), '');
      set('c', 'Power', pc(pw), pw < 0.8 ? 'bad' : pw < 0.95 ? 'want' : '');
      set('d', 'Water', pc(wt), wt < 0.8 ? 'bad' : wt < 0.95 ? 'want' : '');
      set('e', 'Beds', pc(bd), bd > 1.02 ? 'bad' : bd > 0.88 ? 'want' : '');
    } else if (K) {
      set('a', 'Year', String(S.year), '');
      set('b', 'Funds', k(K.bank.funds), K.bank.funds < 100 ? 'bad' : '');
      set('c', 'Industry', k(S.ip), '');
      set('d', 'People', k(K.pop), '');
      set('e', 'Land', (K.colonised * 100).toFixed(1) + '%', '');
    }
    const sp = U.speed; bPP.innerHTML = `<i class="ic ${sp ? 'ic-pause' : 'ic-play'}"></i>`; bPP.setAttribute('aria-label', sp ? 'Pause' : 'Play');
    bUndo.disabled = !U.canUndo(); bRedo.disabled = !U.canRedo();
    root.classList.toggle('lf-hasundo', !!town);
    // the tray: held tool and open sheet light their buttons
    const t = U.tool;
    tray.querySelectorAll('.lf-tb').forEach((b) => {
      const id = b.dataset.id; let on = false;
      if (town) { const it = t && U.TOOL[t]; if (it) { const g = U.TOOLS.findIndex((G) => G.items.includes(it)); on = (id === 'roads' && g === 0) || (id === 'zones' && g === 1) || (id === 'build' && (g === 2 || g === 3)) || (id === 'plans' && g === 4) || (id === 'look' && t === 'look') || (id === 'doze' && t === 'dozer'); } }
      else on = id === 'found' && U.foundMode;
      const sheetOn = isOpen() && cur && ({ roads: 'roads', zones: 'zones', build: 'build', plans: 'plans', town: 'town', towns: 'towns', goal: 'goal', works: 'works', terra: 'terra', world: 'world', menu: 'info' }[id] === cur.sheet);
      b.classList.toggle('on', !!on || !!sheetOn);
    });
    bDraw.querySelector('span').textContent = U.draw ? 'Draw' : 'Move'; bDraw.classList.toggle('on', !U.draw);
    const it = t && U.TOOL[t]; root.classList.toggle('lf-area', !!it && (it.k === 'line' || it.k === 'zone' || it.k === 'dozer' || it.k === 'copy'));
    root.classList.toggle('lf-held', !!it && t !== 'look');
    root.classList.toggle('lf-coach', !$('coach').hidden);
    root.classList.toggle('lf-legend', (town ? U.tover !== 'off' : U.overlay !== 'surface'));
    mPlate.lg.innerHTML = $('legend').innerHTML;
    const sig = [town, L.mode].join(); if (sig !== lastSig) { lastSig = sig; if (isOpen() && cur) { const ok = town ? ['roads', 'zones', 'build', 'plans', 'inspect', 'town'] : ['towns', 'goal', 'works', 'terra', 'world', 'info']; if (!ok.includes(cur.sheet)) close(); else render(); } }
    layout();
  }
  /* the sizes the CSS needs: top bar and tray heights, so the sheet, the dock and the side buttons sit between them */
  let lastLay = '';
  /* the 3D stage reads its parent's size on 'resize'; after a sheet opens or closes, or the phone turns, ask it again once the layout has settled (a stale size left the picture stretched) */
  function fitStage() { const f = () => { try { const st = window.LScene && window.LScene.stage; if (st && st.size) st.size(); } catch (e) { /* not ready */ } }; requestAnimationFrame(f); setTimeout(f, 250); }
  function layout() {
    const tb = Math.round(bar.getBoundingClientRect().bottom), tr = tray.offsetHeight, sig = tb + '|' + tr + '|' + innerWidth + 'x' + innerHeight;
    if (sig === lastLay) return; lastLay = sig; fitStage();
    root.style.setProperty('--lf-bar', tb + 'px'); root.style.setProperty('--lf-tray', tr + 'px');
    root.classList.toggle('lf-port', port()); applyH();
  }
  bFold.onclick = () => { const on = !root.classList.contains('lf-fold'); root.classList.toggle('lf-fold', on); bFold.setAttribute('aria-expanded', String(!on)); bFold.setAttribute('aria-label', on ? 'Unfold the top bar' : 'Fold the top bar'); lastLay = ''; requestAnimationFrame(layout); };
  bStats.onclick = () => toggleSheet(L.mode === 'town' ? 'town' : 'info', 'status');
  bGlobe.onclick = () => { close(); if (L.mode === 'town') L.setMode('planet'); else L.enterTown(U.W()); };
  bPP.onclick = () => L.setSpeed(U.speed ? 0 : 1);
  bUndo.onclick = () => U.doUndo(); bRedo.onclick = () => U.doRedo();
  bDraw.onclick = () => { U.draw = !U.draw; update(); };
  bDone.onclick = () => { U.setTool(null); };
  addEventListener('resize', () => { lastLay = ''; setTimeout(layout, 30); });
  addEventListener('orientationchange', () => { lastLay = ''; setTimeout(layout, 300); });

  /* ---------- help without hover: a long press on a button shows its note, a tap on a readout shows its note ---------- */
  const tip = (el, x, y) => { const s = tw(el.getAttribute('data-tip') || ''); if (!s || !window.Shell) return; Shell.showTip(s, x, y, el); clearTimeout(tip.t); tip.t = setTimeout(() => Shell.hideTip(), TIP_SHOW); };
  { let h = null, killClick = 0;
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; const el = e.target.closest && e.target.closest('[data-tip]'); if (!el || !el.matches('button, [role=button], .lf-tb')) return;
      clearTimeout(h); const x = e.clientX, y = e.clientY; h = setTimeout(() => { tip(el, x, y); killClick = performance.now(); try { if (navigator.vibrate) navigator.vibrate(8); } catch (z) { /* none */ } }, TIP_MS);
      h = { t: h, x, y };
    }, true);
    const stop = (e) => { if (h) { clearTimeout(h.t || h); h = null; } };
    document.addEventListener('pointerup', stop, true); document.addEventListener('pointercancel', stop, true);
    document.addEventListener('pointermove', (e) => { if (h && h.x != null && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) stop(); }, true);
    document.addEventListener('click', (e) => {
      if (killClick && performance.now() - killClick < 900 && e.target.closest && e.target.closest('[data-tip]')) { killClick = 0; e.preventDefault(); e.stopImmediatePropagation(); return; }
      const el = e.target.closest && e.target.closest('[data-tip]'); if (el && !el.matches('button, [role=button], a, input, select, label, .lf-tb, canvas') && e.isTrusted !== false) tip(el, e.clientX, e.clientY);
    }, true); }

  /* ---------- what main.js tells us ---------- */
  let lastTool = null;
  window.TouchUI = {
    open, close, get isOpen() { return isOpen(); }, tw,
    on(ev, a) {
      if (ev === 'ui') update();
      else if (ev === 'mode') { if (a === 'planet') { U.cancelPending(); } update(); }
      else if (ev === 'tool') {
        const t = U.tool; if (t !== lastTool) { lastTool = t; if (t && t !== 'look' && isOpen() && cur && (SHEETS[cur.sheet].build || (SHEETS[cur.sheet].tabs || []).some((q) => q.build))) close(); else if (t === 'look' && isOpen() && cur && cur.sheet !== 'inspect') close(); }
        update();
      }
      else if (ev === 'undo') update();
      else if (ev === 'confirm') { if (U.pending && isOpen() && cur && (SHEETS[cur.sheet].build || (SHEETS[cur.sheet].tabs || []).some((q) => q.build))) close(); root.classList.toggle('lf-asking', U.pending); lastLay = ''; requestAnimationFrame(layout); }
      else if (ev === 'inspect') { open('inspect'); }
      else if (ev === 'inspect-close') { if (cur && cur.sheet === 'inspect') close(); }
      else if (ev === 'layout') { lastLay = ''; requestAnimationFrame(layout); }
      else if (ev === 'guided') { guidedEls = a || []; syncGlow(); }
    },
  };
  // first draw
  applyH(); layout();
})();
