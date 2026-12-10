// Kit per gli archetipi: mattoncini condivisi, nello stile del cervello
// (linee e punti luminosi, fusione additiva, stessa palette, dissolvenza e profondità rispettate).
//
//   glowLineMaterial(shared, opts)              materiale per LineSegments luminosi
//   glowLines(shared, positions, opts)          LineSegments pronti (coppie di punti a due a due)
//   glowPointsMaterial(shared, opts)            materiale per punti luminosi (alone + nucleo)
//   glowPoints(shared, positions, opts)         Points pronti
//   createGlyphAtlas(opts)                      atlante di caratteri (canvas) per cifre/simboli
//   glyphPointsMaterial(shared, atlas, opts)    materiale per punti che mostrano un carattere dell'atlante
//   glyphPoints(shared, atlas, positions, opts) Points di caratteri pronti
//   rng(seed)                                   generatore casuale con seme (funzione che dà 0..1)
//   disposeObject(obj)                          libera geometrie, materiali e texture di un oggetto
import * as THREE from 'three'
import { depthFadeGLSL, fadeGLSL, mulberry32 } from '../common.js'
import { createPointMaterial } from '../sprites.js'

export const rng = mulberry32

// ---------- LINEE ----------
const lVert = /* glsl */ `
attribute float aRand; attribute float aMix; attribute float aAcc; attribute float aInt;
uniform float uTime; uniform float uOpacity; uniform float uShimmer;
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc;
varying vec4 vC;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position + aRand));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float shimmer = 1.0 - uShimmer + uShimmer * (0.5 + 0.5 * sin(uTime * 0.9 + aRand * 80.0));
  vec3 c = mix(mix(uColA, uColB, aMix), uAcc, aAcc);
  vC = vec4(c * 1.15, uOpacity * aInt * shimmer * depthFade(mv) * fm * uDim * (1.0 + fEdge(fm) * 1.2));
  gl_Position = projectionMatrix * mv;
}`
const lFrag = /* glsl */ `
varying vec4 vC;
void main(){ if (vC.a < 0.003) discard; gl_FragColor = vC; }`

// opts: { opacity=0.6, shimmer=0.2 }. Uniform modificabili: material.uniforms.uOpacity.value
export function glowLineMaterial(shared, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFade: shared.uFade, uDim: shared.uDim, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc,
      uOpacity: { value: opts.opacity ?? 0.6 }, uShimmer: { value: opts.shimmer ?? 0.2 },
    },
    vertexShader: lVert, fragmentShader: lFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

// positions: array/Float32Array x,y,z (due vertici per segmento).
// opts: { material, opacity, mix (0 viola..1 blu, numero o array per vertice), acc (0..1 arancio, numero o array),
//         int (intensità, numero o array), seed }
export function glowLines(shared, positions, opts = {}) {
  const pos = positions instanceof Float32Array ? positions : new Float32Array(positions)
  const n = pos.length / 3
  const r = mulberry32(opts.seed ?? 1)
  const fill = (v, def) => {
    const a = new Float32Array(n)
    for (let i = 0; i < n; i++) a[i] = v === undefined ? def : typeof v === 'number' ? v : v[i]
    return a
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const rand = new Float32Array(n)
  for (let i = 0; i < n; i += 2) { rand[i] = rand[i + 1] = r() }
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1))
  g.setAttribute('aMix', new THREE.BufferAttribute(fill(opts.mix, 0.5), 1))
  g.setAttribute('aAcc', new THREE.BufferAttribute(fill(opts.acc, 0), 1))
  g.setAttribute('aInt', new THREE.BufferAttribute(fill(opts.int, 1), 1))
  const l = new THREE.LineSegments(g, opts.material || glowLineMaterial(shared, opts))
  l.frustumCulled = false
  return l
}

// ---------- PUNTI ----------
// opts: { glow=1, twinkle=true }. Uniform modificabile: material.uniforms.uGlow.value
export function glowPointsMaterial(shared, opts = {}) {
  return createPointMaterial(shared, opts.twinkle ?? true, opts.glow ?? 1)
}

