import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT, teamSign } from '../js/config.js';
import { UNITS } from '../js/data/cards.js';
import { World } from '../js/sim/world.js';
import { Bot } from '../js/ai/bot.js';

function arena() {
  const w = new World();
  for (const tower of w.entities) tower.stunned = 999;
  return w;
}

function target(w, x, z, type = 'warden') {
  const e = w.addEntity(type, 1, x, z);
  e.frozen = 999; // Keep the target stationary without masking a lightning stun.
  e.hp = e.maxHp = 100000;
  return e;
}

function untilEvent(w, type, seconds = 2) {
  for (let i = 0; i < seconds / SIM_DT; i++) {
    w.step();
    const events = w.drainEvents();
    if (events.some(e => e.type === type)) return events;
  }
  assert.fail('Timed out waiting for ' + type);
}

for (const team of [0, 1]) {
  test('Golden Knight team ' + team + ' dashes from each landing without switching sides', () => {
    const w = arena(), z = 5 * teamSign(team);
    const knight = w.addEntity('golden-knight', team, -7, z);
    const ally = w.addEntity('warden', team, -3, z);
    const air = w.addEntity('minion', 1 - team, 1, z);
    const enemies = [-4, 0, 4].map(x => w.addEntity('warden', 1 - team, x, z));
    assert.ok(w.activateAbility(team, knight.id));
    w._updatePending(knight.def.ability.cast);
    assert.deepEqual(enemies.map(e => e.maxHp - e.hp), [335, 335, 335]);
    for (const e of [knight, ally, air]) assert.equal(e.hp, e.maxHp);
    assert.equal(w.stats[team].damageDealt, 3 * 335);
    assert.equal(knight.x, 4);
  });
}

test('Golden Knight stops after ten different targets', () => {
  const w = arena(), knight = w.addEntity('golden-knight', 0, -7, 5);
  const line = Array.from({ length: 11 }, (_, i) => target(w, i - 6, 5));
  assert.ok(w.activateAbility(0, knight.id));
  w._updatePending(knight.def.ability.cast);
  for (const e of line.slice(0, 10)) assert.equal(e.maxHp - e.hp, 335);
  assert.equal(line.at(-1).hp, line.at(-1).maxHp);
});

for (const difficulty of ['easy', 'hard']) {
  test(difficulty + ' bot saves the dash when only air or out-of-range troops are nearby', () => {
    const w = arena(), knight = w.addEntity('golden-knight', 0, -4, 5);
    const bot = new Bot(w, 0, { difficulty, seed: 7 });
    const air = target(w, -3, 5, 'minion');
    const far = target(w, 1.9, 5);
    w.players[0].aether = knight.def.ability.cost;
    w.time += 4;
    bot.update(4);
    assert.equal(w.players[0].aether, knight.def.ability.cost);
    assert.equal(knight.x, -4);
    const near = target(w, -1, 5);
    bot.update(SIM_DT);
    assert.equal(near.hp, near.maxHp);
    w.time += 4;
    bot.update(4);
    w.time += bot.p.input[1];
    bot.update(bot.p.input[1]);
    assert.equal(w.players[0].aether, 0);
    assert.equal(near.hp, near.maxHp);
    w._updatePending(knight.def.ability.cast);
    assert.equal(air.hp, air.maxHp);
    assert.equal(near.maxHp - near.hp, 335);
    assert.equal(far.maxHp - far.hp, 335);
  });
}

test('Hard saves a single-target Golden Knight dash for a tower', () => {
  const w = arena(), knight = w.addEntity('golden-knight', 0, 0, 6);
  const bot = new Bot(w, 0, { difficulty: 'hard', seed: 7 });
  const troop = target(w, 0, 3);
  w.players[0].aether = knight.def.ability.cost;
  w.time += 3;
  bot.update(3);
  assert.equal(troop.hp, troop.maxHp);
  const tower = w.entities.find(e => e.team === 1 && e.kind === 'tower');
  knight.x = tower.x;
  knight.z = tower.z + 3;
  w.time += 1;
  bot.update(1);
  w.time += bot.p.input[1];
  bot.update(bot.p.input[1]);
  assert.equal(tower.hp, tower.maxHp);
  w._updatePending(knight.def.ability.cast);
  assert.equal(tower.maxHp - tower.hp, 335);
  assert.equal(w.players[0].aether, 0);
});

// Times are measured from the first damaging tick. Check every hit so an
// off-by-one stage or a double cooldown decrement cannot pass on peak alone.
const stages = {
  'inferno-tower': [[0, 43], [2, 158], [4, 847]],
  'mighty-miner': [[0, 43], [2, 172], [4, 409]],
  'inferno-dragon-evolution': [[0, 35], [1.6, 120], [3.6, 422], [19.6, 844]],
  'little-prince': [[0, 104], [1.2, 156], [2.4, 312]],
};

