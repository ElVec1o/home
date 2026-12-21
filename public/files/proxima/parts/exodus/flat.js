/* PROXIMA I: EXODUS. The flat, tactile map: the NASA photo toned to matte board, hexes, territories, improvements, units, impact cones.
   Reads state only. Plane units are "column pitches" (one hex is one unit wide); the plane maps straight onto the equirectangular photo. */
(function (root) {
  'use strict';
  const Wd = root.ExodusWorld, D = root.ExodusData, R = root.ExodusRules;
  const W = Wd.W, H = Wd.H, TH = Wd.TOTAL_H, SQ3 = Math.sqrt(3), HR = 1 / SQ3;
  const VX = [], VY = [];                                  // unit hex corners, pointy top
  for (let k = 0; k < 6; k++) { const a = (-90 + 60 * k) * Math.PI / 180; VX.push(Math.cos(a) * HR); VY.push(Math.sin(a) * HR); }
  const COL = { coal: '#06070d', steel0: '#10131f', steel1: '#181c2b', steel2: '#222840', steel3: '#30385a', edge: '#4a5578', galena: '#98a2bd', bone: '#e6ebf5', bone2: '#b9c2d8',
    ochre: '#ff8a3c', ochreHi: '#ffb27a', red: '#ff4d7d', redFill: '#b0214f', green: '#3fe08f', lamp: '#8ee6ff', paper: '#d9dce6', ink: '#10121c' };
  const blocHue = Wd.BLOCS.map((b) => b.hue);
  const fillOf = (i, a) => 'hsla(' + blocHue[i] + ',46%,58%,' + a + ')';
  const lineOf = (i, a) => 'hsla(' + blocHue[i] + ',55%,68%,' + a + ')';
  // ROUND 10: ownership reads at a glance. YOURS (the coalition) is amber-ochre, the colour of the lit city rings and the action buttons, in fill and border; the other blocs keep their
  // own hue at low strength; a lost bloc is ash. (MODEL: the hue 28 is COL.ochre's.)
  const COAL_H = 28;
  const ownFill = (i, st, a) => st === 'coalition' ? 'hsla(' + COAL_H + ',100%,58%,' + a + ')' : st === 'lost' ? 'rgba(14,13,13,' + (a * 3).toFixed(2) + ')' : fillOf(i, a);

  const F = {
    cv: null, ctx: null, board: null, view: { cx: 60, cy: TH / 2, s: 8 }, w: 0, h: 0, dpr: 1, dirty: true, t: 0, anims: [], ready: false,
    ui: { selHex: -1, selUnit: -1, hover: -1, reach: null, path: null, overlay: 'political', cities: true }
  };

  /* ---------- the board: the photo, lifted and toned, with relief shaded from its own light and shade ----------
     TUNING: land keeps 62 percent of its colour and is lifted so a mid grey lands near 120 (the first build sat near 70);
     relief is the photo's luminance blurred, lit from the north-west, at a strength that shows ridges without painting them black;
     the sea is graded by the distance to the coast (shelf light, deep dark) and land casts a short soft shadow to the south-east. */
  function boxBlur(src, w, h, r) {                                   // two passes of a running box, separable
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
    for (let y = 0; y < h; y++) { let acc = 0; const o = y * w; for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[o + x] = acc / n; acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
    return out;
  }
  // P3-01: sea is blue AND dark. Bluish-white snow, ice and cloud passed the old blue-only test, so the Arctic came out as a mosaic of blue and white blocks;
  // TUNING: blue by 24 and luminance under 130 (sea in the photo sits below about 120 and is strongly blue; shaded snow is only slightly blue)
  const isSea = (r, g, b) => b > r + 24 && b >= g - 6 && (r * 0.3 + g * 0.59 + b * 0.11) < 130;
  F.init = function (canvas, img) {
    F.cv = canvas; F.ctx = canvas.getContext('2d');
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const b = document.createElement('canvas'); b.width = w; b.height = h; const g = b.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, w, h), d = id.data;
    // fields at half resolution: land mask and luminance
    const qw = w >> 1, qh = h >> 1, mask = new Float32Array(qw * qh), lum = new Float32Array(qw * qh);
    for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) { const i = ((y * 2) * w + x * 2) * 4, r = d[i], gg = d[i + 1], bb = d[i + 2]; const sea = isSea(r, gg, bb); mask[y * qw + x] = sea ? 0 : 1; lum[y * qw + x] = sea ? 0 : (r * 0.3 + gg * 0.59 + bb * 0.11); }
    // fill sea cells of the luminance with the land average near them so coasts do not read as cliffs
    const lm = boxBlur(lum, qw, qh, 3), mm = boxBlur(mask, qw, qh, 3); const rel = new Float32Array(qw * qh);
    for (let i = 0; i < rel.length; i++) rel[i] = mask[i] ? lum[i] : (mm[i] > 0.02 ? lm[i] / mm[i] : 90);
    const sm = boxBlur(rel, qw, qh, 2), sm2 = boxBlur(rel, qw, qh, 9);
    const shade = new Float32Array(qw * qh);                          // relief: slope toward the north-west light plus a little local height
    for (let y = 1; y < qh - 1; y++) for (let x = 1; x < qw - 1; x++) { const i = y * qw + x; const sl = (sm[i - qw - 1] - sm[i + qw + 1]) * 0.5 + (sm[i - 1] - sm[i + 1] + sm[i - qw] - sm[i + qw]) * 0.35; shade[i] = Math.max(-1, Math.min(1, sl / 9)) * 0.9 + Math.max(-0.5, Math.min(0.5, (sm[i] - sm2[i]) / 40)) * 0.5; }
    const near = boxBlur(mask, qw, qh, 7), far = boxBlur(mask, qw, qh, 26);          // shelf (close to land) and open sea
    const drop = new Float32Array(qw * qh); { const sh = boxBlur(mask, qw, qh, 3); for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) { const sx = Math.max(0, x - 4), sy = Math.max(0, y - 4); drop[y * qw + x] = sh[sy * qw + sx] * (1 - mask[y * qw + x]); } }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, q = (y >> 1) * qw + (x >> 1);
        let r = d[i], gg = d[i + 1], bb = d[i + 2];
        if (!mask[q] && isSea(r, gg, bb)) {
          const l = (r + gg + bb) / 3, sh = near[q], fa = far[q];
          const k = Math.min(1, sh * 1.5);                                // shelf: lighter, greener
          r = 9 + l * 0.28 + k * 16; gg = 24 + l * 0.44 + k * 38 - fa * 5; bb = 48 + l * 0.64 + k * 36 - fa * 8;
          const dr = drop[q]; r *= 1 - dr * 0.45; gg *= 1 - dr * 0.45; bb *= 1 - dr * 0.4;
        } else {
          const l = (r * 0.3 + gg * 0.59 + bb * 0.11), k = 0.64;
          r = l + (r - l) * k; gg = l + (gg - l) * k; bb = l + (bb - l) * k;
          const m = Math.max(r, gg, bb); if (m > 140) { const f = (140 + (m - 140) * 0.42) / m; r *= f; gg *= f; bb *= f; r *= 0.97; bb *= 1.03; }   // P3-01: snow is rolled off with a soft knee (it used to clip flat at 206, which made the Arctic one white block) and given a cold cast
          r = r * 0.95 + 18; gg = gg * 0.95 + 22; bb = bb * 0.92 + 32;                                       // lifted, matte, a little cold (ROUND3 identity: hull under a red dwarf, not warm paper)
          const sh = 1 + shade[q] * 0.42; r *= sh; gg *= sh; bb *= sh;
        }
        d[i] = r; d[i + 1] = gg; d[i + 2] = bb;
      }
    }
    g.putImageData(id, 0, 0);
    // a little paper grain so large flat regions never read as untextured
    const gr = document.createElement('canvas'); gr.width = gr.height = 256; const gg2 = gr.getContext('2d'); const gd = gg2.createImageData(256, 256);
    let sd = 7; for (let i = 0; i < gd.data.length; i += 4) { sd = (sd * 16807) % 2147483647; const v = 128 + ((sd / 2147483647) - 0.5) * 70; gd.data[i] = gd.data[i + 1] = gd.data[i + 2] = v; gd.data[i + 3] = 255; }
    gg2.putImageData(gd, 0, 0); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.16; g.fillStyle = g.createPattern(gr, 'repeat'); g.fillRect(0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    F.board = b; F.hexTones(b); F.ready = true; F.dirty = true;
  };
  /* ROUND 10 (v1.03): the board is DRAWN from the hex data, not stretched from the photograph. The photo (2 to 3k pixels for 120 columns) was 17 px a hex, so at the
     zoom a player plays at it was a soft, cloudy smear and the sea came out in half-resolution blocks. Now every hex is a vector fill, sharp at any zoom: a terrain colour
     (MODEL: one base colour per terrain) tinted by the photo's mean colour in that hex (TUNING: 28 percent, so the Sahel still differs from the Gobi), the photo's light and shade
     (TUNING: plus or minus 35 percent), a per-hex hash (plus or minus 5 percent) so no two neighbours are the same, and a bevel so each hex is a tile. Sea depth is the hex
     distance to land (1, 2, 3 or more). The photo remains for the world thumbnail and the hex tones only. */
  F.hexTones = function (b) {
    const N = Wd.N, tw = W * 2, th = Math.ceil(TH * 2), t = document.createElement('canvas'); t.width = tw; t.height = th;
    const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, tw, th); const d = g.getImageData(0, 0, tw, th).data;
    F.tone = new Uint8Array(N * 3);
    for (let h = 0; h < N; h++) {
      let r = 0, gg = 0, bb = 0, n = 0; const px = Math.floor(Wd.cx(h) * 2), py = Math.floor(Wd.cy(h) * 2);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = (((px + dx) % tw) + tw) % tw, y = Math.max(0, Math.min(th - 1, py + dy)), i = (y * tw + x) * 4; r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
      F.tone[h * 3] = r / n; F.tone[h * 3 + 1] = gg / n; F.tone[h * 3 + 2] = bb / n;
    }
    const nb = nbTable(); F.seaD = new Uint8Array(N).fill(9); const q = [];
    for (let h = 0; h < N; h++) if (Wd.terrain[h] !== Wd.T.SEA) { F.seaD[h] = 0; q.push(h); }
    for (let i = 0; i < q.length; i++) { const h = q[i]; if (F.seaD[h] >= 3) continue; for (let k = 0; k < 6; k++) { const n = nb[h * 6 + k]; if (n >= 0 && F.seaD[n] === 9) { F.seaD[n] = F.seaD[h] + 1; q.push(n); } } }
  };
  const TBASE = [null, [124, 140, 88], [48, 92, 64], [196, 168, 116], [122, 112, 104], [214, 228, 240], [136, 152, 140]];      // MODEL: plains, forest, desert, mountain, ice, tundra
  const TCOL = new Map();
  function landColour(h) {
    const t = Wd.terrain[h], b = TBASE[t], k = h * 3, pr = F.tone[k], pg = F.tone[k + 1], pb = F.tone[k + 2];
    const L = pr * 0.3 + pg * 0.59 + pb * 0.11, dev = clamp((L - 112) / 112, -0.4, 0.4), nz = (((h * 2654435761) >>> 0) / 4294967296 - 0.5) * 0.1;
    const m = 1 + dev * 0.35 + nz, pm = t === 4 || t === 5 ? 0.12 : 0.28, out = [0, 0, 0];
    for (let i = 0; i < 3; i++) out[i] = clamp(Math.round((b[i] * (1 - pm) + F.tone[k + i] * pm) * m / 5) * 5, 0, 255);
    const key = out[0] * 65536 + out[1] * 256 + out[2]; let s = TCOL.get(key); if (!s) TCOL.set(key, s = 'rgb(' + out[0] + ',' + out[1] + ',' + out[2] + ')'); return s;
  }
  const SEAC = ['#0a182c', '#123250', '#0f2a46', '#0c2139'];       // deep, then 1, 2, 3 hexes from land (MODEL)
  F.resize = function () {
    layer = null;
    const cv = F.cv, par = cv.parentElement; const w = par.clientWidth, h = par.clientHeight; F.dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * F.dpr); cv.height = Math.round(h * F.dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; F.w = w; F.h = h;
    F.clamp(); F.dirty = true;
  };
  F.MAXS = 160;                                   // TUNING (P2-04): the board used to stop at 60, where Europe still filled ten hexes
  F.inset = 0;                                    // pixels on the right covered by the side panel: 'centre on' keeps the target clear of it (P2-07)
  F.minScale = () => Math.max(F.w / W, F.h / TH);
  F.clamp = function () {
    const v = F.view; v.s = Math.max(F.minScale(), Math.min(F.MAXS, v.s));
    const hh = F.h / 2 / v.s; v.cy = Math.max(Math.min(hh, TH / 2), Math.min(TH - Math.min(hh, TH / 2), v.cy));
    v.cx = ((v.cx % W) + W) % W;
  };
  F.zoomAt = function (px, py, f) { const v = F.view, p = F.toPlane(px, py); v.s *= f; F.clamp(); const q = F.toPlane(px, py); v.cx += p[0] - q[0]; v.cy += p[1] - q[1]; F.clamp(); F.dirty = true; };
  F.pan = function (dx, dy) { F.view.cx -= dx / F.view.s; F.view.cy -= dy / F.view.s; F.clamp(); F.dirty = true; };
  F.centerOn = function (hex, s) { const v = F.view; F.zt = null; if (s) v.s = s; v.cx = Wd.cx(hex) + F.inset / 2 / v.s; v.cy = Wd.cy(hex); F.clamp(); F.dirty = true; };
  /* smooth zoom (P2-01): wheel, keys and buttons set a target scale about a screen point; stepZoom eases towards it, about 130 ms, whatever the event rate */
  F.zt = null;
  F.zoomBy = function (px, py, f) { const base = F.zt ? F.zt.s : F.view.s; F.zt = { s: Math.max(F.minScale(), Math.min(F.MAXS, base * f)), px, py, t0: performance.now() }; F.dirty = true; };
  F.stepZoom = function (dt) {
    const z = F.zt; if (!z) return; const v = F.view, k = 1 - Math.pow(0.0004, Math.min(0.1, dt));
    let ns = v.s * Math.pow(z.s / v.s, k); if (Math.abs(ns / z.s - 1) < 0.003) { ns = z.s; F.zt = null; }
    F.zoomAt(z.px, z.py, ns / v.s); if (F.zt && performance.now() - z.t0 > 1500) F.zt = null;      // a target the clamp can never reach is dropped
  };
  F.fitWorld = function () { F.zt = null; const v = F.view; v.s = F.minScale(); v.cx = W / 2; v.cy = TH / 2; F.clamp(); F.dirty = true; };
  F.toPlane = (px, py) => [(px - F.w / 2) / F.view.s + F.view.cx, (py - F.h / 2) / F.view.s + F.view.cy];
  F.hexAt = function (px, py) {
    let [x, y] = F.toPlane(px, py); x = ((x % W) + W) % W;
    if (y < 0 || y > TH) return -1;
    const r0 = Math.round((y - HR) / 0.8660254); let best = -1, bd = 1e9;
    for (let r = Math.max(0, r0 - 1); r <= Math.min(H - 1, r0 + 1); r++) {
      const q0 = Math.round(x - 0.5 - 0.5 * (r & 1));
      for (let q = q0 - 1; q <= q0 + 1; q++) { const i = Wd.id(q, r); let dx = Math.abs(Wd.cx(i) - x); dx = Math.min(dx, W - dx); const dy = Wd.cy(i) - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
    }
    return best;
  };
  F.screenOf = function (hex) {           // screen position of a hex (nearest wrapped copy), or null if off screen
    const v = F.view; let dx = Wd.cx(hex) - v.cx; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
    const x = F.w / 2 + dx * v.s, y = F.h / 2 + (Wd.cy(hex) - v.cy) * v.s; return [x, y];
  };

  /* ---------- drawing ---------- */
  function hexPath(c, x, y, s, shrink) { const r = (shrink || 1) * s; c.moveTo(x + VX[0] * r, y + VY[0] * r); for (let k = 1; k < 6; k++) c.lineTo(x + VX[k] * r, y + VY[k] * r); c.closePath(); }
  const edgeDir = (a, b) => { let dx = Wd.cx(b) - Wd.cx(a); if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W; const dy = Wd.cy(b) - Wd.cy(a); return Math.round(((Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360 / 60) % 6; };
  // vertex k sits at angle -90+60k; the neighbour in direction d (0 = east, 1 = south-east ...) shares vertices at angles d*60-30 and d*60+30
  const edgeVerts = (d) => [(((d * 60 - 30) + 90) / 60 + 6) % 6, (((d * 60 + 30) + 90) / 60 + 6) % 6].map((x) => Math.round(x) % 6);

  // neighbour table in edgeDir order (0 east, 1 south-east, 2 south-west, 3 west, 4 north-west, 5 north-east), built once: the grid and border passes ran neighbors() and atan2 per hex
  let NB = null;
  function nbTable() { if (NB) return NB; NB = new Int32Array(Wd.N * 6).fill(-1); for (let h = 0; h < Wd.N; h++) for (const n of Wd.neighbors(h)) NB[h * 6 + edgeDir(h, n)] = n; return NB; }
  const EV = [0, 1, 2, 3, 4, 5].map((d) => edgeVerts(d));
  function visible(h) {                    // returns screen x,y for each wrapped copy that is on screen
    const v = CV, out = []; const hw = 1.2 * v.s;
    for (let k = -1; k <= 1; k++) { const x = v.w / 2 + (Wd.cx(h) + k * W - v.cx) * v.s, y = v.h / 2 + (Wd.cy(h) - v.cy) * v.s; if (x > -hw && x < v.w + hw && y > -hw && y < v.h + hw) out.push(x, y); }
    return out;
  }

  /* collision book for tokens and labels: nothing is drawn on top of what already stands there (placement order is priority) */
  let occ = [];
  const hit = (r) => { for (let i = 0; i < occ.length; i++) { const o = occ[i]; if (r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]) return true; } return false; };
  const box = (x, y, hw, hh) => [x - hw, y - hh, x + hw, y + hh];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isTouch = () => !!(window.Mobile && window.Mobile.touch);

  /* ---------- layers (ROUND3 job 1) ----------
     Profiling at 720 x 420 (dpr 2) showed the whole board redrew every frame: photo, 2,700 territory fills, up to 18,000 grid segments, borders, glyphs
     (about 23 ms zoomed out, 80 ms on a loaded machine; the grid stroke alone was the largest stage). None of that changes between frames.
     TUNING: the STATIC layer (photo, territory, dust, grid, terrain glyphs, borders, craters, bloc names) is drawn into an offscreen canvas that is 20 percent
     larger than the screen on every side; it is redrawn only when the game state it shows changes, when a pan leaves its margin, or 110 ms after a zoom ends
     (during a zoom the old layer is blitted scaled, then exact once the wheel or fingers rest). Each frame then blits the layer and draws only the DYNAMIC
     things: reach, forecast cones, cities, improvements, units, labels, animations. F.prof (when set to an object) collects per-stage milliseconds. */
  const MARGIN = 0.2, SETTLE_MS = 110;
  let layer = null, lastS = 0, zoomT = 0;
  function stateKey(S) {
    let k = S.turn + ':' + S.craters.length + ':' + S.blocs.length + ':'; for (const b of S.blocs) k += b.status[0];
    let d = 0, n = 0; for (const h in S.dust) { d += S.dust[h] * ((+h % 97) + 1); n++; } return k + n + ':' + d.toFixed(3);
  }
  F.layerStats = { renders: 0, blits: 0, lastMs: 0 };
  F.invalidate = function () { layer = null; F.dirty = true; };
  function renderStatic(S, mk) {
    const v = F.view, dpr = F.dpr, mx = Math.round(F.w * MARGIN), my = Math.round(F.h * MARGIN), LW = F.w + 2 * mx, LH = F.h + 2 * my;
    if (!layer || layer.w !== LW || layer.h !== LH || layer.dpr !== dpr) {
      const cv = document.createElement('canvas'); cv.width = Math.round(LW * dpr); cv.height = Math.round(LH * dpr);
      layer = { cv, ctx: cv.getContext('2d', { alpha: false }), w: LW, h: LH, dpr, mx, my };
    }
    const t0 = performance.now();
    const c = layer.ctx, s = v.s; layer.cx = v.cx; layer.cy = v.cy; layer.s = s; layer.key = stateKey(S);
    CV = { cx: v.cx, cy: v.cy, s, w: LW, h: LH };
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = COL.coal; c.fillRect(0, 0, LW, LH);
    mk('photo');
    // which hexes are on screen
    const vis = [];
    const r0 = Math.max(0, Math.floor((v.cy - LH / 2 / s) / 0.8660254) - 1), r1 = Math.min(H - 1, Math.ceil((v.cy + LH / 2 / s) / 0.8660254) + 1);
    const q0 = Math.floor(v.cx - LW / 2 / s) - 2, q1 = Math.ceil(v.cx + LW / 2 / s) + 2;
    for (let r = r0; r <= r1; r++) for (let q = q0; q <= q1; q++) { const h = Wd.id(q, r); const x = LW / 2 + (q + 0.5 + 0.5 * (r & 1) - v.cx) * s, y = LH / 2 + (Wd.cy(h) - v.cy) * s; vis.push(h, x, y); }
    const detail = s >= 14;
    // sea: deep colour everywhere, then the shelf hexes in three bands; land: one fill per hex (sharp, vector)
    c.fillStyle = SEAC[0]; c.fillRect(0, 0, LW, LH);
    { const sg = [[], [], [], []]; for (let i = 0; i < vis.length; i += 3) { const h = vis[i]; if (Wd.terrain[h] !== Wd.T.SEA) continue; const dd = F.seaD[h]; if (dd >= 1 && dd <= 3) sg[dd].push(vis[i + 1], vis[i + 2]); }
      for (let dd = 3; dd >= 1; dd--) { const g = sg[dd]; if (!g.length) continue; c.beginPath(); for (let k = 0; k < g.length; k += 2) hexPath(c, g[k], g[k + 1], s, 1.004); c.fillStyle = SEAC[dd]; c.fill(); } }
    for (let i = 0; i < vis.length; i += 3) { const h = vis[i]; if (Wd.terrain[h] === Wd.T.SEA) continue; c.beginPath(); hexPath(c, vis[i + 1], vis[i + 2], s, 1.004); c.fillStyle = landColour(h); c.fill(); }
    mk('terrain');
    // land: territory, tint, dust. One path and one fill per bloc (not per hex): 2,700 fills a frame was a cost of the zoomed-out board
    const byBloc = new Map(), dusty = [];
    for (let i = 0; i < vis.length; i += 3) {
      const h = vis[i], x = vis[i + 1], y = vis[i + 2], t = Wd.terrain[h]; if (t === Wd.T.SEA) continue;
      const o = Wd.owner[h];
      if (o >= 0) { let g = byBloc.get(o); if (!g) byBloc.set(o, g = []); g.push(x, y); }
      const dust = S.dust[h]; if (dust) dusty.push(x, y, dust);
    }
    for (const [o, g] of byBloc) { const sb = S.blocs[o]; c.beginPath(); for (let k = 0; k < g.length; k += 2) hexPath(c, g[k], g[k + 1], s, 1.002); c.fillStyle = ownFill(o, sb.status, sb.status === 'coalition' ? 0.30 : sb.status === 'lost' ? 0.10 : 0.13); c.fill(); }
    for (let k = 0; k < dusty.length; k += 3) { c.beginPath(); hexPath(c, dusty[k], dusty[k + 1], s, 1.002); c.fillStyle = 'rgba(70,46,28,' + Math.min(0.62, dusty[k + 2] * 0.6).toFixed(3) + ')'; c.fill(); }
    mk('territory');
    // grid lines: faint, and absent when the hexes are smaller than a thumb. Each shared edge is stroked once (east, south-east, south-west of a land hex, and
    // a coast edge to the sea on the other three sides), not twice: half the segments.
    const nb = nbTable();
    if (s >= 5) {
      c.lineWidth = Math.max(0.5, s * 0.025); c.strokeStyle = 'rgba(6,7,13,' + (s < 9 ? 0.10 : s < 14 ? 0.17 : 0.24) + ')'; c.beginPath();
      for (let i = 0; i < vis.length; i += 3) {
        const h = vis[i]; if (Wd.terrain[h] === Wd.T.SEA) continue; const x = vis[i + 1], y = vis[i + 2];
        for (let d = 0; d < 6; d++) { const n = nb[h * 6 + d]; if (n < 0 || (d > 2 && Wd.terrain[n] !== Wd.T.SEA)) continue; const e = EV[d], a = e[0], b = e[1]; c.moveTo(x + VX[a] * s, y + VY[a] * s); c.lineTo(x + VX[b] * s, y + VY[b] * s); }
      }
      c.stroke();
      // sea grid (5 percent alpha): the full hexes of 5,000 sea cells cost 35-40 ms at s = 14 (ROUND3 job 4); now each shared edge once, and only when the hexes are big
      if (s >= 16) { c.strokeStyle = 'rgba(152,162,189,0.05)'; c.beginPath(); for (let i = 0; i < vis.length; i += 3) { const h = vis[i]; if (Wd.terrain[h] !== Wd.T.SEA) continue; const x = vis[i + 1], y = vis[i + 2]; for (let d = 0; d < 3; d++) { const n = nb[h * 6 + d]; if (n < 0 || Wd.terrain[n] !== Wd.T.SEA) continue; const e = EV[d]; c.moveTo(x + VX[e[0]] * s, y + VY[e[0]] * s); c.lineTo(x + VX[e[1]] * s, y + VY[e[1]] * s); } } c.stroke(); }
    }
    // tile bevel (ROUND 10): a light line inside the two top edges of every land hex, a dark one inside the two bottom edges, so a hex reads as a pressed tile and not a flat colour
    if (s >= 12) {
      c.lineWidth = Math.max(1, s * 0.035); c.lineCap = 'butt';
      for (const [dirs, col, off] of [[[4, 5], 'rgba(255,255,255,0.13)', 0.93], [[1, 2], 'rgba(0,0,0,0.20)', 0.93]]) {
        c.strokeStyle = col; c.beginPath();
        for (let i = 0; i < vis.length; i += 3) { const h = vis[i]; if (Wd.terrain[h] === Wd.T.SEA) continue; const x = vis[i + 1], y = vis[i + 2]; for (const d of dirs) { const e = EV[d], a = e[0], b = e[1]; c.moveTo(x + VX[a] * s * off, y + VY[a] * s * off); c.lineTo(x + VX[b] * s * off, y + VY[b] * s * off); } }
        c.stroke();
      }
    }
    mk('grid');
    // terrain glyphs (P3-02): lit and shaded peaks, conifers, dune arcs, grass ticks; drawn only when a hex is big enough to read them
    if (detail) {
      c.lineWidth = Math.max(1, s * 0.045);
      for (let i = 0; i < vis.length; i += 3) {
        const h = vis[i], x = vis[i + 1], y = vis[i + 2], t = Wd.terrain[h]; if (t === Wd.T.SEA || Wd.cityAt[h] >= 0) continue;
        if (t === Wd.T.MOUNTAIN) { for (const [dx, dy, k] of [[-0.15, 0.1, 0.22], [0.1, 0.06, 0.3]]) { const ax = x + dx * s, ay = y + dy * s - k * s, bw = k * s * 0.9, by = y + dy * s + k * s * 0.55; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + bw, by); c.lineTo(ax, by); c.closePath(); c.fillStyle = 'rgba(30,26,24,0.5)'; c.fill(); c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - bw, by); c.lineTo(ax, by); c.closePath(); c.fillStyle = 'rgba(236,240,248,0.42)'; c.fill(); } }
        else if (t === Wd.T.FOREST) { for (const [dx, dy] of [[-0.2, 0.08], [0.02, -0.1], [0.21, 0.1], [-0.02, 0.17]]) { const k = s * 0.11, ax = x + dx * s, ay = y + dy * s; c.beginPath(); c.moveTo(ax, ay - k * 1.5); c.lineTo(ax + k, ay + k * 0.8); c.lineTo(ax - k, ay + k * 0.8); c.closePath(); c.fillStyle = 'rgba(8,34,20,0.62)'; c.fill(); } }
        else if (t === Wd.T.DESERT) { c.strokeStyle = 'rgba(120,80,30,0.38)'; for (const [dx, dy] of [[-0.12, 0.06], [0.1, -0.08], [0.02, 0.2]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s + s * 0.1, s * 0.14, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } c.fillStyle = 'rgba(250,226,170,0.35)'; for (const [dx, dy] of [[-0.2, -0.06], [0.2, 0.0], [0.14, 0.2], [-0.12, 0.2]]) c.fillRect(x + dx * s, y + dy * s, s * 0.035, s * 0.035); }
        else if (t === Wd.T.PLAINS) { if (s >= 20) { c.strokeStyle = 'rgba(30,70,30,0.30)'; c.beginPath(); for (const [dx, dy] of [[-0.18, 0.1], [0.05, -0.06], [0.2, 0.14]]) { c.moveTo(x + dx * s, y + dy * s); c.lineTo(x + dx * s - s * 0.02, y + dy * s - s * 0.07); c.moveTo(x + dx * s + s * 0.04, y + dy * s); c.lineTo(x + dx * s + s * 0.06, y + dy * s - s * 0.06); } c.stroke(); } }
        else if (t === Wd.T.TUNDRA || t === Wd.T.ICE) { c.strokeStyle = 'rgba(214,232,250,0.34)'; c.beginPath(); c.moveTo(x - 0.16 * s, y + 0.08 * s); c.lineTo(x - 0.04 * s, y + 0.08 * s); c.moveTo(x + 0.06 * s, y - 0.08 * s); c.lineTo(x + 0.18 * s, y - 0.08 * s); c.stroke(); }
      }
    }
    mk('glyphs');
    // borders: a dark casing under a coloured line for the coalition, a thin pale line for the rest, coasts of owned land lightly
    c.lineCap = 'round';
    const edges = [];
    for (let i = 0; i < vis.length; i += 3) {
      const h = vis[i], o = Wd.owner[h]; if (o < 0) continue;
      const x = vis[i + 1], y = vis[i + 2], co = S.blocs[o].status === 'coalition';
      for (let d = 0; d < 6; d++) {
        const n = nb[h * 6 + d]; if (n < 0) continue; const on = Wd.owner[n]; if (on === o) continue;
        const a = EV[d][0], b = EV[d][1]; const coast = on < 0 && Wd.terrain[n] === Wd.T.SEA;
        if (coast && !co) continue;
        edges.push(x + VX[a] * s, y + VY[a] * s, x + VX[b] * s, y + VY[b] * s, o, co ? (coast ? 1 : 2) : 0);
      }
    }
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < edges.length; i += 6) {
      const kind = edges[i + 5]; if (pass === 0 && kind === 0) continue;
      c.beginPath(); c.moveTo(edges[i], edges[i + 1]); c.lineTo(edges[i + 2], edges[i + 3]);
      if (pass === 0) { c.lineWidth = Math.max(2.4, s * (kind === 1 ? 0.1 : 0.17)); c.strokeStyle = 'rgba(8,9,9,0.5)'; }
      else if (kind === 0) { c.lineWidth = Math.max(1, s * 0.05); c.strokeStyle = 'rgba(210,214,208,0.34)'; }
      else { c.lineWidth = Math.max(1.4, s * (kind === 1 ? 0.05 : 0.095)); c.strokeStyle = 'hsla(' + COAL_H + ',100%,' + (kind === 1 ? '60%,0.6)' : '64%,0.98)'); }
      c.stroke();
    }
    mk('borders');
    // impact aftermath: craters, and the bloc names across the land when the map is wide
    for (const cr of S.craters) { const sc = visible(cr.hex); for (let k = 0; k < sc.length; k += 2) drawCrater(c, sc[k], sc[k + 1], s, cr); }
    labelBloc(c, S, s);
    mk('craters+names');
    layer.ms = performance.now() - t0; F.layerStats.renders++; F.layerStats.lastMs = layer.ms;
  }
  let CV = { cx: 60, cy: TH / 2, s: 8, w: 0, h: 0 };
  // blit the layer for the current view; returns false when it cannot cover the screen (caller re-renders)
  function blitLayer(c, S) {
    const v = F.view, L = layer, k = v.s / L.s, dpr = F.dpr;
    let dx = L.cx - v.cx; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
    const w = L.w * k, h = L.h * k, cx = F.w / 2 + dx * v.s, cy = F.h / 2 + (L.cy - v.cy) * v.s;
    let x = cx - w / 2, y = cy - h / 2;
    if (k === 1) { x = Math.round(x * dpr) / dpr; y = Math.round(y * dpr) / dpr; }      // whole device pixels: a pan never blurs the photo
    if (x > 0 || y > 0 || x + w < F.w || y + h < F.h) return false;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'low'; c.drawImage(L.cv, x, y, w, h); F.layerStats.blits++; return true;
  }

  F.draw = function (S, t) {
    if (!F.ready || !S) return;
    F.t = t || 0;
    const c = F.ctx, v = F.view, s = v.s, ui = F.ui;
    const PR = F.prof, mk = PR ? (() => { let t0 = performance.now(); return (n) => { const x = performance.now(); PR[n] = (PR[n] || 0) + x - t0; t0 = x; }; })() : () => {};
    if (F.noCache) layer = null;                 // measurement flag: FlatMap.noCache = true redraws every layer every frame (the old behaviour)
    const now = performance.now(); if (s !== lastS) { lastS = s; zoomT = now; }
    c.setTransform(F.dpr, 0, 0, F.dpr, 0, 0);
    // the static layer: reuse, or redraw when the state moved, the pan left its margin, or the zoom has settled
    let ok = !!layer && layer.key === stateKey(S) && layer.dpr === F.dpr && layer.w === F.w + 2 * Math.round(F.w * MARGIN);
    if (ok && layer.s !== s) { const k = s / layer.s; ok = k > 0.62 && k < 1.6 && now - zoomT < SETTLE_MS; if (ok) F.dirty = true; }   // scaled stand-in while the wheel or fingers are moving
    if (ok) { c.fillStyle = COL.coal; ok = blitLayer(c, S); }
    if (!ok) { renderStatic(S, mk); blitLayer(c, S); }
    mk('layer');
    CV = { cx: v.cx, cy: v.cy, s, w: F.w, h: F.h };
    // which hexes are on screen (only the dynamic parts that need them)
    const vis = [];
    if (ui.reach || s >= 12) {
      const r0 = Math.max(0, Math.floor((v.cy - F.h / 2 / s) / 0.8660254) - 1), r1 = Math.min(H - 1, Math.ceil((v.cy + F.h / 2 / s) / 0.8660254) + 1);
      const q0 = Math.floor(v.cx - F.w / 2 / s) - 2, q1 = Math.ceil(v.cx + F.w / 2 / s) + 2;
      for (let r = r0; r <= r1; r++) for (let q = q0; q <= q1; q++) { const h = Wd.id(q, r); const x = F.w / 2 + (q + 0.5 + 0.5 * (r & 1) - v.cx) * s, y = F.h / 2 + (Wd.cy(h) - v.cy) * s; vis.push(h, x, y); }
    }
    // reach and path
    if (ui.reach) { for (let i = 0; i < vis.length; i += 3) { const h = vis[i]; const tn = ui.reach.get(h); if (!tn) continue; c.beginPath(); hexPath(c, vis[i + 1], vis[i + 2], s, 0.96); c.fillStyle = tn === 1 ? 'rgba(230,235,245,0.20)' : tn === 2 ? 'rgba(230,235,245,0.10)' : 'rgba(230,235,245,0.04)'; c.fill(); } }
    // overlays: impact forecast cones
    drawForecast(c, S, s);
    mk('cones');
    // ---- tokens: placement first (priority order), then drawing ----
    occ = [];
    // P1-07: units on one hex are ONE token with a count (the old row of overlapping discs buried the city and its name); the token is tucked to the lower right of a
    // city or building, and the unit shown is the selected one, else one that needs orders. Units that have just moved slide from where they were (P1-06).
    const units = [], byHex = new Map(), nowT = F.t; let sliding = false;
    for (const u of S.units) { let a = byHex.get(u.hex); if (!a) byHex.set(u.hex, a = []); a.push(u); }
    for (const [hx, list] of byHex) {
      const sc = visible(hx), r = unitR(s), busy = Wd.cityAt[hx] >= 0 || S.imps[hx], still = [], moving = [];
      for (const u of list) { const sl = F.slides[u.id]; if (sl && nowT - sl.t0 < sl.dur && sl.from !== hx) moving.push(u); else { if (sl) delete F.slides[u.id]; still.push(u); } }
      for (let k = 0; k < sc.length; k += 2) {
        const bx = sc[k] + (busy ? r * 0.95 : 0), by = sc[k + 1] + (busy ? r * 0.85 : 0);
        if (still.length) { const top = still.find((u) => u.id === ui.selUnit) || still.find((u) => !u.path.length && !u.build && !u.route && !u.auto && u.mp > 0) || still[0]; units.push([top, bx, by, still.length]); occ.push(box(bx, by, r * 1.3, r * 1.2)); }
        for (const u of moving) {
          const sl = F.slides[u.id]; let q = (nowT - sl.t0) / sl.dur; q = q * q * (3 - 2 * q);
          let dx = Wd.cx(sl.from) - Wd.cx(hx); if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
          const fx = sc[k] + dx * s, fy = sc[k + 1] + (Wd.cy(sl.from) - Wd.cy(hx)) * s;
          units.push([u, fx + (bx - fx) * q, fy + (by - fy) * q, 1]); sliding = true;
        }
      }
    }
    if (sliding) F.dirty = true;
    const imps = [];
    for (const h in S.imps) { const sc = visible(+h); for (let k = 0; k < sc.length; k += 2) { imps.push([+h, sc[k], sc[k + 1]]); const r = impR(s); occ.push(box(sc[k], sc[k + 1], r * 1.05, r * 1.05)); } }
    if (S.corp.seen && S.corp.status !== 'none') { const sc = visible(S.corp.hex); for (let k = 0; k < sc.length; k += 2) occ.push(box(sc[k], sc[k + 1], s * 0.55, s * 0.55)); }
    // cities, most important first; a city whose token would overlap one already placed is dropped until the map is closer
    const cl = [];
    for (const ct of Wd.CITIES) {
      const cap = Wd.BLOCS[ct.bloc].capHex === ct.hex, co = S.blocs[ct.bloc].status === 'coalition';
      let need = cap ? 0 : ct.cls >= 4 ? 4 : ct.cls >= 3 ? 7 : ct.cls >= 2 ? 11 : 17; if (co) need *= 0.8; if (s < need) continue;
      cl.push([ct, cap, co, (cap ? 100 : 0) + (co ? 20 : 0) + ct.cls * 5]);
    }
    cl.sort((a, b) => b[3] - a[3]);
    const cities = [];
    for (const [ct, cap, co] of cl) { const sc = visible(ct.hex); for (let k = 0; k < sc.length; k += 2) { const sz = citySz(s, ct, cap), up = s >= 9 ? sz * (0.9 + 0.5 * (ct.cls || 1)) : sz * 1.35, r = [sc[k] - sz * 1.35, sc[k + 1] - up, sc[k] + sz * 1.35, sc[k + 1] + sz * 1.0]; /* ROUND 10: the box includes the tower height, so Washington no longer builds over New York */ if (!cap && hit(r)) continue; occ.push(r); cities.push([ct, cap, co, sc[k], sc[k + 1], sz]); } }
    mk('placement');
    // resources (a small ore chip) when the map is close and nothing stands there
    if (s >= 12) for (let i = 0; i < vis.length; i += 3) {
      const h = vis[i], r = Wd.res[h]; if (!r) continue; const x = vis[i + 1], y = vis[i + 2];
      if ((S.imps[h] && S.imps[h].type === 'mine') || Wd.cityAt[h] >= 0) continue;
      const col = Wd.RES[r].color; const d = s * 0.16, cx = x + s * 0.24, cy = y + s * 0.2;
      c.fillStyle = COL.coal; c.beginPath(); c.arc(cx, cy, d + s * 0.035, 0, 6.2832); c.fill();
      c.fillStyle = col; c.beginPath(); c.arc(cx, cy, d, 0, 6.2832); c.fill();
      if (s >= 40) { const fs = Math.round(s * 0.2); c.font = '700 ' + fs + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = Math.max(2, fs * 0.28); c.strokeStyle = COL.coal; c.strokeText(Wd.RES[r].short, cx, cy + 0.5); c.fillStyle = COL.bone; c.fillText(Wd.RES[r].short, cx, cy + 0.5); }      // QA: ink on the ore colour was 3.6:1 at best and 4 px high at s = 22; the abbreviation now shows only when it can be 8 px or more, bone on a coal halo
    }
    for (const t of cities) drawCity(c, S, t[0], t[3], t[4], t[5], t[1], t[2], s);
    for (const [h, x, y] of imps) drawImp(c, S, h, S.imps[h], x, y, s);
    for (const h in S.cuts) if (S.cuts[h] > S.turn) { const sc = visible(+h); for (let k = 0; k < sc.length; k += 2) drawCut(c, sc[k], sc[k + 1], s); }
    if (S.corp.seen && S.corp.status !== 'none') { const sc = visible(S.corp.hex); for (let k = 0; k < sc.length; k += 2) drawCorp(c, S, sc[k], sc[k + 1], s); }
    mk('tokens');
    // selection and hover
    for (const [h, col, w] of [[ui.hover, 'rgba(230,235,245,0.55)', 1.2], [ui.selHex, COL.lamp, 2.2]]) { if (h < 0) continue; const sc = visible(h); for (let k = 0; k < sc.length; k += 2) { c.beginPath(); hexPath(c, sc[k], sc[k + 1], s, 0.98); c.lineWidth = Math.max(1, s * 0.05) * w; c.strokeStyle = col; c.stroke(); } }
    if (ui.path && ui.path.length) drawPath(c, ui.path, ui.pathFrom, s);
    for (const u of S.units) if (u.path.length) drawRoute(c, u, s, u.id === ui.selUnit);
    for (const [u, x, y, n] of units) drawUnit(c, S, u, x, y, s, n);
    drawLabels(c, S, s, cities); labelBloc(c, S, s, true);
    drawAnims(c, S, s); drawMarks(c, s);
    mk('labels');
    // the board sits under a lamp: edges fall off a little
    if (!vig || vig.w !== F.w || vig.h !== F.h) { vig = { w: F.w, h: F.h, g: c.createRadialGradient(F.w / 2, F.h / 2, Math.min(F.w, F.h) * 0.5, F.w / 2, F.h / 2, Math.max(F.w, F.h) * 0.78) }; vig.g.addColorStop(0, 'rgba(0,0,0,0)'); vig.g.addColorStop(1, 'rgba(0,0,0,0.30)'); }
    c.fillStyle = vig.g; c.fillRect(0, 0, F.w, F.h);
    mk('lamp'); F.dirty = F.dirty && layer && layer.s !== s;       // keeps drawing only while the zoom stand-in is on screen
    if (F.anims.length || F.marks.length) F.dirty = true;       // ROUND 11: the guide's ring is time-based, so it must be redrawn every frame; before, line above reset the flag drawMarks set, and the ring only moved when a mouse move happened to redraw (the jitter)
  };
  let vig = null;
  const unitR = (s) => Math.max(isTouch() ? 9 : 6.5, Math.min(14, s * 0.3));      // P3-03: tokens at about 60 percent of a hex (they were 8 to 18 px and covered it)
  const impR = (s) => Math.max(5, Math.min(15, s * 0.32));
  const citySz = (s, ct, cap) => clamp(s * 0.2, 4, 12) * (1 + ct.cls * 0.07) * (cap ? 1.25 : 1);

  function drawCrater(c, x, y, s, cr) {
    const r = (cr.r + 0.6) * s * 0.9, age = 1;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(8,6,5,0.85)'); g.addColorStop(0.45, 'rgba(30,18,10,0.55)'); g.addColorStop(1, 'rgba(60,36,18,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
    c.strokeStyle = 'rgba(255,120,60,0.35)'; c.lineWidth = Math.max(1, s * 0.05); c.beginPath(); c.arc(x, y, r * 0.42, 0, 6.2832); c.stroke();
  }
  function drawForecast(c, S, s) {
    const fc = R.forecast(S); if (!fc.length) return;
    for (const f of fc) {
      const sc = visible(f.hex); const pulse = 0.5 + 0.5 * Math.sin(F.t * 2.2);
      for (let k = 0; k < sc.length; k += 2) {
        const x = sc[k], y = sc[k + 1], r = Math.max(s * 0.7, f.unc * s);
        const g = c.createRadialGradient(x, y, r * 0.05, x, y, r); g.addColorStop(0, 'rgba(176,33,79,0.55)'); g.addColorStop(0.6, 'rgba(176,33,79,0.26)'); g.addColorStop(1, 'rgba(176,33,79,0.07)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
        c.setLineDash([s * 0.28, s * 0.2]); c.lineDashOffset = -F.t * s * 0.2; c.strokeStyle = 'rgba(255,77,125,0.9)'; c.lineWidth = Math.max(1.2, s * 0.06); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke(); c.setLineDash([]);
        // size of the blast inside the cone
        c.strokeStyle = 'rgba(255,200,150,0.6)'; c.lineWidth = Math.max(1, s * 0.04); c.beginPath(); c.arc(x, y, (f.size + 0.4) * s * 0.9, 0, 6.2832); c.stroke();
        const a = Math.max(8, s * 0.5); c.strokeStyle = COL.red; c.lineWidth = Math.max(1.3, s * 0.07); c.beginPath(); c.moveTo(x - a, y); c.lineTo(x + a, y); c.moveTo(x, y - a); c.lineTo(x, y + a); c.stroke();
        const lab = (f.in <= 0 ? 'NOW' : 'IN ' + f.in) + '  +/- ' + f.unc.toFixed(1);
        c.font = '700 ' + Math.max(10, Math.round(s * 0.5)) + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
        const tw = c.measureText(lab).width + 10, th = Math.max(14, s * 0.62);
        c.fillStyle = COL.coal; c.fillRect(x + a * 0.8, y - th - 2, tw, th); c.fillStyle = COL.red; c.fillRect(x + a * 0.8, y - th - 2, 3, th); c.fillStyle = COL.bone; c.fillText(lab, x + a * 0.8 + 7, y - th / 2 - 2);
      }
    }
  }
  // P3-03: a city is a small skyline on a bloc-coloured pad: a house for a site, three blocks for a city, a tall cluster for a large city, a spire for a world city; a capital flies a pennant
  Wd.CITIES.forEach((c, i) => { c._k = i; });
  const SKY = [null, [[0, 0.95, 1]], [[-0.55, 0.9, 0.7], [0, 1.45, 0.8], [0.55, 0.8, 0.7]], [[-0.8, 0.8, 0.55], [-0.4, 1.3, 0.6], [0, 1.9, 0.7], [0.42, 1.15, 0.6], [0.8, 0.85, 0.55]], [[-0.85, 0.8, 0.5], [-0.5, 1.4, 0.55], [-0.15, 1.1, 0.5], [0.2, 2.5, 0.6], [0.55, 1.5, 0.55], [0.88, 0.9, 0.5]]];
  function drawCity(c, S, ct, x, y, sz, cap, co, s) {
    c.save(); c.translate(x, y);
    const cls = ct.cls || 1, hue = blocHue[ct.bloc];
    if (s < 9) {                                              // far out: a pip that grows with the city, a ring for the coalition, a star for a capital
      const pr = sz * (0.5 + 0.06 * cls);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(0.5, 1, pr + 0.5, 0, 6.2832); c.fill();
      c.fillStyle = co ? COL.bone : '#a9b3cc'; c.strokeStyle = COL.coal; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, pr, 0, 6.2832); c.fill(); c.stroke();
      if (co) { c.strokeStyle = COL.ochre; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, pr + 2, 0, 6.2832); c.stroke(); }
      if (cap) { Icons.draw(c, 'capital', 0, 0, sz * 1.1, COL.ink); }
      c.restore(); return;
    }
    const u = sz * 0.95, w = u * (cls === 1 ? 1.0 : 0.9 + cls * 0.5), base = u * 0.55;
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(u * 0.15, base + u * 0.25, w * 1.25, u * 0.4, 0, 0, 6.2832); c.fill();
    rrect(c, -w * 1.15, base - u * 0.2, w * 2.3, u * 0.7, u * 0.2); c.fillStyle = '#10131f'; c.fill(); c.lineWidth = Math.max(1, u * 0.14); c.strokeStyle = 'hsl(' + hue + ',55%,62%)'; c.stroke();
    const face = co ? '#e6ebf5' : '#8a93ad', side = co ? '#aab3cb' : '#5f6885';
    for (const [bx, bh, bw] of SKY[cls]) {
      const px = bx * w, ww = bw * u * 1.75, hh = bh * u * 1.3, x0 = px - ww / 2, y0 = base - hh;
      c.fillStyle = face; c.fillRect(x0, y0, ww, hh); c.fillStyle = side; c.fillRect(px + ww * 0.1, y0, ww * 0.4, hh);
      if (cls === 1) { c.fillStyle = side; c.beginPath(); c.moveTo(x0 - u * 0.12, y0); c.lineTo(px, y0 - u * 0.55); c.lineTo(x0 + ww + u * 0.12, y0); c.closePath(); c.fill(); }
      c.lineWidth = 1; c.strokeStyle = COL.coal; c.strokeRect(x0, y0, ww, hh);
      if (u >= 5 && cls > 1) { c.fillStyle = 'rgba(16,18,28,0.55)'; for (let wy = y0 + u * 0.3; wy < base - u * 0.3; wy += u * 0.42) c.fillRect(x0 + ww * 0.18, wy, ww * 0.2, u * 0.16); }
      if (cls === 4 && bh > 2) { c.fillStyle = COL.coal; c.fillRect(px - 0.7, y0 - u * 0.7, 1.4, u * 0.7); }
    }
    if (cap) { const top = base - (cls === 4 ? 2.5 : cls === 3 ? 1.9 : cls === 2 ? 1.45 : 1.0) * u * 1.3 - u * (cls === 4 ? 0.8 : cls === 1 ? 0.6 : 0.2); c.strokeStyle = COL.coal; c.lineWidth = Math.max(1.4, u * 0.16); c.beginPath(); c.moveTo(0, top); c.lineTo(0, top - u * 1.5); c.stroke(); c.fillStyle = 'hsl(' + hue + ',62%,58%)'; c.beginPath(); c.moveTo(0, top - u * 1.5); c.lineTo(u * 1.2, top - u * 1.1); c.lineTo(0, top - u * 0.7); c.closePath(); c.fill(); c.lineWidth = 1; c.stroke(); }
    if (co && ct._k != null && S.cities[ct._k] && !S.cities[ct._k].queue.length) { const mx = w * 1.15, my = base - u * 0.2; c.fillStyle = COL.ochre; c.beginPath(); c.arc(mx, my, Math.max(3.5, u * 0.55), 0, 6.2832); c.fill(); c.fillStyle = COL.ink; c.font = '800 ' + Math.max(6, Math.round(u * 0.8)) + 'px "Source Sans Pro", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+', mx, my + 0.5); }      // an empty build queue (P1-03)
    if (co) { c.strokeStyle = COL.ochre; c.lineWidth = Math.max(1.2, u * 0.16); rrect(c, -w * 1.15 - u * 0.2, base - u * 0.4, w * 2.3 + u * 0.4, u * 1.1, u * 0.28); c.stroke(); }
    c.restore();
  }
  function drawImp(c, S, h, m, x, y, s) {
    const I = D.IMPROVEMENTS[m.type], r = impR(s);
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(r * 0.15, r * 0.82, r * 0.95, r * 0.34, 0, 0, 6.2832); c.fill();
    c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fillStyle = m.done ? (m.damaged ? '#3a2420' : COL.steel1) : COL.steel0; c.fill();
    c.lineWidth = Math.max(1.2, s * 0.06); c.strokeStyle = m.done ? (m.damaged ? COL.red : COL.edge) : COL.ochre;
    if (!m.done) c.setLineDash([s * 0.12, s * 0.1]); c.stroke(); c.setLineDash([]);
    let col = m.done ? COL.bone : 'rgba(230,235,245,0.5)';
    if (m.type === 'mine' && Wd.res[h]) col = Wd.RES[Wd.res[h]].color;
    Icons.draw(c, m.type, 0, 0, r * 1.35, col);
    if (m.type === 'lab' && m.kind && s >= 16) { c.fillStyle = COL.coal; c.font = '700 ' + Math.round(s * 0.2) + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const tx = D.LAB_KINDS[m.kind].name[0]; c.fillRect(r * 0.35, r * 0.35, r * 0.6, r * 0.6); c.fillStyle = COL.bone; c.fillText(tx, r * 0.65, r * 0.67); }
    if (m.done && m.type === 'pad' && m.target && s >= 12) { c.fillStyle = COL.ochre; c.fillRect(-r * 0.9, -r * 1.05, r * 1.8, Math.max(2, s * 0.06)); }
    if (m.done && m.store && s >= 12) { const tot = Object.values(m.store).reduce((a, b) => a + b, 0), cap = m.type === 'mine' ? 60 : R.padCap; c.fillStyle = COL.coal; c.fillRect(-r, r * 1.05, r * 2, Math.max(2.5, s * 0.07)); c.fillStyle = m.type === 'mine' ? COL.bone2 : COL.ochre; c.fillRect(-r, r * 1.05, r * 2 * Math.min(1, tot / cap), Math.max(2.5, s * 0.07)); }
    if (!m.done && s >= 10) { c.fillStyle = COL.ochre; c.font = '700 ' + Math.round(Math.max(10, s * 0.34)) + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Math.ceil(m.left), r * 0.95, -r * 0.8); }
    c.restore();
  }
  function drawCut(c, x, y, s) { c.save(); c.translate(x, y); c.strokeStyle = COL.red; c.lineWidth = Math.max(2, s * 0.1); c.beginPath(); c.moveTo(-s * 0.3, -s * 0.3); c.lineTo(s * 0.3, s * 0.3); c.moveTo(s * 0.3, -s * 0.3); c.lineTo(-s * 0.3, s * 0.3); c.stroke(); c.restore(); }
  function drawCorp(c, S, x, y, s) {
    const r = s * 0.5; c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(r * 0.1, r * 0.85, r, r * 0.35, 0, 0, 6.2832); c.fill();
    c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fillStyle = '#c3c8d6'; c.fill(); c.lineWidth = Math.max(1.5, s * 0.07); c.strokeStyle = COL.coal; c.stroke();
    Icons.draw(c, 'yard', 0, 0, r * 1.4, COL.ink);
    c.fillStyle = COL.coal; c.fillRect(-r * 1.1, r * 1.0, r * 2.2, Math.max(3, s * 0.1)); c.fillStyle = S.corp.status === 'launched' ? COL.galena : COL.red; c.fillRect(-r * 1.1, r * 1.0, r * 2.2 * Math.min(1, S.corp.prog / 100), Math.max(3, s * 0.1));
    c.restore();
  }
  const UCOL = { envoy: '#ffb27a', engineer: '#7fd6c8', convoy: '#c3c8d6' };
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); }
  // a unit is a small flat counter (a framed plate, like a map piece): colour by role, a notched corner when it waits for orders (a shape cue, not only colour), a count when several share the hex
  function drawUnit(c, S, u, x, y, s, n) {
    const r = unitR(s), idle = !u.path.length && !u.build && !u.route && !u.auto && u.mp > 0, sel = u.id === F.ui.selUnit, w = r * 1.9, hh = r * 1.5;
    c.save(); c.translate(x, y - r * 0.1);
    if (n > 1) { c.fillStyle = COL.coal; rrect(c, -w / 2 + r * 0.32, -hh / 2 - r * 0.28, w, hh, r * 0.25); c.fill(); c.fillStyle = '#8791ad'; rrect(c, -w / 2 + r * 0.22, -hh / 2 - r * 0.2, w, hh, r * 0.25); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(r * 0.1, hh * 0.62, w * 0.5, r * 0.26, 0, 0, 6.2832); c.fill();
    rrect(c, -w / 2, -hh / 2, w, hh, r * 0.25); c.fillStyle = UCOL[u.type] || '#c3c8d6'; c.fill();
    c.lineWidth = Math.max(1.6, r * 0.2); c.strokeStyle = sel ? COL.lamp : COL.coal; c.stroke();
    Icons.draw(c, u.type, 0, 0, r * 1.2, COL.ink);
    if (idle) { c.fillStyle = COL.ochre; c.beginPath(); c.moveTo(w / 2 - r * 0.62, -hh / 2); c.lineTo(w / 2, -hh / 2); c.lineTo(w / 2, -hh / 2 + r * 0.62); c.closePath(); c.fill(); }
    if (u.load > 0) { c.fillStyle = COL.coal; c.fillRect(-w / 2, hh / 2 + 1, w, 3); c.fillStyle = Wd.RES[u.cargo] ? Wd.RES[u.cargo].color : COL.bone; c.fillRect(-w / 2, hh / 2 + 1, w * u.load / D.UNITS.convoy.cap, 3); }
    if (u.build != null) { c.fillStyle = COL.ochre; c.fillRect(-w / 2, -hh / 2 - 3, w * 0.6, 3); }
    if (n > 1) { const br = Math.max(6, r * 0.62); c.fillStyle = COL.coal; c.beginPath(); c.arc(w / 2, -hh / 2, br + 1.2, 0, 6.2832); c.fill(); c.fillStyle = COL.bone; c.beginPath(); c.arc(w / 2, -hh / 2, br, 0, 6.2832); c.fill(); c.fillStyle = COL.ink; c.font = '800 ' + Math.round(br * 1.3) + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), w / 2, -hh / 2 + 0.5); }
    if (sel) { c.strokeStyle = 'rgba(142,230,255,0.55)'; c.lineWidth = 1.5; rrect(c, -w / 2 - 3, -hh / 2 - 3, w + 6, hh + 6, r * 0.35); c.stroke(); }
    c.restore();
  }
  // P1-06: every ordered unit keeps a dashed route to its destination flag (the selected one brighter), so a stack of units shows who goes where
  function drawRoute(c, u, s, sel) {
    const path = u.path; if (!path.length) return; const col = UCOL[u.type] || '#c3c8d6';
    c.save(); c.setLineDash([s * 0.18, s * 0.14]); c.lineWidth = Math.max(2, s * 0.06); c.strokeStyle = col; c.globalAlpha = sel ? 0.95 : 0.65; c.lineCap = 'round';
    let prev = u.hex, [px, py] = F.screenOf(prev); c.beginPath(); c.moveTo(px, py);
    for (const h of path) { const [x, y] = F.screenOf(h), [ax] = F.screenOf(prev); if (Math.abs(x - ax) > F.w * 0.4) c.moveTo(x, y); else c.lineTo(x, y); prev = h; }
    c.stroke(); c.setLineDash([]);
    const [lx, ly] = F.screenOf(path[path.length - 1]), q = Math.max(6, s * 0.4);
    c.strokeStyle = COL.coal; c.lineWidth = 1.6; c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx, ly - q * 1.5); c.stroke();
    c.fillStyle = col; c.beginPath(); c.moveTo(lx, ly - q * 1.5); c.lineTo(lx + q * 0.9, ly - q * 1.15); c.lineTo(lx, ly - q * 0.8); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  function drawPath(c, path, from, s) {
    c.save(); c.setLineDash([s * 0.2, s * 0.14]); c.lineWidth = Math.max(1.5, s * 0.075); c.strokeStyle = 'rgba(142,230,255,0.9)'; c.lineCap = 'round';
    let [px, py] = F.screenOf(from); c.beginPath(); c.moveTo(px, py);
    let prev = from;
    for (const h of path) { let [x, y] = F.screenOf(h); const [ax] = F.screenOf(prev); if (Math.abs(x - ax) > F.w * 0.4) { c.moveTo(x, y); } else c.lineTo(x, y); prev = h; }
    c.stroke(); c.setLineDash([]);
    const last = path[path.length - 1], [lx, ly] = F.screenOf(last); c.fillStyle = COL.lamp; c.beginPath(); c.arc(lx, ly, Math.max(3, s * 0.12), 0, 6.2832); c.fill();
    c.restore();
  }
  /* v0.84: with city names on (s >= 8) the bloc names are placed in the dynamic pass, AFTER the tokens and city labels, and must find clear space (centre, then up and down);
     they used to be painted into the static layer first, so a bloc name ran straight through the city names (world-fit labels collided). */
  function labelBloc(c, S, s, dyn) {                         // bloc names across the land, under the tokens, when the map is wide
    if (s >= 15 || (s >= 8) !== !!dyn) return; c.textAlign = 'center'; c.textBaseline = 'middle';
    const base = Math.max(9, Math.min(26, s * 1.7)), placed = [];
    const order = Wd.BLOCS.slice().sort((a, b) => Wd.blocHexes[b.i].length - Wd.blocHexes[a.i].length);   // big blocs claim their label first; a label that would overlap one placed is dropped
    for (const b of order) {
      const hexes = Wd.blocHexes[b.i]; if (hexes.length < 12 && s < 6) continue;
      const sb = S.blocs[b.i]; const cx = F.blocCentre[b.i]; if (!cx) continue;
      const name = b.name.toUpperCase(), reach = Math.sqrt(hexes.length) * s * 2.6;      // roughly how wide the bloc is on screen
      const sc = visible(cx); for (let k = 0; k < sc.length; k += 2) {
        c.font = '700 ' + base + 'px "Source Serif Pro", Georgia, serif'; c.letterSpacing = Math.round(base * 0.08) + 'px';
        let size = base, w = c.measureText(name).width; if (w > reach) { size = Math.max(8, base * reach / w); c.font = '700 ' + size + 'px "Source Serif Pro", Georgia, serif'; c.letterSpacing = '0px'; w = c.measureText(name).width; }
        let x = sc[k], y = sc[k + 1], bx = null;
        for (const dy of dyn ? [0, -size * 1.1, size * 1.1, -size * 2.2, size * 2.2] : [0]) {
          const t = [x - w / 2, y + dy - size * 0.6, x + w / 2, y + dy + size * 0.6];
          if (t[0] < 2 || t[2] > F.w - 2 || t[1] < 2 || t[3] > F.h - 2 || placed.some((p) => t[0] < p[2] && t[2] > p[0] && t[1] < p[3] && t[3] > p[1]) || (dyn && hit(t))) continue;
          bx = t; y += dy; break;
        }
        if (!bx) { c.letterSpacing = '0px'; continue; }
        placed.push(bx); if (dyn) occ.push(bx);
        c.lineWidth = 3; c.strokeStyle = 'rgba(6,7,13,0.7)'; c.strokeText(name, x, y);
        c.fillStyle = sb.status === 'coalition' ? COL.bone : 'rgba(215,219,213,0.62)'; c.fillText(name, x, y); c.letterSpacing = '0px';
      }
    }
  }
  function drawLabels(c, S, s, cities) {              // city names that fit: below, above, or to the right of the token
    if (s < 8) return;
    const fs = clamp(Math.round(s * 0.46), 10, 15); c.font = '700 ' + fs + 'px "Source Sans Pro", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [ct, cap, co, x, y, sz] of cities) {
      if (!cap && !co && ((s < 12 && ct.cls < 4) || (s < 16 && ct.cls < 3))) continue;      // ROUND 10: label priority by zoom: capitals and yours always, towers of class 4 from s 8, class 3 from 12, the rest from 16
      const w = c.measureText(ct.name).width / 2 + 3, hh = fs * 0.62, g = sz * 1.1 + hh; let done = false;
      for (const [dx, dy] of [[0, g], [0, -g * 1.9], [w + sz * 1.9, 0], [-(w + sz * 1.9), 0]]) {
        const r = box(x + dx, y + dy, w, hh); if (hit(r)) continue; occ.push(r); done = true;
        c.lineWidth = 3.2; c.strokeStyle = 'rgba(6,7,13,0.85)'; c.strokeText(ct.name, x + dx, y + dy); c.fillStyle = co ? COL.bone : COL.bone2; c.fillText(ct.name, x + dx, y + dy); break;
      }
      if (!done && cap) { const dy = g + 2; c.lineWidth = 3.2; c.strokeStyle = 'rgba(6,7,13,0.85)'; c.strokeText(ct.name, x, y + dy); c.fillStyle = co ? COL.bone : COL.bone2; c.fillText(ct.name, x, y + dy); }      // P1-07: a capital's name is never dropped
    }
  }
  const dur15 = 1.5;
  function drawAnims(c, S, s) {
    const now = F.t;
    F.anims = F.anims.filter((a) => now - a.t0 < a.dur);
    for (const a of F.anims) {
      const k = (now - a.t0) / a.dur, sc = visible(a.hex);
      for (let i = 0; i < sc.length; i += 2) {
        const x = sc[i], y = sc[i + 1];
        if (a.type === 'impact') {
          const r = (a.size + 1.5) * s * 1.7 * (1 - Math.pow(1 - k, 3)), fl = Math.max(0, 1 - k * 3.2);
          const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, r * 0.5)); g.addColorStop(0, 'rgba(255,240,200,' + fl + ')'); g.addColorStop(0.5, 'rgba(255,150,60,' + fl * 0.7 + ')'); g.addColorStop(1, 'rgba(255,90,30,0)');
          c.fillStyle = g; c.beginPath(); c.arc(x, y, Math.max(1, r * 0.5), 0, 6.2832); c.fill();
          c.strokeStyle = 'rgba(255,200,140,' + (1 - k) + ')'; c.lineWidth = Math.max(2, s * 0.14) * (1 - k); c.beginPath(); c.arc(x, y, Math.max(1, r), 0, 6.2832); c.stroke();
          for (let j = 0; j < 14; j++) { const ang = j * 0.449 + a.size, rr = r * (0.5 + 0.5 * ((j * 37) % 10) / 10) * 1.05; c.fillStyle = 'rgba(255,170,90,' + (1 - k) * 0.8 + ')'; c.fillRect(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr, 2.5, 2.5); }
        } else if (a.type === 'launch') {
          const rise = k * s * 5; c.fillStyle = 'rgba(142,230,255,' + (1 - k) + ')'; c.fillRect(x - 1.5, y - rise - 6, 3, 10); c.strokeStyle = 'rgba(230,235,245,' + (0.5 * (1 - k)) + ')'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - rise); c.stroke();
        } else if (a.type === 'ring') {
          // v0.81: "where is it?" pulse: a bright ring on a unit or hex for a moment (Find Engineer, Find Envoy, a news line)
          const pul = 0.5 + 0.5 * Math.sin(k * dur15 * 2 * Math.PI * 1.6), fade = k > 0.8 ? (1 - k) / 0.2 : 1, r = s * (0.8 + 0.32 * pul);
          c.strokeStyle = 'rgba(255,178,122,' + fade + ')'; c.lineWidth = Math.max(3, s * 0.13); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
          c.strokeStyle = 'rgba(255,138,60,' + fade * (1 - k) + ')'; c.lineWidth = Math.max(2, s * 0.07); c.beginPath(); c.arc(x, y, s * (1.1 + k * 1.3), 0, 6.2832); c.stroke();
        } else if (a.type === 'ping') { c.strokeStyle = 'rgba(142,230,255,' + (1 - k) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, s * (0.5 + k * 1.6), 0, 6.2832); c.stroke(); }
      }
    }
    if (F.anims.length) F.dirty = true;
  }
  /* the guide's marks (tutorial.js sets F.marks = [{ hex }]): a pulsing ring and a bobbing arrow on the hex, or an arrow at the edge of the board pointing to it when it is off screen */
  F.marks = [];
  function drawMarks(c, s) {
    if (!F.marks.length) return; const t = F.t, pul = 0.5 + 0.5 * Math.sin(t * 2.8), bob = Math.sin(t * 2.8) * 0.09;      // TUNING: one slow breath every 2.2 s (was 1.3 s) and drawn every frame
    for (const m of F.marks) {
      const sc = visible(m.hex);
      if (sc.length) {
        for (let i = 0; i < sc.length; i += 2) {
          const x = sc[i], y = sc[i + 1], r = s * (0.88 + 0.12 * pul), a = Math.max(9, s * 0.5), ty = y - s * 1.0 - a * (0.4 + bob);
          c.strokeStyle = 'rgba(6,7,13,0.7)'; c.lineWidth = Math.max(5, s * 0.16); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
          c.strokeStyle = COL.ochreHi; c.lineWidth = Math.max(3, s * 0.1); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
          c.beginPath(); c.moveTo(x, ty + a); c.lineTo(x - a * 0.7, ty); c.lineTo(x + a * 0.7, ty); c.closePath(); c.fillStyle = COL.ochre; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(6,7,13,0.85)'; c.stroke();
        }
      } else {
        const [px, py] = F.screenOf(m.hex), pad = 26, ex = Math.max(pad, Math.min(F.w - pad - F.inset, px)), ey = Math.max(pad + 40, Math.min(F.h - pad, py)), ang = Math.atan2(py - F.h / 2, px - F.w / 2);
        c.save(); c.translate(ex, ey); c.rotate(ang); c.beginPath(); c.moveTo(14, 0); c.lineTo(-9, -11); c.lineTo(-9, 11); c.closePath(); c.fillStyle = COL.ochre; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(6,7,13,0.85)'; c.stroke(); c.restore();
      }
    }
    F.dirty = true;
  }
  F.slides = {};
  F.slide = function (uid, from, to) { if (from === to) return; let dx = Wd.cx(from) - Wd.cx(to); if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W; const d = Math.hypot(dx, Wd.cy(from) - Wd.cy(to)); F.slides[uid] = { from, t0: F.t, dur: Math.max(0.3, Math.min(1.3, 0.16 * d)) }; F.dirty = true; };
  F.addAnim = function (type, hex, size, dur) { F.anims.push({ type, hex, size: size || 1, t0: F.t, dur: dur || 2.6 }); F.dirty = true; };

  /* centre of mass of each bloc's land, for its name (a hex of the bloc nearest to the mean) */
  F.blocCentre = Wd.BLOCS.map((b) => {
    const hs = Wd.blocHexes[b.i]; if (!hs.length) return null; let sx = 0, sy = 0, sz = 0, rx = Wd.cx(hs[0]);
    for (const h of hs) { let dx = Wd.cx(h) - rx; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W; sx += dx; sy += Wd.cy(h); sz++; }
    const mx = rx + sx / sz, my = sy / sz; let best = hs[0], bd = 1e9;
    for (const h of hs) { let dx = Wd.cx(h) - mx; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W; const d = dx * dx + (Wd.cy(h) - my) ** 2; if (d < bd) { bd = d; best = h; } }
    return best;
  });

  /* ---------- the little world map ---------- */
  F.drawMini = function (cv, S) {
    if (!F.ready) return; const c = cv.getContext('2d'), w = cv.width, h = cv.height; c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(F.board, 0, 0, w, h);
    const sx = w / W, sy = h / TH;
    for (let hx = 0; hx < Wd.N; hx++) { const o = Wd.owner[hx]; if (o < 0 || S.blocs[o].status !== 'coalition') continue; c.fillStyle = ownFill(o, 'coalition', 0.8); c.fillRect(Wd.cx(hx) * sx - sx * 0.5, Wd.cy(hx) * sy - sy * 0.5, Math.max(1.5, sx), Math.max(1.5, sy)); }
    for (const f of R.forecast(S)) { c.fillStyle = COL.red; c.fillRect(Wd.cx(f.hex) * sx - 2, Wd.cy(f.hex) * sy - 2, 4, 4); }
    const v = F.view, vw = F.w / v.s * sx, vh = F.h / v.s * sy; c.strokeStyle = COL.lamp; c.lineWidth = 1.5; c.strokeRect(v.cx * sx - vw / 2, v.cy * sy - vh / 2, vw, vh);
  };
  root.FlatMap = F;
})(typeof window !== 'undefined' ? window : globalThis);
