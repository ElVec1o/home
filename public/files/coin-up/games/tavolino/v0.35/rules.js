/* Scopa, Briscola and Scala 40: the rules and the opponents of Tavolino. No drawing here. */
window.Salon = (() => {

/* ---- model ---- */
const ITALIAN_SUITS                = ["denari", "coppe", "spade", "bastoni"];
const FRENCH_SUITS               = ["hearts", "diamonds", "clubs", "spades"];

const TEMPLATES               = ["napoletane", "piacentine", "siciliane", "francesi"];

const CAST = [
  { name: "Lucia", city: "Napoli" },
  { name: "Marco", city: "Bologna" },
  { name: "Giulia", city: "Firenze" },
  { name: "Enzo", city: "Bari" },
]         ;

function makeRng(seed        )               {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle   (list              , rng               = Math.random)      {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i] ;
    a[i] = a[j] ;
    a[j] = tmp;
  }
  return a;
}

function italianDeck()         {
  const cards         = [];
  for (const suit of ITALIAN_SUITS) {
    for (let rank = 1; rank <= 10; rank++) {
      cards.push({ id: `it-${suit}-${rank}`, deckKind: "italian", suit, rank });
    }
  }
  return cards;
}

function scalaDeck()         {
  const cards         = [];
  for (let copy = 0; copy < 2; copy++) {
    for (const suit of FRENCH_SUITS) {
      for (let rank = 1; rank <= 13; rank++) {
        cards.push({
          id: `fr-${suit}-${rank}-${copy}`,
          deckKind: "french",
          suit,
          rank,
          copy,
        });
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    cards.push({
      id: `joker-${i}`,
      deckKind: "french",
      suit: "joker",
      rank: 0,
      joker: true,
      copy: i,
    });
  }
  return cards;
}

function nextSeat(i        , n        )         {
  return (i + 1) % n;
}

function rankGlyph(card      , lang      )         {
  if (card.joker) return lang === "it" ? "Jy" : "Jk";
  if (card.deckKind === "italian") {
    if (card.rank === 1) return "A";
    if (card.rank === 8) return lang === "it" ? "F" : "J";
    if (card.rank === 9) return lang === "it" ? "C" : "H";
    if (card.rank === 10) return lang === "it" ? "R" : "K";
    return String(card.rank);
  }
  if (card.rank === 1) return "A";
  if (card.rank === 11) return "J";
  if (card.rank === 12) return "Q";
  if (card.rank === 13) return "K";
  return String(card.rank);
}

function suitName(suit      , lang      )         {
  const names                                           = {
    denari: { en: "Coins", it: "Denari" },
    coppe: { en: "Cups", it: "Coppe" },
    spade: { en: "Swords", it: "Spade" },
    bastoni: { en: "Batons", it: "Bastoni" },
    hearts: { en: "Hearts", it: "Cuori" },
    diamonds: { en: "Diamonds", it: "Quadri" },
    clubs: { en: "Clubs", it: "Fiori" },
    spades: { en: "Spades", it: "Picche" },
    joker: { en: "Joker", it: "Jolly" },
  };
  return names[suit][lang];
}

function rankName(card      , lang      )         {
  if (card.joker) return lang === "it" ? "Jolly" : "Joker";
  if (card.deckKind === "italian") {
    const it = ["", "Asso", "2", "3", "4", "5", "6", "7", "Fante", "Cavallo", "Re"];
    const en = ["", "Ace", "2", "3", "4", "5", "6", "7", "Jack", "Horse", "King"];
    return (lang === "it" ? it : en)[card.rank] ?? String(card.rank);
  }
  const it = ["", "Asso", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Fante", "Donna", "Re"];
  const en = ["", "Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Jack", "Queen", "King"];
  return (lang === "it" ? it : en)[card.rank] ?? String(card.rank);
}

function cardName(card      , lang      )         {
  if (card.joker) return rankName(card, lang);
  return `${rankName(card, lang)} ${lang === "it" ? "di" : "of"} ${suitName(card.suit, lang)}`;
}

function isSettebello(card      )          {
  return card.deckKind === "italian" && card.suit === "denari" && card.rank === 7;
}

function sideOf(index        , count        )         {
  return count === 4 ? index % 2 : index;
}

function bitCount(mask        )         {
  let n = 0;
  let m = mask;
  while (m) {
    n += m & 1;
    m >>>= 1;
  }
  return n;
}

/* ---- briscola ---- */
const STRENGTH                         = { 1: 9, 3: 8, 10: 7, 9: 6, 8: 5, 7: 4, 6: 3, 5: 2, 4: 1, 2: 0 };
const POINTS                         = { 1: 11, 3: 10, 10: 4, 9: 3, 8: 2 };

function briscolaPoints(cards        )         {
  return cards.reduce((a, c) => a + (POINTS[c.rank] ?? 0), 0);
}

function briscolaStrength(rank        )         {
  return STRENGTH[rank] ?? 0;
}

function dealAll(deck        , n        , each        , dealer        )                 {
  const players                 = Array.from({ length: n }, () => ({ hand: [], won: [] }));
  const start = nextSeat(dealer, n);
  for (let r = 0; r < each; r++) {
    for (let k = 0; k < n; k++) {
      const c = deck.pop();
      if (c) players[(start + k) % n] .hand.push(c);
    }
  }
  return players;
}

function createBriscola(
  n        ,
  dealer        ,
  rng              ,
  carry           ,
  target = 2,
)                {
  const deck = shuffle(italianDeck(), rng);
  let players                ;
  let rest         = [];
  let trumpCard              = null;
  let trumpSuit              = "denari";
  let mustFollow = false;
  let mode                        = "pair";
  let phase                         = "play";

  if (n === 2 || n === 4) {
    players = dealAll(deck, n, 3, dealer);
    rest = deck;
    trumpCard = rest[0] ?? null;
    trumpSuit = (trumpCard?.suit               ) ?? "denari";
    mustFollow = false;
    mode = "pair";
  } else if (n === 3) {
    /* one two leaves the pack: 39 cards, three each, and a draw pile that comes out even */
    rest = deck.filter((c) => !(c.suit === "bastoni" && c.rank === 2));
    players = dealAll(rest, 3, 3, dealer);
    trumpCard = rest[0] ?? null;
    trumpSuit = (trumpCard?.suit               ) ?? "denari";
    mode = "tre";
    mustFollow = false;
  } else {
    players = dealAll(deck, n, 8, dealer);
    mode = "chiamata";
    phase = "call";
    mustFollow = false;
    trumpSuit = "denari";
  }

  return {
    players,
    deck: rest,
    trumpSuit,
    trumpCard,
    trick: [],
    turn: nextSeat(dealer, n),
    dealer,
    mustFollow,
    mode,
    phase,
    call: null,
    caller: dealer,
    partner: null,
    revealed: mode !== "chiamata",
    vp: carry ? carry.slice() : Array.from({ length: n }, () => 0),
    target,
    over: false,
    matchOver: false,
    trickPoints: 0,
    lastWinner: null,
  };
}

function legalBriscola(state               , player        )         {
  const hand = state.players[player]?.hand ?? [];
  if (!state.mustFollow || state.trick.length === 0) return hand.slice();
  const led = state.trick[0] .card.suit;
  const follow = hand.filter((c) => c.suit === led);
  return follow.length ? follow : hand.slice();
}

function beats(card      , other      , led        , trump        )          {
  const cT = card.suit === trump;
  const oT = other.suit === trump;
  if (cT && !oT) return true;
  if (!cT && oT) return false;
  if (cT && oT) return briscolaStrength(card.rank) > briscolaStrength(other.rank);
  if (card.suit === led && other.suit !== led) return true;
  if (card.suit !== led && other.suit === led) return false;
  if (card.suit === other.suit) return briscolaStrength(card.rank) > briscolaStrength(other.rank);
  return false;
}

function trickWinner(trick                                  , trump        )         {
  let best = trick[0] ;
  for (const play of trick.slice(1)) {
    if (beats(play.card, best.card, trick[0] .card.suit, trump)) best = play;
  }
  return best.player;
}

function partnerOf(state               , player        )                {
  const n = state.players.length;
  if (n === 4) return (player + 2) % 4;
  if (state.mode === "chiamata" && state.partner != null && state.revealed) {
    if (player === state.caller) return state.partner;
    if (player === state.partner) return state.caller;
  }
  if (state.mode === "chiamata" && state.partner != null && !state.revealed) {
    if (player === state.partner) return state.caller;
  }
  return null;
}

function sameSide(state               , a        , b        )          {
  if (a === b) return true;
  return partnerOf(state, a) === b;
}

function applyCall(input               , suit             , rank        )                {
  const state = structuredClone(input);
  if (state.phase !== "call") return input;
  const callerHand = state.players[state.caller]?.hand ?? [];
  if (callerHand.some((c) => c.suit === suit && c.rank === rank)) return input;
  const holder = state.players.findIndex((p) => p.hand.some((c) => c.suit === suit && c.rank === rank));
  if (holder < 0) return input;
  state.trumpSuit = suit;
  state.trumpCard = null;
  state.call = { rank, suit };
  state.partner = holder;
  state.revealed = false;
  state.phase = "play";
  state.turn = nextSeat(state.dealer, state.players.length);
  return state;
}

function award(state               )       {
  const n = state.players.length;
  const pts = state.players.map((p) => briscolaPoints(p.won));
  const winners           = [];
  if (n === 2) {
    if ((pts[0] ?? 0) > 60) winners.push(0);
    else if ((pts[1] ?? 0) > 60) winners.push(1);
  } else if (n === 4) {
    const a = (pts[0] ?? 0) + (pts[2] ?? 0);
    const b = (pts[1] ?? 0) + (pts[3] ?? 0);
    if (a > 60) winners.push(0, 2);
    else if (b > 60) winners.push(1, 3);
  } else if (n === 3) {
    const top = Math.max(...pts);
    const idx = pts.map((p, i) => (p === top ? i : -1)).filter((i) => i >= 0);
    if (idx.length === 1) winners.push(idx[0] );
  } else {
    const caller = state.caller;
    const partner = state.partner ?? caller;
    const side = new Set([caller, partner]);
    let us = 0;
    let them = 0;
    pts.forEach((p, i) => {
      if (side.has(i)) us += p;
      else them += p;
    });
    if (us > 60) winners.push(...side);
    else if (them > 60) {
      for (let i = 0; i < n; i++) if (!side.has(i)) winners.push(i);
    }
  }
  for (const w of winners) state.vp[w] = (state.vp[w] ?? 0) + 1;
  state.over = true;
  state.phase = "done";
  state.matchOver = state.vp.some((v) => v >= state.target);
}

function applyBriscola(input               , player        , cardId        )                {
  const state = structuredClone(input);
  state.trickPoints = 0;
  if (state.phase !== "play" || state.turn !== player) return input;
  const seat = state.players[player];
  if (!seat) return input;
  const legal = legalBriscola(state, player);
  const card = seat.hand.find((c) => c.id === cardId);
  if (!card || !legal.some((c) => c.id === cardId)) return input;
  seat.hand = seat.hand.filter((c) => c.id !== cardId);
  state.trick.push({ player, card });
  if (
    state.mode === "chiamata" &&
    state.call &&
    card.suit === state.call.suit &&
    card.rank === state.call.rank
  ) {
    state.revealed = true;
  }
  const n = state.players.length;
  if (state.trick.length < n) {
    state.turn = nextSeat(player, n);
    return state;
  }
  const winner = trickWinner(state.trick, state.trumpSuit);
  const won = state.trick.map((t) => t.card);
  state.players[winner] .won.push(...won);
  state.trickPoints = briscolaPoints(won);
  state.lastWinner = winner;
  state.trick = [];
  if (state.deck.length) {
    for (let k = 0; k < n && state.deck.length; k++) {
      const c = state.deck.pop();
      if (c) state.players[(winner + k) % n] .hand.push(c);
    }
  }
  if (state.players.every((p) => p.hand.length === 0)) award(state);
  else {
    state.turn = winner;
  }
  return state;
}

function cardCost(card      , trump        )         {
  const pts = POINTS[card.rank] ?? 0;
  return pts * 3 + briscolaStrength(card.rank) * 0.7 + (card.suit === trump ? 3.4 : 0);
}

function heuristic(state               , player        , card      )         {
  const trick = [...state.trick, { player, card }];
  const winner = trickWinner(trick, state.trumpSuit);
  const pts = briscolaPoints(trick.map((t) => t.card));
  const last = trick.length === state.players.length;
  const friendly = sameSide(state, player, winner);
  const cost = cardCost(card, state.trumpSuit);
  if (last) {
    return friendly ? pts * 6 - cost * 0.25 : -pts * 6 - cost * 0.4;
  }
  if (friendly && winner !== player) return 1.4 + pts * 0.3 - cost * 0.55;
  if (friendly && winner === player) return pts * 1.5 - cost * 0.8;
  if (winner === player) return pts * 3.2 - cost * 0.65;
  return -cost;
}

function searchBest(state               , player        )              {
  if (state.players.length !== 2 || state.deck.length || state.phase !== "play") return null;
  const legal = legalBriscola(state, player);
  let bestCard = legal[0] ?? null;
  let best = -Infinity;
  for (const card of legal) {
    const next = applyBriscola(state, player, card.id);
    const val = minimax(next, player, -Infinity, Infinity);
    if (val > best) {
      best = val;
      bestCard = card;
    }
  }
  return bestCard;
}

function minimax(state               , ai        , alpha        , beta        )         {
  if (state.over) {
    const mine = briscolaPoints(state.players[ai] .won);
    const opp = briscolaPoints(state.players[1 - ai] .won);
    return mine - opp + (mine > 60 ? 250 : opp > 60 ? -250 : 0);
  }
  const p = state.turn;
  const legal = legalBriscola(state, p);
  const maxing = p === ai;
  let best = maxing ? -Infinity : Infinity;
  const ordered = legal.slice().sort((a, b) => briscolaStrength(b.rank) - briscolaStrength(a.rank));
  for (const card of ordered) {
    const val = minimax(applyBriscola(state, p, card.id), ai, alpha, beta);
    if (maxing) {
      best = Math.max(best, val);
      alpha = Math.max(alpha, val);
    } else {
      best = Math.min(best, val);
      beta = Math.min(beta, val);
    }
    if (beta <= alpha) break;
  }
  return best;
}

function chooseBriscola(state               , player        , difficulty            , rng              )       {
  const legal = legalBriscola(state, player);
  if (difficulty !== "easy") {
    const exact = searchBest(state, player);
    if (exact && (difficulty === "sharp" || rng() < 0.85)) return exact;
  }
  if (difficulty === "easy") return legal[Math.floor(rng() * legal.length)] ;
  const noise = difficulty === "sharp" ? 0.2 : 1.3;
  const scored = legal.map((c) => ({ c, s: heuristic(state, player, c) + rng() * noise }));
  scored.sort((a, b) => b.s - a.s);
  if (difficulty === "normal") {
    const top = scored.filter((x) => x.s >= scored[0] .s - 0.8);
    return top[Math.floor(rng() * top.length)] .c;
  }
  return scored[0] .c;
}

function chooseCall(state               , rng              )             {
  const hand = state.players[state.caller]?.hand ?? [];
  const held = new Set(hand.map((c) => `${c.suit}:${c.rank}`));
  let best             = { suit: "coppe", rank: 1 };
  let bestS = -Infinity;
  /* the suit called is the trump: favour a long, rich one, and the highest card of it not in hand */
  for (const suit of ITALIAN_SUITS) {
    const own = hand.filter((c) => c.suit === suit);
    for (const rank of [1, 3, 10, 9, 8, 7]) {
      if (held.has(`${suit}:${rank}`)) continue;
      const s = own.length * 3 + briscolaPoints(own) * 0.15 + briscolaStrength(rank) * 0.9 + rng() * 0.4;
      if (s > bestS) {
        bestS = s;
        best = { suit, rank };
      }
    }
  }
  return best;
}

function teamLabelSide(state               , player        )         {
  if (state.players.length === 4) return sideOf(player, 4);
  if (state.mode === "chiamata" && state.partner != null) {
    if (player === state.caller || player === state.partner) return 0;
    return 1;
  }
  return player;
}

/* ---- scopa ---- */
const PRIMIERA                         = {
  1: 16,
  2: 12,
  3: 13,
  4: 14,
  5: 15,
  6: 18,
  7: 21,
  8: 10,
  9: 10,
  10: 10,
};

function emptyPlays(n        )              {
  return Array.from({ length: n }, () => ({ hand: [], captured: [], scope: 0 }));
}

function handSizeFor(n        )         {
  return n === 5 ? 2 : 3;
}

function dealInto(players             , deck        , table        , dealer        )       {
  const n = players.length;
  const hs = handSizeFor(n);
  const start = nextSeat(dealer, n);
  if (deck.length >= n * hs) {
    for (let r = 0; r < hs; r++) {
      for (let k = 0; k < n; k++) {
        const card = deck.pop();
        if (card) players[(start + k) % n] .hand.push(card);
      }
    }
    return;
  }
  while (deck.length >= n) {
    for (let k = 0; k < n; k++) {
      const card = deck.pop();
      if (card) players[(start + k) % n] .hand.push(card);
    }
  }
  while (deck.length) {
    const card = deck.pop();
    if (card) table.push(card);
  }
}

function createScopa(
  n        ,
  dealer        ,
  target        ,
  rng              ,
  carry           ,
)             {
  let deck = [];
  let table         = [];
  do {
    deck = shuffle(italianDeck(), rng);
    table = deck.splice(-4);
  } while (table.filter((c) => c.rank === 10).length >= 3);
  const players = emptyPlays(n);
  dealInto(players, deck, table, dealer);
  const sides = n === 4 ? 2 : n;
  return {
    players,
    table,
    deck,
    turn: nextSeat(dealer, n),
    dealer,
    scores: carry ? carry.slice() : Array.from({ length: sides }, () => 0),
    target,
    lastTaker: null,
    over: false,
    matchOver: false,
    breakdown: null,
    justScopa: false,
    handSize: handSizeFor(n),
  };
}

function captureOptions(rank        , table        )           {
  const singles = table.filter((c) => c.rank === rank);
  if (singles.length) return singles.map((c) => [c]);
  const n = table.length;
  if (n > 16) return [];
  const out           = [];
  const total = 1 << n;
  for (let mask = 1; mask < total; mask++) {
    if (bitCount(mask) < 2) continue;
    let sum = 0;
    const subset         = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        const c = table[i] ;
        sum += c.rank;
        subset.push(c);
      }
    }
    if (sum === rank) out.push(subset);
  }
  out.sort((a, b) => b.length - a.length || a[0] .id.localeCompare(b[0] .id));
  return out;
}

function allScopaMoves(state            , player        )              {
  const hand = state.players[player]?.hand ?? [];
  const moves              = [];
  for (const card of hand) {
    const opts = captureOptions(card.rank, state.table);
    if (opts.length === 0) moves.push({ cardId: card.id, take: null });
    else for (const o of opts) moves.push({ cardId: card.id, take: o.map((c) => c.id) });
  }
  return moves;
}

function primieraOf(cards        )                {
  const best                                  = {};
  for (const c of cards) {
    const v = PRIMIERA[c.rank] ?? 0;
    if (best[c.suit] == null || v > (best[c.suit] ?? 0)) best[c.suit] = v;
  }
  if (ITALIAN_SUITS.some((s) => best[s] == null)) return null;
  return ITALIAN_SUITS.reduce((a, s) => a + (best[s] ?? 0), 0);
}

function handsEmpty(players             )          {
  return players.every((p) => p.hand.length === 0);
}

function scoreScopa(state            )                 {
  const n = state.players.length;
  const sideIds             =
    n === 4
      ? [
          [0, 2],
          [1, 3],
        ]
      : state.players.map((_, i) => [i]);
  const sides = sideIds.map((ids) => {
    const cards = ids.flatMap((i) => state.players[i] .captured);
    return {
      ids,
      cards: cards.length,
      denari: cards.filter((c) => c.suit === "denari").length,
      primiera: primieraOf(cards),
      settebello: cards.some(isSettebello),
      scope: ids.reduce((a, i) => a + state.players[i] .scope, 0),
      gained: 0,
    };
  });
  const awards                           = [];

  const awardMax = (
    key                                 ,
    value                                              ,
  ) => {
    let best                = null;
    let winners           = [];
    sides.forEach((s, i) => {
      const v = value(s);
      if (v == null) return;
      if (best == null || v > best) {
        best = v;
        winners = [i];
      } else if (v === best) winners.push(i);
    });
    const side = winners.length === 1 ? winners[0]  : null;
    awards.push({ key, side, detail: best ?? 0 });
    if (side != null) sides[side] .gained += 1;
  };

  awardMax("cards", (s) => s.cards);
  awardMax("denari", (s) => s.denari);
  awardMax("primiera", (s) => s.primiera);
  const bello = sides.findIndex((s) => s.settebello);
  awards.push({ key: "settebello", side: bello >= 0 ? bello : null });
  if (bello >= 0) sides[bello] .gained += 1;
  sides.forEach((s) => {
    s.gained += s.scope;
  });
  awards.push({ key: "scope", side: null });
  return { sides, awards };
}

function finish(state            )       {
  if (state.lastTaker != null && state.table.length) {
    state.players[state.lastTaker] .captured.push(...state.table);
    state.table = [];
  }
  const breakdown = scoreScopa(state);
  state.breakdown = breakdown;
  breakdown.sides.forEach((s, i) => {
    state.scores[i] = (state.scores[i] ?? 0) + s.gained;
  });
  state.over = true;
  const top = Math.max(...state.scores);
  const leaders = state.scores.filter((s) => s === top).length;
  state.matchOver = top >= state.target && leaders === 1;
}

function applyScopa(input            , player        , cardId        , take                 )             {
  const state = structuredClone(input);
  state.justScopa = false;
  if (state.over || state.turn !== player) return input;
  const seat = state.players[player];
  if (!seat) return input;
  const idx = seat.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return input;
  const card = seat.hand[idx] ;
  const opts = captureOptions(card.rank, state.table);
  if (opts.length === 0) {
    if (take != null) return input;
    seat.hand.splice(idx, 1);
    state.table.push(card);
  } else {
    if (!take) return input;
    const key = [...take].sort().join(",");
    const match = opts.find((o) => [...o.map((c) => c.id)].sort().join(",") === key);
    if (!match) return input;
    seat.hand.splice(idx, 1);
    const takeSet = new Set(take);
    const won = state.table.filter((c) => takeSet.has(c.id));
    state.table = state.table.filter((c) => !takeSet.has(c.id));
    seat.captured.push(card, ...won);
    state.lastTaker = player;
    const more = state.players.some((p) => p.hand.length > 0) || state.deck.length > 0;
    if (state.table.length === 0 && more) {
      seat.scope += 1;
      state.justScopa = true;
    }
  }

  if (handsEmpty(state.players)) {
    if (state.deck.length > 0) {
      dealInto(state.players, state.deck, state.table, state.dealer);
      state.turn = nextSeat(player, state.players.length);
    } else finish(state);
  } else state.turn = nextSeat(player, state.players.length);
  return state;
}

function pileValue(cards        , scope        )         {
  let v = scope * 9;
  v += cards.length * 0.35;
  v += cards.filter((c) => c.suit === "denari").length * 1.35;
  if (cards.some(isSettebello)) v += 7;
  for (const s of ITALIAN_SUITS) {
    let best = 0;
    for (const c of cards) if (c.suit === s) best = Math.max(best, PRIMIERA[c.rank] ?? 0);
    v += best * 0.08;
  }
  return v;
}

function leaveDanger(table        )         {
  if (table.length === 0) return 0;
  if (table.length === 1) {
    const c = table[0] ;
    return 4.5 + (c.suit === "denari" ? 1.5 : 0) + (c.rank === 7 ? 2 : 0);
  }
  const sum = table.reduce((a, c) => a + c.rank, 0);
  if (sum <= 10 && table.length <= 4) return 3.2;
  return 0;
}

function scoreMove(state            , player        , move           )         {
  const next = applyScopa(state, player, move.cardId, move.take);
  const n = state.players.length;
  const mine = sideOf(player, n);
  if (next.over && next.breakdown) {
    const gained = next.breakdown.sides.map((s) => s.gained);
    const my = gained[mine] ?? 0;
    const opp = Math.max(...gained.filter((_, i) => i !== mine), 0);
    return (my - opp) * 20;
  }
  const myCards = next.players.filter((_, i) => sideOf(i, n) === mine).flatMap((p) => p.captured);
  const myScope = next.players.filter((_, i) => sideOf(i, n) === mine).reduce((a, p) => a + p.scope, 0);
  let oppV = 0;
  for (let s = 0; s < (n === 4 ? 2 : n); s++) {
    if (s === mine) continue;
    const cards = next.players.filter((_, i) => sideOf(i, n) === s).flatMap((p) => p.captured);
    const scope = next.players.filter((_, i) => sideOf(i, n) === s).reduce((a, p) => a + p.scope, 0);
    oppV = Math.max(oppV, pileValue(cards, scope));
  }
  let v = pileValue(myCards, myScope) - oppV * 0.85;
  v -= leaveDanger(next.table) * (move.take ? 0.65 : 1);
  if (!move.take) {
    const card = state.players[player] .hand.find((c) => c.id === move.cardId);
    if (card) {
      if (card.suit === "denari") v -= 1.4;
      if (card.rank === 7) v -= 1.6;
      if (card.rank === 1) v -= 0.6;
      if (isSettebello(card)) v -= 4;
      if (state.table.some((c) => c.rank === card.rank)) v -= 2.2;
    }
  }
  if (next.justScopa) v += 6;
  return v;
}

function chooseScopa(state            , player        , difficulty            , rng              )            {
  const moves = allScopaMoves(state, player);
  if (moves.length === 0) return { cardId: "", take: null };
  const noise = difficulty === "sharp" ? 0.15 : difficulty === "normal" ? 1.1 : 3.5;
  const scored = moves.map((m) => ({ m, s: scoreMove(state, player, m) + rng() * noise }));
  scored.sort((a, b) => b.s - a.s);
  if (difficulty === "easy") {
    const pool = rng() < 0.55 ? scored.slice(Math.floor(scored.length / 2)) : scored;
    return pool[Math.floor(rng() * pool.length)] .m;
  }
  if (difficulty === "normal") {
    const top = scored.filter((x) => x.s >= scored[0] .s - 1.2);
    return top[Math.floor(rng() * top.length)] .m;
  }
  return scored[0] .m;
}

/* ---- scala ---- */
const RANK_POINTS                         = {
  1: 11,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  11: 10,
  12: 10,
  13: 10,
  14: 11,
};

function gamePoints(rank        )         {
  return RANK_POINTS[rank] ?? 0;
}

function handPenalty(card      )         {
  if (card.joker) return 25;
  if (card.rank === 1) return 11;
  if (card.rank >= 11) return 10;
  return card.rank;
}

function meldPoints(meld      )         {
  return meld.slots.reduce((a, s) => a + gamePoints(s.rank), 0);
}

function mid()         {
  return `m-${Math.random().toString(36).slice(2, 9)}`;
}

function runSuitOf(cards        )                    {
  const naturals = cards.filter((c) => !c.joker);
  if (!naturals.length) return null;
  const suit = naturals[0] .suit;
  if (!naturals.every((c) => c.suit === suit)) return null;
  if (!FRENCH_SUITS.includes(suit              )) return null;
  return suit              ;
}

function tryMeld(cards        , jokerEnd                )              {
  if (cards.length < 3 || cards.length > 13) return null;
  const jokers = cards.filter((c) => c.joker);
  const naturals = cards.filter((c) => !c.joker);
  if (jokers.length > 1 || naturals.length < 2) return null;

  const ranks = new Set(naturals.map((c) => c.rank));
  if (ranks.size === 1 && cards.length <= 4) {
    if (new Set(naturals.map((c) => c.suit)).size !== naturals.length) return null;
    const rank = naturals[0] .rank;
    return {
      id: mid(),
      owner: -1,
      kind: "set",
      setRank: rank,
      slots: cards.map((c) => ({ card: c, rank })),
    };
  }

  const suit = runSuitOf(cards);
  if (!suit) return null;
  const joker = jokers[0];

  let best              = null;
  for (const aceHigh of [false, true]) {
    const placed = naturals.map((c) => ({
      card: c,
      rank: c.rank === 1 && aceHigh ? 14 : c.rank,
    }));
    if (new Set(placed.map((p) => p.rank)).size !== placed.length) continue;
    const sorted = placed.slice().sort((a, b) => a.rank - b.rank);
    const lo = sorted[0] .rank;
    const hi = sorted[sorted.length - 1] .rank;
    if (!joker) {
      let ok = true;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] .rank !== sorted[i - 1] .rank + 1) ok = false;
      }
      if (!ok) continue;
      best = {
        id: mid(),
        owner: -1,
        kind: "run",
        suit,
        slots: sorted.map((p) => ({ card: p.card, rank: p.rank })),
      };
      continue;
    }
    const span = hi - lo + 1;
    const holes = span - sorted.length;
    if (holes > 1) continue;
    if (holes === 1) {
      const have = new Set(sorted.map((s) => s.rank));
      const slots         = [];
      for (let r = lo; r <= hi; r++) {
        if (!have.has(r)) slots.push({ card: joker, rank: r });
        else slots.push({ card: sorted.find((s) => s.rank === r) .card, rank: r });
      }
      const meld       = { id: mid(), owner: -1, kind: "run", suit, slots };
      if (!best || meldPoints(meld) > meldPoints(best)) best = meld;
      continue;
    }
    let options         = [];
    if (hi < 14) {
      options.push({
        id: mid(),
        owner: -1,
        kind: "run",
        suit,
        slots: [...sorted.map((p) => ({ card: p.card, rank: p.rank })), { card: joker, rank: hi + 1 }],
      });
    }
    if (lo > 1) {
      options.push({
        id: mid(),
        owner: -1,
        kind: "run",
        suit,
        slots: [{ card: joker, rank: lo - 1 }, ...sorted.map((p) => ({ card: p.card, rank: p.rank }))],
      });
    }
    if (jokerEnd) {
      const chosen = options.filter((o) => (jokerEnd === "high" ? o.slots[o.slots.length - 1] : o.slots[0]).card === joker);
      if (chosen.length) options = chosen;
    }
    for (const opt of options) {
      if (!best || meldPoints(opt) > meldPoints(best)) best = opt;
    }
  }
  return best;
}

