// Navigazione tra le schermate: idle, 4 domande, risultato (RIPROVA riparte dalla prima domanda; 30 s senza tocchi sulla carta = idle).
var RITARDO_MS = 300;
var totem = document.getElementById("totem");
// Ritocco estetico delle domande: tutto il decorativo si accende/spegne con questa classe (vedi dati/estetica.js)
totem.classList.toggle("ref-estetica", typeof REF_ESTETICA !== "undefined" && !!REF_ESTETICA);
// Tema colori e font delle domande (vedi dati/estetica.js): "verde-viola" (predefinito) oppure "base" (grigio/nero di prima)
var TEMA_VV = typeof TEMA_UI === "undefined" || TEMA_UI === "verde-viola";
totem.classList.toggle("tema-vv", TEMA_VV);
var RISULTATO_INATTIVO_MS = 30000; // in qualsiasi schermata (domande e carta finale): dopo tanto tempo senza che nessuno tocchi lo schermo si torna alla schermata iniziale
var ATTESA_MS = 400; // dopo l'avvio (o il ritorno all'idle) si ignorano i tocchi per questo tempo
var stato = { fase: "idle", indice: 0, risposte: {}, bloccato: false, caroselloPos: 0, accettaDa: 0, inTransizione: false };
var USCITA_MS = 250;  // la schermata che esce sfuma e si sfoca
var ENTRATA_MS = 300; // quella che entra parte sfocata e si mette a fuoco (totale ~550 ms)

// Transizione speciale D1 -> D2: le schede sparse e il numero si ingrandiscono verso la camera mentre la pagina va al buio,
// poi compare la schermata successiva dal buio. Tutti i parametri da regolare sono qui (durate in ms, totale ~1,3 secondi).
// Le altre transizioni restano con la sfocatura.
var TRANSIZIONE_SCHEDE = {
  attesaMs: 0,        // parte subito dopo la conferma (prima il numero restava fermo)
  zoomMs: 1300,       // durata dell'avvicinamento (lento e morbido, parte e finisce piano)
  zoomScala: 2.6,     // ingrandimento finale di tutta la pagina verso il numero (2-4)
  zoomCurva: "cubic-bezier(.4, 0, .45, 1)", // easing dello zoom
  schedeScala: 1.5,   // ogni scheda si avvicina ancora di più (parallasse): ingrandimento extra medio
  schedeSposta: 0.4,  // quanto le schede si allargano dal numero, in rapporto alla distanza (0 = restano dov'erano)
  buioDa: 0.5,        // il buio comincia a questa frazione dello zoom (0-1)
  comparsaMs: 500,    // la schermata successiva compare dal buio (dissolvenza + messa a fuoco)
  mazzoMs: 1100,      // le carte della valigia salgono da sotto in questo tempo
  mazzoRitardoMs: 250 // ...partendo dopo che il buio si è alzato un po'
};

// Cambia schermata con una breve sfocatura. "costruisci" disegna la nuova schermata dentro #totem.
// Durante la transizione risposte e avvio sono bloccati; dopo l'entrata i tocchi restano ignorati per ~100 ms.
function cambiaSchermata(costruisci) {
  var vecchia = totem.firstElementChild;
  var ridotto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!vecchia || ridotto) {
    costruisci();
    stato.accettaDa = Math.max(stato.accettaDa, Date.now() + 0);
    return;
  }
  stato.inTransizione = true;
  vecchia.classList.add("esce");
  setTimeout(function () {
    costruisci();
    var nuova = totem.firstElementChild;
    if (nuova) nuova.classList.add("entra");
    stato.accettaDa = Math.max(stato.accettaDa, Date.now() + ENTRATA_MS + 100);
    setTimeout(function () {
      if (nuova) nuova.classList.remove("entra");
      stato.inTransizione = false;
    }, ENTRATA_MS);
  }, USCITA_MS);
}

function el(tag, classe, testo) {
  var e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
}

// Torna alla schermata idle e azzera risposte e posizione del carosello.
function ricomincia() {
  fermaTimerRisultato();
  stato.forzaRisultato = null;
  stato.fase = "idle";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS;
  cambiaSchermata(mostraIdle);
}

// Carta finale: RIPROVA riparte DIRETTAMENTE dalla prima domanda (senza passare dall'idle), con il loop musicale base.
function riprovaTest() {
  if (stato.inTransizione) return;
  fermaTimerRisultato();
  stato.forzaRisultato = null;
  stato.fase = "test";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS; // il gesto di RIPROVA non deve scegliere una risposta
  if (window.Musica) Musica.base();
  armaTimerRisultato();
  cambiaSchermata(mostraDomanda);
}

// Domande o carta finale senza interazioni per RISULTATO_INATTIVO_MS: torna alla schermata iniziale (cervello che gira). Ogni tocco/tasto/rotella riparte da zero.
var timerRisultato = null;
function fermaTimerRisultato() { clearTimeout(timerRisultato); timerRisultato = null; }
function armaTimerRisultato() {
  fermaTimerRisultato();
  timerRisultato = setTimeout(function () {
    timerRisultato = null;
    if (stato.fase === "idle") return;
    if (stato.inTransizione) { armaTimerRisultato(); return; }
    ricomincia();
  }, RISULTATO_INATTIVO_MS);
}
["pointerdown", "pointermove", "wheel", "keydown", "touchstart"].forEach(function (ev) {
  document.addEventListener(ev, function () { if (timerRisultato) armaTimerRisultato(); }, { passive: true });
});

// PUNTO DI AGGANCIO: avvia il test (idle -> domanda 1).
// Oggi lo chiamano clic, tasti e rotellina del mouse; in futuro lo chiamerà il sensore della rotella.
// Parte una sola volta: finché non si torna in idle, le altre chiamate sono ignorate.
// Idle -> prima domanda: il cervello NON sparisce. Scritte e cornice dell'idle sfumano, il cervello resta (e scende piano nella posizione
// "sfondo" delle domande) mentre i testi della prima domanda entrano in dissolvenza. Senza 3D pronto: sfocatura normale.
var TRANSIZIONE_IDLE = { cervelloMs: 1300, entraMs: 1500, texturaRitardoMs: 300 };
function transizioneIdle() {
  var idle = totem.firstElementChild, C = window.Cervello3D;
  if (!idle || riduceMovimento() || !C || C.stato !== "pronto") { cambiaSchermata(mostraDomanda); return; }
  var T = TRANSIZIONE_IDLE;
  stato.inTransizione = true;
  // 1) Mentre le scritte dell'idle sfumano, il cervello si sposta e si attenua fino alla posizione e all'opacità che ha come sfondo delle domande.
  //    La zona è a tutta pagina: scala .955 e discesa di 13,7cqw portano il cervello dove sarà (centro al 52% dell'altezza, 84cqw di larghezza).
  idle.style.setProperty("--tr-esce", T.cervelloMs + "ms");
  idle.classList.add("idle-esce");
  var zonaIdle = idle.querySelector(".cervello");
  if (zonaIdle) {
    zonaIdle.style.transition = "transform " + T.cervelloMs + "ms cubic-bezier(.4, 0, .2, 1), opacity " + T.cervelloMs + "ms ease";
    zonaIdle.style.transform = "translateY(13.7cqw) scale(.955)";
    zonaIdle.style.opacity = ".55";
  }
  // 2) Quando il cervello è già a posto, entra la domanda: nessuna sovrapposizione tra risposte e cervello in movimento.
  setTimeout(function () {
    mostraDomanda();
    var nuova = totem.firstElementChild;
    if (nuova) {
      nuova.style.setProperty("--tr-entra", T.entraMs + "ms");
      nuova.style.setProperty("--tr-textura-ritardo", T.texturaRitardoMs + "ms");
      nuova.classList.add("entra-testi");
    }
    stato.accettaDa = Math.max(stato.accettaDa, Date.now() + T.entraMs + 100);
    setTimeout(function () { stato.inTransizione = false; }, T.entraMs);
    setTimeout(function () { if (nuova) nuova.classList.remove("entra-testi"); }, T.entraMs + T.texturaRitardoMs + 100);
  }, T.cervelloMs);
}
function avviaTest() {
  if (stato.fase !== "idle" || stato.inTransizione || Date.now() < stato.accettaDa) return;
  stato.fase = "test";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS; // il gesto che avvia non deve scegliere una risposta
  armaTimerRisultato(); // da qui in poi, 30 s senza nessuno = di nuovo la schermata iniziale
  transizioneIdle();
}

document.addEventListener("click", function () { avviaTest(); });
document.addEventListener("wheel", function () { avviaTest(); }, { passive: true });
document.addEventListener("keydown", function (e) {
  if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
    e.preventDefault();
    avviaTest();
    // Risultato: Invio/Spazio = RIPROVA (come il clic sul pulsante): riparte dalla prima domanda
    if (stato.fase === "test" && document.querySelector(".schermata.risultato") && !stato.inTransizione && Date.now() >= stato.accettaDa) riprovaTest();
  } else if (e.key === "Escape" && stato.fase !== "idle" && !stato.inTransizione) {
    ricomincia(); // Esc = torna all'idle e azzera le risposte (comodo per le prove)
  }
});

