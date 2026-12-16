// Architecture is batched by finish. The field stays clear inside |x| <= 9
// and |z| <= 15, including when the multiplayer camera faces the other way.
import * as THREE from 'three';
import { ARENA } from '../../config.js';
import { PartBuilder } from '../models/kit.js';
import { ISLAND } from './palette.js';
import { NOISE_GLSL, OUTPUT_GLSL } from './glsl.js';
import { rng, withTime } from './util.js';

const { HW, HL } = ISLAND;
const TAU = 2*Math.PI;
const navy=0x33435f, pale=0xffedcf, stone=0xbdc0b0, gold=0xffc755, bronze=0xa55a24;
const red=0xd63349, blue=0x176add;

function masonry(b,trim) {
  // Recess the water channel and give the dry banks a distinct stone lip.
  for (const s of [-1,1]) {
    b.box(2*HW-.1,.57,.53,navy,{at:[0,-.31,s*1.18],bevel:.052});
    for (let j=-14;j<=14;j++) {
      const x=j*.77;
      if (Math.abs(Math.abs(x)-ARENA.BRIDGE_X)<1.39) continue;
      b.box(.752,.35,.36,j%3 ? 0xc6c9ac : 0xd5ccaf,{at:[x,-.1,s*1.04],bevel:.052,c2:0x527880});
    }
    for (const x of [-10.32,10.32]) {
      b.box(1.08,.41,13.2,0x566078,{at:[x,-.1,s*7.64],bevel:.11});
      b.box(.79,.57,12.7,0x8f9caa,{at:[x,.17,s*7.6],bevel:.14,c2:0x627085});
      trim.box(.94,.092,12.97,gold,{at:[x,.45,s*7.72],c2:bronze});
      for (let j=0;j<12;j++) {
        const z=s*(1.75+j*1.065);
        b.box(.98,.36,1.035,j%3 ? pale : 0xf2dbb6,{at:[x,.61,z],bevel:.087,c2:0xad9478});
      }
    }
    const z=s*(HL-.66);
    b.box(18.7,.54,.95,0x657288,{at:[0,.021,z],bevel:.09});
    trim.box(18.6,.08,1,gold,{at:[0,.33,z]});
    for (let j=-8;j<=8;j++) {
      b.box(1.065,.345,1.04,j%2 ? stone : pale,{at:[j*1.092,.469,z],bevel:.075,c2:0xa2866b});
    }
    // Small patterned team enamel crest on the parapet at each end.
    trim.box(3.34,.16,1.13,bronze,{at:[0,.65,z],bevel:.075});
    trim.box(3.25,.14,1.05,gold,{at:[0,.705,z]});
    trim.box(3.06,.14,.91,s>0?blue:red,{at:[0,.75,z]});
    for (const x of [-1.15,-.89,.89,1.15]) {
      trim.box(.108,.035,.68,gold,{at:[x,.83,z],rot:[0,x*.21,0]});
    }
    trim.extrude([[-.53,.28],[-.35,-.28],[.35,-.28],[.53,.28],[.21,.082],[0,.388],[-.21,.082]],
      .065,gold,{at:[0,.857,z],rot:[-s*Math.PI/2,0,0]});
    for (const x of [-10,10]) for (const d of [1.55,5.25,9.66,14.46]) {
      const cx=x*1.04, cz=d*s;
      b.cyl(.82,.88,1.38,stone,{at:[cx,.015,cz],seg:8,c2:0x56617a});
      b.cyl(.875,.86,.18,navy,{at:[cx,.615,cz],seg:8});
      trim.cyl(.885,.85,.105,gold,{at:[cx,.74,cz],seg:8,c2:bronze});
      b.cyl(.778,.85,.23,pale,{at:[cx,.875,cz],seg:8,c2:0xbfa786});
      trim.cyl(.65,.665,.081,s>0?blue:red,{at:[cx,1,cz],seg:8});
      if (d === 5.25) {
        trim.cyl(.476,.495,.106,gold,{at:[cx,1.08,cz],seg:4,c2:bronze});
        trim.crystal(.314,.602,s>0 ? 0x8cf2ff : 0xffbc81,{at:[cx,1.235,cz],sides:4,c2:s>0 ? blue : red});
      }
    }
  }
}

