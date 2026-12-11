# Strudel (musica di sottofondo)

- Pacchetto: `@strudel/web` versione 1.4.0 (npm, bundle per browser in un solo file).
- Origine: https://codeberg.org/uzu/strudel (sito: https://strudel.cc)
- Licenza: AGPL-3.0-or-later (testo completo nel file `LICENSE` qui accanto). Il codice del sito resta consultabile nel repository.
- File: `index.mjs` (circa 770 KB) e i due piccoli `index-*.js` (moduli edo e tonal, importati da `index.mjs`) sono la cartella `dist/` del pacchetto, senza modifiche. Il worker del clock e i worklet audio sono dentro `index.mjs`: nessun altro file da copiare. I tre file devono restare nella stessa cartella.
- Si usa solo con i sintetizzatori incorporati (sine, sawtooth, square, triangle, supersaw, rumori). I campioni (`s("bd")`, `samples(...)`) scaricherebbero file da internet e NON vanno usati: il totem funziona offline.
- Non c'e' `package.json` nel progetto: il pacchetto e' stato scaricato fuori dal progetto con `npm pack @strudel/web` e copiato qui.
- Aggiornare: ripetere `npm pack @strudel/web` in una cartella temporanea e sostituire i tre file e `LICENSE`.
