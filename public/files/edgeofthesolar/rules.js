/* The rules. No page, no clock, no Math.random. State is plain JSON. canDo() says why not, in words the interface shows as they are.
   loud() and forecast() are the only places where noise and next week are computed: gauges, advice and tests all use them. */
(function (root) {
  'use strict';
  const D = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.Data;
  const { C, LEVELS, SWITCHES, WORLDS, ORDER, PEOPLE, CREW, TASKS, SHIPS, FLEET, TRUTHS, PROOFS, CARDS, DECK, HOLD_CARDS, CARD_WEEKS, MARKS } = D;
  const SW = Object.keys(SWITCHES);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const round1 = (v) => Math.round(v * 10) / 10;

  const wk = (n) => n + (n === 1 ? ' week' : ' weeks'), low = (t) => TRUTHS[t].name.replace(/^The /, 'the ');

  function rand(seed, turn, key) {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (const ch of turn + '|' + key) { h = Math.imul(h ^ ch.charCodeAt(0), 2654435761); h ^= h >>> 15; }
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function create(seed, level) {
    const L = LEVELS[level] ? level : 'standard';
    const S = { v: 1, seed: seed >>> 0, level: L, turn: 0, votes: C.START_VOTES, fix: LEVELS[L].fix0, quiet: 0, noise: 0, worlds: {}, people: {}, ships: {}, truths: {}, card: null, seen: {}, marks: 0, dead: 0, storms: 0, radios: 0, over: null, log: [], hist: [], keys: [] };
    /* each seed has its own trouble */
    const own = (id, k) => Math.round((rand(S.seed, 0, k + id) * 2 - 1) * C.SHIFT);
    for (const id of ORDER) {
      const w = WORLDS[id];
      S.worlds[id] = { sw: {}, beam: w.beam ? { prog: 0, weeks: 0 } : null, trust: clamp(w.trust + own(id, 'trust'), 0, 100), fear: clamp(w.fear + own(id, 'fear'), 0, 100), stock: w.stock, gather: 0, empty: 0, lost: false, shown: {}, sum: 0, sang: 0 };
      for (const s of SW) S.worlds[id].sw[s] = w.sw[s] > 0;
    }
    for (const p of CREW) S.people[p] = { at: PEOPLE[p].at, ship: null, task: null };
    for (const h of FLEET) S.ships[h] = { at: SHIPS[h].at, to: null, from: null, total: 0, left: 0, mode: null, load: 0 };
    for (const t of PROOFS) S.truths[t] = { found: false, prog: 0, out: false };
    return S;
  }

  /* ---- where things are ---- */
  function angle(id, turn) { const w = WORLDS[id]; return (w.a0 + 360 * turn / w.period) * Math.PI / 180; }
  function pos(id, turn) { const w = WORLDS[id], a = angle(id, turn); return { x: w.r * Math.cos(a), y: w.r * Math.sin(a) }; }
  /* weeks to meet a world that moves */
  function travel(S, ship, to, mode) {
    const from = S.ships[ship].at, v = SHIPS[ship][mode], a = pos(from, S.turn);
    for (let n = 1; n < 40; n++) { const b = pos(to, S.turn + n); if (Math.hypot(b.x - a.x, b.y - a.y) <= v * n) return n; }
    return 40;
  }
  const here = (S, w) => CREW.filter((p) => S.people[p].at === w && !S.people[p].ship);
  const awake = (S, p) => S.turn >= (PEOPLE[p].wakes || 0);
  const alive = (S) => ORDER.filter((w) => !S.worlds[w].lost);
  const silent = (S, w) => here(S, w).some((p) => awake(S, p));

  /* ---- noise ---- */
  function worldNoise(S, w) {
    const o = S.worlds[w], d = WORLDS[w]; if (o.lost) return 0;
    let n = 0; for (const s of SW) if (o.sw[s]) n += d.sw[s];
    return n + (o.beam ? d.dish : 0) + (o.stock <= 0 ? C.CRY : 0);
  }
  function loud(S) {
    let worlds = 0; for (const w of ORDER) worlds += worldNoise(S, w);
    let ships = 0; for (const h of FLEET) if (S.ships[h].to && S.ships[h].mode === 'torch') ships += C.TORCH;
    return { worlds, ships, words: S.noise, total: worlds + ships + S.noise };
  }
  const line = (S) => round1(LEVELS[S.level].line - C.NEARER * S.turn + (S.truths.line.found ? TRUTHS.line.line : 0));
  const holdNeed = (S) => LEVELS[S.level].hold;

  /* ---- votes ---- */
  function income(S) { let n = 1; for (const w of ORDER) if (!S.worlds[w].lost && S.worlds[w].sw.works) n += WORLDS[w].votes; return n; }

  /* the last doubters are the hardest: a gain shrinks as trust grows */
  const gain = (trust, n) => round1(n * (1 - trust / 125));

  /* ---- what one week does to one world ---- */
  function worldWeek(S, w) {
    const o = S.worlds[w], d = WORLDS[w], who = here(S, w).filter((p) => awake(S, p)), f = [], t = [];
    const task = (k) => who.filter((p) => S.people[p].task === k);
    let stock = 0;
    if (d.stock < 99) { stock = o.sw.beacons ? 1 : task('grow').length ? 0 : -1; if (stock > 0 && o.stock >= d.cap) stock = 0; }
    const after = d.stock < 99 ? Math.max(0, o.stock + stock) : 99;
    if (d.sw.broadcast) f.push(o.sw.broadcast ? ['the news calms them', -1] : ['no news, no music', LEVELS[S.level].dark]);
    if (o.beam) f.push(['the Children are singing here', 1]);
    const others = alive(S).filter((x) => x !== w && S.worlds[x].beam).length;
    if (others) f.push(['singing from other worlds', round1(others * C.SPREAD)]);
    if (after <= 0) f.push(['the shelves are empty', 6]); else if (after <= 3) f.push(['stores are low', 2]);
    if (S.fix >= 75) f.push(['the stars are going out', 1]);
    for (const p of task('calm')) f.push([PEOPLE[p].name + ' sits with them', -PEOPLE[p].calm]);
    const offs = SW.filter((s) => d.sw[s] && !o.sw[s]).length;
    if (offs) t.push(['tired of the dark', -round1(C.TIRED * offs)]);
    if (o.fear > 60) t.push(['too frightened to listen', -1]);
    if (after <= 0) t.push(['hungry', -4]);
    for (const p of task('trust')) t.push([PEOPLE[p].name + ' goes door to door', gain(o.trust, PEOPLE[p].trust)]);
    const add = (a) => a.reduce((n, x) => n + x[1], 0);
    return { stock, after, fear: add(f), trust: add(t), why: { fear: f, trust: t } };
  }

  /* how much faster its Fix climbs, now that it is near */
  const closer = (turn) => 1 + C.CLOSE_STEP * Math.max(0, turn - C.CLOSE_AT);
  /* THE forecast: next week if nothing changes */
  function forecast(S) {
    const L = loud(S), H = line(S), lv = LEVELS[S.level], base = L.total > H ? (L.total - H) * lv.k : 0, up = base ? base * closer(S.turn) : -C.FIX_FALL;
    const fix = clamp(S.fix + up, 0, 100); let weeks = null; if (base > 0) { let x = S.fix; weeks = 0; while (x < 100 && weeks < 99) x += base * closer(S.turn + weeks++); }
    const worlds = {}; for (const w of alive(S)) worlds[w] = worldWeek(S, w);
    return { loud: L.total, line: H, up: round1(up), fix, weeks, quiet: L.total <= H ? S.quiet + 1 : 0, votes: S.votes + income(S), worlds };
  }

  /* ---- talking and studying ---- */
  function talkRate(S, w) {
    const o = S.worlds[w], d = WORLDS[w]; let n = 0;
    for (const p of here(S, w)) if (S.people[p].task === 'talk' && awake(S, p)) n += PEOPLE[p].talk + (d.tieP === p ? d.tieV : 0);
    if (!n) return 0;
    if (d.tieP === '*') n += d.tieV;
    if (o.trust >= 50) n += 1; if (o.fear >= 60) n -= 1;
    return Math.max(1, n);
  }
  function truthHere(S, p, w) {
    return PROOFS.find((t) => !S.truths[t].found && TRUTHS[t].at.includes(w) && TRUTHS[t].by.includes(p) && (!TRUTHS[t].after || S.truths[TRUTHS[t].after].found)) || null;
  }

  /* two people on one truth work twice as fast; so the weeks left depend on who else is at it */
  function studyWeeks(S, p, w) {
    const t = truthHere(S, p, w); if (!t) return 0;
    const more = here(S, w).filter((q) => q !== p && S.people[q].task === 'study' && truthHere(S, q, w) === t).length;
    return Math.ceil((TRUTHS[t].weeks - S.truths[t].prog) / (1 + more));
  }
  const cutWeeks = (S, w) => C.CUT_WEEKS - (S.worlds[w].beam.cut || 0);
  /* weeks until the task of this person is done, or null for work without an end */
  function workLeft(S, p) {
    const q = S.people[p]; if (q.ship || !q.task) return null; const b = S.worlds[q.at].beam;
    if (q.task === 'study') return studyWeeks(S, p, q.at) || null;
    if (q.task === 'talk' && b) return Math.max(1, Math.ceil((WORLDS[q.at].talk - b.prog) / talkRate(S, q.at)));
    return q.task === 'cut' && b ? cutWeeks(S, q.at) : null;
  }
  /* what a storming would do here, now: the button and the order both read it */
  function stormEffect(S, w) { const g = here(S, w).some((p) => S.people[p].task === 'guard') ? 0.5 : 1, x = C.STORM; return { dead: Math.round(x.dead * g), fear: x.fear * g, fearAll: x.fearAll * g, trust: x.trust, trustAll: x.trustAll }; }
  /* a storehouse is only so big. A run saved before v0.5 may hold more than fits now: it keeps that, and gets no more */
  const fill = (w, have, n) => Math.max(0, Math.min(have + n, Math.max(have, WORLDS[w].cap)));
  /* stores on a world when a ship that leaves now arrives, if nothing else changes; lost = it comes too late */
  function arrival(S, w, weeks, loads) {
    const o = S.worlds[w], step = o.sw.beacons ? 1 : here(S, w).some((p) => awake(S, p) && S.people[p].task === 'grow') ? 0 : -1; let n = o.stock, empty = o.empty;
    for (let i = 1; i <= weeks; i++) {
      n = fill(w, n, step);
      for (const h of FLEET) if (S.ships[h].to === w && S.ships[h].left === i) n = fill(w, n, S.ships[h].load * C.LOAD);
      if (i === weeks) break; empty = n > 0 ? 0 : empty + 1; if (empty >= 4) return { lost: true, stock: 0, spill: 0 };
    }
    const got = fill(w, n, loads * C.LOAD); return { lost: false, stock: got, spill: n + loads * C.LOAD - got };
  }
  /* weeks until the shelves are empty if the beacons are off from now on, counting the ships on their way. null = never: Earth, or a greenhouse */
  function lasts(S, w) {
    const o = S.worlds[w]; if (WORLDS[w].stock >= 99 || here(S, w).some((p) => awake(S, p) && S.people[p].task === 'grow')) return null;
    let n = o.stock;
    for (let i = 1; i < 99; i++) {
      n = fill(w, n, -1);
      for (const h of FLEET) if (S.ships[h].to === w && S.ships[h].left === i) n = fill(w, n, S.ships[h].load * C.LOAD);
      if (n <= 0) return i;
    }
    return 99;
  }
  const unseen = (S, w) => PROOFS.filter((t) => S.truths[t].found && !S.truths[t].out && !S.worlds[w].shown[t]);

  /* ---- orders ---- */
  const price = (o, S) => o.k === 'switch' ? (S.worlds[o.w].sw[o.s] ? SWITCHES[o.s].cost : 0) : o.k === 'storm' ? C.STORM_COST : o.k === 'send' ? (o.loads || 0) * C.LOAD_COST : 0;
  const needRadio = (S, o) => (o.k === 'switch' || o.k === 'storm') && !silent(S, o.w);

  const canDo = (S, o) => en(refuse(S, o)) || null;
  function refuse(S, o) {
    if (S.over) return 'The run is over.';
    if (S.card && o.k !== 'card') return 'A message is waiting. Answer it first.';
    const w = o.w && S.worlds[o.w];
    if (w && w.lost) return WORLDS[o.w].name + ' does not answer any more.';
    if (o.k === 'switch') {
      if (!WORLDS[o.w].sw[o.s]) return 'There is nothing here to switch off.';
      if (w.sw[o.s]) {
        const need = SWITCHES[o.s].need, cost = SWITCHES[o.s].cost;
        if (w.trust < need) return 'They will not do it yet: trust is ' + Math.floor(w.trust) + ', this needs ' + need + '. Send someone to win trust, or show them a truth.';
        if (S.votes < cost) return 'Not enough votes: ' + (cost - S.votes) + ' more. Works bring votes every week.';
      }
      return null;
    }
    if (o.k === 'task') {
      const P = PEOPLE[o.p], q = S.people[o.p];
      if (!awake(S, o.p)) return P.name + ' is still asleep in the medbay: ' + wk(P.wakes - S.turn) + ' more.';
      if (q.ship) return P.name + ' is on the way to ' + WORLDS[S.ships[q.ship].to].name + '.';
      if (o.t === null) return null;
      const at = S.worlds[q.at], name = WORLDS[q.at].name;
      if (at.lost) return 'Nobody is left here to help.';
      if (o.t === 'talk' && !at.beam) return 'The Children hold no transmitter on ' + name + '.';
      if (o.t === 'cut') { if (!P.cut) return 'Only Leo and Chen can do this.'; if (!at.beam) return 'There is no stolen transmitter on ' + name + '.'; }
      if (o.t === 'grow') { if (!P.grow) return 'Only Leo can do this.'; if (WORLDS[q.at].stock >= 99) return 'Earth feeds itself.'; }
      if (o.t === 'guard' && !P.guard) return 'Only Chen can do this.';
      if (o.t === 'study') { if (!P.study) return P.name + ' is no scientist.'; if (!truthHere(S, o.p, q.at)) return studyHint(S, o.p); }
      if (!TASKS[o.t]) return 'No such task.';
      return null;
    }
    if (o.k === 'send') {
      const h = S.ships[o.ship], d = SHIPS[o.ship];
      if (h.to) return 'The ' + d.name + ' is under way: ' + wk(h.left) + ' to ' + WORLDS[h.to].name + '.';
      if (!WORLDS[o.to]) return 'Choose where it goes.';
      if (o.to === h.at) return 'The ship is already there.';
      if (o.mode !== 'drift' && o.mode !== 'torch') return 'Choose how it flies.';
      const crew = o.crew || [], n = o.loads || 0;
      if (!Number.isInteger(n) || n < 0) return 'Only whole loads.';
      /* a dead world can still be reached to bring your own people home */
      if (S.worlds[o.to].lost && (n || !here(S, o.to).length)) return WORLDS[o.to].name + (n ? ' has nobody left to feed.' : ' does not answer any more.');
      if (crew.length > d.seats) return 'Only ' + d.seats + ' seats.';
      for (const p of crew) { if (S.people[p].at !== h.at || S.people[p].ship) return PEOPLE[p].name + ' is not here.'; if (!awake(S, p)) return PEOPLE[p].name + ' cannot travel yet.'; }
      if (n > d.loads) return 'The hold takes ' + d.loads + ' loads.';
      if (n && !WORLDS[h.at].yard) return 'Stores are loaded at Earth, Mars or Callisto only.';
      if (n && S.worlds[h.at].lost) return 'Nobody is left on ' + WORLDS[h.at].name + ' to load stores.';
      if (n && WORLDS[o.to].stock >= 99) return 'Earth feeds itself. Send the ship without stores.';
      if (n * C.LOAD_COST > S.votes) return 'Not enough votes for the stores: ' + (n * C.LOAD_COST - S.votes) + ' more.';
      return null;
    }
    if (o.k === 'storm') {
      if (!w.beam) return 'There is no stolen transmitter here.';
      if (S.votes < C.STORM_COST) return 'Not enough votes: ' + (C.STORM_COST - S.votes) + ' more.';
      return null;
    }
    if (o.k === 'show') {
      if (!S.truths[o.t].found) return 'This truth has not been found yet.';
      if (S.truths[o.t].out) return 'Everyone has read it already.';
      if (w.shown[o.t]) return WORLDS[o.w].name + ' has seen it already.';
      if (!silent(S, o.w)) return 'Nobody of yours is on ' + WORLDS[o.w].name + ' to show it. Bring someone by ship.';
      return null;
    }
    if (o.k === 'showall') { const t = unseen(S, o.w)[0]; return t ? refuse(S, { k: 'show', w: o.w, t }) : 'There is nothing new to show them.'; }
    if (o.k === 'publish') return !S.truths[o.t].found ? 'This truth has not been found yet.' : S.truths[o.t].out ? 'It is out already.' : null;
    if (o.k === 'card') {
      if (!S.card) return 'No message is waiting.';
      const op = CARDS[S.card].opts[o.i]; if (!op) return 'No such answer.';
      if ((op.eff.votes || 0) < 0 && S.votes < -op.eff.votes) return 'Not enough votes: ' + (-op.eff.votes - S.votes) + ' more.';
      return null;
    }
    return 'No such order.';
  }
  function studyHint(S, p) {
    const open = PROOFS.filter((t) => !S.truths[t].found && TRUTHS[t].by.includes(p));
    if (!open.length) return PEOPLE[p].name + ' has found everything there was to find.';
    return 'Nothing to find here. ' + open.map((t) => TRUTHS[t].name + ': ' + TRUTHS[t].at.map((x) => WORLDS[x].name).join(' or ') + (TRUTHS[t].after && !S.truths[TRUTHS[t].after].found ? ', after ' + low(TRUTHS[t].after) : '')).join('. ') + '.';
  }

  /* "Moon" takes an article inside a sentence, and only there */
  const en = (t) => t && t.replace(/\b(to|on|On|for|at|or|from|reached|reaches|because) Moon\b/g, '$1 the Moon').replace(/(^|[.?!:] )Moon (?=[a-z])/g, '$1The Moon ');
  const note = (S, kind, text, w) => { S.log.push({ t: S.turn, kind, text: en(text), w: w || null }); if (S.log.length > 160) S.log.shift(); };
  /* moments for the end sheet. big 2 = turned the run, 1 = mattered, 0 = an answer to a message */
  const key = (S, text, big) => { S.keys.push({ t: S.turn, text: en(text), big: big === undefined ? 1 : big }); };
  /* the n moments that tell the run best, in their order */
  function story(S, n) { const a = S.keys.map((k, i) => ({ k, i, big: k.big === undefined ? 1 : k.big })); return a.sort((x, y) => y.big - x.big || y.i - x.i).slice(0, n).sort((x, y) => x.i - y.i).map((x) => x.k); }
  function dropTask(S, w, t) { for (const p of CREW) if (S.people[p].at === w && S.people[p].task === t) S.people[p].task = null; }
  function endBeam(S, w) { S.worlds[w].beam = null; S.worlds[w].gather = 0; dropTask(S, w, 'talk'); dropTask(S, w, 'cut'); }

  function apply(S, e) {
    if (e.votes) S.votes = Math.max(0, S.votes + e.votes);
    if (e.fix) S.fix = clamp(S.fix + e.fix, 0, 99);
    if (e.noise) S.noise += e.noise;
    const one = (id, x) => {
      const o = S.worlds[id]; if (o.lost) return;
      if (x.trust) o.trust = clamp(o.trust + x.trust, 0, 100);
      if (x.fear) o.fear = clamp(o.fear + x.fear, 0, 100);
      if (x.stock && WORLDS[id].stock < 99) o.stock = fill(id, o.stock, x.stock);
      if (x.talk && o.beam) { o.beam.prog += x.talk; if (o.beam.prog >= WORLDS[id].talk) { endBeam(S, id); key(S, WORLDS[id].name + ': the Children switched it off themselves'); } }
    };
    if (e.all) for (const id of ORDER) one(id, e.all);
    if (e.w) for (const id of Object.keys(e.w)) one(id, e.w[id]);
    if (e.beam && !e.beam[1] && S.worlds[e.beam[0]].beam) { endBeam(S, e.beam[0]); S.storms++; }
    if (e.dead) S.dead += e.dead;
  }
  /* what a sudden noise does to the quiet: said on every button that makes one */
  function breaks(S, n) { const now = loud(S).total, H = line(S); return now > H || !n ? '' : now + n > H ? ', over the line' + (S.quiet ? (S.quiet === 1 ? ': the week of quiet is lost' : ': the ' + S.quiet + ' weeks of quiet are lost') : '') : ', still under the line'; }
  /* the words under an option come from the same data that apply() uses */
  /* with S it leaves out dead worlds and says what the Fix can really do */
  function describe(e, S) {
    /* stores that do not fit are not promised */
    const fits = (id, n) => S ? fill(id, S.worlds[id].stock, n) - S.worlds[id].stock : n;
    const out = [], sg = (n) => (n > 0 ? '+' : '') + n, fix = e.fix && S ? round1(clamp(S.fix + e.fix, 0, 99) - S.fix) : e.fix;
    if (e.beam) out.push(WORLDS[e.beam[0]].name + ': transmitter goes silent');
    if (e.dead) out.push(e.dead + ' people die');
    if (e.votes) out.push(sg(e.votes) + ' votes');
    if (e.noise) out.push(sg(e.noise) + ' noise this week' + (S ? breaks(S, e.noise) : ''));
    if (e.fix) out.push('Fix ' + sg(fix));
    const part = (x, id) => [x.trust && 'trust ' + sg(x.trust), x.fear && 'fear ' + sg(x.fear), x.stock && 'stores ' + (id && fits(id, x.stock) !== x.stock ? (fits(id, x.stock) ? sg(fits(id, x.stock)) + (Math.abs(fits(id, x.stock)) === 1 ? ' week' : ' weeks') + ', no more ' + (x.stock > 0 ? 'fits' : 'is there') : x.stock > 0 ? 'are full' : 'are empty already') : sg(x.stock) + (Math.abs(x.stock) === 1 ? ' week' : ' weeks')), x.talk && 'the talks move on by ' + x.talk].filter(Boolean).join(', ');
    if (e.w) for (const id of Object.keys(e.w)) if (!S || !S.worlds[id].lost) out.push(WORLDS[id].name + ': ' + part(e.w[id], id));
    if (e.all) out.push('Every world: ' + part(e.all));
    return out;
  }

  function show(S, w, t) {
    const T = TRUTHS[t], o = S.worlds[w]; o.shown[t] = true; o.trust = clamp(o.trust + T.trust, 0, 100);
    if (T.calm) o.fear = clamp(o.fear - T.calm, 0, 100);
  }
  function act(S, o) {
    const why = canDo(S, o); if (why) return { ok: false, why };
    let said = '';
    if (needRadio(S, o)) { S.noise += C.RADIO; S.radios++; }
    S.votes -= price(o, S);
    if (o.k === 'switch') {
      const w = S.worlds[o.w]; w.sw[o.s] = !w.sw[o.s];
      said = WORLDS[o.w].name + ': ' + SWITCHES[o.s].name.toLowerCase() + (w.sw[o.s] ? ' on.' : ' off.');
    } else if (o.k === 'task') {
      S.people[o.p].task = o.t; said = PEOPLE[o.p].name + ': ' + (o.t ? TASKS[o.t].name.toLowerCase() : 'waits') + '.';
    } else if (o.k === 'send') {
      const h = S.ships[o.ship], n = travel(S, o.ship, o.to, o.mode);
      Object.assign(h, { from: h.at, to: o.to, total: n, left: n, mode: o.mode === 'torch' ? 'torch' : 'drift', load: o.loads || 0, sent: S.turn });
      for (const p of o.crew || []) Object.assign(S.people[p], { ship: o.ship, at: null, task: null });
      h.at = null; said = SHIPS[o.ship].name + ' leaves for ' + WORLDS[o.to].name + ', ' + wk(n) + '.';
    } else if (o.k === 'storm') {
      const x = stormEffect(S, o.w); endBeam(S, o.w); S.storms++; S.dead += x.dead;
      for (const id of alive(S)) { const w = S.worlds[id], at = id === o.w; w.fear = clamp(w.fear + (at ? x.fear : x.fearAll), 0, 100); w.trust = clamp(w.trust - (at ? x.trust : x.trustAll), 0, 100); }
      said = WORLDS[o.w].name + ': stormed. ' + x.dead + ' dead.'; key(S, said, 2);
    } else if (o.k === 'show') {
      show(S, o.w, o.t); said = WORLDS[o.w].name + ' has seen ' + low(o.t) + ': trust +' + TRUTHS[o.t].trust + '.';
    } else if (o.k === 'showall') {
      const all = unseen(S, o.w); for (const t of all) show(S, o.w, t);
      said = WORLDS[o.w].name + ' has seen ' + all.map(low).join(', ') + ': trust +' + all.reduce((n, t) => n + TRUTHS[t].trust, 0) + '.';
    } else if (o.k === 'publish') {
      const T = TRUTHS[o.t]; S.truths[o.t].out = true; S.noise += C.PUBLISH;
      for (const id of alive(S)) { const w = S.worlds[id]; if (!w.shown[o.t]) { w.trust = clamp(w.trust + Math.round(T.trust * 0.6), 0, 100); w.fear = clamp(w.fear + T.fear - (T.calm || 0) / 2, 0, 100); w.shown[o.t] = true; } }
      said = T.name + (T.many ? ' are' : ' is') + ' out on every channel.'; key(S, said);
    } else if (o.k === 'card') {
      const c = CARDS[S.card], op = c.opts[o.i]; S.votes += price(o, S); apply(S, op.eff);
      said = c.title + ': ' + op.t[0].toLowerCase() + op.t.slice(1) + '.'; key(S, said, op.eff.dead ? 2 : 0); S.card = null;
    }
    note(S, 'order', said, o.w || o.to || null);
    return { ok: true, said: en(said) };
  }

  /* ---- the week ---- */
  function next(S) {
    if (S.over || S.card) return { ok: false, why: S.card ? 'A message is waiting. Answer it first.' : 'The run is over.' };
    const L = loud(S), f = forecast(S), was = { fix: S.fix, votes: S.votes }, broke = S.quiet && !f.quiet ? { n: S.quiet, why: heard(S, L, f.line), text: 'We were heard: noise ' + round1(L.total) + ', line ' + f.line } : null;
    S.hist.push({ t: S.turn, loud: L.total, fix: round1(S.fix), line: f.line });
    for (const w of ORDER) { S.worlds[w].sum += worldNoise(S, w); if (S.worlds[w].beam) S.worlds[w].sang++; }
    S.fix = f.fix; S.quiet = f.quiet; S.votes = f.votes;
    const talks = {}; for (const w of alive(S)) talks[w] = S.worlds[w].beam ? talkRate(S, w) : 0;
    for (const w of alive(S)) {
      const o = S.worlds[w], x = f.worlds[w];
      o.stock = x.after; o.fear = clamp(o.fear + x.fear, 0, 100); o.trust = clamp(o.trust + x.trust, 0, 100);
    }
    S.turn++; S.noise = 0;
    if (S.turn === C.CLOSE_AT) { note(S, 'bad', 'It is close now. In every week over the line its Fix climbs faster than the week before.'); key(S, 'It is close', 1); }
    if (S.quiet === 1) { note(S, 'good', 'We are under the line. The quiet begins.'); key(S, 'Under the line', 2); }
    if (broke) {
      note(S, 'bad', broke.text + ', because ' + broke.why + '. ' + (broke.n > 1 ? 'The ' + broke.n + ' weeks of quiet are lost.' : 'The week of quiet is lost.'));
      if (broke.n < 3) { const i = S.keys.map((k) => k.text).lastIndexOf('Under the line'); if (i >= 0) S.keys.splice(i, 1); } else key(S, 'Heard after ' + wk(broke.n) + ' of quiet, because ' + broke.why, 2);
      if (!S.best || broke.n >= S.best.n) S.best = { n: broke.n, t: S.turn, why: en(broke.why) };
    }
    /* ships first: a load that comes in the last week still saves the world */
    for (const h of FLEET) sail(S, h);
    for (const w of alive(S)) worldEvents(S, w, talks[w]);
    for (const p of CREW) study(S, p);
    for (const p of CREW) if (PEOPLE[p].wakes === S.turn) note(S, 'good', PEOPLE[p].name + ' is awake on ' + WORLDS[S.people[p].at].name + '.', S.people[p].at);
    finish(S);
    S.week = { noise: [L.total, loud(S).total], fix: round1(S.fix - was.fix), votes: S.votes - was.votes };
    if (!S.over) { mark(S); deal(S); }
    return { ok: true };
  }
  /* why a quiet ended, in half a sentence */
  function heard(S, L, H) {
    const cry = alive(S).find((w) => S.worlds[w].stock <= 0), sing = alive(S).find((w) => S.worlds[w].beam && !S.worlds[w].beam.weeks && S.turn), slip = alive(S).find((w) => S.worlds[w].slip === S.turn);
    if (cry) return WORLDS[cry].name + ' had empty shelves and called for help';
    if (sing) return 'the Children took ' + WORLDS[sing].dishName;
    if (L.words && L.total - L.words <= H) return 'of the words spoken that week';
    if (L.ships && L.total - L.ships <= H) return 'a ship flew under torch';
    if (slip) return WORLDS[slip].name + ' lost patience with the dark';
    return 'our noise was more than the line allows';
  }
  function worldEvents(S, w, talk) {
    const o = S.worlds[w], d = WORLDS[w], guarded = here(S, w).some((p) => S.people[p].task === 'guard');
    if (o.beam) {
      o.beam.prog += talk; o.beam.weeks++;
      const cutters = here(S, w).filter((p) => S.people[p].task === 'cut');
      if (o.beam.prog >= d.talk) { endBeam(S, w); note(S, 'good', d.name + ': the Children switched ' + d.dishName + ' off themselves.', w); key(S, d.name + ': talked out'); }
      else if (cutters.length) {
        o.beam.cut = (o.beam.cut || 0) + 1;
        if (o.beam.cut >= C.CUT_WEEKS) {
          if (rand(S.seed, S.turn, 'cut' + w) < C.CUT_RISK) { o.beam.cut = 0; o.fear = clamp(o.fear + 14, 0, 100); o.trust = clamp(o.trust - 8, 0, 100); note(S, 'bad', d.name + ': found at the cable. The transmitter still sings. Fear +14.', w); }
          else { endBeam(S, w); note(S, 'good', d.name + ': the cable is cut. ' + d.dishName[0].toUpperCase() + d.dishName.slice(1) + ' went dark.', w); key(S, d.name + ': cable cut'); }
        }
      }
    } else if (d.dish) {
      if (o.fear >= C.FEAR_RIOT && !guarded) {
        o.gather++;
        if (o.gather >= C.GATHER) { o.beam = { prog: 0, weeks: 0 }; o.gather = 0; note(S, 'bad', d.name + ': the Children have taken ' + d.dishName + '. +' + d.dish + ' noise.', w); key(S, d.name + ': transmitter seized'); }
        else note(S, 'bad', d.name + ': crowds with candles at ' + d.dishName + '. ' + wk(C.GATHER - o.gather) + ' to calm them.', w);
      } else o.gather = 0;
    }
    for (const s of SW) if (d.sw[s] && !o.sw[s] && o.trust < SWITCHES[s].need - C.SLIP) { o.sw[s] = true; o.slip = S.turn; note(S, 'bad', d.name + ' lost patience and turned its ' + SWITCHES[s].name.toLowerCase() + ' on again.', w); break; }
    if (d.stock < 99) {
      if (o.stock <= 0) {
        o.empty++;
        if (o.empty >= 4) { o.lost = true; o.beam = null; S.dead += d.name === 'Ceres' ? 90000 : d.name === 'Moon' ? 9000 : 400; for (const x of alive(S)) { const q = S.worlds[x]; q.fear = clamp(q.fear + C.LOST.fear, 0, 100); q.trust = clamp(q.trust - C.LOST.trust, 0, 100); } note(S, 'bad', d.name + ' is lost. The last message was a list of names. Every other world: fear +' + C.LOST.fear + ', trust -' + C.LOST.trust + '.', w); key(S, d.name + ' lost', 2); for (const p of here(S, w)) S.people[p].task = null; }
        else { if (o.empty === 1) key(S, d.name + ': empty shelves'); note(S, 'bad', d.name + ': the shelves are empty. They call for help, +' + C.CRY + ' noise. ' + wk(4 - o.empty) + ' left.', w); }
      } else o.empty = 0;
      if (o.stock === 3 && !o.sw.beacons && lasts(S, w) === 3) note(S, 'warn', d.name + ': stores for 3 weeks. Send a load, or turn the beacons on.', w);
    }
  }
  function study(S, p) {
    const q = S.people[p]; if (q.task !== 'study' || q.ship) return;
    const t = truthHere(S, p, q.at); if (!t) { q.task = null; return; }
    S.truths[t].prog++;
    if (S.truths[t].prog >= TRUTHS[t].weeks) { S.truths[t].found = true; S.truths[t].when = S.turn; q.task = null; note(S, 'good', 'Found: ' + TRUTHS[t].name + '. Show it on a world, or publish it.', q.at); key(S, 'Found ' + low(t)); }
  }
  function sail(S, h) {
    const x = S.ships[h]; if (!x.to) return; x.left--; if (x.left > 0) return;
    const w = x.to; x.at = w; x.to = null; x.mode = null;
    for (const p of CREW) if (S.people[p].ship === h) Object.assign(S.people[p], { at: w, ship: null });
    const o = S.worlds[w], n = x.load; x.load = 0; S.fed = (S.fed || 0) + n;
    if (n && !o.lost && WORLDS[w].stock < 99) { o.stock = fill(w, o.stock, n * C.LOAD); o.empty = 0; o.fear = clamp(o.fear - n, 0, 100); }
    note(S, 'good', SHIPS[h].name + ' has reached ' + WORLDS[w].name + (n ? ' with ' + n + (n > 1 ? ' loads' : ' load') + ' of stores.' : '.'), w);
  }
  function mark(S) {
    const m = MARKS[S.marks]; if (!m || S.fix < m.at) return;
    S.marks++; apply(S, m.eff); const gone = S.worlds.triton.lost; S.news = { from: gone ? 'The Commission, Geneva' : 'Triton, Deep Sky Observatory', title: m.title, text: gone && m.gone || m.text, eff: describe(m.eff, S) }; note(S, 'bad', m.title + '. Fix ' + Math.round(S.fix) + '.'); key(S, m.title, 2);
  }
  /* messages come on fixed weeks, and on fixed weeks of an unbroken quiet; which one is a hash of seed and week, so they disturb no other draw */
  function deal(S) {
    const free = (c, k) => !S.seen[c] && S.turn >= (k.from || 0) && S.turn <= (k.until || 99) && (!k.when || k.when(S));
    const late = HOLD_CARDS.includes(S.quiet) ? DECK.filter((c) => CARDS[c].hold && CARDS[c].hold <= S.quiet && free(c, CARDS[c])) : [];
    const fit = late.length ? late : CARD_WEEKS.includes(S.turn) ? DECK.filter((c) => !CARDS[c].hold && free(c, CARDS[c])) : [];
    if (!fit.length) return;
    const pick = S.turn === 2 && fit.includes('brandt') ? 'brandt' : fit[Math.floor(rand(S.seed, S.turn, 'card') * fit.length)];
    S.seen[pick] = S.turn; S.card = pick;
  }
  function finish(S) {
    const lost = ORDER.filter((w) => S.worlds[w].lost).length;
    if (S.fix >= 100) S.over = { won: false, why: 'fix' };
    else if (lost >= C.LOST_MAX) S.over = { won: false, why: 'lost' };
    else if (S.quiet >= holdNeed(S)) S.over = { won: true, why: lost ? 'price' : S.storms ? 'force' : 'clean' };
    else if (S.turn >= C.WEEKS) S.over = { won: false, why: 'year' };
    if (S.over) S.over.turn = S.turn;
  }
  const ENDS = {
    fix:   ['It has the line', 'The stars went out in a straight row, and at the end of the row was us.'],
    lost:  ['The dark between', 'We made it quiet. We made it quiet the way a house is quiet when nobody lives there.'],
    year:  ['Still on the line', 'A year of asking. It is still coming, and the Commission has nothing left to ask with.'],
    clean: ['Nobody answered', 'Eight worlds held their breath, and the stars came back one at a time. Nobody was forced. Nobody starved.'],
    force: ['The quiet, by force', 'The stars came back. So did the names of the people who were shot at the transmitters.'],
    price: ['Quiet, at a price', 'The stars came back. Not every light on our side did.']
  };
  /* one or two lines computed from this run */
  function nextTime(S) {
    const out = [], total = ORDER.reduce((n, w) => n + S.worlds[w].sum, 0) || 1, top = ORDER.slice().sort((a, b) => S.worlds[b].sum - S.worlds[a].sum)[0];
    const sang = ORDER.slice().sort((a, b) => S.worlds[b].sang * (WORLDS[b].dish || 0) - S.worlds[a].sang * (WORLDS[a].dish || 0))[0];
    if (S.best && S.best.n >= 3) out.push('Your longest quiet was ' + S.best.n + ' of ' + holdNeed(S) + ' weeks. It ended in week ' + S.best.t + ', because ' + S.best.why + '.');
    if (S.over && S.over.why === 'lost') out.push('Worlds with the beacons off eat one week of stores a week. Fill them first, or send loads: ' + ORDER.filter((w) => S.worlds[w].lost).map((w) => WORLDS[w].name).join(', ') + ' ran dry.');
    if (S.worlds[sang].sang > 8) out.push('The transmitter on ' + WORLDS[sang].name + ' sang for ' + S.worlds[sang].sang + ' weeks. Send your best talker there first.');
    if (S.radios > 12) out.push('You gave ' + S.radios + ' orders by radio, ' + C.RADIO + ' noise each. A person on the spot orders in silence.');
    const never = PROOFS.filter((t) => !S.truths[t].found); if (never.length >= 4) out.push((never.length === 5 ? 'None of the 5 truths was found.' : 'Only 1 of 5 truths was found.') + ' Each one opens switches on every world you show it to.');
    if (out.length < 2) out.push(WORLDS[top].name + ' made ' + Math.round(100 * S.worlds[top].sum / total) + '% of all the noise.');
    return out.slice(0, 2).map(en);
  }

  const api = { D, SW, rand, create, angle, pos, travel, here, awake, alive, silent, worldNoise, loud, line, holdNeed, income, worldWeek, forecast, talkRate, truthHere, price, needRadio, studyWeeks, cutWeeks, workLeft, stormEffect, arrival, lasts, breaks, story, unseen, low, canDo, en, act, describe, next, ENDS, nextTime, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rules = api;
})(typeof window !== 'undefined' ? window : globalThis);
