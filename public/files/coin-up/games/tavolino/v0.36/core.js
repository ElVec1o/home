/* One table of Tavolino: who sits where, whose turn it is, what each seat may see. No drawing here.
   The same object drives one player, two on one device, and the host of two devices. */
window.TavCore = (() => {
  const R = window.Salon;
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const ORDER = ['denari', 'coppe', 'spade', 'bastoni', 'hearts', 'diamonds', 'clubs', 'spades', 'joker'];
  const sorted = (cards) => cards.slice().sort((a, b) => ORDER.indexOf(a.suit) - ORDER.indexOf(b.suit) || a.rank - b.rank);

  /* two humans: rivals side by side, or partners across a table of four */
  function seating(cfg) {
    const bots = R.CAST.slice(0, cfg.bots).map((c) => ({ name: c.name, city: c.city, bot: true }));
    const seats = [{ name: 'P1', human: 0 }];
    const second = { name: 'P2', human: 1 };
    if (cfg.humans === 2 && cfg.partner && cfg.bots === 2) return [seats[0], bots[0], second, bots[1]];
    if (cfg.humans === 2) seats.push(second);
    return seats.concat(bots);
  }

  function create(cfg) {
    const seats = seating(cfg), n = seats.length;
    const T = { cfg, seats, n, handNo: 1, st: null, carry: null, seq: 0, ev: null, matchOver: false };
    const scala = cfg.game === 'scala40', scopa = cfg.game === 'scopa';

    function deal() {
      const dealer = (n - 1 + T.handNo - 1) % n;
      if (scopa) T.st = R.createScopa(n, dealer, cfg.target || 11, Math.random, T.carry || undefined);
      else if (cfg.game === 'briscola') T.st = R.createBriscola(n, dealer, Math.random, T.carry || undefined, 2);
      else T.st = R.createScala(n, dealer, Math.random, T.carry || undefined);
      T.matchOver = false;
      T.quiet = 0;
      T.event({ k: 'deal', seat: dealer });
    }
    T.event = (ev) => { T.ev = { ...ev, seq: ++T.seq }; return T.ev; };

    T.actor = () => {
      const s = T.st;
      if (s.over) return null;
      if (cfg.game === 'briscola') return s.phase === 'call' ? s.caller : s.phase === 'play' ? s.turn : null;
      return s.turn;
    };

    /* after any move: Scala has no end of its own, so the match closes when someone passes 100 */
    function settle(ev) {
      const s = T.st;
      /* Scala can lock up (every meld full, one card each): after many turns with nothing laid, everyone counts their hand */
      if (scala) {
        const slots = s.melds.reduce((a, m) => a + m.slots.length, 0);
        if (slots !== T.slots) { T.slots = slots; T.quiet = 0; } else if (ev.k === 'discard' || ev.k === 'turn') T.quiet++;
        if (!s.over && T.quiet >= 30 * n) {
          s.over = true; s.phase = 'done'; s.winner = null; ev.blocked = true;
          s.handPenalties = s.players.map((p) => p.hand.reduce((a, c) => a + R.handPenalty(c), 0));
          s.handPenalties.forEach((v, i) => { s.scores[i] += v; });
        }
      }
      if (s.over) {
        if (scopa) T.matchOver = s.matchOver;
        else if (scala) T.matchOver = s.scores.some((v) => v > 100);
        else T.matchOver = s.matchOver;
        ev.over = true;
      }
      return T.event(ev);
    }

    /* a move by one seat; null if it is not allowed */
    T.apply = (seat, a) => {
      const s = T.st;
      if (!a || T.actor() !== seat) return null;
      const mine = s.players[seat];
      const find = (id) => mine.hand.find((c) => c.id === id);
      let next, ev = { k: a.k, seat };
      if (scopa) {
        if (a.k !== 'play') return null;
        const card = find(a.card);
        const took = card && a.take ? s.table.filter((c) => a.take.includes(c.id)) : [];
        next = R.applyScopa(s, seat, a.card, a.take || null);
        if (next === s) return null;
        ev = { ...ev, card, took, scopa: next.justScopa };
      } else if (cfg.game === 'briscola') {
        if (a.k === 'call') {
          next = R.applyCall(s, a.suit, a.rank);
          if (next === s) return null;
          ev = { ...ev, trump: a.suit, suit: a.suit, rank: a.rank };
        } else if (a.k === 'play') {
          const card = find(a.card);
          next = R.applyBriscola(s, seat, a.card);
          if (next === s) return null;
          ev.card = card;
          if (s.trick.length + 1 === n) ev.trick = { plays: [...s.trick, { player: seat, card }], winner: next.lastWinner, pts: next.trickPoints };
        } else return null;
      } else {
        if (a.k === 'draw') next = R.drawScala(s, seat, a.from === 'discard' ? 'discard' : 'stock');
        else if (a.k === 'meld') next = Array.isArray(a.ids) ? R.meldScala(s, seat, a.ids, a.end) : s;
        else if (a.k === 'layoff') next = R.layoffScala(s, seat, a.card, a.meld, a.end);
        else if (a.k === 'swap') next = R.swapScala(s, seat, a.card, a.meld);
        else if (a.k === 'discard') next = R.discardScala(s, seat, a.card);
        else if (a.k === 'undo') next = R.undoScala(s, seat);
        else if (a.k === 'putback') next = R.putBackScala(s, seat);
        else return null;
        if (next === s) return null;
        if (a.k === 'discard') ev.card = find(a.card);
        if (a.k === 'draw' && a.from === 'discard') ev.card = s.discard[s.discard.length - 1];
      }
      T.st = next;
      return settle(ev);
    };

    T.botStep = () => {
      const seat = T.actor();
      if (seat === null || !seats[seat].bot) return null;
      const s = T.st, d = cfg.difficulty;
      if (scopa) {
        const mv = R.chooseScopa(s, seat, d, Math.random);
        return T.apply(seat, { k: 'play', card: mv.cardId, take: mv.take });
      }
      if (cfg.game === 'briscola') {
        if (s.phase === 'call') { const c = R.chooseCall(s, Math.random); return T.apply(seat, { k: 'call', ...c }); }
        return T.apply(seat, { k: 'play', card: R.chooseBriscola(s, seat, d, Math.random).id });
      }
      let next = R.aiScalaTurn(s, seat, d, Math.random);
      /* a turn must end: if the plan stalls, take it back, draw from the stock and throw one card */
      if (!next.over && next.turn === seat) {
        if (next.phase === 'play') next = next.players[seat].hand.some((c) => c.id === next.mustUse) ? R.putBackScala(next, seat) : R.undoScala(next, seat);
        if (next.phase === 'draw') next = R.drawScala(next, seat, 'stock');
        for (const c of next.players[seat].hand) {
          const after = R.discardScala(next, seat, c.id);
          if (after !== next) { next = after; break; }
        }
      }
      const laid = next.melds.reduce((a, m) => a + m.slots.length, 0) - s.melds.reduce((a, m) => a + m.slots.length, 0);
      const card = next.discard[next.discard.length - 1];
      T.st = next;
      return settle({ k: 'turn', seat, card, laid });
    };

    T.nextHand = () => {
      if (!T.st.over) return;
      if (T.matchOver) { T.handNo = 1; T.carry = null; }
      else { T.handNo++; T.carry = (cfg.game === 'briscola' ? T.st.vp : T.st.scores).slice(); }
      deal();
    };

    /* did this seat win the match, or the hand just finished? */
    T.won = (seat) => {
      const s = T.st;
      if (scopa) { const side = R.sideOf(seat, n); return s.scores[side] === Math.max(...s.scores); }
      if (scala) return s.scores[seat] === Math.min(...s.scores);
      if (n === 4) return s.vp[seat % 2] === Math.max(...s.vp);
      return s.vp[seat] === Math.max(...s.vp);
    };

    /* everything one seat is allowed to know, and nothing more */
    T.view = (me) => {
      const s = T.st;
      const v = {
        game: cfg.game, n, me, handNo: T.handNo, turn: T.actor(), over: s.over, matchOver: T.matchOver,
        players: seats.map((p) => ({ name: p.name, city: p.city || '', bot: !!p.bot })),
        hand: sorted(s.players[me].hand),
        counts: s.players.map((p) => p.hand.length),
        ev: T.ev,
        won: s.over && T.matchOver ? T.won(me) : null,
        winners: s.over && T.matchOver ? seats.map((_, i) => i).filter((i) => T.won(i)) : [],
      };
      if (scopa) {
        Object.assign(v, {
          table: s.table, deck: s.deck.length, scores: s.scores, target: s.target,
          pile: (() => { const mine = s.players.filter((_, i) => R.sideOf(i, n) === R.sideOf(me, n)), c = mine.flatMap((p) => p.captured); return { cards: c.length, coins: c.filter((k) => k.suit === 'denari').length, bello: c.some(R.isSettebello), sevens: c.filter((k) => k.rank === 7).length, scope: mine.reduce((a, p) => a + p.scope, 0) }; })(),
          taken: s.players.map((p) => p.captured.length), scope: s.players.map((p) => p.scope), breakdown: s.over ? s.breakdown : null,
        });
      } else if (cfg.game === 'briscola') {
        const inDeck = s.trumpCard && s.deck.some((c) => c.id === s.trumpCard.id);
        const known = s.revealed || s.partner === me;
        Object.assign(v, {
          trick: s.trick, deck: s.deck.length, trumpSuit: s.trumpSuit, trumpCard: inDeck ? s.trumpCard : null,
          phase: s.phase, mode: s.mode, mustFollow: s.mustFollow, call: s.call, caller: s.caller,
          partner: s.mode === 'chiamata' && known ? s.partner : null,
          vp: s.vp, points: s.players.map((p) => R.briscolaPoints(p.won)),
        });
      } else {
        Object.assign(v, {
          phase: s.phase, stock: s.stock.length, discardTop: s.discard[s.discard.length - 1] || null, discardCount: s.discard.length,
          melds: s.melds, opened: s.players.map((p) => p.opened), scores: s.scores, penalties: s.handPenalties, winner: s.winner,
          takeOk: s.turn === me && s.takeOk, laid: s.turn === me ? s.laidPoints : 0, mustUse: s.turn === me ? s.mustUse : null,
          canUndo: s.turn === me && !!s.checkpoint,
          dirty: s.turn === me && !!s.checkpoint && JSON.stringify([s.melds, s.players[me].hand.map((c) => c.id).sort()]) !== JSON.stringify([s.checkpoint.melds, s.checkpoint.hand.map((c) => c.id).sort()]),
        });
      }
      return clone(v);
    };

    /* everything needed to pick the match up again after a reload or a dropped link */
    T.dump = () => clone({ cfg, handNo: T.handNo, st: T.st, carry: T.carry, seq: T.seq, ev: T.ev, matchOver: T.matchOver, quiet: T.quiet, slots: T.slots });

    deal();
    return T;
  }

  function restore(d) {
    const { cfg, st } = d;
    if (!['scopa', 'briscola', 'scala40'].includes(cfg.game) || ![1, 2].includes(cfg.humans) || ![0, 1, 2, 3, 4].includes(cfg.bots)) throw new Error('bad save');
    const T = create(cfg);
    if (st.players.length !== T.n || !st.players.every((p) => Array.isArray(p.hand))) throw new Error('bad save');
    for (const k of ['handNo', 'st', 'carry', 'seq', 'ev', 'matchOver', 'quiet', 'slots']) T[k] = d[k];
    for (let i = 0; i < T.n; i++) T.view(i);
    return T;
  }

  return { create, restore, sorted };
})();
