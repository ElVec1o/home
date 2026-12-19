/* Landfall: the controls and the instruments. Rules are in model.js (planet), settle.js (one settlement) and colony.js (all of them);
   this file only reads their state and calls their functions. The pictures are globe.js (planet) and scene3d.js, town3d.js, people.js (town). */
(function () {
  'use strict';
  const M = window.PlanetModel, C = window.Colony, Sx = window.Settle, Shell = window.Shell, LS = window.LScene, Manifest = window.Manifest;
  const { NB, NS, DTH, THETA } = M;
  const $ = (id) => document.getElementById(id);
  const TUT_PREF = 'proxima-landfall-tutorial';   // 'off' when the player asked at the title for no tutorial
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
    o.ui = { monthIx, hour, lock: lightLock, follow: camFollow, mode, cur: W ? S.colony.settlements.indexOf(W) : 0 };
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
        { const tr = trouble(w); if (tr) { const pu = 0.5 + 0.5 * Math.sin(performance.now() / 260); ctx.strokeStyle = tr.sev >= 3 ? '#ff4d7d' : '#ffb347'; ctx.lineWidth = 2.2 * k; ctx.globalAlpha = Math.min(1, p.front * 1.5) * (0.55 + 0.45 * pu); ctx.beginPath(); ctx.arc(p.x, p.y, sz * (1.5 + 0.6 * pu), 0, 7); ctx.stroke(); ctx.globalAlpha = Math.min(1, p.front * 1.5); } }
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
  function setTownOverlay(k) { tover = k; LS.town.setOverlay(k); LS.town.updateOverlay(); buildOverlays(); Tut.note('map:' + k); }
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
      $('setlist').innerHTML = K.settlements.map((w, i) => (() => { const tr = trouble(w); return `<button data-i="${i}" class="${w.lost ? 'lost' : tr ? 'trouble' + (tr.sev >= 3 ? ' bad' : '') : ''}">${w.name}<span>${w.lost ? 'died out' : tr ? tr.short : fmt(w.pop) + ' people'}</span><span>${w.env.open ? 'open air' : 'domes'}</span></button>`; })()).join('');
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
  const BC = window.BuildCheck, Tut = window.Tutorial;
  const TOOLS = [
    { g: 'Roads, power lines, pipes', sub: 'Drag along the ground. Zones need a road within 2 tiles.', items: [
      { id: 'road', k: 'line', line: 'road', name: 'Road', tip: 'Road (R). Drag a straight street. Zones, power lines and pipes follow roads. 3 cr per tile.' },
      { id: 'pow', k: 'line', line: 'pow', name: 'Power line', tip: 'Power line (T). Drag it from a reactor or solar field to the town. 1 cr per tile.' },
      { id: 'pipe', k: 'line', line: 'pipe', name: 'Pipe', tip: 'Pipe (P). Carries water and air from the plants. 1 cr per tile.' }] },
    { g: 'Zones', sub: 'Drag a block beside a road. Builders fill it in.', items: [
      { id: 'z1', k: 'zone', z: 1, name: 'Housing', tip: 'Homes. Built once road, power, water (and a dome on a closed world) reach them.' },
      { id: 'z2', k: 'zone', z: 2, name: 'Farms', tip: 'Glasshouses and growing racks. Food for everyone.' },
      { id: 'z3', k: 'zone', z: 3, name: 'Industry', tip: 'Foundries and plants. Make Industry for the whole planet. Smoke hurts nearby homes.' },
      { id: 'z4', k: 'zone', z: 4, name: 'Research', tip: 'Labs. Knowledge, and eventually survey results. Tall labs want a school nearby.' },
      { id: 'z5', k: 'zone', z: 5, name: 'Commerce', tip: 'Shops and offices: jobs and taxes.' }] },
    { g: 'Power, water, air', sub: 'Click once to place. Join them to lines and pipes.', items: ['reactor', 'solar', 'water', 'oxygen', 'dome'].map((t) => ({ id: t, k: 'struct', t })) },
    { g: 'Services', sub: 'Each covers everyone inside its ring.', items: ['clinic', 'school', 'rescue', 'shelter'].map((t) => ({ id: t, k: 'struct', t })) },
    { g: 'Clear and look', sub: '', items: [{ id: 'dozer', k: 'dozer', name: 'Bulldoze', tip: 'Bulldoze (B). Drag a block to clear it. A little of the cost comes back.' }, { id: 'look', k: 'look', name: 'Inspect', tip: 'Click a tile to read it. Downed buildings can be repaired here.' }] },
  ];
  const TOOL = {}; for (const g of TOOLS) for (const it of g.items) { TOOL[it.id] = it; if (it.t) it.name = Sx.STRUCT[it.t].name; }
  const toolPrice = (it) => (it.k === 'line' ? Sx.COST[it.line === 'pow' ? 'power' : it.line] : it.k === 'zone' ? 1 : it.k === 'struct' ? Sx.structCost(W, it.t) : 0);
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
      const d = document.createElement('div'); d.className = 'toolgroup'; d.innerHTML = `<small>${g.g}</small>${g.sub ? `<em class="gsub">${g.sub}</em>` : ''}<div class="toolrow"></div>`; const row = d.querySelector('.toolrow');
      for (const it of g.items) {
        const b = document.createElement('button'); b.dataset.t = it.id; b.innerHTML = `<canvas width="56" height="48"></canvas>${it.name}<i data-cost></i>`;
        icon(b.querySelector('canvas').getContext('2d'), it.k === 'struct' ? it.t : it.id, 56, 48, '#e6ebf5');
        b.dataset.tip = (it.k === 'struct' ? Sx.STRUCT[it.t].blurb : it.tip); b.onclick = () => setTool(tool === it.id ? null : it.id); row.appendChild(b);
      }
      box.appendChild(d);
    }
  }
  function toolCard() {                         // what the held tool does, needs, costs and makes, in plain words
    const box = $('toolcard'), it = tool && TOOL[tool];
    $('buildinfo').hidden = !!it; box.hidden = !it; if (!it || !W) return;
    const o = BC.info(W, it);
    box.innerHTML = `<h3>${o.name}<i>${o.cost}</i></h3><dl><dt>Does</dt><dd>${o.does}</dd><dt>Needs</dt><dd>${o.needs}</dd><dt>Makes</dt><dd>${o.makes}</dd></dl><div class="key"><i class="g"></i>can be built <i class="a"></i>built, idle until fixed <i class="r"></i>blocked</div>`;
  }
  function refreshTools() {
    document.querySelectorAll('#tools button').forEach((b) => { const it = TOOL[b.dataset.t]; b.classList.toggle('on', tool === it.id); b.classList.toggle('poor', !!W && toolPrice(it) > W.bank.funds); const i = b.querySelector('[data-cost]'); if (i) i.textContent = toolCost(it); });
    $('buildmode').textContent = tool ? TOOL[tool].name : '';
    $('mapbox').classList.toggle('tool', !!tool && tool !== 'look'); toolCard(); stripTool();
  }
  function setTool(t) {
    if (pendingBuild) clearConfirm(); tool = t; foundMode = false; if ((!t || t === 'look') && townReady) { LS.town.ghostClear(); whyClear(); } refreshTools(); toastClear(); drag = null;
    if (t && t !== 'look' && townReady && mode === 'town') {          // show where it works at once, around the middle of the picture, before the pointer has moved
      if (!hoverTile || !hoverTile.inside) { const r = tc.getBoundingClientRect(), p = LS.pick(r.left + r.width / 2, r.top + r.height / 2); if (p && p.inside) { hoverTile = p; ghostHold = true; } }
      fieldKey = ''; previewTool();
    }
  }
  function toast(msg, bad, secs) { if (bad && window.LSfx) LSfx.play('nope'); const t = $('toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; toastT = secs || Math.max(3.2, Math.min(7, msg.length / 18)); }   // longer sentences stay longer (3.2 s was too short to read two lines)
  function toastClear() { $('toast').hidden = true; toastT = 0; }

  /* the drag preview and the commit, for each kind of tool */
  function tilesFor(it, a, b) {
    if (it.k === 'line') return Sx.runTiles(a.x, a.y, b.x, b.y);
    const out = [], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
  }
  function footOrigin(it, t) { const B = Sx.STRUCT[it.t]; return it.t === 'dome' ? { x: t.x, y: t.y } : { x: t.x - Math.floor(B.w / 2), y: t.y - Math.floor(B.h / 2) }; }
  /* the status line under the picture: what the held tool would do on the tile under the pointer, and if not, why not (kind: ok, warn, bad, idle) */
  let status = { kind: 'idle', text: '' };
  function setStatus(kind, text) { status = { kind, text }; const w = $('ms-twhy'); if (w.textContent !== text || w.className !== kind) { w.textContent = text; w.className = kind; } }
  function stripTool() {
    const it = tool && TOOL[tool], row = $('ms-tool'), ms = $('mapstrip');
    row.hidden = !it || it.k === 'look' || mode !== 'town';
    if (!row.hidden) { $('ms-tname').textContent = it.name; const o = BC.info(W, it); $('ms-tinfo').textContent = o.cost; if (status.kind === 'idle' || !status.text) setStatus('idle', it.k === 'line' ? 'Drag on open ground to build. Ends that touch the network show a green ring.' : it.k === 'zone' ? 'Drag a block beside a road. Green is ready, amber waits for something.' : it.k === 'dozer' ? 'Drag over what you want cleared.' : 'Point at open ground: green means it can go there.'); }
    document.documentElement.style.setProperty('--stripH', ms.hidden ? '0px' : ms.offsetHeight + 'px');
  }
  const short = (r) => r.replace(/:.*$/, '');
  const tally = (m) => Object.keys(m).sort((x, y) => m[y] - m[x]).map((k) => `${m[k]} ${short(k)}`).join(', ');
  const FIELD_R = 14;                              // TUNING: tiles around the pointer that are tinted while a tool is held
  let fieldKey = '', buildVer = 0, ghostHold = false;
  let whyDiv = [], whyData = [];
  function whyClear() { whyData = []; for (const d of whyDiv) d.style.display = 'none'; fieldKey = ''; }
  function buildField(it, t) {
    const key = tool + ',' + t.x + ',' + t.y + ',' + W.month + ',' + buildVer;
    if (key === fieldKey) return; fieldKey = key;
    const list = [], why = new Map(); if (it.k === 'dozer') { LS.town.ghostField([]); whyData = []; return; }
    for (let y = Math.max(0, t.y - FIELD_R); y <= Math.min(N - 1, t.y + FIELD_R); y++) for (let x = Math.max(0, t.x - FIELD_R); x <= Math.min(N - 1, t.x + FIELD_R); x++) {
      if (Math.hypot(x - t.x, y - t.y) > FIELD_R) continue;
      const r = it.k === 'line' ? BC.lineTile(W, it.line, x, y) : it.k === 'zone' ? BC.zoneTile(W, it.z, x, y) : BC.groundTile(W, x, y);
      const soft = r.s === 0 && /stands here|is here/.test(r.why);                // something already stands there: a plain red wash, no hatching and no tag (it is plain to see)
      list.push([x, y, soft ? 5 : r.s]); if (r.why && !soft && (r.s === 0 || r.s === 2)) why.set(y * N + x, { s: r.s, why: short(r.why) });
    }
    LS.town.ghostField(list);
    // a short "why" for every cluster of blocked (or idle) tiles of the same reason
    const seen = new Set(), out = [];
    for (const [i, v] of why) {
      if (seen.has(i)) continue; const q = [i], cl = []; seen.add(i);
      while (q.length) { const c = q.pop(); cl.push(c); const cx = c % N, cy = (c / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = cx + dx, yy = cy + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const n = yy * N + xx, w = why.get(n); if (w && !seen.has(n) && w.s === v.s && w.why === v.why) { seen.add(n); q.push(n); } } }
      if (cl.length >= 5) { let sx = 0, sy = 0; for (const c of cl) { sx += c % N; sy += (c / N) | 0; } let best = cl[0], bd = 1e9; const mx = sx / cl.length, my = sy / cl.length; for (const c of cl) { const d = Math.hypot((c % N) - mx, ((c / N) | 0) - my); if (d < bd) { bd = d; best = c; } } out.push({ x: best % N, y: (best / N) | 0, n: cl.length, text: v.why, s: v.s }); }
    }
    out.sort((a, b) => b.n - a.n); whyData = out.slice(0, 5);
  }
  function placeWhys() {                          // the "why" tags ride on the picture: one small label per cluster, moved every frame
    const box = $('whys'); if (!whyData.length || mode !== 'town' || !tool || tool === 'look' || !townReady) { for (const d of whyDiv) d.style.display = 'none'; return; }
    const r = $('town').getBoundingClientRect(), mb = $('mapbox').getBoundingClientRect();
    while (whyDiv.length < whyData.length) { const d = document.createElement('div'); d.className = 'why'; box.appendChild(d); whyDiv.push(d); }
    whyDiv.forEach((d, i) => {
      const q = whyData[i]; if (!q) { d.style.display = 'none'; return; }
      const p = LS.project(q.x + 0.5, q.y + 0.5);
      if (!p.front || p.x < r.left + 6 || p.x > r.right - 6 || p.y < r.top + 6 || p.y > r.bottom - 6) { d.style.display = 'none'; return; }
      if (d.textContent !== q.text) d.textContent = q.text; d.className = 'why' + (q.s === 2 ? ' warn' : ''); d.style.display = 'block'; d.style.transform = `translate(${Math.round(p.x - mb.left)}px, ${Math.round(p.y - mb.top)}px) translate(-50%, -50%)`;
    });
  }
  const joinsAt = (kind, x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (!Sx.inb(xx, yy)) continue; const t = yy * N + xx;
      if (kind === 'road') { if ((!dx || !dy) && W.road[t]) return true; }
      else if (kind === 'pow') { if (W.pow[t] || (W.stc[t] && W.st[W.stc[t] - 1].type !== 'dome')) return true; }
      else if (W.pipe[t]) return true;
    }
    return false;
  };
  function previewTool() {
    if (!W || !LS.town) return;
    const T = LS.town, it = tool && TOOL[tool];
    if (!it || it.k === 'look') { T.ghostClear(); whyClear(); return; }
    const t = hoverTile; if (!t || !t.inside) { T.ghostClear(); whyClear(); setStatus('idle', 'Move the pointer over the town.'); return; }
    if (it.k === 'struct' && placedKey === t.x + ',' + t.y) { T.ghostClear(); Shell.hideTip(); return; }
    buildField(it, t);
    const fundsNow = W.bank.funds; let lines;
    if (it.k === 'struct') {
      const o = footOrigin(it, t), res = BC.structCheck(W, it.t, o.x, o.y), B = Sx.STRUCT[it.t], rc = BC.reach(it.t), st = !res.ok ? 0 : res.warns.length ? 2 : 1;
      const tiles = res.tiles.map((q) => [q[0], q[1], res.ok ? st : q[2] === 1 ? 0 : q[2]]);
      if (it.t === 'dome') { const list = [], r = B.r; for (let yy = Math.max(0, o.y - r); yy <= Math.min(N - 1, o.y + r); yy++) for (let xx = Math.max(0, o.x - r); xx <= Math.min(N - 1, o.x + r); xx++) if (Math.hypot(xx + 0.5 - o.x, yy + 0.5 - o.y) <= r) list.push([xx, yy, st]); T.ghostTiles(list); }
      else T.ghostTiles(tiles);
      T.ghostStruct(it.t === 'dome' ? null : it.t, o.x, o.y, st);
      T.ghostRange(o.x + (it.t === 'dome' ? 0 : B.w / 2), o.y + (it.t === 'dome' ? 0 : B.h / 2), rc ? rc.r : 0, st);
      T.ghostMarks([]);
            if (!res.ok) setStatus('bad', 'Cannot build here: ' + res.why + '.');
      else if (res.warns.length) setStatus('warn', 'Can be placed, but ' + res.warns.join('; ') + '.');
      else setStatus('ok', 'Ready to build here' + (rc && rc.label ? ': ' + rc.label : '') + '.');
      Shell.showTip(`${B.name}, ${res.cost} cr` + (!res.ok ? '\n' + res.why : res.warns.length ? '\n' + res.warns[0] : ''), lastMouse.x, lastMouse.y);
      return;
    }
    T.ghostStruct(null); T.ghostRange(0, 0, 0);
    const a = drag ? drag.a : t, tiles = tilesFor(it, a, t), list = [];
    if (it.k === 'line') {
      const per = Sx.COST[it.line === 'pow' ? 'power' : it.line], blocked = {}; let n = 0, spent = 0;
      for (const [x, y] of tiles) {
        const r = BC.lineTile(W, it.line, x, y); let s = r.s, why = r.why;
        if (s === 1) { if (spent + per > fundsNow) { s = 0; why = 'not enough funds'; } else { spent += per; n++; } }
        if (s === 0) blocked[why] = (blocked[why] || 0) + 1; list.push([x, y, s]);
      }
      T.ghostTiles(list);
      const ends = []; if (tiles.length) { const e0 = tiles[0], e1 = tiles[tiles.length - 1]; ends.push([e0[0], e0[1], joinsAt(it.line, e0[0], e0[1]) ? 1 : 2, 1]); if (tiles.length > 1) ends.push([e1[0], e1[1], joinsAt(it.line, e1[0], e1[1]) ? 1 : 2, 1]); }
      T.ghostMarks(ends);
      const nb = list.filter((q) => q[2] === 0).length, nm = it.name.toLowerCase(), j0 = ends[0] && ends[0][2] === 1, j1 = ends.length > 1 && ends[1][2] === 1;
      if (!drag) { const r = BC.lineTile(W, it.line, t.x, t.y); lines = r.s === 0 ? ['bad', `Blocked here: ${r.why}.`] : r.s === 3 ? ['idle', `A ${nm} is already here. Drag from it to extend.`] : ['ok', `Drag to lay a ${nm}, ${per} cr per tile. ${j0 ? 'This tile touches the network (green ring): it will join.' : 'This tile touches no ' + nm + ' yet (amber ring).'}`]; }
      else if (!n) lines = ['bad', `Nothing can be built along this run: ${tally(blocked) || 'no free tiles'}.`];
      else lines = [nb ? 'warn' : 'ok', `${n} ${nm} ${n === 1 ? 'tile' : 'tiles'}, ${spent} cr. ` + (j0 ? 'Starts joined to the network. ' : 'The start touches nothing yet (amber ring). ') + (j1 ? 'Ends joined.' : '') + (nb ? ` ${nb} blocked: ${tally(blocked)}.` : '')];
      setStatus(lines[0], lines[1]);
      if (n) Shell.showTip(`${n} ${n === 1 ? 'tile' : 'tiles'}, ${spent} cr` + (nb ? `\n${nb} blocked: ${tally(blocked)}` : ''), lastMouse.x, lastMouse.y); else if (lines[0] === 'bad') Shell.showTip(lines[1], lastMouse.x, lastMouse.y); else Shell.hideTip();
    } else if (it.k === 'zone') {
      let g = 0, am = 0, same = 0; const red = {}, amb = {};
      for (const [x, y] of tiles) { const r = BC.zoneTile(W, it.z, x, y); list.push([x, y, r.s]); if (r.s === 1) g++; else if (r.s === 2) { am++; amb[r.why] = (amb[r.why] || 0) + 1; } else if (r.s === 3) same++; else red[r.why] = (red[r.why] || 0) + 1; }
      T.ghostTiles(list); T.ghostMarks([]);
      const n = g + am, nr = tiles.length - n - same, nm = it.name.toLowerCase();
      if (!drag) { const r = BC.zoneTile(W, it.z, t.x, t.y); lines = [r.s === 0 ? 'bad' : r.s === 2 ? 'warn' : r.s === 3 ? 'idle' : 'ok', r.s === 0 ? `Cannot zone here: ${r.why}.` : r.s === 3 ? `Already ${nm}.` : r.s === 2 ? `Can be zoned, but nothing is built until it ${r.why.replace(/^needs/, 'has').replace(/^outside the dome: has air/, 'is under a dome (air)')}.`.replace('it has', 'it has') : `Ready: drag a block of ${nm}. Builders come once road, power and water are here.`]; if (r.s === 2) lines[1] = `Idle if zoned here: ${r.why}.`; }
      else if (!n) lines = ['bad', nr ? `Nothing can be zoned here: ${tally(red)}.` : 'Already zoned.'];
      else { const cost = n; const why = []; if (am) why.push(`${am} idle (${short(Object.keys(amb).sort((x, y) => amb[y] - amb[x])[0])})`); if (nr) why.push(`${nr} blocked (${tally(red)})`); lines = [cost > fundsNow ? 'bad' : (am || nr) ? 'warn' : 'ok', cost > fundsNow ? `Not enough funds: ${cost} tiles cost ${cost} cr, you have ${Math.floor(fundsNow)} cr.` : `${n} tiles of ${nm}, ${cost} cr: ${g} ready${why.length ? ', ' + why.join(', ') : ''}.`]; }
      setStatus(lines[0], lines[1]);
      if (n) Shell.showTip(`${n} ${n === 1 ? 'tile' : 'tiles'} of ${nm}, ${n} cr` + (am ? `\n${am} amber: ${short(Object.keys(amb)[0])}` : '') + (nr ? `\n${nr} red: ${tally(red)}` : ''), lastMouse.x, lastMouse.y); else if (lines[0] === 'bad') Shell.showTip(lines[1], lastMouse.x, lastMouse.y); else Shell.hideTip();
    } else if (it.k === 'dozer') {
      let n = 0; T.ghostMarks([]);
      for (const [x, y] of tiles) { const t2 = y * N + x, has = W.road[t2] || W.pow[t2] || W.pipe[t2] || W.zone[t2] || W.zb[t2] || W.stc[t2]; list.push([x, y, has ? 2 : 3]); if (has) n++; }
      T.ghostTiles(list);
      setStatus(n ? 'warn' : 'idle', n ? `Clear ${n} ${n === 1 ? 'tile' : 'tiles'}. A little of the cost comes back.` : 'Nothing here to clear. Drag over roads, lines, zones or buildings.');
      if (n) Shell.showTip(`Clear ${n} ${n === 1 ? 'tile' : 'tiles'}`, lastMouse.x, lastMouse.y); else Shell.hideTip();
    }
  }
  /* what went wrong, in a sentence, when a drag builds nothing */
  function whyNot(it, tiles) {
    const bl = {}; let funds = false;
    for (const [x, y] of tiles) { const r = it.k === 'line' ? BC.lineTile(W, it.line, x, y) : BC.zoneTile(W, it.z, x, y); if (r.s === 0) bl[r.why] = (bl[r.why] || 0) + 1; }
    const per = it.k === 'line' ? Sx.COST[it.line === 'pow' ? 'power' : it.line] : 1; if (W.bank.funds < per) funds = true;
    return funds ? `Not enough funds: ${per} cr per tile, you have ${Math.floor(W.bank.funds)} cr.` : Object.keys(bl).length ? `Nothing built: ${tally(bl)}.` : 'Nothing to build there.';
  }
  function commitTool() {
    const it = TOOL[tool]; if (!it || !drag || !hoverTile) return;
    const a = drag.a, b = hoverTile.inside ? hoverTile : drag.last || a, tiles = tilesFor(it, a, b);
    if (it.k === 'line') {
      const q = Sx.lineQuote(W, it.line, tiles), r = Sx.lineBuild(W, it.line, tiles);
      if (r.n) toast(`Built ${r.n} ${it.name.toLowerCase()} ${r.n === 1 ? 'tile' : 'tiles'}.` + (r.n < q.n ? ` Stopped: not enough funds (${Math.floor(W.bank.funds)} cr left).` : ''), r.n < q.n); else toast(whyNot(it, tiles), true);
    } else if (it.k === 'zone') {
      const r = Sx.zoneRect(W, it.z, a.x, a.y, b.x, b.y);
      if (r.n) toast(`Zoned ${r.n} tiles for ${it.name.toLowerCase()}.${roadHint(a, b)}`); else toast(whyNot(it, tiles), true);
    } else if (it.k === 'dozer') {
      const n = Sx.bulldozeRect(W, a.x, a.y, b.x, b.y); toast(n ? `Cleared ${n} tiles.` : 'Nothing to clear there.', !n);
    }
    afterAction();
  }
  function roadHint(a, b) { const x0 = Math.min(a.x, b.x) - 1, x1 = Math.max(a.x, b.x) + 1, y0 = Math.min(a.y, b.y) - 1, y1 = Math.max(a.y, b.y) + 1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Sx.inb(x, y) && W.road[y * N + x]) return ''; return ' No road touches it yet: builders only come to land with a road within 2 tiles.'; }
  function placeAt(t) {
    const it = TOOL[tool]; const o = footOrigin(it, t), chk = BC.structCheck(W, it.t, o.x, o.y);
    if (!chk.ok) { toast(`Cannot build the ${Sx.STRUCT[it.t].name.toLowerCase()} here: ${chk.why}.`, true); return; }
    const r = Sx.place(W, it.t, o.x, o.y);
    if (r.ok) { toast(`${Sx.STRUCT[it.t].name} built.` + (chk.warns.length ? ' But ' + chk.warns.join('; ') + '.' : ' It is connected.')); placedKey = t.x + ',' + t.y; Shell.hideTip(); afterAction(); followBuild(o, Sx.STRUCT[it.t]); } else toast(r.why, true);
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
  function afterAction() { if (window.LSfx) LSfx.play('build'); if (W && W.dirty) Sx.recompute(W); LS.town.dirty(); dirty = uiDirty = true; buildVer++; fieldKey = ''; previewTool(); save(); if (Tut) Tut.check(); }          // the rules re-read the town now, so lines, pipes and domes show their effect while the game is paused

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
    } else if (e.button === 0 && it && it.k !== 'look') toast('That ground is outside the settlement patch. Build inside the marked area.', true);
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
  tc.addEventListener('pointerleave', (e) => { if (isTouch(e)) return; if (!dragging && !drag) { hoverTile = null; LS.town.ghostClear(); whyClear(); Shell.hideTip(); } });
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
    if (W.waterN.dem > 0 && W.waterN.ratio < 0.95 && W.st.some((q) => !q.gone && q.type === 'water')) A('Water short', 'bad', null);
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
    updateNext();                                                  // one priority: NOW and the Next line say the same thing (see updateNext)
    const pri = Tut.active ? { text: 'The lesson card on the map says what to do. The town\'s own advice comes back when the lesson ends.', sev: 0 } : priority;
    $('now').textContent = Tut.active ? pri.text : pri && pri.sev > 0 ? pri.text : C.now(S);
    $('nowplate').className = 'plate now' + (pri && pri.sev >= 3 ? ' alarm' : '');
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
    if (mode !== 'town') $('mapstrip').hidden = true;                      // the Next line is about one town: it stayed on the planet view with the last town's advice
    if (mode === 'planet') { $('now').textContent = K ? C.now(S) : ''; $('nowplate').className = 'plate now' + (K && (K.lost || K.foodRatio < 0.95 || K.powerRatio < 0.9) ? ' alarm' : '') + (S.won ? ' done' : ''); updatePlanetUI(); drawCharts(); }
    else if (W) { refreshTools(); updateTownUI(); updateHint(); }
  }


  /* ---------- the guide: ONE tutorial (tutorial.js); this is its screen: the card, the lit buttons, the marker on the map ---------- */
  const SMALL = () => window.innerHeight <= 460 || (window.Mobile && Mobile.phone);
  let litKey = '', markKey = '', tutMark = null, lastLit = [];
  const coachHost = {
    get touch() { return !!(window.Mobile && Mobile.touch); },
    tut(create) { if (!S) return null; if (create && !S.tut) S.tut = {}; return S.tut || null; },
    W: () => W, S: () => S, mode: () => mode, speed: () => speedIx, tover: () => tover, screen: () => !$('game').hidden,
    cam: () => (townReady ? LS.cam.get() : { gdist: 58, gyaw: 0, dist: 58, yaw: 0 }),
    setTool: (t) => setTool(t), sandbox: () => !!W && W.bank.funds >= 20000, setSpeed: (i) => setSpeed(i), setOverlay: (k) => setTownOverlay(k), setMode: (m) => (m === 'town' ? enterTown(W) : setMode(m)),
    look: (x, y) => {
      if (!(townReady && mode === 'town')) return;
      LS.cam.look(x + 0.5, y + 0.5); if (LS.cam.get().gdist > 52) LS.cam.set({ gdist: 46 });
      /* the lesson card sits over the left of the picture: put the spot in the free part, to the right of it (the card used to hide the squares it asked for) */
      const cc = $('coach'), mb = $('town').getBoundingClientRect();
      if (cc && !cc.hidden && !cc.classList.contains('inside') && mb.width > 0) { const cw = cc.getBoundingClientRect(); const shift = Math.min(cw.right - mb.left, mb.width * 0.6) / 2; const cm = LS.cam.get(); LS.cam.pan(shift * cm.gdist / Math.max(1, cm.dist), 0); }
    },
    toast: (m) => toast(m), save: () => save(), coach: () => $('coach'), sound: (k) => { if (window.LSfx) LSfx.play(k === 'good' ? 'good' : 'click'); },
    layout: () => placeCoach(),
    lights(list) {                                                // the buttons the step talks about glow; the first is scrolled into view once per step
      const want = new Set(); for (const q of list) document.querySelectorAll(q).forEach((e) => want.add(e));
      document.querySelectorAll('.guided').forEach((e) => { if (!want.has(e)) e.classList.remove('guided'); });
      want.forEach((e) => e.classList.add('guided')); lastLit = [...want];
      const key = Tut.step + mode + (SMALL() ? 's' : ''); if (want.size && litKey !== key) { litKey = key; const first = [...want][0]; if (first.closest('#side')) first.scrollIntoView({ block: 'nearest' }); }
    },
    draw(m, step) {
      const key = m ? JSON.stringify([m.tiles && m.tiles.length, m.tiles && m.tiles[0], m.tiles && m.tiles[m.tiles.length - 1], m.rings, m.range, m.at && m.at.label]) : '';
      if (key === markKey) return; markKey = key;
      if (!townReady) return;
      LS.town.hintTiles(m && m.tiles ? m.tiles : []); LS.town.hintMarks(m && m.rings ? m.rings : []); LS.town.hintRange(m && m.range ? m.range : null);
      tutMark = m && m.at ? m.at : null; const el = $('tutmark'); if (tutMark) el.querySelector('span').textContent = tutMark.label; el.hidden = !tutMark;
    },
  };
  function placeCoach() {
    const el = $('coach'); if (el.hidden) { document.documentElement.style.setProperty('--coachH', '0px'); return; }
    const inside = innerWidth < 900 || SMALL(), tgt0 = inside ? $('side') : $('mapbox');          // on a narrow or low page the card is a row at the top of the side panel, never over the map
    if (el.parentNode !== tgt0) { if (inside) tgt0.insertBefore(el, tgt0.firstChild); else tgt0.insertBefore(el, $('confirm')); }
    el.classList.toggle('inside', inside);
    document.documentElement.style.setProperty('--coachH', inside ? el.offsetHeight + 'px' : '0px');
  }
  function placeTutMark() {                                       // the marker: a pulsing tag on the ground, or pinned to the edge of the picture with an arrow when the ground is out of view
    const el = $('tutmark'); if (!tutMark || mode !== 'town' || !townReady) { if (!el.hidden && !tutMark) el.hidden = true; return; }
    const r = $('town').getBoundingClientRect(), mb = $('mapbox').getBoundingClientRect(), p = LS.project(tutMark.x + 0.5, tutMark.y + 0.5);
    let x = p.x, y = p.y, off = !p.front;
    const pad = 22; if (off || x < r.left + pad || x > r.right - pad || y < r.top + pad || y > r.bottom - pad) { off = true; const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; let dx = p.front ? x - cx : cx - x, dy = p.front ? y - cy : cy - y; const k = Math.min((r.width / 2 - pad) / Math.max(1, Math.abs(dx)), (r.height / 2 - pad) / Math.max(1, Math.abs(dy))); x = cx + dx * k; y = cy + dy * k; el.dataset.ang = Math.atan2(y - cy, x - cx); }
    el.classList.toggle('off', off); el.style.transform = `translate(${Math.round(x - mb.left)}px, ${Math.round(y - mb.top)}px)`;
    el.querySelector('i').style.transform = off ? `rotate(${el.dataset.ang}rad)` : '';
  }
  Tut.init(coachHost);
  function updateGuide() {                                        // the lesson's per-update tick: check progress, keep the card where it belongs, label the Tutorial button
    const el = $('coach'); if (!S || !S.colony || !S.colony.settlements.length) { el.hidden = true; return; }
    Tut.render(); Tut.check(); placeCoach();
    const b = $('b-guide'), on = Tut.active; if (b.dataset.on !== String(on)) { b.dataset.on = String(on); b.textContent = on ? 'Skip tutorial' : 'Tutorial'; b.dataset.tip = on ? 'Stop the guided tutorial' : 'Play the guided tutorial from the start'; }
    $('mapstrip').classList.toggle('tutoring', on);
  }
  function startTutorial() { if (!S || !W) return; const go = () => { if (mode !== 'town') setMode('town'); Tut.start(); updateUI(); }; if (townReady) go(); else enterTown(W, go); }
  $('b-guide').onclick = () => { if (!S) return; if (Tut.active) { Tut.skipAll(); updateUI(); } else startTutorial(); };
  /* "Next": what to do now, from the real state of the town, with a button that takes the view there and picks the tool */
  let nextNow = null, priority = null;
  function updateNext() {
    const ms = $('mapstrip'); ms.hidden = mode !== 'town' || !W; if (ms.hidden) return;
    nextNow = BC.next(W, { spot: spotFor() });
    // ONE priority for NOW and Next: the more serious of the build check and the advisors; on a tie the build check wins (it has a tool and a place)
    const adv = advList.find((q) => q.sev > 0);
    if (adv && adv.sev > nextNow.sev) nextNow = { text: adv.text, at: adv.at || null, tool: null, sev: adv.sev, key: adv.key };
    priority = nextNow;
    $('ms-text').textContent = nextNow.text; $('ms-next').className = 'ms-row ms-next s' + nextNow.sev; $('ms-go').hidden = !(nextNow.at || nextNow.tool);
    document.documentElement.style.setProperty('--stripH', ms.offsetHeight + 'px');
  }
  $('ms-go').onclick = () => {
    const n = nextNow; if (!n) return;
    if (n.at) focusTile(n.at);
    if (n.tool && n.tool !== 'look') { setTool(n.tool); const b = document.querySelector(`#tools [data-t=${n.tool}]`); if (b) { b.classList.add('guided'); b.scrollIntoView({ block: 'nearest' }); setTimeout(() => { if (!lastLit.includes(b)) b.classList.remove('guided'); }, 5000); } }
  };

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
      if (pending === c) { const r = C.found(S, c); if (r.ok) { setSpeed(0); if (window.LSfx) LSfx.play('found'); toast('Landing craft down at ' + r.W.name + '. Time is paused: open it and zone farms before you press play.'); pending = -1; setFound(false); dirty = uiDirty = gdirty = true; save(); } else Shell.showTip(r.why, lastMouse.x, lastMouse.y); }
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
  function enterTown(w, then) {
    if (w) W = w; if (!W) W = S.colony.settlements[0];
    if (!townReady) veilOn();
    ensureTown().then(() => { setMode('town'); if (then) then(); });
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
  function setSpeed(i) { speedIx = i; if (i >= 2) Tut.note('fast'); document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.sp === i)); }
  document.querySelectorAll('#speeds button').forEach((b) => { b.onclick = () => setSpeed(+b.dataset.sp); });
  $('b-step').onclick = () => { advance(true); dirty = uiDirty = true; };
  $('sh-btn').onclick = () => { S.buildingShield = !S.buildingShield; updateUI(); };
  $('survey').onclick = () => { M.buySurvey(S); updateUI(); save(); };
  $('b-menu').onclick = () => { setSpeed(0); save(); showTitle(); };
  const soundLabel = () => { const b = $('b-sound'); if (b && window.LSfx) { const on = LSfx.on; b.textContent = on ? 'Sound' : 'Muted'; b.classList.toggle('on', !on); } };
  if ($('b-sound')) { $('b-sound').onclick = () => { if (window.LSfx) LSfx.toggle(); soundLabel(); }; soundLabel(); addEventListener('proxima-sound', soundLabel); }
  $('b-save').onclick = () => { save(); toast('Saved.'); Tut.note('save'); };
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
    if (monthIx >= 12) { monthIx = 0; C.end(S); if (S.year - lastSave >= 10) { save(); yearReview(); } if (S.colony.lost || (S.won && !S._wonSaved)) { const first = S.colony.lost ? !S._lostShown : true; if (S.won) S._wonSaved = true; save(); if (S.colony.lost) setSpeed(0); if (first) { if (S.won) setSpeed(0); S.colony.lost ? (S._lostShown = true) : 0; endScreen(S.colony.lost ? 'lose' : 'win'); } } gdirty = true; }
    drainEvents(); autoSlow(); watchFar();
  }
  /* a plain summary every ten years, so a long run at fast speed still tells the player how it is going (TUNING: every 10 years, with the autosave) */
  /* the end of a game, said once in a sheet and not only in a banner (playtest: the win was one line in the side panel and the loss a red strip) */
  function endScreen(kind) {
    const K = S.colony, w = K.settlements, alive = w.filter((x) => !x.lost), pop = Math.round(K.pop), land = Math.round((K.colonised || 0) * 100);
    const rows = [['Year', S.year], ['People', pop.toLocaleString('en-US')], ['Peak population', Math.round(K.popPeak).toLocaleString('en-US')], ['Settlements standing', alive.length + ' of ' + w.length], ['Land settled', land + '%'], ['Morale', Math.round(K.morale)], ['Lives lost over the years', Math.round(K.deaths).toLocaleString('en-US')], ['Great works', Object.values(S.works || {}).reduce((a, n) => a + n, 0) + ' of 12 stages']];
    const table = '<table class="endtab">' + rows.map((r) => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td></tr>`).join('') + '</table>';
    const win = kind === 'win';
    Shell.sheet(win ? 'Landfall complete' : 'The colony is lost',
      (win ? `<p>Year ${S.year}. ${alive.length} settlements hold ${pop.toLocaleString('en-US')} people, fed and powered, across ${land}% of the land, and they have held it for ${GOAL_YEARS} years. The world that always faces its star is a home.</p>`
        : `<p>${K.lostWhy || 'The settlers are gone.'} The last autosave is the lost town, so a new landing starts from the title.</p>`) + table +
      '<p class="endrow"><button class="primary" id="end-keep">' + (win ? 'Keep playing' : 'Look around') + '</button> <button id="end-menu">Back to the title</button></p>');
    $('end-keep').onclick = () => Shell.closeSheet(); $('end-menu').onclick = () => { Shell.closeSheet(); setSpeed(0); save(); showTitle(); };
    if (window.LSfx) LSfx.play(win ? 'found' : 'alarm');
  }
  const GOAL_YEARS = 20;                           // the goal's holding time (colony.js GOAL.years), said in the end sheet
  let lastRev = null;
  function yearReview() {
    const K = S.colony, pop = Math.round(K.pop), w = K.settlements;
    if (lastRev && lastRev.s === S) {
      const d = pop - lastRev.pop, worst = w.reduce((m, x) => (x.foodRatio < m.foodRatio ? x : m), w[0]);
      const bad = w.filter((x) => x.foodRatio < 0.9 || x.power.ratio < 0.9 || x.happy < 0.4);
      const msg = `Year ${S.year}, saved. ${pop.toLocaleString('en-US')} people (${d >= 0 ? '+' : ''}${d.toLocaleString('en-US')} in ten years), ${w.length} ${w.length === 1 ? 'settlement' : 'settlements'}, ${Math.round(K.bank.funds).toLocaleString('en-US')} cr.` + (bad.length ? ` Trouble in ${bad.slice(0, 2).map((x) => x.name).join(' and ')}: see the NOW card.` : ' All towns are fed and powered.');
      toast(msg, bad.length > 0, 7); S.log.push({ year: S.year, msg, kind: bad.length ? 'warn' : 'info' });
    }
    lastRev = { s: S, pop };
  }
  /* fast time must never outrun a decision: a flare, a dome breach or a starving town stops or slows it, once per cause, and says why */
  const slowed = {};
  const MANY_TOWNS = 6;
  let slowBack = null;                           // set when the clock was slowed (not paused) for an alert: { to, at } so a flare no longer leaves the whole game at 1x for good (playtest: it did, for 20 minutes)
  function autoSlow() {
    if (slowBack && S && S.colony) {
      if (speedIx !== 1) slowBack = null;                                  // the player took the clock: leave it
      else if (S.year * 12 + monthIx >= slowBack.at && !S.colony.settlements.some((w) => w.alert)) { const to = slowBack.to; slowBack = null; setSpeed(to); toast('The alert is over. Back to ' + (to >= 3 ? 'fastest' : 'fast') + ' speed.'); }
    }
    if (speedIx < 2 || !S || !S.colony) return;
    const stop = (key, text, pause, note) => { if (slowed[key]) return; slowed[key] = 1; if (note) { toast(text + ' Open it from the Planet list.', true); return; } if (!pause) slowBack = { to: speedIx, at: S.year * 12 + monthIx + 2 }; setSpeed(pause ? 0 : 1); if (window.LSfx) LSfx.play('alarm'); toast(text + (pause ? ' Time is paused.' : ' Speed lowered to 1x until it has passed.'), true); };
    if (S.survey >= 1 && S.flareNow === 0 && S.nextFlare - S.year <= 2) stop('f' + Math.round(S.nextFlare), 'Flare warning: a superflare is expected within two years. Place radiation shelters.', true);
    for (const w of S.colony.settlements) {
      if (w.lost) continue;                                  // a town that has died raises no alarms
      /* a flare slows the clock only where the player can still do something (shelters hold less than nine tenths of the people who would be exposed), and once per town per eight years.
         It used to slow every alert in every town: with ten towns that was nearly every year, and the fast speeds ran at 1x for good. TUNING: 0.9, 8 years. */
      if (w.alert && w.alert.type === 'flare' && w.shelterCap < 0.9 * w.pop * (w.env.open ? 1 : 0.18)) stop('a' + w.name + Math.floor(S.year / 8), 'Radiation alert at ' + w.name + ': a flare arrives next month and its shelters would hold only ' + Math.round(100 * w.shelterCap / Math.max(1, w.pop * (w.env.open ? 1 : 0.18))) + '% of the people outside. Build radiation shelters now.', false);
      for (const d of w.domes) if (d.breach) stop('b' + w.name + ':' + Math.round(d.x) + ',' + Math.round(d.y) + ':' + Math.floor(w.month / 12), 'Dome breach at ' + w.name + '.', true, S.colony.settlements.length >= MANY_TOWNS);   /* TUNING MANY_TOWNS: from six towns a breach is a message, not a stop: somewhere is always breached, and the clock paused so often that the fast speeds were unusable */   // one pause per dome per year (the key used to carry the month, so a breach that lasted five months paused the clock five times)
      if (w.pop > 300 && w.ration === 0 && w.fed < 0.5 && w.foodRatio < 0.5) stop('h' + w.name + Math.floor(w.month / 24), w.name + ' is starving.', true);
    }
  }
  /* a town in trouble, seen from anywhere: short reason for the list, long one for the toast. TUNING: 4 months of ration, power under 50%, food under 50% */
  function trouble(w) {
    if (!w || w.lost) return null;
    const mo = w.ration > 0 ? w.ration / Math.max(1, (1 - Math.min(1, w.foodRatio)) * w.pop) : 0;   // months the ration lasts at today's shortfall
    if (w.pop > 20 && w.ration === 0 && w.foodRatio < 0.5) return { sev: 3, key: 'starve', short: 'starving', long: w.name + ' is starving: its farms make ' + Math.round(w.foodRatio * 100) + '% of the food.' };
    if (w.foodRatio < 0.95 && w.ration > 0 && mo <= 4) return { sev: 3, key: 'ration', short: 'food in ~' + Math.max(1, Math.round(mo)) + ' mo', long: w.name + ' will run out of food in about ' + Math.max(1, Math.round(mo)) + ' months. Zone farms there.' };
    if (w.domes.some((d) => d.breach)) return { sev: 3, key: 'breach', short: 'dome breach', long: 'A dome at ' + w.name + ' is breached.' };
    if (w.power && w.power.dem > 0 && w.power.ratio < 0.5) return { sev: 2, key: 'power', short: 'no power', long: w.name + ' has ' + Math.round(w.power.ratio * 100) + '% of the power it needs.' };
    return null;
  }
  const told = {};                                // once per town and cause, again after 5 years: a far town used to die with nobody told (playtest: 4 of 10)
  function watchFar() {
    if (!S || !S.colony) return;
    for (const w of S.colony.settlements) {
      if (w.lost) { if (!told['x' + w.name]) { told['x' + w.name] = 1; toast(w.name + ' has died out. The settlers are gone.', true, 8); S.log.push({ year: S.year, msg: w.name + ' has died out.', kind: 'bad' }); } continue; }
      const tr = trouble(w); if (!tr || (w === W && mode === 'town')) continue;
      const k = w.name + tr.key + Math.floor(S.year / 5); if (told[k]) continue; told[k] = 1;
      toast(tr.long + ' Open it from the Planet list.', true, 7); S.log.push({ year: S.year, msg: tr.long, kind: 'bad' });
      // no speed change: with many towns in trouble that would pull the clock down for good (the same pacing bug as the flare alerts)
    }
  }
  let evToast = 0;
  function drainEvents() {
    if (!W) return;
    for (const w of S.colony.settlements) { const ev = w.events.splice(0); if (w === W && mode === 'town') for (const e of ev) if (e.msg && (e.kind === 'bad' || e.kind === 'warn' || e.kind === 'good') && evToast <= 0) { toast(e.msg, e.kind === 'bad'); if (window.LSfx && e.kind !== 'bad') LSfx.play(e.kind); evToast = 1.5; } }
    if (W && W.dirty === false) { /* the picture notices through its own signature */ }
  }
  function startGame(preset, seed, fromSave, opts) {
    S = fromSave || (() => { const s = M.create(preset, seed); C.init(s, opts); return s; })();
    window.Proxima = { get S() { return S; }, get W() { return W; }, get G() { return G; }, M, C, Sx, LS, step: (n) => { for (let i = 0; i < (n || 1); i++) advance(true); dirty = uiDirty = true; } };
    tool = null; hover = -1; kbd = false; acc = 0; lastSave = S.year; foundMode = false; pending = -1; inspected = null;
    const ui = S._ui || {}; monthIx = ui.monthIx || 0; hour = ui.hour == null ? 8 : ui.hour; lightLock = ui.lock || 'auto'; camFollow = ui.follow !== false; syncLockBtn();
    W = S.colony.settlements[ui.cur >= 0 && S.colony.settlements[ui.cur] ? ui.cur : 0];
    $('title').hidden = true; $('game').hidden = false; if (window.LSfx) LSfx.theme('landfall');
    buildPrograms(); buildModes(); setSpeed(0);
    if (S.baseCell != null) cur = { b: (S.baseCell / NS) | 0, s: S.baseCell % NS };
    mode = 'planet'; townReady && LS.W && (LS.W = null);
    setMode('planet'); if (G && S.baseCell != null) G.lookAtCell(S.baseCell, true);
    renderBudget.force = true; updateUI(); dirty = true; gdirty = true; save();
    // the first thing a new player does is look at the town: go there
    if (!fromSave) enterTown(W, () => { if (store.get(TUT_PREF) !== 'off') Tut.start(); else { S.tut = { on: false, skipped: true }; } updateUI(); });
    else if (S.tut && S.tut.on) Tut.reset();
    if (fromSave && ui.mode === 'town') enterTown(W);              // Continue opens the view the player left (it always opened the planet)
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
    { const bl = document.getElementById('bootland'); if (bl) bl.remove(); }
    if (window.LSfx) LSfx.theme('title');
    $('game').hidden = true; $('title').hidden = false; if (LS.stage) LS.stage.stop(); if (G) G.stop();
    $('m-continue').hidden = !store.get(SAVE_KEY); $('m-tut').hidden = !store.get(SAVE_KEY); $('tut-on').checked = store.get(TUT_PREF) !== 'off';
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
  $('m-go').onclick = () => { const P = PACKAGES[chosen]; store.set(TUT_PREF, $('tut-on').checked ? 'on' : 'off'); store.del(SAVE_KEY); startGame(P.preset, Math.max(1, parseInt($('seed').value, 10) || 1), null, opts(P.kind, P.sandbox ? { funds: 250000, ip: 60000 } : {})); };
  $('m-continue').onclick = () => { const s = loadSave(); if (s) startGame(null, null, s); else { store.del(SAVE_KEY); showTitle(); } };
  $('m-chain').onclick = () => { if (!manifest) return; store.del(SAVE_KEY); const h = (JSON.stringify(manifest).length * 7919) % 99991 + 1; const o = C.fromManifest(manifest); o.kind = manifest.kind || 'standard'; startGame('random', h, null, o); };
  $('m-tut').onclick = () => { const s = loadSave(); if (!s) { showTitle(); return; } startGame(null, null, s); enterTown(W, () => { Tut.start(); updateUI(); }); };
  $('m-how').onclick = () => howto();
  $('m-credits').onclick = () => Shell.credits(window.VERSION, 'PROXIMA III: LANDFALL');
  function howto() {
    Shell.sheet('How to play', `
<p>You have landed on a world that always shows one face to its star. Your settlers live in sealed domes on the narrow ring where day meets night. You run two things at once: <b>towns</b>, and the <b>planet</b> that decides where towns can be.</p>
<p><b>New here?</b> The <b>guided tutorial</b> starts with a new town: one short step at a time, the buttons it means glow, a gold marker shows where on the map, and it moves on only when you have really done the step. <b>Skip all</b> is on the card; <b>Tutorial</b> under the picture, or <b>Replay tutorial</b> on the title screen, plays it again.</p>
<h3>Building in the town (Settlement view)</h3>
<p>Pick a tool and point at the ground. The tiles around the pointer tell you at once:</p>
<ul>
<li><b style="color:#3fe08f">Green</b>: it can be built here. <b style="color:#ff8a3c">Amber</b>: it can be built but will sit idle until something is fixed (a zone with no road, power, pipe or dome). <b style="color:#ff4d7d">Red, hatched</b>: blocked (water, too steep, something already there, not enough funds). A small tag and the line under the picture say <i>why</i>.</li>
<li><b>Roads first.</b> Zones need a road within 2 tiles. A green ring at the end of a line means it joins the network; amber means it touches nothing yet.</li>
<li><b>Power.</b> Place a <i>reactor</i> or <i>solar field</i> within 2 tiles of a <i>power line</i>. A zone has power when a line is right beside it.</li>
<li><b>Water and air.</b> A <i>water plant</i> and an <i>oxygen plant</i> must sit within 2 tiles of a <i>pipe</i>. A zone gets water from a pipe within 2 tiles. Where the air is not breathable, homes, labs and shops must stand under a live <i>pressure dome</i> (power, pipes and an oxygen plant on the same pipes).</li>
<li><b>Zones.</b> Drag a block of <i>Housing, Farms, Industry, Research</i> or <i>Commerce</i> beside a road. Builders fill it once road, power and water arrive. Land value and services make taller buildings.</li>
<li><b>Services.</b> Clinics, schools and rescue stations cover the ring drawn round them; shelters hold people through a flare.</li>
<li>The <b>Next</b> line under the picture says what the town needs most; <b>Show me</b> takes the view there and picks the tool. <b>Advisors</b> and the <b>NOW</b> card say what is wrong and where. <b>Maps</b> show land value, power, water, smoke, unrest and happiness.</li>
</ul>
<h3>The planet</h3>
<p><i>Terraforming programs</i> change the air for as long as you pay in Industry. Build the <i>magnetic shield</i> or the star slowly strips the atmosphere. Life turns CO2 into oxygen, which also cools the planet. When the air is breathable, towns need no domes, and each town reaches further over the land. <b>Found a settlement</b> on the globe to claim new ground.</p>
<p><i>Great works</i> are the late sink for credits (Planet view, panel below the settlements): reactors and a seed vault lift every town; orbital mirrors and a heat-pump grid warm the whole world. Each stage costs more than the last.</p>
<h3>Winning and losing</h3>
<p>Hold <b>30% of the land settled, 400,000 people, food and power in balance, morale 50 or more</b>, for 20 years. You lose if the colony dies out.</p>
<h3>Controls</h3>
<p><b>Mouse and keyboard:</b> drag with a tool to build. Right-drag turns the view, middle-drag or <kbd>Arrows</kbd> / <kbd>W A S D</kbd> move it, the wheel or <kbd>+</kbd> <kbd>-</kbd> zooms, <kbd>Q</kbd> <kbd>E</kbd> turn. <kbd>R</kbd> road, <kbd>T</kbd> power line, <kbd>P</kbd> pipe, <kbd>B</kbd> bulldoze, <kbd>O</kbd> next map, <kbd>Esc</kbd> put the tool away. <kbd>Space</kbd> pause, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed, <kbd>.</kbd> one month, <kbd>Tab</kbd> planet or town.<br>
<b>Touch:</b> with a tool held, one finger drags out roads, zones and lines; anything dear asks <b>Build?</b> first, and buildings wait for you to confirm. With no tool held, one finger moves the view and a tap reads a tile. <b>Two fingers</b> move, turn and pinch-zoom the town; on the globe, one finger turns it and two pinch. The <b>+</b> <b>-</b> and turn buttons on the picture do the same.<br>
The game saves every ten years and when you leave.</p>`);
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
    /* playtest: one tap did almost nothing (a turn of 2.6 degrees, a zoom of 6%), so the button felt dead and the tutorial's Turn step needed a hold. A tap now makes a clear step (TUNING: 15 degrees, 16% zoom); holding goes on in the small steps after 0.3 s. */
    const tap = { 'ck-in': () => (mode === 'town' ? LS.cam.zoom(0.84) : G && G.zoom(0.86)), 'ck-out': () => (mode === 'town' ? LS.cam.zoom(1.19) : G && G.zoom(1.16)), 'ck-rl': () => LS.cam.rotate(-0.26), 'ck-rr': () => LS.cam.rotate(0.26) };
    for (const id in spec) {
      const b = $(id); let iv = 0, to = 0; const stop = () => { clearInterval(iv); clearTimeout(to); iv = to = 0; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (b.disabled) return; tap[id](); stop(); to = setTimeout(() => { iv = setInterval(spec[id], 55); }, 300); try { b.setPointerCapture(e.pointerId); } catch (x) { /* none */ } });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) b.addEventListener(ev, stop);
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap[id](); } });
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

  $('now').addEventListener('click', () => { $('now').classList.toggle('open'); Tut.note('now'); });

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
      else if (mode === 'town' && townReady) { placeTutMark(); placeWhys(); LS.setClock(hour); if (Math.floor(now / 1000) !== frame.sec) { frame.sec = Math.floor(now / 1000); LS.refresh({ env: true }); } $('h-clock').textContent = clockText(); }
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
  Gfx.ready().then(() => { G = window.LandfallGlobe.init($('globe')); G.stop(); showTitle(); warmGlobe(); }).catch((e) => {
    console.error(e);
    if (window.proximaLibFailed && window.proximaLibFailed()) return;                // first failure: reload once with the second host for the 3D library
    if (window.proximaStatus) window.proximaStatus('The 3D library did not arrive (it comes from the internet: cdn.jsdelivr.net or unpkg.com). Check the connection and press Reload.', true);
  });
  window.__landfall = { get S() { return S; }, get W() { return W; }, setMode, setTool, enterTown, advance, get mode() { return mode; }, setSpeed, setTownOverlay, startGame, PACKAGES, opts, hover: () => hoverTile, setHour: (h) => { hour = h; }, get hour() { return hour; } };
  requestAnimationFrame(frame);
})();
