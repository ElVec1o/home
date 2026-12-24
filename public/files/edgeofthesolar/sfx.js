/* Music, small sounds and the narrator. All of it is played from files made beforehand (tools/sound), so a busy machine cannot chop it up.
   Nothing here is noise. One tune in every piece: E B, D A, C G. */
(function () {
  'use strict';
  /* seconds after which the next round of a looping piece begins; its file goes on ringing under it. From tools/sound/compose.py */
  const LOOP = { day: 104.348, waltz: 75, title: 66.667, dusk: 58.182 }, FX = ['click', 'off', 'on', 'no', 'good', 'bad', 'week', 'card'], ROUND = ['day', 'waltz'];
  const DUCK = 0.38, FADE = 2.2, LATE = 150;             /* TUNING: music under the narrator; seconds of a change of piece; ms after which a small sound is dropped */
  const X = window.Sfx = window.Sound = { on: true }; let ctx = null, music, duck, fx, voice, master, want = null, cur = null, turn = 0, said = null, sayNo = 0, filmOn = null, last = {}, bad = {};
  const vol = { music: 0.6, fx: 0.6, voice: 0.9 }; X.vol = vol; const KEY = 'edge-sound-2';
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in vol) if (typeof o[k] === 'number') vol[k] = o[k]; if (o.on === false) X.on = false; } catch (e) { /* no storage: defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({ on: X.on }, vol))); } catch (e) { /* no storage */ } };

  /* ---- files ---- */
  const raw = {}, dec = {}, url = (n) => 'sound/' + n + '.m4a?v=' + VERSION;
  const bytes = (n) => raw[n] || (raw[n] = fetch(url(n)).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + n); return r.arrayBuffer(); }).catch((e) => { delete raw[n]; throw e; }));
  const load = (n) => dec[n] || (dec[n] = bytes(n).then((b) => new Promise((ok, no) => { const p = ctx.decodeAudioData(b.slice(0), ok, no); if (p && p.catch) p.catch(no); })).catch((e) => { delete dec[n]; throw e; }));
  const lost = (e) => console.warn('sound: ' + (e && e.message));
  const RETRY = 30000;                                    /* TUNING: ms before a missing piece is asked for again */
  const gone = (n) => bad[n] > performance.now(), miss = (n) => (e) => { bad[n] = performance.now() + RETRY; lost(e); };
  /* done(part) hears how far it is; the promise ends when all have come or failed */
  X.fetch = (list, done) => { let k = 0; return Promise.all(list.map((n) => bytes(n).catch(lost).then(() => { k++; if (done) done(k / list.length); }))); };

  function graph() {
    /* on an iPhone the silent switch would mute the music as if it were a ring tone */
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); [master, music, duck, fx, voice] = [0, 0, 0, 0, 0].map(() => ctx.createGain()); /* a soft ceiling: straight up to 0.7, never over 0.95. A browser's compressor adds loudness of its own */
    const lim = ctx.createWaveShaper(), cv = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const v = i / 2048 - 1, a = Math.abs(v); cv[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); } lim.curve = cv;
    music.connect(duck); duck.connect(master); fx.connect(master); voice.connect(master); master.connect(lim); lim.connect(ctx.destination); master.gain.value = 0; music.gain.value = vol.music; fx.gain.value = vol.fx; voice.gain.value = vol.voice; set(); load('fx').catch(lost); setInterval(tick, 1000);
  }
  function set() { keep(); if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(X.on ? 1 : 0, t, 0.08); music.gain.setTargetAtTime(vol.music, t, 0.08); fx.gain.setTargetAtTime(vol.fx, t, 0.08); voice.gain.setTargetAtTime(vol.voice, t, 0.08); }
  const live = () => ctx && ctx.state === 'running';
  function start(buf, to, at, off, len) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(to); if (len) s.start(at, off || 0, len); else s.start(at, off || 0); return s; }

  /* ---- music: X.mood('title' | 'play' | 'dusk' | 'won' | 'lost') ---- */
  const nameOf = (m) => m === 'play' ? ROUND[turn % ROUND.length] : m;
  function fade(p, secs) { const t = ctx.currentTime; p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, secs / 4); p.src.forEach((s) => { try { s.stop(t + secs); } catch (e) { /* ended already */ } }); setTimeout(() => p.g.disconnect(), secs * 1000 + 500); }
  function begin() {
    if (!live() || filmOn || !want || (cur && cur.mood === want) || gone(nameOf(want))) return;
    /* what really sounds; cur may be a piece that is still loading. Back to the same mood before the change came: just go on */
    const now = heard(); if (now && now.mood === want) { cur = now; return; }
    const m = want, p = { mood: m, name: nameOf(m), src: [], g: null, next: Infinity, busy: true, round: 0, old: now }; cur = p;
    load(p.name).then((b) => { if (cur !== p) return; const old = p.old; p.old = null; if (old) fade(old, FADE); const t = ctx.currentTime + (old ? FADE * 0.45 : 0.05); p.g = ctx.createGain(); p.g.gain.value = 1; p.g.connect(music); p.src.push(start(b, p.g, t)); p.at = t; p.next = LOOP[p.name] ? t + LOOP[p.name] : Infinity; p.end = t + b.duration; p.busy = false; tidy(); })
      .catch((e) => { miss(p.name)(e); if (cur !== p) return; cur = p.old; if (m === 'play') turn++; });
  }
  const heard = () => (cur ? (cur.g ? cur : cur.old) : null);
  function tick() {
    if (!live() || filmOn) return; begin(); const p = cur; if (!p || p.busy) return;
    if (p.next === Infinity) { if (ctx.currentTime > p.end - 0.5 && want === p.mood) { want = 'title'; begin(); } return; }
    if (p.next - ctx.currentTime > 8) return; p.busy = true; if (p.mood === 'play') turn++; const n = nameOf(p.mood), at = p.next; if (gone(n)) { p.busy = false; return; }
    load(n).then((b) => { if (cur !== p) return; const t = Math.max(at, ctx.currentTime + 0.05); p.src = [p.src[p.src.length - 1], start(b, p.g, t)]; p.name = n; p.at = t; p.next = t + LOOP[n]; p.round++; p.busy = false; tidy(); }).catch((e) => { miss(n)(e); p.busy = false; });
  }
  /* a decoded piece is large: keep only the one that plays */
  function tidy() { for (const k of Object.keys(LOOP).concat('won', 'lost', 'film')) if (cur && k !== cur.name && !(cur.old && cur.old.name === k)) delete dec[k]; }
  X.mood = (m) => { if (want === m) return; want = m; begin(); };

  /* ---- the narrator ---- */
  X.hush = () => { sayNo++; if (said) { const p = said; said = null; if (ctx) { p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.04); try { p.s.stop(ctx.currentTime + 0.25); } catch (e) { /* ended */ } } } if (ctx) { duck.gain.cancelScheduledValues(ctx.currentTime); duck.gain.setTargetAtTime(1, ctx.currentTime, 0.4); } };
  X.say = (id) => { X.hush(); if (!ctx || X.dead) return; const no = sayNo; load('voice/' + id).then((b) => { if (no !== sayNo || !live()) return; const t = ctx.currentTime + 0.25, g = ctx.createGain(); g.connect(voice); const s = start(b, g, t); said = { id, s, g }; X.lastSaid = id; lower(t, b.duration); s.onended = () => { g.disconnect(); if (said && said.s === s) said = null; }; }).catch(lost); };
  function lower(t, d) { duck.gain.setTargetAtTime(vol.voice > 0.05 ? DUCK : 1, Math.max(ctx.currentTime, t - 0.25), 0.12); duck.gain.setTargetAtTime(1, t + d, 0.45); }

  /* ---- the film: music and voice start together, and the picture follows their clock ---- */
  /* from() = the film's second at the moment the sound is ready: a late sound joins the running picture */
  X.startFilm = (lines, from) => {
    if (!live()) return Promise.reject(new Error('not running')); X.hush(); const mine = filmOn = { src: [] }; const old = heard(); if (old) fade(old, 0.8); cur = null; want = null;
    /* a missing line costs that line, not the film */
    return Promise.all([load('film')].concat(lines.map((l) => load('voice/' + l[0]).catch((e) => { lost(e); return null; })))).then((b) => { if (filmOn !== mine) throw new Error('stopped'); const off = Math.max(0, from()), t0 = ctx.currentTime + 0.15, t = t0 - off, room = b[0].duration - off; if (room < 1) throw new Error('film over');
      const g = mine.g = ctx.createGain(); g.connect(music); const v = mine.v = ctx.createGain(); v.connect(voice); mine.src.push(start(b[0], g, t0, off)); lines.forEach((l, i) => { if (!b[i + 1] || l[1] < off) return; mine.src.push(start(b[i + 1], v, t + l[1])); lower(t + l[1], b[i + 1].duration); }); return () => ctx.currentTime - t; });
  };
  X.endFilm = () => { const p = filmOn; filmOn = null; if (!p || !p.g) return; fade({ g: p.g, src: p.src }, 1.4); p.v.gain.setTargetAtTime(0, ctx.currentTime, 0.06); const n = ctx.currentTime; duck.gain.cancelScheduledValues(n); duck.gain.setTargetAtTime(1, n, 0.4); };

  /* ---- small sounds ---- */
  X.play = (k) => { const i = FX.indexOf(k); if (!live() || !X.on || i < 0) return; const n = performance.now(); if (n - (last[k] || -999) < 70) return; last[k] = n; load('fx').then((b) => { if (performance.now() - n < LATE) start(b, fx, ctx.currentTime, i * 3, 2.9); }).catch(lost); };      /* a click that comes late is worse than none */

  /* ---- starting, stopping ---- */
  /* the one rule: sound only while the page is seen and the game can be shown. Whoever wants to start or stop it asks here */
  const shouldRun = () => !document.hidden && !(window.Mobile && Mobile.blocked);
  function run() { if (!ctx) return Promise.resolve(); if (!shouldRun()) return ctx.suspend().catch(() => { /* closed */ }); return live() ? Promise.resolve(begin()) : ctx.resume().then(() => { if (shouldRun()) begin(); else run(); }).catch(() => { /* asked again at the next touch */ }); }
  X.wake = () => { if (!ctx) { try { graph(); } catch (e) { X.dead = true; console.warn('no sound on this machine: ' + e.message); return Promise.resolve(); } } return run(); };
  const kinds = ['pointerup', 'touchend', 'click', 'keydown'], ask = () => { if (!X.dead && !live() && shouldRun()) X.wake(); };      /* these stay for good: a call or Siri can stop the sound at any time */ kinds.forEach((k) => addEventListener(k, ask, true));
  X.sleep = run;
  X.set = set; X.mute = () => { X.on = !X.on; set(); return X.on; };
  X.state = () => ({ ctx: ctx && ctx.state, mood: cur && cur.mood, name: cur && cur.name, round: cur && cur.round, film: !!filmOn, said: said && said.id });      /* for the tests: reads, never writes */
  document.addEventListener('visibilitychange', run);
})();
