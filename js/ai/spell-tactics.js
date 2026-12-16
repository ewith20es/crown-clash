import { ARENA, SIM_DT, clamp, snap } from '../config.js';
import { UNIT_TRAITS } from './cardinfo.js';

const inside = (a,b,r) => Math.hypot(a.x-b.x,a.z-b.z) <= r + b.radius;
const isZone = s => s.kind === 'blight' || s.kind === 'maelstrom';
const stage = n => n <= 1 ? 0 : n <= 4 ? 1 : 2;

// Damage per *target*, with a deadline. Lightning's bolts hit distinct targets,
// Arrow waves hit repeatedly, and poison cannot pay out after a tiebreak.
export function spellDamage(s, target, seconds=Infinity, count=1, wave=0) {
  if (seconds < 0 || (s.groundOnly || s.kind === 'rockslide') && target.flying) return 0;
  const tower = target.kind === 'tower';
  if (isZone(s)) {
    const tick = s.tick || .5;
    const n = Math.floor((Math.min(seconds,s.duration) + 1e-6)/tick);
    const base = s.tickDamage ?? s.dps * tick;
    if (tower) return n * (s.crownTickDamage ?? (s.crownDps !== undefined ? s.crownDps*tick : base*(s.towerMult ?? 1)));
    if (target.kind === 'building') return s.troopsOnly ? 0 : n * (s.buildingDps ? s.buildingDps * tick : base);
    return n * base;
  }
  if (s.kind === 'vines') return seconds >= 1 ? (tower ? s.crownDps : s.dps)*2 : 0;
  const n = Math.min((s.waves || 1) - wave, s.waveGap ? 1 + Math.floor(seconds / s.waveGap) : 1);
  if (s.kind === 'void') return n * (tower ? s.crownStages : s.damageStages)[stage(count)];
  return n * (tower ? s.crownDamage ?? (s.damage || 0)*(s.towerMult ?? 1) : s.damage || 0);
}

function targetsFor(view, team, s, center) {
  const targets = view.entities.filter(e => e.team !== team && inside(center,e,s.radius));
  if (s.kind === 'skyfork') return targets.sort((a,b) => b.hp+b.shield-a.hp-a.shield || a.id-b.id).slice(0,s.strikes);
  if (s.kind === 'vines') return targets.sort((a,b) => b.hp-a.hp).slice(0,s.count);
  return targets;
}

function crosses(roller,e) {
  const dz = (e.z - roller.z) * roller.dirZ;
  return !e.flying && Math.abs(roller.x - e.x) <= roller.halfWidth + e.radius &&
    dz >= -.6-e.radius && dz <= roller.length-roller.traveled+.6+e.radius;
}

export function committedDamage(bot, e, deadline=Infinity) {
  const {world:w, team, view} = bot;
  let total = 0;
  for (const p of view.pending) {
    const s = p.spell;
    if (p.team !== team || !s || deadline < p.timeLeft) continue;
    if (p.kind === 'strike') {
      if (p.targetId === e.id) total += spellDamage(s,e);
    } else if (p.kind === 'rockslide') {
      if (crosses({...p,dirZ:-bot.s,halfWidth:s.halfWidth,length:s.length,traveled:0},e)) {
        total += spellDamage(s,e,deadline-p.timeLeft-Math.max(0,Math.abs(p.z-e.z)-e.radius-.6)/s.speed);
      }
    } else if (inside(p,e,s.radius)) {
      const targets = targetsFor(view,team,s,p);
      if (targets.includes(e)) total += spellDamage(s,e,deadline-p.timeLeft,targets.length,p.wave);
    }
  }
  for (const z of w.zones) {
    if (z.team === team && isZone(z._spell) && inside(z,e,z.radius)) {
      total += spellDamage(z._spell,e,Math.min(deadline,z.timeLeft)+z._acc);
    }
  }
  for (const r of w.rollers) {
    if (r.team === team && !r._hit.has(e.id) && crosses(r,e)) {
      total += spellDamage(r._spell,e,deadline-Math.max(0,Math.abs(r.z-e.z)-e.radius-.6)/r._speed);
    }
  }
  return total;
}

