// Dati dei 10 archetipi (script globale, caricato prima di app.js).
// La chiave è il nome ESATTO dell'archetipo come nella matrice (non cambiarla).
// `colore`: sfondo della zona alta della carta finale (dove sta il cervello). Cambialo qui, nient'altro da toccare.
// Campi futuri (per il modello 3D del cervello, ancora da collegare):
//   modello3d: "cervelli/precisino.glb",   // file del modello 3D
//   forma: "...",                          // forma del cervello
var ARCHETIPI = {
  Precisino:    { colore: "#9CC9FF" },
  Studioso:     { colore: "#A8D8A0" },
  Creativo:     { colore: "#FFD166" },
  Ribelle:      { colore: "#FF7A59" },
  Caotico:      { colore: "#B084F5" },
  Minimalista:  { colore: "#E4E4E4" },
  Nerd:         { colore: "#4FD1C5" },
  Impulsivo:    { colore: "#FFB36B" },
  Presentatore: { colore: "#8FA8FF" },
  Multitasking: { colore: "#6FD3A8" }
};
var COLORE_RISERVA = "#D9D9D9"; // grigio chiaro se un archetipo non ha colore nei dati

// Colore della zona alta per l'archetipo dato (mai errori: se manca usa il grigio di riserva).
function coloreArchetipo(nome) {
  var a = ARCHETIPI[nome];
  return (a && a.colore) || COLORE_RISERVA;
}
