/* Iron Laurels: the cabinet side. Menus, the tour, records, two players, two devices, sound. */
'use strict';
const $ = (id) => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d'), menu = $('menu');
g.imageSmoothingEnabled = false;
const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('keys', !touch);
const byId = (id) => EVENTS.find((e) => e.id === id);
const ORDER = EVENTS.map((e) => e.id);
const TAG = { s: 's', m: 'm', pts: 'pts', hit: 'hit', kg: 'kg' };

/* ---------- saved: records and tour scores ---------- */
const KEY = 'ironlaurels-1';
let save = { rec: {}, hi: [], seen: {}, mute: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (_) {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} };
const HOUSE = ['MRR', 'ORT', 'HLV', 'VNC', 'KSL'];
function records(ev) {
  if (!Array.isArray(save.rec[ev.id])) save.rec[ev.id] = HOUSE.map((n, k) => {
    const top = ev.q[1], step = ev.low ? 1 + k * 0.025 : 1 - k * 0.03;
    const v = top * step;
    return [n, ev.unit === 'pts' || ev.unit === 'hit' || ev.unit === 'kg' ? Math.round(v) : +v.toFixed(2)];
  });
  return save.rec[ev.id];
}
const hiTable = () => (save.hi.length ? save.hi : [['MRR', 24000], ['ORT', 19000], ['HLV', 15000], ['VNC', 11000], ['KSL', 7000]]);
const better = (ev, a, b) => a !== null && (b === null || (ev.low ? a < b : a > b));
const passes = (ev, v, div) => v !== null && (ev.low ? v <= ev.q[div] : v >= ev.q[div]);
const show_ = (ev, v) => v === null ? '—' : fmt[ev.unit](v);

/* ---------- sound ---------- */
let ac = null, muted = !!save.mute, noiseBuf = null;
function audio() { try { ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch (_) {} return ac; }
function tone(f, d = 0.1, type = 'square', v = 0.05, to, at = 0) {
  if (muted || !audio()) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), a = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v, f = 900, at = 0, q = 0.7) {
  if (muted || !audio()) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const data = noiseBuf.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + at, s = ac.createBufferSource(), a = ac.createGain(), b = ac.createBiquadFilter();
  s.buffer = noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
  a.gain.setValueAtTime(0.0008, t); a.gain.exponentialRampToValueAtTime(v, t + Math.min(0.08, d / 3)); a.gain.exponentialRampToValueAtTime(0.0008, t + d);
  s.connect(b).connect(a).connect(ac.destination); s.start(t, Math.random()); s.stop(t + d);
}
const SOUNDS = {
  gun: () => { noise(0.25, 0.5, 1800); tone(90, 0.2, 'sawtooth', 0.1, 40); }, set: () => tone(330, 0.18, 'square', 0.04),
  cheer: () => { noise(2.2, 0.12, 1100, 0, 0.5); [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.16, 'square', 0.05, 0, k * 0.09)); },
  foul: () => { tone(220, 0.25, 'sawtooth', 0.06, 110); tone(165, 0.4, 'sawtooth', 0.06, 70, 0.2); },
  jump: () => tone(260, 0.18, 'square', 0.05, 780), step: () => tone(110, 0.05, 'triangle', 0.08), thud: () => { noise(0.18, 0.3, 220); tone(80, 0.15, 'triangle', 0.1, 40); },
  throw: () => noise(0.5, 0.2, 2200), whoosh: () => noise(0.22, 0.12, 600), splash: () => noise(0.12, 0.09, 1600), breath: () => noise(0.3, 0.07, 400),
  draw: () => tone(160, 0.5, 'triangle', 0.04, 240), arrow: () => noise(0.18, 0.16, 3200), thock: () => tone(190, 0.12, 'triangle', 0.14, 90),
  shot: () => { noise(0.22, 0.45, 900); tone(120, 0.12, 'sawtooth', 0.09, 50); }, pull: () => tone(700, 0.08, 'square', 0.03, 500), break: () => noise(0.25, 0.25, 2600), click: () => tone(900, 0.03, 'square', 0.03),
  lift: () => tone(200, 0.25, 'square', 0.05, 520), clank: () => { tone(1250, 0.1, 'square', 0.035); tone(830, 0.18, 'triangle', 0.06); },
  coin: () => { tone(988, 0.08, 'square', 0.05); tone(1319, 0.28, 'square', 0.05, 0, 0.08); }, tick: () => tone(600, 0.04, 'square', 0.03),
};
SFX = (n) => { if (mode !== 'demo') SOUNDS[n]?.(); };
/* an original march for the title and menus, and a short call before each event */
const LEAD = [67, 0, 72, 72, 74, 0, 76, 0, 79, 76, 72, 0, 74, 0, 0, 0, 69, 0, 72, 72, 76, 0, 77, 0, 76, 74, 71, 0, 72, 0, 0, 0];
const BASS = [48, 55, 48, 55, 45, 52, 43, 50, 53, 48, 53, 48, 43, 50, 48, 43];
let beat = 0, nextBeat = 0;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
setInterval(() => {
  if (muted || document.hidden || !ac || ac.state !== 'running' || !['splash', 'menu', 'pick'].includes(mode)) { nextBeat = 0; return; }
  if (!nextBeat || nextBeat < ac.currentTime) nextBeat = ac.currentTime + 0.05;
  while (nextBeat < ac.currentTime + 0.3) {
    const at = nextBeat - ac.currentTime, n = LEAD[beat % 32];
    if (n) tone(hz(n), 0.17, 'square', 0.022, 0, at);
    if (beat % 2 === 0) tone(hz(BASS[(beat / 2) % 16]), 0.22, 'triangle', 0.07, 0, at);
    if (beat % 4 === 2) noise(0.08, 0.04, 5000, at);
    beat++; nextBeat += 0.15;
  }
}, 80);
const fanfare = () => [60, 64, 67, 72, 67, 72].forEach((n, k) => tone(hz(n), k === 5 ? 0.45 : 0.12, 'square', 0.045, 0, k * 0.11));

/* ---------- small helpers ---------- */
let mode = 'splash', match = null, paused = false, idle = 0, credits = 0, timers = [], net = null, clockT = 0;
const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
const clearTimers = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; };
function show(html, cls = '') {
  menu.className = cls; menu.innerHTML = html; menu.hidden = false; menu.onclick = null; menu.scrollTop = 0;
  $('pad').hidden = true; $('tools').hidden = true; releaseAll();
}
const on = (id, fn) => { const el = $(id); if (el) el.onclick = (e) => { e.stopPropagation(); audio(); SOUNDS.tick(); fn(); }; };
const hide = () => { menu.hidden = true; menu.innerHTML = ''; };
let noteT;
function note(m) { $('msg').textContent = m; $('msg').hidden = false; clearTimeout(noteT); noteT = setTimeout(() => ($('msg').hidden = true), 3000); }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const newSeed = () => (Math.random() * 1e9) | 0;

