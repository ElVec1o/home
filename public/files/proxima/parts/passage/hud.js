/* PROXIMA II: Passage. Mode A on the glass: the HUD (vitals, inventory, prompt, subtitles) and the panels that open over the picture
   (fuse board, keypad, air-lock, chip reader, lockers, talk, notebook corkboard, readings). Pure view code: every function takes the
   state and returns HTML; main.js wires the clicks. */
(function (root) {
  'use strict';
  const D = root.PassageData, R = root.PassageRules, L = root.PassageLayout, Wd = root.PassageWorld, U = root.PassageUI;
  const esc = U.esc, tip = U.tip, kbd = U.kbd;
  const SHORT = { lamp: 'LMP', cells: 'CEL', rod: 'ROD', card1: 'P1', card2: 'P2', card3: 'P3', fuse: 'FUS', torch: 'TCH', tester: 'TST', chipA: 'A', chipB: 'B', chipC: 'C', chipD: 'D', chipE: 'E', part_coupling: 'K-7', part_valve: 'V-2', part_seal: 'G-9', part_gasket: 'R-3', part_relay: 'RLY', medkit: 'MED', suit: 'SUT' };
  const KIND = { lamp: 'tool', cells: 'tool', rod: 'tool', torch: 'tool', tester: 'tool', card1: 'card', card2: 'card', card3: 'card', fuse: 'part', chipA: 'chip', chipB: 'chip', chipC: 'chip', chipD: 'chip', chipE: 'chip', medkit: 'med', suit: 'suit' };
  const bar = (v, cls) => '<div class="vbar ' + (cls || '') + '"><i style="width:' + Math.max(0, Math.min(100, v)).toFixed(0) + '%"></i></div>';

  function vitals(S) {
    const W = S.world, cellPct = W.lampT / Wd.T.CELL_SEC * 100;
    return '<div class="vit"><div class="vrow" ' + tip('Health. At zero you collapse and wake in the medbay.') + '><span>HEALTH</span>' + bar(W.hp, W.hp < 35 ? 'bad' : '') + '<b>' + Math.round(W.hp) + '</b></div>' +
      '<div class="vrow" ' + tip('Dread. Dark, the Presence and silence raise it; light and company lower it. Above 55 you hear things that are not there; above 68 you see them.') + '><span>DREAD</span>' + bar(W.dread, W.dread > 68 ? 'bad' : W.dread > 45 ? 'mid' : 'dread') + '<b>' + Math.round(W.dread) + '</b></div>' +
      '<div class="vrow" ' + tip('The hand lamp cell. A new cell gives about four minutes of light.') + '><span>LAMP</span>' + bar(L.ITEMS.lamp && W.inv.some((s) => s.id === 'lamp') ? cellPct : 0, W.lamp ? 'lamp' : 'off') + '<b>' + (W.lamp ? 'ON' : 'off') + '</b></div>' +
      ((W.catches || 0) > 0 ? '<div class="vrow grip" ' + tip('Hits by the Presence this watch. At ' + Wd.T.CATCH_END + ' it keeps you: the end. Sitting at the council chair or resting on a bed eases it.') + '><span>GRIP</span><b class="pips">' + Array.from({ length: Wd.T.CATCH_END }, (_, i) => '<i class="' + (i < W.catches ? 'on' : '') + '"></i>').join('') + '</b><b>' + W.catches + '/' + Wd.T.CATCH_END + '</b></div>' : '') +
      ((W.expose || 0) > 0.15 ? '<div class="vrow seen" ' + tip('It can see your lamp in the dark and you are afraid. When this fills it finds you. Lamp out (F), break its sight, or hide.') + '><span>SEEN</span>' + bar(W.expose / Wd.T.EXPOSE_SEC * 100, 'bad') + '<b>' + Math.round(W.expose / Wd.T.EXPOSE_SEC * 100) + '</b></div>' : '') +
      (W.suitAir < 100 ? '<div class="vrow"><span>SUIT AIR</span>' + bar(W.suitAir, W.suitAir < 30 ? 'bad' : '') + '<b>' + Math.round(W.suitAir) + '</b></div>' : '') + '</div>';
  }
  function inventory(S, ctx) {
    const W = S.world; let h = '<div class="inv">';
    for (let i = 0; i < L.SLOTS; i++) {
      const s = W.inv[i];
      if (!s) { h += '<div class="slot empty"><small>' + (i + 1) + '</small></div>'; continue; }
      const def = L.ITEMS[s.id]; h += '<button class="slot ' + (KIND[s.id] || 'item') + (ctx.useItem === s.id ? ' on' : '') + '" data-act="slot" data-id="' + s.id + '"' + tip(def.name + '\n' + def.tip + (s.id === 'lamp' ? '\nF toggles it.' : s.id === 'rod' ? '\nCharges: ' + W.rodC + '. Space fires it.' : s.id === 'torch' ? '\nGas: ' + Math.round(W.torchF) + '%' : s.id === 'medkit' ? '\nClick to use.' : s.id === 'cells' ? '\nClick to put a fresh cell in the lamp.' : '')) + '><small>' + (i + 1) + '</small><b>' + esc(SHORT[s.id] || s.id.slice(0, 3).toUpperCase()) + '</b>' + (s.n > 1 ? '<i>' + s.n + '</i>' : '') + (s.id === 'rod' ? '<i>' + W.rodC + '</i>' : '') + '</button>';
    }
    return h + '</div>';
  }
  function prompt(S) {
    const W = S.world, t = W.near; if (W.pumping) return '<div class="prompt busy"><span>' + (W.pumping.to === 'vac' ? 'Pumping the lock down to vacuum' : 'Letting air back into the lock') + '</span>' + bar(100 - W.pumping.t / 7 * 100, 'mid') + '</div>'; if (W.busy) return '<div class="prompt busy"><span>' + esc(W.busy.k === 'torch' ? 'Cutting the door' : W.busy.k === 'dock' ? 'Charging the rod' : 'Working') + '</span>' + bar(100 - W.busy.t / W.busy.total * 100, 'mid') + '</div>';
    const touch = document.documentElement.classList.contains('ptouch'), key = touch ? '' : '<kbd>E</kbd> ';
    if (W.hide) return '';                                  // the veil (index.html #hideveil) has the Come out button
    const p = W.pres;
    if (p && p.state === 'stunned' && p.room === W.room && Math.hypot(p.x - W.pos.x, p.z - W.pos.z) < 1.6 && !p.searched) return '<div class="prompt hot">' + key + 'Search the stunned figure</div>';
    { const n = W.need && W.t - W.need.t < 5 ? W.need : null; if (n && !W.goal) return '<div class="prompt hot">The door ' + esc(n.why) + '</div>'; }
    if (W.goal && W.goal.target) return '<div class="prompt go"><span>Going: ' + esc(W.goal.target.label || (W.goal.target.kind === 'door' ? 'the door' : 'there')) + '</span><small>any key stops</small></div>';
    if (!t) { const n = W.need && W.t - W.need.t < 5 ? W.need : null; return n ? '<div class="prompt hot">The door ' + esc(n.why) + '</div>' : ''; }
    return root.PassageFPS ? '' : '<div class="prompt">' + key + esc(t.label || 'Use') + '</div>';       // v0.9x: the centred aim label (main.js) names what the crosshair points at
  }
  function subs(list) { return list.map((s) => '<div class="sub ' + esc(s.kind || 'say') + '">' + esc(s.text) + '</div>').join(''); }

  /* ---------- panels ---------- */
  const CKT = [['lights', 'Lights', 'Ring and rooms lights.', 'Ring lights. Off: rooms go dark, order and rumour suffer.'], ['doors', 'Doors', 'The power doors (the bridge door needs this).', 'Powered doors. The bridge door will not open without it.'], ['cams', 'Cameras', 'The camera wall. Off, nothing watches. On, it may be watching you.', 'Camera nodes and the camera wall. One clue sits behind it.'], ['pumps', 'Pumps', 'Water and air pumps. Off, life support suffers each quarter.', 'Air and water. Off: life support falls every quarter.'], ['cool', 'Cooling', 'Reactor cooling. Off, power falls (the coupling repair holds it up).', 'Reactor cooling. Off: power falls and the reactor hall is hot.']];
  function fuse(S) {
    const W = S.world, n = W.inv.find((s) => s.id === 'fuse'), used = CKT.filter((c) => W.circ[c[0]]).length;
    let h = '<div class="hint">Five slots, and you carry ' + (n ? n.n : 0) + ' spare fuse' + (n && n.n === 1 ? '' : 's') + '. A circuit is on only while it holds a fuse. Take a fuse out to use it elsewhere.</div><div class="fuses">';
    for (const c of CKT) h += '<button class="fz ' + (W.circ[c[0]] ? 'on' : '') + '" data-act="fuse" data-id="' + c[0] + '" data-on="' + (W.circ[c[0]] ? 0 : 1) + '"' + tip(c[1] + ': ' + c[2]) + '><i></i><b>' + c[1].toUpperCase() + '</b><small>' + (W.circ[c[0]] ? 'FUSED' : 'EMPTY') + '</small><em>' + c[3] + '</em></button>';
    return { title: 'Fuse panel B', body: h + '</div><div class="hint">' + used + ' of 5 circuits live.</div>' };
  }
  function keypad(S, ctx) {
    const d = ctx.digits || '';
    let h = '<div class="hint">' + (ctx.which === 'safe' ? 'The captain\'s safe. Four digits: two pairs, written in two places (the bridge log and the blister ledger).' : 'Archive door lock. Four digits: two pairs, written in two places (the quarters diary and the medbay duty note).') + '</div><div class="kdisp">' + (d + '____').slice(0, 4).split('').join(' ') + '</div><div class="kpad">';
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) h += '<button data-act="key" data-id="' + k + '"' + (k === 'OK' ? ' class="primary"' : '') + '>' + k + '</button>';
    return { title: ctx.which === 'safe' ? 'Safe' : 'Door lock', body: h + '</div>' + (ctx.msg ? '<div class="hint bad">' + esc(ctx.msg) + '</div>' : '') };
  }
  function airlock(S) {
    const W = S.world, A = W.air, pr = A.press === 'norm' ? '100 kPa' : A.press === 'vac' ? '0 kPa (vacuum)' : A.press;
    const op = (id, label, tp) => '<button data-act="air" data-id="' + id + '"' + tip(tp) + '>' + label + '</button>';
    return { title: 'Air-lock 3 control panel', body: '<div class="hint">Cycle the lock in order: seal both doors, then pump, then open the outer door (to go out) or equalise and open the inner door (to come back). A wrong order vents the lock. The suit gives three minutes of air.</div>' +
      '<div class="kvs"><div><span>INNER DOOR</span><b>' + (W.doors.d_x_lock === 'open' ? 'open' : 'closed') + '</b></div><div><span>OUTER DOOR</span><b>' + (W.doors.d_lock_sealed === 'open' ? 'open' : 'closed') + '</b></div><div><span>PRESSURE</span><b>' + pr + '</b></div><div><span>PUMP</span><b>' + (W.pumping ? 'running' : 'idle') + '</b></div></div>' +
      '<div class="opts">' + op('seal_inner', 'Seal inner door', 'Close the reactor-side door.') + op('seal_outer', 'Seal outer door', 'Close the Section 9 door.') + op('pump', 'Pump out', 'Evacuate the lock to vacuum.') + op('equalise', 'Equalise', 'Let air back in.') + op('open_outer', 'Open outer door', 'Only works at vacuum, with a suit.') + op('open_inner', 'Open inner door', 'Only works at pressure.') + '</div>' };
  }
  function reader(S, ctx) {
    const W = S.world, have = ['chipA', 'chipB', 'chipC', 'chipD'].filter((c) => W.inv.some((s) => s.id === c)), slots = ctx.order || [];
    let h = '<div class="hint">Four fragments of one personnel profile, each stamped with a date. Slot the chips in the order they happened. You hold ' + have.length + ' of 4.</div><div class="chips4">';
    for (let i = 0; i < 4; i++) h += '<div class="cs">' + (slots[i] ? '<b>' + slots[i].slice(-1) + '</b>' : '<small>SLOT ' + 'ABCD'[i] + '</small>') + '</div>';
    h += '</div><div class="opts">' + have.map((c) => { const f = Wd.profileOf(S).find((q) => q.chip === c); return '<button data-act="chip" data-id="' + c + '"' + (slots.includes(c) ? ' disabled' : '') + '>Slot chip ' + c.slice(-1) + (f ? ' <small>stamped ' + esc(f.text.slice(0, f.text.indexOf('.'))) + '</small>' : '') + '</button>'; }).join('') + '</div>';
    h += '<div class="row"><button data-act="chipclear">Clear</button><button class="primary" data-act="chiprun"' + (slots.length === 4 ? '' : ' disabled') + '>Read profile</button></div>';
    if (ctx.msg) h += '<div class="hint ' + (ctx.ok ? '' : 'bad') + '">' + esc(ctx.msg) + '</div>';
    if (ctx.show && ctx.show.length) h += '<div class="paper small">' + ctx.show.map((t) => '<p>' + esc(t) + '</p>').join('') + '</div>';
    return { title: 'Chip reader', body: h };
  }
  function locker(S, ev) {
    const W = S.world, cs = (W.lockerC[ev.id] || []);
    let h = ev.hide ? '<div class="row"><button class="primary" data-act="hide" data-id="' + ev.id + '"' + tip('Step inside and pull the door to. The Presence cannot see you, but time passes and dread rises.') + '>Hide inside</button></div>' : '';      // v0.2: first, so a long stash list never pushes it below the fold on a small screen
    h += '<div class="hint">' + (cs.length ? 'Inside:' : 'Empty.') + '</div><div class="opts">' + cs.map((it, i) => '<button data-act="ltake" data-id="' + ev.id + '" data-item="' + it + '">Take ' + esc(L.ITEMS[it].name) + '</button>').join('') + '</div>';
    if (ev.stash) h += '<div class="hint">Stash (your pockets hold ' + L.SLOTS + '):</div><div class="opts">' + W.inv.filter((s) => s.id !== 'lamp').map((s) => '<button data-act="lstash" data-id="' + ev.id + '" data-item="' + s.id + '">Leave ' + esc(L.ITEMS[s.id].name) + '</button>').join('') + '</div>';
    return { title: ev.label, body: h };
  }
  function talk(S, ev, ctx) {
    const c = S.crew.find((x) => x.id === ev.cid); if (!c) return { title: 'Talk', body: '' };
    const role = c.role ? D.SPECIAL_ROLES[c.role].title : D.DEPTS[c.dept].name;
    let h = '<div class="who"><b>' + esc(c.name) + '</b><small>' + esc(role) + ', ' + esc(D.FACTIONS[c.faction].name) + ', age ' + (S.year - c.born) + '</small></div>' + (ctx.say ? '<div class="paper small"><p>' + esc(ctx.say) + '</p></div>' : '<div class="hint">They look up from their work.</div>');
    h += '<div class="opts"><button data-act="ask" data-id="' + c.id + '" data-ap="ask"' + tip('Ask politely. Safe, but they may say little.') + '>' + kbd(1) + ' Ask</button><button data-act="ask" data-id="' + c.id + '" data-ap="press"' + tip('Press hard. More likely to get a straight answer from a guilty person; costs trust.') + '>' + kbd(2) + ' Press</button><button data-act="ask" data-id="' + c.id + '" data-ap="favour"' + tip('Offer a favour: costs one spare part.') + '>' + kbd(3) + ' Offer a favour</button></div>';
    return { title: 'Talking with ' + c.name, body: h };
  }
  function reading(ev) { return { title: ev.title, body: '<div class="paper small"><p>' + esc(ev.text) + '</p></div>' + (ev.kind === 'clue' ? '<div class="hint good">Added to the corkboard. Press N to pin it to a cause.</div>' : '') }; }
  function cams(S) {
    const W = S.world, on = W.circ.cams, br = Object.keys(W.camBroken).filter((k) => W.camBroken[k]);
    return { title: 'Camera wall', body: '<div class="hint">' + (on ? 'The wall is live: sixteen feeds, most of them dark.' : 'The wall is dead. No power on the camera circuit (the fuse panel is in Ring B).') + '</div>' + (br.length ? '<div class="hint bad">Feeds burnt out: ' + br.map((b) => esc(L.ROOMS[b].name)).join(', ') + '.</div>' : '') + '<div class="hint">' + (S.truth === 'A' ? 'Something is moving the cameras to follow you.' : 'The cameras keep their own counsel.') + '</div>' };
  }
  function tree(S, ctx) { return { title: 'Ship Science Tree', body: '<div class="treebox">' + U.tabScience(S, ctx) + '</div>' }; }

  /* ---------- the corkboard ---------- */
  function notebook(S, ctx) {
    const e = R.evidence(S), found = D.CLUES.filter((c) => S.myst.clues[c.id]), links = S.myst.links || {};
    let h = '<div class="cork"><div class="corkhead">' + e.ranked.map((t) => '<div class="ev"' + tip(D.TRUTHS[t].name + ': ' + D.TRUTHS[t].brief) + '><b>' + esc(D.TRUTHS[t].short) + '</b>' + bar(Math.min(100, Math.max(0, e.H[t]) / 14 * 100), t === e.lead && e.count ? 'mid' : '') + '</div>').join('') + '</div>';
    h += '<div class="hint">Pin each clue to the cause you think it supports. In the council the bars count only what you pinned: a clue pinned to the wrong cause counts against it. Clues in the open may point two ways.</div><div class="notes">';
    if (!found.length) h += '<div class="note blank">Nothing yet. Read the screens, notes and boards; search the ship.</div>';
    found.forEach((c, i) => {
      const lk = links[c.id];
      h += '<div class="note r' + (i % 5) + '"><i class="pin' + (lk ? ' set' : '') + '"></i><p>' + esc(c.text) + '</p><div class="pins">' + D.TRUTH_IDS.map((t) => '<button class="sm' + (lk === t ? ' on' : '') + '" data-act="pin" data-id="' + c.id + '" data-t="' + t + '"' + tip('Pin to: ' + D.TRUTHS[t].name) + '>' + esc(D.TRUTHS[t].short) + '</button>').join('') + (lk ? '<button class="sm" data-act="pin" data-id="' + c.id + '" data-t="">Unpin</button>' : '') + '</div></div>';
    });
    return { title: 'Corkboard', body: h + '</div></div>' };
  }
  root.PassageHUD = { vitals, inventory, prompt, subs, fuse, keypad, airlock, reader, locker, talk, reading, cams, tree, notebook, SHORT };
})(window);
