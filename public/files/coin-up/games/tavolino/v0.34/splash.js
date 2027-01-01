/* Ace of Coins: the splash picture. A trattoria at night, Nonno Tore behind the table and the ace itself. */
(() => {
  let n = 31; const r = () => (n = n * 16807 % 2147483647) / 2147483647, q = (c) => document.querySelector('#splash svg.' + c);
  const P = (d, f, o = '') => `<path d="${d}" fill="${f}" ${o}/>`, C = (x, y, a, f, o = '') => `<circle cx="${x}" cy="${y}" r="${a}" fill="${f}" ${o}/>`,
    E = (x, y, a, b, f, o = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${o}/>`, B = (x, y, w, h, f, rx = 0, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${o}/>`;

  /* the room */
  let s = '<defs><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0e2e"/><stop offset=".55" stop-color="#6a2433"/><stop offset="1" stop-color="#2a0c1c"/></linearGradient><radialGradient id="lamp"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140c48"/><stop offset="1" stop-color="#7a3a8a"/></linearGradient></defs>' + B(0, 0, 1200, 1200, 'url(#wall)');
  for (let y = 0, row = 0; y < 900; y += 34, row++) for (let x = -(row % 2) * 40; x < 1200; x += 80) if (r() < 0.2) s += B(x + 3, y + 3, 74, 28, r() < 0.5 ? '#c4603a' : '#000', 4, 'opacity=".16"');
  /* an arched window on the old town */
  const window_ = (cx) => {
    let w = P(`M${cx - 120} 640V390a120 120 0 0 1 240 0v250z`, 'url(#night)', 'stroke="#c98a4c" stroke-width="16"');
    for (let i = 0; i < 22; i++) w += C(cx - 100 + r() * 200, 300 + r() * 180, r() * 2 + .6, '#fff', 'opacity=".8"');
    w += C(cx + 46, 350, 30, '#fff0c4') + C(cx + 34, 342, 26, '#2a1a66', 'opacity=".55"');
    for (let x = cx - 112; x < cx + 100; x += 46) { const h = 60 + r() * 110; w += B(x, 632 - h, 44, h, '#22103a') + P(`M${x - 4} ${632 - h}l26 -26 26 26z`, '#3a1430'); for (let y = 646 - h; y < 615; y += 28) if (r() < 0.6) w += B(x + 12, y, 10, 14, '#ffd23f'); }
    return w + P(`M${cx} 270V640M${cx - 120} 470h240`, 'none', 'stroke="#c98a4c" stroke-width="10"') + B(cx - 140, 636, 280, 20, '#8a5a2a', 6);
  };
  s += window_(170) + window_(1030);
  /* strings of garlic and chillies, shelves of bottles */
  for (const x of [360, 840]) for (let i = 0; i < 8; i++) { s += B(x - 2, 0, 4, 300, '#8a6a3a'); s += i % 2 ? E(x + 12, 90 + i * 30, 15, 17, '#f0e4cc') : E(x - 12, 90 + i * 30, 8, 20, '#d0342c', `transform="rotate(24 ${x - 12} ${90 + i * 30})"`); }
  for (const [a, y] of [[60, 800], [860, 800]]) { for (let x = a; x < a + 270; x += 40) { const c = ['#2f6b3a', '#6a1c30', '#8a5a1a', '#2a4a6a'][r() * 4 | 0], h = 60 + r() * 40; s += B(x, y - h, 26, h, c, 6) + B(x + 8, y - h - 22, 10, 26, c) + B(x + 7, y - h - 28, 12, 8, '#c9a35a') + B(x, y - h * .6, 26, 24, '#f0e4cc') + B(x + 4, y - h + 6, 4, h - 14, '#fff', 0, 'opacity=".25"'); } s += B(a - 14, y, 300, 14, '#8a5a2a', 3); }
  /* bunting and the lamp */
  for (let i = 0; i < 30; i++) { const x = i * 40 + 20, y = 26 + Math.sin(i / 29 * Math.PI) * 50; s += P(`M${x - 18} ${y}h36l-18 40z`, ['#2f9e44', '#f4f4f4', '#d0342c'][i % 3]); }
  s += E(600, 430, 520, 470, 'url(#lamp)');
  /* checkered cloth at the front */
  s += B(0, 900, 1200, 300, '#f4ecd8');
  for (let y = 900, row = 0; y < 1200; y += 50, row++) for (let x = 0, col = 0; x < 1200; x += 60, col++) if ((row + col) % 2 === 0) s += B(x, y, 60, 50, '#c4283a');
  s += B(0, 900, 1200, 18, '#000', 0, 'opacity=".25"');
  q('bg').innerHTML = s;

  /* the hero: Nonno Tore holding up the ace of coins */
  const coin = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">` + C(0, 0, 50, '#8a5a12') + C(0, 0, 45, '#ffc62e') + C(0, 0, 33, '#8a5a12') + C(0, 0, 29, '#d0342c') + C(0, 0, 17, '#ffc62e') + C(0, 0, 8, '#2a6fd6')
    + Array.from({ length: 12 }, (_, i) => C(Math.cos(i * .524) * 39, Math.sin(i * .524) * 39, 3.6, '#8a5a12')).join('') + P('M-30 -26q22 -20 48 -12', 'none', 'stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6"') + '</g>';
  const card = (x, y, a, body) => `<g transform="translate(${x} ${y}) rotate(${a})">` + B(-52, -80, 104, 160, '#fdf2d0', 10, 'stroke="#c9973a" stroke-width="7"') + body + '</g>';
  const corner = (t, c) => `<text x="-38" y="-48" font-size="24" font-family="Press Start 2P,monospace" fill="${c}">${t}</text><text x="38" y="66" font-size="24" text-anchor="end" font-family="Press Start 2P,monospace" fill="${c}">${t}</text>`;
  let h = E(300, 470, 260, 22, '#000', 'opacity=".35"');
  /* Tore: waistcoat, rolled sleeves, moustache */
  h += P('M150 470q-4 -190 90 -214h120q94 24 90 214z', '#f4f0ea') + P('M196 470q-10 -150 50 -208l54 70 54 -70q60 58 50 208z', '#c9a227') + C(300, 372, 6, '#6a4a08') + C(300, 402, 6, '#6a4a08') + C(300, 432, 6, '#6a4a08');
  h += P('M252 258l48 66 48 -66z', '#f4f0ea') + P('M272 268l28 14 28 -14v26l-28 -12 -28 12z', '#c4283a');
  h += B(270, 210, 60, 58, '#dc9c6c') + E(300, 160, 78, 88, '#eab084') + E(218, 172, 14, 22, '#eab084') + E(382, 172, 14, 22, '#eab084');
  h += P('M222 160q-22 -10 -10 -52q16 4 20 26zM378 160q22 -10 10 -52q-16 4 -20 26z', '#f4f2ee') + E(276, 98, 26, 9, '#fff', 'opacity=".35" transform="rotate(-18 276 98)"');
  h += P('M244 136q22 -18 42 -4M356 136q-22 -18 -42 -4', 'none', 'stroke="#f4f2ee" stroke-width="12" stroke-linecap="round"') + C(268, 160, 8, '#2a1c14') + C(332, 160, 8, '#2a1c14') + C(271, 157, 2.6, '#fff') + C(335, 157, 2.6, '#fff');
  h += E(300, 188, 20, 17, '#dc9268') + P('M300 200q-26 -12 -46 10q-12 12 -30 -4q4 40 42 38q22 -2 34 -18q12 16 34 18q38 2 42 -38q-18 16 -30 4q-20 -22 -46 -10z', '#f4f2ee') + P('M280 236q20 18 40 0z', '#8a2a30');
  /* a fan of cards in one hand, a glass at the side */
  h += card(108, 366, -26, corner('K', '#d0342c') + P('M-22 -4l-4 -26 14 12 12 -20 12 20 14 -12 -4 26z', '#ffc62e') + P('M-20 2h40l10 46h-60z', '#d0342c') + C(0, -2, 12, '#f2bd90'));
  h += card(160, 340, -6, corner('7', '#d0342c') + coin(-15, -20, .3) + coin(15, -20, .3) + coin(0, 2, .3) + coin(-15, 24, .3) + coin(15, 24, .3));
  h += E(152, 418, 34, 26, '#eab084', 'transform="rotate(-20 152 418)"') + P('M190 330q-60 40 -52 88', 'none', 'stroke="#f4f0ea" stroke-width="34" stroke-linecap="round" opacity="0"');
  /* the ace, held high */
  h += P('M384 300q70 -6 62 -96', 'none', 'stroke="#f4f0ea" stroke-width="40" stroke-linecap="round"');
  h += `<g class="ride">` + card(452, 150, 12, corner('A', '#d0342c') + coin(0, 4, .86)) + '</g>' + E(442, 232, 28, 24, '#eab084');
  h += B(500, 390, 44, 62, '#fff', 8, 'opacity=".3"') + B(503, 412, 38, 37, '#8a1430', 6) + E(522, 456, 30, 8, '#fff', 'opacity=".5"');
  for (const [x, y, k] of [[70, 130, .7], [540, 300, .55], [96, 250, .45], [520, 60, .5]]) h += `<g class="ride">${coin(x, y, k)}</g>`;
  for (const [x, y] of [[190, 70], [560, 180], [40, 320], [380, 40]]) h += P(`M${x} ${y - 16}l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4z`, '#fff6c8');
  q('hero').innerHTML = h;
})();
