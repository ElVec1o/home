// Playtest driver: launches headless Chrome, exposes an HTTP command API on :9333. Real input via CDP Input.dispatch*.
const { spawn } = require('child_process'); const http = require('http'); const fs = require('fs');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9421, DBG = 9321;
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=/private/tmp/claude-501/s/950276195090/scratchpad/prof11', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0, pend = {}, logs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function send(method, params = {}) { return new Promise((res, rej) => { const i = ++id; pend[i] = { res, rej }; ws.send(JSON.stringify({ id: i, method, params })); }); }
async function boot() {
  for (let k = 0; k < 600; k++) { try { const t = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); const p = t.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(200); }
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { d.error ? pend[d.id].rej(new Error(JSON.stringify(d.error))) : pend[d.id].res(d.result); delete pend[d.id]; }
    else if (d.method === 'Runtime.consoleAPICalled') { const a = d.params.args.map(x => x.value ?? x.description ?? '').join(' '); logs.push(d.params.type + ': ' + a); }
    else if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text)); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
}
let cur = { w: 1280, h: 720, touch: false };
async function size(w, h, touch) { cur = { w, h, touch: !!touch };
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: 5 }); }
const mod = m => (m || 0);
async function mouse(type, x, y, o = {}) { return send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: o.button || 'none', buttons: o.buttons || 0, clickCount: o.clickCount || 0, modifiers: mod(o.mod) }, o.dx !== undefined ? { deltaX: o.dx, deltaY: o.dy } : {})); }
const cmds = {
  async nav(a) { logs = []; await send('Page.navigate', { url: a.url }); await sleep(a.wait || 1500); return 'ok'; },
  async size(a) { await size(a.w, a.h, a.touch); return 'ok'; },
  async eval(a) { const r = await send('Runtime.evaluate', { expression: a.js, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return 'ERR ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
  async click(a) { await mouse('mouseMoved', a.x, a.y); await mouse('mousePressed', a.x, a.y, { button: a.button || 'left', buttons: a.button === 'right' ? 2 : 1, clickCount: 1, mod: a.mod }); await sleep(a.hold || 40); await mouse('mouseReleased', a.x, a.y, { button: a.button || 'left', clickCount: 1, mod: a.mod }); await sleep(a.wait ?? 150); return 'ok'; },
  async move(a) { await mouse('mouseMoved', a.x, a.y); await sleep(a.wait ?? 60); return 'ok'; },
  async drag(a) { const n = a.steps || 12; await mouse('mouseMoved', a.x1, a.y1); await mouse('mousePressed', a.x1, a.y1, { button: a.button || 'left', buttons: a.button === 'right' ? 2 : 1, clickCount: 1 });
    for (let i = 1; i <= n; i++) { await mouse('mouseMoved', a.x1 + (a.x2 - a.x1) * i / n, a.y1 + (a.y2 - a.y1) * i / n, { button: a.button || 'left', buttons: a.button === 'right' ? 2 : 1 }); await sleep(16); }
    await mouse('mouseReleased', a.x2, a.y2, { button: a.button || 'left', clickCount: 1 }); await sleep(a.wait ?? 200); return 'ok'; },
  async wheel(a) { await mouse('mouseMoved', a.x, a.y); for (let i = 0; i < (a.n || 1); i++) { await mouse('mouseWheel', a.x, a.y, { dx: 0, dy: a.dy }); await sleep(30); } await sleep(150); return 'ok'; },
  async key(a) { const o = { key: a.key, code: a.code || ('Key' + a.key.toUpperCase()), windowsVirtualKeyCode: a.vk || a.key.toUpperCase().charCodeAt(0), text: a.key.length === 1 ? a.key : undefined };
    await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown' }, o)); await sleep(a.hold || 60); await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o)); await sleep(80); return 'ok'; },
  async touch(a) { // pts: [{x,y}], path: array of arrays of points (one array per step)
    const T = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 })) });
    const path = a.path; await T('touchStart', path[0]); for (let i = 1; i < path.length; i++) { await sleep(18); await T('touchMove', path[i]); } await sleep(a.hold || 30); await T('touchEnd', []); await sleep(a.wait ?? 250); return 'ok'; },
  async shot(a) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(a.file, Buffer.from(r.data, 'base64')); return a.file; },
  async logs(a) { const l = logs.slice(); if (a.clear) logs = []; return l; },

  async bclick(a) { const r = await cmds.eval({ js: `(function(){const q=${JSON.stringify(a.sel||null)},t=${JSON.stringify(a.text||null)};let els=q?[...document.querySelectorAll(q)]:[...document.querySelectorAll('button,a,[role=button],.tab,summary,h3,h2,.fold,label,div,span')];if(t)els=els.filter(e=>e.offsetParent!==null&&(e.innerText||'').trim().toLowerCase().startsWith(t.toLowerCase()));els=els.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0});els.sort((x,y)=>x.querySelectorAll('*').length-y.querySelectorAll('*').length);const e=els[${a.i||0}];if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,t:(e.innerText||'').slice(0,30)}})()` }); if (!r || r.x === undefined) return 'NOTFOUND ' + (a.sel || a.text); await cmds.click({ x: r.x, y: r.y, wait: a.wait }); return 'clicked ' + r.t; },
  async proj(a) { return cmds.eval({ js: `(function(){const p=LScene.project(${a.x},${a.y});return [p.x,p.y,p.front]})()` }); },
  async tclick(a) { const p = await cmds.proj(a); await cmds.click({ x: p[0], y: p[1], wait: a.wait, button: a.button }); return p; },
  async tdrag(a) { const p = await cmds.proj({ x: a.x1, y: a.y1 }), q = await cmds.proj({ x: a.x2, y: a.y2 }); await cmds.drag({ x1: p[0], y1: p[1], x2: q[0], y2: q[1], steps: a.steps || 10, wait: a.wait }); return [p, q]; },
  async cdp(a) { return send(a.method, a.params || {}); },
  async sleep(a) { await sleep(a.ms); return 'ok'; },
  async fps(a) { return cmds.eval({ js: `new Promise(r=>{const t=[];let l=performance.now();const end=l+${a.ms || 3000};function f(n){t.push(n-l);l=n;if(n<end)requestAnimationFrame(f);else{t.shift();const s=t.slice().sort((x,y)=>x-y);r({n:t.length,avg:+(t.reduce((x,y)=>x+y,0)/t.length).toFixed(1),p95:+s[Math.floor(s.length*.95)].toFixed(1),worst:+s[s.length-1].toFixed(1)})}}requestAnimationFrame(f)})` }); },
};
boot().then(() => http.createServer(async (q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', async () => { try { const j = JSON.parse(b || '{}'); const r = await cmds[j.cmd](j); s.end(JSON.stringify({ r })); } catch (e) { s.end(JSON.stringify({ err: String(e) })); } }); }).listen(PORT, () => console.log('ready')));
process.on('exit', () => ch.kill());
