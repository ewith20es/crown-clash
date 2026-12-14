// Focused bug reproductions. Run separately with node --test tools/audit-mechanics.mjs.
// Assertions check the game's own descriptions, stat tables and internal consistency.
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { SIM_DT, teamSign } from '../js/config.js';
import { World } from '../js/sim/world.js';
import { CARDS, CARD_BY_ID, DEFAULT_DECK, TOWER_CARDS, UNITS, normalizeDeck } from '../js/data/cards.js';
import { AudioEngine } from '../js/audio/audio.js';
import { MODES } from '../js/game/profile.js';
import { OnlineWorld } from '../js/game/online-world.js';
import { encodeUpdate, decodeUpdate } from '../js/game/match-codec.js';

function arena(mode = 'normal') {
  const w = new World({ mode, botTeams: [0, 1] });
  for (const tower of w.entities) tower.stunned = 999;
  return w;
}

function run(w, seconds) {
  const end = w.tick + Math.round(seconds / SIM_DT);
  for (let n = 0; w.tick < end && n < end + 300; n++) w.step();
  assert.equal(w.tick, end);
}

function dummy(w, x, z, type = 'colossus') {
  const t = w.addEntity(type, 1, x, z);
  t.hp = t.maxHp = 100000;
  t.stunned = 999;
  return t;
}

function modified(w, id, tier, z = 6) {
  const p = w.players[0], card = CARD_BY_ID[id];
  const deck = DEFAULT_DECK.filter(key => CARD_BY_ID[key].family !== card.family).slice(0, 7);
  deck.splice(card.variant === 'evolution' ? 0 : 3, 0, id);
  p.deck = normalizeDeck(deck);
  assert.ok(p.deck.includes(id));
  p.aether = 10;
  p.hand[0] = id;
  p.cycles[id] = card.cycles || 0;
  if (tier) p.chaos.upgrades[id] = tier;
  assert.ok(w.playCard(0, 0, 5, z));
  return w.entities.find(e => e.cardId === id);
}

function onlineView(w, team) {
  const meta = { live: true, seq: 0, cursor: 0, events: [], localElixir: true, timedEffects: true };
  const { wire } = encodeUpdate(w, team, meta, 1);
  const { packet } = decodeUpdate(JSON.parse(JSON.stringify(wire)));
  const view = new OnlineWorld();
  view.apply(packet.frame);
  return view;
}

