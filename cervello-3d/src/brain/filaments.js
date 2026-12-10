// Filamenti: curve di livello del campo delle pieghe (seguono i solchi) + fasci interni
import * as THREE from 'three'
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js'
import { depthFadeGLSL, fadeGLSL } from './common.js'

const P = new ImprovedNoise()

// Curve di livello su una mesh triangolare (marching triangles), poi concatenate in polilinee
export function contourPolylines(geo, field, step, minPts = 4) {
  const pos = geo.attributes.position.array
  const idx = geo.index.array
  const nV = geo.attributes.position.count
  const map = new Map()
  const pts = []
  const segs = []
  const pt = (a, b, L, lv) => {
    const lo = a < b ? a : b, hi = a < b ? b : a
    const key = (lo * nV + hi) * 8192 + lv
    let id = map.get(key)
    if (id === undefined) {
      const t = (L - field[lo]) / (field[hi] - field[lo])
      id = pts.length / 3
      pts.push(
        pos[lo * 3] + (pos[hi * 3] - pos[lo * 3]) * t,
        pos[lo * 3 + 1] + (pos[hi * 3 + 1] - pos[lo * 3 + 1]) * t,
        pos[lo * 3 + 2] + (pos[hi * 3 + 2] - pos[lo * 3 + 2]) * t,
      )
      map.set(key, id)
    }
    return id
  }
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2]
    const fa = field[a], fb = field[b], fc = field[c]
    const k0 = Math.ceil(Math.min(fa, fb, fc) / step), k1 = Math.floor(Math.max(fa, fb, fc) / step)
    for (let k = k0; k <= k1; k++) {
      const L = k * step + 1e-6
      const sa = fa > L, sb = fb > L, sc = fc > L
      if (sa === sb && sb === sc) continue
      const lv = k + 4096
      let e0 = -1, e1 = -1
      if (sa !== sb) e0 = pt(a, b, L, lv)
      if (sb !== sc) { const e = pt(b, c, L, lv); if (e0 < 0) e0 = e; else e1 = e }
      if (sc !== sa) { const e = pt(c, a, L, lv); if (e0 < 0) e0 = e; else e1 = e }
      if (e0 >= 0 && e1 >= 0) segs.push(e0, e1)
    }
  }
  const nP = pts.length / 3
  const nb0 = new Int32Array(nP).fill(-1), nb1 = new Int32Array(nP).fill(-1)
  const link = (u, v) => { if (nb0[u] < 0) nb0[u] = v; else if (nb1[u] < 0) nb1[u] = v }
  for (let i = 0; i < segs.length; i += 2) { link(segs[i], segs[i + 1]); link(segs[i + 1], segs[i]) }
  const visited = new Uint8Array(nP)
  const out = []
  const walk = (start) => {
    const ids = []
    let prev = -1, cur = start
    while (cur !== -1 && !visited[cur]) {
      visited[cur] = 1; ids.push(cur)
      let nx = nb0[cur]
      if (nx === prev || nx === -1) nx = nb1[cur]
      prev = cur; cur = nx
    }
    if (ids.length >= minPts) {
      const a = new Float32Array(ids.length * 3)
      for (let i = 0; i < ids.length; i++) { a[i * 3] = pts[ids[i] * 3]; a[i * 3 + 1] = pts[ids[i] * 3 + 1]; a[i * 3 + 2] = pts[ids[i] * 3 + 2] }
      out.push(a)
    }
  }
  for (let i = 0; i < nP; i++) if (nb1[i] < 0 && !visited[i]) walk(i) // prima gli estremi
  for (let i = 0; i < nP; i++) if (!visited[i]) walk(i)              // poi gli anelli chiusi
  return out
}

export function polylineLength(a) {
  let L = 0
  for (let i = 3; i < a.length; i += 3) L += Math.hypot(a[i] - a[i - 3], a[i + 1] - a[i - 2], a[i + 2] - a[i - 1])
  return L
}

// Leviga la polilinea (media dei vicini) per togliere gli spigoli dei triangoli
export function smoothPolyline(a, iters = 2) {
  const n = a.length / 3
  for (let it = 0; it < iters; it++)
    for (let i = 1; i < n - 1; i++)
      for (let k = 0; k < 3; k++)
        a[i * 3 + k] = 0.25 * a[(i - 1) * 3 + k] + 0.5 * a[i * 3 + k] + 0.25 * a[(i + 1) * 3 + k]
  return a
}

