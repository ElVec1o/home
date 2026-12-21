/* PROXIMA III: Landfall, sound. The studio engine (core/audio.js) synthesises everything; this file only decides which small sound goes with
   which thing the player does, and keeps them quiet. Nothing here is a sample. It does nothing until the first click or key (browsers refuse earlier),
   respects Mute (shared with the other parts), and the ambience under the title and the town is the engine's own 'title' and 'landfall' themes.
   Constants labelled TUNING (taste). */
(function () {
  'use strict';
  const A = window.ProxAudio;
  let sess = null, last = {};
  const ALARM_G = 0.15;                                // TUNING: measured alone, the alarm peaked at -22 dBFS and its RMS sat 7 dB under the music: an alarm must stand above it (round 3 playtest; now about -14 dBFS peak)
  const GAP = 0.045;                                   // TUNING: seconds before the same sound may play again, so a drag across 40 tiles does not machine-gun
  function ready() { return !!(A && A.running && !A.muted && A.g); }
  function S() { if (!sess || sess.dead || sess.ctx !== A.ctx) sess = A.session(0); return sess; }
  const bank = {
    click: (Y, s, t) => Y.tick(s, s.sfx, t, { g: 0.05, tone: 900 }),
    ok: (Y, s, t) => { Y.ping(s, s.sfx, t, 660, 0.05); Y.ping(s, s.sfx, t + 0.07, 990, 0.035); },
    nope: (Y, s, t) => { Y.osc(s, s.sfx, { f: 180, to: 130, t, dur: 0.16, a: 0.004, r: 0.12, g: 0.07, type: 'triangle', lp: 900 }); },
    build: (Y, s, t) => { Y.clang(s, s.sfx, t, 210, { g: 0.07, len: 0.5 }); Y.osc(s, s.sfx, { f: 90, to: 50, t, dur: 0.18, a: 0.003, r: 0.15, g: 0.12 }); },
    zone: (Y, s, t) => { Y.ping(s, s.sfx, t, 523, 0.06); },
    good: (Y, s, t) => { [523, 659, 784].forEach((f, i) => Y.ping(s, s.sfx, t + i * 0.09, f, 0.06)); },
    warn: (Y, s, t) => { Y.ping(s, s.sfx, t, 440, 0.12); Y.ping(s, s.sfx, t + 0.22, 415, 0.12); },
    alarm: (Y, s, t) => { for (let i = 0; i < 3; i++) { Y.osc(s, s.sfx, { f: 740, t: t + i * 0.3, dur: 0.14, a: 0.005, r: 0.1, g: ALARM_G, type: 'square', lp: 1400 }); Y.osc(s, s.sfx, { f: 554, t: t + i * 0.3 + 0.15, dur: 0.14, a: 0.005, r: 0.1, g: ALARM_G, type: 'square', lp: 1400 }); } },
    found: (Y, s, t) => { [293.7, 440, 587.3].forEach((f, i) => Y.iron(s, s.sfx, t + i * 0.16, f, { g: 0.1, dur: 1.6 })); },
  };
  function play(name) {
    if (!ready() || !bank[name]) return;
    const now = performance.now() / 1000; if (last[name] && now - last[name] < GAP) return; last[name] = now;
    try { const s = S(); bank[name](A.synth, s, A.ctx.currentTime + 0.01); } catch (e) { /* a sound never breaks the game */ }
  }
  function theme(n) { if (A) try { A.theme(n); } catch (e) { /* none */ } }
  function toggle() { if (!A) return false; if (!A.running) { A.setMuted(false); A.unlock(); return true; } return A.toggle(); }
  window.LSfx = { play, theme, toggle, get on() { return !!A && !A.muted; } };
  // every button press clicks; the page's own pointer handlers do the rest
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('button,[role=button],.tool,.advcard')) play('click'); }, true);
})();
