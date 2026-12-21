/* PROXIMA II: Passage. Sound: everything is synthesised with Web Audio (no samples), in the manner of Sotto's sound.js (a quiet stage after the sounds: a gentle low-pass, a compressor,
   a soft ceiling, so nothing is harsh or reaches full scale) and core/audio.js (the shared PROXIMA sound setting: the same localStorage key, so the Sound switch and the volume of the
   hub, the film and every part are one).  Pictures and rules never wait for it; nothing plays before a first click or key; muted, nothing is built.
   What it makes: footsteps on a steel deck (they vary, and a floor panel always rings the same note), doors (servo, rush of air, clunk), the lamp's relay, panel beeps, lockers, pickups,
   soft UI clicks, a stun rod, a blow, and an ambience of a low drone, ventilation and far machinery that answers dread and the lights.
   Every constant is TUNING (taste) or MODEL (the physics of the sound). The graph is built by graph(ctx) on any context, so tools/soundtest.js can render it offline and measure it.
   API: PassageSound.unlock() / play(name, opts) / step(info) / ambient(on) / mood({dread, lit}) / duck(seconds) / setMuted(b) / toggle() / setVolume(v) / muted / volume / graph(ctx) / at(ctx, g, name, t, opts). */
(function (root) {
  'use strict';
  const KEY = 'proxima-sound', clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const set = { mute: false, vol: 0.8 };
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) { set.mute = !!j.mute; if (typeof j.vol === 'number') set.vol = clamp(j.vol, 0, 1); } } catch (e) { /* no storage */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ mute: set.mute, vol: set.vol })); } catch (e) { /* none */ } };
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const hash2 = (x, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ---------- the stage after the sounds ---------- */
  const CEIL = 0.66;                                              // TUNING: the soft ceiling (-3.6 dBFS): nothing leaves the graph above it
  function graph(ctx, o) {
    o = o || {}; const g = { ctx, vars: {} };
    g.sfx = ctx.createGain(); g.sfx.gain.value = 0.9; g.amb = ctx.createGain(); g.amb.gain.value = 0.17; /* TUNING: the bed sits near -30 dBFS RMS, far under every event */ g.duck = ctx.createGain(); g.duck.gain.value = 1; g.amb.connect(g.duck);
    g.mix = ctx.createGain(); g.mix.gain.value = 0.9; g.sfx.connect(g.mix); g.duck.connect(g.mix);
    g.hp = ctx.createBiquadFilter(); g.hp.type = 'highpass'; g.hp.frequency.value = 30; g.hp.Q.value = 0.6;                         // nothing below 30 Hz: a small speaker only rattles at it
    g.warm = ctx.createBiquadFilter(); g.warm.type = 'lowpass'; g.warm.frequency.value = 4800; g.warm.Q.value = 0.5;               // no harsh highs (v1.0x: 7200 -> 4800 Hz, the whole top octave of every cue is gone)
    g.comp = ctx.createDynamicsCompressor(); g.comp.threshold.value = -20; g.comp.knee.value = 14; g.comp.ratio.value = 5; g.comp.attack.value = 0.004; g.comp.release.value = 0.22;
    g.ceil = ctx.createWaveShaper(); { const N = 2049, c = new Float32Array(N), K = 0.45; for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= K ? a : K + (CEIL - K) * Math.tanh((a - K) / (CEIL - K))); } g.ceil.curve = c; g.ceil.oversample = '2x'; }
    g.out = ctx.createGain(); g.out.gain.value = o.raw ? 1.1 : set.mute ? 0 : set.vol * set.vol * 1.1;                                   // the user's volume (squared: a slider feels even) and the switch
    g.mix.connect(g.hp); g.hp.connect(g.warm); g.warm.connect(g.comp); g.comp.connect(g.out); g.out.connect(g.ceil); g.ceil.connect(ctx.destination);      // the ceiling is last: at any volume nothing leaves above it
    const sr = ctx.sampleRate, R = rng(90210), mk = (secs, fn) => { const b = ctx.createBuffer(1, Math.floor(sr * secs), sr); fn(b.getChannelData(0)); return b; };
    g.nz = {
      white: mk(2.5, (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }),
      pink: mk(4, (d) => { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; } }),
      brown: mk(5, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (R() * 2 - 1)) / 1.02; d[i] = l * 3.5; } })
    };
    g.apply = () => { g.out.gain.setTargetAtTime(set.mute ? 0 : set.vol * set.vol * 1.1, ctx.currentTime, 0.04); };
    return g;
  }

  /* ---------- small instruments (each takes the time it starts at, so a context can be filled ahead, offline too) ---------- */
  function env(p, t, a, d, peak) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); return t + a + d + 0.06; }
  function osc(g, dest, t, o) {
    const c = g.ctx, v = c.createOscillator(), gn = c.createGain(); v.type = o.type || 'sine'; v.frequency.setValueAtTime(o.f, t); if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || o.d));
    const end = env(gn.gain, t, o.a == null ? 0.004 : o.a, o.d, o.g == null ? 0.2 : o.g); let last = v;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.5; last.connect(f); last = f; }
    last.connect(gn); let out = gn; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; gn.connect(p); out = p; } out.connect(dest); v.start(t); v.stop(end); return v;
  }
  function nz(g, dest, t, o) {
    const c = g.ctx, s = c.createBufferSource(), buf = g.nz[o.kind || 'white']; s.buffer = buf; s.loop = true; s.playbackRate.value = o.rate || 1;
    const gn = c.createGain(), end = env(gn.gain, t, o.a == null ? 0.003 : o.a, o.d, o.g == null ? 0.2 : o.g); let last = s;
    for (const fl of o.f || []) { const f = c.createBiquadFilter(); f.type = fl.t; f.frequency.setValueAtTime(fl.f, t); if (fl.to) f.frequency.exponentialRampToValueAtTime(fl.to, t + o.d); f.Q.value = fl.q == null ? 0.7 : fl.q; last.connect(f); last = f; }
    last.connect(gn); let out = gn; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; gn.connect(p); out = p; } out.connect(dest); s.start(t, (o.off || 0) % (buf.duration - 0.5)); s.stop(end); return s;
  }

  /* ---------- the sounds ---------- */
  /* the floors (TUNING): plate = the steel deck (the original foot); concrete = poured and worn, dull; tile = clinic tile, a sharp tick; soil = the planting trays, soft; vacuum = a boot heard through the suit, almost nothing */
  const SURFACES = {
    plate: { heel: 1, hlp: 420, hf: 1, ring: 1, rf: 1, rd: 1, toe: 1, tf: 1 },
    concrete: { heel: 1.05, hlp: 340, hf: 0.9, ring: 0.3, rf: 0.8, rd: 0.6, toe: 0.75, tf: 0.8 },
    tile: { heel: 0.6, hlp: 520, hf: 1.2, ring: 0.7, rf: 1.9, rd: 0.5, toe: 1.25, tf: 1.35 },
    soil: { heel: 0.75, hlp: 230, hf: 0.7, ring: 0, rf: 1, rd: 1, toe: 0.3, tf: 0.6 },
    vacuum: { heel: 0.3, hlp: 180, hf: 0.7, ring: 0, rf: 1, rd: 1, toe: 0.08, tf: 0.5 }
  };
  const FX = {
    /* a foot on a steel deck: a low thud of the heel into the plate, a short ring of the plate (a note of its own: each floor panel is tuned a little differently), a lighter toe tap after it.
       info: { run, x, z, n (step count) } */
    step(g, t, o) {
      o = o || {}; const R = rng(((o.n || 0) * 2654435761) >>> 0 || 7), run = o.run ? 1 : 0, panel = hash2(Math.floor((o.x || 0) / 1.2), Math.floor((o.z || 0) / 1.2));
      const SF = SURFACES[o.surf] || SURFACES.plate;      // third playthrough: one steel-deck foot everywhere; now the floor of the room sets the heel, the ring of the plate and the toe (TUNING, measured by tools/stepsound.js)
      const ring = (520 + panel * 520) * SF.rf, lvl = (0.8 + R() * 0.3) * (run ? 1.25 : 1) * (o.lv || 1), side = (o.n || 0) % 2 ? 0.14 : -0.14, pit = 0.92 + R() * 0.16;
      const f0 = (84 + panel * 40) * pit * SF.hf;
      osc(g, g.sfx, t, { f: f0 * 1.7, to: f0 * 0.75, d: 0.1, a: 0.002, g: 0.24 * lvl * SF.heel, lp: SF.hlp, pan: side });                                      // the heel into the plate
      nz(g, g.sfx, t, { kind: 'brown', d: 0.09, a: 0.002, g: 0.3 * lvl * SF.heel, f: [{ t: 'lowpass', f: SF.hlp * 1.14 * pit, q: 0.6 }], off: R() * 3, pan: side });
      if (SF.ring > 0) nz(g, g.sfx, t, { kind: 'pink', d: 0.17 * SF.rd, a: 0.004, g: 0.32 * lvl * SF.ring, f: [{ t: 'bandpass', f: ring * pit, q: 6 }, { t: 'lowpass', f: 2600 }], off: R() * 3, pan: side });      // the plate rings
      if (SF.ring > 0) osc(g, g.sfx, t + 0.004, { f: ring * pit * 0.5, d: 0.14 * SF.rd, a: 0.003, g: 0.035 * lvl * SF.ring, lp: 1400, pan: side });
      nz(g, g.sfx, t + (run ? 0.05 : 0.075), { kind: 'pink', d: 0.045, a: 0.002, g: 0.42 * lvl * SF.toe, f: [{ t: 'bandpass', f: 950 * pit * SF.tf, q: 0.8 }, { t: 'lowpass', f: 1900 * SF.tf }], off: R() * 3, pan: side });     // the toe
    },
    /* a door: a servo (its pitch follows the leaf), a rush of air, and at the end of the travel a clunk with a short ring of the frame */
    door(g, t, o) {
      const close = o && o.close, dur = 0.55; const a = close ? 96 : 62, b = close ? 62 : 96;
      nz(g, g.sfx, t, { kind: 'pink', d: dur, a: dur * 0.4, g: 0.36, f: [{ t: 'bandpass', f: close ? 1100 : 260, to: close ? 260 : 1100, q: 0.8 }, { t: 'lowpass', f: 2400 }] });
      osc(g, g.sfx, t, { f: a, to: b, d: dur, a: 0.08, g: 0.075, type: 'sawtooth', lp: 360 }); osc(g, g.sfx, t, { f: a * 2, to: b * 2, d: dur, a: 0.1, g: 0.03, lp: 500 });
      const e = t + dur - 0.02;
      osc(g, g.sfx, e, { f: 74, to: 40, d: 0.22, a: 0.002, g: 0.55, lp: 300 }); nz(g, g.sfx, e, { kind: 'brown', d: 0.14, a: 0.002, g: 0.5, f: [{ t: 'lowpass', f: 330 }] });
      nz(g, g.sfx, e, { kind: 'pink', d: 0.34, a: 0.002, g: 0.12, f: [{ t: 'bandpass', f: 520, q: 9 }, { t: 'lowpass', f: 2200 }] }); osc(g, g.sfx, e, { f: 415, d: 0.25, g: 0.018, lp: 1500 }); osc(g, g.sfx, e, { f: 652, d: 0.17, g: 0.012, lp: 1500 });
    },
    /* the hand lamp: the relay's click and its low knock, and on switching on a filament's warm-up */
    lamp(g, t, o) {
      const on = !(o && o.off);
      nz(g, g.sfx, t, { kind: 'white', d: 0.012, a: 0.001, g: 0.13, f: [{ t: 'bandpass', f: 2300, q: 1.1 }, { t: 'lowpass', f: 3600 }] });
      osc(g, g.sfx, t + 0.006, { f: on ? 210 : 160, to: on ? 140 : 95, d: 0.06, a: 0.002, g: 0.3, lp: 600 });
      if (on) osc(g, g.sfx, t + 0.03, { f: 110, to: 190, d: 0.32, a: 0.08, g: 0.035, lp: 700 });
    },
    /* v1.0x relaxing pass (the author found the cues alarm-like): no square or bright triangle edge, every note starts with a slow attack (25 to 60 ms, no click), is a plain sine low-passed at 1.1 to 1.8 kHz,
       sits an octave or more lower than before (ok 880/1320 Hz -> 392/523 Hz), and rings out longer and quieter. Nothing repeats at a fixed pace: play() spaces these cues at least 0.35 s apart. TUNING. */
    beep(g, t, o) {
      const k = (o && o.kind) || 'ok';
      if (k === 'ok') { osc(g, g.sfx, t, { f: 392, d: 0.5, a: 0.04, g: 0.07, lp: 1400 }); osc(g, g.sfx, t + 0.16, { f: 523, d: 0.7, a: 0.05, g: 0.06, lp: 1400 }); }
      else if (k === 'key') osc(g, g.sfx, t, { f: 330 + (((o && o.n) || 0) % 5) * 22, d: 0.22, a: 0.025, g: 0.06, lp: 1100 });
      else if (k === 'deny') { osc(g, g.sfx, t, { f: 196, to: 185, d: 0.4, a: 0.05, g: 0.09, lp: 700 }); osc(g, g.sfx, t + 0.22, { f: 165, to: 156, d: 0.5, a: 0.05, g: 0.09, lp: 700 }); }
      else if (k === 'chirp') { osc(g, g.sfx, t, { f: 440, to: 494, d: 0.4, a: 0.05, g: 0.05, lp: 1300 }); }
    },
    /* a locker: the hinge's creak, the door's hollow knock and the latch */
    locker(g, t, o) {
      const close = o && o.close;
      osc(g, g.sfx, t, { f: close ? 120 : 150, to: close ? 168 : 105, d: 0.34, a: 0.06, g: 0.04, type: 'sawtooth', lp: 520 });
      nz(g, g.sfx, t, { kind: 'pink', d: 0.34, a: 0.1, g: 0.04, f: [{ t: 'bandpass', f: 520, to: 430, q: 5 }, { t: 'lowpass', f: 1400 }] });
      const k = t + 0.3; nz(g, g.sfx, k, { kind: 'white', d: 0.02, a: 0.001, g: 0.14, f: [{ t: 'bandpass', f: 1700, q: 2.5 }, { t: 'lowpass', f: 2600 }] });
      for (const [f, d, gg] of [[205, 0.5, 0.1], [338, 0.4, 0.06], [556, 0.3, 0.04], [790, 0.2, 0.025]]) osc(g, g.sfx, k + 0.004, { f, d, a: 0.002, g: gg, lp: 1800 });
      osc(g, g.sfx, k, { f: 90, to: 55, d: 0.14, a: 0.002, g: 0.3, lp: 300 });
    },
    pick(g, t) { osc(g, g.sfx, t, { f: 392, d: 0.45, a: 0.03, g: 0.08, lp: 1500 }); osc(g, g.sfx, t + 0.12, { f: 587, d: 0.6, a: 0.04, g: 0.06, lp: 1500 }); },
    click(g, t) { osc(g, g.sfx, t, { f: 420, to: 330, d: 0.07, a: 0.012, g: 0.08, lp: 1200 }); nz(g, g.sfx, t, { kind: 'pink', d: 0.012, a: 0.001, g: 0.05, f: [{ t: 'lowpass', f: 1800 }] }); },
    hover(g, t) { osc(g, g.sfx, t, { f: 520, d: 0.08, a: 0.02, g: 0.015, lp: 1000 }); },
    hit(g, t) { osc(g, g.sfx, t, { f: 95, to: 38, d: 0.3, a: 0.002, g: 0.6, lp: 400 }); nz(g, g.sfx, t, { kind: 'brown', d: 0.22, a: 0.002, g: 0.55, f: [{ t: 'lowpass', f: 700 }] }); nz(g, g.sfx, t, { kind: 'pink', d: 0.1, a: 0.002, g: 0.1, f: [{ t: 'bandpass', f: 1100, q: 1 }, { t: 'lowpass', f: 2400 }] }); },
    rod(g, t) { const R = rng(31); for (let i = 0; i < 7; i++) nz(g, g.sfx, t + i * 0.032 + R() * 0.02, { kind: 'white', d: 0.016, a: 0.001, g: 0.1 + R() * 0.06, f: [{ t: 'bandpass', f: 1500 + R() * 1500, q: 2 }, { t: 'lowpass', f: 3800 }] }); osc(g, g.sfx, t, { f: 140, to: 70, d: 0.34, a: 0.01, g: 0.12, type: 'sawtooth', lp: 380 }); },
    sting(g, t) { osc(g, g.sfx, t, { f: 55, to: 44, d: 1.3, a: 0.25, g: 0.14, type: 'sawtooth', lp: 240 }); osc(g, g.sfx, t, { f: 82, to: 66, d: 1.3, a: 0.3, g: 0.06, lp: 260 }); nz(g, g.sfx, t, { kind: 'pink', d: 0.9, a: 0.3, g: 0.05, f: [{ t: 'bandpass', f: 700, to: 420, q: 1.2 }, { t: 'lowpass', f: 1500 }] }); },
    bang(g, t) { nz(g, g.sfx, t, { kind: 'brown', d: 0.6, a: 0.003, g: 0.6, f: [{ t: 'lowpass', f: 520, to: 140 }] }); osc(g, g.sfx, t, { f: 64, to: 30, d: 0.5, a: 0.003, g: 0.5, lp: 260 }); },
    phantom(g, t, o) { const R = rng(((o && o.n) || 1) * 77); nz(g, g.sfx, t, { kind: 'pink', d: 0.7, a: 0.3, g: 0.06, f: [{ t: 'bandpass', f: 800 + R() * 500, to: 380, q: 2 }, { t: 'lowpass', f: 1600 }], pan: R() * 1.2 - 0.6 }); osc(g, g.sfx, t + 0.35, { f: 160 + R() * 60, to: 120, d: 0.12, a: 0.004, g: 0.12, lp: 500 }); },
    heart(g, t) { for (const k of [0, 0.34]) { osc(g, g.sfx, t + k, { f: 62, to: 40, d: 0.2, a: 0.004, g: 0.5, lp: 180 }); nz(g, g.sfx, t + k, { kind: 'brown', d: 0.12, a: 0.003, g: 0.25, f: [{ t: 'lowpass', f: 220 }] }); } },
    /* session 7: the council had no sound of its own. matter = a matter lands on the desk (paper, then a low bell); year = the quarters turning over (two clock ticks and a deep, slow swell);
       verdict = the case is closed (three falling notes under a knock); arrive / fail = the two kinds of end (a warm rising chord; a low detuned fall); chair = you sit (a creak and a soft thud). All TUNING, quiet. */
    matter(g, t) { nz(g, g.sfx, t, { kind: 'pink', d: 0.22, a: 0.02, g: 0.1, f: [{ t: 'bandpass', f: 3200, to: 1800, q: 1.2 }, { t: 'lowpass', f: 4200 }] }); osc(g, g.sfx, t + 0.16, { f: 196, d: 1.1, a: 0.01, g: 0.12, lp: 900 }); osc(g, g.sfx, t + 0.16, { f: 392, d: 0.8, a: 0.01, g: 0.04, lp: 1200 }); osc(g, g.sfx, t + 0.16, { f: 590, d: 0.5, a: 0.01, g: 0.02, lp: 1500 }); },
    year(g, t) { for (const k of [0, 0.4]) { osc(g, g.sfx, t + k, { f: 440, to: 392, d: 0.3, a: 0.04, g: 0.05, lp: 1100 }); } osc(g, g.sfx, t + 0.3, { f: 58, to: 74, d: 1.4, a: 0.5, g: 0.22, lp: 200 }); nz(g, g.sfx, t + 0.3, { kind: 'brown', d: 1.3, a: 0.5, g: 0.2, f: [{ t: 'lowpass', f: 260 }] }); },
    verdict(g, t) { osc(g, g.sfx, t, { f: 80, to: 48, d: 0.25, a: 0.002, g: 0.4, lp: 260 }); [[392, 0.12], [330, 0.34], [262, 0.58]].forEach(([f, d]) => { osc(g, g.sfx, t + d, { f, d: 0.8, a: 0.006, g: 0.11, lp: 1800 }); osc(g, g.sfx, t + d, { f: f * 2.01, d: 0.5, a: 0.006, g: 0.03, lp: 2400 }); }); },
    arrive(g, t) { [[196, 0], [247, 0.18], [294, 0.36], [392, 0.54], [494, 0.72]].forEach(([f, d]) => { osc(g, g.sfx, t + d, { f, d: 2.6, a: 0.5, g: 0.09, lp: 2200 }); osc(g, g.sfx, t + d, { f: f * 2, d: 2.0, a: 0.6, g: 0.025, lp: 2600 }); }); nz(g, g.sfx, t, { kind: 'pink', d: 3, a: 1.2, g: 0.04, f: [{ t: 'bandpass', f: 1800, q: 0.7 }, { t: 'lowpass', f: 3200 }] }); },
    fail(g, t) { osc(g, g.sfx, t, { f: 110, to: 52, d: 3.2, a: 0.05, g: 0.2, type: 'sawtooth', lp: 260 }); osc(g, g.sfx, t, { f: 116, to: 49, d: 3.2, a: 0.05, g: 0.14, type: 'sawtooth', lp: 240 }); osc(g, g.sfx, t + 0.05, { f: 55, to: 36, d: 2.6, a: 0.2, g: 0.3, lp: 150 }); nz(g, g.sfx, t, { kind: 'brown', d: 2.8, a: 0.4, g: 0.25, f: [{ t: 'lowpass', f: 300, to: 90 }] }); },
    chair(g, t) { osc(g, g.sfx, t, { f: 130, to: 175, d: 0.32, a: 0.08, g: 0.035, type: 'sawtooth', lp: 480 }); nz(g, g.sfx, t + 0.2, { kind: 'brown', d: 0.14, a: 0.004, g: 0.4, f: [{ t: 'lowpass', f: 380 }] }); osc(g, g.sfx, t + 0.2, { f: 82, to: 50, d: 0.2, a: 0.003, g: 0.3, lp: 240 }); },
    fault(g, t) { osc(g, g.sfx, t, { f: 294, d: 0.7, a: 0.08, g: 0.06, lp: 900 }); osc(g, g.sfx, t + 0.4, { f: 247, d: 0.9, a: 0.1, g: 0.05, lp: 900 }); }
  };
  const ALIAS = { door_open: ['door', {}], door_close: ['door', { close: true }], lamp_off: ['lamp', { off: true }], ok: ['beep', { kind: 'ok' }], key: ['beep', { kind: 'key' }], deny: ['beep', { kind: 'deny' }], chirp: ['beep', { kind: 'chirp' }], hide: ['locker', { close: true }], unhide: ['locker', {}] };
  /* where each sound sits in the mix (TUNING; measured by tools/soundtest.js): the footstep is the commonest sound and the quietest, a door or a locker is a body of metal moving, a blow is the loudest */
  const LEVEL = { step: 0.3, door: 0.5, lamp: 0.7, beep: 0.8, locker: 0.55, pick: 0.9, click: 0.9, hover: 1, hit: 0.75, rod: 1, sting: 0.8, bang: 0.7, phantom: 1, fault: 1, heart: 0.9, matter: 0.7, year: 0.8, verdict: 0.7, arrive: 0.7, fail: 0.8, chair: 0.7 };
  const at = (ctx, g, name, t, opts) => {
    let key = name, fn = FX[name], o = opts; if (!fn && ALIAS[name]) { key = ALIAS[name][0]; fn = FX[key]; o = Object.assign({}, ALIAS[name][1], opts); } if (!fn) return;
    const lv = ctx.createGain(); lv.gain.value = (LEVEL[key] || 1) * ((o && o.lv) || 1); lv.connect(g.sfx); const gg = Object.create(g); gg.sfx = lv; fn(gg, t, o);
  };

  /* ---------- the ambience: a drone, the air in the ducts, and machinery a long way off ---------- */
  /* the seam between two 24 s beds (third playthrough, measured by tools/looptest.js): the old bed used to decay as an exponential (tau .9) under a linear ramp of the new one, which dipped the level by up to 6 dB at the join,
     and its oscillators were cut at 24.1 s while still at 5% (a click in the dark mix). Now both follow a quarter sine over the same XFADE_T seconds, the old one finished before it stops. TUNING. */
  const XFADE_T = 2.4, XFADE_IN = new Float32Array(128), XFADE_OUT = new Float32Array(128); for (let i = 0; i < 128; i++) { XFADE_IN[i] = Math.max(0.0001, Math.pow(Math.sin(i / 127 * Math.PI / 2), 0.8)); XFADE_OUT[i] = Math.pow(Math.cos(i / 127 * Math.PI / 2), 0.8); }
  function fadeOut(bed, t, c) { const p = bed.gain.gain; try { p.cancelScheduledValues(t); p.setValueAtTime(1, t); p.setValueCurveAtTime(XFADE_OUT, t, XFADE_T); } catch (e) { /* already done */ } }
  function ambience(g, t0, secs, o) {
    o = o || {}; const c = g.ctx, d = o.dread || 0, lit = o.lit !== false, nodes = [];
    const gd = c.createGain(); gd.gain.value = 0; gd.gain.setValueAtTime(0.0001, t0); gd.gain.setValueCurveAtTime(XFADE_IN, t0, Math.min(XFADE_T, secs * 0.3)); gd.connect(g.amb);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260 + d * 160; lp.Q.value = 0.6; lp.connect(gd);
    const dr = c.createGain(); dr.gain.value = 0.2; dr.connect(lp);
    [[55, 0.5, 0], [55.45, 0.4, 0], [82.4, 0.2, 0], [110.3, 0.1, 0], [41.2, 0.28, 0]].forEach(([f, v], i) => { const s = c.createOscillator(), q = c.createGain(); s.type = 'sine'; s.frequency.value = f * (lit ? 1 : 0.95); q.gain.value = v * (i === 3 ? 0.7 : 1); s.connect(q); q.connect(dr); s.start(t0); s.stop(t0 + secs + 0.1); nodes.push(s); });
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(dr.gain); lfo.start(t0); lfo.stop(t0 + secs + 0.1);
    const vent = c.createBufferSource(); vent.buffer = g.nz.pink; vent.loop = true; vent.loopStart = 0; const vb = c.createBiquadFilter(); vb.type = 'bandpass'; vb.frequency.value = 190; vb.Q.value = 0.5; const vl = c.createBiquadFilter(); vl.type = 'lowpass'; vl.frequency.value = 650; const vg = c.createGain(); vg.gain.value = 0.2;
    vent.connect(vb); vb.connect(vl); vl.connect(vg); vg.connect(gd); vent.start(t0); vent.stop(t0 + secs + 0.1);
    const l2 = c.createOscillator(), l2g = c.createGain(); l2.frequency.value = 0.13; l2g.gain.value = 0.07; l2.connect(l2g); l2g.connect(vg.gain); l2.start(t0); l2.stop(t0 + secs + 0.1);
    // far machinery: a slow low chug, now and then a far clank
    const R = rng(4242 + (o.seed || 0)); let t = t0 + 0.5;
    while (t < t0 + secs - 0.3) {
      const per = 0.62 + R() * 0.05; for (let k = 0; k < 3 + ((R() * 6) | 0) && t < t0 + secs - 0.3; k++, t += per) {
        const lv = (lit ? 1 : 0.7) * (0.85 + R() * 0.3); osc(g, gd, t, { f: 47, to: 36, d: 0.2, a: 0.012, g: 0.07 * lv, lp: 140 }); nz(g, gd, t, { kind: 'brown', d: 0.16, a: 0.012, g: 0.07 * lv, f: [{ t: 'lowpass', f: 150 }], off: R() * 3 });
      }
      t += 1.5 + R() * 4;
      if (R() < 0.45 && t < t0 + secs - 1) { const f = 140 + R() * 100, pan = R() * 1.4 - 0.7; for (const [m, dd, gg] of [[1, 1.3, 0.045], [2.31, 0.8, 0.02], [3.7, 0.5, 0.01]]) osc(g, gd, t, { f: f * m, d: dd, a: 0.004, g: gg, lp: 700, pan }); nz(g, gd, t, { kind: 'brown', d: 0.1, a: 0.002, g: 0.05, f: [{ t: 'lowpass', f: 300 }], pan }); t += 3 + R() * 6; }
    }
    return { gain: gd, lp, drone: dr };
  }

  /* ---------- the live engine ---------- */
  let ctx = null, G = null, amb = null, ambTimer = 0, wantAmb = false, mood = { dread: 0, lit: true }, duckT = 0, lastPlay = {}, stepN = 0, wired = false;
  function ensure() {
    if (G) return true; const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    try { ctx = new C({ latencyHint: (window.Mobile && window.Mobile.phone) ? 'playback' : 'interactive' }); } catch (e) { try { ctx = new C(); } catch (e2) { return false; } }
    G = graph(ctx); return true;
  }
  const running = () => !!ctx && ctx.state === 'running';
  function unlock() {
    if (set.mute && !G) { /* muted: nothing is built until the switch is turned on */ return Promise.resolve(false); }
    if (!ensure()) return Promise.resolve(false);
    const go = ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => { /* refused */ });
    return go.then(() => { if (wantAmb) startAmbience(); return running(); });
  }
  function startAmbience() { if (!running() || set.mute || amb) return; amb = ambience(G, ctx.currentTime + 0.05, 24, mood); amb.t = ctx.currentTime; clearTimeout(ambTimer); ambTimer = setTimeout(() => { const old = amb; amb = null; if (old) fadeOut(old, ctx.currentTime); if (wantAmb) { startAmbience(); } }, 21500); }      // a 24 s bed laid end to end with a 2.5 s overlap
  function ambientOn(on) { wantAmb = !!on; if (!on) { clearTimeout(ambTimer); if (amb && ctx) { try { amb.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5); } catch (e) { /* gone */ } } amb = null; } else if (running()) startAmbience(); }
  function setMood(m) { Object.assign(mood, m || {}); if (amb && ctx) { const k = clamp(mood.dread || 0, 0, 100) / 100; amb.lp.frequency.setTargetAtTime(260 + k * 200, ctx.currentTime, 0.5); amb.drone.gain.setTargetAtTime(0.2 + k * 0.1, ctx.currentTime, 0.8); } }
  const SOFT = { key: 1, ok: 1, chirp: 1, deny: 1, pick: 1, fault: 1, click: 1, hover: 1, year: 1 };     // cues that must never stutter into a repeating beep
  function play(name, opts) {
    if (set.mute || !running()) return; const now = ctx.currentTime;
    if (lastPlay[name] && now - lastPlay[name] < (name === 'step' ? 0.12 : SOFT[name] ? 0.35 : 0.05)) return; lastPlay[name] = now;
    at(ctx, G, name, now + 0.005, opts);
  }
  function step(info) { info = info || {}; stepN++; play('step', Object.assign({ n: stepN }, info)); }
  /* the sounds under speech or a line on screen: the ambience steps back for a moment (TUNING: 8 dB) and returns */
  function duck(sec) { if (!G) return; const t = ctx.currentTime; G.duck.gain.cancelScheduledValues(t); G.duck.gain.setTargetAtTime(0.4, t, 0.08); G.duck.gain.setTargetAtTime(1, t + (sec || 2.5), 0.6); }
  function sync() { if (!ctx) return; if (document.hidden || (window.Mobile && window.Mobile.blocked) || set.mute) { if (ctx.state === 'running') setTimeout(() => { if (ctx.state === 'running' && (document.hidden || set.mute)) ctx.suspend().catch(() => { /* none */ }); }, set.mute ? 150 : 0); } else if (ctx.state === 'suspended') ctx.resume().catch(() => { /* needs a gesture */ }); }
  document.addEventListener('visibilitychange', sync);
  const api = {
    graph, at, FX, ambience, fadeOut, rng, unlock, play, step, duck, mood: setMood, ambient: ambientOn, CEIL,
    get muted() { return set.mute; }, get volume() { return set.vol; }, get running() { return running(); }, get ctx() { return ctx; }, get g() { return G; }, SURFACES, debug: () => ({ duck: G ? +G.duck.gain.value.toFixed(3) : null, amb: !!amb, running: running(), t: ctx ? ctx.currentTime : 0, steps: stepN }),
    setMuted(b) { set.mute = !!b; save(); if (G) G.apply(); if (!set.mute) { unlock(); } else { clearTimeout(ambTimer); amb = null; } sync(); try { dispatchEvent(new CustomEvent('proxima-sound', { detail: { mute: set.mute, vol: set.vol } })); } catch (e) { /* none */ } },
    toggle() { api.setMuted(!set.mute); return !set.mute; },
    setVolume(v) { set.vol = clamp(+v || 0, 0, 1); save(); if (G) G.apply(); }
  };
  root.PassageSound = api;
  void wired;
})(window);
