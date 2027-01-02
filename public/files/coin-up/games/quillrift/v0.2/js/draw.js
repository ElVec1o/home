import { RING, focusOf, } from "./sim.js";

const GOLD = "#e8a04a";
const PARCHMENT = "#f4ead7";
const WAX = "#d6453e";

let grain = null;
let grainPattern = null;

function grainOf(ctx) {
  if (grainPattern) return grainPattern;
  grain = document.createElement("canvas");
  grain.width = 128;
  grain.height = 128;
  const g = grain.getContext("2d");
  if (!g) return null;
  const image = g.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 150 + Math.random() * 90;
    image.data[i] = v;
    image.data[i + 1] = v - 14;
    image.data[i + 2] = v - 32;
    image.data[i + 3] = 28;
  }
  g.putImageData(image, 0, 0);
  grainPattern = ctx.createPattern(grain, "repeat");
  return grainPattern;
}

function noise(t) {
  const s = Math.sin(t * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function easeOutBack(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

function star(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.4;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
}

export const radiusOf = (w, h) => Math.min(w, h) * 0.47;
const sizeOf = (R) => Math.max(19, R * 0.105);

/* the letter under a finger or the pointer, in canvas coordinates; letters on neighbouring rings can share an angle */
export function orbAt(world, w, h, x, y) {
  const R = radiusOf(w, h);
  let best = null;
  let near = Math.max(24, sizeOf(R) * 1.2);
  for (const orb of world.letters) {
    if (orb.snared) continue;
    const d = Math.hypot(x - w / 2 - Math.cos(orb.angle) * R * RING[orb.ring], y - h / 2 - Math.sin(orb.angle) * R * RING[orb.ring]);
    if (d < near) {
      near = d;
      best = orb;
    }
  }
  return best;
}

export function paint(ctx, world, w, h) {
  if (w < 2 || h < 2) return;

  const shake = world.reduce || !world.shake ? 0 : world.trauma * world.trauma;
  const ox = (noise(world.t * 1.7) - 0.5) * 18 * shake;
  const oy = (noise(world.t * 2.4 + 3) - 0.5) * 18 * shake;
  const rot = (noise(world.t * 1.4 + 9) - 0.5) * 0.03 * shake;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, "#2c241c");
  bg.addColorStop(0.42, "#14110e");
  bg.addColorStop(1, "#090807");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const pattern = grainOf(ctx);
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  const cx = w / 2 + ox;
  const cy = h / 2 + oy;
  const R = radiusOf(w, h);
  const focus = world.phase === "playing" || world.phase === "paused" ? focusOf(world) : null;
  const gate = world.lashTime > 0 ? 0.34 : 0.22;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const punch = 1 + world.punch * 0.028;
  ctx.scale(punch, punch);

  ctx.strokeStyle = "rgba(232,160,74,0.35)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const inner = R * 0.82;
    const outer = inner + (i % 6 === 0 ? R * 0.045 : R * 0.02);
    ctx.globalAlpha = i % 6 === 0 ? 0.55 : 0.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < RING.length; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, R * RING[i], 0, Math.PI * 2);
    ctx.strokeStyle = world.lashTime > 0 ? "rgba(232,160,74,0.7)" : "rgba(179,162,140,0.28)";
    ctx.lineWidth = world.lashTime > 0 ? 1.6 : 1;
    ctx.stroke();
  }

  if (world.phase === "playing" || world.phase === "paused") {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R * 0.74, world.aim - gate, world.aim + gate);
    ctx.closePath();
    ctx.fillStyle = "rgba(232,160,74,0.1)";
    ctx.fill();

    ctx.save();
    ctx.rotate(world.aim);
    const beam = ctx.createLinearGradient(R * 0.12, 0, R * 1.05, 0);
    beam.addColorStop(0, "rgba(232,160,74,0)");
    beam.addColorStop(0.45, "rgba(232,160,74,0.25)");
    beam.addColorStop(1, "rgba(232,160,74,0.95)");
    ctx.strokeStyle = beam;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(R * 0.18, 0);
    ctx.lineTo(R * 1.02, 0);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(R * 1.1, 0);
    ctx.lineTo(R * 0.96, -R * 0.028);
    ctx.lineTo(R * 0.96, R * 0.028);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (world.memories.length > 0) {
    ctx.font = `700 ${Math.max(11, R * 0.042)}px Quill, Palatino, Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const memory of world.memories) {
      ctx.fillStyle = memory.hot ? "rgba(232,160,74,0.8)" : "rgba(179,162,140,0.55)";
      const rad = R * 0.93;
      const half = ctx.measureText(memory.word).width / 2 + 4;
      const mx = Math.max(half - w / 2, Math.min(w / 2 - half, Math.cos(memory.angle) * rad));
      ctx.fillText(memory.word, mx, Math.max(12 - h / 2, Math.min(h / 2 - 12, Math.sin(memory.angle) * rad)));
    }
  }

  const fontSize = sizeOf(R);
  ctx.font = `700 ${fontSize}px Quill, Palatino, Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const orb of world.letters) {
    if (orb.snared) continue;
    const appear = Math.min(1, Math.max(0, (world.t - orb.born) / 0.28));
    const scale = easeOutBack(appear);
    const rad = R * RING[orb.ring];
    const x = Math.cos(orb.angle) * rad;
    const y = Math.sin(orb.angle) * rad;
    const focused = focus?.orb.id === orb.id;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * (focused ? 1.16 : 1), scale * (focused ? 1.16 : 1));
    if (focused) {
      ctx.beginPath();
      ctx.arc(0, 0, fontSize * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232,160,74,0.16)";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = GOLD;
      ctx.stroke();
    }
    if (orb.gilded) {
      ctx.beginPath();
      ctx.arc(0, 0, fontSize * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,224,138,0.18)";
      ctx.fill();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffe08a";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (orb.ch === "*") star(ctx, fontSize * 0.42);
    else {
      ctx.fillStyle = focused ? GOLD : orb.gilded ? "#ffe08a" : PARCHMENT;
      ctx.fillText(orb.ch.toUpperCase(), 0, fontSize * 0.04);
    }
    ctx.restore();
  }

  for (const particle of world.particles) {
    const alpha = Math.max(0, Math.min(1, particle.life / particle.max));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.nx * R, particle.ny * R, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const moon = R * 0.155;
  const cover = 1 - Math.min(1, Math.max(0, world.light / world.maxLight));
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, moon, 0, Math.PI * 2);
  ctx.fillStyle = PARCHMENT;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "#1a120e";
  ctx.beginPath();
  ctx.arc(moon * 2.15 * (1 - cover), 0, moon * 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, moon + 3, 0, Math.PI * 2);
  ctx.strokeStyle = cover > 0.75 ? WAX : GOLD;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (world.floaters.length > 0) {
    ctx.font = `700 ${Math.max(16, R * 0.07)}px Quill, Palatino, Georgia, serif`;
    ctx.textAlign = "center";
    for (const floater of world.floaters) {
      const p = 1 - floater.life / floater.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, floater.life * 1.3));
      ctx.fillStyle = floater.hot ? GOLD : PARCHMENT;
      ctx.fillText(floater.text, 0, -moon - 16 - p * 36);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  if (world.phase === "playing" && world.light < 6) {
    const pulse = 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(world.t * 6));
    const alpha = pulse * (1 - world.light / 6);
    const edge = ctx.createRadialGradient(w / 2, h / 2, R * 0.2, w / 2, h / 2, Math.max(w, h) * 0.6);
    edge.addColorStop(0, "rgba(214,69,62,0)");
    edge.addColorStop(1, `rgba(214,69,62,${alpha})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  }

  if (world.flash > 0.01) {
    ctx.fillStyle =
      world.flashHue === "wax" ? `rgba(214,69,62,${world.flash * 0.16})` : `rgba(232,160,74,${world.flash * 0.13})`;
    ctx.fillRect(0, 0, w, h);
  }

  const vignette = ctx.createRadialGradient(w / 2, h / 2, R * 0.5, w / 2, h / 2, Math.max(w, h) * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}
