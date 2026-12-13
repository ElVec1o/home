/* PROXIMA I: EXODUS. The interface: rail of readouts, side plates (briefing, allocate, projects, knowledge, ship designer, blocs, log), decision sheet and
   end-of-part sheet. It only reads state and calls the functions in rules.js through the app object that main.js passes in. No numbers are decided here. */
(function () {
  'use strict';
  const D = window.ExodusData, R = window.ExodusRules;
  const $ = (id) => document.getElementById(id);
  const U = {};
  let app = null, tab = 'brief', selBloc = -1, selNode = null, shownEvent = null, endShown = false;

  const TABS = [['brief', 'Brief', 'B', 'The state of the world and what needs you'], ['alloc', 'Allocate', 'A', 'Industry shares, launch tempo, infrastructure, selection policy, cargo'], ['build', 'Projects', 'P', 'Ship modules and the Stayer programme'],
    ['know', 'Knowledge', 'K', 'The Knowledge Map and the research queue'], ['ship', 'Ship', 'S', 'The ship designer: crew, drive, shielding, mass and power'], ['blocs', 'Blocs', 'C', 'The twenty regional blocs: persuade, fund, trade, pressure'], ['log', 'Log', 'L', 'The news log']];
  const VIEWS = [['earth', 'Earth'], ['yard', 'Yard'], ['hangar', 'Hangar']];
  const OVERLAYS = [['stab', 'Stability', 'Colour the globe by stability'], ['ind', 'Industry', 'Colour the globe by industry delivered'], ['kno', 'Knowledge', 'Colour the globe by knowledge output'], ['trust', 'Trust', 'Colour the globe by trust in the coalition (lit ring: joined)']];
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const pct = (x) => Math.round(x * 100) + '%';
  const f0 = (x) => Math.round(x).toLocaleString('en-US');
  const f1 = (x) => (Math.round(x * 10) / 10).toLocaleString('en-US');
  const meter = (v, cls, mark) => `<div class="meter"><i class="${cls || ''}" style="width:${Math.max(0, Math.min(100, v * 100)).toFixed(1)}%"></i>${mark != null ? `<u style="left:${mark * 100}%"></u>` : ''}</div>`;
  const chip = (t, cls, tip) => `<span class="chip ${cls || ''}"${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(t)}</span>`;
  const kv = (k, v, cls) => `<div class="kv"><span>${k}</span><b class="${cls || ''}">${v}</b></div>`;
  const FAC = {}; D.FACTIONS.forEach((f) => { FAC[f.id] = f; });
  const bn = (i) => D.BLOCS[i].name;

  /* ---------- tabs, views, overlays, speeds ---------- */
  function buildStatic() {
    $('tabs').innerHTML = TABS.map((t) => `<button data-tab="${t[0]}" data-tip="${esc(t[1] + ' (' + t[2] + ')\n' + t[3])}">${t[1]}<span class="badge" hidden></span></button>`).join('');
    $('views').innerHTML = VIEWS.map((v) => `<button data-view="${v[0]}" data-tip="${v[1]} view (V)">${v[1]}</button>`).join('');
    $('overlays').innerHTML = OVERLAYS.map((o) => `<button data-ov="${o[0]}" data-tip="${o[2]} (O)">${o[1]}</button>`).join('');
    $('klegend').innerHTML = D.UNDERSTANDING.map((n, i) => `<span><i style="background:${['#0a0b0b', '#566065', '#9ba5a9', '#c5c9c4', '#ebe8dc'][i]}"></i>${n}</span>`).join('') + '<span><i style="background:#0a0b0b;box-shadow:inset 0 0 0 2px #e3a52c"></i>Researching</span>';
    $('keyhint').innerHTML = 'Space run &middot; Enter end quarter &middot; V view &middot; O overlay';
  }
  function setTab(t) {
    tab = t; document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    const know = t === 'know'; $('kscreen').hidden = !know; if (know) { app.km.resize(); app.km.setState(app.S); app.km.dirty = true; if (!selNode) { const a = app.S.active[0]; selNode = a ? a.id : null; } if (selNode) app.km.select(selNode, true); }
    const v = t === 'ship' || t === 'build' ? 'hangar' : (app.scene.view === 'hangar' && t !== 'ship' ? 'earth' : app.scene.view);
    if (t === 'ship') app.setView('hangar'); else if (t === 'build') app.setView('yard'); else if (app.scene.view !== 'earth' && ['brief', 'alloc', 'blocs', 'log', 'know'].indexOf(t) >= 0 && !app.viewPinned) app.setView('earth');
    render();
  }
  U.tab = () => tab;
  U.setTab = setTab;
  function syncButtons() {
    document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === app.scene.view));
    document.querySelectorAll('#overlays button').forEach((b) => b.classList.toggle('on', b.dataset.ov === app.scene.overlay));
    document.querySelectorAll('#speeds button').forEach((b) => b.classList.toggle('on', +b.dataset.sp === app.speed));
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  }

  /* ---------- rail ---------- */
  U.rail = function () {
    const S = app.S, d = S.d; const set = (id, t, cls) => { const e = $(id); if (e.textContent !== String(t)) e.textContent = t; e.className = cls || ''; };
    const dt = R.dateOf(S.turn); set('r-date', dt.year + ' Q' + dt.q);
    const rem = d.remain, yrs = rem / 4; set('r-doom', yrs >= 10 ? f0(yrs) + ' y' : f1(yrs) + ' y');
    const pctRun = Math.min(1, S.turn / S.doomTurn); $('r-doombar').style.width = (pctRun * 100).toFixed(1) + '%'; $('rd-doom').classList.toggle('late', pctRun > 0.75);
    $('rd-doom').dataset.tip = `Doom clock: ${rem} quarters to the first dangerous impact (${R.dateStr(S.doomTurn)}).\nThe bar is time spent. Deflection can push the date back.`;
    set('r-stab', f0(d.stab), d.stab < 30 ? 'bad' : d.stab < 45 ? 'warn' : '');
    set('r-kp', f0(d.kp), S.active.length ? '' : 'warn'); set('r-ind', f0(d.ind)); set('r-mat', f0(S.mat));
    set('r-en', f0(d.enRatio * 100) + '%', d.enRatio < 0.9 ? 'warn' : ''); set('r-food', f0(S.earth.food), S.earth.food < 40 ? 'bad' : '');
    set('r-pc', f0(S.pc)); set('r-hc', f0(d.hc), d.hcF < 0.8 ? 'warn' : '');
    $('r-mat').closest('.read').dataset.tip = 'Materials in store. Income about ' + f0(d.mat) + ' a quarter.';
    $('r-kp').closest('.read').dataset.tip = 'Knowledge Points per quarter: ' + f1(d.kp) + (S.active.length ? '' : '\nNo research is running. This is wasted.');
    $('r-ind').closest('.read').dataset.tip = 'Industry per quarter: ' + f1(d.ind) + '\nSplit by the Allocate sliders.';
    $('r-hc').closest('.read').dataset.tip = 'Human Capital: ' + f0(d.hc) + ' specialists for ' + f0(d.hcNeed) + ' needed.\n' + (d.hcF < 1 ? 'Work runs slower than it should.' : 'Enough.');
    $('r-pc').closest('.read').dataset.tip = 'Political Capital: +' + f1(d.pcInc) + ' a quarter. Envoys, treaties and pressure cost it.';
    // tab badges
    const adv = R.advisories(S).filter((a) => a.k === 'bad' || a.k === 'warn').length;
    const bd = (name, n) => { const b = document.querySelector(`#tabs button[data-tab="${name}"] .badge`); if (b) { b.hidden = !n; b.textContent = n; } };
    bd('brief', adv || ''); bd('know', S.active.length ? '' : '!'); bd('build', S.pending ? '' : '');
  };

  /* ---------- ticker, controls ---------- */
  U.ticker = function (msg, kind) {
    const S = app.S; const el = $('ticker');
    if (msg) { el.className = 'ticker ' + (kind || ''); el.innerHTML = `<b>${esc(R.dateStr(S.turn))}</b>${esc(msg)}`; return; }
    const l = S.log[S.log.length - 1]; if (!l) return; el.className = 'ticker ' + (l.k === 'good' ? 'good' : l.k === 'bad' ? 'bad' : l.k === 'warn' ? 'warn' : ''); el.innerHTML = `<b>${esc(R.dateStr(l.t))}</b>${esc(l.m)}`;
  };
  U.controls = function () {
    const S = app.S, v = R.viable(S);
    $('b-end').disabled = !!S.over || !!S.pending; $('b-board').hidden = !v.minimum || !!S.over; $('b-board').disabled = !!S.pending;
    $('b-board').dataset.tip = v.full ? 'Every required module is installed. Declare Boarding Day now.' : 'Hull, reactor and drive are installed. You can leave now, with what is missing left behind.';
    $('b-end').textContent = S.pending ? 'Decide first' : 'End quarter'; syncButtons();
  };

  /* ---------- rendering the side body ---------- */
  function stageOf(P, t) {
    const S = app.S; if (!P.on) return ['Not queued', ''];
    if (P.stage === 'make') return P.made < 1 ? [`Building ${pct(P.made)}`, 'want'] : [`Lifting ${pct(P.lifted)}`, 'want'];
    if (P.stage === 'asm') return ['Assembling', 'want']; if (P.stage === 'test') return ['Testing', 'lamp']; if (P.stage === 'rework') return ['Rework', 'bad'];
    if (P.stage === 'done') return P.tested ? ['Installed, tested', 'ok'] : ['Installed, untested', 'lamp']; return ['', ''];
  }
  function render() {
    const body = $('sidebody'); const st = body.scrollTop; const fn = { brief: rBrief, alloc: rAlloc, build: rBuild, know: rKnow, ship: rShip, blocs: rBlocs, log: rLog }[tab];
    const focusKey = document.activeElement && document.activeElement.dataset ? (document.activeElement.dataset.act || '') + '|' + (document.activeElement.dataset.k || '') + '|' + (document.activeElement.dataset.v || '') : '';
    body.innerHTML = fn(); body.scrollTop = st; syncButtons();
    if (focusKey.length > 2 && document.body.classList.contains('keys')) { const [a, k, v] = focusKey.split('|'); const el = body.querySelector(`[data-act="${a}"][data-k="${k}"][data-v="${v}"]`) || body.querySelector(`[data-act="${a}"]`); if (el && !el.disabled) el.focus(); }
  }
  U.render = render;
  U.refresh = function () { U.rail(); U.controls(); render(); if (tab === 'know') { app.km.setState(app.S); } };

  /* --- BRIEF --- */
  function rBrief() {
    const S = app.S, d = S.d; let h = '';
    if (S.over) h += `<div class="banner ${S.over === 'collapse' ? 'lose' : 'win'}">${esc(S.result.outcome === 'ark_full' ? 'The Ark has departed' : S.result.outcome === 'ark_comp' ? 'The Ark has departed, wounded' : S.result.outcome === 'stayer' ? 'Stayer Victory' : 'Collapse')}</div><div class="btnrow"><button class="primary" data-act="endsheet">Open the end sheet</button></div>`;
    const adv = R.advisories(S).slice(0, 4);
    h += `<div class="plate now${adv.some((a) => a.k === 'bad') ? ' alarm' : ''}"><h2>Now <em>${esc(R.dateStr(S.turn))}</em></h2><div class="in">${adv.map((a) => `<div class="nowline ${a.k}">${esc(a.m)}</div>`).join('')}</div></div>`;
    const rem = d.remain, yrs = Math.floor(rem / 4), q = rem % 4;
    h += `<div class="plate"><h2>Doom clock <em>impact date ${esc(R.dateStr(S.doomTurn))}</em></h2><div class="in">
      <div class="mrow"><span>Time left</span>${meter(1 - S.turn / S.doomTurn, S.turn / S.doomTurn > 0.75 ? 'bad' : 'dim')}<b>${yrs}y ${q}q</b></div>
      <div class="mrow" data-tip="How hard the shower is hitting now. It rises with the square of the time spent."><span>Shower</span>${meter(d.dang * d.dang, d.dang > 0.7 ? 'bad' : 'dim')}<b>${Math.round(d.dang * d.dang * 100)}%</b></div>
      <div class="mrow" data-tip="Deflection programme. At 100% the comets are turned and Earth is saved without the Ark. Every 10% buys a quarter."><span>Deflection</span>${meter(S.st.defl / 100, S.st.defl >= 100 ? 'ok' : 'dim')}<b>${f0(S.st.defl)}%</b></div>
      <div class="mrow"><span>Ark ready</span>${meter(R.shipProgress(S), R.viable(S).full ? 'ok' : 'want')}<b>${Math.round(R.shipProgress(S) * 100)}%</b></div>
      <div class="chips">${chip('Bunkers ' + S.st.bunker, S.st.bunker ? 'ok' : '', 'Bunker level: fewer deaths and less hunger after impacts')}${chip('Weather ' + S.st.weather, S.st.weather ? 'ok' : '')}${chip(f0(S.stat.impacts) + ' impacts', S.stat.impacts ? 'bad' : '')}${chip(S.stat.collapses + ' blocs fallen', S.stat.collapses ? 'bad' : '')}</div>
    </div></div>`;
    h += `<div class="plate"><h2>Coalition <em>${d.joinedN} of 20 joined</em></h2><div class="in">${treatyBlock(S)}<div style="margin-top:8px">${D.FACTIONS.map((f) => facRow(S, f)).join('')}</div>
      <div class="hint">Faction support follows what you do: shares of Industry, selection policy, the embryo bank. A faction under 22 may walk out.</div></div></div>`;
    h += `<div class="plate"><h2>The Ark <em>${Math.round(R.shipProgress(S) * 100)}% of required parts</em></h2><div class="in">${D.MODULE_ORDER.map((t) => { const P = S.proj[t], M = D.MODULES[t], s = stageOf(P, t); return `<div class="mrow" data-tip="${esc(M.name + '\n' + M.blurb)}"><span>${esc(M.name.split(' ')[0])}</span>${meter(R.projProgress(P), P.stage === 'done' ? 'ok' : 'want')}<b style="font-size:10px;color:var(--galena)">${P.on ? (P.stage === 'done' ? 'DONE' : Math.round(R.projProgress(P) * 100) + '%') : (M.required ? 'NEEDED' : 'OPT')}</b></div>`; }).join('')}
      <div class="btnrow"><button data-tab-go="build">Projects</button><button data-tab-go="ship">Designer</button></div></div></div>`;
    const lines = S.log.slice(-6).reverse();
    h += `<div class="paper log"><h2>News <em>latest</em></h2><div class="in">${lines.map((l) => `<div class="${l.k}"><small>${esc(R.dateStr(l.t))}</small> ${esc(l.m)}</div>`).join('')}</div></div>`;
    return h;
  }
  function treatyBlock(S) {
    const t = S.treaty, d = S.d; let st = t.state === 'signed' ? chip('Treaty of Exodus in force', 'ok', 'Joined blocs pool their output (+25%), launch capacity +50%, more Political Capital.') : t.state === 'broken' ? chip('Treaty broken', 'bad') : chip('Treaty not signed', 'want');
    const need = [`${d.joinedN}/6 blocs`, `${Math.round(d.joinedShare * 100)}/25% people`, `stability ${Math.round(d.joinedStab)}/38`, `PC ${Math.floor(S.pc)}/25`];
    const ok = [d.joinedN >= 6, d.joinedShare >= 0.25, d.joinedStab >= 38, S.pc >= 25];
    let h = `<div class="chips" style="margin-top:0">${st}</div>`;
    if (t.state !== 'signed') h += `<div class="chips">${need.map((n, i) => chip(n, ok[i] ? 'ok' : 'bad')).join('')}</div><div class="btnrow"><button class="primary" data-act="treaty" ${ok.every(Boolean) ? '' : 'disabled'} data-tip="Sign the Treaty of Exodus. Costs 25 Political Capital.">Sign Treaty</button></div>`;
    else h += `<div class="hint" style="margin-top:4px">${t.strain ? 'Strain ' + t.strain + ' of 6: joined blocs are too unstable.' : 'Holding. It breaks if the joined blocs stay unstable for six quarters.'}</div>`;
    return h;
  }
  function facRow(S, f) {
    const F = S.fac[f.id]; const cls = F.sup >= 60 ? 'ok' : F.sup < 35 ? 'bad' : 'want';
    return `<div class="fac" data-tip="${esc(f.name + ' (' + Math.round(F.w * 100) + '% of the coalition)\n' + f.blurb)}"><span>${esc(f.name)}</span>${meter(F.sup / 100, cls, 0.5)}<b>${Math.round(F.sup)}</b></div>`;
  }

  /* --- ALLOCATE --- */
  function slider(key, label, tip) { const S = app.S; return `<div class="slider" data-tip="${esc(tip)}"><label for="al-${key}">${label}</label><input type="range" id="al-${key}" min="0" max="100" step="5" value="${S.alloc[key]}" data-slider="alloc" data-k="${key}"><b id="alv-${key}">${S.alloc[key]}%</b></div>`; }
  function rAlloc() {
    const S = app.S, d = S.d, st = R.shipStats(S);
    const lift = d.liftCap * S.tempo, risk = R.riskNow(S);
    let h = `<div class="plate"><h2>Industry <em>${f0(d.ind)} a quarter</em></h2><div class="in">
      ${slider('ship', 'Ship', 'Manufacturing of the Ark modules, in queue order.')}${slider('stayer', 'Stayers', 'Bunkers, weather engineering, impact deflection.')}${slider('growth', 'Growth', 'Buys the next level of the focus infrastructure.')}${slider('welfare', 'Welfare', 'Food, clinics, order. Holds stability up as the clock runs down.')}
      <div class="hint">Shares always add to 100. Fund and trade actions are paid from the same quarter's Industry (${f0(S.indCommit)} committed).</div>
      <div style="margin-top:8px"><div class="hint" style="margin:0 0 4px">Growth focus</div><div class="seg wrap sm" id="gfocus">${['auto', ...D.INFRA_ORDER].map((k) => `<button data-act="focus" data-k="growth" data-v="${k}" class="${S.focus.growth === k ? 'on' : ''}">${k === 'auto' ? 'Auto' : esc(D.INFRA[k].name.split(' ')[0])}</button>`).join('')}</div>
      <div class="hint" style="margin:8px 0 4px">Stayer focus</div><div class="seg sm">${[['deflect', 'Deflection'], ['bunker', 'Bunkers'], ['weather', 'Weather']].map(([k, n]) => `<button data-act="focus" data-k="stayer" data-v="${k}" class="${S.focus.stayer === k ? 'on' : ''}">${n}</button>`).join('')}</div></div></div></div>`;
    h += `<div class="plate"><h2>Launch campaign <em>${f1(lift)} kt a quarter</em></h2><div class="in">
      <div class="slider" data-tip="Launch tempo scales how much mass you lift each quarter. Accident risk grows with its square."><label for="tempo">Tempo</label><input type="range" id="tempo" min="0.5" max="1.5" step="0.05" value="${S.tempo}" data-slider="tempo"><b id="tempov">${S.tempo.toFixed(2)}</b></div>
      ${kv('Capacity', f1(d.liftCap) + ' kt a quarter')}${kv('Lifted this quarter', f1(S.liftedNow) + ' kt')}${kv('Accident risk now', (risk * 100).toFixed(1) + '% a quarter', risk > 0.06 ? 'bad' : risk > 0.03 ? 'want' : '')}${kv('Lunar and asteroid metal', pct(R.isru(S)) + ' of the mass is not lifted')}
      ${S.hold > 0 ? `<div class="nowline bad">Launch complex shut for ${S.hold} quarter(s)</div>` : ''}</div></div>`;
    h += `<div class="plate"><h2>Infrastructure <em>pays from Industry and Materials</em></h2><div class="in">${D.INFRA_ORDER.map((k) => { const c = R.infraCost(S, k), lv = S.infra[k], full = lv >= D.INFRA_MAX; return `<div class="infra${S.focus.growth === k ? ' focus' : ''}"><div><b>${esc(D.INFRA[k].name)}</b><small>${esc(D.INFRA[k].blurb)}</small></div><span class="pips">${Array.from({ length: D.INFRA_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span><button data-act="infra" data-k="${k}" ${full || S.mat < c.mat ? 'disabled' : ''} data-tip="Level ${lv + 1}: ${c.ind} Industry, ${c.mat} Materials">${full ? 'Full' : 'Buy ' + c.ind}</button></div>`; }).join('')}</div></div>`;
    h += `<div class="plate"><h2>Selection policy <em>who boards</em></h2><div class="in"><div class="seg sm">${[['lottery', 'Lottery', 'Equal draw. Best diversity, an assembly culture. Meritists and Corporates object.'], ['mixed', 'Mixed', 'Half by lot, half by need.'], ['merit', 'Merit', 'Skills and record. Technocracy. Lotterists and Faith object.']].map(([k, n, t]) => `<button data-act="policy" data-v="${k}" class="${S.policy.selection === k ? 'on' : ''}" data-tip="${esc(t)}">${n}</button>`).join('')}</div>
      <div class="hint">${S.policy.chosen ? 'Changing it costs trust: the crew remembers.' : 'Not decided yet. The council will force the question as the hull nears completion.'}</div></div></div>`;
    h += `<div class="plate"><h2>Cargo <em>0 to 100 each</em></h2><div class="in">${D.CARGO_ORDER.map((k) => { const c = D.CARGO[k], cap = R.cargoCap(S, k); return `<div class="mrow"><span>${esc(c.name)}</span>${meter(S.cargo[k] / 100, S.cargo[k] >= cap ? 'ok' : 'dim', cap / 100)}<b>${S.cargo[k]}</b></div><div class="btnrow" style="margin:0 0 4px"><button data-act="cargo" data-k="${k}" ${S.cargo[k] >= cap ? 'disabled' : ''} data-tip="+10: ${c.ind} Industry, ${c.mat} Materials. Limit ${cap}${c.capMod ? ' (more with the ' + D.MODULES[c.capMod].name + ')' : ''}">+10 <small>${c.ind} ind ${c.mat} mat</small></button></div>`; }).join('')}</div></div>`;
    return h;
  }

  /* --- PROJECTS --- */
  function rBuild() {
    const S = app.S; let h = '';
    h += `<div class="plate"><h2>Ship modules <em>${R.shipPlannedCount ? '' : ''}${S.queue.length} queued</em></h2><div class="in">${D.MODULE_ORDER.map((t) => modCard(t)).join('')}</div></div>`;
    h += `<div class="plate"><h2>Stayer programme <em>focus: ${esc(S.focus.stayer)}</em></h2><div class="in">
      <div class="mrow"><span>Deflection</span>${meter(S.st.defl / 100, S.st.defl >= 100 ? 'ok' : 'want')}<b>${f0(S.st.defl)}%</b></div>
      <div class="mrow"><span>Bunkers</span>${meter(S.st.bunker / 6, 'dim')}<b>${S.st.bunker}/${Math.min(6, 2 * R.uOf(S, 'bunker'))}</b></div>
      <div class="mrow"><span>Weather</span>${meter(S.st.weather / 3, 'dim')}<b>${S.st.weather}/3</b></div>
      <div class="hint">Needs Impact deflection (deflection), Bunkers, Weather engineering. Set the share on Allocate. At 100% the shower is turned and the Ark is not needed.</div></div></div>`;
    const d = S.d;
    h += `<div class="plate"><h2>Energy and people</h2><div class="in"><div class="mrow"><span>Energy</span>${meter(Math.min(1, d.enRatio), d.enRatio < 0.9 ? 'bad' : 'ok')}<b>${f0(d.enRatio * 100)}%</b></div><div class="mrow"><span>Specialists</span>${meter(Math.min(1, d.hcF), d.hcF < 0.8 ? 'bad' : 'ok')}<b>${f0(d.hcF * 100)}%</b></div>
      <div class="hint">${f0(d.enSupply)} supply for ${f0(d.enDemand)} demand. ${f0(d.hc)} specialists for ${f0(d.hcNeed)} needed. Running many projects at once costs speed when either falls short. The yard allows ${R.maxParallel(S)} at once.</div></div></div>`;
    return h;
  }
  function modCard(t) {
    const S = app.S, M = D.MODULES[t], P = S.proj[t], I = R.projInfo(S, t), req = R.modReq(S, t), [stText, stCls] = stageOf(P, t);
    let h = `<div class="modcard"><div class="hd"><b>${esc(M.name)}</b><span class="${stCls}">${esc(stText)}</span></div>`;
    h += `<div class="txt">${esc(M.blurb)}${M.required ? '' : ' Optional.'}</div>`;
    if (t === 'spin' && !S.design.spin) h += `<div class="txt">The design has no spin ring (see Ship).</div>`;
    if (!P.on) {
      h += `<div class="chips">${chip('Mass ' + f0(I.mass) + ' kt')}${chip('Industry ' + f0(I.ind))}${chip('Materials ' + f0(I.mat))}${chip(M.required ? 'Required' : 'Optional', M.required ? 'want' : '')}</div>`;
      h += `<div class="txt ${req.ok ? '' : 'bad'}">${req.ok ? 'Ready to start.' : esc(req.why) + '.'}</div><div class="btnrow"><button class="primary" data-act="queue" data-k="${t}" ${req.ok ? '' : 'disabled'}>Queue</button></div>`;
    } else if (P.stage === 'done') {
      h += `<div class="chips">${P.tested ? chip('Tested', 'ok') : chip('Never tested', 'want', 'A hidden fault may be inside: ' + pct(I.pf) + ' chance. It shows up in Part II.')}${P.faultFound ? chip('Fault found and fixed', 'ok') : ''}</div>`;
      if (!P.tested) h += `<div class="btnrow"><button data-act="retest" data-k="${t}" data-tip="Run tests now: ${R.testTurns(S, t)} quarters. Finds and fixes a hidden fault (rework 3 quarters).">Test now</button></div>`;
    } else {
      const asmP = P.stage === 'asm' ? 1 - P.left / Math.max(1, R.asmTurns(S, t)) : P.stage === 'test' ? 1 - P.left / Math.max(1, R.testTurns(S, t)) : P.stage === 'rework' ? 1 - P.left / 3 : 0;
      h += `<div class="bars"><span>Build</span>${meter(P.made, P.made >= 1 ? 'ok' : 'want')}<span>Lift</span>${meter(P.lifted, P.lifted >= 1 ? 'ok' : 'want')}<span>${P.stage === 'test' ? 'Test' : P.stage === 'rework' ? 'Rework' : 'Assemble'}</span>${meter(Math.max(0, asmP), P.stage === 'test' ? 'want' : 'dim')}</div>`;
      h += `<div class="chips">${chip('Mass ' + f0(I.mass) + ' kt')}${chip('Lift ' + f0(I.massEff) + ' kt')}${chip('Industry ' + f0(I.ind))}${chip('Materials ' + f0(I.mat))}</div>`;
      h += `<div class="chips">${chip('Paper reliability ' + pct(I.rel))}${P.tested ? '' : chip('Hidden fault ' + pct(I.pf) + (P.rushed ? ' (rushed)' : ''), 'want', 'If untested, a fault of this size may ride along into Part II.')}</div>`;
      if (!req.ok) h += `<div class="txt bad">${esc(req.why)}. Work waits.</div>`;
      if (P.stage === 'make' || P.stage === 'asm') h += `<div class="btnrow"><label class="chk" data-tip="Test the module before it is installed: ${R.testTurns(S, t)} quarters. Finds a hidden fault and fixes it (3 quarters)."><input type="checkbox" data-act="test" data-k="${t}" ${P.test ? 'checked' : ''}> Test and trust</label>
        <button data-act="up" data-k="${t}" data-tip="Earlier in the queue"><i class="ic ic-up"></i></button><button data-act="down" data-k="${t}" data-tip="Later in the queue"><i class="ic ic-down"></i></button>${P.made === 0 && P.stage === 'make' ? `<button data-act="unqueue" data-k="${t}">Remove</button>` : ''}</div>`;
    }
    return h + '</div>';
  }

  /* --- KNOWLEDGE --- */
  function rKnow() {
    const S = app.S, d = S.d; let h = '';
    h += `<div class="plate"><h2>Research queue <em>${S.active.length} of ${R.labSlots(S)} slots &middot; ${f1(d.kp)} KP</em></h2><div class="in">`;
    if (!S.active.length) h += `<div class="nowline warn">Nothing is being researched. Click a node on the map, then Research.</div>`;
    for (const a of S.active) { const k = S.know[a.id], cost = R.nodeCost(S, a.id), n = D.NODE[a.id];
      h += `<div class="modcard"><div class="hd"><b>${esc(n.name)}</b><span>${D.UNDERSTANDING[k.u]} to ${D.UNDERSTANDING[k.u + 1]}</span></div>${meter(k.p / cost, 'want')}
        <div class="btnrow"><span class="chip">Weight ${a.w}</span><button data-act="wt" data-k="${a.id}" data-v="-1" data-tip="Smaller share of KP">&minus;</button><button data-act="wt" data-k="${a.id}" data-v="1" data-tip="Larger share of KP">+</button>
        <label class="chk" data-tip="Rush: +40% speed, but levels gained are less trustworthy and lower the reliability of modules that use them."><input type="checkbox" data-act="rush" data-k="${a.id}" ${a.rush ? 'checked' : ''}> Rush</label><button data-act="stop" data-k="${a.id}">Stop</button><button data-act="node" data-k="${a.id}">Show</button></div></div>`; }
    h += `<div class="hint">KP are shared by weight. Breakthroughs can jump a node ahead of its prerequisites.</div></div></div>`;
    if (selNode) h += nodePlate(selNode);
    else h += `<div class="plate"><h2>Selected node</h2><div class="in"><div class="hint" style="margin:0">Click a node on the map. Double-click starts research. Arrows move between nodes.</div></div></div>`;
    return h;
  }
  function nodePlate(id) {
    const S = app.S, n = D.NODE[id], k = S.know[id], c = R.canResearch(S, id), act = S.active.find((a) => a.id === id), cost = R.nodeCost(S, id);
    const used = []; for (const t of D.MODULE_ORDER) { const M = D.MODULES[t]; if (M.req[id] || M.rel.indexOf(id) >= 0 || (t === 'drive' && Object.values(D.DRIVES).some((dr) => dr.req[id] || dr.nodes.indexOf(id) >= 0))) used.push(M.name); }
    const next = D.NODES.filter((x) => x.req.indexOf(id) >= 0).map((x) => x.name);
    let h = `<div class="plate"><h2>${esc(n.name)} <em>${esc(D.DOMAINS.find((x) => x.id === n.domain).name)}</em></h2><div class="in"><p>${esc(n.note)}</p>
      <div class="mrow"><span>Understanding</span>${meter(k.u / 4, k.u >= 4 ? 'ok' : 'dim')}<b>${k.u}/4</b></div><div class="hint" style="margin-top:0">${D.UNDERSTANDING[k.u]}${k.rushed ? ', rushed ' + k.rushed + 'x' : ''}. Higher Understanding makes modules more reliable and passes into Part II.</div>`;
    if (k.u < 4) h += `<div class="mrow"><span>Next level</span>${meter(k.p / cost, act ? 'want' : 'dim')}<b>${Math.round(k.p)}/${cost}</b></div>`;
    h += `<div class="chips">${n.req.map((r) => chip(D.NODE[r].name + ' ' + S.know[r].u, S.know[r].u >= (k.u + 1 <= 2 ? 1 : 2) ? 'ok' : 'bad', 'Prerequisite: Theory for the first two levels, Prototype for the third and fourth')).join('') || chip('No prerequisites', 'ok')}</div>`;
    if (used.length) h += `<div class="chips">${used.map((u) => chip('Ark: ' + u, 'lamp')).join('')}</div>`;
    if (next.length) h += `<div class="hint">Leads to: ${esc(next.join(', '))}.</div>`;
    h += `<div class="btnrow">${k.u >= 4 ? '' : act ? `<button data-act="stop" data-k="${id}">Stop research</button>` : `<button class="primary" data-act="research" data-k="${id}" ${c.ok ? '' : 'disabled'}>Research</button>`}</div>`;
    if (!c.ok && k.u < 4) h += `<div class="nowline bad" style="margin-top:6px">${esc(c.why)}</div>`;
    return h + '</div></div>';
  }
  U.selectNode = function (id) { selNode = id; if (tab === 'know') render(); };

  /* --- SHIP --- */
  function rShip() {
    const S = app.S, g = S.design, st = R.shipStats(S), iss = R.designIssues(S); let h = '';
    h += `<div class="plate"><h2>Ship designer <em>mass and power budget</em></h2><div class="in">
      <div class="slider" data-tip="People the hull is built for. More crew means a heavier ship, a slower trip and more diversity."><label for="crew">Crew</label><input type="range" id="crew" min="2000" max="30000" step="500" value="${g.crew}" data-slider="crew"><b id="crewv">${f0(g.crew)}</b></div>
      <div class="hint" style="margin:2px 0 4px">Drive</div><div class="seg sm">${Object.values(D.DRIVES).map((dr) => { const a = R.driveAvailable(S, dr.id); return `<button data-act="drive" data-v="${dr.id}" class="${g.drive === dr.id ? 'on' : ''}" data-tip="${esc(dr.name + '\n' + dr.blurb + (a.ok ? '' : '\n' + a.why))}">${dr.short}${a.ok ? '' : ' (locked)'}</button>`; }).join('')}</div>
      <div class="hint" style="margin:8px 0 4px">Shielding tier</div><div class="seg sm">${[0, 1, 2, 3].map((i) => `<button data-act="shield" data-v="${i}" class="${g.shield === i ? 'on' : ''}" data-tip="${esc(['Thin dust plate. Light, fragile.', 'Dust plate plus thin field.', 'Thick dust plus magnetic deflector (needs it).', 'Heavy dust plus strong field (needs it at Prototype).'][i])}">Tier ${i}</button>`).join('')}</div>
      <div class="hint" style="margin:8px 0 4px">Reactors</div><div class="seg sm">${[1, 2, 3, 4].map((i) => `<button data-act="reactors" data-v="${i}" class="${g.reactors === i ? 'on' : ''}">${i}</button>`).join('')}</div>
      <div class="btnrow"><label class="chk" data-tip="A rotating ring gives weight. Without it bones and hearts fail on the way."><input type="checkbox" data-act="spin" ${g.spin ? 'checked' : ''}> Spin ring</label></div></div></div>`;
    h += `<div class="plate"><h2>Budget</h2><div class="in">
      <div class="mrow"><span>Mass</span>${meter(Math.min(1, st.mass / st.budget), st.massOk ? 'ok' : 'bad')}<b>${f0(st.mass)}/${f0(st.budget)}</b></div>
      <div class="mrow"><span>Power</span>${meter(Math.min(1, st.demand / Math.max(1, st.supply)), st.powerOk ? 'ok' : 'bad')}<b>${f0(st.demand)}/${f0(st.supply)}</b></div>
      ${kv('Cruise speed', (st.cruise * 100).toFixed(1) + '% of light')}${kv('Trip to Proxima', f0(st.trip) + ' years', st.trip > 100 ? 'bad' : st.trip < 60 ? 'ok' : '')}${kv('Reliability on paper', pct(st.relPaper))}
      ${kv('Untested modules', D.MODULE_ORDER.filter((t) => S.proj[t].on && !S.proj[t].tested).length + ' of ' + D.MODULE_ORDER.filter((t) => S.proj[t].on).length)}
      <div class="hint">Budget grows with Alloys, Orbital assembly, Lunar mining and the yard. Power is 20 MW, 10 kW a person, 35 MW a shield tier and the drive. Mass drops with a bigger crew less: trip time rises with the square root of mass.</div></div></div>`;
    if (iss.length) h += `<div class="plate alarm"><h2>Problems</h2><div class="in">${iss.map((i) => `<div class="nowline bad">${esc(i)}</div>`).join('')}</div></div>`;
    else h += `<div class="plate done"><h2>Design</h2><div class="in">The design fits its budgets.</div></div>`;
    h += `<div class="plate"><h2>Parts by mass</h2><div class="in">${D.MODULE_ORDER.map((t) => `<div class="mrow"><span>${esc(D.MODULES[t].name.split(' ')[0])}</span>${meter(st.per[t] / st.mass, 'dim')}<b>${f0(st.per[t])}</b></div>`).join('')}</div></div>`;
    return h;
  }

  /* --- BLOCS --- */
  function rBlocs() {
    const S = app.S; let h = '';
    if (selBloc >= 0) h += blocPlate(selBloc);
    else h += `<div class="plate"><h2>Blocs</h2><div class="in"><div class="hint" style="margin:0">Pick a bloc on the globe or from the list. Persuade raises trust, Fund heals, Trade gets Materials, Pressure squeezes output at a price. Nobody is conquered: a bloc joins when its trust is ${R.JOIN_AT} or more.</div></div></div>`;
    h += `<div class="plate"><h2>All blocs <em>stability / trust</em></h2><div class="in"><div class="bloclist"><div class="head"><span></span><span>Bloc</span><em>Stab</em><em>Trust</em></div>${S.blocs.map((b, i) => `<button class="br${selBloc === i ? ' sel' : ''}${b.collapsed ? ' dead' : ''}" data-act="bloc" data-k="${i}"><span class="lampdot ${b.collapsed ? 'dead' : b.joined ? 'on' : ''}"></span><span>${esc(bn(i))}</span><em class="${b.collapsed ? 'bad' : b.stab < 30 ? 'bad' : b.stab > 65 ? 'ok' : ''}">${b.collapsed ? '-' : Math.round(b.stab)}</em><em>${b.collapsed ? '-' : Math.round(b.trust)}</em></button>`).join('')}</div></div></div>`;
    return h;
  }
  function blocPlate(i) {
    const S = app.S, b = S.blocs[i], db = D.BLOCS[i], eff = R.blocEff(S, b);
    let h = `<div class="plate${b.collapsed ? ' alarm' : ''}"><h2>${esc(db.name)} <em>${f0(b.pop)} million people</em></h2><div class="in">
      <div class="chips" style="margin-top:0">${b.collapsed ? chip('Collapsed', 'bad') : b.joined ? chip('Joined', 'ok') : chip('Not joined', 'want')}${chip('Leans: ' + FAC[db.lean].name, '', FAC[db.lean].blurb)}${chip('Then: ' + FAC[db.lean2].name, '', FAC[db.lean2].blurb)}${b.scar > 0.05 ? chip('Scarred ' + pct(b.scar), 'bad') : ''}${b.surge > 0 ? chip('Surging ' + b.surge + 'q', 'want') : ''}</div>
      <div class="mrow"><span>Stability</span>${meter(b.stab / 100, b.stab < 30 ? 'bad' : b.stab > 60 ? 'ok' : 'want')}<b>${Math.round(b.stab)}</b></div>
      <div class="mrow"><span>Trust</span>${meter(b.trust / 100, b.trust >= R.JOIN_AT ? 'ok' : 'want', R.JOIN_AT / 100)}<b>${Math.round(b.trust)}</b></div>
      <div class="mrow" data-tip="Industry delivered now / profile"><span>Industry</span>${meter(db.ind * eff / 12, 'dim')}<b>${f1(db.ind * eff)}</b></div>
      <div class="mrow"><span>Knowledge</span>${meter(db.kno * eff / 12, 'dim')}<b>${f1(db.kno * eff)}</b></div>
      <div class="mrow"><span>Materials</span>${meter(db.mat * eff / 12, 'dim')}<b>${f1(db.mat * eff)}</b></div>
      <div class="hint">${esc(FAC[db.lean].name)}: ${esc(D.ISSUES[db.lean])}. Delivers ${pct(Math.min(1.6, eff))} of its profile.</div>`;
    h += `<div class="acts">${['persuade', 'fund', 'trade', 'pressure'].map((k) => { const a = R.ACTION[k]; const dis = b.collapsed || b.cd > 0 || S.pc < a.pc || S.mat < a.mat; const cost = `${a.pc} PC${a.ind ? ', ' + a.ind + ' Ind' : ''}${a.mat ? ', ' + a.mat + ' Mat' : ''}`; return `<button data-act="bloc-act" data-k="${k}" ${dis ? 'disabled' : ''} data-tip="${esc(a.tip)}">${a.name}<small>${cost}</small></button>`; }).join('')}</div>${b.cd > 0 ? '<div class="hint">Envoys already there this quarter.</div>' : ''}</div></div>`;
    return h;
  }
  U.selectBloc = function (i, fromGlobe) { selBloc = i; app.scene.select(i, true); if (tab !== 'blocs') setTab('blocs'); else render(); };
  U.selected = () => selBloc;

  /* --- LOG --- */
  function rLog() {
    const S = app.S; const lines = S.log.slice(-140).reverse();
    return `<div class="paper log"><h2>News log <em>${S.log.length} entries</em></h2><div class="in">${lines.map((l) => `<div class="${l.k}"><small>${esc(R.dateStr(l.t))}</small> ${esc(l.m)}</div>`).join('')}</div></div>`;
  }

  /* ---------- hover label on the globe ---------- */
  U.hoverLabel = function (i, x, y) {
    const el = $('bloclabel'); if (i < 0) { el.hidden = true; return; } const S = app.S, b = S.blocs[i]; const r = $('stagehit').getBoundingClientRect();
    el.innerHTML = `${esc(bn(i))}<small>${b.collapsed ? '<b class="bad">Collapsed</b>' : `Stability ${Math.round(b.stab)} &middot; Trust ${Math.round(b.trust)}${b.joined ? ' &middot; <b class="ok">Joined</b>' : ''}`}</small>`;
    el.hidden = false; el.style.left = Math.min(r.width - 170, Math.max(0, x - r.left)) + 'px'; el.style.top = Math.max(18, Math.min(r.height - 50, y - r.top)) + 'px';
  };

  /* ---------- decision sheet ---------- */
  U.eventSheet = function () {
    const S = app.S;
    if (!S.pending) { if (shownEvent) { $('evsheet').hidden = true; shownEvent = null; } return; }
    if (shownEvent === S.pending.id) return; shownEvent = S.pending.id; const ev = D.EVENTS[S.pending.id];
    $('ev-title').textContent = ev.title; $('ev-who').textContent = ev.who + ' - ' + R.dateStr(S.turn); $('ev-text').textContent = ev.text;
    $('ev-opts').innerHTML = ev.options.map((o, i) => `<button data-opt="${i}"><kbd>${i + 1}</kbd><span>${esc(o.label)}<small>${esc(o.tip)}</small></span></button>`).join('');
    $('evsheet').hidden = false; app.pause(); const first = $('ev-opts').querySelector('button'); setTimeout(() => { if (first && !$('evsheet').hidden) first.focus(); }, 450); app.evOpened = performance.now();
  };
  U.eventAnswer = function (i) {
    if (performance.now() - (app.evOpened || 0) < 450) return; const r = R.resolveEvent(app.S, i); if (r.ok) { $('evsheet').hidden = true; shownEvent = null; app.changed(true); }
  };
  U.eventOpen = () => !$('evsheet').hidden;

  /* ---------- end sheet ---------- */
  const END = {
    ark_full: ['The Ark departs', 'good', (m) => `The last shuttle lifts on ${m.date}. ${m.count} people sleep and wake aboard a ship that works, a drive that was tested and a crew that was chosen by a rule they accepted. Below them, ${m.earth}`],
    ark_comp: ['The Ark departs, wounded', 'warn', (m) => `On ${m.date} the Ark leaves because there is no more time. ${m.count} people are aboard. It will fly, and it will need everything they know. Below them, ${m.earth}`],
    stayer: ['The shower is turned', 'good', (m) => `The last impactor nudged the swarm clear of Earth. There is no Ark, no flight, no list of names. A small volunteer crew still sets out for Proxima on a reserve ship, not because Earth is lost but because the road is open. ${m.earth}`],
    collapse: ['Collapse', 'bad', (m) => `Nothing leaves. ${m.earth}`]
  };
  U.endSheet = function () {
    const S = app.S, r = S.result; if (!r) return; endShown = true; const m = r.manifest, o = r.outcome; const E = END[o];
    const earthTxt = m ? ({ lost: 'Earth is lost to the shower.', scarred: 'Earth is scarred but not dead: the bunkers hold.', saved: 'Earth is saved.' }[m.earth_status]) : (S.st.defl > 40 ? 'Deflection came too late.' : 'The sky does what it was always going to do.');
    $('end-title').textContent = E[0].toUpperCase(); $('end-date').textContent = r.date;
    let h = `<div class="endhead ${E[1]}">${esc(E[0])}</div><p>${esc(E[2]({ date: r.date, count: m ? f0(m.population.count) : 0, earth: earthTxt }))}</p>`;
    if (m && o !== 'collapse') {
      const sh = m.ship, ci = (x) => Math.round(x * 100);
      const know = Object.entries(m.knowledge).filter(([, v]) => v >= 3).length, mast = Object.entries(m.knowledge).filter(([, v]) => v >= 1).length;
      h += `<table class="mf">
        <tr><th>People</th><td>${f0(m.population.count)} <small>(${ci(m.population.young)}% young, ${ci(m.population.adult)}% adult, ${ci(m.population.old)}% old)</small></td></tr>
        <tr><th>Genetic diversity</th><td>${ci(m.genetic_diversity)}% <small>(selection: ${esc(S.policy.selection)})</small></td></tr>
        <tr><th>Ship</th><td>${esc(sh.drive)}, ${esc(sh.shielding)}, ${sh.reactors} reactor(s), ${sh.spin_gravity ? 'spin gravity' : 'no spin gravity'}<br><small>${(sh.cruise_c * 100).toFixed(1)}% of light, ${sh.trip_years} years to Proxima, ${f0(sh.mass_t / 1000)} kt</small></td></tr>
        <tr><th>Reliability</th><td>${ci(sh.paper_reliability)}% on paper <small>(${sh.modules_tested} modules tested, ${sh.modules_untested} untested; what is really inside will show on the way)</small></td></tr>
        <tr><th>Knowledge</th><td>${mast} nodes known, ${know} at Industrial or better</td></tr>
        <tr><th>Cargo</th><td><small>seeds ${m.cargo.seeds} &middot; embryos ${m.cargo.embryos} &middot; machines ${m.cargo.machines} &middot; archives ${m.cargo.archives} &middot; materials ${m.cargo.materials}</small></td></tr>
        <tr><th>Culture</th><td>${esc(m.culture.governance)}, trust ${m.culture.trust}<br><small>${Object.entries(m.culture.factions).map(([k, v]) => FAC[k].name + ' ' + ci(v) + '%').join(' &middot; ')}</small></td></tr>
        <tr><th>Proxima b, what we know</th><td><small>atmosphere ${ci(m.proxima_intel.atmosphere)}% &middot; magnetic field ${ci(m.proxima_intel.field)}% &middot; flares ${ci(m.proxima_intel.flare)}% &middot; water ${ci(m.proxima_intel.water)}% &middot; rotation ${ci(m.proxima_intel.rotation)}%</small></td></tr>
        <tr><th>Earth</th><td>${esc(m.earth_status)}</td></tr></table>`;
    }
    if (r.flaws.length) h += `<ul class="flaws">${r.flaws.map((f, i) => `<li class="${r.serious.indexOf(f) >= 0 || o === 'collapse' ? 's' : ''}">${esc(f)}</li>`).join('')}</ul>`;
    if (m) h += `<div id="mtext" hidden><pre class="mtext">${esc(window.Manifest.toText(m))}</pre></div>`;
    $('end-body').innerHTML = h;
    const next = m && o !== 'collapse';
    $('end-foot').innerHTML = `${next ? '<a class="btnlink primary-link" id="e-next" href="../passage/index.html">Continue to Part II: Passage</a>' : ''}${m ? '<button id="e-man">Manifest text</button>' : ''}<button id="e-look">Look at the world</button><button id="e-new" class="${next ? '' : 'primary'}">New game</button>`;
    const nl = $('e-next'); if (nl) nl.className = 'btnlink pl';
    $('endsheet').hidden = false; app.pause(); setTimeout(() => { const f = $('e-next') || $('e-new'); if (f) f.focus(); }, 300);
  };
  U.endOpen = () => !$('endsheet').hidden;
  U.endClose = () => { $('endsheet').hidden = true; };
  U.resetSheets = () => { $('endsheet').hidden = true; $('evsheet').hidden = true; shownEvent = null; endShown = false; };

  /* ---------- text sheets ---------- */
  U.howto = function () {
    window.Shell.sheet('How to play', `
<p>A dark object will throw a comet shower at Earth. The <b>doom clock</b> counts quarters to the first dangerous impact. Before it runs out you can build an <b>Ark</b> in orbit and fill it, or turn the shower aside, or both. Each turn is one quarter of a year. Nothing here is a forecast.</p>
<h3>Each quarter</h3>
<ul><li><b>Brief:</b> read what needs you. Sign the <i>Treaty of Exodus</i> once enough blocs have joined.</li>
<li><b>Allocate:</b> split Industry between the ship, the Stayers (bunkers, deflection), growth and welfare. Set launch tempo. Welfare keeps stability up as the clock falls.</li>
<li><b>Knowledge:</b> pick nodes on the map. Understanding runs from Theory to Mastered; higher means a more reliable ship, and Part II inherits it.</li>
<li><b>Projects and Ship:</b> queue modules (hull, reactor, drive, shield, farms, then spin ring, embryo bank, archive). Parts are built on Earth, lifted in launch campaigns, assembled in orbit and, if you choose, tested. Untested modules carry hidden faults.</li>
<li><b>Blocs:</b> twenty regional blocs. Persuade, fund, trade or pressure. Nobody is conquered. Trust above 55 and they join.</li></ul>
<h3>Ends</h3>
<p><b>Ark Departs, Full or Compromised</b> when the doom clock ends or you board early with a hull, reactor and drive installed. <b>Stayer Victory</b> if deflection reaches 100%. <b>Collapse</b> if the world falls apart or the date comes with no ship. The Ark Manifest is saved for Part II.</p>
<h3>Who goes</h3><p>Around the time the hull is half built the council forces <b>the Selection Question</b>: lottery, mixed or merit. It shapes genetic diversity and culture, and who is angry with you.</p>
<h3>Keys</h3><p><kbd>Space</kbd> run or pause &middot; <kbd>Enter</kbd> or <kbd>.</kbd> end quarter &middot; <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed &middot; <kbd>V</kbd> view &middot; <kbd>O</kbd> overlay<br>
<kbd>B</kbd> brief &middot; <kbd>A</kbd> allocate &middot; <kbd>P</kbd> projects &middot; <kbd>K</kbd> knowledge &middot; <kbd>S</kbd> ship &middot; <kbd>C</kbd> blocs &middot; <kbd>L</kbd> log &middot; <kbd>Esc</kbd> menu<br>
On the globe: drag to turn, wheel to zoom, click a bar to pick a bloc. On the Knowledge Map: drag, wheel, arrows, <kbd>Enter</kbd>.</p>`);
  };
  U.credits = function (version) {
    window.Shell.sheet('Credits', `<div class="credits"><div class="studio"><img src="../../assets/mark.png" alt=""><div><b style="font:800 20px/1 var(--sign);letter-spacing:.12em">PROXIMA I: EXODUS</b><br><span>Version ${esc(version)} &middot; &copy; 2026 ElVec1o's Game Studios</span></div></div>
<p>Created by ElVec1o.<br>Code, pictures and game writing: Made with Claude.</p>
<p>The science is simplified and bent for play. It starts from the 2026 reports on Proxima Centauri b: an Earth-sized planet in the habitable zone of a red dwarf 4.25 light-years away. The Earth, the comets and the ship are drawn by code; nothing is downloaded.</p>
<h3>Lettering</h3><p>Big Shoulders Stencil, Barlow and Barlow Semi Condensed, Google Fonts, SIL Open Font License 1.1.</p></div>`);
  };

  /* ---------- the click handlers ---------- */
  function wire() {
    $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
    $('views').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) { app.viewPinned = true; app.setView(b.dataset.view); } });
    $('overlays').addEventListener('click', (e) => { const b = e.target.closest('button[data-ov]'); if (b) { app.scene.setOverlay(b.dataset.ov); syncButtons(); } });
    $('sidebody').addEventListener('click', (e) => {
      const g = e.target.closest('[data-tab-go]'); if (g) { setTab(g.dataset.tabGo); return; }
      const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' && b.type === 'range') return; if (b.disabled) return; const a = b.dataset.act, k = b.dataset.k, v = b.dataset.v, S = app.S;
      if (b.tagName === 'INPUT' && b.type === 'checkbox') { /* handled in change */ return; }
      let r = null;
      switch (a) {
        case 'focus': R.setFocus(S, k, v); break;
        case 'infra': r = R.buyInfra(S, k); break; case 'policy': R.setPolicy(S, v); break; case 'cargo': r = R.buyCargo(S, k, 10); break;
        case 'queue': r = R.queueModule(S, k); break; case 'unqueue': r = R.unqueueModule(S, k); break; case 'up': R.moveModule(S, k, -1); break; case 'down': R.moveModule(S, k, 1); break; case 'retest': r = R.setTest(S, k, true); break;
        case 'drive': r = R.setDesign(S, { drive: v }); break; case 'shield': R.setDesign(S, { shield: +v }); break; case 'reactors': R.setDesign(S, { reactors: +v }); break;
        case 'research': r = R.setResearch(S, k, true); break; case 'stop': R.setResearch(S, k, false); break; case 'wt': { const a2 = S.active.find((x) => x.id === k); if (a2) R.setWeight(S, k, a2.w + (+v)); break; }
        case 'node': selNode = k; app.km.select(k, true); break;
        case 'treaty': r = R.proposeTreaty(S); break; case 'bloc': U.selectBloc(+k); return;
        case 'bloc-act': r = R.blocAction(S, k, selBloc); break; case 'endsheet': U.endSheet(); return;
      }
      if (r && r.msg) app.say(r.msg, r.ok ? 'good' : 'warn');
      app.changed(false);
    });
    $('sidebody').addEventListener('change', (e) => {
      const t = e.target; if (t.type !== 'checkbox') return; const S = app.S, a = t.dataset.act, k = t.dataset.k;
      if (a === 'test') R.setTest(S, k, t.checked); else if (a === 'rush') R.setRush(S, k, t.checked); else if (a === 'spin') { const r = R.setDesign(S, { spin: t.checked }); if (t.checked && !S.proj.spin.on && R.modReq(S, 'spin').ok) R.queueModule(S, 'spin'); }
      app.changed(false);
    });
    $('sidebody').addEventListener('input', (e) => {
      const t = e.target; if (t.dataset.slider == null) return; const S = app.S;
      if (t.dataset.slider === 'alloc') { R.setAlloc(S, t.dataset.k, +t.value); for (const k of Object.keys(S.alloc)) { const sl = $('al-' + k), lb = $('alv-' + k); if (sl) { sl.value = S.alloc[k]; lb.textContent = S.alloc[k] + '%'; } } }
      else if (t.dataset.slider === 'tempo') { R.setTempo(S, +t.value); $('tempov').textContent = S.tempo.toFixed(2); }
      else if (t.dataset.slider === 'crew') { R.setDesign(S, { crew: +t.value }); $('crewv').textContent = f0(S.design.crew); }
      app.changed('light');
    });
    $('sidebody').addEventListener('pointerup', (e) => { const t = e.target; if (t.dataset && t.dataset.slider === 'crew') render(); });
    $('sidebody').addEventListener('keyup', (e) => { const t = e.target; if (t.dataset && t.dataset.slider === 'crew') render(); });
    $('ev-opts').addEventListener('click', (e) => { const b = e.target.closest('button[data-opt]'); if (b) U.eventAnswer(+b.dataset.opt); });
    $('end-foot').addEventListener('click', (e) => {
      const id = e.target.id; if (id === 'e-look') U.endClose(); else if (id === 'e-new') app.toTitle(true); else if (id === 'e-man') { const m = $('mtext'); m.hidden = !m.hidden; $('end-body').scrollTop = 1e6; }
    });
  }
  U.init = function (a) { app = a; buildStatic(); wire(); };
  window.ExodusUI = U;
})();
