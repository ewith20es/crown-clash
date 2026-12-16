// Royal arena models. The Desktop rig still owns movement, attacks, deployment,
// hit flashes, freeze/haste states, shadows and disposal.
import { registerUnit, baseModel } from './registry.js';
import { defineModel, unitView, teamPalette, col, walkLegs, swing, pose, aimLocal, impact, buildUp } from './kit.js';
import { faceModel } from './faces.js';
import { keep } from './keep.js';
import { recoveryTime } from '../motion.js';
import { turretTube, drill, goblinHead, barrel, skull, ink, iron, brass, ivory, bark } from './details.js';
import { UNITS } from '../../data/cards.js';

const skin = col(0xf6c18b), steel = col(0xaebed0), dark = col(0x23344c);
const gold = col(0xffcc55), leather = col(0x704731), bone = col(0xf4e6c5);
const pink = col(0xe85ba6), purple = col(0x9862cf), ginger = col(0xe78b32);
const profiles = {
  warden: { h: 1.65, w: .35, knight: true },
  scout: { h: 1.4, w: .24, archer: true },
  colossus: { h: 2.7, w: .66, giant: true },
  longshot: { h: 1.75, w: .28, musket: true },
  breaker: { mini:true, h: 1.7, w: .37, pekka: true },
  mite: { h: .95, w: .16, skeleton: true },
  goblin: { h: 1.1, w: .21, goblin: true },
  speargoblin: { h: 1.1, w: .21, goblin: true, spear: true },
  barbarian: { h: 1.65, w: .34, barbarian: true },
  wizard: { h: 1.75, w: .29, wizard: true },
  valkyrie: { h: 1.75, w: .34, valkyrie: true },
  royalgiant: { royal:true, hair:0xde701e, h: 2.7, w: .66, giant: true, musket: true },
  glimmer: { elite:true, h: 1.85, w: .4, barbarian: true, knight: true },
  sage: { h: 1.9, w: .4, executioner: true, valkyrie: true },
  gyrolancer: { h: 2.4, w: .35, knight: true, spear: true, mount: 'horse' },
  ramhorn: { h: 2.11, w: .37, rider:true, hair:0x281934, skin:0xab5933, mount: 'hog' },
  prismguard: { h: 1.25, w: .22, skeleton: true, spear: true, shield: true },
  boilerback: { big:true, h: 2.6, w: .55, skeleton: true, bomb: true },
  frostsnail: { hair:0x62d9ff, h: 1.7, w: .28, wizard: true, ice: true },
  bloomtender: { hair:0xffcb4a, h: 1.8, w: .29, healer: true, barbarian: true },
  gearwright: { h: 1.8, w: .29, wizard: true, witch: true },
  shardlynx: { h: 1.6, w: .27, bandit: true },
  titan: { h: 2.8, w: .6, pekka: true, mega: true },
  slingtoad: { h: 1.1, w: .2, skeleton: true, bomb: true },
  drillworm: { h: 1.5, w: .31, knight: true, miner: true },
};

