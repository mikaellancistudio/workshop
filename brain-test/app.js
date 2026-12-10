// Navigazione tra le schermate: idle, 4 domande, risultato (RIPROVA torna all'idle).
var RITARDO_MS = 300;
var totem = document.getElementById("totem");
var ATTESA_MS = 400; // dopo l'avvio (o il ritorno all'idle) si ignorano i tocchi per questo tempo
var stato = { fase: "idle", indice: 0, risposte: {}, bloccato: false, caroselloPos: 0, accettaDa: 0, inTransizione: false };
var USCITA_MS = 250;  // la schermata che esce sfuma e si sfoca
var ENTRATA_MS = 300; // quella che entra parte sfocata e si mette a fuoco (totale ~550 ms)

// Transizione speciale cartella (D1) -> valigia: la cartella si apre come uno sportello e la telecamera ci entra dentro.
// Tutti i parametri da regolare sono qui (durate in ms, tempo totale ~2 secondi). Le altre transizioni restano con la sfocatura.
var TRANSIZIONE_CARTELLA = {
  numeroMs: 150,      // il numero resta visibile questo tempo dopo la conferma, poi sfuma
  aperturaMs: 600,    // apertura dello sportello (rotazione 3D attorno al bordo SUPERIORE: il bordo basso si alza verso chi guarda)
  angolo: 100,        // gradi di apertura dello sportello (cerniera in alto, rotateX; oltre 90 lo sportello sparisce di taglio)
  prospettiva: 150,   // profondità 3D dell'apertura (in cqw: più piccolo = prospettiva più forte)
  zoomMs: 800,        // ingresso della telecamera (accelera)
  zoomScala: 16,      // ingrandimento finale verso il centro dell'apertura (12-20)
  zoomCurva: "cubic-bezier(.6, 0, .9, .5)", // easing dello zoom
  comparsaMs: 400     // la schermata successiva compare dal buio (dissolvenza + messa a fuoco)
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
  stato.fase = "idle";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS;
  cambiaSchermata(mostraIdle);
}

// PUNTO DI AGGANCIO: avvia il test (idle -> domanda 1).
// Oggi lo chiamano clic, tasti e rotellina del mouse; in futuro lo chiamerà il sensore della rotella.
// Parte una sola volta: finché non si torna in idle, le altre chiamate sono ignorate.
function avviaTest() {
  if (stato.fase !== "idle" || stato.inTransizione || Date.now() < stato.accettaDa) return;
  stato.fase = "test";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS; // il gesto che avvia non deve scegliere una risposta
  cambiaSchermata(mostraDomanda);
}

document.addEventListener("click", function () { avviaTest(); });
document.addEventListener("wheel", function () { avviaTest(); }, { passive: true });
document.addEventListener("keydown", function (e) {
  if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
    e.preventDefault();
    avviaTest();
  }
});

