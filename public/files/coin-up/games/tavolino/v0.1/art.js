/* Tavolino's pixels: the 5x7 font, the four decks, the regulars' faces. Everything is drawn here, no picture files. */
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
  const COURT = {
    fante: ['....cccc......', '...cccccc.....', '....ssss......', '....ksks......', '....ssss......', '.....ss.......', '...ttttttt....', '..ttttttttss..', '..ttbbbbtt.s..', '..st.tttt.....', '..s..tttt.....', '.....bbbb.....', '.....tttt.....', '.....p..p.....', '.....p..p.....', '.....p..p.....', '....kk..kk....'],
    cavallo: ['......cc......', '.....ssss.....', '.....ksks.....', '.....ssss.....', '....tttt......', '...ttttts.hh..', '...tbbtt.hhhh.', '....ttt.mhhkh.', '.hhhtthhmhhhhh', 'hhhhhhhhhhh.hh', 'hhhhhhhhhh....', '.hhhhhhhhh....', '.hh.h..h.hh...', '.h..h..h..h...', '.h..h..h..h...', '.k..k..k..k...'],
    re: ['...y.y.y......', '...yyyyy......', '...ssssss.....', '...skssks.....', '...ssssss.....', '...wwwwww.....', '..ttwwwwtt....', '.ttttwwtttt...', '.tttttttttts..', '.ttbbbbbbttss.', '.sttttttttt...', '..tttttttt....', '..tttttttt....', '.tttttttttt...', '.tttttttttt...', 'wwwwwwwwwwww..', '...kk..kk.....'],
    donna: ['...y.y.y......', '...yyyyy......', '..hhsssshh....', '..hskssksh....', '..hssssssh....', '..hhsrrshh....', '..hhttttth....', '..ttttttttt...', '.sttbbbbtts...', '.s.tttttt.s...', '...tttttt.....', '..tttttttt....', '..tttttttt....', '.tttttttttt...', 'tttttttttttt..', 'wwwwwwwwwwww..'],
  };
  const isCourt = (c) => !c.joker && (c.deckKind === 'italian' ? c.rank >= 8 : c.rank >= 11);
  const courtOf = (c) => c.deckKind === 'italian' ? ['fante', 'cavallo', 're'][c.rank - 8] : ['fante', 'donna', 're'][c.rank - 11];

  const cache = new Map();
  function make(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'));
    return c;
  }
  const frame = (x, w, h, edge, face) => {
    x.fillStyle = '#05030d'; x.fillRect(1, 0, w - 2, h); x.fillRect(0, 1, w, h - 2);
    x.fillStyle = edge; x.fillRect(1, 1, w - 2, h - 2);
    x.fillStyle = face; x.fillRect(2, 2, w - 4, h - 4);
  };
  /* the napoletane suits have their french cousins in the francesi deck */
  const FRENCH = { denari: 'diamonds', coppe: 'hearts', spade: 'spades', bastoni: 'clubs' };

  function back(w, h) {
    const key = 'back' + w;
    if (!cache.has(key)) cache.set(key, make(w, h, (x) => {
      frame(x, w, h, '#ffd34d', '#8a1f3d');
      x.fillStyle = '#b8324f';
      for (let y = 3; y < h - 3; y++) for (let i = 3; i < w - 3; i++) if ((i + y) % 6 === 0 || (i - y + 600) % 6 === 0) x.fillRect(i, y, 1, 1);
      x.fillStyle = '#ffd34d';
      const cx = w >> 1, cy = h >> 1, r = w > 24 ? 6 : 3;
      for (let i = -r; i <= r; i++) x.fillRect(cx - (r - Math.abs(i)), cy + i, (r - Math.abs(i)) * 2 || 1, 1);
    }));
    return cache.get(key);
  }

  function face(card, deck, lang, glyph, w, h) {
    const key = [deck, lang, card.suit, card.rank, card.joker ? 'j' : '', w].join('.');
    if (cache.has(key)) return cache.get(key);
    const d = DECKS[deck] || DECKS.napoletane;
    const suit = deck === 'francesi' ? FRENCH[card.suit] || card.suit : card.suit;
    const red = suit === 'hearts' || suit === 'diamonds' || suit === 'coppe' || suit === 'denari';
    const c = make(w, h, (x) => {
      frame(x, w, h, d.edge, d.face);
      if (card.joker) {
        sprite(x, ['r.....b', 'rr.y.bb', '.ryyyb.', '..sss..', '..ksk..', '..sss..', '.rbrbr.'], (w >> 1) - 7, (h >> 1) - 7, { r: d.r, b: d.b, y: d.y, s: '#f0b888', k: '#222' }, w > 24 ? 2 : 1);
        text(x, 'J', 3, 3, d.r); text(x, 'J', w - 3, h - 10, d.r, 1, 2);
        return;
      }
      const ink = red ? d.r : d.ink;
      if (w < 24 && glyph === '10') { x.fillStyle = ink; x.fillRect(2, 3, 1, 7); text(x, '0', 4, 3, ink); } else text(x, glyph, 3, 3, ink);
      if (w < 24) { sprite(x, SMALL[suit], (w >> 1) - 2, h - 9, d); return; }
      sprite(x, SMALL[suit], 3, 12, d);
      text(x, glyph, w - 3, h - 10, ink, 1, 2);
      sprite(x, SMALL[suit], w - 8, h - 18, d);
      if (isCourt(card)) {
        const tunic = red ? d.r : d.b;
        sprite(x, COURT[courtOf(card)], 10, 17, { c: tunic, s: '#f0b888', k: '#241812', t: tunic, b: d.y, p: d.ink, h: courtOf(card) === 'donna' ? '#6a3212' : '#a8682a', m: '#4a2a10', y: d.y, w: '#e8e4f0', r: '#c0303a' });
        sprite(x, BIG[suit], w - 11, 4, d);
      } else if (card.rank === 1) {
        sprite(x, BIG[suit], (w >> 1) - 7, (h >> 1) - 7, d, 2);
      } else {
        const small = card.rank > 7, art = small ? SMALL[suit] : BIG[suit], s = small ? 5 : 7;
        for (const [px, py] of LAYOUT[card.rank]) sprite(x, art, Math.round(9 + (w - 18) * px / 100 - s / 2), Math.round(3 + (h - 6) * py / 100 - s / 2), d);
      }
      if (card.suit === 'denari' && card.rank === 7 && card.deckKind === 'italian') { x.fillStyle = d.y; x.fillRect(2, h - 4, w - 4, 2); x.fillRect(2, 2, w - 4, 1); }
    });
    cache.set(key, c);
    return c;
  }

  /* the regulars, shoulders up, 12x12 */
  const BUST = ['...hhhhhh...', '..hhhhhhhh..', '.hhsssssshh.', '.hssssssssh.', '.hsksssskhs.', '..ssssssss..', '..sssmmsss..', '...ssssss...', '....ssss....', '.tttttttttt.', 'tttttttttttt', 'tttttttttttt'];
  const LOOKS = {
    Lucia: { h: '#1c0e0a', t: '#e8423f', s: '#e8a97a' }, Marco: { h: '#6a3a14', t: '#2e74de', s: '#dc9a68', stache: 1 },
    Giulia: { h: '#c0521c', t: '#27a060', s: '#f0c098' }, Enzo: { h: '#9a9aa4', t: '#8e54ad', s: '#c68642', cap: 1 },
    Tore: { h: '#eee', t: '#c9a227', s: '#e0a878', stache: 1 }, P1: { h: '#23140c', t: '#ffb31a', s: '#e8a97a' }, P2: { h: '#141018', t: '#19d3c5', s: '#c68642' },
  };
  function bust(x, name, a, b, k = 2) {
    const l = LOOKS[name] || LOOKS.P1;
    sprite(x, BUST, a, b, { h: l.h, s: l.s, k: '#1a1018', m: '#a04040', t: l.t }, k);
    if (l.stache) { x.fillStyle = l.h; x.fillRect(a + 3 * k, b + 6 * k, 6 * k, k); }
    if (l.cap) { x.fillStyle = '#3a4a2a'; x.fillRect(a + 2 * k, b, 8 * k, 2 * k); x.fillRect(a + k, b + 2 * k, 10 * k, k); }
  }

  return { text, wrap, clean, sprite, face, back, bust, BIG, SMALL, DECKS };
})();
