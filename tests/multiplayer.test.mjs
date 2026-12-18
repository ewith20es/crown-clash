import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Readable, Writable } from 'node:stream';
import { MatchService, serveMatch } from '../tools/multiplayer.mjs';
import { OnlineWorld, snapshot } from '../js/game/online-world.js';
import { World } from '../js/sim/world.js';
import { decodeUpdate, encodeUpdate, entityFields } from '../js/game/match-codec.js';
import { Multiplayer } from '../js/game/multiplayer.js';
import { MATCH, SIM_DT } from '../js/config.js';
import { CARD_BY_ID, DEFAULT_DECK } from '../js/data/cards.js';

function arena() {
  let time = 1000;
  const service = new MatchService(() => time);
  return {
    service,
    ask(player, op, fields = {}) {
      const data = { token: player.toString(16).padStart(32, '0'), op, deck: DEFAULT_DECK,
        towerTroop: player === 2 ? 'cannoneer' : 'tower-princess', ...fields };
      return JSON.parse(JSON.stringify(service.request(data)));
    },
    advance(ms) { time += ms; service.maintain(); },
  };
}

test('lobby shows only available peers and keeps session tokens, decks and private rooms out', () => {
  const { ask, advance } = arena();
  for (const name of ['', '  ', 'X'.repeat(17), '<bad>', 'x\u202ey']) {
    assert.throws(() => ask(1, 'lobby', { name }), /letters/);
  }
  assert.throws(() => ask(7, 'lobby', { name: 'Sun', available: 'invalid' }), /availability/);
  assert.deepEqual(ask(1, 'lobby', { name: '  Blue   Jay ' }).roster, []);
  ask(2, 'create', { name: 'Private' });
  ask(3, 'find', { name: 'Quick' });
  const [peer] = ask(4, 'lobby', { name: 'Élan' }).roster;
  assert.deepEqual(peer, { id: peer.id, name: 'Blue Jay', available: 'both' });
  assert.ok(peer.id && peer.id !== '1'.padStart(32, '0'));
  const own = ask(1, 'sync', { available: 'normal' }).roster;
  assert.deepEqual(own.map(p => p.name), ['Élan']);
  for (const target of [peer.id, own[0].id]) {
    assert.ok(ask(4, 'sync', { target, mode: 'chaos' }).message);
  }
  advance(9000);
  assert.deepEqual(ask(4, 'sync').roster, []);
  assert.ok(ask(4, 'sync', { target: peer.id, mode: 'normal' }).message);
  ask(1, 'sync');
  ask(1, 'leave');
  assert.deepEqual(ask(4, 'sync').roster, []);
});

test('Play targets one named opponent and both clients receive the chosen mode and private upgrade offers', () => {
  const { ask, service, advance } = arena();
  ask(1, 'lobby', { name: 'Iris' });
  const [iris] = ask(2, 'lobby', { name: 'Oak' }).roster;
  const [, oak] = ask(3, 'lobby', { name: 'Fern' }).roster;
  const start = ask(2, 'sync', { target: iris.id, mode: 'chaos' });
  assert.deepEqual(start.frame.names, ['Iris', 'Oak']);
  assert.equal(start.frame.mode, 'chaos');
  assert.equal(ask(1, 'sync', { target: oak.id, mode: 'normal' }).frame.mode, 'chaos');
  assert.equal(service.matches.size, 1);
  assert.deepEqual(ask(3, 'sync', { target: iris.id, mode: 'chaos' }).roster, []);
  for (const t of [1, 2]) ask(t, 'sync', { ready: true });
  for (let i = 0; i < 61; i++) advance(100);
  const first = decodeUpdate(ask(1, 'sync', { v: 1 }).wire);
  const frame = first.packet.frame;
  assert.deepEqual(frame.names, start.frame.names);
  assert.equal(frame.mode, 'chaos');
  assert.equal(frame.players[1].chaos, undefined);
  const { options, round } = frame.players[0].chaos;
  assert.equal(options.length, 2);
  assert.equal(frame.tick, 120);
  const other = ask(2, 'sync').frame.players[1].chaos;
  assert.deepEqual(other.remaining, frame.players[0].chaos.remaining);
  const command = { type: 'upgrade', id: options[1], round, seq: 1 };
  const wire = ask(1, 'sync', { v: 1, base: first.baseline.serial, command }).wire;
  const picked = decodeUpdate(wire, first.baseline).packet;
  assert.ok(picked.accepted);
  const [card, tier] = options[1].split(':');
  assert.deepEqual(picked.frame.players[0].chaos.upgrades, { [card]: tier });
  assert.ok(picked.frame.players[0].chaos.remaining);
  assert.equal(ask(1, 'sync', { command: { ...command, seq: 2 } }).accepted, false);
  assert.equal(ask(2, 'sync', { command: { ...command, id: 'fake' } }).accepted, false);
  assert.ok(ask(2, 'sync', { command: { ...command, id: other.options[0], seq: 2 } }).accepted);
  advance(100);
  const resumed = ask(1, 'sync').frame;
  assert.equal(resumed.tick, 123);
  assert.equal(resumed.players[0].chaos.remaining, 0);
});

