// Il Caotico: frammenti di linea che girano su se stessi e vagano attorno al cervello ognuno col suo ritmo,
// fili aggrovigliati che si intrecciano senza una direzione, tentacoli che escono dalla superficie e si
// ritraggono a tempi diversi, particelle che seguono un attrattore di Lorenz (traiettorie imprevedibili).
// Gli impulsi e i neuroni sfarfallano in modo irregolare. Tutto è funzione pura di simTime.
const TAU = Math.PI * 2
const hash = (a, b, c = 0) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + 17.3) * 43758.5453; return x - Math.floor(x) }
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }
const sgn = (x) => (x < 0.5 ? -1 : 1)

const NF = 230          // frammenti
const NT = 16, ST = 80  // fili aggrovigliati e loro segmenti
const NA = 30, SA = 14  // tentacoli ancorati e loro segmenti
const NP = 280, LAG = 5 // particelle e punti di scia
const LT = 4200         // campioni della tabella di Lorenz

export default {
  id: 'caotico',
  label: 'Il Caotico',
  create(ctx) {
    const { look, shared, kit, sampleSurface } = ctx
    look.surfaceOpacity = 0.8; look.filamentOpacity = 1.2; look.neuronGlow = 1.4
    look.pulseDensity = 2.2; look.pulseTrail = 1.3; look.pulseBright = 1.1; look.burstRate = 2.5
    look.bloom = 0.8; look.rimBoost = 1.2

    // ---------- FRAMMENTI che girano e vagano ----------
    const fr = []
    for (let i = 0; i < NF; i++) {
      // polilinea spezzata di 3 segmenti con direzioni casuali (forma storta)
      const local = new Float32Array(12)
      let x = 0, y = 0, z = 0
      const sc = 0.03 + Math.pow(hash(i, 1), 1.6) * 0.12
      for (let k = 1; k < 4; k++) {
        const a = hash(i, 10 + k) * TAU, c = hash(i, 20 + k) * 2 - 1, s = Math.sqrt(1 - c * c), l = sc * (0.5 + hash(i, 30 + k))
        x += s * Math.cos(a) * l; y += c * l; z += s * Math.sin(a) * l
        local[k * 3] = x; local[k * 3 + 1] = y; local[k * 3 + 2] = z
      }
      // centra la forma
      const cx = (local[3] + local[6] + local[9]) / 4, cy = (local[4] + local[7] + local[10]) / 4, cz = (local[5] + local[8] + local[11]) / 4
      for (let k = 0; k < 4; k++) { local[k * 3] -= cx; local[k * 3 + 1] -= cy; local[k * 3 + 2] -= cz }
      const au = hash(i, 2) * TAU, ac = hash(i, 3) * 2 - 1, as = Math.sqrt(1 - ac * ac)
      fr.push({
        local, ax: [as * Math.cos(au), ac, as * Math.sin(au)], w: sgn(hash(i, 4)) * (0.5 + hash(i, 5) * 3), ph: hash(i, 6) * TAU,
        th0: hash(i, 7) * TAU, w1: sgn(hash(i, 8)) * (0.04 + hash(i, 9) * 0.5), l0: hash(i, 40) * TAU, w2: sgn(hash(i, 41)) * (0.1 + hash(i, 42) * 0.7),
        r0: 1.18 + Math.pow(hash(i, 43), 1.3) * 0.5, ra: 0.05 + hash(i, 44) * 0.18, w3: 0.15 + hash(i, 45) * 1.1, p3: hash(i, 46) * TAU,
      })
    }
    const fPos = new Float32Array(NF * 6 * 3), fAcc = new Float32Array(NF * 6), fMix = new Float32Array(NF * 6), fInt = new Float32Array(NF * 6)
    for (let i = 0; i < NF; i++) {
      const h = hash(i, 50), acc = h < 0.3 ? 1 : h < 0.45 ? 0.5 : 0
      const mix = hash(i, 51), inten = 0.8 + hash(i, 52) * 1.2
      for (let v = 0; v < 6; v++) { fAcc[i * 6 + v] = acc; fMix[i * 6 + v] = mix; fInt[i * 6 + v] = inten }
    }
    const fMat = kit.glowLineMaterial(shared, { opacity: 1, shimmer: 0.35 })
    const frags = ctx.add(kit.glowLines(shared, fPos, { material: fMat, acc: fAcc, mix: fMix, int: fInt, seed: 3 }))
    function updateFrags(t) {
      for (let i = 0; i < NF; i++) {
        const F = fr[i]
        const th = F.th0 + F.w1 * t, la = Math.asin(0.92 * Math.sin(F.l0 + F.w2 * t))
        const r = F.r0 + F.ra * Math.sin(F.w3 * t + F.p3)
        const cl = Math.cos(la)
        const cx = r * cl * Math.cos(th), cy = r * Math.sin(la) * 0.85, cz = r * cl * Math.sin(th)
        const ang = F.w * t + F.ph, ca = Math.cos(ang), sa = Math.sin(ang), a = F.ax
        const L = F.local
        for (let k = 0; k < 4; k++) {
          const vx = L[k * 3], vy = L[k * 3 + 1], vz = L[k * 3 + 2]
          const dot = a[0] * vx + a[1] * vy + a[2] * vz
          const px = cx + vx * ca + (a[1] * vz - a[2] * vy) * sa + a[0] * dot * (1 - ca)
          const py = cy + vy * ca + (a[2] * vx - a[0] * vz) * sa + a[1] * dot * (1 - ca)
          const pz = cz + vz * ca + (a[0] * vy - a[1] * vx) * sa + a[2] * dot * (1 - ca)
          // vertice k è fine del segmento k-1 e inizio del segmento k
          if (k > 0) { const o = (i * 3 + k - 1) * 6 + 3; fPos[o] = px; fPos[o + 1] = py; fPos[o + 2] = pz }
          if (k < 3) { const o = (i * 3 + k) * 6; fPos[o] = px; fPos[o + 1] = py; fPos[o + 2] = pz }
        }
      }
    }

    // ---------- FILI AGGROVIGLIATI ----------
    const th = []
    for (let k = 0; k < NT; k++) {
      th.push({
        a: 0.6 + hash(k, 60) * 2.2, b: 0.8 + hash(k, 61) * 2.6, c: 1.2 + hash(k, 62) * 4, th0: hash(k, 63) * TAU, l0: hash(k, 64) * TAU, p3: hash(k, 65) * TAU,
        w1: sgn(hash(k, 66)) * (0.05 + hash(k, 67) * 0.4), w2: sgn(hash(k, 68)) * (0.08 + hash(k, 69) * 0.5), w3: 0.2 + hash(k, 70) * 1.3,
        r0: 1.12 + hash(k, 71) * 0.22, ra: 0.12 + hash(k, 72) * 0.2, kink: 0.03 + hash(k, 73) * 0.06, kf: 23 + hash(k, 74) * 30, kw: 0.5 + hash(k, 75) * 2,
      })
    }
    const tPos = new Float32Array(NT * ST * 6), tAcc = new Float32Array(NT * ST * 2), tMix = new Float32Array(NT * ST * 2), tInt = new Float32Array(NT * ST * 2)
    for (let k = 0; k < NT; k++) {
      const acc = k % 4 === 0 ? 0.9 : k % 4 === 2 ? 0.4 : 0, mix = hash(k, 76)
      for (let s = 0; s < ST; s++) for (let e = 0; e < 2; e++) {
        const v = (k * ST + s) * 2 + e, u = (s + e) / ST
        tAcc[v] = acc; tMix[v] = mix; tInt[v] = 0.35 + 1.1 * Math.pow(Math.sin(Math.PI * u), 0.7)
      }
    }
    const tMat = kit.glowLineMaterial(shared, { opacity: 0.8, shimmer: 0.25 })
    const threads = ctx.add(kit.glowLines(shared, tPos, { material: tMat, acc: tAcc, mix: tMix, int: tInt, seed: 4 }))
    function updateThreads(t) {
      for (let k = 0; k < NT; k++) {
        const T = th[k]
        for (let s = 0; s <= ST; s++) {
          const u = s / ST
          const the = T.th0 + TAU * T.a * u + T.w1 * t
          const la = Math.asin(0.9 * Math.sin(T.l0 + TAU * T.b * u * 0.8 + T.w2 * t))
          const r = T.r0 + T.ra * Math.sin(TAU * T.c * u * 0.5 + T.w3 * t + T.p3) + T.kink * Math.sin(T.kf * u + T.kw * t)
          const cl = Math.cos(la)
          const x = r * cl * Math.cos(the), y = r * Math.sin(la) * 0.85, z = r * cl * Math.sin(the)
          if (s < ST) { const o = (k * ST + s) * 6; tPos[o] = x; tPos[o + 1] = y; tPos[o + 2] = z }
          if (s > 0) { const o = (k * ST + s - 1) * 6 + 3; tPos[o] = x; tPos[o + 1] = y; tPos[o + 2] = z }
        }
      }
    }

    // ---------- TENTACOLI ancorati alla superficie ----------
    const r0 = kit.rng(40404), so = {}
    const ten = []
    for (let k = 0; k < NA; k++) {
      sampleSurface(r0, so)
      const nx = so.nx, ny = so.ny, nz = so.nz
      let ux = ny * 0.31 - nz * 0.77, uy = nz * 0.52 - nx * 0.31, uz = nx * 0.77 - ny * 0.52
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul
      const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux
      ten.push({ b: [so.x, so.y, so.z], n: [nx, ny, nz], u: [ux, uy, uz], v: [vx, vy, vz], L: 0.45 + hash(k, 80) * 0.7, wl: 0.3 + hash(k, 81) * 1.2, pl: hash(k, 82) * TAU,
        A: 0.09 + hash(k, 83) * 0.14, f1: 4 + hash(k, 84) * 5, f2: 6 + hash(k, 85) * 7, w1: sgn(hash(k, 86)) * (0.6 + hash(k, 87) * 2), w2: sgn(hash(k, 88)) * (0.5 + hash(k, 89) * 2.4) })
    }
    const aPos = new Float32Array(NA * SA * 6), aAcc = new Float32Array(NA * SA * 2), aMix = new Float32Array(NA * SA * 2), aInt = new Float32Array(NA * SA * 2)
    for (let k = 0; k < NA; k++) {
      const acc = hash(k, 90) < 0.4 ? 1 : 0, mix = hash(k, 91)
      for (let s = 0; s < SA; s++) for (let e = 0; e < 2; e++) {
        const v = (k * SA + s) * 2 + e, u = (s + e) / SA
        aAcc[v] = acc * u; aMix[v] = mix; aInt[v] = 2.4 * (1 - u * 0.7)
      }
    }
    const aMat = kit.glowLineMaterial(shared, { opacity: 0.9, shimmer: 0.3 })
    const tend = ctx.add(kit.glowLines(shared, aPos, { material: aMat, acc: aAcc, mix: aMix, int: aInt, seed: 5 }))
    function updateTendrils(t) {
      for (let k = 0; k < NA; k++) {
        const T = ten[k], len = T.L * (0.55 + 0.45 * Math.sin(T.wl * t + T.pl)), b = T.b, n = T.n, u = T.u, v = T.v
        for (let s = 0; s <= SA; s++) {
          const q = s / SA, h = len * q, amp = T.A * Math.pow(q, 1.1)
          const w1 = Math.sin(T.f1 * q + T.w1 * t + k) * amp, w2 = Math.sin(T.f2 * q + T.w2 * t + k * 2.3) * amp
          const x = b[0] + n[0] * h + u[0] * w1 + v[0] * w2, y = b[1] + n[1] * h + u[1] * w1 + v[1] * w2, z = b[2] + n[2] * h + u[2] * w1 + v[2] * w2
          if (s < SA) { const o = (k * SA + s) * 6; aPos[o] = x; aPos[o + 1] = y; aPos[o + 2] = z }
          if (s > 0) { const o = (k * SA + s - 1) * 6 + 3; aPos[o] = x; aPos[o + 1] = y; aPos[o + 2] = z }
        }
      }
    }

    // ---------- PARTICELLE su un attrattore di Lorenz (tabella calcolata una volta) ----------
    const table = new Float32Array(LT * 3)
    {
      let x = 1, y = 1, z = 1
      const f = (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z]
      const step = (h) => {
        const k1 = f(x, y, z), k2 = f(x + h / 2 * k1[0], y + h / 2 * k1[1], z + h / 2 * k1[2])
        const k3 = f(x + h / 2 * k2[0], y + h / 2 * k2[1], z + h / 2 * k2[2]), k4 = f(x + h * k3[0], y + h * k3[1], z + h * k3[2])
        x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]); z += h / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
      }
      for (let i = 0; i < 800; i++) step(0.005)
      for (let i = 0; i < LT; i++) {
        for (let s = 0; s < 4; s++) step(0.005)
        // mappa il Lorenz attorno al cervello: i punti vicini al centro vengono spinti fuori
        let vx = x / 17, vy = (z - 25) / 24, vz = y / 17
        const r = Math.hypot(vx, vy, vz) || 1, rr = 1.12 + 0.5 * r
        table[i * 3] = vx / r * rr; table[i * 3 + 1] = vy / r * rr * 0.85; table[i * 3 + 2] = vz / r * rr
      }
    }
    const pp = []
    for (let i = 0; i < NP; i++) pp.push({ i0: hash(i, 100) * LT, v: sgn(hash(i, 101)) * (10 + hash(i, 102) * 55) })
    const nPts = NP * LAG
    const pPos = new Float32Array(nPts * 3), pSize = new Float32Array(nPts), pMix = new Float32Array(nPts)
    for (let i = 0; i < NP; i++) {
      const base = 0.010 + hash(i, 103) * 0.014, mix = hash(i, 104) < 0.35 ? 0.8 + hash(i, 105) * 0.2 : hash(i, 106) * 0.3
      for (let l = 0; l < LAG; l++) { pSize[i * LAG + l] = base * (1 - l / LAG * 0.8); pMix[i * LAG + l] = mix }
    }
    const ptMat = kit.glowPointsMaterial(shared, { glow: 1, twinkle: true })
    const parts = ctx.add(kit.glowPoints(shared, pPos, { size: pSize, mix: pMix, material: ptMat, seed: 6 }))
    function updateParts(t) {
      for (let i = 0; i < NP; i++) {
        const P = pp[i]
        for (let l = 0; l < LAG; l++) {
          let u = (P.i0 + P.v * t - Math.sign(P.v) * l * 2.2) % LT
          if (u < 0) u += LT
          const j = Math.floor(u), f = u - j, j2 = (j + 1) % LT
          const o = (i * LAG + l) * 3
          pPos[o] = table[j * 3] * (1 - f) + table[j2 * 3] * f
          pPos[o + 1] = table[j * 3 + 1] * (1 - f) + table[j2 * 3 + 1] * f
          pPos[o + 2] = table[j * 3 + 2] * (1 - f) + table[j2 * 3 + 2] * f
        }
      }
    }

    // ---------- aggiornamento ----------
    let ramp = 0
    const fG = frags.geometry.attributes.position, tG = threads.geometry.attributes.position, aG = tend.geometry.attributes.position, pG = parts.geometry.attributes.position
    function update(dt, t) {
      ramp = dt > 0 ? Math.min(1, ramp + dt / 0.45) : 1
      const e = sm(ramp)
      // sfarfallii irregolari: somme di onde incommensurabili
      const nz = Math.sin(t * 2.3) * Math.sin(t * 5.1 + 1) + 0.6 * Math.sin(t * 8.7 + 2) * Math.sin(t * 1.3)
      look.neuronGlow = 1.4 + 0.7 * nz
      look.pulseSpeed = 1.2 + 0.5 * Math.sin(t * 1.7 + 0.5) * Math.sin(t * 4.1)
      look.burstRate = 2.5 + 1.5 * Math.max(0, Math.sin(t * 3.1) * Math.sin(t * 0.9 + 1))
      look.pulseDensity = 2.2 + 0.8 * Math.sin(t * 0.7 + 1) * Math.sin(t * 2.9)
      look.hueShift = 0.02 * Math.sin(t * 0.31) + 0.015 * Math.sin(t * 1.1 + 2)
      fMat.uniforms.uOpacity.value = 0.9 * e
      tMat.uniforms.uOpacity.value = 0.75 * e
      aMat.uniforms.uOpacity.value = 0.85 * e
      ptMat.uniforms.uGlow.value = 1.0 * e
      updateFrags(t); updateThreads(t); updateTendrils(t); updateParts(t)
      fG.needsUpdate = true; tG.needsUpdate = true; aG.needsUpdate = true; pG.needsUpdate = true
    }
    update(0, 0)
    ramp = 0
    return { update, dispose() {} }
  },
}
