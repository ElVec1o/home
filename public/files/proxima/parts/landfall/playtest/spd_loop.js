process.env.PTPORT = process.env.PTPORT || '9336';
const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
const st = async () => JSON.parse(await ev('JSON.stringify({sp:+document.querySelector("#speeds .on").dataset.sp,m:Proxima.S.year*12,y:Proxima.S.year,toast:document.getElementById("toast").hidden?"":document.getElementById("toast").textContent.slice(0,50),fl:Proxima.S.flareNow})'));
(async () => {
  await api({ cmd: 'size', w: 1280, h: 720 });
  await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 2500 });
  await ev('localStorage.clear()'); await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3000 });
  await api({ cmd: 'bclick', text: 'Quick start' }); await api({ cmd: 'bclick', sel: '#tut-on' }); await api({ cmd: 'bclick', text: 'Land', wait: 6500 });
  await ev('Proxima.S.survey=1;Proxima.S.colony.bank.funds=90000;0');
  let bad = 0, clicks = 0;
  for (let round = 0; round < 14; round++) {
    await ev('Proxima.S.nextFlare=Proxima.S.year+3.5;0');
    await api({ cmd: 'bclick', sel: '#speeds [data-sp="3"]', wait: 50 });
    // run until a pause
    let t0 = Date.now(), s;
    for (;;) { await sleep(250); s = await st(); if (s.sp === 0 || Date.now() - t0 > 30000) break; }
    console.log('round', round, 'paused at year', s.y, 'speed', s.sp, s.toast);
    await sleep(1500 + Math.random() * 2000);
    // click Fastest and see whether time moves within 2 s
    const m0 = (await st()).m; await api({ cmd: 'bclick', sel: '#speeds [data-sp="3"]', wait: 20 }); clicks++;
    await sleep(2000); const s2 = await st(); const moved = s2.m > m0 || s2.sp === 3;
    console.log('   after click: speed', s2.sp, 'months moved', s2.m - m0, s2.toast, moved ? '' : '  <<< NO EFFECT');
    if (!moved || s2.sp === 0) { bad++; await sleep(2000); const s3 = await st(); console.log('   2 s later:', JSON.stringify(s3)); }
  }
  console.log('clicks', clicks, 'no effect', bad, 'console', JSON.stringify(await api({ cmd: 'logs' })));
})();
