/* ElVec1o's Game Studios: the studio layer added to every Coin-Up release. It never touches game code. */
(() => {
  const me = document.currentScript;
  const { name, version, orient } = me.dataset;
  const base = new URL('.', me.src);
  const framed = window.self !== window.top;
  /* on a phone the cabinet opens the game in a full-screen frame of its own, which the game has to be able to close */
  let phoneFrame = false;
  try { phoneFrame = window.frameElement?.id === 'ev-phone'; } catch (_) { /* framed by another site */ }
  const toCabinet = (a) => { if (phoneFrame) a.addEventListener('click', (e) => { e.preventDefault(); window.parent.postMessage('ev:close', location.origin); }); };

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

  if (!framed || phoneFrame) {
    const back = document.createElement('a');
    back.id = 'ev-back';
    back.href = '../../../index.html';
    back.textContent = 'Cabinet';
    /* the tab sits where a thumb rests, so on a touch screen one stray touch must not throw a match away */
    if (window.matchMedia('(pointer: coarse)').matches) {
      let armed = 0;
      back.addEventListener('click', (e) => {
        if (armed) return;
        e.preventDefault(); e.stopImmediatePropagation();
        back.textContent = 'Leave? Tap again'; back.classList.add('ask');
        armed = setTimeout(() => { armed = 0; back.textContent = 'Cabinet'; back.classList.remove('ask'); }, 2500);
      });
    }
    toCabinet(back);
    document.body.appendChild(back);
  }

  let win = window;
  try { if (window.top.innerWidth) win = window.top; } catch (_) { /* framed by another site */ }

  /* every game plays full screen on touch devices. A browser only allows that from a touch, so the first one does it,
     and the next one again after the player has left. iPhones have no such call: there the Home Screen app is the way. */
  const doc = win.document, root = doc.documentElement;
  const ask = root.requestFullscreen || root.webkitRequestFullscreen;
  const isFull = () => doc.fullscreenElement || doc.webkitFullscreenElement;
  const lock = () => { if (isFull() && (orient === 'landscape' || orient === 'portrait')) win.screen.orientation?.lock?.(orient).catch(() => {}); };
  if (ask && win.matchMedia('(pointer: coarse)').matches && !win.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
    const enter = (e) => {
      if (isFull() || e.target.closest?.('#ev-back, #ev-turn a, #bFull, #bFull2, #fs, #fs2, #fsBtn, #btnLockLandscape, input, select')) return;
      try { ask.call(root, { navigationUI: 'hide' })?.catch?.(() => {}); } catch (_) { /* refused: the next touch tries again */ }
    };
    window.addEventListener('touchend', enter, true);
    window.addEventListener('click', enter, true);
  }
  /* once full screen, the phone can be held to the game's orientation (Android) */
  doc.addEventListener('fullscreenchange', lock);
  window.addEventListener('pagehide', () => doc.removeEventListener('fullscreenchange', lock));
  lock();

  /* one rotate rule for every game: on a touch device held the wrong way, cover the screen and stop the game's frames */
  if (orient !== 'landscape' && orient !== 'portrait') return;
  const turn = document.createElement('div');
  turn.id = 'ev-turn';
  turn.setAttribute('role', 'alertdialog');
  turn.innerHTML = `<i></i><b>Turn your phone ${orient === 'landscape' ? 'sideways' : 'upright'}</b><span>This game is played ${orient === 'landscape' ? 'in landscape' : 'in portrait'}. If nothing happens, switch off rotation lock.</span>`;
  turn.dataset.want = orient;
  if (!framed) turn.insertAdjacentHTML('beforeend', '<a href="../../../index.html">Back to the cabinet</a>');
  if (phoneFrame) turn.insertAdjacentHTML('beforeend', '<a href="../../../index.html">Back to the cabinet</a>');
  turn.querySelectorAll('a').forEach(toCabinet);
  /* opt-in, for a landscape game that can draw itself turned 90 degrees (<meta name="ev-sideways">): a phone with
     rotation locked can play all the same. Games without the tag get neither the button nor any other change. */
  let sideways = false;
  if (orient === 'landscape' && document.querySelector('meta[name="ev-sideways"]')) {
    const side = document.createElement('button');
    side.type = 'button';
    side.textContent = 'Rotation locked? Play sideways';
    side.addEventListener('click', () => { sideways = true; window.dispatchEvent(new CustomEvent('ev:sideways')); check(); });
    turn.insertBefore(side, turn.querySelector('a'));
  }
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
    const wrong = touch && (orient === 'landscape' ? h > w && !sideways : w > h && h < 600);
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
