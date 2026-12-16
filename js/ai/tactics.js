import { ARENA, clamp } from '../config.js';
import { UNIT_TRAITS } from './cardinfo.js';

const sides = [-1,1];
const slot = side => side < 0 ? 'left' : 'right';
const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const worth = e => (UNIT_TRAITS[e.type]?.value || .5) * Math.sqrt(Math.min(1,(e.hp+e.shield)/(e.maxHp+e.maxShield)));

function towerCanStop(tower, e) {
  if (!tower.alive || tower.frozen || tower.stunned || (tower.targetId && tower.targetId !== e.id)) return false;
  if (!e.def.speed || e.def.kamikaze || e.def.pounce || e.def.charge || e.invisibleUntil > 0) return false;
  const gap = dist(tower,e);
  const approach = Math.max(0,Math.min(gap,tower.def.range+e.radius)-tower.radius-e.def.range) / e.def.speed;
  const shots = Math.ceil(e.hp/tower.def.dmg) + Math.ceil(e.shield/tower.def.dmg);
  const flight = Math.min(gap,tower.def.range)/(tower.def.projSpeed || Infinity);
  return shots > 0 && tower.cooldown + tower.def.windup + (shots-1)*tower.def.hitSpeed + flight + .25 < approach;
}

function laneState(bot,side) {
  const towers = bot.world.towers;
  const own = towers[bot.team][slot(side)], enemy = towers[bot.foe][slot(side)];
  return { side, own:own.alive ? own : towers[bot.team].citadel,
    target:enemy.alive ? enemy : towers[bot.foe].citadel, open:!enemy.alive,
    units:[], allies:[], threat:0, defense:0, airDefense:0, air:0, heavy:0, light:0, siege:0,
    pressure:0, rear:0, splash:0, antiAir:0, commitment:0, front:null, eta:Infinity };
}

export function readLanes(bot) {
  const lanes = sides.map(side => laneState(bot,side));
  bot.towerAttackers.clear();
  for (const e of bot.view.entities) {
    if (e.kind === 'tower') continue;
    const l = lanes[Number(e.x >= 0)], d = bot.depth(e.z), v = worth(e);
    const t = UNIT_TRAITS[e.type];
    if (e.team === bot.team) {
      l.allies.push(e);
      if (d < 3 && e.kind === 'unit') l.pressure += v;
      if (e.state === 'attack' && bot.world.getEntity(e.targetId)?.kind === 'tower') {
        bot.towerAttackers.set(e.targetId,(bot.towerAttackers.get(e.targetId) || 0)+v);
      } else if (t.siege && t.flying && !e.frozen && !e.stunned && (!e.targetId || e.targetId === l.target.id) &&
          dist(e,l.target)-l.target.radius-e.def.range < e.def.speed*.9) {
        // Start aiming a protective spell as a slow flier reaches the tower.
        bot.towerAttackers.set(l.target.id,(bot.towerAttackers.get(l.target.id)||0)+v);
      }
      continue;
    }
    l.commitment += v;
    if (d < -6) l.rear += v;
    if (t.splash) l.splash += v;
    if (t.hitsAir && d > -12 && d < 5) l.antiAir += v;
    const speed = e.def.speed;
    const gap = Math.max(0,dist(e,l.own)-l.own.radius-e.def.range);
    const eta = e.deployLeft + (gap === 0 ? 0 : speed ? gap/speed : Infinity);
    const atBridge = e.kind === 'unit' && d >= -1.4 - speed*1.6;
    if (eta > bot.p.horizon && !atBridge) continue;
    l.threat += v;
    l.units.push(e);
    if (e.flying) l.air += v;
    if (t.light) l.light += v;
    if (t.heavy) l.heavy += v;
    if (t.siege) l.siege += v;
    if (!l.front || eta < l.eta) { l.front=e; l.eta=eta; }
  }
  for (const l of lanes) {
    for (const own of bot.view.entities) {
      if (own.team !== bot.team || own.kind === 'tower' || !l.front || own.frozen) continue;
      const t = UNIT_TRAITS[own.type];
      if (!t.attacksUnits) continue;
      const reach = own.def.range + (own.def.speed || 0)*2.7 + 1;
      if (!l.units.some(e => dist(e,own)-e.radius <= reach)) continue;
      const v = worth(own) * (own.deployLeft > 1.5 ? .65 : 1);
      l.defense += v;
      if (own.def.targets === 'both') l.airDefense += v;
    }
    l.covered = bot.p.towerCover && l.units.length === 1 && towerCanStop(l.own,l.front);
    l.risk = l.covered ? 0 : Math.max(0,l.threat-l.defense*.87,l.air-l.airDefense*.87);
    if (l.eta <= 1.5 && !l.covered) l.risk *= 1.4;
    if (l.own.hp < 800) l.risk *= 1.3;
  }
  return lanes;
}

