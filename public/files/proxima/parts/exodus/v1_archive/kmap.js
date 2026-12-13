/* PROXIMA I: EXODUS. The Knowledge Map screen: a web of nodes on a canvas. Understanding is the node fill (a vessel filling from 0 to 4), the ochre ring is
   research in hand, the arc is progress to the next level. Pan with the mouse, zoom with the wheel, arrows move between nodes, Enter starts or stops research.
   Reads state only. Text uses the studio fonts (the page waits for them before the first draw). */
(function () {
  'use strict';
  const D = window.ExodusData;
  const NR = 17;                                   // node radius in map units (TUNING)
  const COLX = 142, ROWH = 52, PADY = 26, X0 = 150;
  const LEVEL_FILL = ['#0a0b0b', '#566065', '#9ba5a9', '#c5c9c4', '#ebe8dc'];

  /* layout: x by depth, y by domain band and stack */
  const depth = {}; (function d(id) { })(0);
  function dep(id) { if (depth[id] != null) return depth[id]; const r = D.NODE[id].req; return (depth[id] = r.length ? 1 + Math.max.apply(null, r.map(dep)) : 0); }
  D.NODE_IDS.forEach(dep);
  const pos = {}, bands = [];
  (function () {
    let y = 12; const stack = {};
    D.DOMAINS.forEach((dm) => {
      const ids = D.NODES.filter((n) => n.domain === dm.id); const cnt = {};
      ids.forEach((n) => { const k = depth[n.id]; cnt[k] = (cnt[k] || 0) + 1; });
      const rows = Math.max(1, ...Object.values(cnt)), h = rows * ROWH + PADY;
      const idx = {}; ids.sort((a, b) => depth[a.id] - depth[b.id]);
      ids.forEach((n) => { const k = depth[n.id]; idx[k] = (idx[k] || 0); const sub = idx[k]++; pos[n.id] = { x: X0 + k * COLX, y: y + PADY / 2 + ROWH / 2 + sub * ROWH + (cnt[k] < rows ? (rows - cnt[k]) * ROWH / 2 : 0) }; });
      bands.push({ name: dm.name, y, h }); y += h;
    });
  })();
  const maxDepth = Math.max.apply(null, D.NODE_IDS.map((i) => depth[i]));
  const WORLD = { w: X0 + (maxDepth + 1) * COLX, h: bands.reduce((a, b) => a + b.h, 12) + 6 };
  // nodes the Ark needs, so the player can see why a node matters
  const shipNodes = {}; Object.values(D.MODULES).forEach((M) => { Object.keys(M.req).forEach((k) => { shipNodes[k] = 1; }); M.rel.forEach((k) => { shipNodes[k] = 1; }); });
  Object.values(D.DRIVES).forEach((dr) => { Object.keys(dr.req).forEach((k) => { shipNodes[k] = 1; }); dr.nodes.forEach((k) => { shipNodes[k] = 1; }); });

  function create(canvas, host) {
    const R = window.ExodusRules, ctx = canvas.getContext('2d');
    const km = { S: null, sel: null, hover: null, scale: 0.8, ox: 0, oy: 0, dpr: 1, W: 0, H: 0, onSelect: null, onToggle: null, dirty: true, fitted: false };
    let drag = null, lastClick = { id: null, t: 0 };
    function resize() {
      const r = canvas.getBoundingClientRect(); km.dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
      if (canvas.width !== Math.round(w * km.dpr) || canvas.height !== Math.round(h * km.dpr)) { canvas.width = Math.round(w * km.dpr); canvas.height = Math.round(h * km.dpr); }
      km.W = w; km.H = h; if (!km.fitted && w > 20) { km.fit(true); km.fitted = true; } km.dirty = true;
    }
    km.fit = function (initial) {
      const w = km.W || 400, h = km.H || 300;
      if (initial) { // start readable: zoom to the research in hand, not to the whole web
        const s = Math.max(0.62, Math.min(1.0, w / 560)); km.scale = s;
        let focus = null; const S = km.S;
        if (S && S.active.length) focus = S.active[0].id; else if (S) { for (const id of D.NODE_IDS) if (S.know[id].u === 0 && R.canResearch(S, id).ok) { focus = id; break; } }
        const p = focus ? pos[focus] : { x: WORLD.w / 2, y: WORLD.h / 2 };
        km.ox = w / 2 - p.x * s; km.oy = h / 2 - p.y * s; clampPan(); return;
      }
      const s = Math.max(0.28, Math.min(1.3, Math.min(w / WORLD.w, h / WORLD.h))); km.scale = s; km.ox = (w - WORLD.w * s) / 2; km.oy = (h - WORLD.h * s) / 2; km.dirty = true;
    };
    function clampPan() { const s = km.scale, w = km.W, h = km.H; km.ox = Math.min(w * 0.6, Math.max(w * 0.4 - WORLD.w * s, km.ox)); km.oy = Math.min(h * 0.6, Math.max(h * 0.4 - WORLD.h * s, km.oy)); }
    km.zoom = function (f, cx, cy) {
      cx = cx == null ? km.W / 2 : cx; cy = cy == null ? km.H / 2 : cy; const s0 = km.scale, s1 = Math.max(0.28, Math.min(2.2, s0 * f));
      km.ox = cx - (cx - km.ox) * s1 / s0; km.oy = cy - (cy - km.oy) * s1 / s0; km.scale = s1; clampPan(); km.dirty = true;
    };
    km.center = function (id) { const p = pos[id]; if (!p) return; km.ox = km.W / 2 - p.x * km.scale; km.oy = km.H / 2 - p.y * km.scale; clampPan(); km.dirty = true; };
    km.setState = function (S) { km.S = S; km.dirty = true; };
    km.select = function (id, center) { km.sel = id; if (center && id) { const p = pos[id], s = km.scale, sx = p.x * s + km.ox, sy = p.y * s + km.oy; if (sx < 40 || sx > km.W - 40 || sy < 40 || sy > km.H - 60) km.center(id); } km.dirty = true; };
    function nodeAt(px, py) {
      const x = (px - km.ox) / km.scale, y = (py - km.oy) / km.scale; let best = null, bd = (NR + 6) * (NR + 6);
      for (const id of D.NODE_IDS) { const p = pos[id], d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < bd) { bd = d; best = id; } }
      return best;
    }
    function wrap(name, n) { const w = name.split(' '), out = []; let cur = ''; for (const t of w) { if ((cur + ' ' + t).trim().length > n && cur) { out.push(cur); cur = t; } else cur = (cur + ' ' + t).trim(); } if (cur) out.push(cur); return out.slice(0, 3); }
    km.draw = function () {
      const S = km.S; if (!S || !km.W) return; km.dirty = false;
      ctx.setTransform(km.dpr, 0, 0, km.dpr, 0, 0); ctx.fillStyle = '#0a0b0b'; ctx.fillRect(0, 0, km.W, km.H);
      ctx.save(); ctx.translate(km.ox, km.oy); ctx.scale(km.scale, km.scale);
      const sc = km.scale, showAll = sc >= 0.78;
      // domain bands
      bands.forEach((b, i) => { ctx.fillStyle = i % 2 ? 'rgba(27,30,32,0.55)' : 'rgba(17,19,20,0.55)'; ctx.fillRect(0, b.y, WORLD.w, b.h); ctx.fillStyle = '#25292c'; ctx.fillRect(0, b.y, WORLD.w, 1 / sc);
        ctx.font = '800 15px "Big Shoulders Stencil", "Barlow Semi Condensed", sans-serif'; ctx.fillStyle = '#9ba5a9'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        const lines = wrap(b.name.toUpperCase(), 14); lines.forEach((t, j) => ctx.fillText(t, 12, b.y + b.h / 2 + (j - (lines.length - 1) / 2) * 17)); });
      // edges
      const selReq = km.sel ? D.NODE[km.sel].req : [], selNext = km.sel ? D.NODES.filter((n) => n.req.indexOf(km.sel) >= 0).map((n) => n.id) : [];
      ctx.lineWidth = 1.6; D.NODES.forEach((n) => { const b = pos[n.id]; n.req.forEach((r) => { const a = pos[r]; const hi = (km.sel === n.id) || (km.sel === r); const met = S.know[r].u >= 1;
        ctx.strokeStyle = hi ? 'rgba(243,199,100,0.95)' : met ? 'rgba(155,165,169,0.55)' : 'rgba(86,96,101,0.38)'; ctx.setLineDash(met ? [] : [4, 4]); ctx.lineWidth = hi ? 2.4 : 1.6;
        ctx.beginPath(); const x1 = a.x + NR, y1 = a.y, x2 = b.x - NR, y2 = b.y, mx = (x1 + x2) / 2; ctx.moveTo(x1, y1); ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2); ctx.stroke(); }); });
      ctx.setLineDash([]);
      // nodes
      for (const id of D.NODE_IDS) {
        const n = D.NODE[id], p = pos[id], k = S.know[id], u = k.u, can = R.canResearch(S, id).ok, act = S.active.find((a) => a.id === id);
        ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, NR, 0, Math.PI * 2); ctx.fillStyle = '#111314'; ctx.fill(); ctx.clip();
        if (u > 0) { const hgt = 2 * NR * (u / 4); ctx.fillStyle = LEVEL_FILL[u]; ctx.fillRect(p.x - NR, p.y + NR - hgt, 2 * NR, hgt); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(p.x - NR, p.y + NR - hgt, 2 * NR, 1.5); }
        ctx.restore();
        ctx.lineWidth = act ? 3.2 : 2; ctx.setLineDash(!can && u === 0 ? [3, 3] : []);
        ctx.strokeStyle = act ? '#e3a52c' : u >= 4 ? '#62c795' : can ? '#c5c9c4' : u > 0 ? '#566065' : '#32383b';
        ctx.beginPath(); ctx.arc(p.x, p.y, NR, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (u < 4 && k.p > 0) { const cost = R.nodeCost(S, id); ctx.strokeStyle = '#f3c764'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.arc(p.x, p.y, NR + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k.p / cost)); ctx.stroke(); }
        // level numeral
        ctx.font = '800 15px "Big Shoulders Stencil", "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = u >= 2 ? '#17191a' : u === 1 ? '#ebe8dc' : can ? '#9ba5a9' : '#566065'; ctx.fillText(u ? String(u) : '', p.x, p.y + 1);
        if (shipNodes[id]) { ctx.fillStyle = u >= 1 ? '#ebe8dc' : '#9ba5a9'; ctx.beginPath(); const bx = p.x + NR * 0.78, by = p.y - NR * 0.78; ctx.moveTo(bx, by - 5); ctx.lineTo(bx + 5, by); ctx.lineTo(bx, by + 5); ctx.lineTo(bx - 5, by); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#0a0b0b'; ctx.lineWidth = 1.5; ctx.stroke(); }
        if (km.sel === id) { ctx.strokeStyle = '#ffe2a3'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, NR + 8, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
        if (km.hover === id) { ctx.strokeStyle = 'rgba(235,232,220,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, NR + 3, 0, Math.PI * 2); ctx.stroke(); }
        if (showAll || km.sel === id || km.hover === id || act) {
          ctx.font = '600 11.5px "Barlow Semi Condensed", Arial Narrow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const lines = wrap(n.name, 13);
          lines.forEach((t, j) => { ctx.lineWidth = 3.5; ctx.strokeStyle = '#0a0b0b'; ctx.strokeText(t, p.x, p.y + NR + 5 + j * 12.5); ctx.fillStyle = u > 0 || can ? '#ebe8dc' : '#737c80'; ctx.fillText(t, p.x, p.y + NR + 5 + j * 12.5); });
        }
      }
      ctx.restore();
    };
    km.tipFor = function (id) {
      const S = km.S, n = D.NODE[id], k = S.know[id]; const c = R.canResearch(S, id);
      let t = n.name + '\n' + D.UNDERSTANDING[k.u] + ' (' + k.u + ' of 4)';
      if (k.u < 4) t += '\nNext level: ' + Math.round(k.p) + ' of ' + R.nodeCost(S, id) + ' KP'; if (!c.ok && k.u < 4) t += '\n' + c.why; if (k.rushed) t += '\nRushed ' + k.rushed + ' level(s): less trustworthy';
      if (shipNodes[id]) t += '\nThe Ark depends on this'; return t;
    };
    /* pointer */
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); const r = canvas.getBoundingClientRect(); drag = { x: e.clientX, y: e.clientY, ox: km.ox, oy: km.oy, moved: false, px: e.clientX - r.left, py: e.clientY - r.top }; canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; if (drag.moved) { km.ox = drag.ox + dx; km.oy = drag.oy + dy; clampPan(); km.dirty = true; window.Shell.hideTip(); return; } }
      const id = nodeAt(px, py); if (id !== km.hover) { km.hover = id; km.dirty = true; }
      canvas.style.cursor = id ? 'pointer' : 'grab'; if (id) window.Shell.showTip(km.tipFor(id), e.clientX, e.clientY); else window.Shell.hideTip();
    });
    canvas.addEventListener('pointerup', (e) => { canvas.style.cursor = km.hover ? 'pointer' : 'grab'; if (drag && !drag.moved) { const id = nodeAt(drag.px, drag.py); const now = performance.now(); if (id) { km.select(id); if (km.onSelect) km.onSelect(id); if (lastClick.id === id && now - lastClick.t < 380 && km.onToggle) km.onToggle(id); lastClick = { id, t: now }; } } drag = null; });
    canvas.addEventListener('pointerleave', () => { km.hover = null; km.dirty = true; window.Shell.hideTip(); });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); km.zoom(e.deltaY > 0 ? 0.9 : 1.1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (dirs[e.key]) { e.preventDefault(); const cur = km.sel || D.NODE_IDS[0]; if (!km.sel) { km.select(cur, true); if (km.onSelect) km.onSelect(cur); return; }
        const [dx, dy] = dirs[e.key], p = pos[cur]; let best = null, bs = 1e9;
        for (const id of D.NODE_IDS) { if (id === cur) continue; const q = pos[id], vx = q.x - p.x, vy = q.y - p.y, along = vx * dx + vy * dy; if (along <= 4) continue; const across = Math.abs(vx * dy - vy * dx); const sc = along + across * 2.2; if (sc < bs) { bs = sc; best = id; } }
        if (best) { km.select(best, true); if (km.onSelect) km.onSelect(best); } }
      else if ((e.key === 'Enter' || e.key === ' ') && km.sel) { e.preventDefault(); if (km.onToggle) km.onToggle(km.sel); }
      else if (e.key === '+' || e.key === '=') km.zoom(1.2); else if (e.key === '-') km.zoom(1 / 1.2); else if (e.key === 'f' || e.key === 'F') km.fit();
    });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(canvas);
    window.addEventListener('resize', resize);
    km.resize = resize; km.pos = pos;
    (function loop() { if (km.dirty && !host.hidden) km.draw(); requestAnimationFrame(loop); })();
    return km;
  }
  window.ExodusKMap = { create, pos, WORLD, shipNodes };
})();
