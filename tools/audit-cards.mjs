// Standalone, offline coverage sweep. Run with node tools/audit-cards.mjs.
// Each scenario gets its own match. Force the opening hand, balance and evolution
// counter so even expensive and late-cycle forms are guaranteed to get played.
import assert from 'node:assert/strict';
import { SIM_DT, teamSign } from '../js/config.js';
import { CARDS, CARD_BY_ID, TOWER_CARDS, OPPONENTS, UNITS, isValidDeck, normalizeDeck, specialKind } from '../js/data/cards.js';
import { TIERS } from '../js/data/modifiers.js';
import { World } from '../js/sim/world.js';
import { pickUpgrade } from '../js/sim/chaos.js';
import { DIFFICULTIES } from '../js/ai/profiles.js';
import { createRival } from '../js/ai/neural-rival.js';
import { describeMove } from '../js/ai/live-learning.js';
import { MODES } from '../js/game/profile.js';
import { OnlineWorld } from '../js/game/online-world.js';
import { decodeUpdate } from '../js/game/match-codec.js';
import { MatchService } from './multiplayer.mjs';

const tiers = [null, ...TIERS, 'legendary'];
const teams = [0, 1];
const tower = i => TOWER_CARDS[i % TOWER_CARDS.length].id;

function deckFor(card) {
  const ids = ['skeletons', 'goblins', 'scouts', 'warden', 'comet', 'sentry', 'ramhorn', 'jolt'];
  const deck = ids.filter(id => CARD_BY_ID[id].family !== card.family).slice(0, 7);
  const slot = card.id === 'archer-queen-evolution' ? 2 :
    ({ regular: 3, hero: 1, evolution: 0 })[specialKind(card)];
  deck.splice(slot, 0, card.id);
  const normalized = normalizeDeck(deck);
  assert.ok(isValidDeck(normalized) && normalized[slot] === card.id);
  return normalized;
}

function prepare(w, team, card, ground) {
  const p = w.players[team];
  assert.ok(p.deck.includes(card.id));
  const rest = p.deck.filter(id => id !== card.id);
  p.hand = [card.id, ...rest.slice(0, 3)];
  p.next = rest[3];
  p.queue = rest.slice(4);
  p.aether = ground ? 4 : 10;
  if (card.cycles) p.cycles[card.id] = card.cycles;
  if (card.family === 'mirror') p.lastCard = 'comet';
}

function supportSpell(w, team, card) {
  if (card.type !== 'spell') return;
  const sign = teamSign(team);
  if (card.family === 'clone') w.addEntity('warden', team, 5 * sign, 6 * sign);
  else w.addEntity('colossus', 1 - team, 5 * sign, 5 * sign).stunned = 5;
}

// Replace one first-round offer for coverage. A free extra upgrade would
// incorrectly shrink the pool of eligible cards in later rounds.
function offer(w, team, card, tier) {
  const c = w.players[team].chaos;
  assert.equal(c.round, 1);
  c.options[0] = card.id + ':' + tier;
  return c.options[0];
}

function placement(w, team, card, ground) {
  const sign = teamSign(team);
  const m = w.canPlay(team, 0, 5 * sign, 6 * sign);
  assert.ok(m.ok, m.reason);
  assert.equal(m.deployment.id, card.family === 'mirror' ? 'comet' : card.id);
  if (card.dualForm) assert.equal(m.deployment.unit, ground ? card.dualForm.ground : card.unit);
  assert.ok(describeMove(w, team, 0, m).every(Number.isFinite), 'invalid learning input');
  return m;
}

