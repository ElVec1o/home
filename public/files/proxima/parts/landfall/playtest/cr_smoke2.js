const L = require('./cr_lib.js');
(async () => {
  await L.ev(`(function(){const b=document.getElementById('m-new');b.style.setProperty('background','#ff8a3c','important');b.style.setProperty('color','#ffd2a8','important');b.style.setProperty('background-image','none','important')})()`);
  await L.audit('SANITY pale on orange');
  console.log(JSON.stringify(L.results[0].fails));
})();
