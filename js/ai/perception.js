// All tactical decisions, including the learned policy, use the same delayed view.
// A formation is noticed as one play. Deposits, new spells and abilities cannot
// bypass reaction time by consulting the other player's hand or current balance.
import { CARD_BY_ID } from '../data/cards.js';
import { MATCH, elixirGain } from '../config.js';
import { CARD_INFO } from './cardinfo.js';

export class Perception {
  constructor() {
    this.seen = new Set();
    this.arrivals = new WeakMap();
    this.rotation = new Map();
    this.airCounters = new Set();
    this.swarmCounters = new Set();
    this.spotted = 0;
    this.balance = MATCH.AETHER_START;
    this.last = 0;
    this.serial = 0;
  }

  // Four more plays have to pass before the opponent can play this family again.
  outOfCycle(family) {
    const last = this.rotation.get(family);
    return last !== undefined && this.spotted - last < MATCH.HAND_SIZE;
  }

  // A player may know several answers. Seeing one spent is no guarantee
  // the others are gone. Unseen cards never count as known counters.
  windowOpen(counters) {
    if (!counters.size) return false;
    for (const family of counters) if (!this.outOfCycle(family)) return false;
    return true;
  }

  read(bot) {
    const { world:w, team, foe, p } = bot;
    const now = bot.now;
    const notice = (object, born) => {
      let at = this.arrivals.get(object);
      if (at === undefined) {
        const hesitation = bot.rand() < p.hesitate ? bot.range([.22,.58]) : 0;
        at = born + bot.range(p.reaction) + hesitation;
        this.arrivals.set(object, at);
      }
      return at;
    };
    this.balance = Math.min(MATCH.AETHER_MAX, this.balance + elixirGain(w.time - this.last, w.phase));
    this.last = w.time;
    const history = w.recentPlays[foe];
    for (const play of history) {
      if (play.number <= this.spotted) continue;
      if (now < notice(play,play.time)) break;
      this.spotted = play.number;
      this.balance = Math.max(0, this.balance - play.cost);
      const family = CARD_BY_ID[play.cardId].family;
      const info = CARD_INFO[play.cardId];
      this.rotation.set(family,play.number);
      if (info.hitsAir && !info.kamikaze) this.airCounters.add(family);
      if (info.spell && info.cost <= 4 && (info.spell.damage || info.spell.dps)) this.swarmCounters.add(family);
    }
    const reactionTo = (e, born) => {
      const play = history.find(r => r.cardId === e.cardId && Math.abs(r.time - born) < .001);
      return play ? (play.number <= this.spotted ? play.time : Infinity) : notice(e,born);
    };
    const visible = new Set();
    const entities = w.entities.filter(e => {
      if (!e.alive || e.state === 'getaway') return false;
      if (e.team === team || e.kind === 'tower') return true;
      if (now < reactionTo(e,e.bornAt)) return false;
      visible.add(e.id);
      if (!this.seen.has(e.id)) ++this.serial;
      return true;
    });
    this.seen = visible;
    const pending = w.pending.filter(e => e.team === team ||
      now >= reactionTo(e, w.time - Math.max(0,(e.delay ?? e.duration ?? 0) - e.timeLeft)));
    // A zone can begin before a quick spell has been noticed. Do not let
    // the forecast branch see its hit list until the same reaction delay.
    const observed = e => {
      if (e.team === team) return true;
      const play = history.findLast(r => r.cardId === e.cardId && r.time <= w.time);
      return !play || play.number <= this.spotted;
    };
    const zones = w.zones.filter(observed), rollers = w.rollers.filter(observed);
    // A projectile from a new attacker must not reveal it to the search early.
    const projectiles = w.projectiles.filter(p => {
      const source = w.getEntity(p.sourceId);
      return p.team === team || !source || source.kind === 'tower' || visible.has(p.sourceId);
    });
    return { entities, pending, zones, rollers, projectiles, seen:visible, elixir:p.tracksAether ? this.balance : 5 };
  }
}
