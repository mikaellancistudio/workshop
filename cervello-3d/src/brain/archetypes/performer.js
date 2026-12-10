// Il Performer: il cervello è il protagonista dello show. Solo luce: fasci di faretti che convergono e oscillano,
// una pedana di cerchi concentrici con onde sonore che partono a tempo, un equalizzatore circolare,
// scintille che salgono e il bagliore del cervello che pulsa sul ritmo (120 BPM).
// Tutto è funzione pura di simTime: a t = 14 s siamo esattamente su un battito forte (utile per l'immagine fissa).
const TAU = Math.PI * 2
const BPM_HZ = 2                  // 120 battiti al minuto = 2 battiti al secondo
const FLOOR = -0.95               // altezza della pedana (il cervello non si muove)
const NB = 72                     // barre dell'equalizzatore
const LED = 9                     // tacche interne per barra
const HMAX = 0.72

export default {
  id: 'performer',
  label: 'Il Performer',
  create(ctx) {
    const { THREE, kit, shared, look } = ctx
    const { Vector3, Group, Quaternion, Color } = THREE
    const R = ctx.rng(909)

    // ---- materiali con tavolozza propria e dissolvenza d'ingresso ----
    const mats = []
    const lineMat = (op, a, b, acc, dyn) => {
      const m = kit.glowLineMaterial(shared, { opacity: op, shimmer: 0.05 })
      m.uniforms.uColA = { value: new Color(a) }
      m.uniforms.uColB = { value: new Color(b) }
      m.uniforms.uAcc = { value: new Color(acc) }
      const rec = { m, op, dyn: dyn || null, key: 'uOpacity', k: 1 }
      mats.push(rec)
      return rec
    }
    const VIO = '#8a5cff', BLU = '#3f7dff', ORA = '#ff9a2a', MAG = '#ff3fa4'
    const mFloor = lineMat(1.1, VIO, BLU, ORA)
    const mFloorDim = lineMat(0.6, VIO, BLU, ORA)
    const mBars = lineMat(1.35, VIO, BLU, ORA)
    const mWarm = lineMat(0.6, MAG, ORA, ORA)
    const mCool = lineMat(0.42, VIO, BLU, MAG)
    const mKey = lineMat(0.5, '#b69bff', '#7fa6ff', '#ffc27a')
    const waves = [0, 1, 2, 3].map(() => lineMat(1.7, VIO, MAG, ORA))
    const mColumn = lineMat(0.2, VIO, BLU, ORA)
    const dustMat = (a, b) => {
      const m = kit.glowPointsMaterial(shared, { glow: 1.1, twinkle: true })
      m.uniforms.uColA = { value: new Color(a) }; m.uniforms.uColB = { value: new Color(b) }; m.uniforms.uAcc = { value: new Color(ORA) }
      mats.push({ m, op: 1.1, dyn: null, key: 'uGlow', k: 1 })
      return m
    }
    const dWarm = dustMat(MAG, ORA), dCool = dustMat(VIO, BLU)
    const spark = kit.glowPointsMaterial(shared, { glow: 1.3, twinkle: true })
    spark.uniforms.uColA = { value: new Color(VIO) }
    spark.uniforms.uColB = { value: new Color('#6f9bff') }
    spark.uniforms.uAcc = { value: new Color(ORA) }
    const sparkRec = { m: spark, op: 1.3, dyn: null, key: 'uGlow', k: 1 }
    mats.push(sparkRec)

    // ---- costruttore di linee ----
    class LB {
      constructor() { this.p = []; this.a = []; this.m = []; this.i = [] }
      seg(x1, y1, z1, x2, y2, z2, o = {}) {
        this.p.push(x1, y1, z1, x2, y2, z2)
        this.a.push(o.acc ?? 0, o.acc ?? 0)
        this.m.push(o.m1 ?? o.m ?? 0.4, o.m2 ?? o.m ?? 0.4)
        this.i.push(o.i1 ?? o.i ?? 1, o.i2 ?? o.i ?? 1)
      }
      circleXZ(r, n, y, o = {}) {
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU, b = ((k + 1) / n) * TAU
          this.seg(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r, o)
        }
      }
      build(mat, seed = 1) {
        return kit.glowLines(shared, new Float32Array(this.p), { material: mat.m, acc: this.a, mix: this.m, int: this.i, seed })
      }
    }
    const root = new Group()
    ctx.add(root)

    // ================= PEDANA =================
    const floor = new Group(); root.add(floor)
    {
      const b = new LB()
      for (const [r, i] of [[0.34, 0.7], [0.58, 0.55], [0.82, 0.8], [1.02, 0.5], [1.22, 1.0]]) b.circleXZ(r, 110, FLOOR, { m: 0.2 + r * 0.3, i })
      b.circleXZ(1.22, 110, FLOOR - 0.035, { m: 0.3, i: 0.45 })      // spessore della pedana
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * TAU, long = k % 5 === 0
        b.seg(Math.cos(a) * 1.22, FLOOR, Math.sin(a) * 1.22, Math.cos(a) * (1.22 + (long ? 0.075 : 0.035)), FLOOR, Math.sin(a) * (1.22 + (long ? 0.075 : 0.035)), { m: 0.5, i: long ? 1 : 0.6 })
      }
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU
        b.seg(Math.cos(a) * 0.34, FLOOR, Math.sin(a) * 0.34, Math.cos(a) * 1.0, FLOOR, Math.sin(a) * 1.0, { m1: 0.1, m2: 0.5, i1: 0.8, i2: 0.2 })
      }
      floor.add(b.build(mFloor, 3))
    }
    const dashRing = new Group(); root.add(dashRing)
    {
      const b = new LB()
      for (let k = 0; k < 24; k++) {
        const a0 = (k / 24) * TAU, n = 6
        for (let j = 0; j < n; j++) {
          const a = a0 + j * 0.02, c = a0 + (j + 1) * 0.02
          b.seg(Math.cos(a) * 0.92, FLOOR, Math.sin(a) * 0.92, Math.cos(c) * 0.92, FLOOR, Math.sin(c) * 0.92, { m: 0.8, acc: k % 8 === 0 ? 1 : 0 })
        }
      }
      dashRing.add(b.build(mFloorDim, 4))
    }
    // onde sonore sul piano della pedana: un anello per battito (ne servono 4 in volo)
    const waveObjs = waves.map((rec, i) => {
      const b = new LB(); b.circleXZ(1, 120, FLOOR, { m: 0.5, acc: 0 })
      const l = b.build(rec, 10 + i); root.add(l); return l
    })

    // ================= EQUALIZZATORE CIRCOLARE =================
    // per ogni barra: due montanti, cappello, tacca "peak hold" e LED interni
    const SEG_PER = 2 + 1 + 1 + LED
    const eqPos = new Float32Array(NB * SEG_PER * 6)
    const eqAcc = new Float32Array(NB * SEG_PER * 2), eqMix = new Float32Array(NB * SEG_PER * 2), eqInt = new Float32Array(NB * SEG_PER * 2)
    for (let i = 0; i < NB; i++) {
      for (let s = 0; s < SEG_PER; s++) {
        const o = (i * SEG_PER + s) * 2
        if (s < 2) { eqMix[o] = 0.0; eqMix[o + 1] = 1.0; eqInt[o] = 0.25; eqInt[o + 1] = 1 }
        else if (s === 2) { eqAcc[o] = eqAcc[o + 1] = 1; eqMix[o] = eqMix[o + 1] = 1; eqInt[o] = eqInt[o + 1] = 1.2 }       // cappello arancio
        else if (s === 3) { eqAcc[o] = eqAcc[o + 1] = 0.55; eqMix[o] = eqMix[o + 1] = 0.8; eqInt[o] = eqInt[o + 1] = 0.8 }  // peak hold
        else { eqMix[o] = eqMix[o + 1] = 0.5; eqInt[o] = eqInt[o + 1] = 0.5 }
      }
    }
    const eqGeo = new THREE.BufferGeometry()
    eqGeo.setAttribute('position', new THREE.BufferAttribute(eqPos, 3))
    const eqRand = new Float32Array(NB * SEG_PER * 2)
    for (let i = 0; i < eqRand.length; i += 2) eqRand[i] = eqRand[i + 1] = R()
    eqGeo.setAttribute('aRand', new THREE.BufferAttribute(eqRand, 1))
    eqGeo.setAttribute('aMix', new THREE.BufferAttribute(eqMix, 1))
    eqGeo.setAttribute('aAcc', new THREE.BufferAttribute(eqAcc, 1))
    eqGeo.setAttribute('aInt', new THREE.BufferAttribute(eqInt, 1))
    const eq = new THREE.LineSegments(eqGeo, mBars.m)
    eq.frustumCulled = false
    root.add(eq)
    const EQ_R = 1.1
    // segnale sintetico a 120 BPM: cassa sui bassi, charleston sugli alti, oscillazioni per banda
    const bandX = (i) => { const u = Math.abs(i - NB / 2) / (NB / 2); return u }    // 0 = bassi (davanti/dietro), 1 = alti
    function level(i, t) {
      const x = bandX(i)
      const pb = (t * BPM_HZ) % 1, pq = (t * BPM_HZ * 2 + 0.5) % 1
      const kick = Math.exp(-6 * (pb < 0 ? pb + 1 : pb)), hat = Math.exp(-11 * (pq < 0 ? pq + 1 : pq))
      const osc = 0.5 + 0.5 * Math.sin(t * (2.6 + 6.5 * x) + i * 1.93 + Math.sin(t * 0.7 + i) * 0.8)
      const h = 0.1 + 0.62 * kick * Math.pow(1 - x, 1.4) + 0.4 * hat * x + 0.28 * osc * (0.45 + 0.55 * (1 - 0.6 * x))
      return Math.min(1, Math.max(0.06, h))
    }
    function writeBars(t) {
      for (let i = 0; i < NB; i++) {
        const a = (i / NB) * TAU, ca = Math.cos(a), sa = Math.sin(a), tx = -sa * 0.014, tz = ca * 0.014
        const cx = ca * EQ_R, cz = sa * EQ_R
        const h = level(i, t) * HMAX
        let pk = h
        for (let k = 1; k < 6; k++) pk = Math.max(pk, level(i, t - k * 0.07) * HMAX - 0.03 * k)
        let o = i * SEG_PER * 6
        const put = (x1, y1, z1, x2, y2, z2) => { eqPos[o++] = x1; eqPos[o++] = y1; eqPos[o++] = z1; eqPos[o++] = x2; eqPos[o++] = y2; eqPos[o++] = z2 }
        const y0 = FLOOR, y1 = FLOOR + h
        put(cx - tx, y0, cz - tz, cx - tx, y1, cz - tz)
        put(cx + tx, y0, cz + tz, cx + tx, y1, cz + tz)
        put(cx - tx, y1, cz - tz, cx + tx, y1, cz + tz)
        put(cx - tx * 1.5, FLOOR + pk + 0.02, cz - tz * 1.5, cx + tx * 1.5, FLOOR + pk + 0.02, cz + tz * 1.5)
        for (let j = 0; j < LED; j++) {
          const yy = Math.min(y1, FLOOR + (j + 1) * 0.065)
          put(cx - tx, yy, cz - tz, cx + tx, yy, cz + tz)
        }
      }
      eqGeo.attributes.position.needsUpdate = true
    }

    // ================= FASCI DEI FARETTI =================
    // cono di linee: apice nell'origine locale, asse +z. int: forte all'apice, svanisce lontano.
    const GEN = 34
    function coneGeom(L, rEnd, mixA, mixB) {
      const b = new LB()
      for (let k = 0; k < GEN; k++) {
        const a = (k / GEN) * TAU
        b.seg(0, 0, 0, Math.cos(a) * rEnd, Math.sin(a) * rEnd, L, { m1: mixA, m2: mixB, i1: 0.9, i2: 0.05 })
      }
      for (const f of [0.35, 0.62, 0.9]) {
        const r = rEnd * f
        for (let k = 0; k < 40; k++) {
          const a = (k / 40) * TAU, c = ((k + 1) / 40) * TAU
          b.seg(Math.cos(a) * r, Math.sin(a) * r, L * f, Math.cos(c) * r, Math.sin(c) * r, L * f, { m: mixB, i: 0.5 * (1 - f) + 0.15 })
        }
      }
      return b
    }
    const target0 = new Vector3(0, 0.12, 0)
    const spots = []
    const spotDefs = [
      { ap: [0.0, 2.8, 0.05], mat: mKey, rEnd: 0.78, sw: 0.14, ph: 0 },
      { ap: [-2.0, 2.0, 1.3], mat: mWarm, rEnd: 0.62, sw: 0.3, ph: 1.0 },
      { ap: [2.0, 2.0, -1.3], mat: mWarm, rEnd: 0.62, sw: 0.3, ph: 2.4 },
      { ap: [-1.4, 1.9, -2.0], mat: mCool, rEnd: 0.6, sw: 0.3, ph: 3.7 },
      { ap: [1.7, 1.9, 1.7], mat: mCool, rEnd: 0.6, sw: 0.3, ph: 5.1 },
    ]
    for (const d of spotDefs) {
      const ap = new Vector3(...d.ap)
      const L = ap.distanceTo(target0) + 1.1
      const g = new Group(); g.position.copy(ap)
      g.add(coneGeom(L, d.rEnd, d.mat === mWarm ? 0.5 : 0.1, d.mat === mWarm ? 0.95 : 0.55).build(d.mat, 20 + spots.length))
      // pulviscolo luminoso dentro al fascio (resta fermo nel cono: si muove con lui)
      const dp = [], rd = ctx.rng(300 + spots.length)
      for (let k = 0; k < 110; k++) {
        const u = Math.pow(rd(), 0.8) * 0.85 + 0.1, a = rd() * TAU, rr = Math.sqrt(rd()) * d.rEnd * u * 0.95
        dp.push(Math.cos(a) * rr, Math.sin(a) * rr, L * u)
      }
      g.add(kit.glowPoints(shared, new Float32Array(dp), { material: d.mat === mWarm ? dWarm : dCool, size: 0.012 + rd() * 0.01, mix: d.mat === mWarm ? 0.85 : 0.1, seed: 70 + spots.length }))
      root.add(g)
      spots.push({ g, ap, sw: d.sw, ph: d.ph })
    }
    // colonna di luce: sottili linee verticali che salgono dalla pedana, per l'effetto "controluce"
    {
      const b = new LB()
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * TAU + 0.04
        b.seg(Math.cos(a) * 1.22, FLOOR, Math.sin(a) * 1.22, Math.cos(a) * 1.22, FLOOR + 1.9, Math.sin(a) * 1.22, { m: 0.3, i1: 0.9, i2: 0.0 })
      }
      root.add(b.build(mColumn, 40))
    }

    // ================= SCINTILLE CHE SALGONO =================
    const NS = 380
    const sp0 = [], sv = [], sa0 = [], sw = [], sr = []
    const spPos = new Float32Array(NS * 3), spSize = new Float32Array(NS), spMix = new Float32Array(NS)
    for (let i = 0; i < NS; i++) {
      sp0.push(R()); sv.push(0.09 + R() * 0.22); sa0.push(R() * TAU); sw.push((R() < 0.5 ? -1 : 1) * (0.1 + R() * 0.25)); sr.push(0.3 + Math.sqrt(R()) * 1.05)
      spSize[i] = 0.01 + R() * 0.016 * (R() < 0.12 ? 2 : 1); spMix[i] = R() < 0.3 ? 0.9 : 0.15
    }
    const sparks = kit.glowPoints(shared, spPos, { material: spark, size: spSize, mix: spMix, seed: 9 })
    root.add(sparks)
    const HTOP = 1.7
    function writeSparks(t, boost) {
      for (let i = 0; i < NS; i++) {
        const y = (((sp0[i] + sv[i] * (t + boost) / (HTOP - FLOOR)) % 1) + 1) % 1
        const a = sa0[i] + sw[i] * t + y * 1.5
        const r = sr[i] * (0.92 + 0.08 * Math.sin(t * 0.8 + i))
        spPos[i * 3] = Math.cos(a) * r; spPos[i * 3 + 1] = FLOOR + 0.05 + y * (HTOP - FLOOR); spPos[i * 3 + 2] = Math.sin(a) * r
      }
      sparks.geometry.attributes.position.needsUpdate = true
    }

    // ================= ANIMAZIONE =================
    let age = 0
    const sstep = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u) }
    const q = new Quaternion(), zAx = new Vector3(0, 0, 1), dir = new Vector3(), tg = new Vector3()
    const C_BEAT = (1 - Math.exp(-6)) / 12
    function frameAt(t, fade) {
      const nbf = t * BPM_HZ, nb = Math.floor(nbf), p = nbf - nb
      const accent = nb % 4 === 0 ? 1 : 0.7
      const kick = Math.exp(-6 * p), env = kick * accent
      // ---- cervello: bagliore e impulsi a tempo (valori obiettivo, il gestore li ammorbidisce) ----
      look.bloom = 1.05 + 0.45 * env
      look.pulseBright = 1.05 + 0.6 * env
      look.neuronGlow = 1.15 + 0.6 * env
      look.rimBoost = 1.9 + 0.9 * env
      look.burstRate = 1.5 + 2.5 * env
      look.pulseSpeed = 1.15
      look.pulseDensity = 1.3
      look.pulseTrail = 1.1
      look.filamentOpacity = 1.15 + 0.35 * env
      look.surfaceOpacity = 1.0 + 0.25 * env
      look.hueShift = 0.012
      // ---- opacità dei materiali ----
      for (const m of mats) m.m.uniforms[m.key].value = m.op * fade * (m.k ?? 1)
      mKey.m.uniforms.uOpacity.value = mKey.op * fade * (0.8 + 0.6 * env)
      mWarm.m.uniforms.uOpacity.value = mWarm.op * fade * (0.8 + 0.5 * env)
      mCool.m.uniforms.uOpacity.value = mCool.op * fade * (0.8 + 0.5 * env)
      mBars.m.uniforms.uOpacity.value = mBars.op * fade * (0.85 + 0.35 * env)
      // ---- onde sonore: quattro anelli, uno nato a ogni battito ----
      for (let i = 0; i < 4; i++) {
        const b = nb - (((nb - i) % 4) + 4) % 4
        const age = t - b / BPM_HZ                  // 0..2 s
        const rr = 0.3 + age * 0.78
        const fall = 1 - sstep(0.85, 1.22, rr)
        const w = waves[i], o = waveObjs[i]
        o.scale.set(rr, 1, rr)
        const bar = ((b / 1) % 4 + 4) % 4 === 0 ? 1 : 0.75
        w.m.uniforms.uOpacity.value = w.op * fade * Math.exp(-age * 1.5) * fall * bar * sstep(0, 0.05, age)
      }
      dashRing.rotation.y = -t * 0.18
      // ---- fasci: oscillano lentamente intorno al cervello, si allargano sul battito ----
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i]
        tg.set(target0.x + Math.sin(t * 0.55 + s.ph) * s.sw, target0.y + Math.sin(t * 0.4 + s.ph * 1.7) * s.sw * 0.5, target0.z + Math.cos(t * 0.47 + s.ph * 1.3) * s.sw)
        dir.copy(tg).sub(s.ap).normalize()
        s.g.quaternion.copy(q.setFromUnitVectors(zAx, dir))
        const sc = 1 + 0.1 * env
        s.g.scale.set(sc, sc, 1)
      }
      writeBars(t)
      writeSparks(t, 1.4 * (nb * C_BEAT + (1 - Math.exp(-6 * p)) / 12) / 0.5)
    }

    const api = {
      update(dt, simTime) {
        age = dt === 0 ? 10 : age + dt
        const k = Math.min(1, age / 0.5); frameAt(simTime, k * k * (3 - 2 * k))
      },
      dispose() {},
    }
    return api
  },
}
