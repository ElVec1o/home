/* Developer tool, not loaded by the game: measures a render of the opening film's sound (IntroScore.render) in a browser.
   Loudness after ITU-R BS.1770-4 (K-weighting, 400 ms blocks, absolute gate -70 LUFS, relative gate -10 LU); short-term loudness over 3 s; sample peak and a 4x
   oversampled true peak; clipped samples; quiet gaps; the voice against the bed line by line (speech band 300 to 4000 Hz); spectral balance per shot.
   Use:  IntroMeasure.run({voiceBase:'intro/voice/'}).then(r => ...)   r is plain JSON.   Nothing here is heard: it is measurement, not listening. */
(function () {
  'use strict';
  const db = x => 20 * Math.log10(Math.max(x, 1e-9)), r1 = x => Math.round(x * 10) / 10;

  function biquad(x, b0, b1, b2, a1, a2) { const y = new Float32Array(x.length); let z1 = 0, z2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; } return y; }
  function kweight(x, sr) {
    let K = Math.tan(Math.PI * 1681.974450955533 / sr), Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), Q = 0.7071752369554196, a0 = 1 + K / Q + K * K;
    let y = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
    K = Math.tan(Math.PI * 38.13547087602444 / sr); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
    return biquad(y, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  }
  /* loudness: integrated, plus momentary (400 ms) and short-term (3 s) series, once per 0.5 s */
  function lufs(buf) {
    const sr = buf.sampleRate, n = buf.length, ch = [kweight(buf.getChannelData(0), sr), kweight(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0), sr)];
    const cs = ch.map(c => { const s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i] + c[i] * c[i]; return s; });
    const ms = (a, b) => { const A = Math.max(0, Math.round(a * sr)), B = Math.min(n, Math.round(b * sr)); if (B <= A) return 0; return (cs[0][B] - cs[0][A] + cs[1][B] - cs[1][A]) / (B - A); };
    const L = z => -0.691 + 10 * Math.log10(Math.max(z, 1e-12)), secs = n / sr, blocks = [];
    for (let t = 0; t + 0.4 <= secs + 1e-6; t += 0.1) blocks.push(ms(t, t + 0.4));
    const abs = blocks.filter(z => L(z) > -70); let integ = -Infinity;
    if (abs.length) { const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10, g = abs.filter(z => L(z) > rel); if (g.length) integ = L(g.reduce((a, b) => a + b, 0) / g.length); }
    const mom = [], sho = []; for (let t = 0; t < secs; t += 0.5) { mom.push(r1(L(ms(t - 0.2, t + 0.2)))); sho.push(r1(L(ms(t - 1.5, t + 1.5)))); }
    const st = sho.filter(v => v > -70).sort((a, b) => a - b), lra = st.length > 4 ? r1(st[Math.floor(st.length * 0.95)] - st[Math.floor(st.length * 0.1)]) : 0;
    return { integrated: r1(integ), momentary: mom, shortTerm: sho, lra, momentaryMax: Math.max.apply(null, mom), shortTermMax: Math.max.apply(null, sho) };
  }
  /* true peak with 4x oversampling (a short windowed sinc) */
  function truePeak(buf) {
    const taps = []; for (let ph = 1; ph < 4; ph++) { const row = []; let s = 0; for (let k = -8; k < 8; k++) { const x = k + 1 - ph / 4 - 1 + 0, d = k - ph / 4 + 0.0; const xx = (k + 1) - ph / 4 - 1; const v = (Math.abs(d) < 1e-9 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos(Math.PI * d / 9)); row.push(v); s += v; } taps.push(row.map(v => v / s)); }
    let tp = 0, sp = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) { const x = buf.getChannelData(c); for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > sp) sp = a; if (a > 0.5) for (let ph = 0; ph < 3; ph++) { let acc = 0; const row = taps[ph]; for (let k = -8; k < 8; k++) { const j = i + k; if (j >= 0 && j < x.length) acc += x[j] * row[k + 8]; } if (Math.abs(acc) > tp) tp = Math.abs(acc); } } }
    return { samplePeakDb: r1(db(sp)), truePeakDb: r1(db(Math.max(tp, sp))) };
  }
  function fft(re, im) { const N = re.length; for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = i + k, v = i + k + len / 2, xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr; re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
  /* mean power spectrum of a window (Hann, 4096, hop 2048), summed into the given bands: returns dB per band (relative to full scale sine = 0 dB approx) */
  const BANDS = [[20, 60], [60, 150], [150, 400], [400, 1000], [1000, 2500], [2500, 5000], [5000, 10000], [10000, 16000]];
  function bandsOf(buf, t0, t1, bands) {
    bands = bands || BANDS; const sr = buf.sampleRate, F = 4096, x = buf.getChannelData(0), y = buf.numberOfChannels > 1 ? buf.getChannelData(1) : x, re = new Float32Array(F), im = new Float32Array(F), acc = new Float64Array(bands.length); let m = 0;
    const a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(buf.length - F, Math.floor(t1 * sr));
    for (let s = a; s <= b; s += F / 2) { for (let i = 0; i < F; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / F); re[i] = 0.5 * (x[s + i] + y[s + i]) * w; im[i] = 0; } fft(re, im); m++;
      for (let k = 1; k < F / 2; k++) { const f = k * sr / F; for (let q = 0; q < bands.length; q++) if (f >= bands[q][0] && f < bands[q][1]) acc[q] += re[k] * re[k] + im[k] * im[k]; } }
    return Array.from(acc, v => r1(10 * Math.log10(Math.max(v / Math.max(1, m), 1e-18) / (F * F / 4)))); }
  function rmsDb(buf, t0, t1) { const sr = buf.sampleRate, a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(buf.length, Math.floor(t1 * sr)); let e = 0, n = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const x = buf.getChannelData(c); for (let i = a; i < b; i++) e += x[i] * x[i]; n += Math.max(0, b - a); } return r1(10 * Math.log10(Math.max(e / Math.max(1, n), 1e-18))); }
  function quietGaps(buf, thr) { const sr = buf.sampleRate, x = buf.getChannelData(0), w = Math.floor(sr * 0.1), out = []; let run = 0; for (let i = 0; i + w <= buf.length; i += w) { let e = 0; for (let k = i; k < i + w; k++) e += x[k] * x[k]; if (db(Math.sqrt(e / w)) < thr) run++; else { if (run >= 5) out.push([r1(i / sr - run * 0.1), r1(run * 0.1)]); run = 0; } } if (run >= 5) out.push([r1(buf.length / sr - run * 0.1), r1(run * 0.1)]); return out; }
  function clippedSamples(buf) { let c = 0, near = 0; for (let k = 0; k < buf.numberOfChannels; k++) { const x = buf.getChannelData(k); for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a >= 0.999) c++; else if (a >= 0.89) near++; } } return { clipped: c, over_minus1dB: near }; }

  async function run(o) {
    o = o || {}; const S = window.IntroScore, TL = S.TL, END = o.secs || TL.END, base = o.voiceBase, man = await fetch(base + 'manifest.json').then(r => r.json()), out = { sr: 32000, secs: END, volume: o.volume == null ? 0.8 : o.volume };
    const R = async (stem, extra) => S.render(END, Object.assign({ voice: true, voiceBase: base, stem, volume: o.volume }, extra || {}));
    const full = await R('all'), voice = await R('voice'), bed = await R('bed'), raw = await R('all', { nolimit: true });
    out.mix = Object.assign({ lufs: lufs(full) }, truePeak(full), clippedSamples(full)); out.mix.gaps = quietGaps(full, -60);
    out.mixNoLimiter = Object.assign({}, truePeak(raw), clippedSamples(raw), { lufsIntegrated: lufs(raw).integrated });
    const lv = lufs(voice), lb = lufs(bed); out.voiceStem = { integrated: lv.integrated, ...truePeak(voice) }; out.bedStem = { integrated: lb.integrated, ...truePeak(bed) };
    // the voice lines: speech band against the bed under it, and how far the music steps back
    const sp = [[300, 4000]], lines = [];
    for (const l of man.lines) { const t0 = TL.voice[l.id]; if (t0 == null) continue; const end = t0 + (l.speechEnd || l.dur), v = bandsOf(voice, t0, end, sp)[0], b = bandsOf(bed, t0, end, sp)[0], pre = bandsOf(bed, Math.max(0, t0 - 2.5), t0 - 0.4, sp)[0], bedAll = rmsDb(bed, t0, end), vAll = rmsDb(voice, t0, end);
      const hi = bandsOf(voice, t0, end, [[5000, 16000]])[0], lo = bandsOf(voice, t0, end, [[100, 5000]])[0];
      lines.push({ id: l.id, t0, end: r1(end), voiceDb: v, bedDb: b, snrDb: r1(v - b), bedBeforeDb: pre, duckDb: r1(b - pre), voiceRmsDb: vAll, bedRmsDb: bedAll, voiceAbove5kDb: r1(hi - lo) }); }
    out.lines = lines;
    // shots: loudness and spectrum of the whole mix
    out.shots = Object.keys(TL.shots).map(id => { const a = TL.shots[id][0], b = TL.shots[id][1]; return { id, t0: a, t1: b, rmsDb: rmsDb(full, a, b), bands: bandsOf(full, a + 0.2, b - 0.2) }; });
    out.bands = BANDS;
    out.events = {}; for (const [name, t] of [['crack', TL.crack], ['impact', TL.impact], ['ignite', TL.ignite]]) out.events[name] = { t, rmsBefore: rmsDb(full, t - 1.2, t - 0.1), rmsAfter: rmsDb(full, t, t + 0.4), preGap: rmsDb(full, t - 0.5, t - 0.05) };
    // the five seconds before the impact: the film's deliberate silence
    out.preImpact = []; for (let t = TL.impact - 6; t < TL.impact + 3; t += 1) out.preImpact.push([r1(t), rmsDb(full, t, t + 1)]);
    return out;
  }
  window.IntroMeasure = { run, lufs, truePeak, bandsOf, rmsDb, quietGaps, clippedSamples, BANDS };
})();