function enumerateMelds(cards        )         {
  const n = cards.length;
  if (n > 16) return [];
  const found         = [];
  const seen = new Set        ();
  const total = 1 << n;
  const limit = Math.min(8, n);
  for (let mask = 0; mask < total; mask++) {
    const bits = bitCount(mask);
    if (bits < 3 || bits > limit) continue;
    const subset         = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) subset.push(cards[i] );
    const meld = tryMeld(subset);
    if (!meld) continue;
    const key = subset
      .map((c) => c.id)
      .sort()
      .join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(meld);
  }
  return found;
}

function bestMasks(cards        , minPoints        , mustId         )                                              {
  const n = cards.length;
  if (!n) return minPoints <= 0 ? { groups: [], points: 0 } : null;
  const melds = enumerateMelds(cards);
  const index = new Map(cards.map((c, i) => [c.id, i]));
  const mustBit = mustId != null && index.has(mustId) ? 1 << index.get(mustId)  : 0;
  const packed           = melds.map((m) => ({
    mask: m.slots.reduce((b, s) => b | (1 << index.get(s.card.id) ), 0),
    points: meldPoints(m),
    penalty: m.slots.reduce((a, s) => a + handPenalty(s.card), 0),
    cards: m.slots.map((s) => s.card),
  }));
  const gp = new Int16Array(1 << n).fill(-1);
  const parentMask = new Int32Array(1 << n).fill(-1);
  const parentMeld = new Int16Array(1 << n).fill(-1);
  gp[0] = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    if (gp[mask]  < 0) continue;
    for (let mi = 0; mi < packed.length; mi++) {
      const m = packed[mi] ;
      if (mask & m.mask) continue;
      const nm = mask | m.mask;
      const ng = (gp[mask] ?? 0) + m.points;
      if (ng > (gp[nm] ?? -1)) {
        gp[nm] = ng;
        parentMask[nm] = mask;
        parentMeld[nm] = mi;
      }
    }
  }
  let bestMask = -1;
  let bestScore = -1;
  let bestGp = -1;
  for (let mask = 0; mask < 1 << n; mask++) {
    if ((gp[mask] ?? -1) < minPoints) continue;
    if (mustBit && (mask & mustBit) !== mustBit) continue;
    const penalty = penaltyOfMask(cards, mask);
    if (mask === (1 << n) - 1) continue;   /* one card must stay for the closing discard */
    const score = penalty + (bitCount(mask) === n - 1 ? 1000 : 0);
    if (score > bestScore || (score === bestScore && (gp[mask] ?? 0) > bestGp)) {
      bestScore = score;
      bestGp = gp[mask] ?? 0;
      bestMask = mask;
    }
  }
  if (bestMask < 0) return null;
  const groups           = [];
  let cursor = bestMask;
  while (cursor > 0 && parentMeld[cursor]  >= 0) {
    groups.push(packed[parentMeld[cursor] ] .cards);
    cursor = parentMask[cursor] ;
  }
  return { groups, points: bestGp };
}