/* ---------- title and menus ---------- */
function title() {
  clearTimers(); netClose(); mode = 'splash'; match = null; paused = false; idle = 0;
  show(`<div class="logo"><span>IRON LAURELS</span><small>TWELVE EVENTS · ONE CROWN · 1996</small></div><button class="go blink" id="start">INSERT COIN</button><p>TOP SCORE ${hiTable()[0][0]} ${hiTable()[0][1]} · CREDIT ${credits}</p>`, 'splash');
  const coin = () => { audio(); credits = Math.min(99, credits + 3); SOUNDS.coin(); main(); };
  on('start', coin); menu.onclick = coin;
}
function main() {
  clearTimers(); netClose(); mode = 'menu'; match = null; paused = false;
  show(`<h1>IRON LAURELS</h1>
  <button class="item" id="mtour">▶ GAMES TOUR</button>
  <button class="item" id="mone">⚡ SINGLE EVENT</button>
  ${touch ? '' : '<button class="item" id="mtwo">👥 2 PLAYERS</button>'}
  <button class="item" id="mlink">📱 TWO DEVICES</button>
  <button class="item" id="mrec">★ RECORDS</button>
  <button class="item" id="mhow">? HOW TO PLAY</button>
  <button class="item" id="mback">◀ TITLE</button>`, 'main');
  on('mtour', () => pickAthlete('PICK YOUR ATHLETE', [], (a) => pickDivision((div) => pay(() => startMatch({ kind: 'tour', events: ORDER, div, looks: [a] })))));
  on('mone', () => pickAthlete('PICK YOUR ATHLETE', [], (a) => pickEvent((id) => startMatch({ kind: 'practice', events: [id], div: 0, looks: [a] }))));
  on('mtwo', () => pickAthlete('PLAYER 1, PICK', [], (a) => pickAthlete('PLAYER 2, PICK', [a], (b) => pickProgramme((events) => startMatch({ kind: 'versus', events, div: 0, looks: [a, b] })))));
  on('mlink', linkUp); on('mrec', () => recordsScreen(0)); on('mhow', howAll); on('mback', title);
  menu.querySelector('button').focus({ preventScroll: true });
}
const pay = (fn) => { if (credits < 1) { note('INSERT COIN'); return title(); } credits--; fn(); };
function pickAthlete(head, taken, done, back = main) {
  mode = 'pick';
  show(`<h2>${head}</h2><div class="grid">${LOOKS.map((l, i) => `<button class="card" id="a${i}" ${taken.includes(i) ? 'disabled' : ''} style="border-color:${l.top}"><canvas width="64" height="84" style="width:64px;height:84px;image-rendering:pixelated"></canvas><b>${l.name}</b></button>`).join('')}</div><button class="go alt" id="back">BACK</button>`);
  LOOKS.forEach((l, i) => { const c = menu.querySelector(`#a${i} canvas`).getContext('2d'); c.imageSmoothingEnabled = false; const p = i % 2 ? POSE.cheer : P({ aN: [0.3, 0.6], aF: [-0.3, 0.5] }); standing(c, l, p, 32, 82); if (!taken.includes(i)) on('a' + i, () => done(i)); });
  on('back', back);
}
function pickDivision(done) {
  mode = 'pick';
  const open = save.seen.div || 0;
  show(`<h2>PICK A DIVISION</h2><div class="row">${DIVS.map((d, i) => `<button class="card" id="d${i}" ${i > open ? 'disabled' : ''} style="width:140px"><b>${d}</b>${['easy marks', 'harder marks', 'the very best'][i]}<small>${i > open ? 'win ' + DIVS[i - 1] : '12 events · 3 lives'}</small></button>`).join('')}</div><button class="go alt" id="back">BACK</button>`);
  DIVS.forEach((_, i) => { if (i <= open) on('d' + i, () => done(i)); });
  on('back', main);
}
function pickEvent(done, back = main, head = 'PICK AN EVENT') {
  mode = 'pick';
  show(`<h2>${head}</h2><div class="grid">${EVENTS.map((e) => `<button class="card" id="e_${e.id}"><b>${e.short}</b><small>${records(e)[0][0]} ${show_(e, records(e)[0][1])}</small></button>`).join('')}</div><button class="go alt" id="back">BACK</button>`);
  EVENTS.forEach((e) => on('e_' + e.id, () => done(e.id)));
  on('back', back);
}
function pickProgramme(done) {
  mode = 'pick';
  show(`<h2>WHAT WILL YOU CONTEST?</h2><div class="row"><button class="go" id="all">ALL 12 EVENTS</button><button class="go" id="mini">SPRINT MEET (4)</button><button class="go" id="one">ONE EVENT</button></div><button class="go alt" id="back">BACK</button>`);
  on('all', () => done(ORDER)); on('mini', () => done(['dash', 'long', 'jav', 'hurd'])); on('one', () => pickEvent((id) => done([id]), () => pickProgramme(done))); on('back', main);
}
const keyLine = (ev, two) => {
  if (touch) return ev.keys === 'aim' ? 'STICK to aim · yellow button to act' : ev.keys === 'lift' ? 'RUN buttons pull · yellow presses · stick balances' : 'Two thumbs on the RUN buttons · yellow to act';
  if (two) return ev.keys === 'aim' ? 'P1 WASD aim, F shoot · P2 arrows aim, . shoot' : 'P1: A D run, W or F act · P2: ← → run, ↑ or . act';
  if (ev.keys === 'aim') return 'ARROWS / WASD aim · SPACE (or K) acts · H help · P pause';
  if (ev.keys === 'lift') return 'J K (or ← →) pull · SPACE acts · ← → balance · H help';
  return 'Alternate J and K (or ← →) to run · SPACE (or ↑) acts · H help · P pause';
};
function howAll() {
  mode = 'pick';
  show(`<h2>HOW TO PLAY</h2><p>Every event has a qualifying mark. In the GAMES TOUR, miss it and you lose one of three lives; beat all twelve to win the division and open the next.<br>Running events: alternate the two RUN buttons as fast as you can.<br>One action button does the jumping, throwing and shooting.</p><p class="keys">${touch ? 'Controls sit beside the picture.' : 'J K or ← → run · SPACE act · arrows / WASD aim · H help · P pause · M sound'}</p><div class="row">${EVENTS.map((e) => `<button class="go alt" id="h_${e.id}" style="font-size:8px;padding:7px 8px">${e.short}</button>`).join('')}</div><button class="go" id="back">BACK</button>`);
  EVENTS.forEach((e) => on('h_' + e.id, () => howCard(e, false, howAll)));
  on('back', main);
}
function howCard(ev, two, done, label = 'OK') {
  show(`<h2>${ev.name}</h2>${ev.how.map((l) => `<p>${l}</p>`).join('')}<p class="keys">${keyLine(ev, two)}</p><button class="go" id="ok">${label}</button>`);
  on('ok', done); $('ok').focus({ preventScroll: true });
}
function recordsScreen(k) {
  mode = 'pick';
  if (k === -1) {
    show(`<h2>TOUR LEGENDS</h2><div class="tally">${hiTable().map((r, i) => `<div><span>${i + 1}. ${r[0]}</span><b>${r[1]}</b></div>`).join('')}</div><div class="row"><button class="go alt" id="nx">EVENT RECORDS</button><button class="go" id="ok">BACK</button></div>`);
    on('nx', () => recordsScreen(0)); return on('ok', main);
  }
  const ev = EVENTS[k], n = EVENTS.length;
  show(`<h2>${ev.name}</h2><div class="tally">${records(ev).map((r, i) => `<div><span>${i + 1}. ${r[0]}</span><b>${show_(ev, r[1])}</b></div>`).join('')}</div><div class="row"><button class="go alt" id="pv">◀</button><button class="go alt" id="nx">▶</button><button class="go alt" id="tour">TOUR SCORES</button><button class="go" id="ok">BACK</button></div>`);
  on('pv', () => recordsScreen((k + n - 1) % n)); on('nx', () => recordsScreen((k + 1) % n)); on('tour', () => recordsScreen(-1)); on('ok', main);
}

