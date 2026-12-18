import { decodeUpdate } from './match-codec.js';
import { multiplayerServer } from '../../multiplayer-config.js';

const unavailable = 'Could not reach the multiplayer server. Check your connection and try again.';
const MATCH_UPDATE_MS = 65;
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(globalThis.location?.hostname);

function endpoint() {
  if (local) return new URL('/api/match', location.origin);
  if (multiplayerServer) return new URL('/api/match', multiplayerServer);
  if (location.hostname.endsWith('.github.io')) {
    throw Object.assign(new Error('Online play is awaiting setup. The site owner needs to connect the multiplayer server.'), { status: 503 });
  }
  return new URL('./api/match', document.baseURI);
}

function post(data, signal) {
  return fetch(endpoint(), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    cache: 'no-store', credentials: 'omit', signal, keepalive: data.op === 'leave',
  });
}

async function request(data, abort = new AbortController()) {
  const opening = ['lobby', 'create', 'find', 'join'].includes(data.op);
  const timer = setTimeout(() => abort.abort(), opening ? 90_000 : 8000);
  try {
    const response = await post(data, abort.signal);
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error(unavailable);
    const packet = await response.json();
    if (!response.ok) throw Object.assign(new Error(packet.error || unavailable), { status: response.status });
    if (!['waiting', 'match', 'left', 'ack'].includes(packet.status)) throw new Error(unavailable);
    return packet;
  } finally { clearTimeout(timer); }
}

// Send locally paid drops in order. Only the head can reach the server, so
// retries keep their sequence and a rejected drop can cancel dependent cards.
export class Multiplayer {
  constructor(callbacks) { this.callbacks = callbacks; }

  start(op, loadout, code) {
    this.stop();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    const session = { token, first: { op, ...loadout, code, localElixir: true, timedEffects: true }, active: false, seq: 0, cursor: 0,
      lastOK: Date.now(), busy: false, command: null, queue: [] };
    this.session = session;
    session.browsing = op === 'lobby';
    this.callbacks.wait('Connecting to the arena…', null, session.browsing);
    session.wakeTimer = setTimeout(() => {
      if (this.session === session && session.first) this.callbacks.wait('Waiting for the arena server to wake up…', null, session.browsing);
    }, 4500);
    this.poll(session);
  }

  // Serialize roster changes and Play clicks with the existing long-lived
  // session so simultaneous clicks can only create one match.
  browse(available, target, mode) {
    const s = this.session;
    if (!s?.browsing || s.active) return;
    s.selection = { available, target, mode };
    if (!s.busy) { clearTimeout(s.timer); this.poll(s); }
  }

  stop(leave = true) {
    const s = this.session;
    if (!s) return;
    this.session = null;
    s.readAbort?.abort();
    s.stream?.abort();
    clearTimeout(s.retryMove);
    clearTimeout(s.timer);
    clearTimeout(s.wakeTimer);
    if (leave) request({ op: 'leave', token: s.token }).catch(() => {});
  }

  send(command) {
    const s = this.session;
    if (!s?.active || (s.quitting && command.type !== 'surrender')) return false;
    if (s.command && !['card', 'upgrade'].includes(command.type)) return false;
    const seq = (s.queue.at(-1)?.seq ?? s.command?.seq ?? s.seq) + 1;
    const move = { ...command, seq };
    if (s.command) {
      s.queue.push(move);
      return seq;
    }
    s.command = move;
    if (s.stream) { this.postMove(s, move); return seq; }
    // An outstanding state read has no move to acknowledge. Interrupt it so
    // that an input does not have to wait for the remainder of a round trip.
    s.readAbort?.abort();
    if (!s.busy) { clearTimeout(s.timer); this.poll(s); }
    return seq;
  }

  surrender() {
    const s = this.session;
    if (!s?.active) return;
    s.quitting = true;
    if (!s.command) this.send({ type: 'surrender' });
  }

  async postMove(s, command) {
    // The stream carries the acknowledgement and updated hand together.
    try {
      await request({ op: 'sync', token: s.token, command, ackOnly: true });
    } catch {
      // The move may already have arrived. Its sequence on the stream decides.
    }
    if (s === this.session && s.stream && command === s.command) {
      s.retryMove = setTimeout(() => {
        if (s.stream && command === s.command) this.postMove(s, command);
      }, 750);
    }
  }

  receive(s, packet) {
    const first = !s.active;
    s.active = true;
    s.live = packet.live;
    s.cursor = packet.cursor;
    s.seq = packet.seq;
    s.lastOK = Date.now();
    const ack = s.command && packet.seq === s.command.seq ? s.command : null;
    if (ack) {
      clearTimeout(s.retryMove);
      if (!packet.accepted) s.queue.length = 0;
      s.command = s.queue.shift() ?? null;
      if (s.command && s.stream && packet.frame.phase !== 'ended') this.postMove(s, s.command);
    }
    this.callbacks.frame(packet, first);
    this.callbacks.connection(packet.live || packet.frame.phase === 'ended' ? '' : 'Waiting for both players to be ready.');
    if (ack && !packet.accepted) this.callbacks.denied(ack);
    if (packet.frame.phase === 'ended') { this.stop(false); return; }
    if (s.quitting && !s.command) this.send({ type: 'surrender' });
  }

