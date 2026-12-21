/* Landfall: the settlement picture, part 1. Terrain (PBR height field), water, sky with a red star and aurora, light, camera, picking,
   the painted ground (roads, zones), vegetation. Pictures only: reads the settlement W, never changes it.
   1 unit = 1 tile = 6 m. World x = tile x - 48, world z = tile y - 48, world y = height (tile units). */
(function () {
  'use strict';
  const Sx = window.Settle, N = Sx.N, G = Sx.G, OFF = Sx.OFF, V = G + 1;
  const LS = window.LScene = { N, ctx: null };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const PX = (window.Mobile && window.Mobile.phone) ? 20 : (window.Mobile && window.Mobile.touch) ? 26 : 32;   // TUNING: painted ground, pixels per tile (96 tiles: 1920 to 3072 px square)
  let T, lib, st, W = null, sunLight, hemi, sky, terrain, water, paint, paintCtx, paintTex, veg, vegData, heightTex, groundSet = false;
  const U = { uNight: { value: 0 }, uTime: { value: 0 }, uOver: { value: null }, uOverAmt: { value: 0 }, uSunDir: { value: null }, uBio: { value: 0 }, uSnow: { value: 0 }, uFrozen: { value: 0 }, uPaint: { value: null }, uHeight: { value: null }, uPt: { value: 0.6 }, uFrost: { value: 0 }, uLight: { value: null }, uAurora: { value: 0.6 }, uDust: { value: 0 } };
  const cam = { tx: 0, tz: 0, yaw: -0.6, pitch: 0.62, dist: 58, gx: 0, gz: 0, gyaw: -0.6, gpitch: 0.62, gdist: 58 };
  const sunState = { hour: 8, elev: 8, az: 0 };

  /* ----------------- shared shader pieces: world position, night, overlay map ----------------- */
  const COMMON_V = `varying vec3 vWp; varying float vLY;`;
  function patch(mat, o) {
    o = o || {};
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uOver = U.uOver; sh.uniforms.uOverAmt = U.uOverAmt; sh.uniforms.uNight = U.uNight; sh.uniforms.uTime = U.uTime; sh.uniforms.uLight = U.uLight; sh.uniforms.uAurora = U.uAurora; sh.uniforms.uDust = U.uDust;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON_V + (o.vtx || ''))
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vLY = transformed.y; vWp = (modelMatrix * ' + (o.inst === false ? '' : '') + 'vec4(transformed,1.0)).xyz;' + '\n#ifdef USE_INSTANCING\n vWp = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON_V + '\nuniform sampler2D uOver, uLight; uniform float uOverAmt, uNight, uTime, uAurora, uDust;\n' + (o.fragHead || ''));
      if (o.spill !== false) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec2 lu=(vWp.xz+48.0)/96.0; if(lu.x>0.0&&lu.y>0.0&&lu.x<1.0&&lu.y<1.0){ vec3 lc=texture2D(uLight,lu).rgb; totalEmissiveRadiance += diffuseColor.rgb*lc*uNight*' + (o.spill === "wall" ? '0.5*exp(-max(vLY,0.0)*1.8)' : '0.95') + '; } }');
      if (o.apply) o.apply(sh);
      if (o.over !== false) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `
 { vec2 ou=(vWp.xz+48.0)/96.0; if(uOverAmt>0.001 && ou.x>0.0 && ou.y>0.0 && ou.x<1.0 && ou.y<1.0){ vec4 ov=texture2D(uOver,ou); float lum=dot(gl_FragColor.rgb,vec3(.3,.5,.2)); vec3 base=vec3(lum)*.55; gl_FragColor.rgb=mix(gl_FragColor.rgb, mix(base, ov.rgb*(0.3+0.9*clamp(lum*1.4,0.0,1.0)), ov.a), uOverAmt*${o.overK || '0.85'}); } else if(uOverAmt>0.001){ gl_FragColor.rgb=mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb,vec3(.3,.5,.2)))*.4, uOverAmt*.8); } }
 #include <dithering_fragment>`);
      if (o.after) o.after(sh);
    };
    mat.customProgramCacheKey = () => (o.key || 'p') + (o.over === false ? 'n' : '');
    return mat;
  }
  LS.patch = patch; LS.U = U;

  /* ----------------- init ----------------- */
  function init(canvas, gfx) {
    lib = gfx.lib; T = gfx.T;
    st = gfx.stage(canvas, { bloom: 0.62, radius: 0.55, thresh: 0.88, exposure: 1.18, fov: 38, samples: 2, pixels: 2.4e6 });
    st.renderer.shadowMap.enabled = true; st.renderer.shadowMap.type = T.PCFSoftShadowMap;
    st.scene.fog = new T.FogExp2(0x2a1410, 0.0036);
    U.uSunDir.value = new T.Vector3(0, 0.3, 1);
    { const bl = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); bl.needsUpdate = true; U.uLight.value = bl; }
    LS.ctx = { st, T, lib };
    makeSky(); makeLights(); makeTerrain(); makeHorizon(); makeWater(); makePaint(); makeWeather();
    st.onFrame(frame);
    return LS;
  }

  function makeSky() {
    const geo = new T.SphereGeometry(900, 48, 32);
    sky = new T.Mesh(geo, new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { uSun: U.uSunDir, uNight: U.uNight, uTime: U.uTime, uPt: U.uPt, uAurora: { value: 0.6 }, uStar: { value: 1.0 }, uSize: { value: 0.0297 }, uHaze: { value: new T.Color(0x6a2a18) } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*p; gl_Position.z=gl_Position.w*0.99999; }',
      fragmentShader: `uniform vec3 uSun,uHaze; uniform float uNight,uTime,uPt,uAurora,uStar,uSize; varying vec3 vD;
${window.Gfx.NOISE}
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
 vec3 d=normalize(vD); float h=d.y, mu=dot(d,normalize(uSun)); float alt=uSun.y;
 float day=smoothstep(-0.12,0.22,alt); float thick=clamp(uPt,0.04,1.3);
 // the star: a disc of 1.7 degrees (red dwarf seen from the habitable zone), with a corona
 float disc=smoothstep(uSize*0.5+0.0016,uSize*0.5-0.0016,acos(clamp(mu,-1.0,1.0)));
 vec3 starCol=vec3(1.0,0.36,0.14);
 vec3 col=vec3(0.0);
 // atmosphere: red-black zenith, a long amber-red glow along the horizon on the star side, thin air shows more stars
 vec3 zen=mix(vec3(0.004,0.005,0.012), vec3(0.05,0.035,0.11), thick*0.8);
 vec3 hor=mix(vec3(0.06,0.03,0.04), vec3(0.95,0.34,0.12), 0.35+0.65*pow(max(mu*0.5+0.5,0.0),2.0));
 float hz=exp(-abs(h)*mix(9.0,3.4,thick));
 col=zen*(0.25+0.75*day)+hor*hz*thick*(0.15+0.95*day)*(0.6+0.8*max(mu,0.0));
 col+=starCol*pow(max(mu,0.0),mix(300.0,40.0,thick))*(1.3+4.0*thick)*day;       // glare
 col+=starCol*pow(max(mu,0.0),6.0)*0.35*thick*day;
 col+=starCol*disc*mix(40.0,12.0,thick*0.8)*step(-0.02,h+0.04);
 // stars and a faint band, brighter when the sun is down or the air is thin
 float vis=clamp((1.0-day*0.92)*(1.1-thick*0.7),0.0,1.0)*uStar;
 { vec3 q=d*140.0; vec3 c=floor(q); float r=h31(c); float sz=smoothstep(0.985,1.0,r); vec3 f=fract(q)-0.5; float tw=0.75+0.25*sin(uTime*(2.0+r*5.0)+r*40.0); col+=vec3(1.0,0.9,0.85)*sz*smoothstep(0.5,0.0,length(f))*tw*(1.0+3.0*h31(c+7.0))*vis*1.4;
   vec3 q2=d*60.0; vec3 c2=floor(q2); float r2=h31(c2+3.1); col+=vec3(0.9,0.95,1.0)*smoothstep(0.97,1.0,r2)*smoothstep(0.45,0.0,length(fract(q2)-0.5))*vis*0.9;
   float band=exp(-pow(dot(d,normalize(vec3(0.3,0.8,-0.5))),2.0)*14.0); col+=vec3(0.07,0.06,0.1)*band*(0.5+fbm(d*7.0))*vis; }
 // aurora curtains to the night side of the sky
 { float a=atan(d.x,d.z); float up=smoothstep(0.02,0.18,h)*smoothstep(0.75,0.25,h);
   float wob=fbm(vec3(a*2.2,uTime*0.05,3.0))*2.0-1.0; float curtain=0.0;
   for(int k=0;k<3;k++){ float fk=float(k); float ph=a*(3.0+fk*1.7)+wob*3.0+uTime*(0.10+0.03*fk); curtain+=pow(abs(sin(ph)),6.0)*(0.7-0.15*fk); }
   float ray=0.55+0.45*fbm(vec3(a*30.0,h*4.0,uTime*0.12));
   vec3 ac=mix(vec3(0.15,1.0,0.45),vec3(0.8,0.2,0.9),smoothstep(0.1,0.5,h+wob*0.1)); col+=ac*curtain*up*ray*uAurora*(0.2+0.8*(1.0-day))*1.15; }
 // below the horizon: the ground's haze
 col=mix(col,uHaze*(0.3+0.7*day),smoothstep(0.0,-0.12,h));
 gl_FragColor=vec4(col,1.0); }`
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; st.scene.add(sky);
  }

  function makeLights() {
    sunLight = new T.DirectionalLight(0xff8a50, 3.4); sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048); sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.12;
    const sc = sunLight.shadow.camera; sc.near = 1; sc.far = 420; sc.left = sc.bottom = -60; sc.right = sc.top = 60;
    st.scene.add(sunLight, sunLight.target);
    hemi = new T.HemisphereLight(0x5a4a8a, 0x3a1a10, 0.7); st.scene.add(hemi);
  }

  /* ----------------- terrain ----------------- */
  function loadTex(url, srgb, repeat) {
    const t = new T.TextureLoader().load(url, (tx) => { tx.needsUpdate = true; });
    t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function makeTerrain() {
    const geo = new T.PlaneGeometry(G, G, G, G); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('aSuit', new T.BufferAttribute(new Float32Array(V * V), 1));
    geo.setAttribute('aCav', new T.BufferAttribute(new Float32Array(V * V), 1));
    const S = 'assets/surf1k/';        // 1024 px diffuse, 512 px normal and roughness copies of assets/surf (made for the page: 1.0 MB instead of 2.0 MB)
    // SOURCE: Poly Haven CC0. concrete_floor_worn is the fine grain of sand and gravel; rock_face_03 is bedrock and boulders. No sand scan is in assets/surf (no downloads), so dunes are made in the shader.
    const tg = { d: loadTex(S + 'concrete_floor_worn_001_diff.jpg', true), n: loadTex(S + 'concrete_floor_worn_001_nor_gl.jpg'), r: loadTex(S + 'concrete_floor_worn_001_rough.jpg') };
    const tr = { d: loadTex(S + 'rock_face_03_diff.jpg', true), n: loadTex(S + 'rock_face_03_nor_gl.jpg'), r: loadTex(S + 'rock_face_03_rough.jpg') };
    paint = null;
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    patch(mat, {
      key: 'terrain2', overK: '0.8', spill: 'ground',
      vtx: 'attribute float aSuit; attribute float aCav; varying float vSuit; varying float vCav; varying vec3 vWn;',
      fragHead: `varying float vSuit; varying float vCav; varying vec3 vWn; uniform sampler2D uG,uGN,uGR,uR,uRN,uRR,uPaint; uniform float uBio,uSnow,uFrozen,uFrost; uniform vec3 uSunDir;
vec3 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 w=pow(abs(n),vec3(4.0)); w/=w.x+w.y+w.z; return texture2D(t,p.zy*s).rgb*w.x+texture2D(t,p.xz*s).rgb*w.y+texture2D(t,p.xy*s).rgb*w.z; }
float th2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float tn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th2(i),th2(i+vec2(1,0)),f.x),mix(th2(i+vec2(0,1)),th2(i+vec2(1,1)),f.x),f.y); }
float tf3(vec2 p){ return (tn2(p)*0.5+tn2(p*2.03+7.1)*0.25+tn2(p*4.1+3.3)*0.125)/0.875; }
vec3 tpw; vec3 paintEm;`,
      apply: (sh) => {
        Object.assign(sh.uniforms, { uG: { value: tg.d }, uGN: { value: tg.n }, uGR: { value: tg.r }, uR: { value: tr.d }, uRN: { value: tr.n }, uRR: { value: tr.r }, uPaint: U.uPaint, uBio: U.uBio, uSnow: U.uSnow, uFrozen: U.uFrozen, uFrost: U.uFrost, uSunDir: U.uSunDir });
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSuit=aSuit; vCav=aCav; vWn=normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
 vec3 wn=normalize(vWn); vec2 wp=vWp.xz; float slope=1.0-wn.y;
 float cav=clamp(vCav,-1.0,1.0);
 float away=smoothstep(12.0,32.0,length(wp));                                   // bedrock stays out of the landing basin
 float reg=tf3(wp*0.045), mid=tf3(wp*0.19+11.0), fine=texture2D(uG,wp*0.11).r*0.55+texture2D(uG,wp*0.017).r*0.45;
 float rockPatch=smoothstep(0.62,0.80,tf3(wp*0.06+20.0))*away;
 float steep=smoothstep(0.14,0.30,slope);
 float rockK=clamp(max(steep,rockPatch*0.9),0.0,1.0);
 // sand and dust: iron-oxide regolith, pale dust in hollows, dark basalt gravel on ridges and in patches
 vec3 sand=mix(vec3(0.46,0.24,0.15),vec3(0.60,0.34,0.22),smoothstep(0.30,0.68,reg));
 sand=mix(sand,vec3(0.72,0.50,0.38),smoothstep(0.68,0.92,tf3(wp*0.08+3.0))*0.8);       // pale bands
 sand=mix(sand,vec3(0.15,0.10,0.09),smoothstep(0.60,0.80,mid)*0.75);                    // basalt gravel
 sand=mix(sand,vec3(0.74,0.52,0.40),clamp(cav*1.8,0.0,1.0)*0.55);                       // dust settles in hollows
 sand=mix(sand,vec3(0.18,0.12,0.10),clamp(-cav*1.6,0.0,1.0)*0.45);                      // wind strips ridges
 // dunes: long bands with a pale windward face, and fine ripples on top
 vec2 wd=normalize(vec2(0.83,0.56)); float wph=dot(wp,wd)*0.42+(reg-0.5)*7.0+(mid-0.5)*1.2;
 float dunes=smoothstep(0.25,0.85,tf3(wp*0.035+vec2(8.0,2.0)))*(1.0-rockK);
 float band=sin(wph); float dband=cos(wph);
 sand*=1.0+dunes*(0.20*band);
 float ripW=dot(wp,wd)*7.5+(mid-0.5)*10.0; float rip=sin(ripW); float ripAmp=dunes*(1.0-steep)*smoothstep(0.35,0.7,mid);
 sand*=1.0+0.10*rip*ripAmp;
 vec3 gcol=sand*(0.55+0.95*fine);
 vec3 rcol=tri(uR,vWp,wn,0.09)*vec3(1.55,1.05,0.82);
 rcol=mix(rcol,rcol*vec3(0.55,0.5,0.5),smoothstep(0.35,0.7,tf3(wp*0.3+5.0))*0.6);        // darker strata
 vec3 base=mix(gcol,rcol,rockK);
 base*=1.0-clamp(cav,0.0,1.0)*0.30*rockK;
 // life
 float green=uBio*smoothstep(0.1,0.7,vSuit)*(1.0-steep)*(0.55+0.45*texture2D(uG,wp*0.05).r);
 vec3 gr=mix(vec3(0.07,0.15,0.06),vec3(0.18,0.2,0.07),texture2D(uG,wp*0.3).r);
 base=mix(base,gr,clamp(green*1.2,0.0,0.92));
 // snow where it is cold everywhere; frost on the faces turned from the star and in the hollows
 float snow=smoothstep(0.35,0.8,uSnow*(0.6+vWp.y*0.04+0.3*texture2D(uG,wp*0.04).r))*(1.0-steep*0.6);
 float aw=1.0-smoothstep(0.05,0.6,dot(wn,normalize(uSunDir)));   // the sun here never climbs high, so flat ground is only mildly lit: frost needs the wide ramp
 float frost=clamp(uFrost*1.9*max(aw,0.45)*(0.5+0.5*smoothstep(-0.1,0.5,cav+(mid-0.5)*0.8+(1.0-wn.y)*0.6))*smoothstep(0.12,0.42,reg+0.3*fine),0.0,0.85);
 base=mix(base,vec3(0.80,0.86,0.93)*(0.72+0.4*fine),clamp(max(snow,frost),0.0,1.0)*0.92);
 // dust storm veil on the ground
 base=mix(base,vec3(0.55,0.32,0.20),uDust*0.22);
 // painted ground: roads, zones, foundations
 vec2 pu=(vWp.xz+48.0)/96.0; float pcA=0.0; paintEm=vec3(0.0); if(pu.x>0.0&&pu.y>0.0&&pu.x<1.0&&pu.y<1.0){ vec4 pc=texture2D(uPaint,pu); vec3 pq=pc.a>0.004?clamp(pc.rgb/pc.a,0.0,1.0):vec3(0.0); pq=mix(pq/12.92,pow((pq+0.055)/1.055,vec3(2.4)),step(0.04045,pq)); base=mix(base,pq,pc.a); pcA=pc.a; paintEm=pq*pc.a*uNight*0.085; }
 // surface relief for the normal: grain, ripples, dune faces, rock
 { vec3 gn=texture2D(uGN,wp*0.11).xyz*2.0-1.0; vec3 rn=tri(uRN,vWp,wn,0.09)*2.0-1.0;
   tpw=vec3(gn.x,0.0,gn.y)*0.42*(1.0-rockK)+vec3(rn.x,0.0,rn.y)*0.8*rockK;
   tpw+=vec3(wd.x,0.0,wd.y)*(cos(ripW)*0.10*ripAmp+dband*0.055*dunes); tpw*=(1.0-pcA); }
 diffuseColor.rgb*=base;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness*mix(texture2D(uGR,vWp.xz*0.11).r*0.5+0.55,tri(uRR,vWp,wn,0.09).r*0.4+0.6,rockK);
 roughnessFactor=mix(roughnessFactor,0.55,max(snow,frost)*0.6);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += paintEm;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4(tpw,0.0)).xyz);');
      }
    });
    terrain = new T.Mesh(geo, mat); terrain.receiveShadow = true; terrain.castShadow = false; terrain.frustumCulled = false;
    st.scene.add(terrain);
  }
  function buildHeights() {
    const p = terrain.geometry.attributes.position, s = terrain.geometry.attributes.aSuit, cv = terrain.geometry.attributes.aCav, H = W.H;
    const at = (i, j) => H[clamp(j, 0, V - 1) * V + clamp(i, 0, V - 1)];
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i, h = H[k];
      p.setXYZ(k, i - OFF - 48, h, j - OFF - 48);
      const hx = H[j * V + Math.min(V - 1, i + 1)] - H[j * V + Math.max(0, i - 1)], hz = H[Math.min(V - 1, j + 1) * V + i] - H[Math.max(0, j - 1) * V + i];
      const slope = Math.hypot(hx, hz) * 0.5;
      s.setX(k, clamp(1 - slope * 0.9, 0, 1) * (h < -0.5 ? 0 : 1) * sm(-0.3, 1.2, h) * (1 - sm(10, 20, h)));
      // cavity: how far the ground sits below the mean of the ring two tiles out (hollows positive, ridges negative)
      const ring = (at(i - 2, j) + at(i + 2, j) + at(i, j - 2) + at(i, j + 2) + at(i - 2, j - 2) + at(i + 2, j + 2) + at(i - 2, j + 2) + at(i + 2, j - 2)) / 8;
      cv.setX(k, clamp((ring - h) * 0.9, -1, 1));
    }
    p.needsUpdate = true; s.needsUpdate = true; cv.needsUpdate = true; terrain.geometry.computeVertexNormals();
    const d = new Float32Array(V * V * 4); for (let k = 0; k < V * V; k++) d[k * 4] = H[k];
    if (heightTex) heightTex.dispose();
    heightTex = new T.DataTexture(d, V, V, T.RGBAFormat, T.FloatType); heightTex.minFilter = heightTex.magFilter = T.LinearFilter; heightTex.needsUpdate = true;
    U.uHeight.value = heightTex;
  }

  /* ----------------- the far country (G9): a square ring of dunes and ridges from the edge of the terrain out to 880 tiles. Its inner edge shares the terrain's
     vertices and heights, so there is no seam; the fog does the rest (nearer ridges are darker, farther ones go to haze) ----------------- */
  let horizon = null; const HZ = { R: 22, M: (window.Mobile && window.Mobile.phone) ? 96 : 192, HALF: 96, FAR: 880 };
  const hv2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn2 = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (hv2(xi, yi, s) * (1 - u) + hv2(xi + 1, yi, s) * u) * (1 - v) + (hv2(xi, yi + 1, s) * (1 - u) + hv2(xi + 1, yi + 1, s) * u) * v; };
  const fb2 = (x, y, s) => vn2(x, y, s) * 0.55 + vn2(x * 2.1, y * 2.1, s + 1) * 0.3 + vn2(x * 4.3, y * 4.3, s + 2) * 0.15;
  function makeHorizon() {
    const { R, M, HALF, FAR } = HZ, per = 4 * M, count = (R + 1) * per, pos = new Float32Array(count * 3), idx = [];
    for (let r = 0; r <= R; r++) { const dd = HALF + (FAR - HALF) * Math.pow(r / R, 2.3); for (let i = 0; i < per; i++) {
      const u = i / per * 4, side = Math.floor(u), f = u - side; let x, z;
      if (side === 0) { x = -dd + 2 * dd * f; z = -dd; } else if (side === 1) { x = dd; z = -dd + 2 * dd * f; } else if (side === 2) { x = dd - 2 * dd * f; z = dd; } else { x = -dd; z = dd - 2 * dd * f; }
      const o = (r * per + i) * 3; pos[o] = x; pos[o + 2] = z; } }
    for (let r = 0; r < R; r++) for (let i = 0; i < per; i++) { const a = r * per + i, b = r * per + (i + 1) % per, c = (r + 1) * per + i, d = (r + 1) * per + (i + 1) % per; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3), 3)); g.setIndex(idx);
    horizon = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })); horizon.frustumCulled = false; horizon.receiveShadow = false; horizon.renderOrder = -1; st.scene.add(horizon);
  }
  function updateHorizon() {
    if (!horizon || !W) return; const { R, M, HALF, FAR } = HZ, per = 4 * M, p = horizon.geometry.attributes.position, c = horizon.geometry.attributes.color, seed = (W.seed | 0) + 11;
    const edge = new Float32Array(per);
    for (let i = 0; i < per; i++) { const x = p.getX(i), z = p.getZ(i); edge[i] = Sx.hAt(W, clamp(x + 48, -OFF + 0.01, N + OFF - 0.01), clamp(z + 48, -OFF + 0.01, N + OFF - 0.01)); }
    for (let r = 0; r <= R; r++) for (let i = 0; i < per; i++) {
      const k = r * per + i, x = p.getX(k), z = p.getZ(k), dd = Math.max(Math.abs(x), Math.abs(z)), f = (dd - HALF) / (FAR - HALF);
      const blend = sm(0, 0.05, f);                                                // the first few rings keep the terrain's own shape
      const dunes = 2.2 + 7 * fb2(x / 70, z / 70, seed) + 3 * Math.sin((x * 0.83 + z * 0.56) * 0.06 + fb2(x / 120, z / 120, seed + 3) * 5);
      const rid = Math.pow(Math.max(0, 1 - Math.abs(2 * fb2(x / 330, z / 330, seed + 7) - 1)), 2.2), mt = 160 * rid * sm(0.06, 0.55, f) * (0.5 + fb2(x / 140, z / 140, seed + 9));
      const h = edge[i] * (1 - blend) + (dunes + mt) * blend; p.setY(k, h);
      const cv = fb2(x / 40, z / 40, seed + 5), hi = clamp(mt / 90, 0, 1), rock = clamp(hi * 1.3 + (cv - 0.5) * 0.5, 0, 1);
      const sr = 0.50 + 0.14 * cv, sg = 0.28 + 0.09 * cv, sb = 0.19 + 0.06 * cv, strata = 0.88 + 0.12 * Math.sin(h * 0.55);
      c.setXYZ(k, (sr * (1 - rock) + 0.30 * rock) * strata, (sg * (1 - rock) + 0.19 * rock) * strata, (sb * (1 - rock) + 0.17 * rock) * strata);
    }
    hzBase = new Float32Array(c.array); hzTint = -1; tintHorizon();
    p.needsUpdate = true; horizon.geometry.computeVertexNormals(); horizon.geometry.computeBoundingSphere();
  }
  /* the terrain frosts and snows with the temperature; the far ridges follow it, or the seam would show */
  let hzBase = null, hzTint = -1;
  function tintHorizon() {
    if (!horizon || !hzBase) return; const fr = clamp(Math.max(U.uFrost.value * 1.3, U.uSnow.value * 0.9), 0, 0.8); if (Math.abs(fr - hzTint) < 0.02) return; hzTint = fr;
    const c = horizon.geometry.attributes.color, a = c.array; for (let k = 0; k < c.count; k++) { const m = fr * (0.55 + 0.45 * Math.sin(k * 0.37 + a[k * 3] * 20)); a[k * 3] = hzBase[k * 3] * (1 - m) + 0.78 * m; a[k * 3 + 1] = hzBase[k * 3 + 1] * (1 - m) + 0.82 * m; a[k * 3 + 2] = hzBase[k * 3 + 2] * (1 - m) + 0.90 * m; }
    c.needsUpdate = true;
  }

  /* ----------------- water (and ice) ----------------- */
  function makeWater() {
    const geo = new T.PlaneGeometry(G, G, 1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uHeight: U.uHeight, uTime: U.uTime, uSun: U.uSunDir, uNight: U.uNight, uFrozen: U.uFrozen, uWl: { value: 0 }, uSky: { value: new T.Color(0x7a3a2a) }, uGrid: { value: V } }]),
      vertexShader: `varying vec3 vP; varying vec3 vV;
#include <fog_pars_vertex>
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vV=cameraPosition-w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `uniform sampler2D uHeight; uniform float uTime,uNight,uFrozen,uWl,uGrid; uniform vec3 uSun,uSky; varying vec3 vP; varying vec3 vV;
#include <fog_pars_fragment>
${window.Gfx.NOISE}
void main(){
 vec2 gu=(vP.xz+96.0)/192.0; float gh=texture2D(uHeight,gu).r; float depth=uWl-gh; if(depth<-0.05) discard;
 vec3 V=normalize(vV);
 float t=uTime*0.06; vec2 q=vP.xz*0.35;
 vec3 n=normalize(vec3((fbm(vec3(q+t,1.0))-0.5)*0.9,1.0,(fbm(vec3(q*1.3-t,5.0))-0.5)*0.9));
 vec3 L=normalize(uSun); vec3 Hh=normalize(L+V);
 float fres=pow(1.0-clamp(dot(n,V),0.0,1.0),4.0)*0.9+0.04;
 float spec=pow(max(dot(n,Hh),0.0),160.0)*(L.y>0.0?1.0:0.0)*9.0;
 float shallow=smoothstep(0.0,1.6,depth); vec3 deep=vec3(0.015,0.045,0.07), sh=vec3(0.07,0.17,0.17);
 vec3 col=mix(sh,deep,shallow); col=mix(col,uSky*(0.45+0.8*max(L.y,0.0)+0.2),fres);
 col+=vec3(1.0,0.45,0.2)*spec;
 float foam=smoothstep(0.35,0.0,depth)*(0.5+0.5*sin(vP.x*3.0+vP.z*2.4+uTime*1.3+fbm(vec3(q*3.0,t))*6.0)); col+=vec3(0.7,0.62,0.55)*foam*0.35;
 // frozen: a white sheet with cracks
 float cr=smoothstep(0.02,0.0,abs(fbm(vec3(vP.xz*0.5,2.0))-0.5)); vec3 ice=mix(vec3(0.62,0.7,0.78),vec3(0.9,0.93,0.97),fbm(vec3(vP.xz*0.2,9.0)))*(0.4+0.8*max(L.y,0.1))+vec3(1.0,0.5,0.3)*spec*0.15-cr*0.1;
 col=mix(col,ice,uFrozen);
 col*=mix(1.0,0.35,uNight*0.7);
 float a=mix(smoothstep(0.0,0.25,depth)*0.96,1.0,uFrozen);
 gl_FragColor=vec4(col,a);
 #include <fog_fragment>
}`
    });
    mat.fog = true;
    water = new T.Mesh(geo, mat); water.frustumCulled = false; water.renderOrder = 2; st.scene.add(water);
  }

  /* ----------------- painted ground ----------------- */
  const ZONE_RGB = ['', '78,170,98', '176,152,60', '150,92,60', '70,140,200', '176,112,214'];
  function makePaint() {
    const c = document.createElement('canvas'); c.width = c.height = N * PX; paintCtx = c.getContext('2d'); paint = c;
    paintTex = new T.CanvasTexture(c); paintTex.colorSpace = T.NoColorSpace; paintTex.premultiplyAlpha = true; paintTex.flipY = false; paintTex.anisotropy = 8;   // flipY false: the shader reads v = tile y / 96, so canvas row 0 must be v 0 (the default flipY put every paint row at the mirror tile, 95 - y: the dark squares came from the built blocks on the other side of the town)   // premultiplied and decoded in the shader: a straight-alpha map darkens every mip texel that mixes clear pixels (black rgb) with road, which painted crisp dark squares over empty blocks paintTex.generateMipmaps = true; paintTex.minFilter = T.LinearMipmapLinearFilter;
    U.uPaint.value = paintTex;
    LS.roadAtlas = window.LTex.roadAtlas();
    // G7/G8: two soft square sprites, drawn once. The contact sprite is a dark halo for the foot of every building (baked ambient occlusion on the ground),
    // the apron is a wide pale-gravel halo that melts the plate of the town into the dunes. Made with the canvas shadow, so no filter support is needed.
    const soft = (blur, col, inset) => { const sz = PX * 3, c2 = document.createElement('canvas'); c2.width = c2.height = sz; const x = c2.getContext('2d'); x.shadowColor = col; x.shadowBlur = blur; x.shadowOffsetX = sz; x.fillStyle = '#000'; x.fillRect(PX - sz + inset, PX + inset, PX - 2 * inset, PX - 2 * inset); return c2; };
    LS.aoSprite = soft(PX * 0.42, 'rgba(0,0,0,1)', PX * 0.05); LS.apronSprite = soft(PX * 0.9, 'rgba(120,98,82,1)', PX * 0.0);
  }
  const tileHash = (x, y, k) => { let h = Math.imul(x * 73856093 ^ y * 19349663 ^ k * 83492791, 1274126177); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  function paintAll() {
    const g = paintCtx; g.clearRect(0, 0, N * PX, N * PX);
    const R = LS.roadAtlas, A = 128;
    const hasRoad = (x, y) => x >= 0 && y >= 0 && x < N && y < N && W.road[y * N + x];
    g.globalAlpha = 0.5; for (let t = 0; t < N * N; t++) if (W.zb[t] || (W.stc[t] && W.st[W.stc[t] - 1] && W.st[W.stc[t] - 1].type !== 'dome') || W.road[t]) { const x = t % N, y = (t / N) | 0; g.drawImage(LS.apronSprite, (x - 1) * PX, (y - 1) * PX); } g.globalAlpha = 1;      // G8: gravel apron round the town
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = y * N + x, px = x * PX, py = y * PX;
      if (W.road[t]) {
        const m = (hasRoad(x, y - 1) ? 1 : 0) | (hasRoad(x + 1, y) ? 2 : 0) | (hasRoad(x, y + 1) ? 4 : 0) | (hasRoad(x - 1, y) ? 8 : 0);
        g.drawImage(R, (m % 4) * A, ((m / 4) | 0) * A, A, A, px, py, PX + 0.5, PX + 0.5);
        { const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2);                                   // wear: tyre dust, patches, drains and drifted sand at the kerb
          if (h1 < 0.5) { g.fillStyle = `rgba(20,18,16,${0.05 + h2 * 0.12})`; g.fillRect(px + PX * (0.28 + h2 * 0.1), py, PX * 0.12, PX + 0.5); g.fillRect(px + PX * (0.62 - h2 * 0.1), py, PX * 0.1, PX + 0.5); }
          if (h2 < 0.14) { g.fillStyle = 'rgba(30,28,26,.55)'; g.beginPath(); g.arc(px + PX * 0.5, py + PX * 0.5, PX * 0.07, 0, 7); g.fill(); g.strokeStyle = 'rgba(160,160,150,.5)'; g.lineWidth = 1; g.stroke(); }
          if (h1 > 0.82) { g.fillStyle = `rgba(150,92,60,${0.12 + h2 * 0.2})`; g.beginPath(); g.ellipse(px + PX * (0.1 + h2 * 0.8), py + PX * (h1 > 0.91 ? 0.05 : 0.95), PX * 0.3, PX * 0.12, 0, 0, 7); g.fill(); } }
        continue;
      }
      if (W.pow[t] || W.pipe[t]) { g.fillStyle = 'rgba(58,50,46,.38)'; g.fillRect(px + PX * 0.22, py + PX * 0.22, PX * 0.56, PX * 0.56); }   // a line or pipe on bare ground: trodden gravel under the mast or support
      if (W.stc[t]) { const s = W.st[W.stc[t] - 1]; if (s && s.type !== 'dome') { g.fillStyle = 'rgba(96,98,96,.95)'; g.fillRect(px, py, PX + 0.5, PX + 0.5); } continue; }
      const z = W.zone[t];
      if (z) {
        if (W.zb[t]) { g.fillStyle = 'rgba(94,92,86,.9)'; g.fillRect(px, py, PX + 0.5, PX + 0.5); g.fillStyle = `rgba(${ZONE_RGB[z]},.18)`; g.fillRect(px, py, PX + 0.5, PX + 0.5); }
        else { g.fillStyle = `rgba(${ZONE_RGB[z]},.40)`; g.fillRect(px, py, PX + 0.5, PX + 0.5); g.strokeStyle = `rgba(${ZONE_RGB[z]},.95)`; g.lineWidth = 1.2; g.strokeRect(px + 1, py + 1, PX - 2, PX - 2); }
      }
    }
    g.globalAlpha = 0.62; for (let t = 0; t < N * N; t++) { const q = W.stc[t] && W.st[W.stc[t] - 1]; if (W.zb[t] || (q && q.type !== 'dome')) { const x = t % N, y = (t / N) | 0; g.drawImage(LS.aoSprite, (x - 1) * PX, (y - 1) * PX); } } g.globalAlpha = 1;      // G7: contact shadow at the foot of every building
    if (W.quake) {                                                                  // an ice-quake: cracks run out from the epicentre across ground and street
      const q = W.quake, R2 = window.LTex.rnd(q.x * 13 + q.y), cx = (q.x + 0.5) * PX, cy = (q.y + 0.5) * PX; g.lineCap = 'round';
      for (let k = 0; k < 11; k++) { let a = R2() * 6.283, x = cx, y = cy; const len = q.r * PX * (0.5 + R2() * 0.9); g.strokeStyle = 'rgba(14,10,10,.85)'; g.lineWidth = Math.max(1.5, PX * 0.09); g.beginPath(); g.moveTo(x, y);
        for (let d = 0; d < len; d += PX * 0.35) { a += (R2() - 0.5) * 0.9; x += Math.cos(a) * PX * 0.35; y += Math.sin(a) * PX * 0.35; g.lineTo(x, y); } g.stroke();
        g.strokeStyle = 'rgba(220,235,250,.35)'; g.lineWidth = Math.max(0.8, PX * 0.03); g.stroke(); }
    }
    for (const o of W.ore || []) {                                                  // ore: rust-coloured scree
      const R = window.LTex.rnd(o.x * 31 + o.y); g.fillStyle = 'rgba(120,52,28,.22)'; g.beginPath(); g.ellipse((o.x + 0.5) * PX, (o.y + 0.5) * PX, o.r * PX * 0.62, o.r * PX * 0.46, 0.5, 0, 7); g.fill();
      for (let k = 0; k < 220; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * o.r * PX * 0.6, x = (o.x + 0.5) * PX + Math.cos(a) * d * 1.0, y = (o.y + 0.5) * PX + Math.sin(a) * d * 0.75, s = 0.8 + R() * 2.4; g.fillStyle = R() < 0.5 ? `rgba(${150 + R() * 60 | 0},${60 + R() * 30 | 0},30,${0.5 + R() * 0.4})` : `rgba(40,30,28,${0.4 + R() * 0.4})`; g.fillRect(x, y, s, s * 0.7); }
    }
    paintTex.needsUpdate = true;
  }

  /* ----------------- vegetation: a few instanced shapes whose count follows the air ----------------- */
  function makeVeg() {
    if (veg) { st.scene.remove(veg); veg.geometry.dispose(); }
    const R = window.LTex.rnd(W.seed + 5), list = [];
    const geo = (() => {                                            // a low flat-topped bush on a stem: cone + disc, no texture
      const parts = [], add = (g, y, col) => { g = g.index ? g.toNonIndexed() : g; const c = new T.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.translate(0, y, 0); parts.push(g); };
      add(new T.CylinderGeometry(0.03, 0.05, 0.4, 5), 0.2, '#4a3426'); add(new T.ConeGeometry(0.34, 0.5, 7), 0.62, '#1d3a22'); add(new T.ConeGeometry(0.26, 0.4, 7), 0.9, '#264a2a');
      return lib.mergeGeometries(parts);
    })();
    const maxN = 9000; vegData = [];
    for (let k = 0; k < maxN * 3 && vegData.length < maxN; k++) {
      const x = -40 + R() * 176, z = -40 + R() * 176; const px = x, pz = z;           // playable coords -40..136
      const h = Sx.hAt(W, px, pz); if (h < 0.15 || h > 12) continue;
      vegData.push({ x: px - 48, z: pz - 48, y: h, s: 0.5 + R() * 0.9, r: R() * 6.28, thr: R(), px, pz });
    }
    const mat = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { key: 'veg', over: false });
    veg = new T.InstancedMesh(geo, mat, maxN); veg.castShadow = true; veg.receiveShadow = true; veg.frustumCulled = false; veg.count = 0;
    st.scene.add(veg);
  }
  let vegBio = -1, vegTick = -1;
  function updateVeg(force) {
    const bio = W.env.bio || 0;
    if (!force && Math.abs(bio - vegBio) < 0.01) return; vegBio = bio;
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(); let n = 0;
    const cap = Math.min(1, bio * 1.25);
    for (const v of vegData) {
      if (v.thr > cap * 0.95) continue;
      const tx = Math.floor(v.px), ty = Math.floor(v.pz);
      if (tx >= 0 && ty >= 0 && tx < N && ty < N) { const t = ty * N + tx; if (W.road[t] || W.zone[t] || W.stc[t] || W.pow[t] || W.pipe[t] || W.wet[t]) continue; }
      if (v.y < 0.2) continue;
      const k = (cap - v.thr / 0.95) * 2.2, sc = v.s * clamp(k, 0.25, 1);
      e.set(0, v.r, 0); q.setFromEuler(e); p.set(v.x, v.y - 0.02, v.z); s.set(sc, sc * (0.8 + 0.5 * cap), sc); m.compose(p, q, s); veg.setMatrixAt(n++, m);
    }
    veg.count = n; veg.instanceMatrix.needsUpdate = true;
  }


  /* ----------------- rock outcrops: faceted boulders, scattered where the ground is rocky or steep, never on built tiles ----------------- */
  let rockMesh = null, rockData = [], rockMap = null;
  function boulderGeo(seed) {
    const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, R = window.LTex.rnd(seed), ph = [R() * 9, R() * 9, R() * 9];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.78 + 0.34 * Math.abs(Math.sin(x * 2.3 + ph[0]) * Math.cos(y * 1.9 + ph[1]) + 0.6 * Math.sin(z * 3.1 + ph[2]));
      p.setXYZ(i, x * n * 1.15, Math.max(y * n * 0.7, -0.2), z * n);
    }
    let ng = g.index ? g.toNonIndexed() : g; ng.computeVertexNormals();
    const q = ng.attributes.position, nn = ng.attributes.normal, uv = new Float32Array(q.count * 2);
    for (let f = 0; f < q.count; f += 3) {                       // box-project each face by its dominant normal axis so the rock texture has no seams
      const ax = Math.abs(nn.getX(f)), ay = Math.abs(nn.getY(f)), az = Math.abs(nn.getZ(f));
      for (let k = 0; k < 3; k++) { const x = q.getX(f + k), y = q.getY(f + k), z = q.getZ(f + k); const u = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y]; uv[(f + k) * 2] = u[0] * 0.9; uv[(f + k) * 2 + 1] = u[1] * 0.9; }
    }
    ng.setAttribute('uv', new T.BufferAttribute(uv, 2)); return ng;
  }
  function makeRocks() {
    if (rockMesh) { st.scene.remove(rockMesh); rockMesh.geometry.dispose(); }
    const R = window.LTex.rnd(W.seed + 17), maxN = 700; rockData = [];
    for (let k = 0; k < maxN * 8 && rockData.length < maxN; k++) {
      const x = -34 + R() * 164, z = -34 + R() * 164, h = Sx.hAt(W, x, z); if (h < 0.1) continue;
      const hx = Sx.hAt(W, x + 1, z) - Sx.hAt(W, x - 1, z), hz = Sx.hAt(W, x, z + 1) - Sx.hAt(W, x, z - 1), slope = Math.hypot(hx, hz) * 0.5;
      const d = Math.hypot(x - 48, z - 48), away = sm(14, 34, d), want = Math.min(1, slope * 1.4 + 0.10) * away + (R() < 0.05 ? 0.2 * away : 0);
      if (R() > want) continue;
      rockData.push({ x: x - 48, z: z - 48, y: h - 0.05, s: 0.12 + Math.pow(R(), 2.2) * (0.5 + slope), r: R() * 6.28, px: x, pz: z, sq: 0.7 + R() * 0.6, big: R() });
    }
    const mat = patch(new T.MeshStandardMaterial({ map: rockMap || (rockMap = loadTex('assets/surf1k/rock_face_03_diff.jpg', true)), color: 0x9a7a6a, roughness: 0.95, flatShading: true }), { key: 'rock', over: false });
    rockMesh = new T.InstancedMesh(boulderGeo(W.seed + 3), mat, maxN); rockMesh.castShadow = true; rockMesh.receiveShadow = true; rockMesh.frustumCulled = false; rockMesh.count = 0;
    st.scene.add(rockMesh);
  }
  function updateRocks() {
    if (!rockMesh) return; const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(); let n = 0;
    for (const r of rockData) {
      const tx = Math.floor(r.px), ty = Math.floor(r.pz);
      if (tx >= 0 && ty >= 0 && tx < N && ty < N) { const t = ty * N + tx; if (W.road[t] || W.zone[t] || W.stc[t] || W.pow[t] || W.pipe[t] || W.wet[t] || W.dome[t]) continue; }
      e.set((r.big - 0.5) * 0.4, r.r, (r.sq - 1) * 0.4); q.setFromEuler(e); p.set(r.x, r.y, r.z); s.set(r.s * r.sq, r.s * (0.7 + r.big * 0.5), r.s); m.compose(p, q, s); rockMesh.setMatrixAt(n++, m);
    }
    rockMesh.count = n; rockMesh.instanceMatrix.needsUpdate = true;
  }


  /* ----------------- weather and ground shaking ----------------- */
  let dust = null, quakeRing = null, lastQuake = null, shake = 0, quakeAt = 0;
  function makeWeather() {
    const n = 3500, pos = new Float32Array(n * 3), seed = new Float32Array(n), R = window.LTex.rnd(99);
    for (let i = 0; i < n; i++) { pos[i * 3] = R(); pos[i * 3 + 1] = R(); pos[i * 3 + 2] = R(); seed[i] = R(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 1));
    dust = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uAmt: { value: 0 }, uTime: U.uTime, uC: { value: new T.Vector3() }, uPx: { value: 1 }, uSun: U.uSunDir },
      vertexShader: `attribute float aSeed; uniform float uTime,uAmt,uPx; uniform vec3 uC; varying float vA; varying float vS;
