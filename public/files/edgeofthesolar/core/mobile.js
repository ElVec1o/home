/* KIT. Origin: Proxima's core/mobile.js (itself from Sotto's prototype/mobile.js). Changed: the game's name, the ids and the word table come from
 * window.GAME = { name, portrait, words: [[regexp, text], ...], startBoxes: '#boot, #title', popups: ['modal'], minW, minH } set BEFORE this file; event 'game-blocked'.
 * Needs mobile.css (the #rotate notice). Exposes window.Mobile = { touch, phone, blocked, words(html) }.
 *
 * The device, and whether the screen or window can hold the game.
 * A phone or tablet is told apart from a computer by what its browser says it is, never by the window's shape:
 * a narrow window on a computer is asked to be made wider, and only a handheld is asked to turn.
 * Phones and tablets: played sideways or not at all, and full screen where the device allows it.
 * Android lets a page go full screen and hold itself sideways after a tap. iPhones allow neither from a web page,
 * so there the game blocks the upright view, and full screen comes from adding it to the Home Screen. */
(function () {
  'use strict';
  const G = Object.assign({ name: 'This game', portrait: false, words: [], startBoxes: '#boot, #title, #rotate', popups: ['modal'], minW: 720, minH: 360 }, window.GAME || {});
  const mm = q => !!(window.matchMedia && window.matchMedia(q).matches);
  // an iPad calls itself a Macintosh, and gives itself away by having fingers; the last test catches a tablet asked
  // to show the "desktop site", which has touch and nothing finer. A computer with a touch screen has a mouse as well
  const ua = navigator.userAgent || '';
  const handheld = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    !!(navigator.userAgentData && navigator.userAgentData.mobile) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
    (mm('(pointer: coarse)') && !mm('(any-pointer: fine)'));
  const touch = handheld || /[?&]touch\b/.test(location.search);
  const phone = touch && Math.min(screen.width || 9999, screen.height || 9999) < 600;
  const standalone = mm('(display-mode: fullscreen)') || mm('(display-mode: standalone)') || window.navigator.standalone === true;
  const root = document.documentElement;
  const api = window.Mobile = { touch, phone, blocked: false };
  let play = false;      // 'Play anyway' (P2-08): the gate is advice, not a wall; the player can go past it and the choice lasts until the page is reloaded

  /* nothing runs while the game cannot be shown: no clock, no film, no sound */
  function block(on) {
    if (on === api.blocked) return;
    api.blocked = on;
    if (window.Intro) window.Intro.hold = on;
    if (window.Sound && window.Sound.sleep) window.Sound.sleep(on);
    window.dispatchEvent(new CustomEvent('game-blocked', { detail: on }));
  }
  const ready = fn => { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); };

  if (!touch) {
    // a computer: the window must be wider than it is tall, and big enough for the bars and the refuge between them
    const MIN = { w: G.minW, h: G.minH, ratio: 1.05 };      // P2-08: the height floor was 420, which refused a phone held sideways that the page did not recognise as a phone (812 x 375)
    const cramped = () => window.innerWidth < MIN.w || window.innerHeight < MIN.h || window.innerWidth / window.innerHeight < MIN.ratio;
    // keys do nothing behind the notice (the browser's own shortcuts still work)
    window.addEventListener('keydown', e => { if (api.blocked && e.key !== 'Tab' && !(e.target.closest && e.target.closest('#rotate'))) e.stopImmediatePropagation(); }, true);
    ready(() => {
      const box = document.createElement('div');
      box.id = 'rotate'; box.className = 'desk';
      box.innerHTML = '<div class="pane" aria-hidden="true"></div><h2>Make the window wider</h2>' +
        '<p>' + G.name + ' needs a window that is wider than it is tall, at least ' + MIN.w + ' by ' + MIN.h + '.</p>' +
        '<p class="small">Drag a corner of the window, or zoom the page out. It is now <b></b>.</p>';
      const full = root.requestFullscreen || root.webkitRequestFullscreen;
      if (full) {
        const b = document.createElement('button');
        b.textContent = 'Full screen';
        b.onclick = () => { try { const p = full.call(root); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed here */ } };
        box.append(b);
      }
      const any = document.createElement('button'); any.textContent = 'Play anyway'; any.onclick = () => { play = true; check(); }; box.append(any);
      document.body.append(box);
      const check = () => {
        const on = !!(window.innerWidth && window.innerHeight) && cramped() && !play;
        root.classList.toggle('cramped', on);
        box.querySelector('b').textContent = window.innerWidth + ' by ' + window.innerHeight;
        // name the side that is actually short
        const low = window.innerHeight < MIN.h, thin = window.innerWidth < MIN.w || window.innerWidth / window.innerHeight < MIN.ratio;
        box.querySelector('h2').textContent = low && thin ? 'Make the window bigger' : low ? 'Make the window taller' : 'Make the window wider';
        block(on);
      };
      window.addEventListener('resize', check);
      check();
    });
    return;
  }
  root.classList.add('touch');
  const view = document.querySelector('meta[name="viewport"]');
  // a double tap or a pinch that zooms the whole page leaves a fixed game half off the glass (the map has its own pinch)
  if (view && !phone) view.setAttribute('content', 'width=device-width, initial-scale=1, user-scalable=no');
  if (phone) {
    // lay the game out as on a small computer screen, and let the phone shrink the whole of it to fit. Not under the
    // notch: no layout here keeps clear of it, so the page stays inside the safe area (viewport-fit=cover put the
    // technicians or the controls behind the camera of a modern iPhone held sideways)
    if (view) view.setAttribute('content', 'width=device-width, initial-scale=1, user-scalable=no');      /* this game has its own phone layout: no shrunk page */
    root.classList.add('phone');
    // on a phone narrower than the page, everything shrinks with it but a fingertip does not: what is pressed grows back.
    // The long side of the screen is its width when held sideways (iPhones do not swap screen.width on turning); the
    // page's real scale, once the phone has laid it out, also counts the notch's margins
    const long = Math.max(screen.width || 0, screen.height || 0) || 900;
    const fit = () => {
      if (window.innerHeight > window.innerWidth) return;
      const vv = window.visualViewport, k = Math.min(1, long / 900, vv && vv.scale > 0.3 ? vv.scale : 1);
      root.style.setProperty('--tap', '44px');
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
  document.addEventListener('click', e => { if (e.isTrusted && e.target.closest && e.target.closest(G.startBoxes)) fill(); }, true);      // a click made by a script has no user gesture: fullscreen would be refused and logged
  // whatever has just popped up ignores the finger for a moment: the same tap must not press something on it
  const guard = box => { box.classList.add('fresh'); setTimeout(() => box.classList.remove('fresh'), 380); };
  document.addEventListener('DOMContentLoaded', () => {
    const watch = new MutationObserver(list => { for (const m of list) {
      if (m.type === 'attributes' && m.attributeName === 'hidden' && !m.target.hidden) guard(m.target);
      for (const n of m.addedNodes || []) if (n.classList && n.classList.contains('panelback')) guard(n);
    } });
    watch.observe(document.body, { childList: true });
    for (const id of G.popups) { const box = document.getElementById(id); if (box) watch.observe(box, { attributes: true }); }
  });

  const canUpright = !!G.portrait;
  function build() {
    const box = document.createElement('div');
    box.id = 'rotate';
    box.innerHTML = '<div class="handset" aria-hidden="true"></div><h2>Turn your ' + (phone ? 'phone' : 'tablet') + ' sideways</h2><p>' + G.name + ' is played in landscape only.</p>' +
      (canFill ? '<p class="small">Tap to go full screen.</p>' : standalone ? '' : '<p class="small">If it does not turn, switch off the rotation lock.<br>For full screen: tap <b>Share</b>, then <b>Add to Home Screen</b>, and open ' + G.name + ' from there.</p>');
    /* v1.02: 'Play anyway' only where the page can be played upright (window.GAME.portrait = true). Exodus and Passage lay out a 900 px page: upright it was cut at the right
       (End turn, Menu and the first hotbar slot off the glass, measured at 390 x 844), so a button that led there was a trap. They keep the notice, without the way round it. */
    if (canUpright) { const any = document.createElement('button'); any.textContent = 'Play anyway'; any.onclick = (e) => { e.stopPropagation(); play = true; check(); }; box.append(any); }
    document.body.append(box);
    check();
  }
  /* A phone is laid out 900 px wide and shrunk to fit, which suits the game held sideways and makes the notice, and anything played upright, a speck:
     the button asking to 'Play anyway' came out 18 px high. Held upright, the notice is laid out at the phone's own width (a tap-sized button), and so is
     a part that can be played upright (window.GAME.portrait = true). Other
     parts keep the shrunk 900 px page after 'Play anyway', as before. */
  const view0 = view && view.getAttribute('content');
  function check() {
    // a tablet held upright has room for the game (P2-08): only a phone, or a window narrower than 700 px, is asked to turn
    const tall = window.innerHeight > window.innerWidth;
    const upright = tall && !play && (phone || window.innerWidth < 700);
    root.classList.toggle('portrait', upright);
    root.classList.toggle('upright-play', !!(phone && tall && play && canUpright));
    if (phone && view && tall) { const own = upright || (play && canUpright); const want = own ? 'width=device-width, initial-scale=1, user-scalable=no' : view0; if (view.getAttribute('content') !== want) view.setAttribute('content', want); }
    else if (phone && view && view.getAttribute('content') !== view0) view.setAttribute('content', view0);
    block(upright);
  }
  window.addEventListener('resize', check);
  window.addEventListener('orientationchange', () => setTimeout(check, 250));
  ready(build);

  /* words written for a mouse and keys, said for a finger: your own table first, then the general ones */
  api.words = html => [...G.words,
    [/<b>scroll<\/b> to zoom/g, '<b>pinch</b> to zoom'], [/ ?\(or <kbd>[^<]*<\/kbd>\)/g, ''],
    [/Rest the mouse on/g, 'Tap'], [/rest the mouse on/g, 'tap'], [/Right-click/g, 'Press and hold'], [/right-click/g, 'press and hold'],
    [/Click\b/g, 'Tap'], [/\bclick\b/g, 'tap'], [/\bclicks\b/g, 'taps']].reduce((t, [a, b]) => t.replace(a, b), html);
})();
