import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { UNITS, CARDS } from '../js/data/cards.js';
import { SIM_DT, UNIT_VISUAL_SCALE } from '../js/config.js';
import { World } from '../js/sim/world.js';
import { encodeUpdate, decodeUpdate } from '../js/game/match-codec.js';
import { OnlineWorld } from '../js/game/online-world.js';
import { Overlay } from '../js/render/overlay.js';

// Match the page import map without installing a second copy of Three.js.
const three = new URL('../assets/vendor/three/build/three.module.min.js', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(id, context, next) {
    return id === 'three' ? { url: '${three.href}', shortCircuit: true } : next(id, context);
  }`));
const { Scene } = await import('three');
const { createEntityView, createGhostView, listModelTypes } = await import('../js/render/models/index.js');
const { ICON_BUILDERS } = await import('../js/render/models/registry.js');
const { IDLE_STATE, setModelQuality } = await import('../js/render/models/kit.js');
const { Fx } = await import('../js/render/fx.js');
const presets = ['low', 'medium', 'high'];
const spells = CARDS.filter(c => c.type === 'spell');

function checkPose(root, label) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    assert.ok(o.matrixWorld.elements.every(Number.isFinite), label);
    if (o.isMesh) {
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      assert.ok(Number.isFinite(g.boundingSphere.radius) && g.boundingSphere.radius > 0, label);
      assert.ok(o.material, label);
    }
  });
}

test('all forms build, animate and preview on both teams in every preset', () => {
  assert.deepEqual(listModelTypes().sort(), Object.keys(UNITS).sort());
  const totals = [];
  for (const quality of presets) {
    setModelQuality(quality);
    let triangles = 0;
    for (const team of [0, 1]) {
      for (const [type, u] of Object.entries(UNITS)) {
        const v = createEntityView(type, team);
        const label = [quality, type, team].join(' ');
        assert.doesNotMatch(v.def.key, /placeholder/, label);
        assert.equal(v.type, type, label);
        assert.equal(v.kind, u.kind, label);
        assert.equal(v.flying, !!u.flying, label);
        assert.equal(v.radius, u.radius, label);
        assert.ok(v.def.tris > 0 && v.height > 0, label);
        triangles += v.def.tris;
        if (u.kind === 'unit') v.root.scale.setScalar(UNIT_VISUAL_SCALE);
        if (u.flying) v.root.position.y = 2.4;
        for (const state of [
          { deployFrac: .4 }, { moveSpeed: 1.6, charged: true }, { attackT: .3, aimYaw: 1, beam: true },
          { frozen: true }, { shieldFrac: 0, casting: .5 }, { cloaked: true }, {},
        ]) {
          v.update(SIM_DT, { ...IDLE_STATE, time: 1.3, ...state });
          checkPose(v.root, label);
          if (u.flying) assert.ok(Math.abs(v.shadow.matrixWorld.elements[13] - .03) < 1e-5, label);
        }
        v.dispose();
      }
      for (const card of CARDS) {
        if (card.spell) {
          const icon = ICON_BUILDERS[card.id](team);
          assert.ok(icon.children.length, card.id);
          checkPose(icon, card.id);
        } else {
          const ghost = createGhostView(card,team);
          assert.ok(ghost.children.length, card.id);
          ghost.traverse(o => { if (o.isMesh) assert.ok(o.material.transparent, card.id); });
        }
      }
    }
    totals.push(triangles);
  }
  assert.ok(totals[0] < totals[1] && totals[1] < totals[2]);
});

test('special forms keep the right chassis instead of borrowing an unrelated fallback', () => {
  for (const [type,base] of [['cannon-evolution','cannon'],['goblin-cage-evolution','goblin-cage'],
    ['ice-spirit-evolution','ice-spirit'],['tombstone-hero','tombstone'],['skeleton-barrel-evolution','skeleton-barrel'],
    ['battle-ram-evolution','battle-ram'],['goblin-drill-evolution','goblin-drill'],
    ['furnace-evolution','furnace'],['royal-hogs-evolution','royal-hogs']]) {
    const v = createEntityView(type,0), plain = createEntityView(base,0);
    if (type === 'royal-hogs-evolution') {
      assert.ok(v.parts.left && v.parts.right && v.parts.legL && v.parts.legR);
    } else assert.equal(v.def, plain.def);
    assert.ok(v.root.children.length > plain.root.children.length);
    plain.dispose();
    v.dispose();
  }
});

function checkBuffers(fx) {
  assert.ok(!fx.warned && !fx.warnedSync && !fx.warnedUpdate);
  for (const mesh of fx.root.children) {
    if (!mesh.visible) continue;
    if (mesh.isInstancedMesh) {
      assert.ok(mesh.instanceMatrix.array.subarray(0, mesh.count*16).every(Number.isFinite),mesh.name);
    } else for (const a of Object.values(mesh.geometry.attributes)) {
      if (a.isInstancedBufferAttribute) assert.ok(a.array.subarray(0,mesh.geometry.instanceCount*a.itemSize).every(Number.isFinite));
    }
  }
}

test('spell flights, impacts and zones stay finite through resolution in all three presets', () => {
  for (const quality of presets) {
    setModelQuality(quality);
    const scene = new Scene(), fx = new Fx({ scene,quality });
    for (const card of spells) {
      const w = new World(), p = w.players[0];
      p.aether = 10;
      p.hand[0] = card.id;
      p.deck = p.deck.slice();
      p.deck[card.variant === 'hero' ? 1 : 0] = card.id;
      if (card.cycles) p.cycles[card.id] = card.cycles;
      if (card.family === 'mirror') p.lastCard = 'rocket';
      w.addEntity('warden', 1, 3, 5);
      w.addEntity('scout', 0, 3, 5);
      assert.ok(w.playCard(0,0,3,5),card.id);
      fx.reset();
      const visible = new Set();
      const duration = (card.family === 'mirror' ? 1.5 : card.spell.delay) + 1.12;
      while (w.time < duration) {
        fx.handleEvents(w.drainEvents(),w);
        fx.sync(w,.5,w.time);
        fx.update(SIM_DT,w.time);
        for(const [key,mesh] of fx.props.meshes) if(mesh.visible && mesh.count) visible.add(key);
        if(w.tick%7===0) checkBuffers(fx);
        w.step();
      }
      checkBuffers(fx);
      const expected = card.family === 'mirror' ? 'rocket' : card.baseId || card.id;
      if (!['jolt','skyfork'].includes(expected)) assert.ok(visible.has(expected),card.id+' '+[...visible]);
    }
    fx.reset();
    for (const mesh of fx.props.meshes.values()) assert.equal(mesh.count,0);
    fx.dispose();
    assert.equal(scene.children.length,0);
  }
});

test('multiplayer retains the identity of simultaneous rolling and area spells', () => {
  const w = new World();
  for(const id of ['earthquake','goblin-curse','barbarian-barrel','rockslide']) {
    w.players[0].hand[0] = id;
    w.players[0].aether = 10;
    assert.ok(w.playCard(0,0,3,4));
  }
  for(let i=0;i<18;i++) w.step();
  const packet = encodeUpdate(w, 0, {live:true,seq:0,cursor:0,events:[]}, 1);
  const view = new OnlineWorld();
  view.apply(decodeUpdate(JSON.parse(JSON.stringify(packet.wire))).packet.frame);
  const fx = new Fx({ scene:new Scene(),quality:'low' });
  fx.sync(view,.5,view.time);
  fx.update(SIM_DT,view.time);
  checkBuffers(fx);
  for(const id of ['earthquake','goblin-curse','barbarian-barrel','rockslide']) assert.ok(fx.props.meshes.get(id)?.visible,id);
  fx.dispose();
});

test('a damaged building uses its rendered height for the health bar', () => {
  const w = new World(), e = w.addEntity('inferno-tower',0,1,4);
  const v = createEntityView(e.type,e.team);
  e.hp--;
  let sampled;
  const overlay = new Overlay({getContext:()=>null},{worldToScreen(x,y,z,p){ sampled=y; p.behind=true; }});
  overlay._gather(w,1,SIM_DT,1,new Map([[e.id,{view:v}]]));
  assert.equal(sampled,v.height+.35);
  v.dispose();
});
