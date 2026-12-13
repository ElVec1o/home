/* Landfall: the building kit. Buildings are assembled from modules (storey stacks with a ground floor, a body and a crown; trims: plinth, floor bands, cornice,
   corner fins and parapets; balconies; awnings and doors; roof clutter: tanks, units, panels, dishes, stair heads, gardens, masts; vaults, gables, wedges,
   lathe-turned towers and tanks), each type in three skins (palette, height, roof kit). One merged geometry per type and skin, drawn instanced.
   Every geometry has position, normal, uv (in bays and floors, for the facade atlas), aStyle (atlas cell) and color (a paint tint).
   1 unit = 1 tile = 6 m. Origin: centre of the footprint, ground level; the front faces +z. Pictures only. */
(function () {
  'use strict';
  const ST = () => window.LTex.STYLE;
  const BAY = 0.5, FLOOR = 0.5, ROOF = 0.5;
  const LITE = !!(window.Mobile && window.Mobile.phone);              // TUNING: phones get the kit without balconies, sills, fins and most roof clutter, and one skin per type
  const SKINS = LITE ? 1 : 3;                                        // TUNING: skins (palette, height, roof kit) per building type
  let T = null, merge = null;
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  /* a part: make the shape, turn it, move it, then work out the atlas coordinates from where it ended up.
     o: style (wall cell), roof (cell for faces turned up), col (tint), mode ('round' for tubes, 'sphere' for domes), fit (stretch one cell over the part: signs),
     rthr (how flat a face must be to count as roof; 0.3 for pitched roofs) */
  function part(geo, o) {
    o = o || {};
    if (o.rx) geo.rotateX(o.rx); if (o.rz) geo.rotateZ(o.rz); if (o.ry) geo.rotateY(o.ry);
    geo.translate(o.x || 0, o.y || 0, o.z || 0);
    geo = geo.index ? geo.toNonIndexed() : geo;
    const p = geo.attributes.position, n = geo.attributes.normal, uv0 = geo.attributes.uv, c = p.count;
    const st = new Float32Array(c), col = new Float32Array(c * 3), uv = new Float32Array(c * 2);
    const tint = new T.Color(o.col || '#ffffff'), S = ST(), wall = o.style == null ? S.plaster : o.style, roof = o.roof == null ? S.roofGravel : o.roof, rthr = o.rthr || 0.75;
    const circ = (o.circ || 1) / BAY;
    let bb = null; if (o.fit) { geo.computeBoundingBox(); bb = geo.boundingBox; }
    for (let i = 0; i < c; i++) {
      if (bb) { const nx = n.getX(i), nz = n.getZ(i), X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), w = Math.max(1e-4, bb.max.x - bb.min.x), d = Math.max(1e-4, bb.max.z - bb.min.z), h = Math.max(1e-4, bb.max.y - bb.min.y);
        const u = Math.abs(nz) >= Math.abs(nx) ? (nz > 0 ? (X - bb.min.x) / w : 1 - (X - bb.min.x) / w) : (nx > 0 ? 1 - (Z - bb.min.z) / d : (Z - bb.min.z) / d);
        st[i] = Math.abs(n.getY(i)) > 0.75 ? S.metal : wall; uv[i * 2] = Math.min(0.999, Math.max(0.001, u)); uv[i * 2 + 1] = Math.min(0.999, Math.max(0.001, (Y - bb.min.y) / h));
        col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b; continue; }
      const ny = n.getY(i), roofy = o.mode !== 'sphere' && ny > rthr;
      if (roofy || (o.mode !== 'sphere' && ny < -rthr)) { st[i] = roof; uv[i * 2] = p.getX(i) / ROOF; uv[i * 2 + 1] = p.getZ(i) / ROOF; }
      else {
        st[i] = wall;
        if (o.mode === 'round' || o.mode === 'sphere') { uv[i * 2] = uv0.getX(i) * circ; uv[i * 2 + 1] = (o.mode === 'sphere' ? uv0.getY(i) * circ * 0.6 : p.getY(i) / FLOOR); }
        else { uv[i * 2] = (-n.getZ(i) * p.getX(i) + n.getX(i) * p.getZ(i)) / BAY; uv[i * 2 + 1] = p.getY(i) / FLOOR; }
      }
      col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b;
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('aStyle', new T.BufferAttribute(st, 1)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    return geo;
  }
  const box = (w, h, d, x, y, z, o) => part(new T.BoxGeometry(w, h, d), Object.assign({ x, y: y + h / 2, z }, o));
  const cyl = (rt, rb, h, x, y, z, o, seg) => part(new T.CylinderGeometry(rt, rb, h, seg || 16), Object.assign({ x, y: y + h / 2, z, mode: 'round', circ: Math.PI * (rt + rb) }, o));
  const dome = (r, x, y, z, o) => part(new T.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), Object.assign({ x, y, z, mode: 'sphere', circ: Math.PI * 2 * r }, o));
  const half = (r, len, x, y, z, o) => { const g = new T.CylinderGeometry(r, r, len, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); return part(g, Object.assign({ x, y, z, mode: 'round', circ: Math.PI * r * 2 }, o)); };  // barrel vault along x, flat side down
  const vaultZ = (r, len, x, y, z, o) => { const g = new T.CylinderGeometry(r, r, len, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); return part(g, Object.assign({ x, y, z, mode: 'round', circ: Math.PI * r * 2 }, o)); };  // the same along z
  const lathe = (pts, x, y, z, o, seg) => part(new T.LatheGeometry(pts.map(([r, h]) => new T.Vector2(r, h)), seg || 20), Object.assign({ x, y, z, mode: 'round', circ: Math.PI * 2 * (pts.reduce((m, q) => Math.max(m, q[0]), 0) * 0.8) }, o));
  const sign = (w, h, x, y, z, id, o) => part(new T.BoxGeometry(w, h, 0.035), Object.assign({ x, y: y + h / 2, z, style: id, roof: ST().metal, fit: true, col: '#ffffff' }, o));
  /* a gable roof: ridge along x, eaves at y, width w (x), depth d (z), rise h */
  function gable(w, h, d, x, y, z, o) {
    const A = [-w / 2, 0, d / 2], B = [w / 2, 0, d / 2], C = [w / 2, 0, -d / 2], D = [-w / 2, 0, -d / 2], R1 = [-w / 2, h, 0], R2 = [w / 2, h, 0], v = [];
    const tri = (a, b, c) => v.push(...a, ...b, ...c);
    tri(A, B, R2); tri(A, R2, R1); tri(D, R1, R2); tri(D, R2, C); tri(A, R1, D); tri(B, C, R2); tri(A, D, C); tri(A, C, B);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return part(g, Object.assign({ x, y, z, rthr: 0.3, roof: ST().roofSheet }, o));
  }
  /* a wedge: a box whose back edge is higher by dh (a mono-pitch or sawtooth roof) */
  function wedge(w, h, d, dh, x, y, z, o) {
    const g = new T.BoxGeometry(w, h, d); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getZ(i) < 0) p.setY(i, p.getY(i) + dh);
    g.deleteAttribute('normal'); const ng = g.toNonIndexed(); ng.computeVertexNormals();
    return part(ng, Object.assign({ x, y: y + h / 2, z, rthr: 0.15 }, o));
  }
  const done = (list) => { const g = merge(list.filter(Boolean), false); g.computeBoundingBox(); return g; };

  /* ---------- modules ---------- */
  /* a storey stack: ground floor (style g), body (style m), crown floor (style t). Returns the top y. o.col tints the body, o.gcol the ground floor. */
  function stack(L, w, d, x, z, y0, floors, o) {
    const S = ST(); floors = Math.max(1, floors | 0);
    const g = o.ground == null ? o.mid : o.ground, hg = o.hg || FLOOR, body = floors - 1 - (o.top != null && floors > 3 ? 1 : 0), roof = o.roof == null ? S.roofGravel : o.roof;
    L.push(box(w, hg, d, x, y0, z, { style: g, roof: S.roofGravel, col: o.gcol || o.col }));
    let y = y0 + hg;
    if (body > 0) { L.push(box(w, body * FLOOR, d, x, y, z, { style: o.mid, roof, col: o.col })); y += body * FLOOR; }
    if (o.top != null && floors > 3) { L.push(box(w, FLOOR, d, x, y, z, { style: o.top, roof, col: o.tcol || o.col })); y += FLOOR; }
    return y;
  }
  const plinth = (L, w, d, x, z, y0, col) => L.push(box(w + 0.04, 0.05, d + 0.04, x, y0, z, { style: ST().armour, roof: ST().roofGravel, col: col || '#8a8a84' }));
  const band = (L, w, d, x, z, y, col, hh) => L.push(box(w + 0.035, hh || 0.025, d + 0.035, x, y, z, { style: ST().armour, roof: ST().roofWhite, col: col || '#d8d2c4' }));
  const fins = (L, w, d, x, z, y0, h, col) => { if (LITE) return; for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.push(box(0.04, h, 0.04, x + sx * (w / 2 + 0.005), y0, z + sz * (d / 2 + 0.005), { style: ST().concrete, roof: ST().roofGravel, col: col || '#cfcabc' })); };
  const parapet = (L, w, d, x, z, y, col, hh) => { const t = 0.03, H = hh || 0.06, o = { style: ST().armour, roof: ST().roofGravel, col: col || '#b8b2a4' };
    L.push(box(w, H, t, x, y, z + d / 2 - t / 2, o)); L.push(box(w, H, t, x, y, z - d / 2 + t / 2, o)); L.push(box(t, H, d - 2 * t, x + w / 2 - t / 2, y, z, o)); L.push(box(t, H, d - 2 * t, x - w / 2 + t / 2, y, z, o)); };
  /* balconies along the front (+z): a slab and a rail per bay, on every floor from y0 */
  function balconies(L, w, d, x, z, y0, floors, o) {
    if (LITE) return; o = o || {}; const n = Math.max(1, Math.round(w / 0.3)), bw = Math.min(0.22, w / n - 0.04), S = ST();
    for (let f = o.from == null ? 1 : o.from; f < floors; f += o.every || 1) for (let i = 0; i < n; i++) {
      const bx = x - w / 2 + (i + 0.5) * w / n, by = y0 + f * FLOOR;
      L.push(box(bw, 0.016, 0.1, bx, by, z + d / 2 + 0.05, { style: S.armour, roof: S.roofGravel, col: o.slab || '#d8d2c4' }));
      L.push(box(bw, 0.07, 0.01, bx, by + 0.016, z + d / 2 + 0.098, { style: S.glass, roof: S.roofSheet, col: o.rail || '#cfe0e6' }));
    }
  }
  const awning = (L, w, x, z, y, col, depth) => L.push(part(new T.BoxGeometry(w, 0.015, depth || 0.12), { x, y: y + 0.03, z, rx: 0.32, style: ST().fabric, roof: ST().fabric, col: col || '#c0603c' }));
  const door = (L, x, z, y, col) => L.push(box(0.1, 0.17, 0.03, x, y, z, { style: ST().armour, roof: ST().roofGravel, col: col || '#4a4a46' }));
  /* roof clutter: r() gives repeatable numbers for this type and skin. (x, z) and (w, d) are the roof; lite keeps two pieces */
  function roofKit(L, w, d, x, y, z, r, o) {
    o = o || {}; const S = ST(), n = LITE ? 2 : 3 + ((r(90) * 3) | 0), ax = Math.max(0.05, w / 2 - 0.11), az = Math.max(0.05, d / 2 - 0.11);
    for (let k = 0; k < n; k++) {
      const px = x + (r(91 + k) * 2 - 1) * ax, pz = z + (r(101 + k) * 2 - 1) * az, kind = (r(111 + k) * (o.solar === false ? 6 : 8)) | 0;
      if (kind === 0) { L.push(cyl(0.07, 0.07, 0.15, px, y + 0.07, pz, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 10)); for (const q of [-1, 1]) L.push(box(0.012, 0.07, 0.012, px + q * 0.05, y, pz, { style: S.metal, roof: S.roofSheet, col: '#777' })); }
      else if (kind === 1) { for (let i = 0; i < 3; i++) L.push(box(0.09, 0.055, 0.07, px + i * 0.1 - 0.1, y, pz, { style: S.metal, roof: S.roofSheet, col: i % 2 ? '#cfcfc6' : '#b8bcb8' })); }
      else if (kind === 2) { L.push(box(0.15, 0.1, 0.15, px, y, pz, { style: S.armour, roof: S.roofGravel, col: '#a8a49a' })); }
      else if (kind === 3) { L.push(part(new T.SphereGeometry(0.055, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), { x: px, y: y + 0.07, z: pz, rx: -0.9, mode: 'sphere', circ: 1, style: S.roofWhite })); L.push(cyl(0.008, 0.008, 0.07, px, y, pz, { style: S.metal, roof: S.roofSheet, col: '#aaa' }, 5)); }
      else if (kind === 4) { L.push(cyl(0.008, 0.008, 0.3 + r(121 + k) * 0.3, px, y, pz, { style: S.metal, roof: S.roofSheet, col: '#d8d8d8' }, 5)); L.push(box(0.025, 0.025, 0.025, px, y + 0.3 + r(121 + k) * 0.3, pz, { style: S.metal, roof: S.roofSheet, col: '#d33' })); }
      else if (kind === 5) { L.push(box(0.2, 0.025, 0.16, px, y, pz, { style: S.roofWhite, roof: S.roofWhite, col: '#4f8a3a' })); L.push(cyl(0, 0.04, 0.1, px - 0.04, y + 0.02, pz, { style: S.roofWhite, roof: S.roofWhite, col: '#2f6a32' }, 6)); L.push(cyl(0, 0.035, 0.08, px + 0.05, y + 0.02, pz + 0.02, { style: S.roofWhite, roof: S.roofWhite, col: '#3f7a38' }, 6)); }
      else { for (let i = 0; i < 2; i++) L.push(part(new T.BoxGeometry(0.22, 0.015, 0.12), { x: px, y: y + 0.07, z: pz + i * 0.16 - 0.06, rx: -0.5, style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); }
    }
  }
  const palette = (list, k) => list[(k * list.length) | 0];
  const HOUSE_COLS = ['#ffffff', '#f7e0c8', '#e4eef6', '#f2d4c0', '#f0e8d4', '#d8e6dc', '#fbe9d2'];

  /* ---------- housing ---------- */
  const HOUSE_TYPES = [8, 8, 8];                                    // types per level; each comes in SKINS skins
  function housing(level, type, skin, v) {
    const S = ST(), r = (k) => hash(v, k), L = [], paint = palette(HOUSE_COLS, r(1)), pick = (k) => ['#c2562f', '#3e7a84', '#d8d2c0', '#8a5a3a', '#5f7f52', '#b8932c'][(r(k) * 6) | 0];
    const dh = skin;                                                 // a skin adds up to two floors
    if (level === 1) {
      if (type === 0) {                      // two prefab modules with fabric vaults, a porch step and a heat pump
        const sw = r(2) < 0.5 ? 1 : -1;
        L.push(box(0.5, 0.42, 0.62, -0.18 * sw, 0, 0, { style: r(3) < 0.5 ? S.plaster : S.terra, roof: S.roofWhite, col: paint }));
        L.push(half(0.26, 0.5, 0.24 * sw, 0.04, -0.18, { style: S.fabric, col: '#ffffff' })); L.push(half(0.26, 0.5, 0.24 * sw, 0.04, 0.2, { style: S.fabric, col: '#f0e8dc' }));
        L.push(box(0.14, 0.3, 0.14, 0.02 * sw, 0, 0.34, { style: S.metal, roof: S.roofSheet, col: '#9aa' })); L.push(box(0.16, 0.05, 0.1, -0.18 * sw, 0, 0.36, { style: S.armour, roof: S.roofGravel, col: '#aaa' }));
        L.push(box(0.12, 0.1, 0.1, -0.4 * sw, 0, 0.1, { style: S.metal, roof: S.roofSheet, col: '#d8d8d0' })); L.push(cyl(0.012, 0.012, 0.45, -0.3 * sw, 0.42, -0.2, { style: S.metal, roof: S.roofSheet, col: '#bbb' }, 6));
      } else if (type === 1) {               // shipping containers, two below and one across the top, with an outside stair
        const c1 = pick(10), c2 = pick(11), c3 = pick(12);
        L.push(box(0.36, 0.24, 0.8, -0.2, 0, 0, { style: S.container, roof: S.roofSheet, col: c1 })); L.push(box(0.36, 0.24, 0.8, 0.2, 0, 0, { style: S.container, roof: S.roofSheet, col: c2 }));
        L.push(box(0.8, 0.24, 0.34, 0, 0.24, -0.1 + r(13) * 0.2, { style: S.container, roof: S.roofSheet, col: c3 }));
        for (let i = 0; i < 5; i++) L.push(box(0.1, 0.03, 0.06, 0.46, i * 0.05, 0.3 - i * 0.04, { style: S.metal, roof: S.roofSheet, col: '#777' }));
        L.push(box(0.012, 0.3, 0.012, 0.4, 0.24, 0.28, { style: S.metal, roof: S.roofSheet, col: '#bbb' })); L.push(cyl(0.012, 0.012, 0.35, -0.3, 0.48, 0.05, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6));
      } else if (type === 2) {               // inflated pods joined by tubes
        L.push(dome(0.26, -0.22, 0, -0.12, { style: S.fabric, roof: S.roofWhite, col: '#ffffff' })); L.push(dome(0.2, 0.2, 0, -0.18, { style: S.fabric, roof: S.roofWhite, col: '#f0e8dc' })); L.push(dome(0.17, 0.02, 0, 0.26, { style: S.fabric, roof: S.roofWhite, col: '#e6efe8' }));
        L.push(part(new T.CylinderGeometry(0.045, 0.045, 0.3, 8), { x: -0.02, y: 0.07, z: -0.15, rz: Math.PI / 2, mode: 'round', circ: 0.28, style: S.fabric, col: '#dcd6c8' }));
        L.push(part(new T.CylinderGeometry(0.045, 0.045, 0.34, 8), { x: -0.1, y: 0.07, z: 0.08, rx: Math.PI / 2, ry: 0.5, mode: 'round', circ: 0.28, style: S.fabric, col: '#dcd6c8' })); L.push(cyl(0.012, 0.012, 0.3, 0.2, 0.2, -0.18, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6));
      } else if (type === 3) {               // a cube prefab with a solar roof and an awning
        L.push(box(0.62, 0.4, 0.56, 0, 0, 0, { style: r(14) < 0.5 ? S.plaster : S.strip, roof: S.roofWhite, col: paint }));
        L.push(part(new T.BoxGeometry(0.62, 0.025, 0.3), { x: 0, y: 0.5, z: -0.12, rx: -0.45, style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(part(new T.BoxGeometry(0.62, 0.025, 0.3), { x: 0, y: 0.5, z: 0.12, rx: 0.15, style: S.roofSolar, roof: S.roofSolar, col: '#cde' }));
        awning(L, 0.34, 0, 0.35, 0.24, '#b0502e'); L.push(cyl(0.07, 0.07, 0.2, 0.3, 0, -0.42, { style: S.metal, roof: S.roofSheet, col: '#9ab' }, 10));
      } else if (type === 4) {               // a regolith-bermed shelter with a door and a vent
        L.push(part(new T.SphereGeometry(0.56, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.42, 0.95), { y: 0, mode: 'sphere', circ: 1.5, style: S.armour, roof: S.roofGravel, col: '#a07a5e' }));
        L.push(box(0.26, 0.2, 0.2, 0, 0, 0.44, { style: S.armour, roof: S.roofGravel, col: '#9a9a92' })); L.push(cyl(0.025, 0.025, 0.22, -0.2, 0.18, -0.1, { style: S.metal, roof: S.roofSheet, col: '#aaa' }, 6)); L.push(box(0.2, 0.012, 0.14, 0.18, 0.22, -0.05, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' }));
      } else if (type === 5) {               // a hab with a lean-to greenhouse, a water tank and a washing line
        L.push(box(0.5, 0.4, 0.5, -0.12, 0, -0.1, { style: S.terra, roof: S.roofWhite, col: paint }));
        const g = new T.CylinderGeometry(0.2, 0.2, 0.5, 12, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); L.push(part(g, { x: 0.0, y: 0, z: 0.28, mode: 'round', circ: 1.2, style: S.glass, col: '#fff' }));
        L.push(cyl(0.08, 0.08, 0.26, 0.34, 0, -0.3, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 10)); L.push(box(0.012, 0.16, 0.012, -0.4, 0, 0.32, { style: S.metal, roof: S.roofSheet, col: '#999' })); L.push(box(0.012, 0.16, 0.012, 0.0, 0, 0.5, { style: S.metal, roof: S.roofSheet, col: '#999' }));
      } else if (type === 6) {               // three small cabins with pitched roofs, side by side, each with a porch
        for (let i = 0; i < 3; i++) { const cx = -0.3 + i * 0.3, hh = 0.2 + 0.04 * (i === 1 ? 1 : 0); L.push(box(0.26, hh, 0.5, cx, 0, 0, { style: [S.teal, S.ochre, S.rose][(i + (skin | 0)) % 3], roof: S.roofSheet, col: '#ffffff' })); L.push(gable(0.28, 0.14, 0.54, cx, hh, 0, { col: ['#8a5a3a', '#6a7a82', '#a14a34'][(i + (r(5) * 3 | 0)) % 3], style: S.roofSheet })); L.push(box(0.1, 0.02, 0.1, cx, 0, 0.3, { style: S.armour, roof: S.roofGravel, col: '#9a9890' })); }
      } else {                               // a two-storey stack of prefab cubes with an outside stair and a roof deck
        L.push(box(0.6, 0.26, 0.5, 0, 0, 0, { style: S.strip, roof: S.roofGravel, col: paint })); L.push(box(0.46, 0.26, 0.42, 0.06, 0.26, 0, { style: S.teal, roof: S.roofGravel, col: '#ffffff' }));
        for (let i = 0; i < 6; i++) L.push(box(0.09, 0.025, 0.06, -0.32, i * 0.045, 0.1 + i * 0.03, { style: S.metal, roof: S.roofSheet, col: '#777' }));
        parapet(L, 0.46, 0.42, 0.06, 0, 0.52, '#d8d2c4', 0.05); L.push(box(0.14, 0.04, 0.1, 0.18, 0.52, -0.05, { style: S.fabric, roof: S.fabric, col: '#c0603c' }));
      }
    } else if (level === 2) {
      const fl = (a) => a + dh, col = paint;
      if (type === 0) {                      // four-storey block with a stepped top and a water tank
        const f = fl(3), w1 = 0.8, d1 = 0.64, top = stack(L, w1, d1, 0, 0, 0, f, { mid: r(6) < 0.5 ? S.strip : S.plaster, ground: S.shop, col, gcol: '#e6e0d2' });
        plinth(L, w1, d1, 0, 0, 0); band(L, w1, d1, 0, 0, FLOOR + 0.0, '#e0d8c8'); fins(L, w1, d1, 0, 0, 0, top);
        L.push(box(0.56, 0.5, 0.4, -0.08 + r(7) * 0.16, top, 0, { style: S.strip, roof: S.roofGravel, col })); parapet(L, w1, d1, 0, 0, top, '#c8c2b4'); balconies(L, w1 - 0.1, d1, 0, 0, 0, f, { rail: '#9fc4d2' });
        awning(L, 0.7, 0, d1 / 2 + 0.05, 0.1, ['#b0502e', '#2c6f9a', '#c8982c'][(r(2) * 3) | 0]); roofKit(L, w1, d1, 0, top, 0, r);
        L.push(cyl(0.1, 0.1, 0.24, 0.26, top, 0.2, { style: S.metal, roof: S.roofSheet, col: '#8a9' }, 10));
      } else if (type === 1) {               // a U-shaped block round a courtyard with a shade sail and a tree
        const f = fl(2) + 1, o = { mid: S.strip, ground: S.plaster, col: paint }, hh = f * FLOOR;
        stack(L, 0.9, 0.28, 0, -0.31, 0, f, o); stack(L, 0.28, 0.62, -0.31, 0.14, 0, f, Object.assign({}, o, { mid: S.terra })); stack(L, 0.28, 0.62, 0.31, 0.14, 0, f, o);
        L.push(part(new T.BoxGeometry(0.34, 0.012, 0.34), { x: 0, y: 0.34, z: 0.14, rx: 0.12, style: S.fabric, roof: S.fabric, col: '#c0603c' })); L.push(cyl(0.014, 0.02, 0.2, 0.0, 0, 0.3, { style: S.metal, col: '#6a4a30' }, 5)); L.push(cyl(0, 0.1, 0.22, 0.0, 0.2, 0.3, { style: S.roofWhite, roof: S.roofWhite, col: '#3f7a38' }, 7));
        parapet(L, 0.9, 0.28, 0, -0.31, hh, '#c8c2b4'); roofKit(L, 0.9, 0.28, 0, hh, -0.31, r); L.push(box(0.9, 0.04, 0.04, 0, hh * 0.5, -0.46, { style: S.metal, roof: S.roofSheet, col: '#7d3423' }));
      } else if (type === 2) {               // a slab with a stair tower and rows of balconies
        const f = fl(3), w1 = 0.86, d1 = 0.5, top = stack(L, w1, d1, 0, 0, 0, f, { mid: r(6) < 0.5 ? S.terra : S.ochre, ground: S.plaster, col: '#ffffff', gcol: '#eae4d6' });
        L.push(box(0.2, top + 0.2, 0.2, -0.3, 0, 0.35, { style: S.concrete, roof: S.roofSheet, col: '#d6d0c0' })); balconies(L, 0.5, d1, 0.1, 0, 0, f, { slab: '#e6e0d0', rail: '#2a3a42' }); plinth(L, w1, d1, 0, 0, 0);
        parapet(L, w1, d1, 0, 0, top, '#c8c2b4'); L.push(box(0.3, 0.05, 0.3, 0.1, top, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); roofKit(L, w1, d1, 0.2, top, 0, r);
      } else if (type === 3) {               // twin blocks joined by a skybridge
        const f1 = fl(2) + 1, f2 = f1 + 1;
        const t1 = stack(L, 0.34, 0.6, -0.26, 0, 0, f1, { mid: S.strip, ground: S.plaster, col: paint }), t2 = stack(L, 0.34, 0.6, 0.26, 0, 0, f2, { mid: S.terra, ground: S.plaster, col: paint });
        L.push(box(0.2, 0.14, 0.26, 0, t1 * 0.62, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); parapet(L, 0.34, 0.6, -0.26, 0, t1, '#c8c2b4'); parapet(L, 0.34, 0.6, 0.26, 0, t2, '#c8c2b4');
        L.push(cyl(0.012, 0.012, 0.5, 0.26, t2, 0.15, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6)); roofKit(L, 0.34, 0.6, -0.26, t1, 0, r); balconies(L, 0.3, 0.6, 0.26, 0, 0, f2, { every: 2 });
      } else if (type === 4) {               // a terraced block: three steps, each with a roof garden
        const o = { mid: S.ochre, ground: S.plaster, col: paint };
        const t1 = stack(L, 0.9, 0.7, 0, 0, 0, fl(3), o), t2 = stack(L, 0.9, 0.46, 0, -0.12, t1, 2, Object.assign({}, o, { mid: S.terra })), t3 = stack(L, 0.9, 0.24, 0, -0.23, t2, 2, o);
        for (const [y, z, d] of [[t1, 0.23, 0.24], [t2, 0.06, 0.2]]) { L.push(box(0.84, 0.03, d, 0, y, z, { style: S.roofWhite, roof: S.roofWhite, col: '#58903e' })); for (let i = 0; i < 4; i++) L.push(cyl(0, 0.045, 0.12, -0.3 + i * 0.2, y + 0.02, z, { style: S.roofWhite, roof: S.roofWhite, col: i % 2 ? '#2f6a32' : '#3f7a38' }, 6)); }
        balconies(L, 0.8, 0.7, 0, 0, 0, fl(3), { every: 1, slab: '#e8dfce' }); plinth(L, 0.9, 0.7, 0, 0, 0); roofKit(L, 0.9, 0.24, 0, t3, -0.23, r, { solar: true });
      } else if (type === 5) {               // an L-shaped block with a corner tower, an awning and a shop front
        const f = fl(3), o = { mid: r(6) < 0.5 ? S.teal : S.rose, ground: S.shop, col: '#ffffff', gcol: '#e6e0d2' };
        const t1 = stack(L, 0.9, 0.34, 0, -0.28, 0, f, o); stack(L, 0.34, 0.9, -0.28, 0, 0, f, o); L.push(box(0.2, t1 + 0.28, 0.2, -0.34, 0, -0.34, { style: S.concrete, roof: S.roofSheet, col: '#d8d2c2' }));
        parapet(L, 0.9, 0.34, 0, -0.28, t1, '#c8c2b4'); awning(L, 0.5, 0.15, 0.0, 0.1, '#c8982c'); L.push(sign(0.34, 0.12, -0.28, 0.3, 0.46, S.signMarket)); roofKit(L, 0.9, 0.34, 0.1, t1, -0.28, r);
      } else if (type === 6) {               // a round tower: a turned body with ring balconies and a dome head
        const f = fl(4), hh = f * FLOOR; L.push(cyl(0.38, 0.38, FLOOR, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: '#e6e0d2' }, 24)); L.push(cyl(0.34, 0.34, hh - FLOOR, 0, FLOOR, 0, { style: r(6) < 0.5 ? S.terra : S.teal, roof: S.roofGravel, col: '#ffffff' }, 24));
        if (!LITE) for (let k = 2; k < f; k += 2) L.push(cyl(0.4, 0.4, 0.014, 0, k * FLOOR, 0, { style: S.armour, roof: S.roofGravel, col: '#e0dac8' }, 24));
        L.push(dome(0.27, 0, hh, 0, { style: S.roofWhite, col: '#ffffff' })); L.push(cyl(0.01, 0.01, 0.3, 0, hh + 0.2, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
      } else {                               // a mid-rise with shops at its foot, a sign and a roof terrace
        const f = fl(4), top = stack(L, 0.84, 0.66, 0, 0, 0, f, { mid: S.teal, ground: S.shop, top: S.strip, col: '#ffffff', gcol: '#e6e0d2' });
        awning(L, 0.8, 0, 0.38, 0.12, '#2c6f9a'); L.push(sign(0.5, 0.15, 0, 0.62, 0.34, S.signMarket)); balconies(L, 0.7, 0.66, 0, 0, FLOOR, f - 2, { from: 1, every: 1 }); parapet(L, 0.84, 0.66, 0, 0, top, '#e4dfd0');
        L.push(part(new T.BoxGeometry(0.4, 0.012, 0.3), { x: -0.1, y: top + 0.22, z: 0.0, style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); for (const q of [-0.26, 0.06]) L.push(box(0.012, 0.2, 0.012, q, top, -0.1, { style: S.metal, roof: S.roofSheet, col: '#888' })); roofKit(L, 0.84, 0.66, 0.2, top, 0.1, r);
      }
    } else {
      const col = paint, fl = (a) => a + skin * 2;
      if (type === 0) {                      // tower on a shop podium with a setback and a mast
        const f = fl(6), pod = FLOOR * 1.2;
        L.push(box(0.92, pod, 0.92, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: '#e0dccf' })); awning(L, 0.8, 0, 0.5, 0.12, '#c8982c');
        const top = stack(L, 0.62, 0.62, 0, 0, pod, f, { mid: r(9) < 0.5 ? S.strip : S.office, ground: S.strip, top: S.glassBlue, col }); fins(L, 0.62, 0.62, 0, 0, pod, top - pod);
        L.push(box(0.42, 0.6, 0.42, 0, top, 0, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' })); parapet(L, 0.62, 0.62, 0, 0, top, '#c8c2b4');
        L.push(cyl(0.012, 0.014, 0.9, 0.1, top + 0.6, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6)); L.push(box(0.18, 0.12, 0.18, -0.14, top, 0.2, { style: S.metal, roof: S.roofSheet, col: '#999' })); L.push(sign(0.5, 0.2, 0, 0.18, 0.47, S.signMarket));
      } else if (type === 1) {               // two slender towers on one base
        const f = fl(6), base = 0.4; L.push(box(0.92, base, 0.8, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#cfcfc4' }));
        const a1 = stack(L, 0.36, 0.5, -0.24, 0, base, f, { mid: S.office, ground: S.strip, col }), a2 = stack(L, 0.36, 0.5, 0.24, 0, base, f - 2, { mid: S.strip, ground: S.strip, col });
        L.push(box(0.12, 0.05, 0.3, 0, base + (f - 2) * FLOOR * 0.9, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(cyl(0.012, 0.014, 0.7, -0.24, a1, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6)); parapet(L, 0.36, 0.5, 0.24, 0, a2, '#c8c2b4'); roofKit(L, 0.36, 0.5, 0.24, a2, 0, r);
      } else if (type === 2) {               // a stepped tower with a solar crown
        const f = fl(6), h = f * FLOOR;
        L.push(box(0.86, h * 0.45, 0.86, 0, 0, 0, { style: S.strip, roof: S.roofGravel, col })); L.push(box(0.66, h * 0.32, 0.66, 0, h * 0.45, 0, { style: S.office, roof: S.roofGravel, col })); L.push(box(0.46, h * 0.23, 0.46, 0, h * 0.77, 0, { style: S.strip, roof: S.roofGravel, col }));
        L.push(box(0.5, 0.03, 0.5, 0, h, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(cyl(0.012, 0.014, 0.6, 0.1, h, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 6)); fins(L, 0.86, 0.86, 0, 0, 0, h * 0.45); balconies(L, 0.7, 0.86, 0, 0, 0, Math.floor(f * 0.45), { every: 2 });
      } else if (type === 3) {               // a glass slab tower with a sky-garden notch and a helipad
        const f = fl(7), h = f * FLOOR, n0 = Math.floor(f * 0.55);
        L.push(box(0.88, FLOOR, 0.7, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: '#d8d4c6' }));
        const t1 = stack(L, 0.7, 0.5, 0, 0, FLOOR, n0 - 1, { mid: S.glassBlue, ground: S.glassBlue, col: '#ffffff' }); L.push(box(0.7, 0.05, 0.5, 0, t1, 0, { style: S.armour, roof: S.roofGravel, col: '#d8d4c6' }));
        L.push(box(0.64, 0.03, 0.44, 0, t1 + 0.05, 0, { style: S.roofWhite, roof: S.roofWhite, col: '#58903e' })); for (let i = 0; i < 4; i++) L.push(cyl(0, 0.05, 0.14, -0.22 + i * 0.15, t1 + 0.06, 0, { style: S.roofWhite, roof: S.roofWhite, col: i % 2 ? '#2f6a32' : '#3f7a38' }, 6));
        const t2 = stack(L, 0.7, 0.5, 0, 0, t1 + FLOOR * 0.5, f - n0, { mid: S.glassBlue, ground: S.glassBlue, col: '#ffffff' }); L.push(cyl(0.2, 0.2, 0.02, 0.1, t2, 0, { style: S.hazard, roof: S.roofWhite, col: '#eee' }, 20)); L.push(box(0.012, 0.3, 0.012, -0.25, t2, 0.2, { style: S.metal, roof: S.roofSheet, col: '#bbb' }));
      } else if (type === 4) {               // a round tower with ring balconies and a dome crown
        const f = fl(7), h = f * FLOOR; L.push(cyl(0.44, 0.46, FLOOR, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: '#d8d4c6' }, 28)); L.push(cyl(0.34, 0.37, h, 0, FLOOR, 0, { style: S.glassBlue, roof: S.roofGravel, col: '#fff' }, 28));
        if (!LITE) for (let k = 3; k < f; k += 2) L.push(cyl(0.4, 0.4, 0.012, 0, k * FLOOR, 0, { style: S.armour, roof: S.roofGravel, col: '#e0dac8' }, 28));
        L.push(dome(0.3, 0, FLOOR + h, 0, { style: S.glassBlue, col: '#fff' })); L.push(cyl(0.01, 0.014, 0.6, 0, FLOOR + h + 0.28, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
      } else if (type === 5) {               // a tower with a tapering crown and a spire
        const f = fl(6), top = stack(L, 0.66, 0.66, 0, 0, 0, f, { mid: S.concrete, ground: S.shop, top: S.office, col: r(4) < 0.5 ? '#e6e0d2' : '#cfd6dc', gcol: '#d8d4c6' });
        fins(L, 0.66, 0.66, 0, 0, 0, top); L.push(box(0.5, 0.3, 0.5, 0, top, 0, { style: S.office, roof: S.roofSheet, col: '#d8dde0' })); L.push(box(0.34, 0.3, 0.34, 0, top + 0.3, 0, { style: S.office, roof: S.roofSheet, col: '#d8dde0' })); L.push(box(0.18, 0.3, 0.18, 0, top + 0.6, 0, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' }));
        L.push(cyl(0.004, 0.016, 0.9, 0, top + 0.9, 0, { style: S.metal, roof: S.roofSheet, col: '#eee' }, 5)); balconies(L, 0.5, 0.66, 0, 0, 0, f, { every: 2 });
      } else if (type === 6) {               // a terraced arcology: a stepped pyramid of homes and hanging gardens
        const f = fl(6), o = { mid: S.ochre, ground: S.plaster, col: paint }; let y = 0, w = 0.92;
        for (let k = 0; k < 4; k++) { const fk = Math.max(1, Math.round(f / 4)) + (k === 0 ? 1 : 0); y = stack(L, w, w, 0, 0, y, fk, Object.assign({}, o, { mid: [S.ochre, S.terra, S.rose, S.teal][k] })); if (k < 3) { L.push(box(w - 0.04, 0.025, 0.12, 0, y, w / 2 - 0.06, { style: S.roofWhite, roof: S.roofWhite, col: '#58903e' })); L.push(cyl(0, 0.05, 0.12, -0.15, y + 0.02, w / 2 - 0.06, { style: S.roofWhite, roof: S.roofWhite, col: '#2f6a32' }, 6)); L.push(cyl(0, 0.05, 0.12, 0.15, y + 0.02, w / 2 - 0.06, { style: S.roofWhite, roof: S.roofWhite, col: '#3f7a38' }, 6)); } w -= 0.2; }
        L.push(box(0.4, 0.04, 0.4, 0, y, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(cyl(0.01, 0.012, 0.5, 0, y, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
      } else {                               // a cluster of three towers of different heights on one podium
        L.push(box(0.94, 0.3, 0.94, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#d4d0c2' })); const hs = [fl(6), fl(4) + 1, fl(5)];
        [[-0.26, -0.2, 0.34, S.glassBlue], [0.28, -0.22, 0.3, S.strip], [0.0, 0.26, 0.4, S.office]].forEach(([x, z, w, st], i) => { const t = stack(L, w, w, x, z, 0.3, hs[i], { mid: st, ground: st, col: i === 1 ? paint : '#ffffff' }); parapet(L, w, w, x, z, t, '#c8c2b4'); if (i === 0) L.push(cyl(0.01, 0.012, 0.5, x, t, z, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5)); else roofKit(L, w, w, x, t, z, r); });
        L.push(box(0.3, 0.07, 0.07, 0.02, 0.3 + FLOOR * 4, 0.04, { style: S.glass, roof: S.roofSheet, col: '#fff' }));
      }
    }
    return done(L);
  }

  /* ---------- farms ---------- */
  const FARM_TYPES = [6, 6, 5];
  function farm(level, type, skin, v) {
    const S = ST(), r = (k) => hash(v, 40 + k), L = [];
    const crop = (x, y, z, w, d, col) => { L.push(box(w, 0.03, d, x, y, z, { style: S.roofWhite, roof: S.roofWhite, col })); if (!LITE) for (let i = 0; i < 3; i++) L.push(box(w * 0.9, 0.025, 0.04, x, y + 0.03, z - d / 3 + i * d / 3, { style: S.roofWhite, roof: S.roofWhite, col: i % 2 ? '#79a84a' : '#5c9a3e' })); };
    if (level === 1) {
      if (type === 0) {                      // a long glasshouse with a vaulted roof
        L.push(box(0.82, 0.3, 0.82, 0, 0, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(half(0.41, 0.82, 0, 0.3, 0, { style: S.glass, col: '#fff' })); L.push(box(0.16, 0.34, 0.16, 0.32, 0, 0.32, { style: S.metal, roof: S.roofSheet, col: '#8f9' })); L.push(sign(0.3, 0.12, -0.2, 0.18, 0.43, S.signGrow));
      } else if (type === 1) {               // two tunnel houses side by side, a tank and a pump house
        L.push(vaultZ(0.2, 0.84, -0.22, 0, 0, { style: S.greenglass, col: '#fff' })); L.push(vaultZ(0.2, 0.84, 0.22, 0, 0, { style: S.greenglass, col: '#fff' })); L.push(box(0.84, 0.03, 0.05, 0, 0, 0.0, { style: S.metal, roof: S.roofSheet, col: '#777' }));
        L.push(cyl(0.09, 0.09, 0.22, 0.32, 0, -0.34, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 10)); L.push(box(0.14, 0.1, 0.12, -0.34, 0, 0.38, { style: S.armour, roof: S.roofGravel, col: '#a8a49a' }));
      } else if (type === 2) {               // a sawtooth glasshouse with vents
        for (let i = 0; i < 3; i++) L.push(wedge(0.8, 0.22, 0.26, 0.12, 0, 0.0, 0.28 - i * 0.28 + 0.0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' })); L.push(box(0.84, 0.04, 0.84, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#8a8a82' }));
        L.push(cyl(0.05, 0.06, 0.4, -0.36, 0, -0.34, { style: S.metal, roof: S.roofSheet, col: '#aaa' }, 8));
      } else if (type === 3) {               // open crop rows under a pivot sprinkler, with a barn
        crop(0, 0, 0.05, 0.84, 0.6, '#6a9a44'); L.push(box(0.84, 0.03, 0.025, 0, 0.1, 0.05, { style: S.metal, roof: S.roofSheet, col: '#ccc' })); for (const q of [-0.3, 0.1, 0.38]) L.push(box(0.02, 0.1, 0.02, q, 0.0, 0.05, { style: S.metal, roof: S.roofSheet, col: '#bbb' }));
        L.push(box(0.3, 0.2, 0.2, -0.26, 0, -0.36, { style: S.metal, roof: S.roofSheet, col: '#b8493a' })); L.push(gable(0.32, 0.1, 0.22, -0.26, 0.2, -0.36, { col: '#8a8f92' }));
      } else if (type === 4) {               // a silo and a barn
        L.push(cyl(0.12, 0.12, 0.6, -0.26, 0, -0.2, { style: S.metal, roof: S.roofSheet, col: '#b8c0c4' }, 14)); L.push(dome(0.12, -0.26, 0.6, -0.2, { style: S.metal, col: '#9aa' })); L.push(cyl(0.09, 0.09, 0.44, -0.02, 0, -0.3, { style: S.metal, roof: S.roofSheet, col: '#c8b8a4' }, 12));
        L.push(box(0.5, 0.24, 0.36, 0.14, 0, 0.18, { style: S.metal, roof: S.roofSheet, col: '#a9433a' })); L.push(gable(0.52, 0.16, 0.38, 0.14, 0.24, 0.18, { col: '#7a8286' }));
      } else {                               // hydroponic racks under a solar canopy
        for (let i = 0; i < 4; i++) L.push(box(0.74, 0.04, 0.09, 0, 0.06 + (i % 2) * 0.0, -0.3 + i * 0.2, { style: S.roofWhite, roof: S.roofWhite, col: '#6aa04a' })); for (const x of [-0.36, 0.36]) for (const z of [-0.38, 0.38]) L.push(box(0.02, 0.3, 0.02, x, 0, z, { style: S.metal, roof: S.roofSheet, col: '#999' }));
        L.push(part(new T.BoxGeometry(0.84, 0.02, 0.84), { x: 0, y: 0.32, z: 0, rx: -0.1, style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(box(0.12, 0.12, 0.1, 0.3, 0, 0.3, { style: S.armour, roof: S.roofGravel, col: '#aaa' }));
      }
    } else if (level === 2) {
      if (type === 0) {                      // two stacked glasshouses with a catwalk
        L.push(box(0.84, 0.62, 0.84, 0, 0, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(box(0.84, 0.05, 0.12, 0, 0.62, 0.36, { style: S.metal, roof: S.roofSheet, col: '#888' })); L.push(box(0.7, 0.5, 0.7, 0, 0.64, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(half(0.35, 0.7, 0, 1.14, 0, { style: S.glass, col: '#fff' })); L.push(cyl(0.07, 0.07, 0.3, -0.3, 0, -0.3, { style: S.metal, roof: S.roofSheet, col: '#9ab' }, 8));
      } else if (type === 1) {               // a ridge-and-furrow greenhouse: three pitched glass bays and a tank
        L.push(box(0.86, 0.34, 0.86, 0, 0, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' })); for (let i = 0; i < 3; i++) L.push(gable(0.86 / 1, 0.2, 0.28, 0, 0.34, -0.29 + i * 0.29, { style: S.greenglass, roof: S.roofSheet, col: '#fff' }));
        L.push(box(0.2, 0.5, 0.2, 0.3, 0, 0.3, { style: S.metal, roof: S.roofSheet, col: '#9ab' })); L.push(cyl(0.1, 0.1, 0.22, 0.3, 0.5, 0.3, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 10));
      } else if (type === 2) {               // an A-frame of rack levels with visible green
        for (let k = 0; k < 4; k++) { const w = 0.86 - k * 0.14; L.push(box(w, 0.14, 0.6, 0, k * 0.17, 0, { style: S.greenglass, roof: S.roofWhite, col: '#fff' })); L.push(box(w - 0.04, 0.012, 0.56, 0, k * 0.17 + 0.14, 0, { style: S.roofWhite, roof: S.roofWhite, col: '#5f9a42' })); }
        L.push(box(0.14, 0.7, 0.14, 0.34, 0, 0.34, { style: S.metal, roof: S.roofSheet, col: '#aab' })); L.push(cyl(0.012, 0.012, 0.35, 0.34, 0.7, 0.34, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5));
      } else if (type === 3) {               // a geodesic dome greenhouse on a plinth with a service ring
        L.push(cyl(0.44, 0.46, 0.12, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#9a9a92' }, 24)); L.push(cyl(0.4, 0.4, 0.14, 0, 0.12, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' }, 24)); L.push(dome(0.4, 0, 0.26, 0, { style: S.greenglass, col: '#fff' }));
        L.push(box(0.18, 0.14, 0.2, 0.36, 0.0, 0.34, { style: S.metal, roof: S.roofSheet, col: '#aab' })); L.push(cyl(0.06, 0.06, 0.4, -0.34, 0, -0.34, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 8));
      } else if (type === 4) {               // a processing plant: a shed, silos and a conveyor
        L.push(box(0.6, 0.4, 0.5, 0.1, 0, 0.12, { style: S.plate, roof: S.roofSheet, col: '#d8d0c0' })); L.push(wedge(0.6, 0.06, 0.5, 0.08, 0.1, 0.4, 0.12, { style: S.plate, roof: S.roofSheet, col: '#a8aeb0' })); for (let i = 0; i < 3; i++) L.push(cyl(0.1, 0.1, 0.7 - i * 0.1, -0.34, 0, -0.3 + i * 0.26, { style: S.metal, roof: S.roofSheet, col: '#b8c0c4' }, 12));
        L.push(part(new T.BoxGeometry(0.5, 0.04, 0.05), { x: -0.1, y: 0.5, z: -0.36, rz: 0.4, style: S.metal, roof: S.roofSheet, col: '#7a6a30' }));
      } else {                               // a tall tunnel house with a cooling tower
        L.push(vaultZ(0.4, 0.84, 0, 0, 0, { style: S.greenglass, col: '#fff' })); L.push(box(0.82, 0.18, 0.84, 0, 0, 0, { style: S.plate, roof: S.roofSheet, col: '#bdb8aa' })); L.push(lathe([[0.2, 0], [0.16, 0.2], [0.13, 0.4], [0.15, 0.55]], 0.3, 0.18, -0.3, { style: S.concrete, roof: S.roofGravel, col: '#e0dccf' }, 14));
      }
    } else {
      if (type === 0) {                      // a vertical farm: glass tower with a ring of racks
        const h = 2.0 + r(1) * 0.5 + skin * 0.3;
        L.push(box(0.8, 0.3, 0.8, 0, 0, 0, { style: S.plate, roof: S.roofSheet, col: '#aaa' })); L.push(box(0.64, h, 0.64, 0, 0.3, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' })); L.push(cyl(0.2, 0.26, 0.4, 0, 0.3 + h, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' }, 12)); L.push(cyl(0.02, 0.02, 0.5, 0.2, 0.7 + h, 0.2, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 6));
      } else if (type === 1) {               // twin vertical farms with a skybridge
        const h = 1.6 + r(1) * 0.4 + skin * 0.3; L.push(box(0.9, 0.2, 0.7, 0, 0, 0, { style: S.plate, roof: S.roofGravel, col: '#999' })); L.push(box(0.34, h, 0.5, -0.24, 0.2, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' })); L.push(box(0.34, h * 0.75, 0.5, 0.24, 0.2, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' }));
        L.push(box(0.14, 0.1, 0.26, 0, 0.2 + h * 0.5, 0, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(cyl(0.06, 0.06, 0.2, -0.24, 0.2 + h, 0, { style: S.metal, roof: S.roofSheet, col: '#8fa7ae' }, 8));
      } else if (type === 2) {               // a terraced glass ziggurat of growing floors
        let y = 0, w = 0.9; for (let k = 0; k < 4; k++) { L.push(box(w, 0.42, w, 0, y, 0, { style: k % 2 ? S.greenglass : S.glass, roof: S.roofSheet, col: '#fff' })); L.push(box(w + 0.02, 0.03, w + 0.02, 0, y + 0.42, 0, { style: S.roofWhite, roof: S.roofWhite, col: '#5f9a42' })); y += 0.45; w -= 0.2; }
        L.push(cyl(0.02, 0.02, 0.4, 0, y, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
      } else if (type === 3) {               // a round growing tower with a crown of lamps
        const h = 1.8 + skin * 0.3; L.push(cyl(0.4, 0.42, 0.2, 0, 0, 0, { style: S.plate, roof: S.roofGravel, col: '#aaa' }, 24)); L.push(cyl(0.34, 0.34, h, 0, 0.2, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' }, 24)); L.push(dome(0.34, 0, 0.2 + h, 0, { style: S.greenglass, col: '#fff' })); L.push(cyl(0.01, 0.01, 0.4, 0, 0.2 + h + 0.3, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
      } else {                               // a block with a greenhouse floor on the roof and wind vanes
        L.push(box(0.86, 0.9 + skin * 0.25, 0.7, 0, 0, 0, { style: S.olive, roof: S.roofGravel, col: '#ffffff' })); const y = 0.9 + skin * 0.25; L.push(box(0.8, 0.22, 0.62, 0, y, 0, { style: S.greenglass, roof: S.roofSheet, col: '#fff' })); L.push(half(0.31, 0.8, 0, y + 0.22, 0, { style: S.greenglass, col: '#fff' }));
        for (const x of [-0.3, 0.3]) { L.push(cyl(0.008, 0.01, 0.3, x, y + 0.5, 0.3, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
      }
    }
    return done(L);
  }

  /* ---------- industry ---------- */
  const IND_TYPES = [5, 5, 4];
  const stackG = (L, rt, rb, h, x, z, col, seg) => { const S = ST(); L.push(cyl(rt, rb, h, x, 0, z, { style: S.hazard, roof: S.roofSheet, col: col || '#bbb' }, seg || 10)); L.push(cyl(rt * 1.25, rt * 1.25, 0.03, x, h, z, { style: S.metal, roof: S.roofSheet, col: '#444' }, seg || 10)); };
  function industry(level, type, skin, v) {
    const S = ST(), r = (k) => hash(v, 80 + k), L = [], steel = ['#c9c4b4', '#b8c0c4', '#c4b8a8', '#b4bec0'][(r(1) * 4) | 0];
    if (level === 1) {
      if (type === 0) {                      // a shed with a sawtooth roof and a stack
        L.push(box(0.82, 0.42, 0.7, 0, 0, 0.05, { style: S.plate, roof: S.roofSheet, col: steel })); for (let i = 0; i < 3; i++) L.push(wedge(0.26, 0.04, 0.7, 0.12, -0.28 + i * 0.28, 0.42, 0.05, { style: S.metal, roof: S.roofSheet, col: '#a0a4a6', ry: 0 })); stackG(L, 0.05, 0.07, 0.95, 0.3, -0.3); L.push(sign(0.34, 0.12, -0.1, 0.26, 0.41, S.signWorks));
      } else if (type === 1) {               // a hangar: a vaulted shed with big doors and a loading apron
        L.push(box(0.86, 0.22, 0.7, 0, 0, 0, { style: S.plate, roof: S.roofSheet, col: steel })); L.push(half(0.35, 0.86, 0, 0.22, 0, { style: S.metal, col: '#b8bcbe' })); L.push(box(0.4, 0.04, 0.16, 0, 0.0, 0.43, { style: S.armour, roof: S.roofGravel, col: '#7a7a74' })); L.push(sign(0.34, 0.12, 0.0, 0.34, 0.36, S.signWorks));
      } else if (type === 2) {               // a workshop with a gabled roof, a crane and a pallet yard
        L.push(box(0.6, 0.3, 0.5, -0.12, 0, -0.1, { style: S.metal, roof: S.roofSheet, col: steel })); L.push(gable(0.62, 0.14, 0.52, -0.12, 0.3, -0.1, { col: '#8a8f92' })); for (let i = 0; i < 4; i++) L.push(box(0.1, 0.07, 0.1, 0.3, 0, 0.3 - i * 0.12, { style: S.container, roof: S.roofSheet, col: ['#c2562f', '#3e7a84', '#b8932c', '#8a5a3a'][i] }));
        L.push(box(0.02, 0.5, 0.02, 0.4, 0, -0.38, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.5, 0.02, 0.02, 0.15, 0.5, -0.38, { style: S.metal, roof: S.roofSheet, col: '#d6a820' }));
      } else if (type === 3) {               // a tank farm: three round tanks with a pipe bridge
        for (let i = 0; i < 3; i++) L.push(cyl(0.17, 0.17, 0.3 + i * 0.05, -0.26 + i * 0.26, 0, i % 2 ? 0.14 : -0.14, { style: S.metal, roof: S.roofSheet, col: ['#c8cfd2', '#d6d2c4', '#b9c4cc'][i] }, 16)); L.push(box(0.8, 0.025, 0.025, 0, 0.36, 0, { style: S.metal, roof: S.roofSheet, col: '#7d3423' })); L.push(box(0.2, 0.14, 0.2, 0.3, 0, 0.36, { style: S.plate, roof: S.roofSheet, col: steel }));
      } else {                               // a foundry: a shed, a furnace with a glowing mouth and a tall stack
        L.push(box(0.6, 0.36, 0.6, -0.08, 0, 0.0, { style: S.plate, roof: S.roofSheet, col: steel })); L.push(lathe([[0.16, 0], [0.13, 0.25], [0.15, 0.4]], 0.3, 0, -0.28, { style: S.concrete, roof: S.roofGravel, col: '#b0a898' }, 12)); stackG(L, 0.045, 0.06, 1.0, 0.3, 0.12, '#cfc7b8');
        L.push(box(0.2, 0.012, 0.012, 0.3, 0.2, -0.12, { style: S.hazard, roof: S.roofSheet, col: '#ffb040' }));
      }
    } else if (level === 2) {
      if (type === 0) {                      // two sheds, a tank farm and a pipe rack
        L.push(box(0.8, 0.7, 0.4, 0, 0, 0.22, { style: S.plate, roof: S.roofSheet, col: '#c4c0b0' })); L.push(cyl(0.16, 0.16, 0.6, -0.26, 0, -0.26, { style: S.metal, roof: S.roofSheet, col: '#b7a' }, 14)); L.push(cyl(0.16, 0.16, 0.5, 0.06, 0, -0.26, { style: S.metal, roof: S.roofSheet, col: '#bcb' }, 14)); stackG(L, 0.05, 0.07, 1.4, 0.34, -0.26, '#ccc'); L.push(box(0.84, 0.05, 0.05, 0, 0.5, -0.04, { style: S.metal, roof: S.roofSheet, col: '#7d3423' }));
      } else if (type === 1) {               // a factory hall with a ribbed roof, a loading dock and a chimney
        L.push(box(0.86, 0.62, 0.62, 0, 0, 0.1, { style: S.plate, roof: S.roofSheet, col: steel })); for (let i = 0; i < 4; i++) L.push(wedge(0.2, 0.04, 0.62, 0.1, -0.33 + i * 0.22, 0.62, 0.1, { style: S.glass, roof: S.roofSheet, col: '#fff' })); L.push(box(0.5, 0.1, 0.16, -0.1, 0.0, 0.5, { style: S.armour, roof: S.roofGravel, col: '#7a7a74' })); stackG(L, 0.06, 0.08, 1.5, 0.34, -0.3, '#c8c4b8');
      } else if (type === 2) {               // a refinery unit: a column, a furnace, a flare and a pipe rack
        L.push(cyl(0.12, 0.14, 1.3, -0.28, 0, -0.1, { style: S.metal, roof: S.roofSheet, col: '#aab' }, 12)); L.push(box(0.36, 0.4, 0.36, 0.14, 0, -0.1, { style: S.plate, roof: S.roofSheet, col: '#c4b8a8' })); L.push(cyl(0.012, 0.012, 1.1, 0.4, 0, 0.3, { style: S.metal, roof: S.roofSheet, col: '#999' }, 5)); L.push(box(0.84, 0.04, 0.04, 0, 0.34, 0.3, { style: S.metal, roof: S.roofSheet, col: '#7d3423' }));
        L.push(box(0.04, 0.34, 0.04, -0.4, 0, 0.3, { style: S.metal, roof: S.roofSheet, col: '#7d3423' })); L.push(box(0.04, 0.34, 0.04, 0.4, 0, 0.3, { style: S.metal, roof: S.roofSheet, col: '#7d3423' })); L.push(box(0.05, 0.05, 0.05, 0.4, 1.1, 0.3, { style: S.hazard, roof: S.roofSheet, col: '#ff9a40' }));
      } else if (type === 3) {               // a warehouse block: stacked containers and a gantry crane
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) L.push(box(0.26, 0.15, 0.5, -0.3 + i * 0.3, j * 0.15, -0.1, { style: S.container, roof: S.roofSheet, col: ['#c2562f', '#3e7a84', '#b8932c', '#8a5a3a', '#5f7f52', '#cfcabc'][(i * 2 + j + (r(3) * 6 | 0)) % 6] }));
        L.push(box(0.04, 0.7, 0.04, -0.46, 0, 0.35, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.04, 0.7, 0.04, 0.46, 0, 0.35, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.96, 0.05, 0.06, 0, 0.7, 0.35, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.12, 0.1, 0.12, 0.1, 0.62, 0.35, { style: S.metal, roof: S.roofSheet, col: '#444' }));
      } else {                               // a power-hungry smelter: a big shed with two stacks and a conveyor
        L.push(box(0.8, 0.55, 0.5, 0.0, 0, 0.18, { style: S.plate, roof: S.roofSheet, col: '#c8bfb0' })); L.push(gable(0.82, 0.18, 0.52, 0.0, 0.55, 0.18, { col: '#8a8f92' })); stackG(L, 0.06, 0.08, 1.3, -0.3, -0.28, '#ccc'); stackG(L, 0.05, 0.07, 1.0, 0.0, -0.3, '#bbb'); L.push(part(new T.BoxGeometry(0.6, 0.04, 0.05), { x: 0.2, y: 0.5, z: -0.3, rz: -0.35, style: S.metal, roof: S.roofSheet, col: '#7a6a30' }));
      }
    } else {
      if (type === 0) {                      // refinery: stacks, tanks, a cracking tower
        L.push(box(0.86, 0.5, 0.5, 0, 0, 0.18, { style: S.plate, roof: S.roofSheet, col: '#bdb8aa' })); L.push(cyl(0.12, 0.14, 1.9, -0.28, 0, -0.26, { style: S.metal, roof: S.roofSheet, col: '#aab' }, 12)); stackG(L, 0.06, 0.08, 1.7, 0.02, -0.3, '#ccc'); stackG(L, 0.05, 0.07, 2.3, 0.3, -0.28, '#ddd'); L.push(cyl(0.2, 0.2, 0.5, 0.2, 0.5, 0.2, { style: S.metal, roof: S.roofSheet, col: '#caa' }, 14));
      } else if (type === 1) {               // a mega-shed with a roof of fans, cooling towers and an exhaust line
        L.push(box(0.9, 0.8, 0.8, 0, 0, 0, { style: S.plate, roof: S.roofSheet, col: '#bfbaae' })); for (let i = 0; i < 4; i++) L.push(cyl(0.09, 0.09, 0.05, -0.27 + i * 0.18, 0.8, 0.1, { style: S.metal, roof: S.roofSheet, col: '#8a8f92' }, 10)); L.push(lathe([[0.2, 0], [0.15, 0.3], [0.13, 0.6], [0.16, 0.8]], 0.0, 0, -0.5 + 0.1, { style: S.concrete, roof: S.roofGravel, col: '#dcd8cc' }, 16)); stackG(L, 0.05, 0.07, 1.6, 0.36, -0.36, '#c4c0b0');
      } else if (type === 2) {               // a tall chemical plant: columns with ladders, a flare, a tank farm
        for (let i = 0; i < 3; i++) L.push(cyl(0.09, 0.1, 1.2 + i * 0.5, -0.3 + i * 0.3, 0, -0.3, { style: S.metal, roof: S.roofSheet, col: ['#b9c4cc', '#d2cdb8', '#c0b8ac'][i] }, 12)); L.push(box(0.5, 0.04, 0.04, -0.0, 1.0, -0.3, { style: S.metal, roof: S.roofSheet, col: '#7d3423' })); L.push(box(0.86, 0.4, 0.4, 0, 0, 0.3, { style: S.plate, roof: S.roofSheet, col: '#bdb8aa' })); L.push(cyl(0.01, 0.014, 1.4, 0.4, 0.4, 0.3, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5));
        L.push(box(0.05, 0.05, 0.05, 0.4, 1.8, 0.3, { style: S.hazard, roof: S.roofSheet, col: '#ff9a40' }));
      } else {                               // a heavy foundry hall with three stacks, a furnace dome and a gantry
        L.push(box(0.88, 0.7, 0.54, 0, 0, 0.16, { style: S.plate, roof: S.roofSheet, col: '#c4b8a8' })); L.push(dome(0.22, 0.2, 0.7, 0.16, { style: S.concrete, col: '#a89888' })); for (let i = 0; i < 3; i++) stackG(L, 0.05, 0.075, 1.8 + i * 0.3, -0.3 + i * 0.28, -0.3, '#d0c8b8'); L.push(box(0.04, 0.5, 0.04, -0.44, 0, 0.44, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.04, 0.5, 0.04, 0.44, 0, 0.44, { style: S.metal, roof: S.roofSheet, col: '#d6a820' })); L.push(box(0.92, 0.04, 0.04, 0, 0.5, 0.44, { style: S.metal, roof: S.roofSheet, col: '#d6a820' }));
      }
    }
    return done(L);
  }

  /* ---------- research ---------- */
  const RES_TYPES = [4, 4, 4];
  function research(level, type, skin, v) {
    const S = ST(), r = (k) => hash(v, 120 + k), L = [];
    if (level === 1) {
      if (type === 0) { L.push(box(0.78, 0.45, 0.62, 0, 0, 0, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(part(new T.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), { x: 0.2, y: 0.45, z: 0.08, rx: -0.9, mode: 'sphere', circ: 1, style: S.roofWhite })); L.push(cyl(0.012, 0.012, 0.3, 0.2, 0.45, 0.08, { style: S.metal, roof: S.roofSheet, col: '#bbb' }, 6)); L.push(sign(0.26, 0.1, -0.2, 0.3, 0.33, S.signLab)); }
      else if (type === 1) { L.push(box(0.7, 0.32, 0.55, -0.05, 0, 0, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(dome(0.2, 0.1, 0.32, 0, { style: S.roofWhite })); L.push(box(0.2, 0.2, 0.3, 0.34, 0, 0.1, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' })); L.push(cyl(0.01, 0.01, 0.3, -0.3, 0.32, -0.2, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5)); }
      else if (type === 2) { L.push(box(0.5, 0.4, 0.5, -0.15, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#d8d8d0' })); L.push(cyl(0.14, 0.14, 0.3, 0.3, 0, 0.1, { style: S.lab, roof: S.roofWhite, col: '#fff' }, 16)); L.push(dome(0.14, 0.3, 0.3, 0.1, { style: S.roofWhite })); L.push(box(0.18, 0.06, 0.18, -0.15, 0.4, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); }
      else { L.push(box(0.8, 0.36, 0.5, 0, 0, 0.1, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(vaultZ(0.2, 0.5, 0.2, 0.36, 0.1, { style: S.glass, col: '#fff' })); L.push(part(new T.CylinderGeometry(0.01, 0.01, 0.4, 5), { x: -0.2, y: 0.55, z: -0.1, rz: 0.4, style: S.metal, col: '#ddd' })); L.push(box(0.2, 0.16, 0.16, -0.3, 0, -0.3, { style: S.armour, roof: S.roofGravel, col: '#aaa' })); }
    } else if (level === 2) {
      if (type === 0) { L.push(box(0.84, 1.1, 0.66, 0, 0, 0, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(dome(0.26, -0.18, 1.1, 0, { style: S.roofWhite })); L.push(box(0.3, 0.2, 0.3, 0.26, 1.1, 0.1, { style: S.metal, roof: S.roofSheet, col: '#aaa' })); }
      else if (type === 1) { const top = stack(L, 0.8, 0.6, 0, 0, 0, 3 + skin, { mid: S.lab, ground: S.concrete, col: '#ffffff', gcol: '#cfcfc6' }); L.push(box(0.5, 0.3, 0.4, 0, top, 0, { style: S.glassBlue, roof: S.roofWhite, col: '#fff' })); L.push(cyl(0.02, 0.02, 0.5, 0.25, top, 0.2, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); parapet(L, 0.8, 0.6, 0, 0, top, '#e0e0d8'); }
      else if (type === 2) { L.push(box(0.5, 0.8, 0.5, -0.2, 0, 0, { style: S.glassBlue, roof: S.roofWhite, col: '#fff' })); L.push(lathe([[0.28, 0], [0.22, 0.4], [0.2, 0.8]], 0.2, 0, 0.1, { style: S.lab, roof: S.roofWhite, col: '#fff' }, 20)); L.push(dome(0.2, 0.2, 0.8, 0.1, { style: S.roofWhite })); L.push(box(0.24, 0.06, 0.24, -0.2, 0.8, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); }
      else { L.push(box(0.86, 0.6, 0.5, 0, 0, 0.1, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(cyl(0.3, 0.3, 0.3, 0, 0.6, 0.1, { style: S.glass, roof: S.roofSheet, col: '#fff' }, 20)); L.push(cyl(0.012, 0.012, 0.7, 0.0, 0.9, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); L.push(part(new T.CylinderGeometry(0.2, 0.01, 0.04, 14), { x: 0.0, y: 1.6, z: 0.1, rx: 0.8, style: S.roofWhite, col: '#fff' })); }
    } else {
      const h = 2.2 + r(1) * 0.6 + skin * 0.4;
      if (type === 0) { L.push(box(0.9, 0.5, 0.9, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#bbb' })); L.push(box(0.6, h, 0.6, 0, 0.5, 0, { style: S.lab, roof: S.roofWhite, col: '#fff' })); L.push(part(new T.SphereGeometry(0.34, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), { x: 0, y: 0.5 + h + 0.06, z: 0, rx: -0.6, mode: 'sphere', circ: 1, style: S.roofWhite })); L.push(cyl(0.02, 0.02, 0.5, 0, 0.5 + h, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 6)); }
      else if (type === 1) { L.push(box(0.9, 0.4, 0.8, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#c4c4bc' })); const t = stack(L, 0.56, 0.5, 0, 0, 0.4, 5 + skin * 2, { mid: S.glassBlue, ground: S.lab, col: '#fff' }); L.push(cyl(0.2, 0.2, 0.3, 0, t, 0, { style: S.lab, roof: S.roofWhite, col: '#fff' }, 16)); L.push(dome(0.2, 0, t + 0.3, 0, { style: S.roofWhite })); L.push(cyl(0.008, 0.008, 0.7, 0.18, t + 0.3, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
      else if (type === 2) { L.push(cyl(0.44, 0.46, 0.3, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#c8c8c0' }, 24)); L.push(lathe([[0.36, 0], [0.3, h * 0.5], [0.34, h]], 0, 0.3, 0, { style: S.glassBlue, roof: S.roofWhite, col: '#fff' }, 24)); L.push(dome(0.34, 0, 0.3 + h, 0, { style: S.lab, col: '#fff' })); L.push(cyl(0.008, 0.01, 0.6, 0, 0.3 + h + 0.3, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
      else { L.push(box(0.92, 0.5, 0.7, 0, 0, 0, { style: S.concrete, roof: S.roofGravel, col: '#c0c0b8' })); const t = stack(L, 0.5, 0.5, -0.18, 0, 0.5, 5 + skin * 2, { mid: S.lab, ground: S.lab, col: '#fff' }); L.push(box(0.4, h * 0.5, 0.4, 0.26, 0.5, 0.0, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' })); L.push(part(new T.CylinderGeometry(0.2, 0.01, 0.04, 14), { x: -0.18, y: t + 0.2, z: 0, rx: 0.9, style: S.roofWhite, col: '#fff' })); L.push(cyl(0.012, 0.012, 0.5, -0.18, t, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
    }
    return done(L);
  }

  /* ---------- commerce ---------- */
  const COM_TYPES = [5, 5, 5];
  function commerce(level, type, skin, v) {
    const S = ST(), r = (k) => hash(v, 160 + k), L = [];
    const awn = ['#ffffff', '#f0d0b0', '#c0d8e8', '#e6cfd8'][(r(1) * 4) | 0], aw = ['#b0502e', '#2c6f9a', '#c8982c', '#5f8f4a', '#a04a78'][(r(2) * 5) | 0];
    if (level === 1) {
      if (type === 0) { L.push(box(0.82, 0.45, 0.66, 0, 0, 0, { style: S.shop, roof: S.roofWhite, col: awn })); L.push(sign(0.5, 0.16, 0, 0.48, 0.33, S.signMarket)); }
      else if (type === 1) { L.push(box(0.8, 0.34, 0.6, 0, 0, -0.04, { style: S.shop, roof: S.roofWhite, col: awn })); awning(L, 0.7, 0, 0.34, 0.2, aw, 0.16); L.push(box(0.8, 0.04, 0.2, 0, 0, 0.36, { style: S.armour, roof: S.roofGravel, col: '#9a9890' })); L.push(cyl(0.02, 0.02, 0.3, -0.38, 0, 0.4, { style: S.metal, roof: S.roofSheet, col: '#444' }, 6)); L.push(sign(0.3, 0.12, 0.2, 0.36, 0.27, S.signMarket)); }
      else if (type === 2) { L.push(box(0.7, 0.4, 0.55, 0, 0, 0, { style: S.rose, roof: S.roofWhite, col: '#fff' })); L.push(gable(0.72, 0.16, 0.58, 0, 0.4, 0, { col: aw, style: S.roofSheet })); L.push(sign(0.26, 0.1, 0.1, 0.18, 0.29, S.signMarket)); for (let i = 0; i < 3; i++) L.push(box(0.1, 0.07, 0.1, -0.3 + i * 0.1, 0, 0.38, { style: S.fabric, roof: S.fabric, col: ['#c8982c', '#b0502e', '#2c6f9a'][i] })); }
      else if (type === 3) { L.push(box(0.4, 0.38, 0.5, -0.24, 0, 0, { style: S.shop, roof: S.roofWhite, col: awn })); L.push(box(0.34, 0.3, 0.5, 0.24, 0, 0, { style: S.teal, roof: S.roofWhite, col: '#fff' })); L.push(box(0.5, 0.025, 0.2, 0, 0.3, 0.3, { style: S.fabric, roof: S.fabric, col: aw })); L.push(sign(0.34, 0.12, -0.24, 0.4, 0.27, S.signMarket)); L.push(cyl(0.012, 0.012, 0.3, 0.3, 0.3, -0.2, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5)); }
      else { L.push(box(0.84, 0.38, 0.6, 0, 0, 0, { style: S.glassBlue, roof: S.roofWhite, col: '#fff' })); L.push(box(0.5, 0.04, 0.5, 0, 0.38, 0, { style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(sign(0.4, 0.14, 0, 0.36, 0.33, S.signMarket)); for (let i = 0; i < 4; i++) L.push(box(0.1, 0.04, 0.05, -0.3 + i * 0.2, 0, 0.4, { style: S.armour, roof: S.roofGravel, col: '#aaa' })); }
    } else if (level === 2) {
      if (type === 0) { L.push(box(0.86, 0.95, 0.7, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(box(0.86, 0.42, 0.7, 0, 0.95, 0, { style: S.strip, roof: S.roofGravel, col: '#ddd' })); L.push(sign(0.6, 0.22, 0, 1.42, 0.36, S.signMarket)); }
      else if (type === 1) { const top = stack(L, 0.86, 0.7, 0, 0, 0, 4 + skin, { mid: S.glassBlue, ground: S.shop, col: '#fff', gcol: awn }); awning(L, 0.8, 0, 0.4, 0.12, aw); parapet(L, 0.86, 0.7, 0, 0, top, '#e0dccf'); L.push(sign(0.6, 0.2, 0, 0.62, 0.36, S.signMarket)); roofKit(L, 0.86, 0.7, 0, top, 0, r); }
      else if (type === 2) { L.push(box(0.9, 0.5, 0.8, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(box(0.5, 0.55, 0.6, -0.15, 0.5, 0, { style: S.office, roof: S.roofGravel, col: '#e6e6e6' })); L.push(sign(0.7, 0.18, 0, 0.3, 0.41, S.signMarket)); L.push(box(0.9, 0.025, 0.14, 0, 0.5, 0.45, { style: S.fabric, roof: S.fabric, col: aw })); L.push(cyl(0.012, 0.012, 0.5, 0.3, 0.5, 0.1, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 5)); }
      else if (type === 3) { L.push(box(0.9, 0.5, 0.8, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(half(0.4, 0.9, 0, 0.5, 0, { style: S.glass, col: '#fff' })); L.push(box(0.5, 0.025, 0.14, 0, 0.3, 0.45, { style: S.fabric, roof: S.fabric, col: aw })); L.push(sign(0.5, 0.16, 0, 0.55, 0.41, S.signMarket)); }
      else { const top = stack(L, 0.8, 0.66, 0, 0, 0, 3 + skin, { mid: S.ochre, ground: S.shop, col: '#fff', gcol: awn }); awning(L, 0.7, 0, 0.38, 0.12, aw); L.push(sign(0.4, 0.14, 0, 0.56, 0.34, S.signMarket)); parapet(L, 0.8, 0.66, 0, 0, top, '#d8d2c4'); balconies(L, 0.6, 0.66, 0, 0, 0, 3 + skin, { every: 1 }); roofKit(L, 0.8, 0.66, 0, top, 0, r); }
    } else {
      const h = 2.0 + r(2) * 0.6 + skin * 0.4;
      if (type === 0) { L.push(box(0.92, 0.9, 0.92, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(box(0.7, h, 0.7, 0, 0.9, 0, { style: S.office, roof: S.roofGravel, col: '#e6e6e6' })); L.push(sign(0.44, 0.44, 0, 0.9 + h * 0.55, 0.36, S.signMarket)); L.push(cyl(0.015, 0.015, 0.7, -0.2, 0.9 + h, -0.2, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 6)); }
      else if (type === 1) { L.push(box(0.94, 0.6, 0.94, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); const t = stack(L, 0.66, 0.66, 0, 0, 0.6, Math.round(h / FLOOR), { mid: S.glassBlue, ground: S.glassBlue, col: '#fff' }); L.push(box(0.5, 0.3, 0.5, 0, t, 0, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' })); L.push(sign(0.5, 0.2, 0, 0.62, 0.48, S.signMarket)); L.push(cyl(0.014, 0.014, 0.8, 0, t + 0.3, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); awning(L, 0.84, 0, 0.5, 0.12, aw); }
      else if (type === 2) { L.push(box(0.94, 0.5, 0.94, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(cyl(0.34, 0.37, h, 0, 0.5, 0, { style: S.office, roof: S.roofGravel, col: '#e6e6e6' }, 24)); L.push(dome(0.3, 0, 0.5 + h, 0, { style: S.glassBlue, col: '#fff' })); L.push(sign(0.44, 0.3, 0, 0.5 + h * 0.5, 0.35, S.signMarket)); }
      else if (type === 3) { L.push(box(0.94, 0.7, 0.8, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); L.push(box(0.5, h, 0.5, -0.2, 0.7, 0, { style: S.office, roof: S.roofGravel, col: '#e0e0e0' })); L.push(box(0.3, h * 0.7, 0.4, 0.28, 0.7, 0.0, { style: S.glassBlue, roof: S.roofSheet, col: '#fff' })); L.push(sign(0.7, 0.2, 0, 0.5, 0.41, S.signMarket)); L.push(cyl(0.012, 0.012, 0.6, -0.2, 0.7 + h, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
      else { L.push(box(0.94, 0.5, 0.94, 0, 0, 0, { style: S.shop, roof: S.roofGravel, col: awn })); let y = 0.5, w = 0.8; for (let k = 0; k < 3; k++) { L.push(box(w, h / 3, w, 0, y, 0, { style: k === 1 ? S.glassBlue : S.office, roof: S.roofGravel, col: '#e8e8e8' })); y += h / 3; w -= 0.16; } L.push(sign(0.5, 0.18, 0, 0.5 + 0.2, 0.48, S.signMarket)); L.push(cyl(0.01, 0.014, 0.7, 0, y, 0, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5)); }
    }
    return done(L);
  }

  /* ---------- structures ---------- */
  function structure(type) {
    const S = ST(), L = [];
    switch (type) {
      case 'reactor': {                                  // a containment dome, two cooling towers, a turbine hall, a switch yard and a fenced apron
        L.push(box(2.6, 0.2, 2.6, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#999' }));
        L.push(cyl(0.62, 0.7, 0.9, -0.55, 0.2, -0.4, { style: S.concrete, roof: S.roofGravel, col: '#e0e0d8' }, 24)); L.push(dome(0.62, -0.55, 1.1, -0.4, { style: S.armour, col: '#e0e0d8' })); L.push(cyl(0.1, 0.1, 0.2, -0.55, 1.7, -0.4, { style: S.metal, roof: S.roofSheet, col: '#ccc' }, 8));
        L.push(lathe([[0.46, 0], [0.4, 0.5], [0.3, 1.1], [0.27, 1.4], [0.3, 1.7], [0.33, 1.8]], 0.75, 0.2, -0.6, { style: S.concrete, roof: S.roofGravel, col: '#ece8e0' }, 24)); L.push(lathe([[0.46, 0], [0.4, 0.5], [0.3, 0.95], [0.27, 1.2], [0.3, 1.45], [0.33, 1.55]], 0.85, 0.2, 0.5, { style: S.concrete, roof: S.roofGravel, col: '#ece8e0' }, 24));
        L.push(box(1.3, 0.7, 0.8, -0.3, 0.2, 0.9, { style: S.plate, roof: S.roofSheet, col: '#c8c8c0' })); L.push(gable(1.34, 0.2, 0.84, -0.3, 0.9, 0.9, { col: '#8a8f92' })); L.push(cyl(0.05, 0.06, 1.3, -1.1, 0.2, 1.0, { style: S.hazard, roof: S.roofSheet, col: '#ddd' }, 8));
        for (let i = 0; i < 3; i++) { L.push(box(0.16, 0.22, 0.16, 1.05, 0.2, 0.6 + i * 0.26, { style: S.metal, roof: S.roofSheet, col: '#8a949a' })); L.push(box(0.03, 0.4, 0.03, 1.05, 0.42, 0.6 + i * 0.26, { style: S.metal, roof: S.roofSheet, col: '#bbb' })); }
        for (const q of [-1.25, 1.25]) { L.push(box(2.5, 0.12, 0.02, 0, 0.2, q, { style: S.metal, roof: S.roofSheet, col: '#777' })); L.push(box(0.02, 0.12, 2.5, q, 0.2, 0, { style: S.metal, roof: S.roofSheet, col: '#777' })); }
        break; }
      case 'solar':                                      // rows of tilted panels on frames, with inverter cabinets and a service road
        L.push(box(2.8, 0.06, 2.8, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#8a8780' }));
        for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const x = -0.92 + i * 0.92, z = -1.0 + j * 0.66; L.push(part(new T.BoxGeometry(0.82, 0.03, 0.5), { x, y: 0.4, z, rx: -0.5, style: S.roofSolar, roof: S.roofSolar, col: '#cde' })); L.push(box(0.04, 0.34, 0.04, x - 0.3, 0.06, z, { style: S.metal, roof: S.roofSheet, col: '#999' })); L.push(box(0.04, 0.34, 0.04, x + 0.3, 0.06, z, { style: S.metal, roof: S.roofSheet, col: '#999' })); }
        L.push(box(0.3, 0.2, 0.2, 1.2, 0.06, 1.2, { style: S.plate, roof: S.roofSheet, col: '#c8c8c0' })); L.push(box(0.3, 0.2, 0.2, 0.9, 0.06, 1.2, { style: S.plate, roof: S.roofSheet, col: '#c8c8c0' }));
        break;
      case 'water':                                      // round tanks with ladders, a filtration hall, a settling pond and pipe runs
        L.push(box(1.9, 0.12, 1.9, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#888' }));
        L.push(cyl(0.42, 0.42, 0.85, -0.45, 0.12, -0.4, { style: S.metal, roof: S.roofSheet, col: '#9bc' }, 20)); L.push(cyl(0.34, 0.34, 0.7, 0.4, 0.12, -0.45, { style: S.metal, roof: S.roofSheet, col: '#aad' }, 20)); L.push(box(0.02, 0.8, 0.04, -0.45, 0.12, -0.0, { style: S.metal, roof: S.roofSheet, col: '#d6a820' }));
        L.push(box(0.9, 0.5, 0.6, 0.1, 0.12, 0.5, { style: S.plate, roof: S.roofSheet, col: '#cfd8d2' })); L.push(wedge(0.9, 0.04, 0.6, 0.1, 0.1, 0.62, 0.5, { style: S.metal, roof: S.roofSheet, col: '#8aa' })); L.push(box(0.5, 0.02, 0.4, -0.55, 0.12, 0.5, { style: S.glass, roof: S.roofSheet, col: '#6fb0c8' }));
        L.push(box(1.2, 0.04, 0.04, -0.1, 0.5, -0.05, { style: S.metal, roof: S.roofSheet, col: '#8ab' }));
        break;
      case 'oxygen':                                     // spherical tanks on legs, electrolyser stacks and a compressor hall
        L.push(box(1.9, 0.12, 1.9, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#888' }));
        L.push(part(new T.SphereGeometry(0.4, 18, 14), { x: -0.45, y: 0.62, z: -0.4, mode: 'sphere', circ: 1, style: S.roofWhite, col: '#e8f0f0' })); for (const a of [0.4, 2.3, 4.2]) L.push(box(0.04, 0.5, 0.04, -0.45 + Math.cos(a) * 0.3, 0.12, -0.4 + Math.sin(a) * 0.3, { style: S.metal, roof: S.roofSheet, col: '#999' }));
        L.push(part(new T.SphereGeometry(0.28, 16, 12), { x: 0.1, y: 0.5, z: -0.6, mode: 'sphere', circ: 1, style: S.roofWhite, col: '#e0ece8' }));
        L.push(cyl(0.12, 0.12, 1.6, 0.45, 0.12, -0.5, { style: S.metal, roof: S.roofSheet, col: '#ccd' }, 12)); L.push(cyl(0.12, 0.12, 1.3, 0.7, 0.12, -0.2, { style: S.metal, roof: S.roofSheet, col: '#ccd' }, 12));
        L.push(box(1.0, 0.45, 0.6, -0.1, 0.12, 0.55, { style: S.plate, roof: S.roofSheet, col: '#cde0d4' })); L.push(box(0.5, 0.04, 0.04, 0.6, 0.9, -0.35, { style: S.metal, roof: S.roofSheet, col: '#7a8890' }));
        break;
      case 'clinic':                                     // a white block with a cross, an ambulance bay, a helipad and a garden
        L.push(box(1.7, 0.1, 1.7, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#aaa' }));
        L.push(box(1.5, 1.0, 1.1, 0, 0.1, -0.15, { style: S.medical, roof: S.roofWhite, col: '#fff' })); L.push(box(0.7, 0.5, 0.5, 0.3, 0.1, 0.62, { style: S.medical, roof: S.roofWhite, col: '#fff' })); L.push(box(0.5, 0.03, 0.2, 0.3, 0.55, 0.9, { style: S.fabric, roof: S.fabric, col: '#2c6f9a' }));
        L.push(sign(0.56, 0.26, 0.3, 0.62, 0.9, S.signClinic)); L.push(cyl(0.34, 0.34, 0.03, -0.35, 1.1, -0.15, { style: S.roofWhite, roof: S.roofWhite, col: '#e8e8e0' }, 20));
        L.push(box(0.4, 0.03, 0.1, -0.35, 1.13, -0.15, { style: S.hazard, roof: S.roofWhite, col: '#c33' })); L.push(box(0.1, 0.031, 0.4, -0.35, 1.13, -0.15, { style: S.hazard, roof: S.roofWhite, col: '#c33' })); L.push(box(0.5, 0.02, 0.4, -0.55, 0.1, 0.62, { style: S.roofWhite, roof: S.roofWhite, col: '#58903e' }));
        break;
      case 'school':                                     // two wings round a courtyard, a bell tower, a flag and a play area
        L.push(box(1.7, 0.08, 1.7, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#9a9' }));
        L.push(box(1.5, 0.75, 0.6, 0, 0.08, -0.5, { style: S.strip, roof: S.roofWhite, col: '#f2e0c0' })); L.push(box(0.6, 0.75, 0.9, -0.45, 0.08, 0.2, { style: S.strip, roof: S.roofWhite, col: '#f2e0c0' })); L.push(box(0.2, 1.2, 0.2, 0.6, 0.08, 0.1, { style: S.terra, roof: S.roofSheet, col: '#fff' }));
        L.push(gable(0.24, 0.16, 0.24, 0.6, 1.28, 0.1, { col: '#a14a34' })); L.push(sign(0.6, 0.22, 0.0, 0.5, -0.19, S.signSchool)); L.push(cyl(0.01, 0.01, 0.5, 0.2, 0.08, 0.5, { style: S.metal, roof: S.roofSheet, col: '#fff' }, 5)); L.push(box(0.12, 0.08, 0.01, 0.26, 0.5, 0.5, { style: S.fabric, roof: S.fabric, col: '#c0603c' }));
        break;
      case 'rescue':                                     // a garage with roll doors, a hose tower and a siren mast
        L.push(box(1.7, 0.08, 1.7, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#999' }));
        L.push(box(1.5, 0.7, 0.9, 0, 0.08, -0.35, { style: S.plate, roof: S.roofSheet, col: '#d8d0c0' })); L.push(box(0.4, 1.6, 0.4, 0.55, 0.08, 0.45, { style: S.metal, roof: S.roofSheet, col: '#c33' }));
        L.push(sign(0.7, 0.24, -0.1, 0.5, 0.12, S.signRescue)); L.push(box(0.22, 0.14, 0.22, 0.55, 1.68, 0.45, { style: S.metal, roof: S.roofSheet, col: '#f66' })); L.push(cyl(0.01, 0.01, 0.4, -0.5, 0.78, -0.35, { style: S.metal, roof: S.roofSheet, col: '#ddd' }, 5));
        break;
      case 'shelter':                                    // a buried vault with a hatch, a vent stack and a berm
        L.push(box(1.7, 0.06, 1.7, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#777' }));
        L.push(part(new T.SphereGeometry(0.95, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), { y: 0.06, mode: 'sphere', circ: 6, style: S.armour, col: '#8a8a82' })); L.push(box(0.5, 0.4, 0.3, 0, 0.06, 0.85, { style: S.hazard, roof: S.roofSheet, col: '#fff' })); L.push(cyl(0.05, 0.05, 0.3, -0.4, 0.9, -0.3, { style: S.metal, roof: S.roofSheet, col: '#aaa' }, 6));
        break;
      case 'lander':                                     // the landing craft: a hull with a banded waist, four legs, a ramp and a pad
        L.push(box(2.8, 0.06, 2.8, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#666' }));
        L.push(cyl(0.62, 0.7, 1.7, 0, 0.35, 0, { style: S.roofWhite, roof: S.roofSheet, col: '#e2ded4' }, 28)); L.push(cyl(0.05, 0.62, 1.2, 0, 2.05, 0, { style: S.roofWhite, roof: S.roofSheet, col: '#e2ded4' }, 28));
        L.push(cyl(0.64, 0.64, 0.14, 0, 1.2, 0, { style: S.hazard, roof: S.roofSheet, col: '#fff' }, 28));
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; L.push(box(0.12, 0.9, 0.5, Math.cos(a) * 0.9, 0.0, Math.sin(a) * 0.9, { style: S.metal, roof: S.roofSheet, col: '#aaa', ry: -a, rz: 0.0 })); }
        L.push(box(0.5, 0.5, 0.06, 0.64, 0.35, 0.0, { style: S.armour, roof: S.roofSheet, col: '#bbb' })); L.push(part(new T.BoxGeometry(0.4, 0.03, 0.8), { x: 0.9, y: 0.2, z: 0.0, rz: 0.5, style: S.metal, roof: S.roofSheet, col: '#888' }));
        break;
      case 'camp':
        L.push(box(3.8, 0.05, 3.8, 0, 0, 0, { style: S.armour, roof: S.roofGravel, col: '#7d7a70' }));
        for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) L.push(half(0.42, 1.5, -0.9 + i * 1.8, 0.05, -1.2 + j * 1.2, { style: S.fabric, col: (i + j) % 2 ? '#fff' : '#efe6d6' }));
        L.push(box(0.26, 3.2, 0.2, 0, 0.05, 0, { style: S.metal, roof: S.roofSheet, col: '#8a8a8a' }).scale(1, 0.14, 1));
        break;
    }
    return done(L);
  }

  function init(lib) { T = lib.T; merge = lib.mergeGeometries; }
  const KINDS = { 1: housing, 2: farm, 3: industry, 4: research, 5: commerce };
  const TYPES = { 1: HOUSE_TYPES, 2: FARM_TYPES, 3: IND_TYPES, 4: RES_TYPES, 5: COM_TYPES };
  const cache = {};
  /* variants of a zone and level: types x skins. variant 0..n-1: type = v % types, skin = floor(v / types) */
  const kinds = (zone, level) => TYPES[zone][Math.min(3, Math.max(1, level)) - 1] * SKINS;
  function zoneGeo(zone, level, variant) {
    const k = `z${zone}.${level}.${variant}`; if (cache[k]) return cache[k];
    const nt = TYPES[zone][level - 1], type = variant % nt, skin = Math.floor(variant / nt) % SKINS, g = KINDS[zone](level, type, skin, variant * 7 + zone * 131 + level * 17);
    return (cache[k] = g);
  }
  function structGeo(type) { return cache['s' + type] || (cache['s' + type] = structure(type)); }
  window.Build = { init, zoneGeo, structGeo, kinds, SKINS, LITE, BAY, FLOOR };
})();