for (const mode of MODES) {
  for (const { id } of TOWER_CARDS) {
    test(mode + ' / ' + id + ' fires at its configured damage for both teams', () => {
      const w = new World({ mode, towerTroops: [id, id] });
      for (const team of [0, 1]) {
        const t = w.addEntity('colossus', 1 - team, -5, teamSign(team) * 6);
        t.stunned = 999;
      }
      run(w, 5);
      const events = w.drainEvents().filter(e => e.type === 'damage' && e.source === id);
      for (const team of [0, 1]) {
        const hits = events.filter(e => e.team === team);
        assert.ok(hits.length && hits.every(e => e.amount === UNITS[id].dmg));
      }
    });
  }

  test(mode + ' / Golden Knight cannot hit himself or add self-damage to his score', () => {
    const w = arena(mode);
    const k = w.addEntity('golden-knight', 0, -5, 6);
    const target = dummy(w, -5, 4);
    assert.ok(w.activateAbility(0, k.id));
    assert.ok(target.hp < target.maxHp);
    assert.deepEqual([k.hp, w.stats[0].damageDealt], [k.maxHp, target.maxHp - target.hp]);
  });

  for (const type of ['sunlens', 'inferno-tower', 'mighty-miner', 'inferno-dragon-evolution', 'little-prince']) {
    test(mode + ' / ' + type + ' reaches its last configured damage stage', () => {
      const w = arena(mode), e = w.addEntity(type, 0, 0, 5);
      const target = dummy(w, 0, 3.5);
      run(w, 24);
      const hits = w.drainEvents().filter(v => v.type === 'damage' && v.id === target.id);
      assert.ok(hits.length > 5);
      assert.equal(Math.max(...hits.map(v => v.amount)), Math.round(e.def.dmg * e.def.ramp.mults.at(-1)));
    });
  }

  for (const type of ['coilcrab', 'electro-dragon-evolution', 'electro-wizard', 'electro-wizard-hero']) {
    test(mode + ' / ' + type + ' hits a second eligible enemy', () => {
      const w = arena(mode);
      w.addEntity(type, 0, 0, 5);
      const a = dummy(w, 0, 3.5), b = dummy(w, 3, 3.5);
      run(w, 8);
      assert.ok(a.hp < a.maxHp);
      assert.ok(b.hp < b.maxHp, 'second target took zero damage');
    });
  }

  test(mode + ' / Little Prince summons his Guardian forward on both sides', () => {
    const offsets = [0, 1].map(team => {
      const w = arena(mode), sign = teamSign(team);
      const e = w.addEntity('little-prince', team, 5, sign * 6);
      assert.ok(w.activateAbility(team, e.id));
      return (e.z - w.entities.find(v => v.type === 'ability-guardian').z) * sign;
    });
    assert.deepEqual(offsets, [1, 1]);
  });

  test(mode + ' / Wizard Hero returns to ground height after flight', () => {
    for (const team of [0, 1]) {
      const w = arena(mode), e = w.addEntity('wizard-hero', team, 3, 7 * teamSign(team));
      assert.ok(w.activateAbility(team, e.id));
      run(w, 3.5 - SIM_DT);
      assert.ok(e.flying && e.y > 0);
      w.step();
      for (const world of [w, onlineView(w, 0), onlineView(w, 1)]) {
        const wizard = world.getEntity(e.id);
        assert.equal(wizard.flying, false);
        assert.equal(wizard.y, 0);
      }
      w.step();
      assert.equal(e.py, 0);
    }
  });

  test(mode + ' / transformed Cannon Cart blocks the same placement tile on client and server', () => {
    const w = arena(mode);
    const cart = w.addEntity('cannon-cart', 0, 4, 5);
    cart.hp = cart.maxHp * .45;
    w.players[0].hand[0] = 'warden';
    run(w, .2);
    assert.equal(cart.kind, 'building');
    const tile = world => {
      const m = world.canPlay(0, 0, 4, 5);
      assert.ok(m.ok);
      return [m.x, m.z];
    };
    assert.deepEqual(tile(onlineView(w, 0)), tile(w));
  });

  test(mode + ' / Mirror repeats the paid Spirit Empress form for one extra elixir', () => {
    const w = arena(mode), p = w.players[0];
    p.hand[0] = 'spirit-empress';
    p.hand[1] = 'mirror';
    p.aether = 10;
    assert.ok(w.playCard(0, 0, 4, 6));
    const paid = 10 - p.aether;
    const m = w.canPlay(0, 1, -4, 6);
    assert.deepEqual([m.cost, m.deployment.unit], [paid + 1, w.entities.at(-1).type]);
  });

  test(mode + ' / evolved Musketeer uses configured sniper range for her opening shot', () => {
    const w = arena(mode), e = w.addEntity('musketeer-evolution', 0, 5, 5);
    const target = dummy(w, 5, -5);
    assert.ok(e.def.range < 10 && e.def.sniper.range >= 10);
    run(w, 2.5);
    assert.ok(target.hp < target.maxHp, 'no shot at ten tiles');
  });
}

for (const tier of ['rare', 'legendary']) {
  test('Chaos / ' + tier + ' Skywatch lets Bomber hit a flying enemy', () => {
    const w = arena('chaos');
    modified(w, 'slingtoad', tier);
    const t = dummy(w, 5, 4, 'minion');
    run(w, 3.9);
    assert.ok(t.hp < t.maxHp, 'air target took zero damage');
  });
  test('Chaos / ' + tier + ' Rune Giant heals without attacking', () => {
    const w = arena('chaos');
    const giant = modified(w, 'rune-giant', tier);
    const ally = w.addEntity('warden', 0, 4, 6);
    ally.hp -= 500;
    const before = ally.hp;
    run(w, 3.2);
    assert.ok(Math.hypot(giant.x - ally.x, giant.z - ally.z) < 3.5);
    assert.equal(ally.hp - before, 110);
  });
}

