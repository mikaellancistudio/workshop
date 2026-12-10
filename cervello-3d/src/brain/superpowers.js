// SUPERPOWERS (solo per prove): cinque effetti indipendenti attivati dalle caselle del pannello.
//
// COMBINAZIONI
// - Ferma il tempo ha la precedenza su Supervelocità: a tempo fermo la velocità extra non avanza
//   e la vibrazione si ferma subito. Il livello di velocità resta "congelato" (le scie non cambiano
//   forma) e riprende a muoversi quando il tempo riparte.
// - Il "tempo" fermo è quello della simulazione (impulsi, luccichio, raffiche, rotazione automatica,
//   oscillazione di volo, particelle del propulsore, moto dei cloni). La camera resta libera.
//   Le transizioni (alzarsi/abbassarsi, comparsa dei cloni, dissolvenza) usano il tempo reale, così
//   attivare o togliere una casella funziona sempre e non resta nulla "a mezz'aria".
// - Invisibilità + Clonazione: i cloni condividono i materiali, quindi si dissolvono insieme all'originale.
// - Vola + Clonazione: si alza solo l'originale con il propulsore; i cloni hanno il loro moto.
// - Tutto è ricalcolato ogni frame dai flag: nessuno stato residuo se si cambia casella in fretta.
import * as THREE from 'three'
import { createThruster } from './thruster.js'
import { mulberry32 } from './common.js'

const damp = (cur, target, tau, dt) => cur + (target - cur) * (1 - Math.exp(-dt / tau))
const easeOutBack = (x) => { const c = 1.70158, u = x - 1; return 1 + (c + 1) * u * u * u + c * u * u }

const N_CLONES = 6
const CLONE_GAP = 0.35     // secondi tra una copia e la successiva
const CLONE_IN = 0.8       // durata comparsa
const CLONE_OUT = 0.45     // durata scomparsa
// angolo, raggio (in raggi del cervello), altezza (in raggi), scala
const SLOTS = [
  [0.4, 2.1, 0.25, 0.55], [1.5, 2.4, 0.8, 0.4], [2.6, 2.2, -0.6, 0.7],
  [3.5, 2.7, 0.9, 0.35], [4.4, 2.3, -0.3, 0.6], [5.4, 2.7, 0.5, 0.45],
]