// ============================================================================================================
// REGOLE DELLA ROTELLA (encoder Arduino): l'UNICO punto dove si decide cosa fanno scatti e clic. Tastiera e mouse restano com'erano.
//   Idle ........ scatto o clic = avvia il test (come Invio / ArrowDown)
//   D1 numero ... scatto = +1 / -1 (girando a piu' di accelerazioneNumero.scattiAlSecondo scatti/s ogni scatto vale il moltiplicatore); clic = conferma
//   D2 valigia .. scatto = carta successiva / precedente; clic = conferma la carta al centro
//   D3 cerchi ... scatto = cerchio successivo / precedente (giro circolare); clic = conferma l'evidenziato
//   D4 oggetti .. scatto = oggetto successivo / precedente; clic = conferma l'oggetto al centro
//   Risultato ... clic = RIPROVA (riparte dalla prima domanda); dopo 30 s senza tocchi si torna all'idle
// Ogni domanda si registra con registraManopola({ area, scattiPerPasso, passo(n, velocita), clic() }).
// I parametri (quanti scatti per passo, accelerazione) sono in dati/arduino.js.
// Anti-doppio-input: durante le transizioni e subito dopo un cambio schermata (stato.accettaDa) la rotella e' ignorata.
// ============================================================================================================
function configRotella(chiave, predefinito) {
  var c = typeof ARDUINO_CONFIG !== "undefined" ? ARDUINO_CONFIG : null;
  return c && c[chiave] !== undefined ? c[chiave] : predefinito;
}
function registraManopola(m) { m.acc = 0; stato.manopola = m; }
function rotellaLibera() { return !stato.inTransizione && !stato.bloccato && Date.now() >= stato.accettaDa; }
if (window.Arduino) {
  Arduino.on("scatto", function (e) {
    if (timerRisultato) armaTimerRisultato(); // la rotella conta come tocco
    if (window.Musica) Musica.gesto(); // la rotella puo' sbloccare l'audio solo se la pagina ha gia' avuto un gesto vero (altrimenti il browser rifiuta)
    if (stato.fase === "idle") { avviaTest(); return; }
    var m = stato.manopola;
    if (!m || !m.area.isConnected || !m.passo || !rotellaLibera()) return;
    m.acc += e.passo;
    var per = Math.max(1, m.scattiPerPasso || 1);
    var passi = m.acc > 0 ? Math.floor(m.acc / per) : Math.ceil(m.acc / per);
    if (!passi) return;
    m.acc -= passi * per;
    m.passo(passi, e.velocita);
  });
  Arduino.on("clic", function () {
    if (timerRisultato) armaTimerRisultato();
    if (window.Musica) Musica.gesto();
    if (stato.fase === "idle") { avviaTest(); return; }
    var m = stato.manopola;
    if (!m || !m.area.isConnected || !m.clic || !rotellaLibera()) return;
    m.clic();
  });
}

function riduceMovimento() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// "animazione" (facoltativa): funzione(schermata, bottone, fine) che sostituisce il cambio schermata con sfocatura.
// Con prefers-reduced-motion si usa sempre la sfocatura normale.
function scegli(lettera, bottone, animazione) {
  if (stato.fase !== "test" || stato.bloccato || stato.inTransizione || Date.now() < stato.accettaDa) return;
  stato.bloccato = true;
  stato.risposte[DOMANDE[stato.indice].id] = lettera; // per id di domanda
  segnaConferma(); // <IN ATTESA...> -> spunta, subito al comando (anche se la schermata ha un ritardo, come D1)
  if (animazione && !riduceMovimento()) {
    animazione(totem.firstElementChild, bottone, function () {
      stato.indice += 1;
      stato.bloccato = false;
      if (stato.indice < DOMANDE.length) mostraDomanda(); else mostraRisultato();
    });
    return;
  }
  var area = totem.querySelector(".risposte");
  area.classList.add("ha-scelta");
  bottone.classList.add("scelta");
  setTimeout(function () {
    stato.indice += 1;
    stato.bloccato = false;
    if (stato.indice < DOMANDE.length) cambiaSchermata(mostraDomanda);
    else cambiaSchermata(mostraRisultato);
  }, RITARDO_MS);
}

// Cervello 3D (cervello3d/index.js, caricato dopo): finché non è pronto la zona resta vuota (sfondo scuro); se non funziona non compare nulla.
// quando il 3D è pronto il canvas viene spostato lì dentro (stesso canvas per tutte le schermate).
// "bersagli" sono gli elementi che prendono il colore di fondo scuro della palette quando il 3D è attivo.
// "archetipo" (facoltativo) = id del cervello personale (carta finale); senza, cervello standard (idle).
function montaCervello(zona, palette, bersagli, archetipo, opzioni) {
  zona.classList.add("zona-3d");
  zona._palette = palette;
  zona._bersagli = bersagli || [];
  zona._archetipo = archetipo || null;
  var C = window.Cervello3D;
  if (C && C.stato === "pronto" && C.montaIn(zona, palette, archetipo, opzioni)) {
    applicaSuperpotere(zona);
    if (!archetipo) { segnaCon3d(zona, true); return; } // standard: il canvas compare subito
    // archetipo: la zona resta scura (canvas trasparente) finché non e' costruito, poi il canvas appare in dissolvenza
    zona._bersagli.forEach(function (b) { b.style.backgroundColor = palette.sfondo; });
    C.archetipoPronto.then(function () { if (zona.isConnected) segnaCon3d(zona, false); });
  }
}
// Il cervello SVG resta visibile finché il 3D non è montato; poi il canvas appare in dissolvenza (~400 ms, vedi style.css)
// nella stessa zona e l'SVG sfuma sotto di lui. "subito" = nessuna dissolvenza (3D già pronto quando la schermata si apre).
function segnaCon3d(zona, subito) {
  zona.classList.toggle("subito", !!subito);
  void zona.offsetWidth; // la partenza (canvas trasparente) deve essere calcolata prima della classe: sennò la dissolvenza non parte
  zona.classList.add("con-3d");
  var s = zona.closest(".schermata");
  if (s) s.classList.add("con-3d");
  zona._bersagli.forEach(function (b) { b.style.backgroundColor = zona._palette.sfondo; });
}
// Superpotere da mostrare sul cervello di una zona (domanda D3): si applica dopo ogni montaggio, perché montaIn riporta il cervello a riposo.
function applicaSuperpotere(zona) {
  if (window.Cervello3D && window.Cervello3D.stato === "pronto" && zona && zona._superpotere !== undefined) window.Cervello3D.impostaSuperpotere(zona._superpotere);
}
window.addEventListener("cervello3d-pronto", function () {
  var zona = document.querySelector(".zona-3d:not(.con-3d)");
  if (zona && window.Cervello3D.montaIn(zona, zona._palette, zona._archetipo)) {
    applicaSuperpotere(zona);
    window.Cervello3D.archetipoPronto.then(function () { if (zona.isConnected) segnaCon3d(zona, false); });
  }
  totem.classList.remove("carica-3d");
});
// Indicatore "<CARICAMENTO...>" (microtesto nella cornice): c'è finché il 3D si carica; sparisce quando è pronto o se non funziona (nessun ripiego)
totem.classList.add("carica-3d");
window.addEventListener("cervello3d-errore", function () { totem.classList.remove("carica-3d"); });
if (window.Cervello3D && window.Cervello3D.stato !== "caricamento") totem.classList.remove("carica-3d");


// ---- Ritocco "reference estetica" (decorativo: aria-hidden, nessun input; si spegne con la classe ref-estetica) ----
// Microtesti HUD ai bordi della schermata di domanda: solo etichette tecniche e numeri.
// "testi" (4 etichette) è facoltativo: idle e risultato usano i loro.
function decoraHud(schermata, n, testi) {
  var hud = el("div", "deco hud");
  hud.setAttribute("aria-hidden", "true");
  (testi || ["N 44.0634 E 12.5698", "SEQ " + ("000" + n).slice(-4)]).forEach(function (t) {
    hud.appendChild(el("span", null, t));
  });
  schermata.appendChild(hud);
}

// Tema verde-viola: in alto il tag "OPEN /" e i quadratini di progresso sulla stessa riga; sotto le risposte il tag nero <IN ATTESA...>
// che alla conferma diventa <spunta> (vedi scegli). Solo etichette tecniche. Tutto "deco": visibile solo con REF_ESTETICA e tema verde-viola.
function decoraTema(schermata, n) {
  var tag = el("span", "deco tm-tag", "OPEN /");
  tag.setAttribute("aria-hidden", "true");
  schermata.appendChild(tag);
  var passi = el("div", "deco tm-passi");
  passi.setAttribute("aria-hidden", "true");
  for (var i = 1; i <= DOMANDE.length; i++) passi.appendChild(el("i", i < n ? "fatto" : i === n ? "attivo" : ""));
  schermata.appendChild(passi);
  var sotto = el("span", "deco tm-sotto", "<IN ATTESA...>");
  sotto.setAttribute("aria-hidden", "true");
  schermata.appendChild(sotto);
}
// Spunta tra parentesi angolari (SVG: Roboto Mono non ha il carattere): compare alla conferma della risposta.
function segnaConferma() {
  var sotto = totem.querySelector(".tm-sotto");
  if (!sotto || sotto.classList.contains("ok")) return;
  sotto.classList.add("ok");
  sotto.innerHTML = '&lt;<svg class="spunta" viewBox="0 0 12 10" aria-hidden="true"><path d="M1 5.2l3.6 3.4L11 1.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>&gt;';
}

// Cornice delle schermate idle e risultato: microtesti agli angoli in basso (nell'idle in versione chiara) e indicatore di caricamento del 3D.
// "hud" = i 2 microtesti.
function decoraCornice(schermata, hud) {
  decoraHud(schermata, 0, hud);
  var c = el("span", "deco tm-carica", "<CARICAMENTO...>");
  c.setAttribute("aria-hidden", "true");
  schermata.appendChild(c);
}

