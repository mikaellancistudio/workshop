// Utilità condivise: numeri casuali ripetibili, uniform condivise, pausa tra i pezzi di lavoro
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

// Lascia respirare la pagina tra un pezzo di costruzione e l'altro (così non si blocca)
export const respira = () => new Promise((r) => setTimeout(r, 0))

// Impostazioni: arrivano da dati/cervello3d.js (variabile globale CERVELLO3D)
export function impostazioni() {
  const c = window.CERVELLO3D
  if (!c || !c.parametri) throw new Error('dati/cervello3d.js mancante')
  return c
}

// Uniform condivise tra tutti i materiali (colori e tempo). Cambiare uColA/uColB/uAcc cambia i colori di tutto, senza ricostruire nulla.
export function createShared(palette) {
  return {
    uTime: { value: 0 },
    uColA: { value: new THREE.Color(palette.a) },
    uColB: { value: new THREE.Color(palette.b) },
    uAcc: { value: new THREE.Color(palette.accento) },
    uScale: { value: 800 }, // pixel per unità a distanza 1 (per i punti)
    uDim: { value: 1 },     // luminosità per-oggetto (usata dai moduli degli archetipi); 1 = originale
    uFade: { value: 1 },    // 1 = visibile, 0 = invisibile (dissolvenza a grana)
  }
}

// Le cose lontane dalla camera si attenuano un po' (senso di profondità)
export const depthFadeGLSL = /* glsl */ `
float depthFade(vec4 mv){
  float rel = -mv.z - length(cameraPosition);
  return mix(1.0, 0.3, smoothstep(-0.7, 1.1, rel));
}`

// Dissolvenza a grana: ogni elemento ha una soglia casuale h. A uFade = 1 la maschera vale esattamente 1 e il bordo 0: l'aspetto non cambia.
export const fadeGLSL = /* glsl */ `
uniform float uFade; uniform float uDim;
float fHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float fMask(float h){ return uFade >= 0.999 ? 1.0 : smoothstep(h * 0.7, h * 0.7 + 0.3, uFade); }
float fEdge(float m){ return 4.0 * m * (1.0 - m); }`
