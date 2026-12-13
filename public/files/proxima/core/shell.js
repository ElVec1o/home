/* Shell: boot card, paper sheets (how to play, credits), the one tooltip.  Text lives here; rules live in model.js and colony.js. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

  /* ---------- lettering and colour for canvas code (see IDENTITY.md). Canvas text drawn before the faces load falls back silently: wait for fontsReady, then repaint. ---------- */
  const fonts = {
    sign: '"Source Serif Pro", "Iowan Old Style", Georgia, serif',
    text: '"Source Sans Pro", "Helvetica Neue", Arial, sans-serif',
    label: '"Source Sans Pro", "Helvetica Neue", Arial, sans-serif',
    mono: '"Source Code Pro", ui-monospace, Menlo, monospace',
    read: '"Teko", "Arial Narrow", "Source Sans Pro", sans-serif',
  };
  const font = {
    sign: (px, w) => (w || 700) + ' ' + px + 'px ' + fonts.sign,
    text: (px, w) => (w || 400) + ' ' + px + 'px ' + fonts.text,
    label: (px, w) => (w || 700) + ' ' + px + 'px ' + fonts.label,
    mono: (px, w) => (w || 400) + ' ' + px + 'px ' + fonts.mono,
    read: (px) => '700 ' + px + 'px ' + fonts.read,
  };
  /* SOURCE: IDENTITY.md palette; one job each */
  const col = {
    coal: '#06070d', rock: '#0a0c15', steel0: '#10131f', steel1: '#181c2b', steel2: '#222840', steel3: '#30385a', edge: '#4a5578', rule: '#2a3050',
    galena: '#98a2bd', bone: '#e6ebf5', bone2: '#b9c2d8', paper: '#d9dce6', paper2: '#c3c8d6', ink: '#10121c', ink2: '#474d63',
    ember: '#ff8a3c', emberHi: '#ffb27a', emberLo: '#8a3a14', red: '#ff4d7d', redFill: '#b0214f', redLo: '#5e1030',
    green: '#3fe08f', greenFill: '#146b4a', cyan: '#8ee6ff', oxide: '#8a2f48',
  };
  const fontsReady = (async () => {
    try {
      await Promise.race([
        Promise.all([font.sign(40, 700), font.sign(40, 600), font.text(16, 400), font.text(16, 600), font.label(16, 700), font.mono(14, 400), font.read(30)].map((f) => document.fonts.load(f))),
        new Promise((r) => setTimeout(r, 6000)),
      ]);
    } catch (e) { /* fonts are optional: fall back to the stack */ }
  })();

  /* ---------- boot: studio card, version, progress, a plain line of what is happening, then a key press ---------- */
  function boot(work, done) {
    const q = new URLSearchParams(location.search);
    const bar = $('bootbar'), line = $('bootline');
    const progress = (f, text) => { bar.style.width = Math.round(f * 100) + '%'; if (text) line.textContent = text; };
    const finish = () => { $('boot').hidden = true; done(); };
    const run = async () => {
      progress(0.05, 'Loading lettering');
      await fontsReady;
      progress(0.4, 'Charting the planet');
      await new Promise((r) => setTimeout(r, 30));
      await work((f, t) => progress(0.4 + f * 0.6, t));
      progress(1, 'Ready');
      if (q.has('skipintro')) { finish(); return; }
      $('bootgo').hidden = false; $('bootgo').textContent = touch ? 'TAP TO START' : 'PRESS ANY KEY';
      $('boothint').hidden = false;
      const go = (e) => { removeEventListener('keydown', go); removeEventListener('pointerdown', go); if (e && e.type === 'keydown') e.preventDefault(); finish(); };
      addEventListener('keydown', go); addEventListener('pointerdown', go);
    };
    run().catch((e) => { line.textContent = 'A file did not arrive. Reload the page.'; console.error(e); });
  }

  /* ---------- sheets ---------- */
  let sheetOpen = false, onClose = null;
  function sheet(title, html, close) {
    $('modal-title').textContent = title; $('modal-body').innerHTML = html;
    $('modal').hidden = false; sheetOpen = true; onClose = close || null;
    $('modal-close').focus();
  }
  function closeSheet() { $('modal').hidden = true; sheetOpen = false; if (onClose) onClose(); onClose = null; }
  $('modal-close').onclick = closeSheet;
  $('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) closeSheet(); });
  addEventListener('keydown', (e) => { if (sheetOpen && e.key === 'Escape') { closeSheet(); e.stopPropagation(); } }, true);

  function howto() {
    sheet('How to play', `
<p>You have landed on a world that always shows one face to its star. Your ten thousand settlers live in sealed domes on the narrow ring where day meets night. Your job: make the air breathable, keep the colony alive, and spread across the land.</p>
<h3>The map</h3>
<p>The point under the star is the <b>centre</b>. The <b>dashed ring</b> is the terminator, where the sun sits on the horizon. The <b>rim</b> is the night side. Hover a spot to read it. Four views: Surface, Heat, Habitat (green: open-air, amber: domes only) and Life.</p>
<h3>Two jobs at once</h3>
<ul>
<li><b>The colony.</b> Pick a building in <i>Build</i> and click the map. Homes, farms, power and foundries. Food, power and beds must balance, or people starve, go dark or sleep outside. Foundries make <i>Industry</i>, which pays for everything. Each new building makes the next one dearer.</li>
<li><b>The planet.</b> <i>Terraforming programs</i> change the air for as long as you pay for them: release CO2, import nitrogen and ice, seed life, add greenhouse gas. Life turns CO2 into oxygen. Build the <i>magnetic shield</i> or the star slowly strips your atmosphere, and flares hurt anyone living in the open.</li>
</ul>
<h3>Why bother with air</h3>
<p>A dome holds 1,500 people. An open-air town holds 8,000 and spreads over a wider countryside, but only where the air, weather and radiation allow. Domes alone cannot win in time.</p>
<h3>What you do not know</h3>
<p>The magnetic field, flare strength, water and volcanism are hidden. <i>What we know</i> shows ranges. A survey costs Industry and narrows them. After the first, you also get a flare warning.</p>
<h3>Winning and losing</h3>
<p>Hold <b>30% of the land settled, 400,000 people, food and power in balance, morale 50 or more</b>, for 20 years. You lose if the colony dies out. Turning CO2 into oxygen also cools the planet: plan for it.</p>
<h3>Keys</h3>
<p><kbd>Space</kbd> pause · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed · <kbd>.</kbd> one year · <kbd>Esc</kbd> put the tool away.<br>
Keyboard building: <kbd>Tab</kbd> to the map, <kbd>Arrows</kbd> move the cursor, <kbd>Enter</kbd> builds, <kbd>Delete</kbd> removes (half the cost back).</p>
<p class="small">The game saves itself every ten years and when you leave. ${touch ? 'On touch, tap a building, then tap the map.' : ''}</p>`);
  }

  function credits(version, title) {
    sheet('Credits', `<div class="credits">
<div class="studio"><img src="${(window.ASSETS||"assets/")}proxima-emblem.svg" alt=""><div><b style="font:700 22px/1 var(--sign);letter-spacing:.2em">${title || "PROXIMA"}</b><br><span>Version ${version} · &copy; 2026 ElVec1o's Game Studios</span></div></div>
<p>Created by ElVec1o.<br>Code, pictures and game writing: Made with Claude.</p>
<p class="signature" style="display:flex;align-items:center;gap:10px"><img src="${(window.ASSETS||"assets/")}mark.png" alt="" style="width:34px"><span>ElVec1o's Game Studios</span></p>
<p>The science is simplified and bent for play. It starts from what is known about Proxima Centauri b (an Earth-sized planet in the habitable zone of a red dwarf, probably tidally locked, with an atmosphere that flares may have stripped). A newspaper article of 11 December 2026 on the planet prompted the game.</p>
<h3>Pictures and people</h3>
<p>Earth photographs: NASA Earth Observatory (Blue Marble and Earth at night), public domain. Surface textures: Poly Haven, CC0. Characters: Microsoft Rocketbox avatars, MIT licence. Everything else is drawn by code.</p>
<h3>Lettering</h3>
<p>Source Serif Pro, Source Sans Pro and Source Code Pro by Adobe (Reserved Font Name "Source"), and Teko by Indian Type Foundry. All four are used under the SIL Open Font License 1.1; the licence texts are in <code>assets/fonts/</code>. The PROXIMA emblem, the keys and the icons are drawn by code and are the studio's own.</p>
</div>`);
  }

  /* ---------- the one tooltip: data-tip="text\nsecond line" ---------- */
  const tip = $('tip');
  function showTip(text, x, y, el) {
    tip.textContent = text; tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight, M = 4, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let left = clamp(x + 14, M, innerWidth - w - M), top = y + 16;
    /* v0.81: the tip must never sit on the thing it describes (it covered the End turn button): below the element if there is room, else above it, else beside it (a tall element), and always on screen */
    if (el && el.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      if (r.bottom + 8 + h <= innerHeight - M) top = r.bottom + 8;
      else if (r.top - 8 - h >= M) top = r.top - h - 8;
      else if (r.right + 8 + w <= innerWidth - M) { left = r.right + 8; top = clamp(y - h / 2, M, innerHeight - h - M); }
      else if (r.left - 8 - w >= M) { left = r.left - w - 8; top = clamp(y - h / 2, M, innerHeight - h - M); }
    }
    tip.style.left = left + 'px';
    tip.style.top = clamp(top, M, innerHeight - h - M) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) showTip(el.getAttribute('data-tip'), e.clientX, e.clientY, el); else if (!e.target.closest || !e.target.closest('#map')) hideTip();
  });
  document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && document.body.classList.contains('keys')) { const r = el.getBoundingClientRect(); showTip(el.getAttribute('data-tip'), r.left, r.bottom, el); } });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('pointerdown', hideTip, true);
  addEventListener('keydown', (e) => { if (e.key === 'Tab') document.body.classList.add('keys'); }, true);
  addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);

  window.Shell = { fonts, font, col, fontsReady, boot, sheet, closeSheet, howto, credits, showTip, hideTip, isSheetOpen: () => sheetOpen, touch };
})();
