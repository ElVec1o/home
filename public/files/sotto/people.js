/* The 46 figures. They only show what the simulation says; nothing here changes the game state. */
(function () {
  'use strict';
  const A = window.Art, R = A.byId;
  const PAL = ['#8a5a60', '#58707f', '#767050', '#9a6a3a', '#6a5a80', '#4f7a6a'];
  const HAIR = ['#2a1d16', '#6a4526', '#17110d', '#b9b4ac', '#8a4a28'];
  const SLEEP_SPOTS = (() => {
    const out = [];
    for (let i = 0; i < 6; i++) out.push({ room: 'resA', x: R.resA.x + 30 + i * 94 });
    for (let i = 0; i < 4; i++) out.push({ room: 'resA2', x: R.resA2.x + 36 + i * 82 });
    for (let i = 0; i < 11; i++) out.push({ room: 'resB', x: R.resB.x + 30 + i * 50 });
    return out;
  })();

  function make(s) {
    const out = [];
    const add = (o, i) => {
      const h = A.hash(i * 7.3 + 1);
      const bed = SLEEP_SPOTS[i % SLEEP_SPOTS.length];
      const a = Object.assign({
        n: i, skin: A.SKIN[Math.floor(A.hash(i + 2) * 5)], hair: HAIR[Math.floor(A.hash(i + 3) * 5)], body: PAL[i % PAL.length],
        bed, bunkTop: Math.floor(i / SLEEP_SPOTS.length) % 2, room: bed.room, lv: R[bed.room].lv, x: bed.x + (h - 0.5) * 30, y: R[bed.room].floor,
        face: 1, act: 'walk', moving: false, think: h, goal: null, speed: 40 + h * 16
      }, o);
      out.push(a);
    };
    s.techs.forEach((t, i) => add({ id: t.id, role: 'tech', skill: t.skill, name: t.name, body: A.SKILL_COLOR[t.skill], belt: true, speed: 62 }, i));
    for (let i = 0; i < Data.V.hands; i++) add({ id: 'h' + i, role: 'hand', idx: i, belt: true }, 9 + i);
    for (let i = 0; i < Data.V.people - 9 - Data.V.hands; i++) add({ id: 'r' + i, role: 'res', idx: i, child: i < 6 }, 29 + i);
    return out;
  }

  const spot = (room, a, lo, hi) => R[room].x + R[room].w * (lo + (hi - lo) * A.hash(a.n * 3.7 + Math.floor(a.think * 13)));
  const go = (room, x, act, extra) => Object.assign({ room, x, act }, extra || {});
  const sleep = a => go(a.bed.room, a.bed.x, 'sleep', { lift: a.bunkTop ? 22 : 0 });

  const WORK = { inspect: ['reactor', 0.08, 0.92], coolers: ['winch', 0.28, 0.55], grid: ['grid', 0.15, 0.9], bay: ['grow', 0.62, 0.94], teach: ['school', 0.1, 0.42] };
  const LADDER_GAP = 36;                 // drawing units between two climbers going the same way (stage3d: 0.05 m each, so 1.8 m)
  const ROUNDS = ['reactor', 'grid', 'air', 'ice', 'pump', 'airlock', 'bench'];

  /* the fault someone on maintenance goes to: the same pick sim.js work() makes */
  const faultFor = (s, t) => Sim.faultFor(s, t);

  function techGoal(s, a, ctx) {
    const t = s.techs.find(q => q.id === a.id);
    a.hurt = t.out > 0; a.tired = t.fatigue > 55 && !a.hurt;
    // the room the keyholder pointed at, for as long as the simulation still has them on that job
    const o = ctx.ordered[a.id], post = o && o.room && o.job === t.job && o.target === (t.target || null) ? o.room : null;
    const fresh = o && (!o.arrived || ctx.t - o.at < ctx.watch);          // an order is not dropped for bedtime
    const there = act => go(post, R[post].x + R[post].w * (0.2 + 0.6 * A.hash(a.n * 2.9 + 1)), act);
    if (a.hurt) return go('care', R.care.x + 42 + (a.n % 3) * 66, 'sleep', { lift: 4 });
    if (t.resting) return sleep(a);
    if (t.job === 'rest') return post && fresh ? there('sit') : ctx.night > 0.4 ? sleep(a) : go(a.bed.room, a.bed.x + 20, 'sit');
    if (ctx.night > 0.75 && s.policy.shift !== 'long' && !(post && fresh)) return sleep(a);
    if (t.job === 'maintain') {
      const open = faultFor(s, t);
      if (open) { const r = A.FAULT_ROOM[open.kind]; return go(r, R[r].x + 24 + (a.n % 4) * 24, 'work'); }
      if (post) return there('work');
      const r = ROUNDS[(a.n + Math.floor((ctx.t + a.n * 4) / 9)) % ROUNDS.length];
      return go(r, spot(r, a, 0.2, 0.8), 'walk');
    }
    if (t.job === 'plant' && !post) {
      const r = s.plant.stage === 'part' ? 'bench' : 'pump';
      return go(r, R[r].x + 18 + (a.n % 3) * (r === 'bench' ? 40 : 30), 'work');
    }
    if (post) return there('work');
    const w = WORK[t.job];
    return go(w[0], R[w[0]].x + R[w[0]].w * (w[1] + (w[2] - w[1]) * ((a.n % 3) / 2)), 'work');
  }

  /* how many of each crew are really at work: when an event has taken people away the simulation thins every crew
     alike (sim.js working()), so the figures do too; whole people, largest remainders first, adding up to those free */
  const CREWS = ['winch', 'farm', 'shop', 'care'];
  function crews(s) {
    const exact = {}, out = {};
    let left = Math.min(Sim.handsUsed(s), Sim.availableHands(s));
    for (const k of CREWS) { exact[k] = Sim.working(s, k); out[k] = Math.floor(exact[k] + 1e-9); left -= out[k]; }
    for (const k of CREWS.slice().sort((p, q) => (exact[q] - out[q]) - (exact[p] - out[p]))) if (left > 0 && out[k] < s.hands[k]) { out[k]++; left--; }
    return out;
  }

  function handGoal(s, a, ctx) {
    let i = a.idx;
    const at = crews(s);
    for (const [key, room, lo, hi] of [['winch', 'winch', 0.08, 0.75], ['farm', 'grow', 0.04, 0.95], ['shop', 'bench', 0.1, 0.95], ['care', 'care', 0.05, 0.9]]) {
      if (i < at[key]) {
        if (ctx.night > 0.75 && s.policy.shift !== 'long') return sleep(a);
        return go(room, R[room].x + R[room].w * (lo + (hi - lo) * ((i + 0.5) / Math.max(1, at[key]))), key === 'care' ? 'sit' : 'work');
      }
      i -= at[key];
    }
    // those an event has taken: walking the runs, closing off a level, sitting with someone
    if (i < Data.V.hands - Sim.availableHands(s)) {
      const r = ['care', 'airlock', 'algae'][a.idx % 3];
      return go(r, spot(r, a, 0.1, 0.9), r === 'care' ? 'sit' : 'work');
    }
    return idleGoal(s, a, ctx);
  }

  function idleGoal(s, a, ctx) {
    const mood = s.support, pick = A.hash(a.n * 5.1 + Math.floor((ctx.t + a.n * 2.3) / 11));
    a.bubble = '';
    if (ctx.night > 0.5) return sleep(a);
    if (mood < Data.V.removalSupport + 8 && a.n % 3 !== 0 && !a.child) {
      a.bubble = pick > 0.55 ? '!' : '';
      return go('council', R.council.x + 20 + (a.n * 23) % (R.council.w - 40), 'argue');
    }
    if ((s.policy.food || s.policy.water) && a.n % 3 === 0) return go('mess', R.mess.x + 436 - (Math.floor(a.n / 3) % 14) * 17, mood < 40 ? 'slump' : 'walk', { queue: true });
    if (mood < 42 && pick < 0.35) return go(a.bed.room, a.bed.x + 18, 'slump');
    const r = a.child ? ['resA', 'resB', 'mess', 'school'][Math.floor(pick * 4)] : ['resA', 'resB', 'mess', 'mess', 'resA2', 'algae', 'airlock', 'store'][Math.floor(pick * 8)];
    if (mood > 52 && pick > 0.7) a.bubble = '…';
    return go(r, spot(r, a, 0.06, 0.94), r === 'mess' && pick > 0.4 ? 'sit' : 'walk');
  }

  /* dt: seconds of movement; ctx: {t, night, ordered:{id: until}, paused, pace} */
  function update(agents, s, dt, ctx) {
    const mood = Math.max(0.65, Math.min(1.15, 0.6 + s.support / 110));
    for (const a of agents) {
      a.think -= dt * 0.12; if (a.think < 0) a.think += 1;
      a.bubble = a.role === 'res' || a.role === 'hand' ? a.bubble : '';
      const g = a.role === 'tech' ? techGoal(s, a, ctx) : a.role === 'hand' ? handGoal(s, a, ctx) : idleGoal(s, a, ctx);
      if (a.role === 'hand' && g.act === 'work') a.bubble = '';
      // even paused, an order is carried out to the end, and nobody is left hanging on the ladder
      const o = ctx.ordered[a.id], onLadder = a.act === 'climb' && Math.abs(a.x - A.SHAFT) < 0.5;
      const move = !ctx.paused || !!(o && !o.arrived) || onLadder;
      const room = R[g.room], step = a.speed * mood * dt * (move ? ctx.pace : 0);
      a.moving = false;
      // floors are only ever changed on the ladder: get up, walk to the shaft, and only there go up or down
      if (a.lv !== room.lv || (onLadder && a.y !== room.floor)) {
        const dir = Math.sign(room.floor - (onLadder ? a.y : A.LEVELS[a.lv].floor));
        // one at a time on the rungs: nobody starts or goes on while someone going the same way is less than a body's height ahead
        const clear = () => {                     // how far this one may climb before closing on the one ahead
          let free = Infinity;
          for (const b of agents) {
            if (b === a || b.act !== 'climb' || b.climbDir !== dir || Math.abs(b.x - A.SHAFT) >= 0.5) continue;
            const ahead = (b.y - a.y) * dir;
            if (ahead > 0 || (ahead === 0 && b.n < a.n)) free = Math.min(free, ahead - LADDER_GAP);
            else if (!onLadder && -ahead < LADDER_GAP) free = 0;          // nor step on just in front of someone coming up the same way
          }
          return free;
        };
        const busy = () => clear() <= 0;
        if (!onLadder && Math.abs(a.x - A.SHAFT) > 1.5) {
          if (!move) continue;
          a.y = A.LEVELS[a.lv].floor;                                   // out of the bunk or off the stool first
          // with the foot of the ladder taken, wait a few steps back from it, each at their own place in the queue
          const side = Math.sign(a.x - A.SHAFT), back = 12 + (a.n % 5) * 8;
          const stop = Math.abs(a.x - A.SHAFT) <= back + step + 0.5 && busy() ? A.SHAFT + side * Math.min(back, Math.abs(a.x - A.SHAFT)) : A.SHAFT;
          const d = stop - a.x; a.x += Math.sign(d) * Math.min(Math.abs(d), step); a.face = Math.sign(A.SHAFT - a.x) || 1; a.act = 'walk'; a.moving = step > 0 && Math.abs(d) > 0.01;
        } else if (move) {
          const free = clear();
          if (free <= 0) { if (!onLadder) a.act = 'walk'; continue; }       // held at the foot, or on the rungs below the one ahead
          a.x = A.SHAFT; a.act = 'climb'; a.climbDir = dir;
          const d = room.floor - a.y;
          a.y += dir * Math.min(Math.abs(d), step, free); a.moving = step > 0;
          if (a.y === room.floor) { a.lv = room.lv; a.act = 'walk'; }
        }
        continue;
      }
      const d = g.x - a.x;
      if (Math.abs(d) > 1.5) {
        a.y = room.floor; a.act = 'walk'; a.x += Math.sign(d) * Math.min(Math.abs(d), step); a.face = Math.sign(d); a.moving = step > 0;
      } else {
        a.act = g.act; a.y = room.floor - (g.lift || 0);
        if (o) o.arrived = true;
        if (g.act === 'work' || g.queue) a.face = 1;
      }
    }
  }

  window.People = { make, update, faultFor, crews };
})();
