/* Two voices. hint(S) is for the player: it names the most pressing problem and the world, never what to do about it.
   advice(S) is the studio's own plan, played by the "taught" bot in test.js to keep the levels honest; the page does not show it. Reads the state, never changes it.
   Returns { order, text, w } or null when the best thing is to let the week pass. */
(function (root) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./rules.js') : root.Rules;
  const { WORLDS, ORDER, PEOPLE, CREW, TASKS, SHIPS, FLEET, TRUTHS, PROOFS, SWITCHES, C } = R.D;
  const ok = (S, o) => R.canDo(S, o) === null;

  /* what is worth doing for person p on world w */
  function bestTask(S, p, w) {
    const o = S.worlds[w], P = PEOPLE[p]; if (o.lost) return null;
    const cand = [];
    if (o.beam && P.talk >= 2) cand.push(['talk', 60 + (P.talk + (WORLDS[w].tieP === p ? WORLDS[w].tieV : 0)) * 6 + WORLDS[w].dish]);
    if (o.beam && P.cut) cand.push(['cut', 62]);
    if (P.study && R.truthHere(S, p, w)) cand.push(['study', 74]);
    if (o.fear > 52) cand.push(['calm', o.fear * 0.55 + P.calm * 7]);
    if (o.trust < 72) cand.push(['trust', (72 - o.trust) * 0.8 + P.trust * 7 + (w === 'earth' ? 14 : 0)]);
    if (P.grow && !o.sw.beacons && o.stock < 7) cand.push(['grow', 66]);
    cand.sort((a, b) => b[1] - a[1]);
    return cand[0] || null;
  }
  const holdLeft = (S) => R.holdNeed(S) - S.quiet, under = (S) => R.loud(S).total <= R.line(S);
  const coming = (S, w) => FLEET.some((h) => S.ships[h].to === w && S.ships[h].load && S.ships[h].left <= S.worlds[w].stock + 2);
  /* a dark world that will be empty before the quiet is over: the ship that helps it most, sent so that the stores fit when they come */
  function feed(S) {
    let best = null; const need = holdLeft(S);
    for (const w of R.alive(S)) {
      const o = S.worlds[w], have = o.sw.beacons ? null : R.lasts(S, w); if (have === null || have >= need) continue;
      for (const h of FLEET) {
        const x = S.ships[h]; if (x.to || x.at === w || !WORLDS[x.at].yard) continue;
        for (const mode of ['drift', 'torch']) for (let loads = 1; loads <= SHIPS[h].loads; loads++) {
          const order = { k: 'send', ship: h, to: w, mode, crew: [], loads }; if (!ok(S, order)) continue;
          const n = R.travel(S, h, w, mode), a = R.arrival(S, w, n, loads); if (a.lost || a.spill > 1 || n >= need + 1) continue;
          if (mode === 'torch' && under(S) && R.loud(S).total + C.TORCH > R.line(S) - 0.1 * n) continue;
          const v = 40 + 4 * Math.min(need, loads * C.LOAD) - 5 * Math.max(0, n - have) - 2 * a.spill - loads - (mode === 'torch' ? 4 : 0) - n;
          if (!best || v > best.v) best = { v, order, w, text: 'Send stores to ' + WORLDS[w].name + '.' };
        }
      }
    }
    return best;
  }
  /* a ship at a yard can feed somebody; one elsewhere, with nobody waiting for it, goes to the nearest */
  function toYard(S) {
    if (!R.alive(S).some((w) => { const n = S.worlds[w].sw.beacons ? null : R.lasts(S, w); return n !== null && n < R.holdNeed(S); })) return null;
    let best = null;
    for (const h of FLEET) { const x = S.ships[h]; if (x.to || (WORLDS[x.at].yard && !S.worlds[x.at].lost)) continue;
      for (const to of R.alive(S)) if (WORLDS[to].yard) { const n = R.travel(S, h, to, 'drift'), order = { k: 'send', ship: h, to, mode: 'drift', crew: [], loads: 0 }; if (n < 6 && ok(S, order) && (!best || n < best.n)) best = { n, order, w: to, text: 'Bring the ' + SHIPS[h].name + ' to a yard.' }; } }
    return best;
  }
  const VERB = { talk: 'talk the Children out', cut: 'cut the cable', study: 'find the truth hidden there', calm: 'calm the fear', trust: 'win trust', grow: 'grow food' };

  /* blind = the same plan by somebody who never looks at the stores; test.js plays it to prove that they matter */
  function advice(S, blind) {
    if (S.over || S.card) return null;
    const total = R.loud(S).total, H = R.line(S);
    /* 1. a world that is about to starve */
    if (!blind) for (const w of R.alive(S)) {
      const o = S.worlds[w];
      if (!o.sw.beacons && o.stock <= 1 && WORLDS[w].stock < 99 && !(under(S) && holdLeft(S) <= R.lasts(S, w) + 2) && !coming(S, w)) {
        const x = { k: 'switch', w, s: 'beacons' }; if (ok(S, x)) return { order: x, w, text: WORLDS[w].name + ' has stores for ' + Math.floor(o.stock) + (Math.floor(o.stock) === 1 ? ' week' : ' weeks') + '. Turn its beacons on.' };
      }
    }
    const fd = !blind && feed(S); if (fd) return fd;
    /* 2. show what we know, where we stand */
    for (const t of PROOFS) for (const w of R.alive(S)) { const x = { k: 'show', t, w }; if (ok(S, x) && S.worlds[w].trust < 86) return { order: x, w, text: 'Show ' + TRUTHS[t].name + ' on ' + WORLDS[w].name + '. It costs nothing.' }; }
    /* 3. people with nothing to do, or with something much better to do */
    for (const p of CREW) {
      const q = S.people[p]; if (q.ship || !R.awake(S, p)) continue;
      const b = bestTask(S, p, q.at), cur = q.task;
      if (b && b[0] !== cur && (!cur || (cur === 'trust' && S.worlds[q.at].trust >= 72) || (cur === 'calm' && S.worlds[q.at].fear < 34) || (cur === 'trust' && b[0] === 'calm' && S.worlds[q.at].fear > 60) || (S.worlds[q.at].beam && cur === 'trust'))) {
        const x = { k: 'task', p, t: b[0] }; if (ok(S, x)) return { order: x, w: q.at, text: PEOPLE[p].name + ' on ' + WORLDS[q.at].name + ': ' + VERB[b[0]] + '.' };
      }
    }
    /* 3b. under the line with room to spare: give the most frightened world its news and music back */
    if (under(S)) {
      const spare = R.line(S) - total - 1, w = R.alive(S).filter((x) => WORLDS[x].sw.broadcast && !S.worlds[x].sw.broadcast && S.worlds[x].fear > 56 && WORLDS[x].dish).sort((a, b) => S.worlds[b].fear - S.worlds[a].fear).find((x) => WORLDS[x].sw.broadcast + (R.silent(S, x) ? 0 : C.RADIO) <= spare);
      if (w) { const x = { k: 'switch', w, s: 'broadcast' }; if (ok(S, x)) return { order: x, w, text: 'Turn the broadcasts of ' + WORLDS[w].name + ' on: there is room under the line.' }; }
    }
    /* 4. switches, the most noise for the votes first; beacons only with stores for the whole hold */
    const sw = [];
    for (const w of R.alive(S)) for (const s of R.SW) {
      const o = S.worlds[w]; if (!o.sw[s] || !WORLDS[w].sw[s]) continue;
      const x = { k: 'switch', w, s }; if (!ok(S, x) || (s !== 'works' && o.trust < SWITCHES[s].need + 4) || o.trust < SWITCHES[s].need + 2) continue;
      const n = WORLDS[w].sw[s], radio = R.needRadio(S, x);
      if (!blind && s === 'beacons' && WORLDS[w].stock < 99 && o.stock < WORLDS[w].cap) continue;
      if (s === 'beacons' && WORLDS[w].stock < 99 && total - S.noise - futureOff(S) > H + 4) continue;
      if (s === 'broadcast' && o.fear > 48) continue;
      if (s === 'works' && total > H + 14 && S.votes < 14 && WORLDS[w].votes) continue;
      if (radio && n < 2 && total <= H) continue;
      sw.push([x, n / SWITCHES[s].cost - (radio ? 0.35 : 0) - (s === 'works' ? 0.2 : 0) + (!blind && s === 'beacons' && WORLDS[w].cap ? (WORLDS[w].cap - R.holdNeed(S)) * 0.06 : 0), radio, n]);
    }
    sw.sort((a, b) => b[1] - a[1]);
    if (total > H - 1 && sw.length) { const b = sw[0], x = b[0]; return { order: x, w: x.w, text: WORLDS[x.w].name + ' trusts you enough: turn its ' + SWITCHES[x.s].name.toLowerCase() + ' off.' + (b[2] ? ' By radio, ' + C.RADIO + ' noise this week.' : '') }; }
    /* 5. ships: take people where they are needed, bring stores where they run out */
    return shipAdvice(S, blind) || (blind ? null : toYard(S));
  }
  /* noise that trust already allows us to take away */
  function futureOff(S) { let n = 0; for (const w of R.alive(S)) for (const s of R.SW) if (s !== 'beacons' && S.worlds[w].sw[s] && S.worlds[w].trust >= SWITCHES[s].need) n += WORLDS[w].sw[s]; return n; }
  function covered(S, w, task) { return CREW.some((p) => { const q = S.people[p]; if (q.ship) return S.ships[q.ship].to === w; return q.at === w && (!task || q.task === task); }); }
  function shipAdvice(S, blind) {
    let best = null;
    for (const h of FLEET) {
      const x = S.ships[h]; if (x.to) continue;
      const free = R.here(S, x.at).filter((p) => R.awake(S, p) && (!S.people[p].task || (S.people[p].task === 'trust' && S.worlds[x.at].trust >= 60 && x.at !== 'earth')));
      for (const w of R.alive(S)) {
        if (w === x.at) continue; const o = S.worlds[w], drift = R.travel(S, h, w, 'drift'), torch = R.travel(S, h, w, 'torch');
        for (const p of free) {
          const b = bestTask(S, p, w); if (!b || covered(S, w, b[0])) continue;
          if (b[0] === 'trust' && covered(S, w)) continue;
          const mode = drift - torch >= 2 && R.loud(S).total > R.line(S) ? 'torch' : 'drift', n = mode === 'torch' ? torch : drift, v = b[1] - n * 5;
          if (v > 22 && (!best || v > best.v)) {
            const crew = [p]; const loads = !blind && WORLDS[x.at].yard && WORLDS[w].stock < 99 && !o.sw.beacons ? Math.min(SHIPS[h].loads, Math.floor((WORLDS[w].cap - o.stock + n) / C.LOAD), Math.max(0, S.votes - 4)) : 0;
            const o2 = { k: 'send', ship: h, to: w, mode, crew, loads };
            if (ok(S, o2)) best = { v, order: o2, w, text: 'Send ' + PEOPLE[p].name + ' to ' + WORLDS[w].name + ' on the ' + SHIPS[h].name + ' to ' + VERB[b[0]] + ': ' + n + (n === 1 ? ' week' : ' weeks') + ', ' + (mode === 'torch' ? 'loud' : 'silent') + '.' };
          }
        }
      }
    }
    return best;
  }
  /* the most pressing problem, in words. No order in it, and no answer */
  function hint(S) {
    if (S.over || S.card) return null; const W = (w) => WORLDS[w].name, wk = (n) => n + (n === 1 ? ' week' : ' weeks'), L = R.loud(S), H = R.line(S), live = R.alive(S), say = (w, text) => ({ w, text: R.en(text) });
    /* stores first: a world that is nearly empty, with nothing on its way in time */
    const hold = holdLeft(S), quiet = L.total <= H, dark = live.filter((w) => !S.worlds[w].sw.beacons && R.lasts(S, w) !== null && !(quiet && hold <= R.lasts(S, w))).sort((a, b) => R.lasts(S, a) - R.lasts(S, b)), thin = dark[0];
    const hungry = live.find((w) => S.worlds[w].stock <= 0); if (hungry) return say(hungry, W(hungry) + ' has nothing left to eat, and calls for help: ' + C.CRY + ' noise.');
    if (thin && R.lasts(S, thin) <= 2) return say(thin, W(thin) + ' has food for ' + wk(R.lasts(S, thin)) + '.');
    const mob = live.find((w) => S.worlds[w].gather); if (mob) return say(mob, 'On ' + W(mob) + ' frightened crowds stand around the transmitter.');
    if (quiet) {
      if (thin) return say(thin, W(thin) + ' has food for ' + wk(R.lasts(S, thin)) + '. The quiet needs ' + hold + ' more.');
      const f = R.forecast(S).worlds, tired = live.find((w) => R.SW.some((s) => WORLDS[w].sw[s] && !S.worlds[w].sw[s] && S.worlds[w].trust + 2 * f[w].trust < SWITCHES[s].need - C.SLIP));
      if (tired) return say(tired, W(tired) + ' is losing patience with the dark: trust ' + Math.floor(S.worlds[tired].trust) + '.');
      const afraid = live.filter((w) => WORLDS[w].dish && f[w].fear > 0 && S.worlds[w].fear + f[w].fear * Math.min(3, hold) >= C.FEAR_RIOT).sort((a, b) => S.worlds[b].fear - S.worlds[a].fear)[0];
      if (afraid) return say(afraid, 'Fear on ' + W(afraid) + ' is ' + Math.round(S.worlds[afraid].fear) + ' and rising. At ' + C.FEAR_RIOT + ' the crowds gather.');
      return say(null, 'We are under the line. ' + wk(hold) + ' more of this, and it loses us.');
    }
    const idle = CREW.filter((p) => { const q = S.people[p]; return R.awake(S, p) && !q.ship && !q.task && !S.worlds[q.at].lost && bestTask(S, p, q.at); });
    if (idle.length) return say(S.people[idle[0]].at, idle.length > 1 ? idle.length + ' of your people have nothing to do.' : PEOPLE[idle[0]].name + ' has nothing to do on ' + W(S.people[idle[0]].at) + '.');
    const left = CREW.find((p) => S.people[p].at && S.worlds[S.people[p].at].lost && R.awake(S, p)); if (left) return say(S.people[left].at, PEOPLE[left].name + ' is still on ' + W(S.people[left].at) + ', where nobody answers any more.');
    for (const t of PROOFS) if (S.truths[t].found && !S.truths[t].out) { const w = live.find((x) => R.silent(S, x) && !S.worlds[x].shown[t] && S.worlds[x].trust < 86); if (w) return say(w, 'On ' + W(w) + ' they do not know all that you know.'); }
    const top = live.slice().sort((a, b) => R.worldNoise(S, b) - R.worldNoise(S, a)), song = top.find((w) => S.worlds[w].beam && !R.here(S, w).some((p) => ['talk', 'cut'].includes(S.people[p].task)));
    if (song) return say(song, 'The Children are singing on ' + W(song) + ', and nobody is with them.');
    const far = top.find((w) => R.worldNoise(S, w) > 2 && !covered(S, w)); if (far) return say(far, W(far) + ' makes ' + R.worldNoise(S, far) + ' of our noise, and none of your people is there.');
    return say(top[0], W(top[0]) + ' is the loudest of us: ' + R.worldNoise(S, top[0]) + '.');
  }
  const api = { hint, advice: (S, blind) => { const a = advice(S, blind); if (a) a.text = R.en(a.text); return a; }, bestTask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Advice = api;
})(typeof window !== 'undefined' ? window : globalThis);
