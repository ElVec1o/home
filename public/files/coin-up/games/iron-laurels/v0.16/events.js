/* Iron Laurels events. Each event instance holds one athlete's try:
   press(b)/release(b) with b = 'r1' | 'r2' | 'act', aim.x / aim.y, update(dt), draw(g, others), done, value (null = foul) */
'use strict';
const DIVS = ['CLUB', 'NATIONAL', 'WORLD'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PPM = 30, TAU = 0.42;
let SFX = () => {};

/* the legs: alternate the two run buttons. The same one over and over is worth about half. */
function engine(vmax) {
  return {
    E: 0, v: 0, last: null, ph: 0,
    tap(b) { this.E += b !== this.last ? 1 : 0.55; this.last = b; },
    rate() { return this.E / TAU; },
    step(dt, hold) {
      if (!hold) { this.E *= Math.exp(-dt / TAU); const r = this.rate(), want = vmax * r / (r + 3); this.v += (want - this.v) * Math.min(1, dt * (want > this.v ? 3.2 : 2)); if (this.v < 0.05) this.v = 0; }
      this.ph += dt * (this.v > 0.2 ? 5 + this.v * 1.15 : 0);
    },
    effort() { return this.v / (vmax * 0.75); },
  };
}
const fmt = {
  s: (v) => v.toFixed(2) + ' s', m: (v) => v.toFixed(2) + ' m', pts: (v) => Math.round(v) + ' PTS', hit: (v) => v + ' HITS', kg: (v) => v + ' KG',
};
function base(o) {
  return Object.assign({ t: 0, done: false, value: null, endT: 0, msg: '', msgT: 0, msgC: '#fff', aim: { x: 0, y: 0 }, cheer: 0, snap: null,
    say(m, c = '#fff', d = 1.4) { this.msg = m; this.msgC = c; this.msgT = d; },
    finish(v, m, c) { if (this.done) return; this.done = true; this.value = v; this.say(m, c || (v === null ? '#ff6a7a' : '#b6ff3b'), 9); this.endT = 0; if (v !== null) { this.cheer = 3; SFX('cheer'); } else SFX('foul'); },
    tick(dt) { this.t += dt; this.msgT -= dt; if (this.cheer > 0) this.cheer -= dt; if (this.done) this.endT += dt; },
    release() {},
    cancel() { if (this.holding) { this.holding = false; this.angle = 0; } },
  }, o);
}
function message(g, i, y = 92) { if (i.msgT > 0 && i.msg) text(g, i.msg, VW / 2, y, i.msgC, i.msg.length > 20 ? 10 : 16); }
const runTag = (g, x, y, label, col) => { if (label) text(g, label, x, y, col || '#fff', 7); };

/* ---------- races ---------- */
const LANES = [182, 214, 248];
function startGun(i, dt) {
  /* shared start: marks, set, then the gun at a random moment */
  if (i.go) return true;
  /* disqualified: the field still goes off, without a word more to this athlete */
  if (i.done) return (i.go = i.t >= i.gun);
  if (i.msgT > 0 && i.msg === 'FALSE START!') { if (i.t < 1.1) return false; i.msgT = 0; }
  if (i.t < 1.1) i.say('ON YOUR MARKS', '#fff', 0.1); else if (i.t < i.gun) { if (!i.setSaid) { i.setSaid = true; SFX('set'); } i.say('SET...', '#ffd23f', 0.1); }
  else { i.go = true; i.say('GO!', '#b6ff3b', 0.7); SFX('gun'); }
  return i.go;
}
function falseStart(i) {
  i.falses++; SFX('foul');
  if (i.falses >= 2) i.finish(null, 'DISQUALIFIED');
  else { i.t = 0; i.setSaid = false; i.eng.E = 0; i.say('FALSE START!', '#ff6a7a', 1.2); i.gun += 0.3; }
}
function race(dist, hurdles) {
  return (rng) => {
    const eng = engine(13);
    const i = base({ eng, x: 0, gun: 2.2 + rng() * 1.6, go: false, falses: 0, clock: 0, air: -1, jumpX: 0, stumble: 0,
      hurdles: hurdles ? Array.from({ length: 10 }, (_, k) => ({ x: 13.72 + k * 9.14, down: 0, seen: false })) : [],
      press(b) {
        if (this.done) return;
        if (b === 'act') { if (hurdles && this.go && this.air < 0) { this.air = 0; SFX('jump'); } return; }
        if (!this.go) { if (this.t > 1.1) falseStart(this); return; }
        if (this.air < 0) eng.tap(b); else eng.E += 0.25;
      },
      update(dt) {
        this.tick(dt);
        if (!startGun(this, dt)) return;
        if (!this.done) {
          this.clock += dt;
          eng.step(dt, this.air >= 0);
          this.x += eng.v * dt;
          if (this.air >= 0) { this.air += dt / 0.46; if (this.air >= 1) { this.air = -1; SFX('step'); } }
          for (const h of this.hurdles) if (!h.seen && this.x >= h.x) {
            h.seen = true;
            const y = this.air >= 0 ? 4 * this.air * (1 - this.air) : 0;
            if (y < 0.55) { h.down = 0.001; eng.v *= 0.62; eng.E *= 0.55; this.stumble = 0.3; SFX('thud'); this.say('CLIPPED!', '#ff6a7a', 0.6); }
          }
          if (this.x >= dist) this.finish(+this.clock.toFixed(2), fmt.s(this.clock));
          else if (this.clock > 40) this.finish(null, 'TIME LIMIT');
        } else { eng.E *= Math.exp(-dt / 0.3); eng.v *= Math.exp(-dt * 1.4); this.x += eng.v * dt; eng.ph += dt * (4 + eng.v); }
        this.stumble -= dt;
        for (const h of this.hurdles) if (h.down > 0 && h.down < 1) h.down = Math.min(1, h.down + dt * 5);
      },
      pose() {
        if (!this.go) return this.done ? POSE.sad : this.t < 1.1 ? POSE.marks : POSE.set;
        if (this.done && this.endT > 0.7) return this.value === null ? POSE.sad : eng.v < 2 ? POSE.cheer : runPose(eng.ph, 0.4);
        if (this.air >= 0) return blend(runPose(eng.ph, 1), POSE.hurdle, Math.min(1, Math.sin(this.air * Math.PI) * 1.5));
        let p = eng.v < 0.3 ? P({ lean: 0.2 }) : runPose(eng.ph, eng.effort());
        if (this.clock < 0.7) p = blend(POSE.set, p, this.clock / 0.7);
        if (this.stumble > 0) p = blend(p, POSE.land, this.stumble * 2);
        return p;
      },
      state() { return { x: this.x, y: this.air >= 0 ? 4 * this.air * (1 - this.air) * 24 : 0, pose: this.pose(), done: this.done, value: this.value }; },
      /* all runners share one picture: the camera stays with this athlete */
      draw(g, others, me) {
        const cam = Math.max(-2.5, (this.camX ?? this.x) - 4.6) * PPM;
        stadium(g, cam, this.t, hurdles ? 'dusk' : 'day', this.cheer > 0 || (this.go && this.x > dist * 0.75));
        grass(g, 128, 150, cam); tartan(g, 150, VH, cam, [156, 188, 220, 254]);
        for (let m = 10; m < dist; m += 10) { const x = m * PPM - cam; if (x > -20 && x < VW + 20) { g.fillStyle = '#ffffff55'; g.fillRect(x, 156, 1, 98); text(g, String(m), x, 147, '#cfe', 7); } }
        const post = (m, c) => { const x = Math.round(m * PPM - cam); if (x < -20 || x > VW + 20) return; g.fillStyle = c; g.fillRect(x - 2, 156, 4, 98); };
        post(0, '#fff'); post(dist, '#ffd23f');
        const all = [{ look: me.look, s: this.state(), lane: 2, tag: me.tag }, ...others.map((o, k) => ({ look: o.look, s: o.state, lane: k, tag: o.tag }))].sort((a, b) => a.lane - b.lane);
        for (const r of all) {
          const gy = LANES[r.lane], sx = r.s.x * PPM - cam;
          const hs = r.lane === 2 ? this.hurdles : this.hurdles.map((h) => ({ x: h.x, down: r.s.x > h.x ? 0 : 0 }));
          const hurdle = (h) => { const x = Math.round(h.x * PPM - cam); if (x < -30 || x > VW + 30) return; const a = h.down * 1.45, tx = x + Math.sin(a) * 24, ty = gy - Math.cos(a) * 24; thick(g, x, gy, tx, ty, '#e8e8f4', 3); thick(g, x + 8, gy - 3, tx + 8, ty - 3, '#9a9ac0', 2); thick(g, tx - 1, ty, tx + 9, ty - 3, '#fff', 5); thick(g, tx + 2, ty - 1, tx + 5, ty - 2, '#d61f45', 4); };
          for (const h of hs) if (h.x <= r.s.x) hurdle(h);
          if (sx > -50 && sx < VW + 50) {
            g.fillStyle = '#0005'; g.fillRect(sx - 12, gy - 1, 24, 3);
            const j = athlete(g, r.look, r.s.pose, sx, gy - (r.s.y ? 31 + r.s.y : footDrop(r.s.pose)));
            runTag(g, sx, j.head[1] - 11, r.tag, r.lane === 2 ? '#ffd23f' : '#cfd8ff');
          } else { const left = sx <= -50; text(g, left ? '◀ ' + r.tag : r.tag + ' ▶', left ? 6 : VW - 6, gy - 24, '#ffd23f', 7, left ? 'left' : 'right'); }
          for (const h of hs) if (h.x > r.s.x) hurdle(h);
        }
        panel(g, VW - 118, 6, 112, 18); text(g, this.clock.toFixed(2), VW - 14, 19, '#b6ff3b', 8, 'right'); text(g, 'TIME', VW - 110, 19, '#ffd23f', 8, 'left');
        /* progress strip */
        g.fillStyle = '#000a'; g.fillRect(130, 30, 220, 5); for (const r of all) { g.fillStyle = r.lane === 2 ? '#ffd23f' : '#cfd8ff'; g.fillRect(130 + 216 * clamp(r.s.x / dist, 0, 1), 28, 4, 9); }
        speedo(g, eng);
        message(g, this);
      },
    });
    return i;
  };
}
function speedo(g, eng, label = 'SPEED') { panel(g, 6, 6, 112, 18); text(g, label, 10, 19, '#ffd23f', 7, 'left'); bar(g, 54, 11, 58, 8, eng.v / 10.5, eng.v > 8.8 ? '#ff4d7d' : eng.v > 6.5 ? '#ffd23f' : '#35e6e0'); }

/* ---------- run up and go: long jump, triple jump, javelin, high jump, pole vault ---------- */
const flight = (i) => i.air && i.air.u;

function horizontalJump(triple) {
  return (rng) => {
    const eng = engine(13), board = 34;
    const i = base({ eng, x: 0, angle: 0, holding: false, air: null, phase: 0, q: [], from: 0, mark: 0, landX: 0,
      press(b) {
        if (this.done) return;
        if (b !== 'act') { if (!this.air) eng.tap(b); return; }
        if (!this.air && !triple) { this.holding = true; this.angle = 0; return; }
        if (!this.air) { if (this.x > board + 0.05) return; this.from = this.x; this.hop(1); return; }
        if (triple && this.phase < 3 && this.air.press === null && this.air.u > 0.45) this.air.press = (1 - this.air.u) * this.air.T;
      },
      release(b) {
        if (b !== 'act' || !this.holding) return; this.holding = false;
        const a = clamp(this.angle, 8, 80) * Math.PI / 180, v = eng.v;
        this.from = this.x;
        if (this.x > board) { this.finish(null, 'FOUL!'); return; }
        const len = Math.max(0.4, v * v * Math.sin(2 * a) / 9.81 * 0.86);
        this.air = { u: 0, T: 0.35 + Math.sin(a) * 0.7, len, h: 0.3 + v * Math.sin(a) * 0.13, x0: this.x, press: null }; this.phase = 3; SFX('jump');
      },
      hop(q) {
        const k = [0, 0.585, 0.475, 0.6][++this.phase], len = Math.max(0.3, eng.v * k * q);
        this.air = { u: 0, T: 0.34 + len * 0.045, len, h: 0.25 + len * 0.09, x0: this.x, press: null }; SFX('jump');
      },
      update(dt) {
        this.tick(dt);
        if (this.holding) this.angle = Math.min(80, this.angle + 85 * dt);
        if (this.air && !this.done) {
          const a = this.air; a.u = Math.min(1, a.u + dt / a.T); this.x = a.x0 + a.len * a.u;
          if (a.u >= 1) {
            if (triple && this.phase < 3) {
              const err = a.press; const q = err === null ? 0.55 : err < 0.085 ? 1 : err < 0.17 ? 0.88 : 0.7;
              this.say(err === null ? 'NO PUSH!' : q === 1 ? 'PERFECT!' : q > 0.8 ? 'GOOD' : 'EARLY', q === 1 ? '#b6ff3b' : '#ffd23f', 0.6);
              eng.v *= 0.96; this.hop(q);
            } else {
              this.landX = this.x; const d = +(this.x - board).toFixed(2) + (triple ? 0 : 0);
              const jumped = +(this.landX - board).toFixed(2);
              if (triple) { const total = +(jumped + 0).toFixed(2); this.finish(total > 0 ? total : null, total > 0 ? fmt.m(total) : 'SHORT'); }
              else this.finish(jumped > 0 ? jumped : null, jumped > 0 ? fmt.m(jumped) : 'SHORT OF THE SAND');
              SFX('thud');
            }
          }
        } else if (!this.done) {
          eng.step(dt, this.holding); this.x += eng.v * dt;
          if (this.x > board + 0.05) this.finish(null, 'FOUL!');
        } else if (this.value === null && !this.air) { eng.v *= Math.exp(-dt * 3); this.x += eng.v * dt; eng.ph += dt * eng.v; }
      },
      draw(g, others, me) {
        const cam = (this.x - 4.6) * PPM;
        infield(g, cam, this.t, 'day', this.cheer > 0 || this.air);
        tartan(g, 176, 232, cam, [178, 228]);
        const bx = board * PPM - cam;
        /* the sand starts 1 m past the board for the long jump, further on for the triple; marks count from the board */
        const sand = bx + (triple ? 8.5 : 0.6) * PPM;
        g.fillStyle = '#e8c27a'; g.fillRect(sand, 172, 12.5 * PPM, 64); g.fillStyle = '#d4a75c'; for (let k = 0; k < 200; k++) g.fillRect(sand + rnd(k) * 370, 173 + rnd(k + 4) * 62, 2, 1);
        g.fillStyle = '#fff'; g.fillRect(bx - 6, 176, 7, 56); g.fillStyle = '#d61f45'; g.fillRect(bx + 1, 176, 3, 56);
        for (let m = triple ? 10 : 4; m <= (triple ? 19 : 10); m += 1) { const x = bx + m * PPM; g.fillStyle = '#fff'; g.fillRect(x, 236, 1, 6); text(g, String(m), x, 252, '#dfe', 7); }
        const sx = this.x * PPM - cam, gy = 212;
        let pose, y;
        if (this.air) {
          const u = this.air.u, lift = Math.sin(u * Math.PI) * this.air.h * PPM * 1.15;
          if (this.phase === 3) pose = u < 0.25 ? blend(POSE.takeoff, POSE.hang, u * 4) : u < 0.65 ? POSE.hang : blend(POSE.hang, this.done ? POSE.land : POSE.reach, Math.min(1, (u - 0.65) * 3.2));
          else pose = blend(POSE.takeoff, POSE.reach, this.phase === 2 ? u * 0.7 : u);
          if (this.done && this.endT > 0.7) pose = blend(POSE.land, this.value === null ? POSE.sad : POSE.cheer, Math.min(1, (this.endT - 0.7) * 3));
          y = gy - footDrop(pose) - lift;
        } else {
          pose = this.done ? (this.endT > 0.5 ? POSE.sad : runPose(eng.ph, 0.4)) : eng.v < 0.3 ? POSE.stand : runPose(eng.ph, eng.effort());
          y = gy - footDrop(pose);
        }
        g.fillStyle = '#0005'; g.fillRect(sx - 12, gy - 1, 24, 3);
        athlete(g, me.look, pose, sx, y);
        if (this.done && this.value !== null) { const fx = this.landX * PPM - cam; thick(g, fx, gy - 18, fx, gy + 2, '#fff', 2); g.fillStyle = '#ffd23f'; g.fillRect(fx, gy - 18, 9, 6); }
        speedo(g, eng);
        if (!triple) angleDial(g, this.angle, this.holding, 45);
        else {
          panel(g, VW - 150, 6, 144, 30); text(g, ['RUN UP', 'HOP', 'STEP', 'JUMP'][this.phase], VW - 78, 19, '#ffd23f', 8);
          if (this.air && this.phase < 3) { bar(g, VW - 140, 24, 124, 7, this.air.u, this.air.press === null ? '#fff' : '#b6ff3b', [0.82, 1]); text(g, 'PUSH AS YOU LAND', VW - 78, 48, '#fff', 7); }
        }
        if (!this.air && !this.done) distanceTo(g, board - this.x, 'BOARD');
        message(g, this);
      },
    });
    return i;
  };
}
function angleDial(g, angle, on, best) {
  panel(g, VW - 82, 6, 76, 56); const cx = VW - 68, cy = 54;
  for (let a = 0; a <= 90; a += 3) { const r = a * Math.PI / 180; g.fillStyle = Math.abs(a - best) <= 5 ? '#b6ff3b' : '#5a4aa0'; g.fillRect(cx + Math.cos(r) * 40, cy - Math.sin(r) * 40, 2, 2); }
  const r = angle * Math.PI / 180; thick(g, cx, cy, cx + Math.cos(r) * 36, cy - Math.sin(r) * 36, on ? '#ffd23f' : '#fff', 2);
  text(g, Math.round(angle) + '°', VW - 34, 20, '#ffd23f', 8);
}
function distanceTo(g, d, what) { if (d > 0 && d < 20) { text(g, `${what} ${d.toFixed(1)}m`, VW / 2, 144, d < 4 ? '#ff4d7d' : '#fff', 8); } }

function javelin(rng) {
  const eng = engine(13), line = 34, wind = +((rng() - 0.45) * 3).toFixed(1);
  return base({ eng, x: 0, angle: 0, holding: false, fly: null, wind, throwT: 0, dist: 0,
    press(b) { if (this.done || this.fly) return; if (b === 'act') { this.holding = true; this.angle = 0; } else eng.tap(b); },
    release(b) {
      if (b !== 'act' || !this.holding || this.done) return; this.holding = false;
      if (this.x > line) return this.finish(null, 'FOUL!');
      const a = clamp(this.angle, 5, 80) * Math.PI / 180, v = 11 + eng.v * 1.85;
      this.dist = Math.max(1, v * v * Math.sin(2 * a) / 9.81 * 0.93 + this.wind * 1.2 - Math.abs(this.angle - 42) * 0.12);
      this.fly = { u: 0, T: 1.2 + Math.sin(a) * 2, x0: this.x + 0.5, h: this.dist * Math.tan(a) / 4 }; SFX('throw');
    },
    update(dt) {
      this.tick(dt);
      if (this.holding) this.angle = Math.min(80, this.angle + 85 * dt);
      if (this.fly) {
        this.throwT += dt; eng.v *= Math.exp(-dt * 5);
        if (this.x < line - 0.1) this.x = Math.min(line - 0.1, this.x + eng.v * dt);
        if (!this.done) { this.fly.u = Math.min(1, this.fly.u + dt / this.fly.T); if (this.fly.u >= 1) { SFX('thud'); this.finish(+this.dist.toFixed(2), fmt.m(this.dist)); } }
      } else if (!this.done) { eng.step(dt, this.holding); this.x += eng.v * dt; if (this.x > line) this.finish(null, 'FOUL!'); }
      else { eng.v *= Math.exp(-dt * 3); this.x += eng.v * dt; }
    },
    draw(g, others, me) {
      const f = this.fly, S = f ? Math.min(PPM, 9) : PPM;
      const jx = f ? f.x0 + this.dist * f.u : this.x, jh = f ? 4 * f.h * f.u * (1 - f.u) + 2 * (1 - f.u) : 2;
      const follow = f && f.u > 0.06;
      const cam = follow ? (jx - 22) * S : (this.x - 4.6) * PPM;
      infield(g, follow ? cam * 0.5 : cam, this.t, 'dusk', this.cheer > 0 || !!f);
      const gy = 214, lx = line * (follow ? S : PPM) - cam;
      if (!follow) tartan(g, 184, 228, cam, [186, 224]);
      g.fillStyle = '#fff'; g.fillRect(lx, 180, 4, 52);
      for (let m = 20; m <= 110; m += 10) { const x = (line + m) * (follow ? S : PPM) - cam; if (x > -30 && x < VW + 30) { g.fillStyle = '#ffffff88'; g.fillRect(x, 180, 2, 50); text(g, m + 'm', x, 246, '#fff', 7); } }
      if (!follow) {
        const sx = this.x * PPM - cam;
        const u = this.throwT / 0.22;
        let pose;
        const carry = { aN: [-2.4, -0.6], aF: [1.2, 0.5] };
        if (this.done && this.endT > 0.6) pose = this.value === null ? POSE.sad : POSE.cheer;
        else if (f) pose = blend(P({ lean: -0.25, aN: [-2.2, -0.3], aF: [1.6, 0.2], lN: [-0.5, 0.2], lF: [0.8, 0.3] }), P({ lean: 0.55, aN: [1.7, 0.2], aF: [-0.8, 0.6], lN: [-0.7, 0.9], lF: [0.6, 0.4] }), Math.min(1, u));
        else if (eng.v < 0.3) pose = P({ aN: [-2.4, -0.6] });
        else pose = Object.assign(runPose(eng.ph, eng.effort()), this.holding ? { aN: [-1.6, -0.3], aF: [1.4, 0.3], lean: -0.12 } : carry);
        g.fillStyle = '#0005'; g.fillRect(sx - 12, gy - 1, 24, 3);
        const j = standing(g, me.look, pose, sx, gy);
        if (!f) { const a = this.holding ? this.angle * Math.PI / 180 : 0.12, [hx, hy] = j.handN; thick(g, hx - Math.cos(a) * 30, hy + Math.sin(a) * 30, hx + Math.cos(a) * 30, hy - Math.sin(a) * 30, '#eef2ff', 2); thick(g, hx - 3 * Math.cos(a), hy + 3 * Math.sin(a), hx + 3 * Math.cos(a), hy - 3 * Math.sin(a), '#d61f45', 3); }
      }
      if (f && f.u > 0.01) {
        const x = jx * (follow ? S : PPM) - cam, y = gy - Math.min(150, jh * (follow ? 4.2 : PPM) );
        const slope = Math.atan((4 * f.h * (1 - 2 * f.u)) / Math.max(1, this.dist));
        const len = 34; if (this.done) { thick(g, x - 14, gy - 26, x, gy, '#eef2ff', 2); g.fillStyle = '#ffd23f'; g.fillRect(x, gy - 34, 10, 7); thick(g, x, gy - 34, x, gy, '#fff', 1); }
        else thick(g, x - Math.cos(slope) * len / 2, y + Math.sin(slope) * len / 2, x + Math.cos(slope) * len / 2, y - Math.sin(slope) * len / 2, '#eef2ff', 2);
        panel(g, VW / 2 - 50, 30, 100, 20); text(g, ((this.dist) * f.u).toFixed(1) + ' m', VW / 2, 44, '#ffd23f', 8);
      }
      speedo(g, eng); angleDial(g, this.angle, this.holding, 42);
      text(g, `WIND ${this.wind > 0 ? '+' : ''}${this.wind}`, VW - 44, 74, '#cfe', 7);
      if (!f && !this.done) distanceTo(g, line - this.x, 'LINE');
      message(g, this, 100);
    },
  });
}

/* bar events keep their height between tries: the match hands it in */
function highJump(rng, bar_) {
  const eng = engine(12), barX = 17;
  return base({ eng, x: 0, air: null, kicked: null, bar: bar_, knocked: 0, fall: 0,
    press(b) {
      if (this.done) return;
      if (b !== 'act') { if (!this.air) eng.tap(b); return; }
      if (!this.air) {
        const d = barX - this.x, pos = 1 - clamp(Math.abs(d - 1.5) / 1.3, 0, 1);
        this.air = { u: 0, x0: this.x, d, base: 0.95 + eng.v * 0.125 - (1 - pos) * 0.3, T: 1.0 }; SFX('jump');
      } else if (this.kicked === null && this.air.u > 0.15 && this.air.u < 0.8) {
        this.kicked = Math.abs(this.air.u - 0.46);
        const good = this.kicked < 0.07 ? 0.24 : this.kicked < 0.15 ? 0.14 : 0.05; this.air.bonus = good;
        this.say(good > 0.2 ? 'PERFECT ARCH!' : good > 0.1 ? 'GOOD ARCH' : 'LATE ARCH', good > 0.2 ? '#b6ff3b' : '#ffd23f', 0.6);
      }
    },
    peak() { return this.air.base + (this.air.bonus || 0); },
    update(dt) {
      this.tick(dt);
      if (this.air) {
        const a = this.air, before = a.u; a.u = Math.min(1.25, a.u + dt / a.T);
        this.x = a.x0 + (a.d + 1.7) * Math.min(1, a.u);
        if (!this.done && before < 0.5 && a.u >= 0.5) {
          a.clear = a.d > 0.45 && a.d < 2.8 && this.peak() >= this.bar - 0.004;
          if (!a.clear) { this.knocked = 0.001; SFX('thud'); }
        }
        if (!this.done && a.u >= 1) { if (a.clear) this.finish(+this.bar.toFixed(2), 'CLEARED ' + fmt.m(this.bar)); else this.finish(null, a.d <= 0.45 ? 'TOO CLOSE!' : a.d >= 2.8 ? 'TOO FAR!' : 'BAR DOWN!'); }
      } else if (!this.done) { eng.step(dt, false); this.x += eng.v * dt; if (this.x > barX - 0.3) { this.knocked = 0.001; this.finish(null, 'RAN THROUGH!'); eng.v = 0; } }
      if (this.knocked > 0) this.knocked = Math.min(1, this.knocked + dt * 2.2);
    },
    draw(g, others, me) {
      const cam = (Math.min(this.x, barX - 1) - 4.6) * PPM;
      infield(g, cam, this.t, 'night', this.cheer > 0);
      const gy = 214, PH = 56; /* screen pixels per metre of height */
      g.fillStyle = '#c9523a'; g.fillRect(0, 190, Math.max(0, barX * PPM - cam - 4), 36); g.fillStyle = '#fff'; g.fillRect(0, 224, Math.max(0, barX * PPM - cam - 4), 2);
      const bx = barX * PPM - cam, by = gy - this.bar * PH;
      /* mat */
      g.fillStyle = '#000'; g.fillRect(bx + 6, gy - 31, 114, 33); g.fillStyle = '#2f6bff'; g.fillRect(bx + 8, gy - 29, 110, 29); g.fillStyle = '#5b8cff'; g.fillRect(bx + 8, gy - 29, 110, 6); g.fillStyle = '#1c47b8'; for (let k = 1; k < 5; k++) g.fillRect(bx + 8 + k * 22, gy - 23, 2, 23);
      thick(g, bx + 4, by - 8, bx + 4, gy + 4, '#c8cce8', 4);
      const fall = this.knocked, yb = by + fall * (gy - 30 - by);
      let pose, x = this.x * PPM - cam, y;
      if (this.air) {
        const u = Math.min(1, this.air.u), peakPx = this.peak() * PH + 4;
        const up = u < 0.5 ? Math.sin(u * Math.PI) : Math.sin(u * Math.PI);
        const floor = u < 0.5 ? 31 : 36;
        y = gy - floor - up * Math.max(0, peakPx - floor) - (u > 0.5 ? 0 : 0);
        pose = u < 0.22 ? blend(POSE.takeoff, POSE.flop1, u / 0.22) : u < 0.45 ? blend(POSE.flop1, POSE.flop2, (u - 0.22) / 0.23) : u < 0.62 ? POSE.flop2 : blend(POSE.flop2, POSE.flop3, Math.min(1, (u - 0.62) / 0.3));
        if (this.done && this.endT > 0.8) { pose = this.value === null ? POSE.sad : POSE.cheer; y = gy - 29 - footDrop(pose); }
      } else { pose = this.done ? POSE.sad : eng.v < 0.3 ? POSE.stand : runPose(eng.ph, eng.effort()); y = gy - footDrop(pose); g.fillStyle = '#0005'; g.fillRect(x - 12, gy - 1, 24, 3); }
      athlete(g, me.look, pose, x, y);
      thick(g, bx - 2, yb, bx + 12, yb - 5 + fall * 8, '#ffd23f', 4); thick(g, bx + 12, yb - 5 + fall * 8, bx + 13, gy - 29, '#8a8fb0', 1);
      speedo(g, eng);
      panel(g, VW - 112, 6, 106, 30); text(g, 'BAR', VW - 59, 19, '#ffd23f', 8); text(g, fmt.m(this.bar), VW - 59, 31, '#fff', 8);
      if (!this.air && !this.done) { const d = barX - this.x; distanceTo(g, d, 'BAR'); bar(g, VW / 2 - 60, 150, 120, 6, clamp((5 - d) / 5, 0, 1), '#fff', [(5 - 2.2) / 5, (5 - 0.9) / 5]); }
      else if (this.air && this.kicked === null && !this.done) { bar(g, VW / 2 - 60, 150, 120, 6, this.air.u, '#fff', [0.39, 0.53]); text(g, 'ARCH!', VW / 2, 170, '#ffd23f', 8); }
      message(g, this, 96);
    },
  });
}

function poleVault(rng, bar_) {
  const eng = engine(12.5), box = 24, POLE = 4.6;
  return base({ cancel() {}, eng, x: 0, bar: bar_, plant: null, fly: null, holding: false, knocked: 0,
    press(b) {
      if (this.done) return;
      if (b !== 'act') { if (!this.plant) eng.tap(b); return; }
      if (!this.plant) {
        const d = box - this.x;
        if (d > 4.6) { this.say('TOO EARLY', '#ff6a7a', 0.5); return; }
        const err = Math.abs(d - 3); this.plant = { u: 0, x0: this.x, q: err < 0.45 ? 1 : err < 1 ? 0.93 : err < 1.6 ? 0.82 : 0.6, v: eng.v };
        this.holding = true; SFX('jump');
        this.say(this.plant.q === 1 ? 'PERFECT PLANT' : this.plant.q > 0.8 ? 'GOOD PLANT' : 'BAD PLANT', this.plant.q === 1 ? '#b6ff3b' : '#ffd23f', 0.6);
      }
    },
    release(b) {
      if (b !== 'act' || !this.plant || !this.holding || this.fly || this.done) return; this.holding = false; this.launch(this.plant.u);
    },
    launch(u) {
      const p = this.plant, rq = Math.abs(u - 0.76) < 0.07 ? 1 : Math.abs(u - 0.76) < 0.15 ? 0.94 : 0.8;
      this.say(rq === 1 ? 'GREAT PUSH!' : u < 0.76 ? 'EARLY' : 'LATE', rq === 1 ? '#b6ff3b' : '#ffd23f', 0.6);
      this.fly = { u: 0, peak: 1.6 + p.v * 0.42 * p.q * rq, T: 1.2 }; SFX('throw');
    },
    update(dt) {
      this.tick(dt);
      if (!this.plant) { if (!this.done) { eng.step(dt, false); this.x += eng.v * dt; if (this.x > box - 0.8) { this.finish(null, 'NO PLANT!'); eng.v = 0; } } return; }
      if (!this.fly) {
        const p = this.plant; p.u = Math.min(1, p.u + dt / 0.85); this.x = p.x0 + (box - 0.7 - p.x0) * Math.sin(p.u * Math.PI / 2);
        if (p.u >= 1) { this.holding = false; this.launch(1); }
        return;
      }
      const f = this.fly, before = f.u; f.u = Math.min(1.2, f.u + dt / f.T);
      this.x = box - 0.7 + 2.6 * Math.min(1, f.u);
      if (!this.done && before < 0.45 && f.u >= 0.45) { f.clear = f.peak >= this.bar - 0.004; if (!f.clear) { this.knocked = 0.001; SFX('thud'); } }
      if (!this.done && f.u >= 1) { if (f.clear) this.finish(+this.bar.toFixed(2), 'CLEARED ' + fmt.m(this.bar)); else this.finish(null, 'BAR DOWN!'); }
      if (this.knocked > 0) this.knocked = Math.min(1, this.knocked + dt * 1.8);
    },
    draw(g, others, me) {
      const PH = 27, gy = 222;
      const cam = (Math.min(this.x, box - 2) - 4.6) * PPM;
      infield(g, cam, this.t, 'morn', this.cheer > 0);
      const bx = box * PPM - cam;
      g.fillStyle = '#c9523a'; g.fillRect(0, 204, Math.max(0, bx - 4), 30); g.fillStyle = '#fff'; g.fillRect(0, 232, Math.max(0, bx - 4), 2);
      const by = gy - this.bar * PH, fall = this.knocked, yb = by + fall * (gy - 40 - by);
      g.fillStyle = '#000'; g.fillRect(bx + 2, gy - 37, 124, 39); g.fillStyle = '#d61f45'; g.fillRect(bx + 4, gy - 35, 120, 35); g.fillStyle = '#ff5a70'; g.fillRect(bx + 4, gy - 35, 120, 7); g.fillStyle = '#8f0f2c'; for (let k = 1; k < 5; k++) g.fillRect(bx + 4 + k * 24, gy - 28, 2, 28);
      thick(g, bx + 22, by - 6, bx + 22, gy + 4, '#c8cce8', 4);
      let pose, x = this.x * PPM - cam, y, pole = null;
      if (this.fly) {
        const u = Math.min(1, this.fly.u), peakPx = this.fly.peak * PH + 5;
        y = gy - 40 - Math.sin(u * Math.PI * (u < 0.45 ? 1.11 : 1) ) * (peakPx - 40);
        if (u >= 0.45) y = gy - 40 - Math.max(0, Math.cos((u - 0.45) / 0.55 * Math.PI / 2)) * (peakPx - 40);
        pose = u < 0.2 ? blend(POSE.hang, P({ rot: -2.6, aN: [2.9, 0], aF: [2.8, 0], lN: [0.2, 0.2], lF: [0, 0.3] }), u / 0.2) : u < 0.5 ? P({ rot: -3.3, lean: 0.4, aN: [1.6, 0], aF: [1.4, 0], lN: [1.3, 0.3], lF: [1.0, 0.4] }) : blend(POSE.flop1, POSE.flop3, Math.min(1, (u - 0.5) * 2.2));
        if (this.done && this.endT > 0.8) { pose = this.value === null ? POSE.sad : POSE.cheer; y = gy - 35 - footDrop(pose); }
        if (u < 0.3) pole = [bx - 2, gy, x + 8, gy - 100 - u * 60];
        else pole = [bx - 2, gy, bx - 40 - (u - 0.3) * 90, gy - Math.max(2, 120 - (u - 0.3) * 200)];
        athlete(g, me.look, pose, x, y);
      } else if (this.plant) {
        const u = this.plant.u; pose = blend(POSE.takeoff, P({ lean: -0.5, aN: [2.9, 0.1], aF: [2.5, 0.3], lN: [1.2, 1.9], lF: [0.9, 1.7], rot: -0.6 }), u);
        y = gy - 33 - u * 58;
        const j = athlete(g, me.look, pose, x, y); pole = [bx - 2, gy, j.handN[0], j.handN[1], u];
      } else {
        pose = this.done ? POSE.sad : eng.v < 0.3 ? P({ aN: [0.6, 1.2], aF: [0.2, 1.4] }) : Object.assign(runPose(eng.ph, eng.effort()), { aN: [-0.3, 1.7], aF: [0.8, 1.1] });
        g.fillStyle = '#0005'; g.fillRect(x - 12, gy - 1, 24, 3);
        const j = standing(g, me.look, pose, x, gy);
        const near = clamp((8 - (box - this.x)) / 6, 0, 1), a = 0.95 * (1 - near) - 0.05, [hx, hy] = j.handN;
        pole = [hx - Math.cos(a) * 26, hy + Math.sin(a) * 26, hx + Math.cos(a) * 100, hy - Math.sin(a) * 100];
      }
      if (pole) {
        const [x0, y0, x1, y1, bend] = pole;
        if (bend) { const mx = (x0 + x1) / 2 + Math.sin(bend * Math.PI) * 34, my = (y0 + y1) / 2; let px_ = x0, py = y0; for (let k = 1; k <= 12; k++) { const t = k / 12, nx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, ny = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1; thick(g, px_, py, nx, ny, '#ffe45c', 3); px_ = nx; py = ny; } }
        else thick(g, x0, y0, x1, y1, '#ffe45c', 3);
      }
      thick(g, bx + 16, yb, bx + 30, yb - 4 + fall * 6, '#b6ff3b', 4);
      speedo(g, eng);
      panel(g, VW - 112, 6, 106, 30); text(g, 'BAR', VW - 59, 19, '#ffd23f', 8); text(g, fmt.m(this.bar), VW - 59, 31, '#fff', 8);
      if (!this.plant && !this.done) { const d = box - this.x; distanceTo(g, d, 'BOX'); bar(g, VW / 2 - 60, 150, 120, 6, clamp((8 - d) / 8, 0, 1), '#fff', [(8 - 3.5) / 8, (8 - 2.5) / 8]); text(g, 'PLANT IN THE GREEN, AND HOLD', VW / 2, 170, '#fff', 7); }
      else if (this.plant && !this.fly) { bar(g, VW / 2 - 60, 150, 120, 8, this.plant.u, '#fff', [0.69, 0.83]); text(g, 'LET GO IN THE GREEN', VW / 2, 172, '#ffd23f', 7); }
      message(g, this, 96);
    },
  });
}

function hammer(rng) {
  const eng = engine(13);
  return base({ eng, x: 0, a: Math.PI, turns: 0, fly: null, dist: 0,
    press(b) {
      if (this.done || this.fly) return;
      if (b !== 'act') return eng.tap(b);
      const s = clamp(eng.v / 13, 0, 1);
      if (s < 0.15) return this.say('SPIN FIRST!', '#ffd23f', 0.6);
      /* 0 is straight down the field; the sector is 55 degrees either side */
      const err = Math.atan2(Math.sin(this.a), Math.cos(this.a));
      if (Math.abs(err) > 0.96) return this.finish(null, 'INTO THE NET!');
      const acc = 1 - 0.16 * Math.abs(err) / 0.96;
      this.dist = s * 106 * acc; this.fly = { u: 0, T: 1.2 + this.dist / 60 }; SFX('throw');
      if (Math.abs(err) < 0.2) this.say('DEAD CENTRE!', '#b6ff3b', 0.8);
    },
    update(dt) {
      this.tick(dt);
      if (this.fly) { eng.v *= Math.exp(-dt * 2); this.a += dt * eng.v * 0.5; if (!this.done) { this.fly.u = Math.min(1, this.fly.u + dt / this.fly.T); if (this.fly.u >= 1) { SFX('thud'); this.finish(+this.dist.toFixed(2), fmt.m(this.dist)); } } return; }
      if (this.done) return;
      eng.step(dt, false);
      const w = eng.v > 0.3 ? 1.5 + eng.v * 0.85 : 0, before = this.a;
      this.a += w * dt;
      if (Math.floor(before / (Math.PI * 2)) !== Math.floor(this.a / (Math.PI * 2))) { this.turns++; SFX('whoosh'); if (this.turns > 9) this.finish(null, 'TOO DIZZY!'); }
    },
    draw(g, others, me) {
      const f = this.fly, follow = f && f.u > 0.1;
      const S = 5, hx = f ? this.dist * f.u : 0;
      const cam = follow ? Math.max(0, hx * S - 200) : 0;
      infield(g, cam * 0.6, this.t, 'night', this.cheer > 0 || !!f);
      const cx = 130 - cam, gy = 212;
      for (let m = 20; m <= 90; m += 10) { const x = 130 + m * S - cam; if (x > 60 && x < VW + 20) { g.fillStyle = '#ffffff77'; g.fillRect(x, 160, 1, 80); text(g, m + 'm', x, 252, '#fff', 7); } }
      if (cx > -90) {
        for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; g.fillStyle = '#d8d8e8'; g.fillRect(cx + Math.cos(a) * 46, gy + Math.sin(a) * 13, 3, 2); }
        g.fillStyle = '#7a7a90'; for (let y = gy - 14; y <= gy + 14; y++) { const w = 44 * Math.sqrt(Math.max(0, 1 - ((y - gy) / 13) ** 2)); if (w) g.fillRect(cx - w, y, w * 2, 1); }
        /* the net behind */
        g.fillStyle = '#c8cce844'; for (let x = cx - 100; x <= cx - 40; x += 8) g.fillRect(x, 130, 1, 96); for (let y = 130; y < 226; y += 8) g.fillRect(cx - 100, y, 60, 1);
        const c = Math.cos(this.a), sn = Math.sin(this.a), face = c >= 0 ? 1 : -1;
        const pose = this.done && this.endT > 0.6 ? (this.value === null ? POSE.sad : POSE.cheer) : f ? P({ lean: -0.3, head: -0.3, aN: [2.4, 0.2], aF: [2.1, 0.3], lN: [0.5, 0.2], lF: [-0.6, 0.3] }) : P({ lean: -0.22, head: 0.15, aN: [1.5, 0.05], aF: [1.35, 0.15], lN: [0.55, 0.7], lF: [-0.5, 0.5] });
        const ball = [cx + c * 52, gy - 34 + sn * 17];
        const drawMan = () => standing(g, me.look, pose, cx, gy, f ? 1 : face);
        const wire = (hand) => { thick(g, hand[0], hand[1], ball[0], ball[1], '#c8cce8', 1); disc(g, ball[0], ball[1], 6, '#000'); disc(g, ball[0], ball[1], 4, '#8a93c8'); disc(g, ball[0] - 1, ball[1] - 1, 1, '#fff'); };
        if (f) drawMan(); else if (sn < 0) { const hand = [cx + face * 18, gy - 40]; wire(hand); drawMan(); } else { const j = drawMan(); wire(j.handN); }
      }
      if (f && f.u > 0.01) { const x = 130 + hx * S - cam, y = 180 - Math.sin(f.u * Math.PI) * 110 + f.u * 36; disc(g, x, y, 5, '#000'); disc(g, x, y, 3, '#c8ccf0'); g.fillStyle = '#0006'; g.fillRect(x - 5, 214, 10, 3); panel(g, VW / 2 - 50, 30, 100, 20); text(g, (this.dist * f.u).toFixed(1) + ' m', VW / 2, 44, '#ffd23f', 8); }
      speedo(g, eng, 'SPIN');
      if (!f && !this.done) {
        /* the compass: let go while the needle is in the green wedge */
        const ox = VW - 48, oy = 48; panel(g, VW - 82, 14, 68, 68);
        for (let a = -0.96; a <= 0.96; a += 0.08) for (let r = 12; r < 28; r += 3) { g.fillStyle = Math.abs(a) < 0.3 ? '#b6ff3b' : '#2f9e47'; g.fillRect(ox + Math.cos(a) * r, oy + Math.sin(a) * r, 2, 2); }
        thick(g, ox, oy, ox + Math.cos(this.a) * 29, oy + Math.sin(this.a) * 29, '#fff', 2); disc(g, ox, oy, 3, '#ffd23f');
        text(g, `TURNS ${this.turns}/9`, VW - 48, 96, '#cfe', 7);
      }
      message(g, this, 100);
    },
  });
}

