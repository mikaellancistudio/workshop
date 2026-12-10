// Utilità condivise: numeri casuali ripetibili, parametri, uniform condivise
import * as THREE from 'three'

// Generatore casuale con seme (stesso cervello a ogni avvio)
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Valori iniziali del pannello Tweakpane
export const defaultParams = {
  colorA: '#8a5cff',      // viola
  colorB: '#3f7dff',      // blu
  accent: '#ff9a2a',      // arancio
  pulseSpeed: 0.9,        // velocità impulsi (unità/secondo)
  pulseDensity: 0.3,     // quota di percorsi con impulso attivo
  pulseTrail: 0.22,       // lunghezza scia
  burstRate: 0.9,         // raffiche di "scarica" al secondo
  filamentOpacity: 0.2,
  filamentAmount: 0.85,
  surfaceOpacity: 0.35,
  neuronGlow: 1.0,
  bloomStrength: 0.5,
  bloomRadius: 0.4,
  bloomThreshold: 0.25,
  autoRotate: 0.8,
  // SUPERPOWERS (solo per prove)
  spFreeze: false,   // Ferma il tempo
  spFly: false,      // Vola
  spInvisible: false, // Invisibilità
  spClone: false,    // Clonazione
  spSpeed: false,    // Supervelocità
}

// Uniform condivise tra tutti i materiali (colori e tempo)
export function createShared(p) {
  return {
    uTime: { value: 0 },
    uColA: { value: new THREE.Color(p.colorA) },
    uColB: { value: new THREE.Color(p.colorB) },
    uAcc: { value: new THREE.Color(p.accent) },
    uScale: { value: 800 }, // pixel per unità a distanza 1 (per i punti)
    uDim: { value: 1 },     // luminosità per-oggetto (solo cloni piccoli); 1 = originale
    uFade: { value: 1 },    // 1 = visibile, 0 = invisibile (dissolvenza a grana)
  }
}

// Le cose lontane dalla camera si attenuano un po' (senso di profondità)
export const depthFadeGLSL = /* glsl */ `
float depthFade(vec4 mv){
  float rel = -mv.z - length(cameraPosition);
  return mix(1.0, 0.3, smoothstep(-0.7, 1.1, rel));
}`

// Dissolvenza a grana (Invisibilità): ogni elemento ha una soglia casuale h.
// A uFade = 1 la maschera vale esattamente 1 e il bordo 0: l'aspetto originale non cambia.
export const fadeGLSL = /* glsl */ `
uniform float uFade; uniform float uDim;
float fHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float fMask(float h){ return uFade >= 0.999 ? 1.0 : smoothstep(h * 0.7, h * 0.7 + 0.3, uFade); }
float fEdge(float m){ return 4.0 * m * (1.0 - m); }`
