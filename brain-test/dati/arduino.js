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

  // ---- Sensore di distanza (HC-SR04: Trig D2, Echo D3) -> sinapsi della schermata iniziale ----
  // Si calibra dal pannello (tasto K, o pulsante CALIBRA nella prima pagina): i valori scelti nel pannello restano salvati nel browser e
  // hanno la precedenza su questi. Qui ci sono solo i valori di partenza.
  distanza: {
    attiva: true,              // false = il sensore e' ignorato (il cervello della prima pagina resta sempre animato)
    vicino: 50,                // cm: a questa distanza (o meno) le sinapsi sono al massimo
    lontano: 200,              // cm: a questa distanza (o piu') le sinapsi sono spente
    liscia: 0.35,              // filtro sulle letture: 0.05 = molto lento e fluido, 1 = nessun filtro
    tenutaEcoMs: 1500,         // per questo tempo senza eco si considera che non ci sia nessuno
    nessunaEco: "assenza",     // "assenza" = senza eco non c'e' nessuno (sinapsi spente); "presenza" = senza eco c'e' qualcuno (sinapsi a meta')
    casualita: 0.5             // 0 = valori regolari; 1 = molto variabili (a caso fra 0 e il massimo)
  },
  // Valori MASSIMI delle sinapsi (quando l'utente e' vicinissimo); da 0 (nessuno) a questi. Sono i parametri del cervello 3D:
  // velocita = pulseSpeed, quantita = pulseDensity, scia = pulseTrail, scarica = burstRate (vedi dati/cervello3d.js)
  sinapsi: { velocita: 1.8, quantita: 0.45, scia: 0.45, scarica: 7 },   // (prima 0.80 / 0.21 / 0.24 / 3.2: resi molto piu' forti)

  // ---- Prove senza scheda ----
  simulazione: false           // true = parte subito la simulazione (si può anche aprire il sito con ?sim=1, oppure premere S)
};