void main(){ vec3 box=vec3(90.0,16.0,90.0); vec3 p=position; p.x=fract(p.x+uTime*(0.035+0.03*aSeed)); p.z=fract(p.z+uTime*(0.012*aSeed)); p.y=fract(p.y+sin(uTime*0.4+aSeed*20.0)*0.03);
 vec3 w=vec3(uC.x-box.x*0.5+p.x*box.x, uC.y+0.3+p.y*box.y, uC.z-box.z*0.5+p.z*box.z);
 w.x+=sin(uTime*0.7+aSeed*30.0)*0.6; vec4 mv=viewMatrix*vec4(w,1.0); gl_Position=projectionMatrix*mv; float d=-mv.z;
 gl_PointSize=clamp((26.0+30.0*aSeed)*uPx*uAmt/d*8.0,0.0,150.0); vA=uAmt*(0.10+0.16*aSeed)*smoothstep(1.0,6.0,d)*(1.0-smoothstep(40.0,95.0,d)); vS=aSeed; }`,
      fragmentShader: `uniform vec3 uSun; varying float vA; varying float vS; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); float a=exp(-r*3.2)*vA; if(a<0.002) discard; vec3 c=mix(vec3(0.62,0.36,0.22),vec3(0.95,0.55,0.32),clamp(uSun.y*2.0,0.0,1.0)*vS); gl_FragColor=vec4(c,a); }` }));
    dust.frustumCulled = false; dust.renderOrder = 9; dust.visible = false; st.scene.add(dust);
    quakeRing = new T.Mesh(new T.RingGeometry(0.9, 1, 96), new T.MeshBasicMaterial({ color: 0xffd9b0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); quakeRing.rotation.x = -Math.PI / 2; quakeRing.renderOrder = 8; quakeRing.visible = false; st.scene.add(quakeRing);
  }
  function weatherFrame(dt, t) {
    const a = U.uDust.value; dust.visible = a > 0.02; dust.material.uniforms.uAmt.value = a; dust.material.uniforms.uC.value.set(cam.tx, Sx.hAt(W, cam.tx + 48, cam.tz + 48), cam.tz); dust.material.uniforms.uPx.value = st.h / 700;
    if (W.quake !== lastQuake) {                                                  // a quake began or ended: shake, show the ring, mark the ground
      if (W.quake && W.quake.t === 0) { shake = 1; quakeAt = t; quakeRing.position.set(W.quake.x - 48, Sx.hAt(W, W.quake.x, W.quake.y) + 0.15, W.quake.y - 48); }
      lastQuake = W.quake; paintAll();
    }
    if (W.quake && quakeRing) { const k = (t - quakeAt) / 2.2; quakeRing.visible = k < 1; const r = Math.max(1, W.quake.r) * (0.2 + 1.3 * k); quakeRing.scale.set(r, r, r); quakeRing.material.opacity = 0.7 * Math.max(0, 1 - k); } else if (quakeRing) quakeRing.visible = false;
    shake = Math.max(0, shake - (dt || 0.016) / 1.6);
    if (shake > 0) { const a2 = shake * shake * 0.35; st.camera.position.x += Math.sin(t * 61) * a2; st.camera.position.y += Math.sin(t * 77 + 1) * a2 * 0.6; st.camera.position.z += Math.cos(t * 53) * a2; }
  }

  /* ----------------- the town: set, refresh ----------------- */
  function setTown(w) {
    W = w; LS.W = w; groundSet = false;
    buildHeights(); updateHorizon(); makeVeg(); makeRocks();
    water.material.uniforms.uWl.value = w.wl || 0;
    U.uOver.value = LS.overTex || (LS.overTex = (() => { const t = new T.DataTexture(new Uint8Array(N * N * 4), N, N, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; })());
    paintAll(); updateVeg(true); updateRocks();
    if (LS.onTown) LS.onTown(w);
    const lander = w.st.find((s) => s.type === 'lander' && !s.gone);
    cam.gx = cam.tx = (lander ? lander.cx : 48) - 48; cam.gz = cam.tz = (lander ? lander.cy : 48) - 48;
    cam.dist = cam.gdist = 42; cam.pitch = cam.gpitch = 0.6; cam.yaw = cam.gyaw = -0.6;
    camApi.fit(); cam.tx = cam.gx; cam.tz = cam.gz; cam.dist = cam.gdist; cam.pitch = cam.gpitch = 0.62;
  }
  function refresh(parts) {                                   // parts: {paint, veg, env}
    if (!W) return;
    if (parts.paint) { paintAll(); updateVeg(true); updateRocks(); }
    if (parts.env) {
      const e = W.env; U.uBio.value = e.open ? Math.min(1, e.bio * 1.4) : Math.min(0.8, e.bio * 1.0); U.uSnow.value = (e.snow || e.T < 268) ? clamp((273 - e.T) / 30 + 0.2, 0, 1) : 0; U.uFrost.value = clamp((292 - e.T) / 20, 0, 0.9);
      U.uFrozen.value = e.T < 273.15 ? clamp((273.15 - e.T) / 6, 0, 1) : 0; U.uPt.value = clamp((e.ptot || 0.3) / 1.0, 0.04, 1.3);
      updateVeg(false); tintHorizon();
    }
  }

  /* ----------------- sun, camera, frame ----------------- */
  function setClock(hour) {
    sunState.hour = hour;
    const e = W ? W.env : { sunElev: 8, sunSwing: 10 };
    const swing = clamp(e.sunSwing == null ? 10 : e.sunSwing, 4, 14), base = clamp(e.sunElev == null ? 8 : e.sunElev, -4, 62);
    const elev = base + swing * Math.cos((hour - 12) / 24 * Math.PI * 2) * 1.0 - (base < 14 ? 1.5 : 0);
    sunState.elev = elev; sunState.az = (hour - 12) / 12 * 1.2 + 0.9;
    const ce = Math.cos(elev * Math.PI / 180), se = Math.sin(elev * Math.PI / 180);
    U.uSunDir.value.set(ce * Math.sin(sunState.az), se, ce * Math.cos(sunState.az)).normalize();
    U.uNight.value = sm(3, -4, elev);
  }
  const dayK = () => sm(-3, 6, sunState.elev);
  /* the hour at which the light is brightest ('day'), lowest ('night'), or on the evening side of the horizon ('dusk') for this world's sun */
  function lockHour(kind) {
    const e = W ? W.env : { sunElev: 8, sunSwing: 10 }, swing = clamp(e.sunSwing == null ? 10 : e.sunSwing, 4, 14), base = clamp(e.sunElev == null ? 8 : e.sunElev, -4, 62);
    const el = (h) => base + swing * Math.cos((h - 12) / 24 * Math.PI * 2) - (base < 14 ? 1.5 : 0);
    if (kind === 'day') return 12; if (kind === 'night') return 0;
    let best = 18, bd = 1e9; for (let h = 12; h <= 24; h += 0.25) { const d = Math.abs(el(h) - 1.2); if (d < bd) { bd = d; best = h; } } return best % 24;
  }
  function frame(dt, t) {
    if (!W) return;
    U.uTime.value = t;
    const k = 1 - Math.pow(0.0008, dt || 0.016);
    cam.tx += (cam.gx - cam.tx) * k; cam.tz += (cam.gz - cam.tz) * k; cam.yaw += (cam.gyaw - cam.yaw) * k; cam.pitch += (cam.gpitch - cam.pitch) * k; cam.dist += (cam.gdist - cam.dist) * k;
    const ty = Sx.hAt(W, cam.tx + 48, cam.tz + 48), d = cam.dist;
    // C2: the camera stays on its sphere round the target; when the ground would rise above it, the PITCH is lifted (a few passes, because the
    // ground under the camera moves as the pitch changes) instead of the position being clamped, so the view never jumps sideways on hills
    let pe = cam.pitch, cx = 0, cz = 0, cy = 0;
    for (let i = 0; i < 6; i++) {
      const cp = Math.cos(pe); cx = cam.tx + Math.sin(cam.yaw) * cp * d; cz = cam.tz + Math.cos(cam.yaw) * cp * d; cy = ty + Math.sin(pe) * d;
      const need = Sx.hAt(W, cx + 48, cz + 48) + 1.0;                // TUNING: eye height above the ground under the camera
      if (cy >= need - 0.01) break;
      pe = Math.min(1.45, Math.max(pe + 0.004, Math.asin(Math.max(-1, Math.min(1, (need - ty) / d)))));
    }
    cam.pitchEff = pe; st.camera.position.set(cx, Math.max(cy, Sx.hAt(W, cx + 48, cz + 48) + 0.4), cz); st.camera.lookAt(cam.tx, ty + 0.6, cam.tz);
    st.camera.near = Math.max(0.08, d * 0.012); st.camera.far = 1400; st.camera.updateProjectionMatrix();
    // light
    const sd = U.uSunDir.value, dk = dayK(), nt = U.uNight.value;
    const warm = new T.Color().setRGB(1.0, 0.56 + 0.18 * sm(2, 30, sunState.elev), 0.32 + 0.22 * sm(2, 40, sunState.elev));   // TUNING: a 3,000 K star is amber-white, not red; the low angle does the reddening
    sunLight.color.copy(warm); sunLight.intensity = 8.5 * dk * (W.storm > 0 ? 0.55 : 1);
    const sr = Math.min(75, 14 + d * 0.65); const scm = sunLight.shadow.camera;
    scm.left = scm.bottom = -sr; scm.right = scm.top = sr; scm.far = 260 + sr * 4; scm.updateProjectionMatrix();
    sunLight.target.position.set(cam.tx, ty, cam.tz); sunLight.position.set(cam.tx + sd.x * 200, ty + Math.max(sd.y, 0.02) * 200, cam.tz + sd.z * 200);
    // snap the shadow map to texels so shadows do not swim
    const step = (sr * 2) / 2048; sunLight.target.position.x = Math.round(sunLight.target.position.x / step) * step; sunLight.target.position.z = Math.round(sunLight.target.position.z / step) * step;
    sunLight.target.updateMatrixWorld();
    // MODEL/TUNING: day keeps the old look (1.8); night is a dim blue sky light so the lamps, windows and plants are the story, and roads and zones stay readable
    hemi.intensity = 0.62 + 1.18 * dk; hemi.color.setRGB(0.10 + 0.22 * dk, 0.15 + 0.11 * dk, 0.34 + 0.16 * dk); hemi.groundColor.setRGB(0.06 + 0.26 * dk, 0.05 + 0.17 * dk, 0.09 + 0.08 * dk);
    const fog = st.scene.fog, du = U.uDust.value; fog.color.setRGB(0.10 + 0.54 * dk, 0.05 + 0.13 * dk, 0.07 + 0.04 * dk); if (du > 0.01) fog.color.lerp(new T.Color(0.50, 0.27, 0.16).multiplyScalar(0.25 + 0.75 * dk), du * 0.8); fog.density = (0.0026 + 0.0028 * U.uPt.value) * (1 + 2.0 * du);
    sky.material.uniforms.uHaze.value.copy(fog.color); sky.position.copy(st.camera.position);
    sky.material.uniforms.uAurora.value = (W.env.open ? 0.9 : 0.5) * (0.5 + (W.env.shield || 0)) * (W.alert && W.alert.type === 'flare' ? 2 : 1); U.uAurora.value = sky.material.uniforms.uAurora.value;
    st.grade.uniforms.uAlarm.value = W.alert && W.alert.type === 'flare' ? 0.5 : 0;
    st.grade.uniforms.uExp.value = 1.3 + 0.08 * nt;
    U.uDust.value += ((W.storm > 0 ? 1 : 0) - U.uDust.value) * Math.min(1, (dt || 0.016) * 0.8);
    weatherFrame(dt, t);
    if (LS.onFrame) LS.onFrame(dt, t);
  }

  /* ray against the height field: returns playable tile coordinates {x, y, fx, fy, h} or null */
  const ray = { o: null, d: null };
  function pick(clientX, clientY) {
    if (!W) return null;
    const r = st.canvas.getBoundingClientRect(), nx = (clientX - r.left) / r.width * 2 - 1, ny = -((clientY - r.top) / r.height) * 2 + 1;
    const rc = pick.rc || (pick.rc = new T.Raycaster()); rc.setFromCamera({ x: nx, y: ny }, st.camera);
    const o = rc.ray.origin, d = rc.ray.direction; let tprev = 0, hit = -1;
    for (let tt = 0.5; tt < 700; tt += Math.max(0.35, tt * 0.012)) {
      const px = o.x + d.x * tt + 48, pz = o.z + d.z * tt + 48, y = o.y + d.y * tt;
      if (px < -OFF + 1 || pz < -OFF + 1 || px > N + OFF - 1 || pz > N + OFF - 1) { if (y < 0) break; tprev = tt; continue; }
      if (y <= Sx.hAt(W, px, pz)) { hit = tt; break; } tprev = tt;
    }
    if (hit < 0) return null;
    let lo = tprev, hi = hit; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, px = o.x + d.x * m + 48, pz = o.z + d.z * m + 48; if (o.y + d.y * m <= Sx.hAt(W, px, pz)) hi = m; else lo = m; }
    const fx = o.x + d.x * hi + 48, fy = o.z + d.z * hi + 48;
    return { x: Math.floor(fx), y: Math.floor(fy), fx, fy, h: o.y + d.y * hi, inside: fx >= 0 && fy >= 0 && fx < N && fy < N };
  }
  function project(fx, fy, h) {              // tile coords to client pixels
    const v = new T.Vector3(fx - 48, h == null ? Sx.hAt(W, fx, fy) : h, fy - 48).project(st.camera), r = st.canvas.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, front: v.z < 1 };
  }
  const ZMIN = 7, ZMAX = 150;                                    // TUNING: closest and furthest camera distance, in tiles
  const camApi = {
    pan(dx, dy) { const s = cam.dist * 0.0016; const c = Math.cos(cam.yaw), sn = Math.sin(cam.yaw); cam.gx -= (dx * c + dy * sn * 1.1) * s * 1; cam.gz -= (-dx * sn + dy * c * 1.1) * s * 1; clampCam(); },
    move(fx, fy) { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); cam.gx += (fx * c + fy * s) * cam.dist * 0.02; cam.gz += (-fx * s + fy * c) * cam.dist * 0.02; clampCam(); },
    rotate(da) { cam.gyaw -= da; },
    orbit(dx, dy) { cam.gyaw -= dx * 0.006; cam.gpitch = clamp(cam.gpitch + dy * 0.005, 0.12, 1.45); },
    /* zoom by a factor (below 1 goes in); with client coordinates the ground point under the cursor stays under it. Returns false at a limit. */
    zoom(f, cx, cy) {
      const old = cam.gdist, nd = clamp(old * f, ZMIN, ZMAX); if (Math.abs(nd - old) < 1e-6) return false;
      if (cx != null && W) { const p = pick(cx, cy); if (p) { const k = 1 - nd / old; cam.gx += (p.fx - 48 - cam.gx) * k; cam.gz += (p.fy - 48 - cam.gz) * k; clampCam(); } }
      cam.gdist = nd; return true;
    },
    /* frame the whole built town */
    fit() {
      if (!W) return; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let t = 0; t < N * N; t++) if (W.road[t] || W.zb[t] || W.stc[t] || W.zone[t]) { const x = t % N, y = (t / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (const d of W.domes) { if (d.gone) continue; x0 = Math.min(x0, d.x - d.r); x1 = Math.max(x1, d.x + d.r); y0 = Math.min(y0, d.y - d.r); y1 = Math.max(y1, d.y + d.r); }
      if (x0 > x1) { x0 = y0 = 40; x1 = y1 = 56; }
      cam.gx = (x0 + x1) / 2 + 0.5 - 48; cam.gz = (y0 + y1) / 2 + 0.5 - 48; cam.gdist = clamp(Math.max(x1 - x0, y1 - y0) * 1.35 + 8, 14, ZMAX); cam.gpitch = 0.72; clampCam();
    },
    look(tx, ty, instant) { cam.gx = tx - 48; cam.gz = ty - 48; if (instant) { cam.tx = cam.gx; cam.tz = cam.gz; } },
    limits: { min: ZMIN, max: ZMAX },
    set(o) { Object.assign(cam, o); }, get: () => cam
  };
  function clampCam() { cam.gx = clamp(cam.gx, -50, 50); cam.gz = clamp(cam.gz, -50, 50); }

  Object.assign(LS, { lockHour, init, setTown, refresh, setClock, pick, project, cam: camApi, dayK });
  Object.defineProperties(LS, { stage: { get: () => st }, sun: { get: () => sunState }, terrainMesh: { get: () => terrain } });
})();
