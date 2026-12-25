/* ElVec1o's Game Studios: the studio layer added to every Coin-Up release. It never touches game code. */
(() => {
  const me = document.currentScript;
  const { name, version } = me.dataset;
  const base = new URL('.', me.src);
  const framed = window.self !== window.top;

  const boot = document.createElement('div');
  boot.id = 'ev-boot';
  boot.innerHTML = `<img alt="" src="${new URL('mark.png', base)}"><b>ElVec1o's Game Studios</b><strong></strong><span>Version ${version}</span>`;
  boot.querySelector('strong').textContent = name;
  const gone = () => { boot.classList.add('off'); setTimeout(() => boot.remove(), 450); };
  boot.addEventListener('click', gone);
  setTimeout(gone, 1800);
  document.body.appendChild(boot);

  const sign = document.createElement('div');
  sign.id = 'ev-sign';
  sign.textContent = `ElVec1o's Game Studios · v${version}`;
  document.body.appendChild(sign);

  if (!framed) {
    const back = document.createElement('a');
    back.id = 'ev-back';
    back.href = '../../../index.html';
    back.textContent = 'Cabinet';
    document.body.appendChild(back);
  }
})();
