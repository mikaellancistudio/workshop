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

// Cartella D1: le fasce di domande.js devono coprire tutti i valori min..max senza buchi, con soglie crescenti e lettere A-E tutte raggiungibili.
vm.runInContext("var D1d = DOMANDE.filter(function (d) { return d.id === 'D1'; })[0];", ctx);
const fasce = vm.runInContext("D1d.fasce", ctx), vmin = vm.runInContext("D1d.min", ctx), vmax = vm.runInContext("D1d.max", ctx);
const crescenti = fasce.every((f, i) => i === 0 || f.fino > fasce[i - 1].fino) && fasce[fasce.length - 1].fino === vmax;
if (!crescenti) ko("fasce D1: soglie non crescenti o ultima fascia diversa da max");
let buchi = 0;
ctx.fasceD1 = fasce;
const mappa = [];
for (let v = vmin; v <= vmax; v++) {
  ctx.valD1 = v;
  const l = vm.runInContext("letteraDaValore(fasceD1, valD1)", ctx);
  mappa.push(l);
  if (!l || !"ABCDE".includes(l)) buchi++;
}
console.log("Cartella D1: valori " + vmin + ".." + vmax + " coperti: " + (mappa.length - buchi) + "/" + mappa.length);
if (buchi) ko("fasce D1: " + buchi + " valori senza lettera");
const attesi = { 0: "A", 10: "A", 11: "B", 20: "B", 21: "C", 30: "C", 31: "D", 40: "D", 41: "E", 50: "E" };
const sbagliati = Object.keys(attesi).filter((v) => mappa[v - vmin] !== attesi[v]);
console.log("Cartella D1, confini 0/10/11/20/21/30/31/40/41/50: " + (sbagliati.length ? "SBAGLIATI " + sbagliati.join(",") : "ok"));
if (sbagliati.length) ko("fasce D1: confini sbagliati " + sbagliati.join(","));
const raggiunte = new Set(mappa);
const nonRaggiungibili = [..."ABCDE"].filter((l) => !raggiunte.has(l));
console.log("Lettere D1 raggiungibili: " + [...raggiunte].join("") + (nonRaggiungibili.length ? " (NON raggiungibili: " + nonRaggiungibili.join("") + ")" : " (tutte)"));
if (nonRaggiungibili.length) ko("lettere D1 non raggiungibili: " + nonRaggiungibili.join(","));

// Combinazione inesistente: deve dare errore chiaro
try { ctx.calcolaRisultato(["Z","A","A","A"]); ko("nessun errore per combinazione mancante"); }
catch (e) { console.log("Combinazione mancante -> errore chiaro: " + e.message); }

