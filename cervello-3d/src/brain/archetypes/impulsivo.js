// L'Impulsivo: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'impulsivo',
  label: "L'Impulsivo",
  create(ctx) {
    const { look } = ctx
    look.pulseDensity = 3; look.burstRate = 3   // segnaposto
    return {
      update(dt, simTime) {},
      dispose() {},   // oggetti di ctx.add e valori look li ripulisce il gestore
    }
  },
}
