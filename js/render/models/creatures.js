// Compact animated silhouettes for the airborne and elemental families.
import { registerUnit } from './registry.js';
import { defineModel, unitView, teamPalette, swing, walkLegs } from './kit.js';
import { iron, ink, brass, rim, ivory, bark, timber, skull, barrel } from './details.js';

const spirits = {
  sparkwisp:[0xae78ff,0x5522c6,0xe7faff],
  'fire-spirit':[0xffac18,0xde2710,0xffef59],
  'ice-spirit':[0x87f4ff,0x0a76dd,0xecffff],
  'heal-spirit':[0xffee65,0xf08b10,0xf9ffbf],
};

function spirit(m,pal,type) {
  const part = m.part('body'), b = part.paint, [top,base,light] = spirits[type];
  b.ball(.34,.333,.31,top,{at:[0,.36,0],c2:base,seg:12,rings:8});
  b.ball(.247,.184,.106,ink,{at:[0,.393,.237]});
  b.torus(.262,.047,pal.main,{at:[0,.18,0],seg:12,tube:4});
  for (const s of [-1,1]) {
    part.glow.ball(.062,.086,.029,light,{at:[s*.097,.428,.338],rot:[0,0,s*.16],seg:8});
    b.ball(.087,.095,.107,top,{at:[s*.294,.297,.131],c2:base});
  }
  b.tube([[-.085,.339,.341],[0,.294,.35],[.085,.339,.341]],.018,ivory);
  if (type==='heal-spirit') {
    part.glow.torus(.249,.038,light,{at:[0,.828,0],seg:14});
    for (const r of [0,1.57]) b.box(.236,.072,.06,ivory,{at:[0,.639,.174],rot:[0,0,r]});
  } else if (type==='sparkwisp') {
    for (const s of [-1,1]) part.glow.tube([[s*.104,.57,0],[s*.279,.799,0],[s*.152,.786,0],[s*.281,1.011,0]],
      [.095,.061,.063,.003],0x7adfff);
  } else for (const s of [-1,0,1]) {
    const x = .163*s;
    if (type==='ice-spirit') b.crystal(.129,s ? .41 : .68,light,{at:[x,.714,-.025],rot:[-.37,0,-s*.45],c2:top});
    else b.tube([[x,.543,0],[x*1.191,.748,-.061],[x*.869,s ? .963 : 1.189,-.253]],[.185,.132,.003],light,{c2:top});
  }
}

function wings(m,width,y,color,edge,feather = false) {
  for (const s of [-1,1]) {
    const pivot = [s*width*.203,y,-.153];
    const wing = m.part(s<0?'left':'right',{pivot}).paint;
    wing.group({at:pivot,scale:[s*width,width,width]},b => {
      if (feather) {
        for (let i = 0;i<6;i++) {
          const l = 1-i*.072;
          b.tube([[0,0,0],[l*.45,.27-i*.072,-i*.078],[l*.86,.48-i*.178,-i*.099]],
            [.049,.126,.008],i%2?color:edge,{c2:0xb11e28,sides:7});
        }
      } else {
        b.extrude([[0,0],[.32,.363],[.76,.465],[.667,.284],[.811,.022],[.596,.041],[.552,-.174],[.363,-.086],[.27,-.218],[0,-.137]],
          .041,color,{bevel:.014,c2:ink});
        b.tube([[0,0,0],[.32,.363,0],[.76,.465,0]],[.062,.047,.009],edge);
        for (const [x,y] of [[.811,.022],[.552,-.174],[.27,-.218]]) b.tube([[.32,.363,.019],[x,y,.019]],[.028,.009],edge);
      }
    });
  }
}