test('quick matches separate modes and private guests inherit the host mode', () => {
  const { ask } = arena();
  ask(1, 'find', { mode: 'chaos' });
  assert.equal(ask(2, 'find').status, 'waiting');
  assert.equal(ask(3, 'find', { mode: 'chaos' }).frame.mode, 'chaos');
  assert.equal(ask(4, 'find').frame.mode, 'normal');
  const { code } = ask(5, 'create', { mode: 'chaos' });
  assert.equal(ask(6, 'join', { code }).frame.mode, 'chaos');
});



test('two clients agree on Queen cycles, cloak, King rage, grab and reconnect', () => {
  const {service,ask,advance} = arena();
  const king = 'barbarian-king', evo = 'archer-queen-evolution';
  const deck = ['warden',king,evo,...DEFAULT_DECK.slice(3)];
  const clients = [new OnlineWorld(),new OnlineWorld()];
  const bases = [], cursors = [], seq = [0,0];
  function sync(t,fields={}) {
    const {wire} = ask(t+1,'sync',{v:1,base:bases[t]?.serial,cursor:cursors[t],...fields});
    const {packet,baseline} = decodeUpdate(wire,bases[t]);
    bases[t]=baseline;
    cursors[t]=packet.cursor;
    clients[t].apply(packet.frame);
    return packet;
  }
  for (let i=1;i<=2;i++) ask(i,'find',{deck,timedEffects:true});
  sync(0,{ready:true});sync(1,{ready:true});advance(1000);
  const w = [...service.matches][0].world;
  function card(t,id,x,z) {
    // Fix the opening hand and funds so the scenario is independent of server shuffle.
    w.players[t].hand[0]=id;
    w.players[t].aether=10;
    const response=sync(t,{command:{seq:++seq[t],type:'card',card:id,index:0,x,z}});
    assert.equal(response.accepted,true);
  }
  function run(ms) {
    for(let i=0;i<ms;i+=100) advance(100);
    sync(0);sync(1);
  }
  card(0,king,5,3);
  card(1,evo,-5,-8);
  assert.equal(clients[1].players[1].cycles[evo],1);
  card(1,evo,5,-3);
  card(1,'mites',4,-3);
  run(1500);
  const k=w.entities.find(e=>e.type===king), q=w.entities.find(e=>e.type===evo);
  assert.equal(clients[0].abilities(0).find(a=>a.id===k.id).rage,3);
  card(1,'shardstorm',-6,4);
  assert.equal(clients[1].players[1].cycles[evo],0);
  for (const [t,id] of [[0,k.id],[1,q.id]]) {
    const command={seq:++seq[t],type:'ability',id};
    assert.ok(sync(t,{command}).accepted);
    assert.ok(sync(t,{command}).accepted);
  }
  assert.equal(w.pending.filter(p=>p.kind==='championCast').length,2);
  run(1400);
  bases[1]=null;
  sync(1);
  for (const view of clients) {
    assert.equal(view.getEntity(k.id).championState,'rage');
    assert.equal(view.getEntity(q.id).championState,'cloak');
    assert.equal(view.entities.filter(e=>e.championState==='cloak').length,3);
    assert.equal(view.zones.filter(z=>z.kind==='gauntlet').length,1);
  }
  run(2000);
  for (const view of clients) {
    assert.equal(view.zones.length,0);
    assert.equal(view.getEntity(q.id)?.hp,w.getEntity(q.id)?.hp);
    assert.ok(!view.entities.some(e=>e.type==='sneaky-archer'));
  }
  run(1300);
  for (const view of clients) assert.ok(!view.entities.some(e=>e.championState==='cloak'));
});

test('a cloak change uses one entity delta and no repeat traffic for an unchanged effect',()=>{
  const world = new World();
  const queen = world.addEntity('archer-queen-evolution',0,4,7,{cardId:'archer-queen-evolution'});
  const meta = {live:true,seq:0,accepted:true,cursor:0,events:[],timedEffects:true,localElixir:true};
  let server, client, serial=0;
  function sync() {
    const update = encodeUpdate(world,0,meta,++serial,server);
    const wire = JSON.parse(JSON.stringify(update.wire));
    const decoded = decodeUpdate(wire,client);
    server = update.baseline;
    client = decoded.baseline;
    const row = decoded.packet.frame.entities.find(row=>row[0]===queen.id);
    assert.equal(row[entityFields.indexOf('championState')],queen.championState??null);
    return wire[3];
  }
  sync();
  queen.championState='cloak';
  const change=sync();
  assert.equal(change.length,1);
  assert.equal(change[0].length,3);
  assert.equal(change[0][2],'cloak');
  assert.deepEqual(sync(),[]);
  queen.championState=null;
  assert.equal(sync()[0][2],null);
  assert.deepEqual(sync(),[]);
});

test('private codes and public opponents stay separate, with cancellation and one guest per room', () => {
  const { ask } = arena();
  const room = ask(1, 'create');
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  assert.equal(ask(1, 'create').code, room.code);
  assert.equal(ask(2, 'find').status, 'waiting');
  assert.equal(ask(3, 'join', { code: room.code.toLowerCase() }).team, 1);
  assert.equal(ask(1, 'sync').team, 0);
  assert.throws(() => ask(4, 'join', { code: room.code }), /unavailable/);
  assert.equal(ask(4, 'find').team, 1);
  assert.equal(ask(2, 'sync').team, 0);
  ask(5, 'find');
  ask(5, 'leave');
  assert.equal(ask(6, 'find').status, 'waiting');
  const canceled = ask(7, 'create');
  ask(7, 'leave');
  assert.throws(() => ask(8, 'join', { code: canceled.code }), /unavailable/);
});

