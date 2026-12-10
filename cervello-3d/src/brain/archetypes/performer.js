// Il Performer: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'performer',
  label: "Il Performer",
  create(ctx) {
    const { look } = ctx
    look.rimBoost = 2.5; look.surfaceOpacity = 1.4   // segnaposto
    return {
      update(dt, simTime) {},
      dispose() {},   // oggetti di ctx.add e valori look li ripulisce il gestore
    }
  },
}
