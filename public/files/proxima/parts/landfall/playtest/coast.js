// Real clicks only: keep the clock on "fastest" (press the button again after every pause), no building. Stops at the year given, or at the end sheet.
const api = async (o) => (await (await fetch('http://localhost:' + (process.env.PTPORT || 9333), { method: 'POST', body: JSON.stringify(o) })).json()).r;
const until = +process.argv[2] || 700; const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => { let last = 0;
  for (;;) {
    const j = JSON.parse(await api({ cmd: 'eval', js: 'JSON.stringify({y:Proxima.S.year,sp:+document.querySelector("#speeds .on").dataset.sp,modal:!document.getElementById("modal").hidden,mt:document.getElementById("modal-title").innerText,pop:Math.round(Proxima.S.colony.pop),n:Proxima.S.colony.settlements.filter(w=>!w.lost).length,won:Proxima.S.won,lost:Proxima.S.colony.lost,land:Proxima.S.colony.colonised})' }));
    if (j.y - last >= 20) { last = j.y; console.log(JSON.stringify(j)); }
    if (j.modal) { console.log('SHEET', JSON.stringify(j)); await api({ cmd: 'shot', file: __dirname + '/' + (process.env.PTTAG || '') + 'endsheet.png' }); break; }
    if (j.y >= until) { console.log('DONE', JSON.stringify(j)); break; }
    if (j.sp < 3) await api({ cmd: 'bclick', sel: '#speeds [data-sp="3"]', wait: 100 });
    await sleep(1500);
  } })();