Object.assign(profiles, {
  'archer-queen':{h:2.1,w:.33,archer:true,crossbow:true,crown:true,hair:0x792ca0},
  'sneaky-archer':{h:1.55,w:.29,archer:true,veil:true,hair:0x25c4bc},
  'barbarian-king':{h:2.45,w:.58,barbarian:true,crown:true,ember:true,hair:0x803247},
  'princess':{h:1.7,w:.24,archer:true,crown:true,hair:0x38243f},
  'magic-archer':{h:1.85,w:.28,archer:true,hair:0x4ad0ce},
  'little-prince':{h:1.35,w:.24,musket:true,crown:true},
  'golden-knight':{h:2,w:.4,knight:true,golden:true},
  'skeleton-king':{h:2.5,w:.58,skeleton:true,crown:true,mega:true},
  'mighty-miner':{h:2,w:.47,knight:true,miner:true,musket:true},
  'monk':{h:1.9,w:.36,barbarian:true,monk:true},
  'boss-bandit':{h:2.3,w:.46,bandit:true},
  'goblinstein':{h:1.55,w:.33,goblin:true,wizard:true},
  'goblinstein--monster':{h:2.7,w:.62,goblin:true,giant:true},
  'ronin':{h:1.85,w:.36,knight:true,ronin:true},
  'pekka':{h:2.5,w:.55,pekka:true},
  'dark-prince':{h:2.4,w:.36,knight:true,shield:true,mount:'horse'},
  'fisherman':{h:1.7,w:.4,barbarian:true,spear:true},
  'lumberjack':{h:1.8,w:.34,barbarian:true,valkyrie:true},
  'hunter':{h:1.8,w:.42,musket:true},
  'berserker':{h:1.6,w:.3,valkyrie:true},
  'firecracker':{h:1.5,w:.25,musket:true,hair:0xe28237},
  'dart-goblin':{h:1.1,w:.25,goblin:true,blowgun:true},
  'goblin-gang':{h:1.1,w:.21,goblin:true},
  'goblin-giant':{h:2.7,w:.66,goblin:true,giant:true},
  'rune-giant':{h:2.6,w:.65,giant:true,golden:true},
  'electro-giant':{h:2.7,w:.66,giant:true,electric:true},
  'royal-recruits':{h:1.7,w:.33,knight:true,spear:true,shield:true},
  'three-musketeers':{h:1.8,w:.29,musket:true},
  'rascals':{h:2.1,w:.5,barbarian:true},
  'rascals--rascal-girl':{h:1.4,w:.24,archer:true,hair:0xe66cc3},
  'night-witch':{h:1.8,w:.3,witch:true,wizard:true},
  'mother-witch':{h:1.75,w:.32,witch:true,wizard:true},
  'bowler':{h:2.3,w:.6,giant:true,bomb:true,bowler:true,skin:0x8571b9},
});
Object.assign(profiles,{
  'royal-ghost':{h:1.94,w:.38,ghost:true,crown:true,skin:0xacfffe,hair:0xaff6fc},
  'electro-wizard':{h:1.75,w:.31,zap:true,wizard:true,hair:0x27234d},
  'wall-breakers':{h:1.14,w:.22,skeleton:true,barrel:true},
  'wall-breaker-runner':{h:1.11,w:.21,skeleton:true,cap:true},
  'skeleton-general':{h:1.41,w:.26,skeleton:true,crown:true,shield:true},
  'goblin-demolisher':{h:1.45,w:.3,goblin:true,bomb:true,pack:true},
  'goblin-demolisher--kamikaze-form':{h:1.45,w:.3,goblin:true,barrel:true},
  'goblin-cage--goblin-brawler':{h:1.8,w:.48,goblin:true,brawler:true},
  'suspicious-bush--bush-goblin':{h:1.28,w:.26,goblin:true,bush:true},
  'ram-rider':{h:2.23,w:.35,rider:true,mount:'ram',skin:0x9d5436,hair:0xf9efe0},
  'ram-rider--rider':{h:1.69,w:.31,rider:true,skin:0x9d5436,hair:0xf9efe0},
  'spirit-empress-ground':{h:1.91,w:.32,crown:true,wizard:true,hair:0x773dba,spirit:true},
  'ability-guardian':{h:2,w:.44,knight:true,golden:true,shield:true},
  'ability-tombstone-giant':{...profiles.boilerback,cap:true},
  'ability-skeletrooper':{...profiles.mite,cap:true},
  'ability-decoy':{...profiles['magic-archer'],ghost:true},
});
for (const [id,params] of Object.entries({
  'mighty-miner':{auger:true,hair:0xd56924},'boss-bandit':{boss:true},'dark-prince':{dark:true},
  'little-prince':{crossbow:true,hair:0x553829},'goblinstein':{scientist:true},'goblinstein--monster':{monster:true},
  'hunter':{hunter:true,hair:0x472438},'firecracker':{flame:true,hair:0xf35598},'fisherman':{fisher:true,hair:0xf09036},
  'lumberjack':{lumber:true,hair:0xd26120},'night-witch':{night:true},'mother-witch':{mother:true,hair:0xf6e3dc},
  'goblin-giant':{basket:true},'rascals':{rascal:true,hair:0x61322a},'berserker':{hair:0xfb6436},
  'monk':{hair:0xdcd4c8},'golden-knight':{hair:0xffbf35},'royal-recruits':{dark:true}
}))Object.assign(profiles[id],params);
for (const [id,u] of Object.entries(UNITS)) {
  if (!u.variant) continue;
  const profile = profiles[id] ?? profiles[baseModel(u)];
  if (profile) profiles[id] = { ...profile, variant:u.variant };
}

