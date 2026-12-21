/* PROXIMA: the opening film, third version (round 3). New shots, new cameras, a metallic visitor, sound and narration.
   Every picture is a pure function of the film time t (no per-frame randomness), so any second can be rendered and checked: IntroFilm.at(t).
   Shots (storyboard in STORYBOARD.md): 1 PLATES (blink comparator, drawn in 2D) / 2 VISITOR (iron-nickel body turning in raking light, cut Widmanstatten face)
   / 3 MOON (Earth over the regolith, the dated path) / 4 SEAM (the body parts, a train of hot iron) / 5 STATION (the night pass: fireball, shock cone, impact)
   / 6 YARD (a welder's visor, ring 4) / 7 BURN (a buoy camera, the Ark leaves) / 8 PROXIMA (the other star rises) / title.
   Sound: core/audio.js (engine), intro/score.js (score, sound design, cues), intro/voice/*.m4a (narration; tools/make_voice.sh). Silent fallback always works.
   Public API kept for the hub: window.Intro.play(root, {seek, done}), window.IntroFilm.at/setup/END/SHOTS. */
(function () {
  'use strict';
  const BASE = ((document.currentScript && document.currentScript.src) || '').replace(/intro\/intro\.js.*$/, '');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ease = t => t * t * (3 - 2 * t), easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), easeIn = t => t * t * t;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(hash(i, 3), hash(i + 1, 3), u) * 2 - 1; };

  /* ---------- the timeline (shared with the score) ---------- */
  const TL = () => window.IntroScore.TL;
  const SHOT_IDS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'TT'];
  const SHOTS = [];                        // filled once the score is loaded: [{id, t0, dur}]
  let END = 101;
  const FADES = { S1: [0.35, 0.12], S2: [0.15, 0.7], S3: [0.7, 0.0], S4: [0.0, 0.5], S5: [0.45, 0.9], S6: [0.7, 0.0], S7: [0.0, 0.6], S8: [0.7, 0], TT: [0, 1.3] };      // [in, out] seconds of black
  const TAGS = { S1: 'SURVEY LOG', S2: 'VISITOR  /  IRON-NICKEL  /  SPIN 9.0 MIN  /  TIME-LAPSE X60', S3: 'EARTH ORBIT  /  IMPACT CORRIDOR', S4: 'SEAM FAILURE  /  FRAGMENT TRAIN', S5: 'ORBITAL STATION  /  NIGHT PASS', S6: 'ARK YARD  /  RING 4  /  EVA 2', S7: 'MAIN DRIVE  /  BURN', S8: 'PROXIMA b  /  ORBIT', TT: '' };

  let root = null, st = null, T = null, lib = null, tex = null, scene = null, cam = null, built = false;
  let ui = {}, hud = null, hx = null, hudK = 1, W = 720, H = 420, U = 1;
  let S = {}, E = null, ark = null, metal = null, env = null, subs = [], voiceInfo = null;
  const F = { disp: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, Menlo, Consolas, monospace', text: 'system-ui, sans-serif' };
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const phone = () => !!(window.Mobile && window.Mobile.phone), touchy = () => !!(window.Mobile && window.Mobile.touch);

  /* ---------- loading ---------- */
  function loadScript(src) {
    return new Promise((ok, no) => { if (document.querySelector('script[data-fx="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = BASE + src; s.dataset.fx = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); });
  }
  function needs() {
    let p = Promise.resolve();
    [['ProxAudio', 'core/audio.js'], ['MetalBody', 'intro/metal.js'], ['Yard', 'intro/yard.js'], ['IntroScore', 'intro/score.js']].forEach(n => { p = p.then(() => window[n[0]] ? 0 : loadScript(n[1])); });
    return p;
  }
  function fonts() {
    const cs = getComputedStyle(document.documentElement), g = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    const Sh = window.Shell; if (Sh && Sh.fonts) { F.disp = Sh.fonts.sign; F.mono = Sh.fonts.mono; F.text = Sh.fonts.text; } else { F.disp = g('--sign', F.disp); F.mono = g('--mono', F.mono); F.text = g('--text', F.text); }
    const ld = (w, s, f) => document.fonts && document.fonts.load ? document.fonts.load(w + ' ' + s + 'px ' + f).catch(() => 0) : Promise.resolve();
    return Promise.all([window.Shell && Shell.fontsReady ? Shell.fontsReady : 0, ld(700, 40, F.disp), ld(400, 14, F.mono), ld(400, 16, F.text), ld(700, 14, F.mono)]).then(() => document.fonts && document.fonts.ready).catch(() => 0);
  }

  /* ---------- the page furniture of the film: built here, so nothing depends on the hub's markup ---------- */
  const CSS = `
#intro .fx { position:absolute; inset:0; overflow:hidden; font-family: var(--fx-text); color:var(--fx-ink); --fx-disp: var(--sign, ${'"Source Serif Pro", Georgia, serif'}); --fx-mono: var(--mono, ui-monospace, Menlo, monospace); --fx-text: var(--text, system-ui, sans-serif); --fx-label: var(--label, var(--text, system-ui, sans-serif)); --fx-ink: var(--bone, #e6ebf5); --fx-accent: var(--ember, #ff8a3c); --fx-sig: var(--lamp, #8ee6ff); --fx-bg: var(--coal, #06070d); --fx-steel: var(--steel-2, #222840); --fx-edge: var(--edge, #4a5578); }
#intro .fx * { box-sizing:border-box; }
#intro .fx-hud { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
#intro .fx-fade { position:absolute; inset:0; background:#000; pointer-events:none; opacity:1; }
#intro .fx-flash { position:absolute; inset:0; background:#fff8ec; pointer-events:none; opacity:0; }
#intro .fx-tag { position:absolute; left:calc(22 * var(--u,1px)); top:calc(18 * var(--u,1px)); font: 500 max(9px, calc(11 * var(--u,1px)))/1.2 var(--fx-mono); letter-spacing:.16em; color:rgba(233,238,242,.62); text-shadow:0 0 6px #000; opacity:0; white-space:nowrap; }
#intro .fx-sub { position:absolute; left:6%; right:6%; bottom:calc(30 * var(--u,1px)); display:flex; flex-direction:column; align-items:flex-start; gap:calc(4 * var(--u,1px)); pointer-events:none; opacity:0; }
#intro .fx-sub::before { content:''; position:absolute; left:-7%; right:-7%; top:calc(-46 * var(--u,1px)); bottom:calc(-34 * var(--u,1px)); background:linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,.5)); pointer-events:none; }
#intro .fx-sub > * { position:relative; }
#intro .fx-sub .who { font: 600 max(9px, calc(10.5 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.22em; color:var(--fx-accent); text-shadow:0 0 8px #000; }
#intro .fx-sub .line { text-wrap:balance; max-width:min(720px, 82%); font: 400 max(13px, calc(19 * var(--u,1px)))/1.38 var(--fx-text); color:var(--fx-ink); text-shadow:0 1px 2px #000, 0 0 14px rgba(0,0,0,.9), 0 0 3px #000; }
#intro .fx-mute { position:absolute; right:calc(18 * var(--u,1px)); top:calc(14 * var(--u,1px)); width:max(34px, calc(40 * var(--u,1px))); height:max(34px, calc(40 * var(--u,1px))); display:grid; place-items:center; background:var(--ink-glass, rgba(6,7,13,.7)); border:1px solid var(--fx-edge); border-left:calc(4 * var(--u,1px)) solid var(--fx-edge); color:var(--fx-ink); border-radius:0; cursor:pointer; padding:0; z-index:3; }
#intro .fx-mute:hover, #intro .fx-mute:focus-visible { border-left-color:var(--fx-accent); outline:none; }
#intro .fx-mute.muted { color:var(--fx-sig); border-left-color:var(--fx-sig); }
#intro .fx-mute svg { width:55%; height:55%; fill:currentColor; }
#intro .fx-skip { position:absolute; right:calc(20 * var(--u,1px)); bottom:calc(10 * var(--u,1px)); font: 500 max(9px, calc(10 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.24em; color:rgba(233,238,242,.42); pointer-events:none; }
#intro .fx-title { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; opacity:0; pointer-events:none; text-align:center; }
#intro .fx-title::before { content:''; position:absolute; inset:0; background:radial-gradient(ellipse 52% 46% at 50% 50%, rgba(0,0,0,.62), rgba(0,0,0,0) 100%); }
#intro .fx-title > * { position:relative; }
#intro .fx-title .emblem { display:block; width:calc(92 * var(--u,1px)); height:calc(92 * var(--u,1px)); margin-bottom:calc(22 * var(--u,1px)); }
#intro .fx-title h1 { margin:0; font: 700 calc(88 * var(--u,1px))/1 var(--fx-disp); letter-spacing:.14em; padding-left:.14em; color:var(--fx-ink); text-shadow:0 0 calc(34 * var(--u,1px)) rgba(0,0,0,.85); }
#intro .fx-title p { margin:calc(18 * var(--u,1px)) 0 0; font: 600 max(11px, calc(15 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.5em; padding-left:.5em; color:var(--fx-accent); text-transform:uppercase; text-shadow:0 0 calc(10 * var(--u,1px)) #000, 0 1px 2px #000; }
#intro .fx-title small { margin-top:calc(34 * var(--u,1px)); font: 400 max(9px, calc(11 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.3em; color:rgba(233,238,242,.5); }
#intro .fx-gate { position:absolute; inset:0; z-index:5; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:calc(14 * var(--u,1px)); background:radial-gradient(ellipse at 50% 42%, rgba(18,24,40,.92), rgba(2,3,7,.98) 70%); text-align:center; padding:4%; }
#intro .fx-gate .studio { font: 500 max(9px, calc(11 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.34em; color:rgba(233,238,242,.8); text-transform:uppercase; }
#intro .fx-gate h2 { margin:0; font: 700 calc(50 * var(--u,1px))/1 var(--fx-disp); letter-spacing:.14em; padding-left:.14em; color:var(--fx-ink); }
#intro .fx-gate p { margin:0; max-width:34em; font: 400 max(12px, calc(16 * var(--u,1px)))/1.45 var(--fx-text); color:var(--bone-2, #b9c2d8); }
#intro .fx-gate .row { display:flex; gap:calc(14 * var(--u,1px)); flex-wrap:wrap; justify-content:center; margin-top:calc(6 * var(--u,1px)); }
#intro .fx-gate button { min-height:max(44px, calc(48 * var(--u,1px))); padding:0 calc(26 * var(--u,1px)); font: 700 max(11px, calc(13 * var(--u,1px)))/1 var(--fx-label); letter-spacing:.08em; text-transform:uppercase; color:var(--fx-ink); background:var(--fx-steel); border:1px solid var(--fx-edge); border-left:calc(5 * var(--u,1px)) solid var(--fx-edge); cursor:pointer; border-radius:0; }
#intro .fx-gate button:hover { border-left-color:var(--fx-accent); }
#intro .fx-gate button.go { color:var(--ink, #10121c); background:var(--fx-accent); border-color:var(--fx-accent); border-left-color:var(--ember-hi, #ffb27a); }
#intro .fx-gate button:hover, #intro .fx-gate button:focus-visible { outline:2px solid var(--fx-sig); outline-offset:2px; }
#intro .fx-gate .hint { font: 400 max(9px, calc(10.5 * var(--u,1px)))/1.5 var(--fx-mono); letter-spacing:.16em; color:rgba(233,238,242,.78); }
#intro .fx-gate .wait { font: 500 max(10px, calc(12 * var(--u,1px)))/1 var(--fx-mono); letter-spacing:.2em; color:var(--fx-sig); min-height:1em; }`;

  function furniture() {
    if (ui.fx && ui.fx.isConnected) return;
    if (!document.getElementById('fx-css')) { const s = document.createElement('style'); s.id = 'fx-css'; s.textContent = CSS; document.head.appendChild(s); }
    [...root.children].forEach(c => { if (c.tagName !== 'CANVAS' && !c.classList.contains('fx')) c.style.display = 'none'; });       // the older markup stays hidden
    const fx = document.createElement('div'); fx.className = 'fx';
    fx.innerHTML = `<canvas class="fx-hud"></canvas><div class="fx-flash"></div><div class="fx-fade"></div>
<div class="fx-tag"></div><div class="fx-sub"><span class="who"></span><span class="line"></span></div>
<div class="fx-title"><img class="emblem" src="assets/proxima-emblem.svg" alt=""><h1>PROXIMA</h1><p>Exodus &middot; Passage &middot; Landfall</p><small></small></div>
<button class="fx-mute" type="button" aria-label="Sound on or off"></button><div class="fx-skip"></div>
<div class="fx-gate" hidden><div class="studio">ElVec1o's Game Studios</div><h2>PROXIMA</h2>
<p>An opening film of about a hundred seconds, with music and a narrator. Sound needs your permission, so it starts here.</p>
<div class="row"><button class="go" data-m="sound" type="button">Begin, sound on</button><button data-m="silent" type="button">Begin without sound</button></div>
<div class="wait"></div><div class="hint">ANY KEY sound on &nbsp;&middot;&nbsp; S without sound &nbsp;&middot;&nbsp; ESC skip the film</div></div>`;
    root.appendChild(fx);
    ui = { fx, hud: fx.querySelector('.fx-hud'), fade: fx.querySelector('.fx-fade'), flash: fx.querySelector('.fx-flash'), tag: fx.querySelector('.fx-tag'), sub: fx.querySelector('.fx-sub'), who: fx.querySelector('.who'), line: fx.querySelector('.line'),
      title: fx.querySelector('.fx-title'), mute: fx.querySelector('.fx-mute'), skip: fx.querySelector('.fx-skip'), gate: fx.querySelector('.fx-gate'), wait: fx.querySelector('.wait'), tsub: fx.querySelector('.fx-title small') };
    hud = ui.hud; hx = hud.getContext('2d');
    ui.skip.textContent = touchy() ? 'TAP TO SKIP' : 'ANY KEY TO SKIP'; if (touchy()) { const hh = ui.gate.querySelector('.hint'); if (hh) hh.style.display = 'none'; }
    ui.tsub.textContent = '';      // the build number belongs to the hub, not to the title card
  }
  const ICON_ON = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9zM16.5 12a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9zM16 9.4l1.4-1.4 2.6 2.6 2.6-2.6L24 9.4 21.4 12l2.6 2.6-1.4 1.4-2.6-2.6-2.6 2.6-1.4-1.4 2.6-2.6z"/></svg>';
  function muteIcon() { ui.mute.classList.toggle('muted', !(window.ProxAudio && window.ProxAudio.running && !window.ProxAudio.muted)); ui.mute.innerHTML = (window.ProxAudio && window.ProxAudio.running && !window.ProxAudio.muted) ? ICON_ON : ICON_OFF; ui.mute.setAttribute('aria-pressed', String(!(window.ProxAudio && window.ProxAudio.running && !window.ProxAudio.muted))); }

  /* ---------- small helpers for the pictures ---------- */
  function vn(x, y, z) { // value noise for terrain (JS)
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), h = (a, b, c) => hash(a * 1.7 + c * 5.3, b + c * 2.1), L = mix;
    return L(L(L(h(ix, iy, iz), h(ix + 1, iy, iz), u), L(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), u), v), L(L(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), u), L(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), u), v), w);
  }
  const fbmJ = (x, y, o) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y, i * 3.1); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; a *= 0.5; } return s; };

  /* the lens pass: chromatic fringing and a little barrel at the edges, an anamorphic streak from very bright things (motivated: only the burn, the star and the fireball
     use it), and the colour of each shot (tint of the shadows and the lights, saturation). Sits before the grade, in linear light. */
  const LENS = {
    uniforms: { tDiffuse: { value: null }, uCA: { value: 0.0012 }, uBarrel: { value: 0.04 }, uStreak: { value: 0 }, uThr: { value: 1.6 }, uSat: { value: 1 }, uLo: { value: new Float32Array([1, 1, 1]) }, uHi: { value: new Float32Array([1, 1, 1]) }, uAsp: { value: 1.7 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uCA,uBarrel,uStreak,uThr,uSat,uAsp; uniform vec3 uLo,uHi; varying vec2 vUv;
void main(){ vec2 p=vUv-0.5; vec2 pa=p*vec2(uAsp,1.0); float r2=dot(pa,pa), rm=0.25*(uAsp*uAsp+1.0); vec2 uv=p*(1.0+uBarrel*r2)/(1.0+uBarrel*rm)+0.5; vec2 ca=p*uCA*(0.5+r2*3.5);      // the field is zoomed by the barrel at the corner: no sample ever leaves the picture (no smeared edge pixels)
 vec3 c=vec3(texture2D(tDiffuse,uv+ca).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-ca).b);
 if(uStreak>0.001){ vec2 tx=1.0/vec2(textureSize(tDiffuse,0)); vec3 s=vec3(0.0); float ws=0.0; float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5;
  for(int i=-12;i<=12;i++){ float o=float(i)+jit; float w=exp(-abs(o)*0.165); vec3 b=max(texture2D(tDiffuse,uv+vec2(o*tx.x*5.25,0.0)).rgb-uThr,0.0); s+=b*w; ws+=w; }      // 25 taps, 5.25 px apart, jittered (the same 130 px reach as the old 37 taps at 3.5 px, a third cheaper): a line, not a row of dots
  c+=s/ws*uStreak*vec3(0.55,0.85,1.5)*3.0; }
 float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=mix(vec3(l),c,uSat); c*=mix(uLo,uHi,clamp(l*0.8,0.0,1.0));
 gl_FragColor=vec4(c,1.0); }`
  };
  /* depth of field: the metal writes its circle of confusion into alpha (1 - coc); everything else leaves alpha at 1 and stays sharp. 16 golden-angle taps, a tap counts only if its own blur reaches the pixel. Off (not run) unless a shot asks. */
  const DOF = {
    uniforms: { tDiffuse: { value: null }, uMax: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uMax; varying vec2 vUv;
void main(){ vec4 c=texture2D(tDiffuse,vUv); float coc=1.0-c.a; if(coc<0.02){ gl_FragColor=vec4(c.rgb,1.0); return; }
 vec2 tx=1.0/vec2(textureSize(tDiffuse,0)); float R=coc*uMax; vec3 sum=c.rgb; float ws=1.0; float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.2831853;
 for(int i=0;i<16;i++){ float a=float(i)*2.39996+jit, rr=sqrt((float(i)+0.5)/16.0); vec2 o=vec2(cos(a),sin(a))*rr*R; vec4 q=texture2D(tDiffuse,vUv+o*tx); float qc=(1.0-q.a)*uMax; float w=q.a<0.999?smoothstep(rr*R*0.6,rr*R*1.1+0.5,qc+0.5):0.35; sum+=q.rgb*w; ws+=w; }
 gl_FragColor=vec4(sum/ws,1.0); }`
  };
  let lensPass = null, dofPass = null;
  function dof(focus, aper, maxPx) { metal.setDof(focus || 10, aper || 0); dofPass.enabled = !!aper; dofPass.uniforms.uMax.value = (maxPx || 14) * (H / 720) * Math.min(window.devicePixelRatio || 1, 2); }
  function lens(o) {
    const u = lensPass.uniforms; o = o || {};
    u.uCA.value = o.ca == null ? 0.0004 : o.ca; u.uBarrel.value = o.barrel == null ? 0 : o.barrel; u.uStreak.value = o.streak || 0; u.uThr.value = o.thr || 1.6; u.uSat.value = o.sat == null ? 0.97 : o.sat;
    u.uLo.value.set(o.lo || [0.96, 1.0, 1.05]); u.uHi.value.set(o.hi || [1.05, 1.0, 0.94]);      // the one grade of the film: cool shadows, warm lights (a shot may lean, none may leave it) u.uAsp.value = cam.aspect;
  }

  /* the sky behind the stars, baked once into an equirectangular half-float texture: a soft nebula in purple, blue and grey with dark absorbing dust lanes and patches (domain-warped
     low-frequency fbm; ridged fbm for the lanes), a faint unresolved star haze in the band. It is a pure function of direction: slow parallax is only the slow turn of the sphere (uRot).
     The same texture is drawn into the metal's environment cube, so the metal reflects the sky that is on the screen. MODEL: structure; TUNING: levels (Sotto's sky is the bar). */
  const NEB_FS = `varying vec2 vUv; ${Gfx.NOISE.replace('i<6', 'i<5')}
void main(){ float lon=(vUv.x-0.5)*6.2831853, lat=(vUv.y-0.5)*3.1415927; vec3 d=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
 float bx=(d.y-d.x*0.35)*2.3, band=exp(-bx*bx);
 vec3 w=d*1.6+1.4*vec3(fbm(d*1.3+3.0),fbm(d*1.3+8.0),fbm(d*1.3+13.0));
 float cloud=fbm(w*1.5), c2=fbm(d*4.6+w*0.8+4.0);
 float em=smoothstep(0.28,0.82,cloud)*(0.22+0.95*band);
 vec3 purple=vec3(0.105,0.075,0.130), blue=vec3(0.062,0.072,0.125), grey=vec3(0.115,0.100,0.118);
 vec3 c=vec3(0.0135,0.0135,0.0255);
 c+=mix(blue,purple,smoothstep(0.35,0.68,fbm(d*2.1+20.0)))*em*(0.55+0.9*c2);
 c+=grey*band*band*pow(c2,2.4)*0.9;
 c+=vec3(0.02,0.042,0.085)*pow(fbm(d*1.7+8.0),3.0)*0.9;
 float lane=1.0-abs(2.0*fbm(w*1.25+11.0)-1.0); lane=smoothstep(0.55,0.97,lane);
 float blot=smoothstep(0.52,0.76,fbm(d*3.1+w*0.6+30.0));
 float absorb=clamp(lane*0.8+blot*0.7,0.0,1.0);
 c*=1.0-absorb*(0.22+0.55*clamp(band*1.4+0.2,0.0,1.0));
 c+=band*vec3(1.0,0.95,1.05)*pow(max(fbm(d*60.0+3.0)-0.52,0.0)*3.2,2.0)*0.05*(1.0-absorb);
 gl_FragColor=vec4(c,1.0); }`;
  function buildNebula() {
    const W2 = phone() ? 1024 : 2048, H2 = W2 / 2;
    const rt = new T.WebGLRenderTarget(W2, H2, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping });
    const bake = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: NEB_FS }));
    const sc = new T.Scene(); sc.add(bake); const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), r = st.renderer, prev = r.getRenderTarget(); r.setRenderTarget(rt); r.render(sc, oc); r.setRenderTarget(prev); bake.geometry.dispose(); bake.material.dispose();
    S.nebTex = rt.texture;
    const m = new T.Mesh(new T.SphereGeometry(4600, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uK: { value: 1 }, uRot: { value: new T.Matrix3() }, uTex: { value: rt.texture } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uK; uniform mat3 uRot; uniform sampler2D uTex; varying vec3 vP;
void main(){ vec3 d=uRot*normalize(vP); vec2 uv=vec2(atan(d.z,d.x)/6.2831853+0.5, asin(clamp(d.y,-1.0,1.0))/3.1415927+0.5); gl_FragColor=vec4(texture2D(uTex,uv).rgb*uK,1.0); }` }));
    m.renderOrder = -2; m.frustumCulled = false; return m;
  }
  /* the sky of a shot: the turn of the sphere (a, radians, plus a very slow drift with the shot's own clock s) and the level */
  function sky(a, s, k) { const R = new T.Matrix4().makeRotationY(a + 0.0016 * s); S.neb.visible = true; S.neb.material.uniforms.uRot.value.setFromMatrix4(R); S.neb.material.uniforms.uK.value = k == null ? 1 : k; S.skyRot = S.neb.material.uniforms.uRot.value; metal.setSky(S.skyRot, 0.8); S.neb.material.uniforms.uK.value *= 1.7; }

  /* Proxima b, built for the film (the generic Gfx.planet was a flat disc with a rim): a tidally locked world under a red dwarf. MODEL: the substellar hemisphere is warm land and dark ocean with a sun glint and a
     dense cloud cap at the substellar point; the night hemisphere is ice; the sunset belt in between is where people can live. Lit by one red-orange sun, a faint violet ambient on the night side, and a real
     atmosphere: a short ray march through a shell (Rayleigh-like blue-violet at the limb and in the terminator, orange where the red sun is behind the air). TUNING: all colours and densities. */
  function buildProxima() {
    const group = new T.Group(), R0 = 40, noise = Gfx.NOISE.replace('i<6', 'i<5');
    const u = { uSun: { value: V(1, 0.2, 0.3).normalize() }, uSunPow: { value: 6.5 }, uT: { value: 0 }, uSeed: { value: 5.2 }, uR0: { value: R0 }, uRa: { value: R0 * 1.045 }, uSunCol: { value: new T.Color(1.0, 0.56, 0.3) } };
    const vs = 'varying vec3 vP; varying vec3 vW; varying vec3 vWp; varying vec3 vC; varying float vK; varying vec3 vMx; varying vec3 vMy; varying vec3 vMz; void main(){ vMx=normalize((modelMatrix*vec4(1.0,0.0,0.0,0.0)).xyz); vMy=normalize((modelMatrix*vec4(0.0,1.0,0.0,0.0)).xyz); vMz=normalize((modelMatrix*vec4(0.0,0.0,1.0,0.0)).xyz); vC=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vK=length((modelMatrix*vec4(1.0,0.0,0.0,0.0)).xyz); vP=position; vW=normalize((modelMatrix*vec4(normal,0.0)).xyz); vec4 w=modelMatrix*vec4(position,1.0); vWp=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
    /* v1.02 round 7 (S8 was a B: flat blotches, no weather, no relief). Gradient noise (the value noise made honeycomb), domain-warped continents with ridged mountains and a hill-shaded relief that
       shows at the terminator, climate by temperature (hot dry day side, dark teal and violet vegetation in the habitable belt, tundra and snow, a frozen night side with cracked sea ice, polar caps),
       a sunlit ocean with a bright glint and a sky reflection at the limb, clouds with a substellar storm mass, self-shadow and a shadow on the ground, and a red-orange terminator glow.
       MODEL: tidally locked, the axis is y; every colour and threshold is TUNING. */
    const PBN = `
vec3 hh3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453123)*2.0-1.0; }
float gn(vec3 p){ vec3 i=floor(p), f=fract(p); vec3 u=f*f*f*(f*(f*6.0-15.0)+10.0);
 float a=dot(hh3(i),f), b=dot(hh3(i+vec3(1,0,0)),f-vec3(1,0,0)), c=dot(hh3(i+vec3(0,1,0)),f-vec3(0,1,0)), d=dot(hh3(i+vec3(1,1,0)),f-vec3(1,1,0));
 float e=dot(hh3(i+vec3(0,0,1)),f-vec3(0,0,1)), g=dot(hh3(i+vec3(1,0,1)),f-vec3(1,0,1)), h=dot(hh3(i+vec3(0,1,1)),f-vec3(0,1,1)), k=dot(hh3(i+vec3(1,1,1)),f-vec3(1,1,1));
 return mix(mix(mix(a,b,u.x),mix(c,d,u.x),u.y),mix(mix(e,g,u.x),mix(h,k,u.x),u.y),u.z); }
