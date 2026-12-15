// Fortifications and mobile machines. The chassis stays planted while the head tracks its target.
import { registerUnit } from './registry.js';
import { defineModel, teamPalette, unitView, aimLocal, impact, buildUp } from './kit.js';
import { brass, bark, timber, iron, rim, ink, ivory, goblinHead, skull, turretTube, coil, drill, barrel } from './details.js';

const stationary = ['sentry','cannon','bombard','x-bow','inferno-tower','bomb-tower','nest',
  'barbarian-hut','goblin-cage','goblin-drill','tombstone','aetherwell','ability-turret'];
const mobile = ['zappies','sparky','cannon-cart','flying-machine','furnace','goblin-machine'];

function foundation(b, pal, wide) {
  const w = wide ? 1.98 : 1.65;
  b.box(w,.26,w,iron,{at:[0,.15,0],bevel:.09,c2:ink});
  b.box(w-.12,.21,w-.12,timber,{at:[0,.33,0],bevel:.05,c2:bark});
  b.ring(4,g => {
    g.box(w*.58,.16,.1,pal.main,{at:[0,.29,w*.5],c2:pal.dark});
    g.box(.31,.34,.31,rim,{at:[w*.39,.28,w*.39],bevel:.053,c2:iron});
    g.cyl(.095,.095,.08,brass,{at:[w*.39,.46,w*.39],seg:6});
  });
}

function hut(b, pal, big) {
  const h = big?1.65:1.42;
  b.box(1.54,h-.27,1.54,bark,{at:[0,h/2+.13,0]});
  b.ring(4,g => {
    for (let i = -2;i<=2;i++) g.cyl(.16,.175,h-.35,i%2?timber:0xd4833a,{at:[i*.32,(h+.35)/2,.734],seg:7,c2:bark});
    g.box(1.87,.17,.12,pal.main,{at:[0,h-.15,.87],c2:pal.dark});
  });
  b.box(.73,.87,.21,ink,{at:[0,.84,.87],bevel:.09});
  if (!big) goblinHead(b,[0,.87,.99],.81,pal.main);
  for (let i = 0;i<3;i++) {
    const r = 1.52-i*.34;
    b.cyl(r-.51,r,.41,big?0xe48b35:0xffd35b,{at:[0,h+.14+i*.264,0],seg:4,phase:Math.PI/4,c2:0x955022,flat:true});
  }
  b.cyl(.08,.085,.92,bark,{at:[0,h+1,0]});
  b.extrude([[0,0],[.66,-.16],[0,-.38]],.07,pal.main,{at:[0,h+1.46,0]});
  if (big) {
    for (const s of [-1,1]) b.tube([[s*.52,h,.93],[s*.94,h+.12,1],[s*1.09,h+.57,1]],[.15,.123,.008],ivory);
    b.box(.69,.21,.21,brass,{at:[0,h,.98],bevel:.06});
  } else skull(b,[0,h,.98],.78);
}

function cell(b,pal) {
  b.ball(.47,.54,.38,0x509a30,{at:[0,.83,.275]});
  goblinHead(b,[0,1.19,.475],1.19,pal.main);
  b.ring(4,g => {
    for (let i = -2;i<2;i++) g.cyl(.05,.055,1.43,rim,{at:[i*.395,1.06,.79],seg:7,c2:iron});
    g.box(.185,1.48,.185,bark,{at:[.79,1.07,.79]});
  });
  for (const x of [-1,1]) b.ball(.157,.21,.19,0x82c63c,{at:[x*.392,1.07,.79]});
  b.box(1.84,.19,1.84,timber,{at:[0,1.8,0],c2:bark});
  for (let i = -1;i<=1;i++) b.box(1.77,.09,.53,i?iron:pal.main,{at:[0,1.935,i*.57]});
  b.torus(.22,.069,brass,{at:[0,2.09,0],rot:[Math.PI/2,0,0]});
  b.box(.24,.27,.14,brass,{at:[0,.8,.87]});
}