function bridges(wood,trim,rand) {
  for (const lane of [-ARENA.BRIDGE_X,ARENA.BRIDGE_X]) {
    const w=ARENA.BRIDGE_HALF_W;
    wood.box(2*w,.23,2.95,0x553526,{at:[lane,-.207,0]});
    for (let j=-4;j<=4;j++) {
      const z=j*.329;
      wood.box(2*w+.04,.125,.322,rand()>.5?0xe9a454:0xf1b061,
        {at:[lane,-.054+.014*Math.cos(z*2),z],bevel:.031,c2:0x8c4525});
      for (const x of [-1,1]) trim.cyl(.043,.048,.018,0x764629,{at:[lane+x,.026,z],seg:6});
    }
    for (const sign of [-1,1]) {
      const x=lane+sign*(w+.068);
      wood.box(.237,.32,3.3,0xc87135,{at:[x,.015,0],bevel:.056,c2:0x794127});
      for (const z of [-1.36,1.36]) {
        wood.box(.39,.95,.411,0xb56d37,{at:[x,.06,z],bevel:.058,c2:0x633c2b});
        trim.box(.43,.12,.45,navy,{at:[x,.226,z]});
        trim.box(.45,.12,.462,gold,{at:[x,.477,z],bevel:.043,c2:bronze});
        trim.cyl(.1,.16,.089,pale,{at:[x,.57,z],seg:8});
      }
      trim.tube([[x,.39,-1.36],[x,.234,-.65],[x,.209,0],[x,.234,.65],[x,.39,1.36]],.035,0xffde8a,{sides:5});
    }
  }
}

function garden(b,rand,low) {
  const leaves=[0x60a331,0x85c543,0x409852,0x358855,0x9bc73e];
  const pick = () => leaves[Math.floor(rand()*leaves.length)];
  const tuft = (x,y,z,r) => {
    b.rock(1,pick(),{at:[x,y,z],scale:[r,.76*r,r],seed:Math.floor(rand()*1800),c2:0x145644,
      detail:low?0:1,flat:false,jitter:.19});
    for (let i=0;i<(low?2:5);i++) {
      const a=rand()*TAU;
      b.rock(1,pick(),{at:[x+Math.cos(a)*r*.61,y+r*.31,z+Math.sin(a)*r*.63],
        scale:[r*.49,r*.46,r*.485],detail:0,flat:false,jitter:.14,c2:0x1e6544});
    }
  };
  function pine(x,y,z,s) {
    b.cyl(.113*s,.266*s,2.2*s,0x70452a,{at:[x,y+s,z],seg:7});
    for (let i=0;i<3;i++) {
      const r=s*(1.12-i*.207);
      b.cone(r,s*(1.93-.15*i),[0x247756,0x338c4a,0x79ac47][i],{
        at:[x,y+(1.44+i*.65)*s,z],rot:[.027,1.1*i,.016],seg:9,c2:0x135848,flat:true,facet:.17,
      });
    }
  }
  for (const sign of [-1,1]) for (const side of [-1,1]) {
    for (const d of [2.55,3.55,4.25,6.4,7.2,8.27,8.8,10.6,11.4,12.3,13.26]) {
      tuft(sign*(10.79+rand()*.52),.44+rand()*.29,side*d,.62+rand()*.47);
      if (!low || d<8) tuft(sign*(9.58+rand()*.08),.15,side*(d-.11),.36+rand()*.24);
    }
    for (const d of [3.12,7.45,12.45]) {
      pine(sign*(11.12+rand()*.43),.34,side*d,.68+rand()*.32);
    }
    for (const x of [2.51,3.48,4.58,5.33,6.1,7.5,8.93,9.5]) {
      tuft(sign*x,.35,side*(16+.16*rand()),.43+rand()*.42);
    }
    pine(sign*9.42,.31,side*15.51,.93);
    pine(sign*8.44,.29,side*15.98,.66);
    // Inset leafy rosettes and small buttercups break up the straight edge.
    for (const d of [1.62,5.21,9.57,13.76]) {
      const x=9.37*sign,z=d*side;
      for (let j=0;j<6;j++) {
        const a=TAU*j/6;
        const dx=Math.cos(a)*.21, dz=Math.sin(a)*.21;
        b.rock(1,j%2?0x86bb2d:0xaecf47,{at:[x+dx,.16+rand()*.09,z+dz],scale:[.29,.13,.17],
          rot:[0,-a,.36],c2:0x297644,detail:0,flat:false,jitter:.12});
        if (!low) b.rock(.091,j%2?0xffd649:0xffefe1,{at:[x+dx,.35+rand()*.1,z+dz],detail:0,flat:false});
      }
    }
  }
}

