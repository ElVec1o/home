/* KIT: a versioned local save that never throws, with a memory fallback. Pattern from Proxima's core/manifest.js (fix, valid, memory fallback)
   and Sotto's save habits (06_game/STUDIO_BRIEF.md section 6.5).
     const slot = SaveSlot('mygame-v1', { fix: (s) => s && s.v === 1 ? s : null });
     slot.save(state) -> true if it reached the disk;  slot.load() -> state or null;  slot.keep(state) -> saves unless another tab has written there since;  slot.auto(() => state)  keeps on pagehide and when the page is hidden;  slot.persistent -> false: say so in the menu
   Before a new game overwrites a save: slot.backup() keeps ONE copy, slot.restore() swaps the two and returns the copy (a Quick start once overwrote a save silently).
   Changed here: restore() swaps, a broken text never replaces a good one, a full disk falls back on memory, and keep() knows a stranger's save by its text, not by a clock. */
(function (root) {
  'use strict';
  function SaveSlot(key, o) {
    o = o || {}; const fix = o.fix || ((x) => x), mem = {}, full = {}, seen = {}; let store = o.storage; if (!store) { try { store = root.localStorage; } catch (e) { store = null; } }
    const api = { key, persistent: true };
    const put = (k, t) => { mem[k] = t; try { store.setItem(k, t); seen[k] = t; full[k] = false; api.persistent = true; return true; } catch (e) { full[k] = true; api.persistent = false; return false; } };
    const disk = (k) => { try { return store.getItem(k); } catch (e) { return null; } };
    /* when the last write did not reach the disk, the disk is older than the memory */
    const get = (k) => { if (full[k]) return mem[k]; const t = disk(k); if (t != null) { seen[k] = t; return t; } return mem[k] == null ? null : mem[k]; };
    const parse = (t) => { if (t == null) return null; try { return fix(JSON.parse(t)) || null; } catch (e) { return null; } };      // a broken or old save is ignored, never crashed on
    api.save = (s) => put(key, JSON.stringify(s)); api.load = () => parse(get(key)); api.has = () => api.load() != null;
    api.keep = (s) => { const t = disk(key); return t != null && t !== seen[key] ? false : api.save(s); };
    api.clear = () => { delete mem[key]; full[key] = false; try { store.removeItem(key); } catch (e) { /* blocked */ } };
    api.backup = () => { const t = get(key); return parse(t) == null ? false : put(key + '-previous', t); };
    api.restore = () => { const now = get(key), was = get(key + '-previous'), s = parse(was); if (s == null) return null; put(key, was); if (parse(now) != null) put(key + '-previous', now); return s; };
    api.auto = (state) => { const go = () => { const s = state(); if (s) api.keep(s); }; root.addEventListener('pagehide', go); root.document.addEventListener('visibilitychange', () => { if (root.document.hidden) go(); }); return go; };
    return api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = SaveSlot; else root.SaveSlot = SaveSlot;
})(typeof window !== 'undefined' ? window : globalThis);
