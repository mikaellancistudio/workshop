<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { createBrainScene } from './brain/scene.js'
import { createPanel } from './brain/panel.js'
import { loadBrain } from './brain/brainGeometry.js'
import { exportAll } from './brain/export.js'

const host = ref(null)
const loading = ref(true)
let api = null
let panel = null

onMounted(async () => {
  try {
    const brain = await loadBrain() // legge il modello del cervello (FBX)
    if (!host.value) return
    api = createBrainScene(host.value, brain)
    panel = createPanel(api)
    window.setArchetype = (id) => api.archetypes.set(id ?? null) // per totem/quiz: id o null (originale)
    if (import.meta.env.DEV) window.exportAll = (opts) => exportAll(api, opts) // solo in sviluppo: esporta tutti i PNG
    loading.value = false
  } catch (e) {
    console.error('Impossibile caricare il cervello', e)
  }
})
onBeforeUnmount(() => { delete window.setArchetype; delete window.exportAll; panel?.dispose(); api?.dispose() })
</script>

<template>
  <div ref="host" class="host"></div>
  <div class="vignette"></div>
  <header class="title">
    <h1>Cervello 3D</h1>
    <p>Trascina per ruotare · scorri per zoomare</p>
  </header>
  <div v-if="loading" class="loading">Genero il cervello…</div>
</template>

<style>
.host { position: fixed; inset: 0; }
.vignette { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 45%, rgba(2, 2, 12, 0.75) 100%); }
.title { position: fixed; left: 28px; bottom: 24px; pointer-events: none; color: #b9b6e8; font-family: system-ui, sans-serif; }
.title h1 { margin: 0 0 4px; font-size: 22px; font-weight: 300; letter-spacing: 0.18em; text-transform: uppercase; }
.title p { margin: 0; font-size: 13px; opacity: 0.65; letter-spacing: 0.05em; }
.loading { position: fixed; inset: 0; display: grid; place-items: center; color: #9a97d8; font-family: system-ui, sans-serif; letter-spacing: 0.1em; background: #04051a; }
</style>
