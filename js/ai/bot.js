// Decisions travel through the player's own canPlay/playCard/activateAbility APIs.
// Observation, position evaluation and the input clock are separate so a more
// capable policy never gets earlier information or extra actions.
import { CARD_BY_ID } from '../data/cards.js';
import { teamSign, enemyOf } from '../config.js';
import { CARD_INFO, cardInfo } from './cardinfo.js';
import { PROFILES } from './profiles.js';
import { Rng } from '../sim/rng.js';
import { goldenKnightTargets } from '../sim/collection-mechanics.js';
import { Perception } from './perception.js';
import { readLanes, attack, defend, intercept } from './tactics.js';
import { spellPlay, finishers } from './spell-tactics.js';
import { forecast } from './forecast.js';

function usefulAbility(bot, hero) {
  const {world:w,view,p,foe} = bot;
  const a = hero.def.ability;
  const targets = view.entities.filter(e => e.team === foe);
  const units = targets.filter(e => e.kind === 'unit');
  const nearby = (r,all=false) => (all ? targets : units).filter(e =>
    Math.hypot(e.x-hero.x,e.z-hero.z)-e.radius <= r);
  const attacking = hero.state === 'attack' && targets.some(e => e.id === hero.targetId);
  const underFire = targets.some(e => e.state === 'attack' && e.targetId === hero.id);
  switch (a.family) {
    case 'golden-knight': {
      const path = [...goldenKnightTargets(view,hero)];
      return p.chainDash ? path.length >= 2 || path[0]?.kind === 'tower' : path.some(e => e.kind === 'unit');
    }
    case 'barbarian-king': {
      const z = hero.z - bot.s*a.offset;
      let value = 0;
      for (const e of units) {
        if (Math.hypot(e.x-hero.x,e.z-z) <= a.radius+e.radius) value += Math.min(e.hp,a.damage)+(e.flying ? 150 : 70);
      }
      return value >= 520;
    }
    case 'giant': return nearby(2.5).some(e => !e.flying);
    case 'boss-bandit': return underFire && hero.hp < hero.maxHp*.56 && !attacking;
    case 'mighty-miner': return nearby(3).length >= 2 && !hero.beam;
    case 'monk': return underFire;
    case 'musketeer': return attacking || nearby(2).length > 0;
    case 'ice-wizard':
    case 'valkyrie': return nearby(2.5,true).some(e => !e.frozen && e.active);
    case 'mini-pekka': return attacking && (hero.hp < .78*hero.maxHp || w.getEntity(hero.targetId)?.kind === 'tower');
    case 'ice-golem':
    case 'goblinstein': return nearby(4,true).length > 0;
    case 'archer-queen': return attacking || underFire || nearby(5).length > 0 ||
      view.entities.some(e => e.team === hero.team && e.type === 'sneaky-archer' &&
        e.escortId === hero.escortId && e.state === 'attack');
    default: return attacking || underFire || nearby(3).length > 0;
  }
}

export class Bot {
  constructor(world,team,opts={}) {
    this.world = world;
    this.team = team;
    this.foe = enemyOf(team);
    this.s = teamSign(team);
    this.p = PROFILES[opts.difficulty] || PROFILES.normal;
    const rng = new Rng((opts.seed | 0)*2654435761 + team*97 + 13);
    this.rand = () => rng.next();
    this.thinkT = this.range([1.1,2.35]);
    this.lastPlay = -99;
    this.gap = 0;
    this.intent = null;
    this.inputDelay = 0;
    this.pushLane = this.rand() < .5 ? -1 : 1;
    this.memory = new Perception();
    this.towerAttackers = new Map();
    // Some players lead with a low-risk opening. Others bank nearly a full bar.
    this.openingAt = this.rand() < .35 ? this.range([7.25,8.4]) : this.range([8.45,9.45]);
    this.reviewAt = 0;
  }

  get now() { return this.world.time; }
  range([lo,hi]) { return lo+(hi-lo)*this.rand(); }
  depth(z) { return this.s*z; }
  opponentAether() { return this.view?.elixir ?? 5; }

  perceive() {
    this.view = this.memory.read(this);
    this.lanes = readLanes(this);
    this.danger = this.lanes.some(l => l.risk >= this.p.defendAt);
    this.baitOpen = this.p.tracksAether && this.memory.windowOpen(this.memory.swarmCounters);
    this.airOpen = this.p.tracksAether && this.memory.windowOpen(this.memory.airCounters);
  }

  update(dt) {
    if (this.world.phase === 'ended' || this.world.choosing) return;
    this.thinkT -= dt;
    try {
      if (this.intent) {
        if (this.now >= this.intent.at) this.commit();
        return;
      }
      if (this.thinkT > 0) return;
      this.thinkT = this.range(this.p.think);
      this.think();
    } catch (error) {
      if (!this.warned) { this.warned=true; console.warn('[bot] decision failed',error); }
    }
  }

