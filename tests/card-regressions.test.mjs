import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT, teamSign, inRift } from '../js/config.js';
import { CARD_BY_ID } from '../js/data/cards.js';
import { World } from '../js/sim/world.js';
import { OnlineWorld, snapshot } from '../js/game/online-world.js';
import { encodeUpdate, decodeUpdate } from '../js/game/match-codec.js';

function arena(mode = 'normal') {
  const w = new World({ mode, botTeams: [0, 1] });
  for (const tower of w.entities) tower.stunned = 999;
  return w;
}

function run(w, seconds) {
  const end = w.tick + Math.round(seconds / SIM_DT);
  // Allow a Chaos choice pause, but fail if the simulation stops advancing.
  for (let i = 0; w.tick < end && i < end + 300; i++) w.step();
  assert.equal(w.tick, end);
  return w.drainEvents();
}

function deploy(w, id, tier, z = 6) {
  const p = w.players[0], card = CARD_BY_ID[id];
  p.aether = 10;
  p.hand[0] = id;
  if (card.cycles) {
    p.deck = [id, ...p.deck.slice(1)];
    p.cycles[id] = card.cycles;
  }
  if (tier) p.chaos.upgrades[id] = tier;
  assert.ok(w.playCard(0, 0, 5, z));
  return w.entities.find(e => e.type === id);
}

function client(w) {
  const view = new OnlineWorld();
  let server, local, serial = 0;
  function sync(pending = [], seq = 0) {
    const meta = { localElixir: true, live: true, seq, cursor: 0, events: [] };
    const encoded = encodeUpdate(w, 0, meta, ++serial, server);
    const decoded = decodeUpdate(JSON.parse(JSON.stringify(encoded.wire)), local);
    server = encoded.baseline;
    local = decoded.baseline;
    view.apply(decoded.packet.frame);
    view.syncElixir(decoded.packet, pending, false);
    view.updateMovement(SIM_DT);
  }
  sync();
  return { view, sync };
}

test('Hero Wizard lands on solid ground even when frozen over the river', () => {
  const w = arena(), wizard = w.addEntity('wizard-hero', 0, 0, 6);
  const original = wizard.def;
  assert.ok(w.activateAbility(0, wizard.id));
  w._updatePending(wizard.def.ability.cast);
  wizard.frozen = 5;
  wizard.z = .2;
  assert.ok(inRift(wizard.x, wizard.z));
  run(w, 3.5 - SIM_DT);
  assert.ok(wizard.flying && wizard.y > 0);
  w.step();
  assert.equal(wizard.def, original);
  assert.equal(wizard.flying, false);
  assert.equal(wizard.y, 0);
  assert.ok(!inRift(wizard.x, wizard.z));
});

test('Cannon Cart blocks placements on the transformation tick, delta and reconnect', () => {
  const w = arena(), cart = w.addEntity('cannon-cart', 0, 4, 5);
  w.players[0].hand[0] = 'warden';
  const tile = world => {
    const m = world.canPlay(0, 0, 4, 5);
    assert.ok(m.ok);
    return [m.x, m.z];
  };
  const { view, sync } = client(w);
  assert.deepEqual(tile(view), [4, 5]);
  cart.hp = cart.maxHp / 2;
  cart.frozen = 1;
  w.step();
  sync();
  assert.equal(view.getEntity(cart.id).kind, 'unit');
  cart.frozen = 0;
  w.step();
  sync();
  assert.notDeepEqual(tile(w), [4, 5]);
  const legacy = new OnlineWorld();
  legacy.apply(snapshot(w, 0));
  for (const v of [view, client(w).view, legacy]) {
    const copy = v.getEntity(cart.id);
    assert.equal(copy.kind, 'building');
    assert.equal(copy.def.speed, 0);
    assert.deepEqual(tile(v), tile(w));
  }
});

for (const team of [0, 1]) {
  test('Little Prince team ' + team + ' places the Guardian and burst toward the enemy', () => {
    const w = arena(), sign = teamSign(team);
    const prince = w.addEntity('little-prince', team, 4, 7 * sign);
    const ahead = w.addEntity('warden', 1 - team, 4, 4 * sign);
    const behind = w.addEntity('warden', 1 - team, 4, 10 * sign);
    assert.ok(w.activateAbility(team, prince.id));
    w._updatePending(prince.def.ability.cast);
    assert.equal(w.entities.find(e => e.type === 'ability-guardian').z, 6 * sign);
    assert.equal(ahead.maxHp - ahead.hp, 320);
    assert.equal(behind.hp, behind.maxHp);
  });
}

