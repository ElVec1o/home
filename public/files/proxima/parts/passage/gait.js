/* PROXIMA II: Passage. Locomotion for the Rocketbox skeleton (v0.6 rewrite; replaces the aim()-per-frame bone posing of people.js).
   Pictures only: reads the figure's group transform (position, yaw), writes bone rotations. Rules never see it.

   Design (why it is not the old one):
   - The skeleton is driven by FORWARD KINEMATICS from captured rest data: every controlled bone gets a world-space delta rotation D, and its local rotation is
     parentWorld^-1 * D * restWorld. No bone is ever "aimed" at a direction from its current state, so nothing accumulates and nothing is quantised or cached (the old
     code re-posed only when a rounded key changed, which stepped the whole body 1/400 rad at a time).
   - FEET ARE PLANTED IN THE WORLD. A planted foot has a world anchor and stays on it; it only leaves when the body has travelled far enough past it (distance, not time),
     swings to a landing spot predicted from the body's velocity, and lands. Stride length comes from speed (L = k (0.47 + 0.6 v)), so the foot on the ground never slides at
     any speed, a start takes the first step when the body has moved, a stop closes the feet, and a body that turns on the spot steps its feet round.
   - The foot rolls: heel strike (toe up), flat, heel rise about the ball, toe-off; the toe bone stays flat on the floor while the foot pitches. The ankle comes from
     the heel or ball pivot, never from a guess.
   - Legs are solved with 2-bone IK (hip to ankle). The pelvis height is the highest the planted legs allow (inverted pendulum with a slightly bent knee), so the bob,
     the dip at contact and the rise at passing come out of the geometry; it rises through a spring and can drop at once, so a leg is never over-stretched.
   - Authored curves, all functions of the step phase (read off the feet): pelvis yaw and shoulder counter-rotation, pelvis roll and lateral shift over the stance foot,
     arm swing against the opposite leg with elbow flex, forward lean with acceleration (start: lean in; stop: settle back), banking in curves from v * omega, a head that
     stays level and looks where the body is going (it leads a turn).
   - Idle: breathing, a slow shift of weight with a relaxed knee, a drifting head. Held poses (the old POSES names) are arm/torso/leg overlays on the same rig;
     seated or lying poses use forward kinematics for the legs.
   Every constant is TUNING unless marked MODEL (a body measurement) or SOURCE. */
