/* KIT: the studio's 3D base (Three.js 0.170.0 from the page's import map): mend pass, round bloom, ACES grade with vignette and grain, a pixel budget, a frame-rate step-down, context loss.
   Origin: Proxima's core/gfx.js. Removed: planets, stars, noise, glow sprites (PROXIMA's own). Kept word for word: ready, roundGlow, CLEAN, GRADE, stage.
   Use: await Gfx.ready(); const st = Gfx.stage(canvas, { fov: 40, exposure: 1.3, thresh: 0.95 }); st.scene.add(...); st.onFrame((dt, t) => {...}); st.start();
   Reads window.Mobile.phone / .touch / .blocked if kit/mobile/mobile.js is loaded first. */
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

  window.Gfx = { ready, stage, roundGlow, CLEAN, GRADE, get T() { return T; } };
})();