function flyer(m,pal,type) {
  const body = m.part('body'), b = body.paint;
  const bat = type==='bat', minion = bat||type==='minion'||type==='minion-giant'||type==='zephyr';
  const armored = type==='zephyr'||type==='minion-giant', fire = type==='sunlens', electric = type==='coilcrab',
    bone = type==='skeleton-dragons', bird = type.startsWith('phoenix'), lava = type.startsWith('lava-hound'),
    empress = type.startsWith('spirit-empress');
  const color = bird?0xff741c:lava?0x593541:bone?ivory:bat?0x70419e:minion?0x5279b1:electric?0x46b4ed:empress?0xcf91f3:0x89d83a;
  const belly = fire?iron:bird?brass:lava?0xff5c13:bone?ink:electric?0x69f9ff:minion?0x9ec8ee:0xffdb79;
  const eye = bird||lava||minion?0xffe74f:ivory;
  wings(m,minion?1.257:bird?1.79:1.54,.821,lava?0xb33722:bird?0xffb827:electric?0x3677df:bat?0x9d56c3:0x8340a1,
    bird?0xfa431f:bone?ivory:color,bird);
  if (lava) {
    b.rock(.649,0xff5714,{at:[0,.709,0],seed:41});
    b.ring(7,(g,i) => g.rock(.344,iron,{at:[0,.684,.481],seed:i,c2:ink,scale:[1,1.426,.73]}));
    b.rock(.465,iron,{at:[0,1.223,.191],c2:ink});
  } else {
    b.ball(.481,.532,.465,color,{at:[0,.692,0],seg:14,rings:9,c2:bone?0xaa947b:ink});
    if (!bone) b.ball(.333,.384,.177,belly,{at:[0,.647,.333],c2:color});
    else for (let i = 0;i<4;i++) b.torus(.45,.05,ivory,{at:[0,.454+.125*i,0]});
    if (bone) skull(b,[0,1.193,.29],1.866);
    else b.ball(.505,.46,.488,color,{at:[0,1.214,.181],seg:14,rings:9,c2:ink});
  }
  b.torus(.391,.075,pal.main,{at:[0,.969,0],seg:12});
  if (bird) {
    b.cone(.167,.368,brass,{at:[0,1.107,.735],rot:[1.82,0,0]});
    for (const s of [-1,0,1]) {
      b.tube([[s*.17,.573,-.24],[s*.23,.49,-.939],[s*.45,.313,-1.899+Math.abs(s)*.394]],[.081,.181,.011],s?0xff5520:brass);
      b.tube([[s*.105,1.535,.21],[s*.148,1.744,-.039],[s*.19,1.921,-.323]],[.127,.112,.008],brass);
    }
  } else if (!minion) {
    b.tube([[0,.554,-.22],[0,.432,-.814],[.183,.618,-1.32],[.12,.895,-1.38]],[.25,.177,.079,.008],color);
    b.ball(.382,.218,.368,lava?iron:color,{at:[0,1.068,.577],c2:ink});
    b.ball(.276,.063,.081,ink,{at:[0,.988,.862]});
    for (const s of [-1,1]) b.ball(.049,.031,.071,ink,{at:[s*.147,1.197,.826]});
    for (let j = 0;j<4;j++) b.crystal(.151,.411,electric?0x92ffff:lava?0xff6221:belly,
      {at:[0,1.49-j*.226,-.201-j*.266],rot:[-.91,0,0]});
  } else b.ball(.337,.154,.102,ink,{at:[0,1.038,.54]});

  for (const s of [-1,1]) {
    if (!bone) {
      b.ball(.143,.151,.092,eye,{at:[s*.214,1.318,.596]});
      b.ball(.063,.092,.045,ink,{at:[s*.205,1.316,.676],seg:8});
      b.box(.318,.075,.106,lava?0xef4c10:ink,{at:[s*.217,1.455,.571],rot:[0,s*.312,s*.239]});
    }
    if (!bird) {
      b.tube([[s*.29,1.48,.113],[s*.413,1.71,-.014],[s*.531,bat?2.19:1.876,-.204]],
        [.148,.119,.007],bat?0xe478d2:electric?0x70eeff:ivory);
      b.cone(.06,.157,ivory,{at:[s*.161,minion ? .947 : .938,minion ? .61 : .876],rot:[3.14,0,0],seg:6});
    }
    if (!bat) {
      b.ball(.159,.151,.224,armored?iron:color,{at:[s*.256,.269,.097],c2:ink});
      b.ball(.167,.233,.19,armored?rim:color,{at:[s*.419,.676,.217],c2:iron});
      for (let i = 0;i<2;i++) b.cone(.054,.141,ivory,{at:[s*(.219+.103*i),.239,.313],rot:[1.91,0,0],seg:6});
    }
  }
  if (fire||armored) {
    b.ball(.558,.427,.562,rim,{at:[0,1.368,.134],c2:iron});
    b.torus(.545,.054,brass,{at:[0,1.432,.124]});
    b.box(.116,.173,.898,iron,{at:[0,1.674,.094]});
    if (fire) {
      b.cyl(.225,.227,.325,iron,{at:[0,1.048,.949],rot:[1.57,0,0]});
      body.glow.sphere(.153,0xff8614,{at:[0,1.048,1.072]});
      b.tube([[0,.443,-.47],[-.544,.825,-.35],[-.56,1.168,.143],[-.33,1.39,.291]],.091,brass);
    }
  }
  if (empress) {
    b.ball(.281,.39,.27,0x69348c,{at:[0,1.561,-.354]});
    b.ball(.304,.329,.302,0x472445,{at:[0,2.004,-.398]});
    b.ball(.226,.204,.157,0xffc28b,{at:[0,2,-.172]});
    b.cyl(.26,.336,.137,brass,{at:[0,2.211,-.344]});
    for (const s of [-1,1]) b.sphere(.036,ink,{at:[s*.09,2.043,-.038]});
  }
}

