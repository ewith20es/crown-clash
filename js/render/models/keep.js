// Architecture on both faces so the lower team sees the same finished masonry
// and heraldry as the upper team. Everything is baked into one static part.
import { shade, mix } from './kit.js';

const stone = [0xffe9bc, 0xf3dcbb, 0xead8bf, 0xffedcb, 0xe8d1ad];
const mortar = 0x907973, roof = 0x223359, brass = 0xba6425, gold = 0xffcb47;
const cap = 0xfff5d2, jamb = 0xdcbf98;

function coursing(b, span, height, depth, seed) {
  const rows = seed ? 5 : 4;
  const h = (height - .41) / rows;
  for (let j = 0; j < rows; ++j) {
    const step = span / 3;
    for (let left = -span/2 - (j%2) * step/2, i=0; left < span/2-.01; left+=step, ++i) {
      const a = Math.max(left,-span/2), z = Math.min(left+step,span/2);
      const color = stone[(i * 3 + j * 2 + seed) % stone.length];
      b.box(z-a-.012,h-.014,.133,color,{
        at:[(a+z)/2,.48+(j+.5)*h,depth-.024],
        c2:shade(color,.72), bevel:.038,
      });
    }
  }
}

function standard(b, w, h, pal, king) {
  const rim = [[-.52,.68],[-.52,-.34],[0,-.68],[.52,-.34],[.52,.68]];
  const mark = [[-.346,.15],[-.246,-.16],[.246,-.16],[.346,.15],[.14,.018],[0,.274],[-.14,.018]];
  b.group({ at:[0,h*.622,w*.446+.088], scale:[w*.44,h*.427,1] }, () => {
    b.extrude(rim,.11,gold,{bevel:.025,c2:brass});
    b.extrude(rim,.089,pal.main,{at:[0,.012,.062],scale:[.88,.91,1],c2:pal.dark});
    b.extrude(mark,.068,0xffe988,{at:[0,.067,.147],bevel:.018,c2:0xffa21d});
    b.box(.474,.055,.06,gold,{at:[0,-.163,.15]});
    b.box(1.25,.11,.15,gold,{at:[0,.66,.047],bevel:.027,c2:brass});
    if (king) b.crystal(.086,.236,pal.light,{at:[0,-.326,.116],sides:4,c2:pal.glow});
  });
}

function inset(b, x, y, z, scale) {
  const arch = [[-.13,-.34],[.13,-.34],[.13,.224],[0,.37],[-.13,.224]];
  b.group({at:[x,y,z],scale},() => {
    b.extrude(arch,.082,jamb,{scale:[1.58,1.29,1],bevel:.029,c2:cap});
    b.extrude(arch,.04,0x121d3b,{at:[0,0,.059],c2:0x40526f});
    b.box(.447,.085,.184,cap,{at:[0,-.4,.07],bevel:.02,c2:jamb});
  });
}

export function keep(b, w, h, pal, king) {
  const d = w*.88;
  // Flared foot and bevelled slate plinth, with a thin band of team colour.
  b.box(w+.43,.34,d+.48,roof,{at:[0,.179,0],bevel:.11,c2:0x111c32});
  b.box(w+.235,.23,d+.31,pal.dark,{at:[0,.369,0],bevel:.057,c2:roof});
  b.box(w+.238,.082,d+.312,gold,{at:[0,.49,0],bevel:.028,c2:brass});
  b.box(w-.056,h-.27,d-.056,mortar,{at:[0,h/2+.262,0],bevel:.065});
  for (let face=0;face<4;face++) {
    const along = face % 2 === 0;
    const len = along ? w : d, depth = (along ? d : w)*.5;
    b.group({rot:[0,face*Math.PI/2,0]},() => {
      coursing(b,len,h,depth,king ? 1 : 0);
      if (along) standard(b,w,h,pal,king);
      for (const side of [-1,1]) {
        inset(b,side*len*(along ? .314 : .185),h*.592,depth+.058,king ? 1.16 : .83);
      }
    });
  }
  // Pale corner piers and coloured corbels under the projecting gallery.
  for (const i of [-1,1]) for (const j of [-1,1]) {
    const x=i*(w*.5-.066), z=j*(d*.5-.056);
    b.box(.286,h-.398,.288,cap,{at:[x,h*.5+.3,z],bevel:.055,c2:jamb});
    b.box(.354,.355,.354,pal.main,{at:[x,h-.115,z],bevel:.05,c2:pal.dark});
    b.box(.36,.093,.36,gold,{at:[x,h-.266,z],bevel:.024,c2:brass});
  }
  b.box(w+.312,.197,d+.32,roof,{at:[0,h+.071,0],bevel:.044});
  b.box(w+.392,.25,d+.39,pal.main,{at:[0,h+.214,0],bevel:.064,c2:pal.dark});
  b.box(w+.412,.083,d+.409,0xffda72,{at:[0,h+.331,0],bevel:.024,c2:brass});
  // A radial, inlaid turntable reads clearly from the tactical camera.
  b.box(w+.248,.103,d+.253,pal.dark,{at:[0,h+.401,0],bevel:.05,c2:roof});
  b.cyl(w*.403,w*.411,.04,0x182445,{at:[0,h+.46,0],seg:16});
  b.cyl(w*.363,w*.37,.058,gold,{at:[0,h+.491,0],seg:16,c2:brass});
  b.cyl(w*.329,w*.331,.045,mix(pal.dark,pal.main,.47),{at:[0,h+.535,0],seg:16});
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    b.box(.112,.037,.114,pal.light,{at:[w*.271*Math.cos(a),h+.56,w*.271*Math.sin(a)],rot:[0,-a+Math.PI/4,0],bevel:.006});
  }
  for (const side of [-1,1]) {
    const x=side*(w/2-.039), z=side*(d/2-.015);
    for (const i of [-1,1]) {
      b.box(.492,.536,.493,cap,{at:[x,h+.66,z*i],bevel:.06,c2:jamb});
      b.box(.54,.148,.541,pal.main,{at:[x,h+.926,z*i],bevel:.042,c2:pal.dark});
      if (king) b.box(.32,.105,.32,0xffdb61,{at:[x,h+1.014,z*i],bevel:.043,c2:brass});
    }
    const count=king ? 2 : 1;
    for (let i=0;i<count;i++) {
      const shift=(i-(count-1)/2)*.905;
      b.box(.487,.42,.356,cap,{at:[shift,h+.602,z],bevel:.049,c2:jamb});
      b.box(.355,.42,.48,cap,{at:[x,h+.602,shift*.865],bevel:.049,c2:jamb});
    }
  }
}
