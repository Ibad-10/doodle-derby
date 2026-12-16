// Demo: ten doodles as toys on treadmills. Four rivals from reference/rivals-lake.json with their own physics,
// six test drawings from doodles/ riding the nearest rival's physics.
// Query: ?only=car,horse  ?view=side|front|back|top|flat  ?throttle=0  ?ghost=1 (physics capsules)
import * as THREE from 'three'
import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'
import { Racer } from './reference/sim.js'
import rivals from './reference/rivals-lake.json'

const qs = new URLSearchParams(location.search)
const { makeDoodleSkin } = await import('./doodle-skin.js')
const only = qs.get('only')?.split(',')
const view = qs.get('view') || 'side'
const throttle = qs.get('throttle') == null ? 1 : +qs.get('throttle')
const ghost = qs.get('ghost') === '1'

const rival = (guess) => rivals.find((c) => c.guess === guess)
const url = async (name) => {
  const blob = await (await fetch(`./doodles/${name}.png`)).blob()
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob) })
}
let list = [
  ...(qs.get('set') ? [] : rivals.map((c) => ({ name: c.guess, creature: c, doodle: c.doodle, own: true }))),
  ...(await Promise.all((qs.get('set') === 'r' // the reindeer in snow from ../tests/data, copied to doodles/reindeer.png
    ? [['reindeer', 'camel'], ['myreindeer', 'camel'], ['reindeer-cutout', 'camel']]
    : qs.get('set') === 'e' // pictures made with the board's tools and bucket (board-doodles.mjs writes them)
    ? [['board-car', 'camel'], ['board-cat', 'penguin']]
    : qs.get('set') === 'd' // drawings made by the drawing board's Surprise me (board-test.mjs writes them)
    ? [['idea-camel', 'camel'], ['idea-penguin', 'penguin'], ['idea-car', 'camel'], ['idea-snake', 'snake'], ['idea-spider', 'spider'], ['idea-dinosaur', 'camel']]
    : qs.get('set') === 'c'
    ? [['redcar', 'camel'], ['bluecar', 'camel'], ['greencat', 'penguin'], ['blackdog', 'camel'], ['blackcar', 'camel'], ['rightcar', 'camel'], ['leftcar', 'camel']]
    : qs.get('set') === 'b'
    ? [['dog', 'camel'], ['cat', 'penguin'], ['person', 'penguin'], ['house', 'camel'], ['sofa', 'camel'], ['bird', 'penguin'], ['octopus', 'spider'], ['gapcar', 'camel'], ['blob', 'snake'], ['tiny', 'penguin'], ['rocket', 'snake'], ['higo', 'camel']]
    : [['car', 'camel'], ['snowman', 'penguin'], ['fish', 'snake'], ['horse', 'camel'], ['table', 'camel'], ['scribble', 'spider']])
    .map(async ([name, on]) => ({ name, creature: rival(on), doodle: await url(name) })))),
]
if (only) list = list.filter((e) => only.includes(e.name))

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1)
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#dfeaf2')
scene.add(new THREE.HemisphereLight('#ffffff', '#c9b79a', 1.5))
const sun = new THREE.DirectionalLight('#ffffff', 2.2)
sun.position.set(-3, 8, 6)
scene.add(sun)

const cols = Math.min(list.length, +qs.get('cols') || 5), rows = Math.ceil(list.length / cols)
const game = view === 'game' || view === 'stand' // the race camera: behind, above, 33 degrees to the side, one tile per toy
const CW = game ? 60 : +qs.get('cw') || 3.3, CH = game ? 0 : +qs.get('ch') || 2.5
const gameCam = new THREE.PerspectiveCamera(48, innerWidth / cols / (innerHeight / rows), 0.1, 100)
gameCam.zoom = +qs.get('zoom') || 1.7
gameCam.updateProjectionMatrix()
const aspect = innerWidth / innerHeight, camH = Math.max(rows * CH, (cols * CW) / aspect), camW = camH * aspect
const camera = new THREE.OrthographicCamera(-camW / 2, camW / 2, camH / 2, -camH / 2, 0.1, 200)
const dir = { side: [0.35, 0.3, 1], front: [1, 0.3, 0.55], back: [-0.35, 0.3, -1], top: [0.01, 1, 0.2], flat: [0, 0, 1] }[view] || [0.35, 0.3, 1]
const centre = new THREE.Vector3(((cols - 1) * CW) / 2, -((rows - 1) * CH) / 2 + 0.75, 0)
camera.position.copy(centre).add(new THREE.Vector3(...dir).normalize().multiplyScalar(40))
camera.lookAt(centre)
if (list.length === 1) { camera.zoom = 1; }
camera.updateProjectionMatrix()

