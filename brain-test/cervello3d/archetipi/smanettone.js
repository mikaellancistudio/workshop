// Lo Smanettone: il cervello aperto, smontato e riconfigurato. Tutto in linee sottili luminose:
// ingranaggi che girano in coppia, sportelli di accesso che si aprono, microchip con piste da circuito
// e luci che corrono sulle piste, pistoni con biella e manovella, pannelli "esplosi" e anelli dentati in orbita.
// Tavolozza: acciaio/ciano con accenti arancio sulle parti attive. Stato = funzione pura di simTime.
const TAU = Math.PI * 2
const C0 = [0, 0.2, 0]            // centro approssimato degli emisferi
const AX = [0.76, 0.6, 0.95]      // semiassi approssimati

export default {
  id: 'smanettone',
  label: 'Lo Smanettone',
  create(ctx) {
    const { THREE, kit, shared, look } = ctx
    const { Vector3, Group, Quaternion, Matrix4, Color } = THREE
    const R = ctx.rng(707)

    // ---- look: struttura in vista, wireframe parziale, impulsi più nervosi, tavolozza fredda ----
    look.hueShift = -0.085
    look.surfaceOpacity = 0.4
    look.wireframe = 0.3
    look.filamentOpacity = 0.3
    look.dendrites = 0.15
    look.pulseSpeed = 1.5
    look.pulseDensity = 0.7
    look.pulseTrail = 0.8
    look.pulseBright = 0.8
    look.burstRate = 1.4
    look.bloom = 0.65
    look.rimBoost = 1.0

    // ---- materiali con tavolozza propria (acciaio, ciano, arancio) e dissolvenza d'ingresso ----
    const steel = '#6aa8ff', cyan = '#3fe3ff', orange = '#ff9a2a'
    const mats = []
    const lineMat = (op, dyn) => {
      const m = kit.glowLineMaterial(shared, { opacity: op, shimmer: 0.08 })
      m.uniforms.uColA = { value: new Color(steel) }
      m.uniforms.uColB = { value: new Color(cyan) }
      m.uniforms.uAcc = { value: new Color(orange) }
      mats.push({ m, op, dyn: dyn || null, key: 'uOpacity' })
      return m
    }
    const ptsMat = (glow) => {
      const m = kit.glowPointsMaterial(shared, { glow, twinkle: false })
      m.uniforms.uColA = { value: new Color(steel) }
      m.uniforms.uColB = { value: new Color(cyan) }
      m.uniforms.uAcc = { value: new Color(orange) }
      mats.push({ m, op: glow, dyn: null, key: 'uGlow' })
      return m
    }
    const mGear = lineMat(1.05), mPlate = lineMat(0.9), mTrace = lineMat(0.9), mRing = lineMat(0.8), mPanel = lineMat(0.8)
    const mVia = ptsMat(1.5), mRun = ptsMat(2.2)

    // ---- costruttore di linee: coppie di vertici + intensità arancio per vertice ----
    class LB {
      constructor() { this.p = []; this.a = [] }
      seg(x1, y1, z1, x2, y2, z2, acc = 0) { this.p.push(x1, y1, z1, x2, y2, z2); this.a.push(acc, acc) }
      poly(pts, z = 0, closed = false, acc = 0) {
        for (let i = 0; i < pts.length - 1; i++) this.seg(pts[i][0], pts[i][1], z, pts[i + 1][0], pts[i + 1][1], z, acc)
        if (closed) this.seg(pts[pts.length - 1][0], pts[pts.length - 1][1], z, pts[0][0], pts[0][1], z, acc)
      }
      circle(cx, cy, r, n = 20, z = 0, acc = 0) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, b = ((i + 1) / n) * TAU
          this.seg(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, cx + Math.cos(b) * r, cy + Math.sin(b) * r, z, acc)
        }
      }
      rect(x0, y0, x1, y1, z = 0, acc = 0) { this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z, true, acc) }
      hex(cx, cy, r, z = 0, acc = 0) {
        const pts = []
        for (let i = 0; i < 6; i++) pts.push([cx + Math.cos(i * TAU / 6) * r, cy + Math.sin(i * TAU / 6) * r])
        this.poly(pts, z, true, acc)
      }
      build(mat, mix = 0.4, seed = 1) { return kit.glowLines(shared, new Float32Array(this.p), { material: mat, acc: this.a, mix, seed }) }
    }
    const group = (parent) => { const g = new Group(); if (parent) parent.add(g); return g }

    // ---- nuvola di punti della superficie (corteccia) per appoggiare i componenti ----
    const o = {}, rs = ctx.rng(11)
    const cl = { x: [], y: [], z: [], nx: [], ny: [], nz: [] }
    for (let i = 0; i < 9000; i++) {
      ctx.sampleSurface(rs, o)
      if (o.part > 1) continue
      cl.x.push(o.x); cl.y.push(o.y); cl.z.push(o.z); cl.nx.push(o.nx); cl.ny.push(o.ny); cl.nz.push(o.nz)
    }
    const NC = cl.x.length
    // punto sul guscio ellissoidale (phi da +z verso +x, psi latitudine)
    const shell = (phi, psi, k = 1, out = new Vector3()) => out.set(
      AX[0] * k * Math.cos(psi) * Math.sin(phi), C0[1] + AX[1] * k * Math.sin(psi), AX[2] * k * Math.cos(psi) * Math.cos(phi))
    // sito di appoggio piatto: posizione e normale medie attorno al punto più esterno nella direzione data
    function site(phi, psi, rr = 0.2) {
      const d = shell(phi, psi, 1).sub(new Vector3(...C0)).normalize()
      let best = -1, bestR = -1
      for (let i = 0; i < NC; i++) {
        const px = cl.x[i] - C0[0], py = cl.y[i] - C0[1], pz = cl.z[i] - C0[2]
        const l = Math.hypot(px, py, pz)
        if ((px * d.x + py * d.y + pz * d.z) / l > 0.985 && l > bestR) { bestR = l; best = i }
      }
      if (best < 0) best = 0
      const p0 = new Vector3(cl.x[best], cl.y[best], cl.z[best]), n = new Vector3()
      for (let i = 0; i < NC; i++) {
        const dx = cl.x[i] - p0.x, dy = cl.y[i] - p0.y, dz = cl.z[i] - p0.z
        if (dx * dx + dy * dy + dz * dz < rr * rr) n.add(new Vector3(cl.nx[i], cl.ny[i], cl.nz[i]))
      }
      n.normalize()
      let mx = 0
      for (let i = 0; i < NC; i++) {
        const dx = cl.x[i] - p0.x, dy = cl.y[i] - p0.y, dz = cl.z[i] - p0.z
        if (dx * dx + dy * dy + dz * dz < rr * rr) mx = Math.max(mx, dx * n.x + dy * n.y + dz * n.z)
      }
      return { pos: p0.addScaledVector(n, mx + 0.03), n }
    }
    // gruppo orientato con z = normale, y = "su" del cervello
    function frame(s, parent) {
      const g = new Group()
      const z = s.n.clone()
      let x = new Vector3().crossVectors(new Vector3(0, 1, 0), z)
      if (x.lengthSq() < 1e-4) x.set(1, 0, 0)
      x.normalize()
      const y = new Vector3().crossVectors(z, x)
      g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
      g.position.copy(s.pos)
      parent.add(g)
      return g
    }
    const root = new Group()
    ctx.add(root)

    // ================= INGRANAGGI =================
    const MOD = 0.016, TH = 0.03
    function gearGeom(N, mix) {
      const b = new LB(), rp = N * MOD / 2, ri = rp - TH / 2, ro = rp + TH / 2, s = TAU / N
      const poly = []
      for (let k = 0; k < N; k++) {
        const a = k * s
        for (const [r, da] of [[ri, -0.3], [ro, -0.16], [ro, 0.16], [ri, 0.3], [ri, 0.5]]) poly.push([Math.cos(a + da * s) * r, Math.sin(a + da * s) * r])
      }
      b.poly(poly, 0, true)
      b.circle(0, 0, ri * 0.8, 28)
      b.circle(0, 0, rp * 0.24, 14)
      b.circle(0, 0, rp * 0.09, 8)
      const nsp = rp > 0.075 ? 6 : 4
      for (let i = 0; i < nsp; i++) {
        const a = (i / nsp) * TAU + 0.3
        b.seg(Math.cos(a) * rp * 0.24, Math.sin(a) * rp * 0.24, 0, Math.cos(a) * ri * 0.8, Math.sin(a) * ri * 0.8, 0)
        if (rp > 0.085) b.circle(Math.cos(a + TAU / nsp / 2) * rp * 0.52, Math.sin(a + TAU / nsp / 2) * rp * 0.52, rp * 0.1, 8)
      }
      b.seg(rp * 0.09, 0, 0, ri * 0.8, 0, 0, 1)    // segno di riferimento arancio: si vede la rotazione
      b.seg(ri * 0.8, 0, 0, ro, 0, 0, 1)
      return { mesh: b.build(mGear, mix, N), rp, N }
    }
    // catena di ingranaggi: ogni nodo si ingrana col precedente lungo la direzione phiC (locale)
    const gears = []   // { mesh, N, parent, phiC, base }
    function gearTrain(s, nodes, w0, mix) {
      const f = frame(s, root)
      let prev = null
      nodes.forEach((nd, i) => {
        const g = gearGeom(nd.N, mix)
        const rec = { mesh: g.mesh, N: nd.N, parent: prev, phiC: nd.phi || 0, w: i === 0 ? w0 : 0 }
        if (prev) {
          const d = prev.rp + g.rp
          g.mesh.position.set(prev.mesh.position.x + Math.cos(rec.phiC) * d, prev.mesh.position.y + Math.sin(rec.phiC) * d, 0)
        }
        rec.rp = g.rp
        f.add(g.mesh); gears.push(rec); prev = rec
      })
    }
    gearTrain(site(1.05, 0.12), [{ N: 18 }, { N: 11, phi: 0.25 }, { N: 14, phi: -0.75 }, { N: 9, phi: -1.5 }], 0.55, 0.3)
    gearTrain(site(0.35, 0.95), [{ N: 22 }, { N: 12, phi: 1.7 }, { N: 10, phi: 0.5 }], -0.4, 0.55)
    gearTrain(site(-0.55, 0.45), [{ N: 13 }, { N: 8, phi: -0.4 }], 0.8, 0.5)
    gearTrain(site(0.2, -0.28), [{ N: 12 }, { N: 16, phi: 0.2 }], -0.7, 0.2)
    gearTrain(site(-1.9, 0.35), [{ N: 15 }, { N: 10, phi: 0.7 }, { N: 12, phi: -0.6 }], 0.6, 0.4)

    // ================= SPORTELLI DI ACCESSO + MICROCHIP =================
    function chipLines(b, cx, cy, S, pins, z = 0) {
      const h = S / 2
      b.rect(cx - h, cy - h, cx + h, cy + h, z)
      b.rect(cx - h * 0.55, cy - h * 0.55, cx + h * 0.55, cy + h * 0.55, z)
      b.rect(cx - h * 0.2, cy - h * 0.2, cx + h * 0.2, cy + h * 0.2, z, 1)           // nucleo attivo
      b.seg(cx - h, cy + h * 0.55, z, cx - h * 0.55, cy + h, z)                        // smusso pin 1
      const pl = S * 0.2
      for (let i = 0; i < pins; i++) {
        const t = -h * 0.8 + (i / (pins - 1)) * h * 1.6
        b.seg(cx + t, cy + h, z, cx + t, cy + h + pl, z); b.seg(cx + t, cy - h, z, cx + t, cy - h - pl, z)
        b.seg(cx + h, cy + t, z, cx + h + pl, cy + t, z); b.seg(cx - h, cy + t, z, cx - h - pl, cy + t, z)
      }
      // piste dalle punte dei pin: tratto dritto, curva a 45 gradi, tratto dritto, via
      const vias = []
      for (let i = 0; i < pins; i++) {
        const t = -h * 0.8 + (i / (pins - 1)) * h * 1.6, L1 = pl * (0.5 + (i % 3) * 0.35), sg = t >= 0 ? 1 : -1, dd = pl * 0.8
        const y0 = cy + t, x0 = cx + h + pl
        b.poly([[x0, y0], [x0 + L1, y0], [x0 + L1 + dd, y0 + sg * dd], [x0 + L1 + dd + pl, y0 + sg * dd]], z)
        vias.push(x0 + L1 + dd + pl, y0 + sg * dd, z)
        const x1 = cx - h - pl
        b.poly([[x1, y0], [x1 - L1 * 0.7, y0], [x1 - L1 * 0.7 - dd, y0 - sg * dd]], z)
        vias.push(x1 - L1 * 0.7 - dd, y0 - sg * dd, z)
      }
      return vias
    }
    const viaPos = []
    const pushVias = (f, arr) => { const v = new Vector3(); f.updateWorldMatrix(true, false); for (let i = 0; i < arr.length; i += 3) { v.set(arr[i], arr[i + 1], arr[i + 2]); viaLocal.push({ f, x: arr[i], y: arr[i + 1], z: arr[i + 2] }) } }
    const viaLocal = []
    // chip singoli appoggiati sulla superficie
    const chips = [[0.85, -0.5, 0.27, 7], [-0.45, 0.85, 0.22, 6], [1.45, 0.62, 0.2, 5]]
    for (const [ph, ps, S, pins] of chips) {
      const f = frame(site(ph, ps, 0.16), root)
      const b = new LB()
      const v = chipLines(b, 0, 0, S, pins)
      f.add(b.build(mPlate, 0.35, 5))
      pushVias(f, v)
    }
    // sportelli
    const hatches = []
    function hatch(ph, ps, w, h, period, phase, angMax) {
      const f = frame(site(ph, ps, 0.2), root)
      // cornice fissa e apertura
      const bf = new LB()
      bf.rect(-w / 2 - 0.02, -h / 2 - 0.02, w / 2 + 0.02, h / 2 + 0.02)
      bf.rect(-w / 2, -h / 2, w / 2, h / 2)
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { bf.circle(sx * (w / 2 + 0.02), sy * (h / 2 + 0.02), 0.009, 8); bf.hex(sx * (w / 2 + 0.02), sy * (h / 2 + 0.02), 0.014) }
      f.add(bf.build(mPlate, 0.35, 8))
      // interno: chip e piste, intensità legata all'apertura
      const bi = new LB(), mi = lineMat(1.2, (k, open) => k * (0.12 + 0.88 * open))
      const vi = chipLines(bi, 0, 0, Math.min(w, h) * 0.5, 5)
      const inner = bi.build(mi, 0.55, 9)
      f.add(inner)
      const piv = new Group(); piv.position.set(0, -h / 2, 0.005); f.add(piv)
      // pannello: bordo, bordo interno, tratteggio a 45 gradi, bulloni, maniglia, cerniera
      const bp = new LB(), i0 = 0.018
      bp.rect(-w / 2, 0, w / 2, h)
      bp.rect(-w / 2 + i0, i0, w / 2 - i0, h - i0)
      for (let c = -w / 2 - h; c < w / 2; c += 0.045) {
        const xmin = -w / 2 + i0, xmax = w / 2 - i0
        const ys = Math.max(i0, xmin - c), ye = Math.min(h - i0, xmax - c)
        if (ye > ys + 0.01) bp.seg(ys + c, ys, 0, ye + c, ye, 0)   // tratteggio a 45 gradi nel pannello
      }
      for (const sx of [-1, 1]) for (const sy of [0, 1]) { bp.circle(sx * (w / 2 - 0.03), sy === 0 ? 0.03 : h - 0.03, 0.008, 8); bp.hex(sx * (w / 2 - 0.03), sy === 0 ? 0.03 : h - 0.03, 0.013, 0, 1) }
      bp.rect(-0.03, h - 0.055, 0.03, h - 0.04, 0, 1)
      for (const sx of [-1, 1]) bp.rect(sx * w * 0.3 - 0.015, -0.01, sx * w * 0.3 + 0.015, 0.012)
      piv.add(bp.build(mPanel, 0.3, 10))
      pushVias(f, vi)
      hatches.push({ piv, mi, period, phase, angMax })
    }
    hatch(0.45, 0.55, 0.4, 0.3, 9, 0.0, 1.25)
    hatch(1.45, 0.05, 0.36, 0.28, 11, 0.4, 1.2)
    hatch(-0.9, 0.3, 0.34, 0.26, 10, 0.7, 1.15)
    hatch(2.3, 0.45, 0.34, 0.26, 12, 0.2, 1.2)

    // ================= PISTONI CON BIELLA E MANOVELLA =================
    const pistons = []
    function piston(ph, ps, scale, period, phase) {
      const f = frame(site(ph, ps, 0.14), root)
      const pg = new Group(); pg.scale.setScalar(scale); f.add(pg)
      const rc = 0.035, l = 0.12, zc = 0.32, HH = 0.12
      // cilindro fisso: pareti, piastra, anelli, puntoni verso il perno della manovella
      const bh = new LB()
      bh.seg(-0.022, 0, 0, -0.022, 0, 0)
      for (const sx of [-1, 1]) { bh.seg(sx * 0.022, 0, 0, sx * 0.022, 0, HH); bh.seg(sx * 0.022, 0, HH, sx * 0.014, 0, HH); bh.seg(sx * 0.055, 0, 0, sx * 0.055, 0, 0.012) }
      bh.seg(-0.055, 0, 0, 0.055, 0, 0); bh.seg(-0.055, 0, 0.012, 0.055, 0, 0.012)
      for (const z of [0.04, 0.075, 0.105]) bh.seg(-0.022, 0, z, 0.022, 0, z)
      for (const sx of [-1, 1]) { bh.seg(sx * 0.03, 0, HH, sx * 0.06, 0, zc - 0.045); bh.seg(sx * 0.06, 0, zc - 0.045, sx * 0.06, 0, zc + 0.045) }
      bh.seg(-0.06, 0, zc + 0.045, 0.06, 0, zc + 0.045)
      pg.add(bh.build(mPlate, 0.3, 12))
      // asta + testa (si muove)
      const rod = new Group(); pg.add(rod)
      const br = new LB(), rl = 0.16
      br.seg(-0.006, 0, 0, -0.006, 0, rl); br.seg(0.006, 0, 0, 0.006, 0, rl)
      br.seg(-0.018, 0, 0, 0.018, 0, 0); br.seg(-0.018, 0, 0.012, 0.018, 0, 0.012); br.seg(-0.018, 0, 0, -0.018, 0, 0.012); br.seg(0.018, 0, 0, 0.018, 0, 0.012)
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = (i + 1) / 12 * TAU; br.seg(Math.cos(a) * 0.012, 0, rl + Math.sin(a) * 0.012, Math.cos(c) * 0.012, 0, rl + Math.sin(c) * 0.012, 1) }
      rod.add(br.build(mGear, 0.55, 13))
      // biella rigida
      const conn = new Group(); pg.add(conn)
      const bc = new LB()
      bc.seg(-0.004, 0, 0, -0.004, 0, l); bc.seg(0.004, 0, 0, 0.004, 0, l); bc.seg(-0.004, 0, 0, 0.004, 0, 0); bc.seg(-0.004, 0, l, 0.004, 0, l)
      conn.add(bc.build(mGear, 0.55, 14))
      // manovella: ingranaggio piccolo nel piano x-z con perno arancio
      const crank = new Group(); crank.position.set(0, 0, zc); pg.add(crank)
      const cg = gearGeom(10, 0.5).mesh; cg.rotation.x = Math.PI / 2; crank.add(cg)
      const bp = new LB(); bp.circle(0, 0, 0.012, 8, 0, 1)
      // il perno sta a distanza rc dal centro, verso -z
      const pin = new LB(); pin.seg(0, 0, 0, 0, 0, -rc, 1)
      crank.add(pin.build(mGear, 0.9, 15))
      pistons.push({ rod, conn, crank, period, phase, rc, l, zc, rl })
    }
    piston(0.55, 1.15, 1.1, 3.4, 0.0)
    piston(-0.4, 1.2, 1.05, 4.1, 1.3)
    piston(1.6, 0.9, 1.05, 3.8, 2.1)
    piston(-1.25, 0.6, 1.1, 4.6, 0.6)

    // ================= PISTE SULLA SUPERFICIE (bus a 45/90 gradi) =================
    // percorso nel piano (phi, psi) -> vertici sul guscio -> agganciati alla superficie e lisciati
    function offsetPoly(pts, d) {
      const out = []
      for (let i = 0; i < pts.length; i++) {
        const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l] }
        let n1 = i > 0 ? nrm(pts[i - 1], pts[i]) : null, n2 = i < pts.length - 1 ? nrm(pts[i], pts[i + 1]) : null
        if (!n1) n1 = n2; if (!n2) n2 = n1
        let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml
        const k = d / Math.max(0.5, mx * n1[0] + my * n1[1])
        out.push([pts[i][0] + mx * k, pts[i][1] + my * k])
      }
      return out
    }
    const tmp = new Vector3()
    function snap(path) {
      // suddividi in passi corti
      const dense = []
      for (let i = 0; i < path.length - 1; i++) {
        const [a, b] = [path[i], path[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05))
        for (let k = 0; k < n; k++) dense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])
      }
      dense.push(path[path.length - 1])
      let pts = dense.map(([ph, ps]) => {
        shell(ph, ps, 1, tmp)
        // 6 campioni più vicini: media di posizione e normale
        const idx = [], dist = []
        for (let i = 0; i < NC; i++) {
          const d = (cl.x[i] - tmp.x) ** 2 + (cl.y[i] - tmp.y) ** 2 + (cl.z[i] - tmp.z) ** 2
          if (idx.length < 6) { idx.push(i); dist.push(d) } else {
            let w = 0; for (let j = 1; j < 6; j++) if (dist[j] > dist[w]) w = j
            if (d < dist[w]) { idx[w] = i; dist[w] = d }
          }
        }
        const p = new Vector3(), n = new Vector3()
        for (const i of idx) { p.x += cl.x[i]; p.y += cl.y[i]; p.z += cl.z[i]; n.x += cl.nx[i]; n.y += cl.ny[i]; n.z += cl.nz[i] }
        p.multiplyScalar(1 / 6); n.normalize()
        return p.addScaledVector(n, 0.035)
      })
      for (let it = 0; it < 4; it++) pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p : p.clone().multiplyScalar(0.5).addScaledVector(pts[i - 1], 0.25).addScaledVector(pts[i + 1], 0.25))
      return pts
    }
    const traces = []   // { v: Float32Array xyz, cum: Float32Array, len }
    const tb = new LB(), viaTrace = []
    function addTrace(pts) {
      const v = new Float32Array(pts.length * 3), cum = new Float32Array(pts.length)
      pts.forEach((p, i) => { v[i * 3] = p.x; v[i * 3 + 1] = p.y; v[i * 3 + 2] = p.z; if (i) cum[i] = cum[i - 1] + p.distanceTo(pts[i - 1]) })
      for (let i = 0; i < pts.length - 1; i++) tb.seg(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z)
      traces.push({ v, cum, len: cum[pts.length - 1] })
      viaTrace.push(pts[0].x, pts[0].y, pts[0].z, pts[pts.length - 1].x, pts[pts.length - 1].y, pts[pts.length - 1].z)
    }
    function bus(base, lanes, sp = 0.05) {
      for (let k = 0; k < lanes; k++) addTrace(snap(offsetPoly(base, (k - (lanes - 1) / 2) * sp)))
    }
    bus([[0.15, -0.52], [0.7, -0.52], [0.95, -0.27], [1.45, -0.27], [1.45, 0.05], [1.8, 0.4], [2.3, 0.4]], 3)
    bus([[0.1, 0.98], [-0.45, 0.98], [-0.75, 0.68], [-1.35, 0.68], [-1.35, 0.15]], 3)
    bus([[0.95, 0.92], [1.55, 0.92], [1.85, 0.62], [2.4, 0.62]], 2)
    bus([[-0.3, -0.35], [-0.95, -0.35], [-1.25, -0.05], [-1.25, 0.35]], 2)
    bus([[0.55, 0.1], [0.55, 0.45], [0.2, 0.8]], 1)
    root.add(tb.build(mTrace, 0.5, 20))
    const vias = kit.glowPoints(shared, new Float32Array(viaTrace), { material: mVia, size: 0.017, mix: 0.9, seed: 3 })
    root.add(vias)
    // vie dei chip e degli sportelli (in coordinate del mondo-cervello, fissate all'avvio)
    {
      const wp = []
      root.updateMatrixWorld(true)
      const inv = new Matrix4().copy(root.matrixWorld).invert()
      for (const vl of viaLocal) { tmp.set(vl.x, vl.y, vl.z).applyMatrix4(vl.f.matrixWorld).applyMatrix4(inv); wp.push(tmp.x, tmp.y, tmp.z) }
      // le vie degli sportelli sono dentro un gruppo che si muove: qui servono solo i chip fissi, ma tutte sono statiche (cornice)
      root.add(kit.glowPoints(shared, new Float32Array(wp), { material: mVia, size: 0.011, mix: 0.4, seed: 4 }))
    }
    // luci che corrono sulle piste: testa + due code
    const runners = []
    traces.forEach((t, i) => { runners.push({ t, ph: R(), sp: 0.3 + R() * 0.3 }); if (i % 2 === 0) runners.push({ t, ph: R(), sp: 0.22 + R() * 0.25 }) })
    const rp = new Float32Array(runners.length * 3 * 3)
    const rsz = [], rmix = []
    runners.forEach(() => rsz.push(0.034, 0.022, 0.014) && rmix.push(1, 0.8, 0.6))
    const runPts = kit.glowPoints(shared, rp, { material: mRun, size: rsz, mix: rmix, seed: 5 })
    root.add(runPts)
    function placeRunner(rn, d, out, j) {
      const { cum, v } = rn.t, len = rn.t.len
      d = ((d % len) + len) % len
      let i = 1
      while (i < cum.length - 1 && cum[i] < d) i++
      const u = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1])
      for (let k = 0; k < 3; k++) out[j + k] = v[(i - 1) * 3 + k] + (v[i * 3 + k] - v[(i - 1) * 3 + k]) * u
    }

    // ================= ANELLI IN ORBITA E PANNELLI ESPLOSI =================
    // anello dentato (ruota dentata gigante) con bulloni esagonali
    const ringA = new Group(), ringAspin = new Group(); ringA.add(ringAspin)
    {
      const b = new LB(), r0 = 1.07, N = 64, s = TAU / N, pts = []
      for (let k = 0; k < N; k++) for (const [r, da] of [[r0, 0.05], [r0 + 0.035, 0.12], [r0 + 0.035, 0.38], [r0, 0.45]]) pts.push([Math.cos((k + da) * s) * r, Math.sin((k + da) * s) * r])
      b.poly(pts, 0, true)
      b.circle(0, 0, r0 - 0.04, 96); b.circle(0, 0, r0 - 0.055, 96)
      for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; b.seg(Math.cos(a) * (r0 - 0.055), Math.sin(a) * (r0 - 0.055), 0, Math.cos(a) * (r0 - 0.04), Math.sin(a) * (r0 - 0.04), 0) }
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; b.hex(Math.cos(a) * (r0 + 0.075), Math.sin(a) * (r0 + 0.075), 0.034); b.circle(Math.cos(a) * (r0 + 0.075), Math.sin(a) * (r0 + 0.075), 0.015, 8, 0, 1) }
      ringAspin.add(b.build(mRing, 0.3, 30))
      ringA.rotation.set(Math.PI / 2 - 0.55, 0.2, 0.25); ringA.position.set(0, C0[1] - 0.05, 0)
    }
    // anello a scala graduata (meridiano) con cursore arancio
    const ringB = new Group(), ringBspin = new Group(), cursor = new Group(); ringB.add(ringBspin)
    {
      const b = new LB(), r0 = 1.0
      b.circle(0, 0, r0, 120); b.circle(0, 0, r0 - 0.02, 120)
      for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, L = i % 15 === 0 ? 0.07 : i % 5 === 0 ? 0.045 : 0.025; b.seg(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * (r0 + L), Math.sin(a) * (r0 + L), 0) }
      ringBspin.add(b.build(mRing, 0.55, 31))
      const c = new LB(); c.rect(-0.03, r0 - 0.05, 0.03, r0 + 0.1, 0, 1); c.seg(0, r0 + 0.1, 0, 0, r0 + 0.16, 0, 1)
      cursor.add(c.build(mGear, 0.9, 32)); ringB.add(cursor)
      ringB.rotation.set(0, 0.5, 0.25); ringB.position.set(0, C0[1], 0)
    }
    // anello tratteggiato
    const ringC = new Group(), ringCspin = new Group(); ringC.add(ringCspin)
    {
      const b = new LB(), r0 = 1.12
      for (let i = 0; i < 18; i++) { const a0 = i / 18 * TAU, pts = []; for (let k = 0; k <= 6; k++) pts.push([Math.cos(a0 + k * 0.025) * r0, Math.sin(a0 + k * 0.025) * r0]); b.poly(pts, 0, false, i % 6 === 0 ? 1 : 0) }
      ringCspin.add(b.build(mRing, 0.7, 33))
      ringC.rotation.set(Math.PI / 2 + 0.42, -0.3, -0.35); ringC.position.set(0, C0[1] + 0.1, 0)
    }
    root.add(ringA, ringB, ringC)
    // pannelli esplosi: porzioni di guscio staccate, con bordo doppio, rivetti e tiranti
    const patches = []
    function patch(ph, ps, dph, dps, k, amp, period, phase) {
      const g = new Group(); root.add(g)
      const b = new LB(), P = (a, c, kk = k) => shell(a, c, kk, new Vector3())
      const arc = (a0, c0, a1, c1, n, kk) => { const pts = []; for (let i = 0; i <= n; i++) pts.push(P(a0 + (a1 - a0) * i / n, c0 + (c1 - c0) * i / n, kk)); return pts }
      const edges = (i0) => {
        const a0 = ph - dph + i0, a1 = ph + dph - i0, c0 = ps - dps + i0, c1 = ps + dps - i0
        for (const pts of [arc(a0, c0, a1, c0, 14, k), arc(a1, c0, a1, c1, 8, k), arc(a1, c1, a0, c1, 14, k), arc(a0, c1, a0, c0, 8, k)])
          for (let i = 0; i < pts.length - 1; i++) b.seg(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z)
      }
      edges(0); edges(0.05)
      for (const f of [0.33, 0.66]) { const pts = arc(ph - dph + 0.05, ps - dps + 0.1 + (2 * dps - 0.2) * f, ph + dph - 0.05, ps - dps + 0.1 + (2 * dps - 0.2) * f, 12, k); for (let i = 0; i < pts.length - 1; i += 2) if (i + 1 < pts.length) b.seg(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z, f > 0.5 ? 0.0 : 0) }
      // tiranti verso il cervello, tratteggiati
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const a = P(ph + sx * dph, ps + sy * dps, k), c = P(ph + sx * dph, ps + sy * dps, 1.0)
        for (let i = 0; i < 4; i++) { const u0 = i / 4 + 0.04, u1 = i / 4 + 0.17; b.seg(a.x + (c.x - a.x) * u0, a.y + (c.y - a.y) * u0, a.z + (c.z - a.z) * u0, a.x + (c.x - a.x) * u1, a.y + (c.y - a.y) * u1, a.z + (c.z - a.z) * u1) }
      }
      g.add(b.build(mPanel, 0.45, 40 + patches.length))
      const rv = []
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const p = P(ph + sx * (dph - 0.025), ps + sy * (dps - 0.025), k); rv.push(p.x, p.y, p.z) }
      g.add(kit.glowPoints(shared, new Float32Array(rv), { material: mVia, size: 0.012, mix: 0.9, seed: 6 }))
      const dir = shell(ph, ps, 1).sub(new Vector3(...C0)).normalize()
      patches.push({ g, dir, amp, period, phase })
    }
    patch(0.95, 0.35, 0.3, 0.22, 1.17, 0.04, 6, 0)
    patch(-0.25, 0.95, 0.3, 0.2, 1.15, 0.04, 7, 1.1)
    patch(1.7, 0.7, 0.26, 0.2, 1.17, 0.05, 8, 2.2)
    patch(-1.15, 0.1, 0.25, 0.22, 1.17, 0.04, 6.5, 3.3)

    // ---- animazione: funzione pura del tempo ----
    let age = 0
    const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
    const smooth = (x) => sstep(0, 1, x)
    function setT(T, fade) {
      // ingranaggi: angolo del primo + ingranamento esatto con il precedente
      for (const g of gears) {
        if (!g.parent) { g.theta = g.w * T; g.mesh.rotation.z = g.theta; continue }
        const a = g.parent, pc = g.phiC + (a.mesh.rotation.z * 0) // direzione del contatto in locale
        const phi = pc
        g.theta = phi + Math.PI + (TAU / g.N) / 2 - (a.theta - phi) * a.N / g.N
        g.mesh.rotation.z = g.theta
      }
      // sportelli
      for (const h of hatches) {
        const a = 0.5 + 0.5 * Math.sin(TAU * (T / h.period + h.phase))
        const open = sstep(0.3, 0.7, a)
        h.piv.rotation.x = open * h.angMax
        h.open = open
      }
      for (const m of mats) {
        const k = m.op * fade
        m.m.uniforms[m.key].value = m.dyn ? m.dyn(k, hatchOpen(m)) : k
      }
      // pistoni (manovella -> biella -> asta)
      for (const p of pistons) {
        const th = TAU * (T / p.period + p.phase)
        const px = -p.rc * Math.sin(th), pz = p.zc - p.rc * Math.cos(th)
        const zs = pz - Math.sqrt(p.l * p.l - px * px)
        p.crank.rotation.y = th
        p.rod.position.z = zs - p.rl
        p.conn.position.set(0, 0, zs)
        p.conn.rotation.y = Math.atan2(px, pz - zs)
      }
      // anelli
      ringAspin.rotation.z = T * 0.12
      ringBspin.rotation.z = -T * 0.05
      cursor.rotation.z = T * 0.35
      ringCspin.rotation.z = -T * 0.2
      // pannelli esplosi: respirano verso l'esterno
      for (const p of patches) { const e = 0.5 + 0.5 * Math.sin(TAU * (T / p.period + p.phase)); p.g.position.copy(p.dir).multiplyScalar(p.amp * e) }
      // luci sulle piste
      const arr = runPts.geometry.attributes.position.array
      runners.forEach((rn, i) => {
        const d = (T * rn.sp + rn.ph) * rn.t.len
        placeRunner(rn, d, arr, i * 9); placeRunner(rn, d - 0.05, arr, i * 9 + 3); placeRunner(rn, d - 0.1, arr, i * 9 + 6)
      })
      runPts.geometry.attributes.position.needsUpdate = true
    }
    // l'apertura associata al materiale dinamico dello sportello
    const openOf = new Map(); hatches.forEach((h) => openOf.set(h.mi, h))
    function hatchOpen(m) { const h = openOf.get(m.m); return h ? h.open ?? 0 : 0 }
    void smooth

    const api = {
      update(dt, simTime) {
        age = dt === 0 ? 10 : age + dt
        const fade = smooth(Math.min(1, age / 0.5))
        setT(simTime, fade)
      },
      dispose() {},
    }
    return api
  },
}
