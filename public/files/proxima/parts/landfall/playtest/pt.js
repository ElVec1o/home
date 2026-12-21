// Human-paced helper: real mouse via driver; aims with LScene.project (SCRIPT: only to turn a tile into pixels)
const api = async (o) => { const r = await (await fetch('http://localhost:' + (process.env.PTPORT || 9333), { method: 'POST', body: JSON.stringify(o) })).json(); if (r.err) throw new Error(r.err); return r.r; };
const ev = (js) => api({ cmd: 'eval', js });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const T = { road: 'road', pow: 'pow', pipe: 'pipe', house: 'house', farm: 'farm', ind: 'ind', res: 'res', com: 'com' };
async function tool(t) { return api({ cmd: 'bclick', sel: `[data-t=${t}]`, wait: 80 }); }
async function proj(x, y) { return ev(`(function(){const p=LScene.project(${x},${y});return [p.x,p.y,p.front]})()`); }
async function hover(x, y) { const p = await proj(x, y); await api({ cmd: 'move', x: p[0], y: p[1], wait: 150 }); return ev(`(document.getElementById('hint')||document.querySelector('.tip,#tip')||{innerText:''}).innerText`); }
async function click(x, y) { return api({ cmd: 'tclick', x, y, wait: 200 }); }
async function drag(x1, y1, x2, y2) { return api({ cmd: 'tdrag', x1, y1, x2, y2, steps: 10, wait: 150 }); }
const st = () => ev(`(function(){const g=i=>{const e=document.getElementById(i);return e?e.innerText.replace(/\\n/g,' '):''};const W=Proxima.W;return 'Y'+g('r-year')+' funds '+(W.bank.funds|0)+' pop '+(W.pop|0)+' beds '+(W.beds|0)+' '+g('r-rank')+' || '+g('ms-next').replace('NEXT','').slice(0,200)})()`);
module.exports = { api, ev, sleep, tool, proj, hover, click, drag, st };
if (require.main === module) { (async () => { const [, , cmd, ...a] = process.argv; const f = module.exports[cmd]; console.log(JSON.stringify(await f(...a.map(x => isNaN(+x) ? x : +x)))); })(); }
