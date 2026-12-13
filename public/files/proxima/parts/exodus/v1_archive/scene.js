/* PROXIMA I: EXODUS. The 3D stage: Earth with continents, clouds, atmosphere and night lights that follow the blocs; the Moon; a comet shower and a
   red doom glow that grow as the clock falls; ~20 bloc bars on the globe; the orbital shipyard and the Ark that visibly assembles there.
   Built on core/gfx.js (Gfx.stage, Gfx.planet, Gfx.stars, Gfx.glow). Reads state, never changes it. No images: continents are drawn here from coarse outlines. */
(function () {
  'use strict';
  const D = window.ExodusData;

  /* ---------- coarse continent outlines [lon, lat] (SOURCE: map knowledge, simplified; the shader roughens the coasts) ---------- */
  const LAND = [
    [[-168, 66], [-162, 70], [-141, 70], [-125, 70], [-110, 73], [-95, 72], [-82, 70], [-80, 63], [-90, 60], [-94, 58], [-82, 53], [-78, 60], [-70, 60], [-62, 57], [-56, 52], [-60, 47], [-67, 45], [-70, 42], [-75, 38], [-76, 35], [-81, 31], [-80, 26], [-83, 29], [-90, 29], [-97, 27], [-97, 22], [-92, 18], [-88, 21], [-87, 16], [-83, 10], [-79, 9], [-77, 8], [-81, 8], [-85, 10], [-92, 14], [-96, 16], [-105, 20], [-110, 24], [-113, 31], [-117, 33], [-121, 35], [-124, 40], [-124, 47], [-130, 55], [-140, 60], [-152, 59], [-165, 55], [-160, 60], [-165, 64]],
    [[-55, 60], [-45, 60], [-40, 65], [-22, 70], [-20, 80], [-40, 83], [-60, 81], [-70, 77], [-58, 70]],
    [[-77, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-35, -5], [-35, -9], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -41], [-66, -47], [-69, -52], [-72, -54], [-75, -48], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0], [-77, 4]],
    [[-17, 21], [-10, 30], [-5, 36], [10, 37], [20, 32], [32, 31], [34, 28], [43, 12], [51, 12], [42, -2], [40, -15], [35, -25], [27, -34], [20, -35], [15, -28], [12, -17], [13, -6], [9, 4], [-8, 4], [-15, 10], [-17, 15]],
    [[-9, 37], [-9, 43], [-2, 43.5], [-1, 46], [-4.5, 48.5], [2, 51], [5, 53], [8, 54], [9, 57], [11, 54], [14, 54], [21, 55], [24, 58], [30, 60], [26, 65], [22, 66], [18, 63], [19, 60], [16, 56], [12, 56], [8, 58], [5, 59], [5, 62], [14, 68], [21, 70], [30, 71], [40, 67], [44, 68], [54, 68], [68, 69], [75, 73], [90, 76], [105, 77], [113, 74], [130, 71], [142, 72], [160, 69.5], [170, 70], [180, 68], [180, 65], [172, 62], [163, 58], [160, 53], [156, 51], [155, 58], [150, 59], [142, 59], [137, 54], [141, 52], [140, 48], [135, 43], [130, 42], [129, 36], [126, 35], [126, 38], [125, 40], [121, 40], [118, 38], [122, 37], [120, 34], [122, 30], [120, 25], [116, 23], [110, 21], [108, 17], [109, 12], [105, 9], [103, 10], [101, 13], [100, 8], [103, 2], [101, 3], [98, 8], [98, 16], [94, 17], [92, 22], [88, 22], [86, 20], [80, 16], [80, 10], [77, 8], [73, 16], [72, 21], [68, 23], [66, 25], [60, 25], [57, 26], [56, 27], [54, 24], [56, 24], [57, 22], [52, 16], [44, 13], [43, 16], [39, 22], [35, 28], [34.5, 31], [35, 34], [36, 36.5], [30, 36.5], [27, 37], [26, 40], [23, 40], [22, 37], [20, 40], [19, 42], [16, 43], [13, 45], [12, 44], [18, 40], [16, 38], [12, 42], [9, 44], [3, 43], [0, 39], [-5, 36]],
    [[114, -22], [114, -34], [118, -35], [124, -33], [132, -32], [138, -35], [140, -38], [147, -38], [150, -37], [153, -30], [153, -26], [146, -19], [142, -11], [141, -17], [136, -12], [130, -12], [126, -14], [122, -18]],
    [[-5, 50], [1, 51], [2, 53], [-2, 56], [-3, 58.5], [-6, 58], [-5, 54], [-3, 53], [-5, 52]], [[-10, 52], [-6, 52], [-6, 55], [-9, 54]],
    [[130, 31], [132, 34], [136, 35], [140, 36], [142, 40], [141, 43], [145, 44], [142, 45], [140, 41], [139, 38], [136, 36], [132, 35], [130, 33]],
    [[95, 5], [98, 3], [106, -3], [105, -6], [101, -3]], [[109, 1], [117, 7], [119, 1], [116, -4], [110, -3]], [[105, -6], [114, -8], [114, -7], [106, -6]], [[131, -1], [141, -3], [150, -10], [142, -9], [135, -4]],
    [[44, -25], [47, -25], [50, -16], [49, -12], [44, -17]], [[172, -35], [178, -38], [175, -41], [172, -41], [167, -46], [171, -45], [174, -41]],
    [[-24, 65], [-14, 64], [-14, 66], [-22, 66]], [[-85, 22], [-74, 20], [-77, 22]], [[120, 18], [122, 18], [126, 8], [122, 7]], [[80, 9], [82, 8], [81, 6]],
    [[-180, -72], [-120, -74], [-62, -64], [-58, -63], [-30, -72], [30, -69], [90, -66], [150, -68], [180, -72], [180, -90], [-180, -90]]
  ];

  /* ---------- colour ramps for the overlays (status colours only for status; ramps for amounts are neutral) ---------- */
  const lerp = (a, b, t) => a + (b - a) * t;
  function ramp(stops, v) {
    if (v <= stops[0][0]) return stops[0].slice(1);
    for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const t = (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]); return [lerp(stops[i - 1][1], stops[i][1], t), lerp(stops[i - 1][2], stops[i][2], t), lerp(stops[i - 1][3], stops[i][3], t)]; }
    return stops[stops.length - 1].slice(1);
  }
  const R_STAB = [[0, 255, 95, 74], [28, 255, 95, 74], [50, 227, 165, 44], [72, 98, 199, 149], [100, 98, 199, 149]];
  const R_AMT = [[0, 65, 74, 78], [0.5, 155, 165, 169], [1, 245, 240, 220]];
  const R_TRUST = [[0, 65, 74, 78], [40, 155, 165, 169], [60, 255, 226, 163], [100, 255, 226, 163]];

  function create(canvas, onProgress) {
    return Gfx.ready().then(async () => {
      const T = Gfx.T, lib = Gfx.lib;
      let env = null;
      try { const re = await import('three/addons/environments/RoomEnvironment.js'); env = re.RoomEnvironment; } catch (e) { env = null; }
      const G = Gfx.stage(canvas, { bloom: 0.75, radius: 0.55, thresh: 0.82, exposure: 1.35, fov: 38, pixels: 2.2e6, samples: 2 });
      const scene = G.scene, camera = G.camera, renderer = G.renderer;
      camera.near = 0.01; camera.far = 3000; camera.updateProjectionMatrix();
      const BASEFOV = 38;
      const V3 = (x, y, z) => new T.Vector3(x, y, z);
      const col = (hex, k) => new T.Color(hex).multiplyScalar(k == null ? 1 : k);
      const inst = { G, view: 'earth', overlay: 'stab', mode: 'title', selected: -1, hover: -1, handlers: {}, S: null };

      if (env) { const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new env(), 0.04).texture; scene.environmentIntensity = 0.22; pm.dispose(); }

      /* ---------- light ---------- */
      const sunDir = V3(0.86, 0.30, 0.42).normalize();
      const sun = new T.DirectionalLight(0xfff0e0, 3.4); sun.position.copy(sunDir).multiplyScalar(50); scene.add(sun);
      scene.add(new T.HemisphereLight(0x2a3f66, 0x07080a, 0.45));
      const earthshine = new T.PointLight(0x4a7bd0, 2.2, 0, 2); scene.add(earthshine);
      const doomLight = new T.PointLight(0xff3a1a, 0, 0, 1.2); doomLight.position.set(-6, 3.5, -7); scene.add(doomLight);

      /* ---------- sky ---------- */
      const stars = Gfx.stars(5200, 900, 11, true); scene.add(stars);
      const sunGlare = Gfx.glow(0xffe0b0, 26, 1.9); sunGlare.position.copy(sunDir).multiplyScalar(120); scene.add(sunGlare);
      const sunCore = Gfx.glow(0xfff4e0, 8, 3.0); sunCore.position.copy(sunDir).multiplyScalar(119); scene.add(sunCore);
      const doomGlow = Gfx.glow(0xff2a10, 16, 0); doomGlow.position.set(-8, 4.5, -10); scene.add(doomGlow);
      const doomGlow2 = Gfx.glow(0xff6a30, 6, 0); doomGlow2.position.set(-8, 4.5, -10); scene.add(doomGlow2);

      /* ---------- Earth ---------- */
      const tilt = new T.Group(); tilt.rotation.z = 0.4; scene.add(tilt);
      const earthRoot = new T.Group(); tilt.add(earthRoot);
      const planet = Gfx.planet({ radius: 1, sea: 0.52, seed: 2.7, clouds: 0.3, cloudColor: 0xf4f6fa, lights: 1.0, sunPower: 2.5, ambient: 0.011, atmo: 0x5b9bff, atmoPower: 1.15, atmoSize: 1.075,
        deep: 0x06224a, shallow: 0x1a6aa3, land: 0x3d6a33, high: 0x7d7058, ice: 0xe8f0f8, iceLat: 0.86, detail: 1 });
      planet.setSun(sunDir); earthRoot.add(planet.group);
      // continents: mask, night lights and overlay tint are canvas textures read in the surface shader (lat/lon -> equirectangular)
      const MW = 2048, MH = 1024;
      const maskCv = document.createElement('canvas'); maskCv.width = MW; maskCv.height = MH;
      (function () {
        const raw = document.createElement('canvas'); raw.width = MW; raw.height = MH; const c = raw.getContext('2d');
        c.fillStyle = '#000'; c.fillRect(0, 0, MW, MH); c.fillStyle = '#fff';
        for (const poly of LAND) { c.beginPath(); poly.forEach((p, i) => { const x = (p[0] + 180) / 360 * MW, y = (90 - p[1]) / 180 * MH; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.fill(); }
        const m = maskCv.getContext('2d'); m.filter = 'blur(3px)'; m.drawImage(raw, 0, 0); m.filter = 'none';
      })();
      const mkTex = (cv) => { const t = new T.CanvasTexture(cv); t.colorSpace = T.NoColorSpace; t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; return t; };
      const LW = 512, LH = 256;
      const lightCv = document.createElement('canvas'); lightCv.width = LW; lightCv.height = LH;
      const tintCv = document.createElement('canvas'); tintCv.width = LW; tintCv.height = LH;
      const maskTex = mkTex(maskCv), lightTex = mkTex(lightCv), tintTex = mkTex(tintCv);
      {
        const mat = planet.surface.material;
        let fs = mat.fragmentShader;
        fs = fs.replace('uniform sampler2D uCells;', 'uniform sampler2D uCells; uniform sampler2D uMask; uniform sampler2D uLightMap; uniform sampler2D uTint;');
        fs = fs.replace('float h=fbm(n*2.2+uSeed)*0.75+fbm(n*7.0+uSeed*3.0)*0.25*uDetail;',
          'vec2 muv=vec2(atan(-n.z,n.x)/6.2831853+0.5, asin(clamp(n.y,-1.0,1.0))/3.14159265+0.5); float mk=texture2D(uMask,muv).r; float h=mk*0.55+0.25+(fbm(n*2.2+uSeed)-0.5)*0.34*(0.35+mk)+(fbm(n*8.0+uSeed*3.0)-0.5)*0.12;');
        fs = fs.replace('night=land*(1.0-ice)*smoothstep(0.52,0.6,fbm(n*30.0)+fbm(n*3.0)*0.35);',
          'float lm=texture2D(uLightMap,muv).r; night=land*(1.0-ice)*smoothstep(0.50,0.60,fbm(n*34.0)+fbm(n*3.0)*0.35+lm*0.5)*smoothstep(0.05,0.5,lm); vec4 tn=texture2D(uTint,muv); col=mix(col,tn.rgb*0.9,tn.a*0.4*land);');
        const u = Object.assign({}, mat.uniforms, { uMask: { value: maskTex }, uLightMap: { value: lightTex }, uTint: { value: tintTex } });
        planet.surface.material = new T.ShaderMaterial({ uniforms: u, vertexShader: mat.vertexShader, fragmentShader: fs });
        mat.dispose(); planet.uniforms = u;
      }
      /* ---------- the Moon ---------- */
      const moon = Gfx.planet({ radius: 0.27, sea: -1, seed: 5.1, atmo: false, land: 0x8d8b84, high: 0xb9b5aa, ice: 0xb9b5aa, iceLat: 2, sunPower: 2.5, ambient: 0.006, detail: 1.4 });
      moon.setSun(sunDir); moon.group.position.set(3.0, 1.15, -4.4); scene.add(moon.group);

      /* ---------- bloc bars on the globe ---------- */
      const ll = (lat, lon, r) => { const f = lat * Math.PI / 180, l = lon * Math.PI / 180; return V3(r * Math.cos(f) * Math.cos(l), r * Math.sin(f), -r * Math.cos(f) * Math.sin(l)); };
      const barGeo = new T.BoxGeometry(1, 1, 1); barGeo.translate(0, 0.5, 0);
      const capGeo = new T.OctahedronGeometry(1, 0), ringGeo = new T.RingGeometry(0.75, 1, 28);
      const markers = [], pickGroup = new T.Group(); earthRoot.add(pickGroup);
      D.BLOCS.forEach((b, i) => {
        const g = new T.Group(); const n = ll(b.lat, b.lon, 1); g.position.copy(n.clone().multiplyScalar(1.004));
        g.quaternion.setFromUnitVectors(V3(0, 1, 0), n);
        const w = 0.010 + 0.0045 * Math.sqrt(b.pop / 100);
        const bar = new T.Mesh(barGeo, new T.MeshBasicMaterial({ color: 0xffffff })); bar.scale.set(w, 0.05, w);
        const cap = new T.Mesh(capGeo, new T.MeshBasicMaterial({ color: 0xffffff })); cap.scale.setScalar(w * 1.15);
        const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0x566065, side: T.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(w * 2.4); ring.position.y = 0.002;
        const halo = Gfx.glow(0xffffff, 0.12, 0.7); 
        g.add(bar, cap, ring, halo); pickGroup.add(g);
        markers.push({ g, bar, cap, ring, halo, n, w, h: 0.05 });
      });
      const selRing = new T.Mesh(new T.RingGeometry(0.9, 1, 40), new T.MeshBasicMaterial({ color: col(0xffe2a3, 2.2), side: T.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })); selRing.visible = false; selRing.rotation.x = -Math.PI / 2; earthRoot.add(selRing);

      /* ---------- the Ark and the yard ---------- */
      const yard = new T.Group(); scene.add(yard);
      const ship = new T.Group(); yard.add(ship); ship.scale.setScalar(0.26);
      const M = {   // materials
        hull: new T.MeshStandardMaterial({ color: 0xc9ccc6, metalness: 0.55, roughness: 0.42 }), dark: new T.MeshStandardMaterial({ color: 0x2c3236, metalness: 0.7, roughness: 0.5 }),
        steel: new T.MeshStandardMaterial({ color: 0x8c969a, metalness: 0.85, roughness: 0.35 }), plate: new T.MeshStandardMaterial({ color: 0x5f686c, metalness: 0.6, roughness: 0.55 }),
        gold: new T.MeshStandardMaterial({ color: 0xb9893a, metalness: 0.9, roughness: 0.3 }), panel: new T.MeshStandardMaterial({ color: 0x14243f, metalness: 0.5, roughness: 0.35, emissive: 0x050a14 }),
        amber: new T.MeshBasicMaterial({ color: col(0xffc66a, 2.6) }), green: new T.MeshBasicMaterial({ color: col(0x62c795, 2.4) }), cyan: new T.MeshBasicMaterial({ color: col(0x7fd8ff, 2.4) }),
        red: new T.MeshBasicMaterial({ color: col(0xff5f4a, 2.4) }), hot: new T.MeshBasicMaterial({ color: col(0xff8a3a, 2.6) }), blue: new T.MeshBasicMaterial({ color: col(0x6fa8ff, 2.4) }), lamp: new T.MeshBasicMaterial({ color: col(0xffe2a3, 2.4) })
      };
      const cyl = (rt, rb, h, seg, mat) => new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 24), mat);
      const rotX = (m) => { m.rotation.z = Math.PI / 2; return m; };             // cylinder axis -> x
      const bx = (w, h, d, mat) => new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      const modules = {};
      function mod(type, x) { const g = new T.Group(); g.position.x = x; const solid = new T.Group(); g.add(solid); modules[type] = { type, g, solid, ghost: null, lamp: null, x }; ship.add(g); return modules[type]; }
      function addGhost(m, w, h, d, cx) { const e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), new T.LineBasicMaterial({ color: 0x8e9a9e, transparent: true, opacity: 0.25, depthWrite: false })); e.position.x = cx || 0; m.g.add(e); m.ghost = e; }
      function addLamp(m, y, z) { const l = new T.Mesh(new T.SphereGeometry(0.014, 10, 8), M.amber.clone()); l.position.set(0, y, z || 0); m.g.add(l); m.lamp = l; }
      // spine truss: four longerons, rings and diagonals (merged)
      (function () {
        const parts = [], add = (geo, x, y, z, rx, ry, rz) => { const g = geo.clone(); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); parts.push(g); };
        const L = 1.15, s = 0.034;
        for (const y of [-1, 1]) for (const z of [-1, 1]) add(new T.BoxGeometry(L, 0.006, 0.006), 0.0, y * s, z * s);
        for (let i = 0; i <= 22; i++) { const x = -0.57 + i * 0.05; add(new T.BoxGeometry(0.004, 0.068, 0.004), x, 0, s); add(new T.BoxGeometry(0.004, 0.068, 0.004), x, 0, -s); add(new T.BoxGeometry(0.004, 0.004, 0.068), x, s, 0); add(new T.BoxGeometry(0.004, 0.004, 0.068), x, -s, 0);
          if (i < 22) { const dl = Math.hypot(0.05, 0.068); const ang = Math.atan2(0.068, 0.05); add(new T.BoxGeometry(dl, 0.003, 0.003), x + 0.025, 0, s, 0, 0, i % 2 ? ang : -ang); add(new T.BoxGeometry(dl, 0.003, 0.003), x + 0.025, 0, -s, 0, 0, i % 2 ? -ang : ang); } }
        const merged = lib.mergeGeometries(parts); ship.add(new T.Mesh(merged, M.steel));
      })();
      // shield disc (front, +x)
      const shield = mod('shield', 0.60); {
        const d1 = rotX(cyl(0.25, 0.25, 0.035, 56, M.plate)); const d2 = rotX(cyl(0.21, 0.21, 0.05, 56, M.dark)); d2.position.x = 0.03;
        const rim = new T.Mesh(new T.TorusGeometry(0.25, 0.008, 8, 64), M.cyan.clone()); rim.rotation.y = Math.PI / 2; rim.position.x = -0.002;
        const field = new T.Mesh(new T.TorusGeometry(0.30, 0.004, 6, 72), M.blue.clone()); field.rotation.y = Math.PI / 2; field.position.x = 0.03;
        const field2 = new T.Mesh(new T.TorusGeometry(0.34, 0.003, 6, 72), M.blue.clone()); field2.rotation.y = Math.PI / 2; field2.position.x = 0.07;
        const ribs = []; for (let i = 0; i < 12; i++) { const r = bx(0.012, 0.02, 0.23, M.steel); r.rotation.x = i * Math.PI / 6; r.position.x = 0.018; ribs.push(r); }
        shield.solid.add(d1, d2, rim, field, field2, ...ribs); shield.field = [field, field2]; addGhost(shield, 0.12, 0.54, 0.54, 0.02); addLamp(shield, 0.29, 0);
      }
      // hull
      const hull = mod('hull', 0.28); {
        const body = rotX(cyl(0.085, 0.085, 0.36, 40, M.hull)); const capA = rotX(cyl(0.06, 0.085, 0.05, 40, M.hull)); capA.position.x = 0.205; const capB = rotX(cyl(0.085, 0.07, 0.04, 40, M.dark)); capB.position.x = -0.2;
        hull.solid.add(body, capA, capB);
        for (let i = 0; i < 6; i++) { const band = new T.Mesh(new T.TorusGeometry(0.0865, 0.0025, 6, 40), M.plate); band.rotation.y = Math.PI / 2; band.position.x = -0.15 + i * 0.065; hull.solid.add(band); }
        const wins = new T.InstancedMesh(new T.BoxGeometry(0.010, 0.006, 0.004), M.amber, 120); const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sc = V3(1, 1, 1);
        let k = 0; for (let ring = 0; ring < 10; ring++) for (let a = 0; a < 12; a++) { const ang = a / 12 * Math.PI * 2 + (ring % 2) * 0.26; e.set(ang, 0, 0); q.setFromEuler(e); m4.compose(V3(-0.15 + ring * 0.034, Math.cos(ang) * 0.0865, Math.sin(ang) * 0.0865), q, sc); wins.setMatrixAt(k++, m4); }
        hull.solid.add(wins); addGhost(hull, 0.44, 0.19, 0.19, 0); addLamp(hull, 0.115, 0);
      }
      // spin ring
      const spin = mod('spin', 0.28); {
        const ringM = new T.Mesh(new T.TorusGeometry(0.19, 0.022, 14, 72), M.hull); ringM.rotation.y = Math.PI / 2;
        const inner = new T.Mesh(new T.TorusGeometry(0.19, 0.0235, 6, 72, Math.PI * 2), M.dark); inner.rotation.y = Math.PI / 2; inner.scale.set(1, 1, 0.35);
        const spokes = []; for (let i = 0; i < 6; i++) { const s = cyl(0.004, 0.004, 0.105, 6, M.steel); s.position.set(0, 0.1375, 0); const pv = new T.Group(); pv.rotation.x = i * Math.PI / 3; pv.add(s); spokes.push(pv); }
        const wins = new T.InstancedMesh(new T.BoxGeometry(0.008, 0.007, 0.007), M.amber, 90); const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sc = V3(1, 1, 1);
        for (let a = 0; a < 90; a++) { const ang = a / 90 * Math.PI * 2; e.set(ang, 0, 0); q.setFromEuler(e); m4.compose(V3(0, Math.cos(ang) * 0.2125, Math.sin(ang) * 0.2125), q, sc); wins.setMatrixAt(a, m4); }
        const rot = new T.Group(); rot.add(ringM, inner, ...spokes, wins); spin.solid.add(rot); spin.rot = rot; addGhost(spin, 0.07, 0.46, 0.46, 0); addLamp(spin, 0.26, 0);
      }
      // farms: three green drums
      const farms = mod('farms', 0.0); {
        for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 3; const d = rotX(cyl(0.042, 0.042, 0.22, 24, M.hull)); d.position.set(0, Math.cos(a) * 0.105, Math.sin(a) * 0.105);
          for (let j = 0; j < 4; j++) { const band = new T.Mesh(new T.TorusGeometry(0.0425, 0.004, 6, 28), M.green.clone()); band.rotation.y = Math.PI / 2; band.position.set(-0.075 + j * 0.05, d.position.y, d.position.z); farms.solid.add(band); }
          const link = bx(0.02, 0.012, 0.012, M.steel); link.position.set(0.0, d.position.y * 0.55, d.position.z * 0.55); link.scale.set(1, 1, 1); farms.solid.add(d, link); }
        addGhost(farms, 0.26, 0.3, 0.3, 0); addLamp(farms, 0.17, 0);
      }
      // embryo bank (cryo spheres) and archive (library)
      const embryo = mod('embryo', 0.16); {
        const fr = bx(0.12, 0.004, 0.004, M.steel); fr.position.y = -0.1; embryo.solid.add(fr);
        for (let i = 0; i < 5; i++) { const s = new T.Mesh(new T.SphereGeometry(0.026, 18, 14), i % 2 ? M.cyan.clone() : M.hull); s.position.set(-0.05 + i * 0.025, -0.12 + (i % 2) * 0.012, (i % 3 - 1) * 0.02); embryo.solid.add(s); }
        addGhost(embryo, 0.14, 0.07, 0.08, 0); embryo.ghost.position.set(0, -0.12, 0); addLamp(embryo, -0.17, 0);
      }
      const archive = mod('archive', 0.14); {
        const b = bx(0.1, 0.07, 0.08, M.hull); b.position.y = 0.12; archive.solid.add(b);
        for (let i = 0; i < 5; i++) { const s = bx(0.012, 0.003, 0.082, M.amber); s.position.set(-0.04 + i * 0.02, 0.12, 0); archive.solid.add(s); }
        addGhost(archive, 0.1, 0.07, 0.08, 0); archive.ghost.position.set(0, 0.12, 0); addLamp(archive, 0.19, 0);
      }
      // reactor with four radiator wings
      const reactor = mod('reactor', -0.2); {
        const core = rotX(cyl(0.055, 0.055, 0.16, 28, M.dark)); const ring1 = rotX(cyl(0.06, 0.06, 0.02, 28, M.gold)); ring1.position.x = 0.07; const ring2 = ring1.clone(); ring2.position.x = -0.07;
        reactor.solid.add(core, ring1, ring2);
        for (let i = 0; i < 4; i++) { const wing = new T.Group(); const pnl = bx(0.2, 0.003, 0.14, M.steel); pnl.position.set(0, 0.12, 0); const edge = bx(0.2, 0.004, 0.003, M.hot.clone()); edge.position.set(0, 0.12, 0.07); const edge2 = edge.clone(); edge2.position.z = -0.07; const arm = bx(0.012, 0.07, 0.006, M.steel); arm.position.y = 0.075; wing.add(pnl, edge, edge2, arm); wing.rotation.x = i * Math.PI / 2 + Math.PI / 4; reactor.solid.add(wing); }
        addGhost(reactor, 0.22, 0.5, 0.5, 0); addLamp(reactor, 0.04, 0.07);
      }
      // drive: three variants
      const drive = mod('drive', -0.5); {
        const gPulse = new T.Group(), gFusion = new T.Group(), gSail = new T.Group();
        const plate = rotX(cyl(0.2, 0.2, 0.018, 48, M.dark)); plate.position.x = -0.09; const dome = new T.Mesh(new T.SphereGeometry(0.2, 32, 12, 0, Math.PI * 2, 0, 0.35), M.plate); dome.rotation.z = Math.PI / 2; dome.position.x = -0.09; dome.scale.set(0.5, 1, 1);
        gPulse.add(plate, dome); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const sh = rotX(cyl(0.012, 0.012, 0.13, 10, M.steel)); sh.position.set(-0.025, Math.cos(a) * 0.05, Math.sin(a) * 0.05); const piston = rotX(cyl(0.018, 0.018, 0.04, 10, M.gold)); piston.position.set(-0.07, Math.cos(a) * 0.05, Math.sin(a) * 0.05); gPulse.add(sh, piston); }
        const prof = []; for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new T.Vector2(0.03 + 0.15 * Math.pow(t, 1.5), -t * 0.2)); }
        const bell = new T.Mesh(new T.LatheGeometry(prof, 36), new T.MeshStandardMaterial({ color: 0x575f63, metalness: 0.9, roughness: 0.35, side: T.DoubleSide })); bell.rotation.z = Math.PI / 2; bell.position.x = 0.0; bell.rotation.z = -Math.PI / 2;
        gFusion.add(bell); for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.TorusGeometry(0.1 + i * 0.03, 0.006, 8, 40), M.blue.clone()); c.rotation.y = Math.PI / 2; c.position.x = -0.055 - i * 0.045; gFusion.add(c); }
        const plume = Gfx.glow(0x7fb8ff, 0.5, 0); plume.position.set(-0.28, 0, 0); gFusion.add(plume); drive.plume = plume;
        const sail = rotX(cyl(0.55, 0.55, 0.002, 64, new T.MeshBasicMaterial({ color: col(0xcfe0ff, 0.8), transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false }))); sail.position.x = -0.32; gSail.add(sail);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; const t = cyl(0.0015, 0.0015, 0.34, 4, M.steel); t.position.set(-0.16, Math.cos(a) * 0.27, Math.sin(a) * 0.27); t.rotation.z = Math.PI / 2 + Math.atan2(0.27, 0.34) * 0; gSail.add(t); }
        const dish = new T.Mesh(new T.SphereGeometry(0.06, 20, 10, 0, Math.PI * 2, 0, 1.0), M.hull); dish.rotation.z = Math.PI / 2; dish.position.x = -0.05; gSail.add(dish);
        drive.solid.add(gPulse, gFusion, gSail); drive.variants = { pulse: gPulse, fusion: gFusion, sail: gSail };
        addGhost(drive, 0.3, 0.4, 0.4, -0.08); addLamp(drive, 0.23, 0);
      }
      // shipyard gantry: grows with the yard level (frames, rails, arms, panels, tugs, dish)
      const gantry = new T.Group(); yard.add(gantry); const yardParts = [];
      (function () {
        const addP = (lv, obj) => { obj.userData.lv = lv; gantry.add(obj); yardParts.push(obj); return obj; };
        const frameGeo = (() => { const p = [], s = 0.40, t = 0.005; p.push(new T.BoxGeometry(t, t, 2 * s + t).translate(0, s, 0), new T.BoxGeometry(t, t, 2 * s + t).translate(0, -s, 0), new T.BoxGeometry(t, 2 * s + t, t).translate(0, 0, s), new T.BoxGeometry(t, 2 * s + t, t).translate(0, 0, -s)); return lib.mergeGeometries(p); })();
        [0.45, 0.2, -0.05, -0.3, -0.52].forEach((x, i) => { const f = new T.Mesh(frameGeo, M.steel); f.position.x = x * 0.26 / 0.26 * 1; f.scale.set(1, 1, 1); addP(i === 0 ? 1 : i + 1, f); });
        const rails = lib.mergeGeometries([[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => new T.BoxGeometry(1.1, 0.005, 0.005).translate(-0.04, a * 0.40, b * 0.40)));
        addP(1, new T.Mesh(rails, M.steel));
        const pad = new T.Mesh(new T.BoxGeometry(0.5, 0.01, 0.34), M.plate); pad.position.set(-0.1, -0.52, 0); addP(0, pad);
        const strutGeo = lib.mergeGeometries([new T.BoxGeometry(0.01, 0.12, 0.01).translate(0.2, -0.46, 0.14), new T.BoxGeometry(0.01, 0.12, 0.01).translate(0.2, -0.46, -0.14), new T.BoxGeometry(0.01, 0.12, 0.01).translate(-0.4, -0.46, 0.14), new T.BoxGeometry(0.01, 0.12, 0.01).translate(-0.4, -0.46, -0.14)]);
        addP(0, new T.Mesh(strutGeo, M.steel));
        for (const sgn of [1, -1]) { const arr = new T.Group(); const pn = bx(0.7, 0.004, 0.22, M.panel); pn.position.set(0, 0, 0); const frm = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.7, 0.006, 0.22)), new T.LineBasicMaterial({ color: 0xaab4b8 })); const mast = bx(0.012, 0.012, 0.3, M.steel); mast.position.z = -sgn * 0.16 * 0; arr.add(pn, frm); arr.position.set(-0.1, 0.5 * 0.0 + 0.0, sgn * 0.78); arr.rotation.x = 0; const bar = bx(0.01, 0.01, 0.4, M.steel); bar.position.set(-0.1, 0, sgn * 0.57); addP(3, arr); addP(3, bar); }
        const crane = new T.Group(); const base = cyl(0.03, 0.04, 0.05, 12, M.dark); base.position.y = 0.42; const arm1 = bx(0.01, 0.22, 0.01, M.hot.clone()); arm1.position.set(0, 0.52, 0); const arm2 = bx(0.2, 0.01, 0.01, M.steel); arm2.position.set(0.1, 0.63, 0); const hook = bx(0.01, 0.06, 0.01, M.lamp); hook.position.set(0.2, 0.6, 0); crane.add(base, arm1, arm2, hook); crane.position.x = 0.1; addP(2, crane); yard.userData.crane = crane;
        const station = new T.Group(); const sring = new T.Mesh(new T.TorusGeometry(0.1, 0.015, 8, 36), M.hull); const shub = cyl(0.025, 0.025, 0.12, 12, M.steel); shub.rotation.x = Math.PI / 2; station.add(sring, shub); for (let i = 0; i < 20; i++) { const w = bx(0.008, 0.006, 0.006, M.amber); const a = i / 20 * Math.PI * 2; w.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.016); station.add(w); }
        station.position.set(-0.5, 0.0, 0.62); station.rotation.y = 0.5; addP(5, station); yard.userData.station = station;
        for (let i = 0; i < 3; i++) { const tug = new T.Group(); tug.add(bx(0.05, 0.025, 0.03, M.hull), bx(0.02, 0.004, 0.06, M.panel)); const l = new T.Mesh(new T.SphereGeometry(0.005, 6, 6), M.green.clone()); l.position.set(0.028, 0, 0); tug.add(l); tug.position.set(0.3 - i * 0.25, 0.55 + 0.04 * i, -0.3 - i * 0.07); tug.userData.ph = i * 2; addP(6 + i, tug); }
        const dishG = new T.Group(); const dsh = new T.Mesh(new T.SphereGeometry(0.1, 20, 10, 0, Math.PI * 2, 0, 0.9), M.hull); dsh.rotation.x = Math.PI; dsh.position.y = 0.1; const mast2 = cyl(0.004, 0.004, 0.1, 6, M.steel); mast2.position.y = 0.05; dishG.add(dsh, mast2); dishG.position.set(0.5, 0.42, -0.4); addP(8, dishG);
        const beacon = Gfx.glow(0xff5f4a, 0.08, 2); beacon.position.set(0.5, 0.58, -0.4); addP(4, beacon); yard.userData.beacon = beacon;
        const beacon2 = Gfx.glow(0x62c795, 0.08, 2); beacon2.position.set(-0.55, 0.42, 0.42); addP(2, beacon2); yard.userData.beacon2 = beacon2;
      })();
      yard.add(Gfx.glow(0xffc88a, 1.0, 0.0));
      const yardGlow = Gfx.glow(0xffd8a0, 0.9, 0.55); yardGlow.position.set(0, 0, 0); yard.add(yardGlow);
      const YARD_POS = V3(0.86, 0.34, 0.96).normalize().multiplyScalar(1.34);
      function orientYard() { const up = YARD_POS.clone().normalize(), tan = V3(0, 1, 0).cross(up).normalize(); const z = tan.clone().cross(up).normalize(); const m = new T.Matrix4().makeBasis(tan, up, z); yard.quaternion.setFromRotationMatrix(m); yard.position.copy(YARD_POS); }
      orientYard();
      earthshine.position.set(0, 0, 0);

      /* ---------- comet shower ---------- */
      const NC = 46, cPos = new Float32Array(NC * 6), cCol = new Float32Array(NC * 6);
      const comets = [];
      const cGeo = new T.BufferGeometry(); cGeo.setAttribute('position', new T.BufferAttribute(cPos, 3)); cGeo.setAttribute('color', new T.BufferAttribute(cCol, 3));
      const cLines = new T.LineSegments(cGeo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); cLines.frustumCulled = false; scene.add(cLines);
      const cHeads = []; for (let i = 0; i < NC; i++) { const h = Gfx.glow(0xbfe0ff, 0.12, 1.4); h.visible = false; scene.add(h); cHeads.push(h); }
      const rr = Gfx.rng(33);
      function spawnComet(c, first) {
        const dir = V3(0.55 + (rr() - 0.5) * 0.6, -0.28 + (rr() - 0.5) * 0.5, 0.75 + (rr() - 0.5) * 0.5).normalize();
        const aim = V3((rr() - 0.5) * 7, (rr() - 0.5) * 4, (rr() - 0.5) * 3);
        const far = 16 + rr() * 14, start = aim.clone().addScaledVector(dir, -far * (first ? rr() : 1));
        c.p = start; c.v = dir.multiplyScalar(2.2 + rr() * 3.6); c.len = 0.6 + rr() * 2.2; c.t = rr();
      }
      for (let i = 0; i < NC; i++) { const c = {}; spawnComet(c, true); comets.push(c); }
      /* impacts: a streak hits a marker, then a fireball */
      const impacts = [];
      const fireTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,230,1)'); q.addColorStop(0.2, 'rgba(255,170,70,0.8)'); q.addColorStop(0.6, 'rgba(255,60,20,0.25)'); q.addColorStop(1, 'rgba(255,40,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
      function impactAt(i, sev) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: fireTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, color: col(0xffffff, 1.6) })); sp.visible = false; scene.add(sp);
        const streak = Gfx.glow(0xffe0b0, 0.1, 2.5); streak.visible = false; scene.add(streak);
        impacts.push({ i, sev, age: 0, sp, streak, from: V3(-3.5, 2.0, -3.0) });
      }
      /* launch traffic */
      const padLocal = ll(28.5, -80.6, 1.0), rockets = [];
      for (let i = 0; i < 10; i++) { const r = { sp: Gfx.glow(0xffb070, 0.05, 2.2), trail: [], age: 99, dur: 4 }; r.sp.visible = false; scene.add(r.sp); for (let j = 0; j < 6; j++) { const t = Gfx.glow(0xff9050, 0.03 * (1 - j * 0.12), 1.2 - j * 0.15); t.visible = false; scene.add(t); r.trail.push(t); } rockets.push(r); }
      function launchRocket() { const r = rockets.find((x) => x.age >= x.dur); if (!r) return; r.age = 0; r.dur = 3.5 + Math.random() * 1.5; r.off = (Math.random() - 0.5) * 0.04; }
      const tmpP = V3(0, 0, 0), tmpC = V3(0, 0, 0), tmpQ = V3(0, 0, 0);
      function bez(a, b, c, t, out) { const u = 1 - t; return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z); }

      /* ---------- overlay: bars, tint, lights ---------- */
      function paintMaps(S) {
        const lc = lightCv.getContext('2d'), tc = tintCv.getContext('2d');
        lc.globalCompositeOperation = 'source-over'; lc.fillStyle = 'rgb(18,18,18)'; lc.fillRect(0, 0, LW, LH); lc.globalCompositeOperation = 'lighter';
        tc.clearRect(0, 0, LW, LH);
        D.BLOCS.forEach((db, i) => {
          const b = S.blocs[i], x = (db.lon + 180) / 360 * LW, y = (90 - db.lat) / 180 * LH, sx = 1 / Math.max(0.35, Math.cos(db.lat * Math.PI / 180));
          const lit = b.collapsed ? 0.02 : clamp01((0.25 + 0.75 * Math.min(1, Math.pow(db.pop / 700, 0.5))) * clamp01(b.stab / 65) * (1 - 0.6 * b.scar));
          lc.save(); lc.translate(x, y); lc.scale(sx, 1); const r = 14 + 14 * Math.min(1, Math.sqrt(db.pop / 800));
          const g = lc.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(255,255,255,${(0.95 * lit).toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); lc.fillStyle = g; lc.fillRect(-r, -r, 2 * r, 2 * r); lc.restore();
          const c = overlayColor(S, b, i);
          tc.save(); tc.translate(x, y); tc.scale(sx, 1); const rt = 13 + 9 * Math.min(1, Math.sqrt(db.pop / 800));
          const g2 = tc.createRadialGradient(0, 0, 0, 0, 0, rt); g2.addColorStop(0, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.85)`); g2.addColorStop(0.7, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0.45)`); g2.addColorStop(1, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0)`); tc.fillStyle = g2; tc.fillRect(-rt, -rt, 2 * rt, 2 * rt); tc.restore();
        });
        lightTex.needsUpdate = true; tintTex.needsUpdate = true;
      }
      const clamp01 = (x) => Math.max(0, Math.min(1, x));
      function overlayValue(S, b, i) {
        const R = window.ExodusRules;
        if (inst.overlay === 'stab') return b.collapsed ? 0 : b.stab / 100;
        if (inst.overlay === 'ind') return b.collapsed ? 0 : clamp01(D.BLOCS[i].ind * R.blocEff(S, b) / 10);
        if (inst.overlay === 'kno') return b.collapsed ? 0 : clamp01(D.BLOCS[i].kno * R.blocEff(S, b) / 10);
        return b.collapsed ? 0 : b.trust / 100;
      }
      function overlayColor(S, b, i) {
        if (b.collapsed) return [90, 40, 34];
        if (inst.overlay === 'stab') return ramp(R_STAB, b.stab);
        if (inst.overlay === 'trust') return ramp(R_TRUST, b.trust);
        return ramp(R_AMT, overlayValue(S, b, i));
      }
      function paintMarkers(S) {
        markers.forEach((m, i) => {
          const b = S.blocs[i], v = overlayValue(S, b, i), c = overlayColor(S, b, i), k = b.collapsed ? 0.9 : 2.0;
          const h = b.collapsed ? 0.012 : 0.02 + 0.15 * v; m.h = h; m.bar.scale.y = h; m.cap.position.y = h + m.w * 0.9;
          const cc = new T.Color(c[0] / 255, c[1] / 255, c[2] / 255).multiplyScalar(k); m.bar.material.color.copy(cc).multiplyScalar(0.8); m.cap.material.color.copy(cc);
          m.halo.material.color.copy(new T.Color(c[0] / 255, c[1] / 255, c[2] / 255)).multiplyScalar(b.collapsed ? 0.2 : 0.9); m.halo.position.y = h + m.w; m.halo.scale.setScalar(0.07 + 0.05 * v);
          m.ring.material.color.set(b.joined ? col(0xffe2a3, 2.2) : b.collapsed ? 0x6e1a10 : 0x566065); m.ring.material.opacity = b.joined ? 1 : 0.8;
        });
      }

      /* ---------- state -> visuals ---------- */
      let doom = 0, doomTarget = 0, lastFlashTurn = -1, liftN = 0;
      inst.setState = function (S, fresh) {
        inst.S = S; const R = window.ExodusRules;
        doomTarget = S.d.dang;
        if (fresh) { doom = doomTarget; lastFlashTurn = S.turn; }
        paintMarkers(S); paintMaps(S);
        // ship modules
        const g = S.design;
        for (const t of D.MODULE_ORDER) {
          const m = modules[t], P = S.proj[t], on = P.on && (t !== 'spin' || g.spin);
          m.ghost.visible = true; m.ghost.material.opacity = on ? 0.55 : (D.MODULES[t].required ? 0.22 : 0.1); m.ghost.material.color.set(on ? 0xe3a52c : 0x8e9a9e);
          let k = on ? (P.stage === 'done' || P.stage === 'asm' || P.stage === 'test' || P.stage === 'rework' ? 1 : P.lifted) : 0; if (P.stage === 'asm') k = 0.55 + 0.45 * Math.max(0, 1 - P.left / R.asmTurns(S, t));
          if (P.stage === 'test' || P.stage === 'rework') k = 1; if (P.stage === 'done') k = 1;
          m.solid.visible = k > 0.03; m.solid.scale.setScalar(0.35 + 0.65 * Math.sqrt(Math.max(0, k)));
          if (m.solid.visible && P.stage !== 'done' && P.stage !== 'test' && P.stage !== 'rework') m.solid.scale.setScalar(0.3 + 0.7 * Math.sqrt(k));
          m.lamp.visible = on || D.MODULES[t].required;
          const lm = m.lamp.material; lm.color.set(!on ? 0x566065 : P.stage === 'done' ? (P.tested ? col(0x62c795, 2.4) : col(0xffe2a3, 2.4)) : (P.stage === 'test' || P.stage === 'rework') ? col(0x7fd8ff, 2.6) : col(0xe3a52c, 2.2));
        }
        // field rings and drive variant, shield tier, spin ring visibility follows design
        modules.shield.solid.children.forEach((c, i) => { if (c === modules.shield.field[0]) c.visible = g.shield >= 2; if (c === modules.shield.field[1]) c.visible = g.shield >= 3; });
        const sc = 0.82 + 0.1 * g.shield; modules.shield.solid.children[0].scale.set(1, sc, sc); modules.shield.solid.children[1].scale.set(1 + 0.4 * (g.shield >= 3 ? 1 : 0), sc, sc);
        for (const k in modules.drive.variants) modules.drive.variants[k].visible = k === g.drive;
        const sailOn = g.drive === 'sail'; modules.drive.ghost.scale.set(1, sailOn ? 1.6 : 1, sailOn ? 1.6 : 1);
        yardParts.forEach((o) => { o.visible = S.infra.yard >= o.userData.lv; });
        inst.shipFx = { driveOn: S.proj.drive.stage === 'done', fusion: g.drive === 'fusion' };
        // flashes this turn
        for (const f of S.flashes) if (f.t >= lastFlashTurn && f.t >= S.turn - 1) {
          if (f.kind === 'impact') impactAt(f.bloc, f.sev); else if (f.kind === 'accident') for (let i = 0; i < 4; i++) launchRocket();
        }
        lastFlashTurn = S.turn;
        if (S.liftedNow > 0) { liftN = Math.min(8, Math.ceil(S.liftedNow / 4)); for (let i = 0; i < liftN; i++) setTimeout(launchRocket, i * 260); }
        inst.hasState = true;
      };
      inst.setOverlay = (o) => { inst.overlay = o; if (inst.S) { paintMarkers(inst.S); paintMaps(inst.S); } };

      /* ---------- camera ---------- */
      const cam = { az: 0, el: 0.1, dist: 1, target: V3(0, 0, 0), pos: V3(0, 0.5, 3.6), look: V3(0, 0, 0), userAz: 0, userEl: 0, userZoom: 1 };
      camera.position.copy(cam.pos); camera.lookAt(cam.look);
      const VIEWS = {
        title: () => ({ pos: V3(-0.6, 0.45, 3.5), look: V3(0, 0, 0) }),
        earth: () => ({ pos: V3(0.0, 0.55, 3.55), look: V3(0.05, 0.02, 0) }),
        yard: () => { const o = V3(0.95, 0.5, 1.5); return { pos: YARD_POS.clone().add(o), look: YARD_POS.clone().add(V3(0, -0.02, 0)) }; },
        hangar: () => { const o = V3(0.42, 0.2, 0.74); return { pos: YARD_POS.clone().add(o), look: YARD_POS.clone().add(V3(0, -0.005, 0)) }; }
      };
      inst.setView = (v) => { inst.view = v; cam.userAz = 0; cam.userEl = 0; cam.userZoom = 1; };
      inst.setMode = (m) => { inst.mode = m; pickGroup.visible = m === 'game'; };
      /* the stage rectangle (CSS pixels) inside the full-window canvas: the picture is centred in it */
      let rect = null;
      inst.setRect = (r) => { rect = r; layout(); };
      function layout() {
        const W = G.w, H = G.h; if (!W) return;
        const r = rect || { x: 0, y: 0, w: W, h: H }; const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        // fit the picture to the rect: height decides, width never cuts the globe
        const fit = Math.min(r.h, r.w) * 0.92;
        camera.fov = 2 * Math.atan(Math.tan(BASEFOV * Math.PI / 360) * H / fit) * 180 / Math.PI;
        camera.aspect = W / H;
        camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H); camera.updateProjectionMatrix();
      }
      inst.layout = layout;

      /* ---------- picking and dragging ---------- */
      const tmp = V3(0, 0, 0), camDir = V3(0, 0, 0);
      inst.project = function (m) { m.cap.getWorldPosition(tmp); const p = tmp.clone(); camDir.copy(camera.position).sub(p).normalize(); const nrm = m.n.clone().transformDirection(earthRoot.matrixWorld); const facing = nrm.dot(camDir); p.project(camera); return { x: (p.x * 0.5 + 0.5) * G.w, y: (-p.y * 0.5 + 0.5) * G.h, facing }; };
      inst.pick = function (px, py) {
        if (inst.mode !== 'game' || inst.view !== 'earth') return -1; let best = -1, bd = 26 * 26;
        earthRoot.updateMatrixWorld(true);
        markers.forEach((m, i) => { const p = inst.project(m); if (p.facing < 0.12) return; const d = (p.x - px) ** 2 + (p.y - py) ** 2; if (d < bd) { bd = d; best = i; } });
        return best;
      };
      inst.screenOf = (i) => { earthRoot.updateMatrixWorld(true); camera.updateMatrixWorld(); return inst.project(markers[i]); };
      let spinAdd = 0, focusTo = null, idleT = 0, dragging = false, lastX = 0, lastY = 0;
      inst.drag = function (dx, dy) {
        idleT = 0; focusTo = null;
        if (inst.view === 'earth' || inst.mode === 'title') { earthRoot.rotation.y += dx * 0.0065; earthRoot.rotation.x = Math.max(-0.5, Math.min(0.5, earthRoot.rotation.x + dy * 0.004)); }
        else { cam.userAz -= dx * 0.008; cam.userEl = Math.max(-0.6, Math.min(0.9, cam.userEl + dy * 0.006)); }
      };
      inst.wheel = function (dy) { cam.userZoom = Math.max(0.55, Math.min(1.9, cam.userZoom * (dy > 0 ? 1.08 : 0.92))); };
      inst.select = function (i, focus) {
        inst.selected = i; selRing.visible = i >= 0 && inst.mode === 'game';
        if (i >= 0) { const m = markers[i]; selRing.position.copy(m.n).multiplyScalar(1.006); selRing.quaternion.copy(m.g.quaternion); selRing.scale.setScalar(0.04);
          if (focus) { // turn the globe so the bloc faces the camera
            let best = 0, bs = -9; const lc = D.BLOCS[i]; const v = ll(lc.lat, lc.lon, 1); const q = new T.Quaternion(); const c = camera.position.clone().normalize();
            for (let a = 0; a < 72; a++) { const th = a / 72 * Math.PI * 2; const w = v.clone().applyAxisAngle(V3(0, 1, 0), th).applyAxisAngle(V3(0, 0, 1), tilt.rotation.z); const d = w.dot(c); if (d > bs) { bs = d; best = th; } }
            focusTo = best; idleT = -1.5; earthRoot.rotation.x *= 0.5; } }
      };
      inst.hoverSet = (i) => { inst.hover = i; };

      /* ---------- the frame ---------- */
      const clk = { t: 0 };
      G.onFrame((dt, t) => {
        clk.t = t;
        if (!inst.hasState && inst.mode !== 'title') { /* wait for first state */ }
        doom += (doomTarget - doom) * Math.min(1, dt * 0.8);
        const dm = Math.max(0, doom), dd = dm * dm;
        // spin and clouds
        idleT += dt;
        if (focusTo != null) { let diff = ((focusTo - earthRoot.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; earthRoot.rotation.y += diff * Math.min(1, dt * 3); if (Math.abs(diff) < 0.02) focusTo = null; }
        else if (idleT > 0.4 && inst.view === 'earth' || inst.mode === 'title' || inst.view !== 'earth') earthRoot.rotation.y += dt * (inst.mode === 'title' ? 0.03 : 0.012);
        if (planet.clouds) { planet.clouds.rotation.y += dt * 0.004; planet.group.userData.clouds.uT.value += dt; }
        // doom: glow, light, red grade, burn scars, atmosphere colour
        const dg = 0.04 + 1.6 * dd;
        doomGlow.material.color.set(0xff2a10).multiplyScalar(dg * 1.6); doomGlow2.material.color.set(0xff6a30).multiplyScalar(dg * 0.9); doomGlow.scale.setScalar(12 + 14 * dm); doomGlow2.scale.setScalar(5 + 4 * dm);
        doomLight.intensity = 0.0 + 6 * dd; G.grade.uniforms.uAlarm.value = 0.04 + 0.7 * dd;
        planet.uniforms.uBurn.value = 0.55 * dd;
        const au = planet.group.userData.atmo; if (au) { au.uCol.value.setRGB(0.36 + 0.5 * dd, 0.61 - 0.3 * dd, 1.0 - 0.7 * dd); }
        // sun glare and stars drift
        stars.rotation.y += dt * 0.002;
        // comets
        const nVis = inst.mode === 'title' ? 22 : Math.round(3 + 40 * Math.pow(dm, 1.35));
        for (let i = 0; i < NC; i++) {
          const c = comets[i]; const vis = i < nVis;
          if (vis) { c.p.addScaledVector(c.v, dt * (1 + 1.5 * dm)); if (c.p.length() > 34 || c.p.dot(c.v) > 0 && c.p.length() > 22) spawnComet(c, false); }
          const heat = Math.min(1, 0.3 + dm); const w = vis ? 1 : 0, tail = c.len * (0.6 + dm);
          const dir = c.v.clone().normalize();
          cPos[i * 6] = c.p.x; cPos[i * 6 + 1] = c.p.y; cPos[i * 6 + 2] = c.p.z; cPos[i * 6 + 3] = c.p.x - dir.x * tail; cPos[i * 6 + 4] = c.p.y - dir.y * tail; cPos[i * 6 + 5] = c.p.z - dir.z * tail;
          cCol[i * 6] = (0.75 + 0.9 * heat) * w; cCol[i * 6 + 1] = (0.85 - 0.25 * heat) * w; cCol[i * 6 + 2] = (1.2 - 0.9 * heat) * w; cCol[i * 6 + 3] = 0; cCol[i * 6 + 4] = 0; cCol[i * 6 + 5] = 0;
          const h = cHeads[i]; h.visible = vis; h.position.copy(c.p); h.material.color.setRGB((0.9 + heat) * 1.0, 0.85 - 0.3 * heat, 1.1 - 0.9 * heat).multiplyScalar(1.2); h.scale.setScalar(0.08 + 0.07 * dm);
        }
        cGeo.attributes.position.needsUpdate = true; cGeo.attributes.color.needsUpdate = true;
        // impacts
        for (let k = impacts.length - 1; k >= 0; k--) {
          const im = impacts[k]; im.age += dt; const m = markers[im.i]; const wp = m.g.getWorldPosition(tmpP.set(0, 0, 0)).clone(); const tFall = 0.9;
          if (im.age < tFall) { const u = im.age / tFall; im.streak.visible = true; im.streak.position.copy(im.from).lerp(wp, u * u); im.streak.scale.setScalar(0.12 + 0.05 * im.sev); }
          else { im.streak.visible = false; const u = (im.age - tFall) / 3; if (u > 1) { scene.remove(im.sp, im.streak); im.sp.material.dispose(); impacts.splice(k, 1); continue; } im.sp.visible = true; im.sp.position.copy(wp).multiplyScalar(1.02); const s = (0.08 + 0.28 * im.sev) * (0.3 + 1.6 * Math.sqrt(u)); im.sp.scale.setScalar(s); im.sp.material.opacity = (1 - u) * (1 - u); }
        }
        // rockets
        for (const r of rockets) { if (r.age >= r.dur) { if (r.sp.visible) { r.sp.visible = false; r.trail.forEach((x) => { x.visible = false; }); } continue; } r.age += dt; const u = r.age / r.dur;
          const a = padLocal.clone().applyMatrix4(earthRoot.matrixWorld).multiplyScalar(1.0), b = a.clone().normalize().multiplyScalar(1.9).add(V3(0.1, 0.3, 0.0)), c = YARD_POS.clone();
          const place = (obj, uu) => { bez(a, b, c, Math.max(0, Math.min(1, uu)), obj.position); };
          r.sp.visible = u < 0.98; place(r.sp, u); r.sp.scale.setScalar(0.05 * (1 - u * 0.5));
          r.trail.forEach((x, j) => { x.visible = u > 0.03 * (j + 1) && u < 0.98; place(x, u - 0.02 * (j + 1)); }); }
        // yard animations: slow roll of the spin ring, crane, tugs, beacons, drive plume
        if (modules.spin.rot) modules.spin.rot.rotation.x += dt * 0.35;
        const cr = yard.userData.crane; if (cr) { cr.rotation.y = Math.sin(t * 0.3) * 0.9; cr.position.x = 0.1 + Math.sin(t * 0.17) * 0.25; }
        const st = yard.userData.station; if (st) st.rotation.z += dt * 0.5;
        yardParts.forEach((o) => { if (o.userData.ph != null) { o.position.z += Math.sin(t * 0.5 + o.userData.ph) * dt * 0.01; } });
        const bc = yard.userData.beacon; if (bc) bc.material.color.setRGB(2.2 * (0.5 + 0.5 * Math.sin(t * 3)), 0.3, 0.2);
        const bc2 = yard.userData.beacon2; if (bc2) bc2.material.color.setRGB(0.2, 1.9 * (0.5 + 0.5 * Math.sin(t * 2.1 + 1)), 0.8);
        if (modules.drive.plume) { const on = inst.shipFx && inst.shipFx.driveOn && inst.shipFx.fusion; modules.drive.plume.material.color.setRGB(0.3, 0.55, 1.0).multiplyScalar(on ? 0.6 + 0.2 * Math.sin(t * 14) : 0); }
        modules.shield.field && modules.shield.field.forEach((f, i) => { f.material.color.setRGB(0.3, 0.55, 1.0).multiplyScalar(1.2 + 0.7 * Math.sin(t * 1.6 + i)); });
        // earth-facing fill from below the yard and the red doom fill
        earthshine.intensity = 2.0; yardGlow.material.color.setRGB(1, 0.8, 0.55).multiplyScalar(inst.view === 'earth' ? 0.5 : 0.05);
        // selection ring pulse
        if (selRing.visible) selRing.scale.setScalar(0.035 + 0.006 * Math.sin(t * 4)), selRing.material.opacity = 0.7 + 0.3 * Math.sin(t * 4);
        // camera
        const v = VIEWS[inst.mode === 'title' ? 'title' : inst.view]();
        const drift = V3(Math.sin(t * 0.11) * 0.06 + Math.sin(t * 0.07) * 0.04, Math.sin(t * 0.09) * 0.03, Math.cos(t * 0.1) * 0.04).multiplyScalar(inst.view === 'earth' || inst.mode === 'title' ? 1 : 0.35);
        let want = v.pos.clone().add(drift), look = v.look.clone();
        if (inst.view === 'earth' || inst.mode === 'title') { const k = inst.mode === 'title' ? 1 : cam.userZoom; want.z *= k; }
        else { const rel = want.clone().sub(look); rel.multiplyScalar(cam.userZoom); rel.applyAxisAngle(V3(0, 1, 0), cam.userAz); const ax = V3(0, 1, 0).cross(rel).normalize(); rel.applyAxisAngle(ax, -cam.userEl * 0.5); want = look.clone().add(rel); }
        const k = Math.min(1, dt * 2.4); cam.pos.lerp(want, k); cam.look.lerp(look, k); if (cam.pos.lengthSq() > 0 && cam.pos.length() < 1.45) cam.pos.setLength(1.45);
        camera.position.copy(cam.pos); camera.lookAt(cam.look);
        if (inst.view === 'earth' || inst.mode === 'title') camera.up.set(0, 1, 0);
        // moon slow
        moon.group.rotation.y += dt * 0.01;
        layout();
      });
      inst.start = () => G.start(); inst.stop = () => G.stop();
      inst.size = () => { G.size(); layout(); };
      window.addEventListener('resize', () => { G.size(); layout(); });
      inst.markers = markers; inst.camera = camera; inst.earthRoot = earthRoot;
      inst.setMode('title');
      return inst;
    });
  }
  window.ExodusScene = { create };
})();