test('both players see, deploy, and finish the same authoritative battle; retries do not double-spend', () => {
  const { ask, advance } = arena();
  ask(1, 'find');
  ask(2, 'find');
  ask(1, 'sync', { ready: true });
  advance(1500);
  assert.equal(ask(1, 'sync').frame.tick, 0);
  ask(2, 'sync', { ready: true });
  advance(1050);
  const worlds = [new OnlineWorld(), new OnlineWorld()];
  for (let team = 0; team <= 1; team++) {
    const p = team + 1;
    const packet = ask(p, 'sync');
    assert.equal(packet.live, true);
    assert.deepEqual(Object.keys(packet.frame.players[1-team]), ['stars']);
    const w = worlds[team];
    w.apply(packet.frame);
    assert.equal(w.towers[1].left.type, 'cannoneer');
    const x = 4, z = team === 0 ? 5 : -5;
    const hand = w.players[team].hand;
    const index = hand.findIndex((_, i) => w.canPlay(team, i, x, z).ok);
    const command = { seq: 1, type: 'card', index, card: hand[index], x, z };
    assert.equal(ask(p, 'sync', { command }).accepted, true);
    assert.equal(ask(p, 'sync', { command }).frame.stats[team].cardsPlayed, 1);
    assert.equal(ask(p, 'sync', { command: { ...command, seq: 2 } }).accepted, false);
  }
  advance(200);
  const frames = [ask(1, 'sync'), ask(2, 'sync')];
  assert.deepEqual(frames[0].frame.entities, frames[1].frame.entities);
  assert.deepEqual(frames[0].frame.stats.map(s => s.cardsPlayed), [1, 1]);
  assert.deepEqual(ask(1, 'sync', { cursor: frames[0].cursor }).events, []);
  ask(2, 'sync', { command: { seq: 3, type: 'surrender' } });
  for (const p of [1, 2]) {
    const result = ask(p, 'sync').frame;
    assert.equal(result.winner, 0);
    assert.equal(result.endReason, 'surrender');
  }
});

test('a placement is sent to both streams before the next tick and a retry sends it only once', () => {
  const { service, ask, advance } = arena();
  ask(1, 'find'); ask(2, 'find');
  ask(1, 'sync', { ready: true }); ask(2, 'sync', { ready: true });
  advance(1000);
  const match = [...service.matches][0];
  const delivered = [[], []];
  for (const p of match.players) {
    p.flushStream = () => delivered[p.team].push(service.update(p, { cursor: 0 }));
  }
  const world = match.world, tick = world.tick, x = 4, z = 6;
  const index = world.players[0].hand.findIndex((_, i) => {
    const move = world.canPlay(0, i, x, z);
    return move.ok && move.deployment.type === 'troop';
  });
  const command = { type: 'card', seq: 1, card: world.players[0].hand[index], index, x, z };
  assert.ok(ask(1, 'sync', { command, ackOnly: true }).accepted);
  ask(1, 'sync', { command, ackOnly: true });
  for (const packets of delivered) {
    assert.equal(packets.length, 1);
    assert.equal(packets[0].frame.tick, tick);
    assert.equal(packets[0].events.filter(e => e.type === 'cardPlayed').length, 1);
    assert.ok(packets[0].events.some(e => e.type === 'spawn'));
  }
  assert.equal(ask(1, 'sync', { command: { ...command, seq: 2 }, ackOnly: true }).accepted, false);
  assert.deepEqual(delivered.map(packets => packets.length), [2, 1]);
});

test('online cards use the paid form even when the server balance crosses its threshold', () => {
  const { service, ask, advance } = arena();
  ask(1, 'find', { localElixir: true }); ask(2, 'find');
  ask(1, 'sync', { ready: true }); ask(2, 'sync', { ready: true });
  advance(1000);
  const w = [...service.matches][0].world;
  const card = CARD_BY_ID['spirit-empress'];
  const p = w.players[0];
  for (const [i, boosted] of [true, false].entries()) {
    p.hand[0] = card.id;
    p.aether = boosted ? 0 : 10;
    if (boosted) assert.equal(w.canPlay(0, 0, 3, 5).reason, 'aether');
    const command = { seq: i + 1, type: 'card', card: card.id, index: 0, x: 3, z: 5, boosted };
    const result = ask(1, 'sync', { command });
    assert.equal(result.accepted, true);
    assert.equal(result.events.filter(e => e.type === 'spawn').at(-1).entType,
      boosted ? card.dualForm.unit : card.dualForm.ground);
    const replay = ask(1, 'sync', { command });
    assert.equal(replay.frame.stats[0].cardsPlayed, i + 1);
    assert.deepEqual(ask(2, 'sync').frame.entities, replay.frame.entities);
  }
  assert.equal(w.stats[0].aetherSpent, card.dualForm.cost + card.cost);
});

