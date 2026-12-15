// Shared spell props for the gallery and the battle effects renderer.
// Each prop is a single vertex-coloured mesh, instanced per visible spell family.
import * as THREE from 'three';
import { registerIcon } from './registry.js';
import { defineModel, material, staticGroup } from './kit.js';
import { ink, iron, rim, brass, ivory, timber, bark, barrel, goblinHead, skull } from './details.js';
import { CARDS } from '../../data/cards.js';

function spikedLog(b) {
  b.group({rot:[0,0,Math.PI/2]},g => {
    g.cyl(.53,.53,3.71,timber,{seg:13,flat:true,c2:0x87411f});
    g.ring(12,(t,i) => {
      t.box(.066,3.71,.04,i%2?bark:0xe6923e,{at:[0,0,.514],bevel:0});
      if (i%2) for (const y of [-1.261,-.407,.447,1.301])
        t.cone(.134,.414,rim,{at:[0,y,.681],rot:[1.57,0,0],seg:5,c2:iron});
    });
    for (const s of [-1,1]) {
      g.cyl(.552,.552,.137,iron,{at:[0,s*1.618,0],seg:13});
      g.cyl(.467,.467,.035,0xeaa655,{at:[0,s*1.86,0],seg:13});
      for (const r of [.156,.32]) g.torus(r,.027,0x9f572c,{at:[0,s*1.883,0],seg:12,tube:4});
    }
  });
}

function payload(b,id) {
  switch (id) {
    case 'rockslide': return spikedLog(b);
    case 'barbarian-barrel':
      barrel(b,[0,0,0],[1.16,1.49,1.16],[0,0,1.57]);
      for (const s of [-1,1]) b.tube([[s*1.061,.047,0],[s*1.226,.192,0],[s*1.329,.553,0]],[.151,.118,.009],ivory);
      break;
    case 'seedpod':
      barrel(b,[0,0,0],1.165);
      goblinHead(b,[0,.966,0],1.148);
      break;
    case 'rocket':
      b.lathe([[.34,-.96],[.37,-.777],[.364,.58]],iron,{seg:12,c2:ink});
      b.cone(.383,.695,0xf05132,{at:[0,.919,0],c2:0x9f1b30});
      for (const y of [-.754,.569]) b.cyl(.398,.398,.122,brass,{at:[0,y,0],seg:12});
      b.ring(4,g => g.extrude([[.303,-.36],[.638,-.963],[.636,-1.18],[.284,-.958]],.099,0xe44b21,{bevel:.033}));
      b.cone(.306,1.121,0xff4314,{at:[0,-1.47,0],rot:[Math.PI,0,0],c2:0xfff149,bright:1.9});
      break;
    case 'royal-delivery':
      b.box(1.461,1.41,1.46,bark,{bevel:.09});
      b.ring(4,g => {
        for (let i = -1;i<=1;i++) g.box(.454,1.267,.061,i?timber:0xcd803e,{at:[i*.471,0,.728]});
        g.box(.166,1.763,.084,0xf19d47,{at:[0,0,.79],rot:[0,0,.78]});
        g.box(.137,1.53,.143,iron,{at:[.69,0,.69]});
      });
      for (const y of [-.649,.649]) b.box(1.631,.145,1.626,brass,{at:[0,y,0],c2:bark});
      b.box(1.425,.087,1.426,0x3857ac,{at:[0,.728,0]});
      b.extrude([[-.48,.32],[-.35,-.27],[.35,-.27],[.48,.32],[.193,.054],[0,.409],[-.193,.054]],.059,
        brass,{at:[0,.809,0],rot:[-1.57,0,0]});
      break;
    case 'giant-snowball':
      b.rock(.798,0xf4feff,{detail:2,jitter:.035,c2:0x78c9ff});
      b.ring(7,(g,i) => g.rock(.163,ivory,{at:[0,i%2 ? .358 : -.345,.614],detail:0,c2:0xb3e1ff}));
      break;
    case 'comet':
      b.ball(.657,.74,.647,0xffed65,{c2:0xfb3713,bright:1.81,seg:14,rings:9});
      b.ring(8,(g,i) => g.tube([[0,.244,.45],[0,-.548,.474],[.192,-1.219-(i%3)*.369,.206]],
        [.207,.239,.009],i%2?0xffb715:0xff6011,{bright:1.8}));
      break;
    case 'shardstorm':
      b.cyl(.047,.043,1.435,bark,{seg:6});
      b.cone(.158,.393,rim,{at:[0,.847,0],seg:4,c2:iron});
      b.ring(3,g => g.extrude([[0,-.24],[.136,-.461],[.159,-.828],[0,-.682]],.038,0xe13726));
      break;
    case 'graveyard':
      b.extrude([[-.34,0],[-.4,.825],[-.24,1.021],[.176,1.021],[.389,.854],[.341,0]],.266,0x83718b,{c2:ink,bevel:.052});
      skull(b,[0,.661,.141],.87);
      b.rock(.268,0x663695,{at:[-.279,.088,.109]});
      break;
    case 'vines': {
      const points = [];
      for (let j = 0;j<=18;j++) {
        const a = j*.544;
        points.push([Math.cos(a)*.497,.08+j*.081,Math.sin(a)*.497]);
      }
      b.tube(points,.086,0x37963a);
      for (let j = 0;j<6;j++) b.ball(.139,.249,.066,0xabe132,{at:points[3*j+2],rot:[0,-j*1.631,j%2 ? .762 : -.762],c2:0x286421});
      break;
    }
    case 'maelstrom':
      for (let i = 0;i<3;i++) {
        const pts = [],radii = [];
        for (let j = 0;j<=24;j++) {
          const a = j*.357+i*2.094, r = .18+j*.044;
          pts.push([r*Math.cos(a),j*.101,r*Math.sin(a)]);
          radii.push(j===24 ? .007 : .051+j*.002);
        }
        b.tube(pts,radii,i===1?0x8f99ab:0xe6faff);
      }
      break;
    case 'earthquake':
      b.ring(7,(g,i) => g.tube([[0,.01,.105],[.098,.024,.379],[-.084,.043,.531],[.19,.012,i%2 ? .973 : .81]],
        [.065,.055,.034,.006],0x41241e,{sides:4}));
      break;
    case 'mirror':
      b.ball(.496,.697,.086,0xc0fdff,{c2:0x355dda});
      b.torus(.558,.089,brass,{rot:[1.57,0,0],scale:[1,1,1.319],seg:18});
      b.box(.125,.861,.05,ivory,{at:[-.09,.067,.096],rot:[0,0,-.568]});
      break;
    case 'void':
      b.rock(.409,0x230c37,{detail:2});
      for (const z of [-1,1]) b.torus(.471,.065,0xff2784,{rot:[.8,0,z*.62],bright:1.8});
      break;
    case 'jolt': case 'skyfork':
      b.extrude([[.15,1.8],[-.42,.8],[-.05,.8],[-.2,0],[.5,1.05],[.1,1.05]],.13,id==='jolt'?brass:0x89e0ff,{bright:1.7});
      break;
    default: {
      const hue = {stasis:0x8fe6ff,overclock:0xc23dff,blight:0xec8d22,'goblin-curse':0x8ae810,clone:0x49d3dc}[id];
      b.ball(.48,.55,.48,hue,{c2:0x40204e,bright:1.54});
      b.cyl(.18,.23,.35,rim,{at:[0,.581,0],seg:12});
      b.cyl(.2,.2,.15,timber,{at:[0,.808,0],seg:12});
      b.torus(.221,.045,brass,{at:[0,.71,0]});
      if (id==='blight') skull(b,[0,0,.47],.864);
      else if (id==='goblin-curse') goblinHead(b,[0,0,.39],.851);
      else b.crystal(.134,.357,ivory,{at:[0,0,.471]});
    }
  }
}

