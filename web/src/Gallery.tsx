import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Racer } from './sim.js'
import { physics } from './engine'
import { api, title, ordinal, request, type Creature } from './game'
import {
  listCreatures,
  syncCreatures,
  removeCreature,
  keepStill,
  addGlb,
  bestTimes,
  racing,
  type Saved,
} from './gallery-store'
import { currentPlayer } from './player'
import './gallery.css'

type Item = Saved & { guest?: boolean }
type Built = { object: T.Group; kind: 'clay' | 'toy' | 'plain'; update(): void; dispose(): void }
type Skin = { object3D: T.Object3D; update(): void; dispose(): void }

const FACE = -0.72
const trackName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1)
const guessOf = (item: Item) => {
  const top = item.extra.guesses?.[0]
  if (top?.name) return `${top.name} (${Math.round(top.confidence * 100)}%)`
  return (
    item.extra.guess ?? (item.creature as Creature & { guess?: string }).guess ?? item.creature.plan?.name
  )
}
const route = (c: Creature) => {
  const worlds = (c.race.meta.track ?? []).map(([world]) => world)
  return worlds.length > 1 ? worlds.slice(0, -1).join(', ') + ', then ' + worlds.at(-1) : (worlds[0] ?? '')
}
const roastOf = (item: Item) => item.creature.roasts?.find(Boolean) ?? item.extra.roast

function release(root: T.Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    obj.geometry.dispose()
    for (const mat of [obj.material].flat()) {
      for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose()
      mat.dispose()
    }
  })
}

const clays = new Map<string, Promise<Blob | undefined>>()
function fetchClay(c: Creature) {
  const path = c.skin_url
  if (!path || !/^\/(?:fixtures\/)?skins\/[\w-]+\.glb$/.test(path)) return
  const local = path.startsWith('/fixtures/')
  if (!local && !api) return
  const url = local ? path : api + path
  if (!clays.has(url))
    clays.set(
      url,
      fetch(url, { signal: AbortSignal.timeout(8000) })
        .then((r) => (r.status === 200 ? r.blob() : undefined))
        .catch(() => undefined),
    )
  return clays.get(url)
}

async function readClay(blob: Blob) {
  const manager = new T.LoadingManager()
  manager.setURLModifier((path) => {
    if (!/^(data:|blob:)/.test(path)) throw Error('Expected embedded sculpture resources')
    return path
  })
  return (await new GLTFLoader(manager).parseAsync(await blob.arrayBuffer(), '')).scene
}

function plainBody(r: Racer, c: Creature) {
  const group = new T.Group(),
    p = r.data.geom_xpos,
    m = r.data.geom_xmat
  r.shapes().forEach((s, i) => {
    const radius = Math.max(0.07, s.radius * 1.7)
    const geometry =
      s.kind === 'sphere'
        ? new T.SphereGeometry(radius, 20, 16)
        : new T.CapsuleGeometry(radius, s.halfLength * 2, 6, 14).rotateX(Math.PI / 2)
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ color: c.colors[i % c.colors.length] || '#df7042', roughness: 0.8 }),
    )
    const j = s.geom * 9
    mesh.position.fromArray(p, s.geom * 3)
    mesh.quaternion.setFromRotationMatrix(
      new T.Matrix4().set(
        m[j],
        m[j + 1],
        m[j + 2],
        0,
        m[j + 3],
        m[j + 4],
        m[j + 5],
        0,
        m[j + 6],
        m[j + 7],
        m[j + 8],
        0,
        0,
        0,
        0,
        1,
      ),
    )
    group.add(mesh)
  })
  return group
}

// Only what is drawn counts, with skinned clay measured in its posed shape.
function bounds(root: T.Object3D) {
  const box = new T.Box3(),
    part = new T.Box3()
  root.updateMatrixWorld(true)
  root.traverseVisible((obj) => {
    if (!(obj instanceof T.Mesh)) return
    if (obj instanceof T.SkinnedMesh) {
      obj.skeleton.update()
      obj.computeBoundingBox()
      part.copy(obj.boundingBox!)
    } else {
      obj.geometry.computeBoundingBox()
      part.copy(obj.geometry.boundingBox!)
    }
    box.union(part.applyMatrix4(obj.matrixWorld))
  })
  return box.isEmpty() ? new T.Box3(new T.Vector3(-0.5, 0, -0.5), new T.Vector3(0.5, 1, 0.5)) : box
}

