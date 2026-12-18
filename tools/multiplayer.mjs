import { randomInt, randomUUID } from 'node:crypto';
import { displayName, MODES, NAME_HELP } from '../js/game/profile.js';
import { pickUpgrade } from '../js/sim/chaos.js';
import { constants, createGzip, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { World } from '../js/sim/world.js';
import { SIM_DT } from '../js/config.js';
import { CARD_BY_ID, isValidDeck } from '../js/data/cards.js';
import { snapshot } from '../js/game/online-world.js';

import { encodeUpdate } from '../js/game/match-codec.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const towers = ['tower-princess', 'cannoneer', 'dagger-duchess', 'royal-chef'];
const grace = 45_000;
const lobbyTTL = 8_000;
const openings = ['create', 'find', 'join', 'lobby'];
const gzipAsync = promisify(gzip);

function fail(status, message) { throw Object.assign(new Error(message), { status }); }

export class MatchService {
  constructor(now = Date.now, onPair) {
    this.now = now;
    this.onPair = onPair;
    this.players = new Map();
    this.rooms = new Map();
    this.queue = new Set();
    this.lobby = new Map();
    this.matches = new Set();
  }

  removeWaiting(p) {
    this.lobby.delete(p.id);
    this.queue.delete(p);
    if (p.code) this.rooms.delete(p.code);
    p.code = null;
  }

  pair(a, b, mode = a.mode) {
    const players = [a, b];
    const world = new World({ seed: randomInt(1, 0x7fffffff), decks: players.map(p => p.deck),
      towerTroops: players.map(p => p.towerTroop), mode, names: players.map(p => p.name) });
    const match = { players, world, steps: 0, cursor: 0, batches: [], start: null, finished: null };
    players.forEach((p, team) => {
      this.removeWaiting(p);
      Object.assign(p, { match, team, ready: false, seq: 0 });
    });
    this.matches.add(match);
    this.onPair?.();
  }

  browse(p, data, now) {
    if (data.available !== undefined) p.available = data.available;
    const visible = peer => peer && peer !== p && now - peer.seen < lobbyTTL;
    let message;
    if (data.target !== undefined) {
      const other = this.lobby.get(data.target);
      const accepts = peer => peer.available === 'both' || peer.available === data.mode;
      if (visible(other) && MODES.includes(data.mode) && accepts(other) && accepts(p)) {
        this.pair(other, p, data.mode);
        return;
      }
      message = 'That player is no longer available for this mode.';
    }
    const roster = [...this.lobby.values()].filter(visible).map(({ id, name, available }) => ({ id, name, available }));
    return { status: 'waiting', roster, message };
  }

  collect(m) {
    const events = m.world.drainEvents();
    if (events.length) {
      m.batches.push({ cursor: ++m.cursor, events });
      if (m.batches.length > 100) m.batches.shift();
    }
    if (m.world.phase === 'ended' && m.finished === null) m.finished = this.now();
  }

  end(m, winner, reason) {
    if (m.world.phase !== 'ended') {
      m.world._end(winner, reason);
      this.collect(m);
    }
  }

  maintain() {
    const now = this.now();
    let playing = false;
    for (const p of this.players.values()) {
      if (!p.match && now - p.seen >= grace) {
        this.removeWaiting(p);
        this.players.delete(p.token);
      }
    }
    for (const m of this.matches) {
      if (m.finished !== null) {
        // Leaving can finish a match between ticks. A backed-up stream also
        // needs a chance to deliver the result before the match is retired.
        for (const peer of m.players) peer.flushStream?.();
        if (now - m.finished > 120_000) {
          for (const p of m.players) this.players.delete(p.token);
          this.matches.delete(m);
        }
        continue;
      }
      playing = true;
      const absent0 = now - m.players[0].seen >= grace;
      const absent1 = now - m.players[1].seen >= grace;
      if (absent0 || absent1) {
        this.end(m, absent0 && absent1 ? 'draw' : absent0 ? 1 : 0, 'disconnect');
      } else if (m.start !== null) {
        const until = Math.floor((now - m.start) / (SIM_DT * 1000));
        // Picking consumes real time with the combat tick frozen. Count those
        // steps too, so the simulation never fast-forwards after a pause.
        for (let i = 0; i < 12 && m.steps < until && m.world.phase !== 'ended'; i++) {
          m.world.step(SIM_DT);
          m.steps++;
        }
        this.collect(m);
      }
      // Publish once immediately after simulation, even on catch-up ticks.
      const batch = {};
      for (const peer of m.players) peer.flushStream?.(batch);
    }
    return playing;
  }

  request(data) {
    const { op, token } = data ?? {};
    if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) fail(400, 'Invalid player session.');
    if (data.available !== undefined && data.available !== 'both' && !MODES.includes(data.available)) {
      fail(400, 'Invalid availability.');
    }
    const now = this.now();
    let p = this.players.get(token);
    if (openings.includes(op)) {
      if (!p) {
        if (!Array.isArray(data.deck) || !data.deck.every(id => typeof id === 'string' && Object.hasOwn(CARD_BY_ID, id))
            || !isValidDeck(data.deck) || !towers.includes(data.towerTroop)) fail(400, 'Choose a valid battle deck and tower troop.');
        if (this.players.size >= 512) fail(503, 'The arena is full. Try again shortly.');
        const mode = data.mode ?? 'normal';
        if (!MODES.includes(mode)) fail(400, 'Invalid battle mode.');
        const name = displayName(data.name ?? (op === 'lobby' ? '' : 'Player'));
        if (!name) fail(400, NAME_HELP);
        let other;
        if (op === 'join') {
          other = this.rooms.get(String(data.code).trim().toUpperCase());
          if (!other || now - other.seen >= grace) fail(404, 'Room unavailable. Check the code or ask for a new one.');
        }
        p = { token, name, mode, deck: data.deck, towerTroop: data.towerTroop, seen: now,
          localElixir: data.localElixir === true, timedEffects: data.timedEffects === true };
        this.players.set(token, p);
        if (op === 'lobby') {
          p.id = randomUUID();
          p.available = 'both';
          this.lobby.set(p.id, p);
        } else if (op === 'create') {
          do { p.code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(''); }
          while (this.rooms.has(p.code));
          this.rooms.set(p.code, p);
        } else if (op === 'find') {
          other = [...this.queue].find(peer => peer.mode === mode && now - peer.seen < grace);
          if (!other) this.queue.add(p);
        }
        if (other) this.pair(other, p);
      }
    } else if (!p) {
      if (op === 'leave') return { status: 'left' };
      fail(410, 'Your session expired. Open Multiplayer to play again.');
    }
    p.seen = now;
    // Prove liveness without advancing the stream's delta baseline.
    if (op === 'heartbeat' && p.match) return { status: 'ack' };
    if (op === 'leave') {
      if (p.match) this.end(p.match, 1 - p.team, 'surrender');
      else { this.removeWaiting(p); this.players.delete(token); }
      return { status: 'left' };
    }
    if (!openings.includes(op) && op !== 'sync') fail(400, 'Unknown arena request.');
    if (!p.match && p.id) {
      const listing = this.browse(p, data, now);
      if (listing) return listing;
    }
    const m = p.match;
    if (!m) return { status: 'waiting', code: p.code ?? null };
    if (op === 'sync' && data.ready === true) {
      p.ready = true;
      if (m.start === null && m.players.every(peer => peer.ready)) m.start = now + 900;
    }
    const command = data.command;
    if (command && Number.isSafeInteger(command.seq) && command.seq === p.seq + 1) {
      p.seq = command.seq;
      p.accepted = false;
      const w = m.world;
      if (command.type === 'surrender') { this.end(m, 1 - p.team, 'surrender'); p.accepted = true; }
      else if (m.start !== null && now >= m.start && w.phase !== 'ended') {
        if (command.type === 'card' && Number.isInteger(command.index) && Number.isFinite(command.x) &&
            Number.isFinite(command.z) && command.card === w.players[p.team].hand[command.index]) {
          // The playing device already checked and spent the card's elixir.
          p.accepted = w.playCard(p.team, command.index, command.x, command.z, {
            checkElixir: !p.localElixir, boosted: p.localElixir && typeof command.boosted === 'boolean' ? command.boosted : undefined,
          });
        } else if (command.type === 'ability') p.accepted = w.activateAbility(p.team, command.id);
        else if (command.type === 'upgrade') p.accepted = pickUpgrade(w, p.team, command.round, command.id);
      }
      this.collect(m);
      // Send moves on the existing streams as soon as they are validated.
      // Retransmitted commands never reach this block.
      const recipients = p.accepted ? m.players : [p];
      const batch = {};
      for (const peer of recipients) peer.flushStream?.(batch);
    }
    if (data.ackOnly === true && command) return { status: 'ack', seq: p.seq, accepted: p.accepted };
    return this.update(p, data);
  }

  update(p, data, batch) {
    const m = p.match;
    const cursor = Number.isSafeInteger(data.cursor) ? data.cursor : 0;
    const live = m.start !== null && this.now() >= m.start;
    const events = cursor === m.cursor ? [] : m.batches.filter(b => b.cursor > cursor).flatMap(b => b.events);
    if (data.v === 1) {
      const previous = p.baseline;
      const serial = (previous?.serial ?? 0) + 1;
      const { wire, baseline } = encodeUpdate(m.world, p.team,
        { live, seq: p.seq, accepted: p.accepted, cursor: m.cursor, events,
          localElixir: p.localElixir, timedEffects: p.timedEffects }, serial,
        previous?.serial === data.base ? previous : null, batch);
      p.baseline = baseline;
      return { status: 'match', wire };
    }
    return { status: 'match', team: p.team, live,
      seq: p.seq, accepted: p.accepted, cursor: m.cursor,
      events,
      frame: snapshot(m.world, p.team) };
  }
}

