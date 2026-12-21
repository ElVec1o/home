const L = require('./cr_lib.js');
(async () => {
  await L.api({ cmd: 'size', w: 1280, h: 720 });
  await L.api({ cmd: 'nav', url: 'http://localhost:8140/parts/landfall/index.html?skipintro&r=' + Date.now(), wait: 3500 });
  await L.audit('title', { shot: 'cr_title.png' });
  console.log(JSON.stringify(L.results[0].fails.slice(0,5), null, 1));
})();
