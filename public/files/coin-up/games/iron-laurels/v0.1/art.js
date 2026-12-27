/* Iron Laurels art: hand-rasterised pixel athletes and stadiums. */
'use strict';
const VW = 480, VH = 270;

const LOOKS = [
  { name: 'KIKO MARR', tag: 'MARR', skin: '#d9955f', hair: '#1b1420', top: '#ff6a2b', bot: '#2a1c6b', trim: '#ffe45c', shoe: '#ffffff', style: 'short', band: '#35e6e0' },
  { name: 'SABLE ORTA', tag: 'ORTA', skin: '#f2bd92', hair: '#c3341f', top: '#14b8a6', bot: '#0f3b57', trim: '#ffffff', shoe: '#ffe45c', style: 'tail', band: '#ffffff' },
  { name: 'DUKE HALVAR', tag: 'HALV', skin: '#efb489', hair: '#e8b23a', top: '#d61f45', bot: '#1c1c2e', trim: '#ffffff', shoe: '#35e6e0', style: 'mop', band: null, beard: true },
  { name: 'AMARA VANCE', tag: 'VANC', skin: '#8a5236', hair: '#140d10', top: '#ffd23f', bot: '#5b23a8', trim: '#ff3d9a', shoe: '#ff3d7f', style: 'bun', band: '#ff3d9a' },
];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const tint = (c, k) => hex(c).map((v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
const RAMPS = new Map();
function ramp(c, far) {
  const key = c + far;
  let r = RAMPS.get(key);
  if (!r) { const d = far ? -0.3 : 0; r = [tint(c, 0.28 + d), tint(c, d), tint(c, -0.32 + d * 0.6)]; RAMPS.set(key, r); }
  return r;
}
const INK = [28, 12, 40];

/* ---------- the raster: tapered limbs with three-tone shading and a one pixel ink line ---------- */
const SW = 128, SH = 128, OX = 64, OY = 76;
const spriteCv = document.createElement('canvas'); spriteCv.width = SW; spriteCv.height = SH;
const spriteG = spriteCv.getContext('2d');
const img = spriteG.createImageData(SW, SH), px = img.data;

function dot(x, y, col) { if (x < 0 || y < 0 || x >= SW || y >= SH) return; const i = (y * SW + x) * 4; px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255; }
function capsule(a, b, ra, rb, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
  const m = Math.max(ra, rb) + 1;
  const x0 = Math.floor(Math.min(a[0], b[0]) - m), x1 = Math.ceil(Math.max(a[0], b[0]) + m);
  const y0 = Math.floor(Math.min(a[1], b[1]) - m), y1 = Math.ceil(Math.max(a[1], b[1]) + m);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let t = ((x + 0.5 - a[0]) * dx + (y + 0.5 - a[1]) * dy) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = a[0] + dx * t, cy = a[1] + dy * t, r = ra + (rb - ra) * t;
    const ex = x + 0.5 - cx, ey = y + 0.5 - cy, d = Math.hypot(ex, ey);
    if (d > r) continue;
    const s = (-ex * 0.55 - ey * 0.83) / Math.max(1, r);
    dot(x, y, col[s > 0.34 ? 0 : s < -0.3 ? 2 : 1]);
  }
}
/* a limb in one go: ink first, then the fill, so it reads against the limb behind it */
function limb(parts) {
  for (const [a, b, ra, rb] of parts) capsule(a, b, ra + 1.05, rb + 1.05, [INK, INK, INK]);
  for (const [a, b, ra, rb, col] of parts) capsule(a, b, ra, rb, col);
}
const add = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/* pose angles: 0 points down, positive swings forward. lean tips the trunk forward. rot turns the whole body. */
const P = (o) => Object.assign({ lean: 0.08, head: 0, aN: [0.15, 0.3], aF: [-0.15, 0.3], lN: [0.12, 0.06], lF: [-0.12, 0.06], rot: 0 }, o);
function blend(p, q, t) {
  const l = (a, b) => a + (b - a) * t, v = (a, b) => [l(a[0], b[0]), l(a[1], b[1])];
  return { lean: l(p.lean, q.lean), head: l(p.head, q.head), aN: v(p.aN, q.aN), aF: v(p.aF, q.aF), lN: v(p.lN, q.lN), lF: v(p.lF, q.lF), rot: l(p.rot, q.rot) };
}
function skeleton(p) {
  const hip = [0, 0];
  const chest = [Math.sin(p.lean) * 19, -Math.cos(p.lean) * 19];
  const sho = mix(hip, chest, 0.93);
  const neck = [chest[0] + Math.sin(p.lean) * 3, chest[1] - Math.cos(p.lean) * 3];
  const headC = [neck[0] + Math.sin(p.lean + p.head) * 6.6, neck[1] - Math.cos(p.lean + p.head) * 6.6];
  const leg = (h, off) => { const at = [hip[0] + off, hip[1] + 1]; const knee = add(at, h[0], 15.5); const ankle = add(knee, h[0] - h[1], 15); const toe = add(ankle, Math.max(-0.5, Math.min(2.4, h[0] - h[1] + 1.5)), 6); return { at, knee, ankle, toe }; };
  const arm = (a, off) => { const at = [sho[0] + off, sho[1] + 1]; const elbow = add(at, a[0], 11); const hand = add(elbow, a[0] + a[1], 10.5); return { at, elbow, hand }; };
  const s = { hip, chest, sho, neck, headC, lN: leg(p.lN, 1), lF: leg(p.lF, -1), aN: arm(p.aN, 1), aF: arm(p.aF, -1) };
  if (p.rot) {
    const c = Math.cos(p.rot), n = Math.sin(p.rot), mid = [chest[0] / 2, chest[1] / 2];
    const turn = (v) => { const x = v[0] - mid[0], y = v[1] - mid[1]; const a = mid[0] + x * c - y * n, b = mid[1] + x * n + y * c; v[0] = a; v[1] = b; };
    const seen = new Set();
    for (const g of [s, s.lN, s.lF, s.aN, s.aF]) for (const v of Object.values(g)) if (Array.isArray(v) && !seen.has(v)) { seen.add(v); turn(v); }
  }
  return s;
}
/* how far below the hips the lowest foot is, to stand a pose on the ground */
function footDrop(p) { const s = skeleton(p); return Math.max(s.lN.ankle[1], s.lF.ankle[1], s.lN.toe[1], s.lF.toe[1]) + 2; }

function drawBody(look, p) {
  px.fill(0);
  const s = skeleton(p), O = (v) => [v[0] + OX, v[1] + OY];
  const skin = ramp(look.skin), skinF = ramp(look.skin, true), top = ramp(look.top), bot = ramp(look.bot), botF = ramp(look.bot, true), shoe = ramp(look.shoe), shoeF = ramp(look.shoe, true), trim = ramp(look.trim), hair = ramp(look.hair);
  const arm = (a, sk) => limb([[O(a.at), O(a.elbow), 3.4, 2.5, sk], [O(a.elbow), O(a.hand), 2.7, 1.7, sk], [O(a.hand), O(mix(a.elbow, a.hand, 1.14)), 2.1, 2.1, sk]]);
  const leg = (l, sk, sh, sho) => {
    const calf = mix(l.knee, l.ankle, 0.3);
    limb([[O(l.at), O(l.knee), 4.7, 3.1, sk], [O(l.knee), O(calf), 3.1, 3.5, sk], [O(calf), O(l.ankle), 3.5, 1.7, sk]]);
    limb([[O(l.at), O(mix(l.at, l.knee, 0.52)), 5.1, 4.1, sh]]);
    limb([[O(l.ankle), O(l.toe), 2.7, 1.8, sho]]);
  };
  arm(s.aF, skinF);
  leg(s.lF, skinF, botF, shoeF);
  /* trunk: hips, waist, a broad chest, then the singlet trim */
  const waist = mix(s.hip, s.chest, 0.35), upper = mix(s.hip, s.chest, 0.78);
  limb([[O(s.hip), O(waist), 5.4, 4.7, bot], [O(waist), O(upper), 4.7, 7.3, top], [O(upper), O(s.chest), 7.3, 5.2, top]]);
  capsule(O(mix(s.hip, s.chest, 0.22)), O(mix(s.hip, s.chest, 0.3)), 4.8, 4.8, trim);
  const fwd = [Math.cos(p.lean + p.rot) * 3, Math.sin(p.lean + p.rot) * 3];
  capsule(O([upper[0] + fwd[0], upper[1] + fwd[1]]), O([waist[0] + fwd[0], waist[1] + fwd[1]]), 1.1, 1.1, trim);
  leg(s.lN, skin, bot, shoe);
  /* neck and head, in the head's own frame: u forward, v up */
  limb([[O(s.chest), O(s.neck), 2.8, 2.6, skin]]);
  const a = p.lean + p.head + p.rot, H = O(s.headC);
  const at = (u, v) => [H[0] + Math.cos(a) * u + Math.sin(a) * v, H[1] + Math.sin(a) * u - Math.cos(a) * v];
  if (look.style === 'tail') limb([[at(-4, 2), at(-10, -1), 3, 2.4, hair], [at(-10, -1), at(-12, -7), 2.4, 1, hair]]);
  if (look.style === 'bun') limb([[at(-4.5, 5), at(-5, 5.5), 3.4, 3.4, hair]]);
  limb([[at(0, 0.3), at(0.6, -0.6), 5.8, 5.6, skin]]);
  capsule(at(5.2, -0.6), at(6.2, -1.6), 1.4, 1, skin);
  if (look.beard) capsule(at(-0.5, -4.2), at(4.6, -3.6), 2.6, 2, hair);
  capsule(at(-1.6, 4.2), at(3.2, 4.3), 3, 2.2, hair);
  capsule(at(-3.9, 3), at(-4.3, -1), 2.8, 1.7, hair);
  if (look.style === 'mop') { capsule(at(-3, 4.5), at(2, 6), 3.2, 2.2, hair); capsule(at(-5, 1), at(-6, -4), 2.6, 1.4, hair); }
  if (look.band) capsule(at(-5, 1.6), at(5, 2.6), 1.15, 1.15, ramp(look.band));
  const e = at(2.9, -0.2), e2 = at(2.9, -1.2), mo = at(3.6, -3.4), br = at(2.7, 1.1), br2 = at(3.9, 1.1), ear = at(-1.8, -0.8);
  dot(e[0] | 0, e[1] | 0, INK); dot(e2[0] | 0, e2[1] | 0, INK); dot(br[0] | 0, br[1] | 0, INK); dot(br2[0] | 0, br2[1] | 0, INK);
  if (!look.beard) dot(mo[0] | 0, mo[1] | 0, ramp(look.skin)[2]);
  dot(ear[0] | 0, ear[1] | 0, ramp(look.skin)[2]);
  arm(s.aN, skin);
  /* shoulder of the singlet over the near arm */
  capsule(O(s.aN.at), O(mix(s.aN.at, s.aN.elbow, 0.18)), 3.5, 3, top);
  spriteG.putImageData(img, 0, 0);
  return s;
}
/* draw an athlete with the hips at (x, y). face -1 looks left. Returns joints in screen space. */
function athlete(g, look, p, x, y, face = 1, scale = 1) {
  const s = drawBody(look, p);
  g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(face * scale, scale); g.drawImage(spriteCv, -OX, -OY); g.restore();
  const at = (v) => [x + v[0] * face * scale, y + v[1] * scale];
  return { handN: at(s.aN.hand), handF: at(s.aF.hand), elbowN: at(s.aN.elbow), head: at(s.headC), footN: at(s.lN.ankle), footF: at(s.lF.ankle), chest: at(s.chest), hip: [x, y] };
}
/* feet on the ground line gy */
const standing = (g, look, p, x, gy, face = 1, scale = 1) => athlete(g, look, p, x, gy - footDrop(p) * scale, face, scale);

/* ---------- animation poses ---------- */
function runPose(ph, effort, arms = true) {
  const k = 0.35 + 0.65 * Math.min(1, effort);
  const leg = (f) => { const h = Math.sin(f) * 0.95 * k + 0.18 * k; const swing = Math.max(0, Math.cos(f)); const kn = 0.16 + swing * 1.9 * k + Math.max(0, -Math.sin(f)) * 0.55 * k; return [h, kn]; };
  const arm = (f) => [Math.sin(f) * 1.15 * k, 0.5 + 1.15 * k];
  return P({ lean: 0.1 + 0.28 * k, head: -0.14 * k, lN: leg(ph), lF: leg(ph + Math.PI), aN: arms ? arm(ph + Math.PI) : [0.2, 1.4], aF: arms ? arm(ph) : [0.4, 1.5] });
}
const POSE = {
  stand: P({}),
  set: P({ lean: 1.35, head: -1.0, aN: [0.05, 0.02], aF: [-0.2, 0.02], lN: [1.0, 1.9], lF: [-0.2, 1.15] }),
  marks: P({ lean: 1.0, head: -0.6, aN: [0.1, 0.05], aF: [-0.1, 0.05], lN: [1.35, 2.5], lF: [0.05, 1.95] }),
  cheer: P({ lean: -0.06, head: -0.15, aN: [2.75, 0.3], aF: [-2.7, -0.25], lN: [0.3, 0.05], lF: [-0.3, 0.05] }),
  sad: P({ lean: 0.5, head: 0.5, aN: [0.35, 0.15], aF: [0.1, 0.15], lN: [0.45, 0.8], lF: [-0.1, 0.55] }),
  fallen: P({ lean: -1.25, head: 0.4, aN: [-0.9, 0.5], aF: [-1.4, 0.3], lN: [1.6, 0.5], lF: [1.25, 1.2] }),
  takeoff: P({ lean: -0.05, aN: [-1.0, 1.0], aF: [2.3, 0.4], lN: [-0.45, 0.1], lF: [1.55, 1.7] }),
  hang: P({ lean: -0.3, head: 0.1, aN: [2.9, 0.1], aF: [2.6, 0.2], lN: [-0.4, 1.5], lF: [-0.15, 1.7] }),
  reach: P({ lean: 0.55, aN: [1.5, 0.1], aF: [1.2, 0.2], lN: [1.55, 0.15], lF: [1.35, 0.25] }),
  land: P({ lean: 0.55, head: -0.3, aN: [1.3, 0.3], aF: [0.9, 0.3], lN: [1.6, 2.0], lF: [1.4, 1.9] }),
  hurdle: P({ lean: 0.85, head: -0.6, aN: [-0.7, 0.9], aF: [1.55, 0.2], lN: [1.55, 0.1], lF: [-0.5, 1.95] }),
  flop1: P({ lean: -0.1, aN: [2.7, 0.2], aF: [2.3, 0.3], lN: [0.9, 1.5], lF: [-0.1, 0.1], rot: -0.5 }),
  flop2: P({ lean: -0.55, head: -0.5, aN: [-0.3, 0.2], aF: [-0.5, 0.2], lN: [0.35, 1.7], lF: [0.15, 1.8], rot: -1.45 }),
  flop3: P({ lean: 0.1, head: 0.3, aN: [1.2, 0.3], aF: [1.0, 0.3], lN: [1.7, 0.2], lF: [1.55, 0.2], rot: -2.0 }),
};

/* ---------- scenery ---------- */
const rnd = (n) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };
const SKIES = { day: ['#2f7de0', '#8fd0ff', '#e8f6ff'], dusk: ['#3a1c6e', '#d94f7a', '#ffc36b'], night: ['#070a24', '#141a4a', '#34306a'], morn: ['#4aa3d8', '#bfe6d8', '#ffe9b0'] };
function sky(g, mood, h = 90) {
  const c = SKIES[mood], n = 9;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), a = t < 0.5 ? c[0] : c[1], b = t < 0.5 ? c[1] : c[2], k = t < 0.5 ? t * 2 : t * 2 - 1; const x = hex(a), y = hex(b); g.fillStyle = `rgb(${x.map((v, j) => Math.round(v + (y[j] - v) * k))})`; g.fillRect(0, Math.floor(i * h / n), VW, Math.ceil(h / n) + 1); }
  if (mood === 'night') { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) g.fillRect(rnd(i) * VW | 0, rnd(i + 99) * h * 0.6 | 0, 1, 1); }
}
const SPONSORS = ['VOLT COLA', 'KESTREL SHOES', 'MOONTAPE 90', 'PIXEL BANK', 'ROCKET GUM', 'ORBIT RADIO'];
const CROWD = ['#ffd23f', '#ff4d7d', '#eefaff', '#35c9ff', '#b6ff3b', '#9b7cff', '#ff8a2b'];
function crowdStrip(seed) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 62; const g = c.getContext('2d');
  g.fillStyle = '#241845'; g.fillRect(0, 0, 640, 62);
  for (let r = 0; r < 6; r++) {
    const y = 4 + r * 10; g.fillStyle = r % 2 ? '#2e2058' : '#35266a'; g.fillRect(0, y + 6, 640, 4);
    for (let i = 0; i < 92; i++) {
      const x = i * 7 + (r % 2) * 3, k = seed + r * 101 + i; if (rnd(k) < 0.07) continue;
      g.fillStyle = CROWD[(rnd(k + 1) * CROWD.length) | 0]; g.fillRect(x, y + 2, 5, 5);
      g.fillStyle = ['#f3c29a', '#c98a5c', '#8a5236', '#ffd9b8'][(rnd(k + 2) * 4) | 0]; g.fillRect(x + 1, y - 2, 3, 4);
      g.fillStyle = '#0005'; g.fillRect(x + 4, y + 2, 1, 5);
    }
  }
  return c;
}
let crowdA, crowdB;
function stadium(g, cam, time, mood, cheer) {
  if (!crowdA) { crowdA = crowdStrip(5); crowdB = crowdStrip(5); const b = crowdB.getContext('2d'); for (let i = 0; i < 260; i++) { const x = rnd(i + 7) * 634 | 0, y = 2 + ((rnd(i + 8) * 6) | 0) * 10; b.fillStyle = '#f3c29a'; b.fillRect(x, y - 2, 1, 4); b.fillRect(x + 4, y - 2, 1, 4); } }
  sky(g, mood, 70);
  /* floodlights */
  for (let i = -1; i < 4; i++) {
    const x = Math.round(i * 190 - (cam * 0.12) % 190) + 40;
    g.fillStyle = '#2b2350'; g.fillRect(x + 14, 16, 4, 44); g.fillRect(x, 6, 32, 14);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { g.fillStyle = mood === 'night' || mood === 'dusk' ? '#fff8c8' : '#cfd8ff'; g.fillRect(x + 3 + k * 7, 8 + j * 6, 5, 4); }
  }
  g.fillStyle = '#4a3a86'; g.fillRect(0, 44, VW, 4); g.fillStyle = '#171030'; g.fillRect(0, 48, VW, 62);
  const off = -((((cam * 0.35) % 640) + 640) % 640);
  const beat = cheer ? ((time * 8) | 0) % 2 : ((time * 1.6) | 0) % 2;
  for (let x = off; x < VW; x += 640) g.drawImage(beat && cheer ? crowdB : crowdA, Math.round(x), 48 - (cheer && beat ? 2 : 0));
  if (cheer) for (let i = 0; i < 9; i++) if (rnd(i + ((time * 9) | 0)) > 0.55) { g.fillStyle = '#fff'; const x = rnd(i * 3 + ((time * 9) | 0)) * VW | 0, y = 52 + rnd(i * 5 + ((time * 9) | 0)) * 50 | 0; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
  /* ad boards */
  g.fillStyle = '#0d0822'; g.fillRect(0, 110, VW, 18); g.fillStyle = '#ffd23f'; g.fillRect(0, 110, VW, 1);
  const w = 132;
  for (let i = Math.floor(cam * 0.7 / w); i < Math.floor(cam * 0.7 / w) + 5; i++) {
    const x = Math.round(i * w - cam * 0.7), j = ((i % 6) + 6) % 6;
    g.fillStyle = ['#b51f4a', '#1557a8', '#0f7a62', '#6b2fb0', '#b55a10', '#20204a'][j]; g.fillRect(x + 1, 112, w - 2, 14);
    g.fillStyle = '#fff'; g.font = '7px "Press Start 2P",monospace'; g.textAlign = 'center'; g.fillText(SPONSORS[j], x + w / 2, 123);
  }
}
function grass(g, y0, y1, cam) { for (let i = Math.floor(cam / 40) - 1; i < Math.floor(cam / 40) + 14; i++) { g.fillStyle = i % 2 ? '#2f9e47' : '#27903e'; g.fillRect(Math.round(i * 40 - cam), y0, 41, y1 - y0); } g.fillStyle = '#1d6e2f'; for (let i = 0; i < 90; i++) { const x = ((rnd(i) * 900 - cam) % 900 + 900) % 900; if (x < VW) g.fillRect(x | 0, y0 + (rnd(i + 5) * (y1 - y0) | 0), 2, 1); } }
function tartan(g, y0, y1, cam, lanes) {
  g.fillStyle = '#c9523a'; g.fillRect(0, y0, VW, y1 - y0);
  g.fillStyle = '#b8462f'; for (let i = 0; i < 260; i++) { const x = ((rnd(i) * 800 - cam) % 800 + 800) % 800; if (x < VW) g.fillRect(x | 0, y0 + (rnd(i + 3) * (y1 - y0 - 2) | 0), 2, 1); }
  g.fillStyle = '#d96a4e'; g.fillRect(0, y0, VW, 2);
  g.fillStyle = '#ffffffd0'; for (const y of lanes) g.fillRect(0, y, VW, 2);
}
function infield(g, cam, time, mood, cheer) { stadium(g, cam, time, mood, cheer); grass(g, 128, VH, cam); }
function panel(g, x, y, w, h, edge = '#ffd23f') { g.fillStyle = '#000'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.fillStyle = edge; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = '#120a2e'; g.fillRect(x + 1, y + 1, w - 2, h - 2); }
function text(g, t, x, y, col = '#fff', size = 8, align = 'center') { g.font = `${size}px "Press Start 2P",monospace`; g.textAlign = align; g.fillStyle = '#000'; g.fillText(t, x + 1, y + 1); if (size > 10) { g.fillText(t, x + 2, y + 2); g.fillText(t, x - 1, y); g.fillText(t, x + 1, y - 1); } g.fillStyle = col; g.fillText(t, x, y); }
function bar(g, x, y, w, h, v, col, mark) { g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = '#3a2d6a'; g.fillRect(x, y, w, h); if (mark) { g.fillStyle = '#2f9e47'; g.fillRect(x + w * mark[0], y, w * (mark[1] - mark[0]), h); } g.fillStyle = col; if (mark) g.fillRect(Math.round(x + w * Math.max(0, Math.min(1, v))) - 2, y - 3, 4, h + 6); else g.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, v))), h); }
function thick(g, x0, y0, x1, y1, col, w = 2) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); g.fillStyle = col; for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w); }
function disc(g, x, y, r, col) { g.fillStyle = col; for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(r * r - j * j) + 0.5); g.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); } }