export function finishers(bot, cards, add) {
  const {world:w, team, foe, p} = bot;
  const balance = w.players[team].aether;
  const late = w.phase !== 'regular', sudden = w.phase === 'overtime';
  const deadline = sudden || w.players[foe].stars > w.players[team].stars ? w.timeLeft - bot.inputDelay : Infinity;
  const lowest = towers => Math.min(...Object.values(towers).filter(t => t.alive).map(t=>t.hp));
  const own = lowest(w.towers[team]), weak = lowest(w.towers[foe]);
  for (const tower of Object.values(w.towers[foe])) {
    if (!tower.alive) continue;
    const hp = tower.hp - committedDamage(bot,tower,deadline);
    if (hp <= 0) continue;
    const aim = cards.flatMap(c => {
      const s = c.info.spell;
      if (!s || s.ownSide) return [];
      const rolling = s.kind === 'rockslide';
      const z = rolling ? tower.z + bot.s*2 : tower.z;
      const targets = rolling ? [tower] : targetsFor(bot.view,team,s,tower);
      if (!targets.includes(tower)) return [];
      const delay = (s.delay || 0) + (s.strikeGap || 0)*targets.indexOf(tower);
      const damage = spellDamage(s,tower,deadline-delay,targets.length);
      return damage > 0 ? [{c,damage,z,delay,targets:targets.length}] : [];
    });
    const win = sudden || tower.slot === 'citadel';
    for (const a of aim) {
      const {c,damage,z,delay} = a;
      if (damage >= hp) {
        add(c,tower.x,z,(win ? 100 : 42) - c.cost - delay,'finish');
      } else if (p.offensiveSpells && aim.some(b => b !== a && b.c.cost+c.cost <= balance &&
          damage + spellDamage(b.c.info.spell,tower,deadline-b.delay-p.gap[1],b.targets) >= hp)) {
        add(c,tower.x,z,(win ? 85 : 36) + damage/c.cost*.02,'combo');
      } else if (p.offensiveSpells && tower.hp === weak && tower.active && late) {
        const race = sudden && own <= hp && w.timeLeft < 11;
        if (race || (hp < tower.maxHp * .43 && balance >= c.cost + 3.5 && !bot.danger)) {
          add(c,tower.x,z,(race ? 7 : .7) + damage/c.cost*.04,'chip');
        }
      }
    }
  }
}

function predict(e, delay) {
  const dt = e.state === 'move' ? delay/SIM_DT : 0;
  const dx = (e.x-e.px)*dt, dz = (e.z-e.pz)*dt;
  // Cap the extrapolation after a knockback or teleport.
  const m = Math.min(1,(e.def.speed || 0)*delay / (Math.hypot(dx,dz) || 1));
  return { e, x:e.x + dx*m, z:e.z + dz*m, radius:e.radius };
}

function hitValue(bot,s,target,count,committed) {
  const e = target.e;
  const hp = e.hp+e.shield-committed;
  if (hp <= 0) return 0;
  let time = bot.world.phase === 'overtime' ? bot.world.timeLeft-s.delay-bot.inputDelay : Infinity;
  if (e.state === 'move' && isZone(s)) time = Math.min(time,1.6*s.radius / e.def.speed);
  const damage = spellDamage(s,e,time,count);
  const freeze = s.kind === 'stasis' && !e.frozen;
  if (e.kind === 'tower') {
    if (!e.active) return -6;
    const pressure = bot.towerAttackers.get(e.id) || 0;
    return damage/(bot.p.offensiveSpells ? 103 : 210) + Math.min(6,pressure)*(freeze ? 1.15 : .26);
  }
  const worth = UNIT_TRAITS[e.type]?.value || .5;
  const effective = e.shield && !s.waves && !isZone(s) ? Math.min(e.shield,damage) : damage;
  const removed = Math.min(1,effective/hp);
  const remaining = Math.min(1,hp/(e.maxHp+e.maxShield));
  const interrupt = (s.stun || freeze) && (e.beam || e.charged || e.state === 'attack');
  const kill = removed >= .999 ? .15 : 0;
  return worth * (removed*(.3+.7*remaining) + kill + (interrupt ? .28 : 0) + (freeze ? .2 : 0));
}