/* ---------- the pool: rhythm, not speed, and remember to breathe ---------- */
const BEAT = 0.34;
function swim(rng) {
  return base({ x: 0, v: 0, gun: 2.2 + rng() * 1.4, go: false, falses: 0, clock: 0, q: 0.3, since: 0, air: 1, breath: 0, lastB: null, fb: '', fbT: 0, ph: 0, eng: { E: 0, v: 0 },
    press(b) {
      if (this.done) return;
      if (!this.go) { if (this.t > 1.1) falseStart(this); return; }
      if (b === 'act') { if (this.breath <= 0) { this.breath = 0.34; this.air = Math.min(1, this.air + 0.45); SFX('breath'); } return; }
      const gap = this.since; this.since = 0;
      const err = Math.abs(gap - BEAT), good = b !== this.lastB ? clamp(1 - Math.max(0, err - 0.045) / 0.2, 0, 1) : 0; this.lastB = b;
      this.q += (good - this.q) * 0.38; this.ph += Math.PI;
      this.fb = good > 0.85 ? 'SMOOTH' : gap < BEAT ? 'TOO FAST' : 'TOO SLOW'; this.fbT = 0.4; SFX('splash');
    },
    update(dt) {
      this.tick(dt); this.fbT -= dt;
      if (!startGun(this, dt)) return;
      this.since += dt; if (this.breath > 0) this.breath -= dt;
      if (this.done) { this.v *= Math.exp(-dt * 3); this.x = Math.min(50, this.x + this.v * dt); return; }
      this.clock += dt; this.air = Math.max(0, this.air - dt * 0.15);
      if (this.since > 0.7) this.q *= Math.exp(-dt * 2);
      const tired = this.air > 0.25 ? 1 : 0.55 + this.air * 1.8;
      const want = (0.9 + 1.75 * this.q) * tired * (this.breath > 0 ? 0.92 : 1) + Math.max(0, 2.2 - this.clock * 1.6);
      this.v += (want - this.v) * Math.min(1, dt * 4); this.x += this.v * dt;
      if (this.x >= 50) this.finish(+this.clock.toFixed(2), fmt.s(this.clock));
      else if (this.clock > 60) this.finish(null, 'TIME LIMIT');
    },
    state() { return { x: this.x, ph: this.ph + this.t * 0.001, go: this.go, t: this.t, since: this.since, breath: this.breath, done: this.done, value: this.value }; },
    draw(g, others, me) {
      const S = 26, cam = clamp((this.camX ?? this.x) * S - 170, -60, 50 * S - VW + 40);
      stadium(g, cam * 0.5, this.t, 'night', this.cheer > 0 || this.x > 38);
      g.fillStyle = '#d8e4f0'; g.fillRect(0, 128, VW, 14); g.fillStyle = '#0f6fae'; g.fillRect(0, 142, VW, VH - 142);
      for (let y = 148; y < VH; y += 9) for (let k = 0; k < 14; k++) { const x = ((k * 47 + y * 3 + Math.sin(this.t * 2 + y) * 6 - cam) % 620 + 620) % 620 - 40; g.fillStyle = '#2b93d0'; g.fillRect(x, y, 16, 1); }
      for (const y of [150, 184, 218, 254]) for (let x = -(cam % 14); x < VW; x += 14) { g.fillStyle = (((x + cam) / 14) | 0) % 6 < 3 ? '#ff4d5e' : '#fff'; g.fillRect(x, y, 9, 3); }
      for (let m = 10; m < 50; m += 10) text(g, String(m), m * S - cam, 139, '#24406a', 7);
      g.fillStyle = '#ffd23f'; g.fillRect(50 * S - cam + 30, 142, 8, VH); g.fillStyle = '#d8e4f0'; g.fillRect(-60 - cam, 142, 60, VH);
      const all = [{ look: me.look, s: this.state(), lane: 2, tag: me.tag }, ...others.map((o, k) => ({ look: o.look, s: o.state, lane: k, tag: o.tag }))].sort((a, b) => a.lane - b.lane);
      for (const r of all) swimmer(g, r, r.s.x * S - cam, [168, 202, 236][r.lane], this.t);
      panel(g, VW - 118, 6, 112, 18); text(g, this.clock.toFixed(2), VW - 14, 19, '#b6ff3b', 8, 'right'); text(g, 'TIME', VW - 110, 19, '#ffd23f', 8, 'left');
      panel(g, 6, 6, 112, 30); text(g, 'AIR', 10, 19, '#ffd23f', 7, 'left'); bar(g, 40, 12, 72, 7, this.air, this.air < 0.3 ? '#ff4d7d' : '#35e6e0'); text(g, 'RHY', 10, 31, '#ffd23f', 7, 'left'); bar(g, 40, 24, 72, 7, this.q, this.q > 0.8 ? '#b6ff3b' : '#ffd23f');
      /* the metronome: stroke as the two marks meet */
      if (this.go && !this.done) {
        const u = clamp(this.since / BEAT, 0, 1.6), cx = VW / 2; panel(g, cx - 72, 32, 144, 14);
        g.fillStyle = '#b6ff3b'; g.fillRect(cx - 8, 33, 16, 12);
        g.fillStyle = '#fff'; g.fillRect(cx - 68 + u * 68 - 2, 34, 4, 10); g.fillRect(cx + 68 - u * 68 - 2, 34, 4, 10);
        if (this.fbT > 0) text(g, this.fb, cx, 60, this.fb === 'SMOOTH' ? '#b6ff3b' : '#ffd23f', 8);
        if (this.air < 0.4) text(g, 'BREATHE!', cx, 74, '#ff4d7d', 10);
      }
      message(g, this, 100);
    },
  });
}
function swimmer(g, r, x, y, t) {
  const s = r.s, look = r.look;
  if (!s.go) { const p = s.t < 1.1 ? P({}) : P({ lean: 1.6, head: -1.2, aN: [0.4, 0.1], aF: [0.3, 0.1], lN: [0.5, 1.0], lF: [0.35, 0.9] }); g.fillStyle = '#9ab0c8'; g.fillRect(x - 20, y - 6, 24, 10); athlete(g, Object.assign({}, look, { band: null }), p, x - 8, y - 6 - footDrop(p), 1, 0.85); text(g, r.tag, x - 8, y - 56, '#ffd23f', 7); return; }
  const stroke = s.ph, br = s.breath > 0;
  const p = P({ lean: 1.45, head: br ? -0.2 : -1.0, aN: [Math.PI / 2 + stroke % (Math.PI * 2) + t * 0, 0.15], aF: [Math.PI / 2 + (stroke + Math.PI) % (Math.PI * 2), 0.15], lN: [-1.45 + Math.sin(t * 17) * 0.22, 0.2], lF: [-1.45 - Math.sin(t * 17) * 0.22, 0.2] });
  p.aN = [1.6 - stroke + t * 0.0 - (s.done ? 0 : Math.min(1, s.since / BEAT) * Math.PI), 0.2]; p.aF = [p.aN[0] + Math.PI, 0.2];
  athlete(g, look, p, x - 18, y - 4, 1, 0.85);
  g.fillStyle = '#0f6faecc'; g.fillRect(x - 60, y + 1, 86, 12);
  g.fillStyle = '#e8fbff'; for (let k = 0; k < 14; k++) { const u = rnd(k + ((t * 14) | 0)); g.fillRect(x - 50 - u * 26, y - 3 + rnd(k * 7 + ((t * 14) | 0)) * 7, 3, 2); if (k < 7) g.fillRect(x - 40 + u * 56, y - 1 + (k % 3), 4, 1); }
  text(g, r.tag, x - 16, y - 24, '#ffd23f', 7);
}

