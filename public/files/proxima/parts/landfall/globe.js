/* Landfall's planet view: the model's cells drawn on a lit sphere, with smooth coasts, an ocean with a sun glint, ice, relief, a cloud shell,
   an atmosphere that scatters the red star's light (blue limb, orange terminator), the star with glare, and settlement lights on the night side.
   Reads state, never changes it. The star is on +X (the substellar point); cell (band b, sector s) sits at
   n = (cos th, sin th sin ph, -sin th cos ph), th = (b+0.5) DTH, ph = (s+0.5)/NS 2 pi. */
(function () {
  'use strict';
  const M = window.PlanetModel, { NB, NS, DTH } = M;
  const TAU = Math.PI * 2;
  let st = null, T = null, mat = null, clouds = null, atmo = null, lights = null, raycaster = null, flare = null, glare = null;
  let yaw = 0.0, pitch = 0.25, dist = 4.1, tYaw = 0, tPitch = 0.25, tDist = 4.1;
  const sph = new Float32Array(NB * NS * 3);
  for (let b = 0; b < NB; b++) for (let s = 0; s < NS; s++) {
    const th = (b + 0.5) * DTH, ph = (s + 0.5) / NS * TAU, i = (b * NS + s) * 3;
    sph[i] = Math.cos(th); sph[i + 1] = Math.sin(th) * Math.sin(ph); sph[i + 2] = -Math.sin(th) * Math.cos(ph);
  }
  const cellOf = (x, y, z) => {
    const th = Math.acos(Math.max(-1, Math.min(1, x))), sn = Math.sin(th);
    const ph = sn < 1e-4 ? 0 : (Math.atan2(y, -z) + TAU) % TAU;
    return Math.min(NB - 1, Math.floor(th / DTH)) * NS + Math.min(NS - 1, Math.floor(ph / TAU * NS));
  };
  const blurTmp = new Float32Array(NB * NS), dA = new Uint8Array(NB * NS * 4), dB = new Uint8Array(NB * NS * 4);
  let texA = null, texB = null;

  const NOISE = window.Gfx.NOISE;
  const SURF_V = 'varying vec3 vP; varying vec3 vW; void main(){ vP=position; vW=normalize((modelMatrix*vec4(position,1.0)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const SURF_F = `uniform sampler2D uA,uB; uniform vec3 uSun,uSunCol; uniform float uFlat,uSeed,uTime,uPt,uCloud,uTexW,uTexH,uAlarm; varying vec3 vP; varying vec3 vW;
${NOISE}
const float PI=3.14159265;
vec2 uvOf(vec3 n){ return vec2(atan(n.y,-n.z)/(2.0*PI), acos(clamp(n.x,-1.0,1.0))/PI); }
vec4 sA(vec2 uv){ return texture2D(uA, vec2(uv.x, clamp(uv.y,0.0,1.0))); }
void main(){
 vec3 n=normalize(vP); vec2 uv=uvOf(n);
 float wob=(fbm(n*9.0+uSeed)-0.5)*0.012; float wob2=(fbm(n*9.0+uSeed+4.0)-0.5)*0.012;
 vec2 uvw=uv+vec2(wob2/max(0.2,sin(uv.y*PI)),wob);
 vec4 a=sA(uvw); vec4 b=texture2D(uB, uvw);
 vec3 col; float spec=0.0; float rough=1.0; vec3 gn=vec3(0.0); float ice_n=0.0;
 float fine=fbm(n*26.0+uSeed)*0.5+fbm(n*70.0)*0.5;
 if(uFlat>0.5){ col=b.rgb*(0.82+0.3*fine); }
 else {
  float coast=(fine-0.5)*0.22;
  float wmask=smoothstep(0.46+coast,0.54+coast,a.r);
  float depth=smoothstep(0.55,1.0,a.r);
  vec3 shallow=vec3(0.07,0.30,0.38), deep=vec3(0.015,0.07,0.17);
  vec3 sea=mix(shallow,deep,depth);
  // land: the dilated rock colour with relief shading and life
  float relief=sA(uvw+vec2(0.0,0.004)).a-sA(uvw-vec2(0.0,0.004)).a;
  vec3 land=b.rgb*(0.8+0.5*fine)*(1.0+relief*1.6);
  float bio=a.b; vec3 green=mix(vec3(0.10,0.22,0.08),vec3(0.20,0.28,0.10),fine);
  land=mix(land,green,clamp(bio*1.25,0.0,0.92)*(0.55+0.45*fine));
  col=mix(land,sea,wmask); spec=wmask;
  // ice and snow, crisp edge broken by noise
  float ice=smoothstep(0.42+coast*1.2,0.58+coast*1.2,a.g);
  col=mix(col,vec3(0.86,0.9,0.96)*(0.78+0.3*fine),ice); spec=mix(spec,0.25,ice); ice_n=ice;
  // relief on land and ice: a bump from noise gradients, lit by the star, plus broad albedo patches (dark basalt plains, pale highlands)
  float lk=(1.0-wmask);
  if(lk>0.01){ vec3 q=n*9.0+uSeed; float h0=fbm(q)*0.6+fbm(q*3.1)*0.4; float e=0.06;
    float hx=fbm(q+vec3(e,0.0,0.0))*0.6+fbm((q+vec3(e,0.0,0.0))*3.1)*0.4, hy=fbm(q+vec3(0.0,e,0.0))*0.6+fbm((q+vec3(0.0,e,0.0))*3.1)*0.4, hz=fbm(q+vec3(0.0,0.0,e))*0.6+fbm((q+vec3(0.0,0.0,e))*3.1)*0.4;
    gn=vec3(hx-h0,hy-h0,hz-h0)/e*lk;
    float ptc=fbm(n*3.2+uSeed+9.0); float maria=smoothstep(0.52,0.66,ptc);
    col=mix(col,col*vec3(0.62,0.5,0.46),maria*lk*(1.0-ice)*(1.0-clamp(bio*1.25,0.0,0.9)));
    col*=mix(1.0,0.86+0.3*h0,lk*(1.0-ice)); }
 }
 vec3 L=normalize(uSun); vec3 N=normalize(vW); N=normalize(N-(gn-dot(gn,N)*N)*0.15);
 float d=dot(N,L); float lit=max(d,0.0); float term=smoothstep(-0.05,0.14,d);
 vec3 V=normalize(cameraPosition-vW); vec3 H=normalize(L+V);
 float sp=pow(max(dot(N,H),0.0),90.0)*spec*0.9*term; float fres=pow(1.0-max(dot(N,V),0.0),4.0)*spec*0.25*term;
 float amb=0.045+uPt*0.02;
 vec3 c=col*(uSunCol*(lit*term*2.6)+amb)+uSunCol*sp*1.25+vec3(0.45,0.6,1.0)*fres*uPt*lit;
 c+=col*vec3(0.035,0.06,0.15)*(1.0-term)*(0.7+0.6*ice_n);         // night side: cold starlight and aurora-glow on the ground, ice brightest
 // the sunset ring: light bent round the terminator by the air
 c+=col*vec3(0.9,0.28,0.1)*smoothstep(0.0,-0.28,d)*smoothstep(-0.35,-0.02,d)*uPt*0.22;
 gl_FragColor=vec4(c,1.0);
}`;

  function init(canvas) {
    st = Gfx.stage(canvas, { bloom: 0.62, radius: 0.6, thresh: 0.88, exposure: 1.2, fov: 34, samples: 2 }); T = st.T;
    st.scene.add(Gfx.stars(7000, 3000, 31, true));
    const mk = () => { const t = new T.DataTexture(new Uint8Array(NB * NS * 4), NS, NB, T.RGBAFormat); t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; };
    texA = mk(); texB = mk();
    mat = new T.ShaderMaterial({ vertexShader: SURF_V, fragmentShader: SURF_F, uniforms: { uA: { value: texA }, uB: { value: texB }, uSun: { value: new T.Vector3(1, 0, 0) }, uSunCol: { value: new T.Color(1.0, 0.62, 0.38) }, uFlat: { value: 0 }, uSeed: { value: 3.1 }, uTime: { value: 0 }, uPt: { value: 0.3 }, uCloud: { value: 0.3 }, uTexW: { value: NS }, uTexH: { value: NB }, uAlarm: { value: 0 } } });
    const surf = new T.Mesh(new T.SphereGeometry(1, 160, 110), mat); st.scene.add(surf);
    // clouds
    clouds = new T.Mesh(new T.SphereGeometry(1.011, 128, 90), new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uSun: mat.uniforms.uSun, uAmt: { value: 0.3 }, uT: { value: 0 }, uSeed: { value: 3.1 } },
      vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP=position; vW=normalize((modelMatrix*vec4(position,1.0)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uSun; uniform float uAmt,uT,uSeed; varying vec3 vP; varying vec3 vW; ${NOISE}
void main(){ vec3 n=normalize(vP); vec3 q=n*3.0+vec3(uT*0.006,0.0,uSeed); float f=fbm(q)*0.62+fbm(q*2.3+4.0)*0.38; float w=fbm(n*1.2+7.0)*0.4; f=f*0.8+w*0.4;
 float a=smoothstep(1.0-uAmt-0.14,1.0-uAmt+0.1,f); vec3 L=normalize(uSun); float d=dot(normalize(vW),L); float l=max(d,0.0)*smoothstep(-0.08,0.16,d);
 vec3 V=normalize(cameraPosition-vW); float edge=pow(1.0-max(dot(normalize(vW),V),0.0),2.0);
 vec3 c=vec3(1.0,0.82,0.7)*(l*1.5+0.05)+vec3(1.0,0.35,0.15)*smoothstep(0.0,-0.2,d)*smoothstep(-0.3,0.0,d)*0.2; gl_FragColor=vec4(c,a*0.82*(0.7+0.3*edge)); }`
    }));
    st.scene.add(clouds);
    // atmosphere: single scattering along the view ray, blue near the limb, orange at the terminator
    atmo = new T.Mesh(new T.SphereGeometry(1.1, 96, 64), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, uniforms: { uSun: mat.uniforms.uSun, uDens: { value: 0.4 }, uAlarm: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0); }',
      fragmentShader: `uniform vec3 uSun; uniform float uDens,uAlarm; varying vec3 vW;
void main(){
 vec3 ro=cameraPosition, rd=normalize(vW-ro); float Ra=1.1, Rp=1.0;
 float b=dot(ro,rd), c=dot(ro,ro)-Ra*Ra, disc=b*b-c; if(disc<0.0) discard;
 float s=sqrt(disc), t0=max(-b-s,0.0), t1=-b+s;
 float c2=dot(ro,ro)-Rp*Rp, d2=b*b-c2; if(d2>0.0 && -b-sqrt(d2)>0.0) t1=-b-sqrt(d2);
 vec3 L=normalize(uSun); float dt=(t1-t0)/14.0; vec3 sum=vec3(0.0); float od=0.0;
 vec3 beta=vec3(5.4,13.0,33.0)*0.55;                       // Rayleigh: blue scatters most
 for(int i=0;i<14;i++){ vec3 p=ro+rd*(t0+(float(i)+0.5)*dt); float h=(length(p)-Rp)/(Ra-Rp); float dens=exp(-h*5.0)*uDens; od+=dens*dt;
   float sd=dot(normalize(p),L); float sunDepth=exp(-max(0.0,0.9-sd)*3.2)*0.9+0.0; vec3 trans=exp(-beta*(od+sunDepth*0.7*dens*3.0)*1.0);
   float vis=smoothstep(-0.28,0.22,sd);
   sum+=beta*dens*dt*trans*vis*vec3(1.0,0.78,0.6); }
 float mu=dot(rd,L); float ph=0.75*(1.0+mu*mu)+0.35*pow(max(mu,0.0),8.0);
 vec3 col=sum*ph*3.2; col+=vec3(0.3,0.04,0.0)*uAlarm*od; gl_FragColor=vec4(col,clamp(max(col.r,max(col.g,col.b)),0.0,1.0)); }`
    }));
    st.scene.add(atmo);
    // the star, with a glare that blooms over the limb when it is behind the planet
    const star = Gfx.sun(0xff5a28, 14); star.position.set(300, 6, -30); st.scene.add(star);
    glare = Gfx.glow(0xff6a38, 80, 1.1); glare.position.copy(star.position); st.scene.add(glare);
    // settlement lights
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(64 * 3), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(64 * 3), 3)); g.setAttribute('size', new T.BufferAttribute(new Float32Array(64), 1)); g.setDrawRange(0, 0);
    lights = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: { value: 1 } },
      vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vC; uniform float uPx; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(size*uPx*4.2/(-mv.z),5.0,44.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); gl_FragColor=vec4(vC*(a*a*1.6+pow(a,6.0)*1.4),1.0); }' }));
    lights.frustumCulled = false; st.scene.add(lights);
    raycaster = new T.Raycaster();
    st.onFrame((dt, t) => {
      const k = 1 - Math.pow(0.0015, dt || 0.016);
      yaw += shortest(tYaw - yaw) * k; pitch += (tPitch - pitch) * k; dist += (tDist - dist) * k;
      const cp = Math.cos(pitch); st.camera.position.set(Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist); st.camera.lookAt(0, 0, 0);
      st.camera.updateMatrixWorld(); st.camera.updateProjectionMatrix(); lights.material.uniforms.uPx.value = st.h / 700;
      clouds.material.uniforms.uT.value = t; mat.uniforms.uTime.value = t; clouds.rotation.y += (dt || 0) * 0.004;
      const toStar = new T.Vector3().subVectors(star.position, st.camera.position).normalize(), fwd = new T.Vector3(); st.camera.getWorldDirection(fwd);
      glare.material.opacity = 1; glare.scale.setScalar(80 * (0.5 + 0.5 * Math.max(0, toStar.dot(fwd))));
    });
    // the stage clears the canvas when its box changes (a ResizeObserver in core/gfx.js); ours is registered after it, so it runs next in the same frame and redraws before the browser paints a blank one
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) new ResizeObserver(() => { if (canvas.parentElement.clientWidth > 2 && canvas.parentElement.clientHeight > 2 && st.wantRun) st.renderOnce(); }).observe(canvas.parentElement);
    st.start();
    return api;
  }
  const shortest = (d) => ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;

  /* write the cell data. colorFn(c) -> [r,g,b,spec] is used by the analytic overlays (flat); the surface view is made from the model's own arrays */
  function update(S, colorFn, flat) {
    for (let c = 0; c < NB * NS; c++) {
      const o = c * 4, type = S.cellType[c];
      dA[o] = type === 1 ? 255 : 0; dA[o + 1] = type === 2 ? 255 : type === 3 ? 150 : 0; dA[o + 2] = Math.min(255, S.bio[c] * 255); dA[o + 3] = Math.max(0, Math.min(255, S.elev[c] * 255));
    }
    // soften the water and ice masks (1-2-1 kernel, twice, wrapping round the sectors): a threshold on a blurred mask gives round coasts instead of 5 degree steps
    for (let pass = 0; pass < 2; pass++) for (const ch of [0, 1]) {
      const tmp = blurTmp;
      for (let b = 0; b < NB; b++) for (let s2 = 0; s2 < NS; s2++) { const o = (b * NS + s2) * 4 + ch; tmp[b * NS + s2] = (dA[(b * NS + (s2 + NS - 1) % NS) * 4 + ch] + 2 * dA[o] + dA[(b * NS + (s2 + 1) % NS) * 4 + ch]) / 4; }
      for (let b = 0; b < NB; b++) for (let s2 = 0; s2 < NS; s2++) { const up = tmp[Math.max(0, b - 1) * NS + s2], dn = tmp[Math.min(NB - 1, b + 1) * NS + s2]; dA[(b * NS + s2) * 4 + ch] = (up + 2 * tmp[b * NS + s2] + dn) / 4; }
    }
    for (let c = 0; c < NB * NS; c++) {
      const o = c * 4;
      if (flat) { const k = colorFn(c); dB[o] = k[0]; dB[o + 1] = k[1]; dB[o + 2] = k[2]; dB[o + 3] = 255; continue; }
      // land colour, filled into water cells from their land neighbours so that coasts do not blend with blue
      let r, g, b;
      if (S.cellType[c] !== 1) { const e = S.elev[c]; const t = Math.max(0, Math.min(1, (e - 0.35) * 2.2)); r = 128 + 40 * t; g = 108 + 38 * t; b = 84 + 28 * t; }
      else {
        const bb = (c / NS) | 0, ss = c % NS; let n = 0; r = g = b = 0;
        for (let db = -2; db <= 2; db++) for (let ds = -2; ds <= 2; ds++) { const b2 = bb + db; if (b2 < 0 || b2 >= NB) continue; const c2 = b2 * NS + ((ss + ds + NS) % NS); if (S.cellType[c2] !== 1) { n++; const t = Math.max(0, Math.min(1, (S.elev[c2] - 0.35) * 2.2)); r += 128 + 40 * t; g += 108 + 38 * t; b += 84 + 28 * t; } }
        if (n) { r /= n; g /= n; b /= n; } else { r = 100; g = 84; b = 70; }
      }
      dB[o] = r; dB[o + 1] = g; dB[o + 2] = b; dB[o + 3] = 255;
    }
    texA.image.data.set(dA); texB.image.data.set(dB); texA.needsUpdate = true; texB.needsUpdate = true;
    mat.uniforms.uFlat.value = flat ? 1 : 0;
    const pt = Math.min(1.6, S.diag.ptot || 0);
    mat.uniforms.uPt.value = pt;
    atmo.material.uniforms.uDens.value = 0.05 + pt * 0.65; atmo.material.uniforms.uAlarm.value = S.flareNow > 0 ? 1 : 0;
    clouds.material.uniforms.uAmt.value = flat ? 0 : Math.max(0.03, Math.min(0.55, 0.06 + 0.4 * Math.min(1.2, S.W || 0) * Math.min(1, pt * 1.3)));
    const pos = lights.geometry.attributes.position.array, col = lights.geometry.attributes.color.array, sz = lights.geometry.attributes.size.array; let n = 0;
    if (S.colony) for (const W of S.colony.settlements) {
      if (n >= 64) break; const i = W.cell * 3, r = 1.003;
      pos[n * 3] = sph[i] * r; pos[n * 3 + 1] = sph[i + 1] * r; pos[n * 3 + 2] = sph[i + 2] * r;
      const f = W.lost ? 0.2 : 1; col[n * 3] = 1.5 * f; col[n * 3 + 1] = 0.9 * f; col[n * 3 + 2] = 0.38 * f; sz[n] = 5 + Math.min(10, Math.sqrt(Math.max(0, W.pop)) / 14);
      n++;
    }
    lights.geometry.setDrawRange(0, n); for (const k of ['position', 'color', 'size']) lights.geometry.attributes[k].needsUpdate = true;
    st.grade.uniforms.uAlarm.value = S.flareNow > 0 ? 0.55 : 0;
  }

  /* screen position of a cell, in client pixels; front is how much it faces the camera (0..1) */
  function project(c) {
    const i = c * 3, p = new T.Vector3(sph[i], sph[i + 1], sph[i + 2]);
    const face = p.clone().normalize().dot(st.camera.position.clone().normalize());
    const lim = 1 / Math.max(1.0001, st.camera.position.length());
    const r = st.canvas.getBoundingClientRect(); p.project(st.camera);
    return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height, front: face > lim ? Math.min(1, (face - lim) / 0.12) : 0 };
  }
  function pick(cx, cy) {
    const r = st.canvas.getBoundingClientRect(), nx = (cx - r.left) / r.width * 2 - 1, ny = -((cy - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera({ x: nx, y: ny }, st.camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction, b = o.dot(d), c = o.dot(o) - 1, disc = b * b - c; if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc); if (t < 0) return -1;
    return cellOf(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
  }
  function lookAtCell(c, instant) {
    const i = c * 3, x = sph[i], y = sph[i + 1], z = sph[i + 2];
    tYaw = Math.atan2(x, z); tPitch = Math.max(-1.3, Math.min(1.3, Math.asin(y)));
    if (instant) { yaw = tYaw; pitch = tPitch; }
  }
  function drag(dx, dy) { tYaw -= dx * 0.0062 * Math.min(1.4, dist / 4); tPitch = Math.max(-1.35, Math.min(1.35, tPitch + dy * 0.0062 * Math.min(1.4, dist / 4))); yaw = tYaw; pitch = tPitch; }
  function zoom(f) { tDist = Math.max(1.45, Math.min(6, tDist * f)); }
  const home = () => { tDist = 4.1; }
  const api = { init, update, project, pick, lookAtCell, drag, zoom, get dist() { return dist; }, get st() { return st; }, start() { if (!st) return; st.renderOnce(); st.start(); }, stop() { if (st) st.stop(); },
    // size() clears the drawing buffer, so it only runs when the box really changed, and it redraws at once: the last picture stays until the new one is on screen
    size() { if (!st) return; const par = st.canvas.parentElement; if (par && par.clientWidth > 2 && par.clientWidth === st.w && par.clientHeight === st.h) return; st.size(); st.renderOnce(); },
    // compile the shaders and upload the textures while the title is up, so the first press of Planet does not stall: one frame into the (hidden, tiny) canvas
    warm(S, colorFn) { if (!st || warmed) return; warmed = true; update(S, colorFn || (() => [128, 108, 84, 255]), false); st.renderOnce(); } };
  let warmed = false;
  window.LandfallGlobe = api;
})();
