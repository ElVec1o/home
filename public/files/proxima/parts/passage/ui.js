/* PROXIMA II: Passage. The panels. Pure view code: every function takes the state S (read only) and returns HTML. main.js wires the clicks. */
(function () {
  'use strict';
  const D = window.PassageData, R = window.PassageRules;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r0 = (x) => Math.round(x);
  const tone = (v) => (v < 30 ? 'low' : v < 55 ? 'mid' : '');
  const meter = (v, cls) => '<div class="meter ' + (cls || tone(v)) + '"><i style="width:' + Math.max(0, Math.min(100, v)).toFixed(0) + '%"></i></div>';
  const tip = (t) => ' data-tip="' + esc(t) + '"';
  const kbd = (k) => '<kbd>' + esc(k) + '</kbd>';
  const chip = (c) => '<span class="chip ' + (c.k === 'rumour' ? '' : c.v > 0 ? 'up' : c.v < 0 ? 'dn' : '') + '">' + esc(c.label) + '</span>';
  const DIAL_ORDER = ['power', 'life', 'hull', 'order', 'food', 'shield'];
  const TABS = [['table', 'Table'], ['shipview', 'Ship'], ['ship', 'State'], ['crew', 'Crew'], ['log', 'Log']];

  /* ---------- the dials over the picture (council) ---------- */
  function dials(S) {
    return DIAL_ORDER.map((k) => {
      const v = R.shown(S, k);
      return '<div class="dial ' + tone(v) + '"' + tip(D.DIALS[k].name + ': ' + r0(v) + '\n' + D.DIALS[k].tip) + '><small>' + esc(D.DIALS[k].name) + '</small><b>' + r0(v) + '</b><div class="bar"><i style="width:' + v.toFixed(0) + '%"></i></div></div>';
    }).join('') + [['Drive', S.drive, 'Drive: how hard the ship can brake. Wears like everything else.'], ['Fuel', S.fuel, 'Fuel for the braking burn.'], ['Spares', S.spares, 'Spare parts. Repairs, research and favours all eat them.']].map((x) =>
      '<div class="dial ' + tone(x[1]) + '"' + tip(x[0] + ': ' + r0(x[1]) + '\n' + x[2]) + '><small>' + x[0] + '</small><b>' + r0(x[1]) + '</b><div class="bar"><i style="width:' + Math.min(100, x[1]).toFixed(0) + '%"></i></div></div>').join('');
  }
  function rail(S) {
    const pop = S.pop >= 1000 ? (S.pop / 1000).toFixed(1) + 'k' : String(r0(S.pop));
    return { year: S.year + '/' + S.trip + ' Q' + (S.q + 1), pop, order: r0(R.shown(S, 'order')), hull: r0(R.shown(S, 'hull')),
      act: D.ACT_NAMES[S.act] + (R.inBurn(S) ? ' (the burn)' : ''), prog: (S.year - S.y0 + S.q / 4) / Math.max(1, S.trip - S.y0) * 100, orderTone: tone(S.dials.order), hullTone: tone(S.dials.hull) };
  }
  /* the table: the motions on the cards, the heads' leanings, the vote */
  function tabTable(S, ctx) {
    const mot = ctx.motion, stance = ctx.stance;
    let h = '<div class="plate"><h2>The table<em>' + esc(D.ACT_NAMES[S.act]) + '</em></h2><div class="in">';
    h += '<div class="hint">Click a card on the table (or pick one here) to put a motion. The Accusation card is where you name the cause once your corkboard points at it. The heads show how they lean before you call the vote. You chair: a tie is yours, and overruling the table costs order.</div>';
    h += '<div class="seg wrapseg">' + [['law:ration', 'Rations'], ['law:shifts', 'Shifts'], ['law:births', 'Births'], ['law:law', 'Law'], ['law:rites', 'Rites'], ['accuse', 'Accusation'], ['labour', 'Labour'], ['research', 'Research'], ['burn', 'Burn plan']].map((c) => '<button class="sm' + (ctx.card === c[0] ? ' on' : '') + '" data-act="card" data-id="' + c[0] + '">' + c[1] + '</button>').join('') + '</div></div></div>';
    if (ctx.card && ctx.card.startsWith('law:')) {
      const k = ctx.card.slice(4), p = D.POLICIES[k];
      h += '<div class="plate"><h2>Motion: ' + esc(p.name) + '<em>now ' + esc(p.opts[S.policy[k]]) + '</em></h2><div class="in">';
      h += '<div class="row sp"' + tip(p.tip) + '><span class="name">Table the change to</span><div class="seg">' + p.opts.map((o, i) => '<button class="sm' + (mot && mot.to === i ? ' on' : '') + (i === S.policy[k] ? ' cur' : '') + '" data-act="motion" data-id="' + k + '" data-v="' + i + '"' + (i === S.policy[k] ? ' disabled' : '') + '>' + esc(o) + '</button>').join('') + '</div></div>';
      if (mot && stance) {
        let yes = 0, no = 0; for (const d of D.DEPT_IDS) { const v = stance[d].v; if (v > 0.15) yes++; else if (v < -0.15) no++; }
        h += '<div class="votes">' + D.DEPT_IDS.map((d) => { const v = stance[d].v; return '<div class="vote ' + (v > 0.15 ? 'yes' : v < -0.15 ? 'no' : 'maybe') + '"' + tip(D.DEPTS[d].name + (stance[d].name ? ', ' + stance[d].name : ', vacant') + '\n' + (v > 0.15 ? 'Leans for.' : v < -0.15 ? 'Leans against.' : 'Undecided.')) + '><b>' + D.DEPTS[d].short + '</b><span>' + (v > 0.15 ? 'for' : v < -0.15 ? 'against' : 'open') + '</span></div>'; }).join('') + '</div>';
        h += '<div class="row sp"><span class="name">Reading of the table<small>' + yes + ' for, ' + no + ' against, ' + (7 - yes - no) + ' open</small></span><button class="primary" data-act="vote">Call the vote</button></div>';
        h += '<div class="hint">If the table is against, the motion falls. Overrule with <b>Chair\'s order</b>: it passes, and order and trust fall.</div><div class="row"><button class="sm" data-act="overrule">Chair\'s order</button></div>';
      } else h += '<div class="hint">Pick what to change it to.</div>';
      h += '</div></div>';
    }
    if (ctx.card === 'accuse') h += caseBox(S, ctx);
    if (ctx.card === 'labour') h += tabDept(S);
    if (ctx.card === 'research') h += tabScience(S, ctx);
    if (ctx.card === 'burn') h += tabShip(S);
    return h;
  }
  function caseBox(S, ctx) {
    const m = S.myst, cc = ctx.concl, T0 = D.TRUTHS[cc.hyp], conf = R.confidence(S), e = R.evidence(S);
    let h = '<div class="plate"><h2>The accusation<em>' + (m.solved && m.solved.good ? 'closed' : m.solved ? 'sealed' : 'open') + '</em></h2><div class="in">';
    h += e.ranked.map((t) => '<div class="row"' + tip(D.TRUTHS[t].name + ': ' + D.TRUTHS[t].brief) + '><span class="name">' + esc(D.TRUTHS[t].short) + '</span>' + meter(Math.min(100, e.H[t] / 14 * 100), t === e.lead && e.count ? 'mid' : 'plain') + '<span class="num">' + e.H[t].toFixed(0) + '</span></div>').join('');
    if (m.solved && m.solved.good) return h + '<div class="okc">Closed: ' + esc(D.TRUTHS[m.solved.hyp].name) + '.</div></div></div>';
    if (m.solved) return h + '<div class="wantc">You sealed it: ' + esc(D.TRUTHS[m.solved.hyp].name) + '. It may come out later.</div></div></div>';
    h += '<div class="hint">The bars follow your corkboard: only clues you pinned to a cause count. Name a cause when one pulls clear. A wrong name costs order and trust and jails the person you name. When the cause is a plot, also pick the person behind it (people you noted, or who confessed, are marked; a chip or a letter may name one). Naming no one lets them walk.</div>';
    h += '<div class="field"><label for="c-hyp">The cause</label><select id="c-hyp" data-sel="hyp">' + D.TRUTH_IDS.map((t) => '<option value="' + t + '"' + (t === cc.hyp ? ' selected' : '') + '>' + esc(D.TRUTHS[t].name) + '</option>').join('') + '</select></div>';
    h += '<div class="field"><label for="c-app">What to do about it</label><select id="c-app" data-sel="app">' + T0.resolutions.map((r) => '<option value="' + r.id + '"' + (r.id === cc.app ? ' selected' : '') + '>' + esc(r.label) + '</option>').join('') + '</select>';
    const ro = T0.resolutions.find((r) => r.id === cc.app); if (ro) h += '<div class="hint ' + (ro.check(S) ? '' : 'badc') + '">' + (ro.check(S) ? 'Available.' : esc(ro.need)) + '</div>';
    h += '</div><div class="field"><label for="c-sus">The person</label><select id="c-sus" data-sel="sus"><option value="none">No one in particular</option>' + S.crew.filter((c) => c.alive && !c.jailed).map((c) => '<option value="' + c.id + '"' + (String(c.id) === String(cc.sus) ? ' selected' : '') + '>' + esc(c.name) + (c.sus ? ' (noted)' : '') + (c.confessed ? ' (confessed)' : '') + '</option>').join('') + '</select></div>';
    h += '<div class="row sp"><span class="name">Confidence<small>Proof behind the lead cause</small></span>' + meter(conf * 100, 'mid') + '<span class="num">' + r0(conf * 100) + '</span></div>';
    h += '<button class="primary wide" data-act="conclude"' + (m.cool > 0 ? ' disabled' : '') + '>' + (m.cool > 0 ? 'Council will not hear you for ' + m.cool + ' quarter(s)' : 'Put the case to the council') + '</button></div></div>';
    return h;
  }
  /* the ship cutaway: flows, selected room */
  function tabShipView(S, ctx) {
    const F = window.PassageCouncil.FLOWS;
    let h = '<div class="plate"><h2>The ship, cut away<em>drag to turn, wheel to zoom</em></h2><div class="in"><div class="hint">Little figures are your labour crews, standing in the rooms of the department they work for. The lines are the ship\'s flows: they run faster and thicker when the dial is healthy, and flicker red when it is failing.</div>';
    h += '<div class="seg wrapseg">' + Object.keys(F).map((k) => '<button class="sm' + (ctx.flows[k] ? ' on' : '') + '" data-act="flow" data-id="' + k + '">' + esc(F[k].name) + '</button>').join('') + '</div></div></div>';
    if (ctx.selRoom) {
      const r = window.PassageLayout.ROOMS[ctx.selRoom], W = S.world, lit = window.PassageWorld.roomLit(S, ctx.selRoom), sec = Object.values(window.PassageLayout.SECTIONS).find((x) => x.rooms.includes(ctx.selRoom));
      h += '<div class="plate"><h2>' + esc(r.name) + '<em>' + (lit ? 'lit' : 'dark') + '</em></h2><div class="in">' + kv('Power tier', 'grid ' + r.grid, '', 'Tier 1 rooms lose power last.') + kv('Lockdown', W.lock && W.lock[ctx.selRoom] ? 'sealed' : 'open', W.lock && W.lock[ctx.selRoom] ? 'bad' : '') + kv('Repair crew', W.crews && W.crews[ctx.selRoom] ? 'working' : 'none', '', 'A crew in a room calms the dread of whoever walks in.');
      h += '<div class="row sp"><span class="name">Orders</span><div class="seg"><button class="sm" data-act="crew" data-id="' + ctx.selRoom + '">' + (W.crews && W.crews[ctx.selRoom] ? 'Recall crew' : 'Send repair crew') + '</button><button class="sm" data-act="lockroom" data-id="' + ctx.selRoom + '">' + (W.lock && W.lock[ctx.selRoom] ? 'Lift lockdown' : 'Lock down') + '</button></div></div>';
      void sec; h += '</div></div>';
    } else h += '<div class="plate"><div class="in"><div class="hint">Click a room on the model to give it orders: a repair crew, or a lockdown (which stops you too).</div></div></div>';
    return h;
  }
  function sideB(S, ctx) {
    const tabs = ctx.tabs || TABS;
    let h = '<div class="plate"><div class="in"><div class="tabs">' + tabs.map((t, i) => '<button class="sm' + (ctx.tab === t[0] ? ' on' : '') + '" data-act="tab" data-id="' + t[0] + '">' + kbd(i + 1) + ' ' + t[1] + '</button>').join('') + '</div></div></div>';
    { const care = R.shipCare && R.shipCare(S); if (care) h += '<div class="plate care"><div class="in"><div class="hint care">Ship: ' + esc(care) + '.</div></div></div>'; }      // session 6: what keeps the ship alive, at the top of the side, at every window size (the bottom line is hidden on short screens)
    return h + ({ table: tabTable, shipview: tabShipView, ship: tabShip, dept: tabDept, policy: tabPolicy, science: tabScience, crew: tabCrew, log: tabLog }[ctx.tab] || tabTable)(S, ctx);
  }

  function tabShip(S) {
    const cap = R.capacity(S);
    let h = '<div class="plate"><h2>Ship<em>' + esc(D.ACT_NAMES[S.act]) + '</em></h2><div class="in">';
    for (const k of DIAL_ORDER) { const v = R.shown(S, k); h += '<div class="row"' + tip(D.DIALS[k].tip) + '><span class="name">' + esc(D.DIALS[k].name) + '</span>' + meter(v) + '<span class="num">' + r0(v) + '</span></div>'; }
    h += '</div></div><div class="plate"><h2>People</h2><div class="in">';
    h += kv('People aboard', r0(S.pop).toLocaleString('en-US') + ' of ' + r0(cap).toLocaleString('en-US') + ' the air can carry', S.pop > cap ? 'bad' : '', 'Over the limit and the air loops wear down faster.');
    h += kv('Health', r0(S.health), S.health < 50 ? 'bad' : '') + kv('Fatigue', r0(S.fatigue), S.fatigue > 65 ? 'bad' : S.fatigue > 45 ? 'want' : '', 'Heavy shifts raise it. High fatigue slows everything.') + kv('Legitimacy', r0(S.legit), S.legit < 30 ? 'bad' : '', 'How far the council is believed. Falls with wrong accusations and harsh law.') +
      kv('Rumour', r0(S.rumour), S.rumour > 30 ? 'want' : '', 'Unease that something is being hidden.') + kv('Diversity', r0(S.div * 100) + '%', S.div < 0.4 ? 'bad' : '', 'Genetic diversity: it does not come back.');
    h += '</div></div><div class="plate"><h2>Drive and fuel</h2><div class="in">' + kv('Drive', r0(S.drive)) + kv('Fuel', r0(S.fuel)) + kv('Spare parts', r0(S.spares), S.spares < 5 ? 'bad' : '', 'Repairs, research and favours use spares. Engineers can fabricate more.');
    h += kv('Proxima', S.year >= R.burnStart(S) ? 'the burn is on' : 'the burn starts in year ' + R.burnStart(S));
    h += '</div></div>';
    if (R.has(S, 'd4') || R.inBurn(S)) {
      const br = R.burnRates(S);
      h += '<div class="plate"><h2>Braking burn<em>' + r0(S.burn.prog) + ' of 100</em></h2><div class="in">' + meter(S.burn.prog, 'mid') + '<div class="seg" style="margin:6px 0">' + Object.keys(D.BURN).map((p) => '<button class="sm' + (S.burn.plan === p ? ' on' : '') + '" data-act="plan" data-id="' + p + '"' + tip(D.BURN[p].tip) + '>' + esc(D.BURN[p].name) + '</button>').join('') + '</div>' +
        '<div class="hint">' + (R.has(S, 'd4') ? 'Plan: ' + esc(S.burn.plan ? D.BURN[S.burn.plan].name : 'none chosen') + (br.rate ? '. About ' + br.rate.toFixed(1) + ' per quarter at today\'s state.' : '.') : 'You need the Deceleration plan (d4) from the Science tab to choose. Without it the ship burns the old way.') + '</div></div></div>';
    }
    return h;
  }
  function kv(k, v, cls, t) { return '<div class="kv"' + (t ? tip(t) : '') + '><span>' + esc(k) + '</span><b class="' + (cls || '') + '">' + esc(v) + '</b></div>'; }
  function tabDept(S) {
    const eff = R.effAll(S); let h = '<div class="plate"><h2>Labour<em>' + R.labourLeft(S) + ' of ' + D.LABOUR + ' free</em></h2><div class="in">';
    for (const d of D.DEPT_IDS) {
      const dp = D.DEPTS[d], lead = S.lead[d] ? S.crew.find((c) => c.id === S.lead[d]) : null;
      h += '<div class="row sp"' + tip(dp.name + '\n' + dp.tip) + '><span class="name">' + esc(dp.name) + '<small>' + (lead ? 'Lead: ' + esc(lead.name) : 'No lead') + ', effort ' + (eff[d] || 0).toFixed(1) + '</small></span>' +
        '<button class="sm" data-act="alloc" data-id="' + d + '" data-d="-1"' + (S.alloc[d] <= 0 ? ' disabled' : '') + '><i class="ic ic-minus"></i></button><b class="num">' + S.alloc[d] + '</b>' +
        '<button class="sm" data-act="alloc" data-id="' + d + '" data-d="1"' + (S.alloc[d] >= 5 || R.labourLeft(S) < 1 ? ' disabled' : '') + '><i class="ic ic-plus"></i></button></div>';
      h += '<div class="row"><select data-sel="lead" data-id="' + d + '" aria-label="Lead of ' + esc(dp.name) + '"><option value="">Choose a lead</option>' + S.crew.filter((c) => c.alive && !c.jailed && c.dept === d).map((c) => '<option value="' + c.id + '"' + (S.lead[d] === c.id ? ' selected' : '') + '>' + esc(c.name) + ' (skill ' + r0(c.skill * 100) + ')</option>').join('') + '</select></div>';
    }
    return h + '<div class="hint">Twelve points of labour. Each department can take up to five. Work is only as good as the people on it and the state of the ship.</div></div></div>';
  }
  function tabPolicy(S) {
    let h = '<div class="plate"><h2>Law and custom</h2><div class="in">';
    for (const k of Object.keys(D.POLICIES)) {
      const p = D.POLICIES[k];
      h += '<div class="row sp"' + tip(p.tip) + '><span class="name">' + esc(p.name) + '</span><div class="seg">' + p.opts.map((o, i) => '<button class="sm' + (S.policy[k] === i ? ' on' : '') + '" data-act="pol" data-id="' + k + '" data-v="' + i + '">' + esc(o) + '</button>').join('') + '</div></div>';
    }
    return h + '<div class="hint">Policies apply every quarter until you change them. Tooltips say what each one costs.</div></div></div>';
  }
  function tabScience(S, ctx) {
    const eff = R.effAll(S); let h = '<div class="plate"><h2>Research<em>' + S.proj.length + ' of 3 labs</em></h2><div class="in">';
    h += '<div class="row sp"><span class="name">Approach for new projects</span><div class="seg">' + Object.keys(D.APPROACH).map((a) => '<button class="sm' + (ctx.approach === a ? ' on' : '') + '" data-act="appr" data-id="' + a + '"' + tip(D.APPROACH[a].tip) + '>' + esc(D.APPROACH[a].name) + '</button>').join('') + '</div></div>';
    if (S.proj.length) for (const p of S.proj) { const n = D.TREE_BY_ID[p.id]; h += '<div class="proj"><div class="row sp"><span class="name">' + esc(n.name) + '<small>' + esc(D.BRANCHES[n.branch].name) + '</small></span><button class="sm" data-act="stop" data-id="' + p.id + '">Stop</button></div>' + '<div class="row">' + meter(p.prog / p.cost * 100, 'mid') + '<span class="num">' + r0(p.prog / p.cost * 100) + '</span></div><div class="row"><div class="seg">' + Object.keys(D.APPROACH).map((a) => '<button class="sm' + (p.approach === a ? ' on' : '') + '" data-act="pap" data-id="' + p.id + '" data-a="' + a + '">' + esc(D.APPROACH[a].name) + '</button>').join('') + '</div></div></div>'; }
    else h += '<div class="hint">No project running. Choose one below. Research draws on Engineering, Medicine and the other departments by branch.</div>';
    h += '</div></div>';
    for (const b of Object.keys(D.BRANCHES)) {
      const br = D.BRANCHES[b], nodes = D.TREE.filter((n) => n.branch === b), done = nodes.filter((n) => S.tech[n.id]).length;
      h += '<div class="plate"><h2>' + esc(br.name) + '<em>' + done + ' of ' + nodes.length + ' done</em></h2><div class="in tree">';
      for (const n of nodes) {
        const st = R.techStatus(S, n.id), t = tip(n.name + '\n' + n.fx + (st.why ? '\n' + st.why : '') + (st.flaw ? '\nFlawed: it works at half strength. You can redo it.' : ''));
        if (st.st === 'done') h += '<button class="st-done sm"' + t + (st.flaw ? ' data-act="redo" data-id="' + n.id + '"' : ' disabled') + '><span>' + esc(n.name) + (st.flaw ? ' (flawed, redo)' : '') + '</span><b>done</b></button>';
        else h += '<button class="sm st-' + st.st + '" data-act="tech" data-id="' + n.id + '"' + (st.st === 'open' ? '' : ' disabled') + t + '><span>' + esc(n.name) + '</span><b>' + (st.st === 'active' ? 'running' : st.st === 'locked' ? 'locked' : R.techCost(S, n.id)) + '</b></button>';
      }
      h += '</div></div>';
    }
    return h;
  }
  function tabCrew(S) {
    let h = '<div class="plate"><h2>Factions<em>grievance</em></h2><div class="in">';
    for (const f of D.FACTION_IDS) { const F = S.fac[f]; h += '<div class="row"' + tip(D.FACTIONS[f].name + ': ' + r0(F.share * 100) + '% of the ship\nGrievance ' + r0(F.g)) + '><span class="name">' + esc(D.FACTIONS[f].name) + '<small>' + r0(F.share * 100) + '% of the ship</small></span>' + meter(100 - F.g) + '<span class="num">' + r0(F.g) + '</span></div>'; }
    h += '<div class="hint">The bar shows how content a faction is. The number is its grievance.</div></div></div>';
    h += '<div class="plate"><h2>Named crew<em>' + S.crew.filter((c) => c.alive).length + ' alive</em></h2><div class="in">';
    h += S.crew.slice().sort((a, b) => (b.alive - a.alive) || (b.leader - a.leader) || (b.skill - a.skill)).map((c) => '<div class="row sp"><span class="name">' + esc(c.name) + '<small>' + esc((c.role ? D.SPECIAL_ROLES[c.role].title : D.DEPTS[c.dept].name) + ', ' + D.FACTIONS[c.faction].name + ', age ' + (S.year - c.born) + (c.alive ? '' : ', dead') + (c.jailed ? ', jailed' : '')) + '</small></span><span class="num" ' + tip('Loyalty to the council') + '>' + r0(c.loy) + '</span></div>').join('');
    return h + '</div></div>';
  }
  function tabLog(S) {
    return '<div class="paper"><h2>Ship\'s log<em>' + S.log.length + '</em></h2><div class="in" style="max-height:none">' + S.log.slice(-70).reverse().map((l) => '<div class="' + (l.kind === 'bad' ? 'bad' : l.kind === 'good' ? 'good' : l.kind === 'clue' ? 'warn' : 'info') + '">Y' + l.y + ' Q' + (l.q + 1) + '. ' + esc(l.msg) + '</div>').join('') + '</div></div>';
  }

  /* ---------- the matter on the desk ---------- */
  function dossier(S) {
    const p = S.pending[0]; if (!p) return null;
    const ov = R.optView(S, p);
    let b = '<div class="stamp">' + (S.pending.length > 1 ? S.pending.length + ' MATTERS WAITING' : 'FOR DECISION') + '</div><p>' + esc(p.text) + '</p>';
    b += '<div class="opts">' + ov.map((o, i) => '<button data-act="decide" data-uid="' + p.uid + '" data-i="' + o.i + '"' + (o.ok ? '' : ' disabled') + '>' + kbd(i + 1) + ' ' + esc(o.label) +
      (o.chips.length || o.risk ? '<div class="chips">' + o.chips.map(chip).join('') + (o.risk ? '<span class="chip risk">' + r0(o.risk.p * 100) + '% risk: ' + (o.risk.chips.map((c) => c.label).join(', ') || 'trouble') + '</span>' : '') + '</div>' : '') + (o.ok ? '' : '<div class="why">' + esc(o.why) + '</div>') + '</button>').join('') + '</div>';
    return { title: p.title, kind: p.kind === 'beat' ? 'The case' : p.kind === 'burn' ? 'The burn' : 'Council', body: b };
  }

  /* ---------- the end ---------- */
  function ending(S) {
    const o = S.over, m = S.manifestOut, T0 = D.TRUTHS[S.truth], sol = S.myst.solved;
    let b = '<p>' + esc(o.text) + '</p>';
    if (o.id === 'presence') {      // v0.2: what happened, what it means, what to do differently (the three questions of a failure sheet)
      const by = o.by || (S.world && S.world.pres && S.world.pres.kind), how = o.how === 'exposed' ? 'You stood in the dark with your lamp lit and your nerve gone, and it watched the light come closer until there was nothing between you.' : 'It had hold of you for the third time in one watch. This time nobody came to the medbay with a stretcher.';
      const means = by === 'keeper' ? 'What lives behind the cage in Section 9 is not a person any more, and it was kept there for a reason. It does not answer; it only ever kept the door.' : by === 'saboteur' ? 'The hooded figure was one of the ship\'s own, someone who had decided how the voyage should end. With the investigator gone nobody is looking, and the work goes on unseen.' : 'Whatever walks the ring has no more to fear from the one person who was looking for it.';
      b += '<h3>What happened</h3><p>' + esc(how) + '</p><h3>What it means</h3><p>' + esc(means) + ' The council chair stays empty, and the passage is not completed.</p>' +
        '<h3>Next time</h3><p>Watch the GRIP and SEEN rows under your health. A lit room is safe ground; a dark one with your lamp on is not. Stun it with the rod (Space), step into a locker (E), or put the lamp out (F) when it turns toward you.</p>';
    }
    b += '<div class="cost">' + esc(o.cost) + '</div>';
    const ran = S.year > S.y0 || S.burn.prog > 0, W0 = S.world, mins = W0 && W0.t ? Math.max(1, Math.round(W0.t / 60)) : 0;
    b += '<div class="kvp">' + (ran ? '<span>Years</span><div>' + (S.year - S.y0) + ' passed, from year ' + S.y0 + ' to ' + S.year + ' of ' + S.trip + '</div>' : '<span>When</span><div>Year ' + S.year + ' of ' + S.trip + ', on foot' + (mins ? ', ' + mins + ' min into the walk' : '') + '</div>') +
      '<span>People</span><div>' + r0(S.pop).toLocaleString('en-US') + ' of ' + S.pop0.toLocaleString('en-US') + '</div><span>Hull</span><div>' + r0(S.dials.hull) + '</div><span>Order</span><div>' + r0(S.dials.order) + '</div>' +
      '<span>The truth</span><div>' + esc(T0.name) + (o.solved ? ' (you named it)' : sol ? ' (you named another)' : ' (never named)') + '</div>' + (ran ? '<span>Braking</span><div>' + r0(S.burn.prog) + ' of 100' + (S.burn.prog <= 0 ? ' (the burn had not begun)' : '') + '</div>' : '<span>Braking</span><div>not begun</div>') + '<span>Score</span><div>' + o.score + '</div></div>';
    b += '<div class="sum">Ark Manifest, as written: ' + esc(window.Manifest.summary(m)) + '</div>';
    return { title: o.title, kind: o.kind === 'arrival' ? 'Arrival' : o.kind === 'partial' ? 'Arrival, at a price' : o.id === 'presence' ? 'Failure: taken in the dark' : 'The end', body: b };
  }

  window.PassageUI = { esc, dials, rail, sideB, dossier, ending, TABS, meter, tip, kbd, chip, r0, kv, tabScience, tabDept, tabShip, caseBox };
})();
