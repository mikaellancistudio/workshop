// Punto d'ingresso del cervello 3D. Espone alla parte non-modulo del sito (app.js) l'oggetto window.Cervello3D:
//   Cervello3D.stato            "caricamento" | "pronto" | "errore"
//   Cervello3D.pronto           Promise (si risolve quando la scena è costruita; si rifiuta se il 3D non è utilizzabile)
//   Cervello3D.montaIn(zona, palette, archetipoId)  sposta il canvas dentro "zona", applica i colori e fa partire l'animazione (true se montato).
//                                      archetipoId = id del cervello personale ("precisino", "secchione", ...); senza id (idle) il cervello è quello standard.
//   Cervello3D.archetipoPronto         Promise: si risolve quando l'archetipo montato ha finito di costruirsi (subito se non ne ha)
//   Cervello3D.impostaArchetipo(id)    cambia solo l'archetipo (null = standard); smonta pulito il precedente
//   Cervello3D.sfumaPalette(palette, ms)  passa gradualmente ai nuovi colori { a, b, accento, sfondo }
//   Cervello3D.impostaSuperpotere(id, veloce)  attiva un superpotere sul cervello ("tempo", "vola", "invisibilita", "clonazione", "velocita"; null = nessuno)
//   Cervello3D.fermaAnimazione()       ferma il ciclo di animazione (da chiamare quando il canvas non si vede)
//   Cervello3D.impostaPalette(palette) cambia solo i colori { a, b, accento, sfondo }
//   Cervello3D.impostaImpulsi({ velocita, quantita, scia, scarica }) / ripristinaImpulsi()  sinapsi guidate dal sensore di distanza (sinapsi.js)
//   Cervello3D.misure           tempi di costruzione (ms) e fps stimati
// Quando è pronto parte anche l'evento "cervello3d-pronto" su window. Se il WebGL manca o il caricamento fallisce
// il sito resta col cervello SVG: un solo avviso in console, nessun errore bloccante.
import * as THREE from 'three'
import { loadBrain } from './brainGeometry.js'
import { creaScena } from './scena.js'
import { impostazioni } from './common.js'

const C = { stato: 'caricamento', misure: { costruzioneMs: 0, tempi: {} } }
window.Cervello3D = C

let renderer = null, scena = null, zonaAttuale = null, ro = null, attivo = false, ultimo = 0
let fps = { frame: 0, da: 0 }

// Fotogramma subito (per salvare la card come immagine): ridisegna e legge il canvas nello stesso istante
C.fotogramma = () => { try { if (!scena || !renderer) return null; scena.passo(0); return renderer.domElement.toDataURL('image/png') } catch (e) { return null } }

C.pronto = new Promise((risolvi, rifiuta) => { C._ok = risolvi; C._ko = rifiuta })
C.pronto.catch(() => {}) // niente "unhandled rejection": l'errore è già gestito con un avviso

function fallisci(e) {
  if (C.stato === 'errore') return
  C.stato = 'errore'
  console.warn('Cervello 3D non disponibile, resta il cervello SVG:', e && e.message ? e.message : e)
  window.dispatchEvent(new Event('cervello3d-errore'))
  C._ko(e)
}

function ciclo() {
  if (!attivo) return
  if (!renderer.domElement.isConnected) { C.fermaAnimazione(); return } // canvas non più nella pagina: si ferma da solo
  const t = performance.now()
  const dt = Math.min((t - ultimo) / 1000, 0.05)
  ultimo = t
  scena.passo(dt)
  fps.frame++
  if (t - fps.da >= 1000) { C.misure.fpsReali = Math.round((fps.frame * 1000) / (t - fps.da)); fps = { frame: 0, da: t } }
}

function adatta() {
  if (!zonaAttuale || !scena) return
  const w = zonaAttuale.clientWidth, h = zonaAttuale.clientHeight
  if (w > 0 && h > 0) scena.ridimensiona(w, h)
}

// Per le verifiche: quanti oggetti e risorse GPU ci sono adesso (deve restare stabile dopo molti cambi di archetipo)
C.diagnostica = function () {
  if (!renderer || !scena) return null
  let oggetti = 0
  scena.scene.traverse(() => { oggetti++ })
  const m = renderer.info.memory
  return { oggetti, geometrie: m.geometries, texture: m.textures, programmi: renderer.info.programs ? renderer.info.programs.length : 0 }
}

C.fermaAnimazione = function () {
  attivo = false
  if (renderer) renderer.setAnimationLoop(null)
  C.misure.animazioneAttiva = false
}

