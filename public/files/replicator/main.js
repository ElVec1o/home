/* Screens and input. Reads the state; only rules.js changes it. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), R = Rules, KEY = 'replicator-save';
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const touch = matchMedia('(pointer: coarse)').matches;
  let s = null, spd = 1, sel = 'moon', acc = 0, last = 0, dirty = true, sheetKeys = null, toastT = 0, panelKey = '', hold = false;

  /* ---------- saving ---------- */
  function save() { if (!s) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage full or closed: the file export still works */ } }
  function stored() { try { return R.restore(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } }
  function exportFile() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
    a.download = 'replicator-day-' + s.day + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('file').onchange = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    f.text().then(t => { let got = null; try { got = R.restore(JSON.parse(t)); } catch (x) { /* not JSON */ } if (got) { closeSheet(); play(got); toast('Loaded: day ' + got.day); } else { Sfx.play('no'); toast('That file is not a Replicator save.'); } });
  };

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2800); }

  /* ---------- sheets ---------- */
  function sheet(html, buttons) {
    $('sheetbody').innerHTML = html + '<div class="row">' + buttons.map((b, i) => `<button data-i="${i}" class="${b[2] || ''}">${b[0]}</button>`).join('') + '</div>';
    $('sheet').hidden = false; sheetKeys = buttons;
    $('sheetbody').querySelectorAll('button[data-i]').forEach(el => { el.onclick = () => { Sfx.play('click'); const b = buttons[el.dataset.i]; if (b[1]() !== false) closeSheet(); }; });
  }
  function closeSheet() { $('sheet').hidden = true; sheetKeys = null; }
  const help = () => sheet(`<h2>How to play</h2><ul>
    <li><b>Goal:</b> gather what a new world needs on Luna and launch the Ark. The Ark button shows the list.</li>
    <li><b>Danger:</b> Luna drinks its water store. If it stays empty for ${R.GRACE} days, the game is lost.</li>
    <li>A <b>probe</b> surveys a world. A <b>seeder</b> founds a colony there. <b>Extractors</b> mine it. A <b>hauler</b> brings the material home.</li>
    <li>The orange line under the top bar says what to do next. "Show me" takes you to the button.</li>
    <li>${touch ? 'Tap a world on the map to see it. Swipe the map to reach the outer planets.' : 'Click a world to see it. Keys: Space pause, 1 2 3 speed, M sound, H help, Esc close.'}</li></ul>`, [['Close', () => {}, 'main']]);
  function arkSheet() {
    const res = s.colonies.moon.res;
    sheet(`<h2>The Ark</h2><p>All of this must be in Luna's store at the same time.</p>` +
      Object.entries(R.ARK).map(([r, n]) => `<div>${R.RES[r].n}: ${Math.min(n, Math.floor(res[r] || 0))} of ${n}<div id="arkbar"><i style="width:${Math.min(100, (res[r] || 0) / n * 100)}%"></i></div></div>`).join(''),
      R.arkReady(s) ? [['Launch the Ark', () => { if (!R.launchArk(s)) { end(); return false; } }, 'main'], ['Not yet', () => {}]] : [['Close', () => {}, 'main']]);
  }
  function menuSheet() {
    save();
    sheet(`<h2>Menu</h2><p>The game saves itself every few days.</p>`, [
      ['Back to the game', () => {}, 'main'],
      [Sfx.muted ? 'Sound on' : 'Sound off', () => { Sfx.mute(); menuSheet(); return false; }],
      ['How to play', () => { help(); return false; }],
      ['Save to a file', () => { exportFile(); toast('Save file downloaded.'); }],
      ['Load a file', () => { $('file').click(); return false; }],
      ['Title screen', () => { showTitle(); }],
    ]);
  }
  function end() {
    save(); const won = s.over === 'win'; Sfx.play(won ? 'win' : 'lose');
    sheet(won ? `<h2>The Ark has left</h2><p>Day ${s.day}. ${Object.keys(s.colonies).length} colonies stay behind to wave it off. A new world has its seed.</p>`
      : `<h2>Luna is silent</h2><p>The water ran out on day ${s.day}. Next time, settle Mars early and keep a hauler running water home.</p>`,
      [['New mission', () => { newMission(); }, 'main'], ['Title screen', () => { showTitle(); }]]);
  }

  /* ---------- title ---------- */
  function showTitle() {
    save(); closeSheet(); const old = stored();
    s = null; $('game').hidden = true; $('title').hidden = false;
    $('m-continue').hidden = !old || !!old.over; if (old && !old.over) $('m-continue').textContent = 'Continue, day ' + old.day;
    $('m-new').className = $('m-continue').hidden ? 'main' : '';
  }
  function newMission() { closeSheet(); const g = R.newGame(); play(g); sheet(`<h2>Day 1</h2><p>Earth is gone. The town on Luna is what is left of us, and it has water for about a year.</p><p>Gather what a new world needs, launch the Ark, and do not let Luna run dry.</p>`, [['Start', () => {}, 'main'], ['How to play', () => { help(); return false; }]]); }
  function play(g) { s = g; sel = 'moon'; spd = 1; acc = 0; panelKey = ''; $('title').hidden = true; $('game').hidden = false; buildMap(); render(); $('mapwrap').scrollLeft = 0; save(); if (s.over) end(); }
  $('m-new').onclick = () => { const old = stored(); if (old && !old.over) sheet(`<h2>Start over?</h2><p>Your mission on day ${old.day} will be replaced.</p>`, [['Keep my mission', () => {}, 'main'], ['Start over', () => { newMission(); return false; }]]); else newMission(); };
  $('m-continue').onclick = () => { const old = stored(); if (old) play(old); };
  $('m-import').onclick = () => $('file').click();
  $('m-help').onclick = help;

  /* ---------- map ---------- */
  const spot = {};
  const compact = () => innerHeight <= 700 || innerWidth <= 640;
  function buildMap() {
    const map = $('map'); map.querySelectorAll('button').forEach(b => b.remove());
    const planets = R.WORLDS.filter(w => w.order), small = compact();
    const top = small ? 30 : 44, step = small ? 40 : 46;
    map.style.height = small ? '140px' : '262px';
    map.style.minWidth = small && touch ? '940px' : '';
    planets.forEach((w, i) => {
      const x = 7 + i * 9.7, list = [w, ...R.WORLDS.filter(m => m.parent === w.id)];
      list.forEach((m, j) => {
        /* on a small screen a planet's moons stand side by side under it */
        const dx = small && list.length > 2 && j ? ((j - 1) % 2 ? 2.45 : -2.45) : 0, row = small && j ? 1 + Math.floor((j - 1) / 2) : j;
        spot[m.id] = { x: (x + dx) / 100, y: top + row * step + (small && j ? 6 : 0), moon: !!j };
        const b = document.createElement('button'); b.className = 'world' + (j ? ' moon' : '') + (small && j ? ' bare' : ''); b.dataset.w = m.id;
        b.style.left = (x + dx) + '%'; b.style.top = spot[m.id].y + 'px';
        b.title = m.name; b.setAttribute('aria-label', m.name); b.innerHTML = `<span>${m.name}</span>`;
        b.onclick = () => { sel = m.id; panelKey = ''; Sfx.play('click'); render(); };
        map.appendChild(b);
      });
    });
  }
  function drawSky(t) {
    const c = $('sky'), w = c.clientWidth, h = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    Art.stars(g, w, h, 4, 140, t);
    const sun = g.createRadialGradient(-30, 60, 0, -30, 60, 120); sun.addColorStop(0, '#ffe2a0'); sun.addColorStop(0.35, 'rgba(255,160,60,0.8)'); sun.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = sun; g.fillRect(0, 0, 100, h);
    for (const wd of R.WORLDS) {
      const p = spot[wd.id]; if (!p) continue;
      const x = p.x * w, y = p.y, r = wd.parent ? 9 : wd.gas ? 17 : wd.id === 'pluto' || wd.id === 'ceres' ? 9 : 13;
      Art.planet(g, wd, x, y, r);
      const st = s.survey[wd.id];
      if (st === 'colony') { g.strokeStyle = '#8ee6a4'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.stroke(); }
      else if (st === 'surveyed') { g.strokeStyle = '#ffc04a'; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.stroke(); g.setLineDash([]); }
    }
    for (const sh of s.fleet) {
      if (!sh.to) continue;
      const a = spot[sh.at], b = spot[sh.to], k = Math.min(1, Math.max(0, 1 - (sh.eta - (spd ? acc : 0)) / sh.total));
      const ax = a.x * w, ay = a.y, bx = b.x * w, by = b.y, cx = (ax + bx) / 2, cy = Math.min(ay, by) - 34;
      g.strokeStyle = 'rgba(143,212,255,0.35)'; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, bx, by); g.stroke(); g.setLineDash([]);
      const q = (u, v, z) => (1 - k) * (1 - k) * u + 2 * (1 - k) * k * v + k * k * z;
      const dx = 2 * (1 - k) * (cx - ax) + 2 * k * (bx - cx), dy = 2 * (1 - k) * (cy - ay) + 2 * k * (by - cy);
      Art.ship(g, sh.type, q(ax, cx, bx), q(ay, cy, by), 11, Math.atan2(dy, dx));
    }
  }

  /* ---------- panel ---------- */
  const cost = c => Object.entries(c).map(([r, a]) => a + ' ' + R.RES[r].n.toLowerCase()).join(', ');
  const chips = (res, only) => Object.keys(R.RES).filter(r => only ? only.includes(r) : (res[r] || 0) >= 1).map(r => `<span class="chip" style="--c:${R.RES[r].c}">${R.RES[r].n}${res ? `<b data-res="${r}">${Math.floor(res[r] || 0)}</b>` : ''}</span>`).join('');
  function shipCard(sh) {
    const col = s.colonies[sh.at], dest = R.destinations(s, sh), aboard = R.held(sh);
    let h = `<div class="ship"><div class="row"><canvas data-ship="${sh.type}" width="68" height="44"></canvas><b>${sh.name}</b>${sh.type === 'hauler' ? `<span>${aboard} of 100 aboard${aboard ? ': ' + cost(sh.cargo) : ''}</span>` : ''}</div>`;
    if (sh.repeat) h += `<div class="row">Waits here to run ${cost(sh.repeat.cargo)} to ${R.W(sh.repeat.to).name}.<button data-do="stop" data-id="${sh.id}">End the route</button></div>`;
    else {
      if (sh.type === 'hauler' && col) h += `<div class="row">Load: ${Object.keys(R.RES).filter(r => (col.res[r] || 0) >= 1).map(r => `<button data-do="load" data-id="${sh.id}" data-r="${r}" data-on="load-${sh.id}">${R.RES[r].n}</button>`).join('') || 'nothing to load yet'}${aboard ? `<button data-do="unload" data-id="${sh.id}">Unload</button>` : ''}</div>`;
      if (sh.type === 'hauler' && aboard) h += `<label class="tick"><input type="checkbox" id="rep-${sh.id}" checked> Repeat this run</label>`;
      h += `<div class="row">Send to: ${dest.map(w => `<button data-do="go" data-id="${sh.id}" data-to="${w.id}" data-on="go-${sh.id}">${w.name} <small>${R.travel(sh.at, w.id, sh.type)} d</small></button>`).join('') || (sh.type === 'probe' ? 'every world is surveyed' : sh.type === 'seeder' ? 'survey a world first' : 'you need a second colony')}</div>`;
    }
    return h + '</div>';
  }
  function panelHtml() {
    const w = R.W(sel), col = s.colonies[sel], st = s.survey[sel];
    let h = `<h2>${w.name}</h2><p class="sub">${w.desc} ${w.gas || w.dead ? '' : st === 'colony' ? 'Your colony.' : st === 'surveyed' ? 'Surveyed, not settled.' : 'Not surveyed.'}</p>`;
    const moons = R.WORLDS.filter(m => m.parent === sel);
    if (moons.length) h += `<div class="row">Moons: ${moons.map(m => `<button data-see="${m.id}">${m.name}</button>`).join('')}</div>`;
    if (!col) {
      if (w.res && st !== 'unknown') h += `<h3>Found here</h3><div class="chips">${chips(null, w.res)}</div>`;
      if (w.dead) h += '<p>Nothing is left to settle.</p>';
      else if (w.gas) h += '<p>Pick one of its moons on the map.</p>';
      else h += `<p>${st === 'unknown' ? 'Send a probe from a colony to learn what is here.' : 'Send a seeder from a colony to settle it.'}</p>`;
      const coming = s.fleet.filter(x => x.to === sel);
      if (coming.length) h += '<p>' + coming.map(x => x.name + ' is on the way.').join(' ') + '</p>';
      return h;
    }
    const p = R.power(s, sel), here = s.fleet.filter(x => x.at === sel && !x.to);
    h += `<h3>Store</h3><div class="chips">${chips(col.res)}</div>`;
    h += `<p class="sub">Power ${p.made} kW made, ${p.use} kW used. ${p.made < p.use ? '<b style="color:#ff9a8a">Mining has stopped.</b>' : 'Mines ' + R.output(s, sel) + ' a day of ' + w.res.map(r => R.RES[r].n.toLowerCase()).join(', ') + '.'}</p>`;
    if (here.length) h += '<h3>Ships here</h3>' + here.map(shipCard).join('');
    h += '<h3>Build</h3><div class="cards">' + Object.entries(R.BLDG).filter(([id]) => id !== 'habitat' || sel === 'moon').map(([id, b]) => {
      const why = R.whyNotBuild(s, sel, id);
      return `<div class="card2"><b>${b.n} ×${col.bld[id] || 0}</b><p>${b.d}</p><span class="cost">${cost(b.c)}</span><button data-do="build" data-id="${id}" data-on="b-${id}" class="${why ? 'off' : ''}">Build</button>${why ? `<span class="why">${why}</span>` : ''}</div>`;
    }).join('') + '</div><h3>Ships</h3><div class="cards">' + Object.entries(R.SHIPS).map(([id, b]) => {
      const why = R.whyNotShip(s, sel, id);
      return `<div class="card2"><b>${b.n}</b><p>${b.d}</p><span class="cost">${cost(b.c)}</span><button data-do="ship" data-id="${id}" data-on="s-${id}" class="${why ? 'off' : ''}">Construct</button>${why ? `<span class="why">${why}</span>` : ''}</div>`;
    }).join('') + '</div>';
    return h;
  }
  $('panel').addEventListener('click', e => {
    const see = e.target.closest('button[data-see]'); if (see && s) { sel = see.dataset.see; panelKey = ''; Sfx.play('click'); return render(); }
    const b = e.target.closest('button[data-do]'); if (!b || !s) return;
    const d = b.dataset; let why = '', sound = 'click';
    if (d.do === 'build') why = R.build(s, sel, d.id);
    else if (d.do === 'ship') why = R.buildShip(s, sel, d.id);
    else if (d.do === 'load') { if (!R.loadCargo(s, +d.id, d.r, 100)) why = 'The hold is full'; }
    else if (d.do === 'unload') R.unload(s, +d.id);
    else if (d.do === 'stop') R.stopRoute(s, +d.id);
    else if (d.do === 'go') { const t = $('rep-' + d.id); why = R.launch(s, +d.id, d.to, !!(t && t.checked)); sound = 'launch'; }
    if (why) { Sfx.play('no'); toast(why + '.'); } else { Sfx.play(sound); save(); }
    panelKey = ''; render();
  });
  /* while a finger or the mouse is down the panel is not redrawn under it */
  $('panel').addEventListener('pointerdown', () => { hold = true; });
  ['pointerup', 'pointercancel'].forEach(ev => addEventListener(ev, () => setTimeout(() => { hold = false; }, 50)));

  /* ---------- render ---------- */
  function render() {
    if (!s) return;
    const days = R.waterDays(s);
    $('day').textContent = s.day; $('water').textContent = days + ' days'; $('waterbox').className = 'stat water' + (days <= 0 ? ' dry' : days <= 120 ? ' low' : '');
    $('arkpct').textContent = Math.floor(R.arkShare(s) * 100) + '%';
    document.querySelectorAll('[data-spd]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.spd === spd));
    const n = R.nextStep(s); $('nexttext').textContent = s.over ? '' : 'Next: ' + n.text;
    document.querySelectorAll('.world').forEach(b => { b.classList.remove('colony', 'surveyed', 'unknown', 'sel'); b.classList.add(s.survey[b.dataset.w]); if (b.dataset.w === sel) b.classList.add('sel'); b.classList.toggle('glow', n.world === b.dataset.w && sel !== n.world); });
    /* rebuild the panel only when something that changes its buttons changed */
    const col = s.colonies[sel];
    const key = JSON.stringify([sel, s.survey, s.fleet.map(x => [x.id, x.at, x.to, x.cargo, !!x.repeat]), col && col.bld, col && Object.keys(R.BLDG).map(id => R.whyNotBuild(s, sel, id) ? 1 : 0), col && Object.keys(R.SHIPS).map(id => R.whyNotShip(s, sel, id) ? 1 : 0), col && Object.keys(R.RES).map(r => (col.res[r] || 0) >= 1)]);
    if (key !== panelKey && !hold) {
      panelKey = key; const ticks = {}; $('panel').querySelectorAll('input').forEach(i => { ticks[i.id] = i.checked; });
      $('panel').innerHTML = panelHtml();
      $('panel').querySelectorAll('input').forEach(i => { if (i.id in ticks) i.checked = ticks[i.id]; });
      $('panel').querySelectorAll('canvas[data-ship]').forEach(c => Art.ship(c.getContext('2d'), c.dataset.ship, 40, 22, 30, 0));
    } else if (col) {
      $('panel').querySelectorAll('[data-res]').forEach(el => { el.textContent = Math.floor(col.res[el.dataset.res] || 0); });
      $('panel').querySelectorAll('.card2 button[data-do]').forEach(el => { const why = el.dataset.do === 'build' ? R.whyNotBuild(s, sel, el.dataset.id) : R.whyNotShip(s, sel, el.dataset.id), w = el.parentNode.querySelector('.why'); if (w && why) w.textContent = why; });
    }
    $('panel').querySelectorAll('[data-on]').forEach(el => el.classList.toggle('glow', el.dataset.on === n.on && (!n.to || el.dataset.to === n.to) && (!n.r || el.dataset.r === n.r) && sel === n.world && !el.classList.contains('off')));
    $('arkbtn').classList.toggle('glow', n.on === 'ark');
    document.querySelector('.speeds').classList.toggle('glow', n.on === 'speed' && spd === 0);
    const top = s.log[s.log.length - 1], sig = s.log.length + '|' + (top && top.day + top.text);
    if ($('log').dataset.sig !== sig) { $('log').dataset.sig = sig; $('log').innerHTML = s.log.slice().reverse().map(l => `<div class="${esc(l.type)}">Day ${l.day}: ${esc(l.text)}</div>`).join(''); }
  }
  $('shownext').onclick = () => {
    const n = R.nextStep(s); Sfx.play('click');
    if (n.on === 'ark') return arkSheet();
    if (n.on === 'speed') { spd = spd ? spd : 1; render(); return toast('Time is running.'); }
    sel = n.world; panelKey = ''; render();
    const btn = $('map').querySelector(`[data-w="${sel}"]`); if (btn) $('mapwrap').scrollTo({ left: btn.offsetLeft - $('mapwrap').clientWidth / 2, behavior: 'smooth' });
    const el = $('panel').querySelector(`[data-on="${n.on}"]` + (n.to ? `[data-to="${n.to}"]` : '') + (n.r ? `[data-r="${n.r}"]` : '')); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  $('arkbtn').onclick = () => { Sfx.play('click'); arkSheet(); };
  $('menubtn').onclick = () => { Sfx.play('click'); menuSheet(); };
  document.querySelectorAll('[data-spd]').forEach(b => { b.onclick = () => { spd = +b.dataset.spd; Sfx.play('click'); render(); }; });

  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'm' || e.key === 'M') { Sfx.mute(); return toast(Sfx.muted ? 'Sound off' : 'Sound on'); }
    if (!$('sheet').hidden) { if (e.key === 'Escape') closeSheet(); return; }
    if (!s) return;
    if (e.key === ' ') { e.preventDefault(); spd = spd ? 0 : 1; }
    else if ('123'.includes(e.key)) spd = [1, 3, 10][e.key - 1];
    else if (e.key === 'h' || e.key === 'H') return help();
    else if (e.key === 'Escape') return menuSheet();
    else return;
    render();
  });

  /* ---------- the clock ---------- */
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (ms - last) / 1000 || 0); last = ms;
    if (!$('title').hidden) {
      const c = $('scene'), dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); Art.title(g, w, h, ms / 1000 + 6);
      return;
    }
    if (!s) return;
    if (spd && !s.over && $('sheet').hidden && !document.hidden) {
      acc += dt * spd / 0.9;
      while (acc >= 1 && !s.over) {
        acc -= 1; const ev = R.step(s); dirty = true;
        for (const e of ev) if (e !== 'win' && e !== 'lose') Sfx.play(e);
        if (ev.includes('warn')) { spd = 0; acc = 0; toast(s.log[s.log.length - 1].text + ' Paused.'); }
        if (s.day % 10 === 0) save();
        if (s.over) end();
      }
    }
    if (dirty) { dirty = false; render(); }
    drawSky(ms / 1000);
  }
  document.addEventListener('visibilitychange', () => { Sfx.hide(document.hidden); if (document.hidden) save(); });
  addEventListener('pagehide', save);
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (s) { buildMap(); panelKey = ''; render(); } }, 150); });

  /* ---------- boot: studio card, name, version, then any key ---------- */
  const bar = $('bootbar'), line = $('bootline');
  bar.style.width = '100%'; line.textContent = (touch ? 'Tap to start' : 'Press any key') + '. Headphones recommended.';
  function go() { removeEventListener('keydown', onKey, true); $('boot').hidden = true; showTitle(); }
  function onKey(e) { if (!e.metaKey && !e.ctrlKey) { e.stopPropagation(); e.preventDefault(); go(); } }
  addEventListener('keydown', onKey, true);
  $('boot').addEventListener('click', go);
  requestAnimationFrame(frame);
})();