float gfb(vec3 p,int o){ float a=0.5,s=0.0; for(int i=0;i<6;i++){ if(i>=o) break; s+=a*gn(p); p=p*2.02+vec3(5.2,1.3,8.7); a*=0.5; } return s; }`;
    const PBC = `
float cdens(vec3 n, float d, float seed, float tt){
 vec3 q=n*vec3(1.5,2.5,1.5)+seed*2.0; q+=0.85*vec3(gn(q*1.2+3.0),gn(q*1.2+8.0),gn(q*1.2+13.0));
 float c=0.5+0.75*gfb(q*1.4+tt*0.003,5); float dens=smoothstep(0.52,0.80,c);
 float storm=smoothstep(0.50,0.97,d)*smoothstep(0.30,0.62,0.5+0.8*gfb(q*0.8+5.0,3)); dens=max(dens,storm*0.96);
 dens*=0.72+0.5*(0.5+0.7*gfb(q*5.0,3)); return clamp(dens*(0.45+0.65*smoothstep(-0.35,0.7,d)),0.0,1.0); }`;
    /* BAKE: the planet's ground (albedo, height) and its air (cloud, land, ice) are drawn ONCE into two equirectangular half-float pictures (2048 x 1024, 1024 x 512 on phones); the per-frame shaders only look them up.
       (The first version evaluated about a hundred gradient-noise octaves per pixel every frame: S8 fell to 30 fps at 720 x 420 at ratio 2. Now one texture tap each.) The climate is baked for the sun as the film frames it
       (Lo0: the star's direction at the start of S8, turned back by the planet's yaw), which moves less than 3 degrees during the shot. */
    const HFN = `
float Hf(vec3 q,int o){ float e0=0.5+0.62*gfb(q,o); float rg=1.0-abs(gn(q*3.1+3.7)); rg*=rg; return e0+rg*smoothstep(0.52,0.68,e0)*0.17; }`;
    const BAKE_FS = `precision highp float; uniform float uSeed; uniform vec3 uLo; uniform int uOut; varying vec2 vUv;
${PBN}
${PBC}
${HFN}
void main(){
 float lon=(vUv.x-0.5)*6.2831853, phi=(vUv.y-0.5)*3.14159265; float cph=cos(phi); vec3 n=vec3(cph*cos(lon),sin(phi),cph*sin(lon)); float d=dot(n,uLo);
 vec3 wq=vec3(gn(n*1.5+uSeed),gn(n*1.5+uSeed+7.3),gn(n*1.5+uSeed+13.1)); vec3 q=n*1.7+0.8*wq+uSeed;
 float H=Hf(q,5); float sea=0.5; float land=smoothstep(sea-0.005,sea+0.005,H);
 float lat=abs(n.y); float dn=0.5+0.5*gfb(n*14.0+uSeed,4);
 float T=0.5+0.55*d-0.32*lat-0.9*max(H-0.64,0.0);
 vec3 desert=mix(vec3(0.50,0.27,0.13),vec3(0.66,0.46,0.27),dn); desert=mix(desert,vec3(0.14,0.085,0.065),smoothstep(0.60,0.78,0.5+0.8*gfb(n*4.5+11.0,3))*smoothstep(0.55,0.85,T));
 float wet=smoothstep(0.42,0.66,0.5+0.8*gfb(n*3.2+19.0,3)); vec3 veg=mix(vec3(0.05,0.17,0.11),vec3(0.17,0.18,0.07),dn); veg=mix(veg,vec3(0.11,0.07,0.17),smoothstep(0.55,0.8,0.5+0.8*gfb(n*6.0+23.0,3))*0.8);
 vec3 dry=mix(vec3(0.36,0.25,0.15),vec3(0.46,0.34,0.20),dn); vec3 temp=mix(dry,veg,wet);
 vec3 tundra=mix(vec3(0.30,0.28,0.26),vec3(0.44,0.42,0.40),dn);
 vec3 landC=mix(tundra,mix(temp,desert,smoothstep(0.62,0.82,T)),smoothstep(0.28,0.44,T));
 landC=mix(landC,vec3(0.86,0.91,0.97),clamp(smoothstep(0.28,0.14,T)+smoothstep(0.76,0.90,H)*0.85,0.0,1.0));
 landC*=0.8+0.4*(0.5+0.5*gfb(n*40.0+uSeed,3));
 vec3 seaC=mix(vec3(0.008,0.030,0.070),vec3(0.045,0.23,0.27),smoothstep(sea-0.13,sea,H));
 float polar=smoothstep(0.82,0.92,lat+0.07*gfb(n*6.0+31.0,3)); float night=smoothstep(0.10,-0.30,d); float iceS=clamp(night+polar,0.0,1.0);
 float crack=(1.0-smoothstep(0.0,0.035,abs(gn(n*11.0+uSeed+2.0))))*0.45*smoothstep(0.35,0.6,0.5+0.8*gfb(n*3.0+4.0,2))+(1.0-smoothstep(0.0,0.04,abs(gn(n*33.0+uSeed+9.0))))*0.12;
 vec3 iceC=mix(vec3(0.56,0.68,0.82),vec3(0.88,0.93,0.98),dn); iceC*=1.0-0.5*crack*(1.0-polar*0.6);
 vec3 alb=mix(seaC,landC,land); alb=mix(alb,iceC,iceS*mix(1.0,0.72,land));
 if(uOut==0) gl_FragColor=vec4(alb,H); else gl_FragColor=vec4(cdens(n,d,uSeed,0.0),land,iceS,1.0); }`;
    const BW = phone() ? 1024 : 2048, BH = BW / 2, Lo0 = V(76, 18.7, -31).normalize().applyAxisAngle(V(0, 1, 0), -0.4);
    const mkRT = () => { const rt = new T.WebGLRenderTarget(BW, BH, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false }); rt.texture.wrapS = T.RepeatWrapping; rt.texture.wrapT = T.ClampToEdgeWrapping; return rt; };
    const rtA = mkRT(), rtB = mkRT();
    { const rd = st.renderer, prev = rd.getRenderTarget();
      for (const [out, rt] of [[0, rtA], [1, rtB]]) {
        const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: BAKE_FS, depthTest: false, depthWrite: false, uniforms: { uSeed: { value: u.uSeed.value }, uLo: { value: Lo0 }, uOut: { value: out } } });
        const quad = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(); sc.add(quad); rd.setRenderTarget(rt); rd.render(sc, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)); quad.geometry.dispose(); m.dispose();
      }
      rd.setRenderTarget(prev); }
    u.uA = { value: rtA.texture }; u.uB = { value: rtB.texture }; u.uTW = { value: BW }; u.uTH = { value: BH };
    const LOOK = `uniform sampler2D uA,uB; uniform float uTW,uTH;
vec2 uvOf(vec3 n){ return vec2(atan(n.z,n.x)/6.2831853+0.5+uT*0.00012, asin(clamp(n.y,-1.0,1.0))/3.14159265+0.5); }      // the clouds slide a few degrees over the shot
float lodOf(vec3 n){ return max(0.0,log2(max(length(fwidth(n))*uTW/6.2831853,1e-4))); }`;
    const surf = new T.Mesh(new T.SphereGeometry(R0, 128, 96), new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: `uniform vec3 uSun,uSunCol; uniform float uSunPow,uSeed,uT; varying vec3 vP; varying vec3 vW; varying vec3 vWp; varying vec3 vMx; varying vec3 vMy; varying vec3 vMz;
${LOOK}
void main(){
 vec3 n=normalize(vP), Nw=normalize(vW), L=normalize(uSun), V=normalize(cameraPosition-vWp);
 float d=dot(Nw,L); vec3 Lo=vec3(dot(L,vMx),dot(L,vMy),dot(L,vMz));
 vec2 uv=vec2(atan(n.z,n.x)/6.2831853+0.5, asin(clamp(n.y,-1.0,1.0))/3.14159265+0.5); float lod=lodOf(n);
 vec4 A=textureLod(uA,uv,lod); vec4 Bv=textureLod(uB,uv,lod); vec3 alb=A.rgb; float H=A.a, land=Bv.g, iceS=Bv.b;
 // hill-shaded relief from the baked height: east and north slopes (the normal is tilted against them, only on land, fading toward the poles)
 float cl=max(sqrt(max(1.0-n.y*n.y,0.0)),0.2); float du=3.0/uTW, dv=3.0/uTH;
 float gE=(textureLod(uA,uv+vec2(du,0.0),lod).a-H)/(du*6.2831853*cl), gN=(textureLod(uA,uv+vec2(0.0,dv),lod).a-H)/(dv*3.14159265);
 vec3 tE=normalize(vec3(-n.z,0.0,n.x)+vec3(1e-5,0.0,0.0)), tN=normalize(cross(n,tE)); vec3 tEw=tE.x*vMx+tE.y*vMy+tE.z*vMz, tNw=tN.x*vMx+tN.y*vMy+tN.z*vMz;
 vec3 Nr=normalize(Nw-0.085*land*smoothstep(0.97,0.85,abs(n.y))*(gE*tEw+gN*tNw));
 float oc=(1.0-land)*(1.0-iceS);
 // cloud shadow on the ground: the cloud sphere is 1.3 percent above, the shadow is shifted away from the star
 vec3 sh=-0.014*(Lo-n*dot(Lo,n))/max(d,0.25); vec3 ns=normalize(n+sh); vec2 us=vec2(atan(ns.z,ns.x)/6.2831853+0.5+uT*0.00012, asin(clamp(ns.y,-1.0,1.0))/3.14159265+0.5); float cs=textureLod(uB,us,lod).r; float shadow=1.0-0.55*cs;
 // light
 float dR=dot(Nr,L); float wrapL=smoothstep(-0.12,0.45,d); float lit=pow(max(dR,0.0),0.85)*0.85*smoothstep(-0.02,0.12,d)+wrapL*0.20; lit*=shadow;
 vec3 H2=normalize(L+V); float NH=max(dot(Nw,H2),0.0); float NV=max(dot(Nw,V),0.0);
 float F=0.02+0.98*pow(1.0-NV,5.0);
 float glint=(pow(NH,260.0)*1.2+pow(NH,40.0)*0.10)*oc*step(0.0,d)*shadow;
 vec3 amb=vec3(0.17,0.21,0.38)*mix(0.30,0.62,iceS)*(0.30+0.70*smoothstep(-0.85,0.25,d));       // starlight, the sky's own glow, and the ice that holds it
 vec3 c=alb*(uSunCol*uSunPow*lit+amb)+uSunCol*glint*uSunPow*0.55;
 // sky in the sea at grazing angles; haze over everything near the limb
 vec3 skyC=vec3(0.30,0.42,0.95)*(0.25+0.75*smoothstep(-0.2,0.6,d)); c+=oc*F*skyC*0.55*smoothstep(-0.25,0.35,d)*uSunPow*0.16;
 float rim=pow(1.0-NV,2.6); c+=vec3(0.28,0.42,0.95)*rim*(0.05+0.95*smoothstep(-0.2,0.7,d))*uSunPow*0.030+vec3(0.9,0.25,0.10)*rim*exp(-pow((d-0.02)/0.2,2.0))*0.5;
 // the sunset belt: the red star grazing through the air turns the ground a deep rose, and a hot line stands on the terminator
 float belt=exp(-pow((d-0.02)/0.15,2.0)); c+=vec3(0.60,0.15,0.07)*belt*0.30*(0.3+land+0.5*iceS);
 gl_FragColor=vec4(c,1.0); }` }));
    const cl = new T.Mesh(new T.SphereGeometry(R0 * 1.013, 128, 80), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: vs, fragmentShader: `uniform vec3 uSun,uSunCol; uniform float uSunPow,uSeed,uT; varying vec3 vP; varying vec3 vW; varying vec3 vWp; varying vec3 vMx; varying vec3 vMy; varying vec3 vMz;
${LOOK}
void main(){
 vec3 n=normalize(vP), Nw=normalize(vW), L=normalize(uSun), V=normalize(cameraPosition-vWp); float d=dot(Nw,L); vec3 Lo=vec3(dot(L,vMx),dot(L,vMy),dot(L,vMz));
 float lod=lodOf(n); float dens=textureLod(uB,uvOf(n),lod).r;
 // self shadow: the same cloud a little toward the star; thick tops are bright, the sides toward the star are brighter than the far ones
 vec3 tl=(Lo-n*dot(Lo,n)); float d2=textureLod(uB,uvOf(normalize(n+tl*0.018)),lod).r; float self=clamp(1.0-0.9*max(d2-dens*0.6,0.0),0.25,1.0);
 float lit=(pow(max(d,0.0),0.8)*0.95+smoothstep(-0.15,0.45,d)*0.18)*self;
 vec3 col=vec3(0.96,0.86,0.78)*(uSunCol*uSunPow*lit*0.85+vec3(0.07,0.075,0.16)*0.65*(0.4+0.6*smoothstep(-0.4,0.3,d)));
 col+=vec3(0.65,0.14,0.06)*exp(-pow((d-0.02)/0.13,2.0))*0.45*dens;
 gl_FragColor=vec4(col,clamp(dens*0.70,0.0,1.0)); }` }));
    const at = new T.Mesh(new T.SphereGeometry(R0 * 1.045, 128, 96), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: vs, fragmentShader: `uniform vec3 uSun,uSunCol; uniform float uSunPow,uR0,uRa; varying vec3 vWp; varying vec3 vC; varying float vK;
