// Races the four rivals from reference/rivals-lake.json with their clay skins.
// Query: ?set=<folder under public/> (default modal = Part 1 output; skins = reference GLBs; triposr = fallback model), ?focus=<id part>, ?ghost=1 (physics capsules over the skin),
//        ?mode=legs|chain|ride (force a binding mode), ?view=side|front|top
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'
import { fitClaySkin } from '../clay-skin.js'
import { makeSurfaceFx } from '../surface-fx.js'

const qs = new URLSearchParams(location.search)
// track=lake|ridge|peak|village: the game's own sim.js and fixtures (obstacles included); otherwise the reference copy
const track = qs.get('track')
const { Racer } = track ? await import('../../web/src/sim.js') : await import('../reference/sim.js')
const rivals = track?.startsWith('test-') ? await (await fetch(`./${track}.json`)).json() // effect tests: a fixture copy with other surfaces in meta.track
  : track ? (await import(`../../web/public/fixtures/rivals-${track}.json`)).default : (await import('../reference/rivals-lake.json')).default
const set = qs.get('set') || 'modal'
const focus = qs.get('focus')
const ghost = qs.get('ghost') === '1'
const view = qs.get('view') || 'side'
const hud = document.getElementById('hud')

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#cfe6f5')
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 200)
scene.add(new THREE.HemisphereLight('#ffffff', '#b59b72', 1.6))
const sun = new THREE.DirectionalLight('#ffffff', 2.2)
sun.position.set(-4, 10, 6)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 })
scene.add(sun, sun.target)
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight) })

const mj = await load({ locateFile: () => wasm })
const LANE = 2.2
const groundColors = { sand: '#e2c48a', ice: '#d8f0ff', snow: '#f7f7f7', grass: '#6aa84f', mud: '#6b4a2e', jelly: '#e8505b' }
let x0 = 0
for (const [world, len] of rivals[0].race.meta.track) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, LANE * rivals.length + 2), new THREE.MeshStandardMaterial({ color: groundColors[world] || '#ccc' }))
  g.position.set(x0 + len / 2, -0.05, (LANE * (rivals.length - 1)) / 2)
  g.receiveShadow = true
  scene.add(g)
  x0 += len
}

let manifest = {}
try { manifest = await (await fetch(`./${set}/skins.json`)).json() } catch {}
const loader = new GLTFLoader()
const entries = []
for (const [lane, c] of rivals.entries()) {
  const racer = new Racer(mj, c)
  const group = new THREE.Group()
  group.position.z = lane * LANE // each racer gets its own lane; physics y stays ~0
  scene.add(group)
  const plain = plainBody(racer, c.colors)
  group.add(plain.object3D)
  const e = { c, racer, group, plain, skin: null, report: null, ms: [] }
  const entry = manifest[c.id] ?? manifest[c.guess], file = typeof entry === 'string' ? entry : entry?.file, guess = entry?.guess || c.guess
  if (file) {
    try {
      const gltf = await loader.loadAsync(`./${set}/${file}`)
      const { skin, report } = fitClaySkin(gltf.scene, racer, { guess, ...(qs.get('mode') ? { mode: qs.get('mode') } : {}) })
      e.report = report
      if (skin) {
        e.skin = skin
        const zUp = new THREE.Group() // the game mounts the skin in a z-up group in the simulator's axes
        zUp.rotation.x = -Math.PI / 2
        zUp.add(skin.object3D)
        group.add(zUp)
        plain.object3D.visible = ghost
        if (ghost) plain.ghost()
      }
    } catch (err) { e.report = { ok: false, reason: 'load failed: ' + err.message } }
  } else e.report = { ok: false, reason: 'no clay GLB' }
  entries.push(e)
}

/** The plain clay body: one capsule/sphere per physics geom (what the game shows without a skin). */
function plainBody(racer, colors) {
  const object3D = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: colors?.[0] || '#c98a3c', roughness: 0.8 })
  const mat2 = new THREE.MeshStandardMaterial({ color: colors?.[1] || colors?.[0] || '#8a5a24', roughness: 0.8 })
  const items = racer.shapes().map((s) => {
    const geo = s.kind === 'sphere' ? new THREE.SphereGeometry(s.radius, 16, 12) : new THREE.CapsuleGeometry(s.radius, 2 * s.halfLength, 6, 12)
    const m = new THREE.Mesh(geo, s.body === 1 ? mat : mat2)
    m.castShadow = true
    m.matrixAutoUpdate = false
    object3D.add(m)
    return { m, g: s.geom, capsule: s.kind !== 'sphere' }
  })
  const R = new THREE.Matrix4()
  return {
    object3D,
    ghost() { for (const it of items) it.m.material = new THREE.MeshBasicMaterial({ color: '#ff2a6d', wireframe: true }) },
    update() {
      const p = racer.data.geom_xpos, x = racer.data.geom_xmat
      for (const { m, g } of items) {
        const e = x.subarray ? x.subarray(9 * g, 9 * g + 9) : x.slice(9 * g, 9 * g + 9)
        // MuJoCo rotation rows -> three axes (x, z, -y)
        R.set(e[0], e[2], -e[1], p[3 * g], e[6], e[8], -e[7], p[3 * g + 2], -e[3], -e[5], e[4], -p[3 * g + 1], 0, 0, 0, 1)
        m.matrix.copy(R) // MuJoCo's capsule axis (local z) maps to three's local y, CapsuleGeometry's axis
      }
    },
  }
}

