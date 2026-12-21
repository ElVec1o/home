/* PROXIMA I: Exodus, sound. The studio engine (core/audio.js) synthesises everything; this file only decides which small sound goes with which thing
   happens, and keeps them quiet. Nothing here is a sample. It does nothing until the first click or key (browsers refuse earlier), respects Mute (shared with
   the other parts) and is called from main.js (ESfx.play). Round 5 added it: before, Exodus had no sound at all (the 'exodus' ambience theme existed in the engine, unused).
   Constants are TUNING (taste); the pitches are plain musical notes (MODEL). */
(function () {
  'use strict';
  const A = window.ProxAudio;
  let sess = null; const last = {};
  const GAP = 0.05;                                     // TUNING: seconds before the same sound may play again (a drag or a fast Run must not machine-gun)
  const ALARM_G = 0.14;                                 // TUNING: an alarm must stand above the ambience (same figure as Landfall)
  function ready() { return !!(A && A.running && !A.muted && A.g); }
  function S() { if (!sess || sess.dead || sess.ctx !== A.ctx) sess = A.session(0); return sess; }
  const bank = {
    click: (Y, s, t) => Y.tick(s, s.sfx, t, { g: 0.05, tone: 900 }),
    ok: (Y, s, t) => { Y.ping(s, s.sfx, t, 660, 0.05); Y.ping(s, s.sfx, t + 0.07, 990, 0.035); },
    nope: (Y, s, t) => { Y.osc(s, s.sfx, { f: 180, to: 130, t, dur: 0.16, a: 0.004, r: 0.12, g: 0.07, type: 'triangle', lp: 900 }); },
    turn: (Y, s, t) => { Y.tick(s, s.sfx, t, { g: 0.04, tone: 520 }); Y.osc(s, s.sfx, { f: 110, to: 82, t, dur: 0.12, a: 0.003, r: 0.1, g: 0.05, type: 'sine' }); },
    build: (Y, s, t) => { Y.clang(s, s.sfx, t, 210, { g: 0.06, len: 0.45 }); Y.osc(s, s.sfx, { f: 90, to: 50, t, dur: 0.16, a: 0.003, r: 0.14, g: 0.1 }); },
    ask: (Y, s, t) => { Y.ping(s, s.sfx, t, 440, 0.08); Y.ping(s, s.sfx, t + 0.12, 587, 0.08); },                      // a decision is waiting
    good: (Y, s, t) => { [523, 659, 784].forEach((f, i) => Y.ping(s, s.sfx, t + i * 0.09, f, 0.06)); },                  // a bloc joins, a node is learned, a part is fitted
    lift: (Y, s, t) => { Y.osc(s, s.sfx, { f: 70, to: 160, t, dur: 0.9, a: 0.05, r: 0.5, g: 0.09, type: 'sawtooth', lp: 600 }); Y.ping(s, s.sfx, t + 0.5, 880, 0.04); },   // a launch
    warn: (Y, s, t) => { Y.ping(s, s.sfx, t, 440, 0.12); Y.ping(s, s.sfx, t + 0.22, 415, 0.12); },
    alarm: (Y, s, t) => { for (let i = 0; i < 3; i++) { Y.osc(s, s.sfx, { f: 740, t: t + i * 0.3, dur: 0.14, a: 0.005, r: 0.1, g: ALARM_G, type: 'square', lp: 1400 }); Y.osc(s, s.sfx, { f: 554, t: t + i * 0.3 + 0.15, dur: 0.14, a: 0.005, r: 0.1, g: ALARM_G, type: 'square', lp: 1400 }); } },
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
