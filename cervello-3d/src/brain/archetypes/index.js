// Gestore degli archetipi: uno alla volta, con dissolvenza dei valori "look" e pulizia completa al cambio.
//
// Un archetipo è un modulo { id, label, create(ctx) } che ritorna { update(dt, simTime), dispose() }.
// Non tocca mai `params`: pilota solo `ctx.look` (valori obiettivo) e aggiunge oggetti con `ctx.add`.
// Il gestore avvicina i valori correnti a quelli obiettivo (easing) e li applica sopra ai parametri del pannello,
// in modo moltiplicativo, insieme ai SUPERPOWERS (che hanno già scritto bloom e moltiplicatori degli impulsi).
import * as THREE from 'three'
import * as kit from './kit.js'
import precisino from './precisino.js'
import secchione from './secchione.js'
import creativo from './creativo.js'
import ribelle from './ribelle.js'
import caotico from './caotico.js'
import minimalista from './minimalista.js'
import smanettone from './smanettone.js'
import impulsivo from './impulsivo.js'
import performer from './performer.js'
import multitasking from './multitasking.js'

const MODULES = [precisino, secchione, creativo, ribelle, caotico, minimalista, smanettone, impulsivo, performer, multitasking]
// Istante di simulazione consigliato per la foto (default 14); un solo posto da modificare
export const EXPORT_TIMES = { creativo: 27 }
const TAU = 0.13 // costante di tempo dell'easing: ~0.4 s per arrivare quasi in fondo

// Valori di riposo: con questi il cervello è identico all'originale
export const LOOK_DEFAULTS = {
  surfaceOpacity: 1,   // x opacità superficie
  filamentOpacity: 1,  // x opacità fili
  filamentAmount: 1,   // x quantità fili (il risultato è limitato a 1)
  neuronGlow: 1,       // x luminosità neuroni
  dendrites: 1,        // 0..1 visibilità dendriti e sinapsi
  pulseSpeed: 1,       // x velocità impulsi
  pulseDensity: 1,     // x quantità impulsi
  pulseTrail: 1,       // x lunghezza scia
  pulseBright: 1,      // x luminosità impulsi
  burstRate: 1,        // x frequenza scariche
  bloom: 1,            // x forza del bagliore
  hueShift: 0,         // rotazione della tavolozza, in giri (0.1 = 36 gradi)
  wireframe: 0,        // 0..1 superficie -> wireframe poligonale
  rimBoost: 1,         // x luminosità del bordo della superficie
}