function checkPlay(w, team, card, move, ground) {
  const p = w.players[team];
  assert.equal(w.stats[team].cardsPlayed, 1);
  assert.equal(p.aether, (ground ? 4 : 10) - move.cost);
  assert.equal(w.stats[team].aetherSpent, move.cost);
  assert.equal(p.queue.at(-1), card.id);
  assert.equal(new Set([...p.hand, p.next, ...p.queue]).size, 8);
  if (card.cycles) assert.equal(p.cycles[card.id], 0);
  const d = move.deployment;
  if (d.spell) {
    assert.ok(w.pending.some(v => v.team === team && v.cardId === d.id && v.kind === d.spell.kind));
  } else if (!w.pending.some(v => v.team === team && v.cardId === d.id && v.kind === 'tunnel')) {
    const bodies = w.entities.filter(e => e.team === team && e.cardId === d.id);
    assert.equal(bodies.length, d.count + (d.groups || []).reduce((sum, g) => sum + g.count, 0));
    assert.equal(bodies[0].type, d.unit);
  }
}

function checkState(w) {
  for (const p of w.players) assert.ok(p.aether >= -1e-8 && p.aether <= 10, 'elixir out of range');
  for (const e of w.entities) {
    assert.ok(Number.isFinite(e.hp + e.maxHp + e.shield + e.x + e.y + e.z + e.facing + e.speedNow), e.type);
    assert.ok(e.hp > 0 && e.hp <= e.maxHp && e.shield >= 0, e.type + ' health');
  }
  for (const part of [w.projectiles, w.pending, w.zones, w.rollers]) {
    for (const e of part) {
      if (e.kind === 'championCast') assert.ok(Number.isFinite(e.targetId + e.timeLeft));
      else assert.ok(Number.isFinite(e.x + e.z + (e.timeLeft ?? 0)), e.kind);
    }
  }
}

function solo(card, i, mode, difficulty, tier, ground) {
  const seed = 1703 + i * 100 + DIFFICULTIES.indexOf(difficulty);
  const w = new World({ mode, seed, decks: [deckFor(card), OPPONENTS[seed % OPPONENTS.length].deck],
    towerTroops: [tower(i), 'tower-princess'], botTeams: [0, 1] });
  const bots = teams.map(team => createRival(w, team, { difficulty: team ? difficulty : 'hard', seed: seed + team + 1 }));
  if (tier) {
    for (let t = 0; t < 4 / SIM_DT; t++) w.step();
    assert.ok(pickUpgrade(w, 0, 1, offer(w, 0, card, tier)));
    assert.ok(pickUpgrade(w, 1, 1, w.players[1].chaos.options[0]));
  }
  prepare(w, 0, card, ground);
  supportSpell(w, 0, card);
  const move = placement(w, 0, card, ground);
  assert.ok(w.playCard(0, 0, move.x, move.z));
  checkPlay(w, 0, card, move, ground);
  let used = false;
  for (let step = 0; step < 300 / SIM_DT && w.phase !== 'ended'; step++) {
    if (!w.choosing) {
      if (card.ability && !used) {
        const skill = w.abilities(0).find(a => a.cardId === card.id && a.ready);
        if (skill) {
          assert.ok(w.activateAbility(0, skill.id));
          assert.ok(!w.activateAbility(0, skill.id));
          used = true;
        }
      }
      bots[1].update(SIM_DT);
      if (step > 3 / SIM_DT) bots[0].update(SIM_DT);
    }
    w.step();
    if (step % 15 === 0) checkState(w);
    w.drainEvents();
  }
  checkState(w);
  assert.ok(!bots.some(bot => bot.warned), 'bot error');
  assert.equal(w.phase, 'ended');
  assert.ok([0, 1, 'draw'].includes(w.winner));
  if (card.ability) assert.ok(used, 'ability never activated');
}

let passed = 0, failed = 0;
function attempt(label, run) {
  try { run(); passed++; }
  catch (e) {
    failed++;
    console.error(label, e.message);
    if (failed < 4) console.error(e.stack);
  }
}

