// Forma del cervello: viene dal modello FBX (modelli/brain.fbx, percorso in dati/cervello3d.js).
// Dopo il caricamento: mesh unite, centrate, ruotate e scalate alla misura della scena
// (fronte = +z, alto = +y, destra/sinistra = x). Da qui escono anche il campo delle pieghe
// (usato per i filamenti) e il campionamento della superficie (neuroni e fibre).
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { respira, impostazioni } from './common.js'

// Pixel trasparente: il modello cita delle texture che non ci sono, le sostituiamo così (niente 404)
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

// Il modello è già dritto: fronte = +z, alto = +y (verificato guardando i rendering)
const LENGTH = 1.9 // lunghezza fronte-retro in unità di scena
const FOLD_SMOOTH = 14 // quante passate di levigatura per trovare il "livello medio" della superficie
const STEP_K = { cortex: 0.55, cerebellum: 0.7, stem: 1.0 } // distanza tra i filamenti, in deviazioni standard

// Leviga i vertici (media dei vicini) e ritorna lo scarto lungo la normale: negativo nei solchi,
// positivo sulle circonvoluzioni. Segue le vere pieghe del modello.
function foldDepth(geo, iters, lambda) {
  const pos = geo.attributes.position, nrm = geo.attributes.normal, idx = geo.index.array
  const n = pos.count
  const deg = new Uint16Array(n)
  for (let i = 0; i < idx.length; i++) deg[idx[i]] += 2
  const start = new Uint32Array(n + 1)
  for (let i = 0; i < n; i++) start[i + 1] = start[i] + deg[i]
  const fill = start.slice(0, n)
  const adj = new Uint32Array(start[n])
  for (let f = 0; f < idx.length; f += 3)
    for (let k = 0; k < 3; k++) {
      const a = idx[f + k], b = idx[f + ((k + 1) % 3)]
      adj[fill[a]++] = b; adj[fill[b]++] = a
    }
  let cur = Float32Array.from(pos.array), nxt = new Float32Array(cur.length)
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      let sx = 0, sy = 0, sz = 0
      const c = start[i + 1] - start[i]
      for (let j = start[i]; j < start[i + 1]; j++) { const v = adj[j] * 3; sx += cur[v]; sy += cur[v + 1]; sz += cur[v + 2] }
      nxt[i * 3] = cur[i * 3] + lambda * (sx / c - cur[i * 3])
      nxt[i * 3 + 1] = cur[i * 3 + 1] + lambda * (sy / c - cur[i * 3 + 1])
      nxt[i * 3 + 2] = cur[i * 3 + 2] + lambda * (sz / c - cur[i * 3 + 2])
    }
    const t = cur; cur = nxt; nxt = t
  }
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++)
    out[i] = (pos.array[i * 3] - cur[i * 3]) * nrm.array[i * 3] + (pos.array[i * 3 + 1] - cur[i * 3 + 1]) * nrm.array[i * 3 + 1] + (pos.array[i * 3 + 2] - cur[i * 3 + 2]) * nrm.array[i * 3 + 2]
  return out
}

