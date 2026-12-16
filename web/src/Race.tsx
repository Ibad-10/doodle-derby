import { Suspense, memo, use, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, PCFShadowMap } from 'three'
import { Clay, Track, Playthings } from './Track'
import { Racer } from './sim.js'
import { comment, ordinal, physics, sound, silence, effect, type Creature, type Finish } from './game'
import { Snowplay, snowplay } from './Snowplay'
import { HatchingToy } from './Toy'

type Props = { team: Creature[]; finish: (f: Finish) => void }
type Input = { keys: Set<string>; gear: number }
const best = (r: Racer) =>
  Math.max(
    0,
    r.gears.findIndex((g) => g.world === r.world),
  )
function setup(team: Creature[], mj: Awaited<typeof physics>) {
  const racers = team.map((c) => new Racer(mj, c))
  const player = racers[0]
  const skills = [0.92, 0.7, 0.54]
  let clock = -3,
    previous = 0,
    caption = '',
    last = -5,
    rank = 1,
    world = player.world,
    split = 0
  const splits: Finish['splits'] = []
  const snow = snowplay(racers, () => say('hit'))
  function say(key: Parameters<typeof comment>[0]) {
    caption = comment(key)
    last = clock
  }
  function step(dt: number, { keys, gear }: Input) {
    clock += Math.min(dt, 0.1)
    const down = (...codes: string[]) => codes.some((c) => keys.has(c))
    if (clock >= 0 && !player.finishedAt) {
      if (!caption) {
        say('start')
        effect('crowd')
      }
      snow.step(dt)
      racers.forEach((r, i) => {
        if (r.finishedAt) return
        const events = r.update(
          dt,
          i
            ? r.autopilot(dt, skills[i - 1])
            : {
                throttle: +down('KeyW', 'ArrowUp'),
                steer: +down('KeyA', 'ArrowLeft') - +down('KeyD', 'ArrowRight'),
                gear,
                jump: down('Space'),
                sprint: down('ShiftLeft', 'ShiftRight'),
              },
        )
        // Soft lane edges stop a held turn from taking a racer off the finite floor.
        if (Math.abs(r.y) > 1.5) {
          r.data.qpos[1] = Math.sign(r.y) * 1.5
          r.data.qvel[1] = 0
        }
        if (events.some((e) => e.type === 'hit')) snow.hit(i)
        if (i) return
        for (const e of events) {
          if (e.type === 'fall' && snow.hits[i] < r.time) {
            say('fall')
            sound('bong')
          }
          if (e.type === 'gear' || e.type === 'jump') sound('click')
          if (e.type === 'terrain' || e.type === 'finish') {
            splits.push({ world, gear: r.gear, seconds: r.time - split })
            split = r.time
            world = r.world
            say(e.type === 'finish' ? 'finish' : 'terrain')
          }
        }
      })
    }
    const order = racers
      .map((_, i) => i)
      .sort((a, b) => {
        const l = racers[a],
          r = racers[b]
        return l.finishedAt || r.finishedAt
          ? (l.finishedAt ?? Infinity) - (r.finishedAt ?? Infinity)
          : r.x - l.x
      })
    const place = order.indexOf(0) + 1
    if (clock - last > 1.6 && place !== rank) say(place < rank ? 'pass' : 'lost')
    rank = place
    if (clock > 0 && clock - last > 2.5 && player.gears[player.gear].world !== player.world) say('wrong')
    if (clock < previous + 0.065 && previous) return
    previous = clock
    const time = player.finishedAt ?? player.time
    const hazard = player.threat(3)
    const result =
      player.finishedAt && clock > time + 1.2
        ? { place, time, falls: player.falls, splits, order }
        : undefined
    return {
      clock,
      place,
      time,
      order,
      world,
      gear: player.gear,
      energy: player.stamina,
      ammo: snow.balls[0],
      progress: player.progress,
      caption:
        hazard && !hazard.clear && clock - last > 0.85
          ? hazard.kind === 'cane'
            ? 'Jump the cane!'
            : `Dodge the ${hazard.kind}!`
          : clock - last < 3
            ? caption
            : !down('KeyW', 'ArrowUp')
              ? 'Hold GO or W to run!'
              : '',
      result,
    }
  }
  return { racers, step, player, snow }
}
type Session = ReturnType<typeof setup>
type HUD = NonNullable<ReturnType<Session['step']>>
const Scene = memo(function Scene({
  team,
  session,
  input,
  report,
}: {
  team: Creature[]
  session: Session
  input: Input
  report: (h: HUD) => void
}) {
  const focus = useRef(0)
  const state = useRef({
    falls: 0,
    hit: -1,
    shake: 0,
    frames: 0,
    total: 0,
    finished: false,
    clock: -3,
    frontUntil: 0,
    angle: 0.25,
  }).current
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches
  useFrame(({ camera, size, setDpr, viewport, gl }, dt) => {
    if (state.finished) return
    state.total += dt
    if (++state.frames === 24) {
      if (state.total > 0.48) {
        if (viewport.dpr > 0.7) setDpr(Math.max(0.65, viewport.dpr * 0.75))
        if (gl.shadowMap.enabled) gl.shadowMap.enabled = false
      }
      state.frames = state.total = 0
    }
    // Slow renders still get small physics steps, without catching up a hidden tab.
    let pending = Math.min(0.25, dt)
    let hud: HUD | undefined
    while (pending > 0) {
      const slice = Math.min(0.05, pending)
      hud = session.step(slice, input) ?? hud
      pending -= slice
    }
    if (hud) {
      state.clock = hud.clock
      state.finished = !!hud.result
      report(hud)
    }
    const r = session.player
    if (!still && (state.falls !== r.falls || session.snow.hits[0] !== state.hit)) {
      state.shake = 0.12
      state.hit = session.snow.hits[0]
      state.falls = r.falls
      state.frontUntil = r.time + 1.1
    }
    state.shake *= Math.exp(-8 * dt)
    focus.current += (r.x - focus.current) * (1 - Math.exp(-8 * dt))
    const zoom = Math.min(1.78, Math.max(1, (1.04 * size.height) / size.width))
    const front = !still && (state.clock < -1.15 || r.time < state.frontUntil || r.finishedAt !== null)
    const target = front ? 0.32 : 2.61
    state.angle = still ? target : state.angle + (target - state.angle) * (1 - Math.exp(-dt * 3.6))
    const follow = (1 - Math.cos(state.angle)) * 0.5
    const distance = (3.2 + follow * 2.9) * zoom
    const y = 0.95 - 0.72 * Math.tanh(r.y)
    camera.position.set(
      focus.current + Math.cos(state.angle) * distance,
      (1.3 + follow * 1.28) * zoom + state.shake * Math.sin(r.time * 65),
      y + Math.sin(state.angle) * Math.min(distance, 4.3),
    )
    camera.lookAt(focus.current + 1.35 * follow, 0.94, y - 0.66 * follow)
    if (!still && camera instanceof PerspectiveCamera) {
      const sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')
      camera.fov += ((sprint && r.stamina > 0.02 ? 56 : 48) - camera.fov) * (1 - Math.exp(-dt * 5))
      camera.updateProjectionMatrix()
    }
  }, -1)
  return (
    <group rotation-x={-Math.PI / 2}>
      <Track r={session.player} />
      <Snowplay game={session.snow} still={still} />
      {!still && <Playthings racers={session.racers} />}
      {session.racers.map((r, i) => (
        <Clay key={i} r={r} index={i} c={team[i]} still={still} hits={session.snow.hits} />
      ))}
    </group>
  )
})
function Heat({ team, finish, restart }: Props & { restart: () => void }) {
  const mj = use(physics)
  const [session, setSession] = useState<Session>()
  const [hud, set] = useState<HUD>()
  const report = useCallback((h: HUD) => (h.result ? finish(h.result) : set(h)), [finish])
  const input = useRef<Input>({ keys: new Set(), gear: 0 }).current
  useEffect(() => {
    const s = setup(team, mj)
    input.gear = best(s.player)
    setSession(s)
    function key(e: KeyboardEvent) {
      if (e.code === 'KeyF' && e.type === 'keydown' && !e.repeat) return s.snow.toss(0)
      if (e.code === 'KeyR' && !e.repeat) return restart()
      if (
        ![
          'KeyW',
          'KeyA',
          'KeyD',
          'ArrowUp',
          'ArrowLeft',
          'ArrowRight',
          'Space',
          'ShiftLeft',
          'ShiftRight',
          'Digit1',
          'Digit2',
          'Digit3',
        ].includes(e.code)
      )
        return
      e.preventDefault()
      if (e.type === 'keyup') input.keys.delete(e.code)
      else if (e.code.startsWith('Digit')) input.gear = Number(e.code.at(-1)) - 1
      else input.keys.add(e.code)
    }
    const clear = () => input.keys.clear()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', clear)
      s.racers.forEach((r) => r.dispose())
      silence()
    }
  }, [team, mj, input, restart])
  return (
    <div className="race">
      {session && (
        <Canvas dpr={[1, 1.5]} camera={{ fov: 48 }} shadows={{ type: PCFShadowMap }} gl={{ antialias: true }}>
          <Suspense fallback={null}>
            <Scene team={team} session={session} input={input} report={report} />
          </Suspense>
        </Canvas>
      )}
      {!hud ? (
        <b className="count">Setting the track...</b>
      ) : (
        <>
          <div className="standings">
            <strong>{ordinal[hud.place - 1]} / 4</strong> &nbsp; {hud.time.toFixed(1)}s
            {hud.order.map((i, j) => (
              <div className={i ? '' : 'gold'} key={i}>
                {j + 1}. {i ? team[i].name : 'You'}
              </div>
            ))}
          </div>
          <div className="course">
            <div>
              {team[0].race.meta.track.map(([w, len], i) => (
                <span key={i} style={{ flex: len }} className={w}>
                  {w}
                </span>
              ))}
              <i style={{ left: `${100 * hud.progress}%` }} />
            </div>
            <span className="surface">{hud.world}</span>
          </div>
          {hud.clock < 0.5 ? (
            <b className="count">{hud.clock < 0 ? Math.ceil(-hud.clock) : 'GO!'}</b>
          ) : (
            <div className="caption">{hud.caption}</div>
          )}
          <div className="gears">
            {team[0].gears.map((g, i) => (
              <button key={i} className={hud.gear === i ? 'active' : ''} onClick={() => (input.gear = i)}>
                {i + 1} {g.label} <small>({g.world})</small>
              </button>
            ))}
            <label>
              Stamina <progress value={hud.energy} />
            </label>
          </div>
          <div className="touch">
            {[
              ['KeyA', '<'],
              ['KeyD', '>'],
              ['Space', 'Jump'],
              ['ShiftLeft', 'Sprint'],
              ['KeyW', 'GO'],
            ].map(([k, t]) => (
              <button
                key={k}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  input.keys.add(k)
                }}
                onLostPointerCapture={() => input.keys.delete(k)}
              >
                {t}
              </button>
            ))}
          </div>
          <button className="restart" onClick={restart}>
            Restart
          </button>
          <button className="toss" disabled={!hud.ammo} onClick={() => session?.snow.toss(0)}>
            F &middot; Snow x{hud.ammo}
          </button>
        </>
      )}
    </div>
  )
}
export default function Race(props: Props) {
  const [n, set] = useState(0)
  const restart = useRef(() => set((x) => x + 1)).current
  return n ? (
    <Heat {...props} restart={restart} key={n} />
  ) : (
    <section className="paper">
      <HatchingToy c={props.team[0]} />
      <h1>Ready to race?</h1>
      <p>
        Hold W / Up to run. A &amp; D or arrows steer.
        <br />
        Space jumps. Hold Shift to sprint. F throws snow at the next rival.
      </p>
      <p>Match your gear to the ground:</p>
      {props.team[0].gears.map((g, i) => (
        <b key={i}>
          {' '}
          {i + 1} {g.label} ({g.world}) &nbsp;
        </b>
      ))}
      <p>R restarts &middot; M mutes &middot; Touch buttons on mobile</p>
      <button onClick={restart}>Start race</button>
    </section>
  )
}
