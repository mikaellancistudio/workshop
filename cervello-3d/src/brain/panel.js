// Pannello Tweakpane con i parametri regolabili a occhio
import { Pane } from 'tweakpane'

export function createPanel(api) {
  const p = api.params
  const pane = new Pane({ title: 'Impostazioni cervello' })
  const col = pane.addFolder({ title: 'Colori' })
  col.addBinding(p, 'colorA', { label: 'Viola', view: 'color' })
  col.addBinding(p, 'colorB', { label: 'Blu', view: 'color' })
  col.addBinding(p, 'accent', { label: 'Arancio', view: 'color' })
  const imp = pane.addFolder({ title: 'Impulsi' })
  imp.addBinding(p, 'pulseSpeed', { label: 'Velocità', min: 0.1, max: 3, step: 0.05 })
  imp.addBinding(p, 'pulseDensity', { label: 'Quantità', min: 0, max: 1, step: 0.01 })
  imp.addBinding(p, 'pulseTrail', { label: 'Scia', min: 0.05, max: 0.8, step: 0.01 })
  imp.addBinding(p, 'burstRate', { label: 'Scariche/s', min: 0, max: 4, step: 0.1 })
  const fil = pane.addFolder({ title: 'Filamenti e luce' })
  fil.addBinding(p, 'filamentAmount', { label: 'Quantità fili', min: 0.05, max: 1, step: 0.01 })
  fil.addBinding(p, 'filamentOpacity', { label: 'Opacità fili', min: 0, max: 1.5, step: 0.01 })
  fil.addBinding(p, 'surfaceOpacity', { label: 'Superficie', min: 0, max: 1.5, step: 0.01 })
  fil.addBinding(p, 'neuronGlow', { label: 'Neuroni', min: 0, max: 2.5, step: 0.05 })
  fil.addBinding(p, 'bloomStrength', { label: 'Bagliore', min: 0, max: 3, step: 0.05 })
  fil.addBinding(p, 'bloomRadius', { label: 'Raggio bagliore', min: 0, max: 1.2, step: 0.01 })
  fil.addBinding(p, 'bloomThreshold', { label: 'Soglia bagliore', min: 0, max: 1, step: 0.01 })
  const mov = pane.addFolder({ title: 'Movimento' })
  mov.addBinding(p, 'autoRotate', { label: 'Rotazione', min: 0, max: 5, step: 0.05 })
  const sup = pane.addFolder({ title: 'SUPERPOWERS' })
  sup.addBinding(p, 'spFreeze', { label: 'Ferma il tempo' })
  sup.addBinding(p, 'spFly', { label: 'Vola' })
  sup.addBinding(p, 'spInvisible', { label: 'Invisibilità' })
  sup.addBinding(p, 'spClone', { label: 'Clonazione' })
  sup.addBinding(p, 'spSpeed', { label: 'Supervelocità' })
  // ARCHETIPI: caselle a scelta esclusiva + ripristino + esportazione immagine
  const arc = pane.addFolder({ title: 'ARCHETYPES' })
  const A = api.archetypes
  const state = {}
  const bindings = {}
  for (const { id, label } of A.list()) {
    state[id] = false
    bindings[id] = arc.addBinding(state, id, { label })
    bindings[id].on('change', (ev) => {
      if (ev.value) A.set(id)                    // set() aggiorna le altre caselle tramite onChange
      else if (A.current() === id) A.set(null)
    })
  }
  const syncBoxes = (cur) => { for (const id in state) state[id] = id === cur; arc.refresh() }
  const offChange = A.onChange(syncBoxes)
  arc.addButton({ title: 'Cervello originale' }).on('click', () => A.set(null))
  const exp = { tempo: 14 }
  arc.addBinding(exp, 'tempo', { label: 'Tempo foto', min: 0, max: 600, step: 0.5 })
  arc.addButton({ title: 'Esporta immagine' }).on('click', () => {
    api.exportImage({ time: exp.tempo, download: true }).catch((e) => console.error('Esportazione non riuscita', e))
  })
  pane.on('change', () => api.applyParams())
  return { pane, dispose: () => { offChange(); pane.dispose() } }
}