function monument(b,pal) {
  b.box(1.56,.25,1.34,0x716782,{at:[0,.52,0]});
  b.extrude([[-.47,0],[-.6,1.09],[-.45,1.4],[0,1.59],[.45,1.4],[.6,1.09],[.47,0]],.43,0x9a9ab0,
    {at:[0,.52,-.09],bevel:.085,c2:0x4d5069,rot:[-.09,0,.09]});
  b.box(.82,.36,.37,ink,{at:[-.09,1.45,.015],bevel:.13});
  skull(b,[-.09,1.52,.233],1.05);
  for (const s of [-1,1]) {
    b.rock(.26,iron,{at:[s*.52,.67,.31],seed:7});
    b.crystal(.115,.52,pal.main,{at:[s*.62,.89,.31],rot:[0,0,-s*.28]});
  }
}

function pump(m,b,pal) {
  b.cyl(.64,.64,1.25,0xf13ddd,{at:[0,1.14,0],seg:16,c2:0x7a137c});
  for (const y of [.52,1.76]) b.cyl(.75,.75,.22,brass,{at:[0,y,0],c2:0x9a4623,seg:12});
  b.ring(4,g => {
    g.box(.14,1.22,.12,rim,{at:[0,1.13,.68],c2:iron});
    g.box(.08,.65,.07,0xffabfb,{at:[.22,1.33,.586]});
  },Math.PI/4);
  b.cyl(.3,.54,.27,pal.main,{at:[0,1.96,0]});
  b.tube([[0,2.07,0],[0,2.33,0],[.73,2.33,0],[.91,2.09,0],[.91,.77,0],[.51,.61,0]],.12,iron,{sides:9});
  const drop = m.part('drop',{pivot:[0,1.17,.64]});
  drop.glow.ball(.15,.2,.11,0xff89ea,{at:[0,1.17,.64]});
}

function chassis(m,b,pal,small) {
  b.box(1.12,.36,1.23,timber,{at:[0,.55,0],bevel:.08,c2:bark});
  for (const s of [-1,1]) {
    const wheel = m.part(s<0?'front':'rear',{pivot:[0,.35,s*.43]});
    for (const x of [-1,1]) wheel.paint.group({at:[x*.58,.35,s*.43],rot:[0,0,-x*Math.PI/2]},g => {
      g.cyl(.35,.35,.21,ink,{seg:12});
      g.cyl(.285,.285,.23,small?rim:timber,{seg:10});
      for (let j = 0;j<3;j++) g.box(.09,.045,.54,pal.dark,{at:[0,.12,0],rot:[0,j*Math.PI/3,0]});
      g.cyl(.109,.13,.28,brass,{seg:8});
    });
  }
}

