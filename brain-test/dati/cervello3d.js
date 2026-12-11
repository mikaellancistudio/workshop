// Impostazioni del cervello 3D (script globale, caricato prima di cervello3d/index.js).
// Modifica qui i valori: non serve toccare il codice. Si ricarica la pagina per vedere l'effetto.
// I valori di "parametri" sono quelli del branch cervello-3d (common.js, defaultParams).
var CERVELLO3D = {
  modello: "modelli/brain.fbx",   // file del modello 3D (FBX)
  antialias: 4,                   // levigatura dei bordi (0 = spenta, 4 = buona): toglie lo sfarfallio dei fili sottili; se il totem va a scatti provare 2 o 0
  pixelRatioMax: 1.5,             // tetto della nitidezza: più basso = più veloce sul totem (1 = leggero)
  riempimentoSuperpoteri: 0.5,    // come riempimento, ma per il cervello dietro ai cerchi della domanda dei superpoteri
  riempimentoSfondo: 0.6,         // come riempimento, ma per il cervello tenue dietro alle altre domande
  riempimento: 0.75,              // quota della larghezza della zona occupata dal cervello (0.75 = 75%)
  fov: 40,                        // apertura dell'obiettivo (gradi)
  direzioneCamera: [3.7, 0.7, 1.9], // da che parte si guarda il cervello (solo la direzione: la distanza si calcola da sola)
  sfondoPredefinito: "#04051a",   // fondo scuro della scena e della zona alta dell'idle
  // Schermata idle: tutta la pagina ha questo sfondo (anche nel CSS: .idle). Qui i colori e quanto largo è il cervello (0.88 = 88%).
  // Nella carta finale i colori arrivano da dati/archetipi.js
  paletteIdle: { a: "#8a5cff", b: "#3f7dff", accento: "#ff9a2a", sfondo: "#04051a", riempimento: 0.88 },
  // Pagina finale a tutto schermo: il cervello occupa 'riempimento' della larghezza e sale di 'spostaSu' x altezza rispetto al centro,
  // per lasciare aria ai testi in basso. I colori arrivano da dati/archetipi.js.
  paletteRisultato: { riempimento: 0.70, spostaSu: 0.12 },
  parametri: {
    pulseSpeed: 0.9,        // velocità impulsi (unità/secondo)
    pulseDensity: 0.3,      // quota di percorsi con impulso attivo
    pulseTrail: 0.22,       // lunghezza scia
    burstRate: 0.9,         // raffiche di "scarica" al secondo
    filamentOpacity: 0.2,   // opacità dei fili
    filamentAmount: 0.85,   // quantità di fili visibili
    surfaceOpacity: 0.35,   // opacità della superficie traslucida
    neuronGlow: 1.0,        // luce dei neuroni
    bloomStrength: 0.5,     // forza del bagliore
    bloomRadius: 0.4,       // raggio del bagliore
    bloomThreshold: 0.25,   // soglia del bagliore
    autoRotate: 0.8,        // rotazione automatica nella carta finale: 1 = un giro al minuto (0 = ferma)
    autoRotateIdle: 1.1     // rotazione della prima pagina (cervello standard, senza archetipo)
  }
};
