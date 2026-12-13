/* Landfall: the controls and the instruments. Rules are in model.js (planet), settle.js (one settlement) and colony.js (all of them);
   this file only reads their state and calls their functions. The pictures are globe.js (planet) and scene3d.js, town3d.js, people.js (town). */
(function () {
  'use strict';
  const M = window.PlanetModel, C = window.Colony, Sx = window.Settle, Shell = window.Shell, LS = window.LScene, Manifest = window.Manifest;
  const { NB, NS, DTH, THETA } = M;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'proxima-landfall-v1';   // CONTRACT key; a save from the old one-building-per-cell build has no 'sets' and is refused in unpack()
  const RATES = [0, 0.5, 3, 24];            // months per second at each speed
  const N = Sx.N;

  let camKeysUpdate = () => {}, lightLock = 'auto', syncLockBtn = () => {}, camFollow = true;
  let S = null, W = null, mode = 'planet', speedIx = 0, acc = 0, monthIx = 0, hour = 8, overlay = 'surface', tover = 'off';
  let worksFlash = 0, dirty = true, uiDirty = true, lastFrame = performance.now(), lastUI = 0, lastSave = 0, G = null, gdirty = true, townReady = false;
  let tool = null, hover = -1, hoverTile = null, drag = null, noClick = false, foundMode = false, pending = -1, kbd = false, cur = { b: 14, s: 0 }, manifest = null;
  let chosen = 'landfall', demo = null, dragging = null, toastT = 0, adviceKey = '', adviceT = 0, flashAt = null, lastMouse = { x: 0, y: 0 };

  /* ---------- storage that may be blocked ---------- */
  const mem = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
  };
  function pack(S) {
    const o = {}, K = S.colony;
    for (const k in S) { if (typeof S[k] === 'function' || k === 'elev' || k === 'rankFrac' || k === 'colony' || k[0] === '_') continue; o[k] = S[k]; }
    if (K) { o.colony = Object.assign({}, K, { settlements: undefined, claim: Array.from(K.claim) }); o.sets = K.settlements.map((w) => Sx.serialize(w)); }
    o.ui = { monthIx, hour, lock: lightLock, follow: camFollow, cur: W ? S.colony.settlements.indexOf(W) : 0 };
    return JSON.stringify(o, (k, v) => (ArrayBuffer.isView(v) ? { __ta: Array.from(v) } : v));
  }
  function unpack(json) {
    const o = JSON.parse(json, (k, v) => (v && v.__ta ? v.__ta : v));
    if (!o.colony || !o.sets || !o.sets.length) throw new Error('old save layout');
    const S2 = M.create(o.presetKey, o.seed);
    for (const k in o) {
      if (k === 'colony' || k === 'sets' || k === 'ui') continue;
      if (ArrayBuffer.isView(S2[k])) S2[k].set(o[k]); else S2[k] = o[k];
    }
    if (o.colony) {
      const K = S2.colony = Object.assign({}, o.colony); K.claim = Uint8Array.from(o.colony.claim);
      K.settlements = (o.sets || []).map((s) => Sx.deserialize(s, K.bank));
    }
    S2._ui = o.ui || {};
    return S2;
  }
  function save() { try { if (S) store.set(SAVE_KEY, pack(S)); lastSave = S ? S.year : 0; } catch (e) { /* too big or blocked: play on */ } }
  function loadSave() { const j = store.get(SAVE_KEY); if (!j) return null; try { return unpack(j); } catch (e) { console.warn('save unreadable', e); return null; } }

  /* ---------- planet map (for the title and as a fallback) ---------- */
  const R = 360, Rm = R - 6;
  const buf = document.createElement('canvas'); buf.width = buf.height = R * 2;
  const bctx = buf.getContext('2d'), img = bctx.createImageData(R * 2, R * 2);
  const pixCell = new Int32Array(R * 4 * R), pixTheta = new Float32Array(R * 4 * R);
  for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
    const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.hypot(dx, dy);
    if (r > Rm) { pixCell[y * R * 2 + x] = -1; continue; }
    const th = r / Rm * Math.PI, ph = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    pixCell[y * R * 2 + x] = Math.min(NB - 1, Math.floor(th / DTH)) * NS + Math.min(NS - 1, Math.floor(ph / (Math.PI * 2) * NS));
    pixTheta[y * R * 2 + x] = th;
  }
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
  function cellColor(S, c, th, noLight) {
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
      if (type === 1) { col = mix([70, 135, 205], [14, 38, 105], Math.pow(clamp01((cover - S.rankFrac[c]) / Math.max(0.05, cover)), 0.7)); col = mix(col, [40, 175, 130], Math.min(0.85, bio)); }
      else if (type === 2) col = [222, 236, 248]; else if (type === 3) col = [240, 244, 250];
      else { col = mix([128, 108, 84], [168, 146, 112], clamp01((e - 0.35) * 2.2)); col = mix(col, [38, 118, 58], Math.min(0.95, bio)); }
      const lf = noLight ? 1 : lightFactor(th); col = noLight ? col : [col[0] * lf * 1.04, col[1] * lf * 0.95, col[2] * lf * 0.88];
    }
    if (overlay === 'colony' && S.colony && S.colony.claim[c] > 0 && type !== 1 && type !== 2) col = mix(col, [230, 235, 245], 0.45);
    return col;
  }
  function renderTitleMap(target) {
    const d = img.data;
    for (let i = 0; i < pixCell.length; i++) {
      const c = pixCell[i], o = i * 4;
      if (c < 0) { d[o] = 10; d[o + 1] = 11; d[o + 2] = 11; d[o + 3] = 255; continue; }
      const col = cellColor(demo, c, pixTheta[i]); d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
    const ctx = target.getContext('2d'); ctx.clearRect(0, 0, target.width, target.height); ctx.drawImage(buf, 0, 0);
  }

  /* ---------- drawn icons (never a font glyph) ---------- */
  function icon(ctx, id, w, h, col) {
    ctx.save(); ctx.clearRect(0, 0, w, h); ctx.translate(w / 2, h / 2); const k = Math.min(w, h) / 24; ctx.scale(k, k);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.9; ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    const P = (...a) => { ctx.beginPath(); for (let i = 0; i < a.length; i += 2) i ? ctx.lineTo(a[i], a[i + 1]) : ctx.moveTo(a[i], a[i + 1]); };
    switch (id) {
      case 'road': P(-9, 9, -3, -9); ctx.stroke(); P(9, 9, 3, -9); ctx.stroke(); ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); P(0, 10, 0, -10); ctx.stroke(); break;
      case 'pow': P(0, -10, 0, 10); ctx.stroke(); P(-8, -6, 8, -6); ctx.stroke(); P(-6, 0, 6, 0); ctx.stroke(); P(-8, 10, 0, -10, 8, 10); ctx.lineWidth = 1.2; ctx.stroke(); break;
      case 'pipe': ctx.lineWidth = 3.4; P(-10, 4, -2, 4, -2, -4, 10, -4); ctx.stroke(); ctx.fillRect(-4, 1, 4, 6); ctx.fillRect(2, -7, 4, 6); break;
      case 'z1': ctx.fillRect(-9, -2, 18, 10); P(-10, -2, 0, -10, 10, -2); ctx.fill(); break;
      case 'z2': for (let i = -1; i <= 1; i++) { P(-10, i * 6, 10, i * 6); ctx.lineWidth = 2.6; ctx.stroke(); } ctx.fillRect(-1, -9, 2, 18); break;
      case 'z3': P(-10, 9, -10, -1, -3, 3, -3, -1, 4, 3, 4, -9, 8, -9, 8, 9); ctx.fill(); break;
      case 'z4': ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 11, 4, 0.7, 0, 7); ctx.lineWidth = 1.3; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 7); ctx.fill(); break;
      case 'z5': P(-10, -3, -7, -9, 7, -9, 10, -3); ctx.fill(); ctx.strokeRect(-9, -3, 18, 12); ctx.fillRect(-3, 2, 6, 7); break;
      case 'reactor': ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 7); ctx.fill(); for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * 2.094); P(0, -4, 0, -9); ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); } break;
      case 'solar': P(-11, 8, -6, -8, 11, -8, 6, 8); ctx.closePath(); ctx.stroke(); P(-1, 8, 3.5, -8); ctx.lineWidth = 1.2; ctx.stroke(); P(-8.5, 0, 8.5, 0); ctx.stroke(); break;
      case 'water': ctx.beginPath(); ctx.moveTo(0, -11); ctx.bezierCurveTo(8, -1, 9, 3, 9, 4.5); ctx.arc(0, 4.5, 9, 0, Math.PI); ctx.bezierCurveTo(-9, 3, -8, -1, 0, -11); ctx.fill(); break;
      case 'oxygen': ctx.beginPath(); ctx.arc(-3, 3, 7, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(6, -6, 3.4, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(7, 7, 2, 0, 7); ctx.fill(); break;
      case 'dome': ctx.beginPath(); ctx.arc(0, 6, 10.5, Math.PI, 0); ctx.stroke(); P(-12, 6, 12, 6); ctx.stroke(); P(0, -4.5, 0, 6); ctx.lineWidth = 1.1; ctx.stroke(); P(-6, -1, -6, 6); ctx.stroke(); P(6, -1, 6, 6); ctx.stroke(); break;
      case 'clinic': ctx.fillRect(-3.5, -10, 7, 20); ctx.fillRect(-10, -3.5, 20, 7); break;
      case 'school': P(-11, 5, 0, -9, 11, 5); ctx.stroke(); P(-7, 5, -7, 10, 7, 10, 7, 5); ctx.stroke(); P(0, -9, 0, -13); ctx.stroke(); break;
      case 'rescue': P(0, -11, 10, -6, 9, 4, 0, 11, -9, 4, -10, -6); ctx.closePath(); ctx.stroke(); P(0, -5, 0, 5); ctx.stroke(); P(-4.5, 0, 4.5, 0); ctx.stroke(); break;
      case 'shelter': ctx.beginPath(); ctx.arc(0, 8, 10, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#181c2b'; ctx.fillRect(-3, 3, 6, 5); break;
      case 'dozer': P(-9, -9, 9, 9); ctx.lineWidth = 3; ctx.stroke(); P(9, -9, -9, 9); ctx.stroke(); break;
      case 'look': ctx.beginPath(); ctx.arc(-2, -2, 7, 0, 7); ctx.stroke(); P(3, 3, 10, 10); ctx.lineWidth = 3; ctx.stroke(); break;
    }
    ctx.restore();
  }

  /* ---------- planet glyphs on the globe ---------- */
  function markGlyph(ctx, x, y, k, W0, sel) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    const col = W0.lost ? '#ff4d7d' : sel ? '#8ee6ff' : '#e6ebf5';
    ctx.lineWidth = 1.7 / k; ctx.strokeStyle = col; ctx.fillStyle = '#06070d';
    ctx.beginPath(); ctx.moveTo(-1, 0.7); ctx.arc(0, 0.7, 1, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 0.7); ctx.lineTo(1, 0.7); ctx.stroke(); ctx.restore();
  }

  /* ---------- planet drawing: the 3D globe plus marks in 2D over it ---------- */
  function globeColor(c) { const th = (((c / NS) | 0) + 0.5) * DTH, col = cellColor(S, c, th, true); return [col[0] | 0, col[1] | 0, col[2] | 0, 255]; }
  function cellScreen(c) { const p = G.project(c), r = $('map').getBoundingClientRect(); return { x: (p.x - r.left) / r.width * $('map').width, y: (p.y - r.top) / r.height * $('map').height, front: p.front }; }
  function dayAnchor() {                                                   // the visible cell nearest the star point (band 0 may be on the far side): where mirror light is drawn
    for (let b = 0; b < NB; b += 2) { let best = null; for (let s = 0; s < NS; s += 3) { const p = cellScreen(b * NS + s); if (p.front > 0.25 && (!best || p.front > best.front)) best = p; } if (best) return best; }
    return null;
  }
  function renderGlobeMarks() {
    const cv = $('map'), Wd = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(Wd * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(Wd * dpr); cv.height = Math.round(H * dpr); }
    if (gdirty || dirty) { G.update(S, globeColor, overlay !== 'surface'); gdirty = false; }
    const ctx = cv.getContext('2d'), k = cv.width / Math.max(1, Wd);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const sz = Math.max(5, Math.min(11, 7 * Math.pow(4.1 / G.dist, 0.8))) * k * 0.8;
    // found: the reach of a new settlement, and why it cannot be founded
    if (S.colony && foundMode && hover >= 0) {
      const res = C.canFound(S, hover), col = res.ok ? '255,138,60' : '255,77,125';
      ctx.fillStyle = `rgba(${col},.30)`;
      for (const i of C.capCells(hover, 4)) { const p = cellScreen(i); if (p.front > 0.05) ctx.fillRect(p.x - sz * 0.8, p.y - sz * 0.8, sz * 1.6, sz * 1.6); }
      const p = cellScreen(hover); if (p.front > 0.02) { ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2.4 * k; ctx.beginPath(); ctx.arc(p.x, p.y, sz * 2.2, 0, 7); ctx.stroke(); }
    }
    if (pending >= 0) { const p = cellScreen(pending); if (p.front > 0.02) { ctx.strokeStyle = '#8ee6ff'; ctx.lineWidth = 2.6 * k; ctx.setLineDash([5 * k, 4 * k]); ctx.beginPath(); ctx.arc(p.x, p.y, sz * 2.6, 0, 7); ctx.stroke(); ctx.setLineDash([]); } }
    if (S.colony) {
      ctx.font = `700 ${12 * k}px "Source Sans Pro", sans-serif`; ctx.textAlign = 'center';
      const placed = [];                                                   // label boxes already drawn: a label that would sit on another goes below its marker (the new serif/sans caps are wider)
      for (const w of S.colony.settlements) {
        const p = cellScreen(w.cell); if (p.front < 0.04) continue;
        ctx.globalAlpha = Math.min(1, p.front * 1.5); markGlyph(ctx, p.x, p.y, sz * 0.62, w, w === W);
        if (G.dist < 4.6) {
          const txt = w.name.toUpperCase(), tw = ctx.measureText(txt).width; let ly = p.y - sz * 1.2;
          const hit = (yy) => placed.some((q) => Math.abs(q.x - p.x) < (q.w + tw) / 2 + 4 && Math.abs(q.y - yy) < 14 * k);
          if (hit(ly)) ly = p.y + sz * 1.2 + 10 * k; if (hit(ly)) ly += 14 * k;
          placed.push({ x: p.x, y: ly, w: tw }); ctx.fillStyle = w === W ? '#8ee6ff' : 'rgba(230,235,245,.9)'; ctx.fillText(txt, p.x, ly);
        }
      }
    }
    ctx.globalAlpha = 1;
    {                                                                         // great works seen from orbit: mirror glints over the star point, ember pumps along the terminator ring
      const wk = S.works || {}, tt = performance.now() / 1000;
      if (wk.mirror > 0) { const o = dayAnchor(); if (o) for (let i = 0; i < wk.mirror * 3; i++) {
        const an = -2.4 + i * 0.5, rr = sz * (4.2 + (i % 3) * 1.4), x = o.x + Math.cos(an) * rr, y = o.y + Math.sin(an) * rr * 0.7, q = sz * 1.0 * (0.75 + 0.25 * Math.sin(tt * 2 + i));
        ctx.fillStyle = 'rgba(255,230,190,.95)'; ctx.beginPath(); ctx.moveTo(x, y - q * 1.4); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q * 1.4); ctx.lineTo(x - q, y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,140,.35)'; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(o.x + (x - o.x) * 0.35, o.y + (y - o.y) * 0.35); ctx.stroke(); } }
      if (wk.heat > 0) { const b = Math.round(1.45 / DTH - 0.5); for (let j = 0; j < 12; j++) { const c = b * NS + Math.round(j * NS / 12), p = cellScreen(c); if (p.front < 0.15) continue;
        const pu = 0.5 + 0.5 * Math.sin(tt * 2.2 + j); ctx.fillStyle = `rgba(255,138,60,${0.5 + 0.4 * pu})`; ctx.beginPath(); ctx.arc(p.x, p.y, sz * (0.6 + 0.15 * wk.heat) * (0.8 + 0.4 * pu), 0, 7); ctx.fill(); ctx.strokeStyle = `rgba(255,178,122,${0.35 * pu})`; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.arc(p.x, p.y, sz * (1.2 + 0.3 * pu), 0, 7); ctx.stroke(); } }
      if (worksFlash > 0) { worksFlash -= 0.016; const o = dayAnchor(); if (o) { ctx.strokeStyle = `rgba(142,230,255,${Math.min(1, worksFlash)})`; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(o.x, o.y, sz * (6 - worksFlash), 0, 7); ctx.stroke(); } }
    }
    if (kbd) { const p = cellScreen(cur.b * NS + cur.s); ctx.strokeStyle = '#e6ebf5'; ctx.lineWidth = 2 * k; ctx.strokeRect(p.x - sz * 2, p.y - sz * 2, sz * 4, sz * 4); }
    const sub = cellScreen(0); if (sub.front > 0.3) { ctx.font = `700 ${13 * k}px "Source Sans Pro", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(142,230,255,.85)'; ctx.fillText('SUBSTELLAR', sub.x, sub.y - 12 * k); }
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
    if ((window.innerHeight <= 460 || (window.Mobile && Mobile.phone))) {            // small windows: one map selector instead of a row of buttons
      const items = mode === 'planet' ? Object.keys(OVERLAYS).map((k) => [k, OVERLAYS[k]]) : [['off', 'Day']].concat(Object.keys(LS.OVERLAYS || {}).map((k) => [k, LS.OVERLAYS[k].name]));
      const sel = document.createElement('select'); sel.id = 'ovsel'; sel.setAttribute('aria-label', 'Map'); sel.innerHTML = items.map(([k, t]) => `<option value="${k}"${k === (mode === 'planet' ? overlay : tover) ? ' selected' : ''}>Map: ${t}</option>`).join('');
      sel.onchange = () => { if (mode === 'planet') { overlay = sel.value; dirty = true; gdirty = true; buildOverlays(); } else setTownOverlay(sel.value); };
      box.appendChild(sel); if (mode === 'planet') $('legend').innerHTML = LEGENDS[overlay].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join(''); else legendTown(); return;
    }
    if (mode === 'planet') {
      for (const k in OVERLAYS) { const b = document.createElement('button'); b.textContent = OVERLAYS[k]; b.className = k === overlay ? 'on' : ''; b.onclick = () => { overlay = k; dirty = true; gdirty = true; buildOverlays(); }; box.appendChild(b); }
      $('legend').innerHTML = LEGENDS[overlay].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
    } else {
      const items = [['off', 'Day']].concat(Object.keys(LS.OVERLAYS || {}).map((k) => [k, LS.OVERLAYS[k].name]));
      for (const [k, t] of items) { const b = document.createElement('button'); b.textContent = t; b.className = k === tover ? 'on' : ''; b.dataset.k = k; b.onclick = () => setTownOverlay(k); box.appendChild(b); }
      legendTown();
    }
  }
  function legendTown() {
    if (tover === 'off') {                         // P1-08: with no map chosen the legend names the zone colours painted on the ground (the same table as ZONE_RGB in scene3d.js)
      const Z = [['78,170,98', 'Housing'], ['176,152,60', 'Farms'], ['150,92,60', 'Industry'], ['70,140,200', 'Research'], ['176,112,214', 'Commerce']];
      $('legend').innerHTML = '<span class="zleg">' + Z.map(([c, n]) => `<span><i style="background:rgba(${c},.75);outline:1px solid rgb(${c})"></i>${n}</span>`).join('') + '</span><span class="zhint">Drag with a tool to build. Pick a map to see more.</span>'; return; }
    const o = LS.OVERLAYS[tover], g = o.stops.map((s) => `rgb(${s[1]},${s[2]},${s[3]}) ${Math.round(s[0] * 100)}%`).join(',');
    $('legend').innerHTML = `<span>${o.lo}</span><span style="display:inline-block;width:calc(120*var(--u));height:calc(10*var(--u));background:linear-gradient(90deg,${g});vertical-align:middle"></span><span>${o.hi}</span>`;
  }
  function setTownOverlay(k) { tover = k; LS.town.setOverlay(k); LS.town.updateOverlay(); buildOverlays(); }
  function buildModes() {
    const box = $('modes'); box.innerHTML = '';
    for (const [k, t] of [['planet', 'Planet'], ['town', 'Settlement']]) { const b = document.createElement('button'); b.textContent = t; b.className = k === mode ? 'on' : ''; b.dataset.tip = k === 'planet' ? 'The whole world: air, ice, programs, new settlements' : 'The town: roads, zones, buildings, people (Tab)'; b.onclick = () => setMode(k); box.appendChild(b); }
  }
  function buildViews() { $('views').innerHTML = ''; }

  /* ---------- charts ---------- */
  function chart(canvas, o) {
    const ctx = canvas.getContext('2d'), Wd = canvas.width, H = canvas.height, pad = { l: 44, r: 8, t: 8, b: 22 };
    ctx.clearRect(0, 0, Wd, H);
    const X = (v) => pad.l + (v - o.xmin) / (o.xmax - o.xmin) * (Wd - pad.l - pad.r), Y = (v) => H - pad.b - (v - o.ymin) / (o.ymax - o.ymin) * (H - pad.t - pad.b);
    ctx.strokeStyle = '#181c2b'; ctx.fillStyle = '#98a2bd'; ctx.font = '500 12px "Source Sans Pro", sans-serif'; ctx.lineWidth = 1; ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) { const v = o.ymin + (o.ymax - o.ymin) * i / 4, y = Y(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(Wd - pad.r, y); ctx.stroke(); ctx.fillText(o.yfmt ? o.yfmt(v) : v.toFixed(0), pad.l - 5, y + 4); }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) { const v = o.xmin + (o.xmax - o.xmin) * i / 4; ctx.fillText(o.xfmt ? o.xfmt(v) : v.toFixed(0), X(v), H - 6); }
    for (const h of o.hlines || []) { ctx.strokeStyle = h.color; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(pad.l, Y(h.y)); ctx.lineTo(Wd - pad.r, Y(h.y)); ctx.stroke(); ctx.setLineDash([]); }
    for (const v of o.vlines || []) { ctx.strokeStyle = '#30385a'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X(v), pad.t); ctx.lineTo(X(v), H - pad.b); ctx.stroke(); ctx.setLineDash([]); }
    for (const s of o.series) { ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.beginPath(); s.pts.forEach(([x, y], i) => { const px = X(x), py = Math.max(pad.t, Math.min(H - pad.b, Y(y))); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); }
  }
  function drawCharts() {
    const pts = []; for (let b = 0; b < NB; b++) pts.push([THETA[b] * 180 / Math.PI, S.T[b]]);
    chart($('c-profile'), { xmin: 0, xmax: 180, ymin: 80, ymax: 360, xfmt: (v) => v.toFixed(0) + ' deg', vlines: [90], hlines: [{ y: 273.15, color: '#98a2bd' }, { y: S.diag.frost, color: '#4a5578' }], series: [{ color: '#e6ebf5', pts }] });
    const h = S.colony ? S.colony.hist : [], first = Math.max(0, S.year - 400), sel = h.filter((q) => q.y >= first);
    const maxPop = Math.max(20000, ...sel.map((q) => q.pop)) * 1.1;
    chart($('c-hist'), { xmin: first, xmax: Math.max(first + 50, S.year), ymin: 0, ymax: maxPop, xfmt: (v) => 'y' + v.toFixed(0), yfmt: (v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : v.toFixed(0)), series: [{ color: '#e6ebf5', pts: sel.map((q) => [q.y, q.pop]) }, { color: '#ff8a3c', pts: sel.map((q) => [q.y, q.col * maxPop]) }] });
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

  function updateRail() {
    const K = S.colony;
    $('r-year').textContent = S.year; $('r-ip').textContent = fmt(S.ip); $('r-cr').textContent = K ? fmt(K.bank.funds) : '0';
    $('r-pop').textContent = K ? fmt(K.pop) : '0'; $('r-rank').textContent = K ? C.rank(S) : '';
    $('r-goal').style.width = Math.min(100, S.goalYears / 20 * 100) + '%';
    if (K) { const gc = $('r-goal').closest('.goal'); if (gc) gc.setAttribute('data-tip', `The clock runs only while all of these hold: ${Math.round(K.colonised * 100)}% of 30% land, ${Math.round(K.pop).toLocaleString('en-US')} of 400,000 people, food and power at 98%, morale ${Math.round(K.morale)} of 50. ${S.goalYears} of ${C.GOAL.years} years.`); }
  }
  /* great works: credits into the planet. Re-drawn only when something changes, so the buttons are not rebuilt under a finger. */
  function renderWorks() {
    const K = S.colony; if (!K) return; const wk = C.worksOf(S), f0 = Math.floor(K.bank.funds / 500);
    const sig = Object.values(wk).join() + '|' + f0 + '|' + K.settlements.length; if (renderWorks.sig === sig) return; renderWorks.sig = sig;
    $('worksnote').textContent = fmt(K.bank.funds) + ' cr';
    $('works').innerHTML = Object.keys(C.WORKS).map((id) => {
      const w = C.WORKS[id], n = wk[id], r = C.canWork(S, id), pips = '<span class="pips">' + Array.from({ length: w.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') + '</span>';
      return `<div class="work"><div class="wh"><b>${w.name}</b>${pips}</div><div class="hint">${w.text}</div><button data-w="${id}" class="wide" ${r.ok ? '' : 'disabled'}>${n >= w.max ? 'Finished' : `Build stage ${n + 1}: ${fmt(C.workCost(S, id))} cr`}</button>${!r.ok && n < w.max ? `<div class="hint why">${r.why}</div>` : ''}</div>`;
    }).join('');
    $('works').querySelectorAll('button[data-w]').forEach((b) => { b.onclick = () => { const r = C.buildWork(S, b.dataset.w); if (r.ok) { toast(C.WORKS[b.dataset.w].name + ' finished.'); worksFlash = 4; renderWorks.sig = ''; dirty = true; gdirty = true; uiDirty = true; } else toast(r.why, true); }; });
  }
  function updatePlanetUI() {
    const d = S.diag, K = S.colony, r = d.rad;
    $('colrank').textContent = K ? C.rank(S) : '';
    if (K) {
      $('gauges').innerHTML = ring(K.foodRatio / 1.2, Math.round(K.foodRatio * 100) + '%', 'Food, worst', st(K.foodRatio, 1, 0.9)) + ring(K.powerRatio, Math.round(K.powerRatio * 100) + '%', 'Power, worst', st(K.powerRatio, 1, 0.9))
        + ring(K.morale / 100, Math.round(K.morale), 'Morale', st(K.morale, 50, 25)) + ring(K.colonised / C.GOAL.colonised, (K.colonised * 100).toFixed(0) + '%', 'Land', K.colonised >= C.GOAL.colonised ? 'ok' : 'want');
      $('colkv').innerHTML = kv('People', fmt(K.pop)) + kv('Land settled', (K.colonised * 100).toFixed(0) + '%', K.colonised >= C.GOAL.colonised ? 'ok' : '') + kv('Settlements', K.settlements.filter((w) => !w.lost).length)
        + kv('Industry per year', '+' + Math.round(S.income)) + kv('Funds', fmt(K.bank.funds) + ' cr') + kv('Goal needs', fmt(C.GOAL.pop) + ' people', K.pop >= C.GOAL.pop ? 'ok' : '');
      $('setlist').innerHTML = K.settlements.map((w, i) => `<button data-i="${i}" class="${w.lost ? 'lost' : ''}">${w.name}<span>${fmt(w.pop)} people</span><span>${w.env.open ? 'open air' : 'domes'}</span></button>`).join('');
      $('setlist').querySelectorAll('button').forEach((b) => { b.onclick = () => { enterTown(K.settlements[+b.dataset.i]); }; });
    }
    renderWorks();
    $('b-found').classList.toggle('on', foundMode);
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
    $('svl').textContent = S.survey; $('survey').disabled = S.survey >= 3 || S.ip < M.SURVEY_COST[S.survey];
    $('survey-cost').textContent = S.survey >= 3 ? 'Fully surveyed.' : `Next: ${M.SURVEY_COST[S.survey]} Industry.`;
    $('estimates').innerHTML = rangeBar('field', 'Magnetic field (0 to 1)', 1, (v) => v.toFixed(2)) + rangeBar('flare', 'Flare severity', 2.2, (v) => v.toFixed(2)) + rangeBar('W', 'Water inventory', 1.2, (v) => v.toFixed(2)) + rangeBar('volc', 'Volcanic outgassing', 1.4, (v) => v.toFixed(2));
    $('log').innerHTML = S.log.slice(-60).reverse().map((l) => `<div class="${l.kind}">Year ${l.year}. ${l.msg}</div>`).join('');
  }

  /* ---------- the town: tools ---------- */
  const TOOLS = [
    { g: 'Streets and lines', items: [
      { id: 'road', k: 'line', line: 'road', name: 'Road', tip: 'Drag a straight road. Zones, power and pipes follow roads. 3 cr per tile.' },
      { id: 'pow', k: 'line', line: 'pow', name: 'Power line', tip: 'Drag a power line to join reactors and solar fields to the town. 1 cr per tile.' },
      { id: 'pipe', k: 'line', line: 'pipe', name: 'Pipe', tip: 'Drag a pipe for water and air. Taps must touch a pipe. 1 cr per tile.' }] },
    { g: 'Zones: drag a block beside a road', items: [
      { id: 'z1', k: 'zone', z: 1, name: 'Housing', tip: 'Homes. Fill with buildings when road, power and water reach them (in a dome on a closed world).' },
      { id: 'z2', k: 'zone', z: 2, name: 'Farms', tip: 'Glasshouses and growing racks. Food for everyone.' },
      { id: 'z3', k: 'zone', z: 3, name: 'Industry', tip: 'Foundries and plants. Make Industry for the whole planet. Smoke hurts nearby homes.' },
      { id: 'z4', k: 'zone', z: 4, name: 'Research', tip: 'Labs. Knowledge, and eventually survey results. Tall labs want a school nearby.' },
      { id: 'z5', k: 'zone', z: 5, name: 'Commerce', tip: 'Shops and offices: jobs and taxes.' }] },
    { g: 'Utilities', items: ['reactor', 'solar', 'water', 'oxygen', 'dome'].map((t) => ({ id: t, k: 'struct', t })) },
    { g: 'Services', items: ['clinic', 'school', 'rescue', 'shelter'].map((t) => ({ id: t, k: 'struct', t })) },
    { g: 'Other', items: [{ id: 'dozer', k: 'dozer', name: 'Bulldoze', tip: 'Drag a block to clear it. A little of the cost comes back.' }, { id: 'look', k: 'look', name: 'Inspect', tip: 'Click a tile to read it. Downed buildings can be repaired here.' }] },
  ];
  const TOOL = {}; for (const g of TOOLS) for (const it of g.items) { TOOL[it.id] = it; if (it.t) it.name = Sx.STRUCT[it.t].name; }
  function toolCost(it) {
    if (!W) return '';
    if (it.k === 'line') return Sx.COST[it.line === 'pow' ? 'power' : it.line] + ' cr/tile';
    if (it.k === 'zone') return '1 cr/tile';
    if (it.k === 'struct') return Sx.structCost(W, it.t) + ' cr';
    return '';
  }
  function buildTools() {
    const box = $('tools'); box.innerHTML = '';
    for (const g of TOOLS) {
      const d = document.createElement('div'); d.className = 'toolgroup'; d.innerHTML = `<small>${g.g}</small><div class="toolrow"></div>`; const row = d.querySelector('.toolrow');
      for (const it of g.items) {
        const b = document.createElement('button'); b.dataset.t = it.id; b.innerHTML = `<canvas width="56" height="48"></canvas>${it.name}<i data-cost></i>`;
        icon(b.querySelector('canvas').getContext('2d'), it.k === 'struct' ? it.t : it.id, 56, 48, '#e6ebf5');
        b.dataset.tip = (it.k === 'struct' ? Sx.STRUCT[it.t].blurb : it.tip); b.onclick = () => setTool(tool === it.id ? null : it.id); row.appendChild(b);
      }
      box.appendChild(d);
    }
  }
  function refreshTools() {
    document.querySelectorAll('#tools button').forEach((b) => { const it = TOOL[b.dataset.t]; b.classList.toggle('on', tool === it.id); const i = b.querySelector('[data-cost]'); if (i) i.textContent = toolCost(it); });
    $('buildmode').textContent = tool ? TOOL[tool].name : '';
    $('mapbox').classList.toggle('tool', !!tool && tool !== 'look');
  }
  function setTool(t) { if (pendingBuild) clearConfirm(); tool = t; foundMode = false; if ((!t || t === 'look') && townReady) LS.town.ghostClear(); refreshTools(); toastClear(); drag = null; }
  function toast(msg, bad) { const t = $('toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; toastT = 3.2; }
  function toastClear() { $('toast').hidden = true; toastT = 0; }

  /* the drag preview and the commit, for each kind of tool */
  function tilesFor(it, a, b) {
    if (it.k === 'line') return Sx.runTiles(a.x, a.y, b.x, b.y);
    const out = [], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
  }
  function footOrigin(it, t) { const B = Sx.STRUCT[it.t]; return it.t === 'dome' ? { x: t.x, y: t.y } : { x: t.x - Math.floor(B.w / 2), y: t.y - Math.floor(B.h / 2) }; }
  function previewTool() {
    if (!W || !LS.town) return;
    const T = LS.town, it = tool && TOOL[tool];
    if (!it || it.k === 'look') { T.ghostClear(); return; }
    const t = hoverTile; if (!t || !t.inside) { T.ghostClear(); return; }
    if (it.k === 'struct' && placedKey === t.x + ',' + t.y) { T.ghostClear(); Shell.hideTip(); return; }
    if (it.k === 'struct') {
      const o = footOrigin(it, t), res = Sx.canPlace(W, it.t, o.x, o.y), B = Sx.STRUCT[it.t];
      T.ghostTiles([]); T.ghostStruct(it.t === 'dome' ? null : it.t, o.x, o.y, res.ok);
      T.ghostRange(o.x + (it.t === 'dome' ? 0 : B.w / 2), o.y + (it.t === 'dome' ? 0 : B.h / 2), it.t === 'dome' ? B.r : B.radius || 0, res.ok);
      if (it.t === 'dome') { const list = [], r = B.r; for (let yy = Math.max(0, o.y - r); yy <= Math.min(N - 1, o.y + r); yy++) for (let xx = Math.max(0, o.x - r); xx <= Math.min(N - 1, o.x + r); xx++) if (Math.hypot(xx + 0.5 - o.x, yy + 0.5 - o.y) <= r) list.push([xx, yy, res.ok ? 2 : 0]); T.ghostTiles(list); }     // the real footprint: the tiles the glass will cover
      const cost = Sx.structCost(W, it.t); Shell.showTip(`${B.name}, ${cost} cr${res.ok ? '' : '\n' + res.why}`, lastMouse.x, lastMouse.y);
      return;
    }
    T.ghostStruct(null); T.ghostRange(0, 0, 0);
    const a = drag ? drag.a : t, tiles = tilesFor(it, a, t), list = [];
    if (it.k === 'line') { let n = 0, c = 0; for (const [x, y] of tiles) { const ok = Sx.canLine(W, it.line, x, y).ok; list.push([x, y, ok]); if (ok) { n++; c += Sx.COST[it.line === 'pow' ? 'power' : it.line]; } } T.ghostTiles(list); if (n) Shell.showTip(`${n} ${n === 1 ? "tile" : "tiles"}, ${c} cr${c > W.bank.funds ? '\nNot enough funds' : ''}`, lastMouse.x, lastMouse.y); else Shell.hideTip(); }
    else if (it.k === 'zone') {
      let n = 0, dry = 0, dark = 0, noRoad = 0, outside = 0;                    // amber tiles can be zoned but nothing will be built there yet: no road, no power or no water right beside them
      for (const [x, y] of tiles) { const t2 = y * N + x, ok = Sx.canZone(W, x, y) && !W.zb[t2], f = W.svc[t2]; const needsAir = it.z === 1 || it.z === 4 || it.z === 5, reach = ok && (f & 1) && (f & 2) && (f & 4) && (!needsAir || (f & 8)); list.push([x, y, ok ? (reach ? 1 : 2) : 0]); if (ok && W.zone[t2] !== it.z) { n++; if (!(f & 1)) noRoad++; else if (!(f & 2)) dark++; else if (!(f & 4)) dry++; else if (needsAir && !(f & 8)) outside++; } }
      T.ghostTiles(list);
      if (n) { const warn = noRoad + dark + dry + outside; Shell.showTip(`${n} ${n === 1 ? 'tile' : 'tiles'} of ${TOOL[tool].name.toLowerCase()}, ${n} cr` + (warn ? `\n${warn} amber ${warn === 1 ? 'tile is' : 'tiles are'} out of reach (${[noRoad ? noRoad + ' no road' : '', dark ? dark + ' no power line beside it' : '', dry ? dry + ' no pipe beside it' : '', outside ? outside + ' outside a live dome, nobody can live there' : ''].filter(Boolean).join(', ')}): nothing is built there until that is fixed` : ''), lastMouse.x, lastMouse.y); } else Shell.hideTip();
    }
    else if (it.k === 'dozer') { let n = 0; for (const [x, y] of tiles) { const t2 = y * N + x, has = W.road[t2] || W.pow[t2] || W.pipe[t2] || W.zone[t2] || W.zb[t2] || W.stc[t2]; list.push([x, y, has ? 2 : 0]); if (has) n++; } T.ghostTiles(list); if (n) Shell.showTip(`Clear ${n} ${n === 1 ? 'tile' : 'tiles'}`, lastMouse.x, lastMouse.y); else Shell.hideTip(); }
  }
  function commitTool() {
    const it = TOOL[tool]; if (!it || !drag || !hoverTile) return;
    const a = drag.a, b = hoverTile.inside ? hoverTile : drag.last || a;
    if (it.k === 'line') {
      const tiles = tilesFor(it, a, b), r = Sx.lineBuild(W, it.line, tiles);
      if (r.n) toast(`Built ${r.n} ${it.name.toLowerCase()} tiles.`); else toast(r.why || 'Nothing to build there.', true);
    } else if (it.k === 'zone') {
      const r = Sx.zoneRect(W, it.z, a.x, a.y, b.x, b.y);
      if (r.n) toast(`Zoned ${r.n} tiles for ${it.name.toLowerCase()}.${roadHint(a, b)}`); else toast(r.why || 'Nothing could be zoned there. Zones need dry ground.', true);
    } else if (it.k === 'dozer') {
      const n = Sx.bulldozeRect(W, a.x, a.y, b.x, b.y); toast(n ? `Cleared ${n} tiles.` : 'Nothing to clear there.', !n);
    }
    afterAction();
  }
  function roadHint(a, b) { const x0 = Math.min(a.x, b.x) - 1, x1 = Math.max(a.x, b.x) + 1, y0 = Math.min(a.y, b.y) - 1, y1 = Math.max(a.y, b.y) + 1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Sx.inb(x, y) && W.road[y * N + x]) return ''; return ' No road touches it yet.'; }
  function placeAt(t) {
    const it = TOOL[tool]; const o = footOrigin(it, t), r = Sx.place(W, it.t, o.x, o.y);
    if (r.ok) { toast(`${Sx.STRUCT[it.t].name} built.${connectHint(it.t)}`); placedKey = t.x + ',' + t.y; Shell.hideTip(); afterAction(); followBuild(o, Sx.STRUCT[it.t]); } else toast(r.why, true);
  }
  /* P1-07: a big new structure (a dome, a plant, a field) that would land near the edge of the picture, or off it, eases the view towards it. Optional (Follow button, saved). Never while a pinch or drag is going on. */
  const FOLLOW_AREA = 6, FOLLOW_EDGE = 0.18;      // TUNING: footprint (tiles) from which a build counts as big; fraction of the view that is "near the edge"
  function followBuild(o, B) {
    if (!camFollow || !townReady || dragging || gest || !(B.w * B.h >= FOLLOW_AREA || B.r)) return;
    const cx = o.x + (B.r ? 0 : B.w / 2), cy = o.y + (B.r ? 0 : B.h / 2), p = LS.project(cx, cy), r = $('town').getBoundingClientRect();
    const fx = (p.x - r.left) / r.width, fy = (p.y - r.top) / r.height;
    if (p.front && fx > FOLLOW_EDGE && fx < 1 - FOLLOW_EDGE && fy > FOLLOW_EDGE && fy < 1 - FOLLOW_EDGE) return;
    LS.cam.look(cx, cy);                         // the camera already eases to its goal
  }
  function connectHint(t) { return t === 'reactor' || t === 'solar' ? ' Run a power line to it.' : t === 'water' || t === 'oxygen' ? ' Join it to a pipe and a power line.' : t === 'dome' ? ' It needs power, an oxygen plant and pipes.' : ' It needs power.'; }
  function afterAction() { LS.town.dirty(); dirty = uiDirty = true; previewTool(); save(); }

  /* town hover, click, drag on the canvas */
  const tc = $('town');
  let placedKey = null;                          // P1-06: the tile where a structure was just built; its preview stays quiet until the pointer moves to another tile
  function setHover(ev) {
    lastMouse = { x: ev.clientX, y: ev.clientY };
    const t = LS.pick(ev.clientX, ev.clientY); hoverTile = t && t.inside ? t : (t ? Object.assign(t, { inside: false }) : null);
    if (placedKey && !(hoverTile && hoverTile.x + ',' + hoverTile.y === placedKey)) placedKey = null;
    if (drag && hoverTile && hoverTile.inside) drag.last = hoverTile;
  }
  function tileTip(t) {
    const d = Sx.describe(W, t.x, t.y); if (!d) return '';
    let s = d.zone ? `${d.zone}${d.level ? ', level ' + d.level : ', not built yet'}` : d.road ? 'Road' : d.wet ? 'Water or ice' : 'Open ground';
    const tt = t.y * N + t.x, sid = W.stc[tt]; if (sid) { const q = W.st[sid - 1]; if (q) s = Sx.STRUCT[q.type] ? Sx.STRUCT[q.type].name : q.type; }
    if (d.zone || sid) s += `\nPower ${Math.round(d.pow * 100)}%, water ${Math.round(d.wtr * 100)}%`;
    s += `\nLand value ${Math.round(d.lv * 100)}%`; return s;
  }
  tc.addEventListener('contextmenu', (e) => e.preventDefault());
  /* touch: one finger builds (or pans and taps to inspect when no tool is held); two fingers pan, turn and pinch-zoom; anything that costs a lot waits for a confirm */
  const TOUCH_CONFIRM = 100;                     // TUNING: credits above which a finger-drag asks "Build?" before it spends
  const TAP_PX = 10, TAP_MS = 350;                // TUNING: a right click is a tap when it moves under 10 px (summed) and lasts under 350 ms
  const touches = new Map(); let gest = null, pendingBuild = null;
  const isTouch = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
  const two = () => { const a = [...touches.values()]; return a.length >= 2 ? { d: Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y), a: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2 } : null; };
  /* pinch zoom with a dead zone and smoothing: nothing happens until the fingers have moved PINCH_DEAD_PX apart or together from where they landed (a resting
     pair of fingers jitters a few pixels, and that zoomed 2% a move), then the zoom starts from the edge of the dead zone (no jump) and follows an exponential
     filter of the finger distance, applied in steps of at least PINCH_STEP (a 0.2% change). st holds the state; returns the factor for cam.zoom, or 1 */
  const PINCH_DEAD_PX = 10, PINCH_SMOOTH = 0.55, PINCH_STEP = 0.002;       // TUNING
  function pinchStep(host, d) {
    const z = host.zs || (host.zs = { d0: d, on: false, ds: d, ap: d });
    if (!z.on) { if (Math.abs(d - z.d0) < PINCH_DEAD_PX) return 1; z.on = true; z.ds = z.ap = z.d0 + Math.sign(d - z.d0) * PINCH_DEAD_PX; }
    z.ds += (d - z.ds) * PINCH_SMOOTH;
    const f = z.ap / Math.max(40, z.ds); if (Math.abs(Math.log(f)) < PINCH_STEP) return 1;
    z.ap = Math.max(40, z.ds); return f;
  }
  function gestureMove() {
    const g = two(); if (!g || !gest) return;
    // zoom about the fingers' midpoint; a few pixels of jitter do nothing, and turning only starts once it is a real twist
    const f = pinchStep(gest, g.d); if (f !== 1) LS.cam.zoom(f, g.mx, g.my);
    let da = g.a - gest.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    gest.turn = (gest.turn || 0) + da; if (gest.turned || Math.abs(gest.turn) > 0.18) { gest.turned = true; LS.cam.rotate(da); }
    LS.cam.pan(g.mx - gest.mx, g.my - gest.my); g.turn = gest.turn; g.turned = gest.turned; g.zs = gest.zs; gest = g;
  }
  function quoteDrag() {                         // what the current drag would build and cost, for the confirm bar
    const it = TOOL[tool], a = drag.a, b = hoverTile && hoverTile.inside ? hoverTile : drag.last || a, tiles = tilesFor(it, a, b); let n = 0, c = 0;
    if (it.k === 'line') { for (const [x, y] of tiles) if (Sx.canLine(W, it.line, x, y).ok) { n++; c += Sx.COST[it.line === 'pow' ? 'power' : it.line]; } return { n, c, text: `${n} ${it.name.toLowerCase()} ${n === 1 ? 'tile' : 'tiles'}, ${c} cr` }; }
    if (it.k === 'zone') { for (const [x, y] of tiles) if (Sx.canZone(W, x, y) && !W.zb[y * N + x] && W.zone[y * N + x] !== it.z) n++; return { n, c: n, text: `${n} tiles of ${it.name.toLowerCase()}, ${n} cr` }; }
    for (const [x, y] of tiles) { const t2 = y * N + x; if (W.road[t2] || W.pow[t2] || W.pipe[t2] || W.zone[t2] || W.zb[t2] || W.stc[t2]) n++; }
    return { n, c: n > 12 ? 999 : 0, text: `Clear ${n} tiles` };
  }
  function askBuild(kind, payload, text) { pendingBuild = { kind, payload }; $('c-text').textContent = text; $('confirm').hidden = false; document.documentElement.classList.add('asking'); }
  function clearConfirm() { pendingBuild = null; $('c-text').textContent = ''; $('confirm').hidden = true; document.documentElement.classList.remove('asking'); if (townReady) LS.town.ghostClear(); drag = null; }
  $('c-no').onclick = clearConfirm;
  $('c-ok').onclick = () => {
    const pb = pendingBuild; if (!pb) return; $('confirm').hidden = true; pendingBuild = null; document.documentElement.classList.remove('asking');
    if (pb.kind === 'struct') { if (TOOL[tool] && TOOL[tool].k === 'struct') placeAt(pb.payload.tile); }
    else { drag = { a: pb.payload.a, last: pb.payload.b }; hoverTile = Object.assign({ inside: true }, pb.payload.b); commitTool(); drag = null; }
    if (townReady) LS.town.ghostClear();
  };
  tc.addEventListener('pointerdown', (e) => {
    tc.focus({ preventScroll: true }); try { tc.setPointerCapture(e.pointerId); } catch (x) { /* none */ }
    if (isTouch(e)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) { drag = null; dragging = null; pendingBuild = null; $('confirm').hidden = true; document.documentElement.classList.remove('asking'); LS.town.ghostClear(); Shell.hideTip(); gest = two(); return; }
      if (pendingBuild) clearConfirm();
    }
    setHover(e); Shell.hideTip();
    const it = tool && TOOL[tool];
    if (e.button === 2) dragging = { kind: 'orbit', x: e.clientX, y: e.clientY, moved: 0, t0: performance.now(), rc: true };
    else if (e.button === 1 || (e.button === 0 && (e.shiftKey || !it || it.k === 'look'))) { dragging = { kind: e.button === 0 && e.shiftKey ? 'orbit' : 'pan', x: e.clientX, y: e.clientY, moved: 0, look: e.button === 0 && !e.shiftKey }; $('mapbox').classList.add('pan'); }
    else if (e.button === 0 && it && hoverTile && hoverTile.inside) {
      if (it.k === 'struct') { if (isTouch(e)) { drag = { a: hoverTile, last: hoverTile, struct: true }; previewTool(); return; } placeAt(hoverTile); return; }
      drag = { a: hoverTile, last: hoverTile }; previewTool();
    }
  });
  tc.addEventListener('pointermove', (e) => {
    if (isTouch(e) && touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size >= 2) { gestureMove(); return; } }
    if (dragging) {
      const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y; dragging.moved += Math.abs(dx) + Math.abs(dy); dragging.x = e.clientX; dragging.y = e.clientY;
      if (dragging.kind === 'orbit') LS.cam.orbit(dx, dy); else LS.cam.pan(dx, dy); return;
    }
    kbd = false; setHover(e);
    if (tool && tool !== 'look') previewTool();
    else if (!isTouch(e) && hoverTile && hoverTile.inside) Shell.showTip(tileTip(hoverTile), e.clientX, e.clientY); else Shell.hideTip();
  });
  const endDrag = (e) => {
    $('mapbox').classList.remove('pan');
    if (isTouch(e)) { touches.delete(e.pointerId); if (gest) { if (touches.size < 2) gest = null; return; } }
    if (dragging) {
      const d = dragging; dragging = null;
      if (d.kind === 'orbit') { if (d.rc && d.moved < TAP_PX && performance.now() - d.t0 < TAP_MS) setTool(null); }      // C3: only a short, nearly still right click puts the tool away, never the end of an orbit
      else if (d.moved < 5 && d.look && hoverTile && hoverTile.inside) inspectTile(hoverTile);
      return;
    }
    if (drag) {
      setHover(e);
      if (isTouch(e) && tool && TOOL[tool]) {
        const it = TOOL[tool];
        if (drag.struct) { const t = hoverTile && hoverTile.inside ? hoverTile : drag.last; const B = Sx.STRUCT[it.t]; askBuild('struct', { tile: t }, `${B.name}, ${Sx.structCost(W, it.t)} cr`); drag = null; return; }
        const q = quoteDrag(); if (q.n && q.c >= TOUCH_CONFIRM) { const a = drag.a, b = hoverTile && hoverTile.inside ? hoverTile : drag.last || a; askBuild('area', { a, b }, q.text); drag = null; return; }
      }
      commitTool(); drag = null; previewTool();
    }
  };
  tc.addEventListener('pointerup', endDrag); tc.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); if (touches.size < 2) gest = null; dragging = null; drag = null; $('mapbox').classList.remove('pan'); });
  tc.addEventListener('pointerleave', (e) => { if (isTouch(e)) return; if (!dragging && !drag) { hoverTile = null; LS.town.ghostClear(); Shell.hideTip(); } });
  /* wheel and trackpad pinch: the step follows the size of the event (a pinch sends ctrlKey and small deltas), the ground under the cursor stays put */
  const wheelDy = (e) => { let dy = e.deltaY; if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400; return Math.max(-120, Math.min(120, dy)); };
  tc.addEventListener('wheel', (e) => { e.preventDefault(); LS.cam.zoom(Math.exp(wheelDy(e) * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
  /* keys are kept by e.code, so a key pressed with Shift and let go without it (+ and =) cannot stay stuck; everything is let go when the window loses the keyboard */
  const KEYS = {};
  const KEYNAME = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyE: 'e', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright',
    Equal: '+', NumpadAdd: '+', Minus: '-', NumpadSubtract: '-', PageUp: '+', PageDown: '-' };
  const keyOk = (e) => { const tag = e.target && e.target.tagName; return !(tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') && !(Shell.isSheetOpen && Shell.isSheetOpen()); };
  const clearKeys = () => { for (const k in KEYS) KEYS[k] = false; };
  addEventListener('keydown', (e) => {
    if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') { clearKeys(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey || mode !== 'town' || !keyOk(e)) return;
    const n = KEYNAME[e.code]; if (n) { KEYS[n] = true; if (e.target === tc || e.target === document.body || /^Arrow|^Page/.test(e.code)) e.preventDefault(); }
    if (e.code === 'Home') { LS.cam.fit(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { const n = KEYNAME[e.code]; if (n) KEYS[n] = false; if (e.key === 'Shift' || e.key === 'Meta') clearKeys(); });
  addEventListener('blur', clearKeys); document.addEventListener('visibilitychange', clearKeys); tc.addEventListener('blur', clearKeys);

  /* inspect */
  let inspected = null;
  function inspectTile(t) {
    inspected = { x: t.x, y: t.y }; LS.town.ghostTiles([[t.x, t.y, 2]]); updateInspect();
    const box = $('inspect-plate'); if (!box.hidden) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });      // the readout sits at the foot of the side panel: bring it into view
  }
  function updateInspect() {
    const box = $('inspect-plate'); if (!inspected || !W) { box.hidden = true; return; }
    const d = Sx.describe(W, inspected.x, inspected.y); if (!d) { box.hidden = true; return; }
    const t = inspected.y * N + inspected.x, sid = W.stc[t], s = sid ? W.st[sid - 1] : null; box.hidden = false; $('insp-at').textContent = `${inspected.x}, ${inspected.y}`;
    let h = '';
    if (s && !s.gone && Sx.STRUCT[s.type]) {
      const B = Sx.STRUCT[s.type]; h += kv(B.name, s.off > 0 ? 'DOWN ' + s.off + ' mo' : s.breach ? 'BREACHED' : (s.pr > 0.4 ? 'running' : 'no power'), s.off > 0 || s.breach ? 'bad' : s.pr > 0.4 ? 'ok' : 'want') + `<div class="hint">${B.blurb}</div>`;
      if (s.off > 0 || s.breach) h += `<button id="b-repair" class="wide">Send a repair crew (80 cr)</button>`;
    } else h += kv('Ground', d.zone ? d.zone + (d.level ? ', level ' + d.level : ', not built') : d.road ? 'Road' : d.wet ? 'Water or ice' : 'Open');
    const dm = W.domes.find((q) => !q.gone && Math.hypot(inspected.x + 0.5 - q.x, inspected.y + 0.5 - q.y) <= q.r);       // a dome covers its tiles but is not on one of them: show it here too, with its repair button
    if (dm && dm !== s) { h += kv('Dome', dm.breach ? 'BREACHED ' + dm.breach + ' mo' : dm.live ? 'sealed' : 'not live (power, pipe, air)', dm.breach ? 'bad' : dm.live ? 'ok' : 'want'); if (dm.breach) h += `<button id="b-repair-dome" class="wide">Send a repair crew (80 cr)</button>`; }
    h += kv('Power', Math.round(d.pow * 100) + '%', d.pow > 0.5 ? 'ok' : 'want') + kv('Water', Math.round(d.wtr * 100) + '%', d.wtr > 0.4 ? 'ok' : 'want') + kv('Land value', Math.round(d.lv * 100) + '%') + kv('Smoke', Math.round(d.poll * 100) + '%') + kv('Unrest', Math.round(d.crime * 100) + '%') + kv('Health / school / rescue', `${Math.round(d.health * 100)} / ${Math.round(d.edu * 100)} / ${Math.round(d.safe * 100)}%`);
    $('inspect').innerHTML = h; $('inspect').className = 'in inspect';
    const rb = $('b-repair'); if (rb) rb.onclick = () => { if (Sx.repair(W, s)) { toast('Crew dispatched.'); afterAction(); } else toast('Not enough funds.', true); };
    const rd = $('b-repair-dome'); if (rd) rd.onclick = () => { if (Sx.repair(W, dm)) { toast('Crew dispatched to the dome.'); afterAction(); } else toast('Not enough funds.', true); };
  }

  /* town panels */
  const WHO = {}; for (const a of Sx.ADVISORS) WHO[a.id] = a;
  const portraits = {};
  /* portraits are 256 px pictures made once from the same models (assets/portraits/<look>.jpg, about 12 KB each). If one is missing the model is loaded and drawn live, once. */
  function portrait(id) { if (!portraits[id]) portraits[id] = 'assets/portraits/' + WHO[id].look + '.jpg'; }
  const liveAsked = {};
  window.__lfPortrait = (id) => {
    if (liveAsked[id] || !window.People) return; liveAsked[id] = true;
    window.People.portrait(WHO[id].look).then((u) => { if (u) { portraits[id] = u; renderAdvisors(true); const im = $('advice') && $('advice').querySelector('img'); if (im && window.__adviceWho === id) im.src = u; } }).catch(() => { /* none */ });
  };
  let advList = [];
  /* P1-05: where to build next. A free tile with road, power and water beside it (and air, under a dome, where the air is not open) that has the most
     such neighbours in a 4 x 4 block, nearest the lander. The advice cards point at it, and with no tool in hand a green block and ring show it. */
  const SPOT_KEYS = { idlecash: 1, beds: 1, beds0: 1 };
  let spotCache = { month: -1, w: null, at: null }, hintOn = false;
  function spotFor() {
    if (spotCache.w === W && spotCache.month === W.month) return spotCache.at;
    const open = W.env.open, lander = W.st.find((q) => q.type === 'lander' && !q.gone), hx = lander ? lander.cx : 48, hy = lander ? lander.cy : 48;
    const free = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return 0; const t = y * N + x, f = W.svc[t]; return (f & 7) === 7 && (open || (f & 8)) && !W.zone[t] && !W.zb[t] && !W.stc[t] && !W.road[t] && Sx.canZone(W, x, y) ? 1 : 0; };
    let best = null, bs = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (!free(x, y)) continue; let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) n += free(x + i, y + j); const sc = n - 0.04 * Math.hypot(x - hx, y - hy); if (n >= 4 && sc > bs) { bs = sc; best = { x, y }; } }
    spotCache = { month: W.month, w: W, at: best }; return best;
  }
  function updateHint() {                       // draws the suggested block while nothing else is being previewed
    if (!townReady || mode !== 'town') return;
    const want = (!tool || tool === 'look') && !dragging && !drag && !pendingBuild && advList.some((a) => SPOT_KEYS[a.key] && a.sev >= 1), at = want ? spotFor() : null;
    if (at) {
      const list = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = at.x + i, y = at.y + j; if (x < N && y < N && Sx.canZone(W, x, y) && !W.zone[y * N + x]) list.push([x, y, 1]); }
      LS.town.ghostTiles(list); LS.town.ghostRange(at.x + 2, at.y + 2, 3.2, true); hintOn = true;
    } else if (hintOn) { if (!tool || tool === 'look') LS.town.ghostClear(); hintOn = false; }
  }
  function renderAdvisors(force) {
    for (const A of Sx.ADVISORS) portrait(A.id);
    advList = Sx.advise(W);
    for (const a of advList) if (!a.at && SPOT_KEYS[a.key]) a.at = spotFor();          // P1-05: "build more" advice points at a real, ready place
    const best = {}; for (const a of advList) if (!best[a.who]) best[a.who] = a;
    const rows = Sx.ADVISORS.map((A) => best[A.id] ? { A, a: best[A.id] } : { A, a: { sev: 0, text: 'Nothing to report.', at: null } });
    rows.sort((x, y) => y.a.sev - x.a.sev);
    const sig = rows.map((r) => r.A.id + r.a.sev + r.a.text).join('|') + Object.keys(portraits).length;
    if (!force && sig === renderAdvisors.sig) return; renderAdvisors.sig = sig;
    $('advcount').textContent = advList.filter((a) => a.sev >= 2).length ? advList.filter((a) => a.sev >= 2).length + ' asking' : 'quiet';
    $('advisors').innerHTML = rows.map((r) => `<div class="advcard s${r.a.sev}${r.a.sev ? '' : ' quiet'}" data-w="${r.A.id}"><img alt="${r.A.name}" ${portraits[r.A.id] ? 'src="' + portraits[r.A.id] + '"' : ''} onerror="__lfPortrait('${r.A.id}')"><div><h3>${r.A.name}<small>${r.A.role}</small></h3><p>${r.a.text}</p></div></div>`).join('');
    $('advisors').querySelectorAll('.advcard').forEach((el) => { const a = best[el.dataset.w]; if (a && a.at) el.onclick = () => focusTile(a.at); });
    for (const A of Sx.ADVISORS) portrait(A.id);
  }
  function focusTile(p) { LS.cam.look(p.x + 0.5, p.y + 0.5); flashAt = { t: 3 }; inspectTile({ x: Math.floor(p.x), y: Math.floor(p.y) }); }   // looking at a problem also opens its readout (and the repair button)
  function renderBudget() {
    const net = W.lastNet, pct = (v) => Math.round(v * 100) + '%';
    $('budnet').textContent = (net >= 0 ? '+' : '') + net.toFixed(1) + ' cr per month';
    const slider = (id, label, val, min, max, step, show) => `<div class="budrow"><label for="${id}">${label}</label><b>${show}</b><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`;
    const sig = [W.tax, W.fund.health, W.fund.edu, W.fund.safe].join();
    const html = kv('Treasury', fmt(W.bank.funds) + ' cr') + kv('Taxes', '+' + (W.taxIn || 0).toFixed(1), 'ok') + kv('Upkeep', '-' + (W.expense || 0).toFixed(1), W.expense > W.income ? 'bad' : '')
      + slider('bd-tax', 'Tax rate', W.tax, 0.4, 1.6, 0.05, pct(W.tax)) + slider('bd-h', 'Clinics funding', W.fund.health, 0.4, 1.4, 0.05, pct(W.fund.health)) + slider('bd-e', 'Schools funding', W.fund.edu, 0.4, 1.4, 0.05, pct(W.fund.edu)) + slider('bd-s', 'Rescue funding', W.fund.safe, 0.4, 1.4, 0.05, pct(W.fund.safe))
      + '<div class="hint">Higher taxes raise credits and lower happiness. Funding below 100% saves upkeep and weakens the cover.</div>';
    if (renderBudget.key === sig && !renderBudget.force) { const el = $('budget').querySelector('.kv b'); if (el) { const k = $('budget').querySelectorAll('.kv b'); k[0].textContent = fmt(W.bank.funds) + ' cr'; k[1].textContent = '+' + (W.taxIn || 0).toFixed(1); k[2].textContent = '-' + (W.expense || 0).toFixed(1); return; } }
    renderBudget.key = sig; renderBudget.force = false; $('budget').innerHTML = html;
    const bind = (id, fn) => { $(id).oninput = (e) => { fn(+e.target.value); renderBudget.key = [W.tax, W.fund.health, W.fund.edu, W.fund.safe].join(); const row = e.target.parentElement; row.querySelector('b').textContent = Math.round(+e.target.value * 100) + '%'; }; };
    bind('bd-tax', (v) => { W.tax = v; }); bind('bd-h', (v) => { W.fund.health = v; }); bind('bd-e', (v) => { W.fund.edu = v; }); bind('bd-s', (v) => { W.fund.safe = v; });
  }
  function clockText() { const h = Math.floor(hour) % 24, m = Math.floor((hour % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  function chipsList() {
    const out = [], A = (txt, cls, at) => out.push({ txt, cls, at });
    const lander = W.st.find((s) => s.type === 'lander' && !s.gone), hub = lander ? { x: Math.floor(lander.cx), y: Math.floor(lander.cy) } : { x: 48, y: 48 };
    if (W.alert && W.alert.type === 'flare') A('Radiation alert: flare next month', 'bad', hub);
    if (W.storm > 0) A('Dust storm', '', hub);
    if (W.disease > 0) A('Outbreak', 'bad', hub);
    for (const d of W.domes) if (d.breach) A('Dome breach', 'bad', { x: Math.floor(d.x), y: Math.floor(d.y) });
    for (const s of W.st) if (!s.gone && s.off > 0) { A(Sx.STRUCT[s.type].name + ' down', 'bad', { x: Math.floor(s.cx), y: Math.floor(s.cy) }); break; }
    if (W.foodRatio < 0.95) A(W.ration > 0 ? 'Ration ' + Math.round(W.ration / Math.max(1, W.pop)) + ' mo' : 'Food short', W.ration > 0 && W.foodRatio > 0.5 ? '' : 'bad', null);
    if (W.power.dem > 0 && W.power.ratio < 0.95) A('Power short', 'bad', null);
    if (W.bank.funds < 100) A('Funds low', '', null);
    if (W.env.open && !W.openFlag) { /* air is breathable here */ }
    return out.slice(0, 5);
  }
  function updateTownUI() {
    const wi = S.colony.settlements.indexOf(W);
    $('h-name').textContent = W.name; $('h-clock').textContent = clockText(); $('h-lamp').className = 'lamp' + (LS.U.uNight.value > 0.4 ? ' on' : '');
    $('townrank').textContent = W.env.open ? 'open air' : 'domes';
    $('gauges') && 0;
    $('tgauges').innerHTML = ring(W.foodRatio / 1.2, Math.round(W.foodRatio * 100) + '%', 'Food', st(W.foodRatio, 1, 0.9)) + ring(W.power.dem ? W.power.ratio : 1, Math.round((W.power.dem ? W.power.ratio : 1) * 100) + '%', 'Power', st(W.power.ratio, 1, 0.9))
      + ring(W.waterN.dem ? W.waterN.ratio : 1, Math.round((W.waterN.dem ? W.waterN.ratio : 1) * 100) + '%', 'Water', st(W.waterN.ratio, 1, 0.9)) + ring(W.happy, Math.round(W.happy * 100) + '%', 'Happy', st(W.happy, 0.6, 0.35));
    const names = ['', 'Homes', 'Farms', 'Industry', 'Labs', 'Shops'];
    $('demand').innerHTML = [1, 2, 3, 4, 5].map((z) => { const v = Math.max(-1, Math.min(1, W.demand[z] || 0)); return `<div><div class="bar"><i class="${v < 0 ? 'neg' : ''}" style="${v >= 0 ? `bottom:50%;height:${v * 50}%` : `top:50%;height:${-v * 50}%`}"></i></div>${names[z]}</div>`; }).join('');
    $('tkv').innerHTML = kv('People', fmt(W.pop)) + kv('Beds', fmt(W.beds), W.pop > W.beds * 1.02 ? 'bad' : '') + kv('Jobs / workers', fmt(W.jobs) + ' / ' + fmt(W.workers), W.stats.unemployment > 0.25 ? 'want' : '') + kv('Funds', fmt(W.bank.funds) + ' cr', W.bank.funds < 150 ? 'bad' : '')
      + (W.ration > 0 ? kv('Landing ration', Math.max(1, Math.round(W.ration / Math.max(1, W.pop))) + ' months', W.ration / Math.max(1, W.pop) < 3 ? 'want' : '') : '') + kv('Land value', Math.round(W.stats.lv * 100) + '%') + kv('Unrest', Math.round(W.stats.crime * 100) + '%', W.stats.crime > 0.45 ? 'bad' : '') + kv('Reach', W.reach.toFixed(1) + ' deg') + kv('Buildings', W.built.reduce((a, b) => a + b, 0));
    $('now').textContent = (advList[0] && advList[0].sev > 0 ? advList[0].text : C.now(S));
    $('nowplate').className = 'plate now' + (advList[0] && advList[0].sev >= 3 ? ' alarm' : '');
    renderAdvisors(); renderBudget(); updateInspect();
    const chips = chipsList(); const sig = chips.map((c) => c.txt).join('|');
    if (updateTownUI.sig !== sig) { updateTownUI.sig = sig; $('chips').innerHTML = ''; chips.forEach((c) => { const e = document.createElement('div'); e.className = 'chip ' + c.cls; e.textContent = c.txt; if (c.at) e.onclick = () => focusTile(c.at); $('chips').appendChild(e); }); }
    $('tlog').innerHTML = W.log.slice(-50).reverse().map((l) => `<div class="${l.kind}">${Math.floor(l.month / 12)}.${String(l.month % 12 + 1).padStart(2, '0')} ${l.msg}</div>`).join('');
    // the advice pop-up: one new serious request at a time
    const top = advList.find((a) => a.sev >= 3);
    if (top && adviceKey !== top.key) { adviceKey = top.key; adviceT = 7; window.__adviceWho = top.who; const A = WHO[top.who]; portrait(top.who); $('advice').innerHTML = `<img alt="" ${portraits[top.who] ? 'src="' + portraits[top.who] + '"' : ''} onerror="__lfPortrait('${top.who}')"><div><b>${A.name}</b>${top.text}</div>`; $('advice').hidden = false; }
    if (!top) adviceKey = '';
  }
  function updateUI() {
    updateRail(); updateGuide();
    const ban = $('banner'), K = S.colony;
    if (K && K.lost) { ban.className = 'banner lose'; ban.textContent = 'The colony is lost. ' + K.lostWhy; }
    else if (S.won) { ban.className = 'banner win'; ban.textContent = 'Landfall complete. The settlements hold. Keep playing if you like.'; }
    else if (S.survey >= 1 && S.flareNow === 0 && S.nextFlare - S.year <= 2) { ban.className = 'banner warn'; ban.textContent = 'Flare warning: a superflare is expected within two years.'; }
    else { ban.className = 'banner'; ban.textContent = ''; }
    if (mode === 'planet') { $('now').textContent = K ? C.now(S) : ''; $('nowplate').className = 'plate now' + (K && (K.lost || K.foodRatio < 0.95 || K.powerRatio < 0.9) ? ' alarm' : '') + (S.won ? ' done' : ''); updatePlanetUI(); drawCharts(); }
    else if (W) { refreshTools(); updateTownUI(); updateHint(); }
  }


  /* ---------- first steps: a short, skippable list, ticked off by what the town actually has ---------- */
  const GUIDE_STALE_MONTHS = 36;               // TUNING: the first-steps card shrinks to one line after this many months of play
  let guideOpen = false;
  const SMALL = () => window.innerHeight <= 460 || (window.Mobile && Mobile.phone);
  const cnt = (a) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i]) n++; return n; };
  const cntZ = (w, z) => { let n = 0; for (let i = 0; i < w.zone.length; i++) if (w.zone[i] === z) n++; return n; };
  const nShel = (w) => w.st.filter((q) => q.type === 'shelter' && !q.gone).length;
  const guideBase = (w) => ({ road: cnt(w.road), pow: cnt(w.pow), pipe: cnt(w.pipe), z1: cntZ(w, 1), z2: cntZ(w, 2), shel: nShel(w), month: w.month });
  const STEPS = [
    { id: 'road', hl: '[data-t=road]', short: 'Road', sm: 'Pick <b>Road</b> and drag a street over open ground.', text: 'Pick <b>Road</b> (key R) and drag a straight street across open ground. Zones, power and pipes all follow roads.', done: (w, b) => cnt(w.road) >= b.road + 6 },
    { id: 'pow', hl: '[data-t=pow]', short: 'Power', sm: 'Pick <b>Power line</b>, drag it along your new road.', text: 'Pick <b>Power line</b> (T) and drag it along your new road, joining the lines already there. Anything beside a line has power.', done: (w, b) => cnt(w.pow) >= b.pow + 4 },
    { id: 'pipe', hl: '[data-t=pipe]', short: 'Water', sm: 'Pick <b>Pipe</b>, drag water along the same road.', text: 'Pick <b>Pipe</b> (P) and drag water along the same road, joining the pipes already there.', done: (w, b) => cnt(w.pipe) >= b.pipe + 4 },
    { id: 'house', hl: '[data-t=z1]', short: 'Homes', sm: 'Pick <b>Housing</b>, drag a block beside a road under the dome.', text: 'Pick <b>Housing</b> and drag a block beside a road. Where the air is not breathable it must be under the glass of a dome: green tiles will be built, amber ones will not.', done: (w, b) => cntZ(w, 1) >= b.z1 + 8 },
    { id: 'play', hl: '#speeds [data-sp="1"]', short: 'Time', sm: 'Press <b>play</b>. Buildings appear; NOW says what is missing.', text: 'Press <b>play</b> (space). Months pass and buildings appear. The NOW box says what is holding you back.', done: (w, b) => w.month >= b.month + 3 },
    { id: 'farm', hl: '[data-t=z2]', short: 'Food', sm: 'Pick <b>Farms</b>, zone a block beside the road.', text: 'People eat. Pick <b>Farms</b> and zone a block beside the road. Watch the Food ring stay above 100%.', done: (w, b) => cntZ(w, 2) >= b.z2 + 8 },
    { id: 'shel', hl: '[data-t=shelter]', short: 'Shelter', sm: 'Place a <b>Radiation shelter</b> near the homes (Services).', text: 'Flares will come. Place a <b>Radiation shelter</b> (Services) near the homes.', done: (w, b) => nShel(w) > b.shel },
    { id: 'plan', hl: '#modes button:first-child', short: 'Planet', sm: 'Press <b>Planet</b>, <b>Found a settlement</b>, then click a place twice.', text: 'Press <b>Planet</b>, then <b>Found a settlement</b>: the globe turns to open ground; click or tap a place twice to land (drag turns the globe). A second town claims more of the world.', done: (w, b, S2) => S2.colony.settlements.length > 1 },
  ];
  function updateGuide() {
    const el = $('guide'); if (!S || !S.colony || !S.colony.settlements.length) { el.hidden = true; return; }
    const w0 = S.colony.settlements[0], g = S.guide || (S.guide = { on: S.year <= 1, base: guideBase(w0), done: {} });
    document.querySelectorAll('.guided').forEach((b) => b.classList.remove('guided'));
    if (!g.on) { el.hidden = true; return; }
    for (const st2 of STEPS) if (!g.done[st2.id] && st2.done(w0, g.base, S)) g.done[st2.id] = 1;
    const cur = STEPS.findIndex((q) => !g.done[q.id]);
    if (cur < 0) { g.on = false; el.hidden = true; toast('First steps done. Now grow: more homes, food, services, then settle new ground.'); return; }
    const inside = innerWidth < 900 || SMALL(), tgt0 = inside ? $('side') : $('mapbox');          // P1-04: on a narrow or low page the card is a row at the top of the side panel, never over the map
    if (el.parentNode !== tgt0) { if (inside) tgt0.insertBefore(el, tgt0.firstChild); else tgt0.insertBefore(el, $('confirm')); }
    el.classList.toggle('inside', inside);
    if (g.y0 == null) g.y0 = w0.month;
    const min = inside ? !guideOpen : (g.min != null ? g.min : w0.month - g.y0 >= GUIDE_STALE_MONTHS);       // collapsed to one line: by hand, or by itself once the town is three years old
    el.classList.toggle('min', min); $('g-min').textContent = min ? 'More' : 'Less';
    el.hidden = false; $('g-n').textContent = (cur + 1) + ' of ' + STEPS.length; const offView = mode === 'planet' && STEPS[cur].id !== 'plan' && STEPS[cur].id !== 'play';
    $('g-text').innerHTML = offView ? 'Building happens in the town. Press <b>Settlement</b> to carry on.' : SMALL() ? STEPS[cur].sm : STEPS[cur].text;
    $('g-bar').innerHTML = STEPS.map((q, i) => `<i class="${g.done[q.id] ? 'ok' : i === cur ? 'now' : ''}" title="${q.short}"></i>`).join('');
    const hl = offView ? document.querySelector('#modes button:last-child') : document.querySelector(STEPS[cur].hl); if (hl && !(STEPS[cur].id === 'plan' && mode === 'planet')) hl.classList.add('guided');
    if (STEPS[cur].id === 'plan' && mode === 'planet') $('b-found').classList.add('guided');
    const tgt = document.querySelector('.guided'), key = cur + mode;                    // bring the glowing button into view once per step and view
    if (tgt && g.seen !== key) { g.seen = key; tgt.scrollIntoView({ block: 'nearest' }); }
  }
  $('g-min').onclick = () => { const g = S && S.guide; if (!g) return; if (innerWidth < 900 || SMALL()) guideOpen = !guideOpen; else g.min = !$('guide').classList.contains('min'); updateGuide(); };
  $('g-skip').onclick = () => { if (S && S.guide) { S.guide.on = false; updateGuide(); } };
  $('b-guide').onclick = () => { if (!S) return; const g = S.guide; if (!g) return; if (g.on) { g.on = false; } else { g.on = true; if (STEPS.every((q) => g.done[q.id])) { g.done = {}; g.base = guideBase(S.colony.settlements[0]); } } updateGuide(); };

  /* ---------- planet clicks ---------- */
  const TYPE = ['Land', 'Liquid water', 'Ice', 'Snow-covered land'];
  function cellTip(c) {
    const th = (((c / NS) | 0) + 0.5) * DTH * 180 / Math.PI;
    let t = `${TYPE[S.cellType[c]]}, ${th.toFixed(0)} deg from the star point\n${S.cellT[c].toFixed(0)} K (${(S.cellT[c] - 273.15).toFixed(0)} C), life ${(S.bio[c] * 100).toFixed(0)}%\n${['Not habitable', 'Domes only', 'Open-air habitable'][S.hab[c]]}`;
    if (S.colony) { const w = S.colony.settlements.find((q) => q.cell === c); if (w) t += `\n${w.name}, ${fmt(w.pop)} people (click to enter)`; if (foundMode) { const r = C.canFound(S, c); t += r.ok ? `\nFound here: ${C.FOUND.people} settlers, ${C.FOUND.ip} Industry, ${C.FOUND.funds} cr` : '\n' + r.why; } }
    return t;
  }
  const pmap = $('map'); let pdrag = null, pnoClick = false; const pts = new Map(); let pinch = 0, pz = {};
  pmap.addEventListener('pointerdown', (ev) => { pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (pts.size === 2) { const a = [...pts.values()]; pinch = Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y); pz = {}; pdrag = null; pnoClick = true; return; } if (ev.button === 0) { pdrag = { x: ev.clientX, y: ev.clientY, moved: 0 }; pnoClick = false; try { pmap.setPointerCapture(ev.pointerId); } catch (e) { /* none */ } } });
  pmap.addEventListener('pointerup', (ev) => { pts.delete(ev.pointerId); if (pdrag && pdrag.moved > 5) pnoClick = true; pdrag = null; });
  pmap.addEventListener('pointercancel', (ev) => { pts.delete(ev.pointerId); pdrag = null; });
  pmap.addEventListener('wheel', (ev) => { ev.preventDefault(); G.zoom(Math.exp(wheelDy(ev) * (ev.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  pmap.addEventListener('pointermove', (ev) => {
    if (pts.has(ev.pointerId)) pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size >= 2) { const a = [...pts.values()], d = Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y); if (d > 40) { const f = pinchStep(pz, d); if (f !== 1) G.zoom(f); } return; }
    if (pdrag) { const dx = ev.clientX - pdrag.x, dy = ev.clientY - pdrag.y; pdrag.moved += Math.abs(dx) + Math.abs(dy); pdrag.x = ev.clientX; pdrag.y = ev.clientY; if (pdrag.moved > 5) { G.drag(dx, dy); Shell.hideTip(); return; } }
    kbd = false; lastMouse = { x: ev.clientX, y: ev.clientY };
    const c = G.pick(ev.clientX, ev.clientY); if (c !== hover) { hover = c; dirty = true; }
    if (c < 0 || !S) Shell.hideTip(); else Shell.showTip(cellTip(c), ev.clientX, ev.clientY);
  });
  pmap.addEventListener('pointerleave', () => { hover = -1; dirty = true; Shell.hideTip(); });
  pmap.addEventListener('click', (ev) => { if (pnoClick) { pnoClick = false; return; } planetAct(G.pick(ev.clientX, ev.clientY)); });
  pmap.addEventListener('contextmenu', (ev) => { ev.preventDefault(); setFound(false); });
  function planetAct(c) {
    if (!S || !S.colony || c < 0) return;
    if (foundMode) {
      if (pending === c) { const r = C.found(S, c); if (r.ok) { setSpeed(0); toast('Landing craft down at ' + r.W.name + '. Time is paused: open it and zone farms before you press play.'); pending = -1; setFound(false); dirty = uiDirty = gdirty = true; save(); } else Shell.showTip(r.why, lastMouse.x, lastMouse.y); }
      else { const r = C.canFound(S, c); if (r.ok) { pending = c; $('foundinfo').textContent = `Click the same place again to land ${fmt(C.FOUND.people)} settlers here. They arrive with a reactor, water, a street grid and a landing ration of ${Sx.RATION_MONTHS} months of food, but no farms: zone farms in the first months or the ration runs out and they go hungry.`; } else { pending = -1; Shell.showTip(r.why, lastMouse.x, lastMouse.y); } }
      dirty = true; return;
    }
    const w = S.colony.settlements.find((q) => q.cell === c); if (w) enterTown(w);
  }
  /* the far ground is usually round the back of the globe: turn it to the nearest place a settlement could go, and say so */
  function turnToSite() {
    if (!G || !S || !S.colony) return null;
    const K = S.colony, base = W || K.settlements[0]; if (!base) return null;
    let best = -1, bd = 1e9;
    for (let c = 0; c < M.NC; c++) {
      if (!C.siteInfo(S, c).ok) continue;
      let d = 1e9; for (const w of K.settlements) d = Math.min(d, C.angle(w.cell, c)); if (d < C.FOUND.apart) continue;
      const a = C.angle(base.cell, c); if (a < bd) { bd = a; best = c; }
    }
    if (best >= 0) G.lookAtCell(best);
    return best >= 0 ? Math.round(bd) : null;
  }
  function setFound(on) {
    foundMode = on; pending = -1; if (on) { tool = null; } $('mapbox').classList.toggle('found', on);
    let turned = null; if (on) turned = turnToSite();
    $('foundinfo').textContent = on ? `Pick a place: land, 225 to 335 K, at least ${C.FOUND.apart} degrees from other settlements. Costs ${C.FOUND.people} settlers from a town of ${fmt(C.FOUND.donorMin)}+, ${C.FOUND.ip} Industry, ${C.FOUND.funds} cr.` + (turned != null ? ` The globe has turned to the nearest open ground, ${turned} degrees from home; drag to turn it further, scroll or pinch to zoom.` : ' Drag the globe to turn it: open ground is on the far side.') : ''; dirty = uiDirty = true;
  }
  $('b-found').onclick = () => setFound(!foundMode);
  pmap.addEventListener('keydown', (ev) => {
    const k = ev.key; let used = true;
    if (k === 'ArrowUp') cur.b = Math.max(0, cur.b - 1); else if (k === 'ArrowDown') cur.b = Math.min(NB - 1, cur.b + 1);
    else if (k === 'ArrowLeft') cur.s = (cur.s + NS - 1) % NS; else if (k === 'ArrowRight') cur.s = (cur.s + 1) % NS;
    else if (k === 'Enter' || k === ' ') planetAct(cur.b * NS + cur.s);
    else used = false;
    if (used) { ev.preventDefault(); ev.stopPropagation(); kbd = true; hover = cur.b * NS + cur.s; dirty = true; G.lookAtCell(hover); const p = G.project(hover); Shell.showTip(cellTip(hover), p.x, p.y); }
  });
  pmap.addEventListener('blur', () => { kbd = false; hover = -1; dirty = true; Shell.hideTip(); });

  /* ---------- modes ---------- */
  /* the veil: shown while the town is being made and its shaders compile, gone once the third real frame has been drawn (or after 15 s, whatever happens) */
  let veilFrames = -1, veilTimer = 0;
  function veilOn() { const v = $('veil'); v.hidden = false; v.classList.remove('out'); veilFrames = 0; clearTimeout(veilTimer); veilTimer = setTimeout(veilOff, 15000); }
  function veilOff() { if (veilFrames < 0 && $('veil').hidden) return; veilFrames = -1; clearTimeout(veilTimer); const v = $('veil'); v.classList.add('out'); setTimeout(() => { if (veilFrames < 0) v.hidden = true; }, 300); }
  function ensureTown() {
    if (townReady) return Promise.resolve();
    return Gfx.ready().then(() => {
      LS.init($('town'), Gfx); LS.town.init(LS.ctx); window.People.init(LS.ctx); if (window.Life) window.Life.init(LS.ctx); LS.stage.stop(); townReady = true;
      const prevF = LS.onFrame; LS.onFrame = (dt, t) => { if (prevF) prevF(dt, t); if (veilFrames >= 0 && ++veilFrames >= 3) { veilOff(); if (typeof LS.onFirstFrame === 'function') LS.onFirstFrame(); } };
      buildTools(); buildOverlays();
    });
  }
  function enterTown(w) {
    if (w) W = w; if (!W) W = S.colony.settlements[0];
    if (!townReady) veilOn();
    ensureTown().then(() => { setMode('town'); });
  }
  function setMode(m) {
    if (m === 'town' && !W) W = S.colony.settlements[0];
    if (m === 'town' && !townReady) { enterTown(W); return; }
    mode = m; Shell.hideTip(); $('side').scrollTop = 0;                     // each view starts at the top of its panel
    $('mapbox').className = 'mapbox m-' + m + (tool && tool !== 'look' ? ' tool' : '') + (foundMode ? ' found' : '');
    $('town-panels').hidden = m !== 'town'; $('planet-panels').hidden = m !== 'planet'; $('hud').hidden = m !== 'town';
    if (m === 'town') {
      if (G) G.stop(); if (LS.W !== W) { if (veilFrames < 0 && $('veil').hidden) veilOn(); LS.setTown(W); LS.refresh({ env: true, paint: true }); setTownOverlay(tover); }
      LS.stage.start(); LS.stage.size(); LS.setClock(hour); LS.refresh({ env: true }); refreshTools();
      $('b-step').textContent = '+1 mo'; $('b-step').dataset.tip = 'One month (.)'; renderAdvisors.sig = ''; renderBudget.force = true; advList = Sx.advise(W);
    } else {
      veilOff(); if (LS.stage) LS.stage.stop(); if (G) { if (S) renderGlobeMarks(); G.size(); G.start(); } townReady && LS.town.ghostClear(); setTool(null);
      if (W && G) G.lookAtCell(W.cell);
    }
    buildModes(); buildOverlays(); dirty = uiDirty = gdirty = true; updateUI();
  }

  /* ---------- controls ---------- */
  function setSpeed(i) { speedIx = i; document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.sp === i)); }
  document.querySelectorAll('#speeds button').forEach((b) => { b.onclick = () => setSpeed(+b.dataset.sp); });
  $('b-step').onclick = () => { advance(true); dirty = uiDirty = true; };
  $('sh-btn').onclick = () => { S.buildingShield = !S.buildingShield; updateUI(); };
  $('survey').onclick = () => { M.buySurvey(S); updateUI(); save(); };
  $('b-menu').onclick = () => { setSpeed(0); save(); showTitle(); };
  $('b-save').onclick = () => { save(); toast('Saved.'); };
  addEventListener('keydown', (e) => {
    if (Shell.isSheetOpen() || $('game').hidden) return;
    const tag = e.target.tagName; if (tag === 'INPUT' && e.target.type === 'number') return;
    if (e.key === 'Escape') { if (mode === 'town') { setTool(null); inspected = null; $('inspect-plate').hidden = true; LS.town.ghostClear(); } else setFound(false); return; }
    if (e.key === 'Tab' && !e.shiftKey && (e.target === document.body || e.target === tc)) { e.preventDefault(); if (mode === 'planet') enterTown(W); else setMode('planet'); return; }
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.target.id === 'map' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ') { e.preventDefault(); setSpeed(speedIx ? 0 : 1); }
    else if (e.key === '1') setSpeed(1); else if (e.key === '2') setSpeed(2); else if (e.key === '3') setSpeed(3);
    else if (e.key === '.') { advance(true); dirty = uiDirty = true; }
    else if (mode === 'town' && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'r') setTool(tool === 'road' ? null : 'road'); else if (k === 't') setTool(tool === 'pow' ? null : 'pow'); else if (k === 'p') setTool(tool === 'pipe' ? null : 'pipe'); else if (k === 'b') setTool(tool === 'dozer' ? null : 'dozer');
      else if (k === 'o') { const ks = ['off'].concat(Object.keys(LS.OVERLAYS)); setTownOverlay(ks[(ks.indexOf(tover) + 1) % ks.length]); }
    }
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  /* ---------- game flow ---------- */
  /* one colony month. At month 0 the planet turns a year first. */
  function advance(single) {
    if (!S || !S.colony || S.colony.lost) return;
    if (monthIx === 0) { M.step(S); C.begin(S); }
    C.month(S, monthIx, { live: single || speedIx < 3 });
    monthIx++;
    if (monthIx >= 12) { monthIx = 0; C.end(S); if (S.year - lastSave >= 10) save(); if (S.colony.lost || (S.won && !S._wonSaved)) { if (S.won) S._wonSaved = true; save(); if (S.colony.lost) setSpeed(0); } gdirty = true; }
    drainEvents(); autoSlow();
  }
  /* fast time must never outrun a decision: a flare, a dome breach or a starving town stops or slows it, once per cause, and says why */
  const slowed = {};
  function autoSlow() {
    if (speedIx < 2 || !S || !S.colony) return;
    const stop = (key, text, pause) => { if (slowed[key]) return; slowed[key] = 1; setSpeed(pause ? 0 : 1); toast(text + (pause ? ' Time is paused.' : ' Speed lowered to 1x.'), true); };
    if (S.survey >= 1 && S.flareNow === 0 && S.nextFlare - S.year <= 2) stop('f' + Math.round(S.nextFlare), 'Flare warning: a superflare is expected within two years. Place radiation shelters.', true);
    for (const w of S.colony.settlements) {
      if (w.alert && w.alert.type === 'flare') stop('a' + S.year, 'Radiation alert at ' + w.name + ': a flare arrives next month.', false);
      for (const d of w.domes) if (d.breach) stop('b' + w.name + w.month, 'Dome breach at ' + w.name + '.', true);
      if (w.pop > 300 && w.ration === 0 && w.fed < 0.5 && w.foodRatio < 0.5) stop('h' + w.name + Math.floor(w.month / 24), w.name + ' is starving.', true);
    }
  }
  let evToast = 0;
  function drainEvents() {
    if (!W) return;
    for (const w of S.colony.settlements) { const ev = w.events.splice(0); if (w === W && mode === 'town') for (const e of ev) if (e.msg && (e.kind === 'bad' || e.kind === 'warn' || e.kind === 'good') && evToast <= 0) { toast(e.msg, e.kind === 'bad'); evToast = 1.5; } }
    if (W && W.dirty === false) { /* the picture notices through its own signature */ }
  }
  function startGame(preset, seed, fromSave, opts) {
    S = fromSave || (() => { const s = M.create(preset, seed); C.init(s, opts); return s; })();
    window.Proxima = { get S() { return S; }, get W() { return W; }, get G() { return G; }, M, C, Sx, LS, step: (n) => { for (let i = 0; i < (n || 1); i++) advance(true); dirty = uiDirty = true; } };
    tool = null; hover = -1; kbd = false; acc = 0; lastSave = S.year; foundMode = false; pending = -1; inspected = null;
    const ui = S._ui || {}; monthIx = ui.monthIx || 0; hour = ui.hour == null ? 8 : ui.hour; lightLock = ui.lock || 'auto'; camFollow = ui.follow !== false; syncLockBtn();
    W = S.colony.settlements[ui.cur >= 0 && S.colony.settlements[ui.cur] ? ui.cur : 0];
    $('title').hidden = true; $('game').hidden = false;
    buildPrograms(); buildModes(); setSpeed(0);
    if (S.baseCell != null) cur = { b: (S.baseCell / NS) | 0, s: S.baseCell % NS };
    mode = 'planet'; townReady && LS.W && (LS.W = null);
    setMode('planet'); if (G && S.baseCell != null) G.lookAtCell(S.baseCell, true);
    renderBudget.force = true; updateUI(); dirty = true; gdirty = true; save();
    // the first thing a new player does is look at the town: go there
    if (!fromSave) enterTown(W);
  }

  let tStage = null;
  function titleScene() {
    if (!window.Gfx || !Gfx.stage) { renderTitleMap($('titleart')); return; }
    if (tStage) { tStage.start(); tStage.size(); return; }
    const cv = $('titleart'); cv.removeAttribute('width'); cv.removeAttribute('height'); cv.style.opacity = 1;
    const st = tStage = Gfx.stage(cv, { bloom: 0.35, radius: 0.5, thresh: 1.0, exposure: 1.15, fov: 30, alpha: true }), T = st.T;
    st.scene.add(Gfx.stars(3000, 3000, 14, false));
    const pb = Gfx.planet({ radius: 5, seed: 3.9, sea: 0.45, deep: 0x15101a, shallow: 0x2c2230, land: 0x7a4a2c, high: 0xa8845a, ice: 0xdde4ee, iceLat: 0.5, clouds: 0.5, cloudColor: 0xf1d6c0, atmo: 0xff9060, atmoPower: 1.1, sunColor: 0xffa070, sunPower: 3.4, ambient: 0.02, detail: 1 });
    pb.setSun(new T.Vector3(0.95, 0.15, 0.35).normalize()); st.scene.add(pb.group);
    st.onFrame((dt) => { pb.spin(dt, 0.02); st.camera.position.set(0, 0.8, 19); st.camera.lookAt(-3.8, 0, 0); });
    st.start(); st.size();
  }
  /* ---------- title ---------- */
  function showTitle() {
    $('game').hidden = true; $('title').hidden = false; if (LS.stage) LS.stage.stop(); if (G) G.stop();
    $('m-continue').hidden = !store.get(SAVE_KEY);
    $('newbox').hidden = true; document.body.classList.remove('newopen');
    manifest = Manifest.load(); $('m-chain').hidden = !manifest; $('chaininfo').hidden = !manifest; if (manifest) $('chaininfo').textContent = 'Ark Manifest: ' + Manifest.summary(manifest);
    if (!demo) { demo = M.create('sheltered', 11); C.init(demo); }
    overlay = 'surface'; titleScene();
    (store.get(SAVE_KEY) ? $('m-continue') : $('m-new')).focus();
  }
  const PACKAGES = {
    landfall: { name: 'Landfall', blurb: 'The full game: ten thousand settlers on a sheltered ocean world.', preset: 'sheltered', kind: 'standard' },
    thin: { name: 'Thin Air', blurb: 'A hard seed: little air and little water. Slow and unforgiving.', preset: 'thin', kind: 'standard', seed: 3 },
    lost: { name: 'Lost Ocean', blurb: 'Water in plenty, no magnetic field: the star is stripping the air.', preset: 'lost', kind: 'standard' },
    sandbox: { name: 'Sandbox', blurb: 'Unlimited funds and Industry, for building without the budget.', preset: 'sheltered', kind: 'rich', sandbox: true },
  };
  function buildWorlds() {
    const box = $('worlds'); box.innerHTML = '';
    for (const k in PACKAGES) { const P = PACKAGES[k], b = document.createElement('button'); b.className = k === chosen ? 'on' : ''; b.innerHTML = `${P.name}<small>${P.blurb}</small>`; b.onclick = () => { chosen = k; if (P.seed) $('seed').value = P.seed; buildWorlds(); }; box.appendChild(b); }
  }
  function opts(kind, extra) { const o = C.fromManifest(Manifest.defaults(kind)); o.kind = kind; return Object.assign(o, extra || {}); }
  $('m-new').onclick = () => { $('newbox').hidden = !$('newbox').hidden; document.body.classList.toggle('newopen', !$('newbox').hidden); buildWorlds(); if (!$('newbox').hidden) requestAnimationFrame(() => requestAnimationFrame(() => $('m-go').scrollIntoView({ block: 'end' }))); };
  $('seedroll').onclick = () => { $('seed').value = 1 + Math.floor(Math.random() * 99999); };
  $('m-go').onclick = () => { const P = PACKAGES[chosen]; store.del(SAVE_KEY); startGame(P.preset, Math.max(1, parseInt($('seed').value, 10) || 1), null, opts(P.kind, P.sandbox ? { funds: 250000, ip: 60000 } : {})); };
  $('m-continue').onclick = () => { const s = loadSave(); if (s) startGame(null, null, s); else { store.del(SAVE_KEY); showTitle(); } };
  $('m-chain').onclick = () => { if (!manifest) return; store.del(SAVE_KEY); const h = (JSON.stringify(manifest).length * 7919) % 99991 + 1; const o = C.fromManifest(manifest); o.kind = manifest.kind || 'standard'; startGame('random', h, null, o); };
  $('m-how').onclick = () => howto();
  $('m-credits').onclick = () => Shell.credits(window.VERSION, 'PROXIMA III: LANDFALL');
  function howto() {
    Shell.sheet('How to play', `
<p>You have landed on a world that always shows one face to its star. Your settlers live in sealed domes on the narrow ring where day meets night. You run two things at once: <b>towns</b>, and the <b>planet</b> that decides where towns can be.</p>
<p>New here? The <b>First steps</b> card on the town shows what to do next and lights up the button. <b>Skip</b> hides it, <b>Guide</b> brings it back.</p>
<h3>The town (Settlement view)</h3>
<ul>
<li><b>Roads first.</b> Pick <i>Road</i> and drag. Zones, power lines and pipes all follow roads.</li>
<li><b>Power and water.</b> Place a <i>reactor</i> or <i>solar field</i> and a <i>water plant</i>, then drag <i>power lines</i> and <i>pipes</i> from them along the roads. Anything that touches a line has power; anything that touches a pipe has water.</li>
<li><b>Zones.</b> Drag a block of <i>Housing, Farms, Industry, Research</i> or <i>Commerce</i> beside a road. Builders fill it with buildings once road, power and water arrive. Better land value and services make taller, richer buildings.</li>
<li><b>Domes.</b> Where the air is not breathable, homes and labs must stand inside a <i>pressure dome</i> with an oxygen plant on the same pipes.</li>
<li><b>Services.</b> Clinics, schools, rescue stations and radiation shelters cover a radius around them. Shelters save lives when a flare arrives.</li>
<li><b>Advisors</b> tell you what is wrong and where. Click one and the view flies there. <b>Maps</b> show land value, power, water, smoke, unrest and happiness.</li>
</ul>
<h3>The planet</h3>
<p><i>Terraforming programs</i> change the air for as long as you pay in Industry. Build the <i>magnetic shield</i> or the star slowly strips the atmosphere. Life turns CO2 into oxygen, which also cools the planet. When the air is breathable, towns need no domes, and each town reaches further over the land. <b>Found a settlement</b> on the globe to claim new ground.</p>
<p><i>Great works</i> are the late sink for credits (Planet view, panel below the settlements): reactors and a seed vault lift every town; orbital mirrors and a heat-pump grid warm the whole world. Each stage costs more than the last.</p>
<h3>Winning and losing</h3>
<p>Hold <b>30% of the land settled, 400,000 people, food and power in balance, morale 50 or more</b>, for 20 years. You lose if the colony dies out.</p>
<h3>Touch</h3>
<p>One finger with a tool drags out roads, zones and lines; anything dear asks <b>Build?</b> first, and buildings wait for you to confirm. With no tool held, one finger moves the view and a tap reads a tile. <b>Two fingers</b> move, turn and pinch-zoom the town; on the globe, one finger turns it and two pinch.</p>
<h3>Keys and mouse</h3>
<p>Drag with a tool to build. Right-drag turns the view, middle-drag or <kbd>Arrows</kbd> / <kbd>W A S D</kbd> move it, the wheel zooms, <kbd>Q</kbd> <kbd>E</kbd> turn. <kbd>R</kbd> road, <kbd>T</kbd> power line, <kbd>P</kbd> pipe, <kbd>B</kbd> bulldoze, <kbd>O</kbd> next map, <kbd>Esc</kbd> put the tool away.<br>
<kbd>Space</kbd> pause, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed, <kbd>.</kbd> one month, <kbd>Tab</kbd> planet or town. The game saves every ten years and when you leave.</p>`);
  }


  /* ---------- panels that fold: the heading is the handle. Small windows start with the long reference ones folded. ---------- */
  (function () {
    const small = window.innerHeight < 600 || (window.Mobile && Mobile.touch), FOLD = ['Air & water', 'Climate & radiation', 'Temperature, substellar', 'People and climate', 'Station log', 'Town log', 'Budget', 'What we know'];
    document.querySelectorAll('#side .plate > h2, #side .paper > h2').forEach((h) => {
      h.classList.add('fold-h'); h.setAttribute('role', 'button'); h.tabIndex = 0;
      const tog = () => h.parentElement.classList.toggle('fold');
      h.addEventListener('click', tog); h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } });
      if (small && FOLD.some((f) => h.textContent.trim().startsWith(f))) h.parentElement.classList.add('fold');
    });
  })();

  /* ---------- on-screen camera keys: press repeats while held, disabled at the limits ---------- */
  (function () {
    const spec = { 'ck-in': () => (mode === 'town' ? LS.cam.zoom(0.94) : G && G.zoom(0.95)), 'ck-out': () => (mode === 'town' ? LS.cam.zoom(1.065) : G && G.zoom(1.05)),
      'ck-rl': () => LS.cam.rotate(-0.045), 'ck-rr': () => LS.cam.rotate(0.045) };
    for (const id in spec) {
      const b = $(id); let iv = 0; const stop = () => { clearInterval(iv); iv = 0; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (b.disabled) return; spec[id](); stop(); iv = setInterval(spec[id], 55); try { b.setPointerCapture(e.pointerId); } catch (x) { /* none */ } });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) b.addEventListener(ev, stop);
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); spec[id](); } });
    }
    $('ck-fit').onclick = () => LS.cam.fit();
    camKeysUpdate = () => {
      const bx = $('camkeys'); bx.hidden = !(S && (mode === 'town' ? townReady : !!G));
      if (bx.hidden) return;
      let z = 1, lo = false, hi = false;
      if (mode === 'town' && townReady) { const c = LS.cam.get(), L = LS.cam.limits; lo = c.gdist <= L.min + 0.01; hi = c.gdist >= L.max - 0.01; }
      else if (G && G.dist != null) { lo = G.dist <= 1.46; hi = G.dist >= 5.99; }
      $('ck-in').disabled = lo; $('ck-out').disabled = hi;
    };
  })();

  const DAY_SECONDS = 240;                       // TUNING: real seconds for one day-night turn of the town light, at any speed above pause
  const LOCKS = ['auto', 'day', 'dusk', 'night'];
  syncLockBtn = () => { const b = $('h-light'); if (b) { b.textContent = lightLock === 'auto' ? 'Light: auto' : 'Light: ' + lightLock; b.classList.toggle('on', lightLock !== 'auto'); } const f = $('h-follow'); if (f) { f.textContent = camFollow ? 'Follow: on' : 'Follow: off'; f.classList.toggle('on', camFollow); } };
  $('h-follow').onclick = () => { camFollow = !camFollow; syncLockBtn(); toast(camFollow ? 'The view follows big new buildings.' : 'The view stays where you put it.'); };
  $('h-light').onclick = () => { lightLock = LOCKS[(LOCKS.indexOf(lightLock) + 1) % LOCKS.length]; syncLockBtn(); };
  syncLockBtn();

  $('now').addEventListener('click', () => $('now').classList.toggle('open'));

  /* ---------- loop ---------- */
  const keyMove = (dt) => {
    if (mode !== 'town' || !townReady) return;
    const f = (KEYS['w'] || KEYS['arrowup'] ? 1 : 0) - (KEYS['s'] || KEYS['arrowdown'] ? 1 : 0), r = (KEYS['d'] || KEYS['arrowright'] ? 1 : 0) - (KEYS['a'] || KEYS['arrowleft'] ? 1 : 0);
    if (f || r) LS.cam.move(r * 60 * dt, -f * 60 * dt);
    const q = (KEYS['e'] ? 1 : 0) - (KEYS['q'] ? 1 : 0); if (q) LS.cam.orbit(-q * 160 * dt, 0);
    { const z = (KEYS['-'] ? 1 : 0) - (KEYS['+'] ? 1 : 0); if (z) LS.cam.zoom(Math.exp(z * 1.4 * dt)); }
  };
  function frame(now) {
    const dt = Math.min(0.25, (now - lastFrame) / 1000); lastFrame = now;
    if (window.Mobile && Mobile.blocked) { requestAnimationFrame(frame); return; }          // sideways-only or too-small window: nothing runs behind the notice
    if (S && !$('game').hidden) {
      if (speedIx > 0 && !Shell.isSheetOpen()) {
        acc += dt * RATES[speedIx]; let n = Math.floor(acc); acc -= n; n = Math.min(n, 40);
        for (let i = 0; i < n; i++) advance(false);
        if (n > 0) { dirty = uiDirty = true; gdirty = true; }
      }
      // the light follows the game's clock: it stands still while paused, and a day takes the same four minutes at any speed (never faster, so the town does not flicker)
      if (lightLock !== 'auto') { if (mode === 'town' && townReady) { const tgt = LS.lockHour(lightLock); let dh = ((tgt - hour + 36) % 24) - 12; hour = (hour + Math.sign(dh) * Math.min(Math.abs(dh), dt * 8) + 24) % 24; } }
      else if (speedIx > 0 && !Shell.isSheetOpen()) hour = (hour + dt * 24 / DAY_SECONDS) % 24;
      keyMove(dt); camKeysUpdate();
      evToast -= dt; if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }
      if (adviceT > 0) { adviceT -= dt; if (adviceT <= 0) $('advice').hidden = true; }
      if (mode === 'planet' && G) { renderGlobeMarks(); dirty = false; }
      else if (mode === 'town' && townReady) { LS.setClock(hour); if (Math.floor(now / 1000) !== frame.sec) { frame.sec = Math.floor(now / 1000); LS.refresh({ env: true }); } $('h-clock').textContent = clockText(); }
      if (uiDirty && now - lastUI > 150) { updateUI(); lastUI = now; uiDirty = false; }
      else if (mode === 'town' && now - lastUI > 700) { updateUI(); lastUI = now; }
    }
    requestAnimationFrame(frame);
  }

  /* the globe is built behind the title menu: one idle frame compiles its shaders, so Planet never shows a black stall (the menu never waits for it) */
  function warmGlobe() {
    const go = () => { try { if (G && !(window.Mobile && Mobile.blocked) && demo) { gdirty = true; G.warm(demo, (c) => { const col = cellColor(demo, c, (((c / NS) | 0) + 0.5) * DTH, true); return [col[0] | 0, col[1] | 0, col[2] | 0, 255]; }); } } catch (e) { console.warn('globe warm-up skipped', e); } };
    if (window.requestIdleCallback) requestIdleCallback(() => setTimeout(go, 400), { timeout: 3000 }); else setTimeout(go, 1500);
  }
  /* ---------- start ---------- */
  $('verline').textContent = 'v' + (window.VERSION || '0.2');
  demo = M.create('sheltered', 11); C.init(demo);
  Gfx.ready().then(() => { G = window.LandfallGlobe.init($('globe')); G.stop(); showTitle(); warmGlobe(); }).catch((e) => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:auto 10px 10px;color:#ff4d7d">The 3D library did not load (it needs the network for Three.js).</p>'); showTitle(); });
  window.__landfall = { get S() { return S; }, get W() { return W; }, setMode, setTool, enterTown, advance, get mode() { return mode; }, setSpeed, setTownOverlay, startGame, PACKAGES, opts, hover: () => hoverTile, setHour: (h) => { hour = h; }, get hour() { return hour; } };
  requestAnimationFrame(frame);
})();
