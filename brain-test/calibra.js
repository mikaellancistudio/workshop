// Pannello di calibrazione del sensore di distanza. Si apre col tasto K o col pulsante CALIBRA DISTANZA della prima pagina.
// Mostra la lettura in tempo reale, la prossimita' (0-100%) e i quattro valori delle sinapsi; permette di scegliere "vicino" e "lontano"
// (anche mettendosi alla distanza giusta e premendo USA LETTURA), la fluidita', il tempo senza eco e la casualita'.
// I valori restano salvati nel browser (Arduino.salvaTaratura). Script globale: usa Arduino (arduino.js) e Sinapsi (sinapsi.js).
(function () {
  "use strict";
  var A = window.Arduino;
  if (!A || typeof document === "undefined") return;
  var T = A.taratura;
  var pannello = null, riferimenti = {}, timer = null;
  var MAX_CM = 400; // portata utile dell'HC-SR04

  function el(tag, classe, testo) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (testo !== undefined) e.textContent = testo;
    return e;
  }
  function salva() { A.salvaTaratura(); aggiorna(); }

  // Riga con cursore: etichetta, cursore, valore; "formato" scrive il valore, "dopo" aggiunge un pulsante (USA LETTURA)
  function riga(chiave, etichetta, min, max, passo, formato, extra) {
    var r = el("div", "cal-riga");
    r.appendChild(el("span", "cal-et", etichetta));
    var inp = document.createElement("input");
    inp.type = "range"; inp.min = min; inp.max = max; inp.step = passo; inp.value = T[chiave];
    var val = el("span", "cal-val", formato(T[chiave]));
    inp.addEventListener("input", function () {
      var n = Number(inp.value);
      if (chiave === "vicino") n = Math.min(n, T.lontano - 10);
      if (chiave === "lontano") n = Math.max(n, T.vicino + 10);
      T[chiave] = n; inp.value = n; val.textContent = formato(n); salva();
    });
    r.appendChild(inp); r.appendChild(val);
    if (extra) r.appendChild(extra);
    riferimenti[chiave] = { inp: inp, val: val, formato: formato };
    return r;
  }
  function pulsante(testo, fn) {
    var b = el("button", "cal-btn", testo);
    b.type = "button";
    b.addEventListener("click", function (e) { e.stopPropagation(); fn(); });
    return b;
  }
  function usaLettura(chiave) {
    var d = A.distanza.leggi(Date.now());
    if (!d.eco || d.cm == null) { riferimenti.stato.textContent = "nessuna eco: avvicinati al sensore"; return; }
    var n = Math.round(d.cm);
    if (chiave === "vicino") n = Math.max(2, Math.min(n, T.lontano - 10));
    else n = Math.min(MAX_CM, Math.max(n, T.vicino + 10));
    T[chiave] = n; riferimenti[chiave].inp.value = n; riferimenti[chiave].val.textContent = riferimenti[chiave].formato(n); salva();
  }

  function crea() {
    pannello = el("div", "cal-pannello");
    pannello.hidden = true;
    ["click", "pointerdown", "pointerup", "wheel", "keydown", "keyup"].forEach(function (n) {
      pannello.addEventListener(n, function (e) { e.stopPropagation(); }); // niente avvio del test, niente scorciatoie mentre si regola
    });
    var testa = el("div", "cal-testa");
    testa.appendChild(el("b", null, "CALIBRAZIONE DISTANZA"));
    testa.appendChild(pulsante("CHIUDI ×", function () { Calibra.chiudi(); }));
    pannello.appendChild(testa);

    // lettura
    var lettura = el("div", "cal-lettura");
    riferimenti.cm = el("div", "cal-cm", "— cm");
    riferimenti.stato = el("div", "cal-stato", "");
    lettura.appendChild(riferimenti.cm); lettura.appendChild(riferimenti.stato);
    pannello.appendChild(lettura);

    // barra: 0..400 cm con i segni di vicino e lontano e la lettura attuale
    var barra = el("div", "cal-barra");
    riferimenti.zona = el("i", "cal-zona");
    riferimenti.segnoV = el("i", "cal-segno");
    riferimenti.segnoL = el("i", "cal-segno");
    riferimenti.punto = el("i", "cal-punto");
    [riferimenti.zona, riferimenti.segnoV, riferimenti.segnoL, riferimenti.punto].forEach(function (x) { barra.appendChild(x); });
    pannello.appendChild(barra);
    var scala = el("div", "cal-scala");
    ["0", "100", "200", "300", "400 cm"].forEach(function (t) { scala.appendChild(el("span", null, t)); });
    pannello.appendChild(scala);

    riferimenti.pross = el("div", "cal-pross", "");
    riferimenti.sinapsi = el("div", "cal-sinapsi", "");
    pannello.appendChild(riferimenti.pross); pannello.appendChild(riferimenti.sinapsi);

    pannello.appendChild(el("div", "cal-titolo", "Dove iniziano e finiscono le sinapsi"));
    var cm = function (v) { return Math.round(v) + " cm"; };
    pannello.appendChild(riga("vicino", "Vicino (100%)", 2, 300, 1, cm, pulsante("USA LETTURA", function () { usaLettura("vicino"); })));
    pannello.appendChild(riga("lontano", "Lontano (0%)", 20, MAX_CM, 1, cm, pulsante("USA LETTURA", function () { usaLettura("lontano"); })));
    pannello.appendChild(el("div", "cal-nota", "Mettiti alla distanza giusta e premi USA LETTURA, oppure sposta i cursori."));

    pannello.appendChild(el("div", "cal-titolo", "Come reagiscono"));
    pannello.appendChild(riga("liscia", "Prontezza", 0.05, 1, 0.01, function (v) { return Number(v).toFixed(2); }));
    pannello.appendChild(el("div", "cal-nota", "Basso = lettura molto fluida ma lenta; alto = pronta ma tremolante."));
    pannello.appendChild(riga("tenutaEcoMs", "Senza eco dopo", 300, 10000, 100, function (v) { return (v / 1000).toFixed(1) + " s"; }));
    pannello.appendChild(riga("casualita", "Casualita'", 0, 1, 0.05, function (v) { return Math.round(v * 100) + "%"; }));

    var r1 = el("div", "cal-riga");
    r1.appendChild(el("span", "cal-et", "Nessuna eco ="));
    var sel = document.createElement("select");
    [["assenza", "nessuno davanti (sinapsi spente)"], ["presenza", "qualcuno davanti (sinapsi a meta')"]].forEach(function (o) {
      var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
    });
    sel.value = T.nessunaEco;
    sel.addEventListener("change", function () { T.nessunaEco = sel.value; salva(); });
    r1.appendChild(sel); riferimenti.nessunaEco = sel;
    pannello.appendChild(r1);

    var r2 = el("label", "cal-riga cal-spunta");
    var chk = document.createElement("input"); chk.type = "checkbox"; chk.checked = T.attiva !== false;
    chk.addEventListener("change", function () { T.attiva = chk.checked; salva(); });
    r2.appendChild(chk); r2.appendChild(el("span", null, "Usa il sensore per le sinapsi della prima pagina"));
    pannello.appendChild(r2); riferimenti.attiva = chk;

    // simulazione (solo con la simulazione attiva, tasto S o ?sim=1): distanza finta per provare senza sensore
    riferimenti.sim = el("div", "cal-sim");
    riferimenti.sim.appendChild(el("div", "cal-titolo", "Prova senza sensore (simulazione)"));
    var rs = el("div", "cal-riga");
    rs.appendChild(el("span", "cal-et", "Distanza finta"));
    var si = document.createElement("input"); si.type = "range"; si.min = 0; si.max = MAX_CM; si.step = 1; si.value = 300;
    var sv = el("span", "cal-val", "—");
    si.addEventListener("input", function () { A.sim.impostaDistanza(Number(si.value)); aggiorna(); });
    rs.appendChild(si); rs.appendChild(sv);
    riferimenti.sim.appendChild(rs);
    var bs = el("div", "cal-riga");
    bs.appendChild(pulsante("NESSUNA ECO", function () { A.sim.impostaDistanza(-1); aggiorna(); }));
    bs.appendChild(pulsante("SENZA SENSORE", function () { A.sim.impostaDistanza(null); aggiorna(); }));
    riferimenti.sim.appendChild(bs);
    riferimenti.simCursore = si; riferimenti.simValore = sv;
    pannello.appendChild(riferimenti.sim);

    var piede = el("div", "cal-piede");
    piede.appendChild(pulsante("RIPRISTINA VALORI", function () {
      A.ripristinaTaratura();
      ["vicino", "lontano", "liscia", "tenutaEcoMs", "casualita"].forEach(function (k) { riferimenti[k].inp.value = T[k]; riferimenti[k].val.textContent = riferimenti[k].formato(T[k]); });
      riferimenti.nessunaEco.value = T.nessunaEco; riferimenti.attiva.checked = T.attiva !== false; aggiorna();
    }));
    pannello.appendChild(piede);
    document.body.appendChild(pannello);
  }

  function pc(v) { return Math.round(v * 100) + "%"; }
  function aggiorna() {
    if (!pannello || pannello.hidden) return;
    var d = A.distanza.leggi(Date.now()), S = window.Sinapsi;
    var scheda = A.stato.tipo === "collegata" || A.stato.tipo === "simulazione";
    riferimenti.cm.textContent = d.eco && d.cm != null ? d.cm.toFixed(1) + " cm" : "— cm";
    riferimenti.stato.textContent = !d.ricevuti ? (scheda ? "la scheda non manda la distanza (firmware vecchio?)" : "scheda non collegata: premi C o usa la simulazione (S)")
      : d.eco ? "ECO ricevuta (grezzo " + (d.grezzo >= 0 ? d.grezzo.toFixed(1) : "-1") + ")" : "NESSUNA ECO";
    riferimenti.stato.dataset.ok = d.eco ? "1" : "0";
    var xv = Math.min(100, T.vicino / MAX_CM * 100), xl = Math.min(100, T.lontano / MAX_CM * 100);
    riferimenti.segnoV.style.left = xv + "%"; riferimenti.segnoL.style.left = xl + "%";
    riferimenti.zona.style.left = xv + "%"; riferimenti.zona.style.width = Math.max(0, xl - xv) + "%";
    riferimenti.punto.style.display = d.eco && d.cm != null ? "block" : "none";
    if (d.eco && d.cm != null) riferimenti.punto.style.left = Math.min(100, d.cm / MAX_CM * 100) + "%";
    riferimenti.pross.textContent = "Prossimita' " + pc(d.prossimita) + (S ? "  ·  attuale " + pc(S.prossimita) : "") + (S && S.attive ? "  ·  guida le sinapsi" : "  ·  (le sinapsi guidate solo nella prima pagina)");
    if (S) riferimenti.sinapsi.textContent = "velocita " + S.valori.velocita.toFixed(2) + " (max " + S.massimi.velocita + ")   quantita " + S.valori.quantita.toFixed(2) + " (" + S.massimi.quantita + ")\nscia " + S.valori.scia.toFixed(2) + " (" + S.massimi.scia + ")   scarica " + S.valori.scarica.toFixed(1) + " (" + S.massimi.scarica + ")";
    var simAttiva = !!(A.sim && A.sim.attivo);
    riferimenti.sim.hidden = !simAttiva;
    if (simAttiva) {
      riferimenti.simValore.textContent = A.sim.dist == null ? "spento" : A.sim.dist < 0 ? "no eco" : A.sim.dist + " cm";
      if (A.sim.dist != null && A.sim.dist >= 0) riferimenti.simCursore.value = A.sim.dist;
    }
  }

  var Calibra = window.Calibra = {
    apri: function () {
      if (!pannello) crea();
      pannello.hidden = false;
      aggiorna();
      if (!timer) timer = setInterval(aggiorna, 100);
    },
    chiudi: function () {
      if (pannello) pannello.hidden = true;
      clearInterval(timer); timer = null;
    },
    alterna: function () { if (pannello && !pannello.hidden) Calibra.chiudi(); else Calibra.apri(); },
    aperto: function () { return !!pannello && !pannello.hidden; }
  };
})();
