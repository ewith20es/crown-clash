import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT } from '../js/config.js';
import { CARDS, UNITS, DEFAULT_DECK } from '../js/data/cards.js';
import { modifiersFor, TIERS, unpackModifier } from '../js/data/modifiers.js';
import { World } from '../js/sim/world.js';
import { openRound, pickUpgrade, ROUNDS } from '../js/sim/chaos.js';

function run(w, seconds) {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) w.step();
}

test('Chaos pauses combat and elixir, bots pick and the left offer wins a timeout', () => {
  const w = new World({ mode: 'chaos', seed: 123, botTeams: [1] });
  assert.ok(!new World().players[0].chaos);
  const [human, bot] = w.players.map(p => p.chaos);
  run(w, 4);
  assert.equal(w.choosing, true);
  assert.equal(human.remaining, 7);
  const amount = w.players[0].aether;
  const { id, tier } = unpackModifier(human.options[0]);
  assert.equal(w.playCard(0, 0, 5, 6), false);
  assert.equal(w.activateAbility(0, 1), false);
  run(w, 2);
  assert.equal(Object.keys(bot.upgrades).length, 1);
  assert.equal(human.options.length, 2);
  run(w, 5);
  assert.equal(w.tick, 120);
  assert.equal(w.players[0].aether, amount);
  assert.equal(w.choosing, false);
  assert.deepEqual(human.upgrades, { [id]: tier });
  run(w, 45);
  assert.equal(human.round, 2);
  assert.ok(!pickUpgrade(w, 0, 1, human.options[0]));
  assert.ok(pickUpgrade(w, 0, 2, human.options[0]));
  assert.ok(w.choosing);
  assert.ok(pickUpgrade(w, 1, 2, bot.options[1]));
  assert.ok(!w.choosing);
});

test('five rounds draw eligible card + rarity pairs without replacement, promoting the first pick in round four', () => {
  assert.deepEqual(ROUNDS.map(row => row[0]), [4,49,94,154,184]);
  const observed = ROUNDS.map(() => [0,0,0]);
  let sameCard = false;
  for (let seed = 1; seed <= 800; seed++) {
    const w = new World({ mode: 'chaos', seed });
    const seen = [new Set(), new Set()];
    for (const [i, [time]] of ROUNDS.entries()) {
      w.time = time;
      openRound(w);
      for (const p of w.players) {
        const c = p.chaos;
        assert.equal(c.options.length, 2);
        if (i >= 3) assert.equal(c.upgrades[c.first], 'legendary');
        if (c.options[0].split(':')[0] === c.options[1].split(':')[0]) sameCard = true;
        for (const token of c.options) {
          assert.ok(!seen[p.team].has(token));
          seen[p.team].add(token);
          const { id, tier } = unpackModifier(token);
          assert.ok(p.deck.includes(id) && !c.upgrades[id]);
          observed[i][TIERS.indexOf(tier)]++;
        }
        assert.ok(pickUpgrade(w, p.team, i+1, c.options[seed%2]));
      }
    }
  }
  assert.ok(sameCard);
  const odds = [[.9,.1,0],[.2,.8,0],[0,.5,.5],[0,.2,.8],[0,0,1]];
  observed.forEach((counts, i) => counts.forEach((n, j) => {
    if (odds[i][j] === 0) assert.equal(n, 0);
    else assert.ok(Math.abs(n / 3200 - odds[i][j]) < .04);
  }));
});

function play(w, id, tier, team = 0, x = 5, z = 6) {
  const p = w.players[team];
  p.hand[0] = id;
  p.aether = 10;
  if (tier) p.chaos.upgrades[id] = tier;
  assert.ok(w.playCard(team, 0, x, z), id + ' ' + tier);
}

test('modified troops keep their effects local to the card, team and deployment, including base cycles', () => {
  const w = new World({ mode: 'chaos' });
  const knight = DEFAULT_DECK[0];
  play(w, knight, 'legendary');
  const e = w.entities[6];
  assert.equal(e.type, 'warden');
  assert.equal(e.hp, Math.round(UNITS.warden.hp * 1.5));
  assert.equal(e.def.splash, 1.6);
  assert.ok(e.def.reflect);
  play(w, knight, null, 1, 5, -6);
  assert.equal(w.entities[7].def, UNITS.warden);
  play(w, 'breaker');
  assert.equal(w.entities[8].def, UNITS.breaker);
  play(w, knight);
  assert.equal(w.entities[9].type, 'warden');
  play(w, knight);
  assert.equal(w.entities[10].type, knight);
  assert.ok(w.entities[10].def.reflect);
});

test('forked shots seek a second target and a traveling camp produces archers', () => {
  const w = new World({ mode: 'chaos' });
  play(w, 'scouts', 'epic');
  const a = w.addEntity('warden', 1, 5, 3), b = w.addEntity('warden', 1, 4, 3);
  w._landBlow(w.entities[6], a, 1, false);
  assert.deepEqual(w.projectiles.map(p => p.targetId), [a.id, b.id]);
  play(w, DEFAULT_DECK[2], 'epic', 0, -4, 9);
  run(w, 3);
  assert.equal(w.entities.filter(e => e.type === 'scout' && e.cardId === 'colossus').length, 2);
});

test('Legendary Fireball expands both impacts and leaves a fire zone without charging twice', () => {
  const w = new World({ mode: 'chaos' });
  const a = w.addEntity('warden', 1, -5, -5), b = w.addEntity('warden', 1, 5, -5);
  play(w, 'comet', 'legendary', 0, 5, -5);
  assert.deepEqual(w.pending.filter(p => p.kind === 'comet').map(p => p.radius), [4, 4]);
  assert.equal(w.stats[0].cardsPlayed, 1);
  assert.equal(w.players[0].aether, 6);
  run(w, 1.1);
  assert.ok(a.hp < a.maxHp && b.hp < b.maxHp);
  assert.equal(w.zones[0].kind, 'blight');
});

test('every playable card and form can deploy each modifier and its Legendary combination', () => {
  const trios = new Set();
  for (const card of CARDS) {
    assert.equal(modifiersFor(card.id).length, 3);
    if (!card.baseId) {
      const trio = modifiersFor(card.id).map(m => m.title).join('/');
      assert.ok(!trios.has(trio), card.id);
      trios.add(trio);
    }
    for (const tier of [...TIERS, 'legendary']) {
      const w = new World({ mode: 'chaos' });
      const p = w.players[0];
      const slot = card.id === 'archer-queen-evolution' ? 2 : card.variant === 'evolution' ? 0 : 1;
      p.deck = [...p.deck];
      p.deck[slot] = card.id;
      p.cycles[card.id] = card.cycles || 0;
      if (card.family === 'mirror') p.lastCard = 'comet';
      w.addEntity('warden', 1, 5, 3);
      play(w, card.id, tier);
      run(w, 3.95);
      for (const e of w.entities) assert.ok(Number.isFinite(e.hp + e.x + e.z + e.shield), card.id + ' ' + tier);
    }
  }
});