/* ---------- the meet ---------- */
function startMatch({ kind, events, div, looks, seed }) {
  clearTimers(); audio();
  match = { kind, events, div, ei: 0, lives: 3, score: 0, seed: seed || newSeed(), players: looks.map((l) => ({ look: LOOKS[l], tag: LOOKS[l].tag, points: 0, wins: 0 })), inits: null };
  intro();
}
const curEv = () => byId(match.events[match.ei]);
const isTwo = () => match && match.players.length > 1;
const together = () => isTwo() && curEv().kind === 'race';
function intro() {
  clearTimers(); mode = 'intro'; paused = false;
  const ev = curEv(), m = match;
  for (const p of m.players) Object.assign(p, { best: null, tries: 0, misses: 0, out: false, bar: ev.kind === 'bar' ? +(ev.q[m.div] - ev.start).toFixed(2) : ev.kind === 'weight' ? ev.q[m.div] - ev.start : 0, inst: null, last: null });
  m.turn = 0; m.round = 0; m.qualSaid = false; m.netDone = false;
  if (net) { net.peerRes = net.early?.ei === m.ei ? net.early : null; net.early = null; net.ghost = null; }
  fanfare();
  const rec = records(ev)[0];
  const goal = m.kind === 'tour' ? `<h2 style="color:#ffd23f">QUALIFY: ${ev.low ? 'UNDER ' : ''}${show_(ev, ev.q[m.div])}</h2>` : '';
  const head = m.kind === 'tour' ? `${DIVS[m.div]} · EVENT ${m.ei + 1} OF ${m.events.length} · LIVES ${m.lives}` : m.events.length > 1 ? `EVENT ${m.ei + 1} OF ${m.events.length}` : 'SINGLE EVENT';
  show(`<p>${head}</p><h1>${ev.name}</h1>${goal}<p>RECORD ${rec[0]} ${show_(ev, rec[1])}</p>${ev.how.map((l) => `<p>${l}</p>`).join('')}<p class="keys">${keyLine(ev, isTwo() && !net)}</p><div class="row"><button class="go" id="go">GO ▶</button>${net ? '' : '<button class="go alt" id="quit">QUIT</button>'}</div>`);
  on('go', () => { if (net) { net.ready = true; return waitStart(); } beginTry(); });
  on('quit', main);
  $('go').focus({ preventScroll: true });
}
function makeInst(p) {
  const m = match, ev = curEv(), k = m.players.indexOf(p);
  /* the same wind and the same clays for everyone on the same attempt */
  const rng = mulberry(m.seed + m.ei * 1000 + p.tries * 17 + (ev.kind === 'race' ? 0 : 0));
  const inst = ev.make(rng, p.bar);
  inst.k = k;
  return inst;
}
function beginTry() {
  clearTimers(); hide(); mode = 'play'; paused = false; releaseAll();
  const m = match, ev = curEv();
  if (together()) for (const p of m.players) p.inst = makeInst(p);
  else m.players[m.turn].inst = makeInst(m.players[m.turn]);
  m.cpu = ev.kind === 'race' && !net ? cpuRunners(ev, m) : [];
  m.ended = false;
  $('tools').hidden = false; $('pad').hidden = false;
  if (isTwo() && !together() && !net) note(`${m.players[m.turn].tag}: YOUR TRY`);
}
/* the other lanes: a time near the qualifying mark, and a believable run to it */
function cpuRunners(ev, m) {
  const n = 3 - m.players.length, dist = ev.id === 'swim' ? 50 : ev.id === 'hurd' ? 110 : 100;
  return Array.from({ length: n }, (_, k) => {
    const look = LOOKS.filter((l) => !m.players.some((p) => p.look === l))[k];
    const T = ev.q[m.div] * (0.985 + Math.random() * 0.09), tau = 0.9, v = dist / (T - 0.25 - tau * (1 - Math.exp(-(T - 0.25) / tau)));
    return { look, tag: look.tag, t: 0, T, at(clock) { const t = Math.max(0, clock - 0.25); return Math.min(dist + (clock > T ? Math.min(3, (clock - T) * 4) : 0), v * (t - tau * (1 - Math.exp(-t / tau)))); }, dist, v, ph: k * 2 };
  });
}
function cpuState(c, inst, ev, dt) {
  const clock = inst.go ? inst.clock + (inst.done ? inst.endT : 0) : 0, x = c.at(clock), running = inst.go && x < c.dist;
  if (ev.id === 'swim') { if (running) { c.s = (c.s || 0) + dt; if (c.s > BEAT) { c.s = 0; c.ph += Math.PI; } } return { x, ph: c.ph, go: inst.go, t: inst.t, since: c.s || 0, breath: 0 }; }
  c.ph += running ? dt * (5 + c.v * 1.15) : 0;
  let pose = !inst.go ? (inst.t < 1.1 ? POSE.marks : POSE.set) : running ? runPose(c.ph, 1) : POSE.stand, y = 0;
  if (ev.id === 'hurd' && running) for (let h = 0; h < 10; h++) { const d = x - (13.72 + h * 9.14 - 1.7); if (d > 0 && d < 3.4) { const u = d / 3.4; y = 4 * u * (1 - u) * 24; pose = blend(pose, POSE.hurdle, Math.min(1, Math.sin(u * Math.PI) * 1.5)); } }
  return { x, y, pose };
}

