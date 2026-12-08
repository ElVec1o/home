/* Sound and music are synthesised with WebAudio. Nothing plays before the first click or key. */
(function () {
  'use strict';
  let ac = null, master = null, sfx = null, fx = null, mus = null, hum = null, humGain = null, noise = null, verb = null, muted = false, last = {};
  let score = null, mode = 'off';
  const vol = { master: 0.8, music: 0.7, effects: 0.8 };
  try { muted = localStorage.getItem('sotto-mute') === '1'; Object.assign(vol, JSON.parse(localStorage.getItem('sotto-volume') || '{}')); } catch (e) { /* no storage */ }

  function init() {
    if (ac) { wake(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    // a phone needs a long buffer to play without gaps or crackle; a few tens of milliseconds late does not matter here
    try { ac = small() ? new C({ latencyHint: 'playback' }) : new C(); } catch (e) { ac = new C(); }
    // the last stage: cut the rumble a small speaker can only rattle at, then hold the peaks well under full
    const squash = ac.createDynamicsCompressor(); squash.threshold.value = -20; squash.knee.value = 12; squash.ratio.value = 12; squash.attack.value = 0.004; squash.release.value = 0.2;
    const floor = ac.createBiquadFilter(); floor.type = 'highpass'; floor.frequency.value = small() ? 130 : 38; floor.Q.value = 0.7;
    const roof = ac.createGain(); roof.gain.value = small() ? 0.8 : 0.92;
    // the compressor is too slow for the sharpest attacks (a drum, a tick): at full volume on a phone they reached
    // past full scale. Above 0.7 the wave is rounded off softly, so it can never reach 1 and crack
    const guard = ac.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
    guard.curve = curve;
    floor.connect(squash); squash.connect(roof); roof.connect(guard); guard.connect(ac.destination);
    master = ac.createGain(); master.connect(floor);
    sfx = ac.createGain(); sfx.connect(master); mus = ac.createGain(); mus.connect(master);
    // the effects' own stage: measured at the output, a klaxon was 8 dB under the music playing beside it and a click
    // 13 dB under, so alarms went unheard. They are lifted together here (the machines' hum is not)
    fx = ac.createGain(); fx.gain.value = FX_LIFT; fx.connect(sfx);
    master.gain.value = muted ? 0 : vol.master * 0.7; sfx.gain.value = vol.effects; mus.gain.value = vol.music;
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 1;
    for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823.5 - 1; }
    // a large stone room for the music
    const ir = ac.createBuffer(2, ac.sampleRate * 3.4, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = d[(i * (c + 3) + c * 977) % d.length] * Math.pow(1 - i / q.length, 3.2); }
    if (small()) verb = null;
    else { verb = ac.createConvolver(); verb.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(mus); }
    humGain = ac.createGain(); humGain.gain.value = 0; humGain.connect(sfx);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(humGain);
    hum = [55, 55.6, 110.3].map((f, i) => { const o = ac.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = f; const g = ac.createGain(); g.gain.value = i === 2 ? 0.4 : 0.22; o.connect(g); g.connect(lp); o.start(); return o; });
    if (window.Music) window.Music.init(ac, mus, verb, small());
    wake();
  }
  function levels() {
    if (!ac) return;
    // glide to the new level: a volume set in one step is a click, and a slider dragged is a string of them
    const t = ac.currentTime, to = (g, v) => { g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.02); };
    to(master.gain, muted ? 0 : vol.master * 0.7); to(sfx.gain, vol.effects); to(mus.gain, vol.music);
  }
  function setVolume(kind, v) { vol[kind] = Math.max(0, Math.min(1, v)); levels(); try { localStorage.setItem('sotto-volume', JSON.stringify(vol)); } catch (e) { /* no storage */ } }

  const FX_LIFT = 2.8;                                   // about +9 dB
  const small = () => !!(window.Mobile && window.Mobile.touch);
  /* build the sound's parts about a second before they are needed, not all at once at the start of a film */
  function soon(out, t0, make) {
    const wait = t0 - ac.currentTime;
    if (wait > 1.6) return setTimeout(() => { if (!out || !out.dead) soon(out, t0, make); }, (wait - 1.2) * 1000);
    make(Math.max(ac.currentTime, t0));
  }
  const bin = (source, end) => { source.onended = () => end.disconnect(); };
  // a gain that is silent until its own events begin. A new gain is 1 until then, and a sound started between two
  // samples is heard one sample early: at full level, through a filter that has just met the noise's first value
  // (-1), that one sample was a click on every noise burst (measured: -3 dBFS spikes on the film's ticks)
  const quiet = () => { const g = ac.createGain(); g.gain.value = 0; return g; };
  function tone(f, dur, type, v, delay, slide, out) {
    soon(out, ac.currentTime + (delay || 0), at => toneNow(at, f, dur, type, v, slide, out));
  }
  function toneNow(t0, f, dur, type, v, slide, out) {
    const o = ac.createOscillator(), g = quiet();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v || 0.2, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(out || fx); o.start(t0); o.stop(t0 + dur + 0.05); bin(o, g);
  }
  function burst(dur, freq, v, delay, out, type, to) {
    soon(out, ac.currentTime + (delay || 0), at => burstNow(at, dur, freq, v, out, type, to));
  }
  function burstNow(t0, dur, freq, v, out, type, to) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = quiet();
    s.buffer = noise; s.loop = true; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t0); f.Q.value = 1.2;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);      // no click at the start
    s.connect(f); f.connect(g); g.connect(out || fx); s.start(t0); s.stop(t0 + dur + 0.05); bin(s, g);
  }

  const FX = {
    click: () => tone(620, 0.06, 'triangle', 0.14),
    hover: () => tone(1400, 0.045, 'sine', 0.035),
    select: () => { tone(520, 0.07, 'triangle', 0.15); tone(780, 0.09, 'triangle', 0.12, 0.05); },
    send: () => { tone(330, 0.1, 'square', 0.07); tone(494, 0.14, 'square', 0.07, 0.08); burst(0.06, 900, 0.25, 0.16); burst(0.06, 800, 0.2, 0.3); },
    no: () => tone(180, 0.2, 'sawtooth', 0.12, 0, 110),
    alert: () => { tone(660, 0.18, 'square', 0.08); tone(495, 0.28, 'square', 0.08, 0.2); },
    klaxon: () => { for (let i = 0; i < 3; i++) tone(310, 0.3, 'sawtooth', 0.17, i * 0.38, 440); },      // the loudest of them: it stops the clock
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.13, i * 0.09)),
    card: () => { burst(0.18, 1800, 0.09); tone(196, 0.5, 'sine', 0.11); tone(294, 0.5, 'sine', 0.07, 0.04); },      // already as loud as the music: lifted less than the rest
    gavel: () => { burst(0.09, 420, 0.6); burst(0.09, 380, 0.5, 0.17); },
    custode: () => { tone(880, 0.1, 'sine', 0.07); tone(1108, 0.1, 'sine', 0.06, 0.09); tone(1318, 0.18, 'sine', 0.06, 0.18); },
    drip: () => tone(1200, 0.09, 'sine', 0.042, 0, 500),           // these two repeat every few seconds while a fault stands:
    spark: () => burst(0.07, 3500, 0.075),                          // lifted less than the rest
    end: () => [196, 247, 294, 370].forEach((f, i) => tone(f, 2.2, 'sine', 0.13, i * 0.25))
  };

  function play(name) {
    if (!ac || muted) return;
    const now = ac.currentTime;
    if (last[name] && now - last[name] < 0.07) return;
    last[name] = now;
    FX[name]();
  }

  /* ---------- the score ---------- */
  // a phone's speaker loses everything under about 130 Hz, which is where most of the film's score lives: it is
  // played louder there, or the film is some 9 dB quieter than the menu music that follows it (now about 4)
  const bus = () => { const g = ac.createGain(); g.gain.value = small() ? 1.7 : 1; g.connect(mus); if (verb) { const send = ac.createGain(); send.gain.value = 0.6; g.connect(send); send.connect(verb); } return g; };
  /* noise that swells and holds, for a sound that has to last (a rush of air, a rumble) rather than strike */
  function swell(out, at, dur, freq, to, v, rise, type) {
    soon(out, ac.currentTime + at, t0 => {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = quiet();
      s.buffer = noise; s.loop = true; f.type = type || 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(freq, t0);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + dur * rise);
      g.gain.setValueAtTime(v, t0 + dur * Math.max(rise, 0.7)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(t0); s.stop(t0 + dur + 0.05); bin(s, g);
    });
  }
  /* bowed, slightly out of tune with itself */
  function pad(out, notes, dur, v, attack, delay, open) {
    soon(out, ac.currentTime + (delay || 0), at => padNow(at, out, notes, dur, v, attack, open));
  }
  function padNow(t0, out, notes, dur, v, attack, open) {
    const f = ac.createBiquadFilter(), g = quiet();
    f.type = 'lowpass'; f.frequency.setValueAtTime(260, t0); f.frequency.linearRampToValueAtTime(open || 900, t0 + dur * 0.7); f.frequency.linearRampToValueAtTime(300, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); const up = Math.min(attack || dur * 0.35, dur * 0.95);
    g.gain.linearRampToValueAtTime(v, t0 + up); g.gain.setValueAtTime(v, t0 + Math.max(up, dur * 0.7)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    f.connect(g); g.connect(out);
    for (const n of notes) for (const det of small() ? [0] : [-6, 5]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n; o.detune.value = det; o.connect(f); o.start(t0); o.stop(t0 + dur + 0.1); bin(o, g); }
  }
  /* one note with its own brightness envelope */
  function note(out, f, at, dur, v, o) {
    soon(out, ac.currentTime + at, t0 => noteNow(t0, out, f, dur, v, o || {}));
  }
  function noteNow(t0, out, f, dur, v, o) {
    const lp = ac.createBiquadFilter(), g = quiet(), a = o.attack || 0.012;
    lp.type = 'lowpass'; lp.Q.value = o.q || 0.8;
    lp.frequency.setValueAtTime(o.from || 2400, t0); lp.frequency.exponentialRampToValueAtTime(o.to || 500, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a); g.gain.setValueAtTime(v, t0 + Math.max(a, dur * (o.hold || 0.25))); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lp.connect(g); g.connect(out);
    let lfo = null;
    if (o.vibrato) { lfo = ac.createOscillator(); lfo.frequency.value = 5.4; lfo.start(t0); lfo.stop(t0 + dur + 0.1); }
    for (const det of o.single || small() ? [0] : [-9, 8]) {
      const s = ac.createOscillator(); s.type = o.type || 'sawtooth'; s.frequency.value = f; s.detune.value = det;
      if (lfo) { const depth = ac.createGain(); depth.gain.value = f * 0.006; lfo.connect(depth); depth.connect(s.frequency); }
      s.connect(lp); s.start(t0); s.stop(t0 + dur + 0.1); bin(s, g);
    }
  }
  const drum = (out, at, v) => { tone(118, 0.55, 'sine', v, at, 41, out); burst(0.16, 260, v * 0.7, at, out, 'lowpass'); };
  const tick = (out, at, v) => burst(0.035, 6200, v, at, out, 'highpass');
  const CUES = {
    /* The underscore, from the first sighting to the doors closing: one key (D minor), one pulse (100 beats a
       minute), the same four chords. It starts as a held note and gathers: strings at the comet, clock and drums
       along its path, everything at the attempt, then it falls back to bare chords for the refuge. */
    under: o => {
      const B = 0.6, bar = B * 4, chords = [[73.4, [146.8, 174.6, 220]], [58.3, [116.5, 146.8, 174.6]], [49, [116.5, 146.8, 196]], [55, [110, 138.6, 164.8]]];
      const ENDS = { comet: 12, orbit: 23, attempt: 38, refuge: 47, stop: 56.4 };
      // the deep note stays modest: small speakers cannot sound it, and loud it makes the limiter duck all the rest
      note(o, 36.7, 0, ENDS.stop, 0.07, { type: 'sine', single: true, attack: 3, hold: 0.9 });
      for (let n = 0; n * bar < ENDS.stop - 0.5; n++) {
        const at = n * bar, [root, chord] = chords[n % 4];
        const lift = at < ENDS.comet ? 0.15 : at < ENDS.orbit ? 0.35 : at < ENDS.attempt ? 0.45 + 0.4 * (at - ENDS.orbit) / 15 : at < ENDS.refuge ? 0.9 : 0.3;
        const len = Math.min(bar * 1.25, ENDS.stop - at);
        const early = at < ENDS.orbit;                       // the quiet opening has to carry on a laptop's or a phone's speaker
        for (const f of chord) note(o, f, at, len, (0.012 + lift * 0.018) * (early ? 1.8 : 1), { attack: n ? len * 0.35 : 0.5, hold: 0.7, from: (early ? 700 : 280) + lift * 700, to: (early ? 1200 : 500) + lift * 1300 });
        if (early) for (const f of [chord[0] * 2, chord[2] * 2]) note(o, f, at, len, 0.014, { attack: n ? len * 0.3 : 0.6, hold: 0.8, from: 1400, to: 2400, vibrato: true });
        note(o, root, at, Math.min(bar, len), 0.05, { type: 'triangle', attack: 0.15, hold: 0.7, from: 600, to: 300 });
        if (at >= ENDS.comet && at < ENDS.refuge) for (let i = 0; i < 8; i++) note(o, root * 2 * [1, 1.5, 2, 1.5, 1, 1.5, 2, 2.4][i], at + i * B / 2, B * 0.45, 0.012 + lift * 0.028 + (i % 4 === 0 ? 0.008 : 0), { from: 400 + lift * 1800, to: 170 });
        if (at >= ENDS.orbit && at < ENDS.refuge) {
          for (let i = 0; i < 4; i++) tick(o, at + i * B, 0.025 + lift * 0.04);
          drum(o, at, 0.18 + lift * 0.22);
          if (lift > 0.62) { drum(o, at + B * 2, 0.14 + lift * 0.14); drum(o, at + B * 3.5, 0.08 + lift * 0.1); }
        }
      }
      // the tune: four falling notes, heard far off at the sighting, plainly along the path, and once more underground
      const tune = (at, octave, v) => [[440, 0], [392, 1], [349.2, 2], [329.6, 3]].forEach(([f, k]) => note(o, f * octave, at + k * B * 2, B * 2.6, v, { attack: 0.35, hold: 0.7, from: 1100, to: 1800, vibrato: true }));
      tune(4.8, 1, 0.045); tune(14.4, 1, 0.042); tune(24, 1, 0.028); tune(28.8, 2, 0.022); tune(33.6, 2, 0.028); tune(48, 1, 0.032);
    },
    drone: (o, d) => { tone(36.7, d || 12, 'sine', 0.28, 0, 0, o); pad(o, [73.4, 110], d || 12, 0.035, 3, 0, 520); },
    ping: o => { tone(1760, 1.6, 'sine', 0.14, 0, 0, o); tone(2637, 1.2, 'sine', 0.055, 0.02, 0, o); },
    rise: (o, d) => { burst(d || 6, 200, 0.001, 0, o); pad(o, [146.8, 174.6, 220], d || 6, 0.06, (d || 6) * 0.9, 0, 2600); tone(55, d || 6, 'sawtooth', 0.05, 0, 220, o); },
    braam: o => { for (const f of [36.7, 55, 73.4, 110.4]) tone(f, 3.4, 'sawtooth', 0.11, 0, f * 0.96, o); burst(1.2, 500, 0.35, 0, o, 'lowpass', 90); },
    lament: o => { pad(o, [146.8, 174.6, 220], 5.2, 0.05); pad(o, [116.5, 146.8, 233], 5.2, 0.05, 1.6, 4.6); pad(o, [130.8, 164.8, 196], 5.4, 0.05, 1.6, 9.2); },
    launch: o => { burst(3, 120, 0.4, 0, o, 'lowpass', 900); tone(70, 3, 'sawtooth', 0.07, 0, 260, o); },
    fail: o => { drum(o, 0, 0.55); burst(1.6, 1200, 0.3, 0, o, 'lowpass', 60); tone(73.4, 2.6, 'sine', 0.35, 0, 36.7, o); },
    // the rush of the entry grows all the way down and breaks off a moment before the hit (it used to die away
    // over its first second, leaving three seconds of near silence before the impact)
    fall: o => { swell(o, 0, 4.5, 150, 2400, 0.07, 0.9, 'bandpass'); tone(880, 4.2, 'sine', 0.09, 0, 60, o); tone(40, 4.2, 'sawtooth', 0.1, 0, 90, o); },
    // the blow, then the ground settling until the dark shot's wind takes over (9 s later): before, everything had
    // gone under -60 dB within six seconds, and a phone's speaker, deaf to the low rumble, went quiet after two
    impact: o => {
      burst(7, 900, 0.9, 0, o, 'lowpass', 30); tone(90, 6, 'sine', 0.7, 0, 18, o); tone(45, 7, 'sawtooth', 0.18, 0.05, 22, o); burst(0.35, 3000, 0.6, 0, o);
      for (let i = 0; i < 14; i++) burst(0.5 + i * 0.03, 180 + (i % 9) * 25, 0.25 - i * 0.008, 1 + i * 0.55, o, 'lowpass');
      swell(o, 0.3, 9.3, 520, 170, 0.2, 0.1);
    },
    wind: (o, d) => { for (let i = 0; i < (d || 10) / 2.4; i++) burst(3.6, 380 + (i % 3) * 140, 0.09, i * 2.4, o, 'bandpass', 220 + (i % 2) * 260); },
    title: o => { CUES.braam(o); pad(o, [146.8, 220, 293.7, 440], 7, 0.06, 0.4, 0.1, 2200); tone(36.7, 6, 'sine', 0.4, 0, 0, o); },
    logo: o => { burst(1.9, 300, 0.001, 0, o); tone(110, 2, 'sawtooth', 0.06, 0, 440, o); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => tone(f, 2.6, 'triangle', 0.09, 1.75 + i * 0.07, 0, o)); tone(65.4, 2.8, 'sine', 0.4, 1.75, 0, o); burst(0.4, 5000, 0.2, 1.75, o); pad(o, [261.6, 329.6, 392, 523.3], 4.8, 0.035, 0.5, 2.0, 2400); }   // the chord holds until the film begins
  };
  function cue(name, arg) { if (ac && !muted && score) CUES[name](score, arg); }
  /* a fresh channel for a sequence, so that skipping it cuts everything it had started */
  function begin() { cut(); if (ac) score = bus(); }
  function cut() {
    if (!score) return;
    const old = score; score = null; old.dead = true;                   // nothing more is built for it
    old.gain.setTargetAtTime(0, ac.currentTime, 0.25);
    const at = ac.currentTime + 1.8, gone = () => { if (ac.currentTime >= at) old.disconnect(); else setTimeout(gone, 300); };
    setTimeout(gone, 1800);                                              // by the sound's clock: a hidden tab never cuts it mid-fade
  }
  /* the soundtrack itself is music.js; this only says which piece */
  function music(m) {
    mode = m;
    if (window.Music) window.Music.play(m);
  }

  /* power 0..1: the machines' hum; silence is a warning in itself */
  function ambient(power) { if (ac) humGain.gain.setTargetAtTime(power * 0.11, ac.currentTime, 0.6); }
  function toggle() {
    muted = !muted; levels(); wake();
    try { localStorage.setItem('sotto-mute', muted ? '1' : '0'); } catch (e) { /* no storage */ }
    return muted;
  }
  // a hidden tab is silent, and the film's score waits with its picture; muted, the sound stops working altogether
  // (nothing is built or mixed, which spares a phone's processor)
  let asleep = false, parked = 0;                          // a phone held upright
  function wake() {
    if (!ac) return;
    const hold = document.hidden || asleep || muted;
    clearTimeout(parked);
    // stopped a moment after the level has fallen, not on a live wave (that is a click)
    if (hold) { if (ac.state === 'running') parked = setTimeout(() => { if (ac.state === 'running' && (document.hidden || asleep || muted)) ac.suspend().catch(() => {}); }, muted && !document.hidden ? 120 : 0); }
    else if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  document.addEventListener('visibilitychange', wake);
  // iPhones stop the sound after a call or an alarm ("interrupted") and only a touch may start it again. A finger's
  // pointerdown does not count as one there (only its touchend, pointerup or click does), so those are listened to too
  for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(kind, () => { if (ac && ac.state !== 'running') wake(); }, true);
  const sleep = on => { asleep = on; wake(); };
  window.Sound = { sleep, init, play, ambient, toggle, music, begin, cue, cut, setVolume, volume: k => vol[k], isMuted: () => muted };
})();
