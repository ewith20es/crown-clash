import { MATCH } from '../config.js';
import { Rng } from './rng.js';
import { TIERS, unpackModifier } from '../data/modifiers.js';

// Elapsed battle time, Common cutoff, cumulative Common + Rare cutoff.
// The last pick is four seconds into this game's one-minute overtime.
export const ROUNDS = [
  [4, .90, 1], [49, .20, 1], [94, 0, .50], [154, 0, .20], [MATCH.REGULAR_TIME + 4, 0, 0],
];
const WINDOW = 7;

export function newChaos() {
  return { round: 0, next: ROUNDS[0][0], remaining: 0, options: [], upgrades: {}, first: null };
}

function deal(world, p) {
  const c = p.chaos;
  const [, common, rare] = ROUNDS[c.round];
  // Separate draw stream from combat. Each side rolls its own two rarities.
  const rng = new Rng(world.seed + 31 * c.round + 7919 * p.team);
  const shown = world.shownModifiers[p.team];
  const pool = p.deck.filter(id => !c.upgrades[id]);
  for (let i = 0; i < 2; i++) {
    const roll = rng.next();
    const tier = TIERS[roll < common ? 0 : roll < rare ? 1 : 2];
    const choices = pool.map(id => id + ':' + tier).filter(key => !shown.has(key));
    const key = rng.pick(choices);
    shown.add(key);
    c.options.push(key);
  }
  c.round++;
  if (c.round === 4) c.upgrades[c.first] = 'legendary';
  c.next = ROUNDS[c.round]?.[0] ?? null;
  c.remaining = WINDOW;
}

export function openRound(world) {
  const next = world.players[0].chaos.next;
  if (next == null || world.phase === 'ended' || world.time + 1e-6 < next) return;
  world.choiceTime = WINDOW;
  for (const p of world.players) deal(world, p);
}

export function pickUpgrade(world, team, round, key) {
  const c = world.players[team]?.chaos;
  if (!c?.remaining || world.phase === 'ended' || round !== c.round || !c.options.includes(key)) return false;
  const { id, tier } = unpackModifier(key);
  c.first ??= id;
  c.upgrades[id] = tier;
  c.options = [];
  if (world.players.every(p => !p.chaos.options.length)) {
    for (const p of world.players) p.chaos.remaining = 0;
    world.choiceTime = 0;
  }
  return true;
}

// Choice time consumes wall-clock steps but never simulation ticks.
export function stepChoice(world, dt) {
  world.choiceTime = Math.max(0, world.choiceTime - dt);
  for (const p of world.players) {
    const c = p.chaos;
    if (!c.options.length) continue;
    if (world.choiceTime < 1e-6) pickUpgrade(world, p.team, c.round, c.options[0]);
    else if (world.botTeams.includes(p.team) && world.choiceTime <= WINDOW - 1) {
      const score = key => {
        const { id, tier } = unpackModifier(key);
        return TIERS.indexOf(tier) * 3 + (p.hand.includes(id) ? 2 : p.next === id ? 1 : 0);
      };
      const [left, right] = c.options;
      pickUpgrade(world, p.team, c.round, score(left) >= score(right) ? left : right);
    }
  }
  for (const p of world.players) p.chaos.remaining = Math.ceil(Math.max(0, world.choiceTime - 1e-6));
}