void main(){
 vec3 C=vC; float k=vK; float R=uR0*k, Ra=uRa*k;
 vec3 ro=cameraPosition-C, rd=normalize(vWp-cameraPosition); float b=dot(ro,rd);
 float ca=dot(ro,ro)-Ra*Ra; float qa=b*b-ca; if(qa<=0.0){ gl_FragColor=vec4(0.0); return; } float sa=sqrt(qa); float t0=max(-b-sa,0.0), t1=-b+sa;
 float cp=dot(ro,ro)-R*R; float qp=b*b-cp; if(qp>0.0){ float tp=-b-sqrt(qp); if(tp>0.0) t1=min(t1,tp); }
 vec3 L=normalize(uSun); vec3 acc=vec3(0.0); float N=9.0; float dt=(t1-t0)/N; float H=(Ra-R); float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
 for(int i=0;i<9;i++){ float tt=t0+(float(i)+0.15+0.7*jit)*dt; vec3 p=ro+rd*tt; float r=length(p); float hh=(r-R)/H; float dens=exp(-hh*3.0);
  float dl=dot(p/r,L); float sunl=smoothstep(-0.30,0.30,dl);                                   // the sun behind the horizon still reaches the high air
  float up=smoothstep(-0.25,0.6,dl+hh*0.5);
  vec3 blue=vec3(0.30,0.36,1.0), warm=vec3(1.0,0.42,0.16); vec3 sc=mix(blue,warm,smoothstep(0.05,0.65,dl)*0.65+smoothstep(0.0,-0.25,dl)*0.0);
  acc+=sc*dens*sunl*up*dt; }
 float mu=dot(rd,L); float fwd=1.0+1.6*pow(max(mu,0.0),6.0);                                    // forward scattering: the air glows when the star is behind the limb
 acc*=uSunPow*0.0042*fwd/ (R/40.0);
 gl_FragColor=vec4(acc*uSunCol*1.6,1.0); }` }));
    cl.renderOrder = 1; at.renderOrder = 2; group.add(surf, cl, at);
    return { group, uniforms: u, setSun(v) { u.uSun.value.copy(v); }, spin(dt) { u.uT.value += dt; } };
  }

  /* ---------- building the world (once) ---------- */
  function build() {
    scene = st.scene; cam = st.camera; STN = { C: V(0, -155, 0) };
    S.stars = Gfx.stars(phone() ? 4500 : 9000, 5000, 14, false); scene.add(S.stars);
    S.neb = buildNebula(); scene.add(S.neb);
    S.sun = new T.DirectionalLight(0xfff1de, 3); S.sun.castShadow = false; scene.add(S.sun, S.sun.target);
    S.hemi = new T.HemisphereLight(0x3a5a9a, 0x050608, 0); scene.add(S.hemi);
    S.earthL = new T.DirectionalLight(0x86aaff, 0); scene.add(S.earthL);                                         // Earthshine: a faint blue fill from the globe, no shadow (the shadows of the Moon are not black)
    S.torch = new T.PointLight(0xffa860, 0, 14, 1.6); S.flashL = new T.PointLight(0xffd7a0, 0, 220, 1.2); scene.add(S.torch, S.flashL);
    E = Gfx.earth(tex, 100); scene.add(E.group);
    const envSize = phone() ? 128 : 256;
    env = MetalBody.buildEnv(lib, st.renderer, Gfx, S.nebTex, envSize);
    metal = MetalBody.build(lib, { renderer: st.renderer }); metal.setEnv(env); scene.add(metal.group);
    { const pm = new T.PMREMGenerator(st.renderer); S.envRT = pm.fromCubemap(env.tex); pm.dispose(); scene.environment = S.envRT.texture; scene.environmentIntensity = 1.4; }      // the same sky lights the painted metal of the station and the Ark (reflections of the nebula and the stars)
    // the cut face: its centre and normal in body coordinates, found from the mesh
    { const A = metal.halves[0], p = A.geometry.attributes.position, m = A.geometry.attributes.aMask, c = new T.Vector3(); let n = 0;
      for (let i = 0; i < p.count; i++) if (m.getX(i) > 0.8) { c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); n++; }
      S.faceC = c.multiplyScalar(1 / Math.max(1, n)).add(A.position); S.faceN = V(-0.72, -0.38, 0.58).normalize(); S.faceT = new T.Vector3().crossVectors(S.faceN, V(0, 1, 0)).normalize(); S.faceB = new T.Vector3().crossVectors(S.faceN, S.faceT).normalize();
      const B = metal.halves[1], pb = B.geometry.attributes.position, mb = B.geometry.attributes.aMask, cb = new T.Vector3(); let nb = 0;
      for (let i = 0; i < pb.count; i++) if (mb.getY(i) > 0.9) { cb.x += pb.getX(i); cb.y += pb.getY(i); cb.z += pb.getZ(i); nb++; }
      S.seamC = cb.multiplyScalar(1 / Math.max(1, nb)).add(B.position); }
    // the debris train: shards cut from the same iron, fixed starting data (the film is a pure function of time)
    S.shards = []; S.shardGroup = new T.Group(); metal.group.add(S.shardGroup);
    const nShard = phone() ? 22 : touchy() ? 38 : 56, nSd = metal.seamNormal;
    for (let i = 0; i < nShard; i++) {
      const r1 = hash(i, 1), r2 = hash(i, 2), r3 = hash(i, 3), r4 = hash(i, 4), r5 = hash(i, 5), size = 0.14 + 0.85 * Math.pow(r1, 2.4);
      const m = metal.shard(i, size); m.scale.multiply(V(1 + 0.25 * hash(i, 21), 1, 0.8 + 0.25 * hash(i, 22))); m.visible = false; S.shardGroup.add(m);      // round 8: each piece also stretched on its own (no two alike)
      const lat = V(hash(i, 6) - 0.5, hash(i, 7) - 0.5, hash(i, 8) - 0.5).multiplyScalar(4.2);
      S.shards.push({ m, p0: S.seamC.clone().add(lat), v: nSd.clone().multiplyScalar((r2 * 2 - 1) * 2.1 + (r2 > 0.5 ? 0.35 : -0.35)).add(V(hash(i, 9) - 0.5, hash(i, 10) - 0.5, hash(i, 11) - 0.5).multiplyScalar(0.7)), ax: V(r3 - 0.5, r4 - 0.5, r5 - 0.5).normalize(), w: 0.3 + hash(i, 12) * 2.4, cool: 1.0 + hash(i, 13) * 2.6, ph: hash(i, 14) * 6.28, t0: hash(i, 15) * 0.25 });
    }
    // the station (fixed to the camera's side of the world: built in camera space and added to the camera)
    buildStation();
    // streaks of the entering fragments
    buildStreaks(); buildBreak();
    // the Ark yard
    ark = ArkModel.build(lib, { renderer: st.renderer }); scene.add(ark.group);
    S.arkLights = new T.Group(); scene.add(S.arkLights);
    S.seam = Yard.buildSeam(T, 2.25, 0.3, 0.27); ark.ring.add(S.seam.group);                                   // seam nine: a butt joint round the tube of ring 4
    S.sparks = Yard.buildSparks(T, 170); scene.add(S.sparks.mesh);
    S.torchTool = Yard.buildTorch(T); scene.add(S.torchTool.group); scene.add(cam);
    // Proxima b and its star
    S.pb = buildProxima(); scene.add(S.pb.group); S.star = Gfx.sun(0xff6a30, 7); scene.add(S.star);
    // colour and lens
    dofPass = new lib.ShaderPass(DOF); dofPass.enabled = false; st.composer.insertPass(dofPass, 1); lensPass = new lib.ShaderPass(LENS); st.composer.insertPass(lensPass, 4);
    hideAll();
    built = true;
  }

  /* the station, seen from a window on the night side: a painted module with a band of lit windows, a docking dome and port, a node, radiators with grid, a truss across it with four solar wings
     (blue cells with bus bars on a dark frame and a boom), gold foil on the truss feet, navigation lights that blink (a pure function of t). Built round its own centre so that it can turn slowly. */
  function cv2(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h); return c; }
  function stationTextures() {
    // the panelled skin: 8 x 4 panels, each its own tone (white painted aluminium, bare silver, grey anodised, a few quilted thermal blankets), dark seams with occlusion, rivet rows, scuffs and soot streaks, a stencilled name.
    // Three canvases from the same layout: colour, roughness (green channel) and bump height, so that the seams and rivets catch the light.
    const cw0 = 128, ch0 = 128, tones = ['#a9aeb3', '#9ea4aa', '#b4b5b0', '#7d838a', '#6d737b', '#a89f8a', '#92979d', '#464b51'];      // r4: the panels were near-white and read as plastic; now worn aluminium, grey paint, a tan thermal coat and dark access panels
    const panelTone = (i, j) => { const k = hash(i + j * 9, 3); return k < 0.12 ? 7 : k < 0.28 ? 4 : k < 0.4 ? 3 : Math.floor(hash(i + j * 9, 17) * 3); };
    const layout = (x, w, h, mode) => {
      const cw = w / 8, ch = h / 4;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
        const tn = panelTone(i, j), px = i * cw, py = j * ch;
        if (mode === 0) { x.fillStyle = tones[tn]; x.fillRect(px, py, cw, ch); const g = x.createLinearGradient(px, py, px, py + ch); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,20,0.14)'); x.fillStyle = g; x.fillRect(px, py, cw, ch); }
        else if (mode === 1) { const r = tn === 7 ? 0.78 : tn >= 3 ? 0.42 : 0.55; x.fillStyle = `rgb(0,${Math.round(255 * (r + (hash(i + j * 9, 21) - 0.5) * 0.16))},${tn >= 3 ? 190 : 40})`; x.fillRect(px, py, cw, ch); }
        else { x.fillStyle = tn === 7 ? '#8a8a8a' : '#808080'; x.fillRect(px, py, cw, ch); if (tn === 7) { x.strokeStyle = '#6a6a6a'; x.lineWidth = 2; for (let q = 0; q < 14; q++) { x.beginPath(); x.moveTo(px + q * cw / 14, py); x.lineTo(px + q * cw / 14, py + ch); x.stroke(); x.beginPath(); x.moveTo(px, py + q * ch / 14); x.lineTo(px + cw, py + q * ch / 14); x.stroke(); } } }
        // seam: a dark groove all round the panel, raised edge strips either side
        if (mode === 0) { x.strokeStyle = 'rgba(25,28,36,0.85)'; x.lineWidth = 4; x.strokeRect(px + 2, py + 2, cw - 4, ch - 4); x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1.5; x.strokeRect(px + 5, py + 5, cw - 10, ch - 10); }
        else if (mode === 2) { x.strokeStyle = '#1c1c1c'; x.lineWidth = 5; x.strokeRect(px + 2, py + 2, cw - 4, ch - 4); x.strokeStyle = '#b8b8b8'; x.lineWidth = 3; x.strokeRect(px + 7, py + 7, cw - 14, ch - 14); }
        else { x.strokeStyle = 'rgb(0,255,140)'; x.lineWidth = 5; x.strokeRect(px + 2, py + 2, cw - 4, ch - 4); }
        // rivets
        for (let k = 0; k < 13; k++) for (const yy of [py + 11, py + ch - 11]) { const xx = px + 12 + k * (cw - 24) / 12; if (mode === 0) { x.fillStyle = 'rgba(40,44,54,0.9)'; x.fillRect(xx - 1, yy - 1, 3, 3); x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(xx - 1, yy - 2, 2, 1); } else if (mode === 2) { x.fillStyle = '#e8e8e8'; x.beginPath(); x.arc(xx, yy, 2, 0, 7); x.fill(); } }
      }
    };
    const hull = cv2(1024, 512, (x, w, h) => {
      layout(x, w, h, 0);
      for (let i = 0; i < 70; i++) { const px = hash(i, 61) * w, py = hash(i, 62) * h, ww = 14 + hash(i, 63) * 90, hh = 10 + hash(i, 64) * 60, g = x.createRadialGradient(px, py, 0, px, py, Math.max(ww, hh)); g.addColorStop(0, `rgba(${hash(i, 65) > 0.6 ? '70,44,28' : '24,24,28'},${0.16 + 0.22 * hash(i, 66)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - ww, py - hh, ww * 2, hh * 2); }      // grime, soot and rust stains in patches
      { const cw = w / 8, ch = h / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) for (let e = 0; e < 5; e++) { const a = hash(i + j * 9, 70 + e), px = i * cw, py = j * ch; x.strokeStyle = `rgba(222,222,212,${0.35 + 0.4 * hash(i + j * 9, 80 + e)})`; x.lineWidth = 1.2; x.beginPath(); if (e % 2) { x.moveTo(px + 3 + a * (cw - 40), py + 3); x.lineTo(px + 3 + a * (cw - 40) + 6 + 24 * hash(e, i + j), py + 3); } else { x.moveTo(px + 3, py + 3 + a * (ch - 40)); x.lineTo(px + 3, py + 3 + a * (ch - 40) + 6 + 22 * hash(e, i + j + 5)); } x.stroke(); } }      // edge wear: bare metal where the paint has chipped
      for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(20,20,24,${0.35 + 0.4 * hash(i, 91)})`; x.fillRect(hash(i, 92) * w, hash(i, 93) * h, 1 + hash(i, 94) * 1.6, 1 + hash(i, 95) * 1.6); }      // micro-meteoroid pits
      { const cw = w / 8, ch = h / 4; x.save(); x.beginPath(); x.rect(cw * 6 + 6, ch * 3 + 8, cw - 12, 14); x.clip(); x.fillStyle = '#d9a21b'; x.fillRect(cw * 6, ch * 3, cw, 30); x.fillStyle = '#1b1b1b'; for (let q = -4; q < 14; q++) { x.beginPath(); x.moveTo(cw * 6 + q * 12, ch * 3 + 8); x.lineTo(cw * 6 + q * 12 + 8, ch * 3 + 8); x.lineTo(cw * 6 + q * 12 + 22, ch * 3 + 22); x.lineTo(cw * 6 + q * 12 + 14, ch * 3 + 22); x.fill(); } x.restore(); }      // a hazard stripe
      for (let i = 0; i < 90; i++) { const px = hash(i, 5) * w, py = hash(i, 6) * h * 0.9, len = 40 + hash(i, 7) * 220, g = x.createLinearGradient(0, py, 0, py + len); g.addColorStop(0, 'rgba(50,42,34,0.20)'); g.addColorStop(1, 'rgba(50,42,34,0)'); x.fillStyle = g; x.fillRect(px, py, 2 + hash(i, 8) * 9, len); }
      for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(${hash(i, 41) > 0.5 ? '255,255,255' : '30,30,34'},${0.04 + 0.08 * hash(i, 42)})`; x.beginPath(); x.ellipse(hash(i, 43) * w, hash(i, 44) * h, 2 + hash(i, 45) * 16, 1 + hash(i, 46) * 4, hash(i, 47) * 3, 0, 7); x.fill(); }      // scuffs
      x.fillStyle = 'rgba(190,60,30,0.92)'; x.font = '700 34px sans-serif'; x.fillText('PX-7', w / 8 * 5 + 14, h / 4 * 1 + 66); x.fillStyle = 'rgba(30,40,70,0.9)'; x.fillRect(w / 8 * 2 + 10, h / 4 * 2 + 14, w / 8 - 20, 8); x.fillStyle = 'rgba(30,40,70,0.9)'; x.font = '600 16px sans-serif'; x.fillText('ORBITAL STATION', w / 8 * 2 + 10, h / 4 * 2 + 46);
    });
    const rough = cv2(1024, 512, (x, w, h) => { layout(x, w, h, 1); for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(0,${hash(i, 51) > 0.5 ? 255 : 90},120,${0.05 + 0.1 * hash(i, 52)})`; x.beginPath(); x.ellipse(hash(i, 53) * w, hash(i, 54) * h, 3 + hash(i, 55) * 22, 1 + hash(i, 56) * 5, hash(i, 57) * 3, 0, 7); x.fill(); } });
    const bump = cv2(1024, 512, (x, w, h) => { layout(x, w, h, 2); });
    const win = cv2(1024, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); [0.12, 0.37, 0.62, 0.87].forEach((cu, r) => { for (let j = 0; j < 14; j++) { x.fillStyle = hash(j + r * 20, 9) > 0.18 ? 'rgb(255,214,150)' : 'rgb(80,62,44)'; x.fillRect(cu * w - 13, j * (h / 14) + 6, 26, h / 14 - 12); } }); });
    const sol = cv2(512, 256, (x, w, h) => {
      x.fillStyle = '#0a1224'; x.fillRect(0, 0, w, h); const nx = 16, ny = 6, cw = w / nx, ch = h / ny;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const g = x.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch), k = 0.85 + 0.3 * hash(i + j * 17, 4); g.addColorStop(0, `rgb(${22 * k | 0},${44 * k | 0},${96 * k | 0})`); g.addColorStop(1, `rgb(${12 * k | 0},${26 * k | 0},${66 * k | 0})`); x.fillStyle = g; x.fillRect(i * cw + 2, j * ch + 2, cw - 4, ch - 4);
        x.fillStyle = 'rgba(150,175,215,0.35)'; x.fillRect(i * cw + cw * 0.33, j * ch + 2, 1.2, ch - 4); x.fillRect(i * cw + cw * 0.66, j * ch + 2, 1.2, ch - 4); }
      x.strokeStyle = 'rgba(200,160,70,0.8)'; x.lineWidth = 3; for (let i = 0; i <= nx; i += 4) { x.beginPath(); x.moveTo(i * cw, 0); x.lineTo(i * cw, h); x.stroke(); } x.strokeRect(1, 1, w - 2, h - 2);
    });
    const foil = cv2(256, 256, (x, w, h) => { x.fillStyle = '#b07f2e'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const a = hash(i, 11) * 6.28, l = 8 + hash(i, 12) * 40, px = hash(i, 13) * w, py = hash(i, 14) * h; x.strokeStyle = `rgba(${hash(i, 15) > 0.5 ? '255,220,130' : '70,40,10'},0.22)`; x.lineWidth = 1 + hash(i, 16) * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } });
    const mk = (c, srgb) => { const t = new T.CanvasTexture(c); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
    return { hull: mk(hull, true), win: mk(win, true), sol: mk(sol, true), foil: mk(foil, true), rough: mk(rough, false), bump: mk(bump, false) };
  }
  function buildStation() {
    const tx = stationTextures(), root = new T.Group(), g = new T.Group(); root.add(g);
    const mat = (o) => new T.MeshStandardMaterial(o);
    const skin = { map: tx.hull, roughnessMap: tx.rough, bumpMap: tx.bump, bumpScale: 2.6, metalness: 0.7, roughness: 1.0 };
    const hull = mat(Object.assign({ emissive: new T.Color(1, 0.8, 0.5), emissiveMap: tx.win, emissiveIntensity: 1.8 }, skin));
    const hullPlain = mat(skin), dark = mat({ color: 0x2c3036, metalness: 0.8, roughness: 0.42 }), foil = mat({ map: tx.foil, bumpMap: tx.foil, bumpScale: 1.6, metalness: 0.9, roughness: 0.3 }), grey = mat({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.28 });
    const solar = new T.MeshPhysicalMaterial({ map: tx.sol, bumpMap: tx.sol, bumpScale: 0.6, metalness: 0.6, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, side: T.DoubleSide }), rad = mat({ color: 0xaeb3b8, bumpMap: tx.foil, bumpScale: 0.5, metalness: 0.5, roughness: 0.55, side: T.DoubleSide });      // r4: the hull picture on the radiators read as a chequerboard
    const add = (geo, m, px, py, pz, rx, ry, rz) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx || 0, ry || 0, rz || 0); g.add(o); return o; };
    const HP = Math.PI / 2;
    // main module (axis along x) with its lit window band, end dome and docking port
    add(new T.CylinderGeometry(1.5, 1.5, 9, 56), hull, 0, 0, 0, 0, 0, HP);
    add(new T.SphereGeometry(1.5, 40, 20, 0, Math.PI * 2, 0, HP), hullPlain, 4.5, 0, 0, 0, 0, -HP);
    add(new T.CylinderGeometry(0.55, 0.7, 0.9, 32), dark, 5.75, 0, 0, 0, 0, HP); add(new T.TorusGeometry(0.62, 0.07, 10, 32), foil, 6.2, 0, 0, 0, HP, 0);
    // detail that makes it a machine: raised bands round the module (they cast the first shadows), a handrail on posts, antennas and a dish, a small thruster block, hatches
    [-3.2, -1.2, 0.8, 2.8].forEach(x0 => { add(new T.TorusGeometry(1.5, 0.055, 8, 56), dark, x0, 0, 0, 0, HP, 0); add(new T.TorusGeometry(1.5, 0.02, 6, 56), grey, x0 + 0.07, 0, 0, 0, HP, 0); });
    for (let k = 0; k < 12; k++) add(new T.CylinderGeometry(0.018, 0.018, 0.2, 6), grey, -3.6 + k * 0.62, 1.2, 1.12 + 0.12, HP * 0.0 + 0.7, 0, 0);
    add(new T.CylinderGeometry(0.014, 0.014, 6.9, 6), grey, 0.1, 1.2 + 0.1, 1.28, 0, 0, HP);
    add(new T.CylinderGeometry(0.02, 0.02, 1.6, 6), grey, -1.6, 2.2, 0.2); add(new T.CylinderGeometry(0.02, 0.02, 1.1, 6), grey, -0.8, 1.9, -0.3);
    { const dish = add(new T.SphereGeometry(0.62, 28, 12, 0, Math.PI * 2, 0, 0.75), grey, 3.3, 1.2, 1.35, 0.7, 0.4, 0); dish.material = mat({ color: 0xd8dade, metalness: 0.7, roughness: 0.3, side: T.DoubleSide }); add(new T.CylinderGeometry(0.03, 0.03, 0.9, 8), dark, 3.3, 0.85, 1.15, 0.9, 0.3, 0); }
    add(new T.BoxGeometry(0.7, 0.45, 0.35), dark, -3.9, -0.4, 1.55); [0, 1, 2, 3].forEach(k => add(new T.CylinderGeometry(0.06, 0.1, 0.2, 10), grey, -3.65 + k * 0.17, -0.4, 1.78, HP, 0, 0));
    add(new T.BoxGeometry(0.9, 0.04, 0.55), dark, 1.2, 0.2, 1.52);
    // the node and the small module on the other end
    add(new T.SphereGeometry(1.45, 36, 24), hullPlain, -5.4, 0, 0); add(new T.CylinderGeometry(1.08, 1.08, 3.2, 40), hull, -8.0, 0, 0, 0, 0, HP); add(new T.CylinderGeometry(0.7, 0.7, 2.6, 28), hullPlain, -5.4, 2.2, 0);
    add(new T.CylinderGeometry(0.9, 0.9, 0.35, 24), foil, -9.8, 0, 0, 0, 0, HP);
    // radiators hang below the module (two white grid panels on a boom); the truss rises from it with the solar wings, all facing the window
    add(new T.BoxGeometry(6.4, 0.1, 0.1), dark, -0.6, -1.7, 0); add(new T.BoxGeometry(2.9, 2.2, 0.04), rad, -2.1, -2.9, 0); add(new T.BoxGeometry(2.9, 2.2, 0.04), rad, 1.0, -2.9, 0);
    add(new T.BoxGeometry(0.3, 10.2, 0.3), dark, 2.2, 6.1, 0); add(new T.BoxGeometry(0.9, 0.9, 0.9), foil, 2.2, 1.9, 0); add(new T.CylinderGeometry(0.2, 0.2, 0.8, 12), dark, 2.2, 1.45, 0);
    [3.9, 7.6].forEach((y, i) => { add(new T.BoxGeometry(0.55, 0.55, 0.55), foil, 2.2, y, 0); add(new T.CylinderGeometry(0.06, 0.06, 9.2, 10), dark, 2.2, y, 0.06, 0, 0, HP);
      const wing = add(new T.BoxGeometry(8.6, 3.1, 0.05), solar, 2.2, y, -0.1); wing.rotation.x = -0.28 + 0.08 * i; add(new T.BoxGeometry(8.8, 3.3, 0.04), dark, 2.2, y, -0.16).rotation.x = -0.28 + 0.08 * i; });
    // navigation lights, blinking: red on one wing tip, green on the other, a white strobe on the dome
    const lit = c => new T.MeshBasicMaterial({ color: c });
    S.stationLights = [add(new T.SphereGeometry(0.16, 10, 8), lit(new T.Color(4, 0.2, 0.15)), 6.6, 7.6, 0), add(new T.SphereGeometry(0.16, 10, 8), lit(new T.Color(0.2, 4, 0.5)), -2.2, 7.6, 0), add(new T.SphereGeometry(0.14, 10, 8), lit(new T.Color(4, 4, 4)), 6.2, 0.9, 0)];
    g.children.forEach(o => { o.castShadow = o.receiveShadow = false; });
    root.scale.setScalar(0.55); root.position.set(-2.2, -1.6, -13); root.visible = false; S.station = root; S.stationG = g; cam.add(root);
  }

  /* a fireball is a ribbon along its path: a hot white head, a violet shock sheath in a cone behind it, an orange wake of turbulence, sparks shed from it.
     It lights up only below ~16 units of altitude (the air is what burns). */
  function buildStreaks() {
    S.streaks = []; S.rocks = [];
    /* round 8 rebuild (the author: "ridiculous shapes when the fragments are arriving"). The old ribbon was a quad whose head was clipped by the quad's own end (a white trapezoid, worst when the fragment came toward the camera)
       and whose violet bow-shock cone was cut by the quad's sides (two violet wings). Now: (1) the quad reaches past the head and is wider than every term in it, so nothing is clipped; (2) the head is a ROUND core with a gaussian
       corona; (3) the train is a tapering wake that starts at the rock and thins out (no cone); (4) a real lumpy rock (displaced sphere, dark crust with glowing cracks) sits at the head; (5) chips shed from it (S.chips). MODEL: ablation train; TUNING: all widths in units of the core radius uR0. */
    const vs = `varying vec2 vUv; varying vec3 vWp; uniform vec3 uA,uB; uniform float uWid,uPad,uLen;
void main(){ vUv=uv; vec3 ax=normalize(uB-uA+vec3(1e-5)); vec3 head=uB; vec3 tail=uA; vec3 mid=(tail+head+ax*uPad)*0.5; float L=uLen+uPad; vec3 side=normalize(cross(ax,cameraPosition-mid)+vec3(1e-5)); vec3 pos=tail+ax*(uv.x*L)+side*(uv.y-0.5)*uWid; vWp=pos; gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.0); }`;
    const fs = `varying vec2 vUv; varying vec3 vWp; uniform float uLen,uWid,uPad,uTime,uBright,uSeed,uR0,uR; uniform vec3 uC;
float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=0.5,s=0.0; for(int i=0;i<3;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
void main(){
 float L=uLen+uPad; float dw=uLen-vUv.x*L; float yw=(vUv.y-0.5)*uWid; float r0=uR0;
 float alt=length(vWp-uC)-uR; float on=smoothstep(17.0,7.0,alt);
 float rr=length(vec2(dw,yw));                                              // distance from the head (round)
 float core=exp(-pow(rr/(r0*0.85),2.0))*14.0;                                              // white-hot round core
 float corona=exp(-pow(rr/(r0*2.6),2.0))*1.6;                                              // orange corona, gaussian: nothing is clipped at the quad's edge
 float behind=smoothstep(-0.1*r0,0.8*r0,dw);                                               // the wake exists only behind the rock
 float w=r0*(0.55+0.2*pow(max(dw,0.0)/r0,0.7)); float prof=exp(-pow(yw/w,2.0)*1.4);
 float taper=smoothstep(0.0,0.22,vUv.x/(uLen/L));                                          // the far tail fades out, it does not end
 float turb=0.6+0.9*fbm(vec3(dw*0.9/r0-uTime*2.0, yw*1.4/r0, uSeed));
 float wake=prof*exp(-dw/(r0*8.0))*turb*behind*taper;
 vec3 hot=mix(vec3(1.0,0.92,0.76),vec3(1.0,0.48,0.12),smoothstep(0.0,r0*4.0,dw)); hot=mix(hot,vec3(0.6,0.1,0.03),smoothstep(r0*4.0,r0*16.0,dw));
 vec2 cell=floor(vec2(dw*2.0/r0-uTime*4.0, yw*2.2/r0)); float hh=h31(vec3(cell,uSeed)); float sp=step(0.975,hh)*exp(-dw/(r0*8.0))*prof*behind*taper;
 vec3 col=hot*wake*4.5+vec3(1.0,0.9,0.75)*core+vec3(1.0,0.5,0.16)*corona+vec3(0.5,0.4,1.2)*exp(-pow(rr/(r0*1.5),2.0))*0.5+vec3(1.0,0.72,0.35)*sp*5.0;
 col*=on*uBright; gl_FragColor=vec4(col,1.0); }`;
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: vs, fragmentShader: fs,
        uniforms: { uA: { value: V(0, 0, 0) }, uB: { value: V(1, 0, 0) }, uLen: { value: 1 }, uWid: { value: 3 }, uPad: { value: 1 }, uR0: { value: 0.4 }, uTime: { value: 0 }, uBright: { value: 1 }, uSeed: { value: i * 3.3 }, uC: { value: V(0, -155, 0) }, uR: { value: 100 } } }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 2; scene.add(m); S.streaks.push(m);
      // the rock: a lumpy body (displaced sphere), flattened and stretched, dark crust, cracks that glow
      const g = new T.IcosahedronGeometry(1, 3), pa = g.attributes.position, sd = i * 7.3 + 1.1;
      const vn = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = a => a * a * (3 - 2 * a), q = (a, b, c) => hash(a + c * 17.0, b + sd); return mix(mix(mix(q(ix, iy, iz), q(ix + 1, iy, iz), u(fx)), mix(q(ix, iy + 1, iz), q(ix + 1, iy + 1, iz), u(fx)), u(fy)), mix(mix(q(ix, iy, iz + 1), q(ix + 1, iy, iz + 1), u(fx)), mix(q(ix, iy + 1, iz + 1), q(ix + 1, iy + 1, iz + 1), u(fx)), u(fy)), u(fz)); };
      for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), y = pa.getY(k), z = pa.getZ(k), d = 0.62 + 0.5 * vn(x * 1.3 + 5, y * 1.3, z * 1.3) + 0.22 * vn(x * 3.1, y * 3.1 + 2, z * 3.1) + 0.07 * vn(x * 7.7, y * 7.7, z * 7.7 + 9); pa.setXYZ(k, x * d, y * d * 0.72, z * d * 0.88); }
      g.computeVertexNormals();
      const rm = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uHeat: { value: 1 }, uSeed: { value: sd } },
        vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
        fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uHeat,uSeed;
float h31(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){ vec3 p=vP*2.4+uSeed; float c=n3(p)*0.6+n3(p*2.3)*0.3+n3(p*5.1)*0.1; float crack=smoothstep(0.1,0.0,abs(c-0.5)-0.02);
 float fres=pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),2.0);
 vec3 crust=vec3(0.07,0.05,0.045)*(0.6+0.8*c); vec3 glow=mix(vec3(1.0,0.35,0.08),vec3(1.0,0.85,0.6),c); 
 vec3 col=crust+glow*(crack*2.2+0.35*c)*uHeat+vec3(1.0,0.55,0.2)*fres*1.2*uHeat; gl_FragColor=vec4(col,1.0); }` }));
      rm.frustumCulled = false; rm.visible = false; rm.renderOrder = 1; scene.add(rm); S.rocks.push(rm);
    }
    // chips shed by the fragments and the ejecta of the ground hit: points on the CPU, each a pure function of the film time
    const NC = 6 * 22 + 150, cg = new T.BufferGeometry(); cg.setAttribute('position', new T.BufferAttribute(new Float32Array(NC * 3), 3)); cg.setAttribute('aA', new T.BufferAttribute(new Float32Array(NC), 1)); cg.setAttribute('aS', new T.BufferAttribute(new Float32Array(NC), 1));
    S.chips = new T.Points(cg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: { value: 1 } },
      vertexShader: 'attribute float aA; attribute float aS; varying float vA; uniform float uPx; void main(){ vA=aA; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=max(1.0,aS*uPx*700.0/max(0.1,-mv.z)); }',
      fragmentShader: 'varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; float a=smoothstep(1.0,0.2,r)*vA; vec3 c=mix(vec3(1.0,0.4,0.1),vec3(1.0,0.9,0.7),smoothstep(0.5,1.0,vA)); gl_FragColor=vec4(c*a*2.0,1.0); }' }));
    S.chips.frustumCulled = false; S.chips.visible = false; S.chips.renderOrder = 3; S.chips.userData.n = NC; scene.add(S.chips);
  }


  /* the break: sparks and hot gas, both pure functions of the time since the crack. The sparks are points with a short trail (three samples back along the path), each its own speed, drag and life,
     black-body colour by age (white-yellow, orange, dull red, out). The gas is a few large noisy sprites that swell and cool. Born on the seam plane of the body, flying free in the world. MODEL: drag and cooling; TUNING: counts, speeds. */
  function buildBreak() {
    const nSp = phone() ? 260 : 640, nV = nSp * 3, pos = new Float32Array(nV * 3), rnd = new Float32Array(nV * 4), kk = new Float32Array(nV);
    for (let i = 0; i < nSp; i++) for (let k = 0; k < 3; k++) { const j = i * 3 + k; rnd.set([hash(i, 31), hash(i, 32), hash(i, 33), hash(i, 34)], j * 4); kk[j] = k; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aR', new T.BufferAttribute(rnd, 4)); g.setAttribute('aK', new T.BufferAttribute(kk, 1));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTau: { value: 0 }, uM: { value: new T.Matrix4() }, uC: { value: V(0, 0, 0) }, uN: { value: V(1, 0, 0) }, uT1: { value: V(0, 1, 0) }, uT2: { value: V(0, 0, 1) }, uPx: { value: 1 } },
      vertexShader: `attribute vec4 aR; attribute float aK; uniform float uTau,uPx; uniform mat4 uM; uniform vec3 uC,uN,uT1,uT2; varying vec3 vC;
float hh(float x){ return fract(sin(x*127.1)*43758.5453); }
void main(){ float t0=aR.w*0.14, life=0.7+aR.z*2.6; float tau=uTau-t0-aK*0.055; float a=tau/life;
 if(tau<0.0||a>1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); gl_PointSize=0.0; vC=vec3(0.0); return; }
 float ang=aR.x*6.2831853, rad=1.7+aR.y*1.6; vec3 lat=cos(ang)*uT1+sin(ang)*uT2;
 float sp=1.8+pow(hh(aR.x*91.0+aR.y*17.0),1.6)*10.0, dr=1.0+hh(aR.z*53.0)*1.4;
 vec3 dir=normalize(lat*(0.55+0.45*hh(aR.y*7.0))+uN*(hh(aR.z*29.0)-0.5)*1.6);
 vec3 p0=uC+lat*rad*0.9; vec3 lp=p0+dir*sp*(1.0-exp(-dr*tau))/dr; vec4 wp=uM*vec4(lp,1.0);
 vec3 c=mix(vec3(1.0,0.86,0.55),vec3(1.0,0.42,0.09),smoothstep(0.0,0.30,a)); c=mix(c,vec3(0.55,0.06,0.008),smoothstep(0.25,0.85,a));
 vC=c*pow(1.0-a,1.2)*(3.2-0.7*aK)*(0.6+0.8*hh(aR.x*13.0));
 gl_Position=projectionMatrix*viewMatrix*wp; gl_PointSize=(2.0+aR.x*3.2+4.0*step(0.9,aR.y))*uPx*(1.0-0.2*aK); }`,
      fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float k=smoothstep(1.0,0.0,d); gl_FragColor=vec4(vC*k*k,1.0); }` });
    S.sp4 = new T.Points(g, m); S.sp4.frustumCulled = false; scene.add(S.sp4);
    // gas: noisy sprites
    const pc = cv2(128, 128, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (i / w - 0.5) * 2, dy = (j / h - 0.5) * 2, r = Math.hypot(dx, dy); const n = fbmJ(i * 0.07, j * 0.07, 4); const a = Math.max(0, 1 - r) ** 1.6 * (0.35 + 1.1 * n) ; im.data[(j * w + i) * 4] = im.data[(j * w + i) * 4 + 1] = im.data[(j * w + i) * 4 + 2] = 255; im.data[(j * w + i) * 4 + 3] = Math.min(255, a * 255); } x.putImageData(im, 0, 0); });
    const pt = new T.CanvasTexture(pc); pt.colorSpace = T.SRGBColorSpace; S.gas = [];
    for (let i = 0; i < 9; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: pt, color: 0xffffff, blending: T.AdditiveBlending, depthWrite: false, transparent: true, rotation: hash(i, 41) * 6.28 })); sp.visible = false; scene.add(sp); S.gas.push(sp); }
  }

  function hideAll() {
    S.seam.set(-9, 0, 0, V(0.4, 0.8, 0.3));      // every shot starts from the same seam state, so seeking never leaks the S6 key light into S7 or S8
    S.stars.visible = false; S.neb.visible = false; E.group.visible = false; metal.group.visible = false; S.station.visible = false; ark.group.visible = false; S.pb.group.visible = false; S.star.visible = false; S.sparks.mesh.visible = false; S.torchTool.group.visible = false; S.seam.set(9, 0, 0);
    S.streaks.forEach(m => { m.visible = false; }); S.rocks.forEach(m => { m.visible = false; }); S.chips.visible = false; S.sp4.visible = false; S.gas.forEach(g => { g.visible = false; }); S.shards.forEach(s => { s.m.visible = false; }); S.sun.castShadow = false; S.sun.color.setHex(0xfff1de); S.sun.intensity = 3; S.hemi.intensity = 0; S.earthL.intensity = 0; scene.fog = null; S.torch.intensity = 0; S.flashL.intensity = 0;
    S.sun.target.position.set(0, 0, 0); S.sun.position.set(0, 120, 0); metal.setFill(V(0, 1, 0), new T.Color(0, 0, 0), 0); metal.setSun(V(1, 0, 0), new T.Color(1, 1, 1), 1); metal.setEarthDir(V(0, 1, 0), 0); ark.setBurn(0); ark.group.position.set(0, 0, 0); ark.group.rotation.set(0, 0, 0); ark.group.scale.setScalar(1); metal.heat(0); metal.hot(V(0, 0, 0), 0); metal.group.rotation.set(0, 0, 0); metal.group.position.set(0, 0, 0); metal.group.scale.setScalar(1);
    metal.halves[0].rotation.set(0, 0, 0); metal.halves[1].rotation.set(0, 0, 0); metal.halves[0].position.copy(metal.halves[0].geometry.userData.center ? V(...metal.halves[0].geometry.userData.center) : V(0, 0, 0)); metal.halves[1].position.copy(V(...metal.halves[1].geometry.userData.center));
    E.group.rotation.set(0, 0, 0); E.group.position.set(0, 0, 0); E.u.uRing.value = -1; E.u.uCrater.value = 0; E.u.uSoot.value = 0; E.u.uFire.value = 0; E.u.uLights.value = 1; E.u.uCloud.value = 1; E.u.uPow.value = 1; if (E.u.uFlashK) E.u.uFlashK.value = 0;
    cam.up.set(0, 1, 0); cam.fov = 30; cam.near = 0.05; cam.far = 8000; ui.tag.style.opacity = '0';
    st.grade.uniforms.uExp.value = 1.0; st.grade.uniforms.uVig.value = 0.55; st.grade.uniforms.uTint.value = [1, 1, 1]; st.bloom.strength = 0.32; st.bloom.threshold = 1.05; lens(); dof(0, 0); st.grade.uniforms.uGrain.value = 0.03; metal.setRim(0.45);
  }
  function sunRig(dir, k, color, shadow, rangeAt, range) {
    S.sun.color.setHex(color || 0xfff1de); S.sun.intensity = k; S.sun.position.copy(rangeAt || V(0, 0, 0)).addScaledVector(dir, 120); S.sun.target.position.copy(rangeAt || V(0, 0, 0));
    S.sun.castShadow = !!shadow && !phone(); if (shadow) { const c = S.sun.shadow.camera, r = range || 12; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 300; c.updateProjectionMatrix(); S.sun.shadow.mapSize.setScalar(2048); S.sun.shadow.bias = -0.0004; S.sun.shadow.normalBias = 0.03; }
  }
  /* PORTRAIT: the picture is composed for 16:9 and the vertical field is fixed, so a phone held upright (after 'Play anyway') saw a thin slice of the middle: the planet, the Earth and the Ark were cut off.
     fitK widens the vertical field until the horizontal field matches what 16:9 shows, up to a half-angle of 42 degrees (TUNING); it is 1 for any window that is 16:9 or wider. */
  const fitK = fov => Math.max(1, Math.min((16 / 9) / Math.max(0.2, cam.aspect), 0.9 / Math.tan(fov * Math.PI / 360)));
  const setCam = (p, look, fov, roll) => { cam.position.copy(p); cam.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * fitK(fov)) * 180 / Math.PI; cam.up.set(Math.sin(roll || 0), Math.cos(roll || 0), 0); cam.lookAt(look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  /* round 8 (the author: the picture jitters at close range, at the break and at the burn): the shake was value noise (a new random value every 1/f s, C1 only, and its amplitude was switched on or off in one frame at the crack, the impact and the ignition).
     It is now a sum of three incommensurate sines (smooth to every derivative, no cell edges), f is the angular rate in rad/s of the slowest one (6 = about 1 Hz); callers ramp the amplitude with smoothsteps. TUNING. */
  const smn = (x, k) => 0.55 * Math.sin(x + 1.3 + k * 2.1) + 0.3 * Math.sin(x * 1.73 + 4.1 + k * 3.7) + 0.15 * Math.sin(x * 2.91 + 0.7 + k * 5.3);
  const shake = (t, a, f) => V(smn(t * (f || 11), 0) * a, smn(t * (f || 11), 1) * a, smn(t * (f || 11), 2) * a);

  /* ---------- the plates: shot 1, drawn flat ---------- */
  let plate = null;
  function plateData() {
    if (plate) return plate;
    const stars = []; for (let i = 0; i < 900; i++) { const m = Math.pow(hash(i, 51), 3.4); stars.push({ x: hash(i, 52), y: hash(i, 53), r: 0.5 + m * 3.6, a: 0.35 + m * 0.65 }); }
    const hot = []; for (let i = 0; i < 40; i++) hot.push({ x: hash(i, 61), y: hash(i, 62), plate: i % 2 });
    const g = document.createElement('canvas'); g.width = g.height = 256; const x = g.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (hash(i, 71) - 0.5) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0);
    return plate = { stars, hot, grain: g };
  }
  /* the visitor seen close in the live capture: an irregular, lumpy, elongated body (not an ellipse): a bright limb on the sunward side, a dark crescent, a hot core and faint diffraction spikes */
  function visitorShape(X, Y, L, rot, t, neg) {
    const N = 26, pts = [], k = a => 1 + 0.15 * Math.sin(3 * a + 1.3) + 0.1 * Math.sin(5 * a + 0.4) + 0.07 * Math.sin(9 * a + 2.1) + 0.045 * Math.sin(13 * a + 0.9), rx = L * 1.3, ry = L * 0.9;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, f = k(a); pts.push([Math.cos(a) * rx * f, Math.sin(a) * ry * f]); }
    const path = () => { hx.beginPath(); const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; let s0 = m(pts[N - 1], pts[0]); hx.moveTo(s0[0], s0[1]); for (let i = 0; i < N; i++) { const p = pts[i], e = m(p, pts[(i + 1) % N]); hx.quadraticCurveTo(p[0], p[1], e[0], e[1]); } hx.closePath(); };
    hx.save(); hx.translate(X, Y); hx.rotate(rot); if ('filter' in hx) hx.filter = 'blur(' + (1.4 * Math.max(0.7, U)).toFixed(2) + 'px)';      // a telescope image is soft: the vector outline read as a drawing
    const halo = hx.createRadialGradient(0, 0, 0, 0, 0, rx * 2.4); halo.addColorStop(0, 'rgba(200,215,255,0.20)'); halo.addColorStop(1, 'rgba(200,215,255,0)'); hx.fillStyle = halo; hx.beginPath(); hx.arc(0, 0, rx * 2.4, 0, 7); hx.fill();
    path(); const g = hx.createLinearGradient(-rx * 0.35, -ry * 1.1, rx * 0.35, ry * 1.1); g.addColorStop(0, 'rgb(226,232,244)'); g.addColorStop(0.35, 'rgb(128,136,152)'); g.addColorStop(0.75, 'rgb(40,44,56)'); g.addColorStop(1, 'rgb(14,15,20)'); hx.fillStyle = g; hx.fill();
    hx.save(); path(); hx.clip(); hx.fillStyle = 'rgba(8,8,12,0.55)'; hx.beginPath(); hx.ellipse(rx * 0.22, ry * 0.5, rx * 1.05, ry * 0.9, 0.1, 0, 7); hx.fill();                    // the unlit side: a dark crescent
    for (let i = 0; i < 7; i++) { hx.fillStyle = `rgba(30,26,24,${0.18 + 0.18 * hash(i, 301)})`; hx.beginPath(); hx.arc((hash(i, 302) - 0.5) * rx * 1.5, (hash(i, 303) - 0.5) * ry * 1.2, ry * (0.1 + 0.14 * hash(i, 304)), 0, 7); hx.fill(); }   // pits
    hx.restore();
    const core = hx.createRadialGradient(-rx * 0.28, -ry * 0.35, 0, -rx * 0.28, -ry * 0.35, rx * 0.45); core.addColorStop(0, 'rgba(255,255,255,0.8)'); core.addColorStop(1, 'rgba(235,240,255,0)'); hx.fillStyle = core; hx.beginPath(); hx.arc(-rx * 0.28, -ry * 0.35, rx * 0.45, 0, 7); hx.fill();
    hx.strokeStyle = 'rgba(255,248,232,0.22)'; hx.lineWidth = 1; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; hx.beginPath(); hx.moveTo(-rx * 0.28, -ry * 0.35); hx.lineTo(-rx * 0.28 + Math.cos(a) * rx * 3.2, -ry * 0.35 + Math.sin(a) * rx * 3.2); hx.stroke(); }
    hx.restore();
  }
  const OBJ = { ax: 0.405, ay: 0.585, bx: 0.435, by: 0.571 };                    // where the moving point is on plate A and on plate B (fractions of the field)
  function drawPlates(t) {
    const P = plateData(), w = W, h = H, cx = w / 2, cy = h / 2, R = Math.min(w, h * 1.1) * 0.48, fs = Math.max(9, 11.5 * U);
    const bk = (t - 0.8) * 2, blinkOn = t > 0.3 && t < 8.3, plateB = blinkOn && ((Math.floor(bk) % 2) + 2) % 2 === 1, since = blinkOn ? ((bk % 1) + 1) % 1 : 0.5;      // v1.02: the comparator is flipping from the first beat, and each flip lands on the score's relay click (1.3 + 0.5 k), not 0.3 s before it
    const zoomK = sm(8.4, 10.4, t), z = (1 + 0.22 * sm(0, 8.4, t)) * (1 + Math.pow(zoomK, 2.2) * 34), neg = 1 - sm(8.6, 9.3, t);                         // zoom in, and the negative turns to live capture
    const ox = (plateB ? OBJ.bx : OBJ.ax), oy = (plateB ? OBJ.by : OBJ.ay);
    const px = f => cx + ((f - 0.5) * R * 2.0 - (ox - 0.5) * R * 2.0) * z + (ox - 0.5) * R * 2.0 * (1 - sm(8.4, 10.4, t)) * 0 , py = f => cy + ((f - 0.5) * R * 2.0 - (oy - 0.5) * R * 2.0) * z;
    const fx = f => cx + (f - 0.5) * R * 2.0 * z - (ox - 0.5) * R * 2.0 * z * zoomK, fy = f => cy + (f - 0.5) * R * 2.0 * z - (oy - 0.5) * R * 2.0 * z * zoomK;
    const bg = [mix(2, 205, neg), mix(3, 202, neg), mix(8, 188, neg)], ink = [mix(255, 22, neg), mix(250, 22, neg), mix(240, 20, neg)];
    hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.globalCompositeOperation = 'source-over'; hx.fillStyle = `rgb(${bg[0] | 0},${bg[1] | 0},${bg[2] | 0})`; hx.globalAlpha = 1 - sm(9.0, 9.8, t); hx.fillRect(0, 0, w, h); hx.globalAlpha = 1;      // from 9.4 the 3-D body is underneath (shot.S1); the ground fades out over it
    hx.save(); hx.beginPath(); hx.arc(cx, cy, R * mix(1, 1.9, zoomK), 0, 7); hx.clip();                                    // the round field of the eyepiece
    for (const s of P.stars) { const X = fx(s.x), Y = fy(s.y); if (X < -20 || X > w + 20 || Y < -20 || Y > h + 20) continue; const r = s.r * (0.65 + 0.35 * Math.min(z, 6) / 3) * Math.max(0.6, U);
      const ic = `${ink[0] | 0},${ink[1] | 0},${ink[2] | 0}`; hx.fillStyle = `rgba(${ic},${s.a})`; hx.beginPath(); if (s.r < 2.2) hx.ellipse(X, Y, r * 1.35, r * 0.85, 0.5 + hash(s.x * 99, 7) * 0.3, 0, 7); else hx.arc(X, Y, r, 0, 7); hx.fill();      // faint stars are trailed a little (the sky moves during 1800 s)
      if (s.r > 2.6) { hx.fillStyle = `rgba(${ic},0.12)`; hx.beginPath(); hx.arc(X, Y, r * 2.6, 0, 7); hx.fill(); hx.strokeStyle = `rgba(${ic},0.28)`; hx.lineWidth = 1; hx.beginPath(); hx.moveTo(X - r * 4.2, Y); hx.lineTo(X + r * 4.2, Y); hx.moveTo(X, Y - r * 4.2); hx.lineTo(X, Y + r * 4.2); hx.stroke(); } }
    for (const q of P.hot) if ((q.plate === 1) === plateB && blinkOn) { hx.fillStyle = `rgba(${ink[0] | 0},${ink[1] | 0},${ink[2] | 0},0.5)`; hx.fillRect(fx(q.x), fy(q.y), 1.4, 1.4); }              // dead pixels: different on each plate
    if (!plateB && t < 8.4) { hx.strokeStyle = `rgba(${ink[0] | 0},${ink[1] | 0},${ink[2] | 0},0.22)`; hx.lineWidth = 1; hx.beginPath(); hx.moveTo(fx(0.12), fy(0.84)); hx.lineTo(fx(0.64), fy(0.22)); hx.stroke(); }  // a satellite trail, only on plate A
    // the visitor: a point no bigger than a faint star at first, then a sliver with two lobes as the view closes in
    const X = fx(ox), Y = fy(oy), rr = (1.6 + 1.2 * Math.min(z, 4)) * Math.max(0.7, U) * (1 + 3 * sm(9.2, 10.4, t)) * (1 + 0.9 * Math.max(0, 1 - since * 6) * (blinkOn ? 1 : 0));      // the point pops each time the plate flips
    if (t < 8.4) { hx.fillStyle = `rgba(${ink[0] | 0},${ink[1] | 0},${ink[2] | 0},0.95)`; hx.beginPath(); hx.arc(X, Y, rr, 0, 7); hx.fill(); }
    else { hx.globalAlpha = 1 - sm(9.4, 10.0, t); if (hx.globalAlpha > 0.01) visitorShape(X, Y, rr * (2.0 + 1.5 * sm(9.6, 10.6, t)), -0.42 + (t - 9) * 0.05, t, neg); hx.globalAlpha = 1; }
    hx.restore();
    // paper grain, always moving
    hx.globalAlpha = mix(0.1, 0.17, neg); hx.globalCompositeOperation = neg > 0.5 ? 'multiply' : 'screen'; const ofx = (Math.floor(t * 24) * 53) % 256, ofy = (Math.floor(t * 24) * 91) % 256;
    for (let yy = -256 + ofy; yy < h; yy += 256) for (let xx = -256 + ofx; xx < w; xx += 256) hx.drawImage(plate.grain, xx, yy);
    hx.globalAlpha *= 0.6; { const g2 = 256 * 1.73, o2x = (Math.floor(t * 24) * 131) % g2, o2y = (Math.floor(t * 24) * 77) % g2; for (let yy = -g2 + o2y; yy < h; yy += g2) for (let xx = -g2 + o2x; xx < w; xx += g2) hx.drawImage(plate.grain, xx, yy, g2, g2); }      // a second grain at another scale: the tiling no longer shows
    hx.globalAlpha = 1; hx.globalCompositeOperation = 'source-over';
    // the shutter flicker of the comparator at each change of plate
    if (blinkOn && since < 0.09) { hx.fillStyle = `rgba(0,0,0,${0.55 * (1 - since / 0.09)})`; hx.fillRect(0, 0, w, h); }
    // iris edge and its vignette
    const vg = hx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R * 1.12); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.92)'); hx.fillStyle = vg; hx.fillRect(0, 0, w, h);
    hx.strokeStyle = 'rgba(233,238,242,0.22)'; hx.lineWidth = 1; hx.beginPath(); hx.arc(cx, cy, R * 1.0, 0, 7); hx.stroke();
    // scale ticks round the field and the readouts
    const cv = neg > 0.5 ? '#e9eef2' : '#aee7ff'; hx.strokeStyle = 'rgba(233,238,242,0.4)'; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, l = i % 6 === 0 ? 9 : 4; hx.beginPath(); hx.moveTo(cx + Math.cos(a) * R * 1.0, cy + Math.sin(a) * R * 1.0); hx.lineTo(cx + Math.cos(a) * (R + l * U), cy + Math.sin(a) * (R + l * U)); hx.stroke(); }
    hx.font = `500 ${fs}px ${F.mono}`; hx.fillStyle = 'rgba(230,235,245,0.8)'; hx.textBaseline = 'top'; hx.textAlign = 'left';
    const pl = blinkOn ? (plateB ? '416' : '417') : '417', x0 = 22 * U + 4, y0 = 18 * U + 4;
    hx.fillText('BLINK COMPARATOR  ' + (blinkOn ? '2.0 HZ' : 'HOLD'), x0, y0); hx.fillText('PLATE ' + pl + '   RED  1800 S', x0, y0 + fs * 1.5); hx.fillText('FIELD 21H 43M  -08 14', x0, y0 + fs * 3);
    hx.textAlign = 'right'; hx.fillText(t > 9.4 ? 'LIVE CAPTURE' : 'PHOTOGRAPHIC', w - 22 * U - 4, h - 70 * U); hx.textAlign = 'left';
    // lock: a ring closes on the moving point
    if (t > 5.2 && t < 8.6) { const k = easeOut((t - 5.2) / 0.7), r2 = mix(90 * U, 20 * U, k); hx.strokeStyle = 'rgba(255,120,70,0.9)'; hx.lineWidth = 1.5; hx.beginPath(); hx.arc(X, Y, r2, 0, 7); hx.stroke();
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + k * 0.6; hx.beginPath(); hx.moveTo(X + Math.cos(a) * r2, Y + Math.sin(a) * r2); hx.lineTo(X + Math.cos(a) * (r2 + 8 * U), Y + Math.sin(a) * (r2 + 8 * U)); hx.stroke(); }
      { const lx = X + r2 + 12 * U, ly = Y - 6 * U, lw = Math.max(hx.measureText('MOVING  4.1 ARCSEC/H').width, hx.measureText('NOT IN CATALOGUE').width); hx.fillStyle = 'rgba(2,3,8,0.62)'; hx.fillRect(lx - 5 * U, ly - fs * 0.75, lw + 10 * U, fs * 3.0); hx.strokeStyle = 'rgba(255,120,70,0.5)'; hx.lineWidth = 1; hx.strokeRect(lx - 5 * U, ly - fs * 0.75, lw + 10 * U, fs * 3.0); hx.strokeStyle = 'rgba(255,120,70,0.9)';
        hx.fillStyle = 'rgba(255,160,110,0.98)'; hx.fillText('MOVING  4.1 ARCSEC/H', lx, ly); hx.fillText('NOT IN CATALOGUE', lx, Y + 8 * U); } }
  }

  /* S8: v15 "A world that always faces its star. Between fire and ice, a line where people can live." (88.4; the second sentence at 91.15): labels on the planet, a leader to the terminator */
  function drawProxima(t, s) {
    const a = sm(88.9, 89.7, t) * (1 - sm(95.0, 95.8, t)); if (a < 0.01 || !S.pb.group.visible) return;
    const pv = p => { const v = p.clone().project(cam); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H]; }, pp = S.pb.group.position, rad = 40 * S.pb.group.scale.x, C = pv(pp), St = pv(S.star.position), dist = pp.distanceTo(cam.position), R = (H / 2) / Math.tan(cam.fov * Math.PI / 360) * rad / dist;
    let dx = St[0] - C[0], dy = St[1] - C[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const fs = Math.max(13, 15 * U), rot = (x, y, g) => [x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)], padX = 10 * U, ph = fs * 2.05;
    hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.font = `600 ${fs}px ${F.mono}`; hx.textBaseline = 'middle'; hx.textAlign = 'left'; hx.lineCap = 'round';
    /* three plates, the studio's bone-coloured tags: a plate on the open sky beside the planet, a thin leader to a ringed point on the surface. They are placed round the disc from the direction of the star, so that none touches the Ark,
       the star or another plate; each draws its leader first, then the plate comes up; position is a pure function of the planet's place on the screen, so nothing flickers. */
    const items = [
      { txt: 'DAY SIDE  /  FIRE', col: [255, 156, 92], t0: 89.5, n: rot(dx, dy, -0.62), r0: 0.72, side: 1 },
      { txt: 'NIGHT SIDE  /  ICE', col: [150, 196, 255], t0: 90.6, n: rot(-dx, -dy, 0.62), r0: 0.7, side: -1 },
      { txt: 'HABITABLE LINE', col: [120, 232, 176], t0: 91.7, n: rot(dx, dy, -1.62), r0: 0.95, side: 1, sun: 0.2 }
    ];
    items.forEach(it => {
      const k1 = sm(it.t0, it.t0 + 0.8, t), k2 = sm(it.t0 + 0.55, it.t0 + 1.15, t); if (k1 < 0.01) return;
      const nx = it.n[0], ny = it.n[1], off = (it.sun || 0) * R;
      const P0 = [C[0] + nx * R * it.r0 + dx * off, C[1] + ny * R * it.r0 + dy * off], rr = 1.3;
      let w = hx.measureText(it.txt).width + padX * 2 + 7 * U, x1 = C[0] + nx * R * rr, y1 = C[1] + ny * R * rr;
      const left = it.side < 0 ? x1 - w : x1; let px0 = clamp(left, 14 * U, W - w - 14 * U), py0 = clamp(y1 - ph / 2, 64 * U, H - 120 * U - ph);
      const ex = it.side < 0 ? px0 + w : px0, ey = py0 + ph / 2;
      const rgb = it.col.join(','), mid = [P0[0] + (ex - P0[0]) * k1, P0[1] + (ey - P0[1]) * k1];
      hx.globalAlpha = a; hx.strokeStyle = `rgba(${rgb},0.92)`; hx.lineWidth = Math.max(1.4, 1.6 * U); hx.beginPath(); hx.moveTo(P0[0], P0[1]); hx.lineTo(mid[0], mid[1]); hx.stroke();
      hx.fillStyle = 'rgba(4,5,8,0.7)'; hx.beginPath(); hx.arc(P0[0], P0[1], 5 * U, 0, 7); hx.fill(); hx.strokeStyle = `rgba(${rgb},1)`; hx.beginPath(); hx.arc(P0[0], P0[1], 5 * U, 0, 7); hx.stroke(); hx.fillStyle = `rgba(${rgb},1)`; hx.beginPath(); hx.arc(P0[0], P0[1], 2 * U, 0, 7); hx.fill();
      if (k2 > 0.01) { hx.globalAlpha = a * k2; hx.fillStyle = 'rgba(5,6,10,0.84)'; hx.fillRect(px0, py0, w, ph); hx.strokeStyle = 'rgba(236,230,214,0.4)'; hx.lineWidth = 1; hx.strokeRect(px0 + 0.5, py0 + 0.5, w - 1, ph - 1); hx.fillStyle = `rgba(${rgb},1)`; hx.fillRect(it.side < 0 ? px0 + w - 5 * U : px0, py0, 5 * U, ph);
        hx.fillStyle = '#efe9d8'; hx.fillText(it.txt, px0 + padX + (it.side < 0 ? 0 : 5 * U), py0 + ph / 2 + 0.5); }
    });
    hx.globalAlpha = 1;
  }


  /* ---------- shot 3: the road of the visitor and the orbit of the Earth ----------
     One layout, drawn on the overlay from the same 3-D curves the camera sees: a thin curved orbit that leaves the Earth's limb, the visitor's road coming from the left across it, a crossing marker where they meet,
     dated ticks along the road, two plates (VISITOR, CROSSING). Labels are placed by a small packer: none may touch the globe, another label, the readout block or the subtitle band. */
  const SUNW = () => V(-0.62, 0.38, 0.69).normalize();                  // the one sun of S2, S3 and S4 (direction to the sun, in the world of each shot)
  const TV3 = Math.tan(13 * Math.PI / 180), S3D = 66;                   // TUNING: S3D is the depth at which the body is drawn at scale 1 (review r3: 112 to 66, the visitor was a 50 px speck on a 1280 frame; v0.8: 47, the body was half the Earth's width; now about a fifth of it, a visitor of a few kilometres seen from far)
  let R3 = null;
  function rig3() {
    const asp = cam.aspect, TVe = TV3 * fitK(26), key = asp.toFixed(3); if (R3 && R3.key === key) return R3;
    const F = V(-0.55, -0.02, -0.835).normalize(), Rv = new T.Vector3().crossVectors(F, V(0, 1, 0)).normalize(), Uv = new T.Vector3().crossVectors(Rv, F).normalize(), TH = TVe * asp;
    const at = (nx, ny, z) => V(0, 0, 0).addScaledVector(Rv, nx * TH * z).addScaledVector(Uv, ny * TVe * z).addScaledVector(F, z);
    const nd = P => { const z = P.dot(F); return [P.dot(Rv) / (TH * z), P.dot(Uv) / (TVe * z), z]; };
    const sun = SUNW(), Ec = at(0.46, -0.44, 960);
    // the Earth's orbit near the Earth: an arc of a circle round the Sun (the Sun is toward the lit side), so it curves toward the sun and leaves the globe up and to the right
    let tx = -sun.dot(Uv), ty = sun.dot(Rv); if (ty < 0) { tx = -tx; ty = -ty; } const tn = Math.hypot(tx, ty); tx /= tn; ty /= tn;
    const t0 = V(0, 0, 0).addScaledVector(Rv, tx).addScaledVector(Uv, ty), tang = t0.addScaledVector(sun, -t0.dot(sun)).normalize(), Ro = 2400, Cc = Ec.clone().addScaledVector(sun, Ro);
    const orbit = l => { const th = l / Ro; return Cc.clone().addScaledVector(sun, -Ro * Math.cos(th)).addScaledVector(tang, Ro * Math.sin(th)); };
    const X = orbit(190), xn = nd(X);
    const pts = [at(xn[0] - 2.05, xn[1] + 0.80, xn[2] * 0.62), at(xn[0] - 1.50, xn[1] + 0.40, xn[2] * 0.74), at(xn[0] - 0.95, xn[1] + 0.17, xn[2] * 0.86), at(xn[0] - 0.42, xn[1] + 0.06, xn[2] * 0.95), X, at(xn[0] + 0.34, xn[1] - 0.30, xn[2] * 1.06)];
    const curve = new T.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = 400;
    let aX = 0, best = 1e9; for (let i = 0; i <= 400; i++) { const q = curve.getPointAt(i / 400), d = q.distanceTo(X); if (d < best) { best = d; aX = i / 400; } }
    return R3 = { key, F, Rv, Uv, TH, at, nd, sun, Ec, orbit, X, curve, aX, tang };
  }
  const place3 = { rects: [] };
  function drawPath(t, u) {
    const w = W, h = H, fs = Math.max(9, 11 * U), tl = TL(), s0 = tl.shots.S3[0], tt0 = t - s0, r3 = rig3(), out = 1 - sm(36.2, 36.8, t); if (out < 0.01) return;
    hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.textBaseline = 'middle'; hx.lineCap = 'round'; hx.lineJoin = 'round'; if ('letterSpacing' in hx) hx.letterSpacing = (0.08 * fs).toFixed(1) + 'px';
    const proj = p => { const v = p.clone().project(cam); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h, v.z < 1]; };
    const ep = proj(E.group.position), dE = E.group.position.distanceTo(cam.position), rpx = (h / 2) / Math.tan(cam.fov * Math.PI / 360) * (100 / Math.sqrt(Math.max(1, dE * dE - 100 * 100)));
    const occl = P => { const d = P.clone().sub(cam.position), L = d.length(); d.multiplyScalar(1 / L); const oc = cam.position.clone().sub(E.group.position), b = oc.dot(d), c = oc.dot(oc) - 100 * 100, q = b * b - c; if (q <= 0) return false; const th = -b - Math.sqrt(q); return th > 0 && th < L; };
    const INK = 'rgba(233,238,242,', AMB = '255,176,120', GRN = '111,227,168';
    // ---- layout memory: reserved zones first, then labels as they are placed
    const rects = [{ x: 0, y: 0, w: 300 * U, h: 118 * U }, { x: 0, y: h * 0.8, w: w, h: h * 0.2 }, { x: w - 90 * U, y: 0, w: 90 * U, h: 70 * U }];
    const hitDisc = r => { const cx = clamp(ep[0], r.x, r.x + r.w), cy = clamp(ep[1], r.y, r.y + r.h); return Math.hypot(cx - ep[0], cy - ep[1]) < rpx * 1.08; };
    const hit = (a, b) => a.x < b.x + b.w + 5 * U && a.x + a.w + 5 * U > b.x && a.y < b.y + b.h + 5 * U && a.y + a.h + 5 * U > b.y;
    const place = (bw, bh, cands) => { for (const c of cands) { const r = { x: c[0], y: c[1], w: bw, h: bh }; if (r.x < 10 * U || r.y < 10 * U || r.x + bw > w - 10 * U || r.y + bh > h - 10 * U) continue; if (hitDisc(r) || rects.some(q => hit(q, r))) continue; rects.push(r); return r; } return null; };
    const tw = txt => hx.measureText(txt).width;
    const plate = (x, y, txt, solid, al) => { hx.font = `600 ${fs}px ${F.mono}`; const pw = tw(txt) + 14 * U, ph = fs * 1.9; const r = { x, y, w: pw, h: ph };
      hx.globalAlpha = al; if (solid) { hx.fillStyle = INK + '0.93)'; hx.fillRect(x, y, pw, ph); hx.fillStyle = '#0b0e14'; } else { hx.fillStyle = 'rgba(6,8,14,0.55)'; hx.fillRect(x, y, pw, ph); hx.strokeStyle = INK + '0.5)'; hx.lineWidth = 1; hx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1); hx.fillStyle = INK + '0.92)'; }
      hx.textAlign = 'left'; hx.fillText(txt, x + 7 * U, y + ph / 2 + 0.5); return r; };
    hx.font = `500 ${fs}px ${F.mono}`;
    // ---- the readout block under the shot tag (top left): label dim, value bright, one grid
    { const tmin = 55.9 - 0.9 * clamp((t - tl.ticks[0]) / (tl.ticks[tl.ticks.length - 1] - tl.ticks[0]), 0, 1), x0 = 22 * U + 2, y0 = 18 * U + Math.max(9, 11 * U) + fs * 1.7, lh = fs * 1.6, vx = x0 + tw('ARC OBSERVED') + 16 * U;
      const row = (i, a, lab, val, col) => { if (a < 0.01) return; hx.globalAlpha = a * out; hx.textAlign = 'left'; hx.fillStyle = INK + '0.5)'; hx.fillText(lab, x0, y0 + i * lh); hx.fillStyle = col || INK + '0.92)'; hx.fillText(val, vx, y0 + i * lh); };
      row(0, 1, 'T MINUS', tmin.toFixed(1) + ' Y');
      const days = Math.round(365 * clamp((t - 29.7) / 1.5, 0, 1)); row(1, sm(29.6, 30.0, t), 'ARC OBSERVED', String(days).padStart(3, '0') + ' D');
      // v06 "Then they stopped saying the word probably.": PROBABLY is struck through as the word is spoken, CERTAIN replaces it
      const asA = sm(32.9, 33.3, t); if (asA > 0.01) { row(2, asA, 'IMPACT', 'PROBABLY'); hx.globalAlpha = asA * out; const pw = tw('PROBABLY'), kk = sm(34.9, 35.3, t); hx.strokeStyle = `rgba(${AMB},1)`; hx.lineWidth = Math.max(1.2, 1.4 * U); hx.beginPath(); hx.moveTo(vx - 2, y0 + 2 * lh); hx.lineTo(vx - 2 + (pw + 4) * kk, y0 + 2 * lh); hx.stroke();
        const ca = sm(35.4, 35.8, t); if (ca > 0.01) { hx.globalAlpha = asA * ca * out; hx.fillStyle = `rgba(${AMB},1)`; hx.fillText('CERTAIN', vx + pw + 10 * U, y0 + 2 * lh); } } }
    hx.globalAlpha = 1;
    // ---- the orbit of the Earth: draws on from the limb outward (v05, 27.8 to 29.1), thin, fading with distance
    const oa = sm(27.7, 28.4, t) * out, ok = easeOut(clamp((t - 27.8) / 1.5, 0, 1)), Lend = 560 * ok, segs = 90; let prev = null, oLab = null;
    if (oa > 0.01) for (let i = 0; i <= segs; i++) { const l = 20 + (Lend - 20) * i / segs, P = r3.orbit(l), q = proj(P), hid = occl(P) || !q[2]; if (prev && !hid && !prev[3]) { const f = i / segs; hx.strokeStyle = `rgba(${GRN},${oa * (0.7 - 0.5 * f)})`; hx.lineWidth = Math.max(1, 1.1 * U); hx.beginPath(); hx.moveTo(prev[0], prev[1]); hx.lineTo(q[0], q[1]); hx.stroke(); } prev = [q[0], q[1], q[2], hid]; if (i === Math.round(segs * 0.78)) oLab = q; }
    // ---- the road: the part behind the visitor is a warm glow line, the part ahead a thin dashed one
    const aV = r3.aX * mix(0.44, 0.80, ease(clamp((t - s0 - 0.2) / 10.2, 0, 1))), k = sm(0.3, 1.6, tt0) * out, N = 160, P = []; for (let i = 0; i <= N; i++) { const a = i / N; P.push([a, proj(r3.curve.getPointAt(a))]); }
    const stroke = (a0, a1, col, lw, al, dash) => { hx.strokeStyle = `rgba(${col},${al})`; hx.lineWidth = lw; hx.setLineDash(dash || []); hx.beginPath(); let on = false; for (const [a, q] of P) { if (a < a0 || a > a1 || !q[2]) { on = false; continue; } if (!on) { hx.moveTo(q[0], q[1]); on = true; } else hx.lineTo(q[0], q[1]); } hx.stroke(); hx.setLineDash([]); };
    stroke(0, aV, AMB, 5 * U, 0.10 * k); stroke(0, aV, AMB, Math.max(1, 1.3 * U), 0.85 * k);
    stroke(aV, 1, AMB, Math.max(1, 1.0 * U), 0.55 * k * sm(0.3, 1.6, tt0), [2 * U, 5 * U]);
    // ---- dated ticks on the road ahead of the visitor (each appears with its tick sound), a label on every third
    const nT = tl.ticks.length, a0 = aV + 0.05 * (r3.aX - aV), a1 = r3.aX - 0.03; let nl = 0;
    tl.ticks.forEach((tk, i) => { if (t < tk - 0.02) return; const al = clamp((t - tk) * 3, 0, 1) * out, a = mix(mix(0.40, 0.58, 0) * r3.aX, a1, i / (nT - 1)), q = proj(r3.curve.getPointAt(a)), q2 = proj(r3.curve.getPointAt(Math.min(1, a + 0.01))); if (!q[2] || !q2[2]) return;
      const dx = q2[0] - q[0], dy = q2[1] - q[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl, tl_ = (i % 3 === 0 ? 7 : 4) * U;
      hx.globalAlpha = al; hx.strokeStyle = `rgba(${AMB},0.95)`; hx.lineWidth = Math.max(1, U); hx.beginPath(); hx.moveTo(q[0] - nx * tl_, q[1] - ny * tl_); hx.lineTo(q[0] + nx * tl_, q[1] + ny * tl_); hx.stroke();
      if (i % 3 === 0) { const txt = 'T-' + (55.9 - 0.9 * i / (nT - 1)).toFixed(1), bw = tw(txt) + 4 * U, bh = fs * 1.2, side = ny < 0 ? 1 : -1;      // above the road when it runs to the right
        const bq = proj(r3.curve.getPointAt(aV)); if (Math.hypot(q[0] - bq[0], q[1] - bq[1]) < 70 * U) { hx.globalAlpha = 1; return; }
        const cx = q[0] + nx * 15 * U * side, cy = q[1] + ny * 15 * U * side, r = place(bw, bh, [[cx - bw / 2, cy - bh / 2], [q[0] - nx * 15 * U * side - bw / 2, q[1] - ny * 15 * U * side - bh / 2]]);
        if (r) { hx.fillStyle = `rgba(${AMB},0.95)`; hx.textAlign = 'center'; hx.font = `500 ${fs * 0.92}px ${F.mono}`; hx.fillText(txt, r.x + r.w / 2, r.y + r.h / 2 + 0.5); hx.font = `500 ${fs}px ${F.mono}`; } }
      hx.globalAlpha = 1; });
    // ---- the crossing marker (v05 "Its road crosses ours"): a ring with four ticks, and its plate
    { const ca = sm(28.2, 28.8, t) * out, xq = proj(r3.X); if (ca > 0.01 && xq[2]) { const rr = 7 * U * (1 + 0.15 * Math.sin(t * 5)), g = 5 * U; hx.globalAlpha = ca; hx.strokeStyle = 'rgba(255,236,206,0.95)'; hx.lineWidth = Math.max(1, 1.2 * U); hx.beginPath(); hx.arc(xq[0], xq[1], rr, 0, 7); hx.stroke();
        for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + Math.PI / 4; hx.beginPath(); hx.moveTo(xq[0] + Math.cos(an) * (rr + 3 * U), xq[1] + Math.sin(an) * (rr + 3 * U)); hx.lineTo(xq[0] + Math.cos(an) * (rr + 3 * U + g), xq[1] + Math.sin(an) * (rr + 3 * U + g)); hx.stroke(); }
        hx.font = `600 ${fs}px ${F.mono}`; const bw = tw('CROSSING') + 14 * U, bh = fs * 1.9, d = 22 * U, r = place(bw, bh, [[xq[0] - bw - d * 0.4, xq[1] - bh - d * 0.9], [xq[0] + d * 0.6, xq[1] - bh - d * 0.9], [xq[0] + d * 0.5, xq[1] + d * 0.7]]);
        if (r) { hx.strokeStyle = INK + '0.45)'; hx.beginPath(); const lx = r.x + r.w / 2 < xq[0] ? r.x + r.w : r.x, ly = r.y + r.h / 2 < xq[1] ? r.y + r.h : r.y; hx.moveTo(lx, ly); hx.lineTo(xq[0] + (lx < xq[0] ? -1 : 1) * (rr + 2 * U) * 0.7, xq[1] + (ly < xq[1] ? -1 : 1) * (rr + 2 * U) * 0.7); hx.stroke(); plate(r.x, r.y, 'CROSSING', true, ca); }
        hx.globalAlpha = 1; } }
    // ---- the orbit's own name, set along nothing: a plain label by the line, on the side away from the road
    if (oa > 0.3 && oLab && oLab[2]) { hx.font = `500 ${fs}px ${F.mono}`; const txt = 'ORBIT OF EARTH', bw = tw(txt) + 4 * U, bh = fs * 1.2, r = place(bw, bh, [[oLab[0] + 12 * U, oLab[1] - bh / 2], [oLab[0] - bw - 12 * U, oLab[1] - bh / 2]]); if (r) { hx.globalAlpha = oa; hx.fillStyle = `rgba(${GRN},0.95)`; hx.textAlign = 'left'; hx.fillText(txt, r.x + 2 * U, r.y + r.h / 2 + 0.5); hx.globalAlpha = 1; } }
    // ---- the visitor: four corner brackets and its plate
    { const vq = proj(r3.curve.getPointAt(aV)), va = sm(0.8, 1.8, tt0) * out; if (vq[2] && va > 0.01) { const ppu = (h / 2) / Math.tan(cam.fov * Math.PI / 360) / Math.max(1, r3.curve.getPointAt(aV).dot(r3.F)), hs = clamp(4.7 * (r3.curve.getPointAt(aV).dot(r3.F) / S3D) * ppu, 28 * U, 170 * U), c = Math.max(8 * U, hs * 0.12); hx.globalAlpha = va; hx.strokeStyle = 'rgba(255,236,206,0.9)'; hx.lineWidth = Math.max(1, 1.2 * U);
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { hx.beginPath(); hx.moveTo(vq[0] + sx * hs, vq[1] + sy * (hs - c)); hx.lineTo(vq[0] + sx * hs, vq[1] + sy * hs); hx.lineTo(vq[0] + sx * (hs - c), vq[1] + sy * hs); hx.stroke(); }
        hx.font = `600 ${fs}px ${F.mono}`; const bw = tw('VISITOR') + 14 * U, bh = fs * 1.9, d = hs + 8 * U, r = place(bw, bh, [[vq[0] - bw / 2, vq[1] - d - bh], [vq[0] + hs - bw, vq[1] + d], [vq[0] + d, vq[1] - bh / 2], [vq[0] - d - bw, vq[1] - bh / 2]]); if (r) plate(r.x, r.y, 'VISITOR', true, va); hx.globalAlpha = 1; } }
    hx.globalAlpha = 1; if ('letterSpacing' in hx) hx.letterSpacing = '0px';
  }

  /* ---------- shot 6: the visor ----------
     A helmet seen from inside: a thick dark frame round a rounded window (a superellipse), a gold sun-shade across the top, bolts, a reflection of the lit side of the Earth, scratches, dust, a fog from the
     breath, and the heads-up readouts. While the torch burns its light is reflected in the glass. When the camera lets go (u 0.56 to 0.64) the helmet dissolves: the view becomes the yard's own camera. */
  function superellipse(x, cx, cy, rx, ry, n, rev) { const N = 96; for (let i = 0; i <= N; i++) { const a = (rev ? -1 : 1) * i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), X = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), Y = cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / n); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.closePath(); }
  function drawVisor(t, u) {
    const w = W, h = H, fs = Math.max(9, 11.5 * U), tl = TL(), s0 = tl.shots.S6[0], tt = t - s0, vis = 1 - sm(0.585, 0.7, u), cx = w / 2, cy = h / 2;
    hx.setTransform(hudK, 0, 0, hudK, 0, 0);
    if (vis > 0.01) {
      hx.save(); hx.globalAlpha = vis;
      const rx = w * 0.5 * 0.9, ry = h * 0.5 * 0.9, nSE = 3.4, wf = weldFrame(t), glare = wf.on * (0.7 + 0.3 * Math.sin(t * 53));
      // the frame: everything outside the window, a graded dark with a lighter bevel at the lip
      hx.fillStyle = '#07080b'; hx.beginPath(); hx.rect(-2, -2, w + 4, h + 4); superellipse(hx, cx, cy, rx, ry, nSE, true); hx.fill('evenodd');
      hx.save(); hx.beginPath(); superellipse(hx, cx, cy, rx * 1.09, ry * 1.09, nSE, false); superellipse(hx, cx, cy, rx, ry, nSE, true); hx.clip('evenodd');
      const fg = hx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.95, cx, cy, Math.max(rx, ry) * 1.12); fg.addColorStop(0, '#3b4048'); fg.addColorStop(0.18, '#1c1f25'); fg.addColorStop(1, '#0a0b0e'); hx.fillStyle = fg; hx.fillRect(0, 0, w, h);
      hx.restore();
      hx.strokeStyle = 'rgba(190,205,230,0.5)'; hx.lineWidth = 1.6 * U; hx.beginPath(); superellipse(hx, cx, cy, rx, ry, nSE, false); hx.stroke();            // the lip of the window catches the light
      hx.strokeStyle = 'rgba(0,0,0,0.7)'; hx.lineWidth = 3 * U; hx.beginPath(); superellipse(hx, cx, cy, rx * 1.012, ry * 1.012, nSE, false); hx.stroke();
      for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), X = cx + rx * 1.055 * Math.sign(c) * Math.pow(Math.abs(c), 2 / nSE), Y = cy + ry * 1.055 * Math.sign(s) * Math.pow(Math.abs(s), 2 / nSE); if (X < 4 || X > w - 4 || Y < 4 || Y > h - 4) continue; hx.fillStyle = 'rgba(120,130,150,0.55)'; hx.beginPath(); hx.arc(X, Y, 2.6 * U, 0, 7); hx.fill(); hx.fillStyle = 'rgba(0,0,0,0.6)'; hx.beginPath(); hx.arc(X + 0.8 * U, Y + 0.8 * U, 1.1 * U, 0, 7); hx.fill(); }
      // inside the window: clip to the glass
      hx.save(); hx.beginPath(); superellipse(hx, cx, cy, rx, ry, nSE, false); hx.clip();
      const sh = hx.createLinearGradient(0, cy - ry, 0, cy - ry * 0.55); sh.addColorStop(0, 'rgba(120,92,40,0.42)'); sh.addColorStop(0.7, 'rgba(120,92,40,0.12)'); sh.addColorStop(1, 'rgba(120,92,40,0)'); hx.fillStyle = sh; hx.fillRect(0, 0, w, h);          // the gold sun-shade across the top
      hx.strokeStyle = 'rgba(210,180,110,0.3)'; hx.lineWidth = 1.2 * U; hx.beginPath(); hx.moveTo(cx - rx, cy - ry * 0.56); hx.quadraticCurveTo(cx, cy - ry * 0.46, cx + rx, cy - ry * 0.56); hx.stroke();
      const vg = hx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.5, cx, cy, Math.max(rx, ry) * 1.05); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0.0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); hx.fillStyle = vg; hx.fillRect(0, 0, w, h);
      // reflections in the glass: two soft diagonal bands of the lit sky, and the lamp
      for (const [x0, wd, a] of [[0.2, 0.05, 0.05], [0.31, 0.015, 0.07]]) { const g = hx.createLinearGradient(w * x0, h * 0.0, w * (x0 + 0.28), h * 1.0); g.addColorStop(0, 'rgba(210,225,255,0)'); g.addColorStop(0.5 - wd, 'rgba(210,225,255,0)'); g.addColorStop(0.5, `rgba(210,225,255,${a})`); g.addColorStop(0.5 + wd, 'rgba(210,225,255,0)'); g.addColorStop(1, 'rgba(210,225,255,0)'); hx.fillStyle = g; hx.fillRect(0, 0, w, h); }
      // scratches and dust (fixed: they belong to the glass)
      hx.lineCap = 'round'; for (let i = 0; i < 34; i++) { const x0 = hash(i, 201) * w, y0 = hash(i, 202) * h, l = (6 + hash(i, 203) * 38) * U, a = hash(i, 204) * 6.28; hx.strokeStyle = `rgba(230,236,255,${0.03 + hash(i, 205) * 0.05})`; hx.lineWidth = 0.7 * U; hx.beginPath(); hx.moveTo(x0, y0); hx.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); hx.stroke(); }
      for (let i = 0; i < 40; i++) { hx.fillStyle = `rgba(210,215,230,${0.04 + hash(i, 207) * 0.07})`; hx.beginPath(); hx.arc(hash(i, 208) * w, hash(i, 209) * h, (0.6 + hash(i, 210) * 1.4) * U, 0, 7); hx.fill(); }
      // the arc in the glass: the torch light flares across the visor and ghosts on the far side (a lens-like reflection through the centre)
      if (glare > 0.02) { const gx = cx - (0.12 * w) * 0.0, g1 = hx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.34); g1.addColorStop(0, `rgba(255,214,160,${0.16 * glare})`); g1.addColorStop(1, 'rgba(255,150,70,0)'); hx.fillStyle = g1; hx.fillRect(0, 0, w, h);
        const gx2 = cx - (cx * 0.0) - 0.0; const g2 = hx.createRadialGradient(cx + 0.24 * w, cy - 0.17 * h, 0, cx + 0.24 * w, cy - 0.17 * h, 40 * U); g2.addColorStop(0, `rgba(255,170,100,${0.16 * glare})`); g2.addColorStop(1, 'rgba(255,170,100,0)'); hx.fillStyle = g2; hx.fillRect(0, 0, w, h); }
      // the afterglow of the impact lights the top of the helmet at the start (see the shot)
      const ag = Math.exp(-tt * 1.5); if (ag > 0.02) { const g3 = hx.createLinearGradient(0, cy - ry, 0, cy + ry * 0.2); g3.addColorStop(0, `rgba(255,140,60,${0.28 * ag})`); g3.addColorStop(1, 'rgba(255,140,60,0)'); hx.fillStyle = g3; hx.fillRect(0, 0, w, h); }
      // breath: the visor fogs from the lower edge with each exhale (4.0 s a cycle, in the sound too)
      const ph = (tt % 4.0) / 4.0, fog = Math.max(0, Math.sin(Math.max(0, ph - 0.5) * 2 * Math.PI)) * 0.5 + 0.04;
      const fgr = hx.createRadialGradient(cx, h * 1.08, h * 0.05, cx, h * 1.08, h * 0.62); fgr.addColorStop(0, `rgba(200,215,235,${0.34 * fog})`); fgr.addColorStop(1, 'rgba(200,215,235,0)'); hx.fillStyle = fgr; hx.fillRect(0, 0, w, h);
      // heads-up: corner brackets and the readouts on a plate
      hx.strokeStyle = 'rgba(63,224,143,0.55)'; hx.lineWidth = 1.2 * U; const bl = 22 * U, bxm = cx - rx * 0.78, bxp = cx + rx * 0.78, bym = cy - ry * 0.74, byp = cy + ry * 0.74;
      for (const [bx, by, dx, dy] of [[bxm, bym, 1, 1], [bxp, bym, -1, 1], [bxm, byp, 1, -1], [bxp, byp, -1, -1]]) { hx.beginPath(); hx.moveTo(bx, by + dy * bl); hx.lineTo(bx, by); hx.lineTo(bx + dx * bl, by); hx.stroke(); }
      hx.font = `500 ${fs}px ${F.mono}`; hx.textBaseline = 'alphabetic'; hx.textAlign = 'left';
      const bx = cx - rx * 0.62, by = cy + ry * 0.7; const O2 = (98.6 - tt * 0.06).toFixed(1);
      hx.fillStyle = 'rgba(2,4,8,0.55)'; hx.fillRect(bx - 8 * U, by - fs * 1.1, rx * 1.24 + 16 * U, fs * 3.2);
      hx.fillStyle = 'rgba(63,224,143,0.9)'; hx.fillText('O2 ' + O2 + '%', bx, by); hx.fillText('TETHER 14.2 M', bx, by + fs * 1.5); hx.textAlign = 'right'; hx.fillText('RING 4  SEAM 9', cx + rx * 0.62, by);
      const prog = clamp((wf.phi - WELD.phi0) / (WELD.phi1 - WELD.phi0), 0, 1); hx.fillStyle = 'rgba(255,154,74,0.95)'; hx.fillText((wf.on > 0.5 ? 'TORCH  ON' : 'TORCH  OFF') + '   SEAM ' + Math.round(prog * 100) + '%', cx + rx * 0.62, by + fs * 1.5);
      hx.restore(); hx.restore();
    }
    // the pull-back: the yard's own camera, with a scale bar the length of the ship (the narrator says four hundred metres, v12 71.4 to 74.0)
    const bar = sm(71.0, 71.8, t) * (1 - sm(75.0, 75.4, t));
    if (bar > 0.01 && ark && ark.group.visible) {
      hx.save(); hx.globalAlpha = bar; const g = ark.group; g.updateMatrixWorld(true);
      const P = z => { const v = V(0, -0.75, z).applyMatrix4(g.matrixWorld).project(cam); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h]; }, A0 = P(-5.4), A1 = P(5.6);
      const dx = A1[0] - A0[0], dy = A1[1] - A0[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, off = 34 * U;
      hx.strokeStyle = 'rgba(111,227,168,0.9)'; hx.fillStyle = 'rgba(111,227,168,0.95)'; hx.lineWidth = Math.max(1, 1.3 * U);
      const q = (k, o) => [A0[0] + dx * k + nx * o, A0[1] + dy * k + ny * o];
      hx.beginPath(); hx.moveTo(...q(0, off)); hx.lineTo(...q(1, off)); hx.stroke();
      for (let i = 0; i <= 4; i++) { const k = i / 4, a = q(k, off - (i % 4 ? 5 : 9) * U), b = q(k, off + (i % 4 ? 5 : 9) * U); hx.beginPath(); hx.moveTo(...a); hx.lineTo(...b); hx.stroke(); }
      hx.font = `500 ${fs}px ${F.mono}`; hx.textAlign = 'center'; hx.textBaseline = 'middle'; const m = q(0.5, off + 17 * U); hx.save(); hx.translate(m[0], m[1]); let rot = Math.atan2(dy, dx); if (rot > Math.PI / 2) rot -= Math.PI; if (rot < -Math.PI / 2) rot += Math.PI; hx.rotate(rot); hx.fillText('400 M', 0, 0); hx.restore();
      hx.restore();
    }
  }
  /* shot 5: the window of the station: a dark frame with a bevel, rivets, a faint reflection across the glass */
  function drawWindow(t) {
    const w = W, h = H, m = Math.max(10, 0.035 * h), r = 0.05 * h; hx.setTransform(hudK, 0, 0, hudK, 0, 0);
    hx.save(); hx.fillStyle = '#06070a'; hx.beginPath(); hx.rect(0, 0, w, h); hx.moveTo(m + r, m); hx.arcTo(w - m, m, w - m, h - m, r); hx.arcTo(w - m, h - m, m, h - m, r); hx.arcTo(m, h - m, m, m, r); hx.arcTo(m, m, w - m, m, r); hx.closePath(); hx.fill('evenodd');
    hx.strokeStyle = 'rgba(170,185,210,0.28)'; hx.lineWidth = 2 * U; hx.beginPath(); hx.moveTo(m + r, m); hx.arcTo(w - m, m, w - m, h - m, r); hx.arcTo(w - m, h - m, m, h - m, r); hx.arcTo(m, h - m, m, m, r); hx.arcTo(m, m, w - m, m, r); hx.closePath(); hx.stroke();
    hx.fillStyle = 'rgba(120,130,150,0.55)'; [[0.45 * m, 0.45 * m], [w - 0.45 * m, 0.45 * m], [0.45 * m, h - 0.45 * m], [w - 0.45 * m, h - 0.45 * m]].forEach(q => { hx.beginPath(); hx.arc(q[0], q[1], 2.2 * U, 0, 7); hx.fill(); });
    const g = hx.createLinearGradient(w * 0.15, 0, w * 0.55, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(210,225,255,0.045)'); g.addColorStop(1, 'rgba(255,255,255,0)'); hx.fillStyle = g; hx.fillRect(m, m, w - 2 * m, h - 2 * m);
    // the station's clock: a UTC stamp, so that "a December night" is on the screen; at the impact it freezes into an elapsed counter
    { const ti = TL().impact, sec = 7 + (t - ti), after = t >= ti, a = sm(48.0, 49.0, t), sx = w - 22 * U - 2, fs2 = Math.max(9, 11 * U), sy = Math.max(64 * U, 66);      // the mute button is CSS-sized (1 px per unit at the least), so it is taller than 40 U on a small screen
      hx.globalAlpha = a; hx.font = `500 ${fs2}px ${F.mono}`; hx.textAlign = 'right'; hx.textBaseline = 'top';
      const sc = Math.floor(sec), mm = 42 + Math.floor(sc / 60) - (sc < 0 ? 1 : 0), ss = ((sc % 60) + 60) % 60;
      hx.fillStyle = 'rgba(233,238,242,0.85)'; hx.fillText('21 DEC   03:' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0') + ' UTC', sx, sy);
      if (after) { hx.fillStyle = 'rgba(255,150,96,' + (0.55 + 0.4 * Math.sin(t * 5)) + ')'; hx.fillText('FIRST IMPACT  +' + String(Math.floor(t - ti)).padStart(2, '0') + ' S', sx, sy + fs2 * 1.6); } hx.globalAlpha = 1; }
    hx.restore();
  }
  /* S2: the time-lapse clock (the narrator says the visitor turns once in nine minutes; the picture is x60, so one turn takes nine seconds) */
  function drawTimelapse(t, s) {
    const fs = Math.max(9, 11 * U), a = sm(1.2, 2.2, s) * (1 - sm(13.8, 14.8, s)), sim = s * 60, mm = Math.floor(sim / 60), ss = Math.floor(sim % 60);
    if (a < 0.01) return; hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.globalAlpha = a; hx.font = `500 ${fs}px ${F.mono}`; hx.textBaseline = 'top'; hx.textAlign = 'left'; hx.fillStyle = 'rgba(233,238,242,0.8)';
    const x0 = 22 * U + 2, y0 = 18 * U + Math.max(9, 11 * U) * 1.2 + fs * 1.1; hx.fillText('ELAPSED  ' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0') + ' MIN   (X60)', x0, y0); hx.fillText('TURNS  ' + (sim / 540).toFixed(2) + '   (1 PER 9.0 MIN)', x0, y0 + fs * 1.5); hx.globalAlpha = 1;
  }
  /* S7: the countdown of v13 on the picture: 3, 2, 1 as the ship's voice says them (v13 starts at TL.voice.v13; the numbers sit at its parts 1.4, 2.26 and 3.2 s), then IGNITION */
  function drawCountdown(t) {
    const tl = TL(), v0 = tl.voice.v13, ti = tl.ignite, fs = Math.max(9, 11 * U), a = sm(v0 - 0.3, v0 + 0.2, t) * (1 - sm(ti + 1.6, ti + 2.4, t)); if (a < 0.01) return;
    const marks = [[v0 + 1.35, '3'], [v0 + 2.2, '2'], [v0 + 3.15, '1'], [ti, 'IGNITION']]; let cur = ''; let tm = 0; for (const m of marks) if (t >= m[0]) { cur = m[1]; tm = t - m[0]; }
    hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.globalAlpha = a; hx.textAlign = 'center'; hx.textBaseline = 'middle'; hx.fillStyle = 'rgba(233,238,242,0.8)'; hx.font = `500 ${fs}px ${F.mono}`; hx.fillText('MAIN DRIVE   ' + (t < ti ? 'ARMED' : 'LIT'), W / 2, 30 * U + fs);
    if (cur) { const big = cur === 'IGNITION' ? 34 * U : 66 * U, pulse = 1 + 0.12 * Math.exp(-tm * 6); hx.font = `300 ${Math.max(18, big * pulse)}px ${F.mono}`; hx.fillStyle = cur === 'IGNITION' ? 'rgba(255,226,190,0.95)' : 'rgba(255,170,110,0.95)'; hx.fillText(cur === 'IGNITION' ? 'IGNITION' : 'T-' + cur, W / 2, 30 * U + fs * 3.6 + 28 * U); }
    hx.globalAlpha = 1;
  }
  const inWeld = t => TL().welds.some(w => t >= w[0] && t < w[1]);

  /* ---------- the shots: each sets the scene for time t (u = 0..1 inside the shot, s = seconds inside it) ---------- */
  const shot = {};
  /* S2: the visitor, turning. The body turns about its short axis, once in 9.0 s; the camera starts fixed to the turning frame (the cut face stays in view and the stars wheel behind it),
     then lets go. Raking sun from the side; Earthshine in the metal. */
  const OMEGA = Math.PI * 2 / 9, TILT = [0.5, -0.3];
  let phiTab = null;
  function phiAt(s) {                                           // integral of the camera frame's angular speed: attached at first, free after release
    /* round 8: this was a 1600-entry table read with Math.round (a step of 1/100 s, so at 60 fps the camera angle advanced by one or two steps in turn: a stutter of up to 15 px of acceleration in the close-up).
       It is now the exact integral: phi = THETA0 + OMEGA * 15.5 * (u - I(u)), I(u) = the integral of smoothstep(0.22, 0.52, v) from 0 to u = (b - a)(x^3 - x^4/2) + max(0, u - b), x = clamp((u - a) / (b - a), 0, 1). */
    const u = clamp(s / 15.5, 0, 1), a = 0.22, b = 0.52, x = clamp((u - a) / (b - a), 0, 1), I = (b - a) * (x * x * x - x * x * x * x / 2) + Math.max(0, u - b);
    return THETA0 + OMEGA * 15.5 * (u - I);
  }
  const THETA0 = 3.4;                                           // MODEL/TUNING: the phase at which the cut face is lit by the sun at the start of S2 (found by a search over the first five seconds)
  const bodyTheta = s => THETA0 + OMEGA * s;
  function s2SunOld() { const ax = V(0, 0, 1).applyEuler(new T.Euler(TILT[0], TILT[1], 0, 'XYZ')), p = V(0.9, 0.15, -0.4); p.addScaledVector(ax, -p.dot(ax)).normalize(); return ax.multiplyScalar(0.5).addScaledVector(p, 0.866).normalize(); }
  const s2Sun = () => SUNW();
  function bodyFrame(theta) { const q = new T.Quaternion().setFromEuler(new T.Euler(TILT[0], TILT[1], theta, 'XYZ')); return q; }
  shot.S2 = function (u, s, t) {
    S.stars.visible = true; sky(2.2, s, 1.0); metal.group.visible = true;
    const sunDir = s2Sun(); metal.setSun(sunDir, new T.Color(1, 0.96, 0.9), mix(1.3, 3.4, sm(0.2, 0.6, u))); metal.setEarthDir(V(-0.55, 0.35, 0.75), mix(0.5, 1.0, sm(0.12, 0.5, u)));
    // the close-up on the face opens dim, so that bright polished iron does not burn out (the fill and the clock are set on their own lines: a comment once swallowed them)
    metal.setFill(V(-0.5, 0.55, 0.8), new T.Color(0.8, 0.85, 1.0), mix(0.9, 2.4, sm(0.1, 0.45, u)) + 1.5 * sm(0.3, 0.4, u) * (1 - sm(0.58, 0.7, u))); metal.setRim(1.0 + 0.5 * sm(0.3, 0.4, u) * (1 - sm(0.58, 0.7, u)));      // r4: in the turn (14 to 20 s) the body went black against a flat sky; the fill and rim are lifted there metal.time(t);
    metal.group.rotation.set(TILT[0], TILT[1], bodyTheta(s), 'XYZ');
    const qf = bodyFrame(phiAt(s)); const local = new T.Vector3(), look = new T.Vector3();
    const a = sm(0.0, 1, u), pull = sm(0.14, 0.6, u), far = sm(0.62, 1, u);
    const fc = S.faceC, fn = S.faceN, ft = S.faceT, fb = S.faceB;
    const slide = -1.0 + 2.0 * sm(0.0, 0.34, u);
    local.copy(fc).addScaledVector(fn, mix(2.1, 13.5, pull)).addScaledVector(ft, mix(slide, 3.5, pull)).addScaledVector(fb, mix(0.1, 4.4, pull));
    look.copy(fc).addScaledVector(ft, mix(slide + 0.6, 0.4, pull)).multiplyScalar(1 - pull * 0.9).addScaledVector(V(0, 0, 0), pull * 0.9);
    local.multiplyScalar(1).addScaledVector(V(0.0, 0.0, 0), 0); local.add(V(-2.5 * far, 1.2 * far, 3 * far));
    const wp = local.clone().applyQuaternion(qf), wl = look.clone().applyQuaternion(qf);
    const hh = shake(t, 0.008 * (1 - pull) + 0.006, 5);
    // the far shots: once the camera has let go of the turning frame it drifts round to the sunward side, so that the cut face comes round lit and in view (MODEL: a hero direction between the sun and the side; TUNING: weights)
    { const sdir = SUNW(), side = new T.Vector3().crossVectors(sdir, V(0, 1, 0)).normalize(), hero = sdir.clone().multiplyScalar(0.8).addScaledVector(side, 0.55).addScaledVector(V(0, 1, 0), 0.12).normalize().multiplyScalar(mix(21, 17.5, sm(0.8, 1, u)));
      const k = sm(0.5, 0.76, u), qa = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), wp.clone().normalize()), qb = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), hero.clone().normalize()), dd = mix(wp.length(), hero.length(), k);
      wp.copy(V(0, 0, dd).applyQuaternion(qa.slerp(qb, k))); }      // an orbit about the body, not a straight line through it
    const camP = wp.clone(); setCam(wp.add(hh), wl, mix(34, 30, pull), 0.05 * Math.sin(t * 0.3));
    /* v1.02 round 7: in the turn (about 14 to 20 s) the camera looks at the dark crust against the sun and the body was a near-black silhouette (graded C+). A soft key from the camera's side comes up through the turn
       (direction blends from the old fill toward the camera, 0.85 at the most; intensity up to +2.6; the crust still reads as dark iron, only no longer lost): TUNING. */
    { const kc = sm(0.18, 0.30, u) * (1 - sm(0.68, 0.84, u)); if (kc > 0.001) { const cd = cam.position.clone().normalize(), fd = V(-0.5, 0.55, 0.8).normalize().lerp(cd, 0.85 * kc).normalize();
      metal.setFill(fd, new T.Color(0.9, 0.9, 1.0), mix(0.9, 2.4, sm(0.1, 0.45, u)) + 1.5 * sm(0.3, 0.4, u) * (1 - sm(0.58, 0.7, u)) + 2.2 * kc); metal.setRim(1.0 + 0.5 * sm(0.3, 0.4, u) * (1 - sm(0.58, 0.7, u)) + 0.15 * kc); } }
    dof(camP.distanceTo(wl), 1.35 * (1 - sm(0.1, 0.3, u)), 15);      // the macro is shot wide open: the plane of focus is the face under the lens, its far edge and the rim of the body fall away
    lens({ ca: 0.0004, barrel: 0, sat: 0.96 }); st.bloom.strength = 0.3; st.bloom.threshold = 2.2; st.grade.uniforms.uExp.value = mix(1.12, 1.1, sm(0.04, 0.4, u)) + 0.22 * sm(0.3, 0.4, u) * (1 - sm(0.58, 0.7, u));
    S.glint = { n: S.faceN.clone().applyQuaternion(bodyFrame(bodyTheta(s))), sun: sunDir, cam: cam.position.clone() };
  };
  /* a pre-pass: when does the cut face flash toward the camera? the score's glints are taken from it so that the sound follows the picture */
  function findGlints() {
    const t0 = TL().shots.S2[0], dur = TL().shots.S2[1] - t0, out = [], sunDir = s2Sun(), vals = [];
    for (let i = 0; i <= 310; i++) { const s = i / 310 * dur, u = s / dur; shot.S2(u, s, t0 + s); const n = S.glint.n, c = S.glint.cam.clone().normalize(), h = sunDir.clone().add(c).normalize(); vals.push([t0 + s, Math.max(0, n.dot(h)), n.dot(sunDir) > 0.05 && n.dot(c) > 0.05 ? 1 : 0]); }
    for (let i = 2; i < vals.length - 2; i++) if (vals[i][2] && vals[i][1] > 0.985 && vals[i][1] >= vals[i - 1][1] && vals[i][1] >= vals[i + 1][1] && (!out.length || vals[i][0] - out[out.length - 1] > 3)) out.push(+vals[i][0].toFixed(2));
    return out;
  }

  /* S3: deep space. The same visitor (same body, same sun, still turning) drifts down its road toward the Earth, which stands lower right with its night side to the right; a slow push and a slight sideways drift
     give parallax between the two. The body is drawn larger here (its distance is about 6 times the Earth's radius: it would be a speck): scale is proportional to depth, so it holds one size on the screen. */
  shot.S3 = function (u, s, t) {
    S.stars.visible = true; S.neb.visible = true; E.group.visible = true; metal.group.visible = true; const r3 = rig3(), sun = SUNW(), tl = TL();
    sky(0.9, s, 1.0);
    E.group.position.copy(r3.Ec); E.group.rotation.set(0.22, 4.6 + 0.012 * s, 0.0); E.setSun(sun); E.u.uLights.value = 1.0; E.u.uT.value = t; E.u.uPow.value = 1.05;
    const e = ease(u);
    // the visitor on its road
    const aV = r3.aX * mix(0.44, 0.80, ease(clamp((s - 0.2) / 10.2, 0, 1))), pv = r3.curve.getPointAt(aV), depth = pv.dot(r3.F), sc = depth / S3D;
    metal.group.position.copy(pv); metal.group.scale.setScalar(sc); metal.group.rotation.set(TILT[0], TILT[1], bodyTheta(tl.shots.S2[1] - tl.shots.S2[0] + s), 'XYZ');
    metal.setSun(sun, new T.Color(1, 0.96, 0.9), 3.6); metal.setEarthDir(r3.Ec.clone().sub(pv), 1.3); metal.setFill(V(0.5, -0.2, 0.3), new T.Color(0.4, 0.58, 1.0), 1.1); metal.time(t);
    sunRig(sun, 0, 0xfff1de, false);
    const drift = mix(-7, 7, e), lift = mix(-1.5, 2.5, e), fov = mix(27.5, 25.2, e);
    const p = V(0, 0, 0).addScaledVector(r3.Rv, drift).addScaledVector(r3.Uv, lift), look = p.clone().addScaledVector(r3.F, 1000).addScaledVector(r3.Rv, drift * 0.2);
    setCam(p, look, fov, 0);
    st.grade.uniforms.uExp.value = 1.05; st.bloom.strength = 0.3; st.bloom.threshold = 1.3; lens({ ca: 0.0004 });
  };

  /* S4: the seam. A push in on the hairline, the crack at TL.crack, a ball of hot spall, the halves parting, then a long pull back that shows the train. */
  shot.S4 = function (u, s, t) {
    S.stars.visible = true; sky(3.6, s, 1.0); metal.group.visible = true; const tl = TL(), tc = tl.crack, tau = t - tc, post = tau > 0;
    const sunDir = SUNW(); metal.setSun(sunDir, new T.Color(1, 0.95, 0.88), 4.6); metal.setEarthDir(V(0.5, -0.2, -0.85), 1.1); metal.setFill(V(0.4, -0.3, 0.8), new T.Color(0.4, 0.58, 1.0), 0.7); metal.time(t);
    /* round 8: the body's turn used to jump at the crack (post: a fixed phase 3.6 rad away from the pre phase, so on the first frame after TL.crack the whole body snapped to another face, which read as a glitch). The turn is now continuous: it carries on at OMEGA and slows to a stop (e-fold 0.7 s), the halves' own spin then takes over. */
    const th = bodyTheta((post ? tc : t) - tl.shots.S4[0] + 3) + (post ? OMEGA * 0.7 * (1 - Math.exp(-tau / 0.7)) : 0);
    metal.group.rotation.set(TILT[0] * 0.5 + 0.9, TILT[1] + 0.35, th, 'XYZ'); const A = metal.halves[0], B = metal.halves[1], cA = V(...A.geometry.userData.center), cB = V(...B.geometry.userData.center), nS = metal.seamNormal;
    const sep = post ? 0.22 * (1 - Math.exp(-tau * 1.3)) * 4 + tau * 0.55 : 0;
    A.position.copy(cA).addScaledVector(nS, -sep - (post ? 0.12 * sm(0, 0.12, tau) : 0)); B.position.copy(cB).addScaledVector(nS, sep);
    const spin = post ? OMEGA * 0.9 * tau : 0; A.rotation.set(post ? 0.07 * tau : 0, post ? 0.05 * tau : 0, spin * 1.0); B.rotation.set(post ? -0.06 * tau : 0, post ? 0.04 * tau : 0, -spin * 0.6 + (post ? 0.1 * tau : 0));
    const pre = clamp(1 - (tc - t) / 2.4, 0, 1); metal.heat(post ? 1.0 * Math.exp(-tau / 2.2) : 0.8 * pre * pre * pre);      // before the crack the hairline begins to glow: the gap is lit from inside
    // the shards: out of the seam, each its own line
    S.shards.forEach(sh => { const k = tau - sh.t0, on = k > 0; sh.m.visible = on; if (!on) return; sh.m.position.copy(sh.p0).addScaledVector(sh.v, k * (1 - 0.4 * Math.exp(-k)) ); sh.m.quaternion.setFromAxisAngle(sh.ax, sh.ph + sh.w * k); sh.m.material.uniforms.uHeat.value = 1.5 * Math.exp(-k / sh.cool); sh.m.material.uniforms.uTime.value = t; });
    const crackW = metal.group.localToWorld(S.seamC.clone()); metal.hot(crackW, post ? 9 * Math.exp(-tau * 1.2) : 5 * pre * pre);
    // camera
    const push = sm(0, 1, clamp((t - tl.shots.S4[0]) / (tc - tl.shots.S4[0]), 0, 1)), pull = sm(0.0, 1, clamp(tau / 5.8, 0, 1));
    const dir0 = V(0.2, 0.28, 1).normalize(), side = V(1, 0, 0);
    let d = post ? mix(7.2, 34, easeOut(pull)) : mix(24, 7.2, easeOut(push)), az = post ? mix(-0.35, 0.35, pull) : mix(-0.95, -0.35, push);      // the camera stays on the sunward side of the body (the sun is at azimuth -0.73): the push-in looks at a lit face, not at the dark back
    const p = crackW.clone().add(V(Math.sin(az) * d * 0.9, d * mix(0.22, 0.36, pull), Math.cos(az) * d * 0.9));
    const sh = shake(t, post ? 0.12 * sm(0, 0.1, tau) * Math.exp(-tau * 2.2) * (d / 7) : 0.012 * push, post ? 9 : 4);      // round 8: the kick of the break was 0.3 at 17 rad/s, switched on in one frame (a 165 px/frame2 shudder); now a 0.12 push with a 0.1 s rise, 9 rad/s
    setCam(p.add(sh), crackW.clone().addScaledVector(V(1, 0, 0).applyQuaternion(metal.group.quaternion), post ? mix(0, 3, pull) : 0), mix(36, 27, pull), 0.04 * Math.sin(t * 0.4));
    // the match cut: the Earth of the last frame of S3 is still in the sky of S4, at the same place on the screen and the same size on the first frame (the body crosses its disc); it stays in the sky as the camera moves
    if (S.s4Earth) { E.group.visible = true; E.group.position.copy(S.s4Earth); E.group.rotation.set(0.22, 4.6 + 0.012 * (TL().shots.S3[1] - TL().shots.S3[0]), 0); E.setSun(SUNW()); E.u.uLights.value = 1.0; E.u.uT.value = t; E.u.uPow.value = 1.05; metal.setEarthDir(S.s4Earth.clone().sub(crackW), 1.1); }
    if (post) {
      const sp = S.sp4, u4 = sp.material.uniforms, nSd = metal.seamNormal, t1 = new T.Vector3().crossVectors(nSd, V(0, 1, 0)).normalize(), t2 = new T.Vector3().crossVectors(nSd, t1).normalize(); metal.group.updateMatrixWorld();
      sp.visible = true; u4.uTau.value = tau; u4.uM.value.copy(metal.group.matrixWorld); u4.uC.value.copy(S.seamC); u4.uN.value.copy(nSd); u4.uT1.value.copy(t1); u4.uT2.value.copy(t2); u4.uPx.value = st.renderer.getPixelRatio() * H / 720;
      S.gas.forEach((g, i) => { const k = tau - 0.02 * i; if (k <= 0 || k > 4.2) return; const a = hash(i, 51) * 6.28, r = 0.5 + 2.2 * hash(i, 52), q = V(Math.cos(a) * r, (hash(i, 53) - 0.5) * 1.2, Math.sin(a) * r).add(S.seamC).addScaledVector(t1, Math.cos(a) * k * 0.9 * (0.4 + hash(i, 54))).addScaledVector(t2, Math.sin(a) * k * 0.9 * (0.4 + hash(i, 54)));
        g.visible = true; g.position.copy(metal.group.localToWorld(q)); const sz = (3.0 + 4.0 * hash(i, 55)) * (1 + 0.8 * Math.sqrt(k)); g.scale.setScalar(sz); const f = Math.exp(-k * 1.05) * sm(0, 0.12, k), h = Math.exp(-k * 1.8);
        g.material.color.setRGB((1.0 * h + 0.5 * (1 - h)) * f * 0.3, (0.38 * h + 0.06 * (1 - h)) * f * 0.3, (0.07 * h + 0.01 * (1 - h)) * f * 0.3); });
    }
    ui.flash.style.opacity = String(post ? Math.exp(-tau * 7) * 0.22 : 0);
    st.bloom.strength = 0.5; lens({ ca: 0.0006 + (post ? 0.0008 * Math.exp(-tau * 3) : 0), barrel: 0, sat: 0.96 });
  };

  /* S5: the night pass. A station in the dark under a globe of city lights; a train of fragments lights up as it meets the air. */
  let STN = null;
  shot.S5 = function (u, s, t) {
    S.stars.visible = true; sky(0.4, s, 0.9); E.group.visible = true; S.station.visible = true; const tl = TL(), ti = tl.impact, k = t - ti;
    E.group.position.copy(STN.C); E.group.rotation.set(0.25, 1.3, 0.0); E.setSun(V(0.6, -0.8, 0.1).normalize()); E.u.uLights.value = 0.5; E.u.uT.value = t; E.u.uPow.value = 1;
    sunRig(V(0.75, 0.42, 0.3).normalize(), 2.0, 0xfff1de, false);                  // the station's own sun: set here, so the picture never depends on the shot before it
    const hitW = STN.C.clone().add(V(Math.sin(0.55) * Math.sin(0.3) * 100, Math.cos(0.55) * 100, -Math.sin(0.55) * Math.cos(0.3) * 100));
    const hitL = hitW.clone().sub(E.group.position); { const m = new T.Matrix4().makeRotationFromEuler(E.group.rotation).invert(); hitL.applyMatrix4(m).normalize(); E.u.uHit.value.copy(hitL); }
    // the fragments: one reaches the ground, the others burst in the air
    const nrm = hitW.clone().sub(STN.C).normalize(), tang = V(0.8, 0, -0.45).addScaledVector(nrm, -V(0.8, 0, -0.45).dot(nrm)).normalize(); const P0 = hitW.clone().addScaledVector(nrm, 27).addScaledVector(tang, 40);
    const plan = [{ dly: 0, len: 22, wid: 4.6, fate: 1, b: 1.0 }, { dly: 0.5, len: 17, wid: 2.0, fate: 0.78, b: 0.7, off: V(3, 5, -2) }, { dly: 0.95, len: 14, wid: 1.6, fate: 0.64, b: 0.55, off: V(-4, 3, 3) }, { dly: 1.5, len: 15, wid: 1.8, fate: 0.9, b: 0.6, off: V(6, -1, -4) }, { dly: 2.1, len: 12, wid: 1.3, fate: 0.52, b: 0.45, off: V(-2, 8, 2) }, { dly: 2.7, len: 10, wid: 1.1, fate: 0.7, b: 0.4, off: V(8, 4, 3) }];
    const T0 = ti - 3.9, travel = 3.9; let lightK = 0, lightPos = hitW.clone(); const chipP = S.chips.geometry.attributes.position.array, chipA = S.chips.geometry.attributes.aA.array, chipS = S.chips.geometry.attributes.aS.array;
    plan.forEach((pl, i) => {
      const m = S.streaks[i], rk = S.rocks[i], f = clamp((t - T0 - pl.dly) / travel, 0, 1), end = pl.fate, fh = Math.min(f, end), fadeOut = f >= end ? 1 - clamp((t - (T0 + pl.dly + end * travel)) / 1.8, 0, 1) : 1;
      const off = pl.off || V(0, 0, 0), a = P0.clone().add(off), b = hitW.clone().add(off.clone().multiplyScalar(0.3)), dirv = b.clone().sub(a), dn = dirv.clone().normalize();
      const head = a.clone().addScaledVector(dirv, fh), tail = a.clone().addScaledVector(dirv, Math.max(0, fh - pl.len / dirv.length()));
      const r0 = pl.wid * 0.1, burst = f >= end && i ? t - (T0 + pl.dly + end * travel) : -1;      // round 8: the core radius follows the fragment's size; a fragment that burns up flares once and breaks apart
      m.visible = f > 0 && fadeOut > 0.01; const un = m.material.uniforms; un.uA.value.copy(tail); un.uB.value.copy(head); un.uLen.value = tail.distanceTo(head); un.uR0.value = r0 * (1 + (burst >= 0 ? 2.5 * Math.exp(-burst * 3) : 0) + (i ? 0 : 0.6 * sm(0.7, 1, f))); un.uWid.value = 9 * un.uR0.value; un.uPad.value = 4 * un.uR0.value; un.uTime.value = t;
      un.uBright.value = pl.b * fadeOut * sm(0.0, 0.14, fh) * (burst >= 0 ? 1 + 2 * Math.exp(-burst * 5) : 1); un.uC.value.copy(STN.C);
      // the rock itself: shown while it is whole (a fragment that burns up loses it at the burst), tumbling
      rk.visible = m.visible && burst < 0.15; rk.position.copy(head); rk.scale.setScalar(r0 * 0.9 * (burst >= 0 ? 1 - sm(0, 0.15, burst) : 1)); rk.rotation.set(t * (0.7 + i * 0.13), t * (0.5 + i * 0.21), 0.3 * i); rk.material.uniforms.uHeat.value = clamp(un.uBright.value / 0.6, 0, 1.6) * sm(17, 7, head.distanceTo(STN.C) - 100);
      if (m.visible) { const br = pl.b * fadeOut * sm(0, 0.14, fh) * (0.3 + 0.7 * fh); if (br > lightK) { lightK = br; lightPos = head; } }
      // chips: 22 per fragment, born along the path while it is in the air, each with its own sideways drift, fading in about a second
      for (let j = 0; j < 22; j++) { const tb = T0 + pl.dly + (0.35 + 0.65 * hash(i * 31 + j, 61)) * Math.min(1, end) * travel, age = t - tb, idx = i * 22 + j; if (age < 0 || age > 1.4 || tb < T0 + pl.dly) { chipA[idx] = 0; continue; }
        const fb = clamp((tb - T0 - pl.dly) / travel, 0, end), pb = a.clone().addScaledVector(dirv, fb), sd = hash(idx, 62) * 6.283, sp = (0.6 + 2.2 * hash(idx, 63)) * (0.5 + r0), side1 = V(-dn.z, 0, dn.x).normalize(), side2 = new T.Vector3().crossVectors(dn, side1);
        pb.addScaledVector(side1, Math.cos(sd) * sp * age).addScaledVector(side2, Math.sin(sd) * sp * age).addScaledVector(dn, 6 * age * (hash(idx, 64) - 0.3)); chipP[idx * 3] = pb.x; chipP[idx * 3 + 1] = pb.y; chipP[idx * 3 + 2] = pb.z; chipA[idx] = Math.exp(-age * 2.6) * pl.b * sm(17, 7, pb.distanceTo(STN.C) - 100); chipS[idx] = 0.18 + 0.3 * hash(idx, 65); }
    });
    // the ejecta of the ground hit: 150 grains thrown up out of the impact (ballistic: a fast cone along the normal that falls back over 3 s), a pure function of the time since the hit
    for (let j = 0; j < 150; j++) { const idx = 132 + j, kk = k - 0.02 * hash(j, 70); if (kk < 0 || kk > 3.6) { chipA[idx] = 0; continue; }
      const az = hash(j, 71) * 6.283, el = 0.45 + 1.1 * hash(j, 72), spd = 6 + 26 * Math.pow(hash(j, 73), 1.6), tl1 = V(0.8, 0, -0.45).addScaledVector(nrm, -V(0.8, 0, -0.45).dot(nrm)).normalize(), tl2 = new T.Vector3().crossVectors(nrm, tl1);
      const dd = nrm.clone().multiplyScalar(Math.sin(el)).addScaledVector(tl1, Math.cos(el) * Math.cos(az)).addScaledVector(tl2, Math.cos(el) * Math.sin(az)), q = hitW.clone().addScaledVector(dd, spd * kk).addScaledVector(nrm, -2.4 * kk * kk);
      chipP[idx * 3] = q.x; chipP[idx * 3 + 1] = q.y; chipP[idx * 3 + 2] = q.z; chipA[idx] = Math.exp(-kk * 0.9) * sm(0, 0.08, kk) * 0.9; chipS[idx] = 0.25 + 0.4 * hash(j, 74); }
    S.chips.visible = true; S.chips.geometry.attributes.position.needsUpdate = true; S.chips.geometry.attributes.aA.needsUpdate = true; S.chips.geometry.attributes.aS.needsUpdate = true; S.chips.material.uniforms.uPx.value = st.renderer.getPixelRatio() * H / 720;
    // the station is lit by it (lightning from below); the ground and clouds under it too
    S.flashL.position.copy(lightPos).add(V(0, 6, 4)); S.flashL.color.setHex(0xffc890); S.flashL.intensity = 260 * lightK * lightK + (k > 0 ? 500 * Math.exp(-k * 1.8) : 0); S.hemi.color.setHex(0x1c2a48); S.hemi.groundColor.setHex(0x050607); S.hemi.intensity = 0.07;
    if (E.u.uFlashK) { E.u.uFlashPos.value.copy(lightPos); E.u.uFlashK.value = 3.2 * lightK * lightK + (k > 0 ? 11 * Math.exp(-k * 1.7) : 0); }
    if (k > 0) { E.u.uCrater.value = Math.exp(-k * 0.5) * (1 + 3 * Math.exp(-k * 4)); E.u.uRing.value = k * 0.14; E.u.uFire.value = clamp(k * 0.6, 0, 1) * (0.22 + 0.78 * Math.exp(-Math.max(0, k - 1.5) * 0.5)); E.u.uSoot.value = clamp((k - 1.0) * 0.09, 0, 1); }
    // camera: a slow roll and drift, as a station turns
    const roll = mix(-0.1, 0.07, ease(u)) + 0.006 * Math.sin(t * 0.5), pitch = mix(1.03, 0.78, ease(u)), yaw = mix(0.22, -0.05, ease(u));      // the station turns in its orbit: the globe slides and tilts across the window for the whole shot (it was a near-static 14 s frame)
    const look = V(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(100);
    const sk = k > -0.2 && k < 4 ? shake(t, 0.05 * sm(0, 0.12, k) * Math.exp(-k * 1.5), 10) : V(0, 0, 0);      // round 8: smooth sines, a 0.12 s rise (it was value noise at 19 switched on at the impact)
    setCam(V(0, 0, 0).add(sk), look, 30, roll);
    // the station turns slowly in the window and drifts across it (a held frame for 14 s was dead); its lights blink on the film clock
    S.station.position.set(-2.6 + 0.09 * s, -1.9 - 0.015 * s, -13); S.stationG.rotation.set(0.1 * Math.sin(s * 0.21), 0.25 + 0.04 * s, -0.05 + 0.008 * s);
    S.stationLights[0].visible = S.stationLights[1].visible = (t % 1.3) < 0.55; S.stationLights[2].visible = (t % 1.9) < 0.09;
    ui.flash.style.opacity = String(k > -0.05 && k < 2.4 ? (k < 0.12 ? sm(-0.05, 0.08, k) * 0.8 : 0.8 * Math.exp(-(k - 0.12) * 6.0)) : 0);
    st.bloom.strength = 0.22 + 0.12 * lightK; st.bloom.threshold = 1.5; st.grade.uniforms.uExp.value = 1.0; lens({ ca: 0.0005, streak: 0.22 * lightK, thr: 3.2, sat: 1.0 });
  };

  /* S6: a welder's helmet. The camera is fixed to ring 4 (it turns with it: the sun and the Earth sweep past). The torch is in a gloved hand and runs along seam nine, a butt joint round
     the tube of the ring: ahead of the flame the joint is a dark groove, behind it a rippled bead that glows, tints and cools. Sparks leave in straight lines (vacuum, no gravity).
     At the end the camera lets go and climbs away to show the whole ship, with a scale bar. */
  const RING = { R: 2.25, RT: 0.3, ZR: 0.27 }, WELD = { phi0: -0.9, phiMid: -0.1, phi1: 0.75 };
  const ringAng = t => 0.5 + (t - TL().shots.S6[0]) * 0.16;
  const ringAtV = () => V(0, 0, -0.9);                                       // (V needs THREE, which is not there when this file loads)
  /* the torch on the seam at time t: where along the hoop (phi), lit or not (a quick ramp), seconds since it went out */
  function weldState(t) {
    const w = TL().welds, ramp = (a, b) => sm(a, a + 0.14, t) * (1 - sm(b - 0.1, b, t));
    let phi, on = 0, off = 0;
    if (t < w[0][0]) phi = WELD.phi0 - 0.04; else if (t < w[0][1]) { phi = mix(WELD.phi0, WELD.phiMid, ease((t - w[0][0]) / (w[0][1] - w[0][0]))); on = ramp(w[0][0], w[0][1]); }
    else if (t < w[1][0]) { phi = WELD.phiMid; off = t - w[0][1]; } else if (t < w[1][1]) { phi = mix(WELD.phiMid, WELD.phi1, ease((t - w[1][0]) / (w[1][1] - w[1][0]))); on = ramp(w[1][0], w[1][1]); }
    else { phi = WELD.phi1; off = t - w[1][1]; }
    if (t >= w[0][1] && t < w[1][0]) on = 0;
    return { phi, on, off };
  }
  const hoopPt = phi => V(0, RING.R + RING.RT * Math.cos(phi), RING.ZR * Math.sin(phi));
  const toWorld = (lp, ang) => lp.clone().applyMatrix4(new T.Matrix4().makeRotationZ(ang)).add(ringAtV());
  const dirWorld = (ld, ang) => ld.clone().applyMatrix4(new T.Matrix4().makeRotationZ(ang));
  function weldFrame(t) {                          // the weld point with its normal and tangents, in the world, at time t
    const ws = weldState(t), ang = ringAng(t), ph = ws.phi, n = V(0, Math.cos(ph) / RING.RT, Math.sin(ph) / RING.ZR).normalize(), t1 = V(0, -RING.RT * Math.sin(ph), RING.ZR * Math.cos(ph)).normalize();
    return { p: toWorld(hoopPt(ph), ang), n: dirWorld(n, ang), t1: dirWorld(t1, ang), t2: dirWorld(V(1, 0, 0), ang), on: ws.on, phi: ph, off: ws.off };
  }
  const camLocal = (seg, sway) => V(mix(0.62, 0.38, ease(seg)) + sway.x, 2.97 + sway.y, mix(0.56, 0.34, seg) + sway.z);
  shot.S6 = function (u, s, t) {
    S.stars.visible = true; sky(5.3, s, 0.85); E.group.visible = true; ark.group.visible = true; S.torchTool.group.visible = true; const tl = TL(), t0 = tl.shots.S6[0];
    E.group.position.set(40, -250, -120); E.group.rotation.y = 4.1; E.setSun(V(-0.55, 0.4, -0.7).normalize()); E.u.uLights.value = 0.6; E.u.uT.value = t; E.u.uPow.value = 1;
    const sunDir = V(-0.6, 0.42, -0.62).normalize(); sunRig(sunDir, 2.9, 0xfff0dc, true, V(0, 0.5, -0.5), 6.5); S.hemi.color.setHex(0x3a63b0); S.hemi.groundColor.setHex(0x0a0c10); S.hemi.intensity = 0.7;
    // v1.02: the key was 4.2 on a hull that was cream plastic; the metal now takes 2.9 and the Earth, which fills a third of the visor, lights the underside blue (Earthshine, from the globe's own direction)
    S.earthL.color.setHex(0x6f95e8); S.earthL.position.set(13, -83, -40); S.earthL.target.position.set(0, 0, 0); S.earthL.intensity = 1.1;
    const ang = ringAng(t); ark.update(t); ark.ring.rotation.z = ang;
    const rz = new T.Matrix4().makeRotationZ(ang), tRel = t0 + 0.58 * (tl.shots.S6[1] - t0), angRel = ringAng(tRel);
    const swayAt = tt => V(smn(tt * 0.7 * 1.6, 3) * 0.006, smn(tt * 0.9 * 1.6, 4) * 0.007 + Math.sin(tt * 1.57) * 0.003, smn(tt * 0.6 * 1.6, 5) * 0.005), sway = swayAt(t);      // round 8: smooth sines (value noise had cell edges)
    const seg = clamp(u / 0.58, 0, 1), wf = weldFrame(t), wfRel = weldFrame(tRel);
    const cLocal = camLocal(seg, sway), lookLocal = hoopPt(wf.phi).multiplyScalar(1).add(V(0, 0.004, 0));
    const c1 = [cLocal.clone().applyMatrix4(rz).add(ringAtV()), lookLocal.clone().applyMatrix4(rz).add(ringAtV())];
    const wide = sm(0.56, 1.0, u), w1 = ease(wide), pEnd = V(7.5, 5.2, 14), lEnd = V(0.2, 0.2, -1.2);
    // after the release the frame stops: the pose it had at the release is the start of the pull-back
    const rel = [camLocal(1, swayAt(tRel)).applyMatrix4(new T.Matrix4().makeRotationZ(angRel)).add(ringAtV()), hoopPt(wfRel.phi).applyMatrix4(new T.Matrix4().makeRotationZ(angRel)).add(ringAtV())];
    // the helmet lifts away from the work: first straight out from the hoop (the weld stays in the middle of the picture), then round to the long view; a smooth start, so that the cut from the window to the open yard is one move
    const outv = rel[0].clone().sub(ringAtV()).setZ(0).normalize(), q0 = rel[0], q1 = rel[0].clone().addScaledVector(outv, 3.6).add(V(0, 0, 0.6)), q2 = pEnd.clone().add(V(-4.5, -2.0, -7)), bz = (a, b, c, d, k) => a.clone().multiplyScalar((1 - k) ** 3).addScaledVector(b, 3 * (1 - k) ** 2 * k).addScaledVector(c, 3 * (1 - k) * k * k).addScaledVector(d, k ** 3);
    const pos = u < 0.58 ? c1[0] : bz(q0, q1, q2, pEnd, w1), look = u < 0.58 ? c1[1] : rel[1].clone().lerp(lEnd, sm(0.3, 0.95, w1));
    setCam(pos, look, mix(46, 34, w1), 0.03 * Math.sin((u < 0.58 ? t : tRel) * 0.9) * (1 - w1));      // round 8: the helmet's roll and sway are held at the release and fade out in the pull-back (they were dropped in one frame at 69.83 s: a snap) cam.near = 0.02; cam.updateProjectionMatrix();
    // the seam: welded behind the torch, glowing while it is lit and cooling after
    const sunLocal = sunDir.clone().applyMatrix4(new T.Matrix4().makeRotationZ(-ang)); S.seam.set(wf.phi, wf.on, wf.off, sunLocal);
    // the torch in its glove: tip on the weld point, the hand up the barrel toward the lower right of the helmet camera
    const tool = S.torchTool, on = wf.on * (1 - w1), flick = 0.7 + 0.3 * Math.sin(t * 61) * Math.sin(t * 37 + 1);
    tool.group.visible = u < 0.6;
    { const toCam = cam.position.clone().sub(wf.p).normalize(), right = V(1, 0, 0).applyQuaternion(cam.quaternion), upc = V(0, 1, 0).applyQuaternion(cam.quaternion);
      const a = toCam.clone().multiplyScalar(0.28).addScaledVector(right, 0.9).addScaledVector(upc, -0.12).normalize(), dn = a.dot(wf.n); if (dn < 0.3) a.addScaledVector(wf.n, 0.3 - dn).normalize();
      tool.group.scale.setScalar(0.75); tool.group.position.copy(wf.p); tool.group.quaternion.setFromUnitVectors(V(0, 0, 1), a); tool.group.rotateZ(0.5); tool.set(on * flick, t);
      S.torch.position.copy(wf.p).addScaledVector(wf.n, 0.03); S.torch.intensity = 2.4 * on * flick; S.torch.distance = 5; S.torch.color.setHex(0xffa860); }
    ark.materials.forEach(m => { if (m.emissive && m.emissiveMap) m.emissiveIntensity = 1.3; });
    S.sparks.sim(t, tb => { const f = weldFrame(tb); f.on = f.on * (tb >= t0 ? 1 : 0); return f; });
    // the impact's afterglow: the last light of the shot before is the first light on the helmet (a match cut with the burning night of the station)
    const glow = Math.exp(-s * 1.5); S.flashL.position.copy(pos).add(V(0, 0.5, 0.5)); S.flashL.color.setHex(0xff8a40); S.flashL.intensity = 40 * glow;
    ui.flash.style.background = '#ff8a3a'; ui.flash.style.opacity = String(0.34 * glow * sm(0, 0.5, s));
    st.bloom.strength = 0.42; lens({ ca: 0.0005, sat: 0.97 });
  };

  /* S7: the burn. A buoy camera, low, far down the Ark's road. It waits, the drive lights, it comes on and passes; the camera follows it away. */
  shot.S7 = function (u, s, t) {
    S.stars.visible = true; sky(1.4, s, 1.0); E.group.visible = true; ark.group.visible = true; const tl = TL(), ti = tl.ignite, tau = t - ti;
    E.group.position.set(-170, -60, -330); E.group.rotation.y = 3.3; E.setSun(V(0.7, 0.35, 0.62).normalize()); E.u.uLights.value = 0.5; E.u.uT.value = t; E.u.uPow.value = 1;
    const sunDir = V(0.62, 0.33, 0.7).normalize(); S.hemi.color.setHex(0x3a63b0); S.hemi.groundColor.setHex(0x080a10); S.hemi.intensity = 0.5;
    // the Ark's own motion: at rest, then thrust that builds over three seconds (a drive does not kick, it leans on you) and goes on
    const A = 5.2, x0 = -22, x = tau < 0 ? x0 + tau * 0.05 : tau < 3 ? x0 + A * tau * tau * tau / 18 : x0 + 1.5 * A + 1.5 * A * (tau - 3) + 0.5 * A * (tau - 3) * (tau - 3);
    ark.group.rotation.set(0, -Math.PI / 2, 0); ark.group.position.set(Math.min(x, 900), 0, 0); ark.update(t);
    sunRig(sunDir, 3.8, 0xfff0dc, true, ark.group.position.clone(), 14);      // round 8: the shadow box stayed at the origin while the Ark flew out of it (the ship's own shadows were cut off and popped at the box edge); it now travels with the ship
    const pre = sm(-2.6, -0.05, tau) * 0.22, hot = tau > 0 ? sm(0, 0.35, tau) * (0.62 + 0.38 * sm(0.4, 2.6, tau)) : 0, k = Math.max(pre, hot) * (0.965 + 0.035 * Math.sin(t * 5.3) * Math.sin(t * 2.1 + 1));      // round 8: the drive flicker was sin(41 t) sin(13 t) (aliased against 30 and 60 fps: a strobe); now slow and shallow
    ark.setBurn(k);
    const nozzle = V(-5.9, 0, 0).add(ark.group.position);                          // the nozzle is at the Ark's -x side here (it faces +x when it moves off)
    S.torch.position.copy(nozzle).add(V(-1.6, 0.4, 0)); S.torch.color.setHex(0xb8ccff); S.torch.intensity = 55 * k; S.torch.distance = 40;
    // camera: low and close behind the bell, to one side. It holds on the cold engine, the drive lights over it, the Ark leans away to the right and the camera lets it go
    /* review r4: the camera used to stay put and let the Ark fly off to a 40 px speck by 85 s. Now it travels with it (a tracking shot): it leans in behind the bell, then falls back slowly, so the ship stays about half the frame to the very end and the Earth, far behind, slides out of the picture as the parallax. */
    const ax = ark.group.position.x, fol = sm(0.8, 4.0, tau) * 0.985, back = 3 * sm(0, 7, tau) + 13 * sm(3.5, 12.5, tau);
    const cp = V(x0 - 9.5 - back + (ax - x0) * fol, 1.1 + 0.9 * sm(0, 9, tau), 9.0 - 1.5 * sm(0, 6, tau) + 5 * sm(4, 12, tau));
    const tgt0 = V(x0 - 3.6 + (ax - x0 + 3) * (0.7 + 0.28 * sm(3, 8, tau)) * sm(0.3, 3.5, tau), 0.1, 0), tgt = tgt0.clone().lerp(V(ax - 1.0, 0.1, 0), sm(2.5, 6.5, tau));
    const kick = tau > 0 ? sm(0, 0.7, tau) * Math.exp(-tau * 0.9) : 0;      // round 8: rises over 0.7 s (it was 1 in the first frame after ignition: the whole frame snapped)
    setCam(cp.add(shake(t, 0.006 + 0.04 * kick + (tau > 0 ? 0.008 * k : 0), 6)), tgt, mix(36, 27, sm(0, 9, tau)), 0.02 * Math.sin(t * 0.3));
    ui.flash.style.opacity = String(tau > -0.03 && tau < 0.9 ? (tau < 0.05 ? sm(-0.03, 0.05, tau) * 0.1 : 0.1 * Math.exp(-(tau - 0.05) * 9.0)) : 0);      // a short bright blink, not a grey veil (the veil at 80 s greyed the whole sky)
    st.bloom.strength = 0.5 + (tau > 0 ? 0.55 * Math.exp(-tau * 1.6) + 0.12 * k : 0); st.bloom.threshold = 1.2; lens({ ca: 0.0006, streak: 0.8 * k, thr: 2.4, sat: 1.0 });
  };

  /* S8: the other star. Over the night side of Proxima b; the red dwarf rises at the limb; the dust shield of the Ark in the corner takes its light. */
  shot.S8 = function (u, s, t, pan) {
    S.stars.visible = true; sky(4.7, s, 0.85); S.pb.group.visible = true; S.star.visible = true; ark.group.visible = true; const e = ease(u), s8 = t - TL().shots.S8[0];
    // the red dwarf stands to the right and behind the planet (a phase of about 110 degrees): a lit crescent with its terminator crosses the frame, the star is in the picture and rises over the limb
    const pp = V(-6, -8, -150), starPos = V(70 + e * 4, 10.7 + e * 1.5, -181), sunDir = starPos.clone().sub(pp).normalize();
    S.pb.setSun(sunDir); S.pb.group.position.copy(pp); S.pb.group.scale.setScalar(0.7); S.pb.group.rotation.y = 0.4 + s8 * 0.006; S.pb.uniforms.uSunPow.value = 6.5; S.pb.uniforms.uT.value = t;
    S.star.position.copy(starPos); S.star.scale.setScalar(mix(0.4, 0.44, e)); st.bloom.strength = 0.5; st.bloom.threshold = 0.95;
    // the Ark: a long three-quarter view from behind and above (bell, ring and tanks all show), coasting toward the star. A hard warm rim from the red dwarf behind it, a cool nebula key from the camera side, a faint violet sky: two colours, so the metal reads as metal
    sunRig(V(0.8, 0.25, -0.3).normalize(), 4.2, 0xff8a55, false, V(2, -1.6, -14), 6); S.hemi.color.setHex(0x6a5f9c); S.hemi.groundColor.setHex(0x1c0e0c); S.hemi.intensity = 0.55;
    S.earthL.color.setHex(0x8aa0ff); S.earthL.position.set(-9, 6, 8); S.earthL.target.position.set(0, -1, -14); scene.add(S.earthL.target); S.earthL.intensity = 1.55;
    ark.group.position.set(5.6 + e * 1.9 + (pan || 0) * 0.02, -1.5 + e * 0.1, -12.5 - e * 1.8); ark.group.rotation.set(0.2, -1.2 + s8 * 0.006, 0.05); ark.group.scale.setScalar(0.66); ark.setBurn(0); ark.update(t);
    setCam(V(mix(-0.6, 0.6, e), mix(0.2, 0.5, e), 0), V(mix(18, 22, e) + (pan || 0), mix(6, 7, e), -150), 32, mix(0.04, -0.015, e));
    lens({ ca: 0.0005, streak: 0.7, thr: 8.0, sat: 1.0, lo: [1.0, 0.98, 1.02], hi: [1.06, 1.0, 0.93] });      // only the star itself streaks: at 2.2 the bright limb of the planet smeared into red blobs beside it
  };
  shot.TT = function (u, s, t) { shot.S8(1, s, t, 9 * sm(0.0, 3.2, s)); };                // the hold: the last frame of S8, the camera panning on so that the planet's bright rim leaves the title
  /* S1, the end: the 'live capture' used to be a soft 2D blob (graded C/B-: it read as a smudge, not as the iron body the rest of the film is about). From 9.4 s the real 3-D visitor is rendered under the eyepiece:
     the same body, material and sun as S2 to S4, seen as a small dark lump with one bright cut face, tumbling, closing in; the plate (the iris, the ticks, the readouts, grain) is still drawn on top and its dark ground fades out as the body comes up. */
  shot.S1 = function (u, s, t) {
    S.stars.visible = true; sky(0.9, s, 0.0); metal.group.visible = true; const sun = SUNW(), k = sm(9.0, 9.9, t), D = mix(96, 36, ease(clamp((t - 9.0) / 2.1, 0, 1)));
    metal.setSun(sun, new T.Color(1, 0.96, 0.9), 3.4); metal.setEarthDir(V(0.5, -0.2, -0.85), 1.0); metal.setFill(V(0.5, -0.2, 0.3), new T.Color(0.4, 0.58, 1.0), 0.8); metal.time(t); sunRig(sun, 0, 0xfff1de, false);
    metal.group.position.set(0, 0, -D); metal.group.scale.setScalar(1); metal.group.rotation.set(TILT[0], TILT[1], bodyTheta(10 + (t - 9.4) * 0.9), 'XYZ');
    setCam(V(0, 0, 0), V(0, 0, -1), 26, 0); st.grade.uniforms.uExp.value = 1.0 * k + 0.0001; st.bloom.strength = 0.25; lens({ ca: 0.0004 });
  };

  /* where the Earth is on the last frame of S3 (screen position, share of the half-height), carried into S4 as a world position that reproduces it on S4's first frame: a match cut over a hard cut */
  function anchorEarth() {
    const tl = TL(), tS3 = tl.shots.S3[1] - 0.01, tS4 = tl.shots.S4[0];
    hideAll(); shot.S3(1, tl.shots.S3[1] - tl.shots.S3[0], tS3);
    const ndc = E.group.position.clone().project(cam), dist = E.group.position.distanceTo(cam.position), frac = Math.tan(Math.asin(100 / dist)) / Math.tan(cam.fov * Math.PI / 360);
    S.s4Earth = null; hideAll(); shot.S4(0, 0, tS4);
    const dir = V(ndc.x, ndc.y, 0.5).unproject(cam).sub(cam.position).normalize(), D = 100 / Math.sin(Math.atan(frac * Math.tan(cam.fov * Math.PI / 360)));
    S.s4Earth = cam.position.clone().addScaledVector(dir, D); hideAll();
  }

  /* ---------- the picture at time t ---------- */
  let lastSub = -2, lastShot = '';
  const shotAt = t => { for (const sh of SHOTS) if (t >= sh.t0 && t < sh.t0 + sh.dur) return sh; return SHOTS[SHOTS.length - 1]; };
  function at(t) {
    if (!S.anchored) { S.anchored = true; anchorEarth(); }
    t = clamp(t, 0, END); const sh = shotAt(t), u = clamp((t - sh.t0) / sh.dur, 0, 1), s = t - sh.t0, tl = TL();
    if (sh.id !== lastShot) { lastShot = sh.id; }
    hideAll(); ui.flash.style.background = '#fff8ec';
    hx.setTransform(hudK, 0, 0, hudK, 0, 0); hx.clearRect(0, 0, W, H);
    if (sh.id === 'S1') {
      drawPlates(t); ui.hud.style.opacity = '1'; st.renderer.setClearColor(0x000000, 1);
      if (t >= 9.0) { shot.S1(u, s, t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); metal.shadowPass(st.renderer, scene); st.grade.uniforms.uTime.value = t; st.composer.render(); } else st.renderer.clear();
    }
    else {
      shot[sh.id](u, s, t); ui.hud.style.opacity = '1'; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      if (sh.id === 'S2') drawTimelapse(t, s); if (sh.id === 'S3') drawPath(t, u); if (sh.id === 'S5') drawWindow(t); if (sh.id === 'S6') drawVisor(t, u); if (sh.id === 'S7') drawCountdown(t); if (sh.id === 'S8' || sh.id === 'TT') drawProxima(t, s);
      if (metal.group.visible) metal.shadowPass(st.renderer, scene);
      st.grade.uniforms.uTime.value = t; st.composer.render();
    }
    // the slate
    ui.tag.textContent = TAGS[sh.id] || ''; ui.tag.style.opacity = sh.id === 'S1' || sh.id === 'TT' ? '0' : String(sm(0.6, 1.6, s) * (1 - sm(sh.dur - 1.2, sh.dur - 0.4, s)));
    // black between shots
    const fi = FADES[sh.id][0] ? sm(0, FADES[sh.id][0], s) : 1, fo = FADES[sh.id][1] ? 1 - sm(sh.dur - FADES[sh.id][1], sh.dur, s) : 1;
    let f = fi * fo; if (sh.id === 'S1') f = t < 0.4 ? sm(0, 0.35, t) : fo; if (sh.id === 'TT') f = sm(0, 1.0, s) * (1 - sm(END - 1.3, END, t)); if (sh.id === 'S5' && t > tl.impact - 0.2 && t < tl.impact + 0.2) f = 1;
    ui.fade.style.opacity = String(1 - f);
    if (sh.id !== 'S5' && sh.id !== 'S4' && sh.id !== 'S6' && sh.id !== 'S7') ui.flash.style.opacity = '0';
    // subtitles
    let ci = -1; for (let i = 0; i < subs.length; i++) if (t >= subs[i].t0 && t < subs[i].t1) { ci = i; break; }
    if (ci !== lastSub) { lastSub = ci; if (ci >= 0) { ui.who.textContent = subs[ci].who || ''; ui.who.style.display = subs[ci].who ? '' : 'none'; ui.line.textContent = subs[ci].text; } }
    ui.sub.style.opacity = ci >= 0 ? String(clamp(Math.min((t - subs[ci].t0) / 0.2, (subs[ci].t1 - t) / 0.2), 0, 1)) : '0';
    // the title card
    ui.title.style.opacity = sh.id === 'TT' ? String(sm(0.4, 1.8, s) * (1 - sm(END - 1.3, END, t))) : '0';
  }

  /* ---------- size, set up, play ---------- */
  function resizeHud() {
    W = Math.max(2, root.clientWidth || innerWidth); H = Math.max(2, root.clientHeight || innerHeight); U = Math.max(0.5, Math.min(W / 1280, H / 720)) * (touchy() ? 1.15 : 1);
    S.anchored = false; hudK = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((phone() ? 0.5e6 : 3.0e6) / (W * H))); hud.width = Math.round(W * hudK); hud.height = Math.round(H * hudK);
  }
  function buildSubs(man) {
    const tl = TL(); subs = [];
    (man.lines || []).forEach(l => {
      const t0 = tl.voice[l.id]; if (t0 == null) return;
      if (l.parts && l.parts.length) { l.parts.forEach((p, i) => { const nx = l.parts[i + 1]; subs.push({ id: l.id, t0: t0 + p.t0 - 0.12, t1: Math.min(t0 + p.t1 + 0.28, nx ? t0 + nx.t0 - 0.15 : 1e9), who: tl.who[l.id] || '', text: p.text }); }); }      // one block per sentence, from just before it is spoken
      else subs.push({ id: l.id, t0, t1: t0 + Math.max(1.2, l.dur - 0.12), who: tl.who[l.id] || '', text: l.text });
    });
    subs.sort((a, b) => a.t0 - b.t0);
  }
  /* PERF (v0.9x film): Gfx.stage makes the composer's two ping-pong targets multisampled, so every full-screen pass (mend, depth of field, bloom, lens, grade) writes into an MSAA target and
     pays a resolve (measured 8 to 12 ms of 20 to 30 at 1280x720 on the M4). Only the scene needs MSAA. The scene is drawn into its own multisampled target (no depth resolve) and copied once
     into the plain targets; the passes after it run on single-sample half floats. The copy keeps alpha (the depth-of-field radius lives there). */
  function msaaOnlyForScene(stg, samples) {
    const c = stg.composer, rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples, depthBuffer: true }); rt.resolveDepthBuffer = false;
    const cp = new lib.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor=texture2D(tDiffuse,vUv); }' });
    const pass = { enabled: true, needsSwap: true, clear: false, renderToScreen: false, isPass: true,
      setSize(w, h) { rt.setSize(w, h); },
      render(renderer, writeBuffer) { const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.clear(true, true, true); renderer.render(stg.scene, stg.camera); renderer.autoClear = ac;
        cp.uniforms.tDiffuse.value = rt.texture; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); cp.fsQuad.render(renderer); },
      dispose() { rt.dispose(); cp.dispose(); } };
    pass.rt = rt; c.renderTarget1.samples = 0; c.renderTarget2.samples = 0; c.renderTarget1.dispose(); c.renderTarget2.dispose();
    c.passes[0] = pass; c.setSize(stg.w, stg.h);
  }
  let setupP = null;
  function setup(rootEl) {
    root = rootEl;
    return setupOnce().then(() => { root.hidden = false; root.classList.add('on'); st.size(); resizeHud(); });      // again on a replay: the film hid the root when it ended
  }
  function setupOnce() {
    if (setupP) return setupP;
    setupP = needs().then(() => Promise.all([Gfx.ready(), fonts()])).then(() => Promise.all([Gfx.loadEarthTextures(BASE), fetch(BASE + 'intro/voice/manifest.json').then(r => r.json()).catch(() => ({ lines: [] }))])).then(res => {
      tex = res[0]; lib = Gfx.lib; T = lib.T; voiceInfo = res[1];
      const tl = TL(); END = tl.END; SHOTS.length = 0; SHOT_IDS.forEach(id => SHOTS.push({ id, t0: tl.shots[id][0], dur: tl.shots[id][1] - tl.shots[id][0] }));
      furniture(); buildSubs(voiceInfo);
      root.hidden = false; root.classList.add('on');
      if (!st) {
        const canvas = root.querySelector('canvas:not(.fx-hud)');
        st = Gfx.stage(canvas, { bloom: 0.32, radius: 0.55, thresh: 1.05, exposure: 1.0, fov: 30, pixels: 3.0e6, samples: phone() ? 2 : 4 });
        msaaOnlyForScene(st, phone() ? 2 : 4);
        st.renderer.shadowMap.enabled = !phone(); st.renderer.shadowMap.type = T.PCFSoftShadowMap; st.camera.near = 0.05; st.camera.far = 8000;
      }
      resizeHud(); if (!built) { build(); TL().glints = findGlints().slice(0, 2).concat(TL().glints).slice(0, 2); window.IntroFilm.glints = TL().glints; }
      st.size(); resizeHud(); muteIcon();
    });
    setupP.catch(() => { setupP = null; });
    return setupP;
  }
  window.addEventListener('resize', () => { if (hud && root && !root.hidden) { resizeHud(); } });

  /* PERF: the first frame of each shot compiled its shaders on the spot (48 to 175 ms stalls at 11, 26.5, 47.5, 62 and 88 s, measured). While the sound gate is up nobody is watching the picture: one frame of each shot
     is drawn behind it, a few hundred ms apart, so that every program is compiled before the film starts. It stops the moment the film starts; the picture is a pure function of t, so nothing is left behind. */
  function warmUp() {
    /* v2: the first version drew 12 frames and still left 117 to 183 ms stalls at 8.5, 47.6, 62.2, 70 and 88.1 s (measured in real time, real Chrome): a program is also built when a light, a shadow flag, fog or a render target
       changes inside a shot, not only at its first frame. Now a sweep: the first frame of every shot first (these are the ones nobody can hide), then every 1.5 s of the film in two offsets, one frame per tick so the gate stays alive. */
    const ts = [], seen = {}, add = t => { const k = Math.round(t * 20); if (!seen[k] && t < END) { seen[k] = 1; ts.push(+t.toFixed(2)); } };
    SHOT_IDS.forEach(id => { const sh = TL().shots[id]; if (sh) { add(sh[0] + 0.12); add(sh[0] + 0.9); } });
    [8.5, 9.05, 9.3, 9.8, 11.3, 27, 38, 42.4, 47.6, 48, 56, 62.2, 63, 70, 71.5, 80.5, 88.1, 89, 97].forEach(add);
    for (let t = 0.4; t < END; t += 3) add(t); for (let t = 1.9; t < END; t += 3) add(t); for (let t = 1.15; t < END; t += 1.5) add(t);
    ts.push(0); let i = 0; warmN = ts.length;
    return new Promise(done => {
      const step = () => { if (filmLive) { done(); return; } try { at(ts[i++]); } catch (e) { /* the film itself will report it */ } warmI = i; if (i < ts.length) setTimeout(step, 4); else done(); };
      setTimeout(step, 120);
    });
  }
  /* v1.02: ONE card before the film. The hub's first card now carries the sound choice, so the film is built and warmed up behind it while the player reads it (prepare),
     and play({ mode }) starts at once, with no second gate. Without a mode (the hub's 'Watch intro' button) the film still asks, on its own card. */
  let warmP = null, warmI = 0, warmN = 1, filmLive = false;
  const warm = () => warmP || (warmP = warmUp());
  function prepare(rootEl) { return setup(rootEl).then(() => warm()); }
  function release() { if (filmLive || !root) return; root.classList.remove('on'); root.hidden = true; }
  function play(rootEl, opts) {
    opts = opts || {}; let over = false, raf = 0, T0 = 0, lastNow = 0, hiddenAt = 0, score = null, started = false, gateDone = false, scoreFrom = 0, lastDrift = 0, miss = 0, calm = 0, scale = 1, basePr = 0;
    const cleanups = [];
    const finish = skipped => {
      if (over) return; over = true; filmLive = false; cancelAnimationFrame(raf); if (score) { score.stop(0.35); score = null; }
      cleanups.forEach(f => f()); if (ui.gate) ui.gate.hidden = true; if (root) { root.classList.remove('on'); root.hidden = true; } if (opts.done) opts.done(!!skipped);
    };
    const on = (tgt, ev, fn, o) => { tgt.addEventListener(ev, fn, o); cleanups.push(() => tgt.removeEventListener(ev, fn, o)); };
    function startScore(from) {
      if (score) { score.stop(0.12); score = null; }
      const A = window.ProxAudio; if (!A || !A.running || !A.g) return;
      try { A.theme(null); } catch (e) { /* none */ }
      const handle = window.IntroScore.start(A.g, from); score = handle; scoreFrom = from;
    }
    function begin(mode) {
      if (over || started) return; started = true; filmLive = true; ui.gate.hidden = true; const A = window.ProxAudio; if (opts.onstart) { try { opts.onstart(); } catch (e) { /* none */ } }
      const go = seek => { T0 = performance.now() - (seek || 0) * 1000; lastNow = performance.now(); raf = requestAnimationFrame(tick); };
      if (mode !== 'sound' || !A || !A.supported) { try { if (A && A.on && mode !== 'sound' && !A.running) { /* silent */ } } catch (e) { /* none */ } muteIcon(); go(opts.seek || 0); return; }
      go(opts.seek || 0);                              // the picture starts at once; the sound joins as soon as it has decoded (a few tenths of a second)
      A.setMuted(false);
      A.loadVoices(BASE + 'intro/voice/', A.ctx).then(c => { window.IntroScore.setVoices(c); }).catch(e => { console.warn('voices', e); }).then(() => { if (!over) { muteIcon(); startScore(clamp((performance.now() - T0) / 1000, 0, END - 0.5)); } });
    }
    function askGate() {
      const A = window.ProxAudio; ui.gate.hidden = false; ui.wait.textContent = ''; const btns = [...ui.gate.querySelectorAll('button')];
      const pick = m => { if (gateDone) return; gateDone = true; if (m === 'sound') { ui.wait.textContent = 'Starting sound'; A.unlock().then(ok => { if (!ok) ui.wait.textContent = ''; begin(ok ? 'sound' : 'silent'); }); } else { if (A) A.setMuted(true); begin('silent'); } };
      btns.forEach(b => { b.onclick = e => { e.stopPropagation(); pick(b.dataset.m); }; });
      const key = e => { if (gateDone) return; if (e.repeat) { e.preventDefault(); return; } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.m === 'silent') pick('silent'); else pick('sound'); } else if (e.key === 's' || e.key === 'S' || e.key === 'n' || e.key === 'N') { e.preventDefault(); e.stopPropagation(); pick('silent'); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); gateDone = true; finish(true); } else if (e.key === 'Tab') { /* keep focus in the gate */ } else if (!['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Unidentified'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); pick('sound'); } };      // the boot card says 'press any key': any other key is a yes to sound too (a key is a gesture, so the sound may start)
      on(window, 'keydown', key, true); setTimeout(() => { const g = ui.gate.querySelector(A && !A.muted ? '.go' : '[data-m=silent]'); if (g) g.focus(); }, 30);
    }
    const tick = () => {
      if (over) return; const now = performance.now();
      if (document.hidden || (window.Mobile && window.Mobile.blocked)) { T0 += now - lastNow; lastNow = now; raf = requestAnimationFrame(tick); return; }
      const dt = now - lastNow; lastNow = now; const t = (now - T0) / 1000; if (t >= END) { finish(false); return; }
      at(t);
      if (dt < 250) {                                   // adaptive quality: a frame later than 20 ms is a miss; 8 misses in the last 40 frames lowers the pixel ratio by 12 %, 6 s without a miss raises it again (at most back to the start)
        miss = (miss * 39 + (dt > 20 ? 40 : 0)) / 40; if (miss > 8 && scale > 0.5) { scale *= 0.88; applyScale(scale); miss = 0; calm = 0; } else if (dt <= 20) { if (++calm > 360 && scale < 1) { scale = Math.min(1, scale * 1.1); applyScale(scale); calm = 0; } } else calm = 0; }
      if (score && now - lastDrift > 2000) { lastDrift = now; const d = score.t - t; if (Math.abs(d) > 0.3 && window.ProxAudio.running) startScore(t); }                       // the sound lags or leads the picture: seek it back into line
      raf = requestAnimationFrame(tick);
    };
    function applyScale(k) { if (!basePr) basePr = st.renderer.getPixelRatio() / (scale === k ? 1 : 1); const pr = Math.max(0.5, Math.min(basePr, basePr * k)); st.renderer.setPixelRatio(pr); st.renderer.setSize(W, H, false); st.composer.setPixelRatio(pr); st.composer.setSize(W, H); st.bloom.setSize(Math.round(W * pr / 3), Math.round(H * pr / 3)); }
    setup(rootEl).then(() => {
      if (over) return;
      const skipKey = e => { if (!started || over) return; if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; if (e.key === 'm' || e.key === 'M') { e.preventDefault(); e.stopPropagation(); toggleMute(); return; } e.preventDefault(); e.stopPropagation(); finish(true); };
      on(window, 'keydown', skipKey, true);
      on(rootEl, 'pointerdown', e => { if (!started || over) return; if (e.target.closest && e.target.closest('.fx-mute')) return; finish(true); });
      on(document, 'visibilitychange', () => { if (document.hidden) hiddenAt = performance.now(); else if (hiddenAt) { T0 += performance.now() - hiddenAt; hiddenAt = 0; lastNow = performance.now(); } });
      on(window, 'proxima-sound', muteIcon);
      ui.mute.onclick = e => { e.stopPropagation(); toggleMute(); };
      function toggleMute() { const A = window.ProxAudio; if (!A) return; if (!A.running) { A.setMuted(false); A.unlock().then(ok => { if (ok && !over) { A.loadVoices(BASE + 'intro/voice/', A.ctx).then(c => window.IntroScore.setVoices(c)).catch(() => 0).then(() => { if (!over) { startScore(clamp((performance.now() - T0) / 1000, 0, END - 0.5)); muteIcon(); } }); } }); return; } A.toggle(); muteIcon(); }
      const q = new URLSearchParams(location.search);
      if (q.has('nogate')) begin('silent');
      else if (opts.mode) {      // the hub's first card already asked: picture first (every shader compiled), then the sound that card unlocked
        at(0); const A = window.ProxAudio;
        warm().then(() => (opts.mode === 'sound' && opts.unlock ? opts.unlock : Promise.resolve(false)).catch(() => false)).then(ok => {
          if (over) return; gateDone = true;
          if (opts.mode !== 'sound' && A) A.setMuted(true);
          begin(opts.mode === 'sound' && ok ? 'sound' : 'silent');
        });
      }
      else { at(0); askGate(); warm(); }
    }).catch(e => { console.error(e); if (root) root.hidden = true; if (opts.done) opts.done(true); });
    return { skip: () => finish(true) };
  }

  window.Intro = { play, prepare, release, get progress() { return warmP ? Math.min(1, warmI / warmN) : 0; } };
  window.IntroFilm = { at, setup, get END() { return END; }, SHOTS, shot, get dbg() { return { S, scene, cam, st, E, ark, metal, T, lensPass }; }, glints: [] };
})();
