// Verifica la matrice e la funzione di calcolo del sito. Uso: node strumenti/verifica.cjs
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const radice = path.join(__dirname, "..");

const righe = fs.readFileSync(path.join(radice, "dati", "matrice-originale.csv"), "utf8")
  .split(/\r?\n/).filter((r) => r.trim() !== "");
righe.shift();
const dati = righe.map((r) => r.split(",").map((x) => x.trim()));

const ARCH = ["Precisino","Studioso","Creativo","Ribelle","Caotico","Minimalista","Nerd","Impulsivo","Presentatore","Multitasking"];
let errori = 0;
const ko = (m) => { errori++; console.log("ERRORE: " + m); };

console.log("Righe dati: " + dati.length + (dati.length === 500 ? " (ok)" : " (ATTESE 500)"));
if (dati.length !== 500) errori++;
const chiavi = new Set(dati.map((c) => c.slice(0, 4).join("-")));
console.log("Combinazioni uniche: " + chiavi.size);
if (chiavi.size !== 500) ko("combinazioni non uniche");
const mancanti = [];
for (const a of "ABCDE") for (const b of "ABCDE") for (const c of "ABCDE") for (const d of "ABCD")
  if (!chiavi.has([a,b,c,d].join("-"))) mancanti.push([a,b,c,d].join("-"));
console.log("Combinazioni mancanti: " + mancanti.length);
if (mancanti.length) ko("mancano: " + mancanti.join(" "));
const trovati = new Set(dati.map((c) => c[4]));
const estranei = [...trovati].filter((x) => !ARCH.includes(x));
console.log("Archetipi estranei: " + (estranei.length ? estranei.join(",") : "nessuno"));
if (estranei.length) ko("archetipi non previsti");
const assenti = ARCH.filter((x) => !trovati.has(x));
console.log("Archetipi assenti: " + (assenti.length ? assenti.join(",") : "nessuno (tutti e 10 presenti)"));
if (assenti.length) ko("archetipi mai presenti");

// Carica gli stessi script del sito (matrice.js + logica.js) in un contesto isolato.
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(radice, "dati", "matrice.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(radice, "logica.js"), "utf8"), ctx);
let giusti = 0;
for (const c of dati) {
  let r;
  try { r = ctx.calcolaRisultato(c.slice(0, 4)); } catch (e) { r = "ECCEZIONE " + e.message; }
  if (r === c[4]) giusti++; else ko(c.slice(0, 4).join("-") + ": sito=" + r + " csv=" + c[4]);
}
console.log("Funzione di calcolo del sito: " + giusti + "/" + dati.length + " corretti");

// Simula l'app: risposte in ordine di visualizzazione -> per id -> D1..D4 -> risultato.
vm.runInContext(fs.readFileSync(path.join(radice, "domande.js"), "utf8"), ctx);
const ordine = vm.runInContext("DOMANDE.map(function (d) { return d.id; })", ctx);
console.log("Ordine di visualizzazione (id): " + ordine.join(", "));
if (ordine.join() !== "D4,D1,D2,D3") ko("ordine domande inatteso");
let giustiOrd = 0;
for (const c of dati) {
  const perId = { D1: c[0], D2: c[1], D3: c[2], D4: c[3] };
  const visualizzate = ordine.map((id) => perId[id]); // cosa tocca l'utente, schermata per schermata
  ctx.visualizzate = visualizzate;
  let r;
  try { r = vm.runInContext("calcolaRisultato(componiRisposte(rispostePerId(DOMANDE, visualizzate)))", ctx); }
  catch (e) { r = "ECCEZIONE " + e.message; }
  if (r === c[4]) giustiOrd++; else ko("ordine visualizzato " + visualizzate.join("-") + ": sito=" + r + " csv=" + c[4]);
}
console.log("Composizione per posizione -> D1..D4: " + giustiOrd + "/" + dati.length + " corretti");

// Combinazione inesistente: deve dare errore chiaro
try { ctx.calcolaRisultato(["Z","A","A","A"]); ko("nessun errore per combinazione mancante"); }
catch (e) { console.log("Combinazione mancante -> errore chiaro: " + e.message); }

// Colori degli archetipi: tutti e 10 presenti, formato #RRGGBB, tutti diversi.
vm.runInContext(fs.readFileSync(path.join(radice, "dati", "archetipi.js"), "utf8"), ctx);
const colori = ARCH.map((a) => { ctx.nomeArch = a; return vm.runInContext("ARCHETIPI[nomeArch] && ARCHETIPI[nomeArch].colore", ctx); });
const senzaColore = ARCH.filter((a, i) => !/^#[0-9a-fA-F]{6}$/.test(colori[i] || ""));
console.log("Archetipi senza colore valido: " + (senzaColore.length ? senzaColore.join(",") : "nessuno"));
if (senzaColore.length) ko("colore mancante o non valido: " + senzaColore.join(","));
const diversi = new Set(colori.map((c) => String(c).toLowerCase()));
console.log("Colori diversi: " + diversi.size + "/" + ARCH.length);
if (diversi.size !== ARCH.length) ko("i colori degli archetipi non sono tutti diversi");

console.log(errori === 0 ? "ESITO: TUTTO OK" : "ESITO: " + errori + " PROBLEMI");
process.exit(errori === 0 ? 0 : 1);
