/* Phone-to-phone link for a two-player match: WebRTC, introduced either by a room code or by two QR codes.
   Room code: a free public MQTT broker passes one message each way; the match itself never goes through it. */
window.EvLink = (() => {
  /* two brokers, so that one being down does not matter: both phones use whichever answer */
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  const TOPIC = 'elvec1o-coinup/' + (window.EV_GAME || 'duo') + '/';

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
    let opened = false, dead = false, lost, relay = null;
    const end = () => {
      if (dead) return;
      dead = true; clearTimeout(lost); relay?.close();
      try { dc.close(); } catch (_) { /* already gone */ }
      pc.close();
      cb.close?.(opened);
    };
    dc.onopen = () => { opened = true; relay?.close(); relay = null; cb.open(); };
    dc.onclose = end;
    dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } cb.data(m); };
    pc.onconnectionstatechange = () => {
      clearTimeout(lost);
      if (pc.connectionState === 'failed') end();
      else if (pc.connectionState === 'disconnected') lost = setTimeout(end, 6000);
    };
    const gathered = () => new Promise((done) => {
      if (pc.iceGatheringState === 'complete') return done();
      const t = setTimeout(done, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
    return {
      get dead() { return dead; },
      set relay(r) { relay = r; },
      send(m) { if (dc.readyState === 'open' && dc.bufferedAmount < 65536) dc.send(JSON.stringify(m)); },
      async offer() { await pc.setLocalDescription(await pc.createOffer()); await gathered(); return pack(pc.localDescription); },
      async answer(offer) {
        await pc.setRemoteDescription(unpack(offer, 'offer'));
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered();
        return pack(pc.localDescription);
      },
      accept(answer) { return pc.setRemoteDescription(unpack(answer, 'answer')); },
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
  function relay(listen, onReady, onMessage, onFail) {
    let failed = 0, done = false;
    /* everything is said on every broker that is up: one may drop or delay a message */
    const say = (topic, text) => sockets.forEach((ws) => { if (ws.readyState === 1) ws.send(packet(0x30, [...field(topic), ...bytes(text)])); });
    const sockets = BROKERS.map((url) => {
      const ws = new WebSocket(url, 'mqtt');
      let beat;
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws.send(packet(0x10, [...field('MQTT'), 4, 2, 0, 60, ...field('cu' + Math.random().toString(36).slice(2, 14))]));
      ws.onmessage = (e) => {
        const u = new Uint8Array(e.data);
        if (u[0] === 0x20) { ws.send(packet(0x82, [0, 1, ...field(listen), 0])); beat = setInterval(() => ws.send(new Uint8Array([0xc0, 0])), 25000); }
        else if (u[0] === 0x90) onReady();
        else if ((u[0] & 0xf0) === 0x30) {
          let i = 1;
          while (u[i] & 128) i++;
          i++;
          const at = i + 2 + (u[i] << 8 | u[i + 1]);
          onMessage(new TextDecoder().decode(u.subarray(at)));
        }
      };
      ws.onclose = () => { clearInterval(beat); if (!done && ++failed === BROKERS.length) onFail(); };
      return ws;
    });
    return { say, close() { done = true; sockets.forEach((ws) => ws.close()); } };
  }

  const NO_RELAY = 'The room code service cannot be reached. Try QR codes instead.';
  const NO_LINK = 'The phones could not reach each other. Put both on the same Wi-Fi or hotspot.';

  return {
    manual: peer,
    host(cb) {
      const link = peer(cb);
      const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      let shown = false, first = null, reply = null;
      const line = relay(TOPIC + code + '/offer',
        () => { if (!shown) { shown = true; cb.code(code); } },
        async (offer) => {
          if (first && offer !== first) return;   // a second phone trying the same number
          const again = !!first;
          first = offer;
          try {
            reply = reply || link.answer(offer);
            line.say(TOPIC + code + '/answer', await reply);
            if (!again) setTimeout(() => { if (!link.dead) cb.check(NO_LINK); }, 20000);
          } catch (_) { if (!link.dead) cb.fail(NO_LINK); }
        },
        () => { if (!link.dead) cb.fail(NO_RELAY); });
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
      const line = relay(TOPIC + code + '/answer',
        () => { ready = true; send(); },
        async (answer) => {
          if (answered) return;
          answered = true;
          try { await link.accept(answer); setTimeout(() => { if (!link.dead) cb.check(NO_LINK); }, 20000); }
          catch (_) { if (!link.dead) cb.fail(NO_LINK); }
        },
        () => { if (!link.dead) cb.fail(NO_RELAY); });
      link.relay = line;
      const again = setInterval(() => { if (link.dead || answered) clearInterval(again); else if (ready) send(); }, 2500);
      setTimeout(() => { if (!link.dead && !answered) cb.fail('No match with that code. Check the number on the other phone.'); }, 15000);
      return link;
    },
  };
})();
