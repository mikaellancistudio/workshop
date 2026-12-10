// Legge dati/matrice-originale.csv e scrive dati/matrice.js.
// Uso: node strumenti/genera-matrice.cjs
const fs = require("fs");
const path = require("path");

const radice = path.join(__dirname, "..");
const csv = fs.readFileSync(path.join(radice, "dati", "matrice-originale.csv"), "utf8");
const righe = csv.split(/\r?\n/).filter((r) => r.trim() !== "");
const intestazione = righe.shift().split(",");
const atteso = ["D1", "D2", "D3", "D4", "Archetipo", "Tipo", "Punti", "Secondo"];
if (intestazione.join() !== atteso.join()) {
  throw new Error("Intestazione inattesa: " + intestazione.join());
}

const matrice = {};
for (const riga of righe) {
  const c = riga.split(",").map((x) => x.trim());
  const chiave = c.slice(0, 4).join("-");
  if (matrice[chiave]) throw new Error("Combinazione duplicata: " + chiave);
  matrice[chiave] = { archetipo: c[4], tipo: c[5], punti: Number(c[6]), secondo: c[7] };
}

const testo =
  "// FILE GENERATO da strumenti/genera-matrice.cjs a partire da dati/matrice-originale.csv.\n" +
  "// Non modificarlo a mano: cambia il CSV e rigenera.\n" +
  "var MATRICE = " + JSON.stringify(matrice, null, 1) + ";\n" +
  "if (typeof module !== 'undefined') module.exports = MATRICE;\n";
fs.writeFileSync(path.join(radice, "dati", "matrice.js"), testo);
console.log("Scritte " + Object.keys(matrice).length + " combinazioni in dati/matrice.js");
