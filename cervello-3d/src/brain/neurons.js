// Neuroni: corpo cellulare luminoso + dendriti che si ramificano + sinapsi sulle punte
import * as THREE from 'three'
import { createLineMaterial, createFilamentLines } from './filaments.js'
import { createPointMaterial } from './sprites.js'

export function createNeurons(rng, sampleSurface, shared, count = 420) {
  const group = new THREE.Group()
  const somaPos = [], somaSize = [], somaPhase = [], somaMix = []
  const synPos = [], synSize = [], synPhase = [], synMix = []
  const segs = [] // {a:[x,y,z], b:[x,y,z], depth, rand, mix, acc}
  const o = {}
  const dir = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)

  // Un ramo: 3 trattini con piccole curve; poi si divide in 2 (o 3) rami più corti
  function grow(x, y, z, d, len, depth, rand, mix, acc) {
    for (let s = 0; s < 3; s++) {
      d.x += (rng() - 0.5) * 0.7; d.y += (rng() - 0.5) * 0.7; d.z += (rng() - 0.5) * 0.7
      d.normalize()
      const nx = x + d.x * len / 3, ny = y + d.y * len / 3, nz = z + d.z * len / 3
      segs.push({ a: [x, y, z], b: [nx, ny, nz], depth, rand, mix, acc })
      x = nx; y = ny; z = nz
    }
    if (depth < 2) {
      const kids = rng() < 0.4 ? 3 : 2
      for (let k = 0; k < kids; k++) {
        const nd = new THREE.Vector3(d.x + (rng() - 0.5) * 1.3, d.y + (rng() - 0.5) * 1.3, d.z + (rng() - 0.5) * 1.3).normalize()
        grow(x, y, z, nd, len * 0.7, depth + 1, rand, mix, acc)
      }
    } else {
      // sinapsi: punto luminoso sulla punta
      if (rng() < 0.3) synPos.push(x, y, z); else return
      synSize.push(0.006 + rng() * 0.006); synPhase.push(rng()); synMix.push(0.3 + 0.7 * rng())
    }
  }

  for (let i = 0; i < count; i++) {
    sampleSurface(rng, o)
    const orange = rng() < 0.55
    const rand = rng()
    const mix = rng(), acc = orange ? 0.8 : 0.1
    // un filo di spostamento verso l'esterno così il soma sta sopra i filamenti
    const px = o.x + o.nx * 0.006, py = o.y + o.ny * 0.006, pz = o.z + o.nz * 0.006
    somaPos.push(px, py, pz)
    somaSize.push(0.012 + rng() * 0.012); somaPhase.push(rng()); somaMix.push(orange ? 0.85 : 0.15)
    const nDend = 4 + Math.floor(rng() * 3)
    for (let k = 0; k < nDend; k++) {
      dir.set(o.nx * 0.9 + (rng() - 0.5) * 1.6, o.ny * 0.9 + (rng() - 0.5) * 1.6, o.nz * 0.9 + (rng() - 0.5) * 1.6).normalize()
      grow(px, py, pz, dir, 0.03 + rng() * 0.03, 0, rand, mix, acc)
    }
  }

  // linee dei dendriti
  const items = segs.map((s) => ({
    pts: new Float32Array([...s.a, ...s.b]),
    rand: s.rand, mix: s.mix, acc: Math.min(1, s.acc + s.depth * 0.15), int: 1.0 - s.depth * 0.22,
  }))
  const lineMat = createLineMaterial(shared, 0.7)
  const dendrites = createFilamentLines(items, lineMat)
  group.add(dendrites)

  const mk = (pos, size, phase, mix, glow) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 1))
    const m = createPointMaterial(shared, true, glow)
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    return p
  }
  const somas = mk(somaPos, somaSize, somaPhase, somaMix, 1.0)
  const synapses = mk(synPos, synSize, synPhase, synMix, 0.8)
  group.add(somas, synapses)
  return { group, lineMat, somaMat: somas.material, synMat: synapses.material }
}