function build(type,m,pal) {
  const base = m.part('chassis'), b = base.paint;
  const small = type==='zappies';
  if (stationary.includes(type)) foundation(b,pal,['nest','barbarian-hut','goblin-cage','aetherwell','bomb-tower'].includes(type));
  else if (type==='flying-machine') {
    barrel(b,[0,.69,0],.84,[Math.PI/2,0,0]);
    b.cyl(.063,.085,.86,iron,{at:[0,1.23,0]});
    const rotor = m.part('rotor',{pivot:[0,1.56,0]}).paint;
    rotor.ring(3,g => g.box(.29,.065,1.04,timber,{at:[0,1.56,.67],rot:[0,0,.19],bevel:.03}));
    rotor.cyl(.18,.21,.18,brass,{at:[0,1.56,0]});
    b.box(.1,.65,.49,pal.main,{at:[0,.94,-.79],rot:[-.35,0,0]});
  } else chassis(m,b,pal,small);

  switch (type) {
    case 'nest': case 'barbarian-hut': return hut(b,pal,type==='barbarian-hut');
    case 'tombstone': return monument(b,pal);
    case 'goblin-cage': return cell(b,pal);
    case 'aetherwell': return pump(m,b,pal);
    case 'goblin-drill': {
      b.cyl(.64,.71,.88,iron,{at:[0,.83,0],seg:10});
      b.cyl(.69,.73,.18,pal.main,{at:[0,.63,0]});
      goblinHead(b,[0,.92,.61],.85);
      const bit = m.part('bit',{pivot:[0,1.24,0]});
      drill(bit.paint,[0,1.24,0],1.2);
      return;
    }
    case 'furnace': {
      b.box(1.36,1.11,1.21,iron,{at:[0,1.08,0],c2:ink,bevel:.19});
      b.cyl(.51,.61,.69,bark,{at:[0,1.78,0]});
      for (const y of [1.54,2.09]) b.cyl(.636,.636,.16,rim,{at:[0,y,0],c2:iron});
      b.cyl(.49,.49,.04,ink,{at:[0,2.18,0]});
      const flame = m.part('flame',{pivot:[0,2.17,0]}).glow;
      for (const s of [-1,0,1]) flame.crystal(.215,s ? .6 : .94,0xffd33a,{at:[s*.225,2.33,0],rot:[0,0,-s*.36],c2:0xff3411});
      base.glow.box(.91,.46,.12,0xffab19,{at:[0,1,.61],c2:0xef300a});
      for (let i = -1;i<=1;i++) b.box(.105,.57,.08,iron,{at:[i*.25,1,.704]});
      for (const s of [-1,1]) b.box(.56,.17,.15,pal.main,{at:[s*.35,1.42,.62],rot:[0,0,s*.18]});
      return;
    }
  }
  let pivot = .94;
  if (type==='bomb-tower'||type==='inferno-tower') {
    const hot = type==='inferno-tower';
    pivot = hot?1.85:1.7;
    b.cyl(.61,.8,pivot-.36,hot?iron:timber,{at:[0,(pivot+.36)/2,0],seg:8,c2:hot?ink:bark,flat:true});
    for (const y of [.56,pivot-.17]) b.cyl(.811,.817,.15,rim,{at:[0,y,0],seg:8,c2:iron});
    b.ring(4,g => g.box(.16,.92,.125,hot?0xff6e1c:pal.main,{at:[0,1.08,.69]}));
    b.cyl(.82,.74,.21,pal.main,{at:[0,pivot,0],seg:8,c2:pal.dark});
  } else if (type==='flying-machine') pivot = .67;
  else if (type==='goblin-machine') {
    b.box(1.42,1.14,1.05,iron,{at:[0,1.05,0],bevel:.25,c2:ink});
    goblinHead(b,[0,1.68,.26],1.12,pal.main);
    for (const s of [-1,1]) {
      b.ball(.35,.36,.36,brass,{at:[s*.66,1.32,0],c2:bark});
      b.box(.51,.49,.58,rim,{at:[s*.78,.86,.32],bevel:.14,c2:iron});
    }
    pivot = 1.9;
  } else if (type!=='cannon-cart'&&!small&&type!=='sparky') {
    b.cyl(.56,.72,.36,timber,{at:[0,.57,0],seg:8,c2:bark});
    b.cyl(.644,.65,.135,pal.main,{at:[0,.72,0],seg:12,c2:pal.dark});
  }
  const head = m.part('turret',{pivot:[0,pivot,0],ownGlow:true}), t = head.paint;
  switch (type) {
    case 'bomb-tower':
      t.box(.5,.51,.32,ivory,{at:[0,2,0]});
      skull(t,[0,2.39,0],1.32);
      t.sphere(.33,ink,{at:[-.39,2.21,.45]});
      t.limb([-.39,2.5,.45],[-.22,2.73,.45],.034,.034,timber);
      head.glow.sphere(.082,0xffad21,{at:[-.22,2.73,.45]});
      break;
    case 'sentry': case 'zappies':
      coil(head,[0,.745,0],small ? .78 : 1.03);
      break;
    case 'sparky':
      t.cyl(.45,.51,.88,iron,{at:[0,1.05,0],rot:[1.57,0,0]});
      for (const s of [-1,1]) coil(head,[s*.42,.78,-.24],.78);
      for (let i = 0;i<3;i++) t.torus(.43,.061,brass,{at:[0,1.05,.32*i-.18],rot:[1.57,0,0]});
      head.glow.sphere(.314,0x57ddff,{at:[0,1.05,.55]});
      break;
    case 'inferno-tower':
      for (const s of [-1,1]) t.tube([[s*.27,1.9,0],[s*.52,2.24,0],[s*.51,2.66,0],[s*.28,2.99,0]],[.15,.16,.11,.024],iron);
      t.torus(.439,.082,brass,{at:[0,2.42,0],rot:[1.57,0,0]});
      head.glow.ball(.31,.4,.31,0xffcc24,{at:[0,2.43,0],c2:0xff3509});
      head.glow.cone(.28,.62,0xff6810,{at:[0,2.83,-.03],rot:[-.27,0,0]});
      break;
    case 'x-bow':
      t.box(.39,.27,2.15,timber,{at:[0,.93,.07],bevel:.07,c2:bark});
      t.tube([[-1.24,1.08,.12],[-.94,1.08,.63],[0,1.08,.75],[.94,1.08,.63],[1.24,1.08,.12]],[.055,.125,.148,.125,.055],iron);
      for (const s of [-1,1]) {
        t.limb([s*1.24,1.08,.12],[0,1.13,-.79],.025,.025,ivory);
        t.sphere(.125,brass,{at:[s*.93,1.08,.61]});
        t.box(.24,.23,.38,pal.main,{at:[s*.22,1.04,0]});
      }
      t.limb([0,1.16,-.8],[0,1.16,1.08],.049,.049,ivory);
      t.cone(.154,.37,rim,{at:[0,1.16,1.23],rot:[1.57,0,0],seg:4});
      break;
    case 'goblin-machine':
      turretTube(t,[-.55,1.85,0],.72,1.37,pal.main);
      break;
    case 'flying-machine':
      turretTube(t,[0,.68,.58],.73,1.65,pal.main);
      break;
    default: {
      const mortar = type==='bombard', scout = type==='ability-turret';
      const size = mortar?1.38:scout ? .74 : 1;
      turretTube(t,[0,mortar?1.17:1.01,0],size,mortar ? .46 : 1.36);
      for (const s of [-1,1]) {
        t.box(.21,.55,.71,pal.main,{at:[s*.43*size,.87,0],bevel:.06,c2:pal.dark});
        t.cyl(.12,.12,.105,brass,{at:[s*.54*size,.95,0],rot:[0,0,1.57],seg:8});
      }
    }
  }
}