function standards(group,b,trim,time) {
  const cloth = new THREE.PlaneGeometry(1,1,18,7);
  const pos=cloth.attributes.position, uv=cloth.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    pos.setXYZ(i,u*(1.94-.45*(1.-Math.abs(2*v-1))*u*u*u),v*1.4-.86,-u*.16);
  }
  const mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.76});
  withTime(mat,time,'flying-standard',shader=>{
    shader.vertexShader='uniform float uTime; varying vec2 vFlag;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vFlag=uv;
      float phase=uTime*3.73 - uv.x*6.4 + modelMatrix[3].z;
      transformed.y+=uv.x*(.122*sin(phase)-.226);
      transformed.z+=uv.x*(.32*cos(phase)+.063*sin(phase*2.4 + uv.y));
    `);
    shader.fragmentShader='varying vec2 vFlag;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 f=abs(vFlag-vec2(.381,.50));
      float rim=min(min(vFlag.y,1.-vFlag.y),min(vFlag.x,1.-vFlag.x));
      float emblem=step(f.x*1.51+f.y,.253)*(1.-step(f.x*1.51+f.y,.095));
      vec3 dye=gl_FrontFacing?diffuseColor.rgb:diffuseColor.rgb*1.38;
      diffuseColor.rgb=mix(dye,vec3(1.,.70,.12),max(emblem,1.-smoothstep(.038,.056,rim)));
    `);
  });
  for (const s of [-1,1]) for(const sign of [-1,1]) {
    const x=10.4*sign,z=s*9.66;
    b.cyl(.063,.089,3.51,0x71472a,{at:[x,2.68,z],seg:9});
    trim.cyl(.155,.24,.286,gold,{at:[x,1.16,z],seg:9,c2:bronze});
    trim.cyl(.125,.12,.126,gold,{at:[x,4.26,z],seg:9});
    trim.crystal(.18,.54,gold,{at:[x,4.56,z],sides:7,c2:bronze});
    const material=mat.clone();
    material.color.set(s>0?0x1261d8:0xe22137);
    material.onBeforeCompile=mat.onBeforeCompile;
    material.customProgramCacheKey=mat.customProgramCacheKey;
    const mesh=new THREE.Mesh(cloth,material);
    mesh.position.set(x,3.65,z);
    mesh.rotation.set(-.42,sign*.09,0);
    mesh.scale.x=sign;
    mesh.name='Silk standard';
    group.add(mesh);
  }
  mat.dispose();
}

