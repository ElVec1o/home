/* Ace of Coins' pixels: the 5x7 font, the four decks, the regulars' faces. Everything is drawn here, no picture files. */
window.TavArt = (() => {
  const F = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv', 0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '.': '00000cc', ',': '0000c48', '!': '4444404', '?': 'eh12404', ':': '0cc0cc0', '-': '000v000', '+': '044v440', '$': '4fke5u4', '/': '0122480', "'": '4480000', '(': '2488842', ')': '8422248', '%': 'op248j3', '*': '04lela0', '<': '248g842', '>': '8421248', '=': '00v0v00' };
  const clean = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[·—–]/g, '-').replace(/’/g, "'").replace(/…/g, '...').toUpperCase();

  function text(x, s, a, b, c = '#fff', k = 1, al = 0) {
    s = clean(s);
    const w = s.length * 6 * k - k;
    if (al === 1) a -= w / 2; if (al === 2) a -= w;
    a |= 0; b |= 0;
    x.fillStyle = c;
    for (const ch of s) {
      const g = F[ch];
      if (g) for (let r = 0; r < 7; r++) { const v = parseInt(g[r], 32); for (let i = 0; i < 5; i++) if (v >> (4 - i) & 1) x.fillRect(a + i * k, b + r * k, k, k); }
      a += 6 * k;
    }
  }
  function wrap(s, n) {
    const o = []; let l = '';
    for (const w of clean(s).split(' ')) { if (l && (l + ' ' + w).length > n) { o.push(l); l = w; } else l = l ? l + ' ' + w : w; }
    if (l) o.push(l);
    return o;
  }
  const sprite = (x, rows, a, b, pal, k = 1) => rows.forEach((row, r) => {
    for (let i = 0; i < row.length; i++) { const c = pal[row[i]]; if (c) { x.fillStyle = c; x.fillRect(a + i * k, b + r * k, k, k); } }
  });

  /* suits, 7x7 and 5x5 */
  const BIG = {
    denari: ['..ooo..', '.oyyyo.', 'oyrrryo', 'oyryryo', 'oyrrryo', '.oyyyo.', '..ooo..'],
    coppe: ['ooooooo', 'oyrrryo', '.oyyyo.', '..oyo..', '...o...', '..oyo..', '.ooooo.'],
    spade: ['...o...', '..obo..', '..obo..', '..obo..', 'ooooooo', '..oro..', '...o...'],
    bastoni: ['....oo.', '...oggo', '..ogbgo', '..obbo.', '.obbo..', 'obbo...', 'oo.....'],
    hearts: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
    diamonds: ['...r...', '..rrr..', '.rrrrr.', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
    clubs: ['..kkk..', '..kkk..', '.k.k.k.', 'kkkkkkk', 'kk.k.kk', '...k...', '..kkk..'],
    spades: ['...k...', '..kkk..', '.kkkkk.', 'kkkkkkk', 'kkkkkkk', '...k...', '..kkk..'],
  };
  const SMALL = {
    denari: ['.ooo.', 'oyryo', 'orrro', 'oyryo', '.ooo.'], coppe: ['ooooo', 'oyyyo', '.oyo.', '..o..', '.ooo.'],
    spade: ['..o..', '..b..', '..b..', 'ooooo', '..r..'], bastoni: ['...gg', '..ggg', '.bbg.', 'bbb..', 'bb...'],
    hearts: ['rr.rr', 'rrrrr', 'rrrrr', '.rrr.', '..r..'], diamonds: ['..r..', '.rrr.', 'rrrrr', '.rrr.', '..r..'],
    clubs: ['.kkk.', '..k..', 'kkkkk', 'k.k.k', '..k..'], spades: ['..k..', '.kkk.', 'kkkkk', 'kkkkk', '..k..'],
  };
  const DECKS = {
    napoletane: { face: '#fdf2d0', edge: '#c9973a', ink: '#3a1c10', o: '#8a5a12', y: '#ffc62e', r: '#d0342c', b: '#2a6fd6', g: '#2f9e44', k: '#1c1c28' },
    piacentine: { face: '#f7f7ff', edge: '#2a4fa8', ink: '#16255a', o: '#23357a', y: '#f2b81c', r: '#c4203a', b: '#38a0e8', g: '#1f8a5a', k: '#1c1c28' },
    siciliane: { face: '#ffe08a', edge: '#b0301c', ink: '#4a1206', o: '#6a2a08', y: '#ff9d1f', r: '#b81c10', b: '#1f5fbf', g: '#4a7a1a', k: '#1c1c28' },
    francesi: { face: '#ffffff', edge: '#9aa0b4', ink: '#14141c', o: '#14141c', y: '#d8a92a', r: '#d0202c', b: '#2a5ad0', g: '#14141c', k: '#14141c' },
  };
  const LAYOUT = {
    1: [[50, 50]], 2: [[50, 25], [50, 75]], 3: [[50, 20], [50, 50], [50, 80]], 4: [[25, 25], [75, 25], [25, 75], [75, 75]],
    5: [[25, 22], [75, 22], [50, 50], [25, 78], [75, 78]], 6: [[25, 20], [75, 20], [25, 50], [75, 50], [25, 80], [75, 80]],
    7: [[25, 18], [75, 18], [50, 34], [25, 50], [75, 50], [25, 82], [75, 82]],
    8: [[25, 14], [75, 14], [25, 38], [75, 38], [25, 62], [75, 62], [25, 86], [75, 86]],
    9: [[25, 14], [75, 14], [25, 38], [75, 38], [50, 50], [25, 62], [75, 62], [25, 86], [75, 86]],
    10: [[25, 14], [75, 14], [50, 26], [25, 38], [75, 38], [25, 62], [75, 62], [50, 74], [25, 86], [75, 86]],
  };
  const isCourt = (c) => !c.joker && (c.deckKind === 'italian' ? c.rank >= 8 : c.rank >= 11);
  const courtOf = (c) => c.deckKind === 'italian' ? ['fante', 'cavallo', 're'][c.rank - 8] : ['fante', 'donna', 're'][c.rank - 11];

  const cache = new Map();
  function make(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'));
    return c;
  }
  /* the napoletane suits have their french cousins in the francesi deck */
  const FRENCH = { denari: 'diamonds', coppe: 'hearts', spade: 'spades', bastoni: 'clubs' };

  /* ---------- painting at twice the screen's grain ---------- */
  const rect = (x, a, b, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
  function disc(x, cx, cy, rx, ry, c) {
    x.fillStyle = c;
    for (let j = -ry; j < ry; j++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((j + .5) / ry) ** 2))); if (w) x.fillRect(Math.round(cx) - w, Math.round(cy) + j, w * 2, 1); }
  }
  function poly(x, pts, c) {
    x.fillStyle = c;
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) {
      const cut = [];
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= y + .5) !== (by <= y + .5)) cut.push(ax + (y + .5 - ay) / (by - ay) * (bx - ax)); }
      cut.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cut.length; i += 2) { const a = Math.round(cut[i]); x.fillRect(a, y, Math.round(cut[i + 1]) - a, 1); }
    }
  }
  /* one suit sign, centred on cx,cy, s pixels tall (of the 68x104 card) */
  function pip(x, suit, cx, cy, s, d) {
    const u = s / 20, P = (pts, c) => poly(x, pts.map(([a, b]) => [cx + a * u, cy + b * u]), c), D = (a, b, rx, ry, c) => disc(x, cx + a * u, cy + b * u, Math.max(1, Math.round(rx * u)), Math.max(1, Math.round(ry * u)), c);
    if (suit === 'denari') {
      D(0, 0, 10, 10, d.o); D(0, 0, 9, 9, d.y); D(0, 0, 6.5, 6.5, d.o); D(0, 0, 5.5, 5.5, d.r); D(0, 0, 3, 3, d.y); D(0, 0, 1.4, 1.4, d.b);
      for (let k = 0; k < 8; k++) D(Math.cos(k * Math.PI / 4) * 7.8, Math.sin(k * Math.PI / 4) * 7.8, .8, .8, d.o);
      D(-4, -5, 1.6, 1.2, '#fff8');
    } else if (suit === 'coppe') {
      P([[-9, -10], [9, -10], [8, -4], [4, 1], [-4, 1], [-8, -4]], d.o); P([[-7.5, -8.5], [7.5, -8.5], [6.5, -4.5], [3, -.5], [-3, -.5], [-6.5, -4.5]], d.y);
      P([[-7.5, -8.5], [7.5, -8.5], [7, -6], [-7, -6]], d.r); P([[-2, 0], [2, 0], [1.2, 5], [-1.2, 5]], d.o); D(0, 3, 2.6, 1.8, d.y);
      P([[-3, 5], [3, 5], [7, 10], [-7, 10]], d.o); P([[-2.4, 6], [2.4, 6], [5, 8.8], [-5, 8.8]], d.y); D(-4, -3, 1, 2.4, '#fff9');
    } else if (suit === 'spade') {
      P([[0, -11], [2.6, -7], [2.6, 3], [-2.6, 3], [-2.6, -7]], d.k); P([[0, -9.6], [1.5, -6.6], [1.5, 3], [0, 3]], d.b); P([[0, -9.6], [-1.5, -6.6], [-1.5, 3], [0, 3]], '#cfe2ff');
      P([[-7, 2], [7, 2], [6, 5], [-6, 5]], d.o); D(-7, 3.5, 2, 2, d.y); D(7, 3.5, 2, 2, d.y); P([[-1.6, 5], [1.6, 5], [1.6, 9], [-1.6, 9]], d.r); D(0, 9.6, 2.4, 2, d.y);
    } else if (suit === 'bastoni') {
      P([[-8, 8], [-5, 11], [8, -5], [8, -10], [4, -10]], d.o); P([[-6.6, 8], [-5, 9.6], [7, -5.4], [6.8, -8.6], [4.6, -8.8]], '#a96a2c'); P([[-6, 8], [5, -7.4], [6.6, -6.6], [-4.8, 8.8]], '#d89a4c');
      D(5.6, -8, 4, 3.4, d.o); D(5.6, -8, 3, 2.4, '#c4843c'); P([[-1, 0], [-7, -3], [-8, -7], [-3, -5]], d.g); P([[2, 4], [8, 3], [10, 7], [5, 7]], d.g);
    } else if (suit === 'hearts') { D(-4.6, -3, 5.4, 5.4, d.r); D(4.6, -3, 5.4, 5.4, d.r); P([[-9.6, -1], [9.6, -1], [0, 10]], d.r); D(-5, -5, 1.4, 1.4, '#fff7');
    } else if (suit === 'diamonds') { P([[0, -11], [8, 0], [0, 11], [-8, 0]], d.r); P([[0, -8], [-5, 0], [0, 0]], '#fff4');
    } else if (suit === 'clubs') { D(0, -5, 4.8, 4.8, d.k); D(-5, 2.4, 4.8, 4.8, d.k); D(5, 2.4, 4.8, 4.8, d.k); P([[-1.6, 0], [1.6, 0], [3.4, 10], [-3.4, 10]], d.k);
    } else { P([[0, -11], [9.6, 2], [-9.6, 2]], d.k); D(-4.6, 2.4, 5.2, 5, d.k); D(4.6, 2.4, 5.2, 5, d.k); P([[-1.6, 2], [1.6, 2], [3.6, 10], [-3.6, 10]], d.k); }
  }
  /* page, knight, queen, king: drawn in a 40x70 window */
  function court(x, kind, suit, a, b, d) {
    const main = suit === 'hearts' || suit === 'diamonds' || suit === 'coppe' || suit === 'denari' ? d.r : d.b, other = main === d.r ? d.b : d.r;
    const R = (i, j, w, h, c) => rect(x, a + i, b + j, w, h, c), D = (i, j, rx, ry, c) => disc(x, a + i, b + j, rx, ry, c), P = (pts, c) => poly(x, pts.map(([i, j]) => [a + i, b + j]), c);
    const skin = '#f2bd90', ink = '#2a1810', gold = d.y;
    const face = (cx, cy, hair, beard) => {
      D(cx, cy + 1, 8, 9, hair); D(cx, cy + 2, 6, 7, skin); R(cx - 4, cy, 2, 2, ink); R(cx + 2, cy, 2, 2, ink); R(cx - 1, cy + 3, 2, 2, '#d8905e'); R(cx - 2, cy + 6, 4, 1, '#a8383c');
      if (beard) { P([[cx - 6, cy + 4], [cx + 6, cy + 4], [cx + 4, cy + 12], [cx, cy + 14], [cx - 4, cy + 12]], beard); R(cx - 2, cy + 6, 4, 1, '#a8383c'); }
    };
    if (kind === 'cavallo') {
      /* the horse first, the rider sits on it */
      const h = '#b4702c', m = '#5a2e10';
      P([[4, 44], [28, 42], [30, 56], [6, 58]], h); D(8, 50, 7, 8, h); P([[24, 46], [32, 26], [38, 30], [34, 50]], h); P([[30, 26], [39, 24], [41, 34], [36, 36]], h);
      P([[31, 26], [33, 20], [36, 25]], h); P([[24, 46], [30, 28], [32, 30], [28, 48]], m); R(36, 28, 2, 2, ink);
      for (const [i, j] of [[5, 54], [11, 55], [23, 54], [29, 52]]) { R(i, j, 4, 14, h); R(i, j + 14, 5, 4, ink); }
      P([[4, 46], [-1, 60], [4, 62], [8, 50]], m); R(12, 41, 14, 7, other); R(12, 47, 14, 2, gold);
      P([[12, 24], [24, 24], [26, 42], [11, 42]], main); R(12, 38, 14, 3, gold); R(20, 40, 6, 12, other); R(20, 52, 8, 4, ink);
      P([[22, 27], [33, 33], [31, 37], [20, 33]], main); D(32, 36, 2, 2, skin);
      face(18, 13, m); P([[10, 9], [26, 9], [23, 3], [13, 3]], other); R(10, 9, 16, 2, gold); P([[23, 4], [32, -1], [26, 8]], main);
      return;
    }
    const robe = kind === 're' || kind === 'donna';
    if (robe) {
      P([[10, 26], [30, 26], [38, 66], [2, 66]], main); P([[17, 28], [23, 28], [26, 66], [14, 66]], other); R(2, 62, 36, 4, '#f4f0ff');
      for (let i = 5; i < 36; i += 6) R(i, 63, 2, 2, ink);
      R(11, 40, 18, 4, gold); D(20, 42, 2, 2, main);
    } else {
      R(12, 46, 7, 18, other); R(21, 46, 7, 18, main); R(10, 62, 9, 5, ink); R(21, 62, 9, 5, ink);
      P([[11, 26], [29, 26], [31, 48], [9, 48]], main); R(19, 28, 2, 20, gold); R(10, 40, 20, 3, gold);
    }
    P([[12, 26], [4, 42], [9, 45], [15, 34]], main); P([[28, 26], [36, 42], [31, 45], [25, 34]], main); D(6, 45, 3, 3, skin); D(34, 45, 3, 3, skin); R(3, 41, 7, 2, gold); R(30, 41, 7, 2, gold);
    P([[14, 24], [26, 24], [20, 33]], '#f4f0ff');
    face(20, 15, kind === 'donna' ? '#7a3a12' : kind === 're' ? '#e8e2d8' : '#a8682a', kind === 're' ? '#f4f0ea' : null);
    if (kind === 'donna') { P([[11, 14], [15, 12], [14, 30], [8, 29]], '#7a3a12'); P([[29, 14], [25, 12], [26, 30], [32, 29]], '#7a3a12'); R(17, 25, 6, 2, gold); }
    if (robe) { P([[11, 8], [11, -1], [15, 4], [20, -3], [25, 4], [29, -1], [29, 8]], gold); R(11, 7, 18, 2, d.o); D(20, 4, 1, 1, main); }
    else { P([[10, 9], [28, 9], [26, 3], [14, 2]], other); R(10, 8, 18, 2, gold); P([[25, 4], [35, -2], [28, 9]], main); }
    if (kind === 're') { R(34, 18, 3, 30, gold); D(35, 17, 3, 3, gold); }
  }

  const PIPS = { 2: 24, 3: 22, 4: 21, 5: 19, 6: 18, 7: 16, 8: 14, 9: 13, 10: 13 };
  function hdFace(x, card, deck, glyph, suit, d) {
    const red = suit === 'hearts' || suit === 'diamonds' || suit === 'coppe' || suit === 'denari';
    const ink = red ? d.r : d.ink;
    /* paper */
    rect(x, 2, 0, 64, 104, '#05030d'); rect(x, 0, 2, 68, 100, '#05030d'); rect(x, 1, 1, 66, 102, '#05030d');
    rect(x, 2, 2, 64, 100, d.edge); rect(x, 4, 4, 60, 96, d.face);
    for (let j = 6; j < 98; j += 3) for (let i = 6 + (j % 2) * 2; i < 62; i += 5) rect(x, i, j, 1, 1, '#00000010');
    rect(x, 4, 4, 60, 1, '#fff9'); rect(x, 4, 4, 1, 96, '#fff6'); rect(x, 4, 99, 60, 1, '#0002'); rect(x, 63, 4, 1, 96, '#0002');
    const corner = (s2, a, b) => text(x, s2, a, b, ink, 2);
    if (card.joker) {
      corner('J', 7, 7); text(x, 'J', 61, 83, ink, 2, 2);
      poly(x, [[20, 46], [12, 24], [28, 36], [34, 18], [40, 36], [56, 24], [48, 46]], d.r); poly(x, [[28, 36], [34, 18], [40, 36], [38, 46], [30, 46]], d.y); poly(x, [[40, 36], [56, 24], [48, 46], [38, 46]], d.b);
      for (const [a, b] of [[12, 24], [34, 18], [56, 24]]) disc(x, a, b, 3, 3, d.y);
      disc(x, 34, 58, 13, 13, '#f2bd90'); rect(x, 28, 53, 4, 4, '#222'); rect(x, 37, 53, 4, 4, '#222'); disc(x, 34, 61, 3, 3, d.r); poly(x, [[26, 65], [42, 65], [34, 71]], '#8a2430');
      for (let i = 0; i < 6; i++) poly(x, [[16 + i * 6, 72], [22 + i * 6, 72], [19 + i * 6, 84]], i % 2 ? d.r : d.b);
      return;
    }
    corner(glyph, 7, 7);
    if (isCourt(card)) {
      pip(x, suit, 13, 30, 12, d);
      rect(x, 20, 20, 40, 1, d.edge); rect(x, 20, 92, 40, 1, d.edge);
      court(x, courtOf(card), suit, 20, 23, d);
      pip(x, suit, 54, 13, 15, d);
    } else if (card.rank === 1) {
      /* the ace gets a medallion */
      disc(x, 34, 56, 27, 32, d.edge); disc(x, 34, 56, 25, 30, d.face); disc(x, 34, 56, 23, 28, '#ffd34d22');
      for (let k = 0; k < 14; k++) disc(x, 34 + Math.cos(k * Math.PI / 7) * 25, 56 + Math.sin(k * Math.PI / 7) * 30, 2, 2, d.y);
      pip(x, suit, 34, 56, 38, d);
      corner2(x, glyph, ink);
    } else {
      if (card.rank < 4) pip(x, suit, 13, 30, 11, d);
      for (const [px, py] of LAYOUT[card.rank]) pip(x, suit, 35 + 44 * (px - 50) / 100, 9 + 86 * py / 100, PIPS[card.rank], d);
      corner2(x, glyph, ink);
    }
    if (card.suit === 'denari' && card.rank === 7 && card.deckKind === 'italian') { for (const [a, b, w, h] of [[2, 2, 64, 3], [2, 99, 64, 3], [2, 2, 3, 100], [63, 2, 3, 100]]) rect(x, a, b, w, h, '#ffb800'); }
  }
  function corner2(x, glyph, ink) { if (String(glyph).length < 2) text(x, glyph, 61, 83, ink, 2, 2); }

  function back(w, h) {
    const key = 'back' + w;
    if (!cache.has(key)) cache.set(key, make(68, 104, (x) => {
      rect(x, 2, 0, 64, 104, '#05030d'); rect(x, 0, 2, 68, 100, '#05030d');
      rect(x, 2, 2, 64, 100, '#f4e3b0'); rect(x, 6, 6, 56, 92, '#7a1836');
      for (let j = 8; j < 96; j++) for (let i = 8; i < 60; i++) if ((i + j) % 10 === 0 || (i - j + 600) % 10 === 0) rect(x, i, j, 1, 1, '#c8486a');
      rect(x, 9, 9, 50, 1, '#ffd34d'); rect(x, 9, 94, 50, 1, '#ffd34d'); rect(x, 9, 9, 1, 86, '#ffd34d'); rect(x, 58, 9, 1, 86, '#ffd34d');
      disc(x, 34, 52, 19, 24, '#ffd34d'); disc(x, 34, 52, 17, 22, '#3a0a20');
      pip(x, 'denari', 34, 52, 27, DECKS.napoletane);
    }));
    return cache.get(key);
  }

  function face(card, deck, lang, glyph, w, h) {
    const key = [deck, lang, card.suit, card.rank, card.joker ? 'j' : '', w].join('.');
    if (cache.has(key)) return cache.get(key);
    const d = DECKS[deck] || DECKS.napoletane;
    const suit = deck === 'francesi' ? FRENCH[card.suit] || card.suit : card.suit;
    const c = w >= 24 ? make(68, 104, (x) => hdFace(x, card, deck, glyph, suit, d)) : make(w * 2, h * 2, (x) => {
      /* cards on the table's melds: index and one sign */
      const red = suit === 'hearts' || suit === 'diamonds' || suit === 'coppe' || suit === 'denari', ink = card.joker ? d.r : red ? d.r : d.ink;
      rect(x, 1, 0, w * 2 - 2, h * 2, '#05030d'); rect(x, 0, 1, w * 2, h * 2 - 2, '#05030d'); rect(x, 2, 2, w * 2 - 4, h * 2 - 4, d.edge); rect(x, 3, 3, w * 2 - 6, h * 2 - 6, d.face);
      if (!card.joker && glyph === '10') { rect(x, 4, 6, 2, 14, ink); text(x, '0', 8, 6, ink, 2); } else text(x, card.joker ? 'J' : glyph, 5, 6, ink, 2);
      if (card.joker) { disc(x, w, h * 2 - 14, 8, 8, d.y); disc(x, w, h * 2 - 14, 3, 3, d.r); } else pip(x, suit, w, h * 2 - 14, 16, d);
    });
    cache.set(key, c);
    return c;
  }

  /* the regulars, shoulders up: 24x24 */
  const LOOKS = {
    Lucia: { h: '#24120c', t: '#e8423f', s: '#f0b48a', hair: 'long', lips: '#c4223c', ear: '#ffd34d' }, Marco: { h: '#6a3a14', t: '#2e74de', s: '#dc9a68', hair: 'short', stache: 1 },
    Giulia: { h: '#d2601c', t: '#27a060', s: '#f8cca4', hair: 'curls', lips: '#c4525c' }, Enzo: { h: '#a8a8b4', t: '#8e54ad', s: '#c68642', hair: 'short', cap: '#3f5030', glasses: 1 },
    Tore: { h: '#f4f2ee', t: '#c9a227', s: '#e6ac7c', hair: 'bald', stache: 1, brows: 1 }, P1: { h: '#23140c', t: '#ffb31a', s: '#f0b48a', hair: 'short' }, P2: { h: '#141018', t: '#19d3c5', s: '#c68642', hair: 'long' },
  };
  function portrait(name) {
    const key = 'bust' + name;
    if (!cache.has(key)) cache.set(key, make(48, 48, (x) => {
      const l = LOOKS[name] || LOOKS.P1, shade = '#00000030';
      if (l.hair === 'long') { disc(x, 24, 20, 16, 17, l.h); rect(x, 8, 20, 32, 17, l.h); }
      if (l.hair === 'curls') for (const [a, b] of [[12, 12], [19, 7], [29, 7], [36, 12], [10, 21], [38, 21], [11, 29], [37, 29]]) disc(x, a, b, 7, 7, l.h);
      /* shoulders, collar, neck */
      disc(x, 24, 52, 23, 18, l.t); rect(x, 19, 30, 10, 8, l.s); rect(x, 19, 30, 10, 3, shade); poly(x, [[14, 36], [19, 35], [24, 42], [19, 45]], '#f4f0ff'); poly(x, [[34, 36], [29, 35], [24, 42], [29, 45]], '#f4f0ff'); rect(x, 8, 44, 32, 4, shade);
      disc(x, 11, 22, 3, 4, l.s); disc(x, 37, 22, 3, 4, l.s);
      disc(x, 24, 21, 13, 14, l.s); rect(x, 34, 17, 3, 12, shade);
      if (l.hair === 'short') { disc(x, 24, 11, 14, 7, l.h); rect(x, 11, 11, 4, 9, l.h); rect(x, 33, 11, 4, 9, l.h); rect(x, 16, 12, 16, 3, l.h); }
      if (l.hair === 'long' || l.hair === 'curls') { poly(x, [[10, 16], [14, 8], [30, 6], [38, 16], [28, 12], [20, 14]], l.h); }
      if (l.hair === 'bald') { disc(x, 11, 17, 4, 6, l.h); disc(x, 37, 17, 4, 6, l.h); rect(x, 20, 9, 8, 2, '#fff6'); }
      /* eyes, brows, nose, mouth */
      for (const a of [17, 27]) { rect(x, a, 20, 5, 3, '#fff'); rect(x, a + 2, 20, 2, 3, '#2a1c14'); rect(x, a, 17, 5, l.brows ? 2 : 1, l.hair === 'bald' ? l.h : '#3a2416'); }
      rect(x, 23, 23, 2, 4, shade); rect(x, 22, 26, 4, 1, shade);
      if (l.stache) { poly(x, [[24, 27], [15, 31], [18, 33], [24, 30], [30, 33], [33, 31]], l.h); rect(x, 21, 32, 6, 1, '#8a3a34'); }
      else { rect(x, 20, 30, 8, 2, l.lips || '#a8443c'); rect(x, 18, 29, 2, 1, l.lips || '#a8443c'); rect(x, 28, 29, 2, 1, l.lips || '#a8443c'); }
      rect(x, 14, 26, 3, 2, '#ff6a6a33'); rect(x, 31, 26, 3, 2, '#ff6a6a33');
      if (l.glasses) for (const a of [15, 25]) { for (const [i, j, w, h] of [[0, 0, 9, 1], [0, 6, 9, 1], [0, 0, 1, 7], [8, 0, 1, 7]]) rect(x, a + i, 18 + j, w, h, '#222'); rect(x, 24, 20, 1, 1, '#222'); }
      if (l.ear) { rect(x, 10, 26, 2, 3, l.ear); rect(x, 36, 26, 2, 3, l.ear); }
      if (l.cap) { disc(x, 24, 9, 15, 7, l.cap); rect(x, 8, 10, 32, 4, l.cap); rect(x, 8, 13, 32, 2, shade); }
    }));
    return cache.get(key);
  }
  /* k as before: the portrait is 12k wide on screen */
  function bust(x, name, a, b, k = 2) { x.drawImage(portrait(name), a | 0, b | 0, 12 * k, 12 * k); }

  return { text, wrap, clean, sprite, face, back, bust, pip, BIG, SMALL, DECKS };
})();
