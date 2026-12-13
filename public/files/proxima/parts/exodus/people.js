/* PROXIMA I: EXODUS. Portraits of real people for dossiers, negotiations and the roster: Microsoft Rocketbox avatars (MIT, assets/LICENSES.md),
   loaded as in ref/assets.js, posed with their arms down and lit for a head-and-shoulders picture. One small WebGL renderer draws them all,
   one at a time; a picture is cached by person and framing. Until the model arrives a drawn tag is shown (never a wrong face). */
(function (root) {
  'use strict';
  const NO_OPACITY = 'm11 m12 m13 m14 m15 m16 m17 m18 m19 m20 m21 mb4 cf1 cf2 cm1 cm2'.split(' ');
  const DETAILED = ['f01', 'f03', 'f05', 'f07', 'm01', 'm03', 'm05', 'm07'];
  const BASE = '../../assets/people/';
  const P = { ready: false, failed: false, cache: new Map(), models: new Map(), turn: Promise.resolve(), T: null, pending: 0, onArrive: [] };
  let T, FBXLoader, SkeletonUtils, renderer, scene, cam, lights;

  async function init() {
    if (P.initP) return P.initP;
    P.initP = (async () => {
      try {
        const lib = await root.Gfx.ready(); T = lib.T; P.T = T;
        const m = await Promise.all([import('three/addons/loaders/FBXLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
        FBXLoader = m[0].FBXLoader; SkeletonUtils = m[1];
        const cv = document.createElement('canvas'); cv.width = 360; cv.height = 440;
        renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.setSize(360, 440, false); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = T.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
        scene = new T.Scene(); cam = new T.PerspectiveCamera(22, 360 / 440, 0.1, 20);
        const key = new T.DirectionalLight(0xffe2c0, 3.0); key.position.set(-1.2, 1.1, 1.6); const fill = new T.DirectionalLight(0x8fb0d8, 0.8); fill.position.set(1.6, 0.3, 1.0); const rim = new T.DirectionalLight(0xffc890, 2.2); rim.position.set(0.8, 1.2, -1.6);
        scene.add(key, fill, rim, new T.HemisphereLight(0xc8d4e0, 0x403028, 0.55)); lights = [key, fill, rim];
        P.ready = true; return true;
      } catch (e) { console.warn('portraits unavailable', e); P.failed = true; return false; }
    })();
    return P.initP;
  }
  const tex = (url, colour) => new Promise((ok) => new T.TextureLoader().load(url, (t) => { if (colour) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; ok(t); }, undefined, () => ok(null)));

  async function loadModel(id) {
    if (P.models.has(id)) return P.models.get(id);
    const job = (async () => {
      await init(); if (!P.ready) return null;
      const names = ['head', 'body'].concat(DETAILED.includes(id) ? ['head_n', 'body_n'] : []).concat(NO_OPACITY.includes(id) ? [] : ['opacity']);
      const maps = {}; await Promise.all(names.map(async (n) => { maps[n] = await tex(BASE + id + '_' + n + (n === 'opacity' ? '.png' : '.jpg'), !n.endsWith('_n')); }));
      const bytes = await fetch(BASE + id + '.fbx').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
      const mgr = new T.LoadingManager(); mgr.setURLModifier((u) => (/\.(tga|png|jpe?g|bmp|tif)$/i.test(u) && !u.startsWith('data:') ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : u)); mgr.addHandler(/\.tga$/i, new T.TextureLoader(mgr));
      const model = new FBXLoader(mgr).parse(bytes, BASE);
      const junk = []; model.traverse((o) => { if (o.isLight || o.isCamera) junk.push(o); o.name = o.name.replace(/^Bip02/, 'Bip01'); }); for (const o of junk) o.removeFromParent();
      const made = {
        head: new T.MeshPhysicalMaterial({ map: maps.head, normalMap: maps.head_n || null, roughness: 0.62, sheen: 0.3, sheenColor: new T.Color('#b8604a') }),
        body: new T.MeshStandardMaterial({ map: maps.body, normalMap: maps.body_n || null, roughness: 0.85 }),
        opacity: new T.MeshStandardMaterial({ map: maps.opacity || null, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.6 })
      };
      model.traverse((n) => { if (!n.isMesh) return; const pick = (m) => (/head/i.test(m.name) ? made.head : /opacity/i.test(m.name) ? made.opacity : made.body); n.material = Array.isArray(n.material) ? n.material.map(pick) : pick(n.material); n.frustumCulled = false; });
      armsDown(model);
      return model;
    })().catch((e) => { console.warn('person ' + id + ' unreadable', e); return null; });
    P.models.set(id, job); return job;
  }
  function aim(bone, child, dir) {
    if (!bone || !child) return; bone.updateWorldMatrix(true, true);
    const a = bone.getWorldPosition(new T.Vector3()), b = child.getWorldPosition(new T.Vector3());
    const turn = new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(), dir.normalize()), world = bone.getWorldQuaternion(new T.Quaternion()), parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(world)); bone.updateWorldMatrix(false, true);
  }
  function armsDown(model) {
    const B = (n) => model.getObjectByName('Bip01_' + n); model.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const hand = B(side + '_Hand'); if (!hand) continue; const sx = hand.getWorldPosition(new T.Vector3()).x > 0 ? 1 : -1;
      aim(B(side + '_UpperArm'), B(side + '_Forearm'), new T.Vector3(sx * 0.07, -1, 0.02)); aim(B(side + '_Forearm'), hand, new T.Vector3(-sx * 0.04, -1, 0.1));
    }
  }

  /* the bare person on a transparent ground: {frame:'bust'|'head'|'wide', turn: radians} */
  function shoot(id, opt) {
    opt = opt || {}; const key = id + '|' + (opt.frame || 'bust') + '|' + (opt.turn || 0) + '|' + (opt.tint || '');
    if (P.cache.has(key)) return P.cache.get(key);
    const job = P.turn = P.turn.catch(() => {}).then(async () => {
      const src = await loadModel(id); if (!src) return null;
      const model = SkeletonUtils.clone(src); model.scale.setScalar(0.01); model.rotation.y = opt.turn || 0.0;
      scene.add(model); model.updateMatrixWorld(true);
      const head = model.getObjectByName('Bip01_Head'); const hp = head ? head.getWorldPosition(new T.Vector3()) : new T.Vector3(0, 1.65, 0);
      const frame = opt.frame || 'bust', h = frame === 'head' ? 0.34 : frame === 'wide' ? 1.1 : 0.62, dist = h / 2 / Math.tan(11 * Math.PI / 180);
      const aimY = hp.y - (frame === 'head' ? 0.01 : frame === 'wide' ? 0.45 : 0.14);
      cam.position.set(0.05, aimY + 0.04, dist); cam.lookAt(0, aimY, 0);
      if (opt.tint) { lights[0].color.set(opt.tint); }
      renderer.render(scene, cam);
      const out = document.createElement('canvas'); out.width = 360; out.height = 440; out.getContext('2d').drawImage(renderer.domElement, 0, 0);
      scene.remove(model); lights[0].color.set(0xffe2c0);
      return out;
    }).catch((e) => { console.warn(e); return null; });
    P.cache.set(key, job); return job;
  }

  /* ---------- pictures: a person in front of a scene painted by code ---------- */
  function noise(g, w, h, a) { const n = 200, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); const d = x.createImageData(n, n); let s = 11; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = 128 + ((s / 2147483647) - 0.5) * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = a; g.fillStyle = g.createPattern(c, 'repeat'); g.fillRect(0, 0, w, h); g.restore(); }
  function region(g, img, lat, lon, w, h, dark) {   // a window onto the photo of the real region, soft and cold
    if (!img) { g.fillStyle = '#16222c'; g.fillRect(0, 0, w, h); return; }
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, cw = iw * 26 / 360, ch = cw * h / w;
    let sx = (lon + 180) / 360 * iw - cw / 2, sy = (90 - lat) / 180 * ih - ch / 2; sy = Math.max(0, Math.min(ih - ch, sy)); sx = ((sx % iw) + iw) % iw;
    g.save(); g.filter = 'blur(2px) saturate(0.55) brightness(' + dark + ')'; g.drawImage(img, sx, sy, Math.min(cw, iw - sx), ch, 0, 0, w * Math.min(1, (iw - sx) / cw), h); if (iw - sx < cw) g.drawImage(img, 0, sy, cw - (iw - sx), ch, w * (iw - sx) / cw, 0, w * (1 - (iw - sx) / cw), h); g.restore();
  }
  const PAINT = {
    hall(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.62); g.fillStyle = 'rgba(10,12,14,0.74)'; for (let i = 0; i < 4; i++) g.fillRect(w * (0.1 + i * 0.25), 0, w * 0.035, h); g.fillRect(0, h * 0.18, w, h * 0.03); g.fillStyle = '#0c0d0e'; g.fillRect(0, h * 0.82, w, h * 0.18); },
    council(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.45); g.fillStyle = '#16100c'; g.fillRect(0, 0, w, h * 0.5); const lg = g.createRadialGradient(w * 0.7, h * 0.12, 4, w * 0.7, h * 0.12, w * 0.7); lg.addColorStop(0, 'rgba(255,196,120,0.55)'); lg.addColorStop(1, 'rgba(255,196,120,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); g.fillStyle = '#26190f'; g.beginPath(); g.moveTo(0, h * 0.7); g.lineTo(w, h * 0.64); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#0a0806'; for (const x of [0.12, 0.88]) { g.beginPath(); g.arc(w * x, h * 0.6, h * 0.1, 0, 6.2832); g.fill(); g.fillRect(w * x - h * 0.13, h * 0.66, h * 0.26, h * 0.34); } },
    square(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.85); g.fillStyle = 'rgba(8,10,12,0.5)'; g.fillRect(0, h * 0.5, w, h * 0.5); g.fillStyle = 'rgba(8,10,12,0.9)'; let s = 5; for (let i = 0; i < 70; i++) { s = (s * 16807) % 2147483647; const x = (s / 2147483647) * w; s = (s * 16807) % 2147483647; const y = h * (0.55 + 0.4 * s / 2147483647); g.beginPath(); g.arc(x, y - 7, 3.4, 0, 6.2832); g.fill(); g.fillRect(x - 3, y - 4, 6, 14); } g.fillStyle = 'rgba(8,10,12,0.8)'; g.fillRect(w * 0.76, 0, w * 0.03, h * 0.7); },
    lab(g, w, h, img, o) { g.fillStyle = '#0e1417'; g.fillRect(0, 0, w, h); const sg = g.createLinearGradient(0, 0, 0, h); sg.addColorStop(0, 'rgba(90,150,170,0.35)'); sg.addColorStop(1, 'rgba(90,150,170,0.02)'); g.fillStyle = sg; g.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { const x = w * (0.04 + i * 0.32); g.fillStyle = '#05080a'; g.fillRect(x, h * 0.2, w * 0.27, h * 0.38); g.fillStyle = 'rgba(120,200,220,0.55)'; for (let j = 0; j < 9; j++) g.fillRect(x + 8, h * 0.22 + j * 11, w * (0.05 + ((i * 7 + j * 13) % 10) * 0.016), 3); } g.fillStyle = '#080a0b'; g.fillRect(0, h * 0.84, w, h * 0.16); },
    glass(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.8); g.fillStyle = 'rgba(12,16,20,0.78)'; for (let i = 0; i < 9; i++) { const bh = h * (0.3 + ((i * 53) % 40) / 100); g.fillRect(w * i * 0.115, h - bh, w * 0.09, bh); } g.strokeStyle = 'rgba(10,12,14,0.9)'; g.lineWidth = 6; g.strokeRect(w * 0.04, h * 0.05, w * 0.92, h * 0.9); g.fillStyle = 'rgba(8,10,12,0.9)'; g.fillRect(w * 0.5 - 3, 0, 6, h); },
    temple(g, w, h, img, o) { g.fillStyle = '#1a1511'; g.fillRect(0, 0, w, h); const lg = g.createRadialGradient(w * 0.5, h * 0.35, 5, w * 0.5, h * 0.35, w * 0.6); lg.addColorStop(0, 'rgba(255,190,110,0.6)'); lg.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); g.fillStyle = '#0a0806'; for (const x of [0.02, 0.36, 0.7]) { g.fillRect(w * x, h * 0.3, w * 0.07, h * 0.7); g.fillRect(w * (x + 0.27), h * 0.3, w * 0.07, h * 0.7); g.beginPath(); g.moveTo(w * x, h * 0.3); g.quadraticCurveTo(w * (x + 0.17), h * 0.02, w * (x + 0.34), h * 0.3); g.lineTo(w * (x + 0.27), h * 0.3); g.quadraticCurveTo(w * (x + 0.17), h * 0.1, w * (x + 0.07), h * 0.3); g.fill(); } },
    office(g, w, h, img, o) { g.fillStyle = '#16191b'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f2326'; g.fillRect(0, 0, w * 0.5, h); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(210,205,180,0.5)'; g.fillRect(w * (0.56 + (i % 2) * 0.2), h * (0.1 + i * 0.14), w * 0.16, h * 0.1); } g.fillStyle = '#080a0b'; g.fillRect(0, h * 0.8, w, h * 0.2); const lg = g.createRadialGradient(w * 0.3, 0, 4, w * 0.3, 0, h); lg.addColorStop(0, 'rgba(255,230,170,0.35)'); lg.addColorStop(1, 'rgba(255,230,170,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); },
    yardgate(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.6); g.fillStyle = 'rgba(10,12,14,0.86)'; g.fillRect(w * 0.72, h * 0.12, w * 0.025, h * 0.7); g.fillRect(w * 0.82, h * 0.2, w * 0.02, h * 0.6); g.fillRect(w * 0.68, h * 0.2, w * 0.2, h * 0.02); for (let i = 0; i < 8; i++) g.fillRect(w * (0.02 + i * 0.045), h * 0.52, 3, h * 0.5); g.fillRect(0, h * 0.52, w * 0.36, 3); g.fillStyle = 'rgba(255,170,60,0.7)'; g.beginPath(); g.arc(w * 0.74, h * 0.16, 4, 0, 6.2832); g.fill(); },
    port(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.75); g.fillStyle = 'rgba(10,12,14,0.88)'; for (const x of [0.62, 0.84]) { g.fillRect(w * x, h * 0.15, w * 0.02, h * 0.7); g.fillRect(w * (x - 0.1), h * 0.2, w * 0.2, h * 0.025); g.fillRect(w * (x - 0.1), h * 0.2, 3, h * 0.2); } g.fillStyle = '#0b0c0d'; g.fillRect(0, h * 0.78, w, h * 0.22); let s = 3; for (let i = 0; i < 6; i++) { s = (s * 16807) % 2147483647; g.fillStyle = ['#3a2420', '#243238', '#3a3320'][i % 3]; g.fillRect(w * (0.02 + i * 0.1), h * 0.7, w * 0.09, h * 0.1); } },
    camp(g, w, h, img, o) { region(g, img, o.lat, o.lon, w, h, 0.55); g.fillStyle = 'rgba(10,12,14,0.8)'; for (let i = 0; i < 9; i++) { const x = w * (0.02 + i * 0.12), y = h * (0.62 + (i % 3) * 0.05); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.05, y - h * 0.1); g.lineTo(x + w * 0.1, y); g.fill(); } g.fillStyle = 'rgba(255,170,60,0.5)'; g.beginPath(); g.arc(w * 0.3, h * 0.66, 3, 0, 6.2832); g.fill(); g.fillRect(0, h * 0.78, w, h * 0.22); }
  };

  /* ---------- P3-12: one hero picture per bloc. A dusk sky in the bloc's colour and a silhouette of what that place is known for, painted in three depths; the
     person stands in front of it, and the theme of the talk (hall, council, square...) only changes the foreground frame. Drawn by code, from the bloc id and hue. ---------- */
  const HERO = (function () {
    const ink = (h, l) => 'hsl(' + h + ',22%,' + l + '%)';
    const rect = (g, x, y, w, h) => g.fillRect(x, y, w, h);
    const tri = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x, y - h); g.lineTo(x + w / 2, y); g.fill(); };
    const dome = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill(); };
    const onion = (g, x, y, r) => { g.beginPath(); g.moveTo(x - r * 0.55, y); g.bezierCurveTo(x - r * 1.35, y - r * 0.7, x - r * 0.3, y - r * 1.5, x, y - r * 2.1); g.bezierCurveTo(x + r * 0.3, y - r * 1.5, x + r * 1.35, y - r * 0.7, x + r * 0.55, y); g.fill(); rect(g, x - 1, y - r * 2.6, 2, r * 0.6); };
    const minaret = (g, x, y, h, w) => { rect(g, x - w / 2, y - h, w, h); tri(g, x, y - h, w * 1.7, w * 3); rect(g, x - w * 0.9, y - h * 0.62, w * 1.8, w * 0.45); };
    const tower = (g, x, y, w, h) => { rect(g, x - w / 2, y - h, w, h); };
    const mount = (g, y, amp, seed, w, steep) => { g.beginPath(); g.moveTo(0, y + amp); let s = seed; for (let x = 0; x <= w + 20; x += 14) { s = (s * 16807) % 2147483647; const r = s / 2147483647; g.lineTo(x, y - amp * (0.25 + 0.75 * Math.abs(Math.sin(x / (steep || 60) + seed))) * (0.7 + 0.3 * r)); } g.lineTo(w, y + amp); g.closePath(); g.fill(); };
    const dune = (g, y, w, k) => { g.beginPath(); g.moveTo(0, y + 40); for (let x = 0; x <= w; x += 8) g.lineTo(x, y - 14 * Math.sin(x / (50 * k) + k) - 8 * Math.sin(x / (21 * k))); g.lineTo(w, y + 40); g.fill(); };
    const pine = (g, x, y, h) => { for (let i = 0; i < 4; i++) tri(g, x, y - i * h * 0.2, h * (0.42 - i * 0.07), h * 0.34); rect(g, x - 1, y, 2, h * 0.08); };
    const palm = (g, x, y, h) => { g.strokeStyle = g.fillStyle; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * 0.1, y - h * 0.5, x + h * 0.02, y - h); g.stroke(); g.lineWidth = 1.6; for (let a = -2; a <= 2; a++) { g.beginPath(); g.moveTo(x + h * 0.02, y - h); g.quadraticCurveTo(x + h * 0.02 + a * 9, y - h - 8, x + h * 0.02 + a * 16, y - h + 7 + Math.abs(a) * 2); g.stroke(); } };
    const acacia = (g, x, y, h) => { rect(g, x - 1.5, y - h, 3, h); g.beginPath(); g.ellipse(x, y - h, h * 0.7, h * 0.16, 0, 0, 6.2832); g.fill(); };
    const skyline = (g, w, y, seed, hmax, wmin, wmax) => { let s = seed, x = -10; while (x < w + 10) { s = (s * 16807) % 2147483647; const bw = wmin + (s % 1000) / 1000 * (wmax - wmin); s = (s * 16807) % 2147483647; const bh = hmax * (0.25 + 0.75 * Math.pow((s % 1000) / 1000, 1.6)); rect(g, x, y - bh, bw, bh); x += bw + 1; } };
    const stepPyr = (g, x, y, w, n) => { for (let i = 0; i < n; i++) rect(g, x - w / 2 + i * (w / 2 / n), y - (i + 1) * (w * 0.5 / n), w - i * (w / n), w * 0.5 / n + 0.5); };
    const sails = (g, x, y, r) => { for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + i * r * 0.9, y); g.quadraticCurveTo(x + i * r * 0.9 - r * 0.2, y - r * (1.5 - i * 0.2), x + i * r * 0.9 + r * 1.1, y - r * (0.5 - i * 0.05)); g.lineTo(x + i * r * 0.9 + r * 1.1, y); g.fill(); } };
    const pagoda = (g, x, y, w, n) => { for (let i = 0; i < n; i++) { const ww = w * (1 - i * 0.16), yy = y - i * w * 0.3; rect(g, x - ww * 0.36, yy - w * 0.22, ww * 0.72, w * 0.22); g.beginPath(); g.moveTo(x - ww * 0.6, yy - w * 0.2); g.quadraticCurveTo(x, yy - w * 0.28, x + ww * 0.6, yy - w * 0.2); g.lineTo(x + ww * 0.5, yy - w * 0.28); g.lineTo(x, yy - w * 0.36); g.lineTo(x - ww * 0.5, yy - w * 0.28); g.fill(); } rect(g, x - 1, y - n * w * 0.3 - w * 0.5, 2, w * 0.3); };
    const lattice = (g, x, y, h, w) => { g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x - w * 0.1, y - h * 0.45, x - 2, y - h); g.lineTo(x + 2, y - h); g.quadraticCurveTo(x + w * 0.1, y - h * 0.45, x + w / 2, y); g.lineTo(x + w * 0.3, y); g.quadraticCurveTo(x, y - h * 0.38, x - w * 0.3, y); g.fill(); rect(g, x - w * 0.3, y - h * 0.3, w * 0.6, 3); rect(g, x - w * 0.18, y - h * 0.6, w * 0.36, 2.4); };
    const volcano = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w * 0.07, y - h); g.lineTo(x + w * 0.07, y - h); g.lineTo(x + w / 2, y); g.fill(); };
    const SKY = { weu: [215, 28, 330], nor: [195, 190, 150], eeu: [238, 25, 200], rus: [350, 20, 40], usa: [220, 28, 12], can: [200, 205, 120], mex: [20, 45, 330], and: [24, 330, 12], bra: [150, 200, 50], scn: [210, 25, 330], tcs: [28, 330, 8], mea: [32, 12, 340], nafr: [28, 350, 10], waf: [30, 8, 350], caf: [140, 100, 60], eaf: [28, 16, 330], saf: [20, 340, 40], ind: [14, 340, 40], cas: [34, 200, 340], sea: [8, 330, 40], idn: [350, 14, 36], chn: [358, 30, 12], jpk: [350, 270, 20], aus: [24, 200, 330] };
    const SCENE = {
      weu(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 7, h * 0.18, 12, 26); g.fillStyle = ink(hu, 8); lattice(g, w * 0.74, y + 6, h * 0.62, w * 0.17); dome(g, w * 0.38, y, h * 0.07); rect(g, w * 0.37, y - h * 0.1, 3, h * 0.08); },
      nor(g, w, h, y, hu) { g.fillStyle = ink(hu, 18); mount(g, y - 8, h * 0.34, 3, w, 70); g.fillStyle = ink(hu, 9); for (let i = 0; i < 16; i++) pine(g, 18 + i * (w / 15) + ((i * 37) % 11), y + 2, h * (0.16 + ((i * 7) % 5) / 40)); g.fillStyle = 'rgba(10,20,30,.6)'; rect(g, 0, y, w, h); },
      eeu(g, w, h, y, hu) { g.fillStyle = ink(hu, 13); skyline(g, w, y, 11, h * 0.14, 14, 24); g.fillStyle = ink(hu, 8); for (const x of [0.58, 0.66, 0.8]) { rect(g, w * x, y - h * 0.3, w * 0.06, h * 0.3); tri(g, w * (x + 0.03), y - h * 0.3, w * 0.08, h * 0.2); } rect(g, w * 0.54, y - h * 0.16, w * 0.4, h * 0.16); },
      rus(g, w, h, y, hu) { g.fillStyle = ink(hu, 13); skyline(g, w, y, 5, h * 0.12, 16, 34); g.fillStyle = ink(hu, 7); rect(g, w * 0.52, y - h * 0.18, w * 0.38, h * 0.18); onion(g, w * 0.6, y - h * 0.18, 17); onion(g, w * 0.68, y - h * 0.2, 13); onion(g, w * 0.76, y - h * 0.18, 17); onion(g, w * 0.83, y - h * 0.16, 11); },
      usa(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 3, h * 0.55, 18, 34); g.fillStyle = ink(hu, 7); tower(g, w * 0.7, y, 26, h * 0.62); rect(g, w * 0.7 - 2, y - h * 0.74, 4, h * 0.12); tower(g, w * 0.6, y, 20, h * 0.44); dome(g, w * 0.3, y - h * 0.08, h * 0.1); rect(g, w * 0.3 - h * 0.12, y - h * 0.08, h * 0.24, h * 0.08); },
      can(g, w, h, y, hu) { g.fillStyle = ink(hu, 20); mount(g, y - 20, h * 0.46, 9, w, 80); g.fillStyle = ink(hu, 9); for (let i = 0; i < 18; i++) pine(g, 10 + i * (w / 17), y + 2, h * (0.14 + ((i * 5) % 4) / 30)); g.fillStyle = ink(hu, 6); rect(g, w * 0.68 - 2, y - h * 0.6, 4, h * 0.6); g.beginPath(); g.ellipse(w * 0.68, y - h * 0.42, 14, 5, 0, 0, 6.2832); g.fill(); skyline(g, w * 0.4, y, 2, h * 0.14, 12, 20); },
      mex(g, w, h, y, hu) { g.fillStyle = ink(hu, 16); mount(g, y - 10, h * 0.3, 5, w, 90); g.fillStyle = ink(hu, 8); stepPyr(g, w * 0.66, y, w * 0.34, 7); rect(g, w * 0.66 - 14, y - h * 0.28, 28, 10); g.fillStyle = ink(hu, 10); skyline(g, w * 0.4, y, 4, h * 0.14, 14, 22); },
      and(g, w, h, y, hu) { g.fillStyle = ink(hu, 22); mount(g, y - 40, h * 0.5, 2, w, 50); g.fillStyle = ink(hu, 14); mount(g, y - 6, h * 0.3, 8, w, 38); g.fillStyle = ink(hu, 8); for (let i = 0; i < 5; i++) rect(g, w * 0.5 + i * 16, y - 10 - i * 12, 150 - i * 20, 12); for (let i = 0; i < 4; i++) rect(g, w * 0.55 + i * 18, y - 62 - i * 5, 22, 18); },
      bra(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 17, h * 0.34, 14, 26); g.fillStyle = ink(hu, 7); for (const x of [0.45, 0.58]) { g.beginPath(); g.moveTo(w * x, y); g.quadraticCurveTo(w * (x + 0.04), y - h * 0.5, w * (x + 0.1), y); g.lineTo(w * (x + 0.08), y); g.quadraticCurveTo(w * (x + 0.04), y - h * 0.4, w * (x + 0.02), y); g.fill(); } dome(g, w * 0.78, y, h * 0.09); palm(g, w * 0.12, y + 4, h * 0.34); palm(g, w * 0.2, y + 4, h * 0.25); },
      scn(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 23, h * 0.22, 16, 28); g.fillStyle = ink(hu, 7); rect(g, w * 0.66 - 5, y - h * 0.5, 10, h * 0.5); tri(g, w * 0.66, y - h * 0.5, 14, 32); g.fillStyle = ink(hu, 10); rect(g, 0, y, w, h); },
      tcs(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 9, h * 0.15, 14, 26); g.fillStyle = ink(hu, 7); dome(g, w * 0.55, y - h * 0.1, h * 0.17); rect(g, w * 0.55 - h * 0.17, y - h * 0.1, h * 0.34, h * 0.1); for (const x of [0.4, 0.7]) minaret(g, w * x, y, h * 0.5, 9); dome(g, w * 0.47, y - h * 0.04, h * 0.07); },
      mea(g, w, h, y, hu) { g.fillStyle = ink(hu, 18); dune(g, y + 4, w, 1.3); g.fillStyle = ink(hu, 9); tower(g, w * 0.62, y, 16, h * 0.62); tower(g, w * 0.7, y, 12, h * 0.42); g.beginPath(); g.moveTo(w * 0.52, y); g.lineTo(w * 0.585, y - h * 0.48); g.lineTo(w * 0.585, y); g.fill(); skyline(g, w * 0.46, y, 6, h * 0.22, 12, 20); minaret(g, w * 0.84, y, h * 0.3, 7); },
      nafr(g, w, h, y, hu) { g.fillStyle = ink(hu, 19); dune(g, y - 2, w, 1.6); g.fillStyle = ink(hu, 9); for (let i = 0; i < 3; i++) { const x = w * (0.52 + i * 0.12); rect(g, x, y - h * 0.18, w * 0.09, h * 0.18); g.beginPath(); g.arc(x + w * 0.045, y - h * 0.18, w * 0.045, Math.PI, 0); g.fill(); } minaret(g, w * 0.4, y, h * 0.4, 8); palm(g, w * 0.14, y + 2, h * 0.3); palm(g, w * 0.9, y + 2, h * 0.26); },
      waf(g, w, h, y, hu) { g.fillStyle = ink(hu, 13); skyline(g, w, y, 31, h * 0.26, 12, 24); g.fillStyle = ink(hu, 7); rect(g, w * 0.66 - 4, y - h * 0.34, 8, h * 0.34); g.beginPath(); g.ellipse(w * 0.66, y - h * 0.34, w * 0.1, h * 0.07, 0, 0, 6.2832); g.fill(); palm(g, w * 0.16, y + 3, h * 0.32); palm(g, w * 0.24, y + 3, h * 0.24); },
      caf(g, w, h, y, hu) { g.fillStyle = ink(hu, 10); for (let i = 0; i < 26; i++) { const x = i * (w / 24) - 6, r = h * (0.12 + ((i * 11) % 7) / 36); g.beginPath(); g.arc(x, y - r * 0.3, r, 0, 6.2832); g.fill(); } g.fillStyle = ink(hu, 6); for (let i = 0; i < 5; i++) palm(g, w * (0.1 + i * 0.2), y + 5, h * (0.3 + (i % 2) * 0.1)); g.fillStyle = 'hsla(' + hu + ',50%,40%,.5)'; rect(g, 0, y + 6, w, h); },
      eaf(g, w, h, y, hu) { g.fillStyle = ink(hu, 20); mount(g, y - 6, h * 0.12, 4, w, 120); g.fillStyle = ink(hu, 16); volcano(g, w * 0.28, y, w * 0.55, h * 0.36); g.fillStyle = ink(hu, 7); acacia(g, w * 0.72, y + 3, h * 0.22); acacia(g, w * 0.86, y + 3, h * 0.17); acacia(g, w * 0.6, y + 3, h * 0.12); skyline(g, w * 0.3, y, 14, h * 0.18, 10, 18); },
      saf(g, w, h, y, hu) { g.fillStyle = ink(hu, 17); g.beginPath(); g.moveTo(0, y); g.lineTo(0, y - h * 0.22); g.lineTo(w * 0.42, y - h * 0.26); g.lineTo(w * 0.48, y - h * 0.3); g.lineTo(w * 0.78, y - h * 0.3); g.lineTo(w * 0.84, y - h * 0.22); g.lineTo(w, y - h * 0.18); g.lineTo(w, y); g.fill(); g.fillStyle = ink(hu, 8); skyline(g, w * 0.55, y, 8, h * 0.3, 12, 22); for (const x of [0.66, 0.78, 0.9]) { rect(g, w * x, y - h * 0.3, 3, h * 0.3); g.beginPath(); g.arc(w * x + 1, y - h * 0.3, 9, 0, 6.2832); g.stroke(); g.fill(); } },
      ind(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 19, h * 0.2, 14, 26); g.fillStyle = ink(hu, 7); dome(g, w * 0.6, y - h * 0.1, h * 0.19); rect(g, w * 0.6 - h * 0.19, y - h * 0.1, h * 0.38, h * 0.1); for (const dx of [-0.3, 0.3]) minaret(g, w * 0.6 + h * dx, y, h * 0.34, 6); for (let i = 0; i < 6; i++) rect(g, w * 0.2 + i * 6, y - 12 - i * 11, 90 - i * 12, 11); tri(g, w * 0.26, y - 78, 12, 18); },
      cas(g, w, h, y, hu) { g.fillStyle = ink(hu, 23); mount(g, y - 30, h * 0.46, 6, w, 55); g.fillStyle = ink(hu, 9); for (const x of [0.4, 0.62, 0.78]) { rect(g, w * x, y - h * 0.34, w * 0.1, h * 0.34); g.beginPath(); g.arc(w * (x + 0.05), y - h * 0.34, w * 0.05, Math.PI, 0); g.fill(); } for (const x of [0.37, 0.89]) minaret(g, w * x, y, h * 0.4, 8); dune(g, y + 6, w, 0.9); },
      sea(g, w, h, y, hu) { g.fillStyle = ink(hu, 14); skyline(g, w, y, 29, h * 0.24, 12, 24); g.fillStyle = ink(hu, 7); for (const [x, k] of [[0.6, 1], [0.7, 0.72], [0.5, 0.6]]) { g.beginPath(); g.moveTo(w * x - 16 * k, y); g.quadraticCurveTo(w * x - 8 * k, y - h * 0.3 * k, w * x, y - h * 0.58 * k); g.quadraticCurveTo(w * x + 8 * k, y - h * 0.3 * k, w * x + 16 * k, y); g.fill(); rect(g, w * x - 1, y - h * 0.66 * k, 2, h * 0.1 * k); } palm(g, w * 0.14, y + 3, h * 0.3); },
      idn(g, w, h, y, hu) { g.fillStyle = ink(hu, 18); volcano(g, w * 0.3, y, w * 0.6, h * 0.55); g.fillStyle = ink(hu, 10); g.beginPath(); g.ellipse(w * 0.3, y - h * 0.55, 18, 6, 0, 0, 6.2832); g.fill(); g.fillStyle = ink(hu, 7); skyline(g, w * 0.6, y, 4, h * 0.2, 12, 20); pagoda(g, w * 0.78, y, 70, 3); palm(g, w * 0.92, y + 3, h * 0.3); g.fillStyle = 'hsla(' + hu + ',50%,30%,.5)'; rect(g, 0, y + 6, w, h); },
      chn(g, w, h, y, hu) { g.fillStyle = ink(hu, 15); skyline(g, w, y, 27, h * 0.5, 16, 30); g.fillStyle = ink(hu, 7); pagoda(g, w * 0.34, y, 84, 4); tower(g, w * 0.7, y, 20, h * 0.58); g.beginPath(); g.ellipse(w * 0.7, y - h * 0.4, 20, 6, 0, 0, 6.2832); g.fill(); rect(g, w * 0.7 - 1.5, y - h * 0.72, 3, h * 0.14); },
      jpk(g, w, h, y, hu) { g.fillStyle = ink(hu, 22); volcano(g, w * 0.78, y, w * 0.5, h * 0.4); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(w * 0.78 - 26, y - h * 0.3); g.lineTo(w * 0.78 - 8, y - h * 0.4); g.lineTo(w * 0.78 + 8, y - h * 0.4); g.lineTo(w * 0.78 + 26, y - h * 0.3); g.lineTo(w * 0.78 + 14, y - h * 0.32); g.lineTo(w * 0.78, y - h * 0.28); g.fill(); g.fillStyle = ink(hu, 12); skyline(g, w * 0.7, y, 13, h * 0.4, 14, 26); g.fillStyle = ink(hu, 6); lattice(g, w * 0.5, y, h * 0.7, 46); pagoda(g, w * 0.14, y, 56, 5); },
      aus(g, w, h, y, hu) { g.fillStyle = ink(hu, 16); dune(g, y - 4, w, 2.2); g.fillStyle = ink(hu, 9); sails(g, w * 0.5, y, h * 0.14); skyline(g, w * 0.4, y, 21, h * 0.3, 12, 22); g.fillStyle = 'hsla(' + hu + ',40%,22%,.7)'; rect(g, 0, y + 2, w, h); }
    };
    return function (g, w, h, id, hue) {
      const k = SKY[id] || [hue, hue + 40, 20], y = h * 0.74;
      const sky = g.createLinearGradient(0, 0, 0, h * 0.8); sky.addColorStop(0, 'hsl(' + k[1] + ',30%,10%)'); sky.addColorStop(0.7, 'hsl(' + k[0] + ',38%,22%)'); sky.addColorStop(1, 'hsl(' + k[2] + ',70%,48%)'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
      let s = 17; g.fillStyle = 'rgba(240,244,255,.7)'; for (let i = 0; i < 40; i++) { s = (s * 16807) % 2147483647; const x = s / 2147483647 * w; s = (s * 16807) % 2147483647; g.fillRect(x, s / 2147483647 * h * 0.4, 1.3, 1.3); }
      const sun = g.createRadialGradient(w * 0.3, y, 2, w * 0.3, y, w * 0.55); sun.addColorStop(0, 'hsla(' + k[2] + ',90%,70%,.65)'); sun.addColorStop(1, 'hsla(' + k[2] + ',90%,60%,0)'); g.fillStyle = sun; g.fillRect(0, 0, w, h);
      (SCENE[id] || SCENE.weu)(g, w, h, y, k[0]);
      g.fillStyle = 'hsl(' + k[0] + ',20%,5%)'; g.fillRect(0, y + 2, w, h - y);
    };
  })();
  /* the talk's own setting becomes the foreground frame over the hero picture */
  function frameOver(g, w, h, kind) {
    g.fillStyle = 'rgba(8,10,12,.82)';
    if (kind === 'hall') { for (let i = 0; i < 3; i++) g.fillRect(w * (0.04 + i * 0.4), 0, w * 0.04, h); g.fillRect(0, 0, w, h * 0.06); }
    else if (kind === 'council') { g.fillRect(0, h * 0.82, w, h * 0.18); g.fillStyle = 'rgba(255,190,110,.18)'; g.fillRect(0, h * 0.82, w, 3); }
    else if (kind === 'square') { let s = 5; g.fillStyle = 'rgba(8,10,12,.9)'; for (let i = 0; i < 44; i++) { s = (s * 16807) % 2147483647; const x = s / 2147483647 * w; s = (s * 16807) % 2147483647; const y = h * (0.84 + 0.14 * s / 2147483647); g.beginPath(); g.arc(x, y - 7, 3.4, 0, 6.2832); g.fill(); g.fillRect(x - 3, y - 4, 6, 16); } }
    else if (kind === 'lab' || kind === 'glass') { g.fillRect(w * 0.5 - 3, 0, 6, h); g.fillRect(0, h * 0.3, w, 5); g.fillRect(0, 0, w, 8); g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h); }
    else if (kind === 'temple') { for (const x of [0.02, 0.78]) g.fillRect(w * x, 0, w * 0.2, h); g.beginPath(); g.moveTo(w * 0.2, 0); g.quadraticCurveTo(w * 0.5, h * 0.2, w * 0.78, 0); g.fill(); }
    else { g.fillRect(0, h * 0.9, w, h * 0.1); }
  }
  PAINT.bloc = function (g, w, h, img, o) { HERO(g, w, h, o.blocId, o.hue); frameOver(g, w, h, o.theme); };
  /* a finished picture: scene, person, grade. o: {pic, model, lat, lon, img (earth photo), w, h} -> Promise<canvas> */
  async function picture(o) {
    const w = o.w || 360, h = o.h || 300, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    (PAINT[o.pic] || PAINT.hall)(g, w, h, o.img, o);
    const bust = o.model ? await shoot(o.model, { frame: o.frame || 'bust', turn: o.turn == null ? 0.18 : o.turn }) : null;
    if (bust) { const bh = h * 1.02, bw = bh * 360 / 440; g.drawImage(bust, w * (o.at == null ? 0.2 : o.at), h - bh + h * 0.04, bw, bh); }
    noise(g, w, h, 0.28);
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    return c;
  }
  root.People = { init, shoot, picture, loadModel, state: P };
})(typeof window !== 'undefined' ? window : globalThis);
