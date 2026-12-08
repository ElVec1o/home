/* Close-up people from the downloaded Rocketbox characters (assets/LICENSES.md): cast, dressed and posed here.
 * If they could not be loaded, the figures drawn by code (human3d.js) are used instead. Pictures only. */
(function () {
  'use strict';
  const C = window.Chars3D, drawn = C.person, drawnAlive = C.alive;
  let T;
  C.setups.push(lib => { T = lib.T; });

  const hash = s => String(s).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 10007, 7);

  /* who is played by which model; others are picked from their looks */
  const CAST = {};
  function avatarFor(look) {
    const have = Object.keys(window.Assets.people);
    if (look.avatar && window.Assets.people[look.avatar]) return look.avatar;
    const woman = !look.beard && !look.stubble && ['long', 'bun', 'braids', 'scarf'].includes(look.style);
    const pool = have.filter(id => (id[0] === 'f') === woman);
    const list = pool.length ? pool : have;
    return list[hash(look.skin + look.hair + look.style) % list.length];
  }

  /* mark which parts of the body texture are shirt (1) or trousers (2), once per model */
  function markCloth(src) {
    if (src.marked) return;
    src.marked = true;
    src.model.updateMatrixWorld(true);
    const v = new T.Vector3(), tall = new T.Box3().setFromObject(src.model).max.y, k = tall < 155 ? tall / 178 : 1;   // children: lines drawn lower
    src.model.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position, mark = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).divideScalar(k);
        mark[i] = v.y > 91 && v.y < 153 && Math.abs(v.x) < 59 ? 1 : v.y > 13 && v.y <= 91 && Math.abs(v.x) < 32 ? 2 : 0;
      }
      o.geometry.setAttribute('aTint', new T.BufferAttribute(mark, 1));
    });
  }
  const dye = (shirt, legs) => sh => {
    sh.uniforms.uShirt = { value: shirt || new T.Color(1, 1, 1) }; sh.uniforms.uLegs = { value: legs || new T.Color(1, 1, 1) };
    sh.uniforms.uOn = { value: new T.Vector2(shirt ? 0.88 : 0, legs ? 0.6 : 0) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint; varying float vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint=aTint;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint; uniform vec3 uShirt, uLegs; uniform vec2 uOn;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 s=pow(diffuseColor.rgb,vec3(0.4545));
  float skin=smoothstep(0.0,0.04,s.r-s.g)*smoothstep(0.0,0.03,s.g-s.b)*smoothstep(0.1,0.17,s.r-s.b)*smoothstep(0.34,0.45,s.r)*(1.0-smoothstep(0.5,0.62,(s.r-s.b)/max(s.r,0.01)));
  // khaki is skin-coloured but yellower than red, and lighter than the dark skins that share its hue: it is cloth, so it takes
  // the dye (khaki trousers and shirts were left their own tan, a patch on the back of a technician)
  skin*=1.0-smoothstep(0.0,0.035,(s.g-s.b)-(s.r-s.g))*smoothstep(0.48,0.56,s.r);
  float lum=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));
  float top=step(0.5,vTint)*step(vTint,1.5), low=step(1.5,vTint);
  vec3 dye=mix(uLegs,uShirt,top)*clamp(pow(lum,0.45)*1.35,0.25,1.15);
  diffuseColor.rgb=mix(diffuseColor.rgb,dye,(top*uOn.x+low*uOn.y)*(1.0-skin)); }`);
  };
  function bodyMat(maps, shirt, legs) {
    const m = new T.MeshStandardMaterial({ map: maps.body, normalMap: maps.body_n || null, roughness: 0.82 });
    m.onBeforeCompile = dye(shirt, legs);
    m.customProgramCacheKey = () => 'dyed';
    return m;
  }

  /* turn a bone so that it points the way we want, whatever axes the model was built with */
  function aim(bone, child, dir) {
    if (!bone || !child) return;
    bone.updateWorldMatrix(true, true);
    const a = bone.getWorldPosition(new T.Vector3()), b = child.getWorldPosition(new T.Vector3());
    const turn = new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(), dir.normalize());
    const world = bone.getWorldQuaternion(new T.Quaternion()), parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(world));
    bone.updateWorldMatrix(false, true);
  }
  /* turn a bone about the character's own axes */
  function twist(bone, x, y, z) {
    if (!bone) return;
    bone.updateWorldMatrix(true, true);
    const turn = new T.Quaternion().setFromEuler(new T.Euler(x || 0, y || 0, z || 0));
    const world = bone.getWorldQuaternion(new T.Quaternion()), parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(world));
    bone.updateWorldMatrix(false, true);
  }
  /* turn a bone about its own length (the forearm, to lay a palm down or against the body) */
  function roll(bone, child, angle) {
    if (!bone || !child) return;
    bone.updateWorldMatrix(true, true);
    const axis = child.getWorldPosition(new T.Vector3()).sub(bone.getWorldPosition(new T.Vector3())).normalize();
    const turn = new T.Quaternion().setFromAxisAngle(axis, angle);
    const world = bone.getWorldQuaternion(new T.Quaternion()), parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.copy(parent.invert().multiply(turn).multiply(world));
    bone.updateWorldMatrix(false, true);
  }
  const down = (rx, ry, rz, base) => {
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    return base ? base.clone().multiply(q) : q;
  };
  const ray = q => new T.Vector3(0, -1, 0).applyQuaternion(q);

  function pose(model, name) {
    const p = typeof name === 'object' ? name : C.POSES[name] || C.POSES.stand, B = n => model.getObjectByName('Bip01_' + n);
    model.updateMatrixWorld(true);
    if (p.chest) { twist(B('Spine'), p.chest * 0.45); twist(B('Spine1'), p.chest * 0.55); }
    const chest = new T.Quaternion().setFromEuler(new T.Euler(p.chest || 0, 0, 0));
    for (const side of ['L', 'R']) {
      const hand = B(side + '_Hand');
      if (!hand) continue;
      const sx = hand.getWorldPosition(new T.Vector3()).x > 0 ? 1 : -1, k = sx > 0 ? 'R' : 'L';
      // arms at rest hang close to the body, the forearm turned a little in and forward (held out sideways they read as a shop dummy)
      const rz = p['arm' + k + 'z'] !== undefined ? p['arm' + k + 'z'] : sx * 0.045;
      const upper = down(p['arm' + k], 0, rz, chest), lower = down(p['elbow' + k], p['elbow' + k + 'y'], 0, upper);
      aim(B(side + '_UpperArm'), B(side + '_Forearm'), ray(upper));
      aim(B(side + '_Forearm'), hand, ray(lower).add(new T.Vector3(-sx * 0.05, 0, 0.05)));
      if (p['wrist' + k]) roll(B(side + '_Forearm'), hand, p['wrist' + k]);
      // fingers rest a little curled
      for (let f = 0; f < 5; f++) for (const joint of ['', '1', '2']) { const bone = B(`${side}_Finger${f}${joint}`); if (bone) bone.rotateZ(f === 0 ? 0.06 : 0.2); }
      const thigh = down(p['leg' + k], 0, sx * 0.03), shin = down(p['knee' + k], 0, 0, thigh);
      aim(B(side + '_Thigh'), B(side + '_Calf'), ray(thigh));
      aim(B(side + '_Calf'), B(side + '_Foot'), ray(shin));
    }
    if (p.head) twist(B('Head'), p.head);
  }

  const add = (parent, geo, mat, at) => { const m = new T.Mesh(geo, mat); m.position.copy(at); m.castShadow = true; parent.add(m); return m; };

  function real(look, o) {
    const id = avatarFor(look), src = window.Assets.people[id];
    markCloth(src);
    const model = window.Assets.clone(src.model);
    model.scale.setScalar(0.01); model.position.set(0, 0, 0);
    const root = new T.Group(), body = new T.Group();
    root.add(body); body.add(model);
    const shirt = look.cloth ? new T.Color(look.cloth) : null, legs = o.legs ? new T.Color(o.legs) : null;
    const made = {
      head: new T.MeshPhysicalMaterial({ map: src.maps.head, normalMap: src.maps.head_n || null, roughness: 0.58, sheen: 0.25, sheenColor: new T.Color('#b8604a') }),
      body: bodyMat(src.maps, shirt, legs),
      opacity: new T.MeshStandardMaterial({ map: src.maps.opacity || null, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.6 })
    };
    model.traverse(n => {
      if (!n.isMesh) return;
      const pick = m => /head/i.test(m.name) ? made.head : /opacity/i.test(m.name) ? made.opacity : made.body;
      n.material = Array.isArray(n.material) ? n.material.map(pick) : pick(n.material);
      n.castShadow = n.receiveShadow = true; n.frustumCulled = false;
    });
    pose(model, o.pose || 'stand');
    const p = C.POSES[o.pose] || C.POSES.stand;
    if (p.drop) model.position.y -= p.drop + 0.06;
    model.updateMatrixWorld(true);

    const B = n => model.getObjectByName('Bip01_' + n);
    const head = B('Head'), at = n => B(n) ? B(n).getWorldPosition(new T.Vector3()) : null;
    const eyeL = at('LEye'), eyeR = at('REye');
    if (head && eyeL && eyeR && (look.glasses || o.hurt)) {
      const gear = new T.Group(); body.add(gear);
      if (look.glasses) {
        const rim = new T.MeshStandardMaterial({ color: '#1c1712', roughness: 0.3, metalness: 0.8 });
        for (const e of [eyeL, eyeR]) add(gear, new T.TorusGeometry(0.0215, 0.0016, 8, 36), rim, e.clone().add(new T.Vector3(0, 0, 0.025))).scale.y = 0.82;
        add(gear, new T.CylinderGeometry(0.0013, 0.0013, Math.max(0.01, eyeL.distanceTo(eyeR) - 0.04), 8), rim, eyeL.clone().lerp(eyeR, 0.5).add(new T.Vector3(0, 0.006, 0.027))).rotation.z = Math.PI / 2;
        for (const e of [eyeL, eyeR]) { const sx = Math.sign(e.x - (eyeL.x + eyeR.x) / 2); add(gear, new T.BoxGeometry(0.0018, 0.0018, 0.1), rim, e.clone().add(new T.Vector3(sx * 0.028, 0.004, -0.026))).rotation.y = sx * -0.2; }
      }
      if (o.hurt) {
        const mid = eyeL.clone().lerp(eyeR, 0.5);
        const band = add(gear, new T.CylinderGeometry(0.088, 0.088, 0.032, 40, 1, true), new T.MeshStandardMaterial({ color: '#cfc8b6', roughness: 0.95, side: T.DoubleSide }), mid.clone().add(new T.Vector3(0, 0.045, -0.062)));
        band.scale.z = 1.12;
      }
      head.attach(gear);
    }

    /* the head can be turned and nodded from outside, on top of the pose */
    const rest = head ? head.quaternion.clone() : null;
    const frame = head ? head.parent.getWorldQuaternion(new T.Quaternion()) : null, angle = new T.Euler();
    const nod = () => { if (head) head.quaternion.copy(frame.clone().invert().multiply(new T.Quaternion().setFromEuler(angle)).multiply(frame)).multiply(rest); };
    const rotation = {};
    for (const k of ['x', 'y', 'z']) Object.defineProperty(rotation, k, { get: () => angle[k], set: v => { angle[k] = v; nod(); } });
    // the upper lids, moved down to blink
    const lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(n => B(n)).filter(Boolean).map(bone => {
      const q = bone.parent.getWorldQuaternion(new T.Quaternion()).invert(), s = bone.parent.getWorldScale(new T.Vector3());
      return { bone, open: bone.position.clone(), shut: bone.position.clone().add(new T.Vector3(0, -0.0095, 0).applyQuaternion(q).divide(s)) };
    });
    root.userData = { real: true, avatar: id, head: { rotation }, body, lids };
    if (o.child && id[0] !== 'c') root.scale.setScalar(0.7);
    return root;
  }

  C.person = (look, o) => {
    o = o || {};
    if (!window.Assets || !window.Assets.clone || !Object.keys(window.Assets.people).length || look.silhouette || window.Assets.waiting(look.avatar)) return drawn(look, o);
    return real(look, o);
  };
  C.alive = (root, t, n) => {
    const u = root.userData;
    if (!u.real) return drawnAlive(root, t, n);
    const blink = (t + n * 1.37) % 4.3 < 0.12;
    for (const l of u.lids) l.bone.position.copy(blink ? l.shut : l.open);
    u.body.scale.set(1, 1 + Math.sin(t * 1.7 + n) * 0.0014, 1 + Math.sin(t * 1.7 + n) * 0.005);
    u.head.rotation.y = Math.sin(t * 0.43 + n * 2) * 0.07; u.head.rotation.z = Math.sin(t * 0.31 + n) * 0.02;
  };
  C.CAST = CAST;
  C.dress = { markCloth, dye, avatarFor, pose };
})();
