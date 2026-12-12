// Realtime link between the TV, the host phone and the player phones.
// Uses Azure Web PubSub with the json.webpubsub.azure.v1 subprotocol: clients
// join groups and send to groups directly; /api/negotiate hands out a URL
// whose token only allows the groups for that game and that role.
//
// Groups for game code ABC123:
//   g-abc123     public state from the TV            TV sends, everyone receives
//   g-abc123-in  buzzes, clock sync, hellos          phones send, only the TV receives
//   g-abc123-h   host remote (answers + commands)    TV and host only
//
// Add ?dev=1 to the URL to run without Azure: tabs in the same browser talk
// over BroadcastChannel instead (handy for testing on one machine).
(function () {
  const JOIN = { tv: ['pub', 'in', 'h'], host: ['pub', 'h'], player: ['pub'] };
  const groupsFor = code => {
    const c = String(code).toLowerCase();
    return { pub: 'g-' + c, in: 'g-' + c + '-in', h: 'g-' + c + '-h' };
  };
  const dev = new URLSearchParams(location.search).has('dev');

  function makeConn() {
    const handlers = {}, statusFns = [], openFns = [];
    return {
      code: '', key: '', connected: false,
      on(topic, fn) { (handlers[topic] = handlers[topic] || []).push(fn); },
      onStatus(fn) { statusFns.push(fn); },
      onOpen(fn) { openFns.push(fn); },
      _emit(topic, data, meta) {
        (handlers[topic] || []).forEach(f => { try { f(data, meta); } catch (e) { console.error(e); } });
      },
      _status(ok) { this.connected = ok; statusFns.forEach(f => { try { f(ok); } catch (e) { } }); },
      _opened() { openFns.forEach(f => { try { f(); } catch (e) { } }); }
    };
  }

  async function negotiate(params) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v); });
    const r = await fetch('/api/negotiate?' + q.toString(), { cache: 'no-store' });
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).error || ''; } catch (_) { }
      const e = new Error(msg || ('negotiate failed: ' + r.status)); e.status = r.status; e.detail = msg; throw e;
    }
    return r.json();
  }

  // ---------- Azure Web PubSub ----------
  function connectAzure(opts) {
    const conn = makeConn();
    let ws = null, groups = null, backoff = 1000, ackId = 1, first = true;
    return new Promise((resolve, reject) => {
      async function open() {
        let n;
        try {
          n = await negotiate({ role: opts.role, code: conn.code || opts.code, key: conn.key || opts.key });
        } catch (e) {
          if (first) { first = false; return reject(e); }
          return retry();
        }
        conn.code = n.code; if (n.key) conn.key = n.key;
        groups = groupsFor(n.code);
        ws = new WebSocket(n.url, 'json.webpubsub.azure.v1');
        ws.onopen = () => {
          JOIN[opts.role].forEach(k => ws.send(JSON.stringify({ type: 'joinGroup', group: groups[k], ackId: ackId++ })));
          backoff = 1000; conn._status(true);
          if (first) { first = false; resolve(conn); }
          setTimeout(() => conn._opened(), 250);
        };
        ws.onmessage = e => {
          let m; try { m = JSON.parse(e.data); } catch (_) { return; }
          if (m.type !== 'message' || m.from !== 'group') return;
          const kind = Object.keys(groups).find(k => groups[k] === m.group);
          const d = m.data;
          if (!kind || !d || typeof d.t !== 'string') return;
          conn._emit(d.t, d.d, { kind, from: m.fromUserId || null });
        };
        ws.onclose = () => { conn._status(false); retry(); };
        ws.onerror = () => { };
      }
      function retry() {
        setTimeout(open, backoff);
        backoff = Math.min(backoff * 2, 8000);
      }
      conn.send = (kind, topic, data) => {
        if (!ws || ws.readyState !== 1 || !groups) return false;
        ws.send(JSON.stringify({ type: 'sendToGroup', group: groups[kind], dataType: 'json', data: { t: topic, d: data }, noEcho: true }));
        return true;
      };
      open();
    });
  }

  // ---------- local test mode (BroadcastChannel) ----------
  function connectDev(opts) {
    const conn = makeConn();
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    conn.code = opts.code || Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
    conn.key = opts.key || 'dev';
    const groups = groupsFor(conn.code), chans = {};
    Object.keys(groups).forEach(k => { chans[k] = new BroadcastChannel(groups[k]); });
    JOIN[opts.role].forEach(k => {
      chans[k].onmessage = e => { const d = e.data; if (d && typeof d.t === 'string') conn._emit(d.t, d.d, { kind: k, from: null }); };
    });
    conn.send = (kind, topic, data) => { chans[kind].postMessage({ t: topic, d: JSON.parse(JSON.stringify(data ?? null)) }); return true; };
    setTimeout(() => { conn._status(true); conn._opened(); }, 50);
    return Promise.resolve(conn);
  }

  window.RT = {
    dev,
    connect(opts) { return dev ? connectDev(opts) : connectAzure(opts); }
  };
})();
