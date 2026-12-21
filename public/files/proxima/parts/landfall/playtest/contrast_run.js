// contrast_run.js [w h] [tag]  : walk the screens of Landfall with real input and measure every text pair (contrast.js). Needs driver3.js (port 9335) and the server on 8140.
// SCRIPT shortcuts (named): localStorage saves for the planet and end-sheet screens, funds written to the treasury to show affordable/unaffordable buttons, S.won set to show the win sheet.
const L = require('./cr_lib.js'); const { api, ev, sleep, audit } = L; const sweep = (...a) => (process.env.TOUCH === '1' ? Promise.resolve() : L.sweep(...a));
const TOUCH = process.env.TOUCH === '1';
const W = +process.argv[2] || 1280, H = +process.argv[3] || 720, TAG = process.argv[4] || (W + 'x' + H);
const URL = 'http://localhost:8140/parts/landfall/index.html?skipintro&r=';
const tag = (s) => 'cr_' + TAG + '_' + s + '.png';
const click = (o) => api(Object.assign({ cmd: 'bclick', wait: 400 }, o));
const hover0 = async (sel, text) => { const r = await ev(`(function(){const q=${JSON.stringify(sel || null)},t=${JSON.stringify(text || null)};let els=[...document.querySelectorAll(q||'button')].filter(e=>e.offsetParent!==null&&e.getBoundingClientRect().width>0);if(t)els=els.filter(e=>(e.innerText||'').trim().toLowerCase().startsWith(t.toLowerCase()));const e=els[0];if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`); if (!r) return false; await api({ cmd: 'move', x: r[0], y: r[1], wait: 500 }); return true; };
const hover = async (a, b) => (TOUCH ? false : hover0(a, b));
const fresh = async (opts) => { opts = opts || {};
  await api({ cmd: 'size', w: W, h: H, touch: !!opts.touch }); await api({ cmd: 'nav', url: URL + Date.now(), wait: 2500 });
  await ev('localStorage.clear();sessionStorage.clear();0'); await api({ cmd: 'nav', url: URL + Date.now(), wait: 3000 }); await L.load(); };