function spellDef(id) {
  return defineModel('spell:'+id,m => payload(m.part('prop').paint,id));
}

for (const card of CARDS) if (card.spell) {
  registerIcon(card.id,() => staticGroup(spellDef(card.baseId || card.id),{cast:false,receive:false}));
}

export class SpellProps {
  constructor(root) {
    this.root = root;
    this.meshes = new Map();
    this.pose = new THREE.Object3D();
  }

  clear(quality = this.quality) {
    if (quality !== this.quality) {
      this.dispose();
      this.quality = quality;
    }
    for (const mesh of this.meshes.values()) {
      mesh.count = 0;
      mesh.visible = false;
    }
  }

  prepare(id) {
    let mesh = this.meshes.get(id);
    if (!mesh) {
      // Geometry and material are shared with thumbnails. Only the instance buffer is local.
      mesh = new THREE.InstancedMesh(spellDef(id).parts[0].geo.paint,material('paint'),id==='shardstorm'?128:32);
      mesh.name = 'spell:'+id;
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = id!=='earthquake'&&id!=='maelstrom';
      this.root.add(mesh);
      this.meshes.set(id,mesh);
    }
    return mesh;
  }

  draw(id,x,y,z,rx = 0,ry = 0,rz = 0,scale = 1) {
    const mesh = this.meshes.get(id) || this.prepare(id);
    if (mesh.count>=mesh.instanceMatrix.count) return;
    this.pose.position.set(x,y,z);
    this.pose.rotation.set(rx,ry,rz,'YXZ');
    this.pose.scale.setScalar(scale);
    this.pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++,this.pose.matrix);
    mesh.visible = true;
    if (mesh.count===1) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const mesh of this.meshes.values()) {
      this.root.remove(mesh);
      mesh.dispose();
    }
    this.meshes.clear();
  }
}
