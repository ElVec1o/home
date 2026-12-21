const L = require('./cr_lib.js'); const { api, ev, sleep } = L;
(async () => {
  await api({ cmd: 'size', w: 720, h: 420 });
  await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 2500 });
  await ev('localStorage.clear()'); await api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3000 }); await L.load();
  await api({ cmd: 'bclick', text: 'Quick start' }); await api({ cmd: 'bclick', sel: '#tut-on' }); await api({ cmd: 'bclick', text: 'Land', wait: 6500 });
  console.log(await ev(`(function(){const n=document.getElementById('now'),r=n.getBoundingClientRect();const pts=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++){const x=r.left+r.width*(0.1+0.4*j),y=r.top+r.height*(0.15+0.35*i);const t=document.elementFromPoint(x,y);pts.push((t.id||t.className||t.tagName))}
   const rg=document.createRange();rg.selectNodeContents(n.firstChild);const rr=rg.getBoundingClientRect();return JSON.stringify({now:[r.left,r.top,r.width,r.height],text:[rr.left,rr.top,rr.width,rr.height],pts,over:getComputedStyle(n).overflow,disp:getComputedStyle(n).display, plateTop:document.getElementById('nowplate').getBoundingClientRect().top})})()`));
})();
