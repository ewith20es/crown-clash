// Aether Spires — model registry. Model files register their builders here as a side effect of
// being imported; the factory looks them up by unit type / card id.

import { CARDS } from '../../data/cards.js';

/** Unit type to builder(team, form) returning an EntityView. */
export const UNIT_BUILDERS = {};

// The simulation's legacy 'model' may name an unrelated rig. Match the
// corresponding base card first, including families with older internal IDs.
const families = new Map(CARDS.filter(c => c.variant === 'base' && c.unit).map(c => [c.family,c.unit]));
export function baseModel(unit) {
  return families.get(unit.family) ?? unit.model;
}

export function registerUnit(type, builder) {
  UNIT_BUILDERS[type] = builder;
}

/** cardId → builder(team) → THREE.Object3D posed for a portrait (spell card art) */
export const ICON_BUILDERS = {};

export function registerIcon(cardId, builder) {
  ICON_BUILDERS[cardId] = builder;
}