  unpack(s, wire) {
    try {
      const { packet, baseline } = decodeUpdate(wire, s.baseline);
      s.baseline = baseline;
      return packet;
    } catch (err) {
      s.baseline = null;
      throw err;
    }
  }

  async watch(s) {
    const abort = s.stream = new AbortController();
    const started = performance.now();
    let watchdog, heartbeat;
    const arm = () => {
      clearTimeout(watchdog);
      // A live match normally sends every 33 ms. Switch to polling before
      // a buffering proxy can hide an entire throw. Lobby heartbeats are slower.
      watchdog = setTimeout(() => abort.abort(), s.live ? 500 : 1800);
    };
    try {
      arm();
      const response = await post({ op: 'watch', v: 1, persistent: true, token: s.token, base: s.baseline.serial, cursor: s.cursor }, abort.signal);
      if (!response.ok || !response.headers.get('content-type')?.includes('application/x-ndjson')) throw new Error(unavailable);
      if (response.headers.get('x-match-heartbeat') === '1') {
        heartbeat = setInterval(() => {
          request({ op: 'heartbeat', token: s.token }).catch(() => abort.abort());
        }, 12_000);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = '', received = false;
      while (s === this.session) {
        const { done, value } = await reader.read();
        if (done) {
          if (!received || pending) throw new Error(unavailable);
          break;
        }
        pending += decoder.decode(value, { stream: true });
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) {
          if (s !== this.session) return;
          this.receive(s, this.unpack(s, JSON.parse(line)));
          received = true;
        }
        if (lines.length) {
          if (performance.now() - started > 4000) s.failures = 0;
          arm();
        }
      }
    } catch {
      // Some HTTPS proxies buffer streams. Poll deltas on those connections.
      s.pollOnly = true;
      s.failures = (s.failures || 0) + 1;
      s.retryStreamAt = performance.now() + Math.min(30000, 2000 * 2 ** (s.failures - 1));
    } finally {
      clearInterval(heartbeat);
      clearTimeout(watchdog);
      abort.abort();
      s.stream = null;
    }
    if (s === this.session) {
      if (s.pollOnly) this.poll(s);
      else this.watch(s);
    }
  }

  async poll(s) {
    s.busy = true;
    const started = performance.now();
    const abort = new AbortController();
    const reading = s.active && !s.command;
    s.readAbort = reading ? abort : null;
    let delay = MATCH_UPDATE_MS;
    let packet;
    const selection = s.selection;
    try {
      packet = await request({ token: s.token, ...(s.first || { op: 'sync' }), ...selection, v: 1, base: s.baseline?.serial,
        ready: s.active || undefined, cursor: s.cursor || undefined, command: s.command || undefined }, abort);
      if (packet.wire) packet = this.unpack(s, packet.wire);
    } catch (err) {
      packet = null;
      if (s !== this.session) return;
      if (reading && s.command) {
        s.readAbort = null;
        return this.poll(s);
      }
      if (s.first || err.status === 410 || Date.now() - s.lastOK > 45_000) {
        this.stop();
        this.callbacks.error(err.status ? err.message : unavailable);
        return;
      }
      const msg = 'Connection interrupted. Reconnecting…';
      if (s.active) this.callbacks.connection(msg);
      else this.callbacks.wait(msg, s.code, s.browsing);
      delay = 900;
    }
    if (s !== this.session) {
      // A create/join response may arrive after the player closed the lobby.
      if (s.first && packet) request({ op: 'leave', token: s.token }).catch(() => {});
      return;
    }
    s.readAbort = null;
    if (packet) {
      clearTimeout(s.wakeTimer);
      s.first = null;
      s.lastOK = Date.now();
      if (packet.roster) {
        if (selection === s.selection) {
          s.selection = null;
          this.callbacks.roster(packet.roster, packet.message);
        }
        delay = s.selection ? 0 : 1200;
      } else if (packet.status === 'waiting') {
        s.code = packet.code;
        this.callbacks.wait(s.code ? 'Share this code with your opponent.' : 'Looking for another player…', s.code);
        delay = 700;
      } else {
        const first = !s.active;
        this.receive(s, packet);
        if (s !== this.session) return;
        if (s.pollOnly && performance.now() >= s.retryStreamAt) s.pollOnly = false;
        if (s.baseline && !s.pollOnly && !s.command) {
          s.busy = false;
          return this.watch(s);
        }
        // Schedule against the start of the read. On slow networks we request
        // the next frame as soon as this one finishes, without building a queue.
        delay = s.command || first ? 0 : Math.max(0, MATCH_UPDATE_MS - (performance.now() - started));
      }
    }
    s.busy = false;
    if (s === this.session) s.timer = setTimeout(() => this.poll(s), delay);
  }
}
