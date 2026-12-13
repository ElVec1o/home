/* Landfall: the settlement picture, part 2. Buildings (instanced variants with a drawn facade atlas and lit windows), structures, domes,
   power poles and wires, street lamps, overlay maps, ghosts for the tools. Reads W, never changes it. */
(function () {
  'use strict';
  const LS = window.LScene, Sx = window.Settle, N = Sx.N, U = LS.U;
  let T, lib, st, scene, W = null, facade, glowTex, matBld, matGhost, group;
  const meshes = new Map();                // key -> {mesh, geo, cap}
  let lightF = null, lightG = null, domeGroup, domeMat, poleMesh, wires, lampPoles, lampHeads, lampGlow, pipeMesh, pipeSup, pipeNode, lightTex, ghostQuads, fieldQuads, hatchQuads, hintQuads, ghostMesh, ghostRing, hoverRing, markPool = [], hintPool = [], sigLast = '', sigTime = 0, over = { kind: 'off', tex: null, data: null, at: 0, ver: 0 };
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  const OVERLAYS = {
    lv: { name: 'Land value', stops: [[0, 40, 30, 70], [0.35, 150, 60, 90], [0.7, 240, 170, 60], [1, 255, 240, 170]], lo: 'Low', hi: 'High' },
    power: { name: 'Power', stops: [[0, 210, 50, 40], [0.5, 230, 170, 50], [1, 90, 220, 230]], lo: 'Dark', hi: 'Powered' },
    water: { name: 'Water', stops: [[0, 210, 50, 40], [0.5, 200, 170, 80], [1, 70, 150, 255]], lo: 'Dry', hi: 'Supplied' },
    pollution: { name: 'Pollution', stops: [[0, 40, 120, 70], [0.4, 170, 170, 60], [1, 150, 70, 40]], lo: 'Clean', hi: 'Smoke' },
    unrest: { name: 'Unrest', stops: [[0, 40, 110, 90], [0.5, 220, 170, 50], [1, 230, 50, 40]], lo: 'Calm', hi: 'Unrest' },
    happy: { name: 'Happiness', stops: [[0, 200, 50, 50], [0.5, 220, 180, 60], [1, 90, 210, 120]], lo: 'Low', hi: 'High' },
  };
  LS.OVERLAYS = OVERLAYS;
  const ramp = (stops, v) => { for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const a = stops[i - 1], b = stops[i], k = (v - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; } const l = stops[stops.length - 1]; return [l[1], l[2], l[3]]; };

  function init(ctx) {
    T = ctx.T; lib = ctx.lib; st = ctx.st; scene = st.scene;
    window.Build.init(lib);
    facade = window.LTex.facadeAtlas();
    const alb = new T.CanvasTexture(facade.albedo); alb.colorSpace = T.SRGBColorSpace; alb.anisotropy = 8; alb.generateMipmaps = true; alb.minFilter = T.LinearMipmapLinearFilter;
    glowTex = new T.CanvasTexture(facade.glow); glowTex.colorSpace = T.SRGBColorSpace; glowTex.anisotropy = 4; glowTex.minFilter = T.LinearMipmapLinearFilter;
    const ROWS = facade.rows;
    const mapTex = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = (window.Mobile && window.Mobile.phone) ? 2 : 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
    const nrmTex = mapTex(facade.normal, false), rmTex = mapTex(facade.rm, false);
    // the style id arrives interpolated: 12.0 can come in as 11.99999 and pick the cell above (dotted noise on every style that is a multiple of four), so it is rounded
    const AT = `float sid=floor(vSty+0.5); vec2 cell=vec2(mod(sid,4.0),floor(sid/4.0)); vec2 fb=fract(vBay); vec2 gx=dFdx(vBay)/vec2(4.0,${ROWS}.0), gy=dFdy(vBay)/vec2(4.0,${ROWS}.0);
 vec2 auv=vec2(cell.x+clamp(fb.x,0.004,0.996),(${ROWS - 1}.0-cell.y)+clamp(fb.y,0.004,0.996))/vec2(4.0,${ROWS}.0);`;
    matBld = LS.patch(new T.MeshStandardMaterial({ map: alb, vertexColors: true, roughness: 1.0, metalness: 1.0 }), {
      key: 'bld3', spill: 'wall',
      vtx: 'attribute float aStyle; attribute vec4 aInst; attribute vec4 aAge; varying float vSty; varying vec4 vInst; varying vec4 vAge; varying vec2 vBay;',
      fragHead: 'varying float vSty; varying vec4 vInst; varying vec4 vAge; varying vec2 vBay; uniform sampler2D uGlow, uNrm, uRM; uniform vec3 uSunDir; float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
      apply: (sh) => {
        sh.uniforms.uGlow = { value: glowTex }; sh.uniforms.uNrm = { value: nrmTex }; sh.uniforms.uRM = { value: rmTex }; sh.uniforms.uSunDir = U.uSunDir;
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSty=aStyle; vInst=aInst; vAge=aAge; vBay=uv;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_fragment>', AT + `
 vec4 tc=textureGrad(map,auv,gx,gy); diffuseColor*=tc;
 { float hv=vInst.y, ag=vAge.x; vec3 pal=hv<0.16?vec3(1.10,1.04,0.96):hv<0.32?vec3(0.94,1.04,1.12):hv<0.5?vec3(1.16,0.96,0.80):hv<0.68?vec3(0.92,1.08,0.98):hv<0.84?vec3(1.06,0.95,1.06):vec3(1.03,1.03,1.06);
   float lm=dot(diffuseColor.rgb,vec3(0.3,0.5,0.2)); diffuseColor.rgb=mix(vec3(lm),diffuseColor.rgb,1.0-0.28*ag);                                // age takes the colour out
   diffuseColor.rgb*=mix(vec3(1.0),pal,0.55); diffuseColor.rgb=mix(diffuseColor.rgb,sqrt(diffuseColor.rgb),0.5)*(1.18-0.18*ag)*(0.92+0.16*vInst.w);
   float pw=vInst.x; float zq=vAge.y; diffuseColor.rgb=mix(vec3(lm*0.42),diffuseColor.rgb,0.3+0.7*pw); }                                          // no power: dim and grey (clearly, also on white plants)
 { float gr=smoothstep(0.5,0.0,vLY); float nz=hh(vec2(floor(vBay.x*2.0),floor(vInst.y*57.0)));
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.55,0.42,0.36)+vec3(0.04,0.02,0.0),gr*(0.35+0.3*nz)*(0.6+0.9*vAge.x));           // dust at the foot of the wall, more with age
   float stn=smoothstep(0.72,1.0,hh(vec2(floor(vBay.x*3.0)+vInst.y*91.0,3.0)))*smoothstep(0.0,0.7,vLY)*(1.0-smoothstep(0.7,2.5,vLY));
   diffuseColor.rgb*=1.0-(0.12+0.3*vAge.x)*stn;                                                                                                // stains under vents and sills
   float rf=smoothstep(2.0,0.0,vLY)*0.0; diffuseColor.rgb*=1.0-0.06*vInst.y; }`)
          .replace('#include <roughnessmap_fragment>', 'vec4 rmt=textureGrad(uRM,auv,gx,gy); float roughnessFactor=roughness*rmt.r; roughnessFactor=min(1.0,roughnessFactor+0.12*vAge.x);')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*rmt.g;')
          .replace('#include <normal_fragment_maps>', `{ vec3 mn=textureGrad(uNrm,auv,gx,gy).xyz*2.0-1.0; vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vBay), s1=dFdy(vBay);
   vec3 q1p=cross(q1,normal), q0p=cross(normal,q0); vec3 Tt=q1p*s0.x+q0p*s1.x, Bt=q1p*s0.y+q0p*s1.y; float det=max(dot(Tt,Tt),dot(Bt,Bt)); float sc=det==0.0?0.0:inversesqrt(det);
   normal=normalize(mat3(Tt*sc,Bt*sc,normal)*mn); }`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 { vec4 gl=textureGrad(uGlow,auv,gx,gy); float rr=hh(vec2(floor(vBay.x)+floor(vBay.y)*13.1, vInst.y*91.7)); float on=step(rr,0.12+0.78*vInst.z)*vInst.x; float cool=step(0.78,hh(vec2(floor(vBay.x)*3.1+vInst.y*13.0,floor(vBay.y)*1.7))); vec3 wc=mix(vec3(1.05,0.86,0.6),vec3(0.62,0.82,1.15),cool); vec3 e=gl.rgb*wc*on*uNight*3.0*(0.85+0.3*hh(vec2(vInst.y*7.0,floor(vBay.y)))); e+=gl.rgb*0.05*vInst.x; totalEmissiveRadiance+=e; }
 { float gls=1.0-rmt.r; if(gls>0.5){ vec3 nW=inverseTransformDirection(normal,viewMatrix); vec3 vd=normalize(vWp-cameraPosition); vec3 rv=reflect(vd,nW); float up=clamp(rv.y,0.0,1.0);
     vec3 sk=mix(vec3(0.60,0.30,0.20),vec3(0.18,0.14,0.30),smoothstep(0.0,0.6,up)); sk+=vec3(1.0,0.62,0.36)*pow(max(dot(rv,normalize(uSunDir)),0.0),18.0)*1.4;
     float fr=0.10+0.55*pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),3.0); totalEmissiveRadiance+=sk*fr*(1.0-uNight*0.85)*(gls-0.5)*2.0*(0.6+0.4*vInst.x); } }`);
      }
    });
    matGhost = new T.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.45, depthWrite: false });
    group = new T.Group(); scene.add(group);
    // domes
    domeGroup = new T.Group(); scene.add(domeGroup);
    domeMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: U.uTime, uNight: U.uNight, uSun: U.uSunDir, uDown: { value: 0 }, uWear: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uTime,uNight,uDown,uWear; uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){
 bool fr=gl_FrontFacing; vec3 n=normalize(vN); if(!fr) n=-n; vec3 v=normalize(vV); float f=pow(max(1.0-abs(dot(n,v)),0.0),3.0);
 // a space frame: ribs every two tiles on the roof, ribs and rings on the walls
 float wt=smoothstep(0.45,0.8,abs(n.y));
 vec2 cT=vW.xz/2.0, cW=vec2(abs(n.x)>abs(n.z)?vW.z:vW.x, vW.y)/vec2(2.0,1.5);
 vec2 gT=abs(fract(cT-0.5)-0.5)/max(fwidth(cT),vec2(1e-4)), gW=abs(fract(cW-0.5)-0.5)/max(fwidth(cW),vec2(1e-4));
 float grid=mix(1.0-min(min(gW.x,gW.y)*0.8,1.0),1.0-min(min(gT.x,gT.y)*0.8,1.0),wt);
 vec3 tint=mix(vec3(0.60,0.78,1.0),vec3(1.0,0.62,0.40),uSun.y<0.2?0.6:0.25);
 vec3 col=tint*(0.10+f*0.8)+vec3(0.85,0.92,1.0)*grid*0.32;
 float glint=fr?pow(max(dot(reflect(-normalize(uSun),n),v),0.0),60.0)*(uSun.y>0.0?1.0:0.0):0.0; col+=vec3(1.0,0.55,0.3)*glint*0.55;
 col=mix(col,vec3(1.0,0.2,0.1)*(0.8+0.4*sin(uTime*8.0)),uDown); col+=vec3(0.4,0.1,0.05)*uWear*grid;
 col+=vec3(0.30,0.50,1.0)*uNight*(0.02+0.07*f+0.14*grid);
 float al=0.03+f*0.30+grid*0.15+glint*0.25+uDown*0.30+uNight*(0.0+0.03*f);
 al=clamp(al,0.0,mix(0.5,0.2,uNight));
 if(!fr) al=min(al,0.12);
 al*=smoothstep(2.0,7.0,length(vV));                       // inside the glass, or close to it: it thins out, so the near plane never shows a cut edge and night never washes out the view
 gl_FragColor=vec4(max(col,vec3(0.0)),al); }`
    });
    // poles (a mast with a crossarm, insulators and braces), wires, street lamps with glow, pipes on supports
    const mg = (list) => lib.mergeGeometries(list.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; }));
    const pg = mg([new T.CylinderGeometry(0.016, 0.03, 1.18, 6).translate(0, 0.59, 0), new T.BoxGeometry(0.5, 0.028, 0.034).translate(0, 1.1, 0), new T.BoxGeometry(0.34, 0.024, 0.03).translate(0, 0.94, 0),
      new T.BoxGeometry(0.3, 0.018, 0.018).rotateZ(0.62).translate(-0.11, 1.0, 0), new T.BoxGeometry(0.3, 0.018, 0.018).rotateZ(-0.62).translate(0.11, 1.0, 0),
      ...[-0.21, 0.21].map((x) => new T.CylinderGeometry(0.009, 0.012, 0.05, 5).translate(x, 1.14, 0)), new T.CylinderGeometry(0.009, 0.012, 0.05, 5).translate(0, 1.2, 0), new T.BoxGeometry(0.06, 0.04, 0.04).translate(0.05, 0.8, 0.03)]);
    poleMesh = new T.InstancedMesh(pg, LS.patch(new T.MeshStandardMaterial({ color: 0x4a423c, roughness: 0.85, metalness: 0.2 }), { key: 'pole2', over: false, spill: 'wall' }), 3000); poleMesh.castShadow = true; poleMesh.count = 0; poleMesh.frustumCulled = false; scene.add(poleMesh);
    wires = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x15110f, side: T.DoubleSide })); wires.frustumCulled = false; scene.add(wires);
    const lg0 = mg([new T.CylinderGeometry(0.012, 0.02, 0.74, 6).translate(0, 0.37, 0), new T.BoxGeometry(0.16, 0.014, 0.014).translate(0.07, 0.75, 0)]);
    lampPoles = new T.InstancedMesh(lg0, LS.patch(new T.MeshStandardMaterial({ color: 0x55575a, roughness: 0.6, metalness: 0.4 }), { key: 'lp2', over: false, spill: 'wall' }), 2500); lampPoles.count = 0; lampPoles.frustumCulled = false; scene.add(lampPoles);
    lampHeads = new T.InstancedMesh(new T.BoxGeometry(0.07, 0.018, 0.045).translate(0.15, 0.735, 0), new T.MeshBasicMaterial({ color: new T.Color(1, 0.72, 0.35) }), 2500); lampHeads.count = 0; lampHeads.frustumCulled = false; scene.add(lampHeads);
    lampGlow = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uAmt: { value: 0 }, uSize: { value: 0.9 }, uCol: { value: new T.Color(1, 0.62, 0.3) } },
      vertexShader: 'varying vec2 vQ; uniform float uSize; void main(){ vQ=position.xy*2.0; vec4 mv=modelViewMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy+=position.xy*uSize; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 vQ; uniform float uAmt; uniform vec3 uCol; void main(){ float r=length(vQ); float a=pow(max(1.0-r,0.0),2.6); gl_FragColor=vec4(uCol*a*uAmt,a); }' }), 2500);
    lampGlow.count = 0; lampGlow.frustumCulled = false; lampGlow.renderOrder = 6; scene.add(lampGlow);
    // pipes: a steel run with flanges at both ends, a support, and a valve box with a hand wheel at junctions and ends
    const pipeG = mg([new T.CylinderGeometry(0.04, 0.04, 0.96, 8).rotateZ(Math.PI / 2), new T.CylinderGeometry(0.06, 0.06, 0.03, 8).rotateZ(Math.PI / 2).translate(-0.46, 0, 0), new T.CylinderGeometry(0.06, 0.06, 0.03, 8).rotateZ(Math.PI / 2).translate(0.46, 0, 0), new T.CylinderGeometry(0.046, 0.046, 0.1, 8).rotateZ(Math.PI / 2).translate(0, 0, 0)]);
    pipeMesh = new T.InstancedMesh(pipeG, LS.patch(new T.MeshStandardMaterial({ color: 0x9fb4b8, roughness: 0.42, metalness: 0.55 }), { key: 'pipe3', over: false, spill: 'wall' }), 4000); pipeMesh.count = 0; pipeMesh.frustumCulled = false; pipeMesh.castShadow = true; scene.add(pipeMesh);
    const supG = mg([new T.BoxGeometry(0.05, 0.1, 0.05).translate(0, -0.05, 0), new T.BoxGeometry(0.1, 0.02, 0.1).translate(0, -0.1, 0)]);
    pipeSup = new T.InstancedMesh(supG, LS.patch(new T.MeshStandardMaterial({ color: 0x5c5650, roughness: 0.8 }), { key: 'sup', over: false, spill: 'wall' }), 4000); pipeSup.count = 0; pipeSup.frustumCulled = false; scene.add(pipeSup);
    const nodeG = mg([new T.BoxGeometry(0.12, 0.1, 0.12).translate(0, 0.02, 0), new T.CylinderGeometry(0.05, 0.05, 0.012, 10).translate(0, 0.14, 0), new T.CylinderGeometry(0.008, 0.008, 0.08, 5).translate(0, 0.1, 0)]);
    pipeNode = new T.InstancedMesh(nodeG, LS.patch(new T.MeshStandardMaterial({ color: 0x2f6f86, roughness: 0.5, metalness: 0.4 }), { key: 'node', over: false, spill: 'wall' }), 1500); pipeNode.count = 0; pipeNode.frustumCulled = false; scene.add(pipeNode);
    // light map: the glow of lamps, windows and plants on the ground, read by every lit material
    lightTex = new T.DataTexture(new Uint8Array(N * N * 4), N, N, T.RGBAFormat); lightTex.minFilter = lightTex.magFilter = T.LinearFilter; lightTex.needsUpdate = true; U.uLight.value = lightTex;
    // ghosts
    const qg = new T.PlaneGeometry(1, 1); qg.rotateX(-Math.PI / 2);
    ghostQuads = new T.InstancedMesh(qg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false }), 4096); ghostQuads.count = 0; ghostQuads.frustumCulled = false; ghostQuads.renderOrder = 20;
    ghostQuads.instanceColor = new T.InstancedBufferAttribute(new Float32Array(4096 * 3), 3); scene.add(ghostQuads);
    // build clarity: a faint field of tinted tiles around the pointer (green can be built, amber is built but idle, red hatched is blocked), the tiles of the thing being placed,
    // and a pulsing gold layer the tutorial uses for "build here"
    const mkQuads = (op, tex, order, cap) => { const m = new T.InstancedMesh(qg, new T.MeshBasicMaterial({ color: 0xffffff, map: tex || null, transparent: true, opacity: op, depthWrite: false, depthTest: false }), cap); m.count = 0; m.frustumCulled = false; m.renderOrder = order; m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3); scene.add(m); return m; };
    const hc = document.createElement('canvas'); hc.width = hc.height = 32; { const x = hc.getContext('2d'); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(0, 0, 32, 32); x.strokeStyle = '#fff'; x.lineWidth = 4; x.lineCap = 'butt'; for (const o of [-32, 0, 32]) { x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 32, 0); x.stroke(); } x.beginPath(); x.moveTo(-8, 8); x.lineTo(8, -8); x.moveTo(24, 40); x.lineTo(40, 24); x.stroke(); }
    const hatchTex = new T.CanvasTexture(hc); hatchTex.wrapS = hatchTex.wrapT = T.RepeatWrapping; hatchTex.colorSpace = T.SRGBColorSpace;
    fieldQuads = mkQuads(0.24, null, 18, 4096); hatchQuads = mkQuads(0.8, hatchTex, 19, 4096); hintQuads = mkQuads(0.5, null, 23, 1024);
    const ringG = new T.RingGeometry(0.62, 0.78, 40); ringG.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) { const m = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })); m.visible = false; m.renderOrder = 24; scene.add(m); markPool.push(m); }
    for (let i = 0; i < 4; i++) { const m = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: 0xe3a52c, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })); m.visible = false; m.renderOrder = 25; scene.add(m); hintPool.push(m); }
    ghostMesh = new T.Mesh(new T.BufferGeometry(), matGhost); ghostMesh.visible = false; ghostMesh.renderOrder = 21; scene.add(ghostMesh);
    ghostRing = new T.Mesh(new T.RingGeometry(0.97, 1, 72), new T.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.8, depthTest: false, side: T.DoubleSide })); ghostRing.rotation.x = -Math.PI / 2; ghostRing.visible = false; ghostRing.renderOrder = 22; scene.add(ghostRing);
    over.data = new Float32Array(N * N);
    LS.onTown = (w) => { W = w; sigLast = ''; sync(true); try { const r = st.renderer; if (r.getContext().getExtension('KHR_parallel_shader_compile')) r.compileAsync(scene, st.camera).catch(() => {}); else r.compile(scene, st.camera); } catch (e) { /* the shaders then build on the first frame */ } };      // compile every shader before the first frame, without blocking where the browser can do it in parallel
    const prev = LS.onFrame; LS.onFrame = (dt, t) => { if (prev) prev(dt, t); tick(dt, t); };
  }


  /* ---------- the glass: made from the tile mask of one dome ---------- */
  const SUB = 2;                                              // MODEL: glass vertices per tile edge
  let sillMat = null;
  function buildDome(d, hb) {
    const cov = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (d.k ? W.dome[y * N + x] === d.k : Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y) <= d.r);
    let x0 = N, x1 = -1, y0 = N, y1 = -1, gsum = 0, gn = 0, tall = 0;
    for (let y = Math.max(0, Math.floor(d.y - d.r) - 1); y <= Math.min(N - 1, Math.ceil(d.y + d.r) + 1); y++) for (let x = Math.max(0, Math.floor(d.x - d.r) - 1); x <= Math.min(N - 1, Math.ceil(d.x + d.r) + 1); x++) if (cov(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); gsum += W.ground[y * N + x]; gn++; tall = Math.max(tall, hb[y * N + x]); }
    if (!gn) return;
    const gy = gsum / gn, nx = (x1 - x0 + 1) * SUB, ny = (y1 - y0 + 1) * SUB, VX = nx + 1;
    const RD = Math.min(18, Math.ceil(d.r) + 2);
    const dist = new Float32Array(VX * (ny + 1)).fill(-1), loc = new Float32Array(VX * (ny + 1));
    const cellIn = (ci, cj) => cov(x0 + Math.floor(ci / SUB), y0 + Math.floor(cj / SUB));
    let dmax = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (!(cellIn(i, j) || cellIn(i - 1, j) || cellIn(i, j - 1) || cellIn(i - 1, j - 1))) continue;
      const px = x0 + i / SUB, py = y0 + j / SUB; let best = RD, lt = 0;
      for (let ty = Math.floor(py) - RD; ty <= Math.floor(py) + RD; ty++) for (let tx = Math.floor(px) - RD; tx <= Math.floor(px) + RD; tx++) {
        const dx = Math.max(tx - px, 0, px - (tx + 1)), dy = Math.max(ty - py, 0, py - (ty + 1)), r2 = Math.hypot(dx, dy);
        if (!cov(tx, ty)) { if (r2 < best) best = r2; } else if (r2 <= 1.0 && hb[ty * N + tx] > lt) lt = hb[ty * N + tx];
      }
      dist[j * VX + i] = best; loc[j * VX + i] = lt; if (best > dmax) dmax = best;
    }
    const H = Math.max(tall + 1.4, 0.42 * dmax + 1.4), HW = 1.1, pos = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const dd = dist[j * VX + i]; if (dd < 0) { pos.push(0, 0, 0); continue; }
      const t = Math.min(1, dd / Math.max(1, dmax)), sh = Math.pow(1 - Math.pow(1 - t, 3), 1 / 3);
      const y = Math.max(HW + (H - HW) * sh, loc[j * VX + i] + 0.5 + 0.35 * Math.min(1, dd));
      pos.push(x0 + i / SUB - 48, y, y0 + j / SUB - 48);
    }
    const walls = [];                                          // edges on the rim: [i0, j0, i1, j1]
    for (let cj = 0; cj < ny; cj++) for (let ci = 0; ci < nx; ci++) {
      if (!cellIn(ci, cj)) continue;
      const a = cj * VX + ci, b = a + 1, c = a + VX, e = c + 1; idx.push(a, c, b, b, c, e);
      if (!cellIn(ci, cj - 1)) walls.push([ci, cj, ci + 1, cj]); if (!cellIn(ci, cj + 1)) walls.push([ci + 1, cj + 1, ci, cj + 1]);
      if (!cellIn(ci - 1, cj)) walls.push([ci, cj + 1, ci, cj]); if (!cellIn(ci + 1, cj)) walls.push([ci + 1, cj, ci + 1, cj + 1]);
    }
    // the rim followed tile edges, so it was a staircase in plan. Relax every loop of rim vertices (Taubin: shrink, then expand, so it keeps its size), then
    // push it 0.28 tile out to the uncovered side, so rounded corners never cut a building. Vertices where two loops touch stay as they are.
    {
      const nb = new Map(), link = (a, b) => { if (!nb.has(a)) nb.set(a, []); if (!nb.has(b)) nb.set(b, []); nb.get(a).push(b); nb.get(b).push(a); };
      for (const [ai, aj, bi, bj] of walls) link(aj * VX + ai, bj * VX + bi);
      const rim = [...nb.keys()].filter((k) => nb.get(k).length === 2); let cur = new Map(rim.map((k) => [k, [pos[k * 3], pos[k * 3 + 2]]]));
      const at = (m, k) => m.get(k) || [pos[k * 3], pos[k * 3 + 2]];
      for (let it = 0; it < 10; it++) { const lam = it % 2 === 0 ? 0.5 : -0.53, nx = new Map(); for (const k of rim) { const c = cur.get(k); let sx = 0, sz = 0, n = 0; for (const q of nb.get(k)) { const o = at(cur, q); sx += o[0]; sz += o[1]; n++; } nx.set(k, [c[0] + lam * (sx / n - c[0]), c[1] + lam * (sz / n - c[1])]); } cur = nx; }
      for (const k of rim) {
        const c = cur.get(k), [a, b] = nb.get(k), pa = at(cur, a), pb = at(cur, b); const tx = pb[0] - pa[0], tz = pb[1] - pa[1], L = Math.hypot(tx, tz) || 1; let ox = tz / L, oz = -tx / L;
        if (cov(Math.floor(c[0] + ox * 0.3 + 48), Math.floor(c[1] + oz * 0.3 + 48))) { ox = -ox; oz = -oz; }
        pos[k * 3] = c[0] + ox * 0.28; pos[k * 3 + 2] = c[1] + oz * 0.28;
      }
    }
    const base = pos.length / 3;                                // vertical glass from the sill up to the roof edge
    for (const [ai, aj, bi, bj] of walls) {
      const A = (aj * VX + ai) * 3, B = (bj * VX + bi) * 3, n0 = pos.length / 3;
      pos.push(pos[A], 0, pos[A + 2], pos[B], 0, pos[B + 2], pos[A], pos[A + 1], pos[A + 2], pos[B], pos[B + 1], pos[B + 2]);
      idx.push(n0, n0 + 2, n0 + 1, n0 + 1, n0 + 2, n0 + 3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new T.Mesh(g, domeMat); mesh.position.set(0, gy, 0); mesh.renderOrder = 5; mesh.frustumCulled = false; mesh.userData = { d, H, gy }; domeGroup.add(mesh);
    // the sill: a concrete kerb along the rim, reaching below the ground so a slope never shows a gap
    const parts = [], bx = new T.BoxGeometry(1, 1, 1);
    for (const [ai, aj, bi, bj] of walls) {
      const ax = pos[(aj * VX + ai) * 3], az = pos[(aj * VX + ai) * 3 + 2], bx2 = pos[(bj * VX + bi) * 3], bz = pos[(bj * VX + bi) * 3 + 2], len = Math.hypot(bx2 - ax, bz - az) + 0.14;
      const gb = bx.clone(); gb.scale(len, 0.7, 0.16); gb.rotateY(-Math.atan2(bz - az, bx2 - ax)); gb.translate((ax + bx2) / 2, -0.28, (az + bz) / 2); gb.deleteAttribute('uv'); parts.push(gb.index ? gb.toNonIndexed() : gb);
    }
    if (parts.length) {
      if (!sillMat) sillMat = LS.patch(new T.MeshStandardMaterial({ color: 0x8c877c, roughness: 0.8, metalness: 0.1 }), { key: 'sill', over: false, spill: 'wall' });
      const sm = new T.Mesh(lib.mergeGeometries(parts), sillMat); sm.position.set(0, gy, 0); sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false; domeGroup.add(sm);
    }
  }

  /* ---------- buildings ---------- */
  function ensure(key, geo, cap, shadow) {
    let m = meshes.get(key);
    if (m && m.cap >= cap) return m;
    if (m) { group.remove(m.mesh); m.mesh.dispose(); m.geo.dispose(); }
    const c = Math.max(48, Math.ceil(cap * 1.4 / 16) * 16), g = geo.clone();
    g.setAttribute('aInst', new T.InstancedBufferAttribute(new Float32Array(c * 4), 4)); g.setAttribute('aAge', new T.InstancedBufferAttribute(new Float32Array(c * 4), 4));
    const mesh = new T.InstancedMesh(g, matBld, c); mesh.castShadow = shadow !== false; mesh.receiveShadow = true; mesh.frustumCulled = false;
    group.add(mesh); m = { mesh, geo: g, cap: c }; meshes.set(key, m); return m;
  }
  const mat4 = new (class { })();
  function sync(force) {
    if (!W) return;
    const m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(1, 1, 1), e = new T.Euler();
    const buckets = new Map();
    const push = (key, geo, x, y, z, rot, inst, scl, age) => { let b = buckets.get(key); if (!b) { b = { geo, items: [] }; buckets.set(key, b); } b.items.push(x, y, z, rot, inst[0], inst[1], inst[2], inst[3], scl || 1, age[0], age[1], age[2]); };
    const road = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.road[y * N + x];
    const hb = new Float32Array(N * N);                       // height of what stands on each tile, in tile units
    const dem = W.demand || [];
    for (let t = 0; t < N * N; t++) {
      if (!W.zb[t]) continue;
      const x = t % N, y = (t / N) | 0, z = W.zone[t], l = Math.min(3, W.zl[t] || 1), zv = W.zv[t], v = zv % window.Build.kinds(z, l), pr = (W.svc[t] & 2) && (W.svc[t] & 1) ? 1 : 0.0;
      let rot = 0; if (road(x, y + 1)) rot = 0; else if (road(x + 1, y)) rot = Math.PI / 2; else if (road(x, y - 1)) rot = Math.PI; else if (road(x - 1, y)) rot = -Math.PI / 2;
      const fill = Math.max(0.15, Math.min(1, W.pop / Math.max(1, W.beds)));
      const ground = W.ground[t];
      hb[t] = window.Build.zoneGeo(z, l, v).boundingBox.max.y;
      push(`z${z}.${l}.${v}`, () => window.Build.zoneGeo(z, l, v), x - 48 + 0.5, ground - 0.02, y - 48 + 0.5, rot, [pr, hash(x, y), z === 1 ? fill : 0.8, 0.5 + hash(y, x) * 0.5], 1, [Math.min(1, (W.za[t] || 0) / 160), z / 6, l / 3]);
    }
    for (const s of W.st) {
      if (s.gone || s.type === 'dome') continue;
      const w = Sx.STRUCT[s.type].w, h = Sx.STRUCT[s.type].h, cx = s.x + w / 2 - 48, cz = s.y + h / 2 - 48;
      let g = 1e9; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g = Math.min(g, W.ground[(s.y + j) * N + s.x + i]);
      const on = (s.pr > 0.4 && !(s.off > 0)) ? 1 : 0; { const sh = window.Build.structGeo(s.type).boundingBox.max.y; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) hb[(s.y + j) * N + s.x + i] = sh; }
      push('s.' + s.type, () => window.Build.structGeo(s.type), cx, g - 0.02, cz, 0, [on, hash(s.x, s.y), 0.9, 0.6], 1, [Math.min(1, (W.month || 0) / 1200 + 0.15), 0.9, 0.5]);
    }
    for (const [key, m] of meshes) m.mesh.count = 0;
    for (const [key, b] of buckets) {
      const n = b.items.length / 12, mm = ensure(key, b.geo(), n), mesh = mm.mesh, ia = mm.geo.attributes.aInst, ig = mm.geo.attributes.aAge;
      for (let i = 0; i < n; i++) {
        const o = i * 12; e.set(0, b.items[o + 3], 0); q.setFromEuler(e); p.set(b.items[o], b.items[o + 1], b.items[o + 2]); s.setScalar(b.items[o + 8]); m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
        ia.setXYZW(i, b.items[o + 4], b.items[o + 5], b.items[o + 6], b.items[o + 7]); ig.setXYZW(i, b.items[o + 9], b.items[o + 10], b.items[o + 11], hash(i, 7));
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true; ia.needsUpdate = true; ig.needsUpdate = true;
    }
    // domes: built from the tiles each one covers, so the glass runs along tile edges, stands higher than what is under it, and sits on a flat sill
    while (domeGroup.children.length) { const c = domeGroup.children.pop(); c.geometry.dispose(); }
    for (const d of W.domes) if (!d.gone) buildDome(d, hb);
    // poles, wires, lamps, pipes, and the light map
    const hp = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.pow[y * N + x];
    const hq = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.pipe[y * N + x];
    const gmin = (x, y, r) => Math.min(Sx.hAt(W, x, y), Sx.hAt(W, x + r, y), Sx.hAt(W, x - r, y), Sx.hAt(W, x, y + r), Sx.hAt(W, x, y - r));        // G10: the lowest ground under a footing, so a base on a slope sinks into it instead of floating
    const polePos = (x, y) => [x - 48 + 0.5 + 0.34, gmin(x + 0.84, y + 0.16, 0.05) - 0.07, y - 48 + 0.5 - 0.34];
    const isPole = (x, y) => { if (!hp(x, y)) return false; const e = hp(x + 1, y), w = hp(x - 1, y), n = hp(x, y - 1), so = hp(x, y + 1), c = e + w + n + so; if (c !== 2 || !((e && w) || (n && so))) return true; return ((x + y) & 1) === 0; };
    const matp = new T.Matrix4(), qy = new T.Quaternion(), ev = new T.Euler(), one = new T.Vector3(1, 1, 1), tv = new T.Vector3();
    let np = 0, nl = 0, npi = 0, nps = 0, nnd = 0; const wq = []; const lamps = [];
    const arm = new Map();                                   // pole tile -> yaw
    for (let t = 0; t < N * N; t++) {
      const x = t % N, y = (t / N) | 0;
      if (W.pow[t] && isPole(x, y) && np < 3000) {
        const yaw = (hp(x + 1, y) || hp(x - 1, y)) ? Math.PI / 2 : 0, [px, py, pz] = polePos(x, y);
        ev.set(0, yaw, 0); qy.setFromEuler(ev); tv.set(px, py, pz); matp.compose(tv, qy, one); poleMesh.setMatrixAt(np++, matp); arm.set(t, yaw);
      }
      if (W.road[t] && (x % 2 === 0) && (y % 2 === 0) && nl < 2500) { const px = x - 48 + 0.5 - 0.4, pz = y - 48 + 0.5 + 0.4, py = gmin(x + 0.1, y + 0.9, 0.04) - 0.06; matp.makeTranslation(px, py, pz); lampPoles.setMatrixAt(nl, matp); lampHeads.setMatrixAt(nl, matp); const gm = new T.Matrix4().makeTranslation(px + 0.15, py + 0.72, pz); lampGlow.setMatrixAt(nl, gm); lamps.push([x, y]); nl++; }
    }
    // wires: three conductors with sag between each pole and the next one along the run
    const PH = [[-0.21, 1.15], [0.21, 1.15], [0, 1.21]];
    const endp = (t, k) => { const x = t % N, y = (t / N) | 0, yaw = arm.get(t), [px, py, pz] = polePos(x, y), c = Math.cos(yaw), sn = Math.sin(yaw); return [px + PH[k][0] * c, py + PH[k][1], pz - PH[k][0] * sn]; };
    const span = (t0, t1) => { for (let k = 0; k < 3; k++) { const A = endp(t0, k), B = endp(t1, k), L = Math.hypot(B[0] - A[0], B[2] - A[2]), sag = 0.05 * L; let prev = A; for (let i = 1; i <= 5; i++) { const f = i / 5, P = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f - sag * 4 * f * (1 - f), A[2] + (B[2] - A[2]) * f]; wq.push(prev, P); prev = P; } } };
    for (const [t] of arm) {
      const x = t % N, y = (t / N) | 0;
      for (const [dx, dy] of [[1, 0], [0, 1]]) { let k = 1; while (hp(x + dx * k, y + dy * k) && !arm.has((y + dy * k) * N + x + dx * k)) k++; if (hp(x + dx * k, y + dy * k) && arm.has((y + dy * k) * N + x + dx * k)) span(t, (y + dy * k) * N + x + dx * k); }
    }
    { const pos = [], wd = 0.011; for (const [a, b2] of wq) { if (!(isFinite(a[0] + a[1] + a[2] + b2[0] + b2[1] + b2[2]))) continue; const dx = b2[0] - a[0], dz = b2[2] - a[2], d = Math.hypot(dx, dz) || 1, nx = -dz / d * wd, nz = dx / d * wd;
        pos.push(a[0] - nx, a[1], a[2] - nz, a[0] + nx, a[1], a[2] + nz, b2[0] + nx, b2[1], b2[2] + nz, a[0] - nx, a[1], a[2] - nz, b2[0] + nx, b2[1], b2[2] + nz, b2[0] - nx, b2[1], b2[2] - nz,
          a[0], a[1] - wd, a[2], a[0], a[1] + wd, a[2], b2[0], b2[1] + wd, b2[2], a[0], a[1] - wd, a[2], b2[0], b2[1] + wd, b2[2], b2[0], b2[1] - wd, b2[2]); }
      wires.geometry.dispose(); wires.geometry = new T.BufferGeometry(); wires.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); }
    // pipes: nodes at one offset corner of each tile, runs between neighbours, a support under each node
    const nodeAt = (x, y) => [x - 48 + 0.5 + 0.36, Sx.hAt(W, x + 0.86, y + 0.86) + 0.1, y - 48 + 0.5 + 0.36];
    for (let t = 0; t < N * N && npi < 3900; t++) {
      if (!W.pipe[t]) continue; const x = t % N, y = (t / N) | 0, P = nodeAt(x, y);
      const e = hq(x + 1, y), so = hq(x, y + 1), w = hq(x - 1, y), n = hq(x, y - 1), c = e + so + w + n;
      if (e) { const Q = nodeAt(x + 1, y); ev.set(0, 0, Math.atan2(Q[1] - P[1], 1)); qy.setFromEuler(ev); tv.set((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, P[2]); matp.compose(tv, qy, one); pipeMesh.setMatrixAt(npi++, matp); }
      if (so) { const Q = nodeAt(x, y + 1); ev.set(0, Math.PI / 2, Math.atan2(P[1] - Q[1], 1), 'YXZ'); qy.setFromEuler(ev); tv.set(P[0], (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2); matp.compose(tv, qy, one); pipeMesh.setMatrixAt(npi++, matp); }
      ev.set(0, 0, 0); qy.setFromEuler(ev); { const dn = Math.max(0.1, P[1] - (gmin(x + 0.86, y + 0.86, 0.05) - 0.05)); tv.set(P[0], P[1], P[2]); matp.compose(tv, qy, new T.Vector3(1, dn / 0.1, 1)); } pipeSup.setMatrixAt(nps++, matp);
      if ((c !== 2 || !((e && w) || (n && so))) && nnd < 1500) { tv.set(P[0], P[1] - 0.04, P[2]); matp.compose(tv, qy, one); pipeNode.setMatrixAt(nnd++, matp); }
    }
    poleMesh.count = np; poleMesh.instanceMatrix.needsUpdate = true; lampPoles.count = nl; lampPoles.instanceMatrix.needsUpdate = true; lampHeads.count = nl; lampHeads.instanceMatrix.needsUpdate = true; lampGlow.count = nl; lampGlow.instanceMatrix.needsUpdate = true;
    pipeMesh.count = npi; pipeMesh.instanceMatrix.needsUpdate = true; pipeSup.count = nps; pipeSup.instanceMatrix.needsUpdate = true; pipeNode.count = nnd; pipeNode.instanceMatrix.needsUpdate = true;
    buildLight(lamps);
    if (LS.life) LS.life.sync(W, hb, lamps);
    LS.refresh({ paint: true, env: true });
  }
  /* the light map: each source adds a warm or cool glow to its tile, then it is blurred so it falls off over a few tiles */
  const LIGHT = { 1: [1.0, 0.70, 0.38, 0.55], 2: [1.0, 0.42, 0.62, 0.55], 3: [1.0, 0.52, 0.22, 0.7], 4: [0.55, 0.85, 1.0, 0.7], 5: [1.0, 0.82, 0.5, 0.95] };
  const STRUCT_LIGHT = { reactor: [0.6, 0.8, 1.0, 1.6, 3], solar: [0.6, 0.8, 1.0, 0.25, 2], water: [0.55, 0.9, 1.0, 0.7, 2], oxygen: [0.6, 1.0, 0.9, 0.7, 2], clinic: [0.7, 0.95, 1.0, 1.1, 2], school: [1, 0.85, 0.55, 0.8, 2], rescue: [1, 0.35, 0.25, 0.9, 2], shelter: [1, 0.6, 0.3, 0.5, 2], lander: [1, 0.75, 0.45, 1.2, 3], camp: [1, 0.7, 0.4, 0.8, 3] };
  function buildLight(lamps) {
    const f = lightF || (lightF = new Float32Array(N * N * 3)), g = lightG || (lightG = new Float32Array(N * N * 3)); f.fill(0);
    const add = (x, y, r, g2, b, k, rad) => { const R = Math.ceil(rad); for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const d = Math.hypot(dx, dy); if (d > rad) continue; const w = k * Math.pow(1 - d / (rad + 0.01), 1.6), o = (yy * N + xx) * 3; f[o] += r * w; f[o + 1] += g2 * w; f[o + 2] += b * w; } };
    for (const [x, y] of lamps) add(x, y, 1, 0.72, 0.38, 0.9, 2.2);
    for (let t = 0; t < N * N; t++) {
      if (!W.zb[t] || !(W.svc[t] & 2) || !(W.svc[t] & 1)) continue; const c = LIGHT[W.zone[t]]; if (!c) continue; const l = W.zl[t] || 1;
      add(t % N, (t / N) | 0, c[0], c[1], c[2], c[3] * (0.5 + 0.2 * l), 1.4 + 0.3 * l);
    }
    for (const q of W.st) { if (q.gone || q.type === 'dome') continue; const c = STRUCT_LIGHT[q.type]; if (!c) continue; const on = q.pr > 0.4 && !(q.off > 0) || q.type === 'lander' || q.type === 'camp'; if (!on) continue; add(Math.floor(q.cx), Math.floor(q.cy), c[0], c[1], c[2], c[3], c[4]); }
    for (const d of W.domes) { if (d.gone) continue; const r = Math.ceil(d.r); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = Math.floor(d.x) + dx, yy = Math.floor(d.y) + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const dd = Math.hypot(dx, dy) / d.r; if (dd > 1.05) continue; const o = (yy * N + xx) * 3, k = 0.22 + 0.2 * dd * dd; f[o] += 0.5 * k; f[o + 1] += 0.7 * k; f[o + 2] += 1.0 * k; } }
    // blur (two passes of a 3 x 3 box) into g, then to bytes
    for (let pass = 0; pass < 2; pass++) { const src = pass ? g : f, dst = pass ? f : g; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { for (let c2 = 0; c2 < 3; c2++) { let a = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; a += src[(yy * N + xx) * 3 + c2]; n++; } dst[(y * N + x) * 3 + c2] = a / n; } } }
    const d = lightTex.image.data; for (let t = 0; t < N * N; t++) { d[t * 4] = Math.min(255, f[t * 3] * 255 * 0.7); d[t * 4 + 1] = Math.min(255, f[t * 3 + 1] * 255 * 0.7); d[t * 4 + 2] = Math.min(255, f[t * 3 + 2] * 255 * 0.7); d[t * 4 + 3] = 255; }
    lightTex.needsUpdate = true;
  }
  function signature() {
    let h = W.st.length * 7 + W.domes.length * 13 + W.month * 0, a = 0;
    const L = [W.road, W.pow, W.pipe, W.zone, W.zb, W.zl, W.stc];
    for (let k = 0; k < L.length; k++) { const arr = L[k]; let s = 0; for (let i = 0; i < arr.length; i += 3) s = (s * 31 + arr[i] + 1) | 0; a = (a * 17 + s) | 0; }
    for (const s of W.st) if (!s.gone) h += (s.pr > 0.4 && !(s.off > 0) ? 3 : 1) + (s.type === 'dome' ? 5 : 0);
    return a + ':' + h;
  }

  /* ---------- overlay texture ---------- */
  function setOverlay(kind) {
    over.kind = kind || 'off'; over.at = 0;
    U.uOverAmt.value = kind && kind !== 'off' ? 1 : 0;
  }
  function updateOverlay(force) {
    if (over.kind === 'off' || !W) return;
    const tex = U.uOver.value; if (!tex || !tex.image) return;
    Sx.overlayData(W, over.kind, over.data);
    const d = tex.image.data, stops = OVERLAYS[over.kind].stops;
    for (let t = 0; t < N * N; t++) {
      const v = over.data[t], o = t * 4;
      if (v < 0) { d[o + 3] = 0; continue; }
      const c = ramp(stops, Math.max(0, Math.min(1, v))); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 235;
    }
    tex.needsUpdate = true;
  }

  /* ---------- ghosts for the tools ---------- */
  const GCOL = { 1: 0x3fe08f, 0: 0xff4d7d, 2: 0xff8a3c, 3: 0x98a2bd, 4: 0xe3a52c, 5: 0xc0405f };     // green can be built, red is blocked (hatched: the ground refuses; plain: something already stands there), amber is built but idle, grey is already there, gold is the tutorial's mark
  let SC = null;                                // a hair larger than a tile, so neighbours on uneven ground leave no seams (made on first use, once three.js is there)
  function paint(mesh, list, skip, hatchToo) {
    if (!SC) SC = new T.Vector3(1.04, 1, 1.04);
    const m = new T.Matrix4(), c = new T.Color(); const n = Math.min(4096, list.length); let k = 0;
    for (let i = 0; i < n; i++) {
      const [x, y, ok] = list[i]; if (skip && skip(ok)) continue;
      m.makeTranslation(x - 48 + 0.5, Sx.hAt(W, x + 0.5, y + 0.5) + 0.06, y - 48 + 0.5); m.scale(SC); mesh.setMatrixAt(k, m);
      c.set(GCOL[ok === true ? 1 : ok === false ? 0 : ok]); mesh.instanceColor.setXYZ(k, c.r, c.g, c.b); k++;
    }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  }
  function paintHatch(lists) {
    if (!SC) SC = new T.Vector3(1.04, 1, 1.04);
    const m = new T.Matrix4(), c = new T.Color(GCOL[0]); let k = 0;
    for (const list of lists) for (const q of list) { if (q[2] !== 0 && q[2] !== false) continue; if (k >= 4096) break; m.makeTranslation(q[0] - 48 + 0.5, Sx.hAt(W, q[0] + 0.5, q[1] + 0.5) + 0.075, q[1] - 48 + 0.5); m.scale(SC); hatchQuads.setMatrixAt(k, m); hatchQuads.instanceColor.setXYZ(k, c.r, c.g, c.b); k++; }
    hatchQuads.count = k; hatchQuads.instanceMatrix.needsUpdate = true; hatchQuads.instanceColor.needsUpdate = true;
  }
  let focusList = [], fieldList = [];
  function ghostTiles(list) { focusList = list; paint(ghostQuads, list); paintHatch([fieldList, focusList]); }          // list: [x, y, state] -> flat tinted quads (the tiles of what is being placed)
  function ghostField(list) { fieldList = list; paint(fieldQuads, list, (s) => s === 0 || s === false || s === 3); paintHatch([fieldList, focusList]); }   // the faint map around the pointer; blocked tiles are hatched
  function ghostMarks(list) {                                // list: [x, y, state, scale]: rings on tiles (line ends, where a line joins the network)
    for (let i = 0; i < markPool.length; i++) { const m = markPool[i], q = list[i]; if (!q) { m.visible = false; continue; } m.visible = true; m.position.set(q[0] - 48 + 0.5, Sx.hAt(W, q[0] + 0.5, q[1] + 0.5) + 0.14, q[1] - 48 + 0.5); const sc = q[3] || 1; m.scale.set(sc, 1, sc); m.material.color.set(GCOL[q[2]]); }
  }
  function hintTiles(list) { paint(hintQuads, list.map((q) => [q[0], q[1], 4])); hintOn = list.length > 0; }
  function hintMarks(list) { for (let i = 0; i < hintPool.length; i++) { const m = hintPool[i], q = list[i]; if (!q) { m.visible = false; m.userData.on = false; continue; } m.visible = true; m.userData.on = true; m.userData.sc = q[2] || 1; m.position.set(q[0] - 48 + 0.5, Sx.hAt(W, q[0] + 0.5, q[1] + 0.5) + 0.2, q[1] - 48 + 0.5); } }
  let hintOn = false, hintBig = null;
  function hintRange(r) { if (!hintBig) { hintBig = new T.Mesh(new T.RingGeometry(0.975, 1, 96), new T.MeshBasicMaterial({ color: 0xe3a52c, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: T.DoubleSide })); hintBig.rotation.x = -Math.PI / 2; hintBig.renderOrder = 23; scene.add(hintBig); } if (!r) { hintBig.visible = false; return; } hintBig.position.set(r.x - 48, Sx.hAt(W, r.x, r.y) + 0.16, r.y - 48); hintBig.scale.set(r.r, r.r, r.r); hintBig.visible = true; }
  function pulse(t) {
    const k = 0.5 + 0.5 * Math.sin(t * 4.2);
    if (hintOn) hintQuads.material.opacity = 0.28 + 0.34 * k;
    for (const m of hintPool) if (m.userData.on) { const s = (m.userData.sc || 1) * (1 + 0.35 * k); m.scale.set(s, 1, s); m.material.opacity = 0.5 + 0.5 * (1 - k); }
  }
  function ghostStruct(type, x, y, ok) {
    if (!type) { ghostMesh.visible = false; return; }
    const B = Sx.STRUCT[type], geo = window.Build.structGeo(type);
    if (ghostMesh.geometry !== geo) ghostMesh.geometry = geo;
    ghostMesh.position.set(x + B.w / 2 - 48, Sx.hAt(W, x + B.w / 2, y + B.h / 2), y + B.h / 2 - 48); ghostMesh.material.color.set(ok === 2 ? 0xff8a3c : ok ? 0x3fe08f : 0xff4d7d); ghostMesh.visible = true;
  }
  function ghostRange(x, y, r, ok) {
    if (!r) { ghostRing.visible = false; return; }
    ghostRing.position.set(x - 48, Sx.hAt(W, x, y) + 0.12, y - 48); ghostRing.scale.set(r, r, r); ghostRing.material.color.set(ok === 2 ? 0xff8a3c : ok ? 0x3fe08f : 0xff4d7d); ghostRing.visible = true;
  }
  function ghostClear() { focusList = []; fieldList = []; ghostQuads.count = 0; fieldQuads.count = 0; hatchQuads.count = 0; ghostMesh.visible = false; ghostRing.visible = false; for (const m of markPool) m.visible = false; }

  let lastSig = 0;
  function tick(dt, t) {
    if (!W) return;
    pulse(performance.now() / 1000);
    sigTime += dt || 0;
    if (sigTime > 0.3) {
      sigTime = 0; const s = signature(); if (s !== sigLast) { sigLast = s; sync(); }
      over.at += 0.3; if (over.kind !== 'off' && over.at > 1) { over.at = 0; updateOverlay(); }
    }
    lampHeads.material.color.setRGB(1, 0.72, 0.35).multiplyScalar(0.25 + 4.5 * U.uNight.value); lampGlow.visible = U.uNight.value > 0.04; lampGlow.material.uniforms.uAmt.value = 0.5 * U.uNight.value;
    let down = 0, wear = 0; for (const d of W.domes) { if (d.breach) down = 1; wear = Math.max(wear, 1 - d.hp); }
    domeMat.uniforms.uDown.value = down; domeMat.uniforms.uWear.value = wear;
    if (W.storm > 0) { /* dust: the haze is handled by fog */ }
  }
  LS.town = { init, sync, setOverlay, updateOverlay, ghostTiles, ghostField, ghostMarks, hintTiles, hintMarks, hintRange, ghostStruct, ghostRange, ghostClear, dirty() { sigLast = ''; sigTime = 1; }, get overlay() { return over.kind; } };
})();
