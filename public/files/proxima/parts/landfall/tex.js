/* Landfall: textures drawn by code (no images beyond assets/surf). Facade atlas with a matching window-light atlas, road tiles,
   small utility textures. Pictures only; reads nothing from the rules. */
(function () {
  'use strict';
  const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

  /* ---- facade atlas: 4 x 8 cells of 256 px (128 px on phones). Each cell is one bay of wall (3 m x 3 m) or a roof tile that repeats.
     Four sheets are drawn together, so every material has what a real one has: albedo (A), the lamp colour of glass that can glow at night (E),
     a height sheet (H: 128 flat, windows sunk, frames, sills and ribs raised) that becomes the normal map, and roughness/metal (M: r = roughness, g = metal).
     STYLE ids are used by build3d.js. ---- */
  const STYLE = { plaster: 0, terra: 1, strip: 2, office: 3, metal: 4, glass: 5, medical: 6, shop: 7, armour: 8, roofGravel: 9, roofSolar: 10, roofSheet: 11, roofWhite: 12, fabric: 13, lab: 14, hazard: 15, container: 16,
    signMarket: 17, signClinic: 18, signLab: 19, signGrow: 20, signWorks: 21, signSchool: 22, signRescue: 23, teal: 24, glassBlue: 25, concrete: 26, olive: 27, ochre: 28, plate: 29, greenglass: 30, rose: 31 };
  STYLE.housePlain = STYLE.plaster; STYLE.houseWarm = STYLE.terra;
  const ROWS = 8;
  function facadeAtlas() {
    const S = 256, K = (window.Mobile && window.Mobile.phone) ? 0.5 : 1, CW = S * 4 * K, CH = S * ROWS * K;
    const [A, a] = mk(CW, CH), [E, e] = mk(CW, CH), [Hc, h] = mk(CW, CH), [M, m] = mk(CW, CH);
    for (const c of [a, e, h, m]) c.setTransform(K, 0, 0, K, 0, 0);
    e.fillStyle = '#000'; e.fillRect(0, 0, S * 4, S * ROWS); h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, S * 4, S * ROWS); m.fillStyle = 'rgb(217,0,0)'; m.fillRect(0, 0, S * 4, S * ROWS);
    const R = rnd(77), g8 = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
    const origin = (id) => [(id % 4) * S, ((id / 4) | 0) * S];
    /* R_: paint a rectangle on the sheets. c albedo, e lamp (null clears), h height, r roughness, mt metal */
    const R_ = (x, y, w, hh, o) => {
      if (o.c) { a.fillStyle = o.c; a.fillRect(x, y, w, hh); }
      if (o.e !== undefined) { e.fillStyle = o.e || '#000'; e.fillRect(x, y, w, hh); }
      if (o.h !== undefined) { h.fillStyle = g8(o.h); h.fillRect(x, y, w, hh); }
      if (o.r !== undefined || o.mt !== undefined) { m.fillStyle = `rgb(${Math.round((o.r == null ? 0.85 : o.r) * 255)},${Math.round((o.mt || 0) * 255)},0)`; m.fillRect(x, y, w, hh); }
    };
    const cell = (id, fn) => { const [x, y] = origin(id); for (const c of [a, e, h, m]) { c.save(); c.beginPath(); c.rect(x, y, S, S); c.clip(); } fn(x, y); for (const c of [a, e, h, m]) c.restore(); };
    const grain = (x0, y0, amt, n) => { for (let i = 0; i < n; i++) { const x = x0 + R() * S, y = y0 + R() * S, w = 3 + R() * 18, hh = 1 + R() * 3; a.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * amt})`; a.fillRect(x, y, w, hh); } };
    const WARM = '#ffcf8a', WARM2 = '#ffb35c', COOL = '#bfe4ff', DARK = '#1a1c1e';
    const pane = (x, y, w, hh, glass, lamp, o) => {                 // a window: frame, sunk dark glass with a faint sky gradient and a streak, glow mask
      o = o || {};
      R_(x - 3, y - 3, w + 6, hh + 6, { c: o.frame || DARK, h: 185, r: 0.5, mt: 0.35 });
      R_(x, y, w, hh, { h: 62, r: o.r == null ? 0.1 : o.r, mt: 0, e: lamp || null });
      const g = a.createLinearGradient(0, y, 0, y + hh); g.addColorStop(0, glass[0]); g.addColorStop(1, glass[1]); a.fillStyle = g; a.fillRect(x, y, w, hh);
      a.fillStyle = 'rgba(255,255,255,.07)'; a.beginPath(); a.moveTo(x, y + hh); a.lineTo(x + w * 0.55, y); a.lineTo(x + w * 0.8, y); a.lineTo(x + w * 0.25, y + hh); a.fill();
      if (o.mull) for (let i = 1; i <= o.mull; i++) R_(x + (w * i) / (o.mull + 1) - 2, y, 4, hh, { c: o.frame || DARK, e: null, h: 180, r: 0.5, mt: 0.3 });
      if (o.tran) R_(x, y + hh * 0.28, w, 4, { c: o.frame || DARK, e: null, h: 180, r: 0.5, mt: 0.3 });
    };
    const band = (x, y, w, hh, col, ht, r) => R_(x, y, w, hh, { c: col, h: ht == null ? 165 : ht, r: r == null ? 0.88 : r });
    const stripes = (x, y, n, step, w, col, ht) => { for (let i = 0; i < n; i++) R_(x + i * step, y, w, S, { c: col, h: ht, r: 0.6, mt: 0.45 }); };

    // 0 plaster: warm white stucco, tall windows with shutters, sills and lintels
    cell(0, (x, y) => { R_(x, y, S, S, { c: '#d6cebf', h: 128, r: 0.92 }); grain(x, y, 0.06, 50);
      for (const wx of [32, 158]) { R_(x + wx - 17, y + 64, 14, 122, { c: '#3f6e76', h: 150, r: 0.6 }); R_(x + wx + 67, y + 64, 14, 122, { c: '#3f6e76', h: 150, r: 0.6 }); pane(x + wx, y + 70, 64, 112, ['#2a3946', '#10161c'], wx < 100 ? WARM : WARM2, { mull: 1 }); band(x + wx - 8, y + 184, 80, 9, '#b6ad9c', 195); band(x + wx - 8, y + 56, 80, 8, '#b6ad9c', 175); }
      band(x, y, S, 7, '#a9a090', 170); band(x, y + S - 8, S, 8, '#8e8678', 108); });
    // 1 terracotta: rust panels, a wide window and a balcony door, a pale spandrel band
    cell(1, (x, y) => { R_(x, y, S, S, { c: '#b0613f', h: 128, r: 0.85 }); for (let i = 0; i < 4; i++) R_(x + i * 64 + 61, y, 3, S, { c: '#8d4a30', h: 100, r: 0.9 }); grain(x, y, 0.08, 70);
      band(x, y + 196, S, 26, '#dad3c3', 175); pane(x + 22, y + 52, 118, 112, ['#2b3743', '#11181e'], WARM, { mull: 1 }); pane(x + 164, y + 40, 62, 150, ['#2b3743', '#11181e'], WARM2); band(x, y, S, 6, '#8a4a30', 165); });
    // 2 strip: ribbon windows between pale bands, a dark red spandrel
    cell(2, (x, y) => { R_(x, y, S, S, { c: '#cfcbbe', h: 128, r: 0.9 }); grain(x, y, 0.06, 50); pane(x + 6, y + 60, 244, 100, ['#34424e', '#141a20'], WARM, { mull: 3 }); band(x, y + 206, S, 22, '#8a3c2a', 172); band(x, y, S, 6, '#b2ae9f', 168); });
    // 3 office: dark curtain wall, a grid of glass in a steel frame
    cell(3, (x, y) => { R_(x, y, S, S, { c: '#3c434a', h: 118, r: 0.5, mt: 0.5 }); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) pane(x + 8 + i * 124, y + 8 + j * 124, 112, 112, ['#6c8aa2', '#223240'], j === 0 && i === 1 ? COOL : (i + j) % 2 ? WARM : null, { mull: 1, tran: true, r: 0.06 }); });
    // 4 industrial corrugated metal with a vent louvre and a yellow guard rail
    cell(4, (x, y) => { R_(x, y, S, S, { c: '#8b9296', h: 128, r: 0.55, mt: 0.6 }); for (let i = 0; i < 32; i++) R_(x + i * 8, y, 4, S, { c: i % 2 ? 'rgba(0,0,0,.20)' : 'rgba(255,255,255,.10)', h: i % 2 ? 100 : 156, r: 0.5, mt: 0.65 });
      R_(x + 146, y + 140, 78, 62, { c: '#262a2c', h: 90, r: 0.6, mt: 0.4 }); for (let i = 0; i < 6; i++) R_(x + 150, y + 146 + i * 9, 70, 4, { c: '#565c60', h: 170, r: 0.5, mt: 0.5 }); band(x, y + 232, S, 24, '#b9912c', 150, 0.7); grain(x, y, 0.1, 80); R_(x + 22, y + 26, 18, 8, { e: '#ff9a3c' }); });
    // 5 greenhouse: glass ribs, a far-red grow light inside
    cell(5, (x, y) => { R_(x, y, S, S, { c: '#1d2123', h: 150, r: 0.5, mt: 0.5 }); for (let i = 0; i < 3; i++) pane(x + 8 + i * 82, y + 22, 72, 212, ['#5a463f', '#201a16'], i === 1 ? '#a85a3a' : '#4a2c24', { frame: '#2a2f31', r: 0.06 }); });
    // 6 medical: white panel, blue band, tall windows
    cell(6, (x, y) => { R_(x, y, S, S, { c: '#dde1e0', h: 128, r: 0.78 }); band(x, y + 204, S, 20, '#2f77a6', 172, 0.6); band(x, y, S, 5, '#c0c6c6', 168); pane(x + 24, y + 38, 80, 130, ['#3e5e78', '#16222e'], COOL, { mull: 1 }); pane(x + 150, y + 38, 80, 130, ['#3e5e78', '#16222e'], COOL, { mull: 1 }); grain(x, y, 0.04, 30); });
    // 7 shop: big display glass under an awning
    cell(7, (x, y) => { R_(x, y, S, S, { c: '#6f6a60', h: 128, r: 0.85 }); for (let i = 0; i < 8; i++) R_(x + i * 32, y, 32, 46, { c: i % 2 ? '#d9d3c0' : '#b2432b', h: i % 2 ? 175 : 168, r: 0.85 }); pane(x + 14, y + 66, 228, 150, ['#506072', '#222c34'], '#ffd28a', { mull: 1 }); band(x, y + 220, S, 36, '#4a463f', 150); });
    // 8 armour: shelter and reactor concrete, panel joints, a red and yellow hazard foot
    cell(8, (x, y) => { R_(x, y, S, S, { c: '#82857f', h: 128, r: 0.92 }); band(x, y, S, 4, '#5c5e59', 100); band(x, y + 126, S, 4, '#5c5e59', 100); band(x + 126, y, 4, S, '#5c5e59', 100); grain(x, y, 0.1, 110); band(x, y + 236, S, 8, '#b92f1f', 150); for (let i = 0; i < 9; i++) band(x + i * 30, y + 244, 14, 12, '#e3a52c', 150); });
    // 9 gravel roof, 10 solar roof, 11 sheet roof, 12 white membrane
    cell(9, (x, y) => { R_(x, y, S, S, { c: '#8e8a80', h: 128, r: 0.95 }); grain(x, y, 0.13, 160); band(x, y, S, 3, '#7c786e', 112); band(x, y + 126, S, 3, '#7c786e', 112); });
    cell(10, (x, y) => { R_(x, y, S, S, { c: '#141c2c', h: 140, r: 0.3, mt: 0.2 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const g = a.createLinearGradient(x + i * 64, y + j * 64, x + i * 64 + 60, y + j * 64 + 60); g.addColorStop(0, '#2a3f6c'); g.addColorStop(1, '#0e1628'); R_(x + i * 64 + 3, y + j * 64 + 3, 58, 58, { h: 120, r: 0.18, mt: 0.05 }); a.fillStyle = g; a.fillRect(x + i * 64 + 3, y + j * 64 + 3, 58, 58); a.fillStyle = 'rgba(170,200,240,.28)'; for (let k = 1; k < 4; k++) a.fillRect(x + i * 64 + 3 + k * 14, y + j * 64 + 3, 1, 58); } });
    cell(11, (x, y) => { R_(x, y, S, S, { c: '#7b8284', h: 128, r: 0.55, mt: 0.5 }); for (let i = 0; i < 8; i++) R_(x + i * 32, y, 4, S, { c: 'rgba(0,0,0,.25)', h: 170, r: 0.5, mt: 0.6 }); grain(x, y, 0.14, 150); });
    cell(12, (x, y) => { R_(x, y, S, S, { c: '#c9c9bf', h: 128, r: 0.8 }); band(x, y, S, 3, '#a9a99f', 110); band(x, y + 126, S, 3, '#a9a99f', 110); band(x + 126, y, 3, S, '#b4b4aa', 112); });
    // 13 inflatable habitat fabric with seams
    cell(13, (x, y) => { R_(x, y, S, S, { c: '#d6d0c0', h: 128, r: 0.95 }); for (let i = 0; i < 4; i++) R_(x + i * 64, y, 4, S, { c: 'rgba(60,50,40,.35)', h: 100, r: 0.9 }); band(x, y + 120, S, 4, '#bdb6a4', 104); pane(x + 96, y + 90, 64, 64, ['#33414d', '#12181e'], WARM2); grain(x, y, 0.05, 40); });
    // 14 lab: dark glass ribbon with cyan light over a white sill
    cell(14, (x, y) => { R_(x, y, S, S, { c: '#eceeee', h: 128, r: 0.65 }); pane(x + 8, y + 36, 240, 92, ['#46738a', '#12202a'], COOL, { mull: 2, r: 0.07 }); pane(x + 8, y + 148, 240, 70, ['#46738a', '#12202a'], null, { mull: 2, r: 0.07 }); band(x, y + 228, S, 28, '#2f4a5a', 170, 0.5); });
    // 15 hazard stripes
    cell(15, (x, y) => { R_(x, y, S, S, { c: '#d6a820', h: 128, r: 0.7 }); a.fillStyle = '#1a1a1a'; for (let i = -4; i < 12; i++) { a.beginPath(); a.moveTo(x + i * 40, y); a.lineTo(x + i * 40 + 20, y); a.lineTo(x + i * 40 + 20 - S, y + S); a.lineTo(x + i * 40 - S, y + S); a.fill(); } });
    // 16 shipping container: corrugated, door bars (tinted by the vertex colour)
    cell(16, (x, y) => { R_(x, y, S, S, { c: '#cdc8bc', h: 128, r: 0.6, mt: 0.5 }); for (let i = 0; i < 24; i++) R_(x + i * 11, y, 5, S, { c: i % 2 ? 'rgba(0,0,0,.20)' : 'rgba(255,255,255,.12)', h: i % 2 ? 96 : 160, r: 0.55, mt: 0.55 });
      band(x, y, S, 10, '#8a8a84', 190, 0.5); band(x, y + S - 10, S, 10, '#8a8a84', 190, 0.5); R_(x + 150, y + 30, 8, 196, { c: '#2b2d2e', h: 200, r: 0.5, mt: 0.6 }); R_(x + 176, y + 30, 8, 196, { c: '#2b2d2e', h: 200, r: 0.5, mt: 0.6 });
      a.fillStyle = 'rgba(255,255,255,.78)'; a.font = '700 14px sans-serif'; a.fillText('PRX 4417', x + 18, y + 230); for (let i = 0; i < 30; i++) { a.fillStyle = `rgba(${R() < 0.5 ? '120,60,30' : '0,0,0'},${R() * 0.22})`; a.fillRect(x + R() * S, y + R() * S, 2 + R() * 24, 1 + R() * 3); } });
    // 17-23 signs: a backlit board, one per use. Text is drawn in the studio face (redone once the font is there).
    const sign = (id, word, bg, fg, lamp, mark) => { cell(id, (x, y) => { R_(x, y, S, S, { c: bg, h: 150, r: 0.45, mt: 0.2 }); band(x, y, S, 5, 'rgba(255,255,255,.12)', 190); band(x, y + S - 5, S, 5, 'rgba(0,0,0,.4)', 100);
      a.strokeStyle = fg; a.lineWidth = 5; a.strokeRect(x + 7, y + 7, S - 14, S - 14); e.strokeStyle = lamp; e.lineWidth = 5; e.strokeRect(x + 7, y + 7, S - 14, S - 14);
      let fs = 118; const face = '"Source Serif Pro", "Source Sans Pro", Impact, sans-serif'; a.textAlign = 'center'; a.textBaseline = 'middle'; e.textAlign = 'center'; e.textBaseline = 'middle';
      a.font = `800 ${fs}px ${face}`; while (a.measureText(word).width > S - 44 && fs > 30) { fs -= 6; a.font = `800 ${fs}px ${face}`; } e.font = a.font;
      const ty = mark ? y + S * 0.62 : y + S / 2; a.fillStyle = fg; a.fillText(word, x + S / 2, ty); e.fillStyle = lamp; e.fillText(word, x + S / 2, ty);
      if (mark === 'cross') { a.fillStyle = '#d23a2a'; a.fillRect(x + S / 2 - 10, y + 26, 20, 56); a.fillRect(x + S / 2 - 28, y + 44, 56, 20); e.fillStyle = '#ff4a3a'; e.fillRect(x + S / 2 - 10, y + 26, 20, 56); e.fillRect(x + S / 2 - 28, y + 44, 56, 20); } }); };
    sign(17, 'MARKET', '#2a1c12', '#ffd9a0', '#ffb55a'); sign(18, 'CLINIC', '#e4e8e6', '#1c5f8a', '#a8e0ff', 'cross'); sign(19, 'LAB', '#14222c', '#bfe9ff', '#7fd6ff'); sign(20, 'GROW', '#1c1418', '#ff9ec4', '#ff7aa8');
    sign(21, 'WORKS', '#2a2018', '#ffb04a', '#ff9a30'); sign(22, 'SCHOOL', '#d8c9a0', '#3a2a18', '#ffe2a0'); sign(23, 'RESCUE', '#a8261c', '#ffe9dc', '#ff6a50');
    // 24 teal: teal panels, door-height windows with a rail (a balcony wall), white trim
    cell(24, (x, y) => { R_(x, y, S, S, { c: '#3f8f94', h: 128, r: 0.8 }); for (let i = 0; i < 4; i++) R_(x + i * 64 + 62, y, 3, S, { c: '#2c6a70', h: 104, r: 0.85 }); pane(x + 26, y + 40, 70, 160, ['#2a3a48', '#10181f'], WARM, { mull: 1 }); pane(x + 160, y + 40, 70, 160, ['#2a3a48', '#10181f'], null, { mull: 1 }); R_(x + 18, y + 150, 86, 5, { c: '#e4e0d2', h: 200, r: 0.5, mt: 0.3 }); R_(x + 152, y + 150, 86, 5, { c: '#e4e0d2', h: 200, r: 0.5, mt: 0.3 }); band(x, y, S, 6, '#e4e0d2', 172); });
    // 25 blue curtain wall: reflective glass, thin mullions, spandrel bands
    cell(25, (x, y) => { R_(x, y, S, S, { c: '#52666f', h: 128, r: 0.4, mt: 0.6 }); for (let i = 0; i < 4; i++) pane(x + 6 + i * 62, y + 8, 56, 170, ['#7fa5b8', '#2a4658'], (i === 1 || i === 3) ? COOL : (i === 2 ? WARM : null), { r: 0.05, frame: '#2c3a42' }); band(x, y + 188, S, 56, '#6f8791', 150, 0.45); R_(x, y + 188, S, 56, { mt: 0.5 }); });
    // 26 concrete: board-formed grey, deep punched windows
    cell(26, (x, y) => { R_(x, y, S, S, { c: '#9c9d98', h: 128, r: 0.94 }); for (let i = 0; i < 16; i++) R_(x, y + i * 16, S, 2, { c: 'rgba(0,0,0,.16)', h: 108, r: 0.95 }); grain(x, y, 0.1, 140);
      for (const wx of [24, 150]) { R_(x + wx - 8, y + 50, 90, 122, { c: '#7c7d78', h: 160 }); pane(x + wx, y + 58, 74, 106, ['#33424e', '#11181e'], wx < 100 ? COOL : WARM, { mull: 1 }); R_(x + wx, y + 58, 74, 8, { c: 'rgba(0,0,0,.45)', h: 40 }); } });
    // 27 olive: green panels, small square windows, a vertical garden strip
    cell(27, (x, y) => { R_(x, y, S, S, { c: '#7d8a52', h: 128, r: 0.85 }); for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) pane(x + 24 + i * 72, y + 30 + j * 112, 48, 64, ['#2e3d3f', '#10181a'], (i + j) % 2 ? WARM : null); R_(x + 6, y, 10, S, { c: '#3d6a2c', h: 150, r: 0.95 }); band(x, y + 100, S, 6, '#5d6a3c', 166); band(x, y, S, 6, '#5d6a3c', 168); grain(x, y, 0.07, 60); });
    // 28 ochre: sandy panels, windows with a deep sill band and slender balconies
    cell(28, (x, y) => { R_(x, y, S, S, { c: '#c79a58', h: 128, r: 0.88 }); grain(x, y, 0.08, 70); for (const wx of [30, 150]) { pane(x + wx, y + 50, 76, 110, ['#2d3a45', '#11181e'], wx < 100 ? WARM2 : WARM, { mull: 1 }); R_(x + wx - 10, y + 164, 96, 8, { c: '#a97a3e', h: 205 }); R_(x + wx - 10, y + 190, 96, 5, { c: '#3a3028', h: 195, r: 0.5, mt: 0.3 }); } band(x, y, S, 6, '#a97a3e', 168); });
    // 29 plate: steel plate wall with a big sliding door and a gantry light
    cell(29, (x, y) => { R_(x, y, S, S, { c: '#6f757a', h: 128, r: 0.5, mt: 0.65 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) R_(x + i * 64 + 2, y + j * 64 + 2, 60, 60, { c: (i + j) % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)', h: 138, r: 0.5, mt: 0.65 });
      R_(x + 30, y + 74, 130, 182, { c: '#43494d', h: 112, r: 0.45, mt: 0.7 }); for (let i = 0; i < 9; i++) R_(x + 30, y + 74 + i * 20, 130, 3, { c: '#2c3033', h: 170 }); band(x + 30, y + 66, 130, 8, '#b9912c', 190, 0.6); R_(x + 190, y + 40, 30, 14, { c: '#ffe8b0', e: '#ffcf80', h: 180, r: 0.3 }); grain(x, y, 0.12, 100); });
    // 30 green glass: a greenhouse bay with rows of crops seen through the glass, lit by a pink-amber grow lamp
    cell(30, (x, y) => { R_(x, y, S, S, { c: '#cfd8d2', h: 150, r: 0.5, mt: 0.4 }); pane(x + 8, y + 10, 240, 226, ['#58a066', '#173824'], '#8a5a3a', { frame: '#c8d0cc', r: 0.07 }); for (let i = 1; i < 4; i++) R_(x + 8 + i * 60 - 2, y + 10, 4, 226, { c: '#c8d0cc', h: 190, e: null, r: 0.5, mt: 0.4 }); for (let r = 0; r < 4; r++) { R_(x + 12, y + 150 + r * 18, 232, 8, { c: 'rgba(100,190,90,.8)', h: 80, r: 0.8, e: '#4a2e22' }); } });
    // 31 rose: dusty-rose plaster, dark shutters, a pale ground band
    cell(31, (x, y) => { R_(x, y, S, S, { c: '#c58a80', h: 128, r: 0.9 }); grain(x, y, 0.07, 60); for (const wx of [40, 150]) { R_(x + wx - 14, y + 60, 14, 110, { c: '#4a3a3c', h: 150 }); R_(x + wx + 64, y + 60, 14, 110, { c: '#4a3a3c', h: 150 }); pane(x + wx, y + 64, 64, 102, ['#2d3846', '#11171d'], WARM, { mull: 1 }); } band(x, y + 200, S, 12, '#e6d6c8', 172); band(x, y, S, 6, '#a6685f', 168); });

    // the height sheet becomes the normal map (OpenGL, +y up the wall): central differences, wrapped inside the sheet
    const wpx = CW | 0, hpx = CH | 0, src = h.getImageData(0, 0, wpx, hpx).data, [N_, n] = mk(wpx, hpx), out = n.createImageData(wpx, hpx), od = out.data, STR = 2.4 / 255 * 6;
    const hv = (x, y) => src[(Math.min(hpx - 1, Math.max(0, y)) * wpx + Math.min(wpx - 1, Math.max(0, x))) * 4];
    for (let y = 0; y < hpx; y++) for (let x = 0; x < wpx; x++) {
      const dx = (hv(x + 1, y) - hv(x - 1, y)) * STR, dy = (hv(x, y - 1) - hv(x, y + 1)) * STR, il = 1 / Math.hypot(dx, dy, 1), o = (y * wpx + x) * 4;
      od[o] = (-dx * il * 0.5 + 0.5) * 255; od[o + 1] = (-dy * il * 0.5 + 0.5) * 255; od[o + 2] = (il * 0.5 + 0.5) * 255; od[o + 3] = 255;
    }
    n.putImageData(out, 0, 0);
    return { albedo: A, glow: E, normal: N_, rm: M, cell: 4, rows: ROWS };
  }

  /* ---- road atlas: 4 x 4 tiles of 128 px indexed by the 4 neighbours (N=1, E=2, S=4, W=8) ---- */
  function roadAtlas() {
    const S = 128, [C, g] = mk(S * 4, S * 4), R = rnd(9);
    for (let m = 0; m < 16; m++) {
      const x0 = (m % 4) * S, y0 = ((m / 4) | 0) * S;
      g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip();
      g.fillStyle = '#9a9c96'; g.fillRect(x0, y0, S, S);                                // pavement (sidewalk) all over
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.07})`; g.fillRect(x0 + R() * S, y0 + R() * S, 2 + R() * 10, 1 + R() * 3); }
      const c = S / 2, hw = 38;                                                           // carriageway half width
      const arm = (dx, dy) => { g.fillStyle = '#3c4044'; if (dx) g.fillRect(dx > 0 ? x0 + c - hw : x0, y0 + c - hw, dx > 0 ? S / 2 + hw : S / 2 + hw, hw * 2); else g.fillRect(x0 + c - hw, dy > 0 ? y0 + c - hw : y0, hw * 2, S / 2 + hw); };
      g.fillStyle = '#3c4044'; g.fillRect(x0 + c - hw, y0 + c - hw, hw * 2, hw * 2);
      if (m & 1) arm(0, -1); if (m & 4) arm(0, 1); if (m & 2) arm(1, 0); if (m & 8) arm(-1, 0);
      if (!(m & 15)) { g.fillStyle = '#3c4044'; g.beginPath(); g.arc(x0 + c, y0 + c, hw, 0, 7); g.fill(); }
      // kerb lines and a dashed centre line
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.setLineDash([]);
      const edge = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x0 + x1, y0 + y1); g.lineTo(x0 + x2, y0 + y2); g.stroke(); };
      const open = [m & 1, m & 2, m & 4, m & 8];
      if (open[0]) { edge(c - hw, 0, c - hw, c - hw * (open[1] ? 1 : -0)); } if (open[2]) edge(c + hw, S, c + hw, c);
      g.strokeStyle = 'rgba(240,200,80,.8)'; g.lineWidth = 3; g.setLineDash([10, 10]);
      if (open[0] || open[2]) { g.beginPath(); g.moveTo(x0 + c, y0 + (open[0] ? 0 : c)); g.lineTo(x0 + c, y0 + (open[2] ? S : c)); g.stroke(); }
      if (open[1] || open[3]) { g.beginPath(); g.moveTo(x0 + (open[3] ? 0 : c), y0 + c); g.lineTo(x0 + (open[1] ? S : c), y0 + c); g.stroke(); }
      g.setLineDash([]);
      const count = open.filter(Boolean).length;
      if (count >= 3) { g.fillStyle = 'rgba(240,240,230,.55)'; for (let k = 0; k < 6; k++) { if (open[0]) g.fillRect(x0 + c - hw + 6 + k * 11, y0 + c - hw - 12, 6, 10); if (open[2]) g.fillRect(x0 + c - hw + 6 + k * 11, y0 + c + hw + 2, 6, 10); } }
      g.restore();
    }
    return C;
  }
  function noiseTex(n, seed, sm) {
    const [c, g] = mk(n, n), d = g.createImageData(n, n), R = rnd(seed);
    for (let i = 0; i < n * n; i++) { const v = 128 + (R() - 0.5) * 255 * sm; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
    g.putImageData(d, 0, 0); return c;
  }
  function iconCanvas(size, draw) { const [c, g] = mk(size, size); draw(g, size); return c; }

  window.LTex = { STYLE, facadeAtlas, roadAtlas, noiseTex, iconCanvas, mk, rnd };
})();
