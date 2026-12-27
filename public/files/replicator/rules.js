/* Replicator rules. No page code here: main.js only reads the state and calls these. */
(function (root) {
  'use strict';
  const RES = {
    fe: { n: 'Iron', c: '#e09050' }, si: { n: 'Silicon', c: '#90a0b0' }, al: { n: 'Aluminium', c: '#c0c8d0' }, ti: { n: 'Titanium', c: '#60b0b0' },
    c: { n: 'Carbon', c: '#a0a0a0' }, h2o: { n: 'Water', c: '#50a0e0' }, n: { n: 'Nitrogen', c: '#80c0e0' }, s: { n: 'Sulphur', c: '#e0b020' },
    ch4: { n: 'Methane', c: '#70e070' }, pt: { n: 'Platinum', c: '#e0e0e8' }, u: { n: 'Uranium', c: '#40e060' },
  };
  const WORLDS = [
    { id: 'mercury', name: 'Mercury', order: 1, col: '#a08070', res: ['fe', 'ti'], desc: 'Scorched and rich in metals.' },
    { id: 'venus', name: 'Venus', order: 2, col: '#d4a030', res: ['c', 's'], desc: 'Poisonous air, full of carbon.' },
    { id: 'earth', name: 'Earth', order: 3, col: '#4a4a58', dead: true, desc: 'Broken by an asteroid in 2247.' },
    { id: 'moon', name: 'Luna', parent: 'earth', col: '#b8b8bc', res: ['fe', 'si', 'al', 'ti'], home: true, desc: 'The last town of humankind.' },
    { id: 'mars', name: 'Mars', order: 4, col: '#d04820', res: ['fe', 'c', 'h2o'], desc: 'Red, with ice under the ground.' },
    { id: 'phobos', name: 'Phobos', parent: 'mars', col: '#8a6a58', res: ['c', 'fe'], desc: 'A captured rock.' },
    { id: 'deimos', name: 'Deimos', parent: 'mars', col: '#9a7a66', res: ['c', 'si'], desc: 'The small outer moon.' },
    { id: 'ceres', name: 'Ceres', order: 5, col: '#98989c', res: ['h2o', 'c', 'pt'], desc: 'A dwarf world with water and platinum.' },
    { id: 'jupiter', name: 'Jupiter', order: 6, col: '#d0a060', gas: true, desc: 'Gas giant. Only its moons can be settled.' },
    { id: 'io', name: 'Io', parent: 'jupiter', col: '#e0c030', res: ['s', 'fe'], desc: 'Volcanoes and sulphur.' },
    { id: 'europa', name: 'Europa', parent: 'jupiter', col: '#c8c4b0', res: ['h2o', 'si'], desc: 'An ocean under ice.' },
    { id: 'ganymede', name: 'Ganymede', parent: 'jupiter', col: '#8a7c6a', res: ['fe', 'h2o', 'ti'], desc: 'The largest moon.' },
    { id: 'callisto', name: 'Callisto', parent: 'jupiter', col: '#6e645c', res: ['h2o', 'c', 'fe'], desc: 'Old ice full of craters.' },
    { id: 'saturn', name: 'Saturn', order: 7, col: '#e0c478', gas: true, rings: true, desc: 'Ringed giant. Only its moons can be settled.' },
    { id: 'titan', name: 'Titan', parent: 'saturn', col: '#d07828', res: ['c', 'n', 'ch4'], desc: 'Thick air and lakes of methane.' },
    { id: 'enceladus', name: 'Enceladus', parent: 'saturn', col: '#e8eef4', res: ['h2o', 'n'], desc: 'Ice fountains.' },
    { id: 'uranus', name: 'Uranus', order: 8, col: '#70c4c4', gas: true, desc: 'Ice giant. Only its moons can be settled.' },
    { id: 'miranda', name: 'Miranda', parent: 'uranus', col: '#a0a0a8', res: ['h2o', 'c', 'u'], desc: 'Broken cliffs and uranium.' },
    { id: 'neptune', name: 'Neptune', order: 9, col: '#4a68d8', gas: true, desc: 'Ice giant. Only its moons can be settled.' },
    { id: 'triton', name: 'Triton', parent: 'neptune', col: '#b0a090', res: ['n', 'ch4', 'u'], desc: 'Circles backwards, spouts nitrogen.' },
    { id: 'pluto', name: 'Pluto', order: 10, col: '#c8b898', res: ['n', 'pt', 'u'], desc: 'Far, cold and full of platinum.' },
  ];
  const SHIPS = {
    probe: { n: 'Probe', d: 'Surveys a world. Can be sent again.', c: { fe: 8, si: 4 }, spd: 2 },
    seeder: { n: 'Seeder', d: 'Founds a colony on a surveyed world. Used up.', c: { fe: 50, al: 25, si: 15 }, spd: 0.75 },
    hauler: { n: 'Hauler', d: 'Carries 100 units between colonies.', c: { fe: 25, al: 12 }, spd: 1, hold: 100 },
  };
  const BLDG = {
    solar: { n: 'Solar array', d: '+25 kW (only +10 kW beyond Ceres)', c: { si: 8, fe: 6 }, use: 0 },
    drill: { n: 'Extractor', d: 'Mines every material here. Uses 10 kW.', c: { fe: 12, si: 4 }, use: 10 },
    refinery: { n: 'Refinery', d: 'Doubles one extractor. Uses 15 kW.', c: { fe: 20, al: 8 }, use: 15 },
    foundry: { n: 'Foundry', d: 'Lets this colony build ships. Uses 20 kW.', c: { fe: 35, al: 18, si: 8 }, use: 20 },
    habitat: { n: 'Habitat', d: 'Recycles water on Luna: a quarter less each. Uses 5 kW.', c: { al: 20, si: 12 }, use: 5, max: 3 },
    reactor: { n: 'Reactor', d: '+100 kW anywhere', c: { fe: 45, ti: 15, u: 8 }, use: 0 },
  };
  /* The goal: everything a new world needs, gathered on Luna. */
  const ARK = { h2o: 200, c: 100, ti: 80, n: 60, s: 40, ch4: 40, pt: 40, u: 30 };
  const RATE = 0.5;      /* TUNING: units a day from one extractor, for each material */
  const GRACE = 30;      /* TUNING: days the town lasts with an empty water store */

  const W = id => WORLDS.find(w => w.id === id);
  const orbit = id => { const w = W(id); return w.order || W(w.parent).order; };

  function newGame() {
    const survey = {};
    WORLDS.forEach(w => { survey[w.id] = w.home ? 'colony' : 'unknown'; });
    return {
      v: 19, day: 1, over: null, dry: 0, warned: 0, nextId: 1, survey, fleet: [],
      colonies: { moon: { res: { fe: 120, si: 80, al: 60, ti: 20, h2o: 420 }, bld: { solar: 3, drill: 2, foundry: 1 } } },
      log: [{ day: 1, type: 'info', text: 'Earth is gone. Luna has water for about a year.' }],
    };
  }
  function note(s, text, type) { s.log.push({ day: s.day, type: type || 'info', text }); if (s.log.length > 60) s.log.shift(); }

  function power(s, id) {
    const b = s.colonies[id].bld, sun = orbit(id) > 5 ? 10 : 25;
    let use = 0; for (const k in BLDG) use += (b[k] || 0) * BLDG[k].use;
    return { made: (b.solar || 0) * sun + (b.reactor || 0) * 100, use };
  }
  /* units a day of each material */
  function output(s, id) {
    const b = s.colonies[id].bld, p = power(s, id);
    if (p.made < p.use) return 0;
    return ((b.drill || 0) + Math.min(b.refinery || 0, b.drill || 0)) * RATE;
  }
  const waterUse = s => Math.max(0.25, 1 - 0.25 * (s.colonies.moon.bld.habitat || 0));
  const waterDays = s => Math.floor((s.colonies.moon.res.h2o || 0) / waterUse(s));

  const missing = (cost, res) => Object.keys(cost).filter(r => (res[r] || 0) < cost[r]).map(r => Math.ceil(cost[r] - (res[r] || 0)) + ' ' + RES[r].n.toLowerCase());
  const pay = (cost, res) => { for (const r in cost) res[r] -= cost[r]; };

  function whyNotBuild(s, cid, id) {
    const c = s.colonies[cid], d = BLDG[id];
    if (d.max && (c.bld[id] || 0) >= d.max) return 'No more are needed here';
    if (id === 'habitat' && cid !== 'moon') return 'Only the town on Luna needs one';
    const m = missing(d.c, c.res); return m.length ? 'Needs ' + m.join(', ') + ' more' : '';
  }
  function build(s, cid, id) {
    const why = whyNotBuild(s, cid, id); if (s.over || why) return why || 'The game is over';
    const c = s.colonies[cid]; pay(BLDG[id].c, c.res); c.bld[id] = (c.bld[id] || 0) + 1;
    note(s, BLDG[id].n + ' built on ' + W(cid).name + '.', 'build'); return '';
  }
  function whyNotShip(s, cid, type) {
    const c = s.colonies[cid];
    if (!c.bld.foundry) return 'Build a foundry here first';
    const m = missing(SHIPS[type].c, c.res); return m.length ? 'Needs ' + m.join(', ') + ' more' : '';
  }
  function buildShip(s, cid, type) {
    const why = whyNotShip(s, cid, type); if (s.over || why) return why || 'The game is over';
    pay(SHIPS[type].c, s.colonies[cid].res);
    const id = s.nextId++;
    s.fleet.push({ id, type, name: SHIPS[type].n + ' ' + id, at: cid, to: null, eta: 0, total: 0, cargo: {}, repeat: null });
    note(s, SHIPS[type].n + ' ' + id + ' built on ' + W(cid).name + '.', 'build'); return '';
  }

  const ship = (s, id) => s.fleet.find(x => x.id === id);
  const held = sh => Object.values(sh.cargo).reduce((a, b) => a + b, 0);
  /* adds to what is already aboard; nothing is ever thrown away */
  function loadCargo(s, id, r, amt) {
    const sh = ship(s, id); if (!sh || sh.to || sh.type !== 'hauler' || !s.colonies[sh.at]) return 0;
    const res = s.colonies[sh.at].res;
    const n = Math.max(0, Math.floor(Math.min(amt, res[r] || 0, SHIPS.hauler.hold - held(sh))));
    if (n) { res[r] -= n; sh.cargo[r] = (sh.cargo[r] || 0) + n; }
    return n;
  }
  function unload(s, id) {
    const sh = ship(s, id); if (!sh || sh.to || !s.colonies[sh.at]) return;
    const res = s.colonies[sh.at].res; for (const r in sh.cargo) res[r] = (res[r] || 0) + sh.cargo[r];
    sh.cargo = {}; sh.repeat = null;
  }

  const travel = (from, to, type) => Math.max(2, Math.ceil((4 + Math.abs(orbit(from) - orbit(to)) * 8) / SHIPS[type].spd));
  const flying = (s, type, to) => s.fleet.some(x => x.type === type && x.to === to);
  function destinations(s, sh) {
    return WORLDS.filter(w => !w.gas && !w.dead && w.id !== sh.at &&
      (sh.type === 'probe' ? s.survey[w.id] === 'unknown' && !flying(s, 'probe', w.id)
        : sh.type === 'seeder' ? s.survey[w.id] === 'surveyed' && !flying(s, 'seeder', w.id)
          : s.survey[w.id] === 'colony'));
  }
  function depart(s, sh, to) { sh.to = to; sh.total = sh.eta = travel(sh.at, to, sh.type); }
  function launch(s, id, to, repeat) {
    const sh = ship(s, id);
    if (s.over || !sh || sh.to || !destinations(s, sh).some(w => w.id === to)) return 'That ship cannot go there';
    sh.repeat = repeat && sh.type === 'hauler' && held(sh) ? { from: sh.at, to, cargo: Object.assign({}, sh.cargo) } : null;
    depart(s, sh, to); note(s, sh.name + ' left for ' + W(to).name + ', ' + sh.eta + ' days.', 'launch'); return '';
  }
  const stopRoute = (s, id) => { const sh = ship(s, id); if (sh) sh.repeat = null; };

  function arrive(s, sh, events) {
    const w = W(sh.to); sh.at = sh.to; sh.to = null; sh.eta = 0;
    if (sh.type === 'probe') {
      if (s.survey[w.id] === 'unknown') s.survey[w.id] = 'surveyed';
      note(s, 'Survey of ' + w.name + ': ' + w.res.map(r => RES[r].n.toLowerCase()).join(', ') + '.', 'good'); events.push('good');
    } else if (sh.type === 'seeder') {
      if (s.survey[w.id] !== 'surveyed') return;
      s.colonies[w.id] = { res: { fe: 60, si: 30, al: 12 }, bld: { solar: 1 } };
      s.survey[w.id] = 'colony'; s.fleet.splice(s.fleet.indexOf(sh), 1);
      note(s, 'A colony now stands on ' + w.name + '.', 'good'); events.push('good');
    } else {
      const col = s.colonies[sh.at], n = held(sh);
      if (col && n && !(sh.repeat && sh.at === sh.repeat.from)) {
        for (const r in sh.cargo) col.res[r] = (col.res[r] || 0) + sh.cargo[r];
        sh.cargo = {}; note(s, n + ' units delivered to ' + w.name + '.', 'good'); events.push('cargo');
      }
      const rt = sh.repeat;
      if (rt && sh.at === rt.to) depart(s, sh, rt.from);
    }
  }
  /* a hauler waiting at the start of its route loads again and leaves as soon as there is something to take */
  function refill(s, sh) {
    const rt = sh.repeat;
    if (!rt || sh.to || sh.at !== rt.from) return;
    for (const r in rt.cargo) loadCargo(s, sh.id, r, rt.cargo[r] - (sh.cargo[r] || 0));
    const want = Object.values(rt.cargo).reduce((a, b) => a + b, 0);
    if (held(sh) >= want * 0.5) depart(s, sh, rt.to);
  }

  /* one day; returns what happened, for sound and pausing */
  function step(s) {
    const events = []; if (s.over) return events;
    s.day++;
    for (const id in s.colonies) {
      const n = output(s, id); if (!n) continue;
      const res = s.colonies[id].res; W(id).res.forEach(r => { res[r] = (res[r] || 0) + n; });
    }
    for (const sh of s.fleet.slice()) { if (sh.to && --sh.eta <= 0) arrive(s, sh, events); }
    s.fleet.forEach(sh => refill(s, sh));
    const moon = s.colonies.moon.res;
    moon.h2o = Math.max(0, (moon.h2o || 0) - waterUse(s));
    const d = waterDays(s), level = d <= 0 ? 3 : d <= 45 ? 2 : d <= 120 ? 1 : 0;
    if (level > s.warned) {
      note(s, level === 3 ? 'The water store is empty. ' + GRACE + ' days left to bring some.' : 'Water for ' + d + ' days. Haul water to Luna.', 'bad');
      events.push('warn');
    }
    s.warned = level;
    s.dry = moon.h2o > 0 ? 0 : s.dry + 1;
    if (s.dry >= GRACE) { s.over = 'lose'; note(s, 'The last town has fallen silent.', 'bad'); events.push('lose'); }
    return events;
  }

  const arkReady = s => Object.keys(ARK).every(r => (s.colonies.moon.res[r] || 0) >= ARK[r]);
  const arkShare = s => Object.keys(ARK).reduce((a, r) => a + Math.min(1, (s.colonies.moon.res[r] || 0) / ARK[r]), 0) / Object.keys(ARK).length;
  function launchArk(s) {
    if (s.over || !arkReady(s)) return 'The Ark is not loaded yet';
    pay(ARK, s.colonies.moon.res); s.over = 'win'; note(s, 'The Ark has left Luna.', 'good'); return '';
  }

  /* Where to get each material, nearest first */
  const SOURCE = { c: ['mars', 'phobos', 'ceres'], s: ['venus', 'io'], n: ['titan', 'enceladus', 'triton'], ch4: ['titan', 'triton'], pt: ['ceres', 'pluto'], u: ['miranda', 'triton', 'pluto'], ti: ['moon', 'mercury'], h2o: ['mars', 'ceres', 'europa'] };

  /* The one thing to do now: { text, world, on } where "on" names a control to light up */
  function nextStep(s) {
    const has = t => s.fleet.filter(x => x.type === t);
    const idle = t => has(t).find(x => !x.to && !x.repeat);
    const moon = s.colonies.moon;
    const low = Object.keys(s.colonies).find(id => { const p = power(s, id); return p.made < p.use; });
    if (low) return { text: W(low).name + ' has too little power, so it mines nothing. Build a solar array.', world: low, on: 'b-solar' };
    if (arkReady(s)) return { text: 'Everything is on Luna. Launch the Ark.', world: 'moon', on: 'ark' };
    /* a material route: survey, settle, mine, haul */
    const route = (wid, r) => {
      const name = RES[r].n.toLowerCase(), w = W(wid);
      if (s.survey[wid] === 'unknown') {
        if (flying(s, 'probe', wid)) return null;
        const p = idle('probe');
        return p ? { text: 'Send ' + p.name + ' to ' + w.name + '. It has ' + name + '.', world: p.at, on: 'go-' + p.id, to: wid }
          : { text: 'Build a probe on Luna to survey ' + w.name + '.', world: 'moon', on: 's-probe' };
      }
      if (s.survey[wid] === 'surveyed') {
        if (flying(s, 'seeder', wid)) return null;
        const p = idle('seeder');
        return p ? { text: 'Send ' + p.name + ' to found a colony on ' + w.name + '.', world: p.at, on: 'go-' + p.id, to: wid }
          : { text: 'Build a seeder on Luna for ' + w.name + '.', world: 'moon', on: 's-seeder' };
      }
      const b = s.colonies[wid].bld;
      if (wid !== 'moon' && (b.drill || 0) < 2) return { text: 'Build an extractor on ' + w.name + ' to mine ' + name + '.', world: wid, on: 'b-drill' };
      if (wid === 'moon') return null;
      if (s.fleet.some(x => x.repeat && x.repeat.from === wid && x.repeat.cargo[r])) return null;
      const h = has('hauler').find(x => x.at === wid && !x.to && !x.repeat);
      if (h) return held(h) ? { text: 'Send ' + h.name + ' to Luna with "Repeat this run" ticked.', world: wid, on: 'go-' + h.id, to: 'moon' }
        : { text: 'Load ' + name + ' on ' + h.name + '.', world: wid, on: 'load-' + h.id, r };
      if (flying(s, 'hauler', wid)) return null;
      const free = idle('hauler');
      return free ? { text: 'Send ' + free.name + ' to ' + w.name + ' to fetch ' + name + '.', world: free.at, on: 'go-' + free.id, to: wid }
        : { text: 'Build a hauler on Luna to fetch ' + name + ' from ' + w.name + '.', world: 'moon', on: 's-hauler' };
    };
    if ((moon.res.h2o || 0) < ARK.h2o + 150) { const a = route('mars', 'h2o'); if (a) return a; }
    for (const r of ['c', 'h2o', 's', 'pt', 'ch4', 'n', 'u', 'ti']) {
      if ((moon.res[r] || 0) >= ARK[r]) continue;
      const list = SOURCE[r], wid = list.find(id => s.survey[id] === 'colony') || list[0];
      const a = route(wid, r); if (a) return a;
    }
    return { text: 'Ships are on their way. Let time run, or add extractors where you mine.', world: null, on: 'speed' };
  }

  /* a saved game, from this version or from v9; returns null if it is not one */
  function restore(d) {
    if (!d || typeof d !== 'object' || !(d.day >= 1) || !d.colonies || !d.colonies.moon || !d.survey) return null;
    const s = newGame(), num = v => (Number.isFinite(+v) && +v > 0 ? +v : 0);
    s.day = Math.floor(d.day); s.log = [];
    s.over = d.over === 'win' || d.over === 'lose' ? d.over : null;
    s.dry = num(d.dry); s.warned = num(d.warned);
    for (const id in s.survey) if (['unknown', 'surveyed', 'colony'].includes(d.survey[id])) s.survey[id] = d.survey[id];
    s.colonies = {};
    for (const id in d.colonies) {
      const c = d.colonies[id]; if (!W(id) || !c) continue;
      const res = {}, bld = {};
      for (const r in RES) if (c.res && r in c.res) res[r] = num(c.res[r]);
      for (const k in BLDG) if (c.bld && k in c.bld) bld[k] = Math.floor(num(c.bld[k]));
      s.colonies[id] = { res, bld }; s.survey[id] = 'colony';
    }
    if (d.v !== 19 && !('h2o' in s.colonies.moon.res)) s.colonies.moon.res.h2o = 420;
    s.fleet = (Array.isArray(d.fleet) ? d.fleet : []).filter(x => x && SHIPS[x.type] && W(x.at)).map((x, i) => {
      const to = d.v === 19 ? x.to : (x.moving ? x.to : null), cargo = {};
      for (const r in RES) if (x.cargo && x.cargo[r] > 0) cargo[r] = Math.floor(x.cargo[r]);
      const rt = x.repeat && W(x.repeat.from) && W(x.repeat.to) && x.repeat.cargo ? x.repeat : null;
      return { id: i + 1, type: x.type, name: SHIPS[x.type].n + ' ' + (i + 1), at: x.at, to: to && W(to) ? to : null, eta: to ? Math.max(1, num(x.eta)) : 0, total: to ? Math.max(1, num(x.total) || num(x.eta)) : 0, cargo, repeat: rt };
    });
    s.nextId = s.fleet.length + 1;
    s.log = (Array.isArray(d.log) ? d.log : []).slice(-60).filter(l => l && typeof l.text === 'string').map(l => ({ day: num(l.day), type: String(l.type || 'info'), text: l.text.slice(0, 160) }));
    return s;
  }

  const api = { RES, WORLDS, SHIPS, BLDG, ARK, GRACE, W, newGame, power, output, waterUse, waterDays, whyNotBuild, build, whyNotShip, buildShip, held, loadCargo, unload, travel, destinations, launch, stopRoute, step, arkReady, arkShare, launchArk, nextStep, restore };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
