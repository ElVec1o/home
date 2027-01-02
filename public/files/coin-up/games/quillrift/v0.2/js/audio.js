let ctx = null;
let master = null;
let sfx = null;
let music = null;
let drone = null;
let started = false;
let muted = false;

function ensure() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: "interactive" });
    master = ctx.createGain();
    sfx = ctx.createGain();
    music = ctx.createGain();
    sfx.gain.value = 0.85;
    music.gain.value = 0.55;
    master.gain.value = muted ? 0 : 0.9;
    sfx.connect(master);
    music.connect(master);
    master.connect(ctx.destination);
  }
  /* iOS says "interrupted" after a call or a switch of apps */
  if (ctx.state !== "running") void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensure();
  if (!started) {
    started = true;
    startDrone();
  }
}

export function resumeAudio() {
  if (ctx && ctx.state !== "running") void ctx.resume();
}

export function setMuted(next) {
  muted = next;
  if (!master || !ctx) return;
  master.gain.setTargetAtTime(next ? 0 : 0.9, ctx.currentTime, 0.03);
}

function env(peak, dur, when) {
  if (!ctx || !sfx) return null;
  const gain = ctx.createGain();
  gain.connect(sfx);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  return gain;
}

function tone(freq, dur, type, peak, slideTo) {
  const audio = ensure();
  if (!audio || muted) return;
  const when = audio.currentTime;
  const gain = env(peak, dur, when);
  if (!gain) return;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), when + dur);
  osc.connect(gain);
  osc.start(when);
  osc.stop(when + dur + 0.02);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

export function playSnare(perfect) {
  const wobble = 0.94 + Math.random() * 0.12;
  if (perfect) {
    tone(880 * wobble, 0.12, "sine", 0.09);
    tone(1320 * wobble, 0.14, "triangle", 0.05);
  } else {
    tone(620 * wobble, 0.07, "sine", 0.06);
  }
}

export function playBind(resonant) {
  tone(523, 0.22, "triangle", 0.07);
  tone(659, 0.24, "triangle", 0.05);
  tone(784, 0.28, "sine", 0.05);
  if (resonant) tone(1046, 0.32, "sine", 0.04);
}

export function playFail() {
  tone(196, 0.18, "square", 0.035, 90);
}

export function playLash() {
  tone(988, 0.1, "sine", 0.05);
  tone(1318, 0.16, "triangle", 0.04);
}

export function playReady() {
  tone(740, 0.05, "sine", 0.03);
}

export function playHeartbeat() {
  tone(90, 0.12, "sine", 0.06);
}

function startDrone() {
  const audio = ensure();
  if (!audio || !music || drone) return;
  drone = audio.createGain();
  drone.gain.value = 0.045;
  drone.connect(music);
  const a = audio.createOscillator();
  const b = audio.createOscillator();
  a.type = "sine";
  b.type = "triangle";
  a.frequency.value = 110;
  b.frequency.value = 164.81;
  a.connect(drone);
  b.connect(drone);
  a.start();
  b.start();
}

export function suspendAudio() {
  if (ctx && ctx.state === "running") void ctx.suspend();
}