function golem(m,pal,type) {
  const ice = type==='ice-golem', slime = type.startsWith('elixir'), blob = type.endsWith('blob');
  const color = ice?0x85d5fb:slime?0xf550d1:0x78839b, gem = ice?0xb7ffff:slime?0xffa3f6:0xd457ff;
  const body = m.part('body',{pivot:[0,.79,0]}), b = body.paint;
  const mass = (g,at,r,scale,seed) => slime?g.sphere(r,color,{at,scale,c2:0x9b2275,seg:12,rings:9})
    :g.rock(r,color,{at,scale,seed,c2:ice?0x408dd3:iron});
  if (!blob) {
    mass(b,[0,1.328,0],.818,[1.094,1.07,.849],4);
    for (const s of [-1,1]) {
      const leg = m.part(s<0?'legR':'legL',{pivot:[s*.402,.769,0]});
      mass(leg.paint,[s*.402,.421,.039],.41,[.959,1.22,1.04],2);
      const arm = m.part(s<0?'armR':'armL',{pivot:[s*.884,1.804,0],parent:'body'});
      mass(arm.paint,[s*.926,1.619,0],.49,[.894,1,.963],4);
      mass(arm.paint,[s*1.006,1.04,.135],.425,[1,1.18,1],8);
      arm.paint.cyl(.43,.431,.166,pal.main,{at:[s*1.01,1.239,.113],seg:9,c2:pal.dark});
      for (let i = 0;i<2;i++) arm.paint.crystal(.171,.675-i*.174,gem,{at:[s*(.841+i*.3),2.183-i*.116,-.044],rot:[-.26,0,-s*.497],c2:pal.dark});
    }
    body.glow.crystal(.201,.54,gem,{at:[0,1.316,.691],sides:4});
  }
  const y = blob ? .649 : 2.144;
  mass(b,[0,y,.16],.594,[1.054,1,.942],3);
  for (const s of [-1,1]) {
    b.box(.402,.211,.213,ink,{at:[s*.213,y,.653],rot:[0,s*.3,s*.172]});
    body.glow.box(.189,.134,.093,gem,{at:[s*.206,y,.759]});
  }
  b.box(.414,.076,.086,ink,{at:[0,y-.246,.676]});
  b.crystal(.157,.459,pal.main,{at:[0,y+.601,.109]});
}