function penaltyOfMask(cards        , mask        )         {
  let p = 0;
  for (let i = 0; i < cards.length; i++) if (mask & (1 << i)) p += handPenalty(cards[i] );
  return p;
}

function canOpenWith(cards        , mustId         )          {
  return bestMasks(cards, 40, mustId) != null;
}

function hasJokers(meld      )          {
  return meld.slots.some((s) => s.card.joker);
}

/* a set holds each suit once, even with two decks in play */
function hasSuit(meld      , suit      )          {
  return meld.slots.some((s) => !s.card.joker && s.card.suit === suit);
}

function canAttach(meld      , card      , end                )          {
  if (meld.kind === "set") {
    if (meld.slots.length >= 4) return false;
    if (card.joker) return !hasJokers(meld);
    return card.rank === meld.setRank && !hasSuit(meld, card.suit);
  }
  if (meld.slots.length >= 13) return false;
  const ranks = meld.slots.map((s) => s.rank);
  const lo = Math.min(...ranks);
  const hi = Math.max(...ranks);
  if (card.joker) {
    if (hasJokers(meld)) return false;
    if (end === "high") return hi < 14;
    return lo > 1;
  }
  if (card.suit !== meld.suit) return false;
  const asLow = card.rank;
  const asHigh = card.rank === 1 ? 14 : card.rank;
  if (end === "low") return asLow === lo - 1;
  return asHigh === hi + 1;
}