const mj = await load({ locateFile: () => wasm })
const entries = []
for (const [i, e] of list.entries()) {
  // no obstacles here: the demo is about the toy, and a snowball at 5 m would knock it over
  const racer = new Racer(mj, { ...e.creature, race: { ...e.creature.race, meta: { ...e.creature.race.meta, obstacles: [] } } })
  const cell = new THREE.Group()
  cell.position.set(game ? i * CW : (i % cols) * CW, -Math.floor(i / cols) * CH, 0)
  scene.add(cell)
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(game ? 6 : 1.45, game ? 6 : 1.45, 0.04, 40), new THREE.MeshStandardMaterial({ color: '#f6f1e7' }))
  floor.position.y = -0.02
  cell.add(floor)
  const zup = new THREE.Group() // the simulator's z-up basis, as in the game
  zup.rotation.x = -Math.PI / 2
  cell.add(zup)
  const t0 = performance.now()
  // ?colors=1 passes the creature's colours, as the game should for the CPU rivals
  // a test drawing rides a rival's physics but keeps its own name: wheels are for things named as vehicles
  const plan = e.own ? e.creature.plan : { ...e.creature.plan, name: /car/.test(e.name) ? 'car' : e.name }
  const skin = await makeDoodleSkin(e.doodle, plan, racer, qs.get('colors') && e.own ? e.creature.colors : undefined)
  const wall = performance.now() - t0
  if (skin) zup.add(skin.object3D)
  const plain = plainBody(racer)
  plain.object3D.visible = !skin || ghost
  zup.add(plain.object3D)
  const tag = document.createElement('div')
  tag.className = 'tag' + (skin ? '' : ' bad')
  tag.textContent = skin ? `${e.name}: ${skin.report.mode}${skin.report.mirrored ? ', mirrored' : ''}, ${skin.report.triangles} tris, ${skin.report.ms} ms` : `${e.name}: NO SKIN`
  document.body.appendChild(tag)
  const at = new THREE.Vector3(cell.position.x, cell.position.y - 0.12, 0).project(camera)
  tag.style.left = game ? `${((i % cols) + 0.5) * (innerWidth / cols)}px` : `${(at.x * 0.5 + 0.5) * innerWidth}px`
  tag.style.top = game ? `${Math.floor(i / cols) * (innerHeight / rows) + 6}px` : `${(-at.y * 0.5 + 0.5) * innerHeight}px`
  entries.push({ ...e, racer, zup, skin, plain, wall, ms: [] })
}

function plainBody(racer) {
  const object3D = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: '#ff2a6d', wireframe: true })
  const items = racer.shapes().map((s) => {
    const m = new THREE.Mesh(s.kind === 'sphere' ? new THREE.SphereGeometry(s.radius, 10, 8) : new THREE.CapsuleGeometry(s.radius, 2 * s.halfLength, 4, 8).rotateX(Math.PI / 2), mat)
    m.matrixAutoUpdate = false
    object3D.add(m)
    return { m, g: s.geom }
  })
  return {
    object3D,
    update() {
      const p = racer.data.geom_xpos, e = racer.data.geom_xmat
      for (const { m, g } of items) {
        const k = 9 * g
        m.matrix.set(e[k], e[k + 1], e[k + 2], p[3 * g], e[k + 3], e[k + 4], e[k + 5], p[3 * g + 1], e[k + 6], e[k + 7], e[k + 8], p[3 * g + 2], 0, 0, 0, 1)
      }
    },
  }
}

// ?bench=1: build each skin six more times and keep [total ms, image-reading ms] (first builds include JIT warm-up)
if (qs.get('bench')) for (const e of entries) {
  e.bench = []
  for (let k = 0; k < 6; k++) {
    const sk = await makeDoodleSkin(e.doodle, e.creature.plan, e.racer)
    if (sk) { e.bench.push([sk.report.ms, sk.report.readMs]); sk.dispose() }
  }
}
window.__report = entries.map((e) => ({ name: e.name, skinned: !!e.skin, wall: +e.wall.toFixed(1), ...(e.skin ? e.skin.report : {}), bench: e.bench }))
const controls = { throttle, steer: 0, gear: 0 }
let frames = 0
function frame() {
  for (const e of entries) {
    e.racer.update(1 / 60, controls)
    e.zup.position.x = -e.racer.x // treadmill
    e.zup.position.z = e.racer.y
    const t = performance.now()
    if (e.skin) e.skin.update()
    e.ms.push(performance.now() - t)
    if (e.ms.length > 240) e.ms.shift()
    e.plain.update()
  }
  if (game) {
    const w = innerWidth / cols, h = innerHeight / rows, side = (33 * Math.PI) / 180
    renderer.setScissorTest(true)
    entries.forEach((e, i) => {
      const x = i * CW, z0 = e.racer.data.qpos[2]
      if (view === 'stand') {
        // the gallery stand: Toy.tsx looks from [1.55, 0.6, 3.5] at a toy lowered by 0.72 of its height
        const lift = 0.72 * e.racer.meta.z0
        gameCam.fov = 35
        gameCam.position.set(x + 1.55, 0.6 + lift, 3.5)
        gameCam.lookAt(x, lift, 0)
        gameCam.updateProjectionMatrix()
      } else {
        gameCam.position.set(x - Math.cos(side) * 5.15, 2.15, Math.sin(side) * 5.15)
        gameCam.lookAt(x + 1.12, 0.92, -0.42)
      }
      const vx = (i % cols) * w, vy = innerHeight - (Math.floor(i / cols) + 1) * h
      renderer.setViewport(vx, vy, w, h); renderer.setScissor(vx, vy, w, h)
      renderer.render(scene, gameCam)
    })
  } else renderer.render(scene, camera)
  window.__t = entries[0] ? entries[0].racer.time : 1e9
  if (++frames % 20 === 0) window.__perf = Object.fromEntries(entries.map((e) => [e.name, +(e.ms.reduce((a, b) => a + b, 0) / e.ms.length).toFixed(4)]))
  requestAnimationFrame(frame)
}
frame()
window.__make = makeDoodleSkin // for robust.mjs
window.__racer = entries[0] && entries[0].racer
window.__ready = true
