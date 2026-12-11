// L'Impulsivo: una scarica improvvisa. Strisce di luce che partono dalla superficie e schizzano all'esterno
// con direzione dominante (alto-destra-avanti), scintille veloci, onde d'urto ad arco, lampo del nucleo
// con attacco netto e decadimento rapido. Tutto è funzione pura di simTime (nessun Math.random).
// Adattamento: pow() con base clampata a 0 (con base negativa certe GPU danno NaN e il bagliore diventava uno schermo nero/blu).
import * as THREE from 'three'
import { depthFadeGLSL, fadeGLSL } from '../common.js'

const TAU = Math.PI * 2
const HASH = /* glsl */ `float hh(float x){ return fract(sin(x * 127.1 + 311.7) * 43758.5453); }`
const EASE = /* glsl */ `float eo(float u){ u = clamp(u, 0.0, 1.0); return 1.0 - pow(1.0 - u, 3.0); }`

// ---- strisce: due vertici per striscia (coda, testa) ----
const sVert = /* glsl */ `
attribute vec3 aDir; attribute float aSeed; attribute float aEnd; attribute float aAcc; attribute float aMag; attribute float aLen;
uniform float uT; uniform float uEase; uniform float uOp; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc; uniform vec3 uMag; uniform float uFlash;
varying vec4 vC;
${HASH}
${EASE}
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float P = 0.8 + 1.5 * hh(aSeed * 1.7);
  float x = (uT + hh(aSeed * 3.1) * P * 5.0) / P;
  float k = floor(x);
  float age = fract(x) * P;
  float hk = hh(aSeed * 13.0 + k * 7.31), hk2 = hh(aSeed * 5.0 + k * 3.17), hk3 = hh(aSeed * 9.0 + k * 1.93);
  float u = (age - hk2 * P * 0.4) / (0.45 + 0.4 * hk3);
  float on = step(0.0, u) * step(u, 1.0) * step(0.28, hk);
  float reach = aLen * (0.35 + 1.1 * hk3 * hk3);
  float head = reach * eo(u), tail = reach * eo(u - 0.32);
  vec3 d = normalize(aDir + (vec3(hh(hk * 17.0), hh(hk * 29.0), hh(hk * 41.0)) - 0.5) * 0.4);
  vec3 p = position + d * (0.01 + (aEnd > 0.5 ? head : tail));
  float fm = fMask(fHash(position + aSeed));
  vec4 mv = modelViewMatrix * vec4(p + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  vec3 c = mix(mix(uColA, uColB, 0.4), uAcc, aAcc);
  c = mix(c, uMag, aMag);
  float a = on * (1.0 - smoothstep(0.5, 1.0, u)) * (aEnd > 0.5 ? 1.0 : 0.04);
  vC = vec4(c * (aEnd > 0.5 ? 1.5 : 1.0) + vec3(1.0, 0.9, 0.8) * (aEnd > 0.5 ? 0.35 : 0.0), a * uOp * uEase * (1.0 + uFlash * 0.8) * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`