// Search snapped tile centres, including the space *between* high-value
// targets. A rolling spell checks its whole corridor instead of a disc.
export function spellPlay(bot, c, add) {
  const {world:w, team, p, view} = bot;
  const s = c.info.spell;
  const rolling = s.kind === 'rockslide';
  const r = rolling ? s.halfWidth : s.radius;
  const boost = s.kind === 'overclock' || s.kind === 'clone';
  const delay = p.lead*(bot.inputDelay + (s.delay || 0) + (s.waveGap || 0)*.5);
  const allies = view.entities.filter(e => e.team === team && e.kind === 'unit' && !e.isClone);
  const enemies = view.entities.filter(e => e.team !== team && !(e.flying && (s.groundOnly || rolling)))
    .map(e => ({...predict(e,delay), committed:committedDamage(bot,e,delay+1)}));
  const aims = enemies.filter(t => t.e.kind !== 'tower' || bot.towerAttackers.has(t.e.id));
  const points = new Map();
  const offer = (x,z) => {
    x = clamp(snap(x),1-ARENA.HALF_W,ARENA.HALF_W-1);
    z = clamp(snap(z),1-ARENA.HALF_L,ARENA.HALF_L-1);
    if (s.ownSide && bot.s*z < 2) return;
    points.set(x*40+z,{x,z});
  };
  if (boost) for (const e of allies) offer(e.x,e.z-bot.s);
  if (s.kind !== 'clone') {
    for (const a of aims) {
      offer(a.x,a.z + (rolling ? bot.s * 1.8 : 0));
      if (s.kind === 'maelstrom') offer(a.x*.4,a.z+bot.s*1.7);
      if (!p.offensiveSpells || rolling || aims.length > 24) continue;
      for (const b of enemies) {
        if (a === b || Math.hypot(a.x-b.x,a.z-b.z) > 2*r+a.radius+b.radius) continue;
        offer((a.x+b.x)/2,(a.z+b.z)/2);
      }
    }
  }
  let best;
  for (const point of points.values()) {
    let hit = rolling ? enemies.filter(t => crosses({...point,dirZ:-bot.s,halfWidth:r,length:s.length,traveled:0},t))
      : enemies.filter(t => inside(point,t,r));
    if (s.kind === 'skyfork' || s.kind === 'vines') {
      hit.sort((a,b) => b.e.hp-a.e.hp + (s.kind === 'skyfork' ? b.e.shield-a.e.shield : 0));
      hit = hit.slice(0,s.strikes || s.count);
    }
    let value = 0, defend = false, push = false;
    for (const t of hit) {
      if (t.e.kind === 'tower') push ||= bot.towerAttackers.has(t.e.id);
      else defend ||= bot.depth(t.z) >= -1;
      if (s.kind !== 'clone') value += hitValue(bot,s,t,hit.length,t.committed);
    }
    if (boost) {
      for (const e of allies) {
        if (!inside(point,e,r) || e.hasteT > .3 || bot.depth(e.z)>2) continue;
        const t = UNIT_TRAITS[e.type];
        if (t && (e.state === 'attack' || bot.depth(e.z)<-2)) {
          push = true;
          value += Math.min(t.value, t.dps/100) * (s.kind === 'clone' ? .84 : .55);
        }
      }
    }
    if (!hit.some(t => t.e.kind !== 'tower') && !push) continue;
    if (s.kind === 'stasis' && !push && !defend) continue;
    if (s.unit && hit.length) value += 1;
    const need = c.cost * (defend ? p.spellDef : p.spellValue);
    const prior = value - need + .35;
    if (!best || prior > best.prior) best = { ...point,prior,defend };
  }
  if (best && (best.prior > 0 || best.defend && p.search && best.prior > -2)) {
    add(c,best.x,best.z,best.prior,best.defend ? 'stop' : 'spell');
  }
}
