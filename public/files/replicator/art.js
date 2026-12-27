/* All pictures are drawn here by code: worlds, ships and the title scene. */
(function () {
  'use strict';
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hash = t => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483000, 7) + 1;
  const mix = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

  /* a lit ball with its own surface; the sun is to the left */
  function planet(g, w, x, y, r) {
    const q = rnd(hash(w.id));
    if (w.rings) ring(g, x, y, r, Math.PI, Math.PI * 2);
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.fillStyle = w.col; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (w.gas) {
      for (let i = 0; i < 9; i++) { g.fillStyle = mix(w.col, q() * 0.5 - 0.25); const h = r * (0.08 + q() * 0.22); g.beginPath(); g.ellipse(x, y - r + q() * r * 2, r * 1.3, h / 2, -0.08, 0, 7); g.fill(); }
    } else {
      for (let i = 0; i < 26; i++) {
        const a = q() * 7, d = Math.sqrt(q()) * r * 0.95, cr = r * (0.04 + q() * q() * 0.3), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        g.fillStyle = mix(w.col, q() < 0.5 ? -0.28 : 0.18); g.globalAlpha = 0.55; g.beginPath(); g.ellipse(px, py, cr * 1.3, cr, a, 0, 7); g.fill(); g.globalAlpha = 1;
      }
    }
    if (w.dead) { const cx = x + r * 0.15, cy = y + r * 0.1; for (const [lw, col] of [[r * 0.07, 'rgba(255,90,30,0.35)'], [r * 0.022, '#ffb060']]) { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; const k = rnd(77); for (let i = 0; i < 7; i++) { let a = i * 0.9 + k() * 0.5, px = cx, py = cy; g.beginPath(); g.moveTo(px, py); for (let n = 0; n < 6; n++) { a += (k() - 0.5) * 1.1; px += Math.cos(a) * r * 0.19; py += Math.sin(a) * r * 0.19; g.lineTo(px, py); } g.stroke(); } } const c = g.createRadialGradient(cx, cy, 0, cx, cy, r * 0.45); c.addColorStop(0, 'rgba(255,210,130,0.9)'); c.addColorStop(1, 'rgba(255,100,30,0)'); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const sh = g.createRadialGradient(x - r * 0.55, y - r * 0.4, r * 0.15, x - r * 0.1, y, r * 1.5);
    sh.addColorStop(0, 'rgba(255,245,225,0.34)'); sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(2,3,10,0.88)');
    g.fillStyle = sh; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
    if (w.rings) ring(g, x, y, r, 0, Math.PI);
  }
  function ring(g, x, y, r, a0, a1) {
    for (const [k, c, lw] of [[1.75, 'rgba(230,205,140,0.75)', 0.2], [1.48, 'rgba(160,140,100,0.7)', 0.16]]) { g.strokeStyle = c; g.lineWidth = r * lw; g.beginPath(); g.ellipse(x, y, r * k, r * k * 0.3, -0.16, a0, a1); g.stroke(); }
  }

  function ship(g, type, x, y, s, ang) {
    g.save(); g.translate(x, y); g.rotate(ang || 0); g.scale(s / 16, s / 16);
    const flame = g.createLinearGradient(-16, 0, -6, 0); flame.addColorStop(0, 'rgba(90,200,255,0)'); flame.addColorStop(1, 'rgba(190,240,255,0.95)');
    g.fillStyle = flame; g.fillRect(-17, -2, 11, 4);
    g.fillStyle = '#dfe7ee';
    if (type === 'probe') { g.beginPath(); g.moveTo(9, 0); g.lineTo(-4, -4); g.lineTo(-4, 4); g.fill(); g.fillStyle = '#e8a23c'; g.fillRect(-3, -9, 3, 18); }
    else if (type === 'hauler') { g.fillRect(-7, -3, 16, 6); g.fillStyle = '#e8a23c'; g.fillRect(-5, -8, 6, 5); g.fillRect(2, -8, 6, 5); g.fillRect(-5, 3, 6, 5); g.fillRect(2, 3, 6, 5); }
    else { g.beginPath(); g.ellipse(1, 0, 10, 6, 0, 0, 7); g.fill(); g.fillStyle = '#e8a23c'; g.beginPath(); g.arc(3, 0, 3, 0, 7); g.fill(); }
    g.restore();
  }

  function stars(g, w, h, seed, n, t) {
    const q = rnd(seed);
    for (let i = 0; i < n; i++) { const x = q() * w, y = q() * h, s = q(), f = 0.6 + 0.4 * Math.sin((t || 0) * (0.3 + s) + s * 40); g.fillStyle = `rgba(220,230,255,${(0.15 + s * s * 0.75) * f})`; g.fillRect(x, y, s > 0.93 ? 2 : 1, s > 0.93 ? 2 : 1); }
  }

  /* title scene: the town on Luna, broken Earth above, the Ark on its pad */
  function title(g, w, h, t) {
    const R = Rules, u = Math.min(w / 100, h / 62);
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#03040b'); sky.addColorStop(0.7, '#0b1024'); sky.addColorStop(1, '#1a1a30'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    stars(g, w, h * 0.8, 11, Math.round(w * h / 2400), t);
    const sun = g.createRadialGradient(-w * 0.05, h * 0.18, 0, -w * 0.05, h * 0.18, w * 0.55); sun.addColorStop(0, 'rgba(255,190,90,0.55)'); sun.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = sun; g.fillRect(0, 0, w, h);
    const tall = h > w, ex = w * (tall ? 0.76 : 0.9), ey = h * (tall ? 0.27 : 0.27), er = u * (tall ? 13 : 8);
    planet(g, R.W('earth'), ex, ey, er);
    const q = rnd(99);
    for (let i = 0; i < 40; i++) { const a = q() * 7 + t * 0.02, d = er * (1.15 + q() * 0.9); g.fillStyle = `rgba(190,160,140,${0.25 + q() * 0.5})`; const sz = u * (0.15 + q() * q() * 0.9); g.fillRect(ex + Math.cos(a) * d, ey + Math.sin(a) * d * 0.4, sz, sz); }
    planet(g, R.W('mars'), w * 0.09, h * (tall ? 0.27 : 0.38), u * 2.2); planet(g, R.W('saturn'), w * (tall ? 0.24 : 0.11), h * (tall ? 0.34 : 0.17), u * 2.6);
    const base = h * 0.8;
    const hill = (y, amp, col, seed) => { const k = rnd(seed); g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 60; x += w / 14) g.lineTo(x, y - k() * amp); g.lineTo(w, h); g.fill(); };
    hill(base - u * 5, u * 8, '#20222f', 5); hill(base, u * 4, '#3a3b46', 8);
    const ground = g.createLinearGradient(0, base, 0, h); ground.addColorStop(0, '#6b6a72'); ground.addColorStop(1, '#1c1c24'); g.fillStyle = ground; g.fillRect(0, base, w, h - base);
    const k = rnd(31); for (let i = 0; i < 50; i++) { const x = k() * w, y = base + k() * (h - base), r = u * (0.3 + k() * k() * 3); g.fillStyle = 'rgba(10,10,18,0.35)'; g.beginPath(); g.ellipse(x, y, r * 1.8, r * 0.45, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(220,215,225,0.18)'; g.fillRect(x - r * 1.4, y + r * 0.35, r * 2.8, 1); }
    const dome = (x, r) => {
      const glow = g.createRadialGradient(x, base, 0, x, base, r * 2); glow.addColorStop(0, 'rgba(255,180,80,0.35)'); glow.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = glow; g.fillRect(x - r * 2, base - r * 2, r * 4, r * 2.4);
      g.fillStyle = '#14202e'; g.beginPath(); g.arc(x, base, r, Math.PI, 0); g.fill();
      for (let i = -3; i <= 3; i++) for (let j = 1; j < 4; j++) { const px = x + i * r * 0.24, py = base - j * r * 0.22; if ((i * r * 0.24) ** 2 + (j * r * 0.22) ** 2 > r * r * 0.7) continue; g.fillStyle = (i * 7 + j * 3 + 40) % 5 ? '#ffcf70' : '#3a5a70'; g.fillRect(px - r * 0.06, py, r * 0.12, r * 0.1); }
      g.strokeStyle = 'rgba(170,220,255,0.55)'; g.lineWidth = Math.max(1, u * 0.25); g.beginPath(); g.arc(x, base, r, Math.PI, 0); g.stroke();
    };
    dome(w * 0.17, u * 8); dome(w * 0.31, u * 4.5); dome(w * 0.055, u * 3.5);
    for (let i = 0; i < 4; i++) { const x = w * 0.4 + i * u * 4.4; g.save(); g.translate(x, base + u * 2); g.fillStyle = '#20406a'; g.beginPath(); g.moveTo(-u * 1.6, -u * 2.6); g.lineTo(u * 1.9, -u * 3.1); g.lineTo(u * 1.6, -u * 0.8); g.lineTo(-u * 1.9, -u * 0.3); g.fill(); g.fillStyle = '#9fb0c0'; g.fillRect(-u * 0.15, -u * 1.2, u * 0.3, u * 1.6); g.restore(); }
    /* the Ark */
    const ax = w * 0.76, ay = base + u * 1.5;
    g.strokeStyle = '#8a8a96'; g.lineWidth = u * 0.4; g.beginPath(); g.moveTo(ax - u * 7, ay); g.lineTo(ax - u * 7, ay - u * 22); g.lineTo(ax - u * 2.6, ay - u * 19); g.moveTo(ax - u * 8.6, ay); g.lineTo(ax - u * 5.4, ay - u * 8); g.stroke();
    g.fillStyle = '#e8e4da'; g.beginPath(); g.moveTo(ax, ay - u * 29); g.bezierCurveTo(ax + u * 4.5, ay - u * 22, ax + u * 3.6, ay - u * 8, ax + u * 3.2, ay - u * 2); g.lineTo(ax - u * 3.2, ay - u * 2); g.bezierCurveTo(ax - u * 3.6, ay - u * 8, ax - u * 4.5, ay - u * 22, ax, ay - u * 29); g.fill();
    g.fillStyle = 'rgba(20,20,40,0.35)'; g.fillRect(ax + u * 0.8, ay - u * 21, u * 2.4, u * 19);
    g.fillStyle = '#d9772b'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(ax + s * u * 3, ay - u * 9); g.lineTo(ax + s * u * 6.4, ay); g.lineTo(ax + s * u * 3, ay - u * 2); g.fill(); }
    g.fillStyle = '#ffd98a'; for (let i = 0; i < 4; i++) g.fillRect(ax - u * 0.7, ay - u * (21 - i * 3.6), u * 1.4, u * 1.4);
    const x = ((t * 0.035) % 1.3) - 0.15; ship(g, 'hauler', w * x, h * 0.4 - x * h * 0.12, u * 3.4, -0.12);
    ship(g, 'probe', w * (1.1 - ((t * 0.06) % 1.4)), h * 0.53, u * 2, Math.PI + 0.05);
  }

  window.Art = { planet, ship, stars, title };
})();