test('local elixir funds consecutive drops, reconciles grants and refunds, and keeps stale deltas immutable', () => {
  const w = new World(), view = new OnlineWorld();
  const p = w.players[0];
  Object.assign(p, { aether: 5, hand: ['skeletons', 'scouts', 'comet', 'colossus'], next: 'warden',
    queue: ['longshot', 'breaker', 'shardstorm'] });
  const meta = { localElixir: true, live: true, seq: 0, accepted: false, cursor: 0, events: [] };
  let server, client, serial = 0;
  const pending = [];
  function sync(rejected = false) {
    const encoded = encodeUpdate(w, 0, meta, ++serial, server);
    const { packet, baseline } = decodeUpdate(JSON.parse(JSON.stringify(encoded.wire)), client);
    server = encoded.baseline;
    client = baseline;
    view.apply(packet.frame);
    view.syncElixir(packet, pending, rejected);
    return encoded.wire;
  }
  function drop(index) {
    const res = view.canPlay(0, index, 3, 5);
    assert.ok(res.ok);
    const move = { handIndex: index, card: res.card, cost: res.cost };
    pending.push(move);
    view.spend(0, move);
    return move.cost;
  }
  sync();
  const paid = drop(0) + drop(1);
  assert.equal(view.players[0].aether, 5 - paid);
  assert.deepEqual(view.players[0].hand.slice(0, 2), ['warden', 'longshot']);
  assert.equal(view.canPlay(0, 2, 3, 5).reason, 'aether');
  assert.deepEqual(client.parts[10][0], p.hand);
  const wire = sync();
  assert.equal(wire[4], 0);
  assert.equal(view.players[0].aether, 5 - paid);
  view.updateMovement(.28);
  view.refillElixir(0);
  assert.ok(Math.abs(view.players[0].aether - (5 - paid + .1)) < 1e-8);
  w.step();
  assert.equal(sync()[4] & (1 << 11), 0, 'passive refill uses zero payload fields');
  assert.ok(w.playCard(0, 0, 3, 5, { checkElixir: false }));
  meta.seq++; meta.accepted = true;
  pending.shift();
  sync();
  assert.ok(Math.abs(view.players[0].aether - (p.aether - pending[0].cost)) < 1e-8);
  p.aether += 1; // collector or death grant while the second card is in flight
  assert.ok(sync()[4] & (1 << 11));
  const withGrant = view.players[0].aether;
  sync();
  assert.equal(view.players[0].aether, withGrant);
  meta.seq++; meta.accepted = false;
  pending.length = 0;
  sync(true);
  assert.deepEqual(view.players[0], p);
  for (const phase of ['surge', 'overtime']) {
    w.phase = phase;
    sync();
    view.updateMovement(.28);
    view.refillElixir(0);
    assert.ok(Math.abs(view.players[0].aether - (p.aether + .2)) < 1e-8);
    for (let i = 0; i < 9; i++) w.step();
    sync();
  }
  p.aether = MATCH.AETHER_MAX - .05;
  sync();
  view.updateMovement(.5); view.refillElixir(0);
  assert.equal(view.players[0].aether, MATCH.AETHER_MAX);
});

test('queued drops retain their order and a rejected drop cancels dependent commands', () => {
  const sent = [], denied = [];
  const net = new Multiplayer({ frame() {}, connection() {}, denied: m => denied.push(m.seq) });
  const s = net.session = { active: true, seq: 0, queue: [], stream: {} };
  net.postMove = (_, m) => sent.push(m.seq);
  const drop = () => net.send({ type: 'card' });
  const reply = (seq, accepted) => net.receive(s, { seq, accepted, live: true, frame: { phase: 'regular' } });
  assert.deepEqual([drop(), drop(), drop()], [1, 2, 3]);
  assert.deepEqual(sent, [1]);
  reply(1, true); reply(1, true);
  assert.deepEqual(sent, [1, 2]);
  reply(2, false);
  assert.equal(s.command, null);
  assert.deepEqual(denied, [2]);
  assert.equal(drop(), 3);
  reply(2, false); reply(3, true);
  assert.deepEqual(sent, [1, 2, 3]);
  assert.deepEqual(denied, [2]);
});

test('disconnect grace, expired rooms and finished match cleanup', () => {
  const { ask, advance } = arena();
  const room = ask(3, 'create');
  ask(1, 'find'); ask(2, 'find');
  advance(44_000);
  assert.equal(ask(1, 'sync').frame.phase, 'regular');
  advance(1100);
  assert.equal(ask(1, 'sync').frame.endReason, 'disconnect');
  assert.equal(ask(2, 'sync').frame.winner, 0);
  assert.throws(() => ask(4, 'join', { code: room.code }), /unavailable/);
  advance(121_000);
  assert.throws(() => ask(1, 'sync'), /expired/);
});

test('early snapshots resume from the displayed positions of troops and projectiles', () => {
  const server = new World();
  const troop = server.addEntity('mite', 0, 2, 6);
  const bolt = { id: 99, x: 2, y: 1, z: 6, px: 2, py: 1, pz: 6 };
  server.projectiles.push(bolt);
  const view = new OnlineWorld();
  view.apply(snapshot(server, 0));
  troop.x = bolt.x = 4;
  bolt.px = 3.9;
  view.apply(snapshot(server, 0));
  troop.x = bolt.x = 5;
  bolt.px = 4.9;
  view.apply(snapshot(server, 0), .25);
  assert.equal(view.getEntity(troop.id).px, 2.5);
  assert.equal(view.projectiles[0].px, 2.5);
  assert.equal(view.getEntity(troop.id).x, 5);
});

