/*
  BRAIN TEST · firmware per Arduino Nano (rotella + sensore di distanza)
  ----------------------------------------------------------------------
  Derivato da playbook.ino (Playbook UNIRSM), ridotto a encoder EC11 e sensore di distanza HC-SR04.
  Nessuna libreria esterna.

  Collegamenti
    Encoder EC11   A -> D5, B -> D6, C (centrale) -> GND, pulsante -> A0 e GND (niente 5V)
    HC-SR04        VCC -> 5V, Trig -> D2, Echo -> D3, GND -> GND

  Uscita seriale (115200 baud), una riga ogni ~30 ms:
    enc:12,btn:0,clk:3,dist:34.2
  enc = scatti con segno (cresce girando in un verso, cala nell'altro)
  btn = 1 mentre il pulsante e' premuto
  clk = numero di clic dall'accensione (il sito conta le DIFFERENZE tra una riga e l'altra)
  dist = distanza in cm dell'oggetto o della persona davanti al sensore; -1 = nessuna eco (nessuno davanti o fuori portata, circa 4 m)
*/

const uint8_t ENC_A_PIN = 5;   // PD5
const uint8_t ENC_B_PIN = 6;   // PD6
const uint8_t ENC_SW_PIN = A0; // PC0, usato come ingresso digitale
const uint8_t TRIG_PIN = 2;
const uint8_t ECHO_PIN = 3;    // INT1
const unsigned long ECHO_TIMEOUT = 25000; // microsecondi, circa 4 m

const unsigned long PERIOD_MS = 30; // ~33 letture al secondo
unsigned long lastSend = 0;

// ------------------------------------------------------------------ encoder
// Letto a interrupt, per non perdere scatti anche se si gira in fretta.
volatile long encPos = 0;          // scatti totali con segno
volatile uint8_t encState = 3;     // ultimo stato dei contatti A e B
volatile int8_t encAcc = 0;        // movimento accumulato dentro uno scatto
volatile unsigned int clicks = 0;  // numero di pressioni
volatile unsigned long lastSwEdge = 0;

// Tabella della quadratura: da (stato precedente, stato nuovo) a -1, 0, +1
const int8_t QUAD[16] = {0, -1, 1, 0, 1, 0, 0, -1, -1, 0, 0, 1, 0, 1, -1, 0};

ISR(PCINT2_vect) { // cambia D5 o D6
  uint8_t s = (PIND >> 5) & 3;
  encAcc += QUAD[(encState << 2) | s];
  encState = s;
  if (s == 3) { // a riposo i due contatti sono aperti: fine dello scatto
    if (encAcc >= 2) encPos++;
    else if (encAcc <= -2) encPos--;
    encAcc = 0;
  }
}

ISR(PCINT1_vect) { // cambia A0: conta le pressioni, ignorando i rimbalzi (30 ms)
  unsigned long now = millis();
  if (!(PINC & 1) && now - lastSwEdge > 30) clicks++;
  lastSwEdge = now;
}

void encoderInit() {
  pinMode(ENC_A_PIN, INPUT_PULLUP);
  pinMode(ENC_B_PIN, INPUT_PULLUP);
  pinMode(ENC_SW_PIN, INPUT_PULLUP);
  delay(2);
  encState = (PIND >> 5) & 3;
  PCMSK2 |= _BV(PCINT21) | _BV(PCINT22); // D5, D6
  PCMSK1 |= _BV(PCINT8);                 // A0
  PCIFR = _BV(PCIF1) | _BV(PCIF2);       // scarta gli eventi dell'avvio
  PCICR |= _BV(PCIE1) | _BV(PCIE2);
}

// ------------------------------------------------------------------ HC-SR04
// Eco misurata a interrupt (D3 = INT1): il loop non si ferma e l'encoder resta preciso. Come nel Playbook.
volatile unsigned long echoStart = 0, echoWidth = 0;

void echoISR() {
  if (PIND & _BV(3)) echoStart = micros();
  else if (echoStart) { echoWidth = micros() - echoStart; echoStart = 0; }
}

// Restituisce l'ultima misura e fa partire la successiva.
float readDistanceCm() {
  noInterrupts();
  unsigned long us = echoWidth;
  echoWidth = 0;
  interrupts();
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  if (us == 0 || us > ECHO_TIMEOUT) return -1;
  return us / 58.0; // andata e ritorno a ~343 m/s
}

// ------------------------------------------------------------------ setup / loop
void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  attachInterrupt(digitalPinToInterrupt(ECHO_PIN), echoISR, CHANGE);
  encoderInit();
  Serial.println(F("# brain_test firmware v2 - encoder + distanza"));
}

void loop() {
  unsigned long now = millis();
  if (now - lastSend < PERIOD_MS) return;
  lastSend = now;

  noInterrupts(); // legge i due contatori senza che cambino a meta'
  long enc = encPos;
  unsigned int clk = clicks;
  interrupts();
  int btn = digitalRead(ENC_SW_PIN) == LOW;
  float dist = readDistanceCm();

  Serial.print(F("enc:"));  Serial.print(enc);
  Serial.print(F(",btn:")); Serial.print(btn);
  Serial.print(F(",clk:")); Serial.print(clk);
  Serial.print(F(",dist:")); Serial.print(dist, 1);
  Serial.println();
}