// positions: x,y,z per punto. opts: { size (numero o array, unità di scena ~0.01), mix, phase, material, glow, twinkle, seed }
// mix: 0 = viola/blu .. 1 = arancio (numero o array)
export function glowPoints(shared, positions, opts = {}) {
  const pos = positions instanceof Float32Array ? positions : new Float32Array(positions)
  const n = pos.length / 3
  const r = mulberry32(opts.seed ?? 1)
  const arr = (v, def, f) => {
    const a = new Float32Array(n)
    for (let i = 0; i < n; i++) a[i] = v === undefined ? (f ? f() : def) : typeof v === 'number' ? v : v[i]
    return a
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSize', new THREE.BufferAttribute(arr(opts.size, 0.012), 1))
  g.setAttribute('aPhase', new THREE.BufferAttribute(arr(opts.phase, 0, r), 1))
  g.setAttribute('aMix', new THREE.BufferAttribute(arr(opts.mix, 0.2), 1))
  const p = new THREE.Points(g, opts.material || glowPointsMaterial(shared, opts))
  p.frustumCulled = false
  return p
}

// ---------- ATLANTE DI CARATTERI ----------
// opts: { chars='0123456789', cell=64, font='bold 44px monospace', color='#ffffff' }
// Ritorna { texture, cols, rows, count, chars, dispose() }. Il carattere i occupa la cella (i % cols, i / cols);
// la riga 0 sta in alto nel canvas. Il canvas è bianco su trasparente: il colore lo dà il materiale.
export function createGlyphAtlas(opts = {}) {
  const chars = [...(opts.chars ?? '0123456789')]
  const cell = opts.cell ?? 64
  const cols = Math.ceil(Math.sqrt(chars.length)), rows = Math.ceil(chars.length / cols)
  const c = document.createElement('canvas')
  c.width = cols * cell; c.height = rows * cell
  const g = c.getContext('2d')
  g.font = opts.font ?? `bold ${Math.round(cell * 0.7)}px monospace`
  g.fillStyle = opts.color ?? '#ffffff'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  chars.forEach((ch, i) => g.fillText(ch, (i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell))
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter
  return { texture, cols, rows, count: chars.length, chars, dispose: () => texture.dispose() }
}

const gVert = /* glsl */ `
attribute float aSize; attribute float aPhase; attribute float aMix; attribute float aGlyph;
uniform float uTime; uniform float uScale; uniform float uGlow; uniform float uCols; uniform float uRows;
varying float vI; varying float vMix; varying vec2 vCell;
${depthFadeGLSL}
${fadeGLSL}
void main(){
  float fm = fMask(fHash(position));
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, (1.0 - fm) * 0.05, 0.0), 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (1.0 + aPhase * 2.0) + aPhase * 60.0);
  gl_PointSize = max(aSize * uScale / -mv.z, 0.0);
  vI = tw * depthFade(mv) * uGlow * fm * uDim * (1.0 + fEdge(fm) * 1.2);
  vMix = aMix;
  vCell = vec2(mod(aGlyph, uCols), floor(aGlyph / uCols));
  gl_Position = projectionMatrix * mv;
}`
const gFrag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uAcc; uniform sampler2D uAtlas; uniform float uCols; uniform float uRows;
varying float vI; varying float vMix; varying vec2 vCell;
void main(){
  vec2 uv = vec2((vCell.x + gl_PointCoord.x) / uCols, 1.0 - (vCell.y + gl_PointCoord.y) / uRows);
  float a = texture2D(uAtlas, uv).a;
  if (a * vI < 0.01) discard;
  vec3 base = mix(mix(uColA, uColB, 0.5), uAcc, vMix);
  gl_FragColor = vec4(base * 1.3 + vec3(1.0, 0.95, 0.85) * 0.15, a * vI);
}`

// opts: { glow=1 }. Attributo per punto: aGlyph = indice del carattere nell'atlante.
export function glyphPointsMaterial(shared, atlas, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime, uFade: shared.uFade, uDim: shared.uDim, uScale: shared.uScale, uColA: shared.uColA, uColB: shared.uColB, uAcc: shared.uAcc,
      uGlow: { value: opts.glow ?? 1 }, uAtlas: { value: atlas.texture }, uCols: { value: atlas.cols }, uRows: { value: atlas.rows },
    },
    vertexShader: gVert, fragmentShader: gFrag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
}

// positions: x,y,z per punto. opts: { glyph (indice o array, default casuale), size=0.03, mix, phase, seed, glow }
export function glyphPoints(shared, atlas, positions, opts = {}) {
  const pos = positions instanceof Float32Array ? positions : new Float32Array(positions)
  const n = pos.length / 3
  const r = mulberry32(opts.seed ?? 1)
  const arr = (v, f) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = v === undefined ? f() : typeof v === 'number' ? v : v[i]; return a }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSize', new THREE.BufferAttribute(arr(opts.size ?? 0.03, () => 0.03), 1))
  g.setAttribute('aPhase', new THREE.BufferAttribute(arr(opts.phase, r), 1))
  g.setAttribute('aMix', new THREE.BufferAttribute(arr(opts.mix, () => (r() < 0.25 ? 0.85 : 0.15)), 1))
  g.setAttribute('aGlyph', new THREE.BufferAttribute(arr(opts.glyph, () => Math.floor(r() * atlas.count)), 1))
  const p = new THREE.Points(g, opts.material || glyphPointsMaterial(shared, atlas, opts))
  p.frustumCulled = false
  return p
}

// ---------- PULIZIA ----------
// Libera geometrie, materiali e texture di un oggetto e dei suoi figli. `skip` = Set di risorse da non toccare
// (quelle del cervello, condivise). Le texture dentro gli uniform (es. uAtlas) vengono liberate.
export function disposeObject(obj, skip) {
  obj.traverse((o) => {
    if (o.geometry && !skip?.has(o.geometry)) o.geometry.dispose()
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    for (const m of mats) {
      if (skip?.has(m)) continue
      for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose()
      if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture) v.dispose() }
      m.dispose()
    }
  })
}
