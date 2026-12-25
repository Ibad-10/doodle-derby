import { Suspense, memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { makeFilm } from './course/finish'
import { makeBursts } from './course/bursts'
import { budget, ladder, RUNGS } from './course/quality'
import { Prepare } from './course/Prepare'
import { CourseWorld } from './course/setting'
import { Arch, Extras, Runner } from './course/Runner'
import { Shapes } from './course/Shapes'
import { Scene as Scenery } from './course/scene'
import type { Link } from './party/link'

type Props = {
  team: Creature[]
  finish: (f: Finish) => void
  recover: () => void
  /** Without one, a course that suits the animal, new every race. */
  course?: CourseDef & { seed?: number }
  day?: number // the race of that day: the same road for everybody
  room?: Shared
}
/** A race in a room: it starts and runs on the room's clock, and the room decides when it is over. */
type Shared = {
  link: Link
  names: string[]
  /** The same animals once their clay has come, which may be in the middle of the race. */
  looks: Creature[]
  /** Something to say before the start, such as whose animal you got. */
  note?: string
  /** The first picture is there. */
  shown: () => void
}
type Input = { keys: Set<string>; touched: boolean; steer: number; jump: boolean; sprint: boolean; tapped: Set<'jump' | 'sprint'> }
const query = new URLSearchParams(location.search), stats = query.has('stats') || 'heat' in window
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches
const placed = (place: number) => ordinal[place - 1] ?? `${place}th`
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

const AWAY = 8 // seconds
function setup(models: Model[], team: Creature[], road: Road, seed: number, link?: Link) {
  const racers = models.map((m) => m.r), still = reduced(), thumbs = matchMedia('(pointer: coarse)').matches
  const afford = budget(rehearse(racers)) // before the heat, as it puts the racers back at the start
  const heat = makeHeat(racers, road, { seed, ...(link && { me: link.focus, bots: link.skills, net: link.net, start: link.time() }) }), feel = makeFeel(heat, still), film = makeFilm(heat, feel, still), bursts = makeBursts(road)
  heat.race.reach = afford(0, 0)
  const mine = heat.me, me = racers[mine], mic = commentary(team[mine])
  let last = -5, joke = false, stretch = false, started = heat.clock > 1, idle = false, shown = heat.clock - 1, hint: ReturnType<typeof foresee> = null, cheer = 0, focus = mine
  const volume = (i: number) => (i === focus ? 1 : 0.35 / (1 + Math.abs(racers[i].s - racers[focus].s) * 0.25))
  /** Whom the camera follows: me, and after my finish whoever is still running. */
  function watch() {
    const r = racers[focus], since = r.finishedAt === null ? 0 : heat.clock - r.finishedAt
    if (link && since > (focus === mine ? 4 : 2)) focus = heat.order.find((i) => racers[i].finishedAt === null) ?? focus
    return focus
  }
  function say(key: Cue) {
    if (!['finish', 'won', 'fall', 'terrain', 'stretch', 'snow'].includes(key) && heat.clock - last < 0.85) return
    if (mic.say(key)) last = heat.clock
  }
  function react(e: HeatEvent, share: number) {
    if ('again' in e) return
    const r = racers[e.i], v = volume(e.i), mine = e.i === heat.me, up = Math.max(0.1, r.high)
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
      if (e.type === 'snow' && e.by === heat.me) say('snow')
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
    // In a room the clock is the room's, however late this picture is.
    const steer = input.steer || +down('KeyA', 'ArrowLeft') - +down('KeyD', 'ArrowRight')
    // A thumb is busy steering, so on a phone the animal runs by itself. With a keyboard you hold Up. In a room, somebody who
    // has not touched a key by then is away, and the others should not have to wait for that animal.
    const run = thumbs || down('KeyW', 'ArrowUp') || input.sprint || down('ShiftLeft', 'ShiftRight') || (!!link && !input.touched && heat.clock > AWAY)
    idle = !run && !steer && heat.clock > 0.5
    const began = performance.now(), events = heat.step(link ? Math.max(0, link.time() - heat.clock) : dt, {
      throttle: run ? 1 : steer ? 0.6 : 0,
      steer,
      jump: input.jump || down('Space') || input.tapped.has('jump'),
      sprint: input.sprint || down('ShiftLeft', 'ShiftRight') || input.tapped.has('sprint'),
    })
    link?.tell(heat, events)
    if (heat.clock > 0) { input.tapped.clear(); heat.race.reach = afford(performance.now() - began, dt * 1000) }
    feel.step(dt, events)
    if (!link || link.me >= 0) film.record()
    if (link) film.fill(performance.now()) // somebody who only watches has no tape, and so no film
    for (const e of events) react(e, low ? 0.45 : 1)
    if (before < 0 && heat.clock >= 0) effect('crowd')
    if (!started && heat.clock >= 1) { started = true; say('start') }
    if (heat.clock > 0 && me.finishedAt === null) {
      if (!stretch && me.progress > 0.82) { stretch = true; say('stretch') }
      else if (!joke && heat.clock >= 5 && heat.clock - last >= 1.2) { joke = true; say('pace') }
      else if (heat.clock - last > 4.5) say(heat.place === racers.length ? 'last' : 'pace')
    }
    if (!heat.result && heat.clock < shown + 0.09) return
    shown = heat.clock
    hint = heat.clock > 0 && me.finishedAt === null && me.hitWait <= 0 ? foresee(me) : null
    // The road ahead changes soon, or just did: a tap on Sprint now gives a boost.
    const next = me.road!.surfaces.find((f) => f.from > me.s), soon = next && (next.from - me.s) / Math.max(1, me.pace)
    return {
      clock: heat.clock,
      place: heat.place,
      order: heat.order,
      energy: me.stamina,
      ammo: heat.ammo[mine],
      target: heat.target(mine) >= 0,
      watching: watch(),
      progress: racers.map((r) => Math.min(1, Math.max(0, r.s / road.length))),
      way: hint?.way ?? 0,
      shift: me.finishedAt === null && heat.clock > 0 && ((soon !== undefined && soon < 0.4) || me.time - me.borderAt < 0.4),
      done: me.finishedAt !== null,
      idle: idle && me.finishedAt === null,
      remaining: Math.ceil(LIMIT - heat.clock),
      spoken: spokenLine(),
      result: heat.result,
    }
  }
  return { models, heat, feel, film, bursts, mic, still, step, pilot: !link || link.me >= 0, get focus() { return focus }, get cheer() { return cheer }, labels: [] as (HTMLSpanElement | null)[] }
}
type Session = ReturnType<typeof setup>
type HUD = NonNullable<ReturnType<Session['step']>>
type Showing = ReturnType<Session['film']['roll']>

const Stage = memo(function Stage({ team, session, input, go, report, screen, prepared, live }: {
  team: Creature[]
  /** Clay may still come during the race. */
  live: boolean
  session: Session
  input: Input
  go: { current: boolean }
  /** Without news: the first picture is there. */
  report: (h?: HUD) => void
  /** The photo finish begins, freezes, or is over. */
  screen: (now: Showing) => void
  prepared: () => void
}) {
  const { heat, feel, film, still, bursts } = session, { road } = heat
  const [cheer, setCheer] = useState(0)
  // The scenery is chosen before the start and stays: building another one takes a slow phone seconds. In the race only the sharpness changes.
  const [level, setLevel] = useState(() => RUNGS[firstRung()].level)
  const time = useRef(-3)
  const plain = query.has('shapes')
  // With plain shapes the scenery gets the same road without its own obstacles.
  const land = useMemo(() => (plain ? { ...road, obstacles: [], course: { ...road.course, obstacles: [] } } : road), [road, plain])
  const own = useRef({ rung: firstRung(), pace: ladder(firstRung()), follow: makeCamera(road, still), over: false, last: undefined as HUD | undefined, showing: undefined as Showing, seen: heat.me, look: new Vector3(), from: new Vector3(), spot: new Vector3(), idle: 0 }).current
  useFrame(({ camera, size, setDpr, viewport, gl }, dt) => {
    if (own.over || !(camera instanceof PerspectiveCamera)) return
    const next = own.pace(dt * 1000)
    if (go.current && next !== own.rung) keepRung(own.rung = next)
    const dots = Math.min(devicePixelRatio, RUNGS[next].dpr)
    if (viewport.dpr !== dots) setDpr(dots)
    // A frame can be late, the clock cannot. Only a hidden tab stops the race.
    const began = stats ? performance.now() : 0
    let hud = go.current && !own.last ? session.step(Math.min(dt, 1), input, level === 0) : undefined
    // Alone, the results wait for the film. In a room it only covers the wait, and the race goes on underneath.
    if (hud?.result && film.start(performance.now())) { own.last = hud; hud = undefined }
    const showing = film.roll(performance.now())
    if (showing !== own.showing) {
      screen(own.showing = showing)
      if (showing === 'photo') sound('click')
    }
    if (!showing) hud ??= own.last
    if (hud) { own.over = !!hud.result; report(hud) } else if (!own.idle++) report()
    if (session.cheer !== cheer) setCheer(session.cheer)
    const cost = stats ? performance.now() - began : 0
    time.current = showing ? film.time : heat.now
    if (own.seen !== session.focus) { own.seen = session.focus; own.follow = makeCamera(road, still) }
    const r = heat.racers[own.seen], portrait = size.height > size.width, view = own.follow(dt, r, portrait), [up, across] = feel.kick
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
    const side = showing && film.view(size.width / size.height)
    if (side) {
      place(camera.position, side.position)
      camera.lookAt(place(own.look, side.target))
    }
    const fov = side ? side.fov : view.fov + 7 * feel.rush
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
    session.labels.forEach((el, i) => {
      if (!el) return
      const q = heat.racers[i].data.qpos, a = own.spot.set(q[0], q[2] + heat.racers[i].meta.z0 + 0.75, -q[1]).project(camera)
      el.style.opacity = heat.clock > 0.3 || Math.abs(a.z) > 1 ? '0' : '1'
      el.style.transform = `translate(${((a.x + 1) * size.width) / 2}px,${((1 - a.y) * size.height) / 2}px) translate(-50%,-100%)`
    })
    const canvas = gl.domElement.dataset
    if (stats) Object.assign(window, { heat, feel, film, cost })
    if (stats) canvas.frame = `${gl.info.render.triangles},${gl.info.render.calls},${(dt * 1000).toFixed(1)},${next}`
  }, -1)
  const runners = useMemo(() => heat.racers.map((r, i) => ({ get s() { return (film.on ? film.cast[i] : r).s }, get side() { return (film.on ? film.cast[i] : r).side } })), [heat, film])
  const scenery = { road: land, time, racers: runners, quality: level, cheer } // cheer: counts up at big moments, for the crowd
  return (
    <>
      <Scenery {...scenery} />
      <Arch film={film} />
      <Prepare world={road.course.id} level={level} late={() => go.current && heat.clock > (live ? -5 : -2.5)} lighter={() => { setLevel(0); keepRung(3) }} done={prepared} />
      <group rotation-x={-Math.PI / 2}>
        {plain && <Shapes road={road} time={time} />}
        <Extras heat={heat} feel={feel} film={film} bursts={bursts} still={still} low={level === 0} />
        {heat.racers.map((_, i) => (
          <Runner key={i} heat={heat} feel={feel} film={film} i={i} c={team[i]} doodle={session.models[i].skin} still={still} live={live} />
        ))}
      </group>
    </>
  )
})

function Heat({ team, finish, restart, recover, road, seed, ready, begin, room }: Omit<Props, 'course'> & {
  restart: () => void; road: Road; seed: number; ready: boolean; begin: () => void
}) {
  const entrants = useMemo(() => team.map((c, i) => ({ ...c, race: { ...c.race, road, side: STARTS[i] } })), [team, road])
  const models = useModels(entrants)
  const stage = useRef<HTMLDivElement>(null!)
  const [session, setSession] = useState<Session>()
  const [hud, set] = useState<HUD>()
  const running = useRef(false), complete = useRef(false), go = useRef(false)
  const shown = room?.shown
  const report = useCallback((h?: HUD) => {
    if (!running.current) shown?.()
    running.current = true
    if (h?.result) {
      complete.current = true
      finish(h.result)
    } else set(h)
  }, [finish, shown])
  const [showing, screen] = useState<Showing>()
  const input = useRef<Input>({ keys: new Set(), touched: false, steer: 0, jump: false, sprint: false, tapped: new Set() }).current
  const hold = useMemo(() => ({
    steer: (v: number) => { input.steer = -v },
    jump: (held: boolean) => { input.jump = held; if (held) input.tapped.add('jump') },
    sprint: (held: boolean) => { input.sprint = held; if (held) input.tapped.add('sprint') },
  }), [input])
  const current = useRef<Session | undefined>(undefined), end = useRef(finish)
  end.current = finish
  useLayoutEffect(() => {
    const root = stage.current
    let active = true
    const lost = (e: Event) => {
      if (e.type === 'webglcontextlost') e.preventDefault()
      if (active && root.isConnected && !complete.current) {
        const result = current.current?.heat.result
        if (result) { // the race is over and only the film was still running
          complete.current = true
          return end.current(result)
        }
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
  const [soundsReady, loaded] = useState(false), [drawn, setDrawn] = useState(false)
  const prepared = useCallback(() => setDrawn(true), [])
  useLayoutEffect(() => { void loadClips('race').then(() => loaded(true)) }, [])
  const link = room?.link
  useLayoutEffect(() => {
    if (!models) return
    const s = setup(models, team, road, seed, link), deaf = link?.listen(s.heat)
    current.current = s
    setSession(s)
    return () => {
      deaf?.()
      s.bursts.dispose()
      if (!complete.current) s.mic.stop()
    }
  }, [models, team, road, seed, link])
  // A room waits for nobody: its clock is already running.
  const off = ready && (!!room || (soundsReady && drawn)) && !!session
  go.current = off
  useLayoutEffect(() => { if (off && !room) startClock(team[0].id) }, [off, team])
  useLayoutEffect(() => {
    const used = ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']
    function key(e: KeyboardEvent) {
      if (current.current?.film.on) return void (e.type === 'keydown' && !e.repeat && current.current.film.stop())
      if (!go.current || !current.current?.pilot || (room && e.target instanceof HTMLInputElement)) return
      if (e.code === 'KeyF' && e.type === 'keydown' && !e.repeat) return void current.current?.heat.toss()
      if (!room && e.code === 'KeyR' && e.type === 'keydown' && !e.repeat) return restart()
      if (!used.includes(e.code)) return
      e.preventDefault()
      if (e.type === 'keyup') return void input.keys.delete(e.code)
      input.keys.add(e.code) // also a repeat: the key may have been held since before the start
      input.touched = true
      if (e.repeat) return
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
  const racing = hud && off, mine = session?.heat.me ?? 0, pilot = !!session?.pilot
  const name = (i: number) => (pilot && i === mine ? 'You' : room?.names[i] ?? team[i].name)
  const looks = room?.looks ?? team, live = !!room
  // Kept as one element: whenever a Canvas renders again it puts its dpr back, and the buttons do that ten times a second.
  const picture = useMemo(() => session && (
    <Canvas dpr={1} camera={{ fov: 60, far: 240 }} shadows={{ type: PCFShadowMap }} gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV }}>
      <Suspense fallback={null}>
        <Stage team={looks} live={live} session={session} input={input} go={go} report={report} screen={screen} prepared={prepared} />
      </Suspense>
    </Canvas>
  ), [looks, live, session, input, report, prepared])
  return (
    <div className="race" ref={stage}>
      {picture}
      {ready && !racing && !room && <b className="count">Setting the track...</b>}
      {room && (!hud || hud.clock < -3) && <div className="race-tips">{room.note ?? (room.link.me >= 0 ? <>Drag to steer. Jump over trouble.<br />Tap Sprint when the ground changes!</> : 'You are in for the next round!')}</div>}
      {racing && (
        <>
          {session && hud.clock < 1 && team.map((_, i) => (
            <span key={i} className={'race-name' + (pilot && i === mine ? ' mine' : '')} ref={(node) => { session.labels[i] = node }}>
              {name(i)}
            </span>
          ))}
          <div className="race-top">
            {pilot ? <div className="race-place"><b>{placed(hud.place)}</b> / {team.length}</div>
              : <div className="race-place">Watching</div>}
            <div className="race-line" role="img" aria-label={`${Math.round(100 * hud.progress[mine])}% of the course done`}>
              <b>{road.course.name}</b>
              <div>
                <i style={{ width: `${100 * hud.progress[mine]}%` }} />
                {hud.progress.map((p, i) => <span key={i} className={i === mine ? 'mine' : ''} style={{ left: `${100 * p}%`, background: colours[i] }} />)}
              </div>
            </div>
          </div>
          <div className="race-say" aria-live="polite">{hud.remaining <= 15 && !hud.done ? `${hud.remaining} seconds left!` : pilot && hud.idle ? 'Hold ↑ to run!' : hud.spoken}</div>
          {hud.watching !== mine && <div className="race-watch">{name(hud.watching)} is still running!</div>}
          {hud.clock < 1 && <Countdown beat={Math.ceil(-hud.clock)} />}
          {pilot && <TouchControls {...hold} toss={() => session?.heat.toss()} ammo={hud.ammo} target={hud.target} energy={hud.energy} way={hud.way} shift={hud.shift}
            sand={road.course.id !== 'mountain'} away={hud.done} />}
        </>
      )}
      {showing && session && (
        <div className="finish-film" data-now={showing} onClick={session.film.stop}>
          {showing === 'photo' && <i className="finish-flash" />}
          <span className="finish-frame"><i />{showing === 'photo' && <b role="status">{placed(session.heat.place)}<small>Photo finish!</small></b>}</span>
          {!session.still && <em>{matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Tap or press a key'} to skip</em>}
        </div>
      )}
      {!ready && <Controls start={begin} />}
    </div>
  )
}
export default function Race({ course, day, room, ...props }: Props) {
  const [n, set] = useState(0)
  const restart = useRef(() => set((x) => x + 1)).current
  const [ready, start] = useState(!!room)
  const begin = useRef(() => start(true)).current
  const world = useContext(CourseWorld)
  const [picked] = useState(() => course ?? chooseCourse(day ? new URLSearchParams({ seed: `${day}` }) : query, (day ? undefined : world) ?? worldFor(props.team[0].race.meta.track))) // nothing in the address changes the race of the day
  const road = useMemo(() => lay(picked), [picked])
  return <Heat {...props} room={room} road={road} seed={picked.seed ?? 1} ready={ready} begin={begin} restart={restart} key={n} />
}