function defenseFit(i, l, cost) {
  const air = l.air/l.threat, swarm = l.light/l.threat, heavy = l.heavy/l.threat;
  const pull = i.building && l.siege;
  if (i.economy || i.siege || (!i.hitsAir && air > .96 && !pull)) return -Infinity;
  const dps = i.T.dps * i.count;
  let fit = i.baseDef + Math.min(1.3,dps/Math.max(1,cost*90));
  fit += air * (i.hitsAir ? 1.75 : -3);
  fit += swarm * (i.splash ? 1.75 : i.slowHitter ? -1.2 : 0);
  fit += heavy * (i.tankKiller || i.swarm || i.def.ramp ? 1.25 : i.lowDps ? -.75 : 0);
  if (pull) fit += 1.75;
  if (i.swarm && l.units.some(e => UNIT_TRAITS[e.type].splash && (!i.flying || e.def.targets === 'both'))) fit -= 2;
  if (i.flying && l.units.every(e => e.def.targets !== 'both')) fit += .55;
  if (i.def.landing && l.units.length >= 3) fit += 1.1;
  if (i.def.deployTime > l.eta + .6) fit -= .9;
  return fit - Math.max(0,cost-l.risk-.7)*.45;
}

export function defend(bot,l,options,add) {
  if (!l.front || l.covered || l.threat < .3) return;
  if (l.risk < bot.p.defendAt && !(bot.p.search && l.eta < 2 && l.threat > 1.5)) return;
  const f = l.front, side = l.side;
  const d = bot.depth(f.z);
  const rear = l.units.find(e => !e.flying && e.def.range >= 4 && bot.depth(e.z) >= 1.75);
  for (const c of options) {
    const i = c.info;
    if (!i.T || i.pod || i.anywhere) continue;
    const fit = defenseFit(i,l,c.cost);
    if (!Number.isFinite(fit)) continue;
    let score = fit + Math.min(2,l.risk*.38) - 1.15;
    if (i.swarm && i.fragile && !bot.baitOpen && bot.view.elixir >= 2.5) score -= 1.6;
    if (l.risk < bot.p.defendAt) score -= 2.4;
    const place = (x,z,adjust=0) => add(c,x,bot.s*z,score+adjust,'defend');
    if (i.building) {
      place(side*1.5,5);
      place(side*3,clamp(d+2,3,6),-.15);
    } else if (i.ranged) {
      // Flank so a line shot or area spell cannot hit the defender and tower.
      const back = clamp(d+Math.min(i.range-.6,4),4.6,12);
      place(f.x*.65+side,back);
      place(side*1.5,clamp(back-1,4,9),-.08);
      place(side*7.5,clamp(back-1,3,7),-.12);
    } else {
      if (rear) place(rear.x,rear.z*bot.s,.32);
      if (f.def.targets !== 'buildings' && f.def.range<3 && d<8 && !i.flying) {
        place(side*Math.max(.7,Math.abs(f.x)-2.7),clamp(d+1,2,6),.18);
      }
      place(f.x,clamp(d+f.def.speed*.85,2,11));
      if (i.swarm || i.def.landing) place(f.x,clamp(d+.25,2,10),-.06);
    }
  }
}