function attachEnd(meld      , card      )                        {
  if (meld.kind === "set") return canAttach(meld, card, "low") ? "low" : null;
  if (canAttach(meld, card, "high")) return "high";
  if (canAttach(meld, card, "low")) return "low";
  return null;
}

function canSwap(meld      , card      )          {
  if (card.joker) return false;
  return meld.slots.some((s) => {
    if (!s.card.joker) return false;
    if (meld.kind === "set") return card.rank === meld.setRank && !hasSuit(meld, card.suit);
    const natural = s.rank === 14 ? 1 : s.rank;
    return card.suit === meld.suit && card.rank === natural;
  });
}

function recycle(state            )       {
  if (state.stock.length === 0 && state.discard.length > 1) {
    const top = state.discard[state.discard.length - 1] ;
    const rest = state.discard.slice(0, -1);
    state.stock = shuffle(rest);
    state.discard = [top];
  }
}

function refreshTake(state            )       {
  const card = state.discard[state.discard.length - 1];
  const seat = state.players[state.turn];
  if (!card || !seat || state.phase !== "draw") {
    state.takeOk = false;
    return;
  }
  const hand = [...seat.hand, card];
  if (seat.opened) {
    if (state.melds.some((m) => attachEnd(m, card))) {
      state.takeOk = true;
      return;
    }
    state.takeOk = enumerateMelds(hand).some((m) => m.slots.length < hand.length && m.slots.some((s) => s.card.id === card.id));
    return;
  }
  state.takeOk = canOpenWith(hand, card.id);
}

