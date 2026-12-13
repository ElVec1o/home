/* Photographic Earth for the film and the globe views (round 3: a hand-written point light for a fireball above the clouds, uFlashPos/uFlashK): NASA Blue Marble (day) and city lights (night) from assets/earth/ (public domain, credit NASA),
   clouds and impact effects made by code. Extends window.Gfx. Needs Gfx.ready() first. */
(function () {
  'use strict';
  const NOISE = `
float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }`;
  const VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vUv=uv; vP=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const HEAD = 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vUv;\n';

  let texes = null;
  function loadTextures(base) {
    if (texes) return texes;
    const T = Gfx.T, L = new T.TextureLoader();
    const one = (url, srgb) => new Promise((ok, no) => L.load(url, t => { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.wrapS = T.RepeatWrapping; ok(t); }, undefined, no));
    return texes = Promise.all([one((base || '') + 'assets/earth/day.jpg', true), one((base || '') + 'assets/earth/night.jpg', false)]).then(a => ({ day: a[0], night: a[1] }));
  }

  /* An Earth of radius R. u: uSun (direction to the sun), uT, uHit (impact point on the unit sphere), uRing, uCrater, uSoot, uFire, uLights, uPow. */
  function earth(tex, R) {
    const T = Gfx.T, g = new T.Group(), s = R || 1;
    const u = { uDay: { value: tex.day }, uNight: { value: tex.night }, uSun: { value: new T.Vector3(1, 0.1, 0.3).normalize() }, uT: { value: 0 }, uHit: { value: new T.Vector3(0, 0, 1) },
      uRing: { value: -1 }, uCrater: { value: 0 }, uSoot: { value: 0 }, uFire: { value: 0 }, uLights: { value: 1 }, uPow: { value: 1 }, uCloud: { value: 1 },
      uFlashPos: { value: new T.Vector3(0, 0, 0) }, uFlashK: { value: 0 } };
    const surf = new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: HEAD + `uniform sampler2D uDay,uNight; uniform vec3 uSun,uHit,uFlashPos; uniform float uFlashK,uT,uRing,uCrater,uSoot,uFire,uLights,uPow,uCloud;${NOISE}
void main(){
 vec3 d=normalize(vP); vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW);
 vec3 photo=texture2D(uDay,vUv).rgb; float water=smoothstep(0.0,0.07,photo.b-max(photo.r,photo.g*0.92)); float L=1.0-water;
 // fine detail from noise so that close shots do not show the photo's pixels
 float fine=fbm(d*180.0), mid=fbm(d*40.0); vec3 c=photo*(0.78+0.5*fine)*(0.9+0.2*mid); c=pow(c,vec3(1.08))*1.25;
 float sun=dot(N,uSun), day=smoothstep(-0.12,0.3,sun);
 vec3 H=normalize(V+uSun); float spec=pow(clamp(dot(N,H),0.0,1.0),120.0)*water;
 vec3 lit=c*(max(sun,0.0)*2.0*uPow+0.022)+vec3(1.0,0.9,0.75)*spec*0.9*day*uPow;
 // twilight band: a thin warm orange where the sun is just on the horizon
 float tw=exp(-pow(sun/0.11,2.0)); lit+=vec3(0.55,0.2,0.07)*tw*0.05*uPow*(0.5+0.5*L);
 // night lights: sharpened so single towns read as points, not blur
 float city=pow(max(texture2D(uNight,vUv).r-0.05,0.0),1.15)*2.6*(0.4+1.2*fbm(d*900.0)*fbm(d*260.0+3.0)*2.0);      // broken up by fine noise: a close view of the night map showed its 8 px blocks
 lit+=vec3(1.0,0.76,0.46)*city*(1.0-day)*3.4*uLights;
 // clouds: two layers, the high one thin, shaded by the sun
 vec3 q=d*3.0+vec3(uT*0.004,0.0,uT*0.002);
 float cl=smoothstep(0.56,0.82,fbm(q+fbm(q*2.1)*0.8)+0.1*fbm(d*40.0))*uCloud;
 float cl2=smoothstep(0.58,0.85,fbm(q*2.7+7.0))*0.45*uCloud;
 float ca=clamp(cl+cl2,0.0,1.0);
 vec3 cc=vec3(0.86,0.88,0.92)*(max(sun,0.0)*1.55*uPow+0.01)+vec3(0.9,0.4,0.18)*tw*0.07;
 lit=mix(lit,cc,ca*0.7);
 // a fireball in the sky above lights the clouds and the ground beneath it (a point source written by hand)
 vec3 tf=uFlashPos-vW; float df=length(tf); lit+=vec3(1.0,0.62,0.32)*uFlashK*max(dot(N,tf/df),0.0)/(1.0+df*df*0.0016)*(0.22+0.95*ca+0.3*L);
 // impact: flash, ring, burnt crater, then soot drifting out
 float ang=acos(clamp(dot(d,uHit),-1.0,1.0));
 float reach=uSoot*2.8;
 float soot=(1.0-smoothstep(reach-0.7,reach,ang+(fbm(d*5.0+uT*0.03)-0.5)*1.1))*min(1.0,uSoot*6.0); soot*=0.3+0.8*fbm(d*3.5+4.0);      // patchy: a drifting pall, not a uniform tint
 vec3 murk=mix(vec3(0.04,0.03,0.02),vec3(0.15,0.1,0.065),fbm(d*7.0+vec3(uT*0.02)))*(max(sun,0.0)*1.1+0.04);
 lit=mix(lit,murk,clamp(soot,0.0,1.0)*0.8);
 if(uRing>0.0){ float w=0.006+uRing*0.022; float rx=(ang-uRing+(fbm(d*30.0)-0.5)*0.04)/w; float ring=exp(-rx*rx);
  lit+=vec3(2.2,0.9,0.3)*ring*max(0.0,1.0-uRing/2.6)*1.1*(0.6+0.8*fbm(d*45.0));
  float burnt=(1.0-smoothstep(uRing*0.25,uRing*0.6,ang))*(1.0-smoothstep(0.25,0.6,ang)); lit=mix(lit,vec3(0.025,0.012,0.006),burnt*0.7);
  float fireG=exp(-pow(ang/(0.08+0.035*uRing),2.0)); lit+=vec3(1.5,0.4,0.06)*fireG*(0.4+1.1*fbm(d*26.0-uT*0.04))*uFire; }
 float core=exp(-pow(ang/(0.02+0.06*uCrater),2.0)); lit+=mix(vec3(2.4,0.8,0.15),vec3(6.0,4.6,3.0),exp(-pow(ang/(0.015+0.025*uCrater),2.0)))*core*uCrater*(0.8+0.4*fbm(d*90.0+uT));
 // limb: blue scattering, strongest on the sunlit side, reddened near the terminator
 float rim=pow(clamp(1.0-dot(N,V),0.0,1.0),3.0);
 vec3 sky=mix(vec3(0.10,0.32,0.95),vec3(0.9,0.38,0.15),tw*2.0);
 lit+=sky*rim*smoothstep(-0.25,0.45,sun)*0.9*uPow;
 gl_FragColor=vec4(lit,1.0); }` });
    g.add(new T.Mesh(new T.SphereGeometry(s, 256, 160), surf));
    const halo = new T.ShaderMaterial({ uniforms: { uSun: u.uSun, uPow: u.uPow, uSoot: u.uSoot }, vertexShader: VS, side: T.BackSide, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
      fragmentShader: HEAD + `uniform vec3 uSun; uniform float uPow,uSoot;
void main(){ vec3 V=normalize(cameraPosition-vW); float x=dot(-vN,V); float a=smoothstep(0.0,0.5,x)*(1.0-smoothstep(0.3,0.8,x)); a=pow(a,1.25);
 float sn=dot(-vN,uSun); float lit=smoothstep(-0.55,0.55,-sn+0.0*sn); lit=smoothstep(-0.5,0.6,dot(-vN*-1.0,uSun)*-1.0+0.0);
 float sunSide=smoothstep(-0.4,0.5,dot(normalize(vN)*-1.0,uSun)); float tw=exp(-pow(dot(normalize(vN)*-1.0,uSun)/0.25,2.0));
 vec3 col=mix(vec3(0.16,0.42,1.0),vec3(1.0,0.5,0.24),tw*0.28); gl_FragColor=vec4(col*a*(0.15+sunSide*1.2)*uPow*1.1,1.0); }` });
    const hm = new T.Mesh(new T.SphereGeometry(s * 1.045, 128, 96), halo); g.add(hm);
    const api = { group: g, u, surface: g.children[0], halo: hm, setSun(v) { u.uSun.value.copy(v).normalize(); } };
    return api;
  }
  Gfx.loadEarthTextures = loadTextures; Gfx.earth = earth; Gfx.NOISE_EARTH = NOISE;
})();
