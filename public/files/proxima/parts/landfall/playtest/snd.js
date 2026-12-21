(async function () {
  // Sound measurement (read-only): taps the engine's master gain with an analyser, plays each effect and each theme, reports peak and RMS.
  let out_ceil; const A = window.ProxAudio, ctx = A.ctx; const an = ctx.createAnalyser(); an.fftSize = 2048; (A.g.out || A.g.master).connect(an); out_ceil = A.g.ceil;
  const buf = new Float32Array(an.fftSize); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function meas(ms) {
    let peak = 0, sum = 0, n = 0; const t0 = performance.now();
    while (performance.now() - t0 < ms) { an.getFloatTimeDomainData(buf); for (const v of buf) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; n++; } await sleep(20); }
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4), dbfs: +(20 * Math.log10(Math.max(1e-6, peak))).toFixed(1) };
  }
  const out = { ceil: out_ceil }; A.theme(null); await sleep(4000); out.silence = await meas(600);
  for (const k of ['click', 'ok', 'nope', 'build', 'zone', 'good', 'warn', 'alarm', 'found']) { LSfx.play(k); out[k] = await meas(1300); await sleep(300); }
  out.vol = A.volume;
  A.theme('landfall'); await sleep(2500); out.theme_landfall = await meas(6000);
  A.theme('title'); await sleep(2500); out.theme_title = await meas(6000);
  A.theme('landfall'); LSfx.play('build'); LSfx.play('alarm'); LSfx.play('found'); out.worst_mix = await meas(1500);
  window.__snd = out; return out;
})()