// Riquadro a quattro angoli (mirino) attorno all'elemento attivo, con coordinate numeriche deterministiche.
// box = { x, y, w, h } in cqw rispetto alla schermata; "seme" cambia i decimali al cambio di elemento.
function creaMirino(schermata, coordSotto) {
  var m = el("div", "deco mirino" + (coordSotto ? " coord-sotto" : ""));
  m.setAttribute("aria-hidden", "true");
  ["a", "b", "c", "d"].forEach(function (k) { m.appendChild(el("i", k)); });
  var coord = el("span", "mirino-coord", "");
  m.appendChild(coord);
  schermata.appendChild(m);
  return function muovi(box, seme, pad) {
    pad = pad || 2.2;
    m.style.left = (box.x - pad) + "cqw";
    m.style.top = (box.y - pad) + "cqw";
    m.style.width = (box.w + pad * 2) + "cqw";
    m.style.height = (box.h + pad * 2) + "cqw";
    var cx = (box.x + box.w / 2) * 10.8 + seme * 3.71, cy = (box.y + box.h / 2) * 10.8 + seme * 7.43;
    coord.textContent = cx.toFixed(2) + ", " + cy.toFixed(2);
    m.classList.remove("scatto");
    void m.offsetWidth; // riavvia il piccolo lampo
    m.classList.add("scatto");
  };
}

// Box (in cqw, relativo alla schermata) di un elemento già in pagina.
function boxDa(elemento, schermata) {
  var r = elemento.getBoundingClientRect(), s = schermata.getBoundingClientRect(), u = s.width / 100;
  return { x: (r.left - s.left) / u, y: (r.top - s.top) / u, w: r.width / u, h: r.height / u };
}

// Schede (finestre retro) sparse nella pagina di D1: più il numero sale, più ne compaiono (0 a 0, FINESTRE_MAX a 50).
// Posizioni, misure e rotazioni sono fisse (griglia 4x6 con scostamenti calcolati con un seme fisso) e l'ordine di comparsa
// è fisso: scendendo spariscono le ultime comparse. Stanno dietro il numero.
var FINESTRE_MAX = 24;
var FINESTRE_SEME = 20261211;
function posizioniFinestre() {
  var seme = FINESTRE_SEME;
  function r() { seme = (seme * 1664525 + 1013904223) % 4294967296; return seme / 4294967296; } // generatore con seme
  var celle = [];
  for (var k = 0; k < FINESTRE_MAX; k++) celle.push(k);
  for (var m = celle.length - 1; m > 0; m--) { var q = Math.floor(r() * (m + 1)), t = celle[m]; celle[m] = celle[q]; celle[q] = t; } // ordine di comparsa
  return celle.map(function (cella) {
    var col = cella % 4, riga = Math.floor(cella / 4);
    var w = 27 + r() * 11, h = w * 0.66;
    var x = col * 25 + (25 - w) / 2 + (r() - 0.5) * 12, y = TEMA_VV ? 43 + riga * 17.5 + (r() - 0.5) * 7 : 42 + riga * 20.7 + (r() - 0.5) * 8; // tema verde-viola: parte sotto il sottotitolo
    return { x: Math.max(1, Math.min(99 - w, x)), y: Math.max(TEMA_VV ? 42 : 40, Math.min((TEMA_VV ? 150 : 166) - h, y)), w: w, h: h, rot: (r() - 0.5) * 10 };
  });
}
function creaFinestre(schermata) {
  var c = el("div", "deco finestre");
  c.setAttribute("aria-hidden", "true");
  var lista = posizioniFinestre().map(function (p, idx) {
    var f = el("div", "finestra");
    f.style.left = p.x.toFixed(2) + "cqw"; f.style.top = p.y.toFixed(2) + "cqw";
    f.style.width = p.w.toFixed(2) + "cqw"; f.style.height = p.h.toFixed(2) + "cqw";
    f.style.setProperty("--rot", p.rot.toFixed(2) + "deg");
    var barra = el("b", "barra");
    barra.appendChild(el("s", null, "/SCHEDE APERTE")); // titolo: visibile solo nel tema verde-viola
    barra.appendChild(el("u"));
    f.appendChild(barra);
    f.appendChild(el("em", null, "TAB " + ("0" + (idx + 1)).slice(-2) + " // ATTIVA"));
    c.appendChild(f);
    return f;
  });
  var sys = el("div", "finestra-nera"); // finestra nera /SYS (tema verde-viola): compare insieme alle schede
  var sysBarra = el("b", "barra");
  sysBarra.appendChild(el("s", null, "/SYS"));
  sysBarra.appendChild(el("u"));
  var ram = el("em", null, "RAM 0%");
  sys.appendChild(sysBarra);
  sys.appendChild(ram);
  c.appendChild(sys);
  schermata.insertBefore(c, schermata.firstChild); // sotto il numero
  return function aggiorna(valore, max) {
    var n = Math.round(valore / max * FINESTRE_MAX);
    lista.forEach(function (f, i) { f.classList.toggle("on", i < n); });
    sys.classList.toggle("on", n > 0);
    ram.textContent = "RAM " + Math.round(valore / max * 100) + "%";
  };
}

function mostraIdle() {
  totem.innerHTML = "";
  stato.manopola = null;
  if (window.Cervello3D) window.Cervello3D.fermaAnimazione();
  var schermata = el("section", "schermata idle");
  var cervello = el("div", "cervello");
  schermata.appendChild(cervello);
  var testi = el("div", "idle-testi");
  testi.appendChild(el("p", "idle-sotto", "clicca"));
  schermata.appendChild(testi);
  var freccia = el("div", "idle-freccia");
  freccia.innerHTML =
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v66M14 44l36 38 36-38" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  schermata.appendChild(freccia);
  decoraCornice(schermata, ["N 44.0634 E 12.5698", "SEQ 0000"]);
  if (window.Arduino && Arduino.montaControlli) Arduino.montaControlli(schermata); // CONNETTI SCHEDA / SCHEDA ● (arduino.js)
  if (window.Musica) Musica.montaIndicatore(schermata.querySelector(".ard-controlli") || schermata); // AUDIO ● (musica.js)
  if (window.Musica) Musica.base(); // idle: loop base
  totem.appendChild(schermata);
  montaCervello(cervello, Object.assign({}, CERVELLO3D.paletteIdle, { spostaSu: 0.06 }), [cervello]); // (zona a tutta pagina, cervello 6% più in alto del centro) dopo l'inserimento nella pagina: serve la misura della zona
}

function mostraDomanda() {
  var d = DOMANDE[stato.indice];
  totem.innerHTML = "";
  if (window.Cervello3D) window.Cervello3D.fermaAnimazione(); // nelle domande il cervello non si vede: l'animazione si ferma
  var schermata = el("section", "schermata domanda");
  schermata.appendChild(el("div", "progresso", (stato.indice + 1) + "/" + DOMANDE.length));
  schermata.appendChild(el("h1", "titolo", d.testo));
  decoraHud(schermata, stato.indice + 1);
  decoraTema(schermata, stato.indice + 1);
  var area = el("div", "risposte " + d.tipo);
  schermata.appendChild(area);
  totem.appendChild(schermata);
  stato.manopola = null;
  if (d.tipo === "numero") costruisciNumero(area, d);
  else if (d.tipo === "carosello") costruisciCarosello(area, d);
  else if (d.tipo === "slider") costruisciSlider(area, d);
  else if (d.tipo === "cerchi") costruisciCerchi(area, d);
  else costruisciElenco(area, d);
  // Cervello 3D tenue come sfondo (le domande con i cerchi lo hanno già dietro ai cerchi, con i superpoteri)
  if (d.tipo !== "cerchi") {
    var sfondo = el("div", "cervello-sfondo");
    schermata.appendChild(sfondo);
    montaCervello(sfondo, Object.assign({}, CERVELLO3D.paletteIdle, { riempimento: CERVELLO3D.riempimentoSfondo || 0.6 }), [sfondo]);
  }
}

