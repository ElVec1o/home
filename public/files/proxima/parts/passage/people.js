/* PROXIMA II: Passage. The people: Rocketbox characters (assets/people, see assets/LICENSES.md) loaded, dressed and posed here,
   moved by gait.js (planted feet, 2-bone IK, authored curves; the files carry no usable clips).
   Adapted from ref/assets.js and ref/people3d.js; the loader asks for only the figures this part uses, a few at a time. Pictures only. */
(function (root) {
  'use strict';
  let T = null, clone = null, FBX = null;
  const src = {}, tex = {};
  let BASE = '../../assets/people/';
  const SMALL = 'people512/';          // MODEL: pre-sized 512 px pictures of the background people (this part's own folder)
  const NO_OPACITY = 'm11 m12 m13 m14 m15 m16 m17 m18 m19 m20 m21 mb4 cf1 cf2 cm1 cm2'.split(' ');
  const DETAILED = ['f01', 'f03', 'f05', 'f07', 'm01', 'm03', 'm05', 'm07'];

  async function init(lib) {
    T = lib.T; PassageGait.setup(T);
    const [f, s] = await Promise.all([import('three/addons/loaders/FBXLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
    FBX = f.FBXLoader; clone = s.clone; return true;
  }
  const texture = (url, colour, small) => small ? new Promise((ok) => {            // background people: a 512 px canvas texture, no mip chain wasted on a 2k picture
    const im = new Image(); im.onload = () => { const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(im.width * k)); c.height = Math.max(2, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const t = new T.CanvasTexture(c); if (colour) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 2; ok(t); }; im.onerror = () => ok(null); im.src = url;
  }) : new Promise((ok) => new T.TextureLoader().load(url, (t) => { if (colour) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, () => ok(null)));
  const retry = async (fn, n) => { for (let i = 0; i <= (n == null ? 3 : n); i++) { try { const r = await fn(); if (r) return r; } catch (e) { /* again */ } await new Promise((r) => setTimeout(r, 200 + Math.random() * 300)); } return null; };
  let turn = Promise.resolve();
  async function loadOne(id, o) {
    if (src[id]) return src[id]; o = o || {};
    const names = ['head', 'body'].concat(DETAILED.includes(id) && !o.plain ? ['head_n', 'body_n'] : []).concat(NO_OPACITY.includes(id) ? [] : ['opacity']);
    /* round 14 (download): a background person's pictures are drawn down to 512 px anyway, so the page asks first for the 512 px copies in people512/ (tools/mk_people512.sh: 3.3 MB for the 17 figures instead of 8.6 MB); a copy that is missing falls back to the full file */
    const pic = (n) => { const full = BASE + id + '_' + n + (n === 'opacity' ? '.png' : '.jpg'), col = !n.endsWith('_n'); if (!o.small || n.endsWith('_n')) return retry(() => texture(full, col, !!o.small));
      return texture(SMALL + id + '_' + n + (n === 'opacity' ? '.webp' : '.jpg'), col, true).then((t) => t || retry(() => texture(full, col, true))); };
    const pics = Promise.all(names.map(pic));
    const bytes = await retry(() => fetch(BASE + id + '.fbx').then((r) => r.ok ? r.arrayBuffer() : null));
    const got = await pics; if (!bytes) return null;
    const model = await (turn = turn.catch(() => {}).then(() => {
      const mgr = new T.LoadingManager(); mgr.setURLModifier((u) => /\.(tga|png|jpe?g|bmp|tif)$/i.test(u) && !u.startsWith('data:') ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : u); mgr.addHandler(/\.tga$/i, new T.TextureLoader(mgr));
      try { return new FBX(mgr).parse(bytes, BASE); } catch (e) { console.warn('character unreadable', id, e); return null; }
    }));
    if (!model) return null;
    const rm = []; model.traverse((o) => { if (o.isLight || o.isCamera) rm.push(o); o.name = o.name.replace(/^Bip02/, 'Bip01'); }); rm.forEach((o) => o.removeFromParent());
    const maps = {}; names.forEach((n, i) => { maps[n] = got[i]; });
    if (!maps.head || !maps.body) return null;
    return src[id] = { model, maps };
  }
  /* load a set, a few at a time; progress(n, total) */
  async function loadMany(ids, progress) {
    ids = [...new Set(ids)]; let next = 0, done = 0;
    await Promise.all(Array.from({ length: 3 }, async () => { while (next < ids.length) { await loadOne(ids[next++]); progress && progress(++done, ids.length); } }));
    return Object.keys(src);
  }

  /* ---------- dressing and posing (from ref/people3d.js) ---------- */
  function markCloth(s) {
    if (s.marked) return; s.marked = true; s.model.updateMatrixWorld(true);
    const v = new T.Vector3(), tall = new T.Box3().setFromObject(s.model).max.y, k = tall < 155 ? tall / 178 : 1;
    s.model.traverse((o) => {
      if (!o.isMesh) return; const p = o.geometry.attributes.position, mark = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).divideScalar(k); mark[i] = v.y > 91 && v.y < 153 ? 1 :   /* v0.5: the arms too (they stand out in the rest T-pose at |x| > 59: sleeves kept the file's own colour next to a dyed vest); bare skin is left alone by the shader's skin test */ v.y > 13 && v.y <= 91 && Math.abs(v.x) < 32 ? 2 : 0; }
      o.geometry.setAttribute('aTint', new T.BufferAttribute(mark, 1));
    });
  }
  const dye = (shirt, legs) => (sh) => {
    sh.uniforms.uShirt = { value: shirt || new T.Color(1, 1, 1) }; sh.uniforms.uLegs = { value: legs || new T.Color(1, 1, 1) }; sh.uniforms.uOn = { value: new T.Vector2(shirt ? 0.88 : 0, legs ? 0.6 : 0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint; varying float vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint=aTint;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint; uniform vec3 uShirt, uLegs; uniform vec2 uOn;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 s=pow(diffuseColor.rgb,vec3(0.4545));
  float skin=smoothstep(0.0,0.04,s.r-s.g)*smoothstep(0.0,0.03,s.g-s.b)*smoothstep(0.1,0.17,s.r-s.b)*smoothstep(0.34,0.45,s.r)*(1.0-smoothstep(0.5,0.62,(s.r-s.b)/max(s.r,0.01)));
  skin*=1.0-smoothstep(0.0,0.035,(s.g-s.b)-(s.r-s.g))*smoothstep(0.48,0.56,s.r);
  float lum=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));
  float top=step(0.5,vTint)*step(vTint,1.5), low=step(1.5,vTint);
  vec3 dye=mix(uLegs,uShirt,top)*clamp(pow(lum,0.45)*1.18,0.22,0.95);
  diffuseColor.rgb=mix(diffuseColor.rgb,dye,(top*uOn.x+low*uOn.y)*(1.0-skin)); }`);
  };
  const POSES = PassageGait.POSES;

  /* make a person. o: {id (avatar), shirt '#hex', legs '#hex', scale, hood:true, pose} */
  function make(o) {
    o = o || {}; const id = o.id && src[o.id] ? o.id : Object.keys(src)[0]; if (!id) return null;
    const s = src[id]; markCloth(s);
    const model = clone(s.model); model.scale.setScalar(0.01);
    const group = new T.Group(), inner = new T.Group(); group.add(inner); inner.add(model);
    const shirt = o.shirt ? new T.Color(o.shirt) : null, legs = o.legs ? new T.Color(o.legs) : null;
    const bm = new T.MeshStandardMaterial({ map: s.maps.body, normalMap: s.maps.body_n || null, roughness: 0.82 }); bm.onBeforeCompile = dye(shirt, legs); bm.customProgramCacheKey = () => 'dyed';
    const made = { head: new T.MeshPhysicalMaterial({ map: s.maps.head, normalMap: s.maps.head_n || null, roughness: 0.58, sheen: 0.25, sheenColor: new T.Color('#b8604a') }), body: bm, opacity: new T.MeshStandardMaterial({ map: s.maps.opacity || null, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.6 }) };
    model.traverse((n) => { if (!n.isMesh) return; const pick = (m) => /head/i.test(m.name) ? made.head : /opacity/i.test(m.name) ? made.opacity : made.body; n.material = Array.isArray(n.material) ? n.material.map(pick) : pick(n.material); n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; });
    const B = (n) => model.getObjectByName('Bip01_' + n);
    const person = { id, group, inner, model, B, mats: made, hood: null, t: Math.random() * 10, base: o.pose || 'stand', speed: 0, lids: [] };
    if (o.hood) {                       // a dark cowl over the head: the saboteur is never seen face on
      const head = B('Head'); model.updateMatrixWorld(true);
      if (head) { const hm = new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95 }); const c = new T.Mesh(new T.SphereGeometry(0.135, 20, 14), hm); c.scale.set(1, 1.18, 1.14); const hp = head.getWorldPosition(new T.Vector3()); const local = model.worldToLocal(hp.clone()); c.position.copy(local).add(new T.Vector3(0, 8, -2)); c.scale.multiplyScalar(100); head.attach(c); c.position.set(0, 8, -2); c.scale.set(100 * 1, 100 * 1.18, 100 * 1.14); c.castShadow = true; person.hood = c; }
    }
    if (o.eyes) {                       // v0.9y: the Presence reads in the dark as a black shape with two cold points where the eyes are (a lamp finds them before it finds anything else)
      const head = B('Head'); if (head) { const em = new T.MeshBasicMaterial({ color: new T.Color(o.eyes === 'red' ? 2.4 : 1.6, o.eyes === 'red' ? 0.25 : 2.0, o.eyes === 'red' ? 0.2 : 2.4), toneMapped: false, fog: false });
        for (const sx of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(1.25, 8, 6), em); head.add(e); e.position.set(sx * 3.4, o.hood ? 9.5 : 8, o.hood ? 13.4 : 10); e.scale.set(1.4, 0.7, 0.5); } person.eyes = true; }
    }
    if (o.dark) { const m = person.mats; m.body.color.setScalar(o.dark); m.head.color.setScalar(Math.min(1, o.dark * 3)); m.opacity.color.setScalar(o.dark); }
    PassageGait.attach(person);
    for (const nm of ['LEyeBlinkTop', 'REyeBlinkTop']) { const bone = B(nm); if (bone) { const q = bone.parent.getWorldQuaternion(new T.Quaternion()).invert(), sc = bone.parent.getWorldScale(new T.Vector3()); person.lids.push({ bone, open: bone.position.clone(), shut: bone.position.clone().add(new T.Vector3(0, -0.0095, 0).applyQuaternion(q).divide(sc)) }); } }
    if (o.scale) group.scale.setScalar(o.scale);
    return person;
  }
  /* per frame: blink, then the locomotion rig (gait.js) reads the group's position and yaw and poses the skeleton. speed is a hint only: the real motion is measured from the group.
     opts: pose / to / k (held poses, old names), extra (old pose keys), idle {seed, look} (a crew member at rest), freeze. */
  function tick(person, dt, speed, opts) {
    opts = opts || {}; person.t += dt;
    const blink = (person.t + person.id.length) % 4.3 < 0.12; for (const l of person.lids) l.bone.position.copy(blink ? l.shut : l.open);
    PassageGait.tick(person, dt, speed, opts);
  }
  /* v0.9x: fade a whole figure (the Presence flickers between hops). alpha 1 restores the normal opaque look. */
  function setAlpha(person, a) {
    if (person.alpha === a) return; person.alpha = a; const m = person.mats; if (!m) return; const tr = a < 0.999;
    for (const k of ['head', 'body', 'opacity']) { const mt = m[k]; if (!mt) continue; mt.transparent = tr; mt.opacity = a; mt.depthWrite = !tr; }
    person.model.visible = a > 0.01;
  }
  const have = () => Object.keys(src);
  root.PassagePeople = { setBase(b) { BASE = b; }, setAlpha, init, loadOne, loadMany, make, tick, POSES, have, get ready() { return !!clone; }, ids: () => Object.keys(src) };
})(window);
