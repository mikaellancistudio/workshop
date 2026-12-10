# Cervello 3D

Prototipo: cervello umano 3D (forma dal file `public/models/brain.fbx`) fatto di filamenti luminosi, con neuroni, sinapsi e impulsi che scorrono. Vue 3 + Vite + three.js + Tweakpane.

```
npm install
npm run dev
```

## Archetipi (10 varianti del cervello)

Nel pannello, cartella **ARCHETYPES**: dieci caselle a scelta esclusiva (Il Precisino, Il Secchione, Il Creativo, Il Ribelle, Il Caotico, Il Minimalista, Lo Smanettone, L'Impulsivo, Il Performer, Il Multitasking), il pulsante **Cervello originale** e **Esporta immagine**.
Id: `precisino, secchione, creativo, ribelle, caotico, minimalista, smanettone, impulsivo, performer, multitasking`.

### Aggiungere o modificare un archetipo
Si modifica solo il proprio file in `src/brain/archetypes/<id>.js`. Contratto:

```js
export default {
  id: 'precisino', label: 'Il Precisino',
  create(ctx) {            // ctx: vedi sotto
    ctx.look.wireframe = 1 // valori "look": obiettivi, il gestore li raggiunge con una dissolvenza di ~0.4 s
    const ring = ctx.add(ctx.kit.glowLines(ctx.shared, positions)) // oggetto tracciato: sparisce da solo
    return { update(dt, simTime) {}, dispose() {} }  // simTime = tempo di simulazione (si ferma con "Ferma il tempo")
  },
}
```
`ctx`: `THREE, scene, brainRoot, camera, renderer, composer, bloom, params, shared, surface, filMat, neurons, pulses, brain, sampleSurface(rng, out), rng(seed), add(obj, parent?), onDispose(fn), brainRadius (~0.95), bbox, look, kit`.
Non toccare `params`. `look` (default): `surfaceOpacity, filamentOpacity, filamentAmount, neuronGlow, pulseSpeed, pulseDensity, pulseTrail, pulseBright, burstRate, bloom` = 1 (moltiplicatori); `dendrites` = 1 (0..1); `hueShift` = 0 (giri, 0.1 = 36 gradi); `wireframe` = 0 (0..1); `rimBoost` = 1. Si compongono per moltiplicazione con il pannello e con i SUPERPOWERS.
`kit.js`: `glowLineMaterial`, `glowLines`, `glowPointsMaterial`, `glowPoints`, `createGlyphAtlas`, `glyphPointsMaterial`, `glyphPoints`, `rng`, `disposeObject`. Gli oggetti di `ctx.add` stanno sotto il cervello (seguono Vola e Invisibilità); i cloni di Clonazione ereditano il look e il wireframe ma non questi oggetti extra.
Per immagini riproducibili, calcolare lo stato da `simTime` (funzione pura del tempo) dove possibile.

### Dall'esterno (totem, quiz)
- `window.setArchetype('creativo')`, oppure `window.setArchetype(null)` per l'originale.
- `api.archetypes.set(id|null)`, `.current()`, `.list()`, `.onChange(fn)`.

### Esportare l'immagine finale
`await api.exportImage({ width: 2400, height: 3000, archetype: 'creativo', time: 14, download: false })` ritorna un Blob PNG. Camera fissa uguale per tutti (`EXPORT_CAMERA` in `src/brain/export.js`), SUPERPOWERS ignorati, tempo fisso: stessi parametri, stessa immagine. Senza `archetype` usa quello attivo; `null` = originale. Se la GPU non regge la dimensione, viene ridotta con un avviso in console. Il pulsante "Esporta immagine" scarica `archetipo-<id>.png` (o `cervello-originale.png`). Per esportarli tutti: ciclo `for (const {id} of api.archetypes.list()) await api.exportImage({archetype: id, download: true})`.

### Esportare tutti i PNG in una volta (sviluppo)
1. `node tools/receive-exports.mjs` (riceve i file su `http://localhost:5399` e li salva in `export-output/`, ignorata da Git).
2. Con `npm run dev` acceso, nella console del browser: `await window.exportAll({ endpoint: 'http://localhost:5399' })` (10 archetipi + `cervello-originale.png`; disponibile solo in sviluppo).
Il tempo della foto per archetipo sta in `EXPORT_TIMES` (`src/brain/archetypes/index.js`, ora solo `creativo: 27`; gli altri usano 14). Un archetipo che costruisce cose in modo asincrono può ritornare `ready` (Promise) da `create()`: l'esportazione la attende.
