/* PROXIMA II: Passage. The material and texture kit. Everything on a wall or floor is the supplied PBR photographs
   (assets/surf: diffuse, normal, roughness) composited here with painted panel seams, rivets, grime and stencilled lettering, so each
   surface has real scale (one tile is a metre figure, set per surface) and real relief. Signs and screens are drawn on canvases
   in the studio fonts. No downloads. Needs Gfx.T (Three.js). Pictures only: nothing here changes a rule. */
(function (root) {
  'use strict';
  let T = null;
  const IMG = {}, CACHE = {}, TEXC = {}, FLAT = {}; let K_FAILED = null;
  const SIZE = 1024;
  const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const SURF = { rust: 'rusty_metal_04', floor: 'concrete_floor_worn_001', wood: 'wood_table_001', cloth: 'denim_fabric_04', rock: 'rock_face_03' };

  function loadImg(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('missing ' + url)); i.src = url; }); }
  /* load(base, which, quiet): the photographs for the named surfaces (all of them when none are named) */
  async function load(base, which, quiet) {
    base = base || '../../assets/surf/';
    const jobs = [];
    for (const k of (which || Object.keys(SURF))) for (const s of ['diff', 'nor_gl', 'rough']) jobs.push(loadImg(base + SURF[k] + '_' + s + '.jpg').catch(() => new Promise((r) => setTimeout(r, 250 + Math.random() * 250)).then(() => loadImg(base + SURF[k] + '_' + s + '.jpg'))).then((i) => { IMG[k + '_' + s] = i; }).catch((e) => { IMG[k + '_' + s] = null; (K_FAILED = K_FAILED || []).push(SURF[k] + '_' + s); console.warn('texture not loaded after a retry:', SURF[k] + '_' + s + '.jpg (the surface is drawn without it)'); }));
    await Promise.all(jobs);
    if (quiet) return true;
    try { await (window.Shell && Shell.fontsReady ? Shell.fontsReady : Promise.all(['700 40px "Source Serif Pro"', '600 20px "Source Sans Pro"'].map((f) => document.fonts.load(f)))); } catch (e) { /* fonts optional */ }
    return true;
  }
  function setup(lib) { T = lib.T; }

  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  function tex(c, o) {
    o = o || {}; const t = new T.CanvasTexture(c);
    t.colorSpace = o.linear ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.anisotropy = (window.Mobile && window.Mobile.phone) ? 2 : 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
    return t;
  }

  /* ---------- surfaces: diffuse + normal + roughness, composited ---------- */
  /* o: base (rust|floor|wood|cloth|rock), paint '#hex' + paintA, seams {cols, rows, w}, rivets, grime (0..1 from the floor up), stripes, seed, grate, tile (metres per tile, for the caller) */
  /* session 7 (TUNING): the rust photograph has pale, flaking blotches a metre across. Seen from 0.5 m they read as large blobs. This removes the low frequencies (a wrapped 24 px blur of the tile
     taken away, amount k 0..1) and keeps the grain, so a close wall is fine rust texture and not a map of patches. Only for walls (o.flat). */
  function flatten(img, S, k) {
    const key = 'flat' + S + '_' + k; if (FLAT[key]) return FLAT[key];
    const A = cv(S), a = A.getContext('2d'); a.drawImage(img, 0, 0, S, S);
    const low = (N) => { const tiny = cv(N * 3, N * 3), t = tiny.getContext('2d'); t.imageSmoothingQuality = 'high'; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) t.drawImage(img, i * N, j * N, N, N);
      const Lc = cv(S), l = Lc.getContext('2d'); l.imageSmoothingEnabled = true; l.drawImage(tiny, N, N, N, N, 0, 0, S, S); return l.getImageData(0, 0, S, S).data; };
    const L1 = low(10), L2 = low(28), L3 = low(64), ad = a.getImageData(0, 0, S, S), d = ad.data, n = S * S, m = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { m[0] += L1[i]; m[1] += L1[i + 1]; m[2] += L1[i + 2]; } m[0] /= n; m[1] /= n; m[2] /= n;
    const k2 = k * 0.95, k3 = k * 0.5;       // the mid band (blobs of 10 to 30 cm, the ones still read as smears at 0.5 m) is taken down to 5% (session 15: it was 60%), the next one (5 to 10 cm) by half
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, d[i + c] + k * (m[c] - L1[i + c]) - k2 * (L1[i + c] - L2[i + c]) - k3 * (L2[i + c] - L3[i + c])));
    a.putImageData(ad, 0, 0); return FLAT[key] = A;
  }
  function compose(o) {
    const R = rng(o.seed || 1), S = (window.Mobile && window.Mobile.phone) ? Math.min(o.size || 512, 512) : (o.size || 512), D = cv(S), g = D.getContext('2d'), Hc = cv(S), h = Hc.getContext('2d');
    let diff = IMG[o.base + '_diff']; if (diff && o.flat) diff = flatten(diff, S, o.flat); const nor = IMG[o.base + '_nor_gl'], rough = IMG[o.base + '_rough'];
    if (diff) g.drawImage(diff, 0, 0, S, S); else { g.fillStyle = '#555'; g.fillRect(0, 0, S, S); }
    if (o.desat) { g.globalCompositeOperation = 'saturation'; g.fillStyle = 'hsl(0,0%,' + (o.desat * 100) + '%)'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; }
    if (o.paint) {
      const base = g.getImageData(0, 0, S, S); g.globalAlpha = o.paintA == null ? 0.84 : o.paintA; g.fillStyle = o.paint; g.fillRect(0, 0, S, S); g.globalAlpha = 1;
      g.globalCompositeOperation = 'overlay'; g.globalAlpha = o.ov == null ? 0.5 : o.ov; g.drawImage(diff || D, 0, 0, S, S); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      void base;
      // chipped paint: the photograph shows through in patches
      if (o.chip) { g.save(); for (let i = 0; i < o.chip * 70; i++) { const x = R() * S, y = o.vertical ? S * (0.55 + 0.45 * R() * R()) : R() * S, r = 5 + R() * 26; g.globalAlpha = 0.25 + R() * 0.4; g.beginPath(); g.ellipse(x, y, r, r * (0.4 + R() * 0.5), R() * 3, 0, 6.3); g.clip(); g.drawImage(diff, 0, 0, S, S); g.restore(); g.save(); } g.restore(); g.globalAlpha = 1; }
    } else if (o.tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = o.tint; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; }
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    // seams (grooves in the height map, dark lines in the colour)
    const sm = o.seams;
    if (sm) {
      const w = (sm.w || 5) * S / 1024;
      const groove = (x0, y0, x1, y1) => {
        h.strokeStyle = '#303030'; h.lineWidth = w; h.beginPath(); h.moveTo(x0, y0); h.lineTo(x1, y1); h.stroke();
        h.strokeStyle = '#b0b0b0'; h.lineWidth = Math.max(1.5, w * 0.4); h.beginPath(); h.moveTo(x0 + w * 0.9, y0 + w * 0.9); h.lineTo(x1 + w * 0.9, y1 + w * 0.9); h.stroke();
        g.strokeStyle = 'rgba(8,8,8,0.62)'; g.lineWidth = w * 0.9; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      };
      for (let i = 0; i <= (sm.cols || 0); i++) { const x = i * S / sm.cols; groove(x, 0, x, S); }
      for (let j = 0; j <= (sm.rows || 0); j++) { const y = j * S / sm.rows; groove(0, y, S, y); }
      if (o.rivets) {
        const rv = (x, y) => { h.fillStyle = '#d8d8d8'; h.beginPath(); h.arc(x, y, 5, 0, 6.3); h.fill(); g.fillStyle = 'rgba(15,15,15,0.55)'; g.beginPath(); g.arc(x + 1, y + 2, 5.2, 0, 6.3); g.fill(); g.fillStyle = 'rgba(210,210,200,0.30)'; g.beginPath(); g.arc(x - 1, y - 1, 3.2, 0, 6.3); g.fill(); };
        for (let i = 0; i <= sm.cols; i++) for (let k = 0; k < sm.rows * 4; k++) { const x = i * S / sm.cols, y = (k + 0.5) * S / (sm.rows * 4); rv(x + 16, y); if (i > 0) rv(x - 16, y); }
        for (let j = 0; j <= sm.rows; j++) for (let k = 0; k < sm.cols * 4; k++) { const y = j * S / sm.rows, x = (k + 0.5) * S / (sm.cols * 4); rv(x, y + 16); }
      }
    }
    if (o.grate) {                           // floor plates: diamond tread pattern in the height map, darker grooves
      const n = o.grate; h.fillStyle = '#9a9a9a'; for (let j = 0; j < n * 2; j++) for (let i = 0; i < n * 2; i++) { const x = i * S / (n * 2) + (j % 2) * S / (n * 4), y = j * S / (n * 2); h.save(); h.translate(x, y); h.rotate(0.78); h.fillRect(-6, -2, 14, 4); h.restore(); }
    }
    if (o.stripes) {                         // hazard stripes along a band
      const y0 = o.stripes[0] * S, y1 = o.stripes[1] * S; g.save(); g.beginPath(); g.rect(0, y0, S, y1 - y0); g.clip();
      for (let x = -S; x < S * 2; x += 56) { g.fillStyle = 'rgba(214,160,34,0.9)'; g.beginPath(); g.moveTo(x, y1); g.lineTo(x + 28, y1); g.lineTo(x + 28 + (y1 - y0), y0); g.lineTo(x + (y1 - y0), y0); g.fill(); }
      g.restore(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y0, S, y1 - y0 > 0 ? (y1 - y0) * 0.12 : 0);
    }
    // grime: darker toward the floor, with streaks and stains
    if (o.grime) {
      const gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, 'rgba(12,10,8,' + (0.78 * o.grime) + ')'); gr.addColorStop(0.16, 'rgba(14,12,9,' + (0.32 * o.grime) + ')'); gr.addColorStop(0.5, 'rgba(14,12,9,0)'); gr.addColorStop(1, 'rgba(14,12,9,' + (0.22 * o.grime) + ')');
      if (o.vertical) { g.fillStyle = gr; g.fillRect(0, 0, S, S); }
      for (let i = 0; i < 38 * o.grime; i++) { const x = R() * S, w = 2 + R() * 14, y0 = o.vertical ? R() * S * 0.6 : R() * S, l = 60 + R() * 380; const sg = g.createLinearGradient(0, y0, 0, y0 + l); sg.addColorStop(0, 'rgba(20,14,8,0)'); sg.addColorStop(0.3, 'rgba(20,14,8,' + (0.1 + R() * 0.22) + ')'); sg.addColorStop(1, 'rgba(20,14,8,0)'); g.fillStyle = sg; g.fillRect(x, y0, w, l); }
      for (let i = 0; i < 14 * o.grime * (o.stain == null ? 1 : o.stain); i++) { const x = R() * S, y = R() * S, r = 20 + R() * 90; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(18,13,8,' + (0.12 + R() * 0.2) + ')'); rg.addColorStop(1, 'rgba(18,13,8,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); }
    }
    if (o.scuffs) {                           // pale scrapes of a hundred years of boots and carts
      g.strokeStyle = 'rgba(200,196,180,0.16)'; for (let i = 0; i < o.scuffs; i++) { g.lineWidth = 1 + R() * 3; g.beginPath(); const x = R() * S, y = R() * S; g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 120, y + (R() - 0.5) * 40); g.stroke(); }
    }
    if (o.mid) {                              // a worn centre lane
      const lg = g.createLinearGradient(0, 0, 0, S); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.5, 'rgba(210,204,186,0.07)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = lg; g.fillRect(0, 0, S, S);
    }
    // normal map: the photograph's normals tilted by the height map's gradient
    const N = cv(S), n = N.getContext('2d');
    if (nor) n.drawImage(nor, 0, 0, S, S); else { n.fillStyle = '#8080ff'; n.fillRect(0, 0, S, S); }
    const ni = n.getImageData(0, 0, S, S), hi = h.getImageData(0, 0, S, S), nd = ni.data, hd = hi.data, k = (o.relief == null ? 2.4 : o.relief);
    const at = (x, y) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, gx = (at(x + 1, y) - at(x - 1, y)) * k, gy = (at(x, y + 1) - at(x, y - 1)) * k;
      let nx = nd[i] / 127.5 - 1 - gx, ny = nd[i + 1] / 127.5 - 1 + gy, nz = nd[i + 2] / 127.5 - 1; const l = Math.hypot(nx, ny, nz) || 1;
      nd[i] = (nx / l * 0.5 + 0.5) * 255; nd[i + 1] = (ny / l * 0.5 + 0.5) * 255; nd[i + 2] = (nz / l * 0.5 + 0.5) * 255;
    }
    n.putImageData(ni, 0, 0);
    const Rr = cv(S), r = Rr.getContext('2d'); if (rough) r.drawImage(rough, 0, 0, S, S); else { r.fillStyle = '#c0c0c0'; r.fillRect(0, 0, S, S); }
    if (o.rough != null) { r.globalCompositeOperation = 'source-over'; r.fillStyle = 'rgba(' + o.rough + ',' + o.rough + ',' + o.rough + ',0.55)'; r.fillRect(0, 0, S, S); }
    return { D, N, Rr };
  }
  /* a material from a recipe; cached */
  function surface(key, o, mo) {
    if (CACHE[key]) return CACHE[key];
    const c = compose(o), m = new T.MeshStandardMaterial(Object.assign({ map: tex(c.D), normalMap: tex(c.N, { linear: true }), roughnessMap: tex(c.Rr, { linear: true }), roughness: 1, metalness: o.metal == null ? 0.25 : o.metal, normalScale: new T.Vector2(o.ns || 1, o.ns || 1) }, mo || {}));
    m.userData.tile = o.tile || 3; detail(m); return CACHE[key] = m;
  }
  /* v0.9x first person: a wall seen from 0.5 m is a 3x magnified photograph. A tiling grain picture (made here, 256 px, one for all materials) is multiplied in at 6x the frequency, fading in
     only for the nearest 7 m, so a close surface keeps a fine grit instead of a blur (looks only; MODEL: strength 0.55) */
  let DET = null; const DETU = { value: null };
  function detailTex() {
    if (DET) return DET; const N = 256, c = cv(N), g = c.getContext('2d'), im = g.createImageData(N, N), R = rng(77), grids = [8, 16, 32, 64].map((n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = R(); return a; });
    const samp = (a, n, x, y) => { const fx = x * n, fy = y * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), g2 = (i, j) => a[((j % n + n) % n) * n + ((i % n + n) % n)]; return (g2(x0, y0) * (1 - sx) + g2(x0 + 1, y0) * sx) * (1 - sy) + (g2(x0, y0 + 1) * (1 - sx) + g2(x0 + 1, y0 + 1) * sx) * sy; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, w = 0.5, tw = 0; for (let k = 0; k < 4; k++) { v += samp(grids[k], [8, 16, 32, 64][k], x / N, y / N) * w; tw += w; w *= 0.62; } v = v / tw; v = 0.5 + (v - 0.5) * 2.2 + (R() - 0.5) * 0.18; const q = Math.max(0, Math.min(255, v * 255)), i = (y * N + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = q; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); DET = tex(c, { linear: true }); DETU.value = DET; return DET;
  }
  function detail(m) {
    detailTex();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDet = DETU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDz;').replace('#include <project_vertex>', '#include <project_vertex>\nvDz = -mvPosition.z;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDz; uniform sampler2D uDet;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ float dk = smoothstep(7.0, 0.7, vDz); vec3 dn = texture2D(uDet, vMapUv * 6.37).rgb; diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * dn.r, 0.25 * dk); float dk2 = smoothstep(1.5, 0.3, vDz); vec3 dm = texture2D(uDet, vMapUv * 24.7 + 0.31).rgb; diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * dm.r, 0.6 * dk2); }');      // third playthrough: a second, finer grain inside 1.5 m (a wall at 0.3 m was still a smear)
    };
    m.customProgramCacheKey = () => 'detail2';
  }

  /* ---------- the standard surfaces, by mood ---------- */
  const PALETTE = {                     // wall paint, trim, floor tint, per mood (each room's own colour key)
    amber: { wall: '#6c6a5e', trim: '#222423', floor: '#55585a', stripe: true },      // v0.9x: darker paint (the corridors are seen from 0.5 m now, and read as dim)
    warm: { wall: '#a39378', trim: '#2c2823', floor: '#74706a' },
    cryo: { wall: '#7c8895', trim: '#20262b', floor: '#60676d' },
    clinic: { wall: '#aebdbb', trim: '#2a3232', floor: '#7d8486' },
    bridge: { wall: '#6b7684', trim: '#1c2128', floor: '#4f555b' },
    blister: { wall: '#5d6672', trim: '#181c22', floor: '#474c52' },
    archive: { wall: '#8d9680', trim: '#262a22', floor: '#666a60' },
    garden: { wall: '#b8b4a2', trim: '#2f322a', floor: '#6b6e64' },
    shop: { wall: '#8d8c80', trim: '#27282a', floor: '#5f6062', stripe: true },
    reactor: { wall: '#8a8776', trim: '#222222', floor: '#56585a', stripe: true },
    lock: { wall: '#a09a86', trim: '#222222', floor: '#5c5e60', stripe: true },
    sealed: { wall: '#5f6a74', trim: '#15191d', floor: '#3e4448' },
    council: { wall: '#4d4036', trim: '#1c1613', floor: '#3d3a38' }
  };
  const mats = {};
  function standard(mood) {
    mood = PALETTE[mood] ? mood : 'amber'; if (mats[mood]) return mats[mood];
    const P = PALETTE[mood], seed = mood.length * 31 + mood.charCodeAt(0);
    const council = mood === 'council';
    const wall = council
      ? surface('wall_' + mood, { base: 'wood', paint: '#5a4636', paintA: 0.55, size: 1024, seams: { cols: 6, rows: 1, w: 7 }, grime: 0.5, vertical: true, seed, relief: 1.6, rough: 120, tile: 3, metal: 0.05 })
      : surface('wall_' + mood, { base: 'rust', desat: 0.42, paint: P.wall, paintA: 0.9, size: 1024, seams: { cols: 1, rows: 2, w: 4 }, rivets: true, grime: 1, vertical: true, flat: 0.9, ov: 0.3, stain: 0.3, chip: mood === 'sealed' ? 1.4 : 0.35, seed, relief: 3, tile: 2.2, metal: 0.3, stripes: P.stripe ? [0.88, 0.935] : null });
    const floor = surface('floor_' + mood, { base: 'floor', size: 1024, tint: P.floor, seams: { cols: 4, rows: 4, w: 4 }, rivets: true, grime: 0.9, scuffs: 70, grate: 8, mid: 1, seed: seed + 7, relief: 2.4, tile: 3, metal: 0.18, stripes: null });
    const ceil = surface('ceil_' + mood, { base: 'rust', desat: 0.3, paint: '#4a4c4e', paintA: 0.85, seams: { cols: 3, rows: 3, w: 6 }, rivets: true, grime: 0.5, seed: seed + 3, relief: 3, tile: 3, metal: 0.3 });
    const trim = surface('trim_' + mood, { base: 'rust', paint: P.trim, paintA: 0.9, seams: { cols: 1, rows: 4, w: 4 }, rivets: true, chip: 1.5, seed: seed + 9, relief: 2.6, tile: 2, metal: 0.45 });
    return mats[mood] = { wall, floor, ceil, trim, P };
  }
  /* a painted plate for props: the rusty photograph under a colour */
  function plate(hex, o) {
    o = o || {}; const key = 'plate_' + hex + (o.dark ? 'd' : '') + (o.wear || '');
    return CACHE[key] || surface(key, { base: 'rust', paint: hex, paintA: o.dark ? 0.9 : 0.8, seams: o.seams === false ? null : { cols: 1, rows: 1, w: 4 }, rivets: o.seams !== false, chip: o.wear == null ? 1.4 : o.wear, grime: 0.7, vertical: true, seed: parseInt(hex.slice(1), 16) % 997, relief: 2.4, tile: o.tile || 1.5, metal: o.metal == null ? 0.4 : o.metal });
  }
  const wood = (tint, key) => CACHE['wood_' + key] || surface('wood_' + key, { base: 'wood', tint: tint || '#b89a78', grime: 0.5, scuffs: 24, seed: 11, relief: 1.2, rough: 90, tile: 1.6, metal: 0 });
  const cloth = (tint, key) => CACHE['cloth_' + key] || surface('cloth_' + key, { base: 'cloth', tint, seed: 5, relief: 1.6, tile: 0.8, metal: 0 });
  const rock = (tint, key) => CACHE['rock_' + key] || surface('rock_' + key, { base: 'rock', tint, grime: 0.4, seed: 9, relief: 1.8, tile: 2.4, metal: 0.02 });
  const solid = (hex, rough, metal, key) => CACHE['solid_' + (key || hex + rough + metal)] || (CACHE['solid_' + (key || hex + rough + metal)] = new T.MeshStandardMaterial({ color: hex, roughness: rough == null ? 0.7 : rough, metalness: metal || 0 }));
  const emit = (hex, k, key) => CACHE['emit_' + (key || hex + k)] || (CACHE['emit_' + (key || hex + k)] = new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k == null ? 1 : k), toneMapped: false }));

  /* ---------- UV in metres: every face reads the surface at its true size ---------- */
  function boxUV(g, w, h, d, tile, ox, oy) {
    const uv = g.attributes.uv, t = tile || 1.5; ox = ox || 0; oy = oy || 0;
    // BoxGeometry order: +x, -x, +y, -y, +z, -z; 4 verts each. u runs with the face's first axis.
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / t + ox, uv.getY(i) * dims[f][1] / t + oy); }
    uv.needsUpdate = true; return g;
  }
  function planeUV(g, w, h, tile, ox, oy) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile + (ox || 0), uv.getY(i) * h / tile + (oy || 0)); uv.needsUpdate = true; return g; }

  /* ---------- canvases: signs, screens, the sky ---------- */
  function signTex(text, sub, o) {
    o = o || {}; const key = 'sign|' + text + '|' + sub + '|' + (o.bg || ''); if (TEXC[key]) return TEXC[key];
    const c = cv(1024, 256), g = c.getContext('2d');
    g.fillStyle = o.bg || '#d6d0bc'; g.fillRect(0, 0, 1024, 256);
    g.globalAlpha = 0.18; for (let i = 0; i < 260; i++) { g.fillStyle = hash(i) > 0.5 ? '#000' : '#fff'; g.fillRect(hash(i * 3) * 1024, hash(i * 7) * 256, 1 + hash(i * 5) * 6, 1); } g.globalAlpha = 1;
    g.fillStyle = '#1a1a18'; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 242, 1024, 14);
    g.fillStyle = o.fg || '#161513'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 ' + (sub ? 120 : 150) + 'px "Source Serif Pro", "Arial Narrow", sans-serif'; g.fillText(text, 512, sub ? 100 : 130);
    if (sub) { g.font = '700 46px "Source Sans Pro", "Arial Narrow", sans-serif'; g.fillStyle = o.sc || '#8a2f48'; g.fillText(sub, 512, 205); }
    // chips and scratches
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.5; g.fillRect(hash(i * 11) * 1024, hash(i * 13) * 256, 2 + hash(i) * 14, 1 + hash(i * 2) * 2); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    return TEXC[key] = tex(c);
  }
  /* the lettering printed on the wall itself (stencil, no plate) */
  function stencilTex(text, o) {
    o = o || {}; const key = 'st|' + text + (o.col || ''); if (TEXC[key]) return TEXC[key];
    const c = cv(1024, 256), g = c.getContext('2d'); g.clearRect(0, 0, 1024, 256);
    g.fillStyle = o.col || 'rgba(214,206,176,0.82)'; g.font = '800 ' + (o.size || 170) + 'px "Source Serif Pro", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 130);
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 90; i++) { g.globalAlpha = 0.6; g.fillRect(hash(i * 11) * 1024, hash(i * 13) * 256, 2 + hash(i) * 22, 1 + hash(i * 2) * 3); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    return TEXC[key] = tex(c);
  }
  const SCREEN_LINES = {
    ctrl: ['POD BANK 1-6', 'TEMP  -196 C   OK', 'POD 1  OPEN  (cycle ended)', 'POD 2  SLEEP  3 residents', 'POD 3  SLEEP  1 resident', 'POD 4  SLEEP', 'POD 5  FAULT  (see log)', 'POD 6  SLEEP', 'MANIFEST CHECKSUM  --'],
    tag: ['EMBRYO MANIFEST', 'RACK A  1,800  OK', 'RACK B  2,100  OK', 'RACK C  1,950  OK', 'RACK S9  loaded elsewhere', 'SIGNED  Y.C. VARGA', 'NEXT AUDIT  yr +1'],
    rota: ['WATCH ROTA', 'NIGHT C  cancelled', 'DAY   A  Okafor, Tran', 'DAY   B  Haddad, Ito', 'LAMP CELLS  1 each', 'DOOR CODES RESET', 'FIRST OF QUARTER'],
    diary: ['SHARED DIARY', 'wk 2  harvest good', 'wk 3  lights cut again', 'wk 4  new archive code', 'wk 4  see below', 'wk 5  the old man died', '_'],
    ledger: ['ADMISSIONS', 'sprain  R wrist', 'fever   x3', 'cardiac  x11  (lower ring)', 'cardiac  x2', 'fall     ladder 4', 'DRAWER 14  --'],
    scan: ['DOSE BADGES', 'EAST RING   high', 'WEST RING   ok', 'SPINE       ok', 'RECAL  needed', 'DRIFT  +14%'],
    dosim: ['DUTY NOTE', 'Archive door:', 'second pair', 'see pin', '______'],
    plot: ['NAV PLOT', 'COURSE  PROXIMA', 'ERR   +0.04 deg', 'BURN  yr 64', 'LOOP?  --', 'DRIFT'],
    star: ['STAR TRACKER', 'SOL  fixed', 'PROXIMA  +0.4/yr', 'ALPHA CEN  ok', 'TEMP  -3 C', 'BEARING DRIFT'],
    comm: ['LONG RANGE RX', 'EARTH BEAM  hiss', 'LOG  yr 24  GAP 40m', 'GAIN  +6', 'MAINT WINDOW  ??'],
    log: ['WATCH LOG', 'quiet', 'lamp rationed', 'quiet', 'see ledger', '_'],
    nutrient: ['NUTRIENT LEDGER', 'pH 6.1', 'EC 1.8', 'LAMP TIMER 14h', 'BED 7  blight', 'S9 bank  stopped yr 12'],
    index: ['ARCHIVE INDEX', 'FOUNDING PAPERS', 'COLD STORE', 'CONSOLIDATED  212', 'CALL SIGNS  opened 11x', 'MASKED USER'],
    reader: ['CHIP READER', 'SLOT A  --', 'SLOT B  --', 'SLOT C  --', 'SLOT D  --', 'PROFILE  not built'],
    reactor: ['REACTOR 2', 'OUTPUT  steady', 'COOLANT  warm', 'LOOP 2  weeping?', 'ALARM  masked', 'COUPLINGS  A B C'],
    breakers: ['DISTRIBUTION', 'B1  on', 'B2  on', 'RELAY 7  chatter', 'B4  marked in pen', 'B5  on'],
    orders: ['WORK ORDERS', '41  coupling K-7', '42  pump seal G-9', '43  spare relay', 'TEST FIRST'],
    lock: ['LOCK 3', 'INNER  closed', 'OUTER  closed', 'PRESSURE  100 kPa', 'MANUAL PANEL'],
    cold: ['S9 COLD', 'TEMP  -40', 'DRAW  high', 'KEEP SEALED'],
    cams: ['CAMERA WALL', 'RING A  --', 'RING B  --', 'RING C  --', 'MEDBAY  --', 'WORKSHOP  --', 'FEED LOST'],
    boot: ['PROXIMA ARK  SHIP SYSTEM', 'checking...']
  };
  /* v0.41: a screen is a static base (title, lines fitted to the glass: font and line height shrink to fit, long lines are cut with an ellipsis) plus live parts drawn by tickScreens:
     a blinking cursor, a row that sweeps down the list, a trace that scrolls, a running clock. The material (liveScreenMat) adds scanlines, flicker and a slow roll bar. */
  const LIVE = {}; const uTs = { value: 0 };
  function fitFont(g, text, weight, size, family, maxW) { g.font = weight + ' ' + size + 'px ' + family; const w = g.measureText(text).width; if (w > maxW) { size = Math.max(10, Math.floor(size * maxW / w)); g.font = weight + ' ' + size + 'px ' + family; } return size; }
  function ellip(g, text, maxW) { if (g.measureText(text).width <= maxW) return text; let t = text; while (t.length > 3 && g.measureText(t + '...').width > maxW) t = t.slice(0, -1); return t + '...'; }
  function drawBase(g, kind, col, lines) {
    g.fillStyle = '#0a0d0b'; g.fillRect(0, 0, 512, 320);
    g.strokeStyle = col; g.globalAlpha = 0.3; g.lineWidth = 2; g.strokeRect(10, 10, 492, 300); g.globalAlpha = 1;
    g.fillStyle = col; g.textBaseline = 'top'; fitFont(g, lines[0], '800', 38, '"Source Serif Pro", "Arial Narrow", sans-serif', 464); g.fillText(lines[0], 24, 22);
    g.globalAlpha = 0.45; g.fillRect(24, 68, 464, 2); g.globalAlpha = 0.9;
    const n = Math.max(1, lines.length - 1), lh = Math.min(32, Math.floor(220 / n)), fs = Math.max(13, Math.floor(lh * 0.78));
    g.font = '500 ' + fs + 'px "Source Sans Pro", "Arial Narrow", sans-serif';
    for (let i = 1; i < lines.length; i++) g.fillText(ellip(g, lines[i], 464), 24, 80 + (i - 1) * lh);
    g.globalAlpha = 1; return { lh, n };
  }
  function screenTex(kind, o) {
    o = o || {}; const key = 'scr|' + kind + (o.alt || '') + (o.col || ''); if (TEXC[key]) return TEXC[key];
    const c = cv(512, 320), g = c.getContext('2d'), base = cv(512, 320), bg = base.getContext('2d'), lines = SCREEN_LINES[kind] || SCREEN_LINES.boot;
    const col = o.col || (kind === 'reader' || kind === 'tag' ? '#9be0b0' : kind === 'cams' ? '#9bd0e0' : '#f1b770');
    const m = drawBase(bg, kind, col, lines); g.drawImage(base, 0, 0); const t = tex(c, { clamp: true });
    LIVE[key] = { c, g, base, kind, col, tex: t, lh: m.lh, n: m.n, last: -9, lines: lines.length }; drawLive(LIVE[key], 0); return TEXC[key] = t;
  }
  function drawLive(L, t) {
    const g = L.g; g.globalAlpha = 1; g.drawImage(L.base, 0, 0);
    const row = Math.floor(t * 1.4 + L.kind.length) % Math.max(1, L.n);                                   // a row that sweeps down the list
    g.fillStyle = L.col; g.globalAlpha = 0.14; g.fillRect(18, 78 + row * L.lh - 2, 476, L.lh); g.globalAlpha = 1;
    g.strokeStyle = L.col; g.globalAlpha = 0.55; g.lineWidth = 2; g.beginPath();                          // a trace that scrolls
    for (let x = 0; x <= 150; x += 5) { const u = x + t * 38, y = 262 + Math.sin(u * 0.11 + L.kind.length) * 14 * (0.5 + hash(Math.floor(u / 5) + L.kind.length)) - hash(Math.floor(u / 5) * 3) * 6; if (x === 0) g.moveTo(340 + x, y); else g.lineTo(340 + x, y); } g.stroke();
    g.globalAlpha = 0.8; g.fillStyle = L.col; g.font = '500 16px "Source Code Pro", monospace'; g.textBaseline = 'top'; const sec = Math.floor(t) % 86400; g.fillText('T+' + String(Math.floor(sec / 3600) % 100).padStart(2, '0') + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'), 24, 288);
    if ((t * 1.8) % 1 < 0.55) { g.globalAlpha = 0.9; g.fillRect(24 + 140, 292, 9, 14); }                       // the cursor
    g.globalAlpha = 1; L.tex.needsUpdate = true;
  }
  /* called each frame with the screen kinds of the room you are in; redraws at about 7 Hz (3 on a phone) */
  function tickScreens(t, kinds) {
    uTs.value = t; const per = (window.Mobile && window.Mobile.phone) ? 0.33 : 0.14;
    for (const k in LIVE) { const L = LIVE[k]; if (kinds && !kinds.has(L.kind)) continue; if (t - L.last < per) continue; L.last = t; drawLive(L, t); }
  }
  function liveScreenMat(kind, col) {
    const m = new T.MeshBasicMaterial({ map: screenTex(kind, col ? { col } : null), toneMapped: false, color: new T.Color(1.12, 1.12, 1.12) });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTs = uTs;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTs;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 uv=vMapUv; float sl=0.88+0.12*sin(uv.y*980.0); float fl=0.965+0.025*sin(uTs*43.0)+0.012*sin(uTs*7.1);
  float band=exp(-pow((fract(uv.y*0.9+uTs*0.07)-0.5)*7.0,2.0))*0.1; vec2 cc=uv-0.5; float vig=1.0-dot(cc,cc)*1.1;
  diffuseColor.rgb=diffuseColor.rgb*sl*fl*vig*(1.0+band); }`);
    };
    m.customProgramCacheKey = () => 'screenlive'; return m;
  }
  function glowMat(col) { const k = 'glow|' + col; return CACHE[k] || (CACHE[k] = new T.MeshBasicMaterial({ map: softTex(), color: new T.Color(col).multiplyScalar(0.55), transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); }
  function keysMat() {
    if (CACHE.keys) return CACHE.keys; const c = cv(256, 80), g = c.getContext('2d'); g.fillStyle = '#0d0f10'; g.fillRect(0, 0, 256, 80);
    const rows = [14, 14, 13, 12, 7]; rows.forEach((n, r) => { const kw = 256 / 15.2, x0 = r === 4 ? 40 : 4 + r * 3; for (let i = 0; i < n; i++) { const x = r === 4 ? x0 + (i === 3 ? 0 : i < 3 ? i * kw : (i + 3) * kw * 0.9) : x0 + i * kw, w = r === 4 && i === 3 ? kw * 6 : kw - 2; g.fillStyle = '#2a2e31'; g.fillRect(x, 4 + r * 15, w, 12); g.fillStyle = '#3d4348'; g.fillRect(x, 4 + r * 15, w, 3); } });
    return CACHE.keys = new T.MeshStandardMaterial({ map: tex(c, { clamp: true }), roughness: 0.65, metalness: 0.1 });
  }
  /* the sky seen through any window: stars of every magnitude, a faint band of the galaxy, Alpha Centauri, and Proxima ahead */
  function skyTex() {
    if (TEXC.sky) return TEXC.sky; const W = 2048, H = 1024, c = cv(W, H), g = c.getContext('2d'); g.fillStyle = '#02030a'; g.fillRect(0, 0, W, H);
    const R = rng(77);
    const band = g.createLinearGradient(0, H * 0.25, W, H * 0.75); band.addColorStop(0, 'rgba(60,70,110,0)'); band.addColorStop(0.5, 'rgba(70,80,120,0.2)'); band.addColorStop(1, 'rgba(60,70,110,0)'); g.fillStyle = band; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { const x = R() * W, y = R() * H, m = Math.pow(R(), 5), r = 0.4 + m * 2.2, a = 0.25 + m * 0.75, w = R(); g.fillStyle = 'rgba(' + (200 + 55 * w | 0) + ',' + (210 + 30 * w | 0) + ',' + (255 - 70 * w | 0) + ',' + a + ')'; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    for (let i = 0; i < 24; i++) { const x = R() * W, y = R() * H; const rg = g.createRadialGradient(x, y, 0, x, y, 7); rg.addColorStop(0, 'rgba(255,245,230,0.7)'); rg.addColorStop(1, 'rgba(255,245,230,0)'); g.fillStyle = rg; g.fillRect(x - 7, y - 7, 14, 14); }
    // Alpha Centauri A and B, far behind
    for (const [x, y, r, col] of [[1500, 330, 5, '255,244,214'], [1516, 338, 3.5, '255,200,140']]) { const rg = g.createRadialGradient(x, y, 0, x, y, r * 9); rg.addColorStop(0, 'rgba(' + col + ',0.95)'); rg.addColorStop(0.2, 'rgba(' + col + ',0.35)'); rg.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = rg; g.fillRect(x - r * 9, y - r * 9, r * 18, r * 18); }
    // Proxima: a small red-orange disc with a soft halo, ahead (centre of the picture)
    const px = W * 0.5, py = H * 0.5, halo = g.createRadialGradient(px, py, 0, px, py, 150); halo.addColorStop(0, 'rgba(255,120,60,0.55)'); halo.addColorStop(0.1, 'rgba(255,90,40,0.28)'); halo.addColorStop(0.4, 'rgba(180,50,20,0.08)'); halo.addColorStop(1, 'rgba(120,30,10,0)'); g.fillStyle = halo; g.fillRect(px - 150, py - 150, 300, 300);
    const disc = g.createRadialGradient(px, py, 0, px, py, 13); disc.addColorStop(0, 'rgba(255,230,190,1)'); disc.addColorStop(0.55, 'rgba(255,150,80,1)'); disc.addColorStop(1, 'rgba(230,80,30,0)'); g.fillStyle = disc; g.beginPath(); g.arc(px, py, 13, 0, 6.3); g.fill();
    return TEXC.sky = tex(c, { clamp: true });
  }
  /* a leaf card for the garden: a drawn leaf with veins on a transparent ground */
  function leafTex(kind) {
    const key = 'leaf' + kind; if (TEXC[key]) return TEXC[key]; const c = cv(256, 512), g = c.getContext('2d'); const R = rng(41 + kind);
    for (let k = 0; k < 5; k++) {
      const ang = (k - 2) * 0.32, x0 = 128, y0 = 500;
      g.save(); g.translate(x0, y0); g.rotate(ang); const len = 330 + R() * 90;
      const gr = g.createLinearGradient(0, 0, 0, -len); gr.addColorStop(0, '#2e5a24'); gr.addColorStop(0.6, '#4f8a38'); gr.addColorStop(1, '#8fbe58');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-46, -len * 0.3, -40, -len * 0.75, 0, -len); g.bezierCurveTo(40, -len * 0.75, 46, -len * 0.3, 0, 0); g.fill();
      g.strokeStyle = 'rgba(210,235,160,0.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.95); g.stroke(); g.lineWidth = 1.5; for (let v = 1; v < 7; v++) { g.beginPath(); g.moveTo(0, -len * v / 7.5); g.lineTo(-30 * (1 - v / 9), -len * (v + 0.8) / 7.5); g.moveTo(0, -len * v / 7.5); g.lineTo(30 * (1 - v / 9), -len * (v + 0.8) / 7.5); g.stroke(); }
      g.restore();
    }
    // session 15 (garden shimmer): the blade edge was a one-pixel step in alpha, so with the 0.45 alpha test an edge jumped a whole texel as the camera moved 0.3 pixel. A 3 px blur of the finished card gives the
    // alpha a ramp about 8 px wide: the cut line then moves smoothly with the view instead of popping (colour is blurred with it: the card is 2 d, the blades are drawn on nothing)
    const c2 = cv(256, 512), g2 = c2.getContext('2d'); g2.filter = 'blur(3px)'; g2.drawImage(c, 0, 0); g2.filter = 'none';
    return TEXC[key] = tex(c2, { clamp: true });
  }
  /* a soft round sprite for dust, steam and light spill */
  function softTex() { if (TEXC.soft) return TEXC.soft; const c = cv(64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.4, 'rgba(255,255,255,0.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return TEXC.soft = tex(c, { clamp: true }); }
  /* a name plate or a paper card for the council */
  function plateTex(lines, o) {
    o = o || {}; const key = 'pl|' + lines.join('|') + (o.paper ? 'p' : ''); if (TEXC[key]) return TEXC[key];
    const c = cv(512, 192), g = c.getContext('2d');
    g.fillStyle = o.paper ? '#d9dce6' : '#1d2021'; g.fillRect(0, 0, 512, 192); g.strokeStyle = o.paper ? '#10121c' : '#4a5578'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 180);
    g.fillStyle = o.paper ? '#10121c' : '#e6ebf5'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 62px "Source Serif Pro", "Arial Narrow", sans-serif'; g.fillText(lines[0], 256, 74);
    if (lines[1]) { g.font = '700 32px "Source Sans Pro", "Arial Narrow", sans-serif'; g.fillStyle = o.paper ? '#474d63' : '#ff8a3c'; g.fillText(lines[1], 256, 142); }
    return TEXC[key] = tex(c, { clamp: true });
  }
  /* a card on the table: title, effect, a stake line */
  function cardTex(title, line, stake, o) {
    o = o || {}; const key = 'cd|' + title + line + stake + (o.col || ''); if (TEXC[key]) return TEXC[key];
    const c = cv(256, 380), g = c.getContext('2d'); g.fillStyle = '#d9dce6'; g.fillRect(0, 0, 256, 380);
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.02 + hash(i) * 0.04) + ')'; g.fillRect(hash(i * 3) * 256, hash(i * 7) * 380, 1 + hash(i * 5) * 5, 1); }
    g.fillStyle = o.col || '#10121c'; g.fillRect(0, 0, 256, 56); g.fillStyle = '#d9dce6'; g.font = '800 30px "Source Serif Pro", "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(String(title).toUpperCase().slice(0, 17), 14, 30);
    g.fillStyle = '#10121c'; g.font = '500 21px "Source Sans Pro", "Arial Narrow", sans-serif'; g.textBaseline = 'top';
    wrap(g, line, 14, 74, 228, 25, 6); g.fillStyle = '#8a2f48'; g.font = '700 21px "Source Sans Pro", "Arial Narrow", sans-serif'; wrap(g, stake, 14, 262, 228, 25, 3);
    g.strokeStyle = '#10121c'; g.lineWidth = 3; g.strokeRect(4, 4, 248, 372);
    return TEXC[key] = tex(c, { clamp: true });
  }
  function wrap(g, text, x, y, w, lh, max) { const words = String(text || '').split(' '); let line = '', n = 0; for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); n++; line = wd; if (n >= max) return; } else line = t; } if (line) g.fillText(line, x, y + n * lh); }

  root.PassageKit = { get failed() { return K_FAILED || []; }, setup, load, surface, standard, plate, wood, cloth, rock, solid, emit, boxUV, planeUV, signTex, stencilTex, screenTex, liveScreenMat, tickScreens, glowMat, keysMat, uTs, skyTex, leafTex, softTex, plateTex, cardTex, tex, cv, rng, hash, PALETTE, CACHE, get T() { return T; } };
})(window);
