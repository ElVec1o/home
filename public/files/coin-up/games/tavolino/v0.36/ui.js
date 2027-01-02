/* Tavolino at the coin-op: splash, story, menus, the table, two players on one device or on two. */
(() => {
  const R = window.Salon, A = window.TavArt, C = window.TavCore;
  const { text: T, wrap, face, back: backCard, bust, BIG, DECKS } = A;
  const cv = document.getElementById('g'), x = cv.getContext('2d');
  let W = 240, H = 400, btns = [], focus = 0, kb = false, now = 0;

  const STR = {
    en: {
      one: '1 PLAYER', two: '2 PLAYERS, ONE SCREEN', link: 'TWO DEVICES', rules: 'RULES', story: 'STORY', sound: 'SOUND', on: 'ON', off: 'OFF', press: 'PRESS START',
      back: 'BACK', deal: 'DEAL THE CARDS', opp: 'OPPONENTS', extra: 'EXTRA PLAYERS', level: 'LEVEL', target: 'PLAY TO', deck: 'DECK', friend: 'FRIEND SITS', rival: 'AGAINST YOU', partner: 'WITH YOU',
      you: 'YOU', p1: 'PLAYER 1', p2: 'PLAYER 2', pal: 'FRIEND', pass: 'PASS THE DEVICE TO', ready: 'TAP WHEN ONLY YOU CAN SEE', yourTurn: 'YOUR TURN', wait: 'WAITING', hostDeals: 'THE HOST IS SETTING THE TABLE',
      play: 'PLAY', drop: 'DROP', take: 'TAKE', cancel: 'CANCEL', hint: 'HINT', menu: 'MENU', resume: 'RESUME', quit: 'LEAVE THE TABLE', next: 'NEXT HAND', again: 'NEW MATCH', hostNext: 'THE HOST DEALS THE NEXT HAND',
      win: 'THE TABLE IS YOURS', wins: 'WINS', both: 'YOU BOTH WIN', palWins: 'YOUR FRIEND WINS', them: 'OTHERS', goesOut: 'GOES OUT', lose: 'THE HOUSE WINS', hand: 'HAND OVER', clean: 'TABLE CLEAR', thinking: 'THINKING',
      lay: 'MELD', discard: 'DISCARD', undo: 'UNDO', putback: 'PUT BACK', noOpen: 'NO 40-POINT OPENING YET', layThis: 'LAY THIS, THEN HINT', waiting2: 'A MATCH IS WAITING', cont: 'CONTINUE', kept: 'MATCH KEPT: PAIR AGAIN', stock: 'STOCK', open: 'OPEN', blocked: 'TABLE BLOCKED', pick: 'PICK CARDS', nope: 'NOT ALLOWED',
      callT: 'CALL A CARD', trumpW: 'TRUMP', how: 'HOW TO PLAY', allRules: 'RULES', youCall: 'YOU DEALT: CALL A CARD', step1: '1. SUIT = TRUMP (YOU HOLD)', step2: '2. YOUR PARTNER\'S CARD', yours: 'YOU HOLD THAT ONE', suggest: 'SUGGEST', mine: 'YOUR PILE', sevens: 'SEVENS', coinsW: 'COINS', scopeW: 'SCOPE', fresh: 'NEW', card: 'CARD', call: 'CALL', called: 'CALLED', secret: 'PARTNER?', cards: 'CARDS', coins: 'COINS', prim: 'PRIMIERA', bello: 'SETTEBELLO', scope: 'SCOPE', gained: 'POINTS', total: 'TOTAL', pts: 'POINTS', hands: 'HANDS', pen: 'PENALTY', record: 'WON', skip: 'SKIP', go: 'NEXT >', left: 'THE OTHER PLAYER LEFT',
      scala: 'SCALA 40', scopa: 'SCOPA', briscola: 'BRISCOLA', easy: 'EASY', normal: 'NORMAL', sharp: 'SHARP',
    },
    it: {
      one: '1 GIOCATORE', two: '2 GIOCATORI, UNO SCHERMO', link: 'DUE DISPOSITIVI', rules: 'REGOLE', story: 'STORIA', sound: 'SUONO', on: 'SI', off: 'NO', press: 'PREMI START',
      back: 'INDIETRO', deal: 'DAI LE CARTE', opp: 'AVVERSARI', extra: 'ALTRI GIOCATORI', level: 'LIVELLO', target: 'SI ARRIVA A', deck: 'MAZZO', friend: "L'AMICO GIOCA", rival: 'CONTRO', partner: 'IN COPPIA',
      you: 'TU', p1: 'GIOCATORE 1', p2: 'GIOCATORE 2', pal: 'AMICO', pass: 'PASSA A', ready: 'TOCCA QUANDO VEDI SOLO TU', yourTurn: 'TOCCA A TE', wait: 'ATTESA', hostDeals: "L'OSPITE PREPARA IL TAVOLO",
      play: 'GIOCA', drop: 'LASCIA', take: 'PRENDI', cancel: 'ANNULLA', hint: 'AIUTO', menu: 'MENU', resume: 'RIPRENDI', quit: 'ALZATI DAL TAVOLO', next: 'ALTRA MANO', again: 'ALTRA PARTITA', hostNext: "L'OSPITE DA' LE CARTE",
      win: 'IL TAVOLO E TUO', wins: 'VINCE', both: 'VINCETE IN DUE', palWins: "VINCE L'AMICO", them: 'ALTRI', goesOut: 'CHIUDE', lose: 'VINCE LA CASA', hand: 'MANO CONCLUSA', clean: 'TAVOLO PULITO', thinking: 'PENSA',
      lay: 'CALA', discard: 'SCARTA', undo: 'ANNULLA', putback: 'RENDI', noOpen: 'ANCORA NIENTE APERTURA', layThis: 'CALA QUESTE, POI AIUTO', waiting2: "C'E' UNA PARTITA", cont: 'CONTINUA', kept: 'PARTITA SALVATA: RICOLLEGA', stock: 'MAZZO', open: 'APERTURA', blocked: 'TAVOLO BLOCCATO', pick: 'SCEGLI LE CARTE', nope: 'NON SI PUO',
      callT: 'CHIAMA UNA CARTA', trumpW: 'BRISCOLA', how: 'COME SI GIOCA', allRules: 'REGOLE', youCall: 'CARTE TUE: CHIAMA UNA CARTA', step1: '1. SEME = BRISCOLA (NE HAI)', step2: '2. LA CARTA DEL SOCIO', yours: 'QUELLA LA HAI GIA', suggest: 'CONSIGLIO', mine: 'LE TUE PRESE', sevens: 'SETTE', coinsW: 'DENARI', scopeW: 'SCOPE', fresh: 'NEW', card: 'CARTA', call: 'CHIAMA', called: 'CHIAMATA', secret: 'SOCIO?', cards: 'CARTE', coins: 'DENARI', prim: 'PRIMIERA', bello: 'SETTEBELLO', scope: 'SCOPE', gained: 'PUNTI', total: 'TOTALE', pts: 'PUNTI', hands: 'MANI', pen: 'PENALITA', record: 'VINTE', skip: 'SALTA', go: 'AVANTI >', left: "L'ALTRO SE NE' ANDATO",
      scala: 'SCALA 40', scopa: 'SCOPA', briscola: 'BRISCOLA', easy: 'FACILE', normal: 'NORMALE', sharp: 'ESPERTO',
    },
  };
  const gameKey = { scopa: 'scopa', briscola: 'briscola', scala40: 'scala' };
  const DECK_IDS = ['napoletane', 'piacentine', 'siciliane', 'francesi'];

  /* ---------- saved choices ---------- */
  const prefs = { lang: 'en', deck: 'napoletane', sound: true, game: 'scopa', bots: 1, extra: 0, difficulty: 'normal', target: 11, partner: false, dealt: 0, won: 0, seenStory: false };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem('tavolino-cab') || '{}')); } catch (_) { /* first visit */ }
  const fresh = { lang: 'en', deck: 'napoletane', sound: true, game: 'scopa', bots: 1, extra: 0, difficulty: 'normal', target: 11, partner: false, dealt: 0, won: 0, seenStory: false };
  const count = (v) => Number.isInteger(v) && v >= 0;
  const valid = {
    lang: (v) => v === 'en' || v === 'it', deck: (v) => DECK_IDS.includes(v), game: (v) => ['scopa', 'briscola', 'scala40'].includes(v),
    bots: (v) => [1, 2, 3, 4].includes(v), extra: (v) => [0, 1, 2, 3].includes(v), difficulty: (v) => ['easy', 'normal', 'sharp'].includes(v), target: (v) => v === 11 || v === 21,
    sound: (v) => typeof v === 'boolean', partner: (v) => typeof v === 'boolean', seenStory: (v) => typeof v === 'boolean', dealt: count, won: count,
  };
  for (const key of Object.keys(valid)) if (!valid[key](prefs[key])) prefs[key] = fresh[key];
  const save = () => { try { localStorage.setItem('tavolino-cab', JSON.stringify(prefs)); } catch (_) { /* private window */ } };
  const s = (k) => (STR[prefs.lang] || STR.en)[k];

  /* ---------- sound ---------- */
  let ac = null;
  const wake = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (_) { /* no sound here */ } };
  function tone(f, d, type = 'square', v = 0.04, when = 0) {
    if (!ac || !prefs.sound) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  }
  const tune = (a, step = 0.08) => a.forEach((f, i) => f && tone(f, step * 1.7, 'square', 0.045, i * step));
  const sfx = {
    tick: () => tone(740, 0.05), card: () => { tone(190, 0.06, 'triangle', 0.14); tone(430, 0.03); }, take: () => tune([523, 784], 0.06),
    scopa: () => tune([523, 659, 784, 1047, 0, 784, 1047]), win: () => tune([392, 523, 659, 784, 659, 1047], 0.12), lose: () => tune([392, 330, 262, 196], 0.2),
    no: () => tune([160, 120], 0.1), coin: () => { tone(988, 0.08); tone(1319, 0.3, 'square', 0.045, 0.08); },
  };
  const MEL = [659, 0, 659, 698, 659, 587, 523, 0, 494, 523, 587, 0, 523, 494, 440, 0], BASS = [220, 165, 175, 165];
  let beat = 0;
  setInterval(() => {
    if (!ac || !prefs.sound || document.hidden || window.evRotated || !['splash', 'title', 'story'].includes(screen)) return;
    const n = MEL[beat % 16];
    if (n) { tone(n, 0.1, 'square', 0.014); tone(n, 0.1, 'square', 0.01, 0.09); }
    if (!(beat % 4)) tone(BASS[(beat >> 2) % 4], 0.3, 'triangle', 0.07);
    beat++;
  }, 190);

  /* ---------- state ---------- */
  let screen = 'splash', back = 'title';
  let core = null;               // the table, on a single device or on the host
  let V = null;                  // what the player looking at the screen may see
  let viewer = 0, humans = 1, hot = false;
  let net = null;                // { duo, link, host, guestSeat }
  let sel = [], shown = null, holdUntil = 0, lastSeq = 0, pulse = [], toast = null, quip = null, counted = 0, storyAt = 0, storyStep = 0;
  let call = { suit: 'coppe', rank: 1 };

  const nameOf = (i) => {
    const p = V.players[i];
    if (p.bot) return p.name.toUpperCase();
    if (hot) return p.name === 'P1' ? s('p1') : s('p2');
    return i === V.me ? s('you') : s('pal');
  };
  const faceOf = (i) => (V.players[i].bot ? V.players[i].name : V.players[i].name);
  const people = () => V.players.filter((p) => !p.bot).length;
  /* with two at one screen the viewer is only whoever moved last: any human winner counts */
  const cheer = () => (hot ? V.winners.some((i) => !V.players[i].bot) : V.won);
  function headline() {
    if (people() < 2) return V.won ? s('win') : s('lose');
    const who = V.winners.filter((i) => !V.players[i].bot);
    if (!who.length) return s('lose');
    if (who.length > 1) return s('both');
    if (hot) return `${nameOf(who[0])} ${s('wins')}`;
    return V.won ? s('win') : s('palWins');
  }
  const say = (msg, ms = 1600) => { toast = { msg, until: now + ms }; };

  const QUIPS = {
    en: { scopa: ['SCOPA! SWEEP IT UP!', 'CLEAN AS A PLATE.', 'MAMMA MIA, THE BROOM!'], trick: ['GRAZIE MILLE.', 'THAT ONE IS MINE.', 'YOU LEFT IT FOR ME!'], win: ['ANOTHER ROUND? YOUR BILL.'], lose: ['YOU PLAY LIKE MY NONNA.'] },
    it: { scopa: ['SCOPA! E PULIZIA!', 'PULITO COME UN PIATTO.', 'MAMMA MIA, LA SCOPA!'], trick: ['GRAZIE MILLE.', 'QUESTA E MIA.', "ME L'HAI LASCIATA!"], win: ['UN ALTRO GIRO? PAGHI TU.'], lose: ['GIOCHI COME MIA NONNA.'] },
  };
  const quipFor = (seat, key) => {
    if (!V.players[seat]?.bot) return;
    const list = QUIPS[prefs.lang][key];
    quip = { seat, msg: list[Math.random() * list.length | 0], until: now + 2200 };
  };

  /* what just happened, in words */
  function describe(ev) {
    if (!ev || !V) return '';
    const it = prefs.lang === 'it', n = nameOf(ev.seat), you = !V.players[ev.seat].bot && !hot && ev.seat === V.me;
    const verb = (en, enYou, ita, itaYou) => (it ? (you ? itaYou : ita) : (you ? enYou : en));
    const c = (card) => (card ? R.cardName(card, prefs.lang).toUpperCase() : '');
    if (ev.blocked) return s('blocked');
    if (ev.k === 'deal') return it ? 'CARTE DATE.' : 'CARDS ARE DEALT.';
    if (ev.k === 'call') return `${n} ${verb('CALLS', 'CALL', 'CHIAMA', 'CHIAMI')} ${c({ deckKind: 'italian', suit: ev.suit, rank: ev.rank })}`;
    if (ev.scopa) return `${n}: SCOPA!`;
    if (ev.trick) { const w = ev.trick.winner; return `${nameOf(w)} ${!V.players[w].bot && !hot && w === V.me ? (it ? 'PRENDI' : 'WIN') : (it ? 'PRENDE' : 'WINS')} ${ev.trick.pts} ${s('pts')}`; }
    if (ev.took?.length) return `${n} ${verb('TAKES', 'TAKE', 'PRENDE', 'PRENDI')} ${ev.took.map((k) => R.rankGlyph(k, prefs.lang)).join('+')} (${R.rankGlyph(ev.card, prefs.lang)})`;
    if (ev.k === 'draw') return `${n} ${verb('DRAWS', 'DRAW', 'PESCA', 'PESCHI')}`;
    if (ev.k === 'meld') return `${n} ${verb('LAYS A MELD', 'LAY A MELD', 'CALA', 'CALI')}`;
    if (ev.k === 'layoff' || ev.k === 'swap') return `${n} ${verb('ADDS A CARD', 'ADD A CARD', 'ATTACCA', 'ATTACCHI')}`;
    if (ev.k === 'undo') return s('undo');
    if (ev.k === 'putback') return `${n} ${s('putback')}`;
    if (ev.card) return `${n} ${verb('PLAYS', 'PLAY', 'GIOCA', 'GIOCHI')} ${c(ev.card)}`;
    return '';
  }

  /* ---------- the table's clock ---------- */
  function react(ev) {
    if (!ev || ev.seq === lastSeq) return;
    lastSeq = ev.seq;
    let hold = 650;
    if (ev.k === 'deal') { sfx.card(); hold = 500; }
    else if (ev.scopa) { sfx.scopa(); shown = ev; hold = 1700; quipFor(ev.seat, 'scopa'); }
    else if (ev.trick) { sfx[ev.trick.pts ? 'take' : 'card'](); shown = ev; hold = 1700; if (ev.trick.pts >= 10) quipFor(ev.trick.winner, 'trick'); }
    else if (ev.took?.length) { sfx.take(); shown = ev; hold = 1200; }
    else { sfx.card(); if (ev.k === 'play' || ev.k === 'turn') hold = 800; if (ev.k === 'call') hold = 1500; if (['draw', 'meld', 'layoff', 'swap', 'undo', 'putback'].includes(ev.k)) hold = 250; }
    if (shown && shown !== ev) shown = null;
    holdUntil = now + hold;
    sel = []; pulse = [];
    if (ev.over && V.matchOver && counted !== V.handNo + ev.seq) {
      counted = V.handNo + ev.seq;
      if (cheer()) setTimeout(sfx.win, 400); else { setTimeout(sfx.lose, 400); quipFor(V.players.findIndex((p) => p.bot), 'win'); }
      /* the record is a one-player record */
      if (people() === 1) { prefs.dealt++; if (V.won) prefs.won++; save(); }
    }
  }
  const send = () => { if (net?.host && net.link) net.link.send({ t: 'view', v: core.view(net.guestSeat) }); };
  function after(ev) {
    if (!ev) return false;
    V = core.view(viewer);
    react(ev);
    keep();
    send();
    return true;
  }
  /* ---------- the match on the shelf: one for this device, one for a hosted two-device game ---------- */
  const slot = () => (net ? 'tavolino-duo' : 'tavolino-match');
  const forget = () => { try { localStorage.removeItem(slot()); } catch (_) { /* private window */ } };
  function keep() {
    if (!core || (net && !net.host)) return;
    if (core.matchOver) return forget();
    try { localStorage.setItem(slot(), JSON.stringify(core.dump())); } catch (_) { /* private window */ }
  }
  function shelved() {
    try {
      const raw = localStorage.getItem(slot());
      if (!raw) return null;
      const t = C.restore(JSON.parse(raw));
      return (t.cfg.humans === 2 || !net) ? t : null;
    } catch (_) { forget(); return null; }
  }
  function resume(table) {
    core = table; humans = core.cfg.humans; hot = humans === 2 && !net;
    viewer = seatOfHuman(0);
    if (net) net.guestSeat = seatOfHuman(1);
    lastSeq = core.ev.seq; counted = 0; shown = null; sel = []; quip = null; toast = null; holdUntil = 0;
    V = core.view(viewer);
    /* a finished hand shows only the score; otherwise two at one screen start behind the pass screen */
    screen = core.st.over ? 'result' : 'table';
    if (!core.st.over) passDeal();
    send();
  }
  /* leaving on purpose throws the match away */
  function quit() { if (!net || net.host) forget(); toTitle(); }
  /* a move by the player at this screen */
  function act(a) {
    if (!V || V.turn !== V.me || now < holdUntil - 400) return;
    if (net && !net.host) { net.link.send({ t: 'do', a }); sel = []; return; }
    if (!after(core.apply(V.me, a))) { sfx.no(); say(s('nope')); }
  }
  function tick() {
    if (!core || (screen !== 'table' && screen !== 'menu') || window.evRotated) return;
    if (net && !net.link) return;
    if (screen === 'menu' && !net) return;          // the menu pauses a game on one device
    if (now < holdUntil) return;
    if (core.st.over) { if (screen === 'table') { shown = null; screen = 'result'; } return; }
    const who = core.actor();
    if (who === null) return;
    const seat = core.seats[who];
    if (seat.bot) { after(core.botStep()); return; }
    if (hot && who !== viewer && screen === 'table') passTo(who);
  }

  /* ---------- starting and leaving ---------- */
  function seatOfHuman(h) { return core.seats.findIndex((p) => p.human === h); }
  let coverSeat = 0;             // who the pass screen is waiting for
  const passTo = (seat) => { coverSeat = seat; sel = []; screen = 'cover'; };
  /* after a deal, even if a bot starts: cover up until the next human in turn takes the device */
  function passDeal() {
    const who = core.actor();
    if (!hot || who === null) return;
    for (let k = 0; k < core.n; k++) if (!core.seats[(who + k) % core.n].bot) return passTo((who + k) % core.n);
  }
  function start() {
    const bots = humans === 1 ? prefs.bots : prefs.extra;
    core = C.create({ game: prefs.game, humans, bots, partner: prefs.partner, difficulty: prefs.difficulty, target: prefs.target });
    viewer = seatOfHuman(0);
    if (net) net.guestSeat = seatOfHuman(1);
    lastSeq = 0; counted = 0; shown = null; sel = []; quip = null; toast = null;
    V = core.view(viewer);
    react(core.ev);
    screen = 'table';
    keep();
    send();
    passDeal();
    firstTime();
  }
  function nextHand() {
    core.nextHand(); shown = null; sel = [];
    V = core.view(viewer); react(core.ev); screen = 'table'; keep(); send();
    passDeal();
  }
  function toTitle() {
    net?.duo.close(); net = null; core = null; V = null; hot = false; humans = 1; shown = null; quip = null; screen = 'title';
  }
  function pair() {
    screen = 'title';
    const duo = window.EvDuo.open({
      title: 'TWO DEVICES',
      up(link, host) {
        net = { duo, link, host, guestSeat: 1 };
        humans = 2; hot = false; core = null; V = null; lastSeq = 0;
        sfx.coin();
        screen = !host ? 'wait' : shelved() ? 'resume' : 'setup';
      },
      data: onData,
      lost: () => { const kept = net?.host && core && !core.matchOver; toTitle(); return () => say(s(kept ? 'kept' : 'left'), 3200); },
      back: () => { screen = 'title'; },
    });
    net = null;
  }
  const str = (v) => typeof v === 'string' && v.length < 60;
  function onData(m) {
    if (!net || !m) return;
    if (net.host) {
      const a = m.a;
      if (m.t !== 'do' || !core || !a || !str(a.k)) return;
      if ([a.card, a.meld, a.end, a.from, a.trump, a.suit].some((v) => v != null && !str(v))) return;
      if ([a.take, a.ids].some((v) => v != null && !(Array.isArray(v) && v.length <= 20 && v.every(str)))) return;
      after(core.apply(net.guestSeat, a));
    } else if (m.t === 'view' && m.v?.players) {
      const fresh = !V || m.v.ev.seq !== lastSeq, wasOver = V?.over;
      V = m.v; viewer = V.me;
      if (screen === 'wait' || (screen === 'result' && !V.over) || (wasOver && !V.over)) { screen = 'table'; shown = null; firstTime(); }
      if (fresh) react(V.ev);
    } else if (m.t === 'menu') { V = null; screen = 'wait'; }
  }
  /* the guest has no table of its own: it shows the result once the pause is over */
  function guestTick() {
    if (net && !net.host && V?.over && screen === 'table' && now >= holdUntil) { shown = null; screen = 'result'; }
  }
  function hint() {
    if (!V || V.turn !== V.me) return;
    if (V.game === 'scopa') {
      let best = null, score = -1;
      for (const c of V.hand) {
        const opts = R.captureOptions(c.rank, V.table);
        if (!opts.length) { const v = -c.rank / 100 - (c.suit === 'denari' ? 0.5 : 0) - (c.rank === 7 ? 0.5 : 0); if (v > score) { score = v; best = c.id; } }
        for (const o of opts) {
          const all = [c, ...o];
          const v = all.length + all.filter((k) => k.suit === 'denari').length + (all.some(R.isSettebello) ? 5 : 0) + (o.length === V.table.length ? 9 : 0);
          if (v > score) { score = v; best = c.id; }
        }
      }
      pulse = [best];
    } else if (V.game === 'briscola') {
      if (V.phase !== 'play') return;
      const me = V.hand.filter((c) => !V.mustFollow || !V.trick.length || c.suit === V.trick[0].card.suit);
      const list = me.length ? me : V.hand;
      const cost = (c) => R.briscolaPoints([c]) * 3 + (c.suit === V.trumpSuit ? 4 : 0) + c.rank / 100;
      const pts = V.trick.reduce((a, t) => a + R.briscolaPoints([t.card]), 0);
      const wins = V.trick.length ? list.filter((c) => R.trickWinner([...V.trick, { player: V.me, card: c }], V.trumpSuit) === V.me) : [];
      pulse = [(wins.length && pts >= 3 ? wins : list).sort((a, b) => cost(a) - cost(b))[0].id];
    } else {
      if (V.phase === 'draw') { say(V.takeOk ? s('take') + '?' : s('stock')); return; }
      const h = V.hand, open = V.opened[V.me];
      const must = V.mustUse && h.some((c) => c.id === V.mustUse) ? V.mustUse : undefined;
      const pack = R.bestMasks(h, open ? (must ? 1 : 0) : Math.max(0, 40 - V.laid), must);
      if (pack?.groups.length) {
        /* the group holding a taken card first; the rest come with the next hint */
        const group = pack.groups.find((g) => g.some((c) => c.id === must)) || pack.groups[0];
        sel = group.map((c) => c.id); pulse = pack.groups.flat().map((c) => c.id);
        if (!open) say(`${s('open')} ${V.laid + pack.points}: ${s('layThis')}`, 2600);
        return;
      }
      const at = open && h.length > 1 && h.find((c) => (!must || c.id === must) && V.melds.some((m) => R.attachEnd(m, c)));
      if (at) { sel = [at.id]; pulse = [at.id]; return; }
      if (must) { say(s('putback')); return; }
      const worst = [...h].filter((c) => !c.joker).sort((a, b) => R.handPenalty(b) - R.handPenalty(a))[0] || h[0];
      pulse = [worst.id]; say(open ? s('discard') : s('noOpen'));
    }
  }

  /* ---------- drawing helpers ---------- */
  const box = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a | 0, b | 0, w | 0, h | 0); };
  const shadow = (str_, a, b, c, k = 1, al = 1) => { T(x, str_, a + k, b + k, '#000', k, al); T(x, str_, a, b, c, k, al); };
  const panel = (a, b, w, h) => { box(a - 2, b - 2, w + 4, h + 4, '#ffd34d'); box(a, b, w, h, '#140b3a'); };
  const focused = () => kb && btns.length === focus;
  function ring(a, b, w, h) { for (const [dx, dy, ww, hh] of [[0, 0, w, 2], [0, h - 2, w, 2], [0, 0, 2, h], [w - 2, 0, 2, h]]) box(a + dx, b + dy, ww, hh, '#fff'); }
  function hit(a, b, w, h, fn) { if (focused()) ring(a - 2, b - 2, w + 4, h + 4); btns.push({ a, b, w, h, fn }); }
  function btn(a, b, w, h, label, fn, o = {}) {
    const f = focused();
    btns.push({ a, b, w, h, fn: o.off ? () => sfx.no() : fn });
    box(a, b + 2, w, h, '#000'); box(a, b, w, h, f ? '#fff' : o.off ? '#555' : o.edge || '#ffd34d'); box(a + 2, b + 2, w - 4, h - 4, o.off ? '#26222f' : o.bg || '#35206b');
    if (!o.off) { box(a + 2, b + 2, w - 4, 1, '#ffffff55'); box(a + 2, b + 3, w - 4, (h - 4) / 2 - 1, '#ffffff14'); box(a + 2, b + h - 4, w - 4, 2, '#00000055'); }
    T(x, label, a + w / 2, b + (h - 7) / 2, o.off ? '#777' : o.fg || '#fff', 1, 1);
  }
  function card(a, b, c, o = {}) {
    const w = o.w || 34, h = o.h || 52;
    const img = c && !o.down ? face(c, prefs.deck, prefs.lang, R.rankGlyph(c, prefs.lang), w, h) : backCard(w, h);
    const k = o.k || 1;
    x.drawImage(img, a | 0, b | 0, w * k, h * k);
    if (o.dim) box(a + k, b + k, (w - 2) * k, (h - 2) * k, '#05030d88');
    if (o.glow) ring(a - 1, b - 1, w * k + 2, h * k + 2);
  }
  const walls = new Map();
  function paintRoom(g) {
    const R2 = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(a, b, w, h); };
    let n = 5; const r = () => (n = n * 16807 % 2147483647) / 2147483647;
    /* warm plaster, brickwork showing through */
    const wall = g.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#2a1030'); wall.addColorStop(0.55, '#4a1c30'); wall.addColorStop(1, '#1c0a1c'); R2(0, 0, W, H, wall);
    for (let j = 14, row = 0; j < H; j += 9, row++) for (let i = -(row % 2) * 11; i < W; i += 22) if (r() < 0.16) R2(i + 1, j + 1, 20, 7, r() < 0.5 ? '#ffffff0a' : '#00000022');
    /* a shelf of bottles */
    const shelf = (a, b, w) => { for (let i = a + 4; i < a + w - 8; i += 11) { const c = ['#2f6b3a', '#6a1c30', '#8a5a1a', '#2a4a6a'][r() * 4 | 0], h = 12 + r() * 8 | 0; R2(i, b - h, 7, h, c); R2(i + 2, b - h - 5, 3, 5, c); R2(i + 2, b - h - 6, 3, 1, '#c9a35a'); R2(i + 1, b - h + 1, 1, h - 3, '#ffffff33'); R2(i, b - h / 2 - 2, 7, 4, '#e8dcb8'); } R2(a, b, w, 3, '#8a5a2a'); R2(a, b + 3, w, 2, '#0006'); };
    const side = Math.min(86, W * 0.3 | 0);
    shelf(6, 52, side); shelf(W - side - 6, 52, side);
    if (H > 340) { shelf(6, 86, side - 20); shelf(W - side + 14, 86, side - 20); }
    /* light from the lamp */
    const glow = g.createRadialGradient(W / 2, H * 0.12, 4, W / 2, H * 0.3, Math.max(W, H) * 0.55);
    glow.addColorStop(0, '#ffcf6a55'); glow.addColorStop(1, '#ffcf6a00'); R2(0, 0, W, H, glow);
    const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
    edge.addColorStop(0, '#0000'); edge.addColorStop(1, '#000a'); R2(0, 0, W, H, edge);
    /* bunting */
    for (let i = 0; i < W; i += 14) { const c = ['#2f9e44', '#f4f4f4', '#d0342c'][(i / 14) % 3]; R2(i, 0, 13, 3, c); R2(i + 2, 3, 9, 3, c); R2(i + 4, 6, 5, 3, c); R2(i + 6, 9, 1, 2, c); }
  }
  function room(t) {
    const key = W + 'x' + H;
    let c = walls.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
      const g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); paintRoom(g); walls.set(key, c);
    }
    x.drawImage(c, 0, 0, W, H);
    void t;
  }
  function felt(a, b, w, h) {
    /* wooden rail, brass line, green baize with the lamp on it */
    box(a - 5, b - 3, w + 10, h + 8, '#05030d'); box(a - 3, b - 5, w + 6, h + 12, '#05030d');
    box(a - 4, b - 3, w + 8, h + 6, '#6a3a1c'); box(a - 4, b - 3, w + 8, 1, '#c98a4c'); box(a - 4, b + h + 2, w + 8, 1, '#3a1c0c');
    box(a - 1, b - 1, w + 2, h + 2, '#d8a84a');
    box(a, b, w, h, '#14583a');
    const lamp = x.createRadialGradient(a + w / 2, b + h * 0.45, 4, a + w / 2, b + h * 0.45, Math.max(w, h) * 0.65);
    lamp.addColorStop(0, '#3fa86a88'); lamp.addColorStop(1, '#021a1299');
    x.fillStyle = lamp; x.fillRect(a | 0, b | 0, w | 0, h | 0);
    x.fillStyle = '#ffffff0d';
    for (let j = b + 3; j < b + h - 2; j += 4) for (let i = a + 3 + ((j - b) % 8 ? 0 : 3); i < a + w - 2; i += 6) x.fillRect(i, j, 1, 1);
    x.fillStyle = '#e8c87a55';
    for (let i = a + 5; i < a + w - 6; i += 6) { x.fillRect(i, b + 3, 3, 1); x.fillRect(i, b + h - 4, 3, 1); }
  }

  /* ---------- screens before the game ---------- */
  function fan(cx, cy, cards, spread, t) {
    const n = cards.length;
    cards.forEach((c, i) => {
      const u = (i - (n - 1) / 2);
      card(cx + u * spread - 17, cy + u * u * 3 + Math.sin(t / 400 + i) * 2, c);
    });
  }
  const SHOW = [{ deckKind: 'italian', suit: 'bastoni', rank: 10 }, { deckKind: 'italian', suit: 'spade', rank: 9 }, { deckKind: 'italian', suit: 'denari', rank: 7 }, { deckKind: 'italian', suit: 'coppe', rank: 1 }, { deckKind: 'italian', suit: 'denari', rank: 10 }];
  function logo(y, k, cx = W / 2) {
    const line = (str_, yy, c, kk) => { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [1, 2], [0, 2]]) T(x, str_, cx + dx, yy + dy, '#3a0a1c', kk, 1); T(x, str_, cx, yy, c, kk, 1); };
    line('ACE OF', y, '#fff', k - 1); line('COINS', y + 7 * (k - 1) + 4, '#ffd34d', k + 1);
    shadow('SCOPA - BRISCOLA - SCALA 40', cx, y + 7 * (k - 1) + 4 + 7 * (k + 1) + 6, '#ff8a9a');
  }

  /* the splash is a picture over the canvas (splash.js); this is what lifts it */
  const enter = () => {
    if (screen !== 'splash') return;
    document.getElementById('splash').hidden = true; wake(); sfx.coin();
    const t = shelved();
    if (t) resume(t); else if (prefs.seenStory) screen = 'title'; else tell();
  };
  document.getElementById('splash').onclick = enter;
  const record = () => (prefs.dealt ? `${s('record')} ${prefs.won}/${prefs.dealt}` : '');
  document.getElementById('splashhi').textContent = record();
  function splash(t) { room(t); }

  const STORY = {
    en: [['Tore', 'WELCOME TO MY TRATTORIA! I AM NONNO TORE. THE SOUP IS HOT AND THE TABLE IS SMALL.'], ['Tore', 'FOUR REGULARS HOLD IT EVERY NIGHT: LUCIA, MARCO, GIULIA AND ENZO. THEY HAVE NOT LET A STRANGER WIN SINCE EASTER.'], ['Lucia', 'A NEW FACE! SIT DOWN, SIT DOWN. LOSER BUYS THE COFFEE.'], ['Tore', 'SCOPA, BRISCOLA OR SCALA QUARANTA. PICK YOUR GAME AND MAKE THE TABLE YOURS.']],
    it: [['Tore', 'BENVENUTO ALLA MIA TRATTORIA! SONO NONNO TORE. LA ZUPPA E CALDA E IL TAVOLINO E PICCOLO.'], ['Tore', 'OGNI SERA LO TENGONO IN QUATTRO: LUCIA, MARCO, GIULIA ED ENZO. DA PASQUA NON VINCE UN FORESTIERO.'], ['Lucia', 'UNA FACCIA NUOVA! SIEDITI, SIEDITI. CHI PERDE PAGA IL CAFFE.'], ['Tore', 'SCOPA, BRISCOLA O SCALA QUARANTA. SCEGLI IL GIOCO E PRENDITI IL TAVOLO.']],
  };
  function tell() { screen = 'story'; storyStep = 0; storyAt = now; }
  function story(t) {
    room(t);
    const lines = STORY[prefs.lang], [who, line] = lines[storyStep];
    const k = H > 320 ? 7 : 5, py = H * 0.12;
    bust(x, who, W / 2 - 6 * k, py, k);
    const bh = 92, by = H - bh - 46, n = (t - storyAt) / 26 | 0;
    felt(8, py + 12 * k, W - 16, 10);
    panel(10, by, W - 20, bh);
    T(x, who === 'Tore' ? 'NONNO TORE' : who, 18, by + 8, '#ffd34d');
    let c = 0;
    wrap(line, Math.floor((W - 36) / 6)).forEach((l, i) => { T(x, l.slice(0, Math.max(0, n - c)), 18, by + 24 + i * 11); c += l.length + 1; });
    const done = () => { prefs.seenStory = true; save(); screen = 'title'; };
    btn(10, H - 34, 70, 22, s('skip'), done, { bg: '#333' });
    btn(W - 110, H - 34, 100, 22, s('go'), () => {
      if (n < line.length) { storyAt = -1e6; return; }
      sfx.tick();
      if (++storyStep >= lines.length) { storyStep = 0; done(); } else storyAt = now;
    });
  }

  function title(t) {
    room(t);
    const wide = W > H, bw = 176, bx = wide ? W - bw - 16 : (W - bw) / 2;
    logo(H > 320 ? 26 : 18, wide ? 3 : 4, wide ? (W - bw - 16) / 2 : W / 2);
    const items = [[s('one'), () => { humans = 1; hot = false; screen = 'setup'; }], [s('two'), () => { humans = 2; hot = true; screen = 'setup'; }], [s('link'), () => { wake(); pair(); }], [s('rules'), () => { back = 'title'; screen = 'rules'; }], [s('story'), tell]];
    const gap = wide ? 30 : H < 440 ? 31 : 34, y0 = wide ? 74 : Math.max(H * 0.44, 176);
    if (wide) { const cx = (W - bw - 16) / 2; fan(cx, 122, SHOW, 24, t); ['Lucia', 'Marco', 'Giulia', 'Enzo'].forEach((n, i) => bust(x, n, cx - 62 + i * 33, 208, 2)); }
    else if (y0 >= 168) fan(W / 2, y0 - 66, SHOW, 28, t);
    items.forEach(([label, fn], i) => btn(bx, y0 + i * gap, bw, 24, label, () => { sfx.tick(); fn(); }, i === 0 ? { bg: '#1d6a3a' } : {}));
    const yb = y0 + items.length * gap + 4;
    btn(bx, yb, 84, 20, prefs.lang === 'en' ? 'ITALIANO' : 'ENGLISH', () => { prefs.lang = prefs.lang === 'en' ? 'it' : 'en'; save(); }, { bg: '#222' });
    btn(bx + 92, yb, 84, 20, `${s('sound')} ${prefs.sound ? s('on') : s('off')}`, () => { prefs.sound = !prefs.sound; save(); }, { bg: '#222' });
  }

  function rules() {
    room(0);
    panel(8, 8, W - 16, H - 46);
    shadow(s(gameKey[prefs.game]), W / 2, 14, '#ffd34d', 2);
    const paras = R.rulesFor(prefs.lang, prefs.game), per = Math.floor((W - 30) / 6);
    const lines = [];
    for (const p of paras) { lines.push(...wrap(p, per), ''); }
    const fit = Math.floor((H - 92) / 9), pages = Math.max(1, Math.ceil(lines.length / fit));
    rulePage %= pages;
    lines.slice(rulePage * fit, rulePage * fit + fit).forEach((l, i) => T(x, l, 15, 36 + i * 9, '#d8ccff'));
    ['scopa', 'briscola', 'scala40'].forEach((g, i) => { if (g !== prefs.game) return; void i; });
    btn(8, H - 30, 70, 22, s('back'), () => { rulePage = 0; screen = back; }, { bg: '#333' });
    if (pages > 1) btn(W - 78, H - 30, 70, 22, `${rulePage + 1}/${pages} >`, () => { rulePage++; });
    if (back === 'title') btn(84, H - 30, W - 168, 22, s(gameKey[prefs.game]), () => { const g = ['scopa', 'briscola', 'scala40']; prefs.game = g[(g.indexOf(prefs.game) + 1) % 3]; rulePage = 0; save(); }, { bg: '#1d5c4a' });
  }
  let rulePage = 0;

  function setup(t) {
    room(t);
    const wide = W > H, colW = wide ? Math.floor((W - 30) / 2) : W - 20;
    let y = 8;
    shadow(s(humans === 1 ? 'one' : net ? 'link' : 'two'), W / 2, y, '#ffd34d', 1); y += 14;
    const seg = (a, b, w, list, cur, set, h = 20) => {
      const cw = Math.floor((w - (list.length - 1) * 4) / list.length);
      list.forEach(([v, label], i) => btn(a + i * (cw + 4), b, cw, h, label, () => { sfx.tick(); set(v); save(); }, v === cur ? { bg: '#8a1f6b', edge: '#fff' } : { bg: '#241658', edge: '#6a54b0' }));
    };
    const label = (a, b, str_) => T(x, str_, a, b, '#9ff');
    const L = 10;
    let a = L, yy = y;
    seg(a, yy, colW, [['scopa', s('scopa')], ['briscola', s('briscola')], ['scala40', 'SCALA']], prefs.game, (v) => { prefs.game = v; }, 24); yy += 32;
    const solo = humans === 1;
    label(a, yy, solo ? s('opp') : s('extra')); yy += 10;
    seg(a, yy, colW, (solo ? [1, 2, 3, 4] : [0, 1, 2, 3]).map((n) => [n, String(n)]), solo ? prefs.bots : prefs.extra, (v) => { if (solo) prefs.bots = v; else prefs.extra = v; }); yy += 28;
    if (solo || prefs.extra > 0) { label(a, yy, s('level')); yy += 10; seg(a, yy, colW, [['easy', s('easy')], ['normal', s('normal')], ['sharp', s('sharp')]], prefs.difficulty, (v) => { prefs.difficulty = v; }); yy += 28; }
    if (wide) { a = L + colW + 10; yy = y; }
    if (prefs.game === 'scopa') { label(a, yy, s('target')); yy += 10; seg(a, yy, colW, [[11, '11'], [21, '21']], prefs.target, (v) => { prefs.target = v; }); yy += 28; }
    if (humans === 2 && prefs.extra === 2 && prefs.game !== 'scala40') { label(a, yy, s('friend')); yy += 10; seg(a, yy, colW, [[false, s('rival')], [true, s('partner')]], prefs.partner, (v) => { prefs.partner = v; }); yy += 28; }
    label(a, yy, s('deck')); yy += 10;
    const step = Math.min(56, colW / 4);
    DECK_IDS.forEach((id, i) => {
      const cx = a + i * step + (step - 34) / 2;
      x.drawImage(face({ deckKind: 'italian', suit: 'coppe', rank: 10 }, id, prefs.lang, R.rankGlyph({ deckKind: 'italian', rank: 10 }, prefs.lang), 34, 52), cx | 0, yy, 34, 52);
      if (prefs.deck === id) ring(cx - 3, yy - 3, 40, 58);
      hit(cx, yy, 34, 52, () => { prefs.deck = id; save(); sfx.tick(); });
    });
    yy += 58;
    T(x, R.templateName(prefs.lang, prefs.deck), a + colW / 2, yy, '#ffd34d', 1, 1); yy += 12;
    const total = (solo ? 1 + prefs.bots : 2 + prefs.extra);
    wrap(R.variantNote(prefs.lang, prefs.game, total - 1), Math.floor(colW / 6)).slice(0, 3).forEach((l, i) => T(x, l, a, yy + i * 9, '#a99bd0'));
    const by = H - 34;
    btn(10, by, 70, 24, s('back'), () => { if (net) toTitle(); else screen = 'title'; }, { bg: '#333' });
    btn(W - 160, by, 150, 24, s('deal'), () => { sfx.coin(); start(); }, { bg: '#1d7a3a' });
    if (prefs.dealt) T(x, `${s('record')} ${prefs.won}/${prefs.dealt}`, W / 2, by - 11, '#667', 1, 1);
  }

  function resumeScreen(t) {
    room(t);
    logo(24, 4);
    wrap(s('waiting2'), Math.floor((W - 20) / 6)).forEach((l, i) => shadow(l, W / 2, H * 0.5 + i * 10, '#fff'));
    btn((W - 160) / 2, H * 0.5 + 30, 160, 24, s('cont'), () => { const table = shelved(); if (table) resume(table); else screen = 'setup'; }, { bg: '#1d7a3a' });
    btn((W - 160) / 2, H * 0.5 + 62, 160, 24, s('again'), () => { forget(); screen = 'setup'; }, { bg: '#241658' });
    btn((W - 140) / 2, H - 36, 140, 24, s('quit'), toTitle, { bg: '#333' });
  }

  function waitScreen(t) {
    room(t);
    logo(24, 4);
    fan(W / 2, H * 0.4, SHOW, 28, t);
    wrap(s('hostDeals'), Math.floor((W - 20) / 6)).forEach((l, i) => shadow(l, W / 2, H * 0.68 + i * 10, '#fff'));
    shadow('.'.repeat(1 + (t / 300 | 0) % 3), W / 2, H * 0.68 + 26, '#ffd34d', 2);
    btn((W - 140) / 2, H - 36, 140, 24, s('quit'), toTitle, { bg: '#333' });
  }

  /* ---------- the table ---------- */
  function layout() {
    const wide = W > H;
    const rows = !wide && V.hand.length > 7 ? 2 : 1;
    /* twice the size for a short hand on an upright phone */
    const k = !wide && V.game !== 'scala40' && V.hand.length <= 3 ? 2 : 1;
    const handH = k === 2 ? 110 : rows * 55 + 2;
    const handY = H - handH - 12;
    const barY = handY - 26;
    const oppY = 20, oppH = wide ? 28 : 34;
    const feltY = oppY + oppH + 6;
    return { wide, rows, k, handY, barY, oppY, oppH, feltY, feltH: barY - feltY - 14 };
  }
  function scoreOf(i) {
    if (V.game === 'scopa') return V.scores[R.sideOf(i, V.n)];
    if (V.game === 'briscola') return V.vp[i];
    return V.scores[i];
  }
  function top() {
    box(0, 0, W, 17, '#0d0724');
    T(x, s(gameKey[V.game]), 4, 5, '#ffd34d');
    const me = V.game === 'scopa' ? `${scoreOf(V.me)}/${V.target}` : V.game === 'briscola' ? `${V.vp[V.me]} - ${V.points[V.me]} ${s('pts')}` : `${V.scores[V.me]}`;
    T(x, me, W / 2 + 6, 5, '#7dff8a', 1, 1);
    btn(W - 60, 1, 15, 14, '?', () => { sfx.tick(); openLesson(); }, { bg: '#1d5c4a' });
    btn(W - 42, 1, 40, 14, s('menu'), () => { sfx.tick(); screen = 'menu'; }, { bg: '#241658' });
  }
  function opponents(L) {
    const others = [];
    for (let k = 1; k < V.n; k++) others.push((V.me + k) % V.n);
    const cw = Math.floor(W / others.length);
    others.forEach((i, j) => {
      const a = j * cw + 2, active = V.turn === i && !V.over;
      box(a, L.oppY, cw - 4, L.oppH, active ? '#3a2a6a' : '#160d30');
      if (active) box(a, L.oppY + L.oppH - 2, cw - 4, 2, '#ffd34d');
      const big = cw >= 70;
      if (big) bust(x, faceOf(i), a + 2, L.oppY + (L.oppH - 24) / 2, 2);
      const tx = a + (big ? 29 : 2), space = Math.floor((cw - (big ? 33 : 6)) / 6);
      const partner = (V.n === 4 && V.game !== 'scala40' && (i - V.me + 4) % 4 === 2) || (V.game === 'briscola' && V.partner === i);
      T(x, (partner ? '+' : '') + nameOf(i).slice(0, space), tx, L.oppY + 3, partner ? '#7dff8a' : '#fff');
      /* cards in hand, then what they have */
      const count = V.counts[i];
      for (let c = 0; c < Math.min(count, 5); c++) { box(tx + c * 4, L.oppY + 13, 5, 8, '#ffd34d'); box(tx + c * 4 + 1, L.oppY + 14, 3, 6, '#8a1f3d'); }
      if (count > 5) T(x, String(count), tx + 24, L.oppY + 14, '#aaa');
      const info = V.game === 'scopa' ? (cw >= 160 ? `${scoreOf(i)} ${s('pts')}  ${V.taken[i]} ${s('cards')}` : `${scoreOf(i)}P ${V.taken[i]}C`) : V.game === 'briscola' ? `${V.vp[i]}H ${V.points[i]}` : `${V.scores[i]}${V.opened[i] ? '*' : ''}`;
      if (L.oppH >= 34) T(x, info.slice(0, space), tx, L.oppY + 25, '#9ff'); else if (cw >= 90) T(x, info, a + cw - 8, L.oppY + 14, '#9ff', 1, 2);
    });
  }
  /* cards laid side by side, wrapping, centred in the given box */
  function spread(cards, a, b, w, h, draw) {
    const fits = (k) => { const per = Math.floor((w + 3) / (34 * k + 3)); return per > 0 && Math.ceil(cards.length / per) * (52 * k + 3) <= h; };
    const k = W < H && fits(2) ? 2 : 1, cw = 34 * k + 3, ch = 52 * k;
    const per = Math.max(1, Math.floor((w + 3) / cw)), rows = Math.ceil(cards.length / per);
    const stepY = rows > 1 ? Math.min(ch + 3, (h - ch) / (rows - 1)) : 0;
    const y0 = b + Math.max(0, (h - (ch + stepY * (rows - 1))) / 2);
    cards.forEach((c, i) => {
      const r = i / per | 0, inRow = Math.min(per, cards.length - r * per);
      draw(c, a + (w - (inRow * cw - 3)) / 2 + (i % per) * cw, y0 + r * stepY, k);
    });
  }

  function scopaFelt(L) {
    const mine = V.turn === V.me && now >= holdUntil;
    const picked = mine && sel.length ? V.hand.find((c) => c.id === sel[0]) : null;
    const opts = picked ? R.captureOptions(picked.rank, V.table) : [];
    const lit = new Set((opts[0] || []).map((c) => c.id));
    if (!V.table.length) T(x, s('clean'), W / 2, L.feltY + L.feltH / 2 - 4, '#8fd6ae', 1, 1);
    const p_ = V.pile;
    T(x, `${s('mine')}: ${p_.cards} ${s('cards')}  ${p_.coins} ${s('coinsW')}`, 12, L.feltY + L.feltH - 20, '#fff');
    T(x, `${s('scopeW')} ${p_.scope}   ${s('sevens')} ${p_.sevens}${p_.bello ? '   ' + s('bello') : ''}`, 12, L.feltY + L.feltH - 10, p_.bello ? '#ffd34d' : '#9ff');
    spread(V.table, 8, L.feltY + 4, W - 16, L.feltH - 28, (c, a, b, k) => card(a, b, c, { k, glow: opts.length === 1 && lit.has(c.id) }));
    T(x, `${s('stock')} ${V.deck}`, W - 12, L.feltY + L.feltH - 10, '#8fd6ae', 1, 2);
  }
  function briscolaFelt(L) {
    const cx = 12, cy = L.feltY + 6;
    if (V.phase === 'call') { callPanel(L); return; }
    if (V.deck > 0) {
      if (V.trumpCard) card(cx + 12, cy, V.trumpCard);
      card(cx, cy + 6, null, { down: true });
      T(x, s('trumpW'), cx + 52, cy + 8, '#ffd34d'); T(x, R.suitName(V.trumpSuit, prefs.lang).toUpperCase(), cx + 52, cy + 18, '#fff');
      T(x, String(V.deck), cx + 17, cy + 61, '#fff', 1, 1);
    } else {
      const suit = prefs.deck === 'francesi' ? { denari: 'diamonds', coppe: 'hearts', spade: 'spades', bastoni: 'clubs' }[V.trumpSuit] : V.trumpSuit;
      box(cx + 6, cy, 24, 24, A.DECKS[prefs.deck].face); A.sprite(x, BIG[suit], cx + 11, cy + 5, A.DECKS[prefs.deck], 2);
      T(x, s('trumpW'), cx + 18, cy + 28, '#ffd34d', 1, 1);
    }
    if (V.call) {
      T(x, s('called'), W - 12, cy, '#ffd34d', 1, 2);
      T(x, `${R.rankGlyph({ deckKind: 'italian', rank: V.call.rank }, prefs.lang)} ${R.suitName(V.call.suit, prefs.lang)}`, W - 12, cy + 10, '#fff', 1, 2);
      T(x, V.partner === null ? s('secret') : nameOf(V.partner), W - 12, cy + 20, '#7dff8a', 1, 2);
    }
    const plays = shown?.trick ? shown.trick.plays : V.trick;
    const k = !L.wide && V.n <= 3 && L.feltH >= 200 ? 2 : 1, cw = 34 * k + 8;
    const w = Math.min(W - 16, plays.length * cw - 8), x0 = W / 2 - w / 2;
    const y = Math.min(L.feltY + L.feltH - 52 * k - 14, Math.max(L.feltY + (L.wide ? 8 : 76), L.feltY + L.feltH / 2 - 26 * k));
    const x1 = L.wide ? Math.max(x0, 70) : x0;
    plays.forEach((p, i) => {
      const a = x1 + i * cw, winner = shown?.trick && p.player === shown.trick.winner;
      card(a, y - (winner ? 4 : 0), p.card, { glow: winner, k });
      T(x, nameOf(p.player).slice(0, 6 * k), a + 17 * k, y + 52 * k + 3, winner ? '#ffd34d' : '#cfe', 1, 1);
    });
  }
  /* ---------- a short lesson for each game: shown the first time, and behind the ? button ---------- */
  const FR = { deckKind: 'french' }, IT = { deckKind: 'italian' };
  const c_ = (kind, suit, rank) => ({ ...kind, suit, rank, id: suit + rank });
  const LESSONS = {
    en: {
      scopa: [['THE GOAL', 'Capture cards from the table and score points after each hand. First to the target wins the match.', [c_(IT, 'denari', 7)]], ['YOUR TURN', 'Tap a card, then TAKE. You capture a table card of the same number, or several that add up to it. If nothing fits, your card stays on the table.', [c_(IT, 'coppe', 7), c_(IT, 'spade', 3), c_(IT, 'bastoni', 4)]], ['SCORING', 'One point each for: most cards, most coins, the 7 of Coins, the best primiera (sevens help most) and every SCOPA, which is clearing the table.', [c_(IT, 'denari', 7), c_(IT, 'denari', 1)]]],
      briscola: [['THE GOAL', 'Win tricks that hold point cards. More than 60 of the 120 points wins the hand. Two hands win the match.', [c_(IT, 'coppe', 1), c_(IT, 'coppe', 3)]], ['TRUMP (BRISCOLA)', 'One suit is trump: the suit of the face-up card by the deck. Any trump beats any other suit. Otherwise the highest card of the suit led wins. You may play any card.', [c_(IT, 'denari', 2), c_(IT, 'spade', 1)]], ['CARD VALUES', 'ACE 11, THREE 10, KING 4, HORSE 3, JACK 2. The rest score nothing. Strongest first: A 3 K H J 7 6 5 4 2.', [c_(IT, 'spade', 1), c_(IT, 'spade', 3), c_(IT, 'spade', 10)]], ['FIVE PLAYERS', 'The dealer calls a card they do not hold. Its suit is trump, and whoever has it is the dealer secret partner.', [c_(IT, 'bastoni', 1)]]],
      scala40: [['THE GOAL', 'Be the first to empty your hand, ending with a discard. The others count the cards they are left with as penalty points. Pass 100 and the match ends: fewest points wins.', [c_(FR, 'hearts', 1)]], ['YOUR TURN', '1. Draw from the STOCK, or take the discard if you can use it at once (PUT BACK returns it). 2. Lay melds if you can. 3. Select one card and press DISCARD. A new card is marked NEW.', [c_(FR, 'spades', 9)]], ['MELDS', 'A run: 3 or more cards of one suit in a row. A set: 3 or 4 of the same rank in different suits. Your first melds must add up to 40 to open.', [c_(FR, 'clubs', 5), c_(FR, 'clubs', 6), c_(FR, 'clubs', 7)]], ['AFTER OPENING', 'Select one card and tap a glowing meld to add it. Put the real card where a joker stands to take the joker back.', [c_(FR, 'diamonds', 12), c_(FR, 'hearts', 12), c_(FR, 'spades', 12)]]],
    },
    it: {
      scopa: [['LO SCOPO', 'Prendi le carte dal tavolo e fai punti a fine mano. Chi arriva per primo al traguardo vince.', [c_(IT, 'denari', 7)]], ['IL TUO TURNO', 'Tocca una carta, poi PRENDI. Prendi una carta dello stesso valore, o più carte che sommate lo fanno. Se non puoi, la tua carta resta in tavola.', [c_(IT, 'coppe', 7), c_(IT, 'spade', 3), c_(IT, 'bastoni', 4)]], ['I PUNTI', 'Un punto per: più carte, più denari, il settebello, la primiera migliore (contano i sette) e ogni SCOPA, cioè tavolo ripulito.', [c_(IT, 'denari', 7), c_(IT, 'denari', 1)]]],
      briscola: [['LO SCOPO', 'Vinci le prese con le carte che valgono. Più di 60 punti su 120 vincono la mano. Due mani vincono la partita.', [c_(IT, 'coppe', 1), c_(IT, 'coppe', 3)]], ['LA BRISCOLA', 'Il seme della carta scoperta vicino al mazzo è briscola e batte ogni altro seme. Altrimenti vince la carta più alta del seme di uscita. Giochi la carta che vuoi.', [c_(IT, 'denari', 2), c_(IT, 'spade', 1)]], ['I VALORI', 'ASSO 11, TRE 10, RE 4, CAVALLO 3, FANTE 2. Le altre valgono zero. Forza: A 3 R C F 7 6 5 4 2.', [c_(IT, 'spade', 1), c_(IT, 'spade', 3), c_(IT, 'spade', 10)]], ['IN CINQUE', 'Il mazziere chiama una carta che non ha. Il suo seme è briscola e chi la possiede è il socio segreto.', [c_(IT, 'bastoni', 1)]]],
      scala40: [['LO SCOPO', 'Resta senza carte per primo, chiudendo con lo scarto. Gli altri contano le carte in mano come penalità. Oltre 100 si chiude: vince chi ha meno punti.', [c_(FR, 'hearts', 1)]], ['IL TUO TURNO', '1. Pesca dal tallone, o prendi lo scarto se lo usi subito (RENDI lo ridà). 2. Cala se puoi. 3. Scegli una carta e premi SCARTA. La carta nuova è segnata NEW.', [c_(FR, 'spades', 9)]], ['LE COMBINAZIONI', 'Scala: 3 o più carte in fila dello stesso seme. Tris o poker: stesso valore, semi diversi. Per aprire servono 40 punti.', [c_(FR, 'clubs', 5), c_(FR, 'clubs', 6), c_(FR, 'clubs', 7)]], ['DOPO L APERTURA', 'Scegli una carta e tocca una combinazione che brilla per attaccarla. Con la carta vera riprendi il jolly.', [c_(FR, 'diamonds', 12), c_(FR, 'hearts', 12), c_(FR, 'spades', 12)]]],
    },
  };
  let lesson = { i: 0, back: 'table' };
  const openLesson = () => { lesson = { i: 0, back: screen }; screen = 'learn'; };
  /* the first table of each game starts with its lesson */
  const firstTime = () => { if (V && !prefs.learned?.[V.game] && screen !== 'learn') openLesson(); };
  function learn(t) {
    room(t);
    const g = V ? V.game : prefs.game, pages = LESSONS[prefs.lang][g], i = Math.min(lesson.i, pages.length - 1), [head, body, cards] = pages[i];
    const pw = Math.min(W - 16, 360), px = (W - pw) / 2, short = H < 320, top_ = 8;
    panel(px, top_, pw, H - 48);
    shadow(`${s('how')} - ${s(gameKey[g])}`, W / 2, top_ + 6, '#ff9ec4');
    shadow(head, W / 2, top_ + 20, '#ffd34d', 1);
    const cy = top_ + 34, x0 = W / 2 - (cards.length * 38 - 4) / 2;
    cards.forEach((c, k) => card(x0 + k * 38, cy + (short ? 0 : Math.sin(t / 300 + k) * 2), c));
    wrap(body, Math.floor((pw - 16) / 6)).forEach((l, k) => T(x, l, px + 8, cy + 62 + k * (short ? 10 : 13), '#fff'));
    for (let k = 0; k < pages.length; k++) box(W / 2 - pages.length * 5 + k * 10, H - 49, 6, 4, k === i ? '#ffd34d' : '#4a3a7a');
    const done = () => { prefs.learned = { ...prefs.learned, [g]: true }; save(); screen = lesson.back; holdUntil = now + 300; sfx.tick(); };
    const bw = Math.floor((pw - 8) / 3);
    btn(px, H - 34, bw, 24, i ? s('back') : s('skip'), () => { if (i) { lesson.i = i - 1; sfx.tick(); } else done(); }, { bg: '#333' });
    btn(px + bw + 4, H - 34, bw, 24, s('allRules'), () => { if (V) prefs.game = V.game; back = 'learn'; screen = 'rules'; sfx.tick(); }, { bg: '#241658' });
    btn(px + bw * 2 + 8, H - 34, bw, 24, i < pages.length - 1 ? s('go') : 'OK', () => { if (i < pages.length - 1) { lesson.i = i + 1; sfx.tick(); } else done(); }, { bg: '#1d7a3a' });
  }

  /* five-handed briscola: the dealer names the trump and calls a partner's card */
  function callPanel(L) {
    if (V.caller !== V.me) { T(x, `${nameOf(V.caller)}: ${s('callT')}`, W / 2, L.feltY + L.feltH / 2, '#fff', 1, 1); return; }
    const top_ = 20, ph = Math.min(L.handY - top_ - 4, 170), pw = Math.min(W - 12, 420), a = (W - pw) / 2;
    panel(a, top_, pw, ph);
    const suits = ['denari', 'coppe', 'spade', 'bastoni'], ranks = [1, 3, 10, 9, 8, 7];
    const name = (v) => R.suitName(v, prefs.lang).toUpperCase(), glyph = (r) => R.rankGlyph({ deckKind: 'italian', rank: r }, prefs.lang);
    const roomy = ph > 190, gap = roomy ? 8 : 2, h = roomy ? 20 : 17;
    let y = top_ + 4;
    const row = (list, cur, set) => {
      const cw = Math.floor((pw - 8 - (list.length - 1) * 2) / list.length);
      list.forEach(([v, label, off], i) => btn(a + 4 + i * (cw + 2), y, cw, h, label, () => { set(v); sfx.tick(); }, { off, bg: v === cur ? '#8a1f6b' : '#241658', edge: v === cur ? '#fff' : '#6a54b0' }));
      y += h + gap;
    };
    const label = (str_, c = '#ffd34d') => { T(x, str_, W / 2, y, c, 1, 1); y += 10; };
    shadow(s('youCall'), W / 2, y, '#ff9ec4'); y += 12;
    label(s('step1'));
    row(suits.map((v) => [v, `${name(v).slice(0, 6)} ${V.hand.filter((c) => c.suit === v).length}`]), call.suit, (v) => { call.suit = v; });
    label(s('step2'));
    const held = (r) => V.hand.some((c) => c.suit === call.suit && c.rank === r);
    row(ranks.map((r) => [r, glyph(r), held(r)]), call.rank, (v) => { call.rank = v; });
    const bad = held(call.rank);
    label(bad ? s('yours') : `${glyph(call.rank)} ${name(call.suit)}`, bad ? '#ff9a9a' : '#9ff');
    const by = Math.min(y, top_ + ph - 24), bw = Math.floor((pw - 12) / 2);
    btn(a + 4, by, bw, 20, s('suggest'), () => {
      /* most cards in a suit, then the best card of it you lack */
      const weight = (v) => V.hand.filter((c) => c.suit === v).reduce((n, c) => n + 10 + R.briscolaPoints([c]), 0);
      call.suit = [...suits].sort((p, q) => weight(q) - weight(p))[0];
      call.rank = ranks.find((r) => !V.hand.some((c) => c.suit === call.suit && c.rank === r)) || 1;
      sfx.tick();
    }, { bg: '#333' });
    btn(a + 8 + bw, by, bw, 20, s('call'), () => act({ k: 'call', suit: call.suit, rank: call.rank }), { bg: '#1d7a3a', off: bad });
  }
  function scalaFelt(L) {
    const mine = V.turn === V.me && now >= holdUntil, draw = mine && V.phase === 'draw';
    const sx = 12, sy = L.feltY + 6;
    card(sx, sy, null, { down: true });
    T(x, String(V.stock), sx + 17, sy + 55, '#fff', 1, 1);
    if (draw) { if ((now / 350 | 0) % 2) ring(sx - 2, sy - 2, 38, 56); hit(sx, sy, 34, 52, () => act({ k: 'draw', from: 'stock' })); }
    const dx = sx + 40, dy = sy;
    if (V.discardTop) card(dx, dy, V.discardTop, { dim: draw && !V.takeOk });
    if (draw && V.takeOk) { ring(dx - 2, dy - 2, 38, 56); hit(dx, dy, 34, 52, () => act({ k: 'draw', from: 'discard' })); }
    if (!V.opened[V.me] && V.turn === V.me && V.phase === 'play') T(x, `${s('open')} ${V.laid}/40`, L.wide ? W - 12 : sx + 86, L.wide ? L.feltY + L.feltH - 10 : sy + 22, V.laid ? '#ffd34d' : '#8fd6ae', 1, L.wide ? 2 : 0);
    const one = mine && V.phase === 'play' && V.opened[V.me] && sel.length === 1 ? V.hand.find((c) => c.id === sel[0]) : null;
    const left = L.wide ? 96 : 8, right = W - 8;
    const top_ = L.wide ? L.feltY + 4 : L.feltY + 70, bottom = L.feltY + L.feltH + 4;
    const pack = (step, pitch) => {
      let a = left, b = top_;
      return V.melds.map((m) => {
        const w = 18 + step * (m.slots.length - 1);
        if (a + w > right && a > left) { a = left; b += pitch; }
        const at = { m, a, b, w };
        a += w + 6;
        return at;
      });
    };
    const fits = (list) => !list.length || list[list.length - 1].b + 26 <= bottom;
    /* closer cards first, then rows that overlap; every meld is always drawn */
    let step = 10, places = pack(10, 29);
    for (const [st, pitch] of [[10, 27], [8, 27], [8, 22], [7, 18], [6, 14]]) {
      if (fits(places)) break;
      step = st; places = pack(st, pitch);
    }
    if (!fits(places)) {
      const rows = new Set(places.map((p) => p.b)).size;
      places = pack(step, Math.max(1, (bottom - 26 - top_) / Math.max(1, rows - 1)));
    }
    for (const { m, a, b, w } of places) {
      m.slots.forEach((slot, i) => card(a + i * step, b, slot.card, { w: 18, h: 26 }));
      if (one) {
        const end = V.hand.length > 1 ? R.attachEnd(m, one) : null, swap = R.canSwap(m, one);
        if (end && one.joker && m.kind === 'run' && R.canAttach(m, one, 'low') && R.canAttach(m, one, 'high')) {
          ring(a - 2, b - 2, w + 4, 30);
          ['low', 'high'].forEach((at, i) => hit(a + i * w / 2, b, w / 2, 26, () => act({ k: 'layoff', card: one.id, meld: m.id, end: at })));
        } else if (end || swap) { ring(a - 2, b - 2, w + 4, 30); hit(a, b, w, 26, () => act(swap ? { k: 'swap', card: one.id, meld: m.id } : { k: 'layoff', card: one.id, meld: m.id, end })); }
      }
    }
  }

  let drawn = { ids: [], fresh: [], seq: 0, hand: '' };
  function markDrawn() {
    const key = `${V.me}.${V.handNo}`, ids = V.hand.map((c) => c.id), e = V.ev;
    if (drawn.hand !== key) drawn = { ids, fresh: [], seq: e?.seq, hand: key };
    else if (e && e.seq !== drawn.seq) {
      if (e.k === 'draw' && e.seat === V.me) drawn.fresh = ids.filter((i) => !drawn.ids.includes(i));
      else if (e.seat !== V.me || e.k === 'discard' || e.k === 'turn') drawn.fresh = [];
      drawn.seq = e.seq;
    }
    drawn.ids = ids;
  }
  function hand(L) {
    if (V.game === 'scala40') markDrawn(); else drawn.fresh = [];
    const mine = V.turn === V.me && !V.over && now >= holdUntil;
    const cards = V.hand, per = L.rows === 2 ? Math.ceil(cards.length / 2) : cards.length;
    for (let r = 0; r < L.rows; r++) {
      const row = cards.slice(r * per, (r + 1) * per);
      const k = L.k, cw = 34 * k;
      const step = row.length > 1 ? Math.min(cw + 3, (W - 16 - cw) / (row.length - 1)) : 0;
      const x0 = (W - (cw + step * (row.length - 1))) / 2;
      row.forEach((c, i) => {
        const isNew = drawn.fresh.includes(c.id), up = sel.includes(c.id), a = x0 + i * step, b = L.handY + r * 55 - (up ? 6 : isNew ? 8 : 0) + 4;
        let ok = mine;
        if (V.game === 'briscola') ok = mine && V.phase === 'play' && (!V.mustFollow || !V.trick.length || c.suit === V.trick[0].card.suit || !V.hand.some((k) => k.suit === V.trick[0].card.suit));
        if (V.game === 'scala40') ok = mine && V.phase === 'play';
        card(a, b, c, { dim: !ok && mine, glow: up, k });
        if (pulse.includes(c.id) && (now / 250 | 0) % 2) ring(a - 2, b - 2, cw + 4, 52 * k + 4);
        if (isNew) { const gold = (now / 200 | 0) % 2 ? '#ffd34d' : '#fff'; for (const [dx, dy, ww, hh] of [[-2, -2, cw + 4, 3], [-2, 52 * k - 1, cw + 4, 3], [-2, -2, 3, 52 * k + 4], [cw - 1, -2, 3, 52 * k + 4]]) box(a + dx, b + dy, ww, hh, gold); box(a - 1, b - 11, 24, 10, '#ffd34d'); T(x, s('fresh'), a + 3, b - 9, '#3a1030'); }
        if (ok) {
          /* only the part of a card that shows takes the tap */
          hit(a, b, i === row.length - 1 ? cw : Math.max(8, step), 52 * k, () => pickCard(c));
        }
      });
    }
  }
  function pickCard(c) {
    sfx.tick(); pulse = [];
    if (V.game === 'scala40') { sel = sel.includes(c.id) ? sel.filter((i) => i !== c.id) : [...sel, c.id]; return; }
    if (sel[0] === c.id) play(); else sel = [c.id];
  }
  function play() {
    const c = V.hand.find((k) => k.id === sel[0]);
    if (!c) return;
    if (V.game === 'scopa') {
      const opts = R.captureOptions(c.rank, V.table);
      if (opts.length <= 1) act({ k: 'play', card: c.id, take: opts[0] ? opts[0].map((k) => k.id) : null });
    } else act({ k: 'play', card: c.id });
  }

  function bar(L) {
    const y = L.barY, mine = V.turn === V.me && !V.over && now >= holdUntil;
    if (!mine) {
      if (V.turn !== null && !V.over && V.turn !== V.me) T(x, `${nameOf(V.turn)} ${s('thinking')}${'.'.repeat((now / 300 | 0) % 4)}`, 8, y + 8, '#a99bd0');
      return;
    }
    if (V.game === 'briscola' && V.phase === 'call') return;   // the call panel has its own buttons
    const hintB = () => btn(W - 48, y, 44, 22, s('hint'), () => { sfx.tick(); hint(); }, { bg: '#333' });
    if (V.game === 'scala40') {
      if (V.phase === 'draw') { T(x, `${s('yourTurn')}: ${s('stock')}${V.takeOk ? ' / ' + s('take') : ''}`, 8, y + 8, '#ffd34d'); hintB(); return; }
      const chosen = V.hand.filter((c) => sel.includes(c.id)), meld = chosen.length >= 3 ? R.tryMeld(chosen) : null;
      const stuck = (V.mustUse && V.hand.some((c) => c.id === V.mustUse)) || (!V.opened[V.me] && V.laid > 0 && V.laid < 40);
      const bw = Math.min(70, Math.floor((W - 62) / 3));
      const ids = chosen.map((c) => c.id), all = chosen.length >= V.hand.length;
      const ends = meld?.kind === 'run' ? ['low', 'high'].map((end) => ({ end, rank: R.tryMeld(chosen, end).slots.find((q) => q.card.joker)?.rank })) : [];
      if (!all && ends.length && ends[0].rank !== ends[1].rank) {
        const half = Math.floor((bw - 2) / 2);
        ends.forEach((e, i) => btn(4 + i * (half + 2), y, half, 22, `J=${R.rankGlyph({ deckKind: 'french', rank: e.rank === 14 ? 1 : e.rank }, prefs.lang)}`, () => act({ k: 'meld', ids, end: e.end }), { bg: '#1d7a3a' }));
      } else btn(4, y, bw, 22, meld ? `${s('lay')} ${R.meldPoints(meld)}` : s('lay'), () => act({ k: 'meld', ids }), { off: !meld || all, bg: '#1d7a3a' });
      btn(8 + bw, y, bw, 22, s('discard'), () => act({ k: 'discard', card: chosen[0].id }), { off: chosen.length !== 1 || !!stuck, bg: '#8a1f3d' });
      const back_ = !V.dirty && V.mustUse && V.hand.some((c) => c.id === V.mustUse);
      btn(12 + bw * 2, y, bw, 22, back_ ? s('putback') : s('undo'), () => act({ k: back_ ? 'putback' : 'undo' }), { off: !back_ && !V.dirty, bg: '#241658' });
      hintB();
      return;
    }
    const c = V.hand.find((k) => k.id === sel[0]);
    if (!c) { T(x, s('yourTurn'), 8, y + 8, '#ffd34d'); hintB(); return; }
    if (V.game === 'scopa') {
      const opts = R.captureOptions(c.rank, V.table);
      if (opts.length > 1) {
        const per = opts.length > 4 ? 3 : opts.length, rows = Math.ceil(opts.length / per);
        const bw = Math.min(64, Math.floor((W - 56) / per) - 3);
        if (rows > 1) box(0, y - (rows - 1) * 25 - 4, W, (rows - 1) * 25 + 4, '#140b3aee');
        opts.forEach((o, i) => btn(4 + (i % per) * (bw + 3), y - (rows - 1 - (i / per | 0)) * 25, bw, 22, o.map((k) => R.rankGlyph(k, prefs.lang)).join('+'), () => act({ k: 'play', card: c.id, take: o.map((k) => k.id) }), { bg: '#1d7a3a' }));
      } else btn(4, y, 110, 22, opts.length ? `${s('take')} ${opts[0].map((k) => R.rankGlyph(k, prefs.lang)).join('+')}` : s('drop'), play, { bg: opts.length ? '#1d7a3a' : '#8a1f3d' });
    } else btn(4, y, 110, 22, s('play'), play, { bg: '#1d7a3a' });
    btn(W - 48, y, 44, 22, 'X', () => { sel = []; }, { bg: '#333' });
  }

  function table(t) {
    if (!V) return;
    room(t);
    const L = layout();
    top(); opponents(L);
    felt(6, L.feltY, W - 12, L.feltH);
    if (V.game === 'scopa') scopaFelt(L); else if (V.game === 'briscola') briscolaFelt(L); else scalaFelt(L);
    bar(L); hand(L);
    T(x, V.n && hot ? nameOf(V.me) : '', 4, H - 9, '#667');
    /* the last move, big enough to follow */
    const picking = V.game === 'scopa' && sel.length && V.turn === V.me && R.captureOptions(V.hand.find((k) => k.id === sel[0])?.rank, V.table).length > 4;
    const msg = picking ? '' : toast && now < toast.until ? toast.msg : describe(V.ev);
    if (msg && !(V.game === 'briscola' && V.phase === 'call' && V.caller === V.me)) T(x, msg.slice(0, Math.floor((W - 16) / 6)), W / 2, L.barY - 7, toast && now < toast.until ? '#ff9a9a' : '#cfe8ff', 1, 1);
    if (shown && now < holdUntil && shown.took?.length) {
      const list = [shown.card, ...shown.took], step = Math.min(37, (W - 40) / list.length), w = step * (list.length - 1) + 34, y = L.feltY + L.feltH / 2 - 36;
      panel(W / 2 - w / 2 - 6, y - 4, w + 12, 74);
      list.forEach((c, i) => card(W / 2 - w / 2 + i * step, y, c, { glow: i === 0 }));
      T(x, shown.scopa ? 'SCOPA!' : nameOf(shown.seat), W / 2, y + 58, shown.scopa ? '#ffd34d' : '#fff', 1, 1);
    }
    if (shown?.scopa && now < holdUntil) shadow('SCOPA!', W / 2, L.feltY + 6, (t / 120 | 0) % 2 ? '#ffd34d' : '#ff5ca8', 4);
    if (quip && now < quip.until) {
      const lines = wrap(quip.msg, 22), w = Math.max(...lines.map((l) => l.length)) * 6 + 8;
      box(W / 2 - w / 2, L.feltY + 2, w, lines.length * 9 + 14, '#fff');
      T(x, nameOf(quip.seat), W / 2, L.feltY + 5, '#8a1f3d', 1, 1);
      lines.forEach((l, i) => T(x, l, W / 2, L.feltY + 14 + i * 9, '#14062a', 1, 1));
    }
  }

  function cover(t) {
    room(t);
    const who = core.seats[coverSeat];
    shadow(s('pass'), W / 2, H * 0.2, '#fff', 1);
    shadow(who.human === 0 ? s('p1') : s('p2'), W / 2, H * 0.2 + 16, '#ffd34d', 2);
    bust(x, who.name, W / 2 - 30, H * 0.36, 5);
    wrap(s('ready'), Math.floor((W - 20) / 6)).forEach((l, i) => T(x, l, W / 2, H * 0.36 + 70 + i * 10, '#9ff', 1, 1));
    btn(W / 2 - 60, H - 52, 120, 28, "OK", () => { viewer = coverSeat; V = core.view(viewer); sel = []; screen = 'table'; holdUntil = now; sfx.tick(); }, { bg: '#1d7a3a' });
  }

  function menu(t) {
    table(t);
    btns = [];
    box(0, 0, W, H, '#05030dcc');
    const bx = W / 2 - 80;
    let y = H / 2 - 66;
    shadow(s('menu'), W / 2, y - 22, '#ffd34d', 2);
    const item = (label, fn, o) => { btn(bx, y, 160, 24, label, () => { sfx.tick(); fn(); }, o); y += 32; };
    item(s('resume'), () => { screen = 'table'; }, { bg: '#1d7a3a' });
    item(s('rules'), () => { back = 'menu'; prefs.game = V.game; screen = 'rules'; });
    item(`${s('sound')} ${prefs.sound ? s('on') : s('off')}`, () => { prefs.sound = !prefs.sound; save(); });
    item(s('quit'), quit, { bg: '#8a1f3d' });
  }

  function result(t) {
    if (!V) return;
    room(t);
    const match = V.matchOver;
    shadow(match ? headline() : s('hand'), W / 2, 12, match && !cheer() ? '#ff6b6b' : '#ffd34d', 2);
    if (match && cheer()) for (let i = 0; i < 40; i++) box((i * 47 + t / 30) % W, (i * 31 + t / (14 + i % 5)) % H, 3, 3, ['#ffd34d', '#ff5ca8', '#4de3ff', '#7dff8a'][i % 4]);
    let y = 40;
    const rows = [], heads = [];
    if (V.game === 'scopa') {
      const sides = V.breakdown.sides;
      const team = (ids) => {
        if (!hot) return ids.includes(V.me) ? s('you') : s('them');
        const in_ = ids.filter((i) => !V.players[i].bot).map((i) => V.players[i].name);
        return in_.join('+') || s('them');
      };
      sides.forEach((q) => heads.push(q.ids.length > 1 ? team(q.ids) : nameOf(q.ids[0])));
      rows.push([s('cards'), sides.map((q) => q.cards)], [s('coins'), sides.map((q) => q.denari)], [s('prim'), sides.map((q) => q.primiera ?? '-')], [s('bello'), sides.map((q) => (q.settebello ? '*' : ''))], [s('scope'), sides.map((q) => q.scope)], [s('gained'), sides.map((q) => '+' + q.gained)], [s('total'), V.scores]);
    } else {
      V.players.forEach((_, i) => heads.push(nameOf(i)));
      if (V.game === 'briscola') rows.push([s('pts'), V.points], [s('hands'), V.vp]);
      else rows.push([s('pen'), V.penalties.map((p) => '+' + p)], [s('total'), V.scores]);
    }
    const lw = 62, cw = Math.floor((W - 16 - lw) / heads.length), per = Math.max(2, Math.floor(cw / 6));
    panel(8, y - 4, W - 16, rows.length * 14 + 22);
    heads.forEach((h, i) => T(x, h.slice(0, per), 8 + lw + i * cw + cw / 2, y, '#ff9ec4', 1, 1));
    y += 14;
    rows.forEach(([label, vals], r) => {
      T(x, label.slice(0, 10), 12, y + r * 14, '#9ff');
      vals.forEach((v, i) => T(x, String(v), 8 + lw + i * cw + cw / 2, y + r * 14, '#fff', 1, 1));
    });
    y += rows.length * 14 + 14;
    if (V.game === 'scala40' && V.winner === null) T(x, s('blocked'), W / 2, y, '#ffd34d', 1, 1);
    else if (V.game === 'scala40') T(x, `${nameOf(V.winner)} - ${s('goesOut')}`, W / 2, y, '#ffd34d', 1, 1);
    const who = V.players.findIndex((p) => p.bot);
    if (who >= 0 && H - y > 110) bust(x, V.players[who].name, W / 2 - 18, y + 16, 3);
    if (net && !net.host) wrap(s('hostNext'), Math.floor((W - 20) / 6)).forEach((l, i) => T(x, l, W / 2, H - 62 + i * 10, '#fff', 1, 1));
    else btn(W / 2 - 75, H - 62, 150, 24, match ? s('again') : s('next'), () => { sfx.coin(); nextHand(); }, { bg: '#1d7a3a' });
    btn(W / 2 - 75, H - 32, 150, 22, s('quit'), quit, { bg: '#333' });
  }

  const SCREENS = { learn, splash, story, title, rules, setup, resume: resumeScreen, wait: waitScreen, table, cover, menu, result };
  function draw(t) {
    btns = [];
    now = t;
    (SCREENS[screen] || title)(t);
    if (screen === 'title' && toast && t < toast.until) { box(0, H - 14, W, 14, '#8a1f3d'); T(x, toast.msg, W / 2, H - 11, '#fff', 1, 1); }
  }

  /* ---------- size, input, loop ---------- */
  function fit() {
    const vw = innerWidth, vh = innerHeight, ratio = vw / vh;
    if (ratio < 1) { W = 240; H = Math.round(Math.min(520, Math.max(400, W / ratio))); }
    else { H = 270; W = Math.round(Math.min(600, Math.max(360, H * ratio))); }
    cv.width = W * 2; cv.height = H * 2; x.setTransform(2, 0, 0, 2, 0, 0); x.imageSmoothingEnabled = false;
    const k = Math.min(vw / W, vh / H);
    cv.style.width = Math.floor(W * k) + 'px'; cv.style.height = Math.floor(H * k) + 'px';
  }
  addEventListener('resize', fit);
  fit();
  const press = (i) => { const b = btns[i]; if (b) { btns = []; b.fn(); } };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); kb = false; wake();
    const r = cv.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height;
    for (let i = btns.length - 1; i >= 0; i--) { const b = btns[i]; if (px >= b.a && px <= b.a + b.w && py >= b.b && py <= b.b + b.h) { press(i); break; } }
  });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    wake();
    if (k === 'm') { prefs.sound = !prefs.sound; save(); }
    else if (k === 'escape' || k === 'p') {
      if (screen === 'table') screen = 'menu';
      else if (screen === 'menu') screen = 'table';
      else if (screen === 'rules') screen = back;
      else if (screen === 'learn') screen = lesson.back;
      else if (screen === 'setup') { if (net) toTitle(); else screen = 'title'; }
    } else if (k === 'h' && screen === 'table') hint();
    else if (/^[1-9]$/.test(k) && screen === 'table' && V && V.turn === V.me && now >= holdUntil) { const c = V.hand[+k - 1]; if (c) pickCard(c); }
    else if (k.startsWith('arrow')) { e.preventDefault(); if (kb && btns.length) focus = (focus + (k === 'arrowup' || k === 'arrowleft' ? -1 : 1) + btns.length) % btns.length; kb = true; }
    else if (k === 'enter' || k === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (screen === 'splash') enter();
      else if (!kb) { kb = true; focus = 0; } else press(Math.min(focus, btns.length - 1));
    }
  });
  function loop(t) {
    now = t;
    tick(); guestTick();
    draw(t);
    if (focus >= btns.length) focus = 0;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  /* for the tests: what is on screen, without touching it */
  window.tavState = () => ({ screen, V, W, H, btns: btns.map((b) => [b.a, b.b, b.w, b.h]), holdUntil, now });
})();