/* one try is over: what it was worth, and whose turn it is */
function settle(p) {
  const m = match, ev = curEv(), v = p.inst.value;
  p.tries++; p.last = v;
  if (ev.kind === 'bar' || ev.kind === 'weight') {
    if (v !== null) { p.best = better(ev, v, p.best) ? v : p.best; p.misses = 0; p.bar = +(p.bar + ev.step).toFixed(2); }
    else p.misses++;
    p.out = p.misses >= ev.tries || (ev.kind === 'weight' && p.tries >= 8);
  } else {
    if (better(ev, v, p.best)) p.best = v;
    p.out = p.tries >= ev.tries;
  }
}
function afterTry() {
  const m = match, ev = curEv();
  /* on two devices only this device's athlete is played here; the other arrives over the link */
  const local = net ? [m.players[0]] : m.players;
  const tried = together() ? local : [m.players[m.turn]];
  tried.forEach(settle);
  if (net) net.send({ t: 'try', best: m.players[0].best, tries: m.players[0].tries });
  if (local.every((p) => p.out)) return endEvent();
  /* whose try is next */
  let next = m.turn;
  do { next = (next + 1) % local.length; } while (local[next].out);
  const p = m.players[m.turn], rival = isTwo() && !net;
  mode = 'between';
  const can = m.kind === 'tour' && passes(ev, p.best, m.div) || m.kind === 'practice' && p.best !== null;
  const bars = ev.kind === 'bar' || ev.kind === 'weight';
  const info = bars ? `<p>${ev.kind === 'bar' ? 'NEXT HEIGHT' : 'NEXT WEIGHT'} ${show_(ev, m.players[next].bar)}<br>MISSES ${'✖'.repeat(m.players[next].misses) || '0'} OF 3</p>` : `<p>TRY ${m.players[next].tries + 1} OF ${ev.tries}</p>`;
  m.turn = next;
  show(`<h2>${rival ? p.tag + ': ' : ''}${p.last === null ? 'NO MARK' : show_(ev, p.last)}</h2><p>BEST ${show_(ev, p.best)}${m.kind === 'tour' ? ' · QUALIFY ' + show_(ev, ev.q[m.div]) : ''}</p>${info}<div class="row"><button class="go" id="next">${rival ? m.players[next].tag + ' GO ▶' : 'NEXT TRY ▶'}</button>${can ? '<button class="go alt" id="stop">BANK IT ✔</button>' : ''}</div>`, 'low');
  on('next', beginTry); on('stop', endEvent);
  $('next').focus({ preventScroll: true });
}
const pointsFor = (ev, v, div) => v === null ? 0 : Math.round(1000 * (ev.low ? ev.q[div] / v : v / ev.q[div]) * (1 + div * 0.5));
function endEvent() {
  const m = match, ev = curEv();
  if (net) return netFinishEvent();
  for (const p of m.players) { p.got = pointsFor(ev, p.best, m.div); }
  if (isTwo()) return versusResult();
  const p = m.players[0], ok = m.kind === 'tour' ? passes(ev, p.best, m.div) : true;
  const list = records(ev), isRec = p.best !== null && (list.length < 5 || better(ev, p.best, list[list.length - 1][1]));
  const world = p.best !== null && better(ev, p.best, list[0][1]);
  if (m.kind === 'tour' && ok) m.score += p.got + (world ? 500 : 0);
  if (!ok) m.lives--;
  const then = () => resultCard(ok, world);
  if (isRec) initials((name) => { m.inits = name; const t = [...list, [name, p.best]].sort((a, b) => (ev.low ? a[1] - b[1] : b[1] - a[1])).slice(0, 5); save.rec[ev.id] = t; store(); then(); }, `${world ? 'NEW GAMES RECORD!' : 'INTO THE RECORD BOOK'}`, show_(ev, p.best));
  else then();
}
function resultCard(ok, world) {
  const m = match, ev = curEv(), p = m.players[0];
  mode = 'result'; if (ok) SOUNDS.cheer(); else SOUNDS.foul();
  const rows = records(ev).map((r) => `<div><span>${r[0]}</span><b>${show_(ev, r[1])}</b></div>`).join('');
  const head = m.kind === 'tour' ? (ok ? 'QUALIFIED!' : 'NOT QUALIFIED') : (p.best === null ? 'NO MARK' : 'RESULT');
  const buttons = m.kind === 'tour'
    ? (ok ? `<button class="go" id="next">${m.ei + 1 < m.events.length ? 'NEXT EVENT ▶' : 'THE PODIUM ▶'}</button>` : m.lives > 0 ? '<button class="go" id="retry">TRY AGAIN</button>' : '<button class="go" id="cont">CONTINUE?</button>')
    : '<button class="go" id="retry">AGAIN</button><button class="go alt" id="other">OTHER EVENT</button>';
  show(`<h2 style="color:${ok ? '#b6ff3b' : '#ff6a7a'}">${head}</h2><h1>${show_(ev, p.best)}</h1>${world ? '<p class="blink">★ GAMES RECORD ★</p>' : ''}<div class="tally">${rows}</div>${m.kind === 'tour' ? `<p>SCORE ${m.score} · LIVES ${Math.max(0, m.lives)}</p>` : ''}<div class="row">${buttons}<button class="go alt" id="out">MENU</button></div>`);
  on('next', () => { if (++m.ei >= m.events.length) return podium(); intro(); });
  on('retry', intro); on('cont', continueScreen); on('out', () => (m.kind === 'tour' && m.score ? record(main) : main()));
  on('other', () => pickEvent((id) => startMatch({ kind: 'practice', events: [id], div: 0, looks: [LOOKS.indexOf(p.look)] })));
}
function continueScreen() {
  mode = 'cont'; let n = 9;
  const draw = () => {
    show(`<h1>CONTINUE?</h1><h1 id="n">${n}</h1><p>CREDIT ${credits} · SCORE ${match.score}</p><button class="go blink" id="yes">${credits ? 'PRESS START' : 'INSERT COIN (FREE PLAY)'}</button><button class="go alt" id="no">GIVE UP</button>`);
    on('yes', () => { if (!credits) { credits += 3; SOUNDS.coin(); return draw(); } credits--; clearTimers(); match.lives = 3; match.score = Math.floor(match.score / 2); intro(); });
    on('no', () => { clearTimers(); record(main); });
  };
  draw();
  timers.push(setInterval(() => { if (window.evRotated || document.hidden) return; if (--n < 0) { clearTimers(); record(main); } else if ($('n')) { $('n').textContent = n; tone(440, 0.1); } }, 1000));
}
function podium() {
  const m = match; mode = 'podium'; SOUNDS.cheer(); fanfare();
  if (m.div + 1 > (save.seen.div || 0)) save.seen.div = Math.min(2, m.div + 1);
  store();
  const nextDiv = m.div < 2;
  show(`<h2>${DIVS[m.div]} DIVISION CHAMPION</h2><h1>IRON LAURELS</h1><p>All twelve marks beaten.<br>SCORE ${m.score}${nextDiv ? '<br>The ' + DIVS[m.div + 1] + ' division is open.' : '<br>There is nobody left to beat.'}</p><div class="row">${nextDiv ? '<button class="go" id="up">NEXT DIVISION ▶</button>' : ''}<button class="go alt" id="out">FINISH</button></div>`, 'low');
  on('up', () => { m.div++; m.ei = 0; m.lives = 3; intro(); });
  on('out', () => record(main));
}
function record(then) {
  const s = match ? match.score : 0, t = hiTable();
  if (!s || (t.length >= 5 && s <= t[4][1])) return then();
  initials((name) => { save.hi = [...t, [name, s]].sort((a, b) => b[1] - a[1]).slice(0, 5); store(); match.score = 0; recordsScreen(-1); }, 'NEW TOUR SCORE!', String(s));
}
function initials(done, head, value) {
  mode = 'initials';
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const v = (match?.inits || 'AAA').split('').map((c) => Math.max(0, A.indexOf(c)));
  show(`<h2>${head}</h2><p>${value}</p><div class="row">${v.map((c, i) => `<div class="spin"><button class="go" id="u${i}" aria-label="next letter">▲</button><b id="c${i}">${A[c]}</b><button class="go" id="d${i}" aria-label="previous letter">▼</button></div>`).join('')}</div><button class="go" id="ok">OK</button><p class="keys">${touch ? '' : 'Type your initials, or use the arrows · ENTER'}</p>`);
  let at = 0;
  const set = (i, c) => { v[i] = (c + A.length) % A.length; $('c' + i).textContent = A[v[i]]; SOUNDS.tick(); };
  v.forEach((_, i) => { on('u' + i, () => set(i, v[i] + 1)); on('d' + i, () => set(i, v[i] - 1)); });
  const end = () => { mode = 'result'; typeKey = null; done(v.map((i) => A[i]).join('')); };
  typeKey = (e) => {
    const c = e.key.toUpperCase();
    if (c.length === 1 && A.includes(c)) { set(at, A.indexOf(c)); at = Math.min(2, at + 1); }
    else if (e.code === 'ArrowUp') set(at, v[at] + 1); else if (e.code === 'ArrowDown') set(at, v[at] - 1);
    else if (e.code === 'ArrowLeft' || e.code === 'Backspace') at = Math.max(0, at - 1); else if (e.code === 'ArrowRight') at = Math.min(2, at + 1);
    else if (e.code === 'Enter') end();
  };
  on('ok', end);
}
let typeKey = null;
function versusResult() {
  const m = match, ev = curEv(), [a, b] = m.players;
  mode = 'result';
  const w = better(ev, a.best, b.best) ? 0 : better(ev, b.best, a.best) ? 1 : -1;
  m.players.forEach((p) => (p.points += p.got)); if (w >= 0) m.players[w].wins++;
  SOUNDS.cheer();
  const last = m.ei + 1 >= m.events.length;
  const champ = a.points > b.points ? a : b.points > a.points ? b : null;
  show(`<h2>${ev.name}</h2><h1>${w < 0 ? 'DEAD HEAT' : (net ? (w === 0 ? 'YOU WIN' : 'THEY WIN') : m.players[w].tag + ' WINS')}</h1><div class="tally">${m.players.map((p) => `<div><span>${p.tag} ${show_(ev, p.best)}</span><b>+${p.got} = ${p.points}</b></div>`).join('')}</div>${last && m.events.length > 1 ? `<h2 style="color:#ffd23f">${champ ? champ.tag + ' TAKES THE LAURELS' : 'SHARED LAURELS'}</h2>` : ''}<div class="row">${net && !net.host ? '<p>The host moves on.</p>' : `<button class="go" id="next">${last ? 'REMATCH' : 'NEXT EVENT ▶'}</button>`}<button class="go alt" id="out">${net ? 'LEAVE' : 'MENU'}</button></div>`);
  on('next', () => { if (last) { m.ei = 0; m.seed = newSeed(); m.players.forEach((p) => { p.points = 0; p.wins = 0; }); } else m.ei++; if (net) net.send({ t: 'event', ei: m.ei, seed: m.seed }); intro(); });
  on('out', main);
}

