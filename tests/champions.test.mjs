import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/sim/world.js';
import { Bot } from '../js/ai/bot.js';
import { CARD_BY_ID, DEFAULT_DECK, UNITS, OPPONENTS, isValidDeck, normalizeDeck } from '../js/data/cards.js';
import { replaceInDeck, swapSlots } from '../js/ui/format.js';
import { loadState, saveState } from '../js/game/store.js';

const king = 'barbarian-king', queen = 'archer-queen', evo = queen+'-evolution';
const court = OPPONENTS.find(o=>o.id==='court').deck;
function battle() {
  const w = new World({decks:[court,court]});
  for (const tower of w.entities) tower.stunned = 999;
  return w;
}
function steps(w, ticks) { for (let i=0; i<ticks; i++) w.step(); }
function play(w, team, id, x=4) {
  const p = w.players[team];
  p.aether = 10;
  p.hand[0] = id;
  assert.ok(w.playCard(team,0,x,team ? -7 : 7));
}

test('slot 3 switches Queen form, moves Wild, and round-trips old and new saves',()=>{
  const old = replaceInDeck(replaceInDeck(DEFAULT_DECK,1,king),2,queen);
  assert.equal(old[2],queen);
  const combined = replaceInDeck(old,2,queen,'evolution');
  assert.deepEqual(combined.slice(0,3),['warden',king,evo]);
  assert.ok(isValidDeck(combined));
  assert.equal(isValidDeck([old[0], ...combined.slice(1)]),false);
  assert.deepEqual(replaceInDeck(combined,2,queen,'base'),old);
  assert.deepEqual(swapSlots(combined,1,2).slice(0,3),[old[0],queen,king]);
  const dual = replaceInDeck(combined,1,'wizard-hero');
  assert.equal(dual[1],'wizard-hero');
  assert.equal(replaceInDeck(dual,1,'wizard','evolution')[1],'wizard-evolution');
  const storage = globalThis.localStorage;
  try {
    for (const deck of [old,combined,dual]) {
      let raw = JSON.stringify({deck, trophies:625});
      globalThis.localStorage = {getItem:()=>raw, setItem:(_,v)=>{raw=v;}};
      saveState(loadState());
      assert.deepEqual(loadState().deck,deck);
      assert.equal(loadState().trophies,625);
    }
  } finally { if (storage) globalThis.localStorage=storage; else delete globalThis.localStorage; }
  assert.deepEqual(normalizeDeck(court),court);
});

test('four accepted opposing cards enrage each King independently and only once',()=>{
  const w=battle();
  play(w,0,king);
  const first=w.entities.find(e=>e.type===king);
  play(w,1,'goblins');
  play(w,0,king,-4);
  const second=w.entities.find(e=>e.type===king && e!==first);
  assert.equal(w.playCard(1,-1,0,0),false);
  for(let i=0;i<3;i++) play(w,1,'comet',-7);
  assert.equal(first.championState,'rage');
  assert.equal(second.rageCount,3);
  steps(w,34);
  assert.ok(Math.abs(first.speedNow-1.3)<1e-6);
  assert.ok(Math.abs(second.speedNow-1)<1e-6);
  play(w,1,'bats');
  play(w,1,'goblins');
  assert.equal(w.drainEvents().filter(e=>e.type==='kingRage').length,2);
  assert.equal(w.abilities(0).filter(a=>a.rage===4).length,2);
});

for(const team of [0,1]) test('Gauntlet Grab pulls and strikes only enemy troops, team '+team,()=>{
  const w=battle(), sign=team?-1:1;
  const k=w.addEntity(king,team,0,7*sign,{cardId:king});
  const air=w.addEntity('bat',1-team,4,5*sign);
  const ally=w.addEntity('bat',team,1,5*sign);
  const structure=w.addEntity('sentry',1-team,-2,5*sign);
  const ground=w.addEntity('warden',1-team,3.8,5*sign);
  const far=w.addEntity('bat',1-team,7,5*sign);
  for (const v of [air,ally,structure,ground,far]) v.frozen=10;
  ground.invisibleUntil=10;
  w.players[team].aether=3;
  assert.ok(w.activateAbility(team,k.id));
  k.frozen=10;
  steps(w,35);
  assert.equal(w.zones.length,0);
  steps(w,1);
  assert.equal(w.zones[0].z,5*sign);
  assert.ok(air.stunned>0 && ground.x<3.8);
  steps(w,58);
  assert.ok(air.alive && Math.abs(air.x)<1);
  const late=w.addEntity('bat',1-team,4,5*sign);
  steps(w,1);
  assert.equal(air.alive,false);
  assert.equal(ground.maxHp-ground.hp,563);
  for (const v of [ally,structure,far,late]) assert.equal(v.hp,v.maxHp);
  assert.equal(w.zones.length,0);
});

