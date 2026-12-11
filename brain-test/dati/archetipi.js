// Dati dei 10 archetipi (script globale, caricato prima di app.js).
// La chiave è il nome dell'archetipo come nella MATRICE/CSV (non cambiarla: la matrice usa i nomi vecchi).
// `nome`: nome mostrato a schermo (può essere diverso dalla chiave); `descrizione`: testo sotto il nome.
// `colore`: sfondo della zona alta della carta finale (dove sta il cervello). Cambialo qui, nient'altro da toccare.
// Cervello 3D nella carta: i colori si ricavano da `colore` con paletteArchetipo (in fondo al file). Per sceglierli a mano
// aggiungi all'archetipo il campo opzionale `palette3d: { a: "#RRGGBB", b: "#RRGGBB", accento: "#RRGGBB", sfondo: "#RRGGBB" }`
// (puoi indicare anche solo alcuni dei quattro: gli altri restano automatici).
// Campi futuri: più avanti arriveranno forme/modelli 3D diversi per archetipo, per esempio
//   modello3d: "modelli/precisino.fbx",    // file del modello 3D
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
    // cervello 3D ciano-blu con arancio: si distingue da Secchione (verde) e Smanettone (verde acqua)
    palette3d: { a: "#00a8d8", b: "#3a6cf0", accento: "#ffa94d", sfondo: "#071a26" },
    descrizione: "Il tuo cervello sembra avere più processori di un computer. Hai sempre mille cose da fare ma guai a fermarti."
  }
};
// Id del cervello 3D personale (cervello3d/archetipi/<id>.js) per ogni archetipo. La chiave è il nome della MATRICE (nomi vecchi),
// il valore è l'id nuovo usato dai moduli 3D. Senza voce (o con id sconosciuto) la carta mostra il cervello standard.
var ID3D = {
  Precisino: "precisino", Studioso: "secchione", Creativo: "creativo", Ribelle: "ribelle", Caotico: "caotico",
  Minimalista: "minimalista", Nerd: "smanettone", Impulsivo: "impulsivo", Presentatore: "performer", Multitasking: "multitasking"
};
function id3dArchetipo(chiave) { return ID3D[chiave] || null; }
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

// ---- Palette del cervello 3D ----
// Ricava dal `colore` dell'archetipo i colori della scena 3D (fondo scuro + fili e bagliori colorati):
//   a       = tinta del colore, molto satura e luminosa (filamenti principali; luminosità ~0.34 per tutti)
//   b       = tinta vicina, tonalità spostata di 40 gradi (verso il rosso per i colori caldi, verso il blu per gli altri)
//   accento = tinta più chiara, spostata dalla parte opposta di b (macchie e neuroni luminosi)
//   sfondo  = la stessa tonalità ma molto scura (il fondo della zona alta della carta)
// Colori quasi grigi (come Minimalista) restano argento/bianco su fondo grigio scuro.
// Se l'archetipo ha `palette3d`, i suoi campi sostituiscono quelli automatici. Non lancia mai errori.
function hslDaHex(hex) {
  var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h: h, s: s, l: l };
}
function hexDaHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return "#" + [r, g, b].map(function (v) { return ("0" + Math.round((v + m) * 255).toString(16)).slice(-2); }).join("");
}
// Colore con tonalità e saturazione date e luminosità percepita (0-1) quasi fissa: i gialli e i verdi, che sono già molto
// chiari, vengono scuriti un po' così, sommando tanti fili luminosi, la scena non diventa una macchia bianca.
function luminanza(hex) {
  var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function coloreConLuminanza(h, s, lum) {
  var lo = 0.2, hi = 0.8, hex = hexDaHsl(h, s, 0.5);
  for (var i = 0; i < 14; i++) {
    var l = (lo + hi) / 2;
    hex = hexDaHsl(h, s, l);
    if (luminanza(hex) < lum) lo = l; else hi = l;
  }
  return hex;
}
function paletteArchetipo(chiave) {
  var a = ARCHETIPI[chiave] || {};
  var hsl = hslDaHex(/^#[0-9a-fA-F]{6}$/.test(a.colore || "") ? a.colore : COLORE_RISERVA);
  var p;
  if (hsl.s < 0.12) {
    p = { a: hexDaHsl(225, 0.1, 0.88), b: hexDaHsl(225, 0.1, 0.62), accento: "#ffffff", sfondo: "#101118" };
  } else {
    var verso = hsl.h < 100 ? -1 : 1;
    p = {
      a: coloreConLuminanza(hsl.h, 1, 0.34),
      b: coloreConLuminanza(hsl.h + 40 * verso, 0.95, 0.28),
      accento: coloreConLuminanza(hsl.h - 25 * verso, 1, 0.5),
      sfondo: hexDaHsl(hsl.h, 0.6, 0.11)
    };
  }
  var o = a.palette3d || {};
  ["a", "b", "accento", "sfondo"].forEach(function (k) { if (/^#[0-9a-fA-F]{6}$/.test(o[k] || "")) p[k] = o[k]; });
  return p;
}

// Pagina finale a tutto schermo: un solo colore vivo per titolo, microtesti, numero e anelli (monocromo neon, come i poster del riferimento).
// Stessa tonalità dei filamenti (per Multitasking quella di palette3d.a), saturazione piena; i grigi (Minimalista) restano argento chiaro.
function accentoArchetipo(chiave) {
  var a = ARCHETIPI[chiave] || {};
  var base = /^#[0-9a-fA-F]{6}$/.test((a.palette3d || {}).a || "") ? a.palette3d.a : (/^#[0-9a-fA-F]{6}$/.test(a.colore || "") ? a.colore : COLORE_RISERVA);
  var hsl = hslDaHex(base);
  if (hsl.s < 0.12) return "#e6e9f5";
  return hexDaHsl(hsl.h, 1, 0.62);
}
// Posizione dell'archetipo nell'elenco (1..10, ordine di ARCHETIPI) e numero romano; 0 se sconosciuto.
function indiceArchetipo(chiave) { return Object.keys(ARCHETIPI).indexOf(chiave) + 1; }
function numeroRomano(n) {
  var t = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]], r = "";
  t.forEach(function (c) { while (n >= c[0]) { r += c[1]; n -= c[0]; } });
  return r;
}
