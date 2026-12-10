// Testi delle domande. Le lettere A-E corrispondono alle risposte nell'ordine scritto.
// "tipo" decide la forma grafica: schede, pulsanti, cerchi, carosello.
var DOMANDE = [
  {
    testo: "Se il tuo cervello fosse un computer, quante schede avresti aperte?",
    tipo: "schede",
    risposte: [
      { lettera: "A", testo: "Zero" },
      { lettera: "B", testo: "Una" },
      { lettera: "C", testo: "Da 2 a 5" },
      { lettera: "D", testo: "Da 6 a 10" },
      { lettera: "E", testo: "Da 11 a 100" }
    ]
  },
  {
    testo: "Come prepari la valigia prima di partire?",
    tipo: "pulsanti",
    risposte: [
      { lettera: "A", testo: "Preparo tutto qualche giorno prima." },
      { lettera: "B", testo: "Butto dentro quello che capita." },
      { lettera: "C", testo: "Porto il minimo indispensabile." },
      { lettera: "D", testo: "Aspetto l'ultimo momento." },
      { lettera: "E", testo: "Un outfit per ogni occasione." }
    ]
  },
  {
    testo: "Se potessi avere un superpotere, quale sceglieresti?",
    tipo: "cerchi",
    risposte: [
      { lettera: "A", testo: "Fermare il tempo." },
      { lettera: "B", testo: "Volare." },
      { lettera: "C", testo: "Attraversare i muri." },
      { lettera: "D", testo: "Clonarmi." },
      { lettera: "E", testo: "La supervelocità." }
    ]
  },
  {
    testo: "Quale di questi oggetti ti rappresenta maggiormente?",
    tipo: "carosello",
    risposte: [
      { lettera: "A", testo: "PC.", forma: "quadrato" },
      { lettera: "B", testo: "Cassa.", forma: "cerchio" },
      { lettera: "C", testo: "Agenda.", forma: "triangolo" },
      { lettera: "D", testo: "Coltellino svizzero.", forma: "rombo" }
    ]
  }
];
