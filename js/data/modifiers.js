import { CARD_BY_ID } from './cards.js';

// Each deck family has its own three recipes. A recipe can change the primary
// deployment, schedule an extra effect once per play, or change the spell itself.
export const TIERS = ['common', 'rare', 'epic'];
const unit = (title, desc, modify) => ({ title, desc, modify });
const spell = (title, desc, edit) => ({ title, desc, edit });
const cast = (title, desc, follow) => ({ title, desc, follow });
const hit = patch => d => { d.onHit = { ...d.onHit, ...patch }; };
const patch = fields => d => Object.assign(d, fields);
const summon = (title, desc, type, count) => cast(title, desc, { kind: 'seedpod', radius: 1, unit: type, count });
const hatch = (title, desc, type, count) => unit(title, desc, patch({ chaosHatch: { type, count } }));
const burst = (title, desc, radius, damage, extra = {}) => cast(title, desc,
  { kind: 'comet', radius, damage, crownDamage: Math.round(damage * .18), ...extra });

const armor = unit('Thick hide', '50% more health.', d => { d.hp = Math.round(d.hp * 1.5); });
const shield = unit('Ward', 'Start with a shield worth 35% of health.', d => { d.shield = (d.shield || 0) + Math.ceil(d.hp * .35); });
const fleet = unit('Tailwind', 'Move 50% faster.', d => { d.speed *= 1.5; });
const quick = unit('Fast hands', 'Attack 40% faster.', d => { d.windup /= 1.4; d.hitSpeed /= 1.4; });
const reach = unit('High ground', 'Gain 2 tiles of attack range and sight.', d => { d.range += 2; d.sight += 2; });
const force = unit('Heavy blows', 'Base hits deal 50% more damage.', d => { d.dmg = Math.round(d.dmg * 1.5); });
const cleave = unit('Wide arc', 'Hits splash 1.6 tiles farther.', d => { d.splash = (d.splash || 0) + 1.6; });
const chill = unit('Frostbite', 'Hits slow enemies by 45% for 2s.', hit({ slow: { pct: .45, dur: 2 } }));
const jolt = unit('Live wire', 'Hits interrupt enemies for 0.35s.', hit({ stun: .35 }));
const shove = unit('Gale force', 'Hits knock troops back 2 tiles.', hit({ knockback: 2 }));
const ice = unit('Deep winter', 'Hits freeze enemies for 1s.', hit({ freeze: 1 }));
const air = unit('Skywatch', 'Also attack flying targets with 2 more tiles of reach.', d => { d.targets = 'both'; reach.modify(d); });
const pierce = unit('Through line', 'Attacks cut through a 10-tile line of enemies.', patch({ pierce: 10 }));
const double = unit('Forked shot', 'Fire a second shot at another enemy in range.', patch({ chaosFork: true }));
const blood = unit('Second wind', 'Each attack restores 12% of max health.', d => { d.leech = { amount: Math.ceil(d.hp * .12), max: d.hp }; });
const deflect = unit('Riposte', 'Block one incoming hit every 2 seconds.', patch({ parry: 2 }));
const thorns = unit('Static shell', 'Shock nearby attackers for 135 damage and a brief stun.',
  patch({ reflect: { range: 3.5, dmg: 135, stun: .25, crown: 25 } }));
const vortex = unit('Undertow', 'Attacks pull in nearby enemies and deal 120 damage.', patch({ attackPull: { radius: 3.5, damage: 120 } }));
const quake = unit('Fault line', 'Each attack blasts nearby troops back for 210 damage.',
  patch({ attackBlast: { damage: 210, radius: 3, knockback: 1.4 } }));
const hot = unit('Battle rhythm', 'Attacks grant 65% haste for 2 seconds.', patch({ rageOnHit: { boost: .65, duration: 2 } }));
const burn = unit('Scorch marks', 'Attacks leave a 2s burning patch under the target.',
  patch({ hitPoison: { radius: 1.8, duration: 2, dps: 105, crownDps: 18 } }));
