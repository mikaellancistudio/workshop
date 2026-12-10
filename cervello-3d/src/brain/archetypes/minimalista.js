// Il Minimalista: il cervello diventa una struttura geometrica essenziale, quasi uno scheletro di triangoli.
// Mesh poligonale propria (molto semplificata dal modello originale), spigoli sottili che si accendono sul contorno,
// pochissimi punti luminosi sui vertici e qualche faccia appena accesa. Scelta estetica, non un danno.
// Tutto è funzione di simTime; nessun oggetto viene creato per frame.
import * as THREE from 'three'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'
import { depthFadeGLSL, fadeGLSL } from '../common.js'

const KEEP = 0.0062       // quota di vertici che restano (più basso = meno triangoli)
const SMOOTH = 12         // passate di levigatura prima di semplificare
const DOTS = 22            // punti luminosi sui vertici
const FACES = 0.04         // quota di facce appena accese

const lineVert = /* glsl */ `
attribute vec3 aNrm; attribute float aRand;
uniform float uOpacity; uniform vec3 uColB; uniform vec3 uColA;
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position * 3.0 + aRand));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  vec3 n = normalize(normalMatrix * aNrm);
  float d = dot(n, normalize(-mv.xyz));
  float front = smoothstep(-0.15, 0.55, d);          // lato rivolto verso di noi
  float rim = pow(1.0 - abs(d), 3.0);                 // contorno
  float a = uOpacity * (0.1 + 0.7 * front + 0.9 * rim);
  vec3 c = mix(mix(uColA, uColB, 0.85), vec3(0.85, 0.92, 1.0), 0.2 + 0.3 * rim);
  vC = vec4(c, a * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`
