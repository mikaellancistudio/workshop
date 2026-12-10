// Superficie traslucida: bordo luminoso (fresnel) + leggera ombreggiatura dei rilievi.
// In più, una versione "wireframe" poligonale (spigolosa, a pochi triangoli) che si dissolve
// in incrocio con la superficie: serve agli archetipi (look.wireframe). Si costruisce solo al primo uso.
import * as THREE from 'three'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'
import { fadeGLSL, depthFadeGLSL, mulberry32 } from './common.js'
import { createPointMaterial } from './sprites.js'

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
uniform vec3 uColA; uniform vec3 uColB; uniform float uOpacity; uniform float uRim;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${fadeGLSL}
void main(){
  float fm = fMask(fHash(floor(vP * 55.0)));
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - ndv, 2.2) * uRim;
  float lit = 0.25 + 0.75 * max(dot(normalize(vN), normalize(vec3(-0.4, 0.8, 0.5))), 0.0);
  vec3 c = mix(uColA, uColB, 0.5) * (0.10 + 0.22 * lit) + mix(uColA, uColB, clamp(rim, 0.0, 1.0)) * rim * 0.9;
  gl_FragColor = vec4(c, uOpacity * (0.25 + 0.75 * rim + 0.25 * lit) * fm * uDim * (1.0 + fEdge(fm) * 1.5));
}`

// Spigoli del wireframe: più luminosi sul contorno (silhouette), colore che scorre tra viola e blu, qualche spigolo arancio
const wVert = /* glsl */ `
attribute vec3 aNrm; attribute float aRand;
uniform float uWire; uniform float uTime;
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc;
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position * 3.0 + aRand));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  vec3 n = normalize(normalMatrix * aNrm);
  float ndv = abs(dot(n, normalize(-mv.xyz)));
  float rim = pow(1.0 - ndv, 1.5);
  float g = smoothstep(-0.9, 0.9, position.y * 0.9 + position.x * 0.5 - position.z * 0.3);
  vec3 c = mix(uColA, uColB, g);
  c = mix(c, uAcc, step(0.93, aRand) * 0.85);
  float shimmer = 0.85 + 0.15 * sin(uTime * 0.8 + aRand * 60.0);
  float a = uWire * (0.3 + 0.9 * rim) * shimmer * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  vC = vec4(c * 1.25, a);
  gl_Position = projectionMatrix * mv;
}`
const wFrag = /* glsl */ `
varying vec4 vC;
void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

const WIRE_RATIO = 0.022   // quota di vertici che restano: pochi, grandi triangoli
const SPIKE = 0.04         // quanto i vertici vengono spinti fuori lungo la normale (aspetto cristallino)

export function createSurface(parts, shared) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColA: shared.uColA, uColB: shared.uColB, uOpacity: { value: 0.5 }, uRim: { value: 1 }, uFade: shared.uFade, uDim: shared.uDim },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const group = new THREE.Group()
  for (const p of parts) group.add(new THREE.Mesh(p.geo, mat))

  // Wireframe: oggetti creati subito (vuoti) così i cloni li condividono; i dati arrivano dopo, nella stessa geometria
  const wireMat = new THREE.ShaderMaterial({
    uniforms: { uWire: { value: 0 }, uTime: shared.uTime, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc, uFade: shared.uFade, uDim: shared.uDim },
    vertexShader: wVert, fragmentShader: wFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const wireGeo = new THREE.BufferGeometry()
  wireGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
  wireGeo.setDrawRange(0, 0)
  const wireLines = new THREE.LineSegments(wireGeo, wireMat)
  wireLines.frustumCulled = false
  const nodeGeo = new THREE.BufferGeometry()
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
  nodeGeo.setDrawRange(0, 0)
  const nodeMat = createPointMaterial(shared, true, 0)
  const wireNodes = new THREE.Points(nodeGeo, nodeMat)
  wireNodes.frustumCulled = false
  group.add(wireLines, wireNodes)

  let state = 'idle' // idle | building | ready
  let wireVal = 0
  let buildPromise = null

  async function build() {
    const simp = new SimplifyModifier()
    const rnd = mulberry32(7)
    const pos = [], nrm = [], rand = [], npos = [], nsize = [], nph = [], nmix = []
    for (const p of parts) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', p.geo.attributes.position.clone())
      g.setIndex(p.geo.index.clone())
      const n = g.attributes.position.count
      const out = await simp.modify(g, Math.round(n * (1 - WIRE_RATIO)))
      out.computeVertexNormals()
      const P = out.attributes.position, N = out.attributes.normal, I = out.index
      // spinge ogni vertice fuori lungo la normale, in modo irregolare: contorno spigoloso e cristallino
      const q = new Float32Array(P.count * 3)
      for (let i = 0; i < P.count; i++) {
        const k = (rnd() - 0.2) * SPIKE
        q[i * 3] = P.getX(i) + N.getX(i) * k; q[i * 3 + 1] = P.getY(i) + N.getY(i) * k; q[i * 3 + 2] = P.getZ(i) + N.getZ(i) * k
        npos.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); nsize.push(0.006 + rnd() * 0.007); nph.push(rnd()); nmix.push(rnd() < 0.2 ? 0.85 : 0.2)
      }
      // ogni spigolo una volta sola
      const seen = new Set()
      for (let f = 0; f < I.count; f += 3) {
        for (let e = 0; e < 3; e++) {
          const a = I.getX(f + e), b = I.getX(f + ((e + 1) % 3))
          const key = a < b ? a * 1e6 + b : b * 1e6 + a
          if (seen.has(key)) continue
          seen.add(key)
          const r = rnd()
          for (const v of [a, b]) {
            pos.push(q[v * 3], q[v * 3 + 1], q[v * 3 + 2]); nrm.push(N.getX(v), N.getY(v), N.getZ(v)); rand.push(r)
          }
        }
      }
      out.dispose(); g.dispose()
    }
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    wireGeo.setAttribute('aNrm', new THREE.Float32BufferAttribute(nrm, 3))
    wireGeo.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 1))
    nodeGeo.setAttribute('position', new THREE.Float32BufferAttribute(npos, 3))
    nodeGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(nsize, 1))
    nodeGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(nph, 1))
    nodeGeo.setAttribute('aMix', new THREE.Float32BufferAttribute(nmix, 1))
    state = 'ready'
    apply()
  }

  // Costruisce il wireframe (una volta sola). Ritorna una Promise.
  function ensureWire() {
    if (state === 'ready') return Promise.resolve()
    if (!buildPromise) { state = 'building'; buildPromise = build().catch((e) => { console.error('Wireframe non costruito', e); state = 'idle'; buildPromise = null }) }
    return buildPromise
  }
  // Disegna solo quando serve (la geometria è condivisa con i cloni: il drawRange vale per tutti)
  function apply() {
    const on = state === 'ready' && wireVal > 0.002
    wireGeo.setDrawRange(0, on ? Infinity : 0)
    nodeGeo.setDrawRange(0, on ? Infinity : 0)
    wireMat.uniforms.uWire.value = wireVal
    nodeMat.uniforms.uGlow.value = wireVal * 0.9
  }
  // v = 0..1: quanto la superficie è sostituita dal wireframe
  function setWire(v) {
    wireVal = v
    if (v > 0.002) ensureWire()
    apply()
  }
  function setRim(v) { mat.uniforms.uRim.value = v }

  return { group, material: mat, wire: { lines: wireLines, nodes: wireNodes, material: wireMat, ensure: ensureWire, set: setWire, isReady: () => state === 'ready' }, setRim }
}
