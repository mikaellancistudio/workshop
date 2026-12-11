// MUSICA DI SOTTOFONDO (Strudel, solo sintetizzatori: nessun campione, funziona offline). Questo e' l'UNICO file da toccare per cambiare la musica.
// Il motore (musica.js nella cartella principale) legge solo cio' che e' scritto qui.
//
// Come e' fatta
//   LOOP_BASE   = gli strati sempre presenti (idle e domande, identico). Ogni strato ha un nome, un codice Strudel, un livello (0-1) e un'orbita.
//   VARIAZIONI  = una per archetipo (id come in dati/archetipi.js). Ogni variazione toglie 'rimuovi' strati del loop base e ne aggiunge
//                 'aggiungi' di nuovi. Stesso tempo e stessa tonalita' del loop: cambia solo uno o due elementi.
//   Il motore NON cambia mai pattern a ogni frame: li ricostruisce solo quando si passa da base a variazione (e viceversa),
//   sul prossimo battuta, con dissolvenza degli strati di MUSICA.rampaMs.
//
// Tonalita': re minore naturale (re mi fa sol la sib do). Accordi, uno ogni 2 cicli (= 8 battiti): Dm | Bb | Gm | Am. Tempo 90 bpm, 4 battiti per ciclo.
// Il codice di ogni strato e' Strudel (https://strudel.cc/learn): NON mettere .gain(...) (lo gestisce il motore) e NON usare campioni (s("bd"), s("hh")...).
// Suoni ammessi: sine, triangle, sawtooth, square, supersaw, e i rumori white, pink, brown.

var MUSICA = {
  bpm: 90,                  // tempo
  battitiPerCiclo: 4,
  tonalita: "re minore",
  volume: 0.35,             // volume di partenza (0-1); poi M, + e - lo cambiano e il valore resta in localStorage
  passoVolume: 0.1,         // tasti + e -
  entrataMs: 3000,          // dissolvenza in entrata quando la musica parte
  uscitaMs: 400,            // dissolvenza quando si silenzia con M
  rampaMs: 1500,            // dissolvenza tra loop base e variazione (e ritorno)
  ritardoAvvioMs: 1200,     // si carica Strudel dopo questo tempo dall'apertura della pagina (non rallenta il 3D)
  limitatore: { soglia: -8, rapporto: 20, attacco: 0.003, rilascio: 0.25 }, // sicurezza contro i picchi (dB)
  chiaveSalvataggio: "braintest.musica",
  etichettaBlocco: "" // testo del pulsante in basso se Chrome blocca l'audio; vuoto = nessuna scritta (l'audio parte comunque al primo clic/tasto)
};

// ---- Armonia -------------------------------------------------------------------------------------------------------------
// pad = accordo tenuto, basso = nota grave, toni = quattro note dell'accordo per gli arpeggi (0 fondamentale, 1 terza, 2 quinta, 3 ottava;
// 4-7 = le stesse un'ottava sopra), grado = posizione della fondamentale nella scala (usata da melodia()).
var ACCORDI = [
  { nome: "Dm", pad: "d3,f3,a3", padAlto: "d4,f4,a4", basso: "d2", toni: ["d4", "f4", "a4", "d5"], grado: 7 },
  { nome: "Bb", pad: "bb2,d3,f3", padAlto: "bb3,d4,f4", basso: "bb1", toni: ["bb3", "d4", "f4", "bb4"], grado: 5 },
  { nome: "Gm", pad: "g2,bb2,d3", padAlto: "g3,bb3,d4", basso: "g1", toni: ["g3", "bb3", "d4", "g4"], grado: 3 },
  { nome: "Am", pad: "a2,c3,e3", padAlto: "a3,c4,e4", basso: "a1", toni: ["a3", "c4", "e4", "a4"], grado: 4 }
];
// Scala di re minore su due ottave (da re3 a la5)
var SCALA = ["d3", "e3", "f3", "g3", "a3", "bb3", "c4", "d4", "e4", "f4", "g4", "a4", "bb4", "c5", "d5", "e5", "f5", "g5", "a5"];

// ---- Costruttori di pattern (restituiscono testo Strudel in mini-notazione) -------------------------------------------------
// Ogni accordo dura 2 cicli: il modello e' diviso in parti uguali su quei 2 cicli (16 simboli = ottavi, 8 = quarti, 6 = terzine di quarto, ...).
function sopraOttava(nota) { return nota.replace(/(\d)$/, function (d) { return String(+d + 1); }); }
function perAccordo(f) { return "<" + ACCORDI.map(function (a, i) { return "[" + f(a, i) + "]"; }).join(" ") + ">/2"; }
// arpeggio("0 . 2 . 1 . . 3 ..."): numeri = tono dell'accordo, . = silenzio, r = tono a caso, r? = tono a caso che a volte salta
function arpeggio(modello) {
  var sim = modello.trim().split(/\s+/);
  return perAccordo(function (a) {
    return sim.map(function (s) {
      if (s === ".") return "~";
      if (s === "r" || s === "r?") return "[" + a.toni.join("|") + "]" + (s === "r?" ? "?" : "");
      var n = +s, nota = a.toni[n % 4];
      return n >= 4 ? sopraOttava(nota) : nota;
    }).join(" ");
  });
}
// melodia("0 1 2 3 4 3 2 1 ..."): numeri = passi di scala sopra (o sotto, se negativi) la fondamentale dell'accordo
function melodia(modello) {
  var sim = modello.trim().split(/\s+/);
  return perAccordo(function (a) {
    return sim.map(function (s) { return s === "." ? "~" : SCALA[Math.max(0, Math.min(SCALA.length - 1, a.grado + (+s)))]; }).join(" ");
  });
}
function suAccordi(campo) { return "<" + ACCORDI.map(function (a) { return "[" + a[campo] + "]"; }).join(" ") + ">/2"; }
function suBasso() { return "<" + ACCORDI.map(function (a) { return a.basso; }).join(" ") + ">/2"; }

