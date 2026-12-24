/* Paper and words. Reads the state; every change goes through App.order(). */
(function () {
  'use strict';
  const R = Rules, D = Data, { C, WORLDS, ORDER, SWITCHES, PEOPLE, CREW, TASKS, SHIPS, FLEET, TRUTHS, PROOFS, CARDS, LEVELS } = D;
  const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const wk = (n) => n + (n === 1 ? ' week' : ' weeks'), num = (n) => Math.round(n * 10) / 10, sg = (n) => (n > 0 ? '+' : '') + num(n);
  const the = (w) => (w === 'moon' ? 'the Moon' : WORLDS[w].name), left = (S, p) => { const n = R.workLeft(S, p); return n === null ? '' : ', ' + wk(n); };
  const UI = window.UI = { $, esc, wk, the, byKey: false };
  /* write only when the words changed, and give the focus back to the same control */
  UI.put = function (el, html) {
    if (el._h === html) return false; const a = document.activeElement, k = a && el.contains(a) && (a.dataset.k || a.dataset.o || a.dataset.do || a.dataset.w), sc = el.querySelector('.body'), y = sc ? sc.scrollTop : 0;
    el._h = html; el.innerHTML = html; const s2 = el.querySelector('.body'); if (s2) s2.scrollTop = y;
    if (k) { const b = [...el.querySelectorAll('button')].find((x) => (x.dataset.k || x.dataset.o || x.dataset.do || x.dataset.w) === k); if (b) b.focus({ preventScroll: true }); } return true;
  };
  /* a ticket that gives an order: grey ones still answer when pressed, with the reason */
  function tk(label, stub, o, x) {
    x = x || {}; const why = R.canDo(UI.S, o), radio = !why && R.needRadio(UI.S, o); const tip = why || [x.tip, radio ? 'Nobody of yours is awake there: this goes by radio, +' + C.RADIO + ' noise this week' + (/under the line|over the line/.test(x.tip || '') ? '' : R.breaks(UI.S, C.RADIO)) + '.' : ''].filter(Boolean).join('\n');
    return `<button class="tk ${x.cls || ''} ${why ? 'off' : ''}" data-o="${esc(JSON.stringify(o))}" ${x.key ? 'data-k="' + x.key + '"' : ''} ${x.twice ? 'data-twice="' + esc(x.twice) + '"' : ''} ${why ? 'aria-disabled="true"' : ''} ${x.pressed !== undefined ? 'aria-pressed="' + x.pressed + '"' : ''} ${tip ? 'data-tip="' + esc(tip) + '"' : ''}><span>${label}</span>${stub || radio ? '<i>' + (stub || '') + (radio ? (stub ? ' + ' : '') + 'radio' : '') + '</i>' : ''}</button>`;
  }
  const go = (label, stub, act, cls, tip) => `<button class="tk ${cls || ''}" data-do="${act}" ${tip ? 'data-tip="' + esc(tip) + '"' : ''}><span>${label}</span>${stub ? '<i>' + stub + '</i>' : ''}</button>`;
  UI.go = go;
  UI.date = (t) => new Date(Date.UTC(2191, 9, 12 + 7 * t)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  /* ---- the strip on top ---- */
  UI.top = function (S) {
    const f = R.forecast(S), L = R.loud(S), need = R.holdNeed(S), max = 85, over = L.total > f.line, end = f.weeks && f.weeks <= C.WEEKS - S.turn ? f.weeks : 0;
    const parts = 'Worlds ' + num(L.worlds) + (L.ships ? ', ships under torch ' + L.ships : '') + (L.words ? ', words spoken this week ' + L.words : '') + '.\nIt cannot hear us under ' + f.line + '. The line sinks a little every week, because it comes nearer.';
    const fixTip = 'How sure it is of where we are. At 100 it has us.\nNext week ' + sg(f.up) + '.' + (end ? ' At this noise: ' + wk(end) + ' left.' : f.weeks ? ' At this noise the year ends first.' : ' It is losing us.');
    /* the bars glide from where they stood, so that an order is seen to count */
    const was = [...$('top').querySelectorAll('.bar i, .bar u')].map((e) => [e.offsetLeft, e.offsetWidth, e.tagName]);
    const fresh = UI.put($('top'), `<div class="cell" data-tip="A run is at most ${C.WEEKS} weeks."><small>week ${S.turn} of ${C.WEEKS}</small><b class="wide">${UI.date(S.turn)}</b></div>
<div class="cell grow" id="c-noise" data-tip="${esc(parts)}" aria-label="Noise ${num(L.total)}, hearing line ${f.line}"><small>noise <span class="${over ? 'bad' : 'good'}">${num(L.total)}</span>, <span class="long">hearing </span>line ${f.line}</small><div class="bar ${over ? '' : 'ok'}"><i style="width:${Math.min(100, L.total / max * 100)}%"></i><u style="left:${f.line / max * 100}%"></u></div></div>
<div class="cell grow" id="c-fix" data-tip="${esc(fixTip)}" aria-label="Fix ${Math.round(S.fix)} of 100"><small><span class="long">its </span>Fix<span class="long"> on us</span> <span class="${f.up > 0 ? 'bad' : 'good'}">${Math.round(S.fix)} (${sg(f.up)})</span>${end ? ' ' + '<span class="wide">' + wk(end) + '<span class="long"> left</span></span>' : ''}</small><div class="bar fix"><i style="width:${S.fix}%"></i></div></div>
<div class="cell" id="c-quiet" data-tip="Keep the noise under the hearing line for ${need} weeks in a row and it loses us."><small>quiet<span class="long"> weeks</span> ${S.quiet} of ${need}</small><div class="pips">${Array.from({ length: need }, (_, i) => '<i class="' + (i < S.quiet ? 'on' : '') + '"></i>').join('')}</div></div>
<div class="cell" id="c-votes" data-tip="Votes in the Commission pay for switches, stores and force.\nWorks that are running bring ${R.income(S)} a week."><small>votes</small><b>${S.votes} <small>+${R.income(S)}</small></b></div>
<nav><button class="onphone ${R.alive(S).length && CREW.some((p) => R.awake(S, p) && !S.people[p].ship && !S.people[p].task) ? 'new' : ''}" data-do="crew">People</button><button data-do="truths" class="${PROOFS.some((t) => S.truths[t].found && !S.truths[t].out && !App.seenTruth[t]) ? 'new' : ''}" data-tip="The proofs: where they are, who can find them.">Truths</button><button class="opt" data-do="log" data-tip="Everything that happened.">Log</button><button class="nophone" data-do="undo" data-tip="${App.undoable() ? 'Take back the last order of this week.' : 'Nothing to take back this week.'}">Undo</button><button data-do="menu">Menu</button></nav>`);
    if (fresh && was.length) { const now = [...$('top').querySelectorAll('.bar i, .bar u')], end = now.map((e) => e.style.cssText); now.forEach((e, i) => { if (was[i]) e.style.cssText = e.tagName === 'U' ? 'left:' + was[i][0] + 'px' : 'width:' + was[i][1] + 'px'; }); void $('top').offsetWidth; now.forEach((e, i) => { e.style.cssText = end[i]; }); }
  };

  /* what the last week did, hung under the numbers it speaks of */
  UI.week = function (S) {
    const x = S.week, el = $('week'); el.hidden = !x || !!S.over; if (el.hidden) return;
    UI.put(el, `<span class="long">Last week: </span>noise ${num(x.noise[0])} to ${num(x.noise[1])}, Fix ${sg(x.fix)}, votes ${sg(x.votes)}`);
  };

  /* ---- people and ships ---- */
  UI.crew = function (S) {
    if (window.Mobile && Mobile.phone) return; let h = '';
    for (const p of CREW) {
      const q = S.people[p], P = PEOPLE[p], up = R.awake(S, p), idle = up && !q.ship && !q.task && !S.worlds[q.at].lost;
      const where = q.ship ? 'to ' + the(S.ships[q.ship].to) : WORLDS[q.at].name, what = !up ? 'asleep, ' + wk(P.wakes - S.turn) : q.ship ? wk(S.ships[q.ship].left) : q.task ? TASKS[q.task].name.toLowerCase() + left(S, p) : S.worlds[q.at].lost ? 'needs a ship' : 'has nothing to do';
      h += `<button class="${idle ? 'idle' : ''}" data-do="person:${p}" data-tip="${esc(P.name + ', ' + P.job + '.\n' + P.line)}"><b>${P.name.split(' ')[0]}</b><small class="w">${where}</small><small class="t">${what}</small></button>`;
    }
    h += '<hr>'; for (const s of FLEET) { const x = S.ships[s]; h += `<button class="ship" data-do="ship:${s}" data-tip="${esc(SHIPS[s].name + ', ' + SHIPS[s].kind + '. ' + SHIPS[s].seats + ' seats, ' + SHIPS[s].loads + ' loads.')}"><b>${SHIPS[s].name}</b><small class="t">${x.to ? 'to ' + the(x.to) + ', ' + wk(x.left) : 'at ' + the(x.at)}</small></button>`; }
    UI.put($('crew'), h);
  };

  /* ---- names on the map ---- */
  const size = {}; let seenAt = '', wasOpen = false;
  UI.tags = function (S) {
    let h = '';
    for (const w of ORDER) {
      const o = S.worlds[w], n = R.worldNoise(S, w), who = R.here(S, w), last = R.lasts(S, w); let warn = '';
      if (o.lost) warn = 'silent for good'; else if (S.over && S.over.won) warn = ''; else if (o.empty) warn = 'calls for help'; else if (last !== null && last <= 3) warn = 'stores ' + wk(last); else if (o.gather) warn = 'crowds: ' + wk(C.GATHER - o.gather);
      h += `<button class="tag ${n ? '' : 'hush'} ${o.lost ? 'gone' : ''} ${App.sel === w ? 'sel' : ''}" data-w="${w}" aria-label="${WORLDS[w].name}, noise ${n}">${o.beam ? '<span class="sing"></span>' : ''}<b>${WORLDS[w].name}</b><em>${o.lost ? '' : n ? n : 'quiet'}</em>${warn ? '<span class="warn">' + warn + '</span>' : ''}${who.length ? '<span class="who">' + who.map((p) => '<u>' + PEOPLE[p].name[0] + PEOPLE[p].name.split(' ')[1][0] + '</u>').join('') + '</span>' : ''}<s></s></button>`;
    }
    /* beside an open sheet a small window prints its names smaller: measure again */
    const open = !$('sheet').hidden; if (UI.put($('labels'), h) || open !== wasOpen) UI.resized(); wasOpen = open;
  };
  UI.resized = () => { seenAt = ''; for (const b of $('labels').children) size[b.dataset.w] = [b.offsetWidth, b.offsetHeight, b, b.querySelector('s')]; };
  /* A name takes the best free place near its world: never on another name, on paper or on the numbers, and off the worlds where it can. It keeps
     its place until that place is taken, and glides to a new one. TUNING: what each fault costs, in pixels of distance */
  const COST = { name: 400, wall: 500, world: 170, own: 8, big: 0.7, far: 26, move: 14, glide: 9 }, AIR = 9, spot = {};
  const cut = (a, b, g) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + g, y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + g; return x > 0 && y > 0 ? Math.min(x, y) : 0; };
  const rect = (id) => { const e = $(id); if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); return q.width && q.height ? { x: q.left, y: q.top, w: q.width, h: q.height } : null; };
  const reach = (a, c) => Math.hypot(Math.max(a.x, Math.min(a.x + a.w, c.x)) - c.x, Math.max(a.y, Math.min(a.y + a.h, c.y)) - c.y);
  function choose(list, F, walls, worlds) {
    const u = App.unit(), gap = 6 * u, price = (q, i) => {
      const off = Math.max(0, reach(q, q.a) - q.a.r - gap); let v = off + off * off / COST.far + Math.abs(q.x + q.w / 2 - q.a.x) * 0.12 + (i === q.was ? -COST.move : 0) + (i === (q.id === 'moon' ? 1 : 0) ? -6 : 0);
      for (const c of worlds) { const d = Math.max(0, c.r + 2 - reach(q, c)); if (d) v += c.big ? d * COST.big : (c.id === q.id ? COST.own : COST.world) + d * 2; } for (const c of walls) { const d = cut(q, c, 2); if (d) v += COST.wall + d * 4; } return v; };
    for (const q of list) {
      const { a, w, h } = q, R = a.r + gap, out = [[-w / 2, R], [-w / 2, -R - h], [R, -h / 2], [-R - w, -h / 2], [0, R], [-w, R], [0, -R - h], [-w, -R - h]], step = h + 4;
      for (let k = 1; k < 7; k++) for (const d of [1, -1]) for (const x of [-w / 2, R, -R - w]) out.push([x, -h / 2 + d * k * step], [x, -h / 2 + d * (k - 0.5) * step]);
      /* and the same rows along both edges, for a crowd */
      for (let k = 0; k * step + h <= F.b - F.t; k++) for (const x of [F.l, F.r - w, (F.l + F.r - w) / 2]) out.push([x - a.x, F.t + k * step - a.y]);
      q.can = out.map(([dx, dy], i) => { const c = { id: q.id, a, w, h, was: q.was, x: Math.max(F.l, Math.min(F.r - w, a.x + dx)), y: Math.max(F.t, Math.min(F.b - h, a.y + dy)) }; c.v = price(c, i); return c; });
    }
    /* start from each name in turn, let everyone choose again until nobody moves, and keep the cheapest picture */
    const clash = (c, o) => { const d = cut(c, o, 3); return d ? COST.name + d * 6 : 0; }; let best = null, low = 1e9;
    for (let turn = 0; turn < list.length || (turn < 40 && low >= COST.name); turn++) {
      /* a crowd that finds no peace is asked again in other orders: the widest first, then shuffled, always the same way */
      const at = {}, order = turn < list.length ? list.slice(turn).concat(list.slice(0, turn)) : list.slice().sort((a, b) => (turn === list.length ? b.w - a.w : (a.w * (turn * 37 % 101) + a.a.y * turn) % 97 - (b.w * (turn * 37 % 101) + b.a.y * turn) % 97));
      for (let pass = 0, moves = 1; pass < 6 && moves; pass++) { moves = 0; for (const q of order) { let b = -1, bv = 1e9; for (let i = 0; i < q.can.length; i++) { const c = q.can[i]; let v = c.v; for (const o of list) { if (v >= bv) break; if (o !== q && at[o.id] !== undefined) v += clash(c, o.can[at[o.id]]); } if (v < bv) { bv = v; b = i; } } if (at[q.id] !== b) { at[q.id] = b; moves++; } } }
      let sum = 0; for (let i = 0; i < list.length; i++) { const c = list[i].can[at[list[i].id]]; sum += c.v; for (let j = 0; j < i; j++) sum += clash(c, list[j].can[at[list[j].id]]); } if (sum < low) { low = sum; best = at; }
    }
    /* no room at all beside each other: one name to a row, in the order of their worlds */
    if (low >= COST.name) {
      const mid = (F.t + F.b) / 2, t = Math.max(F.t, ...walls.filter((c) => c.y < mid).map((c) => c.y + c.h + 2)), b = Math.min(F.b, ...walls.filter((c) => c.y >= mid).map((c) => c.y - 2)), rows = list.slice().sort((p, q) => p.a.y - q.a.y), step = (b - t - rows[0].h) / Math.max(1, rows.length - 1);
      if (step >= rows[0].h + 1) { best = {}; const pitch = Math.min(step, rows[0].h + 8), y0 = Math.max(t, Math.min(b - pitch * rows.length, (t + b - pitch * rows.length) / 2)); rows.forEach((q, i) => { q.can.push({ id: q.id, a: q.a, w: q.w, h: q.h, v: 0, x: Math.max(F.l, Math.min(F.r - q.w, q.a.x - q.w / 2)), y: y0 + i * pitch }); best[q.id] = q.can.length - 1; }); }
    }
    return best;
  }
  /* a finger's name is taller than its plate, so two of them can share a place: the nearer plate, or world, has the press */
  UI.nameAt = function (x, y) { let best = null, low = 1e9; for (const b of $('labels').children) { if (b.style.visibility === 'hidden') continue; const q = b.getBoundingClientRect(), a = window.Mobile && Mobile.touch ? AIR : 0, d = reach({ x: q.left, y: q.top + a, w: q.width, h: q.height - a * 2 }, { x, y }); if (d < low) { low = d; best = b; } }
    if (low > 0) for (const w of ORDER) { const p = Scene.where(w), d = p ? Math.hypot(p.x - x, p.y - y) - p.r : 1e9; if (d < low && size[w]) { low = d; best = size[w][2]; } } return best; };
  UI.placeTags = function (dt) {
    if ($('hud').hidden) return; const u = App.unit(), air = window.Mobile && Mobile.touch ? AIR : 0, list = [], worlds = []; let now = '';
    for (const w of ORDER) { const s = size[w], p = s && Scene.where(w); if (!p) continue; const f = p.front; p.id = w; worlds.push(p); if (p.big) worlds.push({ x: p.big.x, y: p.big.y, r: p.big.r, big: true }); list.push({ id: w, a: p, w: s[0], h: s[1] - air * 2, s, f }); now += Math.round(p.x) + ',' + Math.round(p.y) + ','; }
    now += $('slips').childElementCount + $('sheet').hidden + innerWidth + 'x' + innerHeight + $('week').hidden + Tut.room();
    if (now !== seenAt) {
      seenAt = now; const sh = rect('sheet'), top = rect('top'), foot = rect('foot'), crew = rect('crew'); if (!top || !foot) return;
      const F = { l: (crew ? crew.x + crew.w : 0) + 5 * u, r: (sh ? sh.x : innerWidth - Tut.room()) - 5 * u, t: top.y + top.h + 3, b: foot.y - 4 }, walls = ['week', 'zoom'].map(rect).concat([...$('slips').children].map((e) => { const q = e.getBoundingClientRect(); return q.width ? { x: q.left, y: q.top, w: q.width, h: q.height } : null; })).filter(Boolean);
      const see = list.filter((q) => { q.ok = q.f && q.a.x > F.l - 40 * u && q.a.x < F.r + 40 * u && q.a.y > F.t - 40 * u && q.a.y < F.b + 40 * u; q.was = spot[q.id] ? spot[q.id].i : -1; return q.ok; }), at = choose(see, F, walls, worlds) || {};
      for (const q of list) { const k = spot[q.id] = spot[q.id] || {}, c = q.ok && q.can[at[q.id]]; k.ok = !!c; if (c) { k.i = at[q.id]; k.dx = c.x - q.a.x; k.dy = c.y - q.a.y; if (k.x === undefined || !k.shown) { k.x = k.dx; k.y = k.dy; } } k.shown = k.ok; }
    }
    const e = 1 - Math.exp(-(dt || 0) * COST.glide);
    for (const q of list) {
      const k = spot[q.id], b = q.s[2], l = q.s[3]; if (!k) continue; if (!k.ok) { b.style.visibility = 'hidden'; continue; }
      k.x += (k.dx - k.x) * e; k.y += (k.dy - k.y) * e; b.style.visibility = ''; b.style.transform = `translate(${(q.a.x + k.x).toFixed(1)}px,${(q.a.y + k.y - air).toFixed(1)}px)`;
      /* a name that had to stand off is tied to its world by a thread */
      const x = Math.max(0, Math.min(q.w, -k.x)), y = Math.max(0, Math.min(q.h, -k.y)), far = Math.hypot(k.x + x, k.y + y), len = far - q.a.r - 2, a = Math.atan2(-k.y - y, -k.x - x);
      l.style.display = len > 9 * u ? 'block' : 'none'; if (len > 9 * u) { l.style.width = len.toFixed(1) + 'px'; l.style.transform = `translate(${x.toFixed(1)}px,${(y + air).toFixed(1)}px) rotate(${a.toFixed(3)}rad)`; }
    }
  };

  /* ---- a world ---- */
  function meter(name, v, change, marks, cls) { return `<div class="meter"><span>${name}</span><div class="r" role="meter" aria-label="${name}" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="100"><i class="${cls || ''}" style="width:${v}%"></i>${marks.map((m) => '<u class="' + (m[1] || '') + '" style="left:' + m[0] + '%"></u>').join('')}</div><span>${Math.floor(v)} <span class="${change[1]}">(${sg(change[0])})</span></span></div>`; }
  const why = (a) => a.length ? a.map((x) => x[0] + ' ' + sg(x[1])).join('\n') : 'nothing changes it';
  function world(S, w) {
    const o = S.worlds[w], d = WORLDS[w], n = R.worldNoise(S, w), head = (sub) => `<header><div><h2>${d.name}</h2><p>${sub}</p></div><button class="x" data-do="close">Close</button></header>`, who = R.here(S, w);
    const docked = FLEET.filter((x) => S.ships[x].at === w), ships = docked.length ? `<div class="sec" id="s-ships"><h3>Ships here</h3><div class="rows">${docked.map((x) => `<div class="row"><div><b>${SHIPS[x].name}</b><small>${SHIPS[x].kind}, ${SHIPS[x].seats} seats, ${SHIPS[x].loads} loads</small></div>${go('Send', '', 'draft:' + x, '', 'Choose who goes, what it carries and how it flies.')}</div>`).join('')}</div></div>` : '';
    if (o.lost) return head(d.place) + '<div class="body"><div class="sec"><p class="say">Nobody answers. The last message was a list of names.</p></div>' + (who.length ? `<div class="sec"><h3>Your people here</h3><p>${who.map((p) => PEOPLE[p].name).join(', ')}. ${docked.length ? 'A ship can take them away.' : 'Send a ship here, without stores, to bring them away.'}</p></div>` : '') + ships + '</div>';
    const f = R.worldWeek(S, w), up = who.some((p) => R.awake(S, p)); let h = head(d.place + '. Noise ' + n + '.') + '<div class="body">';
    if (o.beam) { const rate = R.talkRate(S, w), cut = who.some((p) => S.people[p].task === 'cut'), x = R.stormEffect(S, w);
      h += `<div class="sec" id="s-beam"><h3>The Children hold ${d.dishName}: <span class="red">+${d.dish} noise</span></h3><p>${rate || cut ? [rate && 'They are being talked to: ' + wk(Math.max(1, Math.ceil((d.talk - o.beam.prog) / rate))) + ' to go.', cut && 'Somebody is at the cable: ' + wk(R.cutWeeks(S, w)) + ' to go.'].filter(Boolean).join(' ') : 'They sing to the sky all day. Send someone to talk them out, or to cut the cable.'}</p><div class="tks">${tk('Storm it', C.STORM_COST + ' votes', { k: 'storm', w }, { twice: 'People will die. Press again', tip: 'Silent at once. About ' + x.dead + ' people die.\nHere: fear +' + x.fear + ', trust -' + x.trust + '. Every other world: fear +' + x.fearAll + ', trust -' + x.trustAll + '.' })}</div></div>`; }
    h += `<div class="sec" id="s-mood"><div data-tip="Belief that keeping quiet is right. The blue marks are what each switch asks for: 40, 45, 55.\n${esc(why(f.why.trust))}">${meter('Trust', o.trust, [f.trust, f.trust < 0 ? 'red' : 'green'], [[40], [45], [55]])}${asks(o.trust, d)}</div><div data-tip="At ${C.FEAR_RIOT} crowds gather, and after ${C.GATHER} weeks they take a transmitter.\n${esc(why(f.why.fear))}">${meter('Fear', o.fear, [f.fear, f.fear > 0 ? 'red' : 'green'], d.dish ? [[C.FEAR_RIOT, 'red']] : [], o.fear >= 60 ? 'bad' : '')}</div>` + (d.stock < 99 ? `<div class="meter" data-tip="Food, water and parts, in weeks. The storehouse here holds ${d.cap}. With empty shelves a world calls for help, +${C.CRY} noise, and after four such weeks it is lost."><span>Stores</span><div class="r"><i class="${o.stock <= 0 || (!o.sw.beacons && o.stock <= 3) ? 'bad' : ''}" style="width:${Math.min(100, o.stock / d.cap * 100)}%"></i></div><span>${o.stock} of ${d.cap} <span class="${f.stock < 0 ? 'red' : f.stock ? 'green' : ''}">(${f.stock ? sg(f.stock) : o.sw.beacons ? 'full' : '0'})</span></span></div>${larder(S, w)}` : '') + '</div>';
    h += '<div class="sec" id="s-switch"><h3>What makes the noise</h3><div class="rows">';
    const off = (s) => (s === 'beacons' && d.stock >= 99 ? 'No ships find their way in. Earth feeds itself.' : SWITCHES[s].off);
    if (d.stock < 99 && o.stock <= 0) h += `<div class="row"><span class="lampdot on"></span><div><b>Calls for help</b><small>noise ${C.CRY}, as long as the shelves are empty</small></div></div>`;
    for (const s of R.SW) { if (!d.sw[s]) continue; const on = o.sw[s], W = SWITCHES[s]; h += `<div class="row"><span class="lampdot ${on ? 'on' : ''}"></span><div><b>${W.name}</b><small>${on ? 'noise ' + d.sw[s] + (s === 'works' && d.votes ? ', brings ' + d.votes + (d.votes > 1 ? ' votes' : ' vote') + ' a week' : '') + (o.trust < W.need ? '. Needs trust ' + W.need : '') : off(s)}</small></div>${on ? tk('Turn off', W.cost + ' votes', { k: 'switch', w, s }, { tip: off(s) }) : tk('Turn on', '', { k: 'switch', w, s }, { tip: 'Noise +' + d.sw[s] + R.breaks(S, d.sw[s] + (up ? 0 : C.RADIO)) + '.' })}</div>`; }
    h += '</div></div>';
    /* a phone has room for the one press only */
    const show = R.unseen(S, w), gives = (a) => { const n = (k) => a.reduce((x, t) => x + (TRUTHS[t][k] || 0), 0); return 'trust +' + n('trust') + (n('calm') ? ', fear -' + n('calm') : ''); };
    if (show.length) h += `<div class="sec" id="s-show"><h3>Truths they have not seen</h3><div class="tks">${show.length > 1 ? tk('Show them all ' + show.length, gives(show), { k: 'showall', w }) : ''}${show.length > 1 && window.Mobile && Mobile.phone ? '' : show.map((t) => tk('Show ' + R.low(t), gives([t]), { k: 'show', t, w })).join('')}</div></div>`;
    h += `<div class="sec" id="s-people"><h3>${up ? 'Your people here' : (who.length ? 'Nobody of yours is awake here.' : 'None of your people are here.') + ' Orders go by radio: +' + C.RADIO + ' noise each.'}</h3><div class="rows">`;
    for (const p of who) { const P = PEOPLE[p], q = S.people[p]; h += `<div id="p-${p}"><div class="row"><div><b>${P.name}</b><small>${P.job}. ${R.awake(S, p) ? '' : 'Asleep: ' + wk(P.wakes - S.turn) + ' more.'}</small></div></div>`;
      if (R.awake(S, p)) h += '<div class="tks">' + Object.keys(TASKS).filter((t) => (t !== 'cut' || (P.cut && o.beam)) && (t !== 'grow' || P.grow) && (t !== 'guard' || P.guard) && (t !== 'study' || P.study) && (t !== 'talk' || o.beam)).map((t) => { const v = t === 'trust' ? sg(P.trust) : t === 'calm' ? sg(-P.calm) : t === 'talk' ? wk(Math.max(1, Math.ceil((d.talk - o.beam.prog) / talkIf(S, w, p)))) : t === 'cut' ? wk(R.cutWeeks(S, w)) + ', ' + C.CUT_RISK * 100 + '% found out' : t === 'study' && R.truthHere(S, p, w) ? wk(R.studyWeeks(S, p, w)) : ''; return tk(TASKS[t].name, v, { k: 'task', p, t: q.task === t ? null : t }, { cls: q.task === t ? 'on' : '', pressed: q.task === t, key: p + ':' + t, tip: t === 'study' && R.truthHere(S, p, w) ? 'Here: ' + TRUTHS[R.truthHere(S, p, w)].name + '.' : TASKS[t].tip }); }).join('') + '</div>'; h += '</div>'; }
    h += '</div></div>';
    return h + ships + `<div class="sec"><p class="say">${d.tie}</p></div></div>`;
  }
  /* how long the shelves last in the dark, against the quiet that is needed: said before it hurts */
  function larder(S, w) {
    const o = S.worlds[w], n = R.lasts(S, w), gone = R.loud(S).total <= R.line(S) ? S.quiet : 0, need = R.holdNeed(S) - gone, load = FLEET.filter((x) => S.ships[x].to === w && S.ships[x].load).map((x) => 'The ' + SHIPS[x].name + ' brings ' + wk(S.ships[x].load * C.LOAD) + ' of stores in ' + wk(S.ships[x].left) + '.').join(' ');
    const say = o.stock <= 0 ? '<span class="red">The shelves are empty. ' + (o.sw.beacons ? 'The beacons bring the first ships next week.' : wk(4 - o.empty) + ' left.') + '</span>' : n === null ? 'The greenhouse feeds them.' : o.sw.beacons ? 'In the dark this lasts ' + wk(n) + '. The quiet needs ' + need + '.' : '<span class="' + (n < need ? 'red' : 'green') + '">Lasts ' + wk(n) + '. The quiet needs ' + need + (gone ? ' more' : '') + '.</span>';
    return '<p class="asks">' + say + (load ? ' ' + load : '') + '</p>';
  }
  /* the names of the three blue marks; one that is reached turns green */
  const asks = (trust, d) => '<p class="asks">asked for: ' + R.SW.filter((s) => d.sw[s]).sort((a, b) => SWITCHES[a].need - SWITCHES[b].need).map((s) => '<span class="' + (trust >= SWITCHES[s].need ? 'green' : '') + '">' + SWITCHES[s].name.toLowerCase() + ' ' + SWITCHES[s].need + '</span>').join(', ') + '</p>';
  function talkIf(S, w, p) { if (S.people[p].task === 'talk') return R.talkRate(S, w); const c = JSON.parse(JSON.stringify(S)); c.people[p].task = 'talk'; return R.talkRate(c, w); }

  /* ---- a journey ---- */
  function draft(S) {
    const q = App.draft, x = SHIPS[q.ship], at = S.ships[q.ship].at, here = R.here(S, at), o = App.draftOrder(), no = q.to ? R.canDo(S, o) : 'Choose where it goes.';
    let h = `<header><div><h2>${x.name}</h2><p>At ${the(at)}. ${x.kind[0].toUpperCase() + x.kind.slice(1)}</p></div><button class="x" data-do="close">Close</button></header><div class="body"><div class="sec" id="d-to"><h3>Where to? Press a world here or on the map</h3><div class="tks">${ORDER.filter((w) => w !== at && (!S.worlds[w].lost || R.here(S, w).length)).map((w) => `<button class="tk ${q.to === w ? 'on' : ''}" data-do="to:${w}" aria-pressed="${q.to === w}"><span>${WORLDS[w].name}</span>${WORLDS[w].stock < 99 && !S.worlds[w].lost && !S.worlds[w].sw.beacons ? '<i>stores ' + S.worlds[w].stock + '</i>' : ''}</button>`).join('')}</div></div>`;
    h += `<div class="sec" id="d-crew"><h3>Who goes? ${q.crew.length} of ${x.seats} seats</h3><div class="tks">${here.length ? here.map((p) => `<button class="tk ${q.crew.includes(p) ? 'on' : ''} ${R.awake(S, p) ? '' : 'off'}" data-do="seat:${p}" aria-pressed="${q.crew.includes(p)}"><span>${PEOPLE[p].name}</span>${S.people[p].task ? '<i>' + TASKS[S.people[p].task].name.toLowerCase() + '</i>' : ''}</button>`).join('') : '<p>Nobody of yours is here. The ship can still carry stores.</p>'}</div></div>`;
    h += `<div class="sec"><h3>Stores: ${C.LOAD} weeks a load, ${C.LOAD_COST} vote each</h3>${WORLDS[at].yard && !S.worlds[at].lost ? `<div class="step"><button class="tk" data-do="less"><span>Less</span></button><b>${q.loads}</b><button class="tk" data-do="moreload"><span>More</span></button><small>of ${x.loads}</small></div>` : S.worlds[at].lost ? '<p>Nobody is left here to load stores.</p>' : '<p>Stores are loaded at Earth, Mars or Callisto only.</p>'}${land(S, q)}</div>`;
    const t = (m) => q.to ? wk(R.travel(S, q.ship, q.to, m)) : '';
    h += `<div class="sec" id="d-mode"><h3>How?</h3><div class="tks"><button class="tk ${q.mode === 'drift' ? 'on' : ''}" data-do="mode:drift" aria-pressed="${q.mode === 'drift'}"><span>Drift, silent</span>${q.to ? '<i>' + t('drift') + '</i>' : ''}</button><button class="tk ${q.mode === 'torch' ? 'on' : ''}" data-do="mode:torch" aria-pressed="${q.mode === 'torch'}" data-tip="The engine is heard: +${C.TORCH} noise every week of the journey."><span>Torch, +${C.TORCH} noise a week</span>${q.to ? '<i>' + t('torch') + '</i>' : ''}</button></div></div>`;
    h += `<div class="sec"><button class="tk want go ${no ? 'off' : ''}" id="d-go" data-do="send" ${no ? 'aria-disabled="true" data-tip="' + esc(no) + '"' : ''}><span>Send ship</span><i>${q.loads ? q.loads * C.LOAD_COST + (q.loads > 1 ? ' votes' : ' vote') : 'free'}</i></button>${no ? '<p class="red" style="margin-top:6px">' + no + '</p>' : ''}</div></div>`; return h;
  }
  /* what the stores there will be when it arrives, so that no load is paid for and lost */
  function land(S, q) {
    if (!q.to || S.worlds[q.to].lost) return ''; if (WORLDS[q.to].stock >= 99) return '<p>Earth feeds itself.</p>';
    const a = R.arrival(S, q.to, R.travel(S, q.ship, q.to, q.mode), q.loads), W = q.to === 'moon' ? 'The Moon' : WORLDS[q.to].name;
    return a.lost ? `<p class="red">${W} will be lost before it arrives.</p>` : `<p>${W} will have ${a.stock} of ${WORLDS[q.to].cap} weeks of stores when it arrives.${S.worlds[q.to].sw.beacons ? ' With its beacons on it fills by itself.' : ''}${a.spill ? ' <span class="red">' + wk(a.spill) + ' of the load will not fit.</span>' : ''}</p>`;
  }
  function truths(S) {
    let h = '<header><div><h2>Truths</h2><p>Show them by hand: slow and silent. Or publish: fast, loud, frightening.</p></div><button class="x" data-do="close">Close</button></header><div class="body">';
    for (const t of PROOFS) { const T = TRUTHS[t], q = S.truths[t], who = T.by.map((p) => PEOPLE[p].name).join(' or '), where = T.at.map((w) => WORLDS[w].name).join(' or ');
      h += `<div class="sec"><div class="row"><div><b>${T.name}</b><small>${q.out ? 'Everyone has read it.' : q.found ? 'Seen on ' + ORDER.filter((w) => S.worlds[w].shown[t]).length + ' of 8 worlds. Trust +' + T.trust + ' where it is shown.' : 'Not found. ' + who + ' on ' + where + ', ' + wk(T.weeks - q.prog) + (T.after && !S.truths[T.after].found ? ', after ' + R.low(T.after) : '') + '.'}</small></div>${q.found ? '<span class="stamp">found</span>' : ''}</div>${q.found ? '<p class="say">' + T.text + '</p>' : ''}${t === 'line' ? '<p>Raises the hearing line by ' + T.line + ': we would know how well it hears.</p>' : ''}${q.found && !q.out ? '<div class="tks">' + tk('Publish', C.PUBLISH + ' noise', { k: 'publish', t }, { twice: 'Everyone will read it. Press again', tip: 'Every world that has not seen it: trust +' + Math.round(T.trust * 0.6) + (T.fear - (T.calm || 0) / 2 ? ', fear ' + sg(T.fear - (T.calm || 0) / 2) : '') + '. +' + C.PUBLISH + ' noise this week' + R.breaks(S, C.PUBLISH) + '.' }) + '</div>' : ''}</div>`; }
    return h + '</div>';
  }
  /* on a phone the list of people lives in a sheet, so that the map keeps the glass */
  function crewSheet(S) {
    const where = (p) => { const q = S.people[p]; return q.ship ? 'to ' + the(S.ships[q.ship].to) + ', ' + wk(S.ships[q.ship].left) : WORLDS[q.at].name + ', ' + (!R.awake(S, p) ? 'asleep, ' + wk(PEOPLE[p].wakes - S.turn) : q.task ? TASKS[q.task].name.toLowerCase() + left(S, p) : S.worlds[q.at].lost ? 'needs a ship' : 'free'); };
    return '<header><div><h2>People and ships</h2><p>Press one to go there.</p></div><button class="x" data-do="close">Close</button></header><div class="body"><div class="sec rows">' + CREW.map((p) => `<button class="tk line" data-do="person:${p}"><span><b>${PEOPLE[p].name}</b><small>${where(p)}</small></span></button>`).join('') + '</div><div class="sec rows">' + FLEET.map((s) => { const x = S.ships[s]; return `<button class="tk line" data-do="ship:${s}"><span><b>${SHIPS[s].name}</b><small>${x.to ? 'to ' + the(x.to) + ', ' + wk(x.left) : 'at ' + the(x.at)}</small></span></button>`; }).join('') + '</div></div>';
  }
  UI.sheet = function (S) {
    const el = $('sheet'), v = App.view, was = el.hidden; if (!v) { el.hidden = true; el._h = ''; return was !== true; }
    el.hidden = false; const body = v === 'world' ? world(S, App.sel) : v === 'draft' ? draft(S) : v === 'truths' ? truths(S) : v === 'crew' ? crewSheet(S) : logSheet(S);
    if (el._v !== v + App.sel) { el._h = ''; const b = el.querySelector('.body'); if (b) b.scrollTop = 0; el._v = v + App.sel; }
    if (UI.put(el, body)) { const b = el.querySelector('.body'); const m = document.createElement('button'); m.className = 'more'; m.textContent = 'More below'; m.dataset.do = 'scroll'; el.append(m); const see = () => { m.hidden = b.scrollTop + b.clientHeight >= b.scrollHeight - 30 * App.unit(); }; b.onscroll = see; see(); }
    return was;
  };
  function logSheet(S) {
    const weeks = []; for (const l of S.log.slice().reverse()) { if (!weeks.length || weeks[weeks.length - 1][0].t !== l.t) weeks.push([]); weeks[weeks.length - 1].push(l); }
    return '<header><div><h2>Log</h2><p>Newest first. Your orders are in grey.</p></div><button class="x" data-do="close">Close</button></header><div class="body">' + weeks.map((a) => `<div class="sec log"><h3>week ${a[0].t}, ${UI.date(a[0].t)}</h3>${a.map((l) => `<p class="${l.kind === 'order' ? 'mine' : l.kind === 'bad' ? 'red' : ''}">${l.text}</p>`).join('')}</div>`).join('') + '</div>';
  }

  /* ---- bottom ---- */
  UI.foot = function (S) {
    const a = Advice.hint(S), f = R.forecast(S);
    const text = S.over ? (S.over.won ? 'It has lost us. The stars are coming back.' : 'The run is over.') : S.card ? 'A message is waiting.' : a.text;
    UI.put($('foot'), `<p id="nextline"><small>${App.tutOn() ? 'lesson' : 'now'}</small>${App.tutOn() ? 'Follow the yellow card.' : esc(text)}</p>${a && a.w && !App.tutOn() ? go('Show me', '', 'advice', '', 'Opens this world. What to do there is yours to decide.') : ''}${go('Undo', '', 'undo', 'onphone')}${S.over ? go('How it ended', '', 'ended', 'next want') : go('Next week', window.Mobile && Mobile.touch ? '' : 'space', 'next', 'next want', 'Noise ' + num(f.loud) + ', line ' + f.line + '. Fix ' + sg(f.up) + '. Votes +' + R.income(S) + '.')}`);
    UI.week(S); const l = S.over ? [] : S.log.filter((x) => x.kind !== 'order' && x.t === S.turn).slice(-4).reverse(); UI.put($('slips'), l.map((x) => `<button class="slip ${x.kind}" ${x.w ? 'data-w="' + x.w + '"' : 'data-do="log"'}>${x.text}</button>`).join(''));
  };

  /* ---- cards, end ---- */
  let openAt = 0; UI.cardReady = () => performance.now() - openAt > 450; UI.keyReady = () => performance.now() - openAt > 700;
  /* the page behind a window sleeps: no Tab, no Enter reaches it. The lesson steps aside, and its voice with it */
  const BEHIND = ['hud', 'labels', 'sheet', 'tut', 'title']; let opener = null;
  UI.modal = function (html, wide) { const m = $('modal'), a = document.activeElement; const head = (t) => (/<h2>.*?<\/h2>/.exec(t) || [''])[0], same = !m.hidden && head(m._h || '') === head(html); if (m.hidden) opener = UI.byKey && a && a.tagName === 'BUTTON' ? a : null; if (Tut.on) { $('tut').hidden = true; Sfx.hush(); } for (const id of BEHIND) $(id).inert = true; m.hidden = false; m._h = html; m.innerHTML = `<div class="paper ${wide ? 'wide' : ''}" tabindex="-1"><div class="in">${html}</div></div>`; if (!same) openAt = performance.now(); $('toasts').innerHTML = ''; m.firstChild.focus({ preventScroll: true }); };
  UI.unmodal = () => { $('modal').hidden = true; $('modal').innerHTML = ''; for (const id of BEHIND) $(id).inert = false; if (opener && UI.byKey && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; };
  UI.card = function (S) {
    const c = CARDS[S.card]; UI.modal(`<div class="from">${c.who}</div><h2>${c.title}</h2><p class="say">${c.text}</p>${c.opts.map((o, i) => { const no = R.canDo(S, { k: 'card', i }); return `<div class="ans"><button class="tk ${no ? 'off' : ''}" data-o="${esc(JSON.stringify({ k: 'card', i }))}" ${no ? 'aria-disabled="true"' : ''}><span>${o.t}</span></button><small class="${no ? 'red' : ''}">${R.describe(o.eff, S).join('. ')}.${no ? ' ' + no : ''}</small></div>`; }).join('')}`);
  };
  UI.news = (n) => UI.modal(`<div class="from">${n.from || 'Triton, Deep Sky Observatory'}</div><h2>${n.title}</h2><p class="say">${n.text}</p><p>${n.eff.join('. ')}.</p>${go('Go on', '', 'newsok', 'want')}`);
  UI.end = function (S) {
    const E = R.ENDS[S.over.why], h = S.hist, W = 360, H = 130, max = Math.max(100, ...h.map((x) => x.loud)), X = (i) => 4 + i / Math.max(1, h.length - 1) * (W - 8), Y = (v) => H - 4 - v / max * (H - 12), path = (k) => h.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x[k]).toFixed(1)).join('');
    const lost = ORDER.filter((w) => S.worlds[w].lost).map((w) => WORLDS[w].name), found = PROOFS.filter((t) => S.truths[t].found).length;
    UI.modal(`<div class="row"><div class="from">${UI.date(S.turn)}, week ${S.turn}. ${LEVELS[S.level].name}, seed ${S.seed}</div><span class="stamp ${S.over.won ? '' : 'r'}">${S.over.won ? 'it has lost us' : 'lost'}</span></div><h2>${E[0]}</h2><p class="say">${E[1]}</p><div class="two"><div><h3>Our noise, week by week, against the hearing line</h3><svg viewBox="0 0 ${W} ${H + 16}" width="100%" role="img" aria-label="Noise over the run"><path d="${path('loud')}" fill="none" stroke="#101a24" stroke-width="2"/><path d="${path('line')}" fill="none" stroke="#1c49b8" stroke-width="2" stroke-dasharray="6 4"/><path d="${path('fix')}" fill="none" stroke="#a31d2b" stroke-width="2"/><text x="4" y="${H + 12}">black: noise</text><text x="104" y="${H + 12}" style="fill:#1c49b8">dashes: hearing line</text><text x="262" y="${H + 12}" style="fill:#a31d2b">red: its Fix</text></svg><ul><li>Worlds alive: ${8 - lost.length} of 8${lost.length ? ' (lost: ' + lost.join(', ') + ')' : ''}</li><li>Truths found: ${found} of 5</li><li>Transmitters stormed: ${S.storms}</li><li>Loads of stores sent: ${S.fed || 0}</li><li>Orders by radio: ${S.radios}</li><li>Dead: ${S.dead.toLocaleString('en-GB')}</li></ul></div><div><h3>What happened</h3><ul>${R.story(S, 9).map((k) => '<li>week ' + k.t + ': ' + esc(k.text) + '</li>').join('')}</ul>${S.over.won ? '' : '<h3>Next time</h3><ul>' + R.nextTime(S).map((x) => '<li>' + x + '</li>').join('') + '</ul>'}</div></div><div class="tks last">${go('New run', '', 'newrun', 'want')}${go('Same seed', String(S.seed), 'sameseed')}${go('Look at the map', '', 'lookend')}${go('Title', '', 'totitle')}</div>`, true);
  };
  UI.toast = function (text, bad) { for (const x of [...$('toasts').children]) if (x.textContent === text) x.remove(); const b = document.createElement('div'); b.className = 'toast ' + (bad ? 'bad' : ''); b.textContent = text; const T = $('toasts'); T.prepend(b); while (T.children.length > (window.Mobile && Mobile.phone ? 1 : 3)) T.lastChild.remove(); setTimeout(() => b.remove(), bad ? 9000 : 4000); };
})();