const lineFrag = /* glsl */ `
varying vec4 vC;
void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

// facce: un velo appena percettibile, che respira piano su poche facce
const faceVert = /* glsl */ `
attribute vec3 aNrm; attribute float aRand;
uniform float uOpacity; uniform float uTime; uniform vec3 uColB; uniform vec3 uColA;
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position * 3.0 + aRand));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * aNrm);
  float front = smoothstep(0.1, 0.7, dot(n, normalize(-mv.xyz)));
  float br = 0.5 + 0.5 * sin(uTime * 0.5 + aRand * 40.0);
  vC = vec4(mix(uColA, uColB, 0.8) * 0.8, uOpacity * front * (0.35 + 0.65 * br) * depthFade(mv) * fm * uDim);
  gl_Position = projectionMatrix * mv;
}`

// Levigatura (Taubin: leviga senza rimpicciolire): toglie le pieghe della corteccia e lascia una forma pulita
function smooth(geo, iters) {
  const P = geo.attributes.position, I = geo.index.array, n = P.count
  // adiacenze in forma compatta (spigoli duplicati ammessi: pesano come un'ulteriore media, va bene)
  const cnt = new Uint32Array(n + 1)
  for (let f = 0; f < I.length; f += 3) for (let e = 0; e < 3; e++) cnt[I[f + e] + 1] += 2
  for (let i = 0; i < n; i++) cnt[i + 1] += cnt[i]
  const fill = cnt.slice(0, n), adj = new Uint32Array(cnt[n])
  for (let f = 0; f < I.length; f += 3) for (let e = 0; e < 3; e++) { const a = I[f + e], b = I[f + (e + 1) % 3]; adj[fill[a]++] = b; adj[fill[b]++] = a }
  const a = P.array, b = new Float32Array(a.length)
  const pass = (src, dst, k) => {
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0; const s = cnt[i], e = cnt[i + 1], m = (e - s) || 1
      for (let q = s; q < e; q++) { const j = adj[q] * 3; x += src[j]; y += src[j + 1]; z += src[j + 2] }
      dst[i * 3] = src[i * 3] + k * (x / m - src[i * 3]); dst[i * 3 + 1] = src[i * 3 + 1] + k * (y / m - src[i * 3 + 1]); dst[i * 3 + 2] = src[i * 3 + 2] + k * (z / m - src[i * 3 + 2])
    }
  }
  for (let it = 0; it < iters; it++) { pass(a, b, 0.5); pass(b, a, -0.53) }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

// Costruisce i dati della mesh una volta sola (è la parte lenta): le attivazioni successive li riusano
let cached = null
async function compute(brain, kit) {
  const simp = new SimplifyModifier()
  const rnd = kit.rng(21)
  const lp = [], ln = [], lr = []     // spigoli
  const fp = [], fn = [], fr = []     // facce accese
  const verts = []                    // vertici unici
  for (const p of brain.parts) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', p.geo.attributes.position.clone())
    g.setIndex(p.geo.index.clone())
    smooth(g, SMOOTH)
    const n = g.attributes.position.count
    const out = await simp.modify(g, Math.round(n * (1 - KEEP)))
    out.computeVertexNormals()
    const P = out.attributes.position, N = out.attributes.normal, I = out.index
    for (let i = 0; i < P.count; i++) verts.push(P.getX(i), P.getY(i), P.getZ(i))
    const seen = new Set()
    for (let f = 0; f < I.count; f += 3) {
      const t = [I.getX(f), I.getX(f + 1), I.getX(f + 2)]
      for (let e = 0; e < 3; e++) {
        const a = t[e], b = t[(e + 1) % 3]
        const key = a < b ? a * 1e6 + b : b * 1e6 + a
        if (seen.has(key)) continue
        seen.add(key)
        const r = rnd()
        for (const v of [a, b]) { lp.push(P.getX(v), P.getY(v), P.getZ(v)); ln.push(N.getX(v), N.getY(v), N.getZ(v)); lr.push(r) }
      }
      if (rnd() < FACES) {
        const r = rnd()
        for (const v of t) { fp.push(P.getX(v), P.getY(v), P.getZ(v)); fn.push(N.getX(v), N.getY(v), N.getZ(v)); fr.push(r) }
      }
    }
    out.dispose(); g.dispose()
    await tick()
  }
  return { lp, ln, lr, fp, fn, fr, verts }
}

export default {
  id: 'minimalista',
  label: "Il Minimalista",
  create(ctx) {
    const { look, kit, shared, brain } = ctx
    let dead = false
    let ramp = 0
    const mats = []   // { u: uniform di opacità, base }

    // Tavolozza calma, quasi monocromatica verso il blu; il resto molto ridotto.
    // Si applica solo a mesh pronta: prima il cervello resta com'è e poi sfuma nel look (niente fase "spenta")
    function applyLook() {
      look.wireframe = 0
      look.surfaceOpacity = 0.22
      look.filamentAmount = 0.1
      look.filamentOpacity = 0.35
      look.dendrites = 0
      look.neuronGlow = 0.1
      look.pulseDensity = 0.15
      look.pulseBright = 0.7
      look.burstRate = 0.3
      look.bloom = 0.8
      look.rimBoost = 0.45
      look.hueShift = -0.03
    }

    let dotMat = null

    async function build() {
      const { lp, ln, lr, fp, fn, fr, verts } = await (cached ||= compute(brain, kit))
      if (dead) return
      applyLook()
      const rnd = kit.rng(22)
      const mk = (pos, nrm, rand) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        g.setAttribute('aNrm', new THREE.Float32BufferAttribute(nrm, 3))
        g.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 1))
        return g
      }
      const base = { uTime: shared.uTime, uFade: shared.uFade, uDim: shared.uDim, uColA: shared.uColA, uColB: shared.uColB }
      const lm = new THREE.ShaderMaterial({ uniforms: { ...base, uOpacity: { value: 0 } }, vertexShader: lineVert, fragmentShader: lineFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
      const fm = new THREE.ShaderMaterial({ uniforms: { ...base, uOpacity: { value: 0 } }, vertexShader: faceVert, fragmentShader: lineFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
      mats.push({ u: lm.uniforms.uOpacity, base: 0.62 }, { u: fm.uniforms.uOpacity, base: 0.08 })
      const lines = new THREE.LineSegments(mk(lp, ln, lr), lm); lines.frustumCulled = false
      const faces = new THREE.Mesh(mk(fp, fn, fr), fm); faces.frustumCulled = false
      ctx.add(faces); ctx.add(lines)

      // pochi punti luminosi: vertici ben distanziati (farthest point, deterministico)
      const nv = verts.length / 3
      const chosen = [Math.floor(rnd() * nv)]
      const d = new Float32Array(nv).fill(1e9)
      while (chosen.length < DOTS) {
        const c = chosen[chosen.length - 1]
        let best = 0, bd = -1
        for (let i = 0; i < nv; i++) {
          const dx = verts[i * 3] - verts[c * 3], dy = verts[i * 3 + 1] - verts[c * 3 + 1], dz = verts[i * 3 + 2] - verts[c * 3 + 2]
          const dd = dx * dx + dy * dy + dz * dz
          if (dd < d[i]) d[i] = dd
          if (d[i] > bd) { bd = d[i]; best = i }
        }
        chosen.push(best)
      }
      const pp = new Float32Array(DOTS * 3), sz = new Float32Array(DOTS)
      chosen.forEach((i, k) => { pp.set([verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]], k * 3); sz[k] = 0.014 + rnd() * 0.01 })
      dotMat = kit.glowPointsMaterial(shared, { glow: 0, twinkle: false })
      ctx.add(kit.glowPoints(shared, pp, { size: sz, material: dotMat, mix: 0.0, seed: 5 }))
    }

    // `ready`: si risolve quando la mesh è in scena (anche in caso di errore, per non bloccare l'esportazione)
    const ready = build().catch((e) => console.error('Minimalista: errore nella mesh', e))

    const api = {
      ready,
      update(dt, simTime) {
        ramp = dt === 0 ? 1 : Math.min(1, ramp + dt / 0.6)
        for (const m of mats) m.u.value = m.base * ramp
        // respiro lentissimo dei punti
        if (dotMat) dotMat.uniforms.uGlow.value = ramp * (1.05 + 0.15 * Math.sin(simTime * 0.7))
      },
      dispose() { dead = true },
    }
    return api
  },
}
