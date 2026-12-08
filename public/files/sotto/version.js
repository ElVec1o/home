/* The version players see. Raised by ../release.py when a new copy is published; do not publish by hand. */
window.VERSION = '0.21';
// written onto the loading screen at once, before anything else is fetched
if (typeof document !== 'undefined') for (const e of document.querySelectorAll('.verline')) e.textContent = 'v' + window.VERSION;
