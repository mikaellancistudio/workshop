// Il Multitasking: parallelismo ordinato. Anelli orbitali inclinati (due corsie ciascuno, un colore per anello),
// moduli a chip che girano a velocità diverse, flussi di luce sulle corsie, "core" di calcolo sulla superficie
// collegati agli anelli, con un battito comune e fasi indipendenti. Tutto è funzione pura di simTime.
import * as THREE from 'three'
import { depthFadeGLSL, fadeGLSL } from '../common.js'

const TAU = Math.PI * 2
const COLORS = ['#8a5cff', '#3f7dff', '#ff9a2a', '#2fe6d6']   // una tinta per corsia: viola, blu, arancio, ciano

// ---------- materiali (linee e punti con colore proprio, stessa estetica del kit) ----------
const lVert = /* glsl */ `
attribute float aAng; attribute float aSgn; attribute float aInt; attribute float aCore;
uniform float uT; uniform float uOp; uniform float uEase; uniform float uTick; uniform float uSpeed; uniform float uPh;
uniform float uBands; uniform vec3 uCol; uniform float uCoreI[8];
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float band = pow(0.5 + 0.5 * cos(6.2832 * (aAng * uBands - aSgn * (uT * uSpeed + uPh))), 7.0) * abs(aSgn);
  float ci = aCore >= 0.0 ? uCoreI[int(aCore + 0.5)] : 1.0;
  float I = aInt * (0.55 + 2.2 * band + 0.6 * uTick) * ci;
  vC = vec4(uCol * 1.1 + vec3(1.0, 0.95, 0.9) * band * 0.25, uOp * uEase * I * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`
