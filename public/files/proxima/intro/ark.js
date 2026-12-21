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


  /* ---------- v1.02: REAL HULL (the S6 visor sits half a metre from the ring: smooth cream plastic was the worst picture of the film) ----------
     One GPU bake, three maps: albedo, tangent normal, occlusion/roughness/metal. Built from a plate layout (rows and columns, brick-bonded, each plate its own level and tone),
     seam grooves with a raised lip, bolt rows (some missing), micro-meteorite pits with bright rims, long scratches that cut to bare metal, paint that has chipped from the edges
     and bolts down to a dull primer and then to bright steel, dust and soot streaks, stencil marks, and (ring only) recessed windows that line up with the emissive window map.
     MODEL: sizes in film units (the ring tube is 0.3 across; the welder's camera is 0.4 to 0.6 from it). TUNING: every number in the shader. */
  const HULL_FS = `precision highp float;
varying vec2 vUv; uniform float uSeed, uSize, uLx, uLy, uWear, uNS; uniform int uOut, uNR, uWin; uniform vec3 uBase, uPrimer; uniform float uEdge[6], uCols[5], uOffs[5]; uniform sampler2D uMarks;
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 float a=h21(mod(i,per)+uSeed), b=h21(mod(i+vec2(1,0),per)+uSeed), c=h21(mod(i+vec2(0,1),per)+uSeed), d=h21(mod(i+vec2(1,1),per)+uSeed); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float pfbm(vec2 p, vec2 per){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*pn(p,per); p*=2.0; per*=2.0; a*=0.5; } return s/0.9375; }
float fb(vec2 u, float k){ vec2 per=floor(k*vec2(uLx,uLy)+0.5); return pfbm(u*per,per); }
float fbA(vec2 u, vec2 per){ return pfbm(u*per,per); }
struct Pn { vec2 id; vec2 l; vec2 cs; float de; float row; };
Pn panel(vec2 u){
 float y=1.0-u.y; int r=0; for(int k=0;k<5;k++){ if(k<uNR && y>=uEdge[k]) r=k; }
 float y0=uEdge[r], y1=uEdge[r+1], cols=uCols[r]; float x=u.x*cols+uOffs[r]; float ci=floor(x); float cw=uLx/cols; float lx=fract(x)*cw; float rh=(y1-y0)*uLy, ly=(y-y0)*uLy;
 Pn q; q.id=vec2(mod(ci,cols),float(r)); q.l=vec2(lx,ly); q.cs=vec2(cw,rh); q.de=min(min(lx,cw-lx),min(ly,rh-ly)); q.row=float(r); return q; }
// bolts along the plate edges: x = dome height 0..1, y = dirt ring, z = hash
vec3 bolts(Pn q){
 float dx=min(q.l.x,q.cs.x-q.l.x), dy=min(q.l.y,q.cs.y-q.l.y); bool hz=dy<dx; float inset=0.016; float other=hz?dx:dy; if(other<0.024) return vec3(0.0);
 float perp=(hz?dy:dx)-inset; float along=hz?q.l.x:q.l.y; float sp=0.046; float cell=floor(along/sp); float ca=(cell+0.5)*sp; float d=length(vec2(along-ca,perp));
 float bid=h21(vec2(cell+q.id.x*31.0,(hz?1.0:2.0)+q.id.y*17.0+(hz?(q.l.y>q.cs.y*0.5?5.0:0.0):(q.l.x>q.cs.x*0.5?5.0:0.0))));
 float miss=step(0.955,bid); float R=0.0062;
 float dd0=clamp(d/R,0.0,1.0); float dome=(1.0-dd0*dd0)*(1.0-smoothstep(1.0,1.15,d/R))*(1.0-miss); float hole=miss*(1.0-smoothstep(0.0025,0.005,d));
 float ring=smoothstep(R*1.7,R*1.0,d)*(1.0-smoothstep(R*1.0,R*0.7,d));
 return vec3(dome-hole*0.8,ring*(1.0-miss*0.5),bid); }
// windows (ring only): x = glass, y = frame, matching the emissive window map of intro/ark.js (20 windows per tile, 3 rows)
vec2 wins(vec2 u){ if(uWin==0) return vec2(0.0); float fx=u.x*20.0; float k=floor(fx-0.156); float c=fx-(k+0.156); float yy=(1.0-u.y)*256.0-78.0; float r=floor(yy/38.0); float ly=yy-38.0*r;
 if(r<0.0||r>2.0) return vec2(0.0); float wxU=0.703/20.0*uLx, wyU=15.0/256.0*uLy; float lxU=c/20.0*uLx, lyU=ly/256.0*uLy;
 float dxm=min(lxU,wxU-lxU), dym=min(lyU,wyU-lyU); float dd=min(dxm,dym); float inside=step(0.0,dd);
 float glass=inside*smoothstep(0.0015,0.005,dd); float frame=(1.0-smoothstep(0.0,0.005,abs(dd+0.004)))*0.9;
 return vec2(glass,frame); }
// scratches: random segments in a coarse grid, thin and bright (bare metal)
float scr(vec2 u, float cell, float len, float wid, float seed){
 vec2 G=floor(vec2(uLx,uLy)/cell+0.5); vec2 q=u*G, ic=floor(q); vec2 P=u*vec2(uLx,uLy); float m=0.0;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=ic+vec2(float(i),float(j)); vec2 cm=mod(c,G); vec2 r=h22(cm+seed+uSeed); if(r.x>0.55) continue;
  vec2 ctr=(c+0.15+0.7*h22(cm+seed*3.0+uSeed+7.0))/G*vec2(uLx,uLy); float a=h21(cm+seed*5.0)*6.2832; vec2 dr=vec2(cos(a),sin(a)); float L=len*(0.4+0.6*h21(cm+seed*7.0));
  vec2 dpv=P-ctr; vec2 pw=dpv; // wrap across the tile
  pw=vec2(pw.x-uLx*floor(pw.x/uLx+0.5), pw.y-uLy*floor(pw.y/uLy+0.5)); float t=clamp(dot(pw,dr),-L*0.5,L*0.5); float dd=length(pw-dr*t);
  m=max(m,(1.0-smoothstep(wid*0.3,wid,dd))*(0.4+0.6*h21(cm+seed*11.0))); }
 return m; }
// pits: micrometeorite craters, dark bowl with a bright raised rim
vec2 pits(vec2 u, float G0, float rmax, float seed){
 vec2 G=floor(vec2(uLx,uLy)/G0+0.5); vec2 q=u*G, ic=floor(q), fp=fract(q); float bowl=0.0, rim=0.0;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 cid=mod(ic+g,G); vec2 r=h22(cid+seed+uSeed); if(r.x>0.32) continue; vec2 o=0.2+0.6*h22(cid+seed*2.0+uSeed);
  vec2 dv=(g+o-fp)/G*vec2(uLx,uLy); float R=rmax*(0.25+0.75*h21(cid+seed*4.0)); float d=length(dv); bowl=max(bowl,smoothstep(R,R*0.2,d)); rim=max(rim,exp(-pow((d-R*1.05)/(R*0.22),2.0))*0.8); }
 return vec2(bowl,rim); }
struct Sf { float h; float seam; float lip; float chip; float bare; float bolt; float ring; float sc; float pit; float rimP; float glass; float frame; float edgeW; Pn q; };
Sf surf(vec2 u){
 Sf s; Pn q=panel(u); s.q=q; vec3 b=bolts(q); vec2 w=wins(u); vec2 pt=pits(u,0.09,0.0042,3.0); vec2 pt2=pits(u,0.035,0.0018,9.0);
 float sc1=scr(u,0.24,0.34,0.0034,2.0), sc2=scr(u,0.07,0.09,0.0016,6.0); s.sc=max(sc1*0.9,sc2*0.7);
 s.seam=1.0-smoothstep(0.0,0.0042,q.de); s.lip=0.5*exp(-pow((q.de-0.0075)/0.0035,2.0)); s.edgeW=exp(-q.de/0.016);
 float lvl=(h21(q.id*1.7+q.row*5.0+uSeed)-0.5)*1.7;
 float ch=fb(u,24.0)*0.52+fb(u,80.0)*0.22+s.edgeW*0.40+b.y*0.08+(fb(u,5.0)-0.5)*0.3+s.sc*0.18; float wr=0.12*uWear;
 s.chip=smoothstep(0.69-wr,0.74-wr,ch); s.bare=smoothstep(0.80-wr,0.84-wr,ch+0.05*s.sc);
 s.bolt=b.x; s.ring=b.y; s.pit=max(pt.x,pt2.x); s.rimP=max(pt.y,pt2.y); s.glass=w.x; s.frame=w.y;
 float h=lvl-3.2*s.seam+0.8*s.lip+(fb(u,3.0)-0.5)*0.9+1.0*s.bolt-0.55*s.chip-0.35*s.bare-1.1*s.pit+0.25*s.rimP-0.9*s.sc*0.5-3.4*s.glass+0.9*s.frame
  +(pn(u*vec2(uLx,uLy)*90.0,floor(vec2(uLx,uLy)*90.0))-0.5)*0.18+(pn(u*vec2(uLx,uLy)*28.0,floor(vec2(uLx,uLy)*28.0))-0.5)*0.35;
 s.h=h; return s; }
void main(){
 vec2 u=vUv;
 if(uOut==1){ float e=1.0/uSize; float hx=surf(u+vec2(e,0.0)).h-surf(u-vec2(e,0.0)).h, hy=surf(u+vec2(0.0,e)).h-surf(u-vec2(0.0,e)).h; float tx=uLx/uSize*2.0, ty=uLy/uSize*2.0;
  vec3 n=normalize(vec3(-hx*0.001/tx*uNS,-hy*0.001/ty*uNS,1.0)); gl_FragColor=vec4(n*0.5+0.5,1.0); return; }
 Sf s=surf(u); Pn q=s.q; vec2 P=u*vec2(uLx,uLy);
 // paint: plate tone and tint, sun-bleach and dirt in large patches, soot streaks along the ring
 float tone=0.78+0.44*h21(q.id*2.3+q.row*3.0+uSeed*1.3); vec3 paint=uBase*tone*mix(vec3(1.0),vec3(1.04,1.0,0.93),h21(q.id+q.row*9.0+4.0));
 paint*=0.62+0.62*fb(u,2.0); paint*=0.80+0.34*fb(u,12.0); paint*=0.88+0.24*fb(u,35.0);
 float stk=smoothstep(0.50,0.82,fbA(u,floor(vec2(3.0,34.0)*vec2(uLx,uLy)/1.8+0.5)+vec2(0.0,0.0)))*(0.5+0.5*fb(u,6.0));
 vec3 mk=vec3(0.0); float mka=0.0; { vec4 m4=texture2D(uMarks,u); mk=m4.rgb; mka=m4.a; }
 paint=mix(paint,mk,mka*0.92*(1.0-0.75*s.chip));
 paint*=1.0-0.42*stk; paint=mix(paint,vec3(0.10,0.075,0.055),0.16*s.ring*(0.5+0.5*h21(q.id+s.q.l)));       // dirt round the bolts, a little rust in it
 float rustS=smoothstep(0.62,0.9,fb(u,16.0))*s.edgeW; paint=mix(paint,vec3(0.30,0.14,0.07),rustS*0.5);
 paint*=1.0-0.62*s.seam; paint*=1.0-0.22*s.pit; paint+=0.025*s.rimP*(1.0-s.chip);
 vec3 prim=uPrimer*(0.7+0.6*fb(u,50.0)); vec3 steel=vec3(0.50,0.51,0.53)*(0.75+0.45*fb(u,90.0))*(0.85+0.3*pn(u*vec2(uLx,uLy)*300.0,floor(vec2(uLx,uLy)*300.0)));
 vec3 col=mix(paint,prim,s.chip); col=mix(col,steel,s.bare); col=mix(col,vec3(0.78,0.78,0.8),s.sc*0.55*(1.0-s.bare*0.5));
 col=mix(col,vec3(0.012,0.016,0.024),s.glass); col=mix(col,col*0.55,s.frame*0.5);
 float ao=clamp(1.0-0.55*s.seam-0.25*s.pit-0.35*s.glass-0.18*s.ring,0.2,1.0); col*=ao;
 float rough=mix(0.52+0.22*fb(u,10.0)+0.12*stk,0.82,s.chip); rough=mix(rough,0.34+0.2*fb(u,60.0),s.bare); rough=mix(rough,0.3,s.sc*0.7); rough=mix(rough,0.12,s.glass); rough=mix(rough,0.86,s.seam*0.8);
 float met=mix(0.05,0.35,s.chip); met=mix(met,0.92,s.bare); met=mix(met,0.8,s.sc*0.6); met=mix(met,0.0,s.glass);
 if(uOut==0) gl_FragColor=vec4(clamp(col,0.0,1.0),1.0); else gl_FragColor=vec4(ao,clamp(rough,0.05,1.0),clamp(met,0.0,1.0),1.0); }`;
  /* bakes one hull tile set: {map (sRGB), normal, orm}. o: base, primer, lx, ly (physical size of the tile), rows (edges from the top, cols, offsets), size, wear, win, marks (canvas), seed */
  const hex3 = h => new T.Vector3(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);      // raw sRGB triple: the maps carry sRGB values and say so
  function hullBake(renderer, o) {
    const size = o.size || 1024, mk = (out, srgb, aniso) => {
      const rt = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false });
      rt.texture.wrapS = rt.texture.wrapT = T.RepeatWrapping; rt.texture.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); if (srgb) rt.texture.colorSpace = T.SRGBColorSpace;
      const E = o.edges.slice(), C = o.cols.slice(), F = o.offs.slice(); while (E.length < 6) E.push(1); while (C.length < 5) C.push(1); while (F.length < 5) F.push(0);
      const mat = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: HULL_FS, depthTest: false, depthWrite: false,
        uniforms: { uSeed: { value: o.seed || 3.3 }, uSize: { value: size }, uLx: { value: o.lx }, uLy: { value: o.ly }, uWear: { value: o.wear == null ? 1 : o.wear }, uNS: { value: o.ns || 1.0 }, uOut: { value: out }, uNR: { value: o.cols.length }, uWin: { value: o.win ? 1 : 0 },
          uBase: { value: hex3(o.base) }, uPrimer: { value: hex3(o.primer || 0x3a342c) }, uEdge: { value: E }, uCols: { value: C }, uOffs: { value: F }, uMarks: { value: o.marks } } });
      const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), sc = new T.Scene(); sc.add(quad); const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(prev); quad.geometry.dispose(); mat.dispose(); return rt;
    };
    return { map: mk(0, true, 8).texture, normal: mk(1, false, 8).texture, orm: mk(2, false, 8).texture };
  }
  /* stencil marks for a tile (white paint, yellow hazard, red): panel numbers, arrows, a keep-out, in the studio sign font. Drawn on the tile in tile fractions. */
  function hullMarks(list, w, h) {
    const [c, g] = canvas(w, h); g.clearRect(0, 0, w, h);
    for (const m of list) {
      g.save(); g.translate(m.x * w, m.y * h); g.fillStyle = m.c || 'rgb(226,224,212)'; const px = m.s * h; g.font = window.Shell && Shell.font ? Shell.font.sign(px, 700) : `700 ${px}px "Barlow Semi Condensed", Impact, sans-serif`;
      if (g.letterSpacing !== undefined) g.letterSpacing = (px * 0.1) + 'px'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (m.hz) { g.fillRect(-m.hz * w * 0.5, -px * 0.5, m.hz * w, px); g.fillStyle = 'rgba(20,20,22,0.95)'; for (let k = -12; k < 14; k++) { g.beginPath(); g.moveTo((k * 0.0165 - 0.006) * w, px * 0.5); g.lineTo((k * 0.0165 + 0.006) * w, px * 0.5); g.lineTo((k * 0.0165 + 0.018) * w, -px * 0.5); g.lineTo((k * 0.0165 + 0.006) * w, -px * 0.5); g.fill(); } }
      else g.fillText(m.t, 0, 0);
      g.restore();
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  }

  function buildArk(library, opts) {
    lib = library; T = lib.T;
    const g = new T.Group(), M = [], mat = (o) => { const m = new T.MeshStandardMaterial(o); M.push(m); return m; };
    const white = panels('#c9c8c0', 3, 4), grey = panels('#8d9094', 8, 8), dark = panels('#45484c', 21, 4), fo = foil(4);
    const GR = opts && opts.renderer, phoneQ = !!(window.Mobile && window.Mobile.phone);
    let hullW, hullG, hullD, HR = null;
    if (GR) {      // v1.02: real hull (GPU bake). Without a renderer (the games that reuse this model) the old canvas panels stay.
      const rows4 = { edges: [0, 0.25, 0.5, 0.75, 1], cols: [4, 4, 4, 4], offs: [0, 0.5, 0, 0.5] };
      const mkW = hullMarks([{ t: 'A-02', x: 0.13, y: 0.12, s: 0.05 }, { t: 'NO STEP', x: 0.63, y: 0.62, s: 0.04 }, { t: 'B-11', x: 0.38, y: 0.87, s: 0.05 }], 1024, 1024), mkD = hullMarks([{ t: 'D-07', x: 0.38, y: 0.37, s: 0.05 }], 1024, 1024);
      HR = { white: hullBake(GR, Object.assign({ base: 0xb4b2a9, primer: 0x3a3329, lx: 1, ly: 1, size: phoneQ ? 512 : 1024, wear: 0.9, seed: 3.3, marks: mkW }, rows4)), dark: hullBake(GR, Object.assign({ base: 0x454950, primer: 0x242220, lx: 1, ly: 1, size: phoneQ ? 512 : 1024, wear: 1.1, seed: 8.1, marks: mkD }, rows4)) };
      const hm = (B, o) => mat(Object.assign({ map: B.map, normalMap: B.normal, normalScale: new T.Vector2(1, 1), roughnessMap: B.orm, metalnessMap: B.orm, metalness: 1, roughness: 1 }, o || {}));
      hullW = hm(HR.white); hullG = hm(HR.white, { color: 0x8a8e94 }); hullD = hm(HR.dark);
    } else {
      hullW = mat({ map: white.map, roughnessMap: white.rough, bumpMap: white.bump, bumpScale: 1.2, metalness: 0.25, roughness: 1 });
      hullG = mat({ map: grey.map, roughnessMap: grey.rough, bumpMap: grey.bump, bumpScale: 1.2, metalness: 0.5, roughness: 1 });
      hullD = mat({ map: dark.map, roughnessMap: dark.rough, bumpMap: dark.bump, bumpScale: 1.2, metalness: 0.5, roughness: 1 });
    }
    const uvs = (g, a, b) => { const uv = g.attributes.uv; if (GR) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); return g; };
    const gold = mat({ map: fo.map, bumpMap: fo.bump, bumpScale: 1.1, metalness: 0.55, roughness: 0.52, color: 0xdccaa0 });      // foil, not a mirror: at metalness 0.95 it reflected the fill and bloomed like a lamp
    const steel = mat({ color: 0x777a7d, metalness: 0.9, roughness: 0.42 });
    const copper = mat({ color: 0xa8683c, metalness: 0.95, roughness: 0.34 });
    const radT = radiator(), rad = mat({ map: radT.map, bumpMap: radT.bump, bumpScale: 1.4, color: 0xa8aaac, metalness: 0.3, roughness: 0.62, side: T.DoubleSide });
    const win = windows(), plate = panels('#7b7e82', 17, 4); plate.bump.repeat.set(26, 3); plate.rough.repeat.set(26, 3);
    let ringM;
    if (GR) {      // the ring: one tile is 1/8 of the ring long and the whole tube round (windows: 20 per tile, matching the emissive map's 160), five rows: plate, rail, window band, rail, plate
      const mkR = hullMarks([{ t: 'R4-07', x: 0.125, y: 0.135, s: 0.05 }, { t: 'AFT >>', x: 0.625, y: 0.135, s: 0.04 }, { t: 'NO STEP', x: 0.25, y: 0.92, s: 0.04 }, { x: 0.75, y: 0.92, s: 0.04, hz: 0.2 }, { t: 'R4-08', x: 0.875, y: 0.135, s: 0.03 }], 1024, 1024);
      const RB = hullBake(GR, { base: 0x6c6e72, primer: 0x2a241c, lx: 2 * Math.PI * 2.25 / 8, ly: 2 * Math.PI * 0.3, size: phoneQ ? 1024 : 2048, wear: 1.0, seed: 5.7, win: true, ns: 1.0, marks: mkR,
        edges: [0, 0.27, 0.31, 0.80, 0.84, 1], cols: [4, 1, 4, 1, 4], offs: [0, 0, 0, 0, 0.5] });
      for (const tx of [RB.map, RB.normal, RB.orm]) tx.repeat.set(8, 1);
      HR = HR || {}; HR.ring = RB;
      ringM = mat({ map: RB.map, normalMap: RB.normal, normalScale: new T.Vector2(1, 1), roughnessMap: RB.orm, metalnessMap: RB.orm, metalness: 1, roughness: 1, emissiveMap: win.emissive, emissive: 0xffffff, emissiveIntensity: 1.3 });
    } else ringM = mat({ map: win.map, emissiveMap: win.emissive, emissive: 0xffffff, emissiveIntensity: 1.3, bumpMap: plate.bump, bumpScale: 1.6, roughnessMap: plate.rough, metalness: 0.55, roughness: 1 });      // plate seams and rivets on the hull of the ring, for the camera that sits half a metre from it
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
    add(uvs(roundBox(0.9, 0.9, 1.5, 0.08), 1, 1), hullW, 0, 0, -3.0); add(uvs(roundBox(0.8, 0.8, 1.1, 0.08), 1, 1), hullG, 0, 0, -1.9);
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
    add(uvs(cyl(0.55, 0.55, 1.2, 40), 3.5, 1.2), hullW, 0, 0, 3.55);
    add(uvs(cyl(0.9, 0.9, 0.08, 48), 5, 0.3), hullD, 0, 0, 2.9); add(new T.TorusGeometry(0.9, 0.035, 8, 64), steel, 0, 0, 2.9);
    for (let k = 0; k < 6; k++) add(cyl(0.64, 0.64, 0.035, 36), steel, 0, 0, 3.05 + k * 0.17);                      // cooling fins on the reactor
    add(uvs(cyl(0.585, 0.585, 0.22, 36), 3.6, 0.3), hullD, 0, 0, 3.98);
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
    const cone = add(uvs(new T.ConeGeometry(1.35, 1.2, 64, 1, true).rotateX(-Math.PI / 2), 8, 1.3), hullD, 0, 0, -4.75); cone.material = GR ? mat({ map: HR.dark.map, normalMap: HR.dark.normal, roughnessMap: HR.dark.orm, metalnessMap: HR.dark.orm, metalness: 0.9, roughness: 1, side: T.DoubleSide }) : mat({ map: dark.map, bumpMap: dark.bump, bumpScale: 3, roughness: 0.95, metalness: 0.2, side: T.DoubleSide });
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
