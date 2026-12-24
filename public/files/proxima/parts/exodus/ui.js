/* PROXIMA I: EXODUS. The interface around the board: rail read-outs, the context plates on the right, the news strip, the decision dossier,
   edicts and the end sheet. It reads state and calls the actions in rules.js; it never changes the rules. */
(function (root) {
  'use strict';
  const D = root.ExodusData, Wd = root.ExodusWorld, R = root.ExodusRules;
  const $ = (id) => document.getElementById(id);
  const UI = { app: null };
  const touchy = () => !!(window.Mobile && window.Mobile.touch) || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);      // ROUND 11: a coarse primary pointer (a phone or tablet) gets the touch wording and tools even when core/mobile.js did not flag it

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'style') e.style.cssText = v; else if (k === 'tip') e.setAttribute('data-tip', v); else e.setAttribute(k, v === true ? '' : v); }
    const add = (k) => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else e.appendChild(k.nodeType ? k : document.createTextNode(String(k))); };
    kids.forEach(add); return e;
  }
  UI.h = h;
  const fmt = (n) => (Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n)));
  UI.fmt = fmt;
  const icon = (name, px, colour) => { const c = Icons.canvas(name, px || 16, colour || '#e6ebf5'); c.className = 'ico'; return c; };
  UI.icon = icon;
  const meter = (f, cls) => h('div', { class: 'meter' }, h('i', { class: cls || '', style: 'width:' + Math.round(Math.max(0, Math.min(1, f)) * 100) + '%' }));
  UI.meter = meter;
  const tagc = (t, cls) => h('span', { class: 'tag ' + (cls || '') }, t);

  /* a face on a tag: a drawn silhouette until the real portrait arrives */
  function face(model, frame, cls, lazy, name) {
    const c = document.createElement('canvas'); c.width = 180; c.height = 220; if (cls) c.className = cls; const g = c.getContext('2d');
    g.fillStyle = '#1c2136'; g.fillRect(0, 0, 180, 220);
    if (name) { let hs = 0; for (let i = 0; i < name.length; i++) hs = (hs * 31 + name.charCodeAt(i)) % 360; const ini = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase(); const gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, 'hsl(' + hs + ',28%,34%)'); gr.addColorStop(1, 'hsl(' + hs + ',30%,16%)'); g.fillStyle = gr; g.fillRect(0, 0, 180, 220); g.fillStyle = 'rgba(255,255,255,0.88)'; g.font = '800 78px "Source Sans Pro", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ini, 90, 112); }      // P2-14: initials on a coloured plate until (or instead of) the portrait
    else Icons.draw(g, 'people', 90, 110, 90, '#474f52');
    // a portrait costs a model and its textures: where a face is only decoration it waits for a tap (ROUND2 loading rule)
    let started = false;
    const go = () => { if (started) return; started = true; if (model && root.People) People.shoot(model, { frame: frame || 'head', turn: 0.15 }).then((p) => { if (p) { g.clearRect(0, 0, 180, 220); g.fillStyle = '#3b4244'; g.fillRect(0, 0, 180, 220); const vg = g.createLinearGradient(0, 0, 0, 220); vg.addColorStop(0, '#4a5256'); vg.addColorStop(1, '#262b2d'); g.fillStyle = vg; g.fillRect(0, 0, 180, 220); g.drawImage(p, 0, 0, 180, 220); } }); };
    if (lazy === 'view' && root.IntersectionObserver) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '60px' }); io.observe(c); }      // roster: only the faces on screen are drawn
    else if (lazy) { c.setAttribute('data-tip', 'Tap for the portrait'); c.style.cursor = 'pointer'; c.addEventListener('click', go); } else go();
    return c;
  }
  UI.face = face;

  /* ---------- rail ---------- */
  UI.rail = function (S) {
    const d = R.dateOf(S.turn), clk = R.clock(S);
    $('r-date').textContent = 'Q' + d.q + ' ' + d.year;
    const before = clk.toDoom > 0, lab = $('r-doomlab'), b = $('r-doom');
    if (before) { lab.textContent = 'Warning ends'; b.textContent = clk.toDoom + ' q'; $('r-doombar').style.width = Math.round(100 * S.turn / S.doomTurn) + '%'; $('rd-doom').dataset.tip = 'The warning ends and the first dangerous impact falls: ' + clk.doomDate + '.\nThe Ark must leave before Boarding Day, ' + clk.deadlineDate + '.'; }
    else { lab.textContent = 'Boarding Day'; b.textContent = Math.max(0, clk.toDeadline) + ' q'; $('r-doombar').style.width = Math.round(100 * (S.turn - S.doomTurn) / Math.max(1, S.deadline - S.doomTurn)) + '%'; $('rd-doom').dataset.tip = 'The shower has begun. Boarding Day is ' + clk.deadlineDate + '.'; }
    $('rd-doom').classList.toggle('danger', !before || clk.toDoom < 12);
    { // v0.84: the Ark meter is always on screen: share of the Ark's mass lifted, quarters to go at this pace, and what limits it
      const rep = R.arkReport(S), left = S.deadline - S.turn, late = rep.eta != null && rep.pct < 1 && rep.eta > left;
      $('r-ark').innerHTML = Math.round(100 * rep.pct) + '%' + (rep.eta != null && rep.pct < 1 && S.ark.yard ? '<em>~' + rep.eta + ' q</em>' : '');
      $('r-arkbar').style.width = Math.round(100 * rep.pct) + '%'; $('rd-ark').classList.toggle('danger', late);
      const why = { ore: 'ore at the pads', pads: 'launch pad capacity', industry: 'Industry' }[rep.etaWhy];
      $('rd-ark').dataset.tip = 'The Ark: ' + Math.round(rep.lifted) + ' of ' + Math.round(rep.total) + ' kt lifted' + (rep.pct < 1 && rep.eta != null ? ', about ' + rep.eta + ' quarters to go, held back by ' + why + '.' : '.') + (rep.short.length ? '\nShort: ' + rep.short.slice(0, 3).map((x) => x.text).join('; ') + '.' : '') + '\nBoarding Day is in ' + Math.max(0, left) + ' quarters. Click for Ark design.';
    }
    const inc = Math.round(S.d.income);
    $('r-ind').innerHTML = fmt(S.ind) + '<em>+' + inc + '</em>'; $('rd-ind').dataset.tip = 'Industry in the common pool, and its income per quarter.\nIt pays for buildings and for lifting the Ark. It is scarce: cities keep most of their output for their own build queues.' + (S.debt > 0.5 ? '\nA crisis levy of ' + Math.round(S.debt) + ' is taken from the income first.' : '');
    $('r-kp').innerHTML = Math.round(S.d.kp) + '<em>/q</em>'; $('rd-kp').dataset.tip = 'Knowledge per quarter from cities, laboratories and specialists.\nIt goes to the nodes you have switched on in the Knowledge Map.';
    $('r-pc').textContent = S.pc.toFixed(0); { const full = S.pc >= 30; $('rd-pc').classList.toggle('warn', full); $('rd-pc').dataset.tip = full ? 'Political Capital is at ' + Math.round(S.pc) + ' of 40 and is wasted at 40. Spend it: Emergency production (+35% Industry) and Crash research (+40% Knowledge) in Edicts (E), or press a point in a negotiation.' : 'Political Capital: edicts, pressing a point in a negotiation. It grows about one a quarter, up to 40.'; }
    const p = S.power; $('r-pow').textContent = Math.round(p.sup) + '/' + Math.round(p.dem); $('r-pow').className = p.ratio < 0.99 ? 'low' : '';
    $('rd-pow').dataset.tip = 'Power: supply over demand in MW. Under 100 percent, labs, pads and mines slow down.\nReactors give +14 each.';
    const fb = S.d.food - S.d.eat; $('r-food').innerHTML = Math.round(S.food) + '<em>' + (fb >= 0 ? '+' : '') + Math.round(fb * 0.5) + '</em>'; $('r-food').className = S.food < 0 ? 'low' : ''; $('rd-food').dataset.tip = 'Food store, and balance per quarter. Below zero the nations starve and stability falls.';
    $('r-stab').textContent = Math.round(S.d.stab); $('r-stab').className = S.d.stab < 30 ? 'low' : S.d.stab > 55 ? 'ok' : ''; $('rd-stab').dataset.tip = 'Average stability of the coalition, weighted by people. Below 8 after the first impact for a year and it falls apart.';
  };

  /* ---------- news strip ---------- */
  const KIND = { impact: 'Impact', join: 'Joined', fail: 'Setback', built: 'Built', launch: 'Launch', orbit: 'Orbit', science: 'Science', rival: 'Rival', raid: 'Route', relief: 'Relief', contact: 'Contact', edict: 'Edict', event: 'Decision', start: 'Briefing', end: 'End', note: 'Note' };
  UI.ticker = function (S) {
    const el = $('ticker'); el.innerHTML = '';
    const items = S.log.slice(-4).reverse();
    items.forEach((m, i) => { const row = h('div', { class: m.k + (i >= 2 ? ' old' : '') }, h('span', { class: 'cl' }, h('b', null, 'Q' + R.dateOf(m.t).q + ' ' + R.dateOf(m.t).year + ' ' + (KIND[m.k] || '')), m.m)); if (m.hex >= 0) { row.style.cursor = 'pointer'; row.addEventListener('click', () => UI.app.focusHex(m.hex)); } el.appendChild(row); });
  };

  /* ---------- the context plates ---------- */
  function plate(title, sub, body, cls) { return h('div', { class: 'plate ' + (cls || '') }, h('h2', null, title, sub ? h('em', null, sub) : null), h('div', { class: 'in' }, body)); }
  const statusName = { coalition: 'In the coalition', free: 'Free', lost: 'Lost', corp: 'Corporate' };

  UI.ctx = function (S, sel) {
    const el = $('ctx'); el.innerHTML = '';
    const app = UI.app; const u = sel.unit >= 0 ? S.units.find((x) => x.id === sel.unit) : null;
    if (u) el.appendChild(unitPlate(S, u));
    if (sel.hex >= 0) {
      const hx = sel.hex, ci = Wd.cityAt[hx], m = S.imps[hx];
      if (ci >= 0) el.appendChild(cityPlate(S, ci));
      if (m) el.appendChild(impPlate(S, hx, m));
      if (!ci && !m && !u) el.appendChild(hexPlate(S, hx));
      const o = Wd.owner[hx]; if (o >= 0) el.appendChild(blocPlate(S, o));
    } else if (!u) {
      el.appendChild(plate('Orders', null, h('div', null, h('p', { class: 'hint' }, touchy() ? 'Tap a unit or a hex. With a unit selected, tap Move, then tap where it should go (or press and hold the hex). Two fingers pan and zoom the board.' : 'Click a unit or a hex. Right click gives the selected unit a move order, or use Move. Space ends the turn.'))));
    }
    el.appendChild(researchPlate(S)); el.appendChild(forecastPlate(S));
  };

  function hexPlate(S, hx) {
    const o = Wd.owner[hx], tn = Wd.TNAME[Wd.terrain[hx]];
    const body = h('div', null, kv('Terrain', tn), kv('Position', Math.abs(Wd.lat(hx)).toFixed(0) + (Wd.lat(hx) >= 0 ? ' N ' : ' S ') + Math.abs(Wd.lon(hx)).toFixed(0) + (Wd.lon(hx) >= 0 ? ' E' : ' W')), Wd.res[hx] ? kv('Ore', Wd.RES[Wd.res[hx]].name + ' (' + ['', 'poor', 'good', 'rich'][Wd.rich[hx]] + ')', 'want') : null, Wd.fertile[hx] ? kv('Ground', 'Fertile') : null, S.dust[hx] ? kv('Dust', Math.round(S.dust[hx] * 100) + ' percent', 'bad') : null, S.cuts[hx] > S.turn ? kv('Route', 'Cut', 'bad') : null);
    const su = UI.app && UI.app.sel.unit >= 0 ? S.units.find((x) => x.id === UI.app.sel.unit) : null;
    if (su && su.hex !== hx && !su.build) { const rt = R.route(S, su, hx); body.appendChild(h('div', { class: 'btnrow' }, h('button', { class: 'primary', disabled: !rt || !rt.path.length, onclick: () => UI.app.orderTo(su.id, hx) }, rt && rt.path.length ? 'Send ' + su.name.split(' ')[0] + ' here (' + Math.ceil(rt.path.length / Math.max(1, D.UNITS[su.type].speed)) + ' q)' : 'No way there'))); }
    return plate('Hex', Wd.TNAME[Wd.terrain[hx]], body);
  }
  const kv = (a, b, cls) => h('div', { class: 'kv' }, h('span', null, a), h('b', { class: cls || '' }, b));
  UI.kv = kv;

  function unitPlate(S, u) {
    const U = D.UNITS[u.type], app = UI.app, here = Wd.owner[u.hex];
    const body = h('div', null);
    body.appendChild(h('div', { class: 'rowline' }, icon(u.type, 26, '#e6ebf5'), h('div', { class: 'grow' }, h('b', null, u.name), h('small', null, U.role + ' - moves ' + U.speed + ' per quarter'))));
    body.appendChild(kv('Movement', u.mp.toFixed(1) + ' / ' + U.speed));
    body.appendChild(kv('Standing in', (here >= 0 ? Wd.BLOCS[here].name : 'open sea') + ', ' + Wd.TNAME[Wd.terrain[u.hex]]));
    if (u.path.length) body.appendChild(kv('Order', 'Moving, ' + u.path.length + ' hexes to go', 'want'));
    if (u.build != null) body.appendChild(kv('Order', 'Building ' + D.IMPROVEMENTS[S.imps[u.build].type].name + ', ' + Math.ceil(S.imps[u.build].left) + ' q left', 'want'));
    if (u.route) body.appendChild(kv('Route', 'Hauling between two hexes', 'ok'));
    if (u.auto) body.appendChild(kv('Mode', 'Automatic', 'ok'));
    const btns = h('div', { class: 'btnrow' });
    if (u.type === 'envoy') {
      const c = R.canNegotiate(S, u.id);
      if (c.ok) btns.appendChild(h('button', { 'data-g': 'negotiate', class: 'primary', onclick: () => app.negotiate(u.id) }, 'Negotiate'));
      else { const b = h('button', { 'data-g': 'negotiate', disabled: true, tip: c.why }, 'Negotiate'); btns.appendChild(b); if (c.why) body.appendChild(h('p', { class: 'hint' }, 'Cannot negotiate: ' + c.why + '.')); }
      if (here >= 0 && S.blocs[here].status !== 'coalition' && u.hex === Wd.BLOCS[here].capHex) btns.appendChild(h('button', { tip: 'Spend 25 Industry on relief. Trust rises by 5.', disabled: S.ind < 25 || S.blocs[here].aidAt > S.turn - 4, onclick: () => { R.aid(S, u.id); app.refresh(); } }, 'Aid 25'));
      if (u.hex === S.corp.hex && S.corp.seen && (S.corp.status === 'seen' || S.corp.status === 'hidden')) {
        btns.appendChild(h('button', { tip: 'Try to start a quiet fire in the corporate yard. Costs them a year, or costs you the envoy.', onclick: () => app.sabotage(u.id) }, 'Sabotage'));
        btns.appendChild(h('button', { tip: S.fac.corporates < 25 ? 'The Corporates will not hear you yet (faction support under 25).' : 'Join the consortium: 500 berths are theirs, you gain Industry and Knowledge.', disabled: S.fac.corporates < 25, onclick: () => { R.corpJoin(S, u.id); app.refresh(); } }, 'Join'));
        const cost = Math.round(260 * (1 + S.corp.prog / 100));
        btns.appendChild(h('button', { tip: 'Buy the whole consortium for ' + cost + ' Industry and 6 Political Capital.', disabled: S.ind < cost || S.pc < 6, onclick: () => { R.corpBuyout(S); app.refresh(); } }, 'Buy out'));
      }
    }
    if (u.type === 'engineer') {
      if (S.cuts[u.hex] > S.turn) btns.appendChild(h('button', { class: 'primary', onclick: () => { R.clearCut(S, u.id); app.refresh(); } }, 'Clear line'));
      const m = S.imps[u.hex]; if (m && m.damaged) btns.appendChild(h('button', { onclick: () => { R.repair(S, u.id); app.refresh(); }, tip: 'Costs 15 Industry' }, 'Repair 15'));
      const opts = R.buildOptions(S, u.hex);
      const lst = h('div', { class: 'buildlist' }); let any = false;
      for (const o of opts) {
        if (!o.ok && (o.why === 'hex is taken' || o.why === 'city hex')) continue;
        if (!o.ok && /not your land|no ground/.test(o.why)) continue;
        if (!o.ok && /no ore|not fertile/.test(o.why)) continue;
        any = true;
        const I = D.IMPROVEMENTS[o.type], nm = I.name + (o.kind ? ': ' + D.LAB_KINDS[o.kind].name : '');
        const tip = I.blurb + '\n' + o.turns + ' quarters of work. ' + (o.ok ? '' : 'Not now: ' + o.why + '.');
        lst.appendChild(h('div', { class: 'rowline', 'data-g': o.type === 'lab' && o.ok ? 'build-lab' : null }, icon(o.type, 20, o.ok ? '#e6ebf5' : '#4a5578'), h('div', { class: 'grow' }, h('b', null, nm), h('small', null, o.cost + ' Industry, ' + o.turns + ' q' + (o.ok ? '' : ' - ' + o.why))), h('button', { disabled: !o.ok, tip, onclick: () => { R.build(S, u.id, o.type, o.kind); app.refresh(); } }, 'Build')));
      }
      if (!any && !S.imps[u.hex] && !u.build) lst.appendChild(h('p', { class: 'hint' }, opts.some((o) => o.why === 'city hex') ? 'This hex is a city. Buildings go on the open land beside it: Move to a neighbouring hex (' + (touchy() ? 'press Move, then tap it' : 'right click it, or press Move and click it') + '), then build.' : opts.some((o) => o.why === 'hex is taken') ? 'Something already stands on this hex. Move to a free hex.' : 'Nothing can be built on this hex. Move onto land of a nation that stands with you.'));
      body.appendChild(lst);
    }
    if (u.type === 'convoy') {
      btns.appendChild(h('button', { class: app.routeMode ? 'on' : '', tip: 'Pick a mine, then a launch pad. The convoy shuttles between them by itself.', onclick: () => app.beginRoute(u.id) }, app.routeMode ? 'Pick mine...' : 'Set route'));
      if (u.route) btns.appendChild(h('button', { onclick: () => { u.route = null; u.path = []; app.refresh(); } }, 'Stop'));
    }
    if (!u.build) btns.appendChild(h('button', { 'data-g': 'move', class: app.moveMode ? 'on' : '', tip: touchy() ? 'Then tap the hex to go to. Pressing and holding a hex does the same.' : 'Then click the hex to go to. Right click does the same.', onclick: () => app.toggleMove(u.id) }, app.moveMode ? 'Pick a hex...' : 'Move'));
    btns.appendChild(h('button', { class: u.auto ? 'on' : '', tip: 'The unit chooses its own work, as a sensible player would.', onclick: () => { u.auto = !u.auto; if (u.auto) { u.route = null; } app.refresh(); } }, 'Auto'));
    btns.appendChild(h('button', { tip: 'Do nothing this turn and do not ask again.', onclick: () => { u.mp = 0; app.nextUnit(); } }, 'Skip'));
    body.appendChild(btns);
    return plate(U.name, null, body, 'now');
  }

  function cityPlate(S, ci) {
    const c = Wd.CITIES[ci], b = Wd.BLOCS[c.bloc], sb = S.blocs[c.bloc], cs = S.cities[ci], y = S.d.cityYield[ci], co = sb.status === 'coalition', app = UI.app;
    const body = h('div', null);
    body.appendChild(kv('Nation', b.name)); body.appendChild(kv('Size', ['', 'Site', 'City', 'Large city', 'World city'][c.cls] + ', ' + (Wd.POPCLS[c.cls] * (1 - sb.popLost)).toFixed(1) + ' million'));
    if (y) { body.appendChild(kv('Production', y.prod.toFixed(1) + ' / quarter')); body.appendChild(kv('Knowledge', y.know.toFixed(1))); body.appendChild(kv('Food', (y.food - y.eat >= 0 ? '+' : '') + (y.food - y.eat).toFixed(1), y.food < y.eat ? 'bad' : '')); body.appendChild(kv('Mood', Math.round(y.mood * 100) + '%')); }
    else body.appendChild(h('p', { class: 'hint' }, 'Not yours yet. Send an Envoy to ' + b.cap + '.'));
    if (co) {
      const have = D.CITY_BUILD_ORDER.filter((id) => cs.bld[id]).map((id) => D.CITY_BUILDS[id].name);
      if (have.length) body.appendChild(kv('Buildings', have.join(', ')));
      body.appendChild(h('div', { class: 'hint' }, 'Build queue (60 percent of the city\'s output goes here)'));
      cs.queue.forEach((q, i) => {
        body.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, (D.UNITS[q.id] || D.CITY_BUILDS[q.id]).name), meter(q.prog / q.cost, 'want')),
          i === 0 ? h('button', { disabled: S.ind < Math.ceil((q.cost - q.prog) * 2), tip: 'Finish it now for twice the remaining cost, paid in Industry from the common pool.', onclick: () => { R.buyCity(S, ci); app.refresh(); } }, 'Buy ' + Math.ceil((q.cost - q.prog) * 2)) : h('button', { onclick: () => { R.moveQueue(S, ci, i, -1); app.refresh(); }, tip: 'Move up' }, 'Up'),
          h('button', { onclick: () => { R.dequeueCity(S, ci, i); app.refresh(); }, tip: 'Remove' }, 'X')));
      });
      if (!cs.queue.length) body.appendChild(h('p', { class: 'hint' }, 'Empty. This city wastes most of its output until you queue something.'));
      const add = h('div', { class: 'btnrow', 'data-g': 'queue' });
      for (const o of R.cityOptions(S, ci)) add.appendChild(h('button', { disabled: !o.ok || cs.queue.length >= 5, tip: o.blurb + '\n' + o.cost + ' Industry' + (o.why ? '\n' + o.why : ''), onclick: () => { R.queueCity(S, ci, o.id); app.refresh(); } }, o.name + ' ' + o.cost));
      body.appendChild(add); body.appendChild(h('p', { class: 'hint' }, 'Number after a name: Industry it costs. ' + (touchy() ? 'Press and hold' : 'Hover') + ' for what it does.'));
    }
    return plate(c.name, b.cap === c.name ? 'capital' : '', body, co ? '' : '');
  }

  function impPlate(S, hx, m) {
    const I = D.IMPROVEMENTS[m.type], app = UI.app, body = h('div', null);
    body.appendChild(h('div', { class: 'rowline' }, icon(m.type, 26, '#e6ebf5'), h('div', { class: 'grow' }, h('b', null, I.name + (m.kind ? ' - ' + D.LAB_KINDS[m.kind].name : '')), h('small', null, I.blurb))));
    if (!m.done) body.appendChild(kv('Under construction', Math.ceil(m.left) + ' quarters left', 'want'));
    if (m.damaged) body.appendChild(h('div', { class: 'banner lose' }, 'Damaged. An Engineer can repair it.'));
    if (m.done && m.type === 'mine') { const r = Wd.res[hx]; body.appendChild(kv('Ore', Wd.RES[r].name)); const tot = Object.values(m.store || {}).reduce((a, b) => a + b, 0); body.appendChild(kv('In store', tot.toFixed(0) + ' / 60 kt')); body.appendChild(meter(tot / 60, 'want')); body.appendChild(h('p', { class: 'hint' }, 'A Convoy loads here when it stops on this hex.')); }
    if (m.done && m.type === 'pad') {
      const pi = R.padInfo(S, hx);
      body.appendChild(kv('Lift', pi.cap.toFixed(1) + ' kt / quarter')); body.appendChild(kv('Latitude bonus', Math.round(pi.eq * 100) + '%', pi.eq > 1 ? 'ok' : ''));
      body.appendChild(kv('Ore on the pad', pi.tot.toFixed(0) + ' kt'));
      for (const r of Wd.RES_IDS) if (pi.store[r] > 0.05) body.appendChild(h('div', { class: 'kv' }, h('span', null, Wd.RES[r].name), h('b', null, pi.store[r].toFixed(0) + ' kt')));
      const sel = h('select', { onchange: (e) => { R.setPadTarget(S, hx, e.target.value || null); app.refresh(); } }, h('option', { value: '' }, 'Auto: the pad picks'));
      for (const id of R.wanted(S)) { const st = R.modState(S, id); if (st.stage === 'plan' || st.stage === 'lifting') sel.appendChild(h('option', { value: id, selected: m.target === id }, D.MODULES[id].name + ' (' + st.lifted.toFixed(0) + '/' + st.mass + ' kt)')); }
      body.appendChild(h('div', { class: 'kv' }, h('span', null, 'Lifting'), sel));
      if (m.starved > 1) body.appendChild(h('p', { class: 'hint' }, 'Short of ore for this module. Haul the missing ore here.'));
    }
    if (m.done && m.type === 'lab') { body.appendChild(kv('Research', D.LAB_KINDS[m.kind].domains.join(', '))); body.appendChild(kv('Specialists in the field', R.specialists(S, m.kind) + ' skill points')); }
    if (m.done && m.type === 'bunker') body.appendChild(kv('Shelter around it', Math.round(R.shelterFor(S, hx) * 100) + '% of people saved nearby'));
    const btns = h('div', { class: 'btnrow' });
    btns.appendChild(h('button', { tip: 'Tear it down. Nothing is refunded.', onclick: () => { R.demolish(S, hx); app.refresh(); } }, 'Demolish'));
    body.appendChild(btns);
    return plate(I.name, m.done ? '' : 'building', body);
  }

  function blocPlate(S, o) {
    const b = Wd.BLOCS[o], sb = S.blocs[o], body = h('div', null), co = sb.status === 'coalition', app = UI.app;
    body.appendChild(h('div', { class: 'portrait' }, face(sb.model, 'head', null, true)));
    body.appendChild(h('div', null, h('b', { style: 'font:700 calc(14*var(--u))/1.1 var(--label)' }, sb.leader), h('small', { style: 'display:block;color:var(--galena)' }, 'Capital: ' + b.cap), tagc(statusName[sb.status] || sb.status, co ? 'ok' : sb.status === 'lost' ? 'bad' : ''), sb.rival ? tagc(sb.rival === 'corp' ? 'Corporate sway' : 'Stayer sway', 'want') : null));
    body.appendChild(h('div', { class: 'clear' }));
    if (!sb.intel && !co) { body.appendChild(h('p', { class: 'hint' }, 'Nobody of yours has been here yet. Send an Envoy to learn more.')); }
    else {
      body.appendChild(kv('People', Math.round(sb.pop || b.pop) + ' million'));
      body.appendChild(kv('Trust in you', Math.round(sb.trust), sb.trust < 25 ? 'bad' : sb.trust > 55 ? 'ok' : '')); body.appendChild(meter(sb.trust / 100, sb.trust < 25 ? 'bad' : sb.trust > 55 ? 'ok' : 'want'));
      body.appendChild(kv('Stability', Math.round(sb.stab), sb.stab < 30 ? 'bad' : ''));
      body.appendChild(kv('Industry / Science', b.ind + ' / ' + b.kno + '  of 10'));
      body.appendChild(kv('Leans', D.FACTIONS.find((f) => f.id === b.lean).name + ', ' + D.FACTIONS.find((f) => f.id === b.lean2).name));
      const hasOre = {}; for (const hx of Wd.blocHexes[o]) if (Wd.res[hx]) hasOre[Wd.res[hx]] = 1;
      if (Object.keys(hasOre).length) body.appendChild(kv('Ore', Object.keys(hasOre).map((r) => Wd.RES[r].short).join(' ')));
      for (const ob of S.obs) if (ob.bloc === o && !ob.done && !ob.failed) body.appendChild(h('div', { class: 'banner warn' }, 'Promised: a ' + D.IMPROVEMENTS[ob.kind].name + ' here by ' + R.dateStr(ob.due)));
      if (sb.cd > S.turn) body.appendChild(kv('Will see you', R.dateStr(sb.cd)));
    }
    return plate(b.name, b.cap, body);
  }

  function researchPlate(S) {
    const body = h('div', null);
    if (!S.active.length) body.appendChild(h('p', { class: 'hint' }, 'No research under way. Open the Knowledge Map (K) and switch nodes on.'));
    for (const id of S.active) {
      const k = S.know[id], n = D.NODE[id], cost = R.nodeCost(S, id), bl = R.nodeBlockers(S, id);
      const need = R.USE_NEED[Math.min(3, k.lvl)];
      body.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, n.name), h('small', null, D.UNDERSTANDING[k.lvl] + ' to ' + D.UNDERSTANDING[Math.min(4, k.lvl + 1)] + (bl.length ? ' - ' + bl[0] : k.kp >= cost && k.use < need ? ' - waiting for use (' + Math.floor(k.use) + '/' + need + ')' : '')), meter(k.kp / cost, bl.length ? 'bad' : k.kp >= cost ? 'want' : ''))));
    }
    body.appendChild(h('div', { class: 'btnrow' }, h('button', { onclick: () => UI.app.openKnow() }, 'Knowledge Map')));
    return plate('Research', Math.round(S.d.kp) + ' KP', body);
  }
  function forecastPlate(S) {
    const fc = R.forecast(S).sort((a, b) => a.t - b.t), body = h('div', null);
    if (!fc.length) body.appendChild(h('p', { class: 'hint' }, 'The sky is quiet as far as the telescopes can see: ' + R.horizon(S) + ' quarters. Astronomy pushes that further and tightens the cones.'));
    for (const f of fc.slice(0, 5)) body.appendChild(h('div', { class: 'rowline', style: 'cursor:pointer', onclick: () => UI.app.focusHex(f.hex) }, icon('warn', 18, '#ff4d7d'), h('div', { class: 'grow' }, h('b', null, R.dateStr(f.t) + (f.sea ? ' - ocean' : '')), h('small', null, 'In ' + f.in + ' quarters, size ' + f.size + ', within ' + f.unc.toFixed(1) + ' hexes'))));
    return plate('Impact forecast', 'telescope range ' + R.horizon(S) + ' q', body, fc.length ? 'alarm' : 'quiet');      // ROUND 8: 'quiet' lets small windows drop the empty forecast
  }

  /* ---------- decisions: the dossier ---------- */
  /* what an event option does, in numbers, shown under its description before the choice is made (ROUND3) */
  const FAC = { corporates: 'Corporates', lotterists: 'Lotterists', faith: 'Faith groups', stayers: 'Stayers', merit: 'Meritists' };
  function fxLine(fx) {
    if (!fx) return ''; const out = [], sg = (n) => (n > 0 ? '+' : '') + n;
    if (fx.ind) out.push(sg(fx.ind) + ' Industry'); if (fx.kp) out.push(sg(fx.kp) + ' Knowledge'); if (fx.pc) out.push(sg(fx.pc) + ' Capital');
    if (fx.levy) out.push('costs ' + fx.levy + ' Industry out of income' + (fx.pcs ? ' and ' + fx.pcs + ' Capital' : '')); if (fx.trust) out.push('trust ' + sg(fx.trust) + ' everywhere'); if (fx.stab) out.push('stability ' + sg(fx.stab)); if (fx.seats) out.push(fx.seats + ' berths owed to others');
    for (const k in (fx.fac || {})) out.push((FAC[k] || k) + ' ' + sg(fx.fac[k])); if (fx.cutClear) out.push('opens the cut lines');
    if (fx.ore) out.push('+' + fx.ore.kt + ' kt ' + (R.ORE_NAME[fx.ore.res] || fx.ore.res) + ' at your pad'); if (fx.boost) out.push('output ' + sg(Math.round((fx.boost.prod - 1) * 100)) + '% for ' + fx.boost.q + ' quarters'); if (fx.disc) out.push('the next crisis costs ' + Math.round(fx.disc * 100) + '% less to prepare for');
    if (fx.blocTrust) out.push('that nation\'s trust ' + sg(fx.blocTrust)); if (fx.blocStab) out.push('its stability ' + sg(fx.blocStab)); if (fx.food) out.push(sg(fx.food) + ' food'); if (fx.hold) out.push('pads idle ' + fx.hold + ' quarters'); if (fx.rob) out.push('a convoy loses half its load');
    return out.length ? 'Effect: ' + out.join(', ') + '.' : '';
  }
  let shownAt = 0;
  UI.showEvent = function (S, ev, onDone) {
    const app = UI.app, sheet = $('sheet-event');
    $('ev-title').textContent = ev.title; $('ev-sub').textContent = ev.kind === 'neg' ? 'Negotiation' : 'Decision';
    $('ev-text').textContent = ev.text; $('ev-who').textContent = ev.who || ''; $('ev-role').textContent = ev.kind === 'neg' ? 'Head of government' : 'Your office';
    const cv = $('ev-pic'), g = cv.getContext('2d'); { const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, '#1a2038'); gr.addColorStop(1, '#06070d'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = 'rgba(142,230,255,0.10)'; g.beginPath(); g.arc(cv.width / 2, cv.height * 0.36, cv.height * 0.13, 0, 6.2832); g.fill(); g.beginPath(); g.ellipse(cv.width / 2, cv.height * 0.78, cv.width * 0.26, cv.height * 0.24, 0, Math.PI, 0); g.fill(); }   /* a silhouette until the portrait is ready (it used to be a black box) */
    const where = ev.kind === 'neg' ? Wd.BLOCS[ev.bloc] : { lat: 40, lon: 10 };
    People.picture({ pic: ev.kind === 'neg' ? 'bloc' : ev.pic, theme: ev.pic, blocId: ev.kind === 'neg' ? where.id : null, hue: where.hue, model: ev.model, lat: where.lat, lon: where.lon, img: app.earthImg, w: cv.width, h: cv.height, at: ev.kind === 'neg' ? -0.1 : 0.14 }).then((c) => { if (!sheet.hidden && c) g.drawImage(c, 0, 0); });
    const opts = $('ev-opts'); opts.innerHTML = ''; const foot = $('ev-foot'); foot.innerHTML = '';
    let press = false;
    if (ev.kind === 'neg') foot.appendChild(h('label', { tip: 'Spend 1 Political Capital to raise every percentage below by 12 points. The percentages are the chance this offer is accepted.' }, h('input', { type: 'checkbox', disabled: S.pc < 1, onchange: (e) => { press = e.target.checked; relabel(); } }), 'Spend 1 Capital for +12 percent'));
    const btns = [];
    const relabel = () => { btns.forEach((b, i) => { const ch = b.querySelector('.chance'); if (ch && ev.kind === 'neg') { const p = Math.min(0.95, ev.options[i].p + (press ? 0.12 : 0)); ch.textContent = Math.round(p * 100) + '%'; ch.className = 'chance ' + (p > 0.6 ? 'hi' : p < 0.35 ? 'lo' : ''); } }); };
    ev.options.forEach((op, i) => {
      let armed = false; const short = ev.deal && op.cost && (op.cost.ind > S.ind || op.cost.pc > S.pc);      // ROUND 7: a dealing you cannot pay for is greyed, with the reason
      const b = h('button', { disabled: !!short, onclick: (e) => {
        // P1-01: a decision is never taken by a key held down or by a Space/Enter meant for something else. A key press (no pointer, detail 0) is ignored for the
        // first 700 ms after the sheet opens, and an option that costs berths (seats owed to others) needs a second, deliberate press.
        if (e.detail === 0 && performance.now() - shownAt < 700) { e.preventDefault(); return; }
        if (op.fx && op.fx.seats && !armed) { armed = true; b.classList.add('armed'); const lab = b.querySelector('b'); lab.textContent = op.label + ': press again to confirm'; setTimeout(() => { armed = false; b.classList.remove('armed'); lab.textContent = op.label; }, 4000); return; }
        sheet.hidden = true; const r = ev.kind === 'neg' ? R.answerNegotiation(S, i, press) : R.answerEvent(S, i); onDone && onDone(r, ev, i); } },
        h('b', null, op.label), ev.kind === 'neg' ? h('span', { class: 'chance' }, Math.round(op.p * 100) + '%') : h('span'), h('small', null, op.tip + (short ? ' (You cannot pay this now: ' + Math.floor(S.ind) + ' Industry, ' + Math.floor(S.pc) + ' Capital.)' : '')), ev.kind === 'neg' || !fxLine(op.fx) || (/^deal_/.test(ev.key || '') && (fxLine(op.fx).match(/\d+/g) || []).every((n) => new RegExp('(^|\\D)' + n + '(\\D|$)').test(op.tip || ''))) ? null : h('small', { class: 'fxline' }, fxLine(op.fx)));      // ROUND 10: a Dealing whose text already says every number does not say it twice
      opts.appendChild(b); btns.push(b);
    });
    // P1-01: no option is focused on opening (it used to focus the first one, so the next Space or Enter chose it); the sheet itself takes focus
    if (ev.deal) { let eta = null; try { eta = R.arkReport(S).eta; } catch (e) { /* none */ } foot.appendChild(h('span', null, 'In hand: ' + Math.floor(S.ind) + ' Industry, ' + Math.floor(S.pc) + ' Capital' + (eta != null && S.ark.yard ? '. Ark ETA now about ' + eta + ' quarters.' : '.'))); }
    relabel(); sheet.hidden = false; shownAt = performance.now(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); sheet.setAttribute('tabindex', '-1'); sheet.focus({ preventScroll: true });
  };

  /* ---------- edicts ---------- */
  UI.edicts = function (S) {
    const app = UI.app, list = $('ed-list'); list.innerHTML = ''; $('ed-pc').textContent = S.pc.toFixed(1) + ' Capital';
    for (const id of D.EDICT_ORDER) {
      const e = D.EDICTS[id], on = S.edicts[id] > S.turn;
      list.appendChild(h('div', { class: 'edrow' }, h('b', null, e.name), h('button', { class: on ? '' : (S.pc >= e.pc ? 'primary' : ''), disabled: S.pc < e.pc || (on && e.turns > 1), onclick: () => { R.edict(S, id); app.refresh(); UI.edicts(S); } }, on ? 'In force' : 'Enact: ' + e.pc), h('small', null, e.blurb + (on ? ' Active until ' + R.dateStr(S.edicts[id]) + '.' : S.pc < e.pc ? ' You need ' + e.pc + ' Capital (you have ' + Math.floor(S.pc) + ').' : ''))));
    }
    $('sheet-edict').hidden = false;
  };

  /* ---------- how to play ---------- */
  UI.how = function () {
    const T = touchy(), A = UI.app, inGame = !!(A && A.S && !$('game').hidden);
    const html = `
<p>You head the Exodus Authority. A dark object has been found; impacts begin on a known date. You win by lifting an Ark into orbit, filling it with people and leaving before <b>Boarding Day</b>. The map is the real Earth, drawn as hexes. One turn is one quarter-year.</p>
<p class="guidep">${inGame ? '<button id="how-guide">' + (A.S.tut ? 'Skip the tutorial' : 'Replay tutorial') + '</button> ' : ''}The guided tutorial walks through everything below, one step at a time (<b>Menu</b>, then <b>Replay tutorial</b>${inGame ? '' : '; tick <b>Guided tutorial</b> in the new-game box'}).</p>
<h3>1. Select and move</h3>
<ul>
<li>${T ? '<b>Tap</b> a unit or a hex to select it. With a unit selected, press <b>Move</b> in the right-hand panel, then tap where it should go, or press and hold the hex (that is the touch version of a right click).' : '<b>Click</b> a unit or a hex to select it. <b>Right click</b> sends the selected unit there, or press <b>Move</b> in the right-hand panel and click.'} A ring on the board marks where a unit is when you press <b>Find Envoy</b> or <b>Find Engineer</b> in the Next strip.</li>
<li><b>Auto</b> lets a unit choose its own work. <b>Skip</b> leaves it idle for the quarter. <b>Next unit</b>${T ? '' : ' (<kbd>N</kbd>)'} jumps to the next unit with no orders.</li>
</ul>
<h3>2. Zoom, fit and centre</h3>
<p>${T ? 'Pinch with two fingers, or use' : 'Use the wheel, or'} the <b>+</b> and <b>&minus;</b> buttons at the left${T ? '' : ' (<kbd>+</kbd> <kbd>-</kbd>)'}. <b>Fit</b>${T ? '' : ' (<kbd>F</kbd>)'} shows the whole world; <b>Centre</b>${T ? '' : ' (<kbd>C</kbd>)'} returns to what is selected. ${T ? 'Drag with one finger to pan.' : 'Drag or the arrow keys pan (<kbd>W</kbd> <kbd>A</kbd> <kbd>D</kbd> also pan; <kbd>S</kbd> is Ark design).'} The little world map at the top right jumps anywhere.</p>
<h3>3. Envoys and negotiation</h3>
<p><b>Envoys</b> go to a nation's capital and press <b>Negotiate</b>. Read the offer, then choose: each choice shows its chance of success, and one Political Capital adds 12 points. <b>Aid</b> raises trust first. A nation that joins gives you its cities, ore, labs and people. A refusal closes the door for five quarters.</p>
<h3>4. Engineers: build</h3>
<p>Select an <b>Engineer</b> on land of a nation that stands with you, and its <b>Build</b> list appears in the panel: <b>Laboratory</b> (research, in four kinds), <b>Mines</b> (the hex decides the ore), <b>Reactors</b>, <b>Bunkers</b>, <b>Farms</b>, <b>Relief depots</b>, <b>Launch pads</b> (better near the equator), <b>Seed vaults</b>, <b>Archives</b>. <b>Convoys</b> carry ore from mines to pads; set a route with <b>Set route</b>.</p>
<h3>5. Cities and the quarter</h3>
<p>Click a city and queue buildings and units under <b>Build queue</b> (<b>Keep queues full</b> in the Next strip fills every empty city now and each quarter after; the Menu switches it off). Cities put 60 percent of their output into the queue; what reaches the common <b>Industry</b> is small, and it pays for buildings, lifting and buying a queue out. <b>End turn</b>${T ? '' : ' (<kbd>Space</kbd> or <kbd>Enter</kbd>)'} passes one quarter; <b>Run</b>${T ? '' : ' (<kbd>R</kbd>)'} passes quarters until something needs you.</p>
<h3>6. Knowledge Map</h3>
<p>Open <b>Knowledge</b>${T ? '' : ' (<kbd>K</kbd>)'}, select a project and press <b>Research</b>; up to three run at once, and each needs its kind of laboratory. Knowledge also rises by <b>use</b>: building things raises Understanding, not only reading.</p>
<h3>7. The sky and the Ark</h3>
<p>Red cones on the board are forecast impacts; the cone shrinks as Astronomy improves. Impacts wreck what stands in the zone, kill people and throw dust. <b>Bunkers</b> and <b>deflection</b> help. Draw the Ark in <b>Ark design</b>${T ? '' : ' (<kbd>S</kbd>)'}, lift its parts from pads, watch them join in the <b>Yard</b>${T ? '' : ' (<kbd>Y</kbd>)'}, and choose who boards in <b>Selection</b>${T ? '' : ' (<kbd>B</kbd>)'}. The <b>Globe</b>${T ? '' : ' (<kbd>G</kbd>)'} shows the same world as a sphere. <b>Edicts</b>${T ? '' : ' (<kbd>E</kbd>)'} spend Political Capital.</p>
<h3>Rivals</h3>
<p>A <b>Corporate consortium</b> builds a private ark on the equator of South America: sabotage it, buy it, join it, or outrun it. The <b>Stayers</b> pour effort into bunkers and deflection; if they succeed you may not need the Ark at all.</p>
${T ? '<p>Touch and hold a read-out or a button to read its note.</p>' : `<h3>Keys</h3>
<p><kbd>Space</kbd> end turn - <kbd>N</kbd> next unit - <kbd>R</kbd> run - <kbd>M</kbd> <kbd>G</kbd> <kbd>Y</kbd> board, globe, yard - <kbd>K</kbd> knowledge - <kbd>S</kbd> ark design - <kbd>B</kbd> selection - <kbd>E</kbd> edicts - <kbd>+</kbd> <kbd>-</kbd> zoom - <kbd>F</kbd> fit - <kbd>C</kbd> centre - <kbd>P</kbd> side panel - <kbd>Esc</kbd> cancel a move or open the menu. Arrows pan the board, turn the globe or turn the yard, whichever is in front; hold <kbd>Shift</kbd> for faster.</p>`}`;
    Shell.sheet('How to play', T && window.Mobile.words ? window.Mobile.words(html) : html);
    const g = document.getElementById('how-guide'); if (g) g.onclick = () => { Shell.closeSheet(); if (A.S.tut) window.ExodusGuide.skip(); else window.ExodusGuide.replay(); };
  };
  UI.credits = function (v) {
    Shell.sheet('Credits', `<div class="credits"><div class="studio"><img src="../../assets/mark.png" alt=""><div><b style="font:800 20px/1 var(--sign);letter-spacing:.12em">PROXIMA I: EXODUS</b><br><span>Version ${v} - &copy; 2026 ElVec1o's Game Studios</span></div></div>
<p>Created by ElVec1o.<br>Code, pictures and game writing: Made with Claude.</p>
<h3>Pictures</h3><p>Earth day and night images: NASA Earth Observatory (Blue Marble), public domain; clouds are generated by code. People: Microsoft Rocketbox avatars, MIT licence. Surfaces: Poly Haven, CC0. Rendering: Three.js.</p>
<h3>Lettering</h3><p>Source Serif Pro, Source Sans Pro, Source Code Pro (Adobe) and Teko (Indian Type Foundry), SIL Open Font License 1.1.</p>
<p>The science is simplified for play. Blocs, cities and ore fields are real places, their numbers are rough models. Nothing here is a forecast.</p></div>`);
  };

  UI.fxLine = fxLine;
  root.ExodusUI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
