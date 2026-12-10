// Superficie traslucida: bordo luminoso (fresnel) + leggera ombreggiatura dei rilievi
import * as THREE from 'three'
import { fadeGLSL } from './common.js'

const vert = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`
const frag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uColB; uniform float uOpacity;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${fadeGLSL}
void main(){
  float fm = fMask(fHash(floor(vP * 55.0)));
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - ndv, 2.2);
  float lit = 0.25 + 0.75 * max(dot(normalize(vN), normalize(vec3(-0.4, 0.8, 0.5))), 0.0);
  vec3 c = mix(uColA, uColB, 0.5) * (0.10 + 0.22 * lit) + mix(uColA, uColB, rim) * rim * 0.9;
  gl_FragColor = vec4(c, uOpacity * (0.25 + 0.75 * rim + 0.25 * lit) * fm * uDim * (1.0 + fEdge(fm) * 1.5));
}`

export function createSurface(parts, shared) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColA: shared.uColA, uColB: shared.uColB, uOpacity: { value: 0.5 }, uFade: shared.uFade, uDim: shared.uDim },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const group = new THREE.Group()
  for (const p of parts) group.add(new THREE.Mesh(p.geo, mat))
  return { group, material: mat }
}
