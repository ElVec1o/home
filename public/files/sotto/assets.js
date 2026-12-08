/* The downloaded pictures and characters in assets/ (sources and licences: assets/LICENSES.md).
 * A page opened straight from disk may not load files, so everything here is optional:
 * whatever is missing is drawn by code as before. */
(function () {
  'use strict';
  const tex = {}, people = {};
  const range = (p, list) => list.split(' ').map(n => p + n);
  // one model for each person: f and m grown women and men (fb/mb in business dress), cf and cm children
  const PEOPLE = [].concat(range('f', '01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 17 b1 b2 b3'),
    range('m', '01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 21 b4'), range('c', 'f1 f2 m1 m2'));
  const DETAILED = ['f01', 'f03', 'f05', 'f07', 'm01', 'm03', 'm05', 'm07'];   // these also came with relief pictures
  const NO_OPACITY = 'm11 m12 m13 m14 m15 m16 m17 m18 m19 m20 m21 mb4 cf1 cf2 cm1 cm2'.split(' ');   // hair is in the head picture
  const SURF = { rock: 'rock_face_03', floor: 'concrete_floor_worn_001', wood: 'wood_table_001', metal: 'rusty_metal_04', cloth: 'denim_fabric_04' };
  let started = null;

  function load(lib) {
    if (started) return started;
    if (location.protocol === 'file:') return (started = Promise.resolve(false));
    const T = lib.T;
    const extras = id => (DETAILED.includes(id) ? ['head_n', 'body_n'] : []).concat(NO_OPACITY.includes(id) ? [] : ['opacity']);
    // a small local server sometimes drops a request when many arrive at once: ask again, a few at a time
    const retry = (start, tries) => new Promise(done => {
      let over = false;
      const settle = v => { if (!over) { over = true; clearTimeout(stalled); done(v); } };
      const stalled = setTimeout(() => settle(null), 120000);
      const go = n => start(settle, () => { if (over) return; if (n > 0) setTimeout(() => go(n - 1), 250 + Math.random() * 400); else settle(null); });
      go(tries === undefined ? 4 : tries);
    });
    const one = (name, url, colour) => retry((ok, no) => new T.TextureLoader().load(url, t => {
      if (colour) t.colorSpace = T.SRGBColorSpace;
      // a phone has little picture memory: take everything at half size
      if (window.Mobile && window.Mobile.phone && t.image && t.image.width > 256) {
        const half = document.createElement('canvas'); half.width = t.image.width >> 1; half.height = t.image.height >> 1;
        half.getContext('2d').drawImage(t.image, 0, 0, half.width, half.height); t.image = half; t.needsUpdate = true;
      }
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; tex[name] = t; ok(true);
    }, undefined, no));
    // fetching a character costs the picture nothing; unpacking one freezes it for a moment, so that is done
    // one at a time, and never while the film is running
    let turn = Promise.resolve();
    const quiet = () => new Promise(go => { const look = () => (window.Intro && window.Intro.active) ? setTimeout(look, 400) : setTimeout(go, 30); look(); });
    const unpack = (FBXLoader, bytes) => (turn = turn.catch(() => {}).then(quiet).then(() => {
      // the model files name large .tga pictures that were converted; hand them a blank so nothing is fetched
      const manager = new T.LoadingManager();
      manager.setURLModifier(u => /\.(tga|png|jpe?g|bmp|tif)$/i.test(u) && !u.startsWith('data:') ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : u);
      manager.addHandler(/\.tga$/i, new T.TextureLoader(manager));          // or the loader warns for every one of them
      try { return new FBXLoader(manager).parse(bytes, 'assets/people/'); } catch (e) { console.warn('character unreadable', e); return null; }
    }));
    const figure = async (FBXLoader, id) => {
      const names = ['head', 'body'].concat(extras(id));
      const pictures = Promise.all(names.map(n => one(`${id}_${n}`, `assets/people/${id}_${n}.${n === 'opacity' ? 'png' : 'jpg'}`, !n.endsWith('_n'))));
      const bytes = await retry((ok, no) => fetch(`assets/people/${id}.fbx`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(ok, no));
      await pictures;
      const model = bytes && await unpack(FBXLoader, bytes);
      if (model) {
        const lights = []; model.traverse(o => { if (o.isLight || o.isCamera) lights.push(o); });      // the files bring their own lamps
        for (const o of lights) o.removeFromParent();
        model.traverse(o => { o.name = o.name.replace(/^Bip02/, 'Bip01'); });      // the children's bones are numbered differently
        const maps = {}; for (const n of names) maps[n] = tex[`${id}_${n}`];
        if (maps.head && maps.body) people[id] = { model, maps };
      }
      api.arrived++;
      window.dispatchEvent(new CustomEvent('sotto-people', { detail: api.arrived / PEOPLE.length }));
    };
    // the nine technicians first, then those who speak on the cards, then everyone else
    const faces = window.Art ? Object.entries(window.Art.FACES) : [];
    const order = [...new Set([...faces.filter(([k]) => /^[wpa]\d$/.test(k)), ...faces].map(([, f]) => f.avatar).concat(PEOPLE))].filter(id => PEOPLE.includes(id));
    // nothing on the menu needs the pictures: the Earth is for the film, the surfaces for the cards. So the start
    // screen waits for neither. The Earth is asked for first, well before the film reaches it.
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    const scenery = async () => {
      const earth = Promise.all([one('earthDay', 'assets/earth/day.jpg', true), one('earthNight', 'assets/earth/night.jpg', true)]);
      if (local) await earth;                            // the little local server drops requests that come all at once
      const surfaces = [];
      for (const [k, file] of Object.entries(SURF)) {
        const three = Promise.all([one(k, `assets/surf/${file}_diff.jpg`, true), one(k + 'N', `assets/surf/${file}_nor_gl.jpg`), one(k + 'R', `assets/surf/${file}_rough.jpg`)]);
        if (local) await three; else surfaces.push(three);
      }
      await Promise.all([earth, ...surfaces]);
    };
    const opened = Promise.all([import('three/addons/loaders/FBXLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
    api.core = opened.then(([, s]) => { api.clone = s.clone; return true; }, e => { api.pending = false; console.warn('characters unavailable', e); return false; });
    const pictures = scenery();
    const figures = opened.then(async ([f]) => {
      await api.core;
      await pictures;
      // a web server takes many requests at once; the little local one drops some, so ask it for fewer
      let next = 0;
      const lanes = local ? 3 : 8;
      await Promise.all(Array.from({ length: lanes }, async () => { while (next < order.length) await figure(f.FBXLoader, order[next++]); }));
    }).catch(e => { console.warn('characters unavailable', e); }).then(() => { api.pending = false; });
    api.pending = true;
    return (started = figures.then(() => true));
  }

  /* `core` resolves as soon as characters can be handled; `waiting(id)` says that this character is still on its way, so that
     nobody is shown with someone else's face meanwhile */
  const api = window.Assets = { load, tex, people, PEOPLE, clone: null, core: Promise.resolve(false), pending: false, arrived: 0, waiting: id => !!(api.pending && id && !people[id]),
    /* everyone who appears on a card or the ending is here */
    castHere: () => !api.pending || !window.Art || Object.values(window.Art.FACES).every(f => !f.avatar || !!people[f.avatar]) };
})();