for (const tier of [null, 'epic', 'legendary']) {
  test('Chaos / ' + (tier ?? 'unmodified') + ' evolved Mortar still summons its Goblin', () => {
    const w = arena('chaos');
    const mortar = modified(w, 'mortar-evolution', tier, 3);
    run(w, 8);
    assert.ok(mortar.attacks > 0);
    const spawned = w.drainEvents().filter(e => e.type === 'spawn').map(e => e.entType);
    if (tier) assert.ok(spawned.includes('bat'));
    assert.ok(spawned.includes('goblin'), spawned.join(', '));
  });
}

// Use the same local Three.js module as index.html, without a browser or GPU.
const map = registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== 'three') return next(specifier, context);
    return { url: new URL('../assets/vendor/three/build/three.module.min.js', import.meta.url).href, shortCircuit: true };
  },
});
const { Scene } = await import('three');
const { Fx } = await import('../js/render/fx.js');
const { createEntityView, createGhostView } = await import('../js/render/models/index.js');
const { UNIT_BUILDERS } = await import('../js/render/models/registry.js');
const { IDLE_STATE } = await import('../js/render/models/kit.js');
map.deregister();

test('Unit models and placement previews have finite transforms for both teams', t => {
  const warnings = t.mock.method(console, 'warn', () => {});
  function check(root, name) {
    root.updateMatrixWorld(true);
    root.traverse(obj => assert.ok(obj.matrixWorld.elements.every(Number.isFinite), name));
  }
  for (const team of [0, 1]) {
    for (const [type, u] of Object.entries(UNITS)) {
      assert.ok(UNIT_BUILDERS[type] || UNIT_BUILDERS[u.model], type);
      const v = createEntityView(type, team);
      for (const state of ['deploy', 'idle', 'move', 'attack', 'dash', 'dead']) {
        v.update(SIM_DT, { ...IDLE_STATE, time: 1, state, attackT: .15, deployFrac: .5, moveSpeed: 1.2 });
        check(v.root, type);
      }
      v.dispose();
    }
    for (const card of CARDS.filter(c => c.unit)) {
      const preview = createGhostView(card, team);
      assert.ok(preview.children.length > 0, card.id);
      check(preview, card.id);
    }
  }
  assert.deepEqual(warnings.mock.calls.map(call => call.arguments[0]), []);
});

test('Each card has a cue when audio clips are unavailable', () => {
  const audio = new AudioEngine();
  audio.ctx = {};
  let cues = 0;
  audio.tone = ({ freq }) => { assert.ok(Number.isFinite(freq)); cues++; };
  audio.play = () => { cues++; };
  for (const c of CARDS) {
    cues = 0;
    audio.handleEvents([{ type: 'cardPlayed', cardId: c.id, team: 0, x: 5 }], null, 0);
    assert.ok(cues > 0, c.id);
  }
});

for (const c of CARDS.filter(c => c.ability?.cast)) {
  test(c.name + ' casts without invalid ground effect coordinates', () => {
    const fx = new Fx({ scene: new Scene(), quality: 'low' });
    try {
      for (const mode of MODES) for (const team of [0, 1]) {
        const w = arena(mode), sign = teamSign(team);
        const caster = w.addEntity(c.unit, team, 3, sign * 6, { cardId: c.id });
        assert.ok(w.activateAbility(team, caster.id));
        const grab = c.family === 'barbarian-king';
        function check(world, x, z) {
          fx.dF.n = 0;
          fx.syncPending(world, 0, SIM_DT, .5);
          assert.equal(fx.dF.n, 1);
          assert.equal(fx.dF.x[0], x);
          assert.equal(fx.dF.z[0], z - (grab ? sign * 2 : 0));
          assert.equal(fx.dF.r0[0], grab ? 5.5 : 1.5);
          assert.ok(Number.isFinite(fx.dF.a[0]));
        }
        caster.x = 5;
        caster.z = sign * 4;
        check(w, 4, sign * 5);
        for (const side of [0, 1]) {
          const view = onlineView(w, side);
          const model = view.getEntity(caster.id);
          model.drawX = 4.5;
          model.drawZ = sign * 4.5;
          check(view, model.drawX, model.drawZ);
        }
        w._kill(caster);
        w.step();
        for (const world of [w, onlineView(w, team)]) {
          fx.dF.n = 0;
          fx.syncPending(world, 0, SIM_DT);
          assert.equal(fx.dF.n, 0);
        }
      }
    } finally { fx.dispose(); }
  });
}
