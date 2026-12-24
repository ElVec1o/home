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
  const VERB = { talk: 'talk the Children out', cut: 'cut the cable', study: 'find the truth hidden there', calm: 'calm the fear', trust: 'win trust', grow: 'grow food' };

  function advice(S) {
    if (S.over || S.card) return null;
    const total = R.loud(S).total, H = R.line(S);
    /* 1. a world that is about to starve */
    for (const w of R.alive(S)) {
      const o = S.worlds[w];
      if (!o.sw.beacons && o.stock <= 2 && WORLDS[w].stock < 99 && !(S.quiet && R.holdNeed(S) - S.quiet <= o.stock + 2)) {
        const x = { k: 'switch', w, s: 'beacons' }; if (ok(S, x)) return { order: x, w, text: WORLDS[w].name + ' has stores for ' + Math.floor(o.stock) + (Math.floor(o.stock) === 1 ? ' week' : ' weeks') + '. Turn its beacons on.' };
      }
    }
    /* 2. show what we know, where we stand */
    for (const t of PROOFS) for (const w of R.alive(S)) { const x = { k: 'show', t, w }; if (ok(S, x) && S.worlds[w].trust < 86) return { order: x, w, text: 'Show ' + TRUTHS[t].name + ' on ' + WORLDS[w].name + '. It costs nothing.' }; }
    /* 3. people with nothing to do, or with something much better to do */
    for (const p of CREW) {
      const q = S.people[p]; if (q.ship || !R.awake(S, p)) continue;
      const b = bestTask(S, p, q.at), cur = q.task;
      if (b && b[0] !== cur && (!cur || (cur === 'trust' && S.worlds[q.at].trust >= 72) || (cur === 'calm' && S.worlds[q.at].fear < 30) || (S.worlds[q.at].beam && cur === 'trust'))) {
        const x = { k: 'task', p, t: b[0] }; if (ok(S, x)) return { order: x, w: q.at, text: PEOPLE[p].name + ' on ' + WORLDS[q.at].name + ': ' + VERB[b[0]] + '.' };
      }
    }
    /* 4. switches, the most noise for the votes first; beacons only with stores for the whole hold */
    const sw = [];
    for (const w of R.alive(S)) for (const s of R.SW) {
      const o = S.worlds[w]; if (!o.sw[s] || !WORLDS[w].sw[s]) continue;
      const x = { k: 'switch', w, s }; if (!ok(S, x) || (s !== 'works' && o.trust < SWITCHES[s].need + 4) || o.trust < SWITCHES[s].need + 2) continue;
      const n = WORLDS[w].sw[s], radio = R.needRadio(S, x);
      if (s === 'beacons' && WORLDS[w].stock < 99 && o.stock < C.CAP - 1) continue;
      if (s === 'beacons' && WORLDS[w].stock < 99 && total - S.noise - futureOff(S) > H + 4) continue;
      if (s === 'broadcast' && o.fear > 48) continue;
      if (s === 'works' && total > H + 14 && S.votes < 14 && WORLDS[w].votes) continue;
      if (radio && n < 2 && total <= H) continue;
      sw.push([x, n / SWITCHES[s].cost - (radio ? 0.35 : 0) - (s === 'works' ? 0.2 : 0), radio, n]);
    }
    sw.sort((a, b) => b[1] - a[1]);
    if (total > H - 1 && sw.length) { const b = sw[0], x = b[0]; return { order: x, w: x.w, text: WORLDS[x.w].name + ' trusts you enough: turn its ' + SWITCHES[x.s].name.toLowerCase() + ' off.' + (b[2] ? ' By radio, ' + C.RADIO + ' noise this week.' : '') }; }
    /* 5. ships: take people where they are needed, bring stores where they run out */
    const s5 = shipAdvice(S); if (s5) return s5;
    return null;
  }
  /* noise that trust already allows us to take away */
  function futureOff(S) { let n = 0; for (const w of R.alive(S)) for (const s of R.SW) if (s !== 'beacons' && S.worlds[w].sw[s] && S.worlds[w].trust >= SWITCHES[s].need) n += WORLDS[w].sw[s]; return n; }
  function covered(S, w, task) { return CREW.some((p) => { const q = S.people[p]; if (q.ship) return S.ships[q.ship].to === w; return q.at === w && (!task || q.task === task); }); }
  function shipAdvice(S) {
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
            const crew = [p]; const loads = WORLDS[x.at].yard && WORLDS[w].stock < 99 && o.stock < 9 ? Math.min(SHIPS[h].loads, Math.ceil((C.CAP - o.stock) / C.LOAD), Math.max(0, S.votes - 4)) : 0;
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
    const hold = R.holdNeed(S) - S.quiet, thin = live.filter((w) => WORLDS[w].stock < 99 && !S.worlds[w].sw.beacons && S.worlds[w].stock <= 3 && !(S.quiet && hold <= S.worlds[w].stock + 2)).sort((a, b) => S.worlds[a].stock - S.worlds[b].stock)[0];
    if (thin) return say(thin, W(thin) + (S.worlds[thin].stock > 0 ? ' has food for ' + wk(Math.ceil(S.worlds[thin].stock)) + '.' : ' has nothing left to eat.'));
    const mob = live.find((w) => S.worlds[w].gather); if (mob) return say(mob, 'On ' + W(mob) + ' frightened crowds stand around the transmitter.');
    if (L.total <= H) return say(null, 'We are under the line. ' + wk(hold) + ' more of this, and it loses us.');
    const idle = CREW.filter((p) => { const q = S.people[p]; return R.awake(S, p) && !q.ship && !q.task && !S.worlds[q.at].lost && bestTask(S, p, q.at); });
    if (idle.length) return say(S.people[idle[0]].at, idle.length > 1 ? idle.length + ' of your people have nothing to do.' : PEOPLE[idle[0]].name + ' has nothing to do on ' + W(S.people[idle[0]].at) + '.');
    const left = CREW.find((p) => S.people[p].at && S.worlds[S.people[p].at].lost && R.awake(S, p)); if (left) return say(S.people[left].at, PEOPLE[left].name + ' is still on ' + W(S.people[left].at) + ', where nobody answers any more.');
    for (const t of PROOFS) if (S.truths[t].found && !S.truths[t].out) { const w = live.find((x) => R.silent(S, x) && !S.worlds[x].shown[t] && S.worlds[x].trust < 86); if (w) return say(w, 'On ' + W(w) + ' they do not know all that you know.'); }
    const top = live.slice().sort((a, b) => R.worldNoise(S, b) - R.worldNoise(S, a)), song = top.find((w) => S.worlds[w].beam && !R.here(S, w).some((p) => ['talk', 'cut'].includes(S.people[p].task)));
    if (song) return say(song, 'The Children are singing on ' + W(song) + ', and nobody is with them.');
    const far = top.find((w) => R.worldNoise(S, w) > 2 && !covered(S, w)); if (far) return say(far, W(far) + ' makes ' + R.worldNoise(S, far) + ' of our noise, and none of your people is there.');
    return say(top[0], W(top[0]) + ' is the loudest of us: ' + R.worldNoise(S, top[0]) + '.');
  }
  const api = { hint, advice: (S) => { const a = advice(S); if (a) a.text = R.en(a.text); return a; }, bestTask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Advice = api;
})(typeof window !== 'undefined' ? window : globalThis);