// ---- Loop base (idle e domande: sempre uguale) ----------------------------------------------------------------------------
var LOOP_BASE = {
  // pad profondo e lento: il filtro "respira" a ogni accordo
  pad: { livello: 0.24, orbita: 1,
    codice: 'note("' + suAccordi("pad") + '").s("sawtooth").lpf(sine.range(380,1100).slow(8)).lpq(3).attack(2).release(3).legato(1.05).room(.6).size(.8).pan(sine.range(.4,.6).slow(5))' },
  // sub basso discreto
  basso: { livello: 0.34, orbita: 1,
    codice: 'note("' + suBasso() + '").s("sine").attack(.4).release(1.6).legato(1.02).lpf(160)' },
  // battito appena accennato: soffio di rumore sui controtempi, con qualche vuoto
  hat: { livello: 0.1, orbita: 1,
    codice: 's("white").struct("~ x ~ x ~ x ~ [x|~]").hpf(7500).decay(.05).sustain(0).degradeBy(.2)' },
  // arpeggio morbido e sparso, con eco e riverbero
  arp: { livello: 0.3, orbita: 2,
    codice: 'note("' + arpeggio(". . 2 . . 1 . 3  . . 0 . . 2 . .") + '").s("triangle").lpf(2400).decay(.5).sustain(0).delay(.5).delaytime(.5).delayfeedback(.5).room(.7).size(.9)' }
};

