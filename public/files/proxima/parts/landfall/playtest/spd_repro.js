process.env.PTPORT = process.env.PTPORT || '9336';
const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
const sp = () => ev('JSON.stringify({sp:+document.querySelector("#speeds .on").dataset.sp,y:Proxima.S.year,m:Math.round(Proxima.S.year*12),toast:document.getElementById("toast").hidden?"":document.getElementById("toast").textContent.slice(0,60),fl:[Proxima.S.nextFlare,Proxima.S.flareNow,Proxima.S.survey]})');
(async () => {
  await api({ cmd: 'size', w: 1280, h: 720 });
  await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 2500 });
  await ev('localStorage.clear()'); await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3000 });
  await api({ cmd: 'bclick', text: 'Quick start' }); await api({ cmd: 'bclick', sel: '#tut-on' }); await api({ cmd: 'bclick', text: 'Land', wait: 6500 });
  await ev('Proxima.S.survey=1;Proxima.S.nextFlare=Proxima.S.year+3;Proxima.S.colony.bank.funds=50000;0');
  await api({ cmd: 'bclick', sel: '#speeds [data-sp="3"]' });
  for (let i = 0; i < 24; i++) { console.log(i, await sp()); await sleep(500); }
  console.log('--- click Fastest after pause'); await api({ cmd: 'bclick', sel: '#speeds [data-sp="3"]', wait: 50 });
  for (let i = 0; i < 40; i++) { console.log(i, await sp()); await sleep(400); }
})();