const curse = unit('Turncoat', 'Enemies defeated within 5s of a hit become allied goblins.', patch({ curse: 'goblin' }));
const addHitSpawn = (unit, cooldown) => d => {
  d.hitSpawns = [...(d.hitSpawns || []), { unit, count: 1, cooldown }];
};
const storm = unit('Storm relay', 'Each attack summons a bat at the target, once per second.',
  addHitSpawn('bat', 1));
const rally = unit('Rally point', 'Attacks heal allied troops within 3 tiles for 130 HP.',
  patch({ attackHeal: { amount: 130, radius: 3, onAttack: true } }));
const regen = unit('Field medic', 'Heal nearby allies for 110 HP every 2s.',
  patch({ heal: { radius: 3.5, amount: 110, interval: 2 } }));
const nest = unit('Night flight', 'Release two bats every 4s.', patch({ spawn: { unit: 'bat', count: 2, first: 1, interval: 4 } }));
const snow = unit('Cold front', 'Release an ice spirit every 4s.', patch({ spawn: { unit: 'ice-spirit', count: 1, first: 1, interval: 4 } }));
const hatchlings = hatch('Nightfall', 'Release 2 bats on defeat.', 'bat', 2);
const ambush = hatch('Hidden crew', 'Leave 3 goblins behind on defeat.', 'goblin', 3);
const wreck = hatch('Last stand', 'A knight emerges on defeat.', 'warden', 1);
const shards = unit('Splinter', 'Burst on defeat for 120 area damage.',
  patch({ deathBlast: { radius: 1.8, dmg: 120, towerMult: .15, delay: .15 } }));
const nova = unit('Last winter', 'Freeze nearby enemies for 2.5s on defeat.',
  patch({ chaosDeath: { kind: 'stasis', duration: 2.5, radius: 3, damage: 70, crownDamage: 12 } }));
const harvest = unit('Growing ranks', 'Spawn two more troops in every wave.', d => { d.spawn = { ...d.spawn, count: d.spawn.count + 2 }; });
const rapid = unit('Fast hatch', 'Halve the time between spawn waves.', d => { d.spawn = { ...d.spawn, interval: d.spawn.interval / 2 }; });
const fuse = unit('Blast core', 'Double the death explosion damage and add 1 tile of radius.',
  d => { d.deathBlast = { ...d.deathBlast, dmg: d.deathBlast.dmg * 2, radius: d.deathBlast.radius + 1 }; });
const brood = unit('Full house', 'Double the number of troops released on defeat.',
  d => { d.deathSpawn = { ...d.deathSpawn, count: d.deathSpawn.count * 2 }; });
const squad = summon('Scout patrol', 'Deploy with two archers.', 'scout', 2);
const flurry = summon('Winter escort', 'Two ice spirits join the deployment.', 'ice-spirit', 2);
const guard = summon('Bodyguard', 'Deploy with a knight.', 'warden', 1);
const wing = summon('Wingmates', 'Deploy with three minions.', 'minion', 3);
const spark = summon('Live cargo', 'Deploy with two electro spirits.', 'sparkwisp', 2);
const blizzard = cast('Snow globe', 'Freeze the impact area for 2.5s.', { kind: 'stasis', duration: 2.5, radius: 3, damage: 0, crownDamage: 0 });
const haste = cast('Quickening', 'Leave a 5s field that speeds allies up by 55%.',
  { kind: 'overclock', radius: 3.5, duration: 5, haste: .55, damage: 0, crownDamage: 0 });
const ash = cast('Wildfire', 'Leave a burning patch for 4s after impact.',
  { kind: 'blight', radius: 2.8, duration: 4, tick: .5, dps: 125, crownDps: 20 });
const swirl = cast('Whirlpool', 'Pull enemies to the center for 2s.',
  { kind: 'maelstrom', radius: 4, duration: 2, pull: 5, tick: .5, dps: 50, crownDps: 10 });
