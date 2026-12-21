/* PROXIMA I: EXODUS. The Knowledge Map, full screen: nine domains as columns, a node is a plate with four lamps (Theory, Prototype, Industrial, Mastered),
   a fill for Knowledge Points and a tag when it waits for use or for a lab. Tap or click to read, the button or Enter researches. Reads state; calls setResearch.
   ROUND 2: plates are big enough for a finger at 720 x 420; the map opens at a readable size on one domain (a strip of domain chips jumps between them);
   links inside a domain are thin elbows, links across domains are NOT drawn as lines: a coloured tab on the plate names the source domain, and the chain
   of the selected node is lit end to end. Two fingers pinch and drag; one finger drags. */
(function (root) {
  'use strict';
  const D = root.ExodusData, R = root.ExodusRules;
  const K = { cv: null, S: null, sel: null, view: { x: 0, y: 0, s: 1 }, pos: {}, w: 0, h: 0, open: false, onChange: null, dirty: true };
  // TUNING: plate size in map units, and the smallest scale at which a plate is still readable and fingertip-sized
  const COLW = 176, ROWH = 84, NW = 164, NH = 62, HEAD = 66, READ = 0.82;
  const COLS = D.DOMAINS.map((d) => d.id), hue = [28, 205, 150, 330, 60, 265, 105, 8, 185];
  const dom = (id) => COLS.indexOf(D.NODE[id].domain);
  const depth = {}; const dep = (id) => depth[id] != null ? depth[id] : (depth[id] = 1 + Math.max(0, ...D.NODE[id].req.map(dep)));
  D.NODES.forEach((n) => dep(n.id));
  const rowsUsed = {};
  D.NODES.slice().sort((a, b) => depth[a.id] - depth[b.id]).forEach((n) => { const c = COLS.indexOf(n.domain); let r = depth[n.id] - 1; while (rowsUsed[c + ':' + r]) r++; rowsUsed[c + ':' + r] = 1; K.pos[n.id] = { x: c * COLW + 20, y: HEAD + r * ROWH, c, r }; });
  const maxX = COLS.length * COLW + 20, maxY = HEAD + (Math.max(...Object.values(K.pos).map((p) => p.r)) + 1) * ROWH + 16;
  const kids = {}; D.NODES.forEach((n) => n.req.forEach((r) => { (kids[r] = kids[r] || []).push(n.id); }));
  function closure(id, next, set) { set = set || new Set(); for (const q of next(id) || []) if (!set.has(q)) { set.add(q); closure(q, next, set); } return set; }

  K.init = function (cv) {
    K.cv = cv;
    const pts = new Map(); let drag = null, pinch = null, was = false;
    const two = () => { const a = [...pts.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
    cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0, touch: e.pointerType === 'touch' }; else if (pts.size === 2) { pinch = two(); was = true; if (drag) drag.moved = 999; } });
    cv.addEventListener('pointermove', (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinch) { const r = cv.getBoundingClientRect(), n = two(); K.view.x += n.x - pinch.x; K.view.y += n.y - pinch.y; K.zoom(n.d / pinch.d, n.x - r.left, n.y - r.top); pinch = n; return; }
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > (drag.touch ? 10 : 5)) { K.view.x += dx; K.view.y += dy; K.clamp(); K.dirty = true; }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size === 0) { if (drag && drag.moved < (drag.touch ? 12 : 6) && !was && e.type === 'pointerup') { const r = cv.getBoundingClientRect(); K.click(e.clientX - r.left, e.clientY - r.top); } drag = null; was = false; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); K.zoom(Math.max(0.8, Math.min(1.25, Math.exp(-dy * (e.ctrlKey ? 0.011 : 0.0016)))), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    cv.addEventListener('keydown', (e) => {
      const k = e.key; if (k === 'Escape') return;
      if (k === '+' || k === '=') K.zoom(1.15); else if (k === '-') K.zoom(0.87); else if (k === 'f' || k === 'F') K.fit();
      else if (k === 'Enter' && K.sel) K.toggle(K.sel);
      else if (/^Arrow/.test(k)) { e.preventDefault(); const cur = K.sel ? K.pos[K.sel] : null; if (!cur) { K.select(D.NODES[0].id); return; } const dc = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, dr = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0; let best = null, bd = 1e9; for (const n of D.NODES) { const p = K.pos[n.id]; if (n.id === K.sel) continue; const ddx = p.c - cur.c, ddy = p.r - cur.r; if ((dc && Math.sign(ddx) !== dc) || (dr && Math.sign(ddy) !== dr)) continue; const d = (dc ? Math.abs(ddx) * 3 + Math.abs(ddy) : Math.abs(ddy) * 3 + Math.abs(ddx)); if (d < bd) { bd = d; best = n.id; } } if (best) { K.select(best); K.reveal(best); } }
    });
    // domain chips (HTML, fingertip sized): jump to a column
    const strip = document.getElementById('k-doms');
    if (strip && !strip.children.length) D.DOMAINS.forEach((d, i) => { const b = document.createElement('button'); b.textContent = d.name.replace(/ \(.*/, '').replace(' and governance', '').replace(' and energy', ''); b.dataset.dom = d.id; b.style.setProperty('--dh', hue[i]); b.onclick = () => K.focusDomain(d.id); strip.appendChild(b); });
  };
  K.resize = function () { const cv = K.cv; const dpr = Math.min(devicePixelRatio || 1, 2); const w = cv.clientWidth, h = cv.clientHeight; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); K.w = w; K.h = h; K.dpr = dpr; K.dirty = true; };
  const fitScale = () => Math.min(K.w / maxX, K.h / maxY);
  K.fit = function (readable) { const f = fitScale(); K.view.s = readable ? Math.max(f, READ) : f; K.view.x = (K.w - maxX * K.view.s) / 2; K.view.y = 6; if (readable) { K.view.x = 8; } K.clamp(); K.dirty = true; };
  K.focusDomain = function (id) {
    const i = COLS.indexOf(id); if (i < 0) return; if (K.view.s < READ * 0.9) K.view.s = Math.max(fitScale(), READ);
    K.view.x = 10 - (i * COLW + 10) * K.view.s; K.view.y = 6; K.clamp(); K.dirty = true;
    document.querySelectorAll('#k-doms button').forEach((b) => b.classList.toggle('on', b.dataset.dom === id));
  };
  K.reveal = function (id) {                      // scroll just enough to bring a node into view
    const p = K.pos[id], v = K.view, x = p.x * v.s + v.x, y = p.y * v.s + v.y, w = NW * v.s, h = NH * v.s;
    if (x < 8) v.x += 8 - x; else if (x + w > K.w - 8) v.x -= x + w - K.w + 8; if (y < 8) v.y += 8 - y; else if (y + h > K.h - 8) v.y -= y + h - K.h + 8; K.clamp(); K.dirty = true;
  };
  K.clamp = function () { const v = K.view; v.x = Math.max(K.w - maxX * v.s - 40, Math.min(40, v.x)); v.y = Math.max(K.h - maxY * v.s - 40, Math.min(40, v.y)); if (maxX * v.s < K.w) v.x = (K.w - maxX * v.s) / 2; if (maxY * v.s < K.h) v.y = 6; };
  K.zoom = function (f, px, py) { const v = K.view; px = px == null ? K.w / 2 : px; py = py == null ? K.h / 2 : py; const ns = Math.max(fitScale() * 0.95, Math.min(2.4, v.s * f)), k = ns / v.s; v.x = px - (px - v.x) * k; v.y = py - (py - v.y) * k; v.s = ns; K.clamp(); K.dirty = true; };
  K.nodeAt = function (px, py) { const v = K.view; const x = (px - v.x) / v.s, y = (py - v.y) / v.s; for (const n of D.NODES) { const p = K.pos[n.id]; if (x >= p.x - 3 && x <= p.x + NW + 3 && y >= p.y - 3 && y <= p.y + NH + 3) return n.id; } return null; };
  K.click = function (px, py) { const id = K.nodeAt(px, py); if (id) K.select(id); };
  K.select = function (id) { K.sel = id; K.dirty = true; K.onChange && K.onChange(id); };
  K.toggle = function (id) { const S = K.S; const on = S.active.indexOf(id) < 0; const ok = R.setResearch(S, id, on); K.dirty = true; K.onChange && K.onChange(id); return ok; };

  function status(S, id) {
    const k = S.know[id], bl = R.nodeBlockers(S, id), act = S.active.indexOf(id) >= 0, cost = R.nodeCost(S, id);
    if (k.lvl >= 4) return 'done'; if (act && bl.length) return 'paused'; if (act) return k.kp >= cost && k.use < R.USE_NEED[Math.min(3, k.lvl)] ? 'use' : 'active'; if (bl.length) return k.lvl > 0 ? 'blocked' : 'locked'; return 'ready';      // P1-10: a switched-on or started node whose prerequisite or laboratory is missing is PAUSED, not 'next'
  }
  K.status = status;

  function wrap(c, text, maxW, lines) {                      // up to two lines
    const words = text.split(' '), out = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
    out.push(cur); return out.slice(0, lines || 2);
  }
  K.draw = function (S, t) {
    K.S = S; const cv = K.cv, c = cv.getContext('2d'), v = K.view; if (!K.w) K.resize();
    c.setTransform(K.dpr, 0, 0, K.dpr, 0, 0); c.fillStyle = '#06070d'; c.fillRect(0, 0, K.w, K.h);
    c.save(); c.translate(v.x, v.y); c.scale(v.s, v.s);
    const sel = K.sel, anc = sel ? closure(sel, (i) => D.NODE[i].req) : new Set(), dec = sel ? closure(sel, (i) => kids[i]) : new Set();
    // columns: a drafting sheet with a header band
    D.DOMAINS.forEach((d, i) => {
      const x = i * COLW + 10; c.fillStyle = i % 2 ? 'rgba(255,255,255,0.014)' : 'rgba(255,255,255,0.034)'; c.fillRect(x, 0, COLW - 4, maxY);
      c.fillStyle = 'hsl(' + hue[i] + ',38%,20%)'; c.fillRect(x, 6, COLW - 4, 46);      // contrast round: lightness 34 percent gave white-on-olive 3.8:1 and the red 'needs a lab' line 2:1; 20 percent keeps every hue above 4.5:1 c.fillStyle = '#06070d'; c.fillRect(x, 6, 5, 46);
      c.fillStyle = '#e6ebf5'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.letterSpacing = '0.8px';
      let dfs = 15; do { c.font = '700 ' + dfs + 'px "Source Serif Pro", Georgia, serif'; dfs -= 0.5; } while (dfs > 10 && c.measureText(d.name.toUpperCase()).width > COLW - 26);     // the serif capitals are wide: shrink to fit instead of squeezing the glyphs
      c.fillText(d.name.toUpperCase(), x + 13, 22, COLW - 26); c.letterSpacing = '0px';
      const lab = D.LAB_KINDS[D.DOMAIN_LAB[d.id]], have = R.labsOf(S, D.DOMAIN_LAB[d.id]).length;
      c.font = '600 11.5px "Source Sans Pro", "Segoe UI", sans-serif'; c.fillStyle = have ? '#8fe0b3' : '#ffa090'; c.fillText(have ? lab.name + ' x' + have : 'needs ' + lab.name, x + 13, 40, COLW - 26);
    });
    // links within a domain: thin elbows. Links across domains are shown by the tab on the plate, and by the lit chain of the selected node.
    const link = (a, b, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); const ax = a.x + NW / 2, ay = a.y + NH, bx = b.x + NW / 2, by = b.y, my = (ay + by) / 2; c.moveTo(ax, ay); c.lineTo(ax, my); c.lineTo(bx, my); c.lineTo(bx, by); c.stroke(); };
    for (const n of D.NODES) for (const r of n.req) { const a = K.pos[r], b = K.pos[n.id]; if (a.c !== b.c) continue; link(a, b, S.know[r].lvl >= 1 ? 'rgba(197,201,196,0.34)' : 'rgba(86,96,101,0.34)', 1.4); }
    if (sel) {                                                // the chain of the selected node, across domains too, drawn as straight lamps-lit lines
      const lit = (a, b, col) => { const pa = K.pos[a], pb = K.pos[b]; c.strokeStyle = col; c.lineWidth = 2.6; c.setLineDash(pa.c === pb.c ? [] : [7, 5]); c.beginPath(); c.moveTo(pa.x + NW / 2, pa.y + NH); c.lineTo(pa.x + NW / 2, pa.y + NH + 6); c.lineTo(pb.x + NW / 2, pb.y - 6); c.lineTo(pb.x + NW / 2, pb.y); c.stroke(); c.setLineDash([]); };
      for (const n of D.NODES) for (const r of n.req) { if ((n.id === sel || anc.has(n.id)) && (r === sel || anc.has(r))) lit(r, n.id, 'rgba(142,230,255,0.95)'); else if ((r === sel || dec.has(r)) && (n.id === sel || dec.has(n.id)) && K.pos[r].c === K.pos[n.id].c) lit(r, n.id, 'rgba(130,230,185,0.75)'); }
    }
    // nodes
    for (const n of D.NODES) {
      const p = K.pos[n.id], k = S.know[n.id], st = status(S, n.id), isSel = sel === n.id, cost = R.nodeCost(S, n.id), need = R.USE_NEED[Math.min(3, k.lvl)];
      const x = p.x, y = p.y, hu = hue[p.c], inChain = sel && (anc.has(n.id) || dec.has(n.id));
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x + 2, y + 3, NW, NH);
      c.fillStyle = st === 'locked' ? '#10131f' : st === 'done' ? '#222840' : '#181c2b'; c.fillRect(x, y, NW, NH);
      if (k.lvl > 0 && k.lvl < 4) { c.fillStyle = 'hsla(' + hu + ',45%,45%,0.22)'; c.fillRect(x, y, NW * k.lvl / 4, NH); }
      if (st === 'done') { c.fillStyle = 'hsla(' + hu + ',45%,50%,0.35)'; c.fillRect(x, y, NW, NH); }
      c.fillStyle = '#06070d'; c.fillRect(x + 7, y + NH - 10, NW - 14, 5); const f = Math.min(1, k.kp / cost); c.fillStyle = st === 'use' ? '#ff8a3c' : st === 'active' ? '#3fe08f' : '#98a2bd'; c.fillRect(x + 7, y + NH - 10, (NW - 14) * (k.lvl >= 4 ? 1 : f), 5);
      c.strokeStyle = isSel ? '#8ee6ff' : inChain ? (anc.has(n.id) ? 'rgba(142,230,255,0.7)' : 'rgba(130,230,185,0.6)') : st === 'active' ? '#3fe08f' : st === 'use' ? '#ff8a3c' : st === 'locked' ? '#222840' : '#4a5578';
      c.lineWidth = isSel ? 3.5 : inChain || st === 'active' || st === 'use' ? 2.2 : 1.3; c.strokeRect(x, y, NW, NH);
      c.fillStyle = st === 'locked' ? '#a3abc4' : '#e6ebf5'; c.font = '700 14.5px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top';
      let lines = wrap(c, n.name, NW - 20, 2); if (lines.length > 1) { c.font = '700 12.5px "Source Sans Pro", "Segoe UI", sans-serif'; lines = wrap(c, n.name, NW - 20, 2); }     // two lines must stay clear of the level squares
      lines.forEach((l, i) => c.fillText(l, x + 9, y + 6 + i * (lines.length > 1 ? 13 : 15)));
      const ly = y + NH - 26;
      for (let i = 0; i < 4; i++) { c.fillStyle = i < k.lvl ? '#8ee6ff' : '#06070d'; c.fillRect(x + 9 + i * 13, ly, 10, 8); c.strokeStyle = '#3a4246'; c.lineWidth = 1; c.strokeRect(x + 9 + i * 13, ly, 10, 8); }
      c.font = '700 12px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillStyle = st === 'use' ? '#ff8a3c' : st === 'active' ? '#3fe08f' : st === 'blocked' ? '#ffb15c' : '#b4bdd6';
      const tag = st === 'done' ? 'MASTERED' : st === 'use' ? 'WAITS FOR USE ' + Math.floor(k.use) + '/' + need : st === 'active' ? 'RESEARCHING' : st === 'paused' ? 'PAUSED' : st === 'blocked' ? (S.d.labs > 0 ? 'BLOCKED' : 'NEEDS A LAB') : st === 'locked' ? 'LOCKED' : k.lvl ? 'NEXT ' + D.UNDERSTANDING[k.lvl + 1].toUpperCase() : ''; c.fillText(tag, x + NW - 8, ly - 1);
      // cross-domain prerequisites: one small tab per source domain, in the source's colour, at the plate's top edge
      const cross = n.req.filter((r) => K.pos[r].c !== p.c); cross.forEach((r, i) => { const rp = K.pos[r], met = S.know[r].lvl >= 1; c.fillStyle = 'hsl(' + hue[rp.c] + ',45%,' + (met ? 52 : 30) + '%)'; c.fillRect(x + NW - 22 - i * 20, y - 7, 18, 7); c.fillStyle = '#06070d'; if (!met) c.fillRect(x + NW - 22 - i * 20 + 6, y - 5, 6, 3); });
    }
    c.restore();
    K.dirty = false;
  };
  root.KMap = K;
})(typeof window !== 'undefined' ? window : globalThis);