// D1 -> schermata successiva: zoom verso la camera di numero e schede, pagina al buio, comparsa della nuova dal buio.
// "fine" costruisce la schermata successiva (non cambia i dati: la risposta è già registrata da scegli).
// Le schede (finestre) si avvicinano alla camera più della pagina: ognuna si ingrandisce e si allarga dal numero, ognuna un po' diversa (parallasse).
function avvicinaSchede(schermata, btn, T) {
  var c = btn.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  var lista = schermata.querySelectorAll(".finestra.on, .finestra-nera.on");
  Array.prototype.forEach.call(lista, function (f, i) {
    var r = f.getBoundingClientRect();
    var dx = (r.left + r.width / 2) - cx, dy = (r.top + r.height / 2) - cy;
    var prof = 0.75 + ((i * 37) % 10) / 10 * 0.7; // 0.75 .. 1.45: quanto è "vicina" alla camera
    f.style.transition = "translate " + T.zoomMs + "ms " + T.zoomCurva + ", scale " + T.zoomMs + "ms " + T.zoomCurva + ", opacity .2s ease";
    void f.offsetWidth;
    f.style.translate = (dx * T.schedeSposta * prof).toFixed(1) + "px " + (dy * T.schedeSposta * prof).toFixed(1) + "px";
    f.style.scale = String(1 + (T.schedeScala - 1) * prof);
  });
}
function transizioneNumero(schermata, btn, fine) {
  var T = TRANSIZIONE_SCHEDE;
  stato.inTransizione = true;
  schermata.classList.add("tr-schede");
  schermata.style.setProperty("--tr-zoom", T.zoomMs + "ms");
  schermata.style.setProperty("--tr-buio-ritardo", Math.round(T.zoomMs * T.buioDa) + "ms"); // il buio parte a metà zoom...
  schermata.style.setProperty("--tr-buio-durata", Math.round(T.zoomMs * (1 - T.buioDa)) + "ms"); // ...e arriva al nero insieme alla fine dello zoom
  avvicinaSchede(schermata, btn, T);
  setTimeout(function () {
    schermata.style.transition = "transform " + T.zoomMs + "ms " + T.zoomCurva;
    void schermata.offsetWidth;
    schermata.style.transform = "scale(" + T.zoomScala + ")";
    schermata.classList.add("al-buio");
  }, T.attesaMs);
  setTimeout(function () {
    fine();
    var nuova = totem.firstElementChild;
    if (nuova) {
      nuova.style.setProperty("--tr-comparsa", T.comparsaMs + "ms");
      nuova.classList.add("entra-buio");
      if (nuova.querySelector(".risposte.slider")) { // valigia: il mazzo di carte spunta da sotto (stile in style.css: mazzo-sale)
        nuova.style.setProperty("--tr-mazzo", T.mazzoMs + "ms");
        nuova.style.setProperty("--tr-mazzo-ritardo", T.mazzoRitardoMs + "ms");
        nuova.classList.add("mazzo-sale");
        setTimeout(function () { nuova.classList.remove("mazzo-sale"); }, T.mazzoRitardoMs + T.mazzoMs + 400);
      }
    }
    stato.accettaDa = Math.max(stato.accettaDa, Date.now() + T.comparsaMs + 100 + (nuova && nuova.classList.contains("mazzo-sale") ? T.mazzoRitardoMs + T.mazzoMs * 0.6 : 0));
    setTimeout(function () {
      if (nuova) nuova.classList.remove("entra-buio");
      stato.inTransizione = false;
    }, T.comparsaMs);
  }, T.attesaMs + T.zoomMs);
}

// D1: un numero grande (min..max) che si fa crescere/calare scorrendo, con schede sparse che compaiono. Si conferma toccando il numero
// (senza trascinare) o con Invio/Spazio. Il numero diventa la lettera tramite le fasce in domande.js.
var NUMERO_PX_PER_UNITA = 1.7;   // trascinando: 1 unità ogni 1,7% della larghezza (~18 px su 1080: 0->50 in ~900 px)
var NUMERO_SOGLIA_PX = 10;       // sotto questa distanza un tocco è un clic, sopra è un trascinamento
var NUMERO_ROTELLA = 40;         // |deltaY| da cui un singolo scatto vale una unità; sotto si accumula (trackpad)

function costruisciNumero(area, d) {
  var valore = d.min;
  var accumulo = 0;
  var trascina = null;
  var btn = el("button", "numero-btn");
  btn.type = "button";
  btn.setAttribute("aria-label", "Numero di schede aperte");
  var numero = el("span", "numero-valore", String(valore));
  btn.appendChild(numero);
  area.appendChild(btn);
  var schermata = area.parentElement;
  schermata.classList.add("con-numero");
  // Ritocco estetico: mirino attorno al numero e schede sparse dietro di lui
  var muoviMirino = creaMirino(schermata, true); // coordinate sotto il riquadro
  var aggiornaFinestre = creaFinestre(schermata);
  function decora() {
    muoviMirino({ x: 30, y: TEMA_VV ? 76 : 82, w: 40, h: 30 }, valore); // tema verde-viola: 6cqw piu' in alto (stesse misure di .numero-btn)
    aggiornaFinestre(valore, d.max);
  }
  decora();

  // PUNTO DI AGGANCIO: tutta la modifica del numero passa da qui. Più avanti sarà collegata alla rotella/sensore
  // fisico del totem (basterà chiamare cambiaValore(+1) / cambiaValore(-1)).
  function cambiaValore(delta) {
    if (stato.bloccato || stato.inTransizione) return;
    var nuovo = Math.max(d.min, Math.min(d.max, valore + delta)); // si ferma agli estremi, senza giro
    if (nuovo === valore) return;
    valore = nuovo;
    numero.textContent = String(valore);
    numero.classList.remove("scatto");
    void numero.offsetWidth; // riavvia l'animazione
    numero.classList.add("scatto");
    decora();
  }

  function conferma() {
    if (stato.bloccato) return;
    scegli(letteraDaValore(d.fasce, valore), btn, transizioneNumero);
  }
  var acc = configRotella("accelerazioneNumero", { scattiAlSecondo: 8, moltiplicatore: 3 });
  registraManopola({
    area: area,
    scattiPerPasso: configRotella("scattiPerUnitaNumero", 1),
    passo: function (n, vel) { cambiaValore(n * (vel > acc.scattiAlSecondo ? acc.moltiplicatore : 1)); },
    clic: conferma
  });
  // Per tastiera/tecnologie assistive (detail 0); mouse e touch passano da pointerup.
  btn.addEventListener("click", function (e) { if (e.detail === 0) conferma(); });

  schermata.addEventListener("pointerdown", function (e) {
    if (stato.bloccato || (e.pointerType === "mouse" && e.button !== 0)) return;
    trascina = { id: e.pointerId, y0: e.clientY, x0: e.clientX, v0: valore, muove: false, suNumero: !!e.target.closest(".numero-btn") };
  });
  schermata.addEventListener("pointermove", function (e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var dy = trascina.y0 - e.clientY; // verso l'alto = aumenta
    var dxo = e.clientX - trascina.x0; // verso destra = aumenta (vale l'asse in cui ci si muove di piu')
    if (Math.abs(dxo) > Math.abs(dy)) dy = dxo;
    if (!trascina.muove) {
      if (Math.abs(dy) < NUMERO_SOGLIA_PX) return;
      trascina.muove = true;
      try { schermata.setPointerCapture(e.pointerId); } catch (err) {}
    }
    var px = totem.clientWidth * NUMERO_PX_PER_UNITA / 100;
    cambiaValore(trascina.v0 + Math.round(dy / px) - valore);
  });
  function fine(e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var t = trascina;
    trascina = null;
    if (e.type === "pointerup" && !t.muove && t.suNumero) conferma(); // un trascinamento non conferma mai
  }
  schermata.addEventListener("pointerup", fine);
  schermata.addEventListener("pointercancel", fine);

  // Rotellina e tastiera sono sul documento: si tolgono da sole quando la domanda non c'è più.
  function attivo() {
    if (area.isConnected) return true;
    document.removeEventListener("wheel", suRotella);
    document.removeEventListener("keydown", suTasto);
    return false;
  }
  function suRotella(e) {
    if (!attivo()) return;
    var dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    if (Math.abs(dy) >= NUMERO_ROTELLA) { accumulo = 0; cambiaValore(dy < 0 ? 1 : -1); return; } // scatto = 1
    accumulo += dy; // trackpad: piccoli movimenti che si sommano
    if (Math.abs(accumulo) >= NUMERO_ROTELLA) { cambiaValore(accumulo < 0 ? 1 : -1); accumulo = 0; }
  }
  function suTasto(e) {
    if (!attivo()) return;
    if (e.key === "ArrowUp") { e.preventDefault(); cambiaValore(e.shiftKey ? 10 : 1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); cambiaValore(e.shiftKey ? -10 : -1); }
    else if (e.key === "PageUp") { e.preventDefault(); cambiaValore(10); }
    else if (e.key === "PageDown") { e.preventDefault(); cambiaValore(-10); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); conferma(); }
  }
  document.addEventListener("wheel", suRotella, { passive: true });
  document.addEventListener("keydown", suTasto);
}

// Rotellina "a scatti": un passo per gesto (+1 verso il basso, -1 verso l'alto), con pausa dopo ogni passo.
// I movimenti piccoli (trackpad) si accumulano fino alla soglia. "memo" tiene lo stato di una domanda: { acc: 0, ultima: 0 }.
var ROTELLA_SOGLIA = 40;
var ROTELLA_PAUSA_MS = 250;
function passoRotella(e, memo) {
  var dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
  var ora = Date.now();
  if (ora - memo.ultima < ROTELLA_PAUSA_MS) { memo.acc = 0; return 0; }
  memo.acc += dy;
  if (Math.abs(memo.acc) < ROTELLA_SOGLIA) return 0;
  var passo = memo.acc > 0 ? 1 : -1;
  memo.acc = 0;
  memo.ultima = ora;
  return passo;
}

// D3 -> carta finale: il cervello "viaggia" dalla domanda dei superpoteri fino alla posizione che ha nella carta finale
// (stesso canvas 3D, stessa grandezza circa), mentre titolo e quadrati sfumano. All'arrivo mostraRisultato() monta la carta
// senza salti (stato.arrivoVolo) e subito dopo compaiono i colori e i tratti dell'archetipo (vedi mostraRisultato).
var VOLO = { tieniMs: 300, voloMs: 1300 }; // pausa sul quadrato scelto, durata del viaggio
function volaVersoRisultato(schermata, bottone, fine) {
  var C = window.Cervello3D;
  var zona = schermata.querySelector(".cervello-d3");
  stato.inTransizione = true;
  bottone.classList.add("scelta");
  if (!C || C.stato !== "pronto" || !zona) { // senza 3D: cambio schermata normale
    setTimeout(function () { stato.inTransizione = false; fine(); }, RITARDO_MS);
    return;
  }
  setTimeout(function () {
    var s = schermata.getBoundingClientRect(), z = zona.getBoundingClientRect();
    var ris = CERVELLO3D.paletteRisultato || {};
    var rFine = ris.riempimento || CERVELLO3D.riempimento || 0.75; // quota di larghezza del cervello nella carta finale
    var rInizio = CERVELLO3D.riempimentoSuperpoteri || 0.5;        // ... e nella domanda dei superpoteri
    var su = ris.spostaSu || 0;                                    // di quanto sale il cervello nella carta finale (quota dell'altezza)
    var dx = (s.left + s.width / 2) - (z.left + z.width / 2);
    var dy = (s.top + s.height * (0.5 - su)) - (z.top + z.height / 2);
    var scala = (rFine * s.width) / (rInizio * z.width);
    C.impostaSuperpotere(null, true); // gli effetti tornano a riposo durante il viaggio
    schermata.classList.add("vola");
    zona.style.transition = "transform " + VOLO.voloMs + "ms cubic-bezier(.45, .05, .2, 1)";
    zona.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px)) scale(" + scala + ")";
    setTimeout(function () {
      stato.inTransizione = false;
      stato.arrivoVolo = true;
      fine();
    }, VOLO.voloMs);
  }, VOLO.tieniMs);
}

