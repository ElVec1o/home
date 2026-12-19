// read-only watcher: screenshots the town view when a dust storm is on (looks only; no input)
const api = async (o) => (await (await fetch('http://localhost:9333', { method: 'POST', body: JSON.stringify(o) })).json()).r;
let n = 0;
(async () => { for (;;) { await new Promise(r => setTimeout(r, 3000));
  try { const s = await api({ cmd: 'eval', js: 'JSON.stringify({st:Proxima.W&&Proxima.W.storm,m:(document.querySelector("#modes button.on")||{}).innerText,y:Proxima.S.year})' }); const j = JSON.parse(s);
    if (j.st > 0 && /settle/i.test(j.m || '') && n < 4) { n++; await api({ cmd: 'shot', file: __dirname + '/r1_storm_' + n + '_y' + j.y + '.png' }); console.log('storm shot', n, j); await new Promise(r => setTimeout(r, 20000)); } } catch (e) {} } })();
