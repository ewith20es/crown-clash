import { Bot } from './bot.js';
import { readBoard, actionFeatures } from './action-features.js';
import { embed, score } from './network.js';
import { policy } from './trained-policy.js';

// Learn preferences among legal tactical alternatives. Keep the network's
// influence bounded so even a personalized head respects a forced finish.
export class NeuralRival extends Bot {
  constructor(world, team, options = {}) {
    super(world, team, { ...options, difficulty:'neural' });
    this.model = options.model ?? policy;
    this.head = options.head;
    if (this.model.tactics) {
      const { pushAt, defendAt } = this.model.tactics;
      this.p = { ...this.p, pushAt:this.p.pushAt*.8 + pushAt*.2, defendAt:Math.min(1,defendAt) };
    }
  }

  choices() {
    // The offline trainer also asks for choices without going through think.
    if (!this.view || this.sampleTick !== this.world.tick) this.perceive();
    const moves = super.choices();
    const board = readBoard(this.world,this.team,this.view.entities);
    const advice = moves.reduce((a,b) => a.prior >= b.prior ? a : b);
    for (const m of moves) {
      m.advised = m === advice;
      m.features = actionFeatures(board,m.card,m.cost,m.x,m.z);
    }
    advice.prior += (this.model.tactics?.adviceBonus || 0)*.25;
    return moves;
  }

  perceive() {
    super.perceive();
    this.sampleTick = this.world.tick;
  }

  choose() {
    const moves = this.choices();
    for (const m of moves) {
      const value = score(this.model,embed(this.model,m.features),this.head);
      m.prior += .85*Math.tanh(value);
    }
    return moves.reduce((a,b) => a.prior >= b.prior ? a : b);
  }
}

export function createRival(world, team, options = {}) {
  return options.difficulty === 'neural' ? new NeuralRival(world,team,options) : new Bot(world,team,options);
}
