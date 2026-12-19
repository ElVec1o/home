// Long scripted playthrough: real input only; page-side planner is read-only. Logs to longrun.log
const P = require('./player.js'); const { api, ev, sleep, stats, exec } = P;
const fs = require('fs');
const LOG = (m) => { console.log(m); fs.appendFileSync(process.env.PTLOG || 'longrun.log', m + '\n'); };
const SHOTS = '/Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest/';
const J = async (js) => JSON.parse(await ev('JSON.stringify(' + js + ')'));
const sp = (n) => api({ cmd: 'bclick', sel: `#speeds [data-sp="${n}"]`, wait: 40 });
const mode = () => ev("document.querySelector('#modes button.on')?document.querySelector('#modes button.on').innerText:''");
async function toPlanet() { await api({ cmd: 'bclick', sel: '#modes button', i: 0, wait: 600 }); }
async function toTown() { await api({ cmd: 'bclick', sel: '#modes button', i: 1, wait: 1200 }); }
async function enter(i) { await toPlanet(); await api({ cmd: 'bclick', sel: `#setlist button[data-i="${i}"]`, wait: 1500 }); await sleep(800); }
async function dismiss() { // close advisor popups etc.
  await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
}
async function repairs() {
  const list = await J(`(function(){const w=Proxima.W,o=[];for(const d of w.domes) if(!d.gone&&d.breach) o.push([d.x,d.y,'dome']);for(const s of w.st) if(!s.gone&&s.off>0&&s.type!=='dome') o.push([Math.floor(s.cx),Math.floor(s.cy),s.type]);return o.slice(0,4)})()`);
  for (const [x, y, t] of list) {
    await api({ cmd: 'bclick', sel: '[data-t=look]', wait: 60 });
    await P.frame([[x, y]]);
    await api({ cmd: 'tclick', x: x + 0.5, y: y + 0.5, wait: 400 });
    const r = await api({ cmd: 'bclick', text: 'Send a repair crew', wait: 400 });
    LOG('   repair ' + t + ' at ' + x + ',' + y + ' -> ' + r);
  }
}
async function manageTown(i, rounds) {
  await enter(i); await sp(0);
  await api({ cmd: 'key', key: 'Home', code: 'Home', vk: 36 });
  const s0 = await stats();
  await repairs();
  for (let r = 0; r < rounds; r++) {
    const p = await J('__pt.plan()');
    if (!p.intents.length) { LOG(`   ${s0.name}: ${p.why}`); break; }
    LOG(`   ${s0.name}: ${p.why} ${p.intents.map(q => q.t).join(',')}`);
    for (const q of p.intents) await exec(q);
  }
  await dismiss();
}
async function planetStuffDone() { await toPlanet(); }
async function planetStuff() {
  await toPlanet();
  const st = await J(`(function(){const S=Proxima.S,C=Colony;return {year:S.year,ip:S.ip,funds:S.colony.bank.funds,n:S.colony.settlements.length,pop:S.colony.pop,lv:S.levels,diag:{liq:S.diag.liqFrac,ptot:S.diag.ptot,Tterm:S.diag.Tterm,open:S.diag.openOfLand},carbon:S.pCO2+S.pO2,shield:S.shieldTier}})()`);
  // programs, as the bot: set sliders with real clicks + arrow keys
  const rich = st.ip > 120;
  const want = { seed: rich && st.diag.liq > 0.05 ? 2 : 0, co2: rich && st.carbon < 0.30 ? 2 : 0, n2: (rich && st.diag.ptot < 0.9 && st.year < 150) ? 1 : 0, ghg: (st.diag.Tterm < 272 && st.year > 100) ? 1 : (st.diag.Tterm > 288 ? 0 : st.lv.ghg) };
  for (const k of Object.keys(want)) {
    const cur = +(await ev(`document.getElementById('pr-${k}').value`));
    if (cur === want[k]) continue;
    await api({ cmd: 'eval', js: `document.getElementById('pr-${k}').scrollIntoView({block:'center'})` });
    const r = await ev(`(function(){const e=document.getElementById('pr-${k}').getBoundingClientRect();return [e.left+e.width/2,e.top+e.height/2]})()`);
    await api({ cmd: 'click', x: r[0], y: r[1], wait: 100 });  // focus
    const now = +(await ev(`document.getElementById('pr-${k}').value`));
    const d = want[k] - now, key = d > 0 ? 'ArrowRight' : 'ArrowLeft';
    for (let n = 0; n < Math.abs(d); n++) await api({ cmd: 'key', key, code: key, vk: d > 0 ? 39 : 37 });
    LOG(`   program ${k}: ${cur} -> ${await ev(`document.getElementById('pr-${k}').value`)}`);
  }
  if (st.ip > 300 && st.shield < 3) { const t = await ev("(function(){const b=document.getElementById('sh-btn');return b&&!b.disabled&&/^start|^resume|^build/i.test(b.innerText.trim())?b.innerText:''})()"); if (t) { await api({ cmd: 'bclick', sel: '#sh-btn', wait: 100 }); LOG('   shield: ' + t); } }
  // great works from real surplus
  const works = await J(`(function(){const S=Proxima.S,o=[];for(const id of ['vault','reactor','mirror','heat']){const q=Colony.canWork(S,id);if(q.ok)o.push([id,q.cost])}return o})()`);
  if (st.year >= 40) for (const [id, cost] of works) if (st.funds > cost * 1.5 + 8000) { const r = await api({ cmd: 'bclick', sel: `button[data-w="${id}"]`, wait: 400 }); LOG('   works ' + id + ' ' + cost + ' -> ' + r); break; }
  // found: as the bot, every 3 years
  if (st.year > 20 && st.n < 14 && st.year % 3 < 2 && st.funds > 3000 && st.ip > 450) {
    const site = await J(`(function(){const S=Proxima.S,K=S.colony;let best=-1,bs=-1;for(let k=0;k<160;k++){const c=(Math.random()*PlanetModel.NC)|0;const info=Colony.siteInfo(S,c);if(!info.ok)continue;if(K.settlements.some(W=>Colony.angle(W.cell,c)<Colony.FOUND.apart))continue;let sc=0;for(const i of Colony.capCells(c,12))if(K.claim[i]===0&&S.cellType[i]!==1&&S.cellType[i]!==2)sc+=PlanetModel.WBAND[(i/PlanetModel.NS)|0];sc*=(S.hab[c]===2?1.3:1)*(0.6+0.4*info.site.flat);if(sc>bs){bs=sc;best=c}}return best})()`);
    if (site >= 0) {
      await api({ cmd: 'bclick', text: 'Found a settlement', wait: 600 });
      await ev(`Proxima.G.lookAtCell(${site})`); await sleep(1500);   // SCRIPT: turns the globe (drag would do)
      const xy = await J(`(function(){const p=Proxima.G.project(${site});return [p.x,p.y]})()`);
      await api({ cmd: 'click', x: xy[0], y: xy[1], wait: 500 }); await api({ cmd: 'click', x: xy[0], y: xy[1], wait: 3500 });
      const n2 = await J('Proxima.S.colony.settlements.length'); LOG(`   FOUND at cell ${site}: settlements ${st.n} -> ${n2}`); if (n2 > st.n) { await manageTown(n2 - 1, 3); await planetStuffDone(); }
    }
  }
}
(async () => {
  const until = +process.argv[2] || 100, burst = +process.argv[3] || 3000, rounds = +process.argv[4] || 3;
  await P.inject();
  for (let cyc = 0; cyc < 500; cyc++) {
    const s = await J('{y:Proxima.S.year,pop:Proxima.S.colony.pop,n:Proxima.S.colony.settlements.length,f:Proxima.S.colony.bank.funds,won:Proxima.S.won,lost:Proxima.S.colony.lost}');
    LOG(`== year ${s.y} pop ${Math.round(s.pop)} towns ${s.n} funds ${Math.round(s.f)} won ${s.won} lost ${s.lost}`);
    if (s.y >= until || s.lost) break;
    for (let i = 0; i < s.n; i++) { const dead = await J(`Proxima.S.colony.settlements[${i}].lost`); if (!dead) await manageTown(i, rounds); }
    await planetStuff();
    if (cyc % 5 === 0) await api({ cmd: 'shot', file: SHOTS + (process.env.PTTAG || '') + `lr_y${s.y}_${s.n}.png` });
    await toTown(); const t0 = Date.now(); while (Date.now() - t0 < burst) { await sp(3); await sleep(1500); } await sp(0);
    const fp = await api({ cmd: 'fps', ms: 600 }).catch(() => null);
  }
})().catch(e => { LOG('FAILED ' + e.stack); process.exit(1); });
