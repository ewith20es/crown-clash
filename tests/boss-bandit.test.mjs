import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/sim/world.js';
import { OnlineWorld } from '../js/game/online-world.js';
import { encodeUpdate, decodeUpdate } from '../js/game/match-codec.js';
import { ARENA, SIM_DT, inRift, teamSign } from '../js/config.js';

function steps(w, count) {
  for (let i = 0; i < count; i++) w.step();
}

function bandit(w, team, x, z) {
  return w.addEntity('boss-bandit', team, x, z, { cardId: 'boss-bandit' });
}

for (const team of [0, 1]) for (const x of [-5, 5]) {
  test(`Getaway Grenade retreats in lane at x=${x} for team ${team} and recharges after returning`, () => {
    const w = new World(), sign = teamSign(team);
    const b = bandit(w, team, x, -6.4 * sign);
    const tower = w.towers[1 - team][x > 0 ? 'right' : 'left'];
    w.step();
    assert.equal(tower.targetId, b.id);
    const elixir = w.players[team].aether;
    assert.ok(w.activateAbility(team, b.id));
    assert.equal(w.players[team].aether, elixir - 1);
    assert.equal(w.activateAbility(team, b.id), false);
    steps(w, 27);
    assert.equal(b.state, 'attack');
    assert.equal(b.x, x);
    const origin = b.z, hp = b.hp, towerHp = tower.hp;
    w.step();
    assert.equal(b.state, 'getaway');
    assert.equal(b.targetId, 0);
    assert.equal(tower.targetId, 0);
    assert.equal(w._damage(b, 900, 1 - team, 'comet'), 0);
    w._knockback(b, 1, 0, 2, 1 - team);
    steps(w, 29);
    assert.equal(b.state, 'getaway');
    assert.equal(b.z, origin);
    assert.equal(b.hp, hp);
    assert.equal(tower.hp, towerHp);
    w.step();
    assert.equal(b.state, 'idle');
    assert.equal(b.invisibleUntil, 0);
    assert.equal(b.x, x);
    assert.equal(b.z, origin + 6 * sign);
    assert.equal(b.pz, b.z);
    assert.equal(b.speedNow, 0);
    assert.equal(w.drainEvents().filter(ev => ev.type === 'getaway').length, 2);

    steps(w, 89);
    assert.equal(w.activateAbility(team, b.id), false);
    assert.equal(towerHp - tower.hp, 491);
    w.step();
    assert.ok(w.activateAbility(team, b.id));
    steps(w, 148);
    assert.equal(w.abilities(team)[0].remaining, 0);
    assert.equal(w.activateAbility(team, b.id), false);
  });
}

test('casting near the right bridge breaks off a dash without hitting either tower', () => {
  const w = new World(), b = bandit(w, 0, 5, -2.4);
  assert.ok(w.activateAbility(0, b.id));
  steps(w, 27);
  assert.equal(b.state, 'dash');
  const z = b.z;
  w.step();
  assert.equal(b.state, 'getaway');
  assert.equal(b.attackT, -1);
  steps(w, 30);
  assert.equal(b.x, 5);
  assert.equal(b.z, z + 6);
  for (const t of Object.values(w.towers[1])) assert.equal(t.hp, t.maxHp);
});

test('Getaway cannot revive a dead caster or redirect a shot to her new location', () => {
  const w = new World(), b = bandit(w, 0, 5, -6.4);
  assert.ok(w.activateAbility(0, b.id));
  steps(w, 27);
  w._shoot(w.towers[1].right, b, 500);
  const shot = w.projectiles.at(-1);
  shot.speed = 1;
  w.step();
  assert.equal(shot.targetId, 0);
  steps(w, 30);
  assert.notEqual(shot.tz, b.z);

  const other = bandit(w, 1, -5, 2);
  assert.ok(w.activateAbility(1, other.id));
  w._damage(other, other.hp, 0, 'comet');
  w.drainEvents();
  steps(w, 60);
  assert.equal(w.getEntity(other.id), undefined);
  assert.ok(!w.drainEvents().some(ev => ev.type === 'getaway'));
});

