// Head-local features in units of one cheek radius. The face tilts up toward the battle camera.
import { ink, iron, rim, brass, ivory, skull, goblinHead } from './details.js';
const plum = 0x532965, honey = 0xffc432, ember = 0xe86d23, soot = 0x292138;

function crown(b,metal,pal) {
  b.cyl(.895,.84,.34,metal,{at:[0,.88,0],seg:10,c2:0x9d4a1d});
  b.ring(6,g => g.cone(.235,.55,metal,{at:[0,1.25,.742],seg:4}));
  b.crystal(.17,.37,pal.main,{at:[0,.99,.885],sides:4});
}

function visor(b,p,pal) {
  const heavy = p.mega, accent = p.variant==='hero'?brass:p.mini?0x43efff:0xec76ff;
  const shell = heavy?0x3e4763:p.mini?0x6683ab:0x403960;
  b.lathe([[.61,-.88],[.89,-.67],[1.02,.27],[.83,.73],[.47,.92],[0,.99]],shell,{seg:12,c2:ink});
  b.box(1.7,.79,.49,0x100e23,{at:[0,-.12,.72],bevel:.185});
  b.box(1.88,.155,.35,rim,{at:[0,.269,.71],bevel:.065});
  if (heavy) {
    b.tube([[0,.8,0],[0,1.27,0],[0,1.55,-.63],[0,1.15,-1.36]],[.16,.39,.33,.025],pal.main);
    b.box(1.48,.56,.35,iron,{at:[0,-.49,.81],bevel:.14});
    for (let i = -2;i<=2;i++) b.box(.113,.39,.08,ink,{at:[i*.236,-.49,.983]});
  } else {
    for (const s of [-1,1]) b.tube([[s*.74,.23,0],[s*1.24,.49,.06],[s*1.46,1,-.12],[s*1.37,1.5,-.25]],
      [.32,.28,.18,.008],p.mini?0x36578a:plum,{sides:8});
  }
  for (const s of [-1,1]) {
    b.box(.49,.167,.08,heavy?ivory:accent,{at:[s*.366,-.037,.987],rot:[0,0,s*.21],bright:2.1});
    b.box(.32,.73,.4,shell,{at:[s*.81,-.34,.57],rot:[0,0,-s*.17],bevel:.116});
  }
  if (p.mini) b.crystal(.165,.38,accent,{at:[0,.56,.87],bright:1.6});
}

function helmet(b,p,pal,plate) {
  const metal = p.dark?iron:plate;
  b.ball(1.074,.89,1.015,metal,{at:[0,.286,-.09],seg:16,rings:9,c2:iron});
  b.cyl(1.094,1.15,.184,metal,{at:[0,.427,0],seg:16,c2:iron});
  b.tube([[0,.47,1.06],[0,.99,.65],[0,1.19,0],[0,.87,-.79],[0,.33,-1.07]],.104,p.dark?rim:brass);
  for (const s of [-1,1]) {
    b.ball(.209,.47,.42,metal,{at:[s*.917,-.055,-.21],c2:iron});
    b.sphere(.094,brass,{at:[s*1.07,.015,.024],seg:7});
  }
  if (p.miner) {
    b.cyl(.326,.37,.227,iron,{at:[0,.64,.963],rot:[1.57,0,0]});
    b.sphere(.251,0xffef91,{at:[0,.64,1.065],bright:1.9});
  } else if (p.elite) {
    for (const s of [-1,1]) b.tube([[s*.76,.69,0],[s*1.25,.86,0],[s*1.41,1.5,0]],[.24,.19,.018],ivory);
  } else if (!p.ronin) {
    const plume = p.variant==='evolution'?0xc851ff:p.musket?0x9543d3:p.mount?0xc662e3:pal.main;
    b.tube([[0,1.02,0],[0,1.47,-.12],[0,1.55,-.65],[0,1.19,-1.31],[0,.84,-1.45]],
      [.125,.298,.342,.23,.012],plume,{sides:9});
  }
}

function hairdo(b,p,pal,hair) {
  if (p.monk) {
    b.sphere(.29,soot,{at:[0,.99,-.31]});
    b.tube([[0,.92,-.36],[0,.57,-1.08],[0,-.27,-1.22]],[.24,.191,.06],soot);
  } else if (p.zap||p.ice) {
    for (let i = -2;i<=2;i++) b.tube([[i*.26,.53,.05],[i*.41,1.06,-.23],[i*.56,1.82-Math.abs(i)*.22,-.22]],
      [.369,.325,.018],hair,{sides:7});
  } else if (p.rider||p.rascal) {
    b.ball(.345,.63,1,hair,{at:[0,.795,-.15],c2:soot});
  } else if (p.bandit||p.executioner||p.witch||p.wizard) {
    const hood = p.witch?(p.night?ink:plum):p.wizard?pal.main:0x24203a;
    b.ball(1.17,1.21,1.09,hood,{at:[0,.015,-.285],seg:14,rings:9,c2:ink});
    b.torus(.961,.165,hood,{at:[0,0,.385],rot:[1.57,0,0],seg:16});
    if (p.witch) {
      for (const s of [-1,1]) b.tube([[s*.68,.65,0],[s*1.12,1,.05],[s*1.16,1.64,-.09]],[.261,.194,.01],p.night?0x68e9ff:brass);
      b.crystal(.207,.52,0xe367ff,{at:[0,.86,.727],bright:2});
    }
    if (p.bandit) for (const s of [-1,1]) b.ball(.211,.73,.33,0xf3e9e4,{at:[s*.88,-.19,.42],rot:[0,0,s*.21]});
  } else if (!p.bowler&&!p.miner&&!p.fisher&&!p.hunter) {
    b.ball(1.025,.743,.995,hair,{at:[0,.414,-.131],c2:soot,seg:14,rings:9});
    if (p.archer||p.valkyrie||p.healer||p.musket||p.golden||p.flame) {
      b.ball(1.063,1.09,.68,hair,{at:[0,-.23,-.585],c2:plum});
      for (const s of [-1,1]) b.ball(.253,.89,.46,hair,{at:[s*.862,-.209,.034],rot:[0,0,s*.15],c2:plum});
      b.ball(.714,.276,.318,hair,{at:[-.183,.644,.595],rot:[0,.17,.32]});
      if (p.flame||p.valkyrie) b.ball(.511,.624,.566,hair,{at:[0,.98,-.734]});
    }
  }
}

