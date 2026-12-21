/* The yard props of shot 6 (a welder's helmet camera at ring 4): a gas torch with nozzle and flame, the gloved hand that holds it, a real weld seam (groove, bead,
   heat tint, glow) on the ring, and sparks as short bright streaks that fly in straight lines (vacuum: no gravity, no air).
   Pure builders: they hold no state except geometry and uniforms; intro.js sets everything from the film time. Scale: scene units where the ring's tube is 0.3 and the torch is 0.34 long. */
(function () {
  'use strict';
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };

  /* quilted white pressure-suit fabric with seams, stitching, wear and dirt; and a grey rubber for the finger pads */
  function fabricMap(T) {
    const c = cv(256, 256, (x, w, h) => {
      x.fillStyle = '#d6d4cb'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) { const v = 150 + hash(i, 3) * 100 | 0; x.fillStyle = `rgba(${v},${v},${v - 6},0.12)`; x.fillRect(hash(i, 4) * w, hash(i, 5) * h, 1 + hash(i, 6) * 2, 1 + hash(i, 7) * 2); }
      x.strokeStyle = 'rgba(90,88,80,0.55)'; x.lineWidth = 1.5; x.setLineDash([5, 3]);
      for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(i * w / 6, 0); x.lineTo(i * w / 6, h); x.stroke(); x.beginPath(); x.moveTo(0, i * h / 6); x.lineTo(w, i * h / 6); x.stroke(); }
      x.setLineDash([]); for (let i = 0; i < 18; i++) { const px = hash(i, 11) * w, py = hash(i, 12) * h, g = x.createRadialGradient(px, py, 0, px, py, 30 + hash(i, 13) * 40); g.addColorStop(0, 'rgba(70,60,50,0.18)'); g.addColorStop(1, 'rgba(70,60,50,0)'); x.fillStyle = g; x.fillRect(px - 80, py - 80, 160, 160); }
    });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  }

  /* ---------- the torch and the hand ----------
     Local frame: the origin is the work (where the flame meets the metal), +z runs back along the torch toward the hand and the camera, the flame points to -z. */
  function buildTorch(T) {
    const g = new T.Group(), S = (o) => new T.MeshStandardMaterial(o);
    const copper = S({ color: 0xb8733a, metalness: 0.92, roughness: 0.32 }), steel = S({ color: 0x6a6f74, metalness: 0.88, roughness: 0.38 }), rubber = S({ color: 0x1b1b1e, roughness: 0.9 }), brass = S({ color: 0xc9a14a, metalness: 0.9, roughness: 0.35 });
    const fab = fabricMap(T), cloth = S({ map: fab, color: 0x34363b, roughness: 0.9, metalness: 0 }), pad = S({ color: 0x1d1e21, roughness: 0.7 }), cuffM = S({ color: 0x4b4f55, metalness: 0.7, roughness: 0.42 });      // a dark graphite work glove and a steel cuff (it was white corkscrew fabric and a blue cuff: a toy)
    const lathe = (pts, mat) => { const geo = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), 28); geo.rotateX(Math.PI / 2); return new T.Mesh(geo, mat); };       // profile (radius, z) about the z axis
    const tube = (mat, r, len, z, seg) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, len, seg || 20), mat); m.rotation.x = Math.PI / 2; m.position.z = z; return m; };
    g.add(lathe([[0.0062, 0.050], [0.0078, 0.056], [0.0135, 0.074], [0.0182, 0.094], [0.0184, 0.104]], copper));              // the nozzle: a copper cone with a thick lip
    const lip = new T.Mesh(new T.TorusGeometry(0.0182, 0.0018, 6, 24), brass); lip.position.z = 0.1035; g.add(lip);
    g.add(tube(steel, 0.0176, 0.17, 0.188, 24));                                                                              // the barrel
    g.add(tube(rubber, 0.0198, 0.085, 0.222, 24));                                                                            // the grip sleeve under the hand
    const valve = new T.Mesh(new T.BoxGeometry(0.03, 0.026, 0.036), brass); valve.position.set(0, 0.0235, 0.13); g.add(valve);
    const knob = new T.Mesh(new T.CylinderGeometry(0.0105, 0.0105, 0.016, 16), S({ color: 0xa02a22, roughness: 0.6 })); knob.position.set(0, 0.043, 0.13); g.add(knob);
    const kn2 = new T.Mesh(new T.CylinderGeometry(0.0105, 0.0105, 0.016, 16), S({ color: 0x2a58a0, roughness: 0.6 })); kn2.position.set(0.0, -0.0425, 0.13); g.add(kn2);       // fuel and oxygen valves, red and blue
    g.add(tube(steel, 0.0215, 0.02, 0.272, 24));
    // two hoses leaving the back of the torch
    const hose = (col, dx) => { const sg = Math.sign(dx), pts = [new T.Vector3(dx, 0.0, 0.28), new T.Vector3(dx * 2.2, -0.022, 0.33), new T.Vector3(sg * 0.026, -0.04, 0.43), new T.Vector3(sg * 0.025, -0.044, 0.9), new T.Vector3(sg * 0.025, -0.044, 1.85)]; return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, 0.0058, 8, false), S({ color: col, roughness: 0.7 })); };      // round 8: along the sleeve, out of the frame with it
    g.add(hose(0x2e2020, -0.007), hose(0x1f2630, 0.007));
    // the glove: four fingers closed round the grip (arcs of padded tube), a thumb on top, the back of the hand, a knuckle guard, the cuff and the sleeve
    const hand = new T.Group(); g.add(hand);
    for (let i = 0; i < 4; i++) {
      const z = 0.196 + i * 0.0225, R = 0.0198 + 0.0108, arc = new T.Mesh(new T.TorusGeometry(R, 0.0108 - i * 0.0006, 10, 22, Math.PI * 1.35), cloth); arc.position.z = z; arc.rotation.z = Math.PI * 0.43 + Math.PI * 0.1 * (i - 1.5) * 0.3; hand.add(arc);
      const tip = new T.Mesh(new T.SphereGeometry(0.0112 - i * 0.0006, 12, 10), pad); tip.position.set(Math.cos(arc.rotation.z + Math.PI * 1.35) * R, Math.sin(arc.rotation.z + Math.PI * 1.35) * R, z); hand.add(tip);
      const knuckle = new T.Mesh(new T.SphereGeometry(0.0125, 12, 10), cloth); knuckle.position.set(Math.cos(arc.rotation.z) * R, Math.sin(arc.rotation.z) * R, z); hand.add(knuckle);
    }
    const back = new T.Mesh(new T.CapsuleGeometry(0.026, 0.05, 8, 16), cloth); back.rotation.x = Math.PI / 2; back.scale.set(1.15, 1, 0.85); back.position.set(0.004, 0.012, 0.284); hand.add(back);
    const guard = new T.Mesh(new T.BoxGeometry(0.046, 0.008, 0.05), pad); guard.position.set(0.004, 0.036, 0.275); hand.add(guard);
    const thumb = new T.Mesh(new T.CapsuleGeometry(0.0108, 0.04, 6, 12), cloth); thumb.rotation.x = Math.PI / 2; thumb.rotation.y = 0.2; thumb.position.set(-0.0165, -0.002, 0.215); hand.add(thumb);
    const thumbTip = new T.Mesh(new T.SphereGeometry(0.0112, 12, 10), pad); thumbTip.position.set(-0.0185, -0.002, 0.188); hand.add(thumbTip);
    const cuff = tube(cuffM, 0.0345, 0.03, 0.332, 28), cuffRing = new T.Mesh(new T.TorusGeometry(0.0352, 0.004, 8, 28), steel); cuffRing.position.z = 0.318; hand.add(cuff, cuffRing);
    /* round 8 (the author: the thing that builds the Ark is anchored nowhere): the line below used to read `const sleeve = ...;  // ... drum sleeve.material = ...; hand.add(sleeve);` all on one line, so the comment swallowed
       `hand.add(sleeve)`: the glove ended at its cuff in mid-air and the two hoses ended in space. The sleeve is now added (a forearm that runs out of the frame, to the helmet's own body), the hoses run
       along it to the same exit (clipped to it by four straps), so the tool is held by something that is attached to the camera's own suit. */
    const sleeve = tube(cloth, 0.0375, 1.6, 1.07, 28); sleeve.material = cloth.clone(); sleeve.material.map = fab.clone(); sleeve.material.map.repeat.set(3, 6); sleeve.material.map.needsUpdate = true; sleeve.material.color.set(0x9c9a94); hand.add(sleeve);      // long enough to run out of the frame
    const strapM = S({ color: 0x15161a, roughness: 0.8 });
    for (const z of [0.5]) { const sb = new T.Mesh(new T.TorusGeometry(0.0425, 0.0042, 8, 32), strapM); sb.position.z = z; sb.scale.set(1.18, 1, 1); hand.add(sb); const bk = new T.Mesh(new T.BoxGeometry(0.014, 0.01, 0.012), steel); bk.position.set(0, -0.046, z); hand.add(bk); }
    // the cuff ring is the join of glove and sleeve
    const sl2 = new T.Mesh(new T.TorusGeometry(0.0385, 0.0045, 8, 28), cuffM); sl2.position.z = 0.352; hand.add(sl2);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

    // the flame: an inner blue-white cone and an outer orange sheath, flickering as a function of the film clock; plus the pool of molten metal under it
    const fv = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
    const ff = 'varying vec2 vUv; uniform float uK,uT,uIn; void main(){ float l=vUv.y; float fl=0.82+0.18*sin(vUv.x*31.0+uT*90.0+l*9.0)*sin(uT*57.0+vUv.x*7.0); vec3 c=uIn>0.5?mix(vec3(2.6,3.0,4.0),vec3(0.7,1.1,2.4),l):mix(vec3(2.2,1.0,0.35),vec3(0.55,0.18,0.05),l); float a=pow(1.0-l,uIn>0.5?0.9:1.4)*fl*uK; gl_FragColor=vec4(c*a,a); }';
    const mkCone = (r, h, inner) => { const geo = new T.ConeGeometry(r, h, 18, 1, true); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, h / 2); return new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uK: { value: 0 }, uT: { value: 0 }, uIn: { value: inner ? 1 : 0 } }, vertexShader: fv, fragmentShader: ff })); };
    // cone: apex at z = 0 (the work), base at z = h (at the nozzle, where it is brightest)
    const outer = mkCone(0.0125, 0.056, false), inner = mkCone(0.0058, 0.03, true); outer.renderOrder = inner.renderOrder = 8; g.add(outer, inner);
    const gc = cv(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.12, 'rgba(255,225,170,0.9)'); gr.addColorStop(0.35, 'rgba(255,140,50,0.35)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
    const pool = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(gc), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); pool.renderOrder = 9; g.add(pool);
    g.visible = false;
    return { group: g, hand, flame: [outer, inner], pool,
      /* k: 0..1 how lit; t: film time */
      set(k, t) { const fl = 1 + 0.1 * Math.sin(t * 83) * Math.sin(t * 29 + 1); outer.visible = inner.visible = pool.visible = k > 0.01; for (const m of [outer, inner]) { m.material.uniforms.uK.value = k; m.material.uniforms.uT.value = t; m.scale.set(fl, fl, 0.9 + 0.1 * fl); } pool.scale.setScalar(0.05 * (0.8 + 0.4 * k) * fl); pool.material.opacity = Math.min(1, k * 1.2); } };
  }

  /* ---------- the seam: a butt joint round the ring's tube, welded progressively ----------
     The hoop runs round the tube cross-section at x = 0 (ring-local). phi = 0 at the top of the tube, z = ZR sin(phi), y = R + RT cos(phi).
     uniforms: uPhiW (where the torch is), uOn (torch lit), uCool (how long ago it went out), uSun (key light direction, ring-local) */
  function buildSeam(T, R, RT, ZR) {
    const g = new T.Group(), N = 120, pts = [], pr = 1.0035;
    for (let i = 0; i < N; i++) { const p = i / N * Math.PI * 2; pts.push(new T.Vector3(0, R + RT * pr * Math.cos(p), ZR * pr * Math.sin(p))); }
    const curve = new T.CatmullRomCurve3(pts, true, 'centripetal');
    const U = { uPhiW: { value: -9 }, uOn: { value: 0 }, uCool: { value: 0 }, uSun: { value: new T.Vector3(0.4, 0.8, 0.3) } };
    const vs = 'varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv=uv; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
    const TWO = '6.2831853';
    // phi of a point of the curve: the hoop parameter is the uv.x of the tube (0..1 round the loop), phi = (uv.x * 2 pi), wrapped to -pi..pi; the arc length differs a little from phi, which does not matter here
    const common = `uniform float uPhiW,uOn,uCool; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
float phiOf(float u){ float p=u*${TWO}; return p>3.14159265?p-${TWO}:p; }
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
vec3 heat(float x){ x=clamp(x,0.0,1.6); return vec3(smoothstep(0.05,0.4,x),0.8*smoothstep(0.3,0.95,x),0.75*smoothstep(0.85,1.6,x))*(0.3+3.5*x*x); }`;
    // 1. the groove: dark, always there; unwelded ahead of the torch, lit by the heat of it
    const groove = new T.Mesh(new T.TubeGeometry(curve, 240, 0.0058, 8, true), new T.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: common + `void main(){ float p=phiOf(vUv.x); float d=p-uPhiW; float ahead=step(0.0,d); float tack=step(0.93,fract(p*9.0))*0.5; vec3 c=vec3(0.015,0.014,0.016)+vec3(0.2,0.2,0.22)*tack; c+=heat(uOn*0.5*exp(-abs(d)*22.0))*0.4*ahead; gl_FragColor=vec4(c,1.0); }` }));
    // 2. the bead: only behind the torch; ripple lines, temper tint close behind the torch, a glowing head, cooling down once the torch is off
    const bead = new T.Mesh(new T.TubeGeometry(curve, 240, 0.0105, 10, true), new T.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: common + `void main(){ float p=phiOf(vUv.x); float d=uPhiW-p; if(d<0.0) discard; float rip=0.5+0.5*sin(d*260.0+h1(floor(d*30.0))*6.0); vec3 n=normalize(vN); float lam=0.35+0.65*max(dot(normalize(vec3(uSun)),n),0.0);
  float tp=clamp(d*5.0,0.0,1.0); vec3 temper=mix(vec3(0.75,0.6,0.28),vec3(0.18,0.26,0.55),smoothstep(0.0,0.5,tp)); temper=mix(temper,vec3(0.36,0.37,0.4),smoothstep(0.3,1.0,tp));
  vec3 alb=temper*(0.7+0.5*rip); float hot=exp(-d*34.0)*uOn+exp(-d*9.0)*0.35*uOn*uCool; float cool=exp(-uCool*1.4)*exp(-d*8.0)*step(0.5,1.0-uOn);
  vec3 c=alb*lam*0.8+heat(hot*1.15)+heat(cool*0.7); gl_FragColor=vec4(c,1.0); }` }));
    g.add(groove, bead);
    // plate edges either side of the groove: two thin ridges, so that the joint reads as two plates butted together
    for (const dx of [-0.026, 0.026]) { const e = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(dx, p.y, p.z)), true, 'centripetal'), 240, 0.0028, 6, true), new T.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.8, roughness: 0.45 })); g.add(e); }
    // bolts along the plate edges: little heads on both sides (instanced)
    const bolt = new T.CylinderGeometry(0.0048, 0.0048, 0.0036, 10), bm = new T.MeshStandardMaterial({ color: 0x55585c, metalness: 0.9, roughness: 0.4 }), nb = 42, ib = new T.InstancedMesh(bolt, bm, nb * 2), m4 = new T.Matrix4(), q = new T.Quaternion(), s1 = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0);
    let c = 0; for (const dx of [-0.052, 0.052]) for (let i = 0; i < nb; i++) { const p = (i + 0.5) / nb * Math.PI * 2; const pos = new T.Vector3(dx, R + RT * 1.001 * Math.cos(p), ZR * 1.001 * Math.sin(p)), nrm = new T.Vector3(0, RT * Math.cos(p) / (RT * RT), ZR * Math.sin(p) / (ZR * ZR)).normalize(); q.setFromUnitVectors(up, nrm); m4.compose(pos, q, s1); ib.setMatrixAt(c++, m4); }
    g.add(ib);
    return { group: g, U, set(phiW, on, cool, sun) { U.uPhiW.value = phiW; U.uOn.value = on; U.uCool.value = cool; if (sun) U.uSun.value.copy(sun); } };
  }

  /* ---------- sparks: streaks, straight, no gravity ---------- */
  function buildSparks(T, n) {
    const geo = new T.BufferGeometry(), A = new Float32Array(n * 12), B = new Float32Array(n * 12), C = new Float32Array(n * 8), F = new Float32Array(n * 4), idx = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) { C.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8); const o = i * 4; idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], i * 6); }
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 12), 3)); geo.setAttribute('aA', new T.BufferAttribute(A, 3)); geo.setAttribute('aB', new T.BufferAttribute(B, 3)); geo.setAttribute('aC', new T.BufferAttribute(C, 2)); geo.setAttribute('aF', new T.BufferAttribute(F, 1)); geo.setIndex(new T.BufferAttribute(idx, 1));
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uW: { value: 0.0026 } },
      vertexShader: 'attribute vec3 aA; attribute vec3 aB; attribute vec2 aC; attribute float aF; varying float vF; varying float vE; uniform float uW; void main(){ vec4 a=viewMatrix*vec4(aA,1.0), b=viewMatrix*vec4(aB,1.0); vec4 p=mix(a,b,aC.x); vec2 d=b.xy-a.xy; float l=length(d); d=l>1e-7?d/l:vec2(1.0,0.0); vec2 nn=vec2(-d.y,d.x); p.xy+=nn*aC.y*uW*mix(0.35,1.0,aC.x)+d*(aC.x*2.0-1.0)*uW*0.5; vF=aF; vE=aC.x; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying float vF; varying float vE; void main(){ vec3 c=mix(vec3(1.0,0.28,0.05),vec3(1.0,0.9,0.62),pow(vE,1.5))*(2.4+9.0*vE)*vF; gl_FragColor=vec4(c,1.0); }' });
    const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
    /* sim(t, weldAt(t) -> {p, n, on}) : a pure function of the film time. Each spark lives a few tenths of a second, born where the torch was at that moment, leaving at its own speed along its own straight line. */
    function sim(t, weldAt, lens) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const per = 0.35 + hash(i, 91) * 0.5, off = hash(i, 92) * 9.0, cyc = (t * 1.0 + off) / per, id = Math.floor(cyc), age = (cyc - id) * per, life = 0.16 + hash(id + i * 17, 93) * 0.42, tb = t - age, w = weldAt(tb);
        let f = 0;
        if (w.on > 0 && age < life) {
          const sd = i + id * 131, sp = 0.5 + Math.pow(hash(sd, 96), 1.4) * 2.0, u1 = hash(sd, 94), u2 = hash(sd, 95) * 6.2832, el = Math.pow(u1, 0.7), nrm = w.n, tt = w.t1, bb = w.t2;
          const dir = new T.Vector3().addScaledVector(nrm, 0.12 + 0.88 * Math.sqrt(1 - el * el) * 0.6).addScaledVector(tt, Math.cos(u2) * el).addScaledVector(bb, Math.sin(u2) * el).normalize();
          const head = new T.Vector3().copy(w.p).addScaledVector(dir, sp * age), tail = new T.Vector3().copy(head).addScaledVector(dir, -Math.min(0.07 * sp + 0.012, sp * age + 0.004));
          f = Math.pow(1 - age / life, 1.2) * w.on * (hash(sd, 97) > 0.12 ? 1 : 0); any = any || f > 0.01;
          for (let k = 0; k < 4; k++) { A[i * 12 + k * 3] = tail.x; A[i * 12 + k * 3 + 1] = tail.y; A[i * 12 + k * 3 + 2] = tail.z; B[i * 12 + k * 3] = head.x; B[i * 12 + k * 3 + 1] = head.y; B[i * 12 + k * 3 + 2] = head.z; }
        }
        for (let k = 0; k < 4; k++) F[i * 4 + k] = f;
      }
      geo.attributes.aA.needsUpdate = true; geo.attributes.aB.needsUpdate = true; geo.attributes.aF.needsUpdate = true; mesh.visible = any;
    }
    return { mesh, sim };
  }

  window.Yard = { buildTorch, buildSeam, buildSparks };
})();