// D3: cerchi del superpotere "a rotella". Un cerchio è sempre evidenziato (all'inizio il primo, A).
// Rotella giù / frecce giù-destra = cerchio successivo, su / sinistra = precedente (giro circolare).
// Invio/Spazio confermano l'evidenziato (come la pressione della rotella fisica). Il tocco su un cerchio lo evidenzia e conferma.
function costruisciCerchi(area, d) {
  var n = d.risposte.length;
  var sel = 0;
  var memo = { acc: 0, ultima: 0 };
  var bottoni = d.risposte.map(function (r, i) {
    var b = el("button", "opzione" + (r.testo.split(" ").some(function (w) { return w.length >= 11; }) ? " lunga" : ""), r.testo);
    b.type = "button";
    b.addEventListener("click", function () { sel = i; mostraSelezione(); confermaSelezione(); });
    area.appendChild(b);
    return b;
  });

  // Cervello 3D dietro ai cerchi: a ogni cerchio evidenziato corrisponde un superpotere (campo "effetto" in domande.js).
  // Va per ultimo: i cerchi si posizionano con :nth-child (1-5).
  var zona3d = el("div", "cervello-d3");
  area.appendChild(zona3d);
  montaCervello(zona3d, Object.assign({}, CERVELLO3D.paletteIdle, { riempimento: CERVELLO3D.riempimentoSuperpoteri || 0.62 }), [zona3d]);

  var schermataC = area.parentElement;
  var muoviMirino = creaMirino(schermataC);
  function mostraSelezione() {
    bottoni.forEach(function (b, i) { b.classList.toggle("evidenziato", i === sel); });
    zona3d._superpotere = d.risposte[sel].effetto || null;
    applicaSuperpotere(zona3d);
    // Ritocco estetico: il mirino segue il cerchio evidenziato (posizione di layout, senza la scala dell'evidenziazione)
    var b = bottoni[sel], s = schermataC.getBoundingClientRect(), r = area.getBoundingClientRect(), u = s.width / 100;
    var w = b.offsetWidth / u, cx = (r.left - s.left + b.offsetLeft) / u, cy = (r.top - s.top + b.offsetTop) / u;
    muoviMirino({ x: cx - w / 2, y: cy - w / 2, w: w, h: w }, sel, 3.4);
  }

  // PUNTO DI AGGANCIO: più avanti sarà collegata alla rotella/sensore fisico del totem (girare = muoviSelezione(+1 / -1)).
  function muoviSelezione(passo) {
    if (stato.bloccato || stato.inTransizione) return;
    sel = (sel + passo + n) % n;
    mostraSelezione();
  }

  // PUNTO DI AGGANCIO: più avanti sarà collegata alla pressione della rotella fisica del totem.
  function confermaSelezione() {
    scegli(d.risposte[sel].lettera, bottoni[sel], volaVersoRisultato);
  }

  mostraSelezione();
  registraManopola({
    area: area,
    scattiPerPasso: configRotella("scattiPerPassoSuperpoteri", 1),
    passo: function (k) { for (var i = 0; i < Math.abs(k); i++) muoviSelezione(k > 0 ? 1 : -1); },
    clic: confermaSelezione
  });

  // Rotellina e tastiera sono sul documento: si tolgono da sole quando la domanda non c'è più.
  function attivo() {
    if (area.isConnected) return true;
    document.removeEventListener("wheel", suRotella);
    document.removeEventListener("keydown", suTasto);
    return false;
  }
  function suRotella(e) {
    if (!attivo()) return;
    var p = passoRotella(e, memo);
    if (p) muoviSelezione(p);
  }
  function suTasto(e) {
    if (!attivo()) return;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); muoviSelezione(1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); muoviSelezione(-1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); confermaSelezione(); }
  }
  document.addEventListener("wheel", suRotella, { passive: true });
  document.addEventListener("keydown", suTasto);
}

function costruisciElenco(area, d) {
  d.risposte.forEach(function (r) {
    var b = el("button", "opzione", r.testo);
    b.type = "button";
    b.addEventListener("click", function () { scegli(r.lettera, b); });
    area.appendChild(b);
  });
}

// Icone a linee nere (viewBox 64): stroke = currentColor, così diventano bianche sulla scelta.
var ICONE = {};
var ICONE_ISO = {"pc": "<svg class=\"ic-iso\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" stroke=\"currentColor\" stroke-width=\"1.0\" stroke-linejoin=\"round\" stroke-linecap=\"round\" fill=\"currentColor\" fill-opacity=\".06\"><path d=\"M29.7 39.2 L45.7 48.4 L34.3 55.0 L18.3 45.8Z\"/><path d=\"M18.3 45.8 L34.3 55.0 L34.3 57.0 L18.3 47.8Z\"/><path d=\"M45.7 48.4 L34.3 55.0 L34.3 57.0 L45.7 50.4Z\"/><path d=\"M31.4 37.1 L35.5 39.5 L32.6 41.2 L28.5 38.9Z\"/><path d=\"M28.5 38.9 L32.6 41.2 L32.6 49.2 L28.5 46.8Z\"/><path d=\"M35.5 39.5 L32.6 41.2 L32.6 49.2 L35.5 47.4Z\"/><path d=\"M19.2 7.0 L48.9 24.2 L44.8 26.5 L15.1 9.4Z\"/><path d=\"M15.1 9.4 L44.8 26.5 L44.8 49.0 L15.1 31.8Z\"/><path d=\"M48.9 24.2 L44.8 26.5 L44.8 49.0 L48.9 46.6Z\"/><path d=\"M17.4 30.5 L42.5 45.0 L42.5 27.8 L17.4 13.3Z\"/></svg>", "cassa": "<svg class=\"ic-iso\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" stroke=\"currentColor\" stroke-width=\"1.0\" stroke-linejoin=\"round\" stroke-linecap=\"round\" fill=\"currentColor\" fill-opacity=\".06\"><path d=\"M30.9 7.0 L45.7 15.5 L33.1 22.9 L18.3 14.3Z\"/><path d=\"M18.3 14.3 L33.1 22.9 L33.1 57.0 L18.3 48.5Z\"/><path d=\"M45.7 15.5 L33.1 22.9 L33.1 57.0 L45.7 49.7Z\"/><path d=\"M28.2 29.8 L28.1 28.8 L27.7 27.8 L27.2 26.8 L26.4 26.0 L25.7 25.4 L24.9 25.1 L24.2 25.1 L23.6 25.4 L23.3 26.0 L23.1 26.9 L23.3 27.9 L23.6 28.9 L24.2 29.8 L24.9 30.7 L25.7 31.3 L26.4 31.6 L27.2 31.6 L27.7 31.2 L28.1 30.6Z\"/><path d=\"M31.2 44.3 L31.0 42.8 L30.6 41.3 L30.0 39.7 L29.1 38.2 L28.0 36.8 L26.9 35.7 L25.7 34.8 L24.4 34.3 L23.3 34.1 L22.2 34.2 L21.4 34.7 L20.7 35.5 L20.3 36.6 L20.2 38.0 L20.3 39.5 L20.7 41.0 L21.4 42.6 L22.2 44.1 L23.3 45.5 L24.4 46.6 L25.7 47.5 L26.9 48.0 L28.0 48.2 L29.1 48.1 L30.0 47.6 L30.6 46.8 L31.0 45.6Z\"/><path d=\"M27.2 42.1 L27.1 41.3 L26.8 40.5 L26.3 39.8 L25.7 39.3 L25.1 39.1 L24.5 39.2 L24.2 39.6 L24.1 40.2 L24.2 41.0 L24.5 41.8 L25.1 42.5 L25.7 43.0 L26.3 43.2 L26.8 43.1 L27.1 42.7Z\"/></svg>", "agenda": "<svg class=\"ic-iso\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" stroke=\"currentColor\" stroke-width=\"1.0\" stroke-linejoin=\"round\" stroke-linecap=\"round\" fill=\"currentColor\" fill-opacity=\".06\"><path d=\"M35.6 14.5 L57.0 26.8 L28.4 43.3 L7.0 31.0Z\"/><path d=\"M7.0 31.0 L28.4 43.3 L28.4 49.5 L7.0 37.2Z\"/><path d=\"M57.0 26.8 L28.4 43.3 L28.4 49.5 L57.0 33.0Z\"/><circle cx=\"32.6\" cy=\"16.2\" r=\"1.4\" fill=\"none\"/><circle cx=\"28.1\" cy=\"18.8\" r=\"1.4\" fill=\"none\"/><circle cx=\"23.5\" cy=\"21.4\" r=\"1.4\" fill=\"none\"/><circle cx=\"19.0\" cy=\"24.0\" r=\"1.4\" fill=\"none\"/><circle cx=\"14.5\" cy=\"26.6\" r=\"1.4\" fill=\"none\"/><circle cx=\"10.0\" cy=\"29.3\" r=\"1.4\" fill=\"none\"/><path d=\"M36.8 20.7 L48.7 27.5\" fill=\"none\"/><path d=\"M29.6 24.8 L41.5 31.7\" fill=\"none\"/><path d=\"M22.5 28.9 L30.8 33.7\" fill=\"none\"/></svg>", "coltellino": "<svg class=\"ic-iso\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" stroke=\"currentColor\" stroke-width=\"1.0\" stroke-linejoin=\"round\" stroke-linecap=\"round\" fill=\"currentColor\" fill-opacity=\".06\"><path d=\"M14.0 20.4 L40.3 35.5 L33.3 39.6 L7.0 24.4Z\"/><path d=\"M7.0 24.4 L33.3 39.6 L33.3 43.6 L7.0 28.5Z\"/><path d=\"M40.3 35.5 L33.3 39.6 L33.3 43.6 L40.3 39.6Z\"/><path d=\"M39.5 36.1 L57.0 39.1 L55.7 41.4 L35.9 38.1Z\"/><path d=\"M10.5 22.4 L36.8 37.6\" fill=\"none\"/><circle cx=\"14.0\" cy=\"24.4\" r=\"1.6\" fill=\"none\"/></svg>"}; // versione isometrica a linee (ritocco estetico)
(function () {
  var testa = '<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">';
  ICONE.pc = testa + '<rect x="8" y="10" width="48" height="32" rx="3"/><path d="M22 54h20M32 42v12"/></svg>';
  ICONE.cassa = testa + '<rect x="16" y="6" width="32" height="52" rx="5"/><circle cx="32" cy="38" r="11"/><circle cx="32" cy="38" r="3"/><circle cx="32" cy="17" r="3.5"/></svg>';
  ICONE.agenda = testa + '<rect x="16" y="7" width="34" height="50" rx="3"/><path d="M10 16h12M10 26h12M10 36h12M10 46h12M28 18h16M28 28h16"/></svg>';
  ICONE.coltellino = testa + '<rect x="6" y="34" width="52" height="15" rx="7.5"/><path d="M12 34L34 8q3-3 6 0l2 3-17 23M46 38.5v6M43 41.5h6"/><circle cx="13" cy="41.5" r="1.6"/></svg>';
})();

