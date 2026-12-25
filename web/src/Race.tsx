import { Suspense, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { MathUtils, PCFShadowMap, PerspectiveCamera, Vector3 } from 'three'
import {
  commentary,
  impact,
  ordinal,
  silence,
  effect,
  loadClips,
  sound,
  startClock,
  spokenLine,
  type Creature,
  type Finish,
  type Cue,
} from './game'
import { useModels, type Model } from './Toy'
import { Countdown } from './Countdown'
import { Controls, TouchControls } from './Controls'
import { road as lay, STARTS, type CourseDef, type Kind, type Road } from './course/course.js'
import { makeCamera } from './course/camera.js'
import { foresee } from './course/driver.js'
import { chooseCourse, LIMIT, makeHeat, worldFor, type HeatEvent } from './course/heat'
import { makeFeel } from './course/feel'
import { makeBursts } from './course/bursts'
import { budget, ladder, RUNGS } from './course/quality'
import { Prepare } from './course/Prepare'
import { Extras, Runner } from './course/Runner'
import { Shapes } from './course/Shapes'
import { Scene as Scenery } from './course/scene'

type Props = {
  team: Creature[]
  finish: (f: Finish) => void
  recover: () => void
  /** Without one, a course that suits the animal, new every race. */
  course?: CourseDef & { seed?: number }
}
type Input = { keys: Set<string>; steer: number; jump: boolean; sprint: boolean; tapped: Set<'jump' | 'sprint'> }
const query = new URLSearchParams(location.search), stats = query.has('stats')
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const colours = ['#64c7ff', '#ffb63e', '#ee93ce', '#42d6ac', '#c3afff']
const knocks: Partial<Record<Kind, Parameters<typeof impact>[0]>> = { boulder: 'bauble', snowball: 'snowball', buckets: 'snowball', boots: 'drum', lift: 'snowball' }

const RUNG = 'race-picture'
function firstRung() {
  try {
    const kept = Number(localStorage.getItem(RUNG) ?? NaN)
    if (RUNGS[kept]) return Math.min(kept, 3)
  } catch { /* private window */ }
  return navigator.hardwareConcurrency <= 4 ? 2 : matchMedia('(pointer: coarse)').matches ? 1 : 0
}
function keepRung(rung: number) {
  try { localStorage.setItem(RUNG, String(rung)) } catch { /* private window */ }
}

/** The share of a second this phone needs for a second of race with everybody in it. Trying it also gets the engine warm. */
function rehearse(racers: Model['r'][]) {
  const [r] = racers, { dt } = r.meta, began = performance.now()
  for (let i = 0; i < 60; i++) r.step({ throttle: 1 })
  const half = performance.now()
  for (let i = 0; i < 60; i++) r.step({ throttle: 1 })
  const cost = Math.min(half - began, performance.now() - half) / 60
  r.reset()
  return (racers.length * cost) / (dt * 1000)
}

function setup(models: Model[], team: Creature[], road: Road, seed: number) {
  const racers = models.map((m) => m.r), still = reduced()
  const heat = makeHeat(racers, road, { seed }), feel = makeFeel(heat, still), bursts = makeBursts(road)
  const afford = budget(rehearse(racers))
  heat.race.reach = afford(0, 0)
  const me = racers[0], mic = commentary(team[0])
  let last = -5, joke = false, stretch = false, started = false, shown = 0, hint: ReturnType<typeof foresee> = null, cheer = 0
  const volume = (i: number) => (i ? 0.35 / (1 + Math.abs(racers[i].s - me.s) * 0.25) : 1)
  function say(key: Cue) {
    if (!['finish', 'won', 'fall', 'terrain', 'stretch', 'snow'].includes(key) && heat.clock - last < 0.85) return
    if (mic.say(key)) last = heat.clock
  }
  function react(e: HeatEvent, share: number) {
    const r = racers[e.i], v = volume(e.i), mine = !e.i, up = Math.max(0.1, r.high)
    const burst: typeof bursts.add = (kind, colour, s, side, h, n = 1, drift) => { if (!still && v > 0.06) bursts.add(kind, colour, s, side, h, n * share, drift) }
    const ground = road.surface(r.s)
    if (e.type === 'hit') {
      const kind = e.kind as Kind
      impact(knocks[kind] ?? 'cane', v)
      burst('hit', ground, r.s, r.side, up, 1, 1)
      if (mine) { cheer++; say('hit') }
    }
    if (e.type === 'paint') {
      impact('land', v)
      burst('hit', e.colour!, r.s, r.side, up)
      if (mine) cheer++
    }
    if (e.type === 'launch') {
      impact('up', v)
      burst('launch', 'gold', r.s, r.side, 0.2)
      burst('launch', ground, r.s, r.side, 0.1, 0.5)
      cheer += mine ? 2 : 1
      if (mine) { effect('bells'); effect('crowd') }
    }
    if (e.type === 'land') {
      impact('land', v * (0.3 + 0.7 * e.power))
      burst('land', ground, r.s, r.side, 0.05, 0.5 + 0.8 * e.power)
    }
    if (e.type === 'jump') { impact('up', v * 0.4); burst('jump', ground, r.s, r.side, 0.05) }
    if (e.type === 'fall') { impact('fall', v); burst('land', ground, r.s, r.side, 0.05, 0.7); if (mine) say('fall') }
    if (e.type === 'up' || e.type === 'gear') impact(e.type, v * 0.8)
    if (e.type === 'boost') { impact('pass', v); burst('jump', 'gold', r.s, r.side, 0.2, 1.5) }
    if (e.type === 'shove' && mine) impact('land', 0.5)
    if (e.type === 'terrain' && mine && me.finishedAt === null) say('terrain')
    if (e.type === 'ammo' && mine) sound('confirmation')
    if (e.type === 'toss' && mine) sound('click')
    if (e.type === 'snow' || e.type === 'miss') {
      impact('snowball', v * (e.type === 'snow' ? 1 : 0.4))
      burst('ball', road.course.id === 'mountain' ? 'snow' : 'sand', r.s, r.side, e.type === 'snow' ? up : 0.1)
      if (e.type === 'snow' && !e.by) say('snow')
      else if (e.type === 'snow' && mine) say('hit')
    }
    if (e.type === 'finish') {
      burst('party', 'party', road.length, r.side, 0.4, mine ? 1.6 : 0.7)
      cheer += mine ? 3 : 1
      if (mine) { effect('crowd'); effect('bells') }
    }
    if (e.type === 'place' && heat.clock > 1.4) {
      if (e.to < e.from) impact('pass', 0.7)
      say(e.to < e.from ? 'pass' : e.to === racers.length ? 'last' : 'lost')
    }
  }
  function step(dt: number, input: Input, low: boolean) {
    const down = (...codes: string[]) => codes.some((c) => input.keys.has(c)), before = heat.clock
    const began = performance.now(), events = heat.step(dt, {
      steer: input.steer || +down('KeyA', 'ArrowLeft') - +down('KeyD', 'ArrowRight'),
      jump: input.jump || down('Space') || input.tapped.has('jump'),
      sprint: input.sprint || down('ShiftLeft', 'ShiftRight') || input.tapped.has('sprint'),
    })
    if (heat.clock > 0) { input.tapped.clear(); heat.race.reach = afford(performance.now() - began, dt * 1000) }
    feel.step(dt, events)
    for (const e of events) react(e, low ? 0.45 : 1)
    if (before < 0 && heat.clock >= 0) effect('crowd')
    if (!started && heat.clock >= 1) { started = true; say('start') }
    if (heat.clock > 0 && me.finishedAt === null) {
      if (!stretch && me.progress > 0.82) { stretch = true; say('stretch') }
      else if (!joke && heat.clock >= 5 && heat.clock - last >= 1.2) { joke = true; say('pace') }
      else if (heat.clock - last > 4.5) say(heat.place === racers.length ? 'last' : 'pace')
    }
    if (!heat.result && shown && heat.clock < shown + 0.09) return
    shown = heat.clock
    hint = heat.clock > 0 && me.finishedAt === null && me.hitWait <= 0 ? foresee(me) : null
    // The road ahead changes soon, or just did: a tap on Sprint now gives a boost.
    const next = me.road!.surfaces.find((f) => f.from > me.s), soon = next && (next.from - me.s) / Math.max(1, me.pace)
    return {
      clock: heat.clock,
      place: heat.place,
      order: heat.order,
      energy: me.stamina,
      ammo: heat.ammo[0],
      target: heat.target(0) >= 0,
      progress: racers.map((r) => Math.min(1, Math.max(0, r.s / road.length))),
      way: hint?.way ?? 0,
      shift: me.finishedAt === null && heat.clock > 0 && ((soon !== undefined && soon < 0.4) || me.time - me.borderAt < 0.4),
      done: me.finishedAt !== null,
      remaining: Math.ceil(LIMIT - heat.clock),
      spoken: spokenLine(),
      result: heat.result,
    }
  }
  return { models, heat, feel, bursts, mic, still, step, get cheer() { return cheer }, labels: [] as (HTMLSpanElement | null)[] }
}
type Session = ReturnType<typeof setup>
type HUD = NonNullable<ReturnType<Session['step']>>

const Stage = memo(function Stage({ team, session, input, go, report, prepared }: {
  team: Creature[]
  session: Session
  input: Input
  go: { current: boolean }
  /** Without news: the first picture is there. */
  report: (h?: HUD) => void
  prepared: () => void
}) {
  const { heat, feel, still, bursts } = session, { road } = heat
  const [cheer, setCheer] = useState(0)
  // The scenery is chosen before the start and stays: building another one takes a slow phone seconds. In the race only the sharpness changes.
  const [level, setLevel] = useState(() => RUNGS[firstRung()].level)
  const time = useRef(-3)
  const plain = query.has('shapes')
  // With plain shapes the scenery gets the same road without its own obstacles.
  const land = useMemo(() => (plain ? { ...road, obstacles: [], course: { ...road.course, obstacles: [] } } : road), [road, plain])
  const own = useRef({ rung: firstRung(), pace: ladder(firstRung()), follow: makeCamera(road, still), over: false, look: new Vector3(), from: new Vector3(), spot: new Vector3(), idle: 0 }).current
  useFrame(({ camera, size, setDpr, viewport, gl }, dt) => {
    if (own.over || !(camera instanceof PerspectiveCamera)) return
    const next = own.pace(dt * 1000)
    if (go.current && next !== own.rung) keepRung(own.rung = next)
    const dots = Math.min(devicePixelRatio, RUNGS[next].dpr)
    if (viewport.dpr !== dots) setDpr(dots)
    // A frame can be late, the clock cannot. Only a hidden tab stops the race.
    const began = stats ? performance.now() : 0
    const hud = go.current ? session.step(Math.min(dt, 1), input, level === 0) : undefined
    if (hud) { own.over = !!hud.result; report(hud) } else if (!own.idle++) report()
    if (session.cheer !== cheer) setCheer(session.cheer)
    const cost = stats ? performance.now() - began : 0
    time.current = heat.now
    const r = heat.racers[0], portrait = size.height > size.width, view = own.follow(dt, r, portrait), [up, across] = feel.kick
    const place = (to: Vector3, [x, y, z]: number[]) => to.set(x, z, -y)
    place(camera.position, view.position)
    place(own.look, view.target)
    // Before GO the camera swings from the animals' faces to behind their backs.
    const swing = still ? 0 : 1 - MathUtils.smoothstep(heat.clock, -2.7, -0.5)
    if (swing > 0) {
      const a = Math.PI * swing, reach = MathUtils.lerp(5.4, 4.7, swing), middle = road.at(0)
      own.from.set(middle.x - Math.cos(a) * reach, middle.z + MathUtils.lerp(4.15, 1.75, swing), -(middle.y + Math.sin(a) * reach))
      camera.position.lerp(own.from, Math.min(1, swing * 3))
      own.look.lerp(own.spot.set(middle.x, middle.z + 0.62, -middle.y), Math.min(1, swing * 1.6))
    }
    // It ducks under the arch, and once the line is crossed it comes round to see the winner's face, or the loser's.
    const duck = MathUtils.smoothstep(r.s, road.length - 5, road.length + 0.5)
    if (duck > 0) {
      const at = road.at(r.s, r.side), since = r.finishedAt === null ? 0 : heat.clock - r.finishedAt, a = still ? 0 : 0.84 * Math.PI * MathUtils.smoothstep(since, 0.7, 2.4)
      const turn = at.yaw + (r.side > 0 ? a : -a), reach = MathUtils.lerp(5.2, 4.1, a / Math.PI)
      own.from.set(at.x - Math.cos(turn) * reach, at.z + MathUtils.lerp(2.2, 1.5, a / Math.PI), -(at.y - Math.sin(turn) * reach))
      camera.position.lerp(own.from, duck)
      own.look.lerp(own.spot.set(at.x, at.z + MathUtils.lerp(1.1, 0.75, a / Math.PI), -at.y), duck)
    }
    camera.position.y += up
    camera.lookAt(own.look)
    camera.translateX(across)
    const fov = view.fov + 7 * feel.rush
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
    session.labels.forEach((el, i) => {
      if (!el) return
      const q = heat.racers[i].data.qpos, a = own.spot.set(q[0], q[2] + heat.racers[i].meta.z0 + 0.75, -q[1]).project(camera)
      el.style.opacity = heat.clock > 0.3 || Math.abs(a.z) > 1 ? '0' : '1'
      el.style.transform = `translate(${((a.x + 1) * size.width) / 2}px,${((1 - a.y) * size.height) / 2}px) translate(-50%,-100%)`
    })
    const canvas = gl.domElement.dataset
    if (stats) Object.assign(window, { heat, feel, cost })
    if (stats) canvas.frame = `${gl.info.render.triangles},${gl.info.render.calls},${(dt * 1000).toFixed(1)},${next}`
  }, -1)
  const scenery = { road: land, time, racers: heat.racers, quality: level, cheer } // cheer: counts up at big moments, for the crowd
  return (
    <>
      <Scenery {...scenery} />
      <Prepare level={level} lighter={() => { setLevel(0); keepRung(3) }} done={prepared} />
      <group rotation-x={-Math.PI / 2}>
        {plain && <Shapes road={road} time={time} />}
        <Extras heat={heat} feel={feel} bursts={bursts} still={still} low={level === 0} />
        {heat.racers.map((_, i) => (
          <Runner key={i} heat={heat} feel={feel} i={i} c={team[i]} doodle={session.models[i].skin} still={still} />
        ))}
      </group>
    </>
  )
})

function Heat({ team, finish, restart, recover, road, seed, ready, begin }: Omit<Props, 'course'> & {
  restart: () => void; road: Road; seed: number; ready: boolean; begin: () => void
}) {
  const entrants = useMemo(() => team.map((c, i) => ({ ...c, race: { ...c.race, road, side: STARTS[i] } })), [team, road])
  const models = useModels(entrants)
  const stage = useRef<HTMLDivElement>(null!)
  const [session, setSession] = useState<Session>()
  const [hud, set] = useState<HUD>()
  const running = useRef(false), complete = useRef(false), go = useRef(false)
  const report = useCallback((h?: HUD) => {
    running.current = true
    if (h?.result) {
      complete.current = true
      finish(h.result)
    } else set(h)
  }, [finish])
  const input = useRef<Input>({ keys: new Set(), steer: 0, jump: false, sprint: false, tapped: new Set() }).current
  const hold = useMemo(() => ({
    steer: (v: number) => { input.steer = -v },
    jump: (held: boolean) => { input.jump = held; if (held) input.tapped.add('jump') },
    sprint: (held: boolean) => { input.sprint = held; if (held) input.tapped.add('sprint') },
  }), [input])
  useLayoutEffect(() => {
    const root = stage.current
    let active = true
    const lost = (e: Event) => {
      if (e.type === 'webglcontextlost') e.preventDefault()
      if (active && root.isConnected && !complete.current) {
        console.warn('Race stopped:', e.type, e instanceof ErrorEvent ? e.message : '')
        active = false
        recover()
      }
    }
    // Context loss does not bubble; the capture phase sees it on nested canvases.
    root.addEventListener('webglcontextlost', lost, true)
    root.addEventListener('webglcontextcreationerror', lost, true)
    window.addEventListener('error', lost)
    const timeout = setTimeout(() => {
      if (!running.current) lost(new Event('timeout'))
    }, 45000)
    return () => {
      active = false
      clearTimeout(timeout)
      root.removeEventListener('webglcontextlost', lost, true)
      root.removeEventListener('webglcontextcreationerror', lost, true)
      window.removeEventListener('error', lost)
    }
  }, [recover])
  const current = useRef<Session | undefined>(undefined)
  const [soundsReady, loaded] = useState(false), [drawn, setDrawn] = useState(false)
  const prepared = useCallback(() => setDrawn(true), [])
  useLayoutEffect(() => { void loadClips('race').then(() => loaded(true)) }, [])
  useLayoutEffect(() => {
    if (!models) return
    const s = setup(models, team, road, seed)
    current.current = s
    setSession(s)
    return () => {
      s.bursts.dispose()
      if (!complete.current) s.mic.stop()
    }
  }, [models, team, road, seed])
  const off = ready && soundsReady && drawn && !!session
  go.current = off
  useLayoutEffect(() => { if (off) startClock(team[0].id) }, [off, team])
  useLayoutEffect(() => {
    const used = ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']
    function key(e: KeyboardEvent) {
      if (!go.current) return
      if (e.code === 'KeyF' && e.type === 'keydown' && !e.repeat) return void current.current?.heat.toss()
      if (e.code === 'KeyR' && e.type === 'keydown' && !e.repeat) return restart()
      if (!used.includes(e.code)) return
      e.preventDefault()
      if (e.type === 'keyup') return void input.keys.delete(e.code)
      if (e.repeat) return
      input.keys.add(e.code)
      if (e.code === 'Space') input.tapped.add('jump')
      if (e.code.startsWith('Shift')) input.tapped.add('sprint')
    }
    const clear = () => { input.keys.clear(); input.steer = 0; input.jump = input.sprint = false }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', clear)
      if (!complete.current) silence()
    }
  }, [input, restart])
  const racing = hud && off
  // Kept as one element: whenever a Canvas renders again it puts its dpr back, and the buttons do that ten times a second.
  const picture = useMemo(() => session && (
    <Canvas dpr={1} camera={{ fov: 60, far: 240 }} shadows={{ type: PCFShadowMap }} gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV }}>
      <Suspense fallback={null}>
        <Stage team={team} session={session} input={input} go={go} report={report} prepared={prepared} />
      </Suspense>
    </Canvas>
  ), [team, session, input, report, prepared])
  return (
    <div className="race" ref={stage}>
      {picture}
      {ready && !racing && <b className="count">Setting the track...</b>}
      {racing && (
        <>
          {session && hud.clock < 1 && team.map((c, i) => (
            <span key={i} className={'race-name' + (i ? '' : ' mine')} ref={(node) => { session.labels[i] = node }}>
              {i ? c.name : 'You'}
            </span>
          ))}
          <div className="race-top">
            <div className="race-place"><b>{ordinal[hud.place - 1] ?? `${hud.place}th`}</b> / {team.length}</div>
            <div className="race-line" role="img" aria-label={`${Math.round(100 * hud.progress[0])}% of the course done`}>
              <b>{road.course.name}</b>
              <div>
                <i style={{ width: `${100 * hud.progress[0]}%` }} />
                {hud.progress.map((p, i) => <span key={i} className={i ? '' : 'mine'} style={{ left: `${100 * p}%`, background: colours[i] }} />)}
              </div>
            </div>
          </div>
          <div className="race-say" aria-live="polite">{hud.remaining <= 15 && !hud.done ? `${hud.remaining} seconds left!` : hud.spoken}</div>
          {hud.clock < 1 && <Countdown beat={Math.ceil(-hud.clock)} />}
          <TouchControls {...hold} toss={() => session?.heat.toss()} ammo={hud.ammo} target={hud.target} energy={hud.energy} way={hud.way} shift={hud.shift}
            sand={road.course.id === 'desert'} away={hud.done} />
        </>
      )}
      {!ready && <Controls start={begin} />}
    </div>
  )
}
export default function Race({ course, ...props }: Props) {
  const [n, set] = useState(0)
  const restart = useRef(() => set((x) => x + 1)).current
  const [ready, start] = useState(false)
  const begin = useRef(() => start(true)).current
  const [picked] = useState(() => course ?? chooseCourse(query, worldFor(props.team[0].race.meta.track)))
  const road = useMemo(() => lay(picked), [picked])
  return <Heat {...props} road={road} seed={picked.seed ?? 1} ready={ready} begin={begin} restart={restart} key={n} />
}
