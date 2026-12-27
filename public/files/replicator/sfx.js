/* Sound made by code. Motif of this game: E B C# G#. Every note starts at zero. */
(function () {
  'use strict';
  let ctx = null, out = null, next = 0, muted = false, beat = 0;
  try { muted = localStorage.getItem('replicator-muted') === '1'; } catch (e) { /* no storage */ }
  const E = 164.81, B = 246.94, Cs = 277.18, Gs = 207.65;
  function start() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC({ latencyHint: 'playback' }); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.9;
      const lim = ctx.createDynamicsCompressor(); out.connect(lim); lim.connect(ctx.destination); next = 0; setInterval(music, 1000);
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  }
  function tone(f, at, attack, len, vol, type) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = f; g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.onended = () => g.disconnect(); o.start(t); o.stop(t + len + 0.05);
  }
  /* a quiet bed, and the motif now and then */
  function music() {
    if (!ctx || ctx.state !== 'running' || ctx.currentTime < next) return;
    next = ctx.currentTime + 7.5; const root = [E / 2, E / 2, Gs / 2, B / 4][beat % 4];
    tone(root, 0, 2.5, 9.5, 0.045); tone(root * 3, 0.4, 3, 9, 0.014, 'triangle');
    if (beat % 2 === 1) [E * 2, B, Cs * 2, Gs * 2].forEach((f, i) => tone(f, 1 + i * 1.3 + (i === 3) * 0.6, 0.15, 3, 0.03));
    beat++;
  }
  const FX = {
    click: () => tone(Cs * 2, 0, 0.01, 0.09, 0.05, 'triangle'),
    no: () => { tone(Gs, 0, 0.02, 0.22, 0.08, 'triangle'); tone(E, 0.1, 0.02, 0.28, 0.08, 'triangle'); },
    launch: () => { tone(E / 2, 0, 0.2, 1.1, 0.09, 'triangle'); tone(B, 0.15, 0.3, 1, 0.04); },
    good: () => [E * 2, B * 2, Gs * 4].forEach((f, i) => tone(f, i * 0.14, 0.03, 0.8, 0.055)),
    cargo: () => { tone(B, 0, 0.03, 0.4, 0.05); tone(E * 2, 0.12, 0.03, 0.5, 0.05); },
    warn: () => { tone(392, 0, 0.15, 0.8, 0.11); tone(330, 0.55, 0.15, 1.1, 0.11); },
    win: () => [E, Gs, B, E * 2, B * 2, E * 4].forEach((f, i) => tone(f, i * 0.28, 0.1, 2.4, 0.08)),
    lose: () => [B, Gs, E, E / 2].forEach((f, i) => tone(f, i * 0.7, 0.25, 2.6, 0.08, 'triangle')),
  };
  let last = {};
  window.Sfx = {
    start,
    play(n) { const now = performance.now(); if (now - (last[n] || 0) < 70) return; last[n] = now; if (FX[n]) FX[n](); },
    get muted() { return muted; },
    mute() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.9; try { localStorage.setItem('replicator-muted', muted ? '1' : '0'); } catch (e) { /* no storage */ } },
    hide(h) { if (ctx) (h ? ctx.suspend() : ctx.resume()); },
  };
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, start, true));
})();
