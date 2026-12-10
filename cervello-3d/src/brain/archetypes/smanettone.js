// Lo Smanettone: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto e il kit). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'smanettone',
  label: "Lo Smanettone",
  create(ctx) {
    const { look, kit, shared, brainRadius } = ctx
    look.bloom = 1.8   // segnaposto
    // prova del kit: un anello di linee luminose attorno al cervello
    const pos = [], n = 96, R = brainRadius * 1.25
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2
      pos.push(Math.cos(a) * R, 0, Math.sin(a) * R, Math.cos(b) * R, 0, Math.sin(b) * R)
    }
    const ring = ctx.add(kit.glowLines(shared, pos, { opacity: 0.9, mix: 0.6, acc: 0.3 }))
    return {
      update(dt, simTime) { ring.rotation.y = simTime * 0.3 },
      dispose() {},
    }
  },
}