// Intercept a revealed underground or air delivery. A unit may start deploying
// before the payload arrives. Time a damaging spell to land just afterwards.
export function intercept(bot,options,add) {
  if (!bot.p.tracksAether) return;
  for (const e of bot.view.pending) {
    if (e.team !== bot.foe || !['tunnel','seedpod','graveyard'].includes(e.kind) || e.timeLeft > 1.4) continue;
    const swarm = e.kind !== 'tunnel';
    const own = bot.lanes[Number(e.x>=0)].own;
    if (dist(own,e)>5 || bot.view.entities.some(a => a.team === bot.team &&
        a.kind === 'unit' && dist(e,a) < 3 && UNIT_TRAITS[a.type].attacksUnits)) continue;
    for (const c of options) {
      const i = c.info, s = i.spell;
      if (s) {
        if (!swarm || s.delay+bot.inputDelay < e.timeLeft || s.delay+bot.inputDelay > e.timeLeft+1.1 || c.cost>4 || !(s.damage || s.dps)) continue;
        add(c,e.x,e.z,3-c.cost*.4,'stop');
      } else if (i.T?.attacksUnits && !i.building && !i.anywhere && c.cost<=5) {
        add(c,e.x,e.z,(swarm && i.splash ? 3 : 2)-c.cost*.22,'defend');
      }
    }
  }
}

function lanePreference(bot,l,other,punish) {
  const target = l.target;
  let value = 1-target.hp/target.maxHp;
  if (l.open !== other.open) {
    const king = l.open ? target : other.target;
    const spire = l.open ? other.target : target;
    value += (l.open ? 1 : -1)*(spire.hp < king.hp*.65 ? -.48 : .48);
  }
  if (punish) value += clamp((other.commitment-l.commitment)*.32,-2,2);
  value += Math.min(1,l.pressure*.25) - Math.min(1.1,l.threat*.3);
  value += (bot.pushLane === l.side ? .1 : 0) + (bot.rand()-.5)*bot.p.laneNoise;
  return value;
}

