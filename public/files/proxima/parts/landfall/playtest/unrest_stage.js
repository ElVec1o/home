// Stage unrest in the real page and watch the loop: warning, strike, riot, recovery (tax/funding/curfew/arrest through the real buttons)
const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
const W = +process.argv[2] || 1280, H = +process.argv[3] || 720, URL = 'http://localhost:8140/parts/landfall/index.html?skipintro&r=';
const shot = (n) => api({ cmd: 'shot', file: require('path').join(__dirname, `unrest_${W}x${H}_${n}.png`) });
const click = (o) => api(Object.assign({ cmd: 'bclick', wait: 400 }, o));
const st = () => ev(`(function(){const S=Proxima.S,w=S.colony.settlements[0];return JSON.stringify({yr:S.year,pop:Math.round(w.pop),unrest:+w.unrest.toFixed(2),strike:+w.strike.toFixed(2),riots:w.riots,curfew:w.curfew,tax:w.tax,happy:+w.happy.toFixed(2),funds:Math.round(w.bank.funds),note:document.getElementById('unrestnote').textContent,chips:[...document.querySelectorAll('#chips .chip')].map(c=>c.textContent)})})()`);
(async () => {
  await api({ cmd: 'size', w: W, h: H }); await api({ cmd: 'nav', url: URL + Date.now(), wait: 2500 });
  await ev('localStorage.clear();0'); await api({ cmd: 'nav', url: URL + Date.now(), wait: 3000 });
  await click({ text: 'Quick start' }); await click({ sel: '#worlds button', i: 0 }); await click({ text: 'Land', wait: 600 });
  await click({ sel: '#coach .skip' }); await click({ sel: '#coach .skip' }); await sleep(800);
  // a grown town: SCRIPT pop and funds (the page's own rules do the rest)
  await ev('(function(){const S=Proxima.S,w=S.colony.settlements[0];S.colony.bank.funds=30000;w.tax=1.0;0})()');
  console.log('calm', await st()); await shot('1_calm');
  // misrule through the real sliders: tax 160%, services 40%
  const setSlider = (id, v) => ev(`(function(){const e=document.getElementById('${id}');e.value=${v};e.dispatchEvent(new Event('input',{bubbles:true}));return e.value})()`);
  await setSlider('bd-tax', 1.6); await setSlider('bd-h', 0.4); await setSlider('bd-e', 0.4); await setSlider('bd-s', 0.4);
  await ev('(function(){Proxima.S.colony.bank.funds=30000;0})()');
  let seen = {};
  for (let i = 0; i < 40; i++) { await ev('Proxima.step(1)'); const s = JSON.parse(await st()); if (i % 4 === 0) console.log('misrule', i, JSON.stringify(s)); if (s.unrest >= 0.3 && !seen.r) { seen.r = 1; await shot('2_restless'); } if (s.strike > 0.01 && !seen.s) { seen.s = 1; await shot('3_strike'); } if (s.riots > 0 && !seen.o) { seen.o = 1; await shot('4_riot'); } }
  await click({ sel: '#modes button', i: 1 }).catch(() => 0);
  // overlay
  await ev('Proxima.S.colony.bank.funds=30000;0');
  console.log('final misrule', await st());
  // recovery: restore sliders, curfew, arrests
  await setSlider('bd-tax', 0.8); await setSlider('bd-h', 1.1); await setSlider('bd-e', 1.1); await setSlider('bd-s', 1.1);
  await click({ sel: '#u-curfew' }); await sleep(300); console.log('curfew on', await st()); await shot('5_curfew');
  const dis = await ev('document.getElementById("u-arrest").disabled'); console.log('arrest disabled?', dis);
  if (!dis) { await click({ sel: '#u-arrest' }); await sleep(300); console.log('after arrest', await st()); await shot('6_arrest'); }
  for (let i = 0; i < 60; i++) { await ev('Proxima.step(1)'); if (i % 10 === 0) console.log('recover', i, await st()); }
  await click({ sel: '#u-curfew' }); await sleep(300);
  for (let i = 0; i < 12; i++) await ev('Proxima.step(1)');
  console.log('final', await st()); await shot('7_recovered');
  console.log('console', JSON.stringify(await ev('window.__errs||[]')));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
