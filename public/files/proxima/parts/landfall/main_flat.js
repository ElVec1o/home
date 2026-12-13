/* Landfall: the picture and the controls. Rules are in model.js (planet) and colony.js (people); this file only reads state and calls them. */
(function () {
  'use strict';
  const M = window.PlanetModel, C = window.Colony, Shell = window.Shell;
  const { NB, NS, DTH, THETA } = M;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'proxima-landfall-v1';   // bump the number when the save layout changes: an old save is ignored, not crashed on
  const SPEEDS = [0, 1, 6, 25];             // years per second

  let S = null, speedIx = 0, acc = 0, overlay = 'surface', tool = null, hover = -1, cur = { b: 14, s: 0 }, kbd = false;
  let dirty = true, uiDirty = true, lastFrame = performance.now(), lastUI = 0, lastSave = 0;
  let chosen = 'sheltered';

  /* ---------- storage that may be blocked ---------- */
  const mem = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
  };
  function pack(S) {
    const o = {};
    for (const k in S) {
      if (typeof S[k] === 'function' || k === 'elev' || k === 'rankFrac') continue;
      o[k] = S[k];
    }
    return JSON.stringify(o, (k, v) => (ArrayBuffer.isView(v) ? { __ta: Array.from(v) } : v));
  }
  function unpack(json) {
    const o = JSON.parse(json, (k, v) => (v && v.__ta ? v.__ta : v));
    const S2 = M.create(o.presetKey, o.seed);
    for (const k in o) {
      if (k === 'colony') continue;
      if (ArrayBuffer.isView(S2[k])) S2[k].set(o[k]); else S2[k] = o[k];
    }
    if (o.colony) { S2.colony = o.colony; S2.colony.at = Uint8Array.from(o.colony.at); S2.colony.claim = Uint8Array.from(o.colony.claim); }
    return S2;
  }
  function save() { try { if (S) store.set(SAVE_KEY, pack(S)); lastSave = S ? S.year : 0; } catch (e) { /* too big or blocked: play on */ } }
  function loadSave() { const j = store.get(SAVE_KEY); if (!j) return null; try { return unpack(j); } catch (e) { return null; } }

  /* ---------- map geometry: pixel to cell ---------- */
  const R = 360, Rm = R - 6;
  const buf = document.createElement('canvas'); buf.width = buf.height = R * 2;
  const bctx = buf.getContext('2d');
  const img = bctx.createImageData(R * 2, R * 2);
  const pixCell = new Int32Array(R * 4 * R), pixTheta = new Float32Array(R * 4 * R);
  for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
    const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.hypot(dx, dy);
    if (r > Rm) { pixCell[y * R * 2 + x] = -1; continue; }
    const th = r / Rm * Math.PI, ph = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    pixCell[y * R * 2 + x] = Math.min(NB - 1, Math.floor(th / DTH)) * NS + Math.min(NS - 1, Math.floor(ph / (Math.PI * 2) * NS));
    pixTheta[y * R * 2 + x] = th;
  }
  function cellXY(c) {
    const b = (c / NS) | 0, s = c % NS, r = (b + 0.5) * DTH / Math.PI * Rm, ph = (s + 0.5) / NS * Math.PI * 2;
    return [R + r * Math.cos(ph), R + r * Math.sin(ph)];
  }

  /* ---------- colours (the palette in the studio style sheet; no decorative accent) ---------- */
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  function ramp(stops, v) {
    if (v <= stops[0][0]) return stops[0].slice(1);
    for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return mix(stops[i - 1].slice(1), stops[i].slice(1), (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    return stops[stops.length - 1].slice(1);
  }
  const TEMP_RAMP = [[150, 20, 20, 90], [220, 40, 80, 190], [255, 90, 170, 230], [273, 225, 240, 250], [285, 120, 200, 120], [300, 240, 220, 80], [330, 240, 120, 50], [380, 200, 40, 40]];
  const lightFactor = (th) => (th < Math.PI / 2 ? 0.62 + 0.38 * Math.cos(th) : Math.max(0.34, 0.62 - (th - Math.PI / 2) * 1.6));

  function cellColor(S, c, th) {
    const type = S.cellType[c], e = S.elev[c], bio = S.bio[c], cover = Math.min(1, S.W);
    let col;
    if (overlay === 'temp') col = ramp(TEMP_RAMP, S.cellT[c]);
    else if (overlay === 'hab') {
      const h = S.hab[c];
      if (h === 2) col = [63, 224, 143]; else if (h === 1) col = [255, 138, 60];
      else if (type === 1) col = [32, 56, 100]; else if (type === 2 || type === 3) col = [120, 135, 160]; else col = [74, 70, 84];
    } else if (overlay === 'bio') {
      const base = type === 1 ? [18, 30, 58] : (type === 2 || type === 3) ? [60, 66, 80] : [44, 40, 38];
      col = mix(base, [63, 224, 143], Math.min(1, bio * 1.1));
    } else {
      if (type === 1) {
        col = mix([70, 135, 205], [14, 38, 105], Math.pow(clamp01((cover - S.rankFrac[c]) / Math.max(0.05, cover)), 0.7));
        col = mix(col, [40, 175, 130], Math.min(0.85, bio));
      } else if (type === 2) col = [222, 236, 248];
      else if (type === 3) col = [240, 244, 250];
      else { col = mix([128, 108, 84], [168, 146, 112], clamp01((e - 0.35) * 2.2)); col = mix(col, [38, 118, 58], Math.min(0.95, bio)); }
      const lf = lightFactor(th); col = [col[0] * lf * 1.04, col[1] * lf * 0.95, col[2] * lf * 0.88];
      if (overlay === 'colony' && S.colony && S.colony.claim[c] > 0 && type !== 1 && type !== 2) col = mix(col, [230, 235, 245], 0.4);
    }
    if (overlay === 'colony' && S.colony && S.colony.claim[c] > 0 && type !== 1 && type !== 2 && !(overlay === 'surface')) {
      /* handled above for the Colony view */
    }
    return col;
  }

  /* ---------- building shapes, drawn (never a font glyph) ---------- */
  function glyph(ctx, type, x, y, k, stroke, idle) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.lineWidth = 1.7 / k * 1.0; ctx.lineJoin = 'miter'; ctx.strokeStyle = stroke; ctx.fillStyle = '#06070d';
    ctx.beginPath();
    switch (type) {
      case 'dome': ctx.moveTo(-1, 0.7); ctx.arc(0, 0.7, 1, Math.PI, 0); ctx.closePath(); break;
      case 'open': ctx.moveTo(-0.85, 0.85); ctx.lineTo(-0.85, -0.05); ctx.lineTo(0, -0.95); ctx.lineTo(0.85, -0.05); ctx.lineTo(0.85, 0.85); ctx.closePath(); break;
      case 'hydro': ctx.rect(-0.95, -0.7, 1.9, 1.4); break;
      case 'field': ctx.moveTo(0, -1); ctx.lineTo(1, 0); ctx.lineTo(0, 1); ctx.lineTo(-1, 0); ctx.closePath(); break;
      case 'reactor': ctx.arc(0, 0, 0.95, 0, 7); break;
      case 'solar': ctx.moveTo(-1, 0.6); ctx.lineTo(-0.55, -0.6); ctx.lineTo(1, -0.6); ctx.lineTo(0.55, 0.6); ctx.closePath(); break;
      case 'foundry': ctx.moveTo(-0.95, 0.8); ctx.lineTo(-0.95, -0.1); ctx.lineTo(0.2, -0.1); ctx.lineTo(0.2, -0.95); ctx.lineTo(0.6, -0.95); ctx.lineTo(0.6, -0.1); ctx.lineTo(0.95, -0.1); ctx.lineTo(0.95, 0.8); ctx.closePath(); break;
    }
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    if (type === 'hydro') { ctx.moveTo(-0.3, -0.7); ctx.lineTo(-0.3, 0.7); ctx.moveTo(0.3, -0.7); ctx.lineTo(0.3, 0.7); }
    if (type === 'reactor') ctx.arc(0, 0, 0.3, 0, 7);
    if (type === 'field') { ctx.moveTo(-0.5, 0.5); ctx.lineTo(0.5, -0.5); }
    if (type === 'solar') { ctx.moveTo(-0.1, 0.6); ctx.lineTo(0.3, -0.6); }
    if (type === 'dome') { ctx.moveTo(-1, 0.7); ctx.lineTo(1, 0.7); }
    ctx.stroke();
    if (idle) { ctx.strokeStyle = '#ff4d7d'; ctx.lineWidth = 2.2 / k; ctx.beginPath(); ctx.moveTo(-1.1, -1.1); ctx.lineTo(1.1, 1.1); ctx.moveTo(1.1, -1.1); ctx.lineTo(-1.1, 1.1); ctx.stroke(); }
    ctx.restore();
  }

  /* ---------- drawing ---------- */
  function renderMap(target, withMarks) {
    const d = img.data;
    for (let i = 0; i < pixCell.length; i++) {
      const c = pixCell[i], o = i * 4;
      if (c < 0) { d[o] = 10; d[o + 1] = 11; d[o + 2] = 11; d[o + 3] = 255; continue; }
      const col = cellColor(S, c, pixTheta[i]); d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(buf, 0, 0);
    const p = Math.min(1, S.diag.ptot / 1.5);
    if (p > 0.02) {
      const g = ctx.createRadialGradient(R, R, Rm - 4, R, R, Rm + 6);
      g.addColorStop(0, 'rgba(155,165,169,0)'); g.addColorStop(0.6, `rgba(155,165,169,${0.35 * p})`); g.addColorStop(1, 'rgba(155,165,169,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(R, R, Rm + 6, 0, 7); ctx.fill();
    }
    if (!withMarks) return;
    ctx.strokeStyle = 'rgba(230,235,245,.4)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(R, R, Rm / 2, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '700 13px "Source Sans Pro", sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230,235,245,.8)';
    ctx.fillText('TERMINATOR', R, R - Rm / 2 - 7);
    ctx.fillText('SUBSTELLAR', R, R + 20);
    ctx.fillText('ANTISTELLAR (NIGHT)', R, R * 2 - 12);
    ctx.fillStyle = '#8ee6ff'; ctx.beginPath(); ctx.arc(R, R, 4, 0, 7); ctx.fill();
    // ghost: where the chosen tool would land and what it would claim
    if (S.colony && tool && hover >= 0) {
      const t = tool === 'demolish' ? null : tool, res = t ? C.canBuild(S, hover, t) : { ok: S.colony.at[hover] !== 0 };
      const col = res.ok ? '255,138,60' : '255,77,125';
      if (t && C.BUILD[t].radius) {
        ctx.fillStyle = `rgba(${col},.22)`;
        for (const i of C.capCells(hover, C.BUILD[t].radius)) { const [x, y] = cellXY(i); ctx.fillRect(x - 4, y - 4, 8, 8); }
      }
      const [x, y] = cellXY(hover);
      ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
    }
    if (S.colony) for (const b of S.colony.list) { const [x, y] = cellXY(b.c); glyph(ctx, b.type, x, y, 5, b.ok ? '#e6ebf5' : '#ff4d7d', !b.ok); }
    if (kbd) { const c = cur.b * NS + cur.s, [x, y] = cellXY(c); ctx.strokeStyle = '#e6ebf5'; ctx.lineWidth = 2; ctx.strokeRect(x - 10, y - 10, 20, 20); }
    if (S.flareNow > 0) { ctx.fillStyle = 'rgba(255,77,125,.14)'; ctx.fillRect(0, 0, R * 2, R * 2); }
  }

  const LEGENDS = {
    surface: [['#4687cd', 'Liquid water'], ['#dceaf8', 'Ice'], ['#806c54', 'Rock'], ['#26763a', 'Life']],
    temp: [['#28508f', 'Under 255 K'], ['#e1f0fa', '273 K'], ['#78c878', '285 K'], ['#f0dc50', '300 K'], ['#f07832', '330 K and up']],
    hab: [['#3fe08f', 'Open-air habitable'], ['#ff8a3c', 'Domes only'], ['#4a4654', 'Uninhabitable'], ['#203864', 'Water']],
    bio: [['#2c2826', 'Barren'], ['#3fe08f', 'Dense life']],
    colony: [['#e6ebf5', 'Land worked by a settlement'], ['#806c54', 'Unclaimed']],
  };
  const OVERLAYS = { surface: 'Surface', temp: 'Heat', hab: 'Habitat', bio: 'Life', colony: 'Colony' };
  function buildOverlays() {
    const box = $('overlays'); box.innerHTML = '';
    for (const k in OVERLAYS) {
      const b = document.createElement('button'); b.textContent = OVERLAYS[k]; b.className = k === overlay ? 'on' : '';
      b.onclick = () => { overlay = k; dirty = true; buildOverlays(); }; box.appendChild(b);
    }
    $('legend').innerHTML = LEGENDS[overlay].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
  }

  /* ---------- charts ---------- */
  function chart(canvas, o) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, pad = { l: 44, r: 8, t: 8, b: 22 };
    ctx.clearRect(0, 0, W, H);
    const X = (v) => pad.l + (v - o.xmin) / (o.xmax - o.xmin) * (W - pad.l - pad.r), Y = (v) => H - pad.b - (v - o.ymin) / (o.ymax - o.ymin) * (H - pad.t - pad.b);
    ctx.strokeStyle = '#181c2b'; ctx.fillStyle = '#98a2bd'; ctx.font = '500 12px "Source Sans Pro", sans-serif'; ctx.lineWidth = 1; ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) { const v = o.ymin + (o.ymax - o.ymin) * i / 4, y = Y(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke(); ctx.fillText(o.yfmt ? o.yfmt(v) : v.toFixed(0), pad.l - 5, y + 4); }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) { const v = o.xmin + (o.xmax - o.xmin) * i / 4; ctx.fillText(o.xfmt ? o.xfmt(v) : v.toFixed(0), X(v), H - 6); }
    for (const h of o.hlines || []) { ctx.strokeStyle = h.color; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(pad.l, Y(h.y)); ctx.lineTo(W - pad.r, Y(h.y)); ctx.stroke(); ctx.setLineDash([]); }
    for (const v of o.vlines || []) { ctx.strokeStyle = '#30385a'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X(v), pad.t); ctx.lineTo(X(v), H - pad.b); ctx.stroke(); ctx.setLineDash([]); }
    for (const s of o.series) {
      ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.beginPath();
      s.pts.forEach(([x, y], i) => { const px = X(x), py = Math.max(pad.t, Math.min(H - pad.b, Y(y))); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
    }
  }
  function drawCharts() {
    const pts = []; for (let b = 0; b < NB; b++) pts.push([THETA[b] * 180 / Math.PI, S.T[b]]);
    chart($('c-profile'), { xmin: 0, xmax: 180, ymin: 80, ymax: 360, xfmt: (v) => v.toFixed(0) + ' deg', vlines: [90], hlines: [{ y: 273.15, color: '#98a2bd' }, { y: S.diag.frost, color: '#4a5578' }], series: [{ color: '#e6ebf5', pts }] });
    const h = S.colony ? S.colony.hist : [], first = Math.max(0, S.year - 400), sel = h.filter((q) => q.y >= first);
    const maxPop = Math.max(20000, ...sel.map((q) => q.pop)) * 1.1;
    chart($('c-hist'), { xmin: first, xmax: Math.max(first + 50, S.year), ymin: 0, ymax: maxPop, xfmt: (v) => 'y' + v.toFixed(0), yfmt: (v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : v.toFixed(0)),
      series: [{ color: '#e6ebf5', pts: sel.map((q) => [q.y, q.pop]) }, { color: '#ff8a3c', pts: sel.map((q) => [q.y, q.col * maxPop]) }] });
    $('hist-legend').innerHTML = 'Bone line: people. Ochre line: share of land settled (full height is 100%).';
  }

  /* ---------- panels ---------- */
  const kv = (k, v, cls) => `<div class="kv"><span>${k}</span><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  function ring(frac, text, label, state) {
    const circ = 2 * Math.PI * 30, f = Math.max(0, Math.min(1, frac)), col = state === 'bad' ? '#ff4d7d' : state === 'want' ? '#ff8a3c' : '#3fe08f';
    return `<div class="gauge"><svg viewBox="0 0 80 80" role="img" aria-label="${label} ${text}"><circle cx="40" cy="40" r="30" fill="none" stroke="#06070d" stroke-width="9"/><circle cx="40" cy="40" r="30" fill="none" stroke="${col}" stroke-width="9" stroke-dasharray="${(circ * f).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle" font-family="Source Sans Pro" font-weight="700" font-size="${text.length > 4 ? 15 : 18}" fill="#e6ebf5" textLength="${text.length > 3 ? 44 : 0}" lengthAdjust="spacingAndGlyphs">${text}</text></svg><small>${label}</small></div>`;
  }
  const st = (v, warn, bad) => (v < bad ? 'bad' : v < warn ? 'want' : 'ok');

  function buildPalette() {
    const box = $('palette'); box.innerHTML = '';
    for (const t of C.ORDER) {
      const B = C.BUILD[t], b = document.createElement('button'); b.dataset.t = t;
      b.innerHTML = `<canvas width="60" height="60"></canvas><span>${B.name}<i data-cost></i></span>`;
      const cv = b.querySelector('canvas'); const g = cv.getContext('2d'); glyph(g, t, 30, 30, 20, '#e6ebf5', false);
      b.onclick = () => { setTool(tool === t ? null : t); };
      b.setAttribute('data-tip', B.blurb);
      box.appendChild(b);
    }
    const d = document.createElement('button'); d.className = 'wide'; d.dataset.t = 'demolish'; d.textContent = 'Remove building (half back)';
    d.onclick = () => setTool(tool === 'demolish' ? null : 'demolish'); box.appendChild(d);
  }
  function setTool(t) { tool = t; refreshPalette(); dirty = true; }
  function refreshPalette() {
    document.querySelectorAll('#palette button').forEach((b) => {
      const t = b.dataset.t; b.classList.toggle('on', tool === t);
      const i = b.querySelector('[data-cost]'); if (i && S) i.textContent = C.cost(S, t) + ' IND';
    });
    $('buildmode').textContent = tool ? (tool === 'demolish' ? 'removing' : C.BUILD[tool].name) : '';
  }

  function buildPrograms() {
    const box = $('programs'); box.innerHTML = '';
    for (const k in M.PROGRAMS) {
      const P = M.PROGRAMS[k], d = document.createElement('div'); d.className = 'prog';
      d.innerHTML = `<div class="top"><b>${P.label}</b><span id="pl-${k}"></span></div><small>${P.desc}</small><input type="range" min="0" max="${P.max}" step="1" value="0" id="pr-${k}" aria-label="${P.label}">`;
      box.appendChild(d); d.querySelector('input').oninput = (e) => { S.levels[k] = +e.target.value; updateUI(); };
    }
  }

  function rangeBar(key, label, max, f) {
    const e = M.estimate(S, key), lo = e.lo / max * 100, hi = Math.min(100, e.hi / max * 100);
    return `<div class="est"><div class="kv"><span>${label}</span><b>${e.exact ? f(e.truth) : `${f(e.lo)} to ${f(e.hi)}`}</b></div><div class="track"><div class="range${e.exact ? ' exact' : ''}" style="left:${lo}%;width:${Math.max(1.5, hi - lo)}%"></div></div></div>`;
  }

  function updateUI() {
    const d = S.diag, K = S.colony, r = d.rad;
    $('r-year').textContent = S.year; $('r-ip').textContent = Math.round(S.ip); $('r-inc').textContent = '+' + S.income.toFixed(0);
    $('r-pop').textContent = K ? fmt(K.pop) : '0'; $('r-rank').textContent = K ? C.rank(S) : d.rank;
    $('r-goal').style.width = Math.min(100, S.goalYears / 20 * 100) + '%';
    $('colrank').textContent = K ? C.rank(S) : '';
    refreshPalette();
    // NOW and banner
    const now = K ? C.now(S) : '';
    const np = $('nowplate'); $('now').textContent = now;
    np.className = 'plate now' + (K && (K.lost || K.foodRatio < 0.95 || K.powerRatio < 0.9) ? ' alarm' : '') + (S.won ? ' done' : '');
    const ban = $('banner');
    if (K && K.lost) { ban.className = 'banner lose'; ban.textContent = 'The colony is lost. ' + K.lostWhy; }
    else if (S.won) { ban.className = 'banner win'; ban.textContent = 'Landfall complete. The settlements hold. Keep playing if you like.'; }
    else if (S.survey >= 1 && S.flareNow === 0 && S.nextFlare - S.year <= 2) { ban.className = 'banner warn'; ban.textContent = 'Flare warning: a superflare is expected within two years.'; }
    else { ban.className = 'banner'; ban.textContent = ''; }
    // colony
    if (K) {
      $('gauges').innerHTML = ring(K.foodRatio / 1.2, Math.round(K.foodRatio * 100) + '%', 'Food', st(K.foodRatio, 1, 0.9)) + ring(K.powerRatio, Math.round(K.powerRatio * 100) + '%', 'Power', st(K.powerRatio, 1, 0.9))
        + ring(K.morale / 100, Math.round(K.morale), 'Morale', st(K.morale, 50, 25)) + ring(K.housing ? K.pop / K.housing : 0, K.housing ? Math.round(K.pop / K.housing * 100) + '%' : '0%', 'Beds used', K.pop > K.housing * 1.02 ? 'bad' : K.pop > K.housing * 0.97 ? 'want' : 'ok');
      $('colkv').innerHTML = kv('People', fmt(K.pop)) + kv('Beds', fmt(K.housing)) + kv('Land settled', (K.colonised * 100).toFixed(0) + '%', K.colonised >= C.GOAL.colonised ? 'ok' : '')
        + kv('Workers / jobs', fmt(K.workers) + ' / ' + fmt(K.jobs), K.labourFill < 1 ? 'want' : '') + kv('Buildings', K.list.length + (K.list.some((b) => !b.ok) ? ' (' + K.list.filter((b) => !b.ok).length + ' idle)' : ''), K.list.some((b) => !b.ok) ? 'bad' : '')
        + kv('Goal needs', fmt(C.GOAL.pop) + ' people', K.pop >= C.GOAL.pop ? 'ok' : '');
    }
    // planet
    const o2ok = S.pO2 >= 0.15 && S.pO2 <= 0.4;
    $('atm').innerHTML = kv('Pressure', d.ptot.toFixed(2) + ' bar', d.ptot >= 0.5 ? 'ok' : 'want') + kv('N2', S.pN2.toFixed(2) + ' bar') + kv('O2', S.pO2.toFixed(3) + ' bar', o2ok ? 'ok' : 'want') + kv('CO2', S.pCO2.toFixed(3) + ' bar', S.pCO2 < 0.01 ? 'ok' : 'want')
      + kv('CO2 frozen on night side', S.co2ice.toFixed(3) + ' bar') + kv('O2 still absorbed by rock', S.o2sink.toFixed(3) + ' bar') + kv('Greenhouse gas', S.ghg.toFixed(2)) + kv('Water inventory', S.W.toFixed(2)) + kv('Liquid ocean', (d.liqFrac * 100).toFixed(0) + '% of surface') + kv('Ice', (d.iceFrac * 100).toFixed(0) + '% of surface');
    $('climate').innerHTML = kv('Day side', d.Tday.toFixed(0) + ' K') + kv('Terminator ring', d.Tterm.toFixed(0) + ' K') + kv('Night side', d.Tnight.toFixed(0) + ' K') + kv('Global mean', d.Tglob.toFixed(0) + ' K')
      + kv('CO2 frost point', d.frost.toFixed(0) + ' K') + kv('Shield (field + L1)', (d.shield * 100).toFixed(0) + '%') + kv('Particle dose', r.particle.toFixed(2)) + kv('UV (ozone ' + (r.ozone * 100).toFixed(0) + '%)', r.uv.toFixed(2))
      + kv('Radiation index', r.index.toFixed(2), r.index < 0.35 ? 'ok' : 'bad') + kv('Mean life cover', (d.bioMean * 100).toFixed(1) + '%') + kv('Open-air land', (d.openOfLand * 100).toFixed(0) + '%') + kv('Domes-only land', (d.domeOfLand * 100).toFixed(0) + '%');
    let upkeep = 0;
    for (const k in M.PROGRAMS) { const P = M.PROGRAMS[k]; upkeep += P.cost * S.levels[k]; $('pl-' + k).textContent = `level ${S.levels[k]}, ${P.cost * S.levels[k]} IND/yr`; const sl = $('pr-' + k); if (+sl.value !== S.levels[k]) sl.value = S.levels[k]; }
    $('effline').textContent = upkeep ? `${upkeep}/yr, ${(S.efficiency * 100).toFixed(0)}% funded` : 'none running';
    const tier = S.shieldTier, nxt = M.SHIELD_TIERS[Math.min(3, tier + 1)];
    $('sh-state').innerHTML = `<div class="kv"><span>Now</span><b>${M.SHIELD_TIERS[tier].name}</b></div><div class="kv"><span>Artificial shielding</span><b>${(S.artShield * 100).toFixed(0)}%</b></div>` + (tier < 3 ? `<div class="hint">Next: ${nxt.name}, ${nxt.cost} Industry (${S.shieldProgress.toFixed(0)} paid). Draws up to 40 per year.</div>` : '<div class="hint">Complete.</div>');
    $('sh-bar').style.width = tier < 3 ? (S.shieldProgress / nxt.cost * 100) + '%' : '100%';
    $('sh-btn').disabled = tier >= 3; $('sh-btn').textContent = S.buildingShield ? 'Pause building' : 'Start building';
    // survey
    $('svl').textContent = S.survey; $('survey').disabled = S.survey >= 3 || S.ip < M.SURVEY_COST[S.survey];
    $('survey-cost').textContent = S.survey >= 3 ? 'Fully surveyed.' : `Next: ${M.SURVEY_COST[S.survey]} Industry.`;
    $('estimates').innerHTML = rangeBar('field', 'Magnetic field (0 to 1)', 1, (v) => v.toFixed(2)) + rangeBar('flare', 'Flare severity', 2.2, (v) => v.toFixed(2)) + rangeBar('W', 'Water inventory', 1.2, (v) => v.toFixed(2)) + rangeBar('volc', 'Volcanic outgassing', 1.4, (v) => v.toFixed(2));
    $('log').innerHTML = S.log.slice(-60).reverse().map((l) => `<div class="${l.kind}">Year ${l.year}. ${l.msg}</div>`).join('');
    if (document.querySelector('#overlays button.on') && false) buildOverlays();
  }

  /* ---------- hover and clicks on the map ---------- */
  const TYPE = ['Land', 'Liquid water', 'Ice', 'Snow-covered land'], NAMES = (t) => C.BUILD[t].name;
  function cellTip(c) {
    const th = (((c / NS) | 0) + 0.5) * DTH * 180 / Math.PI;
    let t = `${TYPE[S.cellType[c]]}, ${th.toFixed(0)} deg from the star point\n${S.cellT[c].toFixed(0)} K (${(S.cellT[c] - 273.15).toFixed(0)} C), life ${(S.bio[c] * 100).toFixed(0)}%\n${['Not habitable', 'Domes only', 'Open-air habitable'][S.hab[c]]}`;
    if (S.colony) {
      const at = S.colony.at[c]; if (at) { const b = S.colony.list.find((q) => q.c === c); t += `\n${NAMES(C.ORDER[at - 1])}${b && !b.ok ? ' (IDLE: conditions no longer allow it)' : ''}`; }
      if (tool && tool !== 'demolish') { const r = C.canBuild(S, c, tool); t += `\n${r.ok ? 'Build here: ' + C.cost(S, tool) + ' Industry' : 'Cannot build: ' + r.why}`; }
      if (tool === 'demolish') t += at ? '\nClick to remove' : '\nNothing to remove';
    }
    return t;
  }
  function cellAtEvent(ev) {
    const cv = $('map'), r = cv.getBoundingClientRect(), x = Math.floor((ev.clientX - r.left) / r.width * R * 2), y = Math.floor((ev.clientY - r.top) / r.height * R * 2);
    return (x >= 0 && y >= 0 && x < R * 2 && y < R * 2) ? pixCell[y * R * 2 + x] : -1;
  }
  function act(c) {
    if (!S || !S.colony || c < 0) return;
    if (tool === 'demolish') { if (C.demolish(S, c)) { C.recount(S); afterAction(); } }
    else if (tool) { const r = C.build(S, c, tool); if (r.ok) { C.recount(S); afterAction(); } else Shell.showTip(r.why, lastMouse.x, lastMouse.y); }
  }
  function afterAction() { dirty = true; uiDirty = true; save(); }
  let lastMouse = { x: 0, y: 0 };
  $('map').addEventListener('pointermove', (ev) => {
    kbd = false; lastMouse = { x: ev.clientX, y: ev.clientY };
    const c = cellAtEvent(ev); if (c !== hover) { hover = c; dirty = true; }
    if (c < 0 || !S) Shell.hideTip(); else Shell.showTip(cellTip(c), ev.clientX, ev.clientY);
  });
  $('map').addEventListener('pointerleave', () => { hover = -1; dirty = true; Shell.hideTip(); });
  $('map').addEventListener('click', (ev) => { act(cellAtEvent(ev)); });
  $('map').addEventListener('contextmenu', (ev) => { ev.preventDefault(); setTool(null); });
  $('map').addEventListener('keydown', (ev) => {
    const k = ev.key; let used = true;
    if (k === 'ArrowUp') cur.b = Math.max(0, cur.b - 1); else if (k === 'ArrowDown') cur.b = Math.min(NB - 1, cur.b + 1);
    else if (k === 'ArrowLeft') cur.s = (cur.s + NS - 1) % NS; else if (k === 'ArrowRight') cur.s = (cur.s + 1) % NS;
    else if (k === 'Enter' || k === ' ') { if (!tool) { /* nothing selected: read the cell */ } else act(cur.b * NS + cur.s); }
    else if (k === 'Delete' || k === 'Backspace') { if (S.colony && C.demolish(S, cur.b * NS + cur.s)) { C.recount(S); afterAction(); } }
    else used = false;
    if (used) { ev.preventDefault(); ev.stopPropagation(); kbd = true; hover = cur.b * NS + cur.s; dirty = true; const r = $('map').getBoundingClientRect(), [x, y] = cellXY(hover); Shell.showTip(cellTip(hover), r.left + x / (R * 2) * r.width, r.top + y / (R * 2) * r.height); }
  });
  $('map').addEventListener('blur', () => { kbd = false; hover = -1; dirty = true; Shell.hideTip(); });

  /* ---------- controls ---------- */
  function setSpeed(i) { speedIx = i; document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.sp === i)); }
  document.querySelectorAll('#speeds button').forEach((b) => { b.onclick = () => setSpeed(+b.dataset.sp); });
  $('b-step').onclick = () => { stepOnce(); dirty = true; uiDirty = true; };
  $('sh-btn').onclick = () => { S.buildingShield = !S.buildingShield; updateUI(); };
  $('survey').onclick = () => { M.buySurvey(S); updateUI(); save(); };
  $('b-menu').onclick = () => { setSpeed(0); save(); showTitle(); };
  addEventListener('keydown', (e) => {
    if (Shell.isSheetOpen() || $('game').hidden) return;
    const tag = e.target.tagName; if (tag === 'INPUT' && e.target.type === 'number') return;
    if (e.key === 'Escape') { setTool(null); return; }
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;           // a focused button keeps Space and Enter
    if (e.target.id === 'map' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ') { e.preventDefault(); setSpeed(speedIx ? 0 : 1); }
    else if (e.key === '1') setSpeed(1); else if (e.key === '2') setSpeed(2); else if (e.key === '3') setSpeed(3);
    else if (e.key === '.') { stepOnce(); dirty = true; uiDirty = true; }
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  /* ---------- game flow ---------- */
  function stepOnce() { if (S.colony && S.colony.lost) return; M.step(S); C.step(S); if (S.year - lastSave >= 10) save(); if (S.colony.lost || (S.won && S.year % 1 === 0 && !S._wonSaved)) { if (S.won) S._wonSaved = true; save(); if (S.colony.lost) setSpeed(0); } }
  function startGame(preset, seed, fromSave) {
    S = fromSave || (() => { const s = M.create(preset, seed); C.init(s); return s; })();
    window.Proxima = { get S() { return S; }, M, C, step: (n) => { for (let i = 0; i < (n || 1); i++) stepOnce(); dirty = uiDirty = true; } };
    tool = null; hover = -1; kbd = false; acc = 0; lastSave = S.year;
    $('title').hidden = true; $('game').hidden = false;
    buildPalette(); buildPrograms(); buildOverlays(); setSpeed(0);
    // keep the cursor near the landing base
    if (S.baseCell != null) cur = { b: (S.baseCell / NS) | 0, s: S.baseCell % NS };
    updateUI(); drawCharts(); dirty = true; save();
  }

  /* ---------- title ---------- */
  let demo = null;
  function showTitle() {
    $('game').hidden = true; $('title').hidden = false;
    $('m-continue').hidden = !store.get(SAVE_KEY);
    $('newbox').hidden = true; document.body.classList.remove('newopen');
    if (!demo) { demo = M.create('sheltered', 11); C.init(demo); }
    const keep = S; S = demo; overlay = 'surface'; renderMap($('titleart'), false); S = keep;
    (store.get(SAVE_KEY) ? $('m-continue') : $('m-new')).focus();
  }
  function buildWorlds() {
    const box = $('worlds'); box.innerHTML = '';
    for (const k in M.PRESETS) {
      const P = M.PRESETS[k], b = document.createElement('button'); b.className = k === chosen ? 'on' : '';
      b.innerHTML = `${P.name}<small>${P.blurb}</small>`; b.onclick = () => { chosen = k; buildWorlds(); }; box.appendChild(b);
    }
  }
  $('m-new').onclick = () => { $('newbox').hidden = !$('newbox').hidden; document.body.classList.toggle('newopen', !$('newbox').hidden); buildWorlds(); };
  $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 99999); };
  $('m-go').onclick = () => { store.del(SAVE_KEY); startGame(chosen, Math.max(1, parseInt($('seed').value, 10) || 1)); };
  $('m-continue').onclick = () => { const s = loadSave(); if (s) startGame(null, null, s); else { store.del(SAVE_KEY); showTitle(); } };
  $('m-how').onclick = () => Shell.howto();
  $('m-credits').onclick = () => Shell.credits(window.VERSION);

  /* ---------- loop ---------- */
  function frame(now) {
    const dt = Math.min(0.25, (now - lastFrame) / 1000); lastFrame = now;
    if (S && !$('game').hidden) {
      if (speedIx > 0 && !Shell.isSheetOpen()) {
        acc += dt * SPEEDS[speedIx]; let n = Math.floor(acc); acc -= n; n = Math.min(n, 30);
        for (let i = 0; i < n; i++) stepOnce();
        if (n > 0) { dirty = true; uiDirty = true; }
      }
      if (dirty) { renderMap($('map'), true); dirty = false; }
      if (uiDirty && now - lastUI > 120) { updateUI(); drawCharts(); lastUI = now; uiDirty = false; }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- start ---------- */
  Shell.boot(async (p) => { p(0.3, 'Building the first world'); await new Promise((r) => setTimeout(r, 20)); demo = M.create('sheltered', 11); C.init(demo); p(1, 'Ready'); },
    () => { showTitle(); });
  requestAnimationFrame(frame);
})();