const thunder = cast('Storm cell', 'Follow up with lightning on the two toughest targets.',
  { kind: 'skyfork', radius: 4, strikes: 2, strikeGap: .2, stun: .6, damage: 460, crownDamage: 90 });
const wide = spell('Wider circle', 'Increase the radius by 1.5 tiles.', s => { s.radius += 1.5; });
const linger = spell('Long shadow', 'Extend the duration by 2s.', s => { s.duration += 2; });
const echo = cast('Aftershock', 'Cast the spell again 1.2s after impact.', 'repeat');
const across = cast('Twin lanes', 'Also cast in the opposite lane.', 'across');
const more = spell('Extra cargo', 'Double the number of troops delivered.', s => { s.count *= 2; });
const roll = spell('Wide track', 'Roll twice as wide and 3 tiles farther.', s => { s.halfWidth *= 2; s.length += 3; });
const shock = burst('Thunderclap', 'Stun nearby enemies for 1.5s on arrival.', 3, 125, { stun: 1.5 });
const cascade = spell('Cluster rain', 'Each volley knocks enemies back and stuns them for 0.4s.',
  patch({ stun: .4, knockback: 1 }));

// Common, Rare, Epic. Base, Hero and Evolution use the same family recipes.
const recipes = {
  warden: [armor, cleave, thorns],
  scouts: [reach, chill, double],
  colossus: [fleet, quake, unit('Traveling camp', 'Deploy a pair of archers every 6s.',
    patch({ spawn: { unit: 'scout', count: 2, interval: 6, first: 1 } }))],
  longshot: [quick, pierce, summon('Firing line', 'Two more musketeers deploy alongside her.', 'longshot', 2)],
  breaker: [fleet, blood, unit('Capacitor', 'Every third strike deals triple base damage and pushes enemies back.', d => { d.thirdHit = d.dmg * 3; })],
  mites: [fleet, shield, shards],
  skeletons: [summon('Extra hands', 'Deploy four extra skeletons.', 'mite', 4), chill, hatchlings],
  goblins: [quick, blood, hatchlings],
  speargoblins: [reach, jolt, double],
  barbarians: [armor, shove, hot],
  minions: [force, chill, storm],
  minionhorde: [quick, shield, shards],
  bats: [quick, jolt, curse],
  wizard: [cleave, shove, burn],
  valkyrie: [fleet, air, vortex],
  royalgiant: [quick, cleave, quake],
  glimmers: [shield, hot, thorns],
  zephyrs: [fleet, cleave, blood],
  stormray: [quick, chill, burn],
  ramhorn: [force, flurry, quake],
  sage: [quick, chill, storm],
  gyrolancer: [fleet, shove, vortex],
  prismguards: [shield, air, deflect],
  sparkwisp: [unit('Long circuit', 'Chain to 6 more enemies at longer range.', d => { d.chain = { count: 15, range: 5 }; }), ice, nova],
  boilerback: [fleet, fuse, nest],
  podstrider: [armor, brood, quake],
  thunderhead: [fleet, fuse, unit('Gondola crew', 'A passenger fires at air and ground troops every second.',
    patch({ secondary: { range: 4, targets: 'both', troopsOnly: true, dmg: 155, interval: 1 } }))],
  coilcrab: [reach, unit('Conductor', 'Link up to 7 targets within 5 tiles.', patch({ chain: { count: 7, range: 5 } })), ice],
  frostsnail: [cleave, snow, ice],
  sunlens: [reach, chill, unit('Meltdown', 'Reach maximum beam power in one second.', d => {
    const times = d.ramp.mults.map((_, i, levels) => i / (levels.length - 1));
    d.ramp = { ...d.ramp, times };
  })],
  bloomtender: [unit('Healing touch', 'Double healing on arrival and on attack.', d => { d.heal = { ...d.heal, amount: 204, spawn: 404 }; }), shield, hot],
  gearwright: [rapid, harvest, curse],
  shardlynx: [force, blood, nova],
  titan: [quick, thorns, vortex],
  slingtoad: [reach, air, burn],
  drillworm: [force, shock, nest],
  sentry: [reach, jolt, unit('Shock ring', 'Pulse every 2s, stunning and damaging nearby enemies.',
    patch({ pulse: { interval: 2, radius: 3, stun: .4, damage: 135 } }))],
  nest: [armor, rapid, harvest],
  bombard: [quick, unit('Point blank', 'Remove the minimum range and stun targets.', d => { d.minRange = 0; jolt.modify(d); }), storm],
  aetherwell: [armor, unit('Deep spring', 'Produce elixir every 7s.', patch({ generate: { amount: 1, interval: 7 } })), snow],
  'fire-spirit': [cleave, summon('Hot coals', 'Send two more fire spirits.', 'fire-spirit', 2), nova],
  'ice-spirit': [cleave, shards, unit('Ice age', 'Freeze targets for 5 seconds.', hit({ freeze: 5 }))],
  berserker: [force, hot, blood],
  cannon: [reach, cleave, hatch('Rolling reserve', 'A cannon cart rolls out on destruction.', 'cannon-cart', 1)],
  firecracker: [quick, jolt, double],
  'goblin-gang': [shield, spark, curse],
  'skeleton-barrel': [fleet, brood, nova],
  'skeleton-dragons': [cleave, chill, double],
  rascals: [armor, jolt, rally],
  'royal-recruits': [fleet, air, shards],
  'heal-spirit': [fleet, flurry, haste],
  'ice-golem': [armor, snow, nova],
  'suspicious-bush': [fleet, brood, wreck],
  'dart-goblin': [reach, chill, pierce],
  'elixir-golem': [quick, thorns, snow],
  tombstone: [rapid, harvest, wreck],
  'battle-ram': [armor, brood, nova],
  'bomb-tower': [reach, fuse, double],
  'flying-machine': [quick, cleave, double],
  furnace: [reach, rapid, harvest],
  'goblin-cage': [armor, thorns, brood],
  'goblin-drill': [rapid, shock, harvest],
  'goblin-demolisher': [quick, shove, ambush],
  'minion-giant': [force, wing, nest],
  zappies: [quick, chill, double],
  'inferno-tower': [reach, chill, snow],
  'royal-hogs': [fleet, spark, shards],
  'barbarian-hut': [armor, harvest, rapid],
  'three-musketeers': [reach, cleave, double],
  'wall-breakers': [fleet, shield, nova],
  'dark-prince': [shield, hot, nest],
  hunter: [quick, shove, double],
  'rune-giant': [armor, regen, rally],
  bowler: [quick, chill, unit('Long roll', 'Boulders travel 13 tiles and push targets back 3 tiles.',
    d => { d.pierce = 13; d.onHit = { ...d.onHit, knockback: 3 }; })],
  'cannon-cart': [reach, shield, double],
  'goblin-giant': [fleet, squad, quake],
  'x-bow': [force, chill, double],
  'electro-giant': [armor, spark, quake],
  pekka: [fleet, air, blood],
  fisherman: [force, shove, vortex],
  princess: [cleave, burn, double],
  'royal-ghost': [quick, ambush, vortex],
  'electro-wizard': [reach, shock, storm],
  lumberjack: [quick, blood, nest],
  'magic-archer': [quick, chill, curse],
  'mother-witch': [reach, jolt, unit('Boar trail', 'Each attack summons a cursed hog, once every 3s.',
    addHitSpawn('mother-witch--cursed-hog', 3))],
  'night-witch': [rapid, harvest, storm],
  phoenix: [quick, thorns, nova],
  'goblin-machine': [armor, ambush, quake],
  'ram-rider': [fleet, shock, snow],
  ronin: [reach, blood, quake],
  sparky: [quick, unit('Blackout', 'Shots stun everything in the blast for 1.5s.', hit({ stun: 1.5 })), double],
  'spirit-empress': [quick, jolt, wing],
  'lava-hound': [fleet, brood, nest],
  'little-prince': [reach, jolt, nest],
  'golden-knight': [armor, blood, quake],
  'mighty-miner': [fleet, chill, thorns],
  'skeleton-king': [armor, ambush, curse],
  'barbarian-king': [shield, rally, vortex],
  'archer-queen': [quick, chill, pierce],
  goblinstein: [armor, regen, thorns],
  monk: [force, air, thorns],
  'boss-bandit': [quick, ambush, deflect],
  comet: [wide, ash, across],
  shardstorm: [spell('Long volley', 'Fire two extra volleys.', s => { s.waves += 2; }), cascade, thunder],
  stasis: [wide, ash, echo],
  jolt: [spell('Power cut', 'Stun for 1.6s.', patch({ stun: 1.6 })), echo, thunder],
  overclock: [linger, spell('Overdrive', 'Boost allies by 90%.', patch({ haste: .9 })), across],
  blight: [linger, swirl, across],
  maelstrom: [wide, ash, thunder],
  rockslide: [roll, echo, across],
  seedpod: [summon('Air cover', 'Three bats fly out on landing.', 'bat', 3), more, haste],
  skyfork: [spell('Branching bolt', 'Strike up to 6 enemies.', patch({ strikes: 6 })), swirl, across],
  'giant-snowball': [wide, blizzard, echo],
  'royal-delivery': [spell('Express mail', 'Land in 1 second.', patch({ delay: 1 })), more, haste],
  earthquake: [linger, spell('Upheaval', 'Also hit flying troops and slow by 75%.', patch({ groundOnly: false, slow: .75 })), echo],
  rocket: [wide, swirl, ash],
  'barbarian-barrel': [roll, more, echo],
  'goblin-curse': [wide, swirl, summon('Green tide', 'Summon five goblins inside the curse.', 'goblin', 5)],
  clone: [wide, haste, blizzard],
  vines: [spell('Overgrowth', 'Root up to six targets.', patch({ count: 6 })), linger, echo],
  void: [spell('Rapid pulses', 'Strike every 0.6s.', patch({ waveGap: .6 })), swirl, echo],
  mirror: [spark, haste, guard],
  graveyard: [spell('Mass rising', 'Summon 18 skeletons.', patch({ count: 18 })), haste, across],
};