export async function loadBrain() {
  const risposta = await fetch(impostazioni().modello)
  if (!risposta.ok) throw new Error('Modello non trovato: ' + risposta.status)
  const buf = await risposta.arrayBuffer()
  await respira()
  const manager = new THREE.LoadingManager()
  manager.setURLModifier(() => PIXEL)
  const root = new FBXLoader(manager).parse(buf, '')
  await respira()
  root.updateMatrixWorld(true)

  // 1) mesh in coordinate di mondo, vertici uniti (solo posizione)
  const raw = []
  root.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k)
    raw.push({ name: o.name, geo: mergeVertices(g, 1e-3) })
  })

  // 2) centro e scala (sull'insieme dei due emisferi)
  const box = new THREE.Box3()
  for (const r of raw) { r.geo.computeBoundingBox(); box.union(r.geo.boundingBox) }
  const ctr = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  const k = LENGTH / size.z
  const T = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -ctr.y, -ctr.z))
  for (const r of raw) { r.geo.applyMatrix4(T); r.geo.computeVertexNormals(); r.geo.computeBoundingBox() }

  // 3) riconoscimento delle parti: i due emisferi (i più pesanti, divisi dal segno di x),
  // poi cervelletto (più basso e più largo che alto) e tronco/zona profonda (più alta)
  raw.sort((a, b) => b.geo.attributes.position.count - a.geo.attributes.position.count)
  const hemis = raw.slice(0, 2).sort((a, b) => a.geo.boundingBox.getCenter(new THREE.Vector3()).x - b.geo.boundingBox.getCenter(new THREE.Vector3()).x)
  const rest = raw.slice(2).sort((a, b) => (a.geo.boundingBox.max.y - a.geo.boundingBox.min.y) - (b.geo.boundingBox.max.y - b.geo.boundingBox.min.y))
  const ordered = [
    { r: hemis[0], kind: 'cortex' }, { r: hemis[1], kind: 'cortex' },
    { r: rest[0], kind: 'cerebellum' }, { r: rest[1], kind: 'stem' },
  ]

  // 4) campo delle pieghe, normali rivolte verso l'esterno, aree dei triangoli
  const parts = []
  for (const { r, kind } of ordered) {
    await respira() // una pausa per parte: la levigatura è la fase più lenta
    const geo = r.geo
    const c = geo.boundingBox.getCenter(new THREE.Vector3())
    const pa = geo.attributes.position, na = geo.attributes.normal
    let out = 0
    for (let i = 0; i < pa.count; i++) out += na.getX(i) * (pa.getX(i) - c.x) + na.getY(i) * (pa.getY(i) - c.y) + na.getZ(i) * (pa.getZ(i) - c.z)
    if (out < 0) { // maglia con orientamento invertito
      for (let i = 0; i < na.count; i++) na.setXYZ(i, -na.getX(i), -na.getY(i), -na.getZ(i))
    }
    const sulc = foldDepth(geo, FOLD_SMOOTH, 0.5)
    let m = 0
    for (const v of sulc) m += v * v
    const sd = Math.sqrt(m / sulc.length)
    const idx = geo.index.array
    const cum = new Float64Array(idx.length / 3)
    let A = 0
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3()
    for (let f = 0; f < cum.length; f++) {
      a.fromBufferAttribute(pa, idx[f * 3]); b.fromBufferAttribute(pa, idx[f * 3 + 1]); d.fromBufferAttribute(pa, idx[f * 3 + 2])
      A += b.sub(a).cross(d.sub(a)).length() / 2
      cum[f] = A
    }
    parts.push({ name: r.name, geo, field: sulc, step: sd * STEP_K[kind], kind, center: c, bbox: geo.boundingBox, cum })
  }

  // 5) punti di riferimento per i fasci interni (centri degli emisferi, asse del tronco)
  const [hL, hR, cb, stem] = parts
  const hb = hL.bbox.clone().union(hR.bbox)
  const band = (part, y0, y1) => {
    const p = part.geo.attributes.position, s = new THREE.Vector3(); let n = 0
    for (let i = 0; i < p.count; i++) if (p.getY(i) >= y0 && p.getY(i) <= y1) { s.x += p.getX(i); s.y += p.getY(i); s.z += p.getZ(i); n++ }
    return n ? s.multiplyScalar(1 / n) : part.center.clone()
  }
  const sy = stem.bbox.min.y
  const stemAxis = [0.65, 0.45, 0.25, 0.04].map((t) => band(stem, sy + t * (stem.bbox.max.y - sy) - 0.03, sy + t * (stem.bbox.max.y - sy) + 0.03))
  const landmarks = { hb, hemiCenter: [hL.center, hR.center], stemAxis, cerebellum: cb.center }

  // 6) punto casuale sulla superficie (con normale): usato per neuroni e fibre
  const weights = [0.44, 0.44, 0.08, 0.04]
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3()
  function sampleSurface(rng, out, partIndex = -1) {
    for (let tries = 0; tries < 50; tries++) {
      let k = partIndex
      if (k < 0) {
        let r = rng(); k = 0
        while (k < weights.length - 1 && r > weights[k]) { r -= weights[k]; k++ }
      }
      const P = parts[k], cum = P.cum
      // triangolo scelto in proporzione alla sua area (ricerca binaria)
      const target = rng() * cum[cum.length - 1]
      let lo = 0, hi = cum.length - 1
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid }
      const ix = P.geo.index.array, pos = P.geo.attributes.position, nor = P.geo.attributes.normal
      const i0 = ix[lo * 3], i1 = ix[lo * 3 + 1], i2 = ix[lo * 3 + 2]
      let u = rng(), v = rng()
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const w = 1 - u - v
      pa.fromBufferAttribute(pos, i0); pb.fromBufferAttribute(pos, i1); pc.fromBufferAttribute(pos, i2)
      const x = pa.x * w + pb.x * u + pc.x * v
      if (k < 2 && Math.abs(x) < 0.06) continue // salta la parete mediale (fessura)
      out.x = x; out.y = pa.y * w + pb.y * u + pc.y * v; out.z = pa.z * w + pb.z * u + pc.z * v
      let nx = nor.getX(i0) * w + nor.getX(i1) * u + nor.getX(i2) * v
      let ny = nor.getY(i0) * w + nor.getY(i1) * u + nor.getY(i2) * v
      let nz = nor.getZ(i0) * w + nor.getZ(i1) * u + nor.getZ(i2) * v
      const nl = Math.hypot(nx, ny, nz) || 1
      out.nx = nx / nl; out.ny = ny / nl; out.nz = nz / nl; out.part = k
      return out
    }
    return out
  }
  // 7) raggio orizzontale (dal centro, in pianta): serve a inquadrare il cervello mentre gira
  let r2 = 0, yMax = 0
  for (const P of parts) {
    const p = P.geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const d = p.getX(i) * p.getX(i) + p.getZ(i) * p.getZ(i)
      if (d > r2) r2 = d
      const ay = Math.abs(p.getY(i)); if (ay > yMax) yMax = ay
    }
  }
  return { parts, sampleSurface, landmarks, raggio: Math.sqrt(r2), altezzaMezza: yMax }
}