/* ---------- pause and help ---------- */
function pauseGame(help = false) {
  if (mode !== 'play' || paused) return;
  paused = !net; /* two devices cannot stop each other's clock: the card goes up, the event carries on */
  const ev = curEv();
  show(`<h2>${help ? ev.name : 'PAUSED'}</h2>${help ? ev.how.map((l) => `<p>${l}</p>`).join('') : ''}<p class="keys">${keyLine(ev, isTwo() && !net)}</p><div class="row"><button class="go" id="res">RESUME</button><button class="go alt" id="quit">QUIT</button></div>`);
  on('res', resume); on('quit', main); $('res').focus({ preventScroll: true });
}
function resume() { paused = false; hide(); $('tools').hidden = false; $('pad').hidden = false; }
$('pause').onclick = () => pauseGame(false);
$('help').onclick = () => pauseGame(true);
addEventListener('ev:rotate', (e) => { if (e.detail) releaseAll(); });

/* ---------- two devices: both play their own athlete at once, and tell each other how it goes ---------- */
function netClose() { const n = net; net = null; n?.duo.close(); }
function linkUp() {
  let duo;
  duo = window.EvDuo.open({
    title: 'TWO DEVICES',
    up(link, host) {
      net = { duo, host, send: (m) => link.send(m), ready: false, peerReady: false, ghost: null, peerRes: null, peerTry: null, sent: 0, early: null };
      if (host) pickAthlete('PICK YOUR ATHLETE', [], (a) => { net.mine = a; net.send({ t: 'pick', taken: a }); waiting('WAITING', 'The other player is choosing…'); }, main);
      else waiting('CONNECTED', 'The host is picking an athlete…');
    },
    data: netData,
    lost() { netClose(); note('THE OTHER PLAYER LEFT'); main(); },
    back() { main(); },
  });
}
function waiting(t, msg) { mode = 'wait'; show(`<h2>${t}</h2><p>${msg}</p><button class="go alt" id="leave">LEAVE</button>`); on('leave', main); }
const okLook = (i) => Number.isInteger(i) && !!LOOKS[i];
const okList = (l) => Array.isArray(l) && l.length > 0 && l.length <= 12 && l.every((id) => !!byId(id));
const okNum = (v) => Number.isFinite(v);
function netData(m) {
  if (!net || !m || typeof m !== 'object') return;
  if (m.t === 'pick' && !net.host && okLook(m.taken)) {
    pickAthlete('PICK YOUR ATHLETE', [m.taken], (a) => { net.mine = a; net.theirs = m.taken; net.send({ t: 'hero', i: a }); waiting('READY', 'The host is choosing the events…'); }, main);
  } else if (m.t === 'hero' && net.host && okLook(m.i) && m.i !== net.mine) {
    net.theirs = m.i;
    pickProgramme((events) => { const seed = newSeed(); net.send({ t: 'meet', events, seed }); startMatch({ kind: 'versus', events, div: 0, looks: [net.mine, net.theirs], seed }); });
  } else if (m.t === 'meet' && !net.host && okList(m.events) && okNum(m.seed)) startMatch({ kind: 'versus', events: m.events, div: 0, looks: [net.mine, net.theirs], seed: m.seed });
  else if (m.t === 'event' && !net.host && match && byId(match.events[m.ei]) && okNum(m.seed)) { match.ei = m.ei; match.seed = m.seed; if (m.ei === 0) match.players.forEach((p) => { p.points = 0; }); intro(); }
  else if (m.t === 'ready') { net.peerReady = true; if (mode === 'wait' && net.ready) goBoth(); }
  else if (m.t === 'ghost' && m.st && okNum(m.st.x)) net.ghost = m.st;
  else if (m.t === 'try') net.peerTry = m;
  else if (m.t === 'done' && (m.best === null || okNum(m.best))) { if (match && m.ei === match.ei) { net.peerRes = m; if (match.netDone) netResult(); } else net.early = m; }
}
function waitStart() {
  net.send({ t: 'ready' });
  if (net.peerReady) return goBoth();
  waiting('READY', 'Waiting for the other player…');
}
function goBoth() { net.ready = false; net.peerReady = false; net.ghost = null; net.peerTry = null; match.players = match.players.slice(0, 2); match.turn = 0; beginTry(); }
function netFinishEvent() {
  const m = match, me = m.players[0];
  m.netDone = true;
  net.send({ t: 'done', ei: m.ei, best: me.best });
  if (net.peerRes) netResult(); else waiting('YOUR MARK: ' + show_(curEv(), me.best), 'Waiting for the other player to finish…');
}
function netResult() {
  const m = match, ev = curEv(), [a, b] = m.players;
  b.best = net.peerRes.best; net.peerRes = null; m.netDone = false;
  a.got = pointsFor(ev, a.best, 0); b.got = pointsFor(ev, b.best, 0);
  versusResult();
}