export function faceModel(part,p,pal,face,plate,head,w,h) {
  const hair = p.hair??(p.archer?0xea4298:p.musket?0x793f9e:p.barbarian||p.knight?honey:p.giant||p.valkyrie?ember:soot);
  const hat = p.knight||(p.musket&&!p.giant&&!p.hunter&&!p.flame&&!p.crown);
  const size = p.skeleton?w*1.19:p.giant?w*.81:p.pekka?w*1.025:Math.max(w,h*.171);
  part.paint.group({at:[0,head,w*.09],scale:size},b => {
    if (p.pekka) return visor(b,p,pal);
    if (p.skeleton) {
      skull(b,[0,-.09,0],3.68);
      if (p.shield||p.cap) helmet(b,p,pal,plate);
      if (p.crown) crown(b,brass,pal);
      if (p.bomb) {
        b.cyl(.84,1.03,.43,p.big?0x493042:pal.main,{at:[0,.747,0],seg:12,c2:ink});
        if (!p.big) for (const s of [-1,1]) b.ball(.346,.32,.22,brass,{at:[s*.39,.73,.758],c2:iron});
      }
      return;
    }
    if (p.goblin) {
      goblinHead(b,[0,0,0],3.23,p.blowgun?null:pal.main);
      if (p.scientist) for (const s of [-1,1]) b.ball(.34,.33,.199,0x9bf5fd,{at:[s*.39,.21,.79],c2:iron});
      return;
    }
    b.ball(.957,.974,.901,face,{at:[0,-.025,.039],seg:16,rings:10,c2:p.ghost?0x4498ad:p.skin??0xcf7543});
    if (!hat||p.golden) hairdo(b,p,pal,hair);
    else if (p.musket&&!p.miner) b.ball(1.058,.937,.726,hair,{at:[0,-.19,-.415],c2:plum});
    if (hat&&!p.golden&&!p.ronin) helmet(b,p,pal,plate);
    if (p.crown) crown(b,brass,pal);
    if (p.ronin) b.cone(1.45,.68,brass,{at:[0,.935,0],seg:12,c2:0x904428});
    if (p.fisher||p.hunter) {
      b.ball(.836,.335,.836,p.fisher?pal.main:0x624039,{at:[0,1.061,0]});
      b.cyl(.82,1.081,.734,p.fisher?pal.main:0x624039,{at:[0,.738,0],seg:12,c2:ink});
      b.torus(1,.143,p.fisher?pal.light:0xb78157,{at:[0,.41,0]});
    }
    if (p.executioner) b.ball(.864,.474,.536,ink,{at:[0,-.45,.436]});
    const mask = p.bandit||p.executioner||p.dark||p.variant==='evolution'&&p.knight;
    if (mask) b.box(1.791,.511,.313,ink,{at:[0,.03,.688],bevel:.139});
    const beard = p.wizard&&!p.witch&&!p.spirit||p.monk||p.rider||p.fisher||p.hunter||p.lumber||p.royal;
    if (beard) {
      b.ball(.734,.557,.6,hair,{at:[0,-.602,.294],c2:ink});
      b.tube([[-.79,-.26,.36],[0,-.63,.721],[.79,-.26,.36]],.194,hair);
    }
    b.ball(.39,.15,.092,ink,{at:[0,-.464,.79]});
    b.box(.56,.098,.056,ivory,{at:[0,-.421,.872],bevel:.027});
    for (const s of [-1,1]) {
      const eyeZ = mask ? .917 : .886;
      b.ball(.257,.236,.113,ivory,{at:[s*.348,.086,eyeZ],rot:[0,s*.33,0],seg:10});
      b.ball(.122,.167,.067,p.witch?0xcd22ff:p.ice?0x156fbb:ink,{at:[s*.311,.077,eyeZ+.093],seg:9});
      b.sphere(.047,0xffffff,{at:[s*.311-.041,.153,eyeZ+.149],seg:6,rings:4});
      b.box(.565,.124,.132,p.ice||p.golden?hair:soot,{at:[s*.37,.298,.903],rot:[0,s*.321,s*.23],bevel:.044});
      if ((p.knight&&!p.dark&&!p.golden&&!p.ronin)||p.barbarian&&!p.healer&&!p.valkyrie||beard)
        b.ball(.422,.16,.219,hair,{at:[s*.293,-.27,.91],rot:[0,s*.24,-s*.22]});
    }
    b.ball(.183,.173,.202,face,{at:[0,-.139,.973]});
    if (p.ghost) b.tube([[-.624,-.316,.569],[0,-.743,.756],[0,-1.317,.445]],[.316,.489,.026],0xb8feff);
    if (p.healer) b.torus(.821,.076,brass,{at:[0,1.52,0],bright:1.6});
  });
}
