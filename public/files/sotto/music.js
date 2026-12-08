/* The soundtrack of Sotto: seven pieces written for it, played by small synthesised instruments.
 * One tune runs through them all, the four falling notes of the opening film (A, G, F, E).
 *
 *   menu      "The Key"          the title screen
 *   day       "Day Watch"        ordinary work
 *   night     "Lamps Low"        the sleeping refuge
 *   tension   "Something Breaks" a failure, or a store running out
 *   decision  "Your Answer"      a question is waiting
 *   won       "The Doors Hold"   a year survived
 *   lost      "Silence Below"    a run that ends
 *
 * Each is built bar by bar just ahead of the sound, so it costs little and can change at any moment. */
(function () {
  'use strict';

  /* ---------- notes ---------- */
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const hz = name => {                                   // "A4", "Bb2", "C#5"
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return 440 * Math.pow(2, ((+m[3] + 1) * 12 + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) - 69) / 12);
  };
  /* chords: the bass note, then the three or four voices above it */
  const CH = {
    Dm: ['D2', 'D3', 'F3', 'A3'], Bb: ['Bb1', 'D3', 'F3', 'Bb3'], F: ['F2', 'C3', 'F3', 'A3'], C: ['C2', 'C3', 'E3', 'G3'],
    Gm: ['G1', 'D3', 'G3', 'Bb3'], A: ['A1', 'C#3', 'E3', 'A3'], Am: ['A1', 'C3', 'E3', 'A3'], Asus: ['A1', 'D3', 'E3', 'A3'],
    Dm9: ['D2', 'F3', 'A3', 'E4'], BbM7: ['Bb1', 'D3', 'F3', 'A3'], Gm7: ['G1', 'Bb2', 'D3', 'F3'], A7s: ['A1', 'D3', 'E3', 'G3'],
    Csus: ['C2', 'F3', 'G3', 'C4'], Eb: ['Eb2', 'Eb3', 'G3', 'Bb3'],
    D: ['D2', 'D3', 'F#3', 'A3'], Am7: ['A1', 'C#3', 'E3', 'A3'], Bm: ['B1', 'D3', 'F#3', 'B3'], G: ['G1', 'D3', 'G3', 'B3']
  };

  /* ---------- instruments ---------- */
  function Band(ac, out, lean) {
    const noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.4), ac.sampleRate);
    { const d = noise.getChannelData(0); let x = 7; for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823.5 - 1; } }
    const voice = (type, f, t, end, dest, detune) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
      o.connect(dest); o.start(t); o.stop(end); return o;
    };
    const shaped = (t, v, attack, hold, end) => {
      // silent before its own start too: a gain is 1 until its first event, and a voice started between two samples
      // sounds one sample early, at full level (a click on every note)
      const g = ac.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack);
      if (hold > attack) g.gain.setValueAtTime(v, t + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, end); g.connect(out); return g;
    };
    const low = (f, q, dest) => { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = q || 0.7; l.connect(dest); return l; };
    const bin = (o, node) => { o.onended = () => node.disconnect(); };
    return {
      /* a soft felt piano */
      piano(n, t, v, len) {
        const f = hz(n), dur = len || 2.4, g = shaped(t, v, 0.008, 0, t + dur), l = low(Math.min(5200, f * 6), 0.4, g);
        l.frequency.setValueAtTime(Math.min(5200, f * 7), t); l.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.6), t + dur);
        bin(voice('triangle', f, t, t + dur, l), g);
        const upper = ac.createGain(); upper.gain.setValueAtTime(0.28, t); upper.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.5); upper.connect(l);
        voice('sine', f * 2.003, t, t + dur, upper);
      },
      /* a plucked string */
      pluck(n, t, v, bright) {
        const f = hz(n), dur = 0.55, g = shaped(t, v, 0.004, 0, t + dur), l = low(f * (bright || 6), 3, g);
        l.frequency.setValueAtTime(f * (bright || 6), t); l.frequency.exponentialRampToValueAtTime(f * 1.1, t + 0.28);
        bin(voice('sawtooth', f, t, t + dur, l), g);
      },
      /* bowed strings, slow to speak */
      strings(notes, t, dur, v, open) {
        const g = shaped(t, v, dur * 0.35, dur * 0.75, t + dur + 0.35), l = low(open || 900, 0.5, g);
        let first = null;
        for (const n of notes) for (const d of lean ? [3] : [-7, 6]) first = voice('sawtooth', hz(n), t, t + dur + 0.4, l, d);
        bin(first, g);
      },
      /* bass with enough above it to be heard on a small speaker */
      bass(n, t, dur, v) {
        const f = hz(n), g = shaped(t, v, 0.03, dur * 0.6, t + dur), l = low(520, 0.6, g);
        bin(voice('triangle', f, t, t + dur, l), g);
        voice('sine', f * 2, t, t + dur, l);
      },
      bell(n, t, v) {
        const f = hz(n), g = shaped(t, v, 0.004, 0, t + 3.2);
        bin(voice('sine', f, t, t + 3.2, g), g);
        const h = ac.createGain(); h.gain.setValueAtTime(0.35, t); h.gain.exponentialRampToValueAtTime(0.001, t + 1); h.connect(g);
        voice('sine', f * 2.76, t, t + 1.1, h);
      },
      /* the heart of the machines */
      drum(t, v) {
        const g = shaped(t, v, 0.004, 0, t + 0.42), o = voice('sine', 150, t, t + 0.45, g);
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.22); bin(o, g);
      },
      brush(t, v, high) {
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = shaped(t, v, 0.006, 0, t + 0.16);
        s.buffer = noise; f.type = 'highpass'; f.frequency.value = high || 5200; s.connect(f); f.connect(g); s.start(t); s.stop(t + 0.2); bin(s, g);
      }
    };
  }

  /* ---------- the pieces ----------
     bar(band, t, i, beat, pass): i is the bar within the form, beat the length of a beat in seconds,
     pass counts the times round, so the second time through is not the same as the first */
  const TUNE = ['A4', 'G4', 'F4', 'E4'];
  const PIECES = {
    menu: {
      bpm: 66, chords: 'Dm Bb F C Dm Bb Gm A Dm F C G Bb Gm Asus A',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch];
        b.strings([x, y, z], t, beat * 4, 0.016, 700 + (i % 8) * 60);
        b.bass(root.replace('1', '2'), t, beat * 3.6, 0.07);
        const arp = [x, z, y, z, x, z, y, z];
        for (let k = 0; k < 8; k++) b.piano(arp[k], t + k * beat / 2 + (k % 2 ? 0.012 : 0), 0.028 + (k === 0 ? 0.012 : 0), 1.4);
        if (i < 4) b.piano(TUNE[i], t + beat * (i % 2), 0.11, 3.2);                         // the tune, one note a bar
        else if (i < 8) { b.piano(TUNE[i - 4], t, 0.1, 2.4); b.piano(['C5', 'Bb4', 'Bb4', 'C#5'][i - 4], t + beat * 2, 0.07, 2.2); }
        else if (i < 12) { const line = [['D5', 'F5'], ['C5', 'A4'], ['G4', 'C5'], ['B4', 'D5']][i - 8]; b.piano(line[0], t, 0.1, 2.2); b.piano(line[1], t + beat * 2.5, 0.07, 1.8); if (pass % 2) b.bell(line[1], t + beat * 3, 0.025); }
        else { const line = ['D5', 'Bb4', 'A4', 'E5'][i - 12]; b.piano(line, t, 0.09, 3.4); if (i === 15) b.piano('C#5', t + beat * 2, 0.07, 2.2); }
        if (pass % 2 && i % 4 === 3) b.bell(['A5', 'G5', 'D6', 'E6'][(i - 3) / 4], t + beat * 3.5, 0.02);
      }
    },
    day: {
      bpm: 88, chords: 'Dm Am Bb F Gm Dm Asus A Bb C Am Dm Gm Bb Csus C',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch], up = n => n.replace(/\d/, d => +d + 1);
        const section = Math.floor(i / 4);
        const shapes = [[x, z, y, z, up(x), z, y, z], [x, y, z, up(x), z, y, z, y], [up(x), z, y, x, y, z, up(x), z], [x, z, up(x), up(y), up(x), z, y, z]];
        const shape = shapes[(section + pass) % 4];
        for (let k = 0; k < 8; k++) b.pluck(shape[k], t + k * beat / 2, 0.019 + (k % 4 === 0 ? 0.008 : 0), 5);
        b.strings([x, y, z], t, beat * 4, 0.0085, 800);
        b.bass(root.replace('1', '2'), t, beat * 1.7, 0.075); b.bass(root.replace('1', '2'), t + beat * 2.5, beat * 1.2, 0.05);
        if (section > 0) { b.drum(t, 0.055); b.brush(t + beat, 0.012); b.brush(t + beat * 3, 0.016); if (section > 1) { b.brush(t + beat * 1.5, 0.007); b.brush(t + beat * 3.5, 0.007); } }
        // a tune that comes and goes: bells first, then the piano
        if (section === 1 && i % 2 === 0) b.bell(['D5', 'A5'][(i / 2) % 2], t + beat * 2, 0.028);
        if (section === 2) { const line = [['F5', 'D5'], ['E5', 'G5'], ['E5', 'C5'], ['D5', 'A4']][i % 4]; b.piano(line[0], t, 0.06, 1.8); b.piano(line[1], t + beat * 1.5, 0.045, 1.8); }
        if (section === 3 && pass % 2 === 0) b.piano(TUNE[i % 4], t + beat, 0.07, 2.4);
        if (section === 3 && pass % 2 === 1) b.bell(['D5', 'F5', 'G5', 'E5'][i % 4], t + beat * 1.5, 0.026);
      }
    },
    night: {
      bpm: 56, chords: 'Dm9 BbM7 Gm7 A7s Dm9 F Gm7 A7s',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch];
        b.strings([x, y, z], t, beat * 4, 0.012, 560);
        b.bass(root.replace('1', '2'), t, beat * 3.8, 0.05);
        const scale = ['A4', 'C5', 'D5', 'E5', 'F5', 'A5'], pick = k => scale[(i * 5 + k * 3 + pass * 2) % scale.length];
        b.bell(pick(0), t + beat * 0.5, 0.03);
        if (i % 2) b.piano(pick(1), t + beat * 2.5, 0.04, 3);
        if (i % 4 === 3) { b.bell('E5', t + beat * 2, 0.022); b.bell('D5', t + beat * 3, 0.018); }
      }
    },
    tension: {
      bpm: 102, chords: 'Dm Dm Bb A Gm Gm A A',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch], low = root.replace('1', '2');
        for (let k = 0; k < 8; k++) b.pluck([low, low, x, low, low, y, low, x][k], t + k * beat / 2, 0.036 + (k % 2 ? 0 : 0.012), 7);
        b.drum(t, 0.14); b.drum(t + beat * 0.5, 0.08); b.drum(t + beat * 2, 0.11); if (i % 4 === 3) { b.drum(t + beat * 3, 0.09); b.drum(t + beat * 3.5, 0.11); }
        for (let k = 0; k < 8; k++) b.brush(t + k * beat / 2, k % 2 ? 0.014 : 0.007, 6800);
        b.strings([x, y, z], t, beat * 4, 0.011 + (i % 4) * 0.003, 700 + (i % 4) * 400);
        if (i % 2 === 0) b.strings([['A4', 'A4', 'Bb4', 'C#5'][i / 2]], t, beat * 7.6, 0.012, 2200);
        if (i >= 4 && pass % 2 === 0) b.piano(TUNE[i % 4], t + beat * 1, 0.075, 1.6);
        if (i >= 4 && pass % 2 === 1) { b.bell(TUNE[i % 4].replace('4', '5'), t, 0.02); b.bell(TUNE[i % 4].replace('4', '5'), t + beat * 2, 0.016); }
      }
    },
    decision: {
      bpm: 60, chords: 'Gm Dm Eb A',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch];
        b.strings([x, y, z], t, beat * 4, 0.017, 760);
        b.bass(root.replace('1', '2'), t, beat * 3.5, 0.065);
        const asks = [['D4', 'G4'], ['D4', 'A4'], ['Eb4', 'Bb4'], ['E4', 'C#5']][i];       // each phrase ends rising
        b.piano(asks[0], t + beat * 0.5, 0.07, 2.4); b.piano(asks[1], t + beat * 2, 0.085, 3);
        b.drum(t, 0.05); b.drum(t + beat * 0.35, 0.035);                                   // a heartbeat
      }
    },
    won: {
      bpm: 72, chords: 'D Am7 Bm G D Am7 G D',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch], rise = ['F#4', 'G4', 'A4', 'B4', 'D5', 'E5', 'D5', 'D5'][i];      // the tune turned upward
        b.strings([x, y, z], t, beat * 4, 0.018, 1200);
        b.bass(root.replace('1', '2'), t, beat * 3.6, 0.07);
        for (let k = 0; k < 8; k++) b.piano([x, z, y, z][k % 4], t + k * beat / 2, 0.026, 1.4);
        b.piano(rise, t, 0.11, 3); if (i % 2) b.bell(rise.replace(/\d/, d => +d + 1), t + beat * 2, 0.024);
      }
    },
    lost: {
      bpm: 50, chords: 'Dm Bb Gm Dm',
      bar(b, t, i, beat, pass, ch) {
        const [root, x, y, z] = CH[ch];
        b.strings([x, y, z], t, beat * 4, 0.016, 520);
        b.bass(root.replace('1', '2'), t, beat * 3.9, 0.055);
        b.piano(TUNE[i].replace('4', '3'), t + beat * 0.5, 0.1, 4);
        if (i === 3 && pass % 2 === 0) b.piano('D3', t + beat * 2.5, 0.08, 4);
      }
    }
  };
  for (const p of Object.values(PIECES)) p.chords = p.chords.split(' ');

  /* ---------- playing ---------- */
  const LEVEL = 2.6;                                    // how loud the band plays, against the effects
  let ac = null, output = null, room = null, lean = false, now = '', current = null, timer = 0;

  function makeBus(ctx, to, echo) {
    const g = ctx.createGain(); g.connect(to);
    if (echo) { const send = ctx.createGain(); send.gain.value = 0.55; g.connect(send); send.connect(echo); }
    return g;
  }
  /* schedule the bars that begin before `until` */
  function fill(piece, p, until) {
    const beat = 60 / p.def.bpm, form = p.def.chords.length;
    while (p.at < until) {
      const i = p.n % form;
      p.def.bar(p.band, p.at, i, beat, Math.floor(p.n / form), p.def.chords[i]);
      p.n++; p.at += beat * 4;
    }
  }
  /* a fade that starts where the sound is now, even halfway up its own fade-in (no jump, no click) */
  function fadeOut(g, fade) {
    const t = ac.currentTime;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { const v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); }
    g.setTargetAtTime(0, t, fade / 3);
  }
  /* unplug a faded bus by the sound's own clock, so a hidden tab or a suspended context never cuts it mid-fade */
  function retire(bus, at) {
    const wait = () => { if (!ac || ac.currentTime >= at) bus.disconnect(); else setTimeout(wait, Math.max(250, (at - ac.currentTime) * 1000)); };
    setTimeout(wait, 250);
  }
  function stopCurrent(fade) {
    if (!current) return;
    const old = current; current = null;
    fadeOut(old.bus.gain, fade);
    retire(old.bus, ac.currentTime + fade * 2 + 1.5);
  }
  function start(name) {
    const def = PIECES[name];
    stopCurrent(2.4);
    const bus = makeBus(ac, output, room);
    bus.gain.setValueAtTime(0.0001, ac.currentTime); bus.gain.linearRampToValueAtTime(LEVEL, ac.currentTime + (name === 'decision' ? 0.8 : 2));
    current = { name, def, bus, band: Band(ac, bus, lean), at: ac.currentTime + 0.08, n: 0 };
  }
  const tick = () => { if (current && ac && ac.state === 'running') { if (current.at < ac.currentTime) current.at = ac.currentTime + 0.05; fill(PIECES[current.name], current, ac.currentTime + 1.4); } };

  window.Music = {
    names: Object.keys(PIECES),
    init(context, destination, reverb, small) { ac = context; output = destination; room = reverb; lean = small; if (now) this.play(now, true); },
    play(name, again) {
      if (name === 'game') name = 'day';
      if (name === now && !again) return;
      now = PIECES[name] ? name : '';
      if (!ac) return;
      if (!now) { stopCurrent(1.2); return; }
      start(now); tick();
      if (!timer) timer = setInterval(tick, 250);
    },
    stop() { this.play('off'); },
    get playing() { return now; },
    /* for listening tests: a piece rendered to a buffer, faster than real time */
    async render(name, seconds, rate) {
      const ctx = new OfflineAudioContext(2, Math.round(seconds * (rate || 32000)), rate || 32000);
      const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -20; squash.ratio.value = 12; squash.connect(ctx.destination);
      const vol = ctx.createGain(); vol.gain.value = 0.7 * 0.56; vol.connect(squash);            // the game's default volumes
      const verb = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
      let x = 3; for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = (x / 1073741823.5 - 1) * Math.pow(1 - i / d.length, 3.2); } }
      verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(vol);
      const bus = makeBus(ctx, vol, verb), def = PIECES[name];
      bus.gain.value = LEVEL;
      fill(def, { def, band: Band(ctx, bus, false), at: 0.1, n: 0 }, seconds - 1);
      return ctx.startRendering();
    }
  };
})();
