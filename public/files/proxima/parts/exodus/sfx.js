/* PROXIMA I: Exodus, sound. The studio engine (core/audio.js) synthesises everything; this file only decides which small sound goes with which thing
   happens, and keeps them quiet. Nothing here is a sample. It does nothing until the first click or key (browsers refuse earlier), respects Mute (shared with
   the other parts) and is called from main.js (ESfx.play). Round 5 added it: before, Exodus had no sound at all (the 'exodus' ambience theme existed in the engine, unused).
   Constants are TUNING (taste); the pitches are plain musical notes (MODEL). */
(function () {
  'use strict';
  const A = window.ProxAudio;
  let sess = null; const last = {};
  const GAP = 0.05;                                     // TUNING: seconds before the same sound may play again (a drag or a fast Run must not machine-gun)
  const ALARM_G = 0.075;                                 // TUNING: an alarm must stand above the ambience (was 0.14 with square waves; soft sines at 0.075 still stand above the ambience)
  function ready() { return !!(A && A.running && !A.muted && A.g); }
  function S() { if (!sess || sess.dead || sess.ctx !== A.ctx) sess = A.session(0); return sess; }
  /* ROUND 11 (author's playtest: the beeps and dings felt alarming): every tone is now a plain sine with a slow attack (40 ms, no click), run through a 1.6 kHz low-pass, with a long soft release and
     no bright upper partial (the engine's own ping adds one an octave up). Pitches sit lower, around G3 to D5 (MODEL: G major / E minor notes), and the alert is two slow swells, not three square-wave
     beeps. Gains are lower than before. Undo: put Y.ping back in the entries below and the square alarm back. (Reasoned from the parameters; nobody could listen to it here.) */
  const soft = (Y, s, t, f, g, len) => Y.osc(s, s.sfx, { f, t, dur: len || 0.16, a: 0.04, r: 0.7, g: g == null ? 0.05 : g, type: 'sine', lp: 1600 });
  const bank = {
    click: (Y, s, t) => Y.tick(s, s.sfx, t, { g: 0.035, tone: 640, f: 1100 }),
    ok: (Y, s, t) => { soft(Y, s, t, 392, 0.04); soft(Y, s, t + 0.1, 587.3, 0.03); },
    nope: (Y, s, t) => { Y.osc(s, s.sfx, { f: 180, to: 130, t, dur: 0.16, a: 0.02, r: 0.14, g: 0.05, type: 'sine', lp: 700 }); },
    turn: (Y, s, t) => { Y.tick(s, s.sfx, t, { g: 0.04, tone: 520 }); Y.osc(s, s.sfx, { f: 110, to: 82, t, dur: 0.12, a: 0.003, r: 0.1, g: 0.05, type: 'sine' }); },
    build: (Y, s, t) => { Y.clang(s, s.sfx, t, 210, { g: 0.06, len: 0.45 }); Y.osc(s, s.sfx, { f: 90, to: 50, t, dur: 0.16, a: 0.003, r: 0.14, g: 0.1 }); },
    ask: (Y, s, t) => { soft(Y, s, t, 329.6, 0.05, 0.2); soft(Y, s, t + 0.22, 440, 0.05, 0.2); },                      // a decision is waiting
    good: (Y, s, t) => { [392, 493.9, 587.3].forEach((f, i) => soft(Y, s, t + i * 0.14, f, 0.045, 0.2)); },                  // a bloc joins, a node is learned, a part is fitted
    lift: (Y, s, t) => { Y.osc(s, s.sfx, { f: 70, to: 160, t, dur: 0.9, a: 0.05, r: 0.5, g: 0.09, type: 'sawtooth', lp: 600 }); soft(Y, s, t + 0.5, 523.3, 0.03, 0.3); },   // a launch
    warn: (Y, s, t) => { soft(Y, s, t, 293.7, 0.07, 0.3); soft(Y, s, t + 0.35, 277.2, 0.07, 0.3); },
    alarm: (Y, s, t) => { for (let i = 0; i < 2; i++) { soft(Y, s, t + i * 0.9, 392, ALARM_G, 0.5); soft(Y, s, t + i * 0.9 + 0.4, 293.7, ALARM_G, 0.5); } },       // two slow falling swells (G4, D4)
    impact: (Y, s, t) => { Y.boom(s, s.sfx, t, { g: 0.2 }); },
    win: (Y, s, t) => { [293.7, 440, 587.3, 880].forEach((f, i) => Y.iron(s, s.sfx, t + i * 0.22, f, { g: 0.1, dur: 2.2 })); },       // the Ark departs: four rising bells
    lose: (Y, s, t) => { [293.7, 277.2, 220, 146.8].forEach((f, i) => Y.iron(s, s.sfx, t + i * 0.4, f, { g: 0.09, dur: 2.4 })); }      // falling bells
  };
  function play(name) {
    if (!ready() || !bank[name]) return;
    const now = performance.now() / 1000; if (last[name] && now - last[name] < GAP) return; last[name] = now;
    try { const s = S(); bank[name](A.synth, s, A.ctx.currentTime + 0.01); } catch (e) { /* a sound never breaks the game */ }
  }
  /* the engine makes its AudioContext when a theme is asked for; before a gesture the browser logs a console warning, so the theme is only remembered until the first press or key */
  let woke = false, want = null;
  function theme(n) { want = n; if (A && woke) try { A.theme(n); } catch (e) { /* none */ } }
  function toggle() { if (!A) return false; if (!A.running) { A.setMuted(false); A.unlock(); return true; } return A.toggle(); }
  window.ESfx = { play, theme, toggle, get on() { return !!A && !A.muted; } };
  // the first press or key is the permission for sound (browsers refuse earlier); every button press clicks
  const wake = () => { if (A && A.unlock) { try { A.unlock(); } catch (e) { /* none */ } } if (!woke) { woke = true; if (want) setTimeout(() => theme(want), 0); } };
  document.addEventListener('pointerdown', (e) => { wake(); if (e.target.closest && e.target.closest('button,[role=button],.tool')) play('click'); }, true);
  document.addEventListener('keydown', wake, true);
})();
