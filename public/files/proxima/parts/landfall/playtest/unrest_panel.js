const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
const W = +process.argv[2] || 1280, H = +process.argv[3] || 720, URL = 'http://localhost:8140/parts/landfall/index.html?skipintro&r=';
const click = (o) => api(Object.assign({ cmd: 'bclick', wait: 400 }, o));
(async () => {
  await api({ cmd: 'size', w: W, h: H, touch: W < 900 }); await api({ cmd: 'nav', url: URL + Date.now(), wait: 2500 });
  await ev('localStorage.clear();0'); await api({ cmd: 'nav', url: URL + Date.now(), wait: 3000 }); await L.load();
  await click({ text: 'Quick start' }); await click({ sel: '#worlds button', i: 0 }); await click({ text: 'Land', wait: 600 });
  await click({ sel: '#coach .skip' }); await click({ sel: '#coach .skip' }); await sleep(800);
  await ev(`(function(){const S=Proxima.S;S.colony.bank.funds=30000;const w=S.colony.settlements[0];w.tax=1.6;w.fund.health=.4;w.fund.edu=.4;w.fund.safe=.4;Proxima.step(10);0})()`);
  await sleep(700);
  await ev('document.getElementById("unrestplate").scrollIntoView({block:"start"});0'); await sleep(500);
  await L.audit('unrest plate (strike)', { shot: `unrest_${W}x${H}_plate.png`, scope: '#unrestplate' }).catch(async (e) => console.log('audit', e.message));
  await click({ sel: '#u-curfew' }); const a = await ev('Proxima.W.curfew'); await click({ sel: '#u-curfew' }); const b = await ev('Proxima.W.curfew');
  console.log('curfew click1', a, 'click2', b, await ev('document.getElementById("u-curfew").textContent'));
  await ev('document.getElementById("overlays") && 0'); 
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