function acceptsGzip(req) {
  const offer = req.headers['accept-encoding']?.split(',').map(part => part.trim())
    .find(part => /^gzip(?:\s*;|$)/i.test(part));
  return offer && !/;\s*q\s*=\s*0(?:\.0*)?\s*$/i.test(offer);
}

// New clients renew in place. Legacy clients still reconnect.
function watch(req, res, service, data) {
  const first = service.request({ ...data, op: 'sync', command: null, ready: true, v: 1 });
  if (!first.wire) fail(409, 'Waiting for an opponent.');
  const p = service.players.get(data.token);
  const match = p.match;
  p.closeStream?.();
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  if (data.persistent) {
    res.setHeader('X-Match-Heartbeat', '1');
    res.setHeader('Access-Control-Expose-Headers', 'X-Match-Heartbeat');
  }
  res.socket?.setNoDelay(true);
  let output = res;
  if (acceptsGzip(req)) {
    res.setHeader('Content-Encoding', 'gzip');
    // Small, frequent patches need much less history than a file transfer.
    output = createGzip({ level: 1, windowBits: 13, memLevel: 5, flush: constants.Z_SYNC_FLUSH });
    output.on('error', () => res.destroy());
    output.pipe(res);
  }
  res.flushHeaders();
  let cursor, base, tick, seq, lastWrite, quiet, phase, live;
  const world = match.world;
  const isQuiet = () => !world.choosing && !world.projectiles.length && !world.pending.length &&
    !world.zones.length && !world.rollers.length && world.entities.every(e => e.kind === 'tower');
  const send = wire => {
    cursor = match.cursor;
    base = wire[1];
    tick = match.world.tick;
    seq = p.seq;
    lastWrite = service.now();
    quiet = isQuiet();
    phase = world.phase;
    live = match.start !== null && service.now() >= match.start;
    output.write(JSON.stringify(wire) + '\n');
  };
  const flush = batch => {
    if (output.writableNeedDrain || res.writableNeedDrain) return;
    // Between pushes the client advances elixir locally. Send a clock
    // correction at least five times per second, immediately on any action.
    if (world.phase !== 'ended' && phase === world.phase && cursor === match.cursor && seq === p.seq &&
        live === (match.start !== null && service.now() >= match.start) &&
        service.now() - lastWrite < 200 && (tick === world.tick || (quiet && isQuiet()))) return;
    send(service.update(p, { cursor, base, v: 1 }, batch).wire);
    if (match.world.phase === 'ended') close();
  };
  const renewal = setTimeout(() => close(), data.persistent ? 300_000 : 20_000);
  const cleanup = () => {
    res.off('drain', flush);
    if (output !== res) output.off('drain', flush);
    clearTimeout(renewal);
    if (p.closeStream === close) { p.closeStream = null; p.flushStream = null; }
  };
  const close = () => { cleanup(); output.end(); };
  p.closeStream = close;
  p.flushStream = flush;
  res.on('drain', flush);
  if (output !== res) output.on('drain', flush);
  res.on('close', () => { cleanup(); if (output !== res) output.destroy(); });
  send(first.wire);
  if (match.world.phase === 'ended') close();
}

