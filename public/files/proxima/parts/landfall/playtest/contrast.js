/* PROXIMA III Landfall: CONTRAST AUDIT (in-page library). Author's rule: no text under WCAG 4.5:1 (body) or 3:1 (large: 24 px, or 18.66 px bold).
 *
 * How it measures (truth from the pixels, not from the stylesheet):
 *   1. Contrast.collect()  walks every visible text node (and input / select value) in the page and records its rectangle, its computed colour
 *      (alpha and ancestor opacity folded in), size and weight. It then injects a style that makes ALL text transparent.
 *   2. The driver takes a real screenshot of that text-less page (so gradients, alpha plates, backdrop filters, the 3D canvas behind the text,
 *      tinted overlays are all in the picture).
 *   3. Contrast.measure(pngBase64) samples the pixels under each rectangle, composites the text colour over each pixel and computes the WCAG ratio.
 *      The reported number is the 5th percentile of the samples (the worst part of the plate under the text), plus the median.
 *   4. Contrast.release() removes the style.
 * Run it with contrast_run.js (drives the page through driver3.js with real clicks). Report: contrast_report.md / contrast_report.json.
 * Limits (said plainly): text drawn inside canvases (labels drawn with fillText) is not a DOM node: see Contrast.canvasText() which lists the
 * canvases that draw text so they can be checked by eye; pseudo-element text (::before / ::after content) is not walked; text under an
 * element that animates colour is measured at one instant.
 */