/* ---------- input ---------- */
const downs = new Map();
/* who is playing right now on this machine: in a head to head each set of keys drives its own athlete */
function playerFor(k) {
  const m = match;
  if (!m) return null;
  if (net || m.players.length === 1) return m.players[0];
  if (together()) return m.players[k];
  return m.turn === k ? m.players[k] : null;
}
function inst(k) { const p = playerFor(k); return p?.inst || null; }
function press(b, k = 0) { if (mode !== 'play' || paused || !menu.hidden || window.evRotated) return; inst(k)?.press(b); }
function release(b, k = 0) { if (mode !== 'play') return; if (paused || !menu.hidden || window.evRotated) return cancel(b, k); inst(k)?.release(b); }
function cancel(b, k = 0) { if (mode === 'play' && b === 'act') inst(k)?.cancel(); }
function keymap(code) {
  if (!match || mode !== 'play') return null;
  const ev = curEv(), me = inst(0);
  if (match.players.length > 1 && !net) {
    const p1 = { KeyA: ['r1', 'left'], KeyD: ['r2', 'right'], KeyW: ['act', 'up'], KeyS: [null, 'down'], KeyF: ['act'], KeyG: ['act'] };
    const p2 = { ArrowLeft: ['r1', 'left'], ArrowRight: ['r2', 'right'], ArrowUp: ['act', 'up'], ArrowDown: [null, 'down'], Period: ['act'], Comma: ['act'], Slash: ['act'] };
    const hit = p1[code] ? [0, p1[code]] : p2[code] ? [1, p2[code]] : code === 'Space' ? [match.turn || 0, ['act']] : null;
    if (!hit) return null;
    const [k, [btn, dir]] = hit;
    return ev.keys === 'aim' ? (dir ? { k, dir } : { k, btn: 'act' }) : ev.keys === 'lift' && inst(k)?.stage === 4 && dir ? { k, dir } : { k, btn };
  }
  const dir = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }[code];
  if (ev.keys === 'aim') return dir ? { k: 0, dir } : ['Space', 'KeyJ', 'KeyK', 'KeyL'].includes(code) ? { k: 0, btn: 'act' } : null;
  if (ev.keys === 'lift' && me?.stage === 4 && dir) return { k: 0, dir };
  const btn = { KeyJ: 'r1', KeyK: 'r2', ArrowLeft: 'r1', ArrowRight: 'r2', KeyA: 'r1', KeyD: 'r2', Space: 'act', KeyL: 'act', ArrowUp: 'act', KeyW: 'act' }[code];
  return btn ? { k: 0, btn } : null;
}
const aims = [{ left: 0, right: 0, up: 0, down: 0 }, { left: 0, right: 0, up: 0, down: 0 }];
const stick = { x: 0, y: 0 };
function releaseAll() {
  /* not a release: nothing is thrown, jumped or shot because a card came up */
  if (match && mode === 'play') for (const p of match.players) p.inst?.cancel();
  downs.clear(); for (const a of aims) a.left = a.right = a.up = a.down = 0; stick.x = stick.y = 0;
  $('knob').style.transform = ''; for (const id of ['bL', 'bR', 'bA']) $(id).classList.remove('dn');
}
const menuButtons = () => [...menu.querySelectorAll('button:not([disabled])')];
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  if (c.startsWith('Arrow') || c === 'Space' || c === 'Slash') e.preventDefault();
  idle = 0;
  if (typeKey) { e.preventDefault(); if (!e.repeat) typeKey(e); return; }
  if (c === 'KeyM' && !e.repeat) { muted = !muted; save.mute = muted; store(); note(muted ? 'SOUND OFF' : 'SOUND ON'); return; }
  audio();
  if (mode === 'demo') { if (!e.repeat) title(); return; }
  if (mode === 'play' && menu.hidden) {
    if (e.repeat) return;
    if (c === 'Escape' || c === 'KeyP') return pauseGame(false);
    if (c === 'KeyH') return pauseGame(true);
    const m = keymap(c); if (!m) return;
    downs.set(c, m);
    if (m.dir) aims[m.k][m.dir] = 1; else if (m.btn) press(m.btn, m.k);
    return;
  }
  const list = menuButtons(), at = list.indexOf(document.activeElement);
  if (c.startsWith('Arrow')) { if (list.length) list[(at < 0 ? 0 : at + (c === 'ArrowUp' || c === 'ArrowLeft' ? -1 : 1) + list.length) % list.length].focus(); }
  else if (c === 'Enter' || c === 'Space') { e.preventDefault(); if (e.repeat) return; if (at >= 0) list[at].click(); else if (menu.onclick) menu.onclick(); else list.find((b) => !['leave', 'out', 'quit'].includes(b.id))?.click(); }
  else if ((c === 'Escape' || c === 'KeyP') && !e.repeat) ($('res') || $('back') || $('ok'))?.click();
});
addEventListener('keyup', (e) => {
  const m = downs.get(e.code); if (!m) return; downs.delete(e.code);
  if (m.dir) aims[m.k][m.dir] = [...downs.values()].some((v) => v.dir === m.dir && v.k === m.k) ? 1 : 0;
  else if (m.btn && ![...downs.values()].some((v) => v.btn === m.btn && v.k === m.k)) release(m.btn, m.k);
});
addEventListener('blur', releaseAll);
addEventListener('contextmenu', (e) => e.preventDefault());
for (const [id, btn] of [['bL', 'r1'], ['bR', 'r2'], ['bA', 'act']]) {
  const b = $(id);
  b.onpointerdown = (e) => { e.preventDefault(); audio(); b.setPointerCapture(e.pointerId); b.classList.add('dn'); press(btn); };
  b.onpointerup = () => { b.classList.remove('dn'); release(btn); };
  b.onpointercancel = () => { b.classList.remove('dn'); cancel(btn); };
}
{
  const base = $('base'), knob = $('knob'); let id = null;
  const move = (e) => { const r = base.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1, m = Math.min(d, 42), k = d > 8 ? Math.min(1, (d - 8) / 34) : 0; stick.x = (dx / d) * k; stick.y = (dy / d) * k; knob.style.transform = `translate(${(dx / d) * m}px,${(dy / d) * m}px)`; };
  base.onpointerdown = (e) => { e.preventDefault(); id = e.pointerId; base.setPointerCapture(id); move(e); };
  base.onpointermove = (e) => { if (e.pointerId === id) move(e); };
  base.onpointerup = base.onpointercancel = () => { id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
}
addEventListener('pointerdown', () => { idle = 0; audio(); });
function padFor(i) {
  const ev = curEv();
  const aim = ev.keys === 'aim', bal = ev.keys === 'lift' && i?.stage === 4;
  $('base').hidden = !(aim || bal);
  $('bL').hidden = aim || bal; $('bR').hidden = aim || bal;
  $('bA').classList.toggle('low', aim || bal);
  $('bA').style.visibility = ev.id === 'dash' || bal ? 'hidden' : '';
  const word = { dash: '', long: 'JUMP', jav: 'THROW', hurd: 'JUMP', ham: 'THROW', high: 'JUMP', swim: 'AIR', arch: 'DRAW', trip: 'JUMP', skeet: 'FIRE', pole: 'PLANT', lift: 'PRESS' }[ev.id];
  if ($('lA').textContent !== word) $('lA').textContent = word;
}

/* ---------- a computer athlete, for the attract mode (and for testing the marks) ---------- */
function bot(i, ev, dt, o = {}) {
  const rate = o.rate || 9, b = i.bot || (i.bot = { t: 0, side: 0, held: false, hold: 0 });
  const tap = () => { b.t -= dt; while (b.t <= 0) { b.t += 1 / rate; b.side ^= 1; i.press(b.side ? 'r1' : 'r2'); } };
  const down = () => { if (!b.held) { b.held = true; i.press('act'); } };
  const up = () => { if (b.held) { b.held = false; i.release('act'); } };
  if (i.done) return;
  const id = ev.id;
  if (id === 'dash') { if (i.go) tap(); }
  else if (id === 'hurd') { if (i.go) { tap(); const h = i.hurdles.find((h) => !h.seen); if (h && i.air < 0 && h.x - i.x < 2.2) i.press('act'); } }
  else if (id === 'long' || id === 'jav') { const mark = id === 'long' ? 34 : 34; if (!b.released) { tap(); if (!b.held && mark - i.x < i.eng.v * 0.53 + (id === 'jav' ? 1 : 0.4)) down(); if (b.held && i.angle >= (id === 'long' ? 44 : 42)) { up(); b.released = true; } } }
  else if (id === 'trip') { if (!i.air) { tap(); if (34 - i.x < 0.35) i.press('act'); } else if (i.air.press === null && i.phase < 3 && (1 - i.air.u) * i.air.T < 0.05) i.press('act'); }
  else if (id === 'ham') { if (!i.fly) { tap(); if (i.turns >= 6 && Math.abs(Math.atan2(Math.sin(i.a), Math.cos(i.a))) < 0.16) i.press('act'); } }
  else if (id === 'high') { if (!i.air) { tap(); if (17 - i.x <= 1.55) i.press('act'); } else if (i.kicked === null && i.air.u >= 0.44) i.press('act'); }
  else if (id === 'pole') { if (!i.plant) { tap(); if (24 - i.x <= 3.1) down(); } else if (!i.fly && i.plant.u >= 0.75) up(); }
  else if (id === 'swim') { if (i.go) { if (i.since >= BEAT) { b.side ^= 1; i.press(b.side ? 'r1' : 'r2'); } if (i.air < 0.4 && i.breath <= 0) i.press('act'); } }
  else if (id === 'arch') {
    const err = o.err || 0, tx = -i.wind[0] + err, ty = -i.wind[1];
    i.aim.x = Math.max(-1, Math.min(1, (tx - i.cx) / 6)); i.aim.y = Math.max(-1, Math.min(1, (ty - i.cy) / 6));
    if (i.flying <= 0 && !b.held && Math.hypot(tx - i.cx, ty - i.cy) < 4) down();
    if (b.held && i.hold > 1.5) { const s = i.sway(i.hold); if (Math.hypot(s[0], s[1]) < 3 || i.hold > 2.4) up(); }
  } else if (id === 'skeet') {
    const c = i.clays.find((c) => !c.gone);
    b.wait = (b.wait || 0) - dt;
    if (c) { const tx = c.x + c.vx * 0.08, ty = c.y + c.vy * 0.08, d = Math.hypot(tx - i.cx, ty - i.cy); i.aim.x = Math.max(-1, Math.min(1, (tx - i.cx) / 12)); i.aim.y = Math.max(-1, Math.min(1, (ty - i.cy) / 12)); if (d < (o.tight || 9) && b.wait <= 0 && !i.pending.length && c.y < 185) { i.press('act'); b.wait = 0.3; } }
    else i.aim.x = i.aim.y = 0;
  } else if (id === 'lift') {
    if (i.stage === 0 || i.stage === 2) tap();
    else if (i.stage < 4) { if (Math.abs(i.mark - 0.5) < 0.05) i.press('act'); }
    else i.aim.x = Math.max(-1, Math.min(1, (i.tilt * 3 + i.tv * 1.5)));
  }
}

/* ---------- attract ---------- */
let demo = null;
function startDemo() {
  clearTimers(); mode = 'demo';
  const ev = EVENTS[(Math.random() * EVENTS.length) | 0];
  demo = { ev, inst: ev.make(mulberry(newSeed()), ev.kind === 'bar' ? ev.q[0] : ev.q[0] - 10), look: LOOKS[(Math.random() * 4) | 0], t: 0 };
  show(`<p class="blink" style="background:#000c;padding:8px 12px">${ev.name} · DEMO · PRESS TO PLAY</p>`, 'demo');
  menu.onclick = title;
}

/* ---------- the poster behind the splash and the menus ---------- */
function poster(t, plain) {
  infield(g, t * 12, t, 'night', false);
  tartan(g, 182, 236, t * 30, [184, 232]);
  if (plain) return;
  for (const x of [60, 420]) { g.fillStyle = 'rgba(255,245,190,0.10)'; for (let y = 0; y < 230; y += 2) g.fillRect(x - 6 - y * 0.2, y, 12 + y * 0.4, 2); }
  const big = (look, pose, x, gy, sc, face = 1) => { g.fillStyle = '#0007'; g.fillRect(x - 22 * sc / 2, gy - 2, 22 * sc, 4); return athlete(g, look, pose, x, gy - footDrop(pose) * sc, face, sc); };
  const j = big(LOOKS[2], P({ lean: -0.18, head: -0.15, aN: [-2.2, -0.5], aF: [1.5, 0.2], lN: [-0.55, 0.25], lF: [0.75, 0.5] }), 78, 228, 2);
  const [hx, hy] = j.handN; thick(g, hx - 52, hy + 16, hx + 66, hy - 22, '#eef2ff', 3); thick(g, hx - 6, hy + 2, hx + 6, hy - 2, '#d61f45', 4);
  athlete(g, LOOKS[3], blend(POSE.takeoff, POSE.flop1, 0.5 + Math.sin(t * 1.4) * 0.2), 404, 146 + Math.sin(t * 1.4) * 7, -1, 1.8);
  thick(g, 340, 164, 470, 152, '#ffd23f', 4);
  big(LOOKS[0], runPose(t * 9, 1), 212, 228, 2.1);
  big(LOOKS[1], runPose(t * 9 + 2.2, 1), 300, 218, 1.7);
}

/* ---------- size ---------- */
function layout() {
  const W = innerWidth, H = innerHeight;
  const probe = getComputedStyle($('pad'));
  /* on touch devices the two side columns are the controls'; the picture gets what is between */
  const notch = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);height:0'; document.body.append(d); const r = d.getBoundingClientRect(); d.remove(); return [r.left, W - r.right]; };
  const [nl, nr] = touch ? notch() : [0, 0];
  const left = touch ? nl + 118 : 0, right = touch ? nr + 112 : 0;
  const k = Math.min((W - left - right) / VW, H / VH);
  const w = Math.floor(VW * k), h = Math.floor(VH * k);
  Object.assign(cv.style, { width: w + 'px', height: h + 'px', left: Math.floor(left + (W - left - right - w) / 2) + 'px', top: Math.floor((H - h) / 2) + 'px' });
  void probe;
}
addEventListener('resize', layout);