const sheet = async () => (await ev('!document.getElementById("modal").hidden'));
(async () => {
  const big = W >= 1000;
  await fresh({ touch: TOUCH });
  await audit('title', { shot: tag('title') });
  await hover('#m-new'); await audit('title, hover Quick start');
  await hover('#m-how'); await audit('title, hover How to play');
  await click({ text: 'Quick start' });
  await sweep('title', '#title button, #title a, #title label', { tips: true });
  await audit('quick start, worlds, first selected', { shot: tag('quick') });
  const nw = +(await ev('document.querySelectorAll("#worlds button").length'));
  for (let i = 0; i < nw; i++) { await click({ sel: '#worlds button', i, wait: 300 }); await api({ cmd: 'move', x: 5, y: 5 }); await audit('quick start, world ' + i + ' selected', i === 1 ? { shot: tag('quick_w1') } : {}); }
  await hover('#worlds button', 'Lost'); await audit('quick start, hover on another world');
  await click({ sel: '#seed' }); await audit('quick start, seed field focused');
  await click({ text: 'How to play' }); await sleep(300); if (await sheet()) { await audit('How to play sheet', { shot: tag('how') }); await click({ sel: '#modal-close' }); }
  await click({ text: 'Credits' }); await sleep(300); if (await sheet()) { await audit('Credits sheet'); await click({ sel: '#modal-close' }); }
  // the game, with the tutorial
  await click({ sel: '#worlds button', i: 0 }); await click({ text: 'Land', wait: 600 });
  await audit('landing veil (Landing)'); await sleep(5500);
  await audit('town with tutorial step 1', { shot: tag('tut1') });
  for (let k = 0; k < 4; k++) { await click({ sel: '#coach button.primary' }); await sleep(500); await audit('tutorial step ' + (k + 2), k === 2 ? { shot: tag('tut' + (k + 2)) } : {}); }
  await hover('#coach button', 'Skip'); await audit('tutorial, hover Skip');
  // skip the lesson (two clicks), then a free town
  await click({ sel: '#coach .skip' }); await click({ sel: '#coach .skip' }); await sleep(600);
  await ev('Proxima.S.colony.bank.funds=60000;0'); await sleep(600);
  await audit('town, nothing held', { shot: tag('town') });
  await sweep('town', '#game button', { tips: true, max: 60 });
  // tools: every tool button once (selected state), hover on the next
  const tools = await ev('JSON.stringify([...document.querySelectorAll("#tools .toolrow button")].map((b,i)=>[i,(b.innerText||"").trim().slice(0,20),b.disabled]))'); const T = JSON.parse(tools);
  console.log('tools', T.length);
  for (const [i, nm] of T.slice(0, big ? 40 : 6)) { await click({ sel: '#tools .toolrow button', i, wait: 250 }); await api({ cmd: 'move', x: Math.round(W * 0.35), y: Math.round(H * 0.45), wait: 250 }); if (i % 4 === 0 || i < 3) await audit('tool selected: ' + nm, i === 0 ? { shot: tag('tool0') } : {}); }
  if (T.length > 3) { await hover('#tools .toolrow button', T[2][1]); await audit('tool hover (another tool), one selected'); }
  await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
  // unaffordable
  await ev('Proxima.S.colony.bank.funds=10;0'); await sleep(500); await audit('town, funds 10 (buttons disabled / dear)', { shot: tag('broke') });
  await ev('Proxima.S.colony.bank.funds=60000;0'); await sleep(300);
  // overlays
  const ov = await ev('document.querySelectorAll("#overlays button").length');
  for (let i = 0; i < ov; i++) { await click({ sel: '#overlays button', i, wait: 400 }); await audit('overlay ' + i + ': ' + (await ev('document.querySelectorAll("#overlays button")[' + i + '].innerText')), i === 3 ? { shot: tag('overlay3') } : {}); }
  await click({ sel: '#overlays button', i: 0 });
  // views/modes, speeds
  await click({ sel: '#speeds [data-sp="2"]' }); await audit('speed 2 active'); await click({ sel: '#speeds [data-sp="0"]' });
  // tooltip
  await hover('#r-ip', null).catch(() => 0); await ev('0'); await api({ cmd: 'move', x: 120, y: 60, wait: 700 }); await audit('tooltip on a reading');
  await hover('#speeds button'); await audit('tooltip on a speed button');
  // toast and advice and banner (SCRIPT state: power cut + breach through the game's own API)
  await api({ cmd: 'eval', js: 'Proxima.W.bank.funds=60000;0' });
  await ev(`(function(){const W=Proxima.W;for(const s of W.st){if(s.type==='reactor')s.off=20;}W.dirty=true;Proxima.step(2);0})()`); await sleep(800);
  await audit('town, power cut: NOW, chip, advisor, banner', { shot: tag('powercut') });
  await sleep(1200);
  await ev(`(function(){const W=Proxima.W;for(const d of W.domes){d.breach=3;}W.dirty=true;Proxima.step(1);0})()`); await sleep(600); await audit('town, dome breach', {});
  // a failed build: toast
  await click({ sel: '#tools .toolrow button', i: 0 }); await api({ cmd: 'click', x: Math.round(W * 0.05), y: Math.round(H * 0.5), wait: 300 }); await audit('toast (failed build) with tool', {});
  await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
  // side panels: scroll through the town panels and audit each viewport slice
  const sh = await ev('document.getElementById("side").scrollHeight - document.getElementById("side").clientHeight');
  for (let y = 0, k = 0; y <= sh && k < 8; y += Math.max(100, Math.round(H * 0.6)), k++) { await ev('document.getElementById("side").scrollTop=' + y); await sleep(200); await audit('side panel scrolled ' + y, {}); }
  await ev('document.getElementById("side").scrollTop=0');
  // planet
  await click({ text: 'Planet' }); await sleep(1500); await audit('planet view', { shot: tag('planet') });
  await sweep('planet', '#game button', { tips: true, max: 70 });
  const sh2 = await ev('document.getElementById("side").scrollHeight - document.getElementById("side").clientHeight');
  for (let y = 0, k = 0; y <= sh2 && k < 10; y += Math.max(100, Math.round(H * 0.6)), k++) { await ev('document.getElementById("side").scrollTop=' + y); await sleep(250); await audit('planet panel scrolled ' + y, {}); }
  await ev('document.getElementById("side").scrollTop=0');
  await click({ sel: '#b-found' }); await sleep(300); await audit('planet, found mode on');
  await api({ cmd: 'move', x: Math.round(W * 0.3), y: Math.round(H * 0.4), wait: 500 }); await audit('planet, found mode, pointer on the globe', { shot: tag('found') });
  await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
  const ovp = await ev('document.querySelectorAll("#overlays button").length');
  for (let i = 0; i < ovp; i++) { await click({ sel: '#overlays button', i, wait: 500 }); await audit('planet overlay ' + i); }
  // round 11 screens: the works queue and the spend gate, trade and focus, the plan wizard, the stamp tool
  await ev('Proxima.S.colony.bank.funds=400000;0'); await sleep(600);
  await ev('document.getElementById("worksplate").scrollIntoView({block:"start"});0'); await sleep(300);
  await click({ sel: 'button[data-qa="habitat"]' }); await click({ sel: 'button[data-qa="reactor"]' }); await sleep(300); await audit('planet, works with a queue', { shot: tag('queue') });
  await click({ sel: '#q-buy' }); await sleep(500); if (await sheet()) { await audit('spend gate sheet (queue)', { shot: tag('gate') }); await click({ sel: '#sp-no' }); }
  await ev('document.getElementById("tradeplate").scrollIntoView({block:"start"});0'); await sleep(300); await audit('planet, trade and focus', { shot: tag('trade') });
  await ev('document.getElementById("goalplate").scrollIntoView({block:"start"});0'); await sleep(300); await audit('planet, goal with milestones', { shot: tag('mile') });
  await ev('document.getElementById("side").scrollTop=0');
  { const ts = await ev('Proxima.S.colony.settlements.length'); await click({ text: 'Settlement' }); await sleep(1500);
    await ev('document.getElementById("plansbox").scrollIntoView({block:"start"});0'); await sleep(300); await audit('town, Blueprints box', { shot: tag('plans') });
    await click({ sel: '#pl-plan', wait: 900 }); await sleep(500); await audit('town, plan wizard preview with confirm bar', { shot: tag('planbar') });
    await click({ sel: '#c-ok', wait: 600 }); await sleep(600); await audit('town, after the plan is built (Undo at the top)', { shot: tag('planned') });
    await click({ sel: '#h-undo', wait: 500 }); await sleep(400);
    await click({ sel: '#plansbox button[data-q="farm"]', wait: 500 }); await api({ cmd: 'move', x: Math.round(W * 0.3), y: Math.round(H * 0.45), wait: 500 }); await audit('town, Stamp tool with a farm quarter held', { shot: tag('stamp') });
    await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 }); await click({ text: 'Planet' }); await sleep(1000); }
  // end sheets (SCRIPT: win flag, then a lost colony)
  await ev('Proxima.S.won=true;Proxima.S._wonSaved=false;Proxima.step(12);0'); await sleep(800); if (await sheet()) { await audit('end sheet: win', { shot: tag('endwin') }); await click({ sel: '#end-keep' }); }
  await click({ text: 'Menu' }); await sleep(800); await audit('title again (with Continue)', { shot: tag('title2') });
  const n = L.report('contrast_report_' + TAG);
  console.log('DONE distinct failing items:', n, 'console:', JSON.stringify(await api({ cmd: 'logs' })));
})().catch((e) => { console.error('ERR', e); L.report('contrast_report_' + TAG + '_partial'); process.exit(1); });
