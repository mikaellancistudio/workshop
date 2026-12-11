// Impulsi che corrono lungo i fili: scia calcolata nello shader (progresso lungo il percorso),
// testa luminosa come punto, e "raffiche" che si propagano ai percorsi vicini.
import * as THREE from 'three'
import { createPointMaterial } from './sprites.js'
import { depthFadeGLSL, fadeGLSL } from './common.js'

const GAP = 1.5          // pausa tra un impulso e il successivo (in lunghezze di percorso)
const BURST_SPEED = 2.4  // velocità delle raffiche (unità/secondo)
const MAX_Q = 256

const vert = /* glsl */ `
attribute float aU; attribute float aInv; attribute float aPhase; attribute float aRank;
attribute float aSpd; attribute float aAcc; attribute float aBurst;
uniform float uT; uniform float uNow; uniform float uDensity; uniform float uTrail; uniform float uBurstSpeed;
varying float vI; varying float vAcc; varying float vB;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position + aPhase));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float cyc = 1.0 + ${GAP.toFixed(1)};
  float h = fract(aPhase + uT * aSpd * aInv / cyc) * cyc;
  float tl = uTrail * aInv;
  float d = h - aU;
  float I = 0.0;
  if (d >= 0.0 && d < tl) I = pow(1.0 - d / tl, 2.0) * smoothstep(0.0, 0.18 * tl, d); // fronte morbido: i punti non si accendono di colpo
  I *= step(aRank, uDensity);
  float bI = 0.0; float flash = 0.0;
  float be = uNow - aBurst;
  if (aBurst >= 0.0 && be >= 0.0) {
    float bh = be * uBurstSpeed * aInv;
    float bd = bh - aU;
    float btl = tl * 1.8;
    if (bd >= 0.0 && bd < btl) bI = pow(1.0 - bd / btl, 1.5) * smoothstep(0.0, 0.18 * btl, bd);
    flash = exp(-be * 1.2) * 0.5 * smoothstep(0.0, 0.25, bd + 0.25); // lampo che sale piano
  }
  vB = clamp(bI + flash, 0.0, 1.0);
  vI = (I * 2.2 + bI * 3.0 + flash * 0.8) * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  vAcc = aAcc;
  gl_Position = projectionMatrix * mv;
}`
const frag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc; uniform float uBright;
varying float vI; varying float vAcc; varying float vB;
void main(){
  if (vI < 0.004) discard;
  vec3 base = mix(mix(uColA, uColB, 0.5), uAcc, max(vAcc, vB));
  vec3 col = base * 1.3 + vec3(1.0, 0.92, 0.8) * vI * 0.25;
  gl_FragColor = vec4(col, vI * uBright);
}`

// paths: [{pts: Float32Array(M*3), len, acc}]
export function createPulses(paths, M, shared, rng, params) {
  const N = paths.length
  const V = N * M
  const pos = new Float32Array(V * 3)
  const aU = new Float32Array(V), aInv = new Float32Array(V), aPhase = new Float32Array(V)
  const aRank = new Float32Array(V), aSpd = new Float32Array(V), aAcc = new Float32Array(V)
  const aBurst = new Float32Array(V).fill(-1)
  const index = new Uint32Array(N * (M - 1) * 2)
  const phase = new Float32Array(N), spd = new Float32Array(N), inv = new Float32Array(N), len = new Float32Array(N)
  const rank = new Float32Array(N), acc = new Float32Array(N)
  const burst = new Float64Array(N).fill(-1)
  let ii = 0
  for (let i = 0; i < N; i++) {
    const p = paths[i]
    phase[i] = rng(); spd[i] = 0.7 + 0.6 * rng(); len[i] = p.len; inv[i] = 1 / p.len
    rank[i] = rng(); acc[i] = p.acc
    pos.set(p.pts, i * M * 3)
    for (let j = 0; j < M; j++) {
      const v = i * M + j
      aU[v] = j / (M - 1); aInv[v] = inv[i]; aPhase[v] = phase[i]; aRank[v] = rank[i]; aSpd[v] = spd[i]; aAcc[v] = acc[i]
      if (j < M - 1) { index[ii++] = v; index[ii++] = v + 1 }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const names = { aU, aInv, aPhase, aRank, aSpd, aAcc }
  for (const k in names) g.setAttribute(k, new THREE.BufferAttribute(names[k], 1))
  const burstAttr = new THREE.BufferAttribute(aBurst, 1)
  burstAttr.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aBurst', burstAttr)
  g.setIndex(new THREE.BufferAttribute(index, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc, uFade: shared.uFade, uDim: shared.uDim,
      uT: { value: 0 }, uNow: { value: 0 }, uDensity: { value: params.pulseDensity }, uTrail: { value: params.pulseTrail },
      uBurstSpeed: { value: BURST_SPEED }, uBright: { value: 1.0 },
    },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const lines = new THREE.LineSegments(g, mat)
  lines.frustumCulled = false

  // Teste luminose (una normale + una di raffica per ogni percorso)
  const hPos = new Float32Array(N * 2 * 3), hSize = new Float32Array(N * 2), hAcc = new Float32Array(N * 2), hPh = new Float32Array(N * 2)
  const hg = new THREE.BufferGeometry()
  const hPosA = new THREE.BufferAttribute(hPos, 3).setUsage(THREE.DynamicDrawUsage)
  const hSizeA = new THREE.BufferAttribute(hSize, 1).setUsage(THREE.DynamicDrawUsage)
  const hAccA = new THREE.BufferAttribute(hAcc, 1).setUsage(THREE.DynamicDrawUsage)
  hg.setAttribute('position', hPosA); hg.setAttribute('aSize', hSizeA); hg.setAttribute('aMix', hAccA)
  hg.setAttribute('aPhase', new THREE.BufferAttribute(hPh, 1))
  const heads = new THREE.Points(hg, createPointMaterial(shared, false, 1.0))
  heads.frustumCulled = false

  // Percorsi vicini (punta di uno vicina all'inizio/fine di un altro) per propagare le raffiche
  const nbrs = []
  const ends = (i, e) => (e ? (i * M + M - 1) * 3 : i * M * 3)
  for (let i = 0; i < N; i++) {
    const cand = []
    const ex = ends(i, 1)
    for (let j = 0; j < N; j++) {
      if (j === i) continue
      let best = 1e9
      for (let e = 0; e < 2; e++) {
        const o = ends(j, e)
        best = Math.min(best, Math.hypot(pos[ex] - pos[o], pos[ex + 1] - pos[o + 1], pos[ex + 2] - pos[o + 2]))
      }
      if (best < 0.17) cand.push([best, j])
    }
    cand.sort((a, b) => a[0] - b[0])
    nbrs.push(cand.slice(0, 3).map((c) => c[1]))
  }

  const qP = new Int32Array(MAX_Q), qT = new Float64Array(MAX_Q), qD = new Uint8Array(MAX_Q)
  let qN = 0
  let clock = 0
  let burstTimer = 0.6
  // Moltiplicatori applicati sopra ai parametri del pannello (Supervelocità); a riposo valgono 1
  const mod = { speed: 1, burst: 1, trail: 1, bright: 1, density: 1 }

  let rnd = rng // generatore usato dalle raffiche (sostituibile per le immagini riproducibili)
  function fire(p, now, depth) {
    burst[p] = now
    for (let j = 0; j < M; j++) aBurst[p * M + j] = now
    burstAttr.addUpdateRange(p * M, M)
    burstAttr.needsUpdate = true
    if (depth >= 5) return
    for (const nb of nbrs[p]) {
      if (qN < MAX_Q && rnd() < 0.75 && now - burst[nb] > 1.5) {
        qP[qN] = nb; qT[qN] = now + (len[p] / BURST_SPEED) * 0.9; qD[qN] = depth + 1; qN++
      }
    }
  }

  function place(i, h, slot) {
    const f = h * (M - 1)
    let j = f | 0
    if (j > M - 2) j = M - 2
    const t = f - j
    const a = (i * M + j) * 3, b = a + 3
    hPos[slot * 3] = pos[a] + (pos[b] - pos[a]) * t
    hPos[slot * 3 + 1] = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * t
    hPos[slot * 3 + 2] = pos[a + 2] + (pos[b + 2] - pos[a + 2]) * t
  }

  const cyc = 1 + GAP
  function update(dt, now) {
    clock += dt * params.pulseSpeed * mod.speed
    mat.uniforms.uT.value = clock
    mat.uniforms.uNow.value = now
    mat.uniforms.uDensity.value = params.pulseDensity * mod.density
    mat.uniforms.uTrail.value = params.pulseTrail * mod.trail
    mat.uniforms.uBright.value = mod.bright
    heads.material.uniforms.uGlow.value = mod.bright
    // nuove raffiche (intervalli casuali)
    if (params.burstRate > 0) {
      burstTimer -= dt * mod.burst * params.burstRate // il timer conta "eventi": cosi' una scarica piu' frequente (burstRate che cambia) si sente subito
      if (burstTimer <= 0) {
        fire((rng() * N) | 0, now, 0)
        burstTimer = -Math.log(1 - rng() + 1e-9)
      }
    }
    for (let k = 0; k < qN;) {
      if (qT[k] <= now) {
        const p = qP[k], d = qD[k]
        qN--; qP[k] = qP[qN]; qT[k] = qT[qN]; qD[k] = qD[qN]
        fire(p, now, d)
      } else k++
    }
    const dens = params.pulseDensity * mod.density
    for (let i = 0; i < N; i++) {
      // testa normale (la dimensione parte da 0: nasce e si spegne piano, senza comparire di colpo)
      let size = 0
      if (rank[i] < dens) {
        const h = (((phase[i] + (clock * spd[i] * inv[i]) / cyc) % 1) + 1) % 1 * cyc
        if (h <= 1) { place(i, h, i); size = 0.02 * Math.pow(Math.sin(Math.PI * h), 0.8) }
      }
      hSize[i] = size; hAcc[i] = acc[i] * 0.6
      // testa di raffica
      const s2 = N + i
      let size2 = 0
      if (burst[i] >= 0) {
        const bh = (now - burst[i]) * BURST_SPEED * inv[i]
        if (bh >= 0 && bh <= 1) { place(i, bh, s2); size2 = 0.038 * Math.pow(Math.sin(Math.PI * bh), 0.8) }
      }
      hSize[s2] = size2; hAcc[s2] = 1
    }
    hPosA.needsUpdate = true; hSizeA.needsUpdate = true; hAccA.needsUpdate = true
  }

  // Istantanea riproducibile (per l'esportazione immagine): salva lo stato, imposta orologio e raffiche
  // in modo deterministico per un dato tempo, ridisegna; restore() rimette tutto com'era.
  function freezeAt(time, seedRng) {
    const saved = {
      clock, burstTimer, qN, qP: qP.slice(), qT: qT.slice(), qD: qD.slice(), burst: burst.slice(), aBurst: aBurst.slice(),
    }
    burst.fill(-1); aBurst.fill(-1); qN = 0
    burstAttr.addUpdateRange(0, V); burstAttr.needsUpdate = true   // l'intero attributo va ricaricato
    rnd = seedRng
    hPos.fill(1e6)   // teste non disegnate lontano: nessun puntino residuo che dipenda dalla storia
    clock = time * params.pulseSpeed
    const w0 = Math.max(0, params.burstRate) * 2.2 + 2
    for (let k = 0; k < Math.min(14, Math.round(w0)); k++) fire((seedRng() * N) | 0, time - 0.05 - k * 0.22, 0)
    const keep = burstTimer
    update(0, time)
    burstTimer = keep
    return function restore() {
      rnd = rng
      clock = saved.clock; burstTimer = saved.burstTimer; qN = saved.qN
      qP.set(saved.qP); qT.set(saved.qT); qD.set(saved.qD); burst.set(saved.burst); aBurst.set(saved.aBurst)
      burstAttr.addUpdateRange(0, V); burstAttr.needsUpdate = true
    }
  }

  return { lines, heads, update, mod, freezeAt, material: mat, headMat: heads.material, count: N }
}
