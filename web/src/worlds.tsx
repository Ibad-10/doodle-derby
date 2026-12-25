import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame } from '@react-three/fiber'
import * as T from 'three'
import { title } from './game'
import { COURSES, gap, pose, road, STARTS, type Road } from './course/course.js'
import { mix } from './course/mix.js'
import { painted, Scene, type Quality } from './course/scene'
import { Clay, cream, dispose, gold, half, red, teal } from './course/scene/clay'
import { follow } from './course/scene/follow'
import { daylight } from './course/scene/light'
import { load, type Library } from './course/scene/models'

document.title = `${title} | Course tour`

const runnersReady = load('runners').catch(() => undefined)

// Tour-only copies baked from the four fixture skins. The race supplies its own animals.
function pack(level: Quality, skins?: Library, snow = false) {
  const group = new T.Group()
  group.rotation.x = -half
  const low = level === 0 || level === 'low'
  const mat = daylight(snow, low ? 0 : 2).finish()
  for (const [i, color] of [teal, red, '#9651cd', '#5ca842', gold].entries()) {
    if (skins && i < 4) {
      const g = skins[['camel','penguin','snake','spider'][i] + (low ? 'Low' : '')].clone()
      g.computeBoundingBox()
      const box = g.boundingBox!, centre = box.getCenter(new T.Vector3())
      const size = box.getSize(new T.Vector3()), scale = 1.51 / Math.max(...size)
      g.translate(-centre.x, -centre.y, -box.min.z).scale(scale, scale, scale)
      const body = new T.Mesh(g, mat)
      body.castShadow = true
      group.add(body)
      continue
    }
    const k = new Clay(low)
    k.ball(color, [0, 0, .53], [.46, .38, .46])
    k.ball(color, [.14, 0, .98], [.39, .44, .4])
    k.ball(cream, [-.43, 0, .46], [.14, .14, .14], undefined, 6)
    k.ball(i ? cream : red, [0, 0, .8], [.46, .42, .1])
    for (const d of [-1, 1]) {
      k.ball(cream, [-.15, .26 * d, .16], [.22, .15, .15], undefined, 7)
      k.ball(color, [.08, .37 * d, .56], [.18, .13, .15], undefined, 6)
      const h = i % 2 ? .18 : .37
      k.ball(color, [.15, d * .24, 1.25 + h * .49], [.13, .135, h], [-d * .28, -.16, 0], 7)
      k.ball('#24223a', [.39, d * .28, 1.05], [.083, .06, .09], undefined, 5)
    }
    const body = new T.Mesh(k.geometry(), mat)
    body.castShadow = true
    group.add(body)
  }
  return group
}

function splash(r: Road, body: T.Object3D, s: number, time: number) {
  const p = body.position
  let hit = body.userData.hit
  if (hit && (time < hit.time || time - hit.time >= 2.5 || Math.abs(s-hit.s) > 8)) hit = undefined
  if (!hit) for (const o of r.obstacles) {
    if (o.kind !== 'buckets' || Math.abs(o.s-s) > 1.1) continue
    const poses = pose(o, time)
    const i = o.parts.findIndex((part, j) => part.role === 'splash' && gap(part, poses[j], p.x, p.y, p.z+.22) <= .22)
    if (i >= 0) hit = { time, s, i }
  }
  body.userData.hit = hit
  painted(body, hit?.i ?? 0, hit ? 1 - (time-hit.time)/2.5 : 0)
}