for (const type of [...stationary,...mobile]) registerUnit(type,(team,form = type) => {
  const def = defineModel(`workshop:${type}:${team}`,m => build(type,m,teamPalette(team)));
  const v = unitView(form,team,def,{stride:2.2});
  const {turret,bit,rotor,drop,front,rear,flame}=v.parts;
  if (type==='zappies'||type==='ability-turret') {
    v.body.scale.setScalar(.69);
    v.height *= .69;
  }
  v.animate = (dt,s,a) => {
    const t = s.time, kick = impact(s.attackT,s.windup), wind = buildUp(s.attackT,s.windup);
    if (turret) {
      turret.rotation.y = aimLocal(v,s,turret.rotation.y,14,dt);
      turret.rotation.x = -kick*.16;
      turret.position.y = turret.userData.home.y-kick*.09;
      if (v.glow.turret) v.glow.turret.color.setScalar(.84+.17*Math.sin(t*7)+.85*wind+(s.beam ? .75 : 0));
    }
    if (bit) bit.rotation.y = t*3.2;
    if (drop) drop.position.y = drop.userData.home.y+Math.sin(t*3)*.32;
    if (flame) flame.scale.y = .91+.18*Math.sin(t*12)+wind*.55;
    if (front) front.rotation.x = rear.rotation.x = a.walk;
    if (rotor) {
      rotor.rotation.y = t*21;
      v.body.position.y = .08*Math.sin(t*5+a.seed);
      v.body.rotation.x = .12*a.move;
    }
    v.shade = s.hpFrac<.3 ? .77 : 1;
  };
  return v;
});