// env: { THREE, scene, brainRoot, camera, renderer, composer, bloom, params, shared, surface, filMat, neurons, pulses,
//        sampleSurface, brain, brainRadius, bbox, look (valori correnti, letti dalla scena), applyMaterials() }
export function createArchetypes(env) {
  const cur = env.look
  Object.assign(cur, LOOK_DEFAULTS)
  const target = { ...LOOK_DEFAULTS }
  const listeners = new Set()
  let active = null   // { mod, inst, tracked, disposers, group }
  let simTime = 0
  let idle = true     // tutto a riposo: non serve ricalcolare

  // risorse del cervello da non liberare mai
  const protect = new Set()
  env.brainRoot.traverse((o) => {
    if (o.geometry) protect.add(o.geometry)
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    ms.forEach((m) => protect.add(m))
  })

  const archGroup = new THREE.Group()
  archGroup.name = 'archetipo'
  archGroup.userData.archGroup = true   // i cloni (Clonazione) non lo copiano
  env.brainRoot.add(archGroup)

  // Gli oggetti dell'archetipo sono disegnati nel mezzo dei cloni: impostiamo uDim=1 prima di ciascuno (come fa Clonazione)
  const dimHook = (shared) => function (r, sc, cam, geo, mat) { shared.uDim.value = 1; mat.uniformsNeedUpdate = true }

  function makeCtx(mod) {
    const rec = { tracked: [], disposers: [], dead: false }
    const ctx = {
      ...env,
      THREE,
      kit,
      look: target,
      rng: kit.rng,
      // aggiunge un oggetto alla scena (di default sotto il cervello) e lo ricorda: sparisce da solo a dispose / cambio archetipo
      add(obj, parent = archGroup) {
        if (rec.dead) { kit.disposeObject(obj, protect); return obj }
        obj.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) o.onBeforeRender = dimHook(env.shared) })
        parent.add(obj)
        rec.tracked.push(obj)
        return obj
      },
      // registra una funzione da chiamare in pulizia (listener, texture extra, ecc.)
      onDispose(fn) { rec.disposers.push(fn) },
    }
    return { ctx, rec }
  }

  function teardown() {
    if (!active) return
    const a = active
    active = null
    a.rec.dead = true
    try { a.inst?.dispose?.() } catch (e) { console.error('Archetipo: errore in dispose', e) }
    for (const fn of a.rec.disposers) { try { fn() } catch (e) { console.error(e) } }
    for (const o of a.rec.tracked) { o.parent?.remove(o); kit.disposeObject(o, protect) }
    a.rec.tracked.length = 0
    // sicurezza: niente deve restare sotto il gruppo
    for (const o of [...archGroup.children]) { archGroup.remove(o); kit.disposeObject(o, protect) }
    Object.assign(target, LOOK_DEFAULTS)
  }

  function set(id) {
    if (active && active.mod.id === id) return
    teardown()
    const mod = id == null ? null : MODULES.find((m) => m.id === id)
    if (id != null && !mod) { console.warn('Archetipo sconosciuto:', id); for (const f of listeners) f(null); return }
    if (mod) {
      const { ctx, rec } = makeCtx(mod)
      active = { mod, inst: null, rec }
      try {
        active.inst = mod.create(ctx)
        // create() può ritornare `ready` (Promise): l'archetipo costruisce qualcosa in modo asincrono
        active.ready = Promise.resolve(active.inst?.ready).catch(() => {})
      } catch (e) {
        console.error('Archetipo: errore in create', mod.id, e)
        teardown()
      }
    }
    idle = false
    for (const f of listeners) f(current())
    return whenReady()
  }
  // Promise risolta quando l'archetipo attivo ha finito le parti asincrone (subito se non ne ha)
  const whenReady = () => (active?.ready ? active.ready : Promise.resolve())
  const current = () => (active ? active.mod.id : null)
  const list = () => MODULES.map((m) => ({ id: m.id, label: m.label }))
  const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

  function safeUpdate(dt, t) {
    if (!active?.inst?.update) return
    try { active.inst.update(dt, t) } catch (e) { console.error('Archetipo: errore in update, disattivato', active.mod.id, e); set(null) }
  }

  // Applica i valori correnti sopra a params e SUPERPOWERS (chiamare dopo superpowers.update)
  function compose() {
    const { bloom, pulses, surface } = env
    env.applyMaterials()
    bloom.strength *= cur.bloom
    const m = pulses.mod
    m.speed *= cur.pulseSpeed; m.burst *= cur.burstRate; m.trail *= cur.pulseTrail; m.bright *= cur.pulseBright
    m.density = cur.pulseDensity
    surface.wire.set(cur.wireframe)
    surface.setRim(cur.rimBoost)
  }

  function update(dt, simDt) {
    simTime += simDt
    safeUpdate(dt, simTime)
    let moving = false
    const k = 1 - Math.exp(-dt / TAU)
    for (const key in target) {
      const d = target[key] - cur[key]
      if (d === 0) continue
      moving = true
      cur[key] = Math.abs(d) < 1e-3 ? target[key] : cur[key] + d * k
    }
    if (idle && !moving && !active) return   // cervello originale: nessun lavoro
    compose()
    if (!active && !moving) { idle = true }
  }

  // --- per l'esportazione immagine ---
  // prepara (async: costruisce il wireframe se serve) e poi freeze() applica subito i valori obiettivo
  async function prepareFrame(time) {
    await whenReady()
    safeUpdate(0, time)
    if (target.wireframe > 0.002) await env.surface.wire.ensure()
  }
  function freeze(time) {
    const saved = { ...cur }
    safeUpdate(0, time)
    Object.assign(cur, target)
    compose()
    return function restore() { Object.assign(cur, saved); idle = false; env.applyMaterials() }
  }

  function dispose() { teardown(); env.brainRoot.remove(archGroup); listeners.clear() }

  return { set, whenReady, current, list, onChange, update, prepareFrame, freeze, compose, dispose, look: cur, target, labels: Object.fromEntries(MODULES.map((m) => [m.id, m.label])) }
}