export function modifiersFor(id) {
  return recipes[CARD_BY_ID[id].baseId || id];
}

export function unpackModifier(key) {
  const [id, tier] = key.split(':');
  const recipe = modifiersFor(id);
  const effect = tier === 'legendary'
    ? { title: 'All three effects', desc: recipe.map(m => m.desc).join(' ') }
    : recipe[TIERS.indexOf(tier)];
  return { id, tier, ...effect };
}

// Resolve by the selected deck slot even if the current cycle deploys a base
// form, or Mirror substitutes a different card. Never mutate shared card data.
export function modifiedDeployment(card, id, tier) {
  const recipe = modifiersFor(id);
  const mods = tier === 'legendary' ? recipe : [recipe[TIERS.indexOf(tier)]];
  const result = { ...card, mods };
  if (card.spell) {
    result.spell = { ...card.spell };
    for (const m of mods) m.edit?.(result.spell);
  }
  return result;
}

export function modifiedUnit(base, mods) {
  const def = { ...base };
  for (const m of mods) m.modify?.(def);
  return def;
}

export function followUps(world, team, card, x, z) {
  for (const { follow } of card.mods) {
    if (!follow) continue;
    const extra = typeof follow === 'string' ? card.spell : follow;
    const delay = (card.spell?.delay ?? .5) + (follow === 'repeat' ? 1.2 : 0);
    const radius = extra.radius ?? extra.halfWidth;
    world.pending.push({ kind: extra.kind, team, x: follow === 'across' ? -x : x, z,
      radius, delay, timeLeft: delay, cardId: card.id, spell: extra, wave: 0 });
  }
}

