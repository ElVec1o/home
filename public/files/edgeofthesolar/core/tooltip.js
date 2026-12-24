/* KIT: the one tooltip. <button data-tip="End the quarter">  +  <div id="tip"></div>.
   Origin: showTip in Proxima's core/shell.js. Changed: the placement is a pure function (testable), the tip has its own role, and touch shows it on press and hold only.
   Rule it enforces: the tip never sits on the thing it describes (it once covered the End turn button). */
(function (root) {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /* r: the element's box; w, h: the tip's size; W, H: the window; x, y: the pointer. Order: below, above, right, left; if nothing fits, the emptiest side */
  function place(r, w, h, W, H, x, y, gap, M) {
    gap = gap == null ? 8 : gap; M = M == null ? 4 : M; const L = clamp(x + 14, M, Math.max(M, W - w - M)), midY = clamp(y - h / 2, M, Math.max(M, H - h - M));
    if (r.bottom + gap + h <= H - M) return { left: L, top: r.bottom + gap, side: 'below' };
    if (r.top - gap - h >= M) return { left: L, top: r.top - gap - h, side: 'above' };
    if (r.right + gap + w <= W - M) return { left: r.right + gap, top: midY, side: 'right' };
    if (r.left - gap - w >= M) return { left: r.left - gap - w, top: midY, side: 'left' };
    return { left: L, top: r.top > H - r.bottom ? M : Math.max(M, H - h - M), side: 'cramped' };      // the element fills the window: shorten the text or shrink the element
  }
  function init(opts) {
    const doc = root.document, tip = doc.getElementById((opts && opts.id) || 'tip'); tip.style.pointerEvents = 'none'; tip.setAttribute('role', 'tooltip'); let keys = false, hold = 0, told = false;
    const show = (el, x, y) => { tip.textContent = el.getAttribute('data-tip'); tip.style.display = 'block'; const p = place(el.getBoundingClientRect(), tip.offsetWidth, tip.offsetHeight, root.innerWidth, root.innerHeight, x, y); tip.style.left = p.left + 'px'; tip.style.top = p.top + 'px'; };
    const hide = () => { tip.style.display = 'none'; clearTimeout(hold); }, of = (e) => e.target.closest && e.target.closest('[data-tip]');
    doc.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const el = of(e); if (el) show(el, e.clientX, e.clientY); else hide(); });
    doc.addEventListener('pointerdown', (e) => { hide(); keys = false; told = false; const el = of(e); if (el && e.pointerType === 'touch') hold = setTimeout(() => { told = true; show(el, e.clientX, e.clientY); setTimeout(hide, 5000); }, 480); }, true);      // a press clears the tip first
    doc.addEventListener('pointerup', () => clearTimeout(hold), true); doc.addEventListener('pointercancel', () => clearTimeout(hold), true); doc.addEventListener('click', (e) => { if (!told) return; told = false; e.stopPropagation(); e.preventDefault(); }, true);      /* a held finger reads, it does not press */
    doc.addEventListener('keydown', (e) => { if (e.key === 'Tab') keys = true; if (e.key === 'Escape') hide(); }, true);
    doc.addEventListener('focusin', (e) => { const el = of(e); if (el && keys) { const r = el.getBoundingClientRect(); show(el, r.left, r.bottom); } }); doc.addEventListener('focusout', hide);
    return { show, hide };
  }
  const api = { place, init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tip = api;
})(typeof window !== 'undefined' ? window : globalThis);
