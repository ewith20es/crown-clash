// The playing surface uses world units, including the centres of the deployment
// tiles. Bake the inlaid courts and irregular limestone once, then sample them
// over a separately tiled, mipmapped grass material in the ground shader.
import * as THREE from 'three';
import { ARENA, towerPosition } from '../../config.js';
import { ISLAND } from './palette.js';
import { rng, withTime } from './util.js';
import { NOISE_GLSL } from './glsl.js';

const TAU = 2*Math.PI;
const { HW, HL } = ISLAND;

export function paintTurfCanvas(seed=11, resolution=56) {
  const rand = rng(seed);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(2*HW*resolution);
  canvas.height = Math.round(2*HL*resolution);
  const g = canvas.getContext('2d');
  g.setTransform(canvas.width/(2*HW),0,0,canvas.height/(2*HL),canvas.width/2,canvas.height/2);
  const circle = (x,z,r,color) => {
    g.beginPath(); g.arc(x,z,r,0,TAU); g.fillStyle=color; g.fill();
  };
  const slab = (x,z,w,h,r,color) => {
    g.beginPath(); g.roundRect(x,z,w,h,r); g.fillStyle=color; g.fill();
  };
  const stone = (x,z,w,h,tint) => {
    g.save();
    g.translate(x,z);
    g.rotate((rand()-.5)*.09);
    const left=-w*.5, top=-h*.5, r=Math.min(h*.28,.105);
    slab(left,top+.07,w,h,r,'#4f482b44');
    slab(left,top+.034,w,h,r,'#96703f');
    slab(left,top,w,h,r,'#fff0ba');
    slab(left+.018,top+.045,w-.024,h-.054,r*.85,tint);
    g.fillStyle='#875a2a25';
    for (let i=0;i<6;i++) {
      const size=rand()*.038;
      circle((rand()-.5)*w*.78,(rand()-.5)*h*.66,size,'#905e3828');
    }
    g.restore();
  };
  for (const team of [0,1]) {
    const side = team ? -1 : 1;
    const dye = team ? '#bc3942' : '#286fbc';
    const light = team ? '#fa7852' : '#6cc7ef';
    const flagstone = () => 'hsl('+(37+7*rand())+' 59% '+(68+rand()*10)+'%)';
    for (const sign of [-1,1]) {
      const lane = sign*ARENA.BRIDGE_X;
      const makePath = (x,z,len,width,angle) => {
        g.save();
        g.translate(x,z);
        g.rotate(angle);
        const halo = g.createLinearGradient(-width*.8,0,width*.8,0);
        for (const [v,c] of [[0,'#55552700'],[.17,'#8e713893'],[.31,'#b49150'],[.7,'#b49150'],[.84,'#8e713893'],[1,'#55552700']]) halo.addColorStop(v,c);
        g.fillStyle=halo;
        g.fillRect(-width*.8,0,width*1.6,len);
        const rows = Math.ceil(len/.61), h=len/rows;
        for (let row=0;row<rows;row++) {
          const split = width*(.34+rand()*.32);
          const pieces = row%2 ? [width*.3,width*.42,width*.28] : [split,width-split];
          let a=-width*.5;
          for (const w of pieces) {
            const gap = .03+rand()*.045;
            stone(a+w/2, (row+.5)*h, w-gap, h-.04, flagstone());
            a+=w;
          }
          for (const s of [-1,1]) {
            if (rand()<.33) stone(s*(width*.5+.13),row*h+rand()*.5,.12+rand()*.12,.12+rand()*.15,flagstone());
            if (rand()<.65) {
              for (let blade=0;blade<4;blade++) {
                const bx=s*(width*.5+.07)+rand()*.1, bz=row*h+.19;
                g.beginPath();g.moveTo(bx,bz);g.lineTo(bx-.09+rand()*.21,bz-.16*rand());g.lineTo(bx+.05,bz+.022);
                g.fillStyle=blade%2?'#a7c344':'#669836';g.fill();
              }
            }
          }
        }
        g.restore();
      };
      makePath(lane,side,7.5,2.08,team ? Math.PI : 0);
      makePath(0,side*12,5.9,1.26,Math.atan2(-lane,-3.5*side));
    }
    for (const slot of ['citadel','left','right']) {
      const {x,z} = towerPosition(team,slot);
      const r = slot==='citadel' ? 2.65 : 2.04;
      const shade=g.createRadialGradient(x,z,r-.2,x,z,r+.54);
      shade.addColorStop(0,'#283b2ddd');shade.addColorStop(1,'#283b2d00');
      circle(x,z,r+.54,shade);
      circle(x,z+.08,r+.05,'#805633');
      circle(x,z,r+.04,'#f4d998');
      circle(x,z,r,'#9b7649');
      g.save();
      g.translate(x,z);
      for (let j=0;j<20;j++) {
        const a=TAU*j/20;
        g.beginPath();
        g.arc(0,0,r-.03,a+.012,a+TAU/20-.012);
        g.arc(0,0,r-.31,a+TAU/20-.012,a+.012,true);
        g.closePath();
        g.fillStyle=j%5===2?light:flagstone();g.fill();
      }
      g.restore();
      circle(x,z,r-.33,dye);
      circle(x,z,r-.46,'#f7cd6f');
      circle(x,z,r-.52,'#b7955c');
      circle(x,z,r-.64,'#68553f');
    }
    // Small flowers at the outer edges only. Keep the lanes easy to read.
    for (let i=0;i<144;i++) {
      const x=(rand()<.5?-1:1)*(8.6+rand()*1.95), z=side*(1.5+rand()*13.2);
      const c=rand()<.45?light:rand()<.66?'#ffdf68':'#fff4d2';
      for (let j=0;j<3;j++) circle(x+rand()*.18,z+rand()*.14,.025+rand()*.05,c);
    }
  }
  return canvas;
}

