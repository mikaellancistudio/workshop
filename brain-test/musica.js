// Motore della musica di sottofondo (Strudel, solo sintetizzatori). Tutti i pattern e i parametri stanno in dati/musica.js.
// Espone window.Musica: base(), risultato(idArchetipo), gesto(), muto(), volume(), stato(), misura(ms), montaIndicatore(elemento).
// Chrome blocca l'audio prima del primo gesto: il motore ci riprova a ogni gesto e, finche' e' bloccato, mostra <TOCCA PER L'AUDIO>.
// Se Strudel non parte il sito continua senza audio (un solo avviso in console).
// Strudel (AGPL-3.0) e' una copia locale in vendor/strudel: nessuna richiesta di rete.

(function () {
  "use strict";
  var cfg = window.MUSICA;
  var params = new URLSearchParams(location.search);
  var base = LOOP_BASE, varia = VARIAZIONI;

  var S = {
    modo: "base", archetipo: null, transizione: false,
    audio: "non-caricato", // non-caricato | caricamento | bloccato | acceso | errore | disattivato
    muto: false, volume: cfg.volume, strati: [], livelli: {}, valutazioni: 0, errore: null
  };
  var ascoltatori = [];
  function cambiato() { ascoltatori.slice().forEach(function (f) { try { f(); } catch (e) {} }); }

  // Stato salvato (volume e muto): se manca o e' rotto si usano i valori di dati/musica.js
  try {
    var salvato = JSON.parse(localStorage.getItem(cfg.chiaveSalvataggio) || "null");
    if (salvato) {
      if (typeof salvato.volume === "number" && salvato.volume >= 0 && salvato.volume <= 1) S.volume = salvato.volume;
      if (typeof salvato.muto === "boolean") S.muto = salvato.muto;
    }
  } catch (e) {}
  function salva() { try { localStorage.setItem(cfg.chiaveSalvataggio, JSON.stringify({ volume: S.volume, muto: S.muto })); } catch (e) {} }

  var M = window.Musica = {
    base: function () { vaiA("base", null); },
    risultato: function (id) { vaiA(id && varia[id] ? "variazione" : "base", id && varia[id] ? id : null); },
    gesto: function () { tentaAvvio(); },
    muto: function (v) { S.muto = typeof v === "boolean" ? v : !S.muto; salva(); applicaVolume(false); cambiato(); return S.muto; },
    volume: function (v) { if (typeof v === "number") { S.volume = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); salva(); applicaVolume(false); cambiato(); } return S.volume; },
    stato: function () {
      return { modo: S.modo, archetipo: S.archetipo, transizione: S.transizione, audio: S.audio, contesto: ac ? ac.state : null, muto: S.muto, volume: S.volume,
        strati: S.strati.slice(), livelli: Object.assign({}, G), valutazioni: S.valutazioni, riavvii: S.riavvii, errore: S.errore };
    },
    sottoscrivi: function (f) { ascoltatori.push(f); },
    montaIndicatore: montaIndicatore,
    misura: misura,
    _interno: function () { return { ac: ac, repl: repl, strudel: strudel, master: master, G: G }; } // solo per le prove
  };

  if (params.get("muto") === "1") { S.audio = "disattivato"; return; }

  var ac = null, strudel = null, repl = null, analizzatore = null, master = null, limitatore = null;
  var pronto = false, partita = false, caricando = false, volevo = null;
  var G = {};            // livello attuale (0-1) di ogni strato: lo leggono i pattern a ogni nota
  var attivi = {};       // strati presenti nel pattern in questo momento (chiave -> definizione)
  var rampa = null, attesa = null, hookGain = null;

  // ---- Avvio ---------------------------------------------------------------------------------------------------------------
  function carica() {
    if (caricando || pronto) return Promise.resolve();
    caricando = true; S.audio = "caricamento";
    return import("./vendor/strudel/index.mjs").then(function (m) {
      strudel = m;
      ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" });
      // il nostro contesto (lo passa a Strudel, cosi' lo controlliamo noi: stato, analizzatore, volume). Non chiamare setAudioContext prima: Strudel chiuderebbe lo stesso contesto.
      return m.initStrudel({ audioContext: ac }).then(function (r) {
        repl = r;
        globalThis.__mg = function (nome) { return globalThis.signal(function () { return (G[nome] || 0); }); };
        pronto = true;
        ac.addEventListener("statechange", aggiornaStato);
        aggiornaStato();
        if (ac.state === "running") avvia(); else tentaAvvio();
      });
    }).catch(function (e) {
      S.audio = "errore"; S.errore = String((e && e.message) || e);
      console.warn("Musica non disponibile (il sito continua senza audio):", S.errore);
      aggiornaEtichetta(); cambiato();
    });
  }
  function aggiornaStato() {
    if (S.audio === "errore") return;
    S.audio = !ac ? "caricamento" : ac.state === "running" && partita ? "acceso" : ac.state === "running" ? "caricamento" : "bloccato";
    aggiornaEtichetta(); cambiato();
  }
  function tentaAvvio() {
    if (S.audio === "errore") return;
    if (!pronto) { carica(); return; }
    if (ac.state === "running") { if (!partita) avvia(); return; }
    ac.resume().then(function () { if (ac.state === "running" && !partita) avvia(); }).catch(function () {});
  }
  function agganciaMaster() {
    // Catena: uscita di Strudel -> volume -> limitatore -> analizzatore -> altoparlanti
    var out = strudel.getSuperdoughAudioController().output;
    if (!out || !out.destinationGain || out.destinationGain === hookGain) return;
    if (!master) {
      master = ac.createGain(); master.gain.value = 0;
      limitatore = ac.createDynamicsCompressor();
      var L = cfg.limitatore;
      limitatore.threshold.value = L.soglia; limitatore.knee.value = 0; limitatore.ratio.value = L.rapporto;
      limitatore.attack.value = L.attacco; limitatore.release.value = L.rilascio;
      analizzatore = ac.createAnalyser(); analizzatore.fftSize = 2048;
      master.connect(limitatore); limitatore.connect(analizzatore); analizzatore.connect(ac.destination);
    }
    try { out.destinationGain.disconnect(); } catch (e) {}
    out.destinationGain.connect(master);
    hookGain = out.destinationGain;
  }
  function applicaVolume(entrata) {
    if (!master) return;
    var t = ac.currentTime, v = S.muto ? 0 : S.volume;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    if (entrata) master.gain.linearRampToValueAtTime(v, t + cfg.entrataMs / 1000);
    else master.gain.setTargetAtTime(v, t, (S.muto ? cfg.uscitaMs : 250) / 3000);
  }
  function avvia() {
    if (partita || !pronto) return;
    partita = true;
    agganciaMaster();
    master.gain.value = 0;
    applicaVolume(true); // entrata morbida
    var voluto = volevo || { modo: S.modo, id: S.archetipo };
    attivi = definizioni(voluto.modo, voluto.id);
    Object.keys(attivi).forEach(function (k) { G[k] = 1; });
    valuta(attivi);
    aggiornaStato();
  }

  // ---- Guardiano ---------------------------------------------------------------------------------------------------------------
  // Se l'audio tace per sbaglio (contesto sospeso dal browser, scheduler fermo, collegamento perso) lo riaccende da solo.
  // Ogni 2 s legge il livello a valle del limitatore: due controlli di fila quasi muti (~4 s) con volume > 0 e senza muto = riavvio.
  var bufGuardia = null, silenzi = 0;
  S.riavvii = 0;
  function riavviaAudio() {
    try { repl.scheduler.stop(); } catch (e) {}
    hookGain = null; // forza il ricollegamento dell'uscita di Strudel al nostro volume
    agganciaMaster();
    if (master && !S.muto) applicaVolume(true);
    valuta(attivi); // evaluate(..., true) fa ripartire lo scheduler
  }
  function guardia() {
    if (!partita || !analizzatore || S.muto || S.volume <= 0 || S.audio === "errore" || document.hidden) { silenzi = 0; return; }
    if (ac.state !== "running") { silenzi = 0; ac.resume().catch(function () {}); return; }
    if (!bufGuardia) bufGuardia = new Float32Array(analizzatore.fftSize);
    analizzatore.getFloatTimeDomainData(bufGuardia);
    var somma = 0;
    for (var i = 0; i < bufGuardia.length; i++) somma += bufGuardia[i] * bufGuardia[i];
    if (10 * Math.log10(somma / bufGuardia.length + 1e-20) > -75) { silenzi = 0; return; }
    if (++silenzi < 2) return;
    silenzi = 0; S.riavvii++;
    console.warn("Musica: silenzio inatteso, riavvio dell'audio (" + S.riavvii + ")");
    riavviaAudio();
    cambiato();
  }
  setInterval(guardia, 2000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.audio !== "errore") tentaAvvio(); });

  // ---- Pattern ----------------------------------------------------------------------------------------------------------------
  function definizioni(modo, id) {
    var d = {}, v = modo === "variazione" ? varia[id] : null;
    Object.keys(base).forEach(function (k) { if (!v || (v.rimuovi || []).indexOf(k) < 0) d[k] = base[k]; });
    if (v) Object.keys(v.aggiungi || {}).forEach(function (k) { d[id + ":" + k] = v.aggiungi[k]; });
    return d;
  }
  function codice(def) {
    var cps = cfg.bpm / 60 / cfg.battitiPerCiclo;
    var righe = Object.keys(def).map(function (k) {
      var s = def[k];
      return "  " + s.codice + ".gain(__mg('" + k + "')).orbit(" + (s.orbita || 1) + ").postgain(" + s.livello + ")";
    });
    return "setcps(" + cps + ")\nstack(\n" + righe.join(",\n") + "\n)";
  }
  function valuta(def) {
    S.strati = Object.keys(def);
    agganciaMaster();
    S.valutazioni++;
    return repl.evaluate(codice(def), true).catch(function (e) {
      S.errore = String((e && e.message) || e);
      console.warn("Musica: errore nel pattern (il sito continua):", S.errore);
    });
  }

  // ---- Cambio base <-> variazione ---------------------------------------------------------------------------------------------------
  function msAlProssimoCiclo() {
    try {
      var c = repl.scheduler.now(), cps = cfg.bpm / 60 / cfg.battitiPerCiclo;
      return Math.max(30, (Math.ceil(c + 0.02) - c) / cps * 1000 - 120); // il pattern parte un po' prima dell'inizio battuta (anticipo di Strudel)
    } catch (e) { return 0; }
  }
  function vaiA(modo, id) {
    if (S.modo === modo && S.archetipo === id) { volevo = { modo: modo, id: id }; return; }
    S.modo = modo; S.archetipo = id; volevo = { modo: modo, id: id };
    if (!partita) return; // l'audio non e' ancora partito: avvia() usera' lo stato richiesto
    S.transizione = true; cambiato();
    clearTimeout(attesa); clearInterval(rampa);
    attesa = setTimeout(function () { applica(modo, id); }, msAlProssimoCiclo());
  }
  function applica(modo, id) {
    var voluto = definizioni(modo, id);
    var unione = Object.assign({}, attivi, voluto);
    Object.keys(unione).forEach(function (k) { if (!(k in G)) G[k] = 0; });
    attivi = unione;
    valuta(unione); // un solo pattern ricostruito, sul prossimo ciclo; i nuovi strati partono a 0 e salgono
    var da = {}, a = {};
    Object.keys(unione).forEach(function (k) { da[k] = G[k]; a[k] = voluto[k] ? 1 : 0; });
    var t0 = performance.now(), dur = cfg.rampaMs;
    clearInterval(rampa);
    rampa = setInterval(function () {
      var x = Math.min(1, (performance.now() - t0) / dur), e = x * x * (3 - 2 * x); // curva morbida
      Object.keys(unione).forEach(function (k) { G[k] = da[k] + (a[k] - da[k]) * e; });
      if (x >= 1) {
        clearInterval(rampa);
        // Fine dissolvenza: si tolgono gli strati ormai muti e si ricostruisce il pattern solo con quelli attivi (nessun suono cambia)
        setTimeout(function () {
          if (S.modo !== modo || S.archetipo !== id) return;
          attivi = voluto;
          Object.keys(G).forEach(function (k) { if (!voluto[k]) delete G[k]; });
          valuta(voluto);
          S.transizione = false; cambiato();
        }, 1200);
      }
    }, 40);
  }

  // ---- Controlli, etichetta e indicatore -------------------------------------------------------------------------------------------
  var etichetta = null;
  function aggiornaEtichetta() {
    var totem = document.getElementById("totem");
    if (!totem) return;
    var serve = S.audio === "bloccato" && !S.muto && !!cfg.etichettaBlocco;
    if (!serve) { if (etichetta && etichetta.parentNode) etichetta.parentNode.removeChild(etichetta); return; }
    if (!etichetta) { etichetta = document.createElement("span"); etichetta.className = "tm-audio"; etichetta.setAttribute("aria-hidden", "true"); etichetta.textContent = cfg.etichettaBlocco; }
    if (etichetta.parentNode !== totem) totem.appendChild(etichetta);
  }
  // Le schermate svuotano #totem: l'etichetta si rimette da sola
  (function () {
    var totem = document.getElementById("totem");
    if (totem) new MutationObserver(function () { if (S.audio === "bloccato" && !S.muto) aggiornaEtichetta(); }).observe(totem, { childList: true });
  })();
  function testoIndicatore() {
    var t = S.audio === "errore" ? "non disponibile" : S.muto ? "muto" : S.audio === "acceso" ? "acceso " + Math.round(S.volume * 100) + "%" : S.audio === "bloccato" ? "in attesa" : "carico";
    return "AUDIO ● " + t;
  }
  function montaIndicatore(contenitore) {
    var d = document.createElement("div");
    d.className = "ard-indicatore aud-indicatore";
    d.textContent = testoIndicatore();
    contenitore.appendChild(d);
    ascoltatori.push(function () { if (d.isConnected) d.textContent = testoIndicatore(); });
    return d;
  }
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "m" || e.key === "M") M.muto();
    else if (e.key === "+" || e.key === "=") M.volume(S.volume + cfg.passoVolume);
    else if (e.key === "-" || e.key === "_") M.volume(S.volume - cfg.passoVolume);
  });
  ["pointerdown", "pointerup", "keydown", "touchend", "click", "wheel"].forEach(function (n) {
    document.addEventListener(n, function () { if (S.audio !== "acceso" && S.audio !== "errore") tentaAvvio(); }, { capture: true, passive: true });
  });
  document.addEventListener("click", function (e) {
    if (etichetta && e.target === etichetta) tentaAvvio();
  });

  // ---- Misura del livello (per le prove): RMS e picco in dBFS a valle del limitatore ----------------------------------------------
  function misura(ms) {
    return new Promise(function (ok) {
      if (!analizzatore) { ok(null); return; }
      var buf = new Float32Array(analizzatore.fftSize), somma = 0, n = 0, picco = 0, fine = performance.now() + (ms || 1500);
      (function giro() {
        analizzatore.getFloatTimeDomainData(buf);
        var s = 0;
        for (var i = 0; i < buf.length; i++) { s += buf[i] * buf[i]; var a = Math.abs(buf[i]); if (a > picco) picco = a; }
        somma += s; n += buf.length;
        if (performance.now() < fine) setTimeout(giro, 40);
        else ok({ rmsDb: n ? 10 * Math.log10(somma / n + 1e-20) : -Infinity, piccoDb: 20 * Math.log10(picco + 1e-10), campioni: n });
      })();
    });
  }

  // ---- Partenza ---------------------------------------------------------------------------------------------------------------
  // Strudel si carica poco dopo l'apertura (non rallenta il cervello 3D). Se il browser permette l'audio subito (modalita' chiosco) parte da solo.
  setTimeout(function () { carica(); }, cfg.ritardoAvvioMs);
})();
