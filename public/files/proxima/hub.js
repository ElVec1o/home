/* Hub: boot, intro film (first visit, or on request), the title with the three parts and the Ark Manifest. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  let art = null;

  let earthTex = null;
  function hubScene() {
    const st = Gfx.stage($('hubart'), { bloom: 0.3, radius: 0.5, thresh: 1.1, exposure: 1.0, fov: 30 });
    const T = st.T; st.camera.far = 8000; st.scene.add(Gfx.stars(7000, 4000, 14, false));
    const E = Gfx.earth(earthTex, 100); st.scene.add(E.group);
    const sunDir = new T.Vector3(0.62, 0.16, -0.77).normalize(); E.setSun(sunDir); E.u.uCloud.value = 1;
    E.group.position.set(95, -48, -40);
    st.onFrame((dt, t) => { E.group.rotation.y += dt * 0.004; E.u.uT.value = t; const a = 0.2 + Math.sin(t * 0.04) * 0.05; st.camera.position.set(Math.sin(a) * 330, 10, Math.cos(a) * 330); st.camera.lookAt(60, -30, 0); });
    st.start(); return st;
  }

  function chainState() {
    const m = Manifest.load();
    $('p2s').textContent = m ? 'Chained from ' + m.origin : 'Mystery + strategy';
    $('p3s').textContent = m ? 'Chained from ' + m.origin : 'City builder';
    $('p2s').className = $('p3s').className = m ? 'chain' : '';
    return m;
  }

  function showHub() {
    $('hub').hidden = false; chainState();
    if (window.ProxAudio) ProxAudio.theme('hub');                                  // quiet ambience; waits for the first gesture, respects mute
    if (!art) art = hubScene(); else art.start();
    $('parts').querySelector('a').focus();
  }
  function playIntro(after) {
    if (art) art.stop();
    if (window.ProxAudio) ProxAudio.theme(null);
    $('hub').hidden = true;
    Intro.play($('intro'), { seek: +q.get('seek') || 0, done() { try { localStorage.setItem('proxima-seen-intro', '1'); } catch (e) { /* none */ } after(); } });
  }

  document.querySelectorAll('.verline').forEach(n => { n.textContent = 'v' + (window.VERSION || ''); });
  $('h-intro').onclick = () => playIntro(showHub);
  $('h-credits').onclick = () => Shell.credits(window.VERSION || '0.1');
  $('h-chain').onclick = () => {
    const m = Manifest.load();
    Shell.sheet('The Ark Manifest', `<p>The three parts share one small file, the <b>Ark Manifest</b>: who boarded, how diverse they are, the ship, what was learned, the cargo, the culture, what the telescopes saw of Proxima b, and what became of Earth. Part I writes it, Part II updates it, Part III reads it. Each part can also start alone from a ready-made one.</p>
      ${m ? `<p><b>Saved now:</b> ${Manifest.summary(m)}.</p><p><button id="mf-clear">Forget it</button></p>` : '<p>No manifest saved yet. Finish Part I (or Part II) to make one, or start any part on its own.</p>'}
      <p class="small">Stored only in this browser.</p>`);
    const b = $('mf-clear'); if (b) b.onclick = () => { Manifest.clear(); chainState(); Shell.closeSheet(); };
  };

  Shell.boot(async prog => {
    prog(0.2, 'Charting the stars');
    try { await Gfx.ready(); } catch (e) { $('bootline').textContent = 'The 3D library did not arrive (needs a network connection to the CDN).'; throw e; }
    prog(0.6, 'Developing the photographs'); earthTex = await Gfx.loadEarthTextures('');
    prog(1, 'Ready');
  }, () => {
    let seen = false; try { seen = localStorage.getItem('proxima-seen-intro') === '1'; } catch (e) { /* none */ }
    if (q.has('intro') || (!seen && !q.has('nointro'))) playIntro(showHub); else showHub();
  });
  window.Hub = { playIntro, showHub };
})();