const lFrag = /* glsl */ `varying vec4 vC; void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

// ---- scintille ----
const pVert = /* glsl */ `
attribute vec3 aDir; attribute float aSeed; attribute float aSize; attribute float aAcc;
uniform float uT; uniform float uEase; uniform float uGlow; uniform float uScale;
varying float vI; varying float vAcc;
${HASH}
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float P = 0.7 + 1.3 * hh(aSeed * 2.3);
  float x = (uT + hh(aSeed * 4.7) * P * 6.0) / P;
  float k = floor(x), age = fract(x) * P;
  float hk = hh(aSeed * 11.0 + k * 5.13), hk2 = hh(aSeed * 6.0 + k * 2.71);
  float life = 0.6 + 0.8 * hk2, u = age / life;
  float on = step(u, 1.0) * step(0.3, hk);
  float sp = 0.8 + 2.2 * hk2;
  vec3 d = normalize(aDir + (vec3(hh(hk * 7.0), hh(hk * 19.0), hh(hk * 31.0)) - 0.5) * 0.5);
  vec3 p = position + d * (0.02 + sp * (1.0 - exp(-age * 2.8)) / 2.8);
  float fm = fMask(fHash(position + aSeed));
  vec4 mv = modelViewMatrix * vec4(p + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  gl_PointSize = max(aSize * uScale / -mv.z * (1.0 - 0.6 * u), 0.0);
  vI = on * pow(max(1.0 - u, 0.0), 1.5) * uGlow * uEase * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  vAcc = aAcc;
  gl_Position = projectionMatrix * mv;
}`
const pFrag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uAcc; uniform vec3 uMag; varying float vI; varying float vAcc;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 6.0), halo = exp(-r * 2.5) * 0.4;
  vec3 base = mix(mix(uAcc, uColA, 0.0), uMag, vAcc);
  gl_FragColor = vec4(base * (halo + core) + vec3(1.0, 0.95, 0.85) * core * core * 0.9, vI);
}`

// ---- onde d'urto: archi che si espandono su un piano perpendicolare alla direzione dominante ----
const rVert = /* glsl */ `
attribute float aRing; attribute float aAngle;
uniform float uT; uniform float uEase; uniform float uOp; uniform vec3 uC; uniform vec3 uU; uniform vec3 uV; uniform vec3 uAcc; uniform vec3 uMag; uniform float uFlash;
varying vec4 vC;
${HASH}
${EASE}
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float PER = 1.5;
  float x = (uT + aRing * 0.31) / PER;
  float k = floor(x), age = fract(x) * PER;
  float hk = hh(aRing * 7.0 + k * 2.3);
  float life = 0.55 + 0.2 * hk, u = age / life;
  float on = step(u, 1.0) * step(0.15, hk);
  float rad = 0.12 + (0.55 + 0.9 * hk) * eo(u);
  float a = position.x;
  float gap = step(0.38, hh(floor(a * 5.0 / 6.2832 + 0.5) + hk * 31.0 + aRing));
  vec3 p = uC + (uU * cos(a) + uV * sin(a)) * rad;
  float fm = fMask(fHash(p));
  vec4 mv = modelViewMatrix * vec4(p + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float I = on * gap * pow(max(1.0 - u, 0.0), 1.6) * (aRing < 0.5 ? 1.0 : 0.8);
  vC = vec4(mix(uAcc, uMag, hh(aRing * 3.0)) * 1.4 + vec3(1.0, 0.9, 0.8) * 0.25 * (1.0 - u), I * uOp * uEase * (1.0 + uFlash * 0.6) * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`

// ---- lampo del nucleo ----
const cVert = /* glsl */ `
uniform float uScale; uniform float uGlow; uniform float uSize;
varying float vI;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * uScale / -mv.z;
  vI = uGlow * uDim;
  gl_Position = projectionMatrix * mv;
}`
const cFrag = /* glsl */ `
uniform vec3 uAcc; uniform vec3 uMag; varying float vI;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float g = exp(-r * r * 5.0);
  gl_FragColor = vec4(mix(uAcc, uMag, 0.25) * g * 0.8 + vec3(1.0, 0.92, 0.8) * g * g * 0.5, vI * g);
}`

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

