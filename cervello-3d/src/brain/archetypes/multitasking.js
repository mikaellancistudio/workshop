// Il Multitasking: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'multitasking',
  label: "Il Multitasking",
  create(ctx) {
    const { look } = ctx
    look.pulseDensity = 2; look.filamentOpacity = 1.6   // segnaposto
    return {
      update(dt, simTime) {},
      dispose() {},   // oggetti di ctx.add e valori look li ripulisce il gestore
    }
  },
}