function basket(m,pal,type) {
  const small = type==='skeleton-barrel', b = m.part('body').paint;
  if (small) {
    barrel(b,[0,.592,0],.786);
    skull(b,[0,.623,.49],.799);
  } else {
    b.box(.89,.55,.8,timber,{at:[0,.33,0],c2:bark});
    for (const y of [.147,.519]) b.box(.947,.09,.854,iron,{at:[0,y,0]});
    skull(b,[0,.826,.216]);
    b.sphere(.3,ink,{at:[0,.302,.639]});
    b.tube([[0,.577,.639],[.143,.72,.639],[.242,.71,.654]],.037,brass);
  }
  for (const x of [-1,1]) for (const z of [-1,1]) b.limb([x*.33,.472,z*.33],[x*.53,1.712,z*.488],.034,.034,ivory,{seg:6,rings:2});
  if (small) {
    for (const s of [-1,0,1]) b.ball(.444,.526,.419,s?pal.main:pal.light,{at:[s*.531,s?1.79:2.24,s ? .031 : -.209],c2:pal.dark});
  } else {
    b.ball(.858,1.029,.858,pal.dark,{at:[0,2.036,0],seg:18,rings:12});
    b.ring(10,(g,i) => g.ball(.289,.954,.42,i%2?pal.main:pal.light,{at:[0,2.06,.511],seg:9,rings:8,c2:pal.dark}));
    b.torus(.859,.052,brass,{at:[0,1.789,0],seg:20});
    skull(b,[0,2.097,.86],1.438);
    b.cyl(.346,.423,.163,iron,{at:[0,2.998,0]});
    b.cyl(.233,.248,.058,brass,{at:[0,3.082,0]});
  }
}

function runners(m,pal,type) {
  const b = m.part('body').paint;
  if (type==='phoenix--phoenix-egg') {
    b.ring(7,g => g.rock(.215,bark,{at:[0,.168,.39],detail:0}));
    b.ball(.414,.551,.414,0xffaf1a,{at:[0,.631,0],c2:0xc83920,seg:14,rings:10});
    b.ring(5,g => g.crystal(.097,.343,ivory,{at:[0,.64,.392]}));
    b.torus(.411,.047,pal.main,{at:[0,.419,0]});
    return;
  }
  const bush = type==='suspicious-bush', ram = type==='battle-ram', horse = type==='ability-mount';
  if (bush) {
    for (let j = 0;j<3;j++) b.ring(7,(g,i) => g.rock(.363,[0x308038,0x63b137,0x9ed844][j],{at:[0,.441+j*.281,.447-j*.152],seed:i,detail:0,c2:0x255d36}),j*.46);
    b.ring(6,g => g.sphere(.093,pal.main,{at:[0,.739,.602],seg:6,rings:4}));
    b.ball(.349,.143,.101,ink,{at:[0,.499,.688]});
    for (const s of [-1,1]) b.sphere(.06,ivory,{at:[s*.131,.536,.776]});
  } else if (ram) {
    b.cyl(.261,.279,2.429,timber,{at:[0,1.169,.108],rot:[1.57,0,0],c2:bark});
    for (const z of [-.883,.928,1.265]) b.cyl(.301,.301,.152,iron,{at:[0,1.169,z],rot:[1.57,0,0]});
    b.cone(.314,.477,rim,{at:[0,1.169,1.584],rot:[1.57,0,0],seg:8});
    for (const s of [-1,1]) {
      b.group({at:[s*.395,0,s*.425]},g => {
        g.ball(.289,.351,.22,0xe99e5f,{at:[0,.649,0]});
        g.cyl(.281,.266,.154,pal.main,{at:[0,.49,0]});
        g.sphere(.258,0xf6bc7c,{at:[0,1.087,0]});
        g.ball(.275,.169,.26,brass,{at:[0,1.223,-.039]});
        for (const j of [-1,1]) {
          g.sphere(.047,ink,{at:[j*.093,1.088,.23]});
          g.limb([j*.234,.79,0],[-s*.196,1.044,j*.25],.095,.078,0xf6bc7c);
        }
        g.ball(.187,.065,.063,brass,{at:[0,.981,.223]});
      });
    }
  } else {
    const fur = horse?iron:type==='royal-hogs'?0xee9883:0xb867a4;
    b.ball(.457,.378,.69,fur,{at:[0,.568,0],c2:bark});
    b.ball(.369,horse ? .571 : .339,.378,fur,{at:[0,horse ? .981 : .681,.529]});
    b.ball(.239,.162,.148,horse?ink:0xf47689,{at:[0,.624,.866]});
    b.torus(.429,.061,pal.main,{at:[0,.569,.01],rot:[1.57,0,0]});
    for (const s of [-1,1]) {
      b.sphere(.051,ink,{at:[s*.081,.644,.986]});
      b.sphere(.061,ink,{at:[s*.209,.81,.783]});
      b.cone(.091,.22,ivory,{at:[s*.243,.614,.871],rot:[.37,0,-s*.371]});
      b.cone(.107,.273,fur,{at:[s*.263,1.02,.556],rot:[0,0,-s*.58]});
    }
    if (type==='royal-hogs'||horse) {
      const y = horse?1.418:.979;
      b.ball(.41,.225,.41,rim,{at:[0,y,.541],c2:iron});
      b.torus(.39,.051,brass,{at:[0,y,.541]});
      b.tube([[0,y+.121,.519],[0,y+.37,.381],[0,y+.282,.039]],[.082,.155,.019],pal.main);
    }
  }
  for (const s of [-1,1]) {
    const leg = m.part(s<0?'legR':'legL',{pivot:[s*.267,.42,0]}).paint;
    for (const j of [-1,1]) {
      const x = ram?j*.39+s*.129:s*.263,z = ram?j*.425:j*.326;
      leg.limb([x,.456,z],[x,.124,z],.116,.09,ram?0xd7894b:bark);
      leg.box(.197,.14,.214,ink,{at:[x,.078,z]});
    }
  }
}

