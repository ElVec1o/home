// Scripted player: decisions from page-side planner (read-only), every action is a real mouse/key event through the driver.
const fs = require('fs');
const api = async (o) => { const r = await (await fetch('http://localhost:' + (process.env.PTPORT || 9333), { method: 'POST', body: JSON.stringify(o) })).json(); if (r.err) throw new Error(r.err); return r.r; };
const ev = (js) => api({ cmd: 'eval', js });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const TOOLS = { road: '[data-t=road]', pow: '[data-t=pow]', pipe: '[data-t=pipe]' };
async function inject() { await ev(fs.readFileSync(__dirname + '/inj.js', 'utf8')); }
async function tool(t) { return api({ cmd: 'bclick', sel: `[data-t=${t}]`, wait: 80 }); }
async function stats() { return JSON.parse(await ev('JSON.stringify(__pt.stats())')); }
async function visible(pts) { // all tile points inside the town canvas?
  return ev(`(function(){const r=document.getElementById('town').getBoundingClientRect();return ${JSON.stringify(pts)}.every(p=>{const q=LScene.project(p[0],p[1]);return q.front&&q.x>r.left+14&&q.x<r.right-60&&q.y>r.top+14&&q.y<r.bottom-40})})()`);
}
async function frame(pts) { // zoom out with the real wheel until every point is on screen
  for (let k = 0; k < 10; k++) { if (await visible(pts)) return true; await api({ cmd: 'wheel', x: 420, y: 300, dy: 200, n: 2 }); await sleep(500); }
  return visible(pts);
}
async function tdrag(x1, y1, x2, y2, steps) { return api({ cmd: 'tdrag', x1, y1, x2, y2, steps: steps || 14, wait: 120 }); }
async function doGrid(R) {
  const a = 48 - 5 * R, b = 48 + 5 * R;
  await frame([[a, a], [b, b], [a, b], [b, a]]);
  for (const t of ['road', 'pow', 'pipe']) {
    await tool(t);
    for (let k = -R; k <= R; k++) {
      await tdrag(a + 0.5, 48 + 5 * k + 0.5, b + 0.5, 48 + 5 * k + 0.5);
      await tdrag(48 + 5 * k + 0.5, a + 0.5, 48 + 5 * k + 0.5, b + 0.5);
    }
  }
}
async function doSegs(R, segs) {
  const a = 48 - 5 * R, b = 48 + 5 * R;
  if (!segs.length) return;
  await frame([[a, a], [b, b], [a, b], [b, a]]);
  let cur = '';
  for (const s of segs) { if (s.tool !== cur) { await tool(s.tool); cur = s.tool; } await tdrag(s.x1 + 0.5, s.y1 + 0.5, s.x2 + 0.5, s.y2 + 0.5); }
}
async function exec(it) {
  if (it.t === 'grid') return it.segs ? doSegs(it.R, it.segs) : doGrid(it.R);
  await frame([[it.x1 ?? it.x, it.y1 ?? it.y], [it.x2 ?? it.x, it.y2 ?? it.y]]);
  await tool(it.t);
  if (it.x1 !== undefined) return tdrag(it.x1 + 0.5, it.y1 + 0.5, it.x2 + 0.5, it.y2 + 0.5, 6);
  return api({ cmd: 'tclick', x: it.x + 0.5, y: it.y + 0.5, wait: 200 });
}
module.exports = { api, ev, sleep, inject, stats, exec, doGrid, tool, frame };
if (require.main === module) (async () => {
  await inject();
  const n = +process.argv[2] || 1;
  for (let i = 0; i < n; i++) {
    const p = JSON.parse(await ev('JSON.stringify(__pt.plan())'));
    console.log(JSON.stringify(await stats()), p.why, JSON.stringify(p.intents));
    for (const it of p.intents) await exec(it);
    await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
  }
})();
