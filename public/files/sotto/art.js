/* All art is drawn here by code: the cross-section, people, portraits and illustrations.
 * Pictures only: room placement and looks are game abstractions, not world facts. */
(function () {
  'use strict';
  const W = 1280, H = 632, SHAFT = 634;
  const LEVELS = [null,
    { top: 60, floor: 130 }, { top: 136, floor: 206 }, { top: 212, floor: 282 }, { top: 288, floor: 358 },
    { top: 364, floor: 444 }, { top: 450, floor: 580 }, { top: 586, floor: 626 }];
  const R = (id, lv, x0, x1, name) => ({ id, lv, x: x0, w: x1 - x0, y: LEVELS[lv].top, h: LEVELS[lv].floor - LEVELS[lv].top + 2, floor: LEVELS[lv].floor, name });
  const ROOMS = [
    R('door', 1, 36, 250, 'Great door'), R('airlock', 1, 256, 598, 'Airlock'), R('winch', 1, 670, 944, 'Cooler winch'), R('store', 1, 950, 1244, 'Long store'),
    R('command', 2, 36, 322, 'Command'), R('core', 2, 328, 598, 'CUSTODE'), R('council', 2, 670, 952, 'Council table'), R('school', 2, 958, 1244, 'Archive and teaching'),
    R('resA', 3, 36, 598, 'Residential A'), R('care', 3, 670, 900, 'Care corner'), R('resA2', 3, 906, 1244, 'Residential A'),
    R('resB', 4, 36, 598, 'Residential B'), R('mess', 4, 670, 1244, 'Mess'),
    R('grow', 5, 36, 598, 'Grow bay'), R('algae', 5, 670, 1244, 'Algae, fish and rabbits'),
    R('ice', 6, 36, 178, 'Ice store'), R('reactor', 6, 184, 442, 'il Nocciolo'), R('grid', 6, 448, 598, 'Switchgear'),
    R('bench', 6, 670, 806, 'Bench'), R('pump', 6, 812, 920, 'Recovery'), R('cistern', 6, 926, 1096, 'Cistern'), R('air', 6, 1102, 1244, 'Air plant')
  ];
  const byId = {}; ROOMS.forEach(r => { byId[r.id] = r; });
  const FAULT_ROOM = { air: 'air', chiller: 'ice', pump: 'reactor', inverter: 'grid' };
  const SKILL_COLOR = { water: '#4aa3df', power: '#e8b63c', air: '#4fc4a0' };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * clamp(t, 0, 1))).join(',') + ')';
  }
  const rect = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  function round(c, x, y, w, h, r, col, stroke) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    if (col) { c.fillStyle = col; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }
  const disc = (c, x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill(); };
  function line(c, x1, y1, x2, y2, col, w) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = w || 1; c.stroke(); }
  function text(c, str, x, y, size, col, align, weight) {
    c.font = `${weight || 600} ${size}px ${(weight || 600) > 600 ? '"Barlow Semi Condensed", ' : ''}"Barlow", "Helvetica Neue", Arial, sans-serif`;   // redrawn every frame, so it takes the fonts as they arrive
    c.textAlign = align || 'left'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(str, x, y);
  }
  function glow(c, x, y, r, rgb, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  /* ---------- rock ---------- */
  let rockCache = null;
  function rock() {
    if (rockCache) return rockCache;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 40, 0, H);
    g.addColorStop(0, '#3b2f27'); g.addColorStop(0.5, '#2a221e'); g.addColorStop(1, '#171310');
    rect(c, 0, 0, W, H, g);
    for (let i = 0; i < 1500; i++) {
      const x = hash(i) * W, y = 50 + hash(i + 0.3) * H, r = 1 + hash(i + 0.7) * 5;
      c.fillStyle = hash(i + 0.9) > 0.5 ? 'rgba(255,220,180,0.05)' : 'rgba(0,0,0,0.2)';
      c.beginPath(); c.ellipse(x, y, r * 1.8, r, hash(i + 1) * 3, 0, 7); c.fill();
    }
    for (let k = 0; k < 9; k++) {
      c.beginPath();
      for (let x = 0; x <= W; x += 40) c.lineTo(x, 80 + k * 68 + Math.sin(x / 130 + k * 2) * 9 + hash(x + k) * 5);
      c.strokeStyle = 'rgba(190,140,100,0.09)'; c.lineWidth = 3; c.stroke();
    }
    // ore veins: this was a mine
    for (let k = 0; k < 14; k++) {
      let x = hash(k * 9) * W, y = 70 + hash(k * 13) * 540;
      c.beginPath(); c.moveTo(x, y);
      for (let i = 0; i < 6; i++) { x += 8 + hash(k + i) * 14; y += (hash(k * 3 + i) - 0.5) * 18; c.lineTo(x, y); }
      c.strokeStyle = 'rgba(160,170,190,0.13)'; c.lineWidth = 1.5; c.stroke();
    }
    return (rockCache = cv);
  }

  /* ---------- surface strip ---------- */
  function surface(c, s, t) {
    const g = c.createLinearGradient(0, 0, 0, 52);
    const dark = Math.max(0, 1 - s.day / 400);
    g.addColorStop(0, mix('#3b4456', '#17111a', dark)); g.addColorStop(1, mix('#8a7468', '#6b3424', dark));
    rect(c, 0, 0, W, 54, g);
    c.beginPath(); c.moveTo(0, 54);
    for (let x = 0; x <= W; x += 32) c.lineTo(x, 34 + Math.sin(x / 90) * 7 + hash(x) * 9);
    c.lineTo(W, 54); c.closePath(); c.fillStyle = '#1d1718'; c.fill();
    for (let i = 0; i < 90; i++) {
      const sp = 6 + hash(i) * 14;
      const x = (hash(i + 5) * W + t * sp * 0.7) % W, y = (hash(i + 9) * 54 + t * sp * 0.5) % 54;
      rect(c, x, y, 1.6, 1.6, `rgba(220,205,195,${0.15 + hash(i + 2) * 0.35})`);
    }
    // the coolers: stowed in their pit, then raised
    const up = s.sinkBack ? 1 : clamp(s.progress.coolers / 40, 0, 0.8);
    for (let i = 0; i < 4; i++) {
      const x = 720 + i * 54, y = 46 - up * 22;
      line(c, x + 20, y + 14, x + 20, 58, '#6d6760', 2);
      round(c, x, y, 40, 16, 3, '#555a60', '#8b9096');
      disc(c, x + 20, y + 8, 7, '#26292d');
      const a = s.sinkBack && s.kw > 0 ? t * 9 + i : i;
      for (let k = 0; k < 3; k++) line(c, x + 20, y + 8, x + 20 + Math.cos(a + k * 2.1) * 6, y + 8 + Math.sin(a + k * 2.1) * 6, '#c5ccd3', 1.5);
    }
    rect(c, 712, 50, 226, 5, '#0f0c0b');
    // headframe of the old mine
    line(c, 150, 52, 172, 8, '#0e0b0c', 3); line(c, 200, 52, 178, 8, '#0e0b0c', 3); line(c, 158, 36, 192, 36, '#0e0b0c', 2);
    c.beginPath(); c.arc(175, 10, 7, 0, 7); c.strokeStyle = '#0e0b0c'; c.lineWidth = 2; c.stroke();
    if (!s.sinkBack) text(c, 'coolers stowed', 825, 12, 11, 'rgba(255,255,255,0.6)', 'center');
  }

  /* ---------- light level of a room ---------- */
  function light(r, s, night) {
    const up = s.restarted && !s.tripped;
    let L = up ? 1 : s.kw > 0 ? 0.46 : 0.1;
    if (r.id === 'resA' || r.id === 'resA2' || r.id === 'resB') L *= (s.policy.quarters === 0 ? 0.65 : 1) * (1 - night * 0.55);
    else if (r.id === 'grow') L = s.load.farm > 5 ? 0.55 + 0.45 * s.load.farm / 155.6 : Math.min(L, 0.2);
    else if (r.id === 'core') L = Math.max(L, 0.6);
    else L *= 1 - night * 0.22;
    return L;
  }

  /* ---------- furniture ---------- */
  function bunk(c, x, floor, blanket) {
    for (const y of [floor - 9, floor - 31]) { rect(c, x, y, 34, 4, '#6e5a47'); rect(c, x + 1, y - 4, 32, 4, blanket); rect(c, x + 2, y - 7, 8, 4, '#d8d2c4'); }
    rect(c, x, floor - 38, 2, 38, '#4b3d31'); rect(c, x + 32, floor - 38, 2, 38, '#4b3d31');
  }
  function crate(c, x, y, col) { rect(c, x, y, 17, 13, col || '#8a6a43'); c.strokeStyle = '#4e3a22'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, 16, 12); line(c, x, y, x + 17, y + 13, '#4e3a22'); }
  function pipe(c, pts, col, w) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = col; c.lineWidth = w || 4; c.lineJoin = 'round'; c.stroke(); }

  const DRAW = {
    door(c, r, s, t) {
      const cx = r.x + 62, cy = r.floor - 33;
      round(c, cx - 40, cy - 34, 80, 68, 10, '#4b4f55', '#2a2d31');
      disc(c, cx, cy, 30, '#767d86'); disc(c, cx, cy, 24, '#5d636b');
      for (let i = 0; i < 8; i++) disc(c, cx + Math.cos(i * 0.785) * 27, cy + Math.sin(i * 0.785) * 27, 2.4, '#c9ced4');
      c.lineWidth = 3; c.strokeStyle = '#b79a5b'; c.beginPath(); c.arc(cx, cy, 11, 0, 7); c.stroke();
      for (let i = 0; i < 3; i++) line(c, cx, cy, cx + Math.cos(i * 2.1) * 11, cy + Math.sin(i * 2.1) * 11, '#b79a5b', 2.5);
      for (let i = 0; i < 10; i++) rect(c, r.x + 108 + i * 10, r.floor - 4, 5, 4, i % 2 ? '#c9a22c' : '#222');
      text(c, 'SEALED', r.x + 160, r.y + 38, 13, 'rgba(255,200,120,0.55)', 'center', 800);
    },
    airlock(c, r) {
      for (const x of [r.x + 70, r.x + 200]) { round(c, x, r.floor - 52, 44, 52, 14, '#3f454c', '#8b929b'); disc(c, x + 22, r.floor - 32, 6, '#17212a'); }
      for (let i = 0; i < 3; i++) { line(c, r.x + 134 + i * 22, r.y + 16, r.x + 134 + i * 22, r.y + 26, '#9aa4ac', 3); disc(c, r.x + 134 + i * 22, r.y + 28, 3, '#9aa4ac'); }
      for (let i = 0; i < 4; i++) { rect(c, r.x + 262 + i * 17, r.floor - 34, 12, 24, '#c8893b'); disc(c, r.x + 268 + i * 17, r.floor - 38, 5, '#c8893b'); rect(c, r.x + 264 + i * 17, r.floor - 40, 8, 3, '#26343e'); }
    },
    winch(c, r, s, t) {
      const x = r.x + 52, y = r.floor - 24, turning = !s.sinkBack && (s.hands.winch > 0 || s.techs.some(q => q.job === 'coolers' && !q.resting && !q.out));
      rect(c, x - 22, r.floor - 8, 44, 8, '#4a4038');
      disc(c, x, y, 19, '#7c6a53'); disc(c, x, y, 13, '#5b4d3d');
      const a = turning ? t * 2.2 : 0.4;
      for (let i = 0; i < 4; i++) line(c, x, y, x + Math.cos(a + i * 1.57) * 19, y + Math.sin(a + i * 1.57) * 19, '#b9a98c', 2);
      line(c, x, y, x + Math.cos(a) * 28, y + Math.sin(a) * 28, '#d9cbb0', 3); disc(c, x + Math.cos(a) * 28, y + Math.sin(a) * 28, 3.5, '#d96a3a');
      pipe(c, [[x, y - 19], [x, r.y + 8], [r.x + 160, r.y + 8], [r.x + 160, r.y]], '#a59f93', 2);
    },
    store(c, r, s) {
      const frac = clamp(s.stores / Data.V.storesKg, 0, 1);
      const n = Math.round(39 * frac);
      for (let i = 0; i < n; i++) { const col = i % 13, row = Math.floor(i / 13); crate(c, r.x + 14 + col * 21, r.floor - 14 - row * 15, ['#8a6a43', '#7d7350', '#94704a'][(i * 7) % 3]); }
      rect(c, r.x + 10, r.floor - 1, r.w - 20, 2, '#544433');
    },
    command(c, r, s, t) {
      round(c, r.x + 14, r.y + 20, 120, 38, 4, '#10161c', '#5b6772');
      const l = s.load, bars = [l.core, l.quarters, l.workshop, l.farm], col = ['#7fd1ff', '#ffd27a', '#ff9d6b', '#d88bff'], max = [120, 30, 36, 156];
      bars.forEach((v, i) => { const h = 28 * clamp((v || 0) / max[i], 0, 1); rect(c, r.x + 24 + i * 27, r.y + 54 - h, 16, h, col[i]); rect(c, r.x + 24 + i * 27, r.y + 55, 16, 1, '#64707b'); });
      rect(c, r.x + 150, r.floor - 22, 70, 5, '#6a5a46'); rect(c, r.x + 156, r.floor - 17, 4, 17, '#4b3f31'); rect(c, r.x + 210, r.floor - 17, 4, 17, '#4b3f31');
      for (let i = 0; i < 2; i++) { round(c, r.x + 156 + i * 34, r.floor - 40, 24, 17, 2, '#1c2b2a', '#4d6a66'); for (let k = 0; k < 3; k++) rect(c, r.x + 159 + i * 34, r.floor - 36 + k * 4, 5 + hash(k + i + Math.floor(t * 2)) * 13, 1.5, '#7ee0b8'); }
    },
    core(c, r, s, t) {
      round(c, r.x + 8, r.floor - 56, 20, 56, 4, '#555c66', '#9099a3');
      for (let i = 0; i < 6; i++) {
        const x = r.x + 40 + i * 24;
        rect(c, x, r.floor - 46, 19, 46, '#1b2230'); c.strokeStyle = '#3b465a'; c.strokeRect(x + 0.5, r.floor - 45.5, 18, 45);
        for (let k = 0; k < 8; k++) rect(c, x + 3 + (k % 2) * 8, r.floor - 40 + Math.floor(k / 2) * 9, 4, 2, hash(i * 9 + k + Math.floor(t * 1.4 + i)) > 0.45 ? '#7fd1ff' : '#25435a');
      }
      for (let i = 0; i < 3; i++) {
        const x = r.x + 205 + i * 22, y = r.y + 30, a = 0.7 + 0.3 * Math.sin(t * 2 + i * 2.1);
        glow(c, x, y, 16, '255,190,90', 0.5 * a); disc(c, x, y, 6, mix('#6b4a1c', '#ffd58a', a));
      }
    },
    council(c, r) {
      c.fillStyle = '#7a5b3c'; c.beginPath(); c.ellipse(r.x + 140, r.floor - 18, 86, 8, 0, 0, 7); c.fill();
      rect(c, r.x + 136, r.floor - 14, 8, 14, '#503a26');
      for (let i = 0; i < 6; i++) { const x = r.x + 62 + i * 30; rect(c, x, r.floor - 12, 12, 3, '#6b5a4a'); rect(c, x + 5, r.floor - 9, 2, 9, '#4a3d32'); }
      round(c, r.x + 112, r.y + 18, 56, 20, 3, '#d8cfb8'); for (let k = 0; k < 3; k++) rect(c, r.x + 118, r.y + 23 + k * 5, 44, 1.5, '#6a6257');
    },
    school(c, r, s) {
      round(c, r.x + 16, r.y + 20, 86, 36, 3, '#1f3a33', '#7a6248');
      c.beginPath(); c.arc(r.x + 40, r.y + 39, 9, 0, 7); c.strokeStyle = 'rgba(230,240,230,0.7)'; c.lineWidth = 1.2; c.stroke();
      for (let k = 0; k < 4; k++) line(c, r.x + 58, r.y + 28 + k * 7, r.x + 94 - k * 6, r.y + 28 + k * 7, 'rgba(230,240,230,0.6)', 1);
      for (let sh = 0; sh < 2; sh++) {
        const x = r.x + 168 + sh * 56; rect(c, x, r.floor - 52, 48, 52, '#4d3c2c');
        for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) rect(c, x + 3 + i * 5.4, r.floor - 49 + row * 17 + hash(i + row + sh) * 3, 4, 13, ['#9a4d3f', '#42617a', '#6d7c45', '#a48a4f'][(i + row + sh) % 4]);
      }
    },
    resA(c, r) { for (let i = 0; i < 6; i++) { const x = r.x + 14 + i * 94; bunk(c, x, r.floor, ['#6c4a52', '#4a5d6c', '#6a6746'][i % 3]); rect(c, x + 60, r.y + 14, 2, r.h - 16, '#5a4c3e'); round(c, x + 40, r.y + 24, 12, 10, 1, '#c9a46a'); } },
    resA2(c, r) { for (let i = 0; i < 4; i++) { bunk(c, r.x + 20 + i * 82, r.floor, ['#4a5d6c', '#6c4a52'][i % 2]); round(c, r.x + 62 + i * 82, r.y + 26, 12, 9, 1, '#c9a46a'); } },
    resB(c, r) {
      for (let i = 0; i < 11; i++) bunk(c, r.x + 14 + i * 50, r.floor, ['#55584a', '#5f5348', '#4b5258'][i % 3]);
      pipe(c, [[r.x + 6, r.y + 18], [r.x + 270, r.y + 26], [r.x + 556, r.y + 18]], '#8a8172', 1);
      for (let i = 0; i < 9; i++) rect(c, r.x + 60 + i * 52, r.y + 21 + Math.sin(i) * 3, 13, 11, ['#8d6e5a', '#6d7d86', '#9a9376'][i % 3]);
    },
    care(c, r) {
      for (let i = 0; i < 3; i++) { const x = r.x + 20 + i * 66; rect(c, x, r.floor - 12, 44, 5, '#c9c4b6'); rect(c, x + 2, r.floor - 7, 3, 7, '#777'); rect(c, x + 39, r.floor - 7, 3, 7, '#777'); rect(c, x + 2, r.floor - 17, 11, 5, '#eee9dc'); }
      round(c, r.x + 196, r.y + 18, 20, 20, 3, '#dfe8dc'); rect(c, r.x + 203, r.y + 22, 6, 12, '#3f9a68'); rect(c, r.x + 200, r.y + 25, 12, 6, '#3f9a68');
    },
    mess(c, r, s, t) {
      for (let i = 0; i < 3; i++) { const x = r.x + 40 + i * 120; rect(c, x, r.floor - 20, 74, 5, '#8a6b49'); rect(c, x + 8, r.floor - 15, 4, 15, '#5a442e'); rect(c, x + 62, r.floor - 15, 4, 15, '#5a442e'); for (let k = 0; k < 3; k++) rect(c, x + 10 + k * 22, r.floor - 24, 7, 4, '#c8c3b2'); }
      rect(c, r.x + 450, r.floor - 28, 100, 28, '#5b5048'); rect(c, r.x + 448, r.floor - 31, 104, 4, '#b6aa99');
      round(c, r.x + 470, r.floor - 47, 30, 17, 4, '#8f979d');
      for (let i = 0; i < 4; i++) disc(c, r.x + 485 + Math.sin(t * 2 + i * 2) * 5, r.floor - 52 - ((t * 9 + i * 7) % 20), 3, 'rgba(235,235,235,0.18)');
      const cut = s.policy.food, wcut = s.policy.water;
      if (cut || wcut) { round(c, r.x + 392, r.y + 14, 50, 22, 3, '#e5dcc3'); text(c, 'RATION', r.x + 417, r.y + 21, 9, '#8c2f25', 'center', 800); text(c, (cut ? 'food' : '') + (cut && wcut ? '+' : '') + (wcut ? 'water' : ''), r.x + 417, r.y + 30, 8, '#5b4a36', 'center'); }
    },
    grow(c, r, s, t) {
      const lit = s.load.farm / 155.6, vigor = clamp(s.farm, 0, 1);
      for (let i = 0; i < 8; i++) {
        const x = r.x + 18 + i * 70;
        rect(c, x, r.y + 14, 2, r.h - 16, '#8a949c'); rect(c, x + 52, r.y + 14, 2, r.h - 16, '#8a949c');
        for (let row = 0; row < 3; row++) {
          const y = r.floor - 6 - row * 22;
          rect(c, x, y, 54, 4, '#59636b');
          rect(c, x + 3, y - 19, 48, 2, lit > 0.05 ? '#f1b8ff' : '#3a3342');
          const broken = s.bay < 1 && i >= 6;
          if (broken) { line(c, x + 6, y - 2, x + 30, y - 9, '#6a5540', 1.5); continue; }
          for (let k = 0; k < 6; k++) {
            const px = x + 7 + k * 8, h = 3 + vigor * (8 + hash(i * 31 + row * 7 + k) * 6), sway = Math.sin(t + k + i) * vigor * 1.2;
            const col = mix('#7a5d33', '#5fd05a', vigor * 1.3);
            line(c, px, y, px + sway, y - h * (vigor > 0.05 ? 1 : 0.7), col, 1.4);
            if (vigor > 0.1) { disc(c, px + sway - 2, y - h * 0.65, 1 + vigor * 2, col); disc(c, px + sway + 2, y - h, 1 + vigor * 2, col); }
          }
        }
      }
    },
    algae(c, r, s, t) {
      const on = s.load.farm > 5;
      for (let i = 0; i < 7; i++) {
        const x = r.x + 18 + i * 28;
        round(c, x, r.floor - 58, 16, 56, 7, 'rgba(170,220,220,0.16)', '#8fb8b8');
        rect(c, x + 2, r.floor - 50, 12, 46, mix('#37402c', '#3fae6a', s.farm));
        if (on) for (let k = 0; k < 3; k++) disc(c, x + 5 + k * 3, r.floor - 6 - ((t * 14 + k * 17 + i * 9) % 42), 1.3, 'rgba(220,255,230,0.7)');
      }
      round(c, r.x + 232, r.floor - 40, 150, 40, 4, '#1d5a78', '#9bc4d6');
      for (let i = 0; i < 7; i++) {
        const sp = 11 + i * 3, p = ((t * sp + i * 41) % 260), x = r.x + 240 + (p < 130 ? p : 260 - p), y = r.floor - 30 + (i % 4) * 7, d = p < 130 ? 1 : -1;
        c.fillStyle = '#c9d6dc'; c.beginPath(); c.ellipse(x, y, 6, 2.6, 0, 0, 7); c.fill();
        c.beginPath(); c.moveTo(x - 5 * d, y); c.lineTo(x - 10 * d, y - 3); c.lineTo(x - 10 * d, y + 3); c.fill();
      }
      for (let i = 0; i < 6; i++) {
        const x = r.x + 404 + (i % 3) * 52, y = r.floor - 24 - Math.floor(i / 3) * 26;
        rect(c, x, y, 46, 22, '#4d4032');
        const hop = Math.max(0, Math.sin(t * 2 + i * 1.7)) * 2;
        disc(c, x + 18 + hash(i) * 10, y + 15 - hop, 6, '#d9d0c4'); disc(c, x + 25 + hash(i) * 10, y + 11 - hop, 4, '#d9d0c4'); rect(c, x + 24 + hash(i) * 10, y + 2 - hop, 2, 7, '#d9d0c4');
        for (let k = 0; k < 6; k++) line(c, x + k * 9, y, x + k * 9, y + 22, 'rgba(200,200,200,0.25)');
      }
    },
    ice(c, r, s, t) {
      const f = clamp(s.ice / Data.V.iceKwDays, 0, 1), x = r.x + 16, w = r.w - 32, y = r.y + 24, h = r.h - 30;
      round(c, x - 4, y - 4, w + 8, h + 8, 5, '#223846', '#9ac3d8');
      const top = y + h * (1 - f);
      rect(c, x, top, w, y + h - top, '#9fd8ef');
      for (let i = 0; i < 24; i++) { const bx = x + (i % 4) * (w / 4), by = y + h - (Math.floor(i / 4) + 1) * (h / 6); if (by >= top - 4) { c.strokeStyle = '#dff4ff'; c.lineWidth = 1.5; c.strokeRect(bx + 2, Math.max(by, top) + 2, w / 4 - 4, Math.max(0, h / 6 - 4 - Math.max(0, top - by))); } }
      if (!s.sinkBack && s.kw > 0) for (let i = 0; i < 3; i++) disc(c, x + 14 + i * 36, y + h + 5 + ((t * 20 + i * 11) % 12), 1.6, '#bfe9ff');
      text(c, Math.round(f * 100) + '%', r.x + r.w / 2, r.y + 36, 14, '#0b2634', 'center', 800);
    },
    reactor(c, r, s, t) {
      const up = s.restarted && !s.tripped;
      for (let i = 0; i < 4; i++) {
        const x = r.x + 20 + i * 58, y = r.floor - 78, spare = i === 3;
        round(c, x, y, 42, 74, 18, '#6a7078', '#a9b1ba');
        rect(c, x - 3, r.floor - 6, 48, 6, '#3c4046');
        const a = up && !spare ? 0.75 + 0.25 * Math.sin(t * 3 + i) : 0;
        if (a) glow(c, x + 21, y + 36, 38, '110,220,255', 0.55 * a);
        round(c, x + 12, y + 22, 18, 30, 8, a ? mix('#2b6b86', '#c4f4ff', a) : s.tripped ? '#6b2420' : '#232a31');
        disc(c, x + 21, y + 12, 3.5, up && !spare ? '#6dff9a' : spare ? '#7b8088' : '#ff5c4d');
        pipe(c, [[x + 21, y], [x + 21, y - 14], [r.x + r.w - 6, y - 14]], '#7c6f5f', 4);
      }
      text(c, up ? 'RUNNING' : s.tripped ? 'TRIPPED' : 'SHUT DOWN', r.x + r.w / 2, r.y + 30, 12, up ? '#9ff0ff' : '#ff9d8c', 'center', 800);
    },
    grid(c, r, s, t) {
      for (let i = 0; i < 4; i++) {
        const x = r.x + 10 + i * 34, y = r.floor - 74;
        rect(c, x, y, 28, 74, '#4a5058'); c.strokeStyle = '#878f98'; c.strokeRect(x + 0.5, y + 0.5, 27, 73);
        disc(c, x + 14, y + 14, 8, '#e7e2d3'); const a = -2.4 + clamp(s.kw / 400, 0, 1) * 1.7 + Math.sin(t * 5 + i) * 0.05;
        line(c, x + 14, y + 14, x + 14 + Math.cos(a) * 7, y + 14 + Math.sin(a) * 7, '#8c2f25', 1.5);
        for (let k = 0; k < 3; k++) rect(c, x + 6, y + 32 + k * 12, 16, 6, !s.gridDone && i === 3 ? '#2b2220' : s.kw > 0 ? '#c9a22c' : '#33383e');
      }
      if (!s.gridDone) { pipe(c, [[r.x + 118, r.floor - 40], [r.x + 126, r.floor - 20], [r.x + 138, r.floor - 28]], '#14100e', 3); if (s.kw > 0 && Math.sin(t * 13) > 0.93) glow(c, r.x + 128, r.floor - 22, 14, '255,230,140', 0.9); }
    },
    bench(c, r, s, t) {
      const p = s.plant, working = p.stage === 'part' && s.techs.some(q => q.job === 'plant' && !q.resting && !q.out);
      rect(c, r.x + 14, r.floor - 28, 108, 6, '#8a6b49'); rect(c, r.x + 20, r.floor - 22, 5, 22, '#52402c'); rect(c, r.x + 110, r.floor - 22, 5, 22, '#52402c');
      rect(c, r.x + 24, r.floor - 46, 22, 18, '#59636b'); rect(c, r.x + 86, r.floor - 40, 16, 12, '#59636b'); rect(c, r.x + 30, r.floor - 32, 74, 4, '#aab3ba');
      const a = working ? t * 14 : 0.3, x = r.x + 62, y = r.floor - 39, done = p.stage === 'part' ? clamp(p.done / Data.V.work.part[1], 0, 1) : p.stage === 'unknown' ? 0 : 1;
      if (p.stage === 'part' || p.stage === 'fit') {
        disc(c, x, y, 10, '#c7a56a');
        for (let i = 0; i < Math.floor(done * 8); i++) line(c, x, y, x + Math.cos(a + i * 0.785) * 10, y + Math.sin(a + i * 0.785) * 10, '#5a4420', 2);
        disc(c, x, y, 3, '#3d2f18');
      }
      if (working) for (let i = 0; i < 6; i++) { const q = (t * 3 + i / 6) % 1; rect(c, x + 10 + q * 22 * hash(i + 2), y + q * q * 22 - 6 * hash(i), 2, 2, '#ffd36b'); }
      for (let i = 0; i < 5; i++) line(c, r.x + 22 + i * 14, r.y + 28, r.x + 22 + i * 14, r.y + 42 + (i % 3) * 5, '#9aa2a9', 3);
    },
    pump(c, r, s, t) {
      const p = s.plant, done = p.stage === 'done' && s.kw > 0, x = r.x + 52, y = r.floor - 32;
      round(c, x - 32, r.floor - 60, 66, 56, 8, '#44607a', '#8fb0c9');
      disc(c, x, y, 17, '#1a2833');
      const a = done ? t * 7 : 0.2;
      if (p.stage === 'done' || p.stage === 'fit') for (let i = 0; i < 6; i++) line(c, x, y, x + Math.cos(a + i * 1.047) * 15, y + Math.sin(a + i * 1.047) * 15, '#d7b877', 3);
      else { for (let i = 0; i < 3; i++) line(c, x - 3, y + 2, x + Math.cos(2 + i * 0.9) * 14, y + Math.sin(2 + i * 0.9) * 14, '#9a825a', 3); line(c, x + 3, y - 12, x + 11, y - 3, '#9a825a', 3); }
      disc(c, x, y, 4, '#20180c');
      disc(c, x + 22, r.floor - 50, 3.5, done ? '#6dff9a' : Math.sin(t * 4) > 0 ? '#ff5c4d' : '#5c231e');
      pipe(c, [[x + 34, y], [r.x + r.w + 12, y], [r.x + r.w + 12, r.y + 40], [r.x + r.w + 24, r.y + 40]], done ? '#4aa3df' : '#6b6a66', 5);
    },
    cistern(c, r, s, t) {
      const f = clamp(s.cistern / Data.V.cisternL, 0, 1), x = r.x + 18, w = r.w - 36, y = r.y + 24, h = r.h - 30;
      round(c, x - 5, y - 5, w + 10, h + 10, 6, '#16222b', '#9aa6ae');
      const top = y + h * (1 - f);
      if (f > 0) {
        c.beginPath(); c.moveTo(x, y + h);
        for (let i = 0; i <= w; i += 6) c.lineTo(x + i, top + Math.sin(i / 11 + t * 2.4) * 1.8);
        c.lineTo(x + w, y + h); c.closePath();
        const g = c.createLinearGradient(0, top, 0, y + h); g.addColorStop(0, '#53c2ee'); g.addColorStop(1, '#1b5e92'); c.fillStyle = g; c.fill();
      }
      for (let k = 1; k < 4; k++) { line(c, x, y + h * k / 4, x + 9, y + h * k / 4, '#e8eef2', 1); }
      if (s.plant.stage === 'done' && s.kw > 0 && f < 1) for (let i = 0; i < 5; i++) rect(c, x + w - 16, y + ((t * 60 + i * 12) % Math.max(4, top - y)), 3, 7, '#6fd0ff');
      if (s.leak > 0) for (let i = 0; i < 3; i++) disc(c, x - 3, y + h - 8 + ((t * 18 + i * 6) % 14), 1.6, '#7fd0ff');
      text(c, Math.round(f * 90) + ' m³', r.x + r.w / 2, r.y + 38, 14, '#fff', 'center', 800);
    },
    air(c, r, s, t) {
      const on = s.kw > 0 && !s.faults.some(f => f.kind === 'air');
      for (let i = 0; i < 2; i++) {
        const x = r.x + 14 + i * 40, y = r.floor - 70;
        round(c, x, y, 32, 46, 8, '#5f7d72', '#9fc2b5');
        disc(c, x + 16, y + 16, 11, '#182a25');
        const a = on ? t * (6 + i) : i;
        for (let k = 0; k < 3; k++) line(c, x + 16, y + 16, x + 16 + Math.cos(a + k * 2.1) * 10, y + 16 + Math.sin(a + k * 2.1) * 10, '#cfe8df', 2.5);
      }
      pipe(c, [[r.x + 30, r.floor - 70], [r.x + 30, r.y + 26], [r.x + r.w - 10, r.y + 26]], '#7ea999', 5);
      const n = Math.ceil(16 * clamp(s.chem / Data.V.chemDays, 0, 1));
      for (let i = 0; i < n; i++) { const x = r.x + 12 + (i % 8) * 11, y = r.floor - 10 - Math.floor(i / 8) * 11; round(c, x, y, 8, 10, 2, '#d8d2b8'); rect(c, x, y + 3, 8, 2, '#b4592f'); }
      for (let i = 0; i < 4; i++) round(c, r.x + 104, r.floor - 70 + i * 11, 26, 8, 2, on ? '#2c4a41' : '#3a2a26');
    }
  };

  function sealedLevel(c, s) {
    const r = { x: 36, y: LEVELS[7].top, w: 1208, h: 40 };
    round(c, r.x, r.y, r.w, r.h, 5, '#0b0908', '#33291f');
    for (let i = 0; i < 40; i++) line(c, r.x + i * 31, r.y + 2, r.x + i * 31 + 18, r.y + r.h - 2, 'rgba(255,255,255,0.025)', 7);
    round(c, SHAFT - 22, r.y + 5, 44, 31, 8, '#2c2a28', '#5d5850'); disc(c, SHAFT, r.y + 20, 6, '#17110d'); rect(c, SHAFT - 2, r.y + 22, 4, 8, '#17110d');
    text(c, 'SEALED LEVEL', SHAFT - 40, r.y + 21, 10, '#6f665c', 'right', 800);
    text(c, 'locked', SHAFT + 40, r.y + 21, 10, '#6f665c');
  }

  function shaft(c, s) {
    rect(c, 606, 60, 56, 522, '#120f0d');
    for (const x of [621, 647]) line(c, x, 62, x, 580, '#8c7a5e', 3);
    for (let y = 68; y < 580; y += 9) line(c, 621, y, 647, y, '#7c6a50', 2);
    for (let i = 1; i <= 6; i++) {
      rect(c, 598, LEVELS[i].floor, 72, 4, '#6b5a48');
      text(c, String(i), 601, LEVELS[i].top + 12, 10, '#b9a88e', 'left', 800);
    }
    for (let i = 1; i <= 6; i++) disc(c, 665, LEVELS[i].top + 12, 2.5, s.kw > 0 ? '#ffdca0' : '#ff5c4d');
  }

  /* ---------- people ---------- */
  function person(c, a, t) {
    const x = a.x, y = a.y, k = a.child ? 0.72 : 1;
    c.save(); c.translate(x, y); c.scale(k, k);
    if (a.act === 'sleep') {
      rect(c, -11, -14, 19, 6, a.body); disc(c, 11, -12, 4.2, a.skin); disc(c, 12, -14, 3.4, a.hair);
      c.restore(); if (!a.child && Math.floor(t + a.n) % 3 === 0) text(c, 'z', x + 16, y - 24 - ((t * 5) % 5), 9, '#bcd3ff'); return;
    }
    if (a.face < 0) c.scale(-1, 1);
    const walk = a.moving ? Math.sin(t * 11 + a.n) : 0;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, 7, 2, 0, 0, 7); c.fill();
    const sit = a.act === 'sit', drop = sit ? 4 : 0, slump = a.act === 'slump' || a.tired ? 2 : 0;
    if (a.act === 'climb') { const q = Math.sin(t * 10 + a.n) * 3; line(c, -2, -9, -4, -1 + q, '#2b2f3a', 3); line(c, 2, -9, 4, -1 - q, '#2b2f3a', 3); }
    else if (sit) { line(c, -1, -6, 6, -6, '#2b2f3a', 3); line(c, 6, -6, 6, 0, '#2b2f3a', 3); }
    else { line(c, -1.5, -9, -1.5 - walk * 4, 0, '#2b2f3a', 3); line(c, 1.5, -9, 1.5 + walk * 4, 0, '#2b2f3a', 3); }
    round(c, -4.5, -20 + drop, 9, 12, 3, a.body);
    if (a.belt) rect(c, -4.5, -12 + drop, 9, 2, 'rgba(0,0,0,0.35)');
    if (a.act === 'work') { const q = Math.sin(t * 9 + a.n) * 4; line(c, 1, -17, 9, -15 + q, a.skin, 2.5); rect(c, 8, -17 + q, 4, 3, '#cfd5da'); }
    else if (a.act === 'climb') { const q = Math.sin(t * 10 + a.n) * 3; line(c, -3, -18, -7, -24 + q, a.skin, 2.5); line(c, 3, -18, 7, -24 - q, a.skin, 2.5); }
    else if (a.act === 'argue') { const q = Math.sin(t * 8 + a.n) * 3; line(c, 2, -17, 8, -23 + q, a.skin, 2.5); line(c, -2, -17, -4, -9, a.skin, 2.5); }
    else { line(c, 0, -18 + drop, walk * 4 + 2, -10 + drop, a.skin, 2.5); }
    const hy = -24.5 + drop + slump;
    disc(c, slump / 2, hy, 4.6, a.skin);
    c.fillStyle = a.hair; c.beginPath(); c.arc(slump / 2, hy - 0.8, 4.8, Math.PI * 0.95, Math.PI * 2.05); c.fill();
    if (a.helmet) { c.fillStyle = a.helmet; c.beginPath(); c.arc(slump / 2, hy - 1.5, 5.4, Math.PI, Math.PI * 2); c.fill(); rect(c, -5 + slump / 2, hy - 2.5, 12, 1.8, a.helmet); }
    rect(c, 2 + slump / 2, hy - 0.5, 1.4, 1.4, '#1a1410');
    if (a.hurt) { rect(c, -5, hy - 4, 10, 2.5, '#f1ede2'); rect(c, 2, hy - 4, 2, 2.5, '#b23b2e'); }
    c.restore();
    if (a.tired && Math.sin(t * 3 + a.n) > 0.2) { disc(c, x + 7, y - 28, 1.8, '#9fdcff'); }
    if (a.bubble) {
      const bx = x + 9, by = y - 36 * k;
      round(c, bx - 7, by - 7, 15, 12, 4, a.bubble === '!' ? '#ff7a63' : '#f2ecde');
      text(c, a.bubble, bx + 0.5, by - 1, 10, '#1d140e', 'center', 800);
    }
  }

  /* ---------- the whole refuge ---------- */
  function plate(c, x, y, label, frac, col) {
    c.font = '700 10px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
    const w = Math.max(62, c.measureText(label).width + 14);
    round(c, x - w / 2, y, w, 19, 4, 'rgba(12,9,7,0.85)');
    text(c, label, x, y + 7, 10, '#f3e9d6', 'center', 700);
    rect(c, x - w / 2 + 5, y + 14, w - 10, 2.5, '#443a30'); rect(c, x - w / 2 + 5, y + 14, (w - 10) * clamp(frac, 0, 1), 2.5, col || '#e8b63c');
  }

  const HAND_ROOM = { winch: 'winch', farm: 'grow', shop: 'bench', care: 'care' };
  function stepper(c, hits, r, key, s) {
    const n = s.hands[key], at = window.People.crews(s)[key], away = at < n;
    // "3/4" needs more room than "4": the plate widens, so the count is neither squeezed against the + nor shrunk
    const W = away ? 76 : 62, x = r.x + r.w - W - 4, y = r.y + 3;
    round(c, x, y, W, 18, 9, 'rgba(15,11,8,0.88)', 'rgba(255,225,180,0.35)');
    text(c, '−', x + 10, y + 9, 15, '#ffd9a0', 'center', 800); text(c, '+', x + W - 10, y + 9, 15, '#ffd9a0', 'center', 800);
    disc(c, x + 25, y + 6, 2.6, '#e8dcc6'); round(c, x + 21.5, y + 9, 7, 6, 2, '#e8dcc6');
    text(c, away ? `${at}/${n}` : String(n), x + (W + 11) / 2, y + 10, away ? 11 : 12, away ? '#ffd27a' : '#fff', 'center', 800);
    hits.push({ x: x - 2, y: y - 2, w: 22, h: 22, type: 'hand', key, d: -1 });
    hits.push({ x: x + W - 20, y: y - 2, w: 22, h: 22, type: 'hand', key, d: 1 });
    hits.push({ x: x + 20, y, w: W - 40, h: 18, type: 'tip', tip: at < n ? `${at} of the ${n} posted here are working; the rest are away` : `${n} of the other adults working here (not technicians)` });
  }

  /* w: { s, t, night, agents, selected, hover, targets: {roomId: label}, pulse: roomId, hits: [] } */
  function scene(c, w) {
    const s = w.s, t = w.t, hits = w.hits;
    c.drawImage(rock(), 0, 0);
    surface(c, s, t);
    shaft(c, s);
    for (const r of ROOMS) {
      const L = light(r, s, w.night);
      round(c, r.x - 3, r.y - 2, r.w + 6, r.h + 5, 8, '#0d0a09');
      const g = c.createLinearGradient(0, r.y, 0, r.floor);
      const warm = r.id === 'grow' ? ['#5a3a66', '#3c2a46'] : r.id === 'core' ? ['#2c3a52', '#202a3d'] : r.lv === 6 ? ['#67594c', '#433a33'] : ['#8a735a', '#5c4c3d'];
      g.addColorStop(0, mix('#1c222e', warm[0], L)); g.addColorStop(1, mix('#12161f', warm[1], L));
      round(c, r.x, r.y, r.w, r.h, 6, g);
      c.save(); c.beginPath(); c.rect(r.x - 2, r.y, r.w + 26, r.h); c.clip();
      DRAW[r.id](c, r, s, t);
      c.restore();
      rect(c, r.x, r.floor, r.w, 3, mix('#2a2420', '#9a8268', L));
    }
    sealedLevel(c, s);
    for (const a of w.agents) person(c, a, t);
    // darkness, lamps, faults
    for (const r of ROOMS) {
      const L = light(r, s, w.night);
      if (L < 1) rect(c, r.x, r.y, r.w, r.h + 1, `rgba(6,10,24,${(1 - L) * 0.55})`);
      const n = Math.max(1, Math.round(r.w / 160));
      for (let i = 0; i < n; i++) {
        const x = r.x + r.w * (i + 0.5) / n, y = r.y + 4;
        if (s.kw <= 0) { glow(c, x, y + 6, 30, '255,60,40', 0.25 + 0.15 * Math.sin(t * 3)); disc(c, x, y, 2.5, '#ff5c4d'); continue; }
        if (r.id === 'grow') { if (s.load.farm > 5) glow(c, x, y + 30, 90, '220,120,255', 0.16 * L); continue; }
        const flick = !s.restarted && hash(i + r.x + Math.floor(t * 7)) > 0.97 ? 0.3 : 1;
        glow(c, x, y + 4, 62, '255,205,140', 0.2 * L * flick);
        round(c, x - 9, y - 3, 18, 4, 2, mix('#4a4038', '#fff0cc', L * flick));
      }
    }
    // flood from below
    if (s.flood > 0) {
      const top = 628 - s.flood * 180;
      c.beginPath(); c.moveTo(30, H);
      for (let x = 30; x <= 1250; x += 14) c.lineTo(x, top + Math.sin(x / 37 + t * 2) * 3);
      c.lineTo(1250, H); c.closePath(); c.fillStyle = 'rgba(40,110,170,0.62)'; c.fill();
    }
    // heat haze
    if (s.heat > 0) rect(c, 0, 56, W, H, `rgba(255,80,20,${0.28 * clamp(s.heat / Data.V.heatHarmDays, 0, 1) + 0.04 * Math.sin(t * 4)})`);
    if (s.co2 > 2) rect(c, 0, 56, W, H, `rgba(150,140,60,${0.25 * clamp(s.co2 / 19, 0, 1)})`);

    // labels
    for (const r of ROOMS) {
      c.font = '800 10px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
      const label = r.name.toUpperCase(), lw = c.measureText(label).width;
      round(c, r.x + 4, r.y + 3, lw + 10, 14, 3, 'rgba(10,7,6,0.62)');
      text(c, label, r.x + 9, r.y + 10.5, 10, '#eadcc2', 'left', 800);
    }
    // work progress
    const p = s.plant, V = Data.V;
    if (!s.restarted) plate(c, byId.reactor.x + 128, byId.reactor.y + 40, 'inspection', s.progress.inspect / V.work.inspect[1], '#e8b63c');
    if (!s.sinkBack) plate(c, byId.winch.x + 170, byId.winch.y + 24, 'coolers', Math.min(0.95, s.progress.coolers / V.work.coolers[1]), '#4fc4a0');
    if (p.stage !== 'done') {
      const key = { unknown: 'diagnose', part: 'part', fit: 'fit' }[p.stage], r = p.stage === 'part' ? byId.bench : byId.pump;
      plate(c, r.x + r.w / 2, r.y + 50, { unknown: 'find fault', part: 'new wheel', fit: 'fit wheel' }[p.stage], Math.min(0.97, p.done / V.work[key][1]), '#4aa3df');
    }
    if (!s.gridDone && s.progress.grid > 0) plate(c, byId.grid.x + 76, byId.grid.y + 28, 'grid repair', s.progress.grid / V.work.grid[1]);
    if (s.bay < 1 && s.progress.bay > 0) plate(c, byId.grow.x + 420, byId.grow.y + 6, 'bay repair', s.progress.bay / V.work.bay[1], '#6fd05a');
    let ti = 0;
    for (const k of Object.keys(s.teach)) if (s.teach[k] > 0 && !s.newHolders.includes(k)) plate(c, byId.school.x + 130, byId.school.y + 22 + 22 * ti++, 'apprentice: ' + k, s.teach[k] / V.work.teach[1], SKILL_COLOR[k]);

    for (const key of Object.keys(HAND_ROOM)) stepper(c, hits, byId[HAND_ROOM[key]], key, s);

    // faults: red light, sparks, drips and a badge
    for (const f of s.faults) {
      const r = byId[FAULT_ROOM[f.kind]];
      c.lineWidth = 2.5; round(c, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6, null, `rgba(255,70,50,${0.55 + 0.45 * Math.sin(t * 6)})`);
      glow(c, r.x + r.w / 2, r.y + 10, 70, '255,50,30', 0.35 + 0.25 * Math.sin(t * 6));
      const sx = r.x + r.w * 0.5, sy = r.floor - 46;
      if (f.kind === 'pump') for (let i = 0; i < 6; i++) disc(c, r.x + 60 + i * 28, r.y + 40 + ((t * 70 + i * 23) % 80), 2, '#7fd0ff');
      else for (let i = 0; i < 9; i++) { const q = (t * 2.4 + i / 9) % 1, a = hash(i + Math.floor(t * 2.4 + i / 9)) * 6.28; line(c, sx + Math.cos(a) * q * 18, sy + Math.sin(a) * q * 18 + q * q * 14, sx + Math.cos(a) * (q * 18 + 4), sy + Math.sin(a) * (q * 18 + 4) + q * q * 14, '#ffe08a', 1.5); }
      const bx = r.x + r.w - 15, by = r.y + 30 + Math.sin(t * 5) * 2;
      disc(c, bx, by, 11, '#d8402c'); text(c, '!', bx, by + 0.5, 15, '#fff', 'center', 800);
      hits.push({ x: bx - 14, y: by - 14, w: 28, h: 28, type: 'fault', kind: f.kind });
    }

    // selection, targets and tutorial pulse
    for (const r of ROOMS) {
      const label = w.targets && w.targets[r.id];
      if (label && w.hover === r.id) {
        c.lineWidth = 2.5; round(c, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6, 'rgba(255,220,130,0.13)', '#ffdc82');
        c.font = '800 12px "Barlow Semi Condensed", "Arial Narrow", sans-serif';
        const lw = c.measureText(label).width + 18;
        round(c, r.x + r.w / 2 - lw / 2, r.floor - 22, lw, 20, 10, '#ffdc82'); text(c, label, r.x + r.w / 2, r.floor - 12, 12, '#2a1c08', 'center', 800);
      } else if (w.selected && label) { c.lineWidth = 1; c.setLineDash([4, 5]); round(c, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6, null, 'rgba(255,220,130,0.35)'); c.setLineDash([]); }
      else if (w.hover === r.id) { c.lineWidth = 1.5; round(c, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6, null, 'rgba(255,240,215,0.55)'); }
    }
    for (const a of w.agents) {
      if (a.role !== 'tech') continue;
      const sel = w.selected === a.id;
      c.fillStyle = SKILL_COLOR[a.skill]; c.beginPath(); c.moveTo(a.x - 4, a.y - 36); c.lineTo(a.x + 4, a.y - 36); c.lineTo(a.x, a.y - 31); c.fill();
      if (sel) {
        c.lineWidth = 2; c.strokeStyle = '#fff2c2'; c.beginPath(); c.ellipse(a.x, a.y, 12, 4, 0, 0, 7); c.stroke();
        c.font = '800 11px "Barlow Semi Condensed", "Arial Narrow", sans-serif'; const lw = c.measureText(a.name).width + 12;
        round(c, a.x - lw / 2, a.y - 54, lw, 15, 4, '#fff2c2'); text(c, a.name, a.x, a.y - 46, 11, '#241a0a', 'center', 800);
      }
    }
    if (w.pulse) {
      const r = byId[w.pulse.room], a = w.pulse.agent && w.agents.find(q => q.id === w.pulse.agent);
      const q = 0.5 + 0.5 * Math.sin(t * 5);
      if (r) { c.lineWidth = 3 + q * 2; round(c, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 8, null, `rgba(255,214,90,${0.5 + q * 0.5})`); }
      if (a) { c.lineWidth = 3; c.strokeStyle = '#ffd65a'; c.beginPath(); c.arc(a.x, a.y - 16, 18 + q * 6, 0, 7); c.stroke(); }
    }
    if (w.drag) { person(c, Object.assign({}, w.drag.agent, { x: w.drag.x, y: w.drag.y + 14, moving: true, act: 'walk' }), t); }
  }

  /* ---------- portraits ---------- */
  const SKIN = ['#e8bd97', '#d39c72', '#b57c52', '#efcdb0', '#9a6844'];
  const F = (skin, hair, style, cloth, o) => Object.assign({ skin: SKIN[skin], hair, style, cloth }, o || {});
  const FACES = {
    ada: F(0, '#3a2418', 'bun', '#6b4750', { avatar: 'f05' }), teresa: F(1, '#2a1d16', 'bun', '#3e78a8', { avatar: 'f07', lines: true }), bruno: F(1, '#5a4a3c', 'crop', '#6d6f52', { avatar: 'm03', beard: '#5a4a3c', wide: true }),
    nino: F(2, '#17110d', 'curl', '#555a5e', { avatar: 'm07', stubble: true }), luca: F(0, '#6a4526', 'mop', '#8a5a3a', { avatar: 'm01' }), mother: F(3, '#8b6a52', 'long', '#586b8a', { avatar: 'f15', lines: true }),
    cook: F(3, '#a8552e', 'scarf', '#c9c2ae', { avatar: 'f01', wide: true }), vetted: F(3, '#9a948a', 'bald', '#3c4352', { avatar: 'mb4', glasses: true, lines: true, coat: true }),
    grower: F(2, '#3b2a1c', 'long', '#4f7a45', { avatar: 'f09', cap: '#7d8f4a' }), volunteer: F(4, '#14100e', 'bun', '#8f5f78', { avatar: 'fb1' }),
    neighbour: F(0, '#c9c4bc', 'bun', '#76615a', { avatar: 'f14', lines: true, glasses: true }), contractor: F(1, '#7a5a30', 'mop', '#b06a2c', { avatar: 'm02', cut: true }),
    w1: F(1, '#2a1d16', 'bun', '#3e78a8', { avatar: 'f07', lines: true }), w2: F(0, '#4a3322', 'crop', '#3e78a8', { avatar: 'm15', beard: '#4a3322' }), w3: F(2, '#17110d', 'bald', '#3e78a8', { avatar: 'm14', wide: true, stubble: true }),
    p1: F(3, '#4d4a46', 'short', '#b98f2c', { avatar: 'm13', lines: true, thin: true }), p2: F(4, '#17110d', 'curl', '#b98f2c', { avatar: 'm04', glasses: true }), p3: F(1, '#6a4526', 'mop', '#b98f2c', { avatar: 'm16', cap: '#a8442f' }),
    a1: F(0, '#a8552e', 'crop', '#3a8f76', { avatar: 'f12', wide: true }), a2: F(2, '#221712', 'braids', '#3a8f76', { avatar: 'f03' }), a3: F(3, '#b9b4ac', 'bald', '#3a8f76', { avatar: 'm05', beard: '#b9b4ac', lines: true })
  };
  /* the other adults of the refuge, one model each (the first eleven are the people met on the cards), and the children.
     The character set has four children, so two of the six are a second, darker take on a first. */
  const EXTRAS = 'f05 m03 m07 m01 f15 f01 mb4 f09 fb1 f14 m02 f02 m06 f04 m08 f06 m09 f08 m10 f10 m11 f11 m12 f13 m17 fb2 m18 f17 m19 fb3 m21'.split(' ');
  const KIDS = [['cf1'], ['cm1'], ['cf2'], ['cm2'], ['cf1', '#a98770'], ['cm1', '#a98770']];

  function lamps(c, size, t) {
    round(c, 0, 0, size, size, size * 0.12, '#131a26');
    for (let i = 0; i < 3; i++) {
      const x = size * (0.24 + i * 0.26), a = 0.65 + 0.35 * Math.sin((t || 0) * 2.5 + i * 2);
      glow(c, x, size * 0.45, size * 0.22, '255,190,90', 0.6 * a); disc(c, x, size * 0.45, size * 0.08, mix('#7a5420', '#ffdc96', a));
    }
    for (let i = 0; i < 5; i++) rect(c, size * 0.15, size * 0.68 + i * size * 0.045, size * 0.7, size * 0.015, '#2b374c');
  }

  /* draws into a size x size box at the origin; mood -1 angry, 0 neutral, 1 warm */
  function face(c, who, size, mood, t, flags) {
    flags = flags || {};
    if (who === 'custode') return lamps(c, size, t);
    const f = FACES[who] || FACES.neighbour;
    c.save(); round(c, 0, 0, size, size, size * 0.12); c.clip();
    c.scale(size / 100, size / 100);
    const bg = c.createLinearGradient(0, 0, 100, 100); bg.addColorStop(0, '#5a4636'); bg.addColorStop(1, '#1f1916'); rect(c, 0, 0, 100, 100, bg);
    glow(c, 18, 14, 70, '255,205,140', 0.3);
    const wx = f.wide ? 1.1 : f.thin ? 0.88 : 1;
    if (f.style === 'long' || f.style === 'braids') round(c, 50 - 30 * wx, 24, 60 * wx, 62, 24, f.hair);
    c.fillStyle = f.cloth; c.beginPath(); c.moveTo(8, 100); c.quadraticCurveTo(14, 74, 40, 72); c.lineTo(60, 72); c.quadraticCurveTo(86, 74, 92, 100); c.fill();
    rect(c, 42, 60, 16, 16, mix(f.skin, '#5a3826', 0.25));
    c.fillStyle = f.cloth; c.beginPath(); c.moveTo(38, 72); c.lineTo(50, f.coat ? 94 : 84); c.lineTo(62, 72); c.lineTo(68, 76); c.lineTo(50, 100); c.lineTo(32, 76); c.fill();
    disc(c, 50 - 22 * wx, 46, 5, f.skin); disc(c, 50 + 22 * wx, 46, 5, f.skin);
    c.fillStyle = f.skin; c.beginPath(); c.ellipse(50, 43, 22 * wx, 26, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(60,20,10,0.14)'; c.beginPath(); c.ellipse(60, 46, 11 * wx, 22, 0, 0, 7); c.fill();
    if (f.beard) { c.fillStyle = f.beard; c.beginPath(); c.moveTo(50 - 21 * wx, 46); c.quadraticCurveTo(50 - 18, 76, 50, 74); c.quadraticCurveTo(68, 76, 50 + 21 * wx, 46); c.quadraticCurveTo(50, 66, 50 - 21 * wx, 46); c.fill(); }
    if (f.stubble) for (let i = 0; i < 70; i++) rect(c, 34 + hash(i) * 32, 54 + hash(i + 1) * 13, 1, 1, 'rgba(30,20,12,0.45)');
    c.fillStyle = f.hair;
    if (f.style !== 'bald' && f.style !== 'scarf') { c.beginPath(); c.ellipse(50, 30, 23 * wx, 15, 0, Math.PI * 0.92, Math.PI * 2.08); c.fill(); }
    if (f.style === 'bald') { rect(c, 50 - 23 * wx, 32, 5, 12, f.hair); rect(c, 50 + 23 * wx - 5, 32, 5, 12, f.hair); }
    if (f.style === 'short') { c.beginPath(); c.moveTo(28, 40); c.quadraticCurveTo(36, 20, 66, 24); c.lineTo(73, 40); c.quadraticCurveTo(60, 26, 28, 40); c.fill(); }
    if (f.style === 'bun') disc(c, 50, 13, 9, f.hair);
    if (f.style === 'curl') for (let i = 0; i < 11; i++) disc(c, 28 + i * 4.4, 28 - Math.sin(i / 10 * Math.PI) * 10, 5.5, f.hair);
    if (f.style === 'mop') for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(30 + i * 8, 28, 6, 12, 0.4, 0, 7); c.fill(); }
    if (f.style === 'braids') for (const x of [26, 74]) for (let i = 0; i < 6; i++) disc(c, x, 46 + i * 7, 4.5, f.hair);
    if (f.style === 'scarf') { c.fillStyle = '#b5483a'; c.beginPath(); c.ellipse(50, 28, 25 * wx, 17, 0, Math.PI * 0.9, Math.PI * 2.1); c.fill(); disc(c, 74, 33, 6, '#b5483a'); rect(c, 33, 28, 6, 7, f.hair); }
    if (f.cap) { c.fillStyle = f.cap; c.beginPath(); c.ellipse(50, 27, 24 * wx, 13, 0, Math.PI, Math.PI * 2); c.fill(); rect(c, 50, 24, 34, 5, f.cap); }
    const m = mood || 0, blink = ((t || 0) + hash(who.length + who.charCodeAt(0)) * 5) % 4.2 < 0.13;
    for (const sx of [-1, 1]) {
      const x = 50 + sx * 9.5;
      if (blink || flags.asleep) rect(c, x - 3, 43, 6, 1.6, '#2a1a12'); else { c.fillStyle = '#f6efe6'; c.beginPath(); c.ellipse(x, 43, 4, 2.7, 0, 0, 7); c.fill(); disc(c, x + 0.5, 43, 1.9, '#2a1a12'); }
      line(c, x - 5, 37 - (m < 0 ? -sx * 2 : 0) - (m > 0 ? 1 : 0), x + 5, 37 - (m < 0 ? sx * 2 : 0) - (m > 0 ? 1 : 0), mix(f.hair, '#2a1a12', 0.5), 2.4);
      if (flags.tired) line(c, x - 4, 48.5, x + 4, 48.5, 'rgba(90,40,60,0.55)', 1.6);
    }
    line(c, 50, 44, 47.5, 54, 'rgba(80,35,15,0.45)', 1.6); line(c, 47.5, 54, 51, 55, 'rgba(80,35,15,0.45)', 1.6);
    c.beginPath(); c.moveTo(42, 62 - m * 1.5); c.quadraticCurveTo(50, 62 + m * 6, 58, 62 - m * 1.5); c.strokeStyle = '#7a3228'; c.lineWidth = 2.4; c.stroke();
    if (f.lines) { line(c, 38, 52, 41, 60, 'rgba(80,35,15,0.28)', 1.2); line(c, 62, 52, 59, 60, 'rgba(80,35,15,0.28)', 1.2); }
    if (f.glasses) { c.strokeStyle = '#191412'; c.lineWidth = 1.6; for (const x of [40.5, 59.5]) { c.beginPath(); c.arc(x, 43, 7.2, 0, 7); c.stroke(); } line(c, 47.5, 42, 52.5, 42, '#191412', 1.6); }
    if (f.cut) { line(c, 59, 30, 66, 36, '#a8352a', 2.5); rect(c, 58, 29, 7, 3, '#eee8da'); }
    if (flags.hurt) { rect(c, 27, 26, 46, 8, '#efeadc'); rect(c, 56, 27, 7, 6, '#b23b2e'); }
    c.restore();
  }

  /* ---------- illustrations ---------- */
  function backdrop(c, w, h, warm) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, warm ? '#4d3a2c' : '#222a38'); g.addColorStop(1, warm ? '#241a15' : '#10131b'); rect(c, 0, 0, w, h, g);
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(hash(i) * w, hash(i + 3) * h * 0.8, 3 + hash(i + 1) * 12, 2 + hash(i + 2) * 6, 0, 0, 7); c.fill(); }
    rect(c, 0, h - 34, w, 34, warm ? '#3a2c22' : '#1a1f2b'); rect(c, 0, h - 34, w, 3, '#8a7458');
  }
  const figure = (c, x, y, k, body, act, t, n) => { c.save(); c.translate(x, y); c.scale(k, k); person(c, { x: 0, y: 0, body, skin: SKIN[n % 5], hair: ['#2a1d16', '#6a4526', '#17110d', '#b9b4ac'][n % 4], act, face: 1, n, moving: false }, t); c.restore(); };

  const SCENES = {
    quake(c, w, h, t) { pipe(c, [[0, 40], [w * 0.5, 50], [w, 36]], '#7c6f5f', 9); c.beginPath(); c.moveTo(w * 0.3, 0); [[0.34, 40], [0.29, 66], [0.37, 90], [0.33, h - 34]].forEach(p => c.lineTo(w * p[0], p[1])); c.strokeStyle = '#05040a'; c.lineWidth = 5; c.stroke(); for (let i = 0; i < 26; i++) rect(c, w * 0.22 + hash(i) * w * 0.5, (t * (60 + hash(i + 1) * 80) + i * 31) % (h - 34), 3, 4, '#a89478'); },
    ladle(c, w, h, t) { round(c, w * 0.32, h - 90, 90, 56, 12, '#8f979d'); rect(c, w * 0.32 - 6, h - 92, 102, 7, '#b9c0c6'); line(c, w * 0.32 + 60, h - 90, w * 0.32 + 94, h - 138, '#c9ced4', 6); for (let i = 0; i < 5; i++) figure(c, w * 0.52 + i * 30, h - 34, 1.9, ['#6b4750', '#4a5d6c', '#6a6746'][i % 3], 'walk', t, i); },
    roll(c, w, h) { round(c, w * 0.34, 22, 150, h - 66, 4, '#e8ddc2'); for (let i = 0; i < 9; i++) rect(c, w * 0.34 + 16, 36 + i * 11, 60 + hash(i) * 55, 2.5, '#5b4a36'); for (let i = 0; i < 3; i++) { c.setLineDash([5, 4]); line(c, w * 0.34 + 16, 138 + i * 10, w * 0.34 + 134, 138 + i * 10, '#a8442f', 2); c.setLineDash([]); } },
    // she lies with her head on a pillow and an army blanket over her (her head was at the bare foot of the bed, her body a
    // grey slab); the one sitting with her has a stool under her rather than sitting on air
    bunk(c, w, h, t) {
      c.save(); c.translate(w * 0.34, h - 34); c.scale(2.6, 2.6); bunk(c, 0, 0, '#6c4a52');
      rect(c, 24, -16, 9, 4, '#d8d2c4');
      person(c, { x: 18, y: 0, body: '#555a5e', skin: SKIN[1], hair: '#6a4526', act: 'sleep', n: 1, child: false }, 0.5);
      round(c, 5, -16.5, 21, 7.5, 2.5, '#5c6352'); rect(c, 8, -16.2, 1, 7, '#2f3329'); rect(c, 10, -16.2, 1, 7, '#2f3329'); rect(c, 5, -10, 21, 1, '#3a3f33');
      c.restore();
      round(c, w * 0.66 - 19, h - 47, 22, 13, 2, '#5a4632'); rect(c, w * 0.66 - 19, h - 47, 22, 3, '#6e573e');
      figure(c, w * 0.66, h - 34, 2.2, '#586b8a', 'sit', t, 3); glow(c, w * 0.6, 50, 90, '255,200,130', 0.3);
    },
    cough(c, w, h, t) { for (let i = 0; i < 4; i++) figure(c, w * 0.3 + i * 55, h - 34, 2.2, ['#4a5d6c', '#76615a', '#55584a'][i % 3], i === 1 ? 'slump' : 'walk', t, i + 2); for (let i = 0; i < 30; i++) { const q = (t * 0.4 + i / 30) % 1; disc(c, w * 0.4 + q * 140, h - 90 - q * 20 + (hash(i) - 0.5) * 50 * q, 2.2, `rgba(190,220,120,${1 - q})`); } },
    drain(c, w, h, t) { rect(c, w * 0.34, 44, 120, h - 78, '#05060a'); for (let i = 0; i < 7; i++) line(c, w * 0.34 + 8 + i * 17, 44, w * 0.34 + 8 + i * 17, h - 34, '#6b6a66', 4); line(c, w * 0.34, 84, w * 0.34 + 120, 84, '#6b6a66', 4); for (let i = 0; i < 4; i++) disc(c, w * 0.34 + 40 + i * 14, h - 34 - ((t * 20 + i * 9) % 24), 2, '#7fd0ff'); },
    cans(c, w, h) { glow(c, w * 0.48, h - 60, 120, '255,210,140', 0.35); for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) { const x = w * 0.34 + i * 30 + r * 15, y = h - 60 - r * 26; round(c, x, y, 26, 26, 5, ['#8f9aa3', '#a6894f'][(i + r) % 2]); rect(c, x, y + 9, 26, 8, '#5f6b45'); } },
    leaf(c, w, h, t) { for (let i = 0; i < 9; i++) { const x = w * 0.28 + i * 27, y = h - 44; rect(c, x - 12, y, 26, 10, '#59636b'); const col = mix('#5fd05a', '#9a8a30', i / 8); line(c, x, y, x + Math.sin(t + i) * 3, y - 50, col, 3); disc(c, x - 7, y - 30 + i, 8, col); disc(c, x + 7, y - 44 + i * 2, 8, col); } pipe(c, [[w * 0.2, h - 22], [w * 0.8, h - 22]], '#8a8a40', 7); },
    door(c, w, h, t) { round(c, w * 0.38, 28, 110, h - 62, 8, '#3f454c', '#9099a3'); rect(c, w * 0.38 + 8, 36, 40, h - 70, '#f0d9a0'); glow(c, w * 0.38 + 28, 100, 110, '255,220,150', 0.5); for (let i = 0; i < 3; i++) figure(c, w * 0.38 + 18 + i * 15, h - 34, 2, '#0d0b0b', 'walk', t, i); disc(c, w * 0.38 + 84, 90, 12, '#b79a5b'); },
    fire(c, w, h, t) { rect(c, w * 0.34, h - 70, 130, 9, '#8a6b49'); rect(c, w * 0.34 + 10, h - 61, 7, 27, '#52402c'); rect(c, w * 0.34 + 112, h - 61, 7, 27, '#52402c'); for (let i = 0; i < 16; i++) { const x = w * 0.34 + 36 + hash(i) * 60, q = (t * (0.7 + hash(i + 1)) + hash(i + 2)) % 1; disc(c, x + Math.sin(t * 6 + i) * 4, h - 76 - q * 46, 10 * (1 - q), `rgba(255,${Math.round(210 - q * 160)},60,0.85)`); disc(c, x + q * 20, h - 120 - q * 40, 9 + q * 10, `rgba(40,40,45,${0.3 * (1 - q)})`); } glow(c, w * 0.34 + 66, h - 80, 120, '255,120,40', 0.4); },
    gavel(c, w, h, t) { for (let i = 0; i < 7; i++) { figure(c, w * 0.26 + i * 36, h - 34, 1.9, ['#6b4750', '#4a5d6c', '#6a6746'][i % 3], i % 2 ? 'argue' : 'walk', t, i); } c.save(); c.translate(w * 0.5, 46); c.rotate(-0.5 + Math.max(0, Math.sin(t * 3)) * 0.5); round(c, -26, -11, 52, 22, 5, '#a8794a'); rect(c, -4, 10, 8, 44, '#7d5934'); c.restore(); },
    candle(c, w, h, t) { rect(c, w * 0.26, h - 58, 230, 8, '#8a6b49'); for (let i = 0; i < 5; i++) { const x = w * 0.26 + 25 + i * 45; rect(c, x, h - 82, 7, 24, '#eee3c8'); glow(c, x + 3, h - 90, 44, '255,200,110', 0.45); c.fillStyle = '#ffd36b'; c.beginPath(); c.ellipse(x + 3.5, h - 89 + Math.sin(t * 9 + i) * 0.8, 3.5, 8, 0, 0, 7); c.fill(); } },
    council(c, w, h, t) { c.fillStyle = '#7a5b3c'; c.beginPath(); c.ellipse(w / 2, h - 46, w * 0.34, 14, 0, 0, 7); c.fill(); for (let i = 0; i < 9; i++) figure(c, w * 0.18 + i * w * 0.08, h - 38, 1.6, ['#6b4750', '#4a5d6c', '#6a6746'][i % 3], 'sit', t, i); }
  };
  function vignette(c, kind, w, h, t) {
    backdrop(c, w, h, !['drain', 'quake', 'door'].includes(kind));
    (SCENES[kind] || SCENES.council)(c, w, h, t);
  }

  function title(c, w, h, t) {
    const ground = h * 0.4;
    const g = c.createLinearGradient(0, 0, 0, ground); g.addColorStop(0, '#0b0a16'); g.addColorStop(0.7, '#43202a'); g.addColorStop(1, '#c4582a'); rect(c, 0, 0, w, ground, g);
    glow(c, w * 0.8, ground, h * 0.5, '255,150,60', 0.55 + 0.08 * Math.sin(t * 1.3));
    for (let i = 0; i < 5; i++) { const q = (t * 0.07 + i * 0.37) % 1, x = w * (0.2 + hash(i) * 0.7) + q * 220, y = q * ground * 0.8; line(c, x, y, x - 46, y - 30, `rgba(255,190,120,${0.7 * (1 - q)})`, 2); }
    for (const [col, base, amp, seed] of [['#2a1620', 0.9, 46, 1], ['#150d12', 0.97, 30, 7]]) {
      c.beginPath(); c.moveTo(0, ground + 20);
      for (let x = 0; x <= w + 40; x += 40) c.lineTo(x, ground * base - Math.abs(Math.sin(x / 210 + seed)) * amp - hash(x + seed) * 16);
      c.lineTo(w, ground + 20); c.fillStyle = col; c.fill();
    }
    const hx = w * 0.16;
    line(c, hx, ground, hx + 26, ground - 92, '#050304', 5); line(c, hx + 62, ground, hx + 36, ground - 92, '#050304', 5); line(c, hx + 9, ground - 32, hx + 53, ground - 32, '#050304', 3); line(c, hx + 17, ground - 60, hx + 45, ground - 60, '#050304', 3);
    c.strokeStyle = '#050304'; c.lineWidth = 4; c.beginPath(); c.arc(hx + 31, ground - 92, 13, 0, 7); c.stroke();
    const rg = c.createLinearGradient(0, ground, 0, h); rg.addColorStop(0, '#241a16'); rg.addColorStop(1, '#0a0807'); rect(c, 0, ground, w, h - ground, rg);
    for (let i = 0; i < 320; i++) { c.fillStyle = 'rgba(255,210,170,0.045)'; c.beginPath(); c.ellipse(hash(i) * w, ground + hash(i + 4) * (h - ground), 2 + hash(i + 1) * 9, 1 + hash(i + 2) * 4, 0, 0, 7); c.fill(); }
    const lh = (h - ground - 20) / 7, sx = w * 0.5;
    line(c, sx, ground - 4, sx, ground + lh * 6.2, '#6d5b44', 5);
    for (let i = 0; i < 7; i++) {
      const y = ground + 14 + i * lh, rw = Math.min(w * 0.36, 440) - Math.abs(i - 3) * 22;
      for (const dir of [-1, 1]) {
        const x = dir < 0 ? sx - 12 - rw : sx + 12;
        if (i === 6) { round(c, x, y, rw, lh - 8, 6, '#0c0a09', '#2e251d'); continue; }
        const flick = hash(i * 2 + dir + Math.floor(t * 3)) > 0.97 ? 0.7 : 1;
        round(c, x, y, rw, lh - 8, 6, mix('#1a1620', i === 4 ? '#5a3a66' : '#7a5c42', flick));
        glow(c, x + rw / 2, y + 6, rw * 0.5, i === 4 ? '220,130,255' : '255,205,140', 0.22 * flick);
        rect(c, x, y + lh - 11, rw, 3, '#8a7458');
        for (let k = 0; k < 4; k++) {
          const n = i * 8 + k + (dir > 0 ? 4 : 0), px = x + 20 + ((hash(n) * (rw - 40) + Math.sin(t * (0.25 + hash(n + 1) * 0.3) + n) * 30 + rw) % (rw - 30));
          figure(c, px, y + lh - 11, Math.min(1, (lh - 14) / 34), ['#c9a05a', '#6d8aa8', '#9a6a74', '#6f9a6a'][n % 4], 'walk', t, n);
        }
      }
    }
    for (let i = 0; i < 160; i++) { const sp = 12 + hash(i) * 22; rect(c, (hash(i + 5) * w + t * sp * 0.5) % w, (hash(i + 9) * ground + t * sp) % ground, 2, 2, `rgba(230,210,200,${0.15 + hash(i + 2) * 0.4})`); }
  }

  function ending(c, kind, w, h, t) {
    backdrop(c, w, h, ['held', 'thin', 'removed', 'divided'].includes(kind));
    const crowd = (n, from, step, act) => { for (let i = 0; i < n; i++) figure(c, from + i * step, h - 34 - (i % 2) * 3, 2, ['#6b4750', '#4a5d6c', '#6a6746', '#9a6a3a'][i % 4], act, t, i); };
    if (kind === 'held' || kind === 'thin') {
      for (let i = 0; i < 6; i++) glow(c, w * (0.1 + i * 0.16), 20, 130, '255,215,150', kind === 'held' ? 0.35 : 0.14);
      // the people stand behind the long planter, so the shoots are in front of their chests (drawn at head height
      // and over them, the shoots read as green caps)
      crowd(kind === 'held' ? 20 : 11, w * 0.09, kind === 'held' ? w * 0.043 : w * 0.08, 'walk');
      rect(c, w * 0.08, h - 46, w * 0.84, 12, '#8a6b49'); rect(c, w * 0.08, h - 46, w * 0.84, 3, '#a8865c');
      for (let i = 0; i < 14; i++) { const x = w * 0.12 + i * w * 0.056; line(c, x, h - 46, x, h - 46 - (kind === 'held' ? 14 : 6), '#5fd05a', 3); disc(c, x + 3, h - 46 - (kind === 'held' ? 16 : 7), kind === 'held' ? 5 : 2, '#5fd05a'); }
    } else if (kind === 'divided') {
      crowd(6, w * 0.07, w * 0.055, 'argue'); crowd(6, w * 0.64, w * 0.055, 'argue');
      c.setLineDash([9, 7]); line(c, w / 2, 14, w / 2, h - 10, '#d8402c', 4); c.setLineDash([]);
    } else if (kind === 'removed') {
      crowd(14, w * 0.06, w * 0.043, 'argue'); figure(c, w * 0.85, h - 34, 2.4, '#6b4750', 'slump', t, 0);
      c.strokeStyle = '#e0bb60'; c.lineWidth = 8; c.beginPath(); c.arc(w * 0.5, 52, 18, 0, 7); c.stroke(); line(c, w * 0.5 + 18, 52, w * 0.5 + 88, 52, '#e0bb60', 8); line(c, w * 0.5 + 70, 52, w * 0.5 + 70, 72, '#e0bb60', 8); line(c, w * 0.5 + 86, 52, w * 0.5 + 86, 66, '#e0bb60', 8);
    } else if (kind === 'water') {
      round(c, w * 0.36, 26, w * 0.28, h - 60, 12, '#0e151b', '#9aa6ae');
      c.beginPath(); c.moveTo(w * 0.42, h - 38); [[0.45, 46], [0.49, 40], [0.52, 52], [0.58, 38]].forEach(p => c.lineTo(w * p[0], h - p[1])); c.strokeStyle = '#6a5540'; c.lineWidth = 3; c.stroke();
      const q = (t * 0.4) % 1; disc(c, w * 0.5, 34 + q * q * (h - 80), 3.5, '#7fd0ff');
    } else if (kind === 'flood') {
      for (let i = 0; i < 4; i++) round(c, w * (0.14 + i * 0.19), 50, 70, h - 84, 24, '#4a5058', '#6b737c');
      c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 12) c.lineTo(x, h * 0.56 + Math.sin(x / 40 + t * 2) * 5); c.lineTo(w, h); c.fillStyle = 'rgba(40,110,170,0.75)'; c.fill();
    } else if (kind === 'heat') {
      for (let i = 0; i < 12; i++) glow(c, w * hash(i), h - 10, 90 + hash(i + 1) * 60, '255,80,20', 0.3 + 0.1 * Math.sin(t * 3 + i));
      for (let i = 0; i < 9; i++) { c.beginPath(); for (let y = h - 36; y > 10; y -= 8) c.lineTo(w * (0.08 + i * 0.105) + Math.sin(y / 14 + t * 4 + i) * 6, y); c.strokeStyle = 'rgba(255,200,140,0.35)'; c.lineWidth = 2; c.stroke(); }
    } else {
      for (let i = 0; i < 3; i++) { const x = w * (0.34 + i * 0.16); disc(c, x, 60, 12, i === 0 ? '#ffdc96' : '#3a2a1c'); if (i === 0) glow(c, x, 60, 60, '255,190,90', 0.5); }
      crowd(7, w * 0.2, w * 0.095, 'sit'); rect(c, 0, 0, w, h, 'rgba(140,130,50,0.18)');
    }
  }

  window.Art = { FACES, EXTRAS, KIDS, W, H, SHAFT, LEVELS, ROOMS, byId, FAULT_ROOM, SKILL_COLOR, SKIN, scene, face, vignette, title, ending, mix, hash };
})();
