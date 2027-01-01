/* Phone-to-phone link for a two-player match: WebRTC, introduced either by a room code or by two QR codes.
   Room code: a free public MQTT broker passes one message each way.
   The match goes phone to phone when the network allows it. Many do not (the router keeps devices apart, or hides
   their addresses), and then it goes through the same broker instead: slower, but it connects. */
window.EvLink = (() => {
  /* three brokers, so that one being down, slow or blocked does not matter: both phones use whichever answer */
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  const TOPIC = 'elvec1o-coinup/blacktop/';

  /* the session description boiled down to what differs, so that it fits an easy-to-scan QR code */
  function pack(d) {
    const get = (k) => d.sdp.match(new RegExp('a=' + k + ':(.+)'))[1].trim();
    const found = [...d.sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)];
    const list = found.slice(0, 8).map((m) => m[3][0] + m[1] + ' ' + m[2]);
    return ['EV1', d.type[0], get('ice-ufrag'), get('ice-pwd'), get('fingerprint').split(' ')[1].replace(/:/g, ''), list.join(',')].join('|');
  }
  function unpack(text, type) {
    const [tag, kind, ufrag, pwd, print, list = ''] = String(text).split('|');
    if (tag !== 'EV1' || kind !== type[0] || !print) throw new Error('not the expected code');
    const lines = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0', 'a=ice-ufrag:' + ufrag, 'a=ice-pwd:' + pwd, 'a=fingerprint:sha-256 ' + print.match(/../g).join(':'),
      'a=setup:' + (type === 'offer' ? 'actpass' : 'active'), 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144'];
    list.split(',').filter(Boolean).forEach((c, i) => {
      const [ip, port] = c.slice(1).split(' ');
      const host = c[0] === 'h';
      lines.push(`a=candidate:${i + 1} 1 udp ${(host ? 2122260000 : 1686050000) - i} ${ip} ${port} typ ${host ? 'host' : 'srflx raddr 0.0.0.0 rport 0'}`);
    });
    return { type, sdp: lines.join('\r\n') + '\r\n' };
  }

  function peer(cb) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const dc = pc.createDataChannel('m', { negotiated: true, id: 0 });
    let opened = false, dead = false, signal = null;
    /* the fallback line: a private topic made from both sides' one-off passwords. Every message goes to every broker,
       numbered, and is sent again until the other side says it has it, so a broker that drops some does no harm. */
    let spare = null, via = false, calling = 0, patience = 0, pulse = 0, mine = null;
    let next = 0, want = 0, told = 0, ticks = 0, shot = 0, shown = 0;
    /* silence from the other phone: after 5 s say we are waiting, after 60 s give up */
    let heard = 0, woke = 0, quiet = false, watch = 0, probe = 0;
    const hear = () => { heard = Date.now(); probe = 0; if (quiet) { quiet = false; cb.quiet?.(false); } };
    const listenOut = () => {
      const now = Date.now();
      if (now - woke > 3000) {
        heard = now;   // this phone was asleep itself: that was not the other one's silence
        /* asleep so long that the other phone may have given up: ask, and wait only briefly for the answer */
        if (probe || now - woke > 55000) probe = now;
      }
      woke = now;
      if (via) spare?.say(mine, probe ? 'Q' : 'A' + want);   // something every second, even from a hidden page with slowed timers
      else if (dc.readyState === 'open') dc.send(probe ? '?' : '~');
      if (now - heard > 60000 || (probe && now - probe > 15000)) end();
      else if (now - heard > 5000 && !quiet) { quiet = true; cb.quiet?.(true); }
    };
    const unacked = new Map(), early = new Map();
    const shut = () => { clearTimeout(patience); clearInterval(calling); clearInterval(pulse); spare?.close(); if (signal === spare) signal = null; spare = null; };
    const report = () => `direct ${pc.iceConnectionState}, relay ${(spare || signal)?.report() || 'none'}`;
    const end = () => {
      if (dead) return;
      dead = true; clearInterval(watch);
      if (via) spare?.say(mine, 'X');
      shut(); signal?.close();
      try { dc.close(); } catch (_) { /* already gone */ }
      pc.close();
      cb.close?.(opened);
    };
    const ready = () => {
      if (signal !== spare) { signal?.close(); signal = null; }
      if (!opened) { opened = true; heard = woke = Date.now(); watch = setInterval(listenOut, 1000); cb.open(); }
    };
    const receive = (text) => { let m; try { m = JSON.parse(text); } catch (_) { return; } cb.data(m); };
    /* the side that hears the other's answer starts the clock: only it knows that both now have what they need */
    const call = () => {
      clearTimeout(patience);
      if (dead || opened || calling || !spare) return;
      const hello = () => spare?.say(mine, 'H');
      calling = setInterval(hello, 700); hello();
    };
    const tick = () => {
      const now = Date.now();
      if (want !== told || ++ticks % 5 === 0) { told = want; spare?.say(mine, 'A' + want); }
      let n = 0;
      for (const [seq, m] of unacked) {
        if (now - m.at < 900) continue;
        m.at = now; spare?.say(mine, 'D' + seq + '|' + m.text);
        if (++n >= 8) break;
      }
    };
    const relayed = () => { via = true; clearInterval(calling); pulse = setInterval(tick, 200); ready(); };
    function fallback(offer, answer, first) {
      if (dead) return;
      const room = 'elvec1o-coinup/r/' + [offer, answer].map((d) => d.split('|')[2].replace(/[^A-Za-z0-9]/g, (c) => c.charCodeAt(0))).join('-') + '/';
      mine = room + (first ? 'a' : 'b');
      /* the sockets that carried the code are already up: use them again */
      spare = signal || relay(() => {});
      spare.listen(room + (first ? 'b' : 'a'), (text) => {
        if (dead) return;
        hear();
        const kind = text[0];
        if (kind === 'H' && !first) { if (!via) relayed(); spare.say(mine, 'Y'); }
        else if (kind === 'Y' && first && !via) relayed();
        else if (kind === 'Q' && via) spare.say(mine, 'A' + want);
        else if (kind === 'P' && via) {
          /* a picture: only the newest counts, and never one that overtook or trails a control message */
          const a = text.indexOf('|'), b = text.indexOf('|', a + 1), n = Number(text.slice(1, a));
          if (n > shown && Number(text.slice(a + 1, b)) === want) { shown = n; receive(text.slice(b + 1)); }
        } else if (kind === 'D' && via) {
          const bar = text.indexOf('|'), seq = Number(text.slice(1, bar));
          if (seq >= want) early.set(seq, text.slice(bar + 1));
          while (early.has(want)) { const t = early.get(want); early.delete(want++); receive(t); }
        } else if (kind === 'A' && via) { const upto = Number(text.slice(1)); for (const seq of unacked.keys()) { if (seq >= upto) break; unacked.delete(seq); } }
        else if (kind === 'X' && via) end();
      });
      if (first) patience = setTimeout(call, 4000);
    }
    dc.onopen = () => {
      if (via) return;
      clearTimeout(patience); clearInterval(calling); ready();
      setTimeout(() => { if (!via) shut(); }, 8000);
    };
    dc.onclose = () => { if (!via && opened) end(); };
    dc.onmessage = (e) => { if (via) return; hear(); if (e.data === '?') dc.send('~'); else if (e.data !== '~') receive(e.data); };
    pc.onconnectionstatechange = () => {
      if (via || dead) return;
      if (!opened && pc.connectionState === 'failed') call();   // once open, silence decides (listenOut)
    };
    const gathered = () => new Promise((done) => {
      if (pc.iceGatheringState === 'complete') return done();
      const t = setTimeout(done, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
    let offered = null;
    return {
      get dead() { return dead; },
      set relay(r) { signal = r; },
      report,
      /* latest: a picture of the match, worthless once a newer one exists; it is never sent again */
      send(m, latest) {
        if (via && latest) spare?.say(mine, 'P' + (++shot) + '|' + next + '|' + JSON.stringify(m), 4096);
        else if (via) {
          const text = JSON.stringify(m), seq = next++;
          unacked.set(seq, { text, at: Date.now() });
          spare?.say(mine, 'D' + seq + '|' + text);
          if (unacked.size > 2000) end();   // nothing has been getting through for a long time
        } else if (dc.readyState === 'open' && dc.bufferedAmount < 65536) dc.send(JSON.stringify(m));
      },
      async offer() { signal = signal || relay(() => {});   // the fallback's sockets, connecting while the codes are shown
        await pc.setLocalDescription(await pc.createOffer()); await gathered(); return (offered = pack(pc.localDescription)); },
      async answer(offer) {
        signal = signal || relay(() => {});
        await pc.setRemoteDescription(unpack(offer, 'offer'));
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered();
        const answer = pack(pc.localDescription);
        fallback(offer, answer, false);
        return answer;
      },
      async accept(answer) { await pc.setRemoteDescription(unpack(answer, 'answer')); fallback(offered, answer, true); },
      close() { cb.close = null; end(); },
    };
  }

  const bytes = (text) => new TextEncoder().encode(text);
  const field = (text) => { const u = bytes(text); return [u.length >> 8, u.length & 255, ...u]; };
  function packet(type, body) {
    const len = [];
    let n = body.length;
    do { const d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d); } while (n);
    return new Uint8Array([type, ...len, ...body]);
  }

  /* just enough MQTT: connect, listen on one topic, publish. Nothing is retained by the broker. */
  function relay(onFail) {
    let failed = 0, done = false;
    const topics = [];
    const subscribe = (ws, id) => ws.send(packet(0x82, [0, id + 1, ...field(topics[id].name), 0]));
    /* everything is said on every broker that is up: one may drop or delay a message */
    const say = (topic, text, room = 65536) => sockets.forEach((ws) => {
      if (ws.readyState === 1 && ws.bufferedAmount < room) ws.send(packet(0x30, [...field(topic), ...bytes(text)]));
    });
    const open = (url, i) => {
      const ws = new WebSocket(url, 'mqtt');
      let beat, kept = new Uint8Array(0);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws.send(packet(0x10, [...field('MQTT'), 4, 2, 0, 60, ...field('cu' + Math.random().toString(36).slice(2, 14))]));
      const take = (type, body) => {
        if (type === 0x20) { ws.up = true; topics.forEach((_, id) => subscribe(ws, id)); beat = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 25000); }
        else if (type === 0x90) { ws.heard = true; topics[(body[0] << 8 | body[1]) - 1]?.ready?.(); }
        else if ((type & 0xf0) === 0x30) {
          const at = 2 + (body[0] << 8 | body[1]), name = new TextDecoder().decode(body.subarray(2, at));
          topics.find((t) => t.name === name)?.message(new TextDecoder().decode(body.subarray(at)), ws);
        }
      };
      ws.onmessage = (e) => {
        const got = new Uint8Array(e.data), u = new Uint8Array(kept.length + got.length);
        u.set(kept); u.set(got, kept.length);
        let at = 0;
        while (at + 1 < u.length) {
          let i = at + 1, size = 0, unit = 1;
          while (i < u.length && u[i] & 128) { size += (u[i++] & 127) * unit; unit *= 128; }
          if (i >= u.length) break;
          size += u[i++] * unit;
          if (i + size > u.length) break;
          take(u[at], u.subarray(i, i + size));
          at = i + size;
        }
        kept = u.slice(at);
      };
      ws.onclose = () => {
        clearInterval(beat);
        if (done) return;
        if (ws.up || again[i]) { again[i] = true; setTimeout(() => { if (!done) sockets[i] = open(url, i); }, 1500); }
        else if (++failed === BROKERS.length) onFail();
      };
      return ws;
    };
    const again = [], sockets = [];
    BROKERS.forEach((url, i) => { sockets[i] = open(url, i); });
    return {
      say,
      report: () => sockets.map((ws) => (ws.heard && ws.readyState === 1 ? 'y' : 'n')).join(''),
      listen(name, message, ready) {
        const id = topics.push({ name, message, ready }) - 1;
        sockets.forEach((ws) => { if (ws.up && ws.readyState === 1) subscribe(ws, id); });
      },
      close() { done = true; sockets.forEach((ws) => ws.close()); },
    };
  }

  const NO_RELAY = 'The room code service cannot be reached. Try QR codes instead.';
  const NO_LINK = 'The two phones could not connect. Check that both have internet, then try again.';

  return {
    manual: peer,
    host(cb) {
      const link = peer(cb);
      const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      let shown = false, first = null, reply = null;
      const line = relay(() => { if (!link.dead) cb.fail(NO_RELAY); });
      line.listen(TOPIC + code + '/offer',
        async (offer) => {
          if (first && offer !== first) return;   // a second phone trying the same number
          const again = !!first;
          first = offer;
          try {
            link.relay = line;
            reply = reply || link.answer(offer);
            line.say(TOPIC + code + '/answer', await reply);
            if (!again) setTimeout(() => { if (!link.dead) cb.check(NO_LINK + ' (' + link.report() + ')'); }, 30000);
          } catch (_) { if (!link.dead) cb.fail(NO_LINK); }
        },
        () => { if (!shown) { shown = true; cb.code(code); } });
      link.relay = line;
      return link;
    },
    join(code, cb) {
      const link = peer(cb);
      let offer = null, answered = false, ready = false;
      const send = async () => {
        try {
          offer = offer || link.offer();
          const text = await offer;
          if (!link.dead && !answered) line.say(TOPIC + code + '/offer', text);
        } catch (_) { if (!link.dead) cb.fail(NO_LINK); }
      };
      const line = relay(() => { if (!link.dead) cb.fail(NO_RELAY); });
      link.relay = line;
      line.listen(TOPIC + code + '/answer',
        async (answer) => {
          if (answered) return;
          answered = true;
          try { await link.accept(answer); setTimeout(() => { if (!link.dead) cb.check(NO_LINK + ' (' + link.report() + ')'); }, 30000); }
          catch (_) { if (!link.dead) cb.fail(NO_LINK); }
        },
        () => { ready = true; send(); });
      const again = setInterval(() => { if (link.dead || answered) clearInterval(again); else if (ready) send(); }, 2500);
      setTimeout(() => { if (!link.dead && !answered) cb.fail('No match with that code. Check the number on the other phone.'); }, 15000);
      return link;
    },
  };
})();
