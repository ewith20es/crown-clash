// Aether Spires — model factory: the public API of js/render/models/.
// Importing the model files registers their builders (side effects); everything without a real
// model falls back to kit.placeholderView().

import * as THREE from 'three';
import { ARENA } from '../../config.js';
import { cardFormation } from '../../data/formations.js';
import { UNITS, CARD_BY_ID } from '../../data/cards.js';
import { UNIT_BUILDERS, registerUnit, baseModel } from './registry.js';
import { placeholderView, material, IDLE_STATE, defineModel, staticGroup } from './kit.js';
import { ruinView } from './structures.js';
import './royale.js';
import './royale-extra.js';
import './workshop.js';
import './creatures.js';

export { renderCardThumbs } from './thumbs.js';

// Some older simulation model IDs point to a different family (e.g. Cannon -> Tesla).
// Prefer the actual base card. Keep the form's own identity for shadows, ghosts and animation.
for (const [type,u] of Object.entries(UNITS)) {
  if (!u.variant || UNIT_BUILDERS[type]) continue;
  const base = baseModel(u);
  const build = UNIT_BUILDERS[base];
  if (build) registerUnit(type, team => build(team, type));
}

function markSpecial(view, type) {
  const unit = UNITS[type];
  const kind = unit?.variant || (unit?.ability ? 'hero' : null);
  if (!kind) return view;
  const evo = kind === 'evolution';
  const color = evo ? 0xd879ff : 0xffd16a;
  // A single shared mesh instead of a separate draw call for each shard.
  const def = defineModel('aura:'+kind,m => {
    const b = m.part('aura').glow;
    b.torus(1,.036,color,{seg:28,tube:4});
    b.ring(3,g => g.crystal(.116,.394,color,{at:[0,.119,1],sides:4,c2:evo?0x7213c9:0xe0740f}));
  });
  const aura = staticGroup(def,{cast:false,receive:false});
  const r = unit.kind==='building' ? 1.19 : Math.max(.35, unit.radius*1.19);
  aura.scale.set(r,.861,r);
  view.root.add(aura);
  // Elevated fittings stay visible on large buildings and flyers when their footprint is hidden.
  if (unit.variant && !view.parts.torso) {
    const trim = defineModel('regalia:'+type,m => {
      const b = m.part('gems').paint;
      const h = view.def.height;
      const width = unit.kind==='building' ? .66 : Math.min(.51,h*.232);
      for (const side of [-1,1]) {
        const at = [side*width,h*.769,-.06];
        b.tube([[0,h*.46,-.09],[side*width*.78,h*.521,-.09],[side*width,h*.69,-.06]],
          [width*.24,width*.196,width*.179],evo?0x55326e:0xd68a23);
        b.crystal(width*.331,h*.326,color,{at,rot:[-.18,0,-side*.511],c2:evo?0x4a157a:0xdf6519,bright:1.47});
        b.ball(width*.429,h*.066,width*.42,evo?0x613977:0xffbe31,{at:[at[0],at[1]-h*.079,at[2]]});
      }
    });
    view.body.add(staticGroup(trim,{cast:false,receive:false}));
  }
  const update = view.update.bind(view);
  view.update = (dt, state = IDLE_STATE) => {
    update(dt, state);
    aura.rotation.y = state.time * .65;
    aura.position.y = .08 + Math.sin(state.time * 3) * .025;
  };
  return view;
}

/** EntityView for any UNITS type (placeholder when the type has no model). Never throws. */
export function createEntityView(type, team) {
  const t = team === 1 ? 1 : 0;
  const key = UNIT_BUILDERS[type] ? type : UNITS[type]?.model;
  const b = UNIT_BUILDERS[key];
  if (b) {
    try {
      const v = b(t);
      if (v && v.root && typeof v.update === 'function') return markSpecial(v, type);
    } catch (e) {
      console.warn(`[models] ${type} failed to build; using a placeholder`, e);
    }
  }
  return placeholderView(type, t);
}

function ghostRoot(v, team) {
  if (typeof v.toGhost === 'function') return v.toGhost();
  const gm = material(team === 1 ? 'ghost1' : 'ghost0');
  v.root.traverse((o) => {
    if (o.isMesh) { o.material = gm; o.castShadow = false; o.receiveShadow = false; }
  });
  return v.root;
}

/** Translucent, static deploy preview of a card (an empty Group for spells or unknown ids). */
export function createGhostView(cardOrId, team) {
  const group = new THREE.Group();
  const card = typeof cardOrId === 'string' ? CARD_BY_ID[cardOrId] : cardOrId;
  if (!card || card.type === 'spell' || !card.unit) return group;
  const t = team === 1 ? 1 : 0;
  for (const o of cardFormation(card, t, 0)) {
    try {
      const v = createEntityView(o.unit, t);
      v.update(0, IDLE_STATE);
      const root = ghostRoot(v, t);
      root.position.set(o.x, UNITS[o.unit].flying ? ARENA.FLY_HEIGHT : 0, o.z);
      root.rotation.y = t === 0 ? Math.PI : 0;
      group.add(root);
    } catch (e) {
      console.warn(`[models] ghost for ${card.id} failed`, e);
    }
  }
  return group;
}

/** Rubble left where a tower fell: type 'spire' | 'citadel'. */
export function createRuinView(type, team) {
  try {
    return ruinView(type === 'citadel' ? 'citadel' : 'spire', team === 1 ? 1 : 0);
  } catch (e) {
    console.warn('[models] ruin failed', e);
    return new THREE.Group();
  }
}

/** Types that have a real (non-placeholder) model. */
export function listModelTypes() {
  return Object.keys(UNIT_BUILDERS).filter((k) => Object.prototype.hasOwnProperty.call(UNITS, k));
}