function runSolo() {
  for (const mode of MODES) {
    for (const [j, difficulty] of DIFFICULTIES.entries()) {
      const start = passed;
      for (const [i, card] of CARDS.entries()) {
        const tier = mode === 'chaos' ? tiers[j % tiers.length] : null;
        const ground = !!card.dualForm && j === tiers.length;
        attempt([mode, difficulty, card.id, tier], () => solo(card, i, mode, difficulty, tier, ground));
      }
      console.log('Solo', mode, difficulty, passed - start, '/', CARDS.length);
    }
  }
}

// Use the real match service with a local clock. Round-trip compact JSON and
// apply deltas to separate clients, including commands and a mid-game resync.
function online(card, i, mode, tier, ground) {
  let now = 1000;
  const service = new MatchService(() => now);
  const deck = deckFor(card);
  const clients = teams.map(team => ({
    token: String(team + 1).repeat(32), deck, towerTroop: tower(i + team),
    mode, localElixir: true, timedEffects: true,
  }));
  const host = service.request({ ...clients[0], op: 'create' });
  service.request({ ...clients[1], op: 'join', code: host.code });
  const match = [...service.matches][0], w = match.world;
  // Stable draws for replay. The two starting hands are arranged below.
  w.seed = 9001 + i;
  assert.equal(w.mode, mode);
  const views = teams.map(() => new OnlineWorld());
  const bases = [], cursors = [0, 0], seq = [0, 0];
  function sync(team, action) {
    const command = action && { ...action, seq: ++seq[team] };
    const { wire } = service.request({
      op: 'sync', token: clients[team].token, ready: true, v: 1,
      command, cursor: cursors[team], base: bases[team]?.serial,
    });
    const { packet, baseline } = decodeUpdate(JSON.parse(JSON.stringify(wire)), bases[team]);
    bases[team] = baseline;
    cursors[team] = packet.cursor;
    if (action) assert.ok(packet.accepted, action.type);
    const view = views[team];
    view.apply(packet.frame, 1, action && packet);
    view.syncElixir(packet, [], false);
    if (!view.choosing) view.updateMovement(SIM_DT);
    assert.equal(view.choosing, w.choosing);
    assert.equal(view.tick, w.tick);
    assert.equal(view.mode, mode);
    assert.equal(view.phase, w.phase);
    assert.equal(view.winner, w.winner);
    assert.equal(view.endReason, w.endReason);
    for (const side of teams) assert.equal(view.players[side].stars, w.players[side].stars);
    assert.equal(view.entities.length, w.entities.length);
    assert.equal(view.towers[team].right.type, clients[team].towerTroop);
    const p = view.players[team], source = w.players[team];
    assert.deepEqual(p.hand, source.hand);
    assert.equal(p.lastCard, source.lastCard);
    assert.equal(p.lastCardCost, source.lastCardCost);
    assert.deepEqual(p.cycles, source.cycles);
    assert.deepEqual(p.chaos, source.chaos);
    assert.ok(Math.abs(p.aether - source.aether) < 1e-7);
    for (const e of w.entities) {
      const copy = view.getEntity(e.id);
      assert.equal(copy.type, e.type);
      assert.equal(copy.kind, e.kind);
      assert.equal(copy.team, e.team);
      assert.equal(copy.hp, e.hp);
      assert.equal(copy.shield, e.shield);
      assert.equal(copy.state, e.state);
      assert.ok(Math.abs(copy.x - e.x) <= .001 && Math.abs(copy.z - e.z) <= .001);
    }
    for (const key of ['pending', 'projectiles', 'rollers', 'zones']) {
      assert.equal(view[key].length, w[key].length, key);
    }
  }
  for (const team of teams) sync(team);
  now = match.start;
  if (tier) {
    for (let t = 1; t <= 10; t++) {
      now = match.start + t * 400 + .01;
      service.maintain();
    }
    for (const team of teams) {
      const id = offer(w, team, card, tier);
      sync(team);
      sync(team, { type: 'upgrade', round: 1, id });
    }
  }
  const start = now;
  for (const team of teams) {
    prepare(w, team, card, ground);
    supportSpell(w, team, card);
  }
  for (const team of teams) {
    sync(team);
    const view = views[team];
    const m = placement(view, team, card, ground);
    view.previewFlight(seq[team] + 1, team, m);
    view.spend(team, { card, cost: m.cost, handIndex: 0 });
    sync(team, { type: 'card', card: card.id, index: 0, x: m.x, z: m.z,
      ...(card.dualForm && { boosted: !ground }) });
    checkPlay(w, team, card, m, ground);
  }
  const used = new Set();
  for (let step = 3; step <= 12 / SIM_DT; step += 3) {
    now = start + step * SIM_DT * 1000 + .01;
    service.maintain();
    checkState(w);
    if (step === 150) bases[1] = undefined;
    for (const team of teams) {
      sync(team);
      const view = views[team];
      if (view.choosing) {
        const c = view.players[team].chaos;
        assert.equal(view.canPlay(team, 0, 5, 5).reason, 'choosing');
        sync(team, { type: 'upgrade', round: c.round, id: c.options[team] });
      } else if (card.ability && !used.has(team)) {
        const ability = view.abilities(team).find(a => a.cardId === card.id && a.ready);
        if (ability) {
          sync(team, { type: 'ability', id: ability.id });
          used.add(team);
        }
      }
    }
  }
  if (card.ability) assert.equal(used.size, 2, 'both players should activate');
  assert.equal(w.tick, (tier ? 16 : 12) / SIM_DT);
  if (mode === 'chaos') assert.equal(w.players[0].chaos.round, 1);

  // Keep the two clients playing until a natural result, with snapshots every
  // 400 ms after the opening. Re-evaluate the hand on each side independently.
  for (let turn = 1; turn <= 750 && w.phase !== 'ended'; turn++) {
    now += 400;
    service.maintain();
    checkState(w);
    for (const team of teams) {
      sync(team);
      const view = views[team], p = view.players[team];
      if (view.phase === 'ended') continue;
      if (view.choosing) {
        const { round, options } = p.chaos;
        sync(team, { type: 'upgrade', round, id: options[team] });
        continue;
      }
      if (turn % 5) continue;
      const ability = view.abilities(team).find(a => a.ready);
      if (ability) {
        sync(team, { type: 'ability', id: ability.id });
        continue;
      }
      for (let j = 0; j < p.hand.length; j++) {
        const index = (turn + j + team) % p.hand.length;
        const id = p.hand[index];
        const x = (turn % 3 ? 5 : -5) * teamSign(team);
        const z = (CARD_BY_ID[id].spell ? -8 : 3) * teamSign(team);
        const m = view.canPlay(team, index, x, z);
        if (!m.ok) continue;
        view.spend(team, { card: m.card, cost: m.cost, handIndex: index });
        sync(team, { type: 'card', card: id, index, x, z,
          ...(m.card.dualForm && { boosted: m.cost === m.card.dualForm.cost }) });
        break;
      }
    }
  }
  assert.equal(w.phase, 'ended');
  assert.ok(['stars', 'citadel', 'tiebreak', 'suddenDeath', 'draw'].includes(w.endReason));
}