test('Goblin Barrel moves every render frame through missing updates and lands on the spawn tick', () => {
  const server = new World(), defender = new OnlineWorld();
  server.players[0].hand[0] = 'seedpod';
  assert.ok(server.playCard(0, 0, 5, -9));
  const meta = { live: true, seq: 0, cursor: 1, events: [], localElixir: true, timedEffects: true };
  let encoder, decoder, serial = 0;
  const receive = () => {
    const result = encodeUpdate(server, 1, meta, ++serial, encoder);
    encoder = result.baseline;
    const wire = JSON.parse(JSON.stringify(result.wire));
    const { packet, baseline } = decodeUpdate(wire, decoder);
    decoder = baseline;
    defender.apply(packet.frame);
    return wire;
  };
  receive();
  const duration = server.pending[0].delay;
  let last = duration;
  for (let frame = 1; frame <= 72; frame++) {
    defender.updateMovement(1 / 60);
    const remaining = defender.drawPending[0].timeLeft;
    assert.ok(remaining < last && last - remaining < .018, 'stutter at frame ' + frame);
    last = remaining;
    if (frame % 2 === 0) server.step();
    // Stream at 15 Hz with a third of a second between two updates.
    if (frame % 4 === 0 && (frame <= 12 || frame >= 32)) {
      const wire = receive();
      if (frame === 72) break;
      assert.ok(!JSON.stringify(wire).includes('seedpod'), 'resent an unchanged barrel');
      assert.ok(Math.abs(defender.pending[0].timeLeft - server.pending[0].timeLeft) < .001);
      assert.equal(defender.drawPending[0].timeLeft, remaining);
    }
  }
  assert.ok(last < .001);
  assert.equal(defender.drawPending.length, 0);
  assert.equal(defender.entities.filter(e => e.type === 'goblin').length, 3);
});

test('a late first barrel update still shows the throw from the tower before impact', () => {
  const w = new World(), view = new OnlineWorld();
  w.players[0].hand[0] = 'seedpod';
  assert.ok(w.playCard(0, 0, 5, -9));
  for (let i = 0; i < 15; i++) w.step();
  view.apply(snapshot(w, 1));
  assert.ok(Math.abs(view.pending[0].timeLeft - .7) < .001);
  assert.equal(view.drawPending[0].timeLeft, 1.2);
  for (let i = 0; i < 42; i++) {
    const before = view.drawPending[0].timeLeft;
    view.updateMovement(1 / 60);
    const after = view.drawPending[0].timeLeft;
    assert.ok(before > after && before - after < .03);
    if (i % 2 === 1) w.step();
    if (i % 6 === 5) view.apply(snapshot(w, 1));
  }
  assert.equal(view.drawPending.length, 0);
  assert.equal(view.entities.filter(e => e.type === 'goblin').length, 3);
});

test('local throws launch immediately, survive stale frames and reconcile once, including Mirror', () => {
  const server = new World(), view = new OnlineWorld();
  const p = server.players[1];
  p.aether = 10;
  p.hand = ['seedpod', 'mirror', 'comet', 'scouts'];
  const receive = ack => view.apply(structuredClone(snapshot(server, 1)), 1, ack);
  receive();
  const cast = (seq, index) => {
    const move = view.canPlay(1, index, -4, 8);
    assert.ok(move.ok);
    view.previewFlight(seq, 1, move);
    view.spend(1, { handIndex: index, card: move.card, cost: move.cost });
  };
  view.syncElixir({ team: 1, frame: snapshot(server, 1), seq: 0 }, [], false);
  cast(1, 0);
  view.updateMovement(.4);
  const firstLeft = view.drawPending[0].timeLeft;
  assert.ok(firstLeft > 0 && firstLeft < 1.2);
  assert.equal(view.pending.length, 0);
  cast(2, 1);
  receive();
  assert.equal(view.drawPending.length, 2);
  assert.ok(server.playCard(1, 0, -4, 8));
  receive({ seq: 1, accepted: true });
  assert.equal(view.drawPending[0].timeLeft, firstLeft);
  for (let i = 0; i < 6; i++) { server.step(); view.updateMovement(SIM_DT); }
  const before = view.drawPending.map(p => p.timeLeft);
  assert.ok(before[0] < before[1]);
  assert.ok(server.playCard(1, 1, -4, 8));
  receive({ seq: 2, accepted: true });
  receive();
  assert.deepEqual(view.drawPending.map(p => p.timeLeft), before);
  for (let i = 0; i < 30; i++) { server.step(); view.updateMovement(SIM_DT); }
  receive();
  assert.equal(view.drawPending.length, 1);
  assert.ok(view.drawPending[0].timeLeft > 0);
  assert.equal(view.entities.filter(e => e.type === 'goblin').length, 3);
  for (let i = 0; i < 6; i++) server.step();
  receive();
  assert.equal(view.drawPending.length, 0);
  assert.equal(view.entities.filter(e => e.type === 'goblin').length, 6);
});

test('rejected and canceled casts clear every dependent flight preview', () => {
  const server = new World(), view = new OnlineWorld();
  const move = { deployment: CARD_BY_ID['goblin-barrel-evolution'], x: 4, z: -8 };
  view.apply(snapshot(server, 0));
  view.previewFlight(1, 0, move);
  view.previewFlight(2, 0, move);
  view.updateMovement(2);
  assert.ok(view.drawPending.every(p => p.timeLeft > 0));
  view.apply(snapshot(server, 0), 1, { seq: 1, accepted: false });
  assert.equal(view.drawPending.length, 0);
  view.previewFlight(3, 0, move);
  view.apply({ ...snapshot(server, 0), phase: 'ended' });
  assert.equal(view.drawPending.length, 0);
});

