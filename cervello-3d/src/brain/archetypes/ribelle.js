// Il Ribelle: SEGNAPOSTO della fase 1 (serve solo a provare l'impianto). Da sostituire con la versione vera.
// Contratto: create(ctx) ritorna { update(dt, simTime), dispose() }.
// Pilota ctx.look, aggiunge oggetti con ctx.add (vengono ripuliti da soli).
export default {
  id: 'ribelle',
  label: "Il Ribelle",
  create(ctx) {
    const { look } = ctx
    look.filamentAmount = 0.4; look.pulseBright = 2   // segnaposto
    return {
      update(dt, simTime) {},
      dispose() {},   // oggetti di ctx.add e valori look li ripulisce il gestore
    }
  },
}