function runOnline() {
  for (const mode of MODES) {
    for (const tier of mode === 'chaos' ? tiers : [null]) {
      const start = passed;
      for (const [i, card] of CARDS.entries()) {
        for (const ground of card.dualForm ? [false, true] : [false]) {
          attempt([mode, tier, card.id, ground], () => online(card, i, mode, tier, ground));
        }
      }
      console.log('Multiplayer', mode, tier ?? 'unmodified', passed - start, 'passed');
    }
  }
}

// Single stationary ground target. Values are total direct damage for the
// local level-11 rules, excluding attacks by summoned troops.
const damage = {
  comet: 688, shardstorm: 366, stasis: 148, jolt: 192, overclock: 179, blight: 736,
  maelstrom: 84, rockslide: 268, skyfork: 1057, 'giant-snowball': 179, 'royal-delivery': 384,
  earthquake: 243, rocket: 1484, 'barbarian-barrel': 215, 'goblin-curse': 210, vines: 306,
  void: 2088, mirror: 688, 'giant-snowball-evolution': 179, 'zap-evolution': 384,
  'barbarian-barrel-hero': 215, 'mirror-evolution': 688,
};

function role(card, team, mode, x) {
  const deck = deckFor(card), sign = teamSign(team);
  const w = new World({ mode, decks: [deck, deck], botTeams: teams });
  prepare(w, team, card, false);
  for (const e of w.entities) e.stunned = 999;
  if (card.type === 'troop') {
    assert.ok(w.playCard(team, 0, x, 12 * sign));
    for (let t = 0; t < 60 / SIM_DT; t++) {
      w.step();
      if (w.stats[team].towerDamage > 0 || w.drainEvents().some(e => e.type === 'attack' && e.team === team)) return;
    }
    assert.fail('No attack against undefended towers within 60 seconds');
  }
  const u = UNITS[card.unit], spell = card.spell;
  const targetZ = spell ? 6 : u.range <= 3 ? 4.5 : 1;
  const target = w.addEntity('colossus', card.id === 'clone' ? team : 1 - team, x, targetZ * sign);
  target.hp = target.maxHp = 100000;
  target.stunned = 999;
  w.drainEvents();
  assert.ok(w.playCard(team, 0, x, 6 * sign));
  const duration = spell ? 13 : u.lifetime + 12;
  for (let t = 0; t < duration / SIM_DT; t++) w.step();
  const events = w.drainEvents();
  const spawns = type => events.filter(e => e.type === 'spawn' && e.entType === type && e.team === team);
  const hits = events.filter(e => e.type === 'damage' && e.id === target.id &&
    e.source === (card.family === 'mirror' ? 'comet' : card.id));
  if (spell) {
    if (spell.unit) assert.equal(spawns(spell.unit).length, card.id === 'goblin-barrel-evolution' ? 6 : spell.count);
    if (card.id === 'clone') assert.equal(spawns('colossus').length, 1);
    if (card.id in damage) {
      // Hero Barbarian shares the barrel's source ID after it rolls.
      const direct = card.id === 'barbarian-barrel-hero' ? hits.slice(0, 1) : hits;
      assert.equal(direct.reduce((sum, hit) => sum + hit.amount, 0), damage[card.id]);
    } else assert.ok(spell.unit || card.id === 'clone', 'missing spell expectation');
  } else {
    const [building] = spawns(card.unit);
    assert.ok(building && events.some(e => e.type === 'death' && e.id === building.id));
    if (u.dmg > 0) assert.ok(hits.length, 'no damage');
    if (u.spawn) assert.ok(spawns(u.spawn.unit).length, 'missing spawn');
    if (u.deathSpawn) assert.ok(spawns(u.deathSpawn.unit).length, 'missing death spawn');
    if (u.generate) assert.ok(events.some(e => e.type === 'aether' && e.team === team));
  }
}

function runRoles() {
  for (const type of ['troop', 'spell', 'building']) {
    const start = passed;
    for (const card of CARDS.filter(c => c.type === type)) {
      for (const mode of MODES) for (const team of teams) {
        for (const x of type === 'troop' ? [-8, 0, 5, 8] : [type === 'spell' ? 0 : 5]) {
          attempt([mode, team, x, card.id], () => role(card, team, mode, x));
        }
      }
    }
    console.log(type, passed - start, 'passed');
  }
}

const suite = process.argv[2] ?? 'all';
assert.ok(['all', 'solo', 'online', 'roles'].includes(suite), 'Expected all, solo, online or roles');
if (suite === 'all' || suite === 'roles') runRoles();
if (suite === 'all' || suite === 'solo') runSolo();
if (suite === 'all' || suite === 'online') runOnline();
console.log({ passed, failed });
if (failed) process.exitCode = 1;