export async function serveMatch(req, res, service, pagesOrigin = process.env.PAGES_ORIGIN) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin, Accept-Encoding');
    if (origin && origin === pagesOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Max-Age', '600');
        res.writeHead(204).end();
        return;
      }
    } else if (req.headers['sec-fetch-site'] === 'cross-site' ||
               (origin && !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin))) {
      fail(403, 'This game website is not connected to the multiplayer server.');
    }
    if (req.method !== 'POST') fail(405, 'Use POST.');
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Expected JSON.');
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 4096) fail(413, 'Request too large.');
    }
    let data;
    try { data = JSON.parse(body); } catch { fail(400, 'Invalid request.'); }
    if (data?.op === 'watch' && data.v === 1) return watch(req, res, service, data);
    const packet = JSON.stringify(service.request(data));
    // Busy arenas send many repeated entity fields. Use fast compression for
    // substantial snapshots while keeping lobby replies and moves inexpensive.
    if (packet.length >= 384 && acceptsGzip(req)) {
      const body = await gzipAsync(packet, { level: 1 });
      res.setHeader('Content-Encoding', 'gzip');
      res.end(body);
    } else {
      res.end(packet);
    }
  } catch (err) {
    if (!err.status) console.error(err);
    res.statusCode = err.status || 500;
    res.end(JSON.stringify({ error: err.status ? err.message : 'The arena is temporarily unavailable.' }));
  }
}
