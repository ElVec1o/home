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

  function load(lib, onProgress) {
    if (started) return started;
    if (location.protocol === 'file:') return (started = Promise.resolve(false));
    const T = lib.T;
    // one step for every picture and every model, so the start screen can show how far along we are
    const extras = id => (DETAILED.includes(id) ? ['head_n', 'body_n'] : []).concat(NO_OPACITY.includes(id) ? [] : ['opacity']);
    const total = 2 + Object.keys(SURF).length * 3 + PEOPLE.reduce((n, id) => n + 3 + extras(id).length, 0);
    let done = 0;
    const step = v => { done++; if (onProgress) onProgress(Math.min(1, done / total)); return v; };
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
    }, undefined, no)).then(step);
    const figure = (FBXLoader, id) => retry((ok, no) => {
      // the model files name large .tga pictures that were converted; hand them a blank so nothing is fetched
      const manager = new T.LoadingManager();
      manager.setURLModifier(u => /\.(tga|png|jpe?g|bmp|tif)$/i.test(u) && !u.startsWith('data:') ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : u);
      new FBXLoader(manager).load(`assets/people/${id}.fbx`, ok, undefined, no);
    }).then(step).then(async model => {
      if (!model) return;
      const lights = []; model.traverse(o => { if (o.isLight || o.isCamera) lights.push(o); });      // the files bring their own lamps
      for (const o of lights) o.removeFromParent();
      model.traverse(o => { o.name = o.name.replace(/^Bip02/, 'Bip01'); });      // the children's bones are numbered differently
      const names = ['head', 'body'].concat(extras(id));
      await Promise.all(names.map(n => one(`${id}_${n}`, `assets/people/${id}_${n}.${n === 'opacity' ? 'png' : 'jpg'}`, !n.endsWith('_n'))));
      const maps = {}; for (const n of names) maps[n] = tex[`${id}_${n}`];
      if (maps.head && maps.body) people[id] = { model, maps };
    });
    const scenery = (async () => {
      await Promise.all([one('earthDay', 'assets/earth/day.jpg', true), one('earthNight', 'assets/earth/night.jpg', true)]);
      for (const [k, file] of Object.entries(SURF)) await Promise.all([one(k, `assets/surf/${file}_diff.jpg`, true), one(k + 'N', `assets/surf/${file}_nor_gl.jpg`), one(k + 'R', `assets/surf/${file}_rough.jpg`)]);
    })();
    const figures = scenery.then(() => Promise.all([import('three/addons/loaders/FBXLoader.js'), import('three/addons/utils/SkeletonUtils.js')])).then(async ([f, s]) => {
      api.clone = s.clone;
      // a web server takes many requests at once; the little local one drops some, so ask it for fewer
      let next = 0;
      const lanes = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 3 : 10;
      await Promise.all(Array.from({ length: lanes }, async () => { while (next < PEOPLE.length) await figure(f.FBXLoader, PEOPLE[next++]); }));
    }).catch(e => { console.warn('characters unavailable', e); });
    return (started = figures.then(() => true));
  }

  const api = window.Assets = { load, tex, people, PEOPLE, clone: null };
})();