function riduceMovimento() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// "animazione" (facoltativa): funzione(schermata, bottone, fine) che sostituisce il cambio schermata con sfocatura.
// Con prefers-reduced-motion si usa sempre la sfocatura normale.
function scegli(lettera, bottone, animazione) {
  if (stato.fase !== "test" || stato.bloccato || stato.inTransizione || Date.now() < stato.accettaDa) return;
  stato.bloccato = true;
  stato.risposte[DOMANDE[stato.indice].id] = lettera; // per id di domanda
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

// Cervello 3D (cervello3d/index.js, caricato dopo): finché non è pronto, o se non funziona, resta il cervello SVG.
// "zona" contiene l'SVG; quando il 3D è pronto il canvas viene spostato lì dentro (stesso canvas per tutte le schermate).
// "bersagli" sono gli elementi che prendono il colore di fondo scuro della palette quando il 3D è attivo.
function montaCervello(zona, palette, bersagli) {
  zona.classList.add("zona-3d");
  zona._palette = palette;
  zona._bersagli = bersagli || [];
  var C = window.Cervello3D;
  if (C && C.stato === "pronto" && C.montaIn(zona, palette)) segnaCon3d(zona);
}
function segnaCon3d(zona) {
  zona.classList.add("con-3d");
  var s = zona.closest(".schermata");
  if (s) s.classList.add("con-3d");
  zona._bersagli.forEach(function (b) { b.style.backgroundColor = zona._palette.sfondo; });
}
window.addEventListener("cervello3d-pronto", function () {
  var zona = document.querySelector(".zona-3d:not(.con-3d)");
  if (zona && window.Cervello3D.montaIn(zona, zona._palette)) segnaCon3d(zona);
});

function mostraIdle() {
  totem.innerHTML = "";
  if (window.Cervello3D) window.Cervello3D.fermaAnimazione();
  var schermata = el("section", "schermata idle");
  var cervello = el("div", "cervello");
  cervello.innerHTML = CERVELLO_SVG;
  schermata.appendChild(cervello);
  var testi = el("div", "idle-testi");
  testi.appendChild(el("h1", "idle-titolo", "SCOPRI CHE STUDENTE SEI"));
  testi.appendChild(el("p", "idle-sotto", "gira la rotella"));
  schermata.appendChild(testi);
  var freccia = el("div", "idle-freccia");
  freccia.innerHTML =
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v66M14 44l36 38 36-38" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  schermata.appendChild(freccia);
  totem.appendChild(schermata);
  montaCervello(cervello, CERVELLO3D.paletteIdle, [cervello]); // dopo l'inserimento nella pagina: serve la misura della zona
}

function mostraDomanda() {
  var d = DOMANDE[stato.indice];
  totem.innerHTML = "";
  if (window.Cervello3D) window.Cervello3D.fermaAnimazione(); // nelle domande il cervello non si vede: l'animazione si ferma
  var schermata = el("section", "schermata domanda");
  schermata.appendChild(el("div", "progresso", (stato.indice + 1) + "/" + DOMANDE.length));
  schermata.appendChild(el("h1", "titolo", d.testo));
  var area = el("div", "risposte " + d.tipo);
  schermata.appendChild(area);
  totem.appendChild(schermata);
  if (d.tipo === "cartella") costruisciCartella(area, d);
  else if (d.tipo === "carosello") costruisciCarosello(area, d);
  else if (d.tipo === "slider") costruisciSlider(area, d);
  else if (d.tipo === "cerchi") costruisciCerchi(area, d);
  else costruisciElenco(area, d);
}

// Cartella -> schermata successiva: apertura a sportello, ingresso della telecamera (zoom), comparsa dal buio.
// "fine" costruisce la schermata successiva (non cambia i dati: la risposta è già registrata da scegli).
function transizioneCartella(schermata, btn, fine) {
  var T = TRANSIZIONE_CARTELLA;
  var numero = btn.querySelector(".cartella-numero");
  stato.inTransizione = true;
  schermata.classList.add("tr-cartella");
  var interno = el("div", "cartella-interno"); // interno scuro, sotto lo sportello
  btn.parentNode.insertBefore(interno, btn);
  setTimeout(function () {
    numero.style.transition = "opacity " + T.numeroMs + "ms linear";
    numero.style.opacity = "0";
    btn.classList.add("sportello");
    btn.style.transition = "transform " + T.aperturaMs + "ms ease-in-out";
    void btn.offsetWidth;
    btn.style.transform = "perspective(" + T.prospettiva + "cqw) rotateX(" + T.angolo + "deg)";
  }, T.numeroMs);
  setTimeout(function () {
    schermata.style.transition = "transform " + T.zoomMs + "ms " + T.zoomCurva;
    void schermata.offsetWidth;
    schermata.style.transform = "scale(" + T.zoomScala + ")";
  }, T.numeroMs + T.aperturaMs);
  setTimeout(function () {
    fine();
    var nuova = totem.firstElementChild;
    if (nuova) {
      nuova.style.setProperty("--tr-comparsa", T.comparsaMs + "ms");
      nuova.classList.add("entra-buio");
    }
    stato.accettaDa = Math.max(stato.accettaDa, Date.now() + T.comparsaMs + 100);
    setTimeout(function () {
      if (nuova) nuova.classList.remove("entra-buio");
      stato.inTransizione = false;
    }, T.comparsaMs);
  }, T.numeroMs + T.aperturaMs + T.zoomMs);
}

// D1: una cartella con un numero (min..max) che si fa crescere/calare scorrendo. Si conferma toccando la cartella
// (senza trascinare) o con Invio/Spazio. Il numero diventa la lettera tramite le fasce in domande.js.
var CARTELLA_PX_PER_UNITA = 1.7;   // trascinando: 1 unità ogni 1,7% della larghezza (~18 px su 1080: 0->50 in ~900 px)
var CARTELLA_SOGLIA_PX = 10;       // sotto questa distanza un tocco è un clic, sopra è un trascinamento
var CARTELLA_ROTELLA = 40;         // |deltaY| da cui un singolo scatto vale una unità; sotto si accumula (trackpad)

function costruisciCartella(area, d) {
  var valore = d.min;
  var accumulo = 0;
  var trascina = null;
  var btn = el("button", "cartella-btn");
  btn.type = "button";
  btn.setAttribute("aria-label", "Numero di schede aperte");
  var numero = el("span", "cartella-numero", String(valore));
  btn.appendChild(numero);
  area.appendChild(btn);
  var schermata = area.parentElement;
  schermata.classList.add("con-cartella");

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
  }

  function conferma() {
    if (stato.bloccato) return;
    scegli(letteraDaValore(d.fasce, valore), btn, transizioneCartella);
  }
  // Per tastiera/tecnologie assistive (detail 0); mouse e touch passano da pointerup.
  btn.addEventListener("click", function (e) { if (e.detail === 0) conferma(); });

  schermata.addEventListener("pointerdown", function (e) {
    if (stato.bloccato || (e.pointerType === "mouse" && e.button !== 0)) return;
    trascina = { id: e.pointerId, y0: e.clientY, v0: valore, muove: false, suCartella: !!e.target.closest(".cartella-btn") };
  });
  schermata.addEventListener("pointermove", function (e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var dy = trascina.y0 - e.clientY; // verso l'alto = aumenta
    if (!trascina.muove) {
      if (Math.abs(dy) < CARTELLA_SOGLIA_PX) return;
      trascina.muove = true;
      try { schermata.setPointerCapture(e.pointerId); } catch (err) {}
    }
    var px = totem.clientWidth * CARTELLA_PX_PER_UNITA / 100;
    cambiaValore(trascina.v0 + Math.round(dy / px) - valore);
  });
  function fine(e) {
    if (!trascina || e.pointerId !== trascina.id) return;
    var t = trascina;
    trascina = null;
    if (e.type === "pointerup" && !t.muove && t.suCartella) conferma(); // un trascinamento non conferma mai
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
    if (Math.abs(dy) >= CARTELLA_ROTELLA) { accumulo = 0; cambiaValore(dy < 0 ? 1 : -1); return; } // scatto = 1
    accumulo += dy; // trackpad: piccoli movimenti che si sommano
    if (Math.abs(accumulo) >= CARTELLA_ROTELLA) { cambiaValore(accumulo < 0 ? 1 : -1); accumulo = 0; }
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

// D3: cerchi del superpotere "a rotella". Un cerchio è sempre evidenziato (all'inizio il primo, A).
// Rotella giù / frecce giù-destra = cerchio successivo, su / sinistra = precedente (giro circolare).
// Invio/Spazio confermano l'evidenziato (come la pressione della rotella fisica). Il tocco su un cerchio lo evidenzia e conferma.
function costruisciCerchi(area, d) {
  var n = d.risposte.length;
  var sel = 0;
  var memo = { acc: 0, ultima: 0 };
  var bottoni = d.risposte.map(function (r, i) {
    var b = el("button", "opzione", r.testo);
    b.type = "button";
    b.addEventListener("click", function () { sel = i; mostraSelezione(); confermaSelezione(); });
    area.appendChild(b);
    return b;
  });

  function mostraSelezione() {
    bottoni.forEach(function (b, i) { b.classList.toggle("evidenziato", i === sel); });
  }

  // PUNTO DI AGGANCIO: più avanti sarà collegata alla rotella/sensore fisico del totem (girare = muoviSelezione(+1 / -1)).
  function muoviSelezione(passo) {
    if (stato.bloccato || stato.inTransizione) return;
    sel = (sel + passo + n) % n;
    mostraSelezione();
  }

  // PUNTO DI AGGANCIO: più avanti sarà collegata alla pressione della rotella fisica del totem.
  function confermaSelezione() {
    scegli(d.risposte[sel].lettera, bottoni[sel]);
  }

  mostraSelezione();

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
(function () {
  var testa = '<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">';
  ICONE.pc = testa + '<rect x="8" y="10" width="48" height="32" rx="3"/><path d="M22 54h20M32 42v12"/></svg>';
  ICONE.cassa = testa + '<rect x="16" y="6" width="32" height="52" rx="5"/><circle cx="32" cy="38" r="11"/><circle cx="32" cy="38" r="3"/><circle cx="32" cy="17" r="3.5"/></svg>';
  ICONE.agenda = testa + '<rect x="16" y="7" width="34" height="50" rx="3"/><path d="M10 16h12M10 26h12M10 36h12M10 46h12M28 18h16M28 28h16"/></svg>';
  ICONE.coltellino = testa + '<rect x="6" y="34" width="52" height="15" rx="7.5"/><path d="M12 34L34 8q3-3 6 0l2 3-17 23M46 38.5v6M43 41.5h6"/><circle cx="13" cy="41.5" r="1.6"/></svg>';
})();

function costruisciCarosello(area, d) {
  var n = d.risposte.length;
  var freccia = function (testo, passo, nome) {
    var f = el("button", "freccia", testo);
    f.type = "button";
    f.setAttribute("aria-label", nome);
    f.addEventListener("click", function () {
      if (stato.bloccato) return;
      stato.caroselloPos = (stato.caroselloPos + passo + n) % n;
      disegna();
    });
    return f;
  };
  var scena = el("div", "scena");
  area.appendChild(freccia("<", -1, "Precedente"));
  area.appendChild(scena);
  area.appendChild(freccia(">", 1, "Successiva"));

  function disegna() {
    scena.innerHTML = "";
    [-1, 0, 1].forEach(function (off) {
      var r = d.risposte[(stato.caroselloPos + off + n) % n];
      var b = el("button", "oggetto " + (off === 0 ? "centro" : "lato"));
      b.type = "button";
      var ic = el("span", "icona");
      ic.innerHTML = ICONE[r.icona];
      b.appendChild(ic);
      b.appendChild(el("span", "etichetta", r.testo));
      b.addEventListener("click", function () {
        if (off === 0) scegli(r.lettera, b);
        else if (!stato.bloccato) {
          stato.caroselloPos = (stato.caroselloPos + off + n) % n;
          disegna();
        }
      });
      scena.appendChild(b);
    });
  }
  disegna();

  // Rotellina (un elemento per gesto) e tastiera: frecce = scorri, Invio/Spazio = conferma l'elemento centrale.
  // PUNTO DI AGGANCIO: più avanti collegate alla rotella/sensore fisico del totem.
  var memo = { acc: 0, ultima: 0 };
  function scorri(passo) {
    if (stato.bloccato || stato.inTransizione) return;
    stato.caroselloPos = (stato.caroselloPos + passo + n) % n;
    disegna();
  }
  function confermaCentro() {
    var centro = scena.querySelector(".oggetto.centro");
    if (centro) scegli(d.risposte[stato.caroselloPos].lettera, centro);
  }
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

function mescola(a, b, t) { return a + (b - a) * t; }

function chiaveSlider(o) {
  var m = Math.max(-2, Math.min(2, o));
  var i = Math.floor(m), t = m - i;
  if (i >= 2) { i = 1; t = 1; }
  var A = SLIDER_CHIAVI[i], B = SLIDER_CHIAVI[i + 1], r = {};
  ["x", "top", "w", "h", "rot", "fs"].forEach(function (k) { r[k] = mescola(A[k], B[k], t); });
  r.c = [0, 1, 2].map(function (k) { return Math.round(mescola(A.c[k], B.c[k], t)); });
  return r;
}

function costruisciSlider(area, d) {
  var n = d.risposte.length;
  var pos = 0;        // carta al centro (0 = A)
  var posVista = 0;   // posizione mostrata (frazionaria durante il trascinamento)
  var carte = [];
  var trascina = null;
  var ultimaRotella = 0;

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
      b.style.backgroundColor = "rgb(" + k.c.join(",") + ")";
      b.style.zIndex = String(100 - Math.round(Math.abs(o) * 10));
      var vicino = Math.round(o);
      b.style.color = vicino < 0 ? "#000" : "#fff";
      b.style.paddingLeft = (vicino < 0 ? 5 : vicino > 0 ? 8 : 4) + "cqw";
      b.style.paddingRight = (vicino < 0 ? 9 : vicino > 0 ? 10 : 4) + "cqw";
      var centro = vicino === 0;
      b.classList.toggle("centro", centro);
      b.tabIndex = centro ? 0 : -1;
      b.setAttribute("aria-hidden", Math.abs(vicino) > 1 ? "true" : "false");
    });
  }

  function vai(p) {
    pos = Math.max(0, Math.min(n - 1, p));
    posVista = pos;
    disegna();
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

var CERVELLO_SVG =
  '<svg viewBox="0 0 200 160" role="img" aria-label="Cervello">' +
  '<g fill="#F8B4CF" stroke="#C0507A" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M100 20c-8-12-30-14-42-4-14-2-28 10-26 26-12 8-14 26-4 36-6 14 4 30 20 32 8 14 30 16 40 4"/>' +
  '<path d="M100 20c8-12 30-14 42-4 14-2 28 10 26 26 12 8 14 26 4 36 6 14-4 30-20 32-8 14-30 16-40 4"/>' +
  '<path d="M100 20v124" fill="none"/>' +
  '</g>' +
  '<g fill="none" stroke="#C0507A" stroke-width="4" stroke-linecap="round">' +
  '<path d="M60 56c10 0 16 8 14 18M48 96c12-2 20 4 20 14M140 56c-10 0-16 8-14 18M152 96c-12-2-20 4-20 14"/>' +
  '</g></svg>';

var LENTE_SVG = '<svg viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true"><path d="M1 9Q50 -4.5 99 9Q50 22.5 1 9Z"/></svg>';

function mostraRisultato() {
  var nome, errore = null;
  try { nome = calcolaRisultato(componiRisposte(stato.risposte)); } catch (e) { errore = e.message; }
  totem.innerHTML = "";
  var schermata = el("section", "schermata risultato");
  var card = el("div", "card");
  var zona = el("div", "zona-colore");
  // Il colore è impostato prima di inserire la schermata nel DOM: nessun lampo durante la sfocatura.
  var colore = errore ? COLORE_RISERVA : coloreArchetipo(nome);
  zona.style.backgroundColor = colore;
  card.style.backgroundColor = colore; // dietro la zona bianca curva

  var cervello = el("div", "cervello");
  cervello.innerHTML = CERVELLO_SVG;
  zona.appendChild(cervello);
  card.appendChild(zona);
  var testi = el("div", "card-testi");
  // "Lente" (due archi con contorno sottile) a cavallo del bordo curvo, con il nome dentro.
  var lente = el("div", "lente");
  lente.innerHTML = LENTE_SVG;
  testi.appendChild(lente);
  if (errore) {
    lente.appendChild(el("h1", "nome errore", "Errore"));
    testi.appendChild(el("p", "descrizione", errore));
  } else {
    lente.appendChild(el("h1", "nome", nomeArchetipo(nome))); // "nome" è la chiave della matrice
    var desc = descrizioneArchetipo(nome);
    if (desc) testi.appendChild(el("p", "descrizione", desc));
  }
  card.appendChild(testi);
  schermata.appendChild(card);
  var riprova = el("button", "riprova", "RIPROVA");
  riprova.type = "button";
  riprova.addEventListener("click", function () { if (!stato.inTransizione) ricomincia(); });
  schermata.appendChild(riprova);
  totem.appendChild(schermata);
  // Con il 3D lo sfondo diventa il colore dell'archetipo scurito e i fili prendono la sua tinta (paletteArchetipo, dati/archetipi.js)
  montaCervello(cervello, paletteArchetipo(errore ? "" : nome), [zona, card]);
}

ricomincia();
