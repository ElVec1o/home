// coast2.js <seconds> [btnx]: presses Fastest with the REAL mouse, watches the clock, and when the game pauses itself records why
// (the toast/banner text) and presses Fastest again, like a player who reads the message first. No building. Prints a pace log.
const api = async (o) => { const r = await (await fetch('http://localhost:9333', { method: 'POST', body: JSON.stringify(o) })).json(); if (r.err) throw new Error(r.err); return r.r; };
const ev = (js) => api({ cmd: 'eval', js });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const secs = +process.argv[2] || 60, bx = +process.argv[3] || 168;
(async () => {
  const t0 = Date.now(); let pauses = 0, lastYear = null, y0 = null, log = [];
  const read = () => ev(`JSON.stringify({y:Proxima.S.year,sp:[...document.querySelectorAll('#speeds button')].map(b=>b.classList.contains('on')?b.dataset.sp:'').join(''),pop:Proxima.S.colony&&Math.round(Proxima.S.colony.pop),funds:Math.round(Proxima.W.bank.funds),sheet:!!document.querySelector('.sheet:not([hidden]),#sheet:not([hidden])'),toast:(document.getElementById('toast')||{}).innerText||'',now:(document.getElementById('now')||{}).innerText||''})`).then(JSON.parse);
  let s = await read(); y0 = s.y; lastYear = s.y;
  while (Date.now() - t0 < secs * 1000) {
    s = await read();
    if (s.sheet) { log.push(`Y${s.y} SHEET open`); await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 }); }
    if (s.sp === '0' || s.sp === '') { pauses++; log.push(`Y${s.y} paused (${((Date.now() - t0) / 1000).toFixed(0)}s): ${s.toast.slice(0, 90)} | NOW: ${s.now.slice(0, 80)}`); await api({ cmd: 'click', x: bx, y: 674, wait: 100 }); }
    await sleep(1500);
  }
  s = await read();
  console.log(JSON.stringify({ years: s.y - y0, from: y0, to: s.y, real_s: Math.round((Date.now() - t0) / 1000), pauses, pop: s.pop, funds: s.funds }));
  console.log(log.join('\n'));
})();
