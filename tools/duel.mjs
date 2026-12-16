// Compare two policies on the *same* simulation, swapping seats for each seed.
// node tools/duel.mjs master master 22 91000 ../previous-checkout
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { World } from '../js/sim/world.js';
import { createRival } from '../js/ai/neural-rival.js';
import { DIFFICULTIES } from '../js/ai/profiles.js';
import { DEFAULT_DECK, OPPONENTS } from '../js/data/cards.js';
import { SIM_DT } from '../js/config.js';

const [a = 'master', b = 'hard', count = '11', start = '47000', reference, mode = 'normal'] = process.argv.slice(2);
if (![a,b].every(d => DIFFICULTIES.includes(d)) || !Number.isSafeInteger(+count) || +count < 1
    || !Number.isSafeInteger(+start) || !['normal','chaos'].includes(mode)) throw Error('Invalid difficulty, pair count, seed or mode.');
const rival = reference && reference !== '-' ?
  (await import(pathToFileURL(resolve(reference, 'js/ai/neural-rival.js')))).createRival : createRival;
const decks = [{id:'starter', deck:DEFAULT_DECK}, ...OPPONENTS];
const summary = () => ({ wins:0, losses:0, draws:0, damage:0, conceded:0, plays:0, leak:0 });
const total = summary(), byDeck = {};
let cpu = 0, updates = 0;

for (let pair = 0; pair < +count; ++pair) {
  const seed = +start + pair;
  const d = decks[pair % decks.length];
  const stats = byDeck[d.id] ??= summary();
  for (const team of [0,1]) {
    const w = new World({seed, mode, decks:[d.deck,d.deck], botTeams:[0,1]});
    const bots = [0,1].map(i => (i === team ? createRival : rival)(w, i, {
      difficulty:i === team ? a : b, seed:seed + i,
    }));
    let leak = 0;
    for (let tick = 0; tick < 9000 && w.phase !== 'ended'; tick++) {
      if (!w.choosing) {
        for (let i = 0; i < 2; ++i) {
          const t = performance.now();
          bots[i].update(SIM_DT);
          if (i === team) { cpu += performance.now() - t; updates++; }
        }
        if (w.players[team].aether >= 9.999) leak += SIM_DT;
      }
      w.step();
      w.drainEvents();
    }
    if (w.phase !== 'ended' || bots.some(bot => bot.warned)) throw Error('Broken match at ' + seed + ', seat ' + team);
    for (const s of [stats,total]) {
      s[w.winner === team ? 'wins' : w.winner === 1-team ? 'losses' : 'draws']++;
      s.damage += w.stats[team].towerDamage;
      s.conceded += w.stats[1-team].towerDamage;
      s.plays += w.stats[team].cardsPlayed;
      s.leak += leak;
    }
  }
}
function average(s) {
  const n = s.wins + s.losses + s.draws;
  for (const k of ['damage','conceded','plays','leak']) s[k] = +(s[k]/n).toFixed(1);
  return s;
}
console.log(JSON.stringify({challenger:a, reference:b, mode, seed:+start, pairs:+count,
  result:average(total), updateMs:+(cpu/updates).toFixed(5),
  decks:Object.fromEntries(Object.entries(byDeck).map(([k,v]) => [k,average(v)]))},null,2));
