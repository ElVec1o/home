/* KIT: a versioned local save that never throws, with a memory fallback. Pattern from Proxima's core/manifest.js (fix, valid, memory fallback)
   and Sotto's save habits (06_game/STUDIO_BRIEF.md section 6.5).
     const slot = SaveSlot('mygame-v1', { fix: (s) => s && s.v === 1 ? s : null });
     slot.save(state) -> true if it reached the disk;  slot.load() -> state or null;  slot.auto(() => state)  saves on pagehide and when the page is hidden;  slot.persistent -> false: say so in the menu
   Before a new game overwrites a save: slot.backup() keeps ONE copy, slot.restore() brings it back (a Quick start once overwrote a save silently). */
(function (root) {
  'use strict';
  function SaveSlot(key, o) {
    o = o || {}; const fix = o.fix || ((x) => x), mem = {}; let store = o.storage; if (!store) { try { store = root.localStorage; } catch (e) { store = null; } }
    const api = { key, persistent: true };
    const put = (k, t) => { mem[k] = t; try { store.setItem(k, t); api.persistent = true; return true; } catch (e) { api.persistent = false; return false; } };
    const get = (k) => { try { const t = store.getItem(k); if (t != null) return t; } catch (e) { /* blocked */ } return mem[k] == null ? null : mem[k]; };
    const parse = (t) => { if (t == null) return null; try { return fix(JSON.parse(t)) || null; } catch (e) { return null; } };      // a broken or old save is ignored, never crashed on
    api.save = (s) => put(key, JSON.stringify(s)); api.load = () => parse(get(key)); api.has = () => api.load() != null;
    api.clear = () => { delete mem[key]; try { store.removeItem(key); } catch (e) { /* blocked */ } };
    api.backup = () => { const t = get(key); return t == null ? false : put(key + '-previous', t); }; api.restore = () => { const t = get(key + '-previous'); return t == null ? null : (put(key, t), parse(t)); };
    api.auto = (state) => { const go = () => { const s = state(); if (s) api.save(s); }; root.addEventListener('pagehide', go); root.document.addEventListener('visibilitychange', () => { if (root.document.hidden) go(); }); return go; };
    return api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = SaveSlot; else root.SaveSlot = SaveSlot;
})(typeof window !== 'undefined' ? window : globalThis);
