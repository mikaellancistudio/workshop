# Brain Test (prototipo totem Open Day UniRSM)

Schermata iniziale (idle), 4 domande, poi un risultato tra 10 archetipi. HTML + CSS + JavaScript semplice, nessuna dipendenza.

## Avvio
- Doppio clic su `index.html`, oppure
- `python3 -m http.server 8765` nella cartella e apri http://localhost:8765

## Schermata iniziale e RIPROVA
All'apertura si vede l'idle ("gira la rotella"): tutta la pagina è scura (#04051a, come il fondo della scena 3D), col cervello in alto e le scritte e la freccia bianche in basso (stili `.idle` in `style.css`). Il test parte con clic/tocco, Invio/Spazio/Freccia giù o rotellina del mouse
(funzione `avviaTest` in `app.js`: è il punto dove collegare in futuro il sensore). RIPROVA nel risultato riparte direttamente dalla prima domanda (senza passare dall'idle); se per 30 secondi (`RISULTATO_INATTIVO_MS` in `app.js`) nessuno tocca lo schermo, in QUALSIASI schermata (domande o carta), si torna da sola all'idle
e si azzera tutto. Ogni tocco, tasto, rotellina o scatto della rotella riparte il conto da zero. Dopo l'avvio per ~400 ms i tocchi sulle risposte sono ignorati.

## Come modificare la matrice
1. Il file `dati/matrice-originale.csv` è la fonte (colonne D1,D2,D3,D4,Archetipo,Tipo,Punti,Secondo).
   La colonna `Archetipo` è il risultato finale: il sito non somma punteggi, cerca solo la combinazione.
2. Modifica il CSV, poi esegui `node strumenti/genera-matrice.cjs`: riscrive `dati/matrice.js` (non modificarlo a mano).
3. Esegui `node strumenti/verifica.cjs` per controllare 500 combinazioni e che il sito dia lo stesso risultato del CSV.

## Come modificare le domande
Apri `domande.js`: ogni domanda ha `testo`, `tipo` (numero, slider, cerchi, carosello) e `risposte`
con la `lettera` (A-E) che deve corrispondere alla colonna D1-D4 del CSV. Se cambi il numero di risposte
o di domande, aggiorna anche la matrice.

## Ordine delle domande e id
Come nel wireframe Figma: 1/4 oggetti (carosello), 2/4 numero (schede), 3/4 valigia, 4/4 superpotere.
Ogni domanda ha un `id` che è la colonna del CSV: **D1 = schede (numero), D2 = valigia, D3 = superpotere, D4 = oggetti**.
L'array `DOMANDE` è nell'ordine di visualizzazione (D4, D1, D2, D3); l'app salva le risposte per `id` e
`componiRisposte` (in `logica.js`) le rimette nell'ordine D1..D4 prima di cercare nella matrice. Per cambiare
l'ordine basta riordinare `DOMANDE`: matrice e risultati non cambiano.

## Domanda del numero (D1)
Un numero grande al centro (nessuna cartella) da 0 a 50 (parte da 0, si ferma agli estremi). Si cambia con rotellina
(uno scatto = 1), trascinamento verticale (verso l'alto aumenta, ~1 unità ogni 18 px), frecce su/giù (Maiusc = 10),
PagSu/PagGiù (10). Si conferma toccando il numero (senza trascinare) o con Invio/Spazio.
Tutta la modifica del numero passa da `cambiaValore` in `costruisciNumero` (`app.js`): è il punto dove collegare il sensore.
Le fasce numero -> lettera sono in `domande.js` (`fasce` della domanda D1, ognuna vale "fino a" quel numero):
0-10 A, 11-20 B, 21-30 C, 31-40 D, 41-50 E. Per cambiarle modifica solo quell'elenco (l'ultima deve arrivare a `max`);
`verifica.cjs` controlla che coprano tutti i valori senza buchi. I vecchi testi delle risposte non compaiono più a schermo.

## Tutto "a rotella" (D4, D2, D3)
Il totem avrà una rotella fisica con pressione: girare = scorrere, premere = confermare. Oggi la rotellina del mouse e la tastiera
fanno lo stesso: un passo per gesto (pausa 250 ms, `passoRotella` in `app.js`), giù/destra = avanti, su/sinistra = indietro,
Invio/Spazio = conferma. D4 (oggetti): scorre il carosello, conferma l'oggetto centrale. Il carosello non ha frecce: l'oggetto centrale è grande (60% della larghezza), i due vicini sono piccoli, al 60% di opacità e con circa il 40% fuori dal bordo (posizioni in `CAROSELLO_POS` in `app.js`); scorrendo scivolano con una transizione CSS (ferma con `prefers-reduced-motion`). Il tocco su un vicino lo porta al centro. D2 (valigia): come prima.
D3 (superpotere): un cerchio è sempre evidenziato (parte da A, giro circolare A-E); `muoviSelezione` e `confermaSelezione`
in `costruisciCerchi` sono i punti dove collegare il sensore. Il tocco su un cerchio lo evidenzia e lo conferma.
I 5 cerchi formano un pentagono regolare centrato nell'area (diametro 30, raggio 30,07, lato 35,35 cqw: stessa distanza tra tutti i vicini, anche col cerchio evidenziato a scala 1,12). Le posizioni sono in `style.css` (`.cerchi .opzione:nth-child(n)`), calcolate dal raggio.

## Schede sparse e transizione D1 -> D2
Più il numero sale, più compaiono schede (finestre retro con bordo e barra blu) sparse nella pagina, dietro il numero: 0 a 0, fino a 24 a 50
(`FINESTRE_MAX` in `app.js`). Posizioni, misure e rotazioni sono fisse (griglia con seme fisso, `posizioniFinestre`) e l'ordine di comparsa
è sempre lo stesso. Dopo la conferma schede e numero si ingrandiscono verso la camera (~750 ms) mentre la pagina va al buio, poi la
schermata successiva compare dal buio con la sfocatura: nessun input durante l'animazione. Funzione `transizioneNumero` in `app.js`;
durate e zoom nelle costanti `TRANSIZIONE_SCHEDE` in cima al file; stili in `style.css` (`.tr-schede`, `.entra-buio`).
Con `prefers-reduced-motion` si usa la sfocatura normale. Gli altri passaggi restano con la sfocatura.

## Domanda a carte (slider, valigia)
La valigia (D2) è uno slider a carte: la carta centrale (rossa) è quella attiva, le altre sono laterali e inclinate.
Si scorre con trascinamento, rotellina (una carta per gesto), frecce sinistra/destra o toccando una carta laterale.
La risposta si conferma solo toccando la carta centrale (o Invio/Spazio); un trascinamento non conferma mai.
Il codice è `costruisciSlider` in `app.js`; posizioni e colori delle carte sono in `SLIDER_CHIAVI`.

## Transizioni e icone
- Ogni cambio di schermata ha una sfocatura (uscita 250 ms, entrata 300 ms), funzione `cambiaSchermata` in `app.js`.
  Durante la transizione le risposte sono bloccate; con `prefers-reduced-motion` il cambio è istantaneo.
- Nella domanda degli oggetti ogni risposta ha un campo `icona` (pc, cassa, agenda, coltellino) con icona SVG a linee in `ICONE` (`app.js`).

## Nomi, descrizioni e colori degli archetipi
Nella pagina finale (a tutto schermo, senza carta) il cervello 3D è lo sfondo e il suo colore scuro cambia per archetipo; sopra ci sono nome (grande, in basso a sinistra, un solo colore neon per archetipo: `accentoArchetipo` in `dati/archetipi.js`) e descrizione bianca.
Sotto: dieci anelli (quello acceso è l'archetipo), RIPROVA a sinistra e il numero `01`..`10` a destra. Misure e variabili in cima alla sezione "Risultato" di `style.css` (`--ris-*`); inquadratura del cervello in `paletteRisultato` di `dati/cervello3d.js` (`riempimento`, `spostaSu`). Il nome si rimpicciolisce da solo se non entra in una riga.
Tutto sta in `dati/archetipi.js`: per ogni archetipo `nome` (mostrato a schermo), `descrizione` e `colore` (`#RRGGBB`).
La **chiave** è il nome usato dalla matrice/CSV, che resta quello vecchio (Studioso, Nerd, Presentatore): oggi a schermo sono
Secchione, Smanettone, Performer. Non cambiare le chiavi. Se manca il nome si mostra quello della matrice, se manca la descrizione
nessun testo, se manca il colore un grigio chiaro. Nello stesso file c'è spazio (commentato) per i campi futuri del modello 3D.
`node strumenti/verifica.cjs` controlla che tutti e 10 abbiano nome, descrizione e colore, e che nomi e colori siano tutti diversi.

## Cervello 3D
Nella schermata idle e nella pagina finale c'è un cervello 3D (three.js, scena adattata dal branch `cervello-3d`).
- Codice in `cervello3d/` (moduli ES nativi, nessun build): `index.js` è il punto d'ingresso e crea `window.Cervello3D`
  (`pronto`, `montaIn(zona, palette)`, `fermaAnimazione()`, `impostaPalette()`, `misure`; evento `cervello3d-pronto`).
  Una sola scena e un solo canvas, spostato nella zona della schermata corrente; l'animazione si ferma fuori da idle e carta.
- **Parametri** (rotazione `autoRotate` e `autoRotateIdle` per la prima pagina, bagliore, opacità, impulsi, pixel ratio, quota di riempimento 75%) in `dati/cervello3d.js`.
- **Palette**: idle in `dati/cervello3d.js` (`paletteIdle`); archetipi ricavati da `colore` con `paletteArchetipo` in `dati/archetipi.js`
  (fondo scuro tinto + fili `a`, `b`, `accento`). Per sceglierle a mano: campo opzionale `palette3d: { a, b, accento, sfondo }`.
- **three.js** è una copia locale in `vendor/three/` (r187, MIT, solo i file usati) e il modello è `modelli/brain.fbx`.
  Per aggiornarla: in una cartella FUORI dal progetto `npm pack three@VERSIONE`, estrai e copia gli stessi file
  (three.module.js, three.core.js e i moduli in `examples/jsm` elencati dagli import) più `LICENSE`. Nel progetto NON deve esserci
  `package.json` né lockfile (romperebbero la build Cloudflare).
- **Senza 3D**: il cervello disegnato (SVG) non esiste più. Se il WebGL manca o il caricamento fallisce resta solo la zona scura (un avviso in console). Per escludere il 3D basta togliere da `index.html` la riga `<script type="module" src="cervello3d/index.js">`.

## Ritocco "reference estetica" delle domande
Piccolo ritocco ispirato alle reference del Figma, solo sulle 4 domande (testi, risposte, controlli e animazioni invariati):
mirino a quattro angoli blu con coordinate attorno all'elemento attivo (D1-D4), schede (finestre retro) sparse nella pagina di D1
(0-24 secondo il numero), icone isometriche a linee in D4 (`ICONE_ISO` in `app.js`), microtesti HUD ai bordi.
Tutto è decorativo (`aria-hidden`, nessun input). **Interruttore unico**: `REF_ESTETICA` in `dati/estetica.js` (true/false),
cioè la classe `ref-estetica` su `#totem`. Colori e misure (blu `--ref-blu`, spessore, opacità HUD) sono variabili in cima a `style.css`.
Con `prefers-reduced-motion` le animazioni extra sono spente. Per annullare tutto: `git revert` del commit del ritocco.

## File
- `index.html`, `style.css`, `app.js` (schermate), `domande.js`, `logica.js` (calcolo), `dati/matrice.js` (generato), `dati/archetipi.js` (colori), `dati/cervello3d.js` (parametri 3D), `cervello3d/` (codice 3D), `vendor/three/`, `modelli/`
- `strumenti/genera-matrice.cjs`, `strumenti/verifica.cjs`

## Tema colori e font delle domande (verde-viola / base)
Solo le 4 schermate di domanda (idle, carta finale e cervello 3D non cambiano). In `dati/estetica.js`: `TEMA_UI = "verde-viola"` (predefinito) oppure
`"base"` (grigio e nero di prima, senza nessun pezzo nuovo). `REF_ESTETICA` resta l'interruttore dei pezzi decorativi (tag, quadratini,
tag <IN ATTESA...>, mirini, finestre, sfondo a pixel, pulsante AVANTI); con `false` restano solo i colori e i font del tema.
Per tornare indietro basta cambiare `TEMA_UI` in `"base"`, nessun revert.
- **Variabili** (cima di `style.css`, `--tv-*`, stessa struttura delle variabili Figma "Brain Test UI"): sfondo `#e4dcfa` (lavanda), pixel `#d3c6f5`, nero, bianco,
  verde acido `#39f06a`, viola `#6a3df0`, blu etichetta `#1c1cff`, blu retro `#2f4ea3` (finestre e mirini, regge sul lavanda), grigio testo `#4a4466`.
  Giallo del Figma diventa verde, grigio diventa lavanda/viola. Contrasti: nero su lavanda 15,9:1, nero su verde 13,8:1, verde su nero 13,8:1, bianco su blu 7,7-7,9:1, bianco su viola 5,9:1, grigio testo su lavanda 6,9:1.
- **Font** in `font/` (SIL Open Font License, copie delle licenze `OFL-*.txt`, sottoinsieme latino, scaricati da Google Fonts/fonts.gstatic.com, nessun collegamento esterno):
  Manrope (titoli/testo, 24 KB), Roboto Mono (tecnico, 13 KB), Press Start 2P (numeri pixel di D1 e del risultato, 5 KB).
- **Sfondo a quadrati**: maschera SVG 14x14 in `style.css` (un tile che si ripete), colore dalla variabile `--tv-pixel`.
- **In alto** (domande): sulla stessa riga il tag blu `OPEN /` a sinistra e i quattro quadratini di progresso a destra. Non ci sono piu' la barra "BRAIN TEST", la tessera col contatore ne' la banda scorrevole in basso.
- **Tag nero sotto le risposte** `<IN ATTESA...>` (centrato, in basso): alla conferma (`scegli` -> `segnaConferma` in `app.js`: clic, tastiera, rotella Arduino) diventa `<` spunta `>` con una piccola comparsa (~150 ms). Una conferma ignorata non lo cambia.
- D2: le carte usano `SLIDER_COLORI_VV` (grigio -> bianco, rosso -> verde, rosso scuro -> viola) quando il tema e' verde-viola.
- **Idle e risultato** hanno solo i microtesti agli angoli in basso (`decoraCornice` in `app.js`) e i font Manrope/Roboto Mono. L'idle resta scuro (#04051a, 3D e scritte bianche); il risultato è a tutto schermo (vedi sopra) con RIPROVA nel colore dell'archetipo, angoli 0. Con `REF_ESTETICA = false` spariscono i microtesti e gli anelli; con `TEMA_UI = "base"` l'idle torna come prima.
- **Caricamento del 3D**: finché non è pronto la zona resta scura con `<CARICAMENTO...>`; quando è pronto il canvas compare in dissolvenza (~400 ms, classi `con-3d`/`subito` in `style.css`, `segnaCon3d` in `app.js`),
  nella stessa zona. Finché il 3D si carica c'è il microtesto `<CARICAMENTO...>` nella cornice; sparisce al "pronto" o all'errore (evento `cervello3d-errore`). Se WebGL manca o il modello non si scarica resta la zona scura, senza ripiego.


## Arduino (rotella e distanza)

La rotella del totem e' un encoder EC11 su un Arduino Nano, letto dal browser con Web Serial (solo Chrome o Edge). Sulla stessa scheda c'e' il sensore di distanza HC-SR04 (Trig D2, Echo D3): la riga seriale e' `enc:12,btn:0,clk:3,dist:34.2` (`dist` in cm, `-1` = nessuna eco).

- `arduino.js` (collegamento seriale, interprete scatti/clic, simulatore, pulsante CONNETTI SCHEDA, pannello D) e `dati/arduino.js` (parametri: inversione, scatti per passo, accelerazione del numero).
- Le regole dell'interazione stanno in un solo punto di `app.js`, il blocco "REGOLE DELLA ROTELLA". Idle: scatto o clic avvia. D1: scatto +/-1 (veloce x3), clic conferma. D2, D3, D4: scatto sposta, clic conferma. Risultato: clic = RIPROVA (prima domanda). Tastiera e rotellina del mouse funzionano come prima.
- Tasti: C connetti, S simulazione (anche `?sim=1`), D pannello dei valori; in simulazione `.` e `,` = scatto, `X` = clic.
- **Sinapsi guidate dalla distanza** (`sinapsi.js`, solo nella prima pagina e solo se la scheda manda `dist`): nessuno davanti (nessuna eco, o oltre "lontano") = sinapsi spente; avvicinandosi salgono da 0 ai massimi `velocita 1.8`, `quantita 0.45`, `scia 0.45`, `scarica 7` (all'inizio erano 0.80 / 0.21 / 0.24 / 3.2, poi resi molto piu' forti). Insieme ai quattro valori cambiano anche la luce (bagliore, fili, neuroni: molto spenta se non c'e' nessuno, molto piu' accesa da vicino) e la rotazione (quasi ferma / molto veloce) (`sinapsi` in `dati/arduino.js`; corrispondono a `pulseSpeed`, `pulseDensity`, `pulseTrail`, `burstRate` del cervello 3D). I quattro valori oscillano a caso sotto il massimo (cursore "Casualita'"). Senza dati di distanza (nessuna scheda, o firmware vecchio) il cervello resta normale. Nelle altre pagine i valori tornano sempre quelli di `dati/cervello3d.js`.
- **Pannello di calibrazione** (`calibra.js`): tasto `K` (il pulsante CALIBRA DISTANZA e le scritte SCHEDA ● / AUDIO ● sono nascoste da una regola in fondo a `style.css`). Mostra la lettura in cm, ECO / NESSUNA ECO, la prossimita' e i quattro valori; si regolano "Vicino" (100%) e "Lontano" (0%) anche mettendosi alla distanza giusta e premendo USA LETTURA, la prontezza del filtro, il tempo senza eco, la casualita' e cosa significa "nessuna eco" (nessuno davanti, oppure qualcuno davanti). I valori restano salvati nel browser (`localStorage`, chiave `brain-test-distanza`); RIPRISTINA VALORI torna a quelli di `dati/arduino.js`. Con la simulazione (S) il pannello ha un cursore per la distanza finta, e `[` / `]` la spostano di 10 cm.
- Sketch e istruzioni di collegamento: `arduino/brain_test/brain_test.ino` e `arduino/LEGGIMI.txt` (la cartella `arduino` e' in `.assetsignore`: non va online).
- Provato solo con simulazione e righe finte: non con la scheda vera.

## Provare dal computer

Si puo' rispondere anche senza scheda, con mouse, trackpad o tastiera (e con la scheda collegata resta tutto valido: i metodi non si disturbano).

| Schermata | Mouse / trackpad / dito | Tastiera |
|---|---|---|
| Idle | clic o tocco in un punto qualsiasi (non sul pulsante CONNETTI SCHEDA ne' sul pannello D) | Invio, Spazio, freccia giu'; rotellina |
| D4 oggetti | clic su un laterale lo porta al centro, clic sul centrale conferma; trascinamento sinistra/destra; rotellina | frecce, Invio/Spazio conferma |
| D1 numero | trascinamento in su o a destra = piu', in giu' o a sinistra = meno (1 ogni ~18 px); clic sul numero o su AVANTI conferma; rotellina +/-1 | frecce +/-1, Shift+frecce e PagSu/PagGiu +/-10, Invio/Spazio conferma |
| D2 valigia | clic su una carta laterale la porta al centro, clic sulla centrale conferma; trascinamento; rotellina | frecce, Invio/Spazio conferma |
| D3 superpoteri | clic su un cerchio lo sceglie e conferma; rotellina | frecce, Invio/Spazio conferma |
| Risultato | clic su RIPROVA | Invio o Spazio |
| Qualsiasi | – | Esc = torna all'idle e azzera le risposte (comodo per le prove) |

Non c'e' un tasto "indietro di una domanda".

## Cervelli 3D degli archetipi
Nella carta finale ogni archetipo ha il suo cervello 3D; nell'idle resta quello standard. Codice in `cervello3d/archetipi/` (preso dal branch `cervello-3d`):
- `index.js` = gestore (`createArchetypes`): crea un archetipo alla volta, lo smonta con pulizia completa (geometrie, materiali, texture) al cambio, avvicina i valori "look" con easing.
- `kit.js` = mattoncini (linee e punti luminosi, atlante di caratteri) e `disposeObject`.
- Un file per archetipo: `precisino`, `secchione`, `creativo`, `ribelle`, `caotico`, `minimalista`, `smanettone`, `impulsivo`, `performer`, `multitasking`. Ognuno e' `{ id, label, create(ctx) }` e ritorna `{ update(dt, t), dispose() }`; pilota solo `ctx.look` (opacita', luminosita', impulsi, tinta, wireframe...) e aggiunge oggetti con `ctx.add`.
- Per aggiungerne uno: nuovo file in `cervello3d/archetipi/`, importarlo e inserirlo in `MODULES` in `index.js`, poi collegarlo al nome della matrice in `ID3D` (`dati/archetipi.js`). Per ritoccarne uno basta il suo file; i valori generali (bagliore, impulsi, pixel ratio) sono in `dati/cervello3d.js`.
- API: `Cervello3D.montaIn(zona, palette, archetipoId)` (senza id = standard), `Cervello3D.impostaArchetipo(id|null)`, `Cervello3D.archetipoPronto` (Promise). La carta resta scura e il canvas appare in dissolvenza quando l'archetipo e' pronto. Se un archetipo da' errore resta il cervello standard (un solo avviso in console).
- Colori: i moduli lavorano sulla palette ricavata da `colore` (`paletteArchetipo`) e possono ruotarne un poco la tinta; `palette3d` in `dati/archetipi.js` la sostituisce (oggi solo Multitasking).
- Prove: `?risultato=Nerd` (chiave della matrice o nome mostrato, es. `Smanettone`) apre subito la carta di quell'archetipo; non cambia il calcolo del risultato.
- `vendor/three/examples/jsm/modifiers/SimplifyModifier.js` serve al wireframe poligonale (Minimalista).

## Musica
Musica di sottofondo in loop, fatta con Strudel (live coding in JavaScript, licenza AGPL-3.0) e **solo sintetizzatori**: nessun campione, nessuna richiesta di rete, funziona offline. Strudel e' una copia locale in `vendor/strudel/` (circa 770 KB; versione e origine in `vendor/strudel/LEGGIMI.md`).
- **Dove sta cosa**: `dati/musica.js` contiene TUTTO (tempo 90 bpm, tonalita' re minore, volume, `LOOP_BASE`, le 10 `VARIAZIONI`); `musica.js` e' il motore. Per cambiare un suono o un ritmo si modifica solo `dati/musica.js`.
- **Come suona**: durante idle e domande c'e' sempre lo stesso loop base (pad, sub basso, hat leggero, arpeggio). Alla carta finale entra la variazione dell'archetipo (stesso tempo e stessa tonalita'): gli strati cambiano con una dissolvenza di 1,5 s sul prossimo battuta. Con RIPROVA, Esc o idle si torna al loop base con la stessa dissolvenza.
- **Cambiare un pattern**: ogni strato e' `{ codice, livello, orbita }`; `codice` e' Strudel (non scrivere `.gain(...)` ne' campioni). `arpeggio("0 . 2 ...")` e `melodia("0 1 2 ...")` costruiscono le note sugli accordi Dm | Bb | Gm | Am. Una variazione toglie strati con `rimuovi` e ne aggiunge con `aggiungi`.
- **Volume e silenzio**: tasto `M` = muto/non muto, `+` e `-` = volume (passo 10%); lo stato resta nel browser (localStorage). L'indicatore `AUDIO ●` sta nell'idle accanto a `SCHEDA ●`. Con `?muto=1` non parte nulla (nemmeno il download di Strudel). Il volume di partenza e' `MUSICA.volume` (0,35); c'e' anche un limitatore contro i picchi.
- **Primo gesto**: Chrome blocca l'audio finche' non c'e' un gesto (clic, tocco, tasto). Fino ad allora in basso compare `<TOCCA PER L'AUDIO>`; al primo gesto la musica entra piano e l'etichetta sparisce. Gli scatti della rotella Arduino possono sbloccare l'audio solo se la pagina ha gia' ricevuto un gesto vero.
- **Nessuna scritta sull'audio**: se Chrome blocca l'audio non compare piu' nessun pulsante; la musica parte al primo clic o tasto (non basta la rotella del mouse) e, se si ferma per qualsiasi motivo (contesto sospeso, scheduler fermo, collegamento perso), un guardiano la riaccende da solo entro ~4 secondi (`Musica.stato().riavvii` conta i riavvii).
- **Totem**: per avere l'audio subito, senza nessun gesto, si apre il sito con i file `strumenti/avvia-totem-mac.command` (doppio clic) o `strumenti/avvia-totem-windows.bat`: sono Chrome a schermo intero con `--autoplay-policy=no-user-gesture-required`. Per le prove in una finestra normale: `strumenti/avvia-prova-mac.command`. Un sito non puo' far partire l'audio da solo in un Chrome normale (e' una regola del browser): serve questa opzione di avvio.
- **Modalita' chiosco** (audio subito, senza gesto): avviare Chrome con `--autoplay-policy=no-user-gesture-required`.
  - macOS: `open -a "Google Chrome" --args --kiosk --autoplay-policy=no-user-gesture-required https://brain-test.brain-test.workers.dev`
  - Windows: `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --autoplay-policy=no-user-gesture-required https://brain-test.brain-test.workers.dev`
- **Se Strudel non parte**: un solo avviso in console e il sito va avanti senza audio. Per le prove, `Musica.stato()` dice modo (base/variazione), archetipo, stato dell'audio e strati attivi; `Musica.misura(ms)` restituisce il livello (RMS e picco in dBFS).