C.impostaPalette = function (p) { if (scena) scena.impostaPalette(p) }
// Impulsi (le "sinapsi"): { velocita, quantita, scia, scarica } = pulseSpeed, pulseDensity, pulseTrail, burstRate. La prima pagina li guida col sensore
// di distanza (sinapsi.js). ripristinaImpulsi() torna ai valori di dati/cervello3d.js (non fa nulla se non erano stati cambiati).
let impulsiForzati = false
C.impostaImpulsi = function (v, energia) {
  if (!scena) return
  const p = scena.params
  p.pulseSpeed = v.velocita; p.pulseDensity = v.quantita; p.pulseTrail = v.scia; p.burstRate = v.scarica
  p.energia = energia === undefined ? 1 : energia // luce e rotazione: 0 = spento e fermo, 1 = tutto al massimo
  impulsiForzati = true
}
C.ripristinaImpulsi = function () {
  if (!scena || !impulsiForzati) return
  const b = impostazioni().parametri, p = scena.params
  p.pulseSpeed = b.pulseSpeed; p.pulseDensity = b.pulseDensity; p.pulseTrail = b.pulseTrail; p.burstRate = b.burstRate
  delete p.energia
  impulsiForzati = false
}
// Passa ai nuovi colori in modo graduale (ms millisecondi), senza cambiare l'inquadratura
C.sfumaPalette = function (p, ms) { if (scena) scena.sfumaPalette(p, ms) }

// Superpoteri (domanda D3): "tempo" | "vola" | "invisibilita" | "clonazione" | "velocita"; null/altro = nessuno. Uno solo alla volta.
C.impostaSuperpotere = function (id, veloce) {
  if (!scena) return
  const p = scena.params
  p.spFreeze = id === 'tempo'
  p.spFly = id === 'vola'
  p.spInvisible = id === 'invisibilita'
  p.spClone = id === 'clonazione'
  p.spSpeed = id === 'velocita'
  p.spQuick = !!veloce // true: i cloni spariscono in fretta (viaggio verso la carta finale)
}

// Smonta l'archetipo attuale (dispose: geometrie, materiali, texture) e crea il nuovo. Ritorna una Promise "pronto".
C.impostaArchetipo = function (id) {
  if (!scena) return Promise.resolve()
  const t0 = performance.now()
  let p
  try { p = scena.archetipi.set(id || null) } catch (e) { console.warn('Archetipo non impostato, resta il cervello standard:', e && e.message ? e.message : e); p = null }
  const creazione = Math.round(performance.now() - t0)
  C.archetipoPronto = Promise.resolve(p).then(() => {
    C.misure.archetipo = { id: id || null, creazioneMs: creazione, prontoMs: Math.round(performance.now() - t0) }
  })
  return C.archetipoPronto
}

C.montaIn = function (zona, palette, archetipoId, opzioni) {
  if (C.stato !== 'pronto' || !zona) return false
  const cfg = impostazioni()
  scena.impostaPalette(palette || cfg.paletteIdle)
  if (!(opzioni && opzioni.continua)) {
    C.impostaSuperpotere(null)
    scena.superpoteri.reset() // ogni schermata parte da cervello a riposo (con continua: true no, il viaggio dei superpoteri finisce da solo)
  }
  C.impostaArchetipo(archetipoId)
  zona.appendChild(renderer.domElement)
  zonaAttuale = zona
  if (ro) ro.disconnect()
  ro = new ResizeObserver(() => { adatta(); if (!attivo) scena.passo(0) })
  ro.observe(zona)
  adatta()
  scena.passo(0) // un frame subito: il canvas non appare mai vuoto
  ultimo = performance.now()
  fps = { frame: 0, da: ultimo }
  attivo = true
  C.misure.animazioneAttiva = true
  renderer.setAnimationLoop(ciclo)
  return true
}

async function avvia() {
  const inizio = performance.now()
  try {
    const cfg = impostazioni()
    // 1) il WebGL c'è? Lo si scopre subito, prima di scaricare il modello (4 MB)
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    renderer.domElement.classList.add('cervello3d-canvas')
    renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); C.fermaAnimazione(); fallisci(new Error('contesto WebGL perso')) })
    // 2) modello e scena (a pezzi, con pause)
    const cervello = await loadBrain()
    C.misure.tempi['modello e pieghe'] = Math.round(performance.now() - inizio)
    scena = await creaScena(renderer, cervello, cfg.paletteIdle, C.misure.tempi)
    C.misure.costruzioneMs = Math.round(performance.now() - inizio)
    C.misure.statistiche = scena.statistiche
    C.parametri = scena.params
    C.applicaParametri = scena.applicaParametri
    C.stato = 'pronto'
    C._ok()
    window.dispatchEvent(new Event('cervello3d-pronto'))
  } catch (e) {
    fallisci(e)
  }
}
avvia()