function royalTroop(type, team) {
  const p = profiles[type], { h, w } = p;
  const def = defineModel(`royale:${type}:${team}`, m => {
    const pal = teamPalette(team), face = p.skeleton ? bone : p.goblin ? col(0x7dc94b) : p.skin ? col(p.skin) : skin;
    const plate = p.golden || p.variant === 'hero' ? gold : p.variant === 'evolution' ? col(0x574a78) : steel;
    const bodyColor = p.pekka ? iron : p.rider||p.brawler ? face : p.skeleton ? bone : p.healer ? ivory :
      p.ghost ? 0x73cbe1 : p.barbarian ? face : p.giant ? leather : p.knight ? plate :
      p.witch||p.bandit||p.executioner ? 0x49285d : p.archer ? 0x43896d : pal.main;
    const hip = h * (p.mount ? .4 : .29), shoulder = h * .627, head = h * .832;
    const boot = p.skeleton ? bone : p.pekka ? iron : p.ghost ? 0x62cbe1 : leather;
    for (const side of [-1,1]) {
      const start = side*w*.5, end = side*w*(p.mount ? 1.25 : .59);
      const leg = m.part(side<0?'legR':'legL',{pivot:[start,hip,0]}).paint;
      leg.limb([start,hip,0],[end,h*(p.mount ? .266 : .107),0],w*.335,w*.29,p.skeleton?bone:p.pekka?iron:pal.dark);
      leg.box(w*.81,h*.147,w*1.13,boot,{at:[end,h*(p.mount ? .253 : .076),w*.19],bevel:w*.144,c2:p.skeleton?0xc1b094:ink});
      if (!p.skeleton) leg.cyl(w*.401,w*.36,h*.068,p.pekka?steel:0x96532d,{at:[end,h*(p.mount ? .3 : .15),0],seg:9});
    }
    const torso = m.part('torso', { pivot: [0, hip, 0] });
    let b = torso.paint;
    if (p.mount) {
      const hog = p.mount==='hog', ram = p.mount==='ram', animal = hog?0xae5941:ram?ivory:p.dark?iron:0xb57344;
      b.ball(.5, .4, .83, animal, { at: [0, .55, .1] });
      b.ball(.32, p.mount === 'hog' ? .3 : .55, .35, animal, { at: [0, .8, .72] });
      b.ball(.271,.19,.158,hog?0xe68a78:dark,{at:[0,.751,1.043]});
      b.torus(.417,.068,pal.main,{at:[0,.57,.29],rot:[1.46,0,0],scale:[1.19,1,1]});
      b.tube([[0,.621,-.65],[0,.81,-.92],[0,.46,-1.09]],[.071,.12,.024],hog?pink:ink);
      if (!hog) b.ball(.156,.39,.36,pal.main,{at:[0,1.14,.57],c2:pal.dark});
      for (const s of [-1,1]) {
        b.sphere(.048,ink,{at:[s*.1,.77,1.18],seg:7});
        if (hog) b.cone(.072,.234,ivory,{at:[s*.241,.753,1.1],rot:[.32,0,-s*.31]});
        if (ram) b.torus(.18,.082,brass,{at:[s*.307,1.08,.734],rot:[0,0,1.57]});
        b.ball(.084,.087,.063,ivory,{at:[s*.218,.93,.966]});
      }
      for (const x of [-1, 1]) {
        b.cone(.13, .3, animal, { at: [x * .22, 1.12, .65], rot: [0, 0, -x * .3] });
        b.sphere(.048, ink, { at: [x * .222, .937, 1.019] });
        for (const z of [-.4, .55]) {
          const leg = m.part('hoof'+x+':'+z,{pivot:[x*.33,.5,z]}).paint;
          leg.limb([x*.33,.5,z],[x*.36,.12,z],.138,.097,animal);
          leg.box(.212,.142,.249,ink,{at:[x*.36,.083,z]});
        }
      }
    }
    if (!p.skeleton) b.ball(w*1.06,h*.251,w*.816,bodyColor,{ at:[0,h*.482,0], seg:14,rings:9,c2:p.pekka?ink:0x593635 });
    else b.cyl(w*.21,w*.28,h*.42,bone,{at:[0,h*.49,0]});
    if (p.wizard||p.archer||p.bandit||p.ghost||p.healer||p.valkyrie) {
      b.cyl(w*.874,w*1.08,h*.219,bodyColor,{at:[0,h*.287,0],c2:p.ghost?0xb9ffff:pal.dark,seg:12});
      b.cyl(w*1.087,w*1.1,h*.035,p.witch?0xbd56e8:brass,{at:[0,h*.195,0],seg:12});
    }
    if (!p.skeleton||p.shield||p.big) b.ball(w*1.11,h*.064,w*.809,p.ghost?ivory:pal.main,{at:[0,h*.65,-.012],c2:pal.dark});
    if (p.bandit||p.rider||p.barbarian||p.brawler) b.box(w*.314,h*.369,w*.15,leather,{at:[0,h*.514,w*.756],rot:[0,0,-.64]});
    if (p.bush) for (const s of [-1,1]) b.ball(.18,.28,.19,0x388d37,{at:[s*.21,h*.65,-.04],rot:[0,0,-s*.9]});
    if (p.pack||p.basket) {
      barrel(b,[0,h*.59,-w],w*1.16);
      if (p.basket) for (const s of [-1,1]) goblinHead(b,[s*.31,h*.861,-w*1.27],1.02,pal.main);
    }
    if (p.monster) for (const s of [-1,1]) b.cyl(.12,.12,.32,steel,{at:[s*w*1.13,h*.754,0],rot:[0,0,1.57]});
    // Broad, layered armour and exposed chest make silhouettes readable from the arena camera.
    if (p.knight || p.pekka) {
      const armour = p.pekka ? p.mini ? 0x425f86 : p.mega ? iron : 0x353358 : p.dark ? iron : plate;
      torso.metal.box(w * 1.65, h * .29, w * 1.56, armour,
        {at:[0,h*.53,.02],bevel:w*.18});
      b.box(w*.28,h*.3,.04,pal.main,{at:[0,h*.53,w*.874],bevel:.015});
      for (const x of [-1,1]) {
        b.ball(w*.58,h*.086,w*.72,armour,{at:[x*w*.97,shoulder,.01],seg:12});
        torso.metal.sphere(w*.075,gold,{at:[x*w*.63,h*.62,w*.84],seg:8});
      }
    }
    if (p.golden&&p.giant) {
      for (const side of [-1,1]) {
        b.ball(.351,.189,.388,0x315277,{at:[side*w,shoulder,.024],c2:iron});
        torso.glow.crystal(.119,.341,0x73fbff,{at:[side*w,shoulder+.09,.334],sides:4});
      }
      b.torus(.345,.062,brass,{at:[0,h*.542,-.518],rot:[1.57,0,0]});
      torso.glow.crystal(.15,.45,0x6be6ff,{at:[0,h*.542,-.534],sides:4});
    }
    if (p.giant && !p.skeleton) {
      b.ball(w*.74,h*.13,w*.25,face,{at:[0,h*.62,w*.59]});
      for (const x of [-1,1]) b.box(w*.24,h*.25,.08,leather,{at:[x*w*.48,h*.59,w*.79],rot:[0,0,x*.22],bevel:.03});
      for (let i = 0;i<3;i++) b.limb([-.13,h*(.51+i*.04),w*.86],[.13,h*(.53+i*.04),w*.86],.022,.022,bone);
    }
    if (p.lumber) {
      b.ball(.203,.241,.196,0xb94bfb,{at:[-.207,h*.473,-.316],c2:0x621782});
      b.cyl(.098,.108,.136,brass,{at:[-.207,h*.618,-.316]});
    }
    if (p.archer) {
      b.box(w*.27,h*.28,.06,leather,{at:[0,h*.53,w*.69],rot:[0,0,-.45],bevel:.02});
      b.group({at:[w*.89,h*.592,-w*1.05],rot:[-.19,0,-.305]},g => {
        g.cyl(w*.4,w*.291,h*.343,leather,{seg:10,c2:ink});
        g.cyl(w*.403,w*.404,h*.036,brass,{at:[0,h*.149,0],seg:10});
        for (let i = -1;i<=1;i++) {
          g.limb([i*w*.226,h*.089,0],[i*w*.226,h*.314,0],.016,.016,bone,{rings:2,seg:6});
          g.box(.043,h*.092,.086,pal.light,{at:[i*w*.226,h*.298,0]});
        }
      });
    }
    const cape = m.part('cape',{pivot:[0,shoulder,-w*.6],parent:'torso'});
    if (p.knight || p.archer || p.wizard || p.crown || p.variant === 'hero') {
      const cloth = p.variant==='hero'?0x7639b2:p.witch?0x732c99:pal.main;
      cape.paint.group({at:[0,shoulder,-w*.823],rot:[.32,0,0]},g => {
        g.extrude([[-w*.82,0],[w*.82,0],[w*1.052,-h*.37],[0,-h*.44],[-w*1.052,-h*.37]],.06,
          cloth,{bevel:.018,c2:pal.dark});
        g.extrude([[-w*.94,-h*.313],[0,-h*.364],[w*.94,-h*.313],[w*.94,-h*.349],[0,-h*.406],[-w*.94,-h*.349]],.017,
          p.variant==='evolution'?0xdb70ff:brass,{at:[0,0,-.035]});
        g.crystal(w*.274,h*.163,p.variant?brass:pal.light,{at:[0,-h*.194,-.046],sides:4,scale:[1,1,.37]});
      });
    }
    if (!p.skeleton) {
      b.cyl(w*1.13,w*1.13,h*.083,leather,{at:[0,h*.35,0],scale:[1,1,.824],seg:12,c2:ink});
      b.box(w*.4,h*.07,.06,gold,{at:[0,h*.35,w*.946],bevel:.015});
      if (p.pekka) {
        b.box(w*1.34,h*.227,w*.241,iron,{at:[0,h*.514,-w*.811],bevel:w*.116});
        for (const s of [-1,1]) b.box(w*.214,h*.153,.063,pal.main,{at:[s*w*.301,h*.51,-w*.959]});
      } else if (p.giant||p.barbarian||p.rider||p.brawler) {
        for (const s of [-1,1]) b.box(w*.241,h*.33,.094,leather,{at:[s*w*.263,h*.512,-w*.758],rot:[0,0,s*.491]});
        b.ball(w*.26,w*.23,.076,brass,{at:[0,h*.473,-w*.822]});
      }
    } else {
      for (let i = 0; i < 3; i++) b.torus(w * .85, .028, bone, { at: [0, h * (.43 + i * .07), 0], scale: [1, 1, .6], seg: 10 });
    }
    const headPart = m.part('head',{pivot:[0,head,0],parent:'torso'});
    b = headPart.paint;
    faceModel(headPart,p,pal,face,plate,head,w,h);
    if (p.electric) for (const s of [-1,1]) {
      torso.metal.cyl(.18,.19,1.15,steel,{at:[s*.61,h*.724,-.39]});
      for (let i = 0;i<3;i++) b.torus(.22,.048,brass,{at:[s*.61,h*.86+i*.16,-.39]});
      torso.glow.sphere(.18,0x7cfeff,{at:[s*.61,h*1.006,-.39]});
    }
    if (p.blowgun) {
      const mouth = head - h * .07;
      const shaft = col(0xc69845), caneBand = col(0x785321);
      b.cyl(w * .97, w * .99, .08, pal.main, { at: [0, head + .09, 0], seg: 14 });
      for (const side of [-1, 1]) {
        b.ball(.055, .19, .038, side < 0 ? pink : pal.main,
          { at: [side * .09, head + .28, -.08], rot: [-.28, 0, side * -.32] });
      }
      b.limb([0, mouth, w * .79], [0, mouth, 1.22], .047, .062, shaft);
      for (const z of [.34, .66, .95, 1.19]) {
        b.cyl(.065, .065, .032, caneBand, { at: [0, mouth, z], rot: [Math.PI / 2, 0, 0], seg: 12 });
      }
      b.cyl(.044, .044, .008, dark, { at: [0, mouth, 1.225], rot: [Math.PI / 2, 0, 0], seg: 12 });
    }
    if (p.healer) for (const s of [-1,1]) for (let i = 0;i<3;i++)
      torso.paint.ball(.123,.49-i*.062,.116,ivory,{at:[s*(.53+i*.117),h*.698-i*.089,-.231],rot:[0,0,-s*(.67+i*.28)],c2:0xffcb80});
    if (p.variant) {
      const accent = p.variant==='hero'?gold:col(0xd36aff);
      for (const x of [-1,1]) {
        torso.metal.ball(w*.5,h*.065,w*.6,accent,{at:[x*w,shoulder+.04,0],seg:10});
        if (p.variant==='evolution') torso.glow.crystal(w*.15,h*.2,accent,{at:[x*w*1.04,shoulder+h*.13,0],rot:[0,0,-x*.35]});
      }
      torso.glow.crystal(w*.18,h*.12,accent,{at:[0,h*.56,w*.76],sides:4});
    }
    const arm = (name, sign) => {
      const part = m.part(name, { pivot: [sign * w, shoulder, 0], parent: 'torso' });
      if (p.blowgun) {
        const elbow = [sign * w * 1.15, h * .49, .18];
        const grip = [sign * .045, head - h * .09, sign < 0 ? .36 : .59];
        part.paint.limb([sign * w, shoulder, 0], elbow, .08, .063, face);
        part.paint.limb(elbow, grip, .063, .046, face);
        part.paint.ball(.068, .063, .075, face, { at: grip });
        return part;
      }
      part.paint.limb([sign*w,shoulder,0],[sign*w*1.15,h*.43,w*.25],w*.36,w*.3,p.pekka?iron:face);
      if (p.wizard||p.archer||p.bandit||p.musket) part.paint.ball(w*.43,h*.08,w*.438,p.wizard?bodyColor:pal.main,{at:[sign*w,h*.598,0],c2:pal.dark});
      part.paint.sphere(w * (p.giant||p.brawler ? .467 : .36), p.pekka ? dark : face, { at: [sign * w * 1.15, h * .43, w * .25], seg: 12 });
      if (!p.skeleton) part.paint.cyl(w*.33,w*.3,h*.065,p.pekka?steel:leather,{at:[sign*w*1.13,h*.48,w*.22],seg:10});
      return part;
    };
    const right = arm('armR', -1), left = arm('armL', 1);
    if (p.ember) {
      // Ember Court crest, layered mantle and a matching luminous gauntlet.
      torso.paint.ball(.78,.22,.5,col(0x71304c),{at:[0,shoulder,0]});
      for (const sign of [-1,1]) {
        torso.metal.ball(.34,.2,.42,gold,{at:[sign*w,shoulder,.04]});
        torso.glow.crystal(.08,.28,col(0xff713c),{at:[sign*w,shoulder+.21,0]});
      }
      left.metal.box(.56,.62,.56,col(0x38254d),{at:[w*1.15,h*.45,.2],bevel:.12});
      for (const y of [.37,.53]) left.metal.cyl(.35,.35,.09,gold,{at:[w*1.15,h*y,.2],seg:8});
      left.glow.crystal(.15,.32,col(0xff8140),{at:[w*1.15,h*.45,.49],sides:4});
    }
    if (p.veil) {
      headPart.paint.ball(.28,.13,.2,col(0x30315b),{at:[0,head-.12,.1]});
      headPart.glow.crystal(.055,.16,col(0x89fff4),{at:[0,head+.22,.17]});
    }
    if (p.shield) {
      const shield = m.part('shield',{parent:'armL'}).paint, size = p.skeleton ? .29 : .381;
      shield.group({at:[w*1.21,h*.481,.33],rot:[1.57,0,0]},g => {
        g.cyl(size,size,.12,brass,{seg:10});
        g.cyl(size*.87,size*.87,.155,pal.dark,{seg:10});
        g.ball(size*.37,.108,size*.37,steel,{at:[0,.075,0]});
      });
    }
    if (p.knight && p.variant === 'hero' && !p.shield) {
      const outline = [[-.22, .2], [0, .27], [.22, .2], [.19, -.09], [0, -.29], [-.19, -.09]];
      const at = [w * 1.22, h * .48, w * .69];
      left.metal.extrude(outline, .07, gold, { at, bevel: .025 });
      left.paint.extrude(outline.map(([x, y]) => [x * .78, y * .78]), .045, pal.main, { at: [at[0], at[1], at[2] + .05] });
      left.metal.crystal(.07, .13, gold, { at: [at[0], at[1], at[2] + .1], sides: 4 });
    }
    const grip = [-w*1.15,h*.43,w*.25];
    if (p.barrel) {
      barrel(torso.paint,[0,h*.523,w*1.955],.47,[0,0,1.57]);
      torso.glow.crystal(.067,.26,0xff791c,{at:[-.26,h*.89,.431]});
    } else if (p.bowler) {
      right.paint.rock(.476,0x928c9e,{at:[-w*1.21,h*.52,.578],detail:2,c2:iron});
    } else if (p.bomb) {
      right.paint.sphere(h * .16, dark, { at: [-w * 1.2, h * .48, .35], seg: 16 });
      right.paint.limb([-w * 1.2, h * .63, .35], [-w, h * .7, .35], .025, .02, leather);
      right.glow.sphere(.06, gold, { at: [-w, h * .7, .35] });
    }
    if (p.skeleton&&p.crown&&!p.shield) {
      right.paint.cyl(.065,.07,1.466,leather,{at:[grip[0],h*.558,.18]});
      right.paint.box(.619,.498,.555,iron,{at:[grip[0],h*.798,.18],bevel:.129});
      skull(right.paint,[grip[0],h*.798,.456],.836);
    } else if (p.rider) {
      right.paint.group({at:grip,rot:[.29,0,.22]},g => {
        g.cyl(.054,.046,1.12,leather,{at:[0,.32,0]});
        if (p.mount==='hog') {
          g.box(.48,.35,.495,iron,{at:[0,.81,0],bevel:.073});
          g.box(.5,.274,.139,brass,{at:[0,.81,0]});
        } else {
          g.torus(.197,.042,brass,{at:[0,.79,0],rot:[1.57,0,0]});
          g.sphere(.138,ink,{at:[0,.969,0]});
        }
      });
    } else if (p.auger) {
      drill(right.paint,[-w*1.11,h*.45,.201],.747,[1.44,0,0]);
    } else if (p.miner) {
      right.paint.cyl(.045,.045,1.26,leather,{at:[grip[0],h*.533,grip[2]]});
      right.metal.extrude([[-.16,.24],[.16,.24],[.168,0],[0,-.172],[-.168,0]],.072,steel,{at:[grip[0],.314,grip[2]],bevel:.027});
    } else if (p.fisher) {
      right.metal.torus(.106,.039,steel,{at:[grip[0],h*.873,.136],rot:[1.57,0,0]});
      right.metal.cyl(.044,.044,1.11,iron,{at:[grip[0],h*.492,.136]});
      right.metal.tube([[-.85,.632,.136],[-.756,.388,.136],[grip[0],.265,.136],[-.146,.388,.136],[-.061,.632,.136]],
        [.021,.119,.077,.119,.021],steel);
    } else if (p.witch||p.spirit) {
      right.paint.cyl(.046,.056,1.494,leather,{at:[grip[0],.91,.074]});
      right.paint.torus(.195,.052,brass,{at:[grip[0],1.68,.075],rot:[1.57,0,0]});
      if (p.mother) skull(right.paint,[grip[0],1.68,.082],.71);
      else right.glow.crystal(.124,.394,p.night?0x66e6ff:0xef6dff,{at:[grip[0],1.691,.08]});
    } else if (p.zap||p.scientist) {
      for (const [a,s] of [[left,1],[right,-1]]) a.glow.tube([[s*w*1.11,h*.417,.12],[s*w*1.65,h*.558,.23],[s*w*1.42,h*.612,.271],[s*w*1.86,h*.754,.21]],
        [.046,.053,.045,.009],0x62edff);
    } else if (p.wizard) {
      const tint = p.ice?0x60caff:0xff6114;
      right.paint.sphere(.139,brass,{at:[grip[0],h*.43,.221]});
      for (const s of [-1,0,1]) right.glow.crystal(.102,s ? .341 : .567,p.ice?0xe4faff:0xffea69,
        {at:[grip[0]+s*.102,h*.584,.28],rot:[.16,0,-s*.37],c2:tint});
    } else if (p.spear) {
      right.paint.limb([-w*1.15,.213,.105],[-w*1.15,h*1.162,.1],.036,.031,leather);
      if (p.mount) {
        for (let j = 0;j<5;j++) right.paint.cyl(.057,.057,.146,j%2?ivory:pal.main,{at:[grip[0],h*.592+j*.151,.1]});
        right.paint.cone(.138,.284,brass,{at:[grip[0],h*.517,.103]});
      }
      right.metal.cone(.065, .23, steel, { at: [-w * 1.15, h * 1.219, .1], seg: 4 });
    } else if (p.valkyrie) {
      right.paint.limb([grip[0]+.118,h*.239,.03],[grip[0]-.319,h*.917,.163],.054,.048,leather);
      right.metal.group({at:[grip[0]-.273,h*.834,.153],rot:[-.23,-.391,.29],scale:p.lumber ? .817 : 1},g => {
        g.mirrorX(side => side.extrude([[0,.095],[.365,.256],[.438,.071],[.421,-.157],[.328,-.279],[0,-.084]],.123,steel,{bevel:.03,c2:iron}));
        g.box(.129,.366,.149,brass,{bevel:.039});
      });
    } else if (p.crossbow) {
      const x = -w * .9, y = h * .48;
      right.paint.box(.14, .13, .95, leather, { at: [x, y, .47], bevel: .04 });
      right.metal.tube([[x - .43, y, .57], [x - .31, y, .74], [x, y, .82], [x + .31, y, .74], [x + .43, y, .57]],
        [.025, .064, .065, .064, .025], gold, { sides: 8 });
      for (const side of [-1, 1]) right.paint.limb([x + side * .43, y, .57], [x, y + .04, .24], .012, .012, bone);
      right.metal.limb([x, y + .09, .23], [x, y + .09, 1.07], .021, .021, steel);
      right.metal.cone(.059, .14, gold, { at: [x, y + .09, 1.10], rot: [Math.PI / 2, 0, 0], seg: 4 });
    } else if (p.archer) {
      const cx = w*1.15, cy = h*.43;
      left.paint.group({at:[cx,cy,w*.287],rot:[0,.5,-.28]},g => {
        g.tube([[0,.589,-.15],[0,.381,.035],[0,0,0],[0,-.381,.035],[0,-.589,-.15]],
          [.021,.057,.044,.057,.021],brass,{sides:7});
        g.tube([[0,.589,-.15],[0,0,-.249],[0,-.589,-.15]],.012,ivory,{sides:4});
        g.limb([.035,0,-.25],[.035,0,.651],.023,.023,leather);
        g.cone(.065,.171,pal.main,{at:[.035,0,.69],rot:[1.57,0,0],seg:4});
      });
    } else if (p.royal||p.hunter||p.flame) {
      turretTube(right.paint,[grip[0],h*.465,.419],p.royal?1.14:p.hunter ? .756 : .57,p.flame?1.18:1.46,p.flame?pal.main:brass);
      if (p.flame) right.paint.cone(.171,.313,0xec3a41,{at:[grip[0],h*.711,1.016],rot:[1.18,0,0]});
    } else if (p.musket) {
      right.paint.box(.17, .2, .68, leather, { at: [-w, h * .48, .42], bevel: .05 });
      right.metal.cyl(.085, .085, .9, steel, { at: [-w, h * .53, .85], rot: [Math.PI / 2, 0, 0], seg: 14 });
      right.paint.cyl(.062, .062, .012, dark, { at: [-w, h * .53, 1.31], rot: [Math.PI / 2, 0, 0] });
      right.metal.torus(.09, .025, gold, { at: [-w, h * .53, 1.28], rot: [Math.PI / 2, 0, 0] });
    } else if (p.bandit) {
      right.paint.cyl(.098,.047,.88,leather,{at:[grip[0],h*.6,.077],c2:ink});
      for (const y of [.706,.817]) right.paint.cyl(.115,.115,.086,p.boss?brass:steel,{at:[grip[0],h*y,.077]});
    } else if (!p.giant && !p.bomb && !p.barrel && !p.brawler && !p.mega && !p.monk && !p.blowgun) {
      const blade = p.pekka ? .15 : .085;
      right.metal.extrude([[-blade,0],[blade,0],[blade,h*.49],[0,h*.65],[-blade,h*.49]],.065,steel,{at:[-w*1.15,h*.43,w*.34],bevel:.012});
      right.metal.box(.022,h*.47,.025,bone,{at:[-w*1.15,h*.68,w*.385],bevel:.006});
      right.paint.box(w * 1.1, .07, .12, gold, { at: [-w * 1.15, h * .43, w * .34], bevel: .025 });
    }
    if (p.pekka&&!p.mini) for (const side of [-1,1]) {
      for (let i = 0;i<3;i++) torso.metal.cone(.088,.328,steel,{at:[side*w*(.951+i*.192),shoulder+.222,-.19+i*.156],rot:[.12,0,-side*(.185+i*.296)],seg:5});
    }
    if (p.mega&&!p.skeleton) for (const [part, sign] of [[right, -1], [left, 1]]) {
      part.metal.sphere(.401, iron, { at: [sign * w * 1.15, h * .43, .28], seg: 10 });
      for (let j = -1;j<=1;j++) part.metal.cone(.104,.296,steel,{at:[sign*(w*1.15+.338),h*.432+j*.16,.481],rot:[1.47,sign*1.05,0],seg:5});
    }
  });
  const v = unitView(type, team, def, { stride: p.giant||p.mount ? 1.3 : .83 });
  const hooves = p.mount?Object.entries(v.parts).filter(([key]) => key.startsWith('hoof')).map(([,part]) => part):null;
  v.animate = (dt, s, a) => {
    const { legL, legR, torso, armL, armR, head: headRig, cape } = v.parts;
    const heavy = p.giant || p.mega || p.bowler;
    const ranged = p.musket || p.archer || p.blowgun;
    const pull = buildUp(s.attackT, s.windup), kick = impact(s.attackT, s.windup, .23);
    const idle = Math.sin(s.time*2.76+a.seed) * (1-a.move);
    const step = Math.sin(a.walk) * a.move;
    const landing = -Math.sin(Math.PI * Math.max(0, Math.min(1, (s.deployFrac-.48)*3.6)));
    walkLegs(a, legL, legR, p.mount ? .09 : heavy ? .49 : .61, h*.048);
    const hit = swing(s.attackT, s.windup, s.hitSpeed);
    if (hooves) {
      walkLegs(a,hooves[0],hooves[1],.72,.071);
      walkLegs(a,hooves[3],hooves[2],.72,.071);
    }
    if (v.parts.shield) v.parts.shield.visible = s.shieldFrac>0||!UNITS[type].shield;
    const reach = ranged ? -.105*kick : pose(hit,-.049,0,.095);
    const home = torso.userData.home;
    torso.position.y = home.y + h * (.013*idle + Math.abs(step)*.038 - .036*pull + .057*landing);
    torso.position.x = home.x + step * w * (heavy ? .116 : .074);
    torso.position.z = home.z + reach*h;
    torso.rotation.x = .034 * idle + reach*1.27 - landing*.18;
    torso.rotation.z = step*(heavy ? .096 : .063) - (s.turn || 0)*.098;
    if (p.valkyrie && !p.executioner && !p.lumber && s.attackT >= 0) {
      const t = Math.min(1,s.attackT/(s.windup + recoveryTime(s.windup,s.hitSpeed)*.77));
      torso.rotation.y = t*t*(3-2*t) * Math.PI*2;
    } else {
      torso.rotation.y = step * .12 + pose(hit,-.34,0,.37)*(ranged ? .35 : 1);
    }
    armR.rotation.x = p.musket || p.archer ? pose(hit,-.18,-.055,.1) :
      p.wizard ? pose(hit,-.86,-.27,-1.27) : pose(hit,-.84,Math.sin(a.walk)*.28*a.move,1.12);
    armR.rotation.z = p.musket||p.archer||p.bomb||p.giant||p.blowgun ? 0 : .163;
    if (p.valkyrie) armR.rotation.z = .19;
    if (p.mount&&p.spear) armR.rotation.x = s.charged ? 1.38 : .61+Math.max(0,hit)*.784;
    if ((p.mega && !p.skeleton) || p.monk || (p.giant && !p.musket && !p.bowler) || p.brawler) {
      armR.rotation.x = pose(hit,.26,-.23+Math.sin(a.walk)*.23*a.move,-1.54);
    }
    armL.rotation.x = p.archer ? -.4 - pull*.31 : -step*.35 - .26*hit;
    if (p.archer) armR.rotation.x += pull*.65 - .16*kick;
    if (p.musket) armR.rotation.x -= kick*.26;
    if (p.wizard) armL.rotation.x -= .91*Math.max(0,hit) + pull*.41;
    const tracking = s.aimYaw == null ? Math.sin(s.time*1.38+a.seed)*.126*(1-a.move)
      : Math.max(-.45,Math.min(.45,Math.sin(s.aimYaw - v.root.rotation.y)));
    headRig.rotation.y += (tracking - step*.078 - hit*.088 - headRig.rotation.y) * (1 - Math.exp(-12*dt));
    headRig.rotation.x = -.21 + (ranged ? hit*.08 : -hit*.098) - idle*.041 + (s.flinch || 0)*.124;
    if (p.blowgun) {
      headRig.rotation.y *= .3;
      headRig.rotation.x = hit * .045;
      armR.rotation.x = armL.rotation.x = headRig.rotation.x;
    }
    const flutter = Math.sin(s.time*5+a.seed)*(.045+a.move*.093);
    cape.rotation.x = .051+a.move*.268+flutter+kick*.245+(s.charged ? .235 : 0);
    cape.rotation.z = Math.sin(a.walk-.7)*.092*a.move - (s.turn || 0)*.26;
    if (s.casting) {
      const lift = Math.sin(Math.PI * s.casting);
      armL.rotation.x -= lift * (p.ember ? 2.45 : 1.2);
      torso.rotation.z += lift * .16;
      cape.rotation.x -= lift * .74;
    }
    if (s.cloaked) cape.rotation.x -= .4 + .14 * Math.sin(s.time*11);
  };
  return v;
}

