// Sinapsi della prima pagina guidate dal sensore di distanza (HC-SR04). Script globale: legge Arduino.distanza e muove i valori del cervello 3D.
// Nessuno davanti (nessuna eco, o piu' lontano di "lontano") = sinapsi spente. Piu' l'utente si avvicina camminando, piu' i valori salgono
// da 0 fino ai massimi di ARDUINO_CONFIG.sinapsi (velocita, quantita, scia, scarica). Ogni valore oscilla a caso (piu' o meno secondo
// "casualita" del pannello di calibrazione), ma sempre sotto il suo massimo. Senza dati di distanza dalla scheda (o fuori dalla prima pagina)
// il cervello torna ai valori normali di dati/cervello3d.js: il sito si prova anche senza sensore.
(function () {
  "use strict";
  var CHIAVI = ["velocita", "quantita", "scia", "scarica"];
  var cfg = typeof ARDUINO_CONFIG !== "undefined" && ARDUINO_CONFIG.sinapsi ? ARDUINO_CONFIG.sinapsi : {};
  var MAX = { velocita: cfg.velocita !== undefined ? cfg.velocita : 0.80, quantita: cfg.quantita !== undefined ? cfg.quantita : 0.21,
              scia: cfg.scia !== undefined ? cfg.scia : 0.24, scarica: cfg.scarica !== undefined ? cfg.scarica : 3.2 };
  var S = window.Sinapsi = { massimi: MAX, attive: false, prossimita: 0, valori: { velocita: 0, quantita: 0, scia: 0, scarica: 0 } };
  var caso = {};
  CHIAVI.forEach(function (k) { caso[k] = { v: Math.random(), t: Math.random(), cambio: 0 }; });

  // Calcolo puro (si prova anche senza browser): da prossimita corrente (0..1), casualita e fattori casuali 0..1 ai quattro valori
  S.calcola = function (prossimita, casualita, fattori) {
    var out = {};
    CHIAVI.forEach(function (k) {
      var f = 1 - casualita + casualita * (fattori ? fattori[k] : 1);
      out[k] = MAX[k] * prossimita * f;
    });
    return out;
  };

  var ultimo = typeof performance !== "undefined" ? performance.now() : 0;
  function passo(ora) {
    var dt = Math.min(0.25, Math.max(0, (ora - ultimo) / 1000)); ultimo = ora;
    var A = window.Arduino, C = window.Cervello3D;
    var d = A && A.distanza ? A.distanza.leggi(Date.now()) : null;
    var cas = A && A.taratura ? Math.min(1, Math.max(0, A.taratura.casualita)) : 0.5;
    // la prossimita segue il valore letto con una rampa morbida: sale in ~0,5 s, scende in ~1,2 s (le sinapsi si spengono piano)
    var bersaglio = d && d.dati ? d.prossimita : 0;
    var tau = bersaglio > S.prossimita ? 0.5 : 1.2;
    S.prossimita += (bersaglio - S.prossimita) * (1 - Math.exp(-dt / tau));
    if (S.prossimita < 0.002 && bersaglio === 0) S.prossimita = 0;
    var fattori = {};
    CHIAVI.forEach(function (k) {
      var c = caso[k];
      if (ora >= c.cambio) { c.t = Math.random(); c.cambio = ora + 400 + Math.random() * 1100; }
      c.v += (c.t - c.v) * (1 - Math.exp(-dt / 0.45));
      fattori[k] = c.v;
    });
    S.valori = S.calcola(S.prossimita, cas, fattori);
    var inPrimaPagina = !!document.querySelector(".schermata.idle");
    S.attive = !!(d && d.dati && inPrimaPagina && C && C.stato === "pronto" && C.impostaImpulsi);
    if (S.attive) C.impostaImpulsi(S.valori, S.prossimita);
    else if (C && C.ripristinaImpulsi) C.ripristinaImpulsi();
    requestAnimationFrame(passo);
  }
  if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(passo);
})();
