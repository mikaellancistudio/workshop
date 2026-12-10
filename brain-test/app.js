// Navigazione tra le schermate: idle, 4 domande, risultato (RIPROVA torna all'idle).
var RITARDO_MS = 300;
var totem = document.getElementById("totem");
var ATTESA_MS = 400; // dopo l'avvio (o il ritorno all'idle) si ignorano i tocchi per questo tempo
var stato = { fase: "idle", indice: 0, risposte: {}, bloccato: false, caroselloPos: 0, accettaDa: 0 };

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
  mostraIdle();
}

// PUNTO DI AGGANCIO: avvia il test (idle -> domanda 1).
// Oggi lo chiamano clic, tasti e rotellina del mouse; in futuro lo chiamerà il sensore della rotella.
// Parte una sola volta: finché non si torna in idle, le altre chiamate sono ignorate.
function avviaTest() {
  if (stato.fase !== "idle" || Date.now() < stato.accettaDa) return;
  stato.fase = "test";
  stato.indice = 0;
  stato.risposte = {};
  stato.bloccato = false;
  stato.caroselloPos = 0;
  stato.accettaDa = Date.now() + ATTESA_MS; // il gesto che avvia non deve scegliere una risposta
  mostraDomanda();
}

document.addEventListener("click", function () { avviaTest(); });
document.addEventListener("wheel", function () { avviaTest(); }, { passive: true });
document.addEventListener("keydown", function (e) {
  if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
    e.preventDefault();
    avviaTest();
  }
});

function scegli(lettera, bottone) {
  if (stato.fase !== "test" || stato.bloccato || Date.now() < stato.accettaDa) return;
  stato.bloccato = true;
  stato.risposte[DOMANDE[stato.indice].id] = lettera; // per id di domanda
  var area = totem.querySelector(".risposte");
  area.classList.add("ha-scelta");
  bottone.classList.add("scelta");
  setTimeout(function () {
    stato.indice += 1;
    stato.bloccato = false;
    if (stato.indice < DOMANDE.length) mostraDomanda();
    else mostraRisultato();
  }, RITARDO_MS);
}

function mostraIdle() {
  totem.innerHTML = "";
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
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8v66M14 44l36 38 36-38" fill="none" stroke="#000" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  schermata.appendChild(freccia);
  totem.appendChild(schermata);
}

function mostraDomanda() {
  var d = DOMANDE[stato.indice];
  totem.innerHTML = "";
  var schermata = el("section", "schermata domanda");
  schermata.appendChild(el("div", "progresso", (stato.indice + 1) + "/" + DOMANDE.length));
  schermata.appendChild(el("h1", "titolo", d.testo));
  var area = el("div", "risposte " + d.tipo);
  schermata.appendChild(area);
  totem.appendChild(schermata);
  if (d.tipo === "carosello") costruisciCarosello(area, d);
  else costruisciElenco(area, d);
}

function costruisciElenco(area, d) {
  d.risposte.forEach(function (r) {
    var b = el("button", "opzione", r.testo);
    b.type = "button";
    b.addEventListener("click", function () { scegli(r.lettera, b); });
    area.appendChild(b);
  });
}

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
      b.appendChild(el("span", "forma " + r.forma));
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

function mostraRisultato() {
  var nome, errore = null;
  try { nome = calcolaRisultato(componiRisposte(stato.risposte)); } catch (e) { errore = e.message; }
  totem.innerHTML = "";
  var schermata = el("section", "schermata risultato");
  var card = el("div", "card");
  var cervello = el("div", "cervello");
  cervello.innerHTML = CERVELLO_SVG;
  card.appendChild(cervello);
  if (errore) {
    card.appendChild(el("h1", "nome errore", "Errore"));
    card.appendChild(el("p", "descrizione", errore));
  } else {
    card.appendChild(el("h1", "nome", nome));
    card.appendChild(el("p", "descrizione", "Descrizione in arrivo"));
  }
  schermata.appendChild(card);
  var riprova = el("button", "riprova", "RIPROVA");
  riprova.type = "button";
  riprova.addEventListener("click", ricomincia);
  schermata.appendChild(riprova);
  totem.appendChild(schermata);
}

ricomincia();
