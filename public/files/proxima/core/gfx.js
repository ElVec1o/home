/* Shared 3D base for all three parts and the intro: Three.js from the importmap, a post chain (mend, round bloom, ACES grade,
   vignette, grain) taken from Sotto's pipeline, and procedural pieces (stars, glows, planets). No images: everything is drawn
   by code. Rules files never use this. */
(function () {
  'use strict';
  let T = null, lib = null, loading = null;

  function ready() {
    if (lib) return Promise.resolve(lib);
    if (loading) return loading;
    const A = 'three/addons/';
    loading = Promise.all([import('three'), import(A + 'postprocessing/EffectComposer.js'), import(A + 'postprocessing/RenderPass.js'),
      import(A + 'postprocessing/UnrealBloomPass.js'), import(A + 'postprocessing/ShaderPass.js'), import(A + 'geometries/RoundedBoxGeometry.js'),
      import(A + 'utils/BufferGeometryUtils.js'), import(A + 'controls/OrbitControls.js')]).then(m => {
      T = m[0];
      lib = { T, EffectComposer: m[1].EffectComposer, RenderPass: m[2].RenderPass, UnrealBloomPass: m[3].UnrealBloomPass, ShaderPass: m[4].ShaderPass,
        RoundedBoxGeometry: m[5].RoundedBoxGeometry, mergeGeometries: m[6].mergeGeometries, OrbitControls: m[7].OrbitControls };
      return lib;
    });
    return loading;
  }

  /* the glow's blur is a bell curve cut off at one width (nearly a box: square halos). Use a true bell curve (Sotto, intro3d.js). */
  function roundGlow(bloom, more) {
    for (const m of bloom.separableBlurMaterials || []) {
      const u = m.uniforms.gaussianCoefficients;
      if (!u || !m.defines || !m.defines.KERNEL_RADIUS) return;
      const r0 = m.defines.KERNEL_RADIUS, r = more ? Math.round(r0 * 1.5) : r0, sigma = r / 2.4, c = [];
      for (let i = 0; i < r; i++) c.push(Math.exp(-0.5 * i * i / (sigma * sigma)));
      m.defines.KERNEL_RADIUS = r; u.value = c; m.needsUpdate = true;
    }
  }
  const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const CLEAN = {      // a pixel that is not a number is mended before bloom can smear it into black blocks
    uniforms: { tDiffuse: { value: null } }, vertexShader: VERT,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
bool bad(vec3 c){ uvec3 e=floatBitsToUint(c)&uvec3(0x7f800000u); return any(equal(e,uvec3(0x7f800000u))); }
void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb;
 if(bad(c)){ vec2 px=1.0/vec2(textureSize(tDiffuse,0)); vec3 sum=vec3(0.0); float n=0.0;
  for(int i=0;i<4;i++){ vec3 q=texture2D(tDiffuse,vUv+px*2.0*vec2(i<2?float(i*2-1):0.0, i<2?0.0:float(i*2-5))).rgb; if(!bad(q)){ sum+=q; n+=1.0; } }
  c=sum/max(n,1.0); }
 gl_FragColor=vec4(clamp(c,0.0,16.0),1.0); }`
  };
  const GRADE = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uExp: { value: 1.3 }, uFade: { value: 1 }, uTint: { value: [1, 1, 1] }, uVig: { value: 0.55 }, uAlarm: { value: 0 }, uGrain: { value: 0.022 } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uExp,uFade,uVig,uAlarm,uGrain; uniform vec3 uTint; varying vec2 vUv;
vec3 aces(vec3 x){ x*=uExp; const mat3 mi=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 mo=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
 x=mi*x; vec3 a=x*(x+0.0245786)-0.000090537; vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(mo*(a/b),0.0,1.0); }
void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 p=vUv-0.5; float v=1.0-smoothstep(0.3,0.95,length(p*vec2(1.0,1.2)));
 c=aces(c)*uTint; c=pow(c,vec3(1.0/2.2)); float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,1.14);
 c=(c-0.5)*1.05+0.5; c*=mix(1.0-uVig,1.0,v); c+=vec3(0.28,0.01,0.0)*uAlarm*(1.0-v);
 float g=fract(sin(dot(vUv*vec2(1723.0,1087.0)+fract(uTime)*37.0,vec2(12.9898,78.233)))*43758.5453); float g2=fract(sin(dot(floor(vUv*vec2(640.0,360.0))+fract(uTime)*53.0,vec2(39.3468,11.135)))*24634.6345); float lw=1.0-0.55*abs(l-0.45)*2.0; c+=((g-0.5)*0.7+(g2-0.5)*0.6)*uGrain*clamp(lw,0.45,1.0);
 gl_FragColor=vec4(max(c,0.0)*uFade,1.0); }`
  };

  /* A stage: renderer + composer on a canvas that fills its parent. opts: {bloom, radius, thresh, exposure, fov, pixels, samples} */
  function stage(canvas, opts) {
    opts = opts || {};
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 1);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(opts.fov || 40, 1, 0.05, 4000);
    let composer = null, bloom = null, grade = null, raf = 0, last = 0, t = 0, W = 0, H = 0, pr = 1, running = false;
    const hooks = [];
    /* pixel budget, not the full device ratio (ApocaBook rule): phones draw about 0.75 M pixels, computers up to the part's own figure,
       and a window that cannot hold 45 frames a second steps down (never up) until it can. TUNING */
    const phone = !!(window.Mobile && window.Mobile.phone), touchy = !!(window.Mobile && window.Mobile.touch);
    let budget = Math.min(opts.pixels || 2.6e6, phone ? 0.75e6 : touchy ? 1.3e6 : 9e9), slow = 0, fastN = 0, lastQ = 0;
    const FLOOR = 0.45e6;
    function size() {
      const par = canvas.parentElement; W = Math.max(2, par ? par.clientWidth : innerWidth); H = Math.max(2, par ? par.clientHeight : innerHeight);
      pr = Math.min(window.devicePixelRatio || 1, Math.sqrt(budget / (W * H)), 2);
      renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.updateProjectionMatrix();
      if (composer) { composer.setPixelRatio(pr); composer.setSize(W, H); bloom.setSize(Math.round(W * pr / 3), Math.round(H * pr / 3)); }
    }
    function adapt(now, dt) {
      if (dt > 0.2) { slow = 0; return; }                      // a throttled or hidden tab ticks slowly: not our doing, change nothing
      if (dt > 0.025) slow++; else slow = Math.max(0, slow - 2);
      if (slow > 90 && budget > FLOOR && now - lastQ > 4000) { slow = 0; lastQ = now; budget = Math.max(FLOOR, budget * 0.72); size(); api.quality = Math.round(budget); }
    }
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: opts.samples == null ? 2 : opts.samples });
    composer = new lib.EffectComposer(renderer, rt);
    composer.addPass(new lib.RenderPass(scene, camera));
    composer.addPass(new lib.ShaderPass(CLEAN));
    bloom = new lib.UnrealBloomPass(new T.Vector2(256, 256), opts.bloom == null ? 0.7 : opts.bloom, opts.radius == null ? 0.6 : opts.radius, opts.thresh == null ? 0.9 : opts.thresh);
    roundGlow(bloom, true); composer.addPass(bloom);
    grade = new lib.ShaderPass(GRADE); grade.uniforms.uExp.value = opts.exposure || 1.3; composer.addPass(grade);
    size();
    const api = {
      T, scene, camera, renderer, composer, bloom, grade, canvas, hooks, size,
      get w() { return W; }, get h() { return H; }, get time() { return t; },
      onFrame(fn) { hooks.push(fn); return fn; },
      start() { api.wantRun = true; if (running || api.lost) return; running = true; last = performance.now(); const tick = now => { if (!running) return; raf = requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000); last = now; if (document.hidden || (window.Mobile && window.Mobile.blocked)) return; adapt(now, dt); t += dt; grade.uniforms.uTime.value = t; for (const f of hooks) f(dt, t); composer.render(); }; raf = requestAnimationFrame(tick); },
      stop() { api.wantRun = false; running = false; cancelAnimationFrame(raf); },
      renderOnce() { grade.uniforms.uTime.value = t; for (const f of hooks) f(0, t); composer.render(); },
      dispose() { api.stop(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); composer.dispose(); renderer.dispose(); window.removeEventListener('resize', size); }
    };
    api.quality = Math.round(budget);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); api.lost = true; running = false; cancelAnimationFrame(raf); }, false);
    canvas.addEventListener('webglcontextrestored', () => { api.lost = false; size(); if (api.wantRun) api.start(); }, false);
    window.addEventListener('resize', size);
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) new ResizeObserver(size).observe(canvas.parentElement);
    return api;
  }

  /* ---------- procedural pieces ---------- */
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function glowTexture() {
    if (glowTexture.c) return glowTexture.c;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.18, 'rgba(255,255,255,0.55)'); q.addColorStop(0.5, 'rgba(255,255,255,0.12)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    return glowTexture.c = new T.CanvasTexture(c);
  }
  function glow(color, size, strength) {
    const m = new T.SpriteMaterial({ map: glowTexture(), color: new T.Color(color).multiplyScalar(strength == null ? 1 : strength), blending: T.AdditiveBlending, depthWrite: false, transparent: true });
    const s = new T.Sprite(m); s.scale.setScalar(size); return s;
  }
  function stars(n, radius, seed, warm) {
    const r = rng(seed || 7), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u), k = radius * (0.9 + r() * 0.1);
      pos[i * 3] = s * Math.cos(a) * k; pos[i * 3 + 1] = u * k; pos[i * 3 + 2] = s * Math.sin(a) * k;
      const w = r(), b = 0.5 + Math.pow(r(), 3) * 3.2;
      col[i * 3] = b * (0.8 + 0.2 * w + (warm ? 0.2 : 0)); col[i * 3 + 1] = b * (0.85 + 0.1 * w); col[i * 3 + 2] = b * (1.0 - 0.25 * w);
      siz[i] = 1.6 + Math.pow(r(), 5) * 4.5;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('size', new T.BufferAttribute(siz, 1));
    const m = new T.ShaderMaterial({
      uniforms: { uPx: { value: Math.min(window.devicePixelRatio || 1, 2) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPx; void main(){ vC=color; gl_PointSize=size*uPx; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); gl_FragColor=vec4(vC*a*a,1.0); }'
    });
    const p = new T.Points(g, m); p.frustumCulled = false; return p;
  }

  const NOISE = `
float h31(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<6;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }`;

  /* A planet. mode 'noise': continents from noise (sea level uSea), for Earth and for the intro.
     mode 'cells': the surface is read from a data texture in (azimuth, angle from the substellar axis), for Landfall.
     Returns {group, surface, uniforms, setSun(v3), setCells(r,g,b,a Uint8 array), spin(dt)} */
  function planet(o) {
    o = o || {};
    const R = o.radius || 1, group = new T.Group();
    const u = {
      uSun: { value: new T.Vector3(1, 0.2, 0.5).normalize() }, uSea: { value: o.sea == null ? 0.52 : o.sea }, uSeed: { value: o.seed || 1.3 },
      uDeep: { value: new T.Color(o.deep || 0x0a2a55) }, uShallow: { value: new T.Color(o.shallow || 0x1f6fa0) }, uLand: { value: new T.Color(o.land || 0x4a7a3a) },
      uHigh: { value: new T.Color(o.high || 0x8a7b62) }, uIce: { value: new T.Color(o.ice || 0xe8f0f8) }, uSunCol: { value: new T.Color(o.sunColor || 0xfff0e0) },
      uSunPow: { value: o.sunPower || 2.2 }, uAmb: { value: o.ambient == null ? 0.02 : o.ambient }, uIceLat: { value: o.iceLat == null ? 0.82 : o.iceLat },
      uLights: { value: o.lights == null ? 0.0 : o.lights }, uBurn: { value: 0 }, uCells: { value: null }, uAxis: { value: new T.Vector3(0, 0, 1) },
      uDetail: { value: o.detail == null ? 1 : o.detail }, uFlat: { value: 0 }
    };
    const cells = o.mode === 'cells';
    const surface = new T.Mesh(new T.SphereGeometry(R, 128, 96), new T.ShaderMaterial({
      uniforms: u,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP=position; vN=normalize(normalMatrix*normal); vW=normalize((modelMatrix*vec4(normal,0.0)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uSun,uDeep,uShallow,uLand,uHigh,uIce,uSunCol,uAxis; uniform float uSea,uSeed,uSunPow,uAmb,uIceLat,uLights,uBurn,uDetail,uFlat; uniform sampler2D uCells;
varying vec3 vP; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
 vec3 n=normalize(vP); float h=fbm(n*2.2+uSeed)*0.75+fbm(n*7.0+uSeed*3.0)*0.25*uDetail;
 vec3 col; float spec=0.0; float night=0.0;
 ${cells ? `
 float th=acos(clamp(dot(n,normalize(uAxis)),-1.0,1.0));
 vec3 ref=abs(uAxis.y)<0.9?vec3(0,1,0):vec3(1,0,0); vec3 ex=normalize(cross(uAxis,ref)); vec3 ey=cross(normalize(uAxis),ex);
 float ph=atan(dot(n,ey),dot(n,ex))/6.2831853+0.5;
 float wobv=(fbm(n*11.0+uSeed)-0.5)*0.045*uDetail; float wobu=(fbm(n*11.0+uSeed+7.3)-0.5)*0.05*uDetail/max(0.25,sin(th));
 vec4 cell=texture2D(uCells,vec2(fract(ph+wobu), clamp(th/3.14159265+wobv,0.0,1.0)));
 col=cell.rgb*(0.82+0.36*fbm(n*14.0+uSeed)*uDetail+0.18*(1.0-uDetail)); spec=cell.a;
 ` : `
 float lat=abs(n.y); float land=smoothstep(uSea-0.015,uSea+0.015,h);
 vec3 sea=mix(uDeep,uShallow,smoothstep(uSea-0.2,uSea,h));
 vec3 ln=mix(uLand,uHigh,smoothstep(uSea+0.05,uSea+0.3,h)); ln=mix(ln,ln*vec3(1.25,1.0,0.6),smoothstep(0.35,0.0,lat)*smoothstep(0.5,0.3,fbm(n*3.0+9.0)));
 col=mix(sea,ln,land); float ice=smoothstep(uIceLat-0.05,uIceLat+0.04,lat+(h-0.5)*0.25); col=mix(col,uIce,ice); spec=(1.0-land)*(1.0-ice);
 col=mix(col,vec3(0.07,0.05,0.04)+col*0.2,uBurn*smoothstep(0.3,0.6,fbm(n*4.0+2.0))*land);
 night=land*(1.0-ice)*smoothstep(0.52,0.6,fbm(n*30.0)+fbm(n*3.0)*0.35);
 `}
 float d=dot(normalize(vW),normalize(uSun)); float lit=smoothstep(-0.06,0.28,d)*d*0.0+max(d,0.0);
 float term=smoothstep(-0.08,0.12,d);
 vec3 V=normalize(cameraPosition); vec3 Hh=normalize(normalize(uSun)+normalize(cameraPosition-vW*1.0)); float s=pow(max(dot(normalize(vW),Hh),0.0),70.0)*spec*0.55;
 vec3 c=col*(uSunCol*uSunPow*lit*term+uAmb)+uSunCol*s*uSunPow*0.5;
 c+=vec3(1.0,0.72,0.35)*night*uLights*(1.0-term)*1.6;
 c=mix(c,col*(0.7+0.3*max(d,0.0)),uFlat);
 gl_FragColor=vec4(c,1.0); }`
    }));
    group.add(surface);
    let clouds = null;
    if (o.clouds) {
      const cu = { uSun: u.uSun, uSeed: u.uSeed, uAmt: { value: o.clouds }, uCol: { value: new T.Color(o.cloudColor || 0xffffff) }, uT: { value: 0 }, uSunCol: u.uSunCol, uSunPow: u.uSunPow, uAmb: u.uAmb };
      clouds = new T.Mesh(new T.SphereGeometry(R * 1.012, 96, 64), new T.ShaderMaterial({
        uniforms: cu, transparent: true, depthWrite: false,
        vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP=position; vW=normalize((modelMatrix*vec4(normal,0.0)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uSun,uCol,uSunCol; uniform float uSeed,uAmt,uT,uSunPow,uAmb; varying vec3 vP; varying vec3 vW; ${NOISE}
void main(){ vec3 n=normalize(vP); float f=fbm(n*3.2+vec3(uT*0.01,0.0,uSeed*2.0)); float a=smoothstep(1.0-uAmt-0.12,1.0-uAmt+0.12,f); float d=dot(normalize(vW),normalize(uSun)); float l=max(d,0.0)*smoothstep(-0.08,0.12,d);
 gl_FragColor=vec4(uCol*(uSunCol*uSunPow*l*0.42+uAmb*2.0),a*0.85); }`
      }));
      group.add(clouds); group.userData.clouds = cu;
    }
    let atmo = null;
    if (o.atmo !== false) {
      const au = { uSun: u.uSun, uCol: { value: new T.Color(o.atmo || 0x5b9bff) }, uPow: { value: o.atmoPower || 1 }, uSunPow: u.uSunPow };
      atmo = new T.Mesh(new T.SphereGeometry(R * (o.atmoSize || 1.07), 96, 64), new T.ShaderMaterial({
        uniforms: au, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
        vertexShader: 'varying vec3 vW; varying vec3 vNn; varying vec3 vV; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=normalize((modelMatrix*vec4(normal,0.0)).xyz); vNn=vW; vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform vec3 uSun,uCol; uniform float uPow,uSunPow; varying vec3 vW; varying vec3 vNn; varying vec3 vV;
void main(){ float d=dot(normalize(vNn),normalize(uSun)); float lit=smoothstep(-0.55,0.45,d);
 float a=pow(clamp(1.0-abs(dot(vNn,vV)),0.0,1.0),2.2); gl_FragColor=vec4(uCol*(0.12+lit*uSunPow*0.4)*a*uPow,a); }`
      }));
      group.add(atmo); group.userData.atmo = au;
    }
    const api = {
      group, surface, uniforms: u, clouds, atmo,
      setSun(v) { u.uSun.value.copy(v).normalize(); },
      setCells(data, w, h) {
        if (u.uCells.value) u.uCells.value.dispose();
        const tex = new T.DataTexture(data, w, h, T.RGBAFormat); tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping; tex.colorSpace = T.NoColorSpace; tex.needsUpdate = true;
        u.uCells.value = tex;
      },
      spin(dt, rate) { surface.rotation.y += dt * (rate == null ? 0.02 : rate); if (clouds) { clouds.rotation.y += dt * (rate == null ? 0.02 : rate) * 1.25; group.userData.clouds.uT.value += dt; } }
    };
    return api;
  }

  /* a lit star disc with a corona, for Proxima (red) or the Sun */
  function sun(color, size) {
    const g = new T.Group();
    const core = new T.Mesh(new T.SphereGeometry(size * 0.5, 48, 32), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(3.2) }));
    g.add(core, glow(color, size * 7, 1.4), glow(color, size * 2.6, 2.2));
    return g;
  }

  window.Gfx = { ready, stage, planet, stars, glow, sun, rng, roundGlow, CLEAN, GRADE, NOISE, get T() { return T; }, get lib() { return lib; } };
})();
