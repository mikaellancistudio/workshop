// Propulsore stilizzato sotto il cervello: particelle luminose a cono + anelli sottili che scendono.
// Stessi colori del cervello (viola/blu, nucleo arancio), additivo, così il bloom lo fa brillare.
import * as THREE from 'three'
import { fadeGLSL } from './common.js'

const N = 1400   // particelle
const RINGS = 5  // anelli
const SEG = 40   // segmenti per anello

const common = /* glsl */ `
uniform float uT; uniform float uInt; uniform float uLen; uniform float uFade; uniform float uScale;
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc;
varying float vA; varying float vK;`

const pVert = /* glsl */ `
attribute vec4 aS;
${common}
void main(){
  float t = fract(aS.w + uT * aS.z);
  float ang = aS.x * 6.2831853 + t * 2.5 + uT * 0.4;
  float rad = (0.014 + t * 0.28) * sqrt(aS.y);
  vec3 p = vec3(cos(ang) * rad, -t * uLen, sin(ang) * rad);
  p.x += sin(uT * 3.0 + aS.x * 40.0 + t * 6.0) * 0.012 * t;
  p.z += cos(uT * 2.6 + aS.y * 40.0 + t * 5.0) * 0.012 * t;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = max((0.9 - 0.7 * t) * (0.012 + 0.014 * aS.y) * uScale / -mv.z, 0.0);
  vA = pow(1.0 - t, 1.6) * uInt * uFade;
  vK = t;
  gl_Position = projectionMatrix * mv;
}`
const pFrag = /* glsl */ `
${common}
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 6.0);
  vec3 base = mix(uAcc, mix(uColA, uColB, smoothstep(0.3, 0.9, vK)), smoothstep(0.0, 0.45, vK));
  vec3 col = base * (exp(-r * 2.5) * 0.4 + core) + vec3(1.0, 0.95, 0.85) * core * core * 0.6 * (1.0 - vK);
  gl_FragColor = vec4(col, vA);
}`

const rVert = /* glsl */ `
attribute float aK; attribute float aAng;
${common}
void main(){
  float t = fract(uT * 0.35 + aK);
  float rad = 0.04 + t * 0.28;
  vec3 p = vec3(cos(aAng) * rad, -t * uLen * 0.95, sin(aAng) * rad);
  vA = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.3) * 0.55 * uInt * uFade;
  vK = t;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const rFrag = /* glsl */ `
${common}
void main(){
  vec3 base = mix(uAcc, mix(uColA, uColB, smoothstep(0.3, 0.9, vK)), smoothstep(0.0, 0.4, vK));
  gl_FragColor = vec4(base * 1.2, vA);
}`

export function createThruster(shared, rng) {
  const uniforms = {
    uT: { value: 0 }, uInt: { value: 0 }, uLen: { value: 1 }, uFade: shared.uFade, uScale: shared.uScale,
    uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc,
  }
  const mk = (vs, fs) => new THREE.ShaderMaterial({
    uniforms, vertexShader: vs, fragmentShader: fs,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })

  const gp = new THREE.BufferGeometry()
  const s = new Float32Array(N * 4)
  for (let i = 0; i < N * 4; i += 4) { s[i] = rng(); s[i + 1] = rng(); s[i + 2] = 0.35 + 0.5 * rng(); s[i + 3] = rng() }
  gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  gp.setAttribute('aS', new THREE.BufferAttribute(s, 4))
  const points = new THREE.Points(gp, mk(pVert, pFrag))

  const gr = new THREE.BufferGeometry()
  const k = new Float32Array(RINGS * SEG * 2), a = new Float32Array(RINGS * SEG * 2)
  let v = 0
  for (let r = 0; r < RINGS; r++) {
    for (let i = 0; i < SEG; i++) {
      k[v] = k[v + 1] = r / RINGS
      a[v] = (i / SEG) * Math.PI * 2; a[v + 1] = ((i + 1) / SEG) * Math.PI * 2
      v += 2
    }
  }
  gr.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SEG * 6), 3))
  gr.setAttribute('aK', new THREE.BufferAttribute(k, 1))
  gr.setAttribute('aAng', new THREE.BufferAttribute(a, 1))
  const rings = new THREE.LineSegments(gr, mk(rVert, rFrag))

  points.frustumCulled = false; rings.frustumCulled = false
  const group = new THREE.Group()
  group.add(points, rings)

  return {
    group,
    // t = tempo della simulazione, intensity 0..1 (accensione/spegnimento)
    update(t, intensity, length) {
      uniforms.uT.value = t
      uniforms.uInt.value = intensity
      uniforms.uLen.value = length * (0.4 + 0.6 * intensity)
    },
    dispose() { gp.dispose(); gr.dispose(); points.material.dispose(); rings.material.dispose() },
  }
}
