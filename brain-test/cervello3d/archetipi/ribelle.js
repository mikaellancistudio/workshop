// Il Ribelle: schegge e aghi che sfondano la superficie (soprattutto da un lato), fulmini spezzati che cambiano
// a scatti, "glitch" a fasce orizzontali spostate con copie divise in due colori, crepe che attraversano
// la superficie. Aspetto caldo e aggressivo (arancio/rosso-viola), niente curve morbide: tagli netti.
// Tutto è funzione pura di simTime (stesso tempo = stessa immagine); niente allocazioni per frame.
const hash = (a, b, c = 0) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + 17.3) * 43758.5453; return x - Math.floor(x) }
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }

const POOL = 3200
const NSP = 84          // aghi
const NB = 8            // fulmini
const BSEG = 16, FSEG = 6
const NDASH = 1500      // trattini del glitch (due copie ciascuno)
const NCR = 10          // crepe
const NBAND = 3

export default {
  id: 'ribelle',
  label: 'Il Ribelle',
  create(ctx) {
    const { look, shared, kit, sampleSurface, bbox } = ctx
    look.hueShift = -0.03
    look.surfaceOpacity = 0.55; look.filamentOpacity = 1.0; look.neuronGlow = 1.5
    look.pulseSpeed = 1.6; look.pulseDensity = 1.3; look.pulseBright = 1.1; look.pulseTrail = 0.8; look.burstRate = 3
    look.bloom = 0.7; look.rimBoost = 1.5

    // punti sulla superficie
    const r0 = kit.rng(66013), o = {}
    const pool = new Float32Array(POOL * 6)
    for (let i = 0; i < POOL; i++) { sampleSurface(r0, o); pool.set([o.x, o.y, o.z, o.nx, o.ny, o.nz], i * 6) }
    const D = [0.55, 0.5, 0.35]; { const l = Math.hypot(...D); D[0] /= l; D[1] /= l; D[2] /= l }

    // ---------- AGHI / SCHEGGE ----------
    const sp = []
    for (let tries = 0; sp.length < NSP && tries < 20000; tries++) {
      const i = Math.floor(r0() * POOL) * 6
      const px = pool[i], py = pool[i + 1], pz = pool[i + 2], pl = Math.hypot(px, py, pz) || 1
      const cs = (px * D[0] + py * D[1] + pz * D[2]) / pl
      const w = 0.1 + 0.9 * Math.exp(-(1 - cs) / 0.22)   // asimmetrico: più aghi dal lato D
      if (r0() > w) continue
      const nx = pool[i + 3], ny = pool[i + 4], nz = pool[i + 5]
      let dx = nx * 0.8 + D[0] * 0.25 + (r0() - 0.5) * 0.9, dy = ny * 0.8 + D[1] * 0.25 + (r0() - 0.5) * 0.9, dz = nz * 0.8 + D[2] * 0.25 + (r0() - 0.5) * 0.9
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl
      // tangente perpendicolare alla direzione
      let tx = dy * 0.3 - dz * 0.9, ty = dz * 0.5 - dx * 0.3, tz = dx * 0.9 - dy * 0.5
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl
      const k = sp.length
      sp.push({ b: [px, py, pz], d: [dx, dy, dz], t: [tx, ty, tz], L: 0.1 + Math.pow(hash(k, 1), 2.2) * 0.65 * (0.4 + 0.6 * Math.max(0, cs)), w: 0.01 + hash(k, 2) * 0.03,
        T: 2.4 + hash(k, 3) * 3.6, off: hash(k, 4) * 10, orange: hash(k, 5) < 0.72 })
    }
    const nS = sp.length
    const spPos = new Float32Array(nS * 8 * 3), spInt = new Float32Array(nS * 8), spAcc = new Float32Array(nS * 8), spMix = new Float32Array(nS * 8)
    for (let k = 0; k < nS; k++) {
      // vertici: 0..1 spigolo A, 2..3 spigolo B, 4..5 cresta, 6..7 base. pari = base, dispari = punta (tranne la base)
      const S = sp[k]
      for (let v = 0; v < 8; v++) {
        const tip = v < 6 && v % 2 === 1
        spInt[k * 8 + v] = tip ? 2.0 : 0.7
        spAcc[k * 8 + v] = S.orange ? (tip ? 1 : 0.45) : 0
        spMix[k * 8 + v] = S.orange ? 0.5 : 0.9
      }
    }
    const spMat = kit.glowLineMaterial(shared, { opacity: 1, shimmer: 0.05 })
    const spikes = ctx.add(kit.glowLines(shared, spPos, { material: spMat, int: spInt, acc: spAcc, mix: spMix, seed: 5 }))

    // ---------- FULMINI ----------
    const bolt = []
    for (let b = 0; b < NB; b++) bolt.push({ T: 0.5 + hash(b, 11) * 0.9, off: hash(b, 12) * 5, dur: 0.1 + hash(b, 13) * 0.14, e: -1e9, A: [0, 0, 0], B: [0, 0, 0], blue: b % 3 === 2, m: 3 + Math.floor(hash(b, 14) * 8) })
    const BS1 = BSEG + FSEG, bSeg = BS1 * 2   // due copie sfalsate: sembra più spesso
    const bPos = new Float32Array(NB * bSeg * 2 * 3)
    const bAcc = new Float32Array(NB * bSeg * 2), bMix = new Float32Array(NB * bSeg * 2), bInt = new Float32Array(NB * bSeg * 2)
    for (let b = 0; b < NB; b++) for (let v = 0; v < bSeg * 2; v++) {
      const i = b * bSeg * 2 + v
      bAcc[i] = bolt[b].blue ? 0 : 0.85; bMix[i] = bolt[b].blue ? 0.8 : 0.3; bInt[i] = 2.4
    }
    const bMat = kit.glowLineMaterial(shared, { opacity: 1, shimmer: 0 })
    const bolts = ctx.add(kit.glowLines(shared, bPos, { material: bMat, int: bInt, acc: bAcc, mix: bMix, seed: 6 }))
    const pts = new Float32Array((BSEG + 1) * 3)
    function updateBolt(b, t) {
      const B = bolt[b], u = (t + B.off) / B.T, e = Math.floor(u), p = (u - e) * B.T
      const base = b * bSeg * 6
      let on = p < B.dur
      if (on) { const f = Math.floor(p * 40); if (hash(b, e, f) < 0.28) on = false }   // sfarfallio a scatti
      if (!on) { bPos.fill(0, base, base + bSeg * 6); return }
      if (B.e !== e) {
        B.e = e
        const ia = Math.floor(hash(b * 3.3, e) * POOL) * 6
        let ib = Math.floor(hash(b * 5.1 + 2, e) * POOL) * 6
        for (let tr = 0; tr < 60; tr++) {
          const d = Math.hypot(pool[ia] - pool[ib], pool[ia + 1] - pool[ib + 1], pool[ia + 2] - pool[ib + 2])
          if (d > 0.4 && d < 1.2) break
          ib = (ib + 6) % (POOL * 6)
        }
        for (let c = 0; c < 3; c++) { B.A[c] = pool[ia + c]; B.B[c] = pool[ib + c] }
        B.nA = [pool[ia + 3], pool[ia + 4], pool[ia + 5]]
      }
      const A = B.A, Bp = B.B
      const ex = Bp[0] - A[0], ey = Bp[1] - A[1], ez = Bp[2] - A[2], el = Math.hypot(ex, ey, ez) || 1
      const mx = (A[0] + Bp[0]) / 2, my = (A[1] + Bp[1]) / 2, mz = (A[2] + Bp[2]) / 2, ml = Math.hypot(mx, my, mz) || 1
      const ox = mx / ml, oy = my / ml, oz = mz / ml
      // perpendicolari alla corda
      let ux = ey * oz - ez * oy, uy = ez * ox - ex * oz, uz = ex * oy - ey * ox
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul
      const amp = 0.09 * el
      for (let i = 0; i <= BSEG; i++) {
        const s = i / BSEG, env = Math.sin(Math.PI * s)
        const j1 = (hash(b + 7, e, i) - 0.5) * 2 * amp * env, j2 = (hash(b + 9, e, i + 50) - 0.5) * 2 * amp * env
        const lift = (0.12 + 0.14 * hash(b, e, 99)) * env * el
        pts[i * 3] = A[0] + ex * s + ox * (lift + j2) + ux * j1
        pts[i * 3 + 1] = A[1] + ey * s + oy * (lift + j2) + uy * j1
        pts[i * 3 + 2] = A[2] + ez * s + oz * (lift + j2) + uz * j1
      }
      const sh = 0.006 * (1 + (hash(b, e, 3) - 0.5))
      for (let i = 0; i < BSEG; i++) for (let c = 0; c < 2; c++) {
        const k = base + (c * BS1 + i) * 6, off = c ? sh : 0
        bPos[k] = pts[i * 3] + off; bPos[k + 1] = pts[i * 3 + 1] + off; bPos[k + 2] = pts[i * 3 + 2]
        bPos[k + 3] = pts[(i + 1) * 3] + off; bPos[k + 4] = pts[(i + 1) * 3 + 1] + off; bPos[k + 5] = pts[(i + 1) * 3 + 2]
      }
      // biforcazione
      const m = B.m
      let fx = pts[m * 3], fy = pts[m * 3 + 1], fz = pts[m * 3 + 2]
      const ang = hash(b, e, 77) * 6.283, ca = Math.cos(ang), sa = Math.sin(ang)
      const dx0 = (ux * ca + ox * sa), dy0 = (uy * ca + oy * sa), dz0 = (uz * ca + oz * sa)
      for (let i = 0; i < FSEG; i++) {
        const st = 0.07 * (1 - i / (FSEG + 1)) * el * 0.6 + 0.01
        const jx = (hash(b, e, 120 + i) - 0.5) * 0.9, jy = (hash(b, e, 140 + i) - 0.5) * 0.9, jz = (hash(b, e, 160 + i) - 0.5) * 0.9
        const nxp = fx + (dx0 + jx) * st * 2.2, nyp = fy + (dy0 + jy) * st * 2.2, nzp = fz + (dz0 + jz) * st * 2.2
        for (let c = 0; c < 2; c++) {
          const k = base + (c * BS1 + BSEG + i) * 6, off = c ? sh : 0
          bPos[k] = fx + off; bPos[k + 1] = fy + off; bPos[k + 2] = fz
          bPos[k + 3] = nxp + off; bPos[k + 4] = nyp + off; bPos[k + 5] = nzp
        }
        fx = nxp; fy = nyp; fz = nzp
      }
    }

    // ---------- GLITCH: fasce spostate, con copie in due colori ----------
    const y0 = bbox.min.y, y1 = bbox.max.y
    const dash = new Float32Array(NDASH * 4)   // y, hl (mezza lunghezza), angolo-seme, spazio
    const dPos = new Float32Array(NDASH * 2 * 2 * 3)
    const dAcc = new Float32Array(NDASH * 4), dMix = new Float32Array(NDASH * 4), dInt = new Float32Array(NDASH * 4)
    const dp = []
    for (let i = 0; i < NDASH; i++) {
      const j = Math.floor(r0() * POOL) * 6
      dp.push(pool[j], pool[j + 1], pool[j + 2])
      dash[i * 4 + 1] = 0.03 + Math.pow(hash(i, 21), 2) * 0.16
    }
    for (let i = 0; i < NDASH; i++) for (let c = 0; c < 2; c++) for (let e = 0; e < 2; e++) {
      const v = (i * 2 + c) * 2 + e
      dAcc[v] = c ? 0.9 : 0; dMix[v] = c ? 0.3 : 0.9; dInt[v] = c ? 1.7 : 1.4
    }
    const dMat = kit.glowLineMaterial(shared, { opacity: 0.9, shimmer: 0 })
    const dashes = ctx.add(kit.glowLines(shared, dPos, { material: dMat, int: dInt, acc: dAcc, mix: dMix, seed: 7 }))
    const bandY = new Float32Array(NBAND), bandH = new Float32Array(NBAND), bandDx = new Float32Array(NBAND), bandOn = new Uint8Array(NBAND)
    const cz = Math.cos(40 * Math.PI / 180), sz = -Math.sin(40 * Math.PI / 180)   // "orizzontale" per la camera canonica
    function updateGlitch(t) {
      // a ondate: ~1.4 s di ciclo, attivo nel primo terzo; dentro, passi di 0.08 s
      const E = Math.floor(t / 1.4), ph = t / 1.4 - E
      const active = ph < 0.36 && hash(E, 31) < 0.75
      const step = Math.floor(t / 0.08)
      for (let b = 0; b < NBAND; b++) {
        bandOn[b] = active && hash(step, b, 32) < 0.8 ? 1 : 0
        bandY[b] = y0 + (y1 - y0) * (0.1 + 0.8 * hash(E, b, 33) + (hash(step, b, 34) - 0.5) * 0.06)
        bandH[b] = 0.04 + hash(E, b, 35) * 0.1
        bandDx[b] = (hash(step, b, 36) < 0.5 ? -1 : 1) * (0.06 + hash(step, b, 37) * 0.22)
      }
      for (let i = 0; i < NDASH; i++) {
        const py = dp[i * 3 + 1]
        let dx = 0, on = false
        for (let b = 0; b < NBAND; b++) if (bandOn[b] && Math.abs(py - bandY[b]) < bandH[b] * 0.5) { on = true; dx = bandDx[b] }
        const hl = dash[i * 4 + 1]
        for (let c = 0; c < 2; c++) {
          const k = (i * 2 + c) * 6
          if (!on) { dPos[k] = dPos[k + 1] = dPos[k + 2] = dPos[k + 3] = dPos[k + 4] = dPos[k + 5] = 0; continue }
          const sh = dx + (c ? 0.03 : -0.03)
          const cx = dp[i * 3] + cz * sh, cy = py, cw = dp[i * 3 + 2] + sz * sh
          dPos[k] = cx - cz * hl; dPos[k + 1] = cy; dPos[k + 2] = cw - sz * hl
          dPos[k + 3] = cx + cz * hl; dPos[k + 4] = cy; dPos[k + 5] = cw + sz * hl
        }
      }
    }

    // ---------- CREPE sulla superficie ----------
    const crPos = []
    for (let c = 0; c < NCR; c++) {
      let cur = Math.floor(r0() * POOL), px = pool[cur * 6], py = pool[cur * 6 + 1], pz = pool[cur * 6 + 2]
      let dx = r0() - 0.5, dy = r0() - 0.5, dz = r0() - 0.5
      const nsteps = 14 + Math.floor(r0() * 16)
      const pts2 = [[px + pool[cur * 6 + 3] * 0.01, py + pool[cur * 6 + 4] * 0.01, pz + pool[cur * 6 + 5] * 0.01]]
      for (let s = 0; s < nsteps; s++) {
        let best = -1, bs = -1e9
        for (let j = 0; j < POOL; j++) {
          const qx = pool[j * 6] - px, qy = pool[j * 6 + 1] - py, qz = pool[j * 6 + 2] - pz
          const d = Math.hypot(qx, qy, qz)
          if (d < 0.05 || d > 0.11) continue
          const dl = Math.hypot(dx, dy, dz) || 1
          const sc = (qx * dx + qy * dy + qz * dz) / (d * dl) + (r0() - 0.5) * 0.9
          if (sc > bs) { bs = sc; best = j }
        }
        if (best < 0) break
        dx = pool[best * 6] - px; dy = pool[best * 6 + 1] - py; dz = pool[best * 6 + 2] - pz
        px = pool[best * 6]; py = pool[best * 6 + 1]; pz = pool[best * 6 + 2]
        pts2.push([px + pool[best * 6 + 3] * 0.012, py + pool[best * 6 + 4] * 0.012, pz + pool[best * 6 + 5] * 0.012])
      }
      for (let i = 0; i < pts2.length - 1; i++) crPos.push(...pts2[i], ...pts2[i + 1])
    }
    const nCr = crPos.length / 3
    const crAcc = new Float32Array(nCr).fill(0.9), crInt = new Float32Array(nCr)
    for (let i = 0; i < nCr; i++) crInt[i] = 1.6 + 0.8 * hash(i >> 1, 5)
    const crMat = kit.glowLineMaterial(shared, { opacity: 0.7, shimmer: 0.3 })
    ctx.add(kit.glowLines(shared, crPos, { material: crMat, acc: crAcc, int: crInt, mix: 0.2, seed: 8 }))

    // ---------- aggiornamento ----------
    let ramp = 0
    const spG = spikes.geometry.attributes.position, bG = bolts.geometry.attributes.position, dG = dashes.geometry.attributes.position
    function updateSpikes(t) {
      for (let k = 0; k < nS; k++) {
        const S = sp[k], u = (t + S.off) / S.T, p = u - Math.floor(u), e = Math.floor(u)
        let f
        if (p < 0.07) { const q = p / 0.07; f = (1 - Math.pow(1 - q, 3)) * 1.12 }   // sfonda: scatto veloce con sovraelongazione
        else if (p < 0.12) f = 1.12 - 0.12 * ((p - 0.07) / 0.05)
        else if (p < 0.72) f = hash(k, e, Math.floor(t * 8)) < 0.12 ? 0.68 : 1              // taglio netto a scatti
        else if (p < 0.8) f = 1 - sm((p - 0.72) / 0.08)
        else f = 0
        const len = S.L * f, b = S.b, d = S.d, tt = S.t, w = S.w * (f > 0 ? 1 : 0)
        const tx = b[0] + d[0] * len, ty = b[1] + d[1] * len, tz = b[2] + d[2] * len
        const a = k * 24
        // A: base+t -> punta; B: base-t -> punta; cresta: base -> punta; base: +t -> -t
        spPos[a] = b[0] + tt[0] * w; spPos[a + 1] = b[1] + tt[1] * w; spPos[a + 2] = b[2] + tt[2] * w
        spPos[a + 3] = tx; spPos[a + 4] = ty; spPos[a + 5] = tz
        spPos[a + 6] = b[0] - tt[0] * w; spPos[a + 7] = b[1] - tt[1] * w; spPos[a + 8] = b[2] - tt[2] * w
        spPos[a + 9] = tx; spPos[a + 10] = ty; spPos[a + 11] = tz
        spPos[a + 12] = b[0]; spPos[a + 13] = b[1]; spPos[a + 14] = b[2]
        spPos[a + 15] = tx; spPos[a + 16] = ty; spPos[a + 17] = tz
        spPos[a + 18] = b[0] + tt[0] * w; spPos[a + 19] = b[1] + tt[1] * w; spPos[a + 20] = b[2] + tt[2] * w
        spPos[a + 21] = b[0] - tt[0] * w; spPos[a + 22] = b[1] - tt[1] * w; spPos[a + 23] = b[2] - tt[2] * w
      }
    }
    function update(dt, t) {
      ramp = dt > 0 ? Math.min(1, ramp + dt / 0.4) : 1
      const e = sm(ramp)
      // lampi di bagliore a scatti
      const st = Math.floor(t * 9)
      look.bloom = 0.7 + (hash(st, 41) < 0.12 ? 0.3 : 0)
      spMat.uniforms.uOpacity.value = 0.9 * e
      bMat.uniforms.uOpacity.value = 1.1 * e
      dMat.uniforms.uOpacity.value = 0.8 * e
      crMat.uniforms.uOpacity.value = (0.6 + 0.6 * (hash(Math.floor(t * 5), 42) < 0.3 ? 1 : 0.2)) * e
      updateSpikes(t)
      for (let b = 0; b < NB; b++) updateBolt(b, t)
      updateGlitch(t)
      spG.needsUpdate = true; bG.needsUpdate = true; dG.needsUpdate = true
    }
    update(0, 0)
    ramp = 0
    return { update, dispose() {} }
  },
}
