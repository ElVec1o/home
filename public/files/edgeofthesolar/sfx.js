/* Sound, all made here. The static is the noise of the system: silence a world and the game gets quieter.
   Motif: short, long, three times (E B, D A, C G). Every note starts at zero. Nobody has listened to this yet: see CHANGELOG. */
(function () {
  'use strict';
  const X = window.Sfx = window.Sound = { on: true }; let ctx = null, music, fx, master, hiss, hissGain, timer = 0, last = {};
  const vol = { music: 0.6, fx: 0.7 }; try { Object.assign(vol, JSON.parse(localStorage.getItem('edge-sound') || '{}')); } catch (e) { /* no storage: defaults */ }
  X.vol = vol;
  const keep = () => { try { localStorage.setItem('edge-sound', JSON.stringify(vol)); } catch (e) { /* no storage */ } };
  function graph() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); master = ctx.createGain(); music = ctx.createGain(); fx = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12;
    music.connect(master); fx.connect(master); master.connect(lim); lim.connect(ctx.destination); master.gain.value = 0; set();
    const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.86 + (Math.random() * 2 - 1) * 0.14; d[i] = y * Math.min(1, i / 4000, (n - i) / 4000); }
    hiss = ctx.createBufferSource(); hiss.buffer = b; hiss.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.5; hissGain = ctx.createGain(); hissGain.gain.value = 0; hiss.connect(bp); bp.connect(hissGain); hissGain.connect(music); hiss.start();
    for (const [f, v] of [[65.4, 0.05], [98, 0.035], [196.2, 0.012]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = 0; g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.linearRampToValueAtTime(v, ctx.currentTime + 6); o.connect(g); g.connect(music); o.start(); }
    const tune = () => { if (ctx.state === 'running' && !document.hidden && !X.film) motif(); timer = setTimeout(tune, 34000 + Math.random() * 16000); }; timer = setTimeout(tune, 2500);
  }
  function set() { if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(X.on ? 0.9 : 0, t, 0.12); music.gain.setTargetAtTime(vol.music, t, 0.1); fx.gain.setTargetAtTime(vol.fx, t, 0.1); keep(); }
  function note(f, t, len, v, attack, to) { const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 850; g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(lp); lp.connect(g); g.connect(to); o.start(t); o.stop(t + len + 0.05); o.onended = () => g.disconnect(); }
  function motif() { let t = ctx.currentTime + 0.1; for (const [a, b] of [[329.6, 493.9], [293.7, 440], [261.6, 392]]) { note(a, t, 2.4, 0.07, 0.9, music); note(b, t + 1.1, 5, 0.09, 1.2, music); t += 5.2; } }
  X.wake = () => { if (!ctx) { try { graph(); } catch (e) { X.dead = true; console.warn('no sound on this machine: ' + e.message); return; } } if (ctx.state !== 'running') ctx.resume().catch(() => { /* asked again at the next touch */ }); };
  const kinds = ['pointerup', 'touchend', 'click', 'keydown'], ask = () => { if (X.dead) return; X.wake(); if (ctx && ctx.state === 'running') kinds.forEach((k) => removeEventListener(k, ask, true)); }; kinds.forEach((k) => addEventListener(k, ask, true));
  X.noise = (n) => { if (hissGain) hissGain.gain.setTargetAtTime(Math.min(0.5, n * 0.0055), ctx.currentTime, 1.2); };
  const S = { click: [[392, 0, 0.18, 0.05]], off: [[293.7, 0, 0.5, 0.11], [196, 0.12, 0.8, 0.1]], on: [[196, 0, 0.4, 0.09], [293.7, 0.1, 0.5, 0.09]], no: [[174.6, 0, 0.4, 0.1]], good: [[329.6, 0, 0.7, 0.09], [493.9, 0.2, 1.3, 0.09]], bad: [[392, 0, 0.9, 0.1], [329.6, 0.35, 1.4, 0.1]], week: [[130.8, 0, 1.2, 0.1], [261.6, 0.05, 1, 0.04]], card: [[261.6, 0, 1.4, 0.08], [392, 0.4, 1.8, 0.07]], end: [[261.6, 0, 3, 0.09], [392, 1.1, 5, 0.1]] };
  X.play = (k) => { if (!ctx || ctx.state !== 'running' || !X.on || !S[k]) return; const n = performance.now(); if (n - (last[k] || -999) < 70) return; last[k] = n; for (const [f, d, len, v] of S[k]) note(f, ctx.currentTime + 0.01 + d, len, v, 0.03, fx); };
  /* the film's notes, on the music's own volume */
  X.tones = (a) => { if (ctx && ctx.state === 'running' && X.on) for (const [f, d, len, v] of a) note(f, ctx.currentTime + 0.02 + d, len, v, Math.min(0.5, len * 0.12), music); };
  X.sleep = (on) => { if (!ctx) return; if (on) ctx.suspend(); else ctx.resume().catch(() => { /* next touch */ }); };
  X.set = set; X.mute = () => { X.on = !X.on; set(); return X.on; };
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume().catch(() => { /* next touch */ }); });
})();
