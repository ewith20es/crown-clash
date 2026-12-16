// The distant painted valley sits behind the 3D island. Keep this in the same
// colour pipeline as the board across direct rendering and the HDR composer.
import * as THREE from 'three';
import { OUTPUT_GLSL } from './glsl.js';
import { rng } from './util.js';

export function valley() {
  const map = new THREE.TextureLoader().load(new URL('../../../assets/highlands/valley.webp',import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.ShaderMaterial({
    depthWrite:false, depthTest:false,
    uniforms:{ backdrop:{value:map}, aspect:{value:1}, focus:{value:0} },
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=vec4(position.xy,1.,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D backdrop;
      uniform float aspect;
      uniform float focus;
      varying vec2 vUv;
      void main(){
        vec2 p = vUv-.5;
        float fit = aspect/(16./9.);
        vec2 uv = p*vec2(min(fit,1.),min(1./fit,1.))+.5;
        vec3 col = texture2D(backdrop,uv,focus*1.15).rgb;
        float edge = smoothstep(.12,.76,length(p*vec2(1.,.92)));
        float depth = smoothstep(-.2,.65,.9-vUv.y);
        col = mix(col,vec3(.017,.08,.16),.06+.18*depth+.17*focus);
        col *= (1.-.36*edge)*(1.-.36*focus)*(1.-.15*depth);
        gl_FragColor=vec4(col,1.);
        ${OUTPUT_GLSL}
      }
    `,
  });
  material.addEventListener('dispose',()=>map.dispose());
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  mesh.name = 'Highland valley';
  mesh.frustumCulled = false;
  mesh.renderOrder = -200;
  return mesh;
}

// Sunlit pollen and drifting petals orbit the outside of the walls. World-space
// billboards give them real perspective and occlusion in the camera transition.
export function petals(time,low) {
  const rand = rng(471);
  const count = low ? 36 : 92;
  const points = new THREE.BufferGeometry();
  const xyz = [], phase = [], tint = [];
  for (let i=0;i<count;i++) {
    const side = i%2 ? 1 : -1;
    xyz.push(side*(10.6+rand()*10.5),rand()*13-5,(rand()-.5)*38);
    phase.push(rand()*6.28,.45+rand()*.8);
    tint.push(...new THREE.Color([0xffeb9a,0xbfe577,0xfffcda,0xfbcaa0][i%4]).toArray());
  }
  points.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  points.setAttribute('phase',new THREE.Float32BufferAttribute(phase,2));
  points.setAttribute('tint',new THREE.Float32BufferAttribute(tint,3));
  const mat = new THREE.ShaderMaterial({
    uniforms:{uTime:time},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec2 phase;
      attribute vec3 tint;
      uniform float uTime;
      varying vec4 color;
      varying float spin;
      void main(){
        float t = uTime*phase.y;
        vec3 p=position;
        p.x+=sin(phase.x+t*.93)*.87;
        p.z+=cos(phase.x+t*.65)*.53;
        p.y=mod(p.y-t*.75+5.,13.)-5.;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(255.*phase.y/-mv.z,1.4,8.);
        color=vec4(tint*1.3,smoothstep(-5.,0.,p.y)*(1.-smoothstep(4.,8.,p.y)));
        spin=t*1.72+phase.x;
      }
    `,
    fragmentShader:`
      varying vec4 color;
      varying float spin;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
        p.y*=1.8+.7*sin(spin);
        float a = 1.-smoothstep(.25,.5,length(p));
        gl_FragColor=vec4(color.rgb,color.a*a);
        ${OUTPUT_GLSL}
      }
    `,
  });
  const p = new THREE.Points(points,mat);
  p.name='Drifting petals';
  p.frustumCulled=false;
  return p;
}
