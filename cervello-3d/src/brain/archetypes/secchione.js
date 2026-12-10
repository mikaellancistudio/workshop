// Il Secchione: il cervello come centro che raccoglie e organizza la conoscenza.
// Anelli di cifre e simboli matematici che orbitano, schede-dati (formule, grafici, barre), un grafo della conoscenza
// che si costruisce a poco a poco attorno al cervello (spigoli che crescono in sequenza, nodi che si accendono),
// e una pila di strati d'archivio sotto, che si illuminano uno dopo l'altro. Arancio = informazione evidenziata.
// Lo stato dipende solo da simTime (rotazioni e crescita del grafo): stesso tempo, stessa immagine.
const TAU = Math.PI * 2
const CHARS = '0123456789πΣ∫√∞≈∂∇αβγλμσΩθ±×÷=+−<>%{}'
const CYCLE = 30          // secondi: il grafo si costruisce, resta, si dissolve
const BUILD = 18          // entro quanti secondi tutti gli spigoli sono partiti
const clamp01 = (v) => Math.max(0, Math.min(1, v))
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t) }

export default {
  id: 'secchione',
  label: "Il Secchione",
  create(ctx) {
    const { look, kit, shared, THREE, brainRadius } = ctx
    const sampleSurface = ctx.sampleSurface

    // il cervello resta vivo e ricco: più luce ai neuroni e più impulsi (informazione che scorre)
    look.neuronGlow = 1.1
    look.filamentOpacity = 0.85
    look.pulseDensity = 1.6
    look.pulseSpeed = 1.15
    look.bloom = 1.0
    look.hueShift = 0.01

    const rnd = kit.rng(31)
    const atlas = kit.createGlyphAtlas({ chars: CHARS, cell: 64, font: '600 46px monospace' })
    ctx.onDispose(() => atlas.dispose())
    const nGlyph = atlas.count
    const glyphMat = kit.glyphPointsMaterial(shared, atlas, { glow: 0 })
    const lineMat = kit.glowLineMaterial(shared, { opacity: 0, shimmer: 0.15 })
    const graphMat = kit.glowLineMaterial(shared, { opacity: 0, shimmer: 0.1 })
    const nodeMat = kit.glowPointsMaterial(shared, { glow: 0, twinkle: true })

    // ---------- 1) anelli di glifi che orbitano ----------
    const rings = []   // { spin, w }
    const ringDefs = [
      { R: 1.02, n: 56, tilt: [0.9, 0.0, 0.3], w: 0.16 },
      { R: 1.14, n: 64, tilt: [-0.8, 0.0, -0.45], w: -0.11 },
      { R: 1.27, n: 72, tilt: [0.25, 0.0, 0.75], w: 0.07 },
    ]
    ringDefs.forEach((d, ri) => {
      const tilt = new THREE.Group(); tilt.rotation.set(d.tilt[0], d.tilt[1], d.tilt[2])
      const spin = new THREE.Group(); tilt.add(spin)
      const pos = [], gl = [], mx = [], sz = []
      for (let k = 0; k < d.n; k++) {
        const a = k / d.n * TAU
        pos.push(Math.cos(a) * d.R, 0, Math.sin(a) * d.R)
        gl.push(Math.floor(rnd() * nGlyph)); mx.push(rnd() < 0.12 ? 0.85 : 0.15); sz.push(0.07 - ri * 0.005)
      }
      spin.add(kit.glyphPoints(shared, atlas, pos, { material: glyphMat, glyph: gl, mix: mx, size: sz, seed: 40 + ri }))
      // cerchio sottile con tacche tra i glifi
      const lp = [], li = []
      const M = 96
      for (let k = 0; k < M; k++) {
        const a = k / M * TAU, b = (k + 1) / M * TAU
        lp.push(Math.cos(a) * d.R, 0, Math.sin(a) * d.R, Math.cos(b) * d.R, 0, Math.sin(b) * d.R); li.push(0.22, 0.22)
      }
      spin.add(kit.glowLines(shared, lp, { material: lineMat, int: li, mix: 0.5 }))
      ctx.add(tilt)
      rings.push({ spin, w: d.w, phase: ri * 1.3 })
    })

    // ---------- 2) schede-dati con formule, grafici e barre (sempre rivolte verso la camera, orbitano piano) ----------
    const cards = []   // { g, th0, cy }
    const NC = 7, CR = 1.12, CW = 0.44, CH = 0.31
    for (let c = 0; c < NC; c++) {
      const CP = [], CI = [], CA = []
      const gp = [], gg = [], gm = []
      const th0 = c * 2.4 + 0.3   // angolo aureo: carte distribuite in modo armonico
      const cy = -0.78 + c * 0.26
      const place = (lx, ly) => [lx, ly, 0]
      const hot = c === 2 || c === 5   // schede con informazione evidenziata
      const seg = (x0, y0, x1, y1, i = 0.6, acc = 0) => {
        CP.push(...place(x0, y0), ...place(x1, y1)); CI.push(i, i); CA.push(acc, acc)
      }
      const hw = CW / 2, hh = CH / 2
      seg(-hw, -hh, hw, -hh, 0.8); seg(hw, -hh, hw, hh, 0.8); seg(hw, hh, -hw, hh, 0.8); seg(-hw, hh, -hw, -hh, 0.8)
      seg(-hw, hh - 0.07, hw, hh - 0.07, 0.45)                       // fascia titolo
      seg(-hw + 0.015, hh - 0.05, -hw + 0.04, hh - 0.05, 0.9, hot ? 1 : 0)   // piccolo indicatore
      // formula nella fascia (glifi)
      const flen = 4 + Math.floor(rnd() * 3)
      for (let k = 0; k < flen; k++) {
        gp.push(...place(-hw + 0.1 + k * 0.05, hh - 0.036)); gg.push(Math.floor(rnd() * nGlyph)); gm.push(hot && k === 1 ? 0.85 : 0.15)
      }
      const kind = c % 3
      const bx0 = -hw + 0.03, bx1 = hw - 0.03, by0 = -hh + 0.03, by1 = hh - 0.09
      if (kind === 0) {           // righe di testo
        for (let k = 0; k < 4; k++) {
          const y = by1 - 0.02 - k * 0.045, len = (0.35 + rnd() * 0.65) * (bx1 - bx0)
          seg(bx0, y, bx0 + len, y, 0.5, hot && k === 1 ? 1 : 0)
        }
      } else if (kind === 1) {    // grafico: assi + curva
        seg(bx0, by0, bx0, by1, 0.7); seg(bx0, by0, bx1, by0, 0.7)
        let y = 0.35, px = bx0, py = by0 + y * (by1 - by0)
        for (let k = 1; k <= 14; k++) {
          y = clamp01(y + (rnd() - 0.45) * 0.3)
          const x = bx0 + k / 14 * (bx1 - bx0), yy = by0 + y * (by1 - by0)
          seg(px, py, x, yy, 0.95, hot ? 0.6 : 0); px = x; py = yy
          if (k === 10) { gp.push(...place(x, yy + 0.03)); gg.push(CHARS.indexOf('∂')); gm.push(0.85) }
        }
      } else {                    // barre + base
        const nb = 6
        for (let k = 0; k < nb; k++) {
          const x = bx0 + 0.02 + k * (bx1 - bx0 - 0.04) / (nb - 1), h = (0.25 + rnd() * 0.75) * (by1 - by0 - 0.04)
          seg(x, by0, x, by0 + h, 0.9, hot && k === 3 ? 1 : 0); seg(x - 0.015, by0 + h, x + 0.015, by0 + h, 0.65)
        }
        seg(bx0, by0, bx1, by0, 0.7)
      }
      const g = new THREE.Group()
      g.add(kit.glowLines(shared, CP, { material: lineMat, int: CI, acc: CA, mix: 0.55 }))
      g.add(kit.glyphPoints(shared, atlas, gp, { material: glyphMat, glyph: gg, mix: gm, size: 0.06, seed: 50 + c }))
      ctx.add(g)
      cards.push({ g, th0, cy })
    }

    // ---------- 3) grafo della conoscenza: si costruisce nel tempo ----------
    const NN = 72
    const anchors = [], nodes = [], tmp = {}
    for (let k = 0; k < NN; k++) {
      sampleSurface(rnd, tmp)
      const off = 0.22 + rnd() * 0.34
      anchors.push([tmp.x, tmp.y, tmp.z])
      nodes.push([tmp.x + tmp.nx * off, tmp.y + tmp.ny * off, tmp.z + tmp.nz * off])
    }
    // ordine di accensione: un giro attorno al cervello, con un po' di disordine
    const tNode = nodes.map((p) => (((Math.atan2(p[2], p[0]) / TAU + 0.5) * 0.82 + rnd() * 0.18)) * BUILD)
    const edges = []   // { a:[x,y,z], b:[x,y,z], t0, hot, node (indice nodo per il lampo, o -1) }
    for (let k = 0; k < NN; k++) edges.push({ a: anchors[k], b: nodes[k], t0: tNode[k], hot: k % 7 === 0, node: k })
    const seenE = new Set()
    for (let k = 0; k < NN; k++) {
      // i 2 nodi più vicini
      const ds = []
      for (let j = 0; j < NN; j++) if (j !== k) ds.push([j, (nodes[j][0] - nodes[k][0]) ** 2 + (nodes[j][1] - nodes[k][1]) ** 2 + (nodes[j][2] - nodes[k][2]) ** 2])
      ds.sort((u, v) => u[1] - v[1])
      for (let q = 0; q < 2; q++) {
        const j = ds[q][0]
        const key = k < j ? k * 1000 + j : j * 1000 + k
        if (seenE.has(key)) continue
        seenE.add(key)
        edges.push({ a: nodes[k], b: nodes[j], t0: Math.max(tNode[k], tNode[j]) + 0.5, hot: (k + q) % 9 === 0, node: -1 })
      }
    }
    const EN = edges.length
    const ePos = new Float32Array(EN * 6), eInt = new Float32Array(EN * 2), eAcc = new Float32Array(EN * 2)
    edges.forEach((e, i) => { ePos.set([...e.a, ...e.a], i * 6); eAcc[i * 2] = eAcc[i * 2 + 1] = e.hot ? 1 : 0 })
    const graph = kit.glowLines(shared, ePos, { material: graphMat, int: eInt, acc: eAcc, mix: 0.45 })
    ctx.add(graph)
    const gPos = graph.geometry.attributes.position, gInt = graph.geometry.attributes.aInt
    const nSize = new Float32Array(NN), nBase = new Float32Array(NN), nMix = new Float32Array(NN)
    for (let k = 0; k < NN; k++) { nBase[k] = 0.03 + rnd() * 0.016; nMix[k] = k % 7 === 0 ? 0.85 : 0.15 }
    const nodePts = kit.glowPoints(shared, nodes.flat(), { material: nodeMat, size: nSize, mix: nMix, seed: 60 })
    ctx.add(nodePts)
    const nSizeAttr = nodePts.geometry.attributes.aSize

    // ---------- 4) pila di strati d'archivio ----------
    const SP = [], SI = [], layers = 5
    const stackBase = [], layerStart = []
    const rot = 0.5, cr = Math.cos(rot), sr = Math.sin(rot)
    const sp = (x, y, z) => [x * cr + z * sr, y, -x * sr + z * cr]
    const yTop = -1.02, dy = 0.07, hx = 0.42, hz = 0.3
    for (let l = 0; l < layers; l++) {
      const y = yTop - l * dy
      layerStart.push(SP.length / 3)
      const s = (x0, z0, x1, z1, i) => { SP.push(...sp(x0, y, z0), ...sp(x1, y, z1)); SI.push(i, i); stackBase.push(i, i) }
      s(-hx, -hz, hx, -hz, 0.9); s(hx, -hz, hx, hz, 0.9); s(hx, hz, -hx, hz, 0.9); s(-hx, hz, -hx, -hz, 0.9)
      for (let r = 0; r < 4; r++) {   // righe di record
        const z = -hz + 0.11 + r * 0.06, len = (0.4 + rnd() * 0.6) * (hx * 2 - 0.2)
        s(-hx + 0.1, z, -hx + 0.1 + len, z, 0.45)
      }
      s(hx - 0.1, hz - 0.07, hx - 0.06, hz - 0.07, 1.0)   // indicatore a lato
    }
    layerStart.push(SP.length / 3)
    for (let l = 0; l < layers - 1; l++) {   // montanti verticali agli angoli
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        SP.push(...sp(sx * hx, yTop - l * dy, sz * hz), ...sp(sx * hx, yTop - (l + 1) * dy, sz * hz)); SI.push(0.35, 0.35); stackBase.push(0.35, 0.35)
      }
    }
    const stack = kit.glowLines(shared, SP, { material: lineMat, int: SI, mix: 0.6 })
    ctx.add(stack)
    const sInt = stack.geometry.attributes.aInt

    // ---------- update ----------
    let ramp = 0
    const api = {
      update(dt, simTime) {
        ramp = dt === 0 ? 1 : Math.min(1, ramp + dt / 0.5)
        const tc = simTime % CYCLE
        const cyc = 1 - smooth(CYCLE - 3, CYCLE, tc)
        lineMat.uniforms.uOpacity.value = 1.7 * ramp
        graphMat.uniforms.uOpacity.value = 2.0 * ramp * cyc
        nodeMat.uniforms.uGlow.value = 1.3 * ramp * cyc
        glyphMat.uniforms.uGlow.value = 1.4 * ramp

        for (const r of rings) r.spin.rotation.y = r.w * simTime + r.phase
        // schede: orbita lenta, sempre di fronte alla camera
        const cam = ctx.camera.position
        for (let i = 0; i < cards.length; i++) {
          const c = cards[i], th = c.th0 + 0.05 * simTime
          const x = Math.cos(th) * CR, z = Math.sin(th) * CR
          c.g.position.set(x, c.cy + 0.02 * Math.sin(simTime * 0.5 + i), z)
          c.g.rotation.y = Math.atan2(cam.x - x, cam.z - z)
        }

        // spigoli del grafo che crescono
        for (let i = 0; i < EN; i++) {
          const e = edges[i], p = clamp01((tc - e.t0) / 1.0)
          const k = i * 6
          if (p <= 0) { gInt.array[i * 2] = 0; gInt.array[i * 2 + 1] = 0; continue }
          gPos.array[k + 3] = e.a[0] + (e.b[0] - e.a[0]) * p
          gPos.array[k + 4] = e.a[1] + (e.b[1] - e.a[1]) * p
          gPos.array[k + 5] = e.a[2] + (e.b[2] - e.a[2]) * p
          gInt.array[i * 2] = 0.55
          gInt.array[i * 2 + 1] = 0.55 + 1.4 * (1 - p) * (1 - p)   // la punta che avanza è più luminosa
        }
        gPos.needsUpdate = true; gInt.needsUpdate = true
        // nodi: compaiono all'arrivo del loro spigolo e lampeggiano
        for (let k = 0; k < NN; k++) {
          const a = tc - tNode[k] - 0.9
          nSizeAttr.array[k] = a < 0 ? 0 : nBase[k] * (1 + 1.8 * Math.exp(-a * 1.6))
        }
        nSizeAttr.needsUpdate = true
        // strati dell'archivio: un'onda di luce sale da uno strato all'altro
        for (let l = 0; l < layers; l++) {
          const w = 0.5 + 0.5 * Math.cos(TAU * (simTime / 7 - l / layers))
          const m = 0.45 + 1.0 * w * w * w * w
          for (let v = layerStart[l]; v < layerStart[l + 1]; v++) sInt.array[v] = stackBase[v] * m
        }
        sInt.needsUpdate = true
      },
      dispose() {},
    }
    return api
  },
}
