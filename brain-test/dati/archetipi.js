// Dati dei 10 archetipi (script globale, caricato prima di app.js).
// La chiave è il nome dell'archetipo come nella MATRICE/CSV (non cambiarla: la matrice usa i nomi vecchi).
// `nome`: nome mostrato a schermo (può essere diverso dalla chiave); `descrizione`: testo sotto il nome.
// `colore`: sfondo della zona alta della carta finale (dove sta il cervello). Cambialo qui, nient'altro da toccare.
// Campi futuri (per il modello 3D del cervello, ancora da collegare):
//   modello3d: "cervelli/precisino.glb",   // file del modello 3D
//   forma: "...",                          // forma del cervello
var ARCHETIPI = {
  Precisino: {
    nome: "Precisino",
    colore: "#9CC9FF",
    descrizione: "Noti ogni pixel fuori posto, Ami ordine e precisione, coerenza e dettagli. Probabilmente allinei anche i pensieri alle guide di illustrator."
  },
  Studioso: {
    nome: "Secchione",
    colore: "#A8D8A0",
    descrizione: "Sai sempre qualcosa in più, anche quando nessuno te l’ha chiesto. Hai una risposta per tutto e tre curiosità da aggiungere."
  },
  Creativo: {
    nome: "Creativo",
    colore: "#FFD166",
    descrizione: "La tua testa è una fabbrica di idee 24 ore su 24. Trovi ispirazione anche sulle macchie del soffitto. Il problema? A volte hai più idee che tempo per realizzarle."
  },
  Ribelle: {
    nome: "Ribelle",
    colore: "#FF7A59",
    descrizione: "Le regole? Le conosci, giusto per sapere quali ignorare. Non sei qui per per seguire le istruzioni, ma per chiederti chi le abbia scritte."
  },
  Caotico: {
    nome: "Caotico",
    colore: "#B084F5",
    descrizione: "Hai iniziato tre cose, ne hai dimenticate due e nel frattempo ti è venuta un’idea completamente diversa. Il tuo metodo di lavoro è un mistero persino per te."
  },
  Minimalista: {
    nome: "Minimalista",
    colore: "#CFCFCF",
    descrizione: "Meno cose, meno parole, meno problemi. Hai il talento di eliminare tutto ciò che non serve, se una cosa si può fare in tre mosse, perché farla in quattro?"
  },
  Nerd: {
    nome: "Smanettone",
    colore: "#4FD1C5",
    descrizione: "Apri, smonti, modifichi e riconfiguri. Il manuale di istruzioni? Lo leggi solo quando hai già rotto qualcosa."
  },
  Impulsivo: {
    nome: "Impulsivo",
    colore: "#FFB36B",
    descrizione: "Prima agisci, poi eventualmente ci pensi. Le decisioni migliori nascono in tre secondi, e quelle peggiori pure."
  },
  Presentatore: {
    nome: "Performer",
    colore: "#8FA8FF",
    descrizione: "Dove c’è un pubblico, ci sei tu. Anche una semplice pausa caffè può trasformarsi in uno spettacolo."
  },
  Multitasking: {
    nome: "Multitasking",
    colore: "#6FD3A8",
    descrizione: "Il tuo cervello sembra avere più processori di un computer. Hai sempre mille cose da fare ma guai a fermarti."
  }
};
var COLORE_RISERVA = "#D9D9D9"; // grigio chiaro se un archetipo non ha colore nei dati

// Colore della zona alta per l'archetipo dato (mai errori: se manca usa il grigio di riserva).
function coloreArchetipo(nome) {
  var a = ARCHETIPI[nome];
  return (a && a.colore) || COLORE_RISERVA;
}

// Nome mostrato a schermo: se manca si usa il nome della matrice.
function nomeArchetipo(chiave) {
  var a = ARCHETIPI[chiave];
  return (a && a.nome) || chiave;
}
// Descrizione mostrata a schermo: se manca, nessun testo.
function descrizioneArchetipo(chiave) {
  var a = ARCHETIPI[chiave];
  return (a && a.descrizione) || "";
}
