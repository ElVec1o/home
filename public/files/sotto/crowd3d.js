/* The people in the refuge, played by the downloaded characters. Each pose is worked out once per model
 * and then only copied onto the figures, so forty-six of them cost little. Pictures only. */
(function () {
  'use strict';
  const SIZE = 0.9;                                    // the rooms were drawn for people a little shorter
  const POSED = ['Spine', 'Spine1', 'Head', 'L_UpperArm', 'L_Forearm', 'R_UpperArm', 'R_Forearm', 'L_Thigh', 'L_Calf', 'R_Thigh', 'R_Calf'];
  let T, C, scene, lit, figures = [], models = {};

  function setup(lib, sc, litFn) { T = lib.T; C = window.Chars3D; scene = sc; lit = litFn; }
  const ready = () => !!(scene && window.Assets && window.Assets.clone && Object.keys(window.Assets.people).length);

  /* the file splits each body into many pieces; join those that share a picture, to draw each person in three goes */
  function joined(geo) {
    const out = new T.BufferGeometry(), groups = geo.groups.slice().sort((a, b) => a.materialIndex - b.materialIndex);
    const count = groups.reduce((n, g) => n + g.count, 0);
    for (const [name, a] of Object.entries(geo.attributes)) {
      const data = new a.array.constructor(count * a.itemSize);
      let at = 0;
      for (const g of groups) { data.set(a.array.subarray(g.start * a.itemSize, (g.start + g.count) * a.itemSize), at); at += g.count * a.itemSize; }
      out.setAttribute(name, new T.BufferAttribute(data, a.itemSize, a.normalized));
    }
    let start = 0;
    for (const g of groups) {
      const last = out.groups[out.groups.length - 1];
      if (last && last.materialIndex === g.materialIndex) last.count += g.count; else out.addGroup(start, g.count, g.materialIndex);
      start += g.count;
    }
    return out;
  }

  /* per model: a stand-in used to work out poses, and the joined geometry */
  function model(id) {
    if (models[id]) return models[id];
    const src = window.Assets.people[id];
    C.dress.markCloth(src);
    const dummy = window.Assets.clone(src.model);
    dummy.scale.setScalar(0.01);
    const bones = {}, rest = [];
    dummy.traverse(o => { if (o.isBone) { bones[o.name] = o; rest.push([o, o.quaternion.clone()]); } });
    let geo = null;
    src.model.traverse(o => { if (o.isMesh && !geo) geo = o.geometry.groups.length > 1 && !o.geometry.index ? joined(o.geometry) : o.geometry; });
    // the way the hands hang: fingers a little curled
    C.dress.pose(dummy, {});
    const fingers = Object.keys(bones).filter(n => /_Finger/.test(n)).map(n => [n, bones[n].quaternion.clone()]);
    return (models[id] = { src, dummy, bones, rest, geo, fingers, poses: {} });
  }
  const KEYS = ['chest', 'head', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'armZ'];
  function posed(m, Q) {
    let key = '';
    const v = {};
    for (const k of KEYS) { const q = Math.round((Q[k] || 0) / 0.09); v[k] = q * 0.09; key += q + ','; }
    if (m.poses[key]) return m.poses[key];
    for (const [bone, q] of m.rest) bone.quaternion.copy(q);
    C.dress.pose(m.dummy, { chest: v.chest, head: v.head, legL: v.legL, legR: v.legR, kneeL: v.kneeL, kneeR: v.kneeR, armL: v.armL, armR: v.armR, elbowL: v.elbowL, elbowR: v.elbowR, armLz: -0.12, armRz: v.armZ + 0.03 });
    return (m.poses[key] = POSED.map(n => m.bones['Bip01_' + n] ? m.bones['Bip01_' + n].quaternion.clone() : null));
  }

  function materials(src, shirt, legs, shade) {
    const make = (o, patch) => {
      const m = new T.MeshStandardMaterial(o);
      lit(m);
      if (patch) { const room = m.onBeforeCompile; m.onBeforeCompile = sh => { patch(sh); room(sh); }; m.customProgramCacheKey = () => 'dyedRoom'; }
      else m.customProgramCacheKey = () => 'room' + (o.alphaTest ? 'Cut' : '');
      return m;
    };
    return {
      head: make({ map: src.maps.head, color: shade || '#ffffff', roughness: 0.62 }),
      body: make({ map: src.maps.body, roughness: 0.8 }, C.dress.dye(shirt, legs)),
      opacity: make({ map: src.maps.opacity || null, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.65 })
    };
  }

  function drop(i) {
    const f = figures[i];
    if (!f) return;
    scene.remove(f.root);
    f.root.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
    for (const m of Object.values(f.mats)) m.dispose();
    figures[i] = null;
  }
  /* one figure per agent; looks come from the same list the portraits use */
  function assign(i, look, shirt, legs) {
    if (window.Assets.waiting(look.avatar)) return drop(i);        // keep the drawn figure until their own model is here
    const id = C.dress.avatarFor(look), sig = [id, shirt, legs, look.shade].join('|');
    if (figures[i] && figures[i].sig === sig) return;
    drop(i);
    const m = model(id), body = window.Assets.clone(m.src.model), root = new T.Group();
    body.scale.setScalar(0.01); root.add(body);
    const mats = materials(m.src, new T.Color(shirt), new T.Color(legs), look.shade);
    const bones = {};
    body.traverse(o => {
      if (o.isBone) bones[o.name] = o;
      if (!o.isMesh) return;
      const pick = x => /head/i.test(x.name) ? mats.head : /opacity/i.test(x.name) ? mats.opacity : mats.body;
      o.material = Array.isArray(o.material) ? o.material.map(pick) : pick(o.material);
      o.geometry = m.geo; o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    });
    for (const [n, q] of m.fingers) if (bones[n]) bones[n].quaternion.copy(q);
    root.matrixAutoUpdate = false;
    scene.add(root);
    figures[i] = { sig, id, root, m, mats, joints: POSED.map(n => bones['Bip01_' + n] || null), last: null };
  }

  const tmp = {};
  /* place and pose: `at` is the figure's frame, `sink` lowers it for sitting */
  function set(i, at, Q, sink) {
    const f = figures[i];
    if (!f) return false;
    const p = posed(f.m, Q);
    if (p !== f.last) { f.last = p; f.joints.forEach((bone, k) => { if (bone && p[k]) bone.quaternion.copy(p[k]); }); }
    tmp.t = tmp.t || new T.Matrix4(); tmp.s = tmp.s || new T.Matrix4();
    const k = f.id[0] === 'c' ? SIZE / 0.72 : SIZE;                              // a child model is already small
    f.root.matrix.copy(at).multiply(tmp.t.makeTranslation(0, -(sink || 0), 0)).multiply(tmp.s.makeScale(k, k, k));
    f.root.matrixWorldNeedsUpdate = true;
    f.root.visible = true;
    return true;
  }
  const hide = i => { if (figures[i]) figures[i].root.visible = false; };

  window.Crowd = { setup, ready, assign, set, hide, get figures() { return figures; } };
})();
