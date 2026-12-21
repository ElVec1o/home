// ROUND 11 human-paced player. Every action is a REAL input event sent through CDP by driver11.js (mouse moves, presses, key presses). The speed is changed ONLY with the game's own speed buttons.
// SCRIPT shortcuts, named: (1) state is READ through eval of window.Proxima (read only); (2) a <select> (town focus, trade route towns) is set by value and a 'change' event, because CDP has no native
// drop-down input; the confirmation dialog that follows is clicked with the real mouse; (3) the globe is turned to a site with G.lookAtCell before the real clicks; (4) the save is loaded through the real Continue button.
// usage: node play11.js <untilYear> <logfile> [maxTowns]
const fs = require('fs');
const PORT = process.env.PTPORT || 9421, OUT = __dirname + '/r11/';
fs.mkdirSync(OUT, { recursive: true });
const api = async (o) => { const r = await (await fetch('http://localhost:' + PORT, { method: 'POST', body: JSON.stringify(o) })).json(); if (r.err) throw new Error(r.err); return r.r; };
const ev = (js) => api({ cmd: 'eval', js });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UNTIL = +process.argv[2] || 400, LOG = process.argv[3] || OUT + 'play.log', MAXT = +process.argv[4] || 14;
let clicks = 0, keys = 0; const stat = { shots: 0 };
const log = (m) => { const l = new Date().toISOString().slice(11, 19) + ' ' + m; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const bclick = async (o) => { clicks++; return api(Object.assign({ cmd: 'bclick', wait: 120 }, o)); };
const key = async (k, code, vk) => { keys++; return api({ cmd: 'key', key: k, code, vk }); };
const shot = async (name) => { stat.shots++; return api({ cmd: 'shot', file: OUT + name + '.png' }); };
const read = async () => JSON.parse(await ev(`JSON.stringify((function(){const P=Proxima,S=P.S,K=S.colony,fn=(t)=>t&&t.offsetParent!==null;
  const sp=document.querySelector('#speeds button.on');
  return {year:S.year,funds:Math.round(K.bank.funds),pop:Math.round(K.pop),land:+(K.colonised*100).toFixed(2),won:!!S.won,lost:!!K.lost,stag:!!S.stagnant,ip:Math.round(S.ip),mode:__landfall.mode,speed:sp?+sp.dataset.sp:-1,
   sheet:Shell.isSheetOpen(),confirm:!document.getElementById('confirm').hidden,routes:(K.routes||[]).length,works:S.works,queue:(S.queue||[]).length,morale:Math.round(K.morale),food:+K.foodRatio.toFixed(2),power:+K.powerRatio.toFixed(2),
   now:document.getElementById('now').innerText.slice(0,200),toast:document.getElementById('toast').hidden?'':document.getElementById('toast').innerText.slice(0,160),
   towns:K.settlements.map((w,i)=>({i,n:w.name,pop:Math.round(w.pop),beds:Math.round(w.beds),lost:!!w.lost,open:!!w.env.open,fr:+w.foodRatio.toFixed(2),pw:+w.power.ratio.toFixed(2),spec:w.spec||null,jobs:Math.round(w.jobs),workers:Math.round(w.workers),unrest:+w.unrest.toFixed(2),tiles:w.tiles.join('/')}))}})())`));
async function closeSheets() { for (let k = 0; k < 3; k++) { const s = await read(); if (!s.sheet) return; await key('Escape', 'Escape', 27); await sleep(200); } }
async function setSpeed(n) { await bclick({ sel: `#speeds button[data-sp="${n}"]`, wait: 150 }); }
async function pause() { const s = await read(); if (s.speed !== 0) await setSpeed(0); }
async function mode(m) { const s = await read(); if (s.mode === m) return; await bclick({ sel: '#modes button', text: m === 'planet' ? 'planet' : 'settlement', wait: 600 }); await sleep(600); }
async function confirmBar(label) { // press the real Build button of the confirm bar if it is up
  const s = await read(); if (!s.confirm) return false; const t = await ev("document.getElementById('c-text').innerText"); await bclick({ sel: '#c-ok', wait: 600 }); log(`  confirm: ${label}: ${t.slice(0, 150)}`); return true; }
async function enterTown(i) { await mode('planet'); await sleep(300); await bclick({ sel: `#setlist button[data-i="${i}"]`, wait: 1400 }); await sleep(1500); const s = await read(); return s.mode === 'town'; }
async function planClick(label) { // press 'Plan this town' then Build
  await ev("document.getElementById('plansbox').scrollIntoView({block:'start'});1"); await sleep(200);
  const r = await bclick({ sel: '#pl-plan', wait: 900 }); if (/NOTFOUND/.test(r)) return false;
  const ok = await confirmBar(label); await sleep(500); return ok; }
async function gapClick(label) {
  const dis = await ev("(function(){const b=document.getElementById('pl-gap');return !b||b.disabled})()"); if (dis) return false;
  await ev("document.getElementById('plansbox').scrollIntoView({block:'start'});1"); await bclick({ sel: '#pl-gap', wait: 900 }); const ok = await confirmBar(label); await sleep(400); return ok; }
async function visit(i, why) {
  const s0 = await read(); const t = s0.towns[i]; if (!t || t.lost) return;
  if (!(await enterTown(i))) { log(`  could not open town ${i}`); return; }
  let built = 0; const f0 = s0.funds;
  for (let k = 0; k < 3; k++) { const s = await read(); if (s.funds < 12000) break; const ok = await planClick(t.n); if (!ok) break; built++; if (k === 0 && stat.firstPlan == null) { stat.firstPlan = true; } await sleep(300); }
  if (!t.open) for (let k = 0; k < 2; k++) { const ok = await gapClick(t.n + ' dome'); if (!ok) break; built++; }
  await key('Escape', 'Escape', 27);
  const s1 = await read(); log(`  visited ${t.n} (${t.pop} people, beds ${t.beds}): ${built} builds, ${f0 - s1.funds} cr spent, ${clicks} clicks so far`);
}
async function foundOne() {
  const s = await read(); const cell = await ev(`(function(){const D=Colony.director(Proxima.S);const it=D.items.find(i=>i.kind==='found'&&i.ok);return it?it.cell:-1})()`); if (cell < 0) return false;
  await mode('planet'); await bclick({ sel: '#b-found', wait: 400 });
  await ev(`Proxima.G.lookAtCell(${cell},true);1`); await sleep(700);
  for (let k = 0; k < 2; k++) { const p = await ev(`(function(){const p=Proxima.G.project(${cell});return [p.x,p.y]})()`); clicks++; await api({ cmd: 'click', x: p[0], y: p[1], wait: 500 }); await sleep(500); }
  const s2 = await read(); if (s2.towns.length > s.towns.length) { log(`FOUNDED ${s2.towns[s2.towns.length - 1].n} (cell ${cell}) at year ${s2.year}, towns ${s2.towns.length}`); return true; }
  await bclick({ sel: '#b-found', wait: 300 }); log('  founding failed (cell ' + cell + ')'); return false;
}
async function worksRound() {
  await mode('planet'); const s = await read(); if (s.funds < 25000) return;
  const order = ['habitat', 'recycle', 'yards', 'college', 'reactor', 'vault', 'medicine', 'schooling', 'guard', 'mirror', 'heat'];
  const room = (id, q) => (s.works[id] || 0) + q < ({ habitat: 5, recycle: 5, yards: 5, college: 5 }[id] || 3);
  const q = {}; let added = 0;
  await ev("document.getElementById('worksplate').scrollIntoView({block:'start'});1");
  for (const id of order) { while (added < 5 && room(id, q[id] || 0)) { const dis = await ev(`(function(){const b=document.querySelector('button[data-qa="${id}"]');return !b||b.disabled})()`); if (dis) break; await bclick({ sel: `button[data-qa="${id}"]`, wait: 200 }); q[id] = (q[id] || 0) + 1; added++; if (added >= 5) break; } }
  const dis = await ev("(function(){const b=document.getElementById('q-buy');return !b||b.disabled})()"); if (dis) { await bclick({ sel: '#q-clear', wait: 200 }); return; }
  const lab = await ev("document.getElementById('q-buy').innerText"); await bclick({ sel: '#q-buy', wait: 500 }); await sleep(400);
  const dlg = await read(); if (dlg.sheet) { if (!stat.gateShot) { stat.gateShot = true; await shot('gate_works_' + s.year); } await bclick({ sel: '#sp-yes', wait: 500 }); log(`  WORKS bought through the gate: ${lab.slice(0, 90)}`); }
  await bclick({ sel: '#q-clear', wait: 200 });
}
async function focusAndTrade() {
  await mode('planet'); let s = await read(); if (s.funds < 12000) return;
  await ev("document.getElementById('tradeplate').scrollIntoView({block:'start'});1"); await sleep(300);
  const kinds = ['farm', 'industry', 'science', 'trade', 'home'];
  for (const t of s.towns) { if (t.lost || t.spec || t.pop < 3000) continue; s = await read(); if (s.funds < 9000) break; const k = kinds[t.i % 5];
    await ev(`(function(){const e=document.querySelector('select[data-f="${t.i}"]');if(!e)return 0;e.value='${k}';e.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await sleep(500);
    const d = await read(); if (d.sheet) { await bclick({ sel: '#sp-yes', wait: 500 }); log(`  FOCUS ${t.n}: ${k}`); } }
  // trade routes: link the biggest town to the others, one route per round
  s = await read(); const big = s.towns.filter((t) => !t.lost && t.pop >= 1500).sort((a, b) => b.pop - a.pop); if (big.length >= 2 && s.funds > 9000) {
    const a = big[0], tryB = big.slice(1);
    for (const b of tryB) { const can = await ev(`JSON.stringify(Colony.canRoute(Proxima.S,${a.i},${b.i}))`); if (!JSON.parse(can).ok) continue;
      await ev(`(function(){const x=document.getElementById('rt-a'),y=document.getElementById('rt-b');x.value='${a.i}';x.dispatchEvent(new Event('change',{bubbles:true}));const y2=document.getElementById('rt-b');y2.value='${b.i}';y2.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await sleep(400);
      await bclick({ sel: '#rt-go', wait: 500 }); const d = await read(); if (d.sheet) { await bclick({ sel: '#sp-yes', wait: 500 }); log(`  ROUTE ${a.n} - ${b.n}`); } break; } }
}
async function main() {
  fs.writeFileSync(LOG, '');
  let s = await read(); log(`START year ${s.year}, ${s.towns.length} towns, ${s.pop} people, ${s.funds} cr`);
  const T0 = Date.now(); let cycle = 0, lastShotYear = -99, rot = 0, stalls = 0;
  while (true) {
    await closeSheets(); s = await read();
    if (s.won) { log(`WON at year ${s.year}: ${s.pop} people, ${s.land}% land`); await shot('end_won'); return 'won'; }
    if (s.lost) { log(`LOST at year ${s.year}`); await shot('end_lost'); return 'lost'; }
    if (s.year >= UNTIL) { log(`REACHED year ${s.year} (limit)`); await shot('end_limit'); return 'limit'; }
    await pause(); await mode('planet'); s = await read();
    log(`C${cycle} year ${s.year} pop ${s.pop} land ${s.land}% towns ${s.towns.filter((t) => !t.lost).length} funds ${s.funds} routes ${s.routes} stag ${s.stag} clicks ${clicks} NOW: ${s.now.replace(/\s+/g, ' ').slice(0, 110)}`);
    if (s.year - lastShotYear >= 50) { lastShotYear = s.year; await shot(`planet_y${s.year}`); }
    // 1. found towns while the land goal lacks and the cap allows
    const alive = s.towns.filter((t) => !t.lost).length;
    if (alive < MAXT && s.funds > 40000 && s.ip >= 450) { for (let k = 0; k < 1; k++) { if (await foundOne()) { const n = (await read()).towns.length - 1; await visit(n, 'new town'); } else break; } }
    // 2. towns, each looked at in turn: the ones with beds nearly full or no job blocks first
    s = await read(); const bad = (t) => (t.fr < 0.99 ? 1 : 0) + (t.pw < 0.99 ? 1 : 0), order = s.towns.filter((t) => !t.lost && t.pop >= 900).sort((a, b) => bad(b) - bad(a) || (b.pop / Math.max(1, b.beds)) - (a.pop / Math.max(1, a.beds)));
    const per = Math.min(order.length, 5); if (order.some((t) => bad(t))) rot = 0; for (let k = 0; k < per; k++) await visit(order[(rot + k) % order.length].i, 'round'); rot += per;
    // 3. credits: research tiers, focus and trade
    await worksRound(); await focusAndTrade();
    await mode('planet'); s = await read(); if (s.stag) { log('  stagnation flag is up'); }
    // 4. time: the game's own Fastest button, a few real seconds, then the loop pauses again
    await setSpeed(3); const run = 14000; await sleep(run); cycle++;
    const wall = (Date.now() - T0) / 60000; if (wall > (+process.env.WALLMIN || 240)) { log('WALL LIMIT'); return 'wall'; }
    const s3 = await read(); if (s3.year === s.year) { if (++stalls > 4) { log('clock does not move: ' + s3.now); await shot('stuck'); return 'stuck'; } } else stalls = 0;
  }
}
main().then((r) => { log('RESULT ' + r + `, ${clicks} clicks, ${keys} key presses`); process.exit(0); }).catch((e) => { log('ERROR ' + e.message); process.exit(1); });