// D4: carosello senza frecce. L'oggetto al centro è grande (60% della larghezza), i due vicini sono piccoli, semitrasparenti e
// spostati verso i bordi (circa il 40% della loro larghezza esce dallo schermo). Gli oggetti sono sempre gli stessi elementi:
// scorrendo scivolano da una posizione all'altra (transizione CSS su --x, --s, --o).
var CAROSELLO_POS = {
  "-2": { x: -78,  s: 0.35, o: 0 },     // fuori dallo schermo, invisibile (a sinistra)
  "-1": { x: -47.2, s: 0.47, o: 0.6 },  // vicino di sinistra: card di 28 cqw, 40% fuori dal bordo
  "0":  { x: 0,    s: 1,    o: 1 },     // centrale, 60 cqw
  "1":  { x: 47.2, s: 0.47, o: 0.6 },
  "2":  { x: 78,   s: 0.35, o: 0 }
};

var CAROSELLO_PASSO_PX_REL = 0.2; // trascinando: ogni 20% della larghezza = un oggetto
function costruisciCarosello(area, d) {
  var n = d.risposte.length;
  var scena = el("div", "scena");
  var schermataO = area.parentElement;
  var muoviMirino = creaMirino(schermataO);
  area.appendChild(scena);

  function applica(b, rel) {
    var p = CAROSELLO_POS[Math.max(-2, Math.min(2, rel))];
    b.style.setProperty("--x", p.x + "cqw");
    b.style.setProperty("--s", p.s);
    b.style.setProperty("--o", p.o);
    b._rel = rel;
    b.classList.toggle("centro", rel === 0);
    b.classList.toggle("lato", rel !== 0);
    b.tabIndex = rel === 0 ? 0 : -1;
    b.setAttribute("aria-hidden", Math.abs(rel) > 1 ? "true" : "false");
    b.style.zIndex = String(10 - Math.abs(rel));
  }
  function relDi(i, p) { // posizione relativa all'oggetto centrale; a metà giro (n pari) esce a sinistra se si va avanti
    var t = (((i - stato.caroselloPos) % n) + n) % n;
    if (t > n / 2) t -= n;
    if (n % 2 === 0 && t === n / 2) t = p >= 0 ? -n / 2 : n / 2;
    return t;
  }
  var ultimoTrascinamento = 0;
  var voci = d.risposte.map(function (r, i) {
    var b = el("button", "oggetto");
    b.type = "button";
    var ic = el("span", "icona");
    ic.innerHTML = ICONE[r.icona].replace("<svg ", '<svg class="ic-vecchia" ') + (ICONE_ISO[r.icona] || "");
    b.appendChild(ic);
    b.appendChild(el("span", "etichetta", r.testo));
    b.addEventListener("click", function () {
      if (stato.bloccato || Date.now() - ultimoTrascinamento < 300) return; // dopo un trascinamento il clic non conta
      if (b._rel === 0) scegli(r.lettera, b);
      else if (!stato.inTransizione) scorri(b._rel > 0 ? 1 : -1); // il tocco su un laterale lo porta verso il centro
    });
    applica(b, relDi(i, 0));
    scena.appendChild(b);
    return b;
  });
  scena.classList.add("ferma"); // la prima posizione si imposta senza animazione
  var boxMirino = boxDa(voci[stato.caroselloPos].querySelector(".icona"), schermataO); // l'icona centrale è sempre nello stesso posto
  requestAnimationFrame(function () { requestAnimationFrame(function () { scena.classList.remove("ferma"); }); });
  muoviMirino(boxMirino, stato.caroselloPos);

  // Rotellina (un elemento per gesto) e tastiera: frecce = scorri, Invio/Spazio = conferma l'elemento centrale.
  // PUNTO DI AGGANCIO: più avanti collegate alla rotella/sensore fisico del totem.
  var memo = { acc: 0, ultima: 0 };
  function scorri(passo) {
    if (stato.bloccato || stato.inTransizione) return;
    stato.caroselloPos = (stato.caroselloPos + passo + n) % n;
    voci.forEach(function (b, i) {
      var vecchio = b._rel, nuovo = relDi(i, passo);
      if (Math.abs(nuovo - vecchio) > 1.5) { // l'oggetto che passa dietro lo schermo riparte dal lato opposto, invisibile
        b.style.transition = "none";
        applica(b, nuovo > vecchio ? vecchio + n : vecchio - n);
        void b.offsetWidth;
        b.style.transition = "";
      }
      applica(b, nuovo);
    });
    muoviMirino(boxMirino, stato.caroselloPos);
  }
  function confermaCentro() {
    var centro = scena.querySelector(".oggetto.centro");
    if (centro) scegli(d.risposte[stato.caroselloPos].lettera, centro);
  }
  // Trascinamento (mouse, trackpad, dito): ogni CAROSELLO_PASSO_PX_REL della larghezza = un oggetto (a sinistra = successivo)
  var trasc = null;
  area.addEventListener("pointerdown", function (e) {
    if (stato.bloccato || (e.pointerType === "mouse" && e.button !== 0)) return;
    trasc = { id: e.pointerId, x0: e.clientX, fatti: 0, muove: false };
  });
  area.addEventListener("pointermove", function (e) {
    if (!trasc || e.pointerId !== trasc.id) return;
    var dx = e.clientX - trasc.x0;
    if (!trasc.muove) {
      if (Math.abs(dx) < SLIDER_SOGLIA_PX) return;
      trasc.muove = true;
      try { area.setPointerCapture(e.pointerId); } catch (err) {}
    }
    ultimoTrascinamento = Date.now();
    var voluti = Math.round(-dx / (totem.clientWidth * CAROSELLO_PASSO_PX_REL));
    while (trasc.fatti < voluti) { scorri(1); trasc.fatti++; }
    while (trasc.fatti > voluti) { scorri(-1); trasc.fatti--; }
  });
  function fineTrasc(e) {
    if (!trasc || e.pointerId !== trasc.id) return;
    if (trasc.muove) ultimoTrascinamento = Date.now();
    trasc = null;
  }
  area.addEventListener("pointerup", fineTrasc);
  area.addEventListener("pointercancel", fineTrasc);
  registraManopola({
    area: area,
    scattiPerPasso: configRotella("scattiPerPassoOggetti", 1),
    passo: function (k) { for (var i = 0; i < Math.abs(k); i++) scorri(k > 0 ? 1 : -1); },
    clic: confermaCentro
  });
  function attivo() {
    if (area.isConnected) return true;
    document.removeEventListener("wheel", suRotella);
    document.removeEventListener("keydown", suTasto);
    return false;
  }
  function suRotella(e) {
    if (!attivo()) return;
    var p = passoRotella(e, memo);
    if (p) scorri(p);
  }
  function suTasto(e) {
    if (!attivo()) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); scorri(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); scorri(-1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); confermaCentro(); }
  }
  document.addEventListener("wheel", suRotella, { passive: true });
  document.addEventListener("keydown", suTasto);
}

