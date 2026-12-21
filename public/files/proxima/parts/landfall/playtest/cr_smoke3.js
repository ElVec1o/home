const L = require('./cr_lib.js');
(async () => {
  const r = await L.audit('x', { all: true });
  const shot = await L.api({ cmd: 'cdp', method: 'Page.captureScreenshot', params: { format: 'png' } });
  console.log(await L.ev('JSON.stringify([...document.querySelectorAll("#title button")].map(b=>[b.id,b.hidden,b.getBoundingClientRect().width,getComputedStyle(b).color,getComputedStyle(b).backgroundColor]))'));
})();
