// Esportazione immagine ad alta risoluzione (per le card finali).
// Stessa pipeline della vista (EffectComposer + bloom), ma con camera FISSA uguale per ogni archetipo,
// angolo canonico, SUPERPOWERS azzerati, tempo di simulazione fissato: stessa richiesta = stessa immagine.
// Non disturba la vista dal vivo: camera, dimensioni, pixel ratio e stato dei passaggi vengono ripristinati.
import * as THREE from 'three'
import { mulberry32 } from './common.js'
import { EXPORT_TIMES } from './archetypes/index.js'

// Inquadratura fissa (identica per tutti): 3/4 da davanti a destra, livellata, cervello al centro, ritratto 4:5
export const EXPORT_CAMERA = { azimuthDeg: 40, elevationDeg: 9, distance: 4.9, fov: 34, target: [0, 0.02, 0] }
export const EXPORT_DEFAULTS = { width: 2400, height: 3000, time: 14 }

const MAX_CANVAS = 16384          // limite pratico di lato per un canvas
const MAX_PIXELS = 120e6          // limite di area (memoria della GPU)

function clampSize(renderer, w, h) {
  const cap = renderer.capabilities
  const maxDim = Math.min(cap.maxTextureSize || 4096, cap.maxRenderbufferSize || 4096, MAX_CANVAS)
  let k = Math.min(1, maxDim / w, maxDim / h, Math.sqrt(MAX_PIXELS / (w * h)))
  if (k < 1) {
    const nw = Math.max(16, Math.floor(w * k)), nh = Math.max(16, Math.floor(h * k))
    console.warn(`exportImage: ${w}x${h} supera i limiti della GPU (max ${maxDim}px per lato): uso ${nw}x${nh}`)
    return [nw, nh]
  }
  return [Math.round(w), Math.round(h)]
}

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// Rende un frame e ne prende una copia PNG. Tutto sincrono fino a toBlob (il canvas WebGL non conserva il buffer).
function renderShot(env, W, H, time) {
  const { renderer, composer, camera, bloom, shared, pulses, superpowers, archetypes, scene } = env
  const canvas = renderer.domElement
  const pr = renderer.getPixelRatio()
  const liveH = canvas.height
  const cam = { pos: camera.position.clone(), quat: camera.quaternion.clone(), up: camera.up.clone(), fov: camera.fov, aspect: camera.aspect, zoom: camera.zoom }
  const bl = { radius: bloom.radius, strength: bloom.strength }
  const uScale = shared.uScale.value
  const bg = scene.background

  const restoreSp = superpowers.neutral()
  let restoreLook = null, restorePulses = null
  try {
    // 1) stato del cervello: look dell'archetipo + tempo fisso
    restoreLook = archetypes.freeze(time)
    shared.uTime.value = time
    restorePulses = pulses.freezeAt(time, mulberry32(Math.floor(time * 1000) + 17))

    // 2) camera fissa
    const C = EXPORT_CAMERA, az = (C.azimuthDeg * Math.PI) / 180, el = (C.elevationDeg * Math.PI) / 180
    const tgt = new THREE.Vector3(...C.target)
    camera.up.set(0, 1, 0)
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(C.distance).add(tgt)
    camera.fov = C.fov; camera.zoom = 1; camera.aspect = W / H
    camera.lookAt(tgt); camera.updateMatrixWorld(); camera.updateProjectionMatrix()

    // 3) dimensione alta e bagliore adattato (il raggio in pixel resta fisso: lo allarghiamo in proporzione)
    const ratio = H / Math.max(liveH, 1)
    bloom.radius = Math.min(1, Math.max(0, bloom.radius + 0.3 * Math.log2(ratio)))
    renderer.setPixelRatio(1); renderer.setSize(W, H, false)
    composer.setPixelRatio(1); composer.setSize(W, H)
    shared.uScale.value = H / (2 * Math.tan((C.fov * Math.PI) / 360))

    composer.render()
    return new Promise((res) => canvas.toBlob(res, 'image/png'))
  } finally {
    // ripristino della vista dal vivo
    restorePulses?.()
    restoreLook?.()
    restoreSp()
    bloom.radius = bl.radius; bloom.strength = bl.strength
    scene.background = bg
    camera.position.copy(cam.pos); camera.quaternion.copy(cam.quat); camera.up.copy(cam.up)
    camera.fov = cam.fov; camera.zoom = cam.zoom; camera.aspect = cam.aspect; camera.updateProjectionMatrix()
    renderer.setPixelRatio(pr); composer.setPixelRatio(pr)
    env.resize()          // rimette dimensioni, aspetto camera e uScale della vista
    shared.uScale.value = uScale
  }
}

// opts: { width=2400, height=3000, archetype (id | null = originale; se manca resta quello attivo), time=14, download=false }
// Ritorna Promise<Blob> (PNG). Le richieste vengono messe in coda: si può chiamare in un ciclo con await.
export function exportImage(env, opts = {}) {
  const run = async () => {
    const { archetypes, renderer } = env
    const [W, H] = clampSize(renderer, opts.width ?? EXPORT_DEFAULTS.width, opts.height ?? EXPORT_DEFAULTS.height)
    const prev = archetypes.current()
    const id = opts.archetype === undefined ? prev : opts.archetype
    const time = opts.time ?? EXPORT_TIMES[id] ?? EXPORT_DEFAULTS.time
    if (id !== prev) await archetypes.set(id)   // attende anche le parti asincrone (es. mesh del Minimalista)
    try {
      await archetypes.prepareFrame(time)   // attende `ready` e costruisce il wireframe se serve
      const blob = await renderShot(env, W, H, time)
      if (!blob) throw new Error('exportImage: il canvas non ha prodotto un PNG')
      if (opts.download) download(blob, id ? `archetipo-${id}.png` : 'cervello-originale.png')
      return blob
    } finally {
      if (id !== prev) archetypes.set(prev)
    }
  }
  const p = (env._exportQueue || Promise.resolve()).then(run, run)
  env._exportQueue = p.catch(() => {})
  return p
}

// Esporta tutti gli archetipi + l'originale, uno dopo l'altro (per controllo qualità / card).
// opts: come exportImage (senza archetype) + { ids: ['performer'], suffix: '-prova' } +
// { endpoint: 'http://localhost:5399' } per inviare ogni PNG a tools/receive-exports.mjs
// Ritorna [{ name, bytes, sent }]. Usa il tempo di EXPORT_TIMES per archetipo, salvo opts.time.
export async function exportAll(api, opts = {}) {
  const { endpoint, ids: only, suffix = '', ...rest } = opts
  const ids = only || [...api.archetypes.list().map((a) => a.id), null]   // ids: sottoinsieme (null = originale)
  const out = []
  for (const id of ids) {
    const name = (id ? `archetipo-${id}` : 'cervello-originale') + suffix + '.png'
    const blob = await api.exportImage({ ...rest, archetype: id, download: false })
    let sent = false
    if (endpoint) {
      const r = await fetch(`${endpoint}/save?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob })
      sent = r.ok
      if (!r.ok) console.error('exportAll: invio fallito', name, r.status)
    }
    out.push({ name, bytes: blob.size, sent })
    console.log('exportAll:', name, blob.size, sent ? 'inviato' : '')
  }
  api.archetypes.set(null)   // nessun residuo: si torna al cervello originale
  return out
}
