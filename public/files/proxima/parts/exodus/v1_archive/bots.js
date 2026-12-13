/* PROXIMA I: EXODUS. Headless players. DOM-free: used by test.js (design contract) and by the page's debug handle (window.Exodus.autoplay).
   A bot acts once per quarter, through the same functions the buttons call. Plans are TUNING: they are what a careful human would do, not an optimum. */
(function (root) {
  'use strict';
  const R = root.ExodusRules || require('./rules.js');
  const D = R.D;

  /* research plans: [node, target Understanding]. The bot takes the first one it can research. */
  const BASE = [['launch', 2], ['reactor', 2], ['alloy', 2], ['crisis', 1], ['composite', 2], ['robot', 2], ['hydro', 2], ['loop', 2], ['assembly', 1], ['rad', 1], ['dust', 2], ['govern', 2], ['bunker', 1]];
  const PULSE = [['ntr', 2], ['pulse', 2], ['select', 1], ['spin', 2], ['gene', 1], ['embryo', 2], ['ai', 1], ['justice', 1], ['algae', 2], ['rv', 3], ['transit', 2], ['ao', 2]];
  const FUSION = [['ntr', 2], ['pulse', 2], ['mag', 2], ['nozzle', 2], ['moon', 2], ['he3', 2], ['fusion', 3], ['spin', 2], ['select', 1], ['gene', 1], ['embryo', 2], ['ai', 1], ['justice', 2], ['algae', 2], ['rv', 3], ['transit', 2], ['ao', 2]];
  const LATE = [['dust', 3], ['alloy', 3], ['composite', 3], ['reactor', 3], ['hydro', 3], ['loop', 3], ['assembly', 2], ['robot', 3], ['launch', 3], ['ai', 2], ['repair', 2], ['coron', 2], ['spectro', 2], ['soil', 2], ['embryo', 3], ['gene', 2], ['select', 2], ['rad', 2], ['pulse', 3], ['mag', 3], ['spin', 3]];
  const CORE_P = [['ntr', 2], ['pulse', 2]];
  const CORE_F = [['ntr', 2], ['pulse', 2], ['mag', 2], ['nozzle', 2], ['moon', 2], ['he3', 2], ['fusion', 3]];
  const STAY = [['launch', 2], ['transit', 2], ['bunker', 2], ['deflect', 3], ['weather', 1], ['crisis', 2], ['govern', 2], ['rv', 3], ['alloy', 2], ['reactor', 2], ['robot', 2], ['hydro', 2], ['loop', 2], ['deflect', 4]];

  function resolve(S, kind, r) {
    if (!S.pending) return;
    const id = S.pending.id;
    if (id === 'selection') { R.resolveEvent(S, kind === 'reckless' ? 2 : kind === 'sensible' ? 1 : 1); return; }
    if (kind === 'reckless') { R.resolveEvent(S, id === 'strike' ? 2 : 0); return; }
    // sensible: the cheaper-looking honest answer; otherwise the first option
    const pick = { whistle: 0, strike: 0, seats: 1, chapel: 0, stayers: 1, blackmarket: 0, refugees: 0, cult: 0, bid: 1, rushtest: 0, breakthrough_offer: 0 }[id];
    R.resolveEvent(S, pick == null ? 0 : pick);
  }
  function research(S, plans, slots) {
    for (const a of S.active.slice()) { const p = plans.find((x) => x[0] === a.id); if (!p || R.uOf(S, a.id) >= p[1]) R.setResearch(S, a.id, false); }
    let n = S.active.length;
    for (const [id, lv] of plans) {
      if (n >= slots) break; if (R.uOf(S, id) >= lv) continue; if (S.active.some((a) => a.id === id)) continue;
      if (R.canResearch(S, id).ok) { R.setResearch(S, id, true); n++; }
    }
  }
  function blocWork(S, opts) {
    const d = S.d; let guard = 3;
    const reserve = (S.treaty.state === 'signed' ? 0 : 25);
    while (guard-- > 0) {
      if (S.pc < 3) break;
      if (S.treaty.state !== 'signed' && S.pc >= 25) { if (R.proposeTreaty(S).ok) continue; }
      // the weakest big bloc first when stability is low, else the most useful one with room to grow
      let best = -1, bs = -1;
      for (const b of S.blocs) {
        if (b.collapsed || b.cd > 0) continue; const w = D.BLOCS[b.i].ind + D.BLOCS[b.i].kno;
        const sc = w * Math.max(0, 80 - b.trust) * (b.joined ? 0.3 : 1) * (b.trust > 40 ? 1.4 : 1);
        if (sc > bs) { bs = sc; best = b.i; }
      }
      if (S.mat < 160 && S.pc >= 2) { let bt = null; for (const b of S.blocs) if (!b.collapsed && b.cd <= 0 && b.trust >= 25 && (!bt || D.BLOCS[b.i].mat > D.BLOCS[bt.i].mat)) bt = b; if (bt && R.blocAction(S, 'trade', bt.i).ok) continue; }
      let low = null; for (const b of S.blocs) if (!b.collapsed && b.cd <= 0 && (!low || b.stab < low.stab)) low = b;
      if (low && low.stab < 38 && S.indCommit < 60 && S.pc >= 1) { if (R.blocAction(S, 'fund', low.i).ok) continue; }
      if (best >= 0 && R.blocAction(S, 'persuade', best).ok) continue;
      break;
    }
  }
  function infraBuy(S, order) {
    for (const k of order) { if (S.infra[k] >= D.INFRA_MAX) continue; const c = R.infraCost(S, k); if (S.mat >= c.mat + 60 && S.indCommit < 1 && c.ind <= S.d.ind * 2.5) { R.buyInfra(S, k); break; } }
  }

  function make(kind, opts) {
    opts = opts || {};
    let planned = false;
    return function act(S) {
      if (S.over) return;
      resolve(S, kind, S.rngState);
      if (S.over || S.pending) return;
      if (kind === 'idle') return;
      const left = S.doomTurn - S.turn, total = S.total;
      const fusionPlan = total >= 260 || S.pkg === 'blueprint';
      if (!planned) { planned = true; if (S.pkg === 'blueprint' || S.pkg === 'lastdecade') R.setDesign(S, { drive: S.pkg === 'blueprint' ? 'fusion' : 'pulse', shield: 2 }); else R.setDesign(S, { drive: 'pulse', shield: 1 }); }

      if (kind === 'reckless') {
        R.setAllocAll(S, { ship: 80, stayer: 0, growth: 20, welfare: 0 }); R.setTempo(S, 1.5);
        research(S, BASE.concat(PULSE), 4);
        for (const t of D.MODULE_ORDER) if (!S.proj[t].on && R.modReq(S, t).ok) R.queueModule(S, t);
        for (const b of S.blocs) if (!b.collapsed && b.cd <= 0 && S.pc >= 3) R.blocAction(S, 'pressure', b.i);
        return;
      }
      if (kind === 'stayer') {
        R.setAllocAll(S, { ship: 5, stayer: 50, growth: 25, welfare: 20 }); R.setFocus(S, 'stayer', 'deflect'); R.setFocus(S, 'growth', S.turn < 40 ? 'labs' : 'auto');
        research(S, STAY, Math.min(4, R.labSlots(S))); blocWork(S, {}); infraBuy(S, ['labs', 'factories', 'schools', 'grid']);
        return;
      }

      /* sensible */
      const core = BASE.concat(fusionPlan ? CORE_F : CORE_P), extra = fusionPlan ? FUSION : PULSE;
      let plans = core.every(([id, lv]) => R.uOf(S, id) >= lv) ? core.concat(extra) : core;
      if (plans.every(([id, lv]) => R.uOf(S, id) >= lv)) plans = plans.concat(LATE);
      research(S, plans, Math.min(opts.slots || 4, R.labSlots(S)));
      blocWork(S, {});
      const queued = D.MODULE_ORDER.filter((t) => S.proj[t].on).length;
      // economy first, ship second: shares follow the phase of the plan
      const baseReady = R.uOf(S, 'launch') >= 1 && R.modReq(S, 'hull').ok;
      const wantShip = S.pkg === 'blueprint' ? 72 : baseReady ? (S.turn > total * 0.25 ? 52 : 38) : 12;
      const wel = d_welfare(S);
      R.setAllocAll(S, { ship: wantShip, stayer: S.pkg === 'blueprint' ? 0 : (S.turn < total * 0.2 ? 6 : 10), growth: S.turn < total * 0.5 ? 34 : 18, welfare: wel });
      R.setTempo(S, left < 40 ? 1.1 : 1.0);
      infraBuy(S, S.turn < total * 0.4 ? ['labs', 'factories', 'schools', 'grid', 'pads'] : ['pads', 'yard', 'grid', 'schools', 'labs']);
      // modules: drive choice follows what is available
      const g = S.design;
      if (fusionPlan && R.driveAvailable(S, 'fusion').ok && g.drive !== 'fusion' && !S.proj.drive.on) R.setDesign(S, { drive: 'fusion', shield: 2 });
      if (!fusionPlan || !R.driveAvailable(S, 'fusion').ok) { if (g.drive !== 'pulse' && !S.proj.drive.on) R.setDesign(S, { drive: 'pulse' }); }
      if (g.shield >= 2 && R.uOf(S, 'mag') < 1) R.setDesign(S, { shield: 1 });
      if (g.shield < 2 && R.uOf(S, 'mag') >= 1 && !S.proj.shield.on && R.uOf(S, 'dust') >= 2) R.setDesign(S, { shield: 2 });
      const iss = R.designIssues(S);
      if (iss.some((s) => /mass/.test(s))) R.setDesign(S, { crew: g.crew - 1000 }); else if (!iss.length && S.turn % 12 === 0 && g.crew < 12000 && R.shipStats(S).mass < R.massBudget(S) - 60) R.setDesign(S, { crew: g.crew + 1000 });
      if (iss.some((s) => /MW/.test(s))) R.setDesign(S, { reactors: g.reactors + 1 });
      for (const t of ['hull', 'reactor', 'drive', 'shield', 'farms', 'spin', 'embryo', 'archive']) {
        if (S.proj[t].on) continue; if (t === 'drive' && g.drive === 'fusion' && !R.driveAvailable(S, 'fusion').ok) continue;
        if ((t === 'embryo' || t === 'archive' || t === 'spin') && !D.MODULE_ORDER.every((x) => !D.MODULES[x].required || (S.proj[x].on && S.proj[x].made >= 0.7))) continue;
        if (R.modReq(S, t).ok) R.queueModule(S, t);
      }
      // test and trust: critical modules are tested when there is slack in the calendar
      for (const t of D.MODULE_ORDER) { const P = S.proj[t]; if (!P.on) continue; if (!P.tested && P.stage !== 'done') { const slack = left - R.testTurns(S, t) - 8; R.setTest(S, t, slack > 18 && (D.MODULES[t].required || slack > 40)); } }
      if (left < 40) for (const t of D.MODULE_ORDER) { const P = S.proj[t]; if (P.on && P.stage === 'done' && !P.tested && R.testTurns(S, t) + 6 < left - 3 && D.MODULES[t].required && S.d.hcF > 0.7) R.setTest(S, t, true); }
      // cargo from the last third on
      if (left < total * 0.3) for (const k of D.CARGO_ORDER) if (S.cargo[k] < 70 && S.mat > 120) R.buyCargo(S, k, 10);
      // go when everything required is installed and nothing is under test
      const v = R.viable(S);
      if (v.full && !D.MODULE_ORDER.some((t) => S.proj[t].on && (S.proj[t].stage === 'test' || S.proj[t].stage === 'rework' || S.proj[t].stage === 'asm')) && (left < 10 || D.MODULE_ORDER.every((t) => !S.proj[t].on || S.proj[t].stage === 'done') && S.turn > total * 0.6)) R.boardNow(S);
    };
  }
  function d_welfare(S) { return S.d.stab < 45 ? 30 : S.d.stab < 55 ? 22 : 18; }

  const api = { make, plans: { BASE, PULSE, FUSION, LATE, STAY } };
  root.ExodusBots = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
