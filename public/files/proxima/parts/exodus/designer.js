/* PROXIMA I: EXODUS. The Ark on the drafting table: a lit wooden desk (Poly Haven wood, diffuse and normal map shaded by code from a desk lamp), a sheet of drawing paper,
   the truss drawn in ink with one slot per module, and under each slot the part itself on a card. DRAG a part up to its slot to fit it, drag a fitted part down off the truss to drop it.
   BY FINGER (or without dragging): tap a part to pick it up (its slot blinks), then tap the slot. The drive is chosen on the right; budgets read from the same ship stats the rules use. */
(function (root) {
  'use strict';
  const D = root.ExodusData, R = root.ExodusRules;
  const X = { cv: null, side: null, S: null, wood: null, hover: null, sel: null, hold: null, drag: null, w: 0, h: 0, dirty: true, app: null, slots: [], cards: [], view: { s: 1, ox: 0, oy: 0 } };
  const h = (t, p, ...k) => root.ExodusUI.h(t, p, ...k);
  // TUNING: the sheet is drawn in its own units (1000 x 420); it is scaled to fit, but never smaller than MINS so that the lettering stays readable, and then it slides under the finger
  const PW = 1000, PH = 452, MINS = 0.78, SLOTW = 100, GAP = 8, SLOTY = 78, SLOTH = 138, CARDY = 256, CARDH = 124;
  const ORDER = ['yardcore', 'reactor', 'hull', 'spin', 'farms', 'embryo', 'archive', 'shield', 'drive'];
  const touchy = () => !!(root.Mobile && root.Mobile.touch);

  /* ---- the desk: wood lit from a lamp at the upper left, shaded once from its own normal map ---- */
  function bakeWood(diff, nor) {
    const n = 512, a = document.createElement('canvas'); a.width = a.height = n; const g = a.getContext('2d', { willReadFrequently: true }); g.drawImage(diff, 0, 0, n, n); const dd = g.getImageData(0, 0, n, n);
    const b = document.createElement('canvas'); b.width = b.height = n; const g2 = b.getContext('2d', { willReadFrequently: true }); g2.drawImage(nor, 0, 0, n, n); const nd = g2.getImageData(0, 0, n, n);
    const L = [-0.5, 0.55, 0.67], ln = Math.hypot(L[0], L[1], L[2]);
    for (let i = 0; i < dd.data.length; i += 4) {
      const nx = nd.data[i] / 127.5 - 1, ny = nd.data[i + 1] / 127.5 - 1, nz = nd.data[i + 2] / 127.5 - 1, k = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ln);
      const f = 0.42 + 0.78 * k; dd.data[i] *= f * 0.30; dd.data[i + 1] *= f * 0.36; dd.data[i + 2] *= f * 0.52;       // ROUND3: a cold dark desk under the red-dwarf palette, not warm mahogany
    }
    g.putImageData(dd, 0, 0); return a;
  }
  function loadImg(url) { return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; }); }

  /* v0.84 round 3: every refusal on the drafting table is said HERE, on the sheet. The toast of the board sits under the full-screen sheet, so the old
     messages (drop on the wrong slot, a locked part, a drag that stopped short) were never seen: the part simply stayed where it was. */
  X.say = function (msg, kind) {
    let n = X.note; if (!n) { n = X.note = document.createElement('div'); n.id = 'd-note'; n.className = 'dnote'; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); X.cv.parentElement.appendChild(n); }
    n.textContent = msg; n.className = 'dnote ' + (kind || 'warn'); n.hidden = false; clearTimeout(X.noteT); X.noteT = setTimeout(() => { n.hidden = true; }, kind === 'ok' ? 4000 : 9000);
  };
  const nameOf = (id) => D.MODULES[id].name.split(' and ')[0];
  X.init = function (cv, side, app) {
    X.cv = cv; X.side = side; X.app = app;
    Promise.all([loadImg('../../assets/surf/wood_table_001_diff.jpg'), loadImg('../../assets/surf/wood_table_001_nor_gl.jpg')]).then(([d, n]) => { if (d && n) X.wood = bakeWood(d, n); else if (d) X.wood = d; X.dirty = true; });
    const pts = new Map(); let pinch = null;
    const toLogic = (e) => { const r = cv.getBoundingClientRect(), v = X.view; return [(e.clientX - r.left - v.ox) / v.s, (e.clientY - r.top - v.oy) / v.s]; };
    cv.addEventListener('pointerdown', (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const [x, y] = toLogic(e);
      if (pts.size > 1) { X.drag = null; return; }
      const c = X.cardAt(x, y), sl = X.slotAt(x, y);
      if (c && c.free) X.drag = { kind: 'card', id: c.id, x, y, sx: x, sy: y, cx: e.clientX, cy: e.clientY, moved: 0, touch: e.pointerType === 'touch' };
      else if (sl && sl.on && sl.id !== 'yardcore') X.drag = { kind: 'slot', id: sl.id, x, y, sx: x, sy: y, cx: e.clientX, cy: e.clientY, moved: 0, touch: e.pointerType === 'touch' };
      else X.drag = { kind: 'pan', x, y, cx: e.clientX, cy: e.clientY, moved: 0, id: (c && c.id) || (sl && sl.id) || null, touch: e.pointerType === 'touch' };
      X.dirty = true;
    });
    cv.addEventListener('pointermove', (e) => {
      const [x, y] = toLogic(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const d = X.drag;
      if (!d) { const id = (X.cardAt(x, y) || X.slotAt(x, y) || {}).id || null; if (id !== X.hover) { X.hover = id; X.dirty = true; cv.style.cursor = id ? 'grab' : 'default'; } return; }
      const dx = e.clientX - d.cx, dy = e.clientY - d.cy; d.moved += Math.abs(dx) + Math.abs(dy); d.cx = e.clientX; d.cy = e.clientY;
      if (d.kind === 'pan') { if (d.moved > 6) { X.view.ox += dx; X.view.oy += dy; X.clampView(); X.dirty = true; } return; }
      d.x = x; d.y = y; X.dirty = true; cv.style.cursor = 'grabbing';
      // near the edge of the visible sheet: slide it along
      const r = cv.getBoundingClientRect(), v = X.view; if (e.clientX - r.left < 36) v.ox += 8; else if (r.right - e.clientX < 36) v.ox -= 8; X.clampView();
    });
    const up = (e) => {
      pts.delete(e.pointerId); const d = X.drag; if (!d || pts.size) return; X.drag = null; cv.style.cursor = 'default'; const [x, y] = toLogic(e);
      const tap = d.moved < (d.touch ? 12 : 6);
      if (d.kind === 'card') {
        if (tap) X.pickUp(d.id);                                                         // a tap picks the part up: its slot blinks, tap the slot to fit it
        else if (X.overSlot(d.id, x, y)) X.fit(d.id, true);
        else { const other = X.slotAt(x, y); X.say(other && other.id !== d.id ? 'Not there: that slot is for the ' + nameOf(other.id).toLowerCase() + '. The ' + nameOf(d.id).toLowerCase() + ' goes in the blinking slot (' + nameOf(d.id).toUpperCase() + ' on the truss).' : 'Dropped short: the ' + nameOf(d.id).toLowerCase() + ' was not over its slot. Drag the card up onto the blinking ' + nameOf(d.id).toUpperCase() + ' slot, or tap the card and then the slot.'); }
      } else if (d.kind === 'slot') {
        if (tap) { X.sel = d.id; X.hold = null; X.build(X.S); }
        else if (y > SLOTY + SLOTH + 14) X.fit(d.id, false);                             // dragged down off the truss
        else X.say('To take the ' + nameOf(d.id).toLowerCase() + ' off the truss, drag it further down, below the truss line. (Tap it to see its details.)', 'info');
      } else if (tap) {
        const sl = X.slotAt(x, y), c = X.cardAt(x, y);
        if (X.hold && sl && sl.id === X.hold) X.fit(X.hold, true);
        else if (X.hold && sl) X.say('That slot belongs to another part. The ' + nameOf(X.hold).toLowerCase() + ' goes in the blinking slot (' + nameOf(X.hold).toUpperCase() + ').');
        else if (c && !c.free) X.say(D.MODULES[c.id].name + ': ' + (c.fitted ? 'already fitted. Drag it down off the truss to take it off.' : 'not available yet. Needs ' + (R.modInfo(X.S, c.id).miss.join(', ') || 'more research') + ' (Knowledge Map).'), 'info');
        else if (sl) { X.sel = sl.id; X.build(X.S); } else X.hold = null;
      }
      X.dirty = true;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (!X.drag) { X.hover = null; X.dirty = true; } });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); X.view.ox -= e.deltaX + (e.shiftKey ? e.deltaY : 0); X.view.oy -= e.shiftKey ? 0 : e.deltaY * 0.5; X.clampView(); X.dirty = true; }, { passive: false });
  };
  X.resize = function () { const cv = X.cv, dpr = Math.min(devicePixelRatio || 1, 2); const w = cv.clientWidth, hh = cv.clientHeight; cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); X.w = w; X.h = hh; X.dpr = dpr; X.layout(); X.dirty = true; };
  X.layout = function () {
    const v = X.view; v.s = Math.max(MINS, Math.min(X.w / (PW + 60), X.h / (PH + 40), 1.25));
    const cw = (PW + 40) * v.s, ch = (PH + 40) * v.s; v.minx = Math.min(0, X.w - cw); v.miny = Math.min(0, X.h - ch); v.cw = cw; v.ch = ch;
    v.ox = cw <= X.w ? (X.w - cw) / 2 + 20 * v.s : Math.max(v.minx, Math.min(0, v.ox || 0)); v.oy = ch <= X.h ? (X.h - ch) / 2 + 20 * v.s : Math.max(v.miny, Math.min(0, v.oy || 0));
  };
  X.clampView = function () { const v = X.view; if (v.cw > X.w) v.ox = Math.max(v.minx, Math.min(20, v.ox)); if (v.ch > X.h) v.oy = Math.max(v.miny, Math.min(20, v.oy)); };
  const slotX = (i) => 20 + i * (SLOTW + GAP);
  X.slotAt = (x, y) => { for (const s of X.slots) if (x >= s.x - 2 && x <= s.x + s.w + 2 && y >= s.y - 18 && y <= s.y + s.h + 4) return s; return null; };
  X.cardAt = (x, y) => { for (const c of X.cards) if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c; return null; };
  X.overSlot = (id, x, y) => { const s = X.slots.find((q) => q.id === id); return s && x >= s.x - 36 && x <= s.x + s.w + 36 && y >= 0 && y <= s.y + s.h + 60; };
  X.pickUp = function (id) {
    X.hold = X.hold === id ? null : id; X.sel = id; X.build(X.S); X.dirty = true;
    const v = X.view, i = ORDER.indexOf(id);                   // slide the sheet so the part's slot is on screen: on a phone the truss is wider than the screen
    if (X.hold && i >= 0 && v.cw > X.w) { const sx = v.ox + slotX(i) * v.s, w = SLOTW * v.s; if (sx < 8 || sx + w > X.w - 8) { v.ox = Math.round(X.w / 2 - (slotX(i) + SLOTW / 2) * v.s); X.clampView(); } }
  };
  X.fit = function (id, on) {
    const S = X.S; X.hold = null; X.sel = id; if (id === 'yardcore') { X.build(S); X.dirty = true; return; }
    const ok = R.setWant(S, id, on); X.flash = { id, t: performance.now(), ok };
    if (!ok) X.say(on ? D.MODULES[id].name + ' cannot be fitted yet: it needs ' + (R.modInfo(S, id).miss.join(', ') || 'more research') + '.' : D.MODULES[id].name + ' is already being lifted, so it cannot be taken off.');
    else X.say(on ? D.MODULES[id].name + ' fitted. The pads lift it ore by ore from now on.' : D.MODULES[id].name + ' taken off the truss.', 'ok');
    X.build(S); X.dirty = true; X.app.refresh(true);
  };
  X.pick = function (id) { X.fit(id, !X.S.ark.want[id]); };      // the side list: one tap toggles

  function ink(c, a) { c.strokeStyle = 'rgba(16,18,28,' + (a || 0.9) + ')'; c.fillStyle = 'rgba(16,18,28,' + (a || 0.9) + ')'; }
  function hatch(c, w, hh, a) {                      // light diagonal shading, clipped to the part's box: the draughtsman's hand
    c.save(); c.beginPath(); c.rect(4, 8, w - 8, hh - 16); c.clip(); c.strokeStyle = 'rgba(16,18,28,' + (a || 0.2) + ')'; c.lineWidth = 0.8; c.setLineDash([]);
    for (let k = -hh; k < w; k += 6) { c.beginPath(); c.moveTo(k, hh); c.lineTo(k + hh, 0); c.stroke(); } c.restore();
  }
  function draw1(c, id, x, y, w, hh, on, built, quiet) {          // a module drawn as a technical outline
    c.save(); c.translate(x, y); ink(c, on ? 0.95 : 0.34); c.lineWidth = on ? 1.7 : 1.2; if (!on) c.setLineDash([5, 4]);
    const cx = w / 2, cy = hh / 2;
    if (on && !quiet) hatch(c, w, hh, 0.13);
    if (id === 'hull') { c.strokeRect(6, 14, w - 12, hh - 28); for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(6 + i * (w - 12) / 6, 14); c.lineTo(6 + i * (w - 12) / 6, hh - 14); c.stroke(); } for (let i = 0; i < 5; i++) c.strokeRect(14 + i * (w - 28) / 5, cy - 5, 9, 9); c.beginPath(); c.arc(w - 6, cy, 6, -1.57, 1.57); c.stroke(); }
    else if (id === 'spin') { c.beginPath(); c.ellipse(cx, cy, w / 2 - 6, hh / 2 - 8, 0, 0, 6.2832); c.stroke(); c.beginPath(); c.ellipse(cx, cy, w / 2 - 18, hh / 2 - 20, 0, 0, 6.2832); c.stroke(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.moveTo(cx + Math.cos(a) * (w / 2 - 18), cy + Math.sin(a) * (hh / 2 - 20)); c.lineTo(cx, cy); c.stroke(); } c.beginPath(); c.arc(cx, cy, 5, 0, 6.2832); c.stroke(); }
    else if (id === 'reactor') { const r = Math.min(w, hh) / 2 - 12; c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.stroke(); c.beginPath(); c.arc(cx, cy, r / 2, 0, 6.2832); c.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * r / 2, cy + Math.sin(a) * r / 2); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke(); } c.strokeRect(3, cy - 3, 10, 6); c.strokeRect(w - 13, cy - 3, 10, 6); }
    else if (id === 'drive') { c.beginPath(); c.moveTo(w - 8, cy - 12); c.lineTo(10, 12); c.lineTo(10, hh - 12); c.lineTo(w - 8, cy + 12); c.closePath(); c.stroke(); for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(w - 8 - i * 14, cy - 12 - i * 8); c.lineTo(w - 8 - i * 14, cy + 12 + i * 8); c.stroke(); } c.beginPath(); c.moveTo(0, cy); c.lineTo(10, cy); c.stroke(); }
    else if (id === 'shield') { c.beginPath(); c.moveTo(w - 12, 10); c.quadraticCurveTo(8, cy, w - 12, hh - 10); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(w - 12, cy - 14); c.quadraticCurveTo(w / 2, cy, w - 12, cy + 14); c.stroke(); }
    else if (id === 'farms') { for (let i = 0; i < 3; i++) { const bx = 6 + i * (w - 12) / 3; c.strokeRect(bx, 14, (w - 12) / 3 - 4, hh - 28); for (let j = 0; j < 4; j++) { c.beginPath(); c.moveTo(bx + 4, 24 + j * (hh - 48) / 3); c.lineTo(bx + (w - 12) / 3 - 8, 24 + j * (hh - 48) / 3); c.stroke(); } } }
    else if (id === 'embryo') { c.strokeRect(8, 14, w - 16, hh - 28); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(20 + i * (w - 40) / 3, 28 + j * (hh - 56) / 2, 4.5, 0, 6.2832); c.stroke(); } }
    else if (id === 'archive') { c.strokeRect(8, 14, w - 16, hh - 28); for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(12 + i * (w - 24) / 6, 18); c.lineTo(12 + i * (w - 24) / 6, hh - 18); c.stroke(); } }
    else { c.strokeRect(8, hh / 2 - 16, w - 16, 32); c.beginPath(); c.moveTo(8, cy); c.lineTo(w - 8, cy); c.stroke(); for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(8 + i * (w - 16) / 6, cy - 16); c.lineTo(8 + i * (w - 16) / 6, cy + 16); c.stroke(); } }
    c.setLineDash([]); if (built) { c.fillStyle = 'rgba(20,130,90,0.16)'; c.fillRect(2, 2, w - 4, hh - 4); }
    c.restore();
  }
  const NAME = (id) => D.MODULES[id].name.split(' and ')[0].toUpperCase();

  X.draw = function (S) {
    X.S = S; if (!X.w) X.resize(); const cv = X.cv, c = cv.getContext('2d'), w = X.w, hh = X.h, v = X.view; c.setTransform(X.dpr, 0, 0, X.dpr, 0, 0);
    c.fillStyle = '#0a0c15'; c.fillRect(0, 0, w, hh);
    if (X.wood) { const sz = 360; for (let x = 0; x < w; x += sz) for (let y = 0; y < hh; y += sz) c.drawImage(X.wood, x, y, sz, sz); }
    const lamp = c.createRadialGradient(w * 0.2, hh * 0.1, 10, w * 0.5, hh * 0.5, Math.max(w, hh) * 0.8); lamp.addColorStop(0, 'rgba(142,200,255,0.12)'); lamp.addColorStop(1, 'rgba(0,0,0,0.5)'); c.fillStyle = lamp; c.fillRect(0, 0, w, hh);
    c.save(); c.translate(v.ox, v.oy); c.scale(v.s, v.s);
    // the sheet: crooked a hair, a soft shadow, curled corner
    c.save(); c.translate(PW / 2, PH / 2); c.rotate(-0.0035); c.translate(-PW / 2, -PH / 2);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(7, 10, PW, PH); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(2, 3, PW, PH);
    c.fillStyle = '#d9dce6'; c.fillRect(0, 0, PW, PH);
    const pg = c.createLinearGradient(0, 0, PW, PH); pg.addColorStop(0, 'rgba(255,255,255,0.14)'); pg.addColorStop(1, 'rgba(30,40,80,0.12)'); c.fillStyle = pg; c.fillRect(0, 0, PW, PH);
    c.strokeStyle = 'rgba(70,95,125,0.2)'; c.lineWidth = 1; for (let x = 20; x < PW; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, PH); c.stroke(); } for (let y = 20; y < PH; y += 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(PW, y); c.stroke(); }
    c.strokeStyle = 'rgba(70,95,125,0.34)'; for (let x = 100; x < PW; x += 100) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, PH); c.stroke(); } for (let y = 100; y < PH; y += 100) { c.beginPath(); c.moveTo(0, y); c.lineTo(PW, y); c.stroke(); }
    c.strokeStyle = 'rgba(16,18,28,0.55)'; c.lineWidth = 2; c.strokeRect(8, 8, PW - 16, PH - 16);
    // title block along the top
    const st = R.shipStats(S), want = new Set(R.wanted(S));
    c.fillStyle = 'rgba(16,18,28,0.92)'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '700 20px "Source Serif Pro", Georgia, serif'; c.letterSpacing = '2px'; c.fillText('ARK  /  ' + D.DRIVES[S.ark.drive].short.toUpperCase(), 24, 32); c.letterSpacing = '0px';
    c.font = '700 15px "Source Sans Pro", "Segoe UI", sans-serif'; const empty = want.size === 0 || ![...want].some((m) => m !== 'yardcore'), tb = [['MASS', empty ? '-' : Math.round(st.mass) + ' kt'], ['TRIP', empty ? '-' : st.trip.toFixed(0) + ' yr'], ['BERTHS', Math.round(st.berths).toLocaleString('en')], ['RELIABILITY', empty || !Object.keys(st.built).length ? '-' : Math.round(st.rel * 100) + '%']];      // P1-11: nothing fitted, nothing to measure
    tb.forEach(([a, b], i) => { const x = 420 + i * 140; c.fillStyle = 'rgba(16,18,28,0.8)'; c.font = '600 11px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText(a, x, 22); c.fillStyle = (a === 'TRIP' && st.trip > 70) || (a === 'RELIABILITY' && st.rel < 0.5) ? 'rgba(120,10,44,1)' : 'rgba(16,18,28,0.95)'; c.font = '700 18px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText(b, x, 42); });
    c.strokeStyle = 'rgba(16,18,28,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(14, 58); c.lineTo(PW - 14, 58); c.stroke();
    // truss
    X.slots = []; X.cards = [];
    ink(c, 0.85); c.lineWidth = 4; c.beginPath(); c.moveTo(14, SLOTY + SLOTH / 2); c.lineTo(PW - 14, SLOTY + SLOTH / 2); c.stroke(); c.lineWidth = 1; c.setLineDash([3, 5]); c.beginPath(); c.moveTo(14, SLOTY + SLOTH / 2 + 6); c.lineTo(PW - 14, SLOTY + SLOTH / 2 + 6); c.stroke(); c.setLineDash([]);
    const now = performance.now(), blink = 0.5 + 0.5 * Math.sin(now / 160), drag = X.drag && X.drag.kind === 'card' ? X.drag.id : null, aim = drag || X.hold;
    if (aim) X.dirty = true;
    ORDER.forEach((id, i) => {
      const x = slotX(i), on = want.has(id) || id === 'yardcore', ms = S.ark.mods[id], stage = ms ? ms.stage : 'plan', built = stage === 'built' || stage === 'tested', info = R.modInfo(S, id), fitted = on;
      const free = !fitted && info.ok, locked = !fitted && !info.ok, taking = X.drag && X.drag.kind === 'slot' && X.drag.id === id;
      X.slots.push({ id, x, y: SLOTY, w: SLOTW, h: SLOTH, on });
      // the slot: a drawn frame; the target blinks when a part is in the hand
      if (aim === id) { c.fillStyle = 'rgba(255,138,60,' + (0.16 + 0.22 * blink).toFixed(3) + ')'; c.fillRect(x - 4, SLOTY - 6, SLOTW + 8, SLOTH + 12); c.strokeStyle = 'rgba(255,138,60,0.95)'; c.lineWidth = 2.4; c.setLineDash([7, 5]); c.lineDashOffset = -now / 40; c.strokeRect(x - 4, SLOTY - 6, SLOTW + 8, SLOTH + 12); c.setLineDash([]); c.lineDashOffset = 0; }
      else if (X.sel === id) { c.fillStyle = 'rgba(255,138,60,0.16)'; c.fillRect(x - 3, SLOTY - 5, SLOTW + 6, SLOTH + 10); }
      else if (X.hover === id) { c.fillStyle = 'rgba(16,18,28,0.07)'; c.fillRect(x - 3, SLOTY - 5, SLOTW + 6, SLOTH + 10); }
      c.strokeStyle = 'rgba(16,18,28,' + (fitted ? 0.5 : 0.28) + ')'; c.lineWidth = 1; c.setLineDash([2, 3]); c.strokeRect(x, SLOTY, SLOTW, SLOTH); c.setLineDash([]);
      if (fitted && !taking) draw1(c, id, x, SLOTY, SLOTW, SLOTH, true, built);
      c.textAlign = 'center'; c.textBaseline = 'top';
      if (fitted) {
        c.fillStyle = 'rgba(16,18,28,0.92)'; c.font = '700 12px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText(NAME(id), x + SLOTW / 2, SLOTY + SLOTH + 6, SLOTW);
        c.font = '500 11px "Source Sans Pro", "Segoe UI", sans-serif'; { const lab = id === 'yardcore' ? (stage === 'plan' ? 'ASSEMBLY YARD' : stage.toUpperCase()) : stage === 'plan' ? D.MODULES[id].mass + ' kt' : stage === 'lifting' ? Math.round(100 * ms.lifted / ms.mass) + '% LIFTED' : stage.toUpperCase(), tw = Math.min(SLOTW, c.measureText(lab).width) + 8;
          /* contrast round 3: the label sat on whatever was under it (grey part, 2.4:1); it now carries its own light plate so it reads on any ground */
          c.fillStyle = 'rgba(243,244,248,0.94)'; c.fillRect(x + SLOTW / 2 - tw / 2, SLOTY + SLOTH + 18, tw, 15); c.fillStyle = 'rgba(16,18,28,1)'; c.fillText(lab, x + SLOTW / 2, SLOTY + SLOTH + 20, SLOTW); }
        if (id !== 'yardcore') { c.strokeStyle = 'rgba(16,18,28,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, SLOTY - 12); c.lineTo(x + SLOTW, SLOTY - 12); c.moveTo(x, SLOTY - 17); c.lineTo(x, SLOTY - 7); c.moveTo(x + SLOTW, SLOTY - 17); c.lineTo(x + SLOTW, SLOTY - 7); c.stroke(); c.font = '500 11px "Source Sans Pro", "Segoe UI", sans-serif'; c.textBaseline = 'bottom'; { const dl = D.MODULES[id].mass + ' kt', dw = c.measureText(dl).width + 6; c.fillStyle = 'rgba(243,244,248,0.94)'; c.fillRect(x + SLOTW / 2 - dw / 2, SLOTY - 28, dw, 14); c.fillStyle = 'rgba(16,18,28,1)'; c.fillText(dl, x + SLOTW / 2, SLOTY - 14); } c.textBaseline = 'top'; }
      } else { c.fillStyle = 'rgba(16,18,28,0.72)'; c.font = '600 11px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText('EMPTY SLOT', x + SLOTW / 2, SLOTY + SLOTH - 16, SLOTW); }
      // the part on its card, below its own slot (the yard core is part of the truss and has no card)
      if (id !== 'yardcore') {
        const cy = CARDY, lifted = drag === id || X.hold === id; X.cards.push({ id, x, y: cy, w: SLOTW, h: CARDH, free, fitted });
        c.save(); c.translate(0, lifted && drag !== id ? -6 : 0);
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x + 3, cy + 4, SLOTW, CARDH);
        c.fillStyle = fitted ? 'rgba(205,210,226,0.55)' : '#e4e7ef'; c.fillRect(x, cy, SLOTW, CARDH);
        c.strokeStyle = lifted ? 'rgba(255,138,60,0.95)' : 'rgba(16,18,28,' + (fitted ? 0.2 : 0.55) + ')'; c.lineWidth = lifted ? 2.6 : 1.2; if (fitted) c.setLineDash([4, 4]); c.strokeRect(x, cy, SLOTW, CARDH); c.setLineDash([]);
        if (!(drag === id)) draw1(c, id, x + 6, cy + 6, SLOTW - 12, CARDH - 52, free, false, true);
        c.textAlign = 'center'; c.textBaseline = 'top'; c.fillStyle = 'rgba(16,18,28,' + (locked ? 0.74 : 0.92) + ')'; c.font = '700 12px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText(NAME(id), x + SLOTW / 2, cy + CARDH - 44, SLOTW - 6);
        c.font = '600 10.5px "Source Sans Pro", "Segoe UI", sans-serif'; if (locked) { c.fillStyle = 'rgba(120,10,44,1)'; const ws = ('needs ' + (info.miss[0] || 'research')).split(' '); let l1 = '', l2 = ''; for (const wd of ws) { if (!l2 && c.measureText((l1 + ' ' + wd).trim()).width <= SLOTW - 8) l1 = (l1 + ' ' + wd).trim(); else l2 = (l2 + ' ' + wd).trim(); } c.fillText(l1, x + SLOTW / 2, cy + CARDH - 29, SLOTW - 6); if (l2) c.fillText(l2, x + SLOTW / 2, cy + CARDH - 16, SLOTW - 6); } else { c.fillStyle = 'rgba(16,18,28,0.78)'; c.fillText(fitted ? 'FITTED' : D.MODULES[id].mass + ' kt, ' + (touchy() ? 'tap' : 'drag'), x + SLOTW / 2, cy + CARDH - 29, SLOTW - 6); }
        c.restore();
      }
    });
    // hint and caption
    const cap = X.hover || X.sel; c.textAlign = 'left'; c.textBaseline = 'middle';
    const visL = Math.max(0, -v.ox / v.s), visR = Math.min(PW, (X.w - v.ox) / v.s), capX = visL + 24, capW = Math.max(120, visR - visL - 48);      // finish round: the captions stay inside the visible part of the sheet when it is slid
    c.fillStyle = 'rgba(16,18,28,0.82)'; c.font = '600 14px "Source Sans Pro", "Segoe UI", sans-serif';
    c.fillText(cap ? D.MODULES[cap].name + ': ' + D.MODULES[cap].blurb : (touchy() ? 'Tap a part, then tap its blinking slot. Tap a fitted part to read it.' : 'Drag a part up into its slot. Drag a fitted part down to drop it. Or tap a part, then its slot.'), capX, PH - 36, capW);
    const unfit = st.missing.filter((m) => !want.has(m)), tolift = st.missing.filter((m) => want.has(m));
    if (unfit.length) { c.fillStyle = 'rgba(120,10,44,1)'; c.font = '700 13px "Source Sans Pro", "Segoe UI", sans-serif'; const names = unfit.map((m) => D.MODULES[m].name.toUpperCase()); let nn = names.length, line = 'STILL TO FIT: ' + names.join(', ');
      while (nn > 1 && c.measureText(line).width > capW) { nn--; line = 'STILL TO FIT: ' + names.slice(0, nn).join(', ') + ' +' + (names.length - nn) + ' MORE'; }      // ROUND 10: a long list is cut to what fits and counted, not squeezed to 6 px type
      c.fillText(line, capX, PH - 16, capW); }
    else if (tolift.length) { c.fillStyle = 'rgba(8,88,58,1)'; c.font = '700 13px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText('DESIGN COMPLETE. THE PADS NOW LIFT IT: ' + tolift.length + ' MODULE' + (tolift.length > 1 ? 'S' : '') + ' TO GO. END TURNS.', capX, PH - 16, capW); }
    c.restore();
    // the part in the hand, drawn last, tilted, with its shadow
    if (X.drag && X.drag.kind === 'card' && X.drag.moved > 5) { const d = X.drag; c.save(); c.translate(d.x, d.y); c.rotate(0.05); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-SLOTW / 2 + 6, -CARDH / 2 + 9, SLOTW, CARDH); c.fillStyle = '#eef0f6'; c.fillRect(-SLOTW / 2, -CARDH / 2, SLOTW, CARDH); c.strokeStyle = 'rgba(255,138,60,0.95)'; c.lineWidth = 2.4; c.strokeRect(-SLOTW / 2, -CARDH / 2, SLOTW, CARDH); draw1(c, d.id, -SLOTW / 2 + 6, -CARDH / 2 + 6, SLOTW - 12, CARDH - 40, true, false, true); c.textAlign = 'center'; c.textBaseline = 'top'; c.fillStyle = 'rgba(16,18,28,0.92)'; c.font = '700 12px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillText(NAME(d.id), 0, CARDH / 2 - 31, SLOTW - 6); c.restore(); }
    if (X.drag && X.drag.kind === 'slot' && X.drag.moved > 5) { const d = X.drag; c.save(); c.translate(d.x, d.y); c.globalAlpha = 0.85; draw1(c, d.id, -SLOTW / 2, -SLOTH / 2, SLOTW, SLOTH, true, false, true); c.restore(); }
    c.restore();
    // QA: at 720 x 420 and on phones the sheet is wider than the window and nothing said so (the Dust and Drive cards sat out of sight, and a tester never fitted them).
    // A fade and an arrow on each edge that has more beyond it, the same on touch and mouse.
    if (v.cw > w + 2) for (const side of [-1, 1]) {
      const more = side > 0 ? v.ox > v.minx + 2 : v.ox < -2; if (!more) continue; const x0 = side > 0 ? w : 0, g = c.createLinearGradient(x0, 0, x0 - side * 44, 0);
      g.addColorStop(0, 'rgba(16,18,28,0.78)'); g.addColorStop(1, 'rgba(16,18,28,0)'); c.fillStyle = g; c.fillRect(side > 0 ? w - 44 : 0, 0, 44, hh);
      c.fillStyle = '#ff8a3c'; c.beginPath(); c.moveTo(x0 - side * 16, hh / 2 - 11); c.lineTo(x0 - side * 4, hh / 2); c.lineTo(x0 - side * 16, hh / 2 + 11); c.closePath(); c.fill();
      c.fillStyle = '#e6ebf5'; c.font = '700 10px "Source Sans Pro", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MORE', x0 - side * 22, hh / 2 + 24);
    }
    X.dirty = false;
  };
  Object.defineProperty(X, 'drawn', { get() { return !X.dirty; } });
  // coordinates inside the drawing are in sheet units; the canvas draws scaled, the hit tests above convert
  X.build = function (S) {
    X.S = S; const el = X.side; el.innerHTML = ''; const st = R.shipStats(S), UI = root.ExodusUI, app = X.app;
    const pl = (t, sub, body) => h('div', { class: 'plate' }, h('h2', null, t, sub ? h('em', null, sub) : null), h('div', { class: 'in' }, body));
    const drv = h('div', null);
    for (const id of Object.keys(D.DRIVES)) { const d = D.DRIVES[id], ok = R.driveAvailable(S, id); drv.appendChild(h('div', { class: 'rowline' }, h('div', { class: 'grow' }, h('b', null, d.name), h('small', null, ok ? d.blurb : 'Needs ' + Object.keys(d.req).map((k) => D.NODE[k].name + ' ' + d.req[k]).join(', '))), h('button', { class: S.ark.drive === id ? 'on' : '', disabled: !ok, tip: ok ? (S.ark.drive === id ? 'This drive is chosen.' : 'Choose this drive for the Ark.') : 'Locked: it needs ' + Object.keys(d.req).map((k) => D.NODE[k].name + ' ' + d.req[k]).join(', ') + '.', onclick: () => { if (!R.setDrive(S, id)) app.say('The drive cannot change once its parts have been lifted.'); X.build(S); X.dirty = true; app.refresh(true); } }, S.ark.drive === id ? (S.ark.want.drive ? 'Fitted' : 'Chosen') : 'Choose'))); }
    if (!R.driveAvailable(S, S.ark.drive)) {        // playtest fix: the starting choice (fusion) is years away, and "Chosen" next to a locked drive read as if it would work
      const ok = Object.keys(D.DRIVES).filter((i) => R.driveAvailable(S, i)).map((i) => D.DRIVES[i].name);
      drv.appendChild(h('p', { class: 'hint', style: 'color:var(--red);margin:6px 0 0' }, D.DRIVES[S.ark.drive].name + ' is chosen but not yet researched (needs ' + Object.keys(D.DRIVES[S.ark.drive].req).map((k) => D.NODE[k].name + ' ' + D.UNDERSTANDING[D.DRIVES[S.ark.drive].req[k]]).join(' and ') + ' in the Knowledge Map), so the Ark cannot fly with it yet. ' + (ok.length ? 'Choose ' + ok.join(' or ') + ' now, or research it first.' : 'Research it, or an earlier drive, first.')));
    }
    el.appendChild(pl('Drive', null, drv));
    const none = !R.wanted(S).some((m) => m !== 'yardcore'), b = h('div', null, UI.kv('Total mass', none ? '-' : Math.round(st.mass) + ' kt'), UI.kv('Cruise speed', none ? '-' : (st.cruise * 100).toFixed(1) + ' percent of light'), UI.kv('Trip', none ? '-' : st.trip.toFixed(0) + ' years', !none && st.trip > 70 ? 'bad' : ''), UI.kv('Reliability', none || !Object.keys(st.built).length ? '-' : Math.round(st.rel * 100) + '%', !none && st.rel < 0.5 ? 'bad' : 'ok'), UI.kv('Berths', Math.round(st.berths).toLocaleString('en')), UI.kv('Fed by farms', Math.round(st.feeds).toLocaleString('en')), UI.kv('Power needed', Math.round(st.power) + ' MW'));
    const uf = st.missing.filter((m) => !S.ark.want[m]); b.appendChild(h('p', { class: 'hint' }, st.viable ? 'The design can fly.' : uf.length ? 'Still to fit: ' + uf.map((m) => D.MODULES[m].name).join(', ') + '.' : 'Design complete. It flies once the pads have lifted every module (' + st.missing.length + ' to go).'));
    const relBad = Object.keys(st.built).length && st.rel < 0.7;     // v0.84 round 3: say what a low reliability costs, in the designer, before anyone boards
    b.appendChild(h('p', { class: 'hint' + (relBad ? ' warnline' : '') }, (relBad ? 'Reliability is ' + Math.round(st.rel * 100) + ' percent. ' : '') + 'Below 70 percent the Ark still leaves, but WOUNDED: Part II starts with a damaged ship. Test every built module in orbit (Test button in the list below) to raise it.'));
    el.appendChild(pl('Budget', null, b));
    const ml = h('div', null);
    for (const id of ORDER.filter((x) => x !== 'yardcore')) {
      const M = D.MODULES[id], info = R.modInfo(S, id), on = !!S.ark.want[id], ms = S.ark.mods[id], stg = ms ? ms.stage : 'plan';
      const row = h('div', { class: 'rowline', style: 'cursor:pointer', onclick: () => X.pick(id) }, h('div', { class: 'grow' }, h('b', null, M.name), h('small', null, M.blurb + (info.ok ? '' : ' Needs: ' + info.miss.join(', ') + '.')), ms && stg !== 'plan' ? UI.meter(stg === 'lifting' ? ms.lifted / ms.mass : 1, stg === 'tested' ? 'ok' : 'want') : null),
        h('span', { class: 'tag ' + (on ? 'ok' : info.ok ? '' : 'bad') }, on ? stg === 'plan' ? 'planned' : stg : info.ok ? 'free slot' : 'locked'));
      if (stg === 'built' && !(ms && ms.tested) && id !== 'yardcore') row.appendChild(h('button', { tip: 'Test it in orbit: finds hidden faults and raises reliability. ' + M.test + ' quarters.', onclick: (e) => { e.stopPropagation(); R.testModule(S, id); X.build(S); app.refresh(true); } }, 'Test'));
      ml.appendChild(row);
    }
    el.appendChild(pl('Modules', null, ml));
    el.appendChild(h('p', { class: 'hint', style: 'padding:0 calc(6*var(--u))' }, 'Each module is lifted ore by ore from your pads, then assembled at the yard. The heavier the Ark, the longer the lift.'));
  };
  root.Designer = X;
})(typeof window !== 'undefined' ? window : globalThis);