for (const flying of [true, false]) {
  test('Mirror keeps the ' + (flying ? 'flying' : 'ground') + ' Empress through prediction and resync', () => {
    const w = arena(), p = w.players[0];
    p.hand[0] = 'spirit-empress';
    p.hand[1] = 'mirror';
    p.aether = flying ? 10 : 5;
    const { view, sync } = client(w);
    const move = view.canPlay(0, 0, 4, 5);
    const pending = { handIndex: 0, card: move.card, cost: move.cost };
    const expected = [flying ? 7 : 4, flying ? 'spirit-empress' : 'spirit-empress-ground'];
    function check(world) {
      const m = world.canPlay(0, 1, -4, 5);
      assert.deepEqual([m.cost, m.deployment.unit], expected);
    }
    view.spend(0, pending);
    check(view);
    sync([pending]);
    check(view);
    assert.ok(w.playCard(0, 0, 4, 5));
    assert.equal(w.canPlay(0, 1, -4, 5).reason, 'aether');
    p.aether = 10;
    sync([], 1);
    for (const world of [w, view, client(w).view]) check(world);
    assert.ok(w.playCard(0, 1, -4, 5));
    assert.equal(w.entities.at(-1).type, expected[1]);
    assert.equal(p.aether, 10 - expected[0]);
  });
}

for (const tier of [null, 'rare', 'legendary']) {
  test('Evo Musketeer uses exactly three sniper shots at 12 tiles, ' + (tier || 'normal'), () => {
    const w = arena(tier ? 'chaos' : 'normal');
    const shooter = deploy(w, 'musketeer-evolution', tier);
    const target = w.addEntity('colossus', 1, shooter.x, shooter.z - 12);
    target.frozen = 999;
    const hits = seconds => run(w, seconds).filter(e => e.type === 'damage' &&
      e.id === target.id && e.source === shooter.type).map(e => e.amount);
    assert.deepEqual(hits(5.3), [391, 391, 391]);
    assert.equal(shooter.attacks, 3);
    assert.equal(shooter.state, 'move');
    target.z = shooter.z - 4;
    assert.equal(hits(1.7)[0], 217);
  });
}

for (const tier of [null, 'rare', 'legendary']) {
  test('Bomber lob targeting against air, ' + (tier || 'unmodified'), () => {
    const w = arena('chaos');
    deploy(w, 'slingtoad', tier);
    const air = w.addEntity('minion', 1, 5, 4);
    air.frozen = 999;
    const events = run(w, 3.6);
    assert.equal(events.some(e => e.type === 'damage' && e.id === air.id && e.source === 'slingtoad'), !!tier);
  });
}

test('Legendary Rune Giant combines periodic healing and attack healing', () => {
  const w = arena('chaos');
  const giant = deploy(w, 'rune-giant', 'legendary');
  const ally = w.addEntity('warden', 0, 4, 6);
  ally.hp -= 500;
  const before = ally.hp;
  run(w, 3.2);
  assert.equal(ally.hp - before, 110);
  w._landBlow(giant, w.towers[1].left, 1, false);
  assert.equal(ally.hp - before, 240);
});

for (const tier of [null, 'epic', 'legendary']) {
  test('Evo Mortar summons independently per effect, ' + (tier || 'unmodified'), () => {
    const w = arena('chaos');
    const mortar = deploy(w, 'mortar-evolution', tier, 3);
    const target = w.towers[1].left;
    w.drainEvents();
    const shot = () => {
      w._landBlow(mortar, target, 1, false);
      return w.drainEvents().filter(e => e.type === 'spawn').map(e => e.entType).sort();
    };
    assert.deepEqual(shot(), tier ? ['bat', 'goblin'] : ['goblin']);
    assert.deepEqual(shot(), ['goblin']);
    run(w, 1);
    assert.deepEqual(shot(), tier ? ['bat', 'goblin'] : ['goblin']);
  });
}
