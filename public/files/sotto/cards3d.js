/* Portraits and decision-card scenes, drawn live with a second small renderer. Pictures only. */
(function () {
  'use strict';
  const C = window.Chars3D, A = window.Art;
  let T, R = null, env = null, ready = false;
  const cache = {};
  const hash = n => A.hash(n * 3.17 + 0.5);

  function setup(lib) {
    if (ready) return;                            // a second call would open a second drawing surface
    T = lib.T; C.setup(lib);
    const canvas = document.createElement('canvas');
    R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;      // asked for per picture below
    const light = () => { const pm = new T.PMREMGenerator(R); env = pm.fromScene(new lib.RoomEnvironment(), 0.04).texture; pm.dispose(); };
    light();
    // a browser short of memory takes the drawing surface away and may hand it back: without this the cards stayed flat for good
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', () => {
      try { if (lensRT) { lensRT.dispose(); lensRT = null; } light(); ready = true; if (queue.length) setTimeout(pump, 60); } catch (err) { console.warn('pictures not restored', err); }
    });
    ready = true;
    if (queue.length) setTimeout(pump, 60);      // pictures asked for before this point
  }
  function size(w, h) { R.setPixelRatio(1); R.setSize(w, h, false); }
  function dispose(scene) {
    scene.traverse(o => {
      if (o.isSkinnedMesh) o.skeleton.dispose();
      if (o.geometry && !o.isSkinnedMesh && !o.isSprite) o.geometry.dispose();      // sprites share one quad across the page
      for (const m of [].concat(o.material || [])) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) if (m[k] && m[k].userData.own) m[k].dispose();      // every copy made for this picture, not only the colour
        m.dispose();
      }
      if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
    });
  }
  const dir = (scene, color, k, x, y, z, shadow, tx, ty, tz) => {
    const l = new T.DirectionalLight(color, k); l.position.set(x, y, z); l.target.position.set(tx || 0, ty || 1.2, tz || 0);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const s = l.shadow.camera; s.left = s.bottom = -shadow; s.right = s.top = shadow; s.near = 0.1; s.far = 20; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; l.shadow.radius = 4; }
    scene.add(l, l.target); return l;
  };

  /* ---------- soft glows and puffs ---------- */
  let dot = null;
  function dotTex() {
    if (dot) return dot;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    dot = new T.CanvasTexture(c); return dot;
  }
  const glow = (parent, color, s, x, y, z, a, normal) => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: dotTex(), color, opacity: a === undefined ? 0.6 : a, depthWrite: false, transparent: true, blending: normal ? T.NormalBlending : T.AdditiveBlending }));
    m.position.set(x, y, z); m.scale.set(s, s, 1); parent.add(m); return m;
  };

  /* ---------- who looks like what ---------- */
  const lookOf = who => A.FACES[who] || A.FACES.neighbour;
  const CROWD = ['ada', 'cook', 'volunteer', 'neighbour', 'grower', 'contractor', 'bruno', 'mother', 'nino', 'vetted'];
  const LEGS = ['#2c3038', '#3b332c', '#2b3a38', '#433a2a'];

  /* ---------- portraits ---------- */
  function bust(scene, who, mood, flags) {
    const p = C.person(lookOf(who), { mood, tired: flags.tired, hurt: flags.hurt, detail: 'mid' });
    p.rotation.y = 0.34; p.userData.head.rotation.y = -0.16; scene.add(p);
    p.updateMatrixWorld(true);
    const head = p.userData.real && p.getObjectByName('Bip01_Head');
    return head ? head.getWorldPosition(new T.Vector3()) : null;
  }
  function terminal(scene, t) {                 // CUSTODE: three nodes, no face
    const m = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.4, metalness: 0.7 }, o || {}));
    const box = new T.Mesh(new T.BoxGeometry(0.46, 0.4, 0.1), m('#1c2330')); box.position.set(0, 1.52, -0.08); box.receiveShadow = true; scene.add(box);
    const lamps = [];
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.13;
      const ring = new T.Mesh(new T.TorusGeometry(0.047, 0.012, 12, 32), m('#8a93a0')); ring.position.set(x, 1.55, -0.02); scene.add(ring);
      const lamp = new T.Mesh(new T.SphereGeometry(0.037, 24, 16), new T.MeshStandardMaterial({ color: '#3a2a10', emissive: '#ffb347', emissiveIntensity: 1.6, roughness: 0.2 })); lamp.position.set(x, 1.55, -0.025); scene.add(lamp);
      lamps.push([lamp, glow(scene, '#ffab40', 0.17, x, 1.55, 0.03, 0.55)]);
    }
    for (let i = 0; i < 5; i++) { const s = new T.Mesh(new T.BoxGeometry(0.36, 0.008, 0.012), m('#48566e')); s.position.set(0, 1.45 - i * 0.022, -0.025); scene.add(s); }
    return t2 => lamps.forEach((l, i) => { const a = 0.65 + 0.35 * Math.sin(t2 * 2.5 + i * 2); l[0].material.emissiveIntensity = 0.5 + a * 1.6; l[1].material.opacity = 0.65 * a; });
  }
  /* a face takes a good fraction of a second to sculpt, so they are made one at a time between frames */
  const queue = [], wanted = {};
  const keyOf = (who, mood, flags) => [who, mood || 0, flags.tired ? 1 : 0, flags.hurt ? 1 : 0].join('|');
  function pump() {
    if (!ready) return;                           // kept until there is something to draw with
    const job = queue.shift();
    if (!job) return;
    try { if (job.run) job.run(); else cache[job.key] = render(job.who, job.mood, job.flags); } catch (e) { console.warn('picture failed', e); }
    if (queue.length) setTimeout(pump, 90);
  }
  function ask(who, mood, flags) {
    const key = keyOf(who, mood, flags);
    if (cache[key] || wanted[key]) return;
    wanted[key] = true; queue.push({ key, who, mood: mood || 0, flags });
    if (queue.length === 1) setTimeout(pump, 60);
  }
  const couldBeReal = who => {
    const P = window.Assets, look = lookOf(who);
    return who !== 'custode' && !look.silhouette && !!P.clone && Object.keys(P.people).length > 0 && !P.waiting(look.avatar);
  };
  /* the picture if it is ready; otherwise the same person's plain one, or nothing yet */
  function portrait(who, mood, flags) {
    flags = flags || {};
    const key = keyOf(who, mood, flags);
    const hit = cache[key];
    if (hit) {
      // drawn by code before the characters could be handled: paint it again, once, as soon as their model is here
      if (hit.drawn && !wanted[key + '+'] && couldBeReal(who)) { wanted[key + '+'] = true; queue.push({ key, who, mood: mood || 0, flags }); if (queue.length === 1) setTimeout(pump, 60); }
      return hit;
    }
    if (window.Assets.waiting(lookOf(who).avatar)) return null;            // this person has not arrived yet
    ask(who, mood, flags);
    return cache[keyOf(who, 0, {})] || null;
  }
  const warm = list => {
    list.forEach(who => { if (!window.Assets.waiting(lookOf(who).avatar)) ask(who, 0, {}); });
    if (!window.Assets.tex.rock && !window.Assets.pending) for (const run of [() => stoneTex(true), () => stoneTex(false), stoneBump, () => floorTex(true), () => floorTex(false), () => { grunge(); grain(); }, () => { woodTex(); rustTex(); wetTex(); }]) queue.push({ run });
  };
  function render(who, mood, flags) {
    const SZ = 320, scene = new T.Scene();
    scene.environment = env; scene.environmentIntensity = 0.22;
    scene.add(new T.HemisphereLight('#ffe9d2', '#241c24', 0.55));
    dir(scene, '#ffe2bd', 2.5, -1.3, 2.3, 1.7, 0.6, 0, 1.55, 0);
    dir(scene, '#7fb4ff', 2.2, 1.6, 2.0, -1.4, 0, 0, 1.55, 0);
    dir(scene, '#ffb98a', 0.5, 1.5, 1.3, 1.5, 0, 0, 1.55, 0);
    let head = null, drawn = false;
    if (who === 'custode') terminal(scene, 0)(0.6); else { head = bust(scene, who, mood, flags); drawn = !head; }
    const cam = new T.PerspectiveCamera(24, 1, 0.05, 10);
    cam.position.set(0, 1.615, 1.02); cam.lookAt(0, 1.578, 0);
    if (head) { cam.position.set(head.x * 0.5, head.y + 0.08, 1.02); cam.lookAt(head.x, head.y + 0.045, 0); }
    size(SZ, SZ); R.setClearColor(0x000000, 0); R.shadowMap.needsUpdate = true; R.render(scene, cam);
    const out = document.createElement('canvas'); out.width = out.height = SZ; out.drawn = drawn;
    const x = out.getContext('2d');
    const bg = x.createRadialGradient(SZ * 0.34, SZ * 0.3, 10, SZ * 0.5, SZ * 0.5, SZ * 0.75);
    bg.addColorStop(0, who === 'custode' ? '#26344c' : '#6a503a'); bg.addColorStop(1, who === 'custode' ? '#0a0e16' : '#17110f');
    x.fillStyle = bg; x.fillRect(0, 0, SZ, SZ);
    x.drawImage(R.domElement, 0, 0);
    dispose(scene);
    return out;
  }

  /* ---------- surfaces, painted from noise once and kept ---------- */
  const h2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function vn(x, y, wrap) {                         // tiling value noise
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const w = v => ((v % wrap) + wrap) % wrap, a = h2(w(ix), w(iy)), b = h2(w(ix + 1), w(iy)), c = h2(w(ix), w(iy + 1)), d = h2(w(ix + 1), w(iy + 1));
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  const fbm = (u, v, f, oct) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * vn(u * f, v * f, f); f *= 2; a *= 0.5; } return s / (1 - Math.pow(0.5, oct)); };
  const kept = {};
  function canvasTex(key, size, paint, srgb) {
    if (kept[key]) return kept[key];
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size), d = im.data, out = [0, 0, 0];
    for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 4) { paint(i / size, j / size, out); d[k] = out[0]; d[k + 1] = out[1]; d[k + 2] = out[2]; d[k + 3] = 255; }
    x.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace;
    return (kept[key] = t);
  }
  const grey = v => (u, w, o) => { o[0] = o[1] = o[2] = Math.max(0, Math.min(255, v(u, w) * 255)); };
  const grunge = () => canvasTex('grunge', 512, grey((u, v) => 0.62 + fbm(u, v, 4, 6) * 0.55 - Math.max(0, fbm(u + 0.4, v + 0.2, 12, 4) - 0.62) * 1.6 + (h2(u * 512, v * 512) - 0.5) * 0.1), true);
  const grain = () => canvasTex('grain', 512, grey((u, v) => fbm(u, v, 8, 5) * 0.7 + h2(u * 512, v * 512) * 0.3));
  const woodTex = () => canvasTex('wood', 512, grey((u, v) => {
    const plank = Math.floor(v * 4), g = Math.sin((v * 4 + fbm(u, v, 3, 4) * 1.6 + h2(plank, 1)) * 38);
    return 0.74 + g * 0.1 + fbm(u, v * 8, 16, 3) * 0.3 - (Math.abs(v * 4 - Math.round(v * 4)) < 0.02 ? 0.45 : 0);
  }), true);
  const rustTex = () => canvasTex('rust', 512, (u, v, o) => {
    const k = Math.max(0, Math.min(1, (fbm(u, v, 5, 6) + fbm(u, v * 0.3, 14, 3) * 0.35 - 0.68) * 6)), s = 190 + fbm(u, v, 24, 3) * 90 - (h2(u * 300, v * 40) > 0.985 ? -50 : 0);
    o[0] = Math.min(255, s * (1 - k) + 150 * k); o[1] = Math.min(255, s * (1 - k) + 82 * k); o[2] = Math.min(255, s * (1 - k) + 46 * k);
  }, true);
  function stoneTex(warm) {
    const A0 = warm ? [112, 86, 66] : [70, 76, 90], B0 = warm ? [58, 44, 36] : [34, 38, 48], C0 = warm ? [140, 112, 80] : [96, 100, 108];
    return canvasTex('stone' + warm, 512, (u, v, o) => {
      const warp = fbm(u, v, 3, 4), band = fbm(u * 0.5, v + warp * 0.5, 6, 3), t = fbm(u, v, 6, 6), vein = Math.max(0, 1 - Math.abs(fbm(u + warp, v, 5, 5) - 0.5) * 28);
      const k = Math.max(0, Math.min(1, (band - 0.38) * 3.2)), speck = 0.72 + t * 0.62 + (h2(u * 512, v * 512) - 0.5) * 0.2;
      for (let i = 0; i < 3; i++) o[i] = Math.min(255, (B0[i] + (A0[i] - B0[i]) * k + (C0[i] - A0[i]) * vein * 0.7) * speck);
    }, true);
  }
  const stoneBump = () => canvasTex('stonebump', 512, grey((u, v) => {
    const r = f => 1 - Math.abs(fbm(u, v, f, 4) * 2 - 1);
    return r(5) * 0.5 + r(13) * 0.3 + fbm(u, v, 48, 3) * 0.2;
  }));
  function floorTex(warm) {
    const base = warm ? [96, 84, 72] : [66, 70, 78];
    return canvasTex('floor' + warm, 512, (u, v, o) => {
      const joint = Math.min(Math.abs(u * 3 - Math.round(u * 3)), Math.abs(v * 3 - Math.round(v * 3))) < 0.008 ? 0.42 : 1;
      const stain = Math.max(0, Math.min(1, (fbm(u, v, 4, 6) - 0.55) * 5)), crack = Math.abs(fbm(u + 0.3, v + 0.7, 5, 5) - 0.5) < 0.006 ? 0.55 : 1;
      const k = (0.75 + fbm(u, v, 12, 4) * 0.5 + (h2(u * 512, v * 512) - 0.5) * 0.22) * joint * crack * (1 - stain * 0.45);
      for (let i = 0; i < 3; i++) o[i] = Math.min(255, base[i] * k);
    }, true);
  }
  const wetTex = () => canvasTex('wet', 512, grey((u, v) => Math.max(0.08, Math.min(1, 0.9 - Math.max(0, fbm(u, v, 4, 6) - 0.52) * 5))));
  const repeat = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.userData.own = true; c.needsUpdate = true; return c; };

  /* ---------- the lens: corners darken where surfaces meet, the far side goes soft, bright things bleed ---------- */
  let lensRT = null, lensScene = null, lensCam = null, lensMat = null;
  function lens(scene, cam, focus) {
    const w = R.domElement.width, h = R.domElement.height;
    if (!lensMat) {
      const few = !!(window.Mobile && window.Mobile.touch);          // a phone takes fewer samples for the shading and the blur
      lensMat = new T.ShaderMaterial({
        depthTest: false, depthWrite: false, toneMapped: false, defines: { AO_N: few ? 10 : 18, DOF_N: few ? 16 : 28 },
        uniforms: { tC: { value: null }, tD: { value: null }, uRes: { value: new T.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 30 }, uTan: { value: new T.Vector2() }, uFocus: { value: 2.8 }, uTime: { value: 0 }, uExp: { value: 2.05 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
        fragmentShader: `uniform sampler2D tC, tD; uniform vec2 uRes, uTan; uniform float uNear, uFar, uFocus, uTime, uExp; varying vec2 vUv;
float lin(vec2 uv){ float d=texture2D(tD,uv).x; return uNear*uFar/(uFar-d*(uFar-uNear)); }
vec3 vpos(vec2 uv){ float z=lin(uv); return vec3((uv*2.0-1.0)*uTan*z, -z); }
float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 aces(vec3 x){ const mat3 mi=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 mo=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
 x=mi*x; vec3 a=x*(x+0.0245786)-0.000090537; vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(mo*(a/b),0.0,1.0); }
void main(){
 vec3 P=vpos(vUv); float z=-P.z; vec3 n=cross(dFdx(P),dFdy(P)); n/=max(length(n),1e-9);
 float a0=rnd(gl_FragCoord.xy)*6.2832, ao=0.0;
 float rad=0.16/(z*uTan.y*2.0);
 for(int i=0;i<AO_N;i++){ float f=(float(i)+0.5)/float(AO_N), a=a0+float(i)*2.39996;
  vec2 q=vUv+vec2(cos(a)*uRes.y/uRes.x, sin(a))*rad*sqrt(f);
  vec3 v=vpos(q)-P; float l=length(v)+1e-4;
  ao+=max(0.0,dot(n,v/l)-0.12)*(1.0-smoothstep(0.05,0.3,l)); }
 ao=clamp(1.0-ao/float(AO_N)*2.6,0.25,1.0);
 float coc=clamp((z-uFocus-0.45)/3.2,0.0,1.0)*uRes.y*0.011+clamp((uFocus-0.7-z)/1.0,0.0,1.0)*uRes.y*0.008;
 vec3 c=vec3(0.0); float tot=0.0; vec3 glow=vec3(0.0);
 for(int i=0;i<DOF_N;i++){ float f=sqrt((float(i)+0.5)/float(DOF_N)), a=a0+float(i)*2.39996; vec2 d=vec2(cos(a),sin(a))/uRes;
  vec2 q=vUv+d*f*coc; float wq=(lin(q)>uFocus-0.2||z<uFocus)?1.0:0.12;
  c+=texture2D(tC,q).rgb*wq; tot+=wq;
  glow+=max(texture2D(tC,vUv+d*f*uRes.y*0.035).rgb-1.1,0.0); }
 c/=max(tot,0.001); c*=mix(1.0,ao,1.0-clamp(max(c.r,max(c.g,c.b))-0.8,0.0,1.0));
 c+=glow/float(DOF_N)*0.55;
 c=aces(c*uExp); c=pow(c,vec3(1.0/2.2));
 float l=dot(c,vec3(0.299,0.587,0.114));
 c=mix(vec3(l),c,0.9);
 c*=mix(vec3(0.9,0.99,1.1),vec3(1.07,1.0,0.91),smoothstep(0.08,0.7,l));
 c=(c-0.5)*1.07+0.5;
 vec2 p=vUv-0.5; c*=mix(0.55,1.0,(1.0-smoothstep(0.25,0.85,length(p*vec2(0.9,1.15)))));
 c+=(rnd(gl_FragCoord.xy+fract(uTime)*91.0)-0.5)*0.045*(1.0-l*0.5);
 gl_FragColor=vec4(c,1.0); }`
      });
      lensScene = new T.Scene(); const q = new T.Mesh(new T.PlaneGeometry(2, 2), lensMat); q.frustumCulled = false; lensScene.add(q);
      lensCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    if (!lensRT || lensRT.width !== w || lensRT.height !== h) {
      if (lensRT) { lensRT.depthTexture.dispose(); lensRT.dispose(); }
      lensRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 });
      lensRT.depthTexture = new T.DepthTexture(w, h);
    }
    const u = lensMat.uniforms;
    R.setRenderTarget(lensRT); R.clear(); R.render(scene, cam); R.setRenderTarget(null);
    u.tC.value = lensRT.texture; u.tD.value = lensRT.depthTexture; u.uRes.value.set(w, h); u.uNear.value = cam.near; u.uFar.value = cam.far;
    const th = Math.tan(cam.fov * Math.PI / 360); u.uTan.value.set(th * cam.aspect, th); u.uFocus.value = focus; u.uTime.value = performance.now() / 1000;
    R.render(lensScene, lensCam);
  }

  function kit(scene) {
    const M = (color, o) => {
      const opt = Object.assign({ color, roughness: 0.78, metalness: 0 }, o || {}), c = new T.Color(color);
      const wood = !opt.metalness && c.r > c.g && c.g > c.b && c.r > 0.04 && c.r < 0.3 && c.b < c.r * 0.5;
      const A3 = window.Assets.tex;
      if (!opt.map && wood && A3.wood) { Object.assign(opt, { map: A3.wood, normalMap: A3.woodN, roughnessMap: A3.woodR, roughness: 1, color: c.clone().lerp(new T.Color(1, 1, 1), 0.75) }); return new T.MeshStandardMaterial(opt); }
      if (!opt.map && opt.metalness > 0.5 && opt.roughness > 0.38 && A3.metal) { Object.assign(opt, { map: A3.metal, normalMap: A3.metalN, roughnessMap: A3.metalR, roughness: 1, color: c.clone().lerp(new T.Color(1, 1, 1), 0.45) }); return new T.MeshStandardMaterial(opt); }
      if (!opt.map && !opt.metalness && opt.roughness >= 0.9 && A3.clothN) { Object.assign(opt, { map: grunge(), normalMap: A3.clothN }); return new T.MeshStandardMaterial(opt); }
      if (!opt.map) opt.map = opt.metalness > 0.5 ? rustTex() : wood ? woodTex() : grunge();
      if (!opt.bumpMap) { opt.bumpMap = wood ? opt.map : grain(); opt.bumpScale = opt.metalness > 0.5 ? 0.6 : 1.4; }
      if (opt.metalness > 0.5) opt.roughness = Math.min(1, opt.roughness + 0.06);
      return new T.MeshStandardMaterial(opt);
    };
    const put = (geo, m, x, y, z, rx, ry, rz) => { const q = new T.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx || 0, ry || 0, rz || 0); q.castShadow = q.receiveShadow = true; scene.add(q); return q; };
    const box = (w, h, d, c, x, y, z, ry, o) => put(new T.BoxGeometry(w, h, d), M(c, o), x, y, z, 0, ry);
    const cyl = (r, h, c, x, y, z, o, rx, rz, r2) => put(new T.CylinderGeometry(r, r2 === undefined ? r : r2, h, 28), M(c, o), x, y, z, rx, 0, rz);
    const ball = (r, c, x, y, z, o, sx, sy, sz) => { const q = put(new T.SphereGeometry(r, 24, 16), M(c, o), x, y, z); q.scale.set(sx || 1, sy || 1, sz || 1); return q; };
    const pipe = (pts, r, c, o) => put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.1), 60, r, 12), M(c, Object.assign({ roughness: 0.4, metalness: 0.7 }, o || {})), 0, 0, 0);
    const point = (color, k, x, y, z, dist, shadow) => {
      const l = new T.PointLight(color, k, dist || 7, 1.6); l.position.set(x, y, z);
      if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.003; }
      scene.add(l); return l;
    };
    const lamp = (x, y, z, color, k) => {
      cyl(0.006, 3.4 - y, '#111', x, y + (3.4 - y) / 2, z);
      put(new T.ConeGeometry(0.19, 0.14, 24, 1, true), M('#2b3230', { metalness: 0.7, roughness: 0.35, side: T.DoubleSide }), x, y, z);
      const bulb = put(new T.SphereGeometry(0.055, 16, 12), new T.MeshBasicMaterial({ color }), x, y - 0.06, z); bulb.castShadow = false;
      return { g: glow(scene, color, 0.9, x, y - 0.08, z, 0.5), l: point(color, k, x, y - 0.12, z, 7), k };
    };
    const who = (name, x, z, ry, o) => {
      const look = typeof name === 'string' ? lookOf(name) : name;
      const p = C.person(look, o || {}); p.position.set(x, (o && o.y) || 0, z); p.rotation.y = ry || 0; scene.add(p); return p;
    };
    return { scene, M, put, box, cyl, ball, pipe, point, lamp, who };
  }
  function room(K, warm, seed) {
    // wide enough for the long, low picture at the end of a run: at 12 m the wall's ends and the dark beyond them were in view
    const WIDE = 18, wall = new T.PlaneGeometry(WIDE, 5, 450, 130), p = wall.attributes.position;
    const ridge = (u, v, f) => 1 - Math.abs(vn(u * f, v * f, 997) * 2 - 1);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + seed * 3.1, y = p.getY(i);
      p.setZ(i, ridge(x, y * 1.5, 0.9) * 0.34 + ridge(x + 7, y * 1.8, 2.3) * 0.16 + ridge(x, y * 1.4 + 3, 5.5) * 0.07 + vn(x * 16, y * 16, 997) * 0.03 - 0.32);
    }
    wall.computeVertexNormals();
    const A3 = window.Assets.tex, tint = warm ? '#e2c4a8' : '#93a4c8';
    const wallMat = A3.rock ? { color: tint, map: repeat(A3.rock, 6, 1.7), normalMap: repeat(A3.rockN, 6, 1.7), normalScale: new T.Vector2(1.4, 1.4), roughnessMap: repeat(A3.rockR, 6, 1.7), roughness: 1 }
      : { map: repeat(stoneTex(warm), 4.5, 1.25), bumpMap: repeat(stoneBump(), 4.5, 1.25), bumpScale: 5, roughness: 0.88 };
    const floorMat = A3.floor ? { color: warm ? '#c8b29c' : '#97a2b8', map: repeat(A3.floor, 6, 2.33), normalMap: repeat(A3.floorN, 6, 2.33), roughnessMap: repeat(A3.floorR, 6, 2.33), roughness: 0.95, metalness: 0.06 }
      : { map: repeat(floorTex(warm), 6, 2.33), bumpMap: repeat(grain(), 12, 5), bumpScale: 1.6, roughness: 0.95, roughnessMap: repeat(wetTex(), 4.5, 2), metalness: 0.08 };
    K.put(wall, new T.MeshStandardMaterial(wallMat), 0, 2.1, -2.1);
    K.put(new T.PlaneGeometry(WIDE, 7), new T.MeshStandardMaterial(floorMat), 0, 0, 0.6, -Math.PI / 2);
    for (let i = 0; i < 90; i++) {                   // fallen grit along the foot of the wall
      const g = K.put(new T.DodecahedronGeometry(0.012 + hash(i + seed) ** 3 * 0.09), new T.MeshStandardMaterial({ map: window.Assets.tex.rock || stoneTex(warm), color: warm ? '#d0b49a' : '#8c9cbc', roughness: 0.95 }), -3.2 + hash(i + 1 + seed) * 6.4, 0.012, -1.85 + hash(i + 2) ** 2 * 0.9, hash(i + 3) * 3, hash(i + 4) * 3, 0);
      g.scale.y = 0.6;
    }
    for (const x of [-8.1, -5.4, -2.65, 2.75, 5.5, 8.2]) { K.box(0.16, 3.6, 0.18, '#4d4a46', x, 1.8, -1.72, 0, { metalness: 0.8, roughness: 0.45 }); for (let i = 0; i < 9; i++) K.ball(0.022, '#8c867c', x, 0.25 + i * 0.38, -1.62, { metalness: 0.9, roughness: 0.3 }); }
    K.pipe([[-9, 2.57, -1.8], [-5, 2.55, -1.8], [-1, 2.52, -1.8], [5, 2.58, -1.8], [9, 2.55, -1.8]], 0.07, '#7a6a52');
    K.pipe([[-9, 2.36, -1.75], [9, 2.36, -1.75]], 0.035, warm ? '#8a4a32' : '#3f6a7a');
  }
  const table = (K, x, z, w, d) => {
    K.box(w, 0.07, d, '#7d5a38', x, 0.86, z, 0, { roughness: 0.55 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.box(0.07, 0.83, 0.07, '#4a3524', x + sx * (w / 2 - 0.1), 0.415, z + sz * (d / 2 - 0.1));
  };
  const bunk = (K, x, z, withSleeper, look) => {
    for (const sx of [-1.02, 1.02]) K.box(0.07, 1.9, 0.07, '#5a5f66', x + sx, 0.95, z + 0.36, 0, { metalness: 0.7, roughness: 0.4 });
    for (const y of [0.45, 1.5]) { K.box(2.1, 0.07, 0.8, '#4b5056', x, y, z, 0, { metalness: 0.6 }); K.box(2.0, 0.14, 0.74, '#b8ad98', x, y + 0.1, z); }
    K.box(0.4, 0.12, 0.55, '#e4dcc8', x + 0.72, 0.68, z);
    if (withSleeper) {
      // She lies on her side facing the room, head on the pillow, curled a little under a wool blanket.
      // (Before: her head sank into the pillow behind a smooth red capsule, and the player saw a tube on a bed.)
      const s = C.person(look, { mood: -1, tired: true, pose: 'lie' }); s.rotation.set(0, 0, -Math.PI / 2); s.position.set(x - 0.93, 0.84, z - 0.02);
      s.userData.head.rotation.x = -0.12; K.scene.add(s);
      // the blanket: a mound over hip and shoulder that falls to the mattress, with a hem hanging over the front edge
      const L = 1.52, D = 0.8, g = new T.BoxGeometry(L, 1, D, 56, 1, 20), p = g.attributes.position;
      const bump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / L + 0.5, zn = p.getZ(i) / (D / 2), top = p.getY(i) > 0;
        const ends = Math.min(1, Math.sin(Math.min(1, u / 0.09) * Math.PI / 2) ** 0.6, 0.55 + 0.45 * Math.min(1, (1 - u) / 0.07));   // rolled off at the feet, tucked at the shoulder
        const h = (0.41 + 0.08 * bump(u, 0.5, 0.2) + 0.1 * bump(u, 0.86, 0.14)) * ends;    // legs, hip, shoulder
        const across = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zn + 0.1), 2)), 0.75);
        const crease = (0.022 * Math.sin(u * 27 + zn * 5) + 0.012 * Math.sin(u * 11 - zn * 7)) * Math.min(1, across * 2);
        p.setY(i, top ? 0.03 + h * across + crease : 0.005);
      }
      g.computeVertexNormals();
      // an army blanket: grey-green wool with two dark bars near each end
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const q = cv.getContext('2d');
      q.fillStyle = '#5c6352'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#2f3329';
      for (const at of [14, 22, 226, 234]) q.fillRect(at, 0, 4, 64);
      const bars = new T.CanvasTexture(cv); bars.colorSpace = T.SRGBColorSpace; bars.userData.own = true;
      const A3 = window.Assets.tex, wool = new T.MeshStandardMaterial({ map: bars, roughness: 1, bumpMap: grain(), bumpScale: 0.8 });
      if (A3.clothN) { wool.normalMap = repeat(A3.clothN, 5, 3); wool.normalScale = new T.Vector2(0.8, 0.8); }
      K.put(g, wool, x - 0.27, 0.62, z);                                                           // up to her shoulder
      K.box(L * 0.9, 0.2, 0.025, '#5c6352', x - 0.27, 0.55, z + D / 2 + 0.01, 0, { roughness: 1 });   // the hem over the edge
      K.box(L * 0.9, 0.03, 0.04, '#3a3f33', x - 0.27, 0.455, z + D / 2 + 0.012, 0, { roughness: 1 });  // its stitched border
    }
    K.box(1.5, 0.09, 0.78, '#3f6470', x - 0.2, 1.7, z);
  };
  /* particles: list of sprites moved by f(sprite, t, i) */
  const swarm = (K, n, color, s, a, f, normal) => {
    const list = []; for (let i = 0; i < n; i++) list.push(glow(K.scene, color, s, 0, -5, 0, a, normal));
    return t => list.forEach((q, i) => f(q, t, i));
  };
  const flames = (K, x, y, z) => {
    const light = K.point('#ff7a2a', 9, x, y + 0.35, z + 0.25, 6, true);
    const fire = swarm(K, 70, '#ffffff', 0.2, 0.7, (q, t, i) => {
      const k = (t * (0.8 + hash(i)) + hash(i + 1)) % 1;
      q.position.set(x + (hash(i + 2) - 0.5) * 0.5 * (1 - k * 0.6) + Math.sin(t * 7 + i) * 0.03, y + k * 0.75, z + (hash(i + 3) - 0.5) * 0.2);
      q.material.color.setRGB(1, 0.75 - k * 0.6, 0.18 * (1 - k)); q.material.opacity = 0.75 * (1 - k); q.scale.setScalar(0.26 * (1 - k * 0.7));
    });
    const smoke = swarm(K, 30, '#15100e', 0.5, 0.4, (q, t, i) => {
      const k = (t * 0.22 + i / 30) % 1;
      q.position.set(x + k * 0.9 + Math.sin(t + i) * 0.12, y + 0.5 + k * 1.7, z - 0.15 - k * 0.3); q.scale.setScalar(0.3 + k * 1.1); q.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 5);
    }, true);
    return t => { fire(t); smoke(t); light.intensity = 7 + Math.sin(t * 17) * 1.6 + Math.sin(t * 31) * 1; };
  };

  /* each picture: warm or cold light, the speaker's pose, and what is behind them */
  const SETS = {
    ladle: { pose: 'talk', build(K) {
      table(K, 0.55, -0.15, 1.5, 0.75);
      K.cyl(0.25, 0.34, '#8d949a', 0.3, 1.07, -0.2, { metalness: 0.9, roughness: 0.28 }, 0, 0, 0.22); K.cyl(0.265, 0.035, '#b9c0c6', 0.3, 1.25, -0.2, { metalness: 0.9, roughness: 0.2 });
      K.pipe([[0.38, 1.2, -0.12], [0.52, 1.52, -0.05]], 0.018, '#c9ced4');
      for (let i = 0; i < 4; i++) K.cyl(0.075, 0.05, '#c8bfa8', 0.75 + (i % 2) * 0.2, 0.92 + Math.floor(i / 2) * 0.052, -0.1 + (i % 2) * 0.1, { roughness: 0.4 });
      const queue = ['neighbour', 'contractor', 'mother'].map((n, i) => K.who(n, 1.55 + i * 0.42, -0.55 - i * 0.28, -1.0, { legs: LEGS[i], mood: i ? 0 : -1 }));
      const steam = swarm(K, 22, '#e8e2d8', 0.2, 0.2, (q, t, i) => { const k = (t * 0.25 + i / 22) % 1; q.position.set(0.3 + Math.sin(t + i * 2) * 0.1 * k, 1.3 + k * 0.8, -0.2); q.scale.setScalar(0.12 + k * 0.4); q.material.opacity = 0.22 * (1 - k); });
      return t => { steam(t); queue.forEach((p, i) => C.alive(p, t, i + 3)); };
    } },
    quake: { cold: true, pose: 'talk', build(K) {
      K.pipe([[-0.3, 3.2, -1.5], [0.1, 1.9, -1.55], [1.0, 1.55, -1.55], [3, 1.5, -1.55], [9.5, 1.5, -1.55]], 0.12, '#8a7a62');
      K.pipe([[0.5, 3.2, -1.6], [0.7, 1.25, -1.6], [3, 1.15, -1.6], [9.5, 1.15, -1.6]], 0.07, '#5a7a70');
      const crack = [[0.15, 3.1], [0.34, 2.35], [0.12, 1.9], [0.45, 1.35], [0.3, 0.85], [0.55, 0.02]];
      for (let i = 0; i < crack.length - 1; i++) { const [x0, y0] = crack[i], [x1, y1] = crack[i + 1]; const len = Math.hypot(x1 - x0, y1 - y0); K.put(new T.BoxGeometry(0.07 - i * 0.008, len, 0.05), new T.MeshBasicMaterial({ color: 0x020103 }), (x0 + x1) / 2, (y0 + y1) / 2, -1.78, 0, 0, Math.atan2(-(x1 - x0), y1 - y0)); }
      for (let i = 0; i < 26; i++) { const q = K.put(new T.DodecahedronGeometry(0.03 + hash(i) * hash(i + 1) * 0.17), K.M('#5c5048'), -0.1 + hash(i + 2) * 1.7, 0.05, -1.4 + hash(i + 3) * 0.9, hash(i), hash(i + 1), 0); q.position.y = 0.02 + hash(i + 4) * 0.06; }
      const other = K.who('ada', 1.35, -0.7, -0.35, { pose: 'brace', legs: LEGS[1], mood: -1 });
      const dust = swarm(K, 90, '#b9a68c', 0.035, 0.7, (q, t, i) => { const k = (t * (0.35 + hash(i) * 0.5) + hash(i + 1)) % 1; q.position.set(-0.4 + hash(i + 2) * 2.2, 3 - k * 3, -1.4 + hash(i + 3) * 1.6); }, true);
      return (t, cam) => { dust(t); C.alive(other, t, 5); const s = Math.max(0, Math.sin(t * 0.9)) ** 8; cam.position.x += Math.sin(t * 53) * 0.014 * s; cam.position.y += Math.sin(t * 61) * 0.012 * s; };
    } },
    roll: { pose: 'cross', build(K) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 640; const x = c.getContext('2d');
      x.fillStyle = '#e6dabb'; x.fillRect(0, 0, 512, 640); x.fillStyle = '#3a2c1c'; x.font = '700 46px Georgia'; x.textAlign = 'center'; x.fillText('ROLL', 256, 66);
      for (let i = 0; i < 15; i++) { x.globalAlpha = 0.85; x.fillRect(52, 110 + i * 29, 150 + hash(i) * 210, 7); x.fillRect(430, 110 + i * 29, 30, 7); }
      x.globalAlpha = 1; x.strokeStyle = '#a8352a'; x.lineWidth = 5; x.setLineDash([16, 12]); for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(52, 560 + i * 20); x.lineTo(460, 560 + i * 20); x.stroke(); }
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.userData.own = true;
      K.put(new T.PlaneGeometry(0.95, 1.19), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }), 0.45, 1.55, -1.7);
      K.box(1.02, 0.06, 0.05, '#4a3524', 0.45, 2.17, -1.7);
      const eight = [0, 1, 2, 3].map(i => K.who(CROWD[i * 2 + 1], 1.25 + (i % 2) * 0.5 + i * 0.12, -0.35 - i * 0.28, -0.55, { legs: LEGS[i % 4], pose: i % 2 ? 'cross' : 'stand' }));
      return t => eight.forEach((p, i) => C.alive(p, t, i + 2));
    } },
    bunk: { pose: 'talk', build(K) {
      bunk(K, 0.85, -1.0, true, lookOf('ada'));
      K.box(0.4, 0.5, 0.35, '#6a4c30', -0.42, 0.25, -1.05); K.cyl(0.05, 0.1, '#c9c2ae', -0.42, 0.55, -1.0);
      K.point('#ffb060', 2.4, -0.4, 0.95, -0.7, 3, true); glow(K.scene, '#ffb060', 0.45, -0.4, 0.78, -0.95, 0.55); K.cyl(0.035, 0.12, '#f0e2c0', -0.34, 0.56, -1.1, { emissive: '#a86a20' });
      const sitter = K.who('volunteer', 1.75, -0.35, -1.2, { pose: 'sit', legs: LEGS[2], mood: -1 });
      K.cyl(0.2, 0.46, '#5a4632', 1.75, 0.23, -0.35);
      return t => C.alive(sitter, t, 4);
    } },
    cough: { cold: true, pose: 'talk', build(K) {
      const sick = [['neighbour', 0.35, -0.35, -0.5, 'cough'], ['bruno', 1.1, -0.85, -0.2, 'slump'], ['contractor', 1.75, -0.25, -0.9, 'cough']]
        .map(([n, x, z, ry, p], i) => K.who(n, x, z, ry, { pose: p, legs: LEGS[i], tired: true, mood: -1 }));
      K.box(0.5, 0.4, 0.45, '#6a4c30', 1.1, 0.2, -0.9);
      K.box(1.2, 0.9, 0.06, '#7d858c', 0.6, 1.9, -1.75, 0, { metalness: 0.7, roughness: 0.4 });
      for (let i = 0; i < 9; i++) K.box(1.08, 0.03, 0.04, '#20242a', 0.6, 1.55 + i * 0.087, -1.7);
      const air = swarm(K, 46, '#b8e060', 0.05, 0.6, (q, t, i) => { const k = (t * 0.3 + hash(i)) % 1, src = i % 2 ? [0.45, 1.5, -0.2] : [1.65, 1.5, -0.1]; q.position.set(src[0] + (src[0] < 1 ? 1 : -1) * k * 0.9 + (hash(i + 1) - 0.5) * k * 0.6, src[1] + k * 0.45 + (hash(i + 2) - 0.5) * k * 0.7, src[2] + (hash(i + 3) - 0.5) * k); q.material.opacity = 0.6 * (1 - k); q.scale.setScalar(0.03 + k * 0.09); });
      return t => { air(t); sick.forEach((p, i) => { C.alive(p, t, i); if (i !== 1) p.userData.body.rotation.x = Math.max(0, Math.sin(t * 7 + i * 3)) * Math.max(0, Math.sin(t * 1.3 + i * 2)) * 0.07; }); };
    } },
    drain: { cold: true, pose: 'stand', build(K) {
      K.box(1.5, 1.65, 0.1, '#02030a', 0.75, 0.83, -1.76);
      K.box(1.72, 0.12, 0.2, '#5a5f66', 0.75, 1.72, -1.68, 0, { metalness: 0.8, roughness: 0.4 });
      for (const x of [-0.05, 1.55]) K.box(0.12, 1.75, 0.2, '#5a5f66', x, 0.87, -1.68, 0, { metalness: 0.8, roughness: 0.4 });
      for (let i = 0; i < 8; i++) K.cyl(0.022, 1.65, '#7a6a58', 0.1 + i * 0.185, 0.83, -1.62, { metalness: 0.8, roughness: 0.45 });
      K.cyl(0.025, 1.5, '#7a6a58', 0.75, 0.75, -1.6, { metalness: 0.8 }, 0, Math.PI / 2);
      K.put(new T.PlaneGeometry(2.6, 1.7), new T.MeshStandardMaterial({ color: '#0c2b3a', roughness: 0.03, metalness: 0.6 }), 0.75, 0.012, -0.85, -Math.PI / 2);
      K.pipe([[-9.5, 0.9, -1.6], [-3, 0.9, -1.6], [-0.4, 0.9, -1.6], [-0.4, 0.12, -1.35], [0.2, 0.12, -1.2]], 0.1, '#587078');
      K.cyl(0.17, 0.04, '#a8442f', -0.9, 0.9, -1.45, { metalness: 0.5 }, Math.PI / 2);
      K.point('#3aa0ff', 3, 0.75, 0.5, -1.25, 4);
      const drip = swarm(K, 14, '#8fd8ff', 0.045, 0.9, (q, t, i) => { const k = (t * (0.7 + hash(i) * 0.5) + hash(i + 1)) % 1; q.position.set(0.1 + hash(i + 2) * 1.3, 1.68 - k * k * 1.65, -1.5 + hash(i + 3) * 0.2); });
      return t => drip(t);
    } },
    cans: { pose: 'point', build(K) {
      for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - r; i++) {
        const x = 0.05 + i * 0.2 + r * 0.1, y = 0.13 + r * 0.25;
        K.cyl(0.088, 0.24, (i + r) % 3 ? '#9aa4ac' : '#b2924e', x, y, -0.9, { metalness: 0.85, roughness: 0.32 });
        K.cyl(0.091, 0.1, ['#6a7a4a', '#8a3f30', '#3f5a7a'][(i * 2 + r) % 3], x, y, -0.9, { roughness: 0.8 });
      }
      for (let i = 0; i < 3; i++) { K.box(0.3, 0.48, 0.22, '#2f6a8a', 1.75 + i * 0.24, 0.24, -0.8 - i * 0.2, -0.4, { roughness: 0.35 }); K.cyl(0.03, 0.06, '#d8d2c0', 1.75 + i * 0.24, 0.51, -0.8 - i * 0.2); }
      const torch = new T.SpotLight('#fff0cc', 24, 8, 0.44, 0.65, 1.5); torch.position.set(-0.6, 1.9, 1.3); torch.target.position.set(0.85, 0.5, -0.9); torch.castShadow = true; K.scene.add(torch, torch.target);
      return t => { torch.target.position.x = 0.85 + Math.sin(t * 0.7) * 0.28; torch.target.position.y = 0.5 + Math.sin(t * 1.1) * 0.12; };
    } },
    leaf: { pose: 'talk', build(K) {
      const leafGeo = () => { const g = new T.SphereGeometry(0.1, 12, 8); g.scale(1, 0.14, 0.55); g.translate(0.09, 0, 0); return g; };
      const mats = ['#4fae42', '#78b43c', '#a8982e', '#3f8f3a'].map(c => K.M(c, { roughness: 0.55 }));
      for (let row = 0; row < 3; row++) {
        const y = 0.55 + row * 0.62;
        K.box(2.3, 0.14, 0.5, '#59636b', 0.95, y, -1.25, 0, { metalness: 0.6, roughness: 0.45 });
        K.put(new T.BoxGeometry(2.25, 0.025, 0.1), new T.MeshBasicMaterial({ color: '#ff9ae8' }), 0.95, y + 0.5, -1.2);
        for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) {
          const q = K.put(leafGeo(), mats[(i > 9 ? 2 : (i + j) % 2 ? 0 : 3)], 0 + i * 0.145, y + 0.1 + hash(i * 7 + j + row * 99) * 0.24, -1.25 + (hash(i + j * 5) - 0.5) * 0.26, (hash(j + i) - 0.5) * 0.9, j * 0.9 + i, 0.35);
          q.scale.setScalar(0.7 + hash(i + j + row) * 0.6);
        }
      }
      K.point('#ff6ad8', 5, 0.9, 1.6, -0.55, 4.5);
      K.pipe([[-0.3, 0.18, -0.95], [2.3, 0.18, -0.95], [2.4, 1.2, -1.2]], 0.06, '#8a8a3c', { roughness: 0.25 });
      return null;
    } },
    door: { cold: true, pose: 'point', build(K) {
      K.box(1.75, 2.45, 0.1, '#3a3f45', 0.85, 1.22, -1.8, 0, { metalness: 0.8, roughness: 0.5 });
      K.put(new T.PlaneGeometry(0.62, 2.1), new T.MeshBasicMaterial({ color: '#ffe3ac' }), 0.55, 1.1, -1.73);
      K.box(0.92, 2.2, 0.16, '#4c545c', 1.28, 1.12, -1.55, -0.22, { metalness: 0.85, roughness: 0.42 });
      for (let i = 0; i < 3; i++) K.box(0.9, 0.08, 0.2, '#6a737c', 1.28, 0.5 + i * 0.68, -1.53, -0.22, { metalness: 0.85, roughness: 0.35 });
      K.put(new T.TorusGeometry(0.19, 0.032, 12, 40), K.M('#b79a5b', { metalness: 0.9, roughness: 0.28 }), 1.28, 1.18, -1.38, 0, -0.22, 0);
      for (let i = 0; i < 4; i++) K.cyl(0.016, 0.38, '#b79a5b', 1.28, 1.18, -1.38, { metalness: 0.9 }, 0, i * Math.PI / 4);
      K.point('#ffd28a', 7, 0.55, 1.5, -1.25, 5, true); glow(K.scene, '#ffd890', 2, 0.55, 1.2, -1.55, 0.35);
      const dark = { skin: '#171210', hair: '#0a0807', style: 'short', cloth: '#14110f' };
      const black = new T.MeshBasicMaterial({ color: '#0d0907' });
      for (const p of [K.who(dark, 0.42, -1.45, 0), K.who(Object.assign({}, dark, { style: 'bun' }), 0.72, -1.52, 0.2)]) p.traverse(o => { if (o.isMesh) o.material = black; });
      return null;
    } },
    fire: { pose: 'point', build(K) {
      K.box(1.5, 0.1, 0.62, '#7d5a38', 0.85, 0.8, -0.85); for (const x of [0.2, 1.5]) K.box(0.1, 0.78, 0.5, '#3c3c40', x, 0.39, -0.85, 0, { metalness: 0.6 });
      K.box(0.62, 0.14, 0.2, '#4a5560', 1.1, 0.92, -0.85, 0, { metalness: 0.85, roughness: 0.35 });
      K.cyl(0.11, 0.2, '#8a939c', 0.88, 1.05, -0.85, { metalness: 0.9, roughness: 0.25 }, 0, Math.PI / 2); K.cyl(0.03, 0.36, '#c9ced4', 1.18, 1.05, -0.85, { metalness: 0.9, roughness: 0.2 }, 0, Math.PI / 2);
      const burn = flames(K, 0.55, 0.88, -0.85);
      const other = K.who('contractor', 1.85, -0.35, -0.9, { pose: 'shield', legs: LEGS[3], mood: -1 });
      return t => { burn(t); C.alive(other, t, 6); };
    } },
    gavel: { pose: 'point', build(K) {
      table(K, 0.9, -0.35, 1.7, 0.7);
      K.cyl(0.14, 0.05, '#5a3f26', 0.55, 0.925, -0.2);
      const head = K.cyl(0.075, 0.24, '#a8794a', 0.55, 1.1, -0.2, { roughness: 0.4 }, 0, Math.PI / 2), grip = K.cyl(0.022, 0.36, '#7d5934', 0.78, 1.1, -0.2, {}, 0, Math.PI / 2);
      const crowd = [0, 1, 2, 3, 4, 5].map(i => K.who(CROWD[(i * 3 + 2) % CROWD.length], 0.15 + i * 0.4, -1.05 - (i % 2) * 0.35, -0.15 - i * 0.07, { pose: i % 3 === 0 ? 'raise' : i % 3 === 1 ? 'cross' : 'talk', legs: LEGS[i % 4], mood: -1 }));
      return t => { const k = Math.max(0, Math.sin(t * 2.4)); head.position.y = grip.position.y = 1.03 + k * 0.28; grip.rotation.z = Math.PI / 2 - k * 0.25; crowd.forEach((p, i) => C.alive(p, t, i)); };
    } },
    candle: { dim: true, pose: 'talk', build(K) {
      table(K, 0.8, -0.4, 2.2, 0.8);
      const lights = [], flame = [];
      for (let i = 0; i < 7; i++) {
        const x = -0.05 + i * 0.29, h = 0.14 + hash(i) * 0.16, z = -0.4 + (i % 2) * 0.18;
        K.cyl(0.028, h, '#efe2c2', x, 0.9 + h / 2, z, { roughness: 0.5, emissive: '#3a2408' });
        flame.push([glow(K.scene, '#ffcf70', 0.09, x, 0.94 + h, z, 1), glow(K.scene, '#ff9030', 0.5, x, 0.94 + h, z, 0.3), 0.94 + h]);
        if (i % 2 === 0) lights.push(K.point('#ffab50', 1.5, x, 1.1 + h, z + 0.12, 3.5, i === 2));
      }
      for (let i = 0; i < 6; i++) { K.cyl(0.095, 0.025, '#b9b2a0', 0.1 + i * 0.3, 0.91, -0.1); K.ball(0.05, '#8a5a30', 0.1 + i * 0.3, 0.93, -0.1, {}, 1, 0.5, 1); }
      const quiet = [0, 1, 2, 3].map(i => K.who(CROWD[i * 2], 0.15 + i * 0.58, -1.3, -0.1 * i, { pose: 'stand', legs: LEGS[i] }));          // standing, so no flame is across a face
      return t => { flame.forEach((f, i) => { const k = Math.sin(t * 11 + i * 3) * 0.5 + Math.sin(t * 23 + i) * 0.3; f[0].scale.set(0.075 + k * 0.008, 0.14 + k * 0.025, 1); f[1].material.opacity = 0.28 + k * 0.05; }); lights.forEach((l, i) => { l.intensity = 1.4 + Math.sin(t * 9 + i * 2) * 0.18; }); quiet.forEach((p, i) => C.alive(p, t, i)); };
    } },
    council: { pose: 'talk', build(K) {
      K.cyl(0.72, 0.08, '#7d5a38', 0.95, 0.82, -0.62, { roughness: 0.5 }); K.cyl(0.12, 0.8, '#4a3524', 0.95, 0.4, -0.62);
      // three stand behind the table and one sits at each end of it, on a stool: nobody is inside the table top
      const seats = [[-0.12, -0.78, 1.15, 'sit'], [0.42, -1.52, 0.2, 'talk'], [0.98, -1.58, 0, 'stand'], [1.52, -1.52, -0.2, 'talk'], [2.04, -0.78, -1.15, 'sit']];
      const all = seats.map(([x, z, ry, pose], i) => K.who(CROWD[i + 1], x, z, ry, { pose, legs: LEGS[i % 4] }));
      for (const [x, z, , pose] of seats) if (pose === 'sit') K.cyl(0.2, 0.46, '#5a4632', x, 0.23, z);
      return t => all.forEach((p, i) => C.alive(p, t, i));
    } }
  };

  /* ---------- a live scene for one decision card ---------- */
  function scene(kind, speaker, mood) {
    if (!ready) return null;
    const set = SETS[kind] || SETS.council, sc = new T.Scene(), K = kit(sc);
    sc.environment = env; sc.environmentIntensity = set.cold ? 0.14 : 0.18;
    sc.fog = new T.Fog(set.cold ? '#0b1018' : '#150d09', 4.6, 9);
    sc.background = new T.Color(set.cold ? '#0b1018' : '#150d09');
    sc.add(new T.HemisphereLight(set.cold ? '#a8c4ff' : '#ffdcb8', '#171014', set.dim ? 0.26 : 0.75));
    room(K, !set.cold, kind.length * 7 + kind.charCodeAt(0));
    dir(sc, set.cold ? '#d4e2ff' : '#ffe0bc', set.dim ? 0.55 : 1.55, -2.2, 3.1, 3.0, 3, 0.2, 1, -0.4);
    dir(sc, set.cold ? '#ffb070' : '#7fb0ff', 2.1, 2.4, 2.3, -0.4, 0, -0.9, 1.4, 1.9);      // rim on the speaker
    const lamps = set.dim ? [] : [K.lamp(-0.2, 2.35, -0.9, set.cold ? '#bcd8ff' : '#ffc476', 3.2), K.lamp(2.05, 2.25, -1.1, set.cold ? '#bcd8ff' : '#ffc476', 2.6)];
    const tick = set.build(K);
    let main = null, term = null;
    if (speaker === 'custode') {
      const before = sc.children.length;
      term = terminal(sc, 0);
      const g = new T.Group(); for (const o of sc.children.slice(before)) g.add(o);
      g.scale.setScalar(2.1); g.position.set(-1.02, 1.36 - 1.52 * 2.1, 0.9); g.rotation.y = 0.32; sc.add(g);
      K.cyl(0.05, 1.0, '#3a4250', -1.05, 0.5, 0.78, { metalness: 0.8, roughness: 0.4 }); K.cyl(0.24, 0.05, '#2a303a', -1.05, 0.025, 0.78, { metalness: 0.8 });
    } else {
      main = K.who(speaker, -0.72, 2.18, 0.4, { pose: set.pose, mood, legs: LEGS[0], detail: 'close' });
      K.point('#ffd8b0', 1.9, -0.05, 1.85, 3.2, 3);
    }
    const motes = swarm(K, 60, '#ffdcae', 0.016, 0.45, (q, t, i) => { q.position.set(-2 + hash(i) * 4.5 + Math.sin(t * 0.2 + i) * 0.2, 0.3 + ((hash(i + 1) * 2.4 + t * 0.03) % 2.4), -1.4 + hash(i + 2) * 3 + Math.cos(t * 0.17 + i) * 0.2); });
    const cam = new T.PerspectiveCamera(28, 2.3, 0.1, 30);
    let dead = false, frames = 0;
    const phone = !!(window.Mobile && window.Mobile.touch);
    return {
      draw(target, t) {
        if (dead || !ready) return;
        sc.environment = env;
        R.shadowMap.needsUpdate = !phone || frames++ % 3 === 0;          // on a phone the shadows (point lights draw six) every third picture
        const w = target.width, h = target.height;
        if (R.domElement.width !== w || R.domElement.height !== h) size(w, h);
        // a narrow picture (a phone's card) opens the lens so that the speaker at the left is not cut off
        cam.aspect = w / h; cam.fov = cam.aspect < 2 ? Math.atan(0.2493 * Math.min(1.4, 2 / cam.aspect)) * 360 / Math.PI : 28; cam.updateProjectionMatrix();
        cam.position.set(Math.sin(t * 0.23) * 0.14, 1.5 + Math.sin(t * 0.17) * 0.03, 4.55);
        if (main) { C.alive(main, t, 1); main.userData.head.rotation.x = Math.sin(t * 3.1) * 0.03 + Math.sin(t * 1.7) * 0.02; }
        if (term) term(t);
        motes(t);
        if (tick) tick(t, cam);
        lamps.forEach((l, i) => { const f = Math.sin(t * 31 + i * 9) > 0.985 && set.cold ? 0.35 : 1; l.l.intensity = l.k * f; l.g.material.opacity = 0.5 * f; });
        cam.lookAt(0.04, 1.28, 0);
        lens(sc, cam, main ? 2.45 : 3.6);
        const x = target.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(R.domElement, 0, 0, w, h);
      },
      dispose() { if (!dead) { dead = true; dispose(sc); } }
    };
  }

  window.Cards3D = { setup, portrait, warm, scene, get ready() { return ready; } };
})();
