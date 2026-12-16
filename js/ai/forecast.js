// Short, deterministic what-if simulations. Start from visible pieces, reset
// the random stream and leave the other player's hand and queue unobserved.
// Effects can mutate hit sets, cooldown lists and cue flags, so isolate them too.
import { World } from '../sim/world.js';
import { UNIT_TRAITS } from './cardinfo.js';
import { teamSign } from '../config.js';

function piece(e) {
  const copy = { ...e };
  if (e.hitSpawnAt) copy.hitSpawnAt = [...e.hitSpawnAt];
  if (e.runCue) copy.runCue = { ...e.runCue };
  return copy;
}

export function forecastBoard(w, team, view) {
  // Normal mode suppresses future choice pauses. Already selected upgrades
  // still apply through the owner's chaos state and the live unit definitions.
  const f = new World({ seed:w.tick + 1 });
  f.time = w.time;
  f.tick = w.tick;
  f.phase = w.phase;
  f.timeLeft = w.timeLeft;
  f._nextId = w._nextId;
  f._emit = () => {};
  f._map.clear();
  f._structs.length = 0;
  const p = w.players[team];
  f.players[team] = { ...p, hand:[...p.hand], queue:[...p.queue], cycles:{...p.cycles} };
  f.players[1-team].stars = w.players[1-team].stars;
  f.entities = view.entities.map(e => {
    const copy = piece(e);
    f._map.set(e.id,copy);
    if (e.kind !== 'unit') f._structs.push(copy);
    return copy;
  });
  for (const t of [0,1]) {
    for (const [slot,e] of Object.entries(w.towers[t])) f.towers[t][slot] = f.getEntity(e.id) || piece(e);
  }
  f.pending = view.pending.map(p => ({ ...p }));
  f.zones = view.zones.map(z => ({ ...z }));
  f.rollers = view.rollers.map(r => ({ ...r, _hit:new Set(r._hit) }));
  f.projectiles = view.projectiles.map(p => p._struck ? { ...p, _struck:new Set(p._struck) } : { ...p });
  return f;
}

// An injured unit still does full damage. Position, time left on buildings,
// and whether attackers are already touching a tower matter to the next trade.
function position(w, team) {
  if (w.phase === 'ended') return w.winner === team ? 100 : w.winner === 1-team ? -100 : 0;
  const foe = 1-team;
  let total = (w.players[team].stars - w.players[foe].stars) * 9;
  for (const e of w.entities) {
    const sign = e.team === team ? 1 : -1;
    if (e.kind === 'tower') continue;
    const t = UNIT_TRAITS[e.type];
    const fraction = Math.min(1,(e.hp + e.shield)/(e.maxHp + e.maxShield));
    let factor = .32 + .68 * Math.sqrt(fraction);
    if (e.isClone) factor *= .23;
    if (e.kind === 'building') factor *= Math.min(.75,e.lifeMax ? e.lifeLeft/14 : 1);
    if (e.z * teamSign(e.team) < -2) factor *= 1.13;
    if (e.state === 'attack' && w.getEntity(e.targetId)?.kind === 'tower') factor += .45;
    total += sign * factor * (t?.value || .5);
  }
  const weight = w.phase === 'overtime' ? 1/150 : 1/230;
  return total + weight * (w.stats[team].towerDamage - w.stats[foe].towerDamage);
}

function evaluate(bot, option, steps) {
  const f = forecastBoard(bot.world,bot.team,bot.view);
  // Both branches advance through the same aim time. A defender that only
  // works if deployed instantly should lose to a slower, safer answer.
  if (bot.inputDelay > 0) f.step(bot.inputDelay);
  if (f.phase === 'ended') return position(f,bot.team);
  if (option && !f.playCard(bot.team,option.index,option.x,option.z)) return -Infinity;
  // Eight evaluations per simulated second. The live game always runs at 30.
  for (let i = 0; i < steps && f.phase !== 'ended'; ++i) f.step(.125);
  return position(f,bot.team);
}

export function forecast(bot, candidates) {
  const size = bot.view.entities.length;
  if (!bot.p.search || size > 32 || !candidates.length) return;
  const steps = size > 19 ? 30 : 44;
  const limit = size > 19 ? 3 : bot.p.search;
  const idle = evaluate(bot,null,steps);
  // Compare different cards before trying a second placement of the same card.
  const indices = new Set(), extra = [], moves = [];
  for (const c of candidates.sort((a,b) => b.prior - a.prior)) {
    if (indices.has(c.index)) extra.push(c);
    else { indices.add(c.index); moves.push(c); }
  }
  for (const c of moves.concat(extra).slice(0,limit)) {
    const gain = evaluate(bot,c,steps) - idle - c.cost;
    c.forecast = gain;
    c.prior = .38 * c.prior + Math.max(-9,Math.min(10,gain));
  }
  for (const c of candidates) if (c.forecast === undefined) c.prior -= 3;
}
