/* ElVec1o's Game Studios: two phones, one duel (room code or QR codes, through duo.js and link.js).
   The game's own code is not edited. This file loads after it and extends it, so a new version of the game
   can be dropped in above it. It relies on these names from the game: Duel, fighters, and the functions
   go, resize, draw, tick, title, phoneMenu, scene, hud, paintActor, cutin, drawControls, pauseGame, paused,
   result, next, openPanel, plus the drawing helpers (text, button, portrait, eye, area).
   The host's phone runs the fight; the guest sends its buttons and gets pictures of the fight back. */
(() => {
  const CD = [1.65, 2, 2.15, 2.75, 2.35, 2.4];
  const HP = (id) => 120 + [0, -4, -8, 20, 0, 8][id];
  const VS_STATES = ['vpick', 'fight', 'pause', 'result'];
  /* the game's own words over a fighter: sent as a number, so that each phone shows its own language */
  const WORDS = [['PARRY!', 'RIFLESSO!'], ['NOVA READY!', 'NOVA PRONTA!']];
  let net = null, toast = null;

  class Versus extends Duel {
    constructor(h, g) {
      super(g, 1, false, h);
      for (const [a, id] of [[this.p, h], [this.b, g]]) { a.max = a.hp = a.trail = HP(id); a.cooldown = CD[id]; a.player = true; }
      this.vs = true; this.one = this.p; this.energy2 = 1; this.k2 = {}; this.specialBy = 0; this.fx = [];
    }
    /* the game's rules are written for "the player": the second fighter borrows them by changing places */
    swap() { [this.p, this.b] = [this.b, this.p]; [this.energy, this.energy2] = [this.energy2, this.energy]; }
    ai() {
      this.swap(); this.player(this.k2); const nova = this.special > 0; this.swap();
      if (nova) this.specialBy = 1;
    }
    step(dt, k) {
      if (this.special > 0 && this.specialBy) { this.swap(); super.step(dt, k); this.swap(); return; }
      if (!(this.special > 0)) this.specialBy = 0;
      super.step(dt, k);
    }
    /* time up with equal health is nobody's win */
    finish(win) {
      const even = this.time <= 0 && this.p.hp / this.p.max === this.b.hp / this.b.max;
      super.finish(win);
      if (even) { this.over = 'draw'; this.p.action = this.b.action = ''; }
    }
    gainFor(who, n) { if (who === this.p) this.gain(n); else { this.swap(); this.gain(n); this.swap(); } }
    /* the same hit for both sides: no difficulty scaling, no computer counter-attacks */
    hit(a, t, dmg, force, kind) {
      if (this.over || t.immune > 0 && kind !== 'nova') return;
      const dir = Math.sign(t.x - a.x) || a.dir, blocked = t.guard && kind !== 'quake' && kind !== 'nova';
      const y = FLOOR - t.y - (t.guard ? 83 : 126);
      if (blocked) {
        this.burst(t.x - dir * 60, y, t.color, 10); this.sound('block'); t.push = dir * 120;
        if (t.guardAge < .26) {
          this.label(t, tr('PARRY!', 'RIFLESSO!'), t.color); this.gainFor(t, 1.5);
          if (kind === 'ball') this.shoot(t, -dir, 1.2); else { a.stun = .5; a.action = ''; a.push = -dir * 400; }
        } else this.gainFor(t, .4);
        return;
      }
      t.hp = Math.max(0, t.hp - Math.round(dmg)); t.flash = .11; t.guard = false; t.push = dir * force;
      t.stun = kind === 'nova' ? .56 : .22; t.action = ''; t.walk = 0; t.immune = .32;
      this.gainFor(t, .43); if (kind !== 'nova') this.gainFor(a, kind === 'ball' ? .84 : .89);
      this.burst(t.x - dir * 41, y, kind === 'nova' ? '#32efff' : '#ffbb12', kind === 'nova' ? 50 : 18);
      this.sound(kind === 'nova' ? 'boom' : 'hit'); this.shake = kind === 'nova' ? 15 : 7; this.freeze = kind === 'nova' ? .1 : .055;
      if (t.hp === 0) this.finish(a === this.one);
    }
    burst(x, y, color, n = 16) { super.burst(x, y, color, n); this.fx?.push([0, x, y, color, n]); }
    label(who, msg, color) { super.label(who, msg, color); this.fx?.push([1, who.x, who.h, who.y, msg, color, WORDS.findIndex((w) => w.includes(msg))]); }
  }

  const live = () => !!(net && net.link && duel && duel.vs);
  const mine = (d) => (net?.host ? d.p : d.b);
  const send = (m) => net?.link?.send(m);

  function netClose() { const n = net; net = null; n?.duo?.close(); }
  function duoOpen() {
    netClose();
    const me = { link: null, match: 0, mine: 0, ready: false, theirs: null, k2: {}, snd: [], n: 0, keys: '', friendAway: false, lockUntil: 0 };
    net = me;
    me.duo = EvDuo.open({
      title: 'NOVA STRIKE · ' + tr('TWO PHONES', 'DUE TELEFONI'),
      up(link, isHost) { if (net !== me) return; me.link = link; me.host = !!isHost; me.mine = hero; toPick(); },
      data(m) { if (net === me) onData(m); },
      away(v) { if (net === me) me.friendAway = v; },
      lost() { if (net !== me) return; netClose(); duel = null; go('home'); toast = { s: tr('THE OTHER PLAYER LEFT', 'L’ALTRO GIOCATORE È USCITO'), until: clock + 3 }; },
      back() { if (net === me) net = null; },
    });
  }
  function toPick() { net.ready = false; duel = null; go('vpick'); }
  function choose(i) { if (!net.ready) net.mine = i; }
  function ready() {
    net.ready = true;
    if (net.host) begin2(); else send({ t: 'pick', hero: net.mine });
  }
  function begin2() {
    if (!net?.host || !net.ready || net.theirs === null) return;
    net.match++; duel = new Versus(net.mine, net.theirs); duel.match = net.match;
    net.theirs = null; net.k2 = {}; net.snd = []; go('fight'); picture();
  }
  function picture() {
    const d = duel;
    send({
      t: 's', m: d.match, p: d.p, b: d.b,
      s: { time: d.time, timer: d.timer, energy: d.energy, energy2: d.energy2, special: d.special, specialBy: d.specialBy, over: d.over, intro: d.intro, end: d.end, shake: d.shake, combo: d.combo },
      q: d.balls.map(({ from, ...q }) => ({ ...q, f: from === d.p ? 0 : 1 })),
      fx: d.fx.splice(0), snd: net.snd.splice(0),
    });
  }
  const fid = (x) => Number.isInteger(x) && x >= 0 && x < fighters.length;
  function onData(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'pick' && net.host && fid(m.hero)) { net.theirs = m.hero; begin2(); }
    else if (m.t === 'k' && net.host) net.k2 = m.k || {};
    else if (m.t === 'again') { if (state !== 'vpick') toPick(); }
    else if (m.t === 'pause' && live()) {
      /* whoever presses Resume is there */
      if (!m.on) net.friendAway = false;
      net.remote = true;
      if (m.on && state === 'fight') go('pause'); else if (!m.on && state === 'pause') go('fight');
      net.remote = false; net.k2 = {};
    } else if (m.t === 's' && !net.host && fid(m.p?.id) && fid(m.b?.id)) {
      if (m.m > net.match) { net.match = m.m; net.keys = ''; duel = new Versus(m.p.id, m.b.id); duel.match = m.m; go('fight'); }
      if (!duel || duel.match !== m.m) return;
      Object.assign(duel.p, m.p); Object.assign(duel.b, m.b); Object.assign(duel, m.s);
      duel.balls = m.q.map((q) => ({ ...q, from: q.f ? duel.b : duel.p }));
      for (const e of m.fx) {
        if (e[0] === 0) Duel.prototype.burst.call(duel, e[1], e[2], e[3], e[4]);
        else Duel.prototype.label.call(duel, { x: e[1], h: e[2], y: e[3] }, WORDS[e[6]] ? tr(...WORDS[e[6]]) : e[4], e[5]);
      }
      for (const s of m.snd) sfx(s);
      if (duel.over && duel.end > 1.5 && state === 'fight') go('result');
    }
  }

  /* ---- the game's functions, extended ---- */
  const _tick = tick;
  tick = function (dt) {
    if (!live()) return _tick(dt);
    clock += dt;
    if (state !== 'fight') return;
    /* nobody fights a phone that is turned or put down */
    if (net.friendAway && !duel.over) return pauseGame();
    const k = activeKeys(), a = mine(duel);
    if (net.host) {
      duel.k2 = net.k2; duel.step(dt, k);
      for (const s of duel.events) { sfx(s); net.snd.push(s); }
      duel.events.length = 0;
      const done = duel.over && duel.end > 1.5;
      if (++net.n % 3 === 0 || done) picture();
      if (done) go('result');
    } else {
      const now = JSON.stringify(k);
      if (now !== net.keys || ++net.n % 6 === 0) { net.keys = now; send({ t: 'k', k }); }
      duel.effects = duel.effects.filter((e) => {
        e.time -= dt; if (!e.ring) { e.x += e.vx * dt; e.y += e.vy * dt; if (!e.msg) e.vy += 580 * dt; }
        return e.time > 0;
      });
    }
    if (a.action === 'punch' || a.action === 'kick') delete buffer.hit;
    if (['wave', 'rush', 'warp', 'double', 'fox', 'quake'].includes(a.action)) delete buffer.wave;
  };

  const _go = go;
  go = function (to) {
    if (net && net.link && !VS_STATES.includes(to)) netClose();
    if (live() && to === 'result' && state !== 'result') net.lockUntil = performance.now() + 800;
    if (live() && state === 'pause' && to === 'fight' && !net.remote) {
      if (net.friendAway) return; net.k2 = {}; send({ t: 'pause', on: false }); }
    _go(to);
  };
  const _resize = resize;
  resize = function () {
    _resize();
    /* the two-phone screens are drawn for landscape only */
    if (net?.link && phone) {
      phone = false; canvas.width = W; canvas.height = H;
      const s = min(innerWidth / W, innerHeight / H); canvas.style.width = W * s + 'px'; canvas.style.height = H * s + 'px';
    }
  };
  addEventListener('resize', () => resize());

  const _openPanel = openPanel;
  openPanel = function (to) { if (!net?.link) _openPanel(to); };
  const _pause = pauseGame;
  pauseGame = function () {
    if (!live()) return _pause();
    if (state === 'fight' && !duel.over) { go('pause'); net.k2 = {}; send({ t: 'pause', on: true }); }
  };
  addEventListener('ev:rotate', (e) => { if (e.detail) pauseGame(); });

  /* the two-phone result ignores presses left over from the fight: it opens after a short wait, and a pause in the mashing */
  const locked = () => live() && state === 'result' && performance.now() < net.lockUntil;
  const hold = () => { net.lockUntil = max(net.lockUntil, performance.now() + 600); };
  const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  /* these come before the game's own keys and taps */
  addEventListener('keydown', (e) => {
    if (!net?.link || e.altKey || e.ctrlKey || e.metaKey) return;
    const picking = state === 'vpick';
    if (!picking && !(state === 'result' && duel?.vs)) return;
    const c = e.code, ok = c === 'Enter' || c === 'Space';
    /* the game reads Esc and P here as "go to the map", which would end the session: leaving takes the button */
    if (c === 'Escape' || c === 'KeyP') return eat(e);
    if (!picking) { if (ok && locked()) { eat(e); hold(); } return; }
    const by = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[c];
    if (!by && !ok) return;
    eat(e); wake();
    if (by) choose(clamp(net.mine + by, 0, fighters.length - 1));
    else if (!e.repeat && !net.ready) ready();
  }, true);
  addEventListener('pointerdown', (e) => { if (locked()) { eat(e); hold(); } }, true);

  /* a second button beside PLAY, on both title layouts */
  function withDuo(drawTitle) {
    const _button = button;
    button = function (id, label, x, y, w, h, fn, color, arrow) {
      if (id !== 'play') return _button(id, label, x, y, w, h, fn, color, arrow);
      const half = (w - 4) / 2;
      _button(id, label, x, y, half, h, fn, color, arrow);
      _button('duo', tr('2 PHONES', '2 TELEFONI'), x + half + 4, y, half, h, duoOpen, C);
    };
    try { drawTitle(); } finally { button = _button; }
  }
  const _title = title;
  title = function () { withDuo(_title); };
  const _phoneMenu = phoneMenu;
  phoneMenu = function () { if (state === 'home') withDuo(_phoneMenu); else _phoneMenu(); };

  function vpick() {
    back(); menuIcons(() => go('home'));
    text(tr('CHOOSE YOUR FIGHTER', 'SCEGLI IL TUO EROE'), 640, 62, 46, white);
    text(net.host ? tr('YOU START ON THE LEFT', 'PARTI A SINISTRA') : tr('YOU START ON THE RIGHT', 'PARTI A DESTRA'), 640, 122, 24, C);
    for (let i = 0; i < fighters.length; i++) {
      const x = 59 + i * 196, y = 175;
      rect(x - 5, y - 5, 192, 300, i === net.mine ? Y : '#304464');
      portrait(i, x, y, 182, 250, true);
      rect(x, y + 240, 182, 50, D); text(fighters[i].name.toUpperCase(), x + 91, y + 266, 27, i === net.mine ? Y : white);
      area('v' + i, x, y, 182, 290, () => choose(i));
    }
    if (!net.ready) button('ready', tr('READY', 'PRONTO'), 440, 545, 400, 90, ready, Y, true);
    else text(tr('WAITING FOR YOUR FRIEND…', 'IN ATTESA DELL’AMICO…'), 640, 590, 34, Y);
    if (net.host && net.theirs !== null && !net.ready) text(tr('YOUR FRIEND IS READY', 'IL TUO AMICO È PRONTO'), 640, 670, 24, C);
  }
  const _draw = draw;
  draw = function () {
    if (state === 'vpick' && net?.link) { areas = []; ctx.setTransform(1, 0, 0, 1, 0, 0); rect(0, 0, canvas.width, canvas.height, D); ctx.translate(edge, padTop); vpick(); }
    else _draw();
    if (toast && clock < toast.until) text(toast.s, 640, 150, 30, Y, 'center', 8);
  };

  const _scene = scene;
  scene = function (d) {
    if (!d.vs) return _scene(d);
    const intro = d.intro, over = d.over; d.intro = 0;
    /* the game only knows a win or a loss, and would knock one fighter down: on a draw both stay up */
    if (over === 'draw') d.over = '';
    _scene(d); d.intro = intro; d.over = over;
    if (over === 'draw') text(tr('DRAW!', 'PARI!'), 640, 264, 134, Y, 'center', 18);
    if (intro > 0) {
      const start = intro < .55;
      text(start ? tr('FIGHT!', 'VIA!') : tr('VERSUS', 'SFIDA'), 640, 314, start ? 120 : 84, Y, 'center', 17, 1020);
      if (!start) text(d.p.name.toUpperCase() + '  •  ' + d.b.name.toUpperCase(), 640, 408, 28, white, 'center', 8);
    }
  };
  /* leave out the words that belong to a duel against the computer */
  function without(words, drawIt) {
    const _text = text;
    text = function (s, ...rest) { if (!words.some((w) => String(s).startsWith(w))) _text(s, ...rest); };
    try { drawIt(); } finally { text = _text; }
  }
  const _hud = hud;
  hud = function (d) {
    if (!d.vs) return _hud(d);
    without([tr('DUEL  ', 'DUELLO  ')], () => _hud(d));
    for (let i = 0; i < 6; i++) eye(1134 - i * 50, 112, 19, i < floor(d.energy2) ? C : '#495878', i < floor(d.energy2));
    if (d.energy2 >= 6) text('NOVA!', 800, 111, 26, Y, 'center', 5);
  };
  const _paintActor = paintActor;
  paintActor = function (d, a) {
    if (!d.vs) return _paintActor(d, a);
    /* the game circles its Nova-ready eyes round the first fighter only */
    const ko = d.over && (d.over === 'win' ? a === d.b : a === d.p);
    if (a === d.b && d.energy2 >= 6 && !ko) {
      for (let j = 0; j < 6; j++) { const t = j * PI / 3 + clock * 1.5; eye(a.x + cos(t) * 106, FLOOR - a.y - 127 + sin(t) * 117, 13, a.color, true); }
    }
    without(['1P', 'CPU'], () => _paintActor(d, a));
    if (!d.over && net && a === mine(d)) text(tr('YOU', 'TU'), a.x, FLOOR - a.y - a.h - 20, 24, Y, 'center', 6);
  };
  const _cutin = cutin;
  cutin = function (d) {
    if (!d.vs || !d.specialBy) return _cutin(d);
    d.swap(); _cutin(d); d.swap();
  };
  const _controls = drawControls;
  drawControls = function (d, k) {
    if (!d.vs || !net) return _controls(d, k);
    const h = hero; hero = mine(d).id;
    _controls(net.host ? d : { p: d.b, energy: d.energy2 }, k);
    hero = h;
  };

  const _paused = paused;
  paused = function () {
    if (!live()) return _paused();
    scene(duel); areas = []; rect(-edge, 0, W + edge * 2, H, '#03061bed'); menuIcons();
    /* lower while the notice about the friend lies across the top */
    text(tr('PAUSED', 'PAUSA'), 640, net.friendAway ? 232 : 190, 80, white);
    if (net.friendAway) button('resume', tr('WAITING FOR YOUR FRIEND…', 'IN ATTESA DELL’AMICO…'), 416, 300, 448, 80, () => {}, D);
    else button('resume', tr('RESUME', 'RIPRENDI'), 416, 300, 448, 80, () => go('fight'), Y, true);
    button('exit', tr('LEAVE MATCH', 'ESCI DALLA SFIDA'), 416, 410, 448, 80, () => go('home'), D);
  };
  const _result = result;
  result = function () {
    if (!duel?.vs) return _result();
    const draw = duel.over === 'draw', won = !draw && (duel.over === 'win') === !!net?.host;
    const who = draw ? mine(duel) : duel.over === 'win' ? duel.p : duel.b;
    back(); portrait(who.id, 0, 0, 555, 720, who === duel.p);
    rect(0, 0, 560, 720, fade(0, 0, 555, 0, '#03061800', '#03061800', '#05091afc'));
    if (won) sparks();
    text(draw ? tr('DRAW!', 'PARI!') : won ? tr('YOU WIN!', 'HAI VINTO!') : tr('YOU LOSE', 'HAI PERSO'), 890, 190, 84, Y, 'center', 9, 673);
    text(draw ? tr('TIME UP  •  EQUAL HEALTH', 'TEMPO SCADUTO  •  VITA PARI') : who.name.toUpperCase() + tr('  TAKES THE MATCH', '  VINCE LA SFIDA'), 890, 300, 30, white, 'center', 0, 660);
    button('next', tr('REMATCH', 'RIVINCITA'), 665, 420, 450, 90, next, Y, true);
    button('exit', tr('LEAVE', 'ESCI'), 665, 540, 450, 75, () => go('home'), D);
  };
  const _next = next;
  next = function () {
    if (!live()) return _next();
    send({ t: 'again' }); toPick();
  };

  /* for tests */
  window.evNova = { duoOpen, choose, ready, get net() { return net; }, get duel() { return duel; }, get state() { return state; } };
})();
