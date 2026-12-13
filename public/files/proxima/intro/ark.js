/* The Ark as the film and the games show it: a 400 m class interstellar ship, built from real-looking parts with canvas-made materials
   (painted panels with seams and soot, gold foil, radiator grid, lit window bands, stencil lettering) plus the studio's rusty metal for bare steel.
   Forward is -z, length about 10 units (nose z=-5, nozzle z=+5.9). buildArk(lib) -> {group, ring, setBurn(k), update(t)} */
(function () {
  'use strict';
  let T, lib;

  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function tex(c, srgb, rep) { const t = new T.CanvasTexture(c); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (rep) t.repeat.set(rep[0], rep[1]); return t; }

  /* painted hull panels: base colour, seams every cell, rivet rows, soot streaks, edge wear; returns {map, rough, bump} */
  function panels(base, seed, cells) {
    const r = rnd(seed), S = 1024, [c, g] = canvas(S, S), [rc, rg] = canvas(S, S), [bc, bg] = canvas(S, S);
    g.fillStyle = base; g.fillRect(0, 0, S, S); rg.fillStyle = '#8a8a8a'; rg.fillRect(0, 0, S, S); bg.fillStyle = '#808080'; bg.fillRect(0, 0, S, S);
    const n = cells || 4, cw = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {          // each panel a little different in tone and roughness
      const k = (r() - 0.5) * 22; g.fillStyle = `rgba(${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${Math.abs(k) / 255})`; g.fillRect(x * cw, y * cw, cw, cw);
      rg.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0,0.08)`; rg.fillRect(x * cw, y * cw, cw, cw);
    }
    g.strokeStyle = 'rgba(10,10,12,0.55)'; g.lineWidth = 3; bg.strokeStyle = '#303030'; bg.lineWidth = 5;
    for (let i = 0; i <= n; i++) { for (const q of [g, bg]) { q.beginPath(); q.moveTo(i * cw, 0); q.lineTo(i * cw, S); q.moveTo(0, i * cw); q.lineTo(S, i * cw); q.stroke(); } }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 14; k++) {      // rivets along the panel edges
      const px = x * cw + 10 + k * (cw - 20) / 13, py = y * cw + 8; bg.fillStyle = '#b8b8b8'; bg.beginPath(); bg.arc(px, py, 2.2, 0, 7); bg.fill();
      bg.beginPath(); bg.arc(px, y * cw + cw - 8, 2.2, 0, 7); bg.fill();
    }
    for (let i = 0; i < 90; i++) {                                    // soot and rust streaks running down from seams
      const x = r() * S, y = r() * S, len = 30 + r() * 220, w = 2 + r() * 9, a = 0.03 + r() * 0.09;
      const gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(30,22,16,${a})`); gr.addColorStop(1, 'rgba(30,22,16,0)'); g.fillStyle = gr; g.fillRect(x, y, w, len);
    }
    for (let i = 0; i < 2600; i++) { const v = r() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},0.035)`; g.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3); }
    for (let i = 0; i < 400; i++) { rg.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`; rg.fillRect(r() * S, r() * S, 2 + r() * 14, 1 + r() * 2); }
    return { map: tex(c, true), rough: tex(rc, false), bump: tex(bc, false) };
  }
  /* gold insulation foil: crinkled facets */
  function foil(seed) {
    const r = rnd(seed), S = 512, [c, g] = canvas(S, S), [bc, bg] = canvas(S, S);
    g.fillStyle = '#9a7326'; g.fillRect(0, 0, S, S); bg.fillStyle = '#808080'; bg.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) {
      const x = r() * S, y = r() * S, w = 12 + r() * 44, h = 12 + r() * 44, v = r();
      g.fillStyle = v > 0.5 ? `rgba(255,214,120,${0.06 + r() * 0.16})` : `rgba(60,34,8,${0.06 + r() * 0.2})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + r() * h); g.lineTo(x + r() * w, y + h); g.fill();
      bg.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'; bg.beginPath(); bg.moveTo(x, y); bg.lineTo(x + w, y + r() * h); bg.lineTo(x + r() * w, y + h); bg.fill();
    }
    return { map: tex(c, true, [2, 1]), bump: tex(bc, false, [2, 1]) };
  }
  /* radiator panel: pale thermal coating over a field of coolant tubes (each a lit cylinder), header pipes top and bottom, a heavy frame, heat stains, rivets. Returns {map, bump}. */
  function radiator() {
    const S = 512, [c, g] = canvas(S, S), [bc, bg] = canvas(S, S), r = rnd(5);
    g.fillStyle = '#9ea4aa'; g.fillRect(0, 0, S, S); bg.fillStyle = '#707070'; bg.fillRect(0, 0, S, S);
    for (let x = 26; x < S - 30; x += 18) {                                              // 25 coolant tubes
      const gr = g.createLinearGradient(x, 0, x + 14, 0); gr.addColorStop(0, '#6f757b'); gr.addColorStop(0.35, '#dfe3e6'); gr.addColorStop(0.7, '#b4babf'); gr.addColorStop(1, '#5d6368');
      g.fillStyle = gr; g.fillRect(x, 40, 14, S - 80); const bgr = bg.createLinearGradient(x, 0, x + 14, 0); bgr.addColorStop(0, '#404040'); bgr.addColorStop(0.5, '#f0f0f0'); bgr.addColorStop(1, '#404040'); bg.fillStyle = bgr; bg.fillRect(x, 40, 14, S - 80);
    }
    for (let i = 0; i < 26; i++) { const x = r() * S, y = 60 + r() * (S - 120), w = 20 + r() * 60, h = 30 + r() * 160, gr = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h)); gr.addColorStop(0, 'rgba(60,40,28,0.16)'); gr.addColorStop(1, 'rgba(60,40,28,0)'); g.fillStyle = gr; g.fillRect(x - w * 2, y - h * 2, w * 4, h * 4); }      // heat stains
    for (const y of [0, S - 40]) { const gr = g.createLinearGradient(0, y, 0, y + 40); gr.addColorStop(0, '#5e646a'); gr.addColorStop(0.3, '#c6cbcf'); gr.addColorStop(0.7, '#8d9398'); gr.addColorStop(1, '#4e5459'); g.fillStyle = gr; g.fillRect(0, y, S, 40); bg.fillStyle = '#c0c0c0'; bg.fillRect(0, y, S, 40); }      // header pipes
    g.strokeStyle = '#3d4247'; g.lineWidth = 16; g.strokeRect(8, 8, S - 16, S - 16); g.strokeStyle = 'rgba(210,214,218,0.5)'; g.lineWidth = 2; g.strokeRect(17, 17, S - 34, S - 34);      // frame
    g.fillStyle = '#25282b'; for (let k = 0; k < 16; k++) { const px = 20 + k * (S - 40) / 15; for (const py of [10, S - 10]) { g.beginPath(); g.arc(px, py, 2.4, 0, 7); g.fill(); } }
    for (let i = 0; i < 1800; i++) { const v = r() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},0.05)`; g.fillRect(r() * S, r() * S, 2, 2); }
    g.fillStyle = 'rgba(200,60,40,0.8)'; g.font = '700 22px sans-serif'; g.fillText('R-4', 40, S - 52);
    return { map: tex(c, true), bump: tex(bc, false) };
  }
  /* window band for the ring: rows of lit windows, some dark */
  function windows() {
    const W = 2048, H = 256, [c, g] = canvas(W, H), [ec, eg] = canvas(W, H), r = rnd(11);
    g.fillStyle = '#6d7073'; g.fillRect(0, 0, W, H); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 160; i++) {
      const x = i * (W / 160) + 2, y = 78 + row * 38, lit = r() > 0.38, warm = r() > 0.6;
      g.fillStyle = '#16181a'; g.fillRect(x, y, 9, 15);
      if (lit) { eg.fillStyle = warm ? 'rgb(255,200,120)' : 'rgb(200,225,255)'; eg.globalAlpha = 0.5 + r() * 0.5; eg.fillRect(x + 1, y + 1, 7, 13); eg.globalAlpha = 1; }
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(i * (W / 40), 0, 3, H); }
    return { map: tex(c, true), emissive: tex(ec, true) };
  }
  function lettering(text, w, h) {
    const [c, g] = canvas(w, h); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(230,235,245,0.92)'; const px = h * 0.6; g.font = window.Shell && Shell.font ? Shell.font.sign(px, 700) : `700 ${px}px "Source Serif Pro", Georgia, serif`;
    if (g.letterSpacing !== undefined) g.letterSpacing = (px * 0.12) + 'px';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w * 0.94);
    return tex(c, true);
  }

  function buildArk(library) {
    lib = library; T = lib.T;
    const g = new T.Group(), M = [], mat = (o) => { const m = new T.MeshStandardMaterial(o); M.push(m); return m; };
    const white = panels('#c9c8c0', 3, 4), grey = panels('#8d9094', 8, 8), dark = panels('#45484c', 21, 4), fo = foil(4);
    const hullW = mat({ map: white.map, roughnessMap: white.rough, bumpMap: white.bump, bumpScale: 1.2, metalness: 0.25, roughness: 1 });
    const hullG = mat({ map: grey.map, roughnessMap: grey.rough, bumpMap: grey.bump, bumpScale: 1.2, metalness: 0.5, roughness: 1 });
    const hullD = mat({ map: dark.map, roughnessMap: dark.rough, bumpMap: dark.bump, bumpScale: 1.2, metalness: 0.5, roughness: 1 });
    const gold = mat({ map: fo.map, bumpMap: fo.bump, bumpScale: 1.1, metalness: 0.55, roughness: 0.52, color: 0xdccaa0 });      // foil, not a mirror: at metalness 0.95 it reflected the fill and bloomed like a lamp
    const steel = mat({ color: 0x777a7d, metalness: 0.9, roughness: 0.42 });
    const copper = mat({ color: 0xa8683c, metalness: 0.95, roughness: 0.34 });
    const radT = radiator(), rad = mat({ map: radT.map, bumpMap: radT.bump, bumpScale: 1.4, color: 0xa8aaac, metalness: 0.3, roughness: 0.62, side: T.DoubleSide });
    const win = windows(), plate = panels('#7b7e82', 17, 4); plate.bump.repeat.set(26, 3); plate.rough.repeat.set(26, 3);
    const ringM = mat({ map: win.map, emissiveMap: win.emissive, emissive: 0xffffff, emissiveIntensity: 1.3, bumpMap: plate.bump, bumpScale: 1.6, roughnessMap: plate.rough, metalness: 0.55, roughness: 1 });      // plate seams and rivets on the hull of the ring, for the camera that sits half a metre from it
    const shade = (m) => { m.castShadow = m.receiveShadow = true; return m; };
    const add = (geo, m, x, y, z, parent) => { const o = shade(new T.Mesh(geo, m)); o.position.set(x, y, z); (parent || g).add(o); return o; };
    const cyl = (r0, r1, len, seg) => { const q = new T.CylinderGeometry(r0, r1, len, seg || 40); q.rotateX(Math.PI / 2); return q; };

    // spine: four longerons and cross braces, one merged lattice
    const parts = [], B = (w, h, d, x, y, z) => { const q = new T.BoxGeometry(w, h, d); q.translate(x, y, z); parts.push(q); };
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B(0.07, 0.07, 9.4, sx * 0.34, sy * 0.34, 0);
    for (let z = -4.6; z <= 4.6; z += 0.46) { B(0.68, 0.045, 0.045, 0, 0.34, z); B(0.68, 0.045, 0.045, 0, -0.34, z); B(0.045, 0.68, 0.045, 0.34, 0, z); B(0.045, 0.68, 0.045, -0.34, 0, z); }
    add(lib.mergeGeometries(parts), steel, 0, 0, 0);

    // habitat modules (white painted), nose side
    const roundBox = (w, h, d, r) => new lib.RoundedBoxGeometry(w, h, d, 3, r);
    add(roundBox(0.9, 0.9, 1.5, 0.08), hullW, 0, 0, -3.0); add(roundBox(0.8, 0.8, 1.1, 0.08), hullG, 0, 0, -1.9);
    add(cyl(0.34, 0.34, 0.5, 24), steel, 0, 0, -0.9);
    // spin ring and spokes
    const ring = new T.Group(); ring.position.z = -0.9; g.add(ring);
    const tor = shade(new T.Mesh(new T.TorusGeometry(2.25, 0.3, 24, 160), ringM)); tor.scale.set(1, 1, 0.9); ring.add(tor);
    const rim = (z) => { const q = shade(new T.Mesh(new T.TorusGeometry(2.25, 0.035, 8, 160), steel)); q.position.z = z; ring.add(q); };
    rim(0.28); rim(-0.28);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, sp = shade(new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 1.9, 8), steel)); sp.position.set(Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0); sp.rotation.z = a - Math.PI / 2; ring.add(sp); }
    // tanks wrapped in foil, each in two steel cradles that are bolted to the spine (nothing floats)
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + 0.2, ca = Math.cos(a), sa = Math.sin(a), x = ca * 0.95, y = sa * 0.95, zc = 1.5 + (i % 2) * 0.4;
      const lathe = [new T.Vector2(0.001, -1), new T.Vector2(0.28, -0.95), new T.Vector2(0.4, -0.78), new T.Vector2(0.43, -0.6), new T.Vector2(0.43, 0.6), new T.Vector2(0.4, 0.78), new T.Vector2(0.28, 0.95), new T.Vector2(0.001, 1)];
      const lg = new T.LatheGeometry(lathe, 36); lg.rotateX(Math.PI / 2); lg.scale(1, 1, 0.9);
      add(lg, gold, x, y, zc);
      for (const dz of [-0.48, 0.48]) {
        const band = add(new T.TorusGeometry(0.44, 0.024, 8, 40), steel, x, y, zc + dz);                          // the strap round the tank
        const strut = add(new T.CylinderGeometry(0.026, 0.026, 0.48, 8), steel, ca * 0.55, sa * 0.55, zc + dz); strut.rotation.z = a - Math.PI / 2;      // from the strap to the spine corner
        add(new T.BoxGeometry(0.1, 0.1, 0.05), steel, ca * 0.36, sa * 0.36, zc + dz);
      }
      add(new T.CylinderGeometry(0.05, 0.05, 0.16, 10), steel, x, y, zc + 0.9 * 0.97 + 0.06).rotation.x = Math.PI / 2;     // the fill valve on the aft dome
    }
    // reactor and shadow shield, then the nozzle with its magnetic coils (a drive that hangs together: shield, reactor with cooling fins, thrust frame, coils on the bell, coolant lines to the radiators)
    add(cyl(0.55, 0.55, 1.2, 40), hullW, 0, 0, 3.55);
    add(cyl(0.9, 0.9, 0.08, 48), hullD, 0, 0, 2.9); add(new T.TorusGeometry(0.9, 0.035, 8, 64), steel, 0, 0, 2.9);
    for (let k = 0; k < 6; k++) add(cyl(0.64, 0.64, 0.035, 36), steel, 0, 0, 3.05 + k * 0.17);                      // cooling fins on the reactor
    add(cyl(0.585, 0.585, 0.22, 36), hullD, 0, 0, 3.98);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, st = add(new T.CylinderGeometry(0.03, 0.03, 1.0, 8), steel, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 2.45); st.rotation.x = Math.PI / 2; }      // shield struts to the spine
    const nz = [new T.Vector2(0.28, 0), new T.Vector2(0.3, 0.1), new T.Vector2(0.4, 0.5), new T.Vector2(0.62, 0.95), new T.Vector2(0.95, 1.4), new T.Vector2(1.08, 1.5)];
    const nlg = new T.LatheGeometry(nz, 48); nlg.rotateX(Math.PI / 2); const noz = add(nlg, copper, 0, 0, 4.1); noz.material.side = T.DoubleSide;
    const liner = new T.LatheGeometry(nz.map(p => new T.Vector2(p.x - 0.035, p.y)), 64); liner.rotateX(Math.PI / 2);
    /* the inside of the bell: dark thrust-chamber steel seen into its depth. 72 cooling channels run down the wall (raised lands, dark grooves), four hoop stiffeners sit where the coils are outside,
       the wall darkens toward the throat (occlusion), and the throat is the hot place: it glows white-blue when the drive is lit, orange where it only warms, and the lip takes a blue spill from the plume. */
    const bellMat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uK: { value: 0 } },
      vertexShader: 'varying float vAx; varying float vAng; varying vec3 vNi; varying vec3 vV; void main(){ vAx=position.z; vAng=atan(position.y,position.x); vec3 ni=normalize(vec3(-normalize(position.xy+1e-6),0.55)); vNi=normalMatrix*ni; vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `varying float vAx; varying float vAng; varying vec3 vNi; varying vec3 vV; uniform float uK;
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
void main(){
 float ax=vAx; float rib=0.5+0.5*cos(vAng*72.0); float land=smoothstep(0.3,0.7,rib); float ch=floor((vAng+3.14159265)/6.2831853*72.0); float rr=h1(ch);
 float hoop=0.0; for(int i=0;i<4;i++){ float c=i==0?0.28:(i==1?0.62:(i==2?0.98:1.3)); hoop=max(hoop,exp(-pow((ax-c)/0.026,2.0))); }
 float weld=exp(-pow((fract(ax*9.0+rr*0.0)-0.5)/0.02,2.0))*0.0;
 vec3 N=normalize(vNi); vec3 L=normalize(vec3(0.35,0.55,0.75)), Hh=normalize(L+vV); float ndl=max(dot(N,L),0.0);
 float ao=mix(0.22,1.0,smoothstep(0.0,1.25,ax)); float lip=smoothstep(1.35,1.5,ax);
 vec3 alb=mix(vec3(0.03,0.028,0.03),vec3(0.16,0.15,0.15),land)*(0.75+0.5*rr)*(1.0-0.75*hoop); alb+=vec3(0.12,0.1,0.08)*hoop*0.25;
 float spec=pow(max(dot(N,Hh),0.0),24.0)*(0.15+0.85*land)*(0.4+0.6*rr);
 vec3 cold=(alb*(0.08+1.4*ndl)+vec3(0.5,0.52,0.6)*spec*0.5)*ao+vec3(0.35,0.36,0.4)*lip*0.35*land;
 float hot=uK*exp(-ax*3.6)*(0.55+0.45*land)*(0.8+0.4*rr); vec3 hc=mix(vec3(1.1,0.38,0.12),vec3(2.4,2.55,3.2),smoothstep(0.25,1.0,hot));
 float spill=uK*smoothstep(0.35,1.45,ax)*(0.2+0.8*ndl)*(0.35+0.65*land); vec3 sc=vec3(0.22,0.4,1.1);
 gl_FragColor=vec4(cold+hc*hot*1.6+sc*spill*0.55,1.0); }` });
    const bell = add(liner, bellMat, 0, 0, 4.1); bell.castShadow = false;
    const thr = new T.Mesh(new T.CircleGeometry(0.265, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vP; uniform float uK,uT; void main(){ float r=length(vP)/0.265; float a=atan(vP.y,vP.x); float sw=0.85+0.15*sin(a*5.0+uT*30.0+r*9.0)*sin(a*3.0-uT*23.0); float c=pow(max(1.0-r,0.0),1.6)*1.1+exp(-r*r*14.0)*1.4; vec3 col=mix(vec3(0.45,0.62,1.5),vec3(2.8,2.9,3.2),smoothstep(0.1,0.9,c*sw)); float e=smoothstep(1.0,0.82,r); gl_FragColor=vec4(col*c*sw*uK*e,c*uK*e); }' }));
    thr.position.z = 4.1 + 0.035; thr.visible = false; thr.renderOrder = 4; g.add(thr);                                        // the hot throat: a small bright disc deep in the bell (it is hidden by the walls from most angles)
    for (const [y, R] of [[0.28, 0.36], [0.62, 0.5], [0.98, 0.68], [1.3, 0.9]]) add(new T.TorusGeometry(R + 0.03, 0.045, 10, 48), y > 0.9 ? steel : copper, 0, 0, 4.1 + y);      // the magnetic coils round the bell
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; add(new T.BoxGeometry(0.035, 0.035, 1.0), steel, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 4.75); }      // bars tying the coils together
    // radiator wings: eight tubed panels, each on its own bracket, the panels alternately angled so that the wing is a folded fan, held by a boom (coolant lines run from the reactor out along the arms)
    for (const s of [-1, 1]) {
      const boom = add(new T.CylinderGeometry(0.04, 0.04, 3.4, 10), steel, s * 1.85, 0, 3.9); boom.rotation.x = Math.PI / 2;
      add(new T.BoxGeometry(1.3, 0.07, 0.07), steel, s * 1.2, 0, 3.55); add(new T.BoxGeometry(1.3, 0.05, 0.05), steel, s * 1.2, 0.18, 3.55); add(new T.BoxGeometry(1.3, 0.05, 0.05), steel, s * 1.2, -0.18, 3.55);      // arms with the coolant lines
      for (let k = 0; k < 4; k++) {
        const z = 2.45 + k * 0.86, yaw = (k % 2 ? 1 : -1) * 0.42 * s, pn = add(new T.BoxGeometry(0.05, 1.25, 0.76), rad, s * 1.85, 0, z); pn.rotation.y = yaw;
        add(new T.BoxGeometry(0.12, 0.05, 0.05), steel, s * 1.85, 0.6, z - 0.4).rotation.y = yaw; add(new T.BoxGeometry(0.12, 0.05, 0.05), steel, s * 1.85, -0.6, z - 0.4).rotation.y = yaw;
      }
    }
    // dust shield: a heavy ablative cone on a long boom
    add(cyl(0.04, 0.04, 1.6, 8), steel, 0, 0, -4.1);
    const cone = add(new T.ConeGeometry(1.35, 1.2, 64, 1, true).rotateX(-Math.PI / 2), hullD, 0, 0, -4.75); cone.material = mat({ map: dark.map, bumpMap: dark.bump, bumpScale: 3, roughness: 0.95, metalness: 0.2, side: T.DoubleSide });
    // lettering on the lead module and a hazard stripe
    const dec = new T.Mesh(new T.PlaneGeometry(1.0, 0.26), new T.MeshBasicMaterial({ map: lettering('PROXIMA', 512, 140), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    dec.position.set(0.0, 0.452, -3.0); dec.rotation.x = -Math.PI / 2; g.add(dec);
    // running lights, tiny, the only emissive points besides windows
    const lamp = (c, x, y, z) => { const m = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(3.5) })); m.position.set(x, y, z); g.add(m); return m; };
    lamp(0xff3030, -0.5, 0.0, -3.2); lamp(0x30ff60, 0.5, 0.0, -3.2); lamp(0xffffff, 0, 0.5, 4.2);

    // exhaust (v0.31): a sheath and a hot core, both soft at the silhouette (lit by facing, not by uv), turbulent along the length, with shock diamonds in the core, and a glow at the bell
    const plumeVS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }';
    /* four nested layers, widest first: a violet halo, a blue sheath streaked along the flow, a white-blue core with shock diamonds, and a short white-hot root at the bell. Every layer is soft at the silhouette (lit by facing) and streaked by a noise
       that is mirrored round the tube (no seam) and runs down it with time; each fades in from the lip, so there is no hard oval where the plume starts. */
    const plumeFS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uK,uT,uL;'
      + ' float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1.0,0.0)),f.x),mix(h2(i+vec2(0.0,1.0)),h2(i+vec2(1.0,1.0)),f.x),f.y); }'
      + ' void main(){ float l=1.0-vUv.y; float nd=abs(dot(normalize(vN),normalize(vV))); float m=abs(vUv.x*2.0-1.0);'
      + ' float st=n2(vec2(m*7.0,l*3.2-uT*5.0+uL))*0.6+n2(vec2(m*17.0,l*8.0-uT*9.0+uL*3.0))*0.4;'
      + ' float edge=pow(nd,mix(2.6,1.2,uL/3.0)); float fade=pow(max(1.0-l,0.0),mix(1.2,2.6,uL/3.0))*smoothstep(0.0,mix(0.16,0.03,uL/3.0),l);'
      + ' float dia=1.0; vec3 c; float gain;'
      + ' if(uL<0.5){ c=mix(vec3(0.34,0.22,0.95),vec3(0.14,0.08,0.5),l); gain=0.42*(0.55+0.9*st); }'
      + ' else if(uL<1.5){ c=mix(vec3(0.5,0.68,1.5),vec3(0.3,0.16,0.8),l); gain=0.7*(0.45+1.1*st); }'
      + ' else if(uL<2.5){ dia=0.55+0.45*pow(abs(sin(l*26.0-0.6)),9.0); c=mix(vec3(2.2,2.3,2.7),vec3(0.7,0.85,1.7),l); gain=1.0*(0.7+0.5*st)*dia*(1.0-0.5*l); }'
      + ' else { c=mix(vec3(3.2,3.2,3.4),vec3(1.2,1.5,2.6),l); gain=0.9*(0.8+0.4*st); }'
      + ' float fl=0.9+0.1*sin(l*40.0-uT*70.0+m*6.0); float a=edge*fade*fl*uK*gain; gl_FragColor=vec4(c*a,a); }';
    const plumeMats = [0, 1, 2, 3].map((L) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uK: { value: 0 }, uT: { value: 0 }, uL: { value: L } }, vertexShader: plumeVS, fragmentShader: plumeFS }));
    const plumeGeo = (r0, r1, len) => new T.CylinderGeometry(r0, r1, len, 40, 24, true).rotateX(-Math.PI / 2);      // top (wide) end toward the nozzle
    const LAY = [[1.18, 0.5, 22, 11], [0.98, 0.2, 17, 8.5], [0.52, 0.05, 12, 6], [0.4, 0.08, 3.6, 1.8]];            // r at the bell, r at the far end, length, half length
    const pls = LAY.map((q, i) => { const m = new T.Mesh(plumeGeo(q[0], q[1], q[2]), plumeMats[i]); m.visible = false; m.renderOrder = 5 + i * 0.1; g.add(m); return m; });
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; { const x = gc.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(190,215,255,0.7)'); gr.addColorStop(0.55, 'rgba(110,130,255,0.18)'); gr.addColorStop(1, 'rgba(60,70,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
    const glow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(gc), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); glow.position.z = 6.3; glow.visible = false; glow.renderOrder = 6; g.add(glow);

    return {
      group: g, ring, tube: tor,
      setBurn(k) { for (const m of plumeMats) m.uniforms.uK.value = k; thr.material.uniforms.uK.value = k; thr.visible = k > 0.01; const on = k > 0.01; pls.forEach(m => { m.visible = on; }); glow.visible = on; const g0 = Math.min(1, k * 1.25);
        pls.forEach((m, i) => { const q = LAY[i], sc = 0.12 + 0.88 * g0; m.scale.set(1 + 0.1 * k, 1 + 0.1 * k, sc); m.position.z = 5.6 + q[3] * sc; });
        bellMat.uniforms.uK.value = k; glow.scale.setScalar(1.0 + 1.8 * k); glow.material.opacity = Math.min(0.32, k * 0.4); },
      update(t) { ring.rotation.z = t * 0.16; for (const m of plumeMats) m.uniforms.uT.value = t; thr.material.uniforms.uT.value = t; },
      materials: M
    };
  }
  window.ArkModel = { build: buildArk, panels, foil, lettering };
})();
