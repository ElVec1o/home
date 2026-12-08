/* Interface: runs the clock, draws, takes orders. Reads state, calls Sim, never changes numbers itself. */
(function () {
  'use strict';
  const V = Data.V, T = Data.TEXT, A = window.Art;
  const $ = id => document.getElementById(id);
  const KEY = 'sotto-year-one-v2';
  const DAY_SECONDS = 4.2;                 // at normal speed: 365 days is about 26 minutes, plus pauses
  const WATCH = 48;                        // seconds of one lighting cycle (a picture, not a sim day)
  const GROUPS = { vetted: ['Vetted', 'vetted'], staff: ['Staff', 'bruno'], unrecorded: ['Unrecorded', 'nino'] };
  const JOB = { rest: 'resting', maintain: 'rounds', inspect: 'restart', coolers: 'coolers', plant: 'water plant', grid: 'grid', bay: 'grow bay', teach: 'teaching' };
  const STOP = ['water10', 'dry', 'cooling', 'heatcrit', 'airshort', 'aircrit', 'flooding', 'floodcrit', 'confidence', 'confidence2', 'trip', 'gap', 'water30'];
  const GOOD = ['restart', 'sink', 'diagnosed', 'testpass', 'plant', 'grid', 'bay', 'newholder', 'fixed', 'rejoin', 'vote_ok'];
  const QUIET = ['falling', 'chemlow', 'icelow', 'cisternlow'];

  let s = null, agents = [], speed = 0, acc = 0, clock = 0, last = 0, logSeen = 0, selected = null, hover = null, hits = [],
    drag = null, watchClock = 0, tabbed = false, ordered = {}, modal = null, tut = null, view = { k: 1, dx: 0, dy: 0, w: 0, h: 0 }, screen = 'title', lastHud = 0, voice = { full: '', n: 0, until: 0 };

  const store = {
    get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); return true; } catch (e) { return false; } },
    del() { try { localStorage.removeItem(KEY); } catch (e) { /* not available */ } }
  };
  const save = () => s && !s.over && store.set(JSON.stringify({ sim: Sim.save(s), tut, posts: ordered }));
  const one = x => String(x).replace(/\b1 (more )?days\b/g, '1 $1day');          // "1 days" never reaches the screen
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const night = () => { const p = (watchClock % WATCH) / WATCH; return p < 0.62 ? 0 : p < 0.68 ? (p - 0.62) / 0.06 : p < 0.94 ? 1 : 1 - (p - 0.94) / 0.06; };
  const tech = id => s.techs.find(t => t.id === id);
  const sentToRest = t => !!(ordered[t.id] && ordered[t.id].job === 'rest');          // told to rest, not merely without orders
  const faceOn = (canvas, who, mood, flags) => {
    const size = canvas.width, c = canvas.getContext('2d'), P3 = window.Cards3D;
    const shot = use3d && P3 && P3.ready ? P3.portrait(who, mood, flags) : null;
    const put = img => { c.clearRect(0, 0, size, size); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, size, size); };
    const want = canvas._face = [who, mood, JSON.stringify(flags || 0)].join();
    if (shot) return put(shot);
    c.clearRect(0, 0, size, size); A.face(c, who, size, mood, clock, flags);
    // the real picture is still being taken: swap it in when it arrives
    const wait = n => setTimeout(() => {
      if (canvas._face !== want) return;
      const img = P3.portrait(who, mood, flags);
      if (img) put(img); else if (n > 0) wait(n - 1); else canvas._waiting = null;
    }, 250);
    if (use3d && P3 && P3.ready && canvas._waiting !== want) { canvas._waiting = want; wait(40); }
  };
  const faceCanvas = (size, cls) => { const c = el('canvas', cls); c.width = c.height = size; return c; };
  const moodOf = x => x >= 55 ? 1 : x < 36 ? -1 : 0;

  /* ---------- the 3D stage, or the flat drawing if it cannot start ---------- */
  const S3 = window.Stage3D;
  let use3d = false, demo = null, clickTimer = 0;
  function flatView() {
    use3d = false;
    document.body.classList.remove('loading', 'three'); document.body.classList.add('flat');
    $('loading').hidden = true; $('gfxnote').hidden = false; $('gfx').hidden = true;
    const tg = $('tags'); if (tg) tg.hidden = true;
    $('new').disabled = $('resume').disabled = $('watch').disabled = false; $('watch').hidden = true;
    if (screen === 'game') resize();
    Shell.loaded(false);
  }
  const LEVELS = ['low', 'high', 'ultra'];
  function gfxLook() { $('gfx').hidden = !use3d; for (const b of $('gfx').querySelectorAll('button')) { const on = use3d && b.dataset.q === S3.quality; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
  function pickQuality(q) { if (!use3d) return; S3.pinned = true; S3.setQuality(q); gfxLook(); Sound.play('click'); }
  function boot3d() {
    if (!S3 || /[?&]flat\b/.test(location.search)) return flatView();          // ?flat shows the flat drawing on purpose
    $('new').disabled = $('resume').disabled = $('watch').disabled = true;
    Shell.progress(0.04, 'Starting the 3D engine');
    S3.init($('stage'), {
      building: () => Shell.progress(0.14, 'Digging out the refuge'),
      hand: (key, d) => { if (s && !modal) { Sound.init(); hand(key, d); } },
      fault: kind => { if (s && !modal) { Sound.init(); callFault(kind); } },
      quality: () => { gfxLook(); if (screen === 'game') toast(`Picture quality lowered to keep the game smooth. ${window.Mobile.touch ? 'Change it in Settings.' : 'Press Q to change it.'}`, ''); },
      lost: flatView
    }).then(() => {
      use3d = true;
      document.body.classList.remove('loading'); document.body.classList.add('three');
      // pictures and characters first, so that nothing is drawn with the stand-ins and then replaced
      setTimeout(() => Shell.offerEarly(() => { $('new').disabled = $('resume').disabled = $('watch').disabled = false; Shell.loaded(true); }), 15000);
      Shell.progress(0.8, 'Opening the doors');
      const everyone = window.Assets.load(S3.lib).catch(e => console.warn('assets unavailable', e));
      // the menu opens as soon as the refuge is built; pictures and characters go on arriving behind it
      const note = f => { $('loading').hidden = false; $('loading').textContent = `The people are on their way down: ${Math.round(f * 100)}%`; };
      window.addEventListener('sotto-people', e => note(e.detail));
      Promise.resolve(window.Assets.core).then(() => {
        try { window.Cards3D.setup(S3.lib); window.Cards3D.warm(Data.TECHS.map(t => t[0])); } catch (e) { console.warn('3D portraits unavailable', e); }
        if (window.Assets.pending) note(window.Assets.arrived / window.Assets.PEOPLE.length); else $('loading').hidden = true;
        $('new').disabled = $('resume').disabled = $('watch').disabled = false;
        Shell.loaded(true);
        if (screen === 'game') roster();
      });
      everyone.then(() => { $('loading').hidden = true; if (screen === 'game') roster(); });
      gfxLook(); if (screen === 'game') { resize(); S3.home(true); roster(); }
    }, flatView);
  }
  /* a lit, working refuge to show behind the title: not a game state anyone plays */
  function demoScene() {
    if (!demo) {
      const d = Sim.newGame('title', 'ranges');
      Object.assign(d, { restarted: true, sinkBack: true, kw: 300, day: 1, bay: 1, gridDone: true });
      d.load = { core: 60, quarters: 40, workshop: 20, farm: 155.6 }; d.plant.stage = 'done';
      Object.assign(d.hands, { farm: 6, shop: 3, care: 2 });
      d.techs.forEach((t, i) => { t.job = ['maintain', 'plant', 'maintain', 'teach', 'maintain', 'rest', 'maintain', 'plant', 'maintain'][i % 9]; });
      demo = { s: d, agents: People.make(d) };
      for (let i = 0; i < 80; i++) People.update(demo.agents, d, 0.5, { t: i, night: 0, ordered: {}, paused: false, pace: 1 });
    }
    return demo;
  }

  /* ---------- screens ---------- */
  /* which piece the game calls for just now; it does not change its mind more often than every few seconds */
  let moodAt = 0, mood = '';
  function setMood() {
    const f = Sim.forecast(s);
    const trouble = s.faults.some(x => x.kind === 'pump') || s.heat > 0 || s.co2 > 1.5 || s.dryDays > 0 || s.lowDays > 0 ||
      (s.plant.stage !== 'done' && f.waterDays < 20) || (!s.sinkBack && s.restarted && !s.tripped && f.iceDays < 8) || ((!s.restarted || s.tripped) && f.batteryDays < 4);
    const want = modal === 'event' ? 'decision' : trouble ? 'tension' : night() > 0.5 ? 'night' : 'day';
    if (want === mood && Music.playing === mood) return;
    const urgent = want === 'decision' || mood === 'decision' || Music.playing === '';
    if (!urgent && clock - moodAt < 14) return;
    mood = want; moodAt = clock;
    Sound.music(want);
  }
  function show(name) {
    screen = name;
    if (name !== 'end') dropEnd();
    for (const id of ['title', 'game', 'end']) $(id).hidden = id !== name;
    $('tip').hidden = true;                    // whatever the pointer was resting on has gone
    if (name === 'game') resize();
    // a new screen starts its own piece; the game may change it at once (no stale mood from an earlier run)
    if (!window.Intro.active && name !== 'end') { Sound.music(name === 'game' ? 'day' : 'menu'); moodAt = -1e9; mood = ''; }
    Lesson.render(); Notices.update();
  }
  function toTitle() {
    const back = screen !== 'title';
    closeModal(); $('resume').hidden = !store.get(); $('overwrite').hidden = !store.get(); $('newbox').hidden = true; Sound.ambient(0); show('title');
    // back from a run, the keyboard lands on the menu (it was left on nothing, so Enter or Tab did nothing useful)
    if (back) { const b = !$('resume').hidden ? $('resume') : $('newgame'); if (b && !b.disabled) b.focus({ preventScroll: true }); }
  }

  function start(state, tutorial, posts) {
    s = state; agents = People.make(s); speed = 0; acc = 0; drag = null; down = null; clearTimeout(clickTimer); resumeSpeed = 1; logSeen = s.log.length;
    ordered = {}; watchClock = 0; Notices.show(false);
    // a run taken up again: what CUSTODE said before comes back from the record, so its box is not empty
    heard = s.day > 0 ? s.log.filter(l => !l.code.startsWith('vote')).slice(-12).map(l => ({ day: l.day, line: one(logText(l)) })) : [];
    for (const [id, o] of Object.entries(posts || {})) ordered[id] = Object.assign({}, o, { at: clock, arrived: false });
    select(null);
    tut = tutorial; closeModal(); $('toasts').innerHTML = ''; $('askbox').hidden = true;
    Lesson.reset();                      // forget the last run's lesson before anything checks a task against this one
    buildRoster(); show('game'); settle(); setSpeed(0); hud();
    if (use3d) S3.enter();
    say(s.day === 0 ? T.log.sealed : 'I have kept the record where you left it.');   // the list of messages puts the day before it already
    if (s.pending.length) openEvent();
  }
  /* put the figures where they belong before the first frame */
  function settle() { for (let i = 0; i < 80; i++) People.update(agents, s, 0.5, { t: clock, night: night(), ordered, paused: false, pace: 1, watch: WATCH }); }

  /* ---------- time ---------- */
  function setSpeed(n) {
    speed = n;
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', Number(b.dataset.speed) === n));
    $('pausebadge').hidden = n !== 0 || !!modal;
    Lesson.check();
  }
  let resumeSpeed = 1;
  const pause = () => { if (speed) resumeSpeed = speed; setSpeed(0); };

  function dayStep() {
    if (!Sim.step(s)) return;
    news();
    if (s.day % 5 === 0) save();
    if (s.over) return finish();
    if (s.pending.length) { openEvent(); return; }
    Lesson.check();
  }

  function logText(l) {
    const v = Object.assign({}, l.vals);
    if (v.kind) v.kind = T.faults[v.kind];
    if (l.code === 'fault') v.spare = v.spare ? 'A spare part is ready.' : 'No spare left: twice the work.';
    return (T.log[l.code] || l.code).replace(/\{(\w+)\}/g, (m, k) => v[k]);
  }
  /* Once the water runs, most of the year is waiting. Pass the days at once until something needs the keyholder:
   * a card, an alarm, a breakdown or an injury (or two months, whichever comes first). */
  function skipAhead() {
    if (!s || s.over || modal || tut || s.plant.stage !== 'done') return;
    pause();
    const from = s.day;
    let why = '';
    for (let i = 0; i < 60; i++) {
      if (!Sim.step(s)) break;
      const fresh = s.log.slice(logSeen), stop = fresh.find(l => STOP.includes(l.code) || l.code === 'fault' || l.code === 'injury');
      if (s.over) { news(); return finish(); }
      if (s.pending.length || stop) { news(); break; }
      logSeen = s.log.length;                                    // the small news of passed days stays in the record, unannounced
    }
    save(); hud();
    toast(`${s.day - from} day${s.day - from === 1 ? '' : 's'} passed.`, '');
    if (s.pending.length) openEvent(false);
  }
  $('skipahead').onclick = () => { Sound.play('click'); skipAhead(); };
  function news() {
    let alarm = false;
    const fresh = s.log.slice(logSeen);
    logSeen = s.log.length;
    for (const l of fresh) {
      const bad = STOP.includes(l.code) || l.code === 'fault' || l.code === 'injury' || l.code === 'testfail' || l.code === 'co2' || l.code === 'vote_no';
      const good = GOOD.includes(l.code);
      toast(logText(l), bad ? 'bad' : good ? 'good' : '', l);
      if (STOP.includes(l.code) || (l.code === 'fault' && l.vals.kind === 'pump')) { alarm = true; pause(); say(logText(l)); Sound.play('klaxon'); }
      else if (l.code === 'fault') { say(logText(l)); Sound.play('alert'); Sound.play('spark'); }
      else if (good) { say(logText(l)); Sound.play(l.code === 'fixed' ? 'select' : 'good'); }
      else if (!l.code.startsWith('vote')) { say(logText(l)); if (!QUIET.includes(l.code)) Sound.play('alert'); }
    }
    if (alarm && !tut) Notices.show(true);
    return alarm;
  }
  function toast(message, kind, l) {
    const t = el('div', 'toast ' + kind, `<b>Day ${s.day}</b> ${esc(one(message))}`);
    t.onclick = () => { t.remove(); Notices.show(true); Lesson.note('todo'); };                 // a message leads to what can be done about it
    if (selected) t.style.pointerEvents = 'none';
    $('toasts').prepend(t);
    while ($('toasts').children.length > 3) $('toasts').lastChild.remove();
    setTimeout(() => t.remove(), kind === 'bad' ? 12000 : 7000);
  }
  let heard = [];
  function say(line) {
    line = one(line);
    voice = { full: line, n: 0, until: clock + 3 };
    if (s) { heard.push({ day: s.day, line }); if (heard.length > 40) heard.shift(); }
    if (!$('askbox').hidden) showHeard();
  }
  function showHeard() {
    const box = $('askbox').querySelector('.heard');
    box.textContent = '';
    for (const m of heard.slice(-6).reverse()) { const p = el('p'); p.append(el('b', '', 'Day ' + m.day), document.createTextNode(' ' + m.line)); box.append(p); }
    box.scrollTop = 0;
  }

  /* ---------- orders ---------- */
  function jobFor(roomId, t) {
    const fault = s.faults.find(f => A.FAULT_ROOM[f.kind] === roomId);
    if (fault) return { job: 'maintain', target: fault.kind, label: 'Repair ' + T.faults[fault.kind] };
    const rounds = { job: 'maintain', label: 'Rounds and prevention' };
    switch (roomId) {
      case 'reactor': return s.restarted ? rounds : { job: 'inspect', label: s.scenario === 'series' ? `Inspect: restart is day ${s.restartBy} anyway` : 'Inspect for restart' };
      case 'winch': return s.sinkBack ? rounds : { job: 'coolers', label: 'Haul out the coolers' };
      case 'bench': case 'pump': case 'cistern': return s.plant.stage === 'done' ? rounds : { job: 'plant', label: 'Work on the water plant' };
      case 'grid': return s.gridDone ? rounds : { job: 'grid', label: 'Repair the grid' };
      case 'grow': return s.bay >= 1 ? rounds : { job: 'bay', label: 'Repair the grow bay' };
      case 'school': return s.newHolders.includes(t.skill) ? { job: 'maintain', label: 'The apprentice is trained: rounds' } : { job: 'teach', label: 'Teach an apprentice' };
      case 'resA': case 'resA2': case 'resB': case 'care': return { job: 'rest', label: 'Rest' };
      default: return rounds;
    }
  }
  function send(id, roomId, noPlace) {
    const t = tech(id), j = jobFor(roomId, t);
    Sim.assign(s, id, j.job, j.target);
    ordered[id] = { room: noPlace ? null : roomId, job: j.job, target: j.target || null, at: clock, arrived: false };
    Sound.play('send');
    const off = j.job !== 'rest' && j.job !== 'teach' && j.job !== 'maintain' && V.jobSkill[j.job] !== t.skill;
    // repairs come first for anyone on maintenance, so say so if that takes them somewhere else
    const pulled = j.job === 'maintain' && !j.target ? People.faultFor(s, t) : null;
    const where = pulled ? A.byId[A.FAULT_ROOM[pulled.kind]].name : noPlace ? (j.job === 'rest' ? 'the bunks' : 'rounds') : A.byId[roomId].name;
    const note = t.out > 0 ? `${t.name} is hurt and cannot go for ${t.out} days.` : t.resting ? `${t.name} will go when rested.` :
      off ? `${t.name} → ${where}: "Not my trade. I will be slow."` : pulled ? `${noPlace ? '' : `Nothing to repair in the ${A.byId[roomId].name}. `}${t.name} goes to ${where} to repair ${T.faults[pulled.kind]}.` : noPlace ? `${t.name}: ${j.label.toLowerCase()}.` : `${t.name} → ${where}: ${j.label.toLowerCase()}.`;
    toast(note, off || t.out ? '' : 'good');
    select(null);
    hud();
  }
  function hand(key, d) {
    const before = s.hands[key];
    Sim.setHands(s, key, before + d);
    if (s.hands[key] === before) { Sound.play('no'); if (d > 0) toast(Sim.handsUsed(s) >= Sim.availableHands(s) ? 'Nobody is free. Take someone off another crew.' : 'There is no room for more there.', ''); }
    else Sound.play(d > 0 ? 'select' : 'click');
    Lesson.check();
  }

  function select(id) {
    const was = selected, inCard = $('inspect').contains(document.activeElement);
    selected = id;
    for (const m of $('toasts').children) m.style.pointerEvents = id ? 'none' : '';          // with someone picked, a click on the refuge is an order, even under a message
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('sel', c.dataset.id === id));
    inspectCard();
    if (id) {
      Sound.play('select'); $('askbox').hidden = true;
    }
    // picked or dismissed by keyboard: the focus follows, into the card and back to the face
    if (tabbed && !modal) {
      const to = id ? (id !== was && $('inspect').querySelector('[data-do="rest"]')) : inCard && document.querySelector(`.chip[data-id="${was}"]`);
      if (to) to.focus({ preventScroll: true });
    }
    Lesson.check();
  }
  function inspectCard() {
    const box = $('inspect');
    // the card is rebuilt as days pass: the keyboard stays on the button it was on
    const on = box.contains(document.activeElement) ? document.activeElement.dataset : null;
    const held = on && (on.do ? `[data-do="${on.do}"]` : on.room ? `[data-room="${on.room}"]` : null);
    box.hidden = !selected;
    if (box.hidden) return;
    const t = tech(selected), trait = T.traits[t.trait];
    const col = t.fatigue > 65 ? '#ff5c4d' : t.fatigue > 45 ? '#e8b63c' : '#7fd06a';
    const state = t.out > 0 ? one(`hurt or ill, ${t.out} days`) : t.resting ? 'resting until recovered' : t.job === 'rest' && !sentToRest(t) ? 'idle, no orders' : JOB[t.job];
    box.innerHTML = `<div class="head"></div><div class="about"><p class="trait"><b>${trait[0]}.</b> ${trait[1]}</p>` +
      `<p>Fatigue: ${t.fatigue > 65 ? 'spent' : t.fatigue > 45 ? 'tired' : 'fresh enough'}</p><div class="bar"><i style="width:${t.fatigue}%;background:${col}"></i></div></div>` +
      `<p style="color:#ffdc82">${window.Mobile.touch ? 'Tap' : 'Click'} a room to send ${esc(t.name)}.</p>` +
      `<div class="row"><button data-do="rest">Rest</button><button data-do="maintain">Rounds</button><button data-do="teach">Teach</button><button data-do="close">Done</button></div>` +
      `<div class="rooms" role="group" aria-label="Send to a room"><span>Send to</span>${[...new Set(['pump', 'reactor', 'winch', 'grid', 'grow'].concat(s.faults.map(f => A.FAULT_ROOM[f.kind])))]
        .map(id => `<button data-room="${id}" aria-label="${esc(A.byId[id].name)}: ${esc(jobFor(id, t).label)}">${esc(A.byId[id].name)}</button>`).join('')}</div>`;
    const head = box.querySelector('.head'), c = faceCanvas(248);
    const tired = t.fatigue > 65 ? 'spent' : t.fatigue > 45 ? 'tired' : 'fresh';
    head.append(c, el('div', '', `<b>${esc(t.name)}</b><em>${T.skills[t.skill]}</em><em>Now: ${state}</em><em class="brief">${trait[0]}, ${tired}</em>`));
    head.dataset.tip = `${trait[0]}: ${trait[1]}\nFatigue: ${tired}`;
    faceOn(c, t.id, t.fatigue > 65 ? -1 : 0, { tired: t.fatigue > 50, hurt: t.out > 0 });
    fitCard();
    if (held) { const b = box.querySelector(held); if (b) b.focus({ preventScroll: true }); }
  }
  /* between the lesson, CUSTODE and the To do button there is not always room for the card in two short rows:
     it gives up the fatigue column first, then stacks, so that no button is ever off the screen */
  function fitCard() {
    const box = $('inspect');
    box.classList.remove('tight', 'tighter');
    if (box.hidden || window.Mobile.phone) return;
    const over = () => box.scrollWidth > box.clientWidth + 1;
    if (over()) box.classList.add('tight');
    if (over()) box.classList.add('tighter');
  }
  /* the card is redrawn as days pass: not while a button on it is held, or the press would be lost */
  let pressing = false;
  $('inspect').addEventListener('pointerdown', () => { pressing = true; });
  for (const up of ['pointerup', 'pointercancel']) window.addEventListener(up, () => { pressing = false; });
  $('inspect').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !selected) return;
    const d = b.dataset.do;
    if (b.dataset.room) return send(selected, b.dataset.room);
    if (d === 'close') { Sound.play('click'); return select(null); }
    send(selected, d === 'rest' ? 'care' : d === 'teach' ? 'school' : 'airlock', d !== 'teach');
  });

  function buildRoster() {
    const box = $('roster'); box.innerHTML = '';
    for (const t of s.techs) {
      const b = el('button', 'chip'); b.dataset.id = t.id; b.style.setProperty('--c', A.SKILL_COLOR[t.skill]);
      const c = faceCanvas(160);
      b.append(c, el('b', '', esc(t.name)), el('span'), el('i', '', '<i></i>'));
      b.onclick = () => { if (chipDragged) { chipDragged = false; return; } select(selected === t.id ? null : t.id); };
      // a face can also be dragged up into a room (with a mouse: on a phone the row scrolls)
      b.addEventListener('pointerdown', e => { if (s && !modal && e.pointerType !== 'touch' && !e.button) chipDown = { id: t.id, x: e.clientX, y: e.clientY }; });
      box.append(b);
    }
  }
  let chipDown = null, chipDragged = false;
  window.addEventListener('pointermove', e => {
    if (!chipDown || !s || modal) return;
    if (!drag && Math.hypot(e.clientX - chipDown.x, e.clientY - chipDown.y) < 10) return;
    if (!drag) { if (selected !== chipDown.id) select(chipDown.id); $('inspect').hidden = true; $('tip').hidden = true; }
    const p = toWorld(e), room = roomAt(p);
    drag = { agent: agents.find(a => a.id === chipDown.id), x: p.x, y: p.y, chip: true };
    hover = room ? room.id : null;
  });
  window.addEventListener('pointerup', e => {
    const was = chipDown; chipDown = null;
    if (!was || !drag || !drag.chip) return;
    drag = null; chipDragged = !!e.target.closest && !!e.target.closest('.chip');
    setTimeout(() => { chipDragged = false; }, 0);                  // the click that follows a drag on the row is not a pick
    const room = $('stage').contains(e.target) && !e.target.closest('#inspect, #toasts, #askbox, #todobtn, #pausebadge') ? roomAt(toWorld(e)) : null;
    if (room && s && !modal) send(was.id, room.id); else select(null);
  });
  function roster() {
    for (const b of $('roster').children) {
      const t = tech(b.dataset.id);
      b.classList.toggle('hurt', t.out > 0);
      b.classList.toggle('idle', !t.out && t.job === 'rest' && !t.resting && !sentToRest(t));
      b.querySelector('span').textContent = t.out > 0 ? `hurt ${t.out}d` : t.resting ? 'resting' : t.job === 'rest' ? (sentToRest(t) ? 'resting' : 'idle') : JOB[t.job];
      const bar = b.querySelector('i i');
      bar.style.width = t.fatigue + '%';
      bar.style.background = t.fatigue > 65 ? '#ff5c4d' : t.fatigue > 45 ? '#e8b63c' : '#7fd06a';
      b.dataset.tip = `${t.name}, ${T.skills[t.skill]}\n${T.traits[t.trait][0]}: ${T.traits[t.trait][1]}`;
      faceOn(b.querySelector('canvas'), t.id, t.fatigue > 65 ? -1 : 0, { tired: t.fatigue > 50, hurt: t.out > 0 });
    }
  }

  /* ---------- HUD ---------- */
  const G = [
    ['water', 'Water', '#4aa3df'], ['heat', 'Ice', '#a8e0f4'], ['air', 'Air', '#4fc4a0'], ['power', 'Power', '#f0c14c'],
    ['food', 'Food', '#9ccf5a'], ['trust', 'Support', '#e58aa0']
  ];
  $('gauges').innerHTML = G.map(([id, name, col]) =>
    `<div class="gauge" id="g-${id}" tabindex="0" role="img" style="--c:${col}"><svg viewBox="0 0 50 50"><circle class="bg" cx="25" cy="25" r="21"/><circle class="fg" cx="25" cy="25" r="21"/><text x="25" y="26"></text></svg><small>${name}</small></div>`).join('');
  function gauge(id, frac, label, level, tip, small) {
    const g = $('g-' + id), c = 2 * Math.PI * 21;
    g.querySelector('.fg').setAttribute('stroke-dasharray', `${c * Math.max(0.001, Math.min(1, frac))} ${c}`);
    const tx = g.querySelector('text');
    if (tx.textContent !== label) {
      // a wide reading ("100%", "128d" in the phone's larger type) ran over the ring: squeeze it to the inside of the ring
      tx.textContent = label; tx.removeAttribute('textLength');
      const w = tx.getComputedTextLength ? tx.getComputedTextLength() : 0;
      if (w > 32) { tx.setAttribute('textLength', '32'); tx.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    }
    g.classList.toggle('warn', level === 1); g.classList.toggle('bad', level === 2);
    g.dataset.tip = one(tip);
    if (small) g.querySelector('small').textContent = small;
    g.setAttribute('aria-label', `${g.querySelector('small').textContent} ${label}. ${one(tip)}`);
  }
  function hud() {
    const f = Sim.forecast(s), done = s.plant.stage === 'done' && s.kw > 0, c = Sim.checks(s);
    $('day').textContent = 'Day ' + s.day;
    const n = night();
    $('shift').textContent = `of ${V.days}, ${n > 0.5 ? 'night watch' : 'day watch'}`;
    $('yearfill').style.width = (100 * s.day / V.days) + '%';
    const wd = Math.floor(f.waterDays);
    gauge('water', s.cistern / V.cisternL, done ? '∞' : wd + 'd', done ? 0 : wd < 25 ? 2 : wd < 60 ? 1 : 0,
      done ? 'The recovery plant runs. The cistern is filling.' : `Cistern ${Math.round(s.cistern / 1000)} m³.\nEmpty in about ${wd} days at today's draw.`, done ? 'Water' : 'Water left');
    const id = Math.floor(f.iceDays);
    // with the reactors down only body heat reaches the ice, so a count of days would mislead: show how much is left
    const melting = s.restarted && !s.tripped && !s.sinkBack, pct = Math.round(100 * s.ice / V.iceKwDays) + '%';
    const hot = heatState();
    gauge('heat', s.ice / V.iceKwDays, s.heat > 0 ? 'HOT' : melting ? id + 'd' : pct, s.heat > 0 ? (hot.back ? 1 : 2) : !melting ? 0 : id < 8 ? 2 : id < 20 ? 1 : 0,
      s.heat > 0 ? hot.tip : s.sinkBack ? 'The surface coolers carry the heat away.' : melting ? `Until the coolers are out, the ice takes the heat.\nAbout ${id} days left, then the reactors trip.` : 'The reactors are down, so little heat reaches the ice.\nOnce they run, it melts fast until the coolers are out.');
    // the ring is the stock; the number is how long it lasts at today's use (on battery it cleans all the air, once the
    // units run only the gap over the plant's rating): "60d" of stock read as 60 days left when it was over a year
    const ad = f.airDays, airLabel = s.co2 > 1.5 ? 'CO₂' : ad >= 1000 ? '∞' : Math.floor(ad) + 'd';
    gauge('air', s.chem / V.chemDays, airLabel, s.co2 > 1.5 || ad < 10 ? 2 : ad < 25 ? 1 : 0,
      `The air plant is rated for ${V.airRating} people; ${V.people} are inside. Chemical stock covers the gap and every fault. It is not refilled.\n` +
      (s.kw <= 0 && s.day > 0 ? 'Nothing is treating the air: there is no power.' : ad === Infinity ? 'Today the plant and the grow bay clean all the air: the stock is not used.' :
        `At today's use it lasts about ${Math.floor(ad)} days${!s.restarted || s.tripped ? ' (on battery it cleans all the air)' : s.faults.some(x => x.kind === 'air') ? ' (a treatment train is down)' : ''}.`) +
      `\nStock left: ${Math.round(100 * s.chem / V.chemDays)}%.`, 'Air');
    const onGrid = s.restarted && !s.tripped, bd = Math.floor(f.batteryDays);
    const why = s.tripped ? (s.sinkBack ? '\nThe units tripped; with the coolers out they are starting again.' : '\nThe units tripped when the ice ran out. They run again once the coolers are out.') :
      !s.restarted && s.scenario === 'series' ? `\nIn the series timings the units return on day ${s.restartBy}.` : '';
    gauge('power', onGrid ? s.kw / V.ratedKw : s.battery, onGrid ? String(Math.round(s.kw)) : bd + 'd', !onGrid && bd <= 3 ? 2 : !s.restarted || s.tripped ? 1 : 0,
      onGrid ? `${Math.round(s.kw)} kW delivered of ${V.ratedKw} rated.\nCore ${Math.round(s.load.core)}, quarters ${Math.round(s.load.quarters)}, bench ${Math.round(s.load.workshop)}, farm ${Math.round(s.load.farm)}.` :
        (s.battery <= 0 ? 'The battery is empty. No pumps, no air treatment: the lowest level is flooding.' : `On battery: about ${bd} days.`) + why,
      onGrid ? 'Power kW' : 'Battery');
    const yr = f.foodDay / 365.25;
    gauge('food', (yr - 20) / 6, 'y' + Math.floor(yr), f.foodDay < V.designDays ? 2 : f.foodDay < V.foodTargetDays ? 1 : 0,
      `At today's farm output the food runs out in year ${yr.toFixed(1)}.\nGrow bay at ${Math.round(100 * s.farm)}%${farmWhy() ? ' (' + farmWhy() + ')' : ''}.\n` +
      `Goal: past year ${(V.foodTargetDays / 365.25).toFixed(0)}. It counts the farm over the whole year: year ${(c.foodDays / 365.25).toFixed(1)} so far.`);
    gauge('trust', s.support / 100, String(Math.round(s.support)), s.support < V.removalSupport + 4 ? 2 : s.support < 42 ? 1 : 0,
      `Support for your office.\nVetted ${Math.round(s.trust.vetted)}, staff ${Math.round(s.trust.staff)}, unrecorded ${Math.round(s.trust.unrecorded)}${s.roll ? '' : ' (no vote)'}.\nBelow ${V.removalSupport}, or the vetted below 12, for ${V.removalDays} days and the key is taken.`);
    $('objtext').textContent = one(objective());
    $('skipahead').hidden = !(s.plant.stage === 'done' && !tut && !s.over);          // only once the race for water is won
    const aims = [['plant', 'Water', 'Repair the water recovery plant'], ['food', 'Food', 'Food lasts past year 23'], ['people', 'One people', 'Everyone on one roll and every group still with you'], ['skill', 'Apprentice', 'Train at least one new skill holder']];
    const met = aims.filter(a => c[a[0]]).length;
    const marks = `<span class="goal sum ${met === aims.length ? 'on' : ''}" tabindex="0" data-tip="Year goals\n${aims.map(([k, , tip]) => `${tip}: ${c[k] ? 'met' : 'not yet'}`).join('\n')}">Goals ${met}/${aims.length}</span>` +
      aims.map(([k, n_, tip]) => `<span class="goal ${c[k] ? 'on' : ''}" data-tip="Year goal: ${tip}">${n_}</span>`).join('');
    if ($('goals')._html !== marks) $('goals').innerHTML = $('goals')._html = marks;          // left alone while unchanged, so a tap on it holds
    roster();
    Lesson.check(); Lesson.light(); Notices.update();
    if (screen === 'game' && !s.over) setMood();
  }
  /* why the grow bay gives nothing, by the test sim.js uses for the farm; '' when it is growing */
  function farmWhy() {
    return !s.sinkBack ? 'dark until the coolers are out' : !s.restarted || s.tripped ? 'dark: the units are down' :
      s.heat >= V.heatShedDays ? 'shut down by the heat' : Sim.availableHands(s) <= 0 || !s.hands.farm ? 'nobody is tending it' : '';
  }
  /* why heat is building, by the same test sim.js uses for "cooled" (s.kw is 0 only when nothing is powered) */
  function heatState() {
    const has = k => s.faults.some(f => f.kind === k);
    if (has('pump')) return { tip: 'Heat is not leaving: the cooling pumps are broken. Repair them now.' };
    if (has('chiller') && s.ice <= 0) return { tip: 'Heat is not leaving: the chillers are down and the ice is spent. Repair them now.' };
    if (s.kw <= 0) return { tip: 'Heat is not leaving: there is no power to move it.' };
    if (!s.sinkBack && s.ice <= 0) return { tip: 'Heat is not leaving: the ice is spent. Get the coolers out.' };
    return { tip: 'Cooling is working again. The rock is slowly giving up its heat.', back: true };
  }
  function objective() {
    const idle = s.techs.filter(t => t.job === 'rest' && !t.out && !t.resting).length;
    if (s.faults.some(f => f.kind === 'pump')) return `Cooling pumps are down: repair them in il Nocciolo (${window.Mobile.touch ? 'tap' : 'click'} the !)`;
    if (s.heat > 0 && s.ice <= 0 && s.faults.some(f => f.kind === 'chiller')) return 'The chillers are down and the ice is spent: repair them in the Ice store';
    // on battery only the chemical stock cleans the air; once the units run, a fault or too little farm is the cause
    if (s.co2 > 1.5) return !s.restarted || s.tripped ? 'The air is going bad: get the units running again' :
      s.faults.some(f => f.kind === 'air') ? 'The air is going bad: repair the air plant' : 'The air is going bad: light and crew the grow bay';
    if (s.support < V.removalSupport + 6 || s.trust.vetted < 18) return 'Win people back: ease rations, crew the care corner';
    if (!s.restarted && s.scenario !== 'series' && !s.techs.some(t => t.job === 'inspect')) return 'Send electricians to il Nocciolo to restart it';
    // once people are on the winch the order has been given: the line moves on to the next thing rather than repeat it
    const hauling = s.hands.winch > 0 || s.techs.some(t => t.job === 'coolers' && !t.out);
    if (!s.sinkBack && (s.tripped || !hauling || (s.restarted && Sim.forecast(s).iceDays < 10))) return s.tripped ? 'Haul out the coolers: the units cannot run again until they are out' :
      s.restarted ? `Haul out the coolers before the ice is gone (${Math.floor(Sim.forecast(s).iceDays)} days)` : 'Haul out the coolers: the ice melts fast once the reactors run';
    // a short cistern outranks the next stage of the repair: rationing is the one lever that buys days
    const wd = Sim.forecast(s).waterDays;
    if (s.plant.stage !== 'done' && wd < 25) return s.cistern <= 0 ? `The cistern is dry: ${Math.max(0, V.dryDaysLimit - s.dryDays)} days left to fit the wheel` :
      s.policy.water < 2 && !(s.voteWait > 0 && s.powers <= 0) ? `Water for ${wd < 1 ? 'less than a day' : Math.floor(wd) + ' days'}: ration it in the council` : `Water for ${wd < 1 ? 'less than a day' : Math.floor(wd) + ' days'}: crew the bench and finish the wheel`;
    // the bay counts all year towards the food date: it must not wait behind the months the wheel takes
    if (s.sinkBack && s.hands.farm < 4) return s.hands.winch > 0 ? 'The coolers are out: move the winch crew to the grow bay' : 'Crew the grow bay: the food date depends on it';
    if (s.sinkBack && s.bay < 1 && !s.techs.some(t => t.job === 'bay') && s.techs.some(t => t.skill === 'air' && !t.out && !t.resting)) return 'Send an air technician to repair the grow bay: more food all year';
    if (s.day >= 3 && s.plant.stage !== 'done' && Sim.forecast(s).waterRisk && (s.policy.water < 1 || s.policy.workshop < 2)) return 'The wheel may be late for the water: in the Council, ration it and give the bench priority';
    if (s.plant.stage === 'unknown') return 'Find out what broke the water plant';
    if (s.plant.stage === 'part') return 'Make the new pump wheel at the bench';
    if (s.plant.stage === 'fit') return 'Fit the wheel and start the water';
    if (s.policy.water > 0 && s.kw > 0 && !(s.voteWait > 0 && s.powers <= 0)) return 'The plant runs: lift the water ration in the council';
    if (!s.newHolders.length && !s.techs.some(t => t.job === 'teach' && !t.out)) return 'Pass a skill on: send a technician to teach';
    if (idle > 2) return 'Technicians are idle: there is a grid, a grow bay, rounds, teaching';
    if (s.hands.farm < 4) return 'Crew the grow bay: the food date depends on it';
    // the long quiet after the water: name the repairs still worth doing, then how long is left
    if (!s.gridDone && !s.techs.some(t => t.job === 'grid')) return 'Spare hands? An electrician at the switchgear restores full power';
    return `All is in hand: ${V.days - s.day} days to the end of the year`;
  }

  /* ---------- cards ---------- */
  function openModal(kind, wide) {
    dropShot(); $('card')._paint = null;
    modal = kind; pause(); $('pausebadge').hidden = true;
    $('modal').hidden = false; $('card').className = wide ? 'wide' : ''; $('card').innerHTML = ''; $('card').scrollTop = 0;
    select(null); $('askbox').hidden = true; $('tip').hidden = true;
    return $('card');
  }
  let shot = null;                                   // the live scene behind a decision
  const dropShot = () => { if (shot) shot.dispose(); shot = null; };
  function closeModal() { dropShot(); modal = null; $('modal').hidden = true; $('card')._paint = null; }

  const NAMES = { v: 'vetted', s: 'staff', u: 'unrecorded' };
  /* the stakes shown on a choice are read from the numbers the simulation will apply */
  function stakes(fx) {
    const out = [];
    const add = (cls, t) => out.push(`<span class="stake ${cls}">${t}</span>`);
    if (fx.handsOut) add('down', `${fx.handsOut[0]} people busy, ${fx.handsOut[1]} days`);
    if (fx.techsOut) add('down', `${fx.techsOut[0]} technician${fx.techsOut[0] > 1 ? 's' : ''} down, ${fx.techsOut[1]} days`);
    if (fx.fault) add('down', 'breaks ' + T.faults[fx.fault]);
    if (fx.t) add(fx.t > 0 ? 'up' : 'down', (fx.t > 0 ? '▲' : '▼').repeat(Math.abs(fx.t) > 4 ? 2 : 1) + ' everyone');
    for (const k of ['v', 's', 'u']) if (fx[k]) add(fx[k] > 0 ? 'up' : 'down', (fx[k] > 0 ? '▲' : '▼').repeat(Math.abs(fx[k]) > 7 ? 2 : 1) + ' ' + NAMES[k]);
    if (fx.roll_) add('up', 'eight get a vote');
    if (fx.farm !== undefined) add('down', fx.farm ? 'crop set back' : 'crop lost');
    if (fx.stores) add('down', 'food from the store');
    if (fx.chem) add('down', `−${-fx.chem} days of air`);
    if (fx.partLoss) add('down', 'bench work lost');
    if (fx.water) add('up', 'some water back');
    if (fx.powers) { add('up', `no votes for ${fx.powers} days`); add('down', '▼▼ everyone when they end'); }      // sim.js people(): −8 to every group
    if (fx.leak === 0) add('up', 'finds the cause');
    if (fx.policy && fx.policy.rule) add('', 'sets the rule for any cut');
    if (fx.roll) add('risk', `${Math.round(fx.roll.p * 100)}% risk: ` + (stakes(fx.roll.fx).join('').replace(/<[^>]+>/g, '|').split('|').filter(Boolean).join(', ')));
    return out;
  }

  /* `run`: whether the clock was going when the question arrived, and should go on after it */
  function openEvent(run) {
    const id = s.pending[0];
    if (!id) return;
    if (run === undefined) run = speed > 0;
    const ev = Data.EVENTS.find(e => e.id === id), [title, who, quote, options, picture] = T.events[id];
    const card = openModal('event');
    card.className = 'event';
    setMood();
    const mood = s.support < 36 ? -1 : 0;
    let live = !!(use3d && window.Cards3D && window.Cards3D.ready && window.Assets.castHere());
    const art = el('div', live ? 'art live' : 'art'), back = el('canvas', 'back'), portrait = live ? null : faceCanvas(372, 'portrait');
    back.width = 640; back.height = 180;
    art.append(back, el('span', 'clock', 'DAY ' + s.day), el('div', 'plate', `<h2>${esc(title)}</h2><div class="speaker">${esc(T.who[who])}</div>`));
    if (portrait) art.append(portrait);
    const body = el('div', 'body', `<p class="quote">${esc(quote)}</p>`);
    const row = el('div', 'choices'), born = performance.now();
    options.forEach((label, i) => {
      const chips = stakes(ev.options[i].fx);
      // an event that starts a loss (the hoard's leak) keeps it going unless the answer stops it
      if (ev.start && ev.start.leak && ev.options[i].fx.leak === undefined) chips.push('<span class="stake down">the cistern keeps losing water</span>');
      // the roll is asked once: leaving the eight off it closes the "One people" goal for the year (Sim.checks), say so
      if (id === 'roll' && !ev.options[i].fx.roll_) chips.push('<span class="stake down">the One people goal is lost</span>');
      const b = el('button', 'choice', `<b>${esc(label)}</b>${(chips.join('') || '<span class="stake">no cost you can see</span>').replace(/▲/g, '<i class="ic ic-up"></i>').replace(/▼/g, '<i class="ic ic-down"></i>')}`);   // the trust marks are drawn signs
      b.onclick = () => {
        // a click already on its way (the second of a double-click on the card before, or one meant for the refuge) is not an answer
        if (performance.now() - born < 450) return;
        // compare like with like: support is weighted by who votes, and an answer can change who does,
        // so weigh the trust from before and after by the voters there are after it
        const was = Object.assign({}, s.trust);
        Sim.choose(s, i); closeModal(); Sound.play('gavel'); const alarm = news();
        const votes = { vetted: V.groups.vetted, staff: V.groups.staff, unrecorded: s.roll ? V.groups.unrecorded : 0 };
        const mean = t => Object.keys(votes).reduce((a, g) => a + t[g] * votes[g], 0) / Object.values(votes).reduce((a, b) => a + b, 0);
        const d = mean(s.trust) - mean(was);
        toast(`${label}.${Math.abs(d) > 2 ? (d > 0 ? ' People approve.' : ' People take it badly.') : ''}`, d < -4 ? 'bad' : 'good');
        hud(); save();
        if (s.pending.length) openEvent(run && !alarm); else setSpeed(!run || alarm || (tut && tut.step !== 'watch') ? 0 : resumeSpeed);
      };
      row.append(b);
    });
    body.append(row); card.append(art, body);
    card._paint = () => {
      if (!live) { A.vignette(back.getContext('2d'), picture, 640, 180, clock); faceOn(portrait, who, mood); return; }
      if (!shot) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(back.clientWidth * dpr), h = Math.round(back.clientHeight * dpr);
      if (!w || !h) return;
      if (back.width !== w || back.height !== h) { back.width = w; back.height = h; }
      shot.draw(back, clock);
    };
    card._paint();
    if (live) setTimeout(() => {
      if (modal !== 'event' || !back.isConnected) return;
      try { shot = window.Cards3D.scene(picture, who, mood); back.classList.add('in'); card._paint(); } catch (e) { console.warn('card scene failed', e); }
    }, 90);
    // a card opened before the characters have arrived starts as a drawing; it comes to life when they do
    if (!live && use3d && window.Cards3D && window.Assets.pending) {
      const up = () => {
        if (modal !== 'event' || !back.isConnected) return window.removeEventListener('sotto-people', up);
        if (!(window.Cards3D.ready && window.Assets.castHere())) return;
        window.removeEventListener('sotto-people', up);
        try { shot = window.Cards3D.scene(picture, who, mood); live = true; art.classList.add('live'); if (portrait) portrait.remove(); back.classList.add('in'); card._paint(); } catch (e) { console.warn('card scene failed', e); }
      };
      window.addEventListener('sotto-people', up);
    }
    Sound.play(who === 'custode' ? 'custode' : 'card');
  }

  const LEVERS = [
    ['water', 'Water ration', [[0, 'Normal'], [1, 'Washing cut'], [2, 'Strict']], 'Cuts stretch the cistern and cost trust every day.'],
    ['food', 'Food ration', [[0, 'Full'], [1, '90%'], [2, '80%']], 'Each day on cut rations saves food, so the food date creeps later. Costs trust every day.'],
    ['quarters', 'Light in quarters', [[1, 'Normal'], [0, 'Dimmed']], 'Frees power and slows the ice melting.'],
    ['workshop', 'Bench power', [[0, 'Off'], [1, 'Normal'], [2, 'Priority']], 'Priority makes the new wheel faster; it also uses power and ice.'],
    ['farmPriority', 'Grow lights', [[1, 'All spare'], [0, 'Half']], 'Light grows food.']
  ];
  const ORDERS = [
    ['shift', 'Shifts', [['normal', 'Normal'], ['long', 'Long']], 'Long: work goes half as fast again; fatigue, injuries and grievance rise. Good for a squeeze, bad as a habit.'],
    ['rota', 'Heavy work goes to', [['idle', 'Whoever is idle'], ['named', 'A rota of all']], 'Giving it to the idle falls on the unrecorded.'],
    ['autoRest', 'Tired technicians', [[true, 'Rest by themselves'], [false, 'Keep working']], ''],
    ['delegate', 'Fault isolation', [[false, 'By people'], [true, 'Delegated to CUSTODE']], 'Repairs go faster; some people resent it.']
  ];
  function openCouncil() {
    if (modal === 'event' || s.over) return;
    const draft = {};
    for (const l of LEVERS) draft[l[0]] = s.policy[l[0]];
    const paint = () => {
      const at = modal === 'council' ? $('card').scrollTop : 0;          // a lever lower down must not throw the table back to the top
      const card = openModal('council', true);
      const head = el('div', 'chead', '<h2>The council table</h2>');
      const x = el('button', '', 'Close'); x.onclick = () => { closeModal(); Sound.play('click'); $('pausebadge').hidden = false; Lesson.note('councilClosed'); };
      head.append(x);
      const f = Sim.forecastVote(s, draft), changed = LEVERS.some(l => draft[l[0]] !== s.policy[l[0]]);
      const voters = el('div', 'voters');
      for (const [g, [name, who]] of Object.entries(GROUPS)) {
        const box = el('div', 'group'), c = faceCanvas(216, 'g');
        const n = V.groups[g], can = g !== 'unrecorded' || s.roll, yes = can ? Math.round(f.by[g]) : 0;
        let hands = '';
        for (let i = 0; i < n; i++) hands += `<i class="${!can ? 'nv' : s.powers > 0 || i < yes ? 'y' : ''}"></i>`;
        const mood = s.trust[g] >= 55 ? 'with you' : s.trust[g] >= 40 ? 'watching' : s.trust[g] >= 25 ? 'resentful' : 'against you';
        box.append(c, el('div', '', `<b>${name} (${n})</b><small>${mood}${can ? '' : ', no vote'}</small><div class="hands">${hands}</div>`));
        box.dataset.tip = `Trust ${Math.round(s.trust[g])} of 100. Voice: ${T.who[who]}.`;
        faceOn(c, who, moodOf(s.trust[g]));
        voters.append(box);
      }
      const lever = (def, value, current, onpick) => {
        const [key, label, opts, tip] = def;
        const d = el('div', 'lever', `<small>${label}</small>`);
        if (tip) d.dataset.tip = tip;
        const seg = el('div', 'seg');
        for (const [v, name] of opts) {
          const b = el('button', (value === v ? 'on ' : '') + (current === v ? 'now' : ''), name);
          b.onclick = () => { Sound.play('click'); onpick(key, v); };
          seg.append(b);
        }
        d.append(seg); return d;
      };
      const levers = el('div', 'levers');
      for (const l of LEVERS) levers.append(lever(l, draft[l[0]], s.policy[l[0]], (k, v) => { draft[k] = v; paint(); }));
      const own = el('div', 'levers');
      for (const o of ORDERS) own.append(lever(o, s.policy[o[0]], null, (k, v) => { Sim.order(s, k, v); paint(); hud(); }));
      const foot = el('div', 'cfoot');
      const wait = s.voteWait > 0 && s.powers <= 0;
      const days = n => n === 1 ? 'another day' : `${n} days`;
      const status = s.powers > 0 ? `Emergency powers: your word is enough for ${s.powers === 1 ? 'one more day' : s.powers + ' more days'}.` : wait ? `The council will not sit again for ${days(s.voteWait)}.` :
        changed ? `If you put it now: <b style="color:${f.pass ? '#9fe08a' : '#ff8a7a'}">${f.yes} of ${f.n} for</b>` : `Change a lever to put it to a vote. Shares are ${s.policy.rule === 'need' ? 'by need' : 'equal'}.`;
      const go = el('button', 'primary big', 'Call the vote');
      go.disabled = !changed || wait;
      go.onclick = () => {
        const r = Sim.propose(s, draft);
        if (!r) return;
        Sound.play('gavel'); setTimeout(() => Sound.play(r.pass ? 'good' : 'no'), 380);
        news(); hud(); save();
        if (r.pass) toast('The order changes.', 'good');
        else for (const l of LEVERS) draft[l[0]] = s.policy[l[0]];
        paint();
      };
      foot.append(el('span', '', status), go);
      card.style.animation = 'none';
      card.append(head, voters, el('div', 'section', 'BY VOTE'), levers, el('div', 'section', 'YOUR STANDING ORDERS, NO VOTE'), own, foot);
      card.scrollTop = at;
    };
    $('card').style.animation = '';
    paint(); Sound.play('card');
    Lesson.note('councilOpen');
  }

  function openMenu() {
    if (modal === 'event') return;
    const card = openModal('menu');
    const m = el('div', 'menu', '<h2>Paused</h2><p>Space: pause or play; 1, 2, 3: speed; C: council; N: to do; M: sound; Esc: close. Click a technician, then a room; or drag them there. The +/&minus; in a room moves other adults.</p><p>View: wheel to zoom, drag the rock to move, double-click a room to look closer, H for the whole refuge, Q for picture quality.</p>');
    const b = (label, cls, fn) => { const x = el('button', 'big ' + cls, label); x.onclick = fn; m.append(x); };
    if (window.Mobile.touch) for (const p of m.querySelectorAll('p')) p.innerHTML = p.previousElementSibling.tagName === 'H2' ? 'Tap a technician, then a room, or drag them there. The +/&minus; in a room moves other adults.' : 'View: pinch to zoom, drag the rock to move, double-tap a room to look closer.';
    b('Back to the refuge', 'primary', () => { closeModal(); $('pausebadge').hidden = false; });
    b('How to play', '', () => Shell.howto());
    b('Settings', '', () => Shell.settings());
    b('Save and leave', '', e => { if (!save()) { e.currentTarget.textContent = 'This browser will not let the game save'; return Sound.play('no'); } Shell.wipe(toTitle); });
    let sure = false;
    b('Abandon this run', '', e => { if (!sure) { sure = true; e.currentTarget.textContent = window.Mobile.touch ? 'Tap again to lose this run' : 'Click again to lose this run'; return Sound.play('no'); } store.del(); s.over = 'abandoned'; Shell.wipe(toTitle); });
    card.append(m);
  }

  /* ---------- CUSTODE ---------- */
  const QUESTIONS = [
    ['How long is the water?', () => { const f = Sim.forecast(s); return f.waterDays === Infinity ? 'The plant returns water. The cistern is filling.' : `At today's draw the cistern is empty in about ${Math.floor(f.waterDays)} days, near day ${Math.floor(s.day + f.waterDays)}. ` + (isFinite(f.plantEta) ? `At today's pace the new wheel is fitted about day ${Math.round(f.plantEta)}, later if it fails its test.` : 'Nobody is working on the water plant.'); }],
    ['How long is the ice?', () => s.sinkBack ? 'The outside heat sink is in service.' : s.tripped ? 'The ice is spent and the units have tripped. They cannot run again until the coolers are out.' : !s.restarted ? `The units are down, so little heat reaches the ice. It stands at ${Math.round(100 * s.ice / V.iceKwDays)}%. Once they run it melts fast.` : `About ${Math.floor(Sim.forecast(s).iceDays)} days at this load. Dimming the quarters or the bench lengthens it.`],
    ['How is the air?', () => { const ad = Sim.forecast(s).airDays; return `Carbon dioxide ${s.co2.toFixed(1)} mmHg. ${s.kw <= 0 && s.day > 0 ? 'Nothing is treating the air: there is no power.' : (!s.restarted || s.tripped ? 'On battery only the chemical stock cleans it.' : s.faults.some(f => f.kind === 'air') ? 'A treatment train is down.' : 'The trains I can see are working.') + (ad === Infinity ? ' The chemical stock is not being drawn.' : ` At this draw the chemical stock lasts about ${Math.floor(ad)} days.`)}`; }],
    ['When does the food end?', () => `At today's farm output and full count, in year ${(Sim.forecast(s).foodDay / 365.25).toFixed(1)}. That assumes nothing spoils, which I cannot promise.`],
    ['What can you not see?', () => s.fired.hoard ? T.custode.blindDrain : T.custode.blind],
    ['What should I do?', () => T.custode.noAdvice]
  ];
  $('custode').onclick = () => {
    const box = $('askbox');
    box.hidden = !box.hidden;
    Sound.play('custode');
    if (!box.hidden) { select(null); showHeard(); }
  };
  $('askbox').querySelector('header button').onclick = () => { Sound.play('click'); $('askbox').hidden = true; };
  QUESTIONS.forEach(([q, fn]) => {
    const b = el('button', '', q);
    b.onclick = () => { say(fn()); Sound.play('custode'); Lesson.note('asked'); };                // the answer appears above, in full
    $('askbox').append(b);
  });

  if (window.Mobile.phone) $('controls').append($('todobtn'), $('custode'));
  if (window.Mobile.touch) {
    const label = document.querySelector('#custode small'); if (label) label.textContent = label.textContent.replace(/click/i, 'tap');
  }

  /* ---------- tutorial (the lesson itself is tutorial.js) ---------- */
  function followTrades() {
    const restart = s.scenario === 'series' ? 'maintain' : 'inspect';         // with the series timings nothing hurries the restart
    const plan = { w1: 'plant', w2: 'plant', w3: 'plant', p1: restart, p2: restart, p3: 'maintain', a1: 'coolers', a2: 'coolers', a3: 'maintain' };
    for (const t of s.techs) if (t.job === 'rest' && plan[t.id]) { Sim.assign(s, t.id, plan[t.id]); ordered[t.id] = { at: clock, arrived: false }; }
    if (!s.hands.shop) Sim.setHands(s, 'shop', 6);
    if (!s.hands.care) Sim.setHands(s, 'care', 4);
    Sound.play('send'); hud();
  }
  const DOCK = 196;                         // least height of the lesson when it lies along the bottom (style.css, --dock)
  const TODO_DOCK = 220;                    // least height of the To do list when it lies along the bottom (style.css, --tododock)
  const uiUnit = () => Math.max(1, Math.min(3, Math.min(window.innerWidth * 0.00078, window.innerHeight * 0.0014)));
  function insets() {
    const coaching = document.body.classList.contains('coaching');
    if (window.Mobile.phone) { S3.inset = 0; S3.insetR = Notices.open || (coaching && !$('coach').classList.contains('mini')) ? 244 : 0; S3.insetB = coaching && !Notices.open && $('coach').classList.contains('mini') ? Math.max(50, $('coach').offsetHeight + 4) : 0; }          // both columns are on the right there
    else deskPanels(coaching);
  }
  /* Only one panel takes room from the refuge at a time: while the To do list is open the lesson steps aside,
     and comes back when it is closed. The lesson stands at the left, or lies along the bottom if that leaves
     the refuge bigger (a narrow or tall window). */
  function deskPanels(coaching) {
    const u = uiUnit(), r = $('stage').getBoundingClientRect(), aside = coaching && Notices.open;
    let L = 0, B = 0, dock = false;
    if (coaching && !aside && r.height) {
      const shape = 33 / 16.8, tall = r.height - 52 * u;                    // the refuge's width over height, as stage3d frames it
      const beside = Math.min(r.width - 308 * u, tall * shape), under = Math.min(r.width, (tall - DOCK * u) * shape);
      dock = under > beside;
      if (dock) {                                                           // along the bottom it also takes whatever height the refuge cannot use
        B = Math.max(DOCK * u, Math.min(320 * u, tall - r.width / shape));
        document.documentElement.style.setProperty('--dock', B + 'px');
      } else L = 308 * u;
    }
    // the To do list likewise stands at the right, or lies along the bottom when a column would leave the refuge a strip
    let R = 0, todoDock = false;
    if (Notices.open && r.height) {
      const shape = 33 / 16.8, tall = r.height - 52 * u;
      const beside = Math.min(r.width - 300 * u, tall * shape), under = Math.min(r.width, (tall - TODO_DOCK * u) * shape);
      todoDock = under > beside;
      if (todoDock) {
        B = Math.max(TODO_DOCK * u, Math.min(360 * u, tall - r.width / shape));
        document.documentElement.style.setProperty('--tododock', B + 'px');
        document.documentElement.style.setProperty('--stagefoot', Math.max(0, window.innerHeight - r.bottom) + 'px');
      } else R = 300 * u;
    }
    document.body.classList.toggle('dock', dock);
    document.body.classList.toggle('aside', aside);
    document.body.classList.toggle('tododock', todoDock);
    S3.inset = L; S3.insetR = R; S3.insetB = B;
    fitCard();
  }
  function sides() {
    if (!use3d) { if (screen === 'game') resize(); return; }          // the flat drawing makes room the same way
    if (!(S3 && S3.ready)) return;
    insets();
    if (screen === 'game') S3.home();
  }
  window.Notices.init({
    state: () => s, screen: () => screen, heard: () => heard, rested: id => sentToRest(tech(id)),
    send: (id, where) => send(id, where), hand: (key, d) => hand(key, d),
    rounds: ids => { for (const id of ids) { Sim.assign(s, id, 'maintain'); ordered[id] = { at: clock, arrived: false }; } Sound.play('send'); hud(); },
    select: id => { Notices.show(false); select(id); }, council: () => { if (!modal) openCouncil(); },
    // the flat drawing cannot move closer: say what the room is instead of doing nothing
    show: id => { if (use3d) { if (S3.focused !== id) S3.focus(id); } else toast(`${A.byId[id].name}: ${roomInfo(id)}`, ''); Sound.play('click'); },
    sound: name => Sound.play(name), layout: () => sides(), opened: () => Lesson.note('todo')
  });
  window.Lesson.init({
    tut: () => tut, set: t => { tut = t; },
    context: () => ({ s, selected, speed, modal, screen, pause, rounds: ids => { for (const id of ids) { Sim.assign(s, id, 'maintain'); ordered[id] = { at: clock, arrived: false }; } hud(); } }),
    sound: name => Sound.play(name), save: () => save(),
    layout: () => sides(),
    // skipping before the orders are all given fills in the rest, without undoing what the player set
    skip: early => { if (early) { followTrades(); if (!s.sinkBack && s.hands.winch < 6) Sim.setHands(s, 'winch', 6); } tut = null; hud(); save(); }
  });

  /* ---------- ending ---------- */
  let endKind = null, endShot = null;
  const dropEnd = () => { if (endShot) endShot.dispose(); endShot = null; };
  function paintEnd() {
    const art = $('endart'), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(art.clientWidth * dpr), h = Math.round(art.clientHeight * dpr);
    if (!w || !h) return;
    if (art.width !== w || art.height !== h) { art.width = w; art.height = h; }
    endShot.draw(art, clock);
  }
  /* after the run, what would have helped: plain statements of the game's own rules */
  function hintFor(end) {
    const p = s.plant.stage, c = Sim.checks(s);
    // what this run actually left undone, read from its state; the general advice only when nothing stands out
    // what actually held the food date back, in this run
    const food = 'the food date (' + (!s.sinkBack ? 'get the coolers out so the grow bay can be lit' : s.bay < 1 ? 'repair the grow bay with an air technician, and keep it crewed' :
      s.hands.farm < 4 ? 'crew the grow bay' : 'light and crew the grow bay sooner, or cut the food ration for a while') + ')';
    const short = [s.leak > 0 && 'the cistern was still leaking into the old workings (sending people to look stops it)',
      s.policy.water === 0 && 'water was never rationed', s.policy.workshop < 2 && 'the bench never had priority power',
      s.hands.shop < 4 && 'the bench was short of hands', s.techs.filter(t => t.skill === 'water' && t.job === 'plant').length < 3 && 'not all three fitters were on the wheel'].filter(Boolean);
    const water = p === 'unknown' ? 'Nobody found the fault. Send a water fitter to the Recovery plant in the first days.' :
      'The new wheel was not fitted in time. ' + (short.length ? 'This time ' + short.slice(0, 3).join(', ') + '.' : 'Keep all three fitters on it, crew the bench, give the bench priority power, and ration water early.');
    return {
      water,
      heat: s.sinkBack || s.faults.some(f => f.kind === 'pump' || f.kind === 'chiller') ? 'A cooling fault was left too long. Send someone to a broken pump or chiller at once, and keep people on rounds.' : 'The coolers never got out. Put air technicians and winch hands on them from the first day.',
      air: s.faults.some(f => f.kind === 'air') ? 'The chemical stock ran out with the air plant failing. Repair air faults at once and keep the grow bay lit.' :
        `The chemical stock ran out. It covers the ${V.people - V.airRating} people over the air plant's rating until a lit, crewed grow bay does; repair air faults at once.`,
      flood: s.restarted ? 'The ice ran out before the coolers were out, the units tripped, and the battery emptied. Put air technicians and winch hands on the coolers from the first day.' :
        s.scenario === 'series' ? 'The battery ran out before the units came back. Keep the bench off the battery until the restart.' :
        'The battery ran out before the units came back. Get electricians to il Nocciolo early, and keep the bench off the battery.',
      removed: 'Trust drains every day under rations, long shifts and a list that leaves people off it. Ease them, and crew the care corner.',
      thin: 'Short of: ' + [!c.plant && 'the water plant', !c.food && food, !c.skill && 'an apprentice (use Teach)'].filter(Boolean).join(', ') + '.',
      // which test of "One people" failed (Sim.checks): the roll, overall support, or one group's trust
      divided: (!s.roll ? 'The eight were never put on the roll. ' : '') +
        (['vetted', 'staff', 'unrecorded'].filter(g => s.trust[g] < 35).map(g => `The ${g} ended at ${Math.round(s.trust[g])} trust, under 35. `).join('') +
        (s.support < 45 ? `Support ended at ${Math.round(s.support)}, under 45. ` : '') +
        (s.plant.stage === 'done' && s.policy.water > 0 ? 'Water was still rationed after the plant ran. ' : '') +
        ([!c.food && 'the food date', !c.skill && 'an apprentice'].filter(Boolean).length ? 'Also short of: ' + [!c.food && food, !c.skill && 'an apprentice (use Teach)'].filter(Boolean).join(', ') + '.' : '')).trim(),
      held: ''
    }[end] || '';
  }
  /* the flat ending picture, drawn at its box's own size so that nothing is stretched or cut off */
  function paintFlatEnd() {
    const art = $('endart'), dpr = Math.min(2, window.devicePixelRatio || 1), w = art.clientWidth, h = art.clientHeight;
    if (!w || !h) return;
    if (art.width !== Math.round(w * dpr) || art.height !== Math.round(h * dpr)) { art.width = Math.round(w * dpr); art.height = Math.round(h * dpr); }
    const k = h / 200, c = art.getContext('2d'); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); A.ending(c, endKind, w / k, 200, clock);
  }
  function finish() {
    pause(); closeModal(); store.del(); endKind = s.over; show('end');
    const [title, textv] = T.endings[s.over], won = ['held', 'thin', 'divided'].includes(s.over);
    $('endday').textContent = won ? 'ONE YEAR' : 'DAY ' + s.day;
    $('endtitle').textContent = title;
    $('endtext').textContent = textv;
    $('endhint').textContent = hintFor(s.over);
    const c = Sim.checks(s);
    // a run that ended early met no food date: the figure is only where it was heading
    $('endgoals').innerHTML = [[c.plant, 'Water renews' + (s.flags.plantDay ? ` (day ${s.flags.plantDay})` : '')], [won && c.food, `Food past year ${(V.foodTargetDays / 365.25).toFixed(0)} (${won ? '' : 'heading for '}year ${(c.foodDays / 365.25).toFixed(1)})`], [c.people, 'One people'], [c.skill, 'A new skill holder']]
      .map(([ok, t]) => `<span class="goal ${ok ? 'on' : ''}">${t}</span>`).join('');
    // once only: a run is written down the first time its ending is shown
    if (!s.scored) s.scored = window.Runs.add({ day: s.day, over: s.over, goals: [!!c.plant, !!(won && c.food), !!c.people, !!c.skill], rock: String(s.seed).replace(/^sotto-/, ''), series: s.scenario === 'series' });
    const n = s.scored;
    $('endscore').innerHTML = `Score <b>${n.score}</b>` + (n.first ? ': your first run on record.' : n.record ? ': your best so far.' : `. Your best is ${n.best}.`);

    const marks = s.log.filter(l => ['restart', 'sink', 'diagnosed', 'plant', 'trip', 'gap', 'confidence', 'dry', 'newholder', 'fault'].includes(l.code));
    $('timeline').innerHTML = '<div class="axis"></div>' + marks.map(l => {
      const kind = ['restart', 'sink', 'plant', 'newholder', 'diagnosed'].includes(l.code) ? 'good' : l.code === 'fault' ? '' : 'bad';
      return `<i class="dot ${kind}" style="left:${100 * l.day / V.days}%" data-tip="Day ${l.day}: ${esc(logText(l))}"></i>`;
    }).join('') + '<span style="left:0">T0</span><span style="right:0">day 365</span>';

    const people = $('endpeople'); people.innerHTML = '';
    const add = (who, name, line, mood, flags) => {
      const d = el('div', 'who'), cv = faceCanvas(192);
      d.append(cv, el('div', '', `<b>${esc(name)}</b><p>${esc(line)}</p>`));
      faceOn(cv, who, mood, flags); people.append(d);
    };
    for (const t of s.techs) {
      const bits = [];
      if (!won && s.over !== 'removed') bits.push(t.out > 0 ? 'Was hurt or ill at the end' : t.resting ? 'Was resting, worn out, at the end' : t.job === 'rest' ? 'Was in the bunks at the end' :
        `Was ${{ maintain: 'on rounds', inspect: 'at the reactors', coolers: 'on the coolers', plant: 'on the water plant', grid: 'on the switchgear', bay: 'repairing the grow bay', teach: 'teaching' }[t.job]} at the end`);
      if (t.taught > 20) bits.push(s.newHolders.includes(t.skill) ? 'Left an apprentice who knows the work' : 'Began teaching; not finished');
      const did = t.did || {};
      const deeds = [did.plant > 15 && (s.plant.stage === 'done' ? 'Made the water run again' : 'Worked on the pump wheel'), did.grid > 15 && s.gridDone && 'Mended the switchgear',
        did.bay > 10 && s.bay >= 1 && 'Repaired the grow bay', did.coolers >= 5 && s.sinkBack && 'Hauled the coolers out', did.inspect >= 2 && s.restarted && 'Helped bring the reactors back'].filter(Boolean);
      bits.push(...deeds.slice(0, t.taught > 20 ? 1 : 2));
      if (t.hurt) bits.push(`Lost ${t.hurt} days to injury or illness`);
      if (t.fixed) bits.push(`Cleared ${t.fixed} fault${t.fixed > 1 ? 's' : ''}`);
      if (!bits.length && did.maintain > s.day * 0.5) bits.push('Walked the rounds most of the time');
      if (!bits.length && !t.hurt && t.worked > s.day * 0.8) bits.push('Hardly stopped');
      if (!bits.length) bits.push(t.worked < s.day * 0.3 ? 'Spent most of the time off the lists' : 'Did the work and came through it whole');
      add(t.id, t.name, bits.slice(0, 2).join('. ') + '.', won ? (t.fatigue > 60 ? 0 : 1) : -1, { tired: t.fatigue > 50, hurt: t.out > 0 });
    }
    const said = x => x >= 55 ? 'Stands with the keyholder.' : x >= 40 ? 'Keeps a careful distance.' : x >= 25 ? 'Remembers every cut.' : 'Wants someone else at the table.';
    add('nino', 'The unrecorded', (s.roll ? 'On the roll, with a vote. ' : 'Still not on any list. ') + said(s.trust.unrecorded), moodOf(s.trust.unrecorded));
    add('vetted', 'The vetted', said(s.trust.vetted) + (s.flags.chose_door === 2 ? ' The door was never spoken of.' : ''), moodOf(s.trust.vetted));
    add('bruno', 'The staff', said(s.trust.staff) + (s.flags.chose_door === 0 ? ' One of them gave up a post and keys.' : ''), moodOf(s.trust.staff));
    dropEnd();
    const art = $('endart'), live = !!(use3d && window.Cards3D && window.Cards3D.ready && window.Assets.castHere());
    art.width = 900; art.height = 200;
    if (live) try {
      const [picture, who] = { held: ['candle', 'cook'], thin: ['candle', 'cook'], divided: ['door', 'nino'], water: ['drain', 'teresa'], air: ['cough', 'volunteer'], heat: ['fire', 'teresa'], flood: ['drain', 'bruno'], removed: ['gavel', 'vetted'] }[endKind];
      endShot = window.Cards3D.scene(picture, who, won ? 0 : -1);
    } catch (e) { console.warn('ending scene failed', e); }
    if (!endShot) paintFlatEnd();
    $('end').scrollTop = 0;
    Sound.ambient(0); Sound.play('end'); Sound.music(won ? 'won' : 'lost');
  }

  /* ---------- pointer ---------- */
  const cv = $('scene');
  function resize() {
    if (use3d) { if (cv.width !== 2) { cv.width = cv.height = 2; } if (S3.ready) insets(); return S3.resize(); }   // the side columns change width with the window
    const r = $('stage').getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    // the drawing keeps clear of the lesson and the To do list as the 3D view does (it lay half under the lesson)
    if (S3 && screen === 'game') insets();
    const L = S3 && screen === 'game' ? S3.inset || 0 : 0, R = S3 && screen === 'game' ? S3.insetR || 0 : 0, B = S3 && screen === 'game' ? S3.insetB || 0 : 0;
    const fw = Math.max(160, r.width - L - R), fh = Math.max(120, r.height - B);
    // fill the window; a little stretch is better than bars of empty rock
    const kx = fw / A.W, ky = fh / A.H, k = Math.min(kx, ky);
    const sx = Math.min(kx, k * 1.14), sy = Math.min(ky, k * 1.14);
    view = { sx, sy, dx: L + (fw - A.W * sx) / 2, dy: (fh - A.H * sy) / 2, dpr, w: r.width, h: r.height };
  }
  let resizeWait = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeWait); resizeWait = setTimeout(() => { if (screen === 'game' || use3d) resize(); }, 120); });
  const toWorld = e => { if (use3d) return S3.toWorld(e); const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - view.dx) / view.sx, y: (e.clientY - r.top - view.dy) / view.sy }; };
  const inBox = (p, h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h;
  const roomAt = p => A.ROOMS.find(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  function agentAt(p, e) {
    if (use3d) return S3.agentAt(e, agents);
    let best = null, d = 1e9;
    for (const a of agents) {
      const q = Math.hypot(p.x - a.x, p.y - (a.y - 14)) - (a.role === 'tech' ? 5 : 0);
      if (Math.abs(p.x - a.x) < 13 && p.y < a.y + 4 && p.y > a.y - 38 && q < d) { best = a; d = q; }
    }
    return best;
  }

  let down = null, spread = 0;
  const fingers = new Map();
  const apart = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  const lift = e => { fingers.delete(e.pointerId); if (fingers.size < 2) spread = 0; };
  /* a drag broken off (a second finger, a system gesture): the technician stays picked, so their card comes back */
  const dropDrag = () => { const was = drag; down = null; drag = null; if (was && selected) inspectCard(); };
  cv.addEventListener('pointercancel', e => { lift(e); dropDrag(); });
  cv.addEventListener('pointerdown', e => {
    if (!s || modal) return;
    if (e.pointerType === 'touch') {
      if (e.isPrimary) fingers.clear();
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 2) { dropDrag(); clearTimeout(clickTimer); spread = apart().d; return; }       // a pinch, not an order
    }
    Sound.init();
    const p = toWorld(e), hit = hits.find(h => h.type === 'hand' && inBox(p, h));
    $('askbox').hidden = true; if (e.pointerType === 'touch') $('tip').hidden = true;
    if (hit) return hand(hit.key, hit.d);
    const a = agentAt(p, e);
    clearTimeout(clickTimer);
    down = { p, agent: a && a.role === 'tech' ? a : null, cx: e.clientX, cy: e.clientY, lx: e.clientX, ly: e.clientY };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!s || screen !== 'game') return;
    if (e.pointerType === 'touch' && !down) return;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const two = apart(); if (use3d && spread) S3.zoom((spread - two.d) * 3, two.x, two.y); spread = two.d; return; }
    const p = toWorld(e), room = roomAt(p);
    hover = room ? room.id : null;
    if (use3d && down && !down.agent && (down.pan || Math.hypot(e.clientX - down.cx, e.clientY - down.cy) > (e.pointerType === 'touch' ? 14 : 6))) {      // drag the rock to move the view
      down.pan = true; S3.pan(e.clientX - down.lx, e.clientY - down.ly); down.lx = e.clientX; down.ly = e.clientY;
      cv.style.cursor = 'grabbing'; $('tip').hidden = true; return;
    }
    if (down && down.agent && (use3d ? Math.hypot(e.clientX - down.cx, e.clientY - down.cy) : Math.hypot(p.x - down.p.x, p.y - down.p.y)) > (e.pointerType === 'touch' ? 16 : 8)) {
      if (!drag) { if (selected !== down.agent.id) select(down.agent.id); $('inspect').hidden = true; }
      drag = { agent: down.agent, x: p.x, y: p.y };
    }
    if (e.pointerType !== 'touch') canvasTip(e, p, room); else $('tip').hidden = true;
  });
  cv.addEventListener('pointerup', e => {
    lift(e);
    if (!down) return;
    const p = toWorld(e), room = roomAt(p), was = down; down = null;
    if (was.pan) { cv.style.cursor = 'default'; return; }
    if (drag) { const id = drag.agent.id; drag = null; if (room) send(id, room.id); else select(null); return; }
    const fault = hits.find(h => h.type === 'fault' && inBox(p, h));
    if (fault && !selected) return callFault(fault.kind);
    const a = agentAt(p, e);
    // with someone picked, a click is an order for them, whoever happens to be standing there
    if (selected && room) return a && a.id === selected ? select(null) : send(selected, room.id);
    if (a && a.role === 'tech') return select(a.id);
    if (was.agent) return;
    if (!room) return select(null);
    const where = { clientX: e.clientX, clientY: e.clientY };
    const act = () => {
      if (modal) return;
      if (['council', 'command', 'mess'].includes(room.id)) return openCouncil();
      if (room.id === 'core') return $('custode').onclick();
      if (a) { Sound.play('click'); return toast('One of the others. Use the +/− in a work room to move hands.', ''); }
      Sound.play('click');
      if (window.Mobile.touch) return showTip(roomInfo(room.id), where);            // stays up until the next touch
      toast(roomInfo(room.id), '');
    };
    if (use3d) clickTimer = setTimeout(act, 240); else act();      // leaves time for a double-click to mean "look closer"
  });
  /* the "!" badge calls the best free technician */
  function callFault(kind) {
    if (selected) return send(selected, A.FAULT_ROOM[kind]);              // the one you picked, if you picked one
    const best = s.techs.filter(t => !t.out && !t.resting).sort((a, b) => score(b, kind) - score(a, kind))[0];
    if (best) return send(best.id, A.FAULT_ROOM[kind]);
    Sound.play('no'); toast('Nobody is fit to go.', 'bad');
  }
  cv.addEventListener('dblclick', e => {
    if (!use3d || !s || modal || selected) return;
    clearTimeout(clickTimer);
    const room = roomAt(toWorld(e));
    if (room) S3.focus(room.id); else S3.home();
    Sound.play('click');
  });
  cv.addEventListener('wheel', e => {
    if (!use3d || !s || modal) return;
    e.preventDefault();
    S3.zoom(e.deltaY * (e.deltaMode === 1 ? 30 : 1), e.clientX, e.clientY);
  }, { passive: false });
  const score = (t, kind) => (V.faultSkill[kind] === t.skill ? 10 : 0) + (t.job === 'maintain' ? 3 : t.job === 'rest' ? 2 : 0) - t.fatigue / 100;
  // a finger lifting also "leaves": that must not take away the note its tap has just put up
  cv.addEventListener('pointerleave', e => { hover = null; if (e.pointerType !== 'touch') $('tip').hidden = true; });

  function roomInfo(id) {
    const info = {
      door: 'The great door. It opens only with the keyholder and CUSTODE both, and not this year.',
      airlock: 'Airlock and decontamination.',
      winch: s.sinkBack ? 'The coolers are out. The winch is still.' : 'Haul the surface coolers out from here: technicians and hands.',
      store: `Long store. At today's rate it lasts to year ${(Sim.forecast(s).foodDay / 365.25).toFixed(1)}.`,
      core: 'CUSTODE. Three nodes vote; two must agree.',
      school: 'Send a technician here to train an apprentice. A skill that lives in few people can be lost.',
      care: 'Care corner. Crew it and people hold together.',
      resA: 'Residential A. Technicians sent here rest.', resA2: 'Residential A. Technicians sent here rest.', resB: 'Residential B, converted bunks.',
      grow: `Grow bay at ${Math.round(100 * s.farm)}%${farmWhy() ? ': ' + farmWhy() : ''}. It needs power, the heat sink and hands.`,
      algae: 'Algae, fish and rabbits.',
      ice: `Ice store, ${Math.round(100 * s.ice / V.iceKwDays)}% frozen.`,
      reactor: s.tripped ? (s.sinkBack ? 'The units tripped. With the coolers out they are starting again.' : 'The units tripped when the ice ran out. They cannot run again until the coolers are out.') :
        s.restarted ? 'The reactor units. Water fitters on rounds, anywhere, keep the cooling pumps healthy.' : s.scenario === 'series' ? `The units are shut down. In the series timings they return on day ${s.restartBy}, whatever is done.` : 'The units are shut down. Electricians can bring the restart closer.',
      grid: s.gridDone ? 'Switchgear, repaired.' : 'The grid is damaged: not all the rated power gets through.',
      bench: 'The bench. Parts are made here.', pump: s.plant.stage === 'done' ? 'The recovery plant is running.' : 'The recovery plant is broken.',
      cistern: `The cistern: ${Math.round(s.cistern / 1000)} m³.`, air: `Air plant. ${Math.floor(s.chem)} days of chemical stock beside it.`
    };
    return info[id] || A.byId[id].name;
  }
  function canvasTip(e, p, room) {
    const tipHit = hits.find(h => h.type === 'tip' && inBox(p, h)), fault = hits.find(h => h.type === 'fault' && inBox(p, h)), a = agentAt(p, e);
    let t = '';
    if (fault) { const f = s.faults.find(q => q.kind === fault.kind); t = f ? `Fault: ${T.faults[f.kind]}\nAbout ${Math.ceil(f.left)} technician-days (${T.skills[V.faultSkill[f.kind]]} is fastest).\nClick to send the best one.` : ''; }
    else if (tipHit) t = tipHit.tip;
    else if (a && a.role === 'tech') { const q = tech(a.id); t = `${q.name}, ${T.skills[q.skill]}: ${q.out ? 'hurt' : q.resting ? 'resting' : JOB[q.job]}`; }
    else if (room && !selected) t = roomInfo(room.id);
    cv.style.cursor = fault || (a && a.role === 'tech') || (selected && room) || hits.some(h => h.type === 'hand' && inBox(p, h)) ? 'pointer' : 'default';
    showTip(t, e);
  }
  function showTip(t, e) {
    const tip = $('tip');
    tip.hidden = !t;
    if (!t) return;
    tip.textContent = t;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(4, Math.min(window.innerWidth - w - (window.Mobile.phone ? $('controls').offsetWidth + 4 : 8), e.clientX + 16)) + 'px';   // on phones, clear of the controls
    tip.style.top = (e.clientY + h + 24 > window.innerHeight ? e.clientY - h - 12 : e.clientY + 18) + 'px';
  }
  document.addEventListener('pointermove', e => {
    if (e.target === cv || e.pointerType === 'touch') return;
    const t = e.target.closest && e.target.closest('[data-tip]');
    showTip(t ? t.dataset.tip : '', e);
  });
  // a press always clears the tip: the panel it described may be about to change under it (it showed on over a new card)
  document.addEventListener('pointerdown', e => { if (e.target !== cv) $('tip').hidden = true; }, true);
  document.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch' || e.target === cv) return;
    const t = e.target.closest && e.target.closest('[data-tip]');
    showTip(t && !t.closest('button') && !(window.Mobile.touch && t.matches('button')) ? t.dataset.tip : '', e);
  });

  /* ---------- buttons and keys ---------- */
  document.addEventListener('keydown', e => { if (e.key === 'Tab') { tabbed = true; document.body.classList.add('keys'); } }, true);
  document.addEventListener('pointerdown', () => { tabbed = false; document.body.classList.remove('keys'); }, true);
  // what a mouse reads by resting on a thing, the keyboard reads by landing on it
  document.addEventListener('focusin', e => {
    if (!tabbed || !e.target.dataset || !e.target.dataset.tip) return;
    const r = e.target.getBoundingClientRect(); showTip(e.target.dataset.tip, { clientX: r.left, clientY: r.bottom });
  });
  document.addEventListener('focusout', () => { if (tabbed) $('tip').hidden = true; });
  document.querySelectorAll('[data-speed]').forEach(b => { b.onclick = () => { if (modal) return; const n = Number(b.dataset.speed); if (n) resumeSpeed = n; Sound.play('click'); setSpeed(n); }; });
  $('councilbtn').onclick = openCouncil;
  for (const b of $('gfx').querySelectorAll('button')) b.onclick = () => pickQuality(b.dataset.q);
  $('menubtn').onclick = openMenu;
  const muteLook = () => { $('mute').classList.toggle('off', Sound.isMuted()); };
  $('mute').onclick = () => { Sound.init(); Sound.toggle(); muteLook(); Sound.play('click'); };
  muteLook();
  $('new').onclick = () => {
    Sound.init(); Sound.play('good');
    const seed = 'sotto-' + Math.floor(Math.random() * 9000 + 1000);
    const lesson = $('tut').checked, scenario = $('series').checked ? 'series' : 'ranges';
    Shell.wipe(() => {
      start(Sim.newGame(seed, scenario), lesson ? { step: Lesson.first, flags: {} } : null);
      if (!lesson) { followTrades(); Sim.setHands(s, 'winch', 6); hud(); }
    });
  };
  $('resume').onclick = () => {
    Sound.init();
    Shell.wipe(() => { try { const d = JSON.parse(store.get()); start(Sim.load(d.sim), d.tut, d.posts); } catch (e) { store.del(); toTitle(); } });
  };
  /* closing the page must not lose orders given since the last save */
  const keep = () => { if (screen === 'game' && s && !s.over) save(); };
  window.addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  $('again').onclick = () => { Sound.play('click'); Shell.wipe(toTitle); };
  $('replay').onclick = () => { Sound.play('good'); start(Sim.newGame(s.seed, s.scenario), null); followTrades(); Sim.setHands(s, 'winch', 6); hud(); };
  window.addEventListener('keydown', e => {
    if (screen !== 'game' || e.metaKey || e.ctrlKey || Shell.open || window.Intro.active) return;
    if (e.code === 'Space' && tabbed && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    if (e.code === 'Space') { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (!modal) setSpeed(speed ? (resumeSpeed = speed, 0) : resumeSpeed); }
    else if (['1', '2', '3'].includes(e.key) && !modal) { resumeSpeed = [1, 2, 4][Number(e.key) - 1]; setSpeed(resumeSpeed); }
    else if (e.key === 'c' || e.key === 'C') { if (modal === 'council') { closeModal(); $('pausebadge').hidden = false; Lesson.note('councilClosed'); } else if (!modal) openCouncil(); }
    else if (e.key === 'm' || e.key === 'M') $('mute').onclick();
    else if (e.key === '4') skipAhead();
    else if (e.key === 'n' || e.key === 'N') { if (modal) return; Notices.show(!Notices.open); if (Notices.open) Lesson.note('todo'); }      // not behind a card
    else if ((e.key === 'q' || e.key === 'Q') && use3d) pickQuality(LEVELS[(LEVELS.indexOf(S3.quality) + 1) % 3]);
    else if (use3d && (e.key === 'h' || e.key === 'H' || e.key === 'Home')) S3.home();
    else if (use3d && (e.key === 'f' || e.key === 'F') && !modal) { if (hover) S3.focus(hover); else S3.home(); }
    else if (e.key === 'Escape') {
      if (Notices.open && !modal && !selected) return Notices.show(false);
      if (modal === 'council' || modal === 'menu') { const was = modal; closeModal(); $('pausebadge').hidden = false; if (was === 'council') Lesson.note('councilClosed'); }
      else { select(null); $('askbox').hidden = true; }
    }
  });
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'game') { pause(); save(); } });

  /* ---------- frame loop ---------- */
  window.addEventListener('sotto-blocked', e => { if (e.detail && screen === 'game' && speed) pause(); });
  function frame(now) {
    if (window.Mobile.blocked) { last = now; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.5, (now - last) / 1000 || 0.016);   // keeps real time when frames are slow
    last = now; clock += dt;
    if (screen === 'game' && speed && !modal) watchClock += dt;           // paused, the watch stands still
    if (window.Intro.active) { /* the film draws itself */ }
    else if (screen === 'title' && use3d) {
      const d = demoScene();
      People.update(d.agents, d.s, dt, { t: clock, night: 0, ordered: {}, paused: false, pace: 1 });
      S3.render({ mode: 'title', s: d.s, t: clock, night: 0, agents: d.agents, moving: true, talking: Math.sin(clock * 0.4) > 0.9 });
    } else if (screen === 'title' && document.body.classList.contains('flat')) {
      const t = $('titleart'), dpr = Math.min(2, window.devicePixelRatio || 1), w = t.clientWidth, h = t.clientHeight;
      if (t.width !== Math.round(w * dpr)) { t.width = Math.round(w * dpr); t.height = Math.round(h * dpr); }
      if (t.height !== Math.round(h * dpr)) t.height = Math.round(h * dpr);
      const c = t.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); A.title(c, w, h, clock);
    } else if (screen === 'game') {
      if (speed && !modal && !s.over) {
        acc += dt * speed / DAY_SECONDS;
        while (acc >= 1 && speed && !modal && !s.over) { acc -= 1; dayStep(); }
      }
      if (screen === 'game') {
        People.update(agents, s, dt, { t: clock, night: night(), ordered, paused: !speed || !!modal, pace: [1, 1, 1.5, 1.5, 2.2][speed] || 1, watch: WATCH });
        draw();
        if (clock - lastHud > 0.35) { lastHud = clock; hud(); if (selected && !drag && !pressing && s.day !== frame.day) { inspectCard(); frame.day = s.day; } }
        if (modal === 'event' && $('card')._paint) $('card')._paint();
        if (voice.n < voice.full.length) voice.n = Math.min(voice.full.length, voice.n + dt * 70);
        const shown = voice.full.slice(0, Math.ceil(voice.n));
        if ($('voiceline').textContent !== shown) $('voiceline').textContent = shown;
        $('custode').classList.toggle('talking', clock < voice.until);
        Sound.ambient(s.restarted && !s.tripped ? 1 : s.kw > 0 ? 0.3 : 0);
        setMood();
        if (speed && s.faults.length && Math.random() < dt * 0.5) Sound.play(s.faults[0].kind === 'pump' ? 'drip' : 'spark');
      }
    } else if (screen === 'end') { if (endShot) paintEnd(); else paintFlatEnd(); }
    requestAnimationFrame(frame);
  }
  function draw() {
    let targets = null, pulse = null;
    if (selected) { targets = {}; const t = tech(selected); for (const r of A.ROOMS) targets[r.id] = jobFor(r.id, t).label; }
    pulse = Lesson.pulse;
    Lesson.spot(use3d ? S3 : null);
    hits = [];
    if (use3d) return S3.render({ mode: 'game', s, t: clock, night: night(), agents, selected, hover, targets, pulse, drag, talking: clock < voice.until, moving: !!speed && !modal, dim: !!modal });
    const c = cv.getContext('2d'), k = view.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#1a1411'; c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(k * view.sx, 0, 0, k * view.sy, k * view.dx, k * view.dy);
    A.scene(c, { s, t: clock, night: night(), agents: drag ? agents.filter(a => a !== drag.agent) : agents, selected, hover, targets, pulse, drag, hits });
  }

  /* for looking at states while testing; not used by the game */
  window.Sotto = { get state() { return s; }, get ordered() { return ordered; }, finish, get stage() { return use3d ? S3 : null; }, get agents() { return agents; }, step: n => { for (let i = 0; i < n && !s.over && !s.pending.length; i++) dayStep(); hud(); } };

  Shell.boot({
    lib: () => use3d ? S3.lib : null,
    quality: () => use3d ? S3.quality : null,
    setQuality: q => pickQuality(q),
    muted: () => muteLook()
  });
  toTitle();
  boot3d();
  requestAnimationFrame(frame);
})();