function dealScala(n        , dealer        , rng              )                                                           {
  const deck = shuffle(scalaDeck(), rng);
  const players              = Array.from({ length: n }, () => ({ hand: [], opened: false }));
  const start = nextSeat(dealer, n);
  for (let r = 0; r < 13; r++) {
    for (let k = 0; k < n; k++) {
      const c = deck.pop();
      if (c) players[(start + k) % n] .hand.push(c);
    }
  }
  const up = deck.pop();
  return { players, stock: deck, discard: up ? [up] : [] };
}

function createScala(n        , dealer        , rng              , carry           )             {
  const dealt = dealScala(n, dealer, rng);
  const state             = {
    players: dealt.players,
    stock: dealt.stock,
    discard: dealt.discard,
    melds: [],
    turn: nextSeat(dealer, n),
    dealer,
    phase: "draw",
    mustUse: null,
    laidPoints: 0,
    checkpoint: null,
    scores: carry ? carry.slice() : Array.from({ length: n }, () => 0),
    over: false,
    winner: null,
    takeOk: false,
    handPenalties: null,
  };
  refreshTake(state);
  return state;
}

function sortHand(hand        )         {
  return hand.slice().sort((a, b) => {
    if (a.joker && !b.joker) return 1;
    if (!a.joker && b.joker) return -1;
    if (a.suit !== b.suit) return String(a.suit).localeCompare(String(b.suit));
    return a.rank - b.rank;
  });
}

function drawScala(input            , player        , source                     )             {
  const state = structuredClone(input);
  if (state.phase !== "draw" || state.turn !== player || state.over) return input;
  recycle(state);
  const seat = state.players[player] ;
  if (source === "discard") {
    if (!state.takeOk) return input;
    const card = state.discard.pop();
    if (!card) return input;
    seat.hand = sortHand([...seat.hand, card]);
    state.mustUse = card.id;
  } else {
    const card = state.stock.pop();
    if (!card) {
      state.phase = "play";
      state.mustUse = null;
      state.laidPoints = 0;
      state.checkpoint = {
        hand: seat.hand.slice(),
        melds: structuredClone(state.melds),
        opened: seat.opened,
      };
      return state;
    }
    seat.hand = sortHand([...seat.hand, card]);
    state.mustUse = null;
  }
  state.phase = "play";
  state.laidPoints = 0;
  state.checkpoint = {
    hand: seat.hand.slice(),
    melds: structuredClone(state.melds),
    opened: seat.opened,
  };
  return state;
}

function maybeOpen(state            , player        )       {
  const seat = state.players[player] ;
  if (!seat.opened && state.laidPoints >= 40) seat.opened = true;
}

function closeHand(state            , winner        )       {
  state.winner = winner;
  state.over = true;
  state.phase = "done";
  state.handPenalties = state.players.map((p, i) =>
    i === winner ? 0 : p.hand.reduce((a, c) => a + handPenalty(c), 0),
  );
  state.handPenalties.forEach((pen, i) => {
    state.scores[i] = (state.scores[i] ?? 0) + pen;
  });
}

function meldScala(input            , player        , ids          , jokerEnd        )             {
  const state = structuredClone(input);
  if (state.phase !== "play" || state.turn !== player || state.over) return input;
  const seat = state.players[player] ;
  const unique = [...new Set(ids)];
  if (unique.length < 3) return input;
  const cards = unique.map((id) => seat.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) return input;
  const meld = tryMeld(cards          , jokerEnd);
  if (!meld) return input;
  if (unique.length >= seat.hand.length) return input;
  meld.owner = player;
  const idSet = new Set(unique);
  seat.hand = seat.hand.filter((c) => !idSet.has(c.id));
  state.melds.push(meld);
  state.laidPoints += meldPoints(meld);
  maybeOpen(state, player);
  return state;
}