// ctx: { root, scene, camera, controls, shared, pulses, bloom, params }
export function createSuperpowers(ctx) {
  const { root, scene, camera, controls, shared, pulses, bloom, params } = ctx

  // misure del cervello (per propulsore e posizione dei cloni)
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3())
  const R = Math.max(size.x, size.y, size.z) / 2
  const LIFT = 0.55 * R

  // stato
  let rt = 0                  // tempo reale
  let ts = 1                  // scala del tempo 0..1 (Ferma il tempo)
  let sp = 0                  // livello Supervelocità 0..1
  let fly = 0                 // livello di volo 0..1
  let flyT = 0                // fase di oscillazione (tempo simulato)
  let thrT = 0                // tempo del propulsore (simulato)
  let uTime = 0, pNow = 0     // orologi simulati
  let fade = 1, fPhase = 0, fWait = 0
  let camK = 1                // distanza camera extra per i cloni

  const st = { simDt: 0, pulseNow: 0 }

  // propulsore
  const thr = createThruster(shared, mulberry32(777))
  const thrGroup = new THREE.Group()
  thr.group.position.set(center.x, box.min.y + 0.14 * R, center.z)
  thrGroup.add(thr.group)
  thrGroup.visible = false
  scene.add(thrGroup)

  // cloni
  const cloneGroup = new THREE.Group()
  scene.add(cloneGroup)
  const ringTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const g = c.getContext('2d')
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grd.addColorStop(0, 'rgba(255,255,255,0.12)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.05)')
    grd.addColorStop(0.72, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.8, 'rgba(255,255,255,0.15)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  // I cloni condividono i materiali: la luminosità per copia si imposta prima di disegnare ogni oggetto.
  // Le copie piccole sarebbero più dense (stessi elementi su meno pixel), quindi le attenuiamo un po'.
  const setDim = (d) => function (r, sc, cam, geo, mat) { shared.uDim.value = d(); mat.uniformsNeedUpdate = true }
  root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) o.onBeforeRender = setDim(() => 1) })
  const slots = new Array(N_CLONES).fill(null)
  let spawnTimer = 0

  function makeClone(i) {
    const [ang, rad, h, sc] = SLOTS[i]
    const holder = new THREE.Group()
    const inner = root.clone()   // condivide geometrie e materiali: stesso aspetto e stessa animazione
    const c0 = { dim: 0 }
    inner.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) o.onBeforeRender = setDim(() => c0.dim) })
    inner.position.copy(center).multiplyScalar(-1); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1)
    holder.add(inner)
    const base = new THREE.Vector3(Math.cos(ang) * rad * R, h * R, Math.sin(ang) * rad * R)
    holder.position.copy(base); holder.scale.setScalar(0.0001)
    const mat = new THREE.SpriteMaterial({ map: ringTex, color: 0xa98bff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false })
    const sprite = new THREE.Sprite(mat)
    sprite.position.copy(base)
    cloneGroup.add(holder, sprite)
    return { i, holder, inner, sprite, mat, base, sc, c0, u: 0, target: 1, flash: 0, t: i * 1.7, ph: i * 2.1 }
  }
  function removeClone(c) {
    cloneGroup.remove(c.holder, c.sprite)
    c.mat.dispose()
    slots[c.i] = null
  }

  function updateClones(dt, simDt) {
    const want = params.spClone
    // comparsa / scomparsa una alla volta
    spawnTimer -= dt
    if (spawnTimer <= 0) {
      if (want) {
        for (let i = 0; i < N_CLONES; i++) {
          const c = slots[i]
          if (!c) { slots[i] = makeClone(i); spawnTimer = CLONE_GAP; break }
          if (c.target === 0) { c.target = 1; c.flash = 0; spawnTimer = CLONE_GAP; break }
        }
      } else {
        for (let i = N_CLONES - 1; i >= 0; i--) {
          const c = slots[i]
          if (c && c.target === 1) { c.target = 0; c.flash = 0; spawnTimer = CLONE_GAP; break }
        }
      }
    }
    let alive = 0
    for (let i = 0; i < N_CLONES; i++) {
      const c = slots[i]
      if (!c) continue
      alive++
      c.u = c.target ? Math.min(1, c.u + dt / CLONE_IN) : c.u - dt / CLONE_OUT
      if (c.u <= 0 && !c.target) { removeClone(c); continue }
      c.t += simDt
      const k = Math.max(c.u, 0), s = c.sc * Math.max(easeOutBack(k), 0.0001)
      c.holder.scale.setScalar(s)
      c.c0.dim = Math.min(1, Math.pow(s, 0.7) * 0.95)
      c.holder.position.set(c.base.x, c.base.y + Math.sin(c.t * 0.8 + c.ph) * 0.06 * R, c.base.z)
      c.holder.rotation.set(Math.sin(c.t * 0.35 + c.ph) * 0.18, c.t * (0.18 + 0.05 * (c.i % 3)) + c.ph, Math.sin(c.t * 0.27 + c.ph * 2) * 0.12)
      // anello di lampo (tempo reale, breve)
      c.flash += dt
      const f = Math.min(c.flash / 0.7, 1)
      c.mat.opacity = (1 - f) * (1 - f) * 0.6 * shared.uFade.value
      c.sprite.position.copy(c.holder.position)
      c.sprite.scale.setScalar(c.sc * R * (1.4 + 2.6 * f))
    }
    // camera un po' più lontana finché ci sono cloni (solo variazione relativa: lo zoom dell'utente resta)
    const kT = alive > 0 ? 1.55 : 1
    let nk = damp(camK, kT, 0.8, dt)
    if (Math.abs(nk - kT) < 0.0005) nk = kT
    if (nk !== camK) {
      const r = nk / camK
      camera.position.sub(controls.target).multiplyScalar(r).add(controls.target)
      camK = nk
    }
  }

  const _j = [0, 0, 0, 0, 0, 0]
  function update(dt) {
    rt += dt

    // 1) FERMA IL TEMPO
    const freeze = params.spFreeze
    ts = damp(ts, freeze ? 0 : 1, freeze ? 0.15 : 0.6, dt)
    if (ts < 0.005) ts = 0; else if (ts > 0.995) ts = 1
    const simDt = dt * ts

    // 5) SUPERVELOCITÀ (congelata mentre il tempo è fermo)
    if (!freeze) {
      const t = params.spSpeed ? 1 : 0
      sp = damp(sp, t, t > sp ? 0.5 : 1.0, dt)
      if (sp < 0.001) sp = 0; else if (sp > 0.999) sp = 1
    }
    uTime += simDt * (1 + 1.5 * sp)
    pNow += simDt * (1 + 2 * sp)
    shared.uTime.value = uTime
    const m = pulses.mod
    m.speed = 1 + 3 * sp; m.burst = 1 + 2 * sp; m.trail = 1 + 0.6 * sp; m.bright = 1 + 0.5 * sp
    bloom.strength = params.bloomStrength * (1 + 0.3 * sp)
    controls.autoRotateSpeed = params.autoRotate * ts
    st.simDt = simDt; st.pulseNow = pNow

    // 3) INVISIBILITÀ: ciclo 1.2 s dissolve, 2.5 s invisibile, 1.2 s riappare, 2.5 s visibile
    const rate = dt / 1.2
    if (params.spInvisible) {
      if (fWait > 0) fWait -= dt
      else if (fPhase === 0) { fade = Math.max(0, fade - rate); if (fade === 0) { fPhase = 1; fWait = 2.5 } }
      else { fade = Math.min(1, fade + rate); if (fade === 1) { fPhase = 0; fWait = 2.5 } }
    } else { fade = Math.min(1, fade + rate); fPhase = 0; fWait = 0 }
    const uf = fade * fade * (3 - 2 * fade)
    shared.uFade.value = uf
    const vis = uf > 0.002   // a invisibile non si disegna nulla

    // 2) VOLA (transizione in tempo reale, oscillazione in tempo simulato)
    const ft = params.spFly ? 1 : 0
    fly = damp(fly, ft, ft ? 0.5 : 0.6, dt)
    if (fly < 0.001) fly = 0; else if (fly > 0.999) fly = 1
    flyT += simDt; thrT += simDt * (1 + 0.5 * sp)
    const fe = fly * fly * (3 - 2 * fly)
    const vib = 0.004 * sp * ts   // vibrazione: ferma col tempo
    const w = rt * 1
    for (let i = 0; i < 6; i++) _j[i] = Math.sin(w * (71 + i * 23.7) + i * 1.9) * 0.7 + Math.sin(w * (113 + i * 17.3) + i) * 0.3
    root.position.set(vib * _j[0], LIFT * fe + Math.sin(flyT * 1.6) * 0.035 * R * fe + vib * _j[1], vib * _j[2])
    root.rotation.set(Math.sin(flyT * 0.9 + 1) * 0.04 * fe + vib * _j[3], vib * _j[4], Math.sin(flyT * 1.1) * 0.06 * fe + vib * _j[5])
    root.visible = vis
    thrGroup.visible = vis && fly > 0.002
    if (thrGroup.visible) {
      thrGroup.position.copy(root.position); thrGroup.rotation.copy(root.rotation)
      thr.update(thrT, fe, R * 1.1)
    }

    // 4) CLONAZIONE
    updateClones(dt, simDt)
    cloneGroup.visible = vis
    return st
  }

  function dispose() {
    for (const c of slots) if (c) removeClone(c)
    scene.remove(cloneGroup, thrGroup)
    thr.dispose(); ringTex.dispose()
  }

  return { update, dispose }
}
