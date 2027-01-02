/* Two devices, one match: the pairing screens over EvLink (room code, or two QR codes).
   EvDuo.open({ title, up(link, isHost), data(message), lost(), back() }) -> { close() }
   away(bool), optional, says whether the other phone is turned, put down or silent, so that a game can hold the match.
   lost() runs as soon as the other player is gone, so that nothing plays on; the card that says so stays on top until
   the player taps OK, whatever the game does meanwhile. lost() may return a function, to be run at that tap. */
window.EvDuo = (() => {
  const css = `#duo{position:fixed;inset:0;z-index:50;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:12px;padding:16px;background:#0b0620f5;color:#fff;font:700 13px/1.6 ui-monospace,Menlo,monospace;text-align:center;text-transform:uppercase}
#duo h2{margin:0;font-size:18px;color:#ffd23f;text-shadow:0 3px 0 #000;letter-spacing:.08em}#duo p{margin:0;max-width:340px;color:#d8ccff}
#duo button{font:inherit;text-transform:uppercase;color:#fff;background:#35206b;border:3px solid #ffd23f;border-radius:6px;box-shadow:0 4px 0 #000;padding:9px 18px;cursor:pointer;min-width:200px}
#duo button.dim{border-color:#667;background:#222}#duo button:focus-visible{outline:3px solid #fff}
#duo .code{font-size:40px;letter-spacing:.3em;color:#35e6e0;padding-left:.3em}
#duo .pad{display:grid;grid-template-columns:repeat(3,58px);gap:6px}#duo .pad button{min-width:0;padding:8px 0}
#duo canvas,#duo video{width:min(62vh,78vw,360px);height:auto;border:6px solid #fff;border-radius:6px;box-shadow:none;image-rendering:pixelated}
/* QR screens: the code and the camera picture sit dead centre, clear of the camera hole; words and buttons go beside or above and below */
#duo.qr{display:block;padding:0;overflow:hidden;--s:min(90vh,54vw)}
#duo.qr canvas,#duo.qr video{position:absolute;left:50%;top:50%;right:auto;bottom:auto;transform:translate(-50%,-50%);width:var(--s);height:var(--s);max-width:none;max-height:none;margin:0;box-sizing:border-box;object-fit:cover}
#duo.qr .a,#duo.qr .b{position:absolute;top:0;bottom:0;width:calc(50% - var(--s)/2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:8px 8px;box-sizing:border-box}
#duo.qr .a{left:0;padding-left:max(24px,env(safe-area-inset-left,0px))}#duo.qr .b{right:0;padding-right:max(8px,env(safe-area-inset-right,0px))}
#duo.qr h2{font-size:13px}#duo.qr p{font-size:11px}#duo.qr button{position:static;width:auto;height:auto;min-width:0;max-width:100%;padding:10px 12px;margin:0}
@media (orientation:portrait){#duo.qr{--s:min(94vw,60vh)}#duo.qr .a,#duo.qr .b{left:0;right:0;width:auto;height:calc(50% - var(--s)/2);padding:4px 10px}#duo.qr .a{bottom:auto;padding-top:max(4px,env(safe-area-inset-top,0px))}#duo.qr .b{top:auto;bottom:0}}`;
  const lib = (name, src) => window[name] ? Promise.resolve() : new Promise((ok, no) => {
    const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = no; document.head.append(el);
  });
  const LOST = 'The two devices could not connect. Check that both have internet, then try again.';

  /* a card still up from an earlier match */
  let stale = null;

  function open(o) {
    stale?.();
    let link = null, up = false, camera = null, run = 0, box = null, over = false, card = false, beat = 0, heard = 0;
    const style = document.createElement('style'); style.textContent = css; document.head.append(style);
    const stopScan = () => { run++; camera?.getTracks().forEach((t) => t.stop()); camera = null; };
    const hide = () => { stopScan(); box?.remove(); box = null; };
    let tell = null;
    const drop = () => { const l = link; link = null; up = false; clearInterval(beat); stopScan(); tell = null; document.getElementById('duo-wait')?.remove(); l?.close(); };
    const clear = () => { card = false; stale = null; hide(); style.remove(); removeEventListener('keydown', keys, true); };
    const api = { close() { over = true; drop(); if (!card) clear(); } };
    function show(title, body, buttons) {
      stopScan();
      if (!box) {
        box = document.createElement('div'); box.id = 'duo'; document.body.append(box);
        /* a game that opens this screen on pointerdown leaves the same tap's click to land on it: ignore that one */
        const born = performance.now();
        box.addEventListener('click', (e) => { if (e.isTrusted && performance.now() - born < 450) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
      }
      box.className = '';
      box.innerHTML = `<h2></h2>${body}`;
      box.querySelector('h2').textContent = title;
      for (const [id, label, fn, dim] of buttons) {
        const b = document.createElement('button');
        b.type = 'button'; b.id = id; b.textContent = label; if (dim) b.className = 'dim';
        b.onclick = fn; box.append(b);
      }
    }
    function centred() {
      const a = document.createElement('div'), b = document.createElement('div'); a.className = 'a'; b.className = 'b';
      for (const el of [...box.children]) { if (el.tagName === 'BUTTON') b.append(el); else if (el.tagName === 'H2' || el.tagName === 'P') a.append(el); }
      box.append(a, b); box.className = 'qr'; box.scrollTop = 0;
    }
    /* the game underneath must not hear keys meant for these screens */
    function keys(e) {
      if (!box) return;
      e.stopImmediatePropagation();
      /* the game's menu is already live behind the card: Enter or Space must not press a button on it */
      if (card && !box.contains(e.target) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (e.key === 'Enter' && !e.repeat) box.querySelector('#duo-back')?.focus(); }
      if (e.key === 'Escape') box.querySelector('#duo-back')?.click();
      else if (/^[0-9]$/.test(e.key)) box.querySelector('#kd' + e.key)?.click();
      else if (e.key === 'Backspace') box.querySelector('#kdx')?.click();
    }
    addEventListener('keydown', keys, true);
    const back = () => { drop(); menu(); };
    const failed = (msg) => { drop(); show('NO CONNECTION', `<p>${msg}</p>`, [['duo-back', 'OK', menu]]); };
    function gone() {
      drop();
      over = card = true; stale = clear;
      let then;
      show('LEFT THE TABLE', '<p>The other player is gone.</p>', [['duo-back', 'OK', () => { clear(); then?.(); }]]);
      box.dataset.gone = '1';
      const after = o.lost();
      if (typeof after === 'function') then = after;
    }
    addEventListener('pagehide', () => link?.close());
    /* the other phone can go quiet or turn away for a while: say so, rather than leave a frozen picture */
    let note = null;
    function notice(text) {
      if (!text) { note?.remove(); note = null; return; }
      if (!note?.isConnected) {
        note = document.createElement('div'); note.id = 'duo-wait'; note.setAttribute('role', 'status');
        note.style.cssText = 'position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:2147483400;background:#07060bee;color:#ffd23f;border:2px solid #ffd23f;border-radius:8px;padding:10px 16px;font:700 13px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none;max-width:90vw';
        document.body.appendChild(note);
      }
      note.textContent = text;
    }
    const away = () => !!(window.evRotated || document.hidden);
    addEventListener('ev:rotate', () => tell?.());
    document.addEventListener('visibilitychange', () => tell?.());
    function handlers() {
      let mine;
      const h = {
        is(l) { mine = l; return l; },
        open: () => {
          if (link !== mine) return;
          up = true; heard = Date.now(); hide();
          /* a phone that is switched off says no goodbye: listen for a pulse instead */
          clearInterval(beat);
          let last = Date.now(), friendAway = false;
          tell = () => { if (link === mine) mine.send({ t: 'ev:beat', away: away() }); };
          h.friend = (v) => { friendAway = v; o.away?.(v); notice(v ? 'YOUR FRIEND TURNED OR PUT DOWN THE PHONE' : ''); };
          beat = setInterval(() => {
            if (link !== mine) { notice(''); return clearInterval(beat); }
            const now = Date.now();
            if (now - last > 5000) heard = now;   // it was this phone that slept
            last = now;
            tell();
            if (now - heard > 60000) gone();
            else if (now - heard > 5000) { notice('WAITING FOR YOUR FRIEND…'); o.away?.(true); }
            else if (!friendAway) notice('');
          }, 2000);
          o.up({ send: (m) => mine.send(m) }, h.host);
        },
        data: (m) => { if (link !== mine) return; heard = Date.now(); if (m?.t === 'ev:beat') h.friend?.(!!m.away); else o.data(m); },
        close: (was) => { if (link !== mine || over) return; if (was) gone(); else failed(LOST); },
        fail: (msg) => { if (link === mine && !up) failed(msg); },
        check: (msg) => { if (link === mine && !up) failed(msg); },
        code: (c) => { if (link !== mine || !box) return; const el = box.querySelector('.code'); if (el) { el.textContent = c; box.querySelector('#st').textContent = 'Type it on the other device: Join a table.'; } },
      };
      return h;
    }
    function menu() {
      show(o.title || 'TWO DEVICES', '<p>One hosts, the other joins.<br>Fastest with both on the same Wi-Fi or hotspot.</p>',
        [['duo-host', 'Host a table', host], ['duo-join', 'Join a table', join], ['duo-back', 'Back', () => { api.close(); o.back(); }, true]]);
    }
    function host() {
      drop();
      show('YOUR ROOM CODE', '<div class="code">····</div><p id="st">Getting a code…</p>', [['duo-qr', 'Use QR codes', hostQR], ['duo-back', 'Back', back, true]]);
      const h = handlers(); h.host = true; link = h.is(EvLink.host(h));
    }
    function join() {
      drop();
      let typed = '';
      show('ENTER ROOM CODE', '<div class="code">····</div><div class="pad"></div><p id="st"></p>', [['duo-qr', 'Use QR codes', joinQR], ['duo-back', 'Back', back, true]]);
      const draw = () => { box.querySelector('.code').textContent = (typed + '····').slice(0, 4); };
      const press = (d) => {
        if (link || typed.length >= 4) return;
        typed += d; draw();
        if (typed.length < 4) return;
        box.querySelector('#st').textContent = 'Connecting…';
        const h = handlers(); h.host = false; link = h.is(EvLink.join(typed, h));
      };
      for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 'x']) {
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'kd' + d; b.textContent = d === 'x' ? '⌫' : d;
        b.onclick = d === 'x' ? () => { drop(); typed = typed.slice(0, -1); draw(); box.querySelector('#st').textContent = ''; } : () => press(d);
        box.querySelector('.pad').append(b);
      }
    }
    /* QR codes: the host shows one, the guest scans it and shows one back */
    async function showQR(text, title, next) {
      await lib('qrcode', './qrcode.js');
      const q = qrcode(0, 'M'); q.addData(text); q.make();
      const cells = q.getModuleCount(), px = 6, c = document.createElement('canvas');
      c.width = c.height = (cells + 8) * px; c.id = 'qrc'; c.dataset.text = text;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.width); x.fillStyle = '#000';
      for (let r = 0; r < cells; r++) for (let k = 0; k < cells; k++) if (q.isDark(r, k)) x.fillRect((k + 4) * px, (r + 4) * px, px, px);
      show(title, '', [...(next ? [['duo-next', 'Then scan theirs', next]] : []), ['duo-back', 'Back', back, true]]);
      box.querySelector('h2').after(c);
      centred();
    }
    async function scan(title, found) {
      show(title, '<video playsinline muted autoplay></video><p id="st">Allow the camera, then point it at the other screen.</p>', [['duo-back', 'Back', back, true]]);
      centred();
      const mine = run;
      try {
        await lib('jsQR', './jsQR.js');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
        if (mine !== run) { stream.getTracks().forEach((t) => t.stop()); return; }
        camera = stream;
        const v = box.querySelector('video'); v.srcObject = stream; await v.play().catch(() => {});
      } catch (_) { if (mine === run && box) box.querySelector('#st').textContent = 'No camera here. Allow it in the browser settings, or use a room code.'; return; }
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      const look = () => {
        if (mine !== run) return;
        const v = box?.querySelector('video');
        if (v?.videoWidth) {
          const k = Math.min(1, 900 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k;
          x.drawImage(v, 0, 0, c.width, c.height);
          const hit = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
          if (hit?.data.startsWith('EV1|') && found(hit.data)) return;
        }
        setTimeout(look, 160);
      };
      look();
    }
    const waiting = (msg) => show('QR CODES', `<p>${msg}</p>`, [['duo-back', 'Back', back, true]]);
    async function hostQR() {
      drop(); waiting('Making your code…');
      const h = handlers(); h.host = true; const l = link = h.is(EvLink.manual(h));
      const offer = await l.offer();
      if (link !== l) return;
      showQR(offer, '1 · THEY SCAN THIS', () => scan('SCAN THEIR CODE', (data) => {
        if (data.split('|')[1] !== 'a') return false;
        stopScan(); waiting('Connecting…');
        l.accept(data).catch(() => failed('That code did not work. Start again on both devices.'));
        setTimeout(() => { if (link === l && !up) failed(LOST + ' (' + l.report() + ')'); }, 30000);
        return true;
      }));
    }
    function joinQR() {
      drop();
      scan("SCAN THE HOST'S CODE", (data) => {
        if (data.split('|')[1] !== 'o') return false;
        stopScan(); waiting('Making your code…');
        const h = handlers(); h.host = false; const l = link = h.is(EvLink.manual(h));
        l.answer(data).then((a) => { if (link === l && !up) showQR(a, '2 · THE HOST SCANS THIS'); }).catch(() => failed('That code did not work. Start again on both devices.'));
        return true;
      });
    }
    menu();
    return api;
  }
  return { open };
})();