/* ---------- aiming events ---------- */
function archery(rng) {
  const R = 74;
  const newWind = () => [(rng() - 0.5) * 2 * 26, (rng() - 0.5) * 10];
  return base({ cancel() { this.hold = -1; }, n: 0, total: 0, hits: [], cx: -26, cy: 22, hold: -1, wind: newWind(), flying: 0, shot: null, last: '',
    press(b) { if (this.done || this.flying > 0 || b !== 'act') return; this.hold = 0; SFX('draw'); },
    release(b) {
      if (b !== 'act' || this.hold < 0 || this.done) return;
      const weak = this.hold < 0.5 ? (0.5 - this.hold) * 90 : 0; const h = this.hold; this.hold = -1;
      if (h < 0.15) return;
      const s = this.sway(h);
      this.shot = [this.cx + s[0] + this.wind[0], this.cy + s[1] + this.wind[1] + weak]; this.flying = 0.32; SFX('arrow');
    },
    sway(h) { const calm = h < 0 ? 1.6 : h < 1 ? 1.6 - h * 1.3 : h < 2.6 ? 0.3 : 0.3 + (h - 2.6) * 2.4; return [Math.sin(this.t * 2.3) * 7 * calm + Math.sin(this.t * 5.1) * 2 * calm, Math.cos(this.t * 1.7) * 6 * calm]; },
    update(dt) {
      this.tick(dt); if (this.done) return;
      this.cx = clamp(this.cx + this.aim.x * 62 * dt, -100, 100); this.cy = clamp(this.cy + this.aim.y * 62 * dt, -80, 80);
      if (this.hold >= 0) { this.hold += dt; if (this.hold > 4) { this.hold = -1; this.say('ARM TIRED, AGAIN', '#ffd23f', 0.8); } }
      if (this.flying > 0) { this.flying -= dt; if (this.flying <= 0) {
        const d = Math.hypot(this.shot[0], this.shot[1]), pts = d > R ? 0 : 10 - Math.floor(d / (R / 10));
        this.hits.push(this.shot); this.total += pts; this.n++; this.last = pts >= 9 ? 'BULLSEYE ' + pts : pts ? '+' + pts : 'MISS';
        this.say(this.last, pts >= 9 ? '#b6ff3b' : pts ? '#ffd23f' : '#ff6a7a', 0.9); SFX(pts ? 'thock' : 'foul'); if (pts >= 9) this.cheer = 1.2;
        this.wind = newWind(); this.cx = (rng() - 0.5) * 60; this.cy = (rng() - 0.5) * 50;
        if (this.n >= 6) this.finish(this.total, this.total + ' POINTS');
      } }
    },
    draw(g, others, me) {
      stadium(g, 0, this.t, 'morn', this.cheer > 0); grass(g, 128, VH, 0);
      const ox = 300, oy = 132;
      thick(g, ox - 40, oy + 50, ox - 64, oy + 104, '#8a5a2b', 5); thick(g, ox + 40, oy + 50, ox + 64, oy + 104, '#8a5a2b', 5);
      disc(g, ox, oy, R + 8, '#000'); disc(g, ox, oy, R + 6, '#e8c27a');
      const cols = ['#fff', '#fff', '#222', '#222', '#2f8cff', '#2f8cff', '#e0322f', '#e0322f', '#ffd23f', '#ffd23f'];
      for (let k = 0; k < 10; k++) { const r = Math.round(R * (10 - k) / 10); disc(g, ox, oy, r, cols[k]); }
      for (let k = 1; k < 10; k += 2) for (let a = 0; a < 6.28; a += 0.04) { g.fillStyle = '#0004'; g.fillRect(ox + Math.cos(a) * R * k / 10, oy + Math.sin(a) * R * k / 10, 1, 1); }
      for (const h of this.hits) { if (Math.hypot(h[0], h[1]) > R + 8) continue; thick(g, ox + h[0], oy + h[1], ox + h[0] - 9, oy + h[1] + 7, '#3a1c6e', 2); disc(g, ox + h[0], oy + h[1], 2, '#000'); g.fillStyle = '#b6ff3b'; g.fillRect(ox + h[0] - 11, oy + h[1] + 6, 4, 4); }
      const pose = this.done ? (this.total ? POSE.cheer : POSE.sad) : P({ lean: -0.02, aN: this.hold >= 0 ? [-1.45, 3.0] : [0.7, 0.8], aF: [1.57, 0.02], lN: [0.32, 0.03], lF: [-0.32, 0.03] });
      const j = standing(g, me.look, pose, 76, 240, 1, 1.5);
      if (!this.done) { const [bx, by] = j.handF; for (let a = -1.2; a <= 1.2; a += 0.04) { g.fillStyle = '#8a3a10'; g.fillRect(bx - 12 + Math.cos(a) * 14, by + Math.sin(a) * 40, 3, 3); } const pull = this.hold >= 0 ? j.handN : [bx - 7, by]; thick(g, bx - 7, by - 37, pull[0], pull[1], '#eee', 1); thick(g, pull[0], pull[1], bx - 7, by + 37, '#eee', 1); if (this.hold >= 0) thick(g, pull[0], pull[1], bx + 8, by - 1, '#ffd23f', 2); }
      if (!this.done && this.flying <= 0) {
        const s = this.sway(this.hold), x = ox + this.cx + s[0], y = oy + this.cy + s[1];
        g.fillStyle = '#000'; g.fillRect(x - 11, y - 1, 23, 4); g.fillRect(x - 1, y - 11, 4, 23); g.fillStyle = '#b6ff3b'; g.fillRect(x - 10, y, 7, 2); g.fillRect(x + 4, y, 7, 2); g.fillRect(x, y - 10, 2, 7); g.fillRect(x, y + 4, 2, 7);
      }
      if (this.flying > 0) { const u = 1 - this.flying / 0.32, x = 110 + (ox + this.shot[0] - 110) * u, y = 170 + (oy + this.shot[1] - 170) * u - Math.sin(u * Math.PI) * 24; thick(g, x - 22, y + 3, x, y, '#ffd23f', 2); }
      panel(g, VW - 92, 6, 86, 42); text(g, `ARROW ${Math.min(6, this.n + 1)}/6`, VW - 49, 20, '#ffd23f', 7); text(g, String(this.total), VW - 49, 40, '#fff', 14);
      const wx = Math.round(this.wind[0] / 3), wy = Math.round(this.wind[1] / 3); panel(g, 6, 6, 118, 42); text(g, 'WIND', 36, 20, '#ffd23f', 7); text(g, `${wx > 0 ? '▶' : '◀'}${Math.abs(wx)} ${wy > 0 ? '▼' : '▲'}${Math.abs(wy)}`, 36, 38, '#fff', 8);
      const fx = 96, fy = 28; thick(g, fx, fy, fx + this.wind[0] * 0.8, fy + this.wind[1] * 1.4, '#35e6e0', 2); disc(g, fx + this.wind[0] * 0.8, fy + this.wind[1] * 1.4, 2, '#fff');
      if (this.hold >= 0) { bar(g, 180, 250, 120, 7, this.hold / 3.2, this.hold > 2.6 ? '#ff4d7d' : this.hold >= 1 ? '#b6ff3b' : '#ffd23f'); text(g, this.hold < 1 ? 'DRAWING...' : this.hold > 2.6 ? 'SHAKING!' : 'STEADY', 240, 246, '#fff', 7); }
      message(g, this, 228);
    },
  });
}

