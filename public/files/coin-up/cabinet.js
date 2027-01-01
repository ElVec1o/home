(async () => {
  const $ = (id) => document.getElementById(id);
  const { games, cabinet } = await fetch('games.json', { cache: 'no-cache' }).then((r) => r.json());
  const touch = matchMedia('(pointer: coarse)').matches;
  let mode = touch && Math.min(screen.width, screen.height) < 700 ? 'phone' : 'computer';
  let at = Math.max(0, games.findIndex((g) => g.id === location.hash.slice(1)));
  let playing = false;
  $('ver').textContent = `v${cabinet.version}`;

  games.forEach((g, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<img src="shots/${g.id}.jpg" alt=""><span></span>`;
    b.querySelector('span').textContent = g.name;
    b.onclick = () => { stop(); pick(i); };
    b.ondblclick = () => { pick(i); play(); };
    li.appendChild(b);
    $('list').appendChild(li);
  });

  function pick(i) {
    at = (i + games.length) % games.length;
    const g = games[at];
    history.replaceState(null, '', `#${g.id}`);
    $('title').textContent = g.name;
    $('meta').textContent = `${g.tag} · v${g.version}`;
    $('about').textContent = g.description;
    $('shot').src = `shots/${g.id}.jpg`;
    $('shot').alt = `${g.name} title screen`;
    [...$('list').children].forEach((li, n) => li.classList.toggle('on', n === at));
    layout();
  }

  /* a double click on the picture starts the game too */
  $('shot').ondblclick = () => { if (!playing) play(); };

  function layout() {
    document.body.dataset.mode = mode;
    document.body.dataset.shape = games[at].shape;
    document.body.classList.toggle('playing', playing);
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode && b.tagName === 'BUTTON'));
    const keys = mode === 'computer' ? games[at].keys : null;
    $('keys').hidden = !keys;
    $('keys').replaceChildren(...(keys || []).map(([key, does]) => {
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does }));
      return row;
    }));
    $('play').hidden = playing;
    $('stop').hidden = $('full').hidden = !playing;
  }

  function play() {
    const g = games[at];
    /* On a touch device the game gets the whole screen, and goes full screen on the tap that starts it. */
    if (touch) { openFull(g); return; }
    const frame = document.createElement('iframe');
    frame.src = g.path;
    frame.title = g.name;
    frame.allow = 'fullscreen; autoplay; camera';
    frame.onload = () => frame.contentWindow.focus();
    $('screen').appendChild(frame);
    playing = true;
    layout();
    document.querySelector('.bezel').scrollIntoView({ block: 'start' });
  }

  const root = document.documentElement;
  const ask = root.requestFullscreen || root.webkitRequestFullscreen;

  function openFull(g) {
    /* no full screen call (iPhone): go to the game's own page, which fills the window */
    if (!ask) { location.href = g.path; return; }
    const lock = () => { if (g.orient === 'landscape' || g.orient === 'portrait') screen.orientation?.lock?.(g.orient).catch(() => {}); };
    try { ask.call(root, { navigationUI: 'hide' })?.then?.(lock, () => {}); } catch (_) { /* the game asks again on a touch */ }
    const frame = document.createElement('iframe');
    frame.id = 'ev-phone';
    frame.src = g.path;
    frame.title = g.name;
    frame.allow = 'fullscreen; autoplay; camera';
    frame.onload = () => frame.contentWindow.focus();
    document.body.appendChild(frame);
    document.body.classList.add('phone-play');
    history.pushState({ game: g.id }, '');
  }

  function closeFull() {
    const frame = document.getElementById('ev-phone');
    if (!frame) return;
    frame.remove();
    document.body.classList.remove('phone-play');
    screen.orientation?.unlock?.();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  /* the phone's back button and the game's "Cabinet" tab both lead here */
  addEventListener('popstate', closeFull);
  addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'ev:close' && document.getElementById('ev-phone')) history.back(); });
  $('home').hidden = !(touch && !ask && !navigator.standalone);

  function stop() {
    $('screen').querySelector('iframe')?.remove();
    playing = false;
    layout();
  }

  document.querySelectorAll('button[data-mode]').forEach((b) => { b.onclick = () => { stop(); mode = b.dataset.mode; layout(); }; });
  $('prev').onclick = () => { stop(); pick(at - 1); };
  $('next').onclick = () => { stop(); pick(at + 1); };
  $('play').onclick = play;
  $('stop').onclick = stop;
  const refocus = () => $('screen').querySelector('iframe')?.contentWindow.focus();
  $('full').onclick = () => $('screen').requestFullscreen?.().then(refocus);
  document.addEventListener('fullscreenchange', refocus);
  addEventListener('keydown', (e) => {
    if (playing) {
      /* a key meant for the game must not press a cabinet button: hand the keyboard back */
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'KeyX') {
        e.preventDefault();
        refocus();
      }
      return;
    }
    if (e.key === 'ArrowLeft') pick(at - 1);
    else if (e.key === 'ArrowRight') pick(at + 1);
    else if (e.key === 'Enter' && e.target === document.body) play();
  });
  pick(at);
})();