/* ---------- the loop ---------- */
function setAim(i, k) {
  const a = aims[k];
  i.aim.x = a.right - a.left || stick.x; i.aim.y = a.down - a.up || stick.y;
}
let last = performance.now();
function update(dt) {
  const m = match, ev = curEv();
  const live = net ? [m.players[0]] : together() ? m.players : [m.players[m.turn]];
  for (const p of live) { const i = p.inst; setAim(i, net || m.players.length === 1 ? 0 : m.players.indexOf(p)); i.update(dt); }
  if (net && ev.kind === 'race' && live[0].inst.state) { net.sent += dt; if (net.sent > 0.05) { net.sent = 0; net.send({ t: 'ghost', st: live[0].inst.state() }); } }
  if (!m.ended && live.every((p) => p.inst.done && p.inst.endT > (ev.kind === 'race' ? 2.4 : 2.0))) { m.ended = true; releaseAll(); afterTry(); }
  /* a race does not wait forever for the second runner once the first is home */
  if (together() && live.some((p) => p.inst.done && p.inst.value !== null && p.inst.endT > 6)) for (const p of live) if (!p.inst.done) p.inst.finish(null, 'TIME LIMIT');
}
function render(t, dt) {
  if (mode === 'demo') { demo.inst.draw(g, demo.ev.kind === 'race' ? [] : [], { look: demo.look, tag: 'CPU' }); return; }
  const m = match;
  if (!m || !m.players[0].inst || !curEv() || !['play', 'between', 'result'].includes(mode)) return poster(t, mode !== 'splash' && mode !== 'menu');
  const ev = curEv();
  if (ev.kind === 'race') {
    const me = m.players[0], i = me.inst;
    if (!i) return;
    const others = m.cpu.map((c) => ({ look: c.look, tag: c.tag, state: cpuState(c, i, ev, dt) }));
    if (together() && !net && m.players[1].inst) {
      const j = m.players[1].inst;
      others.push({ look: m.players[1].look, tag: m.players[1].tag, state: j.state() });
      /* keep both in the picture for as long as they are close, then go with the leader */
      i.camX = Math.abs(i.x - j.x) < 7 ? Math.min(i.x, j.x) + Math.abs(i.x - j.x) / 2 : Math.max(i.x, j.x) - 3.5;
    } else i.camX = undefined;
    if (net && net.ghost) others.push({ look: m.players[1].look, tag: m.players[1].tag, state: net.ghost });
    i.draw(g, others, me);
    const j = together() && !net && m.players[1].inst;
    if (j && j.msgT > 0 && ['FALSE START!', 'DISQUALIFIED', 'CLIPPED!'].includes(j.msg)) { panel(g, VW / 2 - 120, 106, 240, 18); text(g, `${m.players[1].tag}: ${j.msg}`, VW / 2, 119, j.msgC, 10); }
  } else {
    const p = m.players[m.turn];
    if (!p.inst) return;
    p.inst.draw(g, [], p);
    if (net) { const q = net.peerTry; panel(g, 6, 40, 112, 20); text(g, `${m.players[1].tag} ${q && q.best !== null ? show_(ev, q.best) : '...'}`, 62, 54, '#cfd8ff', 7); }
  }
  if (isTwo() && !net && !together()) text(g, m.players[m.turn].tag, VW / 2, 16, '#ffd23f', 8);
}
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000)); last = now; clockT += dt;
  if (!window.evRotated) {
    if (mode === 'splash' && (idle += dt) > 14) startDemo();
    if (mode === 'demo') { bot(demo.inst, demo.ev, dt, { rate: 8.5 }); demo.inst.update(dt); demo.t += dt; if (demo.t > 22 || (demo.inst.done && demo.inst.endT > 2.5)) title(); }
    if (mode === 'play' && !paused) { update(dt); if (mode === 'play') padFor(match.players[match.turn]?.inst); }
  }
  render(clockT, paused ? 0 : dt);
  requestAnimationFrame(frame);
}
layout(); title(); requestAnimationFrame(frame);
