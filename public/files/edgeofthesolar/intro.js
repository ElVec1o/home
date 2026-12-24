/* The opening, in the game's own sky. One sentence: something steers by our noise, and to ask for quiet you have to speak.
   Every frame is a function of the second: Intro.at(t) says where the camera is and how loud each world is. All times live in SHOTS, WORDS and CUES. */
(function () {
  'use strict';
  const END = 41, $ = (id) => document.getElementById(id), ORDER = Data.ORDER;
  const SHOTS = { earth: 0, worlds: 6.6, stars: 14, dark: 22, quiet: 29.5, speak: 35.6 };
  const WORDS = [
    [0.8, 6.2, 'For three hundred years\nwe have talked into the dark.'],
    [7.4, 13.2, 'Eight worlds now.\nRadio, engines, music.'],
    [15, 21, 'Far out, the stars are going dark,\none after the other, in a line.'],
    [23, 28.8, 'Something is coming.\nIt steers by our noise.'],
    [30.2, 34.8, 'If we are quiet, it loses us.'],
    [36, 40.4, 'But to tell eight worlds to be quiet,\nyou have to speak.']
  ];
  const c01 = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = c01(v); return v * v * v * (v * (v * 6 - 15) + 10); }, mix = (a, b, f) => a + (b - a) * f;
  const mix3 = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
  /* the order in which the worlds light up, and fall silent */
  const LIT = ['moon', 'mars', 'ceres', 'callisto', 'titan', 'oberon', 'triton'], HUSH = ['triton', 'oberon', 'titan', 'callisto', 'ceres', 'mars', 'moon', 'earth'];
  const X = window.Intro = { on: false, hold: false, t: 0, END, SHOTS };

  /* pure: what second t looks like. home = the title's own camera, so the film ends where the title begins */
  X.at = function (t, home, full) {
    const p = Rules.pos('earth', 0), E = [p.x, 0, -p.y], a = Scene.PATCH, out = [Math.cos(a), 0, Math.sin(a)], n = {}; let cam, at, fix = 0, beams = false, fog = 1;
    /* a place beside the Earth: a = across the sunlight, s = towards the Sun, y = up */
    const k = Math.hypot(E[0], E[2]), sx = -E[0] / k, sz = -E[2] / k, near = (a2, s, y) => [E[0] + sz * a2 + sx * s, y, E[2] - sx * a2 + sz * s];
    for (const w of ORDER) n[w] = full[w];
    if (t < SHOTS.worlds) { const f = t / SHOTS.worlds; for (const w of ORDER) n[w] = w === 'earth' ? full.earth * ease((t - 0.6) / 3) : 0; cam = mix3(near(-1.15, 0.5, 0.3), near(-1.75, 0.62, 0.62), f); at = near(0, 0.2, 0); fog = 0.15; }
    else if (t < SHOTS.stars) { const u = t - SHOTS.worlds, f = ease(u / 7.4); LIT.forEach((w, i) => { n[w] = full[w] * ease((u - 0.8 - i * 0.62) / 0.9); }); cam = mix3(near(-1.75, 0.62, 0.62), [-4.5, 15.5, 17.5], f); at = mix3(near(0, 0.2, 0), [0, 0, 0], f); fog = mix(0.15, 1, f); }
    else if (t < SHOTS.dark) { const u = t - SHOTS.stars, f = ease(u / 8); fix = 0.02 + 0.97 * c01((u - 0.9) / 6.2); const r = mix(0.6, 1.8, f); cam = [out[0] * r + 1.3, mix(2.3, 1.7, f), out[2] * r]; at = [out[0] * 14, mix(1.1, 0.5, f), out[2] * 14]; fog = 0.5; }
    else if (t < SHOTS.quiet) { const u = t - SHOTS.dark, f = u / 7.5; fix = 0.99; beams = true; const r = 40 - 21 * f * f; cam = [out[0] * r + 1.2, mix(5.5, 4.4, f), out[2] * r]; at = [0, 0, 0]; }
    else { const u = t - SHOTS.quiet, q = t - SHOTS.speak, f = ease(u / 9); fix = 0.99 * (1 - c01((u - 1) / 4.4));
      HUSH.forEach((w, i) => { n[w] = full[w] * (1 - ease((u - 0.2 - i * 0.52) / 0.7)); if (q > 0) n[w] = w === 'earth' ? full.earth * ease(q / 0.6) : full[w] * ease((q - 2.6 - i * 0.2) / 1.2); });
      cam = mix3([home[0] * 0.72, home[1] * 0.62, home[2] * 0.72], home, f); at = [0, 0, 0]; }
    return { t, n, cam, at, fix, beams, fog };
  };

  /* sounds: [second, [[note, delay, length, volume], ...]] */
  const CUES = [[0.7, [[130.8, 0, 5, 0.09]]], [1.6, [[329.6, 0, 2.4, 0.07], [493.9, 1.1, 4.5, 0.08]]]];
  LIT.forEach((w, i) => CUES.push([SHOTS.worlds + 0.9 + i * 0.62, [[[196, 220, 261.6, 293.7, 329.6, 392, 440][i], 0, 1.8, 0.055]]]));
  for (let i = 0; i < 10; i++) CUES.push([SHOTS.stars + 1.1 + i * 0.62, [[587.3 / Math.pow(1.0905, i), 0, 1.1, 0.05 - i * 0.002]]]);
  CUES.push([SHOTS.dark + 0.5, [[49, 0, 6.5, 0.16], [73.4, 0.4, 6, 0.08]]], [SHOTS.dark + 3.4, [[164.8, 0, 1.4, 0.05], [246.9, 1, 3, 0.05]]]);
  HUSH.forEach((w, i) => CUES.push([SHOTS.quiet + 0.4 + i * 0.52, [[[440, 392, 329.6, 293.7, 261.6, 220, 196, 130.8][i], 0, 0.9, 0.05]]]));
  CUES.push([SHOTS.speak + 0.1, [[329.6, 0, 2.4, 0.1], [493.9, 0.9, 5, 0.11], [130.8, 0, 5, 0.1]]]);
  CUES.sort((a, b) => a[0] - b[0]);

  let done = null, cue = 0, full = null, said = '';
  function words(t) {
    const w = WORDS.find((x) => t >= x[0] && t < x[1]), p = $('filmwords'), s = w ? w[2] : ''; if (s !== said) { said = s; if (s) p.textContent = s; }
    p.style.opacity = w ? Math.min(1, (t - w[0]) / 0.5, (w[1] - t) / 0.4).toFixed(2) : 0;
  }
  X.play = function (then) {
    done = then; X.t = 0; cue = 0; said = ''; X.on = true; X.still = false; Sfx.film = true; $('film').hidden = false; $('filmwords').textContent = '';
    const s = Rules.create(7); full = {}; for (const w of ORDER) full[w] = Rules.worldNoise(s, w); Scene.set(s); Scene.select(null); Scene.route = null; Scene.free(0, 0); Scene.fit();
    Scene.film = function (dt) {
      if (!X.hold && !document.hidden && !X.still) X.t += dt; const t = X.t; words(t);
      while (cue < CUES.length && CUES[cue][0] <= t) { if (t - CUES[cue][0] < 0.5) Sfx.tones(CUES[cue][1]); cue++; }
      if (t >= END) { X.stop(); return null; } const f = X.at(t, Scene.home(), full); let sum = 0; for (const w of ORDER) sum += f.n[w]; Sfx.noise(sum * (f.beams ? 0.35 : 1)); return f;
    };
  };
  X.stop = function () { if (!X.on) return; X.on = false; Scene.film = null; Sfx.film = false; $('film').hidden = true; try { localStorage.setItem('edge-film', '1'); } catch (e) { /* no storage: it plays again next time */ } const f = done; done = null; if (f) f(); };
  X.seen = function () { if (/[?&]skipintro\b/.test(location.search)) return true; try { return localStorage.getItem('edge-film') === '1'; } catch (e) { return false; } };
  X.jump = function (t) { X.t = t; X.still = true; };      /* for looking at one second: tests and stills */
  addEventListener('keydown', (e) => { if (!X.on || X.hold) return; if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); X.stop(); } }, true);
})();