// D2: slider a carte. La carta al centro è quella attiva; si conferma solo toccando la carta centrale
// (o con Invio/Spazio). Si scorre con trascinamento, rotellina (una carta per gesto), frecce o tocco su una carta laterale.
var SLIDER_PASSO_RELATIVO = 0.38; // trascinare di questa frazione della larghezza = una carta
var SLIDER_SOGLIA_PX = 10;        // sotto questa distanza un tocco è un clic, sopra è un trascinamento
var SLIDER_PAUSA_ROTELLA_MS = 250;
// Posizioni per distanza dal centro (-2..2), in cqw sullo schermo 1080 di larghezza (x = centro della carta,
// top = bordo superiore dalla cima dell'area dello slider).
var SLIDER_CHIAVI = {
  "-2": { x: -22, top: 50,   w: 36,   h: 90,   rot: -24, fs: 2.7, c: [217, 217, 217] },
  "-1": { x: 13,  top: 38.5, w: 38,   h: 92,   rot: -19, fs: 2.7, c: [217, 217, 217] },
  "0":  { x: 50,  top: 8.9,  w: 44.5, h: 95.2, rot: 0,   fs: 4.0, c: [232, 24, 26] },
  "1":  { x: 88,  top: 23.7, w: 38,   h: 92,   rot: 9,   fs: 2.7, c: [160, 68, 68] },
  "2":  { x: 122, top: 45,   w: 36,   h: 90,   rot: 14,  fs: 2.7, c: [160, 68, 68] }
};

// Tema verde-viola: la carta centrale e' molto piu' grande delle laterali; le carte finiscono tutte più o meno alla stessa altezza, sopra il tag <IN ATTESA...>
var SLIDER_CHIAVI_VV = {
  "-2": { x: -2,  top: 66, w: 30, h: 58, rot: -14, fs: 2.2 },
  "-1": { x: 14,  top: 56, w: 30, h: 68, rot: -12, fs: 2.4 },
  "0":  { x: 50,  top: 26.8, w: 52, h: 100, rot: 0,  fs: 4.4 },
  "1":  { x: 86,  top: 43.5, w: 30, h: 82, rot: 6,   fs: 2.4 },
  "2":  { x: 100, top: 59.5, w: 30, h: 66, rot: 8,   fs: 2.2 }
};

// Colori delle carte nel tema verde-viola: carta centrale verde acido, tutte le altre viola
var SLIDER_OPACITA_VIOLA = 0.8; // trasparenza delle carte viola (1 = piene, più basso = più trasparenti)
var SLIDER_OPACITA_VERDE = 0.9; // trasparenza della carta verde al centro
var SLIDER_COLORI_VV = { "-2": [106, 61, 240], "-1": [106, 61, 240], "0": [57, 240, 106], "1": [106, 61, 240], "2": [106, 61, 240] };

function mescola(a, b, t) { return a + (b - a) * t; }

function chiaveSlider(o) {
  var m = Math.max(-2, Math.min(2, o));
  var i = Math.floor(m), t = m - i;
  if (i >= 2) { i = 1; t = 1; }
  var TAB = TEMA_VV ? SLIDER_CHIAVI_VV : SLIDER_CHIAVI;
  var A = TAB[i], B = TAB[i + 1], r = {};
  ["x", "top", "w", "h", "rot", "fs"].forEach(function (k) { r[k] = mescola(A[k], B[k], t); });
  var CA = TEMA_VV ? SLIDER_COLORI_VV[i] : A.c, CB = TEMA_VV ? SLIDER_COLORI_VV[i + 1] : B.c;
  r.c = [0, 1, 2].map(function (k) { return Math.round(mescola(CA[k], CB[k], t)); });
  return r;
}

