// Collegamento con la scheda Arduino (Web Serial, solo Chrome/Edge) e simulatore. Script globale, nessun modulo, nessuna libreria.
// Per ora si usa SOLO la rotella (encoder): scatti e clic. Il sensore di distanza non è usato: la chiave "dist" viene ignorata.
// Adattato da Playbook (serial.js, sensors/encoder.js) senza importare nulla.
//
// Protocollo (115200 baud, una riga ogni ~30 ms):   enc:12,btn:0,clk:3
//   enc = scatti con segno (cresce girando in un verso, cala nell'altro), clk = numero di clic (cresce a ogni pressione), btn = 1 mentre è premuto.
//
// Uso da app.js:  Arduino.on("scatto", function (e) { e.passo, e.velocita })   // passo: +n / -n scatti, velocita: scatti al secondo
//                 Arduino.on("clic", function () {})
//                 Arduino.on("stato", function (e) { e.tipo, e.testo })       // tipo: nonsupportato | scollegata | collegata | simulazione
//                 Arduino.on("dati", function (e) {})                         // ogni riga letta (per il pannello D)
// Per le prove: Arduino.riga("enc:5,btn:0,clk:1") fa entrare una riga finta come se arrivasse dalla scheda.
(function (radice) {
  "use strict";

  var PREDEFINITI = { baud: 115200, invertiEncoder: false, saltoMassimo: 50 };

  function unisci(cfg) {
    var c = {};
    for (var k in PREDEFINITI) c[k] = PREDEFINITI[k];
    if (cfg) for (var h in cfg) c[h] = cfg[h];
    return c;
  }

  // "enc:12,btn:0,clk:3,dist:34.2" -> { enc:12, btn:0, clk:3, dist:34.2 }. Le parti non valide (anche righe di commento "# ...") si saltano.
  function leggiRiga(riga) {
    var out = {};
    var parti = String(riga).split(",");
    for (var i = 0; i < parti.length; i++) {
      var p = parti[i], j = p.indexOf(":");
      if (j < 0) continue;
      var chiave = p.slice(0, j).trim();
      var n = parseFloat(p.slice(j + 1));
      if (chiave && isFinite(n)) out[chiave] = n;
    }
    return out;
  }

  // Interprete puro (nessun browser, nessun tempo reale: "ora" in ms si passa da fuori, così si prova anche in Node).
  // ingresso(valori, ora) restituisce l'elenco degli eventi: { tipo: "scatto", passo, velocita } | { tipo: "clic" } | { tipo: "riavvio" }.
  function creaInterprete(cfg) {
    var C = unisci(cfg);
    var prec = null;      // lettura precedente { enc, clk }
    var tempi = [];       // istanti degli ultimi scatti, per la velocità
    var s = { enc: null, clk: null, btn: 0, scatti: 0, clic: 0, velocita: 0 };
    return {
      stato: s,
      ingresso: function (v, ora) {
        var ev = [];
        if (!("enc" in v)) return ev; // righe senza enc (o solo dist) si ignorano
        var clk = "clk" in v ? v.clk : 0;
        s.btn = v.btn ? 1 : 0; // il pulsante è solo un'informazione: il clic si riconosce da clk
        var p = prec;
        prec = { enc: v.enc, clk: clk };
        s.enc = v.enc; s.clk = clk;
        // prima lettura, scheda riavviata (clk scende) o salto enorme: si riparte da qui, senza scatti finti
        if (!p) return ev;
        if (clk < p.clk || Math.abs(v.enc - p.enc) > C.saltoMassimo) { ev.push({ tipo: "riavvio" }); return ev; }
        var d = v.enc - p.enc;
        if (d !== 0) {
          var passo = C.invertiEncoder ? -d : d;
          for (var i = 0; i < Math.abs(d); i++) tempi.push(ora);
          while (tempi.length && ora - tempi[0] > 1000) tempi.shift();
          s.velocita = tempi.length; // scatti nell'ultimo secondo
          s.scatti += Math.abs(d);
          ev.push({ tipo: "scatto", passo: passo, velocita: s.velocita });
        }
        if (clk > p.clk) { s.clic += clk - p.clk; ev.push({ tipo: "clic" }); }
        return ev;
      },
      azzera: function () { prec = null; tempi = []; }
    };
  }

  // ---- Eventi semplici verso app.js ----
  var ascoltatori = {};
  function on(nome, fn) { (ascoltatori[nome] = ascoltatori[nome] || []).push(fn); }
  function emetti(nome, dati) {
    var l = ascoltatori[nome] || [];
    for (var i = 0; i < l.length; i++) { try { l[i](dati); } catch (e) { console.warn("arduino.js:", e); } }
  }

  var cfgGlobale = unisci(typeof ARDUINO_CONFIG !== "undefined" ? ARDUINO_CONFIG : null);
  var interprete = creaInterprete(cfgGlobale);
  var A = { config: cfgGlobale, creaInterprete: creaInterprete, leggiRiga: leggiRiga, on: on, interprete: interprete, stato: { tipo: "scollegata", testo: "" }, ultimaRiga: "" };

  function cambiaStato(tipo, testo) {
    A.stato = { tipo: tipo, testo: testo || "" };
    emetti("stato", A.stato);
  }

  // Ingresso di una riga (da Web Serial, dal simulatore o dalle prove). Tutto passa da qui.
  A.riga = function (testo) {
    var v = leggiRiga(testo);
    A.ultimaRiga = testo;
    var ev = interprete.ingresso(v, Date.now());
    emetti("dati", { valori: v, riga: testo, interprete: interprete.stato });
    for (var i = 0; i < ev.length; i++) emetti(ev[i].tipo, ev[i]);
  };

  // ---- Web Serial (Chrome / Edge) ----
  var serial = typeof navigator !== "undefined" && navigator.serial ? navigator.serial : null;
  A.supportato = !!serial;
  var porta = null, lettore = null, voluto = false, ritenta = null;

  function messaggioNonSupportato() { return "Apri in Chrome o Edge"; }

  async function apri(p) {
    await p.open({ baudRate: cfgGlobale.baud });
    porta = p; voluto = false;
    interprete.azzera();
    cambiaStato("collegata", "scheda collegata");
    leggi(p);
  }

  async function leggi(p) {
    var decoder = new TextDecoderStream();
    var pipe = p.readable.pipeTo(decoder.writable).catch(function () {});
    lettore = decoder.readable.getReader();
    var buf = "";
    try {
      while (true) {
        var r = await lettore.read();
        if (r.done) break;
        buf += r.value;
        var i;
        while ((i = buf.indexOf("\n")) >= 0) {
          var riga = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (riga) A.riga(riga);
        }
        if (buf.length > 4096) buf = "";
      }
    } catch (e) { /* porta chiusa o errore di lettura */ }
    try { lettore.releaseLock(); } catch (e) {}
    try { await pipe; } catch (e) {}
    if (porta === p && !voluto) persa("scheda scollegata, riprovo...");
  }

  // La scheda è sparita (cavo tolto): messaggio e tentativo di riconnessione ogni 2 secondi
  function persa(testo) {
    porta = null; lettore = null;
    if (A.sim && A.sim.attivo) return;
    cambiaStato("scollegata", testo || "scheda scollegata");
    riprova();
  }
  function riprova() {
    if (ritenta || !serial) return;
    ritenta = setInterval(async function () {
      if (porta || (A.sim && A.sim.attivo)) { clearInterval(ritenta); ritenta = null; return; }
      try {
        var l = await serial.getPorts();
        if (l.length) { clearInterval(ritenta); ritenta = null; await apri(l[0]); }
      } catch (e) { /* la porta è ancora occupata o assente: si riprova */ }
    }, 2000);
  }

  // Si chiama da un clic o da un tasto dell'utente (Web Serial lo richiede la prima volta)
  A.collega = async function () {
    if (!serial) { cambiaStato("nonsupportato", messaggioNonSupportato()); return false; }
    if (A.sim && A.sim.attivo) A.fermaSimulazione();
    try {
      var p = await serial.requestPort();
      await apri(p);
      return true;
    } catch (e) {
      // finestra chiusa dall'utente o porta occupata (Monitor seriale aperto?)
      if (e && e.name === "NotFoundError") cambiaStato("scollegata", "nessuna porta scelta");
      else cambiaStato("scollegata", "porta non disponibile: chiudi il Monitor seriale");
      return false;
    }
  };

  A.scollega = async function () {
    voluto = true;
    try { if (lettore) await lettore.cancel(); } catch (e) {}
    try { if (porta) await porta.close(); } catch (e) {}
    porta = null; lettore = null;
    cambiaStato("scollegata", "scheda scollegata");
  };

  // Dopo un ricaricamento: se la scheda è già stata autorizzata ci si ricollega da soli (senza finestra)
  A.riconnettiAuto = async function () {
    if (!serial) return;
    try {
      var l = await serial.getPorts();
      if (l.length) await apri(l[0]);
    } catch (e) { /* porta occupata: resta il pulsante CONNETTI SCHEDA */ }
  };

  if (serial) {
    serial.addEventListener("disconnect", function (e) { if (e.target === porta) persa("scheda scollegata, riprovo..."); });
    serial.addEventListener("connect", function () { if (!porta) riprova(); });
  }

  // ---- Simulatore: stesse righe della scheda vera, per provare senza hardware ----
  // Tasti mentre è attivo:  ,  = scatto indietro   .  = scatto avanti   X = clic
  var sim = { attivo: false, enc: 0, clk: 0, btn: 0, timer: null };
  A.sim = sim;
  sim.scatta = function (n) { sim.enc += n; };
  sim.clic = function () { sim.clk += 1; sim.btn = 1; setTimeout(function () { sim.btn = 0; }, 120); };
  A.avviaSimulazione = function () {
    if (sim.attivo) return;
    if (porta) A.scollega();
    sim.attivo = true;
    interprete.azzera();
    cambiaStato("simulazione", "simulazione");
    sim.timer = setInterval(function () { A.riga("enc:" + sim.enc + ",btn:" + sim.btn + ",clk:" + sim.clk); }, 33);
  };
  A.fermaSimulazione = function () {
    if (!sim.attivo) return;
    clearInterval(sim.timer); sim.timer = null; sim.attivo = false;
    cambiaStato("scollegata", "scheda scollegata");
  };

  // ---- Tasti di servizio: C = connetti, S = simulazione, D = pannello dei valori; in simulazione , . X = scatto/clic ----
  var pannello = null, corpoPannello = null;
  function creaPannello() {
    pannello = document.createElement("div");
    pannello.className = "ard-pannello";
    pannello.setAttribute("aria-hidden", "true");
    pannello.hidden = true;
    pannello.addEventListener("click", function (e) { e.stopPropagation(); }); // il clic sul pannello non avvia il test
    corpoPannello = document.createElement("pre");
    pannello.appendChild(corpoPannello);
    document.body.appendChild(pannello);
  }
  function aggiornaPannello(d) {
    if (!pannello || pannello.hidden) return;
    var s = d.interprete;
    corpoPannello.textContent =
      "SCHEDA   " + A.stato.tipo + (A.stato.testo ? " (" + A.stato.testo + ")" : "") + "\n" +
      "enc      " + (s.enc == null ? "-" : s.enc) + "\n" +
      "clk      " + (s.clk == null ? "-" : s.clk) + "\n" +
      "btn      " + s.btn + "\n" +
      "scatti   " + s.scatti + "  (" + s.velocita + "/s)\n" +
      "clic     " + s.clic + "\n" +
      "riga     " + d.riga;
  }
  A.pannello = function (mostra) {
    if (!pannello) creaPannello();
    pannello.hidden = mostra === undefined ? !pannello.hidden : !mostra;
    pannello.setAttribute("aria-hidden", pannello.hidden ? "true" : "false");
    if (!pannello.hidden) aggiornaPannello({ interprete: interprete.stato, riga: A.ultimaRiga });
  };
  on("dati", aggiornaPannello);
  on("stato", function () { if (pannello && !pannello.hidden) aggiornaPannello({ interprete: interprete.stato, riga: A.ultimaRiga }); });

  if (typeof document !== "undefined") {
    document.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "c") A.collega();
      else if (k === "s") { if (sim.attivo) A.fermaSimulazione(); else A.avviaSimulazione(); }
      else if (k === "d") A.pannello();
      else if (sim.attivo && k === ",") sim.scatta(-1);
      else if (sim.attivo && k === ".") sim.scatta(1);
      else if (sim.attivo && k === "x") sim.clic();
    });

    // Controlli nell'idle: pulsante CONNETTI SCHEDA, indicatore SCHEDA ● e messaggio. "contenitore" = la schermata idle.
    A.montaControlli = function (contenitore) {
      var box = document.createElement("div");
      box.className = "ard-controlli";
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "ard-connetti"; btn.textContent = "CONNETTI SCHEDA";
      btn.addEventListener("click", function (e) { e.stopPropagation(); A.collega(); }); // il clic non deve avviare il test
      box.addEventListener("click", function (e) { e.stopPropagation(); }); // nemmeno il clic su indicatore e messaggio
      var ind = document.createElement("div"); ind.className = "ard-indicatore";
      var msg = document.createElement("div"); msg.className = "ard-messaggio";
      box.appendChild(btn); box.appendChild(ind); box.appendChild(msg);
      contenitore.appendChild(box);
      function mostra() {
        var t = A.stato.tipo;
        var collegata = t === "collegata" || t === "simulazione";
        box.dataset.stato = t;
        btn.hidden = collegata || t === "nonsupportato";
        ind.textContent = "SCHEDA ● " + (t === "collegata" ? "collegata" : t === "simulazione" ? "in simulazione" : "scollegata");
        ind.hidden = t === "nonsupportato";
        msg.textContent = t === "nonsupportato" ? messaggioNonSupportato() : (t === "scollegata" && A.stato.testo !== "scheda scollegata" ? A.stato.testo : "");
        msg.hidden = !msg.textContent;
      }
      function ascolta() { if (!box.isConnected) return; mostra(); }
      on("stato", ascolta);
      mostra();
      return box;
    };
  }

  if (!A.supportato) A.stato = { tipo: "nonsupportato", testo: messaggioNonSupportato() };

  // Avvio: simulazione da ?sim=1 o da ARDUINO_CONFIG.simulazione, altrimenti si prova a ricollegarsi alla scheda già autorizzata
  if (typeof location !== "undefined") {
    var sp = new URLSearchParams(location.search);
    if (sp.get("sim") === "1" || cfgGlobale.simulazione) setTimeout(function () { A.avviaSimulazione(); }, 0);
    else A.riconnettiAuto();
  }

  radice.Arduino = A;
})(typeof window !== "undefined" ? window : globalThis);