// Ricampiona a M punti equidistanti (da startLen a endLen di lunghezza d'arco)
export function resample(a, M, startLen = 0, endLen = Infinity) {
  const n = a.length / 3
  const cum = new Float32Array(n)
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(a[i * 3] - a[i * 3 - 3], a[i * 3 + 1] - a[i * 3 - 2], a[i * 3 + 2] - a[i * 3 - 1])
  const s0 = startLen, s1 = Math.min(endLen, cum[n - 1])
  const out = new Float32Array(M * 3)
  let j = 0
  for (let m = 0; m < M; m++) {
    const s = s0 + ((s1 - s0) * m) / (M - 1)
    while (j < n - 2 && cum[j + 1] < s) j++
    const seg = cum[j + 1] - cum[j] || 1e-6
    const t = Math.min(1, Math.max(0, (s - cum[j]) / seg))
    for (let k = 0; k < 3; k++) out[m * 3 + k] = a[j * 3 + k] + (a[(j + 1) * 3 + k] - a[j * 3 + k]) * t
  }
  return { pts: out, len: s1 - s0 }
}

function curvePts(ctrl, n = 56) {
  const c = new THREE.CatmullRomCurve3(ctrl.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal')
  const pts = c.getPoints(n - 1)
  const out = new Float32Array(n * 3)
  pts.forEach((p, i) => { out[i * 3] = p.x; out[i * 3 + 1] = p.y; out[i * 3 + 2] = p.z })
  return out
}

// Fasci di sostanza bianca che attraversano l'interno, adattati ai confini reali del modello
export function buildTracts(rng, brain) {
  const { sampleSurface, landmarks } = brain
  const { hb, hemiCenter, stemAxis } = landmarks
  const tracts = []
  const J = (a) => (rng() - 0.5) * a
  const toward = (p, c, t) => [p.x + (c.x - p.x) * t, p.y + (c.y - p.y) * t, p.z + (c.z - p.z) * t]
  const zHalf = (hb.max.z - hb.min.z) / 2, zMid = (hb.max.z + hb.min.z) / 2
  const a = {}, b = {}
  // Corpo calloso: archi da un emisfero all'altro, passando sopra la linea mediana
  for (let i = 0; i < 110; i++) {
    let ok = false
    for (let t = 0; t < 60 && !ok; t++) { sampleSurface(rng, a, 0); ok = a.y > hb.min.y + 0.35 * (hb.max.y - hb.min.y) }
    // controparte sull'altro emisfero: la più vicina in altezza e posizione tra alcune prove
    let best = 1e9, bx = 0, by = 0, bz = 0
    for (let t = 0; t < 14; t++) {
      sampleSurface(rng, b, 1)
      const d = Math.abs(b.z - a.z) + Math.abs(b.y - a.y)
      if (d < best) { best = d; bx = b.x; by = b.y; bz = b.z }
    }
    const zc = ((a.z + bz) / 2 - zMid) / zHalf
    const yc = hb.min.y + (hb.max.y - hb.min.y) * (0.5 + 0.1 * (1 - zc * zc)) + J(0.05)
    const zm = (a.z + bz) / 2
    const A = toward(a, hemiCenter[0], 0.06), B = toward({ x: bx, y: by, z: bz }, hemiCenter[1], 0.06)
    tracts.push({ pts: curvePts([A, [A[0] * 0.45, (A[1] + yc) / 2 + 0.06, zm * 0.97 + J(0.04)], [J(0.02), yc + 0.08, zm * 0.95], [B[0] * 0.45, (B[1] + yc) / 2 + 0.06, zm * 0.97 + J(0.04)], B]), kind: 'callosum' })
  }
  // Fasci lunghi fronte-retro dentro ogni emisfero
  for (let i = 0; i < 70; i++) {
    const s = rng() < 0.5 ? 0 : 1
    let k = 0
    do { sampleSurface(rng, a, s); k++ } while (a.z < zMid + 0.35 * zHalf && k < 40)
    k = 0
    do { sampleSurface(rng, b, s); k++ } while ((b.z > zMid - 0.35 * zHalf || Math.abs(b.y - a.y) > 0.3) && k < 60)
    const c = hemiCenter[s]
    const A = toward(a, c, 0.06), B = toward(b, c, 0.06)
    const lerp = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]
    const m1 = lerp(1 / 3), m2 = lerp(2 / 3)
    const pull = (m) => [m[0] + (c.x - m[0]) * 0.5 + J(0.05), m[1] + (c.y - m[1]) * 0.35 + 0.12 + J(0.05), m[2]]
    tracts.push({ pts: curvePts([A, pull(m1), pull(m2), B]), kind: 'long' })
  }
  // Fasci verso il tronco encefalico: dalla parte alta della corteccia giù fino all'asse del tronco
  for (let i = 0; i < 40; i++) {
    const s = rng() < 0.5 ? 0 : 1
    let k = 0
    do { sampleSurface(rng, a, s); k++ } while (a.y < hb.min.y + 0.65 * (hb.max.y - hb.min.y) && k < 40)
    const c = hemiCenter[s]
    const A = toward(a, c, 0.05)
    const st = stemAxis
    tracts.push({ pts: curvePts([A, [(A[0] + c.x) / 2 * 0.6, c.y - 0.05 + J(0.1), c.z + J(0.25)], [st[0].x * 0.5 + (s ? 0.12 : -0.12) + J(0.06), st[0].y + 0.2 + J(0.05), st[0].z + J(0.06)], [st[0].x + J(0.06), st[0].y, st[0].z + J(0.04)], [st[1].x + J(0.05), st[1].y, st[1].z], [st[3].x + J(0.03), st[3].y, st[3].z]]), kind: 'stem' })
  }
  // Fibre ad arco tra circonvoluzioni vicine (restano dentro l'emisfero)
  for (let i = 0; i < 280; i++) {
    sampleSurface(rng, a)
    let ok = false
    for (let t = 0; t < 40 && !ok; t++) {
      sampleSurface(rng, b, a.part < 2 ? a.part : -1)
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      ok = d > 0.15 && d < 0.5
    }
    if (!ok) continue
    const c = a.part < 2 ? hemiCenter[a.part] : landmarks.cerebellum
    const mid = toward({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, c, 0.14)
    tracts.push({ pts: curvePts([[a.x, a.y, a.z], mid, [b.x, b.y, b.z]], 28), kind: 'arc' })
  }
  return tracts
}

const vert = /* glsl */ `
attribute float aRand; attribute float aMix; attribute float aAcc; attribute float aInt;
uniform float uTime; uniform float uOpacity; uniform float uAmount;
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc;
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position + aRand));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float vis = step(aRand, uAmount);
  float shimmer = 0.8 + 0.2 * sin(uTime * 0.9 + aRand * 80.0);
  vec3 c = mix(mix(uColA, uColB, aMix), uAcc, aAcc);
  vC = vec4(c * 1.15, vis * uOpacity * aInt * shimmer * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`
const frag = /* glsl */ `
varying vec4 vC;
void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

export function createLineMaterial(shared, opacity = 0.5) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFade: shared.uFade, uDim: shared.uDim, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc,
      uOpacity: { value: opacity }, uAmount: { value: 1 },
    },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

// items: [{pts, rand, mix, acc, int}] -> LineSegments
export function createFilamentLines(items, material) {
  let nSeg = 0
  for (const it of items) nSeg += it.pts.length / 3 - 1
  const pos = new Float32Array(nSeg * 6)
  const att = { aRand: new Float32Array(nSeg * 2), aMix: new Float32Array(nSeg * 2), aAcc: new Float32Array(nSeg * 2), aInt: new Float32Array(nSeg * 2) }
  let s = 0
  for (const it of items) {
    const n = it.pts.length / 3
    for (let i = 0; i < n - 1; i++) {
      pos.set(it.pts.subarray(i * 3, i * 3 + 6), s * 6)
      for (let v = 0; v < 2; v++) { att.aRand[s * 2 + v] = it.rand; att.aMix[s * 2 + v] = it.mix; att.aAcc[s * 2 + v] = it.acc; att.aInt[s * 2 + v] = it.int }
      s++
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  for (const k in att) g.setAttribute(k, new THREE.BufferAttribute(att[k], 1))
  const lines = new THREE.LineSegments(g, material)
  lines.frustumCulled = false
  return lines
}

// Assegna colore/intensità a una polilinea in base alla posizione (macchie arancioni)
export function styleFor(pts, rng, kind) {
  const x = pts[0], y = pts[1], z = pts[2]
  const patch = P.noise(x * 2.4 + 3, y * 2.4, z * 2.4)
  let acc = Math.min(1, Math.max(0, (patch - 0.18) / 0.25))
  if (kind !== 'cortex') acc = rng() < 0.1 ? 1 : 0
  return {
    rand: rng(),
    mix: 0.5 + 0.5 * P.noise(x * 1.1 + 9, y * 1.1, z * 1.1),
    acc,
    int: (kind === 'cortex' ? 0.5 : 0.7) + 0.5 * rng(),
  }
}
