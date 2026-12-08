/* The frame round the game: start screen, main menu panels, settings, credits and screen changes. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const pref = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* no storage */ } }
  };
  const SKIP = /[?&](skipintro|flat)\b/.test(location.search);
  let hooks = {}, ready = false, started = false;

  /* ---------- screen changes ---------- */
  function wipe(change) {
    const w = $('wipe'); w.classList.add('on');
    setTimeout(() => { change(); setTimeout(() => w.classList.remove('on'), 120); }, 380);
  }

  /* ---------- the start screen ---------- */
  function boot(h) {
    hooks = h;
    if (SKIP) { $('boot').remove(); started = true; }
    const go = e => {
      if (started || !ready) return;
      if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Escape' || e.key === 'Shift' || e.key === 'Tab')) return;
      started = true;
      window.removeEventListener('keydown', go); $('boot').removeEventListener('click', go);
      Sound.init();
      const seen = pref.get('sotto-intro') === 'seen';
      film({ ident: true, film: !seen, done: () => { pref.set('sotto-intro', 'seen'); } });
      $('boot').classList.add('out'); setTimeout(() => $('boot').remove(), 900);
    };
    if (!SKIP) { window.addEventListener('keydown', go); $('boot').addEventListener('click', go); }          // a click counts as leave to play sound and fill the screen
    if (window.Mobile.touch && $('boot')) $('boot').querySelector('.press').textContent = 'Tap to start';
    menu();
  }
  let shown = 0;
  /* on a slow line, let the player in while the characters are still on their way */
  function offerEarly(go) {
    const box = document.querySelector('#boot .loader');
    if (!box || ready || box.querySelector('.early')) return;
    const b = el('button', 'early', 'Start without waiting');
    b.onclick = e => { e.stopPropagation(); go(); };
    b.addEventListener('pointerdown', e => e.stopPropagation());
    box.append(b);
  }
  function progress(f, what) {
    const b = $('boot'); if (!b) return;
    shown = Math.max(shown, Math.min(1, f));
    b.querySelector('.bootbar i').style.width = (shown * 100).toFixed(1) + '%';
    $('loadpct').textContent = Math.floor(shown * 100) + '%';
    if (what) $('loadwhat').textContent = what;
    b.querySelector('.loader').setAttribute('aria-valuenow', Math.floor(shown * 100));
  }
  /* the lettering drawn on canvases (the studio mark in the film, the signs in the rooms) needs the fonts in hand first */
  const FONTS = ['800 40px "Big Shoulders Stencil"', '700 40px "Barlow Semi Condensed"', '500 16px "Barlow Semi Condensed"', '400 16px "Barlow"', '600 16px "Barlow"'];
  const fonts = () => {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const all = Promise.all(FONTS.map(f => document.fonts.load(f))).catch(() => {});
    return Promise.race([all, new Promise(r => setTimeout(r, 4000))]);          // a font that will not come does not hold the game
  };
  const lettering = fonts();
  function loaded(is3d) {
    progress(1, 'Ready');
    lettering.then(() => {
      ready = true;
      const b = $('boot');
      if (b) { b.classList.add('ready'); if (!is3d) $('bootnote').textContent = 'The 3D picture could not start. The game will run flat.'; }
    });
  }
  /* play the ident and, if asked, the opening film; then the menu */
  function film(o) {
    const after = () => { Sound.music('menu'); if (o.done) o.done(); };
    const lib = hooks.lib && hooks.lib();
    if (!lib || !window.Intro) return Sound.music('menu');                    // no film shown: do not count it as seen
    Sound.music('off');
    window.Intro.play(lib, { ident: o.ident, film: o.film, done: after });
  }

  /* ---------- panels ---------- */
  let before = null;                                       // what had the keyboard before the panel opened
  function panel(title, body, wide) {
    if (!$('panel')) before = document.activeElement;
    close(true);
    const back = el('div', 'panelback'), box = el('div', 'panel' + (wide ? ' wide' : ''));
    const head = el('header', '', `<h2>${title}</h2>`), x = el('button', '', 'Back');
    x.onclick = () => { Sound.play('click'); close(); };
    head.append(x); box.append(head, body); back.append(box); back.id = 'panel';
    back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    // the Tab key goes round the panel's own controls, not into the game hidden behind it
    back.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const all = [...box.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])')].filter(q => !q.disabled && q.offsetParent);
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.body.append(back);
    x.focus({ preventScroll: true });
  }
  function close(swap) {
    const p = $('panel'); if (!p) return;
    p.remove();
    if (!swap && before && before.isConnected && before.offsetParent) try { before.focus({ preventScroll: true }); } catch (e) { /* gone */ }
    if (!swap) before = null;
  }

  function settings() {
    const body = el('div', 'rows');
    for (const [k, name] of [['master', 'Overall volume'], ['music', 'Music'], ['effects', 'Effects']]) {
      const row = el('label', 'row', `<span>${name}</span><input type="range" min="0" max="100" value="${Math.round(Sound.volume(k) * 100)}"><b>${Math.round(Sound.volume(k) * 100)}</b>`);
      const r = row.querySelector('input');
      r.oninput = () => { Sound.init(); Sound.setVolume(k, r.value / 100); row.lastChild.textContent = r.value; };
      r.onchange = () => Sound.play('select');
      body.append(row);
    }
    const choice = (name, options, current, pick) => {
      const row = el('div', 'row', `<span>${name}</span>`), seg = el('div', 'seg');
      for (const [v, label] of options) {
        const b = el('button', v === current ? 'on' : '', label);
        b.onclick = () => { Sound.init(); Sound.play('click'); pick(v); seg.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); };
        seg.append(b);
      }
      row.append(seg); body.append(row);
    };
    choice('Sound', [[false, 'On'], [true, 'Off']], Sound.isMuted(), off => { if (off !== Sound.isMuted()) { Sound.toggle(); hooks.muted(); } });
    if (hooks.quality()) choice('Picture', [['low', 'SD'], ['high', 'HD'], ['ultra', '4K']], hooks.quality(), q => hooks.setQuality(q));
    choice('Opening film at next start', [['skip', 'Skip'], ['play', 'Play']], pref.get('sotto-intro') === 'seen' ? 'skip' : 'play', v => pref.set('sotto-intro', v === 'skip' ? 'seen' : 'again'));
    if (document.documentElement.requestFullscreen) choice('Screen', [[false, 'Window'], [true, 'Full screen']], !!document.fullscreenElement, full => {
      if (full) document.documentElement.requestFullscreen().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    });
    panel('Settings', body);
  }

  const said = html => window.Mobile.touch ? window.Mobile.words(html).replace(/Wheel zooms/, 'Pinch zooms').replace(/(<span class="kp">)?<kbd>space<\/kbd>.*?<br>/, '').replace(/Hover for the detail/, 'Tap one for the detail').replace(/, <kbd>H<\/kbd> shows all/, '').replace(/in the bar at the bottom/, 'at the left') : html;
  function howto() {
    const card = (sign, title, text) => `<section><i class="ic ic-${sign}" aria-hidden="true"></i><h3>${title}</h3><p>${said(text)}</p></section>`;
    panel('How to play', el('div', 'howto',
      card('tally', 'Send your technicians', 'Click one of the nine in the bar at the bottom, then a room. Or drag them there. With someone picked, any click on a room orders them; pick someone else from the bar. Off their own trade they are slow.') +
      card('person', 'Crew the work rooms', 'The + and &minus; in a room move the other adults: the winch, the grow bay, the bench, the care corner.') +
      card('dial', 'Watch the six gauges', 'Water, ice, air, power, food and support. Each one has a clock. Hover for the detail.') +
      card('vote', 'Take it to the council', 'Rations and power change only by vote. Lose their support for too long and the key is taken.') +
      card('lamps', 'Ask CUSTODE', 'The machine never lies when asked. It may not volunteer, and it cannot see everywhere.') +
      card(window.Mobile.touch ? 'touch' : 'keys', window.Mobile.touch ? 'Touch' : 'Keys', '<span class="kp"><kbd>space</kbd> pause</span> &nbsp; <span class="kp"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> speed</span> &nbsp; <span class="kp"><kbd>C</kbd> council</span> &nbsp; <span class="kp"><kbd>N</kbd> to do</span> &nbsp; <span class="kp"><kbd>M</kbd> sound</span> &nbsp; <span class="kp"><kbd>Q</kbd> picture</span><br>Wheel zooms, drag moves, double-click a room, <kbd>H</kbd> shows all.<br>For the guided tutorial, start a <b>New game</b> with &ldquo;Teach me the game&rdquo; ticked.')), true);
  }

  function credits() {
    const block = (role, who) => `<p><small>${role}</small>${who}</p>`;
    panel('Credits', el('div', 'credits', `<div class="roll">
      <div class="studiomark">${hooks.lib && hooks.lib() ? '<canvas class="emblem"></canvas>' : MARK}<b>ElVec1o's</b><span>GAME STUDIOS</span></div>
      <h3>SOTTO: YEAR ONE</h3>
      ${block('Version', 'v' + window.VERSION)}
      ${block('Created by', 'ElVec1o')}
      ${block('The world', 'The Sotto dossier: theory, canon, series and book')}
      ${block('Code, pictures, music and game writing', 'Made with Claude')}
      ${block('Soundtrack', 'The Key, Day Watch, Lamps Low, Something Breaks, Your Answer, The Doors Hold, Silence Below')}
      ${block('Characters', 'Microsoft Rocketbox, MIT licence')}
      ${block('Surfaces', 'Poly Haven, CC0')}
      ${block('Earth imagery', 'NASA')}
      ${block('3D library', 'Three.js, MIT licence')}
      ${block('Lettering', 'Big Shoulders Stencil and Barlow, SIL Open Font Licence')}
      <p class="fiction">A work of fiction. No such comet is known.<br>Every run is a non-canon branch of the Sotto world.</p></div>`));
    const turning = document.querySelector('#panel canvas.emblem');
    if (turning) try { window.Intro.emblem(hooks.lib(), turning, 384); } catch (e) { turning.outerHTML = MARK; }
  }

  const MARK = '<img class="emblem" src="assets/mark.png" alt="">';   // the same stone and orbit as the opening, drawn once

  function menu() {
    for (const e of document.querySelectorAll('.studiomark.auto')) e.innerHTML = `${MARK}<b>ElVec1o's</b><span>GAME STUDIOS</span>`;
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { Sound.init(); Sound.play('click'); fn(); }; };
    on('newgame', () => { $('newbox').hidden = !$('newbox').hidden; });
    on('watch', () => film({ ident: false, film: true }));
    on('howbtn', howto); on('setbtn', settings); on('credbtn', credits);
    on('runsbtn', () => panel('Past runs', window.Runs.board(), true));
    document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = e.target.closest && e.target.closest('#title button, .panel button, .menu button, .choice'); if (b && b !== menu.over) Sound.play('hover'); menu.over = b; });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && $('panel')) { e.stopPropagation(); close(); } }, true);
    cardFocus();
  }

  /* A card (council, decision, pause menu) takes the keyboard while it is up: Tab goes round its own controls, not
     the technicians and buttons hidden behind it, and the keyboard goes back where it was when the card closes. */
  function cardFocus() {
    const modal = $('modal'), card = $('card');
    if (!modal || !card || !window.MutationObserver) return;
    card.tabIndex = -1;
    let back = null;
    new MutationObserver(() => {
      if (!modal.hidden) {
        if (!back) back = document.activeElement;
        // the card itself, not its first button: Enter must not answer a decision the player has not read
        if (!card.contains(document.activeElement)) try { card.focus({ preventScroll: true }); } catch (e) { /* old browser */ }
      } else if (back) {
        const b = back; back = null;
        if (b.isConnected && b.offsetParent && !$('panel')) try { b.focus({ preventScroll: true }); } catch (e) { /* gone */ }
      }
    }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || modal.hidden || $('panel')) return;
      const all = [...card.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])')].filter(q => !q.disabled && q.offsetParent);
      if (!all.length) { e.preventDefault(); return; }
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (!card.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && (at === first || at === card)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    }, true);
  }

  window.Shell = { boot, progress, offerEarly, loaded, wipe, settings, howto, credits, close: () => close(), get open() { return !!$('panel'); } };
})();
