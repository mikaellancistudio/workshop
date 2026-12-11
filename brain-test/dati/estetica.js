// Interruttore del ritocco "reference estetica" sulle schermate delle domande (script globale, caricato prima di app.js).
// true = riquadri di tracking, pila di finestre retro nella cartella, icone isometriche, microtesti HUD.
// false = schermate come prima. Colori e misure si regolano nelle variabili in cima a style.css.
// (Per spegnere al volo anche da console: document.getElementById("totem").classList.remove("ref-estetica"))
var REF_ESTETICA = true;

// Tema colori e font delle domande (non tocca idle, carta finale e cervello 3D):
//   "verde-viola" = sfondo lavanda a quadrati pixel, verde acido, font Manrope / Roboto Mono / Press Start 2P (predefinito)
//   "base"        = grigio e nero di prima.
// Le variabili dei colori sono in cima a style.css (--tv-*). Si cambia anche da console: document.getElementById("totem").classList.toggle("tema-vv").
var TEMA_UI = "verde-viola";