function layoffScala(
  input            ,
  player        ,
  cardId        ,
  meldId        ,
  end                ,
)             {
  const state = structuredClone(input);
  if (state.phase !== "play" || state.turn !== player || state.over) return input;
  const seat = state.players[player] ;
  if (!seat.opened) return input;
  const card = seat.hand.find((c) => c.id === cardId);
  const meld = state.melds.find((m) => m.id === meldId);
  if (!card || !meld || seat.hand.length < 2 || !canAttach(meld, card, end)) return input;
  seat.hand = seat.hand.filter((c) => c.id !== cardId);
  if (meld.kind === "set") {
    meld.slots.push({ card, rank: meld.setRank  });
  } else if (card.joker) {
    const ranks = meld.slots.map((s) => s.rank);
    const rank = end === "high" ? Math.max(...ranks) + 1 : Math.min(...ranks) - 1;
    const slot = { card, rank };
    if (end === "high") meld.slots.push(slot);
    else meld.slots.unshift(slot);
  } else {
    const rank = end === "high" && card.rank === 1 ? 14 : card.rank;
    const slot = { card, rank };
    if (end === "high") meld.slots.push(slot);
    else meld.slots.unshift(slot);
  }
  return state;
}

function swapScala(input            , player        , cardId        , meldId        )             {
  const state = structuredClone(input);
  if (state.phase !== "play" || state.turn !== player || state.over) return input;
  const seat = state.players[player] ;
  if (!seat.opened) return input;
  const card = seat.hand.find((c) => c.id === cardId);
  const meld = state.melds.find((m) => m.id === meldId);
  if (!card || !meld || !canSwap(meld, card)) return input;
  const slot = meld.slots.find((s) => s.card.joker && canSwap({ ...meld, slots: [s] }, card));
  if (!slot) return input;
  const joker = slot.card;
  slot.card = card;
  seat.hand = sortHand([...seat.hand.filter((c) => c.id !== cardId), joker]);
  return state;
}

function undoScala(input            , player        )             {
  const state = structuredClone(input);
  if (state.phase !== "play" || state.turn !== player || !state.checkpoint || state.over) return input;
  state.players[player] .hand = state.checkpoint.hand.slice();
  state.players[player] .opened = state.checkpoint.opened;
  state.melds = structuredClone(state.checkpoint.melds);
  state.laidPoints = 0;
  return state;
}

function putBackScala(input            , player        )             {
  if (!input.mustUse) return input;
  const state = undoScala(input, player);
  if (state === input) return input;
  const seat = state.players[player] ;
  const card = seat.hand.find((c) => c.id === state.mustUse);
  if (!card) return input;
  seat.hand = seat.hand.filter((c) => c !== card);
  state.discard.push(card);
  state.phase = "draw";
  state.mustUse = null;
  state.checkpoint = null;
  refreshTake(state);
  return state;
}

function nextTurn(state            )       {
  state.turn = nextSeat(state.turn, state.players.length);
  state.phase = "draw";
  state.mustUse = null;
  state.laidPoints = 0;
  state.checkpoint = null;
  recycle(state);
  refreshTake(state);
}

function discardScala(input            , player        , cardId        )             {
  const state = structuredClone(input);
  if (state.phase !== "play" || state.turn !== player || state.over) return input;
  const seat = state.players[player] ;
  if (state.mustUse && seat.hand.some((c) => c.id === state.mustUse)) return input;
  if (!seat.opened && state.laidPoints > 0 && state.laidPoints < 40) return input;
  const card = seat.hand.find((c) => c.id === cardId);
  if (!card) return input;
  seat.hand = seat.hand.filter((c) => c.id !== cardId);
  state.discard.push(card);
  if (seat.hand.length === 0) {
    closeHand(state, player);
    return state;
  }
  nextTurn(state);
  return state;
}

function layoffLoop(state            , player        )             {
  let guard = 0;
  let current = state;
  while (guard++ < 20 && !current.over) {
    const hand = current.players[player] .hand.slice().sort((a, b) => handPenalty(b) - handPenalty(a));
    let moved = false;
    for (const card of hand) {
      for (const meld of current.melds) {
        const end = attachEnd(meld, card);
        if (!end) continue;
        const next = layoffScala(current, player, card.id, meld.id, end);
        if (next !== current) {
          current = next;
          moved = true;
          break;
        }
      }
      if (moved) break;
    }
    if (!moved) break;
  }
  return current;
}

function aiScalaTurn(input            , player        , difficulty            , rng              )             {
  if (input.turn !== player || input.over) return input;
  let state = input;
  if (state.phase === "draw") {
    const top = state.discard[state.discard.length - 1];
    let take = false;
    if (top && state.takeOk) {
      if (!state.players[player] .opened) take = difficulty !== "easy" || rng() < 0.55;
      else {
        const valuable = handPenalty(top) >= 8 || !!top.joker;
        take = difficulty === "easy" ? rng() < 0.3 && valuable : valuable || rng() < 0.25;
      }
    }
    const drawn = drawScala(state, player, take ? "discard" : "stock");
    state = drawn === state && take ? drawScala(state, player, "stock") : drawn;
  }
  if (state.phase !== "play" || state.over) return state;
  const seat = state.players[player] ;
  const must = state.mustUse && seat.hand.some((c) => c.id === state.mustUse) ? state.mustUse : undefined;
  if (!seat.opened) {
    const pack = bestMasks(seat.hand, 40, must ?? undefined);
    if (pack) {
      for (const group of pack.groups) {
        state = meldScala(
          state,
          player,
          group.map((c) => c.id),
        );
        if (state.over) return state;
      }
    }
  } else {
    if (must && !bestMasks(seat.hand, 1, must)) {
      const card = seat.hand.find((c) => c.id === must);
      const meld = state.melds.find((m) => attachEnd(m, card));
      if (meld) state = layoffScala(state, player, must, meld.id, attachEnd(meld, card));
    }
    const holds = must && state.players[player].hand.some((c) => c.id === must);
    const pack = bestMasks(state.players[player].hand, holds ? 1 : 0, holds ? must : undefined);
    if (pack) {
      for (const group of pack.groups) {
        state = meldScala(
          state,
          player,
          group.map((c) => c.id),
        );
        if (state.over) return state;
      }
    }
    state = layoffLoop(state, player);
    if (state.over) return state;
  }
  if (state.over || state.phase !== "play") return state;
  const hand = state.players[player] .hand;
  if (state.mustUse && hand.some((c) => c.id === state.mustUse)) {
    const emergency = enumerateMelds(hand).find((m) => m.slots.some((s) => s.card.id === state.mustUse));
    if (emergency) {
      state = meldScala(
        state,
        player,
        emergency.slots.map((s) => s.card.id),
      );
    } else if (state.players[player] .opened) {
      const card = hand.find((c) => c.id === state.mustUse);
      const meld = card ? state.melds.find((m) => attachEnd(m, card)) : undefined;
      if (card && meld) {
        const end = attachEnd(meld, card) ;
        state = layoffScala(state, player, card.id, meld.id, end);
      }
    }
  }
  if (state.over) return state;
  const left = state.players[player] .hand;
  if (!left.length) return state;
  const discardId = pickDiscard(state, player, difficulty, rng);
  const discarded = discardScala(state, player, discardId);
  if (discarded === state) {
    for (const c of left) {
      const tryD = discardScala(state, player, c.id);
      if (tryD !== state) return tryD;
    }
  }
  return discarded;
}

function pickDiscard(state            , player        , difficulty            , rng              )         {
  const hand = state.players[player] .hand.slice();
  const scored = hand.map((card) => {
    let d = handPenalty(card);
    if (card.joker) d += 80;
    if (state.melds.some((m) => attachEnd(m, card))) d += 10;
    return { card, d };
  });
  scored.sort((a, b) => a.d - b.d);
  if (difficulty === "easy" && rng() < 0.35) return hand[Math.floor(rng() * hand.length)] .id;
  return scored[0] .card.id;
}

function sortScalaHand(hand        )         {
  return sortHand(hand);
}

