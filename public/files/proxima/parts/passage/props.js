/* PROXIMA II: Passage. Prop builders: each makes one object of the ship from boxes, cylinders and lathes, with the kit's materials
   at true size (metres). Every builder works in the prop's own frame (origin at the middle of its footprint on the floor, front toward +z)
   and returns nothing: it adds meshes to a Builder. Static meshes are merged per material afterwards (rooms3d.js); the few moving
   parts are tagged (dyn) and kept apart. Pictures only. */
(function (root) {
  'use strict';
  const K = root.PassageKit;
  let T = null;
  const P = {};
  const hash = K.hash;

  /* ---------- the Builder: a scratch pad for one prop ---------- */
  class Builder {
    constructor(group) { this.g = group; this.refs = []; }
    mesh(geo, mat, x, y, z, o) {
      const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); o = o || {};
      if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz;
      m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false; if (o.dyn) m.userData.dyn = true; if (o.noshadow) m.castShadow = false;
      this.g.add(m); return m;
    }
    box(w, h, d, mat, x, y, z, o) { const g = new T.BoxGeometry(w, h, d); K.boxUV(g, w, h, d, (mat.userData && mat.userData.tile) || 1.5, (o && o.uo) || 0, (o && o.vo) || 0); return this.mesh(g, mat, x, y + h / 2 * (o && o.base === false ? 0 : 1) - (o && o.base === false ? 0 : 0), z, o); }
    /* a box whose y is its centre */
    boxc(w, h, d, mat, x, y, z, o) { const g = new T.BoxGeometry(w, h, d); K.boxUV(g, w, h, d, (mat.userData && mat.userData.tile) || 1.5, (o && o.uo) || 0, (o && o.vo) || 0); return this.mesh(g, mat, x, y, z, o); }
    cyl(rt, rb, h, mat, x, y, z, o) { o = o || {}; const g = new T.CylinderGeometry(rt, rb, h, o.seg || 20, 1, !!o.open); const t = (mat.userData && mat.userData.tile) || 1.5, uv = g.attributes.uv, c = 2 * Math.PI * Math.max(rt, rb); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * c / t, uv.getY(i) * h / t); return this.mesh(g, mat, x, y, z, o); }
    sph(r, mat, x, y, z, o) { o = o || {}; const g = new T.SphereGeometry(r, o.seg || 16, Math.max(6, (o.seg || 16) / 2 | 0)); if (o.sx || o.sy || o.sz) g.scale(o.sx || 1, o.sy || 1, o.sz || 1); return this.mesh(g, mat, x, y, z, o); }
    plane(w, h, mat, x, y, z, o) { const g = new T.PlaneGeometry(w, h); return this.mesh(g, mat, x, y, z, Object.assign({ cast: false }, o)); }
  }

  const steel = () => K.plate('#6b7076', { dark: true }), steelD = () => K.plate('#2b2e31', { dark: true, wear: 0.8 }), steelL = () => K.plate('#a0a39b');
  const rubber = () => K.solid('#141414', 0.9, 0, 'rubber'), glassMat = () => K.CACHE.glass || (K.CACHE.glass = new T.MeshPhysicalMaterial({ color: 0xaecbd6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide, clearcoat: 1 }));
  const led = (hex, k) => K.emit(hex, k == null ? 1.3 : k);
  const screenMat = (kind, col) => { const k = 'scrm|' + kind + (col || ''); return K.CACHE[k] || (K.CACHE[k] = K.liveScreenMat(kind, col)); };
  const labelMat = (text, sub, o) => new T.MeshStandardMaterial({ map: K.signTex(text, sub, o), roughness: 0.6, metalness: 0.2 });
  const stencilMat = (text, o) => K.CACHE['stm|' + text + (o && o.col || '')] || (K.CACHE['stm|' + text + (o && o.col || '')] = new T.MeshBasicMaterial({ map: K.stencilTex(text, o), transparent: true, depthWrite: false, toneMapped: false, color: new T.Color(0.8, 0.8, 0.78), polygonOffset: true, polygonOffsetFactor: -2 }));

  /* ---- the machines of the ship ---- */
  /* v0.41: a real monitor. Foot, neck, a tilting head with a bezel that has depth, a back housing, the picture on an emissive plane flush with the bezel face
     (+2 mm), and a glass plane in front. The picture is animated (kit.js: scanlines, flicker, a roll bar, live rows) and a soft glow lies on the desk in front of it
     (MODEL: a flat additive decal, not a light: cheap). o: { x, y (the surface it stands on), z, w, h (picture, m), ry, tilt, kind, col } */
  const monitor = (b, o) => {
    const g = new T.Group(); g.position.set(o.x, o.y, o.z); g.rotation.y = o.ry || 0; b.g.add(g);
    const add = (par, geo, mat, x, y, z, opt) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); opt = opt || {}; if (opt.rx) m.rotation.x = opt.rx; m.castShadow = opt.cast !== false; m.receiveShadow = true; par.add(m); return m; };
    const bez = K.plate('#23262a', { dark: true, wear: 0.4 }), dk = steelD(), sw = o.w, sh = o.h, bw = sw + 0.07, bh = sh + 0.07, bd = 0.045, neck = o.neck == null ? 0.15 : o.neck;
    const mount = o.mount;   // v0.5: undefined = desk stand, 'wall' = swing arm from a wall plate (g is at the wall), 'shelf' = on a rack shelf (no foot glow)
    let hy;
    if (mount === 'wall') {
      // g origin = the wall face, +z out of the wall; the head floats on a two-link arm at height o.y
      add(g, new T.BoxGeometry(0.34, 0.3, 0.025), dk, 0, 0, 0.0125);                              // wall plate
      for (const sx of [-0.12, 0.12]) for (const sy of [-0.11, 0.11]) add(g, new T.CylinderGeometry(0.012, 0.012, 0.01, 8), steel(), sx, sy, 0.028, { rx: Math.PI / 2, cast: false });   // screws
      add(g, new T.CylinderGeometry(0.035, 0.035, 0.05, 12), steel(), 0, 0, 0.05, { rx: Math.PI / 2 });                                           // hinge
      add(g, new T.BoxGeometry(0.06, 0.05, 0.16), dk, 0, 0, 0.12);                                                                                // arm
      add(g, new T.CylinderGeometry(0.03, 0.03, 0.07, 12), steel(), 0, 0, 0.2, { rx: Math.PI / 2 });                                           // head pivot
      hy = 0;
    } else if (mount === 'inset') {
      // v0.5b: a screen set into a panel or a cabinet face (radio, cage cradle, lock panel, pod head). g origin = the panel face, +z out of it.
      add(g, new T.BoxGeometry(bw + 0.05, bh + 0.05, 0.02), dk, 0, 0, 0.01);                      // mounting frame on the panel
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(g, new T.CylinderGeometry(0.008, 0.008, 0.008, 8), steel(), sx * (bw / 2 + 0.012), sy * (bh / 2 + 0.012), 0.022, { rx: Math.PI / 2, cast: false });
      hy = 0;
    } else if (mount === 'shelf') {
      add(g, new T.BoxGeometry(0.2, 0.012, 0.12), dk, 0, 0.006, 0);                                // low stand plate
      add(g, new T.BoxGeometry(0.06, neck, 0.04), dk, 0, 0.012 + neck / 2, 0);
      hy = 0.012 + neck + bh / 2 - 0.02;
    } else {
      add(g, new T.CylinderGeometry(0.09, 0.105, 0.018, 20), dk, 0, 0.009, 0);                     // foot
      add(g, new T.CylinderGeometry(0.022, 0.026, neck, 10), dk, 0, 0.018 + neck / 2, 0);          // neck
      hy = 0.018 + neck + bh / 2 - 0.02;
    }
    const hg = new T.Group(); hg.position.set(0, hy, mount === 'wall' ? 0.2 + bd / 2 + 0.03 : mount === 'inset' ? bd / 2 + 0.02 : 0.0); hg.rotation.x = -(o.tilt == null ? 0.1 : o.tilt); g.add(hg);
    add(hg, new T.BoxGeometry(bw, bh, bd), bez, 0, 0, 0);                                      // bezel with depth
    add(hg, new T.BoxGeometry(bw * 0.62, bh * 0.66, 0.06), dk, 0, 0.02, -bd / 2 - 0.025);        // back housing
    add(hg, new T.BoxGeometry(0.05, 0.1, 0.05), dk, 0, -bh * 0.1, -bd / 2 - 0.02);                // neck socket
    const scr = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat(o.kind || 'boot', o.col)); scr.position.set(0, 0, bd / 2 + 0.002); hg.add(scr);          // flush with the bezel face
    const gl = new T.Mesh(new T.PlaneGeometry(sw, sh), K.CACHE.mglass || (K.CACHE.mglass = new T.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }))); gl.position.set(0, 0, bd / 2 + 0.006); hg.add(gl);
    add(hg, new T.BoxGeometry(0.03, 0.006, 0.004), led('#6bd39a', 1.4), bw / 2 - 0.05, -bh / 2 + 0.02, bd / 2 + 0.001, { cast: false });   // power LED
    if (!mount) { const glow = new T.Mesh(new T.PlaneGeometry(sw * 1.5, 0.42), K.glowMat(o.col || '#f1b770')); glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.004, 0.3); g.add(glow); }   // light on the desk
    return g;
  };
  P.monitor = monitor;
  const keyboard = (b, x, y, z, ry) => {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; b.g.add(g);
    const base = new T.Mesh(new T.BoxGeometry(0.46, 0.016, 0.16), steelD()); base.position.y = 0.008; base.castShadow = true; g.add(base);
    const keys = new T.Mesh(new T.PlaneGeometry(0.43, 0.14), K.keysMat()); keys.rotation.x = -Math.PI / 2; keys.position.y = 0.0172; g.add(keys);
  };
  P.console = (b, p) => {
    const m = steel(), d = steelD(), top = K.plate('#3a4046', { dark: true }), ty = 0.79;
    b.box(1.8, 0.74, 0.78, m, 0, 0, 0); b.box(1.86, 0.05, 0.84, top, 0, 0.74, 0); b.box(1.7, 0.04, 0.12, d, 0, 0.79, 0.34);   // desk, top, lip
    const col = p.screen === 'tag' || p.screen === 'reader' ? '#9be0b0' : null;
    monitor(b, { x: 0, y: ty, z: -0.2, w: 0.74, h: 0.46, tilt: 0.1, kind: p.screen || 'boot', col });                                        // main monitor
    for (let i = -1; i <= 1; i += 2) monitor(b, { x: i * 0.64, y: ty, z: -0.1, w: 0.46, h: 0.29, ry: -i * 0.5, tilt: 0.08, kind: p.screen2 || 'log' });   // side monitors, turned in toward the operator
    keyboard(b, -0.1, ty, 0.2, 0);
    for (let i = 0; i < 6; i++) b.box(0.05, 0.012, 0.05, led(i % 3 === 0 ? '#e86a3a' : '#6bd39a', 1.3), 0.35 + i * 0.07, 0.83, 0.26, { cast: false });
    b.box(0.26, 0.5, 0.22, d, 0.62, 0, 0.12);                                              // cabinet door side
  };
  P.console2 = (b, p) => { P.console(b, Object.assign({}, p, { screen2: 'boot' })); };
  P.rack = (b, p) => {
    const m = steelD(); b.box(0.9, 2.05, 0.66, m, 0, 0, 0); b.box(0.82, 1.9, 0.04, K.plate('#4b5056', { dark: true }), 0, 0.08, 0.33);
    for (let i = 0; i < 9; i++) { b.box(0.7, 0.12, 0.03, K.solid('#1c1e1f', 0.5, 0.4, 'bay'), 0, 0.15 + i * 0.19, 0.345); for (let j = 0; j < 4; j++) b.box(0.025, 0.025, 0.02, led(hash(i * 5 + j + (p.x || 0)) > 0.55 ? '#6bd39a' : hash(i + j) > 0.5 ? '#e8a23a' : '#3a4a40', 1.2), -0.25 + j * 0.06, 0.2 + i * 0.19, 0.362, { cast: false }); }
    if (p.screen) {   // v0.5: a pull-out service shelf with a small monitor on a stand and a rail either side (was a flat plane)
      const dk = steelD(); b.box(0.78, 0.035, 0.44, dk, 0, 1.18, 0.33); b.box(0.78, 0.07, 0.03, steel(), 0, 1.15, 0.77, {});
      for (const sx of [-0.37, 0.37]) b.box(0.025, 0.03, 0.42, steel(), sx, 1.2, 0.33, { cast: false });
      monitor(b, { x: 0, y: 1.2175, z: 0.54, w: 0.5, h: 0.32, tilt: 0.12, kind: p.screen, mount: 'shelf', neck: 0.1 });
    }
  };
  P.cabinet = P.rack;
  P.bunk = (b, p) => {
    const m = steel(), green = p.id && /[135]$/.test(p.id), cl = K.cloth(green ? '#52604e' : '#4f5a68', green ? 'g' : 'b'), sheet = K.cloth('#bdb8a6', 'sheet'), pillow = K.cloth('#d6d0be', 'pill'), seed = ((p.x || 1) * 13 + (p.z || 1) * 7) | 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 1.7, 0.05, m, sx * 1.02, 0, sz * 0.46);
    [0.34, 1.0].forEach((y, k) => {
      b.box(2.08, 0.04, 0.94, m, 0, y, 0); b.box(2.0, 0.12, 0.86, K.cloth('#6d6a5e', 'mat'), 0, y + 0.04, 0);
      lumpy(b, 1.9, 0.05, 0.84, sheet, 0, y + 0.16, 0, 0.012, seed + k);                               // the sheet, creased
      if (!(k === 1 && (seed % 3 === 0))) lumpy(b, 1.35, 0.07, 0.86, cl, 0.28, y + 0.2, 0, 0.045, seed + k * 5 + 1);                     // the blanket, pulled over the legs, one bunk left bare
      lumpy(b, 1.35, 0.025, 0.4, K.solid('#c9bda4', 0.9, 0, 'fold'), 0.45, y + 0.28, 0.2, 0.01, seed + 9); // a folded throw
      const pl = b.sph(0.2, pillow, -0.76, y + 0.23, 0.0, { sx: 1.1, sy: 0.38, sz: 1.5, seg: 12 }); pl.rotation.y = (k ? 0.1 : -0.08);
      b.box(2.0, 0.07, 0.03, K.solid('#3a3f44', 0.8, 0, 'bunkrail'), 0, y + 0.06, 0.45); b.box(2.0, 0.07, 0.03, K.solid('#3a3f44', 0.8, 0, 'bunkrail'), 0, y + 0.06, -0.45);
    });
    b.box(2.08, 0.04, 0.04, m, 0, 1.54, 0.46); b.box(0.04, 0.04, 0.94, m, 1.02, 1.54, 0); b.box(0.04, 0.5, 0.04, m, 1.02, 1.0, 0.46);
    for (let i = 0; i < 4; i++) b.box(0.4, 0.03, 0.03, m, 1.0, 0.25 + i * 0.28, 0.5 + 0.0);
    b.box(0.34, 0.025, 0.2, K.solid('#d6c9a0', 0.9, 0, 'bkpaper'), 0.6, 1.17, 0.12, { ry: 0.4, cast: false });              // a book left open
    b.box(0.14, 0.2, 0.1, K.solid('#6a4a2e', 0.6, 0, 'bkbox'), 0.9, 0.0, 0.64);                                               // a kit bag under the bunk
  };
  P.locker = (b, p) => P.lockers(b, Object.assign({}, p, { w: 0.6 }));
  P.lockers = (b, p) => {
    const w = p.w || 1.8, n = Math.max(1, Math.round(w / 0.6)), cw = w / n, body = K.plate(p.kind === 'security' ? '#5a2f2a' : p.kind === 'pharmacy' ? '#8aa09c' : p.kind === 'tools' ? '#8a6a2a' : p.kind === 'tech' ? '#6a7258' : '#566068', { wear: 1.0 }), dk = steelD();
    b.box(w, 1.96, 0.52, dk, 0, 0, -0.01);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + cw * (i + 0.5); b.box(cw - 0.03, 1.9, 0.045, body, x, 0.03, 0.27);
      for (let s = 0; s < 6; s++) b.box(cw * 0.55, 0.012, 0.012, dk, x, 1.62 + s * 0.03, 0.30);
      b.box(0.04, 0.16, 0.04, K.solid('#b9bcb5', 0.35, 0.8, 'handle'), x + cw * 0.3, 0.95, 0.31); b.box(cw * 0.5, 0.06, 0.012, K.solid('#d6d0bc', 0.7, 0, 'tag'), x, 1.42, 0.30);
    }
    if (p.kind === 'pharmacy') b.box(0.2, 0.2, 0.012, led('#6bd39a', 1.2), 0, 1.2, 0.31, { cast: false });
  };
  P.crate = (b, p) => {
    const w = K.plate('#7d7358', { wear: 1.6, tile: 1.2 }), band = steelD(); b.box(0.9, 0.78, 0.9, w, 0, 0, 0); b.box(0.94, 0.08, 0.94, band, 0, 0.0, 0); b.box(0.94, 0.08, 0.94, band, 0, 0.7, 0);
    for (const sx of [-0.4, 0.4]) b.box(0.07, 0.8, 0.94, band, sx, 0, 0);
    if (p.label) b.plane(0.5, 0.2, labelMat(p.label, 'PART', { bg: '#cfc7a8' }), 0, 0.45, 0.455);
    else b.plane(0.4, 0.2, stencilMat('CARGO'), 0, 0.45, 0.455);
  };
  P.crates = (b, p) => { b.box(0.96, 0.7, 0.96, K.plate('#6c6a5a', { wear: 1.6 }), -0.1, 0, 0); b.box(0.8, 0.5, 0.8, K.plate('#7d7358', { wear: 1.6 }), 0.0, 0.7, 0.04); b.box(0.5, 0.4, 0.55, K.plate('#4d5a50', { wear: 1.6 }), 0.52, 0, 0.3); b.plane(0.4, 0.16, stencilMat('STORES'), -0.1, 0.4, 0.485); };
  P.table = (b, p) => { const w = K.wood('#a4835e', 'tb'); b.box(2.4, 0.06, 1.0, w, 0, 0.74, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.07, 0.74, 0.07, steel(), sx * 1.12, 0, sz * 0.44); b.box(2.2, 0.05, 0.05, steel(), 0, 0.5, 0.4); b.box(2.2, 0.05, 0.05, steel(), 0, 0.5, -0.4); };
  P.tableL = (b, p) => { const w = K.wood('#9c7d5a', 'tb2'); b.box(3.4, 0.07, 1.1, w, 0, 0.75, 0); for (const sx of [-1.5, 0, 1.5]) for (const sz of [-1, 1]) b.box(0.07, 0.75, 0.07, steel(), sx, 0, sz * 0.48); b.box(3.3, 0.05, 0.05, steel(), 0, 0.5, 0.45); b.box(3.3, 0.05, 0.05, steel(), 0, 0.5, -0.45);
    const R = K.rng(((p.x || 3) * 11 + (p.z || 5)) | 0);
    for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) if (R() > 0.35) meal(b, -1.2 + i * 0.8 + (R() - 0.5) * 0.06, 0.78, sz * 0.27, sz > 0 ? Math.PI + (R() - 0.5) * 0.2 : (R() - 0.5) * 0.2, i + (sz > 0 ? 1 : 0));
    b.cyl(0.06, 0.07, 0.24, K.solid('#7f9ba6', 0.15, 0.1, 'jug'), 0.2, 0.9, 0.0, { seg: 12 }); b.cyl(0.075, 0.075, 0.03, steel(), 0.2, 1.03, 0.0, { seg: 12 });
  };
  P.bench = (b, p) => { b.box(2.2, 0.06, 0.4, K.wood('#8c6f50', 'bn'), 0, 0.44, 0); for (const sx of [-0.95, 0.95]) b.box(0.06, 0.44, 0.34, steel(), sx, 0, 0); b.box(2.0, 0.04, 0.04, steel(), 0, 0.15, 0); };
  P.chair = (b, p) => {   // a real chair: padded seat, slatted back with a top rail, four tapered legs and stretchers; p.arms adds arm rests and a taller back (council)
    const cl = K.cloth(p.col || '#5a5f66', 'ch'), fr = steel(), H = p.arms ? 0.92 : 0.8;
    b.box(0.46, 0.07, 0.44, cl, 0, 0.43, 0.01); b.box(0.42, 0.03, 0.4, K.cloth('#3a3e44', 'chs'), 0, 0.4, 0.01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.016, 0.011, 0.42, fr, sx * 0.2, 0.21, sz * 0.19, { seg: 6 });
    b.box(0.4, 0.015, 0.015, fr, 0, 0.16, 0.19); b.box(0.4, 0.015, 0.015, fr, 0, 0.16, -0.19); b.box(0.015, 0.015, 0.38, fr, -0.2, 0.16, 0); b.box(0.015, 0.015, 0.38, fr, 0.2, 0.16, 0);
    for (const sx of [-1, 1]) b.cyl(0.014, 0.014, H - 0.44, fr, sx * 0.2, 0.44 + (H - 0.44) / 2, -0.2, { seg: 6 });
    b.box(0.44, 0.22, 0.05, cl, 0, H - 0.4, -0.215); b.box(0.46, 0.03, 0.05, fr, 0, H, -0.215);
    if (p.arms) for (const sx of [-1, 1]) { b.box(0.05, 0.03, 0.34, K.cloth('#2a2d32', 'cha'), sx * 0.255, 0.66, 0.0); b.cyl(0.012, 0.012, 0.22, fr, sx * 0.255, 0.55, 0.12, { seg: 6 }); }
  };

  /* soft, lumpy cloth: a box with its top face pushed about by noise, so a blanket reads as cloth and not as a block */
  const lumpy = (b, w, h, d, mat, x, y, z, amp, seed, o) => {
    const g = new T.BoxGeometry(w, h, d, Math.max(4, Math.round(w / 0.1)), 2, Math.max(4, Math.round(d / 0.1))), pos = g.attributes.position, R = K.rng(seed || 3);
    const ph = [R() * 6, R() * 6, R() * 6];
    for (let i = 0; i < pos.count; i++) { const px = pos.getX(i), pz = pos.getZ(i), py = pos.getY(i); if (py > 0) { const e = 1 - Math.pow(Math.max(Math.abs(px) / (w / 2), Math.abs(pz) / (d / 2)), 6); pos.setY(i, py + amp * e * (Math.sin(px * 7 + ph[0]) * 0.5 + Math.sin(pz * 9 + ph[1]) * 0.35 + Math.sin((px + pz) * 13 + ph[2]) * 0.25)); } }
    g.computeVertexNormals(); K.boxUV(g, w, h, d, (mat.userData && mat.userData.tile) || 0.8, 0, 0); return b.mesh(g, mat, x, y + h / 2, z, o);
  };
  /* a frost mask for a pod's canopy: clear in the middle, rimed at the edges and in patches */
  const frostMap = () => {
    if (K.CACHE.frostMap) return K.CACHE.frostMap; const c = K.cv(256, 128), g = c.getContext('2d'); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 256, 128); const R = K.rng(9);
    for (let i = 0; i < 520; i++) { const x = R() * 256, y = R() * 128, edge = Math.max(Math.abs(x - 128) / 128, Math.abs(y - 64) / 64), r = 2 + R() * 9 * (0.4 + edge), a = 0.04 + 0.2 * edge * edge * R(); g.fillStyle = 'rgba(255,255,255,' + a + ')'; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    for (let i = 0; i < 90; i++) { const x = R() * 256, y = R() * 128; g.strokeStyle = 'rgba(255,255,255,' + (0.1 + R() * 0.2) + ')'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x + (R() - 0.5) * 18, y + (R() - 0.5) * 18); g.stroke(); }
    const t = K.tex(c, { linear: true, clamp: true }); return K.CACHE.frostMap = t;
  };
  /* a plate of food on a tray: rice, a stew, greens; rim and compartments */
  const meal = (b, x, y, z, ry, k) => {
    const tray = K.plate('#9aa0a2', { wear: 0.5 }), rice = K.solid('#e9e3cf', 0.85, 0, 'f_rice'), stew = K.solid(k % 2 ? '#7a3f1f' : '#8f5a2a', 0.45, 0, 'f_stew' + (k % 2)), greens = K.solid('#4c7a2e', 0.75, 0, 'f_green'), bean = K.solid('#9b3a24', 0.6, 0, 'f_tom');
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; b.g.add(g);
    const bb = new Builder(g); bb.box(0.42, 0.015, 0.3, tray, 0, 0, 0); bb.box(0.42, 0.03, 0.012, tray, 0, 0, 0.144); bb.box(0.42, 0.03, 0.012, tray, 0, 0, -0.144); bb.box(0.012, 0.03, 0.3, tray, 0.204, 0, 0); bb.box(0.012, 0.03, 0.3, tray, -0.204, 0, 0); bb.box(0.01, 0.025, 0.28, tray, 0.02, 0, 0);
    bb.sph(0.075, rice, -0.1, 0.03, 0.0, { sy: 0.45, seg: 14, cast: false }); bb.sph(0.065, stew, 0.1, 0.028, -0.06, { sy: 0.3, seg: 14, cast: false }); for (let i = 0; i < 4; i++) bb.sph(0.03, greens, 0.08 + (i % 2) * 0.05, 0.03, 0.07 + (i >> 1) * 0.04, { sy: 0.55, sx: 1.3, seg: 8, cast: false });
    bb.sph(0.018, bean, 0.15, 0.04, 0.09, { seg: 8, cast: false });
    bb.cyl(0.03, 0.026, 0.07, K.solid('#d7d3c4', 0.5, 0.1, 'cupw'), 0.17, 0.045, -0.02, { seg: 12, cast: false }); bb.box(0.12, 0.006, 0.014, K.solid('#c4c7c4', 0.3, 0.9, 'spoon'), -0.02, 0.012, 0.115, { ry: 0.3, cast: false });
  };
  const produce = (b, x, y, z, k) => {       // a crate with its fruit and leaves
    const cr = K.wood('#8a6a46', 'crate'); b.box(0.5, 0.2, 0.34, cr, x, y, z); b.box(0.48, 0.02, 0.32, K.solid('#2a2218', 0.9, 0, 'crin'), x, y + 0.19, z);
    const col = ['#b53a24', '#d9a62a', '#5d8a38', '#c1642a'][k % 4], m = K.solid(col, 0.45, 0, 'veg' + col); const R = K.rng(k * 5 + 2);
    for (let i = 0; i < 9; i++) b.sph(0.045 + R() * 0.012, m, x - 0.17 + (i % 3) * 0.17 + (R() - 0.5) * 0.03, y + 0.23, z - 0.09 + Math.floor(i / 3) * 0.09, { seg: 10 });
  };
  P.pod = (b, p) => {
    const m = steelD(), sh = K.plate('#b4bcc2', { wear: 0.35 }), trim = K.solid('#d9dfe2', 0.35, 0.7, 'podtrim'), open = !!p.open, dead = !!p.dead;
    // plinth with a service panel, a drip tray and a floor puddle of condensation
    b.box(2.34, 0.34, 1.12, m, 0, 0, 0); b.box(2.2, 0.05, 1.0, K.plate('#3f4850', { dark: true }), 0, 0.34, 0); b.box(2.1, 0.012, 0.06, trim, 0, 0.19, 0.57, { cast: false });
    for (let i = 0; i < 6; i++) b.box(0.012, 0.2, 0.02, steel(), -0.95 + i * 0.13, 0.06, 0.566, { cast: false });
    // the shell: a lower half-capsule, a rim, and the equipment head
    const body = b.mesh(new T.CapsuleGeometry(0.44, 1.5, 6, 20, 1), sh, 0, 0.78, 0, { rz: Math.PI / 2 }); body.scale.set(1, 0.7, 0.96); body.position.y = 0.66;
    b.box(2.18, 0.04, 0.06, trim, 0, 0.82, 0.42); b.box(2.18, 0.04, 0.06, trim, 0, 0.82, -0.42);
    b.box(0.5, 0.78, 1.0, K.plate('#7d868d', { wear: 0.6 }), 1.1, 0.34, 0); b.box(0.04, 0.4, 0.62, K.solid('#0d1114', 0.2, 0.4, 'podscrbezel'), 1.36, 0.62, 0);
    monitor(b, { x: 1.362, y: 0.62, z: 0, w: 0.46, h: 0.3, ry: Math.PI / 2, tilt: 0, kind: dead ? 'cold' : 'boot', col: dead ? '#ff6a4a' : '#7fd0ff', mount: 'inset' });
    for (let i = 0; i < 3; i++) b.box(0.03, 0.03, 0.02, led(dead ? '#e8402a' : i ? '#6bd0ff' : '#6bd39a', 1.8), 1.37, 0.4 + i * 0.05, 0.36, { cast: false });
    // the sleeper (or the bare mattress): a body under a thermal sheet, head on a pillow
    b.box(1.9, 0.08, 0.62, K.cloth('#c7c3b3', 'pb'), -0.05, 0.38, 0);
    if (!open) {
      const skin = K.solid(dead ? '#8e9aa3' : '#b88a72', 0.6, 0, dead ? 'pskinD' : 'pskin'), foil = K.solid(dead ? '#9aa6ad' : '#c9a24a', 0.25, 0.85, dead ? 'pfoilD' : 'pfoil');
      b.sph(0.115, skin, -0.82, 0.58, 0, { sx: 1.05, sy: 1.1, seg: 16 }); b.sph(0.14, K.solid('#e6e2d4', 0.9, 0, 'ppill2'), -0.95, 0.5, 0, { sy: 0.45, sz: 1.2, seg: 10, cast: false });
      lumpy(b, 1.34, 0.17, 0.5, foil, 0.02, 0.43, 0, 0.025, ((p.x || 1) * 7 + (p.z || 2) * 3) | 0);
      for (const sz of [-1, 1]) b.cyl(0.04, 0.04, 0.42, skin, -0.58, 0.55, sz * 0.27, { rx: Math.PI / 2 * 0, rz: Math.PI / 2 - 0.2, seg: 8, cast: false });
    } else b.box(0.4, 0.09, 0.5, K.solid('#e6e2d4', 0.9, 0, 'ppill2'), -0.85, 0.46, 0);
    // the canopy: frosted glass on a hinge at the back (dyn group so the lid can stand open)
    const lid = new T.Group(); lid.position.set(0, 0.8, -0.4); lid.userData.dyn = true; b.g.add(lid);
    const glass = new T.MeshPhysicalMaterial({ color: dead ? 0xb4c8d2 : 0xcfe6f1, roughness: 0.22, metalness: 0, transparent: true, opacity: dead ? 0.8 : 0.4, alphaMap: frostMap(), depthWrite: false, side: T.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.1 });
    const lidm = new T.Mesh(new T.CylinderGeometry(0.43, 0.43, 1.9, 22, 1, true, -Math.PI / 2, Math.PI), glass); lidm.rotation.z = Math.PI / 2; lidm.position.set(0, 0, 0.4); lidm.scale.set(1, 1, 0.96); lid.add(lidm); lidm.castShadow = false;
    for (const x of [-0.9, -0.3, 0.3, 0.9]) { const rib = new T.Mesh(new T.TorusGeometry(0.43, 0.018, 6, 20, Math.PI), trim); rib.position.set(x, 0, 0.4); rib.rotation.set(0, Math.PI / 2 * 0, 0); rib.rotation.z = 0; rib.rotation.y = Math.PI / 2; rib.rotation.x = 0; rib.scale.set(1, 1, 1); lid.add(rib); rib.castShadow = false; rib.rotation.set(0, Math.PI / 2, Math.PI / 2); rib.rotation.set(0, 0, 0); rib.rotation.y = Math.PI / 2; }
    lid.rotation.x = open ? -1.15 : 0;
    // hoses from the head unit into the shell
    const curve = (pts) => new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(q[0], q[1], q[2])));
    for (const [z0, z1] of [[-0.25, -0.1], [0.15, 0.2]]) b.mesh(new T.TubeGeometry(curve([[0.95, 0.6, z0], [0.85, 0.48, (z0 + z1) / 2], [0.55, 0.4, z1]]), 12, 0.022, 6), rubber(), 0, 0, 0);
    b.mesh(new T.TubeGeometry(curve([[1.1, 0.3, 0.52], [1.0, 0.04, 0.7], [0.6, 0.02, 0.85], [0.2, 0.02, 0.95]]), 16, 0.03, 6), rubber(), 0, 0, 0);
    if (!open && !dead) b.sph(0.4, K.emit('#9fd8ff', 0.07, 'podglowv'), 0, 0.62, 0, { sx: 2.2, sy: 0.35, sz: 0.9, seg: 10, cast: false, recv: false });
  };
  P.bed = (b, p) => {
    b.box(2.0, 0.06, 0.9, steel(), 0, 0.46, 0); b.box(1.9, 0.12, 0.8, K.solid('#9c9f98', 0.9, 0, 'matt'), 0, 0.52, 0); b.box(0.5, 0.08, 0.5, K.solid('#b4b1a4', 0.9, 0, 'pill2'), 0.7, 0.64, 0);
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.38, 0.38]) b.cyl(0.03, 0.03, 0.46, steel(), sx, 0.23, sz, { seg: 8 });
    for (const sz of [-0.46, 0.46]) b.box(1.5, 0.03, 0.03, steel(), 0.1, 0.78, sz);
    b.cyl(0.015, 0.015, 1.7, steel(), -1.05, 0.85, -0.3, { seg: 6 }); b.box(0.26, 0.2, 0.05, new T.MeshStandardMaterial({ color: 0xbcd6e0, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.6, emissive: 0x20323a, emissiveIntensity: 0.6 }), -1.05, 1.55, -0.3); b.box(0.02, 0.5, 0.02, K.solid('#c8d4d8', 0.4, 0, 'iv_tube'), -1.05, 1.0, -0.3);
    if (p.dead) b.box(1.6, 0.14, 0.5, K.solid('#939c99', 0.9, 0, 'sheet'), -0.0, 0.6, 0);
  };
  P.drawers = (b, p) => {
    const body = K.plate('#9aa5a3', { wear: 0.6 }), dk = steelD(), cols = 4, rows = 3; b.box(2.8, 1.9, 0.7, dk, 0, 0, 0);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -1.05 + c * 0.7, y = 0.1 + r * 0.6, n = r * cols + c + 1, special = n === 6; const pull = special ? 0.5 : 0;
      b.box(0.64, 0.5, 0.04, body, x, y, 0.36 + pull); if (special) { b.box(0.6, 0.06, 0.62, steel(), x, y + 0.2, 0.04 + pull * 0.7); b.box(0.6, 0.04, 0.6, K.solid('#e9ecea', 0.9, 0, 'cloth_s'), x, y + 0.26, 0.04 + pull * 0.7); }
      b.box(0.22, 0.03, 0.03, K.solid('#c9ccc4', 0.3, 0.9, 'hdl'), x, y + 0.32, 0.4 + pull); b.plane(0.18, 0.07, labelMat(String(n + 8), null, { bg: '#e6e0cc' }), x, y + 0.42, 0.385 + pull);
    }
  };
  P.stack = (b, p) => {      // session 6: an OPEN rack. It was a solid dark block with the paper boxes buried inside it, so the eye walk saw black monoliths with pale squares stuck to their sides (floating labels, crushed black)
    const dk = steelD(); const R = K.rng(((p.x || 1) * 31 + (p.z || 1) * 17) | 0);
    for (const sx of [-1.37, 1.37]) b.box(0.06, 2.3, 0.56, dk, sx, 0, 0); b.box(2.8, 2.3, 0.04, dk, 0, 0, -0.26); b.box(2.8, 0.05, 0.56, dk, 0, 2.25, 0);
    for (let s = 0; s < 6; s++) { const y = 0.08 + s * 0.38; b.box(2.7, 0.03, 0.54, steel(), 0, y, 0.0); let x = -1.3; while (x < 1.25) { const w = 0.05 + R() * 0.16, h = 0.2 + R() * 0.12, col = ['#b8b09a', '#a89c80', '#8b8b7a', '#6e5b48', '#9aa090', '#c4bba4'][(R() * 6) | 0]; if (R() < 0.12) { x += w * 2; continue; } b.box(w, h, 0.38 + R() * 0.1, K.solid(col, 0.9, 0, 'pap' + col), x + w / 2, y + 0.03, -0.02 + (R() - 0.5) * 0.04); x += w + 0.01 + R() * 0.02; } }
  };
  P.desk = (b, p) => { b.box(1.8, 0.06, 0.9, K.wood('#8c6c4a', 'dk'), 0, 0.74, 0); b.box(0.5, 0.74, 0.8, steelD(), 0.65, 0, 0); b.box(0.5, 0.74, 0.8, steelD(), -0.65, 0, 0); for (let i = 0; i < 5; i++) b.box(0.28, 0.01 + i * 0.002, 0.2, K.solid('#d9d4c0', 0.9, 0, 'paper'), -0.4 + i * 0.12, 0.8 + i * 0.002, 0.1 - i * 0.03, { rz: 0.0 }); b.cyl(0.05, 0.07, 0.04, steel(), 0.2, 0.8, -0.2); b.cyl(0.012, 0.012, 0.3, steel(), 0.2, 0.95, -0.2, { seg: 6 }); b.box(0.2, 0.05, 0.12, led('#ffd9a0', 0.9), 0.2, 1.12, -0.12, { cast: false }); b.cyl(0.04, 0.04, 0.08, K.solid('#d4d0c0', 0.5, 0.2, 'mug'), -0.7, 0.83, 0.2); };
  P.counter = (b, p) => { b.box(3.2, 0.9, 0.78, K.plate('#8c9296'), 0, 0, 0); b.box(3.26, 0.05, 0.84, K.solid('#c4c8c8', 0.35, 0.8, 'steeltop'), 0, 0.9, 0); for (let i = 0; i < 4; i++) b.box(0.7, 0.55, 0.03, steelD(), -1.17 + i * 0.78, 0.15, 0.4); for (let i = 0; i < 5; i++) b.cyl(0.07, 0.08, 0.08 + (i % 2) * 0.06, K.solid(['#b9b4a2', '#8f9498', '#6d5a46'][i % 3], 0.5, 0.4, 'pot' + (i % 3)), -1.2 + i * 0.6, 0.97, 0.1); };
  { const c0 = P.counter; P.counter = (b, p) => { c0(b, p); produce(b, -0.4, 0.95, -0.1, 0); produce(b, 0.45, 0.95, 0.05, 1); meal(b, 1.2, 0.95, 0.08, 0.1, 1); b.cyl(0.18, 0.2, 0.2, K.plate('#a7aaa4', { wear: 0.6 }), -1.2, 0.95, -0.1, { seg: 18 }); b.cyl(0.17, 0.17, 0.012, K.solid('#6a3a1c', 0.4, 0, 'stewtop'), -1.2, 1.15, -0.1, { seg: 18, cast: false }); }; }
  P.stove = (b, p) => { b.box(1.4, 0.9, 0.9, K.plate('#7f8588'), 0, 0, 0); b.box(1.46, 0.05, 0.96, K.solid('#2a2c2e', 0.45, 0.7, 'stovetop'), 0, 0.9, 0); for (const [x, z] of [[-0.35, -0.2], [0.35, -0.2], [-0.35, 0.22], [0.35, 0.22]]) { b.cyl(0.14, 0.14, 0.02, steelD(), x, 0.96, z, { seg: 16 }); b.cyl(0.05, 0.05, 0.015, led('#e8672a', 0.8), x, 0.975, z, { seg: 12, cast: false }); } b.box(1.2, 0.5, 0.5, steelD(), 0, 1.35, -0.2); b.cyl(0.18, 0.15, 0.9, steel(), 0.4, 1.9, -0.25, { seg: 12 }); };
  P.shelf = (b, p) => { const m = steelD(); for (const sx of [-1.18, 1.18]) b.box(0.05, 2.0, 0.5, m, sx, 0, 0); for (let i = 0; i < 5; i++) { b.box(2.4, 0.03, 0.5, steel(), 0, 0.2 + i * 0.4, 0); const R = K.rng(i * 7 + 3); for (let j = 0; j < 6; j++) b.box(0.12 + R() * 0.2, 0.15 + R() * 0.15, 0.2 + R() * 0.15, K.solid(['#8c8a7a', '#6a7058', '#9a6e4a', '#52606a'][(R() * 4) | 0], 0.8, 0.1, 'tin' + ((R() * 4) | 0)), -1.0 + j * 0.4, 0.23 + i * 0.4, 0.0); } };
  P.bench_w = (b, p) => {
    b.box(2.4, 0.08, 0.95, K.wood('#7a5f45', 'wb'), 0, 0.88, 0); for (const sx of [-1.1, 1.1]) for (const sz of [-0.4, 0.4]) b.box(0.08, 0.88, 0.08, steel(), sx, 0, sz); b.box(2.2, 0.05, 0.8, steelD(), 0, 0.3, 0);
    b.box(0.2, 0.16, 0.22, K.solid('#7e2a22', 0.5, 0.5, 'vise'), 0.9, 0.96, 0.3); b.box(0.5, 0.08, 0.3, K.solid('#b4452a', 0.55, 0.3, 'toolbox'), -0.7, 0.96, 0.1); b.cyl(0.01, 0.01, 0.4, steel(), 0.2, 1.04, 0.2, { rz: 1.4, seg: 6 }); b.box(0.5, 0.01, 0.35, K.solid('#d6d2c0', 0.9, 0, 'blue'), 0.1, 0.965, -0.2);
  };
  P.lathe = (b, p) => { b.box(2.0, 0.9, 0.8, K.plate('#4d6468'), 0, 0, 0); b.box(2.1, 0.12, 0.7, K.solid('#8a8f92', 0.35, 0.85, 'bed'), 0, 0.9, 0); b.box(0.5, 0.5, 0.5, K.plate('#4d6468'), -0.7, 1.0, 0); b.cyl(0.14, 0.14, 0.2, steel(), -0.4, 1.2, 0, { rz: Math.PI / 2 }); b.cyl(0.03, 0.03, 1.0, K.solid('#b8bcb8', 0.25, 0.9, 'bar'), 0.2, 1.2, 0, { rz: Math.PI / 2, seg: 8 }); b.box(0.12, 0.5, 0.12, steelD(), 0.8, 1.0, 0.26); };
  P.rackplant = (b, p) => {
    const m = steelL(), tray = K.plate('#c8cfd2', { wear: 0.3 }), leaf = K.CACHE.leafmat || (K.CACHE.leafmat = new T.MeshStandardMaterial({ map: K.leafTex(1), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.7, transparent: false })), R = K.rng(((p.x || 3) * 13 + (p.z || 7) * 5) | 0);
    for (const sx of [-1.45, 1.45]) for (const sz of [-0.5, 0.5]) b.box(0.05, 2.7, 0.05, m, sx, 0, sz);
    const bl = !!p.blight;
    for (let t = 0; t < 3; t++) {
      const y = 0.25 + t * 0.85; b.box(2.95, 0.05, 1.0, tray, 0, y, 0); b.box(2.95, 0.12, 0.04, tray, 0, y, 0.5); b.box(2.95, 0.12, 0.04, tray, 0, y, -0.5);
      b.box(2.8, 0.02, 0.9, K.solid('#223a4a', 0.2, 0.1, 'water'), 0, y + 0.1, 0, { cast: false });
      for (let j = 0; j < 9; j++) for (let q = 0; q < 2; q++) { const lx = -1.3 + j * 0.325 + (R() - 0.5) * 0.1, lz = (q - 0.5) * 0.4 + (R() - 0.5) * 0.1, s = 0.5 + R() * 0.28; for (let k = 0; k < 3; k++) { const pl = b.plane(0.26 * s * 1.2, 0.52 * s * 1.2, bl && R() < 0.65 ? (K.CACHE.leafy || (K.CACHE.leafy = new T.MeshStandardMaterial({ map: K.leafTex(1), color: 0xd8c860, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.8 }))) : leaf, lx, y + 0.1 + 0.26 * s * 1.2 * 0.5, lz, { cast: true }); pl.rotation.y = k * 1.05 + R() * 0.5; pl.rotation.x = (R() - 0.5) * 0.3; } }
      b.box(2.7, 0.04, 0.18, led('#fff1e6', 1.1), 0, y + 0.78, 0.0, { cast: false }); b.box(2.74, 0.03, 0.26, steelD(), 0, y + 0.81, 0);
    }
    b.cyl(0.03, 0.03, 2.8, K.solid('#7f9aa8', 0.4, 0.6, 'pvc'), 1.35, 1.5, 0.55, { seg: 8 }); b.cyl(0.03, 0.03, 2.8, K.solid('#7f9aa8', 0.4, 0.6, 'pvc'), -1.35, 1.5, 0.55, { seg: 8 });   // y is the centre of a cylinder (v0.3: these were sunk through the floor)
  };
  P.planter = (b, p) => { b.box(1.6, 0.4, 0.8, K.plate('#7a6a50', { wear: 1.6 }), 0, 0, 0); b.box(1.5, 0.05, 0.7, K.rock('#3a2b1e', 'soil'), 0, 0.4, 0); const leaf = K.CACHE.leafmat || (K.CACHE.leafmat = new T.MeshStandardMaterial({ map: K.leafTex(1), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.7 })); const R = K.rng(9); for (let i = 0; i < 14; i++) { const pl = b.plane(0.3, 0.6, leaf, -0.65 + i * 0.1, 0.72, (R() - 0.5) * 0.4); pl.rotation.y = R() * 3; } };
  P.tank = (b, p) => { b.cyl(0.8, 0.8, 2.6, K.plate('#6b7a82', { wear: 0.9 }), 0, 1.3, 0, { seg: 28 }); for (let i = 0; i < 3; i++) b.cyl(0.83, 0.83, 0.08, steelD(), 0, 0.4 + i * 0.9, 0, { seg: 28 }); b.cyl(0.1, 0.1, 0.5, steel(), 0.4, 2.8, 0.4, { seg: 10 }); b.cyl(0.05, 0.05, 0.6, steel(), 0.82, 0.5, 0, { rz: Math.PI / 2, seg: 8 }); b.cyl(0.09, 0.09, 0.03, K.solid('#d6d0bc', 0.6, 0.2, 'gauge'), 0.0, 1.6, 0.82, { rx: Math.PI / 2, seg: 14 }); b.plane(0.5, 0.2, stencilMat('H2O'), 0, 1.1, 0.82); };
  P.pump = (b, p) => {
    const m = K.plate('#5c7480'), dk = steelD(); b.box(1.2, 0.2, 1.0, dk, 0, 0, 0); b.cyl(0.36, 0.36, 0.7, m, -0.1, 0.55, 0, { seg: 24 }); b.cyl(0.44, 0.44, 0.08, dk, -0.1, 0.9, 0, { seg: 24 }); b.cyl(0.2, 0.2, 0.5, m, 0.45, 0.5, 0, { rz: Math.PI / 2, seg: 16 }); b.cyl(0.09, 0.09, 1.4, steel(), -0.1, 1.6, 0, { seg: 12 });
    b.box(0.5, 0.05, 0.02, K.solid('#0a0806', 0.9, 0, 'crack'), -0.1, 0.62, 0.36); b.plane(0.9, 0.7, new T.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8 }), 0.0, 0.021, 0.7).rotation.x = -Math.PI / 2; b.plane(0.5, 0.2, labelMat('G-9', 'PUMP SEAL', { bg: '#cfc7a8' }), -0.1, 0.4, 0.375);
  };
  P.reactor = (b, p) => {
    const dk = steelD(), m = K.plate('#7a766a', { wear: 0.9 }), core = new T.MeshBasicMaterial({ color: new T.Color(1.5, 0.55, 0.14), toneMapped: false });
    b.cyl(2.1, 2.2, 0.5, dk, 0, 0.25, 0, { seg: 40 }); b.cyl(1.35, 1.5, 1.4, m, 0, 1.2, 0, { seg: 36 }); b.cyl(1.35, 1.35, 0.9, K.solid('#18120e', 0.4, 0.2, 'core_dk'), 0, 2.4, 0, { seg: 36 });
    const ring = b.mesh(new T.CylinderGeometry(1.37, 1.37, 0.34, 40, 1, true), new T.MeshBasicMaterial({ color: new T.Color(1.35, 0.5, 0.12), toneMapped: false, side: T.DoubleSide }), 0, 2.4, 0, { cast: false }); ring.userData.reactorRing = true;
    b.cyl(1.2, 1.35, 1.4, m, 0, 3.55, 0, { seg: 36 }); b.cyl(1.0, 1.2, 0.8, dk, 0, 4.6, 0, { seg: 32 }); b.cyl(0.4, 0.5, 0.8, m, 0, 5.3, 0, { seg: 20 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.box(0.12, 4.2, 0.14, steel(), Math.cos(a) * 1.45, 0.5, Math.sin(a) * 1.45, { ry: -a }); }
    for (const a of [0.6, 2.2, 3.9, 5.4]) { b.cyl(0.22, 0.22, 2.3, m, Math.cos(a) * 2.0, 1.15, Math.sin(a) * 2.0, { seg: 14 }); b.cyl(0.3, 0.3, 0.1, dk, Math.cos(a) * 2.0, 2.3, Math.sin(a) * 2.0, { seg: 14 }); }
    // catwalk ring with rail
    b.mesh(new T.TorusGeometry(2.0, 0.04, 8, 48), steel(), 0, 3.5, 0, { rx: Math.PI / 2 }); b.mesh(new T.TorusGeometry(2.0, 0.02, 8, 48), steel(), 0, 4.2, 0, { rx: Math.PI / 2 });
    b.mesh(new T.RingGeometry(1.4, 2.0, 40), K.plate('#3a3d40', { dark: true }), 0, 3.45, 0, { rx: -Math.PI / 2 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.cyl(0.02, 0.02, 0.75, steel(), Math.cos(a) * 2.0, 3.5, Math.sin(a) * 2.0, { seg: 6 }); }
    b.plane(1.6, 0.4, stencilMat('R-2', { col: 'rgba(230,170,60,0.9)', size: 200 }), 0, 1.4, 1.52).rotation.x = 0;
  };
  P.coupling = (b, p) => {
    const m = K.plate('#8c8f90', { wear: 0.8 }), fl = steelD();
    b.cyl(0.14, 0.14, 1.8, m, 0, 0.9, 0, { seg: 16 }); b.cyl(0.24, 0.24, 0.1, fl, 0, 0.9, 0, { seg: 20 }); b.cyl(0.24, 0.24, 0.1, fl, 0, 1.15, 0, { seg: 20 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.cyl(0.02, 0.02, 0.35, steel(), Math.cos(a) * 0.2, 1.02, Math.sin(a) * 0.2, { seg: 6 }); }
    b.box(0.5, 0.06, 0.5, fl, 0, 0, 0); b.mesh(new T.TorusGeometry(0.18, 0.025, 8, 24), K.solid('#7a2a22', 0.5, 0.4, 'wheel'), 0.28, 0.5, 0, { ry: Math.PI / 2 });
    const drip = b.mesh(new T.CylinderGeometry(0.012, 0.012, 0.3, 6), new T.MeshBasicMaterial({ color: new T.Color(0.5, 0.65, 0.7), transparent: true, opacity: 0.6, toneMapped: false }), 0.14, 0.7, 0.0, { cast: false, dyn: true }); drip.userData.drip = p.id; drip.visible = false;
    b.plane(0.3, 0.12, stencilMat(String(p.id || '').slice(-1).toUpperCase() ? 'LOOP ' + String(p.id).slice(-1).toUpperCase() : 'LOOP', { size: 120 }), 0, 0.5, 0.26);
  };
  P.shield = (b, p) => {        // v0.9x playtest: this block used the orange rock photograph and, under the lamp, read as a boulder in a steel hall; now a dark poured-lead slab with steel collars and hazard bands
    const lead = K.plate('#33383c', { dark: true, wear: 0.25, seams: false }), band = K.solid('#b8902a', 0.7, 0.2, 'hazard_band');
    b.box(1.4, 2.2, 1.0, lead, 0, 0, 0); b.box(1.46, 0.06, 1.06, steelD(), 0, 2.2, 0); b.box(1.46, 0.14, 1.06, steelD(), 0, 0, 0);
    for (const y of [0.55, 0.85, 1.15]) { b.box(1.42, 0.07, 1.02, band, 0, y, 0); } b.plane(0.5, 0.5, stencilMat('!', { col: 'rgba(230,170,40,0.95)', size: 220 }), 0, 1.4, 0.505); };
  P.cart = (b, p) => { b.box(1.2, 0.05, 0.7, steel(), 0, 0.4, 0); for (const sx of [-0.5, 0.5]) for (const sz of [-0.28, 0.28]) b.cyl(0.07, 0.07, 0.05, rubber(), sx, 0.07, sz, { rx: Math.PI / 2, seg: 10 }); b.box(0.04, 0.8, 0.7, steel(), -0.58, 0.4, 0); b.box(0.5, 0.4, 0.4, K.plate('#6e7458', { wear: 1.4 }), 0.1, 0.45, 0); };
  P.pillar = (b, p) => {        // v0.9x playtest: the old '#4a4540' plate let the orange rust photograph through and a lamp turned it into sandstone; now dark painted steel with collars and a base
    const col = K.plate('#2f3438', { dark: true, wear: 0.3, seams: false });
    b.box(0.6, 4.0, 0.6, col, 0, 0, 0);
    for (const y of [0.3, 1.2, 2.1, 3.0, 3.85]) b.box(0.68, 0.1, 0.68, steelD(), 0, y, 0);
    b.box(0.86, 0.14, 0.86, steelD(), 0, 0, 0);
  };
  P.dock = (b, p) => { b.box(0.7, 0.5, 0.2, steelD(), 0, 1.0, 0); b.box(0.12, 0.34, 0.1, K.solid('#ff8a3c', 0.5, 0.2, 'dockslot'), 0, 1.08, 0.12); for (let i = 0; i < 3; i++) b.box(0.05, 0.05, 0.02, led('#6bd39a', 1.3), -0.2 + i * 0.07, 1.4, 0.11, { cast: false }); b.plane(0.5, 0.14, stencilMat('CHARGE'), 0, 0.86, 0.11); };
  P.suitlocker = (b, p) => { b.box(1.2, 2.0, 0.52, steelD(), 0, 0, 0); b.box(1.12, 1.9, 0.04, K.plate('#7a8288', { wear: 0.5 }), 0, 0.04, 0.27); b.plane(0.7, 1.2, glassMat(), 0, 1.0, 0.3, {}); const suit = K.solid('#d6d9d6', 0.6, 0.1, 'suit'); b.sph(0.14, suit, 0, 1.75, 0.1, { sy: 1.15 }); b.box(0.46, 0.7, 0.22, suit, 0, 0.95, 0.08); b.box(0.14, 0.7, 0.14, suit, -0.3, 0.95, 0.08); b.box(0.14, 0.7, 0.14, suit, 0.3, 0.95, 0.08); b.box(0.16, 0.8, 0.16, suit, -0.1, 0.1, 0.08); b.box(0.16, 0.8, 0.16, suit, 0.1, 0.1, 0.08); };
  P.safe = (b, p) => { b.box(0.6, 0.6, 0.52, K.plate('#454a4e', { wear: 0.6, dark: true }), 0, 0.9, 0); b.box(0.54, 0.54, 0.04, K.plate('#5a6066', { wear: 0.5 }), 0, 0.93, 0.28); b.cyl(0.09, 0.09, 0.04, K.solid('#c9cbc4', 0.3, 0.9, 'dial'), -0.1, 1.1, 0.32, { rx: Math.PI / 2, seg: 18 }); b.box(0.16, 0.06, 0.02, led('#e8402a', 1.2), 0.15, 1.1, 0.31, { cast: false }); b.box(0.18, 0.04, 0.05, K.solid('#c9cbc4', 0.3, 0.9, 'dial'), 0.1, 0.8, 0.32); b.box(0.9, 0.9, 0.5, K.plate('#38404a', { dark: true }), 0, 0, 0); };
  P.radio = (b, p) => { b.box(0.8, 1.5, 0.5, steelD(), 0, 0, 0); for (let i = 0; i < 4; i++) { b.cyl(0.07, 0.07, 0.03, K.solid('#d6d0bc', 0.4, 0.6, 'knob'), -0.25 + i * 0.17, 1.1, 0.26, { rx: Math.PI / 2, seg: 12 }); } monitor(b, { x: 0, y: 1.3, z: 0.25, w: 0.5, h: 0.25, tilt: 0, kind: 'cold', col: '#f0c070', mount: 'inset' }); b.box(0.3, 0.1, 0.06, led('#f0a040', 1.2), 0.0, 0.8, 0.26, { cast: false }); };
  P.scope = (b, p) => { b.cyl(0.06, 0.1, 1.0, steelD(), 0, 0.5, 0, { seg: 8 }); b.cyl(0.14, 0.14, 1.1, K.plate('#8a9096', { wear: 0.6 }), 0.25, 1.15, 0, { rz: -0.6, seg: 16 }); b.cyl(0.17, 0.17, 0.12, steelD(), 0.58, 1.38, 0, { rz: -0.6, seg: 16 }); for (const a of [0, 2.1, 4.2]) b.cyl(0.02, 0.02, 1.1, steel(), Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3, { seg: 6, rx: Math.sin(a) * 0.3, rz: -Math.cos(a) * 0.3 }); };
  P.cage = (b, p) => {
    const bar = K.plate('#3a3e40', { dark: true, wear: 0.4 }), cold = new T.MeshBasicMaterial({ color: new T.Color(0.7, 0.85, 1.0), transparent: true, opacity: 0.1, depthWrite: false });
    b.box(2.4, 0.1, 2.4, steelD(), 0, 0, 0); b.box(2.4, 0.1, 2.4, steelD(), 0, 2.7, 0); for (const sx of [-1.15, 1.15]) for (const sz of [-1.15, 1.15]) b.box(0.1, 2.7, 0.1, bar, sx, 0.1, sz);
    for (let i = 0; i < 12; i++) { const x = -1.1 + i * 0.2; b.cyl(0.015, 0.015, 2.6, steel(), x, 1.4, 1.15, { seg: 6 }); b.cyl(0.015, 0.015, 2.6, steel(), x, 1.4, -1.15, { seg: 6 }); b.cyl(0.015, 0.015, 2.6, steel(), 1.15, 1.4, x, { seg: 6 }); b.cyl(0.015, 0.015, 2.6, steel(), -1.15, 1.4, x, { seg: 6 }); }
    b.box(1.2, 1.4, 1.2, K.plate('#2e3236', { dark: true }), 0, 0.1, 0); monitor(b, { x: 0, y: 1.0, z: 0.6, w: 1.0, h: 0.6, tilt: 0, kind: 'cold', col: '#9fd0ff', mount: 'inset' }); b.box(2.3, 2.6, 2.3, cold, 0, 0.1, 0, { cast: false });
    for (let i = 0; i < 5; i++) b.box(0.4, 0.04, 0.4, K.solid('#d6e2ea', 0.6, 0, 'ice'), -0.8 + i * 0.4, 0.12, 1.0 - i * 0.2);
  };
  P.dome = () => {};

  /* ---- wall furniture and fittings ---- */
  P.panel = (b, p) => {
    const dk = steelD(); const fuse = p.kind === 'fuse';
    b.box(fuse ? 1.5 : 0.9, fuse ? 1.1 : 1.0, 0.16, K.plate(fuse ? '#6a7a66' : '#8a7e60', { wear: 1.0 }), 0, 1.0, 0.0, {});
    b.box(fuse ? 1.4 : 0.8, fuse ? 1.0 : 0.9, 0.03, dk, 0, 1.05, 0.09);
    if (fuse) {
      const names = ['LIGHTS', 'DOORS', 'CAMERAS', 'PUMPS', 'COOLING'], leds = [];
      for (let i = 0; i < 5; i++) { const x = -0.56 + i * 0.28; b.cyl(0.05, 0.05, 0.08, K.solid('#c9bfa0', 0.4, 0.5, 'fuseh'), x, 1.15, 0.13, { rx: Math.PI / 2, seg: 10 }); b.box(0.12, 0.12, 0.03, K.solid('#171717', 0.5, 0.3, 'socket'), x, 1.15, 0.11); const l = b.box(0.07, 0.07, 0.03, led('#e8402a', 1.2), x, 1.0, 0.115, { cast: false, dyn: true }); l.userData.fuseLed = i; leds.push(l); b.plane(0.24, 0.07, labelMat(names[i], null, { bg: '#d6d0bc' }), x, 0.88, 0.115); }
      b.refs.push({ k: 'fuseleds', leds });
    } else { for (let i = 0; i < 4; i++) b.box(0.12, 0.12, 0.03, led(i === 2 ? '#e8402a' : '#6bd39a', 1.2), -0.25 + i * 0.17, 1.35, 0.1, { cast: false }); monitor(b, { x: 0, y: 0.98, z: 0.105, w: 0.5, h: 0.3, tilt: 0, kind: 'lock', mount: 'inset' }); }
  };
  P.term = (b, p) => {   // v0.5: a wall terminal on a swing arm with a keyboard shelf (was a box with a plane on it)
    const dk = steelD(), zw = -0.05;
    monitor(b, { x: 0, y: 1.25, z: zw, w: 0.72, h: 0.46, tilt: 0.14, kind: p.screen || 'boot', mount: 'wall' });
    b.box(0.52, 0.03, 0.24, dk, 0, 0.9, zw + 0.12); b.box(0.52, 0.12, 0.02, dk, 0, 0.8, zw + 0.01); keyboard(b, 0, 0.93, zw + 0.13, 0);
  };
  P.board = (b, p) => {
    const big = p.big, kind = p.kind || 'notice', w = big ? 3.4 : kind === 'shrine' ? 1.1 : 1.4, h = big ? 1.5 : 1.0, y = big ? 2.0 : 1.5;
    const c = K.cv(512, 360), g = c.getContext('2d'), R = K.rng(((p.x || 1) * 7 + (p.z || 1) * 3) | 0);
    if (kind === 'banner') { g.fillStyle = '#4a1f1c'; g.fillRect(0, 0, 512, 360); g.fillStyle = '#c9a85a'; g.fillRect(14, 14, 484, 332); g.fillStyle = '#4a1f1c'; g.fillRect(24, 24, 464, 312); g.fillStyle = '#d3b86a'; g.font = '800 54px "Big Shoulders Stencil", sans-serif'; g.textAlign = 'center'; g.fillText('THE COUNCIL', 256, 150); g.fillText('OF THE ARK', 256, 210); g.font = '500 24px "Barlow Semi Condensed", sans-serif'; g.fillText('SIGNED AT LAUNCH, YEAR 0', 256, 270); }
    else if (kind === 'shrine') { g.fillStyle = '#2c2420'; g.fillRect(0, 0, 512, 360); for (let i = 0; i < 9; i++) { g.fillStyle = ['#d8d2b8', '#b8a070', '#9aa090'][i % 3]; g.fillRect(20 + i * 54, 200 + R() * 40, 36, 90); g.fillStyle = '#ffd890'; g.beginPath(); g.arc(38 + i * 54, 188 + R() * 10, 7, 0, 6.3); g.fill(); } g.fillStyle = '#c4b890'; g.font = '700 28px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('THE FIRST PLANTERS', 256, 60); g.font = '500 20px "Barlow Semi Condensed", sans-serif'; g.fillText('seeds and candles', 256, 100); }
    else if (kind === 'menu') { g.fillStyle = '#1e2724'; g.fillRect(0, 0, 512, 360); g.strokeStyle = '#6b5a40'; g.lineWidth = 14; g.strokeRect(7, 7, 498, 346); g.fillStyle = '#e8e4d4'; g.font = '700 30px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'left'; ['RATIONS THIS WEEK', '', 'rice  beans  kale', 'tue: one egg each', 'cells: 1 per head', 'fuse panel B: five slots', 'we have four fuses...'].forEach((t, i) => { g.globalAlpha = 0.9 - (i > 1 ? 0.1 : 0); g.fillText(t, 36, 56 + i * 44); }); }
    else { g.fillStyle = '#6b563c'; g.fillRect(0, 0, 512, 360); for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(30,20,10,' + (0.1 + R() * 0.2) + ')'; g.fillRect(R() * 512, R() * 360, 2 + R() * 4, 2); } const notes = [['ROTAS', 20, 22, 150, 100], ['HARVEST DANCE', 190, 30, 130, 90], ['LOST: glove', 340, 20, 140, 70], ['NIGHT C CANCELLED', 30, 160, 170, 90], ['', 230, 150, 120, 110], ['', 370, 120, 120, 130]]; notes.forEach((n, i) => { g.save(); g.translate(n[1] + n[3] / 2, n[2] + n[4] / 2); g.rotate((R() - 0.5) * 0.12); g.fillStyle = ['#d8d4c0', '#c9c4a8', '#dcd8c8'][i % 3]; g.fillRect(-n[3] / 2, -n[4] / 2, n[3], n[4]); g.fillStyle = '#8a2f48'; g.fillRect(-3, -n[4] / 2 + 4, 6, 6); g.fillStyle = '#10121c'; g.font = '700 17px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(n[0], 0, -n[4] / 2 + 28); for (let l = 0; l < 4; l++) g.fillRect(-n[3] / 2 + 10, -n[4] / 2 + 40 + l * 11, (n[3] - 20) * (0.5 + R() * 0.5), 2); if (i === 5 && p.i) { g.fillStyle = '#b0214f'; g.fillRect(-n[3] / 2 + 8, n[4] / 2 - 20, 60, 8); } g.restore(); }); }
    const t = K.tex(c, { clamp: true }), mt = new T.MeshStandardMaterial({ map: t, roughness: 0.85, metalness: 0 });
    b.box(w + 0.08, h + 0.08, 0.05, steelD(), 0, y - h / 2 - 0.04, 0); b.plane(w, h, mt, 0, y, 0.027);
  };
  P.sign = (b, p) => { const y = p.y || 2.3; b.box(1.2, 0.34, 0.04, steelD(), 0, y - 0.17, 0); b.plane(1.14, 0.285, labelMat(p.text || 'SIGN', p.sub, {}), 0, y, 0.022); void y; };
  P.screen = (b, p) => {
    if (p.kind === 'sciwall') {
      const c = K.cv(1024, 576), g = c.getContext('2d'); g.fillStyle = '#0b0f0e'; g.fillRect(0, 0, 1024, 576); g.strokeStyle = '#f1b770'; g.fillStyle = '#f1b770'; g.font = '800 40px "Big Shoulders Stencil", sans-serif'; g.fillText('SHIP SCIENCE TREE', 24, 52); g.globalAlpha = 0.5; g.fillRect(24, 64, 976, 2); g.globalAlpha = 1;
      const br = ['HULL', 'DRIVE', 'ECOLOGY', 'MEDICINE', 'NAVIGATION', 'SOCIAL', 'SIGNAL']; br.forEach((n, i) => { const y = 100 + i * 66; g.font = '700 22px "Barlow Semi Condensed", sans-serif'; g.fillText(n, 24, y + 20); for (let k = 0; k < 4; k++) { g.globalAlpha = 0.9; g.strokeRect(190 + k * 150, y, 110, 40); if (k < 3) { g.beginPath(); g.moveTo(300 + k * 150, y + 20); g.lineTo(340 + k * 150, y + 20); g.stroke(); } g.globalAlpha = 0.25; g.fillRect(192 + k * 150, y + 2, 106 * (k === 0 ? 0.8 : 0.1), 36); g.globalAlpha = 1; } });
      const t = K.tex(c, { clamp: true }); b.box(3.4, 1.9, 0.12, steelD(), 0, 0.5, 0); b.plane(3.2, 1.8, new T.MeshBasicMaterial({ map: t, toneMapped: false, color: new T.Color(0.8, 0.8, 0.8) }), 0, 1.45, 0.07); return;
    }
    monitor(b, { x: 0, y: 1.3, z: -0.04, w: 1.0, h: 0.62, tilt: 0.1, kind: p.screen || 'boot', mount: 'wall' });
  };
  P.window = () => {};   // cut into the wall by rooms3d
  P.cam = (b, p) => {
    const dk = steelD(); const g = new T.Group(); g.userData.dyn = true; g.userData.camNode = true; b.g.add(g); g.position.set(0, p.y || 2.6, 0);
    const mk = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    mk(new T.CylinderGeometry(0.05, 0.05, 0.14, 10), dk, 0, 0.06, 0); mk(new T.BoxGeometry(0.16, 0.14, 0.3), dk, 0, -0.02, 0.1); const lens = mk(new T.CylinderGeometry(0.04, 0.05, 0.06, 12), K.solid('#05080c', 0.1, 0.8, 'lens'), 0, -0.02, 0.28); lens.rotation.x = Math.PI / 2;
    const eye = mk(new T.SphereGeometry(0.014, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(2.2, 0.2, 0.1), toneMapped: false }), 0.05, 0.03, 0.2); g.userData.eye = eye; g.userData.room = p.id; b.refs.push({ k: 'cam', node: g, id: p.id });
  };
  P.vent = (b, p) => { const w = p.kind === 'duct' ? 1.1 : 0.7, h = p.kind === 'duct' ? 0.6 : 0.4, y = p.kind === 'duct' ? 0.9 : 0.3; b.box(w + 0.06, h + 0.06, 0.05, steelD(), 0, y, 0); for (let i = 0; i < 7; i++) b.box(w - 0.04, 0.025, 0.04, K.solid('#06080a', 0.8, 0.2, 'slat'), 0, y - h / 2 + 0.06 + i * (h / 7), 0.035); b.box(w, h, 0.01, K.solid('#020303', 1, 0, 'ventdark'), 0, y, 0.026); };
  /* a wall beacon that stays alive on the emergency loop: red lens in a cage (its light is a `self` entry in the room's lights) */
  P.beacon = (b, p) => {
    const y = p.y || 3.0; b.box(0.26, 0.26, 0.08, steelD(), 0, y - 0.13, 0.04);
    b.cyl(0.1, 0.1, 0.14, K.emit('#ff3a22', 2.2, 'beaconlens'), 0, y - 0.07, 0.17, { seg: 14, rx: Math.PI / 2, cast: false });
    for (const a of [-0.07, 0, 0.07]) b.box(0.012, 0.2, 0.012, steel(), a, y - 0.1, 0.27, { cast: false });
  };
  P.strip = (b, p) => { b.box(p.len || 1.2, 0.05, 0.16, steelD(), 0, p.y || 2.7, 0); b.box((p.len || 1.2) - 0.08, 0.02, 0.1, led('#ffe9c4', 1.1), 0, (p.y || 2.7) - 0.02, 0, { cast: false }); };
  P.pipe = (b, p) => {
    const len = p.len || 3, y = p.y || 2.5, m = K.plate('#7b7f80', { wear: 1.2, tile: 1.5 }), dk = steelD(); const g = new T.CylinderGeometry(0.07, 0.07, len, 12); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.44 / 1.5, uv.getY(i) * len / 1.5);
    const m1 = b.mesh(g, m, len / 2, y, 0, { rz: Math.PI / 2 });
    const g2 = new T.CylinderGeometry(0.045, 0.045, len, 10); b.mesh(g2, K.plate('#8a5a3a', { wear: 1.0 }), len / 2, y + 0.16, 0.05, { rz: Math.PI / 2 }); void m1;
    for (let x = 0.3; x < len; x += 1.4) { b.box(0.06, 0.28, 0.1, dk, x, y - 0.14, 0.03); b.cyl(0.09, 0.09, 0.05, dk, x, y, 0, { rz: Math.PI / 2, seg: 12 }); }
  };
  P.hatch = () => {};
  P.lever = (b, p) => { b.box(0.3, 0.5, 0.06, K.plate('#8a7a2a', { wear: 1.2 }), 0, 1.0, 0); b.box(0.04, 0.3, 0.05, K.solid('#b0214f', 0.5, 0.2, 'redlever'), 0, 1.0, 0.07); b.sph(0.045, K.solid('#b0214f', 0.4, 0.2, 'redlever2'), 0, 1.16, 0.07); b.plane(0.28, 0.1, stencilMat('PULL', { col: 'rgba(250,240,200,0.9)', size: 150 }), 0, 1.3, 0.035); };
  P.decal = (b, p) => {
    if (p.kind === 'seep') { const m = new T.MeshStandardMaterial({ color: 0x0d1418, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.85 }); b.plane(1.3, 0.9, m, 0, 0.012, 0).rotation.x = -Math.PI / 2; return; }
    const c = K.cv(256, 256), g = c.getContext('2d'); g.strokeStyle = 'rgba(210,205,190,0.5)'; for (let i = 0; i < 24; i++) { g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(40 + (i * 37) % 180, 60 + (i * 53) % 150); g.lineTo(60 + (i * 41) % 180, 90 + (i * 29) % 150); g.stroke(); } g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.strokeRect(40, 40, 176, 176); g.beginPath(); g.moveTo(40, 40); g.lineTo(216, 216); g.stroke();
    b.plane(1.0, 1.0, new T.MeshBasicMaterial({ map: K.tex(c, { clamp: true }), transparent: true, depthWrite: false, toneMapped: false, color: new T.Color(0.6, 0.6, 0.58), polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.012, 0).rotation.x = -Math.PI / 2;
  };
  P.cable = (b, p) => { const len = p.len || 3, y = p.y || 0.03, m = rubber(); for (let k = 0; k < 3; k++) b.mesh(new T.CylinderGeometry(0.015, 0.015, len, 6), m, len / 2, y + k * 0.025, (k - 1) * 0.04, { rz: Math.PI / 2 }); };
  P.scratch = (b, p) => {      // session 6: tally marks (four strokes and the one across them, five times), thick enough to survive being minified: the old 2 px hairlines were a moire of violet stripes at 2 to 5 m (seen in the eye walk, ring A)
    const c = K.cv(1024, 512), g = c.getContext('2d'); g.lineCap = 'round'; let sd = 5; const R = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }; g.strokeStyle = 'rgba(214,220,226,0.82)'; g.lineWidth = 7;
    for (let gp = 0; gp < 5; gp++) { const x0 = 70 + gp * 190; for (let i = 0; i < 4; i++) { const x = x0 + i * 30 + (R() - 0.5) * 6; g.beginPath(); g.moveTo(x + 4, 90 + R() * 14); g.lineTo(x - 6, 330 + R() * 24); g.stroke(); } g.beginPath(); g.moveTo(x0 - 24, 300 + R() * 10); g.lineTo(x0 + 120, 120 + R() * 10); g.stroke(); }
    const w = p.w || 1.6; b.plane(w, w * 0.5, new T.MeshBasicMaterial({ map: K.tex(c, { clamp: true }), transparent: true, depthWrite: false, toneMapped: false, color: new T.Color(0.7, 0.72, 0.74), polygonOffset: true, polygonOffsetFactor: -2 }), 0, 1.3, 0.012); };
  /* v0.41: the cold-store hatch (it was drawn as 'INNER DOOR' in a bright frame and read as the exit). A dull bolted hatch with a wheel, hazard bars and a cold label: not a way out. */
  P.vdoor = (b, p) => { b.box(1.5, 2.0, 0.14, K.plate('#4a525a', { wear: 1.2, dark: true }), 0, 0, 0); b.box(1.62, 0.1, 0.18, steelD(), 0, 2.0, 0); b.box(0.08, 2.0, 0.18, steelD(), -0.8, 0, 0); b.box(0.08, 2.0, 0.18, steelD(), 0.8, 0, 0);
    for (let i = 0; i < 8; i++) b.cyl(0.025, 0.025, 0.03, steel(), (i < 4 ? -0.66 : 0.66), 0.2 + (i % 4) * 0.52, 0.09, { seg: 8, rx: Math.PI / 2 });
    b.mesh(new T.TorusGeometry(0.2, 0.028, 8, 24), K.solid('#7a2a24', 0.6, 0.4, 'wheelr'), 0, 1.15, 0.1); for (let i = 0; i < 4; i++) b.cyl(0.018, 0.018, 0.4, steel(), 0, 1.15, 0.1, { seg: 6, rz: i * 0.785 });
    b.plane(1.0, 0.22, stencilMat('COLD STORE', { size: 120, col: 'rgba(150,200,230,0.85)' }), 0, 1.72, 0.075); b.plane(1.1, 0.3, stencilMat('KEEP SEALED', { col: 'rgba(214,206,176,0.7)', size: 110 }), 0, 0.5, 0.075); };
  P.mist = () => {};
  P.npcspot = () => {};

  root.PassageProps = { P, Builder, setup(lib) { T = lib.T; } };
})(window);