// Eight camera-facing glows and cinders in one transparent draw.
function hearthLight(time, positions) {
  const mat = new THREE.ShaderMaterial({
    uniforms:{uTime:time}, blending:THREE.AdditiveBlending,
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      uniform float uTime;
      varying vec2 vLocal;
      varying float vHeat;
      void main(){
        vec4 center=instanceMatrix[3];
        float p=center.x*4.23+center.z;
        float t=uTime*7.8+p;
        float cinder=mod(float(gl_InstanceID),4.);
        float rise=fract(uTime*.83+.8*p+.29*cinder);
        float radius=1.94+.16*sin(t)+.17*cos(1.94*t);
        if(cinder>.0){
          center.xyz+=vec3(.36*sin(p+3.25*rise+cinder),.2+rise*1.45,.22*cos(p+rise*2.));
          radius=.188-.09*rise;
        }
        vec4 at=modelViewMatrix*center;
        at.xy+=position.xy*radius;
        at.z+=.37;
        gl_Position=projectionMatrix*at;
        vLocal=uv-.5;
        vHeat=cinder>0. ? 1.-rise : .61;
      }
    `,
    fragmentShader:`
      varying vec2 vLocal;
      varying float vHeat;
      void main(){
        float r=dot(vLocal,vLocal);
        float halo=max(0.,1.-4.*r);
        vec3 fire=mix(vec3(1.,.21,.009),vec3(1.,.89,.27),exp(-45.*r));
        gl_FragColor=vec4(fire,vHeat*halo*halo*halo);
        ${OUTPUT_GLSL}
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,positions.length*4);
  const matrix = new THREE.Matrix4();
  for (let i=0; i<positions.length; ++i) {
    matrix.makeTranslation(...positions[i]);
    for (let j=0;j<4;++j) mesh.setMatrixAt(i*4+j,matrix);
  }
  mesh.name = 'Hearth light';
  return mesh;
}

function braziers(group,b,trim,time,low) {
  const lights=[];
  const fire = new PartBuilder();
  for (const sign of [-1,1]) for(const s of [-1,1]) for(const d of [1.55,14.46]) {
    const x=10.4*sign,z=s*d;
    lights.push([x,2.372,z]);
    b.cyl(.288,.423,.605,0x354362,{at:[x,1.21,z],seg:8,c2:navy});
    trim.cyl(.462,.181,.412,gold,{at:[x,1.67,z],seg:8,c2:bronze});
    trim.cyl(.495,.464,.096,0xfbd675,{at:[x,1.883,z],seg:8});
    fire.ball(.337,.447,.336,0xff8a0b,{at:[x,2.076,z],c2:0xff2f00,seg:8,rings:5});
    for (let j=0;j<3;j++) fire.cone(.235,.911+.26*(j%2),0xff6600,{
      at:[x+(j-1)*.097,2.32,z-.076*(j%2)],rot:[.018,0,.21*(j-1)],seg:6,c2:0xffee5d});
  }
  const fireMat = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  withTime(fireMat,time,'court-flame',shader=>{
    shader.vertexShader='uniform float uTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float k=max(0.,position.y-1.835);
      float t=uTime*8.4+position.z+position.x;
      transformed.x+=k*(.11+.09*sin(t+k*4.));
      transformed.z+=k*.09*cos(t*1.36);
      transformed.y+=k*(.14*sin(t)+.105*cos(t*1.8));
    `);
  });
  const flames = new THREE.Mesh(fire.build(),fireMat);
  flames.name='Dancing fire';
  group.add(flames);
  if (!low) group.add(hearthLight(time,lights));
}

function finish(wood,time) {
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,roughness: wood ? .79 : .85});
  return withTime(mat,time,wood?'wood-grain':'stone-grain',shader=>{
    shader.vertexShader='varying vec3 vSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSurface=position;');
    shader.fragmentShader='varying vec3 vSurface;\n'+NOISE_GLSL+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p = vSurface.xz+vec2(.382,.814)*vSurface.y;
      ${wood ? `
        float a=envNoise(p*vec2(1.5,14.));
        float grain=envNoise(vec2(p.x*3.,p.y*46.+a*4.));
        diffuseColor.rgb*=.79+.26*grain+.13*a;` : `
        diffuseColor.rgb*=.883+.147*envNoise(p*5.2)+.074*envNoise(p*22.);`}
    `);
  });
}

export function buildProps({timeUniform,low=false}) {
  const group=new THREE.Group();
  group.name='Highland court';
  const stone=new PartBuilder(), wood=new PartBuilder(), trim=new PartBuilder('metal'), plants=new PartBuilder();
  const rand=rng(723);
  masonry(stone,trim);
  bridges(wood,trim,rand);
  garden(plants,rand,low);
  standards(group,stone,trim,timeUniform);
  braziers(group,stone,trim,timeUniform,low);
  const plantMat=withTime(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}),timeUniform,'garden',shader=>{
    shader.vertexShader='uniform float uTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float sway=sin(position.z*.98+position.x*.65+uTime*1.64);
      transformed.x+=.031*max(0.,position.y-.23)*sway;
      transformed.z+=.015*max(0.,position.y-.15)*cos(uTime+position.x);
    `);
  });
  for(const [builder,material,name] of [
    [stone,finish(false,timeUniform),'Limestone ramparts'],
    [wood,finish(true,timeUniform),'Cedar bridges'],
    [trim,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.38}),'Gilded trim'],
    [plants,plantMat,'Evergreen garden'],
  ]){
    const mesh=new THREE.Mesh(builder.build(),material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  return group;
}