function skeet(rng) {
  const plan = []; let at = 1.6;
  for (let k = 0; k < 12;) { const double = k >= 6 && k % 3 === 0; const side = rng() < 0.5 ? 1 : -1; for (let j = 0; j < (double ? 2 : 1) && k < 12; j++, k++) plan.push({ at, side: j ? -side : side, vx: 92 + rng() * 40 + k * 3, vy: -(118 + rng() * 40) }); at += 2.7; }
  return base({ plan, clays: [], next: 0, hit: 0, pending: [], shells: 2, cx: VW / 2, cy: 110, flash: 0, bits: [], reload: 0,
    press(b) {
      if (this.done || b !== 'act') return;
      if (this.shells <= 0) return SFX('click');
      this.shells--; this.flash = 0.12; SFX('shot');
      this.pending.push({ x: this.cx, y: this.cy, t: 0.08 });
    },
    land(at) {
      let best = null, bd = 17;
      for (const c of this.clays) if (!c.gone) { const d = Math.hypot(c.x - at.x, c.y - at.y); if (d < bd) { bd = d; best = c; } }
      if (best) { best.gone = true; this.hit++; SFX('break'); for (let k = 0; k < 14; k++) this.bits.push({ x: best.x, y: best.y, vx: (rnd(k + this.t) - 0.5) * 150, vy: (rnd(k * 3 + this.t) - 0.7) * 120, l: 0.6 }); if (this.hit % 4 === 0) this.cheer = 1; }
    },
    update(dt) {
      this.tick(dt); this.flash -= dt;
      for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 260 * dt; b.l -= dt; }
      this.bits = this.bits.filter((b) => b.l > 0);
      if (this.done) return;
      for (const s of this.pending) if ((s.t -= dt) <= 0) this.land(s);
      this.pending = this.pending.filter((s) => s.t > 0);
      this.cx = clamp(this.cx + this.aim.x * 190 * dt, 8, VW - 8); this.cy = clamp(this.cy + this.aim.y * 190 * dt, 40, 200);
      while (this.next < plan.length && this.t >= plan[this.next].at) { const p = plan[this.next++]; if (!this.clays.some((c) => !c.gone)) this.shells = 2; else this.shells = Math.min(3, this.shells + 1); this.clays.push({ x: p.side > 0 ? 18 : VW - 18, y: 196, vx: p.vx * p.side, vy: p.vy, gone: false }); SFX('pull'); }
      for (const c of this.clays) if (!c.gone) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 62 * dt; if (c.y > 206 || c.x < -10 || c.x > VW + 10) c.gone = true; }
      if (this.next >= plan.length && !this.pending.length && this.clays.every((c) => c.gone) && this.bits.length === 0) this.finish(this.hit, this.hit + ' OF 12');
    },
    draw(g, others, me) {
      sky(g, 'dusk', 205);
      for (let k = 0; k < 2; k++) { g.fillStyle = k ? '#2a5a3a' : '#4a3a6e'; for (let x = 0; x < VW; x += 3) { const h = 26 + Math.sin(x * 0.014 + k * 2) * 16 + Math.sin(x * 0.047 + k) * 6 - k * 10; g.fillRect(x, 200 - h, 3, h + 10); } }
      grass(g, 196, VH, 0);
      for (const x of [2, VW - 34]) { g.fillStyle = '#000'; g.fillRect(x, 182, 32, 26); g.fillStyle = '#b55a10'; g.fillRect(x + 2, 184, 28, 22); g.fillStyle = '#3a1c00'; g.fillRect(x + 10, 188, 12, 8); }
      for (const c of this.clays) if (!c.gone) { g.fillStyle = '#000'; g.fillRect(c.x - 7, c.y - 3, 14, 7); g.fillStyle = '#ff7a2b'; g.fillRect(c.x - 6, c.y - 2, 12, 5); g.fillStyle = '#ffd23f'; g.fillRect(c.x - 4, c.y - 3, 8, 2); }
      g.fillStyle = '#ffb35c'; for (const b of this.bits) g.fillRect(b.x, b.y, 3, 3);
      const ang = Math.atan2(200 - this.cy, this.cx - 240), face = this.cx >= 240 ? 1 : -1;
      const elev = Math.atan2(214 - this.cy, Math.abs(this.cx - 240) + 30);
      const pose = this.done ? (this.hit > 5 ? POSE.cheer : POSE.sad) : P({ lean: 0.1 - elev * 0.2, head: -elev * 0.4, aN: [0.9 + elev * 0.8, 1.6], aF: [1.57 + elev * 0.9, 0.1], lN: [0.45, 0.15], lF: [-0.4, 0.1] });
      const j = standing(g, me.look, pose, 240, 258, face, 1.15);
      if (!this.done) { const [hx, hy] = j.handF, dx = this.cx - hx, dy = this.cy - hy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; thick(g, hx - ux * 26, hy - uy * 26, hx - ux * 8, hy - uy * 8, '#8a5a2b', 5); thick(g, hx - ux * 8, hy - uy * 8, hx + ux * 20, hy + uy * 20, '#2a2a3c', 4); thick(g, hx - ux * 6, hy - uy * 6 - 1, hx + ux * 20, hy + uy * 20 - 1, '#8a93c8', 1); if (this.flash > 0) { disc(g, hx + ux * 26, hy + uy * 26, 7, '#ffd23f'); disc(g, hx + ux * 26, hy + uy * 26, 3, '#fff'); } }
      const x = this.cx, y = this.cy;
      for (let a = 0; a < 6.28; a += 0.3) { g.fillStyle = '#000'; g.fillRect(x + Math.cos(a) * 14 - 1, y + Math.sin(a) * 14 - 1, 3, 3); g.fillStyle = this.shells ? '#fff' : '#ff4d7d'; g.fillRect(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 1, 1); }
      g.fillStyle = '#b6ff3b'; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
      panel(g, VW - 92, 6, 86, 30); text(g, 'HITS', VW - 49, 19, '#ffd23f', 7); text(g, `${this.hit}/12`, VW - 49, 31, '#fff', 8);
      panel(g, 6, 6, 86, 30); text(g, 'SHELLS', 49, 19, '#ffd23f', 7); for (let k = 0; k < this.shells; k++) { g.fillStyle = '#e0322f'; g.fillRect(32 + k * 12, 22, 7, 10); g.fillStyle = '#ffd23f'; g.fillRect(32 + k * 12, 30, 7, 3); }
      text(g, `CLAY ${this.next}/12`, VW / 2, 16, '#fff', 8);
      message(g, this, 60);
    },
  });
}