(function (root) {
  'use strict';
  const STYLE_ID = '__contrast_hide';
  let items = [], ctx = null;
  const norm = (c) => {                                   // any CSS colour -> [r, g, b, a] via a canvas (handles color(), hsl, named)
    if (!ctx) { const cv = document.createElement('canvas'); cv.width = cv.height = 1; ctx = cv.getContext('2d', { willReadFrequently: true }); }
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data; const a = d[3] / 255;
    return a > 0 ? [d[0] / a, d[1] / a, d[2] / a, a] : [0, 0, 0, 0];
  };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const path = (el) => { const p = []; for (let e = el; e && e.nodeType === 1 && p.length < 4; e = e.parentElement) p.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '')); return p.join(' < '); };

  function effOpacity(el) { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); o *= parseFloat(cs.opacity); } return o; }
  function clipRect(el, r) {                              // cut the rectangle by every ancestor that clips (overflow other than visible)
    let x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const b = e.getBoundingClientRect(); x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom);
    }
    return x1 - x0 > 1 && y1 - y0 > 1 ? { x0, y0, x1, y1 } : null;
  }
  function add(el, text, rect, svg) {
    const cs = getComputedStyle(el); if (cs.visibility !== 'visible' || cs.display === 'none') return;
    const op = effOpacity(el); if (op < 0.02) return;
    const clipped = clipRect(el, rect); if (!clipped) return;
    if (clipped.y1 - clipped.y0 < 0.5 * parseFloat(cs.fontSize) || clipped.x1 - clipped.x0 < 4) return;   // scrolled or clamped almost out of its box: a sliver, not readable text and not measured
    { const md = document.getElementById('modal'); if (md && !md.hidden && !md.contains(el)) return; }   // a sheet is open: everything behind its scrim is deliberately dimmed and not what the player reads
    let col = svg ? cs.fill : (cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color && !/rgba?\(0, 0, 0, 0\)|transparent/.test(cs.webkitTextFillColor) ? cs.webkitTextFillColor : cs.color);
    const c = norm(col); c[3] *= op; if (c[3] < 0.02) return;
    // covered by something else (a modal, a toast, a tooltip)? Nine points inside the rectangle are asked who is on top.
    // Mostly covered (5 or more): the text cannot be seen at all, not measured. A few points covered: kept, and marked 'overlap' (text under a card is a fault).
    const pe = cs.pointerEvents;     // pointer-events is inherited, so this is the element's own value; text that takes no pointer cannot be asked with elementFromPoint
    let covered = 0, cover = null;
    if (pe !== 'none') for (let iy = 0; iy < 3; iy++) for (let ix = 0; ix < 3; ix++) {
      const px0 = clipped.x0 + (clipped.x1 - clipped.x0) * (0.1 + 0.4 * ix), py0 = clipped.y0 + (clipped.y1 - clipped.y0) * (0.3 + 0.2 * iy);
      const top = document.elementFromPoint(px0, py0); if (top && !(el.contains(top) || top.contains(el))) { covered++; cover = cover || top; }
    }
    // elements that take no pointer (the tooltip, the toast) are invisible to elementFromPoint: test their rectangles directly
    const tipEl = document.getElementById('tip'); if (tipEl && getComputedStyle(tipEl).display !== 'none' && !tipEl.contains(el)) { const t = tipEl.getBoundingClientRect(); if (t.left < clipped.x1 && t.right > clipped.x0 && t.top < clipped.y1 && t.bottom > clipped.y0) return; }
    const toastEl = document.getElementById('toast'); let toastHit = false; if (toastEl && !toastEl.hidden && !toastEl.contains(el) && !(document.getElementById('modal') && document.getElementById('modal').contains(el))) { const t = toastEl.getBoundingClientRect(); toastHit = t.left < clipped.x1 && t.right > clipped.x0 && t.top < clipped.y1 && t.bottom > clipped.y0; }
    if (toastHit && !cover) { covered = 1; cover = toastEl; }
    if (cover && cover.closest && cover.closest('#tip, #modal, #veil, #bootland')) return;   // a tooltip, a sheet (modal) or the loading veil over other things is by design
    const overlap = covered ? path(cover) : '';
    const px = parseFloat(cs.fontSize), w = parseInt(cs.fontWeight, 10) || 400, large = px >= 24 || (px >= 18.66 && w >= 700);
    items.push({ text: text.trim().replace(/\s+/g, ' ').slice(0, 60), where: path(el), rect: clipped, overlap, color: c, px: +px.toFixed(1), weight: w, large });
  }
  function collect(label, scope) {
    release(); items = [];
    const st0 = document.createElement('style'); st0.id = STYLE_ID + '0'; st0.textContent = '*,*::before,*::after{transition:none!important;animation-play-state:paused!important}'; document.head.appendChild(st0); void document.body.offsetWidth;   // finish any colour transition first, so the colours read are the ones that will show
    const rootEl = scope ? (typeof scope === 'string' ? document.querySelector(scope) : scope) : document.body; if (!rootEl) return { label, n: 0, w: innerWidth, h: innerHeight };
    const wk = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    for (let n = wk.nextNode(); n; n = wk.nextNode()) {
      const el = n.parentElement; if (!el) continue; const tag = el.tagName; if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'OPTION') continue;
      if (!n.nodeValue.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n); const rs = [...rg.getClientRects()].filter((r) => r.width > 1 && r.height > 1); if (!rs.length) continue;
      const u = rs.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }), { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 });
      add(el, n.nodeValue, u, el instanceof SVGElement);
    }
    for (const el of rootEl.querySelectorAll('input:not([type=checkbox]):not([type=range]):not([type=radio]), textarea, select')) {
      const t = el.tagName === 'SELECT' ? (el.selectedOptions[0] ? el.selectedOptions[0].textContent : '') : el.value; if (!t) continue;
      const b = el.getBoundingClientRect(); if (b.width > 1) add(el, t, b, false);
    }
    const st = document.createElement('style'); st.id = STYLE_ID;
    st.textContent = '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;transition:none!important;animation-play-state:paused!important;-webkit-text-stroke:0!important}svg text,svg tspan{fill:transparent!important}::placeholder{color:transparent!important} input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{-webkit-appearance:none!important;opacity:0!important}';
    document.head.appendChild(st);
    return { label, n: items.length, w: innerWidth, h: innerHeight };
  }
  function release() { for (const id of [STYLE_ID, STYLE_ID + '0']) { const s = document.getElementById(id); if (s) s.remove(); } }
  async function measure(png, o) {
    o = o || {};
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const sx = img.naturalWidth / innerWidth, sy = img.naturalHeight / innerHeight;
    const out = [];
    for (const it of items) {
      const r = it.rect, ax0 = Math.ceil(r.x0 * sx - 0.01), ay0 = Math.ceil(r.y0 * sy - 0.01), ax1 = Math.floor(r.x1 * sx + 0.01), ay1 = Math.floor(r.y1 * sy + 0.01), x0 = ax1 - ax0 >= 2 ? ax0 : Math.floor(r.x0 * sx), y0 = ay1 - ay0 >= 2 ? ay0 : Math.floor(r.y0 * sy), w = Math.max(1, (ax1 - ax0 >= 2 ? ax1 - ax0 : Math.ceil((r.x1 - r.x0) * sx))), h = Math.max(1, (ay1 - ay0 >= 2 ? ay1 - ay0 : Math.ceil((r.y1 - r.y0) * sy)));   // sample only whole pixels inside the text box: the 1 px border of the scroll area above a clipped line is not under the text
      const d = g.getImageData(x0, y0, w, h).data, rs = [], step = Math.max(1, Math.floor(Math.sqrt(w * h / 500)));
      let mr = 0, mg = 0, mb = 0, k = 0, worst = 99, wat = null;
      for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4, br = d[i], bg = d[i + 1], bb = d[i + 2], a = it.color[3];
        const fr = a * it.color[0] + (1 - a) * br, fg = a * it.color[1] + (1 - a) * bg, fb = a * it.color[2] + (1 - a) * bb;
        const q = ratio(lum(fr, fg, fb), lum(br, bg, bb)); rs.push(q); if (q < worst) { worst = q; wat = [Math.round(x0 / sx + x / sx), Math.round(y0 / sy + y / sy), br, bg, bb]; } mr += br; mg += bg; mb += bb; k++;
      }
      rs.sort((a, b) => a - b); const low = rs[Math.floor(rs.length * 0.05)], med = rs[Math.floor(rs.length / 2)], need = it.large ? 3 : 4.5;
      out.push({ text: it.text, where: it.where, px: it.px, weight: it.weight, large: it.large, need, low: +low.toFixed(2), median: +med.toFixed(2), fg: it.color.map((v, i) => i < 3 ? Math.round(v) : +v.toFixed(2)), bg: [Math.round(mr / k), Math.round(mg / k), Math.round(mb / k)], rect: [Math.round(r.x0), Math.round(r.y0), Math.round(r.x1 - r.x0), Math.round(r.y1 - r.y0)], fail: low < need || !!it.overlap, overlap: it.overlap, worstAt: wat });
    }
    release();
    return { n: out.length, fails: out.filter((x) => x.fail), worst: out.slice().sort((a, b) => a.low - b.low).slice(0, 3), all: o.all ? out : undefined };
  }
  /* canvases that draw text themselves (not walkable): lists them, so they can be looked at */
  function canvasText() {
    const out = []; for (const c of document.querySelectorAll('canvas')) { const b = c.getBoundingClientRect(); if (b.width > 2 && b.height > 2 && getComputedStyle(c).display !== 'none') out.push({ id: c.id || c.className, w: Math.round(b.width), h: Math.round(b.height) }); }
    return out;
  }
  root.Contrast = { collect, measure, release, canvasText, ratio, lum };
})(window);
