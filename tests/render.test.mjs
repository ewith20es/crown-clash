import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { UNITS, CARDS } from '../js/data/cards.js';
import { SIM_DT, UNIT_VISUAL_SCALE } from '../js/config.js';
import { World } from '../js/sim/world.js';
import { encodeUpdate, decodeUpdate } from '../js/game/match-codec.js';
import { OnlineWorld } from '../js/game/online-world.js';
import { Overlay } from '../js/render/overlay.js';
import { attackTime, newMotion, reactToHit, sampleMotion, recoveryTime, exitPose } from '../js/render/motion.js';
import { BATTLE_FIT_BOX, fitBattle, projectBox } from '../js/render/env/camfit.js';

// Match the page import map without installing a second copy of Three.js.
const three = new URL('../assets/vendor/three/build/three.module.min.js', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(id, context, next) {
    return id === 'three' ? { url: '${three.href}', shortCircuit: true } : next(id, context);
  }`));
const { Scene } = await import('three');
const { createEntityView, createGhostView, listModelTypes } = await import('../js/render/models/index.js');
const { ICON_BUILDERS } = await import('../js/render/models/registry.js');
const { IDLE_STATE, setModelQuality, swing, impact } = await import('../js/render/models/kit.js');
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
          { attackT: .45, turn: .8, flinch: .4 }, { frozen: true }, { shieldFrac: 0, casting: .5 }, { cloaked: true }, {},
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

test('a real combat swing hits once, follows through and comes back to rest', () => {
  const w = new World({seed:19});
  const attacker = w.addEntity('warden',0,0,2);
  const target = w.addEntity('warden',1,0,1);
  const {windup,hitSpeed} = attacker.def;
  const motion = newMotion();
  let back = false, contacts = 0, recovering = false, settled = false;
  for (let i=0;i<Math.floor(hitSpeed/SIM_DT);i++) {
    w.step();
    const hit = w.drainEvents().some(e=>e.type==='impact' && e.sourceId===attacker.id);
    motion.release = hit;
    const state = [attacker.attackT,attacker.cooldown,target.hp];
    const t = attackTime(motion,attacker,SIM_DT,SIM_DT*.5);
    assert.deepEqual([attacker.attackT,attacker.cooldown,target.hp],state);
    if (hit) {
      assert.equal(attacker.attackT,-1);
      assert.equal(t,windup);
      assert.equal(swing(t,windup,hitSpeed),1);
      ++contacts;
    }
    if (!contacts) {
      assert.equal(impact(t,windup),0);
      if (swing(t,windup,hitSpeed)<-.4) back = true;
    } else if (t>windup) {
      assert.ok(t-windup < recoveryTime(windup,hitSpeed));
      recovering = true;
    } else if (t<0) settled = true;
  }
  assert.equal(contacts,1);
  assert.ok(back && recovering && settled);
});

test('cancelled windups stay cancelled, skipped network frames still produce one release', () => {
  const m = newMotion(), e = {def:{windup:.29,hitSpeed:1.2}, attackT:.27, cooldown:0};
  assert.ok(attackTime(m,e,SIM_DT,.09)<e.def.windup);
  e.attackT = -1;
  assert.equal(attackTime(m,e,SIM_DT,.08),-1);
  m.release=true;
  assert.equal(attackTime(m,e,SIM_DT,.1),.29);
  assert.ok(attackTime(m,e,SIM_DT,.1)>.29);
  e.frozen=1;
  const at = attackTime(m,e,SIM_DT,0);
  assert.equal(attackTime(m,e,.22,0),at);
  e.frozen=0;
  assert.equal(attackTime(m,e,.6,0),-1);
});

test('landing, step, flinch and exit effects are bounded and independent of the simulation', () => {
  const m=newMotion(), s={...IDLE_STATE,deployFrac:.2};
  sampleMotion(m,s,SIM_DT,0,false);
  s.deployFrac=.67;
  sampleMotion(m,s,SIM_DT,0,false);
  assert.ok(m.landed);
  s.deployFrac=1;
  s.moveSpeed=2;
  reactToHit(m,990,1000);
  sampleMotion(m,s,SIM_DT,.8,false);
  assert.ok(!m.landed && s.flinch>0 && s.flinch<=1.2 && s.turn>0);
  let steps=0;
  for(let i=0;i<30;i++) {
    sampleMotion(m,s,SIM_DT,0,false);
    if(m.step) steps++;
  }
  assert.equal(steps,3);
  assert.equal(s.flinch,0);
  for(const type of ['warden','spire','furnace']) {
    const v=createEntityView(type,0);
    const rec={view:v,x:3,y:0,z:2,kind:v.kind,motion:m,t:.14,base:1};
    for(const k of [0,.13,.5,1]) {
      exitPose(rec,k,false);
      checkPose(v.root,type);
      assert.ok(v.root.scale.y>0);
    }
    v.dispose();
  }
});

test('both ends of the playable field fit between the actual HUD bands', () => {
  for(const [width,height,top,bottom] of [[320,568,46,130],[390,844,52,138],
    [844,390,0,0],[1366,768,54,150],[1440,900,54,171],[1920,1080,54,182]]) {
    const f=fitBattle({width,height,top,bottom});
    const corners=projectBox(BATTLE_FIT_BOX,f.elev,f.dist,{x:0,y:0,z:0},32*Math.PI/180,width/height);
    assert.ok(!corners.behind && corners.minX>=-1 && corners.maxX<=1);
    assert.ok((1-corners.maxY)*height/2-f.offsetY>=top);
    assert.ok((1-corners.minY)*height/2-f.offsetY<=height-bottom);
  }
});

test('tapping a selected hand card keeps it armed until deployment or Escape', async () => {
  const { CardInput } = await import('../js/game/input.js');
  const input = Object.create(CardInput.prototype);
  let selected;
  Object.assign(input, {
    selected: 2, drag: { pointerId: 1, index: 2, reselect: true, moved: false },
    endDrag() { this.drag = null; },
    ui: { setSelected(index) { selected = index; }, hint() {} },
    audio: { play() {} },
    battle: { canPlayerAct: () => true, playCard: index => index === 2 },
    stage: { screenToGround: () => ({x:5,z:3}) },
  });
  input.onDragUp({ pointerId: 1, type: 'pointerup' });
  assert.equal(input.selected, 2);
  assert.equal(selected, 2);
  input.tryPlay(input.selected, 0, 0);
  assert.equal(input.selected, null);
  input.select(2);
  input.onKey({ key: 'Escape' });
  assert.equal(selected, null);
});
