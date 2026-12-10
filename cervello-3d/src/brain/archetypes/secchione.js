// Il Secchione: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto e il kit). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'secchione',
  label: "Il Secchione",
  create(ctx) {
    const { look, kit, shared, sampleSurface, rng } = ctx
    look.hueShift = 0.08; look.pulseBright = 1.4   // segnaposto
    // prova del kit: 120 cifre luminose appena sopra la superficie
    const atlas = kit.createGlyphAtlas({ chars: '0123456789' })
    const r = rng(11), o = {}, pos = []
    for (let i = 0; i < 120; i++) { sampleSurface(r, o); pos.push(o.x + o.nx * 0.05, o.y + o.ny * 0.05, o.z + o.nz * 0.05) }
    ctx.add(kit.glyphPoints(shared, atlas, pos, { size: 0.035, seed: 3 }))
    return {
      update(dt, simTime) {},
      dispose() { atlas.dispose() },
    }
  },
}
