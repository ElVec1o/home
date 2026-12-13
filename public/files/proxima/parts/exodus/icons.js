/* PROXIMA I: EXODUS. Drawn signs for the map and the plates: solid shapes on a 24 grid, drawn with canvas paths in one colour.
   No glyphs and no emoji (studio rule). Icons.draw(ctx, name, x, y, size, colour) draws centred at x, y. */
(function (root) {
  'use strict';
  const P = {};
  const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
  const rect = (c, x, y, w, h) => c.fillRect(x, y, w, h);
  const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); };
  // every icon is drawn in a box from -12 to 12
  P.mine = (c) => { poly(c, [[-9, 11], [-7, 11], [0, -3], [7, 11], [9, 11], [0, -8]]); rect(c, -1.2, -9, 2.4, 8); circ(c, 0, -9.5, 3); rect(c, -11, 10, 22, 2.2); poly(c, [[3, 10], [9, 4], [12, 10]]); };
  P.farm = (c) => { rect(c, -11, 2, 22, 2.4); rect(c, -11, 7, 22, 2.4); poly(c, [[0, 0], [-5, -8], [0, -5]]); poly(c, [[0, 0], [5, -10], [1, -4]]); rect(c, -0.8, -4, 1.6, 6); };
  P.lab = (c) => { poly(c, [[-3, -11], [3, -11], [3, -4], [9, 8], [9, 11], [-9, 11], [-9, 8], [-3, -4]]); c.save(); c.globalCompositeOperation = 'destination-out'; circ(c, -1, 6, 1.8); circ(c, 3, 3, 1.2); c.restore(); rect(c, -5, -12, 10, 2); };
  P.reactor = (c) => { c.beginPath(); c.moveTo(-9, 11); c.bezierCurveTo(-4, 4, -4, -2, -6, -8); c.lineTo(6, -8); c.bezierCurveTo(4, -2, 4, 4, 9, 11); c.closePath(); c.fill(); circ(c, 0, -11, 2.6); circ(c, 5, -10.5, 2); rect(c, -11, 10, 22, 2); };
  P.bunker = (c) => { c.beginPath(); c.moveTo(-11, 10); c.bezierCurveTo(-11, -9, 11, -9, 11, 10); c.closePath(); c.fill(); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -2.5, 2, 5, 8); c.restore(); rect(c, -12, 10, 24, 2); };
  P.pad = (c) => { c.beginPath(); c.ellipse(-2, -2, 3.2, 9, 0, 0, 6.2832); c.fill(); poly(c, [[-5, 5], [-8, 11], [-3, 8]]); poly(c, [[1, 5], [4, 11], [-1, 8]]); rect(c, 5, -9, 2.2, 20); rect(c, 1.5, -6, 4, 1.8); rect(c, 1.5, 0, 4, 1.8); rect(c, -11, 10.5, 22, 2); };
  P.seedvault = (c) => { rect(c, -10, -1, 20, 12); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -6, 3, 12, 2); c.restore(); poly(c, [[0, -2], [-5, -8], [0, -10]]); poly(c, [[0, -2], [5, -11], [1, -8]]); };
  P.depot = (c) => { rect(c, -10, 0, 20, 11); poly(c, [[-12, 1], [0, -9], [12, 1]]); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -1.4, 3.5, 2.8, 7.5); rect(c, -5.5, 4.5, 8, 1.6); rect(c, -5.5, 7.5, 8, 1.6); c.restore(); rect(c, -1.4, -3, 2.8, 7); rect(c, -3.5, -1.2, 7, 2.8); };
  P.archive = (c) => { rect(c, -10, 5, 20, 5); rect(c, -8, -1, 17, 5); rect(c, -9, -7, 15, 5); poly(c, [[-10, -9], [-7, -11], [-6, -9]]); };
  P.envoy = (c) => { rect(c, -9, -3, 18, 13); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -9, 2, 18, 1.4); c.restore(); rect(c, -4, -8, 8, 3); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -2.4, -6.4, 4.8, 1.6); c.restore(); rect(c, -1.4, 0.5, 2.8, 3.6); };
  P.engineer = (c) => { c.beginPath(); c.moveTo(-9, 4); c.bezierCurveTo(-9, -9, 9, -9, 9, 4); c.closePath(); c.fill(); rect(c, -12, 4, 24, 3.5); rect(c, -1.6, -9, 3.2, 8); rect(c, -6, 9, 12, 2); };
  P.convoy = (c) => { rect(c, -12, -6, 14, 11); poly(c, [[3, -3], [8, -3], [12, 2], [12, 5], [3, 5]]); circ(c, -6, 7, 3); circ(c, 7, 7, 3); c.save(); c.globalCompositeOperation = 'destination-out'; circ(c, -6, 7, 1.2); circ(c, 7, 7, 1.2); c.restore(); };
  P.city = (c) => { rect(c, -10, -2, 7, 13); rect(c, -2, -9, 7, 20); rect(c, 6, 2, 5, 9); c.save(); c.globalCompositeOperation = 'destination-out'; for (const [x, y] of [[-8.5, 1], [-8.5, 5], [-0.5, -6], [-0.5, -1], [-0.5, 4], [1.5, -6], [1.5, -1], [1.5, 4]]) rect(c, x, y, 1.3, 1.9); c.restore(); };
  P.capital = (c) => { poly(c, [[0, -11], [3, -4], [11, -4], [5, 1], [7, 9], [0, 4], [-7, 9], [-5, 1], [-11, -4], [-3, -4]]); };
  P.yard = (c) => { c.save(); c.lineWidth = 2.4; c.strokeStyle = c.fillStyle; c.beginPath(); c.arc(0, 0, 8, 0, 6.2832); c.stroke(); c.restore(); rect(c, -1.2, -12, 2.4, 24); rect(c, -12, -1.2, 24, 2.4); circ(c, 0, 0, 3); };
  P.star = P.capital;
  P.cross = (c) => { poly(c, [[-9, -6], [-6, -9], [0, -3], [6, -9], [9, -6], [3, 0], [9, 6], [6, 9], [0, 3], [-6, 9], [-9, 6], [-3, 0]]); };
  P.warn = (c) => { poly(c, [[0, -11], [11, 9], [-11, 9]]); c.save(); c.globalCompositeOperation = 'destination-out'; rect(c, -1.2, -3, 2.4, 7); circ(c, 0, 6.6, 1.4); c.restore(); };
  P.flask = P.lab;
  P.power = (c) => { poly(c, [[2, -12], [-7, 2], [-1, 2], [-3, 12], [7, -3], [1, -3]]); };
  P.food = (c) => { poly(c, [[0, 0], [-6, -9], [0, -7]]); poly(c, [[0, 0], [6, -11], [1, -6]]); rect(c, -1, -5, 2, 15); poly(c, [[-9, 4], [-1, 6], [-9, 10]]); poly(c, [[9, 4], [1, 6], [9, 10]]); };
  P.people = (c) => { circ(c, -5, -5, 3.6); poly(c, [[-11, 10], [-10, 0], [0, 0], [1, 10]]); circ(c, 5, -4, 3.2); poly(c, [[2, 10], [3, 1], [11, 1], [12, 10]]); };
  P.clock = (c) => { c.save(); c.lineWidth = 2.2; c.strokeStyle = c.fillStyle; c.beginPath(); c.arc(0, 0, 9.5, 0, 6.2832); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -6); c.moveTo(0, 0); c.lineTo(5, 3); c.stroke(); c.restore(); };
  P.rocket = (c) => { c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(7, -6, 6, 4, 4, 8); c.lineTo(-4, 8); c.bezierCurveTo(-6, 4, -7, -6, 0, -12); c.fill(); poly(c, [[-4, 3], [-9, 11], [-4, 8]]); poly(c, [[4, 3], [9, 11], [4, 8]]); };
  P.book = (c) => { poly(c, [[-11, -8], [0, -6], [11, -8], [11, 8], [0, 6], [-11, 8]]); };
  P.ark = (c) => { rect(c, -12, -2, 24, 4); rect(c, -8, -6, 6, 12); rect(c, 2, -5, 5, 10); poly(c, [[7, -3], [12, 0], [7, 3]]); };

  function draw(ctx, name, x, y, size, colour) {
    const f = P[name]; if (!f) return;
    ctx.save(); ctx.translate(x, y); const s = size / 24; ctx.scale(s, s); ctx.fillStyle = colour || '#e6ebf5'; ctx.strokeStyle = colour || '#e6ebf5'; f(ctx); ctx.restore();
  }
  /* a small canvas for the plates and lists */
  function canvas(name, px, colour, bg) {
    const c = document.createElement('canvas'); const d = Math.min(window.devicePixelRatio || 1, 2); c.width = c.height = Math.round(px * d); c.style.width = c.style.height = px + 'px';
    const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
    g.scale(d, d); draw(g, name, px / 2, px / 2, px * 0.78, colour); return c;
  }
  root.Icons = { draw, canvas, names: Object.keys(P) };
})(typeof window !== 'undefined' ? window : globalThis);