/* ---- i18n ---- */
const copy = {
  en: {
    enter: "Take a seat",
    tag: "An Italian card room",
    salon: "The salon",
    deal: "Deal the cards",
    opponents: "Opponents",
    difficulty: "Table",
    deck: "Deck",
    playTo: "Play to",
    rules: "Rules",
    sound: "Sound",
    language: "Language",
    you: "You",
    partner: "Partner",
    hint: "Hint",
    leave: "Leave the table",
    stay: "Stay",
    next: "Next hand",
    again: "Another match",
    yourTurn: "Your turn",
    thinking: "Thinking",
    captured: "taken",
    points: "pts",
    hands: "Hands",
    stock: "Stock",
    discard: "Discard",
    draw: "Draw",
    takeDiscard: "Take discard",
    lay: "Lay meld",
    discardBtn: "Discard",
    undo: "Take back",
    openNeed: "Open",
    attach: "Tap either end of a meld to lay off.",
    swap: "Tap a joker to swap it for the natural card.",
    callTitle: "Call the hand",
    callBody: "Call a card you do not hold. Its suit is trump, and whoever has it is your secret partner.",
    callConfirm: "Make the call",
    trump: "Trump",
    called: "Called",
    hiddenPartner: "Partner still hidden",
    youPartner: "You are the secret partner",
    meldsEmpty: "Melds gather here once someone opens.",
    chooseSum: "Choose cards that add up",
    take: "Take",
    cancel: "Cancel",
    to: "to",
    wonHands: "hands won",
    easy: "Easy",
    normal: "Normal",
    sharp: "Sharp",
    scopa: "Scopa",
    briscola: "Briscola",
    scala: "Scala 40",
    scopaBlurb: "Capture the table. Sweep it clean and the room hears it.",
    briscolaBlurb: "Trump tricks. Count to sixty-one, and keep your aces.",
    scalaBlurb: "Runs and sets. Open at forty, and be the first to go out.",
    close: "Close",
    house: "House",
    menu: "House menu",
    record: "Salon record",
    noneYet: "No hands yet",
    matchYours: "The table is yours",
    matchTheirs: "The salon takes this one",
    handOver: "Hand complete",
    outTitle: "Closed",
    penalties: "Penalties this hand",
    session: "Session",
    leader: "Lowest score leads",
    crossed: "Past one hundred",
    scopeWord: "Scope",
    cardsWord: "Cards",
    denariWord: "Coins",
    primieraWord: "Primiera",
    settebelloWord: "Settebello",
    teamUs: "Your side",
    teamThem: "Their side",
    continue: "Continue",
    cannotTake: "The discard can be taken only if you meld it right away.",
    need40: "Lay at least 40 points before you discard.",
    mustUse: "The card you took has to go into a meld first.",
    selectMeld: "Select cards that make one run or set.",
    jokerHand: "Joker in hand scores 25 if you are caught.",
  },
  it: {
    enter: "Accomodati",
    tag: "Una sala da gioco",
    salon: "Il salone",
    deal: "Dai le carte",
    opponents: "Avversari",
    difficulty: "Tavolo",
    deck: "Mazzo",
    playTo: "Si gioca a",
    rules: "Regole",
    sound: "Suono",
    language: "Lingua",
    you: "Tu",
    partner: "Compagno",
    hint: "Suggerimento",
    leave: "Alzati",
    stay: "Resta",
    next: "Mano successiva",
    again: "Altra partita",
    yourTurn: "Tocca a te",
    thinking: "Sta pensando",
    captured: "prese",
    points: "pti",
    hands: "Mani",
    stock: "Mazzo",
    discard: "Scarto",
    draw: "Pesca",
    takeDiscard: "Prendi lo scarto",
    lay: "Cala",
    discardBtn: "Scarta",
    undo: "Annulla",
    openNeed: "Apertura",
    attach: "Tocca un'estremità della combinazione per attaccare.",
    swap: "Tocca un jolly per scambiarlo con la carta naturale.",
    callTitle: "Chiama la mano",
    callBody: "Chiama una carta che non hai. Il suo seme è briscola e chi la possiede è il tuo socio segreto.",
    callConfirm: "Chiama",
    trump: "Briscola",
    called: "Chiamata",
    hiddenPartner: "Il socio è ancora nascosto",
    youPartner: "Sei il socio segreto",
    meldsEmpty: "Le combinazioni compariranno qui dopo l'apertura.",
    chooseSum: "Scegli carte che sommano",
    take: "Prendi",
    cancel: "Annulla",
    to: "a",
    wonHands: "mani vinte",
    easy: "Facile",
    normal: "Normale",
    sharp: "Esperto",
    scopa: "Scopa",
    briscola: "Briscola",
    scala: "Scala 40",
    scopaBlurb: "Prendi dal tavolo. Se fai scopa, la sala se ne accorge.",
    briscolaBlurb: "Trucchi a briscola. Conta fino a sessantuno e custodisci gli assi.",
    scalaBlurb: "Scale e tris. Apri a quaranta e chiudi per primo.",
    close: "Chiudi",
    house: "Casa",
    menu: "Menu di casa",
    record: "Registro",
    noneYet: "Ancora nessuna mano",
    matchYours: "Il tavolo è tuo",
    matchTheirs: "Il salone si prende la partita",
    handOver: "Mano conclusa",
    outTitle: "Chiuso",
    penalties: "Penalità di questa mano",
    session: "Sessione",
    leader: "Chi ha meno punti è in testa",
    crossed: "Oltre cento",
    scopeWord: "Scope",
    cardsWord: "Carte",
    denariWord: "Denari",
    primieraWord: "Primiera",
    settebelloWord: "Settebello",
    teamUs: "Voi",
    teamThem: "Loro",
    continue: "Continua",
    cannotTake: "Lo scarto si prende solo se lo cali subito.",
    need40: "Devi calare almeno 40 punti prima di scartare.",
    mustUse: "La carta che hai preso deve entrare in una combinazione.",
    selectMeld: "Seleziona carte che formano una scala o un tris.",
    jokerHand: "Il jolly in mano vale 25 se resti con le carte.",
  },
}         ;

function t(lang      , key         )         {
  return copy[lang][key];
}

function seatName(seat                  , lang      )         {
  if (!seat || seat.human) return t(lang, "you");
  return seat.name;
}

function noteLine(lang      , note      , players        , game        )         {
  const name = (i        ) => seatName(players[i], lang);
  if (note.k === "start") {
    if (game === "scopa") {
      return lang === "it"
        ? "Gioca una carta. Stesso valore, oppure una somma, per prendere."
        : "Play a card. Match a rank, or a sum, to capture.";
    }
    if (game === "briscola") {
      return lang === "it"
        ? "Gioca una carta al trucco. La briscola è in mostra."
        : "Play a card to the trick. Trump is on the table.";
    }
    return lang === "it"
      ? "Pesca una carta, poi cala e scarta."
      : "Draw a card, then meld and discard.";
  }
  if (note.k === "played") {
    return lang === "it" ? `${name(note.player)} gioca una carta.` : `${name(note.player)} plays a card.`;
  }
  if (note.k === "capture") {
    return lang === "it"
      ? `${name(note.player)} prende ${note.n} carte.`
      : `${name(note.player)} takes ${note.n} cards.`;
  }
  if (note.k === "scopa") return lang === "it" ? `${name(note.player)} fa scopa.` : `${name(note.player)} scores a scopa.`;
  if (note.k === "trick") {
    return lang === "it"
      ? `${name(note.player)} vince il trucco · ${note.pts} punti.`
      : `${name(note.player)} wins the trick · ${note.pts} points.`;
  }
  if (note.k === "call") {
    const fake = { id: "x", deckKind: "italian"         , suit: note.suit, rank: note.rank };
    const card = `${rankName(fake, lang)} ${lang === "it" ? "di" : "of"} ${suitName(note.suit, lang)}`;
    return lang === "it"
      ? `${name(note.player)} chiama ${card}. Briscola: ${suitName(note.trump, lang)}.`
      : `${name(note.player)} calls the ${card}. Trump: ${suitName(note.trump, lang)}.`;
  }
  if (note.k === "scala") {
    return lang === "it" ? `${name(note.player)} ha giocato il turno.` : `${name(note.player)} finishes the turn.`;
  }
  if (note.k === "out") {
    return lang === "it" ? `${name(note.player)} chiude.` : `${name(note.player)} goes out.`;
  }
  return lang === "it" ? "Mano conclusa." : "Hand complete.";
}