(function (root) {
  'use strict';
  let T = null;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const lerpA = (a, b, k) => a + angD(a, b) * k;
  const mj = (u) => { u = clamp(u, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };       // minimum-jerk ease
  const hyp = Math.hypot;

  /* ---------- body data ---------- */
  const KEYS = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'R_Clavicle', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot', 'L_Toe0', 'R_Toe0'];
  let Q = null;                               // scratch objects, made once three is known
  function setup(t) {
    if (T) return; T = t; Q = { a: new T.Quaternion(), b: new T.Quaternion(), c: new T.Quaternion(), d: new T.Quaternion(), v: new T.Vector3(), m: new T.Matrix4(), ex: new T.Vector3(), ey: new T.Vector3(), ez: new T.Vector3() };
  }
  const qx = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a), qy = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a), qz = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), a);
  const qmul = (...qs) => { const r = qs[0].clone(); for (let i = 1; i < qs.length; i++) r.multiply(qs[i]); return r; };
  /* orthonormal frame whose first axis is `a` and whose second lies in the plane of `a` and the hint `h` */
  function frameQ(a, h) {
    const e1 = Q.ex.copy(a).normalize(), e2 = Q.ey.copy(h).addScaledVector(e1, -h.dot(e1)); if (e2.lengthSq() < 1e-8) e2.set(0, 0, 1).addScaledVector(e1, -e1.z); e2.normalize();
    const e3 = Q.ez.crossVectors(e1, e2); Q.m.makeBasis(e1, e2, e3); return new T.Quaternion().setFromRotationMatrix(Q.m);
  }

  /* capture the rest pose of a cloned model (upright, group at the origin, nothing yet posed) */
  function build(model) {
    model.updateMatrixWorld(true);
    const rig = { b: {}, W: {}, root: model.getObjectByName('Bip01') };
    if (!rig.root) return null;
    const grab = (key, o) => {
      const par = o.parent && o.parent !== model ? (o.parent.name === 'Bip01' ? 'Bip01' : o.parent.name.replace(/^Bip01_/, '')) : null;
      rig.b[key] = { o, par, W0: o.getWorldQuaternion(new T.Quaternion()), P0: o.getWorldPosition(new T.Vector3()), q0: o.quaternion.clone(), p0: o.position.clone() };
    };
    grab('Bip01', rig.root);
    for (const k of KEYS) { const o = model.getObjectByName('Bip01_' + k); if (o) grab(k, o); }
    const B = rig.b, need = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Thigh', 'L_Calf', 'L_Foot', 'R_Thigh', 'R_Calf', 'R_Foot', 'L_UpperArm', 'R_UpperArm'];
    for (const k of need) if (!B[k]) return null;
    const P = (k) => B[k].P0;
    rig.hipY = P('Pelvis').y; rig.l1 = P('L_Calf').distanceTo(P('L_Thigh')); rig.l2 = P('L_Foot').distanceTo(P('L_Calf')); rig.ankleY = P('L_Foot').y; rig.Llen = rig.l1 + rig.l2;
    rig.k = rig.Llen / 0.796;                                  // MODEL: leg size relative to the 1.70 m figure the numbers were tuned on (leg 0.796 m hip to ankle)
    rig.toe = B.L_Toe0 ? P('L_Toe0').clone().sub(P('L_Foot')) : new T.Vector3(0.03, -0.099, 0.133);
    rig.ball = Math.max(0.09, rig.toe.z); rig.heel = 0.075 * rig.k;           // MODEL: ankle to ball of foot, and to the back of the heel, m (ground-plane distances)
    rig.hip = { L: P('L_Thigh').clone().sub(P('Bip01')), R: P('R_Thigh').clone().sub(P('Bip01')) };
    rig.restLong = { thigh: P('L_Calf').clone().sub(P('L_Thigh')).normalize(), calf: P('L_Foot').clone().sub(P('L_Calf')).normalize() };
    rig.restFrame = { thigh: frameQ(rig.restLong.thigh, new T.Vector3(0, 0, 1)), calf: frameQ(rig.restLong.calf, new T.Vector3(0, 0, 1)) };
    rig.restFrame.thighI = rig.restFrame.thigh.clone().invert(); rig.restFrame.calfI = rig.restFrame.calf.clone().invert();
    rig.restFrameR = { thigh: frameQ(P('R_Calf').clone().sub(P('R_Thigh')).normalize(), new T.Vector3(0, 0, 1)), calf: frameQ(P('R_Foot').clone().sub(P('R_Calf')).normalize(), new T.Vector3(0, 0, 1)) };
    rig.restFrameR.thighI = rig.restFrameR.thigh.clone().invert(); rig.restFrameR.calfI = rig.restFrameR.calf.clone().invert();
    rig.rl = { L: rig.restLong, R: { thigh: P('R_Calf').clone().sub(P('R_Thigh')).normalize(), calf: P('R_Foot').clone().sub(P('R_Calf')).normalize() } };
    rig.arm = {}; for (const s of ['L', 'R']) { const U = B[s + '_UpperArm'], F = B[s + '_Forearm'], H = B[s + '_Hand']; if (U && F && H) rig.arm[s] = { ua: F.P0.clone().sub(U.P0).normalize(), fa: H.P0.clone().sub(F.P0).normalize() }; }      // the files rest in an A pose (arms 45 degrees out): arms are posed by direction
    return rig;
  }
  /* world-space delta rotation D for a bone: local rotation = parentWorld^-1 * D * restWorld */
  function setD(rig, key, D) {
    const e = rig.b[key]; if (!e) return; const W = rig.W[key] || (rig.W[key] = new T.Quaternion());
    W.copy(D).multiply(e.W0); const pw = e.par ? rig.W[e.par] : null;
    if (pw) e.o.quaternion.copy(pw).invert().multiply(W); else e.o.quaternion.copy(W);
  }

  /* ---------- poses (old names, old numbers; converted once) ---------- */
  const POSES = {
    stand: { elbowL: -0.15, elbowR: -0.15 },
    sit: { legL: -1.5, legR: -1.5, kneeL: 1.55, kneeR: 1.55, armL: -0.35, armR: -0.35, elbowL: -0.9, elbowR: -0.9, drop: 0.4 },
    clasp: { armL: -0.42, elbowL: -1.25, armR: -0.42, elbowR: -1.25, armLz: 0.03, armRz: -0.03 },
    lift: { armL: -0.12, elbowL: -0.2, armR: -0.5, elbowR: -1.35, armRz: 0.12 },
    back: { armL: 0.12, elbowL: -0.35, armR: 0.12, elbowR: -0.35, armLz: -0.04, armRz: 0.04 },
    talk: { armL: -0.1, elbowL: -0.35, armR: -0.2, elbowR: -0.8, armRz: 0.06 },
    raise: { armR: -1.85, elbowR: -1.1, armRz: 0.16, elbowL: -0.3 },
    hold: { armL: -0.2, elbowL: -0.2, armR: -0.75, elbowR: -0.9 },
    brace: { armL: -0.55, elbowL: -1.3, armR: -0.3, elbowR: -1.05, armLz: -0.1, armRz: 0.14, chest: 0.2, head: -0.32, legL: -0.4, legR: 0.18, kneeL: 0.55, kneeR: 0.22, drop: 0.02 },
    slump: { legL: -1.5, legR: -1.45, kneeL: 1.4, kneeR: 1.6, armL: -0.7, armR: -0.7, elbowL: -1.0, elbowR: -1.0, chest: 0.55, head: 0.4, drop: 0.4 },
    lie: { legL: -0.1, legR: -0.1, kneeL: 0.1, kneeR: 0.1, armL: -0.1, armR: -0.1, elbowL: -0.2, elbowR: -0.2 }
  };
  /* old numbers to rig numbers: flex positive forward, abduction positive outward */
  function conv(p) {
    const n = (x) => x || 0, has = (k) => p[k] !== undefined;
    return {
      flexL: -n(p.armL), flexR: -n(p.armR), abdL: has('armLz') ? p.armLz : 0.03, abdR: has('armRz') ? -p.armRz : 0.03, elbL: -n(p.elbowL), elbR: -n(p.elbowR),
      chest: n(p.chest), head: n(p.head), headY: n(p.headY), hipL: -n(p.legL), hipR: -n(p.legR), kneeL: n(p.kneeL), kneeR: n(p.kneeR), drop: n(p.drop),
      full: !!(p.legL || p.legR || p.kneeL || p.kneeR || p.drop), sway: 0
    };
  }
  const KEYSN = ['flexL', 'flexR', 'abdL', 'abdR', 'elbL', 'elbR', 'chest', 'head', 'headY', 'hipL', 'hipR', 'kneeL', 'kneeR', 'drop'];
  const mixN = (a, b, k) => { const o = { full: a.full || b.full }; for (const key of KEYSN) o[key] = lerp(a[key], b[key], k); return o; };
  const CONV = {}; const poseN = (name) => CONV[name] || (CONV[name] = conv(typeof name === 'string' ? POSES[name] || POSES.stand : name));

  /* ---------- tuning ---------- */
  const G0 = {
    STRIDE0: 0.46, STRIDE_V: 0.60,               // TUNING: stride (one full cycle, m) = k (STRIDE0 + STRIDE_V v)
    DUTY_W: 0.58, DUTY_R: 0.40,                  // TUNING: fraction of the cycle a foot is on the ground, walk and run
    RUN_A: 2.2, RUN_B: 3.1,                      // TUNING: speeds (m/s) over which the gait blends from walk to run
    LAT: 0.095, LAT_RUN: 0.075,                  // MODEL: foot offset from the body line (m), walk and run
    CLR0: 0.085, CLR_V: 0.02, CLR_R: 0.14,       // TUNING: swing foot clearance above its ankle height (m)
    CAP_W: 0.972, CAP_R: 0.955, CAP_IDLE: 0.992, // TUNING: highest leg extension used when the pelvis is free (fraction of straight leg): the bent knee
    HS_W: 0.26, HS_R: 0.10,                      // TUNING: heel strike pitch (toe up), rad
    TO_W: 0.62, TO_R: 0.85                       // TUNING: pitch at toe-off (toe down), rad
  };

  /* ---------- state ---------- */
  function attach(person) {
    const rig = build(person.model); if (!rig) { person.rig = null; return; } person.rig = rig;
    const B = (n) => person.model.getObjectByName('Bip01_' + n);
    for (const side of ['L', 'R']) for (let f = 0; f < 5; f++) for (const j of ['', '1', '2']) { const bone = B(side + '_Finger' + f + j); if (bone) bone.rotateZ(f === 0 ? 0.05 : (j === '' ? 0.16 : j === '1' ? 0.26 : 0.18)); }      // relaxed hand: fingers curled a little, thumb in
    person.gait = null;
  }
  const newFoot = (side) => ({ side, st: 'plant', gx: 0, gz: 0, yaw: 0, age: 9, sp: 0.5, th: 0, u: 0, dur: 0.4, sx: 0, sy: 0, sz: 0, sth: 0, syaw: 0, tx: 0, tz: 0, tyaw: 0, ax: 0, ay: 0, az: 0, w: 0.5, corr: false });
  function homeOf(G, f, yaw, px, pz) { const l = G.k.lat * f.side; return { x: px + Math.cos(yaw) * l, z: pz - Math.sin(yaw) * l }; }
  function reset(P, px, pz, yaw) {
    const G = P.gait || (P.gait = { f: [newFoot(1), newFoot(-1)] }); G.k = { lat: G0.LAT };
    for (const f of G.f) { const h = homeOf(G, f, yaw, px, pz); f.st = 'plant'; f.gx = h.x; f.gz = h.z; f.yaw = yaw + f.side * 0.07; f.th = 0; f.sp = 0.5; f.age = 9; f.u = 0; f.w = 0.5; }
    Object.assign(G, { px, pz, yaw, vx: 0, vz: 0, ax: 0, az: 0, w: 0, hd: yaw, spd: 0, mv: 0, gw: 0, run: 0, q: 0, fresh: false, H: P.rig.hipY - 0.012, Hv: 0, rest: true, last: 0, ev: null, pitch: 0, bank: 0, wd: 0, lead: 0, wx: 0, wr: 0, pyaw: yaw, t: Math.random() * 20, dbg: {}, ar: null, slip: 0, cl: 0 });
    return G;
  }

  /* where the ankle is, and how the foot is pitched, for a planted foot (heel, flat, ball) */
  function plantedPose(P, G, f, run) {
    const rig = P.rig, sp = f.sp, hsW = lerp(0.2, 0.1, run), hrS = lerp(0.66, 0.5, run), hs = -lerp(G0.HS_W, G0.HS_R, run), to = lerp(G0.TO_W, G0.TO_R, run);
    let tgt = 0; if (G.spd > 0.2 || f.sp > 0.99) { if (sp < hsW) tgt = hs * (1 - sm(0, hsW, sp)); else if (sp > hrS) tgt = to * sm(hrS, 1.0, sp); }
    f.th += (tgt - f.th) * Math.min(1, G.dt * 38);
    const ay = rig.ankleY, sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), th = f.th, c = Math.cos(th), s = Math.sin(th);
    // local foot axes in the ground plane: forward (sy, cy). Pivot on the heel when the toe is up, on the ball when the toe is down.
    let off;                                                  // ankle relative to its flat anchor along the foot (forward m) and height
    if (th <= 0) { const hb = rig.heel; const z = ay * s + hb * c - hb; off = { z, y: ay * c - hb * s }; }     // R_x(th) applied to the ankle-minus-heel vector (0, ay, hb)
    else { const bl = rig.ball; const z = ay * s - bl * c + bl; off = { z, y: ay * c + bl * s }; }              // R_x(th) applied to the ankle-minus-ball vector (0, ay, -bl)
    f.ax = f.gx + sy * off.z; f.az = f.gz + cy * off.z; f.ay = off.y;
  }

  /* one simulation step of the feet; (px,pz,yaw) is the body in character-world units (world metres / group scale) */
  function advance(P, G, dt, px, pz, yaw, hold) {
    const rig = P.rig, run = G.run; G.dt = dt;
    const rvx = (px - G.px) / dt, rvz = (pz - G.pz) / dt, k = 1 - Math.exp(-dt / 0.055);
    const ovx = G.vx, ovz = G.vz; G.vx += (rvx - G.vx) * k; G.vz += (rvz - G.vz) * k;
    const k2 = 1 - Math.exp(-dt / 0.12); G.ax += ((G.vx - ovx) / dt - G.ax) * k2; G.az += ((G.vz - ovz) / dt - G.az) * k2;
    G.w += (angD(G.yaw, yaw) / dt - G.w) * (1 - Math.exp(-dt / 0.07));
    G.px = px; G.pz = pz; G.yaw = yaw; const spd = hyp(G.vx, G.vz); G.spd = spd;
    G.mv = lerp(G.mv, sm(0.18, 0.7, spd), 1 - Math.exp(-dt / 0.1));
    G.run = clamp(sm(G0.RUN_A, G0.RUN_B, spd), 0, 1);
    if (spd > 0.3) G.hd = lerpA(G.hd, Math.atan2(G.vx, G.vz), 1 - Math.exp(-dt / 0.06)); else G.hd = lerpA(G.hd, yaw, 1 - Math.exp(-dt / 0.25));
    G.gw = lerp(G.gw, sm(0.2, 1.3, spd), 1 - Math.exp(-dt / 0.12));
    G.k.lat = lerp(G0.LAT, G0.LAT_RUN, G.run) * Math.sqrt(rig.k);
    const kk = rig.k, L = Math.max(0.62 * kk, kk * (G0.STRIDE0 + G0.STRIDE_V * spd)), duty = lerp(G0.DUTY_W, G0.DUTY_R, G.run);
    const E = duty * L, aW = lerp(0.40, 0.19, G.run) * L / 1.6, a = Math.min(aW, E * 0.45), b = E - a;       // anchor ahead of the hip at landing, behind it at lift (m)
    const hdx = Math.sin(G.hd), hdz = Math.cos(G.hd), lx = Math.cos(G.hd), lz = -Math.sin(G.hd), moving = G.mv > 0.5;
    G.a = a; G.b = b; G.L = L;
    for (let j = 0; j < 2; j++) {
      const f = G.f[j], o = G.f[1 - j];
      if (f.st === 'plant') {
        f.age += dt; const rx = f.gx - px, rz = f.gz - pz, fwd = rx * hdx + rz * hdz; f.sp = clamp((a - fwd) / (a + b), 0, 1.2);
        if (hold) continue;
        const hipx = px + Math.cos(yaw) * rig.hip[f.side > 0 ? 'L' : 'R'].x, hipz = pz - Math.sin(yaw) * rig.hip[f.side > 0 ? 'L' : 'R'].x;
        const hd2 = hyp(f.gx - hipx, f.gz - hipz), stretch = hd2 > 0.93 * rig.Llen, oPl = o.st === 'plant' && o.age >= lerp(0.05, 0.0, G.run);
        let want = 0;
        if (moving) { const bEff = G.rest ? Math.min(b, 0.1 * kk) : b; if (-fwd > bEff) want = 1; if (stretch) want = 2; }
        else if (G.mv < 0.35) { const h = homeOf(G, f, yaw, px, pz), disp = hyp(f.gx - h.x, f.gz - h.z), ye = Math.abs(angD(f.yaw, yaw + f.side * 0.07)); const need = Math.max(disp / (0.2 * kk), ye / 0.62); if (need > 1) want = 1 + Math.min(1, need - 1) * 0.1; f.need = need; }
        if (want && f.age > 0.09 && (oPl || want === 2 && run > 0.4 || run > 0.45)) {
          if (!moving && o.st === 'plant' && (o.need || 0) > (f.need || 0) + 0.02 && o.age > 0.09) continue;                  // the foot that is further from home goes first
          if (moving && G.rest && o.st === 'plant' && G.last === f.side && o.age > 0.09) continue;                           // the first step alternates
          startSwing(P, G, f, spd, L, duty, moving);
        }
      } else {
        const oh = rig.hip[o.side > 0 ? 'L' : 'R'], ohx = px + Math.cos(yaw) * oh.x, ohz = pz - Math.sin(yaw) * oh.x, ostr = o.st === 'plant' ? hyp(o.gx - ohx, o.gz - ohz) / rig.Llen : 0;
        f.u += dt / f.dur * (1 + 1.6 * clamp((ostr - 0.72) / 0.2, 0, 1));
        const tau = Math.max(0, (1 - f.u) * f.dur), pxs = px + G.vx * tau + 0.25 * G.ax * tau * tau, pzs = pz + G.vz * tau + 0.25 * G.az * tau * tau;
        const m = sm(0.2, 0.9, spd) * (moving ? 1 : 0), fa = lerpA(yaw + G.w * tau * 0.5, G.hd, m), fx = Math.sin(fa), fz = Math.cos(fa), lx2 = Math.cos(fa), lz2 = -Math.sin(fa);
        const tx = pxs + fx * a * m + lx2 * G.k.lat * f.side, tz = pzs + fz * a * m + lz2 * G.k.lat * f.side, tyaw = fa + f.side * 0.07;
        const kf = Math.min(1, dt * 16); let ex = (tx - f.tx) * kf, ez = (tz - f.tz) * kf; const em = hyp(ex, ez), emax = (spd + 3.5) * dt; if (em > emax) { ex *= emax / em; ez *= emax / em; }       // v0.82: the landing spot may move at most (body speed + 3.5) m/s: a turn-about or a long frame must not throw the swinging foot a metre in one frame
        f.tx += ex; f.tz += ez; f.tyaw += angD(f.tyaw, tyaw) * kf;
        if (f.u >= 1) { f.st = 'plant'; f.gx = f.tx; f.gz = f.tz; f.yaw = f.tyaw; f.age = 0; f.sp = 0; f.th = f.hsPitch; G.last = f.side; G.landed = (G.landed || 0) + 1; G.rest = false; if (G.ev) G.ev.push({ t: +G.t.toFixed(3), f: j, k: 'land', x: +f.gx.toFixed(3), z: +f.gz.toFixed(3), hx: +px.toFixed(3), hz: +pz.toFixed(3), v: +spd.toFixed(2) }); }
      }
    }
    for (const f of G.f) { if (f.st === 'plant') plantedPose(P, G, f, run); else swingPose(P, G, f, run); }
  }
  function startSwing(P, G, f, spd, L, duty, moving) {
    const run = G.run; f.st = 'swing'; f.u = 0; f.age = 0; f.sx = f.ax; f.sy = f.ay; f.sz = f.az; f.sth = f.th; f.syaw = f.yaw;
    const afw = G.ax * Math.sin(G.hd) + G.az * Math.cos(G.hd), vp = clamp(spd + Math.max(0, afw) * 0.16, Math.max(spd, 0.3), 3.8);       // the speed the body will have by mid-swing (a start is still accelerating)
    f.dur = moving ? clamp((1 - duty) * L / vp, 0.2, 0.8) : 0.34;
    f.hsPitch = -lerp(G0.HS_W, G0.HS_R, run) * (moving ? 1 : 0.35);
    f.tx = f.gx; f.tz = f.gz; f.tyaw = f.yaw; if (G.ev) G.ev.push({ t: +G.t.toFixed(3), f: f.side > 0 ? 0 : 1, k: 'lift', x: +f.gx.toFixed(3), z: +f.gz.toFixed(3), hx: +G.px.toFixed(3), hz: +G.pz.toFixed(3), v: +spd.toFixed(2), dur: +f.dur.toFixed(2), sp: +f.sp.toFixed(2) });
    // start the target where the foot is, so the first frame is continuous
    f.tx = f.sx; f.tz = f.sz;
  }
  /* swing foot: ankle path from lift-off to the landing spot, pitch keyed by phase */
  function swingPose(P, G, f, run) {
    const rig = P.rig, u = clamp(f.u, 0, 1), e = lerp(mj(u), Math.sin(Math.PI * 0.5 * u), 0.55), ay = rig.ankleY;       // the foot leaves the ground already moving forward (hip flexion), and lands softly
    const heelOff = (th) => th <= 0 ? { z: ay * Math.sin(th) + rig.heel * Math.cos(th) - rig.heel, y: ay * Math.cos(th) - rig.heel * Math.sin(th) } : { z: 0, y: ay };
    const landTh = f.hsPitch, lh = heelOff(landTh), sy = Math.sin(f.tyaw), cy = Math.cos(f.tyaw);
    const endx = f.tx + sy * lh.z, endz = f.tz + cy * lh.z, endy = lh.y;
    const clr = rig.k * (G0.CLR0 + G0.CLR_V * Math.min(G.spd, 2) + G0.CLR_R * run), bell = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 1.15);
    f.ax = f.sx + (endx - f.sx) * e; f.az = f.sz + (endz - f.sz) * e;
    f.ay = lerp(f.sy, endy, sm(0, 1, u)) + clr * bell;
    const k1 = f.sth, k2 = 0.38 + 0.2 * run, k3 = -0.02, k4 = landTh;                                          // pitch keys: toe-off, early swing (toe down), mid swing (flat), landing (toe up)
    f.th = u < 0.3 ? lerp(k1, k2, sm(0, 0.3, u)) : u < 0.62 ? lerp(k2, k3, sm(0.3, 0.62, u)) : lerp(k3, k4, sm(0.62, 1, u));
    f.yaw = f.syaw + angD(f.syaw, f.tyaw) * e;
  }

  /* ---------- the pose of the body for this frame ---------- */
  const V = () => new T.Vector3();
  function solve(P, G, opts, t, dt) {
    const rig = P.rig, B = rig.b, k = rig.k, yaw = G.yaw, px = G.px, pz = G.pz, run = G.run, gw = G.gw, spd = G.spd;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const loc = (wx, wz) => { const dx = wx - px, dz = wz - pz; return { x: dx * cosY - dz * sinY, z: dx * sinY + dz * cosY }; };
    // ---- held pose overlay (arms, spine, head) and legs
    let pn = poseN(opts.pose || P.base || 'stand'); if (opts.to) pn = mixN(pn, poseN(opts.to), opts.k || 0); if (opts.extra) { pn = Object.assign({}, pn, conv(Object.assign({}, POSES[opts.pose || P.base] || {}, opts.extra))); }
    const full = pn.full;
    // ---- foot positions in character space
    const feet = G.f, loc3 = feet.map((f) => { const l = loc(f.ax, f.az); return { x: l.x, y: f.ay, z: l.z, yaw: f.yaw - yaw, th: f.th, st: f.st, w: 0 }; });
    // stance weights: how much of the body is carried by each foot
    for (let i = 0; i < 2; i++) { const f = feet[i]; let w = 0; if (f.st === 'plant') w = sm(0, 0.12, f.sp * 1.4 + 0.02) * (1 - sm(0.86, 1.04, f.sp)); if (f.age < 0.02 && f.st === 'plant') w *= 0.5; f.w += (w - f.w) * Math.min(1, dt * 12); loc3[i].w = f.w; }
    const wsum = loc3[0].w + loc3[1].w, wd = wsum > 0.05 ? (loc3[0].w - loc3[1].w) / (loc3[0].w + loc3[1].w) : 0;
    G.wd += (wd - G.wd) * Math.min(1, dt * 10);
    // gait phase variable: left foot ahead of right (fwd offset along the heading, normalised by the half stride)
    const hdx = Math.sin(G.hd), hdz = Math.cos(G.hd), fwdOf = (f) => (f.ax - px) * hdx + (f.az - pz) * hdz, nrm = Math.max(0.2, (G.a + G.b) * 0.5);
    const qv = clamp((fwdOf(feet[0]) - fwdOf(feet[1])) / (2 * nrm), -1.3, 1.3); G.q += (qv - G.q) * Math.min(1, dt * 30);
    const q = G.q * gw;
    // ---- idle: breath, weight shift, drift (only when nearly still)
    const still = 1 - G.mv, id = opts.idle, seed = id ? id.seed * 17.3 : P.seedT || (P.seedT = Math.random() * 30), tt = t + seed;
    const breath = Math.sin(tt * 1.45), shift = Math.sin(tt * 0.31 + seed) * still * (full ? 0 : 1);
    // ---- acceleration lean and banking
    const af = G.ax * Math.sin(yaw) + G.az * Math.cos(yaw), vf = G.vx * Math.sin(yaw) + G.vz * Math.cos(yaw);
    let pitchT = clamp(0.012 + 0.022 * Math.max(0, vf) + 0.12 * run, -0.05, 0.3) + clamp(af * 0.034, -0.11, 0.15) * (0.4 + 0.6 * G.mv);
    G.pitch += (pitchT - G.pitch) * Math.min(1, dt * 7);
    const bankT = -clamp(Math.atan(spd * G.w / 9.8) * 0.95, -0.24, 0.24) * G.mv; G.bank += (bankT - G.bank) * Math.min(1, dt * 7);
    // ---- pelvis and torso
    const Ap = lerp(0.07, 0.13, run), Ac = lerp(0.10, 0.22, run);
    const footYaw = Math.atan2((Math.sin(feet[0].yaw) + Math.sin(feet[1].yaw)), (Math.cos(feet[0].yaw) + Math.cos(feet[1].yaw))) - yaw;      // mean yaw of the feet relative to the body
    const lagY = clamp(-footYaw, -0.62, 0.62) * 0.0;                                                                                       // (feet follow the body in steps; the pelvis follows the body, limited below)
    const pelvisYaw = -Ap * q + (full ? 0 : clamp(footYaw, -0.7, 0.7) * 0.55);
    const roll = (0.05 * G.wd * (gw * 0.9 + 0.1 * still * 0.5) + 0.012 * shift) * (full ? 0 : 1), lat = (0.032 * G.wd * gw + 0.014 * shift) * k * (full ? 0 : 1);
    const lean = G.pitch + (pn.chest || 0), bank = G.bank;
    const dPel = qmul(qy(pelvisYaw + lagY), qx(lean * 0.2), qz(bank * 0.35 + roll));
    const chestYaw = (Ap + Ac) * q + (full ? 0 : -clamp(footYaw, -0.7, 0.7) * 0.55) * 0.0;
    const dS1 = qmul(qy(chestYaw * 0.45), qx(lean * 0.3 + 0.012 * breath), qz(bank * 0.25 - roll * 0.5 - 0.02 * G.wd * gw));
    const dS2 = qmul(qy(chestYaw * 0.55), qx(lean * 0.5 + 0.006 * breath), qz(bank * 0.4 - roll * 0.5));
    // ---- pelvis height and position: the highest the legs allow
    const VH = 2.2 * k, OVER = 0.004 * k, root0 = rig.b.Bip01.p0, drop = full ? -(pn.drop + 0.06) : 0;
    const capF = lerp(G0.CAP_W, G0.CAP_R, run) * G.mv + G0.CAP_IDLE * (1 - G.mv), flight = feet[0].st === 'swing' && feet[1].st === 'swing';
    const rx = lat, rz = 0, hipOff = (s) => rig.hip[s].clone().applyQuaternion(dPel);
    const hipO = { L: hipOff('L'), R: hipOff('R') };
    let Hmax = rig.hipY + 1, Hsoft = rig.ankleY + rig.Llen * capF;
    if (!full) {
      for (let i = 0; i < 2; i++) { const s = i ? 'R' : 'L', ho = hipO[s], hx = rx + ho.x, hz = rz + ho.z, dx = hx - loc3[i].x, dz = hz - loc3[i].z, dh2 = dx * dx + dz * dz, lim = rig.Llen * 0.9965;
        const hy = loc3[i].y + Math.sqrt(Math.max(0, lim * lim - dh2)); Hmax = Math.min(Hmax, hy - ho.y); }
      if (flight) Hsoft = rig.hipY - 0.05 * k * run + 0.02 * k * run;
    } else { Hmax = rig.hipY + drop; Hsoft = Hmax; }
    Hmax = Math.max(Hmax, rig.hipY * 0.8);          // a stretched leg may pull its foot a little rather than drop the pelvis through the floor
    const Hgoal = Math.min(Hsoft - (still * 0.004), Hmax);
    // spring up (critically damped), hard stop down: a leg is never over-stretched
    { const w0 = 24, ns = Math.max(1, Math.ceil(dt / 0.008)), h = dt / ns;                         // v0.82: the spring is stepped in slices of 8 ms: with one big step (a 70 to 200 ms frame, w0 * dt over 2) the explicit integration diverged and the pelvis dropped or flew for a frame
        for (let i = 0; i < ns; i++) { const a2 = w0 * w0 * (Hgoal - G.H) - 2 * w0 * G.Hv; G.Hv = clamp(G.Hv + a2 * h, -VH, VH); G.H += G.Hv * h; if (G.H > Hmax + OVER) { G.H = Hmax + OVER; if (G.Hv > 0) G.Hv = 0; } }       // the pelvis moves at most VH m/s (TUNING 2.2: the fastest the 60 fps walk moves it is about 1.7) and a leg may be over-extended by OVER (TUNING 4 mm: the foot is pulled that far, not the pelvis snapped)
        const Hlo = rig.hipY * 0.8; if (!(G.H > Hlo)) { G.H = Hlo; if (G.Hv < 0) G.Hv = 0; } if (!Number.isFinite(G.H)) { G.H = Hgoal; G.Hv = 0; } }
    const Hfin = full ? rig.hipY + drop : G.H;
    // ---- write the spine
    const ry = Hfin - rig.hipY; rig.root.position.set(root0.x + rx * 100, root0.y + ry * 100, root0.z + rz * 100);
    const I = new T.Quaternion();
    setD(rig, 'Bip01', I); setD(rig, 'Pelvis', dPel); setD(rig, 'Spine', dPel);
    const D1 = dPel.clone().multiply(dS1), D2 = D1.clone().multiply(dS2); setD(rig, 'Spine1', D1); setD(rig, 'Spine2', D2);
    // ---- head: stays level, looks where the body is going (leads a turn), or at the thing it is told to
    const lookY = (opts.idle ? opts.idle.look || 0 : 0) + clamp(G.w * 0.1, -0.5, 0.5) * G.mv + 0.05 * Math.sin(tt * 0.37) * still + (pn.headY || 0);
    const headPitch = 0.035 + 0.4 * G.pitch + (pn.head || 0) + 0.012 * Math.sin(tt * 0.7) * still, headRoll = -bank * 0.5;
    const Dh = qmul(qz(headRoll), qy(lookY), qx(headPitch + (full ? lean * 0.6 : 0)));
    const Dn = D2.clone().slerp(Dh, 0.45); setD(rig, 'Neck', Dn); setD(rig, 'Head', Dh.clone().slerp(Dn.clone().multiply(qy(lookY * 0.5)), 0.0));
    // ---- arms
    const Aa = (0.10 + 0.16 * Math.min(spd, 2.4) + 0.2 * run) * q, armsGait = gw;
    const side = (s) => {
      const L_ = s === 'L', sg = L_ ? 1 : -1, qq = (L_ ? -1 : 1) * Aa, ph = qq;
      const gFlex = ph + 0.04, fwdBend = Math.max(0, ph) / 0.6, gElb = 0.2 + 0.26 * fwdBend + 0.09 * gw + 1.05 * run * (0.9 + 0.25 * fwdBend), gAbd = 0.045 + 0.04 * gw;
      const pf = L_ ? pn.flexL : pn.flexR, pa = L_ ? pn.abdL : pn.abdR, pe = L_ ? pn.elbL : pn.elbR;
      const idleSway = 0.02 * Math.sin(tt * 0.9 + (L_ ? 0 : 2)) * still, rt = G.pitch * 0.0;
      const flex = lerp(pf, gFlex, armsGait) + idleSway + rt, abd = lerp(pa, gAbd, armsGait), elb = lerp(pe, gElb, armsGait);
      const dirU = qmul(D2, qz(sg * abd), qx(-flex)), dirF = dirU.clone().multiply(qx(-elb)), down = new T.Vector3(0, -1, 0), ar = rig.arm[s];
      const Dua = new T.Quaternion().setFromUnitVectors(ar.ua, down.clone().applyQuaternion(dirU)), Dfa = new T.Quaternion().setFromUnitVectors(ar.fa, down.clone().applyQuaternion(dirF)), Dh2 = Dfa.clone().multiply(qx(-0.05 - 0.1 * run));
      setD(rig, s + '_Clavicle', D2); setD(rig, s + '_UpperArm', Dua); setD(rig, s + '_Forearm', Dfa); setD(rig, s + '_Hand', Dh2);
    };
    side('L'); side('R');
    // ---- legs
    const forward = new T.Vector3(0, 0, 1);
    for (let i = 0; i < 2; i++) {
      const s = i ? 'R' : 'L', sg = i ? -1 : 1, ho = hipO[s], hip = new T.Vector3(rx + ho.x, Hfin + ho.y, rz + ho.z);
      const rf = rig.rl[s], fr = i ? rig.restFrameR : rig.restFrame;
      if (full) {                                    // seated or braced: forward kinematics
        const th = qmul(dPel, qx(-(i ? pn.hipR : pn.hipL))), ca = th.clone().multiply(qx(i ? pn.kneeR : pn.kneeL));
        setD(rig, s + '_Thigh', th); setD(rig, s + '_Calf', ca); setD(rig, s + '_Foot', new T.Quaternion()); setD(rig, s + '_Toe0', new T.Quaternion()); continue;
      }
      const A = new T.Vector3(loc3[i].x, loc3[i].y, loc3[i].z), pole = new T.Vector3(Math.sin(loc3[i].yaw * 0.6 + sg * 0.1), 0, Math.cos(loc3[i].yaw * 0.6 + sg * 0.1));
      const d0 = A.clone().sub(hip); let d = d0.length(); const maxd = rig.Llen * 0.9998; if (d > maxd) { G.slip = Math.max(G.slip * 0.9, d - maxd); } else G.slip *= 0.95;
      const dd = clamp(d, Math.abs(rig.l1 - rig.l2) + 0.02, maxd), dir = d0.multiplyScalar(1 / (d || 1));
      const a1 = (rig.l1 * rig.l1 - rig.l2 * rig.l2 + dd * dd) / (2 * dd), h1 = Math.sqrt(Math.max(0, rig.l1 * rig.l1 - a1 * a1));
      const pc = pole.dot(dir), pole2 = pole.clone(); pole2.y += 0.9 * Math.sign(pc || 1) * sm(0.62, 0.93, Math.abs(pc));                                                  // v0.82: with the foot raised straight ahead (a run, a swing) the leg line was parallel to the forward pole, the knee plane was undefined and the knee flipped 180 degrees in one frame; a tilt of the pole (up when the leg points ahead, down when it trails behind) only when the two are nearly parallel keeps the plane defined and continuous
      const pp = pole2.addScaledVector(dir, -pole2.dot(dir)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
      const K = hip.clone().addScaledVector(dir, a1).addScaledVector(pp, h1), A2 = hip.clone().addScaledVector(dir, dd);
      const long1 = K.clone().sub(hip).normalize(), long2 = A2.clone().sub(K).normalize();
      const Dt = frameQ(long1, pp).multiply(fr.thighI), Dc = frameQ(long2, pp).multiply(fr.calfI);       // v0.82: both bones take their twist from the knee plane (pp), not from the raw forward pole: a calf pointing along the pole (the heel kick of a run) had no defined twist and flipped
      setD(rig, s + '_Thigh', Dt); setD(rig, s + '_Calf', Dc);
      const fy = loc3[i].yaw, th = loc3[i].th; const Df = qmul(qy(fy), qx(th)); setD(rig, s + '_Foot', Df);
      const toeW = th < 0 ? th : (loc3[i].st === 'plant' ? 0 : th * 0.7); setD(rig, s + '_Toe0', qmul(qy(fy), qx(toeW)));
      void rf; void forward;
    }
    G.dbg = { H: Hfin, wd: G.wd, q: G.q, spd, run, st: [feet[0].st, feet[1].st], sp: [feet[0].sp, feet[1].sp], a: G.a, b: G.b, L: G.L };
  }

  /* ---------- per-frame entry ---------- */
  function tick(P, dt, speedHint, opts) {
    opts = opts || {}; const rig = P.rig; if (!rig) return; if (!(dt > 0)) return;
    const g = P.group, sc = g.scale.x || 1, px = g.position.x / sc, pz = g.position.z / sc, yaw = g.rotation.y;
    let G = P.gait;
    if (!G || dt > 0.5 || hyp(px - G.px, pz - G.pz) / dt > 9) G = reset(P, px, pz, yaw);
    const sc0 = G.sc; if (sc0 !== sc) { G.sc = sc; }
    const hold = !!(opts.freeze);
    const full = poseN(opts.pose || P.base || 'stand').full || (opts.to && poseN(opts.to).full && (opts.k || 0) > 0.05);
    if (full) { if (G.fullT == null) G.fullT = 0; G.fullT = 1; } else if (G.fullT) { // coming out of a seated pose: feet back at home under the body
      const f0 = G.f; G.fullT = 0; reset(P, px, pz, yaw); void f0; G = P.gait; }
    P.t += 0; G.t += dt;
    const x0 = G.px, z0 = G.pz, y0 = G.yaw, n = Math.max(1, Math.ceil(dt / 0.034));
    // v0.82: a long frame is played as n short ones all the way through, the pose included (pelvis height, leans, weights follow the feet step by step), so a 70 or 200 ms frame shows
    // the body where a 60 fps run would have it at that moment and never a one-frame collapse; only the last slice writes what is seen
    for (let i = 1; i <= n; i++) { const u = i / n; advance(P, G, dt / n, lerp(x0, px, u), lerp(z0, pz, u), y0 + angD(y0, yaw) * u, hold); G.sc = sc; solve(P, G, opts, G.t - dt + dt * u, dt / n); }
  }

  root.PassageGait = { setup, attach, tick, reset, POSES, poseN, G0, sm, lerp };
})(typeof window !== 'undefined' ? window : globalThis);
