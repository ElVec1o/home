// SCRIPT (named in the diary): Part I and Part II play themselves headless with their OWN bots and rules (read only, nothing edited), the Ark Manifest that comes out is written to chain_manifest.json.
const P = '/Users/vico/Documents/elvec1o/Proxima/game/parts/';
const Manifest = require(P + '../core/manifest.js');
const D1 = require(P + 'exodus/data.js'), W1 = require(P + 'exodus/world.js'), R1 = require(P + 'exodus/rules.js'), B1 = require(P + 'exodus/bots.js');
const R2 = require(P + 'passage/rules.js'), B2 = require(P + 'passage/bot.js');
let S1 = null;
for (let seed = 1; seed <= 12 && !(S1 && S1.manifest); seed++) {
  const S = R1.create({ pkg: 'standard', difficulty: 'standard', seed });
  while (!S.over && S.turn < 500) { B1.turn(S, 'sensible'); if (S.over) break; const r = R1.step(S); if (r.blocked) break; }
  console.log('exodus seed', seed, 'outcome', S.over, 'manifest', !!S.manifest); if (S.manifest) S1 = S;
}
if (!S1) { console.log('no Part I run produced a manifest'); process.exit(1); }
const m1 = Manifest.fix(S1.manifest); console.log('PART I out:', Manifest.summary(m1));
const S2 = R2.create({ seed: 3, pkg: 'waking', manifest: m1 }); B2.play(S2, 'sensible');
console.log('passage over:', JSON.stringify(S2.over).slice(0, 120));
const m2 = S2.manifestOut; console.log('PART II out valid:', Manifest.valid(m2), m2 && Manifest.summary(m2));
require('fs').writeFileSync(__dirname + '/chain_manifest.json', JSON.stringify(m2));