function variantNote(lang      , game        , opponents        )         {
  const n = opponents + 1;
  if (game === "scopa" && n === 4) {
    return lang === "it"
      ? "In quattro si gioca a coppie fisse: il compagno è di fronte a te."
      : "Four players sit as fixed pairs. Your partner is across the table.";
  }
  if (game === "scopa" && n === 5) {
    return lang === "it"
      ? "In cinque si gioca con due carte in mano. L'ultima carta rimasta scende in tavola."
      : "Five players hold two cards. The last leftover card joins the table.";
  }
  if (game === "briscola" && n === 2) {
    return lang === "it"
      ? "Non c'è obbligo di rispondere al seme."
      : "You need not follow suit.";
  }
  if (game === "briscola" && n === 3) {
    return lang === "it"
      ? "Si toglie il 2 di bastoni. Tre carte a testa, poi si pesca. Non c'è obbligo di seme."
      : "The 2 of Batons is removed. Three cards each, then draw. No need to follow suit.";
  }
  if (game === "briscola" && n === 4) {
    return lang === "it"
      ? "Coppie fisse, compagno di fronte. Non c'è obbligo di seme."
      : "Fixed pairs, partner across. You need not follow suit.";
  }
  if (game === "briscola" && n === 5) {
    return lang === "it"
      ? "Briscola chiamata: il mazziere chiama una carta: il suo seme è briscola."
      : "Briscola chiamata: the dealer calls a card, and its suit is trump.";
  }
  if (game === "scala40") {
    return lang === "it"
      ? "Due mazzi francesi e quattro jolly. Tredici carte a testa. Si apre a 40."
      : "Two French decks and four jokers. Thirteen cards each. Open at 40.";
  }
  return "";
}

function templateName(lang      , id        )         {
  const names                                             = {
    napoletane: { en: "Neapolitan", it: "Napoletane" },
    piacentine: { en: "Piacentine", it: "Piacentine" },
    siciliane: { en: "Sicilian", it: "Siciliane" },
    francesi: { en: "French", it: "Francesi" },
  };
  return names[id]?.[lang] ?? id;
}

function rulesFor(lang      , game        )           {
  if (game === "scopa") {
    return lang === "it"
      ? [
          "Mazzo italiano da 40: denari, coppe, spade e bastoni. Asso, dal 2 al 7, fante (8), cavallo (9), re (10).",
          "Si danno tre carte (due, in cinque) e se ne scoprono quattro in tavola; con tre o più re in tavola si ridà. A turno giochi una carta.",
          "Se c'è una carta dello stesso valore, devi prendere quella e non una somma. Altrimenti puoi prendere un gruppo che somma il tuo valore. Se non puoi, la carta resta in tavola.",
          "Portare via tutto il tavolo è una scopa, un punto, tranne all'ultima presa della mano. Le carte rimaste vanno all'ultimo che ha preso.",
          "A fine mano: un punto per più carte, più denari, il settebello (7 di denari), la primiera migliore e ogni scopa. La primiera esige un seme per ciascuno; il 7 vale 21, il 6 vale 18, l'asso 16. Parità: il punto non si dà.",
          "In quattro si gioca a coppie, compagni di fronte. Si vince a 11 o a 21.",
        ]
      : [
          "Italian deck of 40: Coins, Cups, Swords, and Batons. Ace, 2 through 7, Jack (8), Horse (9), King (10).",
          "Deal three cards each (two, with five players) and turn four face up; three or more Kings there means a new deal. Play one card on your turn.",
          "If a table card matches your rank, you must take one such card, not a sum. Otherwise you may take a group that adds up to your rank. If you cannot, the card stays down.",
          "Clearing the table is a scopa, one point, unless it is the last capture of the hand. Leftover cards go to the last player who captured.",
          "Then score one point for most cards, most coins, the 7 of Coins (settebello), the best primiera, and each scopa. Primiera needs every suit; a 7 is worth 21, a 6 is 18, an ace 16. Ties score nothing.",
          "Four players are fixed partners sitting opposite. Play to 11 or 21.",
        ];
  }
  if (game === "briscola") {
    return lang === "it"
      ? [
          "Si prende in quest'ordine: asso, tre, re, cavallo, fante, poi dal 7 al 2. Punti: asso 11, tre 10, re 4, cavallo 3, fante 2. Nel mazzo ci sono 120 punti.",
          "In due, tre e quattro si parte con tre carte e una briscola scoperta sotto il mazzo. Si gioca qualsiasi carta: non c'è obbligo di rispondere al seme.",
          "Vince il briscola più alto; altrimenti la carta più alta del seme di uscita. Chi vince il trucco pesca per primo.",
          "In tre si toglie il 2 di bastoni, così il mazzo di 39 carte si divide in parti uguali.",
          "In cinque è briscola chiamata: il mazziere chiama una carta che non ha. Il suo seme è briscola e chi la possiede è il socio segreto, fino a quando quella carta scende.",
          "La mano va a chi supera i 60 punti. Il match è primo a due mani. In quattro i compagni sono di fronte.",
        ]
      : [
          "Trick rank: Ace, 3, King, Horse, Jack, then 7 down to 2. Points: Ace 11, 3 is 10, King 4, Horse 3, Jack 2. The deck holds 120.",
          "Two, three or four players start with three cards and a faced trump under the stock. You may play any card: there is no need to follow suit.",
          "The highest trump wins, otherwise the highest card of the suit led. The winner of the trick draws first.",
          "With three, the 2 of Batons is removed, so the 39-card pack shares out evenly.",
          "With five it is briscola chiamata: the dealer calls a card they do not hold. Its suit is trump and its owner is a secret partner until that card is played.",
          "A side needs more than 60 points to win the hand. The match is first to two hands. In four, partners sit opposite.",
        ];
  }
  return lang === "it"
    ? [
        "Due mazzi francesi e quattro jolly, 108 carte. Tredici carte a testa. Si pesca dal tallone o si prende lo scarto, ma lo scarto va calato subito.",
        "Una scala è una sequenza di almeno tre carte dello stesso seme. L'asso è alto o basso, mai a ponte: re-asso-2 non vale. Un tris o un poker è di tre o quattro carte uguali. Un solo jolly per combinazione.",
        "Per aprire, le combinazioni calate in quel turno devono valere almeno 40. Asso 11, figure 10, le altre il valore in faccia. Il jolly vale la carta che rappresenta.",
        "Dopo l'apertura puoi calare ancora e attaccare a qualsiasi combinazione in tavola. Puoi sostituire un jolly con la carta naturale e riprenderti il jolly.",
        "Poi scarti una carta. Chiudi solo scartando l'ultima carta. Lo scarto preso si può rendere. Gli altri contano la mano come penalità: il jolly in mano vale 25. Chi ha meno punti conduce la sessione.",
      ]
    : [
        "Two French decks and four jokers, 108 cards. Thirteen each. Draw from the stock, or take the discard only if you can meld it at once.",
        "A run is three or more in suit and sequence. An ace is high or low, never wrapping: King-Ace-2 is illegal. A set is three or four of a kind. One joker per meld.",
        "To open, the melds you lay on that turn must total at least 40. Ace 11, faces 10, numerals their pips. A joker scores as the card it stands for.",
        "Once open you may lay more and add to any meld on the table. You may swap a joker for the natural card and take the joker back.",
        "Then discard one card. You go out only by discarding your last card. A taken discard may be put back. Everyone else scores their hand as a penalty; a joker left in hand is 25. Lowest session score leads.",
      ];
}

function suitLabel(lang      , suit      )         {
  return suitName(suit, lang);
}

return { CAST, makeRng, shuffle, sideOf, rankGlyph, suitName, rankName, cardName, isSettebello, italianDeck, scalaDeck, briscolaPoints, trickWinner, createBriscola, legalBriscola, applyCall, applyBriscola, chooseBriscola, chooseCall, createScopa, captureOptions, applyScopa, chooseScopa, createScala, tryMeld, meldPoints, handPenalty, attachEnd, canAttach, canSwap, drawScala, meldScala, layoffScala, swapScala, discardScala, undoScala, putBackScala, bestMasks, aiScalaTurn, t, noteLine, variantNote, templateName, rulesFor };
})();
