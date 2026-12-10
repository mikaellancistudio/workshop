// Scena completa: cervello, filamenti, neuroni, impulsi, bagliore (bloom), controlli
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { createSurface } from './surface.js'
import { contourPolylines, smoothPolyline, resample, polylineLength, buildTracts, createLineMaterial, createFilamentLines, styleFor } from './filaments.js'
import { createNeurons } from './neurons.js'
import { createPulses } from './pulses.js'
import { createSuperpowers } from './superpowers.js'
import { createArchetypes } from './archetypes/index.js'
import { exportImage } from './export.js'
import { createShared, defaultParams, mulberry32 } from './common.js'

const M = 64 // punti per percorso degli impulsi

export function createBrainScene(container, brain) {
  const params = { ...defaultParams }
  const rng = mulberry32(20261210)

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  const pr = Math.min(window.devicePixelRatio, 2)
  renderer.setPixelRatio(pr)
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x04051a)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 50)
  camera.position.set(3.7, 0.7, 1.9)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.minDistance = 1.4; controls.maxDistance = 9
  controls.autoRotate = true

  const shared = createShared(params)
  // radice del cervello: contiene tutto ciò che appartiene al cervello (si muove/si clona come un tutt'uno)
  const brainRoot = new THREE.Group()
  scene.add(brainRoot)

  // 1) superficie traslucida
  const surface = createSurface(brain.parts, shared)
  brainRoot.add(surface.group)

  // 2) filamenti sulla superficie (curve di livello) e fasci interni
  const items = []
  const pulseCandidates = []
  for (const part of brain.parts) {
    const chains = contourPolylines(part.geo, part.field, part.step, 5)
    for (const c of chains) {
      items.push({ pts: c, ...styleFor(c, rng, 'cortex') })
      if (part.kind === 'cortex') pulseCandidates.push(c)
    }
  }
  const tracts = buildTracts(rng, brain)
  for (const t of tracts) items.push({ pts: t.pts, ...styleFor(t.pts, rng, 'tract') })
  const filMat = createLineMaterial(shared, params.filamentOpacity)
  brainRoot.add(createFilamentLines(items, filMat))

  // 3) neuroni con dendriti e sinapsi
  const neurons = createNeurons(rng, brain.sampleSurface, shared, 420)
  brainRoot.add(neurons.group)

  // 4) percorsi degli impulsi: fili di superficie + fasci interni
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

  // 5) bagliore (bloom)
  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(pr)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), params.bloomStrength, params.bloomRadius, params.bloomThreshold)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const superpowers = createSuperpowers({ root: brainRoot, scene, camera, controls, shared, pulses, bloom, params })

  // misure del cervello (per gli archetipi)
  const bbox = new THREE.Box3()
  for (const p of brain.parts) bbox.union(p.bbox)
  const brainRadius = Math.max(...bbox.getSize(new THREE.Vector3()).toArray()) / 2

  // valori "look" correnti degli archetipi (a riposo = originale); li scrive il gestore, li legge applyMaterials
  const look = {}
  const _hsl = { h: 0, s: 0, l: 0 }
  const tint = (col, hex, shift) => {
    col.set(hex)
    if (shift) { col.getHSL(_hsl); col.setHSL(_hsl.h + shift, _hsl.s, _hsl.l) }
  }

  // tutto ciò che dipende da params e look (senza bloom e rotazione, che gestiscono SUPERPOWERS e archetipi)
  function applyMaterials() {
    tint(shared.uColA.value, params.colorA, look.hueShift)
    tint(shared.uColB.value, params.colorB, look.hueShift)
    tint(shared.uAcc.value, params.accent, look.hueShift)
    const fo = params.filamentOpacity * look.filamentOpacity
    const fa = Math.min(1, params.filamentAmount * look.filamentAmount)
    filMat.uniforms.uOpacity.value = fo
    filMat.uniforms.uAmount.value = fa
    neurons.lineMat.uniforms.uOpacity.value = fo * look.dendrites
    neurons.lineMat.uniforms.uAmount.value = fa
    neurons.lineMat.visible = look.dendrites > 0.002
    surface.material.uniforms.uOpacity.value = params.surfaceOpacity * look.surfaceOpacity * (1 - 0.85 * look.wireframe)
    neurons.somaMat.uniforms.uGlow.value = params.neuronGlow * look.neuronGlow * 0.8
    neurons.synMat.uniforms.uGlow.value = params.neuronGlow * look.neuronGlow * 0.35 * look.dendrites
  }
  function applyParams() {
    applyMaterials()
    bloom.strength = params.bloomStrength
    bloom.radius = params.bloomRadius
    bloom.threshold = params.bloomThreshold
    controls.autoRotateSpeed = params.autoRotate
  }

  const archetypes = createArchetypes({
    scene, brainRoot, camera, renderer, composer, bloom, params, shared, surface, filMat, neurons, pulses,
    sampleSurface: brain.sampleSurface, brain, brainRadius, bbox, look, applyMaterials,
  })
  applyParams()

  const resize = () => {
    const w = container.clientWidth || 1, h = container.clientHeight || 1
    renderer.setSize(w, h)
    composer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    shared.uScale.value = (h * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360))
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()

  let last = performance.now()
  renderer.setAnimationLoop(() => {
    const t = performance.now(); const dt = Math.min((t - last) / 1000, 0.05); last = t
    // SUPERPOWERS calcola il tempo della simulazione (fermo/accelerato); camera e controlli usano il tempo reale
    const sp = superpowers.update(dt)
    controls.update(dt)
    archetypes.update(dt, sp.simDt)   // sopra a params e SUPERPOWERS (moltiplicativo)
    pulses.update(sp.simDt, sp.pulseNow)
    composer.render()
  })

  const api = {
    params, applyParams, superpowers, archetypes, pulses, surface, camera, controls, scene, composer, renderer,
    stats: { filamentSegments: items.reduce((a, i) => a + i.pts.length / 3 - 1, 0), pulsePaths: paths.length },
    // Esporta un'immagine ad alta risoluzione con camera fissa; ritorna una Promise<Blob PNG>. Vedi export.js
    exportImage: (opts) => exportImage(env, opts),
    dispose() { renderer.setAnimationLoop(null); archetypes.dispose(); superpowers.dispose(); ro.disconnect(); composer.dispose(); renderer.dispose(); renderer.domElement.remove() },
  }
  const env = { renderer, composer, camera, bloom, params, shared, scene, brainRoot, pulses, archetypes, superpowers, surface, brainRadius, container, resize, controls }
  return api
}