test('one Queen cycle deploys two companions, with an independent cross-lane cloak',()=>{
  const w=battle();
  play(w,0,evo,-5);
  const base=w.entities.find(e=>e.type===queen);
  assert.ok(base);
  assert.equal(w.players[0].cycles[evo],1);
  play(w,0,evo,4);
  const q=w.entities.find(e=>e.type===evo);
  const archers=w.entities.filter(e=>e.type==='sneaky-archer');
  assert.equal(archers.length,2);
  assert.ok(archers.some(e=>e.x<q.x) && archers.some(e=>e.x>q.x));
  assert.equal(archers[0].deployLeft,1.4);
  assert.equal(w.players[0].cycles[evo],0);
  steps(w,44);
  archers[0].x=-2;
  assert.equal(w.abilities(0).length,2);
  assert.ok(w.activateAbility(0,q.id));
  steps(w,27);
  assert.ok(!q.invisibleUntil);
  steps(w,1);
  for(const e of [q,...archers]) {
    assert.equal(e.championState,'cloak');
    assert.equal(e.cloakAbility.attackBoost,1.8);
    assert.ok(Math.abs(e.speedNow-.75)<1e-6);
  }
  assert.ok(!base.invisibleUntil);
  const foe=w.addEntity('warden',1,q.x,q.z-1);
  steps(w,2);
  assert.notEqual(foe.targetId,q.id);
  steps(w,103);
  for(const e of [q,...archers]) assert.ok(!e.championState && !e.invisibleUntil);
  assert.equal(w.activateAbility(0,q.id),false);
  assert.equal(UNITS['sneaky-archer'].hp,304);
  assert.equal(UNITS['sneaky-archer'].dmg,112);
  assert.equal(CARD_BY_ID[evo].cost,5);
});

test('the cloak expires for earlier and later attackers on the same tick',()=>{
  const w=battle();
  const before=w.addEntity('warden',1,3,6);
  const q=w.addEntity(evo,0,4,6,{cardId:evo});
  const after=w.addEntity('warden',1,5,6);
  before.frozen=after.frozen=5;
  assert.ok(w.activateAbility(0,q.id));
  steps(w,28);
  q.frozen=6;
  steps(w,104);
  assert.equal(q.championState,'cloak');
  before.frozen=after.frozen=0;
  w.step();
  assert.equal(before.targetId,q.id);
  assert.equal(after.targetId,q.id);
  assert.equal(before.attackT,after.attackT);
});

test('bot holds a grab without targets, then activates both champion abilities in combat',()=>{
  const w=battle(), bot=new Bot(w,0,{difficulty:'hard'});
  const k=w.addEntity(king,0,4,7,{cardId:king});
  const q=w.addEntity(evo,0,4,8,{cardId:evo});
  const think=()=>{bot.thinkT=0;w.players[0].aether=3;bot.update(1/30);};
  think();
  assert.ok(!k.abilityUsed);
  w.addEntity('warden',1,4,5);
  think();think();
  assert.ok(!k.abilityUsed && !q.abilityUsed, 'no instant response within two frames');
  const actions=[];
  for (let tick=0;tick<105;tick++) {
    w.step();
    const before=(k.abilityUsed||0)+(q.abilityUsed||0);
    think();
    if ((k.abilityUsed||0)+(q.abilityUsed||0)>before) actions.push(w.time);
  }
  assert.equal(k.abilityUsed,1);
  assert.equal(q.abilityUsed,1);
  assert.equal(actions.length,2);
  assert.ok(actions[1]-actions[0]>=bot.p.gap[0]*bot.p.urgentGap-1e-6);
});
