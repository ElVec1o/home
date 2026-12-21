const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
(async () => {
  await api({ cmd: 'size', w: 1280, h: 720 });
  await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 2500 });
  await ev('localStorage.clear()'); await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3000 }); await L.load();
  await api({ cmd: 'bclick', text: 'Quick start' }); await api({ cmd: 'bclick', text: 'Land', wait: 6500 });
  await api({ cmd: 'bclick', sel: '#coach .skip' }); await api({ cmd: 'bclick', sel: '#coach .skip' }); await sleep(800);
  await ev('Proxima.S.colony.bank.funds=60000;0');
  await api({ cmd: 'bclick', sel: '#overlays button', i: 0 });
  const pos = await ev('(function(){const r=document.querySelector("#speeds button").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()');
  await api({ cmd: 'move', x: pos[0], y: pos[1], wait: 700 });
  await L.audit('dbg', { all: true, hidden: 'dbg_hidden.png', shot: 'dbg_real.png' });
  console.log(JSON.stringify(L.results[0].fails, null, 1));
  console.log(await ev('JSON.stringify([...document.querySelectorAll(".chip, #overlays button.on")].map(c=>[c.innerText,JSON.stringify(c.getBoundingClientRect()),getComputedStyle(c).backgroundColor,getComputedStyle(c).color,getComputedStyle(c).backgroundImage, getComputedStyle(c).animationName]))'));
})();
