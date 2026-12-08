/* The 3D stage: a lit cutaway of the refuge drawn with Three.js (loaded at run time from a pinned CDN build).
 * Pictures only: it reads the simulation state and never changes it. If it cannot start, ui.js keeps the flat view. */
(function () {
  'use strict';
  const A = window.Art;
  const S = 0.05, DEPTH = 6;                       // metres per drawing unit; room depth
  const X = x => (x - 640) * S, Y = y => (60 - y) * S;
  const ART = { x: X_ => X_ / S + 640, y: Y_ => 60 - Y_ / S };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = A.hash;
  const ADDONS = 'three/addons/';

  let T, RoundedBoxGeometry, mergeGeometries, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, RoomEnvironment;
  let renderer, scene, camera, composer, bloom, grade, sun, host, canvas, tags;
  let quality = 'high', lastT = 0, fps = 60, fpsAcc = 0, fpsN = 0, slow = 0;
  const rooms = {}, dyn = {}, U = {}, MAT = {};
  const cam = { tx: 0, ty: -12, dist: 80, yaw: 0, pitch: 0.07 }, goal = Object.assign({}, cam), homeV = Object.assign({}, cam);
  let fly = null, mouse = { x: 0, y: 0 }, par = { x: 0, y: 0 }, mode = 'title', focused = null;
  const hooks = {};
  let hostRect = { left: 0, top: 74 }, frameNo = 0, probe = null;

  /* ---------- loading ---------- */
  function webgl() {
    try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch (e) { return false; }
  }
  async function load() {
    const get = p => import(p);
    const m = await Promise.all([get('three'), get(ADDONS + 'geometries/RoundedBoxGeometry.js'), get(ADDONS + 'utils/BufferGeometryUtils.js'),
      get(ADDONS + 'postprocessing/EffectComposer.js'), get(ADDONS + 'postprocessing/RenderPass.js'), get(ADDONS + 'postprocessing/UnrealBloomPass.js'),
      get(ADDONS + 'postprocessing/ShaderPass.js'), get(ADDONS + 'environments/RoomEnvironment.js')]);
    T = m[0]; RoundedBoxGeometry = m[1].RoundedBoxGeometry; mergeGeometries = m[2].mergeGeometries;
    EffectComposer = m[3].EffectComposer; RenderPass = m[4].RenderPass; UnrealBloomPass = m[5].UnrealBloomPass;
    ShaderPass = m[6].ShaderPass; RoomEnvironment = m[7].RoomEnvironment;
  }

  /* ---------- room light: a small picture of the cross-section that every material multiplies by ---------- */
  const LMW = 640, LMH = 320;
  let lmc, lmx;
  const TINT = {
    door: [0.95, 0.93, 0.82], airlock: [0.8, 0.98, 0.95], winch: [1, 0.86, 0.66], store: [1, 0.84, 0.62],
    command: [0.74, 0.88, 1], core: [0.5, 0.72, 1.1], council: [1.05, 0.82, 0.58], school: [1, 0.88, 0.7],
    resA: [1.05, 0.84, 0.62], resA2: [1.05, 0.84, 0.62], care: [0.95, 1, 0.96], resB: [1, 0.8, 0.58], mess: [1.05, 0.88, 0.66],
    grow: [1.1, 0.5, 1.05], algae: [0.66, 1.02, 0.86],
    ice: [0.72, 0.92, 1.1], reactor: [1.05, 0.86, 0.6], grid: [0.86, 0.94, 1.05], bench: [1.05, 0.9, 0.7], pump: [0.8, 0.94, 1.05],
    cistern: [0.7, 0.95, 1.1], air: [0.84, 1, 0.94], shaft: [1, 0.85, 0.62]
  };
  function lightLevel(id, s, night, dead) {
    const up = s.restarted && !s.tripped;
    let L = up ? 1 : !dead ? 0.56 : 0.1;
    if (id === 'resA' || id === 'resA2' || id === 'resB') L *= (s.policy.quarters === 0 ? 0.65 : 1) * (1 - night * 0.55);
    else if (id === 'grow') L = s.load.farm > 5 ? 0.55 + 0.45 * s.load.farm / 155.6 : Math.min(L, 0.16);
    else if (id === 'core') L = Math.max(L, 0.6);
    else L *= 1 - night * 0.22;
    return L;
  }
  const css = (r, g, b, k) => `rgb(${Math.min(255, r * k * 127.5) | 0},${Math.min(255, g * k * 127.5) | 0},${Math.min(255, b * k * 127.5) | 0})`;
  function pool(c, x, y, rad, r, g, b, k) {
    const gr = c.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, css(r, g, b, k)); gr.addColorStop(0.45, css(r, g, b, k * 0.42)); gr.addColorStop(1, 'rgb(0,0,0)');
    c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  function drawLight(w) {
    const c = lmx, s = w.s, t = w.t, dead = w.dead;
    c.globalCompositeOperation = 'source-over';
    const g = c.createLinearGradient(0, 0, 0, LMH);
    g.addColorStop(0, css(1, 0.9, 0.82, 0.95)); g.addColorStop(0.1, css(1, 0.92, 0.86, 0.95)); g.addColorStop(1, css(0.78, 0.84, 1, 0.5));
    c.fillStyle = g; c.fillRect(0, 0, LMW, LMH);
    for (const id in rooms) {
      const R = rooms[id], r = R.r, L = id === 'shaft' ? Math.max(0.3, lightLevel('x', s, w.night, dead) * 0.8) : id === 'sealed' ? 0.8 : lightLevel(id, s, w.night, dead);
      const tint = TINT[id] || [0.6, 0.7, 1], fault = R.fault = s.faults.some(f => A.FAULT_ROOM[f.kind] === id);
      R.L = L;
      const x = r.x / 2, y = r.y / 2, ww = r.w / 2, hh = (r.floor - r.y) / 2 + 2;
      c.save(); c.beginPath(); c.rect(x - 2, y - 2, ww + 4, hh + 3); c.clip();
      c.globalCompositeOperation = 'source-over';
      // fill light: what bounces around the room, cool when the lamps are down
      const a = 0.2 + 0.42 * L, cool = 1 - L;
      c.fillStyle = css(tint[0] * (1 - cool * 0.5) + 0.25 * cool, tint[1] * (1 - cool * 0.4) + 0.32 * cool, tint[2] * (1 - cool * 0.2) + 0.5 * cool, a * (fault ? 0.7 : 1));
      c.fillRect(x - 2, y - 2, ww + 4, hh + 4);
      c.globalCompositeOperation = 'lighter';
      for (const p of R.pools) {
        let k = p.k * L * (p.gate ? p.gate(s) : 1);
        if (!s.restarted && !dead && hash(p.x + Math.floor(t * 9)) > 0.975) k *= 0.35;       // battery flicker
        const col = p.tint || tint;
        if (dead) pool(c, p.x / 2, p.y / 2, p.rad * 0.3, 1, 0.12, 0.08, 0.5 + 0.2 * Math.sin(t * 3 + p.x));
        else if (k > 0.01) pool(c, p.x / 2, p.y / 2, p.rad / 2, col[0], col[1], col[2], k);
      }
      if (fault) { const q = 0.5 + 0.5 * Math.sin(t * 6); pool(c, x + ww / 2, y + 6, Math.max(ww, hh) * 1.1, 1, 0.1, 0.05, 0.5 + 0.7 * q); }
      c.restore();
    }
    U.lm.value.needsUpdate = true;
  }

  /* ---------- materials ---------- */
  const NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
vec3 roomLight(vec3 wp){ return texture2D(uLM, vec2(wp.x/64.0+0.5, 1.0-(3.0-wp.y)/32.0)).rgb*2.0; }
`;
  const VERT = ['#include <common>', '#include <common>\nvarying vec3 vWP;'];
  const VERT2 = ['#include <project_vertex>', '#include <project_vertex>\nvec4 wp_=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvWP=(modelMatrix*wp_).xyz;'];
  const FRAG = ['#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform sampler2D uLM;' + NOISE];
  function lit(m) {            // a surface lit by its room
    m.onBeforeCompile = sh => {
      sh.uniforms.uLM = U.lm;
      sh.vertexShader = sh.vertexShader.replace(VERT[0], VERT[1]).replace(VERT2[0], VERT2[1]);
      sh.fragmentShader = sh.fragmentShader.replace(FRAG[0], FRAG[1])
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=0.9+0.2*vn(vWP.xy*7.0+vWP.z*3.1);')
        .replace('#include <opaque_fragment>', 'outgoingLight=(outgoingLight-totalEmissiveRadiance)*roomLight(vWP)+totalEmissiveRadiance;\n#include <opaque_fragment>');
    };
    return m;
  }
  function lamp(m) {           // a lamp that is only as bright as its room's power
    m.onBeforeCompile = sh => {
      sh.uniforms.uLM = U.lm;
      sh.vertexShader = sh.vertexShader.replace(VERT[0], VERT[1]).replace(VERT2[0], VERT2[1]);
      sh.fragmentShader = sh.fragmentShader.replace(FRAG[0], FRAG[1])
        .replace('#include <opaque_fragment>', 'vec3 rl_=roomLight(vWP); float mx_=max(rl_.r,max(rl_.g,rl_.b)); outgoingLight*=smoothstep(0.12,1.0,mx_)*mix(vec3(1.0),rl_/max(mx_,0.001),0.35);\n#include <opaque_fragment>');
    };
    return m;
  }
  /* the rock is painted once into two textures (colour, height) by a shader, then costs one lookup per pixel */
  const ROCK = { x0: -52, x1: 52, y0: -38, y1: 5.3 };
  function rockMat() {
    // two of these, with their mipmaps, are about 90 MB of picture memory at full size: a phone gets a quarter of that
    const RW = window.Mobile && window.Mobile.phone ? 2048 : 4096;
    const mk = () => { const rt = new T.WebGLRenderTarget(RW, RW / 2, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); rt.texture.wrapS = rt.texture.wrapT = T.MirroredRepeatWrapping; rt.texture.anisotropy = 8; return rt; };
    const colour = mk(), height = mk();
    const m = new T.ShaderMaterial({
      uniforms: { uMode: { value: 0 }, uR: { value: new T.Vector4(ROCK.x0, ROCK.y0, ROCK.x1 - ROCK.x0, ROCK.y1 - ROCK.y0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float uMode; uniform vec4 uR;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
float ridge(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*(1.0-abs(vn(p)*2.0-1.0)); p=p*2.1+vec2(3.1,7.7); a*=.5; } return s; }
void main(){ vec2 p=uR.xy+vUv*uR.zw;
 float warp=fbm(p*0.13)*3.2; float band=p.y*1.15+warp+sin(p.x*0.05)*1.3+fbm(p*vec2(0.9,2.0))*0.35;
 float st=fract(band); float layer=floor(band); float tone=h21(vec2(layer,3.7));
 float crack=ridge(p*vec2(0.5,0.9)+layer*3.1);
 float blocks=ridge(p*vec2(1.6,2.4)+11.0);
 float hgt=0.55*crack+0.3*blocks+0.15*fbm(p*5.0); hgt-=(1.0-smoothstep(0.0,0.06,st))*0.5;           // bedding joints
 if(uMode>0.5){ gl_FragColor=vec4(vec3(hgt),1.0); return; }
 vec3 a=vec3(0.30,0.20,0.14), b=vec3(0.20,0.15,0.13), c2=vec3(0.36,0.27,0.19), d=vec3(0.16,0.15,0.16);
 vec3 rc=mix(a,b,smoothstep(0.2,0.8,tone)); rc=mix(rc,c2,smoothstep(0.75,1.0,h21(vec2(layer,9.1)))); rc=mix(rc,d,smoothstep(0.6,0.85,fbm(p*0.35+40.0))*0.45);
 rc*=0.5+0.85*hgt; rc*=0.75+0.5*fbm(p*vec2(2.2,5.0)+5.0);
 rc*=1.0-(1.0-smoothstep(0.0,0.07,st))*0.45;
 float ore=smoothstep(0.80,0.86,ridge(p*0.33+60.0))*smoothstep(0.5,0.7,fbm(p*0.2+9.0)); rc=mix(rc,vec3(0.34,0.37,0.42),ore*0.5);
 float rust=smoothstep(0.62,0.8,fbm(p*vec2(0.5,0.12)+70.0)); rc=mix(rc,rc*vec3(1.35,0.85,0.6),rust*0.5);
 rc*=mix(1.0,0.62,clamp(-p.y/34.0,0.0,1.0));
 float soil=smoothstep(1.7,2.7,p.y+fbm(p*0.7)*0.9); rc=mix(rc,vec3(0.085,0.075,0.07)*(0.7+0.6*fbm(p*3.0)),soil);
 gl_FragColor=vec4(rc,1.0); }`
    });
    const sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m), oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; sc.add(q);
    const tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping;
    renderer.setRenderTarget(colour); renderer.render(sc, oc); m.uniforms.uMode.value = 1; renderer.setRenderTarget(height); renderer.render(sc, oc); renderer.setRenderTarget(null);
    renderer.toneMapping = tm; m.dispose(); q.geometry.dispose();
    const rm = new T.MeshStandardMaterial({ map: colour.texture, bumpMap: height.texture, bumpScale: 2.2, roughness: 0.95, metalness: 0 });
    lit(rm);
    const base = rm.onBeforeCompile;          // fine grain close up, where the painted texture runs out of detail
    rm.onBeforeCompile = sh => { base(sh); sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb*=0.9+0.2*vn(vWP.xy*7.0+vWP.z*3.1);', 'diffuseColor.rgb*=0.62+0.75*(vn(vWP.xy*vec2(2.6,5.5))*0.5+vn(vWP.xy*vec2(8.0,15.0)+3.7)*0.3+vn(vWP.xy*31.0)*0.2);'); };
    return rm;
  }
  function makeMaterials() {
    const std = (o, f) => (f || lit)(new T.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)));
    MAT.matte = std({ roughness: 0.88, metalness: 0 });
    MAT.paint = std({ roughness: 0.55, metalness: 0.12 });
    MAT.metal = std({ roughness: 0.36, metalness: 0.85 });
    MAT.gloss = std({ roughness: 0.22, metalness: 0.05 });
    MAT.plantR = std({ roughness: 0.8, metalness: 0 });
    MAT.lamp = lamp(new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.6, 2.6, 2.6) }));
    MAT.glow = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.2, 2.2, 2.2) });
    MAT.emerg = new T.MeshBasicMaterial({ color: 0x220403 });
    MAT.glass = lit(new T.MeshStandardMaterial({ color: 0x2c3f48, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }));
    MAT.rock = rockMat(); MAT.rockRect = ROCK;
    MAT.person = std({ roughness: 0.8, metalness: 0, vertexColors: false });
    MAT.skin = std({ roughness: 0.65, metalness: 0, vertexColors: false });
    MAT.shiny = std({ roughness: 0.3, metalness: 0.1, vertexColors: false });
    MAT.hair = std({ roughness: 0.75, metalness: 0, vertexColors: false, side: T.DoubleSide });
    MAT.face = std({ roughness: 0.4, metalness: 0 });
  }

  function waterMat(alpha) {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uL: { value: 1 }, uTop: { value: 0 }, uA: { value: alpha } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; uniform float uT,uL,uTop,uA;
void main(){ float depth=clamp((uTop-vP.y)/4.5,0.0,1.0);
 vec3 c=mix(vec3(0.03,0.26,0.36),vec3(0.004,0.035,0.09),smoothstep(0.0,1.0,depth));
 float w=sin(vP.x*2.3+uT*0.9+sin(vP.y*1.7+uT*0.5)*1.5)+sin(vP.x*4.1-uT*0.7+vP.y*2.6);
 c+=vec3(0.02,0.07,0.08)*smoothstep(0.9,1.9,w)*(1.0-depth);                       // light moving in the water
 float a=mix(0.72,0.9,depth)*uA;
 if(vN.y>0.5){ float r=sin(vP.x*3.1+sin(vP.z*4.3+uT*1.1)*1.9+uT*1.4)+sin(vP.x*1.7-vP.z*5.2-uT*0.9+sin(vP.x*2.9)*1.5)*0.7; c=mix(vec3(0.05,0.3,0.42),vec3(0.22,0.56,0.68),smoothstep(0.55,1.7,r)); a=0.9*uA; }
 else c+=vec3(0.35,0.7,0.8)*(1.0-smoothstep(0.0,0.05,uTop-vP.y));                       // the line of the surface on the glass
 gl_FragColor=vec4(c*(0.2+0.9*uL),a); }`
    });
  }

  /* ---------- builder: static pieces are merged into one mesh per material ---------- */
  function makeBuilder() {
    const buckets = {}, G = {}, col = new T.Color(), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
    const UP = new T.Vector3(0, 1, 0), d = new T.Vector3();
    let ox = 0, oy = 0, room = null;
    G.box = new T.BoxGeometry(1, 1, 1); G.cyl = new T.CylinderGeometry(1, 1, 1, 18); G.cyl8 = new T.CylinderGeometry(1, 1, 1, 8);
    G.sph = new T.SphereGeometry(1, 16, 10); G.ico = new T.IcosahedronGeometry(1, 0); G.cone = new T.ConeGeometry(1, 1, 14);
    const geo = (key, make) => G[key] || (G[key] = make());
    function push(kind, c, g0, m) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      g.applyMatrix4(m);
      col.set(c);
      const n = g.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new T.BufferAttribute(arr, 3));
      (buckets[kind] || (buckets[kind] = [])).push(g);
    }
    const B = {
      G,
      o(x, y, r) { ox = x; oy = y; room = r || null; },
      get room() { return room; },
      wx: x => ox + x, wy: y => oy + y,
      raw(k, c, g, x, y, z, rx, ry, rz, sx, sy, sz) {
        m4.compose(v.set(ox + x, oy + y, z), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0)), sc.set(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz));
        push(k, c, g, m4);
      },
      box(k, c, w, h, dd, x, y, z, ry, rx, rz) { B.raw(k, c, G.box, x, y + (arguments.length > 9 ? 0 : h / 2), z, rx, ry, rz, w, h, dd); },
      rb(k, c, w, h, dd, x, y, z, r, ry) {
        const rr = Math.min(r === undefined ? 0.04 : r, w / 2 - 0.001, h / 2 - 0.001, dd / 2 - 0.001);
        B.raw(k, c, geo(`rb${w.toFixed(3)}_${h.toFixed(3)}_${dd.toFixed(3)}_${rr.toFixed(3)}`, () => new RoundedBoxGeometry(w, h, dd, 3, rr)), x, y + h / 2, z, 0, ry);
      },
      cy(k, c, r, h, x, y, z, low) { B.raw(k, c, low ? G.cyl8 : G.cyl, x, y + h / 2, z, 0, 0, 0, r, h, r); },
      cx(k, c, r, len, x, y, z) { B.raw(k, c, G.cyl, x, y, z, 0, 0, Math.PI / 2, r, len, r); },
      cz(k, c, r, len, x, y, z) { B.raw(k, c, G.cyl, x, y, z, Math.PI / 2, 0, 0, r, len, r); },
      cn(k, c, r, h, x, y, z, flip) { B.raw(k, c, G.cone, x, y + h / 2, z, flip ? Math.PI : 0, 0, 0, r, h, r); },
      sp(k, c, r, x, y, z, sy, sx, sz) { B.raw(k, c, G.sph, x, y, z, 0, 0, 0, r * (sx || 1), r * (sy || 1), r * (sz || 1)); },
      ico(k, c, r, x, y, z, sy, ry) { B.raw(k, c, G.ico, x, y, z, 0, ry || 0, 0, r, r * (sy || 1), r); },
      to(k, c, R, r, x, y, z, axis) {
        const g = geo(`to${R.toFixed(3)}_${r.toFixed(3)}`, () => new T.TorusGeometry(R, r, 8, 28));
        B.raw(k, c, g, x, y, z, axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0);
      },
      cap(k, c, r, len, x, y, z) { B.raw(k, c, geo(`cap${r.toFixed(3)}_${len.toFixed(3)}`, () => new T.CapsuleGeometry(r, len, 8, 20)), x, y + len / 2 + r, z); },
      pipe(k, c, r, pts, flange) {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length(); d.normalize(); q.setFromUnitVectors(UP, d);
          m4.compose(v.set(ox + (a[0] + b[0]) / 2, oy + (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, sc.set(r, len, r)); push(k, c, G.cyl8, m4);
          if (i > 0) B.sp(k, c, r * 1.08, a[0], a[1], a[2]);
          if (flange !== false && (i === 0 || i === pts.length - 2)) {
            const p = i === 0 ? a : b, o2 = i === 0 ? 0.06 : -0.06;
            m4.compose(v.set(ox + p[0] + d.x * o2, oy + p[1] + d.y * o2, p[2] + d.z * o2), q, sc.set(r * 1.55, 0.07, r * 1.55)); push(k, '#4a4f55', G.cyl, m4);
          }
        }
      },
      lampAt(x, y, rad, k, tint, gate) { if (room) room.pools.push({ x: ART.x(ox + x), y: ART.y(oy + y), rad: rad / S, k: k === undefined ? 0.8 : k * 1.25, tint, gate }); },
      buckets
    };
    return B;
  }

  /* signs: small stencilled plates sharing one texture */
  function makeSigns(B) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const c = cv.getContext('2d'); let n = 0; const CW = 256, CH = 64, list = [];
    // the game's own stencil face; a sign painted before the font arrived is painted again once it has
    const FACE = '"Big Shoulders Stencil","Barlow Semi Condensed","Arial Narrow",sans-serif', painted = []; let tex = null;
    const paint = (text, cx0, cy0, o) => {
      c.fillStyle = o.bg || '#1c1a18'; c.fillRect(cx0, cy0, CW, CH);
      if (o.stripe) { c.fillStyle = o.stripe; c.fillRect(cx0, cy0 + CH - 9, CW, 9); c.fillRect(cx0, cy0, CW, 5); }
      c.fillStyle = o.fg || '#e8dcc0'; c.textAlign = 'center'; c.textBaseline = 'middle';
      let size = o.size || 40; c.font = `800 ${size}px ${FACE}`;
      while (c.measureText(text).width > CW - 20 && size > 12) { size -= 2; c.font = `800 ${size}px ${FACE}`; }
      c.fillText(text, cx0 + CW / 2, cy0 + CH / 2 + 2);
    };
    if (document.fonts && document.fonts.load) document.fonts.load('800 40px "Big Shoulders Stencil"').then(() => { for (const p of painted) paint(...p); if (tex) tex.needsUpdate = true; }).catch(() => {});
    B.sign = (text, w, x, y, z, o) => {
      o = o || {};
      const cx0 = (n % 4) * CW, cy0 = Math.floor(n / 4) * CH; n++;
      paint(text, cx0, cy0, o); painted.push([text, cx0, cy0, o]);
      const g = new T.PlaneGeometry(w, w / 4).toNonIndexed(), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx0 + uv.getX(i) * CW) / 1024, 1 - (cy0 + (1 - uv.getY(i)) * CH) / 1024);
      g.rotateY(o.ry || 0); g.translate(B.wx(x), B.wy(y), z);
      list.push(g);
    };
    B.finishSigns = () => {
      if (!list.length) return null;
      tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
      const mesh = new T.Mesh(mergeGeometries(list), lit(new T.MeshStandardMaterial({ map: tex, roughness: 0.7 })));
      mesh.receiveShadow = true; return mesh;
    };
  }

  /* ---------- people: jointed figures, one instanced mesh per body part ---------- */
  const P = { n: 0 };
  const HAIRS = ['short', 'crop', 'bun', 'long', 'curl', 'mop', 'braids', 'bald'];
  function makePeople(count) {
    const K = window.Chars3D.stageParts(), d = K.d;
    const inst = (g, m, shadow) => { const x = new T.InstancedMesh(g, m, count); x.frustumCulled = false; x.castShadow = shadow !== false; x.receiveShadow = shadow !== false; x.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(x); return x; };
    P.n = count; P.d = d;
    const part = (name, g, m) => { P[name] = inst(g, m || MAT.person); };
    part('torso', K.torso); part('pelvis', K.pelvis); part('collar', K.collar); part('band', K.band, MAT.shiny); part('neck', K.neck, MAT.skin);
    for (const n of ['L', 'R']) { part('thigh' + n, K.thigh); part('shin' + n, K.shin); part('boot' + n, K.boot, MAT.shiny); part('upper' + n, K.upper); part('fore' + n, K.fore); part('hand' + n, K.hand, MAT.skin); }
    part('head', K.head, MAT.skin); part('face', K.face, MAT.face); part('beard', K.beard, MAT.hair); part('cap', K.cap);
    for (const h of HAIRS) part('hair_' + h, K.hair[h], MAT.hair);
    part('blanket', new RoundedBoxGeometry(0.6, 1.0, 0.24, 2, 0.09));
    part('stool', new T.CylinderGeometry(0.17, 0.2, 0.34, 10));
    const blob = new T.CircleGeometry(0.34, 16); blob.rotateX(-Math.PI / 2);
    P.blob = inst(blob, new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }), false);
    P.mark = inst(new T.OctahedronGeometry(0.11), new T.MeshBasicMaterial({ color: 0xffffff }), false);
    P.mark.material.color.setScalar(1.6);
  }
  const Rm = { m: null }, PL = {};
  function put(mesh, i, x, y, z, rx, ry, rz, sx, sy, sz) {
    PL.l.compose(PL.p.set(x, y, z), PL.q.setFromEuler(PL.e.set(rx || 0, ry || 0, rz || 0)), PL.s.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
    PL.m.multiplyMatrices(Rm.m, PL.l); mesh.setMatrixAt(i, PL.m);
  }
  const hide = (mesh, i) => { PL.m.makeScale(0, 0, 0); mesh.setMatrixAt(i, PL.m); };
  /* a joint: parent matrix, moved to (x,y,z), then turned */
  function joint(out, parent, x, y, z, rx, rz) {
    PL.l.compose(PL.p.set(x, y, z), PL.q.setFromEuler(PL.e.set(rx || 0, 0, rz || 0)), PL.s.set(1, 1, 1));
    return out.multiplyMatrices(parent, PL.l);
  }
  /* the whole body from the current root (Rm.m); q holds the joint angles */
  function body(i, q) {
    const d = P.d, J = PL.j, at = (mesh, m) => mesh.setMatrixAt(i, m);
    joint(J.hips, Rm.m, 0, d.hip, 0);
    joint(J.chest, J.hips, 0, 0, 0, q.chest);
    at(P.torso, J.chest);
    at(P.pelvis, joint(J.t, J.hips, 0, -0.01, 0));
    at(P.band, joint(J.t, J.chest, 0, 0.06, 0));
    at(P.collar, joint(J.t, J.chest, 0, d.neckY - 0.035, 0));
    at(P.neck, joint(J.t, J.chest, 0, d.neckY, -0.004));
    joint(J.head, J.chest, 0, d.headY, 0.008, q.head);
    at(P.head, J.head); at(P.face, J.head);
    for (const h of HAIRS) if (h === q.look.style) at(P['hair_' + h], J.head); else hide(P['hair_' + h], i);
    if (q.look.beard) at(P.beard, J.head); else hide(P.beard, i);
    if (q.look.cap) at(P.cap, J.head); else hide(P.cap, i);
    for (const [n, sx] of [['L', -1], ['R', 1]]) {
      joint(J.a, J.chest, sx * d.shoulderX, d.shoulderY, 0, q['arm' + n], sx * (n === 'R' ? q.armZ : 0.1));
      at(P['upper' + n], J.a);
      joint(J.b, J.a, 0, -d.upper, 0, q['elbow' + n]); at(P['fore' + n], J.b);
      at(P['hand' + n], joint(J.t, J.b, 0, -d.fore, 0));
      joint(J.a, J.hips, sx * d.hipX, -0.04, 0, q['leg' + n]); at(P['thigh' + n], J.a);
      joint(J.b, J.a, 0, -d.thigh, 0, q['knee' + n]); at(P['shin' + n], J.b);
      at(P['boot' + n], joint(J.t, J.b, 0, -d.shin + 0.035, 0));
    }
  }
  const PARTS = ['torso', 'pelvis', 'collar', 'band', 'neck', 'head', 'face', 'beard', 'cap', 'blanket', 'thighL', 'thighR', 'shinL', 'shinR', 'bootL', 'bootR', 'upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR'];
  /* a real character where one is loaded, otherwise the drawn parts */
  function figure(i, q, sink) {
    if (!PL.real || !window.Crowd.set(i, Rm.m, q, sink)) return body(i, q);
    for (const k of PARTS) if (k !== 'blanket') hide(P[k], i);
    for (const h of HAIRS) hide(P['hair_' + h], i);
  }
  const BLANKETS = ['#8a4a3c', '#3f6a78', '#7a6a3a', '#5a4a78', '#3f7058', '#8a6a4a'];
  const STYLES = ['short', 'crop', 'bun', 'long', 'curl', 'mop', 'short', 'braids', 'bald', 'crop'];
  function lookFor(a) {
    const f = a.role === 'tech' && A.FACES[a.id];
    if (f) return f;
    const style = STYLES[Math.floor(hash(a.n * 4.7 + 2) * STYLES.length)];
    const man = style === 'crop' || style === 'bald' || style === 'mop';
    const kid = a.child ? A.KIDS[a.idx % A.KIDS.length] : null;
    const avatar = kid ? kid[0] : A.EXTRAS[(a.role === 'hand' ? a.idx : Data.V.hands + a.idx - 6) % A.EXTRAS.length];
    return { avatar, shade: kid && kid[1], skin: a.skin, hair: a.hair, style, beard: man && !a.child && hash(a.n * 8.9) > 0.6 ? a.hair : null, cap: hash(a.n * 6.3) > 0.9 ? '#6a5a44' : null };
  }
  function colourPeople(agents) {
    const c = new T.Color(), set = (m, i, hex) => m.setColorAt(i, c.set(hex));
    agents.forEach((a, i) => {
      if (i >= P.n) return;
      const L = a._look = lookFor(a), legs = a._legs = a.role === 'tech' ? '#2a3140' : ['#2f3540', '#3a3430', '#40392c', '#2c3a3a'][a.n % 4];
      for (const k of ['torso', 'upperL', 'upperR', 'foreL', 'foreR']) set(P[k], i, a.body);
      for (const k of ['pelvis', 'thighL', 'thighR', 'shinL', 'shinR']) set(P[k], i, legs);
      for (const k of ['handL', 'handR', 'head', 'neck']) set(P[k], i, L.skin);
      set(P.collar, i, c.set(a.body).multiplyScalar(0.6).getStyle());
      set(P.band, i, a.role === 'tech' ? '#e8e2c8' : '#241a12');
      set(P.bootL, i, '#1a130e'); set(P.bootR, i, '#1a130e'); set(P.face, i, '#ffffff');
      for (const h of HAIRS) set(P['hair_' + h], i, h === 'bald' || L.style !== 'scarf' ? L.hair : '#a8402f');
      set(P.beard, i, L.beard || L.hair); set(P.cap, i, L.cap || '#6a5a44');
      set(P.blanket, i, BLANKETS[a.n % BLANKETS.length]); set(P.stool, i, '#5a4632');
      set(P.mark, i, a.role === 'tech' ? A.SKILL_COLOR[a.skill] : '#000000');
    });
    for (const k in P) if (P[k] && P[k].instanceColor) P[k].instanceColor.needsUpdate = true;
  }
  function agentZ(a, st) {
    if (a.act === 'sleep') return a.role === 'tech' && a.hurt ? -4.7 : a.n >= 42 ? -3.5 : -4.8;
    if (a.act === 'climb') return -1.72;
    if (!a.moving) {
      if (a.act === 'work') return -3.15 - hash(a.n * 1.7) * 0.5;
      if (a.act === 'sit' && a.room === 'mess') return -3.3;
    }
    return st.lane;
  }
  let lastAgents = null;
  const Q = {};
  function updatePeople(w, dt) {
    const agents = w.agents, t = w.t;
    const real = window.Crowd.ready();
    const cast = real ? Object.keys(window.Assets.people).length : 0;          // recast while characters are still arriving
    if (agents !== lastAgents || agents.length !== (lastAgents && lastAgents.len) || real !== PL.real || cast !== PL.cast) {
      PL.cast = cast;
      colourPeople(agents); lastAgents = agents; agents.len = agents.length; PL.real = real;
      if (real) agents.forEach((a, i) => { if (i < P.n) window.Crowd.assign(i, a._look, a.body, a._legs); });
    }
    const dragId = w.drag && w.drag.agent.id;
    for (let i = 0; i < P.n; i++) {
      const a = agents[i];
      if (!a) { for (const k in P) if (P[k] && P[k].isInstancedMesh) hide(P[k], i); window.Crowd.hide(i); continue; }
      const st = a._3 || (a._3 = { lane: a.role === 'tech' ? -0.75 - hash(a.n * 9.1) * 1.0 : -0.9 - hash(a.n * 3.3) * 1.8, z: null, yaw: 0, idle: (hash(a.n * 5.5) - 0.5) * 1.3 });
      let wx = X(a.x), wy = Y(a.y), act = a.act, moving = a.moving;
      const dragged = dragId === a.id;
      if (dragged) { wx = X(w.drag.x); wy = Y(w.drag.y) - 0.9; act = 'walk'; moving = true; }
      const nearShaft = Math.abs(a.x - A.SHAFT) < 14 && act !== 'sleep';
      const zt = dragged ? -0.4 : nearShaft ? -1.72 : agentZ(a, st);
      // onto the ladder line while still walking up to the shaft; on the ladder itself, always on it (at a high game speed
      // the walk in is too short for a slow glide, and people were seen rising beside the ladder)
      const pull = dt * (nearShaft ? 8 : 2.6);
      st.z = st.z === null || (act === 'climb' && !dragged) ? zt : st.z + clamp(zt - st.z, -pull, pull);
      const k = a.child ? 0.72 : 1, ph = t * 8 + a.n * 1.7;
      Q.look = a._look || (a._look = lookFor(a));
      Q.chest = 0; Q.head = 0; Q.legL = Q.legR = 0; Q.kneeL = Q.kneeR = 0.03; Q.armL = Q.armR = 0; Q.elbowL = Q.elbowR = -0.18; Q.armZ = 0.1;
      let yawT = st.idle, drop = 0;
      const sw = moving ? Math.sin(ph) : 0;
      if (act === 'sleep') {
        const bed = a.hurt ? 0.47 : 0.5;
        Rm.m.set(0, k, 0, wx - 0.82 * k, 0, 0, k, wy + bed + 0.13, k, 0, 0, st.z, 0, 0, 0, 1);       // lying: head to the right, face up
        figure(i, Q, 0);
        hide(P.stool, i); hide(P.blob, i); hide(P.mark, i);
        put(P.blanket, i, 0, 0.52, 0.05);
        continue;
      }
      if (moving) {
        yawT = a.face > 0 ? 1.35 : -1.35;
        Q.legL = sw * 0.62; Q.legR = -sw * 0.62; Q.kneeL = Math.max(0, -Math.cos(ph)) * 1.05 + 0.06; Q.kneeR = Math.max(0, Math.cos(ph)) * 1.05 + 0.06;
        Q.armL = -sw * 0.52; Q.armR = sw * 0.52; Q.elbowL = -0.3 - Math.max(0, sw) * 0.45; Q.elbowR = -0.3 - Math.max(0, -sw) * 0.45; Q.chest = 0.07;
      } else if (act === 'work') {
        yawT = Math.PI + (hash(a.n) - 0.5) * 0.7; Q.armL = -0.75 + Math.sin(ph) * 0.2; Q.armR = -0.65 - Math.sin(ph + 1) * 0.28; Q.elbowL = -0.9 - Math.sin(ph) * 0.3; Q.elbowR = -0.85 + Math.sin(ph + 1) * 0.35; Q.chest = 0.17; Q.head = 0.18;
      } else if (act === 'sit') {
        drop = 0.32; Q.legL = Q.legR = -1.5; Q.kneeL = Q.kneeR = 1.5; Q.armL = Q.armR = -0.38; Q.elbowL = Q.elbowR = -0.9; yawT = st.idle * 0.7;
      } else if (act === 'slump') {
        drop = 0.34; Q.legL = -1.55; Q.legR = -1.4; Q.kneeL = 1.35; Q.kneeR = 1.6; Q.chest = 0.5; Q.head = 0.42; Q.armL = Q.armR = -0.85; Q.elbowL = Q.elbowR = -0.85; yawT = st.idle * 0.5;
      } else if (act === 'argue') {
        yawT = (X(A.byId.council.x + A.byId.council.w / 2) > wx ? 1 : -1) * 1.0; Q.armR = -1.7 + Math.sin(ph * 0.9) * 0.55; Q.elbowR = -0.9 + Math.sin(ph * 1.3) * 0.4; Q.armZ = 0.3; Q.armL = -0.2; Q.elbowL = -0.8;
      } else { Q.armL = Math.sin(t * 0.9 + a.n) * 0.04; Q.armR = -Q.armL; Q.head = Math.sin(t * 0.5 + a.n * 3) * 0.08; }
      let sway = 0, heave = 0;
      if (act === 'climb') {
        // hand over hand, a rung at a time: the pose follows the height climbed, so limbs stay with the rungs
        yawT = Math.PI;
        const turn = wy / 0.78 * Math.PI * 2, c = Math.sin(turn), up = clamp(0.5 + c * 0.8, 0, 1), other = clamp(0.5 - c * 0.8, 0, 1);
        const arm = (q, side) => { Q['arm' + side] = -1.75 - q * 1.05; Q['elbow' + side] = -1.55 + q * 1.38; };
        const leg = (q, side) => { Q['leg' + side] = -0.1 - q * 1.15; Q['knee' + side] = 0.18 + q * 1.62; };
        arm(up, 'L'); arm(other, 'R'); leg(other, 'L'); leg(up, 'R');           // right hand goes with left foot
        Q.chest = 0.1; Q.head = -0.28; Q.armZ = 0.12;
        sway = c * 0.045; heave = Math.abs(Math.cos(turn)) * 0.035;
      }
      if (a.tired && !moving) { Q.chest += 0.14; Q.head += 0.25; }
      let dy = yawT - st.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      st.yaw += dy * Math.min(1, dt * (act === 'climb' ? 20 : 9));
      const bob = moving ? Math.abs(Math.cos(ph)) * 0.035 - 0.012 : Math.sin(t * 1.6 + a.n) * 0.005;
      Rm.m.compose(PL.p.set(wx + sway, wy - drop * k + bob + heave, st.z), PL.q.setFromEuler(PL.e.set(0, st.yaw, 0)), PL.s.set(k, k, k));
      figure(i, Q, act === 'sit' || act === 'slump' ? 0.12 : 0);
      hide(P.blanket, i);
      // things that stay level with the floor
      Rm.m.makeTranslation(wx, Y(a.y), st.z);
      if (act === 'sit' && !moving) put(P.stool, i, 0, 0.17 * k, -0.02, 0, 0, 0, k, k, k); else hide(P.stool, i);
      if (act === 'climb' || dragged) hide(P.blob, i); else put(P.blob, i, 0, 0.012, 0, 0, 0, 0, k, 1, k);
      if (a.role === 'tech') put(P.mark, i, 0, 2.02 + Math.sin(t * 2.4 + a.n) * 0.05 + (dragged ? -0.9 : 0), 0, 0, t * 1.5, 0, 1, 1.5, 1); else hide(P.mark, i);
    }
    for (const k in P) if (P[k] && P[k].isInstancedMesh) P[k].instanceMatrix.needsUpdate = true;
  }

  /* ---------- particles ---------- */
  const FX = {};
  function makeParticles() {
    const mk = (n, blending) => {
      const g = new T.BufferGeometry(), o = { n, pos: new Float32Array(n * 3), col: new Float32Array(n * 4), size: new Float32Array(n), vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), kind: new Uint8Array(n), next: 0 };
      g.setAttribute('position', new T.BufferAttribute(o.pos, 3)); g.setAttribute('acol', new T.BufferAttribute(o.col, 4)); g.setAttribute('asize', new T.BufferAttribute(o.size, 1));
      const m = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending, uniforms: { uScale: { value: 500 } },
        vertexShader: 'attribute vec4 acol; attribute float asize; varying vec4 vc; uniform float uScale; void main(){ vc=acol; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=asize*uScale/-mv.z; gl_Position=projectionMatrix*mv; }',
        fragmentShader: 'varying vec4 vc; void main(){ float d=length(gl_PointCoord-0.5); float a=(1.0-smoothstep(0.1,0.5,d))*vc.a; if(a<0.004) discard; gl_FragColor=vec4(vc.rgb,a); }'
      });
      o.points = new T.Points(g, m); o.points.frustumCulled = false; scene.add(o.points); o.geo = g; return o;
    };
    FX.add = mk(1500, T.AdditiveBlending); FX.norm = mk(260, T.NormalBlending);
    FX.motes = 0;
  }
  function emit(o, kind, x, y, z, vx, vy, vz, life, size, r, g, b, a) {
    const base = o.base || 0, i = o.next < base ? base : o.next;      // the standing dust and ash are never recycled
    o.next = i + 1 >= o.n ? base : i + 1;
    o.pos[i * 3] = x; o.pos[i * 3 + 1] = y; o.pos[i * 3 + 2] = z; o.vel[i * 3] = vx; o.vel[i * 3 + 1] = vy; o.vel[i * 3 + 2] = vz;
    o.life[i] = o.max[i] = life; o.size[i] = size; o.kind[i] = kind;
    o.col[i * 4] = r; o.col[i * 4 + 1] = g; o.col[i * 4 + 2] = b; o.col[i * 4 + 3] = a;
    return i;
  }
  const rnd = () => Math.random();
  function seedStanding() {
    const o = FX.add, ids = Object.keys(rooms).filter(k => k !== 'sealed');
    for (let i = 0; i < 360; i++) {          // dust in the lamplight
      const R = rooms[ids[i % ids.length]];
      const j = emit(o, 9, R.x0 + rnd() * R.w, R.fy + rnd() * R.h, -rnd() * 5.2, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05, 1e9, 0.035 + rnd() * 0.04, 1, 0.9, 0.7, 0.0);
      o.max[j] = i % ids.length;
    }
    for (let i = 0; i < 420; i++) emit(o, 8, (rnd() - 0.5) * 120, 3 + rnd() * 26, -rnd() * 50 + 2, 0.5 + rnd() * 0.8, -0.35 - rnd() * 0.6, 0, 1e9, 0.07 + rnd() * 0.1, 0.75, 0.68, 0.64, 0.22 + rnd() * 0.3);   // ash
    o.base = o.next;
  }
  function updateParticles(w, dt) {
    const s = w.s, t = w.t, ids = Object.keys(rooms).filter(k => k !== 'sealed');
    // emitters
    for (const f of s.faults) {
      const R = rooms[A.FAULT_ROOM[f.kind]]; if (!R) continue;
      const fx = R.fx || [R.w / 2, 1.6, -4.2], x = R.x0 + fx[0], y = R.fy + fx[1], z = fx[2];
      if (f.kind === 'pump') {
        if (rnd() < dt * 30) emit(FX.add, 2, R.x0 + 1 + rnd() * (R.w - 2), R.fy + 2.4 + rnd() * 1.5, -3 - rnd() * 1.6, 0, -1, 0, 1.1, 0.07, 0.35, 0.7, 1, 0.9);
        if (rnd() < dt * 5) emit(FX.add, 1, x + (rnd() - 0.5), y, z, (rnd() - 0.5) * 0.3, 0.5, 0, 2.2, 0.5, 0.8, 0.85, 0.9, 0.12);
      } else {
        if (rnd() < dt * 3.5) for (let k = 0; k < 9; k++) emit(FX.add, 0, x, y, z, (rnd() - 0.5) * 3.4, rnd() * 3.2, (rnd() - 0.2) * 2.4, 0.5 + rnd() * 0.5, 0.06, 1, 0.8, 0.3, 1);
        if (rnd() < dt * 9) emit(FX.norm, 1, x + (rnd() - 0.5) * 0.4, y + 0.2, z, (rnd() - 0.5) * 0.25, 0.7 + rnd() * 0.4, 0.1, 2.6, 0.5, 0.07, 0.065, 0.06, 0.5);
      }
    }
    if (rooms.mess && !w.dead && rnd() < dt * 7) { const R = rooms.mess; emit(FX.add, 1, R.x0 + 2.2 + rnd() * 2.4, R.fy + 1.25, -5.1, (rnd() - 0.5) * 0.1, 0.45, 0, 2.4, 0.42, 0.9, 0.9, 0.85, 0.07); }
    if (rooms.ice && rnd() < dt * 8) { const R = rooms.ice; emit(FX.add, 1, R.x0 + 0.6 + rnd() * (R.w - 1.2), R.fy + 0.15, -1.6 - rnd() * 1.6, (rnd() - 0.5) * 0.25, 0.02, 0.12, 3.5, 0.75, 0.75, 0.9, 1, 0.05); }
    if (rooms.airlock && rnd() < dt * 3) { const R = rooms.airlock; emit(FX.add, 1, R.x0 + 3 + Math.floor(rnd() * 3) * 3, R.fy + 2.3, -3.8, (rnd() - 0.5) * 0.2, -0.5, 0, 1.6, 0.4, 0.85, 0.95, 0.95, 0.05); }
    if (!s.sinkBack && s.hands.winch > 0 && w.moving && rnd() < dt * 6) { const R = rooms.winch; emit(FX.add, 1, R.x0 + 5.4 + (rnd() - 0.5) * 1.6, R.fy + 0.4, -4, (rnd() - 0.5) * 0.4, 0.3, 0.2, 1.8, 0.5, 0.8, 0.7, 0.55, 0.06); }
    if (s.plant.stage === 'part' && w.moving && s.techs.some(q => q.job === 'plant' && !q.out && !q.resting) && rnd() < dt * 2.5) { const R = rooms.bench; for (let k = 0; k < 7; k++) emit(FX.add, 0, R.x0 + 5.2, R.fy + 1.25, -4.9, -1 - rnd() * 2.5, rnd() * 2, rnd() * 1.6, 0.4 + rnd() * 0.3, 0.05, 1, 0.75, 0.3, 1); }
    if (s.plant.stage === 'done' && !w.dead && rnd() < dt * 40) { const R = rooms.cistern; emit(FX.add, 2, R.x0 + 1.25 + rnd() * 0.1, R.fy + 5.85, -3.8 + rnd() * 0.1, 0, -1.5, 0, 0.9, 0.09, 0.5, 0.8, 1, 0.8); }
    if (s.sinkBack && !w.dead && rnd() < dt * 10) emit(FX.add, 1, X(740 + Math.floor(rnd() * 4) * 54), 5.4, -5, 0.5, 1.2, 0, 3, 1.1, 0.8, 0.8, 0.85, 0.035);
    for (const o of [FX.add, FX.norm]) {
      for (let i = 0; i < o.n; i++) {
        if (o.life[i] <= 0) continue;
        const k = o.kind[i], j = i * 3;
        if (k === 9) {                       // dust: drifts inside its room, shows only where there is light
          const R = rooms[ids[o.max[i] | 0]];
          o.pos[j] += o.vel[j] * dt; o.pos[j + 1] += (o.vel[j + 1] + Math.sin(t * 0.4 + i) * 0.02) * dt; o.pos[j + 2] += o.vel[j + 2] * dt;
          if (o.pos[j] < R.x0) o.pos[j] = R.x1; if (o.pos[j] > R.x1) o.pos[j] = R.x0;
          if (o.pos[j + 1] < R.fy) o.pos[j + 1] = R.cy; if (o.pos[j + 1] > R.cy) o.pos[j + 1] = R.fy;
          if (o.pos[j + 2] < -5.5) o.pos[j + 2] = -0.2; if (o.pos[j + 2] > -0.1) o.pos[j + 2] = -5.4;
          o.col[i * 4 + 3] = 0.22 * (R.L || 0) * (0.6 + 0.4 * Math.sin(t * 0.7 + i * 2.1));
          continue;
        }
        if (k === 8) {                       // ash: falls for ever
          o.pos[j] += (o.vel[j] + Math.sin(t * 0.5 + i) * 0.3) * dt; o.pos[j + 1] += o.vel[j + 1] * dt;
          if (o.pos[j + 1] < 3) { o.pos[j + 1] = 29; o.pos[j] = (rnd() - 0.5) * 120; } if (o.pos[j] > 60) o.pos[j] = -60;
          continue;
        }
        o.life[i] -= dt;
        const q = Math.max(0, o.life[i] / o.max[i]);
        if (k === 0) o.vel[j + 1] -= 9 * dt;                                     // sparks
        else if (k === 2) o.vel[j + 1] -= 7 * dt;                                // drips
        else { o.size[i] += dt * 0.35; o.vel[j] *= 1 - dt * 0.6; }                 // smoke, steam
        o.pos[j] += o.vel[j] * dt; o.pos[j + 1] += o.vel[j + 1] * dt; o.pos[j + 2] += o.vel[j + 2] * dt;
        if (k === 1) o.col[i * 4 + 3] *= 1 - dt * (1.2 / o.max[i]) * (q < 0.5 ? 2 : 0.4);
        else o.col[i * 4 + 3] = q;
        if (o.life[i] <= 0) { o.col[i * 4 + 3] = 0; o.size[i] = 0; }
      }
      o.geo.attributes.position.needsUpdate = true; o.geo.attributes.acol.needsUpdate = true; o.geo.attributes.asize.needsUpdate = true;
    }
  }

  /* ---------- camera ---------- */
  const VFOV = 36;
  const free = { h: 600, w: 1000, dx: 0, dy: 0 };      // the part of the window left free for the refuge, from fit()
  function fit() {
    const W = window.innerWidth, H = window.innerHeight;
    if (!W || !H) return;                          // a hidden or collapsed window: keep the last framing rather than divide by nothing
    // a view left at the whole refuge follows the new framing, however much the window changed (a closer look is kept)
    const settled = mode === 'game' && !focused && goal.dist >= homeV.dist * 0.985;
    const r = host.getBoundingClientRect();
    if (r.height) hostRect = { left: r.left, top: r.top };
    // a strip is kept free above the refuge for the lesson and the card of whoever is selected
    const lane = mode === 'game' ? (window.Mobile && window.Mobile.phone ? 14 : 52) * Math.max(1, Math.min(3, Math.min(W * 0.00078, H * 0.0014))) : 0;
    const th = Math.tan(VFOV * Math.PI / 360), hh = Math.max(200, (r.height || H * 0.8) - lane - (mode === 'game' ? api.insetB : 0));
    const pocket = !!(window.Mobile && window.Mobile.phone), wide = mode === 'game' && pocket && r.width ? r.width : W;
    const side = mode === 'game' ? api.inset + api.insetR : 0, skew = mode === 'game' ? api.inset - api.insetR + (pocket && r.width ? 2 * (r.left + r.width / 2 - W / 2) : 0) : 0;
    const distV = (pocket ? 15.6 : 16.8) / (th * hh / H), distH = (pocket ? 32.3 : 33.0) / (th * Math.max(160, wide - side) / H);
    homeV.dist = Math.max(distV, distH); homeV.yaw = 0; homeV.pitch = 0.15;
    // centre the refuge in the part of the window the bars leave free
    const centre = (r.top + lane + hh / 2 - H / 2) / H;          // + means the free area sits lower than the window centre
    // When the window is too narrow for the refuge's shape (a 4:3 window with the lesson open), the height left over
    // went half above and half below: a band of bare soil under the floor. It goes mostly above instead, where the
    // surface, the headframe and the sky make a picture, and the refuge sits down on the bars.
    const spare = mode === 'game' && distH > distV ? hh * (1 - distV / distH) : 0;
    homeV.ty = -13.0 + (centre + 0.36 * spare / H) * 2 * th * homeV.dist;
    // the sideways shift is worked out at the top of the refuge's front wall (y 0, z 0), its widest outline as seen from
    // above, which is nearer the camera than the point it looks at (z -3): worked out there, the refuge sat off to one side
    const near = homeV.dist - 3 * Math.cos(homeV.pitch) + homeV.ty * Math.sin(homeV.pitch);
    homeV.tx = -skew * th * near / H;
    free.h = hh; free.w = Math.max(160, wide - side); free.dx = skew / 2; free.dy = centre * H;
    if (settled) { Object.assign(goal, homeV); if (fly) Object.assign(fly.to, homeV); }
  }
  function home(instant) { fit(); Object.assign(goal, homeV); focused = null; fly = null; if (instant) Object.assign(cam, homeV); }
  function focus(id) {
    const R = rooms[id]; if (!R) return home();
    if (focused === id) return home();
    fit(); focused = id; fly = null;
    const th = Math.tan(VFOV * Math.PI / 360), H = window.innerHeight || 1;
    // the camera aims 3 m into the rock (z = -3), so the open face of the room is 3 m nearer than `dist`: without that the
    // room came out half as large again as meant, its walls and name sign off the sides of the window.
    // The room is fitted into, and centred in, the part of the window the lesson, the lists and the bars leave free:
    // centred on the whole window it sat half under the lesson panel
    goal.dist = clamp(Math.max((R.h / 2 + 1.2) / (th * free.h / H), (R.w / 2 + 1.0) / (th * free.w / H)) + 3, 7, homeV.dist);
    const perPx = 2 * th * (goal.dist - 3) / H;
    // and, looking down at 0.2, what sits mid-screen on that face is 3 tan(0.2) m above the aim: aim that much lower
    goal.tx = (R.x0 + R.x1) / 2 - free.dx * perPx; goal.ty = (R.fy + R.cy) / 2 - 3 * Math.tan(0.2) + free.dy * perPx; goal.yaw = 0; goal.pitch = 0.2;
  }
  function limit() {
    goal.dist = clamp(goal.dist, 6.5, homeV.dist * 1.08);
    const k = 1 - goal.dist / (homeV.dist * 1.08);
    goal.tx = clamp(goal.tx, homeV.tx - 32 * k - 0.01, homeV.tx + 32 * k + 0.01); goal.ty = clamp(goal.ty, homeV.ty - 17 * k, homeV.ty + 17 * k);
  }
  function pan(dx, dy) {
    const perPx = 2 * Math.tan(VFOV * Math.PI / 360) * cam.dist / window.innerHeight;
    goal.tx -= dx * perPx; goal.ty += dy * perPx; fly = null; focused = null; limit();
  }
  function zoom(delta, cx, cy) {
    const before = pick(cx, cy), old = goal.dist;
    goal.dist = clamp(goal.dist * Math.exp(delta * 0.0016), 6.5, homeV.dist * 1.08);
    goal.pitch = homeV.pitch + 0.07 * (1 - goal.dist / homeV.dist);
    const k = 1 - goal.dist / old;
    if (before) { goal.tx += (before.X - goal.tx) * k; goal.ty += (before.Y - goal.ty) * k; }
    fly = null; focused = null; limit();
    if (goal.dist >= homeV.dist * 0.985) { goal.tx = homeV.tx; goal.ty = homeV.ty; }
  }
  const ease = q => q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
  function enter() {            // the descent at the start of a run
    mode = 'game'; fit(); focused = null;
    Object.assign(goal, homeV);
    fly = { t: 0, dur: 3.8, from: { tx: -20, ty: 4.2, dist: 15, yaw: -0.5, pitch: 0.06 }, to: Object.assign({}, homeV) };
    Object.assign(cam, fly.from);
  }
  function updateCamera(dt, t) {
    if (mode === 'title') {
      if (frameNo % 15 === 0) fit();               // it measures the page, which forces a layout: not every frame
      cam.dist = homeV.dist * 0.8; cam.yaw = 0.36 + Math.sin(t * 0.11) * 0.2; cam.pitch = 0.16 + Math.sin(t * 0.07) * 0.03;
      cam.tx = 4 + Math.sin(t * 0.05) * 3; cam.ty = -10.5;
    } else if (fly) {
      fly.t += dt; const q = ease(Math.min(1, fly.t / fly.dur));
      for (const k in fly.to) cam[k] = fly.from[k] + (fly.to[k] - fly.from[k]) * q;
      if (fly.t >= fly.dur) fly = null;
    } else {
      const k = 1 - Math.exp(-dt * 7);
      for (const key in goal) cam[key] += (goal[key] - cam[key]) * k;
    }
    // one bad value would otherwise stay in the easing for good
    for (const key in cam) if (!Number.isFinite(cam[key])) { Object.assign(cam, homeV); Object.assign(goal, homeV); fly = null; break; }
    par.x += (mouse.x - par.x) * Math.min(1, dt * 3); par.y += (mouse.y - par.y) * Math.min(1, dt * 3);
    const yaw = cam.yaw + (mode === 'title' ? par.x * 0.04 : par.x * 0.035), pitch = cam.pitch - par.y * 0.022;
    const cp = Math.cos(pitch);
    camera.position.set(cam.tx + cam.dist * Math.sin(yaw) * cp, cam.ty + cam.dist * Math.sin(pitch), -3 + cam.dist * Math.cos(yaw) * cp);
    camera.near = Math.max(0.5, cam.dist * 0.06); camera.far = cam.dist + 420;
    camera.lookAt(cam.tx, cam.ty, -3);
    const W = window.innerWidth, H = window.innerHeight;
    if (mode === 'title') camera.setViewOffset(W, H, -W * 0.2, -H * 0.03, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    scene.fog.near = cam.dist + 4; scene.fog.far = cam.dist + 150;
  }
  const ray = {}, ndc = {};
  function pick(cx, cy) {      // where the pointer meets the cut face of the rock
    ndc.v.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    ray.r.setFromCamera(ndc.v, camera);
    const o = ray.r.ray.origin, d = ray.r.ray.direction;
    if (Math.abs(d.z) < 1e-5) return null;
    const k = -o.z / d.z;
    return { X: o.x + d.x * k, Y: o.y + d.y * k };
  }
  function toWorld(e) { const p = pick(e.clientX, e.clientY); return p ? { x: ART.x(p.X), y: ART.y(p.Y) } : { x: -9999, y: -9999 }; }
  function project(x, y, z, out) {
    ray.p.set(x, y, z).project(camera);
    out.x = (ray.p.x * 0.5 + 0.5) * window.innerWidth; out.y = (-ray.p.y * 0.5 + 0.5) * window.innerHeight; out.z = ray.p.z;
    return out;
  }
  const pxPerM = () => window.innerHeight / (2 * Math.tan(VFOV * Math.PI / 360) * cam.dist);
  function agentAt(e, agents) {
    let best = null, bd = 1e9; const o = {}, m = pxPerM();
    for (const a of agents) {
      if (!a._3 || a._3.z === null) continue;
      const lying = a.act === 'sleep';
      project(X(a.x), Y(a.y) + (lying ? 0.65 : 0.85), a._3.z, o);
      const dx = Math.abs(e.clientX - o.x), dy = Math.abs(e.clientY - o.y);
      const rx = Math.max(9, m * (lying ? 0.9 : 0.38)), ry = Math.max(13, m * (lying ? 0.4 : 0.95));
      if (dx > rx || dy > ry) continue;
      const q = Math.hypot(dx, dy) - (a.role === 'tech' ? 12 : 0);
      if (q < bd) { bd = q; best = a; }
    }
    return best;
  }

  /* ---------- floating tags over the scene ---------- */
  const OV = { tags: {}, faults: {}, bubbles: [] };
  const HAND_ROOM = { winch: 'winch', farm: 'grow', shop: 'bench', care: 'care' };
  const ROOM_HAND = { winch: 'winch', grow: 'farm', bench: 'shop', care: 'care' };
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function makeOverlay() {
    tags = el('div'); tags.id = 'tags';
    host.insertBefore(tags, host.querySelector('#toasts'));
    for (const r of A.ROOMS) {
      const t = el('div', 'tag', `<span class="nm">${r.name}</span><span class="pl"></span>`);
      const key = ROOM_HAND[r.id];
      if (key) {
        const st = el('span', 'step', '<button data-d="-1" aria-label="Fewer hands">&minus;</button><b></b><button data-d="1" aria-label="More hands">+</button>');
        st.addEventListener('click', e => { const b = e.target.closest('button'); if (b && hooks.hand) hooks.hand(key, Number(b.dataset.d)); });
        st.addEventListener('pointerdown', e => e.stopPropagation());
        st.dataset.key = key; st.classList.add('stepper');
        t.append(st); t.step = st.querySelector('b');
      }
      t.dataset.room = r.id; tags.append(t); OV.tags[r.id] = t;
    }
    for (const kind of Object.keys(A.FAULT_ROOM)) {
      const b = el('button', 'faultbadge', '!'); b.hidden = true;
      b.addEventListener('click', () => hooks.fault && hooks.fault(kind));
      tags.append(b); OV.faults[kind] = b;
    }
    OV.target = el('div', 'targettag'); OV.target.hidden = true; tags.append(OV.target);
    OV.name = el('div', 'nametag'); OV.name.hidden = true; tags.append(OV.name);
    OV.cool = el('div', 'tag soft', '<span class="nm">coolers stowed</span>'); tags.append(OV.cool);
    for (let i = 0; i < 10; i++) { const b = el('div', 'bubble'); b.hidden = true; tags.append(b); OV.bubbles.push(b); }
  }
  const place = (e, x, y) => { e.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; };
  function plates(s) {
    const V = Data.V, out = {}, add = (room, label, frac, col) => (out[room] || (out[room] = [])).push([label, clamp(frac, 0, 1), col]);
    if (!s.restarted) add('reactor', 'inspection', s.progress.inspect / V.work.inspect[1], '#f0c14c');
    if (!s.sinkBack) add('winch', 'coolers', Math.min(0.95, s.progress.coolers / V.work.coolers[1]), '#4fc4a0');
    const p = s.plant;
    if (p.stage !== 'done') { const key = { unknown: 'diagnose', part: 'part', fit: 'fit' }[p.stage]; add(p.stage === 'part' ? 'bench' : 'pump', { unknown: 'find fault', part: 'new wheel', fit: 'fit wheel' }[p.stage], Math.min(0.97, p.done / V.work[key][1]), '#4aa3df'); }
    if (!s.gridDone && s.progress.grid > 0) add('grid', 'grid repair', s.progress.grid / V.work.grid[1], '#f0c14c');
    if (s.bay < 1 && s.progress.bay > 0) add('grow', 'bay repair', s.progress.bay / V.work.bay[1], '#6fd05a');
    for (const k of Object.keys(s.teach)) if (s.teach[k] > 0 && !s.newHolders.includes(k)) add('school', 'apprentice: ' + k, s.teach[k] / V.work.teach[1], A.SKILL_COLOR[k]);
    return out;
  }
  /* A room's name may be longer than the room is wide at this size (RECOVERY ran into CISTERN, ICE STORE into
     IL NOCCIOLO): it is narrowed to fit, like stencilled lettering squeezed onto a short door, never under 62%. */
  const ruler = document.createElement('canvas').getContext('2d'), edge = {};
  function fitName(t, id, left) {
    const nm = t.firstChild, R = rooms[id];
    const key = tags.className + '|' + t.classList.contains('alarm') + '|' + document.documentElement.className;
    if (t.fitKey !== key) {
      t.fitKey = key;
      const cs = getComputedStyle(nm), text = nm.textContent.toUpperCase();
      ruler.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      t.natural = ruler.measureText(text).width + (parseFloat(cs.letterSpacing) || 0) * text.length + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    }
    project(R.x1 - 0.12, R.cy - 0.2, 0, edge);
    const room = edge.x - left, k = room > 4 && t.natural > 0 ? Math.min(1, room / t.natural) : 1;
    const squeeze = k > 0.985 ? '' : `scaleX(${Math.max(0.62, k).toFixed(3)})`;
    if (t.squeeze !== squeeze) { t.squeeze = squeeze; nm.style.transform = squeeze; nm.style.transformOrigin = squeeze ? '0 50%' : ''; }
  }
  function updateOverlay(w) {
    const s = w.s, hr = hostRect, o = {}, pl = plates(s), m = pxPerM();
    // during the descent the camera comes down at a slant from the surface, and the flat signs, pinned to the open face,
    // hung out in the sky and the rock beside it: they come up only as the refuge settles into place
    const arrive = fly ? clamp((fly.t / fly.dur - 0.78) / 0.22, 0, 1) : 1;
    if (tags.arrive !== arrive) { tags.arrive = arrive; tags.style.opacity = arrive < 1 ? arrive.toFixed(3) : ''; tags.style.visibility = arrive > 0 ? '' : 'hidden'; }
    tags.classList.toggle('far', m < 17);
    const uu = Math.max(1, Math.min(3, Math.min(innerWidth * 0.00078, innerHeight * 0.0014)));
    tags.classList.toggle('tiny', m < 12 * uu);                          // a narrow window: smaller signs, so they do not run into each other
    tags.classList.toggle('cramp', m < 10.6 * uu);                       // smaller still (a 720 x 420 window with the lesson open): rooms barely two lines high
    for (const r of A.ROOMS) {
      const R = rooms[r.id], t = OV.tags[r.id];
      project(R.x0 + 0.25, R.cy - 0.2, 0, o);
      place(t, o.x - hr.left, o.y - hr.top);
      fitName(t, r.id, o.x);
      const list = pl[r.id] || [], sig = list.map(q => q[0] + Math.round(q[1] * 40)).join('|');
      if (t.sig !== sig) { t.sig = sig; t.querySelector('.pl').innerHTML = list.map(q => `<i><em>${q[0]}</em><u><u style="width:${Math.round(q[1] * 100)}%;background:${q[2]}"></u></u></i>`).join(''); }
      if (t.step) {
        // while some are away on other business, show how many of those posted are really there
        const key = ROOM_HAND[r.id], n = s.hands[key], at = window.People.crews(s)[key], v = at < n ? `${at}/${n}` : String(n);
        if (t.step.textContent !== v) t.step.textContent = v;
        t.lastChild.dataset.tip = at < n ? `${at} of the ${n} posted here are working; the rest are away` : `${n} of the other adults working here (not technicians)`;
      }
      t.classList.toggle('hot', w.hover === r.id);
      t.classList.toggle('alarm', !!R.fault);
    }
    for (const kind in OV.faults) {
      const b = OV.faults[kind], f = s.faults.find(q => q.kind === kind);
      b.hidden = !f; if (!f) continue;
      const R = rooms[A.FAULT_ROOM[kind]];
      project(R.x1 - 0.7, R.cy - 1.0, 0, o); place(b, o.x - hr.left, o.y - hr.top);
      b.dataset.tip = `Fault: ${Data.TEXT.faults[kind]}\nAbout ${Math.ceil(f.left)} technician-days (${Data.TEXT.skills[Data.V.faultSkill[kind]]} is fastest).\n${window.Mobile && window.Mobile.touch ? 'Tap' : 'Click'} to send the best one.`;
    }
    const label = w.targets && w.hover && w.targets[w.hover];
    OV.target.hidden = !label;
    if (label) { const R = rooms[w.hover]; if (OV.target.textContent !== label) OV.target.textContent = label; project((R.x0 + R.x1) / 2, R.fy + 0.55, 0, o); place(OV.target, o.x - hr.left, o.y - hr.top); }
    const sel = w.selected && w.agents.find(a => a.id === w.selected);
    OV.name.hidden = !sel || !sel._3;
    if (sel && sel._3) { if (OV.name.textContent !== sel.name) OV.name.textContent = sel.name; project(X(sel.x), Y(sel.y) + 2.35, sel._3.z, o); place(OV.name, o.x - hr.left, o.y - hr.top); }
    OV.cool.hidden = s.sinkBack;
    if (!s.sinkBack) { project(X(825), 5.0, -5, o); place(OV.cool, o.x - hr.left, o.y - hr.top); }
    let bi = 0;
    for (const a of w.agents) {
      if (!a.bubble || !a._3 || bi >= OV.bubbles.length || a.act === 'sleep') continue;
      const b = OV.bubbles[bi++]; b.hidden = false; if (b.textContent !== a.bubble) b.textContent = a.bubble; b.classList.toggle('bad', a.bubble === '!');
      project(X(a.x), Y(a.y) + 1.95, a._3.z, o); place(b, o.x - hr.left, o.y - hr.top);
    }
    for (; bi < OV.bubbles.length; bi++) OV.bubbles[bi].hidden = true;
  }

  /* room outlines, selection ring */
  const RING = {};
  function makeRings() {
    for (const id in rooms) {
      if (id === 'shaft' || id === 'sealed') continue;
      const R = rooms[id], sh = new T.Shape(), hole = new T.Path(), t = 0.09;
      const rr = (p, x, y, w, h, r) => { p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); };
      rr(sh, R.x0 - t, R.fy - t, R.w + 2 * t, R.h + 2 * t, 0.2); rr(hole, R.x0 + t, R.fy + t, R.w - 2 * t, R.h - 2 * t, 0.12); sh.holes.push(hole);
      const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending });
      const ring = new T.Mesh(new T.ShapeGeometry(sh), mat); ring.position.z = 0.16; ring.renderOrder = 5; ring.visible = false;
      const fill = new T.Mesh(new T.PlaneGeometry(R.w, R.h), new T.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
      fill.position.set((R.x0 + R.x1) / 2, (R.fy + R.cy) / 2, 0.1); fill.renderOrder = 4; fill.visible = false;
      scene.add(ring, fill); RING[id] = { ring, fill };
    }
    const mk = (R, r, col) => { const m = new T.Mesh(new T.TorusGeometry(R, r, 8, 40), new T.MeshBasicMaterial({ color: col, transparent: true, depthTest: false })); m.rotation.x = Math.PI / 2; m.renderOrder = 6; m.visible = false; scene.add(m); return m; };
    RING.sel = mk(0.5, 0.035, 0xfff2c2); RING.sel.material.color.setScalar(1.5);
    RING.pulse = mk(0.75, 0.05, 0xffd65a); RING.pulse.material.color.multiplyScalar(1.8);
  }
  function updateRings(w) {
    const t = w.t, q = 0.5 + 0.5 * Math.sin(t * 5);
    for (const id in RING) {
      const o = RING[id]; if (!o.ring) continue;
      const R = rooms[id], target = w.targets && w.targets[id];
      let a = 0, col = 0xfff0d8, fill = 0;
      if (R.fault) { a = 0.55 + 0.45 * Math.sin(t * 6); col = 0xff4630; }
      if (w.selected && target) { a = Math.max(a, 0.22); if (!R.fault) col = 0xffdc82; }
      if (w.hover === id) { if (target) { a = 1; col = 0xffdc82; fill = 0.1; } else if (!R.fault) { a = 0.6; } else a = 1; }
      if (w.pulse && w.pulse.room === id) { a = 0.55 + q * 0.45; col = 0xffd65a; fill = 0.05 + q * 0.06; }
      o.ring.visible = a > 0.01; o.ring.material.opacity = a; o.ring.material.color.setHex(col);
      o.fill.visible = fill > 0; o.fill.material.opacity = fill;
    }
    const sel = w.selected && w.agents.find(a => a.id === w.selected);
    RING.sel.visible = !!(sel && sel._3 && sel.act !== 'sleep' && sel.act !== 'climb');
    if (RING.sel.visible) { RING.sel.position.set(X(sel.x), Y(sel.y) + 0.04, sel._3.z); const k = 1 + 0.06 * Math.sin(t * 6); RING.sel.scale.set(k, k, 1); }
    const pa = w.pulse && w.pulse.agent && w.agents.find(a => a.id === w.pulse.agent);
    RING.pulse.visible = !!(pa && pa._3 && !w.selected);
    if (RING.pulse.visible) { RING.pulse.position.set(X(pa.x), Y(pa.y) + 0.06 + (pa.act === 'sleep' ? 0.6 : 0), pa._3.z); const k = 1 + q * 0.35; RING.pulse.scale.set(k, k, 1); RING.pulse.material.opacity = 1 - q * 0.5; }
  }

  /* ---------- renderer ---------- */
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAlarm: { value: 0 }, uHeat: { value: 0 }, uCo2: { value: 0 }, uDim: { value: 0 }, uExp: { value: 1.45 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uAlarm,uHeat,uCo2,uDim,uExp; varying vec2 vUv;
vec3 aces(vec3 x){ x*=uExp; const mat3 mi=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 mo=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
 x=mi*x; vec3 a=x*(x+0.0245786)-0.000090537; vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(mo*(a/b),0.0,1.0); }
void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 p=vUv-0.5; float v=(1.0-smoothstep(0.3,0.95,length(p*vec2(1.0,1.2))));
 c=aces(c); c=pow(c,vec3(1.0/2.2));
 float l=dot(c,vec3(0.299,0.587,0.114));
 c=mix(vec3(l),c,1.16);
 c*=mix(vec3(0.93,1.0,1.12),vec3(1.07,1.0,0.9),smoothstep(0.08,0.75,l));
 c=(c-0.5)*1.06+0.5;
 c*=mix(0.45,1.0,v);
 c+=vec3(0.30,0.01,0.0)*uAlarm*(1.0-v);
 c=mix(c,c*vec3(1.22,0.8,0.55)+vec3(0.04,0.0,0.0),uHeat);
 c=mix(c,c*vec3(0.98,1.0,0.62)+vec3(0.02,0.025,0.0),uCo2);
 c*=1.0-uDim*0.5;
 float g=fract(sin(dot(vUv*vec2(1723.0,1087.0)+fract(uTime)*37.0,vec2(12.9898,78.233)))*43758.5453);
 c+=(g-0.5)*0.02;
 gl_FragColor=vec4(c,1.0); }`
  };
  /* a pixel budget for the window as it is now */
  function density() {
    const W = window.innerWidth, H = window.innerHeight, dpr = window.devicePixelRatio || 1;
    // a pixel budget rather than the full density of the screen: sharp enough with multisampling, and it holds 60 frames
    // SD and HD stay within the screen's own density; 4K draws 3840 x 2160 dots' worth whatever the screen, and shrinks it down
    const pocket = !!(window.Mobile && window.Mobile.phone);
    const pr = quality === 'ultra' ? Math.min(3, Math.sqrt(8.3e6 / (W * H))) : Math.min(dpr, Math.sqrt((quality === 'high' ? 2.8e6 : pocket ? 7.5e5 : 1.3e6) / (W * H)), 2);
    return pr;
  }
  function particleScale(H, pr) { FX.add.points.material.uniforms.uScale.value = FX.norm.points.material.uniforms.uScale.value = H * pr / (2 * Math.tan(VFOV * Math.PI / 360)); }
  function setupComposer() {
    const W = window.innerWidth, H = window.innerHeight, pr = density();
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    if (composer) { for (const pass of composer.passes) if (pass.dispose) pass.dispose(); composer.dispose(); }
    const rt = new T.WebGLRenderTarget(W * pr, H * pr, { type: T.HalfFloatType, samples: quality === 'ultra' ? 4 : quality === 'high' ? 2 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    composer.addPass(new RenderPass(scene, camera));
    // a pixel that is not a number is mended before the glow can smear it into black blocks (as the film does)
    if (window.Intro && window.Intro.CLEAN) composer.addPass(new ShaderPass(window.Intro.CLEAN));
    bloom = new UnrealBloomPass(new T.Vector2(W, H), 0.7, 0.6, 0.95);
    if (window.Intro && window.Intro.roundGlow) window.Intro.roundGlow(bloom, quality !== 'low');          // round glows, not square ones (see intro3d.js)
    const bs = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bs(Math.round(w / 3), Math.round(h / 3));      // a third of the size is plenty for glow
    bloom.setSize(W * pr, H * pr);
    composer.addPass(bloom);
    grade = new ShaderPass(GRADE); composer.addPass(grade);
    sun.shadow.mapSize.setScalar(window.Mobile && window.Mobile.phone ? 1024 : quality === 'low' ? 2048 : 4096);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    particleScale(H, pr);
  }
  function resize() {
    const W = window.innerWidth, H = window.innerHeight;
    if (!renderer || !W || !H) return;
    camera.aspect = W / H;
    // only the sizes change: the passes and their compiled shaders are kept, so no half-built picture is ever shown
    const pr = density();
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    particleScale(H, pr);
    const was = focused; fit();
    if (mode === 'game' && !was && !fly && goal.dist >= homeV.dist * 0.9) Object.assign(goal, homeV);
    limit();
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    composer.render();                    // setting the size wipes the canvas: draw again at once rather than flash black
  }
  function setQuality(q, auto) {
    quality = q === 'low' || q === 'ultra' ? q : 'high';
    if (!auto) try { localStorage.setItem('sotto-gfx', quality); } catch (e) { /* no storage */ }
    if (renderer) setupComposer();
    return quality;
  }

  function build() {
    canvas = document.getElementById('gl');
    renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = T.NoToneMapping;
    scene = new T.Scene(); scene.background = new T.Color(0x0a0809);
    scene.fog = new T.Fog(0x2a1712, 80, 260);
    camera = new T.PerspectiveCamera(VFOV, window.innerWidth / window.innerHeight, 1, 600);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.32;
    pm.dispose();

    lmc = document.createElement('canvas'); lmc.width = LMW; lmc.height = LMH; lmx = lmc.getContext('2d');
    const lt = new T.CanvasTexture(lmc); lt.minFilter = lt.magFilter = T.LinearFilter; lt.generateMipmaps = false; lt.wrapS = lt.wrapT = T.ClampToEdgeWrapping;
    U.lm = { value: lt };
    makeMaterials();

    scene.add(new T.HemisphereLight(0xfff1e0, 0x4a4450, 1.0));
    sun = new T.DirectionalLight(0xfff4e6, 2.6);
    sun.position.set(-22, 22, 44); sun.target.position.set(0, -13, -3);
    sun.castShadow = true;
    const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 24; sc.bottom = -24; sc.near = 5; sc.far = 130;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);

    // rooms in metres
    for (const r of A.ROOMS) rooms[r.id] = { id: r.id, r, x0: X(r.x), x1: X(r.x + r.w), fy: Y(r.floor), cy: Y(r.y), w: r.w * S, h: (r.floor - r.y) * S, pools: [], L: 1 };
    rooms.shaft = { id: 'shaft', r: { x: 606, w: 56, y: 60, floor: 580 }, x0: X(606), x1: X(662), fy: Y(580), cy: Y(60), w: 56 * S, h: 520 * S, pools: [], L: 1 };
    rooms.sealed = { id: 'sealed', r: { x: 36, w: 1208, y: 586, floor: 626 }, x0: X(36), x1: X(1244), fy: Y(626), cy: Y(586), w: 1208 * S, h: 2, pools: [], L: 0.1 };

    const B = makeBuilder(); makeSigns(B);
    const ctx = { T, B, rooms, dyn, X, Y, S, DEPTH, MAT, scene, lit, lamp, U, waterMat, RoundedBoxGeometry, mergeGeometries, hash, pointLights: [] };
    window.Sets3D(ctx);
    for (const k in B.buckets) {
      const mesh = new T.Mesh(mergeGeometries(B.buckets[k]), MAT[k]);
      const emissive = k === 'lamp' || k === 'glow' || k === 'emerg';
      mesh.castShadow = !emissive && k !== 'glass'; mesh.receiveShadow = !emissive;
      if (k === 'glass') mesh.renderOrder = 2;
      scene.add(mesh);
      for (const g of B.buckets[k]) g.dispose();
    }
    const signs = B.finishSigns(); if (signs) scene.add(signs);

    window.Chars3D.setup({ T, mergeGeometries });
    window.Crowd.setup({ T }, scene, lit);
    makePeople(Data.V.people);
    PL.l = new T.Matrix4(); PL.m = new T.Matrix4(); PL.p = new T.Vector3(); PL.q = new T.Quaternion(); PL.e = new T.Euler(); PL.s = new T.Vector3(); Rm.m = new T.Matrix4();
    PL.j = {}; for (const k of ['hips', 'chest', 'head', 'a', 'b', 't']) PL.j[k] = new T.Matrix4();
    ray.r = new T.Raycaster(); ray.p = new T.Vector3(); ndc.v = new T.Vector2();
    makeParticles(); seedStanding();
    makeRings(); makeOverlay();
    try { const kept = localStorage.getItem('sotto-gfx'); if (kept === 'low' || kept === 'high' || kept === 'ultra') { quality = kept; api.pinned = true; } else if (window.Mobile && window.Mobile.phone) quality = 'low'; } catch (e) { /* default */ }
    setupComposer(); home(true);
    window.addEventListener('pointermove', e => { mouse.x = (e.clientX / window.innerWidth) * 2 - 1; mouse.y = (e.clientY / window.innerHeight) * 2 - 1; });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); api.lost = true; if (hooks.lost) hooks.lost(); });
  }

  /* ---------- per frame ---------- */
  function render(w) {
    if (!api.ready || api.lost) return;
    const dt = clamp(w.t - lastT, 0.001, 0.1); lastT = w.t;
    const s = w.s;
    w.dead = s.kw <= 0 && s.day > 0;          // on day 0 nothing has been counted yet: the battery is carrying it
    if (mode !== w.mode) { mode = w.mode; if (mode === 'title') { fly = null; fit(); } }
    tags.hidden = mode !== 'game';
    updateCamera(dt, w.t);
    drawLight(w);
    updatePeople(w, dt);
    if (dyn.update) dyn.update(w, dt, rooms);
    updateParticles(w, dt);
    if (mode === 'game') { updateOverlay(w); updateRings(w); } else for (const id in RING) { if (RING[id].ring) { RING[id].ring.visible = false; RING[id].fill.visible = false; } else RING[id].visible = false; }
    const alarm = w.dead ? 0.5 : s.faults.length ? 0.32 + 0.3 * Math.sin(w.t * 6) : 0;
    const gu = grade.uniforms;
    gu.uTime.value = w.t; gu.uAlarm.value += (alarm - gu.uAlarm.value) * Math.min(1, dt * 8);
    gu.uHeat.value = s.heat > 0 ? 0.25 + 0.5 * clamp(s.heat / Data.V.heatHarmDays, 0, 1) + 0.04 * Math.sin(w.t * 4) : 0;
    gu.uCo2.value = s.co2 > 2 ? 0.7 * clamp(s.co2 / 19, 0, 1) : 0;
    gu.uDim.value += ((mode === 'title' ? 0.12 : w.dim ? 0.4 : 0) - gu.uDim.value) * Math.min(1, dt * 6);
    if (frameNo++ % 2 === 0) renderer.shadowMap.needsUpdate = true;          // shadows at half rate: nobody sees it
    // a few frames are skipped now and then to learn whether drawing is what holds the frame rate down
    if (probe && probe.n > 0) { probe.n--; probe.time += dt; if (probe.n === 0) probe.done = true; } else composer.render(dt);
    // frame rate, and a step down if the machine cannot hold it
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 1) {
      fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; api.fps = Math.round(fps);
      slow = fps < 45 && !document.hidden && quality === 'high' && !api.pinned && !probe ? slow + 1 : 0;
      if (slow >= 4) { slow = 0; probe = { n: 14, time: 0 }; }
    }
    if (probe && probe.done) {
      // if the browser itself is ticking slowly (a hidden or throttled window), lower quality would not help
      const free = 14 / probe.time; probe = free > 50 ? null : { n: 0, time: 0, wait: true };
      if (free > 50) { setQuality('low', true); if (hooks.quality) hooks.quality('low', true); } else setTimeout(() => { probe = null; }, 120000);
    }
  }

  const api = window.Stage3D = {
    ready: false, failed: false, lost: false, fps: 60, pinned: false, inset: 0, insetR: 0, insetB: 0,
    /* the four corners of a room's open face, on screen */
    roomQuad(id) { const R = rooms[id]; return R ? [[R.x0, R.fy], [R.x1, R.fy], [R.x1, R.cy], [R.x0, R.cy]].map(([x, y]) => project(x, y, 0, {})) : null; },
    init(hostEl, h) {
      host = hostEl; Object.assign(hooks, h || {});
      if (!webgl() || !window.Sets3D) { api.failed = true; return Promise.reject(new Error('no WebGL 2')); }
      const timeout = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 90000));
      return Promise.race([load(), timeout]).then(() => { if (hooks.building) hooks.building(); return new Promise(next => setTimeout(next, 60)); })     // a moment for the screen to say so
        .then(() => { build(); api.ready = true; }).catch(e => { api.failed = true; throw e; });
    },
    render, resize, toWorld, agentAt, pan, zoom, focus, home, enter, setQuality,
    get quality() { return quality; }, get focused() { return focused; },
    get lib() { return { T, mergeGeometries, RoomEnvironment, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass }; },
    get cam() { return cam; }, get goal() { return goal; }, rooms,
    get debug() { return { renderer, scene, composer, bloom, sun, T }; }
  };
})();
