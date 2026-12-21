const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
const W = +process.argv[2] || 1280, H = +process.argv[3] || 720, TOUCH = W < 900, URL = 'http://localhost:8140/parts/landfall/index.html?skipintro&r=';
const f = (n) => `goal_${W}x${H}_${n}.png`;
const click = (o) => api(Object.assign({ cmd: 'bclick', wait: 500 }, o));
(async () => {
  await api({ cmd: 'size', w: W, h: H, touch: TOUCH }); await api({ cmd: 'nav', url: URL + Date.now(), wait: 2500 });
  await ev('localStorage.clear();0'); await api({ cmd: 'nav', url: URL + Date.now(), wait: 3000 }); await L.load();
  await click({ text: 'Quick start' }); await click({ sel: '#worlds button', i: +(process.env.WORLD || 2) }); await click({ text: 'Land', wait: 600 });   // Thin Air is the third world
  console.log('world', await ev('Proxima.S.presetKey'), JSON.stringify(await ev('Proxima.C.goalOf(Proxima.S)')));
  await click({ sel: '#coach .skip' }); await click({ sel: '#coach .skip' }); await sleep(600);
  await ev('Proxima.S.colony.bank.funds=45000;Proxima.S.ip=2000;0');
  await click({ sel: '#modes button', i: 0 }); await sleep(1200);
  await ev('document.getElementById("goalplate").scrollIntoView({block:"start"});0'); await sleep(500);
  await L.audit('planet: the goal panel (early)', { shot: f('early'), scope: '#goalplate' });
  console.log(await ev('document.getElementById("goal").innerText'));
  console.log('NOW:', await ev('document.getElementById("now").textContent'));
  // fast-forward 60 years with the page's own rules (no building): see the verdicts evolve, then stage a stall
  await ev('Proxima.step(12*60)'); await sleep(1200);
  await ev('document.getElementById("goalplate").scrollIntoView({block:"start"});0'); await sleep(500);
  await L.audit('planet: the goal panel (year 60, funds idle)', { shot: f('y60'), scope: '#goalplate' });
  console.log(await ev('document.getElementById("goal").innerText'));
  // director button: Show me
  await click({ text: 'Show me' }); await sleep(800); await L.audit('found mode after Show me', { shot: f('showme') });
  console.log('found info:', await ev('document.getElementById("foundinfo").textContent'));
  // stagnation
  await ev('(function(){const S=Proxima.S,C=S.colony;S.year=220;C.bestYear=100;C.bestScore=5;Proxima.step(12);0})()'); await sleep(1500);
  console.log('stagnant', await ev('Proxima.S.stagnant'), 'sheet open', await ev('!document.getElementById("modal").hidden'));
  await L.audit('stagnation sheet', { shot: f('stagnant') });
  console.log(await ev('document.getElementById("modal").innerText.slice(0,900)'));
  console.log('log', JSON.stringify((await ev('JSON.stringify(Proxima.S.log.slice(-4).map(l=>l.msg.slice(0,160)))'))));
  console.log('console', JSON.stringify(await ev('window.__errs||[]')));
  L.report('contrast_report_goal_' + W + 'x' + H);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