async function build(item: Item): Promise<Built> {
  const c = item.creature
  const mj = await physics
  const r = new Racer(mj, c)
  let skin: Skin | null = null,
    scene: T.Object3D | undefined,
    kind: Built['kind'] = 'plain'
  try {
    let glb = item.glb
    if (!glb) {
      glb = await fetchClay(c)
      if (glb && !item.guest) void addGlb(item.id, glb)
    }
    if (glb) {
      scene = await readClay(glb)
      const { makeClaySkin } = await import('./clay-skin.js')
      skin = makeClaySkin(scene, r, { guess: c.name }) as Skin | null
      if (skin) kind = 'clay'
    }
  } catch {
    /* A sculpture that cannot bind falls back to the toy. */
  }
  if (!skin)
    try {
      const { makeDoodleSkin } = await import('./doodle-skin.js')
      skin = (await makeDoodleSkin(c.doodle, c.plan, r, c.colors)) as Skin | null
      if (skin) kind = 'toy'
    } catch {
      /* Keep the plain clay shapes. */
    }
  const pose = new T.Group()
  pose.rotation.x = -Math.PI / 2
  if (skin) pose.add(skin.object3D)
  else pose.add(plainBody(r, c))
  const object = new T.Group()
  object.add(pose)
  // Skinned clay bones live in world space, so the pose is refreshed after every move.
  skin?.update()
  const box = bounds(object),
    size = box.getSize(new T.Vector3()),
    mid = box.getCenter(new T.Vector3())
  const scale = 1.6 / Math.max(Math.hypot(size.x, size.z), size.y * 1.3, 0.01)
  const holder = new T.Group()
  pose.position.set(-mid.x, -box.min.y, -mid.z)
  holder.add(object)
  holder.scale.setScalar(scale)
  holder.position.y = 0.016
  return {
    object: holder,
    kind,
    update() {
      skin?.update()
    },
    dispose() {
      skin?.dispose()
      if (scene) release(scene)
      release(holder)
      r.dispose()
    },
  }
}

// A wooden turntable with a red felt top and gold studs, so a spin is easy to see.
function turntable() {
  const table = new T.Group()
  const wood = new T.Mesh(
    new T.CylinderGeometry(0.98, 1.02, 0.12, 48),
    new T.MeshStandardMaterial({ color: '#a8693a', roughness: 0.72 }),
  )
  wood.position.y = -0.06
  const felt = new T.Mesh(
    new T.CylinderGeometry(0.88, 0.88, 0.02, 48),
    new T.MeshStandardMaterial({ color: '#b8323a', roughness: 1 }),
  )
  felt.position.y = 0.005
  table.add(wood, felt)
  const gold = new T.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.35, metalness: 0.6 })
  const stud = new T.SphereGeometry(0.035, 10, 8)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2,
      bead = new T.Mesh(stud, gold)
    bead.position.set(Math.cos(a) * 0.94, 0.005, Math.sin(a) * 0.94)
    table.add(bead)
  }
  const shade = document.createElement('canvas')
  shade.width = shade.height = 64
  const g = shade.getContext('2d')!,
    fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, '#000000aa')
  fade.addColorStop(1, '#00000000')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(shade), transparent: true, depthWrite: false }),
  )
  shadow.position.y = 0.018
  table.add(shadow)
  return table
}

