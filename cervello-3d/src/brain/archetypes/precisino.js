// Il Precisino: un cervello progettato al millimetro. Griglie di costruzione, staffe del riquadro, quote con
// tacche, goniometro sul piano, piano di simmetria con punti di controllo specchiati, mirino su ogni punto.
// Tutto simmetrico e ritmico; impulsi lenti e ordinati. Lo stato è funzione del solo simTime (piano di scansione).
const TAU = Math.PI * 2

export default {
  id: 'precisino',
  label: "Il Precisino",
  create(ctx) {
    const { look, kit, shared, bbox, brainRadius } = ctx
    const sampleSurface = ctx.sampleSurface

    // --- aspetto del cervello: freddo, ordinato, poco "peloso" ---
    look.hueShift = -0.06
    look.pulseSpeed = 0.55
    look.pulseDensity = 1.5
    look.pulseTrail = 0.9
    look.burstRate = 0.25
    look.filamentOpacity = 0.5
    look.filamentAmount = 0.7
    look.dendrites = 0
    look.neuronGlow = 0.6
    look.bloom = 0.85
    look.pulseBright = 0.85
    look.surfaceOpacity = 0.8

    // misure del riquadro (con un piccolo margine)
    const bx = bbox.max.x, by = bbox.max.y, bz = bbox.max.z
    const ex = bx + 0.05, ey = by + 0.05, ez = bz + 0.04
    const floorY = -ey

    // --- accumulo dei segmenti ---
    const P = [], INT = [], MIX = [], ACC = []
    const seg = (ax, ay, az, bx_, by_, bz_, i = 0.6, mix = 0.6, acc = 0, i2 = i) => {
      P.push(ax, ay, az, bx_, by_, bz_); INT.push(i, i2); MIX.push(mix, mix); ACC.push(acc, acc)
    }
    // linea con intensità che sfuma alle estremità (griglie): n pezzi
    const fadeLine = (ax, ay, az, bx_, by_, bz_, base, n = 6, mix = 0.55) => {
      const prof = (u) => base * (0.12 + 0.88 * Math.sin(Math.PI * u))
      for (let k = 0; k < n; k++) {
        const u0 = k / n, u1 = (k + 1) / n
        seg(ax + (bx_ - ax) * u0, ay + (by_ - ay) * u0, az + (bz_ - az) * u0, ax + (bx_ - ax) * u1, ay + (by_ - ay) * u1, az + (bz_ - az) * u1, prof(u0), mix, 0, prof(u1))
      }
    }
    // tratteggio punto-linea (assi di simmetria)
    const dashDot = (ax, ay, az, bx_, by_, bz_, i, acc) => {
      const L = Math.hypot(bx_ - ax, by_ - ay, bz_ - az), dx = (bx_ - ax) / L, dy = (by_ - ay) / L, dz = (bz_ - az) / L
      const pat = [0.15, 0.035, 0.012, 0.035]
      let s = 0, k = 0
      while (s < L) {
        const len = Math.min(pat[k % 4], L - s)
        if (k % 2 === 0) seg(ax + dx * s, ay + dy * s, az + dz * s, ax + dx * (s + len), ay + dy * (s + len), az + dz * (s + len), i, 0.5, acc)
        s += pat[k % 4]; k++
      }
    }
    // cerchio con tacche, in un piano: pt(angolo, raggio) -> [x,y,z]
    const ringWithTicks = (pt, r, segs, tick5, i, tickEvery, acc45 = 0.8) => {
      for (let k = 0; k < segs; k++) {
        const a = pt(k / segs * TAU, r), b = pt((k + 1) / segs * TAU, r)
        seg(a[0], a[1], a[2], b[0], b[1], b[2], i, 0.6)
      }
      const n = Math.round(360 / tick5)
      for (let k = 0; k < n; k++) {
        const deg = k * tick5
        const len = deg % 45 === 0 ? 0.09 : deg % 15 === 0 ? 0.05 : 0.025
        const a = pt(deg / 360 * TAU, r), b = pt(deg / 360 * TAU, r + len)
        seg(a[0], a[1], a[2], b[0], b[1], b[2], i * (deg % 45 === 0 ? 1.2 : 0.8), 0.6, deg % 90 === 0 ? acc45 : 0)
      }
    }

    // 1) staffe d'angolo del riquadro
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const L = 0.2, cx = sx * ex, cy = sy * ey, cz = sz * ez
      seg(cx, cy, cz, cx - sx * L, cy, cz, 0.95); seg(cx, cy, cz, cx, cy - sy * L, cz, 0.95); seg(cx, cy, cz, cx, cy, cz - sz * L, 0.95)
    }

    // 2) griglia sul pavimento (passo 0.2) con bordi che sfumano
    const gx = ex * 1.3, gz = ez * 1.1
    for (let k = -6; k <= 6; k++) {
      fadeLine(-gx, floorY, k * 0.2, gx, floorY, k * 0.2, k === 0 ? 0.55 : 0.26)
      fadeLine(k * 0.2, floorY, -gz, k * 0.2, floorY, gz, k === 0 ? 0.55 : 0.26)
    }

    // 3) piano sagittale (x = 0): cornice, griglia tenue, assi di simmetria
    const sy0 = ey * 1.12, sz0 = ez * 1.12
    seg(0, -sy0, -sz0, 0, sy0, -sz0, 0.5); seg(0, sy0, -sz0, 0, sy0, sz0, 0.5); seg(0, sy0, sz0, 0, -sy0, sz0, 0.5); seg(0, -sy0, sz0, 0, -sy0, -sz0, 0.5)
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue
      fadeLine(0, k * 0.2, -sz0, 0, k * 0.2, sz0, 0.1, 6)
      fadeLine(0, -sy0, k * 0.2, 0, sy0, k * 0.2, 0.1, 6)
    }
    dashDot(0, -sy0 * 1.08, 0, 0, sy0 * 1.08, 0, 0.9, 0.55)
    dashDot(0, 0, -sz0 * 1.08, 0, 0, sz0 * 1.08, 0.9, 0.55)
    // asse orizzontale nel piano trasversale (x), più tenue
    dashDot(-ex * 1.15, 0, 0, ex * 1.15, 0, 0, 0.4, 0)

    // 4) goniometro sul pavimento + cerchio guida nel piano sagittale
    ringWithTicks((a, r) => [Math.cos(a) * r, floorY, Math.sin(a) * r], 1.08, 120, 5, 0.6, 15)
    for (let k = 0; k < 120; k++) {
      const a = k / 120 * TAU, b = (k + 1) / 120 * TAU
      seg(Math.cos(a) * 0.97, floorY, Math.sin(a) * 0.97, Math.cos(b) * 0.97, floorY, Math.sin(b) * 0.97, 0.22)
    }
    ringWithTicks((a, r) => [0, Math.sin(a) * r + 0.02, Math.cos(a) * r], 1.02, 96, 7.5, 0.4, 15)

    // 5) quote: larghezza (x), profondità (z), altezza (y), attorno all'angolo vicino alla camera
    const dim = (p0, p1, v, i = 0.8) => {
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
      const u = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L, (p1[2] - p0[2]) / L]
      seg(...p0, ...p1, i)
      for (const [pe, s] of [[p0, 1], [p1, -1]]) {
        for (const q of [-1, 1]) seg(...pe, pe[0] + s * u[0] * 0.06 + q * v[0] * 0.02, pe[1] + s * u[1] * 0.06 + q * v[1] * 0.02, pe[2] + s * u[2] * 0.06 + q * v[2] * 0.02, i)
      }
      const n = Math.floor(L / 0.1)
      for (let k = 1; k < n; k++) {
        const t = k * 0.1, big = k % 5 === 0, l = big ? 0.03 : 0.015
        const c = [p0[0] + u[0] * t, p0[1] + u[1] * t, p0[2] + u[2] * t]
        seg(c[0] - v[0] * l, c[1] - v[1] * l, c[2] - v[2] * l, c[0] + v[0] * l, c[1] + v[1] * l, c[2] + v[2] * l, i * 0.8)
      }
    }
    const zd = ez + 0.12, xd = ex + 0.12
    dim([-bx, floorY, zd], [bx, floorY, zd], [0, 0, 1])                      // larghezza
    dim([xd, floorY, -bz], [xd, floorY, bz], [1, 0, 0])                      // profondità
    dim([xd, -by, zd], [xd, by, zd], [1, 0, 0])                              // altezza
    // linee di richiamo (tenui)
    for (const s of [-1, 1]) {
      seg(s * bx, floorY, bz, s * bx, floorY, zd + 0.04, 0.3)
      seg(bx, floorY, s * bz, xd + 0.04, floorY, s * bz, 0.3)
      seg(bx, s * by, bz, xd + 0.04, s * by, zd, 0.3)
    }

    // 6) punti di controllo specchiati sulle due emisferi + mirini, richiami verso il pavimento
    const r = kit.rng(7)
    const tmp = {}
    const cand = []
    for (let k = 0; k < 500; k++) {
      sampleSurface(r, tmp)
      if (Math.abs(tmp.x) < 0.12) continue
      cand.push([Math.abs(tmp.x), tmp.y, tmp.z, Math.abs(tmp.nx), tmp.ny, tmp.nz])
    }
    // punti ben distribuiti (farthest point): ordine deterministico
    const NP = 34
    const chosen = [cand[0]]
    const dmin = new Float32Array(cand.length).fill(1e9)
    while (chosen.length < NP) {
      const c = chosen[chosen.length - 1]
      let best = 0, bd = -1
      for (let i = 0; i < cand.length; i++) {
        const q = cand[i], d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2
        if (d < dmin[i]) dmin[i] = d
        if (dmin[i] > bd) { bd = dmin[i]; best = i }
      }
      chosen.push(cand[best])
    }
    const ptsPos = [], ptsMix = [], ptsSize = []
    chosen.forEach((c, k) => {
      for (const s of [-1, 1]) {
        const x = s * (c[0] + c[3] * 0.012), y = c[1] + c[4] * 0.012, z = c[2] + c[5] * 0.012
        ptsPos.push(x, y, z); ptsMix.push(k % 6 === 0 ? 0.85 : 0.15); ptsSize.push(k % 6 === 0 ? 0.02 : 0.014)
        const h = 0.035
        seg(x - h, y, z, x + h, y, z, 0.7); seg(x, y - h, z, x, y + h, z, 0.7); seg(x, y, z - h, x, y, z + h, 0.7)
        if (k < 12) {
          // richiamo verticale al pavimento e piccolo rombo di riferimento
          seg(x, y, z, x, floorY, z, 0.14, 0.55, 0, 0.3)
          const d = 0.03
          seg(x - d, floorY, z, x, floorY, z + d, 0.6, 0.6, 1); seg(x, floorY, z + d, x + d, floorY, z, 0.6, 0.6, 1)
          seg(x + d, floorY, z, x, floorY, z - d, 0.6, 0.6, 1); seg(x, floorY, z - d, x - d, floorY, z, 0.6, 0.6, 1)
        }
      }
      // allineamento orizzontale tra i due punti specchiati (solo ogni terzo)
      if (k % 3 === 0) {
        const x = c[0] + c[3] * 0.012, y = c[1] + c[4] * 0.012, z = c[2] + c[5] * 0.012
        seg(-x, y, z, x, y, z, 0.2, 0.6, 0, 0.2)
      }
    })

    // 7) piano di scansione (sezione coronale che scorre piano avanti e indietro)
    const SP = [], SI = []
    const sx0 = ex * 1.05, sy1 = ey * 1.05
    const sseg = (ax, ay, bx_, by_, i) => { SP.push(ax, ay, 0, bx_, by_, 0); SI.push(i, i) }
    sseg(-sx0, -sy1, sx0, -sy1, 0.9); sseg(sx0, -sy1, sx0, sy1, 0.9); sseg(sx0, sy1, -sx0, sy1, 0.9); sseg(-sx0, sy1, -sx0, -sy1, 0.9)
    for (let k = -4; k <= 4; k++) {
      sseg(-sx0, k * 0.2, -sx0 + 0.04, k * 0.2, 0.9); sseg(sx0, k * 0.2, sx0 - 0.04, k * 0.2, 0.9)
      sseg(k * 0.2, -sy1, k * 0.2, -sy1 + 0.04, 0.9); sseg(k * 0.2, sy1, k * 0.2, sy1 - 0.04, 0.9)
    }
    sseg(-sx0, 0, sx0, 0, 0.35); sseg(0, -sy1, 0, sy1, 0.35)

    // --- creazione degli oggetti ---
    const lineMat = kit.glowLineMaterial(shared, { opacity: 0, shimmer: 0 })
    ctx.add(kit.glowLines(shared, P, { material: lineMat, mix: MIX, acc: ACC, int: INT }))
    const scanMat = kit.glowLineMaterial(shared, { opacity: 0, shimmer: 0 })
    const scan = ctx.add(kit.glowLines(shared, SP, { material: scanMat, mix: 0.9, acc: 0.8, int: SI }))
    const pointMat = kit.glowPointsMaterial(shared, { glow: 0, twinkle: false })
    ctx.add(kit.glowPoints(shared, ptsPos, { material: pointMat, size: ptsSize, mix: ptsMix, seed: 3 }))

    // etichette numeriche (cifre in stile quota) con l'atlante di caratteri
    const atlas = kit.createGlyphAtlas({ chars: '0123456789.°Ø', cell: 64, font: '600 42px monospace' })
    ctx.onDispose(() => atlas.dispose())
    const gp = [], gg = [], gm = []
    const label = (str, cx, cy, cz, accent = 0.15) => {
      const sp = 0.05
      ;[...str].forEach((ch, i) => { gp.push(cx + (i - (str.length - 1) / 2) * sp, cy, cz); gg.push(atlas.chars.indexOf(ch)); gm.push(accent) })
    }
    label((2 * bx * 100).toFixed(1), 0, floorY + 0.001, zd + 0.1)
    label((2 * bz * 100).toFixed(1), xd + 0.17, floorY, 0)
    label((2 * by * 100).toFixed(1), xd + 0.17, 0, zd)
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const a = deg / 360 * TAU
      label(String(deg) + '°', Math.cos(a) * 1.27, floorY, Math.sin(a) * 1.27, deg % 90 === 0 ? 0.85 : 0.15)
    }
    const glyphMat = kit.glyphPointsMaterial(shared, atlas, { glow: 0 })
    ctx.add(kit.glyphPoints(shared, atlas, gp, { material: glyphMat, glyph: gg, mix: gm, size: 0.05, seed: 9 }))

    let ramp = 0
    const AMP = bz * 0.92
    const api = {
      update(dt, simTime) {
        ramp = dt === 0 ? 1 : Math.min(1, ramp + dt / 0.5)
        lineMat.uniforms.uOpacity.value = 1.5 * ramp
        scanMat.uniforms.uOpacity.value = 1.5 * ramp
        pointMat.uniforms.uGlow.value = 1.3 * ramp
        glyphMat.uniforms.uGlow.value = 1.2 * ramp
        // scansione lenta e regolare (periodo 24 s)
        scan.position.z = AMP * Math.sin(simTime * TAU / 24)
      },
      dispose() {},
    }
    return api
  },
}