// Nomi, descrizioni e colori degli archetipi (chiavi = nomi della matrice, invariati).
vm.runInContext(fs.readFileSync(path.join(radice, "dati", "archetipi.js"), "utf8"), ctx);
const info = ARCH.map((a) => { ctx.nomeArch = a; return vm.runInContext("ARCHETIPI[nomeArch] || {}", ctx); });
const senzaColore = ARCH.filter((a, i) => !/^#[0-9a-fA-F]{6}$/.test(info[i].colore || ""));
console.log("Archetipi senza colore valido: " + (senzaColore.length ? senzaColore.join(",") : "nessuno"));
if (senzaColore.length) ko("colore mancante o non valido: " + senzaColore.join(","));
const diversi = new Set(info.map((x) => String(x.colore).toLowerCase()));
console.log("Colori diversi: " + diversi.size + "/" + ARCH.length);
if (diversi.size !== ARCH.length) ko("i colori degli archetipi non sono tutti diversi");
const senzaNome = ARCH.filter((a, i) => !info[i].nome);
const senzaDesc = ARCH.filter((a, i) => !info[i].descrizione || !String(info[i].descrizione).trim());
console.log("Archetipi senza nome: " + (senzaNome.length ? senzaNome.join(",") : "nessuno") + "; senza descrizione: " + (senzaDesc.length ? senzaDesc.join(",") : "nessuno"));
if (senzaNome.length) ko("nome mostrato mancante: " + senzaNome.join(","));
if (senzaDesc.length) ko("descrizione mancante: " + senzaDesc.join(","));
const NOMI_ATTESI = ["Precisino","Secchione","Creativo","Ribelle","Caotico","Minimalista","Smanettone","Impulsivo","Performer","Multitasking"];
const nomiMostrati = info.map((x) => x.nome);
console.log("Nomi mostrati: " + nomiMostrati.join(", "));
if (new Set(nomiMostrati).size !== ARCH.length) ko("i nomi mostrati non sono tutti diversi");
if (nomiMostrati.join() !== NOMI_ATTESI.join()) ko("nomi mostrati diversi dall'elenco atteso");

// Palette del cervello 3D (ricavate da `colore`, con override opzionale `palette3d`): 4 colori validi, tutte diverse tra loro.
const pal = ARCH.map((a) => { ctx.nomeArch = a; return vm.runInContext("paletteArchetipo(nomeArch)", ctx); });
const HEX = /^#[0-9a-f]{6}$/i;
const palInvalide = ARCH.filter((a, i) => !["a", "b", "accento", "sfondo"].every((k) => HEX.test(pal[i][k] || "")));
console.log("Palette 3D con 4 colori validi: " + (ARCH.length - palInvalide.length) + "/" + ARCH.length);
if (palInvalide.length) ko("palette 3D non valide: " + palInvalide.join(","));
const palDiverse = new Set(pal.map((p) => [p.a, p.b, p.accento].join("/").toLowerCase()));
const sfondiDiversi = new Set(pal.map((p) => p.sfondo.toLowerCase()));
console.log("Palette 3D diverse: " + palDiverse.size + "/" + ARCH.length + "; sfondi diversi: " + sfondiDiversi.size + "/" + ARCH.length);
if (palDiverse.size !== ARCH.length) ko("le palette 3D non sono tutte diverse");
if (sfondiDiversi.size !== ARCH.length) ko("gli sfondi 3D non sono tutti diversi");
// Override: un campo di palette3d sostituisce quello automatico
ctx.provaOverride = vm.runInContext("(function(){ ARCHETIPI.Nerd.palette3d = { a: '#123456' }; var p = paletteArchetipo('Nerd'); delete ARCHETIPI.Nerd.palette3d; return p; })()", ctx);
if (ctx.provaOverride.a !== "#123456" || ctx.provaOverride.b !== pal[6].b) ko("override palette3d non funziona");
else console.log("Override palette3d: ok");

// Interprete della scheda (arduino.js): righe finte -> scatti e clic. La distanza ("dist") non deve disturbare scatti e clic.
{
  const vmA = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(radice, "arduino.js"), "utf8"), vmA);
  const A = vm.runInContext("Arduino", vmA);
  const prova = (nome, cfg, righe, atteso) => {
    const it = A.creaInterprete(cfg);
    const ev = [];
    righe.forEach((r, i) => it.ingresso(A.leggiRiga(r[0]), r[1] === undefined ? i * 100 : r[1]).forEach((e) => ev.push(e)));
    const out = ev.map((e) => e.tipo === "scatto" ? "s" + e.passo : e.tipo === "clic" ? "c" : "R").join(" ");
    if (out !== atteso) ko("arduino " + nome + ": ottenuto [" + out + "] atteso [" + atteso + "]");
    return ev;
  };
  prova("prima lettura senza scatti", {}, [["enc:100,btn:0,clk:5"]], "");
  prova("scatti con segno", {}, [["enc:0,btn:0,clk:0"], ["enc:1,btn:0,clk:0"], ["enc:-1,btn:0,clk:0"]], "s1 s-2");
  prova("clic = aumento di clk", {}, [["enc:0,btn:0,clk:0"], ["enc:0,btn:1,clk:1"], ["enc:0,btn:1,clk:1"], ["enc:0,btn:0,clk:1"]], "c");
  prova("btn da solo non e' un clic", {}, [["enc:0,btn:0,clk:0"], ["enc:0,btn:1,clk:0"]], "");
  prova("riavvio scheda (clk scende)", {}, [["enc:40,btn:0,clk:7"], ["enc:0,btn:0,clk:0"], ["enc:1,btn:0,clk:0"]], "R s1");
  prova("salto maggiore di 50", {}, [["enc:0,btn:0,clk:0"], ["enc:80,btn:0,clk:0"], ["enc:81,btn:0,clk:0"]], "R s1");
  prova("salto di esattamente 50 e' valido", {}, [["enc:0,btn:0,clk:0"], ["enc:50,btn:0,clk:0"]], "s50");
  prova("inversione", { invertiEncoder: true }, [["enc:0,btn:0,clk:0"], ["enc:2,btn:0,clk:0"]], "s-2");
  prova("dist non disturba l'encoder", {}, [["dist:34.2"], ["enc:0,btn:0,clk:0,dist:-1"], ["enc:1,btn:0,clk:0,dist:20.5"]], "s1");
  prova("righe di commento e rumore", {}, [["# brain_test firmware"], ["enc:0,btn:0,clk:0"], ["enc:abc,x"], ["enc:1,btn:0,clk:0"]], "s1");
  const lenta = prova("velocita", {}, [["enc:0,clk:0", 0], ["enc:1,clk:0", 500], ["enc:2,clk:0", 2000]], "s1 s1");
  const veloce = prova("velocita", {}, Array.from({ length: 11 }, (_, i) => ["enc:" + i + ",clk:0", i * 50]), "s1 s1 s1 s1 s1 s1 s1 s1 s1 s1");
  if (lenta[1].velocita !== 1 || veloce[9].velocita !== 10) ko("arduino: velocita scatti/secondo sbagliata (" + lenta[1].velocita + "," + veloce[9].velocita + ")");
  console.log("Interprete scheda (arduino.js): " + (errori === 0 ? "ok" : "CON ERRORI"));

  // Distanza (HC-SR04): prossimita' 0..1 con "vicino"/"lontano", nessuna eco, senza dati, nessunaEco = presenza
  {
    const T = A.creaTaratura({}, null); // valori predefiniti: vicino 50, lontano 200, liscia 0.35, tenuta 1500 ms
    const D = A.creaDistanza(T);
    const rig = (cm, ora) => { D.ingresso(A.leggiRiga("enc:0,btn:0,clk:0,dist:" + cm), ora); return D.leggi(ora); };
    const uguale = (a, b) => Math.abs(a - b) < 0.02;
    const prima = D.leggi(0);
    if (prima.dati || prima.prossimita !== 0) ko("distanza: senza dati deve essere 'dati: false'");
    T.liscia = 1; // senza filtro per prove esatte
    if (!uguale(rig(200, 1000).prossimita, 0)) ko("distanza: a 'lontano' la prossimita' deve essere 0");
    if (!uguale(rig(125, 1100).prossimita, 0.5)) ko("distanza: a meta' strada la prossimita' deve essere 0.5");
    if (!uguale(rig(50, 1200).prossimita, 1) || !uguale(rig(10, 1300).prossimita, 1)) ko("distanza: a 'vicino' o meno deve essere 1");
    if (!uguale(rig(350, 1400).prossimita, 0)) ko("distanza: oltre 'lontano' deve essere 0");
    const eco = rig(100, 2000);
    const senza = D.ingresso(A.leggiRiga("enc:0,dist:-1"), 2500) || D.leggi(2500); // 500 ms senza eco: ancora valida (tenuta 1500)
    if (!senza.eco) ko("distanza: una breve mancanza di eco non deve far sparire la presenza");
    const dopo = D.leggi(3700); // 1700 ms senza eco
    if (dopo.eco || dopo.prossimita !== 0) ko("distanza: senza eco oltre la tenuta nessuno e' davanti (prossimita' 0)");
    T.nessunaEco = "presenza";
    if (!uguale(D.leggi(3700).prossimita, 0.5)) ko("distanza: nessunaEco='presenza' deve dare 0.5");
    T.nessunaEco = "assenza";
    if (D.leggi(3700 + 3500).dati) ko("distanza: dopo 3 s senza righe con dist i dati non sono piu' recenti");
    T.attiva = false; D.ingresso(A.leggiRiga("dist:100"), 9000);
    if (D.leggi(9000).dati) ko("distanza: attiva=false deve ignorare il sensore");
    // il cervello: i valori delle sinapsi stanno sempre fra 0 e i massimi
    const vs = vm.createContext({ window: {}, document: {}, requestAnimationFrame: undefined });
    vm.runInContext("var window = this; var ARDUINO_CONFIG = {sinapsi:{velocita:0.8,quantita:0.21,scia:0.24,scarica:3.2}};", vs);
    vm.runInContext(fs.readFileSync(path.join(radice, "sinapsi.js"), "utf8"), vs);
    const Sn = vm.runInContext("Sinapsi", vs);
    const z = Sn.calcola(0, 0.5, { velocita: 1, quantita: 1, scia: 1, scarica: 1 });
    const m = Sn.calcola(1, 0, { velocita: 0, quantita: 0, scia: 0, scarica: 0 });
    const meta = Sn.calcola(1, 1, { velocita: 0.5, quantita: 0.5, scia: 0.5, scarica: 0.5 });
    if (Object.values(z).some((x) => x !== 0)) ko("sinapsi: con prossimita' 0 tutti i valori devono essere 0");
    if (m.velocita !== 0.8 || m.quantita !== 0.21 || m.scia !== 0.24 || m.scarica !== 3.2) ko("sinapsi: con prossimita' 1 e casualita' 0 devono valere i massimi");
    if (!uguale(meta.scarica, 1.6)) ko("sinapsi: casualita' 1 con fattore 0.5 deve dare meta' del massimo");
    console.log("Distanza e sinapsi (arduino.js, sinapsi.js): " + (errori === 0 ? "ok" : "CON ERRORI"));
  }
}

