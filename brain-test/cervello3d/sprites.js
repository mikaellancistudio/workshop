// Materiale per i punti luminosi (corpi dei neuroni, sinapsi, teste degli impulsi)
import * as THREE from 'three'
import { depthFadeGLSL, fadeGLSL } from './common.js'

const vert = /* glsl */ `
attribute float aSize; attribute float aPhase; attribute float aMix;
uniform float uTime; uniform float uScale; uniform float uGlow;
varying float vI; varying float vMix;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float tw = 1.0;
  #ifdef TWINKLE
    tw = 0.78 + 0.22 * sin(uTime * (0.7 + aPhase * 1.2) + aPhase * 60.0); // scintillio dei neuroni: lento e leggero (prima 0.55+0.45, piu' veloce)
  #endif
  float ps = max(aSize * uScale / -mv.z * (0.75 + 0.5 * tw), 0.0);
  // punti sotto i 4 pixel sfarfallano: li teniamo a 4 pixel e abbassiamo la luce in proporzione
  float k = clamp(ps / 4.0, 0.0, 1.0);
  gl_PointSize = max(ps, 4.0);
  vI = k * k * tw * depthFade(mv) * uGlow * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  vMix = aMix;
  gl_Position = projectionMatrix * mv;
}`
const frag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc;
varying float vI; varying float vMix;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 6.0);
  float halo = exp(-r * 2.5) * 0.4;
  vec3 base = mix(mix(uColA, uColB, 0.5), uAcc, vMix);
  vec3 col = base * (halo + core) + vec3(1.0, 0.95, 0.85) * core * core * 0.8;
  gl_FragColor = vec4(col, vI);
}`

export function createPointMaterial(shared, twinkle = true, glow = 1) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFade: shared.uFade, uDim: shared.uDim, uScale: shared.uScale, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc,
      uGlow: { value: glow },
    },
    defines: twinkle ? { TWINKLE: 1 } : {},
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}
