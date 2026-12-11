// Testi delle domande. Le lettere A-E corrispondono alle risposte nell'ordine scritto.
// Ordine di visualizzazione (come nel Figma): oggetti, schede, valigia, superpotere.
// "effetto" (solo D3): superpotere del cervello 3D mostrato quando il cerchio è evidenziato (vedi cervello3d/superpoteri.js).
// "id" è la colonna del CSV/matrice: D1=schede, D2=valigia, D3=superpotere, D4=oggetti.
// "tipo" decide la veste grafica: numero (0-50), slider (carte), cerchi, carosello.
var DOMANDE = [
  {
    id: "D4",
    testo: "Quale di questi oggetti ti rappresenta maggiormente?",
    tipo: "carosello",
    risposte: [
      { lettera: "A", testo: "PC", icona: "pc" },
      { lettera: "B", testo: "Cassa", icona: "cassa" },
      { lettera: "C", testo: "Agenda", icona: "agenda" },
      { lettera: "D", testo: "Coltellino svizzero", icona: "coltellino" }
    ]
  },
  {
    id: "D1",
    testo: "Se il tuo cervello fosse un computer, quante schede avresti aperte?",
    tipo: "numero",
    // Un numero da `min` a `max`. Ogni fascia vale fino al numero `fino` (compreso) e
    // registra la lettera della matrice. Per cambiare le soglie o aggiungere una fascia basta
    // modificare questo elenco: l'ultima fascia deve arrivare a `max`. Le lettere sono quelle della matrice.
    min: 0,
    max: 50,
    fasce: [
      { fino: 10, lettera: "A" },
      { fino: 20, lettera: "B" },
      { fino: 30, lettera: "C" },
      { fino: 40, lettera: "D" },
      { fino: 50, lettera: "E" }
    ]
  },
  {
    id: "D2",
    testo: "Come prepari la valigia prima di partire?",
    tipo: "slider",
    risposte: [
      { lettera: "A", testo: "Preparo tutto qualche giorno prima" },
      { lettera: "B", testo: "Butto dentro quello che capita" },
      { lettera: "C", testo: "Porto il minimo indispensabile" },
      { lettera: "D", testo: "Aspetto l'ultimo momento" },
      { lettera: "E", testo: "Un outfit per ogni occasione" }
    ]
  },
  {
    id: "D3",
    testo: "Se potessi avere un superpotere, quale sceglieresti?",
    tipo: "cerchi",
    risposte: [
      { lettera: "A", testo: "Fermare il tempo", effetto: "tempo" },
      { lettera: "B", testo: "Volare", effetto: "vola" },
      { lettera: "C", testo: "Attraversare i muri", effetto: "invisibilita" },
      { lettera: "D", testo: "Clonarmi", effetto: "clonazione" },
      { lettera: "E", testo: "La supervelocità", effetto: "velocita" }
    ]
  }
];
