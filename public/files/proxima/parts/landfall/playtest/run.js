const P = require('./player.js'); const { api, ev, sleep, stats, exec } = P;
const fs = require('fs');
(async () => {
  const untilYear = +process.argv[2] || 20, speed = process.argv[3] || '2', wait = +process.argv[4] || 4000;
  await P.inject();
  const setSp = (n) => api({ cmd: 'bclick', sel: `#speeds [data-sp="${n}"]`, wait: 50 });
  await setSp(speed);
  let last = -1;
  for (let it = 0; it < 400; it++) {
    const s = await stats(); if (s.year >= untilYear) break;
    const modal = await ev(`(function(){const m=document.getElementById('modal');return m&&!m.hidden?m.innerText.replace(/\\n+/g,' | ').slice(0,300):''})()`);
    const adv = await ev(`(function(){const a=document.getElementById('advice');return a&&!a.hidden?a.innerText.replace(/\\n+/g,' | ').slice(0,200):''})()`);
    const p = JSON.parse(await ev('JSON.stringify(__pt.plan())'));
    const line = `y${s.year} pop ${s.pop} cr ${s.funds} beds ${s.beds} jobs ${s.jobs}/${s.workers} food ${s.food} pwr ${s.power} happy ${s.happy} R${s.R} :: ${p.why}${modal ? ' MODAL ' + modal : ''}${adv ? ' ADVICE ' + adv : ''}`;
    console.log(line); fs.appendFileSync('run.log', line + '\n');
    if (p.intents.length) { await setSp(0); for (const q of p.intents) await exec(q); }
    await setSp(speed);
    await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
    await sleep(wait);
  }
  console.log(JSON.stringify(await stats()));
})();
