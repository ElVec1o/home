// One bot game in its own process (test.js runs many of these in parallel). node job.js <preset> <strat> <seed>   |   node job.js freeze <seed>
const M = require('./model.js'), C = require('./colony.js');
const { rng, mayor, terraform, play } = require('./bots.js');
const a = process.argv.slice(2);
if (a[0] === 'freeze') {
  const seed = +a[1]; const S = M.create('sheltered', seed); C.init(S, {});
  for (let y = 0; y < 200; y++) { terraform(S); S.levels.ghg = 0; for (const W of S.colony.settlements) mayor(S, W); M.step(S); C.step(S); }
  const cold = S.hist.find(h => h.Tt < 266 && h.y > 10); let froze = 0, warned = 0;
  if (cold) { froze = 1; const warnAt = (S.log.find((l) => /freezing/.test(l.msg)) || {}).year; if (warnAt && warnAt <= cold.y) warned = 1; }
  console.log(JSON.stringify({ froze, warned }));
} else { const x = play(a[0], +a[2], a[1]); delete x.S; console.log(JSON.stringify(x)); }
