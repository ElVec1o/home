// Headless sanity + balance checks for the planet model.  Run: node test_model.js
const M = require('./model.js');

function fmt(S) {
  const d = S.diag;
  return `y${String(S.year).padStart(3)} | T day/term/night ${d.Tday.toFixed(0)}/${d.Tterm.toFixed(0)}/${d.Tnight.toFixed(0)}K | p ${d.ptot.toFixed(2)} (O2 ${S.pO2.toFixed(3)} CO2 ${S.pCO2.toFixed(3)} ice ${S.co2ice.toFixed(3)}) | W ${S.W.toFixed(2)} liq ${(d.liqFrac * 100).toFixed(0)}% ice ${(d.iceFrac * 100).toFixed(0)}% | bio ${(d.bioMean * 100).toFixed(1)}% | open ${(d.openOfLand * 100).toFixed(0)}% dome ${(d.domeOfLand * 100).toFixed(0)}% | shield ${d.shield.toFixed(2)} rad ${d.rad.index.toFixed(2)} | IP ${S.ip.toFixed(0)}+${S.income.toFixed(0)} ${d.rank}`;
}
function run(label, preset, seed, years, setup, every) {
  console.log('\n=== ' + label + ' (' + preset + ', seed ' + seed + ') ===');
  const S = M.create(preset, seed);
  if (setup) setup(S);
  console.log(fmt(S));
  for (let i = 0; i < years; i++) {
    M.step(S);
    if (S.year % every === 0) console.log(fmt(S));
    if (setup && S.script) S.script(S);
  }
  return S;
}

// 1. Physics sanity: bare rock with no atmosphere should sit near the classic airless values.
{
  const S = M.create('bare', 3);
  S.pN2 = S.pCO2 = S.pO2 = 0; S.W = 0; S.ghg = 0;
  for (let i = 0; i < 30; i++) M.step(S);
  const sub = S.T[0];
  console.log('Airless substellar T = ' + sub.toFixed(0) + ' K (expect ~330 for A=0.24, no redistribution), antistellar T = ' + S.T[35].toFixed(0) + ' K (expect very cold)');
  const e = (M.S0 * (1 - 0.24) / (4 * M.SIGMA)) ** 0.25;
  console.log('Equilibrium temperature (A=0.24, full redistribution) = ' + e.toFixed(0) + ' K');
}

// 2. Do nothing for 150 years on each preset
for (const p of ['sheltered', 'lost', 'thin', 'bare']) run('Passive', p, 7, 150, null, 75);

// 3. A reasonable player on Sheltered Ocean: carbon in, life on, shield up, PFCs to compensate later
run('Played: Sheltered Ocean', 'sheltered', 7, 400, (S) => {
  S.levels.seed = 2; S.levels.co2 = 2; S.buildingShield = true;
  S.script = (S) => {
    if (S.pCO2 + S.pO2 > 0.32) S.levels.co2 = 0;
    if (S.year === 120) S.levels.ghg = 1;
    if (S.diag.Tterm > 290) S.levels.ghg = 0;
  };
}, 40);

// 4. Lost Ocean
run('Played: Lost Ocean', 'lost', 7, 400, (S) => {
  S.buildingShield = true; S.levels.seed = 1; S.levels.n2 = 1; S.levels.co2 = 1;
  S.script = (S) => { if (S.year === 60) { S.levels.n2 = 0; } if (S.pCO2 + S.pO2 > 0.3) S.levels.co2 = 0; if (S.diag.Tnight < 215 && S.year > 100) S.levels.ghg = 1; if (S.diag.Tterm > 285) S.levels.ghg = 0; };
}, 50);

// 5. Thin & Dry
run('Played: Thin & Dry', 'thin', 7, 400, (S) => {
  S.levels.n2 = 2; S.levels.ice = 2; S.levels.ghg = 1; S.levels.seed = 1; S.buildingShield = true;
  S.script = (S) => { if (S.pN2 > 0.7) S.levels.n2 = 0; if (S.W > 0.55) S.levels.ice = 0; if (S.diag.Tterm > 285) S.levels.ghg = 0; if (S.year > 60) S.levels.co2 = (S.pCO2 + S.pO2 < 0.3) ? 2 : 0; };
}, 50);