test('zone deadlines decode across multiple updates and legacy frames', () => {
  const server = new World();
  server.players[0].hand[0] = 'blight';
  assert.ok(server.playCard(0, 0, 3, 4));
  for (let i = 0; i < 12; i++) server.step();
  const meta = { live: true, seq: 1, cursor: 1, events: [], timedEffects: true };
  const first = encodeUpdate(server, 0, meta, 1);
  const decoded = decodeUpdate(first.wire);
  const initial = decoded.packet.frame.zones[0].timeLeft;
  for (let i = 0; i < 12; i++) server.step();
  const second = encodeUpdate(server, 0, meta, 2, first.baseline);
  assert.ok(!JSON.stringify(second.wire).includes('blight'));
  const current = decodeUpdate(second.wire, decoded.baseline).packet.frame.zones[0];
  assert.ok(Math.abs(current.timeLeft - (initial - .4)) < .001);
  assert.equal(decoded.packet.frame.zones[0].timeLeft, initial);
  const legacy = encodeUpdate(server, 0, { ...meta, timedEffects: false }, 3);
  assert.ok(Math.abs(decodeUpdate(legacy.wire).packet.frame.zones[0].timeLeft - current.timeLeft) < .001);
});

test('a walking troop keeps moving through jitter while its authoritative position updates immediately', () => {
  const server = new World();
  const troop = server.addEntity('mite', 0, 0, 6);
  const view = new OnlineWorld();
  let next = 0, lastX = 0;
  // A 60 Hz display, 10 Hz snapshots, and an extra four display frames of
  // network delay on alternate replies. Walk one tile per second.
  for (let frame = 0; frame <= 300; frame++) {
    if (frame >= next * 6 + (next % 2 ? 4 : 0)) {
      server.time = next++ / 10;
      troop.x = server.time;
      view.apply(snapshot(server, 0));
      assert.equal(view.getEntity(troop.id).x, troop.x);
    }
    view.updateMovement(1 / 60);
    const x = view.getEntity(troop.id).drawX;
    if (frame > 60) assert.ok(x > lastX && x - lastX <= 1.11 / 60);
    lastX = x;
  }
  server.time += 2;
  troop.x = 7;
  view.apply(snapshot(server, 0));
  view.updateMovement(1 / 60);
  assert.equal(view.getEntity(troop.id).drawX, 7);
});

test('Pages origin can preflight and create a room on the separately hosted API', async t => {
  const pages = 'https://ewith20es.github.io';
  const service = new MatchService();
  const server = http.createServer((req, res) => serveMatch(req, res, service, pages));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/match';
  const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: pages,
    'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), pages);
  const request = { method: 'POST', headers: { Origin: pages, 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'create', token: 'a'.repeat(32), deck: DEFAULT_DECK, towerTroop: 'tower-princess' }) };
  const room = await fetch(url, request);
  assert.equal(room.headers.get('Access-Control-Allow-Origin'), pages);
  assert.match((await room.json()).code, /^[A-Z2-9]{6}$/);
  const joiner = { ...JSON.parse(request.body), token: 'b'.repeat(32), op: 'find' };
  service.request(joiner);
  service.request({ ...joiner, token: 'c'.repeat(32) });
  const sync = { ...request, body: JSON.stringify({ token: joiner.token, op: 'sync' }) };
  const zipped = await fetch(url, { ...sync, headers: { ...sync.headers, 'Accept-Encoding': 'gzip' } });
  assert.equal(zipped.headers.get('Content-Encoding'), 'gzip');
  const plain = await fetch(url, { ...sync, headers: { ...sync.headers, 'Accept-Encoding': 'gzip;q=0' } });
  assert.equal(plain.headers.get('Content-Encoding'), null);
  assert.deepEqual(await zipped.json(), await plain.json());
  const refused = await fetch(url, { ...request, headers: { ...request.headers, Origin: 'https://another.example' } });
  assert.equal(refused.status, 403);
  assert.equal(refused.headers.get('Access-Control-Allow-Origin'), null);
});

test('compact frames recover lost updates and retain exact game state for each team', () => {
  const { ask, advance } = arena();
  ask(1, 'find'); ask(2, 'find');
  const clients = [{}, {}];
  function sync(team, fields = {}) {
    const client = clients[team];
    const { wire } = ask(team + 1, 'sync', { v: 1, base: client.serial, cursor: client.cursor, ...fields });
    const { packet, baseline } = decodeUpdate(wire, client.baseline);
    Object.assign(client, { baseline, serial: baseline.serial, cursor: packet.cursor });
    return { packet, wire };
  }
  for (let t = 0; t < 2; t++) sync(t, { ready: true });
  advance(1000);
  for (let t = 0; t < 2; t++) {
    const { packet } = sync(t);
    const w = new OnlineWorld();
    w.apply(packet.frame);
    const index = w.players[t].hand.findIndex((_, i) => w.canPlay(t, i, 4, t ? -5 : 5).ok);
    const command = { seq: 1, type: 'card', index, card: w.players[t].hand[index], x: 4, z: t ? -5 : 5 };
    const { wire: lost } = ask(t + 1, 'sync', { v: 1, base: clients[t].serial, command });
    assert.equal(lost[0], clients[t].serial);
    // Repeat after losing the response, including when multiple actions share a sim tick.
    const recovered = sync(t, { command });
    assert.equal(recovered.wire[0], 0);
    assert.equal(recovered.packet.frame.stats[t].cardsPlayed, 1);
    assert.ok(recovered.packet.events.some(e => e.type === 'cardPlayed' && e.team === t));
  }
  for (let n = 0; n < 280; n++) {
    advance(100);
    const frames = clients.map((_, t) => {
      const { packet, wire } = sync(t);
      assert.ok(wire[0] > 0);
      const actual = ask(t + 1, 'sync', { cursor: packet.cursor }).frame;
      const f = packet.frame;
      assert.deepEqual(f.players, actual.players);
      assert.deepEqual(f.stats, actual.stats);
      assert.deepEqual(f.abilities, actual.abilities);
      assert.equal(f.phase, actual.phase);
      assert.equal(f.winner, actual.winner);
      assert.deepEqual(f.entities.map(e => e[0]), actual.entities.map(e => e[0]));
      for (let i = 0; i < f.entities.length; i++) {
        for (const [k, key] of entityFields.entries()) {
          const v = f.entities[i][k], expected = actual.entities[i][k];
          if (v !== expected) {
            assert.ok(['x','y','z','facing','stateTime','attackT','deployLeft','lifeLeft','speedNow','rampT','hop'].includes(key), key);
            assert.ok(Math.abs(v - expected) <= .001, key);
          }
        }
      }
      return f;
    });
    assert.deepEqual(frames[0].entities, frames[1].entities);
    assert.deepEqual(frames[0].projectiles, frames[1].projectiles);
  }
});