// fx=1|low: surface effects for all racers; the demo's lanes are LANE apart along three's z (= -MuJoCo y)
const fxq = qs.get('fx')
const fx = fxq ? makeSurfaceFx(entries.map((e) => e.racer), { quality: fxq === 'low' ? 'low' : 'high', lane: (r, i) => r.y - i * LANE }) : null
if (fx) { const zUp = new THREE.Group(); zUp.rotation.x = -Math.PI / 2; zUp.add(fx.object3D); scene.add(zUp) }
const fxMs = []

hud.innerHTML = entries.map((e) => `<div class="${e.skin ? 'ok' : 'bad'}"><b>${e.c.name}</b>: ${e.skin ? 'clay skin: ' + e.report.mode + (e.report.style ? '/' + e.report.style : '') : 'plain body'}${e.report?.reason ? ' - ' + e.report.reason : ''}${e.report?.ms ? ` (fit ${e.report.ms} ms)` : ''}</div>`).join('') + '<div id="perf"></div>'
window.__report = entries.map((e) => ({ id: e.c.id, skinned: !!e.skin, report: e.report }))

const clock = new THREE.Clock()
let frames = 0
const controls = { throttle: 1, steer: 0, gear: 0 }
function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 30)
  for (const e of entries) {
    e.racer.update(dt, controls)
    if (qs.get('daze') === '1' && e.racer.time % 2.5 < dt) e.racer.dazed = 0.7 // test the tumble (the game's sim sets this on a hit)
    if (e.racer.dazed > 0) e.racer.dazed = Math.max(0, e.racer.dazed - dt) // reference sim.js has no dazed timer
    if (e.racer.x > e.racer.finishX + 2) e.racer.reset()
    e.plain.update()
    if (e.skin) {
      const t = performance.now()
      e.skin.update()
      e.ms.push(performance.now() - t)
      if (e.ms.length > 300) e.ms.shift()
    }
  }
  if (fx) { const t = performance.now(); fx.update(dt, camera); fxMs.push(performance.now() - t); if (fxMs.length > 300) fxMs.shift() }
  const tgt = focus && entries.find((e) => e.c.id.includes(focus))
  const camX = tgt ? tgt.racer.x : entries.reduce((s, e) => s + Math.min(e.racer.x, e.racer.finishX), 0) / entries.length
  const fz = tgt ? tgt.group.position.z : 0
  const d = focus ? 4.5 : 9
  const g33 = (33 * Math.PI) / 180 // game camera: behind the racer, 33 degrees to the side
  const off = { side: [0.2 * d, 0.35 * d, d], front: [d, 0.3 * d, 0.15 * d], top: [0.01, d, 0.01], game: [-0.8 * d * Math.cos(g33), 0.4 * d, 0.8 * d * Math.sin(g33)] }[view]
  camera.position.set(camX + off[0], off[1], (focus ? fz : (LANE * (entries.length - 1)) / 2) + off[2])
  camera.lookAt(camX, focus ? 0.35 : 0.3, focus ? fz : (LANE * (entries.length - 1)) / 2)
  if (view === 'game') { // Race.tsx: 5.15 m back, 2.15 m up, 33 degrees to the side, looking 1.12 m ahead
    const zc = focus ? fz : 0
    camera.position.set(camX - Math.cos(g33) * 5.15, 2.15, zc + Math.sin(g33) * 5.15)
    camera.lookAt(camX + 1.12, 0.92, zc - 0.42)
  }
  sun.position.set(camX - 4, 10, 6); sun.target.position.set(camX, 0, 2)
  renderer.render(scene, camera)
  if (++frames % 30 === 0) {
    const perf = entries.filter((e) => e.skin).map((e) => `${e.c.name} ${(e.ms.reduce((a, b) => a + b, 0) / e.ms.length).toFixed(3)} ms`)
    document.getElementById('perf').textContent = 'skin.update(): ' + (perf.join(', ') || 'none') + (fx ? ` | fx.update(): ${(fxMs.reduce((a, b) => a + b, 0) / fxMs.length).toFixed(3)} ms` : '')
    window.__perf = Object.fromEntries(entries.filter((e) => e.skin).map((e) => [e.c.id, e.ms.reduce((a, b) => a + b, 0) / e.ms.length]))
    window.__t = entries[0].racer.time
  }
  requestAnimationFrame(frame)
}
frame()