for (const [type, levels] of Object.entries(stages)) {
  test(type + ' applies each damage stage at the correct time and stays capped', () => {
    const w = arena();
    w.addEntity(type, 0, 0, 6);
    const enemy = target(w, 0, 4.5);
    const hits = [];
    for (let i = 0; i < (levels.at(-1)[0] + 2) / SIM_DT; i++) {
      w.step();
      for (const e of w.drainEvents()) {
        if (e.type === 'damage' && e.id === enemy.id) hits.push([w.tick, e.amount]);
      }
    }
    assert.ok(hits.length > 1);
    for (const [index, [tick, amount]] of hits.entries()) {
      const elapsed = tick - hits[0][0];
      assert.equal(elapsed, index * Math.round(.4 / SIM_DT));
      const stage = levels.findLast(([time]) => elapsed >= Math.round(time / SIM_DT));
      assert.equal(amount, stage[1], type + ' at tick ' + tick);
    }
    assert.equal(hits.at(-1)[1], levels.at(-1)[1]);
  });
}

for (const interruption of ['stun', 'freeze', 'range', 'retarget']) {
  test('Inferno Tower starts cold after ' + interruption, () => {
    const w = arena();
    const tower = w.addEntity('inferno-tower', 0, 0, 6);
    const first = target(w, 0, 3);
    for (let i = 0; i < 5 / SIM_DT; i++) w.step();
    assert.ok(tower.beam && tower.rampT > 4);
    w.drainEvents();
    if (interruption === 'retarget') {
      w._kill(first);
      target(w, 2, 3, 'minion');
    } else if (interruption === 'range') {
      first.x = 8;
    } else if (interruption === 'freeze') w._freeze(tower, .5);
    else w._stun(tower, .5);
    w.step();
    assert.equal(tower.rampT, 0);
    assert.equal(tower.beam, false);
    if (interruption === 'range') first.x = 0;
    const hit = untilEvent(w, 'damage').find(e => e.type === 'damage');
    assert.equal(hit.amount, 43);
    assert.equal(hit.id, tower.targetId);
  });
}

for (const [type, count, damage] of [
  ['electro-wizard', 2, 117],
  ['electro-wizard-hero', 2, 117],
  ['electro-dragon-evolution', 12, 192],
]) {
  test(type + ' chains on impact, stunning and damaging each eligible target once', () => {
    const w = arena();
    const caster = w.addEntity(type, 0, -7, 6);
    const line = Array.from({ length: count + 1 }, (_, i) => target(w, -7 + i * 1.2, 3.5, i === 1 ? 'minion' : 'warden'));
    const ally = w.addEntity('warden', 0, -7, 4.6);
    ally.stunned = 999;
    untilEvent(w, 'shoot');
    assert.ok(line.every(e => e.hp === e.maxHp));
    const events = untilEvent(w, 'chain');
    const chain = events.find(e => e.type === 'chain');
    assert.equal(chain.points.length, 1 + count);
    assert.equal(chain.sourceType, type);
    assert.equal(events.filter(e => e.type === 'impact').length, count);
    assert.equal(w.stats[0].damageDealt, count * damage);
    for (const e of line.slice(0, count)) {
      assert.equal(e.maxHp - e.hp, damage);
      assert.equal(e.stunned, UNITS[type].onHit.stun);
    }
    assert.equal(line[count].stunned, 0);
    for (const e of [line[count], caster, ally]) assert.equal(e.hp, e.maxHp);
  });
}

test('Hero lightning keeps its boosted damage after the caster dies in flight', () => {
  const w = arena(), hero = w.addEntity('electro-wizard-hero', 0, 0, 7);
  const first = target(w, 0, 3), next = target(w, 2, 3);
  assert.ok(w.activateAbility(0, hero.id));
  w._updatePending(hero.def.ability.cast);
  untilEvent(w, 'shoot');
  w._kill(hero);
  untilEvent(w, 'chain');
  assert.equal(first.maxHp - first.hp, 128);
  assert.equal(next.maxHp - next.hp, 128);
});

test('Lightning cannot jump to an enemy outside its chain range', () => {
  const w = arena();
  w.addEntity('electro-wizard', 0, 0, 6);
  const first = target(w, 0, 3), distant = target(w, 7, 3);
  untilEvent(w, 'chain');
  assert.equal(first.maxHp - first.hp, 117);
  assert.equal(distant.hp, distant.maxHp);
});
