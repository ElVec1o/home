/* The studio ident and the opening film: how the comet was found, where it went, and what it did.
 * A picture of canon, never a source of it. Every figure on screen comes from 03_world/PARAMETERS.yaml:
 *   PRM-EVT-002 class, 003 warning, 004 impact point, 005 seal, 007 size, 009 speed, 010 orbit,
 *   011 distance at discovery, 012 and 013 years, 014 conditions of the sighting (LIC-001), 015 darkness;
 *   PRM-STR-005 the site. One deflection attempt fails (D-041, DRV-009); its details are open, so none is shown. */
(function () {
  'use strict';
  let T, lib;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const light = () => !!(window.Mobile && window.Mobile.touch);          // phones and tablets draw a leaner film
  const few = n => light() ? Math.round(n * 0.35) : n;
  let NOISE = `
float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
`;
  const VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vUv=uv; vP=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const shader = (fs, uniforms, o) => new T.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vUv;\n' + fs, uniforms }, o || {}));

  /* ---------- sky ---------- */
  let dotTex = null;
  function dot() {
    if (dotTex) return dotTex;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return (dotTex = new T.CanvasTexture(c));
  }
  function sprite(parent, color, size, a, x, y, z) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: dot(), color, opacity: a === undefined ? 1 : a, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    s.scale.setScalar(size); s.position.set(x || 0, y || 0, z || 0); parent.add(s); return s;
  }
  /* round points whose size and colour are set one by one */
  function cloud(n, o) {
    const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n).fill(1);
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('acol', new T.BufferAttribute(col, 3)); g.setAttribute('asize', new T.BufferAttribute(size, 1)); g.setAttribute('aa', new T.BufferAttribute(alpha, 1));
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uScale: { value: 600 }, uA: { value: 1 }, uFixed: { value: o && o.fixed ? 1 : 0 } },
      // A small point is spread over the pixels it lies between (a one-pixel tent), so the light it gives is the same wherever
      // it falls: with the round falloff alone, a star two pixels wide went bright and dim as the camera moved, and the glow
      // made that a flicker. Larger points keep the round falloff.
      vertexShader: 'attribute vec3 acol; attribute float asize, aa; varying vec4 vc; varying float vPx; uniform float uScale, uFixed, uA; void main(){ vc=vec4(acol,aa*uA); vec4 mv=modelViewMatrix*vec4(position,1.0); float px=uFixed>0.5?asize*uScale/600.0:asize*uScale/max(-mv.z,0.0001); if(px<2.5){ vc.a*=px*px/6.25; px=2.5; } px=min(px,255.0); vPx=px; gl_PointSize=px; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec4 vc; varying float vPx; void main(){ vec2 q=gl_PointCoord-0.5; float d=length(q); float a=1.0-smoothstep(0.0,0.5,d); float round=d>0.5?0.0:a*a*1.6; vec2 w=max(1.0-abs(q)*vPx*0.8,0.0); float k=mix(w.x*w.y*1.05,round,smoothstep(3.0,6.0,vPx)); if(k<=0.0) discard; gl_FragColor=vec4(vc.rgb, vc.a*k); }'
    });
    const p = new T.Points(g, m); p.frustumCulled = false;
    // `still` colours were set before the first picture and are not sent again
    return { p, g, pos, col, size, alpha, m, n, dirty(still) { for (const k of ['position', 'asize', 'aa']) g.attributes[k].needsUpdate = true; if (!still) g.attributes.acol.needsUpdate = true; } };
  }
  function sky(scene, seed, nebula) {
    const c = cloud(few(5200), { fixed: true });
    for (let i = 0; i < c.n; i++) {
      const u = hash(i + seed) * 2 - 1, a = hash(i + 1.3 + seed) * 6.283, band = i % 3 === 0;
      let x = Math.sqrt(1 - u * u) * Math.cos(a), y = u, z = Math.sqrt(1 - u * u) * Math.sin(a);
      if (band) { y = y * 0.16 + x * 0.35; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; }
      c.pos.set([x * 400, y * 400, z * 400], i * 3);
      const warm = hash(i + 4), b = 0.25 + Math.pow(hash(i + 5), 6) * 1.7;
      c.col.set([b * (warm > 0.7 ? 1.1 : 0.85), b * 0.92, b * (warm < 0.3 ? 1.2 : 0.9)], i * 3);
      c.size[i] = 1.6 + Math.pow(hash(i + 7), 12) * 9;
    }
    scene.add(c.p);
    const neb = shader(`uniform float uK;${NOISE}
void main(){ vec3 d=normalize(vP); float bx=(d.y-d.x*0.35)*3.4, band=exp(-bx*bx);
 float n=fbm(d*3.0), m=fbm(d*7.0+4.0);
 vec3 c=vec3(0.002,0.003,0.008);
 c+=band*pow(n,2.0)*vec3(0.10,0.075,0.09)*1.4+band*pow(m,3.0)*vec3(0.12,0.11,0.13);
 c*=1.0-band*smoothstep(0.45,0.7,fbm(d*9.0+11.0))*0.7;
 c+=pow(fbm(d*1.7+8.0),4.0)*vec3(0.02,0.06,0.12)*uK;
 gl_FragColor=vec4(c,1.0); }`, { uK: { value: nebula === undefined ? 1 : nebula } }, { side: T.BackSide, depthWrite: false });
    const s = new T.Mesh(new T.SphereGeometry(450, 48, 32), neb); s.renderOrder = -2; scene.add(s);
    return c;
  }

  /* ---------- the comet ---------- */
  const h3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
  function vnoise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    return mix(mix(mix(h3(ix, iy, iz), h3(ix + 1, iy, iz), fx), mix(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), fx), fy),
      mix(mix(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), fx), mix(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  }
  let stone = null;
  function nucleus(radius) {
    if (!stone) stone = carve();
    const g = stone.g.clone().scale(radius, radius, radius);
    return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.02, bumpMap: new T.CanvasTexture(stone.bc), bumpScale: 2.5 }));
  }
  function carve() {
    const g = new T.SphereGeometry(1, light() ? 128 : 256, light() ? 96 : 192), p = g.attributes.position, col = new Float32Array(p.count * 3), v = new T.Vector3();
    const craters = []; for (let i = 0; i < 70; i++) { const u = hash(i) * 2 - 1, a = hash(i + 1) * 6.283; craters.push([Math.sqrt(1 - u * u) * Math.cos(a), u, Math.sqrt(1 - u * u) * Math.sin(a), 0.05 + Math.pow(hash(i + 2), 3) * 0.34]); }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const { x, y, z } = v;
      let r = 1 + (vnoise(x * 1.4 + 3, y * 1.4, z * 1.4) - 0.5) * 0.7;
      const ridge = f => 1 - Math.abs(vnoise(x * f, y * f, z * f) * 2 - 1);
      r += ridge(3.1) * 0.13 + ridge(7.3) * 0.06 + ridge(17) * 0.025 + vnoise(x * 45, y * 45, z * 45) * 0.012;
      let rim = 0;
      for (const c of craters) {
        const d = Math.hypot(x - c[0], y - c[1], z - c[2]) / c[3];
        if (d < 1.4) { if (d < 1) r -= (1 - d * d) * c[3] * 0.32; const edge = Math.max(0, 1 - Math.abs(d - 1) / 0.4); r += edge * c[3] * 0.07; rim = Math.max(rim, edge); }
      }
      const neck = Math.exp(-Math.pow((x - 0.1) * 3.4, 2)) * 0.2;           // two lobes
      r -= neck;
      p.setXYZ(i, x * r * 1.28, y * r * 0.9, z * r);
      const ice = smooth(0.62, 0.8, vnoise(x * 6 + 9, y * 6, z * 6)), k = 0.035 + vnoise(x * 11, y * 11, z * 11) * 0.075 + rim * 0.06 + vnoise(x * 60, y * 60, z * 60) * 0.035;
      col.set([k * 1.08 + ice * 0.22, k + ice * 0.26, k * 0.92 + ice * 0.3], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const bc = document.createElement('canvas'); bc.width = 512; bc.height = 256; const bx = bc.getContext('2d');
    bx.fillStyle = '#777'; bx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) { const r = 1 + Math.pow(hash(i), 4) * 14, px = hash(i + 1) * 512, py = hash(i + 2) * 256; bx.fillStyle = 'rgba(0,0,0,0.35)'; bx.beginPath(); bx.arc(px, py, r, 0, 7); bx.fill(); bx.strokeStyle = 'rgba(255,255,255,0.35)'; bx.lineWidth = r * 0.25; bx.beginPath(); bx.arc(px, py, r, 0.6, 3.6); bx.stroke(); }
    return { g, bc };
  }
  /* gas and dust blowing off, away from the Sun */
  function tail(n, spread, length, color, size) {
    if (light()) { n = few(n); size *= 1.35; }
    const c = cloud(n), seeds = [];
    for (let i = 0; i < n; i++) { seeds.push([hash(i), hash(i + 1) - 0.5, hash(i + 2) - 0.5, hash(i + 3) - 0.5, 0.5 + hash(i + 4)]); c.col[i * 3] = color[0]; c.col[i * 3 + 1] = color[1]; c.col[i * 3 + 2] = color[2]; }
    return {
      p: c.p, m: c.m,
      update(t, from, away, k) {
        const side = new T.Vector3(0, 1, 0).cross(away).normalize(), up = away.clone().cross(side);
        for (let i = 0; i < n; i++) {
          const s = seeds[i], q = (s[0] + t * 0.06 * s[4]) % 1, d = q * length, w = (0.35 + q * 2.4) * spread;
          const a = s[1] * w + Math.sin(t * 0.7 + i) * 0.04, b = s[2] * w;
          c.pos[i * 3] = from.x + away.x * d + side.x * a + up.x * (b + q * q * length * 0.08);
          c.pos[i * 3 + 1] = from.y + away.y * d + side.y * a + up.y * (b + q * q * length * 0.08);
          c.pos[i * 3 + 2] = from.z + away.z * d + side.z * a + up.z * (b + q * q * length * 0.08);
          const f = (1 - q) * Math.min(1, q * 9) * k, soft = this.soft || 0.34;
          c.alpha[i] = f * soft; c.size[i] = size * (0.5 + q * 2) * (0.6 + s[4] * 0.5);
        }
        c.dirty(true);
      }
    };
  }

  /* ---------- the Earth ---------- */
  const LAND = [
    // each outline: longitude, latitude pairs (coarse; the shader roughens the coasts)
    [-168,66,-162,70,-141,70,-125,71,-95,72,-82,68,-92,58,-82,52,-78,62,-65,60,-55,52,-66,45,-71,41,-76,35,-81,31,-80,25,-83,29,-90,29,-97,26,-97,20,-91,19,-87,21,-88,16,-83,10,-78,9,-80,7,-85,10,-95,16,-105,20,-110,24,-115,31,-122,37,-124,48,-135,58,-152,60,-165,54,-158,58],
    [-78,9,-72,12,-62,10,-50,1,-35,-5,-39,-14,-41,-22,-48,-27,-58,-38,-65,-42,-69,-52,-74,-54,-72,-44,-71,-30,-70,-18,-76,-14,-81,-5,-80,1,-78,7],
    [-6,36,0,36,10,37,11,34,19,30,20,32,30,31,34,28,39,18,43,12,51,12,48,5,40,-3,40,-15,35,-24,32,-29,20,-35,17,-30,12,-18,12,-5,9,4,-8,4,-17,14,-17,21,-10,31],
    [-9,37,-9,43,-2,43,-1,46,-5,48,2,51,8,54,8,57,11,56,10,54,19,54,21,57,28,60,22,60,21,64,24,66,22,66,17,62,19,60,17,56,12,56,11,59,5,59,5,62,15,68,25,71,31,70,41,67,34,66,38,64,45,68,60,69,73,72,80,74,105,77,115,74,140,72,160,70,180,68,180,65,163,60,157,51,155,57,143,59,135,54,141,48,132,43,129,35,126,38,121,39,118,38,122,31,120,26,110,20,106,21,109,12,105,9,100,13,104,1,98,8,97,17,91,22,87,21,80,15,80,10,77,8,73,17,72,21,67,25,57,25,56,27,52,28,50,30,48,30,44,34,36,36,30,36,26,38,26,40,23,40,23,36,20,40,19,42,13,45,12,44,16,41,18,40,16,40,16,38,12,41,9,44,3,43,0,39,-2,37,-5,36],
    [35,29,43,17,43,12,52,16,59,22,56,26,54,24,51,24,50,27,48,30,40,31],
    [113,-22,122,-18,130,-12,137,-12,136,-15,141,-17,142,-11,146,-19,153,-25,150,-37,146,-39,140,-38,131,-31,115,-34],
    [-45,60,-22,70,-18,76,-30,83,-55,82,-72,78,-55,72,-52,65],
    [-5,50,1,51,2,53,-3,58,-6,57,-4,54],[-10,52,-6,52,-6,55,-10,54],[-22,64,-14,65,-18,66,-23,66],
    [130,31,136,34,141,36,142,43,145,44,141,45,139,40,136,36,132,34],[95,5,106,-6,98,0],[109,1,117,7,119,1,116,-4,110,-3],[106,-6,115,-8,106,-7],[131,-1,141,-3,150,-10,138,-8],[44,-16,50,-15,47,-25,44,-22],[172,-34,178,-38,174,-41],[173,-41,171,-44,167,-46,172,-41],
    [8.2,39,8.4,40.9,9.2,41.25,9.8,40.5,9.6,39.1,8.9,38.9],[8.6,41.4,8.7,42.6,9.4,43,9.5,42],[12.5,38,15.6,38.3,15,36.7],
    [-180,-72,-130,-74,-80,-72,-60,-64,-55,-70,-20,-72,40,-68,90,-66,140,-67,180,-72,180,-90,-180,-90]
  ];
  const SEA = [
    [48,30,50,30,51.6,28,53,26.8,56.2,26.6,56.4,26,55,25.2,52,24.1,51.4,25.8,50.6,25,50,26.5,48.5,28.6],     // the Gulf
    [28,41.3,29,45,31,46.5,37,45,41.5,42,36,41.2,31,41.2],[47,45,51,47,53.5,45,53,40,54,37,50,37,49,40,47,43],[32.6,29.8,34.8,28,39,21,43,13,42,13,37,21,33,28]
  ];
  let landTex = null;
  function land() {
    if (landTex) return landTex;
    const LW = light() ? 2048 : 4096, LH = LW / 2;          // a phone has little picture memory to spare
    const c = document.createElement('canvas'); c.width = LW; c.height = LH; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, LW, LH);
    const draw = (list, col) => { x.fillStyle = col; for (const poly of list) { x.beginPath(); for (let i = 0; i < poly.length; i += 2) { const px = (poly[i] + 180) / 360 * LW, py = (90 - poly[i + 1]) / 180 * LH; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.fill(); } };
    draw(LAND, '#fff'); draw(SEA, '#000');
    landTex = new T.CanvasTexture(c); landTex.wrapS = T.RepeatWrapping; landTex.anisotropy = 8;
    return landTex;
  }
  const at = (lon, lat, r) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return new T.Vector3(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)).multiplyScalar(r || 1); };
  const GULF = [51, 27], SARDINIA = [9.4, 40.45];                 // PRM-EVT-004, PRM-STR-005
  function earth(sunDir) {
    const g = new T.Group(), P = window.Assets.tex, real = !!(P.earthDay && P.earthNight);
    // with the photographs here, the drawn map is neither painted nor sent to the screen
    const map = real ? P.earthDay : land();
    const u = { uLand: { value: map }, uSun: { value: sunDir.clone().normalize() }, uT: { value: 0 }, uHit: { value: new T.Vector3() }, uRing: { value: -1 }, uCrater: { value: 0 }, uSoot: { value: 0 }, uLights: { value: 1 }, uGrain: { value: light() ? 20 : 32 }, uPow: { value: 1 }, uClear: { value: new T.Vector3() }, uFire: { value: 1 },
      uDay: { value: real ? P.earthDay : map }, uNight: { value: real ? P.earthNight : map }, uReal: { value: real ? 1 : 0 } };
    u.uHit.value.copy(at(GULF[0], GULF[1]));
    const surf = shader(`uniform sampler2D uLand; uniform vec3 uSun, uHit; uniform vec3 uClear; uniform float uFire, uReal; uniform sampler2D uDay, uNight; uniform float uT, uRing, uCrater, uSoot, uLights, uGrain, uPow;${NOISE}
void main(){
 vec3 d=normalize(vP);
 float lat=abs(d.y), L; vec3 c;
 if(uReal>0.5){ vec3 photo=texture2D(uDay,vUv).rgb;         // NASA Blue Marble, where it loaded
  L=1.0-smoothstep(0.004,0.03,photo.b-max(photo.r,photo.g*0.9)); c=photo*1.35; }
 else {                                                     // otherwise the map is drawn here (and only then)
 vec2 warp=vec2(fbm(d*38.0)-0.5, fbm(d*38.0+5.0)-0.5)*0.0042+vec2(fbm(d*160.0)-0.5, fbm(d*160.0+9.0)-0.5)*0.0012;
 L=smoothstep(0.35,0.65,texture2D(uLand,vUv+warp).r);
 float terr=fbm(d*14.0), fine=fbm(d*60.0);
 vec3 green=mix(vec3(0.028,0.075,0.024),vec3(0.11,0.13,0.045),fine);
 vec3 desert=mix(vec3(0.36,0.24,0.11),vec3(0.23,0.13,0.06),fbm(d*45.0+2.0));
 float dry=(1.0-smoothstep(0.06,0.16,abs(lat-0.4)-0.04*(terr*4.0-2.0)))*smoothstep(0.35,0.55,terr+0.1);
 vec3 ground=mix(green,desert,dry);
 ground=mix(ground,vec3(0.13,0.11,0.09)*(0.6+fine),smoothstep(0.56,0.72,fbm(d*22.0+7.0)));
 ground=mix(ground,vec3(0.72,0.76,0.82),smoothstep(0.8,0.9,lat+fine*0.12));
 ground*=0.75+0.55*fbm(d*130.0);
 vec3 sea=mix(vec3(0.003,0.018,0.055),vec3(0.01,0.06,0.11),smoothstep(0.1,0.6,texture2D(uLand,vUv+warp*5.0).r));
 c=mix(sea,ground,L); }
 vec3 N=normalize(vN);
 float sun=dot(N,uSun), day=smoothstep(-0.18,0.35,sun);
 vec3 V=normalize(cameraPosition-vW), H=normalize(V+uSun);
 float spec=pow(clamp(dot(N,H),0.0,1.0),90.0)*(1.0-L);
 vec3 lit=c*(max(sun,0.0)*2.3*uPow+0.015)+vec3(1.0,0.85,0.6)*spec*0.7*day*uPow;
 float city;
 if(uReal>0.5) city=pow(max(texture2D(uNight,vUv).r-0.06,0.0),1.25)*2.4;
 else city=smoothstep(0.62,0.8,fbm(d*90.0))*step(0.5,h31(floor(d*520.0)))*L*(1.0-smoothstep(0.6,0.88,lat));
 // town lights, kept pale and modest: orange and glowing they read as fires before anything has struck
 lit+=vec3(1.0,0.86,0.62)*city*(1.0-day)*0.75*uLights;
 // weather
 vec3 q=d*3.2+vec3(uT*0.006,0.0,uT*0.003);
 float cl=smoothstep(0.5,0.82,fbm(q+fbm(q*2.3)*1.4)+0.1*fbm(d*24.0));
 cl*=mix(1.0, smoothstep(0.12,0.5,distance(d,uClear)), step(0.5,length(uClear)));
 lit=mix(lit, vec3(0.8,0.84,0.9)*(max(sun,0.0)*1.5*uPow+0.01), cl*0.85);
 // what the impact throws up, spreading from where it struck
 float ang=acos(clamp(dot(d,uHit),-1.0,1.0));
 float reach=uSoot*4.2;
 float soot=(1.0-smoothstep(reach-0.7,reach,ang+(fbm(d*5.0+uT*0.03)-0.5)*1.1))*min(1.0,uSoot*6.0);
 vec3 murk=mix(vec3(0.05,0.032,0.022),vec3(0.17,0.11,0.07),fbm(d*7.0+vec3(uT*0.02)))*(max(sun,0.0)*1.2+0.05);
 lit=mix(lit,murk,soot*0.97);
 if(uRing>0.0){
  float w=0.012+uRing*0.05;
  float rx=(ang-uRing+(fbm(d*30.0)-0.5)*0.05)/w, ring=exp(-rx*rx);
  lit+=vec3(3.2,1.25,0.35)*ring*max(0.0,1.0-uRing/3.0)*2.2;
  float burnt=(1.0-smoothstep(uRing*0.4,uRing*0.75,ang))*(1.0-smoothstep(0.4,0.75,ang));
  lit=mix(lit,vec3(0.02,0.008,0.004),burnt*0.8);
  lit+=vec3(1.7,0.4,0.05)*burnt*smoothstep(0.5,0.84,fbm(d*uGrain-uT*0.05))*smoothstep(0.35,0.65,fbm(d*8.0+3.0))*uFire;
 }
 float core=exp(-pow(ang/(0.025+0.07*uCrater),2.0));
 lit+=mix(vec3(2.6,0.85,0.16),vec3(7.0,5.4,3.6),exp(-pow(ang/(0.02+0.03*uCrater),2.0)))*core*uCrater*(0.8+0.4*fbm(d*90.0+uT));
 float rim=pow(clamp(1.0-dot(N,V),0.0,1.0),2.6);
 lit+=mix(vec3(0.12,0.36,0.95),vec3(0.3,0.15,0.08),soot)*rim*smoothstep(-0.3,0.5,sun)*1.2;
 gl_FragColor=vec4(lit,1.0);
}`, u);
    g.add(new T.Mesh(new T.SphereGeometry(1, light() ? 96 : 192, light() ? 64 : 128), surf));
    const halo = shader(`uniform vec3 uSun; uniform float uSoot;
void main(){ vec3 V=normalize(cameraPosition-vW); float x=dot(-vN,V); float a=smoothstep(0.0,0.42,x)*(1.0-smoothstep(0.35,0.75,x));
 float sun=smoothstep(-0.45,0.6,dot(-(-vN),uSun));
 gl_FragColor=vec4(mix(vec3(0.15,0.42,1.0),vec3(0.55,0.28,0.12),uSoot)*a*sun*1.5,1.0); }`, { uSun: u.uSun, uSoot: u.uSoot }, { side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
    g.add(new T.Mesh(new T.SphereGeometry(1.07, light() ? 64 : 128, light() ? 48 : 96), halo));
    return { g, u };
  }

  /* ---------- the comet's path: a parabola, perihelion 0.6 au, inclination 90 degrees (PRM-EVT-010) ---------- */
  const Q = 0.6, UNIT = Math.sqrt(2 * Q * Q * Q) / 0.0172021;          // days per unit of Barker's equation
  const OMEGA = Math.acos(2 * Q - 1);                                   // so that it crosses the Earth's orbit at 1 au
  const barker = days => { const b = 1.5 * days / UNIT, y = Math.cbrt(b + Math.sqrt(b * b + 1)); return y - 1 / y; };
  const D1 = Math.tan(-OMEGA / 2), T_HIT = UNIT * (D1 + D1 * D1 * D1 / 3);
  const squeeze = r => 6 * Math.sqrt(r);
  function cometAt(year, out) {
    const D = barker(T_HIT - (2043 - year) * 365.25), r = Q * (1 + D * D), u = OMEGA + 2 * Math.atan(D), k = squeeze(r);
    return (out || new T.Vector3()).set(k * Math.cos(u), k * Math.sin(u), 0);
  }
  const AU = year => Q * (1 + Math.pow(barker(T_HIT - (2043 - year) * 365.25), 2));
  const line = (pts, color, a, dashed) => {
    const g = new T.BufferGeometry().setFromPoints(pts);
    const m = dashed ? new T.LineDashedMaterial({ color, transparent: true, opacity: a, dashSize: 0.5, gapSize: 0.35 }) : new T.LineBasicMaterial({ color, transparent: true, opacity: a, blending: T.AdditiveBlending });
    const l = new T.Line(g, m); if (dashed) l.computeLineDistances(); return l;
  };
  const ribbon = (pts, color, r) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 400, r, 6, false), new T.MeshBasicMaterial({ color }));

  /* The library's glow blurs with a bell curve cut off at one width, which is nearly a flat box: every bright point got
     a square of light round it (the white squares round the stars). Give it a real bell curve instead; with `more`,
     over half as many samples again, so the glow reaches as far as before. */
  function roundGlow(bloom, more) {
    for (const m of bloom.separableBlurMaterials || []) {
      const u = m.uniforms.gaussianCoefficients;
      if (!u || !m.defines || !m.defines.KERNEL_RADIUS) return;
      const r0 = m.defines.KERNEL_RADIUS, r = more ? Math.round(r0 * 1.5) : r0, sigma = r / 2.4, c = [];
      for (let i = 0; i < r; i++) c.push(Math.exp(-0.5 * i * i / (sigma * sigma)));
      m.defines.KERNEL_RADIUS = r; u.value = c; m.needsUpdate = true;
    }
  }

  /* ---------- the film ---------- */
  const readout = rows => rows.map(r => `<div><small>${r[0]}</small><b>${r[1]}</b></div>`).join('');

  /* the studio mark: a stone on an orbit. Used by the ident, and on its own wherever the studio signs. */
  function studioMark() {
    const mark = new T.Group();
    const stone = nucleus(0.62); stone.material.color.setRGB(2.2, 1.5, 0.9); mark.add(stone);
    const ring = new T.Mesh(new T.TorusGeometry(1.35, 0.028, 12, 160), new T.MeshBasicMaterial({ color: new T.Color(1.6, 0.85, 0.3) })); ring.rotation.set(1.22, 0.35, 0); mark.add(ring);
    const moon = sprite(mark, 0xffc070, 0.55, 1);
    const turn = t => { stone.rotation.set(t * 0.4, t * 0.7, 0.3); const a = t * 2.6; moon.position.set(Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0).applyEuler(ring.rotation); };
    const lights = () => { const key = new T.DirectionalLight(0xffc890, 3.5); key.position.set(-5, 4, 6); return [key, new T.AmbientLight(0x403040, 1)]; };
    return { mark, turn, lights };
  }
  const PLAIN = {                       // the film's colour curve without grain or vignette, so black stays black
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
vec3 aces(vec3 x){ const mat3 mi=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 mo=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
 x=mi*x; vec3 a=x*(x+0.0245786)-0.000090537; vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(mo*(a/b),0.0,1.0); }
void main(){ vec3 c=pow(aces(texture2D(tDiffuse,vUv).rgb*1.5),vec3(1.0/2.2)); c=max(c-0.095,0.0)*1.1*(1.0-smoothstep(0.37,0.5,length(vUv-0.5))); gl_FragColor=vec4(c,max(c.r,max(c.g,c.b))); }`
  };
  /* draws the turning mark into a canvas; returns a function that stops it */
  function emblem(library, canvas, px, still) {
    lib = library; T = lib.T;
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1); renderer.setSize(px, px, false); renderer.toneMapping = T.NoToneMapping; renderer.setClearColor(0x000000, 0);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 0.1, 100), m = studioMark();
    cam.position.set(0, 0, 4.7); scene.add(m.mark, ...m.lights());
    const composer = new lib.EffectComposer(renderer, new T.WebGLRenderTarget(px, px, { type: T.HalfFloatType, samples: 4 }));
    composer.setSize(px, px);
    const glow = new lib.UnrealBloomPass(new T.Vector2(px, px), 0.45, 0.5, 0.72); roundGlow(glow, true);
    composer.addPass(new lib.RenderPass(scene, cam)); composer.addPass(glow); composer.addPass(new lib.ShaderPass(PLAIN));
    let id = 0, over = false;
    const stop = () => { if (over) return; over = true; cancelAnimationFrame(id); composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); };
    const frame = now => {
      if (!still && !canvas.isConnected) return stop();
      m.turn(still || now / 1000); composer.render();
      if (!still) id = requestAnimationFrame(frame);
    };
    if (still) frame(0); else id = requestAnimationFrame(frame);
    return stop;
  }

  function shotIdent() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 16 / 9, 0.1, 1000);
    scene.background = new T.Color(0x030204);
    const c = document.createElement('canvas'); c.width = 1400; c.height = 420; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    const font = s => `800 ${s}px "Big Shoulders Stencil","Arial Narrow",sans-serif`;   // the game's sign face; Shell holds the start until the fonts are in
    x.font = font(250); x.fillText("ElVec1o's", 700, 170);
    x.font = font(100); if ('letterSpacing' in x) x.letterSpacing = '34px'; x.fillText('GAME STUDIOS', 716, 336);
    const px = x.getImageData(0, 0, 1400, 420).data, spots = [];
    for (let j = 0; j < 420; j += 4) for (let i = 0; i < 1400; i += 4) if (px[(j * 1400 + i) * 4 + 3] > 120) spots.push([(i - 700) / 75, -(j - 250) / 75, j > 280 ? 1 : 0]);
    const n = spots.length, cl = cloud(n);
    scene.add(cl.p);
    const from = spots.map((s, i) => { const a = hash(i) * 6.283, r = 9 + hash(i + 1) * 16; return [Math.cos(a) * r, Math.sin(a) * r * 0.7, (hash(i + 2) - 0.5) * 30]; });
    const flat = new T.Mesh(new T.PlaneGeometry(1400 / 75, 420 / 75), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    flat.position.y = 40 / 75; scene.add(flat);
    const shine = sprite(scene, 0xffd9a0, 6, 0, -12, 0.6, 0.3); shine.scale.set(1.6, 9, 1);
    const m = studioMark(), mark = m.mark; mark.position.set(0, 4.1, 0); scene.add(mark, ...m.lights());
    return {
      id: 'ident', dur: 6.2, scene, cam, bloom: 0.4,
      cues: [[0.05, 'logo']],
      update(t) {
        const k = smooth(0.1, 2.2, t);
        for (let i = 0; i < n; i++) {
          const s = spots[i], f = from[i], q = smooth(0.15 + hash(i + 3) * 0.7, 1.5 + hash(i + 3) * 0.7, t), swirl = (1 - q) * 3;
          cl.pos[i * 3] = mix(f[0], s[0], q) + Math.sin(swirl + i) * (1 - q) * 2;
          cl.pos[i * 3 + 1] = mix(f[1], s[1], q) + Math.cos(swirl + i) * (1 - q) * 2;
          cl.pos[i * 3 + 2] = mix(f[2], 0, q);
          const hot = 1 - smooth(1.6, 2.8, t), j = i * 3;
          if (s[2]) { cl.col[j] = 0.7; cl.col[j + 1] = 0.32 + hot * 0.12; cl.col[j + 2] = 0.09; } else { cl.col[j] = 0.62; cl.col[j + 1] = 0.46 + hot * 0.08; cl.col[j + 2] = 0.3; }
          cl.size[i] = 0.07 + (1 - q) * 0.1; cl.alpha[i] = 0.75 - smooth(1.9, 2.8, t) * 0.6;
        }
        cl.dirty();
        flat.material.opacity = smooth(1.9, 2.5, t) * 0.72;
        shine.position.x = mix(-11, 11, smooth(2.5, 3.9, t)); shine.material.opacity = smooth(2.5, 2.8, t) * (1 - smooth(3.4, 3.9, t)) * 0.3;
        mark.scale.setScalar(smooth(1.5, 2.6, t) * (1 + Math.exp(-Math.pow((t - 2.4) * 5, 2)) * 0.25));
        m.turn(t);
        cam.position.set(Math.sin(t * 0.22 - 0.7) * 2.4 * (1 - k * 0.7), 0.9, mix(22, 18.5, smooth(0, 6, t))); cam.lookAt(0, 1.1, 0);
        return { flash: Math.exp(-Math.pow((t - 2.2) * 7, 2)) * 0.08 };
      }
    };
  }

  function shotSurvey() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(46, 16 / 9, 0.1, 1000);
    sky(scene, 11, 0.8);
    const target = new T.Vector3(7, 3, -40);
    const faint = sprite(scene, 0xbfe6ff, 0.5, 0.5, target.x, target.y, target.z), coma = sprite(scene, 0x6fb8ff, 1.8, 0, target.x, target.y, target.z);
    return {
      id: 'survey', dur: 12, scene, cam, bloom: 0.9,
      cues: [[0, 'under'], [3.4, 'ping'], [6, 'ping'], [8.2, 'ping']],
      caps: [[0.8, 5.8, '2033. Night after night of sky images, added together, bring up something faint.'], [6.3, 11.6, 'It is farther out than Uranus, and it is already awake.']],
      hud: [[3.4, 12, () => readout([['SKY SURVEY', 'COMBINED SEARCH'], ['DISTANCE FROM THE SUN', '26 au'], ['ACTIVITY', 'DETECTED']])]],
      update(t) {
        const k = smooth(2.5, 9.5, t);
        cam.position.set(mix(0, 5.4, k), mix(0, 2.3, k), mix(10, -22, k));
        cam.lookAt(mix(0, target.x, smooth(0.5, 4, t)), mix(0, target.y, smooth(0.5, 4, t)), target.z);
        cam.fov = mix(52, 26, smooth(4, 10, t)); cam.updateProjectionMatrix();
        faint.material.opacity = 0.25 + 0.6 * smooth(2, 5, t); faint.scale.setScalar(0.45 + k * 0.5);
        coma.material.opacity = smooth(6, 10, t) * 0.55; coma.scale.setScalar(1.2 + smooth(6, 12, t) * 2);
        return { mark: t > 3.2 ? { at: target, label: t > 5.5 ? 'UNKNOWN OBJECT' : 'MOVING SOURCE', a: smooth(3.2, 3.8, t) } : null };
      }
    };
  }

  function shotComet() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 16 / 9, 0.1, 1000);
    sky(scene, 3, 1);
    const body = nucleus(3); scene.add(body);
    const sun = new T.DirectionalLight(0xfff0dc, 3.4); sun.position.set(-10, 3.5, 4); scene.add(sun, new T.HemisphereLight(0x334a6a, 0x100c10, 0.55));
    const rim = new T.DirectionalLight(0x5fa8ff, 2.2); rim.position.set(7, -1, -6); scene.add(rim);
    const away = new T.Vector3(1, -0.2, -0.25).normalize();
    const ion = tail(5200, 1.1, 46, [0.3, 0.6, 1.0], 1.2), dust = tail(3600, 2.6, 30, [0.9, 0.7, 0.5], 1.9), jets = [];
    ion.soft = 0.07; dust.soft = 0.035;
    scene.add(ion.p, dust.p);
    for (let j = 0; j < 4; j++) { const t0 = tail(900, 0.3, 8, [0.75, 0.86, 1], 0.75); t0.soft = 0.045; jets.push([t0, new T.Vector3(-0.8, hash(j) * 1.6 - 0.8, hash(j + 4) * 1.4 - 0.4).normalize()]); scene.add(t0.p); }
    const v = new T.Vector3();
    return {
      id: 'comet', dur: 11, scene, cam, bloom: 0.75,
      cues: [[0.1, 'braam']],
      caps: [[0.8, 5.4, 'A comet from the outer dark. Nineteen and a half kilometres across.'], [5.8, 10.6, 'It will arrive at more than fifty kilometres every second.']],
      hud: [[1.2, 11, () => readout([['CLASS', 'LONG-PERIOD COMET'], ['DIAMETER', '19.5 km'], ['SPEED AT IMPACT', '52.8 km/s']])]],
      update(t) {
        body.rotation.set(0.3 + t * 0.045, t * 0.11, 0.2);
        const a = mix(-0.85, 0.55, smooth(0, 11, t)), d = mix(23, 15.5, smooth(0, 11, t));
        cam.position.set(Math.sin(a) * d, mix(3.4, -0.8, t / 11), Math.cos(a) * d);
        cam.lookAt(mix(0, 1.6, t / 11), 0, 0);
        ion.update(t, v.set(1.5, 0, -0.5), away, 1); dust.update(t * 0.6, v.set(2, -0.4, -1), away, 0.8);
        for (const [j, dir] of jets) j.update(t * 3, v.copy(dir).multiplyScalar(2.9).applyEuler(body.rotation), dir.clone().lerp(away, 0.3).normalize(), 0.8);
        return { shake: Math.exp(-t * 2.2) * 0.006 };
      }
    };
  }

  /* ---------- the solar system, as the orbit shot sees it ---------- */
  function banded(cols, seed) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    for (let y = 0; y < 128; y += 2) { x.fillStyle = cols[Math.floor(hash(Math.floor(y / 9) + seed) * cols.length)]; x.fillRect(0, y, 256, 2); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const ADD = () => ({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
  function orrery(scene) {
    sky(scene, 29, 0.8);                                          // the same sky as the shots either side
    const sunU = { uT: { value: 0 } };
    scene.add(new T.Mesh(new T.SphereGeometry(0.8, 64, 48), shader(`uniform float uT;${NOISE}
void main(){ vec3 d=normalize(vP); float n=fbm(d*5.0+uT*0.05);
 float mu=clamp(dot(normalize(vN),normalize(cameraPosition-vW)),0.0,1.0);
 vec3 c=mix(vec3(2.4,0.9,0.15),vec3(4.6,3.2,1.5),smoothstep(0.3,0.8,n));
 gl_FragColor=vec4(c*(0.45+0.55*pow(mu,0.6)),1.0); }`, sunU)));
    sprite(scene, 0xffa040, 6.5, 0.55); sprite(scene, 0xffe0b0, 2.8, 0.7);
    const lamp = new T.PointLight(0xfff0d8, 3.2, 0, 0); scene.add(lamp, new T.HemisphereLight(0x44608a, 0x100c10, 0.8));
    const circle = r => { const p = []; for (let i = 0; i <= 360; i++) { const a = i / 360 * 6.2832; p.push(new T.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r)); } return p; };
    const mat = o => new T.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
    // placed once: the film is about the comet, not about watching planets go round
    for (const [au, size, angle, m] of [
      [5.2, 0.5, 2.5, mat({ map: banded(['#c99a6a', '#e0c9a2', '#a8704a', '#ead9b8'], 3) })],
      [9.55, 0.42, 4.3, mat({ map: banded(['#d8c090', '#e6d6ac', '#c0a474'], 9) })],
      [19.2, 0.28, 1.2, mat({ color: '#8cc6cc' })], [30.1, 0.28, 5.4, mat({ color: '#5a74d0' })]]) {
      const r = squeeze(au), body = new T.Mesh(new T.SphereGeometry(size, 48, 32), m);
      body.position.set(Math.cos(angle) * r, 0, -Math.sin(angle) * r); scene.add(body, line(circle(r), 0x3c5078, 0.32));
      if (au === 9.55) { const ring = new T.Mesh(new T.RingGeometry(size * 1.4, size * 2.2, 96), new T.MeshBasicMaterial({ color: '#b0a078', transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false })); ring.rotation.set(-1.15, 0.25, 0); body.add(ring); }
    }
    scene.add(line(circle(squeeze(1)), 0x5fa8ff, 0.55));
    const home = new T.Group(); home.position.set(squeeze(1), 0, 0);        // where the Earth will be when they meet
    const e = earth(new T.Vector3(-1, 0.15, 0.25)); e.g.scale.setScalar(0.55); home.add(e.g); scene.add(home);
    return { earth: home, live: t => { sunU.uT.value = e.u.uT.value = t; e.g.rotation.y = 2.4 + t * 0.06; } };
  }
  /* a soft streak that lights up behind whatever travels along a path */
  function wake(curve, radius, cold, warm) {
    const u = { uQ: { value: 0 }, uCold: { value: new T.Color(cold) }, uWarm: { value: new T.Color(warm) } };
    const m = new T.Mesh(new T.TubeGeometry(curve, 600, radius, 10, false), shader(`uniform float uQ; uniform vec3 uCold, uWarm;
void main(){ float d=uQ-vUv.x; if(d<0.0) discard;
 vec3 c=mix(uCold,uWarm,exp(-d*6.0))*(0.45+0.9*exp(-d*3.0));
 gl_FragColor=vec4(c*smoothstep(0.0,0.006,d),1.0); }`, u, ADD()));
    return { m, u };
  }

  function shotOrbit() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 16 / 9, 0.05, 1200);
    const o = orrery(scene);
    const N = 500, path = []; for (let i = 0; i <= N; i++) path.push(cometAt(2033 + 10 * (1 - Math.pow(1 - i / N, 2.2))));
    const curve = new T.CatmullRomCurve3(path), sums = [0]; for (let i = 1; i <= N; i++) sums.push(sums[i - 1] + path[i].distanceTo(path[i - 1]));
    const along = year => { const k = clamp(1 - Math.pow(Math.max(0, 1 - (year - 2033) / 10), 1 / 2.2), 0, 1) * N, i = Math.min(N - 1, Math.floor(k)); return (sums[i] + (sums[i + 1] - sums[i]) * (k - i)) / sums[N]; };
    const trail = wake(curve, 0.075, 0x8a3014, 0xffa050); scene.add(trail.m);
    scene.add(new T.Mesh(new T.TubeGeometry(curve, 600, 0.028, 8, false), new T.MeshBasicMaterial(Object.assign({ color: new T.Color(0.55, 0.2, 0.12) }, ADD()))));      // the way still to go
    const body = nucleus(0.3); scene.add(body);
    const coma = sprite(scene, 0x7fc4ff, 1.6, 0.4);
    const ion = tail(1600, 0.16, 6, [0.35, 0.65, 1.0], 0.2), dust = tail(1200, 0.45, 4, [1.0, 0.72, 0.5], 0.26); ion.soft = 0.1; dust.soft = 0.06; scene.add(ion.p, dust.p);
    const p = new T.Vector3(), away = new T.Vector3(), E = o.earth.position;
    const a = new T.Vector3(), aAim = new T.Vector3(), b = new T.Vector3(), bAim = new T.Vector3(), c = new T.Vector3(), cAim = new T.Vector3(), aim = new T.Vector3(), tmp = new T.Vector3();
    const yearAt = t => 2033 + 9.972 * smooth(0.5, 14.8, t);
    return {
      id: 'orbit', dur: 15, scene, cam, bloom: 0.75,
      cues: [],
      caps: [[0.6, 4.8, 'Its path cuts steeply across the plane of the planets.'], [5.2, 9.4, 'For years the chance of a hit is small.'], [9.8, 14.5, 'By the time the world is sure, there is little time left.']],
      hud: [[1.2, 15, t => { const y = yearAt(t); return `<div class="year">${Math.floor(y)}</div>` + readout([['DISTANCE FROM THE SUN', AU(y).toFixed(1) + ' au']]); }]],
      update(t) {
        const year = yearAt(t);
        cometAt(year, p); away.copy(p).normalize();
        body.position.copy(p); body.rotation.set(t * 0.12, t * 0.2, 0.3); coma.position.copy(p);
        trail.u.uQ.value = along(year);
        ion.update(t * 1.6, p, away, 0.75); dust.update(t, p, away, 0.7);
        // one unbroken move: leave the comet's side, see the whole system, arrive beside the Earth
        a.copy(p).add(tmp.set(-2.6, 1.0, 5.2)); aAim.copy(p).add(tmp.set(0.2, 1.1, 0));
        const d = 25 + Math.hypot(p.x, p.y) * 1.45, turn = 0.18 + t * 0.018;            // always holds Sun and comet
        bAim.set(p.x * 0.5 + 2, p.y * 0.5 - 0.5, 0); b.set(bAim.x + Math.sin(turn) * d * 0.92, bAim.y + d * 0.44, Math.cos(turn) * d * 0.92);
        // frame Earth and comet together: half the gap has to fit in the part of the picture the bars and the caption leave
        // (about 0.27 of the distance, less a margin for the planet's size); with the old 4.6 + 0.75 gap both were behind the bars
        // for the last seconds of the shot
        const gap = Math.min(30, p.distanceTo(E)), reach = Math.max(4.6 + gap * 0.75, gap * 2.4);
        cAim.copy(E).lerp(p, 0.5); c.set(cAim.x - reach * 0.48, cAim.y + reach * 0.3, reach * 0.82);
        const out = smooth(0.4, 6.5, t), home = smooth(7.5, 13.8, t);
        cam.position.copy(a).lerp(b, out).lerp(c, home); aim.copy(aAim).lerp(bAim, out).lerp(cAim, home); cam.lookAt(aim);
        const big = clamp(cam.position.distanceTo(p) / 15, 1, 3.4);              // never so small that it is lost
        body.scale.setScalar(big); coma.scale.setScalar(1.6 * big);
        o.live(t);
        return { mark: { at: p, label: 'THE COMET', a: smooth(1.2, 2.2, t) * (1 - smooth(11.5, 12.5, t)) }, mark2: t > 6 ? { at: E, label: 'EARTH', a: smooth(6, 7, t) * (1 - smooth(10.5, 11.5, t)) } : null };
      }
    };
  }

  /* a small probe: body, two wings, dish and engine glow */
  function craftModel() {
    const g = new T.Group(), metal = new T.MeshStandardMaterial({ color: '#c8a860', roughness: 0.4, metalness: 0.85 }), panel = new T.MeshStandardMaterial({ color: '#1b3a70', roughness: 0.3, metalness: 0.7, emissive: '#0a1c3c' });
    g.add(new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.34), metal));
    for (const x of [-0.42, 0.42]) { const w = new T.Mesh(new T.BoxGeometry(0.56, 0.014, 0.2), panel); w.position.x = x; g.add(w); }
    const dish = new T.Mesh(new T.ConeGeometry(0.11, 0.07, 32, 1, true), new T.MeshStandardMaterial({ color: '#e8e8e0', side: T.DoubleSide, roughness: 0.5 })); dish.rotation.x = -Math.PI / 2; dish.position.z = 0.21; g.add(dish);
    sprite(g, 0x9fe0ff, 0.5, 0.85, 0, 0, -0.24);
    return g;
  }
  /* the attempt, filmed like the comet's own shot: the same stone, light and tails */
  function shotAttempt() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 16 / 9, 0.1, 1000);
    sky(scene, 3, 1);
    const body = nucleus(3); scene.add(body);
    const sun = new T.DirectionalLight(0xfff0dc, 3.4); sun.position.set(-10, 3.5, 4); scene.add(sun, new T.HemisphereLight(0x334a6a, 0x100c10, 0.55));
    const rim = new T.DirectionalLight(0x5fa8ff, 2.2); rim.position.set(7, -1, -6); scene.add(rim);
    const away = new T.Vector3(1, -0.2, -0.25).normalize(), v = new T.Vector3();
    const ion = tail(5200, 1.1, 46, [0.3, 0.6, 1.0], 1.2), dust = tail(3600, 2.6, 30, [0.9, 0.7, 0.5], 1.9); ion.soft = 0.06; dust.soft = 0.03; scene.add(ion.p, dust.p);
    const craft = craftModel(); craft.scale.setScalar(1.25); scene.add(craft);
    const strike = new T.Vector3(-3.1, 0.35, 1.6), from = new T.Vector3(-13, -3.2, 14), p = new T.Vector3();
    const flightCurve = new T.QuadraticBezierCurve3(from, new T.Vector3(-11, 1.5, 5), strike);
    const flight = wake(flightCurve, 0.022, 0x0a2c48, 0x48b8ff); scene.add(flight.m);
    const pop = sprite(scene, 0xffffff, 1, 0, strike.x, strike.y, strike.z), glow = sprite(scene, 0xffa050, 1, 0, strike.x - 0.2, strike.y, strike.z);
    const sparks = cloud(900); scene.add(sparks.p);
    const seeds = []; for (let i = 0; i < sparks.n; i++) { const d = new T.Vector3(-0.8 - hash(i) * 0.8, (hash(i + 1) - 0.5) * 1.8, hash(i + 2) * 1.2 - 0.2).normalize(); seeds.push([d, 0.3 + Math.pow(hash(i + 3), 2) * 2.4]); sparks.col[i * 3] = 1.8; sparks.col[i * 3 + 1] = 1.05; sparks.col[i * 3 + 2] = 0.55; }
    const HIT = 4.6;
    return {
      id: 'attempt', dur: 9, scene, cam, bloom: 0.75,
      cues: [[HIT, 'fail']],
      caps: [[0.4, 4.4, 'One attempt is made to turn it.'], [5.6, 8.6, 'It is not enough.']],
      hud: [[5.4, 9, () => '<div class="alarm">PATH UNCHANGED</div>']],
      update(t) {
        const q = Math.pow(clamp(t / HIT, 0, 1), 1.15), after = Math.max(0, t - HIT);
        body.rotation.set(0.3 + t * 0.03, 0.9 + t * 0.07, 0.2);
        ion.update(t, v.set(1.5, 0, -0.5), away, 1); dust.update(t * 0.6, v.set(2, -0.4, -1), away, 0.8);
        flightCurve.getPoint(q, p); craft.position.copy(p); craft.lookAt(flightCurve.getPoint(Math.min(1, q + 0.02), v)); craft.visible = t < HIT;
        flight.u.uQ.value = t < HIT ? q : 1; flight.m.visible = t < HIT + 0.4;
        pop.material.opacity = after > 0 ? Math.exp(-after * 3.5) : 0; pop.scale.setScalar(0.6 + after * 5);
        glow.material.opacity = after > 0 ? Math.exp(-after * 0.8) * 0.65 : 0; glow.scale.setScalar(1.2 + after * 0.8);
        for (let i = 0; i < sparks.n; i++) {
          const [d, speed] = seeds[i], r = speed * (1 - Math.exp(-after * 0.9));
          sparks.pos[i * 3] = strike.x + d.x * r; sparks.pos[i * 3 + 1] = strike.y + d.y * r; sparks.pos[i * 3 + 2] = strike.z + d.z * r;
          sparks.alpha[i] = after > 0 ? Math.max(0, 1 - after / 3.8) * 0.7 : 0; sparks.size[i] = 0.07 + hash(i + 3) * 0.07;
        }
        sparks.dirty(true);
        const a = mix(-0.5, -0.12, smooth(0, 9, t)), d = mix(24, 20, smooth(0, 9, t));
        cam.position.set(Math.sin(a) * d, mix(2.2, 0.8, t / 9), Math.cos(a) * d); cam.lookAt(mix(-1.6, 0.6, smooth(3, 9, t)), 0, 0);
        return { flash: Math.exp(-Math.pow((t - HIT - 0.05) * 8, 2)) * 0.35, shake: after > 0 ? Math.exp(-after * 2.5) * 0.004 : 0 };
      }
    };
  }

  function shotRefuge() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 16 / 9, 0.01, 1000);
    sky(scene, 7, 0.6);
    // sun from the east, so the Gulf and all around it are plainly whole and in daylight before anything strikes;
    // gentler than in the other shots, or a face lit this squarely washes out
    const e = earth(at(52, 34, 1)); e.u.uPow.value = 0.55; scene.add(e.g);
    const site = at(SARDINIA[0], SARDINIA[1], 1.003);
    e.u.uClear.value.copy(site).normalize();
    const pin = new T.Mesh(new T.TorusGeometry(0.014, 0.0016, 8, 48), new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.15, 0.3) })); pin.position.copy(site); pin.lookAt(site.clone().multiplyScalar(2)); scene.add(pin);
    const beam = new T.Mesh(new T.CylinderGeometry(0.0012, 0.0012, 0.12, 8), new T.MeshBasicMaterial({ color: new T.Color(1.8, 0.8, 0.2), transparent: true, opacity: 0.8 })); beam.position.copy(site).multiplyScalar(1.058); beam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), site.clone().normalize()); scene.add(beam);
    const people = Data.V.people, rated = Data.V.airRating;
    return {
      id: 'refuge', dur: 10, scene, cam, bloom: 0.7,
      cues: [],
      caps: [[0.5, 4.9, 'In an old mine in Sardinia, people build downward.'], [5.3, 9.6, `It is called Sotto. Its air plant is rated for ${rated}. ${people} go in.`]],
      hud: [[2.8, 10, () => readout([['REFUGE', 'SOTTO'], ['SITE', 'SOS ENATTOS, SARDINIA'], ['BUILT TO STAY SHUT', '20 years']])]],
      update(t) {
        e.u.uT.value = t;
        const k = smooth(0, 8, t);
        const dir = at(mix(-28, SARDINIA[0] - 3, k), mix(8, SARDINIA[1] - 11, k), 1).normalize();
        cam.position.copy(dir.multiplyScalar(mix(4.6, 2.35, k)));
        cam.lookAt(site.clone().multiplyScalar(k * 0.6));
        pin.scale.setScalar(1 + (t * 1.4 % 1) * 1.6); pin.visible = beam.visible = t > 2.4;
        return { mark: t > 3 ? { at: site, label: 'SOTTO', a: smooth(3, 3.6, t) } : null };
      }
    };
  }

  function shotImpact() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 16 / 9, 0.005, 1000);
    sky(scene, 17, 0.7);
    const hit = at(GULF[0], GULF[1], 1), up = hit.clone().normalize();
    const east = new T.Vector3(0, 1, 0).cross(up).normalize(), north = up.clone().cross(east);
    const e = earth(up.clone().multiplyScalar(0.35).addScaledVector(east, -0.85).addScaledVector(north, 0.35)); scene.add(e.g);
    const bolide = new T.Group(); scene.add(bolide);
    const rock = nucleus(0.012); bolide.add(rock);
    const glowA = sprite(bolide, 0xffa040, 0.13, 0.9), glowB = sprite(bolide, 0xffffff, 0.045, 1);
    const trail = tail(1800, 0.028, 0.65, [1.0, 0.55, 0.22], 0.03); scene.add(trail.p);
    const sunL = new T.DirectionalLight(0xfff0dd, 3); sunL.position.copy(east).multiplyScalar(-3).add(up); scene.add(sunL);
    const entry = hit.clone().addScaledVector(up, 1.05).addScaledVector(east, 0.8).addScaledVector(north, -0.35);
    // fireball dome, shock shell, debris thrown on arcs
    const dome = new T.Mesh(new T.SphereGeometry(1, 64, 48), shader(`uniform float uT, uA;${NOISE}
void main(){ vec3 V=normalize(cameraPosition-vW); float f=pow(max(dot(vN,V),0.0),0.7); float n=fbm(vP*4.0+vec3(0.0,-uT*1.6,0.0));
 vec3 c=mix(vec3(0.75,0.12,0.01),vec3(2.8,1.6,0.6),smoothstep(0.38,0.75,n)*f);
 gl_FragColor=vec4(c, uA*smoothstep(0.0,0.45,f)*(0.2+n*n*1.4)); }`, { uT: { value: 0 }, uA: { value: 0 } }, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    dome.position.copy(hit); scene.add(dome);
    const shock = new T.Mesh(new T.SphereGeometry(1, 64, 48), shader(`uniform float uA; void main(){ vec3 V=normalize(cameraPosition-vW); float f=pow(clamp(1.0-abs(dot(normalize(vN),V)),0.0,1.0),3.0); gl_FragColor=vec4(vec3(1.6,1.2,0.9)*f,uA*f); }`, { uA: { value: 0 } }, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    shock.position.copy(hit); scene.add(shock);
    const debris = cloud(2600); scene.add(debris.p);
    const seeds = []; for (let i = 0; i < debris.n; i++) { const a = hash(i) * 6.283, lat = 0.35 + hash(i + 1) * 0.8; const d = up.clone().multiplyScalar(Math.sin(lat)).addScaledVector(east, Math.cos(a) * Math.cos(lat)).addScaledVector(north, Math.sin(a) * Math.cos(lat)); seeds.push([d, 0.15 + Math.pow(hash(i + 2), 2) * 0.62, hash(i + 3)]); }
    const HIT = 5, p = new T.Vector3(), dirIn = entry.clone().sub(hit).normalize(), flameLight = new T.PointLight(0xff8030, 0, 4, 1.5); flameLight.position.copy(hit).multiplyScalar(1.1); scene.add(flameLight);
    return {
      id: 'impact', dur: 14, scene, cam, bloom: 0.62,
      cues: [[0.5, 'fall'], [HIT, 'impact']],
      caps: [[0.3, 4.2, '2043.'], [6.4, 10.5, 'The Persian Gulf.'], [10.9, 13.7, 'Inside Sotto, nobody sees it. They feel it.']],
      hud: [[0.5, HIT, t => '<div class="alarm">IMPACT</div>' + readout([['TIME TO CONTACT', Math.max(0, HIT - t).toFixed(1) + ' s'], ['SPEED', '52.8 km/s']])], [HIT + 1.2, 14, () => readout([['IMPACT POINT', '27° N, 51° E'], ['ENERGY', '3.2 × 10<sup>24</sup> J']])]],
      update(t) {
        e.u.uT.value = t;
        const fall = clamp(t / HIT, 0, 1), q = Math.pow(fall, 1.5), after = Math.max(0, t - HIT);
        p.copy(entry).lerp(hit, q); bolide.position.copy(p); bolide.visible = t < HIT;
        rock.rotation.set(t, t * 1.7, 0);
        const burn = smooth(0.55, 0.95, fall);
        glowA.scale.setScalar(0.05 + burn * 0.2); glowB.scale.setScalar(0.02 + burn * 0.07);
        trail.update(t * 5, p, dirIn, t < HIT ? 0.3 + burn * 1.4 : 0);
        e.u.uRing.value = after > 0 ? 0.02 + after * 0.17 + Math.sqrt(after) * 0.07 : -1;
        e.u.uCrater.value = after > 0 ? Math.min(1, after * 5) * (0.35 + 0.65 * Math.exp(-after * 0.45)) : 0;
        e.u.uSoot.value = smooth(1.5, 10, after) * 0.16; e.u.uFire.value = 1;
        const r = 0.02 + 0.3 * (1 - Math.exp(-after * 0.75));
        dome.scale.setScalar(r); dome.material.uniforms.uT.value = t; dome.material.uniforms.uA.value = after > 0 ? Math.exp(-after * 0.38) : 0;
        shock.scale.setScalar(0.03 + after * 0.32); shock.material.uniforms.uA.value = after > 0 ? Math.exp(-after * 0.8) * 0.9 : 0;
        for (let i = 0; i < debris.n; i++) {
          const s = seeds[i], tt = after * (0.5 + s[2] * 0.5) * 0.42, h = s[1] * tt - 0.5 * 0.11 * tt * tt;
          const v = debris.pos;
          v[i * 3] = hit.x + s[0].x * s[1] * tt - up.x * 0.5 * 0.11 * tt * tt;
          v[i * 3 + 1] = hit.y + s[0].y * s[1] * tt - up.y * 0.5 * 0.11 * tt * tt;
          v[i * 3 + 2] = hit.z + s[0].z * s[1] * tt - up.z * 0.5 * 0.11 * tt * tt;
          const cool = smooth(0, 6, after);
          debris.col[i * 3] = 2.6 - cool * 1.4; debris.col[i * 3 + 1] = 1.1 - cool * 0.75; debris.col[i * 3 + 2] = 0.35 - cool * 0.27;
          debris.alpha[i] = after > 0 && h > -0.02 ? Math.max(0, 1 - after / 9) * 0.8 : 0; debris.size[i] = 0.008 + s[2] * 0.014;
        }
        debris.dirty();
        flameLight.intensity = after > 0 ? 3 * Math.exp(-after * 0.3) : 0;
        // low over the horizon for the fall, then pulling back to see it spread
        const k = smooth(HIT + 1, 13, t);
        const near = hit.clone().addScaledVector(up, mix(0.62, 0.52, fall)).addScaledVector(north, -mix(1.25, 0.95, fall)).addScaledVector(east, -0.32);
        const far = hit.clone().addScaledVector(up, 2.5).addScaledVector(north, -1.15).addScaledVector(east, -0.7);
        cam.position.copy(near).lerp(far, k);
        cam.lookAt(p.copy(hit).addScaledVector(up, mix(0.26, 0.05, fall)).multiplyScalar(1 - k * 0.55));
        const jolt = after > 0 ? Math.exp(-after * 0.6) : 0;
        return { flash: after > 0 ? Math.exp(-after * 3.4) * 0.75 : 0, shake: jolt * 0.018 + burn * (t < HIT ? 0.004 : 0), split: jolt * 0.006 };
      }
    };
  }

  function shotDark() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 16 / 9, 0.01, 1000);
    sky(scene, 23, 0.4);
    const e = earth(new T.Vector3(0.85, 0.35, -0.1)); scene.add(e.g);
    const hit = at(GULF[0], GULF[1], 1);
    return {
      id: 'dark', dur: 10.5, scene, cam, bloom: 0.7,
      cues: [[0, 'wind', 11], [0.4, 'drone', 11], [2, 'lament']],
      caps: [[0.4, 5.2, 'The sky closes. For about two years it is too dark for anything green to grow.'], [5.6, 10, 'The doors are built to stay shut for twenty.']],
      update(t) {
        e.u.uT.value = 12 + t * 2; e.u.uRing.value = 3.1; e.u.uFire.value = 1 - smooth(0, 7, t) * 0.92; e.u.uCrater.value = 0.22 * (1 - smooth(0, 8, t));
        e.u.uSoot.value = 0.16 + smooth(0, 8.5, t) * 0.9; e.u.uLights.value = 1 - smooth(1, 7, t);
        const a = mix(34, 4, smooth(0, 10.5, t));
        cam.position.copy(at(a, mix(30, 36, t / 10.5), mix(3.3, 3.9, t / 10.5)));
        cam.lookAt(hit.clone().multiplyScalar(0.12 * (1 - t / 10.5)));
        return {};
      }
    };
  }

  function shotTitle() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 16 / 9, 0.1, 200);
    scene.background = new T.Color(0x040303);
    const embers = cloud(900); scene.add(embers.p);
    for (let i = 0; i < embers.n; i++) { embers.col[i * 3] = 1.8; embers.col[i * 3 + 1] = 0.7; embers.col[i * 3 + 2] = 0.2; }
    return {
      id: 'title', dur: 7.5, scene, cam, bloom: 0.9,
      cues: [[0.15, 'title']],
      big: [[0.2, 7.5, '<h1>SOTTO</h1><h2>YEAR ONE</h2><p>You hold the key.</p><small>A work of fiction. No such comet is known.</small>']],
      update(t) {
        for (let i = 0; i < embers.n; i++) {
          const q = (hash(i) + t * (0.02 + hash(i + 1) * 0.05)) % 1;
          embers.pos[i * 3] = (hash(i + 2) - 0.5) * 22 + Math.sin(t + i) * 0.2; embers.pos[i * 3 + 1] = q * 14 - 7; embers.pos[i * 3 + 2] = (hash(i + 3) - 0.5) * 8;
          embers.alpha[i] = (1 - q) * 0.8; embers.size[i] = 0.03 + hash(i + 4) * 0.08;
        }
        embers.dirty(true);
        cam.position.set(0, 0, mix(12, 9.5, t / 7.5)); cam.lookAt(0, 0, 0);
        return { flash: Math.exp(-Math.pow((t - 0.25) * 7, 2)) * 0.5 };
      }
    };
  }

  const FINAL = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uShake: { value: null }, uSplit: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uFade,uFlash,uSplit; uniform vec2 uShake; varying vec2 vUv;
vec3 aces(vec3 x){ const mat3 mi=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 mo=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
 x=mi*x; vec3 a=x*(x+0.0245786)-0.000090537; vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(mo*(a/b),0.0,1.0); }
float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 uv=vUv+uShake; vec2 d=(uv-0.5)*(uSplit+0.0012);
 vec3 c=vec3(texture2D(tDiffuse,uv+d).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-d).b);
 c=aces(c*1.5+uFlash*vec3(3.0,2.5,2.0)); c=pow(c,vec3(1.0/2.2));
 float l=dot(c,vec3(0.299,0.587,0.114));
 c*=mix(vec3(0.92,0.99,1.1),vec3(1.06,1.0,0.92),smoothstep(0.1,0.75,l));
 vec2 p=vUv-0.5; c*=mix(0.5,1.0,(1.0-smoothstep(0.28,0.9,length(p))));
 c+=(rnd(vUv+fract(uTime))-0.5)*0.035;
 gl_FragColor=vec4(c*uFade,1.0); }`
  };

  /* A single pixel with no valid value is spread by the glow into a black block: replace any with its neighbours. */
  const CLEAN = {
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
bool bad(vec3 c){ uvec3 e=floatBitsToUint(c)&uvec3(0x7f800000u); return any(equal(e,uvec3(0x7f800000u))); }
void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb;
 if(bad(c)){ vec2 px=1.0/vec2(textureSize(tDiffuse,0)); vec3 sum=vec3(0.0); float n=0.0;
  for(int i=0;i<4;i++){ vec3 q=texture2D(tDiffuse,vUv+px*2.0*vec2(i<2?float(i*2-1):0.0, i<2?0.0:float(i*2-5))).rgb; if(!bad(q)){ sum+=q; n+=1.0; } }
  c=sum/max(n,1.0); }
 gl_FragColor=vec4(clamp(c,0.0,16.0),1.0); }`          // past 16 the curve is white anyway; more only feeds the glow square blocks
  };

  function refill(box, html, before) {
    if (!before || before === 'x' || !html) return false;
    const next = document.createElement('div'); next.innerHTML = html;
    const a = box.querySelectorAll('*'), b = next.querySelectorAll('*');
    if (a.length !== b.length || [...a].some((e, i) => e.tagName !== b[i].tagName || e.className !== b[i].className)) return false;
    a.forEach((e, i) => { if (!e.children.length && e.textContent !== b[i].textContent) e.textContent = b[i].textContent; });
    return true;
  }
  let running = null;
  /* opts: {ident: bool, film: bool, done: fn} */
  function play(library, opts) {
    if (running) return;
    lib = library; T = lib.T;
    if (light()) NOISE = NOISE.replace('for(int i=0;i<5;i++)', 'for(int i=0;i<3;i++)');
    const root = document.createElement('div'); root.id = 'intro';
    root.innerHTML = '<canvas></canvas><div class="bars"></div><div class="mark" hidden><i></i><span></span></div><div class="mark second" hidden><i></i><span></span></div><div class="hud"></div><div class="cap" aria-live="polite"></div><div class="big"></div><button class="skip">Skip &nbsp;<kbd>space</kbd></button>';
    document.body.append(root);
    const $ = s => root.querySelector(s), canvas = $('canvas'), hud = $('.hud'), cap = $('.cap'), big = $('.big'), marks = root.querySelectorAll('.mark');
    let renderer, composer, pass, bloom, fin;
    const done = () => {
      // only this film may end itself: the surface of the last one is let go 0.7 s after it ends, and the browser reports that
      // loss later still; if the film had been started again by then, that report ended the new film's bookkeeping and left
      // its picture frozen over the menu, keys and all
      if (running !== root) return;
      running = null; cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', key, true); window.removeEventListener('resize', resized); clearTimeout(settle);
      Sound.cut();
      root.classList.add('out');
      if (opts.done) opts.done();
      setTimeout(() => {
        for (const s of shots) if (s) s.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        // the drawn map's canvas is large: let it go (it is painted again if the film is ever replayed)
        if (landTex && !running) { landTex.dispose(); landTex.image.width = landTex.image.height = 0; landTex = null; }
        // the shared pictures too, unless the film has been started again meanwhile and is drawing with them
        if (!running) for (const t of [dotTex, window.Assets.tex.earthDay, window.Assets.tex.earthNight]) if (t) t.dispose();
        if (composer) composer.dispose(); if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
        shots.length = 0; if (api.seek === seek) api.seek = null;          // or the last film's scenes are held until the next one
        root.remove();
      }, 700);
    };
    let frameId = 0, shots = [], dots = 1, drawn = 0;
    const makers = (opts.ident ? [shotIdent] : []).concat(opts.film ? [shotSurvey, shotComet, shotOrbit, shotAttempt, shotRefuge, shotImpact, shotDark, shotTitle] : []);
    // a key or the button leaves the ident, or the whole film
    const skip = () => { if (opts.ident && opts.film && index === 0) { clock = get(0).dur; return; } done(); };
    const key = e => { if ([' ', 'Escape', 'Enter'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); skip(); } };
    let index = 0, clock = 0, total = 0, last = performance.now(), fired = {}, capNow = '', hudNow = '', bigNow = '';
    let settle = 0, was = '';
    const resized = () => { clearTimeout(settle); settle = setTimeout(() => { if (running && was !== window.innerWidth + 'x' + window.innerHeight) { size(); if (shots[index]) draw(); } }, 220); };
    const size = () => {
      was = window.innerWidth + 'x' + window.innerHeight;
      const W = window.innerWidth, H = window.innerHeight, level = (window.Stage3D && window.Stage3D.quality) || 'high';
      let pr = level === 'ultra' ? Math.min(3, Math.sqrt(8.3e6 / (W * H))) : Math.min(window.devicePixelRatio || 1, Math.sqrt((level === 'low' ? 1.3e6 : 2.6e6) / (W * H)), 2);
      if (light()) pr = Math.min(window.devicePixelRatio || 1, Math.sqrt(4.8e5 / (W * H)));
      renderer.setPixelRatio(pr); renderer.setSize(W, H, false); composer.setPixelRatio(pr); composer.setSize(W, H);
      dots = H * pr / 720;
      for (const s of shots) if (s) { s.cam.aspect = W / H; s.cam.updateProjectionMatrix(); }
    };
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      renderer.toneMapping = T.NoToneMapping;
      const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: light() ? 2 : 4 });
      composer = new lib.EffectComposer(renderer, rt);
      pass = new lib.RenderPass(new T.Scene(), new T.PerspectiveCamera()); composer.addPass(pass);
      composer.addPass(new lib.ShaderPass(CLEAN));
      bloom = new lib.UnrealBloomPass(new T.Vector2(256, 256), 0.8, 0.55, 0.78); roundGlow(bloom, !light()); composer.addPass(bloom);
      if (light()) { const full = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => full(Math.round(w / 2), Math.round(h / 2)); }
      fin = new lib.ShaderPass(FINAL); fin.uniforms.uShake.value = new T.Vector2(); composer.addPass(fin);
    } catch (e) { console.warn('intro unavailable', e); root.remove(); if (opts.done) opts.done(); return; }
    running = root;
    shots = makers.map(() => null);
    const get = i => {
      if (!shots[i]) { const s = shots[i] = makers[i](); s.cam.aspect = window.innerWidth / window.innerHeight; s.cam.updateProjectionMatrix(); }
      return shots[i];
    };
    window.addEventListener('keydown', key, true); window.addEventListener('resize', resized);
    // a phone short of memory may take the drawing surface away: end the film then, rather than leave a blank frame up
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); done(); });
    $('.skip').onclick = skip;
    size(); Sound.begin();
    const v = {};
    const proj = (el, m, cam) => {
      el.hidden = !m || m.a <= 0.01;
      if (el.hidden) return;
      v.p = v.p || new T.Vector3(); v.p.copy(m.at).project(cam);
      if (v.p.z > 1) { el.hidden = true; return; }
      el.style.transform = `translate(${(v.p.x * 0.5 + 0.5) * window.innerWidth}px, ${(-v.p.y * 0.5 + 0.5) * window.innerHeight}px)`;
      el.style.opacity = m.a;
      if (el.lastChild.textContent !== m.label) el.lastChild.textContent = m.label;
    };
    function draw() {
      const s = get(index), t = Math.min(clock, s.dur - 0.001);
      for (const [when, name, arg] of s.cues || []) { const k = index + ':' + when + name; if (t >= when && !fired[k]) { fired[k] = true; Sound.cue(name, arg); } }
      const r = s.update(t) || {};
      s.cam.updateMatrixWorld();
      s.scene.traverse(o => { if (o.isPoints && o.material.uniforms && o.material.uniforms.uScale) o.material.uniforms.uScale.value = 600 * dots; });
      pass.scene = s.scene; pass.camera = s.cam; bloom.strength = s.bloom * (light() ? 0.7 : 1); bloom.threshold = light() ? 0.9 : 0.78;
      const u = fin.uniforms;
      u.uTime.value = total; u.uFade.value = smooth(0, 0.7, t) * (1 - smooth(s.dur - 0.55, s.dur, t));
      u.uFlash.value = r.flash || 0; u.uSplit.value = r.split || 0;
      u.uShake.value.set((Math.sin(total * 71) + Math.sin(total * 113)) * (r.shake || 0) * 0.5, (Math.sin(total * 89) + Math.sin(total * 131)) * (r.shake || 0) * 0.5);
      composer.render();
      const find = list => (list || []).find(c => t >= c[0] && t < c[1]);
      const c = find(s.caps), words = c ? c[2] : '';
      if (words !== capNow) { capNow = words; cap.innerHTML = words ? words.split(' ').map((w, i) => `<span style="animation-delay:${i * 0.055}s">${w}</span>`).join(' ') : ''; }
      const h = find(s.hud), panel = h ? h[2](t) : '';
      if (panel !== hudNow) { if (!refill(hud, panel, hudNow)) { hud.classList.toggle('fresh', !hudNow); hud.innerHTML = panel; } hudNow = panel; }
      const b = find(s.big), huge = b ? b[2] : '';
      if (huge !== bigNow) { bigNow = huge; big.innerHTML = huge; }
      proj(marks[0], r.mark, s.cam); proj(marks[1], r.mark2, s.cam);
      root.classList.toggle('cinema', s.id !== 'ident');
    }
    function frame(now) {
      // a phone is asked for thirty pictures a second, evenly
      if (light() && now - drawn < 30) { frameId = requestAnimationFrame(frame); return; }
      drawn = now;
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
      if (!document.hidden && !api.hold) { clock += dt; total += dt; }
      if (clock >= get(index).dur) {
        if (index + 1 >= makers.length) return done();
        index++; clock = 0; capNow = hudNow = bigNow = 'x';
        if (index === 1 && opts.ident) Sound.begin();
      }
      draw();
      frameId = requestAnimationFrame(frame);
    }
    const seek = api.seek = (i, t) => { if (!running) return; index = clamp(i, 0, makers.length - 1); clock = t; capNow = hudNow = bigNow = 'x'; draw(); };
    frameId = requestAnimationFrame(frame);
  }

  const api = window.Intro = { play, emblem, roundGlow, CLEAN, hold: false, seek: null, get active() { return !!running; } };
})();
