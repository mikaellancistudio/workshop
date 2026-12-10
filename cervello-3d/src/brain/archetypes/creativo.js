// Il Creativo: nastri fluidi di fili paralleli che nascono dalla superficie e collegano punti lontani,
// sciami di punti che si condensano in rose / spirali / curve di Lissajous e poi si dissolvono in scintille,
// colori che scorrono lungo la tavolozza (viola, blu, arancio, magenta, verde acqua).
// Tutto è una funzione pura di simTime (stesso tempo = stessa immagine); nessuna allocazione per frame.
const TAU = Math.PI * 2
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453; return x - Math.floor(x) }
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }

const NR = 16, NS = 9, SEG = 34        // nastri, fili per nastro, segmenti per filo
const NH = 6, NP = 150                 // "idee": centri, punti per centro
const POOL = 110

export default {
  id: 'creativo',
  label: 'Il Creativo',
  create(ctx) {
    const { look, shared, kit, sampleSurface } = ctx
    // aspetto del cervello: più fili e più vivo, bordo luminoso
    look.surfaceOpacity = 0.6; look.filamentOpacity = 0.7; look.neuronGlow = 1.0
    look.pulseDensity = 1.1; look.pulseTrail = 1.2; look.pulseBright = 0.9; look.burstRate = 1.3
    look.bloom = 0.6; look.rimBoost = 1.0

    // punti della superficie da cui nascono nastri e idee
    const r0 = kit.rng(5051), o = {}
    const pool = new Float32Array(POOL * 6)
    for (let i = 0; i < POOL; i++) {
      sampleSurface(r0, o)
      pool.set([o.x, o.y, o.z, o.nx, o.ny, o.nz], i * 6)
    }

    // ---------- NASTRI ----------
    const rib = []
    for (let k = 0; k < NR; k++) {
      rib.push({
        T: 7 + hash(k, 1) * 6, off: hash(k, 2) * 20, W: 0.04 + hash(k, 3) * 0.06, L0: 0.14 + hash(k, 4) * 0.22,
        tw: 0.8 + hash(k, 5) * 2.2, tws: (hash(k, 6) - 0.5) * 1.6, ph: hash(k, 7) * TAU,
        f1: 1 + Math.floor(hash(k, 8) * 3), f2: 2 + Math.floor(hash(k, 9) * 3), w1: 0.4 + hash(k, 10) * 0.7, w2: 0.3 + hash(k, 11) * 0.8,
        amp: 0.05 + hash(k, 12) * 0.07, cyc: -1e9, A: [0, 0, 0], B: [0, 0, 0], nA: [0, 0, 0],
      })
    }
    const nV = NR * NS * SEG * 2
    const rPos = new Float32Array(nV * 3)
    const rMix = new Float32Array(nV), rAcc = new Float32Array(nV), rInt = new Float32Array(nV)
    for (let k = 0; k < NR; k++) {
      const base = hash(k, 21), accAmt = [0, 0.9, 0.35, 0, 0.7][k % 5]
      for (let j = 0; j < NS; j++) for (let i = 0; i < SEG; i++) for (let e = 0; e < 2; e++) {
        const v = ((k * NS + j) * SEG + i) * 2 + e, u = (i + e) / SEG
        const env = Math.pow(Math.sin(Math.PI * u), 0.6)
        rMix[v] = Math.min(1, base * 0.6 + (j / (NS - 1)) * 0.5)
        rAcc[v] = accAmt * sm((u - 0.15) / 0.7)
        rInt[v] = 2 * (0.3 + 0.7 * env) * (0.55 + 0.45 * hash(k * 9 + j, 5)) * (1 - Math.abs(j / (NS - 1) - 0.5) * 0.7)
      }
    }
    const ribMat = kit.glowLineMaterial(shared, { opacity: 1, shimmer: 0.1 })
    const ribbons = ctx.add(kit.glowLines(shared, rPos, { material: ribMat, mix: rMix, acc: rAcc, int: rInt, seed: 3 }))
    ribbons.geometry.attributes.position.setUsage(ctx.THREE.DynamicDrawUsage)

    const C = new Float32Array((SEG + 1) * 3)
    function updateRibbon(k, t) {
      const R = rib[k]
      const u = (t + R.off) / R.T, cyc = Math.floor(u), p = u - cyc
      if (R.cyc !== cyc) {
        R.cyc = cyc
        const ia = Math.floor(hash(k * 7.3, cyc) * POOL)
        let ib = (ia + 1 + Math.floor(hash(k * 3.1 + 1, cyc) * (POOL - 1))) % POOL
        for (let tr = 0; tr < POOL; tr++) {
          const d = Math.hypot(pool[ia * 6] - pool[ib * 6], pool[ia * 6 + 1] - pool[ib * 6 + 1], pool[ia * 6 + 2] - pool[ib * 6 + 2])
          if (d > 0.5 && d < 1.5 && ib !== ia) break
          ib = (ib + 1) % POOL
        }
        for (let c = 0; c < 3; c++) { R.A[c] = pool[ia * 6 + c]; R.B[c] = pool[ib * 6 + c]; R.nA[c] = pool[ia * 6 + 3 + c] }
        R.L = 0.16 + hash(k, cyc + 40) * 0.28
        R.ph2 = hash(k, cyc + 77) * TAU
      }
      const head = sm(p / 0.42), tail = sm((p - 0.5) / 0.5)
      const A = R.A, B = R.B
      // asse della corda e due direzioni perpendicolari per l'ondeggiamento
      let ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2]
      const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el
      let mx = A[0] + B[0], my = A[1] + B[1], mz = A[2] + B[2]
      const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml
      let ux = ey * mz - ez * my, uy = ez * mx - ex * mz, uz = ex * my - ey * mx
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul
      const vx = ey * uz - ez * uy, vy = ez * ux - ex * uz, vz = ex * uy - ey * ux
      const rA = Math.hypot(A[0], A[1], A[2]), rB = Math.hypot(B[0], B[1], B[2])
      // linea centrale
      for (let i = 0; i <= SEG; i++) {
        const sg = tail + (head - tail) * (i / SEG)
        const lx = A[0] + (B[0] - A[0]) * sg, ly = A[1] + (B[1] - A[1]) * sg, lz = A[2] + (B[2] - A[2]) * sg
        const len = Math.hypot(lx, ly, lz) || 1
        const rr = Math.max(len, rA + (rB - rA) * sg) + R.L * Math.pow(Math.sin(Math.PI * sg), 0.75)
        const env = Math.sin(Math.PI * sg) * R.amp
        const a1 = Math.sin(TAU * R.f1 * sg + t * R.w1 + R.ph2) * env, a2 = Math.sin(TAU * R.f2 * sg + t * R.w2 + R.ph) * env
        C[i * 3] = lx / len * rr + ux * a1 + vx * a2
        C[i * 3 + 1] = ly / len * rr + uy * a1 + vy * a2
        C[i * 3 + 2] = lz / len * rr + uz * a1 + vz * a2
      }
      // fili paralleli attorno alla linea, con torsione del nastro
      const filled = head - tail > 0.002
      for (let i = 0; i <= SEG; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(SEG, i + 1)
        let tx = C[i1 * 3] - C[i0 * 3], ty = C[i1 * 3 + 1] - C[i0 * 3 + 1], tz = C[i1 * 3 + 2] - C[i0 * 3 + 2]
        const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl
        let nx = C[i * 3], ny = C[i * 3 + 1], nz = C[i * 3 + 2]
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
        const d = nx * tx + ny * ty + nz * tz
        nx -= tx * d; ny -= ty * d; nz -= tz * d
        const nn = Math.hypot(nx, ny, nz) || 1; nx /= nn; ny /= nn; nz /= nn
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx
        const uu = i / SEG, sg = tail + (head - tail) * uu
        const w = filled ? R.W * Math.pow(Math.sin(Math.PI * uu), 0.8) * (0.65 + 0.35 * Math.sin(sg * 7 + t * 0.7 + R.ph)) : 0
        const phi = R.tw * TAU * sg * 0.6 + t * R.tws + R.ph
        const cx = Math.cos(phi) * w, sx = Math.sin(phi) * w
        for (let j = 0; j < NS; j++) {
          const oo = (j / (NS - 1) - 0.5) * 2
          const base = ((k * NS + j) * SEG) * 6
          const px = C[i * 3] + oo * (cx * nx + sx * bx), py = C[i * 3 + 1] + oo * (cx * ny + sx * by), pz = C[i * 3 + 2] + oo * (cx * nz + sx * bz)
          if (i < SEG) { const a = base + i * 6; rPos[a] = px; rPos[a + 1] = py; rPos[a + 2] = pz }
          if (i > 0) { const a = base + (i - 1) * 6 + 3; rPos[a] = px; rPos[a + 1] = py; rPos[a + 2] = pz }
        }
      }
    }

    // ---------- IDEE: sciami che si condensano in forme ----------
    const hubs = []
    const hubMix = [0.05, 0.9, 0.45, 0.95, 0.2, 0.7]
    for (let h = 0; h < NH; h++) {
      const ip = Math.floor(hash(h, 91) * POOL)
      hubs.push({ T: 8 + hash(h, 92) * 5, off: hash(h, 93) * 30, ip, shape: 0, cyc: -1e9, R: 0.26, ph: 0, mix: hubMix[h] })
    }
    const nPts = NH * NP
    const hPos = new Float32Array(nPts * 3), hSize = new Float32Array(nPts), hBase = new Float32Array(nPts), hMix = new Float32Array(nPts)
    const dirs = new Float32Array(nPts * 3), rho = new Float32Array(nPts)
    const lPos = new Float32Array(NH * NP * 6)
    for (let i = 0; i < nPts; i++) {
      const a = hash(i, 301) * TAU, z = hash(i, 302) * 2 - 1, s = Math.sqrt(1 - z * z)
      dirs[i * 3] = s * Math.cos(a); dirs[i * 3 + 1] = z; dirs[i * 3 + 2] = s * Math.sin(a)
      rho[i] = 0.35 + hash(i, 303) * 0.65
      hBase[i] = 0.009 + Math.pow(hash(i, 304), 2) * 0.016
      hMix[i] = Math.min(1, Math.max(0, hubs[Math.floor(i / NP)].mix + (hash(i, 305) - 0.5) * 0.35))
    }
    const ptMat = kit.glowPointsMaterial(shared, { glow: 1, twinkle: true })
    const pts = ctx.add(kit.glowPoints(shared, hPos, { size: hSize, mix: hMix, material: ptMat, seed: 9 }))
    pts.geometry.setAttribute('aSize', new ctx.THREE.BufferAttribute(hSize, 1))   // dimensioni dinamiche
    const hubPos = new Float32Array(NH * 3), hubSize = new Float32Array(NH), hubMixA = new Float32Array(NH)
    for (let h = 0; h < NH; h++) hubMixA[h] = hubs[h].mix
    const hubPts = ctx.add(kit.glowPoints(shared, hubPos, { size: hubSize, mix: hubMixA, material: kit.glowPointsMaterial(shared, { glow: 1.2, twinkle: false }), seed: 4 }))
    hubPts.geometry.setAttribute('aSize', new ctx.THREE.BufferAttribute(hubSize, 1))
    const linMat = kit.glowLineMaterial(shared, { opacity: 0.9, shimmer: 0.15 })
    const lMix = new Float32Array(NH * NP * 2)
    for (let h = 0; h < NH; h++) for (let i = 0; i < NP * 2; i++) lMix[h * NP * 2 + i] = hubs[h].mix
    const shapeLines = ctx.add(kit.glowLines(shared, lPos, { material: linMat, acc: lMix, mix: 0.5, seed: 11 }))

    function updateHub(h, t) {
      const H = hubs[h]
      const u = (t + H.off) / H.T, cyc = Math.floor(u), p = u - cyc
      if (H.cyc !== cyc) {
        H.cyc = cyc
        H.ip = Math.floor(hash(h * 5.7, cyc) * POOL)
        H.shape = Math.floor(hash(h, cyc + 500) * 3)
        H.R = 0.34 + hash(h, cyc + 600) * 0.24
        H.k = 2 + Math.floor(hash(h, cyc + 700) * 3)
        H.ph = hash(h, cyc + 800) * TAU
      }
      const q = pool, ip = H.ip * 6
      const hx = q[ip], hy = q[ip + 1], hz = q[ip + 2]
      let nx = q[ip + 3], ny = q[ip + 4], nz = q[ip + 5]
      // base tangente
      let ax = Math.abs(ny) < 0.9 ? 0 : 1, ay = Math.abs(ny) < 0.9 ? 1 : 0, az = 0
      let t1x = ay * nz - az * ny, t1y = az * nx - ax * nz, t1z = ax * ny - ay * nx
      const tl = Math.hypot(t1x, t1y, t1z) || 1; t1x /= tl; t1y /= tl; t1z /= tl
      const t2x = ny * t1z - nz * t1y, t2y = nz * t1x - nx * t1z, t2z = nx * t1y - ny * t1x
      const em = sm(p / 0.2), co = sm((p - 0.2) / 0.3), di = sm((p - 0.75) / 0.25)
      const env = p < 0.75 ? em : 1 - di
      const lineEnv = sm((p - 0.38) / 0.2) * (1 - sm((p - 0.72) / 0.18))
      const rot = t * 0.5 + H.ph
      const lift = 0.2
      for (let i = 0; i < NP; i++) {
        const g = h * NP + i, uu = i / (NP - 1)
        const th = uu * TAU
        let sx, sy, sz
        if (H.shape === 0) { const r = H.R * Math.cos(H.k * th); sx = r * Math.cos(th); sy = r * Math.sin(th); sz = 0.04 * Math.sin(H.k * th) }
        else if (H.shape === 1) { const a = uu * TAU * 2.5, r = H.R * (0.12 + 0.88 * uu); sx = r * Math.cos(a); sy = r * Math.sin(a); sz = 0.12 * uu }
        else { sx = H.R * Math.sin(3 * th + 0.7); sy = H.R * Math.sin(2 * th); sz = 0.05 * Math.cos(3 * th) }
        const cr = Math.cos(rot), sr = Math.sin(rot)
        const fx = sx * cr - sy * sr, fy = sx * sr + sy * cr
        const shx = hx + nx * (lift + sz) + t1x * fx + t2x * fy
        const shy = hy + ny * (lift + sz) + t1y * fx + t2y * fy
        const shz = hz + nz * (lift + sz) + t1z * fx + t2z * fy
        const d0 = dirs[g * 3], d1 = dirs[g * 3 + 1], d2 = dirs[g * 3 + 2], rr = rho[g] * 0.34
        // sciame: attorno al centro, leggermente sollevato
        let scx = hx + nx * 0.07 + d0 * rr, scy = hy + ny * 0.07 + d1 * rr, scz = hz + nz * 0.07 + d2 * rr
        // all'inizio parte dal centro
        const gr = em
        scx = hx + (scx - hx) * gr; scy = hy + (scy - hy) * gr; scz = hz + (scz - hz) * gr
        let X = scx + (shx - scx) * co, Y = scy + (shy - scy) * co, Z = scz + (shz - scz) * co
        // dissoluzione: scintille che schizzano verso l'esterno
        const dd = di * di * 0.55 + di * 0.15
        X += (nx * 0.9 + d0) * dd * (0.5 + rho[g]); Y += (ny * 0.9 + d1) * dd * (0.5 + rho[g]); Z += (nz * 0.9 + d2) * dd * (0.5 + rho[g])
        hPos[g * 3] = X; hPos[g * 3 + 1] = Y; hPos[g * 3 + 2] = Z
        hSize[g] = hBase[g] * env
        // linee tra punti consecutivi della forma
        const a = (h * NP + i) * 6
        lPos[a] = X; lPos[a + 1] = Y; lPos[a + 2] = Z
        if (i > 0) {
          const b = (h * NP + i - 1) * 6 + 3
          lPos[b] = X; lPos[b + 1] = Y; lPos[b + 2] = Z
        }
      }
      // l'ultimo segmento si chiude su sé stesso; poi accorcia le linee secondo lineEnv (crescono dal punto verso il successivo)
      const lb = (h * NP + NP - 1) * 6
      lPos[lb + 3] = lPos[lb]; lPos[lb + 4] = lPos[lb + 1]; lPos[lb + 5] = lPos[lb + 2]
      for (let i = 0; i < NP; i++) {
        const a = (h * NP + i) * 6
        lPos[a + 3] = lPos[a] + (lPos[a + 3] - lPos[a]) * lineEnv
        lPos[a + 4] = lPos[a + 1] + (lPos[a + 4] - lPos[a + 1]) * lineEnv
        lPos[a + 5] = lPos[a + 2] + (lPos[a + 5] - lPos[a + 2]) * lineEnv
      }
      // lampo al centro quando la forma si completa e quando si dissolve
      const fl = Math.exp(-Math.pow((p - 0.5) / 0.05, 2)) + 1.3 * Math.exp(-Math.pow((p - 0.76) / 0.035, 2))
      hubPos[h * 3] = hx + nx * 0.05; hubPos[h * 3 + 1] = hy + ny * 0.05; hubPos[h * 3 + 2] = hz + nz * 0.05
      hubSize[h] = 0.012 + fl * 0.035
    }

    let ramp = 0
    const geoRib = ribbons.geometry.attributes.position, geoPts = pts.geometry.attributes, geoLin = shapeLines.geometry.attributes.position
    const geoHub = hubPts.geometry.attributes
    function update(dt, t) {
      ramp = dt > 0 ? Math.min(1, ramp + dt / 0.45) : 1
      const e = sm(ramp)
      // la tavolozza scorre lentamente: viola, blu, magenta, verde acqua, arancio
      look.hueShift = 0.01 + 0.06 * Math.sin((TAU * t) / 34) + 0.035 * Math.sin((TAU * t) / 13 + 1.3)
      ribMat.uniforms.uOpacity.value = 1.0 * e
      linMat.uniforms.uOpacity.value = 0.9 * e
      ptMat.uniforms.uGlow.value = 0.85 * e
      hubPts.material.uniforms.uGlow.value = 1.0 * e
      for (let k = 0; k < NR; k++) updateRibbon(k, t)
      for (let h = 0; h < NH; h++) updateHub(h, t)
      geoRib.needsUpdate = true
      geoPts.position.needsUpdate = true; geoPts.aSize.needsUpdate = true
      geoLin.needsUpdate = true
      geoHub.position.needsUpdate = true; geoHub.aSize.needsUpdate = true
    }
    update(0, 0)
    ramp = 0
    return { update, dispose() {} }
  },
}