test('Getaway lands on legal ground near the river, a tower and the back edge', () => {
  for (const [x, z] of [[0, -6], [5, 2.5], [-8, 12]]) {
    const w = new World(), b = bandit(w, 0, x, z);
    assert.ok(w.activateAbility(0, b.id));
    b.frozen = 2; // Hold the casting position so the requested landing is obstructed.
    steps(w, 58);
    assert.equal(b.state, 'idle');
    assert.equal(inRift(b.x, b.z), false);
    assert.ok(b.z > z && b.z <= ARENA.HALF_L - b.radius);
    for (const tower of w.entities.filter(e => e.kind === 'tower')) {
      assert.ok(Math.hypot(b.x - tower.x, b.z - tower.z) >= b.radius + tower.radius);
    }
  }
});

test('Boss Bandit charges for 0.8s, dashes across the river on the ground and hits once', () => {
  const w = new World(), b = bandit(w, 0, 0, 2.5);
  const target = w.addEntity('colossus', 1, 0, -2.5);
  target.frozen = 5;
  steps(w, 24);
  assert.equal(b.state, 'dashCharge');
  assert.equal(b.z, 2.5);
  assert.equal(w._damage(b, 40, 1, 'comet'), 40);
  w.step();
  assert.equal(b.state, 'dash');
  assert.equal(w._damage(b, 40, 1, 'comet'), 0);
  w._stun(b, 2);
  w._freeze(b, 2);
  w._pull(b, 5, 5, 3);
  for (let i = 0; i < 30 && b.state === 'dash'; i++) {
    w.step();
    assert.equal(b.x, 0);
    assert.equal(b.y, 0);
  }
  assert.equal(b.state, 'attack');
  assert.ok(b.z <= -ARENA.RIFT_HALF);
  assert.equal(target.maxHp - target.hp, 491);
  assert.equal(w._damage(b, 40, 1, 'comet'), 40);
  steps(w, 33);
  assert.equal(target.maxHp - target.hp, 491 + 245);
});

test('a stun cancels the windup and losing a dash target mid-river leaves legal footing', () => {
  const w = new World(), b = bandit(w, 0, 0, 2.5);
  const target = w.addEntity('colossus', 1, 0, -2.5);
  target.frozen = 5;
  steps(w, 18);
  w._stun(b, .2);
  assert.equal(b.state, 'idle');
  steps(w, 20);
  assert.equal(b.state, 'dashCharge');
  for (let i = 0; i < 30 && !inRift(b.x, b.z); i++) w.step();
  assert.ok(inRift(b.x, b.z));
  w._kill(target);
  w.step();
  assert.equal(inRift(b.x, b.z), false);
  assert.equal(b.state, 'idle');
});

test('both multiplayer views discard pre-teleport movement on a delayed reveal', () => {
  const w = new World(), b = bandit(w, 0, 5, -6.4);
  const clients = [new OnlineWorld(), new OnlineWorld()];
  function sync() {
    for (const [team, view] of clients.entries()) {
      const meta = { live: true, seq: 1, cursor: 0, timedEffects: true, events: [] };
      const encoded = encodeUpdate(w, team, meta, w.tick + 1, view.encoder);
      const decoded = decodeUpdate(JSON.parse(JSON.stringify(encoded.wire)), view.decoder);
      view.encoder = encoded.baseline;
      view.decoder = decoded.baseline;
      view.apply(decoded.packet.frame);
      view.updateMovement(SIM_DT);
      assert.equal(view.getEntity(b.id).state, b.state);
    }
  }
  assert.ok(w.activateAbility(0, b.id));
  sync();
  for (let i = 0; i < 27; i++) { steps(w, 2); sync(); }
  assert.equal(b.state, 'getaway');
  steps(w, 6);
  sync();
  for (const view of clients) {
    const shown = view.getEntity(b.id);
    assert.equal(shown.motionPath.length, 1);
    assert.equal(shown.drawZ, shown.z);
    assert.ok(Math.abs(shown.drawZ - b.z) < .001);
  }
});
