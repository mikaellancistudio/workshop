// Scena completa: cervello, filamenti, neuroni, impulsi, bagliore (bloom).
// Differenze dal branch cervello-3d: niente OrbitControls (chiosco senza mouse), la camera gira da sola
// e viene inquadrata in base alla forma del contenitore; la scena si costruisce a pezzi (con pause) e una volta sola.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createSurface } from './surface.js'
import { contourPolylines, smoothPolyline, resample, polylineLength, buildTracts, createLineMaterial, createFilamentLines, styleFor } from './filaments.js'
import { createNeurons } from './neurons.js'
import { createPulses } from './pulses.js'
import { createArchetypes } from './archetipi/index.js'
import { createSuperpowers } from './superpoteri.js'
import { createShared, mulberry32, respira, impostazioni } from './common.js'

const M = 64 // punti per percorso degli impulsi

// renderer: già creato (se il WebGL non c'è si scopre prima di scaricare il modello). palette: { a, b, accento, sfondo }
export async function creaScena(renderer, brain, palette, tempi) {
  const cfg = impostazioni()
  const params = { ...cfg.parametri, spFreeze: false, spFly: false, spInvisible: false, spClone: false, spSpeed: false, spQuick: false } // spXxx = superpoteri (domanda D3)
  const rng = mulberry32(20261210)
  const lap = (() => { let t = performance.now(); return (nome) => { const n = performance.now(); tempi[nome] = Math.round(n - t); t = n } })()
  const pr = Math.min(window.devicePixelRatio || 1, cfg.pixelRatioMax || 1.5)
  renderer.setPixelRatio(pr)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(palette.sfondo || cfg.sfondoPredefinito)
  const camera = new THREE.PerspectiveCamera(cfg.fov || 40, 1, 0.05, 50)
  const dir = new THREE.Vector3(...cfg.direzioneCamera).normalize()
  const shared = createShared(palette)

  // radice del cervello: contiene tutto ciò che gli appartiene (gli archetipi aggiungono i loro oggetti qui sotto)
  const brainRoot = new THREE.Group()
  scene.add(brainRoot)

  // 1) superficie traslucida
  const surface = createSurface(brain.parts, shared)
  brainRoot.add(surface.group)

  // 2) filamenti sulla superficie (curve di livello) e fasci interni
  const items = []
  const pulseCandidates = []
  for (const part of brain.parts) {
    await respira()
    const chains = contourPolylines(part.geo, part.field, part.step, 5)
    for (const c of chains) {
      items.push({ pts: c, ...styleFor(c, rng, 'cortex') })
      if (part.kind === 'cortex') pulseCandidates.push(c)
    }
  }
  lap('curve di livello')
  await respira()
  const tracts = buildTracts(rng, brain)
  for (const t of tracts) items.push({ pts: t.pts, ...styleFor(t.pts, rng, 'tract') })
  const filMat = createLineMaterial(shared, params.filamentOpacity)
  brainRoot.add(createFilamentLines(items, filMat))
  lap('fasci e filamenti')

  // 3) neuroni con dendriti e sinapsi
  await respira()
  const neurons = createNeurons(rng, brain.sampleSurface, shared, 420)
  brainRoot.add(neurons.group)
  lap('neuroni')

  // 4) percorsi degli impulsi: fili di superficie + fasci interni
  await respira()
  const paths = []
  const cand = pulseCandidates.filter((c) => {
    const L = polylineLength(c)
    let mx = 0
    for (let i = 0; i < c.length; i += 3) mx += Math.abs(c[i])
    return L > 0.22 && mx / (c.length / 3) > 0.08
  })
  for (let n = 0; n < 500 && cand.length; n++) {
    const c = cand[(rng() * cand.length) | 0]
    const L = polylineLength(c)
    const w = Math.min(L, 0.5 + rng() * 0.7)
    const s0 = rng() * (L - w)
    const sm = smoothPolyline(c.slice(), 3)
    const r = resample(sm, M, s0, s0 + w)
    paths.push({ ...r, acc: styleFor(c, rng, 'cortex').acc })
  }
  for (const t of tracts) {
    if (rng() < 0.85) {
      const r = resample(t.pts, M)
      paths.push({ ...r, acc: t.kind === 'callosum' ? (rng() < 0.3 ? 1 : 0) : rng() < 0.15 ? 1 : 0 })
    }
  }
  const pulses = createPulses(paths, M, shared, rng, params)
  brainRoot.add(pulses.lines, pulses.heads)
  lap('impulsi')

  // 5) bagliore (bloom)
  // Antialiasing (MSAA x4) sul disegno principale: senza, i fili sottili "brillano" e sfarfallano mentre il cervello ruota.
  const bersaglio = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: cfg.antialias === undefined ? 4 : cfg.antialias })
  const composer = new EffectComposer(renderer, bersaglio)
  composer.setPixelRatio(pr)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), params.bloomStrength, params.bloomRadius, params.bloomThreshold)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const superpoteri = createSuperpowers({ root: brainRoot, scene, shared, pulses, bloom, params })

  // Misure del cervello e valori "look" degli archetipi (a riposo = cervello standard); li scrive il gestore, li legge applyMaterials
  const bbox = new THREE.Box3()
  for (const p of brain.parts) bbox.union(p.bbox)
  const brainRadius = Math.max(...bbox.getSize(new THREE.Vector3()).toArray()) / 2
  const look = {}
  let pal = { a: palette.a, b: palette.b, accento: palette.accento } // colori base della palette corrente
  const _hsl = { h: 0, s: 0, l: 0 }
  const tint = (col, hex, shift) => {
    col.set(hex)
    if (shift) { col.getHSL(_hsl); col.setHSL(_hsl.h + shift, _hsl.s, _hsl.l) } // l'archetipo può ruotare un po' la tinta
  }

  // Parametri e look insieme (opacità, luci, colori con la rotazione di tinta dell'archetipo)
  // Energia (0..1) data dalla prima pagina col sensore di distanza: 0 = nessuno, cervello spento e quasi fermo; 1 = qualcuno vicinissimo, tutto acceso.
  // 1 = nessun effetto (e' il valore normale fuori dalla prima pagina). Luce: da 0.12 (spento) a 2.2 (vicino); 0.5 energia ~ luce normale.
  const luceEnergia = () => { const e = params.energia; return e === undefined ? 1 : 0.12 + 2.1 * e }
  function applyMaterials() {
    const LE = luceEnergia()
    tint(shared.uColA.value, pal.a, look.hueShift)
    tint(shared.uColB.value, pal.b, look.hueShift)
    tint(shared.uAcc.value, pal.accento, look.hueShift)
    const fo = params.filamentOpacity * look.filamentOpacity * Math.min(3, LE)
    const fa = Math.min(1, params.filamentAmount * look.filamentAmount)
    filMat.uniforms.uOpacity.value = fo
    filMat.uniforms.uAmount.value = fa
    neurons.lineMat.uniforms.uOpacity.value = fo * look.dendrites
    neurons.lineMat.uniforms.uAmount.value = fa
    neurons.lineMat.visible = look.dendrites > 0.002
    surface.material.uniforms.uOpacity.value = params.surfaceOpacity * look.surfaceOpacity * Math.min(2, LE) * (1 - 0.85 * look.wireframe)
    neurons.somaMat.uniforms.uGlow.value = params.neuronGlow * look.neuronGlow * 0.8 * LE
    neurons.synMat.uniforms.uGlow.value = params.neuronGlow * look.neuronGlow * 0.35 * look.dendrites * LE
  }
  const archetipi = createArchetypes({
    scene, brainRoot, camera, renderer, composer, bloom, params, shared, surface, filMat, neurons, pulses,
    sampleSurface: brain.sampleSurface, brain, brainRadius, bbox, look, applyMaterials,
  })

  // Applica i parametri (opacità, bagliore, ...).
  function applicaParametri() {
    applyMaterials()
    bloom.strength = params.bloomStrength
    bloom.radius = params.bloomRadius
    bloom.threshold = params.bloomThreshold
  }
  applicaParametri()

  // Cambia i colori (uniform condivise + fondo) senza ricostruire la scena
  function impostaPalette(p) {
    dissolvenza = null
    pal = { a: p.a, b: p.b, accento: p.accento }
    applyMaterials()
    scene.background.set(p.sfondo || cfg.sfondoPredefinito)
    riempimento = p.riempimento || cfg.riempimento || 0.75 // facoltativo: quota di larghezza occupata dal cervello
    spostaSu = p.spostaSu || 0 // facoltativo: quota dell'altezza di cui il cervello sale rispetto al centro (pagina intera del risultato)
    applicaVista()
    posizionaCamera()
  }
  // Dissolvenza dei colori verso una nuova palette (arrivo nella carta finale): i colori si mescolano in "ms" millisecondi.
  // La geometria (riempimento, spostaSu) non cambia: si imposta prima con impostaPalette.
  let dissolvenza = null
  function sfumaPalette(p, ms) {
    const col = (h) => new THREE.Color(h)
    dissolvenza = {
      t: 0, ms: Math.max(1, ms || 800),
      da: { a: col(pal.a), b: col(pal.b), accento: col(pal.accento), sfondo: scene.background.clone() },
      a: { a: col(p.a), b: col(p.b), accento: col(p.accento), sfondo: col(p.sfondo || cfg.sfondoPredefinito) },
    }
  }
  const _mix = new THREE.Color()
  function passoDissolvenza(dt) {
    const d = dissolvenza
    if (!d) return
    d.t += dt * 1000
    const k = Math.min(1, d.t / d.ms), e = k * k * (3 - 2 * k)
    const hex = (key) => '#' + _mix.copy(d.da[key]).lerp(d.a[key], e).getHexString()
    pal = { a: hex('a'), b: hex('b'), accento: hex('accento') }
    scene.background.copy(d.da.sfondo).lerp(d.a.sfondo, e)
    applyMaterials()
    if (k >= 1) dissolvenza = null
  }
  // Sposta l'inquadratura in verticale senza cambiare la prospettiva (setViewOffset): il cervello sale di "spostaSu" x altezza
  let spostaSu = 0, vistaW = 64, vistaH = 64
  function applicaVista() {
    if (spostaSu) camera.setViewOffset(vistaW, vistaH, 0, Math.round(spostaSu * vistaH), vistaW, vistaH)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }

  // Camera fissa: il cervello (sfera di raggio brain.raggio) occupa la quota "riempimento" della dimensione più stretta
  let angolo = 0
  let camK = 1 // distanza extra della camera (i cloni dei superpoteri la allontanano)
  let riempimento = cfg.riempimento || 0.75
  function posizionaCamera() {
    const t = Math.tan((camera.fov * Math.PI) / 360) * Math.min(camera.aspect, 1) * riempimento
    const d = camK * brain.raggio / (t / Math.sqrt(1 + t * t)) // distanza a cui la sfera appare grande come richiesto
    camera.position.set(dir.x, dir.y, dir.z).multiplyScalar(d).applyAxisAngle(new THREE.Vector3(0, 1, 0), angolo)
    camera.lookAt(0, 0, 0)
  }

  function ridimensiona(w, h) {
    renderer.setSize(w, h, false) // la dimensione a schermo la decide il CSS (canvas al 100% della zona)
    composer.setSize(w, h)
    camera.aspect = w / h
    vistaW = w; vistaH = h
    applicaVista()
    shared.uScale.value = (h * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360))
    posizionaCamera()
  }

  let now = 0
  function passo(dt) {
    now += dt
    passoDissolvenza(dt)
    // Si riparte da valori a riposo; i superpoteri e poi il gestore degli archetipi li moltiplicano
    const LE = luceEnergia()
    bloom.strength = params.bloomStrength * Math.min(2.5, LE)
    const m = pulses.mod
    m.speed = 1; m.burst = 1; m.trail = 1; m.bright = LE; m.density = 1
    if (params.energia !== undefined) applyMaterials() // cambia piano piano col sensore: si riapplica a ogni immagine
    const sp = superpoteri.update(dt) // scrive shared.uTime (tempo simulato), impulsi, bagliore; ts = tempo fermo/normale
    camK = sp.camK
    let velRot = archetipi.current() ? params.autoRotate : (params.autoRotateIdle ?? params.autoRotate) // prima pagina (nessun archetipo) un po' piu' veloce
    if (params.energia !== undefined) velRot *= 0.08 + 2.4 * params.energia // sensore: quasi fermo se non c'e' nessuno, molto veloce se qualcuno e' vicino
    angolo += dt * velRot * sp.ts * (Math.PI * 2 / 60) // autoRotate 1 = un giro al minuto
    posizionaCamera()
    archetipi.update(dt, sp.simDt)
    pulses.update(sp.simDt, sp.pulseNow)
    composer.render()
  }

  // Prova di compilazione degli shader (la prima volta è la parte più lenta): così il primo frame vero è già pronto
  await respira()
  ridimensiona(64, 64)
  passo(0)
  lap('shader e primo frame')

  return {
    params, applicaParametri, impostaPalette, sfumaPalette, archetipi, superpoteri, ridimensiona, passo, camera, scene,
    statistiche: { segmentiFilamenti: items.reduce((a, i) => a + i.pts.length / 3 - 1, 0), percorsiImpulsi: paths.length },
  }
}