/* ---------- weightlifting: pull, catch, drive, jerk, hold ---------- */
function lifting(rng, kg) {
  return base({ kg, stage: 0, m: 0.1, mark: 0, dir: 1, tilt: 0, tv: 0, held: 0, left: 6, strain: 0,
    press(b) {
      if (this.done) return;
      if (this.stage === 0 || this.stage === 2) { if (b !== 'act') { this.m += 0.085 * (b !== this.lastB ? 1 : 0.55); this.lastB = b; this.strain = 0.15; if (this.m >= 1) { this.stage++; this.mark = 0; this.dir = 1; this.left = 6; SFX('lift'); } } return; }
      if ((this.stage === 1 || this.stage === 3) && b === 'act') {
        const w = 0.13 - (this.kg - 150) * 0.0004;
        if (Math.abs(this.mark - 0.5) <= w) { this.stage++; this.m = 0.1; this.left = 6; SFX('clank'); this.say(this.stage === 2 ? 'CLEAN!' : 'UP!', '#b6ff3b', 0.7); }
        else this.finish(null, this.stage === 1 ? 'MISSED THE CATCH' : 'MISSED THE JERK');
      }
    },
    update(dt) {
      this.tick(dt); this.strain -= dt; if (this.done) return;
      if (this.stage === 0 || this.stage === 2) { this.m = Math.max(0, this.m - dt * Math.max(0.12, this.kg * 0.0057 - 0.54)); this.left -= dt; if (this.left <= 0) this.finish(null, 'TOO HEAVY!'); }
      else if (this.stage === 1 || this.stage === 3) { this.mark += this.dir * dt * (0.95 + (this.kg - 120) * 0.004); if (this.mark >= 1) { this.mark = 1; this.dir = -1; } if (this.mark <= 0) { this.mark = 0; this.dir = 1; } this.left -= dt; if (this.left <= 0) this.finish(null, 'DROPPED IT'); }
      else {
        const wob = 0.9 + (this.kg - 120) * 0.008;
        this.tv += (this.tilt * 1.4 + Math.sin(this.t * 3.1) * wob + Math.sin(this.t * 7.7) * wob * 0.5) * dt - this.aim.x * 4.2 * dt;
        this.tv *= Math.exp(-dt * 1.2); this.tilt += this.tv * dt; this.held += dt;
        if (Math.abs(this.tilt) > 0.55) this.finish(null, 'LOST BALANCE');
        else if (this.held >= 2.4) this.finish(this.kg, this.kg + ' KG GOOD LIFT!');
      }
    },
    draw(g, others, me) {
      g.fillStyle = '#120a2e'; g.fillRect(0, 0, VW, VH);
      const beat = this.cheer > 0 ? (this.t * 8 | 0) % 2 : 0;
      if (!crowdA) stadium(g, 0, 0, 'night', false);
      g.drawImage(crowdA, 0, 96 - beat * 2); g.fillStyle = '#05020fb0'; g.fillRect(0, 92, VW, 70);
      for (const x of [70, 410]) for (let y = 0; y < 200; y += 2) { g.fillStyle = 'rgba(255,240,180,0.07)'; g.fillRect(x - 8 - y * 0.25 + (x < 240 ? y * 0.6 : -y * 0.6), y, 16 + y * 0.5, 2); }
      g.fillStyle = '#b51f4a'; g.fillRect(0, 30, 34, 128); g.fillRect(VW - 34, 30, 34, 128); g.fillStyle = '#7a0f30'; for (let x = 4; x < 34; x += 9) { g.fillRect(x, 30, 3, 128); g.fillRect(VW - 34 + x, 30, 3, 128); }
      g.fillStyle = '#000'; g.fillRect(96, 222, 288, 30); g.fillStyle = '#c28a4a'; g.fillRect(98, 224, 284, 14); g.fillStyle = '#8a5a2b'; g.fillRect(98, 238, 284, 12); g.fillStyle = '#a8743a'; for (let x = 98; x < 382; x += 24) g.fillRect(x, 224, 2, 14);
      const gy = 226, sc = 1.6, j0 = Math.sin(this.t * 40) * (this.strain > 0 ? 1.4 : 0);
      const squatLow = P({ lean: 0.75, head: -0.55, aN: [0.05, 0.02], aF: [-0.1, 0.02], lN: [1.55, 2.35], lF: [1.3, 2.2] });
      const rack = P({ lean: 0.02, aN: [0.55, 2.55], aF: [0.45, 2.6], lN: [0.35, 0.3], lF: [-0.3, 0.2] });
      const front = P({ lean: 0.12, aN: [0.55, 2.55], aF: [0.45, 2.6], lN: [1.45, 2.4], lF: [1.25, 2.3] });
      const jerk = P({ lean: 0.04, aN: [3.0, 0.12], aF: [2.85, 0.2], lN: [0.75, 0.65], lF: [-0.65, 0.35] });
      const lock = P({ lean: -0.02, aN: [2.98, 0.14], aF: [2.86, 0.2], lN: [0.3, 0.05], lF: [-0.3, 0.05] });
      let pose;
      if (this.done) pose = this.value !== null ? (this.endT < 1 ? lock : POSE.cheer) : POSE.sad;
      else if (this.stage === 0) pose = blend(squatLow, P({ lean: 0.1, aN: [0.1, 0.05], aF: [0, 0.05] }), this.m);
      else if (this.stage === 1) pose = front;
      else if (this.stage === 2) pose = blend(front, rack, this.m);
      else if (this.stage === 3) pose = rack;
      else pose = blend(jerk, lock, clamp(this.held, 0, 1));
      const j = standing(g, me.look, pose, 240 + j0, gy, 1, sc);
      let bx = (j.handN[0] + j.handF[0]) / 2, by = (j.handN[1] + j.handF[1]) / 2;
      if (this.done && (this.value === null || this.endT >= 1)) { bx = 310; by = gy - 15; }
      else if (this.stage === 0 && !this.done) by = Math.min(by, gy - 15);
      const tilt = this.stage === 4 && !this.done ? this.tilt * 26 : 0, size = 12 + Math.min(8, (this.kg - 120) / 14);
      const x0 = bx - 52, x1 = bx + 52;
      thick(g, x0, by - tilt, x1, by + tilt, '#c8cce8', 3);
      for (const [x, y, s] of [[x0 + 6, by - tilt * 0.85, -1], [x1 - 6, by + tilt * 0.85, 1]]) { disc(g, x, y, size + 1, '#000'); disc(g, x, y, size, '#d61f45'); disc(g, x, y, size - 5, '#8f0f2c'); disc(g, x, y, 3, '#c8cce8'); disc(g, x + s * 7, y, size - 4, '#000'); disc(g, x + s * 7, y, size - 5, '#2f6bff'); disc(g, x + s * 7, y, 2, '#c8cce8'); }
      panel(g, VW - 112, 6, 106, 30); text(g, 'WEIGHT', VW - 59, 19, '#ffd23f', 7); text(g, this.kg + ' KG', VW - 59, 31, '#fff', 8);
      if (!this.done) {
        const names = ['PULL! tap the run buttons', 'CATCH: press in the green', 'DRIVE! tap the run buttons', 'JERK: press in the green', 'HOLD! steer to balance'];
        panel(g, 100, 40, 280, 40); text(g, names[this.stage].toUpperCase(), 240, 54, '#ffd23f', 7);
        if (this.stage === 0 || this.stage === 2) { bar(g, 130, 64, 220, 9, this.m, '#b6ff3b'); text(g, this.left.toFixed(1), 366, 73, '#ff4d7d', 7); }
        else if (this.stage < 4) { const w = 0.13 - (this.kg - 150) * 0.0004; bar(g, 130, 64, 220, 9, this.mark, '#fff', [0.5 - w, 0.5 + w]); }
        else { bar(g, 130, 64, 220, 9, 0.5 + this.tilt / 1.1, '#fff', [0.3, 0.7]); text(g, (2.4 - this.held).toFixed(1), 366, 73, '#b6ff3b', 7); }
      }
      message(g, this, 106);
    },
  });
}

