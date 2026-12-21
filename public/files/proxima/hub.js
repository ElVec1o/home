/* Hub: boot, intro film (first visit, or on request), the title with the three parts and the Ark Manifest.
   Studio rule (Sotto): the menu never waits for scenery. This file and the small shell are all the page needs to show the title and its links.
   The 3D library, the Earth pictures and the film are loaded afterwards, with a visible progress line, and the page works without them. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  let art = null, earthTex = null, hubUp = false;

  /* ---------- lazy files: one try, one retry, never twice the same request ---------- */
  const scripts = {};
  function loadScript(src) {
    if (scripts[src]) return scripts[src];
    return scripts[src] = new Promise((ok, no) => {
      const once = n => {
        const s = document.createElement('script');
        s.src = src + (n ? '?retry=' + Date.now() : ''); s.dataset.lazy = '1';      // index.html's reload-on-failure handler leaves lazy files to this code
        s.onload = () => ok(); s.onerror = () => { s.remove(); if (n < 1) once(n + 1); else { delete scripts[src]; no(new Error('did not arrive: ' + src)); } };
        document.head.appendChild(s);
      };
      once(0);
    });
  }

  /* ---------- what is still arriving: the boot bar while the card is up, a small line on the title after ---------- */
  const scen = { state: 'idle', f: 0, text: '' };
  function say(f, text, state) {
    if (state) scen.state = state; scen.f = f; scen.text = text;
    const pct = Math.round(f * 100) + '%', box = $('scenic');
    if (box) { box.hidden = scen.state === 'ready'; box.dataset.state = scen.state; box.querySelector('b').textContent = scen.state === 'loading' ? text + ' ' + pct : text; box.querySelector('i').style.width = pct; }
    if (filmWait) { $('bootbar').style.width = pct; $('bootline').textContent = scen.state === 'failed' ? text : 'Loading the film ' + pct; }
  }
  let filmWait = false;

  /* download with a real byte count (the picture of the Earth is 2 MB: on a slow line the player sees it move) */
  function fetchBlob(url, onbytes) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'blob';
      x.onprogress = e => { if (e.lengthComputable) onbytes(e.loaded, e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? ok(x.response) : no(new Error('HTTP ' + x.status + ' ' + url)));
      x.onerror = () => no(new Error('network ' + url)); x.ontimeout = x.onerror; x.send();
    });
  }
  async function earthPictures(T, progress) {
    const got = [0, 0], tot = [1.8e6, 0.26e6];      // SOURCE sizes of day.jpg and night.jpg, used until the server states them
    const one = async (i, url, srgb) => {
      const blob = await fetchBlob(url, (a, b) => { got[i] = a; tot[i] = b; progress((got[0] + got[1]) / (tot[0] + tot[1])); });
      const u = URL.createObjectURL(blob);
      try { return await new Promise((ok, no) => new T.TextureLoader().load(u, t => { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.wrapS = T.RepeatWrapping; ok(t); }, undefined, no)); } finally { URL.revokeObjectURL(u); }
    };
    const a = await Promise.all([one(0, 'assets/earth/day.jpg', true), one(1, 'assets/earth/night.jpg', false)]);
    return { day: a[0], night: a[1] };
  }

  let sceneP = null, filmP = null;
  function scenery() {
    if (sceneP) return sceneP;
    say(0.02, 'Loading the planet picture', 'loading');
    sceneP = (async () => {
      await loadScript('core/gfx.js'); say(0.08, 'Loading the planet picture');
      await loadScript('core/earth.js'); say(0.12, 'Loading the planet picture');
      const lib = Gfx.ready(); await lib; say(0.3, 'Loading the planet picture');
      earthTex = await earthPictures(Gfx.T, f => { const p = 0.3 + f * 0.7; say(p, 'Loading the planet picture'); });
      say(1, 'Ready', 'ready');
    })();
    sceneP.catch(e => { console.warn(e); say(0, 'The planet picture did not arrive. The menu and the games still work: reload to try again.', 'failed'); });
    return sceneP;
  }
  function film() {
    if (filmP) return filmP;
    filmP = (async () => { await scenery(); if (filmWait) say(0.9, 'Loading the film'); await loadScript('intro/ark.js'); if (filmWait) say(0.95, 'Loading the film'); await loadScript('intro/intro.js'); })();
    filmP.catch(e => { console.warn(e); filmP = null; });
    return filmP;
  }

  /* ---------- the title ---------- */
  function hubScene() {
    const st = Gfx.stage($('hubart'), { bloom: 0.3, radius: 0.5, thresh: 1.1, exposure: 1.0, fov: 30 });
    const T = st.T; st.camera.far = 8000; st.scene.add(Gfx.stars(7000, 4000, 14, false));
    const E = Gfx.earth(earthTex, 100); st.scene.add(E.group);
    const sunDir = new T.Vector3(0.62, 0.16, -0.77).normalize(); E.setSun(sunDir); E.u.uCloud.value = 1;
    E.group.position.set(95, -48, -40);
    st.onFrame((dt, t) => { E.group.rotation.y += dt * 0.004; E.u.uT.value = t; const a = 0.2 + Math.sin(t * 0.04) * 0.05; st.camera.position.set(Math.sin(a) * 330, 10, Math.cos(a) * 330); st.camera.lookAt(60, -30, 0); });
    st.start(); return st;
  }
  function startArt() {
    if (!hubUp || art || scen.state !== 'ready' || !window.Gfx || !earthTex) return;
    try { art = hubScene(); $('hubart').classList.add('on'); } catch (e) { console.warn(e); say(0, 'The planet picture could not be drawn on this device. The menu and the games still work.', 'failed'); }
  }

  const SAVES = { exodus: 'proxima-exodus-v1', passage: 'proxima-passage-v1', landfall: 'proxima-landfall-v1' };
  const WHO = { part1: 'Part I', part2: 'Part II', default: 'a ready-made Ark' };
  function hasSave(k) { try { return !!localStorage.getItem(SAVES[k]); } catch (e) { return false; } }
  function chainState() {
    const m = Manifest.load();
    const base = { exodus: 'Strategy', passage: 'Mystery + strategy', landfall: 'City builder' };
    for (const k of Object.keys(base)) {
      const em = $('s-' + k); if (!em) continue;
      const chained = m && k !== 'exodus', saved = hasSave(k);
      // two short lines: what kind of game it is, then where it stands in the chain (the chain was invisible: three cards with a genre each)
      const line2 = chained ? 'Chained from ' + (WHO[m.origin] || m.origin) : k === 'exodus' ? (saved ? 'Saved game' : 'Start here') : 'Standalone start';
      em.textContent = base[k] + '\n' + line2 + (saved && (chained || k !== 'exodus') ? ' · saved game' : '');
      em.className = chained || saved ? 'chain' : k === 'exodus' ? 'start' : '';
    }
    const rail = $('parts'); if (rail) rail.classList.toggle('linked', !!m);
    return m;
  }

  function showHub() {
    if (hubUp) return;
    hubUp = true; $('hub').hidden = false; chainState();
    if (window.ProxAudio) ProxAudio.theme('hub');                                  // quiet ambience; waits for the first gesture, respects mute
    scenery().then(startArt, () => {}); startArt();
    $('parts').querySelector('a').focus();
  }
  function playIntro(after) {
    const go = () => {
      if (art) art.stop();
      if (window.ProxAudio) ProxAudio.theme(null);
      $('hub').hidden = true; hubUp = false;
      Intro.play($('intro'), { seek: +q.get('seek') || 0, done() { try { localStorage.setItem('proxima-seen-intro', '1'); } catch (e) { /* none */ } after(); } });
    };
    if (window.Intro && window.Gfx) return go();
    const b = $('h-intro'); b.disabled = true; const t0 = b.textContent; b.textContent = 'Loading the film';
    film().then(() => { b.disabled = false; b.textContent = t0; go(); }, () => { b.disabled = false; b.textContent = t0; Shell.sheet('The film did not load', '<p>The opening film needs files that did not arrive, and the 3D library from the network. The three parts do not need the film. Check the connection and try again.</p>'); });
  }
  function reshow() { hubUp = false; showHub(); if (art) art.start(); }

  document.querySelectorAll('.verline').forEach(n => { n.textContent = 'v' + (window.VERSION || ''); });
  $('h-intro').onclick = () => playIntro(reshow);
  $('h-credits').onclick = () => Shell.credits(window.VERSION || '0.1');
  $('h-chain').onclick = () => {
    const m = Manifest.load();
    Shell.sheet('The Ark Manifest', `<p>The three parts share one small file, the <b>Ark Manifest</b>: who boarded, how diverse they are, the ship, what was learned, the cargo, the culture, what the telescopes saw of Proxima b, and what became of Earth. Part I writes it, Part II updates it, Part III reads it. Each part can also start alone from a ready-made one.</p>
      ${m ? `<p><b>Saved now:</b> ${Manifest.summary(m)}.</p><p><button id="mf-clear">Forget it</button></p>` : '<p>No manifest saved yet. Finish Part I (or Part II) to make one, or start any part on its own.</p>'}
      <p class="small">Stored only in this browser.</p>`);
    const b = $('mf-clear'); if (b) b.onclick = () => { Manifest.clear(); chainState(); Shell.closeSheet(); };
  };

  /* ---------- boot: lettering only, then the gate. The scenery arrives behind it ---------- */
  function boot() {
    const bar = $('bootbar'), line = $('bootline');
    const seen = (() => { try { return localStorage.getItem('proxima-seen-intro') === '1'; } catch (e) { return false; } })();
    const wantFilm = q.has('intro') || (!seen && !q.has('nointro'));
    const toHub = () => { filmWait = false; $('boot').hidden = true; showHub(); };
    const proceed = () => {
      if (!wantFilm) return toHub();
      if (window.Intro && window.Gfx && scen.state === 'ready') return $('boot').hidden = true, playIntro(reshow);
      // the film's files are still coming: the card stays, with the same bar, and any key or tap goes on to the menu
      filmWait = true; $('bootgo').hidden = true; $('bootbar').style.width = Math.round(scen.f * 100) + '%'; line.textContent = 'Loading the film ' + Math.round(scen.f * 100) + '%';
      $('boothint').hidden = false; $('boothint').textContent = (touch ? 'TAP' : 'PRESS ANY KEY') + ' TO GO TO THE MENU WITHOUT IT';
      let left = false; const leave = () => { if (left) return; left = true; removeEventListener('keydown', leave); removeEventListener('click', leave); toHub(); };
      setTimeout(() => { addEventListener('keydown', leave); addEventListener('click', leave); }, 350);      // the press that opened the gate must not close this too
      film().then(() => { if (left) return; left = true; removeEventListener('keydown', leave); removeEventListener('click', leave); filmWait = false; $('boot').hidden = true; playIntro(reshow); }, () => { leave(); });
    };
    const run = async () => {
      bar.style.width = '10%'; line.textContent = 'Loading lettering';
      await Shell.fontsReady;
      scenery().catch(() => {});                                                   // starts now, in the background; the gate does not wait for it
      bar.style.width = '100%'; line.textContent = 'Ready';
      if (q.has('skipintro')) { toHub(); return; }
      $('bootgo').hidden = false; $('bootgo').textContent = touch ? 'TAP TO START' : 'PRESS ANY KEY';
      $('boothint').hidden = false;
      const go = e => {
        removeEventListener('keydown', go); removeEventListener('click', go); if (e && e.type === 'keydown') e.preventDefault();
        if (window.ProxAudio && ProxAudio.unlock) { try { ProxAudio.unlock(); } catch (x) { /* none */ } }      // the first tap or key is the permission for sound
        proceed();
      };
      addEventListener('keydown', go); addEventListener('click', go);      // click, not pointerdown: on a phone only the lifted finger counts as the permission for sound
    };
    run().catch(e => { console.error(e); line.textContent = 'A file did not arrive. Reload the page.'; });
  }
  boot();
  window.Hub = { playIntro: after => playIntro(after || reshow), showHub, scenery };
})();
