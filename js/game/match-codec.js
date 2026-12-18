import { SIM_DT, MATCH, elixirGain } from '../config.js';

// Shared with the original full-snapshot format.
export const entityFields = ('id type team slot cardId x y z facing hp maxHp shield maxShield active flying state stateTime '
  + 'deployTime deployLeft attackT targetId frozen stunned slowT hasteT lifeLeft lifeMax speedNow charged rampT beam hop championState').split(' ');
const x = entityFields.indexOf('x'), facing = entityFields.indexOf('facing');
const stateTime = entityFields.indexOf('stateTime');
const poseScale = 512;
const visualTimers = new Set(['attackT', 'deployLeft', 'lifeLeft', 'speedNow', 'rampT', 'hop'].map(k => entityFields.indexOf(k)));

// Combat payloads, projectile hit lists and spell definitions stay on the server.
const effectFields = {
  projectiles: 'id kind team x y z px py pz alive'.split(' '),
  rollers: 'id x z px pz halfWidth traveled dirZ cardId'.split(' '),
  zones: 'kind team x z radius duration timeLeft cardId'.split(' '),
  pending: 'kind team x z radius duration delay timeLeft fromX fromZ targetId cardId'.split(' '),
};

function effects(world, key, timedEffects) {
  return world[key].map(effect => {
    const view = {};
    for (const name of effectFields[key]) {
      const v = effect[name];
      if (v === undefined) continue;
      // A deadline stays constant across ticks, so the delta encoder can
      // omit the entire flight or zone until it changes or expires.
      if (name === 'timeLeft' && timedEffects) view.endMs = Math.round((world.tick * SIM_DT + v) * 1000);
      else view[name] = typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
    }
    if (effect.blast) view.blast = { delay: effect.blast.delay };
    if (effect.spell?.evolution) view.spell = { evolution: effect.spell.evolution };
    return view;
  });
}

function decodeTimers(effects, tick) {
  if (effects[0]?.endMs === undefined) return effects;
  // Keep the deadline in the shared baseline, never a frame's countdown.
  return effects.map(({ endMs, ...effect }) => ({ ...effect, timeLeft: endMs / 1000 - tick * SIM_DT }));
}

// Impact, spawn and trail coordinates are display-only. Keep damage, health,
// command IDs and results at their original precision.
function eventView(event) {
  const copy = { ...event };
  for (const key of ['x', 'y', 'z', 'cx', 'cz', 'fromX', 'fromZ', 'toX', 'toZ']) {
    if (typeof copy[key] === 'number') copy[key] = Math.round(copy[key] * 1000) / 1000;
  }
  if (copy.points) copy.points = copy.points.map(eventView);
  return copy;
}

function encodeEntity(e, tick) {
  return entityFields.map((key, i) => {
    const value = e[key] ?? null;
    if (i >= x && i <= facing) return Math.round(value * poseScale);
    // The start tick stays constant while a troop walks or a tower idles.
    if (i === stateTime) return tick - Math.round(value / SIM_DT);
    if (visualTimers.has(i)) return Math.round(value * 1000);
    return value;
  });
}

function decodeEntity(row, tick) {
  const result = row.slice();
  for (let i = x; i <= facing; i++) result[i] /= poseScale;
  result[stateTime] = (tick - row[stateTime]) * SIM_DT;
  for (const i of visualTimers) result[i] /= 1000;
  return result;
}

function balanceAt([value, startTick], tick, phase) {
  return Math.min(MATCH.AETHER_MAX, value + elixirGain((tick - startTick) * SIM_DT, phase));
}

// Public entity positions are identical for both players on a tick.
// Only reuse the patch if both peers also share the same previous rows.
function entityDelta(world, previous, batch) {
  if (batch?.rows && batch.previous === previous) return batch;
  const tick = world.tick;
  const rows = batch?.rows ?? new Map();
  const changes = [];
  for (const e of world.entities) {
    const row = rows.get(e.id) ?? encodeEntity(e, tick);
    if (!batch?.rows) rows.set(e.id, row);
    const old = previous?.get(e.id);
    if (!old) {
      // Omit the optional last field on ordinary spawns. Its delta uses mask bit 31.
      changes.push([e.id, 0, ...row.slice(1, e.championState ? undefined : -1)]);
      continue;
    }
    let mask = 0;
    const values = [];
    for (let i = 1; i < row.length; i++) {
      if (old[i] === row[i]) continue;
      mask |= 1 << (i - 1);
      values.push(i >= x && i <= facing ? row[i] - old[i] : row[i]);
    }
    if (mask) changes.push([e.id, mask, ...values]);
  }
  if (previous) for (const id of previous.keys()) if (!rows.has(id)) changes.push(-id);
  if (batch) Object.assign(batch, { previous, rows, changes });
  return { rows, changes };
}