/* ---------- the programme ----------
   q: qualifying mark per division. tries: attempts. kind: 'race' runs side by side, 'bar' raises a height, 'weight' raises the load */
const EVENTS = [
  { id: 'dash', name: '100 M DASH', short: '100 M', unit: 's', low: true, q: [12.5, 11.4, 10.7], tries: 1, kind: 'race', make: race(100, false), how: ['Wait for the gun, then hammer the two RUN buttons, one after the other.', 'Jumping the gun twice puts you out.'], keys: 'run' },
  { id: 'long', name: 'LONG JUMP', short: 'LONG', unit: 'm', q: [5.8, 6.9, 7.7], tries: 3, make: horizontalJump(false), how: ['Run, then HOLD the action button before the white board and LET GO.', 'The longer you hold, the steeper you jump. About 45° flies furthest.', 'Past the board is a foul.'], keys: 'run' },
  { id: 'jav', name: 'JAVELIN', short: 'JAVELIN', unit: 'm', q: [64, 72, 79], tries: 3, make: javelin, how: ['Run, then HOLD the action button to raise the point and LET GO to throw.', 'About 42° is best. Stay behind the white line.'], keys: 'run' },
  { id: 'hurd', name: '110 M HURDLES', short: 'HURDLES', unit: 's', low: true, q: [15, 13.2, 12], tries: 1, kind: 'race', make: race(110, true), how: ['Run on the two RUN buttons. Press the action button to clear each hurdle.', 'Take off a couple of steps early: clipping one kills your speed.'], keys: 'run' },
  { id: 'ham', name: 'HAMMER THROW', short: 'HAMMER', unit: 'm', q: [62, 70, 77], tries: 3, make: hammer, how: ['Tap the RUN buttons to spin faster.', 'Press the action button when the compass needle points into the green wedge.', 'Release outside it and you hit the net.'], keys: 'run' },
  { id: 'high', name: 'HIGH JUMP', short: 'HIGH', unit: 'm', q: [2.0, 2.15, 2.25], tries: 3, kind: 'bar', start: 0.15, step: 0.05, make: highJump, how: ['Run at the bar and press the action button about two paces out.', 'Press it AGAIN at the top of the jump to arch over.', 'Three misses end the event.'], keys: 'run' },
  { id: 'swim', name: '50 M FREESTYLE', short: 'SWIM', unit: 's', low: true, q: [27, 23.5, 21], tries: 1, kind: 'race', make: swim, how: ['Swim on a steady beat: alternate the RUN buttons as the two white marks meet.', 'Mashing only splashes. Press the action button to breathe before your air runs out.'], keys: 'run' },
  { id: 'arch', name: 'ARCHERY', short: 'ARCHERY', unit: 'pts', q: [36, 44, 50], tries: 1, make: archery, how: ['Move the sight with the stick or arrows. HOLD the action button to draw, LET GO to shoot.', 'Your arm steadies after a second, then starts to shake. Aim off against the wind.'], keys: 'aim' },
  { id: 'trip', name: 'TRIPLE JUMP', short: 'TRIPLE', unit: 'm', q: [12.5, 14, 15], tries: 3, make: horizontalJump(true), how: ['Run, then press the action button just before the board: HOP.', 'Press again just as you land for the STEP, and again for the JUMP.'], keys: 'run' },
  { id: 'skeet', name: 'SKEET SHOOTING', short: 'SKEET', unit: 'hit', q: [6, 8, 10], tries: 1, make: skeet, how: ['Move the ring with the stick or arrows and press the action button to fire.', 'Lead the clay a little. You have two shells, sometimes for two clays.'], keys: 'aim' },
  { id: 'pole', name: 'POLE VAULT', short: 'VAULT', unit: 'm', q: [4.4, 4.9, 5.3], tries: 3, kind: 'bar', start: 0.3, step: 0.15, make: poleVault, how: ['Run with the pole. Press AND HOLD the action button to plant it, in the green.', 'LET GO as the pole swings you up, again in the green. Three misses end the event.'], keys: 'run' },
  { id: 'lift', name: 'WEIGHTLIFTING', short: 'LIFT', unit: 'kg', q: [150, 175, 200], tries: 3, kind: 'weight', start: 20, step: 10, make: lifting, how: ['Tap the RUN buttons to pull the bar up, then press the action button in the green.', 'Drive it, jerk it, and balance it overhead with the stick or left and right.'], keys: 'lift' },
];
