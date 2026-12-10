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
// Le risposte si salvano per id di domanda (D1..D4), non per posizione.
// Questa funzione le mette nell'ordine D1, D2, D3, D4 richiesto dalla matrice.
function componiRisposte(perId) {
  return ["D1", "D2", "D3", "D4"].map(function (id) { return perId[id]; });
}
// Dalle lettere date in ordine di visualizzazione (come DOMANDE) all'oggetto per id.
function rispostePerId(domande, lettereInOrdine) {
  var perId = {};
  domande.forEach(function (d, i) { perId[d.id] = lettereInOrdine[i]; });
  return perId;
}
// Dal numero della cartella (D1) alla lettera, secondo le `fasce` di domande.js (ognuna vale "fino a" quel numero).
function letteraDaValore(fasce, valore) {
  for (var i = 0; i < fasce.length; i++) {
    if (valore <= fasce[i].fino) return fasce[i].lettera;
  }
  return null;
}
if (typeof module !== "undefined") module.exports = { calcolaRisultato: calcolaRisultato, componiRisposte: componiRisposte, rispostePerId: rispostePerId, letteraDaValore: letteraDaValore };