test('delta size depends on what moved, and expired entities disappear from the client', () => {
  const w = new World();
  const troop = w.addEntity('mite', 0, 4, 6);
  const meta = { live: true, seq: 0, cursor: 0, events: [] };
  let server, client, serial = 0;
  const next = () => {
    const result = encodeUpdate(w, 0, meta, ++serial, server);
    const wire = JSON.parse(JSON.stringify(result.wire));
    const decoded = decodeUpdate(wire, client);
    server = result.baseline;
    client = decoded.baseline;
    return { wire, frame: decoded.packet.frame };
  };
  next();
  assert.ok(JSON.stringify(next().wire).length < 20);
  troop.z -= .05;
  const move = next();
  assert.ok(JSON.stringify(move.wire).length < 40);
  assert.equal(move.wire[3].length, 1);
  assert.throws(() => decodeUpdate(move.wire, null), /Missing arena update/);
  w._kill(troop);
  w.step();
  const removed = next();
  assert.ok(removed.wire[3].includes(-troop.id));
  assert.ok(!removed.frame.entities.some(e => e[0] === troop.id));
});

test('steady walks continue through a delayed stream update and stop on a prolonged outage', () => {
  const server = new World(), view = new OnlineWorld();
  const troop = server.addEntity('mite', 0, 0, 6);
  Object.assign(troop, { state: 'move', speedNow: 1 });
  let last = 0;
  for (let frame = 0; frame < 180; frame++) {
    if (frame % 4 === 0 && (frame < 112 || frame >= 122)) {
      server.time = frame / 60;
      troop.x = server.time;
      view.apply(snapshot(server, 0));
    }
    view.updateMovement(1 / 60);
    const now = view.getEntity(troop.id).drawX;
    if (frame > 60) assert.ok(now > last && now - last < .024, 'abrupt stride at frame ' + frame);
    last = now;
  }
  for (let i = 0; i < 90; i++) view.updateMovement(1 / 60);
  const e = view.getEntity(troop.id);
  assert.ok(e.drawX <= e.x + .171);
  assert.ok(e.drawSpeed < 1e-9);
  server.time += 2;
  troop.x = 4;
  view.apply(snapshot(server, 0));
  view.updateMovement(1 / 60);
  assert.equal(e.drawX, 4);
});

test('each simulation update publishes immediately and heartbeats preserve delta history', () => {
  const { service, ask, advance } = arena();
  ask(1, 'find'); ask(2, 'find');
  const first = ask(1, 'sync', { ready:true, v:1 });
  ask(2, 'sync', { ready:true });
  const peer = [...service.matches][0].players[0];
  let last = decodeUpdate(first.wire);
  const ticks = [];
  peer.flushStream = () => {
    const base = last.baseline.serial;
    const next = ask(1, 'sync', { v:1, base });
    assert.equal(next.wire[0],base);
    last = decodeUpdate(next.wire,last.baseline);
    ticks.push(last.packet.frame.tick);
  };
  advance(934);
  assert.deepEqual(ask(1,'heartbeat'), { status:'ack' });
  advance(33);
  advance(100);
  assert.deepEqual(ticks,[1,2,5]);
  let result;
  peer.flushStream = () => { result = service.update(peer, {}).frame; };
  ask(2, 'leave');
  advance(34);
  assert.equal(result.phase, 'ended');
  assert.equal(result.winner, 0);
});

