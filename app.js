// Navigazione tra le schermate: 4 domande, poi il risultato.
var RITARDO_MS = 300;
var totem = document.getElementById("totem");
var stato = { indice: 0, risposte: [], bloccato: false, caroselloPos: 0 };

function el(tag, classe, testo) {
  var e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
}

function ricomincia() {
  stato.indice = 0;
  stato.risposte = [];
  stato.bloccato = false;
  stato.caroselloPos = 0;
  mostraDomanda();
}

function scegli(lettera, bottone) {
  if (stato.bloccato) return;
  stato.bloccato = true;
  stato.risposte[stato.indice] = lettera;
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
  '<g fill="#f4a3c0" stroke="#c9487a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M100 20c-8-12-30-14-42-4-14-2-28 10-26 26-12 8-14 26-4 36-6 14 4 30 20 32 8 14 30 16 40 4"/>' +
  '<path d="M100 20c8-12 30-14 42-4 14-2 28 10 26 26 12 8 14 26 4 36 6 14-4 30-20 32-8 14-30 16-40 4"/>' +
  '<path d="M100 20v124" fill="none"/>' +
  '</g>' +
  '<g fill="none" stroke="#c9487a" stroke-width="4" stroke-linecap="round">' +
  '<path d="M60 56c10 0 16 8 14 18M48 96c12-2 20 4 20 14M140 56c-10 0-16 8-14 18M152 96c-12-2-20 4-20 14"/>' +
  '</g></svg>';

function mostraRisultato() {
  var nome, errore = null;
  try { nome = calcolaRisultato(stato.risposte); } catch (e) { errore = e.message; }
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