// ---- Variazioni per archetipo (id come in dati/archetipi.js) ---------------------------------------------------------------
// rimuovi: nomi di strati del loop base da spegnere. aggiungi: nuovi strati (stessa forma di LOOP_BASE).
var VARIAZIONI = {
  // regolare e pulito: hat e polso perfettamente regolari, arpeggio in ottavi esatti
  precisino: {
    rimuovi: ["hat", "arp"],
    aggiungi: {
      hat: { livello: 0.1, orbita: 1, codice: 's("white").struct("x*8").hpf(8000).decay(.04).sustain(0)' },
      polso: { livello: 0.22, orbita: 1, codice: 'note("d2").s("sine").struct("x ~ x ~").decay(.18).sustain(0).lpf(140)' },
      arp: { livello: 0.28, orbita: 2, codice: 'note("' + arpeggio("0 1 2 3 2 1 2 1  0 1 2 3 2 1 2 1") + '").s("triangle").lpf(2400).decay(.25).sustain(0).delay(.35).delaytime(.333).delayfeedback(.35).room(.5)' }
    }
  },
  // arpeggio piu' melodico: scala ascendente con timbro a campanella (FM)
  secchione: {
    rimuovi: ["arp"],
    aggiungi: {
      campana: { livello: 0.24, orbita: 3, codice: 'note("' + melodia("0 . 1 . 2 . 3 .  4 . 5 . 4 . 2 .") + '").s("sine").fm(2.5).fmh(3.5).decay(1.1).sustain(0).delay(.45).delaytime(.5).delayfeedback(.5).room(.8).size(.9)' }
    }
  },
  // arpeggio ricco e vario, note in piu' e rimbalzi di eco lunghi
  creativo: {
    rimuovi: ["arp"],
    aggiungi: {
      arp: { livello: 0.28, orbita: 3, codice: 'note("' + arpeggio("0 2 . 5 3 . 6 2  . 7 4 . 1 3 5 .") + '").s("triangle").lpf(3000).decay(.6).sustain(0).delay(.65).delaytime(.667).delayfeedback(.68).room(.85).size(.95)' },
      scintilla: { livello: 0.12, orbita: 3, codice: 'note("' + melodia(". . . 9 . . . . . . 8 . . . . .") + '").s("sine").fm(1.5).decay(1.4).sustain(0).delay(.7).delaytime(1).delayfeedback(.6).room(.9)' }
    }
  },
  // ritmo sincopato, filtro piu' aperto, un filo di saturazione
  ribelle: {
    rimuovi: ["hat", "arp"],
    aggiungi: {
      hat: { livello: 0.12, orbita: 1, codice: 's("white").struct("x ~ ~ x ~ x ~ ~  x ~ ~ x ~ x ~ ~").hpf(6500).decay(.06).sustain(0)' },
      arp: { livello: 0.26, orbita: 2, codice: 'note("' + arpeggio("0 . . 2 . 1 . .  3 . 0 . . 2 . 1") + '").s("sawtooth").lpf(3200).lpq(2).decay(.22).sustain(0).shape(.25).delay(.3).delaytime(.375).delayfeedback(.4).room(.4)' }
    }
  },
  // irregolare: note e ritmi a caso, ma sempre nella stessa scala
  caotico: {
    rimuovi: ["hat", "arp"],
    aggiungi: {
      hat: { livello: 0.1, orbita: 1, codice: 's("white").struct("x*8").hpf(7000).decay(.05).sustain(0).degradeBy(.55)' },
      arp: { livello: 0.28, orbita: 2, codice: 'note("' + arpeggio("r? r? . r r? . r? r  . r? r r? . r r? .") + '").s("triangle").lpf(2600).decay(.35).sustain(0).degradeBy(.2).delay(.5).delaytime(.45).delayfeedback(.55).room(.7)' }
    }
  },
  // si tolgono strati: restano pad e una nota rada
  minimalista: {
    rimuovi: ["hat", "arp", "basso"],
    aggiungi: {
      nota: { livello: 0.26, orbita: 2, codice: 'note("' + arpeggio(". . . . . . . . 2 . . . . . . .") + '").s("sine").decay(1.6).sustain(0).delay(.5).delaytime(.5).delayfeedback(.55).room(.9).size(.95)' }
    }
  },
  // arpeggio veloce a sedicesimi stile sequencer, timbro digitale
  smanettone: {
    rimuovi: ["arp"],
    aggiungi: {
      seq: { livello: 0.17, orbita: 2, codice: 'note("' + arpeggio("0 2 1 3 2 1 3 2  0 2 1 3 2 1 3 2  0 2 1 3 2 1 3 2  0 2 1 3 2 1 3 2") + '").s("square").lpf(2200).decay(.09).sustain(0).delay(.25).delaytime(.1667).delayfeedback(.3).room(.3)' }
    }
  },
  // accenti a scatti, ritmo piu' presente (livelli bilanciati: il volume complessivo non sale)
  impulsivo: {
    rimuovi: ["hat", "arp"],
    aggiungi: {
      hat: { livello: 0.11, orbita: 1, codice: 's("white").struct("x ~ x x ~ x ~ x  x ~ x ~ x x ~ x").velocity("1 .3 .5 1 .3 .6 .3 .9  1 .3 .5 .3 .9 .6 .3 1").hpf(7000).decay(.05).sustain(0)' },
      polso: { livello: 0.2, orbita: 1, codice: 'note("d2").s("sine").struct("x ~ ~ x ~ ~ x ~").decay(.15).sustain(0).lpf(150)' },
      arp: { livello: 0.24, orbita: 2, codice: 'note("' + arpeggio("0 . 2 . . 3 . 1  2 . . 0 . 3 . .") + '").s("triangle").velocity("1 .5 .8 .4 .5 1 .4 .7  .9 .4 .5 1 .4 .8 .5 .4").lpf(2800).decay(.2).sustain(0).delay(.3).delaytime(.25).delayfeedback(.35).room(.4)' }
    }
  },
  // basso piu' pieno, pad piu' luminoso, un soffio d'applauso sintetico
  performer: {
    rimuovi: [],
    aggiungi: {
      bassoPieno: { livello: 0.14, orbita: 1, codice: 'note("' + suBasso() + '").s("triangle").attack(.4).release(1.6).legato(1.02).lpf(420)' },
      padLuce: { livello: 0.07, orbita: 1, codice: 'note("' + suAccordi("padAlto") + '").s("triangle").lpf(sine.range(1200,2600).slow(8)).attack(2).release(3).legato(1.05).room(.7).size(.9)' },
      applauso: { livello: 0.05, orbita: 3, codice: 's("white").struct("x*16").bpf(2600).bpq(.6).decay(.03).sustain(0).degradeBy(.65).room(.6)' }
    }
  },
  // piu' strati leggeri in poliritmia: 4 quarti contro 3 terzine di quarto per ciclo
  multitasking: {
    rimuovi: ["arp"],
    aggiungi: {
      quarti: { livello: 0.16, orbita: 2, codice: 'note("' + arpeggio("0 2 1 3 2 1 3 2") + '").s("triangle").lpf(2200).decay(.3).sustain(0).delay(.4).delaytime(.5).delayfeedback(.45).room(.6)' },
      terzine: { livello: 0.12, orbita: 3, codice: 'note("' + arpeggio("5 7 6 7 5 6") + '").s("sine").fm(1.2).decay(.4).sustain(0).delay(.35).delaytime(.667).delayfeedback(.4).room(.7)' },
      tic: { livello: 0.07, orbita: 1, codice: 's("white").struct("x*12").hpf(9000).decay(.03).sustain(0).degradeBy(.5)' }
    }
  }
};