  // A play in progress keeps its aim even if the opponent dodges or deploys
  // another unit. The normal rules can still reject an invalid input.
  commit() {
    const action = this.intent;
    this.intent = null;
    const {world:w,team} = this;
    if (action.ability !== undefined) {
      if (w.activateAbility(team,action.ability)) this.record('ability');
    } else if (w.players[team].hand[action.index] === action.id &&
      w.playCard(team,action.index,action.x,action.z)) {
      this.record(action.reason);
      if (['push','build','punish','counter'].includes(action.reason)) this.pushLane = Math.sign(action.x)||this.pushLane;
    }
  }

  record(reason) {
    this.lastPlay = this.now;
    this.lastAction = reason;
    const urgent = this.lanes.some(l => l.eta < 1.75 && l.risk > .5);
    this.gap = this.range(this.p.gap)*(urgent ? this.p.urgentGap : 1);
    this.reviewAt = 0;
  }

  hand() {
    const w = this.world, p = w.players[this.team], cards = [];
    for (const [index,id] of p.hand.entries()) {
      if (w.cardCost(this.team,CARD_BY_ID[id]) > p.aether+1e-6) continue;
      const move = w.canPlay(this.team,index,0,this.s*4);
      if (!move.ok) continue;
      const card = move.deployment;
      // Use the actual form available this cycle, including mirror and Chaos.
      const info = card === CARD_BY_ID[card.id] ? CARD_INFO[card.id] : cardInfo(card);
      cards.push({ index,info,cost:move.cost,card });
    }
    return cards;
  }

  choices() {
    const w = this.world, me = w.players[this.team];
    const cards = this.hand();
    const moves = new Map();
    const add = (c,x,z,prior,reason) => {
      const move = w.canPlay(this.team,c.index,x,z);
      if (!move.ok || !Number.isFinite(prior)) return;
      const key = [c.index,move.x,move.z].join('/');
      if ((moves.get(key)?.prior ?? -Infinity) >= prior) return;
      moves.set(key,{ index:c.index, card:c.card, cost:c.cost, x:move.x,z:move.z,prior,reason });
    };
    const wait = { index:-1, prior:0, reason:'hold' };
    if (!cards.length) return [wait];
    finishers(this,cards,add);
    if (![...moves.values()].some(m => m.prior > 70)) {
      for (const c of cards) {
        if (c.info.spell && !c.info.pod && c.info.spell.kind !== 'graveyard') spellPlay(this,c,add);
      }
      for (const lane of this.lanes) defend(this,lane,cards,add);
      intercept(this,cards,add);
      attack(this,cards,add);
      if (me.aether >= this.p.leakAt) {
        wait.prior = -3;
        // A spell-heavy hand still has a way to cycle at the cap.
        if (![...moves.values()].some(m => m.prior > 0)) {
          const target = this.lanes.reduce((a,b) => a.target.hp < b.target.hp ? a : b).target;
          for (const c of cards) {
            const s = c.info.spell;
            if (s && !s.ownSide && (s.crownDamage || s.crownDps)) add(c,target.x,target.z,-c.cost*.15,'cycle');
          }
        }
      }
      const responses = [...moves.values()].filter(m => m.reason === 'defend' || m.reason === 'stop');
      if (responses.length && this.p.search) {
        // Re-evaluate promptly on a newly spotted deployment. When nothing
        // changed and the previous search chose to wait, reuse that conclusion.
        const key = [this.memory.serial,me.hand.join(','),Math.floor(me.aether),w.phase].join('/');
        if (this.reviewAt > this.now && this.reviewKey === key) {
          for (const m of responses) m.prior = -10;
        } else {
          forecast(this,responses);
          this.reviewKey = key;
          this.reviewAt = this.now + (this.danger ? .52 : .85);
        }
      }
    }
    return [wait,...moves.values()];
  }

  choose() {
    const options = this.choices();
    options.sort((a,b) => b.prior - a.prior);
    if (options.length > 1 && options[0].prior < 30 && this.rand() < this.p.wrongCard) {
      return options[Math.floor(this.rand()*Math.min(4,options.length))];
    }
    return options[0];
  }

  think() {
    this.perceive();
    if (this.intent || this.now + this.p.input[0] - this.lastPlay < this.gap) return;
    const w = this.world;
    this.inputDelay = this.range(this.p.input);
    const at = this.now + this.inputDelay;
    const best = this.choose();
    // Skills and card placements share the same action lock. A winning shot
    // takes precedence over buffs, even with an ability ready in the same tick.
    if (best.prior < 30) {
      for (const a of w.abilities(this.team)) {
        if (a.ready && usefulAbility(this,w.getEntity(a.id))) {
          this.intent = { at, ability:a.id };
          return;
        }
      }
    }
    if (best.index < 0) return;
    const noisy = () => (this.rand()+this.rand()-1) * this.p.jitter;
    this.intent = {
      at, index:best.index, id:w.players[this.team].hand[best.index],
      x:best.x+noisy(), z:best.z+noisy(), reason:best.reason,
    };
  }
}
