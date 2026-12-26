/* ElVec1o's Game Studios: the studio layer added to every Coin-Up release. It never touches game code. */
(() => {
  const me = document.currentScript;
  const { name, version, orient } = me.dataset;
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

  /* one rotate rule for every game: on a touch device held the wrong way, cover the screen and stop the game's frames */
  if (orient !== 'landscape' && orient !== 'portrait') return;
  let win = window;
  try { if (window.top.innerWidth) win = window.top; } catch (_) { /* framed by another site */ }
  const turn = document.createElement('div');
  turn.id = 'ev-turn';
  turn.setAttribute('role', 'alertdialog');
  turn.innerHTML = `<i></i><b>Turn your phone ${orient === 'landscape' ? 'sideways' : 'upright'}</b><span>This game is played ${orient === 'landscape' ? 'in landscape' : 'in portrait'}. If nothing happens, switch off rotation lock.</span>`;
  turn.dataset.want = orient;
  if (!framed) turn.insertAdjacentHTML('beforeend', '<a href="../../../index.html">Back to the cabinet</a>');
  turn.hidden = true;
  document.body.appendChild(turn);

  const frame = window.requestAnimationFrame.bind(window);
  let held = [];
  window.evRotated = false;
  window.requestAnimationFrame = (cb) => frame((t) => (window.evRotated ? held.push(cb) : cb(t)));

  const check = () => {
    const w = win.innerWidth, h = win.innerHeight;
    const touch = win.matchMedia('(pointer: coarse)').matches;
    /* a tablet on its side has room for an upright game, so only phones are asked to stand up */
    const wrong = touch && (orient === 'landscape' ? h > w : w > h && h < 600);
    if (wrong === window.evRotated) return;
    window.evRotated = wrong;
    turn.hidden = !wrong;
    window.dispatchEvent(new CustomEvent('ev:rotate', { detail: wrong }));
    if (!wrong) { const queue = held; held = []; queue.forEach((cb) => window.requestAnimationFrame(cb)); }
  };
  win.addEventListener('resize', check);
  win.addEventListener('orientationchange', () => setTimeout(check, 250));
  window.addEventListener('pagehide', () => win.removeEventListener('resize', check));
  check();
})();
