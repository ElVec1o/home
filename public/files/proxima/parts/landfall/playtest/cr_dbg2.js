process.env.PTPORT = '9336';
const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
(async () => {
  await api({ cmd: 'size', w: 1280, h: 720 });
  await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 2500 });
  await ev('localStorage.clear()'); await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3000 }); await L.load();
  await api({ cmd: 'bclick', text: 'Quick start' }); await api({ cmd: 'bclick', text: 'Land', wait: 6500 });
  await api({ cmd: 'bclick', sel: '#coach .skip' }); await api({ cmd: 'bclick', sel: '#coach .skip' }); await sleep(800);
  await ev('Proxima.S.colony.bank.funds=60000;0');
  await ev(`(function(){const W=Proxima.W;for(const s of W.st){if(s.type==='reactor')s.off=20;}W.dirty=true;Proxima.step(2);0})()`); await sleep(800);
  await ev(`(function(){const W=Proxima.W;for(const d of W.domes){d.breach=3;}W.dirty=true;Proxima.step(1);0})()`); await sleep(600);
  await api({ cmd: 'bclick', sel: '#tools button', i: 0 }); await api({ cmd: 'click', x: 64, y: 360, wait: 300 });
  await api({ cmd: 'key', key: 'Escape', code: 'Escape', vk: 27 });
  await ev('document.getElementById("side").scrollTop=432'); await sleep(400);
  console.log(await ev('JSON.stringify([...document.querySelectorAll("#tools button")].map(b=>[b.innerText.replace(/\\n/g," "),b.disabled,b.className,getComputedStyle(b).opacity,getComputedStyle(b).color]))'));
  await L.audit('dbg2', { all: true, hidden: 'dbg_hidden.png', shot: 'dbg_real.png' });
  console.log(JSON.stringify(L.results[0].fails.map(f=>[f.text,f.low,f.median,f.worstAt,f.rect]), null, 0));
})();