export function setCourtResolution(ground,renderer,low) {
  ground.map?.dispose();
  ground.map = new THREE.CanvasTexture(paintTurfCanvas(11,low ? 32 : 56));
  ground.map.colorSpace = THREE.SRGBColorSpace;
  ground.map.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
}

export function fieldMaterial(renderer,time,low) {
  const ground = new THREE.MeshStandardMaterial({roughness:.94});
  setCourtResolution(ground,renderer,low);
  const turf = new THREE.TextureLoader().load(new URL('../../../assets/highlands/turf.webp',import.meta.url).href);
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.colorSpace = THREE.SRGBColorSpace;
  turf.anisotropy = ground.map.anisotropy;
  withTime(ground,time,'highlands-court', shader => {
    shader.uniforms.turf={value:turf};
    shader.vertexShader = 'varying vec2 vField;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vField=position.xz;');
    shader.fragmentShader = `varying vec2 vField;
      uniform sampler2D turf;
      uniform float uTime;
      ${NOISE_GLSL}
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 q = vField;
        vec3 leaf = texture2D(turf,q*vec2(.135,.13)).rgb;
        vec3 meadow = leaf * vec3(.94,.98,1.1) + vec3(.016,.024,.043);
        float grade = envNoise(q*.41) + .38*envNoise(q*1.42);
        float tile = mod(dot(floor(q+.5),vec2(1.)),2.);
        float line = max(abs(fract(q.x+.5)-.5),abs(fract(q.y+.5)-.5));
        float field = 1.-smoothstep(8.35,9.45,abs(q.x));
        float check = mix(.876,1.1,tile) - .032*smoothstep(.44,.505,line);
        meadow *= mix(.83,check,field)*(.875+.17*grade);
        meadow = mix(meadow,meadow*vec3(.81,1.,1.26),smoothstep(1.,13.,q.y));
        vec4 pave = texture2D(map,vMapUv);
        vec3 col = mix(meadow,pave.rgb*(.96+.07*envNoise(q*7.)),pave.a);
        float margin = min(10.25-abs(q.x),15.9-abs(q.y));
        float contact = smoothstep(-.36,1.05,margin)*smoothstep(.91,1.6,abs(q.y));
        vec2 drift = q*.108+vec2(uTime*.031,-uTime*.019);
        float cloud = smoothstep(.44,.87,envNoise(drift)*.72+envNoise(drift*2.3)*.28);
        col *= mix(vec3(.45,.62,.77),vec3(1.),contact) * (1.-.155*cloud);
        diffuseColor.rgb *= col;
      `);
  });
  ground.addEventListener('dispose',()=>{ ground.map.dispose(); turf.dispose(); });
  return ground;
}