function Tour({ r, quality, view, report }: {
  r: Road; quality: Quality; view: View; report: (text: string) => void
}) {
  const [skins, setSkins] = useState<Library>()
  useEffect(() => { void runnersReady.then(setSkins) }, [])
  const packRoot = useMemo(() => pack(quality, skins, r.course.id === 'mountain'), [quality, skins, r])
  const racers = useMemo(() => STARTS.map(side => ({ side, s: 0 })), [])
  const clock = useRef(0)
  const meter = useRef({ elapsed: 0, frames: 0 })
  useEffect(() => () => {
    packRoot.children.forEach(body => painted(body, 0, 0))
    dispose(packRoot)
  }, [packRoot])
  useFrame(({ camera, size, gl }, dt) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    if (!view.paused) clock.current += Math.min(dt, .1)
    if (view.running) {
      view.s = Math.min(r.length + 6, view.s + Math.min(dt, .1) * 2.5)
      view.move(view.s)
    }
    const { eye, target, fov } = follow(r, view.s, size.width < size.height, view.angle, view.height)
    camera.position.set(...eye)
    camera.lookAt(...target)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    for (const [i, runner] of racers.entries()) {
      runner.s = view.s + Math.min(1, view.s / 4, Math.max(-.4, (r.length - 4 - view.s) / 6)) * [0, 3, 1.4, 2, 4][i]
      const p = r.at(runner.s, runner.side)
      const body = packRoot.children[i]
      body.position.set(p.x, p.y, p.z + (view.running ? .095 * Math.abs(Math.sin(clock.current * 10 + i)) : 0))
      body.rotation.set(0, -Math.atan(p.slope), p.yaw, 'ZYX')
      splash(r, body, runner.s, clock.current)
    }
    const m = meter.current
    const { calls, triangles } = gl.info.render
    gl.domElement.dataset.frame = `${triangles},${calls}`
    m.frames++
    m.elapsed += dt
    if (m.elapsed >= .4) {
      report(`${(m.elapsed * 1000 / m.frames).toFixed(1)} ms / ${triangles} triangles / ${calls} draws`)
      m.elapsed = m.frames = 0
    }
  }, -1)
  return <>
    <primitive object={packRoot} />
    <Scene road={r} time={clock} racers={racers} quality={quality} />
  </>
}

type View = { s: number; angle: number; height: number; running: boolean; paused: boolean; move: (s: number) => void }

function Viewer() {
  const [r, change] = useState(() => road(COURSES.desert))
  const [quality, setQuality] = useState<Quality>('auto')
  const [stats, report] = useState('')
  const [distance, setDistance] = useState(0)
  const [play, setPlay] = useState(false)
  const [seed, setSeed] = useState<number>()
  const end = r.length + 6
  const view = useRef<View>({ s: 0, angle: 0, height: 0, running: false,
    paused: matchMedia('(prefers-reduced-motion: reduce)').matches, move: setDistance }).current
  function run(value: boolean) {
    view.running = value
    view.paused = !value && matchMedia('(prefers-reduced-motion: reduce)').matches
    setPlay(value)
  }
  function jump(value: number) {
    run(false)
    view.s = Math.max(0, Math.min(end, value))
    setDistance(view.s)
  }
  function course(id: string, next?: number) {
    jump(0)
    view.angle = view.height = 0
    setSeed(next)
    change(road(next === undefined ? COURSES[id] : mix(id === 'mountain' ? id : 'desert', next)))
  }
  useEffect(() => { if (distance >= end && play) run(false) }, [distance, play, end])
  return <>
    <Canvas shadows={{ type: T.PCFShadowMap }} dpr={1} camera={{ far: 240 }} gl={{ antialias: true }}
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        view.angle -= e.movementX * .008
        view.height = T.MathUtils.clamp(view.height + e.movementY * .023, -3, 6)
      }}>
      <Tour r={r} quality={quality} view={view} report={report} />
    </Canvas>
    <header>
      <select aria-label="Course" value={r.course.id} onChange={e => course(e.target.value)}>
        {Object.values(COURSES).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select aria-label="Quality" value={quality} onChange={e => setQuality(e.target.value as Quality)}>
        <option value="auto">Auto</option><option value="high">High</option>
        <option value="medium">Medium</option><option value="low">Low</option>
      </select>
      <button className="shuffle" onClick={() => course(r.course.id, Math.floor(Math.random() * 1000000))}>New course</button>
      <output>{seed !== undefined && <b>Seed {seed} </b>}{stats}</output>
    </header>
    <nav aria-label="Course tour">
      <button onClick={() => { if (distance >= end) jump(0); run(!play) }}>{play ? 'Stop' : 'Ride'}</button>
      <button disabled={distance === 0} onClick={() => jump(distance - 10)}>-10</button>
      <input aria-label="Metres" type="range" min={0} max={end} step=".1" value={distance}
        onChange={e => jump(e.target.valueAsNumber)} />
      <span>{Math.round(distance)} m</span>
      <button disabled={distance >= end} onClick={() => jump(distance + 10)}>+10</button>
      <button title="Drag to look around. Tap to face forward." onClick={() => { view.angle = view.height = 0 }}>Reset</button>
    </nav>
  </>
}
createRoot(document.getElementById('root')!).render(<Viewer />)