// A batch exists only for one synchronous broadcast. Never share a player's
// private hand, ability state, elixir checkpoint or sequence number.
export function encodeUpdate(world, team, meta, serial, before, batch) {
  const tick = world.tick;
  const { rows, changes } = entityDelta(world, before?.rows, batch);
  const p = world.players[team];
  // Clients that refill locally only need a balance checkpoint after a spend,
  // a bonus, a phase change, or a fresh connection.
  let balance = p.aether;
  if (meta.localElixir) {
    const last = before?.elixir;
    const predictable = last && before.signatures[2] === meta.seq && before.signatures[5] === world.phase &&
      Math.abs(p.aether - balanceAt(last, tick, world.phase)) < 1e-8;
    balance = predictable ? last : [p.aether, tick];
  }
  const reuseEffects = batch?.effects && batch.timed === meta.timedEffects;
  const publicEffects = reuseEffects ? batch.effects :
    Object.keys(effectFields).map(key => effects(world, key, meta.timedEffects));
  const parts = [team, meta.live, meta.seq, meta.accepted ?? false, meta.cursor,
    world.phase, world.winner, world.endReason, tick + Math.round(world.timeLeft / SIM_DT),
    p.deck, [p.hand, p.next, p.queue, p.lastCard, p.cycles, p.lastCardCost], balance, world.players.map(v => v.stars),
    world.stats, world.abilities(team), ...publicEffects,
    world.mode, world.names ?? null, p.chaos ?? null];
  // Mutable world objects must never become the baseline by reference.
  const signatures = parts.map((v, i) => {
    // Stars, match stats and effects are shared. Abilities at index 14 are private.
    if (batch?.signatures && (i === 12 || i === 13 || (reuseEffects && i >= 15 && i <= 18))) {
      return batch.signatures[i];
    }
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
  });
  if (batch) {
    batch.effects = publicEffects;
    batch.timed = meta.timedEffects;
    batch.signatures = signatures;
  }
  let mask = 0;
  const values = [];
  for (let i = 0; i < parts.length; i++) {
    if (before && signatures[i] === before.signatures[i]) continue;
    mask |= 1 << i;
    values.push(parts[i]);
  }
  const wire = [before?.serial ?? 0, serial, tick, changes, mask, ...values];
  if (meta.events.length) wire.push(meta.events.map(eventView));
  return { wire, baseline: { serial, rows, signatures, elixir: meta.localElixir ? balance : null } };
}

export function decodeUpdate(wire, before) {
  const [base, serial, tick, changes, mask] = wire;
  if (base && base !== before?.serial) throw new Error('Missing arena update.');
  const rows = base ? new Map(before.rows) : new Map();
  for (const patch of changes) {
    if (typeof patch === 'number') { rows.delete(-patch); continue; }
    const [id, fields] = patch;
    if (!fields) {
      const row = [id, ...patch.slice(2)];
      if (row.length < entityFields.length) row.push(null);
      rows.set(id, row);
      continue;
    }
    const row = rows.get(id).slice();
    let at = 2;
    for (let i = 1; i < row.length; i++) {
      if (fields & (1 << (i - 1))) {
        const v = patch[at++];
        row[i] = i >= x && i <= facing ? row[i] + v : v;
      }
    }
    rows.set(id, row);
  }
  const parts = base ? before.parts.slice() : [];
  let at = 5;
  for (let bits = mask, i = 0; bits; bits >>>= 1, i++) {
    if (bits & 1) parts[i] = wire[at++];
  }
  const [team, live, seq, accepted, cursor, phase, winner, endReason, endTick, deck,
    [hand, next, queue, lastCard, cycles, lastCardCost = null], balance, stars, stats, abilities, projectiles, rollers, zones, pending,
    mode = 'normal', names, chaos] = parts;
  const checkpoint = Array.isArray(balance);
  const aether = checkpoint ? balanceAt(balance, tick, phase) : balance;
  const players = stars.map(s => ({ stars: s }));
  Object.assign(players[team], { team, deck, hand, next, queue, lastCard, lastCardCost, cycles, aether });
  if (chaos) players[team].chaos = chaos;
  const frame = { mode, names, tick, time: tick * SIM_DT, timeLeft: (endTick - tick) * SIM_DT, phase, winner, endReason,
    ...(checkpoint && { elixirCheckpoint: balance }),
    entities: Array.from(rows.values(), row => decodeEntity(row, tick)), players, stats, abilities,
    projectiles, rollers, zones: decodeTimers(zones, tick), pending: decodeTimers(pending, tick) };
  return { packet: { status: 'match', team, live, seq, accepted, cursor, events: wire[at] ?? [], frame },
    baseline: { serial, rows, parts } };
}
