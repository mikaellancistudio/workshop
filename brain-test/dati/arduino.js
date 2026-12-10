// Parametri del collegamento con la scheda Arduino (per ora solo la rotella = encoder). Script globale, caricato prima di arduino.js.
// Tutti i valori sono facoltativi: quello che manca prende il valore predefinito scritto qui sotto (e in arduino.js).
var ARDUINO_CONFIG = {
  baud: 115200,                // velocità della porta seriale: deve essere uguale a quella dello sketch (arduino/brain_test/brain_test.ino)

  // ---- Encoder (la rotella) ----
  invertiEncoder: false,       // true = girando in senso orario gli scatti contano all'indietro (basta cambiarlo qui se la rotella va al contrario)
  saltoMassimo: 50,            // se tra due letture enc cambia di più di così (o clk scende) la scheda si è riavviata: si riparte da lì, senza scatti finti

  // ---- Regole dell'interazione (usate in app.js, "regole della rotella") ----
  scattiPerPassoOggetti: 1,    // D4: quanti scatti servono per passare all'oggetto successivo
  scattiPerPassoValigia: 1,    // D2: idem per le carte della valigia
  scattiPerPassoSuperpoteri: 1,// D3: idem per i cerchi
  scattiPerUnitaNumero: 1,     // D1: quanti scatti per aumentare/diminuire il numero di 1
  accelerazioneNumero: {       // D1: girando in fretta il numero salta di più
    scattiAlSecondo: 8,        //   sopra questa velocità...
    moltiplicatore: 3          //   ...ogni scatto vale 3
  },

  // ---- Prove senza scheda ----
  simulazione: false           // true = parte subito la simulazione (si può anche aprire il sito con ?sim=1, oppure premere S)

  // Sensore di distanza (HC-SR04, Trig D2, Echo D3): NON usato per ora. Se arriva una riga con "dist" viene ignorata.
  // Quando lo si userà (presenza davanti al totem, rientro all'idle) i parametri andranno qui: soglia in cm, isteresi, tempi di conferma.
};