// Musica (dati/musica.js): 10 variazioni con id validi (gli stessi dei cervelli 3D), strati ben formati, nessun campione di rete.
{
  const c = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(radice, "dati", "musica.js"), "utf8"), c);
  const IDS = ["precisino","secchione","creativo","ribelle","caotico","minimalista","smanettone","impulsivo","performer","multitasking"];
  const V = vm.runInContext("Object.keys(VARIAZIONI)", c), ID3 = vm.runInContext("ID3D", ctx);
  const validi = new Set(Object.values(ID3));
  if (V.length !== 10 || IDS.some((i) => V.indexOf(i) < 0)) ko("musica: VARIAZIONI deve avere esattamente i 10 id " + IDS.join(","));
  V.forEach((i) => { if (!validi.has(i)) ko("musica: id non valido " + i); });
  const strati = vm.runInContext("(function(){ var t=[]; Object.keys(LOOP_BASE).forEach(function(k){t.push([k,LOOP_BASE[k],'base']);}); Object.keys(VARIAZIONI).forEach(function(id){ var v=VARIAZIONI[id]; (v.rimuovi||[]).forEach(function(r){ if(!LOOP_BASE[r]) t.push([id+':rimuovi:'+r,null,id]); }); Object.keys(v.aggiungi||{}).forEach(function(k){t.push([id+':'+k,v.aggiungi[k],id]);}); }); return t; })()", c);
  strati.forEach((t) => {
    const s = t[1];
    if (!s || typeof s.codice !== "string" || !(s.livello > 0 && s.livello <= 1)) ko("musica: strato mal formato " + t[0]);
    else if (/\.gain\(|\bsamples\(|http/.test(s.codice)) ko("musica: " + t[0] + " usa .gain/samples/rete (non ammessi)");
  });
  if (vm.runInContext("MUSICA.bpm", c) !== 90) ko("musica: bpm atteso 90");
  console.log("Musica: " + V.length + " variazioni, " + strati.length + " strati controllati: " + (errori === 0 ? "ok" : "CON ERRORI"));
}

console.log(errori === 0 ? "ESITO: TUTTO OK" : "ESITO: " + errori + " PROBLEMI");
process.exit(errori === 0 ? 0 : 1);
