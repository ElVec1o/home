/* Sound and music are synthesised with WebAudio. Nothing plays before the first click or key. */
(function () {
  'use strict';
  let ac = null, master = null, sfx = null, mus = null, hum = null, humGain = null, noise = null, verb = null, muted = false, last = {};
  let score = null, mode = 'off', timer = 0, bar = 0;
  const vol = { master: 0.8, music: 0.7, effects: 0.8 };
  try { muted = localStorage.getItem('sotto-mute') === '1'; Object.assign(vol, JSON.parse(localStorage.getItem('sotto-volume') || '{}')); } catch (e) { /* no storage */ }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    ac = new C();
    const squash = ac.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 5; squash.connect(ac.destination);
    master = ac.createGain(); master.connect(squash);
    sfx = ac.createGain(); sfx.connect(master); mus = ac.createGain(); mus.connect(master);
    levels();
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 1;
    for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823.5 - 1; }
    // a large stone room for the music
    const ir = ac.createBuffer(2, ac.sampleRate * 3.4, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = d[(i * (c + 3) + c * 977) % d.length] * Math.pow(1 - i / q.length, 3.2); }
    verb = ac.createConvolver(); verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(mus);
    humGain = ac.createGain(); humGain.gain.value = 0; humGain.connect(sfx);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(humGain);
    hum = [55, 55.6, 110.3].map((f, i) => { const o = ac.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = f; const g = ac.createGain(); g.gain.value = i === 2 ? 0.4 : 0.22; o.connect(g); g.connect(lp); o.start(); return o; });
    if (mode !== 'off') { const m = mode; mode = 'off'; music(m); }
  }
  function levels() {
    if (!ac) return;
    master.gain.value = muted ? 0 : vol.master * 0.7; sfx.gain.value = vol.effects; mus.gain.value = vol.music;
  }
  function setVolume(kind, v) { vol[kind] = Math.max(0, Math.min(1, v)); levels(); try { localStorage.setItem('sotto-volume', JSON.stringify(vol)); } catch (e) { /* no storage */ } }

  function tone(f, dur, type, v, delay, slide, out) {
    const t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v || 0.2, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(out || sfx); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function burst(dur, freq, v, delay, out, type, to) {
    const t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t0); f.Q.value = 1.2;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(out || sfx); s.start(t0); s.stop(t0 + dur + 0.05);
  }

  const FX = {
    click: () => tone(620, 0.06, 'triangle', 0.14),
    hover: () => tone(1400, 0.045, 'sine', 0.035),
    select: () => { tone(520, 0.07, 'triangle', 0.15); tone(780, 0.09, 'triangle', 0.12, 0.05); },
    send: () => { tone(330, 0.1, 'square', 0.07); tone(494, 0.14, 'square', 0.07, 0.08); burst(0.06, 900, 0.25, 0.16); burst(0.06, 800, 0.2, 0.3); },
    no: () => tone(180, 0.2, 'sawtooth', 0.12, 0, 110),
    alert: () => { tone(660, 0.18, 'square', 0.08); tone(495, 0.28, 'square', 0.08, 0.2); },
    klaxon: () => { for (let i = 0; i < 3; i++) tone(310, 0.3, 'sawtooth', 0.13, i * 0.38, 440); },
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.13, i * 0.09)),
    card: () => { burst(0.18, 1800, 0.16); tone(196, 0.5, 'sine', 0.2); tone(294, 0.5, 'sine', 0.12, 0.04); },
    gavel: () => { burst(0.09, 420, 0.6); burst(0.09, 380, 0.5, 0.17); },
    custode: () => { tone(880, 0.1, 'sine', 0.07); tone(1108, 0.1, 'sine', 0.06, 0.09); tone(1318, 0.18, 'sine', 0.06, 0.18); },
    drip: () => tone(1200, 0.09, 'sine', 0.07, 0, 500),
    spark: () => burst(0.07, 3500, 0.12),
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
  const bus = () => { const g = ac.createGain(); g.connect(mus); const send = ac.createGain(); send.gain.value = 0.6; g.connect(send); send.connect(verb); return g; };
  /* bowed, slightly out of tune with itself */
  function pad(out, notes, dur, v, attack, delay, open) {
    const t0 = ac.currentTime + (delay || 0), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(260, t0); f.frequency.linearRampToValueAtTime(open || 900, t0 + dur * 0.7); f.frequency.linearRampToValueAtTime(300, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + (attack || dur * 0.35)); g.gain.setValueAtTime(v, t0 + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    f.connect(g); g.connect(out);
    for (const n of notes) for (const det of [-6, 5]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n; o.detune.value = det; o.connect(f); o.start(t0); o.stop(t0 + dur + 0.1); }
  }
  /* one note with its own brightness envelope */
  function note(out, f, at, dur, v, o) {
    o = o || {};
    const t0 = ac.currentTime + at, lp = ac.createBiquadFilter(), g = ac.createGain(), a = o.attack || 0.012;
    lp.type = 'lowpass'; lp.Q.value = o.q || 0.8;
    lp.frequency.setValueAtTime(o.from || 2400, t0); lp.frequency.exponentialRampToValueAtTime(o.to || 500, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a); g.gain.setValueAtTime(v, t0 + Math.max(a, dur * (o.hold || 0.25))); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lp.connect(g); g.connect(out);
    let lfo = null;
    if (o.vibrato) { lfo = ac.createOscillator(); lfo.frequency.value = 5.4; lfo.start(t0); lfo.stop(t0 + dur + 0.1); }
    for (const det of o.single ? [0] : [-9, 8]) {
      const s = ac.createOscillator(); s.type = o.type || 'sawtooth'; s.frequency.value = f; s.detune.value = det;
      if (lfo) { const depth = ac.createGain(); depth.gain.value = f * 0.006; lfo.connect(depth); depth.connect(s.frequency); }
      s.connect(lp); s.start(t0); s.stop(t0 + dur + 0.1);
    }
  }
  const drum = (out, at, v) => { tone(118, 0.55, 'sine', v, at, 41, out); burst(0.16, 260, v * 0.7, at, out, 'lowpass'); };
  const tick = (out, at, v) => burst(0.035, 6200, v, at, out, 'highpass');
  const CUES = {
    /* the trajectory: a clock, a low string figure that never lets up, brass over it, and silence at the end */
    chase: o => {
      const B = 0.6, bars = [[36.7, [146.8, 174.6, 220]], [29.1, [116.5, 146.8, 174.6]], [49, [116.5, 146.8, 196]], [55, [110, 138.6, 164.8]], [58.3, [146.8, 174.6, 233]], [55, [138.6, 164.8, 220]]];
      bars.forEach(([root, chord], n) => {
        const at = n * B * 4, push = n / 5;
        for (let i = 0; i < 16; i++) {                                    // the string figure, in sixteenths
          const up = [1, 1, 2, 1, 1.5, 1, 2, 1, 1, 1, 2, 1, 1.5, 2, 2.4, 2][i];
          if (n > 0 || i % 2 === 0) note(o, root * 2 * up, at + i * B / 4, B * 0.24, 0.028 + push * 0.03 + (i % 4 === 0 ? 0.014 : 0), { from: 500 + push * 2600, to: 180 });
        }
        for (const f of chord) note(o, f, at, B * 4.1, 0.016 + push * 0.016, { attack: B * 1.6, hold: 0.8, from: 300 + push * 900, to: 700 + push * 1500 });
        note(o, root, at, B * 4, 0.09, { type: 'sine', single: true, attack: 0.05, hold: 0.7 });
        for (let i = 0; i < 4; i++) tick(o, at + i * B, 0.05 + push * 0.04);
        drum(o, at, 0.3 + push * 0.18);
        if (n >= 2) { drum(o, at + B * 2, 0.22 + push * 0.14); drum(o, at + B * 3.5, 0.12 + push * 0.12); }
        if (n >= 4) for (let i = 0; i < 8; i++) drum(o, at + i * B / 2, 0.08 + i * 0.012);
      });
      // a thin high line that climbs while the paths close in
      [[587.3, 4.8], [698.5, 7.2], [784, 8.4], [880, 9.6], [932.3, 10.8], [1108.7, 12]].forEach(([f, at]) => note(o, f, at, 2.6, 0.022, { attack: 0.5, hold: 0.7, from: 1400, to: 3200, vibrato: true }));
      burst(2.4, 400, 0.001, 12, o);
      note(o, 55, 12, 2.5, 0.05, { attack: 2.2, hold: 0.9, from: 200, to: 3000 });
      note(o, 110.4, 12, 2.5, 0.04, { attack: 2.3, hold: 0.9, from: 300, to: 4200 });
    },
    /* the attempt: a rising figure with hope in it, cut off by the hit */
    mission: o => {
      const S = 0.2, run = [146.8, 220, 293.7, 370, 220, 293.7, 370, 440];
      for (let i = 0; i < 25; i++) note(o, run[i % 8] * (i >= 16 ? 2 : 1), i * S, S * 1.6, 0.022 + i * 0.0014, { type: 'triangle', from: 1200 + i * 120, to: 600 });
      for (const [chord, at] of [[[146.8, 220, 370], 0], [[196, 246.9, 392], 1.7], [[220, 277.2, 440], 3.4]]) for (const f of chord) note(o, f, at, 1.75, 0.022, { attack: 0.6, hold: 0.8, from: 500, to: 2200 });
      for (let i = 0; i < 9; i++) drum(o, i * 0.6, 0.12 + i * 0.025);
      note(o, 36.7, 0, 5, 0.1, { type: 'sine', single: true, attack: 0.8, hold: 0.9 });
    },
    drone: (o, d) => { tone(36.7, d || 12, 'sine', 0.28, 0, 0, o); pad(o, [73.4, 110], d || 12, 0.035, 3, 0, 520); },
    ping: o => { tone(1760, 1.6, 'sine', 0.09, 0, 0, o); tone(2637, 1.2, 'sine', 0.035, 0.02, 0, o); },
    rise: (o, d) => { burst(d || 6, 200, 0.001, 0, o); pad(o, [146.8, 174.6, 220], d || 6, 0.06, (d || 6) * 0.9, 0, 2600); tone(55, d || 6, 'sawtooth', 0.05, 0, 220, o); },
    braam: o => { for (const f of [36.7, 55, 73.4, 110.4]) tone(f, 3.4, 'sawtooth', 0.11, 0, f * 0.96, o); burst(1.2, 500, 0.35, 0, o, 'lowpass', 90); },
    lament: o => { pad(o, [146.8, 174.6, 220], 5.2, 0.05); pad(o, [116.5, 146.8, 233], 5.2, 0.05, 1.6, 4.6); pad(o, [130.8, 164.8, 196], 5.4, 0.05, 1.6, 9.2); },
    launch: o => { burst(3, 120, 0.4, 0, o, 'lowpass', 900); tone(70, 3, 'sawtooth', 0.07, 0, 260, o); },
    fail: o => {
      drum(o, 0, 0.6); burst(1.8, 1400, 0.4, 0, o, 'lowpass', 60); tone(70, 2.6, 'sine', 0.5, 0, 28, o);
      for (const f of [146.8, 155.6, 220]) note(o, f, 0.1, 3.6, 0.03, { attack: 0.05, hold: 0.4, from: 2600, to: 200 });
      [[349.2, 1.2], [329.6, 2], [293.7, 2.8]].forEach(([f, at]) => note(o, f, at, 1.5, 0.03, { attack: 0.35, hold: 0.7, from: 1500, to: 600, vibrato: true }));
    },
    fall: o => { burst(4.2, 150, 0.04, 0, o, 'bandpass', 2400); tone(880, 4.2, 'sine', 0.09, 0, 60, o); tone(40, 4.2, 'sawtooth', 0.1, 0, 90, o); },
    impact: o => { burst(7, 900, 0.9, 0, o, 'lowpass', 30); tone(90, 6, 'sine', 0.7, 0, 18, o); tone(45, 7, 'sawtooth', 0.18, 0.05, 22, o); burst(0.35, 3000, 0.6, 0, o); for (let i = 0; i < 9; i++) burst(0.5, 180 + i * 25, 0.25, 1 + i * 0.55, o, 'lowpass'); },
    wind: (o, d) => { for (let i = 0; i < (d || 10) / 2.4; i++) burst(3.6, 380 + (i % 3) * 140, 0.09, i * 2.4, o, 'bandpass', 220 + (i % 2) * 260); },
    title: o => { CUES.braam(o); pad(o, [146.8, 220, 293.7, 440], 7, 0.06, 0.4, 0.1, 2200); tone(36.7, 6, 'sine', 0.4, 0, 0, o); },
    logo: o => { burst(1.9, 300, 0.001, 0, o); tone(110, 2, 'sawtooth', 0.06, 0, 440, o); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => tone(f, 2.6, 'triangle', 0.09, 1.75 + i * 0.07, 0, o)); tone(65.4, 2.8, 'sine', 0.4, 1.75, 0, o); burst(0.4, 5000, 0.2, 1.75, o); }
  };
  function cue(name, arg) { if (ac && !muted && score) CUES[name](score, arg); }
  /* a fresh channel for a sequence, so that skipping it cuts everything it had started */
  function begin() { cut(); if (ac) score = bus(); }
  function cut() {
    if (!score) return;
    const old = score; score = null;
    old.gain.setTargetAtTime(0, ac.currentTime, 0.25);
    setTimeout(() => old.disconnect(), 1800);
  }
  /* slow changing chords under the menu and the game */
  const CHORDS = [[73.4, 146.8, 174.6, 220], [58.3, 116.5, 146.8, 233], [65.4, 130.8, 164.8, 196], [55, 110, 164.8, 220]];
  function music(m) {
    if (m === mode) return;
    mode = m; clearInterval(timer); cut();
    if (!ac || m === 'off') return;
    score = bus();
    const step = () => {
      if (muted || !score || document.hidden) return;
      const c = CHORDS[bar++ % CHORDS.length], v = m === 'menu' ? 0.034 : 0.014;
      pad(score, c, 9.5, v, 3.5, 0, m === 'menu' ? 1100 : 600);
      if (m === 'menu') { tone(c[3] * 4, 3.5, 'sine', 0.025, 2.2, 0, score); tone(c[1] * 8, 3.5, 'sine', 0.016, 5.4, 0, score); }
    };
    step(); timer = setInterval(step, 7600);
  }

  /* power 0..1: the machines' hum; silence is a warning in itself */
  function ambient(power) { if (ac) humGain.gain.setTargetAtTime(power * 0.11, ac.currentTime, 0.6); }
  function toggle() {
    muted = !muted; levels();
    try { localStorage.setItem('sotto-mute', muted ? '1' : '0'); } catch (e) { /* no storage */ }
    return muted;
  }
  window.Sound = { init, play, ambient, toggle, music, begin, cue, cut, setVolume, volume: k => vol[k], isMuted: () => muted };
})();