// One WebGL context for the whole gallery: it draws the live turntable and bakes every still picture.
class Studio {
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(27, 1, 0.1, 40)
  spinner = new T.Group()
  target = new T.WebGLRenderTarget(512, 512, { samples: 4 })
  jobs = Promise.resolve()
  live?: { host: HTMLElement; built?: Built; observer: ResizeObserver; token: number }
  angle = FACE
  velocity = 0
  dragging = false
  frame = 0
  token = 0
  disposed = false
  constructor() {
    const { renderer, scene, camera } = this
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.toneMapping = T.NoToneMapping
    this.target.texture.colorSpace = T.SRGBColorSpace
    const pmrem = new T.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.55
    pmrem.dispose()
    scene.add(new T.HemisphereLight('#fff4da', '#6b4428', 1.3))
    const key = new T.DirectionalLight('#ffe6c4', 2.3)
    key.position.set(2.5, 4, 3)
    const rim = new T.DirectionalLight('#bfe3ff', 1.1)
    rim.position.set(-3, 2, -2.5)
    scene.add(key, rim, this.spinner)
    this.spinner.add(turntable())
    camera.position.set(0, 1.45, 4.5)
    camera.lookAt(0, 0.43, 0)
    renderer.domElement.className = 'turntable-canvas'
  }
  draw(target: T.WebGLRenderTarget | null, aspect: number, model?: Built) {
    this.spinner.updateMatrixWorld(true)
    model?.update()
    // Narrow views keep the whole turntable in frame by widening the lens.
    this.camera.fov =
      aspect < 1 ? (2 * Math.atan(Math.tan(T.MathUtils.degToRad(13.5)) / aspect) * 180) / Math.PI : 27
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    this.renderer.setRenderTarget(target)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(null)
  }
  // Renders one object at one angle into an image, without disturbing the live view.
  bake(model: Built, angle: number, width: number, height = width) {
    const shown = this.live?.built?.object,
      mine = model.object === shown
    if (shown && !mine) shown.visible = false
    this.target.setSize(width, height)
    if (!mine) this.spinner.add(model.object)
    const before = this.spinner.rotation.y
    this.spinner.rotation.y = angle
    this.draw(this.target, width / height, model)
    this.spinner.rotation.y = before
    if (!mine) this.spinner.remove(model.object)
    if (shown && !mine) shown.visible = true
    this.live?.built?.update()
    const pixels = new Uint8ClampedArray(width * height * 4)
    this.renderer.readRenderTargetPixels(this.target, 0, 0, width, height, pixels)
    const flat = document.createElement('canvas')
    flat.width = width
    flat.height = height
    flat.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0)
    const out = document.createElement('canvas')
    out.width = width
    out.height = height
    const g = out.getContext('2d')!
    g.scale(1, -1)
    g.drawImage(flat, 0, -height)
    return out
  }
  still(item: Item, size = 300) {
    const job = this.jobs.then(async () => {
      if (this.disposed) return
      const built = await build(item)
      try {
        if (this.disposed) return
        return { kind: built.kind, url: this.bake(built, FACE, size).toDataURL('image/webp', 0.86) }
      } finally {
        built.dispose()
      }
    })
    this.jobs = job.then(
      () => {},
      () => {},
    )
    return job
  }
  async picture(item: Item) {
    if (this.live?.built && this.live.token === this.token) return this.bake(this.live.built, this.angle, 640)
    const built = await build(item)
    try {
      return this.bake(built, FACE, 640)
    } finally {
      built.dispose()
    }
  }
  show(host: HTMLElement, item: Item, ready: (kind?: Built['kind']) => void) {
    this.hide()
    const token = ++this.token
    const observer = new ResizeObserver(() => this.resize())
    observer.observe(host)
    host.append(this.renderer.domElement)
    this.live = { host, observer, token }
    this.angle = FACE
    this.velocity = 0
    this.dragging = false
    this.resize()
    void build(item).then(
      (built) => {
        if (this.disposed || this.live?.token !== token) return built.dispose()
        this.live.built = built
        this.spinner.add(built.object)
        ready(built.kind)
      },
      () => {
        if (this.live?.token !== token) return
        this.hide(token)
        ready()
      },
    )
    let last = performance.now()
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!this.dragging) {
        this.velocity *= Math.exp(-3 * dt)
        this.angle += this.velocity * dt + (still || Math.abs(this.velocity) > 0.3 ? 0 : 0.35 * dt)
      }
      this.spinner.rotation.y = this.angle
      if (!document.hidden)
        this.draw(null, host.clientWidth / Math.max(1, host.clientHeight), this.live?.built)
      this.frame = requestAnimationFrame(tick)
    }
    this.frame = requestAnimationFrame(tick)
    return token
  }
  resize() {
    const host = this.live?.host
    if (host) this.renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight))
  }
  // A token makes sure a view only takes down itself, never the one that replaced it.
  hide(token?: number) {
    const live = this.live
    if (!live || (token !== undefined && token !== live.token)) return
    cancelAnimationFrame(this.frame)
    live.observer.disconnect()
    if (live.built) {
      this.spinner.remove(live.built.object)
      live.built.dispose()
    }
    this.renderer.domElement.remove()
    this.live = undefined
    this.token++
  }
  dispose() {
    this.disposed = true
    this.hide()
    release(this.spinner)
    this.scene.environment?.dispose()
    this.target.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

const stills = new Map<string, string>()
function useStill(item: Item, studio?: Studio) {
  const wanted = item.glb ? 'clay' : undefined
  const saved = item.still && (!wanted || item.still.key.endsWith(':' + wanted)) ? item.still.url : undefined
  const [url, set] = useState(() => saved ?? stills.get(item.id + ':' + (wanted ?? 'any')))
  useEffect(() => {
    if (url || !studio) return
    let active = true
    studio.still(item).then(
      (made) => {
        if (!made) return
        const key = item.id + ':' + made.kind
        stills.set(item.id + ':' + (wanted ?? 'any'), made.url)
        if (!item.guest) void keepStill(item.id, key, made.url)
        if (active) set(made.url)
      },
      // A body the simulator cannot build still shows its drawing on the turntable.
      () => active && set(item.creature.doodle),
    )
    return () => {
      active = false
    }
  }, [studio, item, url, wanted])
  return url
}

// Inside a card (a button) everything must be phrasing content, so the compact form uses spans.
function Times({ item, compact }: { item: Item; compact?: boolean }) {
  const best = bestTimes(item.results)
    .sort((a, b) => a.time - b.time)
    .slice(0, compact ? 2 : 9)
  const List = compact ? 'span' : 'ul',
    Row = compact ? 'span' : 'li'
  if (!best.length)
    return <span className="g-times none">{item.guest ? 'Practice rival' : 'Not raced yet'}</span>
  return (
    <List className="g-times" role={compact ? 'list' : undefined} aria-label="Best time per track">
      {best.map((r) => (
        <Row key={r.track} role={compact ? 'listitem' : undefined}>
          <b>{trackName(r.track)}</b> {r.time.toFixed(2)}s <i>{ordinal[r.place - 1] ?? ''}</i>
        </Row>
      ))}
    </List>
  )
}

function Card({
  item,
  studio,
  open,
  index,
  live,
  hover,
}: {
  item: Item
  studio?: Studio
  open: () => void
  index: number
  live: boolean
  hover: (on: boolean) => void
}) {
  const url = useStill(item, studio)
  const host = useRef<HTMLSpanElement>(null)
  const [spinning, spin] = useState(false)
  useEffect(() => {
    if (!live || !studio || !host.current) return
    const token = studio.show(host.current, item, (made) => made && spin(true))
    return () => {
      studio.hide(token)
      spin(false)
    }
  }, [live, studio, item])
  const reduced = useReducedMotion()
  const roast = roastOf(item),
    guess = guessOf(item)
  return (
    <motion.li
      className="g-slot"
      data-id={item.id}
      layout={!reduced}
      initial={reduced ? false : { y: -40, rotate: index % 2 ? 4 : -4, opacity: 0 }}
      animate={{ y: 0, rotate: 0, opacity: 1 }}
      exit={
        reduced
          ? { opacity: 0, transition: { duration: 0 } }
          : {
              y: 160,
              rotate: index % 2 ? 28 : -28,
              opacity: 0,
              transition: { duration: 0.45, ease: 'easeIn' },
            }
      }
      transition={{ type: 'spring', stiffness: 260, damping: 17, delay: Math.min(index, 8) * 0.05 }}
    >
      <button
        className="g-card"
        onClick={open}
        aria-haspopup="dialog"
        onPointerEnter={(e) => e.pointerType === 'mouse' && hover(true)}
        onPointerLeave={() => hover(false)}
        onFocus={() => hover(true)}
        onBlur={() => hover(false)}
      >
        <span className="g-pair">
          <span className="g-drawing">
            <img src={item.creature.doodle} alt="" />
          </span>
          <span className={'g-stage' + (spinning ? ' spinning' : '')}>
            {url ? (
              <img src={url} alt="" className={url === item.creature.doodle ? 'flat' : undefined} />
            ) : (
              <span className="g-clay-wait" />
            )}
            {live && <span className="g-mini" ref={host} />}
          </span>
        </span>
        <strong className="g-name">{item.creature.name}</strong>
        {guess && (
          <span className="g-guess">
            Coach guessed: <em>{guess}</em>
          </span>
        )}
        {roast && <q className="g-roast">{roast}</q>}
        <Times item={item} compact />
      </button>
    </motion.li>
  )
}

function Viewer({
  item,
  studio,
  close,
  raceAgain,
  remove,
  draw,
}: {
  item: Item
  studio?: Studio
  close: () => void
  raceAgain: (c: Creature) => void
  remove: () => void
  draw: () => void
}) {
  const host = useRef<HTMLDivElement>(null!)
  const [kind, setKind] = useState<Built['kind'] | 'none'>()
  const [asking, ask] = useState(false)
  const [saving, setSaving] = useState(false)
  const reduced = useReducedMotion()
  const drag = useRef<{ x: number; t: number } | undefined>(undefined)
  const c = item.creature
  useEffect(() => {
    if (!studio) return
    const token = studio.show(host.current, item, (made) => setKind(made ?? 'none'))
    return () => studio.hide(token)
  }, [studio, item])
  function down(e: PointerEvent) {
    if (!studio) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, t: performance.now() }
    studio.dragging = true
    studio.velocity = 0
  }
  function move(e: PointerEvent) {
    if (!studio || !drag.current) return
    const now = performance.now(),
      dx = e.clientX - drag.current.x
    const turn = (dx / Math.max(160, host.current.clientWidth)) * Math.PI * 1.6
    studio.angle += turn
    studio.velocity = turn / Math.max(0.008, (now - drag.current.t) / 1000)
    drag.current = { x: e.clientX, t: now }
  }
  function up() {
    if (!studio) return
    drag.current = undefined
    studio.dragging = false
    studio.velocity = Math.max(-9, Math.min(9, studio.velocity))
  }
  function key(e: KeyboardEvent) {
    if (!studio || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    studio.angle += e.key === 'ArrowLeft' ? -0.35 : 0.35
    studio.velocity = 0
  }
  async function picture() {
    setSaving(true)
    try {
      const model = studio ? await studio.picture(item).catch(() => undefined) : undefined
      const blob = await compose(item, model)
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${c.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'creature'}-doodle-derby.png`
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 4000)
    } finally {
      setSaving(false)
    }
  }
  const roast = roastOf(item),
    guess = guessOf(item)
  return (
    <div className="g-veil" onClick={(e) => e.target === e.currentTarget && close()}>
      <motion.section
        className="g-viewer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="g-viewer-name"
        initial={reduced ? false : { rotate: -7, y: -60, opacity: 0 }}
        animate={{ rotate: 0, y: 0, opacity: 1 }}
        exit={
          reduced
            ? { opacity: 0, transition: { duration: 0 } }
            : { rotate: 6, y: 50, opacity: 0, transition: { duration: 0.18 } }
        }
        transition={{ type: 'spring', stiffness: 210, damping: 13 }}
        style={{ transformOrigin: '50% -20px' }}
      >
        <i className="g-pin" aria-hidden />
        <Holly className="g-holly" />
        <button className="g-close" onClick={close} aria-label="Back to the shelf">
          &times;
        </button>
        <header className="g-vhead">
          <h2 id="g-viewer-name">{c.name}</h2>
          {guess && (
            <p className="g-guess">
              Coach guessed: <em>{guess}</em>
            </p>
          )}
        </header>
        <div className="g-big">
          <figure className="g-drawing">
            <img src={c.doodle} alt={`The drawing of ${c.name}`} />
            <figcaption>The drawing</figcaption>
          </figure>
          <figure className="g-stage live">
            <div
              ref={host}
              className="g-live"
              tabIndex={0}
              role="img"
              aria-roledescription="turntable"
              aria-label={`${c.name} in ${kind === 'clay' ? 'clay' : '3D'}. Drag or use the arrow keys to spin.`}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={key}
            >
              {(!studio || kind === 'none') && <img src={c.doodle} alt="" className="flat" />}
            </div>
            <figcaption>
              {kind === 'clay'
                ? 'The clay'
                : kind === 'none'
                  ? 'The paper cut-out'
                  : kind
                    ? 'The toy'
                    : 'Shaping the clay...'}
              {kind !== 'none' && studio && <> &middot; drag to spin</>}
            </figcaption>
          </figure>
        </div>
        {roast && <q className="g-roast">{roast}</q>}
        <div className="g-facts">
          <div>
            <h3>Trained gears</h3>
            <ol className="g-gears">
              {c.gears.map((g, i) => (
                <li key={i}>
                  <b>{i + 1}</b> {g.label} on <span className={'g-world ' + g.world}>{g.world}</span>{' '}
                  <i>{Number(g.distance).toFixed(1)} m</i>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3>Best times</h3>
            <Times item={item} />
          </div>
        </div>
        <footer className="g-actions">
          {item.guest && (
            <button className="g-race" onClick={draw}>
              Draw a rival
            </button>
          )}
          {!item.guest && kind !== 'none' && (
            <button
              className="g-race"
              onClick={() => {
                racing(item)
                raceAgain(c)
              }}
            >
              Race again{route(c) && <small>: {route(c)}</small>}
            </button>
          )}
          <button className="g-save" onClick={picture} disabled={saving}>
            {saving ? 'Wrapping...' : 'Save picture'}
          </button>
          {!item.guest &&
            (asking ? (
              <span className="g-ask" role="group" aria-label="Delete this creature?">
                Delete for good?
                <button className="g-yes" onClick={remove} autoFocus>
                  Yes, delete
                </button>
                <button className="g-keep" onClick={() => ask(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button className="g-delete" onClick={() => ask(true)}>
                Delete
              </button>
            ))}
        </footer>
      </motion.section>
    </div>
  )
}

function image(src: string) {
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(undefined)
    img.src = src
  })
}

function paintHolly(g: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number) {
  const leaf = new Path2D(HOLLY)
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.scale(size, size)
  for (const [dx, angle, color] of [
    [-2, -150, '#1f7a4d'],
    [2, -20, '#2a8f5a'],
  ] as const) {
    g.save()
    g.translate(dx, 4)
    g.rotate((angle * Math.PI) / 180)
    g.scale(1.15, 1.15)
    g.fillStyle = color
    g.fill(leaf)
    g.strokeStyle = '#0e4a2e'
    g.lineWidth = 2
    g.stroke(leaf)
    g.restore()
  }
  for (const [bx, by] of [
    [-5, 2],
    [5, 3],
    [0, -5],
  ]) {
    g.fillStyle = '#c8202e'
    g.beginPath()
    g.arc(bx, by, 6.5, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffffff99'
    g.beginPath()
    g.arc(bx - 2, by - 2, 1.8, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

async function compose(item: Item, model?: HTMLCanvasElement) {
  const W = 1200,
    H = 675,
    out = document.createElement('canvas')
  out.width = W
  out.height = H
  const g = out.getContext('2d')!
  await document.fonts?.ready
  g.fillStyle = '#fff4da'
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(120,80,40,${Math.random() * 0.05})`
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2)
  }
  g.strokeStyle = '#bc2935'
  g.lineWidth = 14
  g.setLineDash([34, 22])
  g.strokeRect(16, 16, W - 32, H - 32)
  g.setLineDash([])
  g.fillStyle = '#bc2935'
  g.font = '64px Lilita, sans-serif'
  g.textAlign = 'center'
  g.fillText(title, W / 2, 98)
  paintHolly(g, 70, 66, 1.7, -0.25)
  paintHolly(g, W - 70, H - 64, 1.7, 2.9)
  const guess = guessOf(item)
  if (guess) {
    g.font = '28px Patrick, sans-serif'
    g.fillStyle = '#5b6a6a'
    g.fillText(`Coach guessed: ${guess}`, W / 2, 138)
  }
  const drawing = await image(item.creature.doodle)
  g.save()
  g.translate(320, 370)
  g.rotate(-0.04)
  g.fillStyle = '#00000022'
  g.fillRect(-212, -202, 432, 432)
  g.fillStyle = '#fff'
  g.fillRect(-220, -215, 440, 440)
  if (drawing) g.drawImage(drawing, -200, -195, 400, 400)
  g.fillStyle = '#f4dc8fd0'
  g.fillRect(-60, -232, 120, 34)
  g.restore()
  g.fillStyle = '#8a5a34'
  g.beginPath()
  g.ellipse(880, 545, 210, 42, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#c98b52'
  g.beginPath()
  g.ellipse(880, 535, 210, 40, 0, 0, Math.PI * 2)
  g.fill()
  if (model) g.drawImage(model, 880 - 260, 560 - 470, 520, 520)
  else if (drawing) g.drawImage(drawing, 730, 230, 300, 300)
  g.fillStyle = '#233b43'
  g.font = '46px Lilita, sans-serif'
  g.fillText(item.creature.name, 880, 628)
  g.font = '28px Patrick, sans-serif'
  g.fillStyle = '#105247'
  const best = bestTimes(item.results).sort((a, b) => a.time - b.time)[0]
  g.fillText(
    best ? `${trackName(best.track)} in ${best.time.toFixed(2)}s` : 'Drawn, trained and raced',
    320,
    628,
  )
  return new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
}

const HOLLY =
  'M0 0c8-6 10-18 22-18-2 6 2 10 8 10-4 4-2 10 4 12-8 2-10 8-8 14-6-4-12-2-14 4-2-8-8-10-12-8 4-6 2-12-4-14Z'
function Holly({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="-40 -40 80 60" aria-hidden>
      <path
        d={HOLLY}
        transform="translate(-2 4) rotate(-150) scale(1.15)"
        fill="#1f7a4d"
        stroke="#0e4a2e"
        strokeWidth="2"
      />
      <path
        d={HOLLY}
        transform="translate(2 4) rotate(-20) scale(1.15)"
        fill="#2a8f5a"
        stroke="#0e4a2e"
        strokeWidth="2"
      />
      {[
        [-5, 2],
        [5, 3],
        [0, -5],
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="6.5" fill="#c8202e" stroke="#7a1420" strokeWidth="1.5" />
          <circle cx={x - 2} cy={y - 2} r="1.8" fill="#fff9" />
        </g>
      ))}
    </svg>
  )
}

const GREETINGS: Record<string, string> = {
  camel: 'Brought my own sand. Catch me if you can.',
  penguin: 'I trained on ice. Literally all of it.',
  spider: 'Eight legs, zero excuses. Your move.',
  snake: 'No legs, no problem. Draw me a rival.',
}

function Lights() {
  // Seven sagging spans between nails; each bulb hangs from the wire at its own height.
  const colors = ['#e83740', '#ffcd54', '#2fae6f', '#4aa3e8', '#ff8a3d'],
    spans = 7
  const sag = (t: number) => (1 - t) ** 2 * 3 + 2 * (1 - t) * t * 46 + t * t * 3
  const bulbs = Array.from({ length: spans * 2 }, (_, i) => {
    const t = i % 2 ? 0.7 : 0.3
    return { left: ((Math.floor(i / 2) + t) / spans) * 100, top: sag(t) - 4, tilt: i % 2 ? -10 : 10 }
  })
  return (
    <div className="g-lights" aria-hidden>
      <svg viewBox={`0 0 ${spans * 100} 40`} preserveAspectRatio="none">
        <path
          d={Array.from(
            { length: spans },
            (_, i) => `${i ? '' : 'M0 3 '}Q${i * 100 + 50} 46 ${i * 100 + 100} 3`,
          ).join(' ')}
        />
      </svg>
      {Array.from({ length: spans + 1 }, (_, i) => (
        <b key={'n' + i} style={{ left: `${(i / spans) * 100}%` }} />
      ))}
      {bulbs.map((b, i) => (
        <i
          key={i}
          style={{
            left: `${b.left}%`,
            top: b.top,
            rotate: `${b.tilt}deg`,
            color: colors[i % colors.length],
            background: colors[i % colors.length],
            animationDelay: `${(i * 0.37) % 2.2}s`,
          }}
        />
      ))}
    </div>
  )
}

export function Gallery({
  close,
  raceAgain,
  draw,
}: {
  close: () => void
  raceAgain: (c: Creature) => void
  draw?: () => void
}) {
  const [items, setItems] = useState<Item[]>()
  const [guests, setGuests] = useState<Item[]>([])
  const [studio, setStudio] = useState<Studio>()
  const [openId, setOpen] = useState<string>()
  // The one live turntable follows the pointer or keyboard focus across the shelf, after a short pause.
  const [hovered, setHovered] = useState<string>()
  const pause = useRef(0)
  function hover(id: string, on: boolean) {
    clearTimeout(pause.current)
    if (on) pause.current = window.setTimeout(() => setHovered(id), 260)
    else setHovered((h) => (h === id ? undefined : h))
  }
  useEffect(() => () => clearTimeout(pause.current), [])
  const [notice, setNotice] = useState('')
  const root = useRef<HTMLDivElement>(null!)
  const opener = useRef<HTMLElement | null>(null)
  const list = items?.length ? items : guests
  const open = list.find((i) => i.id === openId)
  useEffect(() => {
    let s: Studio | undefined
    try {
      s = new Studio()
      setStudio(s)
    } catch {
      /* Without WebGL the shelf shows the drawings only. */
    }
    return () => s?.dispose()
  }, [])
  useEffect(() => {
    let active = true
    void listCreatures().then((found) => {
      if (!active) return
      if (found.length || !currentPlayer()) setItems(found)
      if (currentPlayer()) void syncCreatures().then((all) => active && setItems(all))
    })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    if (!items || items.length) return
    let active = true
    request<Creature[]>('/fixtures/rivals-lake.json')
      .then((rivals) => {
        if (!active) return
        setGuests(
          rivals.slice(0, 4).map((c) => ({
            id: 'guest-' + c.id,
            creature: { ...c, skin_url: c.skin_url ?? `/fixtures/skins/${c.name.toLowerCase()}.glb` },
            extra: { roast: GREETINGS[c.name.toLowerCase()] ?? 'Draw a racer and come and beat me.' },
            saved: 0,
            results: [],
            guest: true,
          })),
        )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [items])
  useEffect(() => {
    opener.current = document.activeElement as HTMLElement | null
    root.current.querySelector<HTMLElement>('.g-shut')?.focus()
    return () => opener.current?.focus?.()
  }, [])
  useEffect(() => {
    function key(e: globalThis.KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (openId) setOpen(undefined)
      else close()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [openId, close])
  const last = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (openId) last.current = openId
    else if (last.current) {
      root.current.querySelector<HTMLElement>(`[data-id="${CSS.escape(last.current)}"] .g-card`)?.focus()
      last.current = undefined
    }
  }, [openId])
  function trap(e: KeyboardEvent) {
    if (e.key !== 'Tab') return
    const scope = (root.current.querySelector('.g-viewer') as HTMLElement | null) ?? root.current
    const focusable = [...scope.querySelectorAll<HTMLElement>('button:not([disabled]),[tabindex="0"]')]
    if (!focusable.length) return
    const first = focusable[0],
      end = focusable.at(-1)!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      end.focus()
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault()
      first.focus()
    }
  }
  async function remove(item: Item) {
    setOpen(undefined)
    last.current = undefined
    if (!(await removeCreature(item.id))) {
      setNotice(`Could not remove ${item.creature.name}. Check your connection.`)
      return
    }
    setItems((all) => all?.filter((i) => i.id !== item.id))
    setNotice(`${item.creature.name} left the shelf.`)
    root.current.querySelector<HTMLElement>('.g-shut')?.focus()
  }
  const empty = items && !items.length
  return (
    <div className="gallery-room" ref={root} onKeyDown={trap}>
      <section
        className="g-cabinet"
        role="dialog"
        aria-modal={!open}
        aria-labelledby="g-title"
        aria-hidden={!!open}
      >
        <Lights />
        <header className="g-head">
          <h1 id="g-title">My creatures</h1>
          <p>
            {empty
              ? 'Guests on the shelf'
              : items
                ? `${items.length} on the shelf, ${currentPlayer() ? 'saved to your account' : 'kept in this browser'}`
                : 'Dusting the shelf...'}
          </p>
          <button className="g-shut" onClick={close} aria-label="Close the gallery">
            &times;
          </button>
        </header>
        {empty && (
          <div className="g-empty">
            <p>Your shelf is empty. These four came to visit while you draw your first racer.</p>
            <button onClick={draw ?? close}>Draw your first</button>
          </div>
        )}
        {empty && guests.length > 0 && (
          <b className="g-tag" aria-hidden>
            Guests
          </b>
        )}
        <ul className="g-shelf" aria-label={empty ? 'Guests' : 'Your creatures'}>
          <AnimatePresence>
            {list.map((item, i) => (
              <Card
                key={item.id}
                item={item}
                studio={studio}
                index={i}
                open={() => setOpen(item.id)}
                live={!openId && hovered === item.id}
                hover={(on) => hover(item.id, on)}
              />
            ))}
          </AnimatePresence>
        </ul>
        <p className="g-notice" role="status" aria-live="polite">
          {notice}
        </p>
      </section>
      <AnimatePresence>
        {open && (
          <Viewer
            key={open.id}
            item={open}
            studio={studio}
            close={() => setOpen(undefined)}
            raceAgain={raceAgain}
            remove={() => void remove(open)}
            draw={draw ?? close}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