const lFrag = /* glsl */ `
varying vec4 vC;
void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

function lineMat(shared, col, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFade: shared.uFade, uDim: shared.uDim, uT: { value: 0 }, uOp: { value: o.op ?? 0.7 }, uEase: { value: 0 }, uTick: { value: 0 },
      uSpeed: { value: o.speed ?? 0.2 }, uPh: { value: o.ph ?? 0 }, uBands: { value: o.bands ?? 2 }, uCol: { value: new THREE.Color(col) },
      uCoreI: { value: new Float32Array(8).fill(1) },
    },
    vertexShader: lVert, fragmentShader: lFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

const pVert = /* glsl */ `
attribute float aSize; attribute float aInt;
uniform float uScale; uniform float uGlow; uniform float uEase; uniform float uTick;
varying float vI;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  gl_PointSize = max(aSize * uScale / -mv.z, 0.0);
  vI = aInt * uGlow * uEase * (1.0 + 0.5 * uTick) * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  gl_Position = projectionMatrix * mv;
}`
const pFrag = /* glsl */ `
uniform vec3 uCol; varying float vI;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 6.0), halo = exp(-r * 2.5) * 0.4;
  gl_FragColor = vec4(uCol * (halo + core) + vec3(1.0, 0.95, 0.85) * core * core * 0.8, vI);
}`
function pointMat(shared, col, glow = 1) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFade: shared.uFade, uDim: shared.uDim, uScale: shared.uScale, uGlow: { value: glow }, uEase: { value: 0 }, uTick: { value: 0 },
      uCol: { value: new THREE.Color(col) },
    },
    vertexShader: pVert, fragmentShader: pFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

// ---------- costruttori di geometria (liste di segmenti) ----------
// cursore di scrittura per le linee: segmenti con attributi
function LineBuf() {
  const pos = [], ang = [], sgn = [], int = [], core = []
  return {
    seg(a, b, ua = 0, ub = 0, s = 0, i = 1, c = -1) {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2]); ang.push(ua, ub); sgn.push(s, s); int.push(i, i); core.push(c, c)
    },
    build() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('aAng', new THREE.BufferAttribute(new Float32Array(ang), 1))
      g.setAttribute('aSgn', new THREE.BufferAttribute(new Float32Array(sgn), 1))
      g.setAttribute('aInt', new THREE.BufferAttribute(new Float32Array(int), 1))
      g.setAttribute('aCore', new THREE.BufferAttribute(new Float32Array(core), 1))
      return g
    },
  }
}
const mkLines = (g, m) => { const l = new THREE.LineSegments(g, m); l.frustumCulled = false; return l }

// cerchio sul piano XZ: n segmenti, con corsia a raggio r e quota y
function circle(buf, r, n, sgn, int, y = 0) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU
    buf.seg([Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r], i / n, (i + 1) / n, sgn, int)
  }
}

// chip: rettangolo smussato con piedini e barra di carico. Piano: tangente (x) e asse dell'anello (y), rivolto verso l'esterno
function chip(buf, cx, cz, w, h, load, sgn) {
  const ang = Math.atan2(cz, cx)
  const T = [-Math.sin(ang), 0, Math.cos(ang)]
  const P = (x, y) => [cx + T[0] * x, y, cz + T[2] * x]
  const c = h * 0.28, hw = w / 2, hh = h / 2
  const o = [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]]
  for (let i = 0; i < 8; i++) { const a = o[i], b = o[(i + 1) % 8]; buf.seg(P(a[0], a[1]), P(b[0], b[1]), ang / TAU, ang / TAU, sgn, 1.1) }
  // piedini su due lati
  for (let k = -1; k <= 1; k++) {
    const x = k * w * 0.28
    buf.seg(P(x, hh), P(x, hh + h * 0.28), 0, 0, 0, 0.7)
    buf.seg(P(x, -hh), P(x, -hh - h * 0.28), 0, 0, 0, 0.7)
  }
  // barra di carico
  buf.seg(P(-hw * 0.62, 0), P(-hw * 0.62 + hw * 1.24 * load, 0), 0, 0, 0, 1.5)
}

// Gioco di cifre: un valore deterministico per ogni indice
const h1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

export default {
  id: 'multitasking',
  label: 'Il Multitasking',
  create(ctx) {
    const { look, shared, THREE: T, kit, add, onDispose } = ctx
    // tavolozza: il cervello resta com'è, la superficie si scurisce appena per far leggere la struttura
    look.surfaceOpacity = 0.85; look.filamentOpacity = 1.25; look.pulseDensity = 2.2; look.pulseSpeed = 1.2
    look.burstRate = 1.6; look.bloom = 1.15; look.neuronGlow = 1.1

    const R = ctx.brainRadius
    const mats = []            // tutti i materiali: per aggiornare uT, ease e battito
    const pmats = []
    const track = (m) => { mats.push(m); return m }

    // anelli: raggio, inclinazione (x, z), velocità dei chip, colore
    const RINGS = [
      { r: 1.08, nx: 0.35, ny: 0.85, nz: 0.4, w: 0.5, col: COLORS[0], n: 5 },
      { r: 1.2, nx: -0.45, ny: 0.55, nz: 0.7, w: -0.34, col: COLORS[1], n: 6 },
      { r: 1.33, nx: 0.85, ny: 0.25, nz: 0.45, w: 0.24, col: COLORS[2], n: 7 },
      { r: 1.46, nx: -0.6, ny: 0.7, nz: -0.25, w: -0.17, col: COLORS[3], n: 8 },
    ]
    const ringGroups = []
    const spinners = []
    RINGS.forEach((rg, ri) => {
      const g = new T.Group()
      g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(rg.nx, rg.ny, rg.nz).normalize())
      add(g)
      ringGroups.push(g)
      const r = rg.r * (R / 0.95)

      // due corsie parallele: flussi che scorrono in versi opposti, con tacche sull'esterna
      const bl = LineBuf()
      circle(bl, r, 120, 1, 1.0, 0.012)
      circle(bl, r - 0.045, 120, -1, 0.85, -0.012)
      const mL = track(lineMat(shared, rg.col, { op: 1.3, speed: 0.09 + ri * 0.035, ph: ri * 0.31, bands: 2 + (ri % 2) }))
      g.add(mkLines(bl.build(), mL))
      // tacche (ogni 6 gradi corta, ogni 30 lunga)
      const bt = LineBuf()
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU, long = i % 5 === 0
        const L = long ? 0.07 : 0.032
        bt.seg([Math.cos(a) * (r + 0.02), 0, Math.sin(a) * (r + 0.02)], [Math.cos(a) * (r + 0.02 + L), 0, Math.sin(a) * (r + 0.02 + L)], 0, 0, 0, long ? 0.9 : 0.5)
      }
      const mT = track(lineMat(shared, rg.col, { op: 0.9 }))
      g.add(mkLines(bt.build(), mT))

      // chip in orbita (gruppo rotante, velocità propria)
      const sp = new T.Group(); g.add(sp)
      const bc = LineBuf()
      for (let k = 0; k < rg.n; k++) {
        const a = (k / rg.n) * TAU + h1(ri * 9 + k) * 0.3
        const w = 0.13 + h1(ri * 31 + k) * 0.07, h = 0.075 + h1(ri * 17 + k) * 0.04
        chip(bc, Math.cos(a) * (r - 0.022), Math.sin(a) * (r - 0.022), w, h, 0.25 + h1(ri * 5 + k) * 0.7, 0)
      }
      const mC = track(lineMat(shared, rg.col, { op: 1.5 }))
      sp.add(mkLines(bc.build(), mC))
      // "pacchetti" di dati: punti con scia, in orbita inversa (gruppo rotante)
      const sp2 = new T.Group(); g.add(sp2)
      const pp = [], ps = [], pi = []
      for (let k = 0; k < 3; k++) {
        const a0 = (k / 3) * TAU + ri
        for (let j = 0; j < 7; j++) {
          const a = a0 - j * 0.045
          pp.push(Math.cos(a) * (r - 0.022), 0, Math.sin(a) * (r - 0.022)); ps.push(j === 0 ? 0.06 : 0.03 * (1 - j / 8)); pi.push(j === 0 ? 1.6 : 1 - j / 8)
        }
      }
      const pg = new T.BufferGeometry()
      pg.setAttribute('position', new T.BufferAttribute(new Float32Array(pp), 3))
      pg.setAttribute('aSize', new T.BufferAttribute(new Float32Array(ps), 1))
      pg.setAttribute('aInt', new T.BufferAttribute(new Float32Array(pi), 1))
      const pm = pointMat(shared, rg.col, 0.9); pmats.push(pm)
      const pts = new T.Points(pg, pm); pts.frustumCulled = false
      sp2.add(pts)
      spinners.push({ sp, sp2, w: rg.w, ph: ri * 1.7, ph2: ri * 2.3 })
    })

    // core di calcolo sulla superficie: 6 punti ben distanziati
    const srnd = kit.rng(91)
    const tmp = {}
    const cand = []
    for (let i = 0; i < 400; i++) { ctx.sampleSurface(srnd, tmp); if (Math.abs(tmp.x) > 0.12 && tmp.part !== undefined) cand.push({ p: new T.Vector3(tmp.x, tmp.y, tmp.z), n: new T.Vector3(tmp.nx, tmp.ny, tmp.nz).normalize() }) }
    const cores = []
    const NC = 6
    // quota: i primi core scelti dal lato visibile (x>0 come la camera di esportazione), poi il resto
    for (let k = 0; k < NC; k++) {
      let best = null, bd = -1
      for (const c of cand) {
        if (k < 4 && c.p.x < 0.1) continue
        let d = 9; for (const o of cores) d = Math.min(d, c.p.distanceTo(o.p))
        if (cores.length === 0) d = c.p.y + 5
        if (d > bd) { bd = d; best = c }
      }
      cores.push(best)
    }
    const coreMat = track(lineMat(shared, '#ffb347', { op: 1.7 }))
    const coreMatB = track(lineMat(shared, '#7fa0ff', { op: 1.5 }))
    const cG = new T.Group(); add(cG)
    const coreRings = []
    const corePm = []
    const coreI = new Float32Array(8)
    cores.forEach((c, i) => {
      const g = new T.Group()
      g.position.copy(c.p).addScaledVector(c.n, 0.012)
      g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), c.n)
      cG.add(g)
      const ringsHere = []
      ;[0.07, 0.12, 0.175].forEach((rr, j) => {
        const b = LineBuf()
        // archi con interruzioni
        const nseg = 28, gap = 4 + j
        for (let s = 0; s < nseg; s++) {
          if ((s + i * 3 + j * 5) % gap === 0) continue
          const a0 = (s / nseg) * TAU, a1 = ((s + 1) / nseg) * TAU
          b.seg([Math.cos(a0) * rr, Math.sin(a0) * rr, 0], [Math.cos(a1) * rr, Math.sin(a1) * rr, 0], s / nseg, (s + 1) / nseg, 0, 3.2 - j * 0.4, i)
        }
        const m = j === 1 ? coreMatB : coreMat
        const lines = mkLines(b.build(), m); g.add(lines); ringsHere.push({ obj: lines, dir: j % 2 ? -1 : 1, w: 0.9 + j * 0.45 })
      })
      coreRings.push(ringsHere)
      // punto centrale
      const pg = new T.BufferGeometry()
      pg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0.004]), 3))
      pg.setAttribute('aSize', new T.BufferAttribute(new Float32Array([0.085]), 1))
      pg.setAttribute('aInt', new T.BufferAttribute(new Float32Array([1.4]), 1))
      const pm = pointMat(shared, '#ffb347', 1); pmats.push(pm); corePm.push(pm)
      const p = new T.Points(pg, pm); p.frustumCulled = false; g.add(p)
    })
    // collegamenti core -> anello più vicino (curva leggera, un lampo che scorre)
    const bl = LineBuf()
    const linkMat = track(lineMat(shared, '#9fb4ff', { op: 1.6, speed: 0.45, ph: 0.2, bands: 1 }))
    const q = new T.Quaternion(), v = new T.Vector3(), w = new T.Vector3(), cc = new T.Vector3(), mid = new T.Vector3()
    cores.forEach((c, i) => {
      // anelli di destinazione a rotazione: il core i si lega all'anello (i % 4) nel punto più vicino
      const ri = i % 4, rg = RINGS[ri], r = rg.r * (R / 0.95) - 0.022
      q.copy(ringGroups[ri].quaternion)
      let bd = 1e9, ba = 0
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * TAU
        v.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(q)
        const d = v.distanceTo(c.p); if (d < bd) { bd = d; ba = a }
      }
      v.set(Math.cos(ba) * r, 0, Math.sin(ba) * r).applyQuaternion(q)
      cc.copy(c.p).addScaledVector(c.n, 0.1)
      const N = 14
      let prev = null
      for (let s = 0; s <= N; s++) {
        const t = s / N
        // curva quadratica con piega verso l'esterno
        mid.copy(cc).lerp(v, 0.5).addScaledVector(c.n, 0.09)
        w.copy(c.p).multiplyScalar((1 - t) * (1 - t)).addScaledVector(mid, 2 * (1 - t) * t).addScaledVector(v, t * t)
        const cur = w.clone()
        if (prev) bl.seg([prev.x, prev.y, prev.z], [cur.x, cur.y, cur.z], (s - 1) / N, s / N, 1, 1.6)
        prev = cur
      }
    })
    const links = mkLines(bl.build(), linkMat)
    add(links)

    // stato
    let age = 0
    const hasPulse = (t, f, ph) => { const x = ((t * f + ph) % 1 + 1) % 1; return Math.exp(-x * 5) }
    function apply(t, ease) {
      // battito comune: tick netto ogni 2.4 s
      const bt = (((t / 2.4) % 1) + 1) % 1
      const tick = Math.exp(-bt * 9)
      for (const m of mats) { m.uniforms.uT.value = t; m.uniforms.uEase.value = ease; m.uniforms.uTick.value = tick }
      for (const m of pmats) { m.uniforms.uEase.value = ease; m.uniforms.uTick.value = tick }
      // ritmi indipendenti dei core
      const f = [0.31, 0.43, 0.27, 0.37, 0.5, 0.23]
      for (let i = 0; i < NC; i++) {
        const base = 0.5 + 0.8 * hasPulse(t, f[i], i * 0.37)
        coreI[i] = base + 0.35 * tick
      }
      coreMat.uniforms.uCoreI.value.set(coreI); coreMatB.uniforms.uCoreI.value.set(coreI)
      for (let i = 0; i < NC; i++) corePm[i].uniforms.uGlow.value = 0.5 + coreI[i] * 0.9
      for (const s of spinners) { s.sp.rotation.y = s.w * t + s.ph; s.sp2.rotation.y = -s.w * 1.9 * t + s.ph2 }
      for (const rs of coreRings) for (const o of rs) o.obj.rotation.z = o.dir * o.w * t
      look.bloom = 1.15 + 0.12 * tick; look.pulseBright = 1 + 0.2 * tick
    }
    apply(0, 0)

    return {
      update(dt, simTime) {
        age += dt
        apply(simTime, dt === 0 ? 1 : Math.min(1, age / 0.4))
      },
      dispose() {},   // tutto ciò che è in add() viene ripulito dal gestore
    }
  },
}