function royalTower(type, team) {
  const king = type === 'citadel', w = king ? 3.1 : 2.3, top = king ? 3.5 : 2.8;
  const def = defineModel(`royal-tower:${type}:${team}`, m => {
    const pal = teamPalette(team);
    keep(m.part('base').paint, w, top, pal, king);
    const turret = m.part('turret', { pivot: [0, top + .4, 0] });
    const chef = type==='royal-chef', duchess = type==='dagger-duchess', cannon = type==='cannoneer';
    const uniform = chef?ivory:duchess?0x673679:cannon?iron:pal.main;
    const faceY = king?top+1.389:top+1.196;
    const size = king ? .382 : .318;
    turret.paint.ball(king ? .494 : .373,.414,.326,uniform,{at:[0,top+.788,0],c2:pal.dark});
    faceModel(turret,{archer:!king&&!chef&&!cannon,crown:king||duchess,barbarian:king||chef,
      knight:cannon,hair:king||chef?ink:duchess?ivory:cannon?ginger:0x582038},pal,skin,steel,faceY,size,1.5);
    for (const s of [-1,1]) {
      turret.paint.ball(.156,.164,.169,skin,{at:[s*.34,top+.904,.281]});
      turret.paint.ball(.211,.179,.188,pal.main,{at:[s*.336,top+.936,0]});
    }
    if (king||cannon) {
      turretTube(turret.paint,[0,top+.851,.576],king?1.066:.873,1.48);
    } else if (chef) {
      turret.paint.cyl(.34,.298,.25,ivory,{at:[0,top+1.51,0]});
      for (let i = -1;i<=1;i++) turret.paint.sphere(.19,ivory,{at:[i*.203,top+1.746-Math.abs(i)*.066,0]});
      turret.paint.tube([[-.368,top+.891,.241],[0,top+.914,.71]],.049,bark);
      turret.paint.cyl(.409,.351,.088,iron,{at:[0,top+.936,.719],seg:14});
      for (let i = 0;i<3;i++) turret.paint.cyl(.28,.28,.066,0xe18432,{at:[0,top+1.003+i*.07,.719],c2:brass});
    } else if (duchess) {
      for (const s of [-1,1]) {
        turret.paint.box(.25,.073,.119,brass,{at:[s*.381,top+.997,.356]});
        turret.paint.crystal(.083,.684,steel,{at:[s*.463,top+1.238,.389],rot:[.184,0,-s*.346],sides:4});
      }
    } else {
      turret.paint.tube([[-.567,top+1.078,.267],[0,top+.91,.64],[.567,top+1.078,.267]],.059,gold);
      turret.paint.box(.06,.06,1.08,leather,{at:[0,top+.942,.623]});
      turret.paint.cone(.105,.261,steel,{at:[0,top+.942,1.198],rot:[1.57,0,0],seg:4});
    }
  });
  const v = unitView(type, team, def, { height: UNITS[type].height, deploy: 'none' });
  v.animate = (dt, s) => {
    const t = v.parts.turret;
    const idle = s.active ? Math.sin(s.time * .84 + v.anim.seed) : 0;
    const recoil = impact(s.attackT,s.windup,king ? .39 : .245);
    const draw = buildUp(s.attackT,s.windup);
    t.rotation.y = aimLocal(v,s,t.rotation.y, s.aimYaw == null ? 3 : 14, dt, idle*.205);
    t.rotation.x = -.17*recoil + .073*draw;
    const kick = (king || type === 'cannoneer' ? .296 : .162)*recoil;
    t.position.z = -Math.cos(t.rotation.y)*kick;
    t.position.x = -Math.sin(t.rotation.y)*kick;
    t.position.y = t.userData.home.y + .026*idle - .07*draw + .052*recoil;
    v.shade = s.hpFrac < .3 ? .74 : s.hpFrac < .6 ? .9 : 1;
  };
  return v;
}

for (const type of Object.keys(profiles)) registerUnit(type, team => royalTroop(type, team));
for (const type of ['spire','citadel','tower-princess','royal-chef','dagger-duchess','cannoneer']) registerUnit(type, team => royalTower(type, team));
