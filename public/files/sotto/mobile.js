/* Phones and tablets: played sideways or not at all, and full screen where the device allows it.
 * Android lets a page go full screen and hold itself sideways after a tap. iPhones allow neither from a web page,
 * so there the game blocks the upright view, and full screen comes from adding it to the Home Screen. */
(function () {
  'use strict';
  const mm = q => !!(window.matchMedia && window.matchMedia(q).matches);
  const touch = mm('(pointer: coarse)') || /[?&]touch\b/.test(location.search);
  const phone = touch && Math.min(screen.width || 9999, screen.height || 9999) < 600;
  const standalone = mm('(display-mode: fullscreen)') || mm('(display-mode: standalone)') || window.navigator.standalone === true;
  const root = document.documentElement;
  const api = window.Mobile = { touch, phone, blocked: false };
  if (!touch) return;
  root.classList.add('touch');
  const view = document.querySelector('meta[name="viewport"]');
  // a double tap or a pinch that zooms the whole page leaves a fixed game half off the glass (the map has its own pinch)
  if (view && !phone) view.setAttribute('content', 'width=device-width, initial-scale=1, user-scalable=no');
  if (phone) {
    // lay the game out as on a small computer screen, and let the phone shrink the whole of it to fit. Not under the
    // notch: no layout here keeps clear of it, so the page stays inside the safe area (viewport-fit=cover put the
    // technicians or the controls behind the camera of a modern iPhone held sideways)
    if (view) view.setAttribute('content', 'width=900, user-scalable=no');
    root.classList.add('phone');
    // on a phone narrower than the page, everything shrinks with it but a fingertip does not: what is pressed grows back.
    // The long side of the screen is its width when held sideways (iPhones do not swap screen.width on turning); the
    // page's real scale, once the phone has laid it out, also counts the notch's margins
    const long = Math.max(screen.width || 0, screen.height || 0) || 900;
    const fit = () => {
      if (window.innerHeight > window.innerWidth) return;
      const vv = window.visualViewport, k = Math.min(1, long / 900, vv && vv.scale > 0.3 ? vv.scale : 1);
      root.style.setProperty('--tap', Math.round(Math.min(64, Math.max(48, 40 / k))) + 'px');
      root.classList.toggle('pinched', k < 0.9);
    };
    fit();
    window.addEventListener('resize', fit);
  }

  const canFill = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const filled = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function fill() {
    if (standalone || filled() || !canFill) return;
    const hold = () => { try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (p) p.catch(() => {}); } catch (e) { /* not allowed here */ } };
    try {
      const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen();
      if (p && p.then) p.then(hold, () => {}); else setTimeout(hold, 300);
    } catch (e) { /* not allowed here */ }
  }
  // any tap puts it back to full screen, if the player has left it
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#boot, #title, #rotate')) fill(); }, true);
  // whatever has just popped up ignores the finger for a moment: the same tap must not press something on it
  const guard = box => { box.classList.add('fresh'); setTimeout(() => box.classList.remove('fresh'), 380); };
  document.addEventListener('DOMContentLoaded', () => {
    const watch = new MutationObserver(list => { for (const m of list) {
      if (m.type === 'attributes' && m.attributeName === 'hidden' && !m.target.hidden) guard(m.target);
      for (const n of m.addedNodes || []) if (n.classList && n.classList.contains('panelback')) guard(n);
    } });
    watch.observe(document.body, { childList: true });
    for (const id of ['modal', 'inbox', 'askbox']) { const box = document.getElementById(id); if (box) watch.observe(box, { attributes: true }); }
  });

  function build() {
    const box = document.createElement('div');
    box.id = 'rotate';
    box.innerHTML = '<div class="handset" aria-hidden="true"></div><h2>Turn your ' + (phone ? 'phone' : 'tablet') + ' sideways</h2><p>Sotto is played in landscape only.</p>' +
      (canFill ? '<p class="small">Tap to go full screen.</p>' : standalone ? '' : '<p class="small">If it does not turn, switch off the rotation lock.<br>For full screen: tap <b>Share</b>, then <b>Add to Home Screen</b>, and open Sotto from there.</p>');
    document.body.append(box);
    check();
  }
  function check() {
    const upright = window.innerHeight > window.innerWidth;
    root.classList.toggle('portrait', upright);
    if (upright === api.blocked) return;
    api.blocked = upright;
    // nothing runs while the screen is upright: no clock, no film, no sound
    if (window.Intro) window.Intro.hold = upright;
    if (window.Sound) window.Sound.sleep(upright);
    window.dispatchEvent(new CustomEvent('sotto-blocked', { detail: upright }));
  }
  window.addEventListener('resize', check);
  window.addEventListener('orientationchange', () => setTimeout(check, 250));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();

  /* words written for a mouse and keys, said for a finger */
  api.words = html => html
    .replace(/Keys: <kbd>space<\/kbd>[^.]*\./g, '')
    .replace(/ ?\(or <kbd>[^<]*<\/kbd>\)/g, '').replace(/, or <kbd>C<\/kbd>/g, '')
    .replace(/<b>scroll<\/b> to zoom/g, '<b>pinch</b> to zoom').replace(/and press <kbd>H<\/kbd> to see everything again/g, 'and pinch in to see everything again')
    .replace(/<b>Rest the mouse on any ring<\/b>/g, '<b>Tap any ring</b>').replace(/<b>Rest the mouse on a face<\/b>/g, '<b>Tap a face</b>')
    .replace(/in the row at the bottom|in the row below/g, 'at the left').replace(/at the bottom right/g, 'at the right').replace(/bottom left/g, 'right').replace(/faces at the bottom/g, 'faces at the left').replace(/top right/g, 'right').replace(/Click\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(/\bclicks\b/g, 'taps').replace(/double-tap/g, 'double-tap');
})();