test('a quiet stream skips empty ticks but wakes both players on the first drop', async t => {
  const {service, ask, advance} = arena();
  ask(1, 'find'); ask(2, 'find');
  const streams = [[], []];
  for (const player of [1, 2]) {
    const token = player.toString(16).padStart(32,'0');
    const req = Readable.from([JSON.stringify({ op:'watch', v:1, token })]);
    req.headers = { 'content-type':'application/json' };
    req.method = 'POST';
    const res = new Writable({ write(chunk, _, done) {
      streams[player-1].push(JSON.parse(chunk.toString()));
      done();
    } });
    res.setHeader = res.flushHeaders = () => {};
    await serveMatch(req,res,service);
    t.after(() => service.players.get(token)?.closeStream?.());
  }
  advance(901);
  const counts = streams.map(s => s.length);
  for (let i=0; i<30; i++) advance(34);
  for (const [i,stream] of streams.entries()) assert.equal(stream.length - counts[i],5);
  const world = [...service.matches][0].world;
  const hand = world.players[0].hand;
  const index = hand.findIndex((id,i) => CARD_BY_ID[id].type === 'troop' && world.canPlay(0,i,4,5).ok);
  const before = streams[0].length;
  assert.ok(ask(1,'sync',{ackOnly:true, command:{type:'card',seq:1,card:hand[index],index,x:4,z:5}}).accepted);
  for (let i=0; i<5; i++) advance(34);
  for (const [i,stream] of streams.entries()) {
    assert.equal(stream.length,before+6);
    let decoded;
    for (const wire of stream) decoded = decodeUpdate(wire, decoded?.baseline);
    assert.equal(decoded.packet.team,i);
    assert.equal(decoded.packet.frame.players[1-i].hand,undefined);
    assert.equal(decoded.packet.frame.stats[0].cardsPlayed,1);
  }
});

test('shared patches handle a missed frame and different effect timer capabilities', () => {
  const w = new World();
  w.players[0].hand[0] = 'comet';
  const prior = [];
  for (let step=0; step<5; step++) {
    if (step === 1) {
      w.addEntity('mite',0,4,5);
      assert.ok(w.playCard(0,0,4,-5));
    }
    w.step();
    const batch = {};
    for (const team of [0,1]) {
      if (team === 1 && step === 1) continue;
      const meta = {live:true,seq:team,cursor:step,events:[],timedEffects:!!team};
      const own = encodeUpdate(w,team,meta,step+1,prior[team]);
      const shared = encodeUpdate(w,team,meta,step+1,prior[team],batch);
      assert.deepEqual(shared.wire,own.wire);
      prior[team] = shared.baseline;
    }
    if (step !== 1) assert.equal(prior[0].rows,prior[1].rows);
  }
});

test('steady 30 Hz updates keep visual delay below two simulation ticks', () => {
  const server = new World(), view = new OnlineWorld();
  server.addEntity('mite',0,4,5);
  for (let tick = 0; tick <= 120; tick++) {
    server.time = tick * SIM_DT;
    view.apply(snapshot(server,0));
    if (tick > 90) assert.ok(server.time - view.motionTime < 2 * SIM_DT);
    view.updateMovement(SIM_DT);
  }
});

test('two clients stream a match and recover a broken stream and lost move reply', async t => {
  const service = new MatchService();
  const streams = new Map();
  const server = http.createServer((req, res) => serveMatch(req, res, service));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/match';
  const ticker = setInterval(() => service.maintain(), 1000 * SIM_DT);
  const fetchLocal = globalThis.fetch;
  let dropAck = true;
  t.mock.method(globalThis, 'fetch', async (_endpoint, options) => {
    const data = JSON.parse(options.body);
    const response = await fetchLocal(url, options);
    if (data.op === 'watch') streams.set(data.token, response.headers.get('content-encoding'));
    if (data.ackOnly && dropAck) {
      dropAck = false;
      await response.text();
      throw Error('Lost response');
    }
    return response;
  });
  const views = [new OnlineWorld(), new OnlineWorld()];
  const frames = [], errors = [];
  const clients = views.map((view, i) => new Multiplayer({
    wait() {}, connection() {}, denied() { errors.push('move denied'); }, error(e) { errors.push(e); },
    frame(packet) { view.apply(packet.frame); frames[i] = packet; },
  }));
  t.after(() => {
    for (const c of clients) c.stop(false);
    clearInterval(ticker);
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  async function until(fn) {
    const deadline = Date.now() + 6000;
    while (!fn()) {
      assert.deepEqual(errors, []);
      assert.ok(Date.now() < deadline, 'timed out waiting for match');
      await new Promise(resolve => setTimeout(resolve, 15));
    }
  }
  for (const client of clients) client.start('find', { deck: DEFAULT_DECK, towerTroop: 'tower-princess' });
  await until(() => frames[0]?.live && frames[1]?.live);
  assert.deepEqual([...streams.values()], ['gzip', 'gzip']);
  const team = frames[0].team, z = team ? -6 : 6;
  const hand = views[0].players[team].hand;
  const index = hand.findIndex((_, i) => views[0].canPlay(team, i, 4, z).ok);
  assert.ok(clients[0].send({ type: 'card', index, card: hand[index], x: 4, z }));
  await until(() => views.every(v => v.stats[team].cardsPlayed === 1) && !clients[0].session.command);
  assert.equal(dropAck, false);
  clients[1].session.stream.abort(); // proxy disconnects mid-match
  await until(() => clients[1].session.pollOnly && !clients[1].session.stream);
  await until(() => !clients[1].session.pollOnly && clients[1].session.stream && frames[1].frame.time > 2.3);
  assert.equal(views[1].stats[team].cardsPlayed, 1);
  clients[1].surrender();
  await until(() => views.every(v => v.phase === 'ended'));
  assert.deepEqual(views.map(v => [v.winner, v.endReason, v.stats[team].cardsPlayed]),
    [[team, 'surrender', 1], [team, 'surrender', 1]]);
  assert.deepEqual(errors, []);
});
