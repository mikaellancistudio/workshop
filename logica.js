// Calcolo del risultato: cerca la combinazione nella matrice. Nessun punteggio, nessuno spareggio.
// Funziona sia nel browser (script globale) sia in Node (per la verifica).
function calcolaRisultato(lettere) {
  if (!Array.isArray(lettere) || lettere.length !== 4) {
    throw new Error("Servono 4 risposte, ricevute: " + JSON.stringify(lettere));
  }
  var chiave = lettere.join("-");
  var voce = MATRICE[chiave];
  if (!voce) {
    throw new Error("Combinazione non trovata nella matrice: " + chiave);
  }
  return voce.archetipo;
}
if (typeof module !== "undefined") module.exports = { calcolaRisultato: calcolaRisultato };
