// Small fittings baked into their parent's vertex-coloured mesh. All face +Z.
export const ink = 0x1d1b32, iron = 0x35405b, rim = 0x91a5bd, brass = 0xffbb38;
export const timber = 0xb96b36, bark = 0x613123, ivory = 0xffefc6, leaf = 0x7bc739;

export function skull(b, at, scale = 1) {
  b.group({ at, scale }, g => {
    g.ball(.26,.235,.2,ivory,{ at:[0,.05,0], c2:0xc8aa81 });
    g.box(.29,.13,.14,ivory,{ at:[0,-.135,.07] });
    for (const s of [-1,1]) {
      g.ball(.089,.096,.039,ink,{ at:[s*.11,.054,.17], rot:[0,s*.36,0], seg:8 });
      g.box(.018,.072,.03,bark,{ at:[s*.051,-.17,.14], bevel:0 });
    }
    g.cone(.037,.063,ink,{ at:[0,-.055,.19], seg:3 });
  });
}

export function goblinHead(b, at, scale = 1, band = null) {
  b.group({ at, scale }, g => {
    g.ball(.29,.29,.25,leaf,{ c2:0x398137, seg:12, rings:8 });
    for (const s of [-1,1]) {
      g.tube([[s*.21,.02,0],[s*.38,.1,-.04],[s*.52,.26,-.09]],[.112,.094,.01],leaf);
      g.ball(.08,.08,.04,ivory,{at:[s*.12,.05,.217]});
      g.sphere(.04,ink,{at:[s*.10,.04,.252],seg:6});
      g.box(.19,.045,.05,0x25402b,{at:[s*.12,.13,.2],rot:[0,s*.35,s*.22]});
      g.cone(.04,.12,ivory,{at:[s*.13,-.105,.22],seg:6});
    }
    g.ball(.085,.07,.14,leaf,{at:[0,-.028,.271],rot:[.29,0,0]});
    if (band) g.cyl(.249,.28,.086,band,{at:[0,.166,0],seg:12});
  });
}

export function barrel(b, at, scale, rot = [0,0,0], hoops = iron) {
  b.group({ at, scale, rot }, g => {
    g.lathe([[.51,-.72],[.61,-.41],[.66,0],[.61,.41],[.51,.72]],timber,{seg:12,flat:true,c2:bark});
    g.ring(12, t => t.tube([[0,-.69,.503],[0,0,.648],[0,.69,.503]],.014,bark,{sides:4}), Math.PI/12);
    for (const s of [-1,1]) {
      g.cyl(.52,.52,.06,0xf2b458,{at:[0,s*.71,0],seg:12});
      g.cyl(.65,.65,.15,hoops,{at:[0,s*.405,0],seg:12,c2:ink});
      g.torus(.637,.024,rim,{at:[0,s*.405+.07,0],seg:12,tube:4});
      g.ring(6,t => t.sphere(.042,brass,{at:[0,.405*s,.633],rings:3,seg:6}));
    }
  });
}

export function coil(part, at, scale, hot = false) {
  const { paint:b, glow } = part;
  const [x,y,z] = at;
  b.group({at,scale},g => {
    g.cyl(.18,.26,1.1,iron,{at:[0,.55,0]});
    for (let i = 0;i<4;i++) g.torus(.29-i*.016,.068,hot?iron:0xe98a39,{at:[0,.25+i*.21,0],tube:5,seg:12,c2:bark});
    g.ball(.34,.24,.34,rim,{at:[0,1.09,0],c2:iron});
    g.torus(.3,.048,brass,{at:[0,1.08,0]});
  });
  glow.crystal(.175*scale,.43*scale,hot?0xff731c:0x63e9ff,{at:[x,y+1.34*scale,z]});
}

export function turretTube(b, at, scale, pitch = 1.4, trim = brass) {
  b.group({at,scale,rot:[pitch,0,0]},g => {
    g.lathe([[.18,-.53],[.395,-.39],[.44,-.21],[.39,.15],[.32,.65],[.37,.69],[.37,.83],[.31,.87]],
      iron,{seg:16,c2:ink});
    for (const [y,r] of [[-.21,.438],[.15,.39],[.72,.37]]) g.torus(r,.045,trim,{at:[0,y,0],seg:16,tube:5});
    g.cyl(.291,.291,.022,0x100d1a,{at:[0,.87,0],seg:16});
    g.torus(.306,.033,rim,{at:[0,.877,0],seg:16,tube:5});
  });
}

export function drill(b, at, scale, rot = [0,0,0]) {
  b.group({at,scale,rot},g => {
    g.cone(.49,1.13,rim,{at:[0,.565,0],c2:iron,seg:12});
    const helix = [];
    for (let i = 0;i<=42;i++) {
      const a = i*.44, r = .49*(1-i/43);
      helix.push([Math.cos(a)*r,i*.026,Math.sin(a)*r]);
    }
    g.tube(helix,.073,0xe1eaff,{sides:5});
    g.cyl(.53,.56,.14,brass,{c2:bark});
  });
}
