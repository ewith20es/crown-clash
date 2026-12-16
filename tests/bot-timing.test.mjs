import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT } from '../js/config.js';
import { World } from '../js/sim/world.js';
import { CARD_BY_ID } from '../js/data/cards.js';
import { DIFFICULTIES, PROFILES } from '../js/ai/profiles.js';
import { createRival } from '../js/ai/neural-rival.js';
import { forecastBoard } from '../js/ai/forecast.js';

function surprise(difficulty, seed) {
  const w = new World({seed}), team = seed % 2;
  const bot = createRival(w,team,{difficulty,seed});
  const p = w.players[team], sign = team ? -1 : 1;
  // Start an actual decision loop, with no opportunity for an unrelated
  // opening to already be in progress before the test.
  p.aether = 1;
  for (let i=0; i<120+seed%64; i++) { bot.update(SIM_DT); w.step(); }
  const start = w.time;
  p.hand = ['longshot','breaker','warden','colossus'];
  p.aether = 4;
  const enemy = w.addEntity('thunderhead',1-team,5,sign*4);
  w.addEntity('warden',team,4,sign*6);
  w.addEntity('breaker',team,6,sign*6);
  w.drainEvents();
  let notice;
  for (let i=0; i<180; i++) {
    bot.update(SIM_DT);
    if (bot.memory.seen.has(enemy.id)) notice ??= w.time-start;
    if (bot.intent) assert.ok(notice !== undefined,'no intent before noticing the threat');
    const play = w.drainEvents().find(ev => ev.type === 'cardPlayed' && ev.team === team);
    if (play) {
      assert.equal(play.cardId,'longshot');
      assert.ok(!bot.warned);
      return { notice, action:w.time-start };
    }
    w.step();
  }
  assert.fail(difficulty + ' never responded on seed ' + seed);
}

for (const difficulty of DIFFICULTIES) {
  test(difficulty + ' notices, aims and responds at variable human-scale intervals', () => {
    const p = PROFILES[difficulty];
    const times = Array.from({length:12},(_,i) => surprise(difficulty,130+i));
    for (const {notice,action} of times) {
      assert.ok(notice >= p.reaction[0]-1e-6, 'reaction clock is tied to the simulation');
      assert.ok(action >= notice+p.input[0]-1e-6);
      assert.ok(action >= .45-1e-6);
    }
    assert.ok(new Set(times.map(t => Math.round(t.action/SIM_DT))).size >= 4);
    assert.deepEqual(surprise(difficulty,130),times[0]);
  });
}

test('a card already aimed cannot be retargeted after a last-second dodge', () => {
  const w = new World();
  const bot = createRival(w,0,{difficulty:'master',seed:96});
  w.players[0].hand = ['comet','warden','colossus','breaker'];
  w.players[0].aether = 4;
  const t = w.towers[1].right;
  const defender = w.addEntity('longshot',1,t.x,t.z+4.5);
  bot.think();
  assert.equal(bot.intent,null);
  w.time = 2;
  bot.think();
  const planned = bot.intent;
  assert.equal(planned.id,'comet');
  defender.x = -5;
  bot.update(3);
  assert.equal(w.stats[0].cardsPlayed,0,'a stalled game cannot fast-forward input');
  w.time = planned.at;
  bot.update(SIM_DT);
  const cast = w.drainEvents().find(ev => ev.type === 'cardPlayed');
  assert.equal(cast.cardId,'comet');
  assert.deepEqual([cast.x,cast.z],[planned.x,planned.z]);
});

test('a queued action cannot play the wrong card or bypass Chaos selection', () => {
  const w = new World({mode:'chaos'});
  const bot = createRival(w,0,{difficulty:'expert'});
  w.players[0].aether=10;
  bot.think();
  assert.ok(bot.intent);
  w.time=bot.intent.at;
  w.players[0].chaos.remaining=2;
  bot.update(SIM_DT);
  assert.ok(bot.intent);
  w.players[0].chaos.remaining=0;
  w.players[0].hand[bot.intent.index]='unavailable';
  bot.update(SIM_DT);
  assert.equal(w.stats[0].cardsPlayed,0);
  assert.equal(bot.intent,null);
});

