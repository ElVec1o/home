/* PROXIMA sound engine, shared by the film, the hub and the three parts. Everything is synthesised here with Web Audio (no sample libraries);
   the only recorded sound is the narration in intro/voice/. Public API: window.ProxAudio (and the alias Audio.theme / Audio.engine, because
   window.Audio is the browser's own constructor and is kept intact).
     ProxAudio.unlock()            create/resume the context (needs a user gesture), returns a Promise<boolean>
     ProxAudio.on / .muted / .volume, setMuted(b), toggle(), setVolume(v)     (persisted in localStorage 'proxima-sound')
     ProxAudio.theme(name)         ambience under a screen: 'hub' | 'exodus' | 'passage' | 'landfall' | 'title' | null (silence). Safe to call before a gesture.
     ProxAudio.graph(ctx)          builds the bus graph on any context (live or Offline); ProxAudio.synth is the instrument set used by intro/score.js
   Constants labelled MODEL (physics of the sound), TUNING (taste), SOURCE (cited). */
(function () {
  'use strict';
  const KEY = 'proxima-sound';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- settings ---------- */
  const set = { mute: false, vol: 0.8 };                          // TUNING: default master volume
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) { set.mute = !!j.mute; if (typeof j.vol === 'number') set.vol = clamp(j.vol, 0, 1); } } catch (e) { /* no storage */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ mute: set.mute, vol: set.vol })); } catch (e) { /* none */ } };

  /* ---------- seeded noise (the same every time, so an offline render is repeatable) ---------- */
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function noiseBuffers(ctx) {
    const sr = ctx.sampleRate, R = rng(90210), mk = (len, fn) => { const b = ctx.createBuffer(1, Math.floor(sr * len), sr), d = b.getChannelData(0); fn(d); return b; };
    const white = mk(3, d => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
    const pink = mk(4, d => { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; } });
    const brown = mk(5, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (R() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
    /* sparse clicks with a short decay: radio static, torch crackle, hull ticks */
    const crackle = mk(4, d => { let i = 0; while (i < d.length) { i += Math.floor(sr * (0.004 + Math.pow(R(), 2.2) * 0.09)); const a = (R() < 0.15 ? 1 : 0.2 + R() * 0.5) * (R() < 0.5 ? -1 : 1), n = Math.floor(sr * (0.0004 + R() * 0.0016)); for (let k = 0; k < n && i + k < d.length; k++) d[i + k] += a * Math.exp(-k / (n * 0.35)) * (R() * 0.6 + 0.4); } });
    return { white, pink, brown, crackle };
  }

  /* a hall made from noise: pre-delay, exponential decay, darker as it dies (MODEL: reverberation time about 3 s, TUNING) */
  function makeIR(ctx, secs, dark) {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), ir = ctx.createBuffer(2, n, sr), R = rng(1234567);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0; const pre = Math.floor(sr * 0.022 * (1 + ch * 0.17));
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, env = Math.exp(-t * 6.9 / secs), k = clamp(0.92 - t * (dark || 0.25), 0.18, 0.92);
        lp = lp * k + (R() * 2 - 1) * (1 - k); d[i] = lp * env * (i - pre < 400 ? (i - pre) / 400 : 1) * 2.4;
      }
    }
    return ir;
  }

  /* ---------- the bus graph ---------- */
  function graph(ctx) {
    const g = { ctx, nodes: [] };
    g.master = ctx.createGain(); g.master.gain.value = 0.8;                                               // TUNING: headroom before the limiter (the unlimited sum of the film peaked at +5.5 dBFS; the limiter was working 8 dB deep)
    g.hp = ctx.createBiquadFilter(); g.hp.type = 'highpass'; g.hp.frequency.value = 26; g.hp.Q.value = 0.6;        // nothing below 26 Hz: it cannot be heard, only felt as lost headroom
    g.limiter = ctx.createDynamicsCompressor(); const L = g.limiter;
    L.threshold.value = -9; L.knee.value = 10; L.ratio.value = 14; L.attack.value = 0.004; L.release.value = 0.18;           // TUNING: a compressor is not a brick wall: the real ceiling is the shaper after the volume
    g.out = ctx.createGain(); g.out.gain.value = 1;                                                       // user volume and mute live here
    g.ceil = ctx.createWaveShaper(); { const N = 4097, c = new Float32Array(N), K = 0.6, M = 0.891; for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= K ? a : K + (M - K) * Math.tanh((a - K) / (M - K))); } g.ceil.curve = c; g.ceil.oversample = '4x'; }   // MODEL: linear to 0.6, then a soft knee that never passes -1 dBFS, at any volume
    g.master.connect(g.hp); g.hp.connect(L); L.connect(g.out); g.out.connect(g.ceil); g.ceil.connect(ctx.destination);
    g.music = ctx.createGain(); g.sfx = ctx.createGain(); g.voice = ctx.createGain();
    g.voiceEQ = ctx.createBiquadFilter(); g.voiceEQ.type = 'peaking'; g.voiceEQ.frequency.value = 6200; g.voiceEQ.Q.value = 1.0; g.voiceEQ.gain.value = -4.5; g.voice.connect(g.voiceEQ);      // the narration has a sibilant hump at 5 to 7 kHz (measured): tamed here, not in the files
    g.music.gain.value = 0.9; g.sfx.gain.value = 0.9; g.voice.gain.value = 1;
    g.rev = ctx.createConvolver(); g.rev.buffer = makeIR(ctx, 3.2, 0.3); g.revIn = ctx.createGain(); g.revOut = ctx.createGain(); g.revOut.gain.value = 0.55;
    g.revIn.connect(g.rev); g.rev.connect(g.revOut); g.revOut.connect(g.master);
    for (const [b, send, src] of [[g.music, 0.42, g.music], [g.sfx, 0.22, g.sfx], [g.voice, 0.1, g.voiceEQ]]) { src.connect(g.master); const s = ctx.createGain(); s.gain.value = send; src.connect(s); s.connect(g.revIn); }
    g.noise = noiseBuffers(ctx);
    g.apply = () => { g.out.gain.setTargetAtTime(set.mute ? 0 : set.vol * set.vol * 1.1, ctx.currentTime, 0.04); };  // squared: a volume slider feels even
    g.apply();
    return g;
  }

  /* ---------- instruments ---------- */
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const note = s => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return hz((+m[3] + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)); };

  /* a Session owns every source it starts, so skip, seek and a hidden tab can stop all of it at once (no stuck sounds) */
  function Session(g, fadeIn) {
    const ctx = g.ctx, s = this; s.g = g; s.ctx = ctx; s.nodes = new Set(); s.dead = false;
    s.bus = ctx.createGain(); s.bus.connect(g.master);
    s.music = ctx.createGain(); s.sfx = ctx.createGain(); s.voice = ctx.createGain(); s.hit = ctx.createGain();      // hit: the blows (crack, impact, ignition) go round the speech slot
    s.duck = ctx.createGain();                                                         // the music steps back under speech
    const slot = () => { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 1400; f.Q.value = 0.45; f.gain.value = 0; return f; };      // a wide cut of the speech band (about 400 Hz to 4 kHz)
    s.slotM = slot(); s.slotS = slot();
    s.music.connect(s.duck); s.duck.connect(s.slotM); s.slotM.connect(g.music); s.sfx.connect(s.slotS); s.slotS.connect(g.sfx); s.hit.connect(g.sfx); s.voice.connect(g.voice);
    s.music.gain.value = 1; s.sfx.gain.value = 1; s.voice.gain.value = 1; s.duck.gain.value = 1; s.hit.gain.value = 1;
    if (fadeIn) { s.bus.gain.setValueAtTime(0, ctx.currentTime); s.bus.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeIn); }
  }
  /* make room for speech between t0 and t1 (TUNING, set from measurement: bed against voice in the 300 to 4000 Hz band): the music steps back 8 dB, and both music and sound design lose 13 dB across the speech band;
     the low end (booms, drones) and the top are left alone, so the picture keeps its weight and the words keep a clear slot */
  Session.prototype.makeRoom = function (t0, t1, o) {
    o = o || {}; const a = Math.max(0, t0 - 0.3), mid = o.mid == null ? -13 : o.mid;
    this.duck.gain.setTargetAtTime(o.music == null ? 0.4 : o.music, a, 0.12); this.duck.gain.setTargetAtTime(1, t1, 0.5);
    [this.slotM, this.slotS].forEach(f => { f.gain.setTargetAtTime(mid, a, 0.12); f.gain.setTargetAtTime(0, t1, 0.18); });
    const rv = this.g.revOut.gain; rv.setTargetAtTime(0.28, a, 0.12); rv.setTargetAtTime(0.55, t1, 0.6);                    // the hall's tail of whatever rang just before the words is ducked too (it was the loudest thing under v03 and v10)
  };
  Session.prototype.track = function (n) { if (this.dead) { try { n.stop(); } catch (e) { /* ended */ } return n; } this.nodes.add(n); n.onended = () => { this.nodes.delete(n); try { n.disconnect(); } catch (e) { /* gone */ } }; return n; };
  Session.prototype.stop = function (fade) {
    if (this.dead) return; this.dead = true; const c = this.ctx, f = fade == null ? 0.06 : fade, t = c.currentTime;
    try { this.bus.gain.cancelScheduledValues(t); this.bus.gain.setValueAtTime(this.bus.gain.value, t); this.bus.gain.linearRampToValueAtTime(0, t + f); } catch (e) { /* none */ }
    const nodes = [...this.nodes]; this.nodes.clear();
    const end = () => { nodes.forEach(n => { try { n.stop(); } catch (e) { /* ended */ } try { n.disconnect(); } catch (e) { /* gone */ } }); [this.music, this.sfx, this.voice, this.duck, this.hit, this.slotM, this.slotS, this.bus].forEach(n => { try { n.disconnect(); } catch (e) { /* gone */ } }); };
    if (c.state === 'suspended' || c.constructor.name === 'OfflineAudioContext') end(); else setTimeout(end, f * 1000 + 80);
  };

  /* the amplitude envelope: a short attack, an exponential release; never reaches true zero (so no clicks) */
  function env(p, t, a, dur, rel, peak) {
    const e = 0.0001, end = t + Math.max(dur, a + 0.01);
    p.setValueAtTime(e, t); p.linearRampToValueAtTime(peak, t + a); p.setValueAtTime(peak, Math.max(t + a, end - rel * 0.0)); p.exponentialRampToValueAtTime(e, end + rel);
    return end + rel + 0.05;
  }
  function osc(S, dest, o) {
    const c = S.ctx, v = c.createOscillator(); v.type = o.type || 'sine'; v.frequency.setValueAtTime(o.f, o.t);
    if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, o.t + (o.glide || o.dur));
    if (o.det) v.detune.value = o.det;
    const gn = c.createGain(); let end = env(gn.gain, o.t, o.a == null ? 0.01 : o.a, o.dur, o.r == null ? 0.2 : o.r, o.g == null ? 0.2 : o.g);
    let last = v;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, o.t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, o.t + o.dur); f.Q.value = o.q || 0.7; last.connect(f); last = f; }
    last.connect(gn); let out = gn;
    if (o.pan != null) { const p = c.createStereoPanner(); p.pan.value = o.pan; gn.connect(p); out = p; }
    out.connect(dest); v.start(o.t); v.stop(end); S.track(v); return v;
  }
  function noise(S, dest, o) {                                                       // o: kind white|pink|brown|crackle, filter type/freq/to/q, a, r, g, pan
    const c = S.ctx, b = c.createBufferSource(); b.buffer = S.g.noise[o.kind || 'white']; b.loop = true; const off = (o.off || 0) % b.buffer.duration; b.playbackRate.value = o.rate || 1;
    const gn = c.createGain(); const end = env(gn.gain, o.t, o.a == null ? 0.02 : o.a, o.dur, o.r == null ? 0.15 : o.r, o.g == null ? 0.2 : o.g);
    let last = b;
    for (const fl of [].concat(o.filters || (o.filter ? [].concat(o.filter) : []))) {
      const f = c.createBiquadFilter(); f.type = fl.type; f.frequency.setValueAtTime(fl.f, o.t); if (fl.to) f.frequency.exponentialRampToValueAtTime(fl.to, o.t + (fl.over || o.dur)); f.Q.value = fl.q || 0.7; last.connect(f); last = f;
    }
    last.connect(gn); let out = gn;
    if (o.pan != null || o.panTo != null) { const p = c.createStereoPanner(); p.pan.setValueAtTime(o.pan || 0, o.t); if (o.panTo != null) p.pan.linearRampToValueAtTime(o.panTo, o.t + o.dur); gn.connect(p); out = p; }
    out.connect(dest); b.start(o.t, off); b.stop(end); S.track(b); return b;
  }
  /* struck iron: the partials of a free bar (1, 2.756, 5.404, 8.933: MODEL, Euler-Bernoulli beam) with shorter life for the upper ones. The motif is played on this. */
  function iron(S, dest, t, f, o) {
    o = o || {}; const dur = o.dur || 3.2, g = (o.g == null ? 0.22 : o.g), br = o.bright == null ? 1 : o.bright;
    [[1, 1, 1], [2.756, 0.38 * br, 0.55], [5.404, 0.16 * br, 0.3], [8.933, 0.07 * br, 0.16]].forEach(p => { if (f * p[0] < 11000) osc(S, dest, { f: f * p[0], t, dur: dur * p[2], a: 0.003, r: dur * p[2] * 0.5, g: g * p[1], pan: o.pan }); });
    osc(S, dest, { f: f * 2, t, dur: dur * 0.5, a: 0.02, r: 0.4, g: g * 0.12, type: 'triangle', pan: o.pan });
    noise(S, dest, { t, dur: 0.03, a: 0.001, r: 0.03, g: g * 0.55, filter: { type: 'bandpass', f: clamp(f * 4, 800, 6000), q: 2 }, pan: o.pan });          // the strike
  }
  /* round 8 (the author: the chimes sounded like an alarm, not a relaxing soundtrack): a soft tone for the motif instead of a struck bar. No strike, no upper partials: a slow attack (default 0.9 s, so there is no edge to hear),
     a warm lowpass (default 900 Hz), a long release, two sines a few cents apart (a slow beat, the way a pad breathes) and a triangle an octave up, low. TUNING. */
  function soft(S, dest, t, f, o) {
    o = o || {}; const dur = o.dur || 4, g = o.g == null ? 0.12 : o.g, a = o.a == null ? Math.min(1.1, dur * 0.3) : o.a, r = o.r == null ? Math.min(3, dur * 0.8) : o.r, lp = o.lp || 900;
    osc(S, dest, { f, t, dur, a, r, g, lp, det: -4, pan: o.pan }); osc(S, dest, { f, t, dur, a: a * 1.1, r, g: g * 0.8, lp, det: 5, pan: o.pan });
    osc(S, dest, { f: f * 2, t, dur: dur * 0.8, a: a * 1.4, r, g: g * 0.12, type: 'triangle', lp: lp * 0.8, pan: o.pan });
  }
  function pad(S, dest, t, freqs, dur, o) {
    o = o || {}; const a = o.a == null ? Math.min(2.5, dur * 0.4) : o.a, r = o.r == null ? Math.min(3, dur * 0.5) : o.r;
    freqs.forEach((f, i) => [-1, 1].forEach(sg => osc(S, dest, { f, t, dur, a, r, g: (o.g == null ? 0.05 : o.g) / Math.sqrt(freqs.length), type: o.type || 'sawtooth', det: sg * (o.det == null ? 7 : o.det) + i * 1.3, lp: o.cut || 900, lpTo: o.cutTo || o.cut || 900, q: 0.6, pan: (i / Math.max(1, freqs.length - 1) - 0.5) * 0.8 * sg })));
  }
  function sub(S, dest, t, f, dur, g) { osc(S, dest, { f, t, dur, a: Math.min(1.5, dur * 0.3), r: Math.min(2, dur * 0.4), g: g == null ? 0.3 : g }); osc(S, dest, { f: f * 2, t, dur, a: Math.min(1.5, dur * 0.3), r: 1, g: (g == null ? 0.3 : g) * 0.22, type: 'triangle' }); }
  function boom(S, dest, t, o) {
    o = o || {}; const g = o.g == null ? 0.8 : o.g, d = o.dur || 3.4;
    osc(S, dest, { f: o.f || 110, to: 30, glide: 0.7, t, dur: d, a: 0.004, r: d * 0.35, g });
    osc(S, dest, { f: (o.f || 110) * 0.5, to: 24, glide: 1.2, t, dur: d * 1.2, a: 0.004, r: d * 0.5, g: g * 0.8 });
    noise(S, dest, { kind: 'brown', t, dur: d * 0.9, a: 0.004, r: d * 0.5, g: g * 0.9, filter: { type: 'lowpass', f: 600, to: 60, over: d } });
    noise(S, dest, { t, dur: 0.25, a: 0.001, r: 0.25, g: g * 0.5, filter: { type: 'lowpass', f: 3800, to: 300, over: 0.3 } });
  }
  function clang(S, dest, t, f, o) {                                                 // an iron hit, short and inharmonic (MODEL: plate partials)
    o = o || {}; const g = o.g == null ? 0.3 : o.g;
    [[1, 1, 0.9], [1.59, 0.7, 0.6], [2.14, 0.5, 0.5], [2.65, 0.4, 0.4], [3.16, 0.3, 0.3], [4.2, 0.2, 0.2]].forEach(p => { if (f * p[0] < 12000) osc(S, dest, { f: f * p[0], t, dur: (o.len || 1) * p[2], a: 0.001, r: (o.len || 1) * p[2] * 0.6, g: g * p[1] / 3, pan: o.pan }); });
    noise(S, dest, { t, dur: 0.02, a: 0.001, r: 0.03, g: g * 0.6, filter: { type: 'highpass', f: 2500 }, pan: o.pan });
  }
  function whoosh(S, dest, t, dur, o) {
    o = o || {}; noise(S, dest, { kind: o.kind || 'pink', t, dur, a: dur * 0.45, r: dur * 0.5, g: o.g == null ? 0.25 : o.g, filter: { type: 'bandpass', f: o.f0 || 300, to: o.f1 || 2500, q: o.q || 1.1 }, pan: o.pan, panTo: o.panTo });
  }
  function rumble(S, dest, t, dur, o) { o = o || {}; noise(S, dest, { kind: 'brown', t, dur, a: o.a == null ? dur * 0.3 : o.a, r: o.r == null ? dur * 0.3 : o.r, g: o.g == null ? 0.4 : o.g, filters: [{ type: 'lowpass', f: o.f || 110, to: o.to, q: 0.9 }] }); }
  /* a stressed hull: a saw whose pitch wanders slowly through a resonant band, with irregular loudness */
  function creak(S, dest, t, dur, o) {
    o = o || {}; const c = S.ctx, f0 = o.f || 240, R = rng(Math.floor(t * 1000) + 7), N = 24, curve = new Float32Array(N);
    let f = f0; for (let i = 0; i < N; i++) { f = clamp(f * (0.86 + R() * 0.3), f0 * 0.5, f0 * 2.2); curve[i] = f; }
    const v = c.createOscillator(); v.type = 'sawtooth'; v.frequency.setValueCurveAtTime(curve, t, dur);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (o.res || 900); bp.Q.value = 9;
    const am = c.createGain(), gn = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 9 + R() * 13; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    const end = env(gn.gain, t, dur * 0.3, dur, dur * 0.4, o.g == null ? 0.16 : o.g);
    v.connect(bp); bp.connect(am); am.connect(gn); let out = gn; if (o.pan != null) { const p = c.createStereoPanner(); p.pan.value = o.pan; gn.connect(p); out = p; }
    out.connect(dest); v.start(t); v.stop(end); lfo.start(t); lfo.stop(end); S.track(v); S.track(lfo);
  }
  function staticBed(S, dest, t, dur, o) {                                           // radio static: filtered hiss and crackle
    o = o || {}; noise(S, dest, { t, dur, a: o.a == null ? 0.2 : o.a, r: o.r == null ? 0.4 : o.r, g: (o.g == null ? 0.05 : o.g), filters: [{ type: 'highpass', f: o.lo || 900 }, { type: 'lowpass', f: o.hi || 5200 }] });
    noise(S, dest, { kind: 'crackle', rate: o.crate || 1, t, dur, a: o.a == null ? 0.2 : o.a, r: o.r == null ? 0.4 : o.r, g: (o.g == null ? 0.05 : o.g) * 2.4, filter: { type: 'bandpass', f: 2200, q: 0.6 }, off: o.off || 0 });
  }
  function squelch(S, dest, t, o) { noise(S, dest, { t, dur: 0.085, a: 0.002, r: 0.05, g: (o && o.g) || 0.09, filter: { type: 'bandpass', f: 1800, q: 1.2 } }); osc(S, dest, { f: 1320, t, dur: 0.04, a: 0.002, r: 0.03, g: 0.025 }); }
  function breath(S, dest, t, dur, o) {                                              // helmet breathing: inhale rises, exhale falls
    o = o || {}; const per = o.period || 4.2, g = o.g == null ? 0.06 : o.g;
    for (let k = 0; t + k * per < t + dur; k++) {
      const t0 = t + k * per; noise(S, dest, { kind: 'pink', t: t0, dur: per * 0.42, a: per * 0.2, r: per * 0.14, g, filters: [{ type: 'bandpass', f: 520, to: 900, over: per * 0.4, q: 0.8 }] });
      noise(S, dest, { kind: 'pink', t: t0 + per * 0.5, dur: per * 0.38, a: per * 0.08, r: per * 0.22, g: g * 0.8, filters: [{ type: 'bandpass', f: 800, to: 420, over: per * 0.4, q: 0.7 }] });
    }
  }
  function tick(S, dest, t, o) { o = o || {}; noise(S, dest, { t, dur: 0.012, a: 0.0005, r: 0.012, g: o.g == null ? 0.12 : o.g, filter: { type: 'highpass', f: o.f || 1800 } }); osc(S, dest, { f: o.tone || 1100, t, dur: 0.015, a: 0.0005, r: 0.02, g: (o.g == null ? 0.12 : o.g) * 0.35 }); }
  function ping(S, dest, t, f, g) { osc(S, dest, { f, t, dur: 0.12, a: 0.003, r: 0.5, g: g == null ? 0.1 : g }); osc(S, dest, { f: f * 2.01, t, dur: 0.05, a: 0.003, r: 0.2, g: (g == null ? 0.1 : g) * 0.3 }); }

  const synth = { osc, noise, iron, soft, pad, sub, boom, clang, whoosh, rumble, creak, staticBed, squelch, breath, tick, ping, env, note, hz, rng, Session, clamp };

  /* ---------- the live engine ---------- */
  let ctx = null, G = null, wantRun = true, themeName = null, themeSess = null, pending = null, themeTimer = 0, gestureWired = false;

  function ensure() {
    if (G) return true;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    try { ctx = new C({ latencyHint: (window.Mobile && window.Mobile.phone) ? 'playback' : 'interactive' }); } catch (e) { try { ctx = new C(); } catch (e2) { return false; } }
    G = graph(ctx); return true;
  }
  function unlock() {
    if (!ensure()) return Promise.resolve(false);
    wantRun = true;
    const go = ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => { /* refused */ });
    return go.then(() => { if (ctx.state !== 'running') return false; if (pending !== null) { const p = pending; pending = null; theme(p); } return true; });
  }
  const blocked = () => document.hidden || !!(window.Mobile && window.Mobile.blocked);
  function sync() { if (!ctx) return; if (blocked()) { if (ctx.state === 'running') ctx.suspend().catch(() => { /* none */ }); } else if (wantRun && ctx.state === 'suspended') ctx.resume().catch(() => { /* needs a gesture again */ }); }
  document.addEventListener('visibilitychange', sync); window.addEventListener('proxima-blocked', sync); window.addEventListener('pagehide', () => { if (ctx && ctx.state === 'running') ctx.suspend(); });

  /* ambience for the screens: a few quiet generative layers on the same motif as the film, each theme its own mode and tempo (TUNING) */
  const THEMES = {
    hub: { root: 'D', chord: [['D2', 'A2', 'E3'], ['B1', 'F#2', 'C#3'], ['G2', 'D3', 'A3'], ['A1', 'E2', 'B2']], cut: 520, every: 34, motif: 'open', gain: 0.8 },
    exodus: { root: 'D', chord: [['D2', 'A2', 'F3'], ['Bb1', 'F2', 'D3'], ['G2', 'D3', 'Bb3'], ['A1', 'E2', 'C#3']], cut: 760, every: 26, motif: 'warm', gain: 0.8, pulse: 52 },
    passage: { root: 'D', chord: [['D2', 'Ab2', 'C3'], ['Eb2', 'Bb2', 'F3'], ['D2', 'A2', 'Eb3'], ['G1', 'D2', 'Ab2']], cut: 360, every: 40, motif: 'low', gain: 0.75, hum: 1 },
    landfall: { root: 'D', chord: [['D2', 'A2', 'F#3'], ['E2', 'B2', 'G#3'], ['G2', 'D3', 'B3'], ['A2', 'E3', 'C#4']], cut: 1100, every: 22, motif: 'bright', gain: 0.85 },
    title: { root: 'D', chord: [['D2', 'A2', 'E3', 'F#3']], cut: 700, every: 60, motif: 'open', gain: 0.8 }
  };
  const MOTIF = { open: ['D4', 'A4', 'G4', 'E5'], warm: ['D4', 'A4', 'G4', 'B4'], low: ['D3', 'Ab3', 'G3', 'Eb4'], bright: ['D4', 'A4', 'G4', 'D5'] };

  function themeStep() {
    if (!ctx || !themeSess || themeSess.dead || ctx.state !== 'running') return;
    const th = THEMES[themeName], S = themeSess, t = ctx.currentTime + 0.1; S.n = (S.n || 0);
    const ch = th.chord[S.n % th.chord.length]; const per = th.every;
    // one chord per step; the step is 'every' seconds long, overlapping with the next so the sound never stops
    pad(S, S.music, t, ch.map(note), per * 0.5 + 6, { g: 0.06 * th.gain, cut: th.cut, cutTo: th.cut * 1.5, a: 5, r: 6, det: 6 });
    sub(S, S.music, t, note(ch[0]) / 2, per * 0.5 + 5, 0.1 * th.gain);
    if (S.n % 2 === 1 || th.motif === 'bright') { const m = MOTIF[th.motif]; m.forEach((n, i) => soft(S, S.music, t + 2.2 + i * 2.6, note(n), { g: 0.05 * th.gain, dur: 5.5, a: 1.4, r: 3.5, lp: 800, pan: (i % 2 ? 0.25 : -0.25) })); }      // round 8: soft tones 2.6 s apart (they were struck iron 0.5 to 1.15 s apart: a ding-dong)
    if (th.pulse) for (let k = 0; k < 8; k++) osc(S, S.music, { f: 48, t: t + k * 60 / th.pulse * 2, dur: 0.5, a: 0.005, r: 0.35, g: 0.05 * th.gain });
    if (th.hum) noise(S, S.sfx, { kind: 'brown', t, dur: per * 0.5 + 5, a: 4, r: 4, g: 0.05, filter: { type: 'lowpass', f: 140 } });
    S.n++;
  }
  function theme(name) {
    if (name === themeName && (themeSess || pending === name)) return;
    if (!ensure() || ctx.state !== 'running') {                                    // before a gesture: remember it, start on the first one
      pending = name; themeName = null;
      // A touch is not a permission to play sound until the finger lifts (browsers count keydown, mouse down, pointer-up and touch-end, not a touch's pointer-down):
      // the first version listened to pointerdown only, asked once, was refused on phones and never asked again. Now it asks on every kind of gesture until the engine runs.
      if (!gestureWired && name) {
        gestureWired = true; const evs = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
        const f = () => { unlock(); setTimeout(() => { if (ctx && ctx.state === 'running') { evs.forEach(e => removeEventListener(e, f, true)); gestureWired = false; } }, 250); };
        evs.forEach(e => addEventListener(e, f, true));
      }
      return;
    }
    if (themeSess) { themeSess.stop(2.2); themeSess = null; clearInterval(themeTimer); }
    themeName = name; if (!name || !THEMES[name]) { themeName = null; return; }
    themeSess = new Session(G, 3); themeStep(); themeTimer = setInterval(themeStep, THEMES[name].every * 500);
  }

  const api = {
    synth, graph, makeIR, note, rng,
    get ctx() { return ctx; }, get g() { return G; },
    get supported() { return !!(window.AudioContext || window.webkitAudioContext); },
    get running() { return !!ctx && ctx.state === 'running'; },
    get muted() { return set.mute; }, get volume() { return set.vol; },
    get on() { return !set.mute; },
    unlock, theme,
    setMuted(b) { set.mute = !!b; save(); if (G) G.apply(); dispatchEvent(new CustomEvent('proxima-sound', { detail: { mute: set.mute, vol: set.vol } })); },
    toggle() { api.setMuted(!set.mute); return !set.mute; },
    setVolume(v) { set.vol = clamp(+v || 0, 0, 1); save(); if (G) G.apply(); },
    session(fade) { return new Session(G, fade); },
    /* decode the narration once per context; `base` is the folder that holds manifest.json */
    loadVoices(base, c) {
      c = c || ctx; const cache = c.__voices || (c.__voices = {});
      if (cache.p) return cache.p;
      return cache.p = fetch(base + 'manifest.json').then(r => r.json()).then(m => Promise.all(m.lines.map(l => fetch(base + l.id + '.m4a').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(buf => { cache[l.id] = buf; return l; })))).then(ls => { cache.lines = ls; return cache; });
    }
  };
  window.ProxAudio = api;
  try { if (window.Audio && !window.Audio.theme) { window.Audio.theme = theme; window.Audio.engine = api; } } catch (e) { /* frozen */ }     // the browser's Audio constructor stays a constructor
})();