const families = [
  [spirit,Object.keys(spirits)],
  [flyer,['bat','minion','zephyr','minion-giant','stormray','sunlens','coilcrab','skeleton-dragons','lava-hound','lava-hound--lava-pup',
    'phoenix','phoenix-reborn','spirit-empress','spirit-empress--ground-form']],
  [golem,['podstrider','sproutling','golem--golemite','ice-golem','elixir-golem','elixir-golem--elixir-golemite','elixir-golem--elixir-blob']],
  [basket,['thunderhead','skeleton-barrel']],
  [runners,['royal-hogs','mother-witch--cursed-hog','ability-mount','suspicious-bush','battle-ram','phoenix--phoenix-egg']],
];
const scales = {
  bat:.409,minion:.641,zephyr:.863,'minion-giant':1.183,'skeleton-dragons':.823,'lava-hound--lava-pup':.482,
  'skeleton-barrel':.777,'phoenix-reborn':.85,'ice-golem':.71,'elixir-golem':.78,
  sproutling:.489,'golem--golemite':.489,'elixir-golem--elixir-golemite':.507,'elixir-golem--elixir-blob':.691,
};
for (const [build,types] of families) for (const type of types) registerUnit(type,(team,form = type) => {
  const winged = form === 'royal-hogs-evolution';
  const def = defineModel(`creature:${winged?form:type}:${team}`,m => {
    build(m,teamPalette(team),type);
    if (winged) wings(m,1.09,.689,ivory,0xc17cfd,true);
  });
  const scale = scales[type]??1;
  const v = unitView(form,team,def,{height:def.height*scale,stride:build===golem?1.27:.88});
  v.body.scale.setScalar(scale);
  const {legL,legR,armL,armR,left,right}=v.parts;
  v.animate = (dt,s,a) => {
    const t = s.time, hit = swing(s.attackT,s.windup,s.hitSpeed);
    if (legL && !winged) {
      walkLegs(a,legL,legR,.639,.083);
      v.body.position.y = Math.abs(Math.cos(a.walk))*.062*a.move;
      v.body.rotation.z = Math.sin(a.walk)*.052*a.move;
      v.body.rotation.x = hit*.168;
      if (armL) {
        armL.rotation.x = Math.sin(a.walk)*.29*a.move-hit*.413;
        armR.rotation.x = -armL.rotation.x-Math.max(0,hit)*1.39;
      }
    } else if (left) {
      const flap = Math.sin(t*(type==='bat'?19:10)+a.seed);
      left.rotation.z = .53*flap;
      right.rotation.z = -.53*flap;
      left.rotation.y = -.293+.263*flap;
      right.rotation.y = -left.rotation.y;
      v.body.position.y = .073*flap;
      v.body.rotation.x = hit*.243-.115;
    } else if (build===basket) {
      v.body.rotation.z = Math.sin(t*2+a.seed)*.069;
      v.body.position.y = .099*Math.sin(t*3+a.seed);
    } else {
      const jump = Math.abs(Math.sin(t*(build===spirit?8:4)+a.seed));
      v.body.scale.y = scale*(.91+.15*jump);
      v.body.position.y = jump*(build===spirit ? .218 : .039);
      v.body.rotation.x = hit*.315-.163;
    }
  };
  return v;
});