function costruisciSlider(area, d) {
  var n = d.risposte.length;
  var pos = 0;        // carta al centro (0 = A)
  var posVista = 0;   // posizione mostrata (frazionaria durante il trascinamento)
  var carte = [];
  var trascina = null;
  var ultimaRotella = 0;
  var muoviMirino = creaMirino(area.parentElement); // ritocco estetico: mirino sulla carta centrale (posizione fissa)
  function mirinoCarta() { muoviMirino(TEMA_VV ? { x: 24, y: 78.8, w: 52, h: 82 } : { x: 27.75, y: 88.9, w: 44.5, h: 84 }, pos); }

  function disegna() {
    carte.forEach(function (b, i) {
      var o = i - posVista;
      var k = chiaveSlider(o);
      b.style.left = (k.x - k.w / 2) + "cqw";
      b.style.top = k.top + "cqw";
      b.style.width = k.w + "cqw";
      b.style.height = k.h + "cqw";
      b.style.rotate = k.rot + "deg";
      b.style.fontSize = k.fs + "cqw";
      var vic = Math.round(o);
      // Tema verde-viola: il colore cambia di scatto (verde solo sulla carta al centro, viola le altre), senza sfumature intermedie tra viola e verde
      b.style.backgroundColor = TEMA_VV ? "rgba(" + SLIDER_COLORI_VV[vic === 0 ? 0 : 1].join(",") + "," + (vic === 0 ? SLIDER_OPACITA_VERDE : SLIDER_OPACITA_VIOLA) + ")" : "rgb(" + k.c.join(",") + ")";
      b.style.zIndex = String(100 - Math.round(Math.abs(o) * 10));
      var vicino = Math.round(o);
      b.style.color = TEMA_VV ? (vicino !== 0 ? "#fff" : "#000") : (vicino < 0 ? "#000" : "#fff");
      b.style.paddingLeft = (TEMA_VV ? (vicino < 0 ? 3 : vicino > 0 ? 7 : 4) : (vicino < 0 ? 5 : vicino > 0 ? 8 : 4)) + "cqw";
      b.style.paddingRight = (TEMA_VV ? (vicino < 0 ? 8 : vicino > 0 ? 3 : 4) : (vicino < 0 ? 9 : vicino > 0 ? 10 : 4)) + "cqw";
      var centro = vicino === 0;
      b.classList.toggle("centro", centro);
      b.tabIndex = centro ? 0 : -1;
      b.setAttribute("aria-hidden", Math.abs(vicino) > 1 ? "true" : "false");
    });
  }

  function vai(p) {
    var prima = pos;
    pos = Math.max(0, Math.min(n - 1, p));
    posVista = pos;
    disegna();
    if (pos !== prima) mirinoCarta();
  }

  function conferma() {
    if (stato.bloccato) return;
    scegli(d.risposte[pos].lettera, carte[pos]);
  }

  // Un tocco/clic su una carta: laterale = la porta al centro, centrale = conferma.
  function tocca(i) {
    if (stato.bloccato) return;
    if (i === pos) conferma();
    else vai(i);
  }

  registraManopola({
    area: area,
    scattiPerPasso: configRotella("scattiPerPassoValigia", 1),
    passo: function (k) { for (var i = 0; i < Math.abs(k); i++) vai(pos + (k > 0 ? 1 : -1)); },
    clic: conferma
  });
  d.risposte.forEach(function (r, i) {
    var b = el("button", "carta", r.testo);
    b.type = "button";
    b.dataset.indice = String(i);
    // Per tastiera/tecnologie assistive (detail 0): il mouse e il touch passano da pointerup.
    b.addEventListener("click", function (e) { if (e.detail === 0) tocca(i); });
    carte.push(b);
    area.appendChild(b);
  });
  disegna();
  mirinoCarta();

  area.addEventListener("pointerdown", function (e) {
    if (stato.bloccato || (e.pointerType === "mouse" && e.button !== 0)) return;
    var carta = e.target.closest(".carta");
    trascina = { id: e.pointerId, x0: e.clientX, pos0: pos, muove: false, carta: carta ? Number(carta.dataset.indice) : -1 };
  });
  area.addEventListener("pointermove", function (e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var dx = e.clientX - trascina.x0;
    if (!trascina.muove) {
      if (Math.abs(dx) < SLIDER_SOGLIA_PX) return;
      trascina.muove = true;
      area.classList.add("trascina");
      try { area.setPointerCapture(e.pointerId); } catch (err) {}
    }
    var passo = totem.clientWidth * SLIDER_PASSO_RELATIVO;
    posVista = Math.max(-0.35, Math.min(n - 1 + 0.35, trascina.pos0 - dx / passo));
    disegna();
  });
  function fine(e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var t = trascina;
    trascina = null;
    area.classList.remove("trascina");
    if (e.type === "pointercancel") { vai(t.pos0); return; }
    if (t.muove) {
      var dx = e.clientX - t.x0;
      var passo = totem.clientWidth * SLIDER_PASSO_RELATIVO;
      var dest = Math.round(posVista);
      if (dest === t.pos0 && Math.abs(dx) > passo * 0.2) dest = t.pos0 + (dx < 0 ? 1 : -1); // piccolo colpo = una carta
      vai(dest); // un trascinamento non conferma mai
    } else if (t.carta >= 0) {
      tocca(t.carta);
    }
  }
  area.addEventListener("pointerup", fine);
  area.addEventListener("pointercancel", fine);

  // Rotellina e tastiera sono sul documento: si tolgono da soli quando la domanda non c'è più.
  function attivo() {
    if (area.isConnected) return true;
    document.removeEventListener("wheel", suRotella);
    document.removeEventListener("keydown", suTasto);
    return false;
  }
  function suRotella(e) {
    if (!attivo() || stato.bloccato) return;
    var delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    var ora = Date.now();
    if (Math.abs(delta) < 4 || ora - ultimaRotella < SLIDER_PAUSA_ROTELLA_MS) return;
    ultimaRotella = ora;
    vai(pos + (delta > 0 ? 1 : -1));
  }
  function suTasto(e) {
    if (!attivo() || stato.bloccato) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); vai(pos - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); vai(pos + 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); conferma(); }
  }
  document.addEventListener("wheel", suRotella, { passive: true });
  document.addEventListener("keydown", suTasto);
}
function mostraRisultato() {
  var volo = !!stato.arrivoVolo; // arrivo dal viaggio del cervello (D3): niente dissolvenza del canvas, i colori si mescolano dopo
  stato.arrivoVolo = false;
  var nome, errore = null;
  try { nome = stato.forzaRisultato || calcolaRisultato(componiRisposte(stato.risposte)); } catch (e) { errore = e.message; }
  totem.innerHTML = "";
  var schermata = el("section", "schermata risultato");
  var palette = Object.assign({}, paletteArchetipo(errore ? "" : nome), CERVELLO3D.paletteRisultato);
  var accento = errore ? "#ffffff" : accentoArchetipo(nome);
  // Colori impostati prima di inserire la schermata nel DOM: nessun lampo durante la sfocatura.
  schermata.style.setProperty("--ris-sfondo", palette.sfondo);
  schermata.style.setProperty("--ris-acc", accento);

  // Il cervello 3D occupa tutta la pagina; sopra, una sfumatura scura in basso (leggibilità) e un'ombra leggera ai bordi.
  var cervello = el("div", "cervello");
  schermata.appendChild(cervello);
  schermata.appendChild(el("div", "ris-scrim"));

  var n = errore ? 0 : indiceArchetipo(nome), totale = Object.keys(ARCHETIPI).length;
  var due = function (v) { return ("0" + v).slice(-2); };
  function deco(classe, testo) { var d = el("span", "deco ris-micro " + classe, testo); d.setAttribute("aria-hidden", "true"); schermata.appendChild(d); return d; }
  deco("ris-tl", "ARCHETIPO");
  deco("ris-tr", n ? numeroRomano(n) : "—");
  deco("ris-tr2", "N 44.0634 E 12.5698");
  deco("ris-sx", "BRAIN-TEST // RISULTATO");
  // QR code in alto a destra: apre card.html con l'archetipo (si scarica la card dal telefono)
  if (!errore && window.qrcode && !stato.modoCard) {
    try {
      var qr = qrcode(0, "M");
      qr.addData(location.origin + location.pathname.replace(/[^\/]*$/, "") + "?card=" + encodeURIComponent(nome) + "&muto=1");
      qr.make();
      var qrBox = deco("ris-qr", "");
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 1, margin: 2, scalable: true });
      qrBox.setAttribute("title", "Scansiona per scaricare la tua card");
    } catch (e) { /* senza QR la card funziona lo stesso */ }
  }
  deco("ris-dx", "SYS 0x34");

  var fondo = el("div", "ris-fondo");
  if (errore) {
    fondo.appendChild(el("h1", "nome errore", "Errore"));
    fondo.appendChild(el("p", "descrizione", errore));
  } else {
    fondo.appendChild(el("h1", "nome", nomeArchetipo(nome))); // "nome" è la chiave della matrice
    var desc = descrizioneArchetipo(nome);
    if (desc) fondo.appendChild(el("p", "descrizione", desc));
  }
  var anelli = el("div", "deco ris-anelli");
  anelli.setAttribute("aria-hidden", "true");
  for (var k = 1; k <= totale; k++) anelli.appendChild(el("i", k === n ? "acceso" : ""));
  fondo.appendChild(anelli);
  var riga = el("div", "ris-riga");
  var riprova = el("button", "riprova", stato.modoCard ? "SCARICA" : "RIPROVA");
  riprova.type = "button";
  riprova.addEventListener("click", function () { if (stato.modoCard) scaricaCard(nome); else riprovaTest(); });
  riga.appendChild(riprova);
  if (n) {
    var num = el("div", "ris-num");
    num.setAttribute("aria-hidden", "true");
    num.appendChild(el("b", null, due(n)));
    num.appendChild(el("small", null, "/" + due(totale)));
    riga.appendChild(num);
  }
  fondo.appendChild(riga);
  schermata.appendChild(fondo);
  registraManopola({ area: riprova, clic: function () { if (stato.modoCard) scaricaCard(nome); else riprovaTest(); } }); // la rotella: clic = RIPROVA
  totem.appendChild(schermata);
  if (!stato.modoCard) armaTimerRisultato(); // dopo RISULTATO_INATTIVO_MS senza tocchi si torna all'idle (non sul telefono)
  if (window.Musica) Musica.risultato(errore ? null : id3dArchetipo(nome)); // variazione musicale dell'archetipo (dati/musica.js)
  adattaTitolo(fondo.querySelector(".nome"));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (schermata.isConnected) adattaTitolo(fondo.querySelector(".nome")); });
  // Con il 3D lo sfondo diventa il colore dell'archetipo scurito e i fili prendono la sua tinta (paletteArchetipo, dati/archetipi.js)
  if (volo && !errore && window.Cervello3D && window.Cervello3D.stato === "pronto") {
    // Suspense in 3 tempi dopo l'arrivo: 1) si colora lo sfondo, 2) il cervello prende colori e tratti dell'archetipo, 3) entrano le scritte.
    var T = { sfondo: 1500, pausa: 400, cervello: 1800, pausaTesti: 500 }; // millisecondi
    var arrivo = Object.assign({}, CERVELLO3D.paletteIdle, { riempimento: palette.riempimento, spostaSu: palette.spostaSu });
    var C3 = window.Cervello3D;
    montaCervello(cervello, arrivo, [cervello], null, { continua: true }); // ancora senza archetipo: i suoi tratti arrivano al tempo 2
    segnaCon3d(cervello, true);
    schermata.style.setProperty("--ris-sfondo", arrivo.sfondo);
    schermata.style.setProperty("--ris-ritardo-testi", (T.sfondo + T.pausa + T.cervello + T.pausaTesti) + "ms");
    schermata.classList.add("dopo-volo");
    C3.sfumaPalette({ a: arrivo.a, b: arrivo.b, accento: arrivo.accento, sfondo: palette.sfondo }, T.sfondo); // tempo 1: solo lo sfondo
    setTimeout(function () { if (schermata.isConnected) schermata.style.setProperty("--ris-sfondo", palette.sfondo); }, T.sfondo / 2);
    setTimeout(function () { // tempo 2: il cervello diventa quello dell'archetipo
      if (!schermata.isConnected) return;
      C3.sfumaPalette(palette, T.cervello);
      C3.impostaArchetipo(id3dArchetipo(nome));
    }, T.sfondo + T.pausa);
  } else {
    montaCervello(cervello, palette, [cervello], errore ? null : id3dArchetipo(nome));
  }
}
// Il titolo sta su una riga sola: parte dalla misura massima (--ris-titolo) e si rimpicciolisce finché entra nella larghezza.
function adattaTitolo(h) {
  if (!h || !h.isConnected) return;
  h.style.fontSize = "";
  var max = h.clientWidth;
  if (max > 0 && h.scrollWidth > max) {
    var base = parseFloat(getComputedStyle(h).fontSize);
    h.style.fontSize = (base * max / h.scrollWidth * 0.99) + "px";
  }
}

ricomincia();
// Salva la card com'è a schermo come immagine PNG (usata dal telefono, aperto dal QR code della card: modalità ?card=).
function scaricaCard(nome) {
  var btn = totem.querySelector(".riprova"), canvas = totem.querySelector("canvas.cervello3d-canvas"), img = null;
  if (!window.htmlToImage || (btn && btn.disabled)) return;
  if (btn) { btn.disabled = true; btn.style.visibility = "hidden"; }
  var pronto = Promise.resolve();
  var C3 = window.Cervello3D;
  if (canvas && C3 && C3.fotogramma) {
    var url = C3.fotogramma();
    if (url) { // il canvas 3D non si copia da solo: lo si sostituisce un attimo con una sua foto
      img = new Image(); img.src = url; img.className = canvas.className; img.style.cssText = canvas.style.cssText;
      canvas.parentNode.insertBefore(img, canvas); canvas.style.visibility = "hidden";
      pronto = img.decode ? img.decode().catch(function () {}) : Promise.resolve();
    }
  }
  function ripristina() {
    if (img) img.remove();
    if (canvas) canvas.style.visibility = "";
    if (btn) { btn.disabled = false; btn.style.visibility = ""; }
  }
  pronto.then(function () {
    return htmlToImage.toPng(totem, { pixelRatio: 2, cacheBust: false });
  }).then(function (dataUrl) {
    ripristina();
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = "brain-test-" + String(nomeArchetipo(nome)).toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png";
    document.body.appendChild(a); a.click(); a.remove();
  }).catch(function (e) { ripristina(); console.warn("Salvataggio della card non riuscito:", e && e.message ? e.message : e); });
}
// Solo per le prove: ?risultato=Nerd (chiave della matrice o nome mostrato, es. Smanettone) apre subito la carta di quell'archetipo.
// Non cambia il calcolo del risultato; RIPROVA torna all'idle normale.
(function () {
  var sp = new URLSearchParams(location.search);
  var q = sp.get("risultato") || sp.get("card");
  if (!q) return;
  if (sp.get("card")) stato.modoCard = true; // dal QR code: card fissa con pulsante SCARICA, niente ritorno automatico all'idle
  var chiave = Object.keys(ARCHETIPI).filter(function (k) { return k.toLowerCase() === q.toLowerCase() || (ARCHETIPI[k].nome || "").toLowerCase() === q.toLowerCase(); })[0];
  if (!chiave) return;
  stato.forzaRisultato = chiave;
  stato.fase = "test";
  stato.accettaDa = Date.now() + 900;
  mostraRisultato();
})();