export function attack(bot, options, add) {
  const {p, world:w, team, foe, lanes, view} = bot;
  const balance = w.players[team].aether, late = w.phase !== 'regular';
  const leak = balance >= p.leakAt;
  const closing = late && w.timeLeft <= 20 && w.players[team].stars <= w.players[foe].stars;
  const heavyBack = lanes.some(l => l.rear >= 5 && l.eta > 4);
  const quick = options.some(c => c.info.fastSiege && c.cost <= balance-2);
  const punish = p.tracksAether && !bot.danger && ((balance >= p.punishAt &&
    (view.elixir < 3.2 || heavyBack)) || (heavyBack && quick && balance >= 5));
  const opening = w.stats[team].cardsPlayed === 0 && bot.memory.spotted === 0 && !bot.danger;
  const ahead = late && w.timeLeft < 25 && w.players[team].stars > w.players[foe].stars;
  const pushAt = opening ? bot.openingAt : ahead ? p.leakAt : p.pushAt - (late ? 1.4 : 0);
  const ready = balance >= pushAt || closing || leak || punish;
  const risk = Math.max(...lanes.map(l => l.risk));
  const reserve = leak || closing ? 0 : Math.min(4, risk*.85);
  const sidescores = lanes.map((l,index) => lanePreference(bot,l,lanes[1-index],punish));
  for (const [index,l] of lanes.entries()) {
    const side = l.side, x = side*ARENA.BRIDGE_X;
    const lane = sidescores[index]-Math.max(...sidescores);
    const alive = l.allies.filter(e => e.kind === 'unit' && e.hp > e.maxHp*.28);
    const tank = alive.find(e => (UNIT_TRAITS[e.type].heavy || UNIT_TRAITS[e.type].siege)
      && bot.depth(e.z) <= 6 && bot.depth(e.z) > -8 && e.deployLeft < .75);
    const survivor = p.counterpush && alive.find(e => UNIT_TRAITS[e.type].ranged &&
      bot.depth(e.z) >= 1.8 && bot.depth(e.z) <= 5 && e.hp >= e.maxHp*.4 && e.state !== 'deploy');
    const escort = alive.some(e => e !== tank && bot.depth(e.z)<6 && UNIT_TRAITS[e.type].ranged);
    const freeze = options.some(o => o.info.spell?.kind === 'stasis');
    const airWindow = !bot.danger && !l.antiAir && (bot.airOpen || view.elixir < 3.5);
    const saveFreeze = tank?.flying && UNIT_TRAITS[tank.type].siege && freeze && bot.depth(tank.z)<3;
    for (const c of options) {
      if (c.cost + reserve > balance + 1e-6) continue;
      const i = c.info;
      const send = (x,z,value,reason='push') => add(c,x,z*bot.s,value+lane,reason);
      if (i.spell && !i.pod && i.spell.kind !== 'graveyard') continue;
      if (i.anywhere || i.spell) {
        if (ready || tank && bot.depth(tank.z)<-.5 || i.pod && bot.baitOpen && balance>=6) {
          const cover = tank && bot.depth(tank.z)<-2;
          const bait = i.pod && bot.baitOpen ? 1.75 : 0;
          const offset = i.pod ? .5 : 1.5;
          send(l.target.x+side*offset, bot.depth(l.target.z)-.8, (cover ? 4.8 : 1)+bait+(punish ? 1 : 0),'flank');
        }
        continue;
      }
      if (i.building) {
        if (ready && i.bombard) send(x,2,2.15,'siege');
        else if (balance >= 8 && i.economy && w.timeLeft > 65) send(side*3.5,13.5,2,'invest');
        else if (leak && !i.economy) send(side*2,5,.3,'cycle');
        continue;
      }
      if (saveFreeze && balance-c.cost < 4 && !bot.danger) continue;
      if (balance >= p.supportAt || survivor && balance >= 4 || tank && view.elixir < 3) {
        if (survivor && !tank && (i.frontliner || i.siege)) {
          send(x,2,3.1+Math.min(1.5,i.T.hp/2200),'counter');
        }
        if (tank && !i.siege && !i.tank && (i.ranged || i.flying || i.swarm || i.healer || i.tankKiller)) {
          const d = bot.depth(tank.z);
          const fit = (i.splash ? .65 : 0)+(i.ranged ? .65 : 0)+(i.hitsAir ? .35 : 0)+(i.healer ? .5 : 0);
          // Don't stack fragile units into an available area spell. Once the
          // opponent commits its answer, send support outside the same radius.
          const exposed = i.swarm && i.fragile && !bot.baitOpen && view.elixir >= 2;
          if (!exposed && (d >= -3 || l.pressure > 3)) {
            const offset = i.ranged ? 2 : .9;
            send(x-side*offset,clamp(d+(i.ranged ? 3 : 1.6),2,9),2.1+fit-(escort ? 1.65 : 0),'support');
          }
        }
      }
      const airSiege = i.flying && i.siege;
      if (!ready && !(airSiege && airWindow && balance >= c.cost+1.5)) continue;
      const pair = (i.siege || i.frontliner) && options.some(other => c !== other && c.cost+other.cost <= balance &&
        other.info.T?.attacksUnits && !other.info.building && (other.info.ranged || other.info.flying));
      const rush = punish || closing || i.fastSiege || airSiege || (pair && view.elixir <= 5);
      let score = i.siege ? 2.35 : i.frontliner ? 1.45 : i.ranged ? 1 : .75;
      if (airSiege) score += (airWindow ? 1.55 : .1) - Math.min(2.8,l.antiAir*.72);
      if (i.fastSiege && !l.threat) score += .55;
      if (punish && (i.fastSiege || i.diver || i.def.charge)) score += 1.15;
      if (i.swarm && l.splash > 1) score -= 1;
      if (i.swarm && bot.baitOpen) score += .85;
      if (i.cost <= 2 && !rush && !i.kamikaze) score += .28;
      if (pair) score += .48;
      if (tank && (i.tank || i.siege)) score -= 1.7;
      if (i.siege && i.def.speed < 1 && !pair && balance < 8.5 && !closing) score -= 1;
      score += bot.rand()*.21;
      if (l.open) send(side*4,-4,score+.2);
      else if (rush) send(x,2,score,punish ? 'punish' : 'push');
      else send(side*(i.frontliner || i.siege ? 5.5 : 4.5),i.frontliner || i.siege ? 13 : 11,score,'build');
    }
  }
}