export default {
  id: 'impulsivo',
  label: "L'Impulsivo",
  create(ctx) {
    const { look, shared, THREE: T, kit, add } = ctx
    // look: caldo, nervoso, molto veloce
    look.surfaceOpacity = 0.8; look.filamentOpacity = 1.35; look.pulseDensity = 1.8; look.pulseSpeed = 2.4
    look.pulseTrail = 1.3; look.burstRate = 4.5; look.neuronGlow = 1.2; look.dendrites = 0.7; look.rimBoost = 1.3
    look.bloom = 1.05

    const R = ctx.brainRadius
    const B = new T.Vector3(0.55, 0.62, 0.56).normalize()   // direzione dominante della scarica
    const MAG = new T.Color('#ff3d8e')

    // plateau di materiali con uniform condivise del tempo
    const mats = []
    const mk = (params) => { const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...params }); mats.push(m); return m }
    const common = () => ({ uT: { value: 0 }, uEase: { value: 0 }, uFade: shared.uFade, uDim: shared.uDim, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc, uMag: { value: MAG }, uFlash: { value: 0 } })

    // origini: punti della superficie, favoriti verso la direzione dominante
    const rnd = kit.rng(8801)
    const tmp = {}
    const nrm = new T.Vector3()
    function pick(wMin) {
      for (let g = 0; g < 200; g++) {
        ctx.sampleSurface(rnd, tmp)
        nrm.set(tmp.nx, tmp.ny, tmp.nz).normalize()
        const al = Math.max(0, nrm.dot(B))
        if (rnd() < wMin + (1 - wMin) * al * al) return al
      }
      return 0
    }

    // strisce
    const NS = 340
    const sp = new Float32Array(NS * 6), sd = new Float32Array(NS * 6), sSeed = new Float32Array(NS * 2), sEnd = new Float32Array(NS * 2)
    const sAcc = new Float32Array(NS * 2), sMag = new Float32Array(NS * 2), sLen = new Float32Array(NS * 2)
    const dir = new T.Vector3()
    for (let i = 0; i < NS; i++) {
      const al = pick(0.2)
      dir.copy(nrm).multiplyScalar(0.55).addScaledVector(B, 0.55 + 0.4 * al)
      dir.x += (rnd() - 0.5) * 0.3; dir.y += (rnd() - 0.5) * 0.3; dir.z += (rnd() - 0.5) * 0.3
      dir.normalize()
      const acc = rnd() < 0.8 ? 0.85 + rnd() * 0.15 : rnd() * 0.3, mag = rnd() < 0.3 ? 1 : 0
      const len = 0.4 + 1.5 * (0.3 + 0.7 * al) * (0.5 + rnd())
      for (let e = 0; e < 2; e++) {
        const o = (i * 2 + e) * 3
        sp[o] = tmp.x; sp[o + 1] = tmp.y; sp[o + 2] = tmp.z
        sd[o] = dir.x; sd[o + 1] = dir.y; sd[o + 2] = dir.z
        sSeed[i * 2 + e] = i + 1.37; sEnd[i * 2 + e] = e; sAcc[i * 2 + e] = acc; sMag[i * 2 + e] = mag; sLen[i * 2 + e] = len
      }
    }
    const sg = new T.BufferGeometry()
    sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('aDir', new T.BufferAttribute(sd, 3))
    sg.setAttribute('aSeed', new T.BufferAttribute(sSeed, 1)); sg.setAttribute('aEnd', new T.BufferAttribute(sEnd, 1))
    sg.setAttribute('aAcc', new T.BufferAttribute(sAcc, 1)); sg.setAttribute('aMag', new T.BufferAttribute(sMag, 1)); sg.setAttribute('aLen', new T.BufferAttribute(sLen, 1))
    const sMat = mk({ uniforms: { ...common(), uOp: { value: 1.8 } }, vertexShader: sVert, fragmentShader: lFrag })
    const streaks = new T.LineSegments(sg, sMat); streaks.frustumCulled = false
    add(streaks)

    // scintille
    const NP = 900
    const pp = new Float32Array(NP * 3), pd = new Float32Array(NP * 3), pSeed = new Float32Array(NP), pSize = new Float32Array(NP), pAcc = new Float32Array(NP)
    for (let i = 0; i < NP; i++) {
      const al = pick(0.25)
      dir.copy(nrm).multiplyScalar(0.6).addScaledVector(B, 0.5 + 0.4 * al).normalize()
      pp[i * 3] = tmp.x; pp[i * 3 + 1] = tmp.y; pp[i * 3 + 2] = tmp.z
      pd[i * 3] = dir.x; pd[i * 3 + 1] = dir.y; pd[i * 3 + 2] = dir.z
      pSeed[i] = i + 0.71; pSize[i] = 0.014 + rnd() * rnd() * 0.03; pAcc[i] = rnd() < 0.3 ? 1 : 0
    }
    const pg = new T.BufferGeometry()
    pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('aDir', new T.BufferAttribute(pd, 3))
    pg.setAttribute('aSeed', new T.BufferAttribute(pSeed, 1)); pg.setAttribute('aSize', new T.BufferAttribute(pSize, 1)); pg.setAttribute('aAcc', new T.BufferAttribute(pAcc, 1))
    const pMat = mk({ uniforms: { ...common(), uGlow: { value: 1.7 }, uScale: shared.uScale }, vertexShader: pVert, fragmentShader: pFrag })
    const sparks = new T.Points(pg, pMat); sparks.frustumCulled = false
    add(sparks)

    // onde d'urto
    const NR = 6, SEG = 72
    const rp = new Float32Array(NR * SEG * 6), rRing = new Float32Array(NR * SEG * 2), rAng = new Float32Array(NR * SEG * 2)
    for (let j = 0; j < NR; j++) for (let s = 0; s < SEG; s++) {
      const o = (j * SEG + s) * 2
      for (let e = 0; e < 2; e++) { rp[(o + e) * 3] = ((s + e) / SEG) * TAU; rRing[o + e] = j }
    }
    const rg = new T.BufferGeometry()
    rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('aRing', new T.BufferAttribute(rRing, 1)); rg.setAttribute('aAngle', new T.BufferAttribute(rAng, 1))
    const U = new T.Vector3().crossVectors(B, new T.Vector3(0, 1, 0)).normalize(), V = new T.Vector3().crossVectors(B, U).normalize()
    const rMat = mk({ uniforms: { ...common(), uOp: { value: 3.2 }, uC: { value: B.clone().multiplyScalar(R * 0.75) }, uU: { value: U }, uV: { value: V } }, vertexShader: rVert, fragmentShader: lFrag })
    const rings = new T.LineSegments(rg, rMat); rings.frustumCulled = false
    add(rings)

    // lampo del nucleo
    const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0.02, 0]), 3))
    const cMat = mk({ uniforms: { uFade: shared.uFade, uDim: shared.uDim, uScale: shared.uScale, uAcc: shared.uAcc, uMag: { value: MAG }, uGlow: { value: 0 }, uSize: { value: 1.5 }, uT: { value: 0 }, uEase: { value: 0 }, uColA: shared.uColA, uColB: shared.uColB, uFlash: { value: 0 } }, vertexShader: cVert, fragmentShader: cFrag })
    const core = new T.Points(cg, cMat); core.frustumCulled = false
    add(core)

    // inviluppo del lampo: attacco netto, decadimento rapido, istanti irregolari (hash)
    const PER = 1.7
    const env = (t) => {
      const kk = Math.floor(t / PER); let e = 0
      for (let k = kk - 1; k <= kk; k++) {
        const age = t - (k * PER + hash(k + 3.3) * 0.9 * PER)
        if (age >= 0) e = Math.max(e, Math.min(1, age / 0.025) * Math.exp(-age * 6.5))
      }
      return e
    }

    let age = 0
    function apply(t, ease) {
      const f = env(t)
      for (const m of mats) { m.uniforms.uT.value = t; m.uniforms.uEase.value = ease; m.uniforms.uFlash.value = f }
      cMat.uniforms.uGlow.value = (0.12 + 0.95 * f) * ease
      look.bloom = 1.05 + 0.55 * f; look.pulseBright = 1.0 + 1.0 * f; look.rimBoost = 1.2 + 0.9 * f; look.filamentOpacity = 1.2 + 0.4 * f
    }
    apply(0, 0)


    return {
      update(dt, simTime) {
        age += dt
        apply(simTime, dt === 0 ? 1 : Math.min(1, age / 0.4))
      },
      dispose() {},
    }
  },
}