test('a whole formation stays hidden until its play and elixir cost are noticed together', () => {
  const w = new World({seed:26});
  const bot = createRival(w,0,{difficulty:'master',seed:34});
  const foe = w.players[1];
  foe.hand[0]='mites';
  assert.ok(w.playCard(1,0,-4,-5));
  const units = w.entities.filter(e => e.cardId==='mites');
  assert.ok(units.length > 1);
  bot.perceive();
  assert.equal(bot.memory.spotted,0);
  assert.equal(bot.opponentAether(),5);
  for (let i=0;i<42;i++) {
    w.step();
    bot.perceive();
    const count = units.filter(e => bot.memory.seen.has(e.id)).length;
    assert.equal(count,bot.memory.spotted ? units.length : 0);
  }
  assert.equal(bot.memory.spotted,1);
  assert.ok(bot.memory.outOfCycle(CARD_BY_ID.mites.family));
  assert.ok(Math.abs(bot.opponentAether()-foe.aether)<.001);
  for (const id of ['comet','shardstorm','warden','breaker']) {
    foe.aether=10;
    foe.hand[0]=id;
    assert.ok(w.playCard(1,0,4,-4));
    bot.perceive();
    assert.equal(bot.view.pending.find(e => e.cardId === id),undefined);
    w.time += 2;
    bot.perceive();
  }
  assert.equal(bot.memory.outOfCycle(CARD_BY_ID.mites.family),false);
});

test('rollouts and learned scoring neither read the hidden hand nor mutate the real match', () => {
  for (const difficulty of ['master','neural']) {
    const w = new World({seed:6});
    const bot = createRival(w,0,{difficulty,seed:23});
    w.players[0].aether = 6;
    w.players[0].hand = ['comet','warden','longshot','breaker'];
    const threat = w.addEntity('colossus',1,5,4);
    const unseen = w.addEntity('breaker',1,5,-4);
    w.time=3;
    unseen.bornAt=w.time;
    for (const key of ['deck','next','hand','queue','aether','cycles','lastCard']) {
      Object.defineProperty(w.players[1],key,{get() { assert.fail('read private '+key); }});
    }
    const snapshot = () => JSON.stringify([w.entities,w.players[0],w.stats,w.pending,w._events,w.rng,w._nextId]);
    const before = snapshot();
    bot.perceive();
    const options = bot.choices();
    assert.ok(options.some(m => Number.isFinite(m.forecast)));
    const future = forecastBoard(w,0,bot.view);
    assert.equal(future.getEntity(unseen.id),undefined);
    assert.notEqual(future.getEntity(threat.id),threat);
    for (let i=0;i<90;i++) future.step();
    assert.equal(snapshot(),before);
  }
});

test('spending a second air counter does not erase a first one back in rotation', () => {
  const w = new World();
  const bot = createRival(w,0,{difficulty:'master',seed:24});
  const play = id => {
    w.players[1].hand[0] = id;
    w.players[1].aether = 10;
    assert.ok(w.playCard(1,0,-5,-4));
    w.time += 2;
    bot.perceive();
  };
  play('longshot');
  assert.equal(bot.airOpen,true);
  play('warden');
  play('breaker');
  play('colossus');
  play('scouts');
  assert.equal(bot.memory.airCounters.size,2);
  assert.equal(bot.airOpen,false);
  play('longshot');
  assert.equal(bot.airOpen,true);
});

test('a projectile cannot leak an unnoticed shooter to the defensive search', () => {
  const w = new World();
  const bot = createRival(w,0,{difficulty:'master',seed:54});
  const source = w.addEntity('longshot',1,5,5);
  const target = w.towers[0].right;
  w._shoot(source,target,source.def.dmg);
  bot.perceive();
  assert.equal(w.projectiles.length,1);
  assert.equal(forecastBoard(w,0,bot.view).projectiles.length,0);
  w.time += 2;
  bot.perceive();
  const predicted = forecastBoard(w,0,bot.view);
  assert.equal(predicted.projectiles.length,1);
  assert.notEqual(predicted.projectiles[0],w.projectiles[0]);
});
