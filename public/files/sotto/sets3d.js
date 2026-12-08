/* The sets of the 3D stage: rock, surface, shaft and every room, modelled in code.
 * Pictures only: placement and looks are game drawing, not world facts. Called once by stage3d.js. */
window.Sets3D = function (C) {
  'use strict';
  const { T, B, rooms, dyn, X, Y, scene, MAT, lit, hash, RoundedBoxGeometry } = C;
  const D = 6, PI = Math.PI, A = window.Art;
  const WARM = '#ffd9a0', COOL = '#dff1ff', AMBER = '#ffb347', MAG = '#ff62e0', GREEN = '#8dff9a', CYAN = '#7fe9ff', RED = '#ff3a2a';
  const STEEL = '#6f767c', DARK = '#26282b', IRON = '#3b3f44', WOOD = '#7a5636', WOOD2 = '#5a3f28', CONC = '#8a8378', YEL = '#d8a520';
  const pick = (arr, n) => arr[Math.floor(hash(n) * arr.length) % arr.length];
  const upd = [];

  /* ---------- small parts ---------- */
  function strip(x, z, len, col, k, rad) {
    const h = B.room.h; len = len || 1.5;
    B.box('paint', '#3a3d40', len + 0.16, 0.06, 0.2, x, h - 0.24, z);
    B.cy('metal', IRON, 0.012, 0.2, x - len / 2 + 0.1, h - 0.2, z, 1); B.cy('metal', IRON, 0.012, 0.2, x + len / 2 - 0.1, h - 0.2, z, 1);
    B.rb('lamp', col || WARM, len, 0.07, 0.13, x, h - 0.31, z, 0.03);
    B.lampAt(x, h - 1.0, rad || Math.max(6, h * 1.5), k);
  }
  function pendant(x, z, drop, col, k, rad) {
    const h = B.room.h;
    B.cy('matte', DARK, 0.012, drop, x, h - drop, z, 1);
    B.cn('paint', '#2f3a36', 0.3, 0.2, x, h - drop - 0.2, z);
    B.sp('lamp', col || WARM, 0.085, x, h - drop - 0.2, z);
    B.lampAt(x, h - drop - 0.7, rad || 6, k);
  }
  function emerg(x) { const h = B.room.h; B.box('paint', DARK, 0.2, 0.08, 0.14, x, h - 0.1, -5.82); B.rb('emerg', RED, 0.14, 0.07, 0.1, x, h - 0.17, -5.8, 0.03); }
  function crate(x, y, z, s, col, ry) {
    col = col || '#8a6a43';
    B.box('matte', col, s, s * 0.8, s, x, y, z, ry);
    B.box('matte', '#5a4228', s * 1.04, s * 0.09, s * 1.04, x, y + s * 0.07, z, ry); B.box('matte', '#5a4228', s * 1.04, s * 0.09, s * 1.04, x, y + s * 0.62, z, ry);
  }
  function barrel(x, y, z, col, r, h) {
    r = r || 0.29; h = h || 0.88;
    B.cy('paint', col, r, h, x, y, z);
    for (const q of [0.03, 0.33, 0.66, 0.97]) B.cy('metal', '#4a4e52', r * 1.04, 0.035, x, y + h * q - 0.017, z);
    B.cy('metal', '#33363a', 0.05, 0.03, x + r * 0.5, y + h, z);
  }
  function sack(x, y, z, col, ry) { B.raw('matte', col || '#b9a47c', B.G.sph, x, y + 0.14, z, 0, ry || 0, 0, 0.42, 0.15, 0.27); }
  function chair(x, z, ry, col, back) {
    col = col || WOOD2; ry = ry || 0; back = back || 0.5;
    const s = Math.sin(ry), c = Math.cos(ry);
    B.box('matte', col, 0.42, 0.05, 0.42, x, 0.43, z, ry);
    B.box('matte', col, 0.42, back, 0.05, x - s * 0.19, 0.48, z - c * 0.19, ry);
    for (const [a, b] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) B.box('matte', '#3a2c20', 0.04, 0.43, 0.04, x + a * c + b * s, 0, z - a * s + b * c);
  }
  function table(x, z, w, d, col, h) {
    h = h || 0.76; col = col || WOOD;
    B.rb('paint', col, w, 0.07, d, x, h - 0.07, z, 0.025);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('matte', '#3a2c20', 0.07, h - 0.07, 0.07, x + a * (w / 2 - 0.1), 0, z + b * (d / 2 - 0.1));
  }
  function bunk(x, z, n, metal) {
    const fr = metal ? '#4d555c' : '#6e5a47', k = metal ? 'metal' : 'matte';
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(k, fr, 0.07, 2.05, 0.07, x + a * 1.0, 0, z + b * 0.44);
    for (const y of [0.3, 1.4]) {
      B.box(k, fr, 2.06, 0.08, 0.92, x, y, z);
      B.rb('matte', '#d9d2c2', 1.96, 0.13, 0.84, x, y + 0.07, z, 0.05);
      B.rb('matte', '#efe9dc', 0.42, 0.1, 0.56, x + 0.72, y + 0.19, z, 0.045);
      B.rb('matte', pick(['#8a4a3c', '#3f6a78', '#7a6a3a', '#5a4a78', '#3f7058', '#8a6a4a'], n * 3 + y), 0.9, 0.09, 0.88, x - 0.5, y + 0.17, z, 0.04);
      B.box(k, fr, 0.05, 0.3, 0.92, x - 1.0, y + 0.1, z); B.box(k, fr, 0.05, 0.3, 0.92, x + 1.0, y + 0.1, z);
    }
    for (let i = 0; i < 4; i++) B.box(k, fr, 0.04, 0.04, 0.3, x - 1.02, 0.55 + i * 0.26, z + 0.3);       // rungs
  }
  function cot(x, z, h, blanket) {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cy('metal', '#b8bdc2', 0.022, h - 0.1, x + a * 0.9, 0, z + b * 0.38, 1);
    B.box('metal', '#aeb4b9', 1.9, 0.04, 0.84, x, h - 0.14, z);
    B.rb('matte', '#f1eee6', 1.86, 0.11, 0.8, x, h - 0.1, z, 0.045);
    B.rb('matte', '#ffffff', 0.4, 0.09, 0.5, x + 0.7, h, z, 0.04);
    if (blanket) B.rb('matte', blanket, 0.7, 0.07, 0.82, x - 0.55, h, z, 0.03);
  }
  function locker(x, z, col, h) {
    h = h || 1.9;
    B.rb('paint', col, 0.5, h, 0.48, x, 0, z, 0.02);
    B.box('paint', '#2a2d2f', 0.012, h - 0.2, 0.01, x - 0.02, 0.1, z + 0.245);
    for (let i = 0; i < 3; i++) B.box('paint', '#22262a', 0.22, 0.015, 0.01, x, h - 0.2 - i * 0.05, z + 0.245);
    B.box('metal', '#b8bdc2', 0.03, 0.1, 0.03, x + 0.17, h * 0.5, z + 0.25);
  }
  function cabinet(x, z, w, h, d, col, n) {
    B.rb('paint', col, w, h, d, x, 0, z, 0.025);
    B.box('paint', '#22262a', 0.012, h - 0.24, 0.012, x, 0.12, z + d / 2);
    B.box('metal', '#c7cbd0', 0.03, 0.16, 0.03, x + 0.06, h * 0.52, z + d / 2 + 0.01);
    B.box('paint', '#15181b', w * 0.6, 0.22, 0.012, x, h - 0.5, z + d / 2);
    for (let i = 0; i < 4; i++) B.box('glow', pick(['#42ff7a', '#42ff7a', '#ffb347', '#ff4a3a'], n * 7 + i), 0.035, 0.035, 0.012, x - w * 0.22 + i * w * 0.15, h - 0.2, z + d / 2 + 0.004);
    for (let i = 0; i < 5; i++) B.box('paint', '#22262a', w * 0.7, 0.014, 0.012, x, 0.2 + i * 0.05, z + d / 2);
  }
  function ladder(x, z, y0, y1, col, cage) {
    col = col || '#9a8a5e';
    for (const a of [-0.22, 0.22]) B.cy('metal', col, 0.025, y1 - y0, x + a, y0, z, 1);
    for (let y = y0 + 0.2; y < y1 - 0.05; y += 0.3) B.cx('metal', col, 0.016, 0.44, x, y, z);
    if (cage) for (let y = y0 + 2.4; y < y1 - 0.3; y += 1.15) B.raw('metal', '#6b6452', C.arc, x, y, z + 0.02, PI / 2, 0, 0);
  }
  function rail(x0, x1, y, z) {
    const n = Math.max(1, Math.round((x1 - x0) / 1.3));
    for (let i = 0; i <= n; i++) B.cy('metal', YEL, 0.022, 1.0, x0 + (x1 - x0) * i / n, y, z, 1);
    B.cx('metal', YEL, 0.024, x1 - x0, (x0 + x1) / 2, y + 1.0, z); B.cx('metal', YEL, 0.016, x1 - x0, (x0 + x1) / 2, y + 0.52, z);
  }
  function valve(x, y, z, axis, col) {
    col = col || '#c0392b';
    B.to('paint', col, 0.13, 0.022, x, y, z, axis || 'z');
    if (axis === 'y') { B.box('paint', col, 0.26, 0.02, 0.03, x, y - 0.01, z); B.box('paint', col, 0.03, 0.02, 0.26, x, y - 0.01, z); B.cy('metal', IRON, 0.025, 0.14, x, y - 0.14, z, 1); }
    else { B.box('paint', col, 0.26, 0.03, 0.02, x, y - 0.015, z); B.box('paint', col, 0.03, 0.26, 0.02, x, y - 0.13, z); B.cz('metal', IRON, 0.025, 0.14, x, y, z - 0.07); }
  }
  function monitor(x, y, z, w, h, col, ry) {
    B.rb('paint', '#1b1d20', w + 0.06, h + 0.06, 0.07, x, y, z, 0.02, ry);
    B.box('lamp', col, w, h, 0.012, x + Math.sin(ry || 0) * 0.04, y + 0.03, z + Math.cos(ry || 0) * 0.04, ry);
    B.box('paint', '#1b1d20', 0.06, 0.12, 0.05, x, y - 0.12, z); B.box('paint', '#1b1d20', 0.26, 0.02, 0.16, x, y - 0.13, z);
  }
  function hazard(x0, x1, z, d) {
    const n = Math.round((x1 - x0) / 0.3);
    for (let i = 0; i < n; i++) B.box('paint', i % 2 ? '#1c1c1c' : YEL, 0.3, 0.012, d || 0.18, x0 + 0.15 + i * 0.3, 0.001, z);
  }
  function frost(x, y, z, r) { B.sp('matte', '#e9f6fb', r, x, y, z, 0.28); }
  const dynMesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(B.wx(x), B.wy(y), z); scene.add(m); return m; };
  const glowMat = hex => { const m = new T.MeshBasicMaterial({ color: hex }); m.userData.base = new T.Color(hex); return m; };
  const setGlow = (m, k) => m.color.copy(m.userData.base).multiplyScalar(k);

  // half hoop for ladder cages
  C.arc = new T.TorusGeometry(0.36, 0.014, 6, 16, PI);

  /* ---------- the shell of a room ---------- */
  function shell(id, o) {
    const R = rooms[id], w = R.w, h = R.h;
    B.o(R.x0, R.fy, R);
    const endL = R.r.x === 36, endR = R.r.x + R.r.w === 1244, atShaft = R.r.x + R.r.w === 598;
    B.box('matte', o.floor, w + (atShaft || endR ? 0 : 0.3), 0.3, D, w / 2 + (atShaft || endR ? 0 : 0.15), -0.3, -D / 2);
    B.box('matte', o.ceil || '#4a4744', w + 0.3, 0.12, D, w / 2 + 0.15, h, -D / 2);
    B.box('matte', o.wall, w + 0.3, h, 0.2, w / 2, 0, -D - 0.1);
    if (endL) B.box('matte', o.wall, 0.2, h, D, -0.1, 0, -D / 2);
    if (endR) B.box('matte', o.wall, 0.2, h, D, w + 0.1, 0, -D / 2);
    else if (!atShaft) {
      B.box('matte', o.wall, 0.3, h, 2.9, w + 0.15, 0, -4.55); B.box('matte', o.wall, 0.3, h, 0.3, w + 0.15, 0, -0.15);
      B.box('matte', o.wall, 0.3, h - 2.3, 2.8, w + 0.15, 2.3, -1.7);
      B.box('paint', '#3c3f42', 0.34, 0.08, 2.84, w + 0.15, 2.26, -1.7);
    }
    // trim: skirting, a painted band, beams and pilasters
    B.box('matte', '#2b2a29', w, 0.16, 0.04, w / 2, 0, -5.97);
    if (o.accent) B.box('paint', o.accent, w, 0.1, 0.025, w / 2, 1.18, -5.985);
    const n = Math.max(1, Math.round(w / 3.4));
    for (let i = 0; i <= n; i++) {
      const x = clamp(w * i / n, 0.1, w - 0.1);
      B.box('matte', o.beam || '#3d3b39', 0.16, 0.2, D, x, h - 0.2, -D / 2);
      B.box('matte', o.pil || o.wall, 0.22, h, 0.09, x, 0, -5.95);
    }
    B.box('metal', '#3a3d40', w, 0.05, 0.1, w / 2, -0.02, -0.05);
    // conduit along the back wall, with clips
    B.cx('metal', '#5a5f64', 0.03, w, w / 2, h - 0.42, -5.94);
    for (let x = 0.8; x < w; x += 1.6) B.box('metal', '#44484c', 0.05, 0.1, 0.06, x, h - 0.47, -5.95);
    emerg(w - 0.7);
    return R;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* =====================================================================================
   * LEVEL 1  THRESHOLD
   * ===================================================================================== */
  (function door() {
    const R = shell('door', { wall: '#6b7068', floor: '#474946', accent: YEL }), h = R.h;
    const cx = 3.2, cy = 1.72, z = -5.9;
    B.cz('paint', '#33373b', 1.62, 0.3, cx, cy, z + 0.05);                         // collar in the wall
    B.to('metal', '#8b9298', 1.6, 0.09, cx, cy, z + 0.22);
    B.cz('paint', '#5a646d', 1.42, 0.42, cx, cy, z + 0.4);                         // the door itself
    B.cz('paint', '#6c7781', 1.08, 0.1, cx, cy, z + 0.65);
    B.to('metal', '#9aa1a8', 1.26, 0.05, cx, cy, z + 0.62);
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; B.cz('metal', '#b9bfc5', 0.075, 0.12, cx + Math.cos(a) * 1.26, cy + Math.sin(a) * 1.26, z + 0.66); }
    for (let i = 0; i < 4; i++) B.box('metal', '#8b9298', 0.13, 2.3, 0.07, cx, cy, z + 0.72, 0, 0, i * PI / 4);   // locking bars
    B.cz('metal', '#3b4046', 0.3, 0.2, cx, cy, z + 0.82);
    B.to('metal', '#d0d4d8', 0.46, 0.04, cx, cy, z + 0.98);                          // hand wheel
    for (let i = 0; i < 3; i++) B.box('metal', '#d0d4d8', 0.05, 0.9, 0.04, cx, cy, z + 0.98, 0, 0, i * PI / 3);
    B.cz('metal', '#e2e5e8', 0.08, 0.3, cx, cy, z + 0.92);
    B.cy('metal', '#4a5057', 0.13, 2.9, cx + 1.82, 0.25, z + 0.55);                  // hinge post and arms
    B.box('metal', '#4a5057', 1.0, 0.16, 0.14, cx + 1.3, cy + 0.75, z + 0.6); B.box('metal', '#4a5057', 1.0, 0.16, 0.14, cx + 1.3, cy - 0.9, z + 0.6);
    B.box('matte', '#3a3d3f', 3.6, 0.22, 0.9, cx, 0, z + 0.55);                      // step
    hazard(1.4, 5.0, -4.85, 0.22);
    B.box('paint', DARK, 0.3, 0.16, 0.2, cx, h - 0.46, z + 0.3); B.sp('glow', '#ff8a2a', 0.1, cx, h - 0.5, z + 0.36);
    B.sign('LEVEL 1  THRESHOLD', 2.2, 8.2, 2.48, -5.88, { fg: '#e8dcc0' });          // below the line of the ceiling strip, which hid its top
    // the two-key post
    B.box('paint', '#40464c', 0.26, 1.05, 0.24, 5.75, 0, -4.9); B.box('paint', '#1d2024', 0.36, 0.3, 0.07, 5.75, 1.05, -4.82, 0, -0.5);
    B.sp('glow', '#ffb347', 0.035, 5.66, 1.16, -4.74); B.sp('glow', '#58b7ff', 0.035, 5.84, 1.16, -4.74);
    // watch desk and lockers
    for (let i = 0; i < 4; i++) locker(7.2 + i * 0.54, -5.6, i % 2 ? '#55625a' : '#4c5850');
    B.rb('paint', '#4a4f50', 1.7, 0.78, 0.7, 9.7, 0, -4.3, 0.03); monitor(9.6, 0.95, -4.35, 0.5, 0.32, '#66d9c0', 0.2);
    chair(9.7, -3.55, PI, '#30363a');
    B.box('matte', '#5d4a36', 1.6, 0.05, 0.34, 8.0, 0.45, -3.9); B.box('matte', '#3a2c20', 0.06, 0.45, 0.3, 7.3, 0, -3.9); B.box('matte', '#3a2c20', 0.06, 0.45, 0.3, 8.7, 0, -3.9);
    barrel(0.6, 0, -4.9, '#7a3b2c'); crate(0.75, 0, -3.9, 0.6, null, 0.3);
    strip(3.2, -3.4, 1.6, COOL); strip(8.4, -3.4, 1.6, COOL);
  })();

  (function airlock() {
    const R = shell('airlock', { wall: '#63706c', floor: '#3f4544', accent: '#2f8f8a' }), w = R.w, h = R.h;
    for (let i = 0; i < 3; i++) {                                                  // decontamination arches
      const x = 2.6 + i * 3.0;
      for (const z of [-4.9, -3.3]) { B.cy('metal', YEL, 0.045, 2.5, x, 0, z, 1); B.sp('metal', YEL, 0.05, x, 2.5, z); }
      B.cz('metal', YEL, 0.045, 1.6, x, 2.5, -4.1);
      for (let k = 0; k < 4; k++) { B.cn('metal', '#c9ced2', 0.06, 0.1, x, 2.36, -4.7 + k * 0.4, true); }
      for (const z of [-4.9, -3.3]) for (const y of [0.8, 1.5]) B.sp('metal', '#c9ced2', 0.045, x + 0.06, y, z);
      B.box('metal', '#24282a', 1.5, 0.02, 1.5, x, 0.001, -4.1);
      for (let k = 0; k < 6; k++) B.box('metal', '#565c60', 1.5, 0.025, 0.04, x, 0.005, -4.75 + k * 0.26);
    }
    B.pipe('paint', '#b23a2e', 0.06, [[0.3, h - 0.75, -5.8], [9.2, h - 0.75, -5.8]]);
    B.pipe('paint', '#3a78b2', 0.05, [[0.3, h - 0.95, -5.8], [9.2, h - 0.95, -5.8]]);
    for (let i = 0; i < 3; i++) B.pipe('paint', '#b23a2e', 0.04, [[2.6 + i * 3, h - 0.75, -5.8], [2.6 + i * 3, h - 0.75, -4.9], [2.6 + i * 3, 2.55, -4.9]], false);
    valve(1.2, h - 0.75, -5.7); valve(5.4, h - 0.95, -5.7, 'z', '#2a5f9a');
    // glass screen before the clean side
    B.box('metal', '#4d5357', 0.1, h, 0.1, 10.5, 0, -3.2); B.box('metal', '#4d5357', 0.1, 0.1, 2.8, 10.5, 2.3, -4.6); B.box('metal', '#4d5357', 0.1, 0.12, 2.8, 10.5, 0, -4.6);
    B.box('glass', '#fff', 0.03, 2.2, 2.7, 10.5, 0.1, -4.6); B.box('glass', '#fff', 0.03, h - 2.4, 2.7, 10.5, 2.4, -4.6);
    // suits on a rail, boots under them
    B.cx('metal', '#9aa1a8', 0.025, 5.4, 13.6, 2.25, -5.5);
    const SUIT = ['#d98a1e', '#d9b21e', '#d98a1e', '#c9c9c0', '#d9b21e', '#d98a1e', '#c9c9c0'];
    for (let i = 0; i < 7; i++) {
      const x = 11.3 + i * 0.75, c = SUIT[i];
      B.cy('metal', '#9aa1a8', 0.01, 0.18, x, 2.08, -5.5, 1);
      B.rb('matte', c, 0.5, 0.82, 0.24, x, 1.25, -5.5, 0.1); B.sp('matte', c, 0.19, x, 2.02, -5.48, 1.1);
      B.rb('gloss', '#1d2a30', 0.2, 0.13, 0.05, x, 1.95, -5.31, 0.02);
      B.rb('matte', c, 0.19, 0.75, 0.2, x - 0.13, 0.5, -5.5, 0.06); B.rb('matte', c, 0.19, 0.75, 0.2, x + 0.13, 0.5, -5.5, 0.06);
      B.rb('matte', c, 0.13, 0.7, 0.16, x - 0.33, 1.3, -5.5, 0.05); B.rb('matte', c, 0.13, 0.7, 0.16, x + 0.33, 1.3, -5.5, 0.05);
      B.rb('gloss', '#22262a', 0.2, 0.3, 0.3, x, 0, -5.42, 0.05);
    }
    B.box('matte', '#5d4a36', 3.2, 0.06, 0.4, 13.6, 0.45, -3.75); for (const x of [12.2, 13.6, 15]) B.box('metal', IRON, 0.05, 0.45, 0.36, x, 0, -3.75);
    barrel(0.7, 0, -5.2, '#2f6f8f'); barrel(1.35, 0, -5.3, '#2f6f8f'); barrel(0.9, 0, -4.5, '#d9b21e', 0.24, 0.7);
    B.sign('DECON', 1.5, 6.6, 3.05, -5.88, { fg: '#111', bg: '#d8a520' });
    B.rb('paint', '#d4d8d4', 0.5, 0.6, 0.2, 16.2, 1.2, -5.85, 0.03); B.box('paint', '#c0392b', 0.3, 0.08, 0.01, 16.2, 1.46, -5.74); B.box('paint', '#c0392b', 0.08, 0.3, 0.01, 16.2, 1.35, -5.74);
    strip(2.8, -3.6, 1.6, COOL); strip(8.2, -3.6, 1.6, COOL); strip(13.8, -3.6, 1.6, COOL);
  })();

  (function winch() {
    const R = shell('winch', { wall: '#6d675c', floor: '#45423d', accent: '#b5651d' }), h = R.h;
    const x = 5.4, z = -4.4;
    B.box('metal', '#3b3f44', 3.6, 0.22, 2.0, x, 0, z);
    for (const a of [-1.05, 1.05]) { B.box('paint', '#b5651d', 0.14, 1.5, 1.5, x + a, 0.22, z); B.cx('metal', '#555b61', 0.98, 0.07, x + a * 0.93, 1.3, z); }
    const drum = new T.Group(); drum.position.set(B.wx(x), B.wy(1.3), z); scene.add(drum);
    const dm = lit(new T.MeshStandardMaterial({ color: '#7d6a4a', roughness: 0.7, metalness: 0.3 })), cab = lit(new T.MeshStandardMaterial({ color: '#2c2a28', roughness: 0.6, metalness: 0.5 }));
    const dr = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 1.8, 20), dm); dr.rotation.z = PI / 2; dr.castShadow = true; drum.add(dr);
    for (let i = 0; i < 9; i++) { const c = new T.Mesh(new T.TorusGeometry(0.66, 0.035, 6, 24), cab); c.rotation.y = PI / 2; c.position.x = -0.6 + i * 0.15; drum.add(c); }
    for (let i = 0; i < 4; i++) { const sp = new T.Mesh(new T.BoxGeometry(0.06, 1.7, 0.12), cab); sp.rotation.x = i * PI / 4; sp.position.x = 0.95; drum.add(sp); }
    B.box('paint', '#3f5a4c', 0.9, 0.8, 0.9, x + 1.75, 0.22, z); B.cx('paint', '#3f5a4c', 0.32, 0.9, x + 2.5, 0.75, z); B.cx('metal', '#22262a', 0.34, 0.06, x + 2.96, 0.75, z);
    for (let i = 0; i < 5; i++) B.cx('metal', '#2f4439', 0.34, 0.03, x + 2.15 + i * 0.15, 0.75, z);
    B.cy('metal', '#2c2a28', 0.035, h - 1.9, x - 0.2, 1.9, z, 1);                    // the cable up to the surface
    B.box('paint', DARK, 1.1, 0.14, 1.1, x - 0.2, h - 0.14, z); B.to('metal', '#8b9298', 0.34, 0.06, x - 0.2, h - 0.55, z, 'x'); B.box('metal', IRON, 0.08, 0.5, 0.08, x - 0.2, h - 0.6, z + 0.1);
    // capstan with push bars
    const cap = new T.Group(); cap.position.set(B.wx(10.2), B.wy(0), -3.7); scene.add(cap);
    const cm = lit(new T.MeshStandardMaterial({ color: '#5d6166', roughness: 0.45, metalness: 0.7 })), bm = lit(new T.MeshStandardMaterial({ color: WOOD, roughness: 0.8 }));
    const post = new T.Mesh(new T.CylinderGeometry(0.3, 0.4, 1.15, 14), cm); post.position.y = 0.58; post.castShadow = true; cap.add(post);
    const top = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.14, 14), cm); top.position.y = 1.1; cap.add(top);
    for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 2.5, 8), bm); b.rotation.z = PI / 2; b.rotation.y = i * PI / 3; b.position.y = 1.02; b.castShadow = true; cap.add(b); }
    B.cy('metal', '#3b3f44', 0.7, 0.08, 10.2, 0, -3.7);
    B.pipe('metal', '#2c2a28', 0.03, [[7.3, 0.5, -4.4], [9.8, 0.5, -3.8]], false);
    // spares: a coiled cable, a cooler fan, chain hoist
    for (let i = 0; i < 4; i++) B.to('matte', '#2c2a28', 0.42, 0.05, 12.4, 0.06 + i * 0.1, -5.0, 'y');
    B.to('metal', '#8b9298', 0.6, 0.05, 1.5, 0.9, -5.72, 'z'); for (let i = 0; i < 4; i++) B.box('metal', '#a9b0b6', 0.16, 1.1, 0.03, 1.5, 0.9, -5.72, 0, 0, i * PI / 4);
    crate(1.2, 0, -4.4, 0.7, null, 0.2); crate(2.1, 0, -5.1, 0.6, '#6f7a5a'); crate(1.3, 0.56, -4.45, 0.5, '#8a6a43', -0.2);
    B.cy('metal', IRON, 0.012, 1.0, 12.6, h - 1.0, -3.4, 1); B.to('metal', '#b9bfc5', 0.07, 0.02, 12.6, h - 1.08, -3.4, 'x');
    B.sign('COOLER WINCH', 1.9, 9.6, 2.9, -5.88, { fg: '#111', bg: '#b5651d' });
    strip(3.4, -3.3, 1.6, WARM); strip(10.2, -3.3, 1.6, WARM);
    upd.push((w, dt) => { if (w.moving && !w.s.sinkBack && (w.s.hands.winch > 0 || w.s.techs.some(q => q.job === 'coolers' && !q.out && !q.resting))) { drum.rotation.x -= dt * 0.9; cap.rotation.y += dt * 0.7; } });
  })();

  (function store() {
    const R = shell('store', { wall: '#756a58', floor: '#4b453c', accent: '#8a6a43' }), w = R.w;
    const CR = ['#8a6a43', '#7a5c3a', '#6f7a5a', '#8f7a52', '#5f6f7a', '#9a7448'];
    for (let b = 0; b < 4; b++) {
      const x0 = 0.5 + b * 3.5;
      for (const a of [0, 3.2]) for (const z of [-5.7, -4.75]) B.box('metal', '#35506a', 0.07, 3.15, 0.07, x0 + a, 0, z);
      for (const y of [0.12, 1.12, 2.12]) {
        B.box('metal', '#c06a2a', 3.2, 0.07, 1.0, x0 + 1.6, y, -5.22);
        let x = x0 + 0.3;
        for (let i = 0; i < 5 && x < x0 + 2.9; i++) {
          const q = hash(b * 31 + y * 7 + i), sz = 0.5 + hash(q * 9) * 0.22;
          if (q < 0.5) crate(x + sz / 2 - 0.2, y + 0.07, -5.2, sz, pick(CR, q * 50), (hash(q * 3) - 0.5) * 0.2);
          else if (q < 0.72) barrel(x + 0.1, y + 0.07, -5.2, pick(['#2f6f8f', '#3f7058', '#8a4a3c'], q * 80), 0.25, 0.72);
          else { sack(x + 0.1, y + 0.07, -5.2, pick(['#b9a47c', '#c9b58a', '#a8956e'], q * 60), 0.2); sack(x + 0.14, y + 0.3, -5.24, '#b9a47c', -0.1); if (q > 0.86) sack(x + 0.08, y + 0.53, -5.2, '#c9b58a'); }
          x += sz + 0.16;
        }
      }
    }
    for (let i = 0; i < 9; i++) sack(1.2 + (i % 4) * 0.5 + (Math.floor(i / 4) % 2) * 0.2, Math.floor(i / 4) * 0.25, -3.75 - (i % 2) * 0.2, pick(['#b9a47c', '#c9b58a'], i), i * 0.4);
    for (let i = 0; i < 5; i++) barrel(11.2 + (i % 3) * 0.64, 0, -3.8 - Math.floor(i / 3) * 0.6, pick(['#2f6f8f', '#3f7058'], i));
    for (let i = 0; i < 12; i++) B.cy('gloss', pick(['#c0392b', '#d9b21e', '#e8e2d0'], i), 0.07, 0.17, 6.2 + (i % 6) * 0.17, 0.5 + Math.floor(i / 6) * 0.18, -3.9);
    crate(6.6, 0, -3.9, 0.62); crate(5.8, 0, -4.0, 0.5, '#6f7a5a', 0.3);
    B.box('metal', '#c0392b', 0.5, 0.06, 1.1, 8.7, 0.08, -3.8); B.cy('metal', DARK, 0.07, 0.06, 8.5, 0, -3.4); B.cy('metal', DARK, 0.07, 0.06, 8.9, 0, -3.4); B.box('metal', '#c0392b', 0.05, 1.1, 0.05, 8.7, 0.1, -4.3); B.cx('metal', DARK, 0.02, 0.4, 8.7, 1.2, -4.3);
    B.sign('LONG STORE', 1.7, 7.3, 3.08, -5.88);
    strip(3.4, -3.3, 1.6, WARM); strip(10.6, -3.3, 1.6, WARM);
  })();

  /* =====================================================================================
   * LEVEL 2  COMMAND
   * ===================================================================================== */
  (function command() {
    const R = shell('command', { wall: '#3d4854', floor: '#2b3138', accent: '#4aa3df', pil: '#34404c' }), w = R.w;
    // the wall display: a drawn schematic, lit only when there is power
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const c = cv.getContext('2d');
    c.fillStyle = '#04141c'; c.fillRect(0, 0, 512, 160); c.strokeStyle = '#2fd6c3'; c.lineWidth = 1.5; c.fillStyle = '#2fd6c3';
    for (const r of A.ROOMS) { const x = 14 + (r.x - 36) * 0.24, y = 10 + (r.y - 60) * 0.25; c.globalAlpha = 0.9; c.strokeRect(x, y, r.w * 0.24 - 3, (r.floor - r.y) * 0.25 - 3); c.globalAlpha = 0.12 + hash(r.x + r.y) * 0.25; c.fillRect(x, y, r.w * 0.24 - 3, (r.floor - r.y) * 0.25 - 3); }
    c.globalAlpha = 1; c.fillStyle = '#ffb347'; for (let i = 0; i < 6; i++) { c.fillRect(330, 14 + i * 22, 60 + hash(i) * 100, 9); }
    c.strokeStyle = '#ffb347'; c.beginPath(); for (let i = 0; i < 40; i++) c.lineTo(330 + i * 4.3, 152 - hash(i * 3.1) * 14 - i * 0.15); c.stroke();
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    const sm = C.lamp(new T.MeshBasicMaterial({ map: tex, color: new T.Color(1.9, 1.9, 1.9) }));
    dynMesh(new T.PlaneGeometry(6.6, 1.7), sm, 6.8, 2.28, -5.82);
    B.rb('paint', '#15181b', 6.9, 1.95, 0.12, 6.8, 1.3, -5.9, 0.03);
    // consoles under it
    for (let i = 0; i < 3; i++) {
      const x = 3.4 + i * 3.4;
      B.rb('paint', '#39424b', 2.9, 0.74, 0.85, x, 0, -5.1, 0.03);
      B.box('paint', '#22282e', 2.8, 0.05, 0.6, x, 0.84, -4.92, 0, 0.32);
      for (let k = 0; k < 14; k++) B.box('glow', pick(['#42ff7a', '#ffb347', '#ff4a3a', '#58b7ff', '#e8e2d0'], i * 20 + k), 0.06, 0.03, 0.06, x - 1.2 + (k % 7) * 0.4, 0.8 + Math.floor(k / 7) * 0.065, -4.82 + Math.floor(k / 7) * 0.2);
      monitor(x - 0.75, 1.1, -5.3, 0.62, 0.4, '#58d9c9', 0.15); monitor(x + 0.05, 1.1, -5.34, 0.62, 0.4, '#ffb347'); monitor(x + 0.85, 1.1, -5.3, 0.62, 0.4, '#58d9c9', -0.15);
      chair(x - 0.4, -3.95, PI + 0.3, '#2d3338', 0.6); if (i !== 1) chair(x + 0.6, -4.0, PI - 0.2, '#2d3338', 0.6);
    }
    table(1.25, -4.4, 1.6, 1.1, '#4a4038'); B.box('matte', '#e8e2d0', 0.9, 0.012, 0.65, 1.2, 0.765, -4.4, 0.2); B.box('matte', '#d8d2b8', 0.4, 0.012, 0.3, 1.5, 0.775, -4.2, -0.4);
    B.cy('gloss', '#c0392b', 0.045, 0.1, 0.75, 0.76, -4.1);
    cabinet(12.6, -5.5, 1.0, 2.3, 0.7, '#2f3840', 3); cabinet(13.65, -5.5, 1.0, 2.3, 0.7, '#2f3840', 5);
    B.cz('paint', '#e8e2d0', 0.3, 0.05, 1.3, 2.75, -5.88); B.box('paint', '#111', 0.03, 0.22, 0.01, 1.3, 2.86, -5.84, 0, 0, 0.5); B.box('paint', '#111', 0.025, 0.16, 0.01, 1.36, 2.72, -5.84, 0, 0, -1.2);
    B.sign('LEVEL 2  COMMAND', 2.0, 1.4, 2.2, -5.88);
    strip(3.4, -3.3, 1.6, COOL, 0.5); strip(10.4, -3.3, 1.6, COOL, 0.5);
  })();

  (function core() {
    const R = shell('core', { wall: '#27303c', floor: '#1d2229', accent: '#58b7ff', pil: '#202833', ceil: '#262b33' }), w = R.w, h = R.h;
    // its own blast door, standing open
    B.box('paint', '#3a4048', 0.5, h, 0.7, 1.3, 0, -5.6); B.box('paint', '#3a4048', 0.5, h, 0.5, 1.3, 0, -3.25); B.box('paint', '#3a4048', 0.5, 0.6, 2.2, 1.3, h - 0.6, -4.4);
    B.box('paint', '#59626c', 0.28, 2.75, 1.85, 1.75, 0.02, -5.0, 0.45);
    for (let i = 0; i < 3; i++) B.cx('metal', '#aeb4b9', 0.07, 0.36, 1.8, 0.6 + i * 0.85, -5.0);
    hazard(0.2, 2.3, -3.2, 0.2);
    // the three nodes on a lit plinth
    B.rb('paint', '#15191f', 8.9, 0.22, 2.7, 7.4, 0, -4.4, 0.04);
    B.box('glow', '#2aa8ff', 8.9, 0.035, 0.03, 7.4, 0.1, -3.04); B.box('glow', '#2aa8ff', 0.03, 0.035, 2.7, 2.94, 0.1, -4.4);
    dyn.lamps = [];
    for (let i = 0; i < 3; i++) {
      const x = 4.6 + i * 2.8;
      B.rb('gloss', '#0f1216', 1.5, 2.75, 1.2, x, 0.22, -4.6, 0.05);
      B.rb('metal', '#2a3038', 1.56, 0.1, 1.26, x, 2.9, -4.6, 0.03);
      for (let k = 0; k < 9; k++) B.box('paint', '#1c2128', 1.1, 0.03, 0.02, x, 0.5 + k * 0.1, -3.99);
      for (let k = 0; k < 16; k++) B.box('glow', pick(['#2aa8ff', '#2aa8ff', '#42ff7a', '#7fe9ff'], i * 30 + k), 0.03, 0.03, 0.012, x - 0.5 + (k % 8) * 0.14, 1.55 + Math.floor(k / 8) * 0.09, -3.99);
      B.to('metal', '#7c858e', 0.23, 0.035, x, 2.35, -3.98);
      const m = glowMat('#ffb23e'); dyn.lamps.push(m);
      const lampMesh = dynMesh(new T.SphereGeometry(0.2, 20, 14), m, x, 2.35, -4.02); lampMesh.scale.z = 0.5;
      B.pipe('matte', '#111316', 0.07, [[x - 0.4, 2.97, -4.8], [x - 0.4, h - 0.1, -4.8]], false); B.pipe('matte', '#16304a', 0.05, [[x + 0.3, 2.97, -4.9], [x + 0.3, h - 0.1, -4.9]], false);
      B.sign('NODE ' + 'ABC'[i], 0.7, x, 0.42, -3.985, { fg: '#7fb6e8', bg: '#0f1216', size: 34 });
    }
    B.pipe('paint', '#9fd4ee', 0.06, [[2.6, 2.6, -5.85], [w - 0.4, 2.6, -5.85]]); B.pipe('paint', '#9fd4ee', 0.06, [[2.6, 2.85, -5.85], [w - 0.4, 2.85, -5.85]]);
    // the keyholder's terminal
    B.rb('paint', '#2a313a', 1.3, 0.76, 0.7, 12.3, 0, -3.6, 0.03); monitor(12.3, 1.0, -3.7, 0.6, 0.4, '#58b7ff', -0.4); chair(12.2, -2.95, PI - 0.3, '#22282e', 0.6);
    B.pipe('matte', '#111316', 0.04, [[11.85, 0.05, -4.1], [12.2, 0.05, -3.9]], false);
    B.sign('CUSTODE', 1.8, 7.4, 3.2, -5.88, { fg: '#9fd0ff', bg: '#141a22' });
    strip(4.2, -3.2, 1.4, '#a9d4ff', 0.42, 6); strip(10.6, -3.2, 1.4, '#a9d4ff', 0.42, 6);
    R.light = new T.PointLight(0x4aa8ff, 3, 5, 2); R.light.position.set(B.wx(7.4), B.wy(2.6), -2.2); scene.add(R.light);
  })();

  (function council() {
    const R = shell('council', { wall: '#6a5240', floor: '#4a3626', accent: '#3a2a1e', pil: '#553f2e' }), w = R.w, h = R.h;
    for (let x = 0.25; x < w; x += 0.5) B.box('matte', hash(x) > 0.5 ? '#6f5643' : '#644c3a', 0.46, 1.1, 0.03, x, 0.05, -5.98);     // wainscot
    const tx = 7.0, tz = -4.1;
    B.raw('paint', '#7d5632', B.G.cyl, tx, 0.74, tz, 0, 0, 0, 3.6, 0.08, 1.15); B.raw('paint', '#5a3f28', B.G.cyl, tx, 0.69, tz, 0, 0, 0, 3.45, 0.04, 1.05);
    for (const a of [-1.9, 1.9]) { B.cy('matte', '#4a3422', 0.16, 0.66, tx + a, 0, tz); B.cy('matte', '#4a3422', 0.42, 0.06, tx + a, 0, tz); }
    for (let i = 0; i < 5; i++) { chair(tx - 2.6 + i * 1.3, tz - 1.28, 0, '#5a3626', 0.55); chair(tx - 2.6 + i * 1.3, tz + 1.28, PI, '#5a3626', 0.42); }
    chair(tx - 3.95, tz, PI / 2, '#6a2e22', 0.8); chair(tx + 3.95, tz, -PI / 2, '#5a3626', 0.55);
    for (let i = 0; i < 7; i++) B.box('matte', '#ece6d6', 0.3, 0.008, 0.21, tx - 2.7 + i * 0.9, 0.785, tz + (i % 2 ? 0.45 : -0.4), hash(i) * 2);
    for (let i = 0; i < 5; i++) B.cy('gloss', pick(['#e8e2d0', '#c0392b', '#3a6a8a'], i), 0.04, 0.09, tx - 2.2 + i * 1.1, 0.78, tz + (i % 2 ? -0.3 : 0.25));
    B.cy('matte', '#3a2416', 0.05, 0.1, tx - 3.1, 0.78, tz + 0.1); B.cx('matte', '#3a2416', 0.018, 0.3, tx - 3.1, 0.87, tz + 0.1);       // gavel
    B.cy('glass', '#fff', 0.07, 0.24, tx + 0.3, 0.78, tz);
    // the roll on the wall, a ballot box, a rug
    B.rb('matte', '#3a2a1e', 2.6, 1.3, 0.06, 10.6, 1.55, -5.95, 0.02); B.box('matte', '#e9e0c8', 2.4, 1.1, 0.01, 10.6, 1.65, -5.91);
    for (let i = 0; i < 46; i++) B.box('matte', i < 30 ? '#3a4a5a' : i < 38 ? '#6a4a2a' : '#8a3a2a', 0.13, 0.035, 0.012, 9.62 + (i % 12) * 0.18, 2.6 - Math.floor(i / 12) * 0.22, -5.9);
    B.sign('THE ROLL', 0.9, 10.6, 2.98, -5.88, { fg: '#e9e0c8', bg: '#3a2a1e', size: 34 });
    B.rb('matte', '#4a3422', 0.6, 0.9, 0.5, 13.0, 0, -4.9, 0.03); B.rb('paint', '#7a2e22', 0.45, 0.35, 0.36, 13.0, 0.9, -4.9, 0.03); B.box('matte', '#111', 0.24, 0.012, 0.03, 13.0, 1.251, -4.9);
    B.box('matte', '#6a2e2a', 9.2, 0.012, 3.4, tx, 0.002, tz - 0.1); B.box('matte', '#8a5a3a', 8.8, 0.014, 3.0, tx, 0.003, tz - 0.1);
    for (let i = 0; i < 3; i++) { B.rb('matte', '#2a1e16', 0.9, 0.7, 0.05, 2.0 + i * 1.5, 1.8, -5.95, 0.02); B.box('matte', pick(['#5a6a5a', '#6a5a4a', '#4a5a6a'], i), 0.76, 0.56, 0.01, 2.0 + i * 1.5, 1.87, -5.92); }
    pendant(tx - 2.0, tz, 1.1, '#ffcf8a', 0.7, 6.5); pendant(tx + 2.0, tz, 1.1, '#ffcf8a', 0.7, 6.5);
  })();

  (function school() {
    const R = shell('school', { wall: '#84795f', floor: '#54452f', accent: '#5a6b3a' }), w = R.w;
    const BK = ['#8a3a2a', '#2f5a7a', '#6a7a3a', '#c9a23a', '#5a3a6a', '#3a6a5a', '#b56a3a', '#d8d2b8', '#7a2a3a'];
    for (let u = 0; u < 3; u++) {
      const x0 = 6.5 + u * 2.45;
      B.box('matte', '#4a3626', 2.36, 3.0, 0.06, x0 + 1.18, 0, -5.9);
      for (const a of [0, 2.3]) B.box('matte', '#5a422e', 0.06, 3.0, 0.42, x0 + a + 0.03, 0, -5.7);
      for (let sh = 0; sh < 6; sh++) {
        const y = 0.08 + sh * 0.5;
        B.box('matte', '#5a422e', 2.3, 0.05, 0.42, x0 + 1.18, y, -5.7);
        if (sh === 5) break;
        let x = x0 + 0.1;
        while (x < x0 + 2.2) {
          const q = hash(x * 13 + sh * 7 + u), t = 0.045 + q * 0.06, hh = 0.28 + hash(q * 5) * 0.14;
          if (q > 0.93) { B.rb('matte', '#b9a47c', 0.32, 0.26, 0.3, x + 0.16, y + 0.05, -5.68, 0.02); x += 0.38; continue; }
          B.box('matte', pick(BK, q * 97), t, hh, 0.28, x + t / 2, y + 0.05, -5.68); x += t + 0.008;
        }
      }
    }
    ladder(9.6, -5.36, 0, 2.7, '#8a6a43');
    // board with a chalk drawing
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d');
    c.fillStyle = '#233a30'; c.fillRect(0, 0, 512, 256); c.strokeStyle = 'rgba(240,240,225,0.85)'; c.lineWidth = 2.5; c.lineCap = 'round';
    c.beginPath(); c.arc(120, 128, 70, 0, 7); c.stroke(); c.beginPath(); c.arc(120, 128, 16, 0, 7); c.stroke();
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; c.beginPath(); c.moveTo(120 + Math.cos(a) * 18, 128 + Math.sin(a) * 18); c.quadraticCurveTo(120 + Math.cos(a + 0.5) * 45, 128 + Math.sin(a + 0.5) * 45, 120 + Math.cos(a + 0.9) * 68, 128 + Math.sin(a + 0.9) * 68); c.stroke(); }
    c.beginPath(); c.moveTo(230, 60); c.lineTo(330, 60); c.lineTo(330, 110); c.lineTo(430, 110); c.stroke(); c.strokeRect(250, 140, 70, 70); c.beginPath(); c.moveTo(320, 175); c.lineTo(460, 175); c.lineTo(450, 165); c.moveTo(460, 175); c.lineTo(450, 185); c.stroke();
    c.fillStyle = 'rgba(240,240,225,0.8)'; c.font = '26px "Bradley Hand","Chalkboard SE",cursive'; c.fillText('wheel', 80, 232); c.fillText('in', 232, 48); c.fillText('out', 420, 150);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    const bm = dynMesh(new T.PlaneGeometry(4.2, 1.9), lit(new T.MeshStandardMaterial({ map: tex, roughness: 0.9 })), 3.2, 2.0, -5.9); bm.receiveShadow = true;
    B.rb('matte', '#5a422e', 4.4, 2.1, 0.06, 3.2, 0.95, -5.96, 0.02); B.box('matte', '#5a422e', 4.2, 0.04, 0.1, 3.2, 1.0, -5.86);
    for (let i = 0; i < 6; i++) {
      const x = 1.3 + (i % 3) * 1.5, z = -4.6 + Math.floor(i / 3) * 1.0;
      B.rb('paint', '#8a6a43', 0.8, 0.05, 0.5, x, 0.56, z, 0.02); B.box('metal', IRON, 0.04, 0.56, 0.4, x - 0.34, 0, z); B.box('metal', IRON, 0.04, 0.56, 0.4, x + 0.34, 0, z);
      B.box('matte', '#ece6d6', 0.26, 0.01, 0.2, x - 0.1, 0.612, z, 0.2);
    }
    B.cy('matte', '#3a2c20', 0.03, 1.0, 5.75, 0, -4.9, 1); B.sp('gloss', '#3a7a9a', 0.24, 5.75, 1.2, -4.9); B.to('metal', '#b9a063', 0.26, 0.012, 5.75, 1.2, -4.9, 'x');
    for (let i = 0; i < 4; i++) crate(12.4 + (i % 2) * 0.66, Math.floor(i / 2) * 0.5, -3.9, 0.6, pick(['#b9a47c', '#a8956e'], i), hash(i) * 0.3);
    B.sign('ARCHIVE', 1.3, 10.1, 3.15, -5.84, { fg: '#e9e0c8', bg: '#3a2a1e' });
    strip(3.2, -3.3, 1.6, WARM); strip(10.2, -3.3, 1.6, WARM);
  })();

  /* =====================================================================================
   * LEVELS 3 AND 4  QUARTERS
   * ===================================================================================== */
  function quarters(id, spots, o) {
    const R = shell(id, { wall: o.wall, floor: o.floor, accent: o.accent, pil: o.pil }), w = R.w, h = R.h;
    spots.forEach((x, i) => {
      bunk(x, -4.8, i + o.seed, o.metal);
      if (o.private) {
        B.box('matte', o.part, 0.08, 2.5, 2.3, x + o.gap / 2, 0, -4.85);
        B.cx('metal', '#8a7a5e', 0.018, o.gap - 0.2, x, 2.42, -3.72);
        const cc = pick(['#7a3f36', '#3f5a6a', '#6a6a3f', '#5a4a6a', '#3f6a55'], i + o.seed);
        for (let k = 0; k < 5; k++) B.rb('matte', cc, 0.13, 2.3, 0.1, x - o.gap / 2 + 0.2 + k * 0.12, 0.1, -3.72 + (k % 2) * 0.05, 0.045);
        locker(x + o.gap / 2 - 0.42, -5.62, pick(['#5a5046', '#4a5650', '#56504a'], i), 1.8);
        B.rb('matte', '#5a422e', 0.4, 0.5, 0.36, x - 1.35, 0, -5.6, 0.02); B.cy('paint', '#3a2c20', 0.04, 0.16, x - 1.35, 0.5, -5.6, 1); B.cn('lamp', '#ffc680', 0.11, 0.14, x - 1.35, 0.66, -5.6);
        B.box('matte', pick(['#6a3a2e', '#2e4a5a', '#5a5a2e'], i * 3 + o.seed), 1.7, 0.012, 1.0, x, 0.002, -3.45, 0.04);
        B.rb('matte', '#2a1e16', 0.5, 0.38, 0.04, x + 0.2, 2.35, -5.96, 0.015); B.box('matte', pick(['#6a8a9a', '#9a8a6a', '#8a6a7a'], i + o.seed), 0.4, 0.28, 0.01, x + 0.2, 2.4, -5.935);
      } else {
        crate(x - 0.5, 0, -3.95, 0.5, pick(['#6f5a3c', '#5a5f4a', '#6a4a36'], i), hash(i) * 0.4);
        if (i % 2) { B.cy('metal', '#8b9298', 0.14, 0.26, x + 0.6, 0, -3.9); B.to('metal', '#8b9298', 0.12, 0.01, x + 0.6, 0.32, -3.9, 'x'); }
      }
    });
    return R;
  }
  (function resA() {
    const spots = [0, 1, 2, 3, 4, 5].map(i => 1.5 + i * 4.7);
    const R = quarters('resA', spots, { wall: '#93795f', floor: '#62492f', accent: '#6a3f2e', pil: '#7d664f', private: true, gap: 4.7, part: '#a08a72', seed: 0 });
    for (let i = 0; i < 4; i++) cot(1.5 + i * 4.7, -3.5, 0.5, null);                // the four who had no bunk
    B.cy('matte', '#7a4a36', 0.2, 0.3, 27.2, 0, -3.8); for (let i = 0; i < 7; i++) B.ico('matte', '#4a7a3a', 0.2, 27.2 + Math.cos(i) * 0.14, 0.5 + (i % 3) * 0.14, -3.8 + Math.sin(i) * 0.14, 1.3, i);
    B.sign('LEVEL 3  RESIDENTIAL A', 2.2, 13.4, 3.1, -5.88);
    for (let i = 0; i < 5; i++) pendant(2.9 + i * 5.6, -3.2, 0.5, '#ffcf96', 0.62, 6.5);
  })();
  (function care() {
    const R = shell('care', { wall: '#a9b3a8', floor: '#5f6a66', accent: '#3f9a7a', pil: '#98a297' }), w = R.w, h = R.h;
    for (let k = 0; k < 3; k++) {
      const x = 2.1 + k * 3.3; cot(x, -4.7, 0.62, pick(['#3f8a7a', '#5a8aa8', '#3f8a7a'], k));
      B.cy('metal', '#c7cbd0', 0.016, 1.8, x + 1.25, 0, -5.2, 1); B.cx('metal', '#c7cbd0', 0.012, 0.3, x + 1.25, 1.78, -5.2); B.rb('gloss', '#e6f2f2', 0.11, 0.2, 0.05, x + 1.14, 1.52, -5.2, 0.03);
      for (const a of [-0.3, 0, 0.3]) B.cy('metal', '#8b9298', 0.012, 0.03, x + 1.25 + a * 0.6, 0, -5.2 + (a ? 0.1 : -0.15), 1);
      if (k < 2) { for (let p = 0; p < 3; p++) B.rb('matte', '#e2ebe6', 0.5, 1.7, 0.03, x + 1.72 + (p - 1) * 0.02, 0.12, -5.3 + p * 0.48, 0.012, p % 2 ? 0.25 : -0.25); }
    }
    B.rb('paint', '#eef2ee', 1.1, 1.3, 0.3, 10.4, 1.1, -5.83, 0.03); B.box('paint', '#2f9a5a', 0.4, 0.12, 0.01, 10.4, 1.7, -5.67); B.box('paint', '#2f9a5a', 0.12, 0.4, 0.01, 10.4, 1.56, -5.67);
    B.rb('paint', '#dfe5e0', 1.2, 0.85, 0.5, 10.4, 0, -5.7, 0.03); for (let i = 0; i < 6; i++) B.cy('gloss', pick(['#b56a3a', '#3a7a9a', '#e8e2d0', '#6a9a3a'], i), 0.035, 0.1 + hash(i) * 0.08, 10.0 + i * 0.16, 0.85, -5.7);
    chair(0.8, -3.6, PI / 2, '#8a9a94'); chair(6.9, -3.5, PI, '#8a9a94');
    B.sign('CARE', 0.9, 0.9, 2.9, -5.88, { fg: '#fff', bg: '#2f7a5a' });
    strip(3, -3.3, 1.6, '#f3fff6', 0.6); strip(8.4, -3.3, 1.6, '#f3fff6', 0.6);
  })();
  (function resA2() {
    const spots = [0, 1, 2, 3].map(i => 1.8 + i * 4.1);
    quarters('resA2', spots, { wall: '#93795f', floor: '#62492f', accent: '#6a3f2e', pil: '#7d664f', private: true, gap: 4.1, part: '#a08a72', seed: 7 });
    for (let i = 0; i < 3; i++) pendant(2.8 + i * 5.6, -3.2, 0.5, '#ffcf96', 0.62, 6.5);
  })();
  (function resB() {
    const spots = []; for (let i = 0; i < 11; i++) spots.push(1.5 + i * 2.5);
    const R = quarters('resB', spots, { wall: '#7a6f61', floor: '#4c453d', accent: '#4a5a66', pil: '#6a6054', metal: true, seed: 20 }), h = R.h;
    for (const z of [-3.9, -5.5]) B.cx('matte', '#c9c0a8', 0.008, R.w - 0.6, R.w / 2, h - 0.62, z);            // washing lines
    for (let i = 0; i < 26; i++) { const z = i % 2 ? -3.9 : -5.5, x = 0.9 + i * 1.02 + hash(i) * 0.3, hh = 0.35 + hash(i * 3) * 0.3; B.box('matte', pick(['#8a4a3c', '#3f6a78', '#d8d2c0', '#7a6a3a', '#5a4a78', '#c9b58a', '#3f7058'], i * 5), 0.32 + hash(i * 7) * 0.2, hh, 0.02, x, h - 0.63 - hh, z); }
    B.sign('LEVEL 4  RESIDENTIAL B', 2.2, 13.4, 3.1, -5.88);
    for (let i = 0; i < 6; i++) pendant(2.2 + i * 4.75, -3.0, 0.42, '#ffc37a', 0.56, 6);
  })();

  (function mess() {
    const R = shell('mess', { wall: '#8b8a78', floor: '#5a544b', accent: '#b5651d' }), w = R.w, h = R.h;
    for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) B.box('paint', '#e8e2d0', 0.5, 0.5, 0.012, 0.35 + i * 0.5, 1.3 + k * 0.5, -5.99);    // tiles behind the kitchen
    // kitchen
    B.rb('metal', '#aeb4b9', 5.4, 0.9, 0.7, 3.3, 0, -5.4, 0.02); B.box('metal', '#8b9298', 5.5, 0.04, 0.76, 3.3, 0.9, -5.4);
    for (let i = 0; i < 5; i++) B.box('paint', '#6f767c', 0.012, 0.7, 0.01, 1.2 + i * 1.05, 0.1, -5.04);
    B.rb('paint', '#33373b', 1.5, 0.08, 0.6, 2.8, 0.94, -5.4, 0.02); for (const a of [-0.4, 0.4]) B.cy('glow', '#ff7a2a', 0.16, 0.012, 2.8 + a, 1.02, -5.4);
    B.cy('metal', '#b9bfc5', 0.3, 0.42, 2.4, 1.03, -5.4); B.to('metal', '#b9bfc5', 0.3, 0.018, 2.4, 1.45, -5.4, 'y'); B.cy('metal', '#b9bfc5', 0.23, 0.3, 3.3, 1.03, -5.4);
    B.cy('metal', '#8b9298', 0.36, 0.5, 4.6, 0.94, -5.4); B.cy('metal', '#6f767c', 0.38, 0.03, 4.6, 1.44, -5.4);
    B.cx('metal', '#8b9298', 0.015, 3.0, 3.0, 2.25, -5.8); for (let i = 0; i < 6; i++) { B.cz('metal', pick(['#3b3f44', '#b9bfc5', '#b87333'], i), 0.15 + (i % 3) * 0.03, 0.03, 1.8 + i * 0.48, 1.92, -5.8); B.box('metal', '#3b3f44', 0.02, 0.24, 0.02, 1.8 + i * 0.48, 2.02, -5.8); }
    B.rb('paint', '#d4d8d4', 1.0, 2.0, 0.7, 0.7, 0, -5.4, 0.04); B.box('metal', '#8b9298', 0.03, 0.5, 0.03, 1.1, 1.0, -5.04);
    B.box('matte', '#5a422e', 2.2, 0.04, 0.3, 4.9, 2.2, -5.82); for (let i = 0; i < 9; i++) B.cy('gloss', pick(['#c0392b', '#d9b21e', '#3a7a5a', '#e8e2d0'], i), 0.07, 0.18, 4.0 + i * 0.22, 2.24, -5.82);
    // serving counter
    B.rb('paint', '#7a5636', 5.4, 0.95, 0.5, 3.4, 0, -3.75, 0.02); B.box('metal', '#aeb4b9', 5.5, 0.03, 0.56, 3.4, 0.95, -3.75);
    for (let i = 0; i < 6; i++) B.box('paint', '#9a7a52', 0.34, 0.015, 0.26, 5.4, 0.98 + i * 0.016, -3.75);
    for (let i = 0; i < 4; i++) { B.cy('metal', '#b9bfc5', 0.17, 0.12, 1.6 + i * 0.8, 0.98, -3.75); B.cy('matte', pick(['#b5803a', '#8a9a4a', '#c9b58a', '#a05a3a'], i), 0.155, 0.02, 1.6 + i * 0.8, 1.09, -3.75); }
    // tables and benches
    for (let i = 0; i < 4; i++) {
      const x = 10.2 + i * 4.6, z = -4.45;
      B.rb('paint', '#8a6540', 3.5, 0.07, 0.86, x, 0.7, z, 0.025); for (const a of [-1.4, 1.4]) { B.box('matte', '#4a3626', 0.08, 0.7, 0.7, x + a, 0, z); }
      for (const b of [-0.72, 0.72]) { B.rb('paint', '#7a5636', 3.4, 0.05, 0.28, x, 0.42, z + b, 0.02); for (const a of [-1.4, 1.4]) B.box('matte', '#4a3626', 0.07, 0.42, 0.24, x + a, 0, z + b); }
      for (let k = 0; k < 7; k++) { const q = hash(i * 9 + k); if (q < 0.25) continue; const bx = x - 1.45 + k * 0.48, bz = z + (k % 2 ? 0.2 : -0.2); if (q > 0.6) { B.cy('gloss', '#e8e2d0', 0.1, 0.055, bx, 0.77, bz); B.cy('matte', '#a8743a', 0.085, 0.01, bx, 0.82, bz); } else B.cy('gloss', pick(['#3a6a8a', '#c0392b', '#e8e2d0'], k), 0.04, 0.09, bx, 0.77, bz); }
      pendant(x, z, 0.95, '#ffcf8a', 0.62, 6.5);
    }
    B.cy('metal', '#b9bfc5', 0.26, 0.7, 7.3, 0.75, -5.5); B.rb('paint', '#5a422e', 0.8, 0.75, 0.6, 7.3, 0, -5.5, 0.02); B.cz('metal', '#3b3f44', 0.025, 0.12, 7.3, 0.95, -5.2);
    B.rb('matte', '#6a5038', 1.7, 1.1, 0.05, 25.5, 1.4, -5.95, 0.02); for (let i = 0; i < 7; i++) B.box('matte', pick(['#ece6d6', '#e8d8a8', '#d8e0e8'], i), 0.3, 0.36 - (i % 3) * 0.06, 0.01, 24.9 + (i % 4) * 0.4, 1.55 + Math.floor(i / 4) * 0.48, -5.92, 0, 0, (hash(i) - 0.5) * 0.12);
    B.sign('MESS', 0.9, 8.6, 3.05, -5.88, { fg: '#111', bg: '#b5651d' });
    strip(3.2, -4.5, 1.8, '#fff0d8', 0.62);
  })();

  /* =====================================================================================
   * LEVEL 5  AGRICULTURE
   * ===================================================================================== */
  (function grow() {
    const R = shell('grow', { wall: '#7d837f', floor: '#363c39', accent: '#b03a9a', pil: '#6c726e', ceil: '#3a3d3c' }), w = R.w, h = R.h;
    const bayGate = s => 0.12 + 0.88 * (s.bay >= 1 ? 1 : 0.25 * clamp(s.progress.bay / Math.max(1, Data.V.work.bay[1]), 0, 1));
    for (let u = 0; u < 7; u++) {
      const x = 2.1 + u * 3.75, z = -4.7, broken = u >= 4;
      for (const a of [-1.5, 1.5]) for (const b of [-0.5, 0.5]) B.box('metal', '#aab0b4', 0.05, 3.6, 0.05, x + a, 0, z + b);
      for (let t = 0; t < 3; t++) {
        const y = 0.42 + t * 1.08;
        B.rb('gloss', '#e9ece8', 3.06, 0.16, 1.02, x, y, z, 0.03); B.box('matte', '#2a211a', 2.96, 0.02, 0.92, x, y + 0.155, z);
        for (const b of [-0.28, 0.28]) B.rb('lamp', MAG, 2.9, 0.035, 0.09, x, y + 0.93, z + b, 0.015);
        B.box('metal', '#8b9298', 3.0, 0.03, 0.9, x, y + 0.965, z);
        for (let p = 0; p < 22; p++) {
          const px = x - 1.38 + (p % 11) * 0.276, pz = z + (p < 11 ? -0.24 : 0.24), q = hash(u * 70 + t * 13 + p);
          if (broken && q < 0.25) continue;
          const s = 0.1 + q * 0.09, kind = broken ? 'plantR' : 'matte', col = broken ? '#ffffff' : pick(['#3f9a3a', '#56b04a', '#2f8a3a', '#6ac05a', '#8ac84a'], q * 41);
          B.ico(kind, col, s, px, y + 0.2 + s * 0.7, pz, 0.85 + q * 0.6, q * 6);
          if (q > 0.45) B.ico(kind, col, s * 0.7, px + 0.06, y + 0.2 + s * 1.5, pz + 0.03, 1.2, q * 9);
          if (q > 0.8 && t === 1 && !broken) B.sp('gloss', '#d0352a', 0.035, px - 0.05, y + 0.22 + s, pz + 0.1);
        }
        B.lampAt(x, 0.42 + t * 1.08 + 0.6, 3.4, 0.5, null, broken ? bayGate : null);
      }
      B.pipe('paint', '#e9ece8', 0.035, [[x - 1.5, 3.62, z - 0.55], [x - 1.5, 3.62, -5.85]], false);
      for (let t = 0; t < 3; t++) B.pipe('paint', '#3a78b2', 0.025, [[x + 1.52, 0.5 + t * 1.08, z + 0.55], [x + 1.52, 0.5 + t * 1.08, z - 0.6]], false);
      if (broken && u === 5) { B.rb('gloss', '#e9ece8', 1.6, 0.14, 0.9, x + 0.4, 0.05, -3.5, 0.03, 0.5); B.box('metal', '#aab0b4', 0.05, 2.0, 0.05, x - 0.6, 0.6, -3.6, 0, 0, 1.2); }
    }
    B.pipe('paint', '#e9ece8', 0.06, [[0.4, 3.62, -5.85], [w - 0.4, 3.62, -5.85]]);
    B.pipe('paint', '#3a78b2', 0.05, [[0.4, 0.25, -5.85], [w - 0.4, 0.25, -5.85]]);
    // nutrient tanks and a trolley
    for (let i = 0; i < 2; i++) { const x = 0.75 + i * 0.0, z = -3.6 - i * 1.0; B.cy('gloss', '#d8e6ea', 0.36, 1.25, x, 0.1, z); B.cy('paint', '#3a78b2', 0.38, 0.1, x, 0, z); B.cy('paint', '#3a78b2', 0.2, 0.08, x, 1.35, z); B.box('lamp', '#7fe9ff', 0.05, 0.8, 0.012, x + 0.2, 0.3, z + 0.31); }
    valve(0.75, 1.5, -3.6, 'y', '#2a5f9a');
    B.box('metal', '#8b9298', 1.1, 0.04, 0.6, 14.2, 0.5, -3.5); for (const a of [-0.5, 0.5]) for (const b of [-0.25, 0.25]) { B.cy('metal', '#8b9298', 0.015, 0.5, 14.2 + a, 0, -3.5 + b, 1); B.cy('matte', DARK, 0.05, 0.03, 14.2 + a, 0, -3.5 + b); }
    crate(14.0, 0.54, -3.5, 0.44, '#5f7a4a'); for (let i = 0; i < 5; i++) B.ico('matte', '#56b04a', 0.12, 13.9 + i * 0.06, 0.95, -3.5 + (i % 2) * 0.1, 1, i);
    B.sign('LEVEL 5  GROW BAY', 2.0, 1.6, 3.2, -5.86, { fg: '#ffd9f4', bg: '#3a1a34' });
    strip(1.2, -2.6, 1.2, '#ffe4fb', 0.2, 5); strip(15, -2.6, 1.2, '#ffe4fb', 0.14, 5); strip(26.6, -2.6, 1.2, '#ffe4fb', 0.14, 5);
    upd.push(w => { const b = w.s.bay >= 1 ? 1 : clamp(w.s.progress.bay / Math.max(1, Data.V.work.bay[1]), 0, 1) * 0.5; MAT.plantR.color.setRGB(0.42 - b * 0.28, 0.3 + b * 0.24, 0.12 + b * 0.04); });
  })();

  (function algae() {
    const R = shell('algae', { wall: '#667772', floor: '#3a4441', accent: '#2f9a6a', pil: '#58706a' }), w = R.w, h = R.h;
    // photobioreactor tubes
    for (let i = 0; i < 12; i++) {
      const x = 0.9 + i * 0.66, z = i % 2 ? -5.3 : -4.75;
      B.cy('metal', '#8b9298', 0.25, 0.2, x, 0.2, z); B.cy('metal', '#8b9298', 0.25, 0.16, x, 3.2, z);
      B.cy('lamp', pick(['#1f9a3c', '#2aa834', '#1c8f4c'], i), 0.19, 2.8, x, 0.4, z);
      B.cy('glass', '#fff', 0.225, 2.8, x, 0.4, z);
      B.box('metal', '#4d5357', 0.4, 0.2, 0.4, x, 0, z);
    }
    B.pipe('metal', '#8b9298', 0.07, [[0.6, 3.5, -5.0], [8.6, 3.5, -5.0], [8.6, 0.3, -5.0]]); B.pipe('paint', '#3f8a5a', 0.06, [[0.6, 0.12, -4.4], [8.4, 0.12, -4.4]]);
    for (let i = 0; i < 12; i++) B.pipe('metal', '#8b9298', 0.03, [[0.9 + i * 0.66, 3.36, i % 2 ? -5.3 : -4.75], [0.9 + i * 0.66, 3.5, -5.0]], false);
    valve(8.6, 1.6, -4.9); B.lampAt(4.5, 1.8, 5.5, 0.45, [0.45, 1.1, 0.6]);
    // fish tank on a steel frame
    const tx = 14.3, tz = -4.7, tw = 8.2, td = 1.7, th = 1.9, ty = 0.6;
    for (const a of [-tw / 2, -tw / 4, 0, tw / 4, tw / 2]) for (const b of [-td / 2, td / 2]) B.box('metal', '#4d5357', 0.09, ty + th + 0.06, 0.09, tx + a, 0, tz + b);
    B.box('metal', '#4d5357', tw + 0.1, 0.1, td + 0.1, tx, ty - 0.1, tz); B.box('metal', '#4d5357', tw + 0.1, 0.07, 0.09, tx, ty + th, tz + td / 2); B.box('metal', '#4d5357', tw + 0.1, 0.07, 0.09, tx, ty + th, tz - td / 2);
    B.box('matte', '#8a7a5a', tw - 0.1, 0.1, td - 0.1, tx, ty, tz);
    for (let i = 0; i < 16; i++) { const q = hash(i * 3.3); B.ico('matte', pick(['#6a6a62', '#8a826a', '#5a625a'], i), 0.1 + q * 0.12, tx - tw / 2 + 0.4 + q * (tw - 0.8), ty + 0.14, tz + (hash(i * 7) - 0.5) * 1.2, 0.6, i); }
    for (let i = 0; i < 9; i++) { const q = hash(i * 5.1), px = tx - tw / 2 + 0.6 + q * (tw - 1.2), pz = tz - 0.4 + (hash(i) - 0.5) * 0.6; for (let k = 0; k < 3; k++) { const ph = 0.5 + hash(i + k) * 0.6; B.box('matte', '#2f8a4a', 0.05, ph, 0.01, px + k * 0.05, ty + 0.1 + ph / 2, pz, k * 1.1, 0, (k - 1) * 0.12); } }
    B.box('glass', '#fff', tw, th, 0.03, tx, ty, tz + td / 2); B.box('glass', '#fff', 0.03, th, td, tx - tw / 2, ty, tz); B.box('glass', '#fff', 0.03, th, td, tx + tw / 2, ty, tz);
    dyn.tankWater = C.waterMat(0.9); const wm = dynMesh(new T.BoxGeometry(tw - 0.06, th - 0.25, td - 0.06), dyn.tankWater, tx, ty + (th - 0.25) / 2 + 0.05, tz); wm.renderOrder = 1;
    dyn.tankWater.uniforms.uTop.value = B.wy(ty + th - 0.2);
    B.rb('lamp', CYAN, tw - 0.6, 0.05, 0.16, tx, ty + th + 0.25, tz, 0.02); B.box('paint', '#33373b', tw - 0.4, 0.06, 0.3, tx, ty + th + 0.3, tz);
    B.lampAt(tx, ty + th, 5, 0.4, [0.5, 1.0, 1.1]);
    B.cy('paint', '#3a78b2', 0.26, 0.9, tx + tw / 2 + 0.6, 0, tz - 0.3); B.pipe('paint', '#3a78b2', 0.04, [[tx + tw / 2 + 0.6, 0.9, tz - 0.3], [tx + tw / 2 + 0.6, 2.7, tz - 0.3], [tx + tw / 2 - 0.3, 2.7, tz - 0.3], [tx + tw / 2 - 0.3, 2.4, tz - 0.3]]);
    const fishG = new T.SphereGeometry(1, 10, 8); fishG.scale(0.17, 0.07, 0.04);
    const tail = new T.ConeGeometry(0.07, 0.12, 4); tail.rotateZ(-PI / 2); tail.scale(1, 1, 0.3); tail.translate(-0.2, 0, 0);
    const fish = new T.InstancedMesh(C.mergeGeometries([fishG.toNonIndexed(), tail.toNonIndexed()]), lit(new T.MeshStandardMaterial({ color: '#ff8a3a', roughness: 0.4, emissive: '#5a2408' })), 14);
    fish.frustumCulled = false; scene.add(fish);
    const fm = new T.Matrix4(), fq = new T.Quaternion(), fe = new T.Euler(), fp = new T.Vector3(), fs = new T.Vector3(), ox = B.wx(tx), oy = B.wy(ty);
    upd.push(w => {
      for (let i = 0; i < 14; i++) {
        const sp = 0.12 + hash(i) * 0.14, ph = w.t * sp + i * 1.7, x = Math.sin(ph) * (tw / 2 - 0.5), dir = Math.cos(ph) > 0 ? 0 : PI;
        const sc = 0.8 + hash(i * 3) * 0.7;
        fm.compose(fp.set(ox + x, oy + 0.4 + hash(i * 5) * 1.1 + Math.sin(w.t * 0.7 + i) * 0.08, tz + (hash(i * 9) - 0.5) * 1.1), fq.setFromEuler(fe.set(0, dir + Math.sin(w.t * 6 + i) * 0.15, 0)), fs.set(sc, sc, sc));
        fish.setMatrixAt(i, fm);
      }
      fish.instanceMatrix.needsUpdate = true;
    });
    // rabbits
    for (let i = 0; i < 8; i++) {
      const x = 21.1 + (i % 4) * 1.7, y = 0.25 + Math.floor(i / 4) * 1.15, z = -5.2;
      B.box('matte', '#7a5636', 1.6, 0.06, 1.0, x, y, z); B.box('matte', '#7a5636', 1.6, 0.06, 1.0, x, y + 0.95, z); B.box('matte', '#6a4a2e', 1.6, 0.95, 0.05, x, y + 0.03, z - 0.5);
      for (const a of [-0.78, 0.78]) B.box('matte', '#6a4a2e', 0.05, 0.95, 1.0, x + a, y + 0.03, z);
      for (let k = 0; k < 9; k++) B.box('metal', '#8b9298', 0.012, 0.9, 0.012, x - 0.72 + k * 0.18, y + 0.05, z + 0.5);
      B.box('matte', '#c9a850', 1.5, 0.06, 0.9, x, y + 0.06, z);
      const q = hash(i * 4.4), rc = pick(['#f0ece4', '#8a6a4a', '#d8d0c4', '#5a4a3e'], i), rx = x - 0.3 + q * 0.6;
      B.sp('matte', rc, 0.16, rx, y + 0.27, z + 0.1, 0.8, 1.3, 0.9); B.sp('matte', rc, 0.095, rx + 0.2, y + 0.36, z + 0.1);
      B.sp('matte', rc, 0.03, rx + 0.19, y + 0.5, z + 0.06, 2.6); B.sp('matte', rc, 0.03, rx + 0.19, y + 0.5, z + 0.14, 2.6); B.sp('matte', '#fff', 0.045, rx - 0.2, y + 0.26, z + 0.1);
    }
    for (const a of [20.2, 21.95, 23.65, 25.35, 27.1]) B.box('matte', '#5a3f28', 0.08, 2.6, 0.08, a, 0, -4.7);
    B.rb('matte', '#c9a850', 0.9, 0.5, 0.6, 21.0, 0, -3.8, 0.06, 0.2); B.rb('matte', '#c9a850', 0.9, 0.5, 0.6, 21.9, 0, -3.9, 0.06, -0.15); B.rb('matte', '#d4b45a', 0.9, 0.5, 0.6, 21.4, 0.5, -3.85, 0.06);
    sack(26.9, 0, -3.8, '#b9a47c', 0.3); sack(27.0, 0.25, -3.85, '#c9b58a');
    B.sign('ALGAE', 1.0, 4.5, 3.75, -5.86, { fg: '#c9ffd9', bg: '#143a24' }); B.sign('TILAPIA', 1.1, 14.3, 3.5, -5.86, { fg: '#c9f4ff', bg: '#14303a' }); B.sign('RABBITS', 1.1, 23.6, 3.3, -5.86);
    strip(13.6, -2.8, 1.5, COOL, 0.42); strip(23.6, -3.2, 1.6, WARM, 0.56);
  })();

  /* =====================================================================================
   * LEVEL 6  SYSTEMS
   * ===================================================================================== */
  function highbay(x, z, col, k, rad) {
    const h = B.room.h;
    B.cy('metal', IRON, 0.02, 0.7, x, h - 0.7, z, 1); B.cn('paint', '#3a3d40', 0.42, 0.34, x, h - 1.04, z); B.cy('lamp', col, 0.3, 0.03, x, h - 1.06, z);
    B.lampAt(x, h - 2.2, rad || 11, k === undefined ? 0.7 : k);
  }

  (function ice() {
    const R = shell('ice', { wall: '#5a666e', floor: '#30363b', accent: '#7fd0f0', pil: '#4d5860' }), w = R.w, h = R.h;
    const x = 3.4, z = -4.2, tw = 4.9, th = 4.5, td = 3.1;
    B.box('matte', CONC, tw + 0.5, 0.3, td + 0.4, x, 0, z);
    B.box('paint', '#c3d1d8', tw, th, td - 0.6, x, 0.3, z - 0.3);                               // insulated body
    B.box('paint', '#c3d1d8', 1.1, th, 0.6, x - tw / 2 + 0.55, 0.3, z + td / 2 - 0.3); B.box('paint', '#c3d1d8', 1.1, th, 0.6, x + tw / 2 - 0.55, 0.3, z + td / 2 - 0.3);
    B.box('paint', '#c3d1d8', tw, 0.7, 0.6, x, 0.3, z + td / 2 - 0.3); B.box('paint', '#c3d1d8', tw, 0.6, 0.6, x, 0.3 + th - 0.6, z + td / 2 - 0.3);
    B.box('matte', '#0c1a22', 2.7, 3.2, 0.05, x, 1.0, z + td / 2 - 0.58);
    for (let i = 0; i <= 5; i++) B.box('metal', '#8b9aa3', 0.07, th, 0.05, x - tw / 2 + i * tw / 5, 0.3, z + td / 2 + 0.01);
    for (const y of [0.3, 1.0, 4.2, 4.75]) B.box('metal', '#8b9aa3', tw, 0.07, 0.05, x, y, z + td / 2 + 0.01);
    B.box('glass', '#fff', 2.7, 3.2, 0.04, x, 1.0, z + td / 2 - 0.02);
    // the ice itself: sinks as it melts
    const iceMat = lit(new T.MeshStandardMaterial({ color: '#d9f3ff', roughness: 0.18, metalness: 0, emissive: '#1a4a66', emissiveIntensity: 0.5 }));
    const ig = new T.Group(); ig.position.set(B.wx(x), B.wy(1.02), z + td / 2 - 0.34); scene.add(ig);
    for (let r = 0; r < 5; r++) for (let c2 = 0; c2 < 4; c2++) { const m = new T.Mesh(new RoundedBoxGeometry(0.6, 0.56, 0.4, 2, 0.05), iceMat); m.position.set(-0.96 + c2 * 0.64 + (r % 2) * 0.04, 0.3 + r * 0.6, hash(r * 4 + c2) * 0.05); m.rotation.y = (hash(r + c2 * 3) - 0.5) * 0.12; ig.add(m); }
    dyn.ice = ig;
    for (let i = 0; i < 16; i++) frost(x - tw / 2 + hash(i) * tw, 0.32 + hash(i * 3) * 0.2, z + td / 2 + 0.05 + hash(i * 5) * 0.5, 0.2 + hash(i * 7) * 0.3);
    for (let i = 0; i < 18; i++) B.cn('gloss', '#e6f6fd', 0.035, 0.14 + hash(i) * 0.25, x - 1.3 + i * 0.155, 4.2 - 0.14 - hash(i) * 0.25, z + td / 2 + 0.02, true);
    for (let i = 0; i < 9; i++) frost(x - tw / 2 + 0.3 + hash(i * 2.2) * (tw - 0.6), 4.82, z + hash(i) * 1.2, 0.25);
    // chiller on top
    B.rb('paint', '#4a6a7a', 2.4, 0.9, 1.5, x - 0.9, 4.8, z - 0.2, 0.04); B.cy('metal', DARK, 0.5, 0.05, x - 1.4, 5.7, z - 0.2); B.to('metal', '#8b9298', 0.5, 0.03, x - 1.4, 5.76, z - 0.2, 'y');
    for (let i = 0; i < 4; i++) B.box('metal', '#aeb4b9', 0.9, 0.012, 0.12, x - 1.4, 5.74, z - 0.2, i * PI / 4);
    for (let i = 0; i < 7; i++) B.box('paint', '#35505e', 0.02, 0.6, 0.012, x - 0.5 + i * 0.12, 4.95, z + 0.56);
    B.cx('paint', '#3a4a52', 0.3, 0.8, x + 1.4, 5.15, z - 0.2); B.box('paint', '#3a4a52', 0.9, 0.12, 0.7, x + 1.4, 4.8, z - 0.2);
    B.pipe('paint', '#bfe6f6', 0.07, [[x + 1.4, 5.45, z - 0.2], [x + 1.4, 6.1, z - 0.2], [6.6, 6.1, z - 0.2], [6.6, 6.1, -5.8]]);
    B.pipe('paint', '#bfe6f6', 0.06, [[6.5, 0.6, -5.8], [6.5, 0.6, -3.3], [6.5, 3.2, -3.3], [5.86, 3.2, -3.3]]); valve(6.5, 1.8, -3.25, 'z', '#2a5f9a');
    frost(6.5, 0.66, -4.4, 0.2); frost(6.5, 3.26, -3.3, 0.16);
    B.rb('paint', '#33404a', 0.5, 0.7, 0.14, 0.45, 1.2, -5.85, 0.02); B.cz('paint', '#e8e2d0', 0.14, 0.02, 0.45, 1.68, -5.76); B.box('glow', '#7fe9ff', 0.3, 0.05, 0.012, 0.45, 1.34, -5.77);
    B.sign('ICE STORE', 1.5, 3.4, 5.95, -5.86, { fg: '#dff6ff', bg: '#17323f' });
    R.fx = [x + 1.4, 5.3, z + 0.3];
    highbay(3.5, -2.2, '#dff4ff', 0.6, 12);
    upd.push(w => { const f = clamp(w.s.ice / Data.V.iceKwDays, 0, 1); ig.scale.y = 0.04 + f * 0.96; ig.visible = f > 0.01; });
  })();

  (function reactor() {
    const R = shell('reactor', { wall: '#5e5b56', floor: '#33312e', accent: YEL, pil: '#504d49' }), w = R.w, h = R.h;
    dyn.cores = [];
    const zz = -4.3;
    for (let i = 0; i < 4; i++) {
      const x = 1.85 + i * 2.95;
      B.cy('matte', CONC, 1.02, 0.5, x, 0, zz); B.cy('paint', '#22201e', 1.04, 0.06, x, 0.2, zz);
      B.cap('paint', i === 3 ? '#6f7a80' : '#8a9498', 0.74, 2.3, x, 0.42, zz);                // pressure vessel
      B.cy('metal', '#5d666c', 0.86, 0.14, x, 3.5, zz); B.cy('metal', '#5d666c', 0.86, 0.12, x, 1.2, zz);
      for (let k = 0; k < 14; k++) { const a = k * PI / 7; B.cy('metal', '#c7cbd0', 0.04, 0.07, x + Math.cos(a) * 0.79, 3.64, zz + Math.sin(a) * 0.79, 1); }
      B.cy('metal', '#5d666c', 0.3, 0.3, x, 4.15, zz); B.cy('metal', '#454c52', 0.36, 0.06, x, 4.4, zz);
      // the glow through the sight band
      const m = glowMat('#ff8a2a'); dyn.cores.push(m);
      const band = dynMesh(new T.CylinderGeometry(0.75, 0.75, 0.62, 28, 1, true), m, x, 2.42, zz);
      band.material.side = T.DoubleSide;
      for (let k = 0; k < 10; k++) { const a = k * PI / 5; B.box('paint', '#3c4348', 0.14, 0.72, 0.06, x + Math.sin(a) * 0.775, 2.06, zz + Math.cos(a) * 0.775, a); }
      B.cy('metal', '#3c4348', 0.79, 0.07, x, 2.72, zz); B.cy('metal', '#3c4348', 0.79, 0.07, x, 2.05, zz);
      // helium ducts
      B.pipe('paint', '#b98d3a', 0.15, [[x, 4.45, zz], [x, 5.5, zz], [x, 5.5, -5.55]]);
      B.pipe('paint', '#4c6a8a', 0.1, [[x + 0.72, 0.95, zz], [x + 1.25, 0.95, zz], [x + 1.25, 0.95, -5.6]]);
      valve(x + 1.25, 0.95, -4.9, 'y');
      B.sign(i === 3 ? 'N4  SPARE' : 'N' + (i + 1), 0.9, x, 0.26, zz + 1.035, { fg: '#111', bg: i === 3 ? '#8b9298' : '#d8a520', size: 44 });
    }
    B.pipe('paint', '#b98d3a', 0.2, [[0.3, 5.5, -5.6], [w - 0.3, 5.5, -5.6]]); B.pipe('paint', '#4c6a8a', 0.13, [[0.3, 0.95, -5.65], [w - 0.3, 0.95, -5.65]]);
    // gantry behind the vessels, and a ladder to it
    B.box('metal', '#4a4e52', w - 0.6, 0.07, 0.9, w / 2, 3.95, -5.4); for (let x = 0.5; x < w; x += 0.34) B.box('metal', '#33373a', 0.03, 0.075, 0.9, x, 3.95, -5.4);
    rail(0.4, w - 0.4, 4.02, -4.98);
    for (let i = 0; i < 5; i++) B.box('metal', '#4a4e52', 0.08, 3.95, 0.08, 0.35 + i * (w - 0.7) / 4, 0, -5.8);
    ladder(w - 0.75, -4.9, 0, 4.0, YEL);
    // cooling pumps at the front: this is what leaks
    for (const x of [3.3, 9.2]) {
      B.box('metal', IRON, 1.5, 0.14, 0.7, x, 0, -3.25); B.cx('paint', '#3f7a5a', 0.26, 0.75, x - 0.3, 0.44, -3.25); B.cx('metal', '#2f5a44', 0.28, 0.05, x - 0.7, 0.44, -3.25);
      for (let k = 0; k < 5; k++) B.cx('metal', '#35674c', 0.275, 0.025, x - 0.5 + k * 0.1, 0.44, -3.25);
      B.cz('paint', '#56626a', 0.33, 0.3, x + 0.4, 0.46, -3.25); B.cz('metal', '#3b4046', 0.37, 0.06, x + 0.4, 0.46, -3.08);
      B.pipe('paint', '#4c6a8a', 0.09, [[x + 0.4, 0.8, -3.25], [x + 0.4, 1.5, -3.25], [x + 0.4, 1.5, -3.75]]); valve(x + 0.4, 1.5, -3.5, 'y');
    }
    // control desk
    B.rb('paint', '#454a4e', 1.3, 0.85, 0.6, 12.0, 0, -3.3, 0.03); B.box('paint', '#22262a', 1.2, 0.05, 0.5, 12.0, 0.94, -3.25, 0, 0.35);
    for (let k = 0; k < 10; k++) B.box('glow', pick(['#42ff7a', '#ffb347', '#ff4a3a', '#e8e2d0'], k), 0.05, 0.03, 0.05, 11.55 + (k % 5) * 0.22, 0.92 + Math.floor(k / 5) * 0.06, -3.2 + Math.floor(k / 5) * 0.17);
    for (let i = 0; i < 4; i++) { hazard(0.85 + i * 2.95, 2.85 + i * 2.95, -3.0, 0.12); }
    B.sign('IL NOCCIOLO', 2.4, w / 2, 6.0, -5.86, { fg: '#111', bg: '#d8a520' });
    R.fx = [3.4, 0.9, -3.2];
    highbay(3.3, -2.4, '#ffd08a', 0.62, 12); highbay(9.6, -2.4, '#ffd08a', 0.62, 12);
    R.light = new T.PointLight(0xff8030, 0, 6.5, 2); R.light.position.set(B.wx(w / 2), B.wy(2.4), -2.4); scene.add(R.light);
  })();

  (function grid() {
    const R = shell('grid', { wall: '#55606a', floor: '#2f3439', accent: '#f0c14c', pil: '#48525b' }), w = R.w, h = R.h;
    for (let i = 0; i < 4; i++) cabinet(0.85 + i * 1.3, -5.45, 1.2, 2.5, 0.8, i % 2 ? '#5a6b66' : '#52635e', i * 3);
    B.rb('paint', '#c9762a', 1.15, 2.9, 0.85, 6.45, 0, -5.45, 0.03);                             // the inverter
    for (let i = 0; i < 9; i++) B.box('metal', '#8a4f1c', 0.03, 2.2, 0.16, 6.0 + i * 0.11, 0.4, -4.96);
    B.box('glow', '#42ff7a', 0.06, 0.06, 0.012, 6.45, 2.7, -5.02); B.box('lamp', '#58d9c9', 0.5, 0.2, 0.012, 6.45, 2.4, -5.02);
    B.box('metal', '#6f767c', w - 0.5, 0.3, 0.5, w / 2, 3.0, -5.6);                                 // bus duct
    for (let i = 0; i < 3; i++) {                                                                 // busbars and insulators
      const y = 3.9 + i * 0.5;
      B.box('metal', '#c27a3a', w - 1.4, 0.07, 0.12, w / 2, y, -5.55);
      for (let k = 0; k < 4; k++) { const x = 1.0 + k * 1.8; for (let q = 0; q < 3; q++) B.cz('gloss', '#e9e4da', 0.11 - q * 0.02, 0.07, x, y + 0.035, -5.72 + q * 0.07); }
    }
    for (const x of [1.3, 5.9]) { for (const a of [-0.25, 0.25]) B.box('metal', '#7c858e', 0.04, h - 3.3, 0.04, x + a, 3.3, -5.3); for (let y = 3.5; y < h; y += 0.35) B.box('metal', '#7c858e', 0.5, 0.03, 0.04, x, y, -5.3); for (let k = 0; k < 4; k++) B.cy('matte', pick(['#151515', '#1a1a2a', '#2a1515'], k), 0.035, h - 3.3, x - 0.16 + k * 0.1, 3.3, -5.24, 1); }
    // transformer and battery rack
    B.rb('paint', '#4f5a62', 1.3, 1.3, 0.9, 1.3, 0.1, -3.7, 0.04); for (let i = 0; i < 8; i++) B.box('paint', '#434d54', 0.04, 1.0, 0.16, 0.76 + i * 0.155, 0.25, -3.2);
    for (let i = 0; i < 3; i++) { B.cy('gloss', '#e9e4da', 0.07, 0.3, 0.9 + i * 0.4, 1.4, -3.7); for (let q = 0; q < 3; q++) B.cy('gloss', '#e9e4da', 0.11, 0.03, 0.9 + i * 0.4, 1.45 + q * 0.08, -3.7); B.pipe('matte', '#151515', 0.025, [[0.9 + i * 0.4, 1.7, -3.7], [0.9 + i * 0.4, 2.9, -3.9], [0.9 + i * 0.4, 3.0, -5.4]], false); }
    for (let r = 0; r < 3; r++) { B.box('metal', '#3b4046', 2.0, 0.05, 0.6, 4.6, 0.1 + r * 0.55, -3.6); for (let k = 0; k < 5; k++) { B.rb('gloss', '#1d2d4a', 0.34, 0.36, 0.5, 3.8 + k * 0.4, 0.15 + r * 0.55, -3.6, 0.03); B.cy('metal', '#c27a3a', 0.025, 0.04, 3.72 + k * 0.4, 0.51 + r * 0.55, -3.5); B.cy('metal', '#8b9298', 0.025, 0.04, 3.88 + k * 0.4, 0.51 + r * 0.55, -3.5); } }
    for (const a of [3.6, 5.6]) B.box('metal', '#3b4046', 0.05, 1.75, 0.6, a, 0, -3.6);
    dyn.batt = []; for (let k = 0; k < 6; k++) { const m = glowMat('#42ff7a'); dyn.batt.push(m); dynMesh(new T.BoxGeometry(0.2, 0.07, 0.02), m, 3.95 + k * 0.26, 1.82, -3.32); }
    B.box('paint', '#15181b', 1.8, 0.16, 0.05, 4.6, 1.74, -3.35);
    hazard(0.3, w - 0.3, -4.75, 0.12);
    B.sign('SWITCHGEAR', 1.6, 2.8, 6.0, -5.86, { fg: '#111', bg: '#f0c14c' }); B.sign('DANGER', 0.8, 6.45, 3.45, -5.84, { fg: '#fff', bg: '#b02a1e', size: 38 });
    R.fx = [6.45, 1.9, -4.9];
    highbay(3.7, -2.4, '#e8f2ff', 0.6, 12);
    upd.push(w => { const s = w.s, on = s.restarted && !s.tripped, f = on ? 1 : clamp(s.battery, 0, 1); dyn.batt.forEach((m, k) => { const lit2 = k / 6 < f; m.color.set(lit2 ? (on ? '#42ff7a' : f < 0.3 ? '#ff4a3a' : '#ffb347') : '#0c1410'); if (lit2) m.color.multiplyScalar(2); }); });
  })();

  (function bench() {
    const R = shell('bench', { wall: '#6a6258', floor: '#3a3632', accent: '#b5651d', pil: '#5a534a' }), w = R.w, h = R.h;
    B.rb('paint', '#8a6540', 4.2, 0.1, 0.85, 2.5, 0.82, -5.4, 0.03); for (const a of [0.5, 2.5, 4.5]) B.box('metal', IRON, 0.08, 0.82, 0.75, a, 0, -5.4);
    B.rb('paint', '#b02a1e', 1.2, 0.5, 0.6, 1.4, 0.1, -5.4, 0.03); for (let i = 0; i < 3; i++) B.box('metal', '#8b9298', 0.5, 0.02, 0.02, 1.4, 0.2 + i * 0.15, -5.09);
    B.rb('matte', '#c9b58a', 4.0, 1.3, 0.04, 2.5, 1.35, -5.95, 0.01);                              // pegboard and tools
    for (let i = 0; i < 12; i++) { const x = 0.8 + i * 0.32, q = hash(i * 2.7); if (q < 0.3) { B.box('metal', '#b9bfc5', 0.04, 0.5, 0.02, x, 1.6, -5.91); B.box('metal', '#b9bfc5', 0.12, 0.08, 0.02, x, 2.1, -5.91); } else if (q < 0.6) { B.box('matte', '#7a5636', 0.04, 0.4, 0.03, x, 1.6, -5.91); B.box('metal', '#3b3f44', 0.16, 0.09, 0.05, x, 2.0, -5.91); } else if (q < 0.8) B.to('metal', '#b9bfc5', 0.1, 0.015, x, 2.0, -5.91); else { B.box('paint', '#c0392b', 0.05, 0.3, 0.03, x, 1.7, -5.91); B.box('metal', '#b9bfc5', 0.015, 0.2, 0.015, x, 2.0, -5.91); } }
    B.box('metal', '#3b4a5a', 0.3, 0.2, 0.2, 3.9, 0.92, -5.25); B.box('metal', '#3b4a5a', 0.12, 0.24, 0.3, 3.9, 0.98, -5.25); B.cz('metal', '#b9bfc5', 0.02, 0.4, 3.9, 1.1, -5.1);   // vise
    B.rb('paint', '#33373b', 0.34, 0.4, 0.3, 0.7, 0.92, -5.5, 0.03); B.cx('metal', '#8b9298', 0.16, 0.06, 0.48, 1.2, -5.5); B.cx('metal', '#8b9298', 0.16, 0.06, 0.92, 1.2, -5.5);          // grinder
    // lathe
    const lx = 5.5, lz = -5.0;
    B.box('paint', '#3f5a4c', 1.9, 0.75, 0.6, lx, 0, lz); B.box('metal', '#6f767c', 1.9, 0.12, 0.4, lx, 0.75, lz);
    B.rb('paint', '#3f5a4c', 0.5, 0.6, 0.55, lx - 0.7, 0.87, lz, 0.04); B.cx('metal', '#b9bfc5', 0.17, 0.16, lx - 0.37, 1.15, lz); B.cx('metal', '#8b9298', 0.03, 0.9, lx + 0.1, 1.15, lz);
    B.box('paint', '#3f5a4c', 0.22, 0.4, 0.3, lx + 0.7, 0.87, lz); B.box('metal', '#4d5357', 0.3, 0.16, 0.5, lx + 0.1, 0.87, lz); B.to('metal', '#c0392b', 0.09, 0.015, lx + 0.1, 0.95, lz + 0.3);
    // the new pump wheel, when it is being made
    const wheel = new T.Group(); wheel.position.set(B.wx(2.9), B.wy(0.98), -5.3); scene.add(wheel);
    const brass = lit(new T.MeshStandardMaterial({ color: '#c9973a', roughness: 0.3, metalness: 0.9 }));
    const disc = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.05, 24), brass); wheel.add(disc); const hub = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.2, 12), brass); hub.position.y = 0.08; wheel.add(hub);
    for (let i = 0; i < 7; i++) { const v = new T.Mesh(new T.BoxGeometry(0.24, 0.1, 0.025), brass); v.position.set(Math.cos(i * 0.9) * 0.17, 0.07, Math.sin(i * 0.9) * 0.17); v.rotation.y = -i * 0.9 + 0.6; wheel.add(v); }
    wheel.traverse(m => { m.castShadow = true; });
    // stock on a high rack, chain hoist
    for (const y of [3.3, 4.5]) { B.box('metal', '#35506a', 4.4, 0.07, 0.8, 2.6, y, -5.5); for (const a of [0.5, 2.6, 4.7]) B.box('metal', '#35506a', 0.06, 0.5, 0.06, a, y - 0.5, -5.85); }
    for (let i = 0; i < 7; i++) B.cx('metal', pick(['#8b9298', '#b87333', '#6f767c'], i), 0.05 + hash(i) * 0.03, 3.6 + hash(i * 3) * 0.6, 2.6, 3.45 + (i % 2) * 0.1, -5.75 + i * 0.09);
    for (let i = 0; i < 5; i++) crate(0.9 + i * 0.85, 4.57, -5.5, 0.6, pick(['#8a6a43', '#6f7a5a', '#5f6f7a'], i), hash(i) * 0.2);
    B.box('metal', YEL, w - 0.4, 0.2, 0.16, w / 2, h - 0.75, -3.6); B.box('metal', IRON, 0.3, 0.26, 0.3, 4.2, h - 1.0, -3.6); B.cy('metal', '#8b9298', 0.012, 2.2, 4.2, h - 3.2, -3.6, 1); B.to('metal', '#b9bfc5', 0.08, 0.022, 4.2, h - 3.28, -3.6, 'x');
    barrel(6.2, 0, -3.7, '#3f5a4c', 0.26, 0.8);
    B.sign('BENCH', 1.0, 3.4, 6.0, -5.86, { fg: '#111', bg: '#b5651d' });
    B.cn('paint', '#33373b', 0.2, 0.16, 2.4, 2.75, -5.3); B.sp('lamp', '#ffe0b0', 0.07, 2.4, 2.76, -5.3); B.cy('metal', IRON, 0.012, 0.6, 2.4, 2.9, -5.3, 1); B.lampAt(2.4, 2.4, 3.5, 0.5);
    highbay(3.4, -2.4, '#ffe2b8', 0.6, 12);
    upd.push(w => { const st = w.s.plant.stage; wheel.visible = st === 'part' || st === 'fit'; if (st === 'part') { const f = clamp(w.s.plant.done / Data.V.work.part[1], 0.15, 1); wheel.scale.set(1, f, 1); } else wheel.scale.set(1, 1, 1); });
  })();

  (function pump() {
    const R = shell('pump', { wall: '#58656c', floor: '#2f363a', accent: '#4aa3df', pil: '#4c585f' }), w = R.w, h = R.h;
    for (let i = 0; i < 3; i++) {
      const x = 0.85 + i * 1.15;
      B.cap('paint', '#3f6f96', 0.4, 2.9, x, 0.3, -5.2); B.cy('metal', '#4d5357', 0.3, 0.3, x, 0, -5.2); B.cy('metal', '#8b9298', 0.44, 0.08, x, 3.4, -5.2); B.cy('metal', '#8b9298', 0.44, 0.08, x, 1.0, -5.2);
      B.rb('glass', '#fff', 0.1, 0.9, 0.06, x, 1.6, -4.79, 0.02); B.box('lamp', '#7fe9ff', 0.05, 0.5 - i * 0.12, 0.02, x, 1.62, -4.8);
      B.pipe('paint', '#4aa3df', 0.07, [[x, 4.0, -5.2], [x, 4.5, -5.2], [x, 4.5, -5.7]], false);
    }
    B.pipe('paint', '#4aa3df', 0.1, [[0.3, 4.5, -5.7], [w + 0.1, 4.5, -5.7]]); B.pipe('paint', '#2f5f86', 0.1, [[0.3, 0.6, -5.75], [w + 0.1, 0.6, -5.75]]);
    valve(4.2, 4.5, -5.6); valve(4.4, 0.6, -5.65);
    // membrane rack up high
    for (let i = 0; i < 8; i++) B.cx('gloss', '#e9ece8', 0.13, 3.6, 2.3, 5.05 + Math.floor(i / 4) * 0.34, -5.6 + (i % 4) * 0.3);
    for (const a of [0.6, 4.0]) B.box('metal', '#4d5357', 0.08, 0.9, 1.3, a, 4.8, -5.15);
    // the pump, opened up
    const px = 3.3, pz = -3.7;
    B.box('metal', IRON, 2.0, 0.16, 0.9, px, 0, pz); B.cx('paint', '#2f6f96', 0.3, 0.85, px - 0.45, 0.5, pz); for (let k = 0; k < 5; k++) B.cx('metal', '#275c7c', 0.315, 0.03, px - 0.7 + k * 0.12, 0.5, pz);
    B.cz('paint', '#56626a', 0.4, 0.34, px + 0.5, 0.52, pz); B.cz('metal', '#1c2024', 0.3, 0.02, px + 0.5, 0.52, pz + 0.175);
    B.cz('metal', '#56626a', 0.42, 0.06, px + 1.25, 0.06, pz + 0.3); B.raw('metal', '#56626a', B.G.cyl, px + 1.25, 0.2, pz + 0.3, 1.3, 0, 0, 0.42, 0.06, 0.42);         // cover off, on the floor
    B.pipe('paint', '#4aa3df', 0.09, [[px + 0.5, 0.9, pz], [px + 0.5, 2.0, pz], [px + 0.5, 2.0, -5.0]]); valve(px + 0.5, 1.5, pz + 0.1);
    B.rb('paint', '#33404a', 0.6, 0.8, 0.16, 4.7, 1.3, -5.85, 0.02); for (let i = 0; i < 2; i++) B.cz('paint', '#e8e2d0', 0.12, 0.02, 4.55 + i * 0.3, 1.85, -5.76); B.box('glow', '#ff4a3a', 0.05, 0.05, 0.012, 4.7, 1.5, -5.76);
    B.sign('RECOVERY', 1.4, 2.7, 6.0, -5.86, { fg: '#dff1ff', bg: '#17323f' });
    highbay(2.7, -2.4, '#dff1ff', 0.6, 11);
  })();

  (function cistern() {
    const R = shell('cistern', { wall: '#4f5f68', floor: '#2b3237', accent: '#4aa3df', pil: '#44535b' }), w = R.w, h = R.h;
    const x = 4.3, z = -3.9, tw = 6.6, th = 5.0, td = 3.2, ty = 0.4;
    B.box('matte', CONC, tw + 0.5, ty, td + 0.4, x, 0, z);
    for (const a of [-tw / 2, -tw / 6, tw / 6, tw / 2]) for (const b of [-td / 2, td / 2]) B.box('metal', '#3d4a52', 0.14, th + 0.1, 0.14, x + a, ty, z + b);
    for (const y of [ty, ty + th / 2, ty + th]) { for (const b of [-td / 2, td / 2]) B.box('metal', '#3d4a52', tw + 0.14, 0.12, 0.12, x, y, z + b); for (const a of [-tw / 2, tw / 2]) B.box('metal', '#3d4a52', 0.12, 0.12, td, x + a, y, z); }
    B.box('glass', '#fff', tw, th, 0.04, x, ty, z + td / 2); B.box('glass', '#fff', 0.04, th, td, x - tw / 2, ty, z); B.box('glass', '#fff', 0.04, th, td, x + tw / 2, ty, z);
    B.box('matte', '#1a2a33', tw, th, 0.05, x, ty, z - td / 2 + 0.1); B.box('matte', '#22323a', tw - 0.1, 0.04, td - 0.1, x, ty + 0.06, z);
    for (let i = 1; i < 10; i++) B.box('paint', '#e8e2d0', i % 2 ? 0.12 : 0.22, 0.02, 0.012, x + tw / 6 + 0.18, ty + i * 0.5, z + td / 2 + 0.08);
    dyn.water = C.waterMat(1);
    const wg = new T.BoxGeometry(tw - 0.1, 1, td - 0.2); wg.translate(0, 0.5, 0);
    dyn.waterMesh = dynMesh(wg, dyn.water, x, ty + 0.115, z); dyn.waterMesh.renderOrder = 1; dyn.waterBase = B.wy(ty + 0.115); dyn.waterMax = th - 0.385;   // clear of the tank floor, whose top is at ty + 0.1
    // inlet from the recovery plant, outlet with a valve, ladder and a walkway on top
    B.pipe('paint', '#4aa3df', 0.1, [[-0.1, 4.5, -5.7], [0.5, 4.5, -5.7], [0.5, 5.95, -5.7], [1.3, 5.95, -3.8], [1.3, 5.7, -3.8]]);
    B.pipe('paint', '#2f5f86', 0.1, [[x + tw / 2 + 0.05, 0.9, z + 0.4], [w - 0.35, 0.9, z + 0.4], [w - 0.35, 0.9, -5.7]]); valve(w - 0.35, 0.9, -3.0, 'y');
    ladder(x + tw / 2 + 0.38, z + td / 2 - 0.3, 0, ty + th + 0.3, '#9aa1a8', true);
    B.box('metal', '#4a4e52', tw + 0.6, 0.05, 0.6, x, ty + th + 0.12, z + td / 2 - 0.3); rail(x - tw / 2, x + tw / 2 + 0.3, ty + th + 0.17, z + td / 2);
    B.sign('CISTERN', 1.3, 4.3, 6.1, -5.86, { fg: '#dff1ff', bg: '#17323f' });
    highbay(4.3, -1.6, '#dff1ff', 0.6, 12);
  })();

  (function air() {
    const R = shell('air', { wall: '#586a64', floor: '#2f3835', accent: '#4fc4a0', pil: '#4b5c56' }), w = R.w, h = R.h;
    for (let i = 0; i < 3; i++) {
      const x = 0.95 + i * 1.5, z = -5.0;
      B.cy('metal', '#4d5357', 0.4, 0.4, x, 0, z); B.cap('paint', '#4f8f7c', 0.55, 3.2, x, 0.3, z);
      for (const y of [1.0, 2.4, 3.8]) B.cy('metal', '#8b9298', 0.59, 0.07, x, y, z);
      for (let k = 0; k < 6; k++) B.to('metal', '#b87333', 0.58, 0.028, x, 1.3 + k * 0.16, z, 'y');                 // heater coil
      B.pipe('metal', '#8b9298', 0.16, [[x, 4.55, z], [x, 5.3, z]], false);
      B.rb('paint', '#22302c', 0.3, 0.4, 0.05, x, 2.8, z + 0.56, 0.02); B.box('glow', pick(['#42ff7a', '#42ff7a', '#ffb347'], i), 0.06, 0.06, 0.012, x, 3.05, z + 0.59);
    }
    B.box('metal', '#8b9298', 5.4, 0.6, 0.7, 3.0, 5.3, -5.0); for (let i = 0; i < 6; i++) B.box('metal', '#6f767c', 0.04, 0.64, 0.74, 0.5 + i * 1.0, 5.28, -5.0);
    B.box('metal', '#8b9298', 0.7, 0.9, 0.7, 5.75, 4.7, -5.0);
    // the big fan
    const fx = 5.75, fy = 3.5, fz = -4.9;
    B.cz('metal', '#6f767c', 1.05, 1.1, fx, fy, fz - 0.2); B.cz('paint', '#15181b', 0.98, 0.04, fx, fy, fz + 0.34); B.to('metal', '#8b9298', 1.03, 0.06, fx, fy, fz + 0.36);
    for (const r of [0.35, 0.68]) B.to('metal', '#aeb4b9', r, 0.012, fx, fy, fz + 0.5); for (let i = 0; i < 4; i++) B.box('metal', '#aeb4b9', 2.0, 0.02, 0.02, fx, fy, fz + 0.5, 0, 0, i * PI / 4);
    const fan = new T.Group(); fan.position.set(B.wx(fx), B.wy(fy), fz + 0.42); scene.add(fan);
    const fm = lit(new T.MeshStandardMaterial({ color: '#c7cbd0', roughness: 0.35, metalness: 0.8 }));
    for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.BoxGeometry(0.34, 0.86, 0.02), fm); b.position.set(Math.sin(i * PI / 3) * 0.5, Math.cos(i * PI / 3) * 0.5, 0); b.rotation.z = -i * PI / 3; b.rotation.y = 0.5; const g = new T.Group(); g.add(b); fan.add(g); }
    const hubm = new T.Mesh(new T.SphereGeometry(0.16, 12, 8), fm); fan.add(hubm);
    B.box('metal', '#4d5357', 0.14, fy - 1.0, 0.14, fx - 0.7, 0, fz - 0.2); B.box('metal', '#4d5357', 0.14, fy - 1.0, 0.14, fx + 0.7, 0, fz - 0.2);
    // chemical canisters: the stock that is not refilled
    B.box('metal', '#35506a', 2.3, 0.05, 0.5, 5.75, 0.1, -3.55); B.box('metal', '#35506a', 2.3, 0.05, 0.5, 5.75, 0.85, -3.55); for (const a of [4.62, 6.88]) B.box('metal', '#35506a', 0.05, 1.5, 0.5, a, 0, -3.55);
    const cg = new T.CylinderGeometry(0.13, 0.13, 0.55, 12), cm = lit(new T.MeshStandardMaterial({ color: '#e9e4da', roughness: 0.4 }));
    const cans = new T.InstancedMesh(cg, cm, 16); cans.castShadow = true; scene.add(cans);
    const m4 = new T.Matrix4(); for (let i = 0; i < 16; i++) { m4.makeTranslation(B.wx(4.82 + (i % 8) * 0.27), B.wy(0.43 + Math.floor(i / 8) * 0.75), -3.55); cans.setMatrixAt(i, m4); }
    for (let i = 0; i < 16; i++) B.cy('paint', '#d9722a', 0.134, 0.02, 4.82 + (i % 8) * 0.27, 0.12 + Math.floor(i / 8) * 0.75, -3.55);
    B.rb('paint', '#22302c', 0.7, 0.5, 0.12, 4.9, 1.7, -5.88, 0.02); B.box('lamp', '#58d9c9', 0.5, 0.26, 0.012, 4.9, 1.83, -5.81);
    B.sign('AIR PLANT', 1.4, 2.4, 6.1, -5.86, { fg: '#d9fff0', bg: '#17382f' });
    R.fx = [2.45, 2.6, -4.3];
    highbay(3.4, -2.4, '#e2fff4', 0.6, 12);
    let spin = 0;
    upd.push((w, dt) => { const s = w.s, ok = !w.dead && !s.faults.some(f => f.kind === 'air'); spin += ((ok ? 5 : 0) - spin) * Math.min(1, dt * 1.5); fan.rotation.z -= spin * dt; cans.count = Math.max(0, Math.min(16, Math.ceil(16 * s.chem / Data.V.chemDays))); });
  })();

  /* =====================================================================================
   * SHAFT, SEALED LEVEL
   * ===================================================================================== */
  (function shaft() {
    const R = rooms.shaft, w = R.w, h = R.h, lx = (A.SHAFT - 606) * 0.05;
    B.o(R.x0, R.fy, R);
    B.box('matte', '#45403a', w + 0.8, h, 0.2, w / 2, 0, -D - 0.1);
    for (let y = 0.6; y < h; y += 1.1) B.box('matte', '#3a3631', w, 0.08, 0.06, w / 2, y, -5.96);
    for (let lv = 1; lv <= 6; lv++) {
      const L = A.LEVELS[lv], fy = Y(L.floor) - R.fy, cy = Y(L.top) - R.fy, hh = cy - fy;
      for (const sx of [-0.2, w + 0.2]) {                                           // walls to the rooms, with doorways
        B.box('matte', '#55504a', 0.4, hh, 2.8, sx, fy, -4.6); B.box('matte', '#55504a', 0.4, hh, 0.4, sx, fy, -0.2);
        B.box('matte', '#55504a', 0.4, hh - 2.3, 2.8, sx, fy + 2.3, -1.8); B.box('paint', YEL, 0.44, 0.07, 2.84, sx, fy + 2.26, -1.8);
        B.box('matte', '#55504a', 0.4, 0.3, D, sx, fy - 0.3, -D / 2);
      }
      // landing with a hole for the ladder
      B.box('metal', '#4a4e52', lx - 0.5, 0.3, D, (lx - 0.5) / 2, fy - 0.3, -D / 2); B.box('metal', '#4a4e52', w - lx - 0.5, 0.3, D, lx + 0.5 + (w - lx - 0.5) / 2, fy - 0.3, -D / 2);
      B.box('metal', '#4a4e52', 1.0, 0.3, D - 2.5, lx, fy - 0.3, -2.5 - (D - 2.5) / 2); B.box('metal', '#4a4e52', 1.0, 0.3, 1.1, lx, fy - 0.3, -0.55);
      B.sign(String(lv), 1.6, w / 2, fy + 2.75, -5.94, { fg: '#e8dcc0', bg: '#45403a', size: 60 });
      B.box('paint', DARK, 0.2, 0.1, 0.12, 0.35, fy + hh - 0.1, -5.9); B.sp('lamp', AMBER, 0.07, 0.35, fy + hh - 0.16, -5.86); B.lampAt(w / 2, fy + hh - 0.3, 3.6, 0.5);
      B.box('emerg', RED, 0.1, 0.06, 0.08, w - 0.35, fy + hh - 0.16, -5.86);
    }
    B.box('matte', '#3a3631', w + 0.8, 0.3, D, w / 2, -0.3, -D / 2);
    B.box('matte', '#3a3631', w + 0.8, 0.12, D, w / 2, h, -D / 2);
    ladder(lx, -2.05, 0, h - 0.1, '#b0a070', false);
    for (let y = 2.5; y < h - 0.5; y += 1.4) B.raw('metal', '#6b6452', C.arc, lx, y, -2.05, PI / 2, 0, 0, 1.1);
    for (let y = 0; y < h; y += 2.6) B.box('metal', '#6b6452', 0.03, 0.03, 0.5, lx, y + 0.5, -2.3);
    // risers: water, helium, air, and the cables
    B.pipe('paint', '#3a78b2', 0.07, [[0.35, 0.1, -5.6], [0.35, h - 0.1, -5.6]]); B.pipe('paint', '#b98d3a', 0.09, [[0.62, 0.1, -5.65], [0.62, h - 0.1, -5.65]]);
    B.box('metal', '#8b9298', 0.4, h - 0.2, 0.3, w - 0.55, 0.1, -5.75);
    for (let k = 0; k < 4; k++) B.cy('matte', pick(['#151515', '#2a1515', '#15202a'], k), 0.03, h - 0.2, w - 1.05 - k * 0.09, 0.1, -5.86, 1);
    for (let y = 1; y < h; y += 1.6) { B.box('metal', '#6f767c', 0.5, 0.05, 0.08, 0.5, y, -5.62); B.box('metal', '#6f767c', 0.5, 0.04, 0.06, w - 1.15, y, -5.86); }
  })();

  (function sealed() {
    const R = rooms.sealed, w = R.w, h = R.h; B.o(R.x0, R.fy, R);
    B.box('matte', '#141312', w, h, 0.2, w / 2, 0, -0.75); B.box('matte', '#1a1817', w, 0.2, 0.7, w / 2, -0.2, -0.35); B.box('matte', '#1a1817', w, 0.12, 0.7, w / 2, h, -0.35);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * w / n; if (Math.abs(x - (X(A.SHAFT) - R.x0)) < 1.3) continue;
      B.rb('paint', i % 2 ? '#41454e' : '#383c44', w / n - 0.06, h - 0.12, 0.12, x, 0.06, -0.55, 0.03);
      if (i % 4 === 1) B.box('glow', '#7a1208', 0.07, 0.035, 0.012, x, h - 0.32, -0.485);
      for (const y of [0.25, h - 0.25]) for (const a of [-1, 1]) B.sp('metal', '#3a3c42', 0.03, x + a * (w / n / 2 - 0.16), y, -0.48);
      B.box('paint', '#2c2f36', 0.07, h - 0.3, 0.05, x, 0.15, -0.47); B.box('paint', '#2c2f36', w / n - 0.2, 0.06, 0.04, x, 0.42, -0.47);
    }
    const hx = X(A.SHAFT) - R.x0;
    B.rb('paint', '#4a4e58', 2.3, h - 0.1, 0.16, hx, 0.05, -0.55, 0.04); hazard(hx - 1.15, hx + 1.15, -0.2, 0.2);
    B.cz('metal', '#3e4047', 0.78, 0.18, hx, h / 2, -0.44); B.to('metal', '#5a5d66', 0.78, 0.05, hx, h / 2, -0.35); B.to('metal', '#8b9298', 0.3, 0.03, hx, h / 2, -0.3);
    for (let i = 0; i < 3; i++) B.box('metal', '#8b9298', 0.04, 0.6, 0.03, hx, h / 2, -0.3, 0, 0, i * PI / 3);
    for (let i = 0; i < 8; i++) B.cz('metal', '#6f767c', 0.045, 0.08, hx + Math.cos(i * PI / 4) * 0.64, h / 2 + Math.sin(i * PI / 4) * 0.64, -0.34);
    B.sign('SEALED LEVEL', 1.9, hx - 3.0, h / 2, -0.43, { fg: '#b9ad9c', bg: '#2a2d33' }); B.sign('LOCKED', 1.1, hx + 2.6, h / 2, -0.43, { fg: '#b9ad9c', bg: '#2a2d33' });
    dyn.seal = glowMat('#ff2a1a'); dynMesh(new T.SphereGeometry(0.05, 8, 6), dyn.seal, hx + 0.95, h - 0.4, -0.42);
    dyn.dormant = glowMat('#ffb23e'); dynMesh(new T.SphereGeometry(0.045, 8, 6), dyn.dormant, hx - 0.95, h - 0.4, -0.42);
  })();

  /* =====================================================================================
   * ROCK, SURFACE, SKY
   * ===================================================================================== */
  (function rock() {
    const sh = new T.Shape(); sh.moveTo(-190, -90); sh.lineTo(190, -90); sh.lineTo(190, 3); sh.lineTo(-190, 3); sh.lineTo(-190, -90);
    const rr = (x, y, w, h, r) => { const p = new T.Path(); p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); return p; };
    const frames = [];
    for (const id in rooms) {
      const R = rooms[id];
      sh.holes.push(rr(R.x0, R.fy, R.w, R.h, 0.14));
      const f = new T.Shape(), t = id === 'sealed' ? 0.1 : 0.13;
      f.moveTo(R.x0 - t, R.fy - t); f.lineTo(R.x1 + t, R.fy - t); f.lineTo(R.x1 + t, R.cy + t); f.lineTo(R.x0 - t, R.cy + t); f.lineTo(R.x0 - t, R.fy - t);
      f.holes.push(rr(R.x0, R.fy, R.w, R.h, 0.14));
      const g = new T.ExtrudeGeometry(f, { depth: 0.34, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -0.22);
      frames.push(g);
    }
    const fg = new T.ShapeGeometry(sh, 4), uv = fg.attributes.uv, pos = fg.attributes.position, RR = MAT.rockRect;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - RR.x0) / (RR.x1 - RR.x0), (pos.getY(i) - RR.y0) / (RR.y1 - RR.y0));
    const face = new T.Mesh(fg, MAT.rock); face.receiveShadow = true; scene.add(face);
    const fm = new T.Mesh(C.mergeGeometries(frames.map(g => { const q = g.index ? g.toNonIndexed() : g; return q; })), lit(new T.MeshStandardMaterial({ color: '#77716a', roughness: 0.8, metalness: 0.1 })));
    fm.castShadow = true; fm.receiveShadow = true; scene.add(fm);
    // what is behind the cut where nothing was built: darkness
    const back = new T.Mesh(new T.PlaneGeometry(90, 45), new T.MeshBasicMaterial({ color: 0x050404 })); back.position.set(0, -19.7, -6.6); scene.add(back);
  })();

  (function surface() {
    const g = new T.PlaneGeometry(420, 170, 140, 56); g.rotateX(-PI / 2); g.translate(0, 3, -85);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color();
    const n2 = (x, z) => Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * 0.5 + Math.sin(x * 0.043 + z * 0.09 + 2) * 0.9 + Math.sin(x * 0.31 + z * 0.23) * 0.18;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), far = clamp(-z / 30, 0, 1), flat = clamp((Math.abs(x) - 30) / 40, 0, 1);
      const y = 3 + n2(x, z) * (0.25 + far * 1.6) * (0.3 + 0.7 * Math.max(far, flat)) + Math.pow(clamp(-z / 170, 0, 1), 2) * 7;
      p.setY(i, z > -0.5 ? 3 : y);
      const q = hash(x * 3.1 + z * 7.7); const d2 = 0.6 + 0.4 * Math.sin(x * 0.13 + z * 0.21) * Math.sin(z * 0.17 - x * 0.05); c.setRGB((0.1 + q * 0.05) * d2 + 0.02, (0.085 + q * 0.04) * d2 + 0.018, (0.08 + q * 0.04) * d2 + 0.018); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })); ground.receiveShadow = true; scene.add(ground);
    B.o(0, 3, null);
    // the old headframe
    const hx = X(175), hz = -7;
    for (const [a, b] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) B.pipe('metal', '#2a2422', 0.09, [[hx + a, 0, hz + b], [hx + a * 0.35, 8.2, hz + b * 0.35]], false);
    for (let k = 1; k < 5; k++) { const y = k * 1.7, f = 1 - 0.65 * y / 8.2; B.box('metal', '#2a2422', 3.2 * f, 0.08, 0.08, hx, y, hz + 1.2 * f); B.box('metal', '#2a2422', 3.2 * f, 0.08, 0.08, hx, y, hz - 1.2 * f); B.box('metal', '#2a2422', 0.08, 0.08, 2.4 * f, hx - 1.6 * f, y, hz); B.box('metal', '#2a2422', 0.08, 0.08, 2.4 * f, hx + 1.6 * f, y, hz); B.box('metal', '#2a2422', 0.06, 2.0, 0.06, hx, y - 0.85, hz + 1.2 * f, 0, 0, 0.9); B.box('metal', '#2a2422', 0.06, 2.0, 0.06, hx, y - 0.85, hz + 1.2 * f, 0, 0, -0.9); }
    B.to('metal', '#2a2422', 1.0, 0.07, hx, 8.6, hz, 'z'); for (let i = 0; i < 4; i++) B.box('metal', '#2a2422', 0.05, 2.0, 0.05, hx, 8.6, hz, 0, 0, i * PI / 4);
    B.pipe('metal', '#2a2422', 0.07, [[hx + 0.6, 8.3, hz], [hx + 6.5, 0.2, hz]], false); B.rb('matte', '#231f1e', 3.0, 2.2, 2.6, hx + 7.2, 0, hz, 0.05); B.box('matte', '#1c1918', 3.3, 0.14, 2.9, hx + 7.2, 2.2, hz);
    // service entrance, half buried
    B.rb('matte', '#34302e', 3.4, 1.7, 2.4, X(1120), 0, -5, 0.08); B.box('metal', '#1d1b1a', 1.1, 1.3, 0.1, X(1120), 0, -3.78); B.box('matte', '#2a2625', 3.8, 0.2, 2.8, X(1120), 1.7, -5);
    // dead trees, stones, fence
    for (let i = 0; i < 16; i++) {
      const x = -58 + i * 7.6 + hash(i) * 4, z = -9 - hash(i * 3) * 30, hh = 2.6 + hash(i * 5) * 3;
      if (Math.abs(x - X(825)) < 9 || Math.abs(x - hx) < 5) continue;
      B.pipe('matte', '#141111', 0.11, [[x, -0.3, z], [x + 0.15, hh * 0.6, z], [x - 0.1, hh, z]], false);
      for (let k = 0; k < 4; k++) { const y = hh * (0.4 + k * 0.14), s = k % 2 ? 1 : -1; B.pipe('matte', '#141111', 0.05, [[x, y, z], [x + s * (0.8 + hash(i + k)), y + 0.7, z + (hash(k * i) - 0.5)]], false); }
    }
    for (let i = 0; i < 40; i++) { const x = (hash(i * 1.9) - 0.5) * 110, z = -1.2 - hash(i * 4.3) * 22; B.ico('matte', '#1f1c1c', 0.25 + hash(i) * 0.6, x, 0.05, z, 0.55, i); }
    for (let i = 0; i < 14; i++) { const x = X(280) + i * 2.2; B.box('matte', '#1a1716', 0.08, 1.2 - (i % 5 === 3 ? 0.5 : 0), 0.08, x, 0, -2.6); if (i % 5 !== 3 && i < 13) B.box('matte', '#1a1716', 2.2, 0.03, 0.03, x + 1.1, 0.9, -2.6); }
    // cooler pit and the four coolers, hauled up from below
    const cxm = X(825);
    B.box('matte', '#262322', 13, 0.25, 4.2, cxm, 0, -5); B.box('matte', '#0c0b0b', 12.2, 0.02, 3.4, cxm, 0.25, -5);
    for (const a of [-6.3, 6.3]) B.box('matte', '#302c2a', 0.3, 0.5, 4.2, cxm + a, 0, -5);
    const cool = new T.Group(); scene.add(cool); dyn.fans = [];
    const cm = new T.MeshStandardMaterial({ color: '#7d858c', roughness: 0.5, metalness: 0.6 }), dk = new T.MeshStandardMaterial({ color: '#1d2023', roughness: 0.7, metalness: 0.4 }), bl = new T.MeshStandardMaterial({ color: '#c7cbd0', roughness: 0.4, metalness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const u = new T.Group(); u.position.set(X(740 + i * 54), 3, -5); cool.add(u);
      const mast = new T.Mesh(new T.CylinderGeometry(0.1, 0.12, 2.6, 8), dk); mast.position.y = -0.3; u.add(mast);
      const box = new T.Mesh(new RoundedBoxGeometry(2.2, 0.9, 2.2, 2, 0.06), cm); box.position.y = 1.35; box.castShadow = true; u.add(box);
      for (let k = 0; k < 9; k++) { const f = new T.Mesh(new T.BoxGeometry(2.24, 0.03, 0.05), dk); f.position.set(0, 1.0 + k * 0.085, 1.1); u.add(f); }
      const ring = new T.Mesh(new T.TorusGeometry(0.78, 0.07, 8, 24), dk); ring.rotation.x = PI / 2; ring.position.y = 1.83; u.add(ring);
      const fan = new T.Group(); fan.position.y = 1.84; u.add(fan); dyn.fans.push(fan);
      for (let k = 0; k < 5; k++) { const b = new T.Mesh(new T.BoxGeometry(0.72, 0.02, 0.2), bl); b.position.set(Math.cos(k * 1.2566) * 0.38, 0, Math.sin(k * 1.2566) * 0.38); b.rotation.y = -k * 1.2566; b.rotation.x = 0.35; fan.add(b); }
    }
    dyn.cool = cool;
    // ridges far off
    for (let k = 0; k < 3; k++) {
      const s = new T.Shape(); s.moveTo(-260, 0);
      for (let x = -260; x <= 260; x += 6) s.lineTo(x, 5 + k * 3.5 + Math.sin(x * 0.02 + k * 2) * 2.6 + Math.sin(x * 0.07 + k) * 1.3 + hash(x + k * 50) * 1.1);
      s.lineTo(260, 0);
      const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: new T.Color().setRGB(0.05 + k * 0.035, 0.028 + k * 0.014, 0.026 + k * 0.008), fog: false })); m.position.set(0, 2 - k * 1.5, -100 - k * 25); scene.add(m);
    }
    // sky: ash and a glow that does not go out
    dyn.sky = new T.ShaderMaterial({
      depthWrite: false, fog: false, uniforms: { uT: { value: 0 }, uDay: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uT,uDay;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(7.1,3.2); a*=.5; } return s; }
void main(){ float h=vUv.y; vec2 q=vec2(vUv.x*9.0,h*3.0);
 float cl=fbm(q+vec2(uT*0.012,0.0)+fbm(q*1.7-vec2(uT*0.02,0.0))*0.8);
 vec3 top=mix(vec3(0.012,0.011,0.018),vec3(0.07,0.075,0.09),uDay);
 vec3 mid=mix(vec3(0.07,0.035,0.04),vec3(0.2,0.16,0.14),uDay);
 vec3 hor=mix(vec3(0.75,0.22,0.05),vec3(0.6,0.36,0.2),uDay);
 vec3 c=mix(hor,mid,smoothstep(0.03,0.2,h)); c=mix(c,top,smoothstep(0.14,0.6,h));
 float d=length((vUv-vec2(0.36,0.055))*vec2(4.2,2.6)); c+=vec3(1.6,0.5,0.1)*exp(-d*d*9.0)*(0.75+0.25*sin(uT*0.6))*(1.0-0.6*uDay);
 float d2=length((vUv-vec2(0.63,0.05))*vec2(6.0,3.4)); c+=vec3(0.9,0.25,0.06)*exp(-d2*d2*10.0)*(0.6+0.4*sin(uT*0.43+2.0))*(1.0-0.6*uDay);
 c*=0.35+1.1*cl; c+=vec3(0.25,0.08,0.02)*pow(cl,3.0)*(1.0-smoothstep(0.02,0.4,h));
 gl_FragColor=vec4(c,1.0); }`
    });
    const sky = new T.Mesh(new T.PlaneGeometry(900, 260), dyn.sky); sky.position.set(0, 127, -190); sky.renderOrder = -10; scene.add(sky);
  })();

  /* flood water over the systems level */
  (function flood() {
    dyn.flood = C.waterMat(0.85);
    const g = new T.BoxGeometry(60.6, 1, 5.9); g.translate(0, 0.5, 0);
    dyn.floodMesh = new T.Mesh(g, dyn.flood); dyn.floodMesh.position.set(0, Y(628), -3); dyn.floodMesh.visible = false; dyn.floodMesh.renderOrder = 3; scene.add(dyn.floodMesh);
    dyn.alarm = new T.PointLight(0xff2a14, 0, 9, 2); scene.add(dyn.alarm);
  })();

  /* ---------- what moves each frame ---------- */
  dyn.update = (w, dt) => {
    const s = w.s, t = w.t, up = s.restarted && !s.tripped;
    for (const f of upd) f(w, dt);
    // CUSTODE: three lamps, slow when quiet, quick when it speaks
    dyn.lamps.forEach((m, i) => { const k = w.talking ? 2.6 + 1.6 * Math.sin(t * 14 + i * 2.1) : 1.9 + 0.6 * Math.sin(t * 2.1 - i * 1.05); setGlow(m, Math.max(1.2, k)); });
    // reactor units
    dyn.cores.forEach((m, i) => {
      if (i === 3) { m.color.setRGB(0.05, 0.12, 0.2); return; }
      if (up) { const k = 2.4 + 0.5 * Math.sin(t * 2.3 + i * 2) + 0.2 * Math.sin(t * 11 + i); m.color.setRGB(1.0 * k, 0.42 * k, 0.1 * k); }
      else if (s.tripped) { const k = 0.25 + 0.2 * Math.sin(t * 5 + i); m.color.setRGB(0.9 * k, 0.08 * k, 0.04 * k); }
      else m.color.setRGB(0.12, 0.05, 0.03);
    });
    rooms.reactor.light.intensity = up ? 30 + 5 * Math.sin(t * 2.3) : 0;
    rooms.core.light.intensity = 3 + (w.talking ? 2.5 : 0.6) * Math.sin(t * (w.talking ? 14 : 2));
    MAT.emerg.color.setRGB(w.dead ? 2.2 + Math.sin(t * 3) : 0.12, 0.012, 0.008);
    setGlow(dyn.seal, 1.2 + Math.sin(t * 1.3)); setGlow(dyn.dormant, 0.35 + 0.3 * Math.sin(t * 0.5));
    // water
    const lvl = clamp(s.cistern / Data.V.cisternL, 0, 1), wh = Math.max(0.02, lvl * dyn.waterMax);
    // a dry tank has no water at all: a skin left lying on the floor fights with it for the same pixels and flickers in patches
    dyn.waterMesh.visible = lvl > 0.003;
    dyn.waterMesh.scale.y = wh; dyn.water.uniforms.uTop.value = dyn.waterBase + wh; dyn.water.uniforms.uT.value = t; dyn.water.uniforms.uL.value = 0.25 + 0.75 * rooms.cistern.L;
    dyn.tankWater.uniforms.uT.value = t; dyn.tankWater.uniforms.uL.value = 0.25 + 0.75 * rooms.algae.L;
    dyn.floodMesh.visible = s.flood > 0;
    if (s.flood > 0) { const fh = s.flood * 9; dyn.floodMesh.scale.y = fh; dyn.flood.uniforms.uTop.value = Y(628) + fh; dyn.flood.uniforms.uT.value = t; dyn.flood.uniforms.uL.value = 0.5; }
    // coolers
    const upc = s.sinkBack ? 1 : clamp(s.progress.coolers / 40, 0, 0.8);
    dyn.cool.position.y += ((-1.25 + upc * 1.6) - dyn.cool.position.y) * Math.min(1, dt * 2);
    if (s.sinkBack && !w.dead) for (const f of dyn.fans) f.rotation.y += dt * 9;
    // alarm lamp in the room of the first fault
    const f0 = s.faults[0], fr = f0 && rooms[A.FAULT_ROOM[f0.kind]];
    if (fr) { dyn.alarm.position.set((fr.x0 + fr.x1) / 2, fr.cy - 0.6, -2.5); dyn.alarm.intensity = 30 + 28 * Math.sin(t * 6); } else dyn.alarm.intensity = 0;
    dyn.sky.uniforms.uT.value = t; dyn.sky.uniforms.uDay.value = clamp(s.day / 400, 0, 1) * 0.55;
  };
};
