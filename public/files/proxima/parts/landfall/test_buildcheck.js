// Build check against the rules: for every tile of a fresh town, what BuildCheck says must agree with what settle.js really does.
// Run: node test_buildcheck.js
const Sx = require('./settle.js'), BC = require('./buildcheck.js');
const W = Sx.create({ seed: 5, env: { open: false } }); W.bank.funds = 1e6; Sx.starter(W);
let bad = 0; const fail = (m) => { bad++; console.log('FAIL ' + m); };
const N = Sx.N;
// lines: ok <=> canLine ok; red <=> not ok and not "Already there"
for (const kind of ['road', 'pow', 'pipe']) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const a = BC.lineTile(W, kind, x, y), b = Sx.canLine(W, kind, x, y);
  if ((a.s === 1) !== b.ok) fail(`line ${kind} ${x},${y}: check ${a.s} rule ${b.ok} ${b.why}`);
  if (!b.ok && b.why !== 'Already there.' && a.s !== 0) fail(`line ${kind} ${x},${y} should be red`);
}
// zones: state 0 <=> canZone false or a different building stands; green or amber <=> zoneRect would zone it
for (let z = 1; z <= 5; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const a = BC.zoneTile(W, z, x, y), t = y * N + x;
  const can = Sx.canZone(W, x, y) && !(W.zb[t] && W.zone[t] !== z);
  if ((a.s === 0) === can) fail(`zone ${z} ${x},${y}: check ${a.s} (${a.why}) rule ${can}`);
  if ((a.s === 1) && !((W.svc[t] & 1) && (W.svc[t] & 2) && (W.svc[t] & 4) && ((z === 2 || z === 3) || (W.svc[t] & 8)))) fail(`zone ${z} ${x},${y} green but not served`);
}
// structures: ok <=> canPlace
let n = 0;
for (const type of ['reactor', 'solar', 'water', 'oxygen', 'dome', 'clinic', 'school', 'rescue', 'shelter']) for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
  const a = BC.structCheck(W, type, x, y), b = Sx.canPlace(W, type, x, y);
  n++; if (a.ok !== b.ok) fail(`struct ${type} ${x},${y}: check ${a.ok} (${a.why}) rule ${b.ok} (${b.why})`);
  if (!a.ok && !a.why) fail(`struct ${type} ${x},${y}: red with no reason`);
}
// not enough funds is its own reason
W.bank.funds = 10; const poor = BC.structCheck(W, 'reactor', 70, 70);
if (poor.ok || !/not enough funds/.test(poor.why)) { if (!(Sx.canPlace(W, 'reactor', 70, 70).ok === false && !Sx.buildable(W, 70, 70))) fail('funds reason: ' + JSON.stringify(poor)); }
W.bank.funds = 1e6;
// the next-step line is always an answer
const nx = BC.next(W); if (!nx.text) fail('next has no text');
console.log(`${bad ? 'FAIL' : 'PASS'} build check agrees with the rules on ${3 * N * N} line tiles, ${5 * N * N} zone tiles, ${n} structure spots; next step: "${nx.text}"`);
// ROUND 14: the one-click Fix (Next strip). A town left alone to year 15 is short of water with money in the bank: BuildCheck names the fix, the planner lays ONE quarter for it, and a few clicks end the shortage.
{
  const M = require('./model.js'), C = require('./colony.js'), Pl = require('./plans.js');
  let ok = 0, tried = 0;
  for (const seed of [1, 2, 3]) {
    const S = M.create('sheltered', seed); C.init(S, {}); for (let y = 0; y < 15; y++) { M.step(S); C.step(S); }
    const T = S.colony.settlements[0]; Sx.recompute(T); Sx.aggregate(T); tried++;
    const f0 = T.bank.funds; let clicks = 0, spent = 0;
    for (; clicks < 4; clicks++) {
      const n = BC.next(T, {}); if (n.fix !== 'water' && n.fix !== 'power') break;
      const p = Pl.planTown(T, { only: n.fix }); if (!p.ok || p.steps.length !== 1) { fail(`seed ${seed}: fix ${n.fix} gave no single-quarter plan (${p.notes[0]})`); break; }
      const r = Pl.applyPlan(T, p); spent += r.cost; Sx.recompute(T); Sx.aggregate(T);
    }
    const water = T.waterN.dem > 0 ? T.waterN.ratio : 1, power = T.power.dem > 0 ? T.power.ratio : 1;
    if (clicks >= 1 && clicks <= 3 && water >= 0.95 && power >= 0.95 && Math.abs(f0 - T.bank.funds - spent) < 1) ok++; else fail(`seed ${seed}: ${clicks} clicks left water ${Math.round(water * 100)}%, power ${Math.round(power * 100)}%`);
  }
  console.log(`${ok === tried ? 'PASS' : 'FAIL'} one-click fix: ${ok} of ${tried} idle year-15 towns made whole in 1 to 3 clicks, paying exactly the quoted cost`);
}
process.exit(bad ? 1 : 0);
